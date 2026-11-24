#!/usr/bin/env node
/**
 * Record one documented devkit usage event in local devkit files.
 * No network or chat-history access; does not automatically log other chats.
 * Refreshes the offline dashboard in the same invocation.
 */
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { recordEvent } from './usage-ledger.mjs';
import { refreshDashboard } from './refresh-dashboard.mjs';

const keys = new Map([
  ['--date', 'date'], ['--kind','kind'], ['--task','task'],
  ['--evidence','evidence'], ['--verification','verification'],
  ['--event-id','event_id'], ['--api-requests','api_requests'],
  ['--elapsed-ms','elapsed_ms'], ['--files-read','files_read'],
  ['--commit-sha','commit_sha'],
]);
const numeric = new Set(['api_requests','elapsed_ms','files_read']);
export function parseRecordArgs(args) {
  if (!Array.isArray(args) || args.length === 0 || args.some(x=>x==='--help'||x==='-h')) {
    return null;
  }
  if (args.length % 2) throw new Error('Expected --flag value pairs');
  const record={};
  for(let i=0;i<args.length;i+=2) {
    const name=keys.get(args[i]);
    if(!name || Object.hasOwn(record,name)) throw new Error('Unknown or duplicate recording flag');
    const value=args[i+1];
    if(typeof value!=='string' || value.startsWith('--')) throw new Error('Missing flag value');
    if(numeric.has(name)) {
      if(!/^\d+$/.test(value)) throw new Error('Recording metrics must be nonnegative integers');
      record[name]=Number(value);
    } else record[name]=value;
  }
  return record;
}

export function prepareRecording({usage,measurements,efficiency,html,date,entry}) {
  const result=recordEvent(usage,entry);
  const updated=refreshDashboard(html,measurements,result.data,date,efficiency);
  return {added:result.added, usage:result.data, html:updated};
}

const info = [
'Usage: node usage-monitor/record-usage.mjs',
'  --date YYYY-MM-DD',
'  --kind connector_workflow_observed|connector_guidance_reported|node_file_scout_executed',
'  --verification direct_tool_observation|user_report',
'  --task "short non-sensitive label"',
'  --evidence usage-monitor/docs/evidence-file.md',
'  [--event-id unique-key] [--api-requests N] [--elapsed-ms N]',
'  [--files-read N] [--commit-sha 40-lowercase-hex]',
'',
'Only add events backed by genuine evidence. This is NOT automatic cross-chat telemetry.',
'The command edits usage-monitor/data/usage-events.json and usage-monitor/dashboard/index.html in devkit only.',
'',
].join('\n');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const entry=parseRecordArgs(process.argv.slice(2));
    if(!entry){process.stdout.write(info);} else {
      const root = new URL('../', import.meta.url);
      const path = p=>fileURLToPath(new URL(p,root));
      const usagePath=path('usage-monitor/data/usage-events.json'), dashboardPath=path('usage-monitor/dashboard/index.html');
      const usage=JSON.parse(readFileSync(usagePath,'utf8'));
      const measurements=JSON.parse(readFileSync(path('evaluation/data/measurement-pairs.json'),'utf8'));
      const efficiency=JSON.parse(readFileSync(path('evaluation/data/efficiency-cases.json'),'utf8'));
      const html=readFileSync(dashboardPath,'utf8');
      const todayUTC=new Date().toISOString().slice(0,10);
      const output=prepareRecording({usage,measurements,efficiency,html,date:todayUTC,entry});
      if(output.added) {
        // Validate and prepare both outputs before modifying either target.
        const useTmp=usagePath+'.tmp', dashTmp=dashboardPath+'.tmp';
        try {
          writeFileSync(useTmp,JSON.stringify(output.usage,null,2)+'\n','utf8');
          writeFileSync(dashTmp,output.html,'utf8');
          renameSync(useTmp,usagePath);
          renameSync(dashTmp,dashboardPath);
        } finally {
          for(const temp of [useTmp,dashTmp]){try{unlinkSync(temp);}catch{/* already moved */}}
        }
      }
      process.stdout.write(JSON.stringify({
        result:output.added?'event_recorded':'already_recorded',
        documented_usage_events:output.usage.events.length,
        updated_files:output.added?['usage-monitor/data/usage-events.json','usage-monitor/dashboard/index.html']:[],
        note:'Commit the changes to devkit explicitly; no remote update occurs.',
      })+'\n');
    }
  } catch {
    process.stderr.write('Usage recording failed: invalid input or data; no secrets were logged.\n');
    process.exitCode=1;
  }
}
