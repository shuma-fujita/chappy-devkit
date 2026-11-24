import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const groups=['file-scout','osm-facade-diagnostics','evaluation','usage-monitor'];
const ignored=new Set(['.git','node_modules']);
const allFiles=dir=>readdirSync(dir).flatMap(name=>{
  if(ignored.has(name))return [];
  const full=path.join(dir,name);
  return statSync(full).isDirectory()?allFiles(full):[full];
});
const files=allFiles(root);
const repoPath=file=>path.relative(root,file).replaceAll(path.sep,'/');
const safeTarget=(from,href)=>{
  const pathname=decodeURIComponent(href.split('#')[0].split('?')[0]);
  if(!pathname)return null;
  const resolved=path.resolve(path.dirname(from),pathname);
  assert.ok(resolved.startsWith(root+path.sep),'Link escapes repo: '+repoPath(from)+' -> '+href);
  return resolved;
};

test('root contains only four tool directories and README',()=>{
  assert.deepEqual(readdirSync(root).filter(name => name !== '.git').sort(),['README.md',...groups].sort());
  const intro=readFileSync(path.join(root,'README.md'),'utf8');
  for(const name of groups){
    assert.ok(intro.includes('('+name+'/README.md)'), 'Tool missing from root index: '+name);
    assert.ok(existsSync(path.join(root,name,'README.md')));
  }
});
test('every tool has self-owned help and verification data',()=>{
  for(const name of groups){
    assert.ok(existsSync(path.join(root,name,'tests')));
    assert.ok(existsSync(path.join(root,name,'README.md')));
  }
  assert.ok(existsSync(path.join(root,'file-scout/validation/README.md')));
  assert.ok(existsSync(path.join(root,'osm-facade-diagnostics/validation/README.md')));
  assert.ok(existsSync(path.join(root,'evaluation/data/README.md')));
  assert.ok(existsSync(path.join(root,'usage-monitor/dashboard/index.html')));
});
test('every active Markdown relative link exists after rearrangement',()=>{
  let checked=0;
  for(const file of files.filter(x=>x.endsWith('.md'))){
    const text=readFileSync(file,'utf8');
    for(const match of text.matchAll(/\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)){
      const href=match[1];
      if(/^(?:https?:|mailto:|data:|#)/i.test(href))continue;
      const resolved=safeTarget(file,href);
      if(!resolved)continue;
      assert.ok(existsSync(resolved),'Broken link: '+repoPath(file)+' -> '+href);
      checked++;
    }
  }
  assert.ok(checked>35,'Expected real Markdown links to check');
});
test('relative ESM imports resolve to an existing module',()=>{
  let checked=0;
  for(const file of files.filter(x=>x.endsWith('.mjs'))){
    const text=readFileSync(file,'utf8');
    for(const m of text.matchAll(/^(?:import\s+(?:[^'"\n]*?\s+from\s+)?|export\s+[^'"\n]*?\s+from\s+)['"](\.[^'"]+)['"]/gm)){
      const resolved=path.resolve(path.dirname(file),m[1].split('?')[0]);
      assert.ok(existsSync(resolved),'Broken import: '+repoPath(file)+' -> '+m[1]);
      checked++;
    }
  }
  assert.ok(checked>20,'Expected module imports to inspect');
});
test('CLI examples inside actual modules do not reference moved executables',()=>{
  let checked=0;
  for(const file of files.filter(x=>x.endsWith('.mjs')&&!repoPath(x).includes('/tests/'))){
    const source=readFileSync(file,'utf8');
    for(const m of source.matchAll(/node ((?:file-scout|evaluation|usage-monitor|osm-facade-diagnostics)\/[a-z0-9./-]+\.mjs)/gi)){
      assert.ok(existsSync(path.join(root,m[1])),'Stale CLI example in '+repoPath(file)+': '+m[1]);
      checked++;
    }
  }
  assert.ok(checked>=4,'Expected CLI examples');
});
test('usage, measurements and embedded offline monitor share matching evidence paths',()=>{
  const usage=JSON.parse(readFileSync(path.join(root,'usage-monitor/data/usage-events.json'),'utf8'));
  const comparison=JSON.parse(readFileSync(path.join(root,'evaluation/data/measurement-pairs.json'),'utf8'));
  const efficiency=JSON.parse(readFileSync(path.join(root,'evaluation/data/efficiency-cases.json'),'utf8'));
  const evidence=[...usage.events.map(x=>x.evidence),...comparison.cases.map(x=>x.source),...efficiency.cases.map(x=>x.source)];
  for(const p of evidence){
    assert.match(p,/^(?:file-scout|usage-monitor|evaluation|osm-facade-diagnostics)\/(?:docs|validation)\/[A-Za-z0-9._-]+\.md$/);
    assert.ok(existsSync(path.join(root,p)),'Missing original evidence: '+p);
  }
  const html=readFileSync(path.join(root,'usage-monitor/dashboard/index.html'),'utf8');
  const match=html.match(/<script type="application\/json" id="dashboard-data">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(match,'Offline monitor has no embedded data');
  const embedded=JSON.parse(match[1]);
  assert.deepEqual(embedded.usage,usage);
  assert.deepEqual(embedded.measurements,comparison);
  assert.deepEqual(embedded.efficiency,efficiency);
});
