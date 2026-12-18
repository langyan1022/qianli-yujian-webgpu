import {stonework,solid,paintedStone} from './river-craft.js';

const {abs,min,max}=Math;
const colours=[0x85877d,0x88877b,0x73796d,0x868777,0x797c76,0x929284,0x79817c];
const cut=[0x615f55,0x686963,0x666658,0x616458,0x66604e];

export function ferryQuay(parent,cx,ground,box,ashlar){
  const z=750,bank=z-4.5,end=z+4.5,jettyEnd=719;
  const deck=1.88,half=29.2;
  ground.addPavedZone?.(cx-half-.67,cx+half+.67,bank-.51,end+.31);
  ground.addPavedZone?.(cx-4.78,cx+4.78,730,bank);
  for(const off of [-16,16])ground.addPavedZone?.(cx+off-2.39,cx+off+2.39,jettyEnd,bank);
  // At the inner edge the flagstones follow the grade of the approach.
  // The two fingers of the pier are horizontal, with no invisible kerb.
  const paving=(x,w)=>max(deck,ground(x,w)+.078);
  // Each landing has a single surveyed height. The last stones continue
  // below the water line. The visible tread and foot solver share the data.
  const steps=[];
  let top=deck,edge=bank;
  for(let i=0;i<18;i++){
    const next=edge-(i===5||i===11?1.346:.808);
    const grade=i<6?.148:i<12?.092:.085;
    const level=max(top-grade,...[-4.34,0,4.34].map(dx=>ground(cx+dx,edge)+.092));
    steps.push({lo:next,hi:edge,level,wet:i>10});
    top=level;
    edge=next;
  }
  function sample(x,w){
    if(w<jettyEnd||w>end||abs(x-cx)>half)return -Infinity;
    if(w>=bank)return paving(x,w);
    if(abs(abs(x-cx)-16)<=2.107)return deck;
    if(abs(x-cx)<=4.34)for(const t of steps)if(w>=t.lo)return t.level;
    return -Infinity;
  }
  box(parent,[half*2-.07,deck+1.18,8.947],[cx,(deck-1.18)*.5-.058,z],ashlar);
  let seed=153;
  const pick=tones=>tones[((seed=Math.imul(seed,16807)>>>0)>>>5)%tones.length];
  const geo=stonework((quad,relief)=>{
    function block(a,b,lo,hi,yAt,tones=colours,down=.091){
      const point=(x,v)=>[x,yAt(x,v)-.017,v];
      const p=[point(a,lo),point(a,hi),point(b,hi),point(b,lo)];
      const tone=pick(tones);
      relief(p,tone,[0,.017,0],.014);
      for(let k=0;k<4;k++){
        const u=p[k],v=p[(k+1)%4];
        quad([v,u,[u[0],u[1]-down,u[2]],[v[0],v[1]-down,v[2]]],tone,.681);
      }
    }
    for(let i=0;i<15;i++){
      const lo=bank+i*.6,hi=lo+.6;
      const count=i===0?31:47;
      for(let j=0;j<count+(i%2);j++){
        const a=cx-half,b=cx+half;
        const x=a+2*half*(j-(i%2)*.5)/count;
        block(max(a,x),min(b,x+2*half/count),lo,hi,paving,i<=1?cut:colours,.326);
      }
    }
    for(const {lo,hi,level,wet} of steps){
      const start=cx-4.34;
      for(let j=0;j<8;j++){
        const a=start+j*1.085;
        block(a,a+1.085,lo,hi,()=>level,wet?cut:colours,.296);
      }
    }
  });
  solid(parent,'qingxi-ferry-stones',geo,paintedStone(),false);
  // Cargo fingers and the stairs down to the water are only for people.
  // Share the surveyed edge with the coach so the team turns on the quay.
  const landing=(x,w,radius)=>w<bank+radius&&w>jettyEnd-radius&&abs(x-cx)<half+radius;
  return {sample,steps,deck,z,bank,jettyEnd,landing,gate:{x:cx,z:z+1.73,y:sample(cx,z+1.73)-.135}};
}
