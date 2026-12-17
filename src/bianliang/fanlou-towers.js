import {distantDetails,skyline} from './distance-detail.js';
import {joinery,half,ink,gum,brass,signs,STONE,PAINT,METAL} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {hippedRoof} from './palace-roofs.js';
import {nameBoard} from './palace-timber.js';
import {swag,beadFringe} from './wine-drapery.js';
import {wineCourt as f,entryFlight,lodges} from './fanlou-plan.js';
import {stairsAt} from './fanlou-galleries.js';

const {abs,min,max,round,sin,cos,hypot}=Math;
const red=0x8d3424,claret=0x702b1d,teak=0x713c25,umber=0x46281f;
const jade=0x356354,night=0x254448,cream=0xb98753;
const heights=[f.plinth,f.second,f.third];

function sill(m,start,end,depth,level,wall){
  const u=(start+end)*.5,w=end-start;
  const {box}=m,z=depth;
  const pane=level===1?.746:.932;
  box(claret,u,pane*.5,z,w,pane,.233,PAINT);
  box(gum,u,pane,z,w+.014,.134,.351);
  box(ink,u,.152,z,w+.038,.203,.31);
  const n=max(1,round(w/1.198)),bay=w/n;
  const h=wall-pane-.296;
  box(level===2?0xae754b:cream,u,pane+h*.5,z,w,h,.134,-round(w/.134));
  if(!m.near)return;
  for(let i=0;i<=n;i++){
    const x=start+bay*i;
    box(i&&i<n?umber:red,x,wall*.5,z,i&&i<n?.085:.157,wall,.302,PAINT);
    if(i===n||level===2)continue;
    box(teak,x+bay*.5,.486,z+.134,bay-.162,.366,.044,PAINT);
    box(claret,x+bay*.5,.491,z+.165,bay-.243,.296,.033,PAINT);
  }
  box(ink,u,pane+h*.811,z,w,.084,.196);
  box(jade,u,wall-.152,z,w+.091,.371,.258,PAINT);
}

function balcony(m,start,end,depth){
  const {box}=m;
  const length=end-start;
  if(length<.11)return;
  const mid=(end+start)*.5,z=depth;
  m.solid(mid,0,z,length,1.124,.158,'rail');
  box(red,mid,1.033,z,length,.128,.167,PAINT);
  box(ink,mid,.842,z,length,.077,.117);
  if(!m.near)return;
  box(claret,mid,.207,z,length,.129,.121,PAINT);
  const n=max(1,round(length/1.422));
  for(let i=0;i<n;i++){
    const x=start+length*(i+.5)/n,half=length*.5/n;
    box(teak,x-half,.551,z,.072,.948,.092);
    for(const side of signs)for(const t of signs){
      m.strut([x+side*half,.532,z],[x,.531+.291*t,z],.072,.062,teak);
    }
  }
  for(const x of [start,end])box(red,x,.565,z,.113,1.129,.142,PAINT);
}

