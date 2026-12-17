import * as T from 'three/webgpu';
import {dressForDistance} from '../world/citizen-pose.js';
import {clothDeliveries} from './dye-delivery.js';
import {indoorActor} from './indoor-cast.js';
import {atDyer,dyeCourt as g,vats,looms} from './dye-plan.js';
import {vatReach} from './dye-tools.js';
import {dyeStick,dipSilk} from './dip-silk.js';
import {loomSeat,seatAdvance} from './loom-frame.js';
import {throwShuttle} from './weave.js';
import {sales} from './dye-store.js';
import {swatch,displaySilk} from './cloth-merchant.js';
import {placeCup,dine} from './wine-life.js';
import {dining} from './wine-tables.js';
import {breaks} from './dyer-receiving.js';

const west=-Math.PI/2;
function workPlaces(){
  const jobs=[];
  for(const [j,vat] of vats.entries())if(vat.worker){
    jobs.push({...atDyer(vat.u+vatReach,vat.v),j,yaw:west,job:'dyer',role:j===1?'peasant-woman':'laborer',
      start:j===1?6.23:5.612,end:j===1?17.71:18.269});
  }
  for(const [j,mark] of looms.entries()){
    jobs.push({...atDyer(mark.u,mark.v+seatAdvance),j,yaw:0,job:'weaver',role:j?'woman-tan':'woman',
      start:j?6.034:7.441,end:j?18.891:20.229});
  }
  for(const [j,v] of sales.entries()){
    jobs.push({...atDyer(22.513,v),j,yaw:west,job:'silk',role:['elder-woman','commoner','woman'][j],
      start:6.473+j*.517,end:20.58-j*.63});
  }
  for(const [j,{u,v}] of breaks.entries())for(const s of [-1,1]){
    const role=(j?['elder-matron','woman-tan']:['laborer','commoner'])[s>0?1:0];
    jobs.push({...atDyer(u+s*dining.space,v),j,yaw:s*west,job:'silkTea',role,
      start:j?9.319:7.614,end:j?19.943:16.881});
  }
  return jobs;
}

export function dyerLife(parent,kit,greeting){
  const root=new T.Group(),jobs=workPlaces(),cast=[];
  root.name='silk-trade';
  root.visible=false;parent.add(root);
  const deliveries=clothDeliveries(root);
  const near=cam=>!!cam&&(cam.x-g.x)**2+(cam.z-g.z)**2<83**2;
  function retire(p,mark){
    if(!p?.actor.visible)return;
    p.actor.visible=false;
    if(mark.job==='dyer')kit.stir(mark.j);
    if(mark.job==='weaver')kit.machines[mark.j].set(0);
  }
  function clear(){
    if(!root.visible)return;
    root.visible=false;
    deliveries.clear();
    for(let i=0;i<cast.length;i++)retire(cast[i],jobs[i]);
  }
  function hire(i,pack){
    const {job,j,role,x,y,z,yaw}=jobs[i];
    const loom=job==='weaver',tea=job==='silkTea';
    const p=indoorActor(i,role,pack['song-'+role],root,{
      name:'silk-'+job,height:loom?loomSeat:tea?dining.seat:0,front:loom?.179:tea?.2565:0,
    });
    if(!p)return;
    p.actor.position.set(x,y,z);p.actor.rotation.y=yaw;
    p.actor.visible=false;
    if(job==='dyer'){
      dyeStick(p,kit.silk,vats[j].dye,(dx,dz,t)=>kit.stir(j,dx,dz,t));
    }else if(job==='silk')swatch(p,kit.silk,j+1);
    if(tea)placeCup(p,role,yaw===west?1:-1);
    greeting.introduce(p,job,loom?'织云堂':job==='silk'?'彩帛铺':'瑞锦染坊');
    return cast[i]=p;
  }
  function update(t,hour,cam,pack,actors,shade,hero){
    if(!near(cam))return clear();
    root.visible=true;
    deliveries.update(t,hour,cam,hero,pack,actors,shade);
    for(let i=0;i<jobs.length;i++){
      const mark=jobs[i],{x,y,z,job,j,start,end}=mark;
      const d2=(cam.x-x)**2+((cam.y??5)-y)**2+(cam.z-z)**2;
      const live=hour>=start&&hour<end;
      let p=cast[i];
      if(d2>49**2||!live&&!(p?.actor.visible&&d2<14**2)){
        retire(p,mark);
        continue;
      }
      p??=hire(i,pack);
      if(!p)continue;
      if(!p.actor.visible||p.reply||t<p.last||d2<20**2||t-p.last>.081){
        if(job==='dyer'){
          const close=d2<19**2;
          dipSilk(p,t,close);
          if(!close)kit.stir(j);
        }else if(job==='weaver')throwShuttle(p,t+(j?1.056:0),kit.machines[j]);
        else if(job==='silkTea')dine(p,t);
        else displaySilk(p,t);
        p.last=t;
      }
      p.actor.visible=true;
      p.skin.castShadow=d2<23**2;
      dressForDistance(p,d2);
      actors.push(p.actor);
      shade?.add(x,y,z+(job==='weaver'?.329:0),.651,.636);
    }
  }
  return {root,cast,jobs,deliveries,clear,near,update};
}
