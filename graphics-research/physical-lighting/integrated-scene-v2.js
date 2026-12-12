import {sampleSkyRadiance} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/PhysicalSky.js';
import {evaluateDiffuseIrradiance} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/DiffuseIrradiance.js';
import {meter,humanState,toneV3,luminance,adapt} from './observer-model-v3.js?v=1';
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0), norm=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)};
export const boxes=[{lo:[-9,0,12],hi:[-3,5,19],rho:[.75,.75,.75]},{lo:[1,0,9],hi:[5,3,14],rho:[.18,.18,.18]},{lo:[7,0,16],hi:[12,7,22],rho:[.55,.09,.06]},{lo:[-2,0,24],hi:[3,8,28],rho:[.08,.35,.12]}];
export function hitBox(o,d,b){let near=0,far=Infinity,n=null;for(let k=0;k<3;k++){if(Math.abs(d[k])<1e-10){if(o[k]<b.lo[k]||o[k]>b.hi[k])return null;continue}const a=(b.lo[k]-o[k])/d[k],c=(b.hi[k]-o[k])/d[k],l=Math.min(a,c),h=Math.max(a,c);if(l>near){near=l;n=[0,0,0];n[k]=a<c?-1:1}far=Math.min(far,h);if(far<near)return null}return n&&near>0?{t:near,n,rho:b.rho}:null;}
export function reflected(f,n,rho,pos=null){const E=evaluateDiffuseIrradiance(f.coefficients,n);for(const l of f.lights){let mu=Math.max(0,dot(n,l.dir));if(pos&&mu>0){const o=pos.map((v,i)=>v+n[i]*.001);if(boxes.some(b=>hitBox(o,l.dir,b)))mu=0;}l.rgb.forEach((v,i)=>E[i]+=v*mu)}return E.map((v,i)=>Math.max(0,v*rho[i]/Math.PI));}
// Synthetic point sources, not an astronomical catalogue. Fixed world directions;
// flux proxy distributed over a fixed angular footprint, never gated by time.
const stars=Array.from({length:80},(_,i)=>{const y=(i+.5)/80,phi=i*2.39996323,r=Math.sqrt(1-y*y);return {dir:[r*Math.cos(phi),y,r*Math.sin(phi)],rgb:[.0002,.0002,.0002].map(v=>v*(1+(i%7)/7))}});
export function scene(f,{yaw=0,pitch=0,width=160,height=100,includeDiscs=true,includeStars=true}={}){
 const a=yaw*Math.PI/180,b=pitch*Math.PI/180,forward=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)],right=[Math.cos(a),0,-Math.sin(a)],up=[-Math.sin(a)*Math.sin(b),Math.cos(b),-Math.cos(a)*Math.sin(b)],o=[0,2,0],tan=Math.tan(Math.PI/6);
 const pixels=new Float32Array(width*height*3),background=new Float32Array(pixels.length);let discPixels=0,starPixels=0;const layers=Object.fromEntries(['sun','moon','stars'].map(k=>[k,new Float32Array(pixels.length)]));
 const ground=[.2,.2,.2];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
 const sx=(2*(x+.5)/width-1)*tan*width/height,sy=(1-2*(y+.5)/height)*tan,d=norm(forward.map((v,i)=>v+right[i]*sx+up[i]*sy));let hit=d[1]<-1e-8?{t:-o[1]/d[1],n:[0,1,0],rho:ground}:null;
 for(const box of boxes){const h=hitBox(o,d,box);if(h&&(!hit||h.t<hit.t))hit=h;}
 let rgb=hit?reflected(f,hit.n,hit.rho,o.map((v,i)=>v+d[i]*hit.t)):sampleSkyRadiance(f.sky,d);
 const j=(y*width+x)*3;background.set(rgb,j);
 if(!hit){
 if(includeStars){for(const s of stars){if(dot(d,s.dir)>Math.cos(.006)){rgb=rgb.map((v,i)=>{layers.stars[j+i]+=s.rgb[i];return v+s.rgb[i]});starPixels++;}}}
 if(includeDiscs){for(const s of f.discs){if(s.dir[1]<=0)continue;const angle=Math.acos(Math.max(-1,Math.min(1,dot(d,s.dir)))),foot=tan/height,coverage=Math.max(0,Math.min(1,(s.radius+foot-angle)/(2*foot)));if(coverage>0){rgb=rgb.map((v,i)=>{const add=s.rgb[i]*coverage;layers[s.name][j+i]+=add;return v+add});discPixels++;}}}
 }
 pixels.set(rgb,j);
 }
 const samples=Array.from({length:pixels.length/3},(_,i)=>Array.from(pixels.subarray(i*3,i*3+3))),L=meter(samples),state=humanState(L),white=reflected(f,[0,1,0],[1,1,1]);return {pixels,background,layers,L,state,white,discPixels,starPixels,width,height};
}
export function temporal(current,target,dt){if(!current)return target;const tau=target.gain<current.gain?.5:5,k=1-Math.exp(-dt/tau);return {...target,gain:adapt(current.gain,target.gain,dt),cone:current.cone+(target.cone-current.cone)*k};}
export function pixelsFor(s,state,mode){const out=new Uint8ClampedArray(s.width*s.height*4);for(let i=0;i<s.pixels.length/3;i++){const rgb=Array.from(s.pixels.subarray(i*3,i*3+3));out.set([...toneV3(rgb,mode==='fixed'?{...state,gain:.003,cone:1}:state,s.white,{color:mode!=='fixed',tone:mode!=='fixed'}),255],i*4)}return out;}
export function report(s){
 const sources={};for(const [name,layer] of Object.entries(s.layers)){
 let pixels=0,visible=0,maxDelta=0,sumY=0,peakY=0;
 for(let i=0;i<layer.length;i+=3){const add=Array.from(layer.subarray(i,i+3));if(!add.some(v=>v>0))continue;pixels++;const y=luminance(add);sumY+=y;peakY=Math.max(peakY,y);
 const all=Array.from(s.pixels.subarray(i,i+3)),without=all.map((v,k)=>Math.max(0,v-add[k]));
 const a=toneV3(all,s.state,s.white),b=toneV3(without,s.state,s.white);
 const delta=Math.max(...a.map((v,k)=>Math.abs(v-b[k])));if(delta>=2)visible++;maxDelta=Math.max(maxDelta,delta);
 }sources[name]={pixels,visible,maxDelta,sumY,peakY};
 }
 return {L:s.L,state:s.state,white:s.white,sources,finite:s.pixels.every(Number.isFinite)&&Object.values(s.layers).every(a=>a.every(Number.isFinite))};
}
export function transitionReport(from,to){const times=[0,.1,.5,1,2,5,10,30,60];return {from,to,samples:times.map(t=>({t,...temporal(from,to,t)}))};}
export function checks(){
 const a=humanState(1),b=humanState(1e-6),t=transitionReport(a,b).samples;
 const near=(a,b)=>Math.abs(a-b)<1e-9*Math.max(1,Math.abs(b));
 const one=temporal(a,b,2),two=temporal(temporal(a,b,1),b,1);
 return {zeroDt:near(t[0].gain,a.gain)&&near(t[0].cone,a.cone),gainMonotonic:t.every((v,i)=>!i||v.gain>=t[i-1].gain),coneMonotonic:t.every((v,i)=>!i||v.cone<=t[i-1].cone),stepInvariant:near(one.gain,two.gain)&&near(one.cone,two.cone),convergence:Math.abs(Math.log(t.at(-1).gain/b.gain))<.001,finite:t.every(v=>Number.isFinite(v.gain)&&Number.isFinite(v.cone))};
}
