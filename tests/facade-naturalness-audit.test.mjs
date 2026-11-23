import test from 'node:test';
import assert from 'node:assert/strict';
import {auditFacadeSegmentation,inspectFacadeSigns} from '../tools/facade-naturalness-audit.mjs';
import {proposeCentralFaceLogos} from '../tools/facade-central-faces.mjs';

const u=a=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)];
const make=(values)=>values.map(([len,heading,road],i)=>({
 i,len,normal:u(heading),mid:[i*20,heading],roadEligible:!!road,
 road:road?{distance:3}:null
}));
const audit=(edges,limit=2)=>auditFacadeSegmentation(
 edges,edges.length,proposeCentralFaceLogos,{splitCheckLimit:limit});

test('does not assume old or new logo count is naturalness ground truth',()=>{
 const edges=make([[10,0,1],[10,90,1],[10,180,0],[10,270,0]]);
 const obs=inspectFacadeSigns(edges,[0,1]);
 assert.equal(obs.sign_count,2);
 assert.deepEqual(obs.review_signs_without_direct_road,[]);
 assert.deepEqual(obs.review_signs_on_narrow_walls,[]);
 assert.deepEqual(obs.review_close_parallel_pairs,[]);
});

test('14m wall split into two halves moves wall-centered sign by 3.5m',()=>{
 const report=audit(make([[14,0,1],[10,90,0],[14,180,0],[10,270,0]]),1);
 const split=report.controlled_variants.find(v=>v.kind==='split_one_wall');
 assert.equal(split.old_count,1);
 assert.equal(split.new_count,1);
 assert.equal(split.max_center_shift_m,3.5);
 assert.equal(split.geometry_sensitive,true);
});

test('splitting a 1.5m logo wall can remove the only logo',()=>{
 const report=audit(make([[1.5,0,1],[6,90,0],[1.5,180,0],[6,270,0]]),1);
 const split=report.controlled_variants.find(v=>v.kind==='split_one_wall');
 assert.equal(split.old_count,1);
 assert.equal(split.new_count,0);
 assert.equal(split.count_changed,true);
 assert.equal(split.max_center_shift_m,null);
});

test('reversing a gradually curved frontage can change the chosen physical wall',()=>{
 const report=audit(make([[6,0,1],[6,15,1],[6,30,1],[6,45,1],[6,60,1],
  [6,75,1],[6,90,1],[15,180,0],[15,270,0]]),1);
 const reverse=report.controlled_variants.find(v=>v.kind==='reverse_winding');
 assert.equal(reverse.count_changed,false);
 assert.equal(reverse.geometry_sensitive,true);
 assert.ok(reverse.max_center_shift_m>1);
});

test('simple corner keeps the two physical logo locations if winding reverses',()=>{
 const report=audit(make([[12,0,1],[8,90,1],[12,180,0],[8,270,0]]),0);
 assert.equal(report.baseline_sign_count,2);
 assert.equal(report.controlled_variants.find(v=>v.kind==='reverse_winding').geometry_sensitive,false);
});

test('off-road or narrow signs are review signals, never automatic failures',()=>{
 const edges=make([[2,0,0],[10,90,1],[10,180,0],[10,270,0]]);
 const obs=inspectFacadeSigns(edges,[0]);
 assert.deepEqual(obs.review_signs_without_direct_road,[0]);
 assert.deepEqual(obs.review_signs_on_narrow_walls,[0]);
 assert.equal(Object.hasOwn(obs,'pass'),false);
});

test('near parallel signs are flagged for review without declaring duplicate',()=>{
 const edges=make([[8,0,1],[10,90,1],[8,180,1],[10,270,1]]);
 edges[2].normal=u(6);
 edges[2].mid=[8,1];
 const obs=inspectFacadeSigns(edges,[0,2]);
 assert.deepEqual(obs.review_close_parallel_pairs,[{wall_a:0,wall_b:2,distance_m:8.06}]);
});

test('invalid and duplicated edges are rejected rather than silently skipped',()=>{
 const edges=make([[8,0,1],[10,90,1],[8,180,0],[10,270,0]]);
 assert.throws(()=>auditFacadeSegmentation(edges.map(e=>({...e,i:0})),4,proposeCentralFaceLogos),/Invalid facade edge/);
 assert.throws(()=>auditFacadeSegmentation(edges,4,null),/Invalid facade segmentation audit/);
});
