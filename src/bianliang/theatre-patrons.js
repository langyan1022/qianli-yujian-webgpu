import * as T from 'three/webgpu';
import {sampleInHand} from '../world/street-goods.js';
import {pose,dressForDistance} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {indoorActor} from './indoor-cast.js';
import {teaPlaces} from './music-seats.js';
import {dining} from './wine-tables.js';
import {placeCup,dine} from './wine-life.js';
import {beatSeconds} from './water-dance.js';
import {gallery,musicCourt as court} from './music-plan.js';

const {PI,cos,sin,atan2}=Math;
const {smoothstep}=T.MathUtils;
const guests=['commoner','woman-tan','woman','reader','elder-woman','woman','woman-tan','copyist'];
const jobs=[];
for(const a of teaPlaces)for(const s of [-1,1]){
  jobs.push({x:a.x,y:a.y,z:a.z+s*dining.space,yaw:s<0?0:PI,
    role:guests[jobs.length],job:'shade',side:s});
}
for(const s of [-1,1]){
  for(const [i,z] of [-16.247,-11.123,-1.297,13.913,-15.271,1.627].entries()){
    const top=i>=4,fan=(i+(s>0?0:1))%2===0;
    const x=court.x+s*(gallery.axis-(top?3.694:4.45));
    const y=court.y+(top?gallery.upper:gallery.lower);
    jobs.push({x,y,z,yaw:atan2(court.x-x,court.stageZ-z),top,
      role:guests[(jobs.length+(s>0?3:5))%guests.length],fan,job:fan?'fan':'listener'});
  }
  for(const outer of [true,false]){
    jobs.push({x:court.x+s*(outer?6.89:5.276),y:court.y+(outer?.14:.26),
      z:outer?26.53:s<0?14.45:16.366,yaw:-s*(outer?.512:.594),
      role:outer?s>0?'woman':'woman-tan':s>0?'commoner':'reader',host:true,
      fan:outer,job:outer?'musicHost':'visiting'});
  }
}

function observe(p,t,job){
  const seed=p.i*2.413,cycle=t/beatSeconds;
  const beat=(cycle+seed*.0018)%32;
  const cheer=job.host?0:smoothstep(beat,28.57,29.14)-smoothstep(beat,31.581,31.987);
  const nod=.086+.058*sin(PI*cycle+.041*seed)+(job.top?.134:0);
  const gaze=.143*cos(.931*t+seed)+.097*sin(t*1.127+seed);
  pose(p,t,0,0,.026+.036*cheer,gaze,nod,0);
  if(p.prop){
    const breeze=.5+.5*sin(t*.935+seed);
    const pulse=sin(5.753*t+seed);
    const lift=.92+.29*breeze;
    const lean=.075+.394*pulse*breeze;
    hold(p,1,-.254+.049*sin(2.38*t+seed),lift,.337+.023*pulse,
      .17,1,lean,p.prop,.19,-.74);
    p.prop.rotateZ(.18+.189*sin(1.137*t+seed));
    return;
  }
  const clap=cos(2*PI*(beat-29.47));
  const span=T.MathUtils.lerp(.163+.019*sin(1.981*t+seed),.089-.062*clap,cheer);
  const h=.893+.026*sin(seed+.961*t)+.316*cheer;
  for(const s of [-1,1]){
    hold(p,s===1?0:1,s*span,h,.289+.113*cheer,
      0,1,.011+.15*cheer,null,-.067,-.839);
  }
}

export function theatrePatrons(root,greeting,material){
  const cast=[],stats={seated:0,gallery:0,hosting:0};
  const fan=sampleInHand('paper').rotateX(PI/2);
  const publicArea=new T.Group();
  publicArea.name='jiaofangsi-gallery-audience';
  root.add(publicArea);
  function update(t,hour,cam,pack,actors,shade){
    stats.seated=stats.gallery=stats.hosting=0;
    for(const [i,s] of jobs.entries()){
      const {x,y,z,yaw,host}=s,sitting=s.job==='shade';
      let p=cast[i];
      const d2=(cam.x-x)**2+(cam.z-z)**2+((cam.y??5)-y)**2;
      const full=hour>9.16&&hour<14.72||hour>16.37&&hour<22.511;
      const open=hour>(host?6.714:7.331)&&hour<(host?23.642:23.28);
      if(d2>72**2||!open||!host&&!full&&(sitting?i%4<2:i%2)&&!(p?.actor.visible&&d2<15**2)){
        if(p)p.actor.visible=false;
        continue;
      }
      if(!p){
        p=indoorActor(i,s.role,pack['song-'+s.role],publicArea,{
          name:sitting?'tea-listener':host?'music-reception':'gallery-listener',
          height:sitting?dining.seat:0,front:.2565,geo:s.fan?fan:null,material,prop:'painted-silk-fan',
        });
        if(!p)continue;
        cast[i]=p;
        p.actor.position.set(x,y,z);
        p.actor.rotation.y=yaw;
        if(sitting){
          p.gaze=s.side*Math.sign(x-court.x)*.863;
          placeCup(p,s.role,s.side);
        }
        greeting.introduce(p,s.job,host?'教坊司':sitting?'池畔茶席':'观舞廊');
      }
      const a=p.actor,refresh=!a.visible||d2<22**2||t<p.last||t>=p.last+(d2>39**2?.109:.046);
      a.visible=true;
      actors.push(a);
      if(sitting)stats.seated++;
      else if(host)stats.hosting++;
      else stats.gallery++;
      dressForDistance(p,d2);
      p.skin.castShadow=d2<23**2;
      if(refresh){
        if(sitting)dine(p,t);
        else observe(p,t,s);
        p.last=t;
      }
      shade?.person(x,y,z,1);
    }
  }
  return {cast,stats,update};
}
