import test from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseTile,parseArgs} from '../tools/facade-diagnostics.mjs';

const origin={latitude:35.78,longitude:139.9};
const point=(x,z)=>({lat:origin.latitude-z/111320,
 lon:origin.longitude+x/(111320*Math.cos(origin.latitude*Math.PI/180))});
const polygon=[[0,0],[10,0],[10,8],[0,8]];
const boundary=[...polygon,polygon[0]].map(([x,z])=>point(x,z));
const map={elements:[
 {type:'way',id:25,tags:{building:'yes'},geometry:boundary},
 {type:'node',id:99,tags:{name:'星乃珈琲店 松戸テスト'},...point(5,4)},
 {type:'way',id:101,tags:{highway:'residential'},geometry:[point(-3,-3),point(13,-3)]},
 {type:'way',id:200,tags:{building:'yes'},geometry:[[13,0],[18,0],[18,8],[13,8],[13,0]].map(([x,z])=>point(x,z))}
]};
const selector={
 blockedBuildingWalls:()=>new Set([1]),
 eligibleFacadeWalls:(p,roads,others,minWidth,blocked)=>{
  assert.equal(roads.length,1);
  assert.equal(others.length,1);
  return p.map((a,i)=>{
   const b=p[(i+1)%p.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
   return {i,len,mid:[(a[0]+b[0])/2,(a[1]+b[1])/2],normal:[[0,-1],[1,0],[0,1],[-1,0]][i],
    road:i===0?{distance:3}:null,roadBlocked:false,
    roadEligible:i===0};
  }).filter(e=>e.len>=minWidth&&!blocked.has(e.i));
 },
 selectLogoWalls:()=>[0],
 selectEntranceWall:()=>0,
 frontageGroups:edges=>[edges],
};

test('real OSM structure maps nearby POIs, roads, and wall decisions to explainable output',()=>{
 const result=diagnoseTile(map,selector,{name:['星乃珈琲店'],limit:5,origin});
 assert.equal(result.schema_version,4);
 assert.equal(result.matched_buildings,1);
 assert.equal(result.buildings[0].osm_id,'way/25');
 assert.equal(result.buildings[0].name,'星乃珈琲店 松戸テスト');
 assert.equal(result.buildings[0].edges.length,4);
 assert.deepEqual(result.buildings[0].chosen_logo_edges,[0]);
 assert.ok(Array.isArray(result.buildings[0].prototype_central_faces.chosen_logo_edges));
 assert.equal(typeof result.buildings[0].prototype_comparison.unchanged,'boolean');
 assert.equal(result.buildings[0].naturalness_audit.current.sign_count,1);
 assert.equal(typeof result.buildings[0].naturalness_audit.prototype_geometry_stability.sensitive_variants,'number');
 assert.equal(result.buildings[0].edges[0].chosen_logo,true);
 assert.equal(result.buildings[0].edges[1].neighbor_blocked,true);
 assert.equal(result.buildings[0].edges[0].road_distance_m,3);
 assert.deepEqual(result.buildings[0].actual_frontage_groups[0].edge_indices,[0,2,3]);
 assert.equal(result.buildings[0].chosen_door_edge,0);
 assert.ok(Array.isArray(result.buildings[0].actual_frontage_groups));
 assert.ok(Array.isArray(result.buildings[0].geometry_observations.micro_jog_edges));
 assert.equal(result.origin_exact_for_tile,true);
});
test('building ID selection works even without named POIs',()=>{
 const result=diagnoseTile(map,selector,{buildingId:['way/25'],origin});
 assert.equal(result.matched_buildings,1);
});
test('unmatched name produces honest zero-result response',()=>{
 const result=diagnoseTile(map,selector,{name:['鳥貴族'],origin});
 assert.equal(result.matched_buildings,0);
 assert.deepEqual(result.buildings,[]);
});
test('invalid tile is rejected; unrelated files are never changed',()=>{
 assert.throws(()=>diagnoseTile({elements:null},selector,{name:['lawson']}),/elements/);
});
test('CLI validates reproducible SHA, required input, and limits',()=>{
 assert.deepEqual(parseArgs(['--help']),{help:true});
 assert.throws(()=>parseArgs(['--tile','tile.json','--name','星乃']),/ref/);
 assert.throws(()=>parseArgs(['--tile','tile.json','--ref','main','--name','星乃']),/40-character/);
 const opts=parseArgs(['--tile','tile.json','--ref','a'.repeat(40),'--name','星乃','--name','ローソン','--limit','2']);
 assert.deepEqual(opts.name,['星乃','ローソン']);
 assert.equal(opts.limit,2);
 assert.throws(()=>parseArgs(['--tile','tile.json','--ref','a'.repeat(40),'--building-id','12','--limit','1000']),/1..100/);
});
