#!/usr/bin/env node
/**
 * Chappy devkit: evidence-only comparison of manually recorded development work.
 * This tool cannot observe ChatGPT conversations, fetch GitHub data, or log usage.
 * It reads explicitly supplied numeric summaries, validates them and prints an
 * aggregate report without storing any inputs or source code.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const KINDS = new Set(['known_files', 'discovery']);
const RUNNERS = new Set(['connector_procedure', 'node_file_scout']);
const fields = (o, allowed, label) => {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error(`${label} must be an object`);
  const unexpected = Object.keys(o).filter(k => !allowed.includes(k));
  if (unexpected.length) throw new Error(`${label} has unsupported fields; source text and secrets must never be included`);
};
const integer = (v, label) => {
  if (!Number.isSafeInteger(v) || v < 0) throw new Error(`${label} must be a nonnegative integer`);
};
const percent = (before, after) => before === 0 ? null : Math.round(((before - after) / before) * 1000) / 10;

export function evaluateCase(record) {
  fields(record, ['task_kind', 'runner', 'source', 'same_commit', 'same_scope', 'quality_checked', 'baseline', 'candidate'], 'case');
  if (!KINDS.has(record.task_kind) || !RUNNERS.has(record.runner)) throw new Error('Unsupported task_kind or runner');
  if (typeof record.source !== 'string' || !/^(?:file-scout|evaluation|usage-monitor|osm-facade-diagnostics)\/(?:validation|docs)\/[A-Za-z0-9._-]+\.md$/.test(record.source)) throw new Error('source must name a local tool-owned docs/ or validation/ evidence record');
  for (const field of ['same_commit', 'same_scope', 'quality_checked']) if (typeof record[field] !== 'boolean') throw new Error(`${field} must be a boolean`);
  const runKeys = ['api_requests', 'elapsed_ms', 'relevant_found', 'relevant_total', 'errors'];
  for (const method of ['baseline', 'candidate']) {
    fields(record[method], runKeys, method);
    for (const k of runKeys) integer(record[method][k], `${method}.${k}`);
    if (record[method].relevant_found > record[method].relevant_total) throw new Error('relevant_found cannot exceed relevant_total');
  }
  const baseline = record.baseline, candidate = record.candidate;
  const comparable = record.same_commit && record.same_scope && record.quality_checked && baseline.relevant_total > 0 && baseline.relevant_total === candidate.relevant_total;
  const coverageBaseline = baseline.relevant_total ? baseline.relevant_found / baseline.relevant_total : null;
  const coverageCandidate = candidate.relevant_total ? candidate.relevant_found / candidate.relevant_total : null;
  let status = 'insufficient_evidence';
  if (comparable) {
    if (candidate.relevant_found < baseline.relevant_found || candidate.errors > baseline.errors) status = 'quality_regression';
    else if (candidate.api_requests < baseline.api_requests) status = 'fewer_requests';
    else if (candidate.api_requests > baseline.api_requests) status = 'more_requests';
    else status = 'same_requests';
  }
  return {
    task_kind: record.task_kind, runner: record.runner, source: record.source,
    comparable, status,
    api_requests: { baseline: baseline.api_requests, candidate: candidate.api_requests, reduction_pct: comparable ? percent(baseline.api_requests, candidate.api_requests) : null },
    elapsed_ms: { baseline: baseline.elapsed_ms, candidate: candidate.elapsed_ms, observed_reduction_pct: comparable ? percent(baseline.elapsed_ms, candidate.elapsed_ms) : null },
    coverage: { baseline: coverageBaseline, candidate: coverageCandidate, checked: record.quality_checked },
    errors: { baseline: baseline.errors, candidate: candidate.errors },
  };
}

export function evaluateWork(dataset) {
  fields(dataset, ['schema_version', 'cases'], 'dataset');
  if (dataset.schema_version !== 1 || !Array.isArray(dataset.cases)) throw new Error('Expected schema_version 1 and cases array');
  if (dataset.cases.length > 100) throw new Error('Too many cases');
  const cases = dataset.cases.map(evaluateCase);
  const summary = {};
  for (const kind of KINDS) {
    const rows = cases.filter(x => x.task_kind === kind);
    const comparable = rows.filter(x => x.comparable);
    const nonRegressed = comparable.filter(x => x.status !== 'quality_regression');
    summary[kind] = {
      recorded_cases: rows.length,
      comparable_cases: comparable.length,
      quality_regressions: comparable.length - nonRegressed.length,
      cases_with_fewer_requests_and_no_regression: nonRegressed.filter(x => x.status === 'fewer_requests').length,
      cases_with_more_requests_and_no_regression: nonRegressed.filter(x => x.status === 'more_requests').length,
      // Each task category stays separate; do not pool unrelated work into one "speedup".
    };
  }
  return {
    schema_version: 1, cases, summary,
    limitations: [
      'Numbers are manually supplied evidence, not automatically observed ChatGPT usage.',
      'Recorded runner connector_procedure does not mean Node File Scout executed.',
      'Single elapsed time samples do not prove reliable speed improvements.',
      'Relevant-file coverage reflects only the declared evaluation set.',
      'No data is persisted by this evaluator.',
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3 || ['--help', '-h'].includes(process.argv[2])) {
      process.stdout.write('Usage: node evaluation/evaluate-work.mjs evaluation/data/measurement-pairs.json\nReads local numeric evidence only; outputs JSON, never writes.\n');
      if (process.argv.length !== 3 || !['--help', '-h'].includes(process.argv[2])) process.exitCode = 1;
    } else {
      const input = readFileSync(process.argv[2], 'utf8');
      if (Buffer.byteLength(input) > 500_000) throw new Error('Evidence file too large');
      process.stdout.write(JSON.stringify(evaluateWork(JSON.parse(input)), null, 2) + '\n');
    }
  } catch (error) {
    // Error messages intentionally exclude file data or raw tokens.
    process.stderr.write(`Evaluate work: ${error.message}\n`);
    process.exitCode = 1;
  }
}
