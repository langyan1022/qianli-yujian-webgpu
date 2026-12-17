import * as T from 'three/webgpu';
import {loadRiverHorses} from './stable-horses.js';
import {stableContacts} from './stable-herd.js';
import {roadMount} from './road-horses.js';
import {tackKit} from './riding-tack.js';
import {part} from './painted-part.js';
import {createGroundShade} from '../ground-shade.js';
import {postalRoute,dispatchRider,ride} from './postal-route.js';

let bags;
function courierBags(){
  if(!bags){
    const geometry=part((box,place)=>{
      const clasp=new T.CylinderGeometry(.023,.023,.018,12);
      const leather=0x543022,flap=0x8e3822,band=0x3e2117,ring=0xc19652;
      for(const s of [-1,1]){
        box(.133,.224,.331,leather,s*.361,1.193,-.429);
        box(.132,.041,.321,band,s*.359,1.316,-.429);
        box(.027,.113,.349,flap,s*.426,1.256,-.429);
        box(.025,.016,.347,ring,s*.431,1.201,-.429);
        for(const d of [-1,1]){
          const z=-.429+d*.111;
          box(.169,.027,.029,band,s*.355,1.338,z);
          box(.019,.234,.029,band,s*.442,1.211,z);
          box(.031,.034,.036,ring,s*.439,1.106,z);
          box(.149,.024,.027,leather,s*.268,1.388,z,0,0,-s*.676);
        }
        place(clasp,ring,s*.451,1.207,-.429,0,0,Math.PI*.5);
      }
    });
    bags={geometry,material:new T.MeshStandardMaterial({vertexColors:true,roughness:.719})};
  }
  const pair=new T.Mesh(bags.geometry,bags.material);
  pair.name='relay-letter-cases';
  pair.castShadow=pair.receiveShadow=true;
  return pair;
}

export function postalTraffic(parent,dispatches,ground,pack,people,load=loadRiverHorses){
  const root=new T.Group();
  root.name='mounted-couriers';
  parent.add(root);
  const riders=[],active=[];
  for(const d of dispatches){
    const route=postalRoute(d,ground);
    if(route)riders.push(dispatchRider(route,ground));
  }
  const shadow=typeof document!=='undefined'?createGroundShade(root,riders.length*8,'courier-tracks'):null;
  let horses,loading,tack,now=0;
  function update(dt,hour,viewer,walker){
    now+=dt;
    active.length=0;
    for(const [i,v] of riders.entries()){
      const open=hour>4.95+i*.123&&hour<21.32-i*.389;
      const d2=viewer?(viewer.x-v.curX)**2+(viewer.z-v.curZ)**2+((viewer.y??v.y)-v.y)**2:Infinity;
      const show=d2<(v.mount?.root.visible?129:119)**2;
      if(open)ride(v,dt,walker,show?people:null);
      if(!open||!show){
        if(v.mount){
          v.mount.root.visible=false;
          v.mount.vehicle=null;
        }
        continue;
      }
      if(!loading&&typeof window!=='undefined')loading=load().then(data=>{horses=data;});
      if(!horses||!pack['song-commoner']?.sourceScene||!pack['song-laborer']?.sourceScene)continue;
      if(!v.mount){
        v.mount=roadMount(root,horses,pack,tack??=tackKit(),(i+1)%4,ground);
        v.mount.rider.person.actor.parent.add(courierBags());
      }
      v.mount.update(v,dt,now,d2,shadow);
      active.push({x:v.curX,y:v.y,z:v.curZ,yaw:v.yaw,size:.829*v.scale});
    }
    shadow?.commit();
  }
  function collectActors(query){
    stableContacts(active,query);
    for(const p of active)query.add(p.x,p.y,p.z,.356,2.623*p.size);
  }
  return {root,active,riders,update,collectActors};
}
