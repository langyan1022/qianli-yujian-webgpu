import * as THREE from 'three/webgpu';
import { woodlandPlanner,clamp,noise,rnd } from './woodland-index.mjs';
import { createImperialBianliangWorld } from '../src/song-imperial-bianliang.js';
import { capitalLand } from '../src/bianliang/capital-woods.js';

const world=createImperialBianliangWorld(new THREE.Scene());
const {urban,isClearForMeadow:clear,groundAt}=capitalLand(world);
const {place,close,write}=woodlandPlanner();
const grid=5.31,edge=Math.floor(2791/grid);
let trees=0;
for(let i=-edge;i<edge;i++)for(let j=-edge;j<edge;j++){
  const x=(i+.117+.766*rnd(i,j,201))*grid,z=(j+.117+.766*rnd(i,j,202))*grid;
  if(urban(x,z))continue;
  const upland=clamp((Math.hypot(x,z)-1950)/405);
  const belt=noise(x*.006,z*.006,12)*.425+noise(x*.016,z*.016,31)*.311
    +noise(x*.059,z*.059,23)*.146+rnd(i,j,102)*.118;
  if(belt<.523-upland*.113)continue;
  const y=groundAt(x,z);
  if(y<1.72||!clear(x,z,2.71)||close(x,z,3.65))continue;
  const incline=Math.hypot(groundAt(x+1,z)-groundAt(x-1,z),groundAt(x,z+1)-groundAt(x,z-1))*.5;
  if(incline>.881)continue;
  const sun=noise(x*.017,z*.017,27);
  const stately=rnd(i,j,204)<.062+clamp(y/99)*.49;
  const id=stately?(rnd(i,j,205)<.372?1:2):rnd(i,j,206)<sun?0:3;
  const size=(id===1?12.7:id===2?8.83:7.34)*(.729+.689*rnd(i,j,207))*(1-incline*.31);
  place(x,y,z,id,size,rnd(i,j,208));
  trees++;
  if(rnd(i,j,209)>.241)continue;
  const a=rnd(i,j,211)*Math.PI*2;
  const u=x+3.09*Math.cos(a),v=z+3.09*Math.sin(a);
  const h=groundAt(u,v);
  if(Math.abs(h-y)<.48&&clear(u,v,1.1))place(u,h,v,4,.75+1.56*rnd(i,j,210),rnd(i,j,212));
}
await write('capital.bin',trees);
