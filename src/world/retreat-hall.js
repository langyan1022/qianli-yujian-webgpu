import * as T from 'three/webgpu';
import {ink,gum,oak,cedar,brass,signs,PI,half,LIME,CLOTH,STRAW,METAL} from './landmark-joinery.js';
import {PLANK} from './architectural-mesh.js';
import {table} from './relay-cabinetry.js';
import {blind} from './retreat-timber.js';
import {blossomVase} from './retreat-rear-rooms.js';
import {court,hallSeats} from './retreat-plan.js';

const {sin,cos}=Math;
const teaWood=0x70402b,reed=0xb79668,edge=0xcaa375;
const pin=new T.CylinderGeometry(.93,1,1,12);
const ring=new T.TorusGeometry(1,.053,6,32);
const arc=new T.CatmullRomCurve3(Array.from({length:17},(_,i)=>{
  const t=i/16*PI*1.386-.193*PI;
  return new T.Vector3(.428*cos(t),.741+.232*sin(t),-.34*sin(t));
}));
const arms=new T.TubeGeometry(arc,36,.034,8,false);

function chair(m,z){
  m.frame(hallSeats.x+.107,0,z,-half);
  table(m,0,0,.823,.776,.407,'hall-chair');
  m.solid(0,.409,-.348,.68,.589,.056,'chair-back');
  m.box(0x668579,0,.429,.041,.754,.044,.626,CLOTH);
  m.box(cedar,0,.726,-.339,.234,.478,.049,PLANK,-.024);
  m.part(arms,teaWood,0,0,0);
  if(m.near){
    for(const s of signs){
      m.part(pin,gum,s*.407,.568,.059,.026,.263,.026);
      m.part(pin,oak,s*.327,.674,-.209,.029,.457,.029);
      m.part(pin,brass,s*.407,.489,.059,.027,.025,.029,0,0,0,METAL);
      m.box(oak,s*.348,.255,0,.039,.04,.571);
      m.box(ink,s*.091,.712,-.312,.016,.403,.012);
    }
    m.part(ring,0xc4924a,0,.864,-.317,.063,.063,.064);
    m.box(0x926340,0,.672,-.311,.114,.169,.014,PLANK,0,0,PI/4);
  }
  m.reset();
}

function rug(m){
  m.frame(2.846,0,11.369);
  const w=3.817,d=3.542;
  m.box(0x615442,0,.021,0,w,.017,d,CLOTH);
  m.box(0x465b53,0,.031,0,w-.114,.009,d-.119,STRAW);
  m.box(0x947552,0,.037,0,w-.358,.006,d-.366,CLOTH);
  m.box(0xae9268,0,.042,0,w-.45,.006,d-.455,STRAW);
  for(const s of signs){
    for(const u of [.113,.136]){
      m.box(edge,s*(w/2-u),.038,0,.012,.003,d-.224,CLOTH);
      m.box(edge,0,.038,s*(d/2-u),w-.225,.003,.013,CLOTH);
    }
    for(let i=-18;i<=18;i++){
      m.box(0x786543,s*(w/2+.042),.018,i*.092,.123,.012,.038,STRAW);
      if(i%2===0)m.box(0xc2a469,i*.095,.041,s*(d/2-.089),.03,.003,.03,CLOTH,0,PI/4);
    }
  }
  for(const r of [.487,.555])m.part(ring,0x756044,0,.049,0,r,r,.047,half,0,0,CLOTH);
  for(let j=0;j<8;j++){
    const a=j*PI/4;
    m.part(ring,0x6d644b,.264*sin(a),.052,.264*cos(a),.122,.184,.034,half,0,-a,CLOTH);
    m.box(0x6c6252,.634*sin(a),.047,.634*cos(a),.068,.003,.068,CLOTH,0,a+PI/4);
  }
  m.reset();
}

// The pair of horseshoe-back chairs leave a full-width route from the
// entry to the bedroom, the writing table and the wall scroll.
export function reception(m,h){
  const {hall,rear,wallX}=court;
  const mid=(rear+hall)/2,w=rear-hall;
  m.solid(wallX-.081,0,mid,.24,h,w);
  m.frame(wallX,0,mid,half);
  const sill=1.112,head=2.76;
  for(const [a,b] of [[0,sill],[head,h]])m.box(0xcbaf81,0,(a+b)/2,-.112,w,b-a,.199,LIME);
  m.box(gum,0,.23,-.127,w,.459,.232);
  m.box(oak,0,sill,-.128,w,.082,.338,PLANK);
  const unit=w/3;
  for(let j=-1;j<=1;j++){
    const x=j*unit;
    for(const s of signs)m.box(teaWood,x+s*(unit/2-.047),h*.5,-.105,.095,h,.244);
    if(j===0){
      m.box(0xd4ba91,0,(head+sill)*.5,-.104,unit-.165,head-sill,.216,LIME);
      if(m.near){
        for(const s of signs){
          m.box(gum,.898*s,1.939,-.242,.022,1.284,.035);
          m.box(oak,0,1.939+s*.637,-.242,1.797,.027,.032);
        }
        for(const r of [.489,.515])
          m.part(ring,r<.5?oak:gum,0,1.94,-.246,r,r,.211);
        for(let i=0;i<8;i++){
          const a=i*PI/4;
          m.part(ring,0x82643a,.219*sin(a),1.94+.219*cos(a),-.258,.114,.19,.141,0,0,-a);
        }
      }
    }else if(m.near){
      for(let i=-5;i<=5;i++)m.box(gum,x+i*.218,1.94,-.114,.039,head-sill,.056);
      for(let i=0;i<5;i++)m.box(cedar,x,1.258+i*.325,-.109,unit-.179,.026,.064);
      blind(m,x,2.827,-.265,unit-.172,j<0?.513:.267,true);
    }
  }
  m.reset();
  chair(m,hallSeats.first);chair(m,hallSeats.second);
  const z=(hallSeats.first+hallSeats.second)*.5;
  table(m,hallSeats.x+.086,z,.781,1.077,.72,'console');
  if(!m.near)return;
  blossomVase(m,hallSeats.x+.13,.724,z);
  rug(m);
}
