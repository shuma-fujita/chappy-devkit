// Research-only GPU uniform overrides; no extra render pass.
const defaults=Object.freeze({minNm:360,maxNm:830,bands:24,gain:.047,shoulder:1});
let config={...defaults},last=null,revision=0,spectrumRevision=0,shaderPatched=0,appliedSpectrumRevision=-1;
const names=new WeakMap(),programs=new WeakMap();
for(const C of [globalThis.WebGLRenderingContext,globalThis.WebGL2RenderingContext].filter(Boolean)){
 const p=C.prototype;if(!Object.hasOwn(p,'getUniformLocation'))continue;
 const get=p.getUniformLocation,one=p.uniform1f,source=p.shaderSource,use=p.useProgram;
 p.getUniformLocation=function(program,name){const loc=get.call(this,program,name);if(loc)names.set(loc,name);return loc;};
 p.uniform1f=function(loc,v){if(names.get(loc)==='uHumanSkyScale')v*=config.gain/.047;return one.call(this,loc,v);};
 p.shaderSource=function(shader,s){
  if(s.includes('highp vec3 humanSkyDisplay(')){
   const changed=s.replace(/x\s*\/\s*\(1\.\s*\+\s*peak\)/g,'x/(1.+uResearchShoulder*peak)');
   if(changed!==s){s=changed.replace('highp vec3 humanSkyDisplay(','uniform highp float uResearchShoulder;\n highp vec3 humanSkyDisplay(');shaderPatched++;}
  }return source.call(this,shader,s);
 };
 p.useProgram=function(program){const result=use.call(this,program);if(program){if(!programs.has(program))programs.set(program,get.call(this,program,'uResearchShoulder'));const loc=programs.get(program);if(loc)one.call(this,loc,config.shoulder);}return result;};
}
function effective(){return {minNm:Math.max(360,config.minNm),maxNm:Math.min(830,config.maxNm),bands:config.bands}}
export function makeResearchWorker(){
 const worker=new Worker(new URL('./physical-sky-worker.js',import.meta.url),{type:'module'});
 const post=worker.postMessage.bind(worker);let sentRevision=-1;const revisions=new Map();
 worker.postMessage=(data,...rest)=>{const rev=data.request.spectrumRevision??spectrumRevision;revisions.set(data.id,rev);if(sentRevision!==rev){sentRevision=rev;data={...data,spectrum:effective(),needTransfer:true};}post(data,...rest);};
 worker.addEventListener('message',({data})=>{const rev=revisions.get(data.id);revisions.delete(data.id);if(rev===spectrumRevision){if(data.diagnostics){last=data.diagnostics;appliedSpectrumRevision=rev;}if(data.error)last={error:data.error};}});
 return worker;
}
export function installResearch(env,game){
 window.komorebiLightingResearch={
  getSpectrumRevision:()=>spectrumRevision,
  get:()=>({config:{...config},effective:effective(),diagnostics:last,revision,spectrumRevision,appliedSpectrumRevision,shaderPatched}),
  set(next){
   const n={...config,...next};
   if(!Object.values(n).every(Number.isFinite)||n.minNm<280||n.minNm>440||n.maxNm<680||n.maxNm>1000||!Number.isInteger(n.bands)||n.bands<8||n.bands>120||n.gain<.001||n.gain>1||n.shoulder<0||n.shoulder>3)throw RangeError('Invalid research settings');
   const before=JSON.stringify(effective());config=n;revision++;
   if(before!==JSON.stringify(effective())){last=null;spectrumRevision++;}
   return this.get();
  },
  time(minutes){env.setMinutes(minutes);},
  reset(){return this.set(defaults);}
 };
}
