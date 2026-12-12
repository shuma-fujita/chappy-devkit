const $=id=>document.getElementById(id),frame=$('play');
const specs=[
 ['threshold','慣性発生速度閾値',0,360,5,'px/s'],
 ['decay','減衰係数',.12,1.92,.01,'/s'],
 ['stopSpeed','慣性停止速度',1,19,1,'px/s'],
 ['maxSpeed','慣性初速上限',50,550,10,'px/s'],
 ['windowMs','速度算出時間幅',20,380,5,'ms'],
 ['idleMs','静止判定時間',20,380,5,'ms'],
 ['cameraSensitivity','カメラ感度（標準1.00）',.25,1.75,.05,'倍']
];
const RESEARCH_DEFAULTS=Object.freeze({threshold:180,decay:1.02,stopSpeed:10,maxSpeed:300,windowMs:200,idleMs:200,cameraSensitivity:1});
let api=null,defaults=null,values=null,timer=0,attempts=0;
// UI and exported JSON use a dimensionless multiplier; Play bridge uses rad/px.
const CAMERA_BASE=.0055;
function fromPlay(raw){return {...raw,cameraSensitivity:Number((raw.cameraSensitivity/CAMERA_BASE).toFixed(8))};}
function toPlay(next){return Object.hasOwn(next,'cameraSensitivity')?{...next,cameraSensitivity:next.cameraSensitivity*CAMERA_BASE}:next;}
const controls=new Map();
function enable(on){for(const {input} of controls.values())input.disabled=!on;$('reset-tuning').disabled=!on;$('copy-tuning').disabled=!on;}
function render(){
 for(const [k,{input,out,unit}] of controls){input.value=values[k];out.textContent=(k==='cameraSensitivity'?values[k].toFixed(2):values[k])+' '+unit;}
 $('config').value=JSON.stringify(values,null,2);
 const angle=Math.max(0,Math.min(values.maxSpeed,500-values.threshold)-values.stopSpeed)/values.decay*CAMERA_BASE*values.cameraSensitivity*180/Math.PI;
 $('estimate').textContent='500px/s時の水平慣性回転：約'+angle.toFixed(1)+'°（理論値）';
}
function apply(next){try{values=fromPlay(api.set(toPlay(next)));render();$('tuning-status').textContent='反映済み（このゲーム画面のみ）';}catch(e){$('tuning-status').textContent='反映失敗：'+e.message;}}
for(const [k,name,min,max,step,unit] of specs){
 const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
 label.htmlFor='tune-'+k;label.append(document.createTextNode(name),out);
 if(k==='windowMs'||k==='idleMs'){const hint=document.createElement('small');hint.style.display='block';hint.textContent=k==='windowMs'?'指を離す直前の何ms分の移動から速度を求めるか。長いほど平均化される。':'最後の移動イベントから何ms経過すると慣性を禁止するか。速度条件も別途必要。';label.dataset.hint=hint.textContent;}
 Object.assign(input,{id:'tune-'+k,type:'range',min,max,step,disabled:true});
 input.addEventListener('input',()=>apply({[k]:Number(input.value)}));
 $('sliders').append(label);if(label.dataset.hint){const hint=document.createElement('small');hint.style.display='block';hint.textContent=label.dataset.hint;$('sliders').append(hint);}$('sliders').append(input);controls.set(k,{input,out,unit});
}
function connect(){
 clearInterval(timer);api=null;defaults=null;values=null;enable(false);$('config').value='';$('estimate').textContent='';attempts=0;
 $('tuning-status').textContent='調整口接続待機中';
 function check(){
  try{const candidate=frame.contentWindow.komorebiControllerResearch;if(candidate){api=candidate;defaults={...RESEARCH_DEFAULTS};values=fromPlay(candidate.set(toPlay(defaults)));render();enable(true);$('tuning-status').textContent='接続済み・即時反映';clearInterval(timer);return;}}catch(e){$('tuning-status').textContent='接続失敗：'+e.message;clearInterval(timer);return;}
  if(++attempts>=80){clearInterval(timer);$('tuning-status').textContent='調整口未検出。Play公開版を確認してページを再読み込みしてください。';}
 }
 timer=setInterval(check,250);check();
}
frame.addEventListener('load',connect);connect();
$('reset-tuning').addEventListener('click',()=>{if(api)apply(defaults);});
$('copy-tuning').addEventListener('click',async()=>{
 const field=$('config');try{await navigator.clipboard.writeText(field.value);$('tuning-status').textContent='設定値をコピーしました';}catch{field.focus();field.select();field.setSelectionRange(0,field.value.length);try{if(document.execCommand('copy')){$('tuning-status').textContent='設定値をコピーしました';return;}}catch{}$('tuning-status').textContent='選択したJSONを手動でコピーしてください';}
});
