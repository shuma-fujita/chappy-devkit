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
 $('json').value=JSON.stringify(output,null,2);$('status').textContent='計算済み / 時計・緯度・経度に非依存';
}
for(const id of ['height','angle'])$(id).addEventListener('input',render);
$('save').onclick=()=>{const blob=new Blob([JSON.stringify(output,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='solar-altitude-research.json';a.click();URL.revokeObjectURL(url);};
render();
