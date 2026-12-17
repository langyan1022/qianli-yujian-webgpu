import * as T from 'three/webgpu';
import {pose,dressForDistance} from '../world/citizen-pose.js';
import {liftCup} from '../world/travel-tea.js';
import {hold} from '../world/hand-prop.js';
import {indoorActor} from './indoor-cast.js';
import {dining,tables} from './wine-tables.js';
import {wineCourt as f} from './fanlou-plan.js';
import {playQin} from './wine-qin.js';

const {sin,cos,PI,abs,min,max}=Math;
const {smoothstep}=T.MathUtils;
const outfits=['reader','woman','elder-matron','woman-tan','commoner','copyist',
  'elder-woman','commoner','woman','reader','registrar','woman-tan'];
const finger=new T.Vector3(-.03165,.11623,-.07102);
const shortFinger=new T.Vector3(-.02915,.1072,-.06578);

export function placeCup(p,role,side){
  p.bones=p.rig.nodes;
  p.small=/woman|matron/.test(role);
  p.drink={guest:side,table:dining.table};
}

export function dine(p,t){
  const i=p.i,j=i>>1;
  const turn=t*(.932+.129*cos(j*17.33))+j*3.554;
  const local=turn%14.906;
  const listen=i%2?1:-1;
  const mood=sin(turn*.873)*listen;
  const raise=smoothstep(mood,.013,.752);
  const u=(local+(i%2)*7.453)%14.906;
  const sip=smoothstep(u,1.919,3.272)-smoothstep(u,4.151,5.477);
  const tilt=smoothstep(u,3.113,3.882)-smoothstep(u,3.933,4.766);
  const nod=.063+raise*.068*sin(turn*4.526)+.097*sip-.13*tilt;
  const look=.143*sin(t*.623+i)+(p.gaze??.416*listen)*(1-raise)*(1-sip);
  pose(p,t,0,0,.103+.127*raise+.053*sip,look,nod,0,0,0,0,0,0,sip);
  const talk=raise*(1-sip);
  const x=-.219+.083*talk*cos(t*2.086),y=dining.table+.003+talk*(.165+.046*sin(2.389*t));
  hold(p,1,x,y,.454+.052*talk,1,0,0,null,-.763,-.277,p.small?shortFinger:finger);
  liftCup(p.actor,p,p.drink,sip,tilt,t);
  p.sip=sip;
}

const stops=[-3.861,-2.84,1.178,5.534,6.658,5.534,1.178,-2.84];
const circuit=stops.map((z,i)=>{
  const next=stops[(i+1)%stops.length];
  // Both end turns go via the tables. Split the half-turn across
  // arrival and departure so the tray always moves at serving pace.
  const angle=PI*.5;
  const direction=i<4?0:PI;
  const wait=i%4===0?0:1.27+(i*1.868)%2.267;
  const walk=abs(next-z)/1.127+.48;
  return {z,next,angle,direction,wait,walk,length:wait+walk+1.768};
});
export const servicePeriod=circuit.reduce((sum,a)=>sum+a.length,0);
export function tableService(time,side,stride=1.38,r={}){
  let t=((time+(side>0?13.579:0))%servicePeriod+servicePeriod)%servicePeriod;
  let i=0,dist=0;
  while(i<circuit.length-1&&t>=circuit[i].length){
    const a=circuit[i++];
    t-=a.length;
    dist+=abs(a.next-a.z);
  }
  const {next,z,direction,wait,walk,angle}=circuit[i];
  const last=circuit[(i+circuit.length-1)%circuit.length].direction;
  const arrive=smoothstep(t,0,.884),leave=smoothstep(t,wait+.884,wait+1.768);
  const w=min(walk,max(0,t-wait-1.768)),e=.48;
  const tail=walk-w;
  const ease=(w<e?w*w/(2*e):tail<e?walk-e-tail*tail/(2*e):w-e*.5)/(walk-e);
  const yaw=last+(angle-last)*arrive+(direction-angle)*leave;
  r.walk=min(1,w/e,tail/e);
  r.turn=arrive+leave;
  r.pivot=sin(PI*r.turn)**2;
  r.greet=wait?sin(PI*max(0,min(1,(t-.884)/wait)))**2:0;
  r.x=f.x+side*(3.853+(i===2||i===6?.844:0)*(arrive-leave));
  r.z=f.z+z+(next-z)*ease;
  r.yaw=yaw*side;
  r.stride=(dist+abs(next-z)*ease)/stride%1;
  return r;
}

export function wineLife(root,inn,greeting,material,tray,serve){
  const cast=[],stats={guests:0,servers:0,playing:false},count=outfits.length;
  const floor=inn.position.y;
  let sound;
  function update(t,hour,cam,pack,actors,shade){
    stats.guests=stats.servers=0;
    stats.playing=false;
    const distance=(f.x-cam.x)**2+(f.z-cam.z)**2+((cam.y??5)-floor)**2;
    if(distance>58**2&&!cast.length)return;
    for(let i=0;i<count+3;i++){
      const serving=i>count,music=i===count;
      const evening=hour>=9.18&&hour<23.31;
      const full=evening&&(hour>=11.4&&hour<14.33||hour>17.15&&hour<22.61);
      const live=serving||music?evening:full||evening&&[1,2,3].includes(i>>1);
      let p=cast[i];
      if(distance>49**2||!live&&!(distance<18**2&&p?.actor.visible)){
        if(p)p.actor.visible=false;
        continue;
      }
      const role=music?'woman-tan':serving?(i%2?'laborer':'peasant-woman'):outfits[i];
      const side=i%2?1:-1;
      if(!p){
        p=indoorActor(i,role,pack['song-'+role],root,{name:music?'fanlou-qin':serving?'fanlou-server':'fanlou-diner',
          height:serving?0:dining.seat,front:music?.1925:.2565,geo:serving?tray:null,prop:'wine-tray',material,color:music?1:undefined});
        if(!p)continue;
        cast[i]=p;
        if(music){
          p.actor.position.set(f.x,floor+dining.dais,f.z+dining.stageZ);
        }else if(serving){
          p.route={};
          p.actor.userData.bearer=true;
          greeting.introduce(p,'server','樊樓');
        }else{
          const a=tables[i>>1];
          p.actor.position.set(f.x+a.x,floor,f.z+a.z+side*dining.space);
          p.actor.rotation.y=side<0?0:PI;
          placeCup(p,role,side);
          greeting.introduce(p,role.startsWith('elder')?'elder':'guest','樊樓');
        }
      }
      const {actor}=p;
      const show=!actor.visible;
      actor.visible=true;
      actors.push(actor);
      const refresh=show||t<p.last||t>p.last+.079||distance<26**2;
      if(serving){
        const r=tableService(t,side,pack[p.key].strideMeters,p.route);
        actor.position.set(r.x,floor,r.z);
        actor.rotation.y=r.yaw;
        stats.servers++;
      }else if(music)stats.playing=true;
      else stats.guests++;
      const d2=(actor.position.x-cam.x)**2+(actor.position.z-cam.z)**2+((cam.y??5)-floor)**2;
      dressForDistance(p,d2);
      p.skin.castShadow=d2<19**2;
      if(refresh){
        if(serving)serve(p,t,p.route);
        else if(music)playQin(p,t,show?null:sound);
        else dine(p,t);
        p.last=t;
      }
      shade?.person(actor.position.x,actor.position.y,actor.position.z,1);
    }
  }
  return {cast,stats,update,setSound:fn=>{sound=fn;}};
}
