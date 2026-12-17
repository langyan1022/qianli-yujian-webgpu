import * as T from 'three/webgpu';
import {herdLevels,herdSkin} from '../world/herd-skin.js';
import {macaqueCoats} from './macaque-coat.js';
import {peachGeometry,peachSkin} from './orchard.js';
import {locateSound} from '../spatial-instrument.js';
import {TAU} from './survey.js';

const {sin,cos,atan2,exp}=Math;
const {clamp,smoothstep:ease}=T.MathUtils;
const up=new T.Vector3(0,1,0);
const spin=new T.Quaternion(),orientation=new T.Quaternion(),eye=new T.Vector3();
const delta=(a,b)=>atan2(sin(b-a),cos(b-a));

function contactPatch(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const g=canvas.getContext('2d'),shade=g.createRadialGradient(32,32,2,32,32,32);
  shade.addColorStop(0,'#1d120ac9');shade.addColorStop(.52,'#22180f54');shade.addColorStop(1,'#1d120a00');
  g.fillStyle=shade;g.fillRect(0,0,64,64);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
}

// Use the same skeleton for every tier. The sunny side of the valley can
// show several relatives but only the closest animals draw individual hairs.
export async function macaqueRig(glb){
  const skin=glb.scene.getObjectByProperty('isSkinnedMesh',true);
  const finish=macaqueCoats(skin.geometry);
  const [mid,shadow]=await herdLevels(glb);
  const {instance,clips}=herdSkin(glb,[skin.geometry],mid,shadow,.764);
  const fruitGeo=peachGeometry(),fruitMat=peachSkin();
  const pad=new T.PlaneGeometry(.859,.786).rotateX(-Math.PI*.5);
  const silk=typeof document==='undefined'?new T.MeshBasicMaterial():contactPatch();
  const padA=new T.Vector3(),padB=new T.Vector3(),centre=new T.Vector3(),target=new T.Vector3();
  function create(style,scale,phase){
    const {obj,detail,mixer}=instance(0);
    const mesh=obj.getObjectByName('PeachMacaque');
    const coat=finish.attach(mesh,style);
    const head=obj.getObjectByName('Head');
    const left=obj.getObjectByName('ArmLPad'),right=obj.getObjectByName('ArmRPad');
    const prop=new T.Mesh(fruitGeo,fruitMat);
    prop.name='peach-in-hands';prop.visible=false;
    const contact=new T.Mesh(pad,silk);
    contact.name='macaque-ground-contact';
    contact.position.y=.012;
    obj.add(prop,contact);
    obj.scale.setScalar(scale);
    obj.name='huaguo-peach-macaque';
    let move,prior,fade=1,look=0,started=false;
    // Re-evaluate the source pose before the gaze offset. Mixer skips a
    // redundant write when advancing at a very low frame rate.
    const saved=new T.Quaternion();
    function pose(name,t,dt,d2,watch,air=0,force=false){
      if(started)head.quaternion.copy(saved);
      if(move?.getClip()!==clips[name]){
        if(prior)prior.stop();
        prior=move;
        fade=move&&!force?0:1;
        move=mixer.clipAction(clips[name]).reset().play();
      }
      fade=force?1:Math.min(1,fade+dt*4.3);
      const w=ease(fade,0,1);
      if(prior&&fade>=1){prior.stop();prior=null;}
      if(prior){
        prior.time=(prior.time+dt)%prior.getClip().duration;
        prior.setEffectiveWeight(1-w);
      }
      move.setEffectiveWeight(w);
      move.time=t%clips[name].duration;
      mixer.update(0);
      saved.copy(head.quaternion);
      started=true;
      const a=Math.min(.938,Math.max(-.938,watch));
      look=T.MathUtils.damp(look,a,6.7,dt);
      if(Math.abs(look)>.004){
        head.parent.getWorldQuaternion(orientation);
        spin.setFromAxisAngle(up,look);
        spin.multiply(orientation);
        orientation.invert();
        head.quaternion.premultiply(orientation.multiply(spin)).normalize();
      }
      detail(d2);
      coat.visible=d2<12.4**2;
      contact.visible=d2<41**2&&air<.121;
      contact.position.z=name==='Bound'||name==='Watch'?.081:.043;
      contact.scale.set(.978,.9,name==='Bound'||name==='Watch'?1.283:.94);
      mesh.castShadow=d2<29*29;
      obj.updateMatrixWorld(true);
    }
    function fruit(factor,one=false,point=null){
      prop.visible=factor>.001;
      if(!prop.visible)return;
      if(point)centre.copy(point);
      else{
        // Average the two actual palm pivots, even during a cross-fade.
        left.getWorldPosition(padA);
        right.getWorldPosition(padB);
        if(one)centre.copy(padA);
        else centre.lerpVectors(padA,padB,.5);
        obj.worldToLocal(centre);
        if(one){centre.y+=.049;centre.z+=.021;}
        else{centre.y+=move.getClip()===clips.Eat?.009:.032;centre.z+=.047;}
      }
      prop.position.copy(centre);
      prop.rotation.set(-.359+sin(phase)*.287,.417+phase,-.228);
      prop.scale.setScalar((one?.066:.071)*factor);
      prop.updateMatrixWorld(true);
      return prop;
    }
    function handSpot(){
      left.getWorldPosition(eye);
      target.copy(eye);
      obj.worldToLocal(target);
      target.y+=.049;target.z+=.021;
      return target.clone();
    }
    function lookAt(p){
      const v=obj.position;
      const theta=atan2(p.position[0]-v.x,p.position[2]-v.z);
      return delta(obj.rotation.y,theta);
    }
    return {obj,mesh,prop,contact,coat,head,left,right,pose,fruit,handSpot,lookAt,
      get motion(){return move?.getClip().name;}};
  }
  function dispose(){
    finish.map.dispose();
    skin.material.map?.dispose();
    for(const m of [...finish.surfaces,...finish.hair])m.dispose();
  }
  return {create,clips,dispose,fruitGeo,fruitMat,fleece:finish.fleece};
}

