import * as THREE from 'three/webgpu';
import { replyCooldown } from '../reply-cooldown.js';
import { loadRealSongHumanPack } from '../instanced-morph-pipeline.js';
import { createGroundShade } from '../ground-shade.js';
import { applyPerformanceChoreography } from '../song-character-parametric.js';
import { part } from '../world/painted-part.js';
import { pose,upgrade,dressForDistance } from '../world/citizen-pose.js';

const {smoothstep,clamp}=THREE.MathUtils;
const MAX=6;
const reply=[
  ['麦熟了，趁这两日晴，得赶在雨前收完。','新麦送到桥南磨坊，明早头一笼馒头就有你的份。'],
  ['清早刚浇过，拣嫩叶掐，留着根还能再长。','昨儿摘的那筐都送酒楼了。你闻，灶上正炝着蒜呢。'],
];
const workerNames=['薛嫂','杜伯','阿菱','柳三郎','晚禾','邵二哥'];
function basket(grain) {
  return part((box,place)=>{
    const profile=[[.001,.016],[.181,.016],[.21,.066],[.246,.211],[.241,.226],[.226,.222],[.173,.028],[.001,.028]];
    place(new THREE.LatheGeometry(profile.map(([x,y])=>new THREE.Vector2(x,y)),21),0x966738,0,0,0);
    for(let i=0;i<6;i++)place(new THREE.TorusGeometry(.192+.0101*i,.0081,5,21),
      i%2?0xbfa46f:0x805734,0,.031+i*.0381,0,Math.PI/2);
    for(let j=0;j<21;j++){
      const a=j*Math.PI*2/21;
      place(new THREE.CylinderGeometry(.006,.007,.201,4),0xaf8754,.222*Math.sin(a),.127,.222*Math.cos(a),.248,a);
    }
    for(let j=0;j<(grain?31:10);j++){
      const a=j*2.39996,r=.026*Math.sqrt(j),c=Math.sin(a),s=Math.cos(a);
      if(grain){
        const tilt=.691-.271*c;
        place(new THREE.CylinderGeometry(.003,.005,.53,5),0xb89d55,s*r,.299,c*r,tilt);
        place(new THREE.SphereGeometry(.019,6,4).scale(1,3.8,1),j%2?0xc29950:0xe4be63,
          s*r,.299+.27*Math.cos(tilt),c*r+.27*Math.sin(tilt),tilt);
      }else{
        const tint=[0x629044,0x87a748,0x638339][j%3];
        place(new THREE.SphereGeometry(.104,8,6).scale(.37,.81,1.32),tint,s*r*1.32,.199+.053*s,c*r*1.32,.56,a);
        place(new THREE.SphereGeometry(.085,6,4).scale(.46,.43,1.52),0x9faf78,s*r,.17,c*r,.254,a);
      }
    }
  });
}

function effort(t,seed) {
  // Pick a few stems, stand to judge the basket, then bend again.
  const phase=(t+.391*seed)%(7.6+seed%5*.73);
  return smoothstep(phase,0,1.22)-smoothstep(phase,4.81,6.56);
}

const here=new THREE.Vector3();
function attend(person,t,hero) {
  const {actor,slot}=person;
  const {field:{seed,grain},path}=slot.route;
  const a=t-slot.start;
  let focus=0;
  person.reply=null;
  let heading=Math.atan2(path.ux,path.uz);
  if(hero&&a>=0&&a<3.47){
    focus=smoothstep(a,0,.48)-smoothstep(a,2.61,3.47);
    here.set(hero.x??hero[0],actor.position.y,hero.z??hero[2]).sub(actor.position);
    const delta=Math.atan2(here.x*path.uz-here.z*path.ux,here.x*path.ux+here.z*path.uz);
    const turn=clamp(delta,-1.78,1.78);
    heading+=focus*turn;
    person.reply={focus,turn:clamp(delta-turn,-1.17,1.17),hand:seed%2,
      nod:.047+.163*Math.sin(a*7.11)*Math.exp(-a*.931),
      raise:slot.wave?focus:0,sway:.081*Math.sin(a*10.93)};
  }
  const work=(1-focus)*effort(t,seed);
  actor.rotation.y=heading+.091*(1-focus)*Math.sin(t*1.37+seed);
  pose(person,t,0,0,.054*(1-focus),.267*Math.sin(.716*t+seed),.179*(1-focus),0,.156,.87,.24,0,1);
  if(work>.002)applyPerformanceChoreography(person.model,person.kit,'tend-garden',t,seed,work*(grain?.73:1));
}

