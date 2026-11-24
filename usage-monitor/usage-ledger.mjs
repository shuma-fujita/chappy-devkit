/**
 * Verified, minimal usage ledger for chappy-devkit.
 * Pure functions; no network, automatic chat tracking, source retention or secrets.
 */
export const EVENT_KINDS = Object.freeze([
  'node_file_scout_executed',
  'connector_workflow_observed',
  'connector_guidance_reported',
]);
const KINDS = new Set(EVENT_KINDS);
const VERIFICATIONS = new Set(['direct_tool_observation', 'user_report']);
const OPTIONAL = ['event_id', 'api_requests', 'elapsed_ms', 'files_read', 'commit_sha'];
const REQUIRED = ['date', 'kind', 'task', 'evidence', 'verification'];
const safePath = /^(?:file-scout|evaluation|usage-monitor|osm-facade-diagnostics)\/(?:validation|docs)\/[A-Za-z0-9._-]+\.md$/;
const safeDate = /^\d{4}-\d{2}-\d{2}$/;
const safeID = /^[a-z0-9][a-z0-9._-]{3,78}$/;
const safeSha = /^[a-f0-9]{40}$/;
const allowed = new Set([...REQUIRED, ...OPTIONAL]);

const numeric = (v) => Number.isSafeInteger(v) && v >= 0;
function checkEvent(event) {
  if (!event || typeof event !== 'object' || Array.isArray(event) ||
    Object.keys(event).some(k => !allowed.has(k)) ||
    REQUIRED.some(k => !Object.hasOwn(event,k)) ||
    typeof event.date !== 'string' || !safeDate.test(event.date) ||
    !Number.isFinite(Date.parse(event.date + 'T00:00:00Z')) ||
    !KINDS.has(event.kind) || !VERIFICATIONS.has(event.verification) ||
    typeof event.task !== 'string' || event.task.length < 1 || event.task.length > 80 ||
    /[\u0000-\u001f]/.test(event.task) ||
    typeof event.evidence !== 'string' || !safePath.test(event.evidence) ||
    (event.event_id !== undefined && (typeof event.event_id !== 'string' || !safeID.test(event.event_id))) ||
    (event.commit_sha !== undefined && (typeof event.commit_sha !== 'string' || !safeSha.test(event.commit_sha))) ||
    ['api_requests','elapsed_ms','files_read'].some(k => event[k] !== undefined && !numeric(event[k]))) {
    throw new Error('Invalid usage event (numeric metadata and documented evidence only)');
  }
  if (event.kind === 'connector_guidance_reported' && event.verification !== 'user_report') {
    throw new Error('Reported guidance must remain a user_report');
  }
  if (event.kind === 'connector_workflow_observed' && event.verification !== 'direct_tool_observation') {
    throw new Error('Observed connector usage requires direct_tool_observation');
  }
  if (event.kind === 'node_file_scout_executed' && event.verification !== 'direct_tool_observation') {
    throw new Error('Node execution requires direct_tool_observation');
  }
  if (event.kind === 'connector_guidance_reported' && ['api_requests','elapsed_ms','files_read'].some(k => event[k] !== undefined)) {
    throw new Error('Do not attach inferred numeric metrics to a user-reported event');
  }
  return event;
}

export function validateEvents(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      data.schema_version !== 1 || !Array.isArray(data.events) ||
      Object.keys(data).some(key => !['schema_version','events'].includes(key)) ||
      data.events.length > 200) throw new Error('Invalid usage event dataset');
  const ids=new Set(), naturalKeys=new Set();
  for (const event of data.events) {
    checkEvent(event);
    // A changed event_id must never double-count the very same recorded action.
    const naturalKey=[event.date,event.kind,event.task,event.evidence].join('|');
    if (naturalKeys.has(naturalKey)) throw new Error('Duplicate usage event');
    naturalKeys.add(naturalKey);
    if (event.event_id) {
      if(ids.has(event.event_id)) throw new Error('Duplicate usage event_id');
      ids.add(event.event_id);
    }
  }
  return data;
}

/** Add a directly observed or user-reported event without double-counting it. */
export function recordEvent(dataset, entry) {
  validateEvents(dataset);
  checkEvent(entry);
  const naturalKey = e => [e.date,e.kind,e.task,e.evidence].join('|');
  const matching = dataset.events.find(e =>
    (entry.event_id && e.event_id === entry.event_id) ||
    naturalKey(e) === naturalKey(entry)
  );
  if (matching) {
    if(JSON.stringify(matching) !== JSON.stringify(entry)) throw new Error('Conflicting usage record with same identifier');
    return {data:dataset,added:false};
  }
  if(dataset.events.length >= 200) throw new Error('Usage event cap reached');
  const data=validateEvents({schema_version:1,events:[...dataset.events,entry]});
  return {data,added:true};
}

/** Events are not a complete audit log of all ChatGPT tool invocations. */
export function summarizeUsage(dataset) {
  validateEvents(dataset);
  const events=dataset.events;
  const observed=events.filter(x => x.verification === 'direct_tool_observation');
  const sumKnown=key => {
    const known=observed.filter(e=>e[key] !== undefined);
    return {known_runs:known.length,total:known.reduce((n,e)=>n+e[key],0)};
  };
  return {
    recorded_events: events.length,
    node_executions: observed.filter(x=>x.kind==='node_file_scout_executed').length,
    observed_connector_workflows: observed.filter(x=>x.kind==='connector_workflow_observed').length,
    reported_guidance_uses: events.filter(x=>x.kind==='connector_guidance_reported').length,
    observed_api_requests: sumKnown('api_requests'),
    observed_elapsed_ms: sumKnown('elapsed_ms'),
    observed_files_read: sumKnown('files_read'),
    note: 'Counts refer only to explicitly documented events. An unrecorded ChatGPT tool call cannot be detected or assumed absent.',
  };
}
