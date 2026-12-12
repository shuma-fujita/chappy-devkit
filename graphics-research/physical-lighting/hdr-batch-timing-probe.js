// Conservative ordered batching: only screen-disjoint draws may share a snapshot.
export function overlaps(a,b){return a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];}
export function batches(ops){
 const groups=[];
 for(const op of ops){
  const last=groups.at(-1);
  if(!last||last.some(x=>overlaps(x.rect,op.rect)))groups.push([op]);else last.push(op);
 }
 return groups;
}
// Ordered disjoint draw batching with shared depth/stencil and synthetic z-fail.
// Orthographic synthetic scene, not the product shadow-volume generator.
export async function runBlendProbe(canvas,version,W=64,H=48,onProgress=()=>{}){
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
 // Single color copy for a group of conservative non-overlapping rectangles.
 function groupCompose(src,dst,group){
 reset();gl.depthMask(false);gl.stencilMask(0);draw(copy,dst,full,0,u=>bind(src.t,0,u('previous')));
 gl.enable(gl.DEPTH_TEST);
 for(const op of group){
 if(op.mask==null)gl.disable(gl.STENCIL_TEST);else{gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,op.mask,255);}
 draw(blend,dst,op.rect,op.z,u=>{bind(src.t,0,u('previous'));gl.uniform3fv(u('rgb'),op.rgb);gl.uniform1f(u('alpha'),op.alpha);gl.uniform1f(u('additive'),op.add?1:0);});
 }
 }
 const op=(rect,i,scale)=>({rect,z:i%5===0?.3:-.3,rgb:[(i+1)*1e-8,.04*(i+1),1e5/(i+1)].map(v=>v*scale),alpha:.2+(i%4)*.15,add:i%3===0,mask:i%4===0?0:null});
 const tiles=Array.from({length:16},(_,i)=>rect((i%4)/4,Math.floor(i/4)/4,(i%4+1)/4,(Math.floor(i/4)+1)/4));
 const patterns=[
 ['disjoint 16',tiles],
 ['fully overlapping 16',Array.from({length:16},()=>full)],
 ['mixed overlap',Array.from({length:16},(_,i)=>i%4===3?full:tiles[i])],
 ['touching edges', [rect(0,0,.5,1),rect(.5,0,1,1),rect(0,0,1,.5),rect(0,.5,1,1)]],
 ['partial overlap order',[rect(0,0,.75,1),rect(.25,0,1,1),rect(0,0,.25,1),rect(.75,0,1,1)]]
 ];
 function frame(ops,groups,scale){
 let src=a,dst=b;
 seed(src,[1e-9,1,1e7].map(v=>v*scale));reset();gl.enable(gl.DEPTH_TEST);draw(solid,src,receiver,0,u=>gl.uniform3fv(u('rgb'),[1e-6,.02,.04].map(v=>v*scale)));
 markVolumes(src,[[shadow1,-.6,.6],[shadow2,-.5,.7]]);
 for(const group of groups){groupCompose(src,dst,group);[src,dst]=[dst,src];}
 return src;
 }
 function compare(src,cpu){
 reset();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ref);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.FLOAT,cpu);
 draw(inspect,check,full,0,u=>{bind(src.t,0,u('source'));bind(ref,1,u('reference'));});
 const bytes=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,bytes);let bad=0,maxRelativeError=0;
 for(let i=0;i<bytes.length;i+=4){const e=(bytes[i]*256+bytes[i+1])/65535;maxRelativeError=Math.max(maxRelativeError,e);if(e>.002||bytes[i+2]||bytes[i+3]!==255)bad++;}
 const e=errors();return {bad,maxRelativeError,errors:e,pass:!bad&&!e.length};
 }
 if(W===64&&H===48)for(const scale of [1,.003])for(const [name,rs] of patterns){
 const ops=rs.map((r,i)=>op(r,i,scale)),groups=batches(ops),cpu=new Float32Array(W*H*4);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 const hit=inside(receiver,x,y),mask=hit?Number(inside(shadow1,x,y))+Number(inside(shadow2,x,y)):0;
 const rgb=new Float32Array((hit?[1e-6,.02,.04]:[1e-9,1,1e7]).map(v=>v*scale));
 for(const l of ops){if(!inside(l.rect,x,y)||(hit&&l.z>=0)||(l.mask!==null&&mask!==l.mask))continue;for(let k=0;k<3;k++)rgb[k]=l.add?rgb[k]+l.rgb[k]*l.alpha:rgb[k]*(1-l.alpha)+l.rgb[k]*l.alpha;}
 cpu.set([...rgb,1],(y*W+x)*4);
 }
 errors();const sequential=compare(frame(ops,ops.map(x=>[x]),scale),cpu);
 const batched=compare(frame(ops,groups,scale),cpu);
 result.tests.push({name,scale,pixels:W*H,draws:ops.length,swaps:groups.length,sequential,batched,pass:sequential.pass&&batched.pass});
 }
 // Measure independent blocks in ABBA order. Each block has fresh warmup.
 const ext=gl.getExtension(is2?'EXT_disjoint_timer_query_webgl2':'EXT_disjoint_timer_query');
 result.gpuTimerAvailable=!!ext;
 const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
 const stats=a=>{if(!a.length)return null;const s=a.slice().sort((a,b)=>a-b),n=s.length;return {count:n,mean:a.reduce((x,y)=>x+y,0)/n,median:(s[Math.floor((n-1)/2)]+s[Math.floor(n/2)])/2,p95:s[Math.ceil(.95*n)-1],min:s[0],max:s[n-1]};};
 // Read a single actual output pixel after each frame to force its completion,
 // not merely submission. CPU timing includes synchronous readback.
 const readback=new Uint8Array(4);
 const present=program('uniform sampler2D source;void main(){vec3 v='+tex+'(source,'+uv+').rgb;'+out+'=vec4(v/(1.+v),1.);}');
 function completeFrame(src){
 reset();draw(present,check,full,0,u=>bind(src.t,0,u('source')));
 gl.readPixels(Math.floor(W/2),Math.floor(H/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,readback);
 }
 const newQuery=()=>is2?gl.createQuery():ext.createQueryEXT();
 const beginQuery=q=>is2?gl.beginQuery(ext.TIME_ELAPSED_EXT,q):ext.beginQueryEXT(ext.TIME_ELAPSED_EXT,q);
 const endQuery=()=>is2?gl.endQuery(ext.TIME_ELAPSED_EXT):ext.endQueryEXT(ext.TIME_ELAPSED_EXT);
 const deleteQuery=q=>is2?gl.deleteQuery(q):ext.deleteQueryEXT(q);
 const queryAvailable=q=>is2?gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE):ext.getQueryObjectEXT(q,ext.QUERY_RESULT_AVAILABLE_EXT);
 const queryValue=q=>is2?gl.getQueryParameter(q,gl.QUERY_RESULT):ext.getQueryObjectEXT(q,ext.QUERY_RESULT_EXT);
 async function collectQueries(queries){
 if(!ext)return {status:'unavailable',samples:[]};
 const begin=performance.now();
 try{
 while(!queries.every(queryAvailable)){if(gl.isContextLost())return {status:'context lost',samples:[]};if(performance.now()-begin>2000)return {status:'timeout',samples:[]};await new Promise(r=>setTimeout(r,16));}
 if(gl.getParameter(ext.GPU_DISJOINT_EXT))return {status:'disjoint',samples:[]};
 const samples=queries.map(q=>queryValue(q)/1e6);
 return {status:samples.every(v=>Number.isFinite(v)&&v>=0)?'ok':'invalid',samples:samples.every(v=>Number.isFinite(v)&&v>=0)?samples:[]};
 }finally{for(const q of queries)deleteQuery(q);}
 }
 for(const [name,rs] of patterns.slice(0,3)){
 const ops=rs.map((r,i)=>op(r,i,.003)),groups=batches(ops),single=ops.map(x=>[x]),blocks=[];
 errors();
 for(const mode of ['sequential','batched','batched','sequential']){
 onProgress(version+' '+W+'×'+H+' '+name+' '+mode+' '+(blocks.length+1)+'/4');await yieldUI();
 const g=mode==='batched'?groups:single;
 for(let i=0;i<10;i++)completeFrame(frame(ops,g,.003));
 const warmupErrors=errors(),samples=[],checksums=[],queries=[];
 // Read and discard prior disjoint flag before measuring this block.
 if(ext)gl.getParameter(ext.GPU_DISJOINT_EXT);
 try{
 for(let i=0;i<30;i++){
 const q=ext?newQuery():null;
 const t=performance.now();
 if(q){queries.push(q);beginQuery(q);}
 const src=frame(ops,g,.003);
 if(q)endQuery();
 completeFrame(src);samples.push(performance.now()-t);checksums.push(Array.from(readback).join(','));
 }
 }catch(e){for(const q of queries)deleteQuery(q);throw e;}
 const gpu=await collectQueries(queries),e=errors();
 blocks.push({mode,samples,stats:stats(samples),gpuStatus:gpu.status,gpuSamples:gpu.samples,gpuStats:stats(gpu.samples),checksums:[...new Set(checksums)],warmupErrors,errors:e,pass:!warmupErrors.length&&!e.length&&!gl.isContextLost()});
 }
 const aggregate=mode=>{const b=blocks.filter(x=>x.mode===mode);return {cpu:stats(b.flatMap(x=>x.samples)),gpu:b.every(x=>x.gpuStatus==='ok'&&x.gpuSamples.length===30)?stats(b.flatMap(x=>x.gpuSamples)):null};};
 const checksums=[...new Set(blocks.flatMap(b=>b.checksums))];
 result.performance.push({name,draws:ops.length,swaps:groups.length,blocks,sequential:aggregate('sequential'),batched:aggregate('batched'),outputPixelMatches:checksums.length===1,pass:blocks.every(b=>b.pass)&&checksums.length===1});
 }
 result.complete=true;result.pass=(W!==64||H!==48||result.tests.length===10)&&result.tests.every(t=>t.pass)&&result.performance.every(t=>t.pass);
 }catch(e){result.error=String(e);}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);for(const [k,v] of resources.reverse())gl['delete'+k](v);}
 return result;
}
