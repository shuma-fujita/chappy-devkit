import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { refreshDashboard, validateEvents } from '../tools/refresh-dashboard.mjs';

const fixture = name => readFileSync(fileURLToPath(new URL('../' + name, import.meta.url)), 'utf8');
const index = fixture('dashboard/index.html');
const measurements = JSON.parse(fixture('data/measurement-pairs.json'));
const usage = JSON.parse(fixture('data/usage-events.json'));

test('standalone dashboard includes exactly three real comparisons and the reported guidance use', () => {
  const report = refreshDashboard(index, measurements, usage, '2026-11-22');
  const extract = /<script type="application\/json" id="dashboard-data">\s*([\s\S]*?)\s*<\/script>/;
  const data = JSON.parse(report.match(extract)[1]);
  assert.equal(data.measurements.cases.length, 3);
  assert.equal(data.usage.events.filter(e => e.kind === 'connector_guidance_reported').length, 1);
  assert.equal(data.usage.events.filter(e => e.kind === 'node_file_scout_executed').length, 0);
  assert.ok(report.includes('実開発の生産性向上'));
  assert.ok(report.includes('未算定'));
});
test('updating the dashboard twice using the same data is idempotent', () => {
  const updated = refreshDashboard(index, measurements, usage, '2026-11-22');
  assert.equal(updated, refreshDashboard(updated, measurements, usage, '2026-11-22'));
});
test('dashboard refresh escapes HTML breakouts from evidence and task labels', () => {
  const malicious = structuredClone(usage);
  malicious.events[0].task = '</script><script>alert(1)</script>';
  const updated = refreshDashboard(index, measurements, malicious, '2026-11-22');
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
  assert.throws(() => refreshDashboard(index,bad,usage,'2026-11-22'), /unsupported fields/);
});
test('missing or duplicated markers cannot silently overwrite unrelated files', () => {
  assert.throws(()=>refreshDashboard('<html></html>',measurements,usage,'2026-11-22'),/markers/);
  assert.throws(()=>refreshDashboard(index+index,measurements,usage,'2026-11-22'),/markers/);
});
