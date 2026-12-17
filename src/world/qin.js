import * as T from 'three/webgpu';
import {pose} from './citizen-pose.js';
import {hold} from './hand-prop.js';
import {signs,ink,METAL,LIME} from './landmark-joinery.js';

const {sin,cos,PI,min,max,floor}=Math;
const {lerp}=T.MathUtils;
const tuning=[65.41,73.42,87.31,98,110,130.81,146.83];
const right=new T.Vector3(-.02915,.1072,-.06578);
const left=new T.Vector3(.02915,.1072,-.06578);
export const pick=-.338;
export const strings={z:.491,high:.858,step:.023};

export function scoreQin(phrases,pulse=.417,faster=.391){
  const score=[];
  let duration=0;
  for(const [j,line] of phrases.entries()){
    for(const [i,[string,beats,stop]] of line.entries()){
      const span=beats*(j===2?faster:pulse)*(1+.042*sin(1.371*i+2.319*j));
      const ratio=stop?1-1/stop:1;
      const frequency=tuning[string]/ratio;
      const force=.681+.211*cos(i*3.771+j*.733);
      const z=strings.z+(3-string)*strings.step*.817;
      const x=-.581+1.162*(stop?ratio:.809);
      score.push({at:duration,z,x,stop,span,frequency,force,string});
      duration+=span;
    }
  }
  function qinAt(t,s={}){
    const lap=floor(t/duration),clock=t-lap*duration;
    const index=score.findLastIndex(note=>clock>=note.at);
    const note=score[index],next=score[(index+1)%score.length];
    const elapsed=clock-note.at,remain=note.span-elapsed;
    const a=min(1,max(0,1-remain/.279));
    const f=a*a*(3-2*a);
    const atRest=1-Math.exp(-max(0,min(elapsed,remain-.279))*1.79);
    const press=note.stop?.0004:.023;
    const lift=sin(PI*f);
    const r=1-Math.exp(-elapsed*9);
    const move=sin(PI*min(1,elapsed/.283));
    s.rx=pick+.016*move;
    s.lx=lerp(note.x,next.x,f);
    s.ry=strings.high+.001+.022*move+(1-f)*.019*r+.042*lift;
    s.ly=strings.high+lerp(press,next.stop?.0004:.023,f)+.029*lift+.007*atRest;
    s.rz=lerp(note.z,next.z,f)+.024*move;
    s.lz=lerp(note.z,next.z,f);
    s.elapsed=elapsed;
    s.frequency=note.frequency;
    s.force=note.force;
    s.string=note.string;
    s.id=lap*score.length+index;
    return s;
  }

  function perform(p,t,sound){
    const s=p.note??={};
    const old=s.id;
    qinAt(t,s);
    playStrings(p,t,s);
    // Play the note at the moving right hand in world space. On a seek,
    // a distant LOD change, or a resumed session do not replay old notes.
    if(sound&&s.id===old+1&&t>p.last&&t-p.last<.316&&s.elapsed<.229){
      const v=p.actor.position,yaw=p.actor.rotation.y;
      sound(v.x+pick*cos(yaw)+s.rz*sin(yaw),v.y+strings.high,
        v.z-pick*sin(yaw)+s.rz*cos(yaw),s.frequency,s.force);
    }
  }
  return {period:duration,count:score.length,sample:qinAt,perform};
}

export function playStrings(p,t,s){
  pose(p,t,0,0,.234+.038*sin(t*1.727),.193*sin(t*.772),.314+.079*sin(2.131*t),0);
  hold(p,0,s.lx,s.ly,s.lz,-1,0,0,null,-.819,-.916,left);
  hold(p,1,s.rx,s.ry,s.rz,1,0,0,null,-.817,-.941,right);
}

const cylinder=new T.CylinderGeometry(1,1,1,12);
export function qinBoard(m,z,h){
  const {box,part}=m;
  const color=0x341c16;
  for(const s of signs)box(ink,.516*s,h-.081,z,.138,.043,.135);
  // A dark lacquered soundboard with shoulders, two small waists,
  // thirteen inlaid position markers and seven separately spaced strings.
  const samples=[[-.647,.089],[-.587,.099],[-.531,.081],[-.483,.103],[-.398,.112],
    [-.322,.102],[.188,.082],[.228,.066],[.284,.069],[.328,.078],[.593,.065],[.638,.053]];
  for(let i=1;i<samples.length;i++){
    const [a,pa]=samples[i-1],[b,pb]=samples[i];
    box(color,(a+b)*.5,h-.046,z,b-a+.002,.073,pa+pb);
  }
  for(const s of signs)box(0x825d37,.581*s,h-.008,z,.029,.019,.167);
  for(let i=-3;i<=3;i++){
    const t=z+i*strings.step*.817;
    box(0xd0af75,0,h,t,1.23,.0017,.0018,METAL);
    part(cylinder,0x906c41,-.615,h-.077,t,.005,.052,.005);
  }
  for(const q of [1/8,1/6,1/5,1/4,1/3,2/5,1/2,3/5,2/3,3/4,4/5,5/6,7/8]){
    part(cylinder,0xd4c8a7,(q-.5)*1.143,h-.009,z+.066,.0047,.002,.0047,0,0,0,LIME);
  }
}
