import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const skip = new Set(['.git', 'node_modules']);
function filesIn(dir) {
  const result = [];
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) result.push(...filesIn(full));
    else result.push(full);
  }
  return result;
}
const files = filesIn(root);
const relative = file => path.relative(root, file).replaceAll(path.sep, '/');
const historical = file => relative(file).startsWith('docs/archive/');

test('all current Markdown links point to existing local files or directories', () => {
  let checked = 0;
  for (const file of files.filter(f => f.endsWith('.md') && !historical(f))) {
    const text = readFileSync(file, 'utf8');
    const links = text.matchAll(/\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g);
    for (const match of links) {
      const href = match[1];
      if (/^(?:https?:|mailto:|data:|#)/i.test(href)) continue;
      const pathname = decodeURIComponent(href.split('#')[0].split('?')[0]);
      if (!pathname) continue;
      const resolved = path.resolve(path.dirname(file), pathname);
      assert.ok(resolved.startsWith(root + path.sep), 'Link escapes repository: ' + relative(file) + ' -> ' + href);
      assert.ok(existsSync(resolved), 'Broken local link: ' + relative(file) + ' -> ' + href);
      checked++;
    }
  }
  assert.ok(checked > 20, 'Expected to inspect actual current-document links');
});

test('moved tools have no broken relative JavaScript imports', () => {
  let checked = 0;
  for (const file of files.filter(f => f.endsWith('.mjs'))) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/^(?:import\s+(?:[^'"\n]*?\s+from\s+)?|export\s+[^'"\n]*?\s+from\s+)['"](\.[^'"]+)['"]/gm)) {
      const target = path.resolve(path.dirname(file), match[1].split('?')[0]);
      assert.ok(existsSync(target), 'Broken import: ' + relative(file) + ' -> ' + match[1]);
      checked++;
    }
  }
  assert.ok(checked > 20, 'Expected to inspect tool and test imports');
});

test('CLI usage samples in source files use paths that exist after restructuring', () => {
  let checked = 0;
  for (const file of files.filter(f => f.endsWith('.mjs') && !relative(f).includes('/tests/'))) {
    const text = readFileSync(file, 'utf8');
    for (const match of text.matchAll(/node (tools\/[a-z0-9./-]+\.mjs)/gi)) {
      assert.ok(existsSync(path.join(root, match[1])), 'Stale CLI path in ' + relative(file) + ': ' + match[1]);
      checked++;
    }
  }
  assert.ok(checked >= 4, 'Expected CLI usage examples in source');
});

test('the tool folder index links to all independent tool READMEs', () => {
  const rootReadme = readFileSync(path.join(root, 'README.md'), 'utf8');
  const names = ['file-scout', 'evaluation', 'usage-monitor', 'osm-facade-diagnostics'];
  for (const name of names) {
    const doc = 'tools/' + name + '/README.md';
    assert.ok(rootReadme.includes(doc), 'Main index omits ' + doc);
    assert.ok(existsSync(path.join(root, doc)), 'Missing tool README ' + doc);
  }
  assert.ok(existsSync(path.join(root, 'docs/README.md')));
  for (const group of ['guides','measurement','benchmarks','observations','design','archive']) {
    assert.ok(existsSync(path.join(root,'docs',group,'README.md')), 'Missing docs group '+group);
  }
});

test('recorded metrics and dashboard evidence resolve to current docs', () => {
  const paths = [
    path.join(root,'data/usage-events.json'),
    path.join(root,'data/measurement-pairs.json'),
    path.join(root,'data/efficiency-cases.json'),
  ];
  const [usage,measurements,efficiency] = paths.map(file => JSON.parse(readFileSync(file, 'utf8')));
  const refs = [
    ...usage.events.map(item => item.evidence),
    ...measurements.cases.map(item => item.source),
    ...efficiency.cases.map(item => item.source),
  ];
  for (const ref of refs) {
    assert.match(ref, /^docs\\/[a-z][a-z0-9-]*\\/[A-Za-z0-9._-]+\\.md$/, 'Non-categorized evidence path');
    const resolved = path.resolve(root, ref);
    assert.ok(existsSync(resolved), 'Missing evidence document: ' + ref);
  }
  const html = readFileSync(path.join(root,'dashboard/index.html'),'utf8');
  const match = html.match(/<script type="application\\/json" id="dashboard-data">\\s*([\\s\\S]*?)\\s*<\\/script>/);
  assert.ok(match,'Missing dashboard data');
  const embedded = JSON.parse(match[1]);
  assert.deepEqual(embedded.usage.events,usage.events);
  assert.deepEqual(embedded.measurements.cases,measurements.cases);
  assert.deepEqual(embedded.efficiency.cases,efficiency.cases);
});
