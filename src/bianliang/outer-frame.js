import {PI,ink,brass,gum,oak,signs,STONE,PAINT,LIME,CLOTH} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {workshop} from './workshop.js';
import {gardenBoundary} from './garden-boundary.js';
import {passage,plaque,chamber,verandah} from './estate-joinery.js';
import {hang} from './music-gate.js';
import {stairCuts} from './fanlou-plan.js';
import {stairsAt} from './fanlou-galleries.js';
import {yard as k,gardenPoint} from './outer-plan.js';
import {fitGardenHall,gardenRegister} from './outer-furnish.js';

const {y:base,path,terrace,landing,axis}=k;
const halfSpan=11.424;
const steps={...stairCuts(terrace,path,2,k.stair),base,yard:path,name:'garden-hall-steps'};

function openGate(m,detail,p){
  const plan={label:p.label,d:0,red:p.red},h=p.id==='ruisheng'?4.453:4.859;
  const {box}=m;
  // The open door leaves fold inwards into a deeper sheltered passage.
  m.frame(0,path,.149);
  passage(m,p,5.278,h-.136);
  m.reset();
  for(const s of signs){
    const x=s*4.647;
    box(0x837560,x,.393,0,3.918,.822,.692,STONE);
    box(0xa99a83,x,.833,0,3.963,.194,.787,STONE);
    box(p.wall,x,1.137,0,3.846,.539,.527,LIME);
    box(p.wall,x,h-.796,0,3.842,1.688,.527,LIME);
    const cap=h-1.632;
    m.screen(x,(cap+1.387)*.5,0,3.831,cap-1.387,0xa18a5d);
    m.solid(x,0,0,3.94,h,.697,'garden-gate-side');
    m.post(s*6.527,0,path,h,.233,p.wood);
    for(const t of signs){
      box(p.wood,x,cap,t*.206,3.847,.211,.274);
      box(gum,x,1.412,t*.209,3.849,.157,.288);
      if(!m.near)continue;
      for(let j=-3;j<=3;j++)box(p.wood,x+j*.493,(cap+1.409)*.5,t*.128,.078,cap-1.369,.087);
      for(const v of [cap+.28,cap+.51])box(p.trim,x,v,.283*t,3.738,.116,.117,PAINT);
    }
  }
  verandah(m,detail,p,path,6.513,2.37,h,3,{lamps:true});
  m.roof(0,h+path+.258,0,16.621,8.127,p.id==='yujin'?3.241:2.944,
    {gable:p.id!=='yujin',tone:p.roof,trim:p.trim});
  box(ink,0,h-.449,2.468,3.776,1.209,.211);
  plaque(m,plan,h-.449,2.634,3.358,.916);
  return plan;
}

export function gardenEnclosure(kit,p){
  const {gate:g,halfW:w,halfD:d}=k;
  function wall(u,v,horizontal,length,h){
    const {x,z}=gardenPoint(p,u,v);
    gardenBoundary(kit,x,z,base,horizontal,length,h,true);
  }
  const h=p.id==='ruisheng'?2.688:3.034;
  wall(0,-d,true,w*2,h);
  for(const s of signs){
    wall(s*w,(g-d)*.5,false,g+d,h);
    wall(s*(w+6.693)*.5,g,true,w-6.693,h);
  }
  workshop(kit,p.id+'-gate',{...gardenPoint(p,0,g),y:base},p.yaw,
    (m,detail)=>openGate(m,detail,p));
}

function shades(m,p,y,h){
  const {box}=m;
  for(const s of signs)for(let i=0;i<2;i++){
    const x=s*(i+1)*4.242,a=y+h-.513;
    const z=5.567,b=.806+(s+i+1)*.363;
    box(0xb99a61,x,a-b*.5,z,3.391,b,.028,CLOTH);
    box(ink,x,a-b,z,3.433,.063,.079);
    if(!m.near)continue;
    for(let j=.092;j<b;j+=.064)box(0x826939,x,a-j,z+.017,3.391,.012,.016);
    for(const s of signs){
      box(p.trim,x+s*1.365,a-b*.5,z+.044,.064,b+.035,.035,PAINT);
      box(brass,x+s*1.365,a-b,z+.055,.092,.065,.057,PAINT);
    }
  }
}

function timberHall(m,detail,p){
  const plan={label:p.room,d:0,red:p.red};
  const y=terrace,high=p.id==='yujin',rural=p.id==='ruisheng';
  const h=high?5.317:rural?4.176:4.683;
  m.dais(0,y,0,halfSpan*2,landing*2,rural?0x897c68:0x9f9481);
  m.solid(0,-.163,0,2*halfSpan-.086,y+.163,2*landing-.086,'garden-plinth');
  verandah(m,detail,p,y,10.676,5.561,h,5);
  if(!high)chamber(m,p,y,8.115,3.556,h,5,rural?0:2);
  else{
    // Long sightline across both ponds. Only the two end bays are screened.
    for(const s of signs){
      m.frame(s*10.664,y,0,s*PI/2);
      for(const a of signs){
        m.screen(a*3.702,2.364,0,3.533,3.013,0xae925e);
        m.box(p.wall,a*3.702,.436,0,3.576,.872,.172,LIME);
        m.box(gum,a*3.702,.896,0,3.588,.118,.231);
        m.box(p.trim,a*3.702,4.463,0,3.583,1.193,.209,PAINT);
        m.solid(a*3.702,0,0,3.655,h,.206,'garden-sash');
      }
      m.reset();
    }
    shades(m,p,y,h);
  }
  const crown=y+h+.276;
  m.roof(0,crown,0,25.46,15.167,high?5.03:rural?3.646:4.204,
    {gable:rural,tone:p.roof,trim:p.trim});
  for(const s of signs){
    m.box(oak,1.435*s,y+h-.293,5.729,.202,1.047,.284);
    if(m.near)hang(m,4.848*s,y+h-.133,.351,.262,.412);
  }
  m.box(gum,0,y+h-.513,5.778,3.883,1.173,.208);
  plaque(m,plan,y+h-.523,5.94,3.486,.967);
  fitGardenHall(m,p,y);
  return plan;
}

export function gardenHall(kit,p,light){
  const site={...gardenPoint(p,0,axis),y:base};
  const entry=workshop(kit,p.id+'-hall',site,p.yaw,(m,d)=>timberHall(m,d,p));
  gardenRegister(entry,p,light);
  registerWalkablePlatform(entry,{width:halfSpan*2,depth:landing*2,topY:terrace,baseY:-.17,exact:true});
  for(const s of signs){
    const {x,z}=gardenPoint(p,0,axis+s*landing);
    stairsAt(kit,x,z,p.yaw+(s>0?0:PI),steps,s>0?3.721:2.756);
  }
}
