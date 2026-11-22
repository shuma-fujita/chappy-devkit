import test from 'node:test';
import assert from 'node:assert/strict';
import { runFileScout, parseArgs } from '../tools/file-scout.mjs';

const SHA='a'.repeat(40);
const sources={
 'app/mock.html':'<script type="module" src="./mock-ui.js?v=1"></script>',
 'app/mock-ui.js':"import './dev-panel-layout.js?v=2';",
 'app/panels/game.mock.css':'a{color:green}',
 'app/panels/game.mock.html':'<div id="screen"></div>',
 'app/panels/game.css':'.game{}',
 'app/panels/game.html':'<article></article>',
 'app/panels/game.frame.html':'<div></div>',
 'app/panels/game.touch.html':'<div></div>',
 'app/build-ui.mjs':"write('mock.html', output);read('page-shell.html');fragment('game.frame')",
 'app/page-shell.html':'<div class="shell"></div>',
 'app/dev-panel-layout.js':'export const foo=1;',
};
function adapter() {
 const calls=[];
 return {
  calls,
  async resolveRef(repo,branch){calls.push(['resolve',repo,branch]);return SHA;},
  async listTree(repo,sha){calls.push(['tree',repo,sha]);return {entries:Object.entries(sources).map(([path,content])=>({path,type:'blob',size:Buffer.byteLength(content)})),truncated:false};},
  async readFile(repo,path,sha){calls.push(['read',repo,path,sha]);if(!(path in sources))throw Error('No such file');return {content:sources[path],sha:'b'.repeat(40)};},
 };
}

test('v0.1 default behavior remains unchanged and avoids reference reads',async()=>{
 const a=adapter();
 const result=await runFileScout({adapter:a,repository:'demo/project',query:'mock game',summary:true});
 assert.equal(result.version,'0.1');
 assert.equal(Object.hasOwn(result,'reference_trace'),false);
 assert.equal(result.metrics.api_requests,2+result.metrics.files_read);
 assert.ok(result.files.every(f=>!('content' in f)));
 assert.ok(a.calls.filter(c=>c[0]==='read').every(c=>c[3]===SHA));
});

test('v0.2 opt-in recovers generated-by and page-shell links with pinned SHA',async()=>{
 const a=adapter();
 const result=await runFileScout({adapter:a,repository:'demo/project',query:'mock game',summary:true,trace:true,fragmentDir:'panels'});
 assert.equal(result.version,'0.2');
 const c=new Set(result.reference_trace.candidates.map(x=>x.path));
 for(const p of ['app/mock.html','app/mock-ui.js','app/panels/game.mock.css','app/panels/game.mock.html','app/build-ui.mjs','app/page-shell.html']) assert.ok(c.has(p),`Missing ${p}`);
 const generator=result.reference_trace.candidates.find(x=>x.path==='app/build-ui.mjs');
 assert.equal(generator.reason,'generated-by');
 assert.ok(result.reference_trace.edges.some(x=>x.to_path==='app/page-shell.html'&&x.relation==='reads'));
 assert.ok(result.metrics.api_requests > 2+result.files.length);
 assert.equal(result.metrics.files_read, a.calls.filter(c=>c[0]==='read').length);
 assert.ok(a.calls.every(x=>x[0]!=='read'||x[3]===SHA));
 assert.ok(result.files.every(x=>!('content' in x)));
 assert.equal(JSON.stringify(result).includes('write('),false); // No generator content in trace results
});

test('v0.2 parser opt-in and no-seed safety',async()=>{
 assert.deepEqual(parseArgs(['--repo','demo/project','--trace','--fragment-dir','panels','--summary']),{paths:[],repository:'demo/project',trace:true,fragmentDir:'panels',summary:true});
 const a=adapter();
 const r=await runFileScout({adapter:a,repository:'demo/project',query:'not-a-match',trace:true});
 assert.deepEqual(r.reference_trace.candidates,[]);
 assert.equal(a.calls.filter(x=>x[0]==='read').length,0);
});
