import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { architecturalMesh } from './ward-mesh.js';
import { SHAFT, WRAP, BAIL, wellKit } from './windlass.js';

const {PI,sin,cos}=Math, TAU=PI*2;
const clay=0x523223, stone=0x948f7e, edge=0xbdb69f, shadow=0x665e50;
const pine=0x946342, oak=0x583b2c, iron=0x443b34;
const circular=new THREE.CylinderGeometry(1,1,1,16);
const stake=new THREE.CylinderGeometry(.82,1,1,8);
const rim=new THREE.CylinderGeometry(1,1,1,32,1,true);
function turned(m,color,x,z,profile,n=16){
  const g=new THREE.LatheGeometry(profile.map(point=>new THREE.Vector2(...point)),n);
  m.part(g,color,x,0,z);
  g.dispose();
}

// The porch and the public well use the same carved blocks. Here the
// bail is tied to the reel at rest a little below the lip.
export function wellAtRest(){
  const {base,reel,line,bucket}=wellKit();
  const y=.361;
  reel.translate(0,SHAFT,0);
  bucket.translate(0,y,WRAP);
  line.scale(1,SHAFT-y-BAIL,1).translate(0,y+BAIL,WRAP);
  const pieces=[base,reel,line,bucket];
  const result=mergeGeometries(pieces);
  pieces.forEach(p=>p.dispose());
  return result;
}

export const seats=[[-1.05,0],[1.05,0],[0,-1.05],[0,1.05]];
export function teaStones(){
  const m=architecturalMesh();
  turned(m,stone,0,0,[[.41,0],[.443,.033],[.443,.126],[.356,.15],[.32,.246],
    [.224,.41],[.296,.557],[.421,.626],[.423,.69]],12);
  turned(m,edge,0,0,[[0,.681],[.649,.681],[.696,.716],[.696,.786],[.675,.812],[0,.812]],28);
  m.part(rim,shadow,0,.748,0,.697,.017,.697);
  for(const [x,z] of seats){
    turned(m,stone,x,z,[[.248,0],[.273,.034],[.261,.078],[.202,.135],[.255,.254],
      [.238,.319],[.196,.362],[.218,.398],[.225,.43]],12);
    turned(m,edge,x,z,[[.209,.39],[.283,.403],[.292,.452],[.271,.477],[0,.477]],16);
    for(const h of [.075,.377])m.part(circular,shadow,x,h,z,h<.1?.264:.214,.019,h<.1?.264:.214);
  }
  return m.finish();
}

function teaBowls(m,x,z,angle,n){
  m.frame(x,.812,z,angle);
  m.box(oak,0,.016,0,.473,.032,.263);
  for(let i=-2;i<=2;i++)m.box(pine,0,.034,i*.046,.451,.011,.042);
  const colors=[0x9fb3a2,0xddd3ad,0x92ab9e,0x87a598];
  for(let i=0;i<n;i++){
    const u=(i%2)*.124-.155,v=.061*(i<2?1:-1);
    turned(m,colors[i],u,v,[[.027,.039],[.026,.054],[.047,.076],[.055,.105],
      [.052,.108],[.048,.105],[.041,.079],[.012,.063],[0,.063]],12);
    m.part(circular,0x79532a,u,.089,v,.045,.004,.045);
  }
  turned(m,0x624949,.12,0,[[.052,.039],[.056,.054],[.084,.077],[.086,.111],[.069,.158],
    [.053,.166],[.066,.172],[.062,.182],[.025,.194],[.019,.216],[0,.219]],20);
  const loop=new THREE.TorusGeometry(.046,.009,5,12);
  m.part(loop,clay,.201,.114,0,.742,1,1);
  loop.dispose();
  m.part(stake,clay,.113,.133,.083,.018,.116,.018,.792);
}

