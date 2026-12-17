import * as THREE from 'three/webgpu';
import {pose,upgrade,dressForDistance} from './citizen-pose.js';
import {captureClipPose} from './clip-pose.js';
import {sitOnBench} from './bench-pose.js';
import {reachGrip} from './household-grip.js';
import {paintedWood,solid,carve} from './river-craft.js';
import {wovenHemp} from '../tsl/settlement-node.js';
import {seat,seatZ,tubZ,water,clothHalf,washBench,basinWater,travelerBaggage,wetLinen,drape} from './linen-yard.js';

const {sin,cos,PI}=Math;
const {smoothstep,clamp}=THREE.MathUtils;
const washing=['song-peasant-woman','song-woman-tan','song-elder-woman'];
const tool={tip:new THREE.Vector3(),axis:new THREE.Vector3(),slope:0};
const front=new THREE.Vector3();
const ringGeo=()=>new THREE.TorusGeometry(1,.019,4,29).rotateX(-PI/2);

function twoHands(p,width,slope){
  tool.slope=slope;
  for(let j=0;j<2;j++){
    const {arm,elbow,wrist}=p.rig.arms[j],s=j===0?1:-1;
    reachGrip(p.actor,arm,elbow,wrist,tool,-s*width,s);
  }
}

function animateLinen(p,t,near){
  const {linen,ripple,index,basin}=p;
  const cycle=(t/(7.488+.484*index)+index*.296)%1;
  const lift=smoothstep(cycle,.219,.465)*(1-smoothstep(cycle,.667,.852));
  const wring=smoothstep(cycle,.41,.542)*(1-smoothstep(cycle,.64,.72));
  const rippleTime=(cycle*3+.136)%1;
  const rinse=sin(t*5.769+index*.983);
  const top=.539+lift*.397+rinse*(.027-.019*lift);
  const z=.565-.136*lift+.032*rinse;
  const twist=.094*sin(t*3.273)+.25*wring*sin(t*6.9);
  linen.position.set(.011*sin(t*2.44),top,z+seatZ);
  linen.rotation.z=twist;
  const lean=.492-lift*.289-.038*rinse;
  pose(p,t,0,0,lean,.038*sin(t*2),.281-.105*lift,0);
  linen.localToWorld(tool.tip.set(0,0,0));
  tool.axis.set(-1,0,0).transformDirection(linen.matrixWorld);
  twoHands(p,clothHalf,-.542+.183*lift);
  if(near){
    drape(linen,t,top,lift);
    const r=.059+.165*rippleTime;
    ripple.scale.set(r,1,r);
    ripple.material.opacity=.233*(1-rippleTime);
    ripple.position.y=basin.position.y+.005;
  }
  ripple.visible=near;
  linen.visible=near;
}

function bookPart(parent){
  const book=new THREE.Group();
  parent.add(book);
  const covers=carve(({block,box})=>{
    for(const s of [-1,1]){
      block(.198,.248,.018,0x334947,s*.101,0,.014,.004);
      box(.194,.241,.011,0xd5bb89,s*.101,0,.001);
    }
    box(.012,.247,.022,0x765036,0,0,.006);
  });
  solid(book,'river-notebook',covers,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.835}),false);
  if(typeof document!=='undefined'){
    const canvas=document.createElement('canvas');
    canvas.width=704;
    canvas.height=428;
    const ctx=canvas.getContext('2d');
    if(ctx){
      ctx.fillStyle='#e8d5ad';
      ctx.fillRect(0,0,704,428);
      ctx.fillStyle='#b4a382';
      ctx.fillRect(347,0,10,428);
      ctx.font='27px KaiTi,serif';
      ctx.fillStyle='#44342c';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      const poem=['清溪春曉','東風先叩水邊門','隔岸新茶帶雨溫','一棹輕搖穿小市','滿船花影到前村',
        '晚泊','日落橋頭起市聲','漁燈三兩入江明','明朝若問重來路','認取溪南賣酒旌'];
      for(let i=0;i<10;i++){
        const x=663-62*(i%5)-352*Math.floor(i/5);
        const text=poem[i];
        for(let j=0;j<text.length;j++)ctx.fillText(text[j],x,53+j*41+(i%5===0?0:42));
      }
      ctx.fillStyle='#99442a';
      ctx.fillRect(36,355,26,32);
      const paper=new THREE.CanvasTexture(canvas);
      paper.colorSpace=THREE.SRGBColorSpace;
      paper.anisotropy=4;
      const page=solid(book,'two-poems-by-the-river',new THREE.PlaneGeometry(.394,.241),
        new THREE.MeshStandardMaterial({map:paper,roughness:.969}),false);
      page.rotation.y=PI;
      page.position.z=-.0055;
    }
  }
  return book;
}

