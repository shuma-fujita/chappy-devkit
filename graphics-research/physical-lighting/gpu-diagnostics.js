import {createPhysicalEnvironment} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@d4d9201b2f6293a7ffb9771685830ce27245dfbd/komorebi3d/physical-environment.js';
import {prepareSkyRadiance,sampleSkyRadiance,PHYSICAL_SKY_GLSL,rawSkyTexture,bindPhysicalSky,physicalSkyKeys} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/PhysicalSky.js';
import {prepareLightTransfer,createRawTransfer,bindSkyTransfer,transferKeys,RAY_TRANSFER_GLSL} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/LightTransfer.js';
import {ATMOSPHERE_MODEL_GLSL,skyDisplayRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/AtmosphereModel.js';
export function runProbe(){
 const env=createPhysicalEnvironment(),frame=env.frameAt({minutes:720,latitude:35.78444,longitude:139.90061,heightM:25,moonGain:200000}),sky=prepareSkyRadiance(frame.bakeSky()),transfer=prepareLightTransfer(env.transfer);
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
 const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false});
 if(!gl)throw Error('WebGL unavailable');
 const objects=[];const keep=(type,o)=>{if(!o)throw Error(type+' allocation failed');objects.push([type,o]);return o};
 try{
 const compile=(type,src)=>{const s=keep('Shader',gl.createShader(type));gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
 const p=keep('Program',gl.createProgram());
 gl.attachShader(p,compile(gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
 gl.attachShader(p,compile(gl.FRAGMENT_SHADER,`precision highp float;
 ${PHYSICAL_SKY_GLSL}
 ${RAY_TRANSFER_GLSL}
 ${ATMOSPHERE_MODEL_GLSL}
 uniform vec3 d;uniform float h,mu,mode,channel,scale;
 void main(){
 vec3 v;
 if(mode<0.5)v=physicalSkyRadiance(d);
 else if(mode<1.5)v=rayLightTransfer(vec3(0.,1.+h/uLightTransferRadius,0.),h/uLightTransferRadius*(2.+h/uLightTransferRadius),vec3(sqrt(max(0.,1.-mu*mu)),mu,0.));
 else v=skyDisplayRgb(physicalSkyRadiance(d));
 float x=(channel<0.5?v.r:channel<1.5?v.g:v.b)/scale;
 float q=floor(clamp(x,0.,1.)*65535.+0.5);
 gl_FragColor=vec4(floor(q/256.)/255.,mod(q,256.)/255.,x>1.||x<0.?1.:0.,1.);
 }`));
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);
 const b=keep('Buffer',gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
 const u=Object.fromEntries([...physicalSkyKeys,...transferKeys,'d','h','mu','mode','channel','scale'].map(k=>[k,gl.getUniformLocation(p,k)]));
 const state={physicalSky:sky,physicalSkyTexture:keep('Texture',rawSkyTexture(gl,sky)),lightTransfer:transfer,transferTexture:keep('Texture',createRawTransfer(gl,transfer))};
 bindPhysicalSky(gl,u,state);bindSkyTransfer(gl,u,state);
 gl.viewport(0,0,1,1);gl.disable(gl.DITHER);gl.disable(gl.BLEND);
 const rows=[];
 function measure(name,mode,d,h,mu,cpu){
 const scale=Math.max(0.000001,...cpu.map(v=>Math.abs(v)))*2;
 gl.uniform3fv(u.d,d);gl.uniform1f(u.h,h);gl.uniform1f(u.mu,mu);gl.uniform1f(u.mode,mode);gl.uniform1f(u.scale,scale);
 const gpu=[],overflow=[];
 for(let k=0;k<3;k++){gl.uniform1f(u.channel,k);gl.drawArrays(gl.TRIANGLES,0,3);const px=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);gpu.push((px[0]*256+px[1])*scale/65535);overflow.push(px[2]!==0);}
 const error=gl.getError();if(error!==gl.NO_ERROR)throw Error('GL error '+error);
 const absError=gpu.map((v,i)=>Math.abs(v-cpu[i]));
 rows.push({name,cpu,gpu,absError,overflow,quantization:scale/65535,pass:!overflow.some(Boolean)&&absError.every((v,i)=>v<=Math.max(scale/65535*2,Math.abs(cpu[i])*0.001))});
 }
 for(const [name,d] of [['zenith',[0,1,0]],['sun',frame.lighting.directional.direction],['horizon',[1,0,0]],['diagonal',[Math.SQRT1_2,Math.SQRT1_2,0]],['seam',[Math.cos(-.01),0,Math.sin(-.01)]]]){
 const cpu=sampleSkyRadiance(sky,d);measure('sky '+name,0,d,25,0,cpu);measure('display '+name,2,d,25,0,skyDisplayRgb(cpu));}
 for(const h of [0,25,500,10000])for(const mu of [-.5,0,Math.sin(30.601*Math.PI/180),1]){
 const cpu=env.transfer.table.sample(h,mu).map((x,i)=>x/env.transfer.vacuumRgb[i]);measure('transfer '+h+'m '+mu.toFixed(4),1,[0,1,0],h,mu,cpu);}
 return {engineSha:'973b8d8351a3ff8e5c430fcbdc148461e1118e31',worldSha:'d4d9201b2f6293a7ffb9771685830ce27245dfbd',parameters:{minutes:720,latitude:35.78444,longitude:139.90061,heightM:25,moonGain:200000},webgl:gl.getParameter(gl.VERSION),rows};
 }finally{for(const [type,o] of objects.reverse())gl['delete'+type](o);gl.getExtension('WEBGL_lose_context')?.loseContext();}
}