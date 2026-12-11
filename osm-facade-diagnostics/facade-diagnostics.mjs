#!/usr/bin/env node
/**
 * Read-only facade diagnostic. Lives in chappy-devkit, NOT Komorebi.
 * Compares the actual Komorebi selector with per-edge OSM geometry/roads.
 * No writes, no credentials, no persistent snapshots.
 */
import {readFile} from 'node:fs/promises';
import {analyzeFrontages,roadSource} from './facade-geometry-analysis.mjs';
import {proposeCentralFaceLogos} from './facade-central-faces.mjs';
import {inspectFacadeSigns,auditFacadeSegmentation} from './facade-naturalness-audit.mjs';
import {pathToFileURL} from 'node:url';
import {fileURLToPath} from 'node:url';

const GITHUB_RAW='https://raw.githubusercontent.com/shuma-fujita/komorebi-world/';
const SHA=/^[0-9a-f]{40}$/i;
const names=['name:ja','name','brand:ja','brand','name:en','brand:en'];
const firstName=tags=>names.map(k=>tags?.[k]).find(v=>typeof v==='string'&&v.trim())||'';
const matches=(tags,term)=>names.some(k=>String(tags?.[k]||'').normalize('NFKC').toLowerCase()
 .includes(term.normalize('NFKC').toLowerCase()));

export function parseArgs(argv){
 const opts={name:[],buildingId:[],limit:15,ref:null};
 for(let i=0;i<argv.length;i++){
  const key=argv[i];
  if(key==='--help')return {help:true};
  if(!['--tile','--selector','--tile-grid','--ref','--name','--building-id','--limit','--output'].includes(key))
   throw Error('Unknown argument: '+key);
  const value=argv[++i];
  if(!value||value.startsWith('--'))throw Error('Missing value for '+key);
  if(key==='--name')opts.name.push(value);
  else if(key==='--building-id')opts.buildingId.push(value);
  else if(key==='--limit'){opts.limit=Number(value);if(!Number.isInteger(opts.limit)||opts.limit<1||opts.limit>100)throw Error('limit must be 1..100');}
  else if(key==='--ref'){if(!SHA.test(value))throw Error('--ref needs an exact 40-character commit SHA');opts.ref=value;}
  else opts[key.slice(2).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=value;
 }
 if(!opts.tile)throw Error('--tile is required: local OSM JSON or a published HTTPS URL');
 if(!opts.ref&&!opts.selector)throw Error('Provide --ref <World SHA> or --selector <local JS path>');
 if(!opts.name.length&&!opts.buildingId.length)throw Error('Provide --name or --building-id');
 return opts;
}
async function sourceText(location){
 if(/^https:\/\//.test(location)){
  const u=new URL(location);
  if(!['raw.githubusercontent.com','shuma-fujita.github.io'].includes(u.hostname))
   throw Error('Only trusted GitHub raw/Pages URLs are accepted');
  const response=await fetch(location,{signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Download failed: HTTP '+response.status+' '+u.pathname);
  const bytes=Number(response.headers.get('content-length')||0);
  if(bytes>45_000_000)throw Error('Input exceeds 45MB');
  const body=await response.text();
  if(body.length>45_000_000)throw Error('Input exceeds 45MB');
  return body;
 }
 if(/^https?:/.test(location))throw Error('Only HTTPS is supported');
 return readFile(location,'utf8');
}
async function selectorModule(source){
 // Komorebi's entrance-wall-selection.js is currently import-free.
 // Refuse if this stops being true, rather than silently diagnosing a
 // simplified or stale implementation.
 if(/^\s*import\s/m.test(source))throw Error('Selector imports other modules; update diagnostic loader');
 // Expose an existing private helper in the in-memory diagnostic copy only.
 // No source file in Komorebi is edited and selection behavior is unchanged.
 const diagnosticSource=source.replace(/^function frontageGroups\(/m,
  'export function frontageGroups(');
 return import('data:text/javascript;base64,'+Buffer.from(diagnosticSource).toString('base64'));
}
function originOf(map){
 const coords=map.elements.flatMap(e=>e.geometry||[]);
 const point=coords.find(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon))
  ||map.elements.find(e=>Number.isFinite(e.lat)&&Number.isFinite(e.lon));
 if(!point)throw Error('Tile contains no WGS84 coordinates');
 return {latitude:point.lat,longitude:point.lon};
}
function makeProject(origin){
 return p=>[(p.lon-origin.longitude)*111320*Math.cos(origin.latitude*Math.PI/180),
  -(p.lat-origin.latitude)*111320];
}
function inside(x,z,p){
 let yes=false;
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  const [ax,az]=p[i],[bx,bz]=p[j];
  if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)yes=!yes;
 }
 return yes;
}
function squaredPointToLine(x,z,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],den=dx*dx+dz*dz;
 const t=den?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/den)):0;
 return (x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2;
}
function closedGeometry(e,xy){
 if(!e.tags?.building||e.tags.building==='no'||!Array.isArray(e.geometry)||e.geometry.length<4)return null;
 const pts=e.geometry.map(xy);
 if(Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])>.5)return null;
 pts.pop();
 return pts.length>=3?pts:null;
}
const bounds=p=>[Math.min(...p.map(v=>v[0])),Math.max(...p.map(v=>v[0])),
 Math.min(...p.map(v=>v[1])),Math.max(...p.map(v=>v[1]))];
