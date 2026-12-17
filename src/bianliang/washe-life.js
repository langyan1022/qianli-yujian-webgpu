import * as T from 'three/webgpu';
import {loadRealSongHumanPack} from '../instanced-morph-pipeline.js';
import {pose,dressForDistance} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {sampleInHand} from '../world/street-goods.js';
import {indoorActor} from './indoor-cast.js';
import {dining} from './wine-tables.js';
import {placeCup,dine} from './wine-life.js';
import {beat} from './ball-cascade.js';
import {stageCues,clapPhase} from './washe-rhythm.js';
import {passing} from './washe-cascade.js';
import {marionettes} from './washe-strings.js';
import {shadowPlay} from './washe-shadow.js';
import {openAt,court,benchH,seatMarks,boxSeats,playerLine,stageY,floorY} from './washe-plan.js';

const {PI,sin,cos}=Math;
const roles=['copyist','commoner','elder-woman','woman','laborer','woman-tan','reader',
  'peasant-woman','woman','commoner','woman-tan','reader','elder-matron'];
const jobs=[];
for(const {x,z,row,side} of seatMarks){
  for(const seat of [-1,0,1]){
    const u=x+seat*1.541;
    jobs.push({x:u,z,row,height:benchH+.008,yaw:PI,gaze:Math.atan2(u,z+7.21),
      group:'bench',role:roles[(jobs.length+row*3+(side<0?7:5))%roles.length]});
  }
}
for(const side of [-1,1]){
  for(const z of boxSeats)for(const f of [-1,1]){
    jobs.push({x:side*court.wing,z:z+f*dining.space,height:dining.seat,yaw:f<0?0:PI,
      group:'tea',side:f,gaze:side*f*.916,role:roles[(jobs.length*3)%roles.length]});
  }
  jobs.push({x:side*6.727,z:22.735,yaw:-side*.481,group:'host',fan:true,
    role:side<0?'commoner':'woman-tan'});
  jobs.push({x:side*8.298,z:13.151,yaw:PI+side*.435,group:'host',fan:true,
    role:side<0?'reader':'woman'});
}

function listen(p,t,mark,applause,emit){
  const k=.367+p.i*1.496;
  const y=mark.height+.633;
  const look=mark.gaze*.79+.131*cos(1.371*t+k);
  const lean=.094+.044*sin(1.47*t+k)-.081*applause;
  pose(p,t,0,0,lean,look,-.123+.063*cos(1.613*t+k),0);
  const clap=clapPhase(p,t,applause,emit);
  const lift=.376*applause+.025*sin(k+t*1.326);
  const span=.154+applause*(-.059-.061*clap);
  for(let j=0;j<2;j++){
    const side=j?-1:1;
    hold(p,j,side*span,y-.304+lift,.372+.053*applause,
      0,1,.217,null,-.381,-.727);
  }
}

function host(p,t){
  const a=p.i*1.601+.823*t;
  pose(p,t,0,0,.021+.036*sin(a),sin(a)*.466,.064-.058*cos(2*a),0);
  hold(p,1,-.277,1.136+.181*cos(a),.365,.062,1,.137+.363*cos(4.179*t+a),p.prop,.093);
  p.prop.rotateZ(.078-.234*sin(a));
}

