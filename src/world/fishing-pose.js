import * as THREE from 'three/webgpu';
import {pose,upgrade} from './citizen-pose.js';
import {captureClipPose} from './clip-pose.js';
import {bendAtHips,reachGrip} from './household-grip.js';
import {sitOnBench} from './bench-pose.js';
import {joinery,gum,brass,METAL,CLOTH} from './landmark-joinery.js';
import {catchTray,netCord,seineWidth,dryingHeight} from './fish-work.js';
import {wharf,onWharf} from './fishing-plan.js';

const {sin,cos,PI}=Math;
const {clamp,smoothstep}=THREE.MathUtils;
const axis=new THREE.Vector3(),bank=new THREE.Vector3();
const grip={axis,tip:null,slope:0};
const trayR=.259;

// The paper tilts toward the reader. Both rollers, cords and brush marks
// are local to it, so the two hand targets travel with the page.
function rolledBook(){
  const m=joinery(true);
  const spindle=new THREE.CylinderGeometry(1,1,1,10);
  m.box(0xc9b583,0,0,0,.406,.254,.006,CLOTH);
  for(const sign of [-1,1]){
    m.box(0x8d6343,0,.11*sign,-.0036,.377,.002,.001);
    m.part(spindle,0x865326,sign*.207,0,0,.017,.293,.017);
    m.part(spindle,0xcdb887,sign*.207,0,0,.027,.253,.027,0,0,0,CLOTH);
  }
  const strokes=[.019,.015,.022,.011,.019,.023,.016];
  for(let col=0;col<8;col++){
    const x=.153-col*.037;
    const n=col===7?3:12;
    for(let i=0;i<n;i++){
      const w=strokes[(i*3+col+4)%strokes.length];
      m.box(gum,x,.091-i*.0158,-.004,w,.005,.001,CLOTH);
    }
  }
  m.box(0x85321e,-.106,.018,-.004,.023,.025,.001,CLOTH);
  return m.finish();
}

export function handProps(){
  const tray=joinery(true),lamp=joinery(true);
  catchTray(tray,0,0,0,trayR);
  lamp.light(0,-.438,0,.139);
  lamp.box(gum,0,-.094,0,.018,.194,.022);
  lamp.box(brass,0,0,0,.223,.028,.031,METAL);
  return {carry:tray.finish(),watch:lamp.finish(),read:rolledBook()};
}

export function dressFisher(entry,key,color,parent,props,material){
  const actor=new THREE.Group();
  const person={key,color,actor,tintStrength:.746,grips:[new THREE.Vector3(),new THREE.Vector3()]};
  upgrade(person,entry);
  if(!person.rig)return;
  const {nodes}=person.rig;
  person.advance=captureClipPose(Object.values(nodes).filter(b=>b.isBone));
  person.sit=()=>{
    person.model.updateWorldMatrix(true,true);
    sitOnBench(person.model,nodes,.368);
  };
  person.hands={};
  for(const [id,geom] of Object.entries(props)){
    const prop=new THREE.Mesh(geom,material);
    prop.name={watch:'quay-hand-lantern',read:'gallery-book',carry:'catch-tray'}[id];
    prop.castShadow=prop.receiveShadow=true;
    prop.visible=false;
    actor.add(prop);
    person.hands[id]=prop;
  }
  parent.add(actor);
  return person;
}

function take(person,j,slope){
  const {arm,elbow,wrist}=person.rig.arms[j];
  grip.tip=person.grips[j];
  grip.slope=slope;
  reachGrip(person.actor,arm,elbow,wrist,grip,0,j?-1:1);
}

function carry(person,t,lamp){
  const hand=person.hands[lamp?'watch':'carry'];
  if(lamp){
    hand.position.set(-.358,1.244+.035*sin(t*3.93),.342);
    hand.rotation.set(.081*cos(t*4.52),0,.051*sin(t*3.93));
  }else{
    hand.position.set(.007*sin(t),1.042+.017*sin(t*7.84),.439);
    hand.rotation.set(.017*sin(t*3.92),0,.012*cos(t*4.13));
  }
  hand.updateWorldMatrix(true,false);
  axis.set(-1,0,0).transformDirection(hand.matrixWorld);
  for(let j=lamp?1:0;j<2;j++){
    const target=person.grips[j].set(lamp?0:(j?-1:1)*(trayR+.019),lamp?0:.069,0);
    target.applyMatrix4(hand.matrixWorld);
    take(person,j,lamp?-.325:.082);
  }
}

