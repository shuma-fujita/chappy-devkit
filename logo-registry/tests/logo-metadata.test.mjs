import test from 'node:test';
import assert from 'node:assert/strict';
import {logoFilename,normalizeLogoMetadata} from '../shared/logo-metadata.js';

const legacy={
 id:'brand-1',brand:'鳥貴族',domain:'torikizoku.co.jp',folder:'torikizoku.co.jp',
 qid:'',rights:'',createdAt:'2026-12-01',updatedAt:'2026-12-04',
 logos:[{type:'horizontal',file:'horizontal.svg',source:'https://example.org/logo.svg',
  width:180,height:90,ratio:2}]
};
test('metadata retains details and converts legacy logo arrays to canonical keys',()=>{
 const record=normalizeLogoMetadata(legacy);
 assert.deepEqual(record,{
  id:'brand-1',brand:'鳥貴族',domain:'torikizoku.co.jp',
  qid:'',rights:'',createdAt:'2026-12-01',updatedAt:'2026-12-04',
  logos:{horizontal:{ext:'svg',width:180,height:90,source:'https://example.org/logo.svg'}}
 });
 assert.equal(logoFilename('horizontal',record.logos.horizontal),'horizontal.svg');
 assert.deepEqual(normalizeLogoMetadata(record),record,'new metadata is idempotent');
});
test('two fixed logo slots and all supported extensions use derived filenames',()=>{
 for(const ext of ['svg','png','webp','jpg','jpeg','avif']){
  assert.equal(logoFilename('horizontal',{ext}),'horizontal.'+ext);
  assert.equal(logoFilename('symbol',{ext}),'symbol.'+ext);
 }
 const record=normalizeLogoMetadata({...legacy,folder:undefined,logos:{
  horizontal:{ext:'avif',width:199,height:108,source:''},
  symbol:{ext:'png',width:80,height:80}
 }});
 assert.deepEqual(Object.keys(record.logos),['horizontal','symbol']);
 assert.equal(record.logos.symbol.source,'');
 assert.equal(record.logos.horizontal.width/record.logos.horizontal.height,199/108);
});
test('invalid or unsafe metadata cannot derive image paths',()=>{
 const unsafe=[
  {...legacy,folder:'../other'},
  {...legacy,logos:[{type:'horizontal',file:'../escape.svg',width:180,height:90}]},
  {...legacy,logos:[{type:'horizontal',file:'horizontal_1.svg',width:180,height:90}]},
  {...legacy,logos:[{type:'horizontal',file:'symbol.svg',width:180,height:90}]},
  {...legacy,logos:[...legacy.logos,...legacy.logos]},
  {...legacy,logos:{horizontal:{ext:'svg/../evil',width:180,height:90}}},
  {...legacy,logos:{foo:{ext:'svg',width:180,height:90}}},
  {...legacy,logos:{symbol:{ext:'svg',width:-1,height:90}}},
  {...legacy,logos:{symbol:{ext:'svg',width:1,height:0}}},
  {...legacy,logos:{symbol:{ext:'svg',width:1,height:90,source:123}}},
  {...legacy,logos:null}
 ];
 for(const record of unsafe)assert.throws(()=>normalizeLogoMetadata(record),/不正/,JSON.stringify(record));
 for(const [type,entry] of [['horizontal',{ext:'../evil'}],['../evil',{ext:'svg'}],['symbol',{ext:'svg.js'}]])
  assert.throws(()=>logoFilename(type,entry),/不正/);
});
