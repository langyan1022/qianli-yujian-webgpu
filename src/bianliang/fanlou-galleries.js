import {joinery,ink,gum,brass,half,signs,PAINT,METAL,STONE} from '../world/landmark-joinery.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';
import {wineCourt as f,skyways,skyLevel,westFlight} from './fanlou-plan.js';
import {hippedRoof} from './palace-roofs.js';

const {min,max,abs,ceil,sin,cos}=Math;
const red=0x8b3621,blue=0x294b4b,green=0x3a6255,teak=0x62331d;
const edge=0x90826d,dun=0x655c50;
const floor=[0x906648,0x9a6746,0x885b3c,0x89603d,0x936849];

export function stairsAt(kit,x,z,yaw,run,width,wood=false){
  const {cuts,end,rise,base=f.base,yard=f.yard,name='fanlou-stair'}=run;
  const entry=kit.landmark(x,base,z,yaw,end+1,name,()=>{
    const m=joinery(true),{box,strut}=m;
    const j=wood?0:STONE;
    for(const [i,{start,length,y}] of cuts.entries()){
      const mid=start+length*.5,top=y-.051;
      const h=y-yard+.351;
      box(wood?floor[i%5]:i%2?0x988c77:edge,0,top,mid,width+.098,.102,length+.021,j);
      box(wood?teak:dun,0,y-rise*.5-.041,start+length,width-.024,rise+.038,.112,j);
      if(!wood)box(0x695f51,0,y-h*.5-.112,mid,width,h,length+.002,STONE);
      const landing=length>.667;
      const startY=y+(i?rise*.5:0),endY=y-rise*.5;
      if(wood)for(const u of [-1,0,1]){
        const a=u*width*.426;
        strut([a,startY-.328,start],[a,endY-.328,start+length],.216,.408,teak);
      }
      for(const s of signs){
        const u=s*width*.5;
        const rail=(dy,w,d,tone,finish=PAINT)=>
          strut([u,startY+dy,start],[u,endY+dy,start+length],w,d,tone,finish);
        rail(-.113,.321,.391,wood?teak:edge,j);
        rail(.968,.134,.117,red);
        rail(.763,.095,.067,gum);
        rail(.277,.135,.097,teak);
        const post=landing||i%5===0||i===cuts.length-1;
        const bars=ceil(length/.351);
        for(let k=0;k<bars;k++){
          const v=start+k*length/bars,level=startY+(endY-startY)*k/bars;
          if(k===0&&post){
            box(red,u,level+.446,v,.161,1.384,.161,PAINT);
            box(ink,u,level+1.137,v,.191,.079,.201);
            box(brass,u,level+1.202,v,.108,.083,.117,METAL);
            if(wood&&i%10===0&&h>.721){
              box(gum,u,level-h*.5-.217,v,.293,h-.295,.277);
              box(edge,u,yard+.193,v,.432,.381,.399,STONE);
            }
          }else box(teak,u,level+.522,v,.061,.535,.068);
        }
        m.solid(u,yard-.111,mid,.219,h+.843,length+.007,'stair-cheek');
      }
      if(wood&&i%5===0){
        box(gum,0,y-.492,start,width+.454,.275,.264);
        box(teak,0,yard+.409,start,width,.153,.163);
      }
    }
    if(wood){
      // The closed stringers prevent walking through the underside while
      // leaving the openwork panels visible from both flanking courts.
      for(let i=0;i+5<cuts.length;i+=5){
        const t=cuts[i],v=t.start,w=cuts[i+5].start-v;
        const high=t.y-.45,low=cuts[i+5].y-.413;
        for(const s of signs){
          const u=s*(width*.5-.133);
          for(let j=0;j<6;j++){
            const q=(j+.5)/6,h=max(.015,high+(low-high)*q-yard);
            box(0x58301f,u,yard+h*.5,v+w*q,.095,h,w/6+.002);
            box(red,u+s*.071,yard+h*.5,v+w*q,.066,h,.072,PAINT);
          }
        }
      }
    }
    return {geometry:m.finish(),site:m.site};
  });
  const treadHeight=(u,v)=>abs(u)<=width*.5&&v>=-.0001&&v<=end+.001
    ?cuts.find(t=>v<=t.start+t.length+.003)?.y??yard:null;
  // Split the ramp at the halfway rest so a standing visitor there has
  // the same height as the feet used to solve the ankle rotations.
  const rest=cuts.findIndex(t=>t.length>.667);
  const turns=rest>0&&rest+1<cuts.length?[0,rest,rest+1,cuts.length]:[0,cuts.length];
  for(let i=1;i<turns.length;i++){
    const a=cuts[turns[i-1]],b=cuts[turns[i]];
    registerWalkableRamp(entry,{width,zStart:a.start,zEnd:b?.start??end,
      yStart:a.y,yEnd:b?.y??yard,stepPad:0,treadHeight});
  }
  return entry;
}

