/** Experimental, read-only facade logo placement. NOT used by Komorebi.
 * Input edges must be the results of the exact pinned eligibleFacadeWalls()
 * called with minWidth=0, and therefore exclude blocked walls.
 *
 * Different OSM vertex densities must not create extra representative faces.
 * Very short 90-degree jogs bridge near-parallel neighbors; true corners remain.
 * The *number of representative faces*, not raw edge count, determines center.
 */
const COS_CORNER=Math.cos(70*Math.PI/180);
const COS_JOG_NEIGHBOR=Math.cos(25*Math.PI/180);
const COS_FACE=Math.cos(40*Math.PI/180);
const MAX_JOG_M=.75;
const MIN_LOGO_WIDTH_M=1.2;
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const length=edges=>edges.reduce((sum,e)=>sum+e.len,0);
// Stable physical-world ordering when OSM's arbitrary first vertex changes.
// Road visibility and distance come first; exact ties use direction/position.
function physicalTie(a,b){
 const heading=e=>(Math.atan2(e.normal[1],e.normal[0])+2*Math.PI)%(2*Math.PI);
 const delta=heading(a)-heading(b);
 if(Math.abs(delta)>1e-9)return delta;
 if(Array.isArray(a.mid)&&Array.isArray(b.mid)){
  if(Math.abs(a.mid[0]-b.mid[0])>1e-8)return a.mid[0]-b.mid[0];
  if(Math.abs(a.mid[1]-b.mid[1])>1e-8)return a.mid[1]-b.mid[1];
 }
 return a.i-b.i;
}
function anchorEdge(a,b){
 if(a.roadEligible!==b.roadEligible)return Number(b.roadEligible)-Number(a.roadEligible);
 const ar=a.roadEligible&&Number.isFinite(a.road?.distance)?a.road.distance:Infinity;
 const br=b.roadEligible&&Number.isFinite(b.road?.distance)?b.road.distance:Infinity;
 if(Math.abs(ar-br)>1e-8)return ar-br;
 if(Math.abs(a.len-b.len)>1e-8)return b.len-a.len;
 return physicalTie(a,b);
}

function cyclicGroups(edges,edgeCount,bridgeEdges){
 const by=new Map(edges.map(e=>[e.i,e]));
 const joins=(i,j)=>{
  const a=by.get(i),b=by.get(j);
  return !!a&&!!b&&(dot(a.normal,b.normal)>COS_CORNER||bridgeEdges.has(i));
 };
 let starts=edges.filter(e=>!joins((e.i+edgeCount-1)%edgeCount,e.i));
 // If a smooth outline has no boundary, start in a predictable location.
 if(!starts.length&&edges.length)starts=[edges.slice().sort(anchorEdge)[0]];
 const groups=[],visited=new Set();
 for(const first of starts){
  if(visited.has(first.i))continue;
  const run=[];
  for(let i=first.i;!visited.has(i);i=(i+1)%edgeCount){
   const edge=by.get(i);
   if(!edge)break;
   run.push(edge);visited.add(i);
   if(!joins(i,(i+1)%edgeCount))break;
  }
  if(run.length)groups.push(run);
 }
 return groups;
}
function findMicroJogBridges(edges,edgeCount){
 const by=new Map(edges.map(edge=>[edge.i,edge]));
 const bridges=new Set(),microEdges=new Set();
 for(const e of edges){
  const prev=by.get((e.i+edgeCount-1)%edgeCount);
  const next=by.get((e.i+1)%edgeCount);
  if(!prev||!next||e.len<1e-7||e.len>MAX_JOG_M)continue;
  if(dot(prev.normal,next.normal)<COS_JOG_NEIGHBOR)continue;
  if(dot(prev.normal,e.normal)>COS_CORNER||dot(e.normal,next.normal)>COS_CORNER)continue;
  bridges.add(prev.i);bridges.add(e.i);microEdges.add(e.i);
 }
 return {bridges,microEdges};
}
function representativeFaces(run,microEdges){
 const logical=run.filter(e=>!microEdges.has(e.i)&&e.len>1e-7);
 const faces=[];
 for(const edge of logical){
  let last=faces.at(-1);
  const basis=last&&Math.hypot(last.nx,last.nz)>1e-6
   ?[last.nx, last.nz].map(x=>x/Math.hypot(last.nx,last.nz)):null;
  if(!last||!basis||dot(basis,edge.normal)<COS_FACE){
   last={edges:[],nx:0,nz:0};faces.push(last);
  }
  last.edges.push(edge);
  last.nx+=edge.normal[0]*edge.len;
  last.nz+=edge.normal[1]*edge.len;
 }
 return faces.map(face=>({
  edge_indices:face.edges.map(e=>e.i),
  length_m:length(face.edges),
  road_length_m:length(face.edges.filter(e=>e.roadEligible)),
  edges:face.edges
 }));
}
function centralRepresentative(faces){
 if(!faces.length)return null;
 // Same middle choice as the door selector, but over logical face groups.
 const mid=Math.floor((faces.length-1)/2);
 if(faces.length%2)return faces[mid];
 return faces[mid].length_m>=faces[mid+1].length_m?faces[mid]:faces[mid+1];
}
function pickWall(face){
 const choices=face.edges.filter(e=>e.len>=MIN_LOGO_WIDTH_M);
 if(!choices.length)return -1;
 const total=length(face.edges),max=Math.max(...choices.map(e=>e.len));
 const comfortable=Math.min(3,max);
 let offset=0;
 const candidates=face.edges.flatMap(e=>{
  const midpoint=offset+e.len/2;offset+=e.len;
  return e.len>=MIN_LOGO_WIDTH_M?[{
   edge:e,centralDistance:Math.abs(midpoint-total/2),fits:e.len>=comfortable-1e-8
  }]:[];
 });
 candidates.sort((a,b)=>Number(b.fits)-Number(a.fits)||
  a.centralDistance-b.centralDistance||b.edge.len-a.edge.len||
  physicalTie(a.edge,b.edge));
 return candidates[0].edge.i;
}
/** Read-only proposal, keeping actual selector logic independent and intact.
 * Returns an audit trail (group -> faces -> picked wall) for comparison.
 */
