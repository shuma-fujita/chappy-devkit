const W='https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@de0ceb92316fddbf000ba7f2fb2b70facdd9eaa5/komorebi3d/';
const E='https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@017111601ca5a63ab19f97de1f2d9236aa9612ed/engine/graphics/renderer/';
const SHA='9e9257e6c33373be7025744e89092dd5ebe77b21';
const $=id=>document.getElementById(id),canvas=$('map'),log=[];
let renderer,facades,detach,frame=0,raf=0,disposed=false,objects=[],faces=[],half=500,focus=[0,0],station=[0,0],az=.65,dist=1150,renderSnapshot,ready=false;
const start=performance.now(),controller=new AbortController();
function report(s){log.push(s);$('status').textContent=log.join('\n')}
function fail(e){report('FAIL: '+String(e?.stack||e));cleanup()}
function cleanup(){if(disposed)return;disposed=true;controller.abort();cancelAnimationFrame(raf);observer.disconnect();try{facades?.dispose()}finally{try{detach?.()}finally{renderer?.dispose()}}}
function draw(){raf=0;if(disposed||!renderer||!renderSnapshot)return;try{
 const [x,z]=focus,eye=[x+Math.sin(az)*dist*.72,dist*.72,z+Math.cos(az)*dist*.72];
 const camera={eye,target:[x,0,z],up:[0,1,0],near:.5,far:5000,fovDegrees:48};
 renderer.render(renderSnapshot({frameId:++frame,camera,objects}),facades?.prepare(faces)||[]);facades?.releaseRetired();
 if(ready&&frame===1)report('最初の描画完了');
 }catch(e){fail(e)}}
