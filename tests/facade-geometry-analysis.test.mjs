import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeFrontages, roadSource, turnDegrees} from '../tools/facade-geometry-analysis.mjs';
const unit = angle => [Math.cos(angle*Math.PI/180), Math.sin(angle*Math.PI/180)];
const edge=(i,len,angle,opts={})=>({i,len,normal:unit(angle),blocked:false,roadEligible:true,...opts});

test('observes gradual 90-degree bend inside a single continuous group',()=>{
 const first=[edge(0,20.25,15.4),edge(1,7.27,330.8),edge(2,1.42,284)];
 const result=analyzeFrontages(first,[first],[0]);
 const g=result.actual_frontage_groups[0];
 assert.equal(g.gradual_major_bend,true);
 assert.equal(g.frontage_midpoint_edge,0);
 assert.equal(g.chosen_wall_contains_frontage_midpoint,true);
 assert.ok(Math.abs(g.chosen_wall_midpoint_offset_m-4.345)<.01);
 assert.deepEqual(result.geometry_observations.gradual_major_bend_groups,[0]);
});

test('micro-jog is detected only when a tiny edge separates near-parallel neighbors',()=>{
 const edges=[edge(0,1.42,284),edge(1,.44,9.4),edge(2,3.85,281),edge(3,2,195)];
 const result=analyzeFrontages(edges,[[edges[0]],[edges[1]],[edges[2]],[edges[3]]],[0,2]);
 assert.deepEqual(result.geometry_observations.micro_jog_edges.map(e=>e.edge_index),[1]);
});

test('true orthogonal large street faces remain distinct without false micro-jog',()=>{
 const edges=[edge(0,12,0),edge(1,10,90),edge(2,12,180),edge(3,10,270)];
 const result=analyzeFrontages(edges,edges.map(e=>[e]),[0,1]);
 assert.deepEqual(result.geometry_observations.micro_jog_edges,[]);
 assert.deepEqual(result.geometry_observations.gradual_major_bend_groups,[]);
 assert.deepEqual(result.actual_frontage_groups.map(g=>g.chosen_logo_edges),[[0],[1],[],[]]);
});

test('blocked walls cannot count as micro-jog connections',()=>{
 const edges=[edge(0,3,284),edge(1,.44,9.4,{blocked:true}),edge(2,3,281)];
 assert.deepEqual(analyzeFrontages(edges,[[edges[0]],[edges[2]]],[0,2]).geometry_observations.micro_jog_edges,[]);
});

test('nearest eligible road retains highway tag and original way ID',()=>{
 const target={len:10,mid:[0,0],normal:[1,0],road:{distance:2}};
 const segments=[
  {way_id:20,highway:'footway',pair:[[5,-3],[5,3]]},
  {way_id:19,highway:'steps',pair:[[2,-3],[2,3]]}
 ];
 assert.deepEqual(roadSource(target,segments),{way_id:19,highway:'steps',distance_m:2});
 assert.equal(roadSource({...target,road:{distance:1}},segments),null);
 assert.equal(turnDegrees(unit(284),unit(281)),3);
});