function audience(root,greeting,material){
  // One set of seated rigs serves all three sites. Marks remain in
  // world space so proximity prompts and hero avoidance use true feet.
  const guests=[],fan=sampleInHand('paper').rotateX(PI/2);
  function update(site,t,hour,cam,pack,actors,shade,stats,applause,open,emit){
    const full=hour>9.174&&hour<13.249||hour>16.4&&hour<22.273;
    for(const [i,mark] of jobs.entries()){
      const x=site.x+mark.x,z=site.z+mark.z,y=floorY;
      const d2=(x-cam.x)**2+(z-cam.z)**2+((cam.y??6)-y)**2;
      let p=guests[i];
      const vacant=mark.group!=='host'&&((i*7+site.x)%13===0||!full&&i%3);
      if(!open||d2>57**2||vacant&&!(p?.site===site&&p.actor.visible&&d2<13**2)){
        if(p)p.actor.visible=false;
        continue;
      }
      if(!p){
        p=indoorActor(i,mark.role,pack['song-'+mark.role],root,{
          name:'washe-'+mark.group,height:mark.height,front:mark.height ? .2565:0,
          geo:mark.fan?fan:null,material,prop:'silk-fan',
        });
        if(!p)continue;
        guests[i]=p;
        p.actor.rotation.y=mark.yaw;
        if(mark.group==='tea'){
          p.gaze=mark.gaze;
          placeCup(p,mark.role,mark.side);
        }else if(mark.group==='bench'){
          p.actor.userData.clearance=[[0,.354,.292]];
        }
      }
      if(p.site!==site){
        p.site=site;
        p.reply=null;p.last=-Infinity;
        p.actor.position.set(x,y,z);
        greeting.introduce(p,site.kind,site.name);
      }
      const a=p.actor;
      if(!a.visible||d2<19**2||p.reply||t<p.last||t-p.last>(d2<31**2?.052:.112)){
        if(mark.group==='tea')dine(p,t);
        else if(mark.fan)host(p,t);
        else listen(p,t,mark,i%5?applause:0,emit);
        p.last=t;
      }
      a.visible=true;
      actors.push(a);
      stats[mark.group]++;
      dressForDistance(p,d2);
      p.skin.castShadow=d2<23**2;
      if(shade){
        if(mark.fan)shade.person(x,y,z);
        else shade.add(x,y,z+.361*cos(mark.yaw),.744,.597);
      }
    }
  }
  return {guests,update};
}

const program={cascade:passing,strings:marionettes,shadow:shadowPlay};
const manifest='./assets/humans/washe/manifest.json';


export function washeLife(parent,sites,greeting,material,humanPack){
  const shows=new Map(),root=new T.Group();
  root.name='washe-life';
  parent.add(root);
  const seats=audience(root,greeting,material);
  let load=!humanPack&&typeof document!=='undefined',current,emit;
  const stats={bench:0,tea:0,host:0,players:0};
  function near(cam){
    return cam&&sites.find(s=>(s.x-cam.x)**2+(s.z-cam.z)**2<102**2);
  }
  function update(t,hour,cam,pack,actors,shade){
    stats.bench=stats.tea=stats.host=stats.players=0;
    const site=near(cam);
    if(current&&current.site!==site){
      current.layer.visible=false;
      current.last=-Infinity;
      current=null;
    }
    root.visible=!!site;
    if(!site)return;
    if(load){
      load=false;
      loadRealSongHumanPack({manifestUrl:manifest,onBatch:batch=>Object.assign(pack,batch)});
    }
    const active=openAt(site,hour);
    const dist=(site.x-cam.x)**2+(site.z+playerLine-cam.z)**2+((cam.y??6)-stageY)**2;
    const start=program[site.kind];
    let cheer=0;
    if(active&&start&&dist<73**2){
      if(!current){
        if(!shows.has(site)){
          const layer=new T.Group();
          layer.name='washe-'+site.kind;
          root.add(layer);
          shows.set(site,{layer,site,act:start(layer,site),cast:[],last:-Infinity});
        }
        current=shows.get(site);
      }
      const {layer,act,cast}=current;
      for(const [j,mark] of act.roles.entries()){
        if(cast[j])continue;
        const p=indoorActor(j,mark.role,pack['song-'+mark.role],layer,{
          name:'washe-performer',tintStrength:.051,
        });
        if(!p)break;
        cast[j]=p;
        p.actor.position.set(site.x+mark.x,stageY,site.z+mark.z);
        p.actor.rotation.y=mark.yaw??0;
        p.actor.userData.clearance=mark.clearance;
      }
      if(cast.length===act.roles.length){
        layer.visible=true;
        for(const p of cast){
          actors.push(p.actor);
          p.skin.castShadow=dist<34**2;
          dressForDistance(p,dist*.516);
          const {x,z}=p.actor.position;
          shade?.person(x,stageY,z);
        }
        stats.players=cast.length;
        if(dist<43**2||t-current.last>.041||t<current.last){
          if(dist<45**2)stageCues(site,current.last,t,emit);
          act.update(t,cast,shade);
          current.last=t;
        }
        const part=(t/beat)%8;
        cheer=act.applause?.(t)??(T.MathUtils.smoothstep(part,5.434,6.123)-T.MathUtils.smoothstep(part,7.579,7.999));
      }else layer.visible=false;
    }else if(current){
      current.layer.visible=false;
      current.last=-Infinity;
    }
    seats.update(site,t,hour,cam,pack,actors,shade,stats,cheer,active,emit);
  }
  return {near,stats,shows,seats,update,setSound(fn){emit=fn;}};
}