function crossing(p,detail){
  const m=joinery(true),{box,strut}=m;
  const n=14,len=p.length/n,w=f.span;
  const rail=w*.5-.079;
  const level=z=>skyLevel(p,z);
  const rib=z=>level(z)-.768-1.312*(2*z/p.length)**4;
  for(let i=0;i<=n;i++){
    const z=(i-n/2)*len,y=level(z),r=rib(z);
    box(gum,0,y-.388,z,w+.502,.204,.233);
    for(const side of signs){
      const u=side*rail;
      box(red,u,y+.371,z,.162,1.553,.171,PAINT);
      box(ink,u,y+1.149,z,.213,.076,.216);
      box(brass,u,y+1.237,z,.116,.093,.117,METAL);
      box(blue,u+side*.177,y-.393,z,.111,.284,.157,PAINT);
      for(const x of [u*.935,u*.327]){
        box(gum,x,(y+r)*.5-.171,z,.217,y-r-.294,.199);
      }
      if(i===3||i===n-3){
        const v=u+side*.456;
        box(red,u,y+1.677,z,.133,2.356,.155,PAINT);
        box(gum,v,y+2.794,z,1.139,.114,.121);
        strut([u,y+2.231,z],[v,y+2.777,z],.112,.108,teak);
        detail.add('lantern',v+side*.307,y+2.106,z,.295);
        m.site.lights.push([v+side*.307,y+2.106,z,.295]);
      }
    }
    if(i===n)break;
    const b=z+len,h=level(b),low=min(y,h),height=abs(y-h),mid=z+len*.5;
    for(let j=0;j<5;j++){
      const a=z+j*len/5,c=a+len/5;
      strut([0,level(a)-.083,a-.004],[0,level(c)-.083,c+.004],w,.162,floor[(i*3+j)%5]);
    }
    m.solid(0,low-.51,mid,w,height+.493,len+.002,'deck');
    m.site.blocks.at(-1).deck=true;
    for(const side of signs){
      const u=side*rail;
      const beam=(x,dy,width,d,tone)=>strut([x,y+dy,z],[x,h+dy,b],width,d,tone);
      beam(u,.999,.145,.117,red);
      beam(u,.822,.092,.069,teak);
      beam(u,.19,.113,.142,red);
      for(const sign of signs){
        strut([u,(y+h)*.5+.505,mid],[u,y+.511+.308*sign,z],.067,.065,teak);
        strut([u,(y+h)*.5+.505,mid],[u,h+.511+.308*sign,b],.067,.065,teak);
      }
      box(brass,u,(y+h)*.5+.502,mid,.111,.124,.126,METAL);
      m.solid(u,low-.169,mid,.151,1.34+height,len+.017,'rail');
      for(const x of [u*.935,u*.327]){
        beam(x,-.268,.329,.213,teak);
        strut([x,r,z],[x,rib(b),b],.317,.327,0x5d3222);
        if(abs(i-n/2+.5)>3)strut([x,r,z],[x,h-.356,b],.123,.164,red);
      }
    }
  }
  return {geometry:m.finish(),site:m.site};
}

function landing(detail){
  const m=joinery(true),{box}=m;
  const a=f.pier,y=f.second;
  for(const s of signs){
    box(blue,s*a,y-.423,0,.218,.384,a*2+.373,PAINT);
    box(red,0,y-.398,s*a,a*2+.243,.44,.251,PAINT);
    for(const u of [y-.179,y+3.674]){
      box(gum,(a-.47)*s,u-.387,0,.357,.457,2*a+1.075);
      box(blue,0,u,(a-.47)*s,2*a+1.073,.314,.357,PAINT);
    }
    for(const t of signs){
      const x=(a-.47)*s,z=(a-.47)*t;
      m.post(x,z,f.yard,y+3.32-f.yard,.233,red);
      detail.add('columnBase',x,f.yard,z,.253);

    }
  }
  box(teak,0,y-.117,0,2*a,.234,2*a);
  box(ink,0,y+4.046,0,a*2+1.385,.262,a*2+1.385);
  m.solid(0,y-.61,0,2*a,.609,2*a,'deck');
  m.site.blocks.at(-1).deck=true;
  for(let i=0;i<4;i++){
    const yaw=i*half,x=sin(yaw)*(a-.47),z=cos(yaw)*(a-.47);
    detail.face(x,y,z,yaw);
    m.frame(x,y,z,yaw);
    for(const k of [-1,0,1]){
      detail.add('corbel',(a-.47)*k,3.211,0,.423);
      if(k)detail.add('corbel',(a-.47)*k,-1.326,0,.441);
    }
    detail.add('beam',0,3.064,.199,.896,.523,.522);
    box(red,0,3.088,0,2*a,.416,.32,PAINT);
    box(green,0,3.623,0,2*a,.661,.335,PAINT);
    for(const s of signs)m.rail(s*(a-.583),0,.376,1.127,red,.981);
  }
  m.reset();
  m.solid(0,y+3.707,0,2*a+.883,2.541,2*a+.883,'roof');
  hippedRoof(m,detail,y+4.132,2*a+2.42,2*a+2.42,2.233,0x354748,green);
  return {geometry:m.finish(),site:m.site};
}

export function flyingGalleries(kit){
  for(const p of skyways)kit.landmark(p.x,f.base,p.z,p.yaw,p.length*.62,'fanlou-bridge',d=>crossing(p,d));
  for(const sign of signs){
    const x=f.x+f.branch*sign;
    kit.landmark(x,f.base,f.z,0,6.464,'fanlou-landing',landing);
    stairsAt(kit,x+sign*f.pier,f.z,sign*half,westFlight,f.stair,true);
  }
}
