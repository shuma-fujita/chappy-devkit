import {skyRadiance,skyDisplayRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@50da336b0d6eaa83c680c817e9144906cb5b878a/engine/graphics/renderer/AtmosphereModel.js';
import {skyDisplayRgb as oldDisplay} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@341f350ca85f7cf095bdd1c725d99e82c58b5ec0/engine/graphics/renderer/AtmosphereModel.js';
import {fuse} from './sky-fusion-model.js?v=1';
export const rad=Math.PI/180;
export const direction=(e,a)=>[Math.cos(e*rad)*Math.sin(a*rad),Math.sin(e*rad),-Math.cos(e*rad)*Math.cos(a*rad)];
export function referenceSample(at,d){
 const u=((Math.atan2(d[2],d[0])/(2*Math.PI)+1)%1)*64,v=(Math.max(-1,Math.min(1,d[1]))+1)*.5*31,i=Math.floor(u),j=Math.min(30,Math.floor(v)),a=u-i,b=v-j;
 const p=at(i,j),q=at(i+1,j),r=at(i,j+1),s=at(i+1,j+1);
 const rgb=[0,1,2].map(k=>Math.max(0,((1-b)*((1-a)*p[k]+a*q[k])+b*((1-a)*r[k]+a*s[k]))*.003));
 return {linearExposedRgb:rgb,displayRgb:oldDisplay(rgb)};
}
export function sampleRow(at,solar,view,azimuth,height){
 const d=direction(view,azimuth),current=skyRadiance(d,direction(solar,0));
 return {solarElevationDeg:solar,viewElevationDeg:view,relativeAzimuthDeg:azimuth,heightM:height,sp2:referenceSample(at,d),current:{linearRelativeRgb:current,displayRgb:skyDisplayRgb(current)}};
}
export function frameSampler(frame,params){
 const at=(i,j)=>frame.pixels.subarray((j*64+(i+64)%64)*3,(j*64+(i+64)%64)*3+3);
 return (view,azimuth,mode)=>{const row=sampleRow(at,frame.solar,view,azimuth,frame.height);return mode==='fusion'?fuse(row,params).displayRgb:row[mode].displayRgb;};
}
