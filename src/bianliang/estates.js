import {joinery,half,PI,cedar,signs,STONE,PAVING,ink,gum,PAINT}
  from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {residence as g,atEstate,estates,groundY,homeFrame} from './estate-plan.js';
import {estateInteriors} from './estate-interiors.js';
import {weiqi} from './garden-pavilions.js';
import {familyBuildings} from './estate-kit.js';
import {chamber,verandah} from './estate-joinery.js';
import {estateHalls} from './estate-halls.js';
import {estateGate,streetGate,innerGate} from './estate-gate.js';
import {gardenBridge} from './estate-bridge.js';
import {gardenBoundary} from './garden-boundary.js';
import {pavilionFrame} from './garden-frame.js';
import {moonPassage} from './moon-passage.js';
import {courtBed} from './courtyard-bed.js';
import {courtPools} from './court-pools.js';
import {householdPools} from './court-pool-plan.js';

const {axis,wallX,front,back,second,halfX,halfZ,split,water,garden}=g;
const gardenGate=20.578,inner=-17.221,gap=6.393;
const workshop=[-35.911,1.874];
const tones=[0x867f6f,0x81786a,0x878174];

function yard(near,p){
  const m=joinery(near),{box}=m;
  box(0x625748,0,-.411,0,halfX*2-.138,.622,halfZ*2-.113,STONE);
  box(tones[p.style],0,-.07,0,halfX*2,.14,halfZ*2,PAVING);
  if(near){
    for(const s of signs){
      for(const [u,w,a,b] of [[axis,2.439,back,halfZ],[garden,1.781,14.758,halfZ],[garden,1.782,back,-11.89]]){
        const x=p.sign*(u+w*s);
        box(0x645d4d,x,-.048,(a+b)*.5,.137,.115,b-a,STONE);
        box(0xab9d83,x+p.sign*s*.094,-.045,(a+b)*.5,.051,.103,b-a,STONE);
      }
      for(const [v,w,a,b] of [[water,1.69,-3.319,41.223],[8.946,1.207,-32.66,6.348],[gardenGate,1.327,-32.154,23.152]]){
        const z=v+w*s,x=p.sign*(a+b)*.5;
        box(0x6c6253,x,-.033,z,b-a,.089,.121,STONE);
        box(0x998970,x,-.037,z+s*.091,b-a,.091,.059,STONE);
      }
    }
    // The two entries have inset lozenges in the stonework. Leave the
    // actual threshold flush for porters and for both directions of travel.
    for(const v of [second,front-4.319]){
      const x=p.sign*axis;
      box(0x6d6459,x,-.027,v,2.777,.084,2.777,STONE,0,PI/4);
      box(0x96876e,x,-.015,v,2.531,.064,2.531,STONE,0,PI/4);
      box(0x766b5a,x,-.015,v,1.821,.066,1.821,STONE,0,PI/4);
      for(let i=0;i<8;i++){
        const a=i*PI/4;
        box(0x9b8d75,x+Math.sin(a)*.722,-.019,v+Math.cos(a)*.722,.326,.079,.326,STONE,0,a+PI/4);
      }
    }
  }
  return {geometry:m.finish(),site:m.site};
}

function walls(kit,build,p,moon){
  const line=(u,v,along,len,h)=>{
    const {x,z}=atEstate(p,u,v);
    gardenBoundary(kit,x,z,groundY,along,len,h,true);
  };
  // Cut the walls in plan, including their collision. None runs behind a door.
  function stretch(a,b,f,along,h){
    if(along)line((a+b)/2,f,true,b-a,h);
    else line(f,(a+b)/2,false,b-a,h);
  }
  function circle(u,v,along){
    const {x,z}=atEstate(p,u,v);
    kit.landmark(x,groundY,z,along?0:half,7.783,'estate-moon-gate',()=>moon);
  }
  for(const s of signs)stretch(back,front,s*wallX,false,4.552);
  stretch(-wallX,wallX,back,true,4.436);
  stretch(-wallX,axis-streetGate,front,true,4.175);
  stretch(axis+streetGate,garden-gap,front,true,4.175);
  circle(garden,front,true);
  stretch(garden+gap,wallX,front,true,4.175);
  stretch(-wallX,axis-innerGate,second,true,3.442);
  stretch(axis+innerGate,split,second,true,3.442);
  let at=back;
  for(const v of [inner,water,gardenGate]){
    stretch(at,v-gap,split,false,4.166);
    circle(split,v,false);
    at=v+gap;
  }
  stretch(at,front,split,false,4.166);
  estateGate(build,p,axis,front,g.yard,true);
  estateGate(build,p,axis,second,g.yard,false);
}

