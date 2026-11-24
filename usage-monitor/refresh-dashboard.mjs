#!/usr/bin/env node
/**
 * Refresh the OFFLINE devkit dashboard from explicitly recorded evidence.
 * No GitHub calls, tracking pixels, browser storage, chat-history access, or
 * Komorebi modifications. Writes only dashboard/index.html.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { evaluateWork } from '../evaluation/evaluate-work.mjs';
import { evaluateEfficiency } from '../evaluation/evaluate-efficiency.mjs';
import { validateEvents, summarizeUsage } from './usage-ledger.mjs';
import { renderStaticView } from './dashboard-static-view.mjs';
export { validateEvents } from './usage-ledger.mjs';

const viewStart = '<!-- DASHBOARD_VIEW_START -->\n';
const viewEnd = '\n<!-- DASHBOARD_VIEW_END -->';
const start = '<!-- DASHBOARD_DATA_START -->\n<script type="application/json" id="dashboard-data">\n';
const end = '\n</script>\n<!-- DASHBOARD_DATA_END -->';
export function refreshDashboard(html, measurements, usage, measuredAt, efficiencyCases) {
  if (typeof html !== 'string' || typeof measuredAt !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(measuredAt)) {
    throw new Error('Invalid dashboard HTML/date');
  }
  evaluateWork(measurements); // refuse incomplete or malformed numeric records
  const efficiency_report = evaluateEfficiency(efficiencyCases);
  validateEvents(usage);
  const usage_summary = summarizeUsage(usage);
  const a = html.indexOf(start);
  const b = html.indexOf(end, a + start.length);
  const v = html.indexOf(viewStart);
  const w = html.indexOf(viewEnd, v + viewStart.length);
  if (a < 0 || b < 0 || v < 0 || w < 0 ||
    html.indexOf(start, a + start.length) !== -1 ||
    html.indexOf(end, b + end.length) !== -1 ||
    html.indexOf(viewStart, v + viewStart.length) !== -1 ||
    html.indexOf(viewEnd, w + viewEnd.length) !== -1) {
    throw new Error('Dashboard data/view markers missing or duplicated');
  }
  if (!/<strong id="asof">[^<]*<\/strong>/.test(html)) throw new Error('Missing snapshot date');
  const payload = JSON.stringify({schema_version:1, measured_at:measuredAt, measurements, usage, usage_summary, efficiency:efficiencyCases, efficiency_report}, null, 2)
    .replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
  const withView = html.slice(0,v) + viewStart + renderStaticView(measurements,usage,usage_summary,efficiency_report) + viewEnd + html.slice(w+viewEnd.length);
  const c = withView.indexOf(start);
  const d = withView.indexOf(end,c+start.length);
  const withData = withView.slice(0,c) + start + payload + end + withView.slice(d+end.length);
  return withData.replace(/<strong id="asof">[^<]*<\/strong>/, '<strong id="asof">'+measuredAt+'</strong>');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const root = new URL('../', import.meta.url);
    const index = fileURLToPath(new URL('usage-monitor/dashboard/index.html', root));
    const measurements = JSON.parse(readFileSync(fileURLToPath(new URL('evaluation/data/measurement-pairs.json', root)), 'utf8'));
    const usage = JSON.parse(readFileSync(fileURLToPath(new URL('usage-monitor/data/usage-events.json', root)), 'utf8'));
    const efficiencyCases = JSON.parse(readFileSync(fileURLToPath(new URL('evaluation/data/efficiency-cases.json', root)), 'utf8'));
    const date = new Date().toISOString().slice(0,10);
    const current = readFileSync(index, 'utf8');
    const next = refreshDashboard(current, measurements, usage, date, efficiencyCases);
    if (next !== current) writeFileSync(index, next, 'utf8');
    process.stdout.write(JSON.stringify({result:'dashboard_refreshed', output:'usage-monitor/dashboard/index.html', recorded_events:usage.events.length, comparison_cases:measurements.cases.length, net_efficiency_cases:efficiencyCases.cases.length})+'\n');
  } catch {
    // Never echo sensitive source content or raw dataset contents to stderr.
    process.stderr.write('Dashboard refresh failed: invalid evidence or files.\n');
    process.exitCode = 1;
  }
}
