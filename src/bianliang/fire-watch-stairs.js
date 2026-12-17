import {cedar,gum,oak,ink,brass,signs,STONE,METAL} from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp} from '../walkable-surfaces.js';
import {station as g,stepY,level,watchHeight as deck,tread,flights} from './fire-watch-plan.js';

const colours=[0x835334,0x805138,0x79492f,0x815236,0x774829];
const reach=5.41,width=1.973;

function landing(m,s,y){
  const d=reach-g.span,z=(reach+g.span)*.5*s;
  m.box(0x775033,0,y-.096,z,4.637,.192,d);
  m.solid(0,y-.212,z,4.634,.207,d,'landing');
  m.box(ink,0,y-.218,(g.span+.182)*s,4.798,.196,.224);
  for(const t of signs){
    m.box(gum,t*.911,y-.208,z,.126,.161,d);
    if(m.near)m.box(cedar,t*1.976,y-.253,z,.134,.193,d);
  }
}

function flight(m,run){
  const {x,dir,y,start}=run;
  const {box,strut}=m;
  const depth=g.span*2;
  if(!m.near){
    strut([x,y-.148,start],[x,y+level-.148,-start],width,.257,cedar);
    return;
  }
  for(let j=0;j<g.steps;j++){
    const lift=y+(j+1)*g.rise,z=start+dir*tread*(j+.5);
    box(colours[(j+run.i*3)%5],x,lift-.046,z,width,.092,tread+.014);
    box(gum,x,lift-g.rise*.5-.047,z-dir*tread*.42,width-.043,g.rise*.945,.052);
    box(oak,x,lift-.026,z-dir*tread*.509,width+.022,.054,.043);
  }
  for(const side of signs){
    const u=x+side*.947;
    strut([u,y-.182,start],[u,y+level-.182,-start],.186,.254,ink);
    const rail=(dy,w,h,tone)=>strut([u,y+dy,start],[u,y+level+dy,-start],w,h,tone);
    rail(.118,.132,.117,cedar);
    rail(.328,.079,.076,oak);
    rail(.964,.102,.102,cedar);
    for(let j=0;j<=g.steps;j++){
      const z=start+depth*(j/g.steps)*dir,h=y+j*g.rise;
      if(j===0||j%5===0||j===g.steps){
        box(gum,u,h+.473,z,.109,1.083,.102);
        box(ink,u,h+1.038,z,.152,.067,.156);
        box(brass,u,h+1.091,z,.077,.049,.087,METAL);
      }else{
        box(oak,u,h+.641,z,.043,.652,.052);
      }
    }
  }
  strut([x,y-.194,start],[x,y+level-.194,-start],.139,.19,gum);
}

export function stationStairs(m){
  // Wide, level turns on opposite ends. The two flights over a given
  // spot are separated by two full storeys and share their stringers.
  landing(m,-1,level);
  landing(m,1,2*level);
  landing(m,-1,3*level);
  for(const run of flights)flight(m,run);
  m.solid(0,0,0,.358,deck+.985,g.span*2+.104,'stair-rail');
  for(const s of signs){
    m.solid(s*2.062,0,0,.221,deck+(s===1?1.003:0),g.span*2+.124,'stair-edge');
  }
  // The space under the higher flight opens onto the yard as a
  // cupboard. A new arrival must not pass into the stairwell from here.
  m.solid(g.lane,0,0,2.117,level-.445,g.span*2-.025,'store-room');
  m.box(0x685344,g.lane,1.293,g.span-.183,2.018,2.586,.285,STONE);
  m.screen(g.lane,1.51,g.span-.055,1.598,1.629,0x92774c);
  m.box(0x554038,g.lane,2.49,g.span-.03,2.124,.262,.398);
}

export function registerStation(entry){
  registerWalkablePlatform(entry,{width:2*g.halfX,depth:2*g.halfZ,topY:0,baseY:-.61,exact:true});
  for(const run of flights){
    registerWalkableRamp(entry,{x:run.x,width:2*g.lane-.046,
      zStart:run.start,zEnd:run.end,yStart:run.y,yEnd:run.y+level,stepPad:0,
      treadHeight:(u,v)=>Math.abs(v)<=g.span+.001&&Math.abs(u-run.x)<=g.lane?stepY(run,v):null,
    });
  }
}
