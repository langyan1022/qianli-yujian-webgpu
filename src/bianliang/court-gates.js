import {joinery,ink,brass,gum,red,jade,signs,PI,PAINT,METAL,STONE,PAVING,LIME} from '../world/landmark-joinery.js';
import {nameBoard} from './palace-timber.js';
import {hippedRoof} from './palace-roofs.js';

const elm=0x52271e,sole=0x6a6156,ochre=0x996339;

// A pair of studded leaves opening into the passage. The end straps and
// pivots face out into the lane. Keep the actual clear span in the plan.
function leaves(m,gap,h,d){
  const {box}=m;
  for(const f of signs){
    const x=f*(gap*.5-.109),z=d*.5-.316;
    box(elm,x,h*.5,0,.449,h,d);
    box(red,x-f*.262,h*.45,0,.123,h*.876,d-.27,PAINT);
    for(const t of signs){
      box(ink,x-f*.363,h*.45,t*(z-.063),.121,h*.89,.145);
      box(sole,x,.249,t*z,.743,.548,.678,STONE);
    }
    for(let j=0;j<5;j++){
      const y=(.116+.172*j)*h;
      box(j%2?elm:ochre,x-f*.361,y,0,.095,.119,d-.378,j%2?PAINT:METAL);
      for(let i=-3;i<=3;i++){
        box(brass,x-f*.432,y,i*d*.119,.083,.088,.088,METAL,PI/4);
      }
    }
    m.solid(x-f*.102,0,0,.666,h,d,'door-leaf');
  }
}

export function courtGate(plan,detail,near=true){
  const {label,d,w,gap,large}=plan;
  const m=joinery(near),{box}=m;
  const b=large?.294:.232,h=large?5.826:4.067;
  const e=h+(large?1.842:1.422),side=(w-gap)*.5;
  const over=large?2.16:1.654,scale=large?.922:.711;
  box(0x938d7d,0,-.145,0,gap+.571,.432,d+1.013,PAVING);
  box(ink,0,h+.129,0,w+1.718,.464,d+1.812);
  box(gum,0,h+.413,0,w+1.132,.241,d+1.199);
  // Side bays have a stone dado, a timber screen and a deep sheltered
  // seat. The wall core can continue into these bays from either side.
  for(const f of signs){
    const x=(gap+side)*.5*f;
    for(const s of signs)box(sole,f*w*.5,-.084,s*d*.5,1.038,.236,1.038,STONE);
    box(0x912f23,x,h*.5,0,side,h,d*.443,LIME);
    box(sole,x,.273,0,side+.116,.687,d*.49,STONE);
    m.solid(x,-.108,0,side+.121,h+.114,d*.49,'gate-house');
    for(const t of signs){
      m.frame(x,0,t*d*.228,t===1?0:PI);
      m.screen(0,h*.518,.021,side-.477,h*.496,0x947452);
      box(gum,0,h*.273,.112,side,.172,.296);
      box(elm,0,h*.785,.12,side,.187,.306);
      box(red,0,.394,.441,side-.114,.377,.65,PAINT);
      box(gum,0,.593,.479,side-.067,.085,.753);
      m.solid(0,0,.456,side-.098,.633,.739,'bench');
    }
    m.reset();
  }
  leaves(m,gap,h-.394,d);
  for(const f of signs){
    const turn=f===1?0:PI;
    m.frame(0,0,f*d*.5,turn);
    detail.face(0,0,f*d*.5,turn);
    box(red,0,h-.139,0,w+.667,.542,.468,PAINT);
    box(jade,0,h+.588,0,w+.747,1.039,.41,PAINT);
    box(ink,0,h-.441,0,w+.72,.114,.599);
    box(0x3d4d48,0,e-.637,over*.58,w+1.77,.261,.227,PAINT);
    box(0x713a27,0,e-.453,over*.825,w+2.295,.194,.233);
    box(ochre,0,e-.535,over*.856,w+2.33,.042,.25,PAINT);
    for(const x of [-w*.5,-gap*.5,gap*.5,w*.5]){
      m.post(x,0,0,h+.14,b,red);
      detail.add('columnBase',x,0,0,b*1.24);
      detail.add('corbel',x,h+.173,0,scale);
      if(f>0){
        box(elm,x,h-.183,-d*.5,.27,.312,d+.384);
        for(const t of signs){
          m.strut([x,h-1.392,-d*.5+t*(d*.5-.11)],
            [x,h-.273,-d*.5+t*(d*.5-1.164)],.21,.198,red,PAINT);
        }
      }
    }
    for(const j of [-1,0,1]){
      const x=j*(gap+side)*.5,len=j===0?gap:side;
      detail.add('beam',x,h-.139,.19,(len-b*1.395)/6,.797,.807);
      detail.add('corbel',x,h+.283,0,scale*.825);
      if(!j)continue;
      const r=scale*.531,y=h-.549-r*2.45;
      box(gum,x,h-.577,.396,.128,.16,1.369);
      detail.add('lantern',x,y,.934,r);
      m.site.lights.push([x*f,y,f*(d*.5+.934),r]);
    }
    if(label){
      // Bring the tablet and its hanging arms in front of the lintel.
      // The ceiling slab projects .906 m past the row of columns.
      const width=Math.min(gap*.741,label.length===4?4.851:label.length===2?3.356:4.077);
      const height=Math.min(large?1.277:1.136,width/(label.length+.526));
      const y=h-(large?.294:.237);
      for(const t of signs){
        box(gum,t*width*.35,y+.616*height,.591,.187,.14,1.17);
        box(brass,t*width*.35,y+.616*height,1.145,.201,.163,.048,METAL);
      }
      nameBoard(m,plan,0,y,1.063,width,height);
      plan.board.reverse=true;
    }
  }
  m.reset();
  for(let i=-3;i<=3;i++){
    const z=i*d*.121;
    box(0x224340,0,h-.148,z,gap,.205,.195,PAINT);
    box(0xb58549,0,h-.252,z,gap,.036,.138,PAINT);
  }
  m.solid(0,h-.517,0,w+.541,e-h+.515,d+.624,'ceiling');
  const rise=large?3.707:2.697;
  hippedRoof(m,detail,e,w+2*over,d+2*over,rise,0x33484a,0x346a5e);
  m.solid(0,e-.011,0,w+over,rise,d+over,'roof');
  plan.opening=gap-1.177;
  return {geometry:m.finish(),site:m.site,plan};
}

export function crossGate(x,z,label,large=true,yaw=0){
  return {x,z,yaw,label,red,large,gap:large?8.32:5.963,
    w:large?18.392:12.72,d:large?7.82:5.828};
}
