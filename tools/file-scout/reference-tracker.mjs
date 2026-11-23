/**
 * Chappy File Scout v0.2: bounded, read-only, best-effort reference discovery.
 * Parses static references only; never executes repository code or makes network calls.
 */
import path from 'node:path';
const posix = path.posix;

const SOURCE = /\.(?:html?|css|scss|js|jsx|mjs|cjs|ts|tsx|json|md|ya?ml|xml|py|java|rs|go|sh|txt|vue|svelte|sql|toml)$/i;
const SECRET = /(^|\/)(?:\.git(?:\/|$)|\.env(?:\.[^/]*)?|\.npmrc|\.pypirc|\.netrc|id_(?:rsa|dsa|ecdsa|ed25519)|credentials(?:\.[^/]*)?|secrets?(?:\.json|\.ya?ml)?|[^/]*\.(?:pem|p12|pfx|p8|key|keystore|tfstate))(?:\/|$)/i;
const BUILDER = /(?:^|\/)(?:build|generate|generator|compile|bundle|assemble|render)[^/]*\.(?:mjs|cjs|js|ts|py)$/i;
const EXTENSION_FALLBACKS = ['.js', '.mjs', '.ts', '.jsx', '.tsx', '.json', '.css', '.html', '/index.js', '/index.ts'];

const validTreePath = p => typeof p === 'string' && p.length > 0 && !p.startsWith('/') && !p.includes('\\') && !p.split('/').includes('..') && !p.split('/').includes('.') && !SECRET.test(p) && SOURCE.test(p);

