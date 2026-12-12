// RGBA32F ping-pong experiment: no fixed-function blending.
export function compositeReference(dst,src,a,add){
 return dst.map((d,i)=>add?d+src[i]*a:d*(1-a)+src[i]*a);
}
export function runBlendProbe(canvas,version){
 const gl=canvas.getContext(version,{alpha:false,antialias:false,preserveDrawingBuffer:true});
 const result={version,available:!!gl,tests:[],complete:false};
 if(!gl)return result;
 const is2=version==='webgl2',resources=[];
 const own=(k,v)=>{if(!v)throw Error('allocation '+k);resources.push([k,v]);return v;};
 const errors=()=>{const a=[];for(let i=0;i<16;i++){const e=gl.getError();if(!e)break;a.push(e);}return a;};
 try{
  result.floatBlend=!!gl.getExtension('EXT_float_blend');
  if(!(is2?gl.getExtension('EXT_color_buffer_float'):gl.getExtension('OES_texture_float')&&gl.getExtension('WEBGL_color_buffer_float')))throw Error('Float render target unavailable');
  if(!gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision)throw Error('Fragment highp unavailable');
  const W=8,H=8;
  const prefix=is2?'#version 300 es\n':'',out=is2?'pixel':'gl_FragColor',tex=is2?'texture':'texture2D';
  const vs=prefix+(is2?'in':'attribute')+' vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  const header=prefix+'precision highp float;'+(is2?'out vec4 pixel;':'');
  function program(body){
   const compile=(type,s)=>{const sh=own('Shader',gl.createShader(type));gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;};
   const p=own('Program',gl.createProgram());gl.attachShader(p,compile(gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,header+body));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;
  }
  const seed=program('uniform vec3 rgb;void main(){'+out+'=vec4(rgb,1.);}');
  const blend=program('uniform sampler2D previous;uniform vec3 rgb;uniform float alpha,additive;uniform vec4 bounds;void main(){vec2 p=gl_FragCoord.xy;vec3 d='+tex+'(previous,p/vec2(8.,8.)).rgb;bool covered=p.x>=bounds.x&&p.y>=bounds.y&&p.x<bounds.z&&p.y<bounds.w;vec3 v=covered?(additive>.5?d+rgb*alpha:d*(1.-alpha)+rgb*alpha):d;'+out+'=vec4(v,1.);}');
  const inspect=program('uniform sampler2D source,reference;void main(){vec2 uv=gl_FragCoord.xy/vec2(8.,8.);vec3 v='+tex+'(source,uv).rgb,e='+tex+'(reference,uv).rgb;vec3 r=abs(v-e)/max(abs(e),vec3(1.e-30));float m=max(r.r,max(r.g,r.b));float q=floor(clamp(m,0.,1.)*65535.+.5);'+out+'=vec4(floor(q/256.)/255.,mod(q,256.)/255.,(m>=1.||!(m>=0.))?1.:0.,1.);}');
  const buf=own('Buffer',gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  function texture(float,data=null){
   const t=own('Texture',gl.createTexture());gl.bindTexture(gl.TEXTURE_2D,t);
   for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
   for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,is2?(float?gl.RGBA32F:gl.RGBA8):gl.RGBA,W,H,0,gl.RGBA,float?gl.FLOAT:gl.UNSIGNED_BYTE,data);return t;
  }
  function target(float){const t=texture(float),f=own('Framebuffer',gl.createFramebuffer());gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER),e=errors();if(status!==gl.FRAMEBUFFER_COMPLETE||e.length)throw Error('Framebuffer '+status+' / '+e);return {t,f};}
  const a=target(true),b=target(true),check=target(false),ref=texture(true);
  function draw(p,t,setup){gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);gl.viewport(0,0,W,H);for(const cap of [gl.BLEND,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.SCISSOR_TEST,gl.CULL_FACE,gl.DITHER])gl.disable(cap);gl.colorMask(true,true,true,true);gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,buf);const loc=gl.getAttribLocation(p,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);setup(n=>gl.getUniformLocation(p,n));gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(loc);}
  function bind(t,unit,loc){gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(loc,unit);}
  const full=[0,0,W,H],left=[0,0,5,H],right=[3,0,W,H];
  const layer=(rgb,alpha,additive,bounds=full)=>({rgb,alpha,additive,bounds});
  function test(name,base,layers,scale){
   errors();
   const initial=base.map(v=>v*scale);
   let src=a,dst=b;
   const expected=new Float32Array(W*H*4);for(let i=0;i<W*H;i++)expected.set([...initial,1],i*4);
   const begin=performance.now();
   draw(seed,src,u=>gl.uniform3fv(u('rgb'),initial));
   for(const l of layers){
    const rgb=l.rgb.map(v=>v*scale);
    draw(blend,dst,u=>{bind(src.t,0,u('previous'));gl.uniform3fv(u('rgb'),rgb);gl.uniform1f(u('alpha'),l.alpha);gl.uniform1f(u('additive'),l.additive?1:0);gl.uniform4fv(u('bounds'),l.bounds);});
    [src,dst]=[dst,src];
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     const [x0,y0,x1,y1]=l.bounds;if(x+.5<x0||x+.5>=x1||y+.5<y0||y+.5>=y1)continue;
     const i=(y*W+x)*4;expected.set(compositeReference(Array.from(expected.subarray(i,i+3)),rgb,l.alpha,l.additive),i);
    }
   }
   const submitMs=performance.now()-begin,drawErrors=errors();
   gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,ref);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.FLOAT,expected);
   draw(inspect,check,u=>{bind(src.t,0,u('source'));bind(ref,1,u('reference'));});
   const bytes=new Uint8Array(W*H*4);const mark=performance.now();gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,bytes);const readMs=performance.now()-mark;
   let maxRelativeError=0,bad=0;for(let i=0;i<bytes.length;i+=4){const e=(bytes[i]*256+bytes[i+1])/65535;maxRelativeError=Math.max(maxRelativeError,e);if(e>.002||bytes[i+2]||bytes[i+3]!==255)bad++;}
   const readErrors=errors();
   result.tests.push({name,scale,passes:layers.length,pixels:W*H,bad,maxRelativeError,drawErrors,readErrors,submitMs,readMs,pass:!bad&&!drawErrors.length&&!readErrors.length});
  }
  for(const scale of [1,.003]){
   for(const L of [1e-9,1e-6,1e-4,.01,1,100,1e4,1e7]){
    test('add '+L,[L,L*.5,L*.25],[layer([L*.5,L*.25,L],.75,true)],scale);
    test('alpha '+L,[L,L*.5,L*.25],[layer([L*.5,L*.25,L],.25,false)],scale);
   }
   test('zero and extremes',[0,1e-9,1e7],[layer([1e-9,0,1e6],1,true)],scale);
   test('overlapping alpha ordered',[1,2,3],[layer([10,1,2],.25,false,left),layer([2,10,1],.75,false,right)],scale);
   test('overlapping alpha reversed',[1,2,3],[layer([2,10,1],.75,false,right),layer([10,1,2],.25,false,left)],scale);
   test('mixed partial coverage',[1e-9,1,1e7],[layer([1e-8,2,1e6],.5,true,left),layer([1e-7,4,1e5],.25,false,right),layer([1e-8,1,1e6],.5,true,[2,2,6,6])],scale);
   test('64 repeated additions',[1e-6,1,1e6],Array.from({length:64},()=>layer([1e-7,.1,1e5],.5,true)),scale);
  }
  result.complete=true;result.pass=result.tests.length===42&&result.tests.every(t=>t.pass);
 }catch(e){result.error=String(e);}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);for(const [k,v] of resources.reverse())gl['delete'+k](v);}
 return result;
}
