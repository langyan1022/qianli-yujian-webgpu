import * as THREE from 'three/webgpu';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {architecturalMesh} from './architectural-mesh.js';
import {structureGeometry} from './song-structures.js';
import {STONE,ash} from './landmark-joinery.js';
import {bridgePlan} from './landmark-bridges.js';

const {abs,ceil,max,min,cos,sin,hypot,floor}=Math;
const cell=x=>floor(x/24);
function toGround(p,c,s,groundAt){
  return (x,z)=>groundAt(p.x+x*c*p.scaleX+z*s*p.scaleZ,p.z-x*s*p.scaleX+z*c*p.scaleZ);
}
function inFloor(f,x,z){
  const u=abs(x-f.x),v=abs(z-f.z);
  return u<=f.w*.5&&v<=f.d*.5&&(!f.octagon||u+v<=f.w*Math.SQRT1_2);
}

// The old envelope only described the plot, including its eaves. Measure the
// actual footprint after applying the variation in each site's proportions.
// Stone may be buried but the paving and threshold have to clear the ground.
function seat(p,site,g){
  const bridge=bridgePlan(p.id);
  if(bridge){
    const x=bridge.half;
    let high=-Infinity;
    for(const d of [-1,1])for(const z of [-.82,0,.82])high=max(high,g(d*x,z));
    p.y=high+.016-bridge.landing*p.scaleY;
    return;
  }
  if(!site.floors.length){
    // A freestanding arch has separate stone footings, no raised slab.
    for(const x of [-4.821,-2.426,2.426,4.821])p.y=max(p.y,g(x,0)-.173*p.scaleY);
    return;
  }
  for(const f of site.floors){
    const nx=ceil(f.w*p.scaleX/.985),nz=ceil(f.d*p.scaleZ/.985);
    let high=-Infinity;
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const x=f.x+f.w*(i/nx-.5),z=f.z+f.d*(j/nz-.5);
      if(inFloor(f,x,z))high=max(high,g(x,z));
    }
    p.y=max(p.y,high+(.049-f.y)*p.scaleY);
  }
  for(const a of site.stairs){
    if(site.entry)continue;
    p.y=max(p.y,g(a.x,a.z+a.run*a.n)-.052*p.scaleY);
  }
}
function fittedSteps(p,site,g,courses){
  const flights=[];
  const sx=p.scaleX,sz=p.scaleZ,sy=p.scaleY;
  for(const a of site.stairs){
    const run=a.run,z=a.z-.063*run;
    const levels=Array.from({length:a.n},(_,i)=>a.y*(1-i/a.n)-.036);
    flights.push({x:a.x,z,w:a.w,run,levels});
  }
  if(!g)return flights;
  const end=site.entry??site.stairs[0];
  if(!end)return flights;
  const {x,w}=end;
  const z=end.z+(end.n?end.run*(end.n-.063):0);
  const run=.352/sz;
  const levels=[];
  let top=.009;
  courses.frame(p.x,p.y,p.z,p.yaw);
  for(let i=0;i<9;i++){
    const v=z+run*(i+.5);
    const low=(g(x,v)-p.y)/sy;
    if((top-low)*sy<.09)break;
    levels.push(top);
    const bottom=min(low-.318,top-.558);
    courses.box(i%2?ash:0x979080,x*sx,(bottom+top)*.5*sy,v*sz,w*sx,(top-bottom)*sy,run*sz+.008,0,0,0,STONE);
    courses.box(0x9e9885,x*sx,top*sy-.044,(v+run*.48)*sz,w*sx+.023,.087,.063,0,0,0,STONE);
    top-=min(.156/sy,(top-low)*.863);
  }
  if(levels.length)flights.push({x,z,w,run,levels});
  return flights;
}

// A small spatial index keeps these floors out of the hot terrain loop.
// The rail and wall colliders use the same origin, rotation and scales.
export function fitLandmarkSites(placements,root,material,colliders,groundAt){
  const grid=new Map();
  const courses=architecturalMesh(null,true);
  for(const p of placements){
    const c=cos(p.yaw),s=sin(p.yaw);
    const mesh=structureGeometry(p,true);
    const site=mesh.userData.site;
    const g=groundAt?toGround(p,c,s,groundAt):null;
    if(g)seat(p,site,g);
    if(colliders)for(const b of site.blocks){
      const collider=pushAlignedOrObbCollider(colliders,{
        ox:p.x,oz:p.z,baseY:p.y,yaw:p.yaw,lx:b.x*p.scaleX,lz:b.z*p.scaleZ,ly0:b.y*p.scaleY,
        w:b.w*p.scaleX,d:b.d*p.scaleZ,h:b.h*p.scaleY,tag:'landmark-'+b.tag,
      });
      // shopHouse has a closed opaque core behind the recessed frontage.
      // Door leaves, garden walls and pavilion posts are never occluders.
      if(collider&&b.tag==='wall'&&b.w>8&&b.d>5.5&&b.h>6){
        collider.eaveY=p.y+(b.y+b.h-.28)*p.scaleY;
      }
    }
    if(!site.floors.length)continue;
    const flights=fittedSteps(p,site,g,courses);
    const {min:m,max:M}=mesh.boundingBox;
    const radius=hypot(max(abs(m.x),abs(M.x))*p.scaleX,max(abs(m.z),abs(M.z))*p.scaleZ+3.3);
    const entry={p,c,s,floors:site.floors,flights};
    for(let i=cell(p.x-radius);i<=cell(p.x+radius);i++){
      for(let j=cell(p.z-radius);j<=cell(p.z+radius);j++){
        const k=i*8192+j;
        if(!grid.has(k))grid.set(k,[]);
        grid.get(k).push(entry);
      }
    }
  }
  const g=courses.finish();
  if(g){
    const steps=new THREE.Mesh(g,material);
    steps.name='site-stair-extensions';
    steps.receiveShadow=true;
    steps.userData.noConsolidate=true;
    root.add(steps);
  }
  return function floorAt(x,z){
    const group=grid.get(cell(x)*8192+cell(z));
    if(!group)return -Infinity;
    let y=-Infinity;
    for(const {p,c,s,floors,flights} of group){
      const dx=x-p.x,dz=z-p.z,u=(dx*c-dz*s)/p.scaleX,v=(dx*s+dz*c)/p.scaleZ;
      for(const f of floors)if(inFloor(f,u,v))y=max(y,p.y+f.y*p.scaleY);
      for(const a of flights){
        if(abs(u-a.x)>a.w*.5+.052)continue;
        const i=floor((v-a.z)/a.run);
        if(i>=0&&i<a.levels.length)y=max(y,p.y+a.levels[i]*p.scaleY);
      }
    }
    return y;
  };
}
