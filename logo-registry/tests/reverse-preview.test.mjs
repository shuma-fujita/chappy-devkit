import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const ui=readFileSync(new URL('shared/ui.js',root),'utf8');
const css=readFileSync(new URL('shared/style.css',root),'utf8');
const mock=readFileSync(new URL('mock.html',root),'utf8');
const prod=readFileSync(new URL('index.html',root),'utf8');

test('mock calls actual P154 reverse functions instead of duplicating algorithms',()=>{
 assert.match(ui,/import\(KOMOREBI_REVERSE_URL\)/);
 assert.match(ui,/logo-color-reverse\.js\?v=commons-reverse-shared-20261204/);
 assert.match(ui,/algorithms\.reverseCommonsColors/);
 assert.match(ui,/algorithms\.reverseBottomCommonsColors/);
 assert.doesNotMatch(ui,/function reverseCommonsColors\s*\(/);
 assert.doesNotMatch(ui,/function reverseBottomCommonsColors\s*\(/);
 assert.match(ui,/if\(!product&&!sample&&reference\)/);
 assert.match(ui,/selection\?\(\)=>pickerSelect\(selection\):null,!manage\)/);
 assert.match(ui,/function grid\(root,images,links,edit=false,sample=false,onSelect=null,reference=false\)/);
 assert.match(ui,/grid\(\$\('newlogos'\),\[null,null\],sources,true\)/);
 assert.match(ui,/p\.replaceChildren\(sourceImage\)/);
 assert.match(ui,/p\.replaceChildren\(result\.image\)/);
});
test('reference cards only: register/edit and management views exclude reverse controls',()=>{
 assert.match(mock,/reverse-preview-v2/);
 assert.doesNotMatch(prod,/reverse-preview-v1/);
 assert.match(css,/\.preview canvas/);
});
