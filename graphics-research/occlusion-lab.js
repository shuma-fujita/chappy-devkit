// Research imports the unchanged product shadow-volume pass at a fixed revision.
import {ShadowVolumePass} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@017111601ca5a63ab19f97de1f2d9236aa9612ed/engine/graphics/renderer/ShadowVolume.js';
const $=id=>document.getElementById(id), canvas=$('view'), gl=canvas.getContext('webgl2',{antialias:false,depth:true,stencil:true,preserveDrawingBuffer:true});
if(!gl){$('progress').textContent='WebGL2 非対応';$('bench').disabled=true;$('stats').textContent='WebGL2 非対応';throw Error('WebGL2 required');}
const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};
const program=gl.createProgram();
gl.attachShader(program,shader(gl.VERTEX_SHADER,'#version 300 es\nlayout(location=0) in vec3 p; layout(location=1) in vec3 color; uniform vec3 eye,right,up,forward; uniform vec2 scale; out vec3 c; void main(){vec3 v=p-eye;float z=dot(v,forward);gl_Position=vec4(dot(v,right)*scale.x,dot(v,up)*scale.y,z-.2,z);c=color;}'));
gl.attachShader(program,shader(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float; in vec3 c; out vec4 pixel; void main(){pixel=vec4(c,1.);}'));
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
const uniforms=Object.fromEntries(['eye','right','up','forward','scale'].map(k=>[k,gl.getUniformLocation(program,k)]));
const shadows=new ShadowVolumePass(gl);
const overlay=gl.createProgram();
gl.attachShader(overlay,shader(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,1.,1.);}'));
gl.attachShader(overlay,shader(gl.FRAGMENT_SHADER,'#version 300 es\nprecision highp float; out vec4 pixel; void main(){pixel=vec4(0.,0.,0.,.45);}'));
gl.linkProgram(overlay);if(!gl.getProgramParameter(overlay,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(overlay));
let ground=null,groundBounds=null;
// Closed, outward-wound box surfaces, exactly matching the opaque city boxes.
function shadowBox(b){const p=corners(b),data=[];for(const f of faces)for(const i of [0,2,1,0,3,2])data.push(...p[f[i]]);return {positions:new Float32Array(data)};}
function lightDirection(pose){const a=(pose.sunAzimuth??110)*Math.PI/180,e=(pose.sunElevation??25)*Math.PI/180;return [Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)];}
// Same infinite-far projection as the main vertex shader, column-major.
function cameraMatrix(c){const r=c.right.map(x=>x*c.sx),u=c.up.map(x=>x*c.sy),f=c.forward;
 return new Float32Array([r[0],u[0],f[0],f[0],r[1],u[1],f[1],f[1],r[2],u[2],f[2],f[2],-dot(r,c.eye),-dot(u,c.eye),-dot(f,c.eye)-.2,-dot(f,c.eye)]);}
function drawShadows(casters,c,pose){const sample={shadowCasters:0,shadowDraws:0,drawVertices:0,shadowCacheHits:0,shadowCacheMisses:0};
 shadows.markVolumes(casters.map(g=>g.caster),cameraMatrix(c),{intensity:1,direction:lightDirection(pose)},0,sample);
 // Far-depth fullscreen overlay affects only geometry (depth < 1).
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.GREATER);gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.stencilMask(0);gl.stencilFunc(gl.EQUAL,64,64);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);gl.useProgram(overlay);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.disable(gl.STENCIL_TEST);gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LESS);gl.stencilMask(255);
 return sample;}
