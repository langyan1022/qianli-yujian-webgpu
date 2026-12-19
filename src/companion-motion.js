import * as T from 'three/webgpu';
import {cupGrip,turnWrist} from './tea-gesture.js';
import {SONG_METRICS} from './song-metrics.js';
import {flightWrist,steadyHand,passengerLeg,kneeDrop,flightFingers,sharedGlance} from './shared-flight.js';
import {fitRecliningHem} from './companion-drape.js';
import {residentPosture,residentReach,residentPalm,drapeLocks,mouthTarget} from './affection-pose.js';
import {fittedSilk} from './companion-silk.js';

const {cos,sin,PI,abs,max,min}=Math;
const {clamp,lerp,smoothstep,degToRad}=T.MathUtils;
const direction=new T.Vector3(),pole=new T.Vector3(),delta=new T.Vector3(),v=new T.Vector3();
const inverse=new T.Matrix4(),q=new T.Quaternion();
const wrist=new T.Vector3(),wristTurn=new T.Quaternion();
const up=new T.Vector3(0,1,0);
const joinedWrist=new T.Quaternion(-.235175,-.140346,.158397,.948634).normalize();
// Rotation axes in the left hand's bind frame. The thumb closes from the
// other side of the hero's fixed grip. Use individual knuckle angles to
// follow his curved fingers rather than closing all four into a fist.
const flex=new T.Vector3(.0787,.5394,-.838).normalize();
const closure=[
  ['index',flex,.777,1.183,.659],
  ['middle',flex,.502,.809,.483],
  ['ring',flex,.379,1.026,.651],
  ['pinky',new T.Vector3(.113,.493,-.862).normalize(),.452,.999,.581],
  ['thumb',new T.Vector3(-.035,.972,-.204).normalize(),.743,.304,.131],
];

function aim(bone,child,dir){
  bone.quaternion.setFromUnitVectors(v.copy(child.position).normalize(),dir.normalize());
}

// Work in the clavicle frame. The hand endpoint, the cup and the other
// actor's palm are all authored in the resident's metre-scale local space.
function arm(actor,bones,side,target,handDirection,close,recline,pair){
  const suffix=side>0?'_r':'_l';
  const arm=bones['upperarm'+suffix],elbow=bones['lowerarm'+suffix],hand=bones['hand'+suffix];
  arm.parent.updateWorldMatrix(true,false);
  inverse.copy(arm.parent.matrixWorld).invert().multiply(actor.matrixWorld);
  const a=elbow.position.length(),b=hand.position.length();
  if(close)pole.set(side*.91,side>0?-1.523:-1.671,side>0?-.375:-.527);
  else pole.set(side*(.51+.258*recline),-.848+.791*recline,.661-.963*recline);
  if(pair)residentReach(pair,side,target,handDirection,pole);
  direction.copy(target).applyMatrix4(inverse).sub(arm.position);
  const length=clamp(direction.length(),abs(a-b)+.0001,a+b-.0001);
  direction.normalize();
  pole.transformDirection(inverse);
  pole.addScaledVector(direction,-pole.dot(direction)).normalize();
  const along=(length*length+a*a-b*b)/(2*length);
  const lift=Math.sqrt(max(0,a*a-along*along));
  delta.copy(direction).multiplyScalar(along).addScaledVector(pole,lift);
  direction.multiplyScalar(length).sub(delta);
  aim(arm,elbow,delta);
  direction.applyQuaternion(q.copy(arm.quaternion).invert());
  aim(elbow,hand,direction);
  const middle=bones['middle_01'+suffix],meta=bones['middle_metacarpal'+suffix];
  v.copy(middle.position).add(meta.position).normalize();
  direction.copy(handDirection).transformDirection(inverse)
    .applyQuaternion(q.copy(arm.quaternion).invert()).applyQuaternion(q.copy(elbow.quaternion).invert());
  hand.quaternion.setFromUnitVectors(v,direction);
}

const gaze=new T.Vector3();
function morph(mesh,name,value){
  const i=mesh.morphTargetDictionary?.[name];
  if(i!==undefined)mesh.morphTargetInfluences[i]=value;
}
function angle(a,b){return Math.atan2(sin(a-b),cos(a-b));}

