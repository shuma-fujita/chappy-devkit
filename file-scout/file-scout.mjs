#!/usr/bin/env node
/**
 * Chappy File Scout v0.1 - read-only, dependency-free.
 * No writes to GitHub, no temporary files, no telemetry.
 * Supports a GitHub REST adapter or caller-supplied read-only adapter.
 */
import { pathToFileURL } from 'node:url';
import { traceReferences } from './reference-tracker.mjs';

const HARD_MAX_FILES = 20;
const HARD_MAX_TOTAL_BYTES = 1_000_000;
const DEFAULT_MAX_FILES = 8;
const DEFAULT_MAX_FILE_BYTES = 120_000;
const DEFAULT_MAX_TOTAL_BYTES = 400_000;

const SECRET_NAME = /(^|\/)(\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|id_(?:rsa|dsa|ecdsa|ed25519)|credentials(?:\..*)?|secrets?(?:\.json|\.ya?ml)?|[^/]*\.(?:pem|p12|pfx|p8|key|keystore|tfstate))$/i;
const SOURCE_EXTENSION = /\.(?:html?|css|scss|js|jsx|mjs|cjs|ts|tsx|json|md|ya?ml|xml|py|java|rs|go|sh|txt|vue|svelte|sql|toml)$/i;
const SHA40 = /^[a-f0-9]{40}$/i;

function checkRepo(repository) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || repository.includes('..')) {
    throw new Error('Provide a repository as owner/name.');
  }
  return repository;
}
function checkRef(ref) {
  if (typeof ref !== 'string' || !ref.trim() || ref.includes('..') || /[\r\n?#]/.test(ref)) {
    throw new Error('Invalid ref.');
  }
  return ref;
}
function checkPositiveInt(value, label, max) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new Error(`${label} must be an integer between 1 and ${max}.`);
  }
  return value;
}
function normalizedPath(path) {
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.includes('\\') || path.split('/').some(part => part === '.' || part === '..' || !part) || /[\r\n]/.test(path)) {
    throw new Error(`Invalid path: ${path}`);
  }
  return path;
}
function protectedPath(path) {
  return SECRET_NAME.test(path) || path.split('/').some(x => x === '.git');
}
function searchTerms(query) {
  return [...new Set((query || '').toLowerCase().match(/[\p{L}\p{N}_-]{2,}/gu) || [])].slice(0, 12);
}
function scorePath(path, terms) {
  if (!terms.length) return 0;
  const p = path.toLowerCase();
  const basename = p.split('/').at(-1);
  return terms.reduce((total, term) => total + (basename === term ? 12 : basename.startsWith(term + '.') ? 10 : basename.includes(term) ? 6 : p.includes(term) ? 3 : 0), 0);
}

/**
 * Lists a pinned tree and optionally retrieves ranked or explicitly selected files.
 * The caller controls which repository is in scope. No data is persisted.
 */
