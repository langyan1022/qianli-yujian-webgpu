import {joinery,ink,gum,cedar,brass,half,PI,signs,PAINT,LIME,METAL}
  from '../world/landmark-joinery.js';
import {skyline} from './distance-detail.js';
import {lip} from '../world/roof-parts.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {stairsAt} from './fanlou-galleries.js';
import {gallery as g,musicCourt as court,loftStairs,frontSteps} from './music-plan.js';
import {hang,musicBeam} from './music-gate.js';
import {nameBoard} from './palace-timber.js';
import {swag,streamer} from './wine-drapery.js';
import {desk,shelf,footed,tea} from './court-cabinetry.js';

const red=0x853321,pine=0x214c43,iron=0x344241,ecru=0xbfa77a,jade=0x406456;
const plank=[0x8c6140,0x956948,0x885f3e,0x826045,0x875d40];
const entrances=[-15,0,15],lowEave=4.491,highEave=10.424;
const landingStart=g.axis+g.balcony;
const {x,y}=court;

// Open on three axes toward the pond. Each rehearsal bay has a different
// arrangement of writing desk, rolls and tea, visible through the doors.
function partitions(m,top){
  const {box}=m;
  const level=top?g.upper:g.lower,beam=top?highEave:lowEave;
  const front=top?.463:1.316,rear=top?4.623:5.546;
  const h=beam-level+.942;
  for(const s of signs){
    const back=s<0;
    m.frame(0,level,back?-rear:front,back?PI:0);
    for(let i=-4;i<=4;i++){
      const u=i*5,clear=back?top&&i===0:entrances.includes(u);
      if(clear){
        const lintel=h-1.424;
        for(const side of signs){
          const a=u+side*2.192;
          box(red,a,lintel*.5,0,.603,lintel,.251);
          box(ink,a-side*.354,lintel*.5,0,.108,lintel,.281);
          m.solid(a,0,0,.769,lintel,.29);
          m.screen(a,lintel*.582,.111,.436,lintel*.572,ecru);
          box(brass,a,.897,.183,.152,.213,.063,METAL);
        }
        box(cedar,u,lintel,0,4.963,.26,.256);
        m.screen(u,lintel+.603,0,4.621,.857,0x9b7745);
        m.solid(u,lintel-.139,0,4.964,1.556,.263);
      }else{
        m.solid(u,0,0,5,h,.163);
        box(0xab9170,u,.644,0,4.984,1.288,.159,LIME);
        box(gum,u,.561,0,4.998,.877,.187);
        box(red,u,1.041,0,5,.128,.249);
        box(pine,u,h-.678,0,5,1.398,.184);
        for(const k of signs){
          box(cedar,u+k*1.226,.632,.095,2.135,.528,.053);
          m.screen(u+k*1.174,(h-.064)*.5,0,2.267,h-2.433,ecru);
          box(cedar,u+k*1.174,h-.687,.061,2.217,.651,.108);
          for(const dx of signs)box(ink,u+k*1.174+dx*.977,h-.687,.104,.071,.595,.084);
        }
        box(ink,u,(h-.082)*.5,-.075,4.857,.127,.106);
      }
      box(ink,u,h-.151,0,5,.339,.347);
    }
    for(let i=0;i<10;i++)box(red,i*5-22.5,h*.5,0,.291,h,.34);
  }
  for(const s of signs){
    m.wall({x:s*22.496,y:level,z:(front-rear)*.5,turn:s*half,w:front+rear,h,bays:2,
      beams:red,windows:ecru});
    m.reset();
    m.solid(s*22.4,level,(front-rear)*.5,.225,h,front+rear);
    for(const z of [front,-rear])m.post(s*22.5,z,level,h,.228,red);
    if(m.near)for(const i of [1,2,4]){
      const u=i*5*s,seed=i+13*s+45;
      if(i!==2)shelf(m,u,level,-rear+.688,2.936,seed,s>0&&i===4);
      if(i===2||i===4)desk(m,u,level,top?-1.117:-1.039,seed,top?'tea':'ink');
      else if(!top){
        footed(m,u,-1.84,level,2.303,.903,.742,true);
        tea(m,u,level+.745,-1.84,seed,true);
      }
    }
  }
}

function verandas(m,s,top){
  const {box}=m;
  const level=top?g.upper:g.lower,beam=top?highEave:lowEave;
  const v=top?4.747:5.616;
  const silk=s===1?0x9b3023:0x216255;
  musicBeam(m,45,beam,v,9);
  m.frame(0,0,0,PI);
  musicBeam(m,45,beam,v,9);
  m.reset();
  for(let i=0;i<=9;i++){
    const u=i*5-22.5;
    box(gum,u,beam+.126,0,.242,.311,2*v);
    for(const b of signs)m.post(u,b*v,level,beam-level+.131,top?.186:.222,red);
    if(i===9)break;
    const a=u+2.5,door=entrances.includes(a);
    if(top||!door)m.rail(a,level,v+.101,4.883,red,top?.971:.829);
    if(!m.near)continue;
    if(!top){
      swag(m,a,beam-.178,v+.242,4.969,door?.671:.877,silk);
      if(door)for(const k of signs)streamer(m,a+k*2.14,beam-.228,v+.348,.491,2.312,silk);
    }
    if(i%2===(top?0:1))hang(m,a,beam+.203,v+.962,top?.253:.308,.521);
    if(i%3===1)hang(m,a,beam+.171,top?-1.817:-2.288,.233,.343);
    if(top&&i%3!==1)for(const k of signs)
      box(jade,a+k*1.527,level+.541,v+.143,.168,.642,.081,PAINT);
  }
  for(const k of signs){
    m.frame(22.5*k,level,0,k*half);
    const length=top?4.284:4.3;
    m.rail(-k*(v-length*.5),0,0,length-.083,red,.926);
  }
  m.reset();
}

