import {createPhysicalEnvironment} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@d4d9201b2f6293a7ffb9771685830ce27245dfbd/komorebi3d/physical-environment.js';
import {prepareSkyRadiance,sampleSkyRadiance} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/PhysicalSky.js';
import {evaluateDiffuseIrradiance} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/DiffuseIrradiance.js';
import {linearLightRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/LightingBackend.js';
import {meter,targetGain,adapt,display,humanState,humanChecks,v3Checks,adaptationWhite} from './observer-model-v3.js?v=1';
const exposure=.003, W=160,H=100, materials=[[.9,.9,.9],[.18,.18,.18],[.03,.03,.03],[.65,.05,.04],[.04,.55,.08],[.04,.08,.65]];
self.onmessage=({data:{moonGain}})=>{try{
 const env=createPhysicalEnvironment(), frames=[];
 for(const minutes of [0,360,480,720,960,1080,1320]){
 const f=env.frameAt({minutes,latitude:35.78444,longitude:139.90061,heightM:25,moonGain}), baked=f.bakeSky(), sky=prepareSkyRadiance({...baked,exposure:1}), indirect=f.bakeIndirect(baked);
 const lights=[f.lighting.directional,f.lighting.reflected].map(l=>({dir:l.direction,rgb:linearLightRgb(l).map((v,i)=>v/exposure*env.transfer.table.sample(25,l.direction[1])[i]/env.transfer.vacuumRgb[i])}));
 function reflected(n,rho){const e=evaluateDiffuseIrradiance(indirect.coefficients,n);for(const l of lights){const mu=Math.max(0,n.reduce((s,v,i)=>s+v*l.dir[i],0));l.rgb.forEach((v,i)=>e[i]+=v*mu);}return e.map((v,i)=>v*rho[i]/Math.PI);}
 const samples=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 if(y<60){const v=(59-y+.5)/60,phi=(x/W-.5)*Math.PI,el=v*Math.PI/2; samples.push(sampleSkyRadiance(sky,[Math.cos(el)*Math.sin(phi),Math.sin(el),Math.cos(el)*Math.cos(phi)]));}
 else {const n=y<80?[0,1,0]:[0,0,1];samples.push(reflected(n,materials[Math.min(5,Math.floor(x/W*6))]));}
 }
 const L=meter(samples),gain=targetGain(L);
 const pixels=Float32Array.from(samples.flat());
 const probes={zenith:sampleSkyRadiance(sky,[0,1,0]),grayUp:reflected([0,1,0],materials[1]),whiteUp:reflected([0,1,0],materials[0]),graySide:reflected([0,0,1],materials[1])};
 frames.push({minutes,L,gain,human:humanState(L),white:reflected([0,1,0],[1,1,1]),pixels,probes});self.postMessage({progress:minutes});
 }
 const day=frames.find(f=>f.minutes===720),night=frames[0];
 const transitions=[['day-to-night',day.gain,night.gain],['night-to-day',night.gain,day.gain]].map(([name,a,b])=>({name,initial:a,target:b,samples:[0,.1,.5,1,2,5,10,30].map(t=>({t,gain:adapt(a,b,t)}))}));
 const checks={uniformMeter:Math.abs(meter([[2,2,2],[2,2,2]])-2)<1e-10,scaleInvariant:Math.abs(meter([[1,2,3],[2,3,4]])*10-meter([[10,20,30],[20,30,40]]))<1e-9,outlier:Math.abs(meter([...Array.from({length:99},()=>[1,1,1]),[1e8,1e8,1e8]])-1)<1e-9,zeroDt:Math.abs(adapt(2,8,0)-2)<1e-10,finite:frames.every(f=>Number.isFinite(f.gain)&&f.pixels.every(Number.isFinite)),monotonic:transitions.every(s=>s.samples.every((p,i)=>!i||(s.target>=s.initial?p.gain>=s.samples[i-1].gain:p.gain<=s.samples[i-1].gain)))};
 self.postMessage({engineSha:'973b8d8351a3ff8e5c430fcbdc148461e1118e31',worldSha:'d4d9201b2f6293a7ffb9771685830ce27245dfbd',moonGain,version:3,v3Checks:v3Checks(),humanChecks:humanChecks(),width:W,height:H,frames,transitions,checks},frames.map(f=>f.pixels.buffer));
 }catch(e){self.postMessage({error:String(e)});}};