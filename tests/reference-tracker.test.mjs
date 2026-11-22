import test from 'node:test';
import assert from 'node:assert/strict';
import { extractReferences, traceReferences } from '../tools/reference-tracker.mjs';

const files = {
  'komorebi3d/mock.html': '<!doctype html><script type="module" src="./mock-ui.js?v=20261122"></script>',
  'komorebi3d/mock-ui.js': "import {a} from './dev-panel-layout.js?v=1'; import './local-storage-panel.js?v=2';",
  'komorebi3d/dev-panel-layout.js': "import './local-storage-panel.js';",
  'komorebi3d/local-storage-panel.js': 'export const value=1;',
  'komorebi3d/build-ui.mjs': "const read=x=>x; write('mock.html',expected);read('page-shell.html');read('panels/game.mock.css');fragment('game.frame'); read('panels/'+name+'.html');",
  'komorebi3d/page-shell.html': '<!-- panel:game -->',
  'komorebi3d/panels/game.mock.css': '.test{color:green}',
  'komorebi3d/panels/game.mock.html': '<div class="play-surface"></div>',
  'komorebi3d/panels/game.frame.html': '<section></section>',
  'komorebi3d/panels/main.css': '@import "./base.css?version=1";',
  'komorebi3d/panels/base.css': '.a{color:blue}',
  'komorebi3d/entry.html': '<link rel="stylesheet" href="./panels/main.css"/>',
  'komorebi3d/evil.js': "import '../../outside.js'; import 'https://elsewhere.example/a.js'; import './.env';",
  'outside.js': 'export const hidden=1;',
  'komorebi3d/.env': 'PRIVATE',
};
const entries = Object.entries(files).map(([path, content]) => ({path,type:'blob',size:Buffer.byteLength(content)}));
const valid = new Set(entries.map(x=>x.path));

function fakeRead(ref='b'.repeat(40)) {
  const calls=[];
  const readFile=async path=>{ calls.push({path,ref});if (!(path in files)) throw new Error('Not found');return {content:files[path]}; };
  return {calls,readFile};
}
const seeds=['komorebi3d/mock.html','komorebi3d/mock-ui.js','komorebi3d/panels/game.mock.css','komorebi3d/panels/game.mock.html'];
const initialFiles=seeds.map(path=>({path,content:files[path]}));

test('HTML and CSS static relative references strip query and resolve within tree',()=>{
  const html=extractReferences('komorebi3d/mock.html',files['komorebi3d/mock.html'],valid);
  assert.deepEqual(html.edges.map(x=>x.to_path),['komorebi3d/mock-ui.js']);
  const link=extractReferences('komorebi3d/entry.html',files['komorebi3d/entry.html'],valid);
  assert.equal(link.edges[0].to_path,'komorebi3d/panels/main.css');
  const css=extractReferences('komorebi3d/panels/main.css',files['komorebi3d/panels/main.css'],valid);
  assert.equal(css.edges[0].to_path,'komorebi3d/panels/base.css');
});

test('JavaScript imports, generator writes and read references have direction and type',()=>{
  const src=extractReferences('komorebi3d/build-ui.mjs',files['komorebi3d/build-ui.mjs'],valid,{fragmentDir:'panels'});
  const compact=src.edges.map(e=>[e.to_path,e.relation]);
  assert.ok(compact.some(([p,reason])=>p==='komorebi3d/mock.html' && reason==='generates'));
  assert.ok(compact.some(([p,reason])=>p==='komorebi3d/page-shell.html' && reason==='reads'));
  assert.ok(compact.some(([p,reason])=>p==='komorebi3d/panels/game.frame.html' && reason==='fragment-convention'));
  assert.ok(src.unresolved.some(x=>x.relation==='dynamic-expression'));
});

test('reverse generator discovery and depth-two links recover missing benchmark files',async()=>{
  const { readFile,calls } = fakeRead();
  const result=await traceReferences({entries,initialFiles,readFile,maxDepth:2,maxExtraFiles:8,fragmentDir:'panels'});
  const found=new Set(result.candidates.map(x=>x.path));
  const target=['komorebi3d/mock.html','komorebi3d/mock-ui.js','komorebi3d/panels/game.mock.html','komorebi3d/panels/game.mock.css','komorebi3d/build-ui.mjs','komorebi3d/page-shell.html'];
  assert.deepEqual(target.filter(x=>found.has(x)),target);
  assert.ok(result.edges.some(e=>e.from_path==='komorebi3d/build-ui.mjs'&&e.to_path==='komorebi3d/mock.html'&&e.relation==='generates'));
  const pageShell=result.candidates.find(x=>x.path==='komorebi3d/page-shell.html');
  assert.equal(pageShell.depth,2);
  assert.equal(pageShell.from_path,'komorebi3d/build-ui.mjs');
  assert.equal(result.additional_reads.filter(x=>x.path==='komorebi3d/build-ui.mjs').length,1);
  assert.ok(calls.length<=8);
  assert.ok(result.candidates.every(x=>x.verified));
});

test('unsafe paths, external URLs and secrets are excluded from results',()=>{
  const r=extractReferences('komorebi3d/evil.js',files['komorebi3d/evil.js'],valid);
  assert.ok(!r.edges.some(x=>x.to_path==='komorebi3d/.env'));
  assert.ok(!r.edges.some(x=>x.to_path==='outside.js'));
  assert.ok(!r.edges.some(x=>/elsewhere/.test(x.to_path)));
});

test('circular imports do not trigger repeated reads',async()=>{
  const {readFile,calls}=fakeRead();
  const r=await traceReferences({entries,initialFiles:[{path:'komorebi3d/dev-panel-layout.js',content:files['komorebi3d/dev-panel-layout.js']}],readFile,maxDepth:2,maxExtraFiles:5});
  assert.ok(r.candidates.some(x=>x.path==='komorebi3d/local-storage-panel.js'));
  assert.equal(calls.filter(x=>x.path==='komorebi3d/local-storage-panel.js').length,1);
});

test('resource limits stop reads and report incomplete traversal',async()=>{
  const {readFile,calls}=fakeRead();
  const r=await traceReferences({entries,initialFiles,readFile,maxDepth:2,maxExtraFiles:0});
  assert.equal(calls.length,0);
  assert.ok(r.skipped.length>0);
  assert.equal(r.limited,true);
});

test('size caps prevent fetching large candidates',async()=>{
  const {readFile,calls}=fakeRead();
  const r=await traceReferences({entries,initialFiles,readFile,maxDepth:2,maxExtraFiles:8,maxFileBytes:4});
  assert.equal(calls.length,0);
  assert.ok(r.skipped.some(x=>x.reason==='size_budget'));
});

test('read callback errors are caught without exposing raw error messages',async()=>{
  const readFile=async()=>{throw new Error('very secret token');};
  const r=await traceReferences({entries,initialFiles,readFile,maxDepth:2,maxExtraFiles:2});
  assert.ok(r.errors.length>0);
  assert.equal(JSON.stringify(r).includes('very secret token'),false);
  assert.ok(r.read_attempts<=2);
});

test('trace depth is capped and invalid inputs rejected',async()=>{
  await assert.rejects(()=>traceReferences({entries,initialFiles,readFile:async()=>({content:'abc'}),maxDepth:5}),/depth/);
  await assert.rejects(()=>traceReferences({entries,initialFiles,readFile:null}),/inputs/);
});
