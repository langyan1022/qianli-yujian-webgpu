import * as T from 'three/webgpu';
import { METAL,PAINT,signs } from './landmark-joinery.js';

const {sin,cos,PI}=Math;
const lacquer=0x502419,rosewood=0x6d3020,horn=0x39231d,pearl=0xe7dbaf;
const pin=new T.CylinderGeometry(1,1,1,9);
const bud=new T.SphereGeometry(1,8,6);
const crown=t=>.094-.029*t*t;
const width=x=>.191+.014*(.52-x)-.012*(x+.22)**2;
const offset=-.48;
const matHeight=.012;
const deck=.672;

// A D pentatonic tuning. The bass strings use the longer, far side of
// the soundboard. The right hand plays between each bridge and the nut.
const scale=[0,2,4,7,9];
export function course(i){
  const t=(i-10)*.087;
  const z=offset+t*.187;
  const bridge=-.44+.041*i-.011*sin(i*.446);
  return {index:i,z,y:matHeight+deck+crown(t)+.061,bridge,frequency:73.416*2**(Math.floor(i/5)+scale[i%5]/12)};
}

const strings=Array.from({length:21},(_,i)=>course(i));
const ray=new T.Raycaster(),a=new T.Vector3(),b=new T.Vector3(),ndc=new T.Vector2();

// Project the two real string segments. Unlike a screen-space keyboard,
// this works when the player rotates the camera or leans over the table.
export function pickCourse(camera,rect,spot,x,y){
  ndc.set(2*(x-rect.left)/rect.width-1,1-2*(y-rect.top)/rect.height);
  ray.setFromCamera(ndc,camera);
  const {ray:r}=ray;
  r.origin.sub(spot);
  r.origin.applyAxisAngle(T.Object3D.DEFAULT_UP,spot.yaw);
  r.direction.applyAxisAngle(T.Object3D.DEFAULT_UP,spot.yaw);
  let choice=-1,best=.0118**2;
  for(const string of strings){
    a.set(string.bridge,string.y,string.z);
    const t=(string.index-10)*.087;
    for(const end of [-.668+.051*t*t,.644]){
      b.set(end,string.y-.013,string.z);
      const distance=r.distanceSqToSegment(a,b);
      if(distance<best){best=distance;choice=string.index;}
    }
  }
  return choice;
}

function strip(m,color,x0,x1,curve,segments=24){
  const g=new T.PlaneGeometry(1,1,1,segments);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=i%2?x1:x0,u=Math.floor(i/2)/segments;
    const [y,z]=curve(x,u);
    p.setXYZ(i,x,deck+y,offset+z);
  }
  // Plane rows here run from the near binding to the far binding.
  for(let i=0;i<g.index.count;i+=3){
    const j=g.index.getX(i+1);
    g.index.setX(i+1,g.index.getX(i+2));g.index.setX(i+2,j);
  }
  g.computeVertexNormals();
  m.part(g,color);
}
function blossom(m,x,z){
  const u=(z-offset)/width(x),y=deck+crown(u)+.002;
  const angle=Math.atan(.058*u/width(x));
  for(let k=0;k<5;k++){
    const a=2*PI*k/5;
    m.part(bud,pearl,x+.008*cos(a),y-.008*sin(a)*angle,z+.008*sin(a),.008,.0017,.0049,angle,-a,0,PAINT);
  }
  m.part(bud,0xc19257,x,y+.002,z,.004,.0018,.004,0,0,0,METAL);
}

export function verandaZheng(m){
  // A hollow cambered paulownia top, black binding and lacquered end caps.
  const top=(x,u)=>[crown(1-2*u),width(x)*(1-2*u)];
  strip(m,0xc58c56,-.68,.68,top);
  for(const s of signs){
    const x=.766*s;
    strip(m,rosewood,x-.086,x+.086,top);
    strip(m,0xc89558,.687*s-.003,.687*s+.003,(x,u)=>[crown(1-2*u)+.001,width(x)*(1-2*u)]);
    for(let j=0;j<3;j++){
      const z=offset+s*(.014+j*.041);
      blossom(m,s*(.765+.019*sin(4*j)),z);
    }
    m.box(horn,x,.705,offset,.173,.064,width(x)*2);
    // Round over the cap and the two long rails.
    for(let j=0;j<16;j++){
      const a=(j-7.5)/8;
      m.box(rosewood,.837*s,deck+crown(a)*.5,offset+width(x)*a,.033,crown(a),width(x)/7.96);
    }
    m.strut([-.847,deck+.033,offset+s*width(-.847)],[.847,deck+.033,offset+s*width(.847)],.071,.017,lacquer);
    for(const y of [.013,.057])m.strut([-.848,deck+y,offset+s*(width(-.847)+.009)],
      [.848,deck+y,offset+s*(width(.847)+.009)],.003,.003,0xc19455,METAL);
    for(let i=0;i<18;i++){
      const a=i/9-1,b=a+1/9;
      const nut=t=>[s<0?-.668+.051*t*t:.644,deck+crown(t)+.041,offset+t*.174];
      m.strut(nut(a),nut(b),.012,.02,horn);
    }
  }
  m.box(lacquer,0,deck+.008,offset,1.499,.015,.341);
  for(let i=0;i<21;i++){
    const {bridge:x,z,y:aboveFloor}=course(i);
    const y=aboveFloor-matHeight;
    const t=(i-10)*.087,u=(z-offset)/width(x),lo=deck+crown(u)-.001;
    // Each movable bridge has two splayed feet, an open throat and a
    // separate bone saddle. The two string segments really meet the saddle.
    for(const s of signs){
      m.strut([x,lo+.009,z+.019*s],[x,y-.008,z],.011,.011,rosewood);
      m.box(horn,x,lo+.004,z+.019*s,.018,.011,.016);
    }
    m.box(pearl,x,y-.005,z,.013,.009,.013,PAINT);
    const color=i%5===3?0x5c9b91:i<9?0xdab77c:0xf9e7c1;
    const w=.0028-.000055*i;
    for(const s of signs){
      const end=s<0?-.668+.051*t*t:.644;
      const p=[end,deck+crown(t)+.048,z];
      const q=[end+s*.036,deck+crown(t)+.003,z];
      m.strut([x,y,z],p,w,w,color,PAINT);
      m.strut(p,q,w,w,color,PAINT);
      m.part(pin,0xb59462,q[0],q[1],z,.004,.009,.004,0,0,0,METAL);
    }
  }
}
