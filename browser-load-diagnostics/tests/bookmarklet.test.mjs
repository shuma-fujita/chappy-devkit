import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../bookmarklet.js',import.meta.url),'utf8');
const bookmarklet=(await readFile(new URL('../bookmarklet.txt',import.meta.url),'utf8')).trim();
assert.equal(decodeURIComponent(bookmarklet.slice('javascript:'.length)),source.trim());
assert.ok(bookmarklet.startsWith('javascript:'));
assert.doesNotThrow(()=>new Function(source));
console.log('Bookmarklet syntax and generated URL PASS');
