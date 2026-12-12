// Experimental photographic adaptation proxy, not a calibrated retinal model.
export const luminance=rgb=>rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
export function meter(samples){
 const values=samples.map(luminance).filter(v=>Number.isFinite(v)&&v>=0).sort((a,b)=>a-b);
 if(!values.length)throw Error('No valid luminance samples');
 const trimmed=values.slice(0,Math.max(1,Math.ceil(values.length*.98)));
 return Math.exp(trimmed.reduce((sum,v)=>sum+Math.log(Math.max(1e-9,v)),0)/trimmed.length);
}
export const targetGain=L=>Math.max(.000001,Math.min(100000,.18/Math.max(1e-9,L)));
export function adapt(current,target,dt){
 if(!(current>0&&target>0&&dt>=0))throw Error('Invalid adaptation state');
 const tau=target<current?.5:5;
 return Math.exp(Math.log(target)+(Math.log(current)-Math.log(target))*Math.exp(-dt/tau));
}
export function display(rgb,gain,shoulder){
 const x=rgb.map(v=>Math.max(0,v*gain)),y=luminance(x);
 const k=shoulder?1/(1+y):1;
 return x.map(v=>{v=Math.min(1,v*k);return Math.round(255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055));});
}
// Approximate photopic luminance from truncated, clipped linear RGB.
// 683 lm/W is the photopic conversion factor; no rod spectral reconstruction.
export const approxCdM2=Y=>683*Math.max(0,Y);
export function humanState(Y){
 const cd=approxCdM2(Y);
 const t=Math.max(0,Math.min(1,(Math.log10(Math.max(cd,1e-9))-Math.log10(.005))/(Math.log10(5)-Math.log10(.005))));
 const cone=t*t*(3-2*t);
 // Research-only brightness anchor: retain a visible day/night distinction.
 const anchor=.18*(.025+.975*cone);
 const gain=Math.min(100000,anchor/Math.max(Y,1e-9));
 return {cd,cone,anchor,gain};
}
export function humanDisplay(rgb,state,shoulder){
 const Y=luminance(rgb);
 return display(rgb.map(v=>Y+(v-Y)*state.cone),state.gain,shoulder);
}
export function humanChecks(){
 const states=[0,1e-9,1e-6,1e-4,.01,1,100].map(humanState);
 return {finite:states.every(s=>Object.values(s).every(Number.isFinite)),coneMonotonic:states.every((s,i)=>!i||s.cone>=states[i-1].cone),anchorMonotonic:states.every((s,i)=>!i||s.anchor>=states[i-1].anchor),darkGray: new Set(humanDisplay([1e-6,2e-6,3e-6],humanState(1e-6),true)).size===1,brightColor:humanDisplay([1,2,3],humanState(1),true).join(',')===display([1,2,3],humanState(1).gain,true).join(','),zeroBlack:humanDisplay([0,0,0],humanState(0),true).every(x=>x===0)};
}
