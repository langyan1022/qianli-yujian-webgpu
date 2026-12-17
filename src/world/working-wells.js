import * as THREE from 'three/webgpu';
import { replyCooldown } from '../reply-cooldown.js';
import { wellKit, SHAFT, WRAP, TURN, GRIP, BAIL } from './windlass.js';
import { pose, upgrade, dressForDistance } from './citizen-pose.js';
import { loadRealSongHumanPack } from '../instanced-morph-pipeline.js';
import { reachGrip } from './household-grip.js';
import { createGroundShade } from '../ground-shade.js';

const {smoothstep,clamp}=THREE.MathUtils;
const SWEEP=Math.PI*2;
export const STAND={x:1.65,z:.364};

export function drawWater(seconds,id){
  // One turn pays out one circumference. The line leaves the drum on
  // the near tangent and runs straight to the middle of the bail.
  const period=8.87+(id%7)*.637;
  const t=((seconds+id*1.379)%period+period)%period;
  const pull=smoothstep(t,.2,3.77)-smoothstep(t,5.31,8.52);
  const angle=SWEEP*(.476-pull);
  return {angle,lift:.021+SWEEP*WRAP*pull,pull};
}

function fixturePart(root,name,geo,material){
  // The 22 m spacing bounds the number of wells in an 81 m radius to
  // at most 8 by 8. Only those in view need moving parts.
  const mesh=new THREE.InstancedMesh(geo,material,64);
  mesh.name='well-'+name;
  mesh.receiveShadow=true;
  mesh.frustumCulled=false;
  mesh.count=0;
  root.add(mesh);
  return mesh;
}

