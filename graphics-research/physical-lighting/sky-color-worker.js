import {createColumnDensityTable} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/world/radiation/column-density-table.js';
import {createCachedScattering} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/world/radiation/cached-scattering.js';
import {SOLAR_EMITTER} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/celestial/solar-emission.js';
import {spectralLuminosityAt} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/celestial/thermal-emission.js';
import {WGS84} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/coordinates/earth-wgs84.js';
import {EARTH_CLEAR_ATMOSPHERE as medium} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/celestial/earth-atmosphere.js';
import {createSpectralIntegrator,xyzToLinearRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/SpectralColor.js';
import {skyDisplayRgb as oldDisplay} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@341f350ca85f7cf095bdd1c725d99e82c58b5ec0/engine/graphics/renderer/AtmosphereModel.js';
import {skyRadiance,skyDisplayRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@50da336b0d6eaa83c680c817e9144906cb5b878a/engine/graphics/renderer/AtmosphereModel.js';
const rad=Math.PI/180,R=WGS84.semiMajorAxis,clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
const integrator=createSpectralIntegrator({minNm:440,maxNm:680,bands:24}),waves=integrator.samples.map(s=>s.wavelengthM);
const irradiance=waves.map(w=>spectralLuminosityAt(SOLAR_EMITTER,w)/(4*Math.PI*149597870700**2));
const direction=(e,a)=>[Math.cos(e*rad)*Math.sin(a*rad),Math.sin(e*rad),-Math.cos(e*rad)*Math.cos(a*rad)];
let evaluate;
function reference(solar,height,azimuth){
 const sun=direction(solar,0),sources=[{direction:sun,irradiance}],origin=[0,R+height,0],cache=new Map();
 function at(i,j){i=(i+64)%64;const k=j*64+i;if(!cache.has(k)){
  const y=-1+2*j/31,r=Math.sqrt(Math.max(0,1-y*y)),phi=2*Math.PI*i/64;
  const values=evaluate({origin,viewDirection:[r*Math.cos(phi),y,r*Math.sin(phi)],sources});
  cache.set(k,Float32Array.from(xyzToLinearRgb(integrator.integrate(w=>values[waves.indexOf(w)]))));
 }return cache.get(k);}
 return view=>{
  const d=direction(view,azimuth),u=((Math.atan2(d[2],d[0])/(2*Math.PI)+1)%1)*64,v=(d[1]+1)*.5*31,i=Math.floor(u),j=Math.min(30,Math.floor(v)),a=u-i,b=v-j;
  const p=at(i,j),q=at(i+1,j),r=at(i,j+1),s=at(i+1,j+1);
  const rgb=[0,1,2].map(k=>Math.max(0,((1-b)*((1-a)*p[k]+a*q[k])+b*((1-a)*r[k]+a*s[k]))*.003));
  return {linearExposedRgb:rgb,displayRgb:oldDisplay(rgb)};
 };
}
self.onmessage=({data:{height,azimuth}})=>{
 try{
  if(!Number.isFinite(height)||height<0||height>100000||!Number.isFinite(azimuth)||azimuth<0||azimuth>180)throw Error('入力範囲外');
  const start=performance.now();
  evaluate??=createCachedScattering({medium,table:createColumnDensityTable({radiusM:R,medium}),wavelengthsM:waves,steps:32});
  const rows=[],solarAngles=Array.from({length:181},(_,i)=>i-90),views=Array.from({length:31},(_,i)=>3*i);
  for(const solar of solarAngles){
   const sample=reference(solar,height,azimuth);
   for(const view of views){const current=skyRadiance(direction(view,azimuth),direction(solar,0)),sp2=sample(view);
    rows.push({solarElevationDeg:solar,viewElevationDeg:view,relativeAzimuthDeg:azimuth,heightM:height,sp2,current:{linearRelativeRgb:current,displayRgb:skyDisplayRgb(current)}});
   }
   self.postMessage({progress:solar+91,total:181});
  }
  self.postMessage({rows,solarAngles,views,elapsedMs:performance.now()-start,metadata:{heightM:height,relativeAzimuthDeg:azimuth,solarDistanceM:149597870700,sp2PhysicsSha:'973b8d8351a3ff8e5c430fcbdc148461e1118e31',sp2DisplaySha:'341f350ca85f7cf095bdd1c725d99e82c58b5ec0',currentSha:'50da336b0d6eaa83c680c817e9144906cb5b878a',bands:24,minNm:440,maxNm:680,steps:32,skyGrid:[64,32],exposure:.003,moon:false,stars:false,disc:false,halo:false,solarAzimuth:'-Z fixed',note:'Solar-only SP2-derived reference; fixed distance and grid orientation; not exact full game frame.'}});
 }catch(e){self.postMessage({error:String(e)});}
};