function requestDraw(){if(!disposed&&!raf)raf=requestAnimationFrame(draw)}
const observer=new ResizeObserver(()=>{if(renderer&&!disposed){try{renderer.resize();requestDraw()}catch(e){fail(e)}}});observer.observe(canvas);
function zoom(f){dist=Math.max(50,Math.min(2400,dist*f));requestDraw()}
$('overview').onclick=()=>{focus=[0,0];dist=half*2.4;requestDraw()};
$('close').onclick=()=>{focus=[...station];dist=230;requestDraw()};
$('left').onclick=()=>{az-=.35;requestDraw()};$('right').onclick=()=>{az+=.35;requestDraw()};$('plus').onclick=()=>zoom(.72);$('minus').onclick=()=>zoom(1/.72);
const pointers=new Map();
canvas.onpointerdown=e=>{if(!ready)return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,[e.clientX,e.clientY])};
canvas.onpointermove=e=>{const old=pointers.get(e.pointerId);if(!old)return;const p=[e.clientX,e.clientY];if(pointers.size===2){const other=[...pointers].find(([id])=>id!==e.pointerId)[1];const a=Math.hypot(old[0]-other[0],old[1]-other[1]),b=Math.hypot(p[0]-other[0],p[1]-other[1]);if(b>2&&a>2)zoom(a/b)}else{az+=(p[0]-old[0])*.008;requestDraw()}pointers.set(e.pointerId,p)};
canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId);
canvas.addEventListener('wheel',e=>{if(ready){e.preventDefault();zoom(Math.exp(Math.max(-1,Math.min(1,e.deltaY*.002))))}},{passive:false});
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(log.join('\n'));$('copy').textContent='コピー済み'}catch{const r=document.createRange();r.selectNodeContents($('status'));const s=getSelection();s.removeAllRanges();s.addRange(r)}};
addEventListener('pagehide',cleanup,{once:true});
async function run(){
 report('MVT専用 v4 / 旧JSONなし / '+navigator.userAgent);
 const modules=[['MVT loader',W+'maps/mvt-loader.js'],['XYZ grid',W+'maps/xyz-mvt-grid.js'],['MVT build input',W+'maps/mvt-build-input.js'],['World map builder',W+'maps/map-builder.js'],['World coordinates',W+'maps/map-coordinates.js'],['Engine factory',E+'RendererFactory.js'],['Engine snapshot',E+'MeshRenderSnapshot.js'],['World daylight',W+'daylight.js'],['World facade',W+'maps/map-facade-textures.js']];
 async function probe([label,url]){
  try{const m=await import(url);report('IMPORT OK '+label);return m}
  catch(error){
   report('IMPORT FAIL '+label+' / '+url+' / '+String(error));
   try{const r=await fetch(url,{signal:controller.signal,cache:'no-store'});report('HTTP '+label+' '+r.status+' / '+r.headers.get('content-type'))}
   catch(e){report('HTTP FAIL '+label+' / '+String(e))}
   throw error;
  }
 }
 const results=await Promise.allSettled(modules.map(probe));
 const failed=results.map((r,i)=>r.status==='rejected'?modules[i][0]:null).filter(Boolean);
 if(failed.length)throw Error('Module imports failed: '+failed.join(', '));
 const [{openMvtSnapshot},{xyzAt},{prepareMvtBuildInput},{createMapBuildSteps},{createMapCoordinates},{createRenderer},{createMeshGeometry,createMeshRenderSnapshot},{createDaylightController},{createMapFacadeTextureLayer,prepareFacadeImageMetadata}]=results.map(r=>r.value);
 if(disposed)return;renderSnapshot=createMeshRenderSnapshot;
 report('共通World・Engineモジュール読込 OK / World de0ceb92316fddbf000ba7f2fb2b70facdd9eaa5');
 const lat=35.78444,lon=139.90061,{x,y}=xyzAt(lat,lon);
 const snapshot=await openMvtSnapshot({publicationSha:SHA,signal:controller.signal});
 report('配信SHA '+snapshot.publicationSha+' / XYZ 15/'+x+'/'+y);
 const tile=await snapshot.loadTile(x,y,{signal:controller.signal});
 if(tile.status!=='available')throw Error('MVT tile '+tile.status);
 report('実MVT取得・SHA256照合・デコード OK / '+tile.featureCount+' レコード');
 const input=prepareMvtBuildInput(tile);half=input.halfSize;dist=half*2.4;
 const coordinates=createMapCoordinates(input.map.tile);station=coordinates.xy({lat,lon});
 report('共通生成入力 '+input.map.elements.length+' / 未対応 '+input.skipped.length);
 const reasons={};for(const s of input.skipped)reasons[s.reason]=(reasons[s.reason]||0)+1;
 report('未対応内訳 '+JSON.stringify(reasons));
 const instance=await createRenderer('A',{profile:'mesh',settings:{background:{color:'#c0d6c5'},fog:{enabled:false,mode:'linear',color:'#c0d6c5',start:1000,end:2200}}});
 if(disposed){instance.dispose();return}renderer=instance;await renderer.initialize({canvas});if(disposed)return;
 // Geometry-only preview: use shared daylight without star catalog JSON module.
 const daylight=createDaylightController(lat,lon);daylight.setMinutes(720);daylight.apply(renderer);
 facades=createMapFacadeTextureLayer(renderer);await prepareFacadeImageMetadata();if(disposed)return;
 report('Engine A 初期化 OK');
 const steps=createMapBuildSteps(input.map,{halfSize:half,timeBatched:true,splitPreparation:true});
 let control,clock=performance.now(),serial=0,vertices=0;
 for(;;){if(disposed)return;const r=steps.next(control);control=undefined;
 if(r.done){report('3D生成完了 '+JSON.stringify(r.value.counts)+' / '+objects.length+' meshes / '+vertices+' vertices');break}
 const step=r.value;
 if(step.type==='batch'){
  for(const m of step.batch.meshes){if(!m.positions.length)continue;const g=createMeshGeometry({id:'mvt-preview:'+ ++serial,positions:m.positions,normals:m.normals,colors:m.colors,side:m.side,backOpacity:m.backOpacity});vertices+=g.vertexCount;objects.push({id:g.id,geometry:g,position:[0,0,0]})}
  faces.push(...(step.batch.texturedFaces||[]));
 }
 if(step.type==='feature'&&performance.now()-clock>=6)control={flush:true,playerX:station[0],playerZ:station[1]};
 if(step.type==='batch'||step.type==='preparation'||performance.now()-clock>=6){await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));clock=performance.now()}
 }
 if(!objects.length)throw Error('No geometry produced');
 ready=true;renderer.resize();draw();if(disposed)return;
 for(const id of ['overview','close','left','right','plus','minus'])$(id).disabled=false;
 report('描画処理完了 / '+Math.round(performance.now()-start)+' ms（目視確認は別途）');
 // Optional facade image completion: redraw briefly without a perpetual render loop.
 for(let i=0;i<6;i++){await new Promise(r=>setTimeout(r,700));if(disposed)return;requestDraw()}
}
run().catch(fail);