// A short, breathy exchange of two pitch sweeps. Distance and pan are
// evaluated at each caller, including the far response to the summit stone.
export function mountainCall(audio,player,pos,pitch=1,far=false){
  const ctx=audio?.context;
  if(!ctx||audio.muted||ctx.state!=='running')return;
  const tap=locateSound(ctx,audio.master,pos.x,pos.y+.48,pos.z,player,player.yaw,far?.526:.145,far?67:19);
  if(!tap)return;
  let outputs=0;
  const pulses=far?[[0,1,.73],[.723,.88,.653]]:[[0,1,.237],[.206,1.246,.171],[.341,.864,.147]];
  for(const [offset,k,duration] of pulses){
    const now=tap.t+offset,base=(far?406:612)*pitch*k;
    for(const [i,amplitude] of [[1,1],[2,.447],[3,.152]]){
      const gain=ctx.createGain(),voice=ctx.createOscillator();
      const f=voice.frequency;
      const peak=base*i;
      voice.type='sine';
      f.setValueAtTime(.629*peak,now);
      f.exponentialRampToValueAtTime(peak,now+duration*.193);
      f.linearRampToValueAtTime(.933*peak,now+duration*.411);
      f.linearRampToValueAtTime(1.033*peak,now+duration*.527);
      f.exponentialRampToValueAtTime(.536*peak,now+duration);
      gain.gain.setValueAtTime(0,now);
      gain.gain.linearRampToValueAtTime(tap.gain*amplitude,now+duration*.19);
      gain.gain.exponentialRampToValueAtTime(.00001,now+duration);
      voice.connect(gain).connect(tap.pan);
      outputs++;
      voice.onended=()=>{voice.disconnect();gain.disconnect();if(!--outputs)tap.pan.disconnect();};
      voice.start(now);voice.stop(now+duration+.007);
    }
  }
}