// A site supplies its own world transform. The winder, wrist target, bucket
// and rope are solved together for both a city courtyard and an open village.
export function workingWells({
  parent,group,courts,material,humanPack,occupants,wellPosition,canHear,
  name,localShell=false,timber=material,
}){
  const root=new THREE.Group();
  root.name=name;
  parent.add(root);
  const pack=humanPack??{};
  if(!humanPack&&typeof document!=='undefined'){
    loadRealSongHumanPack({onBatch:batch=>Object.assign(pack,batch)});
  }
  const kit=wellKit();
  const shell=new THREE.InstancedMesh(kit.base,material,courts.sites.length);
  shell.name=localShell?'village-well-curbs':'bianliang-ward-inst-common-well';
  shell.receiveShadow=true;
  if(localShell){shell.count=0;shell.frustumCulled=false;}
  else shell.userData.wardRange=[96,126];
  group.add(shell);
  const M=new THREE.Matrix4();
  for(const [i,site] of courts.sites.entries()){
    const p=wellPosition(site);
    site.well=M.makeRotationY(site.yaw).setPosition(p.x,site.y,p.z).clone();
    if(!localShell)shell.setMatrixAt(i,site.well);
  }
  const reel=fixturePart(root,'reel',kit.reel,timber);
  const bucket=fixturePart(root,'pail',kit.bucket,timber);
  const line=fixturePart(root,'line',kit.line,timber);
  const moving=localShell?[reel,line,bucket,shell]:[reel,line,bucket];
  const shades=typeof document!=='undefined'?createGroundShade(root,72,'well-footprints'):null;
  const actors=[],around=[],active=new Map(),unused=[],here=new THREE.Vector3();
  const grip={tip:new THREE.Vector3(),axis:new THREE.Vector3(),slope:0};
  const stats={total:courts.sites.length,tending:0,visits:0,replies:0};
  let now=0;
  const tested=new Set();

  function take(site,entry,person,key){
    if(!person){
      const actor=new THREE.Group();
      actor.name='well-keeper';
      root.add(actor);
      person={actor,key,color:(site.id*7)%6};
      upgrade(person,entry);
      if(!person.rig){root.remove(actor);return;}
      person.skin=person.model.getObjectByProperty('isSkinnedMesh',true);
    }
    const {actor}=person;
    actor.visible=true;
    // Stand to one side of the crank. The forearm then follows its
    // circle, with the other hand free to wave back to the visitor.
    const side=person.side=site.id%3===2?1:-1;
    const advance=key==='song-peasant-woman'?.014:key==='song-woman-tan'?.009:0;
    actor.position.set(STAND.x-advance,0,side*STAND.z).applyMatrix4(site.well);
    actor.rotation.y=site.yaw+(side===1?Math.PI+.128:-.128);
    person.reply=null;
    person.fresh=true;
    person.site=site;
    person.start=-Infinity;
    const reply=replyCooldown(.942);
    person.option={kind:'well',label:'与'+occupants[site.id%occupants.length][1]+'搭话',respond(say,wave=false){
      if(!actor.visible||!root.visible||person.site!==site||!reply.accept(now,wave))return false;
      person.start=now;
      person.wave=wave;
      const [,name,first,second]=occupants[site.id%occupants.length];
      if(wave)stats.replies++;else stats.visits++;
      site.seen=(site.seen??0)+(wave?0:1);
      const line=site.seen%2?first:second;
      say(name+'　「'+(wave?'哎！您慢走。':line)+'」',wave?2.65:4.12);
      return true;
    }};
    active.set(site,person);
    return person;
  }

  function poseKeeper(person,trip,t,hero){
    const {site,actor,rig,start}=person;
    const a=t-start;
    person.reply=null;
    if(a>=0&&a<2.18&&hero){
      const focus=smoothstep(a,0,.28)-smoothstep(a,1.55,2.18);
      here.set(hero.x??hero[0],actor.position.y,hero.z??hero[2]);
      actor.worldToLocal(here);
      person.reply={focus,turn:clamp(Math.atan2(here.x,here.z),-1.084,1.084),
        hand:person.side===1?1:0,nod:.09+.139*Math.sin(a*6.24)*Math.exp(-a*.931),
        raise:person.wave?focus:0,sway:.083*Math.sin(a*10.52)};
    }
    const phase=trip.angle;
    const bend=.146-.039*Math.cos(phase);
    pose(person,t,0,0,bend,.489*person.side+.054*Math.sin(t),.218-.075*trip.pull,.47,.227,1.019,.164,0,1);
    const {arm,elbow,wrist}=rig.arms[person.side===1?0:1];
    grip.axis.set(site.c,0,-site.s);
    grip.slope=.91+.312*Math.cos(phase)+.35*person.side*Math.sin(phase);
    grip.tip.set(GRIP,SHAFT+TURN*Math.cos(phase),TURN*Math.sin(phase)).applyMatrix4(site.well);
    reachGrip(actor,arm,elbow,wrist,grip,0,person.side);
  }

  function workingHours(site,hour){
    return site&&hour>5.197+(site.id%6)*.234&&hour<18.19+(site.id%5)*.692;
  }

  function update(t,hour,cam,hero){
    now=t;
    actors.length=0;
    around.length=0;
    const height=cam?Math.max(0,cam.y-(localShell?0:5)):Infinity;
    if(cam&&(localShell||height<81))courts.nearby(cam.x,cam.z,81,around);
    let n=0,budget=2;
    tested.clear();
    for(const site of around){
      const d2=(cam.x-site.x)**2+(cam.z-site.z)**2+(localShell?(cam.y-site.y)**2:height*height);
      if(d2>81**2)continue;
      const key=occupants[site.id%occupants.length][0];
      const entry=pack[key];
      const present=d2<55**2&&workingHours(site,hour);
      let person=active.get(site);
      if(present&&!person&&entry?.sourceScene&&entry.idleClip&&entry.walkClip){
        const index=unused.findIndex(p=>p.key===key);
        if(index>=0)person=take(site,entry,unused.splice(index,1)[0],key);
        else if(budget>0){person=take(site,entry,null,key);budget--;}
      }
      const working=present&&person;
      const shouldPose=working&&(person.fresh||d2<26**2||t>=person.next||t<person.last);
      if(shouldPose){
        person.last=t;
        person.next=t+.073;
        person.fresh=false;
      }
      const trip=working?drawWater(person.last,site.id):{angle:SWEEP*.476,lift:.021};
      const {well}=site;
      if(localShell)shell.setMatrixAt(n,well);
      reel.setMatrixAt(n,M.makeRotationX(trip.angle).setPosition(0,SHAFT,0).premultiply(well));
      bucket.setMatrixAt(n,M.makeTranslation(0,trip.lift,WRAP).premultiply(well));
      line.setMatrixAt(n,M.makeScale(1,SHAFT-trip.lift-BAIL,1).setPosition(0,trip.lift+BAIL,WRAP).premultiply(well));
      n++;
      if(!working)continue;
      tested.add(site);
      const {actor,skin}=person;
      actors.push(actor);
      if(skin)skin.castShadow=d2<35**2;
      dressForDistance(person,d2);
      if(shouldPose)poseKeeper(person,trip,t,hero);
      const p=actor.position;
      shades?.add(p.x,p.y,p.z,.96,.752);
    }
    for(const [site,p] of active)if(!tested.has(site)){
      p.actor.visible=false;
      active.delete(site);
      unused.push(p);
    }
    for(const mesh of moving){
      mesh.visible=n>0;
      mesh.count=n;
      if(n)mesh.instanceMatrix.needsUpdate=true;
    }
    stats.tending=actors.length;
    shades?.commit();
  }

  function nearby(player,wave=false){
    if(!root.visible||!player?.position||player.isJumping)return;
    const [x,y,z]=player.position;
    let best=wave?4.96:2.726,option;
    for(const [site,person] of active){
      if(Math.abs(y-site.y)>.68)continue;
      const dx=person.actor.position.x-x,dz=person.actor.position.z-z;
      const d=Math.hypot(dx,dz);
      if(d>best)continue;
      const facing=(dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw))/Math.max(.001,d);
      if(facing<(wave?.498:-.231))continue;
      if(!canHear(site,x,z))continue;
      option=person.option;
      best=d;
    }
    return option;
  }
  return {root,shell,update,actors,active,stats,workingHours,nearby,answerWave:(p,say)=>nearby(p,true)?.respond(say,true)};
}
