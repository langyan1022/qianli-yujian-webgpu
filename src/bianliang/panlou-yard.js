import {half,signs} from '../world/landmark-joinery.js';
import {gardenBoundary} from './garden-boundary.js';
import {courtBed} from './courtyard-bed.js';
import {moonPassage} from './moon-passage.js';
import {arbor} from './wisteria.js';
import {poemGallery} from './poem-gallery.js';
import {place,hall} from './panlou-plan.js';

const base=hall.base+hall.yard;
const wall=25.969,back=-19.836,front=26.19;

// Keep both stairs, the canal-side towpath and the rear door connected
// to the street. The gaps in the east and west walls face the landings.
export function riverCourt(ctx,p){
  const {palaces:kit}=ctx;
  const market=p.id==='pan',garden=p.id==='peach';
  const fore=market?21.753:front;
  const beds=(u,v,kind,w,d,scale=1)=>{
    const {x,z}=place(p,u,v);
    courtBed(ctx,x,base,z,p.s?d:w,p.s?w:d,kind,Math.round(11*x+173*z),scale);
  };
  function screen(u,v,across,length,height){
    const {x,z}=place(p,u,v);
    gardenBoundary(kit,x,z,base,p.c?across:!across,length,height,true);
  }
  for(const s of signs){
    for(const [a,b] of [[back,4.947],[12.345,fore]]){
      screen(wall*s,(a+b)*.5,false,b-a,garden?2.641:2.966);
    }
    screen(s*(wall+3.433)*.5,back,true,wall-3.433,3.32);
    const aisle=12.345;
    if(market){
      // Food and flower sellers need room behind the parasols.
      beds(20.326*s,15.444,s>0?'apricot':'broadleaf',4.84,4.793,1.348);
      beds(19.164*s,24.971,'flowers',4.827,3.41);
    }else{
      const {x,z}=place(p,s*aisle,16.187);
      if(garden){
        const a=place(p,s*aisle,front),w=14.677;
        kit.landmark(a.x,base,a.z,p.yaw,8.366,'peach-moon-gate',()=>moonPassage(w));
        kit.landmark(x,base,z,p.yaw,8.795,'peach-walk',()=>arbor(13737+s*714));
        screen(s*(wall+aisle+w*.5)*.5,front,true,wall-aisle-w*.5,2.713);
        beds(s*19.956,21.917,'peach',4.876,4.866,1.437);
        beds(s*19.938,14.687,'rock',5.164,4.236,1.126);
        beds(s*5.912,10.831,'peach',3.721,4.662,1.176);
        beds(s*6.041,20.634,'flowers',3.61,4.123);
      }else{
        kit.landmark(x,base,z,p.yaw-s*half,10.486,'tune-walk',()=>poemGallery(p,s,ctx.settlementLight));
        beds(s*20.187,17.483,s>0?'ginkgo':'broadleaf',4.729,5.671,1.438);
        beds(s*20.211,24.231,'bamboo',4.833,3.294);
        beds(s*5.871,9.819,'flowers',3.673,3.64);
        beds(s*6.145,22.048,'rock',4.129,4.452,.975);
      }
    }
    beds(s*20.447,-13.03,garden?'peach':'ginkgo',3.874,4.766,1.169);
  }
}
