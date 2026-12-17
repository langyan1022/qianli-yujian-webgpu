import * as THREE from 'three/webgpu';
import { wardSolid } from './ward-lots.js';
import { counters } from './market-plan.js';

const shops={marketPlaza:counters('marketPlaza'),commercial:counters('commercial')};

export const GARDEN_ENTRY=5.36;
const open=new Set(['courtyards','marketPlaza','artisan','commercial','poorQuarter']);

export function gardenWall(addBox,g,x,mat){
  const side=Math.sign(x);
  for(const [a,b] of [[-15.6,GARDEN_ENTRY-1.01],[GARDEN_ENTRY+1.01,15.6]]){
    addBox(g,[.42,2.5,b-a],[x,1.25,(a+b)*.5],mat);
  }
  // A structural header keeps a clear entrance even beyond trim LOD.
  addBox(g,[.53,.204,2.24],[x,2.429,GARDEN_ENTRY],mat);
  for(const s of [-1,1]){
    const post=addBox(g,[.229,2.192,.166],[x+.125*side,1.323,GARDEN_ENTRY+.935*s],mat);
    post.name='court-hinge';
  }
}

// The camera boom is higher than a pedestrian's head. Follow the door
// axis under its beam, easing back to normal above the inner court.
export function clearGardenGate(lots,point,camera){
  let cap=Infinity,reach=1;
  const dx=camera.x-point[0],dz=camera.z-point[2];
  if(dx*dx+dz*dz>144)return;
  let prior;
  for(let i=0;i<=4;i++){
    const site=lots.at(point[0]+dx*i*.25,point[2]+dz*i*.25);
    if(!site||site===prior||Math.abs(point[1]-site.floor)>1.49)continue;
    const stalls=shops[site.key];
    if(!stalls&&site.key!=='courtyards')continue;
    prior=site;
    const a=point[0]-site.x,b=point[2]-site.z;
    const u=(a*site.c-b*site.s)/site.scX;
    const v=(a*site.s+b*site.c)/site.scZ;
    const du=(dx*site.c-dz*site.s)/site.scX;
    const dv=(dx*site.s+dz*site.c)/site.scZ;
    if(stalls){
      // Find the closest point along the sightline in the counter's
      // frame. Follow under the lanterns and stop short of a centre post.
      for(const {x,z,r} of stalls){
        const t=THREE.MathUtils.clamp(((x-u)*du+(z-v)*dv)/Math.max(.001,du*du+dv*dv),0,1);
        const d=Math.hypot(u+du*t-x,v+dv*t-z);
        if(d>r+1.81)continue;
        const fade=Math.max(0,d-r);
        cap=Math.min(cap,site.floor+1.948*site.sy+fade*fade*.65);
        if(d<.412&&t>.085){
          const ahead=.415/Math.max(.45,Math.hypot(du,dv));
          const contact=THREE.MathUtils.smoothstep(d,.131,.412);
          reach=Math.min(reach,THREE.MathUtils.lerp(Math.max(.162,t-ahead),1,contact));
        }
      }
      continue;
    }
    const sign=u<0?-1:1;
    const t=Math.abs(du)>.01?THREE.MathUtils.clamp((17.8*sign-u)/du,0,1):.5;
    const along=Math.abs(u+t*du-17.8*sign);
    const across=Math.abs(v+t*dv-GARDEN_ENTRY);
    const fade=Math.max(0,along-.95,across-.81);
    if(fade>2.4)continue;
    cap=Math.min(cap,site.floor+1.736*site.sy+fade*fade*.512);
  }
  if(reach<1){
    camera.x=point[0]+dx*reach;
    camera.z=point[2]+dz*reach;
  }
  camera.y=Math.min(camera.y,cap);
}

// Extract a small repeated floor plan before the architecture is baked.
// Wall segments, tables, awning posts, fences and furniture are sized from
// the actual mesh. Do not let roofs or a protruding awning block a walkway.
export function walkPlan(group,houses,trees){
  const shapes=[];
  const box=new THREE.Box3(),mid=new THREE.Vector3(),size=new THREE.Vector3();
  group.updateMatrixWorld(true);
  for(const node of group.children){
    if(node.name==='ward-house')continue;
    box.setFromObject(node);
    if(box.min.y>1.91||box.max.y<.36||box.isEmpty())continue;
    box.getCenter(mid);
    box.getSize(size);
    const kind=node.name==='court-hinge'?'hinge':size.x>14||size.z>14?'wall':'yard';
    shapes.push([mid.x,mid.z,size.x,size.z,box.max.y,kind]);
  }
  for(const h of houses){
    shapes.push([h.x,h.z,h.w+.242,h.d+.242,h.eave+.74*h.rise,'house',h.rotY,-.41,h.eave]);
    if(h.withAwning)for(const sign of [-1,1]){
      const a=h.w*.4*sign,b=h.d/2+2.02;
      const s=Math.sin(h.rotY),c=Math.cos(h.rotY);
      shapes.push([h.x+c*a+s*b,h.z-s*a+c*b,.217,.217,2.65,'post',h.rotY]);
    }
  }
  for(const {matrix} of trees){
    mid.setFromMatrixPosition(matrix);
    const diameter=Math.min(1.045,matrix.getMaxScaleOnAxis()*.527);
    shapes.push([mid.x,mid.z,diameter,diameter,4.154,'tree']);
  }
  return shapes;
}

export function addWalkPlan(site,p,colliders){
  site.open=open.has(site.key);
  if(!site.open){
    wardSolid(colliders,site,0,0,36.83,32.23,p.h,'ward-wall');
    return;
  }
  for(const shape of p.plan)wardSolid(colliders,site,...shape);
  if(site.key==='courtyards'){
    for(const s of [-1,1])for(const edge of [-1,1]){
      wardSolid(colliders,site,17.432*s,GARDEN_ENTRY+edge*.94,1.076,.121,2.426,'door-leaf');
    }
  }
}
