import * as T from 'three/webgpu';
import { fitCourtRobe,royalPortrait } from './court-tailoring.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { loadRealSongHumanPack,createSongHumanPBRMaterial } from '../instanced-morph-pipeline.js';

// Grip targets are in the same metres as the poles, relative to a bearer's
// feet. Model +X is the left arm. A hand reaches beyond its wrist joint.
const V=T.Vector3,Q=T.Quaternion;
const origin=new V(),dir=new V(),along=new V(),bend=new V(),local=new V();
const basis=new Q(),inverse=new Q();

function limb(root,base,mid,end){
  const rest=base.quaternion.clone(),hinge=mid.quaternion.clone();
  const upper=mid.position.clone().applyQuaternion(rest).normalize();
  const lower=end.position.clone().applyQuaternion(hinge).normalize();
  const a=mid.position.length(),b=end.position.length()+.074;
  // Use the bone hierarchy in actor space. Avoid updating the whole parade
  // or accumulating a new offset on top of the previous frame's solution.
  return function reach(goal,elbow){
    origin.copy(base.position);
    basis.identity();
    for(let joint=base.parent;joint&&joint!==root;joint=joint.parent){
      origin.applyQuaternion(joint.quaternion).add(joint.position);
      basis.premultiply(joint.quaternion);
    }
    dir.copy(goal).sub(origin);
    const d=T.MathUtils.clamp(dir.length(),Math.abs(a-b)+.001,a+b-.001);
    dir.normalize();
    const u=(a*a-b*b+d*d)/(2*d),v=Math.sqrt(Math.max(0,a*a-u*u));
    bend.copy(elbow).addScaledVector(dir,-elbow.dot(dir)).normalize();
    along.copy(dir).multiplyScalar(u).addScaledVector(bend,v);
    inverse.copy(basis).invert();
    local.copy(along).normalize().applyQuaternion(inverse);
    base.quaternion.setFromUnitVectors(upper,local).multiply(rest);
    inverse.copy(basis).multiply(base.quaternion).invert();
    local.copy(dir).multiplyScalar(d).sub(along).normalize().applyQuaternion(inverse);
    mid.quaternion.setFromUnitVectors(lower,local).multiply(hinge);
  };
}

