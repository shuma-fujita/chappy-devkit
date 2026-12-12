import {createPhysicalEnvironment} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@d4d9201b2f6293a7ffb9771685830ce27245dfbd/komorebi3d/physical-environment.js';
import {celestialAt} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@d4d9201b2f6293a7ffb9771685830ce27245dfbd/komorebi3d/celestial.js';
import {linearLightRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/LightingBackend.js';
let env;const exposure=.003;
self.onmessage=({data:{minutes,moonGain,id}})=>{try{
 const start=performance.now();env??=createPhysicalEnvironment();
 const f=env.frameAt({minutes,latitude:35.78444,longitude:139.90061,heightM:25,moonGain}), sky=f.bakeSky(), indirect=f.bakeIndirect(sky), celestial=celestialAt(minutes,35.78444,139.90061);
 const trans=d=>env.transfer.table.sample(25,d[1]).map((x,i)=>x/env.transfer.vacuumRgb[i]);
 const lights=[f.lighting.directional,f.lighting.reflected].map(l=>({dir:l.direction,rgb:linearLightRgb(l).map((v,i)=>v/exposure*trans(l.direction)[i])}));
 const discs=[['sun',celestial.sun],['moon',celestial.moon]].map(([name,s])=>({name,dir:s.direction,radius:s.angularRadius,rgb:f.discRadiance[name].map((v,i)=>v/exposure*trans(s.direction)[i])}));
 const data=sky.table.copyData();
 self.postMessage({id,minutes,moonGain,solarElevationDeg:Math.asin(celestial.sun.direction[1])*180/Math.PI,sky:{width:sky.table.width,height:sky.table.height,basis:sky.table.basis,data,exposure:1},coefficients:indirect.coefficients,lights,discs,ms:performance.now()-start},[data.buffer]);
 }catch(e){self.postMessage({id,error:String(e)})}};