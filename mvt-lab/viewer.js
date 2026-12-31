const $=id=>document.getElementById(id);
const canvas=$("map"),ctx=canvas.getContext("2d");
let Pbf,VectorTile,unzip;
const palette={surfaces:"#a4c7a2",roads:"#a68d71",railways:"#585c68",buildings:"#607e8b",facilities:"#d47a32",trees:"#23764a",tree_rows:"#23764a",traffic_signals:"#b83b43",street_lamps:"#a98225",poles:"#6c55a0",power_lines:"#6c55a0"};
const names={surfaces:"地表・水域",roads:"道路",railways:"鉄道",buildings:"建物",facilities:"店舗・施設",trees:"樹木",tree_rows:"並木",traffic_signals:"信号",street_lamps:"街灯",poles:"電柱",power_lines:"送電線"};
let tiles=[],features=[],groups=new Map(),enabled=new Set(),manifest=null,region=null,selected=null,selectedTile=null,view={x:0,y:0,s:1},w=1,h=1,raf=0,painted=[],loadSeq=0;
const status=s=>$("status").textContent=s;
const fmt=n=>Number(n).toLocaleString("ja-JP");
const bytes=n=>n>=1e6?(n/1e6).toFixed(2)+" MB":(n/1000).toFixed(1)+" KB";
const key=(x,y)=>x+"/"+y;
const rank=n=>({surfaces:0,roads:1,railways:2,power_lines:3,tree_rows:4,buildings:5}[n]??6);
const world=(t,p,e)=>[t.x-region[0]+p.x/e,t.y-region[1]+p.y/e];
const lonlat=(x,y)=>[x/32768*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/32768)))*180/Math.PI];
function screen(x,y){return [(x-view.x)*view.s+w/2,(y-view.y)*view.s+h/2]}
function mapPoint(x,y){return [(x-w/2)/view.s+view.x,(y-h/2)/view.s+view.y]}
function redraw(){if(!raf)raf=requestAnimationFrame(draw)}
function fit(){if(!region)return;const nx=region[2]-region[0]+1,ny=region[3]-region[1]+1;view={x:nx/2,y:ny/2,s:Math.min(w/nx,h/ny)*.92};redraw()}
function resize(){const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);w=r.width;h=r.height;canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));ctx.setTransform(d,0,0,d,0,0);if(region)redraw()}
new ResizeObserver(resize).observe(canvas);
function path(f){ctx.beginPath();for(const ring of f.geometry){for(let i=0;i<ring.length;i++){const [x,y]=screen(...ring[i]);if(f.type===1){ctx.moveTo(x+3,y);ctx.arc(x,y,3,0,Math.PI*2)}else if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)}if(f.type===3)ctx.closePath()}}
function draw(){raf=0;ctx.clearRect(0,0,w,h);ctx.fillStyle="#f9faf5";ctx.fillRect(0,0,w,h);painted=[];if(!region)return;
const seen=new Set(),a=mapPoint(-12,-12),b=mapPoint(w+12,h+12);
for(const f of features){if(!enabled.has(f.layer))continue;const [x0,y0,x1,y1]=f.box;if(x1<a[0]||y1<a[1]||x0>b[0]||y0>b[1])continue;
if($("dedup").checked&&f.layer==="buildings"&&f.id){if(seen.has(f.id))continue;seen.add(f.id)}
path(f);ctx.fillStyle=ctx.strokeStyle=palette[f.layer]||"#8b719b";ctx.lineWidth=f.layer==="roads"?1.35:1;ctx.globalAlpha=f.layer==="surfaces"?.66:f.layer==="buildings"?.88:1;if(f.type===2)ctx.stroke();else ctx.fill("evenodd");ctx.globalAlpha=1;painted.push(f)}
if($("grid").checked||selectedTile){for(const t of tiles){const [x,y]=screen(t.x-region[0],t.y-region[1]);if(x>w||y>h||x+view.s<0||y+view.s<0)continue;const active=selectedTile===t.key;if(!$("grid").checked&&!active)continue;ctx.strokeStyle=active?"#e26927":"#578574";ctx.lineWidth=active?3:1;ctx.setLineDash(active?[]:[5,4]);ctx.strokeRect(x,y,view.s,view.s);ctx.setLineDash([]);if(view.s>72){ctx.font="11px system-ui";ctx.fillStyle="#ffffffdf";ctx.fillRect(x+3,y+3,Math.min(view.s-6,100),16);ctx.fillStyle="#28594c";ctx.fillText(t.key,x+6,y+15)}}}
if(selected&&enabled.has(selected.layer)){path(selected);ctx.strokeStyle="#ff7800";ctx.lineWidth=3;ctx.stroke()}
}
function zoom(f,x=w/2,y=h/2){if(!region)return;const p=mapPoint(x,y);view.s=Math.max(.1,Math.min(150000,view.s*f));view.x=p[0]-(x-w/2)/view.s;view.y=p[1]-(y-h/2)/view.s;redraw()}
$("fit").onclick=fit;$("plus").onclick=()=>zoom(1.6);$("minus").onclick=()=>zoom(1/1.6);$("grid").onchange=$("dedup").onchange=redraw;
canvas.addEventListener("wheel",e=>{if(!region)return;e.preventDefault();const r=canvas.getBoundingClientRect();zoom(Math.exp(Math.max(-1,Math.min(1,-e.deltaY*.002))),e.clientX-r.left,e.clientY-r.top)},{passive:false});
const pointers=new Map();let moved=false;
const local=e=>{const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
canvas.onpointerdown=e=>{if(!region)return;canvas.setPointerCapture(e.pointerId);if(!pointers.size)moved=false;else moved=true;pointers.set(e.pointerId,{p:local(e),start:local(e)})};
canvas.onpointermove=e=>{const p=local(e);if(region){const m=mapPoint(...p),ll=lonlat(m[0]+region[0],m[1]+region[1]);$("coord").textContent=ll[1].toFixed(6)+", "+ll[0].toFixed(6)}
const old=pointers.get(e.pointerId);if(!old)return;
if(pointers.size===2){const other=[...pointers.entries()].find(([id])=>id!==e.pointerId)[1].p;const d=Math.hypot(old.p[0]-other[0],old.p[1]-other[1]);const n=Math.hypot(p[0]-other[0],p[1]-other[1]);if(d>2)zoom(n/d,(old.p[0]+other[0])/2,(old.p[1]+other[1])/2);view.x-=(p[0]-old.p[0])/2/view.s;view.y-=(p[1]-old.p[1])/2/view.s;moved=true}
else{if(Math.hypot(p[0]-old.start[0],p[1]-old.start[1])>4)moved=true;view.x-=(p[0]-old.p[0])/view.s;view.y-=(p[1]-old.p[1])/view.s}old.p=p;redraw()};
canvas.onpointerup=e=>{if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);if(!moved&&!pointers.size)pick(...local(e))};canvas.onpointercancel=e=>{pointers.delete(e.pointerId);moved=true};
function segmentDistance(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)}
function hit(f,p,tol){let inside=false;for(const ring of f.geometry){if(f.type===1){if(ring.some(a=>Math.hypot(p[0]-a[0],p[1]-a[1])<=tol))return true;continue}
for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((i>0||f.type===3)&&segmentDistance(p,a,b)<=tol)return true;if(f.type===3&&(a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside}}return f.type===3&&inside}
function pick(x,y){const p=mapPoint(x,y),tol=6/view.s;selected=null;for(let i=painted.length-1;i>=0;i--){const f=painted[i],b=f.box;if(p[0]<b[0]-tol||p[0]>b[2]+tol||p[1]<b[1]-tol||p[1]>b[3]+tol)continue;if(hit(f,p,tol)){selected=f;break}}
if(selected){selectedTile=selected.tile;const q=lonlat(p[0]+region[0],p[1]+region[1]);const g=groups.get(selected.layer+"|"+selected.id);show({layer:selected.layer,tile:"15/"+selected.tile,osm:selected.id,clicked_lon_lat:q,geometry_vertices:selected.geometry.reduce((s,r)=>s+r.length,0),tile_copies:g?[...g]:[],tags:selected.props});}
else{const t=tiles.find(t=>t.key===key(Math.floor(p[0])+region[0],Math.floor(p[1])+region[1]));if(t)tileDetail(t);else{selectedTile=null;$("detail").textContent="収録範囲外または地物なし。"}}
redraw()}
function show(obj){const pre=document.createElement("pre");pre.textContent=JSON.stringify(obj,null,2);$("detail").replaceChildren(pre)}
function tileDetail(t){selected=null;selectedTile=t.key;show({tile:"15/"+t.key,bytes:t.bytes,features:t.count,layers:t.layers,validation:t.issues,empty:t.empty||false});redraw()}
function cell(tr,v){const td=document.createElement("td");td.textContent=v;tr.append(td)}
function renderInfo(issues){$("tiles").replaceChildren();for(const t of tiles){const tr=document.createElement("tr");tr.dataset.key=t.key;tr.tabIndex=0;cell(tr,"15/"+t.key);cell(tr,fmt(t.bytes));cell(tr,fmt(t.count));cell(tr,t.issues.length?t.issues.join("; "):t.empty?"空":"OK");tr.onclick=()=>tileDetail(t);tr.onkeydown=e=>{if(e.key==="Enter")tileDetail(t)};$("tiles").append(tr)}
const layers=new Map();for(const f of features)layers.set(f.layer,(layers.get(f.layer)||0)+1);
$("layers").replaceChildren();enabled=new Set(layers.keys());for(const [name,count] of [...layers].sort((a,b)=>rank(a[0])-rank(b[0]))){const lab=document.createElement("label"),cb=document.createElement("input");cb.type="checkbox";cb.checked=true;cb.onchange=()=>{cb.checked?enabled.add(name):enabled.delete(name);redraw()};const sw=document.createElement("span");sw.style.cssText="display:inline-block;width:10px;height:10px;border-radius:2px;background:"+(palette[name]||"#8b719b");lab.append(cb,sw,(names[name]||name)+" "+fmt(count));$("layers").append(lab)}
const dups=new Map();for(const [id,set] of groups){if(set.size<=1)continue;const l=id.split("|")[0];dups.set(l,(dups.get(l)||0)+1)}
const edges=features.filter(f=>f.edge).length;const outside=features.filter(f=>f.outside).length;const missing=features.filter(f=>!f.id).length;
$("diag").textContent="境界に接する地物レコード: "+fmt(edges)+" ／ タイル外座標を含むレコード: "+fmt(outside)+" ／ OSM IDなし: "+fmt(missing)+"\n複数タイル出現ID（レイヤー別）: "+([...dups].map(([l,n])=>(names[l]||l)+" "+fmt(n)).join(" / ")||"なし");
$("diag").style.whiteSpace="pre-wrap";
$("stats").textContent=fmt(tiles.filter(t=>!t.empty).length)+" タイル / 空 "+fmt(tiles.filter(t=>t.empty).length)+" / "+bytes(tiles.reduce((s,t)=>s+t.bytes,0))+" / "+fmt(features.length)+" 地物レコード";
status(issues.length?"読み込み完了・要確認:\n"+issues.join("\n"):"読み込み完了・形式/マニフェスト照合OK（原本との照合は未実施）");
}
async function load(file,seq){
status("ZIPを読み込み中…");if(file.size>100*1024*1024)throw Error("検証用ZIPの上限は100 MBです。全域データは分割してください。");
const raw=new Uint8Array(await file.arrayBuffer());let expanded=0;
const files=await new Promise((resolve,reject)=>unzip(raw,{filter:f=>{expanded+=f.originalSize;if(expanded>200*1024*1024)throw Error("展開サイズ上限200 MB");return /(^|\/)(manifest\.json|SOURCE\.txt|15\/\d+\/\d+\.mvt)$/.test(f.name)}},(err,data)=>err?reject(err):resolve(data)));
if(seq!==loadSeq)return;const dec=new TextDecoder();const entries=Object.entries(files);const manifests=entries.filter(([n])=>/(^|\/)manifest\.json$/.test(n));if(manifests.length!==1)throw Error("manifest.json が1個必要です");
const m=JSON.parse(dec.decode(manifests[0][1]));if(m.zoom!==15||m.scheme!=="xyz"||m.extent!==16384||!Array.isArray(m.tiles))throw Error("想定外のマニフェスト形式 (XYZ Z15 extent 16384 required)");
const expected=new Map();const validXY=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<32768&&y>=0&&y<32768;
for(const t of m.tiles){if(!validXY(t.x,t.y)||expected.has(key(t.x,t.y)))throw Error("不正または重複XYZ");expected.set(key(t.x,t.y),t)}
const empty=m.empty_tiles||[];for(const pair of empty){if(!Array.isArray(pair)||!validXY(...pair)||expected.has(key(...pair)))throw Error("不正な空タイル");}
if(expected.size+empty.length>1000)throw Error("検証ページは最大1000タイルまで。");
const all=[...expected.values()].map(t=>[t.x,t.y]).concat(empty);if(!all.length)throw Error("タイルなし");
const reg=[Math.min(...all.map(t=>t[0])),Math.min(...all.map(t=>t[1])),Math.max(...all.map(t=>t[0])),Math.max(...all.map(t=>t[1]))];
const nextTiles=[],nextFeatures=[],nextGroups=new Map(),issues=[],seen=new Set();
for(const [n,data] of entries){const match=n.match(/(?:^|\/)15\/(\d+)\/(\d+)\.mvt$/);if(!match)continue;const x=+match[1],y=+match[2],k=key(x,y);if(!validXY(x,y)||seen.has(k))throw Error("不正または重複するMVTファイル "+n);seen.add(k);
const t={x,y,key:k,bytes:data.length,count:0,layers:{},issues:[]};const exp=expected.get(k);if(!exp)t.issues.push("manifest未登録");else if(exp.bytes!==data.length)t.issues.push("容量不一致");
const tile=new VectorTile(new Pbf(data));for(const [layer,l] of Object.entries(tile.layers)){if(l.version!==2||l.extent!==16384)t.issues.push(layer+" version/extent不一致");t.layers[layer]=l.length;t.count+=l.length;
for(let i=0;i<l.length;i++){const f=l.feature(i),props=f.properties,id=props.osm_type&&props.osm_id!=null?props.osm_type+"/"+props.osm_id:null;let edge=false,outside=false;const box=[Infinity,Infinity,-Infinity,-Infinity];
const geometry=f.loadGeometry().map(r=>r.map(p=>{edge||=p.x<=0||p.x>=l.extent||p.y<=0||p.y>=l.extent;outside||=p.x<0||p.x>l.extent||p.y<0||p.y>l.extent;const xx=x-reg[0]+p.x/l.extent,yy=y-reg[1]+p.y/l.extent;box[0]=Math.min(box[0],xx);box[1]=Math.min(box[1],yy);box[2]=Math.max(box[2],xx);box[3]=Math.max(box[3],yy);return [xx,yy]}));
if(!Number.isFinite(box[0])){t.issues.push("空geometry");continue}if(id){const g=layer+"|"+id;if(!nextGroups.has(g))nextGroups.set(g,new Set());nextGroups.get(g).add(k)}
nextFeatures.push({layer,id,props,type:f.type,geometry,box,tile:k,edge,outside});
if(nextFeatures.length>500000)throw Error("検証ページの地物上限50万件");
}}
if(exp&&exp.features!==t.count)t.issues.push("地物数不一致");if(t.issues.length)issues.push(k+": "+t.issues.join(", "));nextTiles.push(t);
}
for(const [k,t] of expected)if(!seen.has(k)){issues.push("欠落ファイル: "+k);nextTiles.push({x:t.x,y:t.y,key:k,bytes:0,count:0,layers:{},issues:["欠落"]})}
for(const [x,y] of empty)nextTiles.push({x,y,key:key(x,y),bytes:0,count:0,layers:{},issues:[],empty:true});
if(!nextFeatures.length)throw Error("表示可能な地物がありません");
if(seq!==loadSeq)return;manifest=m;region=reg;tiles=nextTiles.sort((a,b)=>a.y-b.y||a.x-b.x);features=nextFeatures.sort((a,b)=>rank(a.layer)-rank(b.layer));groups=nextGroups;selected=selectedTile=null;
$("manifest").textContent=JSON.stringify({...manifest,tiles:"("+manifest.tiles.length+" entries)"},null,2)+"\n"+entries.filter(([n])=>/(^|\/)SOURCE\.txt$/.test(n)).map(([,d])=>dec.decode(d)).join("\n");
$("detail").textContent="地物またはタイルを選択してください。";renderInfo(issues);fit();
}
try{
const [p,v,z]=await Promise.all([import("https://cdn.jsdelivr.net/npm/pbf@4.0.1/+esm"),import("https://cdn.jsdelivr.net/npm/@mapbox/vector-tile@2.0.4/+esm"),import("https://cdn.jsdelivr.net/npm/fflate@0.8.2/+esm")]);
Pbf=p.default;VectorTile=v.VectorTile;unzip=z.unzip;if(!Pbf||!VectorTile||!unzip)throw Error("decoder API unavailable");
$("file").disabled=false;status("ZIPを選択してください。ファイルはブラウザ内で処理し、アップロードしません。");
$("file").onchange=async e=>{const f=e.target.files[0];if(!f)return;const seq=++loadSeq;try{await load(f,seq)}catch(err){if(seq===loadSeq)status("読み込み失敗（既存表示があれば前回のものです）: "+err.message)}};
}catch(e){status("デコーダ読み込み失敗: "+e.message+"。ネットワークとCDN接続を確認してください。")}
