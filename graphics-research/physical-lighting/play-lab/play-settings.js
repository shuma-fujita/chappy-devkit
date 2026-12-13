// Play owns its test-panel preferences. Never read or delete the legacy shared keys.
export const TEST_SETTINGS_KEY='komorebi-play-test-settings-v1';
export function restorePlaySettings(defaults,storage){
 const state=structuredClone(defaults);
 try{
  const saved=JSON.parse((storage??researchStorage).getItem(TEST_SETTINGS_KEY)||'null');
  if(!saved||typeof saved!=='object')return state;
  if(['forest','matsudo','free'].includes(saved.worldId))state.worldId=saved.worldId;
  if(['A','B','compare'].includes(saved.renderMode))state.renderMode=saved.renderMode;
  for(const side of ['A','B']){
   if(['old','new'].includes(saved.screens?.[side]?.map))state.screens[side].map=saved.screens[side].map;
   if(['A','B'].includes(saved.screens?.[side]?.engine))state.screens[side].engine=saved.screens[side].engine;
  }
  if(typeof saved.mapVisible==='boolean')state.mapVisible=saved.mapVisible;
  if([1,1000].includes(saved.npcCount))state.npcCount=saved.npcCount;
  if(Number.isFinite(saved.npcRenderLimit)&&saved.npcRenderLimit>=1&&saved.npcRenderLimit<=1000)state.npcRenderLimit=saved.npcRenderLimit;
  if(Number.isFinite(saved.npcRenderDistance)&&saved.npcRenderDistance>=5&&saved.npcRenderDistance<=150)state.npcRenderDistance=saved.npcRenderDistance;
 }catch{}
 return state;
}
export function savePlaySettings(state,storage){
 try{
  const value={worldId:state.worldId,renderMode:state.renderMode,screens:{A:{map:state.screens.A.map,engine:state.screens.A.engine},B:{map:state.screens.B.map,engine:state.screens.B.engine}},mapVisible:Boolean(state.mapVisible),npcCount:state.npcCount,npcRenderLimit:state.npcRenderLimit,npcRenderDistance:state.npcRenderDistance};
  (storage??researchStorage).setItem(TEST_SETTINGS_KEY,JSON.stringify(value));
  return true;
 }catch{return false;}
}

const researchStorage={getItem:()=>null,setItem:()=>{}};
