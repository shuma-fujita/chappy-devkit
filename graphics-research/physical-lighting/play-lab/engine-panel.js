// UI only: no Engine, map, storage or rendering dependency.
import {engineIcon} from './engine-icons.js';
export function wrapDayMinutes(value){
 return ((Math.round(value)%1440)+1440)%1440;
}
export function dialDelta(previous,next){
 return ((next-previous+540)%360)-180;
}
export function mountEnginePanel(doc,{onChange=()=>{},mountAtmosphere=null}={}){
 const reserve=doc.getElementById('panel-reserve');
 if(!reserve)return null;
 const panel=doc.createElement('section');
 panel.dataset.panelId='engine';
 panel.className='engine-panel';
 panel.setAttribute('role','region');
 panel.setAttribute('aria-label','Engineパネル');
 panel.style.cssText='position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:0;min-height:0;overflow:auto;padding:10px;border:1px solid var(--g-border-2,#c6d0c3);border-radius:9px;background:var(--g-surface-2,#f5f7f2);color:var(--g-text,#395c44)';
 panel.innerHTML=`<h2 style="align-self:stretch;margin:0;padding-right:42px;font-size:16px;display:flex;align-items:center;gap:8px">${engineIcon('settings','currentColor',20)} Engine</h2>
 <button type="button" class="panel-help-button" aria-label="このエリアの名前：Engineパネル" aria-describedby="engine-help-overlay"><span>ⓘ</span></button>
 <strong style="font-size:13px">日照設定</strong>
 <svg data-day-dial viewBox="0 0 200 200" width="200" height="200" role="slider" tabindex="0" aria-label="日照時刻" aria-valuemin="0" aria-valuemax="1439" aria-valuenow="720" style="display:block;width:min(100%,200px);height:auto;flex-shrink:0;touch-action:none;user-select:none;cursor:grab;outline:none;-webkit-tap-highlight-color:transparent">
 <circle cx="100" cy="100" r="88" fill="none" stroke="currentColor" stroke-opacity=".15" stroke-width="9"/>
 <circle data-day-ring cx="100" cy="100" r="88" fill="none" stroke="#d4a74d" stroke-width="5"/>
 <g data-day-ticks fill="currentColor" text-anchor="middle" dominant-baseline="central"></g>
 <circle data-day-knob cx="100" cy="12" r="10" fill="#fff" stroke="#d4a74d" stroke-width="2"/>
 <text data-day-time x="100" y="100" text-anchor="middle" dominant-baseline="central" fill="currentColor" style="font-size:27px;font-weight:700;font-variant-numeric:tabular-nums">12:00</text>
 </svg>
 <div style="display:flex;gap:4px;flex-wrap:wrap;justify-content:center" aria-label="時刻ショートカット">${[0,360,720,1080].map(v=>'<button type="button" data-day-preset="'+v+'" style="border:1px solid currentColor;border-radius:6px;padding:6px;background:transparent;color:inherit;font:inherit;font-size:12px">'+String(v/60).padStart(2,'0')+':00</button>').join('')}</div>
 <div id="engine-help-overlay" class="panel-help-overlay" role="tooltip" hidden><div class="panel-help-label">⚙️ Engineパネル</div></div>`;
 reserve.append(panel);
 const dial=panel.querySelector('[data-day-dial]'),ticks=panel.querySelector('[data-day-ticks]'),knob=panel.querySelector('[data-day-knob]'),ring=panel.querySelector('[data-day-ring]');
 const output=panel.querySelector('[data-day-time]');
 for(let i=0;i<60;i++){
  const a=i*Math.PI/30,major=i%5===0;
  const line=doc.createElementNS('http://www.w3.org/2000/svg','line');
  for(const [key,value] of Object.entries({x1:100+Math.sin(a)*78,y1:100-Math.cos(a)*78,x2:100+Math.sin(a)*(major?70:75),y2:100-Math.cos(a)*(major?70:75),stroke:'currentColor','stroke-opacity':major?.7:.25}))line.setAttribute(key,value);
  ticks.append(line);
  if(major){
   const label=doc.createElementNS('http://www.w3.org/2000/svg','text');
   label.setAttribute('x',100+Math.sin(a)*57);label.setAttribute('y',100-Math.cos(a)*57);label.setAttribute('font-size','12');
   label.textContent=String(i/5||12);ticks.append(label);
  }
 }
 // Embedded iOS WebViews may scroll even with touch-action:none.
 // Guard only touches that start on this dial, including moves outside its bounds.
 const dialTouchIds=new Set();
 dial.addEventListener('touchstart',event=>{
  for(const touch of event.changedTouches)dialTouchIds.add(touch.identifier);
 },{passive:true});
 doc.addEventListener('touchmove',event=>{
  if(!event.cancelable||!dialTouchIds.size)return;
  for(const touch of event.changedTouches){
   if(dialTouchIds.has(touch.identifier)){event.preventDefault();return;}
  }
 },{capture:true,passive:false});
 const endTouch=event=>{
  for(const touch of event.changedTouches)dialTouchIds.delete(touch.identifier);
 };
 for(const name of ['touchend','touchcancel'])doc.addEventListener(name,endTouch,{capture:true,passive:true});
 const clearGestures=()=>{dialTouchIds.clear();drag=null;};
 doc.defaultView?.addEventListener('blur',clearGestures);
 doc.defaultView?.addEventListener('pagehide',clearGestures);
 let minutes=720,drag=null;
 function setMinutes(value,notify=true){
  if(!Number.isFinite(value))return;
  const next=wrapDayMinutes(value),changed=next!==minutes;minutes=next;
  const h=Math.floor(minutes/60),m=minutes%60,time=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');
  const color=h>=6&&h<18?'#d4a74d':'#8196be';
  const rad=(minutes%720)*Math.PI/360;
  knob.setAttribute('cx',100+Math.sin(rad)*88);
  knob.setAttribute('cy',100-Math.cos(rad)*88);
  knob.setAttribute('stroke',color);ring.setAttribute('stroke',color);
  output.textContent=time;
  dial.setAttribute('aria-valuenow',String(minutes));dial.setAttribute('aria-valuetext',time);
  for(const button of panel.querySelectorAll('[data-day-preset]'))button.setAttribute('aria-pressed',String(Number(button.dataset.dayPreset)===minutes));
  if(changed&&notify)onChange(minutes);
  atmosphere?.setMinutes(minutes);
 }
 function angle(event){
  const rect=dial.getBoundingClientRect(),x=event.clientX-rect.left-rect.width/2,y=event.clientY-rect.top-rect.height/2;
  if(Math.hypot(x,y)<Math.min(rect.width,rect.height)*.12)return null;
  return (Math.atan2(x,-y)*180/Math.PI+360)%360;
 }
 dial.addEventListener('pointerdown',event=>{
  if(drag||(event.pointerType==='mouse'&&event.button!==0))return;
  const next=angle(event);if(next===null)return;
  event.preventDefault();dial.focus({preventScroll:true});knob.setAttribute('stroke-width','2');
  dial.setPointerCapture(event.pointerId);
  // Choose the nearest occurrence on the 12-hour dial, then accumulate signed turns.
  const start=minutes+dialDelta((minutes%720)/2,next)*2;
  drag={id:event.pointerId,angle:next,value:start};setMinutes(start);
 });
 dial.addEventListener('pointermove',event=>{
  if(drag?.id!==event.pointerId)return;
  if(event.cancelable)event.preventDefault();
  const next=angle(event);if(next===null)return;
  drag.value+=dialDelta(drag.angle,next)*2;drag.angle=next;setMinutes(drag.value);
 });
 function end(event){if(drag?.id===event.pointerId)drag=null;}
 for(const name of ['pointerup','pointercancel','lostpointercapture'])dial.addEventListener(name,end);
 // A circular focus indicator for keyboard users, never a rectangular browser outline.
 dial.addEventListener('focus',()=>{if(dial.matches(':focus-visible'))knob.setAttribute('stroke-width','4');});
 dial.addEventListener('blur',()=>knob.setAttribute('stroke-width','2'));
 dial.addEventListener('keydown',event=>{
  knob.setAttribute('stroke-width','4');
  const delta={ArrowRight:15,ArrowUp:15,ArrowLeft:-15,ArrowDown:-15,PageUp:60,PageDown:-60}[event.key];
  if(delta!==undefined){event.preventDefault();setMinutes(minutes+delta);}
  else if(event.key==='Home'||event.key==='End'){event.preventDefault();setMinutes(event.key==='Home'?0:1439);}
 });
 panel.addEventListener('click',event=>{
  const button=event.target.closest('[data-day-preset]');if(button)setMinutes(Number(button.dataset.dayPreset));
 });
 const atmosphere=mountAtmosphere?.(doc,panel,setMinutes)??null;
 setMinutes(720,false);
 return {getMinutes:()=>minutes,setMinutes};
}
