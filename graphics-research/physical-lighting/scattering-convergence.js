import {createCachedScattering} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/world/radiation/cached-scattering.js';
import {createColumnDensityTable} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/world/radiation/column-density-table.js';
import {createRadiativeMedium} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/world/radiation/radiative-transfer.js';
import {EARTH_CLEAR_ATMOSPHERE as medium} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/celestial/earth-atmosphere.js';
const R=6378137, wavelengthsM=[440e-9,550e-9,680e-9], stepsList=[32,64,128,256,512];
const direction=a=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180),0];
self.onmessage=({data:{height,elevation}})=>{
 try{
 const origin=[0,R+height,0], sourceDirection=direction(elevation), sources=[{direction:sourceDirection,irradiance:[1,1,1]}];
 const t=performance.now(), table=createColumnDensityTable({radiusM:R,medium}), lutMs=performance.now()-t;
 const reference=createRadiativeMedium({shape:{semiMajorAxis:R,flattening:0},medium});
 const rows=[];
 for(const view of [90,45,5,0]){
  const viewDirection=direction(view);
  const ref=wavelengthsM.map(w=>reference.singleScattering({origin,viewDirection,sourceDirection,wavelengthM:w,incidentIrradiance:1,steps:512,lightSteps:512}));
  for(const steps of stepsList){
   const evaluate=createCachedScattering({medium,table,wavelengthsM,steps});
   const start=performance.now(); let values;
   for(let i=0;i<20;i++) values=evaluate({origin,viewDirection,sources});
   const ms=(performance.now()-start)/20;
   rows.push({view,steps,values,ms,ref,error:values.map((v,i)=>Math.abs(ref[i])>1e-12?100*(v-ref[i])/ref[i]:null)});
  }
  self.postMessage({progress:view});
 }
 self.postMessage({rows,lutMs});
 }catch(e){self.postMessage({error:String(e)});}
};