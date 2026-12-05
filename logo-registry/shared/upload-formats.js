// Shared image format and GitHub path contract; no browser dependency.
export const IMAGE_EXTENSIONS=Object.freeze(['svg','png','webp','jpg','jpeg','avif']);
const isJPEG=ext=>ext==='jpg'||ext==='jpeg';
export function checkedLogoExtension(name){
 const ext=String(name||'').split('.').pop().toLowerCase();
 if(!IMAGE_EXTENSIONS.includes(ext))throw new Error('SVG / PNG / WebP / JPG / JPEG / AVIFのみ対応です');
 return ext;
}
// AVIF is an ISO BMFF still-image file: first box is ftyp, and its
// major or compatible brand must be avif. Full decoding is checked by Image.
function validAVIFBrand(bytes){
 if(bytes.length<16||String.fromCharCode(...bytes.subarray(4,8))!=='ftyp')return false;
 const boxSize=bytes[0]*0x1000000+bytes[1]*0x10000+bytes[2]*0x100+bytes[3];
 if(boxSize<16||boxSize>bytes.length||(boxSize-16)%4!==0)return false;
 for(let p=8;p+4<=boxSize;p+=p===8?8:4){
  if(String.fromCharCode(...bytes.subarray(p,p+4))==='avif')return true;
 }
 return false;
}
export function rasterMimeType(ext,bytes){
 if(!(bytes instanceof Uint8Array))throw new Error('画像データが不正です');
 const valid=ext==='png'?
  [137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n):
  ext==='webp'?
   bytes.length>=12&&String.fromCharCode(...bytes.subarray(0,4))==='RIFF'&&
   String.fromCharCode(...bytes.subarray(8,12))==='WEBP':
  isJPEG(ext)?
   bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff:
  ext==='avif'?validAVIFBrand(bytes):false;
 if(!valid)throw new Error('画像形式が拡張子と一致しません');
 return isJPEG(ext)?'image/jpeg':'image/'+ext;
}
export function allowedLogoChangePath(path){
 return /^logo-registry\/(?:index\.json|logos\/[a-z0-9.-]+\/(?:metadata\.json|(?:horizontal|symbol)(?:_[0-9]+)?\.(?:svg|png|webp|jpg|jpeg|avif)))$/.test(path)&&
  !path.split('/').some(x=>x==='..'||x==='.');
}

/**
 * Raster data inside an SVG must stay self-contained. External URLs, SVG-in-SVG,
 * HTML and executable data URLs are not allowed on our public Pages origin.
 */
export function isSafeEmbeddedRasterDataUrl(value){
 if(typeof value!=='string')return false;
 const match=/^data:image\/(png|jpeg|webp|avif);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!match||match[2].length>6800000)return false;
 try{
  const decoded=atob(match[2]);
  if(!decoded.length||decoded.length>5000000)return false;
  const bytes=Uint8Array.from(decoded,ch=>ch.charCodeAt(0));
  rasterMimeType(match[1]==='jpeg'?'jpg':match[1],bytes);
  return true;
 }catch{return false}
}

// Strict, self-contained CSS subset for SVG logos. No URL references,
// imports, arbitrary selectors, CSS escapes, or executable constructs.
export function isSafeSvgStyle(css){
 if(typeof css!=='string')return false;
 const selectors=/^\.[a-zA-Z_][\w-]*(?:\s*,\s*\.[a-zA-Z_][\w-]*)*$/;
 const hexColor=/^#[0-9a-fA-F]{3,8}$/;
 const strokeWidth=/^(?:0|[0-9]{1,3}(?:\.[0-9]{1,3})?px)$/;
 let remaining=css.trim(),rules=0;
 while(remaining){
  const open=remaining.indexOf('{'),close=remaining.indexOf('}');
  if(open<=0||close<open||!selectors.test(remaining.slice(0,open).trim()))return false;
  const body=remaining.slice(open+1,close).trim();
  const declarations=body.split(';');
  if(declarations.at(-1)?.trim()==='')declarations.pop();
  if(!declarations.length)return false;
  for(const declaration of declarations){
   const fields=declaration.split(':');
   if(fields.length!==2)return false;
   const [name,value]=fields.map(part=>part.trim());
   if(name==='fill'||name==='stroke'){
    if(!hexColor.test(value))return false;
   }else if(name==='stroke-width'){
    if(!strokeWidth.test(value))return false;
   }else if(name==='opacity'){
    if(!/^(?:0(?:\.\d+)?|1(?:\.0+)?|\.\d+)$/.test(value))return false;
   }else if(name==='fill-rule'){
    if(!['nonzero','evenodd'].includes(value))return false;
   }else return false;
  }
  remaining=remaining.slice(close+1).trim();
  rules++;
 }
 return rules>0;
}