export function proposeCentralFaceLogos(edges,edgeCount){
 if(!Number.isInteger(edgeCount)||edgeCount<3||!Array.isArray(edges))
  throw Error('Expected polygon edge count >= 3 and eligible edge array');
 const unique=new Set();
 for(const edge of edges){
  if(!Number.isInteger(edge.i)||edge.i<0||edge.i>=edgeCount||unique.has(edge.i)||
    !Number.isFinite(edge.len)||edge.len<0||!Array.isArray(edge.normal)||
    edge.normal.length!==2||edge.normal.some(v=>!Number.isFinite(v)))
   throw Error('Invalid eligible facade edge');
  unique.add(edge.i);
 }
 const {bridges,microEdges}=findMicroJogBridges(edges,edgeCount);
 const groups=cyclicGroups(edges,edgeCount,bridges);
 // A tiny road-facing wall alone must not make a large facade road-facing.
 const roadGroups=groups.filter(run=>run.some(e=>e.roadEligible));
 const qualified=roadGroups.filter(run=>run.some(e=>e.roadEligible&&e.len>=MIN_LOGO_WIDTH_M));
 // An existing tiny road hit must not switch the whole building to no-road fallback.
 const selected=roadGroups.length?qualified:groups;
 const picked=[],details=[];
 for(const run of groups){
  const faces=representativeFaces(run,microEdges);
  const eligible=selected.includes(run);
  // Don't count entirely non-drawable faces as a central sign candidate.
  const drawable=faces.filter(f=>f.edges.some(e=>e.len>=MIN_LOGO_WIDTH_M));
  const selectedFace=eligible?centralRepresentative(drawable):null;
  const wall=selectedFace?pickWall(selectedFace):-1;
  if(wall>=0)picked.push(wall);
  details.push({
   edge_indices:run.map(e=>e.i),
   micro_bridge_edges:run.filter(e=>microEdges.has(e.i)).map(e=>e.i),
   representative_faces:faces.map(f=>({edge_indices:f.edge_indices,
    length_m:+f.length_m.toFixed(2),road_length_m:+f.road_length_m.toFixed(2)})),
   road_qualified:qualified.includes(run),
   selected:eligible,
   chosen_logo_edge:wall
  });
 }
 return {chosen_logo_edges:picked,representative_groups:details};
}