function restHands(person,role,t,wave){
  const {actor,hands,rig}=person;
  const read=role==='read';
  const page=hands.read;
  if(read){
    page.position.set(.008*sin(t*.881),.844+.012*sin(t*1.144),.351);
    page.rotation.set(.721+.028*cos(t*.67),.064*sin(t*.738),.012*sin(t*1.45));
    page.updateWorldMatrix(true,false);
    axis.set(0,1,0).transformDirection(page.matrixWorld);
  }else{
    actor.updateWorldMatrix(true,false);
  }
  for(let j=0;j<2;j++){
    if(j===0&&wave)continue;
    const side=j?-1:1,target=person.grips[j];
    if(read){
      target.set(side*.215,-.045,0).applyMatrix4(page.matrixWorld);
      take(person,j,.269);
    }else{
      const leg=rig.nodes[j?'thighR':'thighL'];
      const knee=rig.nodes[j?'calfR':'calfL'];
      if(!leg||!knee)continue;
      knee.updateWorldMatrix(true,false);
      target.setFromMatrixPosition(leg.matrixWorld);
      bank.setFromMatrixPosition(knee.matrixWorld);
      target.lerp(bank,role==='wait'?.77:.613);
      target.y+=.113;
      axis.set(-side,0,0).transformDirection(actor.matrixWorld);
      take(person,j,-.133);
    }
  }
}

function work(person,job,t){
  const {p,u,station,room,role}=job;
  const pos=person.actor.position;
  const off=onWharf(p,pos.x,pos.z).u-u;
  axis.set(p.c,0,-p.s);
  for(let j=0;j<2;j++){
    const side=j?1:-1;
    let x,y,z,slope;
    if(role==='mend'){
      x=off+side*(.156+.047*cos(t*3.124));
      [x,y,z]=netCord(.5+x/seineWidth,.414+.072*sin(t*2.631+j*PI),room.design);
      slope=.136;
    }else if(role==='dry'){
      x=.218*side;
      y=dryingHeight-.37-.115*sin(t*2.474+side);
      z=.027;
      slope=.235;
    }else{
      // Alternate between the catch and the empty basket, lifting the
      // palm clear of the bamboo rim on every crossing.
      x=side*(.251+.117*sin(t*1.794+side));
      z=.131+.064*cos(t*2.213);
      y=.867+.139*(.5+.5*sin(t*2.515+j*PI));
      slope=-1.169;
    }
    const a=person.grips[j];
    a.set(p.x+p.c*(u+x)+p.s*(station+z),wharf.deck+y,p.z-p.s*(u+x)+p.c*(station+z));
    take(person,j,slope);
  }
}

// Gesture clocks can run while a delivery clock is paused. Moving a
// basket, by contrast, always moves both of the wrists attached to it.
export function poseFisher(person,job,step,t,viewer,age){
  const {role}=job;
  const {actor,rig,hands}=person;
  const seated=role==='dinner'||role==='wait'||role==='rest'||role==='read';
  const working=role==='sort'||role==='dry'||role==='mend';
  person.seatPose=seated?person.sit:null;
  hands.read.visible=role==='read';
  hands.watch.visible=role==='watch';
  hands.carry.visible=role==='carry';
  person.reply=null;
  if(age>=0&&viewer&&age<job.hold){
    const focus=smoothstep(age,0,.308)*(1-smoothstep(age,job.hold-.521,job.hold));
    bank.set(viewer.x,actor.position.y,viewer.z);
    actor.worldToLocal(bank);
    person.reply={hand:0,focus,turn:clamp(Math.atan2(bank.x,bank.z),-1.062,1.062),
      nod:.126+.185*sin(5.75*age)*Math.exp(-age*.775),raise:job.wave?focus:0,sway:.081*sin(8.761*age)};
  }
  const lean=working?.136:seated?(role==='dinner'?.174:.069):.042;
  const look=.134*sin(1.383*t);
  const nod=(working||role==='dinner'||role==='read'?.251:.017)+.044*sin(1.669*t);
  pose(person,t,step.walk,step.stride,lean,look,nod,role==='dinner'?.932:0,.172,.853,.399,0,1);
  if(seated&&role!=='dinner'){
    restHands(person,role,t,person.reply?.raise>.022&&role!=='read');
  }else if(working){
    const {pelvis,thighL,thighR}=rig.nodes;
    if(role==='sort')bendAtHips(pelvis,thighL,thighR,.414+.044*sin(t*2.515));
    work(person,job,t);
  }else if(role==='watch'||role==='carry'){
    carry(person,t,role==='watch');
  }
}
