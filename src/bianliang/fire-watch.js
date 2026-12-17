import * as T from 'three/webgpu';
import {station as g,watchHeight as deck,level,postHouses} from './fire-watch-plan.js';
import {stationStairs,registerStation} from './fire-watch-stairs.js';
import {joinery,cedar,oak,ink,gum,brass,signs,half,PI,BRICK,STONE,METAL,PAINT,PAVING}
  from '../world/landmark-joinery.js';
import {plaque,verandah} from './estate-joinery.js';
import {buildingSeries} from './workshop.js';
import {hang} from './music-gate.js';
import {patrolStore,ledger} from './patrol-store.js';
import {manuscripts,paperTop} from './manuscript.js';

const ash=0x726b5e,cold=0x605e56,cap=0x847968;
const palette={wood:0x603925,trim:0x304e4f,roof:0x3e4546,red:0x883a24};
const pitch=3.429,end=5.538;
const shaft=new T.CylinderGeometry(1,1,1,14);
const finish=(m,plan)=>({geometry:m.finish(),site:m.site,plan});

function slit(m,x,y,z,w,h,open=false){
  const {box}=m;
  if(!open)box(ink,x,y,z,w+.14,h+.106,.109);
  for(const s of signs){
    box(cap,x,y+s*(h/2+.084),z+.027,w+.436,.152,.473,STONE);
    box(cold,x+s*(w/2+.041),y,z+.048,.114,h+.041,.182,STONE);
    box(gum,x,y+s*(h/2-.063),z+.046,w+.061,.097,.108);
  }
  if(!m.near)return;
  if(!open)m.screen(x,y,z+.026,w,h,0x77694e);
  else{
    for(const s of signs){
      box(oak,x+s*.382,y,z-.208,.091,1.457,.073);
      for(const t of signs){
        m.strut([x,y+t*.471,z-.246],[x+s*.356,y,z-.246],.043,.052,cedar);
      }
    }
  }
  const n=Math.floor(w/.212);
  for(let i=0;i<n;i++){
    box(gum,x+w*((i+.5)/n-.5),y,z+.095,.047,h-.109,.052);
  }
  box(ink,x,y-.059,z+.116,w,.054,.061);
}

// Open the wall through its entire thickness behind the lattice. A
// view from the landing and a view from the lane use the same opening.
function brickBays(m,back,base,h,span){
  let cursor=base;
  const depth=.466;
  function wall(y){
    if(y>cursor)m.box(cold,0,(y+cursor)*.5,-depth*.5,span,y-cursor,depth,BRICK);
  }
  for(const floor of back?[1,3]:[2]){
    const y=floor*level+1.721;
    wall(y-.741);
    const jamb=1.091+.5025;
    for(const s of signs){
      m.box(cold,s*(pitch+jamb)*.5,y,-.233,pitch-jamb,1.482,depth,BRICK);
      if(!m.near)continue;
      const x=s*1.091;
      for(const k of signs){
        m.box(cap,x,y+k*.795,-.44,1.352,.133,.589,STONE);
        m.box(gum,x+k*.53,y,-.334,.073,1.534,.291);
        m.box(ink,x,y+k*.68,-.404,1.134,.094,.192);
        m.box(cedar,x,y+k*.46,-.273,.983,.053,.062);
      }
    }
    m.box(cold,0,y,-.233,1.177,1.482,depth,BRICK);
    cursor=y+.741;
  }
  wall(h);
}

