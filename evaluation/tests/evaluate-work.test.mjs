import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateCase, evaluateWork } from '../evaluate-work.mjs';

const build = ({kind = 'discovery', runner = 'connector_procedure', changes = {}} = {}) => ({
  task_kind: kind,
  runner,
  source: 'file-scout/validation/benchmark-discovery-2026-11-22.md',
  same_commit: true,
  same_scope: true,
  quality_checked: true,
  baseline: {api_requests: 9, elapsed_ms: 1764, relevant_found: 6, relevant_total: 6, errors: 0},
  candidate: {api_requests: 7, elapsed_ms: 1055, relevant_found: 6, relevant_total: 6, errors: 0},
  ...changes,
});

test('comparable same-commit discovery evidence reports 22.2% fewer calls', () => {
  const r = evaluateCase(build());
  assert.equal(r.status, 'fewer_requests');
  assert.equal(r.api_requests.reduction_pct, 22.2);
  assert.equal(r.coverage.candidate, 1);
  assert.equal(r.runner, 'connector_procedure');
});
test('known-path extra tree request is not called an improvement', () => {
  const r = evaluateCase(build({kind: 'known_files', changes: {
    baseline: {api_requests: 6, elapsed_ms: 1283, relevant_found: 5, relevant_total: 5, errors: 0},
    candidate: {api_requests: 7, elapsed_ms: 1581, relevant_found: 5, relevant_total: 5, errors: 0},
  }}));
  assert.equal(r.status, 'more_requests');
  assert.equal(r.api_requests.reduction_pct, -16.7);
});
test('coverage regression overrides savings', () => {
  const r = evaluateCase(build({changes: {candidate: {api_requests: 2, elapsed_ms: 300, relevant_found: 4, relevant_total: 6, errors: 0}}}));
  assert.equal(r.status, 'quality_regression');
});
test('more errors overrides savings', () => {
  const r = evaluateCase(build({changes: {candidate: {api_requests: 1, elapsed_ms: 100, relevant_found: 6, relevant_total: 6, errors: 2}}}));
  assert.equal(r.status, 'quality_regression');
});
test('different commit, scope or missing quality verification are insufficient', () => {
  for (const flag of ['same_commit', 'same_scope', 'quality_checked']) {
    const r = evaluateCase(build({changes: {[flag]: false}}));
    assert.equal(r.status, 'insufficient_evidence');
    assert.equal(r.api_requests.reduction_pct, null);
  }
});
test('unequal denominators are not comparable', () => {
  const r = evaluateCase(build({changes: {candidate: {api_requests: 1, elapsed_ms: 200, relevant_found: 4, relevant_total: 4, errors: 0}}}));
  assert.equal(r.status, 'insufficient_evidence');
});
test('zero request baseline avoids dividing by zero', () => {
  const r = evaluateCase(build({changes: {baseline: {api_requests: 0, elapsed_ms: 0, relevant_found: 6, relevant_total: 6, errors: 0}}}));
  assert.equal(r.api_requests.reduction_pct, null);
  assert.equal(r.elapsed_ms.observed_reduction_pct, null);
});
test('aggregate counts by type, never pools dissimilar tasks', () => {
  const report = evaluateWork({schema_version: 1, cases: [build(), build({kind: 'known_files'})]});
  assert.equal(report.summary.discovery.recorded_cases, 1);
  assert.equal(report.summary.known_files.recorded_cases, 1);
  assert.equal(report.summary.discovery.cases_with_fewer_requests_and_no_regression, 1);
  assert.equal(Object.hasOwn(report.summary, 'overall_percent_faster'), false);
});
test('rejects unexpected fields containing raw source, token or personal data', () => {
  assert.throws(() => evaluateCase({...build(), source_content: 'secret'}), /unsupported fields/);
  assert.throws(() => evaluateCase(build({changes: {candidate: {...build().candidate, token: 'secret'}}})), /unsupported fields/);
  assert.throws(() => evaluateWork({schema_version: 1, cases: [], raw_source: 'secret'}), /unsupported fields/);
});
test('rejects malformed or misleading measurements', () => {
  assert.throws(() => evaluateCase(build({changes: {candidate: {...build().candidate, api_requests: -1}}})), /nonnegative integer/);
  assert.throws(() => evaluateCase(build({changes: {candidate: {...build().candidate, relevant_found: 7}}})), /cannot exceed/);
  assert.throws(() => evaluateCase(build({changes: {runner: 'node_file_scout_fake'}})), /Unsupported/);
  assert.throws(() => evaluateCase(build({changes: {source: 'https://example.com/token'}})), /source must name/);
});
test('empty dataset is valid but must not imply measured usage', () => {
  const r = evaluateWork({schema_version: 1, cases: []});
  assert.equal(r.cases.length, 0);
  assert.equal(r.summary.discovery.recorded_cases, 0);
});
