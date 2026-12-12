import {adaptationWhite,toneV3} from './observer-model-v3.js?v=1';
export function createHdrProbe(canvas){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
 if(!gl||!gl.getExtension('OES_texture_float'))throw Error('WebGL1 float texture unavailable');
 const precision=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT);
 if(!precision||!precision.precision)throw Error('Fragment highp unavailable');
 const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
 const vs=shader(gl.VERTEX_SHADER,'attribute vec2 p; varying vec2 uv; void main(){gl_Position=vec4(p,0.,1.);uv=p*.5+.5;}');
 const fs=shader(gl.FRAGMENT_SHADER,`precision highp float;
 varying vec2 uv; uniform sampler2D hdr; uniform vec3 factors; uniform float gain,cone;
 float Y(vec3 v){return dot(v,vec3(.2126,.7152,.0722));}
 float srgb(float x){return x<=.0031308?12.92*x:1.055*pow(x,1./2.4)-.055;}
 void main(){vec3 rgb=texture2D(hdr,uv).rgb;float l=Y(rgb);
 vec3 x=max(vec3(0.),(vec3(l)+(rgb-vec3(l))*cone)*factors*gain);
 float y=Y(x),p=pow(y,.8),mapped=p/(1.+p),scale=y>0.?mapped/y:0.;
 vec3 z=x*scale;float peak=max(z.r,max(z.g,z.b));
 float sat=peak>1.?clamp((1.-mapped)/(peak-mapped),0.,1.):1.;
 z=clamp(vec3(mapped)+(z-vec3(mapped))*sat,0.,1.);
 gl_FragColor=vec4(srgb(z.r),srgb(z.g),srgb(z.b),1.);}`);
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 const u=Object.fromEntries(['hdr','factors','gain','cone'].map(k=>[k,gl.getUniformLocation(program,k)]));gl.uniform1i(u.hdr,0);gl.disable(gl.DITHER);gl.disable(gl.BLEND);
 function compare(s,state=s.state){
 const {width:w,height:h}=s;canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h);
 const input=new Float32Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=(y*w+x)*3,b=((h-1-y)*w+x)*4;input.set(s.pixels.subarray(a,a+3),b);input[b+3]=1}
 const cpu=new Uint8ClampedArray(w*h*4);let t=performance.now();for(let i=0;i<w*h;i++)cpu.set([...toneV3(Array.from(s.pixels.subarray(i*3,i*3+3)),state,s.white),255],i*4);const cpuMs=performance.now()-t;
 t=performance.now();gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.FLOAT,input);gl.uniform3fv(u.factors,adaptationWhite(s.white,state.cone));gl.uniform1f(u.gain,state.gain);gl.uniform1f(u.cone,state.cone);gl.drawArrays(gl.TRIANGLES,0,3);const submitMs=performance.now()-t;
 const raw=new Uint8Array(w*h*4);t=performance.now();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,raw);const readMs=performance.now()-t;const err=gl.getError();if(err!==gl.NO_ERROR)throw Error('GL error '+err);
 let maxDelta=0,bad=0,exact=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let d=0;for(let k=0;k<3;k++)d=Math.max(d,Math.abs(cpu[(y*w+x)*4+k]-raw[((h-1-y)*w+x)*4+k]));maxDelta=Math.max(maxDelta,d);if(d>2)bad++;if(d===0)exact++}
 return {cpu,stats:{pixels:w*h,maxDelta,bad,exact,pass:bad===0,cpuMs,submitMs,readMs}};
 }
 return {compare,precision:precision.precision,renderer:gl.getParameter(gl.RENDERER)};
}