function frame(m,detail,p,plan,level,side){
  const yaw=side*half,b=heights[level],short=side%2;
  const lean=level===2?1.345:0;
  const span=(short?p.v:p.u)-lean-.364;
  const depth=(short?p.u:p.v)-lean-.364;
  const inner=(short?p.roomZ:p.roomX)-lean;
  const wallAt=(short?p.roomX:p.roomZ)-lean-depth;
  const post=level===0?.223:.173;
  const wall=level===2?(p.main?4.029:3.514):3.833;
  const n=p.main||!short?5:3;
  const step=span*2/n,y=wall-.178;
  const ox=sin(yaw)*depth,oz=cos(yaw)*depth;
  const {box}=m;
  m.frame(ox,b,oz,yaw);
  detail.face(ox,b,oz,yaw);
  const access=level===1&&(p.main?short:!short&&p.dz*cos(yaw)<0);
  const front=side===0;
  const opened=level===0&&front&&p.main;
  const door=level===0&&front||level===1&&front&&p.main;
  const leaf=front&&p.main?2.618:1.493;
  const openRail=access?f.span*.5:.001;
  const trim=level===0?.719:.503;
  if(level){
    box(red,0,-.139,.279,2*span+.813,.236,.251,PAINT);
    box(jade,0,-.351,.151,2*span+.712,.23,.287,PAINT);
    box(ink,0,-.489,.241,2*span+.772,.114,.231);
    for(const k of signs){
      box(brass,0,-.311+k*.093,.306,2*span+.712,.032,.04,METAL);
    }
  }
  for(let i=0;i<=n;i++){
    const x=step*i-span;
    if(!short||i>0&&i<n){
      if(level===1||level===0)m.post(x,0,0,wall+.056,post,red);
      else box(red,x,wall*.5,0,.273,wall,.277,PAINT);
      detail.add('columnBase',x,0,0,post*1.123);
    }
    detail.add('corbel',x,wall-.039,0,.511,.529,.568);
    if(level)detail.add('corbel',x,-1.065,-.662,.397,.358,.444);
    if(i===n)continue;
    const mid=x+step*.5;
    const lo=max(-inner,x),hi=min(inner,x+step);
    const centre=i===(n-1)/2;
    const lantern=!centre&&(level!==2||i===0||i===n-1);
    detail.add('beam',mid,y-.111,.187,(step-.304)/6,.677,.718);
    if(p.main)detail.add('corbel',mid,wall+.082,.098,.412,.433,.496);
    if(door&&centre){
      const start=opened?leaf:Math.min(leaf,step*.497);
      box(ink,0,wall-.286,wallAt,step+.121,.737,.311);
      if(!opened){
        box(claret,0,1.647,wallAt,2*start,3.304,.17,PAINT);
        detail.add('leaf',0,.094,wallAt+.093,start*.663,.816,.69);
      }
      for(const k of signs){
        box(red,k*start,wall*.5,wallAt,.196,wall,.357,PAINT);
        if(!opened)box(0x8e785e,k*start,.094,wallAt,.339,.19,.433,STONE);
        if(step*.5-start>.22){
          const width=step*.5-start;
          box(teak,k*(start+width/2),1.597,wallAt,width,3.2,.191);
          box(cream,k*(start+width/2),1.986,wallAt+.113,width-.172,1.966,.052,-6);
        }
      }
      if(opened&&m.near){
        beadFringe(m,0,3.237,wallAt+.201,2*start-.032,.759);
        for(const k of signs){
          const u=start*k;
          box(umber,u,1.596,wallAt-1.073,.142,3.196,2.023);
          box(cream,u-k*.084,1.933,wallAt-1.071,.047,1.72,1.81,-16);
          for(let q=0;q<=4;q++)box(red,u-k*.128,1.611,wallAt-.161-.468*q,.114,3.037,.081,PAINT);
          for(const h of [.197,.983,2.816,3.103])box(gum,u-k*.11,h,wallAt-1.073,.131,.098,2.021);
          m.solid(u,0,wallAt-1.01,.356,3.204,2.216,'door-leaf');
        }
      }
    }else if(hi>lo+.106)sill(m,lo,hi,wallAt,level,wall);
    if(level){
      if(!access||!centre)balcony(m,x,x+step,.249);
      else{
        balcony(m,x,-openRail,.249);
        balcony(m,openRail,x+step,.249);
      }
    }
    if(lantern&&m.near){
      const r=level===0&&p.main?.419:.342;
      const lx=mid,lz=.716,ly=y-.926;
      box(gum,lx,y-.168,.347,.096,.109,1.117);
      detail.add('lantern',lx,ly,lz,r);
      m.site.lights.push([ox+cos(yaw)*lx+sin(yaw)*lz,b+ly,oz-sin(yaw)*lx+cos(yaw)*lz,r]);
    }
    if(m.near&&(level===1||front&&level===0)&&(!centre||!front)){
      swag(m,mid,y-.429,.321,step-.263,trim,i%2?0x922b1d:0x94362a);
    }
  }
  box(red,0,y-.09,0,2*span+.42,.583,.312,PAINT);
  box(ink,0,y-.421,0,2*span+.449,.102,.388);
  box(night,0,wall+.436,0,2*span+.293,.963,.376,PAINT);
  box(teak,0,wall+.843,.919,2*span+2.13,.198,.281);
  box(blueEdge,0,wall+.953,1.226,2*span+2.851,.149,.259,PAINT);
  if(!level&&front){
    nameBoard(m,plan,0,3.64,.523,p.main?4.395:3.172,p.main?1.134:.883);
    plan.board.localY+=b;
  }
  if(!short)for(const s of signs)detail.add('windBell',s*(span+1.841),wall+1.12,1.84,.632);
}
const blueEdge=0x334f47;

