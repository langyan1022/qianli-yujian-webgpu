import {loadRiverHorses} from './stable-horses.js';
import {innStalls} from './inn-stalls.js';
import {createGroundShade} from '../ground-shade.js';

// Collision follows the animal, not the stall. This keeps the vacant
// parts of each bay accessible even before its rig is loaded.
const profile=[[-.624,.369],[-.188,.397],[.297,.39],[.706,.312],[1.067,.22]];
export function stableContacts(entries,{x,z,add},active){
  for(let i=0;i<entries.length;i++){
    if(active&&!active.has(i))continue;
    const horse=entries[i];
    if(Math.abs(x-horse.x)>2.14||Math.abs(z-horse.z)>2.14)continue;
    const k=horse.size??1,dx=Math.sin(horse.yaw)*k,dz=Math.cos(horse.yaw)*k;
    for(const [d,r] of profile)add(horse.x+d*dx,horse.y,horse.z+d*dz,r*k,1.76*k);
  }
}

export function stableHerd(parent,entries,load=loadRiverHorses){
  const active=new Set(),rigs=[];
  let requested=false,pack=null;
  function update(eye,time){
    active.clear();
    for(let i=0;i<entries.length;i++){
      const e=entries[i];
      const d2=eye?(eye.x-e.x)**2+(eye.z-e.z)**2:Infinity;
      let rig=rigs[i];
      if(d2>108**2){
        if(rig)rig.obj.visible=false;
        continue;
      }
      if(!requested){
        requested=true;
        load().then(result=>{pack=result;});
      }
      if(!pack)continue;
      if(!rig){
        rig=rigs[i]=pack.make([0,2,1,0,3,2,0][i%7],e.posture);
        rig.obj.position.set(e.x,e.y,e.z);
        rig.obj.rotation.y=e.yaw;
        rig.obj.scale.setScalar(e.size??1);
        parent.add(rig.obj);
      }
      active.add(i);
      const elapsed=time-rig.last;
      if(rig.obj.visible&&elapsed>=0&&elapsed<(d2>73**2?.151:d2>36**2?.061:0))continue;
      rig.obj.visible=true;
      rig.last=time;
      rig.pose(time*(.865+.108*Math.sin(e.phase))+e.phase,0,Math.sqrt(d2));
    }
    return active;
  }
  return {update,entries,rigs,active};
}

export function innHorses(root,placements){
  return paddockHorses(root,innStalls(placements));
}

export function paddockHorses(root,entries){
  const herd=typeof window==='undefined'?null:stableHerd(root,entries);
  const shade=herd?createGroundShade(root,entries.length,'inn-hoof-contacts',{opacity:.66}):null;
  function update(eye,time){
    if(!herd)return;
    for(const i of herd.update(eye,time)){
      const e=entries[i];
      shade.animal('horse',e.x,e.y,e.z,e.yaw,e.size);
    }
    shade.commit();
  }
  return {update,entries,collectActors(query){stableContacts(entries,query,herd?.active);}};
}
