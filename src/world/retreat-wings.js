import * as T from 'three/webgpu';
import { joinery, oak, cedar, gum, ink, half, PI, signs, STONE, LIGHT, LIME, STRAW, METAL, CLOTH, PAINT } from './landmark-joinery.js';
import { rearRooms } from './retreat-rear-rooms.js';
import { court } from './retreat-plan.js';
import { PLANK } from './architectural-mesh.js';
import { table,kettle,cakes } from './relay-cabinetry.js';
import { blind,cane,lantern,rafters } from './retreat-timber.js';

const {sin,cos}=Math;
const extra=court.outer-court.inner;
const timber=0x61422b,cream=0xc6b188,tea=0x6e9683,redClay=0x914e32;
const rod=new T.CylinderGeometry(1,1,1,12);
const pebble=new T.SphereGeometry(1,12,7);
const rim=new T.TorusGeometry(1,.066,6,24);
const clay=pts=>new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),22);
const jar=clay([[0,0],[.112,0],[.17,.176],[.176,.241],[.151,.297],[.077,.332],
  [.072,.361],[.091,.371],[.091,.39],[.065,.39],[.058,.343],[.139,.277],[.138,.198],[.09,.042],[0,.042]]);
const iron=clay([[0,0],[.137,.016],[.244,.081],[.317,.194],[.332,.27],
  [.317,.271],[.302,.203],[.241,.109],[.135,.038],[0,.026]]);
function storageJar(m,x,y,z,r,tone){
  m.part(jar,tone,x,y,z,r,r,r,0,0,0,PAINT);
  m.part(rod,oak,x,y+.406*r,z,.101*r,.035*r,.101*r);
  m.part(rod,ink,x,y+.435*r,z,.037*r,.034*r,.037*r);
  m.part(rim,0xb1926c,x,y+.162*r,z,.169*r,.169*r,.477*r,half);
}
function firewood(m,x,z){
  m.solid(x,0,z,.81,.55,.889,'logs');
  for(let j=0;j<4;j++)for(let i=0;i<5-j;i++){
    const y=.074+j*.139,v=z+(i-(4-j)*.5)*.159,r=.076+.006*sin(i+j);
    const u=x+.04*sin(13*i-7*j);
    m.part(rod,gum,u,y,v,r,.71,r,0,0,half);
    if(m.near)m.part(rod,i%2?0xbf8750:0xbd9867,u-.356,y,v,r*.857,.014,r*.857,0,0,half);
  }
}

function range(m,x,z){
  m.frame(x,0,z);
  m.solid(0,0,0,1.076,.994,1.781,'stove');
  m.box(0x83776b,0,.072,0,1.078,.144,1.779,STONE);
  m.box(0xc2a47f,.064,.457,0,.935,.662,1.746,LIME);
  m.box(0x736757,0,.84,0,1.129,.143,1.854,STONE);
  m.box(0x352920,-.417,.387,0,.034,.527,1.567,LIME);
  for(let i=0;i<5;i++)for(let j=-3;j<=3;j++){
    if(i<3&&j!==0&&Math.abs(j)!==3)continue;
    m.box([0x8e674d,0x814f38,0x955943,0x91604e][(i+3+j)%4],-.48,.211+i*.131,j*.248,.14,.126,.24,STONE);
  }
  for(const s of signs){
    m.part(iron,0x363532,0,.774,s*.431,1,1,1,0,0,0,METAL);
    m.part(rod,0x332b25,0,.915,s*.431,.375,.021,.375,0,0,0,METAL);
    if(!m.near)continue;
    for(const side of signs)m.part(rim,ink,.342*side,1.033,s*.431,.079,.067,.936,.14,half,0,METAL);
    m.part(rod,0xda8432,-.483,.186,s*.372,.107,.036,.117,0,0,0,LIGHT);
    for(let j=0;j<3;j++)m.part(rod,j===1?0xa04922:ink,-.543,.234+j*.056,s*.372+.076*cos(2*j),
      .046,.38,.046,.168,.117*j,half-.14,0);
  }
  if(m.near){
    for(let k=0;k<6;k++)m.part(rod,k%2?0xa67b42:0xc29450,0,1.053+k*.031,.431,.315-k*.044,.032,.315-k*.044,0,0,0,STRAW);
    m.box(gum,0,1.273,.431,.126,.069,.043);
    m.part(rod,0xb9a869,0,.996,-.431,.294,.012,.294,0,0,0,PAINT);
    m.part(rod,oak,-.192,1.202,-.441,.013,.517,.013,.1,0,.563);
    m.source(-.609,.398,-.334,.145);
  }
  m.reset();
}