function drawColored(g){gl.bindBuffer(gl.ARRAY_BUFFER,g.buffer);for(let i=0;i<2;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);}gl.drawArrays(gl.TRIANGLES,0,g.count);}
function makeGround(b){const data=[];for(const p of [[b.x0,0,b.z0],[b.x1,0,b.z0],[b.x1,0,b.z1],[b.x0,0,b.z0],[b.x1,0,b.z1],[b.x0,0,b.z1]])data.push(...p,.70,.72,.66);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return {buffer,count:6};}
let objects=[],groups=[],tree=null,largeCandidates=[],occluders=[],pending=[],gpu=null,signature='',last=0,avg=0,bench=null;
const corners=b=>[b.x0,b.x1].flatMap(x=>[b.y0,b.y1].flatMap(y=>[b.z0,b.z1].map(z=>[x,y,z])));
const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]];
// Subdivide opaque walls; no artificial hidden geometry or extra draw calls.
function upload(boxes){const data=[];for(const b of boxes){const p=corners(b);faces.forEach((f,i)=>{const k=[.72,.85,.65,1,.8,.9][i],a=p[f[0]],u=p[f[1]].map((v,j)=>v-a[j]),v=p[f[3]].map((x,j)=>x-a[j]);const n=6;const point=(x,y)=>a.map((w,j)=>w+u[j]*x/n+v[j]*y/n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const q=[point(x,y),point(x+1,y),point(x+1,y+1),point(x,y+1)];const tint=b.color.map(w=>w*k*((i!==2&&i!==3&&(x+y)%3===0)?.87:1));for(const j of [0,1,2,0,2,3])data.push(...q[j],...tint);}});}const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return {buffer,count:data.length/6};}
function bounds(bs){return Object.fromEntries(['x','y','z'].flatMap(a=>[[a+'0',Math.min(...bs.map(b=>b[a+'0']))],[a+'1',Math.max(...bs.map(b=>b[a+'1']))]]));}
// Reproducible synthetic mixed city: separated lots, variable footprints and heights.
function rebuild(n=Number($('count').value),layout='mixed'){resetPolicy();for(const g of groups){gl.deleteBuffer(g.buffer);shadows.releaseGeometry(g.caster.geometry);}if(ground)gl.deleteBuffer(ground.buffer);objects=[];groups=[];const side=Math.ceil(Math.sqrt(n));
 let seed=71237;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<n;i++){const x=(i%side-Math.floor(side/2))*32,z=(Math.floor(i/side)-Math.floor(side/2))*32;
 const w=layout==='mixed'?8+rand()*20:12,d=layout==='mixed'?8+rand()*20:12,h=layout==='mixed'?6+rand()**2*65:8+i*73%29;
 const jx=layout==='mixed'?(rand()-.5)*(30-w):0,jz=layout==='mixed'?(rand()-.5)*(30-d):0;
 objects.push({x0:x+jx-w/2,x1:x+jx+w/2,y0:0,y1:h,z0:z+jz-d/2,z1:z+jz+d/2,color:[.43+(i%5)*.055,.48,.55]});}
 // Clear a street corridor and retain separate, opaque buildings on both sides.
 objects=objects.filter(b=>!(b.x0<18&&b.x1>0&&b.z0<115&&b.z1>-90));
 // Two staggered blocks, separated from the remaining lots and from each other.
 const special=[{x0:-24,x1:0,z0:23,z1:43,y0:0,y1:35,color:[.52,.62,.58]},{x0:18,x1:43,z0:49,z1:73,y0:0,y1:49,color:[.58,.54,.48]}];
 objects=objects.filter(b=>!special.some(q=>b.x0<q.x1&&b.x1>q.x0&&b.z0<q.z1&&b.z1>q.z0));objects.push(...special);
 occluders=objects.slice();
 for(const obj of objects)groups.push({...obj,...upload([obj]),caster:{geometry:shadowBox(obj),position:[0,0,0],visible:true,opacity:1},size:1,order:groups.length});
 const city=bounds(objects);ground=makeGround(city);groundBounds=city;tree=buildTree(groups);largeCandidates=occluders.filter(b=>Math.max(b.x1-b.x0,b.z1-b.z0)>=16&&b.y1-b.y0>=12);
}
// Static spatial hierarchy over actual draw groups; leaves retain existing buffers.
function buildTree(items){if(!items.length)return null;const b=bounds(items),size=items.reduce((s,g)=>s+g.size,0);if(items.length<=4)return {...b,size,items};const axis=b.x1-b.x0>=b.z1-b.z0?'x':'z',sorted=items.slice().sort((a,b)=>(a[axis+'0']+a[axis+'1'])-(b[axis+'0']+b[axis+'1'])),mid=sorted.length>>1;return {...b,size,children:[buildTree(sorted.slice(0,mid)),buildTree(sorted.slice(mid))]};}
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function camera(yaw,height,pose={}){const a=yaw*Math.PI/180,p=(pose.pitch??0)*Math.PI/180,eye=[pose.x??9,height,pose.z??9],forward=[Math.sin(a)*Math.cos(p),Math.sin(p),Math.cos(a)*Math.cos(p)],right=[Math.cos(a),0,-Math.sin(a)],up=[-Math.sin(a)*Math.sin(p),Math.cos(p),-Math.cos(a)*Math.sin(p)],sy=1/Math.tan(Math.PI/6),sx=sy/(canvas.width/canvas.height);return {eye,forward,right,up,sx,sy};}
function project(b,c){const p=corners(b).map(v=>{const d=v.map((x,i)=>x-c.eye[i]);return [dot(d,c.right)*c.sx,dot(d,c.up)*c.sy,dot(d,c.forward)];});if(p.every(v=>v[2]<=.1)||p.every(v=>v[0]<-v[2])||p.every(v=>v[0]>v[2])||p.every(v=>v[1]<-v[2])||p.every(v=>v[1]>v[2]))return null;if(p.some(v=>v[2]<=.1))return {near:true};return {x0:Math.min(...p.map(v=>v[0]/v[2])),x1:Math.max(...p.map(v=>v[0]/v[2])),y0:Math.min(...p.map(v=>v[1]/v[2])),y1:Math.max(...p.map(v=>v[1]/v[2])),z0:Math.min(...p.map(v=>v[2])),z1:Math.max(...p.map(v=>v[2]))};}
// A single planar opaque box face must cover the complete projected target.
// Strict depth separation and a pixel margin prevent false-positive culls.
function blockers(c,candidates=occluders){const out=[];for(const b of candidates){if(Math.hypot(Math.max(b.x0-c.eye[0],0,c.eye[0]-b.x1),Math.max(b.z0-c.eye[2],0,c.eye[2]-b.z1))>140)continue;const p=corners(b);for(const f of faces){const axis=[0,1,2].find(k=>f.every(j=>p[j][k]===p[f[0]][k]));const plane=p[f[0]][axis];if(c.eye[axis]>=b[['x','y','z'][axis]+'0']&&c.eye[axis]<=b[['x','y','z'][axis]+'1'])continue;if(Math.abs(plane-c.eye[axis])>Math.min(Math.abs(b[['x','y','z'][axis]+'0']-c.eye[axis]),Math.abs(b[['x','y','z'][axis]+'1']-c.eye[axis]))+1e-8)continue;const q=f.map(j=>{const d=p[j].map((v,k)=>v-c.eye[k]);const z=dot(d,c.forward);return [dot(d,c.right)*c.sx/z,dot(d,c.up)*c.sy/z,z];});if(q.some(v=>v[2]<=.1))continue;const z=Math.max(...q.map(v=>v[2]));if(z>140)continue;const area=q.reduce((s,v,i)=>s+v[0]*q[(i+1)%4][1]-v[1]*q[(i+1)%4][0],0);if(Math.abs(area)<.004)continue;out.push({q,z,sign:Math.sign(area),area:Math.abs(area)});}}return out.sort((a,b)=>b.area-a.area).slice(0,32);}
function hidden(p,bs){if(p.near)return false;const m=4/Math.min(canvas.width,canvas.height);return bs.some(b=>b.z<p.z0-.01&&[[p.x0-m,p.y0-m],[p.x0-m,p.y1+m],[p.x1+m,p.y0-m],[p.x1+m,p.y1+m]].every(v=>b.q.every((a,i)=>{const d=b.q[(i+1)%4];return b.sign*((d[0]-a[0])*(v[1]-a[1])-(d[1]-a[1])*(v[0]-a[0]))>0;})));}
// Conservative software depth grid: a cell is covered only if all four
// corners are inside one opaque face. Store its farthest depth, not nearest.

