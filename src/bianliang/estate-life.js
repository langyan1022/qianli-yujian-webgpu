import * as T from 'three/webgpu';
import {dressForDistance} from '../world/citizen-pose.js';
import {indoorActor} from './indoor-cast.js';
import {atEstate,residence,homePlaces,homeFrame} from './estate-plan.js';
import {deskOffset} from './manuscript.js';
import {dining} from './wine-tables.js';
import {placeCup,dine} from './wine-life.js';
import {threadNeedle,embroider} from './embroider.js';

const {sin,cos,PI}=Math;
const guests=['reader','elder-matron','woman-tan','copyist','commoner','woman','elder-woman'];

function jobs(site){
  const list=[];
  const {tea,writing,stitches,steward}=homePlaces(site);
  function mark(spot,offset,job,role,height,start,end){
    const [u,floor,v,yaw=0]=spot;
    const loc=atEstate(site,u,v);
    const x=loc.x-offset*sin(yaw),z=loc.z-offset*cos(yaw);
    list.push({x,y:residence.base+floor,z,yaw,job,role,height,start,end});
  }
  for(const [j,spot] of tea.entries()){
    const start=[6.512,9.176,7.134][j]+.234*site.variant;
    const end=[20.039,21.723,18.961][j]-.27*site.style;
    for(const s of [-1,1]){
      const role=guests[(site.i*2+j*3+1+s)%guests.length];
      mark([...spot,s>0?PI:0],dining.space,'host',role,dining.seat,start,end);
    }
  }
  mark(steward,deskOffset,'callingCard','registrar',.525,5.288,21.107);
  mark(writing[0],deskOffset,'author',site.style===1?'copyist':'reader',.525,7.551,22.563);
  mark(stitches,homeFrame.offset,'embroiderer',site.side>0?'woman-tan':'woman',homeFrame.seat,6.421,19.743);
  return list;
}

export function estateLife(parent,properties,greeting,material,brush,write){
  const root=new T.Group();
  root.name='estate-residents';
  parent.add(root);
  const homes=properties.map(site=>({site,jobs:jobs(site),cast:[]}));
  const stats={tea:0,letters:0,needle:0};
  const visible=(site,cam)=>(site.x-cam.x)**2+(site.z-cam.z)**2<96**2;
  function reset(){
    stats.tea=stats.letters=stats.needle=0;
    root.visible=false;
  }
  function retire(home){
    if(home.present)for(const p of home.cast)if(p)p.actor.visible=false;
    home.present=false;
  }
  function clear(){
    reset();
    for(const home of homes)retire(home);
  }
  function place(home,mark,i,pack){
    const {site}=home;
    const {x,y,z,yaw,job,role,height}=mark;
    const tea=job==='host',silk=job==='embroiderer';
    const p=indoorActor(i+site.i*12,role,pack['song-'+role],root,{
      name:'estate-'+job,height,material,front:tea?.2565:silk?.182:undefined,
      geo:tea||silk?null:brush,prop:'writing-brush',
    });
    if(!p)return;
    p.actor.visible=false;
    p.actor.position.set(x,y,z);
    p.actor.rotation.y=yaw;
    if(tea){
      const side=i%2?1:-1;
      placeCup(p,role,side);
      p.gaze=(site.variant===1?.346:.23)*side;
    }else{
      if(silk)threadNeedle(p,site.style);
      p.actor.userData.clearance=[[0,.284,.247]];
    }
    greeting.introduce(p,job,job==='host'?site.hall:job==='callingCard'?site.label:site.library);
    home.cast[i]=p;
    return p;
  }
  function update(t,hour,cam,pack,actors,shade){
    if(!cam)return clear();
    reset();
    for(const home of homes){
      const {site,jobs,cast}=home;
      if(!visible(site,cam)){
        retire(home);
        continue;
      }
      root.visible=home.present=true;
      for(let i=0;i<jobs.length;i++){
        const mark=jobs[i],{x,y,z,yaw,job,start,end}=mark;
        const d2=(cam.x-x)**2+(cam.z-z)**2+((cam.y??5)-y)**2;
        let p=cast[i];
        if(d2>48**2||!(hour>=start&&hour<end)&&!(p?.actor.visible&&d2<13**2)){
          if(p)p.actor.visible=false;
          continue;
        }
        p??=place(home,mark,i,pack);
        if(!p)continue;
        const tea=job==='host',silk=job==='embroiderer';
        const {actor}=p;
        if(d2<21**2||!actor.visible||p.reply||t<p.last||t-p.last>.084){
          if(silk)embroider(p,t,d2<13**2);
          else if(tea)dine(p,t+.47*site.i);
          else write(p,t);
          p.last=t;
        }
        actor.visible=true;
        p.skin.castShadow=d2<21**2;
        if(p.prop)p.prop.castShadow=d2<13**2;
        dressForDistance(p,d2);
        actors.push(actor);
        stats[silk?'needle':tea?'tea':'letters']++;
        shade?.add(x+.299*sin(yaw),y,z+.299*cos(yaw),.744,.59);
      }
    }
  }
  return {root,homes,stats,near:cam=>!!cam&&homes.some(h=>visible(h.site,cam)),clear,update};
}
