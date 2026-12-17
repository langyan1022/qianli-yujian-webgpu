import * as THREE from 'three/webgpu';
import { pose, upgrade, dressForDistance } from '../world/citizen-pose.js';
import { hold } from '../world/hand-prop.js';
import { BENCH_HEIGHT, sitOnBench } from '../world/bench-pose.js';
import { captureClipPose } from '../world/clip-pose.js';
import { BOARDS, PAVING, DRUM, TELLER, SEATS } from './market-plan.js';
import { fold, drumStroke } from './story-beat.js';

const {lerp,clamp,smoothstep}=THREE.MathUtils;
const {sin,cos,PI}=Math;
const here=new THREE.Vector3();
const tasks=[
  ['commoner','storyteller',1],['laborer','drummer',0],
  ['woman-tan','listener',5],['commoner','listener',3],['elder-woman','listener',0],
  ['peasant-woman','listener',4],['laborer','listener',2],['woman','listener',1],
  ['elder-matron','listener',2],['commoner','listener',3],['peasant-woman','listener',1],
];
export const CAPACITY=tasks.length;

function accessory(person,name,g,material){
  const mesh=new THREE.Mesh(g,material);
  mesh.name='stage-'+name;
  mesh.castShadow=mesh.receiveShadow=true;
  person.actor.add(mesh);
  return mesh;
}

export function castMember(i,entry,root,props,material){
  const [role,job,color]=tasks[i];
  const actor=new THREE.Group();
  actor.name='stage-'+job;
  root.add(actor);
  const person={actor,key:'song-'+role,job,color,i};
  upgrade(person,entry);
  if(!person.rig){
    root.remove(actor);
    return;
  }
  person.skin=person.model.getObjectByProperty('isSkinnedMesh',true);
  if(job==='drummer')person.batons=[0,1].map(k=>accessory(person,'baton-'+k,props.baton,material));
  if(job==='storyteller')person.fan=accessory(person,'fan',props.fan,material);
  if(job==='listener'){
    if(i===2)person.silkFan=accessory(person,'lotus-fan',props.silk,material);
    const bones=person.rig.nodes;
    person.advance=captureClipPose(Object.values(bones).filter(b=>b.isBone));
    person.seatPose=()=>{
      person.model.updateWorldMatrix(true,true);
      sitOnBench(person.model,bones,person.height);
    };
  }
  return person;
}

export function partKey(i){
  return 'song-'+tasks[i][0];
}

export function blocking(person,site){
  const {actor,job,i}=person;
  let x,z,y=BOARDS,angle=0;
  if(job==='storyteller')({x,z}=TELLER);
  else if(job==='drummer'){
    x=DRUM.x;
    z=DRUM.z-DRUM.stand/site.scZ;
  }else{
    const j=i-2;
    const seat=SEATS[[0,1,3,0,2,1,4,3,5][j]];
    x=seat.x+[-.184,.741,-.65,-1.179,.783,-.366,.151,.604,-.981][j]+.1*sin(7.17*i+site.id);
    z=seat.z-.059+.043*cos(2.91*j);
    y=PAVING;
    const turn=Math.atan2(x-TELLER.x,z-TELLER.z);
    angle=PI+turn*.611;
    person.look=turn*.389;
    person.height=BENCH_HEIGHT*site.sy;
  }
  actor.position.set(site.x+x*site.scX*site.c+z*site.scZ*site.s,site.y+y*site.sy,
    site.z-x*site.scX*site.s+z*site.scZ*site.c);
  actor.rotation.y=site.yaw+angle;
  person.site=site;
  actor.visible=true;
  person.next=-Infinity;
  person.last=-Infinity;
}

function playDrum(person,t,phase){
  const a=drumStroke(phase,0),b=drumStroke(phase,1);
  const weight=a.down+b.down;
  const glance=.128+.376*sin(t*.74)+.078*weight;
  pose(person,t,0,0,.073+.035*weight,glance,.135+.051*weight,0);
  for(const beat of [a,b]){
    const {hand:k,x,y,z,dx,dy,dz}=beat;
    // Keep the tips on the top skin at every local scale.
    hold(person,k,x,y+DRUM.top*(person.site.sy-1),z,dx,dy,dz,person.batons[k],-.915);
  }
}