// Register a small cast only for the moving procession. Geometry, walk clips
// and PBR maps are the ones already streamed for the surrounding population.
export function courtCast(pack={}){
  const costumes=new Map(),robes=new Map(),cast=[];
  if(typeof window!=='undefined'){
    const merge=batch=>Object.assign(pack,batch);
    loadRealSongHumanPack({onBatch:merge}).then(merge);
  }
  function add(parent,model,id,colour,role,side=1,hat=null){
    cast.push({parent,model,id,colour,role,side,hat});
  }
  function fit(person,entry){
    const {parent,model,id,colour,role,side,hat}=person;
    const bones={},actor=clone(entry.sourceScene);
    const seated=role==='royal',carrying=role==='carry';
    const key=id+'-'+colour;
    if(!costumes.has(key)){
      costumes.set(key,createSongHumanPBRMaterial(entry.srcMaterial,{
        clothTintColor:colour,tintStrength:.837,archetypeKey:id,
      }));
    }
    actor.name='court-'+role+'-'+id;
    actor.traverse(o=>{
      if(o.isBone)bones[o.name.replace(/[._]/g,'')]=o;
      if(!o.isMesh)return;
      o.material=costumes.get(key);
      o.castShadow=false;
      o.receiveShadow=true;
      if(o.isSkinnedMesh){
        if(hat){
          o.geometry=royalPortrait(o);
        }else if(seated||id==='song-guard'){
          const robe=id+':'+seated;
          if(!robes.has(robe))robes.set(robe,fitCourtRobe(o,seated));
          o.geometry=robes.get(robe);
        }
        o.layers.enable(30);
        // Each clone follows its own root, even after leaving the frame.
        // Keep the largest steps and arm reaches inside a fixed local
        // envelope. Never measure skinned vertices on the render thread.
        if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
        o.boundingSphere=o.geometry.boundingSphere.clone();
        o.boundingSphere.radius+=.53;
        o.frustumCulled=true;
      }
    });
    const scale=carrying?.97:seated?1.067:id==='song-guard'?.974:1;
    actor.scale.setScalar(scale);
    actor.position.copy(model.position);
    if(seated)actor.position.set(0,1.304,-.393);
    if(hat&&bones.head){
      // The rest head axes in the shipped skin coincide with the actor axes.
      // Keep the cap on that bone through glances, turns and bridge pitches.
      hat.position.set(0,0,0);
      hat.scale.setScalar(1/scale);
      bones.head.add(hat);
    }
    const mixer=new T.AnimationMixer(actor);
    const clip=!seated&&entry.walkClip||entry.idleClip;
    const action=clip?mixer.clipAction(clip).play():null;
    const arms=[];
    function grip(s,x,y,z,drum=false){
      const tag=s>0?'L':'R';
      const upper=bones['upperarm'+tag],fore=bones['forearm'+tag],hand=bones['hand'+tag];
      if(!upper||!fore||!hand)return;
      const solve=limb(actor,upper,fore,hand);
      const target=new V(x,y,z).divideScalar(scale);
      const elbow=new V(s*.547,-1,-.125);
      const baseY=target.y;
      arms.push(t=>{
        if(drum)target.y=baseY+.09*s*Math.sin(t*9.42);
        solve(target,elbow);
      });
    }
    switch(role){
      case 'carry':grip(-side,-side*.249,1.513,.357);break;
      case 'standard':grip(1,.26,1.273,.317);break;
      case 'lance':grip(side,.26*side,1.203,.317);break;
      case 'fan':grip(1,0,1.278,.311);grip(-1,0,1.018,.311);break;
      case 'parasol':grip(side,0,1.319,.313);grip(-side,0,1.047,.313);break;
      case 'horn':grip(1,.025,1.433,.517);grip(-1,0,1.483,.294);break;
      case 'drum':grip(1,.236,1.336,.352,true);grip(-1,-.236,1.336,.352,true);break;
      case 'lamp':grip(side,.36*side,1.372,.36);break;
      case 'royal':
        if(!hat){grip(1,.054,1.174,.49);grip(-1,.069,1.064,.442);}
        break;
    }
    model.visible=false;
    parent.add(actor);
    person.pose=(time,stride)=>{
      if(action){
        // Read distance along the route so a stop in front of the gate
        // holds the last step without the feet marching in place.
        const phase=seated?time:stride*clip.duration;
        mixer.setTime(phase);
      }
      for(const solve of arms)solve(time);
    };
  }

  let distance=0,previous,last=-Infinity;
  function update(t,z,range){
    if(previous!==undefined&&Math.abs(previous-z)<1.6)distance+=Math.abs(previous-z);
    previous=z;
    if(range>204||range>83&&t>=last&&t-last<.098)return;
    last=t;
    let budget=3;
    for(const person of cast){
      const entry=pack[person.id];
      if(!person.pose&&entry?.sourceScene&&budget>0){
        fit(person,entry);
        budget--;
      }
      if(person.pose)person.pose(t,distance/1.628+(person.side<0?.5:0));
    }
  }
  // Fit only skins already streamed during scene preparation. A missing
  // model keeps its stand-in and joins the usual per-frame queue later.
  async function prepare(paint,aborted){
    let since=performance.now();
    for(const person of cast){
      if(aborted())return;
      const entry=pack[person.id];
      if(person.pose||!entry?.sourceScene)continue;
      fit(person,entry);
      person.pose(0,person.side<0?.5:0);
      if(performance.now()-since>7){
        await paint();
        since=performance.now();
      }
    }
  }
  return {add,update,prepare};
}
