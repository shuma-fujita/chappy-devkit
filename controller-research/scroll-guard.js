// Preserve the game-only scroll guard from the retired recorder.
const frame=document.getElementById('play');
let doc,win,listeners=[];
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

function attach(){for(const remove of listeners.splice(0))remove();try{doc=frame.contentDocument;win=frame.contentWindow;if(doc?.getElementById('pad')&&doc.getElementById('camera-pad'))mountResearchScrollGuard();}catch(e){console.warn('Research scroll guard unavailable',e);}}
frame.addEventListener('load',attach);if(frame.contentDocument?.readyState==='complete')attach();