// Partition once while the index is still on the CPU. A covered thigh
// must not poke out of the folded skirt when sitting on the low stool.
// The open hem of the blue robe needs more of the leg than the house dress.
function liningRanges(geometry){
  const {position}=geometry.attributes;
  const indices=geometry.index.array;
  const sorted=new indices.constructor(indices.length);
  const bands=new Uint8Array(indices.length/3),length=[0,0,0];
  for(let face=0;face<bands.length;face++){
    const j=indices[3*face];
    const height=position.getY(j);
    const lateral=Math.abs(position.getX(j));
    const hidden=height<.962&&lateral<.206;
    // The fitted green bodice covers the torso right up to the armhole.
    // Its side seam used to reveal the skin below the raised sleeve.
    const bodice=height>1.214&&height<1.421&&lateral<.178;
    const band=hidden&&height>.847?2:bodice||hidden&&height>.579?1:0;
    bands[face]=band;
    length[band]+=3;
  }
  const next=[0,length[0],length[0]+length[1]];
  for(let face=0;face<bands.length;face++){
    const band=bands[face],k=next[band];
    for(let i=0;i<3;i++)sorted[k+i]=indices[3*face+i];
    next[band]+=3;
  }
  indices.set(sorted);
  return {garden:next[0],voyage:next[1],blossom:indices.length};
}

