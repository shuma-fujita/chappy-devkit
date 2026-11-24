#!/usr/bin/env node
/**
 * Net-efficiency evaluator: compare real work time AND the cost to measure/log it.
 * No network, no telemetry, no hidden timing estimates, no code execution from repo.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const TYPES = new Set(['known_files', 'discovery', 'other']);
const RUNNERS = new Set(['connector_procedure', 'node_file_scout']);
const REQUIRED_RUN = ['work_elapsed_ms', 'work_api_requests', 'relevant_found', 'relevant_total', 'errors'];
const OVERHEAD_RUN = ['overhead_elapsed_ms', 'overhead_api_requests'];
const CASE_KEYS = ['task_id', 'task_kind', 'runner', 'source', 'same_commit', 'same_scope', 'quality_checked', 'baseline', 'candidate'];
const validObject = (value, keys, label) => {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !keys.includes(key))) {
    throw new Error('Invalid ' + label + ': unsupported fields or source content');
  }
};
const natural = (value, label) => {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid nonnegative integer: ' + label);
};
const percentage = (before, after) => before === 0 ? null : Math.round((before - after) / before * 1000) / 10;

function checkedRun(run, label) {
  validObject(run, [...REQUIRED_RUN, ...OVERHEAD_RUN], label);
  for (const key of REQUIRED_RUN) natural(run[key], label + '.' + key);
  const overheadTime = Object.hasOwn(run, 'overhead_elapsed_ms');
  const overheadRequests = Object.hasOwn(run, 'overhead_api_requests');
  if (overheadTime !== overheadRequests) {
    throw new Error('Both overhead time and API requests must be measured, or both omitted: ' + label);
  }
  if (overheadTime) for (const key of OVERHEAD_RUN) natural(run[key], label + '.' + key);
  if (run.relevant_found > run.relevant_total) throw new Error('Relevant-file count exceeds total: ' + label);
  return {measured: overheadTime};
}

export function evaluateEfficiencyCase(item) {
  validObject(item, CASE_KEYS, 'case');
  if (typeof item.task_id !== 'string' || !/^[a-z0-9][a-z0-9._-]{3,78}$/.test(item.task_id)) throw new Error('Invalid task_id');
  if (!TYPES.has(item.task_kind) || !RUNNERS.has(item.runner)) throw new Error('Unsupported task_kind or runner');
  if (typeof item.source !== 'string' || !/^(?:file-scout|evaluation|usage-monitor|osm-facade-diagnostics)\/(?:validation|docs)\/[A-Za-z0-9._-]+\.md$/.test(item.source)) throw new Error('Invalid evidence path');
  for (const k of ['same_commit','same_scope','quality_checked']) {
    if (typeof item[k] !== 'boolean') throw new Error('Invalid comparison flag ' + k);
  }
  const measuredBaseline=checkedRun(item.baseline,'baseline').measured;
  const measuredCandidate=checkedRun(item.candidate,'candidate').measured;
  const a=item.baseline,b=item.candidate;
  const comparable=item.same_commit && item.same_scope && item.quality_checked &&
    a.relevant_total > 0 && a.relevant_total === b.relevant_total;
  const qualityRegression=comparable && (b.relevant_found < a.relevant_found || b.errors > a.errors);
  const complete=measuredBaseline && measuredCandidate;
  const netA=complete?a.work_elapsed_ms+a.overhead_elapsed_ms:null;
  const netB=complete?b.work_elapsed_ms+b.overhead_elapsed_ms:null;
  const apiA=complete?a.work_api_requests+a.overhead_api_requests:null;
  const apiB=complete?b.work_api_requests+b.overhead_api_requests:null;
  for (const val of [netA,netB,apiA,apiB]) {
    if (val !== null && !Number.isSafeInteger(val)) throw new Error('Summed metrics exceed safe integer limit');
  }
  let status='not_comparable';
  if (comparable) {
    if (qualityRegression) status='quality_regression';
    else if (!complete) status='overhead_unmeasured';
    else if (netB < netA) status='net_faster';
    else if (netB > netA) status='net_slower';
    else status='net_equal';
  }
  const eligible=complete && comparable && !qualityRegression;
  return {
    task_id:item.task_id, task_kind:item.task_kind, runner:item.runner, source:item.source,
    comparable, fully_measured:complete, status,
    quality:{
      required_files:a.relevant_total,
      baseline_found:a.relevant_found, candidate_found:b.relevant_found,
      baseline_errors:a.errors, candidate_errors:b.errors,
    },
    work_time:{
      baseline_ms:a.work_elapsed_ms,candidate_ms:b.work_elapsed_ms,
      saved_ms:eligible?a.work_elapsed_ms-b.work_elapsed_ms:null,
    },
    recording_overhead:{
      baseline_ms:measuredBaseline?a.overhead_elapsed_ms:null,
      candidate_ms:measuredCandidate?b.overhead_elapsed_ms:null,
      baseline_api_requests:measuredBaseline?a.overhead_api_requests:null,
      candidate_api_requests:measuredCandidate?b.overhead_api_requests:null,
    },
    net_time:{
      baseline_ms:netA,candidate_ms:netB,
      saved_ms:eligible?netA-netB:null,
      reduction_pct:eligible?percentage(netA,netB):null,
    },
    net_api:{
      baseline:apiA,candidate:apiB,
      saved_requests:eligible?apiA-apiB:null,
      reduction_pct:eligible?percentage(apiA,apiB):null,
    },
    note:status === 'overhead_unmeasured' ? 'Missing recording costs: no net productivity claim.' : null,
  };
}
export function evaluateEfficiency(dataset) {
  validObject(dataset,['schema_version','cases'],'dataset');
  if (dataset.schema_version !== 1 || !Array.isArray(dataset.cases) || dataset.cases.length > 100) {
    throw new Error('Expected schema_version 1 and at most 100 cases');
  }
  const ids=new Set();
  const cases=dataset.cases.map(item=>{
    const evaluated=evaluateEfficiencyCase(item);
    if (ids.has(evaluated.task_id)) throw new Error('Duplicate efficiency task_id');
    ids.add(evaluated.task_id);
    return evaluated;
  });
  const groups={};
  for (const type of TYPES) {
    const entries=cases.filter(x=>x.task_kind===type);
    const eligible=entries.filter(x=>['net_faster','net_slower','net_equal'].includes(x.status));
    groups[type]={
      recorded_cases:entries.length,
      net_comparable_cases:eligible.length,
      faster:eligible.filter(x=>x.status==='net_faster').length,
      slower:eligible.filter(x=>x.status==='net_slower').length,
      equal:eligible.filter(x=>x.status==='net_equal').length,
      quality_regressions:entries.filter(x=>x.status==='quality_regression').length,
      missing_overhead:entries.filter(x=>x.status==='overhead_unmeasured').length,
      total_net_time_saved_ms:eligible.length?eligible.reduce((n,x)=>n+x.net_time.saved_ms,0):null,
      total_net_api_saved:eligible.length?eligible.reduce((n,x)=>n+x.net_api.saved_requests,0):null,
    };
  }
  return {
    schema_version:1,
    cases,
    groups,
    limitations:[
      'Only manually documented comparable tasks are included; no cross-chat auto collection.',
      'Both baseline and candidate measurement/recording overhead are required for net results.',
      'Positive net savings in a single test are not proof of sustained productivity improvement.',
      'Different task kinds are not pooled into an overall percent change.',
    ],
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const file=process.argv[2];
    if (process.argv.length!==3 || !file || file==='--help') {
      process.stdout.write('Usage: node evaluation/evaluate-efficiency.mjs evaluation/data/efficiency-cases.json\n');
      if (file!=='--help') process.exitCode=1;
    } else {
      const input=readFileSync(file,'utf8');
      if (Buffer.byteLength(input)>100_000) throw new Error('Dataset too large');
      process.stdout.write(JSON.stringify(evaluateEfficiency(JSON.parse(input)),null,2)+'\n');
    }
  } catch {
    process.stderr.write('Efficiency evaluation failed: invalid evidence dataset.\n');
    process.exitCode=1;
  }
}