function lodge(p,detail,near=true){
  const m=joinery(near),{box}=m;
  const {u,v,roomX:a,roomZ:b,main}=p;
  const plan={label:p.label,w:u*2,d:2*(v-.364),b:f.plinth,red,walk:v-.364-b,
    eaves:f.plinth+3.67,opening:5.236,sanctum:!!main,room:main?'wine':undefined};
  box(0x746959,0,.363,0,2*u-.26,1.46,2*v-.26,STONE);
  box(0x968572,0,1.133,0,u*2,.214,v*2,STONE);
  box(0x85765f,0,.415,0,2*u-.157,.252,2*v-.157,STONE);
  if(main){
    const opening=2.618;
    m.solid(0,f.plinth,-b,2*a,4.772,.277,'wall');
    for(const s of signs){
      m.solid(s*a,f.plinth,0,.298,4.772,b*2,'wall');
      const w=a-opening;
      m.solid(s*(a-w*.5),f.plinth,b,w,4.772,.307,'wall');
    }
    m.solid(0,f.plinth+3.204,b,5.273,1.563,.298,'lintel');
  }else m.solid(0,f.plinth,0,2*a,4.61,2*b,'wall');
  for(let level=0;level<3;level++){
    const floor=heights[level],top=level===2;
    const width=2*(u-(top?1.345:0)),depth=2*(v-(top?1.345:0));
    const wall=top?(main?4.029:3.514):3.833;
    const eaves=floor+wall+1.273;
    if(level){
      box(0x73452e,0,floor-.164,0,width,.328,depth);
      m.solid(0,floor-.439,0,width,.438,depth,'deck');
      if(near)m.site.blocks.at(-1).deck=true;
      m.solid(0,floor,0,width-2*(u-a),wall+.97,depth-2*(v-b),'wall');
    }
    box(umber,0,eaves-.331,0,width+.957,.611,depth+.957);
    if(!top){
      box(gum,0,eaves+.625,0,width-1.055,.999,depth-1.055);
      m.solid(0,eaves-.661,0,width+.824,1.587,depth+.824,'roof');
    }else m.solid(0,eaves-.66,0,width+1.531,4.063,depth+1.531,'roof');
    for(let i=0;i<4;i++)frame(m,detail,p,plan,level,i);
    m.reset();
    const roofColor=main?0x384644:p.dx*p.dz<0?0x324947:0x3a4042;
    hippedRoof(m,detail,eaves,width+3.89,depth+3.773,
      top?(main?5.139:3.866):.793,roofColor,main?0x2f5b54:0x355551,top?0:width-.772,top?0:depth-.772);
  }
  return {geometry:m.finish(),site:m.site,plan};
}

export function wineHouses(kit){
  for(const p of lodges){
    const x=f.x+p.dx,z=f.z+p.dz;
    const entry=kit.landmark(x,f.base,z,0,hypot(p.u,p.v)+3.14,'fanlou-'+p.label,d=>lodge(p,d));
    skyline(entry.geometry,427,()=>lodge(p,distantDetails,false).geometry);
    registerWalkablePlatform(entry,{width:2*p.u,depth:2*p.v,exact:true,topY:f.plinth,baseY:-.372});
    stairsAt(kit,x,z+p.v,0,entryFlight,p.main?6.109:4.172);
    if(p.main)stairsAt(kit,x,z-p.v,Math.PI,entryFlight,4.184);
  }
}
