import {createColumnDensityTable} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/world/radiation/column-density-table.js';
import {SOLAR_EMITTER} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/celestial/solar-emission.js';
import {spectralLuminosityAt} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/celestial/thermal-emission.js';
import {WGS84} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/coordinates/earth-wgs84.js';
import {EARTH_CLEAR_ATMOSPHERE as oldAir} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/universe/celestial/earth-atmosphere.js';
import {EARTH_CLEAR_ATMOSPHERE as newAir} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@94f1cb772e7f382b4cb98ccc397029da43278cc2/engine/universe/celestial/earth-atmosphere.js';
import {createSpectralIntegrator,xyzToLinearRgb,clipNegativeRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/SpectralColor.js';
import {bakeSpectralTransmission} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/SpectralTransmission.js';
import {opticalCoefficientAt} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/world/radiation/medium-properties.js';
import {skyDisplayRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@341f350ca85f7cf095bdd1c725d99e82c58b5ec0/engine/graphics/renderer/AtmosphereModel.js';
const R=WGS84.semiMajorAxis,rad=Math.PI/180;
const spectrum=w=>spectralLuminosityAt(SOLAR_EMITTER,w)/(4*Math.PI**2*SOLAR_EMITTER.radiusM**2);
function model(air,minNm,maxNm){
 const integrator=createSpectralIntegrator({minNm,maxNm,bands:24});
 const table=createColumnDensityTable({radiusM:R,medium:air});
 const lut=bakeSpectralTransmission({table,integrator,incidentSpectrum:spectrum,extinctionCoefficients:w=>air.components.map(c=>opticalCoefficientAt(c.scattering,w)+opticalCoefficientAt(c.absorption,w))});
 const vacuum=clipNegativeRgb(xyzToLinearRgb(integrator.integrate(spectrum)));
 return {table,lut,vacuum,minNm,maxNm};
}
const models=[model(oldAir,440,680),model(newAir,360,830)];
const clamp=x=>Math.max(0,Math.min(1,x)),srgb=x=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055;
function sample(m,a,h,i){
 const mu=Math.sin(a*rad),blocked=m.table.sample(h,mu).blocked;
 const rgb=m.lut.sample(h,mu),ratio=rgb.map((v,k)=>v/m.vacuum[k]);
 const y=v=>.2126*v[0]+.7152*v[1]+.0722*v[2];
 const x=rgb.map(v=>v*.1),peak=Math.max(...x);
 const display=blocked?[0,0,0]:i===0?skyDisplayRgb(rgb.map(v=>v*.003)):x.map(v=>srgb(v/(1+.75*peak)));
 return {angleDeg:a,heightM:h,blocked,linearRadianceRgb:rgb,vacuumRgb:m.vacuum,channelRatio:ratio,relativeY:y(rgb)/y(m.vacuum),displayRgb:display.map(clamp)};
}
const $=id=>document.getElementById(id),angles=[-90,-60,-30,-18,-12,-6,-3,-2,-1,-.5,0,.25,.5,1,2,3,5,8,10,15,20,30,45,60,75,90];

// Compact candidate: same tangent-relative cosine and sqrt-height coordinates
// as the existing physical LUT, with denser samples near the horizon.
// Store nonnegative linear RGB normalized by vacuum peak; no display colors.
const source=models[0],top=source.table.topHeightM,normalization=Math.max(...source.vacuum);
const tangent=h=>-Math.sqrt(Math.max(0,1-(R/(R+h))**2));
const width=96,height=24;
const data=new Float32Array(width*height*3);
for(let j=0;j<height;j++){
 const h=top*(j/(height-1))**2,m=tangent(h);
 for(let i=0;i<width;i++){
  const mu=m+(1-m)*(i/(width-1))**2;
  data.set(source.lut.sample(h,mu).map(v=>v/normalization),(j*width+i)*3);
 }
}
function compact(h,mu){
 const m=tangent(h);if(mu<m-1e-12)return [0,0,0];
 const x=Math.sqrt(clamp((mu-m)/(1-m)))*(width-1),y=Math.sqrt(h/top)*(height-1);
 const i=Math.min(width-2,Math.floor(x)),j=Math.min(height-2,Math.floor(y)),u=x-i,v=y-j;
 const at=(a,b,k)=>data[(b*width+a)*3+k];
 return [0,1,2].map(k=>((1-v)*((1-u)*at(i,j,k)+u*at(i+1,j,k))+v*((1-u)*at(i,j+1,k)+u*at(i+1,j+1,k)))*normalization);
}
function displaySP2(rgb){return skyDisplayRgb(rgb.map(v=>v*.003)).map(clamp);}
const luminance=v=>.2126*v[0]+.7152*v[1]+.0722*v[2];
function validate(){
 let n=0,maxDisplay=0,maxY=0,sumY=0;
 for(let j=0;j<31;j++){
  const h=10000*(j/30)**2,m=tangent(h);
  for(let i=0;i<181;i++){
   const mu=m+(1-m)*(i/180)**2,a=source.lut.sample(h,mu),b=compact(h,mu);
   const err=Math.abs(luminance(a)-luminance(b))/luminance(source.vacuum);
   const x=displaySP2(a),y=displaySP2(b);
   maxDisplay=Math.max(maxDisplay,...x.map((v,k)=>Math.abs(v-y[k])*255));maxY=Math.max(maxY,err);sumY+=err;n++;
  }
 }
 return {samples:n,maxDisplayCodeError:maxDisplay,maxVacuumRelativeYError:maxY,meanVacuumRelativeYError:sumY/n,bytes:data.byteLength};
}
const validation=validate();
function renderCompact(a,h){
 const mu=Math.sin(a*rad),rgb=compact(h,mu),blocked=mu<tangent(h)-1e-12,display=displaySP2(rgb);
 const gain=Number($('halo').value),light=clamp(luminance(rgb)/luminance(source.vacuum));
 $('haloValue').textContent=gain.toFixed(2);
 const canvas=$('preview'),ctx=canvas.getContext('2d'),w=canvas.width,H=canvas.height;
 const image=ctx.createImageData(w,H),bg=[.35,.51,.65],halo=4.2;
 const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
 // Existing SP1 radial profile; modulation by transmitted relative luminance.
 // This is a preview over a fixed background, not the product sky renderer.
 for(let y=0;y<H;y++)for(let x=0;x<w;x++){
  const r=Math.hypot(x-w/2,y-H/2)/(Math.min(w,H)*.48);
  const core=blocked?0:1-smooth(.86/halo,1.02/halo,r);
  const inner=1-smooth(.65/halo,2/halo,r),outer=1-smooth(0,1,r);
  const glow=blocked?0:Math.min(.95,Math.min(.72,.48*inner+.38*outer)*gain*Math.sqrt(light));
  const k=(y*w+x)*4;
  for(let c=0;c<3;c++){const warm=bg[c]+(display[c]-bg[c])*glow;image.data[k+c]=255*clamp(warm+(display[c]-warm)*core);}
  image.data[k+3]=255;
 }
 ctx.putImageData(image,0,0);
 $('metrics').textContent=validation.samples+' 条件 / '+validation.bytes.toLocaleString()+' bytes / 最大表示誤差 '+validation.maxDisplayCodeError.toFixed(2)+' 階調 / 最大相対Y誤差 '+(100*validation.maxVacuumRelativeYError).toFixed(3)+'%（真空基準）';
 return {rgb,display,blocked,relativeY:light,haloGain:gain};
}

let output;
function render(){
 const h=Number($('height').value),a=Number($('angle').value);
 $('heightValue').textContent=h.toLocaleString()+' m';$('angleValue').textContent=a.toFixed(2)+'°';
 $('horizon').textContent='幾何学的地平線 '+(-Math.acos(R/(R+h))/rad).toFixed(3)+'°';
 const rows=angles.map(angle=>({angle,models:models.map((m,i)=>sample(m,angle,h,i))}));
 const selected=models.map((m,i)=>sample(m,a,h,i));
 output={schema:1,inputs:{heightM:h,solarElevationDeg:a},modelDefinitions:[{name:'SP2',rangeNm:[440,680],bands:24,display:'skyDisplayRgb, storage exposure .003'},{name:'分光研究最終版',rangeNm:[360,830],bands:24,display:'gain .1, shoulder .75, sRGB'}],selected,rows};
 const color=v=>'rgb('+v.map(x=>Math.round(x*255)).join(',')+')';
 $('selected').replaceChildren(...selected.map((s,i)=>{const d=document.createElement('div');d.className='sample';const dot=document.createElement('div');dot.className='disc';dot.style.background=s.blocked?'transparent':color(s.displayRgb);const label=document.createElement('div');label.textContent=(i?'最終版':'SP2')+' / '+(s.blocked?'地球に遮蔽':'相対Y '+s.relativeY.toExponential(3));d.append(dot,label);return d;}));
 $('rows').replaceChildren(...rows.map(row=>{const tr=document.createElement('tr');const cell=x=>{const t=document.createElement('td');t.textContent=x;return t;};tr.append(cell(row.angle+'°'));for(const s of row.models){const td=cell(s.blocked?'遮蔽':s.relativeY.toExponential(3));if(!s.blocked){const dot=document.createElement('span');dot.className='swatch';dot.style.background=color(s.displayRgb);td.prepend(dot);}tr.append(td);}return tr;}));
 output.compact={source:'SP2',selected:renderCompact(a,h),validation};
 $('json').value=JSON.stringify(output,null,2);$('status').textContent='計算済み / 時計・緯度・経度に非依存';
}
for(const id of ['height','angle','halo'])$(id).addEventListener('input',render);
$('save').onclick=()=>{const blob=new Blob([JSON.stringify(output,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='solar-altitude-research.json';a.click();URL.revokeObjectURL(url);};
$('saveLut').onclick=()=>{const obj={schema:1,width,height,radiusM:R,topHeightM:top,normalization,coordinates:'sqrt tangent-relative cosine, sqrt height',layout:'row-major RGB float32 normalized by vacuum peak',vacuumRgb:source.vacuum,source:{rangeNm:[440,680],bands:24,display:'skyDisplayRgb, exposure .003',atmosphereEngine:'973b8d8351a3ff8e5c430fcbdc148461e1118e31',transferEngine:'973b8d8351a3ff8e5c430fcbdc148461e1118e31'},validation,data:Array.from(data)};const url=URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='solar-transfer-sp2-compact.json';a.click();URL.revokeObjectURL(url);};
render();