function insideFace(v,b){return b.q.every((a,i)=>{const d=b.q[(i+1)%4];return b.sign*((d[0]-a[0])*(v[1]-a[1])-(d[1]-a[1])*(v[0]-a[0]))>1e-8;});}
function depthGrid(bs,GRID){const data=new Float32Array(GRID*GRID);data.fill(Infinity);const step=2/GRID;
 for(const b of bs){const xs=b.q.map(v=>v[0]),ys=b.q.map(v=>v[1]);const x0=Math.max(0,Math.floor((Math.min(...xs)+1)/step)),x1=Math.min(GRID-1,Math.floor((Math.max(...xs)+1)/step)),y0=Math.max(0,Math.floor((Math.min(...ys)+1)/step)),y1=Math.min(GRID-1,Math.floor((Math.max(...ys)+1)/step));
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const a=-1+x*step,c=-1+y*step;if([[a,c],[a+step,c],[a,c+step],[a+step,c+step]].every(v=>insideFace(v,b)))data[y*GRID+x]=Math.min(data[y*GRID+x],b.z+.001);}
 }return data;}
function gridHidden(p,data,GRID){if(p.near)return false;const step=2/GRID,m=4/Math.min(canvas.width,canvas.height),x0=Math.max(0,Math.floor((p.x0-m+1)/step)),x1=Math.min(GRID-1,Math.floor((p.x1+m+1)/step)),y0=Math.max(0,Math.floor((p.y0-m+1)/step)),y1=Math.min(GRID-1,Math.floor((p.y1+m+1)/step));if(x0>x1||y0>y1)return false;for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(!(data[y*GRID+x]<p.z0-.01))return false;return true;}
// Adaptive heuristic: cheaply inspect large nearby opaque boxes only. A false
// negative merely disables optimization; a positive still requires conservative grid tests.
// Rank nearby genuine opaque boxes by projected coverage. Multiple candidates
// may cover distinct cells. No box union is ever treated as opaque.
function adaptiveCandidates(c){const out=[];for(const b of largeCandidates){
 if(Math.max(b.x0-c.eye[0],0,c.eye[0]-b.x1)>100||Math.max(b.z0-c.eye[2],0,c.eye[2]-b.z1)>100)continue;
 const p=project(b,c);if(!p||p.near||p.z0>100)continue;
 const coverage=Math.max(0,Math.min(1,p.x1)-Math.max(-1,p.x0))*Math.max(0,Math.min(1,p.y1)-Math.max(-1,p.y0))/4;
 if(coverage>=.025)out.push({b,coverage});
 }out.sort((a,b)=>b.coverage-a.coverage);const top=out.slice(0,8);
 return top.reduce((sum,v)=>sum+v.coverage,0)>=.15?top.map(v=>v.b):[];
}
// Estimate useful occlusion from a bounded sample of spatial nodes behind real faces.
// The estimate affects optimization only; it never authorizes dropping geometry.
function autoGrid(c){
 const candidates=adaptiveCandidates(c);if(!candidates.length)return {resolution:0,faces:[],probes:0,score:0};
 const bs=blockers(c,candidates);if(!bs.length)return {resolution:0,faces:[],probes:0,score:0};
 const sample=[];let probes=0;
 function scan(node){if(!node||probes>=96)return;probes++;const p=project(node,c);if(!p)return;
 if(node.children&&node.size>32){for(const child of node.children)scan(child);return;}
 if(!p.near)sample.push({p,size:node.size});}
 scan(tree);
 // Test coarse screen samples against real face polygons at a strictly closer depth.
 // A node's screen area alone is not evidence of useful occlusion.
 let scores=[0,0,0],total=0;
 for(const {p,size} of sample){
 const x0=Math.max(-1,p.x0),x1=Math.min(1,p.x1),y0=Math.max(-1,p.y0),y1=Math.min(1,p.y1);
 if(x1<=x0||y1<=y0)continue;
 total+=size;
 const closer=bs.filter(b=>b.z<p.z0-.01);if(!closer.length)continue;
 for(let k=0;k<3;k++){
 const grid=[8,16,32][k],step=2/grid;
 const x=(x0+x1)/2,y=(y0+y1)/2,ix=Math.min(grid-1,Math.max(0,Math.floor((x+1)/step))),iy=Math.min(grid-1,Math.max(0,Math.floor((y+1)/step)));
 const a=-1+ix*step,d=-1+iy*step;
 if(closer.some(b=>[[a,d],[a+step,d],[a,d+step],[a+step,d+step]].every(v=>insideFace(v,b))))scores[k]+=size;
 }}
 // Cost penalty is a provisional research heuristic, not measured GPU time.
 const utility=scores.map((v,i)=>v-[12,30,70][i]);let best=0;for(let i=1;i<3;i++)if(utility[i]>utility[best])best=i;
 const resolution=total&&utility[best]>0&&scores[best]>=total*.08?[8,16,32][best]:0;
 return {resolution,faces:resolution?bs:[],probes,score:scores[best]??0};
}
// Only the choice of grid resolution is reused. Faces, depth and visible
// objects are rebuilt using the current camera every frame. A stale choice
// can cost performance, but cannot authorize a stale visibility result.
const POLICY_INTERVAL=10;
let policy={remaining:0,resolution:0};
function resetPolicy(){policy={remaining:0,resolution:0};resetShadowPolicy();}
function intervalDecision(c){
 if(policy.remaining<=0){const d=autoGrid(c);policy={remaining:POLICY_INTERVAL-1,resolution:d.resolution};return {...d,updated:1};}
 policy.remaining--;
 const resolution=policy.resolution;
 const candidates=resolution?adaptiveCandidates(c):[];
 return {resolution,faces:candidates.length?blockers(c,candidates):[],probes:0,score:0,updated:0};
}
// Exact extrusion length of the pinned Engine ShadowVolumePass.
// A convex box swept along the shadow direction is a superset of the
// actual volume triangles. Reject only if wholly outside ONE clip plane.
// In particular, never reject a caster simply because its source is hidden.
const SHADOW_EXTRUSION=100000;
// Receiver-aware research: project actual potentially visible receivers onto
// a plane perpendicular to the light. Extrusion does not change this projection.
// Ground is clipped against the camera frustum, not assumed infinite.
function receiverPlanes(c,visible,d,normals){
 const a=Math.atan2(d[0],d[2]),r=[Math.cos(a),0,-Math.sin(a)],u=[-d[1]*Math.sin(a),Math.hypot(d[0],d[2]),-d[1]*Math.cos(a)];
 const axes=[r,u],lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
 function add(p){for(let i=0;i<2;i++){const v=dot(axes[i],p);lo[i]=Math.min(lo[i],v);hi[i]=Math.max(hi[i],v);}}
 for(const b of visible)for(const p of corners(b))add(p);
 const b=groundBounds;
 let poly=[[b.x0,0,b.z0],[b.x1,0,b.z0],[b.x1,0,b.z1],[b.x0,0,b.z1]];
 for(let i=0;i<normals.length;i++){const n=normals[i],offset=-dot(n,c.eye)-(i===0?.1:0)+1;
  const next=[];for(let j=0;j<poly.length;j++){const p=poly[j],q=poly[(j+1)%poly.length],v=dot(n,p)+offset,w=dot(n,q)+offset;
   if(v>=0)next.push(p);if((v>=0)!==(w>=0)){const t=v/(v-w);next.push(p.map((x,k)=>x+(q[k]-x)*t));}}
  poly=next;
 }
 for(const p of poly)add(p);
 if(!lo.every(Number.isFinite))return [];
 return axes.flatMap((n,i)=>[{n,offset:-lo[i]+2},{n:n.map(v=>-v),offset:hi[i]+2}]);
}
function shadowSelection(c,pose,receivers=null){
 const d=lightDirection(pose),shift=d.map(v=>-v*SHADOW_EXTRUSION);
 const r=c.right.map(v=>v*c.sx),u=c.up.map(v=>v*c.sy),f=c.forward;
 const normals=[f,r.map((v,i)=>f[i]+v),r.map((v,i)=>f[i]-v),u.map((v,i)=>f[i]+v),u.map((v,i)=>f[i]-v)];
 const planes=normals.map((n,i)=>({n,offset:-dot(n,c.eye)-(i===0?.1:0)+Math.max(0,dot(n,shift))}));
 const receiver=receivers?receiverPlanes(c,receivers,d,normals):[];
 let checks=0,rejected=0,receiverRejected=0,intervalRejected=0;const casters=[];
 function visit(b){checks++;
  for(const {n,offset} of planes){
   const max=offset+n[0]*(n[0]>=0?b.x1:b.x0)+n[1]*(n[1]>=0?b.y1:b.y0)+n[2]*(n[2]>=0?b.z1:b.z0);
   // Generous world-space rounding allowance for float32 shader extrusion.
   if(max < -1){rejected+=b.size;return;}
  }
  if(receivers){
   // Each plane gives a necessary interval of extrusion parameter t.
   // Empty intersection proves even the complete swept box misses the frustum.
   let low=0,high=1;
   for(let i=0;i<normals.length;i++){const n=normals[i],slope=dot(n,shift),v=-dot(n,c.eye)-(i===0?.1:0)+1+n[0]*(n[0]>=0?b.x1:b.x0)+n[1]*(n[1]>=0?b.y1:b.y0)+n[2]*(n[2]>=0?b.z1:b.z0);
    if(slope>0)low=Math.max(low,-v/slope);else if(slope<0)high=Math.min(high,-v/slope);
   }
   if(low>high+1e-9){rejected+=b.size;intervalRejected+=b.size;return;}
   for(const {n,offset} of receiver){const max=offset+n[0]*(n[0]>=0?b.x1:b.x0)+n[1]*(n[1]>=0?b.y1:b.y0)+n[2]*(n[2]>=0?b.z1:b.z0);if(max < -1){rejected+=b.size;receiverRejected+=b.size;return;}}
  }
  if(b.children){for(const child of b.children)visit(child);}
  else if(b.items){for(const item of b.items)visit(item);}
  else casters.push(b);
 }
 if(tree)visit(tree);casters.sort((a,b)=>a.order-b.order);
 return {casters,checks,rejected,receiverRejected,intervalRejected};
}
// Same conservative bounds as v14, but avoid per-node vector allocation,
// repeated plane products and eight-corner projection of every receiver.
function support(b,n){return n[0]*(n[0]>=0?b.x1:b.x0)+n[1]*(n[1]>=0?b.y1:b.y0)+n[2]*(n[2]>=0?b.z1:b.z0);}
function fastReceiverPlanes(c,visible,d,normals){
 const a=Math.atan2(d[0],d[2]),r=[Math.cos(a),0,-Math.sin(a)],u=[-d[1]*Math.sin(a),Math.hypot(d[0],d[2]),-d[1]*Math.cos(a)];
 const axes=[r,u],negative=axes.map(n=>n.map(v=>-v)),lo=[Infinity,Infinity],hi=[-Infinity,-Infinity];
 for(const b of visible)for(let i=0;i<2;i++){lo[i]=Math.min(lo[i],-support(b,negative[i]));hi[i]=Math.max(hi[i],support(b,axes[i]));}
 const b=groundBounds;let poly=[[b.x0,0,b.z0],[b.x1,0,b.z0],[b.x1,0,b.z1],[b.x0,0,b.z1]];
 for(let i=0;i<normals.length;i++){const n=normals[i],offset=-dot(n,c.eye)-(i===0?.1:0)+1,next=[];
  for(let j=0;j<poly.length;j++){const p=poly[j],q=poly[(j+1)%poly.length],v=dot(n,p)+offset,w=dot(n,q)+offset;
   if(v>=0)next.push(p);if((v>=0)!==(w>=0)){const t=v/(v-w);next.push(p.map((x,k)=>x+(q[k]-x)*t));}}
  poly=next;
 }
 for(const p of poly)for(let i=0;i<2;i++){const v=dot(axes[i],p);lo[i]=Math.min(lo[i],v);hi[i]=Math.max(hi[i],v);}
 if(!lo.every(Number.isFinite))return [];
 return axes.flatMap((n,i)=>[{n,offset:-lo[i]+2},{n:negative[i],offset:hi[i]+2}]);
}
function fastShadowSelection(c,pose,visible,detail){
 const d=lightDirection(pose),shift=d.map(v=>-v*SHADOW_EXTRUSION),r=c.right.map(v=>v*c.sx),u=c.up.map(v=>v*c.sy),f=c.forward;
 const normals=[f,r.map((v,i)=>f[i]+v),r.map((v,i)=>f[i]-v),u.map((v,i)=>f[i]+v),u.map((v,i)=>f[i]-v)];
 const planes=normals.map((n,i)=>{const slope=dot(n,shift),offset=-dot(n,c.eye)-(i===0?.1:0)+1;return {n,slope,offset,inv:slope===0?0:1/slope};});
 const receiver=detail?fastReceiverPlanes(c,visible,d,normals):[];
 let checks=0,rejected=0,receiverRejected=0,intervalRejected=0;const casters=[];
 function visit(b){checks++;let low=0,high=1;
  for(let i=0;i<planes.length;i++){const p=planes[i],v=p.offset+support(b,p.n);
   if(v+Math.max(0,p.slope)<0){rejected+=b.size;return;}
   if(detail){if(p.slope>0)low=Math.max(low,-v*p.inv);else if(p.slope<0)high=Math.min(high,-v*p.inv);}
  }
  if(detail){if(low>high+1e-9){rejected+=b.size;intervalRejected+=b.size;return;}
   for(let i=0;i<receiver.length;i++){const p=receiver[i];if(p.offset+support(b,p.n)<-1){rejected+=b.size;receiverRejected+=b.size;return;}}}
  if(b.children){for(const child of b.children)visit(child);}else if(b.items){for(const item of b.items)visit(item);}else casters.push(b);
 }
 if(tree)visit(tree);casters.sort((a,b)=>a.order-b.order);
 return {casters,checks,rejected,receiverRejected,intervalRejected};
}
// Exact state cache, including ordered receiver identity. No reuse across
// changed poses, light directions, world rebuilds or different visible lists.
let shadowMemo=null,shadowPolicy={frame:0,choice:2,scores:[null,null,null]};
function resetShadowPolicy(){shadowMemo=null;shadowPolicy={frame:0,choice:2,scores:[null,null,null]};}
function chooseShadow(c,pose,visible,adaptive){
 const key=[...c.eye,...c.forward,...c.right,...c.up,c.sx,c.sy, ...lightDirection(pose)].join(',');
 if((!adaptive||shadowPolicy.frame>=4)&&shadowMemo&&shadowMemo.tree===tree&&shadowMemo.key===key&&shadowMemo.adaptive===adaptive&&shadowMemo.visible.length===visible.length&&visible.every((g,i)=>g===shadowMemo.visible[i])){
  return {...shadowMemo.result,checks:0,cacheHit:1,updated:0};
 }
 let choice=2,updated=0;
 if(adaptive){
  const p=shadowPolicy,step=p.frame++%30;
  // Periodic exploration; only selection mode persists, not visibility.
  if(step<3){choice=step;updated=1;}else if(step===3){p.choice=p.scores.reduce((best,v,i)=>v!==null&&(p.scores[best]===null||v<p.scores[best])?i:best,2);choice=p.choice;updated=1;}else choice=p.choice;
 }
 const start=performance.now(),result=choice===0?{casters:groups,checks:0,rejected:0,receiverRejected:0,intervalRejected:0}:fastShadowSelection(c,pose,visible,choice===2);
 const selectMs=performance.now()-start;
 // Provisional CPU + submitted-caster proxy, not measured GPU cost.
 if(adaptive){const p=shadowPolicy;const score=selectMs+result.casters.length*.002;const prev=p.scores[choice];p.scores[choice]=prev===null?score:prev*.8+score*.2;}
 const out={...result,choice,cacheHit:0,updated};shadowMemo={tree,key,adaptive,visible:visible.slice(),result:out};return out;
}
function render(mode,yaw,height,timing=true,pose={}){const coupled=mode==='shadow-coupled',receiverCull=mode==='shadow-receiver-cull',fastCull=mode==='shadow-fast-cull',adaptiveShadow=mode==='shadow-auto',volumeCull=mode==='shadow-volume-cull'||receiverCull||fastCull||adaptiveShadow;if(coupled||volumeCull||mode==='shadow-separated')mode='auto-interval';let resolution=Number(mode.split('-')[1])||32;if(mode.startsWith('adaptive-'))mode='adaptive';const start=performance.now(),c=camera(yaw,height,pose),hierarchical=['tree','frustum-tree','adaptive','auto','auto-interval'].includes(mode);const decision=mode==='auto'?{...autoGrid(c),updated:1}:mode==='auto-interval'?intervalDecision(c):null;if(decision)resolution=decision.resolution;const candidates=mode==='adaptive'?adaptiveCandidates(c):null,bs=decision?decision.faces:mode==='adaptive'?(candidates.length?blockers(c,candidates):[]):(['on','grid','tree'].includes(mode)?blockers(c):[]),depth=(mode==='grid'||mode==='tree'||((mode==='adaptive'||mode==='auto'||mode==='auto-interval')&&bs.length&&resolution))?depthGrid(bs,resolution):null,visible=[];let frustum=0,culled=0,checks=0;
function visit(g){checks++;const p=project(g,c);if(!p){frustum+=g.size;return;}if((mode==='on'&&hidden(p,bs))||(depth&&gridHidden(p,depth,resolution))){culled+=g.size;return;}if(g.children){for(const child of g.children)visit(child);}else if(g.items){for(const item of g.items)visit(item);}else visible.push(g);}
if(hierarchical){if(tree)visit(tree);}else for(const g of groups)visit(g);
// Preserve baseline draw ordering for equal-depth fragments.
if(hierarchical)visible.sort((a,b)=>a.order-b.order);
const selectStart=performance.now(),selection=(fastCull||adaptiveShadow)?chooseShadow(c,pose,visible,adaptiveShadow):volumeCull?shadowSelection(c,pose,receiverCull?visible:null):null,shadowSelectMs=performance.now()-selectStart;const cpu=performance.now()-start;const casters=selection?selection.casters:coupled?visible:groups;let q=null;
if(timing&&ext&&pending.length<4){q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);}
gl.disable(gl.STENCIL_TEST);gl.disable(gl.BLEND);gl.depthMask(true);gl.depthFunc(gl.LESS);gl.stencilMask(255);gl.clearStencil(0);
gl.useProgram(program);gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.71,.83,.9,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);for(const k of ['eye','right','up','forward'])gl.uniform3fv(uniforms[k],c[k]);gl.uniform2f(uniforms.scale,c.sx,c.sy);drawColored(ground);
let vertices=0;for(const g of visible){drawColored(g);vertices+=g.count;}
const shadowStart=performance.now(),shadowSample=drawShadows(casters,c,pose),shadowSubmit=performance.now()-shadowStart;
if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({q,mode,run:bench?.id,phase:bench?.phase,measured:!!bench&&bench.frames>=WARM});}
return {cpu,submit:performance.now()-start,shadowSelectMs,shadowChoice:selection?.choice??(receiverCull?2:volumeCull?1:0),shadowSelectionCacheHit:selection?.cacheHit??0,shadowPolicyUpdate:selection?.updated??0,shadowChecks:selection?.checks??0,shadowRejected:selection?.rejected??0,receiverRejected:selection?.receiverRejected??0,intervalRejected:selection?.intervalRejected??0,shadowSubmit,shadowDraws:shadowSample.shadowDraws,shadowVertices:shadowSample.drawVertices,shadowCasters:shadowSample.shadowCasters,shadowCacheHits:shadowSample.shadowCacheHits,shadowCacheMisses:shadowSample.shadowCacheMisses,totalDraws:visible.length+shadowSample.shadowDraws+2,frustum,prunedBuildings:culled,gridActive:depth?1:0,gridResolution:depth?resolution:0,decisionUpdates:decision?.updated??0,decisionProbes:decision?.probes??0,decisionScore:decision?.score??0,checks,draws:visible.length,vertices};}
function poll(){if(!ext)return;const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT);if(disjoint){for(const p of pending)gl.deleteQuery(p.q);pending=[];gpu=null;return;}while(pending.length&&gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE)){const p=pending.shift();gpu=gl.getQueryParameter(p.q,gl.QUERY_RESULT)/1e6;gl.deleteQuery(p.q);if(bench&&p.measured&&p.run===bench.id&&p.phase===bench.phase)bench.gpu.push(gpu);}}
function resize(){const w=Math.max(1,Math.round(canvas.clientWidth)),h=Math.max(1,Math.round(canvas.clientHeight));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;if(bench){abort('画面サイズ変更により中断。再計測してください');}}}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&bench){abort('バックグラウンド移動で中断。再計測してください');}last=0;});
const MODES=['off','shadow-volume-cull','shadow-receiver-cull','shadow-fast-cull','shadow-auto'],COUNTS=[1600,3600],SCENES=[{name:'street',yaw:0,height:5,x:9,z:9,pitch:0,sunAzimuth:110,sunElevation:20},{name:'oblique',yaw:35,height:8,x:9,z:9,pitch:0,sunAzimuth:250,sunElevation:35},{name:'overhead',yaw:20,height:90,x:9,z:9,pitch:-55,sunAzimuth:110,sunElevation:20},{name:'low-sun',yaw:35,height:8,x:9,z:9,pitch:0,sunAzimuth:250,sunElevation:3},{name:'inside-shadow',yaw:0,height:5,x:-8,z:10,pitch:0,sunAzimuth:0,sunElevation:20}],WARM=20,SAMPLES=60;
const MOVING={name:'moving',moving:true};
function movingPose(i){const t=(i%60)/60,a=t*Math.PI*2;return {x:9+35*Math.sin(a),z:9+28*(1-Math.cos(a)),height:5+65*(1-Math.cos(a))/2,yaw:360*t,pitch:-55*(1-Math.cos(a))/2,sunAzimuth:110,sunElevation:20};}
let serial=0,lastManualMode='';
function preparePhase(){resetPolicy();const p=bench.plan[bench.phase];if(bench.count!==p.count){rebuild(p.count);bench.count=p.count;bench.groupCounts[p.count]=groups.length;}bench.frames=0;bench.rows=[];bench.gpu=[];}
function restoreManual(){rebuild();last=0;}
function abort(message){bench=null;restoreManual();finishUI(message);}
function frame(t){
 resize();const key=$('count').value;
 if(key!==signature){signature=key;rebuild();if(bench){bench=null;finishUI('設定変更により中断');}else $('progress').textContent='計測できます';}
 poll();const dt=last?t-last:0;last=t;avg=avg?avg*.9+dt*.1:dt;
 if(!bench&&$('spin').checked)$('yaw').value=((Number($('yaw').value)+dt*.025+180)%360)-180;
 const p=bench?.plan[bench.phase],pose=p?.moving?movingPose(bench.frames-WARM+60):p??{},mode=p?.mode??$('mode').value,yaw=pose.yaw??Number($('yaw').value),height=pose.height??Number($('height').value);
 if(!bench&&mode!==lastManualMode){resetPolicy();lastManualMode=mode;}
 const r=render(mode,yaw,height,true,pose);
 $('stats').textContent=mode+' | '+(1000/avg).toFixed(1)+' FPS / CPU '+r.submit.toFixed(2)+' ms / Draw '+r.draws+' / 頂点 '+r.vertices;
 if(bench){
  bench.frames++;$('progress').textContent='計測中 '+(bench.phase+1)+'/'+bench.plan.length+' '+p.count+' / '+p.name+' / '+mode+' '+Math.floor((bench.phase*(WARM+SAMPLES)+bench.frames)/(bench.plan.length*(WARM+SAMPLES))*100)+'%';
  if(bench.frames>WARM)bench.rows.push({...r,dt});
  if(bench.frames===WARM+SAMPLES){
   const mean=k=>bench.rows.reduce((s,v)=>s+v[k],0)/bench.rows.length;
   bench.results.push({count:p.count,scene:p.name,mode,checks:mean('checks'),fps:1000/mean('dt'),cpu:mean('cpu'),submit:mean('submit'),shadowSubmit:mean('shadowSubmit'),shadowSelectMs:mean('shadowSelectMs'),shadowChoices:Object.fromEntries([0,1,2].map(n=>[n,bench.rows.filter(r=>r.shadowChoice===n).length])),shadowSelectionCacheHits:bench.rows.reduce((s,v)=>s+v.shadowSelectionCacheHit,0),shadowPolicyUpdates:bench.rows.reduce((s,v)=>s+v.shadowPolicyUpdate,0),shadowChecks:mean('shadowChecks'),shadowRejected:mean('shadowRejected'),receiverRejected:mean('receiverRejected'),intervalRejected:mean('intervalRejected'),shadowDraws:mean('shadowDraws'),shadowCasters:mean('shadowCasters'),shadowCacheHits:mean('shadowCacheHits'),shadowCacheMisses:mean('shadowCacheMisses'),shadowVertices:mean('shadowVertices'),totalDraws:mean('totalDraws'),draws:mean('draws'),vertices:mean('vertices'),gridActive:mean('gridActive'),gridChoices:Object.fromEntries([0,8,16,32].map(n=>[n,bench.rows.filter(r=>r.gridResolution===n).length])),decisionUpdates:bench.rows.reduce((s,v)=>s+v.decisionUpdates,0),decisionProbes:mean('decisionProbes'),p95Submit:bench.rows.map(v=>v.submit).sort((a,b)=>a-b)[Math.ceil(bench.rows.length*.95)-1],decisionScore:mean('decisionScore'),gpu:bench.gpu.length?bench.gpu.reduce((s,v)=>s+v,0)/bench.gpu.length:null});
   if(mode!=='off'&&!p.moving){resetPolicy();bench.diff.push({count:p.count,scene:p.name,mode,...comparePixels(yaw,height,mode,p)});}
   bench.phase++;
   if(bench.phase<bench.plan.length){if(bench.plan[bench.phase].count!==p.count)bench.motionDiff.push(motionCheck(p.count));preparePhase();}
   else{
    bench.motionDiff.push(motionCheck(p.count));
    const report={version:15,conditions:{...bench.conditions,layout:'mixed-city',shadow:{method:'engine stencil z-fail volume',engine:'017111601ca5a63ab19f97de1f2d9236aa9612ed',reference:'all casters',proxy:'closed exact box surfaces',ground:true,relight:'single-light research overlay',culling:'swept-box clip-plane support / interval and receiver projection',receiverMargin:3,adaptivePolicy:'30-frame exploration; CPU selection + 0.002ms per caster proxy; exact state memo',extrusion:SHADOW_EXTRUSION,roundingMargin:1},seed:71237,scenes:[...SCENES,MOVING],policyIntervalFrames:POLICY_INTERVAL,grids:[8,16,32],autoPolicy:'bounded-node-sample-v1 / resolution-only interval',wallSubdivisions:6,counts:COUNTS,actualBuildings:bench.groupCounts,meshLayout:'individual',warmFrames:WARM,sampleFrames:SAMPLES},results:bench.results.map(r=>{const base=bench.results.find(b=>b.count===r.count&&b.scene===r.scene&&b.mode==='off');if(!base||!Number.isFinite(r.count))throw Error('Missing matching baseline');return Object.fromEntries(Object.entries({...r,drawReduction:base.draws-r.draws,vertexReduction:base.vertices-r.vertices}).map(([k,v])=>[k,typeof v==='number'?Math.round(v*100)/100:v]));}),pixelDiff:bench.diff,motionDiff:bench.motionDiff};
    $('result').textContent=JSON.stringify(report);bench=null;restoreManual();finishUI('計測完了！ 結果をコピーして送信',true);
   }
  }
 }
 requestAnimationFrame(safeFrame);
}
$('flip').onclick=()=>{$('yaw').value=((Number($('yaw').value)+360)%360)-180;};
function finishUI(message,ready=false){$('progress').textContent=message;$('bench').disabled=false;$('copy').disabled=!ready;document.querySelectorAll('fieldset input,fieldset select,fieldset button').forEach(e=>e.disabled=false);}
$('bench').onclick=()=>{if(bench||!signature)return;$('bench').disabled=true;$('copy').disabled=true;document.querySelectorAll('fieldset input,fieldset select,fieldset button').forEach(e=>e.disabled=true);bench={id:++serial,phase:0,plan:COUNTS.flatMap(count=>[...SCENES,MOVING].flatMap(scene=>MODES.map(mode=>({...scene,count,mode})))),results:[],diff:[],motionDiff:[],groupCounts:{},conditions:{width:canvas.width,heightPixels:canvas.height}};$('result').textContent='比較中（2規模 × 6条件 × 5方式）';preparePhase();};
// Consecutive changed poses, no cached visibility. Compare each with baseline.
function motionCheck(count){const results=[];const poses=Array.from({length:21},(_,i)=>movingPose(i*3));for(let i=0;i<8;i++)poses.push({...movingPose(i*7),sunElevation:3,sunAzimuth:250});for(let i=0;i<8;i++)poses.push({...movingPose(0),sunElevation:3+i*4,sunAzimuth:250-i*10});poses.push(poses[poses.length-1]);for(const mode of ['shadow-fast-cull','shadow-auto']){resetPolicy();let different=0,maxDifferent=0,frames=0,drawReduction=0,shadowDrawReduction=0,gridChoices={0:0,8:0,16:0,32:0},shadowChoices={0:0,1:0,2:0},shadowSelectionCacheHits=0;for(const p of poses){const d=comparePixels(p.yaw,p.height,mode,p);different+=d.different;maxDifferent=Math.max(maxDifferent,d.different);drawReduction+=d.drawReduction;shadowDrawReduction+=d.shadowDrawReduction;gridChoices[d.gridResolution]++;shadowChoices[d.shadowChoice]++;shadowSelectionCacheHits+=d.shadowSelectionCacheHit;frames++;}results.push({mode,frames,different,maxDifferent,drawReduction,shadowDrawReduction,gridChoices,shadowChoices,shadowSelectionCacheHits});}return {count,results};}
function comparePixels(y,h,mode,pose={}){const a=new Uint8Array(canvas.width*canvas.height*4),b=new Uint8Array(a.length);const base=render('off',y,h,false,pose);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);const next=render(mode,y,h,false,pose);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,b);let diff=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])diff++;return {different:diff,total:a.length/4,drawReduction:base.draws-next.draws,shadowDrawReduction:base.shadowDraws-next.shadowDraws,gridResolution:next.gridResolution,shadowChoice:next.shadowChoice,shadowSelectionCacheHit:next.shadowSelectionCacheHit};}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('result').textContent);$('progress').textContent='コピー完了！ チャットに貼り付けて送信';}catch{const range=document.createRange();range.selectNodeContents($('result'));const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);$('progress').textContent='結果を選択しました。コピーして送信してください';}};requestAnimationFrame(safeFrame);

function safeFrame(t){try{frame(t);}catch(e){bench=null;finishUI('計測エラー: '+e.message);$('result').textContent=String(e.stack??e);}}
