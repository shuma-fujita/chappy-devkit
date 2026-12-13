// Research-only mixing in relative linear RGB. No physical calibration implied.
import {skyDisplayRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@50da336b0d6eaa83c680c817e9144906cb5b878a/engine/graphics/renderer/AtmosphereModel.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
export const luminance=v=>.2126*v[0]+.7152*v[1]+.0722*v[2];
export const defaults=Object.freeze({colorMix:1,brightnessMix:.7,gain:8,dayStart:3,dayEnd:15,nightFloor:1});
const floor=[.002,.0035,.009];
export function fuse(row,p=defaults){
 const h=row.solarElevationDeg,c=row.current.linearRelativeRgb,s=row.sp2.linearExposedRgb;
 const day=1-smooth(p.dayStart,p.dayEnd,h),cy=luminance(c),sy=luminance(s);
 // Suppress undefined chromaticity where the reference has essentially no light.
 const confidence=smooth(1e-8,1e-5,sy),w=day*p.colorMix*confidence;
 const cn=c.map(v=>v/Math.max(cy,1e-12)),sn=sy>1e-12?s.map(v=>v/sy):cn;
 const targetY=Math.max(sy*p.gain,luminance(floor)*p.nightFloor);
 const y=cy+(targetY-cy)*day*p.brightnessMix;
 const linearRgb=cn.map((v,i)=>Math.max(0,(v+(sn[i]-v)*w)*y));
 return {linearRgb,displayRgb:skyDisplayRgb(linearRgb),relativeY:luminance(linearRgb),colorWeight:w,brightnessWeight:day*p.brightnessMix};
}
