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