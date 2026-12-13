// Shared UI: sample exactly the renderer's pinned atmosphere model, without starting 3D.
import {skyRadiance,skyDisplayRgb} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@94f1cb772e7f382b4cb98ccc397029da43278cc2/engine/graphics/renderer/AtmosphereModel.js';
import {sunDirection} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@d62b1c04b02cfe4e246de4ec15457aa41989dabb/komorebi3d/celestial.js';
import {mountUniverseControls} from './universe-panel.js?v=human-light-horizon-v1';
const NS='http://www.w3.org/2000/svg';
export function skyColorAt(minutes,elevation,azimuth){
 const e=elevation*Math.PI/180,a=azimuth*Math.PI/180,c=Math.cos(e);
 // World axes: east +x, up +y, south +z; compass north is -z.
 const view=[c*Math.sin(a),Math.sin(e),-c*Math.cos(a)];
 return '#'+skyDisplayRgb(skyRadiance(view,sunDirection(minutes))).map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('');
}
export function mountAtmosphereTabs(doc,panel,setClock,{sample=skyColorAt,caption='共通大気モデル・太陽/月の円盤と霧を除く',universe=null}={}){
 const make=(tag,attrs={},text)=>{const e=doc.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;};
 const svg=(tag,attrs={},text)=>{const e=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);if(text!==undefined)e.textContent=text;return e;};
 const tabs=make('div',{role:'tablist','aria-label':'Engine設定',style:'display:flex;gap:4px;width:100%;flex-shrink:0'});
 const clock=make('div',{id:'engine-clock-tab',role:'tabpanel','aria-labelledby':'engine-tab-clock',style:'width:100%;display:flex;flex-direction:column;align-items:center;gap:6px'});
 const help=panel.querySelector('#engine-help-overlay');
 // Move only the clock contents; retain heading, help and original clock handlers.
 for(const el of [...panel.children].slice(2))if(el!==help)clock.append(el);
 panel.insertBefore(tabs,help);panel.insertBefore(clock,help);
 const sky=make('div',{id:'engine-sky-tab',role:'tabpanel','aria-labelledby':'engine-tab-sky',style:'width:100%;min-width:0;flex-direction:column;gap:8px'});
 panel.insertBefore(sky,help);
 const celestial=universe?make('div',{id:'engine-universe-tab',role:'tabpanel','aria-labelledby':'engine-tab-universe',style:'width:100%;min-width:0;flex-direction:column;gap:8px'}):null;
 if(celestial){panel.insertBefore(celestial,help);mountUniverseControls(doc,celestial,universe);panel.style.padding='12px';panel.style.gap='12px';}
 panel.style.background='#111d17';panel.style.color='#d5e5d8';panel.style.borderColor='#40594a';
 panel.style.colorScheme='dark';
 const styleButton=(b,selected)=>{b.style.cssText='flex:1;min-width:0;border:1px solid #40594a;border-radius:7px;padding:8px 4px;font:inherit;font-weight:600;background:'+(selected?'#34563e':'#1b2c21')+';color:'+(selected?'#d7ebdc':'#a7bbae');};
 const tabPanels=celestial?[clock,sky,celestial]:[clock,sky];
 const tabButtons=(celestial?['時計','大気','Universe']:['時計','大気']).map((label,i)=>{const b=make('button',{type:'button',role:'tab',id:tabPanels[i].getAttribute('aria-labelledby'),'aria-controls':tabPanels[i].id},label);tabs.append(b);return b;});
 const title=make('div',{style:'display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:13px'});
 const time=make('strong',{style:'font-size:16px;font-variant-numeric:tabular-nums'},'12:00');title.append(make('span',{},'24時間の空'),time);sky.append(title);
 const compass=make('div',{style:'display:flex;gap:4px','aria-label':'空を見る方角'});sky.append(compass);
 let azimuth=270,minutes=720,dirty=true;
 const dirs=[['北',0],['東',90],['南',180],['西',270]];
 const directionButtons=dirs.map(([label,az])=>{const b=make('button',{type:'button'},label);compass.append(b);b.addEventListener('click',()=>{azimuth=az;dirty=true;render();});return b;});
 const chart=svg('svg',{viewBox:'0 0 340 340',role:'img','aria-label':'24時間の空。内側は地平線、外側は真上。',style:'display:block;width:100%;max-width:340px;height:auto;align-self:center;flex-shrink:0'});
 const cells=svg('g'),guide=svg('g'),hand=svg('g');chart.append(cells,guide,hand);sky.append(chart);
 const point=(r,a)=>[170+r*Math.sin(a),170-r*Math.cos(a)];
 const p=(r,a)=>point(r,a).join(' ');
 for(const r of [46.6,88.2,129.8])guide.append(svg('circle',{cx:170,cy:170,r,fill:'none',stroke:'#92a79a','stroke-opacity':'.5','stroke-dasharray':'3 3','stroke-width':'.7'}));
 for(let h=0;h<24;h++){const a=h*Math.PI/12;const [x1,y1]=point(134,a),[x2,y2]=point(h%3===0?142:137,a);guide.append(svg('line',{x1,y1,x2,y2,stroke:'#819b88'}));if(h%3===0){const [x,y]=point(151,a);guide.append(svg('text',{x,y:y+4,fill:'#a7bbae','font-size':'10','text-anchor':'middle'},String(h).padStart(2,'0')+':00'));}}
 const handBack=svg('line',{x1:170,y1:170,stroke:'#142119','stroke-width':3}),handFront=svg('line',{x1:170,y1:170,stroke:'#fff','stroke-width':1.3});hand.append(handBack,handFront,svg('circle',{cx:170,cy:170,r:5,fill:'#111d17',stroke:'#819b88'}));
 const legend=make('div',{style:'display:flex;justify-content:space-between;gap:4px;color:#a7bbae;font-size:11px'});legend.append(make('span',{},'中心：地平線 0°'),make('span',{},'外周：上空 90°'));sky.append(legend);
 const slider=make('input',{type:'range',min:0,max:1439,step:1,value:720,'aria-label':'大気の時刻',style:'width:100%;accent-color:#729d7d;touch-action:pan-y'});sky.append(slider);
 const ends=make('div',{style:'display:flex;justify-content:space-between;color:#91a899;font-size:11px'});ends.append(make('span',{},'00:00'),make('span',{},'23:59'));sky.append(ends,make('small',{style:'color:#91a899;text-align:center'},caption));
 slider.addEventListener('input',()=>setClock(Number(slider.value)));
 function render(){
  directionButtons.forEach((b,i)=>{const selected=dirs[i][1]===azimuth;styleButton(b,selected);b.setAttribute('aria-pressed',String(selected));});
  if(!dirty)return;
  const fragment=doc.createDocumentFragment();
  for(let i=0;i<120;i++)for(let k=0;k<24;k++){
   const a=i*Math.PI/60,b=(i+1.02)*Math.PI/60,r=5+k*5.2,R=r+5.2;
   const color=sample((i+.5)*12,(k+.5)*90/24,azimuth);
   fragment.append(svg('path',{d:'M'+p(r,a)+' L'+p(R,a)+' A'+R+' '+R+' 0 0 1 '+p(R,b)+' L'+p(r,b)+' A'+r+' '+r+' 0 0 0 '+p(r,a)+'Z',fill:color,stroke:color,'stroke-width':'.35'}));
  }
  cells.replaceChildren(fragment);dirty=false;
 }
 function select(index){
  tabPanels.forEach((p,i)=>p.style.display=i===index?'flex':'none');
  tabButtons.forEach((b,i)=>{styleButton(b,i===index);if(celestial){b.style.fontSize='16px';b.style.minHeight='40px';b.style.borderRadius='8px';b.style.touchAction='manipulation';}b.setAttribute('aria-selected',String(i===index));b.tabIndex=i===index?0:-1;});
  if(index===1&&!panel.closest('[hidden]'))render();
 }
 tabButtons.forEach((b,i)=>{b.addEventListener('click',()=>select(i));b.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const next=(i+(e.key==='ArrowRight'?1:-1)+tabButtons.length)%tabButtons.length;select(next);tabButtons[next].focus();}});});
 panel.addEventListener('komorebi:panel-shown',()=>{if(sky.style.display!=='none')render();});
 select(celestial?2:1);
 return {setMinutes(value){minutes=value;slider.value=String(value);time.textContent=String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');const [x2,y2]=point(140,minutes*Math.PI/720);for(const line of [handBack,handFront]){line.setAttribute('x2',x2);line.setAttribute('y2',y2);}}};
}
