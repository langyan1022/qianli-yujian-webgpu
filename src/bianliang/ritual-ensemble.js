import * as T from 'three/webgpu';
import {loadRealSongHumanPack} from '../instanced-morph-pipeline.js';
import {createGroundShade} from '../ground-shade.js';
import {pose,upgrade,dressForDistance} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {racks,orchestra,STRIKE,stroke,sounded} from './ritual-score.js';
import {mallet} from './court-bells.js';

function musician(r,entry,root,geometry,material){
  const actor=new T.Group();
  actor.name='ritual-player-'+r.kind;
  actor.position.set(r.x,orchestra.y,r.z);
  actor.rotation.y=r.yaw;
  const person={actor,key:r.role,color:r.color,i:r.i,last:-Infinity,rack:r};
  upgrade(person,entry);
  if(!person.rig)return;
  person.skin=person.model.getObjectByProperty('isSkinnedMesh',true);
  person.batons=[0,1].map(k=>{
    const baton=new T.Mesh(geometry,material);
    baton.name='chime-mallet-'+k;
    baton.receiveShadow=true;
    actor.add(baton);
    return baton;
  });
  root.add(actor);
  return person;
}

export function playChimes(p,t,d2){
  const a=stroke(p.rack,t,0),b=stroke(p.rack,t,1);
  const bow=a.tap+b.tap;
  const glance=(a.aim-b.aim)*.206+.107*Math.sin(t*.86+p.i*1.72);
  pose(p,t,0,0,.046+.036*bow,glance,.184+.051*bow,0);
  for(const {hand,x,y,z,dx,dy,dz} of [a,b]){
    const prop=p.batons[hand];
    prop.castShadow=d2<22**2;
    hold(p,hand,x,y,z,dx,dy,dz,prop,p.rack.strike?-.531:-.371,p.rack.strike?.379:-.82);
  }
}

export function ritualEnsemble(group,humanPack){
  const root=new T.Group(),actors=[],cast=[];
  root.name='ritual-ensemble';
  root.visible=false;
  group.add(root);
  const pack=humanPack??{};
  if(!humanPack&&typeof document!=='undefined')loadRealSongHumanPack({onBatch:batch=>Object.assign(pack,batch)});
  const geometry=mallet(),mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.59});
  const shade=typeof document!=='undefined'?createGroundShade(root,racks.length*4,'ritual-contact'):null;
  const sole=new T.Vector3();
  let hear;
  const stats={actors:0,beats:0};
  function update(t,hour,cam){
    actors.length=0;
    const visible=hour>=7&&hour<20.5&&cam&&(cam.x-orchestra.x)**2+
      (cam.z-orchestra.z)**2+(cam.y-orchestra.y)**2<112**2;
    if(!visible){
      if(root.visible)for(const p of cast)if(p)p.last=-Infinity;
      stats.actors=0;
      root.visible=false;
      return;
    }
    root.visible=true;
    for(const rack of racks){
      let p=cast[rack.i];
      if(!p){
        const entry=pack[rack.role];
        if(!entry?.sourceScene||!entry.idleClip||!entry.walkClip)continue;
        p=cast[rack.i]=musician(rack,entry,root,geometry,mat);
        if(!p)continue;
      }
      const {actor}=p;
      actors.push(actor);
      const {x,y,z}=actor.position;
      const d2=(x-cam.x)**2+(y-cam.y)**2+(z-cam.z)**2;
      if(p.skin)p.skin.castShadow=d2<31**2;
      dressForDistance(p,d2);
      if(d2<36**2||t<p.last||t>=p.next||!Number.isFinite(p.last)){
        playChimes(p,t,d2);
        p.next=t+.082;
      }
      if(shade){
        shade.person(x,y,z,1.02);
        for(const foot of [p.rig.nodes.footL,p.rig.nodes.footR]){
          foot.getWorldPosition(sole);
          shade.add(sole.x+.067*Math.sin(rack.yaw),y,sole.z+.067*Math.cos(rack.yaw),.321,.383);
        }
      }
      sounded(rack,p.last,t,({note,level})=>{
        stats.beats++;
        hear?.(note.x,y+STRIKE,note.z,rack.kind,note.frequency,level);
      });
      p.last=t;
    }
    stats.actors=actors.length;
    shade?.commit();
  }
  return {root,actors,cast,stats,update,setSound:cb=>{hear=cb;}};
}
