import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedLogoExtension,rasterMimeType,allowedLogoChangePath} from '../shared/upload-formats.js';

const jpeg=Uint8Array.of(0xff,0xd8,0xff,0xe0,0,0x10,0x4a,0x46,0x49,0x46,0,1,0xff,0xd9);
const png=Uint8Array.of(137,80,78,71,13,10,26,10,0);
const webp=Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80]);
test('JPG/JPEG case-insensitive extension and JPEG signature',()=>{
 for(const name of ['shichirin-logo.jpg','shichirin-logo.JPEG','logo.JpG']){
  const ext=checkedLogoExtension(name);
  assert.equal(rasterMimeType(ext,jpeg),'image/jpeg');
  assert.equal(allowedLogoChangePath('logo-registry/logos/example.co.jp/horizontal.'+ext),true);
 }
 assert.throws(()=>rasterMimeType('jpg',png),/拡張子/);
 assert.throws(()=>rasterMimeType('jpeg',Uint8Array.of(0xff,0xd8)),/拡張子/);
 assert.throws(()=>rasterMimeType('webp',jpeg),/拡張子/);
});
test('existing formats and safe Git tree paths remain intact',()=>{
 assert.equal(rasterMimeType('png',png),'image/png');
 assert.equal(rasterMimeType('webp',webp),'image/webp');
 for(const ext of ['svg','png','webp','jpg','jpeg']){
  assert.equal(checkedLogoExtension('logo.'+ext),ext);
  assert.ok(allowedLogoChangePath('logo-registry/logos/example.co.jp/symbol.'+ext));
 }
 assert.ok(allowedLogoChangePath('logo-registry/logos/example.co.jp/metadata.json'));
 assert.ok(allowedLogoChangePath('logo-registry/index.json'));
 for(const bad of ['gif','bmp','html','exe'])assert.throws(()=>checkedLogoExtension('test.'+bad),/のみ対応/);
 for(const bad of ['logo-registry/logos/../horizontal.jpg','logo-registry/logos/example.co.jp/other.jpg',
  'logo-registry/logos/example.co.jp/symbol.jpg/../evil.jpg',
  'logo-registry/logos/example.co.jp/horizontal.svg.exe'])
  assert.equal(allowedLogoChangePath(bad),false);
});