function nearestPOIToBuilding(building,pois,xy){
 return pois.filter(p=>{
  const [x,z]=xy(p);
  return inside(x,z,building.polygon)||
   building.polygon.some((a,i)=>squaredPointToLine(x,z,a,building.polygon[(i+1)%building.polygon.length])<=1.01);
 });
}
function rounded(v){return Math.round(v*100)/100;}
function cyclicGroups(indices,count){
 const selected=new Set(indices);
 const starts=indices.filter(i=>!selected.has((i+count-1)%count));
 if(!starts.length&&indices.length)starts.push(Math.min(...indices));
 const groups=[],visited=new Set();
 for(const start of starts){
  let run=[];
  for(let i=start;selected.has(i)&&!visited.has(i);i=(i+1)%count){run.push(i);visited.add(i);}
  if(run.length)groups.push(run);
 }
 return groups;
}

/** Diagnostic mirror of the map-builder's OSM geometry/neighbor/road inputs.
 * The actual selection functions are imported from the selected Komorebi SHA.
 */
export function diagnoseTile(map,selector,{name=[],buildingId=[],limit=15,origin=null}={}){
 if(!Array.isArray(map?.elements))throw Error('Expected OSM tile JSON with elements[]');
 const anchor=origin||originOf(map),xy=makeProject(anchor);
 const buildings=map.elements.flatMap(e=>{
  const polygon=closedGeometry(e,xy);
  return polygon?[{element:e,polygon,bounds:bounds(polygon)}]:[];
 });
 // Match map-builder's 50m building grid and +/-35m cell lookup.
 // A simple 35m bounding-box search is NOT equivalent near grid boundaries.
 const CELL=50,buildingCells=new Map();
 for(const building of buildings){
  const [minX,maxX,minZ,maxZ]=building.bounds;
  for(let x=Math.floor(minX/CELL);x<=Math.floor(maxX/CELL);x++)
   for(let z=Math.floor(minZ/CELL);z<=Math.floor(maxZ/CELL);z++){
    const key=x+','+z;
    if(!buildingCells.has(key))buildingCells.set(key,[]);
    buildingCells.get(key).push(building);
   }
 }
 const detailedRoads=map.elements.filter(e=>e.tags?.highway&&
  !['proposed','construction'].includes(e.tags.highway)).flatMap(e=>
  (e.geometry||[]).slice(1).map((p,i)=>({
   way_id:e.id,highway:e.tags.highway,pair:[xy(e.geometry[i]),xy(p)]
  })));
 const roads=detailedRoads.map(e=>e.pair);
 const matchingPOIs=map.elements.filter(e=>e.type==='node'&&
  Number.isFinite(e.lat)&&Number.isFinite(e.lon)&&name.some(q=>matches(e.tags,q)));
 const matchingNames=map.elements.filter(e=>name.some(q=>matches(e.tags,q)));
 const ids=new Set(buildingId.map(v=>String(v).replace(/^way\//,'')));
 const candidates=buildings.filter(b=>ids.has(String(b.element.id))||
  name.some(q=>matches(b.element.tags,q))||
  nearestPOIToBuilding(b,matchingPOIs,xy).length>0||
  matchingNames.some(p=>p.type!=='node'&&p.id===b.element.id));
 const selected=candidates.slice(0,limit).map(building=>{
  const {polygon,element,bounds:b}=building;
  const nearMap=new Map();
  for(let x=Math.floor((b[0]-35)/CELL);x<=Math.floor((b[1]+35)/CELL);x++)
   for(let z=Math.floor((b[2]-35)/CELL);z<=Math.floor((b[3]+35)/CELL);z++)
    for(const other of buildingCells.get(x+','+z)||[])
     if(other.element.id!==element.id)nearMap.set(other.element.id,other.polygon);
  const near=[...nearMap.values()];
  const blocked=selector.blockedBuildingWalls(polygon,near);
  const edges=selector.eligibleFacadeWalls(polygon,roads,near,0,blocked);
  const logos=selector.selectLogoWalls(polygon,roads,near,blocked);
  // Independent experiment; the actual Komorebi selection above remains unchanged.
  const proposal=proposeCentralFaceLogos(edges,polygon.length);
  // Independent review signals; never treat the current selector as ground truth.
  const naturalnessAudit={
   current:inspectFacadeSigns(edges,logos),
   prototype:inspectFacadeSigns(edges,proposal.chosen_logo_edges),
   prototype_geometry_stability:auditFacadeSegmentation(
    edges,polygon.length,proposeCentralFaceLogos,{splitCheckLimit:3})
  };
  const entrance=selector.selectEntranceWall(polygon,roads,near,4,blocked);
  // Capture the normals of obstructed walls too, without changing actual selection.
  const allEdges=selector.eligibleFacadeWalls(polygon,roads,near,0,new Set())
   .map(e=>({...e,blocked:blocked.has(e.i),roadEligible:e.roadEligible&&!blocked.has(e.i)}));
  const edgeByIndex=new Map(allEdges.map(edge=>[edge.i,edge]));
  const actualGroups=typeof selector.frontageGroups==='function'
   ?selector.frontageGroups(edges,polygon.length):null;
  const analyzed=actualGroups?analyzeFrontages(allEdges,actualGroups,logos)
   :{actual_frontage_groups:null,geometry_observations:null};
  const all=polygon.map((pt,i)=>{
   const b=polygon[(i+1)%polygon.length],e=edgeByIndex.get(i);
   const len=Math.hypot(b[0]-pt[0],b[1]-pt[1]);
   const source=roadSource(e,detailedRoads);
   return {index:i,length_m:rounded(len),
    outward_angle_degrees:e?rounded((Math.atan2(e.normal[1],e.normal[0])*180/Math.PI+360)%360):null,
    neighbor_blocked:blocked.has(i),road_facing:!!e?.road,
    road_obstructed:!!e?.roadBlocked,road_eligible:!!e?.roadEligible,
    road_distance_m:e?.road?rounded(e.road.distance):null,
    road_way_id:source?.way_id??null,road_highway:source?.highway??null,
    logo_drawable:len>=1.2,chosen_logo:logos.includes(i),chosen_door:entrance===i};
  });
  const longest=b=>b.reduce((v,e)=>v+e.length_m,0);
  return {
   osm_id:element.type+'/'+element.id,
   name:firstName(element.tags)||nearestPOIToBuilding(building,matchingPOIs,xy).map(p=>firstName(p.tags)).join('; '),
   nearby_buildings:near.length,roads_considered:roads.length,
   chosen_logo_edges:logos,chosen_door_edge:entrance,
   prototype_central_faces:proposal,
   naturalness_audit:naturalnessAudit,
   prototype_comparison:{unchanged:JSON.stringify([...logos].sort((a,b)=>a-b))===
    JSON.stringify([...proposal.chosen_logo_edges].sort((a,b)=>a-b)),
    existing_count:logos.length,proposed_count:proposal.chosen_logo_edges.length},
   actual_frontage_groups:analyzed.actual_frontage_groups,
   geometry_observations:analyzed.geometry_observations,
   edge_count:polygon.length,edges:all,
   hints:{
    multiple_signs:logos.length>1,
    road_eligible_walls:all.filter(x=>x.road_eligible).length,
    blocked_walls:all.filter(x=>x.neighbor_blocked).length
   }
  };
 });
 return {
  kind:'chappy-facade-diagnostic',schema_version:4,
  origin:{latitude:anchor.latitude,longitude:anchor.longitude},
  origin_exact_for_tile:!!origin,
  matched_buildings:candidates.length,reported_buildings:selected.length,
  named_poi_candidates:matchingPOIs.length,
  buildings:selected
 };
}
export async function runDiagnostic(opts){
 const selectorLocation=opts.selector||GITHUB_RAW+opts.ref+'/komorebi3d/maps/entrance-wall-selection.js';
 const gridLocation=opts.tileGrid||(opts.ref?GITHUB_RAW+opts.ref+'/komorebi3d/maps/tile-grid.js':null);
 const [tileText,selectorText]=await Promise.all([sourceText(opts.tile),sourceText(selectorLocation)]);
 const map=JSON.parse(tileText),selector=await selectorModule(selectorText);
 for(const key of ['eligibleFacadeWalls','blockedBuildingWalls','selectEntranceWall','selectLogoWalls'])
  if(typeof selector[key]!=='function')throw Error('Selector missing '+key);
 let origin=null;
 if(gridLocation&&map.tile){
  const grid=await selectorModule(await sourceText(gridLocation));
  origin=grid.tileCenterWgs84(map.tile);
 }
 const result=diagnoseTile(map,selector,{...opts,origin});
 result.source={tile:opts.tile,komorebi_ref:opts.ref||'local-selector',repository:opts.selector?'local-selector':'shuma-fujita/komorebi-world',selector:selectorLocation,
  projection:origin?'exact tileCenterWgs84':'approximate local anchor; rankings may differ on large tiles'};
 return result;
}
function usage(){return [
 'Read-only diagnostic of real OSM facade logo/door choices (devkit only).',
 '',
 'node osm-facade-diagnostics/facade-diagnostics.mjs --tile tile.json --ref <40-character-Komor​​ebi-SHA> --name 星乃珈琲店',
 'node osm-facade-diagnostics/facade-diagnostics.mjs --tile https://raw.githubusercontent.com/shuma-fujita/komorebi-world/<SHA>/komorebi3d/maps/data/tiles-2km-geofabrik/<tile-file>.json --ref <SHA> --name ローソン --name 鳥貴族',
 'node osm-facade-diagnostics/facade-diagnostics.mjs --tile tile.json --selector ../komorebi-world/komorebi3d/maps/entrance-wall-selection.js --building-id 123456',
 '',
 'Reads data and source only. Does not run inside Komorebi, edit code, or write files.',
 'Use a pinned SHA for reproducibility. --output json (default) or table.'
 ].join('\n');}
async function main(){
 const opts=parseArgs(process.argv.slice(2));
 if(opts.help){process.stdout.write(usage()+'\n');return;}
 const result=await runDiagnostic(opts);
 if(opts.output==='table'){
  for(const building of result.buildings){
   console.log('\n'+building.osm_id+' '+building.name+'; logo walls='+JSON.stringify(building.chosen_logo_edges)+
    '; door wall='+building.chosen_door_edge);
   console.table(building.edges);
   console.table(building.actual_frontage_groups||[]);
   console.log('Geometry observations: '+JSON.stringify(building.geometry_observations));
   console.log('Central-face prototype: '+JSON.stringify(building.prototype_central_faces));
   console.log('Neutral naturalness audit: '+JSON.stringify(building.naturalness_audit));
  }
  if(!result.buildings.length)console.log('No matching building; try --building-id or inspect the name/POI tags');
 }else if(!opts.output||opts.output==='json')console.log(JSON.stringify(result,null,2));
 else throw Error('--output must be json or table');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 main().catch(err=>{console.error('Facade diagnostic: '+err.message);process.exitCode=1;});
}