// A brick header carries the upper storeys. Alternating stone faces sit
// proud only at the quoins and at the meeting of two courses.
function frontWall(m,back){
  const {box}=m;
  const span=2*pitch,h=deck-.291;
  const jamb=1.879;
  m.frame(0,0,back?-end:end,back?PI:0);
  const base=back?0:3.576;
  brickBays(m,back,base,h,span);
  m.solid(0,base,-.233,span,h-base,.466,'watch-brick');
  for(const s of signs){
    if(!back){
      const x=s*(jamb+pitch)*.5;
      box(0x686358,x,base*.5,-.233,pitch-jamb,base,.466,BRICK);
      m.solid(x,0,-.233,pitch-jamb,base,.473,'watch-gate');
      box(ash,x,.264,-.126,pitch-jamb+.196,.537,.747,STONE);
      box(cap,x,.589,-.091,pitch-jamb+.243,.126,.857,STONE);
      box(cap,s*(jamb+.044),1.984,-.196,.223,3.054,.695,STONE);
      box(gum,s*1.844,1.799,-.424,.132,3.621,.211);
      if(m.near)hang(m,s*2.507,3.144,.605,.173,.248);
    }else{
      box(ash,s*.5*pitch,.271,-.152,pitch-.008,.546,.718,STONE);
      box(cap,s*.5*pitch,.593,-.093,pitch+.043,.107,.831,STONE);
    }
    for(let i=0;i<10;i++){
      const y=.804+i*1.207;
      box(i%2?ash:cold,s*(pitch-.189),y,.032,.466,.317,.118,STONE);
    }
  }
  if(!back){
    box(ink,0,3.538,-.199,4.283,.322,.835);
    box(oak,0,3.752,.111,4.996,.131,.313);
    for(const s of signs){
      box(palette.trim,0,3.416,s*.337-.218,4.318,.114,.213,PAINT);
      m.bracket(s*1.828,3.263,-.163);
      box(cedar,s*2.503,3.153,.361,.081,.081,.792);
    }
    m.solid(0,3.13,-.068,4.278,.683,.858,'lintel');
  }
  const levels=back?[0,1,2,3]:[1,2,3];
  for(const floor of levels){
    const broad=(floor%2===1)===back,y=level*floor;
    if(broad){
      for(const s of signs)slit(m,s*1.091,y+1.721,.018,1.005,1.482,true);
    }else if(back||floor>1)slit(m,0,y+1.721,.017,.716,1.101);
    if(floor>0){
      box(ash,0,y-.239,.066,span+.174,.204,.239,STONE);
      box(ink,0,y-.081,.126,span+.261,.104,.214);
    }
  }
  m.reset();
}

function sideWall(m,s){
  const {box}=m;
  m.frame(s*pitch,0,0,s*half);
  const h=deck-.287;
  box(0x635e54,0,h*.5,-.606,2*end-.929,h,1.211,BRICK);
  m.solid(0,0,-.601,2*end-.928,h,1.205,'watch-pier');
  box(ash,0,.249,.074,2*end+.124,.501,.311,STONE);
  box(cap,0,.551,.151,2*end+.187,.115,.312,STONE);
  for(let i=1;i<4;i++){
    const y=level*i;
    box(ash,0,y-.239,.066,2*end+.179,.204,.238,STONE);
    box(ink,0,y-.081,.126,2*end+.264,.104,.214);
    if(i===1)continue;
    for(let j=-1;j<=1;j++){
      slit(m,j*3.237,y+1.476+j*.31*s*(i===2?-1:1),.022,.672,1.106);
    }
  }
  if(m.near){
    for(let j=0;j<4;j++){
      box(gum,(j%2?1:-1)*4.208,j*level+2.497,-1.225,.096,.088,1.106);
      hang(m,(j%2?1:-1)*4.208,j*level+2.476,-1.582,.145,.176);
    }
  }
  m.reset();
}

