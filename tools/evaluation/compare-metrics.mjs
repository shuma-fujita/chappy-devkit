#!/usr/bin/env node
/** Compare real numeric run metrics; no remote telemetry or source data. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const KEYS = ['api_requests', 'files_read', 'bytes_read', 'skipped_files', 'errors', 'elapsed_ms'];
export function summarizeMetrics(run) {
  const metrics = run?.metrics || run;
  if (!metrics || typeof metrics !== 'object') throw new Error('Missing metrics object');
  return Object.fromEntries(KEYS.map(key => {
    const value = metrics[key];
    if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid metric: ${key}`);
    return [key, value];
  }));
}
export function compareMetrics(baseline, proposed) {
  const before = summarizeMetrics(baseline), after = summarizeMetrics(proposed);
  const comparisons = Object.fromEntries(KEYS.map(key => {
    const change = after[key] - before[key];
    return [key, { before: before[key], after: after[key], change, percent_change: before[key] === 0 ? null : Math.round(change / before[key] * 1000) / 10 }];
  }));
  return {
    note: 'Only compares provided real measurements for comparable tasks; improvement is not established by counts alone.',
    comparisons,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [baselineFile, proposedFile] = process.argv.slice(2);
    if (!baselineFile || !proposedFile) throw new Error('Usage: node tools/evaluation/compare-metrics.mjs baseline.json scout.json');
    const baseline = JSON.parse(readFileSync(baselineFile, 'utf8'));
    const proposed = JSON.parse(readFileSync(proposedFile, 'utf8'));
    process.stdout.write(JSON.stringify(compareMetrics(baseline, proposed), null, 2) + '\n');
  } catch (err) {
    process.stderr.write(`Metrics comparison: ${err.message}\n`);
    process.exitCode = 1;
  }
}
