import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEvents, recordEvent, summarizeUsage } from '../usage-ledger.mjs';
import { prepareRecording, parseRecordArgs } from '../record-usage.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const fixture = name => readFileSync(fileURLToPath(new URL('../../'+name,import.meta.url)),'utf8');
const actualUsage=JSON.parse(fixture('usage-monitor/data/usage-events.json'));
const usage={schema_version:1,events:actualUsage.events.filter(e=>e.kind==='connector_guidance_reported')}; // stable isolated test fixture
const measurements=JSON.parse(fixture('evaluation/data/measurement-pairs.json'));
const efficiency=JSON.parse(fixture('evaluation/data/efficiency-cases.json'));
const html=fixture('usage-monitor/dashboard/index.html');
const observed={
 date:'2026-11-22',kind:'connector_workflow_observed',task:'mock panel file reference lookup',
 evidence:'usage-monitor/docs/cross-chat-test-2026-11-22.md',verification:'direct_tool_observation',
 event_id:'connector-test-20261122',api_requests:4,elapsed_ms:1234,files_read:2,
 commit_sha:'a'.repeat(40),
};

test('live usage ledger accepts the real observed workflow without inventing elapsed time',()=>{
 const e=actualUsage.events.find(x=>x.event_id==='map-publish-connector-20261122-01');
 assert.ok(e);
 assert.equal(e.kind,'connector_workflow_observed');
 assert.equal(e.api_requests,6);
 assert.equal(e.files_read,4);
 assert.equal(Object.hasOwn(e,'elapsed_ms'),false);
 const count=summarizeUsage(actualUsage);
 assert.ok(count.observed_connector_workflows>=1);
});
test('re-labeled event ID cannot double-count the same observation',()=>{
 const once=recordEvent(usage,observed);
 const renamed={...observed,event_id:'connector-test-alt-20261122'};
 assert.throws(()=>recordEvent(once.data,renamed),/Conflicting/);
 assert.throws(()=>validateEvents({schema_version:1,events:[observed,renamed]}),/Duplicate/);
});
test('legacy report is accepted and not counted as directly observed execution',()=>{
 const s=summarizeUsage(usage);
 assert.equal(s.reported_guidance_uses,1);
 assert.equal(s.observed_connector_workflows,0);
 assert.equal(s.node_executions,0);
 assert.equal(s.observed_api_requests.known_runs,0);
});
test('observed connector usage counts actual calls only when measured',()=>{
 const {data,added}=recordEvent(usage,observed);
 const s=summarizeUsage(data);
 assert.equal(added,true);
 assert.equal(s.recorded_events,2);
 assert.equal(s.observed_connector_workflows,1);
 assert.equal(s.observed_api_requests.total,4);
 assert.equal(s.observed_elapsed_ms.total,1234);
 assert.equal(s.observed_files_read.total,2);
 assert.equal(s.reported_guidance_uses,1);
});
test('append is idempotent and conflict cannot overwrite prior record',()=>{
 const once=recordEvent(usage,observed);
 const twice=recordEvent(once.data,observed);
 assert.equal(twice.added,false);
 assert.strictEqual(twice.data,once.data);
 assert.throws(()=>recordEvent(once.data,{...observed,api_requests:10}),/Conflicting/);
});
test('unique event IDs are required for unambiguous duplicate detection',()=>{
 const once=recordEvent(usage,observed);
 assert.throws(()=>validateEvents({schema_version:1,events:[observed,{...observed,event_id:'connector-test-20261122'}]}),/Duplicate/);
 assert.throws(()=>validateEvents({schema_version:1,events:[observed,{...observed,event_id:'connector-test-20261122',task:'other'}]}),/Duplicate/);
 assert.equal(once.data.events.length,2);
});
test('reported guidance cannot be promoted to an observed tool call',()=>{
 assert.throws(()=>recordEvent(usage,{...observed,kind:'connector_guidance_reported',verification:'direct_tool_observation'}),/user_report/);
 assert.throws(()=>recordEvent(usage,{...observed,kind:'connector_guidance_reported',verification:'user_report'}),/inferred/);
 assert.throws(()=>recordEvent(usage,{...observed,kind:'connector_workflow_observed',verification:'user_report'}),/direct_tool_observation/);
 assert.throws(()=>recordEvent(usage,{...observed,kind:'node_file_scout_executed',verification:'user_report'}),/direct_tool_observation/);
});
test('invalid data, secrets and unsafe evidence paths are rejected',()=>{
 assert.throws(()=>recordEvent(usage,{...observed,content:'file source'}),/Invalid/);
 assert.throws(()=>recordEvent(usage,{...observed,evidence:'../../secrets.json'}),/Invalid/);
 assert.throws(()=>recordEvent(usage,{...observed,api_requests:-1}),/Invalid/);
 assert.throws(()=>recordEvent(usage,{...observed,task:'bad\u0000task'}),/Invalid/);
 assert.throws(()=>recordEvent(usage,{...observed,commit_sha:'bad'}),/Invalid/);
});
test('event cap enforced',()=>{
 const events=Array.from({length:200},(_,i)=>({...observed,event_id:'test-'+(i+1000),task:'check '+i}));
 const d={schema_version:1,events};
 assert.equal(summarizeUsage(d).recorded_events,200);
 assert.throws(()=>recordEvent(d,{...observed,event_id:'test-new-entry'}),/cap/);
});
test('prepare recording refreshes dashboard without changing input objects',()=>{
 const copy=JSON.stringify(usage);
 const out=prepareRecording({usage,measurements,efficiency,html,date:'2026-11-22',entry:observed});
 assert.equal(out.added,true);
 assert.equal(JSON.stringify(usage),copy);
 const match=out.html.match(/<script type="application\/json" id="dashboard-data">\s*([\s\S]*?)\s*<\/script>/);
 const inner=JSON.parse(match[1]);
 assert.equal(inner.usage.events.length,2);
 assert.equal(inner.usage_summary.observed_connector_workflows,1);
 assert.equal(inner.usage_summary.observed_api_requests.total,4);
});
test('argument parser accepts only known flags and integer counts',()=>{
 const args=parseRecordArgs(['--kind','connector_workflow_observed','--api-requests','5','--event-id','abc-0001']);
 assert.equal(args.api_requests,5);
 assert.equal(args.event_id,'abc-0001');
 assert.throws(()=>parseRecordArgs(['--token','secret']),/Unknown/);
 assert.throws(()=>parseRecordArgs(['--api-requests','5.2']),/nonnegative/);
 assert.throws(()=>parseRecordArgs(['--kind','demo','--kind','demo']),/duplicate/);
 assert.deepEqual(parseRecordArgs(['--help']),null);
});
