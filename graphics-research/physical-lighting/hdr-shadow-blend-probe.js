// Closed box z-fail experiment and independent GPU workload measurements.
// Orthographic synthetic scene, not the product shadow-volume generator.
export function runBlendProbe(canvas,version,W=64,H=48){
 const gl=canvas.getContext(version,{alpha:false,antialias:false,preserveDrawingBuffer:true});
 const result={version,available:!!gl,tests:[],complete:false};if(!gl)return result;
 const is2=version==='webgl2',resources=[];result.width=W;result.height=H;result.nominalHdrBytes=W*H*36;result.performance=[];
 const own=(k,v)=>{if(!v)throw Error('allocation '+k);resources.push([k,v]);return v;};
 const errors=()=>{const a=[];for(let i=0;i<16;i++){const e=gl.getError();if(!e)break;a.push(e);}return a;};
 try{
 result.floatBlend=!!gl.getExtension('EXT_float_blend');
 if(!(is2?gl.getExtension('EXT_color_buffer_float'):gl.getExtension('OES_texture_float')&&gl.getExtension('WEBGL_color_buffer_float')))throw Error('Float color unavailable');
 if(!gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision)throw Error('Fragment highp unavailable');
 const prefix=is2?'#version 300 es\n':'',out=is2?'pixel':'gl_FragColor',tex=is2?'texture':'texture2D';
 const vs=prefix+(is2?'in':'attribute')+' vec3 p;void main(){gl_Position=vec4(p,1.);}';
 const header=prefix+'precision highp float;'+(is2?'out vec4 pixel;':'');
 function program(body){const compile=(type,s)=>{const sh=own('Shader',gl.createShader(type));gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;};const p=own('Program',gl.createProgram());gl.attachShader(p,compile(gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,header+body));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;}
 const uv='gl_FragCoord.xy/vec2('+W+'.,'+H+'.)';
 const solid=program('uniform vec3 rgb;void main(){'+out+'=vec4(rgb,1.);}');
 const copy=program('uniform sampler2D previous;void main(){'+out+'='+tex+'(previous,'+uv+');}');
 const blend=program('uniform sampler2D previous;uniform vec3 rgb;uniform float alpha,additive;void main(){vec3 d='+tex+'(previous,'+uv+').rgb;'+out+'=vec4(additive>.5?d+rgb*alpha:d*(1.-alpha)+rgb*alpha,1.);}');
 const inspect=program('uniform sampler2D source,reference;void main(){vec2 uv='+uv+';vec3 v='+tex+'(source,uv).rgb,e='+tex+'(reference,uv).rgb;vec3 r=abs(v-e)/max(abs(e),vec3(1.e-30));float m=max(r.r,max(r.g,r.b));float q=floor(clamp(m,0.,1.)*65535.+.5);'+out+'=vec4(floor(q/256.)/255.,mod(q,256.)/255.,(m>=1.||!(m>=0.))?1.:0.,1.);}');
 const buffer=own('Buffer',gl.createBuffer());
 const ds=own('Renderbuffer',gl.createRenderbuffer());gl.bindRenderbuffer(gl.RENDERBUFFER,ds);gl.renderbufferStorage(gl.RENDERBUFFER,is2?gl.DEPTH24_STENCIL8:gl.DEPTH_STENCIL,W,H);
 function texture(float){const t=own('Texture',gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,t);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);gl.texImage2D(gl.TEXTURE_2D,0,is2?(float?gl.RGBA32F:gl.RGBA8):gl.RGBA,W,H,0,gl.RGBA,float?gl.FLOAT:gl.UNSIGNED_BYTE,null);return t;}
 function target(float,depth){const t=texture(float),f=own('Framebuffer',gl.createFramebuffer());gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);if(depth)gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,ds);const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER),e=errors();if(status!==gl.FRAMEBUFFER_COMPLETE||e.length)throw Error('Framebuffer '+status+' / '+e);return {t,f};}
 const a=target(true,true),b=target(true,true),check=target(false,false),ref=texture(true);
 const full=[0,0,W,H];
 function bind(t,unit,loc){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(loc,unit);}
 function draw(p,target,rect,z,setup){
 gl.bindFramebuffer(gl.FRAMEBUFFER,target.f);gl.viewport(0,0,W,H);gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 const [x0,y0,x1,y1]=rect;const x=x=>x*2/W-1,y=y=>y*2/H-1;
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([x(x0),y(y0),z,x(x1),y(y0),z,x(x1),y(y1),z,x(x0),y(y0),z,x(x1),y(y1),z,x(x0),y(y1),z]),gl.STREAM_DRAW);
 const loc=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);setup(n=>gl.getUniformLocation(p,n));gl.drawArrays(gl.TRIANGLES,0,6);gl.disableVertexAttribArray(loc);
 }
 function reset(){for(const cap of [gl.BLEND,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.SCISSOR_TEST,gl.CULL_FACE,gl.DITHER])gl.disable(cap);gl.colorMask(true,true,true,true);gl.depthMask(true);gl.stencilMask(255);gl.depthFunc(gl.LESS);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);}
 // Closed box: outward-facing front cap CCW, back cap CW in screen XY.
 // z-fail counts back/front faces behind the already drawn receiver.
 function volume(target,rect,near,far){
 const [x0,y0,x1,y1]=rect;const x=v=>v*2/W-1,y=v=>v*2/H-1;
 const v=[[x(x0),y(y0),near],[x(x1),y(y0),near],[x(x1),y(y1),near],[x(x0),y(y1),near],[x(x0),y(y0),far],[x(x1),y(y0),far],[x(x1),y(y1),far],[x(x0),y(y1),far]];
 const indices=[0,1,2,0,2,3,4,6,5,4,7,6,0,4,5,0,5,1,1,5,6,1,6,2,2,6,7,2,7,3,3,7,4,3,4,0];
 gl.bindFramebuffer(gl.FRAMEBUFFER,target.f);gl.useProgram(solid);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(indices.flatMap(i=>v[i])),gl.STREAM_DRAW);
 const loc=gl.getAttribLocation(solid,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);gl.uniform3fv(gl.getUniformLocation(solid,'rgb'),[0,0,0]);
 gl.drawArrays(gl.TRIANGLES,0,indices.length);gl.disableVertexAttribArray(loc);
 }
 const rect=(x0,y0,x1,y1)=>[Math.floor(W*x0),Math.floor(H*y0),Math.floor(W*x1),Math.floor(H*y1)];
 const inside=(r,x,y)=>x>=r[0]&&x<r[2]&&y>=r[1]&&y<r[3];
 const receiver=rect(.25,.25,.75,.75),shadow1=rect(.125,.125,.625,.875),shadow2=rect(.375,.125,.875,.75),glass=rect(.25,0,.875,.625);
 function seed(dst,bg){reset();gl.bindFramebuffer(gl.FRAMEBUFFER,dst.f);gl.clearColor(0,0,0,1);gl.clearDepth(1);gl.clearStencil(0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);draw(solid,dst,full,0,u=>gl.uniform3fv(u('rgb'),bg));}
 function compose(src,dst,r,z,rgb,alpha,add,stencil=null,depth=true){
 reset();gl.depthMask(false);gl.stencilMask(0);draw(copy,dst,full,0,u=>bind(src.t,0,u('previous')));
 if(depth)gl.enable(gl.DEPTH_TEST);if(stencil!==null){gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,stencil,255);}
 draw(blend,dst,r,z,u=>{bind(src.t,0,u('previous'));gl.uniform3fv(u('rgb'),rgb);gl.uniform1f(u('alpha'),alpha);gl.uniform1f(u('additive'),add?1:0);});
 }
 function markVolumes(src,volumes){
 reset();gl.bindFramebuffer(gl.FRAMEBUFFER,src.f);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.ALWAYS,0,255);gl.frontFace(gl.CCW);
 gl.stencilOpSeparate(gl.FRONT,gl.KEEP,gl.DECR_WRAP,gl.KEEP);gl.stencilOpSeparate(gl.BACK,gl.KEEP,gl.INCR_WRAP,gl.KEEP);gl.colorMask(false,false,false,false);
 for(const v of volumes)volume(src,...v);
 }
 const cases=[
 {name:'one closed volume',volumes:[[shadow1,-.6,.6]]},
 {name:'overlapping closed volumes',volumes:[[shadow1,-.6,.6],[shadow2,-.5,.7]]},
 {name:'volume entirely behind receiver',volumes:[[shadow1,.3,.8]]},
 {name:'volume entirely in front',volumes:[[shadow1,-.9,-.5]]},
 {name:'independent second light',volumes:[[shadow1,-.6,.6]],second:[[shadow2,-.5,.7]]},
 {name:'transparent and additive after shadows',volumes:[[shadow1,-.6,.6],[shadow2,-.5,.7]],transparent:true},
 {name:'stencil count exactly two',volumes:[[shadow1,-.6,.6],[shadow2,-.5,.7]],count:true}
 ];
 if(W===64&&H===48)for(const scale of [1,.003])for(const c of cases){
 errors();let src=a,dst=b;const bg=[1e-9,1e-6,1e7].map(v=>v*scale),ambient=[1e-6,.02,.04].map(v=>v*scale),light=[2,4,8].map(v=>v*scale),moon=[.01,.03,.09].map(v=>v*scale),tint=[.1,.2,.4].map(v=>v*scale),glow=[.01,.04,.02].map(v=>v*scale);
 seed(src,bg);reset();gl.enable(gl.DEPTH_TEST);draw(solid,src,receiver,0,u=>gl.uniform3fv(u('rgb'),ambient));
 markVolumes(src,c.volumes);
 // Only receiver geometry, at equal depth: use slightly nearer depth for this synthetic test.
 compose(src,dst,receiver,-.001,light,1,true,c.count?2:0);[src,dst]=[dst,src];
 if(c.second){markVolumes(src,c.second);compose(src,dst,receiver,-.001,moon,1,true,0);[src,dst]=[dst,src];}
 if(c.transparent){compose(src,dst,glass,.3,tint,.5,false);[src,dst]=[dst,src];compose(src,dst,glass,-.3,glow,.75,true);[src,dst]=[dst,src];}
 const drawErrors=errors(),cpu=new Float32Array(W*H*4);let shadowPixels=0,litPixels=0;
 const count=(volumes,x,y)=>volumes.filter(([r,n,f])=>inside(r,x,y)&&n<0&&f>0).length;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const hit=inside(receiver,x,y),n=count(c.volumes,x,y);let rgb=(hit?ambient:bg).slice();
 if(hit){if(n)shadowPixels++;else litPixels++;if(c.count?n===2:n===0)rgb=rgb.map((v,k)=>v+light[k]);if(c.second&&!count(c.second,x,y))rgb=rgb.map((v,k)=>v+moon[k]);}
 if(c.transparent&&inside(glass,x,y)){if(!hit)rgb=rgb.map((v,k)=>v*.5+tint[k]*.5);rgb=rgb.map((v,k)=>v+glow[k]*.75);}
 cpu.set([...rgb,1],(y*W+x)*4);
 }
 reset();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ref);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.FLOAT,cpu);
 draw(inspect,check,full,0,u=>{bind(src.t,0,u('source'));bind(ref,1,u('reference'));});
 const bytes=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,bytes);const readErrors=errors();let bad=0,maxRelativeError=0;
 for(let i=0;i<bytes.length;i+=4){const e=(bytes[i]*256+bytes[i+1])/65535;maxRelativeError=Math.max(maxRelativeError,e);if(e>.002||bytes[i+2]||bytes[i+3]!==255)bad++;}
 result.tests.push({name:c.name,scale,pixels:W*H,shadowPixels,litPixels,bad,maxRelativeError,drawErrors,readErrors,pass:!bad&&!drawErrors.length&&!readErrors.length});
 }
 // Synchronous end-to-end GPU workload (no CPU reference in timed interval).
 // Each frame includes seed, receiver, two closed volumes and N color-copy/composite pairs.
 for(const layers of [1,4,16]){
 const frame=()=>{let src=a,dst=b;seed(src,[.001,.002,.003]);reset();gl.enable(gl.DEPTH_TEST);draw(solid,src,receiver,0,u=>gl.uniform3fv(u('rgb'),[.01,.02,.03]));markVolumes(src,[[shadow1,-.6,.6],[shadow2,-.5,.7]]);for(let i=0;i<layers;i++){compose(src,dst,full,-.2,[.01,.02,.03],.25,true,i===0?0:null);[src,dst]=[dst,src];}};
 frame();gl.finish();const warmupErrors=errors(),times=[];for(let i=0;i<5;i++){const t=performance.now();frame();gl.finish();times.push(performance.now()-t);}
 const e=errors(),sorted=times.slice().sort((a,b)=>a-b);
 result.performance.push({layers,frames:times.length,timesMs:times,medianMs:sorted[2],minMs:sorted[0],maxMs:sorted[4],warmupErrors,errors:e,pass:!e.length&&!warmupErrors.length&&!gl.isContextLost()});
 }
 result.complete=true;result.pass=(W!==64||H!==48||result.tests.length===14)&&result.tests.every(t=>t.pass)&&result.performance.every(t=>t.pass);
 }catch(e){result.error=String(e);}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);for(const [k,v] of resources.reverse())gl['delete'+k](v);}
 return result;
}
