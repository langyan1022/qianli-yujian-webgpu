import {joinery,signs,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform,registerWalkableRamp} from '../walkable-surfaces.js';
import {prefecture as f} from './prefecture-plan.js';

const {ceil,abs,min,max,round}=Math;
const slate=0x736c61,cool=0x797b71,dark=0x655d51,pale=0xa79c88,ash=0x908672;
const granite=[0x8f816e,0x9f927e,0x9a917f,0xa39681,0x8b8170];

export function yardStones(kit){
  const d=65.568,w=49.918;
  const entry=kit.landmark(f.x,f.base,f.z,0,42,'prefecture-paving',()=>{
    const m=joinery(true),{box}=m;
    box(0x8b8170,0,f.paving-.382,0,w,.764,d,PAVING);
    for(const s of signs){
      box(slate,0,f.paving-.109,s*(d*.5-.191),w,.225,.406,STONE);
      box(slate,s*(w*.5-.206),f.paving-.098,0,.427,.204,d-.782,STONE);
      box(cool,3.632*s,f.paving-.057,16.372,.517,.131,31.969,STONE);
      for(let i=0;i<27;i++){
        const z=1.017+i*1.181;
        box(granite[i%5],s*3.33,f.paving-.062,z,.227,.15,1.171,STONE);
        box(dark,s*3.959,f.paving-.059,z,.191,.131,1.167,STONE);
      }
      for(const x of [6.226,11.012]){
        box(0x796f60,x*s,f.paving-.071,1.317,.241,.156,14.276,STONE);
      }
      box(dark,s*15.884,f.paving-.049,13.566,.169,.119,14.962,STONE);
    }
    return {geometry:m.finish(),site:m.site};
  });
  registerWalkablePlatform(entry,{width:w,depth:d,topY:f.paving,baseY:-.612,exact:true});
  return entry;
}

export function terrace(kit,x,z,yaw,p){
  const {b,w,d,stair}=p;
  const h=b-f.paving,n=ceil(h/.156),tread=h>1?.372:.348,run=n*tread,rise=h/n;
  const entry=kit.landmark(x,f.base,z,yaw,Math.hypot(w,d)*.5+run,'prefecture-stone-base',detail=>{
    const m=joinery(true),{box,strut}=m;
    const course=(a,e,trim,color,k=STONE)=>box(color,0,f.paving+h*(a+e)*.5,0,w+trim,h*(e-a),d+trim,k);
    // Carry the bottom course through the paving down to the footing.
    // A separate buried slab left a second full face just above the yard.
    course(-.4135/h,.188,-.049,slate);
    course(.188,.283,-.144,pale);
    course(.283,.663,-.344,cool);
    course(.663,.736,-.174,slate);
    course(.736,.823,-.097,ash);
    course(.823,1,0,0x978a75,PAVING);
    for(const side of signs){
      for(let j=0;j<2;j++){
        const length=j?d:w,depth=j?w:d;
        const count=round(length/1.547),pitch=length/count;
        for(let i=0;i<count;i++){
          const a=(i+.5)*pitch-length*.5,v=side*(depth*.5-.15);
          box(granite[(i*2+1+j)%5],j?v:a,b-h*.094,j?a:v,j?.346:pitch-.013,h*.179,j?pitch-.013:.346,STONE);
        }
      }
    }
    // Avoid a full-width interpolated slope through the risers. The edge
    // of the cap of each step also defines the transition under a foot.
    for(let j=0;j<n;j++){
      const y=b-rise*j,v=d*.5+tread*(j+.5);
      const floor=f.paving-.126;
      box(slate,0,(floor+y)*.5-.055,v,stair,y-floor-.111,tread+.003,STONE);
      box(granite[j%5],0,y-.072,v,stair+.018,.144,tread+.036,PAVING);
      box(pale,0,y-.04,v+tread*.5,stair,.079,.044,STONE);
    }
    const tall=h>1,hand=tall?.881:.275;
    for(const side of signs){
      const u=side*stair*.5;
      const post=(y,v)=>{
        box(ash,u,y+hand*.503,v,.315,hand+.15,.331,STONE);
        box(pale,u,y+hand-.036,v,.389,.156,.38,STONE);
        detail.add('pierCap',u,y+hand+.042,v,tall?.861:.615);
      };
      for(const [a,c,tone] of [[.031,.332,slate],[.199,.171,ash],[hand-.074,.117,pale]]){
        strut([u,b+a,d*.5],[u,b-h+a,d*.5+run],.297,c,tone,STONE);
      }
      post(b,d*.5);
      post(f.paving,d*.5+run);
      if(tall)for(let j=1;j<n;j++){
        const y=b-j*rise;
        box(ash,u,y+.481,d*.5+j*tread,.117,.512,.103,STONE);
      }
      m.solid(u,f.paving-.09,d*.5+run*.5,.313,h+hand+.311,run+.31,'stair-cheek');
    }
    return {geometry:m.finish(),site:m.site};
  });
  registerWalkablePlatform(entry,{width:w,depth:d,topY:b,baseY:-.318,exact:true});
  registerWalkableRamp(entry,{width:stair-.238,zStart:d*.5,zEnd:d*.5+run,yStart:b,yEnd:f.paving,stepPad:0,
    treadHeight:(u,v)=>abs(u)>stair*.5||v<d*.5-.006||v>d*.5+run+.0221
      ?null:b-rise*max(0,min(n-1,Math.floor((v-d*.5-.0221)/tread))),
  });
  return entry;
}