// Each distant walker and close worker shares a single schedule. Keep its
// original slot while the skinned replacement and carrying basket are shown.
export function fieldHands(parent,active,heightAt,humanPack) {
  const root=new THREE.Group();
  root.name='hongqiao-field-hands';
  parent.add(root);
  const pack=humanPack??{};
  if(!humanPack&&typeof document!=='undefined')loadRealSongHumanPack({onBatch:b=>Object.assign(pack,b)});
  const shade=typeof document==='undefined'?null:createGroundShade(root,MAX,'field-contacts');
  const goods=new Map();
  const willow=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.881,side:THREE.DoubleSide});
  const pool=[],slots=new Map(),memory=new Map();
  const stats={working:0,visits:0,replies:0};
  let now=0;
  function create(entry,field){
    const actor=new THREE.Group(),{key,grain}=field;
    const color=(field.seed*5)%6;
    const person={actor,key,color,grain};
    upgrade(person,entry);
    if(!person.rig)return;
    actor.name='farmer-'+key;
    const bones=person.rig.nodes;
    if(bones.chest)person.rig.saved.push({bone:bones.chest,q:bones.chest.quaternion.clone()});
    person.kit={bones};
    person.skin=person.model.getObjectByProperty('isSkinnedMesh',true);
    if(!goods.has(grain))goods.set(grain,basket(grain));
    const bin=person.bin=new THREE.Mesh(goods.get(grain),willow);
    bin.name=grain?'ears-of-wheat':'fresh-greens';
    bin.receiveShadow=bin.castShadow=true;
    root.add(actor,bin);
    pool.push(person);
    return person;
  }
  function update(cam,t,hero) {
    if(t<now)for(const slot of slots.values()){
      slot.start=-Infinity;
      slot.reply.reset();
    }
    now=t;
    const close=[];
    if(cam)for(const [route,p] of active) {
      if(!route.field)continue;
      const d=(cam.x-p.curX)**2+(cam.z-p.curZ)**2+(cam.y-p.curY)**2;
      if(d<(slots.has(route)?37:32)**2)close.push({route,p,d});
    }
    close.sort((a,b)=>a.d-b.d);
    if(close.length>MAX)close.length=MAX;
    for(const [route,slot] of slots) {
      if(close.some(h=>h.route===route&&h.p===slot.p))continue;
      slot.person.actor.visible=slot.person.bin.visible=false;
      slot.person.slot=null;
      slot.p.inField=false;
      slots.delete(route);
    }
    let budget=2;
    for(const {route,p,d} of close){
      const {field,path:{x,z,ux,uz}}=route;
      let slot=slots.get(route);
      if(!slot) {
        let person=pool.find(o=>!o.slot&&o.key===field.key&&o.grain===field.grain);
        if(!person) {
          const entry=pack[field.key];
          if(!budget||!entry?.sourceScene||!entry.walkClip||!entry.idleClip)continue;
          budget--;
          person=create(entry,field);
          if(!person)continue;
        }
        slot={person,route,p,start:-Infinity,wave:false,reply:replyCooldown(.474)};
        person.slot=slot;
        p.inField=person.actor.visible=person.bin.visible=true;
        person.actor.position.set(p.curX,p.curY,p.curZ);
        const side=field.seed%2?.526:-.528;
        const bx=x+uz*side-ux*.086,bz=z-ux*side-uz*.086;
        person.bin.position.set(bx,heightAt(bx,bz)-.023,bz);
        person.bin.rotation.y=Math.atan2(ux,uz)+side*1.51;
        slots.set(route,slot);
      }
      const {person}=slot;
      if(person.skin)person.skin.castShadow=d<24**2;
      dressForDistance(person,d*2.53);
      attend(person,t,hero);
      shade?.person(x,p.curY,z);
    }
    shade?.commit();
    stats.working=slots.size;
  }
  function nearby(player,wave=false) {
    if(!player?.position||player.isJumping||!root.visible)return;
    const [x,y,z]=player.position;
    let closest=wave?6.1:3.46,option;
    for(const [route,slot] of slots){
      const {grain,seed,key}=route.field;
      const {curX,curY,curZ}=slot.p;
      const dx=curX-x,dz=curZ-z,d=Math.hypot(dx,dz);
      if(d<.1||d>closest||Math.abs(y-curY)>.663||
        (dx*Math.sin(player.yaw)-dz*Math.cos(player.yaw))/d<(wave?.34:.55))continue;
      closest=d;
      option={kind:'farmer',label:grain?'问麦收':'聊菜圃',respond(say,greeting=false) {
        if(slots.get(route)!==slot||!slot.reply.accept(now,greeting))return false;
        slot.start=now;slot.wave=greeting;
        const n=memory.get(seed)??0;
        if(greeting)stats.replies++;
        else{stats.visits++;memory.set(seed,n+1);}
        const name=workerNames[(key==='song-peasant-woman'?0:1)+seed%3*2];
        const line=greeting?'慢些走，田埂上滑。':reply[grain?0:1][n%2];
        say(name+'　「'+line+'」',greeting?2.81:4.24);
        return true;
      }};
    }
    return option;
  }
  return {root,slots,update,nearby,stats,answerWave:(p,say)=>nearby(p,true)?.respond(say,true)};
}