function lookout(m,detail){
  const {box,part}=m;
  const {deckX:a,deckZ:b,span:c}=g;
  const u=2*g.lane,h=3.806;
  function planks(cx,cz,w,d){
    box(0x6c422a,cx,deck-.162,cz,w,.324,d);
    if(!m.near)return;
    const n=Math.ceil(w/.336);
    for(let i=1;i<n;i++){
      box(ink,cx+w*(i/n-.5),deck-.009,cz,.012,.023,d-.026);
    }
  }
  planks(-a*.5,0,a,b*2);
  planks((a+u)*.5,0,a-u,b*2);
  for(const s of signs)planks(u*.5,(b+c)*.5*s,u,b-c);
  for(const s of signs){
    box(ink,0,deck-.312,s*(b-.064),a*2+.164,.224,.217);
    box(ink,s*(a-.038),deck-.29,0,.269,.207,b*2);
    for(let j=-3;j<=3;j++){
      const z=j*1.71;
      box(gum,s*3.447,deck-.398,z,2.524,.252,.215);
      m.strut([s*3.372,deck-1.618,z],[s*4.409,deck-.437,z],.229,.193,cedar);
      if(m.near){
        box(ink,s*3.469,deck-.92,z,.341,1.232,.254);
        box(brass,s*3.674,deck-.877,z,.082,.126,.142,METAL);
      }
    }
    // Keep the crossheads away from the hole for the last flight.
    box(cedar,0,deck-.429,5.597*s,7.863,.224,.347);
    for(let i=-2;i<=2;i++){
      m.strut([i*1.477,deck-1.283,5.388*s],[i*1.477,deck-.454,6.016*s],.166,.184,oak);
    }
  }
  const ax=a-.318,bz=b-.376;
  verandah(m,detail,palette,deck,ax,bz,h,3,{balcony:true});
  for(const s of signs){
    m.frame(s*ax,deck,0,s*half);
    m.rail(0,0,0,2*bz/3-.17,palette.wood,.977);
    m.reset();
  }
  // Three sides of the opening have guard rails. The south edge
  // leads straight onto the landing at the head of the stair.
  for(const x of [0,u]){
    m.frame(x,deck,0,half);
    for(const s of signs)m.rail(s*c*.5,0,0,c,palette.wood,.972);
    for(let j=-1;j<=1;j++)box(ink,j*c,.481,0,.126,1.113,.131);
    m.reset();
  }
  m.rail(u*.5,deck,-c,u,palette.wood,.971);
  m.roof(0,deck+h+.306,0,14.752,11.972,3.881,
    {tone:palette.roof,trim:palette.trim,turn:half});
  if(m.near){
    // A cast bronze time bell, suspended from the western beam.
    const y=deck+h-.219,z=-3.854,x=-3.326;
    box(ink,x,y,z,1.892,.184,.257);
    part(shaft,ink,x,y-.392,z,.042,.627,.042,0,0,0,METAL);
    const bronze=new T.LatheGeometry([[.001,0],[.239,-.04],[.321,-.114],[.359,-.43],
      [.375,-.641],[.463,-.791],[.458,-.836],[.399,-.832],[.281,-.312],[.001,-.212]]
      .reverse().map(([r,y])=>new T.Vector2(r,y)),28);
    part(bronze,0x805d35,x,y-.652,z,1,1,1,0,0,0,METAL);
    const band=new T.TorusGeometry(.361,.019,6,28);
    for(let i=0;i<3;i++)part(band,brass,x,y-1.02-.123*i,z,1+.012*i,1+.012*i,1+.012*i,half,0,0,METAL);
  }
}

function watchTower(near,detail){
  const m=joinery(near),{box}=m;
  const plan={d:0,red:palette.red};
  box(0x766e61,0,-.208,0,g.halfX*2-.052,.281,g.halfZ*2-.041,STONE);
  box(0x90836d,0,-.081,0,g.halfX*2,.162,g.halfZ*2,PAVING);
  frontWall(m,false);frontWall(m,true);
  for(const s of signs)sideWall(m,s);
  stationStairs(m);
  lookout(m,detail);
  m.roof(0,3.891,5.841,8.691,2.542,1.358,{tone:palette.roof,gable:true});
  for(const s of signs){
    m.strut([s*3.005,2.827,5.397],[s*3.005,3.862,6.84],.129,.15,gum);
    box(ink,s*3.005,3.818,6.089,.234,.197,2.064);
  }
  plaque(m,plan,3.401,6.736,3.089,.78);
  box(gum,0,3.773,6.624,6.343,.166,.243);
  return finish(m,plan);
}

export function firePosts(ctx,reserve){
  const {palaces:kit,groundAt}=ctx;
  const add=buildingSeries(kit),paper=manuscripts(ctx.settlementLight);
  kit.firePosts=postHouses;
  for(const p of postHouses){
    const {x,z,label}=p;
    reserve(x,z,8.111,12.862);
    const yard=add({x,y:g.floor,z},0,'fire-watch-tower',0,watchTower,label,143);
    registerStation(yard);
    const office=add({x:x+ledger.side,y:g.floor,z},-half,'watch-register',0,
      near=>patrolStore(near,true),undefined,65);
    paper(office,[new T.Matrix4().makeTranslation(ledger.x,paperTop,ledger.z)],'register');
    add({x:x-ledger.side,y:g.floor,z},half,'watch-buckets',0,near=>patrolStore(near,false),undefined,65);
    groundAt.addPavedZone?.(x-7,x+7,z-11,z+11);
    groundAt.collisionGuard?.registerObstacle({
      x,z,width:g.halfX*2+.634,depth:g.halfZ*2+.741,yaw:0,kind:'fire-post',ref:yard,
    });
  }
}
