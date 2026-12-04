import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const ui=readFileSync(new URL('shared/ui.js',root),'utf8');
const css=readFileSync(new URL('shared/style.css',root),'utf8');
const mock=readFileSync(new URL('mock.html',root),'utf8');
const prod=readFileSync(new URL('index.html',root),'utf8');

test('both reference views call the actual P154 normal reverse without duplicating algorithms',()=>{
 assert.match(ui,/import\(KOMOREBI_REVERSE_URL\)/);
 assert.match(ui,/logo-color-reverse\.js\?v=commons-reverse-shared-20261204/);
 assert.match(ui,/algorithms\.reverseCommonsColors/);
 assert.doesNotMatch(ui,/reverseBottomCommonsColors|Reverse Bottom|\['bottom'/);
 assert.match(ui,/\[\['none','元画像'\],\['full','Reverse'\]\]/);
 assert.doesNotMatch(ui,/function reverseCommonsColors\s*\(/);
 assert.doesNotMatch(ui,/function reverseBottomCommonsColors\s*\(/);
 assert.match(ui,/const reversePreviewEnabled=reference&&!sample&&!pickerMode;/);
 assert.match(ui,/if\(reversePreviewEnabled\)/);
 assert.doesNotMatch(ui,/!product&&!sample&&reference/);
 assert.match(ui,/selection\?\(\)=>pickerSelect\(selection\):null,!manage\)/);
 assert.match(ui,/function grid\(root,images,links,edit=false,sample=false,onSelect=null,reference=false\)/);
 assert.match(ui,/grid\(\$\('newlogos'\),\[null,null\],sources,true\)/);
 assert.match(ui,/p\.replaceChildren\(sourceImage\)/);
 assert.match(ui,/p\.replaceChildren\(result\.image\)/);
});
test('mock and product share reference UI; Picker and register/edit/management do not show controls',()=>{
 assert.match(mock,/20261204-reverse-reference-v4/);
 assert.match(prod,/20261204-reverse-reference-v4/);
 assert.match(ui,/const pickerMode=product&&pickerParams\.get\('view'\)==='picker'/);
 assert.match(ui,/selection\?\(\)=>pickerSelect\(selection\):null,!manage\)/);
 assert.match(ui,/grid\(\$\('newlogos'\),\[null,null\],sources,true\)/);
 assert.match(css,/\.preview canvas/);
});
