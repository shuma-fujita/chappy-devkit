export class OutdoorNpcManager {
 constructor({collision,ground}){
  this.collision=collision;
  this.ground=ground;
  this.agents=[];
  this.ids=new Set();
  this.drawCandidates=[];this.visibleCount=0;this.drawCount=0;
  this.maxDrawn=65;this.maxDrawDistance=70;this.candidatesInRange=0;this.primaryDrawn=1;
  this.visibleTicks=0;
  this.offscreenTicks=0;
 }
 add(id,x,z){
  if(this.ids.has(id)||this.collision.collides(x,z))throw new Error('Invalid NPC start: '+id);
  const initialSeed=(0x7a4b91ce ^ Math.imul(this.agents.length+1,0x9e3779b9))>>>0;
  const a={id,startX:x,startZ:z,x,z,drawX:x,drawZ:z,yaw:0,drawYaw:0,
   moving:true,speed:.63,remaining:2.8,accumulated:0,visible:true,score:0,seed:initialSeed,initialSeed};
  this.agents.push(a);this.ids.add(id);
  return a;
 }
 setPopulation(target){
  if(target!==1&&target!==1000)throw new RangeError('NPC count must be 1 or 1000');
  if(target===1){
   this.agents.length=1;this.ids.clear();this.ids.add(this.agents[0].id);
   this.reset();return 1;
  }
  if(this.agents.length===1000)return 1000;
  const base=this.agents[0],cell=92/35,total=36*36;
  // Deterministically shuffle grid positions to distribute NPCs over the whole map.
  for(let i=0;i<total&&this.agents.length<1000;i++){
   const j=(i*325+217)%total;
   const x=-46+(j%36)*cell,z=-46+Math.floor(j/36)*cell;
   if(this.collision.collides(x,z)||Math.hypot(x-base.x,z-base.z)<1.8)continue;
   const a=this.add('stress-'+i,x,z);
   a.yaw=a.drawYaw=(a.initialSeed/4294967296)*Math.PI*2;
   a.remaining=.6+((a.initialSeed>>>8)%350)/100;
   a.accumulated=(a.initialSeed%1000)/1000;
  }
  if(this.agents.length!==1000)throw new Error('No 1000 safe spawn points');
  return this.agents.length;
 }
 random(a){
  // Fast per-agent deterministic generator; no repeated random object allocation.
  a.seed=(Math.imul(1664525,a.seed)+1013904223)>>>0;
  return a.seed/4294967296;
 }
 reset(){
  for(const a of this.agents){
   a.x=a.drawX=a.startX;a.z=a.drawZ=a.startZ;
   a.yaw=a.drawYaw=0;a.moving=true;a.speed=.63;a.remaining=2.8;
   a.accumulated=0;a.visible=true;a.seed=a.initialSeed;
  }
  this.visibleTicks=0;this.offscreenTicks=0;
  this.visibleCount=0;this.drawCount=0;this.candidatesInRange=0;this.primaryDrawn=1;this.drawCandidates.length=0;
 }
 isVisible(a,view){
  // Conservative perspective-frustum check. A margin prevents rapid LOD flipping.
  const [ex,ey,ez]=view.eye,[tx,ty,tz]=view.target;
  let fx=tx-ex,fy=ty-ey,fz=tz-ez;
  const length=Math.hypot(fx,fy,fz)||1;
  fx/=length;fy/=length;fz/=length;
  const horizontal=Math.hypot(fx,fz)||1;
  const rx=-fz/horizontal,rz=fx/horizontal;
  const ux=-rz*fy,uy=rz*fx-rx*fz,uz=rx*fy;
  const vx=a.x-ex,vy=1.15-ey,vz=a.z-ez;
  const depth=vx*fx+vy*fy+vz*fz;
  if(depth<-.8)return false;
  const side=vx*rx+vz*rz,up=vx*ux+vy*uy+vz*uz;
  const halfHeight=Math.max(0,depth)*.41421356+1.8;
  const visible=Math.abs(up)<=halfHeight&&Math.abs(side)<=halfHeight*.75+1.0;
  if(visible)a.score=vx*vx+vy*vy+vz*vz;
  return visible;
 }
 chooseNext(a){
  if(this.random(a)<.25){
   a.moving=false;a.remaining=.9+this.random(a)*1.8;
  }else{
   a.moving=true;a.yaw=this.random(a)*Math.PI*2;
   a.speed=.46+this.random(a)*.30;
   a.remaining=2.0+this.random(a)*3.2;
  }
 }
 step(a,elapsed){
  let left=elapsed;
  while(left>1e-6){
   if(a.remaining<=1e-6)this.chooseNext(a);
   const span=Math.min(left,.24,a.remaining);
   if(a.moving){
    const dx=Math.sin(a.yaw)*a.speed*span,dz=Math.cos(a.yaw)*a.speed*span;
    const prevX=a.x,prevZ=a.z;
    this.collision.move(a,dx,dz,this.ground);
    // Wall or tree encountered: turn away, never enter building interiors.
    if(Math.hypot(a.x-prevX,a.z-prevZ)<Math.hypot(dx,dz)*.65){
     a.yaw+=Math.PI*.6+this.random(a)*Math.PI*.8;
     a.remaining=Math.min(a.remaining,1.1);
    }
   }
   a.remaining-=span;left-=span;
  }
 }
 update(dt,view){
  const seconds=Math.max(0,Math.min(.05,dt));
  this.visibleCount=0;this.candidatesInRange=0;this.drawCandidates.length=0;
  for(const a of this.agents){
   a.visible=this.isVisible(a,view);
   const cadence=a.visible?.1:1.0;
   a.accumulated+=seconds;
   if(a.accumulated>=cadence){
    const elapsed=a.accumulated;a.accumulated=0;
    this.step(a,elapsed);
    if(a.visible)this.visibleTicks++;else this.offscreenTicks++;
   }
   if(a.visible){
    this.visibleCount++;
    if(a!==this.agents[0]&&(a.x-view.playerX)**2+(a.z-view.playerZ)**2<=this.maxDrawDistance*this.maxDrawDistance){this.drawCandidates.push(a);this.candidatesInRange++;}
    const blend=Math.min(1,seconds*12);
    a.drawX+=(a.x-a.drawX)*blend;
    a.drawZ+=(a.z-a.drawZ)*blend;
    const delta=Math.atan2(Math.sin(a.yaw-a.drawYaw),Math.cos(a.yaw-a.drawYaw));
    a.drawYaw+=Math.max(-3*seconds,Math.min(3*seconds,delta));
   }else{
    a.drawX=a.x;a.drawZ=a.z;a.drawYaw=a.yaw;
   }
  }
  const primary=this.agents[0];
  this.primaryDrawn=primary.visible&&
   (primary.x-view.playerX)**2+(primary.z-view.playerZ)**2<=this.maxDrawDistance*this.maxDrawDistance?1:0;
  this.drawCandidates.sort((a,b)=>a.score-b.score);
  const extraLimit=Math.max(0,this.maxDrawn-this.primaryDrawn);
  if(this.drawCandidates.length>extraLimit)this.drawCandidates.length=extraLimit;
  this.drawCount=this.drawCandidates.length+this.primaryDrawn;
 }
}
