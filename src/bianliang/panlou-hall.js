import {joinery,signs,half,PI,ink,gum,cedar,brass,METAL,PAINT}
  from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {distantDetails,skyline} from './distance-detail.js';
import {hippedRoof} from './palace-roofs.js';
import {nameBoard} from './palace-timber.js';
import {hang} from './music-gate.js';
import {stairsAt} from './fanlou-galleries.js';
import {bayEdges,partitions,colonnade} from './panlou-frame.js';
import {hall as g,lowerSteps,highSteps,place} from './panlou-plan.js';

import {boards,sideBridge} from './timber-balcony.js';

const {high,low,axis,upperX,upperZ,landingZ,rail,flightX}=g;

function lanternRoof(m,detail,site){
  // A shallow tiled roof surrounds the tall window band over the
  // market hall. Its ridge and upper lantern meet the same opening.
  const y=11.821,w=16.931,d=7.795,ht=1.821;
  hippedRoof(m,detail,y,33.491,20.758,2.053,site.roof,site.trim,w,d);
  const s=y+1.846;
  const {box}=m;
  box(ink,0,s+.684,0,w,ht,d);
  for(let i=0;i<4;i++){
    const side=i%2===1,angle=i*half;
    const length=side?d:w,depth=(side?w:d)*.5;
    const bays=side?3:7,b=length/bays;
    m.frame(depth*Math.sin(angle),s,depth*Math.cos(angle),angle);
    for(let j=0;j<bays;j++){
      m.screen(b*(j+.5)-length*.5,.867,.027,b-.178,1.131,0xbf8a4a);
      if(j>0)m.bracket(b*j-length*.5,1.601,.062,site.red,site.trim);
    }
    box(site.pillar,0,ht-.294,.039,length+.41,.267,.36);
    box(brass,0,ht-.342,.225,length+.37,.035,.029,METAL);
  }
  m.reset();
  hippedRoof(m,detail,s+ht,21.282,12.22,3.669,site.roof,site.trim);
  m.solid(0,y-.322,0,33.23,2.206,20.611,'roof');
  m.solid(0,s-.076,0,21.234,5.462,11.976,'roof');
}

function ceilings(m,site,upper){
  const y=upper?11.674:5.652,w=upper?upperX:g.halfX,d=upper?upperZ:g.halfZ;
  const {box}=m,edges=bayEdges(w-.359,upper);
  box(ink,0,y-.026,0,2*w-.275,.147,2*d-.291);
  if(!m.near)return;
  for(let i=0;i<edges.length-1;i++){
    const step=edges[i+1]-edges[i],x=edges[i]+step*.5;
    for(let j=-1;j<=1;j++){
      const v=j*(d-.376)*2/3;
      box(0x754628,x,y-.142,v,step-.181,.107,(d-.358)*2/3-.162);
      for(const s of signs){
        box(cedar,x+s*step*.226,y-.213,v,.083,.115,(d-.358)*2/3-.145);
        box(site.trim,x,y-.207,v+s*d*.294,step-.146,.116,.151,PAINT);
      }
      if(j===0&&i%2===0)hang(m,x,y-.172,v,.273,.846);
    }
    box(gum,x-step*.5,y-.258,0,.235,.409,2*d-.237);
  }
  box(gum,edges.at(-1),y-.258,0,.235,.409,2*d-.237);
  for(const f of signs)box(site.pillar,0,y-.265,f*d*.321,w*2-.213,.372,.264,PAINT);
  m.solid(0,y-.429,0,2*w,.528,2*d,'ceiling');
}

function frame(site,detail,near=true){
  const m=joinery(near),plan={label:site.label,d:0,red:site.pillar};
  m.dais(0,low,0,g.halfX*2,g.halfZ*2);
  m.solid(0,-.097,0,g.halfX*2-.114,low+.097,g.halfZ*2-.073,'panlou-base');
  for(const upper of [false,true]){
    for(let side=0;side<4;side++){
      partitions(m,site,side,upper);
      colonnade(m,detail,site,side,upper);
    }
    ceilings(m,site,upper);
  }
  boards(m,0,0,upperX*2,upperZ*2,high);
  for(const s of signs)sideBridge(m,s,site,g);
  hippedRoof(m,detail,5.762,34.736,20.811,.486,site.roof,site.trim,28.727,15.516);
  m.box(ink,0,5.713,0,g.halfX*2+.338,.312,g.halfZ*2+.336);
  if(site.id==='pan')lanternRoof(m,detail,site);
  else if(site.id==='peach'){
    m.roof(0,11.803,0,32.842,20.014,4.268,{tone:site.roof,trim:site.trim});
  }else{
    hippedRoof(m,detail,11.786,34.201,20.998,4.856,site.roof,site.trim);
    m.solid(0,11.486,0,34.044,4.959,20.837,'roof');
  }
  nameBoard(m,plan,0,4.383,g.halfZ+.337,site.id==='tune'?4.388:3.637,1.326);
  return {geometry:m.finish(),site:m.site,plan};
}

export function riverHall(kit,site){
  const {x,z}=place(site,0,axis);
  const entry=kit.landmark(x,g.base,z,site.yaw,24,'river-house-'+site.id,detail=>frame(site,detail));
  skyline(entry.geometry,387,()=>frame(site,distantDetails,false).geometry);
  registerWalkablePlatform(entry,{width:g.halfX*2,depth:g.halfZ*2,topY:low,baseY:-.074,exact:true});
  const stair=(u,v,yaw,flight,width,wood=false)=>{
    const at=place(site,u,axis+v);
    stairsAt(kit,at.x,at.z,site.yaw+yaw,flight,width,wood);
  };
  stair(0,g.halfZ,0,lowerSteps,5.296);
  stair(0,-g.halfZ,PI,lowerSteps,4.174);
  for(const s of signs){
    stair(s*9.346,g.halfZ,0,lowerSteps,4.184);
    stair(s*flightX,landingZ,0,highSteps,2*rail,true);
  }
}
