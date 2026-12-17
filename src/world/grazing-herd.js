import * as THREE from 'three/webgpu';
import {precompileObjectAsync} from '../tsl/webgpu-core.js';
import {roadPlant} from './horse-travel.js';
import {sampleAnimalPath} from './home-animals.js';

const {clamp,smoothstep,euclideanModulo:mod}=THREE.MathUtils;

// The clip's stance phases and the metatarsal pivot are specific to
// the skeleton. World travel and the contact solve are shared.
export function grazerRig({instance,clips},{
  name,stance,lead,stride,claw,fore,aft,width,reach,decorate,
  offset=[0,lead,.5,.5+lead],gap=9,coat
}){
  const steps=[
    {stance:1,offset:offset.map(()=>0)},
    {stance,offset},
  ];
  return function create() {
    const {obj,detail,mixer}=instance(0);
    obj.name=name;
    const finish=decorate?.(obj);
    const legs=roadPlant(obj,steps,claw);
    const idle=mixer.clipAction(clips.Rest).play();
    const walk=mixer.clipAction(clips.Walk).play();
    const graze=mixer.clipAction(clips.Graze).play();
    const weights=[1,0];
    const actor={obj,pose,legs,ref:null,distance:0};
    function pose(a,p,t,d2,heightAt,shade,reset=false) {
      legs.restore();
      const still=a.mode!=='orbit',s=a.scale;
      const water=a.bed,ground=water===undefined?heightAt:()=>water;
      const {x,z,yaw}=p,fx=Math.sin(yaw),fz=Math.cos(yaw);
      const front=ground(x+fore*s*fx,z+fore*s*fz);
      const back=ground(x-aft*s*fx,z-aft*s*fz);
      const left=ground(x+width*s*fz,z-width*s*fx);
      const right=ground(x-width*s*fz,z+width*s*fx);
      const pitch=Math.atan(clamp((back-front)/((fore+aft)*s),-.37,.37));
      const bank=Math.atan(clamp((left-right)/(2*width*s),-.265,.265));
      const y=(back+front+left+right)*.25;
      obj.position.set(x,y,z);
      obj.rotation.set(pitch,yaw,bank,'YXZ');
      obj.scale.setScalar(s);
      detail(d2,coat?.(a));
      const advance=still?0:p.distance;
      const phase=mod(advance/(s*stride),1);
      const motion=still?0:smoothstep(p.motion,0,1);
      const feed=still?mod(t+a.phase*5,clips.Graze.duration+gap)/clips.Graze.duration:p.feed;
      // Let the animal lift its face before a steeper patch of ground.
      const room=y-Math.tan(pitch)*reach*s-ground(x+fx*reach*s,z+fz*reach*s);
      const eating=(1-motion)*smoothstep(room,-.072,-.014)*smoothstep(feed,0,.115)*(1-smoothstep(feed,.88,1));
      weights[0]=1-motion;
      weights[1]=motion;
      idle.setEffectiveWeight(1-motion-eating);
      idle.time=mod(t+a.phase,clips.Rest.duration);
      walk.setEffectiveWeight(motion);
      walk.time=phase*clips.Walk.duration;
      graze.setEffectiveWeight(eating);
      graze.time=mod(feed,1)*clips.Graze.duration;
      mixer.update(0);
      finish?.(a,t);
      const jump=reset||a!==actor.ref||Math.abs(advance-actor.distance)>.237;
      legs.plant(phase,weights,s,ground,water===undefined?shade:null,jump);
      actor.ref=a;actor.distance=advance;
    }
    return actor;
  };
}

// Keep a stable assignment to each visible animal. A spare slot only owns
// bones, while the two geometry levels and shadow proxy remain shared.
export function grazingHerd(parent,list,heightAt,load,{
  name,slots=6,reach=63,preload=79,farRange=0
}){
  const limit=Math.max(preload,farRange);
  const root=new THREE.Group();
  root.name=name;
  parent.add(root);
  const pool=[],active=new Set(),choices=[];
  let create,far,started=false;
  function update(eye,time,shade,view) {
    active.clear();choices.length=0;
    far?.begin();
    if(eye)for(let i=0;i<list.length;i++) {
      const a=list[i];
      const dx=(a.cx??a.x)-eye.x,dz=(a.cz??a.z)-eye.z;
      if(dx*dx+dz*dz>(limit+(a.rx??0))**2)continue;
      const p=a.mode==='orbit'?sampleAnimalPath(a,time):a;
      const y=a.bed??heightAt(p.x,p.z);
      const d2=(eye.x-p.x)**2+(eye.z-p.z)**2+((eye.y??y)-y)**2;
      if(d2>limit**2)continue;
      if(!started){
        started=true;
        load().then(fn=>{
          const distant=fn?.distant?.(root,list.length);
          // Keep the old silhouettes until the animated batch is ready.
          // Prime the first real skeleton before a close-up, including
          // its skin indices and material. Reuse it as the first pool slot.
          const show=()=>{far=distant;create=fn;};
          if(fn&&typeof window!=='undefined'){
            const actor=fn();
            actor.obj.visible=false;
            Promise.all([distant?.ready,precompileObjectAsync(actor.obj)]).then(()=>{
              pool.push(actor);
              root.add(actor.obj);
              show();
            },show);
          }else if(distant?.ready)distant.ready.then(show,show);
          else show();
        });
      }
      if(!create||d2>Math.max(reach,farRange)**2||view&&!view.sees(p.x,y+.77,p.z,2.18,1.63))continue;
      choices.push({a,p,i,y,d2});
    }
    choices.sort((a,b)=>a.d2-b.d2);
    const count=Math.min(slots,choices.length);
    let keep=0;
    while(keep<count&&choices[keep].d2<=reach*reach)keep++;
    if(far){
      for(let k=keep;k<choices.length;k++){
        const {a,p,i,y,d2}=choices[k];
        if(d2>farRange*farRange)break;
        far.set(a,p,y,time);
        active.add(i);
      }
      far.commit();
    }
    choices.length=keep;
    for(const {i} of choices)active.add(i);
    for(const spare of pool)if(!choices.some(c=>c.i===spare.index)){
      spare.obj.visible=false;spare.ref=null;
    }
    for(const {a,p,i,d2} of choices) {
      let actor=pool.find(h=>h.ref===a)??pool.find(h=>!h.ref);
      if(!actor) {
        actor=create();
        pool.push(actor);root.add(actor.obj);
      }
      actor.index=i;
      actor.obj.visible=true;
      actor.pose(a,p,time,d2,heightAt,shade);
    }
    root.visible=active.size>0;
    return active;
  }
  return {root,pool,update,active};
}