function deck(m,x,z,w,d,along=false){
  const {box}=m,y=g.upper;
  box(ink,x,y-.251,z,w,.371,d);
  m.solid(x,y-.44,z,w,.44,d,'music-floor');
  if(!m.near)return;
  m.site.blocks.at(-1).deck=true;
  const len=along?w:d,n=Math.ceil(len/.326);
  for(let i=0;i<n;i++){
    const at=(i+.5)*len/n-len*.5;
    box(plank[i%5],x+(along?at:0),y-.048,z+(along?0:at),
      along?len/n-.006:w,.096,along?d:len/n-.006);
  }
}

// The landing faces the side lane. The flight runs north in both wings,
// irrespective of the mirrored facades. Leave just its throat unrailed.
function rearLanding(m,s){
  const near=landingStart-g.axis,far=g.back-g.axis,width=far-near;
  const center=(near+far)*.5,level=g.upper,stair=g.stair-g.axis;
  deck(m,0,-center,2*g.landing,width,true);
  m.rail(0,level,-far+.058,2*g.landing,red,.977);
  for(const t of signs){
    const u=t*g.landing;
    m.frame(u,0,0,half);
    const a=t===s?stair-g.rail:far;
    m.rail((near+a)/2,level,0,a-near,red,.977);
    if(t===s){
      const b=stair+g.rail;
      m.rail((far+b)/2,level,0,far-b,red,.977);
    }
    m.reset();
    m.post(u,-far+.133,court.ground,level-court.ground,.198,gum);
    m.box(red,u,level-.41,-center,.238,.449,width+.226);
    m.box(ink,u,level+.456,-far+.116,.129,1.342,.131);
    for(const i of [0,1])m.strut([u,court.ground+3.872,-far+.128],
      i?[u,level-.413,-center]:[0,level-.424,-far+.128],.157,.228,cedar);
  }
  m.box(red,0,level-.461,-far+.132,g.landing*2+.539,.287,.296);
}

function rehearsalWing(s,near=true){
  const m=joinery(near),{box}=m;
  m.dais(0,g.lower,0,g.halfWidth*2,g.halfDepth*2);
  for(const t of [false,true]){
    partitions(m,t);
    verandas(m,s,t);
  }
  deck(m,0,0,2*g.wing,2*g.balcony);
  rearLanding(m,s);
  const {tileGeom,trimGeom}=lip(2*g.wing,2*g.balcony,1.724,2.098,near);
  m.frame(0,5.637,0);
  m.surface(tileGeom.scale(1,2.36,1),iron,true);
  m.surface(trimGeom.scale(1,2.36,1),ink);
  m.reset();
  for(const [y,z] of [[5.403,5.651],[11.305,4.863]]){
    box(ink,0,y,0,45.856,.132,z*2);
    if(near)for(let i=-4;i<=4;i++){
      box(0x7c4e2d,i*5,y-.077,0,4.72,.071,z*2-.276);
      for(const k of signs){
        box(pine,i*5,y-.124,k*(z-.628),4.713,.067,.196,PAINT);
        box(cedar,i*5+k*1.347,y-.135,0,.096,.113,z*2);
      }
      hang(m,i*5,y-.092,z*.52,.212,.694);
    }
  }
  m.roof(0,11.56,0,49.681,14.46,3.47,{tone:iron,trim:0x313934});
  return {geometry:m.finish(),site:m.site};
}

function bureau(label){
  const m=joinery(true),plan={label,d:0,red};
  nameBoard(m,plan,0,lowEave-.34,.482,3.36,1.061);
  return {geometry:m.finish(),site:m.site,plan};
}

export function musicGalleries({palaces:kit}){
  for(const s of signs){
    const yaw=-s*half,axis=x+s*g.axis;
    const entry=kit.landmark(axis,y,g.z,yaw,26,'music-gallery',()=>rehearsalWing(s));
    skyline(entry.geometry,397,()=>rehearsalWing(s,false).geometry);
    registerWalkablePlatform(entry,{width:g.halfWidth*2,depth:g.halfDepth*2,
      topY:g.lower,baseY:0,exact:true});
    for(const dz of entrances)stairsAt(kit,axis-s*g.halfDepth,g.z+dz,yaw,frontSteps,3.68);
    stairsAt(kit,x+s*g.stair,g.z+g.landing,0,loftStairs,2*g.rail,true);
    for(const t of signs){
      const label=s===1?t===1?'法曲部':'大曲部':t===1?'鼓笛部':'龜茲部';
      kit.landmark(axis-s*5.616,y,g.z+t*10,yaw,2.7,'music-department',()=>bureau(label));
    }
  }
}
