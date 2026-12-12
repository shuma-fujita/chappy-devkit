const $=id=>document.getElementById(id),frame=$('play');
let lastSignature='',currentApi=null;
function classify(r){
 const a=r.samples,b=a?.at(-1),s=r.settings;
 if(r.type!=='pointerup')return {reason:r.type,speed:null,idleMs:null};
 const idle=b?r.t-b.t:null;
 if(!a||a.length<2)return {reason:'samples',speed:null,idleMs:idle};
 if(!Number.isFinite(r.t)||r.t<b.t)return {reason:'time',speed:null,idleMs:idle};
 if(idle>=s.idleMs)return {reason:'idle',speed:null,idleMs:idle};
 const start=Math.max(a[0].t,r.t-s.windowMs);
 if(r.t-start<=0||start>=b.t)return {reason:'window',speed:null,idleMs:idle};
 let i=0;while(i+1<a.length&&a[i+1].t<=start)i++;
 const p=a[i],q=a[i+1],f=q?(start-p.t)/(q.t-p.t):0;
 const x=p.x+(q?q.x-p.x:0)*f,y=p.y+(q?q.y-p.y:0)*f;
 const speed=Math.hypot(b.x-x,b.y-y)*1000/(r.t-start);
 return {reason:r.initialSpeed>0?'active':speed<=s.threshold?'threshold':Math.min(s.maxSpeed,speed-s.threshold)<=s.stopSpeed?'stopSpeed':'unknown',speed,idleMs:idle};
}
const names={active:'発動',samples:'サンプル不足',time:'時刻不整合',idle:'静止判定',window:'速度窓不足',threshold:'速度不足',stopSpeed:'停止速度以下',unknown:'不明',pointercancel:'キャンセル',lostpointercapture:'捕捉解除',clear:'入力リセット','pinch-start':'ピンチ開始',pinch:'ピンチ'};
function refresh(){
 try{
  const api=frame.contentWindow.komorebiControllerResearch;
  if(typeof api?.diagnostics!=='function'){currentApi=null;$('diagnostic-status').textContent='診断口未接続';$('copy-diagnostics').disabled=true;$('clear-diagnostics').disabled=true;return;}
  if(api!==currentApi){currentApi=api;lastSignature='';}
  const rows=api.diagnostics(),sig=rows.length+':'+(rows.at(-1)?.seq??0);
  if(sig===lastSignature)return;lastSignature=sig;
  const data=rows.map(r=>({...r,...classify(r)}));
  const singles=data.filter(r=>r.type==='pointerup'),both=singles.filter(r=>r.overlap),solo=singles.filter(r=>!r.overlap);
  const summary=a=>a.filter(r=>r.initialSpeed>0).length+'/'+a.length;
  $('diagnostic-summary').textContent='慣性診断 ｜ 同時 '+summary(both)+' ｜ 単独 '+summary(solo);
  $('diagnostic-status').textContent='発動数 / 指を離した回数（直近150件以内）。自機は接触の重複を示す。';
  $('copy-diagnostics').disabled=!data.length;$('clear-diagnostics').disabled=false;
  const body=$('diagnostic-rows');body.replaceChildren();
  for(const r of data.slice(-20).reverse()){
   const tr=document.createElement('tr');
   for(const v of [r.overlap?'あり':'なし',r.speed==null?'—':r.speed.toFixed(0),r.idleMs==null?'—':r.idleMs.toFixed(0)+'ms',r.rawSameTime==null?'—':r.rawSameTime+'/'+r.moves,names[r.reason]??r.reason]){
    const td=document.createElement('td');td.textContent=v;tr.append(td);
   }body.append(tr);
  }
  $('diagnostic-json').value=JSON.stringify({schemaVersion:2,source:'Play research diagnostics',rows:data},null,2);
 }catch(e){currentApi=null;$('diagnostic-status').textContent='診断接続失敗：'+e.message;$('copy-diagnostics').disabled=true;$('clear-diagnostics').disabled=true;}
}
frame.addEventListener('load',()=>{lastSignature='';refresh();});setInterval(refresh,500);refresh();
// Keep focus inside the running game iframe: suppress native touch/mouse focus.
const resetButton=$('clear-diagnostics');
function resetHistory(){
 if(resetButton.disabled||!currentApi)return;
 currentApi.clearDiagnostics();lastSignature='';refresh();
}
resetButton.addEventListener('pointerdown',e=>{
 if(e.cancelable)e.preventDefault();
 if(e.pointerType!=='touch'&&e.button===0)resetHistory();
});
resetButton.addEventListener('touchstart',e=>{
 if(e.cancelable)e.preventDefault();
 resetHistory();
},{passive:false});
resetButton.addEventListener('mousedown',e=>e.preventDefault());
// Keyboard and accessibility activation.
resetButton.addEventListener('click',e=>{if(e.detail===0)resetHistory();});
$('copy-diagnostics').addEventListener('click',async()=>{refresh();const f=$('diagnostic-json');try{await navigator.clipboard.writeText(f.value);$('diagnostic-status').textContent='診断ログをコピーしました';}catch{f.focus();f.select();f.setSelectionRange(0,f.value.length);try{if(document.execCommand('copy')){$('diagnostic-status').textContent='診断ログをコピーしました';return;}}catch{}$('diagnostic-status').textContent='選択した診断ログを手動でコピーしてください';}});
