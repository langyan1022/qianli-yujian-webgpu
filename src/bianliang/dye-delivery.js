import * as T from 'three/webgpu';
import {barrowLine,barrowRoute,deliveryAt} from '../world/handcart.js';
import {footprint} from '../world/handcart-art.js';
import {dyeCourt as g} from './dye-plan.js';

const level=()=>g.y;
export function loadingRoutes(){
  return [-1,1].map((side,i)=>{
    const p=u=>new T.Vector3(g.x+u*side,g.y,g.z+18.647);
    return barrowRoute(new T.LineCurve3(p(11.136),p(22.114)),side,i?2:1,i?.981:.126,i);
  });
}

// Sample the loaded wheel, the shafts and the porter's feet a little
// ahead. This also covers the outside of a turn about a fixed axle.
function approaching(p,hero){
  if(!hero||Math.abs(hero.y-g.y)>1.8||!p.at)return false;
  const {x,z,footX,footZ}=p.at;
  const a=hero.x,b=hero.z;
  if(Math.abs(x-a)>3.4||Math.abs(z-b)>3.4)return false;
  const next=deliveryAt(p.route,p.time+.774,level);
  for(let i=0;i<=2;i++){
    const f=i*.5,dx=x+(footX-x)*f-a,dz=z+(footZ-z)*f-b;
    const u=next.x+(next.footX-next.x)*f-a,v=next.z+(next.footZ-next.z)*f-b;
    const d=u*u+v*v;
    if(d<(1.159-.148*f)**2&&d<dx*dx+dz*dz)return true;
  }
  return false;
}

export function clothDeliveries(root){
  const line=barrowLine(root,loadingRoutes(),level,()=>true,'dyer-wheelbarrows',62);
  const {merchants}=line;
  for(const p of merchants){
    p.actor.userData.clearance=[[0,.688,.409],[0,footprint,.596]];
  }
  let last=-Infinity,active=false;
  function clear(){
    active=line.root.visible=false;
    last=-Infinity;
  }
  function update(t,hour,cam,hero,pack,actors,shade){
    const dt=t-last;
    last=t;
    if(merchants.some(p=>!p.rig))line.dress(pack);
    const working=hour>=5.938&&hour<18.701;
    if(!working&&(!active||(cam.x-g.x)**2+(cam.z-g.z-18.65)**2>32**2))return clear();
    active=true;
    for(const p of merchants){
      if(dt<0||dt>.4||p.time==null){
        p.time=t;p.speed=1;
      }else{
        const pace=approaching(p,hero)?0:1;
        p.speed=T.MathUtils.damp(p.speed,pace,pace?3.4:9.3,dt);
        p.time+=dt*p.speed;
      }
    }
    line.update(t,cam,p=>p.time);
    for(const p of merchants)if(p.group.visible&&p.at){
      actors.push(p.actor);
      const {x,y,z,footX,footZ}=p.at;
      shade?.add(x,y,z,.746,.742);
      shade?.add(footX,y,footZ,.54,.49);
    }
  }
  return {merchants,clear,update};
}
