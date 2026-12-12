import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import {createPhysicalEnvironment} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@d4d9201b2f6293a7ffb9771685830ce27245dfbd/komorebi3d/physical-environment.js';
import {evaluateDiffuseIrradiance} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/DiffuseIrradiance.js';
import {prepareIndirectLight,patchLambertIndirect,indirectUniforms} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/IndirectLight.js';
import {linearLightRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@973b8d8351a3ff8e5c430fcbdc148461e1118e31/engine/graphics/renderer/LightingBackend.js';
const PI=Math.PI, exposure=.003;
const materials=[['white',[.9,.9,.9]],['gray',[.18,.18,.18]],['black',[.03,.03,.03]],['red',[.65,.05,.04]],['green',[.04,.55,.08]],['blue',[.04,.08,.65]]];
const normals=[[0,1,0],[1,0,0],[0,0,1],[0,-1,0]];
const encode=x=>Math.round(255*Math.max(0,Math.min(1,x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)));
export function runLab(canvasA,canvasB,corrected, gain){
 const env=createPhysicalEnvironment(),f=env.frameAt({minutes:720,latitude:35.78444,longitude:139.90061,heightM:25,moonGain:200000}),sky=f.bakeSky(),indirect=f.bakeIndirect(sky);
 const lights=[f.lighting.directional,f.lighting.reflected].map(l=>({dir:l.direction,rgb:linearLightRgb(l).map((v,i)=>v/exposure*env.transfer.table.sample(25,l.direction[1])[i]/env.transfer.vacuumRgb[i])}));
 const factor=corrected?1/PI:1;
 const rows=normals.flatMap(n=>materials.map(([name,rho])=>{
 const direct=[0,0,0];for(const l of lights){const mu=Math.max(0,n.reduce((s,v,i)=>s+v*l.dir[i],0));l.rgb.forEach((v,i)=>direct[i]+=v*mu);}
 const diffuse=evaluateDiffuseIrradiance(indirect.coefficients,n);
 const physical=rho.map((v,i)=>v*(direct[i]+diffuse[i])/PI);
 const expected=rho.map((v,i)=>v*(direct[i]*factor+diffuse[i]/PI)*gain);
 return {name,n,rho,direct,diffuse,physical,expected,display:expected.map(encode)};
 }));
 const w=6*32,h=4*32;
 canvasA.width=canvasB.width=w;canvasA.height=canvasB.height=h;
 const gl=canvasA.getContext('webgl',{alpha:false,antialias:false});if(!gl)throw Error('WebGL1 unavailable');
 const owned=[];const keep=(type,x)=>{if(!x)throw Error(type+' allocation');owned.push([type,x]);return x};
 let renderer,target;const disposables=[];
 try{
 const compile=(type,src)=>{const s=keep('Shader',gl.createShader(type));gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
 const p=keep('Program',gl.createProgram());gl.attachShader(p,compile(gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
 gl.attachShader(p,compile(gl.FRAGMENT_SHADER,'precision highp float;uniform vec3 rho,E,I;uniform float factor,gain;vec3 srgb(vec3 x){return mix(12.92*x,1.055*pow(max(x,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),x));}void main(){gl_FragColor=vec4(srgb(max(vec3(0.),rho*(E*factor+I/3.141592653589793)*gain)),1.);}'));
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);const b=keep('Buffer',gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);const u=k=>gl.getUniformLocation(p,k);
 gl.disable(gl.DITHER);gl.uniform1f(u('factor'),factor);gl.uniform1f(u('gain'),gain);
 renderer=new T.WebGLRenderer({canvas:canvasB,antialias:false,alpha:false,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NoToneMapping;
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=3;
 const geometry=new T.PlaneGeometry(2,2);disposables.push(geometry);
 // Camera-facing plane, with explicit world normal for the shared Lambert test.
 const mesh=new T.Mesh(geometry);scene.add(mesh);renderer.autoClear=false;renderer.setScissorTest(true);
 const dirLights=lights.map(l=>{const t=new T.DirectionalLight();t.color.setRGB(...l.rgb);t.intensity=gain*factor*PI;t.position.set(...l.dir);scene.add(t);return t;});
 const coeff=prepareIndirectLight({coefficients:indirect.coefficients,exposure:gain});
 for(let i=0;i<rows.length;i++){
 const r=rows[i],x=i%6*32,y=(3-Math.floor(i/6))*32;
 gl.viewport(x,y,32,32);gl.uniform3fv(u('rho'),r.rho);gl.uniform3fv(u('E'),r.direct);gl.uniform3fv(u('I'),r.diffuse);gl.drawArrays(gl.TRIANGLES,0,3);const px=new Uint8Array(4);gl.readPixels(x+16,y+16,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);r.a=Array.from(px.slice(0,3));
 const mat=new T.MeshLambertMaterial({color:new T.Color().setRGB(...r.rho)});disposables.push(mat);
 mat.onBeforeCompile=s=>{patchLambertIndirect(s,indirectUniforms(T,coeff));s.uniforms.labNormal={value:new T.Vector3(...r.n)};s.fragmentShader='uniform vec3 labNormal;\n'+s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal=normalize((viewMatrix*vec4(labNormal,0.0)).xyz);');};
 mat.customProgramCacheKey=()=> 'lab-'+i;mesh.material=mat;
 renderer.setViewport(x,y,32,32);renderer.setScissor(x,y,32,32);renderer.clear();renderer.render(scene,camera);
 const gb=renderer.getContext(),pb=new Uint8Array(4);gb.readPixels(x+16,y+16,1,1,gb.RGBA,gb.UNSIGNED_BYTE,pb);r.b=Array.from(pb.slice(0,3));
 r.passA=r.a.every((v,k)=>Math.abs(v-r.display[k])<=2);r.passB=r.b.every((v,k)=>Math.abs(v-r.display[k])<=2);
 }
 if(gl.getError()!==gl.NO_ERROR||renderer.getContext().getError()!==0)throw Error('GPU error');
 return {engineSha:'973b8d8351a3ff8e5c430fcbdc148461e1118e31',worldSha:'d4d9201b2f6293a7ffb9771685830ce27245dfbd',corrected,gain,rows};
 }finally{for(const [type,x] of owned.reverse())gl['delete'+type](x);for(const d of disposables)d.dispose();renderer?.dispose();}
}