function kitchen(m){
  range(m,1.589+extra,1.384);
  m.frame(extra,0,0);
  firewood(m,1.647,2.859);
  table(m,1.695,-1.39,.886,2.88,.917,'counter');
  m.reset();
  const centre=court.dining-court.wingX;
  table(m,centre,-.36,1.381,.849,.738,'table');
  for(const z of [.392,-1.112])table(m,centre,z,.635,.434,.442,'stool');
  if(!m.near)return;
  m.frame(extra,0,0);
  m.box(0xc3945e,1.573,.954,-1.223,.449,.074,.723,PLANK,0,.087);
  m.box(0xa6a4a1,1.5,1.054,-1.136,.012,.119,.229,METAL,0,-.167);
  m.part(rod,gum,1.473,1.091,-.917,.021,.25,.021,half,-.167);
  for(let i=0;i<3;i++)storageJar(m,1.635,.92,-2.534+i*.302,.764-.105*i,i===0?tea:i===1?0x684437:redClay);
  for(let i=0;i<4;i++)m.part(iron,0xd8cea3,1.549,.922+i*.036,-.338,.368,.371,.368,0,0,0,PAINT);
  for(let i=0;i<2;i++){
    m.box(cedar,1.956,1.583+i*.497,1.394,.369,.058,1.648);
    for(const s of signs)m.strut([2.104,1.302+i*.497,1.394+.682*s],
      [1.818,1.561+i*.497,1.394+.682*s],.048,.046,oak);
    for(let j=0;j<5;j++)storageJar(m,1.953,1.612+i*.497,.778+.306*j,.631+.112*cos(i*7+j*11),[tea,redClay,gum][(i+j)%3]);
  }
  // Braids of garlic and bundles of drying greens hook over a split cane.
  cane(m,1.508,2.398,-1.53,3.149,.036,'z');
  for(const u of [.523,2.47])cane(m,1.508,2.667,-u,.561,.014);
  for(let i=0;i<7;i++){
    const z=-2.747+.385*i,y=2.242-.117*cos(i*1.386);
    m.part(rod,gum,1.508,(y+2.415)/2,z,.007,2.415-y,.007);
    for(let k=0;k<9;k++){
      const a=2.417*k;
      if(i%2)m.part(pebble,0xebe0b4,1.508+.041*cos(a),y-k*.046,z+.041*sin(a),.054,.069,.055);
      else m.part(pebble,k%2?0x67773c:0x53633b,1.508+.041*cos(a),y-.146,z+.072*sin(a),
        .039,.142+.052*cos(k),.024,.41*sin(a),a,.389*cos(a),CLOTH);
    }
  }
  m.reset();
  for(const s of signs){
    m.part(iron,0xb6c4ac,centre-.225,.741,-.36+.244*s,.284,.31,.284,0,0,0,PAINT);
    m.part(rod,0xf6dda0,centre-.225,.802,-.36+.244*s,.079,.008,.079,0,0,0,PAINT);
    for(let j=0;j<7;j++){
      const a=j*2.411,r=.034+.031*sin(3.2*a);
      m.part(pebble,j%4?0x6b7233:0xbe6228,centre-.225+r*cos(a),.807,-.36+.244*s+r*sin(a),
        .008,.007,.016,0,a);
    }
    for(let i=0;i<2;i++)m.part(rod,ink,centre-.06+i*.024,.75,-.36+.236*s,.006,.242,.006,half,.127);
  }
  cakes(m,centre+.244,.74,-.357);
  storageJar(m,.727,0,2.891,1.434,0x724d34);
  storageJar(m,.104,0,2.979,1.726,0x5c6351);
  for(let j=0;j<3;j++){
    const x=-1.775+j*.513,r=.192+.039*sin(j*2);
    for(let k=0;k<10;k++){
      const a=k*PI/5;
      m.part(pebble,j===1?0x888046:0xb47331,x+r*.523*sin(a),r*.864,2.856+r*.523*cos(a),
        .514*r,r*.876,r*.473,0,a);
    }
    m.part(rod,0x585232,x,r*1.735,2.856,.023,.117,.024,.37);
  }
}
function library(m){
  // Eight shallow herb drawers, wrapped manuscripts and two inkstones.
  m.frame(-extra,0,0);
  m.solid(-1.836,0,.577,.691,2.341,3.887,'library');
  for(let i=-2;i<=2;i++)m.box(timber,-1.836,1.171,.577+i*.956,.672,2.343,.061);
  for(let j=0;j<=5;j++)m.box(cedar,-1.836,.089+j*.443,.577,.683,.069,3.895);
  table(m,-1.804,-2.437,.712,1.262,.716,'sideboard');
  m.frame(-.713,0,-.477);
  table(m,.426,-1.729,2.223,1.016,.771,'desk');
  table(m,.454,-.879,1.049,.439,.439,'stool');
  m.reset();
  if(!m.near)return;
  m.frame(-extra,0,0);
  for(let k=0;k<4;k++){
    const z=.577+(k-1.5)*.956;
    for(let j=0;j<5;j++){
      const y=.126+j*.443;
      if(j<2){
        m.box(0x854e2d,-1.752,y+.182,z,.572,.371,.846);
        m.box(0xd4bc86,-1.461,y+.237,z,.008,.109,.289,CLOTH);
        m.part(rim,0x9f7543,-1.429,y+.114,z,.054,.054,.536,0,half,0,METAL);
      }else if((j+k)%3===1)storageJar(m,-1.836,y,z,.96,k%2?tea:redClay);
      else for(let i=0;i<7;i++){
        const color=[0x4e665b,0x465868,0xb39364,0x78543d][(k+j+i)%4];
        m.box(color,-1.769,y+.028+i*.054,z+.033*sin(i+j),.461,.05,.498,CLOTH);
        m.box(cream,-1.754,y+.028+i*.054,z+.033*sin(i+j),.443,.034,.497,STRAW);
      }
    }
  }
  kettle(m,-1.751,.717,-2.485,tea);
  m.frame(-.713,0,-.477);
  m.box(0xe2cda1,.426,.777,-1.776,1.317,.009,.661,CLOTH);
  for(const s of signs)m.part(rod,0xb69863,.426+s*.678,.807,-1.776,.048,.838,.048,half);
  m.part(rod,0x393c38,1.327,.799,-1.622,.103,.042,.131,0,0,0,STONE);
  m.part(rod,0x8f582f,1.146,.79,-1.546,.01,.332,.01,half,-.487);
  for(let i=0;i<9;i++)cane(m,-.478,.818+.069*Math.floor(i/3),-1.677+(i%3)*.13,.438,.039,'x',cream,false);
  m.reset();
  for(const x of [-1.467,-.865,.12,.628,1.441]){
    const d=2+.819*sin(11*x);
    m.part(rod,0xc8b078,x,1.912,3.186,.072,1.214,.072,0,0,half);
    m.box(0xd6bd8c,x,1.897-d*.227,3.196,.371,d*.454,.037,STRAW);
    m.part(rod,oak,x,1.897-d*.454,3.182,.039,.419,.039,0,0,half);
  }
}
function wing(near,side){
  const m=joinery(near);
  const h=side>0?3.093:3.165;
  const {wingFront:front,wingBack:back,inner,outer,wingZ}=court;
  const rear=court.rear-wingZ,width=inner+outer,x=side*(outer-inner)/2;
  const length=rear-front,mid=(front+rear)*.5;
  m.dais(x,0,mid,width+.449,length+.522);
  m.solid(x,-.951,mid,width+.425,.942,length+.492,'base');
  m.wall({x,z:back,w:width,h,bays:3,beams:timber,tone:cream,blank:true});
  m.solid(x,0,back,width,h,.213);
  const wall=outer*side,courtyard=-inner*side;
  m.wall({x:wall,z:back/2,w:back,h,turn:half*side,bays:2,beams:timber,tone:cream,blank:true});
  m.solid(wall,0,back/2,.218,h,back);
  m.frame(wall,0,front/2,half);
  m.rail(0,0,0,-front,timber,.955);
  blind(m,0,h-.229,0,-front-.23,.717,true);
  m.reset();
  for(const u of [wall,courtyard]){
    for(const z of [front,0,back,rear]){
      m.post(u,z,0,h-.193,.113,timber);
      if(near)for(const dir of signs){
        if(z===front&&dir<0||z===rear&&dir>0)continue;
        m.strut([u,h-.718,z],[u,h-.18,z+.518*dir],.091,.079,oak);
      }
    }
    m.box(timber,u,h-.17,mid,.188,.219,length+.302);
  }
  for(const z of [front,back,rear])m.box(timber,x,h-.176,z,width+.233,.203,.181);
  if(side<0){
    m.wall({x,z:front,w:width,h,bays:3,beams:timber,tone:cream});
    m.solid(x,0,front,width,h,.203);
    m.frame(x,0,front-.213,PI);
    for(const u of [-width/2,0,width/2])m.box(timber,u,h*.5,0,.159,h,.167);
    m.box(timber,0,.337,0,width,.679,.101);
    m.box(cedar,0,.735,0,width+.086,.114,.164);
    for(const u of [-width/4,width/4]){
      m.screen(u,1.733,.012,2.179,1.458,0x947852);
      m.box(timber,u,2.573,.108,2.368,.13,.374);
    }
    m.reset();
    m.frame(inner,0,front/2,half);
    m.rail(0,0,0,-front,timber,.869);
    blind(m,0,h-.271,0,-front-.313,1.048,true);
    m.reset();
    m.frame(inner,0,2.893,half);
    m.rail(0,0,0,1.154,timber,.869);
    m.reset();
  }else blind(m,x,h-.287,front,width-.497,.558,true);
  if(near){
    const n=Math.round((length+.45)/.243),step=(length+.45)/n;
    for(let i=0;i<n;i++)m.box(i%4===1?0x876345:0x977053,x,.002,
      front-.225+(i+.5)*step,width+.257,.021,step-.005,PLANK);
    for(const z of [front+.362,back-.553,rear-.624])lantern(m,courtyard,h-.746,z,.163);
  }
  if(side>0)kitchen(m);else library(m);
  rearRooms(m,h,side);
  const rise=side>0?1.913:2.138;
  rafters(m,x,mid,h,length+1.742,width+1.546,rise,half);
  m.roof(x,h,mid,length+1.742,width+1.546,rise,{straw:true,turn:half,end:.827});
  return {geometry:m.finish(),...m.site};
}
export const openKitchen=near=>wing(near,1);
export const study=near=>wing(near,-1);
