// Independent rasterized mesh experiment. Shared depth/stencil across float targets.
// Each composited draw is a single non-self-overlapping quad (two triangles).
export function runBlendProbe(canvas,version){
 const gl=canvas.getContext(version,{alpha:false,antialias:false,preserveDrawingBuffer:true});
 const result={version,available:!!gl,tests:[],complete:false};if(!gl)return result;
 const is2=version==='webgl2',resources=[],W=64,H=48;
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
 const uv='gl_FragCoord.xy/vec2(64.,48.)';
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
 const opaque=(rect,z,rgb)=>({kind:'opaque',rect,z,rgb});
 const layer=(rect,z,rgb,alpha,additive=false,mask=null)=>({kind:'layer',rect,z,rgb,alpha,additive,mask});
 const stamp=(rect,z)=>({kind:'stamp',rect,z});
 const clearMask=()=>({kind:'clearMask'});
 const tests=[
 ['depth before composition',[opaque([16,12,48,36],-.4,[2,4,8]),layer(full,.4,[10,20,40],.5)]],
 ['depth after swap',[opaque([16,12,48,36],-.4,[2,4,8]),layer(full,.4,[10,20,40],.5),opaque([8,8,56,40],.2,[1,3,5])]],
 ['alpha depth read only',[layer(full,-.6,[4,8,16],.5),layer([8,8,56,40],.4,[8,4,2],.25)]],
 ['ordered transparent meshes',[layer([0,0,40,48],.5,[10,1,2],.25),layer([24,0,64,48],-.5,[2,10,1],.75)]],
 ['reversed transparent meshes',[layer([24,0,64,48],-.5,[2,10,1],.75),layer([0,0,40,48],.5,[10,1,2],.25)]],
 ['stencil survives swap',[stamp([8,8,40,40],0),layer(full,0,[1,3,9],.5,false,1),layer(full,0,[4,2,1],.5,true,0)]],
 ['depth tested stencil',[opaque([16,12,48,36],-.4,[2,4,8]),stamp([8,8,56,40],.3),layer(full,-.6,[1,5,9],.5,false,1)]],
 ['stencil clear after swap',[stamp([8,8,40,40],0),layer(full,0,[1,3,9],.5,false,1),clearMask(),layer(full,0,[4,2,1],.5,true,0)]],
 ['mixed HDR',[opaque([16,12,48,36],-.2,[1e-9,1,1e7]),layer([0,0,40,48],.4,[1e-8,3,1e6],.5,true),stamp([8,8,56,40],-.6),layer([24,0,64,48],-.5,[1e-7,4,1e5],.25,false,1)]]
 ];
 for(const scale of [1,.003])for(const [name,ops] of tests){
 errors();let src=a,dst=b;
 const bg=[1e-9,1,1e4].map(v=>v*scale);
 const cpu=new Float32Array(W*H*4),depth=new Float32Array(W*H).fill(1),stencil=new Uint8Array(W*H);
 for(let i=0;i<W*H;i++)cpu.set([...bg,1],i*4);
 reset();gl.bindFramebuffer(gl.FRAMEBUFFER,src.f);gl.clearColor(0,0,0,1);gl.clearDepth(1);gl.clearStencil(0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);draw(solid,src,full,0,u=>gl.uniform3fv(u('rgb'),bg));
 const start=performance.now();let swaps=0;
 for(const op of ops){
 reset();const rgb=op.rgb?.map(v=>v*scale);
 if(op.kind==='clearMask'){gl.bindFramebuffer(gl.FRAMEBUFFER,src.f);gl.clearStencil(0);gl.clear(gl.STENCIL_BUFFER_BIT);stencil.fill(0);continue;}
 if(op.kind==='layer'){
 // Copy color only. Both FBOs attach the same depth/stencil renderbuffer.
 gl.depthMask(false);gl.stencilMask(0);
 draw(copy,dst,full,0,u=>bind(src.t,0,u('previous')));
 gl.enable(gl.DEPTH_TEST);
 if(op.mask!==null){gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.EQUAL,op.mask,255);}
 draw(blend,dst,op.rect,op.z,u=>{bind(src.t,0,u('previous'));gl.uniform3fv(u('rgb'),rgb);gl.uniform1f(u('alpha'),op.alpha);gl.uniform1f(u('additive'),op.additive?1:0);});
 [src,dst]=[dst,src];swaps++;
 }else if(op.kind==='opaque'){
 gl.enable(gl.DEPTH_TEST);draw(solid,src,op.rect,op.z,u=>gl.uniform3fv(u('rgb'),rgb));
 }else{
 gl.enable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);gl.colorMask(false,false,false,false);
 draw(solid,src,op.rect,op.z,u=>gl.uniform3fv(u('rgb'),[0,0,0]));
 }
 const [x0,y0,x1,y1]=op.rect,z=(op.z+1)/2;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=y*W+x;if(z>=depth[i])continue;if(op.kind==='stamp'){stencil[i]=1;continue;}if(op.kind==='layer'&&op.mask!==null&&stencil[i]!==op.mask)continue;for(let k=0;k<3;k++){const j=i*4+k;cpu[j]=op.kind==='opaque'?rgb[k]:op.additive?cpu[j]+rgb[k]*op.alpha:cpu[j]*(1-op.alpha)+rgb[k]*op.alpha;}if(op.kind==='opaque')depth[i]=z;}
 }
 const submitMs=performance.now()-start,drawErrors=errors();
 reset();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ref);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.FLOAT,cpu);
 draw(inspect,check,full,0,u=>{bind(src.t,0,u('source'));bind(ref,1,u('reference'));});
 const bytes=new Uint8Array(W*H*4),mark=performance.now();gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,bytes);const readMs=performance.now()-mark,readErrors=errors();
 let bad=0,maxRelativeError=0;for(let i=0;i<bytes.length;i+=4){const e=(bytes[i]*256+bytes[i+1])/65535;maxRelativeError=Math.max(maxRelativeError,e);if(e>.002||bytes[i+2]||bytes[i+3]!==255)bad++;}
 result.tests.push({name,scale,swaps,pixels:W*H,bad,maxRelativeError,drawErrors,readErrors,submitMs,readMs,pass:!bad&&!drawErrors.length&&!readErrors.length});
 }
 result.complete=true;result.pass=result.tests.length===18&&result.tests.every(t=>t.pass);
 }catch(e){result.error=String(e);}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);for(const [k,v] of resources.reverse())gl['delete'+k](v);}
 return result;
}
