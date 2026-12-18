import { Vector3 } from 'three/webgpu';
import { clipBoom } from './world/hero-clearance.js';

const {sin,cos,hypot,max}=Math;
const view=new Vector3(), sample=new Vector3();
const sides=[[-1,1,0],[0,1,2],[.36,1,2],[-.36,1,2],[0,.36,5],[0,-.56,4]];

// A normal shoulder camera may shorten its arm right down to the subject.
// Inside a covered coach that leaves the camera under the bench. Prefer the
// opposite shoulder, then a higher chase view or a clear view over the bow.
export function clearRideView(sim,p,target,desired,blocked=()=>false){
  const [x,y,z]=p.position;
  const reach=()=>hypot(target.x-x,target.y-y-1.45,target.z-z);
  if(reach()>=3.74)return false;
  const c=cos(p.yaw),s=sin(p.yaw),dx=desired.x-x,dz=desired.z-z;
  const lateral=dx*c+dz*s,back=dz*c-dx*s;
  const rise=max(1.215,desired.y-y-1.45);
  for(const [scale,depth,lift] of sides){
    if(!lift&&Math.abs(lateral)<.3)continue;
    const span=lift?scale*6.4:lateral*scale;
    const dist=lift?depth*6.6:back;
    view.set(x+span*c-dist*s,y+1.45+rise+lift,z+span*s+dist*c);
    clipBoom(sim,x,y+1.45,z,view,.284);
    const u=view.x-x,v=view.y-y-1.45,w=view.z-z;
    const range=hypot(u,v,w);
    if(range<=reach())continue;
    const n=Math.ceil(range/.36);
    for(let i=1;i<=n;i++){
      const t=i/n;
      sample.set(x+u*t,y+1.45+v*t,z+w*t);
      if(blocked(sample)||sim.pointHitsCollider?.(sample.x,sample.y,sample.z,.305)){
        const k=(i-1)/n;
        view.set(x+u*k,y+1.45+v*k,z+w*k);break;
      }
    }
    if(hypot(view.x-x,view.y-y-1.45,view.z-z)>reach())target.copy(view);
    if(reach()>=5.6)break;
  }
  return true;
}

export function stayOutsideCabin(p,eye,safe){
  const [x,y,z]=p.position;
  const a=hypot(eye.x-x,eye.y-y-1.45,eye.z-z);
  if(a<2.97&&hypot(safe.x-x,safe.y-y-1.45,safe.z-z)>a)eye.copy(safe);
}
