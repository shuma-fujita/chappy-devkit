import test from 'node:test';
import assert from 'node:assert/strict';
import { runFileScout, createGitHubRestAdapter, parseArgs } from '../file-scout.mjs';
import { compareMetrics } from '../../evaluation/compare-metrics.mjs';

const SHA = 'a'.repeat(40);
const makeTree = () => [
  { path: 'panels/map.html', type: 'blob', size: 18, sha: 'b'.repeat(40) },
  { path: 'panels/map.css', type: 'blob', size: 14, sha: 'c'.repeat(40) },
  { path: 'docs/README.md', type: 'blob', size: 24, sha: 'd'.repeat(40) },
  { path: 'secrets.json', type: 'blob', size: 12 },
  { path: 'images/icon.png', type: 'blob', size: 90 },
];
function fakeAdapter() {
  const calls = [];
  return {
    calls,
    async resolveRef(repo, ref) { calls.push(['resolve', repo, ref]); return SHA; },
    async listTree(repo, sha) { calls.push(['tree', repo, sha]); return { entries: makeTree(), truncated: false }; },
    async readFile(repo, path, sha) {
      calls.push(['file', repo, path, sha]);
      return { sha: 'f'.repeat(40), content: `// ${path}\n` };
    },
  };
}

test('pins all fetched files to exactly one commit and returns measurements', async () => {
  const adapter = fakeAdapter();
  let tick = 100;
  const result = await runFileScout({ adapter, repository: 'demo/project', query: 'map', now: () => (tick += 20) });
  assert.equal(result.commit_sha, SHA);
  assert.deepEqual(result.files.map(f => f.path), ['panels/map.css', 'panels/map.html']);
  assert.equal(result.metrics.api_requests, 4);
  assert.equal(result.metrics.files_read, 2);
  assert.ok(result.metrics.bytes_read > 0);
  assert.equal(result.metrics.elapsed_ms, 20);
  assert.deepEqual(adapter.calls.filter(c => c[0] === 'file').map(c => c[3]), [SHA, SHA]);
});

test('listing returns candidate paths and never calls readFile', async () => {
  const adapter = fakeAdapter();
  const result = await runFileScout({ adapter, repository: 'demo/project', listOnly: true, query: 'panels' });
  assert.equal(result.mode, 'list');
  assert.equal(result.metrics.api_requests, 2);
  assert.equal(result.metrics.files_read, 0);
  assert.equal(adapter.calls.filter(c => c[0] === 'file').length, 0);
  assert.equal(result.matches, 2);
});

test('explicit paths permit selecting exact files while excluding sensitive files', async () => {
  const adapter = fakeAdapter();
  const result = await runFileScout({ adapter, repository: 'demo/project', ref: SHA, paths: ['docs/README.md'], summary: true });
  assert.equal(result.files.length, 1);
  assert.equal(Object.hasOwn(result.files[0], 'content'), false);
  assert.equal(result.metrics.api_requests, 2); // sha supplied, so no ref lookup
  await assert.rejects(() => runFileScout({ adapter, repository: 'demo/project', paths: ['secrets.json'] }), /sensitive/);
});

test('unknown query does not blindly read unrelated files', async () => {
  const adapter = fakeAdapter();
  const result = await runFileScout({ adapter, repository: 'demo/project', query: '全然違う文字列' });
  assert.deepEqual(result.files, []);
  assert.equal(result.metrics.files_read, 0);
});

test('explicit path limit and per-file size guard', async () => {
  const adapter = fakeAdapter();
  const result = await runFileScout({ adapter, repository: 'demo/project', paths: ['docs/README.md'], maxFileBytes: 15 });
  assert.deepEqual(result.files, []);
  assert.deepEqual(result.skipped, [{ path: 'docs/README.md', reason: 'size_limit' }]);
  assert.equal(result.metrics.api_requests, 2);
  await assert.rejects(() => runFileScout({ adapter, repository: 'demo/project', paths: ['panels/map.css', 'panels/map.html'], maxFiles: 1 }), /exceeds maxFiles/);
});

test('incomplete tree is rejected rather than silently omitting files', async () => {
  const adapter = fakeAdapter();
  adapter.listTree = async () => ({ entries: [], truncated: true });
  await assert.rejects(() => runFileScout({ adapter, repository: 'demo/project' }), /truncated/);
});

test('github adapter uses GET, read-only authorization and exact commit in contents URL', async () => {
  const requests = [];
  const fetchImpl = async (url, args) => {
    requests.push({ url, args });
    if (url.includes('/git/ref/heads/')) return { ok: true, json: async () => ({ object: { sha: SHA } }) };
    if (url.includes('/git/trees/')) return { ok: true, json: async () => ({ truncated: false, tree: makeTree() }) };
    if (url.includes('/contents/')) return { ok: true, json: async () => ({ type: 'file', encoding: 'base64', content: Buffer.from('text from pinned commit').toString('base64'), sha: 'f'.repeat(40) }) };
    throw Error('Unexpected URL');
  };
  const adapter = createGitHubRestAdapter({ token: 'FAKE_DO_NOT_PERSIST', fetchImpl });
  const result = await runFileScout({ adapter, repository: 'demo/project', paths: ['docs/README.md'] });
  assert.equal(result.files[0].content, 'text from pinned commit');
  assert.equal(requests.length, 3);
  assert.ok(requests.every(x => x.args.method === 'GET'));
  assert.ok(requests[2].url.includes(`?ref=${SHA}`));
  assert.ok(requests.every(x => x.args.headers.Authorization === 'Bearer FAKE_DO_NOT_PERSIST'));
  assert.equal(JSON.stringify(result).includes('FAKE_DO_NOT_PERSIST'), false);
});

test('metrics comparator uses only real supplied figures, with zero baseline guarded', () => {
  const baseline = { metrics: { api_requests: 12, files_read: 8, bytes_read: 1000, skipped_files: 2, errors: 1, elapsed_ms: 600 } };
  const scout = { metrics: { api_requests: 5, files_read: 4, bytes_read: 400, skipped_files: 0, errors: 0, elapsed_ms: 480 } };
  const comparison = compareMetrics(baseline, scout);
  assert.equal(comparison.comparisons.api_requests.percent_change, -58.3);
  assert.equal(comparison.comparisons.elapsed_ms.percent_change, -20);
  const withZero = compareMetrics({ ...baseline, metrics: { ...baseline.metrics, errors: 0 } }, scout);
  assert.equal(withZero.comparisons.errors.percent_change, null);
});

test('argument parser rejects unknown flags', () => {
  assert.deepEqual(parseArgs(['--repo', 'demo/project', '--path', 'a.js', '--path', 'b.js']), { repository: 'demo/project', paths: ['a.js', 'b.js'] });
  assert.throws(() => parseArgs(['--dangerous-option']), /Unknown/);
});
