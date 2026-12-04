import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// The pixel contracts live with the single real algorithm in Komorebi
// (tests/logo-color-reverse.mjs). This optional Lab checks that it imports
// that same source rather than storing its own copied reverse functions.
const source=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('Wikidata Logo Lab calls the production P154 normal reverse module without a partial-reverse path',()=>{
 assert.match(source,/import\(COMMON_REVERSE_URL\)/);
 assert.match(source,/logo-color-reverse\.js\?v=commons-reverse-shared-20261204/);
 assert.match(source,/\.reverseCommonsColors\(image\)/);
 assert.doesNotMatch(source,/reverseBottomCommonsColors|reverse-bottom|row\.reverseBottom|reverseBottomResult/);
 assert.doesNotMatch(source,/function reverseCommonsColors\s*\(/);
 assert.doesNotMatch(source,/function reverseBottom\s*\(/);
 assert.match(source,/async function reverseAlphaLayers\(image\)/);
});
