#!/usr/bin/env node
/**
 * Refresh the OFFLINE devkit dashboard from explicitly recorded evidence.
 * No GitHub calls, tracking pixels, browser storage, chat-history access, or
 * Komorebi modifications. Writes only dashboard/index.html.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { evaluateWork } from './evaluate-work.mjs';
import { validateEvents, summarizeUsage } from './usage-ledger.mjs';
export { validateEvents } from './usage-ledger.mjs';

const start = '<!-- DASHBOARD_DATA_START -->\n<script type="application/json" id="dashboard-data">\n';
const end = '\n</script>\n<!-- DASHBOARD_DATA_END -->';
export function refreshDashboard(html, measurements, usage, measuredAt) {
  if (typeof html !== 'string' || typeof measuredAt !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(measuredAt)) {
    throw new Error('Invalid dashboard HTML/date');
  }
  evaluateWork(measurements); // refuse incomplete or malformed numeric records
  validateEvents(usage);
  const usage_summary = summarizeUsage(usage);
  const a = html.indexOf(start);
  const b = html.indexOf(end, a + start.length);
  if (a < 0 || b < 0 || html.indexOf(start, a + start.length) !== -1 || html.indexOf(end, b + end.length) !== -1) {
    throw new Error('Dashboard data markers missing or duplicated');
  }
  // Escaping prevents closing the inert JSON script tag via injected text.
  const payload = JSON.stringify({schema_version:1, measured_at:measuredAt, measurements, usage, usage_summary}, null, 2)
    .replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
  return html.slice(0, a) + start + payload + end + html.slice(b + end.length);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const root = new URL('../', import.meta.url);
    const index = fileURLToPath(new URL('dashboard/index.html', root));
    const measurements = JSON.parse(readFileSync(fileURLToPath(new URL('data/measurement-pairs.json', root)), 'utf8'));
    const usage = JSON.parse(readFileSync(fileURLToPath(new URL('data/usage-events.json', root)), 'utf8'));
    const date = new Date().toISOString().slice(0,10);
    const current = readFileSync(index, 'utf8');
    const next = refreshDashboard(current, measurements, usage, date);
    if (next !== current) writeFileSync(index, next, 'utf8');
    process.stdout.write(JSON.stringify({result:'dashboard_refreshed', output:'dashboard/index.html', recorded_events:usage.events.length, comparison_cases:measurements.cases.length})+'\n');
  } catch {
    // Never echo sensitive source content or raw dataset contents to stderr.
    process.stderr.write('Dashboard refresh failed: invalid evidence or files.\n');
    process.exitCode = 1;
  }
}