function tell(person,t,phase,hero,show){
  const {actor}=person;
  const beat=.5+.5*sin(phase*.393);
  const elapsed=t-show.called;
  const focus=smoothstep(elapsed,0,.343)*(1-smoothstep(elapsed,2.639,3.531));
  const wave=show.wave?focus:0;
  const answer=show.wave?0:focus;
  const side=.532*sin(t*.837)+.16*sin(t*1.791);
  let target=0;
  if(hero&&focus){
    here.set(hero.x??hero[0],actor.position.y,hero.z??hero[2]);
    actor.worldToLocal(here);
    target=clamp(Math.atan2(here.x,here.z),-.947,.947);
  }
  const bow=focus*.207*sin(Math.min(PI,elapsed*3.589));
  const lift=.18+.39*beat+.195*sin(t*3.183)+.224*answer;
  const nod=.042+.093*sin(t*2.579)+focus*.056;
  pose(person,t,0,0,.041+.081*beat+bow,lerp(side,target,focus),nod,.922,
    .316,1.136+.147*sin(phase*.787),.365,.054,1);
  const shake=.223*cos(t*4.63)+.235*sin(t*1.38);
  hold(person,1,-.301+.099*shake,1.056+.319*lift,.378-.056*lift,
    -.524+.271*shake,.341+lift,.439-.325*lift,person.fan,.147);
  if(wave||answer){
    hold(person,0,.291+.203*wave+.083*wave*sin(t*12.114),1.154+.397*wave+.16*answer,
      .383-.073*wave,0,1,.046,null,.624*wave);
  }
}

function listen(person,t,phase){
  const {i,look,height,silkFan}=person;
  const p=t+i*2.973;
  const clap=fold(phase-i*.186);
  const applaud=silkFan?0:smoothstep(clap,10.65,12)*(1-smoothstep(clap,15.37,16.75));
  const join=.5-.5*cos(p*(14.116+i*.79));
  const talk=fold(phase);
  const chat=smoothstep(talk,17.12,18.91)*(1-smoothstep(talk,22.79,24.971));
  const glance=.098*sin(p*.867)+.056*cos(p*1.49);
  // The near pair briefly turn to each other between phrases.
  const toward=i===2?1:i===5?-1:0;
  const rumor=toward*chat;
  const lean=[.168,.263,.05,.096,.218][i%5]+.046*sin(p*.827);
  const nod=-.086-lean*.561+.04*sin(p*1.861)+.137*Math.abs(rumor)*sin((t+i)*5.213);
  pose(person,p,0,0,lean-applaud*.144,lerp(look+glance,1.153*rumor,Math.abs(rumor)),nod,0);
  const folded=i===4||i===7||i===8;
  const loose=i===3||i===6;
  for(let k=0;k<2;k++){
    const s=k?-1:1;
    if(silkFan&&k){
      const sweep=fold(phase+9);
      const air=smoothstep(sweep,2.01,4.35)*(1-smoothstep(sweep,19.27,21.6));
      const beat=sin(t*7.613);
      hold(person,k,-.193-.073*air,height+.303+(.114+.033*beat)*air,.31-.026*air,
        -.537+.247*air,.351+.478*air,.654-air*(.553+.453*beat),silkFan,-.616+.701*air);
      continue;
    }
    const tap=i===3&&k?.052*clamp(sin(t*6.17),0,1):0;
    const x=folded?s*.039:s*(loose?.154:.129)+.019*sin(i);
    const y=height+(folded?.235+s*.034:loose?.166:.199)+tap+.008*cos(p*1.36);
    const z=folded?.231:loose?.368:.294;
    hold(person,k,lerp(x,(.023+.145*join)*s,applaud),
      lerp(y,.939+.024*sin(p*4.794)+.017*s*join,applaud),lerp(z,.35,applaud),
      -s*(1-applaud),.073+applaud,.086*s*(1-applaud),null,-.518+.754*applaud);
  }
}

export function perform(person,show,t,phase,hero,cam){
  const {actor,skin}=person;
  const p=actor.position;
  const d2=(p.x-cam.x)**2+(p.y-cam.y)**2+(p.z-cam.z)**2;
  if(skin)skin.castShadow=d2<29**2;
  dressForDistance(person,d2);
  if(t>=person.last&&t<person.next&&d2>23**2)return;
  person.last=t;
  person.next=t+.066;
  if(person.job==='drummer')playDrum(person,t,phase);
  else if(person.job==='storyteller')tell(person,t,phase,hero,show);
  else listen(person,t,phase);
}
