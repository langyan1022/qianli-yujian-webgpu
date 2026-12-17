import * as T from 'three/webgpu';
import {dressForDistance} from '../world/citizen-pose.js';
import {indoorActor} from './indoor-cast.js';
import {indoorStage as hall} from './liyuan-chamber.js';
import {pondBand,hallRacks} from './music-plan.js';
import {dining} from './wine-tables.js';
import {RAIL} from './ritual-score.js';
import {mallet} from './court-bells.js';
import {pipa,stool,zheng,flute,drum,drumstick,drumAt} from './music-instruments.js';
import {musicHits,musicPeriod,parts} from './music-score.js';
import {playMusic} from './music-gestures.js';

const {cos,sin}=Math;
const positions=pondBand.concat(hallRacks.map(({u,v,yaw,kind,strike},i)=>{
  // The thin jade plates sit farther from the musician's hand than
  // the belly of a bronze bell. Step in so the same mallet can reach.
  const rail=RAIL-(i?.102:0);
  return {x:hall.x+u-rail*sin(yaw),z:hall.z+v-rail*cos(yaw),y:hall.top,yaw,kind,
    role:i?'woman':'commoner',color:i?3:5,rack:{i,score:parts[kind],strike,period:musicPeriod,rail}};
}));
const boundary={
  zheng:[-.718,-.364,0,.364,.718].map(x=>[x,.447,.257]),
  pipa:[[0,.271,.264]],flute:[[-.165,.289,.154]],drum:[[0,drumAt.z,.31]],
};
const builds={pipa,flute,zheng,stool,drum,drumstick,mallet};
const sounds=new T.Vector3();

function makePlayer(root,i,mark,entry,material,geometry){
  const {role,color,kind,rack}=mark;
  const seated=kind==='zheng'||kind==='pipa';
  const p=indoorActor(i,role,entry,root,{name:'liyuan-player-'+kind,color,
    height:seated?dining.seat:0,front:.1925});
  if(!p)return;
  p.kind=kind;
  p.rack=rack;
  p.actor.position.set(mark.x,mark.y,mark.z);
  p.actor.rotation.y=mark.yaw;
  p.contacts=[new T.Vector3(),new T.Vector3()];
  p.phrase={};
  p.actor.userData.clearance=boundary[kind];
  function prop(name){
    const m=new T.Mesh(geometry[name]??=builds[name](),material);
    m.name='stage-'+name;
    m.receiveShadow=true;
    p.actor.add(m);
    return m;
  }
  if(!rack)p.instrument=prop(kind);
  if(kind==='pipa')prop('stool');
  if(rack||kind==='drum'){
    const name=rack?'mallet':'drumstick';
    p.batons=[prop(name),prop(name)];
    p.strokes=[{},{}];
  }
  return p;
}

export function musicOrchestra(root,marks=positions,score=parts,period=musicPeriod){
  const cast=[],geometry={},stats={players:0,hits:0};
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.542});
  let hear;
  function update(t,hour,cam,pack,actors,shade){
    stats.players=0;
    for(const [i,s] of marks.entries()){
      let p=cast[i];
      const {x,y,z,kind,rack}=s;
      const d2=(x-cam.x)**2+(z-cam.z)**2+(y-(cam.y??5))**2;
      const end=s.to??(rack?22.63:23.36);
      const schedule=hour>=(s.from??(rack?8.26:7.41))&&hour<end;
      const stay=hour>=end&&hour<end+.124&&d2<18**2&&p?.actor.visible;
      if(d2>(rack?56:96)**2||!schedule&&!stay){
        if(p){p.actor.visible=false;p.last=-Infinity;}
        continue;
      }
      if(!p){
        p=makePlayer(root,i,s,pack['song-'+s.role],mat,geometry);
        if(!p)continue;
        p.notes=score[kind];
        p.period=period;
        cast[i]=p;
      }
      stats.players++;
      const {actor}=p;
      actor.visible=true;
      actors.push(actor);
      dressForDistance(p,d2);
      p.skin.castShadow=d2<24**2;
      if(p.instrument)p.instrument.castShadow=d2<21**2;
      if(d2<30**2||t<p.last||!Number.isFinite(p.last)||t>=p.next){
        playMusic(p,t,d2);
        p.next=t+.067;
      }
      if(shade){
        shade.person(x,y,z,1.09);
        if(kind==='zheng'||kind==='drum'){
          const offset=kind==='drum'?.512:.447;
          shade.add(x+sin(s.yaw)*offset,y,z+cos(s.yaw)*offset,kind==='drum'?.62:1.164,.631);
        }
      }
      musicHits(p.notes,p.last,t,note=>{
        stats.hits++;
        if(!hear)return;
        if(rack)sounds.set(note.note.u,rack.strike,rack.rail);
        else if(kind==='drum')sounds.set(0,drumAt.y,drumAt.z);
        else if(kind==='flute')sounds.copy(p.instrument.position);
        else sounds.copy(p.contacts[1]);
        sounds.applyMatrix4(actor.matrixWorld);
        hear(sounds.x,sounds.y,sounds.z,kind,note.frequency,note.level,note.span);
      },period);
      p.last=t;
    }
  }
  return {cast,stats,update,setSound(fn){hear=fn;}};
}
