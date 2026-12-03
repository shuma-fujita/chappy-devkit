import test from 'node:test';
import assert from 'node:assert/strict';
import {makeLogoSelection,pickerTargetOrigin} from '../shared/picker.js';

test('versioned generic logo selection payload',()=>{
 assert.deepEqual(makeLogoSelection(' TORIKIZOKU.CO.JP '),{
  type:'logo-selected',version:1,domain:'torikizoku.co.jp'
 });
 for(const invalid of ['', '鳥貴族', 'example.com/logo.svg', 'invalid', 'https://example.com','a..com']){
  assert.equal(makeLogoSelection(invalid),null);
 }
});
test('safe iframe message target origin',()=>{
 assert.equal(pickerTargetOrigin('https://host.example/building'),'https://host.example');
 assert.equal(pickerTargetOrigin('https://unused.example/','https://host.example'),'https://host.example');
 assert.equal(pickerTargetOrigin('',''),null);
 assert.equal(pickerTargetOrigin('','javascript:alert(1)'),null);
 assert.equal(pickerTargetOrigin('https://trusted.example/','https://host.example/path'),null);
 assert.equal(pickerTargetOrigin('https://trusted.example/','https://host.example/'),null);
});