/** Stable folder key and input validation for public logo storage. */
export function validRegistryDomain(domain){
 return typeof domain==='string'&&domain.length<=253&&
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain);
}
export function compactLogoIndexRecord(record){
 if(!record||typeof record.id!=='string'||!record.id||
    !validRegistryDomain(record.domain)||typeof record.brand!=='string')
  throw new Error('ロゴ検索インデックスの識別情報が不正です');
 return {id:record.id,brand:record.brand,domain:record.domain};
}

// Self-contained SVG masks and a bounded drop-shadow filter subset.
export const SVG_FILTER_ELEMENTS=Object.freeze(['filter','feFlood','feColorMatrix','feOffset','feGaussianBlur','feComposite','feBlend']);
export function safeSvgEffectAttribute(tag,name,value){
 const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
 const numeric=(v,min,max)=>number.test(v)&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max;
 const tokens=v=>v.trim().split(/[\s,]+/);
 const identifier=v=>/^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/.test(v);
 const primitives=SVG_FILTER_ELEMENTS.slice(1);
 switch(name){
  case 'style':return tag==='mask'&&/^\s*mask-type\s*:\s*(?:alpha|luminance)\s*;?\s*$/.test(value);
  case 'maskUnits':case 'maskContentUnits':return tag==='mask'&&/^(?:userSpaceOnUse|objectBoundingBox)$/.test(value);
  case 'mask-type':return tag==='mask'&&/^(?:alpha|luminance)$/.test(value);
  case 'filter':return /^(?:none|url\(#[-A-Za-z0-9_.:]+\))$/.test(value);
  case 'filterUnits':case 'primitiveUnits':return tag==='filter'&&/^(?:userSpaceOnUse|objectBoundingBox)$/.test(value);
  case 'color-interpolation-filters':return (tag==='filter'||primitives.includes(tag))&&/^(?:auto|sRGB|linearRGB)$/.test(value);
  case 'flood-opacity':return tag==='feFlood'&&numeric(value,0,1);
  case 'flood-color':return tag==='feFlood'&&/^(?:#[0-9a-fA-F]{3}|#[0-9a-fA-F]{6}|black|white|red|green|blue|transparent)$/.test(value);
  case 'in':return ['feColorMatrix','feOffset','feGaussianBlur','feComposite','feBlend'].includes(tag)&&identifier(value);
  case 'in2':return ['feComposite','feBlend'].includes(tag)&&identifier(value);
  case 'result':return primitives.includes(tag)&&identifier(value);
  case 'type':return tag==='feColorMatrix'&&value==='matrix';
  case 'values':{const list=tokens(value);return tag==='feColorMatrix'&&list.length===20&&list.every(v=>numeric(v,-1000,1000))}
  case 'dx':case 'dy':return tag==='feOffset'&&numeric(value,-2048,2048);
  case 'stdDeviation':{const list=tokens(value);return tag==='feGaussianBlur'&&list.length<=2&&list.every(v=>numeric(v,0,64))}
  case 'operator':return tag==='feComposite'&&/^(?:over|in|out|atop|xor)$/.test(value);
  case 'mode':return tag==='feBlend'&&/^(?:normal|multiply|screen|darken|lighten)$/.test(value);
  default:return null;
 }
}
