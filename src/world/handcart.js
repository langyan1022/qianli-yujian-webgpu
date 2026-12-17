import * as THREE from 'three/webgpu';
import {footprint, gripBack, gripHeight, gripWidth, rimRadius, barrowKit} from './handcart-art.js';
import {pose, dressForDistance, upgrade} from './citizen-pose.js';
import {reachGrip} from './household-grip.js';
import {outAndBack} from './out-and-back.js';

const {abs, atan2, cos, sin, PI}=Math;
const {clamp, smoothstep}=THREE.MathUtils;
const pitchRadius=Math.hypot(gripHeight,gripBack),handleTilt=atan2(gripHeight,gripBack);
const up=new THREE.Vector3(0,1,0);
const deliveries=[
  // Bank, first/last stations, cargo, opening phase. A turn sweeps away from
  // the rail. The side streets keep access to the bridge ramps and landings.
  [1,5,37,2,.29], [1,43,68,0,.449], [1,85,109,1,.861],
  [1,115,139,2,.138], [1,157,196,1,.051], [1,221,240,0,.754],
  [-1,104,116,0,.285], [-1,157,193,2,.147], [-1,224,239,1,.575],
];

const axle=new THREE.Vector3(),along=new THREE.Vector3();
const tool={tip:new THREE.Vector3(),axis:new THREE.Vector3(),slope:-.365};
const foot=new THREE.Vector3(),ankle=new THREE.Vector3(),axis=new THREE.Vector3();
const aim=new THREE.Vector3(),pole=new THREE.Vector3(),knee=new THREE.Vector3();
const turnQ=new THREE.Quaternion(),q=new THREE.Quaternion(),inverse=new THREE.Matrix4();

function makeRoute(quays,[side,first,last,kind,phase],id){
  const bank=quays.banks.find(b=>b.side===side);
  const points=[];
  for(let i=first;i<=last;i++)points.push(new THREE.Vector3(...bank.spot(i,6.969)));
  const path=new THREE.CatmullRomCurve3(points);
  return {...barrowRoute(path,side,kind,phase,id),first,last};
}

// The wheel runs on the ground profile. A stop, turn and departure
// take the same time on a wharf and inside a level loading court.
export function barrowRoute(path,side,kind,phase,id){
  const length=path.getLength(),speed=.917+.074*(id%3),brake=1.06;
  const move=length/speed+brake;
  const stop=2.84+.75*(id%4),turn=5.49+.2*kind;
  const half=move+stop+turn+.82;
  return {path,side,kind,length,speed,brake,move,stop,turn,half,offset:phase*2*half};
}

export function deliveryAt(route,t,heightAt){
  const {path,side,stop}=route;
  const {u,walk,back,turnAngle,pivot,travelled,rest}=outAndBack(route,t);
  path.getPointAt(u,axle);
  path.getTangentAt(u,along);
  const direction=back?-side:side;
  const yaw=atan2(along.x,along.z)+side*PI*(back?1-turnAngle:turnAngle);
  const x=axle.x,z=axle.z,y=heightAt(x,z);
  const footX=x-footprint*sin(yaw),footZ=z-footprint*cos(yaw);
  const footY=heightAt(footX,footZ);
  const pitch=Math.asin(clamp((footY-y+gripHeight)/pitchRadius,-1,1))-handleTilt;
  return {x,y,z,yaw,pitch,footX,footY,footZ,travelled,walk,pivot,direction,turnAngle,
    pause:smoothstep(-rest,0,.65)*(1-smoothstep(-rest,stop-.55,stop))};
}

function legBasis(person,side){
  const key=side===1?'L':'R',n=person.rig.nodes;
  const thigh=n['thigh'+key],calf=n['calf'+key],shoe=n['foot'+key];
  const rest=shoe.getWorldQuaternion(new THREE.Quaternion());
  const initial=shoe.getWorldPosition(new THREE.Vector3());
  return {side,thigh,calf,shoe,rest,initial,
    saved:[thigh,calf,shoe].map(bone=>[bone,bone.quaternion.clone()])};
}

// During the turn the porter walks a small circle around the stationary
// axle. Alternate the support foot and the leading foot in world space.
// A forward walk clip here would skate sideways through the flagstones.
function pivotStep(leg,at,heightAt){
  const {side,thigh,calf,shoe,initial,rest}=leg;
  const {x,z,turnAngle:f,yaw,direction}=at;
  const beats=9,beat=Math.min(beats-1,Math.floor(f*beats));
  const phase=clamp(2*(f*beats-beat)-(side===direction?1:0),0,1);
  const angle=yaw+direction*PI*((beat+smoothstep(phase,0,1))/beats-f);
  const strength=smoothstep(Math.min(f,1-f),0,.013);
  const reach=footprint-initial.z;
  const wx=x-reach*sin(angle)+initial.x*cos(angle);
  const wz=z-reach*cos(angle)-initial.x*sin(angle);
  const lift=.067*sin(PI*phase)**2;
  foot.set(wx,heightAt(wx,wz)+initial.y+lift,wz);
  thigh.parent.updateWorldMatrix(true,false);
  inverse.copy(thigh.parent.matrixWorld).invert();
  ankle.copy(foot).applyMatrix4(inverse);
  axis.subVectors(ankle,thigh.position);
  const a=calf.position.length(),b=shoe.position.length();
  const d=clamp(axis.length(),abs(a-b)+.001,a+b-.001);
  axis.normalize();
  pole.set(sin(yaw),0,cos(yaw)).transformDirection(inverse);
  pole.addScaledVector(axis,-axis.dot(pole)).normalize();
  const l=(a*a-b*b+d*d)/(2*d);
  knee.copy(axis).multiplyScalar(l).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-l*l)));
  aim.copy(calf.position).normalize().applyQuaternion(thigh.quaternion);
  q.setFromUnitVectors(aim,foot.copy(knee).normalize()).multiply(thigh.quaternion);
  thigh.quaternion.slerp(q,strength);
  turnQ.copy(thigh.quaternion).invert();
  axis.multiplyScalar(d).sub(knee).normalize().applyQuaternion(turnQ);
  aim.copy(shoe.position).normalize().applyQuaternion(calf.quaternion);
  q.setFromUnitVectors(aim,axis).multiply(calf.quaternion);
  calf.quaternion.slerp(q,strength);
  calf.getWorldQuaternion(q).invert();
  turnQ.setFromAxisAngle(up,angle).multiply(rest).premultiply(q);
  shoe.quaternion.slerp(turnQ,strength);
}