function readBook(p,t){
  const f=t/13.84%1;
  const e=.022*sin(t*1.17);
  p.book.position.set(.014*sin(t*.9),1.131+e,.372);
  p.book.rotation.x=.79-.04*sin(t*1.203);
  const pause=smoothstep(f,.73,.806)*(1-smoothstep(f,.886,.999));
  pose(p,t,0,0,.061,.177*cos(PI*f)+.19*pause,.426+.092*sin(10*PI*f)-.38*pause,0);
  p.book.localToWorld(tool.tip.set(0,-.082,0));
  tool.axis.set(-1,0,0).transformDirection(p.book.matrixWorld);
  twoHands(p,.169,-.314);
}

function hail(p,t,shuttles){
  const {base,reply}=p;
  let best=Infinity,turn=0;
  for(const run of shuttles){
    const b=run.boat.position;
    front.copy(b);
    base.worldToLocal(front);
    const d=front.length();
    if(d>best)continue;
    best=d;
    turn=clamp(Math.atan2(front.x,front.z),-.792,.792);
  }
  const focus=1-smoothstep(best,5.4,14.98);
  reply.focus=focus;
  reply.turn=turn;
  reply.nod=.186+.045*sin(4*t);
  reply.raise=focus*(.886+.114*sin(3.93*t));
  reply.sway=.107*sin(t*6.9);
  pose(p,t,0,0,.036,.149*sin(.86*t),.093,.184,.237,1.063,.139,0,1);
}

function place(root,[x,y,z,yaw]){
  root.position.set(x,y,z);
  root.rotation.y=yaw;
}

export function landingLife(parent,buildings,quays,shuttles){
  const root=new THREE.Group(),wood=paintedWood(),hemp=wovenHemp();
  root.name='qingxi-water-stairs';
  root.userData.noConsolidate=true;
  root.userData.reflectOnWater=true;
  parent.add(root);
  const bench=washBench(),bowl=basinWater(),rings=ringGeo();
  let washer=0;
  const people=quays.steps.map(site=>{
    const index=site.role==='washer'?washer++:0;
    const {role}=site;
    const key=role==='washer'?washing[index]:role==='scholar'?'song-commoner':'song-laborer';
    const base=new THREE.Group(),actor=new THREE.Group();
    place(base,site.bench??site.pose);
    base.name='landing-'+role;
    base.add(actor);
    root.add(base);
    base.visible=false;
    const p={site,role,index,base,actor,key,color:role==='washer'?[2,1,5][index]:role==='scholar'?0:3};
    if(site.bench){
      const benchPart=new THREE.Group();
      place(benchPart,site.bench);
      buildings.add(benchPart);
      solid(benchPart,'washing-platform',bench,wood);
      actor.position.z=seatZ;
      p.basin=solid(benchPart,'washing-water',bowl.g,bowl.waterMat,false);
      p.basin.position.set(0,water,tubZ);
      p.linen=wetLinen(base,hemp,index);
      p.ripple=solid(base,'basin-ripple',rings,new THREE.MeshBasicMaterial({
        color:0xb8e1dd,transparent:true,opacity:.38,depthWrite:false,
      }),false);
      p.ripple.position.z=tubZ;
    }else if(role==='scholar'){
      p.book=bookPart(base);
    }else{
      const sack=solid(base,'itinerant-trader-baggage',travelerBaggage(),wood);
      sack.position.x=-.384;
      p.reply={hand:0,focus:0,turn:0,raise:0,nod:0,sway:0};
    }
    return p;
  });

  function dress(pack){
    for(const p of people){
      const entry=pack[p.key];
      if(!entry?.sourceScene||p.rig)continue;
      upgrade(p,entry);
      if(!p.rig)continue;
      const bones=p.rig.nodes;
      p.actor.traverse(o=>{if(o.isMesh)o.castShadow=true;});
      p.advance=captureClipPose(Object.values(bones).filter(b=>b.isBone));
      if(p.site.bench)p.seatPose=()=>{
        p.model.updateWorldMatrix(true,true);
        sitOnBench(p.model,bones,seat);
      };
    }
  }
  function update(t,viewer,hour){
    root.visible=!viewer||Math.hypot(viewer.x-190,viewer.z-891)<222;
    if(!root.visible)return;
    for(const p of people){
      if(!p.rig)continue;
      const q=p.base.position;
      const d2=viewer?(q.x-viewer.x)**2+(q.z-viewer.z)**2:0;
      const present=p.role!=='washer'||(hour>5.98+p.index*.433&&hour<17.73+.461*p.index);
      p.base.visible=d2<106**2&&present;
      if(!p.base.visible)continue;
      dressForDistance(p,d2);
      if(p.site.bench)animateLinen(p,t,d2<48**2);
      else if(p.role==='scholar')readBook(p,t);
      else hail(p,t,shuttles);
    }
  }
  function collectActors(query){
    if(!root.visible)return;
    for(const p of people)if(p.base.visible){
      const {x,y,z}=p.base.position;
      query.add(x,y,z,p.site.bench ? .448 : .324);
    }
  }
  return {root,people,update,dress,collectActors};
}
