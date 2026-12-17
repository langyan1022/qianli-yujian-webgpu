import * as T from 'three/webgpu';
import {PI,signs,PAINT,STRAW,CLOTH} from '../world/landmark-joinery.js';
import {footed,desk,shelf,lamp} from './court-cabinetry.js';
import {flowerVase} from './flower-seller.js';
import {feastSetting} from './wine-tables.js';
import {yard as k} from './outer-plan.js';
import {paperTop,manuscripts} from './manuscript.js';

const {cos,sin}=Math;
const plait=new T.TorusGeometry(1,.029,5,21);
const drop=new T.IcosahedronGeometry(1);
const wicker=new T.LatheGeometry([[.01,.018],[.277,.016],[.314,.069],[.343,.352],
  [.351,.459],[.324,.461],[.298,.396],[.256,.04],[0,.04]].map(v=>new T.Vector2(...v)),18);
const cone=new T.CylinderGeometry(.263,.538,1.086,12);
const stalk=new T.CylinderGeometry(.009,.014,1.145,4);
const seeds=new T.SphereGeometry(1,16,7);
const straw=[0xb88645,0xbf974d,0xb8883e,0xc5a556];
const glaze=[0x74a398,0xc0b69a,0x819394,0x604133];
export const writingDesk={u:4.691,v:.193},banquet={u:-4.733,v:.362};

// The flower seller uses a different finish atlas. Here the petals
// are diffuse and the vessels celadon, in the same draw as the woodwork.
function vase(m,u,y,v,seed,h){
  const painter={strut:m.strut,part(g,tone,x,a,z,w,b,d,rx,ry,rz,j){
    m.part(g,tone,x,a,z,w,b,d,rx,ry,rz,j===2?PAINT:CLOTH);
  }};
  flowerVase(painter,u,y,v,seed,glaze[seed%4],h);
}

export function measure(m,x,y,z,seed,full=true){
  m.part(wicker,0x976737,x,y,z,1,1,1);
  m.solid(x,y,z,.651,.481,.651,'grain-hamper');
  if(full)m.part(seeds,0xbda065,x,y+.438,z,.322,.138,.322,0,0,0,STRAW);
  if(!m.near)return;
  for(let i=0;i<9;i++){
    const s=.315+.005*i;
    m.part(plait,i%2?0x895325:0xbc935c,x,y+.065+i*.0485,z,s,.529,s,PI*.5);
  }
  for(let i=0;i<20;i++){
    const a=i*2*PI/20;
    m.strut([x+.309*cos(a),y+.058,z+.309*sin(a)],
      [x+.351*cos(a),y+.452,z+.351*sin(a)],.019,.014,0xc2995c);
  }
  if(full)for(let j=0;j<72;j++){
    const r=.037*Math.sqrt(j),theta=j*2.4+seed;
    const h=.443+.138*Math.sqrt(1-(r/.322)**2);
    m.part(drop,straw[(j+seed)%4],x+r*cos(theta),y+h,z+r*sin(theta),.015,.009,.033,.36,theta);
  }
}

export function sheaf(m,x,y,z,seed){
  m.part(cone,0xae8c46,x,y+.536,z,1,1,1,0,0,0,STRAW);
  m.solid(x,y,z,.891,1.289,.891,'cut-wheat');
  for(const h of [.578,.661]){
    const s=.582-h*.27;
    m.part(plait,0x6f4b2a,x,y+h,z,s,.86,s,PI*.5);
  }
  for(let j=0;j<(m.near?65:14);j++){
    const a=j*2.4+seed,r=.048*Math.sqrt(j);
    const lean=-.629*r,h=.831+.059*cos(a*3);
    const u=x+r*cos(a),v=z+r*sin(a);
    const color=straw[j%4];
    if(m.near)m.part(stalk,color,u,y+h-.229,v,.748,1.013,.748,0,-a,-lean);
    const rim=r*.689;
    m.part(drop,color,x+rim*cos(a),y+h+.461,z+rim*sin(a),.051,.214,.045,0,-a,-lean);
  }
}

export function flowerBench(m,u,y,v,seed){
  footed(m,u,v,y,3.981,1.027,.831,true);
  if(m.near)for(let i=0;i<5;i++){
    const j=seed+i,b=i%2?.13:-.192;
    vase(m,u+.753*(i-2),y+.843,v+b,j,.883+.276*cos(j*1.77));
  }
}

export function fitGardenHall(m,p,y){
  if(!m.near)return;
  const {seed}=p;
  for(const s of signs){
    shelf(m,5.273*s,y,-2.879,3.657,seed+s,s<0||p.id==='yichun');
    lamp(m,s*7.299,y,2.417);
    m.box(p.trim,s*.961,y+.01,0,.137,.018,6.949,CLOTH);
    m.box(0xb99358,s*.925,y+.021,0,.026,.006,6.927,PAINT);
  }
  m.box(0x885243,0,y+.007,0,1.821,.013,6.947,CLOTH);
  desk(m,writingDesk.u,y,writingDesk.v,seed);
  m.frame(banquet.u,y,banquet.v);
  feastSetting(m,seed%3);
  m.reset();
  if(p.id==='yujin'){
    for(const s of signs){
      m.frame(s*7.518,y,-1.417);
      footed(m,0,0,0,1.493,.812,.904);
      vase(m,0,.921,0,seed+s,.938);
      m.reset();
    }
  }else if(p.id==='yichun')flowerBench(m,-5.146,y,2.752,seed+17);
  else for(let i=0;i<4;i++)measure(m,3.126+i*.926,y,2.621,seed+i,i!==2);
}

export function gardenRegister(root,p,light){
  const pose=new T.Matrix4().makeTranslation(writingDesk.u,k.terrace+paperTop+.003,writingDesk.v);
  manuscripts(light)(root,[pose],p.id);
}
