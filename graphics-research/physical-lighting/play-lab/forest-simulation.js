import {GroundBounds} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@94f1cb772e7f382b4cb98ccc397029da43278cc2/engine/world/collision/GroundBounds.js';
import {CollisionWorld2D} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@94f1cb772e7f382b4cb98ccc397029da43278cc2/engine/world/collision/CollisionWorld2D.js';
import {CharacterMotionCore2D} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-engine@94f1cb772e7f382b4cb98ccc397029da43278cc2/engine/world/core/CharacterMotionCore2D.js';
import {FOREST_TREE_POSITIONS} from 'https://cdn.jsdelivr.net/gh/shuma-fujita/komorebi-world@d62b1c04b02cfe4e246de4ec15457aa41989dabb/komorebi3d/objects/forest/layout.js';
import {OutdoorNpcManager} from './outdoor-npc.js';
export const BUILDING_HEIGHT_SCALE=.90,HOUSE_UPPER_FLOOR_Y=3.35*BUILDING_HEIGHT_SCALE,CAFE_X=-25,CAFE_Z=-20;
const cafeRect=(id,x,z,width,depth)=>({id:'cafe-'+id,type:'rect',centerX:CAFE_X+x,centerZ:CAFE_Z+z,width,depth,enabled:true});

export function createForestSimulation(){
const GAME_COLLISION_OBSTACLES = [
  // The house foundation in v12 is centered at (4.5,-4.5), 14 x 10.
  // House shell is four walls; front wall has a 2.1m open doorway.
  {id:'house-back',type:'rect',centerX:4.5,centerZ:-9.45,width:14,depth:.24,enabled:true},
  {id:'house-left',type:'rect',centerX:-2.45,centerZ:-4.5,width:.24,depth:10,enabled:true},
  {id:'house-right',type:'rect',centerX:11.45,centerZ:-4.5,width:.24,depth:10,enabled:true},
  {id:'house-front-left',type:'rect',centerX:.55,centerZ:.45,width:6.1,depth:.24,enabled:true},
  {id:'house-front-right',type:'rect',centerX:8.45,centerZ:.45,width:6.1,depth:.24,enabled:true},
  // Tree trunk is 0.8 x 0.8; this radius is a gameplay approximation.
  {id:'tree',type:'circle',centerX:-18,centerZ:-40,radius:0.65,enabled:true,role:'tree'},
  {id:'tree-v2',type:'circle',centerX:-5,centerZ:-40,radius:0.95,enabled:true,role:'tree'},
  {id:'tree-v2-original-spot',type:'circle',centerX:-7,centerZ:-5,radius:0.95,enabled:true,role:'tree'},
  {id:'tree-v3',type:'circle',centerX:10,centerZ:-40,radius:1.4,enabled:true,role:'tree'}
];
// The cafe has four walls with a 3m opening, and solid counter/table furniture.
GAME_COLLISION_OBSTACLES.push(
 cafeRect('back',0,-4.94,14,.22),
 cafeRect('left',-6.94,0,.22,10),
 cafeRect('right',6.94,0,.22,10),
 cafeRect('front-left',-4.25,4.94,5.5,.22),
 cafeRect('front-right',4.25,4.94,5.5,.22),
 cafeRect('service-counter',4.25,.5,1.15,5),
 cafeRect('window-counter',-1.65,-3.88,7.7,.7),
 cafeRect('showcase',3.83,-2.27,1.3,1.25),
 ...[-1.2,1.8].flatMap(z=>[-3.15,1.75].map(x=>cafeRect('table-'+x+'-'+z,x,z,1.45,1.2))),
 cafeRect('deck-table-left',-3.1,7.05,1.4,1.3),
 cafeRect('deck-table-right',3.1,7.05,1.4,1.3)
);
// New forest trunks have 2D collision; small ground details are decorative.
GAME_COLLISION_OBSTACLES.push(...FOREST_TREE_POSITIONS.map(([x,z],i)=>({
 id:'forest-v2-'+i,type:'circle',centerX:x,centerZ:z,radius:.95,enabled:true,role:'tree'
})));
let groundSystem=new GroundBounds({centerX:0,centerZ:0,width:100,depth:100});
const ground=groundSystem.getGround();
let collisionSystem=new CollisionWorld2D({
 obstacles:GAME_COLLISION_OBSTACLES,characterRadius:.30,maxStep:.12
});
let core=new CharacterMotionCore2D({
 ground:groundSystem,collision:collisionSystem,
 initialState:{x:0,z:4.5,angle:.55,spin:0},
 tapRadians:.14,spinRadiansPerFrame:.025,moveUnitsPerFrame:.095,deadzone:.06
});

const npcCollisionWorld=new CollisionWorld2D({
 obstacles:[
  ...GAME_COLLISION_OBSTACLES,
  {id:'npc-no-house-interior',type:'rect',centerX:4.5,centerZ:-4.5,width:14,depth:10},
  {id:'npc-no-cafe-interior',type:'rect',centerX:CAFE_X,centerZ:CAFE_Z,width:14,depth:10}
 ],
 characterRadius:.42,maxStep:.12
});

const npcManager=new OutdoorNpcManager({collision:npcCollisionWorld,ground:groundSystem});
const hamsterNpc=npcManager.add('hamster',4.5,3);
return {groundSystem,ground,collisionSystem,core,npcManager,hamsterNpc};
}