function push(person,at,t,heightAt){
  const {actor,route,rig,legs}=person;
  const {x,y,z,yaw,pitch,footX,footY,footZ,turnAngle,pivot,walk,travelled,pause}=at;
  const stride=(travelled/person.strideMeters+route.offset)%1;
  const crouch=pivot ? .066*smoothstep(Math.min(turnAngle,1-turnAngle),.012,.061) : 0;
  actor.position.set(footX,footY+.006-crouch,footZ);
  actor.rotation.y=yaw;
  for(const leg of legs)for(const [bone,rot] of leg.saved)bone.quaternion.copy(rot);
  pose(person,t,walk,stride,.082+.074*walk,
    pause*.52*route.side+.07*sin(t*1.36),-.041+.085*pause,0);
  for(const leg of legs){
    for(const [bone,rot] of leg.saved)rot.copy(bone.quaternion);
    if(pivot)pivotStep(leg,at,heightAt);
  }
  const reach=gripBack*cos(pitch)-gripHeight*sin(pitch);
  tool.tip.set(x-reach*sin(yaw),y+rimRadius+gripHeight*cos(pitch)+gripBack*sin(pitch),z-reach*cos(yaw));
  tool.axis.set(-cos(yaw),0,sin(yaw));
  for(let i=0;i<2;i++){
    const {arm,elbow,wrist}=rig.arms[i],side=i===0?1:-1;
    reachGrip(actor,arm,elbow,wrist,tool,-side*gripWidth,side);
  }
}

export function quayDeliveries(parent,quays,heightAt){
  const routes=deliveries.map((spec,id)=>makeRoute(quays,spec,id));
  const visible=viewer=>!viewer||Math.hypot(viewer.x-190,viewer.z-891)<225;
  return barrowLine(parent,routes,heightAt,visible,'qingxi-riverside-deliveries');
}

export function barrowLine(parent,routes,heightAt,visible,name,distance=108){
  const root=new THREE.Group(),kit=barrowKit();
  root.name=name;
  root.userData.noConsolidate=true;
  parent.add(root);
  const merchants=routes.map((route,id)=>{
    const group=new THREE.Group(),actor=new THREE.Group(),cart=new THREE.Group();
    group.name='song-wheelbarrow-merchant';
    actor.name='porter-at-handles';
    group.add(actor,cart);
    group.visible=false;
    root.add(group);
    const {chassis,rolling}=kit(cart,route.kind);
    const key=id%3===1?'song-commoner':'song-laborer';
    return {group,actor,cart,chassis,rolling,route,key,color:[2,3,0,5,1,2,3,4,0][id],id};
  });
  function dress(pack){
    for(const p of merchants){
      if(p.rig)continue;
      const entry=pack[p.key]??pack['song-laborer'];
      if(!entry?.sourceScene)continue;
      upgrade(p,entry);
      if(!p.rig)continue;
      p.legs=[legBasis(p,1),legBasis(p,-1)];
      p.strideMeters=entry.strideMeters??1.29;
      p.group.traverse(o=>{if(o.isMesh)o.castShadow=true;});
    }
  }
  function update(t,viewer,clock){
    root.visible=visible(viewer);
    if(!root.visible)return;
    for(const p of merchants){
      if(!p.rig)continue;
      const time=clock?.(p)??t;
      const at=deliveryAt(p.route,time,heightAt);
      const d2=viewer?(viewer.x-at.x)**2+(viewer.z-at.z)**2:0;
      p.group.visible=d2<distance**2;
      if(!p.group.visible)continue;
      p.at=at;
      dressForDistance(p,d2);
      p.cart.position.set(at.x,at.y+rimRadius,at.z);
      p.cart.rotation.y=at.yaw;
      p.chassis.rotation.x=at.pitch;
      p.rolling.rotation.x=at.travelled/rimRadius;
      push(p,at,time,heightAt);
    }
  }
  function collectActors(query){
    if(!root.visible)return;
    for(const p of merchants)if(p.group.visible&&p.at){
      const {x,y,z,footX,footY,footZ}=p.at;
      query.add(x,y,z,.565);
      query.add((x+footX)*.5,(y+footY)*.5,(z+footZ)*.5,.397);
      query.add(footX,footY,footZ,.324);
    }
  }
  return {root,merchants,dress,update,collectActors};
}