export async function runFileScout({ adapter, repository, ref = 'main', query = '', paths = [], listOnly = false, maxFiles = DEFAULT_MAX_FILES, maxFileBytes = DEFAULT_MAX_FILE_BYTES, maxTotalBytes = DEFAULT_MAX_TOTAL_BYTES, summary = false, trace = false, fragmentDir = null, now = () => Date.now() }) {
  checkRepo(repository);
  checkRef(ref);
  checkPositiveInt(maxFiles, 'maxFiles', HARD_MAX_FILES);
  checkPositiveInt(maxFileBytes, 'maxFileBytes', HARD_MAX_TOTAL_BYTES);
  checkPositiveInt(maxTotalBytes, 'maxTotalBytes', HARD_MAX_TOTAL_BYTES);
  if (!adapter || !['resolveRef', 'listTree', 'readFile'].every(k => typeof adapter[k] === 'function')) {
    throw new Error('Adapter must supply resolveRef, listTree and readFile.');
  }
  const start = now();
  const metrics = { api_requests: 0, files_read: 0, bytes_read: 0, skipped_files: 0, errors: 0, elapsed_ms: 0 };
  const call = async (method, ...args) => {
    metrics.api_requests += 1;
    return adapter[method](...args);
  };
  const sha = SHA40.test(ref) ? ref.toLowerCase() : await call('resolveRef', repository, ref);
  if (!SHA40.test(sha)) throw new Error('Unable to resolve a valid 40-character commit SHA.');
  const tree = await call('listTree', repository, sha);
  if (!tree || tree.truncated) throw new Error('Git tree is truncated: refuse incomplete discovery. Narrow the scope or choose explicit paths.');
  if (!Array.isArray(tree.entries)) throw new Error('Git tree response does not contain entries.');
  const all = tree.entries.filter(x => x.type === 'blob' && typeof x.path === 'string' && SOURCE_EXTENSION.test(x.path) && !protectedPath(x.path));
  const byPath = new Map(all.map(e => [e.path, e]));
  const terms = searchTerms(query);
  const ranked = all.map(e => ({ ...e, score: scorePath(e.path, terms) })).filter(e => !terms.length || e.score > 0)
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  const candidates = ranked.slice(0, 40).map(e => ({ path: e.path, size: e.size ?? null, score: e.score }));
  if (listOnly) {
    metrics.elapsed_ms = Math.max(0, now() - start);
    return { tool: 'chappy-file-scout', version: '0.1', mode: 'list', repository, commit_sha: sha, candidates, matches: ranked.length, metrics };
  }
  let chosen;
  if (paths.length) {
    const unique = [...new Set(paths.map(normalizedPath))];
    if (unique.length > maxFiles) throw new Error(`Requested ${unique.length} paths exceeds maxFiles ${maxFiles}.`);
    for (const path of unique) {
      if (protectedPath(path)) throw new Error(`Refusing potentially sensitive path: ${path}`);
      if (!byPath.has(path)) throw new Error(`Not a supported source file at pinned commit: ${path}`);
    }
    chosen = unique.map(path => byPath.get(path));
  } else {
    // No query => do not blindly fetch the first N files in an unknown repository.
    chosen = terms.length ? ranked.slice(0, maxFiles) : [];
  }
  const files = [], skipped = [], sourceFiles = [];
  for (const e of chosen) {
    if (typeof e.size === 'number' && (e.size > maxFileBytes || e.size > maxTotalBytes - metrics.bytes_read)) {
      skipped.push({ path: e.path, reason: 'size_limit' });
      metrics.skipped_files += 1;
      continue;
    }
    try {
      const data = await call('readFile', repository, e.path, sha);
      if (!data || typeof data.content !== 'string') throw new Error('Non-text response');
      const size = Buffer.byteLength(data.content, 'utf8');
      if (size > maxFileBytes || size > maxTotalBytes - metrics.bytes_read) {
        skipped.push({ path: e.path, reason: 'size_limit' });
        metrics.skipped_files += 1;
        continue;
      }
      if (data.content.includes('\0') || data.content.startsWith('version https://git-lfs.github.com/spec/v1')) {
        skipped.push({ path: e.path, reason: 'binary_or_lfs' });
        metrics.skipped_files += 1;
        continue;
      }
      files.push({ path: e.path, blob_sha: data.sha || e.sha || null, bytes: size, ...(summary ? {} : { content: data.content }) });
      if (trace) sourceFiles.push({ path: e.path, content: data.content });
      metrics.bytes_read += size;
      metrics.files_read += 1;
    } catch (err) {
      metrics.errors += 1;
      skipped.push({ path: e.path, reason: 'read_error' });
      // Avoid echoing raw error details that might include tokens or sensitive responses.
    }
  }
  let reference_trace = null;
  if (trace && sourceFiles.length) {
    reference_trace = await traceReferences({
      entries: tree.entries, initialFiles: sourceFiles,
      readFile: path => call('readFile', repository, path, sha),
      maxDepth: 2,
      maxExtraFiles: Math.min(8, HARD_MAX_FILES - metrics.files_read),
      maxFileBytes, maxTotalBytes, fragmentDir,
    });
    metrics.files_read += reference_trace.additional_reads.length;
    metrics.bytes_read += reference_trace.additional_reads.reduce((n, f) => n + f.bytes, 0);
    metrics.skipped_files += reference_trace.skipped.length;
    metrics.errors += reference_trace.errors.length;
  }
  metrics.elapsed_ms = Math.max(0, now() - start);
  return { tool: 'chappy-file-scout', version: trace ? '0.2' : '0.1', mode: 'read', repository, commit_sha: sha, files, skipped, ...(trace ? { reference_trace: reference_trace || { candidates: [], edges: [], note: 'No seed files were read.' } } : {}), ...(paths.length || terms.length ? {} : { notice: 'No query or explicit paths: no source files were fetched.' }), metrics };
}

