import * as THREE from 'three/webgpu';
import {loadRiverHorses} from './stable-horses.js';
import {tackKit} from './riding-tack.js';
import {createRider,coachPassengers} from './saddle-rider.js';
import {wheelTracks} from './coach-dimensions.js';
import {drivingLines} from './driving-lines.js';
import {roadPlant,strides} from './horse-travel.js';
import {createGroundShade} from '../ground-shade.js';

const LIMIT=8;
const {clamp}=THREE.MathUtils;
const label=vehicle=>((vehicle.id%4)+ (vehicle.kind==='carriage'?4:0));

export function roadMount(parent,horses,pack,outfit,key,baseGround) {
  const cart=key>=4,kind=key%4;
  const horse=horses.road(kind);
  const {back,bridleFrame}=outfit(horse.obj,kind,cart);
  const root=new THREE.Group(),coach=cart?new THREE.Group():null;
  root.name=cart?'draft-horse-and-driver':'riding-horse-and-rider';
  root.add(horse.obj);
  if(coach)root.add(coach);
  const rider=createRider(coach??back,pack,cart,[1,2,3,0,5,2,0,4][key],kind===2);
  const reins=drivingLines(horse.obj,rider,back,bridleFrame,coach);
  const gait=strides(),plant=roadPlant(horse.obj);
  const passengers=coach?coachPassengers(coach,pack):null;
  const mount={root,horse,rider,reins,coach,passengers,plant,gait,key,vehicle:null,phase:0,update};
  root.visible=false;
  parent.add(root);
  let previousX,previousZ,steer=0;

  function update(vehicle,dt,time,d2,shade){
    const reset=mount.vehicle!==vehicle;
    const ground=vehicle.heightFn??baseGround;
    const {curX:x,curZ:z,ux,uz,yaw}=vehicle;
    mount.vehicle=vehicle;
    root.visible=true;
    root.position.set(x,0,z);
    root.rotation.y=yaw;
    // Keep the horse's body clear of the driver's feet and the traces
    // close to the fronts of the two shafts. Instanced carriages carry
    // their own scale in addition to the vehicle's random scale.
    const scale=vehicle.scale*(vehicle._bodyScale??1);
    const offset=coach?scale*2.21:0;
    if(coach) {
      const y=ground(x,z),rise=ground(x+ux*2.4,z+uz*2.4)-y;
      coach.position.y=vehicle.carriageY??y;
      coach.rotation.x=vehicle.carriagePitch??(Math.abs(rise)<.015?0:-Math.atan2(rise,2.4));
      passengers.update(vehicle,time,d2,scale);
      if(shade){
        const width=(wheelTracks[vehicle._carriageStyle]??.95)*scale;
        const f=(vehicle._axleZ??0)*scale;
        for(let i=-1;i<=1;i++){
          const tx=x+uz*i*width+ux*f,tz=z-ux*i*width+uz*f;
          shade.add(tx,ground(tx,tz),tz,i?.731:3.15,i?.731:3.15);
        }
      }
    }
    const size=clamp(.829*vehicle.scale,1.01,1.12);
    const hx=x+ux*offset,hz=z+uz*offset;
    // The hitch traces a wider arc than the axle. Face into its tangent
    // instead of pushing all four hooves sideways around every bend.
    if(reset)steer=0;
    else if(coach){
      const dx=hx-previousX,dz=hz-previousZ;
      const forward=dx*ux+dz*uz,side=dx*uz-dz*ux;
      if(forward>.0001){
        const heading=clamp(Math.atan2(side,forward),-.31,.31);
        steer=THREE.MathUtils.lerp(steer,heading,1-Math.exp(-dt*14));
      }
    }
    previousX=hx;previousZ=hz;
    const sx=Math.sin(yaw+steer),sz=Math.cos(yaw+steer);
    const front=ground(hx+sx*.47,hz+sz*.47);
    const hind=ground(hx-sx*.57,hz-sz*.57);
    const pitch=-Math.atan2(clamp(front-hind,-.42,.42),1.04);
    const y=THREE.MathUtils.lerp(hind,front,.57/1.04);
    horse.obj.position.set(0,y,offset);
    horse.obj.scale.setScalar(size);
    horse.obj.rotation.set(pitch,steer,0,'YXZ');
    const phase=gait.advance(hx,hz,size,dt,vehicle.moving?vehicle.cruiseSpeed:0,vehicle.phase,reset,vehicle.reverse);
    mount.phase=phase;
    plant.restore();
    horse.pose(time+vehicle.phase,phase,gait.weights,d2);
    plant.plant(phase,gait.weights,size,ground,shade,reset);
    rider.update(time,phase,gait.weights,d2,vehicle,coach?coach.rotation.x:pitch);
    reins.update(vehicle,phase,gait.weights[0]);
    shade?.add(hx,y,hz,1.92,1.92);
  }
  return mount;
}

// Keep ownership while crossing the transition band. The far instanced
// stream omits a pair only after both meshes and both rigs are resident.
export function horseTraffic(parent,ground,riderList,carriageList,load=loadRiverHorses){
  const group=new THREE.Group();
  group.name='near-road-horses';
  parent.add(group);
  const contacts=createGroundShade(group,LIMIT*8,'road-hoof-contacts',{opacity:.68});
  const pool=[],choices=[],riders=new Set(),pulled=new Set();
  let data,outfit,loading;
  function consider(list,cam,current){
    for(const vehicle of list){
      if(vehicle.offRoad)continue;
      const d2=(vehicle.curX-cam.x)**2+(vehicle.curZ-cam.z)**2;
      const held=current.has(vehicle);
      if(d2<(held?54:46)**2)choices.push({vehicle,d2,score:d2*(held?.78:1)});
    }
  }
  function update(cam,dt,time,pack,coaches){
    choices.length=0;
    if(cam){
      consider(riderList,cam,riders);
      if(coaches)consider(carriageList,cam,pulled);
    }
    riders.clear();pulled.clear();
    if(!data&&choices.length&&!loading)loading=load().then(source=>{data=source;});
    if(!data||!pack?.['song-commoner']?.sourceScene||!pack?.['song-laborer']?.sourceScene)return;
    choices.sort((a,b)=>a.score-b.score);
    for(let i=0;i<Math.min(LIMIT,choices.length);i++){
      const {vehicle}=choices[i];
      (vehicle.kind==='carriage'?pulled:riders).add(vehicle);
    }
    for(const mount of pool) {
      if(!pulled.has(mount.vehicle)&&!riders.has(mount.vehicle)){
        mount.vehicle=null;
        mount.root.visible=false;
      }
    }
    for(let i=0;i<Math.min(LIMIT,choices.length);i++){
      const {vehicle,d2}=choices[i],key=label(vehicle);
      let mount=pool.find(r=>r.vehicle===vehicle)??pool.find(r=>!r.vehicle&&r.key===key);
      if(!mount){
        mount=roadMount(group,data,pack,outfit??=tackKit(),key,ground);
        pool.push(mount);
      }
      mount.update(vehicle,dt,time,d2,contacts);
    }
    contacts.commit();
  }
  return {update,group,riders,pulled,pool,riderList,carriageList};
}