function resolveWithinRepo(fromPath, raw, treePaths) {
  if (typeof raw !== 'string' || !raw || raw.length > 512 || /[\x00-\x1F\\%]/.test(raw)) return null;
  const reference = raw.trim().split(/[?#]/, 1)[0];
  if (!reference || reference.startsWith('/') || reference.startsWith('#') || reference.startsWith('//') || /^(?:[a-z][\w+.-]*:)/i.test(reference)) return null;
  const p = posix.normalize(posix.join(posix.dirname(fromPath), reference));
  if (p === '.' || p === '..' || p.startsWith('../') || !validTreePath(p)) {
    // Extensionless JS imports can still resolve to supported local paths.
    if (!p || p === '..' || p.startsWith('../') || p.startsWith('/') || SECRET.test(p) || p.includes('\\')) return null;
  }
  const choices = [p, ...EXTENSION_FALLBACKS.map(suffix => p + suffix)];
  return choices.find(candidate => validTreePath(candidate) && treePaths.has(candidate)) || null;
}

/** Return explicit static edges; unresolvable/external references are not followed. */
export function extractReferences(filePath, content, treePaths, { fragmentDir = null } = {}) {
  if (!validTreePath(filePath) || typeof content !== 'string' || !(treePaths instanceof Set)) throw new Error('Invalid reference extraction input');
  const found = [], unresolved = [];
  const emitted = new Set();
  const source = content.slice(0, 120_000);
  const emit = (raw, relation) => {
    const to_path = resolveWithinRepo(filePath, raw, treePaths);
    if (!to_path) { if (unresolved.length < 40) unresolved.push({ from_path: filePath, relation, reason: 'missing_external_or_unsafe' }); return; }
    const key = `${relation}\0${to_path}`;
    if (!emitted.has(key)) { emitted.add(key); found.push({ from_path: filePath, to_path, relation, verified: true }); }
  };
  const extract = (regex, relation, group) => { let match; while ((match = regex.exec(source)) !== null) { if (found.length >= 150) break; emit(match[group], relation); } };
  if (/\.(?:mjs|cjs|jsx?|tsx?)$/i.test(filePath)) {
    extract(/\bimport\s+(?:(?:[\w*{},\s]{1,160})\s+from\s+)?(['"])([^'"\n]+)\1/g, 'imports', 2);
    extract(/\bexport\s+[^;\n]{0,160}?\s+from\s+(['"])([^'"\n]+)\1/g, 'imports', 2);
    extract(/\bimport\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g, 'imports', 2);
    extract(/\brequire\s*\(\s*(['"])([^'"\n]+)\1\s*\)/g, 'imports', 2);
    const io = /\b(read|readFileSync|write|writeFileSync)\s*\(\s*(['"])([^'"\n]+)\2\s*[,)]/g;
    let ioMatch;
    while ((ioMatch = io.exec(source)) !== null && found.length < 150) {
      emit(ioMatch[3], /^write/.test(ioMatch[1]) ? 'generates' : 'reads');
    }
    if (/\b(?:read|write|fragment)\s*\(\s*(?:[^)]{0,90}?\+|[^)]{0,90}?\?[^)]{0,90}?:)/.test(source)) {
      unresolved.push({ from_path: filePath, relation: 'dynamic-expression', reason: 'not_statically_resolved' });
    }
    if (fragmentDir) {
      const prefix = fragmentDir.replace(/^\.\//, '').replace(/\/$/, '');
      if (/^[\w./-]+$/.test(prefix) && !prefix.split('/').includes('..')) {
        const fragments = /\bfragment\s*\(\s*(['"])([\w.-]+)\1\s*\)/g;
        let match;
        while ((match = fragments.exec(source)) !== null && found.length < 150) {
          emit(`${prefix}/${match[2]}.html`, 'fragment-convention');
        }
      }
    }
  } else if (/\.html?$/i.test(filePath)) {
    extract(/<script\b[^>]{0,1500}?\bsrc\s*=\s*(['"])([^'"<>]+)\1/gi, 'html-script', 2);
    extract(/<link\b[^>]{0,1500}?\bhref\s*=\s*(['"])([^'"<>]+)\1/gi, 'html-link', 2);
  } else if (/\.(?:css|scss)$/i.test(filePath)) {
    extract(/@import\s+(?:url\(\s*)?(['"])([^'"\n]+)\1/g, 'css-import', 2);
  }
  return { edges: found, unresolved };
}

/**
 * Trace references from already loaded source text and a small, bounded set of
 * likely generator scripts. Caller must supply a readFile() pinned to the SAME
 * Git commit as entries/initialFiles. No source text is returned or persisted.
 */
export async function traceReferences({
  entries,
  initialFiles,
  readFile,
  maxDepth = 2,
  maxExtraFiles = 8,
  maxFileBytes = 120_000,
  maxTotalBytes = 400_000,
  fragmentDir = null,
} = {}) {
  if (!Array.isArray(entries) || !Array.isArray(initialFiles) || typeof readFile !== 'function') throw new Error('Invalid trace inputs');
  if (!Number.isSafeInteger(maxDepth) || maxDepth < 1 || maxDepth > 2) throw new Error('trace depth must be 1 or 2');
  if (!Number.isSafeInteger(maxExtraFiles) || maxExtraFiles < 0 || maxExtraFiles > 20) throw new Error('Invalid trace file budget');
  const allowed = new Map(entries.filter(e => e?.type === 'blob' && validTreePath(e.path)).map(e => [e.path, e]));
  const paths = new Set(allowed.keys());
  const sources = new Map(initialFiles.filter(f => paths.has(f.path) && typeof f.content === 'string').map(f => [f.path, f.content]));
  const initialPaths = new Set(sources.keys());
  let usedBytes = [...sources.values()].reduce((n, s) => n + Buffer.byteLength(s, 'utf8'), 0);
  const extraReads = [], skipped = [], errors = [], edges = [], unresolved = [];
  let attempts = 0;
  const nodes = new Map(), edgeKeys = new Set(), scanned = new Set();
  const queue = [];
  for (const key of initialPaths) {
    nodes.set(key, { path: key, reason: 'selected', from_path: null, depth: 0, verified: true });
    queue.push({ path: key, depth: 0 });
  }
  async function load(filePath) {
    if (sources.has(filePath)) return sources.get(filePath);
    const info = allowed.get(filePath);
    if (!info) return null;
    if (attempts >= maxExtraFiles) { skipped.push({ path: filePath, reason: 'file_budget' }); return null; }
    if (info.size > maxFileBytes || info.size > maxTotalBytes - usedBytes) {
      skipped.push({ path: filePath, reason: 'size_budget' });
      return null;
    }
    try {
      attempts++;
      const data = await readFile(filePath);
      if (!data || typeof data.content !== 'string') throw new Error('Not text');
      const len = Buffer.byteLength(data.content, 'utf8');
      if (len > maxFileBytes || usedBytes + len > maxTotalBytes || data.content.includes('\0') || data.content.startsWith('version https://git-lfs.github.com/spec/v1')) {
        skipped.push({ path: filePath, reason: 'unsafe_or_size' });
        return null;
      }
      usedBytes += len;
      sources.set(filePath, data.content);
      extraReads.push({ path: filePath, bytes: len });
      return data.content;
    } catch {
      errors.push({ path: filePath, reason: 'read_error' });
      return null;
    }
  }
  function record(node, edge, depth) {
    if (edges.length >= 200) return;
    const k = `${edge.from_path}\0${edge.to_path}\0${edge.relation}`;
    if (!edgeKeys.has(k)) { edgeKeys.add(k); edges.push({ ...edge, depth }); }
    if (!nodes.has(node.path)) {
      nodes.set(node.path, node);
      if (depth < maxDepth) queue.push({ path: node.path, depth });
    }
  }
  // Discover reverse links using a limited same-directory build/generate script scan.
  const parentDirs = new Set([...initialPaths].map(p => posix.dirname(p)));
  const generatorPaths = [...paths].filter(p => BUILDER.test(p) && parentDirs.has(posix.dirname(p)))
    .sort((a, b) => a.localeCompare(b)).slice(0, 4);
  for (const script of generatorPaths) {
    const content = await load(script);
    if (content === null) continue;
    const extracted = extractReferences(script, content, paths, { fragmentDir });
    const generatedSeeds = extracted.edges.filter(e => e.relation === 'generates' && initialPaths.has(e.to_path));
    if (!generatedSeeds.length) continue;
    // A build script gets a reverse candidate edge to the generated seed file.
    const generated = generatedSeeds[0].to_path;
    record({ path: script, reason: 'generated-by', from_path: generated, depth: 1, verified: true },
      { from_path: script, to_path: generated, relation: 'generates', verified: true }, 1);
  }
  for (let i = 0; i < queue.length; i++) {
    const { path: current, depth } = queue[i];
    if (scanned.has(current) || depth >= maxDepth) continue;
    scanned.add(current);
    const content = await load(current);
    if (content === null) continue;
    const extracted = extractReferences(current, content, paths, { fragmentDir });
    for (const e of extracted.edges) {
      if (edges.length >= 200) break;
      const candidateDepth = depth + 1;
      record({ path: e.to_path, reason: e.relation, from_path: current, depth: candidateDepth, verified: true }, e, candidateDepth);
    }
    for (const item of extracted.unresolved) if (unresolved.length < 100) unresolved.push(item);
  }
  return {
    candidates: [...nodes.values()].sort((a, b) => a.depth - b.depth || a.path.localeCompare(b.path)),
    edges,
    unresolved_count: unresolved.length,
    additional_reads: extraReads,
    skipped,
    errors,
    generator_candidates_scanned: generatorPaths.length,
    read_attempts: attempts,
    limited: skipped.length > 0 || errors.length > 0 || edges.length >= 200,
    note: 'Static best-effort references only. Candidates are not proof of complete dependency coverage.',
  };
}
