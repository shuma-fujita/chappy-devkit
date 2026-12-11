import * as github from '../js/github.js?v=20261205-svg-css-v4';
import {checkedLogoExtension,rasterMimeType,isSafeEmbeddedRasterDataUrl,isSafeSvgStyle,SVG_FILTER_ELEMENTS,safeSvgEffectAttribute,validRegistryDomain,compactLogoIndexRecord} from './upload-formats.js?v=20261205-svg-effects-v1';
import {makeLogoSelection,pickerTargetOrigin} from './picker.js';
import {logoFilename,normalizeLogoMetadata} from './logo-metadata.js?v=20261204-metadata-v3';
const product=document.documentElement.dataset.mode==='product';
const pickerParams=new URLSearchParams(location.search);
const pickerMode=product&&pickerParams.get('view')==='picker';
const editorPickerMode=pickerMode&&pickerParams.get('editor')==='1';
const linkedPickerDomain=editorPickerMode?pickerParams.get('linked'):'';
function editorInitialSettings(){
 if(!editorPickerMode||!linkedPickerDomain)return null;
 const raw=pickerParams.get('display')||'';
 if(raw.length>1000)return null;
 try{
  const value=JSON.parse(raw);
  if(!value||typeof value!=='object'||Array.isArray(value)||
     Object.keys(value).some(k=>!['horizontal','symbol'].includes(k)))return null;
  const output={};
  for(const type of ['horizontal','symbol']){
   const item=value[type];
   if(item===undefined)continue;
   if(!item||typeof item!=='object'||Array.isArray(item)||
      Object.keys(item).some(k=>!['reversed','background'].includes(k))||
      item.reversed!==undefined&&typeof item.reversed!=='boolean'||
      item.background!==undefined&&item.background!=='auto'&&
       !(typeof item.background==='string'&&/^#[0-9a-f]{6}$/i.test(item.background)))return null;
   output[type]={reversed:item.reversed===true,
    background:item.background==='auto'?null:item.background||null};
  }
  return output;
 }catch{return null}
}
const linkedPickerSettings=editorInitialSettings();
const base='https://shuma-fujita.github.io/chappy-devkit/logo-registry/';
const types=['horizontal','symbol'],names=['横長ロゴ','シンボルロゴ'];
const $=id=>document.getElementById(id);
// Show an actual public Registry logo in mock without requiring uploads.
let rows=product?[]:[
 {id:'d25d6c58-04bf-44b5-989d-a5339343fbb8',brand:'鳥貴族',domain:'torikizoku.co.jp'},
 {id:'3c651d5b-6220-41f8-a8e5-ab76809e8559',brand:'ほけんの窓口',domain:'hokennomadoguchi.com'}
];
let editing=null,uploads=[null,null],sources=['',''],busy=false;
const detailCache=new Map(),detailPending=new Map(),detailErrors=new Map();
let listingGeneration=0;
const mockAssets=new Map();
// Preview choices are session-only; preserve them while product details load lazily.
const simulatorSessions=new Map();
// Use the actual Komorebi P154 reverse implementation for reference previews.
// Neither image bytes nor configuration are saved by this preview.
const KOMOREBI_REVERSE_URL='https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@c235e5e3f67e6a377457597ae648a5fb8dc90c90/komorebi3d/maps/logo-color-reverse.js';
let sharedReversePromise=null,sharedReverseUtils=null;
function loadSharedReverse(){
 if(!sharedReversePromise)sharedReversePromise=import(KOMOREBI_REVERSE_URL).then(module=>{
  sharedReverseUtils=module;return module;
 }).catch(error=>{
  sharedReversePromise=null;throw error;
 });
 return sharedReversePromise;
}
document.body.innerHTML='<main><header><div><small>CHAPPY DEVKIT / LOGO REGISTRY</small><h1>Logo Registry</h1></div><span class="tag" id="mode"></span></header><p>ブランドのロゴを探す・登録する・管理する。</p><nav id="nav"><button data-tab="search" aria-selected="true">検索・一覧</button><button data-tab="register">新規登録</button><button data-tab="manage">管理・承認</button></nav><div class="card" id="auth"><strong>管理者モード</strong><p id="authText" class="muted"></p><div class="line" id="loginBox"><input id="token" type="password" autocomplete="off" placeholder="GitHub fine-grained PAT"><button id="login">認証</button></div><button id="logout" hidden>ログアウト</button></div><section id="search"><label>ブランド名 / ドメイン<input id="query" placeholder="FamilyMart / family.co.jp"></label><div id="results"></div></section><section id="register" hidden><form class="card" id="form"><h2 id="formTitle">ブランド登録</h2><label>ブランド名（任意）<input name="brand" maxlength="150"></label><label>Wikidata QID（任意）<input name="qid" pattern="Q[0-9]+" placeholder="Q123"></label><label>ドメイン（必須）<input name="domain" placeholder="example.co.jp" required></label><label>利用条件・権利情報（任意）<input name="rights"></label><div id="newlogos" class="logos"></div><div class="line"><button id="save" class="primary">保存する</button><button type="button" id="cancel" hidden>キャンセル</button></div><p id="saveStatus" role="status" aria-live="polite"></p><p id="help" class="muted"></p></form></section><section id="manage" hidden><h2>管理・承認</h2><p id="manageHelp"></p><div id="queue"></div></section><p id="notice" role="status" aria-live="polite"></p><footer id="footer" class="muted"></footer></main>';
$('mode').textContent=pickerMode?'PICKER · 公開選択':product?'PRODUCT · 公開閲覧':'MOCK · 管理者（仮）';
$('help').textContent=product?'保存するとGitHub mainに自動コミットされます。Pages反映は別途です。':'この画面内の仮保存です。再読み込みで消えます。';
$('footer').textContent=pickerMode?'公開ロゴの選択専用。登録・編集・保存は行いません。':product?'公開リポジトリの登録データは誰でも閲覧可能。トークンはメモリ内だけで保持します。':'UI検証専用。FamilyMartは説明用サンプルです。';
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
if(pickerMode){
 document.querySelector('main>p').textContent='ロゴ画像をタップして選択。単独利用ではJSONをコピーできます。';
 $('nav').hidden=true;$('auth').hidden=true;
 $('query').value=(pickerParams.get('q')||'').slice(0,150);
 const panel=el('section',undefined,'card picker-result');panel.id='pickerResult';panel.hidden=true;
 panel.append(el('h2','選択結果'));
 const json=el('pre');json.id='pickerJson';panel.append(json);
 const copy=el('button','JSONをコピー','primary');copy.type='button';
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(json.textContent);notice('JSONをコピーしました')}
  catch{notice('コピーできませんでした。表示されたJSONを手動でコピーしてください')}
 };
 panel.append(copy);$('search').after(panel);
}
function pickerSelect(selection,settings=null){
 if(!pickerMode||!selection)return;
 const payload=editorPickerMode&&settings?{
  ...selection,version:2,logos:{horizontal:settings.horizontal,symbol:settings.symbol}
 }:selection;
 $('pickerResult').hidden=false;
 $('pickerJson').textContent=JSON.stringify(payload,null,2);
 const origin=pickerTargetOrigin(document.referrer,pickerParams.get('targetOrigin')||'');
 if(window.parent!==window&&origin){
  try{window.parent.postMessage(payload,origin);notice('親画面へ選択通知を送信しました。JSONもコピーできます。');return}
  catch{/* Manual JSON fallback. */}
 }
 notice('選択結果を表示しました。JSONをコピーできます。');
}
function notice(text){$('notice').textContent=text; if($('register')&&!$('register').hidden)$('saveStatus').textContent=text}
function writable(){return !product||github.authenticated()}
function authUI(){
 $('authText').textContent=product?(writable()?'管理者認証済み':'閲覧は公開。登録・編集・削除は管理者トークンで認証してください。'):'モックでは認証不要です。';
 $('loginBox').hidden=!product||writable();$('logout').hidden=!product||!writable();
 $('manageHelp').textContent=writable()?'ブランドの編集・削除':'認証すると編集・削除できます。';
 $('save').disabled=busy||!writable();
 $('save').textContent=busy?'保存中…':!writable()?'管理者認証が必要':'保存する';
}
$('login').onclick=async()=>{try{$('login').disabled=true;await github.login($('token').value);$('token').value='';notice('認証に成功しました');await refresh()}catch(e){notice(e.message)}finally{$('login').disabled=false;authUI();render()}};
$('logout').onclick=()=>{github.logout();authUI();render();notice('ログアウトしました')};
function tab(id){for(const n of ['search','register','manage'])$(n).hidden=n!==id;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===id)));render()}
$('nav').onclick=e=>{if(e.target.dataset.tab)tab(e.target.dataset.tab)};
function fileURL(r,type){return base+'logos/'+encodeURIComponent(r.domain)+'/'+encodeURIComponent(logoFilename(type,r.logos[type]))}
function imageURL(r,type){
 const key=r.domain+'/'+logoFilename(type,r.logos[type]);
 return !product&&mockAssets.has(key)?mockAssets.get(key):fileURL(r,type);
}
function sourceOK(s){if(!s)return true;try{return ['https:','http:'].includes(new URL(s).protocol)}catch{return false}}
// Preview-only matte extraction. Reverse color choices still come exclusively
// from Komorebi's shared reverseCommonsColors() implementation.
function grid(root,images,links,edit=false,sample=false,onSelect=null,reference=false,simulatorId=null,simulatorDomain=null){
 root.replaceChildren();
 // Both mock and product search cards use the same single-preview simulator.
 const singleSimulator=reference&&(!pickerMode||editorPickerMode)&&!sample;
 root.classList.toggle('simulator-single',singleSimulator);
 let simState=null;
 if(singleSimulator&&simulatorId){
  simState=simulatorSessions.get(simulatorId);
  if(!simState){
   const preset=editorPickerMode&&simulatorDomain===linkedPickerDomain?linkedPickerSettings:null;
   simState={selected:0,logos:types.map(type=>({
    reversed:preset?.[type]?.reversed===true,
    background:preset?.[type]?.background||null
   }))};
   simulatorSessions.set(simulatorId,simState);
  }
 }
 const simulatorPanels=[],simulatorTabs=[];
 if(singleSimulator){
  const tabs=el('div',undefined,'simulator-logo-tabs');
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','プレビューするロゴ種別');
  types.forEach((type,index)=>{
   const button=el('button',type==='horizontal'?'Horizontal':'Symbol','simulator-logo-tab');
   button.type='button';
   button.setAttribute('aria-pressed',String(index===(simState?.selected||0)));
   button.onclick=()=>{
    if(simState)simState.selected=index;
    simulatorPanels.forEach((panel,i)=>{panel.hidden=i!==index});
    simulatorTabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===index)));
   };
   simulatorTabs.push(button);tabs.append(button);
  });
  root.append(tabs);
 }
 types.forEach((t,i)=>{
  const selectable=Boolean(onSelect&&images[i]);
  // Search references only; registration/editing, management and Picker remain unchanged.
  const simulatorEnabled=singleSimulator;
  const box=el('div'),p=el(selectable?'button':'div',undefined,selectable?'preview picker-choice':'preview'),info=el('p','未選択','muted');
  if(singleSimulator){box.hidden=i!==(simState?.selected||0);simulatorPanels.push(box)}
  if(selectable){p.type='button';p.disabled=true;p.setAttribute('aria-label',names[i]+'を選択');p.onclick=()=>onSelect(t)}
  p.dataset.previewBackground='checker';
  if(singleSimulator){
   box.append(p);
  }else{
   // Inspection-only white/black/checker buttons stay in Picker and editors.
   const background=el('div',undefined,'preview-background');
   background.setAttribute('role','group');
   background.setAttribute('aria-label',names[i]+'のプレビュー背景');
   for(const [value,label] of [['checker','市松'],['light','白'],['dark','黒']]){
    const button=el('button',label,'preview-background-choice');
    button.type='button';
    button.setAttribute('aria-pressed',String(value==='checker'));
    button.onclick=()=>{
     p.dataset.previewBackground=value;
     for(const option of background.children)
      option.setAttribute('aria-pressed',String(option===button));
    };
    background.append(button);
   }
   box.append(el('strong',names[i]),p,background);
  }
  // Hold the untouched source image; switching modes never edits the original.
  let sourceImage=null,loadGeneration=0,reverseGeneration=0;
  let reversed=simState?.logos[i].reversed===true;
  let sourceLogoLayer=null;
  // A preview background is an explicit user choice, not a guessed color.
  // Null leaves the source image untouched over the transparency checkerboard.
  let previewBackground=simState?.logos[i].background||null,reverseBackground=null;
  const validHex=value=>/^#[0-9a-f]{6}$/i.test(value);
  let backgroundValue=null,vectorResult=false,vectorCutout=false;
  const paintBackground=()=>{
   // Match the full preview surface to the shared reverse result when no
   // override is chosen; an untouched transparent image retains checkerboard.
   const color=reversed&&vectorResult?(vectorCutout?null:reverseBackground):previewBackground||(reversed?reverseBackground:null);
   if(color){
    p.style.background=color;
    p.dataset.previewBackground='custom';
   }else{
    p.style.removeProperty('background');
    p.dataset.previewBackground='checker';
   }
   if(backgroundValue)backgroundValue.textContent=previewBackground||
    (reversed&&reverseBackground?'Reverse背景 '+reverseBackground:'指定なし（市松模様）');
  };
  const reverseStatus=el('p','','preview-reverse-status');
  const isVector=()=>!!sourceImage&&/\.svg(?:[?#]|$)/i.test(sourceImage.src);
  const displayVector=async(generation)=>{
   const source=sourceImage;
   try{
    const algorithms=await loadSharedReverse();
    const response=await fetch(source.src,{credentials:'omit'});
    if(!response.ok)throw new Error('SVG fetch failed');
    const vector=algorithms.reverseSvgColors(validateSVG(await response.text()),{reversed,background:previewBackground,image:source});
    if(!vector)throw new Error('未対応のSVG構造');
    const image=el('img');image.alt=source.alt;
    image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(vector.svg);
    await image.decode();
    if(generation!==reverseGeneration||!p.isConnected)return;
    p.replaceChildren(image);
    vectorResult=true;vectorCutout=vector.transparentCutout===true;
    reverseBackground=vector.background===null?null:'#'+vector.background.toString(16).padStart(6,'0').toUpperCase();
    // The SVG already contains the masked background inside its viewBox.
    // Extend only the outside of the image box, leaving its transparent holes
    // untouched. The preview clips the spread to its own bounds.
    if(reversed&&vectorCutout&&reverseBackground)
     image.style.boxShadow='0 0 0 100vmax '+reverseBackground;
    paintBackground();
    reverseStatus.textContent=reversed?'SVG直接Reverse（ベクター表示）':'SVG直接背景分離（ベクター表示）';
   }catch(error){
    if(generation!==reverseGeneration||!p.isConnected)return;
    vectorResult=false;vectorCutout=false;p.replaceChildren(source);paintBackground();
    reverseStatus.textContent='SVG直接処理未対応：元SVGを表示（Canvas不使用）';
   }
  };
  const displayOriginal=()=>{
   if(!sourceImage)return;
   if(isVector()){
    p.replaceChildren(sourceImage);paintBackground();
    if(previewBackground)void displayVector(++reverseGeneration);
    return;
   }
   if(previewBackground){
    if(!sourceLogoLayer){
     try{sourceLogoLayer=sharedReverseUtils?.separateLogoLayer(sourceImage,sourceImage,null)||null}
     catch{/* Keep the source if browser pixel readback is unavailable. */}
     if(!sourceLogoLayer&&!sharedReverseUtils){
      const stillSource=sourceImage;
      void loadSharedReverse().then(()=>{
       if(stillSource===sourceImage&&!reversed&&previewBackground&&p.isConnected)
        displayOriginal();
      }).catch(()=>{});
     }
    }
    p.replaceChildren(sourceLogoLayer||sourceImage);
   }else p.replaceChildren(sourceImage);
   paintBackground();
  };
  const applyReverse=async()=>{
   const generation=++reverseGeneration;
   reverseBackground=null;vectorResult=false;vectorCutout=false;
   if(!sourceImage){paintBackground();return}
   if(!reversed){
    displayOriginal();
    reverseStatus.textContent='元画像を表示中（設定は保存されません）';
    return;
   }
   paintBackground();
   reverseStatus.textContent='KomorebiのP154共通処理を実行中…';
   try{
    const algorithms=await loadSharedReverse();
    if(generation!==reverseGeneration||!p.isConnected)return;
    if(isVector()){await displayVector(generation);return;}
    const result=algorithms.reverseCommonsColors(sourceImage);
    if(generation!==reverseGeneration||!p.isConnected)return;
    if(!result){
     p.replaceChildren(sourceImage);
     paintBackground();
     reverseStatus.textContent='この画像では変換対象を検出できませんでした（元画像を表示）。';
     return;
    }
    // Shared Reverse output, with its background removed for both UI modes.
    let layer=null;
    try{layer=algorithms.separateLogoLayer(sourceImage,result.image,result.background)}
    catch{/* Fall back to the shared reverse image if separation fails. */}
    p.replaceChildren(layer||result.image);
    reverseBackground='#'+result.background.toString(16).padStart(6,'0').toUpperCase();
    paintBackground();
    reverseStatus.textContent=layer?
     'Reverseロゴと背景を分離して表示中（Canvas）':
     '背景を分離できない画像のため従来表示を使用中';
   }catch(error){
    if(generation!==reverseGeneration||!p.isConnected)return;
    displayOriginal();
    reverseStatus.textContent='共通reverseを実行できません：'+String(error?.message||error).slice(0,140);
   }
  };
  if(simulatorEnabled){
   const reverseControls=el('div',undefined,'preview-reverse');
   reverseControls.setAttribute('role','group');
   reverseControls.setAttribute('aria-label',names[i]+'のreverseプレビュー（保存されません）');
   for(const [value,label] of [[false,'OFF'],[true,'ON']]){
    const button=el('button',label,'preview-reverse-choice');
    button.type='button';
    button.setAttribute('aria-pressed',String(value===reversed));
    button.onclick=()=>{
     reversed=value;
     if(simState)simState.logos[i].reversed=value;
     for(const control of reverseControls.children)
      control.setAttribute('aria-pressed',String(control===button));
     void applyReverse();
    };
    reverseControls.append(button);
   }
   reverseStatus.textContent='画像を選択するとReverseを確認できます。設定・画像は保存されません。';
   {
    const heading=el('strong','表示シミュレーター','simulator-heading');
    const reverseRow=el('div',undefined,'simulator-row');
    reverseRow.append(el('span','Reverse','simulator-label'),reverseControls);
    const backgroundHeading=el('div','背景色','simulator-label simulator-background-title');
    const manualWrap=el('div',undefined,'simulator-manual');
    const colorInput=el('input');colorInput.type='color';colorInput.value=previewBackground||'#FFFFFF';
    colorInput.setAttribute('aria-label',names[i]+'の背景色を選択');
    const backgroundHexInput=el('input');backgroundHexInput.type='text';backgroundHexInput.value=previewBackground||'';
    backgroundHexInput.placeholder='#RRGGBB';backgroundHexInput.maxLength=7;
    backgroundHexInput.setAttribute('aria-label',names[i]+'の背景色HEX');
    const colorError=el('small','','simulator-error');
    const swatches=el('div',undefined,'simulator-swatches');
    const sampleColors=[null,'#FFFFFF','#252525','#E6BD35','#422212','#9C2636','#283B58'];
    const syncSwatches=()=>{
     for(const button of swatches.children)
      button.setAttribute('aria-pressed',String(button.dataset.color===(previewBackground||'')));
    };
    const setBackground=color=>{
     previewBackground=color;
     if(simState)simState.logos[i].background=color;
     colorInput.value=color||'#FFFFFF';backgroundHexInput.value=color||'';
     colorError.textContent='';syncSwatches();
     if(isVector())void applyReverse();
     else if(!reversed)displayOriginal();
     else paintBackground();
    };
    for(const color of sampleColors){
     const swatch=el('button',undefined,'simulator-swatch');
     swatch.type='button';swatch.dataset.color=color||'';
     swatch.title=color||'背景色指定なし';
     swatch.setAttribute('aria-label',color?'背景色 '+color:'背景色指定なし');
     if(color)swatch.style.backgroundColor=color;
     else swatch.classList.add('simulator-swatch-transparent');
     swatch.setAttribute('aria-pressed',String(color===previewBackground));
     swatch.onclick=()=>setBackground(color);
     swatches.append(swatch);
    }
    colorInput.oninput=()=>setBackground(colorInput.value.toUpperCase());
    backgroundHexInput.oninput=()=>{
     const value=backgroundHexInput.value.trim().toUpperCase();
     if(!value){setBackground(null);return}
     if(validHex(value)){
      previewBackground=value;
      if(simState)simState.logos[i].background=value;
      colorInput.value=value;syncSwatches();
      if(isVector())void applyReverse();
      else if(!reversed)displayOriginal();
      else paintBackground();
      colorError.textContent='';
     }else colorError.textContent='背景色は #RRGGBB で指定してください';
    };
    manualWrap.append(swatches,colorInput,backgroundHexInput,colorError);
    const resultRow=el('div',undefined,'simulator-row');
    resultRow.append(el('span','選択中の背景','simulator-label'));
    backgroundValue=el('strong',previewBackground||'指定なし（市松模様）','simulator-background-value');
    resultRow.append(backgroundValue);
    const resetButton=el('button','条件をリセット','simulator-reset');
    resetButton.type='button';
    resetButton.onclick=()=>{
     reversed=false;
     if(simState)simState.logos[i].reversed=false;
     setBackground(null);
     [...reverseControls.children].forEach((button,index)=>button.setAttribute('aria-pressed',String(index===0)));
     void applyReverse();
    };
    box.append(heading,resetButton,reverseRow,backgroundHeading,manualWrap,resultRow,reverseStatus);
   }
  }
  const show=()=>{
   const generation=++loadGeneration;
   ++reverseGeneration;sourceImage=null;sourceLogoLayer=null;p.replaceChildren();
   if(images[i]){
    const image=el('img');image.alt=names[i];
    // sandbox="allow-scripts" gives the editor Picker an opaque origin.
    // Explicit anonymous CORS must be set BEFORE src, or drawImage() taints
    // the reverse canvas and getImageData() throws SecurityError in Safari.
    if(editorPickerMode)image.crossOrigin='anonymous';
    image.onload=()=>{
     if(generation!==loadGeneration||!p.isConnected)return;
     sourceImage=image;
     if(simulatorEnabled)paintBackground()
     info.textContent=image.naturalWidth+' × '+image.naturalHeight+' px / 比率 '+(image.naturalWidth/image.naturalHeight).toFixed(2);
     if(selectable)p.disabled=false;
     if(simulatorEnabled)void applyReverse();
    };
    image.onerror=()=>{
     if(generation!==loadGeneration||!p.isConnected)return;
     info.textContent='読み込み失敗';
     if(selectable)p.disabled=true;
     if(simulatorEnabled)reverseStatus.textContent='画像を読み込めないためreverseを実行できません。';
    };
    image.src=images[i];p.append(image);
   }else{
    p.append(el('span',sample?(i?'FM':'FamilyMart'):'画像なし',sample?'placeholder':'muted'));
    info.textContent=sample?'説明用サンプル':'未選択';
    if(simulatorEnabled)reverseStatus.textContent='画像を選択するとreverseを確認できます。設定・画像は保存されません。';
   }
  };
  show();box.append(info);
  if(singleSimulator&&!images[i])info.textContent='このロゴ種別は未登録です';
  if(edit){
   const up=el('div',undefined,'upload'),input=el('input');input.type='file';// Do not filter the iOS Files picker: validate the chosen file ourselves.
   input.removeAttribute('accept');input.setAttribute('aria-label',names[i]+'を選択');
   const status=el('p','','upload-status');
   status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   const report=(message,error=false)=>{status.textContent=message;status.classList.toggle('is-error',error)};
   let changeId=0,failed=false;
   input.onclick=()=>{
    // After an error, allow Chrome to fire change when selecting the same file again.
    if(failed){input.value='';failed=false}
    report('ファイル選択中… 選択後、ここに読み込み状況が表示されます。');
   };
   input.addEventListener('cancel',()=>report('ファイル選択をキャンセルしました。既存のロゴは変更していません。'));
   input.onchange=async()=>{
    const id=++changeId,file=input.files?.[0];
    if(!file){report('ファイルを受け取れませんでした。ファイルを選択し直してください。',true);return}
    const filename=file.name.slice(0,150);
    report('「'+filename+'」を選択しました（'+file.size.toLocaleString()+' B）。確認中…');
    try{
     const data=await prepareFile(file,step=>{
      if(id===changeId&&input.isConnected)report('「'+filename+'」：'+step);
     });
     if(id!==changeId||!input.isConnected){URL.revokeObjectURL(data.preview);return}
     uploads[i]=data;images[i]=data.preview;show();failed=false;
     report('「'+filename+'」の画像確認が完了しました。保存時に反映します。');
     notice('プレビューを更新しました。保存時に反映します');
    }catch(error){
     if(id!==changeId||!input.isConnected)return;
     failed=true;
     // Keep the native filename visible after an error. Do not silently clear
     // input.value; the next click will reset it to permit re-selecting.
     report('「'+filename+'」を読み込めません：'+String(error?.message||error),true);
     notice('ロゴ画像の確認に失敗しました。画像選択欄の下に原因を表示しました。');
    }
   };
   up.append(el('small','アップロード · SVG / PNG / WebP / JPG / JPEG / AVIF（5MB以下）'),input,status);
   const clear=el('button','画像を削除');clear.type='button';clear.onclick=()=>{
    changeId++;failed=false;input.value='';uploads[i]={remove:true};images[i]=null;show();
    report('画像を削除対象にしました。保存すると反映されます。');
   };
   box.append(up,clear);
  }
  if(onSelect){root.append(box);return}
  const label=el('label','出典URL（任意）'),input=el('input'),a=el('a','出典を開く');
  input.type='url';input.value=links[i]||'';input.placeholder='https://...';input.disabled=!edit;
  a.target='_blank';a.rel='noopener noreferrer';a.style.color='#80c9ff';
  const sync=()=>{if(edit)sources[i]=input.value.trim();const val=input.value.trim();const ok=!!val&&sourceOK(val);a.hidden=!ok;if(ok)a.href=val;else a.removeAttribute('href');if(edit)input.setCustomValidity(sourceOK(val)?'':'HTTP/HTTPSのURLを入力してください')};
  input.oninput=sync;sync();label.append(input);box.append(label,a);root.append(box);
 });
}
// Search index is small. Fetch metadata only for cards near the viewport.
async function loadDetail(summary){
 const id=summary.id;
 if(detailCache.has(id))return detailCache.get(id);
 if(detailPending.has(id))return detailPending.get(id);
 const generation=listingGeneration;
 const job=(async()=>{
  if(!validRegistryDomain(summary.domain))throw new Error('不正なドメイン');
  const response=await fetch(base+'logos/'+encodeURIComponent(summary.domain)+'/metadata.json',{cache:'no-store'});
  if(!response.ok)throw new Error('詳細取得 HTTP '+response.status);
  const record=normalizeLogoMetadata(await response.json());
  if(record.id!==summary.id||record.domain!==summary.domain||record.brand!==summary.brand)
   throw new Error('詳細と検索インデックスが一致しません');
  if(generation===listingGeneration){detailCache.set(id,record);detailErrors.delete(id);render()}
  return record;
 })().catch(error=>{
  if(generation===listingGeneration){detailErrors.set(id,error.message);render()}
  return null;
 }).finally(()=>{if(detailPending.get(id)===job)detailPending.delete(id)});
 detailPending.set(id,job);
 return job;
}
const detailObserver=typeof IntersectionObserver==='function'?
 new IntersectionObserver(entries=>{
  for(const entry of entries)if(entry.isIntersecting){
   detailObserver.unobserve(entry.target);
   const summary=rows.find(row=>row.id===entry.target.dataset.logoId);
   if(summary)loadDetail(summary);
  }
 },{rootMargin:'250px'}):null;
function card(summary,manage){
 const r=detailCache.get(summary.id)||(summary.sample?summary:null);
 const c=el('article',undefined,'card');
 c.append(el('h2',summary.brand||summary.domain),el('p',[r?.qid,summary.domain].filter(Boolean).join(' · ')));
 if(!r){
  c.append(el('p',detailErrors.has(summary.id)?
   '詳細を取得できません：'+detailErrors.get(summary.id):'詳細を読み込んでいます…','muted'));
  if(!detailErrors.has(summary.id)){
   c.dataset.logoId=summary.id;
   if(detailObserver)detailObserver.observe(c);else loadDetail(summary);
  }
  return c;
 }
 const g=el('div',undefined,'logos');c.append(g);
 const selection=pickerMode?makeLogoSelection(r.domain):null;
 grid(g,types.map(t=>r.logos[t]?imageURL(r,t):null),
  types.map(t=>r.logos[t]?.source||''),false,r.sample,
  selection?type=>pickerSelect(selection,editorPickerMode?{
   selected:type,
   horizontal:{reversed:simulatorSessions.get(summary.id)?.logos[0].reversed===true,
    background:simulatorSessions.get(summary.id)?.logos[0].background||'auto'},
   symbol:{reversed:simulatorSessions.get(summary.id)?.logos[1].reversed===true,
    background:simulatorSessions.get(summary.id)?.logos[1].background||'auto'}
  }:null):null,!manage,summary.id,r.domain);
 c.append(el('p','利用条件：'+(r.rights||'未確認'),'muted'));
 if(!pickerMode&&manage&&writable()&&!r.sample){
  const e=el('button','編集'),d=el('button','削除');
  e.onclick=()=>edit(r);d.onclick=()=>remove(r);c.append(e,d);
 }else if(!pickerMode&&!manage&&!r.sample){
  for(const type of types){
   if(!r.logos[type])continue;
   const b=el('button',(type==='horizontal'?'横長':'シンボル')+' URLをコピー');
   b.onclick=async()=>{const url=fileURL(r,type);try{await navigator.clipboard.writeText(url);notice('URLをコピーしました')}catch{notice(url)}};
   c.append(b);
  }
 }
 return c;
}
function render(){
 // Avoid retaining removed cards as the query and visible results change.
 if(detailObserver)detailObserver.disconnect();
 const q=$('query').value.toLocaleLowerCase().trim();
 const found=rows.filter(r=>(r.brand+' '+r.domain).toLocaleLowerCase().includes(q)&&
  (!pickerMode||makeLogoSelection(r.domain))).reverse();
 $('results').replaceChildren(...(found.length?found.map(r=>card(r,false)):
  [el('p',pickerMode?'選択可能なロゴがありません':'該当なし')]));
 if(!pickerMode)$('queue').replaceChildren(...rows.filter(r=>!r.sample).reverse().map(r=>card(r,true)));
 authUI();
}
$('query').oninput=render;
function reset(){
 editing=null;uploads=[null,null];sources=['',''];$('form').reset();$('formTitle').textContent='ブランド登録';$('form').elements.domain.readOnly=false;$('cancel').hidden=true;grid($('newlogos'),[null,null],sources,true);
}
$('cancel').onclick=()=>{reset();tab('search')};
function edit(r){
 editing=r;uploads=[null,null];sources=types.map(t=>r.logos[t]?.source||'');
 for(const key of ['brand','qid','domain','rights'])$('form').elements[key].value=r[key]||'';
 $('form').elements.domain.readOnly=true;$('formTitle').textContent='ブランド編集';$('cancel').hidden=false;
 grid($('newlogos'),types.map(t=>r.logos[t]?imageURL(r,t):null),sources,true);
 tab('register');notice('ドメイン変更はフォルダ移動が必要なため、現在は削除して再登録してください。');
}
function domainOf(input){
 const domain=String(input||'').trim().toLowerCase();
 if(!validRegistryDomain(domain))throw new Error('ドメインは必須です。example.co.jp 形式で入力してください');
 return domain;
}
function validateSVG(text){
 if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text))throw new Error('外部定義付きのSVGには対応していません');
 const xml=new DOMParser().parseFromString(text,'image/svg+xml');
 if(xml.querySelector('parsererror'))throw new Error('SVGの形式が不正です');
 const tags=new Set(['style','svg','g','path','rect','circle','ellipse','polygon','polyline','line','text','tspan','defs','clipPath','mask','linearGradient','radialGradient','stop','title','desc','use','pattern','image',...SVG_FILTER_ELEMENTS]);
 const attrs=/^(xmlns|viewBox|width|height|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|d|points|fill|fill-rule|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-dasharray|stroke-opacity|fill-opacity|opacity|transform|preserveAspectRatio|id|offset|stop-color|stop-opacity|gradientUnits|gradientTransform|patternUnits|patternContentUnits|patternTransform|clip-path|mask|font-size|font-family|font-weight|text-anchor|href|version|class)$/;
 const xlinkNS='http://www.w3.org/1999/xlink';
 let strippedMetadata=false;
 function check(e){
  if(e.localName==='style'){
   if(e.attributes.length||e.children.length||!isSafeSvgStyle(e.textContent))throw new Error('SVGのCSS指定が許可されていません');
   return;
  }
  if(e.namespaceURI!=='http://www.w3.org/2000/svg'||!tags.has(e.localName))throw new Error('SVGの要素が許可されていません: '+e.localName);
  if(SVG_FILTER_ELEMENTS.includes(e.localName)&&e.localName!=='filter'&&e.parentElement?.localName!=='filter')
   throw new Error('SVGフィルターの構造が不正です');
  const refs=[...e.attributes].filter(a=>a.name==='href'||a.name==='xlink:href');
  if(e.localName==='image'&&refs.length!==1)throw new Error('SVG画像の参照指定が不正です');
  for(const a of [...e.attributes]){
   if(a.name==='xmlns'&&a.value==='http://www.w3.org/2000/svg')continue;
   if(e===xml.documentElement&&a.name==='xmlns:xlink'&&a.value===xlinkNS)continue;
   // Non-rendering editor metadata can be discarded, never published.
   if(a.name==='data-name'){e.removeAttribute(a.name);strippedMetadata=true;continue}
   // Only self-contained raster bytes are allowed, never external references
   // or embedded SVG/HTML. Check the actual PNG/JPEG/WebP signature too.
   if(e.localName==='image'&&(a.name==='href'||(a.name==='xlink:href'&&a.namespaceURI===xlinkNS))){
    if(!isSafeEmbeddedRasterDataUrl(a.value))throw new Error('SVGの埋め込み画像が許可されていません');
    continue;
   }
   const effect=safeSvgEffectAttribute(e.localName,a.name,a.value);
   if(effect!==null){
    if(!effect||a.namespaceURI!==null)throw new Error('SVGの属性が許可されていません: '+a.name);
    continue;
   }
   if((a.name==='class'&&!/^[a-zA-Z_][\w-]*(?:\s+[a-zA-Z_][\w-]*)*$/.test(a.value))||!attrs.test(a.name)||/javascript:|data:|https?:|url\s*\(\s*(?!#)/i.test(a.value)||(a.name==='href'&&!/^#[a-zA-Z0-9_-]+$/.test(a.value)))
    throw new Error('SVGの属性が許可されていません: '+a.name);
  }
  for(const child of e.children)check(child);
 }
 check(xml.documentElement);
 return strippedMetadata?new XMLSerializer().serializeToString(xml.documentElement):text;
}
// Keep file read and browser decoding bounded; failures must be visible
// beside the input rather than silently resetting its filename.
function bounded(promise,timeout,message){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(new Error(message)),timeout);
 })]).finally(()=>clearTimeout(timer));
}
async function prepareFile(file,progress=()=>{}){
 if(file.size>5000000)throw new Error('画像は5MB以下にしてください');
 const ext=checkedLogoExtension(file.name);
 progress('ファイルを読み込んでいます…');
 const bytes=new Uint8Array(await bounded(file.arrayBuffer(),8000,'ファイル読み込みが8秒以内に完了しませんでした'));
 let content,encoding;
 progress('画像形式を確認しています…');
 if(ext==='svg'){content=validateSVG(new TextDecoder('utf-8',{fatal:true}).decode(bytes));encoding='utf-8'}
 else{
  rasterMimeType(ext,bytes);
  let binary='';
  for(let k=0;k<bytes.length;k+=8192)binary+=String.fromCharCode(...bytes.subarray(k,k+8192));
  content=btoa(binary);encoding='base64';
 }
 const blob=new Blob([ext==='svg'?content:bytes],{type:ext==='svg'?'image/svg+xml':rasterMimeType(ext,bytes)});
 let preview;
 try{
  preview=URL.createObjectURL(blob);
  progress('ブラウザで画像を開いています…');
  const dims=await new Promise((resolve,reject)=>{
   const im=new Image();
   let finished=false;
   const finish=(error,dimensions)=>{
    if(finished)return;
    finished=true;clearTimeout(timer);
    im.onload=null;im.onerror=null;
    if(error)reject(error);else resolve(dimensions);
   };
   const timer=setTimeout(()=>finish(new Error('画像の表示確認が8秒以内に完了しませんでした')),8000);
   im.onload=()=>finish(null,[im.naturalWidth,im.naturalHeight]);
   im.onerror=()=>finish(new Error(ext==='avif'?'ブラウザでAVIFを表示できませんでした。画像またはブラウザの対応状況を確認してください':'ブラウザで画像を開けませんでした'));
   try{im.src=preview}catch(error){finish(error)}
  });
  if(!dims[0]||!dims[1])throw new Error('画像寸法が不正です');
  return {ext,content,encoding,preview,width:dims[0],height:dims[1]};
 }catch(error){
  if(preview)URL.revokeObjectURL(preview);
  throw error;
 }
}
function changesFor(r,old){
 const changes=[];r.logos={};
 for(let i=0;i<types.length;i++){
  const type=types[i],prev=old?.logos[type],upload=uploads[i];
  const previousFile=prev?logoFilename(type,prev):null;
  if(upload?.remove){
   if(previousFile)changes.push({path:'logos/'+r.domain+'/'+previousFile,content:null});
   continue;
  }
  if(upload?.content!==undefined){
   const item={ext:upload.ext,width:upload.width,height:upload.height,source:sources[i]};
   const file=logoFilename(type,item);
   if(previousFile&&previousFile!==file)
    changes.push({path:'logos/'+r.domain+'/'+previousFile,content:null});
   changes.push({path:'logos/'+r.domain+'/'+file,content:upload.content,encoding:upload.encoding});
   r.logos[type]=item;
  }else if(prev)r.logos[type]={...prev,source:sources[i]};
 }
 changes.push({path:'logos/'+r.domain+'/metadata.json',content:JSON.stringify(r,null,2)+'\n'});
 return changes;
}
async function refresh(){
 if(product)simulatorSessions.clear();
 if(!product)for(const row of rows)void loadDetail(row);
 if(product){
  listingGeneration++;detailCache.clear();detailErrors.clear();detailPending.clear();
  try{
   const response=await fetch(base+'index.json?t='+Date.now(),{cache:'no-store'});
   if(!response.ok)throw new Error('HTTP '+response.status);
   const data=await response.json();
   if(!Array.isArray(data.brands))throw new Error('JSON形式');
   rows=data.brands.map(compactLogoIndexRecord);
  }catch(e){rows=[];notice('一覧の取得に失敗：'+e.message)}
 }
 render();
}
$('form').noValidate=true;
$('form').addEventListener('invalid',e=>{
 const field=e.target;
 const name=field.closest('label')?.firstChild?.textContent?.trim()||field.getAttribute('aria-label')||'入力項目';
 notice('保存できません：'+name+' — '+field.validationMessage);
 $('saveStatus').scrollIntoView({block:'nearest'});
},true);
$('save').addEventListener('click',()=>{
 if(!writable()){notice('管理者認証が必要です');return}
 if(!busy){notice('入力内容を確認しています…');}
});
$('form').onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 if(!writable()){notice('管理者認証が必要です');return}
 const invalid=[...$('form').elements].find(field=>field.willValidate&&!field.validity.valid);
 if(invalid){const name=invalid.closest('label')?.firstChild?.textContent?.trim()||'入力項目';notice('保存できません：'+name+' — '+invalid.validationMessage);invalid.focus();return}
 try{
  const form=Object.fromEntries(new FormData($('form')));form.brand=form.brand.trim();
  const domain=domainOf(form.domain),id=editing?.id||crypto.randomUUID();
  if(rows.some(r=>r.id!==id&&r.domain===domain))throw new Error('同じドメインが登録済みです');
  if(sources.some(s=>!sourceOK(s)))throw new Error('出典URLが不正です');
  const r={id,brand:form.brand,domain,qid:form.qid.trim(),rights:form.rights.trim(),createdAt:editing?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString(),logos:{}};
  const changes=changesFor(r,editing);busy=true;authUI();notice('GitHubに保存しています…');
  if(product){
   const snapshot=await github.snapshot(),index=await github.readIndex();
   if(index.brands.some(x=>x.id!==id&&x.domain===domain))throw new Error('最新のmainに同じドメインが存在します');
   if(editing&&!index.brands.some(x=>x.id===id))throw new Error('対象が削除されています');
   if(editing){
     const current=await github.readMetadata(domain);
     if(current.id!==id||current.updatedAt!==editing.updatedAt)
      throw new Error('別の操作で更新されています。再読み込みしてください');
    }
   index.brands=index.brands.filter(x=>x.id!==id).concat(compactLogoIndexRecord(r));
   changes.push({path:'index.json',content:JSON.stringify(index,null,2)+'\n'});
   const sha=await github.commitChanges(snapshot,changes,(editing?'Update':'Add')+' logo: '+domain);
   rows=index.brands;detailCache.set(id,r);notice('保存成功：'+sha.slice(0,8)+'。Pagesへの反映は別途です。');
  }else{
   for(let i=0;i<types.length;i++){
    const type=types[i],previous=editing?.logos[type];
    const previousFile=previous?logoFilename(type,previous):null;
    const priorURL=previous?imageURL(editing,type):null;
    if(previousFile)mockAssets.delete(domain+'/'+previousFile);
    if(uploads[i]?.content!==undefined)
     mockAssets.set(domain+'/'+logoFilename(type,{ext:uploads[i].ext}),uploads[i].preview);
    else if(previous&&!uploads[i]?.remove)mockAssets.set(domain+'/'+previousFile,priorURL);
   }
   rows=rows.filter(x=>x.id!==id).concat(compactLogoIndexRecord(r));detailCache.set(id,r);notice('モックへ仮保存しました')
  }
  reset();tab('search');
 }catch(e){notice('保存失敗：'+e.message)}finally{busy=false;render()}
};
async function remove(r){
 if(busy||!writable()||!confirm('「'+r.brand+'」を削除しますか？ 画像も削除します。'))return;
 busy=true;authUI();
 try{
  if(product){
   const snapshot=await github.snapshot(),index=await github.readIndex();
   const current=index.brands.find(x=>x.id===r.id);if(!current)throw new Error('対象が見つかりません');
   const metadata=await github.readMetadata(current.domain);
   if(metadata.id!==r.id||metadata.updatedAt!==r.updatedAt)
    throw new Error('別の操作で更新されています。再読み込みしてください');
   const changes=Object.entries(metadata.logos).map(([type,item])=>({path:'logos/'+metadata.domain+'/'+logoFilename(type,item),content:null}));
   changes.push({path:'logos/'+metadata.domain+'/metadata.json',content:null});
   index.brands=index.brands.filter(x=>x.id!==r.id);
   changes.push({path:'index.json',content:JSON.stringify(index,null,2)+'\n'});
   const sha=await github.commitChanges(snapshot,changes,'Delete logo: '+r.domain);rows=index.brands;detailCache.delete(r.id);notice('削除成功：'+sha.slice(0,8));
  }else{rows=rows.filter(x=>x.id!==r.id);detailCache.delete(r.id);notice('モックから削除しました')}
 }catch(e){notice('削除失敗：'+e.message)}finally{busy=false;render()}
}
reset();authUI();refresh();
