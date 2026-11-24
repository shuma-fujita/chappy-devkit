import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateEfficiency, evaluateEfficiencyCase } from '../evaluate-efficiency.mjs';

const base={
  work_elapsed_ms:1000, overhead_elapsed_ms:100,
  work_api_requests:10, overhead_api_requests:1,
  relevant_found:5, relevant_total:5, errors:0,
};
const candidate={
  work_elapsed_ms:700, overhead_elapsed_ms:200,
  work_api_requests:7, overhead_api_requests:5,
  relevant_found:5, relevant_total:5, errors:0,
};
const make=(overrides={})=>({
  task_id:'discovery-20261122-001',
  task_kind:'discovery',
  runner:'connector_procedure',
  source:'usage-monitor/docs/usage-observation-2026-11-22.md',
  same_commit:true,same_scope:true,quality_checked:true,
  baseline:{...base},
  candidate:{...candidate},
  ...overrides,
});
const withoutOverhead = run => {
  const {overhead_elapsed_ms,overhead_api_requests,...rest}=run;
  return rest;
};

test('net time includes baseline and candidate recording time',()=>{
  const result=evaluateEfficiencyCase(make());
  assert.equal(result.status,'net_faster');
  assert.equal(result.work_time.saved_ms,300);
  assert.equal(result.net_time.baseline_ms,1100);
  assert.equal(result.net_time.candidate_ms,900);
  assert.equal(result.net_time.saved_ms,200);
  assert.equal(result.net_time.reduction_pct,18.2);
  assert.equal(result.net_api.saved_requests,-1);
  assert.equal(result.net_api.reduction_pct,-9.1);
});
test('tool appears faster, but recording overhead reverses the benefit',()=>{
  const result=evaluateEfficiencyCase(make({
    candidate:{...candidate,work_elapsed_ms:800,overhead_elapsed_ms:400},
  }));
  assert.equal(result.work_time.saved_ms,200);
  assert.equal(result.net_time.saved_ms,-100);
  assert.equal(result.status,'net_slower');
});
test('quality regression never produces a productivity claim',()=>{
  for(const changed of [
    {...candidate,relevant_found:4},
    {...candidate,errors:1},
  ]){
    const r=evaluateEfficiencyCase(make({candidate:changed}));
    assert.equal(r.status,'quality_regression');
    assert.equal(r.net_time.saved_ms,null);
    assert.equal(r.net_api.saved_requests,null);
  }
});
test('missing either overhead prevents net comparison, not substituted by zero',()=>{
  for(const side of ['baseline','candidate']){
    const item=make({[side]:withoutOverhead(side==='baseline'?base:candidate)});
    const result=evaluateEfficiencyCase(item);
    assert.equal(result.status,'overhead_unmeasured');
    assert.equal(result.net_time.saved_ms,null);
    assert.equal(result.net_api.saved_requests,null);
  }
});
test('partially supplied overhead is rejected outright',()=>{
  const changed={...candidate};
  delete changed.overhead_api_requests;
  assert.throws(()=>evaluateEfficiencyCase(make({candidate:changed})),/Both overhead/);
});
test('comparison flags must all be true before net productivity result',()=>{
  for(const flag of ['same_commit','same_scope','quality_checked']){
    const r=evaluateEfficiencyCase(make({[flag]:false}));
    assert.equal(r.status,'not_comparable');
    assert.equal(r.net_time.saved_ms,null);
  }
});
test('different relevant-file totals cannot be compared',()=>{
  assert.equal(evaluateEfficiencyCase(make({candidate:{...candidate,relevant_total:6}})).status,'not_comparable');
});
test('all-zero baseline yields undefined percentages, not infinity',()=>{
  const r=evaluateEfficiencyCase(make({
    baseline:{...base,work_elapsed_ms:0,overhead_elapsed_ms:0,work_api_requests:0,overhead_api_requests:0},
  }));
  assert.equal(r.net_time.reduction_pct,null);
  assert.equal(r.net_api.reduction_pct,null);
  assert.equal(r.status,'net_slower');
});
test('rejects negative, missing, unsafe or noninteger values and source text',()=>{
  assert.throws(()=>evaluateEfficiencyCase(make({candidate:{...candidate,overhead_elapsed_ms:-1}})),/nonnegative/);
  assert.throws(()=>evaluateEfficiencyCase(make({candidate:{...candidate,work_api_requests:2.3}})),/nonnegative/);
  assert.throws(()=>evaluateEfficiencyCase(make({candidate:{...candidate,relevant_found:6}})),/exceeds/);
  assert.throws(()=>evaluateEfficiencyCase(make({baseline:{...base,work_elapsed_ms:undefined}})),/nonnegative/);
  assert.throws(()=>evaluateEfficiencyCase(make({token:'secret'})),/unsupported/);
  assert.throws(()=>evaluateEfficiencyCase(make({source:'../../secrets.md'})),/evidence/);
  assert.throws(()=>evaluateEfficiencyCase(make({task_id:'<script>'})),/task_id/);
});
test('unsafe integer arithmetic is blocked',()=>{
  const veryBig={...base,work_elapsed_ms:Number.MAX_SAFE_INTEGER,overhead_elapsed_ms:1};
  assert.throws(()=>evaluateEfficiencyCase(make({baseline:veryBig})),/safe integer/);
});
test('summary separates task types and never advertises global percent',()=>{
  const first=make();
  const second=make({task_id:'known-20261122-001',task_kind:'known_files',
    candidate:{...candidate,work_elapsed_ms:1200}});
  const result=evaluateEfficiency({schema_version:1,cases:[first,second]});
  assert.equal(result.groups.discovery.net_comparable_cases,1);
  assert.equal(result.groups.discovery.total_net_time_saved_ms,200);
  assert.equal(result.groups.known_files.slower,1);
  assert.equal(result.groups.other.net_comparable_cases,0);
  assert.equal(result.groups.other.total_net_time_saved_ms,null);
  assert.equal(Object.hasOwn(result,'overall_percent_faster'),false);
});
test('empty history stays unmeasured, not zero percent saved',()=>{
  const result=evaluateEfficiency({schema_version:1,cases:[]});
  assert.equal(result.cases.length,0);
  assert.equal(result.groups.discovery.total_net_time_saved_ms,null);
});
test('duplicate IDs and extra dataset fields are refused',()=>{
  assert.throws(()=>evaluateEfficiency({schema_version:1,cases:[make(),make()]}),/Duplicate/);
  assert.throws(()=>evaluateEfficiency({schema_version:1,cases:[],source_text:'secret'}),/unsupported/);
  assert.throws(()=>evaluateEfficiency({schema_version:2,cases:[]}),/schema_version/);
});
