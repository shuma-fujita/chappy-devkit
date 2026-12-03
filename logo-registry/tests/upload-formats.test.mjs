import test from 'node:test';
import assert from 'node:assert/strict';
import {checkedLogoExtension,rasterMimeType,allowedLogoChangePath,isSafeEmbeddedRasterDataUrl,isSafeSvgStyle,validRegistryDomain,compactLogoIndexRecord} from '../shared/upload-formats.js';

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
 for(const ext of ['svg','png','webp','jpg','jpeg','avif']){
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

test('self-contained PNG/JPEG/WebP/AVIF SVG images are allowed; external and executable references remain blocked',()=>{
 const embeddedPng='data:image/png;base64,'+Buffer.from(png).toString('base64');
 const embeddedJpeg='data:image/jpeg;base64,'+Buffer.from(jpeg).toString('base64');
 const embeddedWebp='data:image/webp;base64,'+Buffer.from(webp).toString('base64');
 for(const value of [embeddedPng,embeddedJpeg,embeddedWebp])assert.equal(isSafeEmbeddedRasterDataUrl(value),true);
 for(const value of [
  'https://example.com/logo.png','javascript:alert(1)','data:text/html;base64,PHNjcmlwdD4=',
  'data:image/svg+xml;base64,PHN2Zy8+',
  'data:image/png;base64,'+Buffer.from(jpeg).toString('base64'),
  'data:image/jpeg;base64,'+Buffer.from(png).toString('base64'),
  'data:image/png;base64,broken$$$','data:image/png;base64,',
  'data:image/png;base64,'+'A'.repeat(6800001),
  null,undefined
 ])assert.equal(isSafeEmbeddedRasterDataUrl(value),false,String(value).slice(0,60));
});

const brandBytes=s=>[...s].map(c=>c.charCodeAt(0));
function ftyp(major,compatibles=['mif1']){
 const size=16+4*compatibles.length;
 return Uint8Array.from([0,0,0,size,...brandBytes('ftyp'),
  ...brandBytes(major),0,0,0,0,...compatibles.flatMap(brandBytes)]);
}
test('AVIF ftyp major and compatible brands are recognized, not arbitrary files',()=>{
 const avif=ftyp('avif',['mif1','miaf','MA1B']);
 assert.equal(checkedLogoExtension('logo.BQ_0FUIN.avif'),'avif');
 assert.equal(checkedLogoExtension('LOGO.AVIF'),'avif');
 assert.equal(rasterMimeType('avif',avif),'image/avif');
 assert.equal(rasterMimeType('avif',ftyp('mif1',['avif','miaf'])),'image/avif');
 for(const path of ['horizontal.avif','symbol.avif']){
  assert.equal(allowedLogoChangePath('logo-registry/logos/example.co.jp/'+path),true);
 }
 for(const malformed of [png,jpeg,webp,ftyp('mif1',['miaf']),ftyp('avis',['miaf']),
  Uint8Array.of(0,0,0,8,...brandBytes('ftyp')),
  Uint8Array.of(0,0,0,40,...brandBytes('ftyp'),...brandBytes('avif'),0,0,0,0)]){
  assert.throws(()=>rasterMimeType('avif',malformed),/拡張子/);
 }
});
test('AVIF safely embedded in an SVG must still match AVIF bytes',()=>{
 const avif=ftyp('avif',['mif1']);
 assert.equal(isSafeEmbeddedRasterDataUrl('data:image/avif;base64,'+Buffer.from(avif).toString('base64')),true);
 assert.equal(isSafeEmbeddedRasterDataUrl('data:image/avif;base64,'+Buffer.from(png).toString('base64')),false);
});

test('normal SVG logo class groups, hexadecimal colors and stroke widths are accepted',()=>{
 assert.equal(isSafeSvgStyle(`
   .cls-1 { fill: #d20a1b; }
   .cls-1, .cls-2 { stroke-width: 0px; }
   .cls-2 { fill: #fff; }
 `),true);
 assert.equal(isSafeSvgStyle('.logo{fill:#fff;stroke:#000;stroke-width:1.5px;}'),true);
 assert.equal(isSafeSvgStyle('.logo{fill:#fff}'),true);
});
test('unsafe or unsupported CSS remains forbidden',()=>{
 for(const css of [
  '', '@import url(https://evil.example/x.css); .a{fill:#fff}',
  '.a{fill:url(https://evil.example/x.svg)}',
  '.a{fill:url(#internal)}',
  '.a{stroke-width:expression(alert(1))}',
  '.a{stroke-width:1em}', '.a{opacity:0.5}',
  '.a,#bad{fill:#fff}', 'svg path{fill:#fff}',
  '.a{fill:#fff}.b{background-image:url(https://evil.example/a)}',
  '.a{fill:#fff;stroke:#000;onclick:evil}',
  '.a{fill:#fff;}@import "evil.css"',
  '.a{fill:#fff;}}', '.a{fill:#fff;{stroke:#000}', '.a{fill:var(--test)}',
  '.a{fill:#fff!important}', '.a{fill:#fff;;}', '.a{fill:#fff',
 ]){
  assert.equal(isSafeSvgStyle(css),false,css);
 }
});

test('the public search index exposes only identity and search keys',()=>{
 const full={id:'brand-123',brand:'鳥貴族',domain:'torikizoku.co.jp',
  folder:'torikizoku.co.jp',qid:'Q123',rights:'private detail',updatedAt:'2026-12-01',
  logos:[{type:'horizontal',file:'horizontal.svg',source:'https://example.test',width:180,height:90}]};
 assert.deepEqual(Object.keys(compactLogoIndexRecord(full)),['id','brand','domain']);
 assert.deepEqual(compactLogoIndexRecord({...full,brand:''}),{id:'brand-123',brand:'',domain:'torikizoku.co.jp'});
 for(const domain of ['',null,'https://foo.example','EXAMPLE.COM','../escape','foo.example/path','foo.example:443','foo..example','-bad.example','foo.com.']){
  assert.equal(validRegistryDomain(domain),false,String(domain));
 }
 for(const domain of ['torikizoku.co.jp','sub.example.com','xn--eckwd4c7c.example'])
  assert.equal(validRegistryDomain(domain),true,domain);
 assert.throws(()=>compactLogoIndexRecord({...full,domain:''}),/不正/);
});
