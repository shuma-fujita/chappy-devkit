// Generic public logo selection contract; independent of any consuming app.
const DOMAIN=/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export function makeLogoSelection(domain){
 const value=String(domain??'').trim().toLowerCase();
 return value&&value.length<=253&&DOMAIN.test(value)?{type:'logo-selected',version:1,domain:value}:null;
}
export function pickerTargetOrigin(referrer='',override=''){
 const value=override||referrer;
 if(!value)return null;
 try{
  const url=new URL(value);
  if(!['https:','http:'].includes(url.protocol)||override&&url.origin!==override)return null;
  return url.origin;
 }catch{return null}
}
