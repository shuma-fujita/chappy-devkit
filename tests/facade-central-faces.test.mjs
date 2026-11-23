import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeCentralFaceLogos} from '../tools/facade-central-faces.mjs';
const unit=degree=>[Math.cos(degree*Math.PI/180),Math.sin(degree*Math.PI/180)];
const e=(i,len,angle,roadEligible=true)=>({i,len,normal:unit(angle),roadEligible});
const run=edges=>proposeCentralFaceLogos(edges,edges.length);

test('Hoshino-like frontage counts three major directional faces and selects the middle',()=>{
 const result=run([e(0,20.25,15.4),e(1,7.27,330.8),e(2,1.42,284),
  e(3,.44,9.4),e(4,3.85,281),e(5,.49,204),e(6,.89,282.3),
  e(7,12.26,193.2,false),e(8,1.09,106.6,false),e(9,3.87,194.4,false),
  e(10,.63,111.7,false),e(11,9.19,192.9,false),e(12,8.72,102.8,false)]);
 assert.deepEqual(result.chosen_logo_edges,[1]);
 const front=result.representative_groups.find(g=>g.chosen_logo_edge===1);
 assert.deepEqual(front.micro_bridge_edges,[3,5]);
 assert.deepEqual(front.representative_faces.map(f=>f.edge_indices),[[0],[1],[2,4,6]]);
});

test('true corner has two independent logo groups, no brand special-cases',()=>{
 const result=run([e(0,13,0),e(1,11,90,false),e(2,13,180,false),e(3,11,270)]);
 assert.deepEqual(result.chosen_logo_edges.sort((a,b)=>a-b),[0,3]);
});

test('collinear OSM subdivisions count as one representative face',()=>{
 const result=run([e(0,5,0),e(1,5,0),e(2,5,0),e(3,15,90,false),
  e(4,15,180,false),e(5,15,270,false)]);
 assert.deepEqual(result.chosen_logo_edges,[1]);
});

test('gradual curved front is one continuous road-facing group',()=>{
 const result=run([e(0,7,0),e(1,7,15),e(2,7,30),e(3,7,45),e(4,7,60),
  e(5,7,75),e(6,12,180,false),e(7,12,270,false)]);
 const front=result.representative_groups.find(g=>g.edge_indices.includes(0));
 assert.ok(front.edge_indices.includes(5));
 assert.equal(front.selected,true);
 assert.equal(front.chosen_logo_edge>=0,true);
});

test('one tiny road facing edge does not qualify a large facade',()=>{
 const result=run([e(0,10,0,false),e(1,.4,0,true),e(2,10,0,false),
  e(3,15,90,false),e(4,20,180,false),e(5,15,270,false)]);
 assert.equal(result.representative_groups.find(g=>g.edge_indices.includes(1)).road_qualified,false);
 assert.deepEqual(result.chosen_logo_edges,[]);
});

test('blocked gap does not connect disconnected frontage runs',()=>{
 const result=proposeCentralFaceLogos([e(0,7,0),e(2,7,0),e(3,8,90,false),e(4,14,180,false),e(5,8,270,false)],6);
 assert.ok(!result.representative_groups.some(g=>g.edge_indices.includes(0)&&g.edge_indices.includes(2)));
});

test('even two faces choose the longer central face',()=>{
 const result=run([e(0,12,0),e(1,8,45),e(2,15,135,false),e(3,20,235,false)]);
 assert.ok(result.chosen_logo_edges.includes(0));
});

test('cyclic wrap-around joins physical front across 0 and last',()=>{
 const result=run([e(0,5,0),e(1,10,90,false),e(2,15,180,false),e(3,10,270,false),e(4,5,0)]);
 assert.ok(result.representative_groups.some(g=>g.edge_indices.includes(0)&&g.edge_indices.includes(4)));
});

test('reject malformed candidate edges',()=>{
 assert.throws(()=>proposeCentralFaceLogos([e(0,4,0),e(0,6,20)],3),/Invalid/);
 assert.throws(()=>proposeCentralFaceLogos([],2),/Expected polygon/);
});

test('changing the OSM start vertex does not move the sign on real-coordinate facades',()=>{
 const scenarios=[
  [[20.25,15.4,1],[7.27,330.8,1],[1.42,284,1],[.44,9.4,1],
   [3.85,281,1],[.49,204,1],[.89,282.3,1],[12.26,193.2,0],
   [1.09,106.6,0],[3.87,194.4,0],[.63,111.7,0],[9.19,192.9,0],[8.72,102.8,0]],
  [[5,0,1],[10,90,0],[15,180,0],[10,270,0],[5,0,1]],
  Array.from({length:16},(_,i)=>[2,i*22.5,1]),
 ];
 for(const original of scenarios){
  const n=original.length;
  const make=(shift=0)=>Array.from({length:n},(_,i)=>{
   const index=(i+shift)%n,[len,heading,road]=original[index];
   const normal=unit(heading);
   return {i,len,normal,roadEligible:!!road,
    mid:[Math.cos(heading*Math.PI/180)*100+index/100,
     Math.sin(heading*Math.PI/180)*100+index/10]};
  });
  const base=proposeCentralFaceLogos(make(),n).chosen_logo_edges;
  for(let shift=1;shift<n;shift++){
   const actual=proposeCentralFaceLogos(make(shift),n).chosen_logo_edges
    .map(index=>(index+shift)%n).sort((a,b)=>a-b);
   assert.deepEqual(actual,base.slice().sort((a,b)=>a-b));
  }
 }
});
