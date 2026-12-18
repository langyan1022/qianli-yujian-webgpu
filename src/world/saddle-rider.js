import * as THREE from 'three/webgpu';
import {upgrade,pose,dressForDistance} from './citizen-pose.js';
import {part} from './painted-part.js';
import {stirrup} from './riding-tack.js';
import {coachCabins,coachSeat} from './coach-dimensions.js';

const v=()=>new THREE.Vector3(), q=()=>new THREE.Quaternion();
function bend(bone,child,direction) {
  const old=child.position.clone().applyQuaternion(bone.quaternion).normalize();
  bone.quaternion.premultiply(q().setFromUnitVectors(old,direction.normalize())).normalize();
}

// Pose the legs in the pelvis basis. Keep the original rest-space boot angle.
// Apply after each idle mix, so the chest can breathe without the hips
// following the standing idle or slowly accumulating the seating rotation.
export function fitLegs({rig:{nodes:b},actor,sideSaddle=false},cart,passenger=false,seatHeight=null){
  actor.updateWorldMatrix(true,true);
  const pelvis=b.pelvis;
  const toLocal=actor.getWorldQuaternion(q()).invert();
  const toPelvis=pelvis.getWorldQuaternion(q()).invert().multiply(actor.getWorldQuaternion(q()));
  const rise=actor.worldToLocal(pelvis.getWorldPosition(v())).y;
  const held=[pelvis.parent,pelvis];
  const toes=[];
  for(const s of [1,-1]){
    const key=s===1?'L':'R';
    const thigh=b['thigh'+key],calf=b['calf'+key],foot=b['foot'+key];
    const boot=q().multiplyQuaternions(thigh.quaternion,calf.quaternion).multiply(foot.quaternion);
    const knee=cart?v().set(.069*s,-.108,.363):v().set(.289*s,-.165,.209);
    const lower=cart?v().set(.009*s,-.373,.067):v().set(.033*s,-.37,-.068);
    if(sideSaddle){
      // A child's legs cannot span the barrel of a water buffalo. Lay both
      // thighs forward across its back, with the heels outside the ribs.
      knee.set(.018*s,-.084,.247);
      lower.set(.015*s,-.176,.148);
    }else if(seatHeight!==null){
      // A low fishing mat puts the knees above the hips. The heel still
      // lands on the same rock as the stool and the creel.
      const ankle=actor.worldToLocal(foot.getWorldPosition(v())).y;
      const drop=Math.min(foot.position.length()-.002,seatHeight+.147);
      const up=drop+ankle-(seatHeight+.15);
      knee.set(.066*s,up,Math.sqrt(calf.position.lengthSq()-up*up-.066**2));
      lower.set(0,-drop,Math.sqrt(foot.position.lengthSq()-drop*drop));
    }else if(passenger){
      // Back seat stands lower than the driver's high footboard. Let the
      // passenger's knees rise so the heel stays on the carriage floor.
      const ankle=actor.worldToLocal(foot.getWorldPosition(v())).y;
      const shin=Math.sqrt(foot.position.lengthSq()-.132**2);
      const up=shin+ankle-(.225*1.224+.109);
      knee.set(.031*s,up,Math.sqrt(calf.position.lengthSq()-up*up-.031**2));
      lower.set(0,-shin,.132);
    }
    bend(thigh,calf,knee.applyQuaternion(toPelvis));
    bend(calf,foot,lower.applyQuaternion(toPelvis).applyQuaternion(thigh.quaternion.clone().invert()));
    foot.quaternion.multiplyQuaternions(thigh.quaternion,calf.quaternion).invert().multiply(boot);
    held.push(thigh,calf,foot);
    const angle=toLocal.clone().multiply(foot.getWorldQuaternion(q()));
    toes.push({foot,sign:s,point:v().set(0,-.069,.104).applyQuaternion(angle.invert())});
  }
  const snaps=held.map(bone=>({bone,position:bone.position.clone(),rotation:bone.quaternion.clone()}));
  return {rise,toes,apply(){
    for(const {bone,position,rotation} of snaps){
      bone.position.copy(position);
      bone.quaternion.copy(rotation);
    }
  }};
}

function coachStep() {
  return part((box,place)=>{
    box(.674,.067,.409,0x674129,0,-.042,-.017);
    box(.641,.066,.341,0x3f3831,0,.016,-.021);
    box(.635,.011,.338,0xa87e4a,0,.034,-.021);
    for(const s of [1,-1]) {
      box(.047,.094,.603,0x503321,s*.264,-.093,-.13);
      box(.039,.437,.052,0x483226,s*.268,-.261,.234,-.615);
      box(.042,.034,.298,0x412c22,s*.268,-.45,.43);
      place(new THREE.SphereGeometry(.021,8,5),0xad834c,s*.287,-.419,.337);
    }
    box(.623,.032,.203,0x785334,0,-.433,.472);
    box(.64,.043,.03,0x42332b,0,-.423,.569);
  });
}
let seat,iron,trim;
const hardware=()=>trim??=new THREE.MeshStandardMaterial({roughness:.665,vertexColors:true});
const offset=v();

