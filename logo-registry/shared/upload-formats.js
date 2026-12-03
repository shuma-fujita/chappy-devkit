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