export function teaSetting(game){
  const m=architecturalMesh();
  if(!game){
    teaBowls(m,.112,.091,.207,4);
    // A rolled bamboo mat and the folded cover of a book.
    m.frame(-.217,.812,-.205,-.475);
    m.box(0xd9c8a3,0,.016,0,.249,.032,.328);
    m.box(0x334642,0,.034,0,.255,.006,.334);
    m.box(0xe5d6b6,.077,.038,-.072,.042,.003,.14);
    for(let j=0;j<4;j++)m.box(0xc3b08a,-.105,.039,(j-1.5)*.087,.042,.004,.008);
    m.part(stake,0xaa8557,-.181,.045,0,.048,.432,.048,PI/2);
    return m.finish();
  }
  teaBowls(m,0,-.417,.034,2);
  m.frame(0,.812,.083,-.029);
  m.box(0xaa7546,0,.041,0,.566,.082,.591);
  m.box(0xc79d5e,0,.084,0,.563,.007,.588);
  for(let i=-9;i<=9;i++){
    m.box(0x4a3424,i*.028,.088,0,.0016,.001,.522);
    m.box(0x4a3424,0,.088, i*.029,.504,.001,.0016);
  }
  const moves=[[-6,-6],[5,6],[5,-5],[-6,5],[-4,6],[-4,4],[-5,4],[-5,3],[-5,5],[3,-6],
    [5,2],[6,-2],[5,-3],[-1,5],[0,6],[6,5],[-7,2],[0,1],[-3,-4],[5,4],[6,4],[5,3]];
  const piece=new THREE.SphereGeometry(1,8,5);
  moves.forEach(([x,z],i)=>m.part(piece,i%2?0xe1d9be:0x1d2123,x*.028,.095,z*.029,.013,.007,.014));
  piece.dispose();
  for(const sign of [-1,1]){
    turned(m,clay,.412*sign,0,[[.049,0],[.079,.027],[.085,.079],[.069,.105],[.063,.105],[.072,.07]],16);
    m.part(circular,sign<0?0xe5dcbf:0x242427,.412*sign,.088,0,.071,.015,.071);
  }
  return m.finish();
}

export function bedFrame(w,d){
  const m=architecturalMesh();
  const planks=[oak,0x735238,0x86624b];
  for(const sign of [-1,1]){
    const n=Math.ceil(w/1.76),k=Math.ceil(d/1.94);
    for(let i=0;i<n;i++)m.box(planks[(i+1+sign)%3],w*((i+.5)/n-.5),.109,sign*(d-.117)/2,
      w/n-.009,.217+.013*sin(i*13+sign),.071);
    for(let j=0;j<k;j++)m.box(planks[(j+1-sign)%3],sign*(w-.12)/2,.108,(d-.182)*((j+.5)/k-.5),
      .072,.211+.012*sin(j), (d-.182)/k-.009);
    for(let i=0;i<=n*2;i++)m.part(stake,0xb78554,(w-.16)*(i/(n*2)-.5),.142,sign*(d-.234)/2,
      .036,.27+.105*sin(i*2.17)**2,.036,.05,0,.14*cos(i+sign));
    for(let j=1;j<k*2;j++)m.part(stake,pine,sign*(w-.237)/2,.128,d*(j/(k*2)-.5),.043,.349,.038,0,0,.11*sign);
  }
  for(let i=1;i<Math.round(w/1.91);i++)m.box(oak,w*(i/Math.round(w/1.91)-.5),.158,0,.112,.062,d-.19);
  return m.finish();
}

export function dyeWorks(){
  const m=architecturalMesh(),wood=[0x734833,0x5a3422,0x85523a,0x704734];
  for(let i=0;i<3;i++){
    const r=[.849,.878,.764][i], h=[1.138,1.246,.986][i];
    m.frame((i-1)*1.771,0,i===1?-.605:.263);
    const stave=new THREE.LatheGeometry([[.774,0],[.897,.064],[1,.913],[1,.984],[.992,1],[.919,1],
      [.913,.985],[.904,.92],[.827,.237]].map(q=>new THREE.Vector2(...q)),2,.004,TAU/24-.008);
    for(let j=0;j<24;j++)m.part(stave,wood[(j+i)%4],0,0,0,r,h,r,0,j*TAU/24);
    stave.dispose();
    for(const y of [.132,.735,.957]){
      const b=r*(.898+.125*y);
      m.part(rim,iron,0,h*y,0,b,.062,b);
      for(let j=0;j<10;j++){
        const a=j*TAU/10;
        m.part(stake,0x86684c,sin(a)*b,h*y,cos(a)*b,.013,.019,.013,PI/2,a);
      }
    }
    m.part(rim,oak,0,h*.433,0,r*.874,h*.866,r*.874);
    m.part(circular,[0x273d47,0x65251b,0x875536][i],0,h*.863,0,r*.944,.027,r*.944);
    const angle=i%2?.381:-.384;
    m.part(stake,0xab845e,.066,h*1.19,-.103,.041,h*.984,.041,.091,.038,angle);
    m.box(pine,.066+.44*h*sin(angle),h*1.19-.44*h*cos(angle),-.149,.172,.371,.052,.091,.038,angle);
    m.box(pine,0,h+.029,.453,r*1.962,.058,.149);
  }
  m.frame(0,0,1.19);
  for(let i=0;i<6;i++)m.box(i%2?pine:oak,.028,.119,(i-2.5)*.121,3.484,.048,.112);
  for(const s of [-1,1])m.box(oak,1.48*s,.051,0,.147,.102,.726);
  return m.finish();
}