export function createRider(parent,pack,cart,color,leaning=false) {
  const key=leaning||(cart&&color!==2)?'song-laborer':'song-commoner';
  const actor=new THREE.Group(),person={actor,key,color};
  actor.name=cart?'coachman':'horseman';
  parent.add(actor);
  upgrade(person,pack[key]);
  const {rise,toes,apply}=fitLegs(person,cart);
  person.seatPose=apply;
  person.model.traverse(o=>{if(o.isMesh)o.castShadow=true;});
  let cushion;
  if(cart){
    cushion=new THREE.Mesh(seat??=coachStep(),hardware());
    parent.add(cushion);
    cushion.name='coachman-bench';
    cushion.receiveShadow=cushion.castShadow=true;
  } else {
    for(const toe of toes) {
      const hoop=new THREE.Mesh(iron??=stirrup(),hardware());
      hoop.name='stirrup';
      hoop.receiveShadow=true;
      parent.add(hoop);
      toe.hoop=hoop;
    }
  }
  const palms=person.rig.arms.map(a=>a.wrist);
  return {person,palms,toes,update(time,phase,weights,d2,vehicle,pitch){
    const [,walk,trot,threeBeat,gallop=0]=weights;
    const canter=threeBeat+gallop;
    const beat=phase*2*Math.PI;
    const lift=(.5-.5*Math.cos(2*beat-.8))*trot*.036+(.5-.5*Math.cos(beat-.45))*canter*.024;
    if(cart){
      const [y,z]=coachSeat(vehicle._carriageStyle);
      cushion.position.set(0,y*vehicle.scale*(vehicle._bodyScale??1)+.071,z*vehicle.scale*(vehicle._bodyScale??1));
      actor.position.copy(cushion.position);
      actor.position.y+=.154-rise;
    } else {
      actor.position.set(.008*walk*Math.sin(beat),1.646-rise+lift,-.122+.016*canter*Math.cos(beat));
    }
    const lean=(cart?.061+.039*canter+.062*gallop:.063+.047*trot+.141*canter+lift*1.71)-pitch*.55;
    const look=Math.sin(.987*time+color)*.105;
    const elbow=.014*Math.sin(beat)*walk+.016*Math.cos(beat)*canter;
    pose(person,time,0,0,lean,look,-lean*.62,1,cart?.161:.116,
      (cart?1.114:1.094)+elbow-lift*.8,(cart?.443:.386)+lean*.23,.005*Math.sin(time));
    dressForDistance(person,d2);
    if(!cart)for(const {foot,point,hoop} of toes) {
      hoop.position.copy(parent.worldToLocal(foot.localToWorld(offset.copy(point))));
    }
  }};
}

// Passengers stay with their vehicle. Reuse a small set of seated people
// when the same coat of horse draws a different coach across town.
export function coachPassengers(coach,pack) {
  const people=[],cast=[];
  const keys=['song-woman','song-elder-woman','song-commoner','song-woman-tan','song-elder-matron'];
  function seat(index) {
    if(cast[index])return cast[index];
    const color=[1,0,2,3,4][index];
    const key=keys[index];
    if(!pack[key]?.sourceScene)return null;
    const actor=new THREE.Group(),person={actor,color,key};
    actor.name='passenger-'+index;
    coach.add(actor);
    upgrade(person,pack[key]);
    person.model.traverse(o=>{if(o.isMesh)o.castShadow=true;});
    const {rise,apply}=fitLegs(person,true,true);
    person.seatPose=apply;
    person.rise=rise;
    cast[index]=person;
    return person;
  }
  function update(vc,time,d2,scale) {
    const cabin=coachCabins[vc._carriageStyle];
    const count=vc.privateCoach?0:cabin?.[1]??0;
    for(const person of people)if(person)person.actor.visible=false;
    people.length=0;
    if(!count)return;
    const seed=Math.floor(vc.phase*137);
    const deck=coachSeat(vc._carriageStyle)[0];
    const t=time+vc.phase;
    const conversation=THREE.MathUtils.smoothstep(Math.sin(t*.781),-.24,.61);
    for(let i=0;i<count;i++){
      const index=(seed+i*(1+Math.floor(seed/5)%4))%keys.length;
      const person=seat(index);
      if(!person)continue;
      people.push(person);
      const {actor,rise}=person;
      actor.visible=true;
      const s=i?-1:1,attention=count===1?0:conversation;
      const speaking=attention*THREE.MathUtils.smoothstep(s*Math.sin(t*1.83),-.06,.53);
      const movement=.035*Math.sin(t*1.64+i);
      actor.position.set(count===1?.124:.349*s,(deck+.225)*scale+.109-rise,(cabin[0]+.311)*scale);
      actor.rotation.y=s*(.135-attention*.415);
      const look=s*(.31-attention*.887+Math.sin(t*1.05+i)*.123);
      const nod=.13+movement+.078*Math.cos(t*4.31+i)*attention;
      pose(person,t,0,0,.065+movement,look,nod,1,.153,rise+.165+.052*speaking,
        .291+.049*speaking,s*.067*speaking);
      dressForDistance(person,d2);
    }
  }
  return {people,update};
}
