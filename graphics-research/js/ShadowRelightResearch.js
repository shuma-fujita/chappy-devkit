import {ShadowVolumePass} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@0d12855e4eef9261320aaa247a5cdae2567941f2/engine/graphics/renderer/ShadowVolume.js';
import {LIGHTING_GLSL,lightingLocations,bindLighting} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@0d12855e4eef9261320aaa247a5cdae2567941f2/engine/graphics/renderer/LightingBackend.js';
import {EMISSION_GLSL} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@0d12855e4eef9261320aaa247a5cdae2567941f2/engine/graphics/renderer/SurfaceEmission.js';

// Research only. Four color variants retain the existing nonlinear lighting
// equation. No world grouping, shadow maps or changes to product renderers.
export function createShadowResearch(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,stencil:true});
 if(!gl)throw Error('WebGL2 unavailable');
 const owned=[];
 const keep=(k,x)=>{if(!x)throw Error('allocation '+k);owned.push([k,x]);return x;};
 const shader=(type,s)=>{const x=keep('Shader',gl.createShader(type));gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x;};
 const program=(v,f)=>{const p=keep('Program',gl.createProgram());gl.attachShader(p,shader(gl.VERTEX_SHADER,v));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,f));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;};
 const vs=`#version 300 es
 in vec3 aPosition,aNormal;uniform mat4 uMatrix;uniform vec3 uOffset;out vec3 n;out vec3 world;
 invariant gl_Position;
 void main(){world=aPosition+uOffset;n=aNormal;gl_Position=uMatrix*vec4(world,1.);}`;
 const common=`precision highp float;in vec3 n,world;uniform vec3 uBase;uniform float uEmission,uFog;
 ${LIGHTING_GLSL}
 ${EMISSION_GLSL}
 vec4 shade(vec2 visibility){
 vec3 lit=uBase*illumination(n*(gl_FrontFacing?1.:-1.),visibility);
 if(uEmission>0.)lit=emissionLinearToSrgb(addSurfaceEmission(emissionSrgbToLinear(clamp(lit,0.,1.)),emissionSrgbToLinear(uBase),vec3(-1.),uEmission,1.));
 float fog=clamp(length(world.xz)*uFog,0.,.75);
 return vec4(mix(lit,vec3(.76,.84,.9),fog),1.);
 }`;
 const baselineVs=vs.replace('invariant gl_Position;','');
 const forward=program(vs,`#version 300 es
 ${common}
 uniform vec2 uVisibility;out vec4 color;void main(){color=shade(uVisibility);}`);
 const baselineForward=program(baselineVs,`#version 300 es
 ${common}
 uniform vec2 uVisibility;out vec4 color;void main(){color=shade(uVisibility);}`);
 const variantSource=`#version 300 es
 ${common}
 layout(location=0)out vec4 a;layout(location=1)out vec4 b;layout(location=2)out vec4 c;layout(location=3)out vec4 d;
 void main(){a=shade(vec2(1,1));b=shade(vec2(0,1));c=shade(vec2(1,0));d=shade(vec2(0,0));}`;
 const baselineVariants=program(baselineVs,variantSource);
 const variants=program(vs,`#version 300 es
 ${common}
 layout(location=0)out vec4 a;layout(location=1)out vec4 b;layout(location=2)out vec4 c;layout(location=3)out vec4 d;
 void main(){a=shade(vec2(1,1));b=shade(vec2(0,1));c=shade(vec2(1,0));d=shade(vec2(0,0));}`);
 // WebGL2 cannot sample multisample renderbuffers per sample. Resolve each
 // variant AFTER applying its stencil mask, via masked fullscreen blending
 // is not possible with a texture lookup of unresolved samples. Instead
 // prototype single-sample MRT, explicitly compare with same-sample forward.
 const quad=program(`#version 300 es
 void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`,`#version 300 es
 precision highp float;uniform sampler2D uImage;out vec4 c;void main(){c=texelFetch(uImage,ivec2(gl_FragCoord.xy),0);}`);
 // Edge-adaptive spatial filter on the final lit image; no additional full-size buffer.
 const aaQuad=program(`#version 300 es
 void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`,`#version 300 es
 precision highp float;uniform sampler2D uImage;out vec4 c;
 vec3 sampleAt(vec2 p){vec2 size=vec2(textureSize(uImage,0));return texture(uImage,clamp(p/size,.5/size,1.-.5/size)).rgb;}
 float luma(vec3 v){return dot(v,vec3(.299,.587,.114));}
 void main(){vec2 p=gl_FragCoord.xy;vec3 center=sampleAt(p);
 float m=luma(center),nw=luma(sampleAt(p+vec2(-1,1))),ne=luma(sampleAt(p+vec2(1,1))),sw=luma(sampleAt(p+vec2(-1,-1))),se=luma(sampleAt(p+vec2(1,-1)));
 float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se)));
 if(hi-lo<max(.0312,hi*.125)){c=vec4(center,1);return;}
 vec2 dir=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
 float reduce=max((nw+ne+sw+se)*.03125,.0078125);
 dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),vec2(-8),vec2(8));
 vec3 a=.5*(sampleAt(p+dir*(-1./6.))+sampleAt(p+dir*(1./6.)));
 vec3 b=a*.5+.25*(sampleAt(p-dir*.5)+sampleAt(p+dir*.5));
 float lb=luma(b);c=vec4(lb<lo||lb>hi?a:b,1);}
 `);
 const diagnosticQuad=program(`#version 300 es
 void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`,`#version 300 es
 precision highp float;uniform vec4 uColor;out vec4 c;void main(){c=uColor;}`);
 const loc=(p,n)=>gl.getUniformLocation(p,n);
 const locations=new Map([forward,variants,baselineForward,baselineVariants].map(p=>[p,{p:gl.getAttribLocation(p,'aPosition'),n:gl.getAttribLocation(p,'aNormal'),matrix:loc(p,'uMatrix'),offset:loc(p,'uOffset'),base:loc(p,'uBase'),emission:loc(p,'uEmission'),fog:loc(p,'uFog'),visibility:loc(p,'uVisibility'),...lightingLocations(gl,p)}]));
 const mesh=(x,y,z)=>{
  const pos=[],norm=[];
  const corners=[[-x,0,-z],[x,0,-z],[x,y,-z],[-x,y,-z],[-x,0,z],[x,0,z],[x,y,z],[-x,y,z]];
  for(const [a,b,c,d,n] of [[0,3,2,1,[0,0,-1]],[4,5,6,7,[0,0,1]],[0,4,7,3,[-1,0,0]],[1,2,6,5,[1,0,0]],[3,7,6,2,[0,1,0]],[0,1,5,4,[0,-1,0]]])for(const i of [a,b,c,a,c,d]){pos.push(...corners[i]);norm.push(...n);}
  const upload=a=>{const b=keep('Buffer',gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);return b;};
  return {positions:new Float32Array(pos),vertexCount:pos.length/3,p:upload(pos),n:upload(norm)};
 };
 const ground=mesh(160,.15,160),box=mesh(.85,3,.85),tall=mesh(1.2,6,1.2);
 const obj=(geometry,position,base,emission=0,castsShadow=true)=>({shape:'mesh',geometry,position,base,emission,castsShadow,visible:true,opacity:1});
 const floor=obj(ground,[0,-.15,0],[.45,.56,.39],0,false);
 const objects=[floor];
 for(let ring=1;objects.length<5000;ring++)for(let z=-ring;z<=ring&&objects.length<5000;z++)for(let x=-ring;x<=ring&&objects.length<5000;x++){if(Math.max(Math.abs(x),Math.abs(z))!==ring)continue;objects.push(obj((x*x+z*z)%3===0?tall:box,[x*4,0,z*4],[(x+40)/90,.48,(z+40)/90],(x+z)%7===0?.8:0));}
 const shadows=new ShadowVolumePass(gl);
 const normalize=v=>{const d=Math.hypot(...v);return v.map(x=>x/d);};
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 const matrix=(yaw,pitch,aspect)=>{
 const eye=[Math.sin(yaw)*35,Math.max(2,Math.sin(pitch)*35),Math.cos(yaw)*35],z=normalize(eye.map((v,i)=>v-[0,2,0][i])),x=normalize(cross([0,1,0],z)),y=cross(z,x);
 const v=[x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1],f=1/Math.tan(Math.PI/8),p=[f/aspect,0,0,0,0,f,0,0,0,0,-1,-1,0,0,-.2,0];
 return new Float32Array(Array.from({length:16},(_,i)=>{const c=i>>2,r=i%4;return [0,1,2,3].reduce((s,k)=>s+p[k*4+r]*v[c*4+k],0);}));
 };
 let target=null,msTarget=null;
 function releaseMs(){if(!msTarget)return;gl.deleteFramebuffer(msTarget.f);gl.deleteRenderbuffer(msTarget.color);gl.deleteRenderbuffer(msTarget.depth);gl.deleteFramebuffer(msTarget.resolve);gl.deleteTexture(msTarget.texture);msTarget=null;}
 function allocateMs(w,h){if(msTarget?.w===w&&msTarget?.h===h)return;releaseMs();if(w*h*36>48*1048576)throw Error('48 MiB MSAA research allocation limit');const samples=Math.min(4,gl.getParameter(gl.MAX_SAMPLES));if(samples!==4)throw Error('4x MSAA unavailable');const t={w,h,f:gl.createFramebuffer(),color:gl.createRenderbuffer(),depth:gl.createRenderbuffer(),resolve:gl.createFramebuffer(),texture:gl.createTexture()};msTarget=t;gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);for(const [r,format,attachment] of [[t.color,gl.RGBA8,gl.COLOR_ATTACHMENT0],[t.depth,gl.DEPTH24_STENCIL8,gl.DEPTH_STENCIL_ATTACHMENT]]){gl.bindRenderbuffer(gl.RENDERBUFFER,r);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,4,format,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,attachment,gl.RENDERBUFFER,r);}if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){releaseMs();throw Error('MSAA framebuffer incomplete');}}
 function releaseTarget(){if(!target)return;for(const t of target.tex)gl.deleteTexture(t);gl.deleteRenderbuffer(target.depth);gl.deleteFramebuffer(target.f);gl.deleteFramebuffer(target.out);gl.deleteTexture(target.color);target=null;}
 function allocate(w,h){
 if(target?.w===w&&target?.h===h)return;
 releaseTarget();
 // 4 RGBA8 variants + 1 output + packed depth/stencil, no MSAA.
 if(w*h*24>48*1048576)throw Error('48 MiB research allocation limit');
 const t={w,h,tex:[],f:gl.createFramebuffer(),out:gl.createFramebuffer(),depth:gl.createRenderbuffer(),color:null};target=t;
 const texture=()=>{const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);return x;};
 const check=()=>{if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('framebuffer incomplete');};
 gl.bindRenderbuffer(gl.RENDERBUFFER,t.depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH24_STENCIL8,w,h);
 gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,t.depth);
 for(let i=0;i<4;i++){const x=texture();t.tex.push(x);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,x,0);}
 gl.drawBuffers([0,1,2,3].map(i=>gl.COLOR_ATTACHMENT0+i));check();
 gl.bindFramebuffer(gl.FRAMEBUFFER,t.out);t.color=texture();gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.color,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,t.depth);gl.drawBuffers([gl.COLOR_ATTACHMENT0]);check();
 }
 function render({mode='forward',yaw=.7,pitch=.5,sun=true,moon=true,fog=.008,emission=true,count=120,shadowEnabled=true,invariant=false,diagnostic=false,aa='none'}={}){
 const w=canvas.width,h=canvas.height;const useMs=mode==='forward'&&aa==='msaa4';if(useMs){releaseTarget();allocateMs(w,h);}else{releaseMs();allocate(w,h);}const t=target,m=matrix(yaw,pitch,w/h),items=objects.slice(0,1+count);
 const lighting={ambient:{color:'#bac8df',intensity:.35},directional:{color:'#fff0d5',intensity:sun?.8:0,direction:normalize([.6,.8,.4])},reflected:{color:'#a7c4ff',intensity:moon?.35:0,direction:normalize([-.6,.6,.3])}};
 const forwardProgram=invariant?forward:baselineForward,variantProgram=invariant?variants:baselineVariants;
 let draws=0;const shadowSample={shadowCasters:0,shadowCacheHits:0,shadowCacheMisses:0,shadowDraws:0,drawVertices:0};const start=performance.now();
 const bind=p=>{gl.useProgram(p);const l=locations.get(p);gl.uniformMatrix4fv(l.matrix,false,m);bindLighting(gl,l,lighting);gl.uniform1f(l.fog,fog);return l;};
 const draw=(l)=>{for(const o of items){gl.uniform3fv(l.offset,o.position);gl.uniform3fv(l.base,o.base);gl.uniform1f(l.emission,emission?o.emission:0);for(const [a,b] of [[l.p,o.geometry.p],[l.n,o.geometry.n]]){gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,0,0);}gl.drawArrays(gl.TRIANGLES,0,o.geometry.vertexCount);draws++;}};
 gl.bindFramebuffer(gl.FRAMEBUFFER,useMs?msTarget.f:mode==='variants'?t.f:t.out);gl.viewport(0,0,w,h);gl.disable(gl.STENCIL_TEST);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);gl.depthMask(true);gl.stencilMask(255);gl.clearStencil(0);gl.clearColor(.65,.8,.9,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
 let l=bind(mode==='variants'?variantProgram:forwardProgram);if(mode==='forward')gl.uniform2f(l.visibility,1,1);draw(l);
 let bits=0;for(const [i,s] of [lighting.directional,lighting.reflected].entries())if(shadowEnabled&&s.intensity){shadows.markVolumes(items,m,s,i,shadowSample);bits|=64<<i;}
 gl.disable(gl.BLEND);gl.depthMask(false);gl.enable(gl.STENCIL_TEST);gl.stencilMask(0);
 if(mode==='variants'){
 gl.bindFramebuffer(gl.FRAMEBUFFER,t.out);gl.disable(gl.DEPTH_TEST);gl.useProgram(quad);gl.uniform1i(loc(quad,'uImage'),0);
 for(const mask of [0,64,128,192]){if((mask&bits)!==mask)continue;gl.stencilFunc(gl.EQUAL,mask,192);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t.tex[mask>>6]);gl.drawArrays(gl.TRIANGLES,0,3);draws++;}
 }else{
 gl.depthFunc(gl.EQUAL);l=bind(forwardProgram);
 for(const mask of [64,128,192]){if((mask&bits)!==mask)continue;gl.stencilFunc(gl.EQUAL,mask,192);gl.uniform2f(l.visibility,mask&64?0:1,mask&128?0:1);draw(l);}
 }
 gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);gl.depthMask(true);gl.depthFunc(gl.LESS);if(useMs){
 // Resolve into a single-sample RGBA8 texture (not the default framebuffer).
 const f=msTarget.resolve,color=msTarget.texture;gl.bindTexture(gl.TEXTURE_2D,color);if(!msTarget.initialized){gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h);msTarget.initialized=true;}gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,f);gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);if(gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('resolve framebuffer incomplete');gl.bindFramebuffer(gl.READ_FRAMEBUFFER,msTarget.f);gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT,gl.NEAREST);present(color,false);
 }else present(t.color,aa==='spatial');draws++;
 function present(color,filtered){gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.DEPTH_TEST);const p=filtered?aaQuad:quad;gl.useProgram(p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,color);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filtered?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filtered?gl.LINEAR:gl.NEAREST);gl.uniform1i(loc(p,'uImage'),0);gl.drawArrays(gl.TRIANGLES,0,3);}
 return {mode,aa,msaa:useMs?4:0,shadowEnabled,invariant,objects:items.length,drawsExcludingShadowPass:draws,shadowDraws:shadowSample.shadowDraws,totalDraws:draws+shadowSample.shadowDraws,shadowCacheMisses:shadowSample.shadowCacheMisses,cpuMs:performance.now()-start,nominalBytes:w*h*(useMs?36:24),glError:gl.getError()};
 }
 // Diagnostic pass paints the two stencil bits as RGB values without modifying depth/stencil.
 // Call only after copying the actual output; this replaces the output color.
 function maskPixels(){
 gl.bindFramebuffer(gl.FRAMEBUFFER,target.out);gl.viewport(0,0,target.w,target.h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.enable(gl.STENCIL_TEST);gl.stencilMask(0);gl.useProgram(diagnosticQuad);
 for(const mask of [0,64,128,192]){gl.stencilFunc(gl.EQUAL,mask,192);gl.uniform4f(loc(diagnosticQuad,'uColor'),mask&64?1:0,mask&128?1:0,0,1);gl.drawArrays(gl.TRIANGLES,0,3);}
 gl.disable(gl.STENCIL_TEST);gl.stencilMask(255);return pixels();
 }
 function pixels(){gl.bindFramebuffer(gl.FRAMEBUFFER,target.out);const a=new Uint8Array(target.w*target.h*4);gl.readPixels(0,0,target.w,target.h,gl.RGBA,gl.UNSIGNED_BYTE,a);gl.bindFramebuffer(gl.FRAMEBUFFER,null);return a;}
 return {render,pixels,maskPixels,dispose(){releaseTarget();releaseMs();shadows.dispose();for(const [k,v] of owned.reverse())gl['delete'+k](v);}};
}
