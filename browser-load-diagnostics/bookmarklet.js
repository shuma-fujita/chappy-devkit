(function(){
'use strict';
if(location.protocol!=='https:'){alert('HTTPSの対象ページで実行してください');return;}
const id='chappy-browser-load-diagnostics';
if(document.getElementById(id))return;
const box=document.createElement('section');
box.id=id;
box.style.cssText='position:fixed;inset:8px;z-index:2147483647;background:#fff;color:#17212b;padding:14px;overflow:auto;font:14px/1.5 system-ui;text-align:left;border:2px solid #58677a;border-radius:8px';
const title=document.createElement('h2');title.textContent='Chappy Devkit | Browser load diagnostics';box.append(title);
const note=document.createElement('p');note.textContent='同一オリジンのJSのみ。HTTP取得は読み取り専用。importはコードを実行するため、安全と確認済みのモジュールだけ選択してください。各比較は別の再読み込みで実施。';box.append(note);
const urls=[];
for(const script of document.querySelectorAll('script[type="module"]')){
 if(script.src)urls.push(script.src);
 const regex=/^\s*import\s+(?:[^;\n]+?\s+from\s+)?["']([^"']+)["']/gm;
 for(const match of script.textContent.matchAll(regex)){
  if(!/^(?:https:\/\/|\.{1,2}\/|\/)/.test(match[1]))continue;
  try{urls.push(new URL(match[1],document.baseURI).href);}catch(_){}
 }
}
const safeUrl=value=>{
 const u=new URL(value,document.baseURI);
 if(u.protocol!=='https:'||u.origin!==location.origin||u.username||u.password||!/\.(?:m?js)$/i.test(u.pathname))throw Error('同一オリジンのJS URLのみ指定できます');
 if(u.hash)throw Error('URLフラグメントは指定できません');
 for(const key of u.searchParams.keys())if(key!=='v'&&key!=='_chappy_probe')throw Error('v以外のクエリは診断対象外です');
 return u.href;
};
const candidates=[...new Set(urls.flatMap(u=>{try{return [safeUrl(u)];}catch(_){return [];}}))];
const input=document.createElement('textarea');input.value=candidates.join('\n');input.rows=5;input.style.cssText='width:100%;box-sizing:border-box;font:12px monospace';box.append(input);
const select=document.createElement('select');select.style.cssText='max-width:100%;margin:6px 0';
for(const [v,label] of [['fetch-seq','HTTP 直列（既定キャッシュ）'],['fetch-par','HTTP 並列（既定キャッシュ）'],['fetch-fresh-seq','HTTP 直列（no-store）'],['fetch-fresh-par','HTTP 並列（no-store）'],['import-seq','import 直列（既存URL）'],['import-par','import 並列（既存URL）'],['import-fresh-seq','import 直列（新規URL）'],['import-fresh-par','import 並列（新規URL）']]){const option=document.createElement('option');option.value=v;option.textContent=label;select.append(option);}
box.append(select);
const controls=document.createElement('div');box.append(controls);
const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='margin:4px;padding:8px;color:#17212b;background:#eee;border:1px solid #aaa;border-radius:5px';b.addEventListener('click',fn);controls.append(b);return b;};
const output=document.createElement('textarea');output.readOnly=true;output.rows=16;output.style.cssText='width:100%;box-sizing:border-box;font:12px monospace';box.append(output);
const log=line=>{output.value+=line+'\n';output.scrollTop=output.scrollHeight;};
const cleanError=e=>String(e?.name||'Error')+': '+String(e?.message||e).replace(/https?:\/\/[^\s]+/g,'[URL]');
const timeoutMs=20000;
let running=false,used=false;
const resource=()=>performance.getEntriesByType('resource').filter(e=>{try{return candidates.includes(safeUrl(e.name));}catch(_){return false;}}).map(e=>({url:safeUrl(e.name),start:Math.round(e.startTime),duration:Math.round(e.duration),transfer:e.transferSize,encoded:e.encodedBodySize,protocol:e.nextHopProtocol||'unknown',responseStart:Math.round(e.responseStart)}));
const run=button('計測開始',async()=>{
 if(running||used)return;
 let list;
 try{list=[...new Set(input.value.split(/\s+/).filter(Boolean).map(safeUrl))];if(!list.length||list.length>50)throw Error('1〜50件を指定してください');}catch(e){log(cleanError(e));return;}
 const mode=select.value,isImport=mode.startsWith('import'),fresh=mode.includes('fresh'),parallel=mode.endsWith('par');
 if(isImport&&!confirm('指定JSをこのページ上で実行します。安全なモジュールだけ指定しましたか？ 新規URLではトップレベル処理が再実行されます。'))return;
 running=true;used=true;run.disabled=true;input.disabled=true;select.disabled=true;
 output.value='';
 log('browser-load-diagnostics v1');
 log('page='+location.origin+location.pathname+' mode='+mode+' targets='+list.length+' timeout_ms='+timeoutMs);
 log('userAgent='+navigator.userAgent);
 log('original resource timing='+JSON.stringify(resource()));
 const start=performance.now();
 const probe=async(url,index)=>{
  const t=performance.now();let timer,controller,phase=isImport?'import':'fetch';
  try{
   let result;
   if(isImport){
    const u=new URL(url);
    if(fresh)u.searchParams.set('_chappy_probe',String(Date.now())+'-'+index);
    result=await Promise.race([import(u.href),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('import pending after timeout (not cancelled)')),timeoutMs);})]);
    log('OK '+Math.round(performance.now()-t)+'ms '+url+' exports='+Object.keys(result).length);
   }else{
    controller=new AbortController();timer=setTimeout(()=>controller.abort(),timeoutMs);
    const response=await fetch(url,{method:'GET',credentials:'omit',cache:fresh?'no-store':'default',redirect:'error',signal:controller.signal});
    const headersMs=Math.round(performance.now()-t);
    const body=await response.arrayBuffer();
    const type=response.headers.get('content-type')||'';
    log((response.ok&&/javascript|ecmascript/i.test(type)?'OK':'FAIL')+' '+Math.round(performance.now()-t)+'ms '+url+' status='+response.status+' headers_ms='+headersMs+' bytes='+body.byteLength+' type='+type+' age='+(response.headers.get('age')||'-')+' cache='+(response.headers.get('x-cache')||'-'));
   }
  }catch(e){log('FAIL '+Math.round(performance.now()-t)+'ms '+url+' phase='+phase+' '+cleanError(e));}
  finally{clearTimeout(timer);}
 };
 try{
  if(parallel)await Promise.all(list.map(probe));
  else for(let i=0;i<list.length;i++)await probe(list[i],i);
  log('total_ms='+Math.round(performance.now()-start));
  log('final resource timing='+JSON.stringify(resource()));
 }finally{running=false;log('完了。別条件はページを再読み込みして再実行してください。');}
});
button('コピー',async()=>{try{await navigator.clipboard.writeText(output.value);alert('コピーしました');}catch(_){output.focus();output.select();output.setSelectionRange(0,output.value.length);try{document.execCommand('copy');}catch(_){}}});
button('閉じる',()=>{if(!running)box.remove();});
log('準備完了。HTTP計測はそのまま開始可能。import比較は安全なJSだけ残して実行。');
document.body.append(box);
})();
