import * as T from 'three/webgpu';
import {pose,dressForDistance} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {indoorActor} from './indoor-cast.js';
import {placeCup,dine} from './wine-life.js';
import {dining} from './wine-tables.js';
import {deskOffset} from './manuscript.js';
import {musicOrchestra} from './music-orchestra.js';
import {riverTrio,riverParts,riverPeriod} from './river-score.js';
import {hairpin,bench,stallDepth} from './panlou-jewellery.js';
import {place,hall as g,suites,houseOpen} from './panlou-plan.js';

const {sin,cos,PI}=Math;
const {smoothstep}=T.MathUtils;
const roles=['reader','woman','woman-tan','commoner','copyist','elder-woman',
  'elder-matron','woman','commoner','woman-tan','reader','laborer'];
const grip=new T.Vector3(0,.074,-.059);
const finger=new T.Vector3(.032,.104,-.062);

function display(p,t){
  const u=t%10.824;
  const up=smoothstep(u,1.441,3.358)-smoothstep(u,7.821,9.731);
  const turn=cos(t*1.782);
  const x=-.136+.023*turn+.118*up,y=.994+.183*up,z=.459+.037*up;
  pose(p,t,0,0,.171-.106*up,.067-.163*up+.082*cos(t*2),.422-.363*up,0);
  hold(p,1,x,y,z,.563+.274*turn,.301+.797*up,.913-.608*up,
    p.prop,-.259,-.813,grip);
  hold(p,0,.261+.023*sin(t),.977+.058*up,.468,.94,.018,-.141,null,-.242,-.685,finger);
}

function marks(site){
  const plan=suites[site.id],jobs=[];
  for(const [tables,level] of [[plan.tea,g.low],[plan.upper,g.high]]){
    for(const [u,v] of tables){
      for(const f of [-1,1]){
        const a=place(site,u,g.axis+v+f*dining.space);
        const k=jobs.length;
        jobs.push({...a,y:g.base+level,level,height:dining.seat,front:.2565,
          yaw:site.yaw+(f>0?PI:0),side:f,kind:'tea',role:roles[(k*5+Math.round(site.z))%roles.length]});
      }
    }
  }
  function trade(key,offset,role,height){
    const [u,v]=plan[key];
    jobs.push({...place(site,u,g.axis+v-offset),y:g.base+g.low,yaw:site.yaw,
      level:g.low,kind:key,role,height});
  }
  trade('desk',deskOffset,site.id==='peach'?'reader':'copyist',.525);
  if(plan.counter)trade('counter',stallDepth,'woman-tan',bench);
  return jobs;
}

export function riverHouseLife(parent,houses,greeting,material,brush,write){
  const root=new T.Group();
  root.name='river-house-life';
  parent.add(root);
  const lists=houses.map(s=>({site:s,jobs:marks(s),cast:[]}));
  const stats={upper:0,lower:0,players:0};
  const trio=musicOrchestra(root,riverTrio,riverParts,riverPeriod);
  const prop=hairpin();
  function near(cam){
    return !!cam&&houses.some(s=>(s.x-cam.x)**2+(s.z-cam.z)**2<90**2);
  }
  function clear(){
    stats.upper=stats.lower=stats.players=0;
    root.visible=false;
    trio.stats.players=0;
  }
  function update(t,hour,cam,pack,actors,shade){
    clear();
    if(!near(cam))return;
    root.visible=true;
    trio.update(t,hour,cam,pack,actors,shade);
    stats.players=trio.stats.players;
    for(const {site,jobs,cast} of lists){
      const active=houseOpen(site,hour);
      const full=hour>=9.21&&hour<=13.718||hour>=17.33&&hour<21.83;
      for(const [i,mark] of jobs.entries()){
        const {role,x,y,z,kind,height,level,front}=mark;
        const d2=(x-cam.x)**2+(z-cam.z)**2+((cam.y??5)-y)**2;
        let p=cast[i];
        if(d2>56**2||!active||!full&&kind==='tea'&&i%3===0&&!(p?.actor.visible&&d2<15**2)){
          if(p)p.actor.visible=false;
          continue;
        }
        if(!p){
          p=indoorActor(i,role,pack['song-'+role],root,{
            name:'panlou-'+kind,height,front,material,
            geo:kind==='desk'?brush:kind==='counter'?prop:null,
            prop:kind==='desk'?'writing-brush':'coral-hairpin',
          });
          if(!p)continue;
          p.actor.position.set(x,y,z);
          p.actor.rotation.y=mark.yaw;
          if(kind==='tea'){
            p.gaze=site.id==='tune'&&level===g.high?.827*mark.side:.413*mark.side;
            placeCup(p,role,mark.side);
          }else p.actor.userData.clearance=[[0,.356,.271]];
          greeting.introduce(p,kind==='counter'?'jeweller':site.id,site.name);
          cast[i]=p;
        }
        stats[level===g.high?'upper':'lower']++;
        const {actor:a}=p;
        if(d2<23**2||p.reply||!a.visible||t<p.last||t-p.last>.076){
          if(kind==='tea')dine(p,t+i*.953);
          if(kind==='desk')write(p,t);
          if(kind==='counter')display(p,t);
          p.last=t;
        }
        a.visible=true;
        actors.push(a);
        p.skin.castShadow=d2<22**2;
        if(p.prop)p.prop.castShadow=d2<16**2;
        dressForDistance(p,d2);
        shade?.add(x+.303*sin(mark.yaw),y,z+.303*cos(mark.yaw),.785,.614);
      }
    }
  }
  return {root,lists,stats,trio,near,clear,update};
}
