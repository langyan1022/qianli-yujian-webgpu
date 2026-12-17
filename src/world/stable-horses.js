import * as THREE from 'three/webgpu';
import {herdLevels,herdSkin} from './herd-skin.js';
import {createSongGLTFLoader} from '../gltf-loader-factory.js';
import {createGroundShade} from '../ground-shade.js';
import {CIRCUIT, STRIDE, createHoofPlant, paddockPoint} from './paddock-track.js';

let pack;
export function loadRiverHorses() {
  return pack??=createSongGLTFLoader().loadAsync('./assets/creatures/river-horse.glb')
    .then(prepareHorseTiers).catch(error=>{
      console.warn('马场模型读取失败，保留简模',error);
      return null;
    });
}

// The coat is vertex painted. Only change the red-brown areas, keeping
// the socks, star, nose, eyelids, pupils, hooves and individual locks.
function coatVariant(base,kind) {
  if(!kind)return base;
  const geo=new THREE.BufferGeometry();
  const paint=base.attributes.color.clone();
  geo.index=base.index;
  Object.assign(geo.attributes,base.attributes,{color:paint});
  for(let i=0;i<paint.count;i++) {
    const r=paint.getX(i),g=paint.getY(i),b=paint.getZ(i);
    if(r<.043 || r<1.87*g)continue;
    const cover=THREE.MathUtils.smoothstep(r,.043,.117);
    let red,green,blue;
    if(kind===1) {
      const p=base.attributes.position;
      const y=p.getY(i),z=p.getZ(i);
      const dapples=Math.max(0,Math.cos(41*y-6*z)*Math.sin(42*z+7*y))**2;
      red=r*1.27+.071*(1-dapples);
      green=red*.935;blue=red*.84;
    } else if(kind===2) {
      red=r*.235;green=g*.345;blue=b*.511;
    } else {
      red=r*1.21;green=g*1.31;blue=b*.83;
    }
    paint.setXYZ(i,r+cover*(red-r),g+cover*(green-g),b+cover*(blue-b));
  }
  return geo;
}

export async function prepareHorseTiers(glb) {
  return prepareHorses(glb,...await herdLevels(glb));
}

export function prepareHorses(glb,mid,shadow) {
  const base=glb.scene.getObjectByName('River_horse').geometry;
  const coats=[0,1,2,3].map(i=>coatVariant(base,i));
  const {instance,clips}=herdSkin(glb,coats,mid,shadow);
  return {
    road(kind) {
      const {obj,mixer,detail}=instance(kind);
      const names=['Rest','Walk','Trot','Canter','Gallop'];
      const actions=names.map(name=>mixer.clipAction(clips[name]).play());
      obj.name='river-horse-road';
      return {obj,pose(seconds,phase,weights,d2=0){
        detail(d2);
        for(let i=0;i<actions.length;i++){
          const action=actions[i];
          action.setEffectiveWeight(weights[i]??0);
          action.time=i===0?seconds%clips.Rest.duration:phase;
        }
        mixer.update(0);
      }};
    },
    make(kind,motion) {
      const {obj,mixer,detail}=instance(kind);
      obj.name='river-horse-'+motion;
      const clip=clips[motion];
      mixer.clipAction(clip).play();
      const plant=motion==='Walk'?createHoofPlant(obj):null;
      return {obj,pose(time,distance,range=0){
        detail(range*range);
        plant?.restore();
        mixer.setTime(time%clip.duration);
        plant?.plant(distance,time);
      }};
    },
  };
}

// Assemble actors under a separate transform so visual swaps never reset
// the path, the horse's heading, or its phase in the stride.
export function createStableHerd(parent,placeholder) {
  const group=new THREE.Group();
  group.name='riverside-paddock';
  parent.add(group);
  const contacts=createGroundShade(group,34,'hoof-contacts',{opacity:.57});
  const horses=Array.from({length:10},(_,i)=>{
    const root=new THREE.Group();
    const proxy=placeholder(i+1);
    const moving=i>=6;
    const motion=moving?'Walk':i%3===0?'Rest':'Feed';
    root.name=moving?'paddock-walker':'manger-horse';
    if(!moving){
      root.rotation.y=Math.PI+(.04*Math.sin(i*7));
      root.position.set(26.5+i*3.6,.21,40.14);
    }
    root.add(proxy);
    group.add(root);
    const offset=moving?(i-6)*CIRCUIT/4:0;
    return {root,proxy,moving,motion,offset,phase:i*1.79,kind:[1,0,3,2,1,0,3,0,1,2][i]};
  });
  let requested=false,previous=-Infinity;
  const point={};
  function update(time,range=0) {
    group.visible=range<192;
    if(!group.visible)return;
    if(range<185 && !requested && typeof window!=='undefined') {
      requested=true;
      loadRiverHorses().then(data=>{
        if (!data)return;
        for(const row of horses) {
          const real=data.make(row.kind,row.motion);
          row.pose=real.pose;
          row.root.remove(row.proxy);
          row.root.add(real.obj);
          row.proxy=null;
        }
        previous=-Infinity;
      });
    }
    if (range>43 && time>=previous && time-previous<(range<94?.068:.14))return;
    previous=time;
    const d=time*1.247;
    for(const h of horses) {
      const {root,moving,phase}=h;
      const distance=d+h.offset;
      const cycle=moving?distance/STRIDE+phase:time*(.832+.107*Math.sin(phase))+phase;
      if(moving){
        paddockPoint(distance,point);
        root.position.set(point.x,.14,point.z);
        root.rotation.y=point.yaw;
      }
      if(h.pose)h.pose(cycle,distance,range);
      else {
        const {neckPivot,tailPivot,legPivots}=h.proxy.userData;
        neckPivot.rotation.x=moving?-.06*Math.cos(cycle*4*Math.PI):.21+.19*Math.sin(cycle);
        tailPivot.rotation.z=.19*Math.sin(cycle*3.14);
        if (moving) for(let i=0;i<4;i++)
          legPivots[i].rotation.x=.34*Math.sin((cycle-i*.25)*Math.PI*2);
      }
      const {x,y,z}=root.position;
      const dx=Math.sin(root.rotation.y)*.5,dz=Math.cos(root.rotation.y)*.5;
      contacts.add(x,y,z,1.9,1.9);
      contacts.add(x+dx,y,z+dz,1.24,1.24);
      contacts.add(x-dx,y,z-dz,1.24,1.24);
    }
    contacts.commit();
  }
  update(0,191);
  function collect(query,cx,baseY,cz,yaw) {
    const c=Math.cos(yaw),s=Math.sin(yaw);
    for (const {root} of horses) {
      const {x,y,z}=root.position;
      const bx=cx+x*c+z*s,bz=cz+z*c-x*s;
      const dx=Math.sin(yaw+root.rotation.y),dz=Math.cos(yaw+root.rotation.y);
      for(const f of [-.52,0,.49,.88])
        query.add(bx+f*dx,baseY+y,bz+f*dz,f>.7?.203:.343);
    }
  }
  return {group,update,collect};
}
