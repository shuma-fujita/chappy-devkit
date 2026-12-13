export function createActorGeometry(createMeshGeometry){
const PLAYER_MESH_SCALE=1.8/2.12,HAMSTER_MESH_SCALE=1.5/2.47,HAMSTER_LITE_SCALE=1.5/2.40;
const parts=[];function part(name,offset=[0,0,0]){const m={p:[],n:[],c:[]};parts.push({name,m,offset});return m}function rgb(c){return[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]}function tri(m,a,b,c,col){const u=b.map((v,i)=>v-a[i]),v=c.map((w,i)=>w-a[i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;for(const p of [a,b,c]){m.p.push(...p);m.n.push(...n.map(v=>v/l));m.c.push(...rgb(col))}}function quad(m,a,b,c,d,col){tri(m,a,b,c,col);tri(m,a,c,d,col)}function cube(m,x,y,z,w,h,d,col){const l=x-w/2,r=x+w/2,f=z+d/2,b=z-d/2,t=y+h;quad(m,[l,y,f],[r,y,f],[r,t,f],[l,t,f],col);quad(m,[r,y,b],[l,y,b],[l,t,b],[r,t,b],col);quad(m,[l,y,b],[l,y,f],[l,t,f],[l,t,b],col);quad(m,[r,y,f],[r,y,b],[r,t,b],[r,t,f],col);quad(m,[l,t,f],[r,t,f],[r,t,b],[l,t,b],col);quad(m,[l,y,b],[r,y,b],[r,y,f],[l,y,f],col)}function ellipsoid(m,x,y,z,rx,ry,rz,col,lat=10,lon=14){const p=(a,b)=>[x+rx*Math.sin(a)*Math.cos(b),y+ry*Math.cos(a),z+rz*Math.sin(a)*Math.sin(b)];for(let i=0;i<lat;i++)for(let j=0;j<lon;j++){const a=p(i*Math.PI/lat,j*2*Math.PI/lon),b=p((i+1)*Math.PI/lat,j*2*Math.PI/lon),c=p(i*Math.PI/lat,(j+1)*2*Math.PI/lon),d=p((i+1)*Math.PI/lat,(j+1)*2*Math.PI/lon);tri(m,a,c,b,col);tri(m,c,d,b,col)}}function sphere(m,x,y,z,r,col){ellipsoid(m,x,y,z,r,r,r,col)}function slab(m,a,b,c,d,t,col){const down=p=>[p[0],p[1]-t,p[2]];quad(m,a,b,c,d,col);quad(m,down(d),down(c),down(b),down(a),0x49352e);for(const [u,v] of [[a,b],[b,c],[c,d],[d,a]])quad(m,u,v,down(v),down(u),0x49352e)}

const avatar=part('avatar');cube(avatar,0,0,0,.7,1.25,.55,0xe6a97e);sphere(avatar,0,1.57,0,.47,0xf1d0a8);cube(avatar,0,1.92,-.06,.84,.2,.73,0x79543c);for(const x of [-.17,.17])sphere(avatar,x,1.6,-.42,.065,0x2c2a25);sphere(avatar,0,1.4,-.47,.08,0xc77c72);
const ham=part('hamster',[4.5,0,3]),brown=0xbd854c,cream=0xf7e6c7;ellipsoid(ham,0,.77,0,.79,.84,.66,brown,12,16);ellipsoid(ham,0,.66,.43,.59,.66,.29,cream);ellipsoid(ham,0,1.67,.07,.72,.65,.63,brown);for(const x of [-.43,.43])ellipsoid(ham,x,1.47,.52,.33,.32,.22,cream);ellipsoid(ham,0,1.28,.63,.27,.18,.17,cream);for(const x of [-.51,.51]){ellipsoid(ham,x,2.19,.03,.22,.28,.14,brown);ellipsoid(ham,x,2.19,.16,.145,.19,.045,0xd99099)}for(const x of [-.29,.29])sphere(ham,x,1.76,.63,.105,0x161419);ellipsoid(ham,0,1.45,.82,.11,.075,.085,0xf09aaa);for(const x of [-.7,.7])ellipsoid(ham,x,.87,.29,.18,.29,.2,brown);for(const x of [-.46,.46])ellipsoid(ham,x,.13,.3,.27,.15,.37,cream);

// Shared low-poly character asset: an unanimated, pilotless ghost helicopter.
// Game/world code owns opacity, position, flight motion and camera.
const ghostHeli=part('ghost-helicopter');
ellipsoid(ghostHeli,0,1.08,0,.66,.69,.62,0xe9f8fb,9,12);
ellipsoid(ghostHeli,0,.70,.04,.59,.39,.61,0xd5edf3,8,12);
for(const x of [-.24,.24])ellipsoid(ghostHeli,x,1.23,-.55,.095,.14,.065,0x273847,6,8);
ellipsoid(ghostHeli,0,.99,-.61,.09,.06,.05,0x4d6878,5,8);
// Compact fixed rotor and tail: simple geometry, no animation.
cube(ghostHeli,0,1.80,0,.08,.20,.08,0x7b9eaa);
cube(ghostHeli,0,1.99,0,2.12,.055,.15,0x64808d);
cube(ghostHeli,0,1.18,.77,.24,.20,1.04,0xd5edf3);
cube(ghostHeli,0,1.18,1.39,.07,.75,.07,0x64808d);
cube(ghostHeli,0,.83,1.46,.65,.07,.07,0x64808d);
for(const x of [-.43,.43])cube(ghostHeli,x,.25,0,.07,.07,1.10,0x78949c);

const hamsterLiteMesh={p:[],n:[],c:[]};
ellipsoid(hamsterLiteMesh,0,.78,0,.78,.79,.66,0xbd854c,4,6);
ellipsoid(hamsterLiteMesh,0,.64,.43,.57,.58,.25,0xf7e6c7,4,6);
ellipsoid(hamsterLiteMesh,0,1.63,.06,.7,.65,.59,0xbd854c,4,6);
for(const x of [-.46,.46])ellipsoid(hamsterLiteMesh,x,1.45,.52,.3,.29,.20,0xf7e6c7,4,6);
for(const x of [-.5,.5])ellipsoid(hamsterLiteMesh,x,2.13,.12,.22,.27,.14,0xbd854c,4,6);
for(const x of [-.28,.28])ellipsoid(hamsterLiteMesh,x,1.75,.63,.11,.11,.10,0x161419,4,6);
ellipsoid(hamsterLiteMesh,0,1.45,.8,.13,.09,.11,0xf09aaa,4,6);
const hamsterLiteGeometry=createMeshGeometry({
 id:'komorebi3d:hamster-lite-shared',
 positions:hamsterLiteMesh.p.map(v=>v*HAMSTER_LITE_SCALE),normals:hamsterLiteMesh.n,colors:hamsterLiteMesh.c
});


const result=Object.fromEntries(parts.filter(p=>p.m.p.length).map(p=>{const scale=p.name==='avatar'?PLAYER_MESH_SCALE:p.name==='hamster'?HAMSTER_MESH_SCALE:1;return [p.name,createMeshGeometry({id:'play:'+p.name,positions:p.m.p.map(v=>v*scale),normals:p.m.n,colors:p.m.c})];}));
return {...result,hamsterLite:hamsterLiteGeometry};
}