/** GitHub REST adapter. Private repos require GITHUB_TOKEN/GH_TOKEN with read access. */
export function createGitHubRestAdapter({ token = '', fetchImpl = globalThis.fetch, base = 'https://api.github.com' } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetch is required.');
  async function get(path) {
    const response = await fetchImpl(`${base}${path}`, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'chappy-file-scout/0.1',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) throw new Error(`GitHub GET failed (HTTP ${response.status}).`);
    return response.json();
  }
  const prefix = repository => `/repos/${checkRepo(repository).split('/').map(encodeURIComponent).join('/')}`;
  return {
    async resolveRef(repository, ref) {
      const data = await get(`${prefix(repository)}/git/ref/heads/${checkRef(ref).split('/').map(encodeURIComponent).join('/')}`);
      return data.object?.sha;
    },
    async listTree(repository, sha) {
      const data = await get(`${prefix(repository)}/git/trees/${encodeURIComponent(sha)}?recursive=1`);
      return { truncated: data.truncated, entries: data.tree };
    },
    async readFile(repository, path, sha) {
      const data = await get(`${prefix(repository)}/contents/${normalizedPath(path).split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(sha)}`);
      if (data.type !== 'file' || data.encoding !== 'base64' || typeof data.content !== 'string') throw new Error('Unsupported content type');
      const bytes = Buffer.from(data.content.replace(/\s/g, ''), 'base64');
      const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { sha: data.sha, content };
    },
  };
}

function usage() {
  return `Chappy File Scout v0.2 (READ ONLY; v0.1 default behavior)\n\nUsage:\n  node tools/file-scout/file-scout.mjs --repo owner/name --query "layout panel" [--summary]\n  node tools/file-scout/file-scout.mjs --repo owner/name --query "mock game" --trace --summary\n  node tools/file-scout/file-scout.mjs --repo owner/name --list --query "panel"\n  node tools/file-scout/file-scout.mjs --repo owner/name --ref <commitSHA> --path src/a.js --path src/b.js\n\nOptions:\n  --repo owner/name     Required repository\n  --ref branch-or-sha   Default: main; pinned to one commit\n  --query words         Filename/path search (not semantic search)\n  --path path           Repeatable exact path selection\n  --list                List candidate paths only\n  --summary             Omit source text from JSON output\n  --trace               Opt-in static reference tracking (v0.2)\n  --fragment-dir PATH   Optional fragment('name') convention, e.g. panels\n  --max-files N         Default 8; hard cap 20\n  --max-file-bytes N    Default 120000; hard cap 1000000\n  --max-total-bytes N   Default 400000; hard cap 1000000\n  --help                Print help\n\nPrivate repos: supply GITHUB_TOKEN or GH_TOKEN with read-only access.\nWrites no files and makes only GitHub GET requests.\n`;
}
export function parseArgs(argv) {
  const out = { paths: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (['--help', '-h'].includes(arg)) { out.help = true; continue; }
    if (arg === '--list') { out.listOnly = true; continue; }
    if (arg === '--summary') { out.summary = true; continue; }
    if (arg === '--trace') { out.trace = true; continue; }
    const dest = ({ '--repo': 'repository', '--ref': 'ref', '--query': 'query', '--path': 'paths', '--max-files': 'maxFiles', '--max-file-bytes': 'maxFileBytes', '--max-total-bytes': 'maxTotalBytes', '--fragment-dir': 'fragmentDir' })[arg];
    if (!dest || i + 1 >= argv.length || argv[i + 1].startsWith('--')) throw new Error(`Unknown or incomplete argument: ${arg}`);
    let value = argv[++i];
    if (dest.startsWith('max')) value = Number(value);
    if (dest === 'paths') out.paths.push(value); else out[dest] = value;
  }
  return out;
}

const invokedAsScript = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedAsScript) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      process.stdout.write(usage());
    } else {
      if (!args.repository) throw new Error('Missing --repo. Use --help for usage.');
      const adapter = createGitHubRestAdapter({ token: process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '' });
      const result = await runFileScout({ ...args, adapter });
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    }
  } catch (err) {
    process.stderr.write(`File Scout: ${err.message}\n`);
    process.exitCode = 1;
  }
}
