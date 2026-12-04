// Canonical logo metadata: the domain selects the folder and logo types select
// the filename stem. Never accept paths from public JSON as image filenames.
import {IMAGE_EXTENSIONS,validRegistryDomain} from './upload-formats.js?v=20261204-metadata-v3';
export const LOGO_TYPES=Object.freeze(['horizontal','symbol']);
function logoData(ext,value){
 if(!IMAGE_EXTENSIONS.includes(ext))throw new Error('ロゴ画像の拡張子が不正です');
 const width=Number(value?.width),height=Number(value?.height);
 if(!(width>0&&height>0&&width<30000&&height<30000))
  throw new Error('ロゴ画像の寸法が不正です');
 if(value.source!==undefined&&typeof value.source!=='string')
  throw new Error('ロゴ出典情報が不正です');
 return {ext,width,height,source:value.source||''};
}
export function logoFilename(type,entry){
 if(!LOGO_TYPES.includes(type)||!entry||!IMAGE_EXTENSIONS.includes(entry.ext))
  throw new Error('ロゴ画像のファイル名が不正です');
 return type+'.'+entry.ext;
}
// Accept legacy arrays on read, but always write the keyed compact structure.
export function normalizeLogoMetadata(raw){
 if(!raw||typeof raw!=='object'||!validRegistryDomain(raw.domain)||
    typeof raw.id!=='string'||!raw.id||typeof raw.brand!=='string')
  throw new Error('ブランド詳細の形式が不正です');
 if(raw.folder!==undefined&&raw.folder!==raw.domain)
  throw new Error('ブランドの保存フォルダが不正です');
 const logos={};
 if(Array.isArray(raw.logos)){
  for(const item of raw.logos){
   const match=/^(horizontal|symbol)\.(svg|png|webp|jpg|jpeg|avif)$/.exec(item?.file||'');
   if(!match||item.type!==match[1]||Object.hasOwn(logos,item.type))
    throw new Error('ロゴ画像のファイル名が不正です');
   logos[item.type]=logoData(match[2],item);
  }
 }else if(raw.logos&&typeof raw.logos==='object'){
  for(const [type,item] of Object.entries(raw.logos)){
   if(!LOGO_TYPES.includes(type)||!item||typeof item!=='object')
    throw new Error('ロゴ画像の形式が不正です');
   logos[type]=logoData(item.ext,item);
  }
 }else throw new Error('ロゴ情報の形式が不正です');
 const {folder,logos:ignored,...detail}=raw;
 return {...detail,logos};
}
