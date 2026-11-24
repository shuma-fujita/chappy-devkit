import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { refreshDashboard, validateEvents } from '../refresh-dashboard.mjs';

const fixture = name => readFileSync(fileURLToPath(new URL('../../' + name, import.meta.url)), 'utf8');
const index = fixture('usage-monitor/dashboard/index.html');
const measurements = JSON.parse(fixture('evaluation/data/measurement-pairs.json'));
const usage = JSON.parse(fixture('usage-monitor/data/usage-events.json'));
const efficiency = JSON.parse(fixture('evaluation/data/efficiency-cases.json'));

test('standalone dashboard includes exactly three real comparisons and the reported guidance use', () => {
  const report = refreshDashboard(index, measurements, usage, '2026-11-22',efficiency);
  const extract = /<script type="application\/json" id="dashboard-data">\s*([\s\S]*?)\s*<\/script>/;
  const data = JSON.parse(report.match(extract)[1]);
  assert.equal(data.measurements.cases.length, 3);
  assert.equal(data.usage.events.filter(e => e.kind === 'connector_guidance_reported').length, 1);
  assert.equal(data.usage.events.filter(e => e.kind === 'node_file_scout_executed').length, 0);
  assert.ok(report.includes('実開発全体の生産性向上'));
  assert.ok(report.includes('未算定'));
});
test('updating the dashboard twice using the same data is idempotent', () => {
  const updated = refreshDashboard(index, measurements, usage, '2026-11-22',efficiency);
  assert.equal(updated, refreshDashboard(updated, measurements, usage, '2026-11-22',efficiency));
});
test('dashboard refresh escapes HTML breakouts from evidence and task labels', () => {
  const malicious = structuredClone(usage);
  malicious.events[0].task = '</script><script>alert(1)</script>';
  const updated = refreshDashboard(index, measurements, malicious, '2026-11-22',efficiency);
  assert.ok(!updated.includes('</script><script>alert(1)</script>'));
  assert.ok(updated.includes('\\u003c/script>'));
});
test('invalid usage types or unexpected fields are rejected', () => {
  assert.throws(() => validateEvents({schema_version:1,events:[{...usage.events[0],token:'secret'}]}), /Invalid/);
  assert.throws(() => validateEvents({...usage,extra:true}), /Invalid/);
  assert.throws(() => validateEvents({schema_version:1,events:[{...usage.events[0],kind:'imaginary'}]}), /Invalid/);
});
test('metrics with source text are rejected before being embedded', () => {
  const bad=structuredClone(measurements);bad.cases[0].source_text='secret';
  assert.throws(() => refreshDashboard(index,bad,usage,'2026-11-22',efficiency), /unsupported fields/);
});
test('missing or duplicated markers cannot silently overwrite unrelated files', () => {
  assert.throws(()=>refreshDashboard('<html></html>',measurements,usage,'2026-11-22',efficiency),/markers/);
  assert.throws(()=>refreshDashboard(index+index,measurements,usage,'2026-11-22',efficiency),/markers/);
});

test('monitor must show all data with JavaScript disabled (iOS file preview)', () => {
  const rendered=refreshDashboard(index, measurements, usage, '2026-11-22',efficiency);
  // All bars, counts and history items must exist as ordinary DOM HTML.
  assert.equal((rendered.match(/class="pair"/g) || []).length, measurements.cases.length * 4);
  assert.equal((rendered.match(/class="history-item"/g) || []).length, usage.events.length);
  assert.ok(rendered.includes('<h3>API操作回数</h3>'));
  assert.ok(rendered.includes('<h3>処理時間</h3>'));
  assert.ok(rendered.includes('GitHub連携の実利用'));
  assert.ok(rendered.includes('API操作 6回'));
  assert.ok(!rendered.includes('id="modeTime"'));
  assert.equal((rendered.match(/<script/g)||[]).length,1);
  assert.ok(rendered.includes('type="application/json"'));
});
test('new observations are rendered statically without a preview refresh script', () => {
  const next = structuredClone(usage);
  next.events.push({
    date:'2026-11-22',kind:'connector_workflow_observed',
    task:'another directly witnessed GitHub investigation',
    evidence:'usage-monitor/docs/usage-observation-2026-11-22.md',
    verification:'direct_tool_observation',event_id:'example-observation-001',
    api_requests:2,files_read:1,
  });
  const rendered=refreshDashboard(index,measurements,next,'2026-11-22',efficiency);
  assert.ok(rendered.includes('another directly witnessed GitHub investigation'));
  assert.ok(rendered.includes('API 2回'));
  assert.equal((rendered.match(/class="history-item"/g)||[]).length, next.events.length);
});

test('net efficiency shows missing measured recording costs rather than claiming a speedup',()=>{
 const page=refreshDashboard(index,measurements,usage,'2026-11-22',efficiency);
 assert.ok(page.includes('記録コスト込みの作業効率'));
 assert.ok(page.includes('正味の合計短縮'));
 assert.ok(page.includes('未算定'));
 assert.ok(page.includes('計測・記録'));
});
test('net efficiency section is rebuilt in static HTML when a fully measured case is added',()=>{
 const extra={schema_version:1,cases:[{
   task_id:'case-20261122-001',task_kind:'discovery',runner:'connector_procedure',
   source:'usage-monitor/docs/usage-observation-2026-11-22.md',
   same_commit:true,same_scope:true,quality_checked:true,
   baseline:{work_elapsed_ms:2000,overhead_elapsed_ms:100,work_api_requests:10,
     overhead_api_requests:1,relevant_found:4,relevant_total:4,errors:0},
   candidate:{work_elapsed_ms:1500,overhead_elapsed_ms:200,work_api_requests:8,
     overhead_api_requests:2,relevant_found:4,relevant_total:4,errors:0},
 }]};
 const page=refreshDashboard(index,measurements,usage,'2026-11-22',extra);
 assert.ok(page.includes('0.40秒'));
 assert.ok(page.includes('正味 2.10秒 → 1.70秒'));
 assert.ok(page.includes('総API操作 11回 → 10回'));
 assert.equal((page.match(/<script/g)||[]).length,1);
 assert.equal(page,refreshDashboard(page,measurements,usage,'2026-11-22',extra));
});
test('malformed efficiency source is rejected before dashboard modification',()=>{
 const bad={schema_version:1,cases:[{user_secret:'no'}]};
 assert.throws(()=>refreshDashboard(index,measurements,usage,'2026-11-22',bad),/unsupported/);
 assert.throws(()=>refreshDashboard(index,measurements,usage,'2026-11-22'),/Invalid dataset|Expected|Invalid/);
});
