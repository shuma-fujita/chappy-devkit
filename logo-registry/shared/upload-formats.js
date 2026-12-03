// Shared image format and GitHub path contract; no browser dependency.
export const IMAGE_EXTENSIONS=Object.freeze(['svg','png','webp','jpg','jpeg']);
const isJPEG=ext=>ext==='jpg'||ext==='jpeg';
export function checkedLogoExtension(name){
 const ext=String(name||'').split('.').pop().toLowerCase();
 if(!IMAGE_EXTENSIONS.includes(ext))throw new Error('SVG / PNG / WebP / JPG / JPEGのみ対応です');
 return ext;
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
  false;
 if(!valid)throw new Error('画像形式が拡張子と一致しません');
 return isJPEG(ext)?'image/jpeg':'image/'+ext;
}
export function allowedLogoChangePath(path){
 return /^logo-registry\/(?:index\.json|logos\/[a-z0-9.-]+\/(?:metadata\.json|(?:horizontal|symbol)(?:_[0-9]+)?\.(?:svg|png|webp|jpg|jpeg)))$/.test(path)&&
  !path.split('/').some(x=>x==='..'||x==='.');
}

/**
 * Raster data inside an SVG must stay self-contained. External URLs, SVG-in-SVG,
 * HTML and executable data URLs are not allowed on our public Pages origin.
 */
export function isSafeEmbeddedRasterDataUrl(value){
 if(typeof value!=='string')return false;
 const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!match||match[2].length>6800000)return false;
 try{
  const decoded=atob(match[2]);
  if(!decoded.length||decoded.length>5000000)return false;
  const bytes=Uint8Array.from(decoded,ch=>ch.charCodeAt(0));
  rasterMimeType(match[1]==='jpeg'?'jpg':match[1],bytes);
  return true;
 }catch{return false}
}
