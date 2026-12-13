// UI-only controls, shared by mock and future live connection.
import {engineIcon} from './engine-icons.js?v=rotate-ccw-v3';
export const UNIVERSE_DEFAULTS=Object.freeze({guides:true,sunHalo:1,moonGain:1,starGain:1});
export function mountUniverseControls(doc,root,{initial=UNIVERSE_DEFAULTS,onChange=()=>{}}={}){
 let state={...UNIVERSE_DEFAULTS,...initial};
 const make=(tag,style,text)=>{const e=doc.createElement(tag);e.style.cssText=style;if(text!==undefined)e.textContent=text;return e;};
 root.classList.add('universe-controls');
 const style=doc.createElement('style');
 style.textContent=`
.universe-controls{gap:12px!important;padding-top:2px;font-size:16px;color:#e8f0ea}
.universe-controls .universe-range{-webkit-appearance:none;appearance:none;background:transparent;cursor:pointer;outline-offset:3px;display:block}
.universe-controls .universe-range::-webkit-slider-runnable-track{height:6px;border-radius:99px;background:linear-gradient(to right,#739781 0%,#739781 var(--fill),#303b34 var(--fill),#303b34 100%)}
.universe-controls .universe-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:36px;height:23px;border:0;border-radius:99px;background:#fff;margin-top:-8.5px;box-shadow:0 1px 3px #0002}
.universe-controls .universe-range::-moz-range-track{height:6px;border-radius:99px;background:#303b34}
.universe-controls .universe-range::-moz-range-progress{height:6px;border-radius:99px;background:#739781}
.universe-controls .universe-range::-moz-range-thumb{width:36px;height:23px;border:0;border-radius:99px;background:#fff}
.universe-controls .universe-toggle:focus-visible,.universe-controls .universe-reset:focus-visible{outline:2px solid #a7cbb1;outline-offset:2px}
`;
 root.append(style);
 const named=(label,icon,color)=>{const el=make('span','display:flex;align-items:center;gap:8px;min-width:0');el.innerHTML=engineIcon(icon,color,20);el.append(doc.createTextNode(label));return el;};
 const rowStyle='display:flex;align-items:center;justify-content:space-between;gap:8px;font-weight:700;font-size:16px;min-width:0';
 const line=make('div',rowStyle),toggle=make('button','flex:none;width:44px;height:44px;min-height:44px;padding:0;border:0;background:transparent;display:grid;place-items:center;touch-action:manipulation');
 toggle.type='button';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','月・太陽の軌跡');toggle.className='universe-toggle';
 toggle.innerHTML='<svg aria-hidden="true" viewBox="0 0 44 25" width="44" height="25" style="display:block;pointer-events:none;flex:none"><rect width="44" height="25" rx="12.5"/><circle cy="12.5" r="9.5" fill="#e4f1e7"/></svg>';
 const track=toggle.querySelector('rect'),thumb=toggle.querySelector('circle');
 line.append(named('月・太陽の軌跡','orbit','#91b69c'),toggle);root.append(line);
 const controls=[];
 for(const [key,label,min,max,step,icon,color] of [['sunHalo','太陽の眩しさ',0,10,.1,'sun','#e5ba69'],['moonGain','月光増幅倍率',1,200000,1,'moon','#b5c8e0'],['starGain','恒星の明るさ',0,10,.1,'star','#e5ba69']]){
  const group=make('div','border-top:1px solid #40594a;padding-top:16px;display:grid;gap:9px;min-width:0');
  const header=make('label',rowStyle),out=make('output','font-variant-numeric:tabular-nums;white-space:nowrap;font-size:16px');
  const input=make('input','width:100%;min-width:0;height:38px;margin:0;padding:0;touch-action:pan-y');
  input.type='range';input.className='universe-range';input.min=min;input.max=max;input.step=step;input.id='universe-'+key;header.htmlFor=input.id;header.append(named(label,icon,color),out);
  const ends=make('div','display:flex;justify-content:space-between;color:#a7bbae;font-size:12px');ends.append(make('span','',min.toLocaleString('ja-JP')+'×'),make('span','',max.toLocaleString('ja-JP')+'×'));
  group.append(header,input,ends);root.append(group);controls.push({key,input,out});
  input.addEventListener('input',()=>{state[key]=Number(input.value);render();onChange({...state});});
 }
 const reset=make('button','min-height:44px;flex:none;border:1px solid #68766c;border-radius:99px;background:transparent;color:#d5e5d8;touch-action:manipulation;display:flex;align-items:center;justify-content:center;gap:8px;font:600 16px system-ui');reset.type='button';reset.className='universe-reset';reset.innerHTML=engineIcon('reset','currentColor',17);reset.append(doc.createTextNode('初期値に戻す'));root.append(reset);
 function render(){toggle.setAttribute('aria-checked',String(state.guides));track.setAttribute('fill',state.guides?'#397d50':'#46534b');thumb.setAttribute('cx',state.guides?'31.5':'12.5');for(const {key,input,out} of controls){input.value=String(state[key]);input.style.setProperty('--fill',100*(state[key]-Number(input.min))/(Number(input.max)-Number(input.min))+'%');out.textContent=(key==='moonGain'?state[key].toLocaleString('ja-JP'):state[key].toFixed(1))+'×';}}
 toggle.addEventListener('click',()=>{state.guides=!state.guides;render();onChange({...state});});
 reset.addEventListener('click',()=>{state={...UNIVERSE_DEFAULTS};render();onChange({...state});});
 render();return {getSettings:()=>({...state})};
}
