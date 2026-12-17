import { easternSteps, westernWalk } from './bridge-approaches.js';
import { canopy, frame, piercedRail } from './joinery.js';

export const rainbow = { z:5.75, half:9.3, landing:3.93, top:6.41, width:4.32 };

export function deckAt(x) {
  const {half,landing,top}=rainbow;
  // A flat mounting for the four stone shoes, curved approaches beyond.
  const t=Math.min(1,Math.max(0,(Math.abs(x)-1.96)/(half-1.96)));
  return top-(top-landing)*(t*t*(1.44-.44*t));
}

export function rainbowSpan(kit) {
  const {half,landing,width,top}=rainbow;
  const f=frame(kit,'rainbow',0,0,rainbow.z);
  const {K,DKW,BARE,GRN,RED2,STN,STN2,STN3,tie,plank,stone,at,solid,cylinder,balus}=f;
  const side=width/2;
  f.reserve(12,-2,13);
  const count=64,pitch=2*half/count;
  for(let i=0;i<count;i++){
    const x=i*pitch-half,u=x+pitch;
    const a=deckAt(x),b=deckAt(u);
    const tint=(i*47%17)/180;
    tie([.215+tint,.115+.59*tint,.066+.33*tint],[x+.012,a-.066,0],[u-.012,b-.066,0],.132,width);
    solid((x+u)*.5,(a+b)*.5-.306,0,pitch+.006,.62,width);
    if(i%2===0){
      plank(DKW,x,a-.239,0,.174,.213,width+.22);
      for(const s of [-1,1])cylinder(f.BRZ,x+.06,a-.032,s*(side-.307),.026,.033,K.BRZ,7);
    }
    if(i%4)continue;
    const v=x+pitch*4,c=deckAt(v);
    // Recessed fascia on the outer strings, shadow under the crossing beams.
    for(const s of [-1,1]){
      const z=s*(side-.14);
      tie(RED2,[x,a-.211,z],[v,c-.211,z],.225,.245,K.LAC);
      tie(GRN,[x,a-.341,z],[v,c-.341,z],.063,.256,K.POLY);
      // The eastern cliff leaves less than two metres to turn. Finish the
      // lake-facing rail at the last crossbeam before the landing.
      if(i===count-4 && s>0)continue;
      const opening=Math.hypot(v-x,c-a);
      f.withM(f.M4((v+x)*.5,(a+c)*.5,z,0,0,Math.atan2(c-a,v-x)),
        ()=>piercedRail(f,opening-.11,.90,1.34));
      solid((x+v)*.5,(a+c)*.5+.48,z,v-x,1.14,.18);
    }
  }
  plank(DKW,half,landing-.239,0,.174,.213,width+.22);

  // Interleaved trusses. The feet bear on ashlar shoulders, and crossbeams
  // under the pavilion pin the inner and outer ribs together.
  const stations=[[-9.94,1.52],[-6.87,3.93],[-3.22,5.13],[3.22,5.13],[6.87,3.93],[9.94,1.52]];
  for(const z of [-1.79,-.624,.624,1.79]){
    for(let i=1;i<stations.length;i++){
      const [a,y]=stations[i-1],[b,h]=stations[i];
      tie(i%2?DKW:BARE,[a,y,z],[b,h,z],.411,.332);
      tie(RED2,[a,y-.197,z],[b,h-.197,z],.095,.347,K.LAC);
      const n=i===3?6:4;
      for(let j=0;j<n;j++){
        const x=a+(b-a)*j/n,u=a+(b-a)*(j+1)/n;
        const v=y+(h-y)*j/n,w=y+(h-y)*(j+1)/n;
        const m=j%2?[x,v,z]:[u,w,z];
        const t=j%2?u:x;
        tie(DKW,m,[t,deckAt(t)-.266,z],.169,.197);
        const q=deckAt(x)-v-.23;
        if(q>0)plank(BARE,x,v+q/2,z,.162,q,.169);
        if(z< -1){
          const low=Math.min(v,w)-.256;
          const high=Math.min(deckAt(x),deckAt(u))-.119;
          solid((x+u)*.5,(high+low)*.5,0,u-x,high-low,3.96);
        }
      }
    }
  }
  for(const [x,h] of stations.slice(1,-1)){
    plank(RED2,x,h+.11,0,.278,.287,width+.39,K.LAC);
    for(const s of [-1,1])plank(GRN,x,h+.11,s*(side+.201),.217,.24,.043,K.POLY);
  }

  for(const s of [-1,1]){
    const x=s*10.71;
    // Separate courses with a deep, permanently wet first course.
    stone(STN2,x,.086,0,3.93,1.39,5.61);
    for(let i=0;i<7;i++){
      const w=3.772-i*.046;
      stone(i%2?STN2:STN,x,.971+.405*i,0,w,.397,5.56-i*.051);
    }
    stone(STN3,x,3.741,0,3.709,.378,5.247,K.PAVE);
    solid(x,1.68,0,3.76,4.51,5.273);
    // The waterside parapets must stop at the stair and boardwalk mouths.
    balus([[s*9.282,-2.468],[s*10.754,-2.468],[s*12.24,-2.468]],landing);
    solid(x,landing+.41,-2.468,3.167,.94,.174);
    at(s*9.347,landing,-2.127,0,()=>f.stoneLantern(0,0,0,.69));
    f.post(s*9.347,-2.127,landing,landing+1.487,.335);
    if(s<0){
      balus([[-9.17,2.462],[-9.872,2.462]],landing);
      solid(-9.53,landing+.418,2.462,.773,.941,.17);
      at(-9.347,landing,2.127,0,()=>f.stoneLantern(0,0,0,.69));
      f.post(-9.347,2.127,landing,landing+1.487,.335);
    }else{
      // A projecting corbel supports the turn before the first step.
      stone(STN2,8.637,2.893,2.27,.521,1.415,.817);
      stone(STN3,8.603,3.741,2.275,.493,.378,.698,K.PAVE);
      solid(8.622,3.02,2.274,.529,1.818,.818);
    }
  }
  westernWalk(f);
  easternSteps(f);
  canopy(f,3.46,3.16,top+.002,3.73,1.08,2.157,{lights:.83,radius:.135,lift:.635});
}
