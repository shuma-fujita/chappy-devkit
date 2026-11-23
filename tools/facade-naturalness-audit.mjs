/**
 * Independent, read-only geometric quality probes for facade placement.
 * These are review signals, NOT judgements that the current game or prototype is correct.
 * No brand/building ID assumptions. No app, render, or network dependencies.
 *
 * Partition tests freeze road/blocked eligibility for controlled comparison.
 * They do not recompute actual road intersections after an OSM split.
 */
const round = value => Math.round(value*100)/100;
const dot = (a,b) => a[0]*b[0] + a[1]*b[1];
const separation = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const COS_SIMILAR = Math.cos(25*Math.PI/180);

function chosenIndices(result) {
 const indices = Array.isArray(result) ? result : result?.chosen_logo_edges;
 if(!Array.isArray(indices)||!indices.every(Number.isInteger))
  throw Error('Selection must provide chosen_logo_edges or integer[]');
 return indices;
}
function physicalSigns(edges, chosen) {
 const by = new Map(edges.map(edge => [edge.i,edge]));
 return chosen.map(i => {
  const e = by.get(i);
  if(!e) throw Error('Chosen wall is missing from eligible edges: '+i);
  return {wall_index:i,center:[...e.mid],width_m:e.len,
   normal:[...e.normal],road_eligible:!!e.roadEligible,
   road_distance_m:Number.isFinite(e.road?.distance)?e.road.distance:null};
 });
}
function distanceBetweenSets(before,after){
 if(before.length!==after.length)return null;
 if(!before.length)return 0;
 const worst=(a,b)=>Math.max(...a.map(x=>Math.min(...b.map(y=>
  separation(x.center,y.center)))));
 return round(Math.max(worst(before,after),worst(after,before)));
}
function reindexed(edges, newIndex) {
 return edges.map(e=>({...e,i:newIndex(e.i),mid:[...e.mid]}));
}
function splitEdge(edges,splitAt){
 let result=[];
 for(const e of edges) {
  if(e.i!==splitAt) {result.push({...e,i:e.i>splitAt?e.i+1:e.i});continue;}
  const tangent=[-e.normal[1],e.normal[0]];
  const step=e.len/4;
  result.push({...e,i:e.i,len:e.len/2,
   mid:[e.mid[0]-tangent[0]*step,e.mid[1]-tangent[1]*step]});
  result.push({...e,i:e.i+1,len:e.len/2,
   mid:[e.mid[0]+tangent[0]*step,e.mid[1]+tangent[1]*step]});
 }
 return result;
}
/** Return observable, geometry-only properties of actual chosen sign walls. */
export function inspectFacadeSigns(edges,chosenLogoEdges){
 if(!Array.isArray(edges)||!Array.isArray(chosenLogoEdges))
  throw Error('Expected eligible edges and chosenLogoEdges');
 const signs=physicalSigns(edges,chosenLogoEdges);
 const closeParallelPairs=[];
 for(let i=0;i<signs.length;i++)for(let j=i+1;j<signs.length;j++){
  const a=signs[i],b=signs[j],d=separation(a.center,b.center);
  if(d<=12&&dot(a.normal,b.normal)>=COS_SIMILAR)
   closeParallelPairs.push({wall_a:a.wall_index,wall_b:b.wall_index,distance_m:round(d)});
 }
 return {
  sign_count:signs.length,
  signs:signs.map(s=>({...s,width_m:round(s.width_m),
   center:s.center.map(round),road_distance_m:s.road_distance_m===null?null:round(s.road_distance_m)})),
  review_signs_without_direct_road:signs.filter(s=>!s.road_eligible).map(s=>s.wall_index),
  review_signs_on_narrow_walls:signs.filter(s=>s.width_m<3).map(s=>s.wall_index),
  review_close_parallel_pairs:closeParallelPairs,
  note:'Review indicators only; a sign without a direct midpoint road hit may still be natural.'
 };
}
/** Run controlled, topology-preserving comparisons with identical road eligibility.
 * splitCheckLimit limits the number of observed split variants per building.
 * Positions are the actual wall midpoints where the current painter centers logos.
 */
export function auditFacadeSegmentation(edges,edgeCount,select,{
 splitCheckLimit=3,signMovementToleranceM=.5
}={}){
 if(!Number.isInteger(edgeCount)||edgeCount<3||!Array.isArray(edges)||
  typeof select!=='function'||!Number.isInteger(splitCheckLimit)||splitCheckLimit<0)
  throw Error('Invalid facade segmentation audit inputs');
 const seen=new Set();
 for(const e of edges){
  if(!Number.isInteger(e.i)||e.i<0||e.i>=edgeCount||seen.has(e.i)||
   !Number.isFinite(e.len)||e.len<0||
   !Array.isArray(e.mid)||e.mid.length!==2||e.mid.some(v=>!Number.isFinite(v))||
   !Array.isArray(e.normal)||e.normal.length!==2||e.normal.some(v=>!Number.isFinite(v)))
   throw Error('Invalid facade edge geometry');
  seen.add(e.i);
 }
 const before=physicalSigns(edges,chosenIndices(select(edges,edgeCount)));
 const variants=[];
 const compare=(kind, altered, count, extra={})=>{
  const after=physicalSigns(altered,chosenIndices(select(altered,count)));
  const countChanged=before.length!==after.length;
  const movement=distanceBetweenSets(before,after);
  variants.push({kind,...extra,old_count:before.length,new_count:after.length,
   count_changed:countChanged,max_center_shift_m:movement,
   geometry_sensitive:countChanged||(movement!==null&&movement>signMovementToleranceM)});
 };
 compare('reverse_winding',reindexed(edges,i=>edgeCount-1-i),edgeCount);
 if(edgeCount>=4){
  const startShift=Math.floor(edgeCount/2);
  compare('rotate_first_vertex',reindexed(edges,i=>(i-startShift+edgeCount)%edgeCount),edgeCount,
   {shift_vertices:startShift});
 }
 const by=new Map(edges.map(e=>[e.i,e]));
 const selected=before.map(s=>s.wall_index);
 const longest=[...edges].filter(e=>e.len>=1.2)
  .sort((a,b)=>b.len-a.len||a.i-b.i).map(e=>e.i);
 const targets=[...new Set([...selected,...longest])].slice(0,splitCheckLimit);
 for(const at of targets){
  if(!by.has(at)||by.get(at).len<=1e-7)continue;
  compare('split_one_wall',splitEdge(edges,at),edgeCount+1,
   {split_wall:at,split_original_length_m:round(by.get(at).len)});
 }
 return {baseline_sign_count:before.length,
  observations:inspectFacadeSigns(edges,before.map(s=>s.wall_index)),
  controlled_variants:variants,
  sensitive_variants:variants.filter(v=>v.geometry_sensitive).length,
  notes:[
   'No old-vs-new correctness assumption or naturalness score.',
   'Road eligibility and neighboring-building blockage are held fixed for split tests; visual quality is unverified.',
   'Movement uses sign centers on individual OSM walls, as in the current renderer.'
  ]};
}