export function residentMotion(root,finish=fittedSilk){
  const shape=root.getObjectByName('TinglanResident');
  const scale=SONG_METRICS.COMPANION_HEIGHT_M/shape.userData.height;
  shape.scale.setScalar(scale);
  const bones={},meshes={};
  const looks=new Map(),hems=new Map();
  function configure(o){
    const adjust=fitRecliningHem(o);
    if(adjust)hems.set(o,adjust);
    finish(o);
    o.receiveShadow=true;
    // The glTF loader's default is to reskin every vertex for bounds.
    // All the costume fits and the long hair stay within this local sphere.
    o.boundingSphere=new T.Sphere(new T.Vector3(0,.996,0),1.397);
    o.material.shadowSide=T.FrontSide;
    if(o.material.map)o.material.map.anisotropy=4;
  }
  shape.traverse(o=>{
    if(o.isBone)bones[o.name]=o;
    if(!o.isSkinnedMesh)return;
    meshes[o.name]=o;
    configure(o);
  });
  const hem=liningRanges(meshes.Skin.geometry);
  const original=['Blossom','Gauze','Regalia','Lining4','Lining5'].map(id=>meshes[id]);
  let look='blossom',cloth=[meshes.Blossom,meshes.Gauze];
  let sole=shape.userData.sole||0;
  looks.set(look,cloth);
  function fit(scene,key){
    const group=scene.getObjectByName('TinglanResident');
    if(group?.userData.sourceRig!==shape.userData.sourceRig||group.userData.look!==key)
      throw Error('衣裙与人物骨架不匹配');
    const live=meshes.Skin.skeleton;
    const panels=[],skins=new Set();
    group.traverse(o=>{
      if(!o.isSkinnedMesh)return;
      configure(o);
      skins.add(o.skeleton);
      if(o.morphTargetDictionary?.seated!==undefined)panels.push(o);
    });
    if(!panels.length)throw Error('缺少衣裙曲面');
    for(const skin of skins){
      if(skin.bones.some((b,i)=>b.name!==live.bones[i]?.name))throw Error('衣裙关节顺序有误');
    }
    return ()=>{
      for(const skin of skins)skin.dispose();
      for(const child of [...group.children])if(child.isBone)group.remove(child);
      group.traverse(o=>{if(o.isSkinnedMesh)o.bind(live,o.bindMatrix);});
      scene.visible=false;
      scene.name=key;
      group.name=key+'-outfit';
      scene.userData.sole=group.userData.sole;
      looks.set(key,panels);
      shape.add(scene);
    };
  }
  function wear(key){
    if(!looks.has(key))return false;
    if(key===look)return true;
    for(const m of original)m.visible=key==='blossom';
    meshes.Skin.geometry.setDrawRange(0,hem[key]);
    if(look!=='blossom')shape.getObjectByName(look).visible=false;
    const selected=key==='blossom'?shape:shape.getObjectByName(key);
    selected.visible=true;
    sole=selected.userData.sole??shape.userData.sole;
    morph(meshes.Skin,'voyage',key==='voyage'?1:0);
    morph(meshes.Skin,'garden',key==='garden'?1:0);
    look=key;
    cloth=looks.get(key);
    return true;
  }
  const brace=flightFingers(bones);
  const fingers=closure.flatMap(([name,axis,...angles])=>angles.map((angle,i)=>({
    joint:bones[name+'_0'+(i+1)+'_l'],axis,angle,
  })));
  const hairPins=[bones.hair_0_0.position.clone(),bones.hair_1_0.position.clone()];
  const samples=shape.userData.gait;
  const legL=bones.thigh_l,legR=bones.thigh_r,base=bones.pelvis.position.clone();
  const head=bones.head;
  const palm=new T.Vector3(),lookAxis=new T.Vector3(),finger=new T.Vector3();
  let angleY=0,angleX=0;
  const shoe=new T.Vector3(),toLocal=new T.Matrix4();
  const {Countenance,Lids}=meshes;
  function pose(s,dt){
    const t=s.time,walk=s.walk||0,seat=s.seat||0,wind=s.wind||0,hold=s.hold||0;
    const rest=s.repose,lie=rest?.recline??0,legs=rest?.legs??0;
    const tea=s.tea||0;
    const wave=s.wave||0;
    const flight=s.flight||0,embrace=s.embrace,pair=s.affection;
    const f=((s.phase||0)%1+1)%1*143;
    const lo=Math.floor(f)%143,hi=(lo+1)%143;
    const read=i=>lerp(samples[lo*31+i],samples[hi*31+i],f-lo);
    const breath=sin(t*2.236);
    // Ankle, knee and hip are driven by distance in the world. No extra
    // local translation from the capture is allowed to build up over time.
    const fast=s.run||0;
    bones.pelvis.position.copy(base);
    bones.pelvis.position.x+=walk*read(4)*.004+(1-walk)*.003*sin(t*.828);
    bones.pelvis.position.y+=lerp(sole,(s.height??.442)/scale+.114-base.y,seat);
    const lean=walk*degToRad(read(0))*.4-.024*flight-.114*fast;
    bones.pelvis.rotation.set(0,walk*degToRad(read(2))*.28,walk*degToRad(read(1))*.54);
    bones.spine_02.rotation.set(lean-.064*seat+(s.bend??0)*-.275,0,.012*sin(.816*t));
    bones.spine_04.rotation.set(.022+breath*.011-.035*tea,0,.008*cos(t*1.771));
    bones.spine_05.position.y=.1163+.0016*breath;
    if(rest){
      // The +Z bind direction is the back. Roll the pelvis onto the
      // mattress, supporting the shoulders and neck above a compressed pillow.
      bones.pelvis.position.y+=(.029*lie+.047*sin(PI*seat)+.044*sin(PI*legs))/scale;
      bones.pelvis.rotation.x=1.582*lie;
      bones.spine_02.rotation.x=lerp(bones.spine_02.rotation.x,-.193,lie);
      bones.spine_04.rotation.x=lerp(bones.spine_04.rotation.x,-.094+.006*breath,lie);
    }
    if(embrace){
      // Keep the hips over the two planted feet. Sway and breath belong
      // above the waist on a moving blade, never in the idle root.
      bones.pelvis.position.x=base.x;
      bones.pelvis.position.y-=kneeDrop;
      bones.spine_02.rotation.set(.039,0,-.057);
      bones.spine_04.rotation.set(.038+.009*breath,.029,-.061);
    }
    const hipBend=rest?1.596*seat+.124*legs+.116*sin(PI*legs)-bones.pelvis.rotation.x:0;
    const lowerBend=rest?-1.445*seat+1.249*legs:0;
    let lift=0;
    for(const sign of [-1,1]){
      const side=sign>0?'r':'l';
      const thigh=sign>0?legR:legL,calf=bones['calf_'+side],ankle=bones['foot_'+side];
      if(embrace){passengerLeg(thigh,calf,ankle,sign);continue;}
      const a=sign>0?9:5;
      const swing=degToRad(read(a))*walk*(1+.473*fast);
      const bend=degToRad(read(a+1))*walk*(1+.592*fast);
      const front=sign<0?.159:-.143;
      thigh.rotation.set(lerp(swing+flight*front,1.596,seat),0,sign*(-.022*flight+.023*seat+.14*walk*degToRad(read(a+2))));
      calf.rotation.x=lerp(-bend-.064*flight,-1.445,seat);
      if(pair?.seat){
        thigh.rotation.x=pair.thigh;
        calf.rotation.x=pair.shin-pair.thigh+sign*.084*pair.seat;
        thigh.rotation.z-=sign*.037*pair.seat;
      }
      if(rest){
        // Keep the legs aligned with the bed as the torso reclines.
        thigh.rotation.x=hipBend;
        calf.rotation.x=lowerBend;
        thigh.rotation.z+=sign*.014*legs;
      }
      ankle.rotation.set((bend-swing+degToRad(read(a+3)))*walk-.089*seat-(front-.064)*flight-.144*legs,0,.083*legs*sign);
      if(pair?.seat){
        ankle.rotation.x-=pair.seat*(.633+.085*sign);
        ankle.rotation.z+=sign*.115*seat;
      }
    }
    root.updateWorldMatrix(true,false);
    if(walk>0&&seat<.01){
      toLocal.copy(root.matrixWorld).invert();
      let bottom=Infinity;
      for(const joint of [bones.foot_l,bones.foot_r]){
        joint.updateWorldMatrix(true,false);
        inverse.multiplyMatrices(toLocal,joint.matrixWorld);
        for(const z of [-.155,.036]){
          shoe.set(0,-.08-sole,z).applyMatrix4(inverse);
          bottom=min(bottom,shoe.y);
        }
      }
      lift=clamp(-bottom,-.092,.082)*walk;
      bones.pelvis.position.y+=lift;
    }
    const stride=clamp((legL.rotation.x-legR.rotation.x)*1.437,-1,1)*walk;
    for(const skirt of cloth){
      morph(skirt,'stepLeft',max(0,stride)*(1-seat));
      morph(skirt,'stepRight',max(0,-stride)*(1-seat));
      const close=s.embrace&&skirt.morphTargetDictionary?.aboard!==undefined;
      morph(skirt,'wind',close?0:clamp(wind*.313+fast*.438+flight*.536,0,1)*(1-seat*.92));
      morph(skirt,'aboard',close?1:0);
      const waveTime=t*3.78;
      const amplitude=(.16+wind*.618+flight*.201)*(1-seat*.824);
      morph(skirt,'crest',sin(waveTime)*amplitude);
      morph(skirt,'trough',cos(waveTime)*amplitude);
      const adjust=hems.get(skirt);
      if(adjust){
        if(pair?.seat)adjust(seat,pair.thigh,pair.shin,seat*seat);
        else adjust(rest?seat:0,hipBend,hipBend+lowerBend);
      }
      morph(skirt,'seated',(rest||pair?.seat)&&adjust?0:seat*(1-legs));
    }

    // Constrain the look to the neck rather than twisting the entire body.
    const face=s.look;
    let yaw=.093*sin(t*.731),pitch=-.064+.022*breath;
    if(face){
      gaze.copy(face);
      root.worldToLocal(gaze);
      gaze.y-=lerp((1.637+sole)*scale,(s.height??.442)+.759*scale,seat);
      yaw+=clamp(Math.atan2(-gaze.x,-gaze.z),-.922,.922);
      pitch+=clamp(Math.atan2(gaze.y,Math.hypot(gaze.x,gaze.z)),-.391,.32);
    }
    // Turn back towards the rim before the cup reaches the face.
    if(s.drink){
      const attend=smoothstep(tea,.016,.55);
      yaw*=1-attend;
      pitch=lerp(pitch,-.06,attend);
    }
    const glance=embrace?sharedGlance(embrace):0;
    if(embrace){
      yaw=.214+.095*sin(.883*t)+.414*glance;
      pitch=-.035+.024*cos(1.324*t)+.139*glance;
    }
    if(rest){
      yaw=lerp(yaw,.166+.012*sin(t*.579),lie);
      pitch=lerp(pitch,.181+.009*breath,lie);
    }
    const speed=1-Math.exp(-dt*6.9);
    angleY+=angle(yaw,angleY)*speed;
    angleX=lerp(angleX,pitch,speed);
    bones.neck_01.rotation.set(angleX*.318,angleY*.345,0,'YXZ');
    head.rotation.set(angleX*.674+.064*tea-.072*(s.listen||0),angleY*.682,
      .022*sin(t*.817)+wave*.043+.052*(s.listen||0),'YXZ');
    if(embrace)head.rotation.z+=.114+.063*glance;
    if(pair)residentPosture(pair,bones);
    const clock=(t+.179*sin(t*.784))%4.267;
    const blink=smoothstep(clock,.16,.247)*(1-smoothstep(clock,.262,.382));
    const lid=lerp(.136+blink*.852,1,pair?.lids??rest?.lids??0);
    morph(Countenance,'blink',lid);morph(Lids,'blink',lid);
    morph(Countenance,'smile',.16+(pair?.weight??0)*.237+.19*wave+.158*hold+(s.speaking?.286:0)+(embrace?.158+.183*glance:0));
    morph(Countenance,'jawOpen',s.speaking?.062+.085*abs(sin(t*15.7)):0);

    for(const sign of [-1,1]){
      const clavicle=bones[sign>0?'clavicle_r':'clavicle_l'];
      if(embrace)clavicle.rotation.set(0,sign*.265,-sign*.076);
      else if(!pair)clavicle.rotation.set(0,0,0);
      const i=sign>0?22:13;
      const u=read(i),l=read(i+3);
      const approach=walk*(.214*u+.217*l);
      wrist.set(.218*sign,(seat?.694:.953)+lift+.026*walk-.017*sin(t+sign),-.114-approach-.213*seat);
      wrist.y+=seat*((s.height??.442)-.442);
      finger.set(-.06*sign,-1,-.33);
      if(seat){finger.set(-.36*sign,-.48,-1);}
      if(flight){
        wrist.set(sign*.304,1.004,.109+.024*sin(t*2.153+sign));
        finger.set(sign*.059,-.927,.381);
      }
      if(sign>0&&wave){
        wrist.lerp(palm.set(.33+.072*sin(8.3*t),1.566,-.239),wave);
        finger.lerp(lookAxis.set(.161*sin(t*8.3),1,-.198),wave);
      }
      if(sign<0&&hold&&s.wrist){
        wrist.lerp(s.wrist,hold);
        finger.lerp(lookAxis.set(-.461,-.842,-.27),hold);
      }
      if(s.drink){
        cupGrip(wrist,wristTurn,sign,s.meal,tea,smoothstep(tea,.869,1),true);
      }
      if(s.bend){
        wrist.lerp(palm.set(sign*.154,.844,-.483),s.bend);
        finger.lerp(lookAxis.set(-sign*.148,-.686,-.711),s.bend);
      }
      if(rest){
        wrist.lerp(palm.set(.121*sign,.922+.016*sign+.004*breath,.115+.059*sign),lie);
        finger.lerp(lookAxis.set(-sign*.678,-.132,-.631),lie);
      }
      if(embrace)flightWrist(wrist,sign,embrace,true);
      arm(root,bones,sign,wrist,finger,embrace,lie,pair);
      if(pair?.reach)residentPalm(root,bones[sign>0?'hand_r':'hand_l'],sign,pair,finger);
      else if(embrace)steadyHand(root,bones[sign>0?'hand_r':'hand_l'],sign,true);
      else if(s.drink)turnWrist(root,bones[sign>0?'hand_r':'hand_l'],wristTurn);
      else if(sign<0&&hold){
        wristTurn.setFromAxisAngle(up,s.handYaw??0).multiply(joinedWrist);
        turnWrist(root,bones.hand_l,wristTurn,hold);
      }
    }
    // Close the fingers around the partner's palm only once contact is made.
    const grip=hold*smoothstep(hold,.23,.96);
    for(const {joint,turn} of brace){
      if(embrace)joint.quaternion.copy(turn);
      else if(pair?.reach)joint.quaternion.identity().slerp(turn,pair.reach*.791);
      else joint.quaternion.identity();
    }
    if(grip)for(const {joint,axis,angle} of fingers)joint.quaternion.setFromAxisAngle(axis,angle*grip);
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){
      const knot=bones['hair_'+i+'_'+j];
      if(i<2&&j===0)knot.position.copy(hairPins[i]);
      const drift=.019*sin(t*2.381-j*.548+i*.486)+.012*walk*sin(f*.044-i);
      knot.rotation.set((i<2?1:-1)*.022+drift-wind*.063-flight*.068,
        j===0?-angleY*.449:0,(i%2?1:-1)*(.016+seat*.023)+drift*.66);
      if(rest){
        knot.rotation.x+=lie*(i<2?.014:j===0?.283:-.051);
        knot.rotation.z+=lie*(i%2?1:-1)*(j===0?.347:-.05);
      }
      if(pair)drapeLocks(pair,bones,i,j,knot);
      if(embrace){
        knot.rotation.x=drift+(i<2?.016:j===0?.28:-.098);
        knot.rotation.z+=i<2?.016:j===0?.698:-.132;
        if(i===0){
          if(j===0){knot.rotation.x+=.32+.45*angleY;knot.rotation.z+=.23;}
          if(j===1){knot.rotation.x-=.38;knot.rotation.z-=.147;}
        }
      }
    }
    root.updateMatrixWorld(true);
    if(pair)mouthTarget(pair,head);
  }
  return {pose,bones,meshes,fit,wear,scale,get look(){return look;}};
}
