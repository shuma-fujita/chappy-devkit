import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Contract tests for the shared reverse algorithm, using synthetic pixels.
// These are representative color properties, not screenshots of real Commons assets.
// Keep devkit independent: it reads its own browser preview, not Komorebi.
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('function reverseCommonsColors(image){');
const end=html.indexOf('const REVERSE_QIDS=',start);
assert.ok(start>=0&&end>start,'Reverse implementation is present');
const source=html.slice(start,end);
function reverse(width,height,rgba){
 let output;
 const ctx={
  drawImage(){},
  getImageData(){return {data:new Uint8ClampedArray(rgba)};},
  putImageData(p){output=p.data;}
 };
 const document={createElement(){return {width:0,height:0,getContext(){return ctx;}};}};
 const fn=runInNewContext(source+'; reverseCommonsColors',{document,Map,Math,Uint8ClampedArray});
 const result=fn({naturalWidth:width,naturalHeight:height});
 return {background:result?.background,pixels:output};
}
function image(width,height,paint){
 const rgba=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)rgba.push(...paint(x,y));
 return rgba;
}
function rgb(pixels,width,x,y){return Array.from(pixels.slice((y*width+x)*4,(y*width+x)*4+3));}
test('Acom-style single-color lettering: white field becomes brand color, lettering becomes white',()=>{
 const w=20,h=12,blue=[0,60,140,255];
 const src=image(w,h,(x,y)=>x>=3&&x<=16&&y>=3&&y<=8?blue:[255,255,255,0]);
 const {background,pixels}=reverse(w,h,src);
 assert.equal(background,0x003c8c);
 assert.deepEqual(rgb(pixels,w,0,0),blue.slice(0,3));
 assert.deepEqual(rgb(pixels,w,8,5),[255,255,255]);
});
test('Subway-style two-color lettering: dominant green swaps to white and yellow accent remains',()=>{
 const w=24,h=12,green=[0,136,56,255],yellow=[255,195,0,255];
 const src=image(w,h,(x,y)=>{
  if(y<3||y>8)return [255,255,255,0];
  if(x>=3&&x<=8)return yellow;
  if(x>=9&&x<=21)return green;
  return [255,255,255,0];
 });
 const {background,pixels}=reverse(w,h,src);
 assert.equal(background,0x008838);
 assert.deepEqual(rgb(pixels,w,14,5),[255,255,255]);
 assert.deepEqual(rgb(pixels,w,5,5),yellow.slice(0,3));
 assert.deepEqual(rgb(pixels,w,0,0),green.slice(0,3));
});
