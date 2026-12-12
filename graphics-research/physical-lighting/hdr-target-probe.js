// Independent capability experiment. No product imports or writes.
const extensions=['OES_texture_float','WEBGL_color_buffer_float','EXT_color_buffer_float','EXT_float_blend','OES_texture_half_float','EXT_color_buffer_half_float','OES_packed_depth_stencil'];
const physical=[1e-9,1e-6,1e-4,.01,.18,1,100,1e4,1e6,1e7];
export function runContext(canvas,version){
 const gl=canvas.getContext(version,{alpha:false,antialias:false,depth:true,stencil:true,preserveDrawingBuffer:true});
 if(!gl)return {version,available:false};
 const is2=version==='webgl2',ext=Object.fromEntries(extensions.map(n=>[n,gl.getExtension(n)]));
 const out={version,available:true,extensions:Object.fromEntries(Object.entries(ext).map(([k,v])=>[k,Boolean(v)])),supportedExtensions:gl.getSupportedExtensions(),renderer:gl.getParameter(gl.RENDERER),versionString:gl.getParameter(gl.VERSION),precision:gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision,maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),rows:[]};
 const drain=()=>{const a=[];for(let i=0;i<16;i++){const e=gl.getError();if(!e)break;a.push(e);}return a;};
 const resources=[];
 const own=(k,v)=>{if(!v)throw Error('allocation '+k);resources.push([k,v]);return v;};
 function program(vs,fs){
  const compile=(kind,s)=>{const sh=own('Shader',gl.createShader(kind));gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;};
  const p=own('Program',gl.createProgram());gl.attachShader(p,compile(gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;
 }
 try{
  const prefix=is2?'#version 300 es\n':'',vs=prefix+(is2?'in':'attribute')+' vec2 p;uniform float z;void main(){gl_Position=vec4(p,z,1.);}';
  const header=prefix+'precision highp float;'+(is2?'out vec4 pixel;':'');
  const color=is2?'pixel':'gl_FragColor',sample=is2?'texture':'texture2D';
  const solid=program(vs,header+'uniform vec4 c;void main(){'+color+'=c;}');
  // Relative error against expected value encoded in RGBA8; works even
  // when native float/half-float readPixels is unavailable.
  const inspect=program(vs,header+'uniform sampler2D t;uniform vec3 expected;void main(){vec3 v='+sample+'(t,vec2(.5)).rgb;vec3 e=abs(v-expected)/max(abs(expected),vec3(1.e-30));float m=max(e.r,max(e.g,e.b));float q=clamp(m,0.,1.)*65535.;float hi=floor(q/256.);float lo=floor(q-hi*256.+.5);if(lo>=256.){hi+=1.;lo=0.;}'+color+'=vec4(hi/255.,lo/255.,(m>=1.||!(m>=0.))?1.:0.,1.);}');
  const buffer=own('Buffer',gl.createBuffer());gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  function draw(p,z){gl.useProgram(p);const a=gl.getAttribLocation(p,'p');gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);gl.uniform1f(gl.getUniformLocation(p,'z'),z);gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(a);}
  function paint(c,z=0){gl.useProgram(solid);gl.uniform4fv(gl.getUniformLocation(solid,'c'),c);draw(solid,z);}
  const reset=()=>{for(const c of [gl.BLEND,gl.DEPTH_TEST,gl.STENCIL_TEST,gl.SCISSOR_TEST,gl.CULL_FACE,gl.DITHER])gl.disable(c);gl.colorMask(true,true,true,true);gl.depthMask(true);gl.stencilMask(255);gl.clearColor(0,0,0,1);gl.clearDepth(1);gl.clearStencil(0);};
  const make=(internal,type,depth)=>{
   const f=own('Framebuffer',gl.createFramebuffer()),t=own('Texture',gl.createTexture());
   gl.bindTexture(gl.TEXTURE_2D,t);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
   gl.texImage2D(gl.TEXTURE_2D,0,internal,4,4,0,gl.RGBA,type,null);
   gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
   if(depth){const d=own('Renderbuffer',gl.createRenderbuffer());gl.bindRenderbuffer(gl.RENDERBUFFER,d);gl.renderbufferStorage(gl.RENDERBUFFER,is2?gl.DEPTH24_STENCIL8:gl.DEPTH_STENCIL,4,4);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.RENDERBUFFER,d);}
   return {f,t,status:gl.checkFramebufferStatus(gl.FRAMEBUFFER),errors:drain()};
  };
  const rgba8=make(is2?gl.RGBA8:gl.RGBA,gl.UNSIGNED_BYTE,false);
  if(rgba8.status!==gl.FRAMEBUFFER_COMPLETE||rgba8.errors.length)throw Error('RGBA8 diagnostic target failed');
  function verify(t,expected){
   gl.bindFramebuffer(gl.FRAMEBUFFER,rgba8.f);reset();gl.viewport(0,0,4,4);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t.t);gl.useProgram(inspect);gl.uniform1i(gl.getUniformLocation(inspect,'t'),0);gl.uniform3fv(gl.getUniformLocation(inspect,'expected'),expected);draw(inspect,0);
   const b=new Uint8Array(4);gl.readPixels(2,2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,b);
   const errors=drain();return {relativeError:(b[0]*256+b[1])/65535,overflow:!!b[2],errors,pass:!b[2]&&b[3]===255&&!errors.length&&(b[0]*256+b[1])/65535<=.002};
  }
  const formats=[{name:'RGBA32F',internal:is2?gl.RGBA32F:gl.RGBA,type:gl.FLOAT,scales:[1,.003]},{name:'RGBA16F',internal:is2?gl.RGBA16F:gl.RGBA,type:is2?gl.HALF_FLOAT:ext.OES_texture_half_float?.HALF_FLOAT_OES,scales:[1,.003,.0001]}];
  for(const fmt of formats){
   const row={format:fmt.name,available:false,tests:[],range:[]};out.rows.push(row);
   if(fmt.type===undefined){row.error='texture type unavailable';continue;}
   try{
    drain();const target=make(fmt.internal,fmt.type,true);row.framebufferStatus=target.status;row.allocationErrors=target.errors;
    if(target.status!==gl.FRAMEBUFFER_COMPLETE||target.errors.length)continue;
    row.available=true;
    const begin=()=>{gl.bindFramebuffer(gl.FRAMEBUFFER,target.f);reset();gl.viewport(0,0,4,4);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);};
    const test=(name,expected,fn)=>{begin();fn();const drawErrors=drain();row.tests.push({name,...verify(target,expected),drawErrors});row.tests.at(-1).pass&&=!drawErrors.length;};
    test('opaque HDR',[2,4,8],()=>paint([2,4,8,1]));
    test('additive blend',[3,6,12],()=>{paint([2,4,8,1]);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);paint([2,4,8,.5]);});
    test('alpha blend',[3,5,7],()=>{paint([2,4,6,1]);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);paint([6,8,10,.25]);});
    test('depth rejection',[2,4,8],()=>{gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LESS);paint([2,4,8,1],-.5);paint([8,8,8,1],.5);});
    test('stencil mask',[2,4,8],()=>{gl.enable(gl.STENCIL_TEST);gl.stencilFunc(gl.ALWAYS,64,255);gl.stencilOp(gl.REPLACE,gl.REPLACE,gl.REPLACE);gl.colorMask(false,false,false,false);paint([1,1,1,1]);gl.colorMask(true,true,true,true);gl.stencilMask(0);gl.stencilFunc(gl.EQUAL,64,255);paint([2,4,8,1]);gl.stencilFunc(gl.EQUAL,128,255);paint([9,9,9,1]);});
    for(const scale of fmt.scales)for(const L of physical){const expected=[L*scale,L*scale*.5,L*scale*.25];begin();paint([...expected,1]);const drawErrors=drain();const result=verify(target,expected);row.range.push({scale,L,...result,drawErrors,pass:result.pass&&!drawErrors.length});}
    row.corePass=row.tests.every(t=>t.pass);
    row.rangePassByScale=fmt.scales.map(scale=>({scale,pass:row.range.filter(t=>t.scale===scale).every(t=>t.pass),passed:row.range.filter(t=>t.scale===scale&&t.pass).length,total:physical.length}));
   }catch(e){row.error=String(e);}
  }
 }catch(e){out.error=String(e);}finally{gl.bindFramebuffer(gl.FRAMEBUFFER,null);for(const [k,v] of resources.reverse())gl['delete'+k](v);}
 return out;
}
