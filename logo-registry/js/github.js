// GitHub adapter: credentials remain in this module's memory only.
let token='';
const root='https://api.github.com/repos/shuma-fujita/chappy-devkit';
const prefix='logo-registry/';
async function api(path,method='GET',body) {
 const response=await fetch(root+path,{method,cache:'no-store',headers:{'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,'Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!response.ok){const status=response.status;throw new Error(status===401?'トークンが無効です':status===403?'GitHubへのアクセス権限がありません':'GitHub API HTTP '+status)}
 return response.json();
}
export function logout(){token=''}
export function authenticated(){return !!token}
export async function login(value) {
 token=value.trim();
 if(!token)throw new Error('トークンを入力してください');
 try{const repo=await api('');if(!repo.permissions?.push)throw new Error('リポジトリの書き込み権限がありません');}
 catch(e){logout();throw e}
}
export async function snapshot(){
 const ref=await api('/git/ref/heads/main');
 const commit=await api('/git/commits/'+ref.object.sha);
 return {head:ref.object.sha,tree:commit.tree.sha};
}
export async function readIndex(){
 if(!token)throw new Error('管理者認証が必要です');
 try{
  const file=await api('/contents/logo-registry/index.json?ref=main');
  const bytes=Uint8Array.from(atob(file.content.replace(/\\s/g,'')),c=>c.charCodeAt(0));
  const data=JSON.parse(new TextDecoder().decode(bytes));
  if(!Array.isArray(data.brands))throw new Error('検索インデックスが不正です');
  return data;
 }catch(e){if(e.message==='GitHub API HTTP 404')return {version:1,brands:[]};throw e}
}
export async function commitChanges(base,changes,message){
 if(!token)throw new Error('管理者認証が必要です');
 if((await snapshot()).head!==base.head)throw new Error('mainが更新されました。再読込してからやり直してください');
 const tree=[];
 for(const change of changes) {
  const path=prefix+change.path;
  if(!/^logo-registry\\/(?:index\\.json|logos\\/[a-z0-9.-]+\\/(?:metadata\\.json|(?:horizontal|symbol)(?:_[0-9]+)?\\.(?:svg|png|webp)))$/.test(path)||change.path.split('/').some(x=>x==='..'||x==='.'))throw new Error('不正な保存先: '+path);
  const sha=change.content===null?null:(await api('/git/blobs','POST',{content:change.content,encoding:change.encoding||'utf-8'})).sha;
  tree.push({path,mode:'100644',type:'blob',sha});
 }
 const next=await api('/git/trees','POST',{base_tree:base.tree,tree});
 const commit=await api('/git/commits','POST',{message,tree:next.sha,parents:[base.head]});
 await api('/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
 return commit.sha;
}