function sideHall(near,detail,p,closed){
  const m=joinery(near),{tone}=p;
  const h=closed?3.743:3.281;
  const w=closed?5.174:4.415,v=closed?2.643:2.175;
  const color={...tone,wood:closed?gum:tone.wood};
  if(closed)chamber(m,tone,0,4.016,1.789,h,3,p.style,true);
  else{
    m.wall({x:0,z:-v,y:0,w:2*w,h,blank:true,tone:tone.wall});
    for(const s of signs){
      m.rail(s*w*.66,0,v,w*.57,gum);
      m.frame(s*w,0,0,half);
      m.rail(0,0,0,v*2-.241,gum);
      m.reset();
      m.box(cedar,s*w*.669,.451,v-.277,w*.594,.137,.455);
      for(const i of signs)m.box(gum,w*(.669*s+i*.201),.204,v-.274,.124,.413,.397);
      m.solid(w*.669*s,0,v-.277,w*.594,.521,.455,'bench');
    }
  }
  verandah(m,detail,color,0,w,v,h,3);
  if(!closed)for(const s of signs){
    m.box(tone.trim,s*(w-.185),h-.472,0,.136,.344,v*2,PAINT);
    m.strut([w*s,h-.921,v],[w*s,h-.301,v-.743],.131,.122,ink);
  }
  m.roof(0,h+.301,0,w*2+2.08,v*2+2.098,closed?2.58:2.181,
    {tone:tone.roof,trim:tone.trim,gable:!closed||p.style!==0});
  return {geometry:m.finish(),site:m.site};
}

function wings(build,p){
  for(const s of signs){
    const yaw=-p.sign*s*half;
    build(p,axis+17.741*s,g.yard,gardenGate,yaw,'lodge',p.style,
      (near,detail)=>sideHall(near,detail,p,true));
    const [u,v]=s<0?workshop:[2.278,-5.473];
    build(p,u,g.yard,v,yaw,'porch',p.style,(near,detail)=>sideHall(near,detail,p,false));
  }
}

function summerHall(near,detail,p){
  const m=joinery(near);
  const spec={size:p.style===2?8.246:9.458,stories:p.style===1?2:1,
    green:p.style!==0,label:p.pavilion};
  const plan=pavilionFrame(m,detail,spec);
  if(near)weiqi(m,homeFrame.board);
  return {geometry:m.finish(),site:m.site,plan};
}

function gardenCourt(ctx,build,p){
  const {palaces:kit}=ctx;
  build(p,garden,g.yard,g.summer,0,'pavilion',p.style,
    (near,detail)=>summerHall(near,detail,p),p.pavilion);
  const {x,z}=atEstate(p,garden,g.summer);
  (kit.homeBoards??=[]).push({x,y:groundY,z,at:homeFrame.board,label:p.pavilion,
    schedule:[['reader','copyist','registrar'][p.style],['registrar','reader','copyist'][p.style],
      7.117+p.variant*.811,19.182+p.style*.738,17.529*p.i]});
  gardenBridge(kit,p);
  const flower=['peach','apricot','ginkgo'];
  const gardenSide=p.side===1;
  const bed=(u,v,w,d,kind,scale)=>{
    const {x,z}=atEstate(p,u,v);
    courtBed(ctx,x,groundY,z,w,d,kind,Math.round(x*349-z*317),scale);
  };
  const species=flower[p.variant];
  for(const s of signs){
    const first=s===p.side;
    bed(axis+9.529*s,17.431,4.334,3.134,first?species:'flowers',1.231);
    bed(axis+7.456*s,11.942,3.841,2.964,first?'rock':'flowers',.983);
    bed(axis+7.631*s,-12.493,3.781,3.156,first?'flowers':'bamboo');
    bed(garden+10.545*s,-23.171,4.983,5.138,first?flower[(p.variant+1)%3]:'broadleaf',1.574);
    bed(garden+s*9.746,20.977+s*p.side*4.131,4.379,3.672,first?species:'bamboo',1.259);
  }
  bed(-36.477,-21.719,4.295,6.132,p.style===1?'bamboo':'rock',1.32);
  bed(1.078,-23.158,5.354,5.156,flower[p.style],1.461);
  bed(1.917,11.276,4.033,3.523,flower[(p.style+1)%3],1.273);
  bed(38.613,-9.576,3.992,5.134,gardenSide?'bamboo':'rock',1.309);
  bed(37.969,10.479,4.182,5.465,gardenSide?'rock':'bamboo',1.626);
  bed(11.929,9.614,3.341,5.723,p.variant===1?'flowers':'bamboo');
}

export function residences(ctx,reserve){
  const {palaces:kit,groundAt}=ctx;
  const build=familyBuildings(kit),moon=moonPassage(2*gap);
  const interiors=estateInteriors(ctx);
  kit.estates=estates;
  courtPools(kit,ctx.ditchWaterMat,householdPools);
  for(const p of estates){
    const {x,z}=p;
    reserve(x,z,48,38);
    const entry=build(p,0,g.yard,0,0,'yard',p.style*3+p.sign,near=>yard(near,p));
    registerWalkablePlatform(entry,{width:2*halfX,depth:2*halfZ,topY:0,baseY:-.466,exact:true});
    groundAt.addPavedZone?.(x-halfX-2,x+halfX+2,z-halfZ-2,z+halfZ+3);
    groundAt.collisionGuard?.registerObstacle({
      x,z,width:2*halfX+1.2,depth:2*halfZ+2,yaw:0,kind:'urban-aristocrat-mansion',ref:entry,
    });
    walls(kit,build,p,moon);
    estateHalls(kit,build,p);
    wings(build,p);
    gardenCourt(ctx,build,p);
    interiors(p);
  }
}
