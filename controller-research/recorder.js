// Recorder observes passively. A separate game-only scroll guard mirrors Play's WebView guard.
const $=id=>document.getElementById(id);
const frame=$('play'), start=$('start'), stop=$('stop'), save=$('export'), status=$('status');
const LIMIT=200000;
let doc=null, win=null, ready=false, session=null, running=false, active=new Map(), listeners=[], timer=0, reason='';
function show(){
 start.disabled=!ready||running;stop.disabled=!running;save.disabled=running||!session;
 status.textContent=(running?'記録中':reason||(ready?'接続済み':'接続待機中'))+(session?' ｜ '+session.events.length+' events ｜ 自機 '+session.counts.move+' / カメラ '+session.counts.camera:'');
}
function listen(target,name,fn){target.addEventListener(name,fn,{capture:true,passive:true});listeners.push(()=>target.removeEventListener(name,fn,true));}
function finish(why){
 if(!running)return;running=false;session.endedAt=new Date().toISOString();session.endReason=why;session.openPointers=[...active.keys()];active.clear();reason=why;clearInterval(timer);show();
}
function geometry(){
 const rect=id=>{const r=doc.getElementById(id).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
 return {move:rect('pad'),camera:rect('camera-pad'),surface:rect('play-surface'),viewport:{width:win.innerWidth,height:win.innerHeight,dpr:win.devicePixelRatio}};
}
function add(row){if(!running)return;if(session.events.length>=LIMIT){finish('上限到達');return;}session.events.push(row);}
function event(e){
 if(!running||e.pointerType!=='touch')return;
 const id=e.pointerId, type=e.type;
 if(type==='pointerdown'){
  const zone=e.target.closest?.('#pad,#camera-pad');if(!zone)return;
  if(active.has(id))return;
  const role=zone.id==='pad'?'move':'camera';
  const count=[...active.values()].filter(p=>p.role===role&&p.candidate).length;
  const candidate=count<(role==='move'?1:2);
  active.set(id,{role,candidate});session.counts[role]++;
 }
 const p=active.get(id);if(!p)return;
 const cameraCount=[...active.values()].filter(p=>p.role==='camera'&&p.candidate).length;
 const row={type,id,t:e.timeStamp,observedAt:win.performance.now(),x:e.clientX,y:e.clientY,pressure:e.pressure,width:e.width,height:e.height,role:p.role,candidate:p.candidate,phase:!p.candidate?'ignored-candidate':p.role==='move'?'move':cameraCount===2?'pinch-candidate':'camera',activeCount:active.size,cameraCount};
 if(type==='pointerdown')row.geometry=geometry();
 add(row);
 if(type==='pointerup'||type==='pointercancel'||type==='lostpointercapture')active.delete(id);
}
// Keep the parent page fixed; stop scroll chaining at the child viewport.
// Like Play mountGameScrollGuard, cancel only gestures originating on game pads.
function mountResearchScrollGuard(){
 const ids=new Set();
 const on=(target,name,fn,passive=true)=>{
  target.addEventListener(name,fn,{capture:true,passive});
  listeners.push(()=>target.removeEventListener(name,fn,true));
 };
 const root=doc.documentElement, body=doc.body;
 const old=[root.style.overscrollBehavior,body.style.overscrollBehavior];
 root.style.overscrollBehavior='none';body.style.overscrollBehavior='none';
 listeners.push(()=>{root.style.overscrollBehavior=old[0];body.style.overscrollBehavior=old[1];ids.clear();});
 for(const id of ['pad','camera-pad']){
  const pad=doc.getElementById(id);
  on(pad,'touchstart',e=>{for(const t of e.changedTouches)ids.add(t.identifier);});
 }
 on(doc,'touchmove',e=>{
  if(e.cancelable&&Array.from(e.changedTouches).some(t=>ids.has(t.identifier)))e.preventDefault();
 },false);
 const end=e=>{for(const t of e.changedTouches)ids.delete(t.identifier);};
 on(doc,'touchend',end);on(doc,'touchcancel',end);
 on(win,'blur',()=>ids.clear());on(win,'pagehide',()=>ids.clear());
}
function attach(){
 finish('iframe再読み込み');for(const remove of listeners.splice(0))remove();ready=false;
 try{
  doc=frame.contentDocument;win=frame.contentWindow;
  if(!doc||!doc.getElementById('pad')||!doc.getElementById('camera-pad')||!doc.getElementById('play-surface'))throw Error('操作領域が見つかりません');
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])listen(doc,name,event);
  listen(doc,'visibilitychange',()=>{if(doc.hidden)finish('Play非表示');});
  listen(win,'pagehide',()=>finish('Playページ終了'));
  listen(win,'blur',()=>finish('Playフォーカス喪失'));
  listen(win,'resize',()=>{if(running)add({type:'resize',t:win.performance.now(),geometry:geometry()});});
  mountResearchScrollGuard();
  ready=true;reason='接続済み';
 }catch(e){reason='接続失敗：'+e.message;}
 show();
}
frame.addEventListener('load',attach);
if(frame.contentDocument?.readyState==='complete'&&frame.contentDocument.getElementById('pad'))attach();
document.addEventListener('visibilitychange',()=>{if(document.hidden)finish('研究ページ非表示');});
start.addEventListener('click',()=>{
 if(!ready||running)return;
 if(session&&!confirm('前回の記録を破棄して新しく記録しますか？'))return;
 active.clear();session={schemaVersion:1,source:win.location.origin+win.location.pathname,labels:'DOM zone inference; not internal acceptance',startedAt:new Date().toISOString(),timeOrigin:win.performance.timeOrigin,startTime:win.performance.now(),userAgent:win.navigator.userAgent,initialGeometry:geometry(),counts:{move:0,camera:0},events:[]};
 running=true;reason='';timer=setInterval(show,500);show();
});
stop.addEventListener('click',()=>finish('手動終了'));
save.addEventListener('click',()=>{
 if(!session||running)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(session)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='controller-research-'+session.startedAt.replace(/[:.]/g,'-')+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
});
show();
