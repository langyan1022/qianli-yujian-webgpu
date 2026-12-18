import * as T from 'three/webgpu';
import { sampleRiverSurfaceY } from '../river.js';
import { setVessel } from '../tea-gesture.js';
import { openAlbum } from './retreat-album.js';
import { riverKoi } from './river-koi.js';

const {sin,cos,PI}=Math;
const {lerp,smoothstep}=T.MathUtils;
const ivory=0xcde0ce;
const up=new T.Vector3(0,1,0);
function solid(parent,geometry,color,x=0,y=0,z=0){
  const material=color?.isMaterial?color:new T.MeshStandardMaterial({color,roughness:.64});
  const mesh=new T.Mesh(geometry,material);
  parent.add(mesh);mesh.position.set(x,y,z);
  return mesh;
}
function cylinder(parent,r1,r2,h,color,x,y,z){
  return solid(parent,new T.CylinderGeometry(r1,r2,h,16),color,x,y,z);
}
function vessel(parent,profile,color){
  const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),28);
  const clay=new T.MeshStandardMaterial({color,roughness:.273,side:T.DoubleSide});
  return solid(parent,geo,clay);
}
export function teaSet(root,guest=false){
  const cup=new T.Group();
  root.add(cup);
  vessel(cup,[[0,-.032],[.026,-.032],[.027,-.027],[.035,-.024],[.047,.007],[.05,.032],
    [.047,.032],[.045,.007],[.032,-.021],[0,-.021]],ivory);
  cylinder(cup,.05,.05,.003,0xb58c4e,0,.031,0);
  cylinder(cup,.039,.038,.004,0x3c666a,0,-.015,0);
  cylinder(cup,.045,.044,.002,0x9c5921,0,.016,0);
  let bowl;
  function soup(){
    const set=new T.Group();root.add(set);
    vessel(set,[[0,-.052],[.041,-.052],[.042,-.044],[.055,-.041],[.074,-.02],[.087,.02],
      [.09,.041],[.086,.041],[.082,.019],[.07,-.018],[.048,-.035],[0,-.035]],0x99bab0);
    cylinder(set,.091,.091,.003,0xad7641,0,.041,0);
    cylinder(set,.084,.083,.006,0xffdb9d,0,.023,0);
    for(let i=0;i<7;i++){
      const a=i*2.4,r=.03+.036*(i%3)*.5;
      const leaf=solid(set,new T.SphereGeometry(.009,6,4),i%3?0x637147:0xc97032,r*cos(a),.026,r*sin(a));
      leaf.scale.set(1.51,.29,.644);leaf.rotation.y=a;
    }
    return set;
  }
  return (s,first)=>{
    const meal=s.spot?.id==='supper',active=meal?(bowl??=soup()):cup;
    cup.visible=false;if(bowl)bowl.visible=false;
    active.visible=!first||s.sip<.962;
    setVessel(active.position,active.quaternion,meal,s.sip,s.tilt,guest);
  };
}

function wateringCan(root){
  const jug=new T.Group();root.add(jug);
  const clay=0x976444;
  vessel(jug,[[0,-.149],[.102,-.149],[.157,-.122],[.181,-.006],[.165,.067],[.092,.104],
    [.087,.133],[.072,.133],[.072,.096],[.143,.051],[.141,-.094],[0,-.094]],clay);
  cylinder(jug,.074,.074,.007,0x453326,0,.076,0);
  cylinder(jug,.181,.18,.019,0x684337,0,.005,0);
  const spout=cylinder(jug,.028,.056,.296,clay,0,.093,-.249);
  spout.rotation.x=-1.088;
  const hoop=solid(jug,new T.TorusGeometry(.179,.018,8,24,PI),0x78502d,0,.041,0);
  hoop.rotation.y=PI/2;
  const tip=new T.Vector3(),matrix=new T.Matrix4();
  const rain=new T.InstancedMesh(new T.SphereGeometry(.008,5,4),
    new T.MeshBasicMaterial({color:0xbfe8f4,transparent:true,opacity:.692,depthWrite:false}),72);
  rain.frustumCulled=false;root.add(rain);
  return s=>{
    jug.position.set(.044,.805-.13*s.pour,-.544);
    jug.rotation.set(-1.089*s.pour,-.256,-.188);
    jug.updateMatrix();
    tip.set(0,.161,-.389).applyMatrix4(jug.matrix);
    rain.visible=s.pour>.34;
    if(!rain.visible)return;
    const reach=Math.max(.184,s.reach+tip.z);
    for(let i=0;i<rain.count;i++){
      const t=(i*.61803+s.elapsed*1.762)%1;
      const r=t*t*.219;
      matrix.makeScale(.915,1+2.016*t,1.14);
      matrix.setPosition(tip.x+r*cos(i*1.975),tip.y*(1-t*t)+.137*t,tip.z-reach*t+r*sin(i*1.975));
      rain.setMatrixAt(i,matrix);
    }
    rain.instanceMatrix.needsUpdate=true;
  };
}

// A segmented cane with a soft tip. Keep the line tied to the deformed
// endpoint. All positions below are in the seated angler's local frame.
function tackle(root){
  const rod=new T.Group();
  root.add(rod);
  cylinder(rod,.018,.023,.56,0x70412b,0,-.039,0);
  const segments=[];
  for(let i=0;i<8;i++){
    const r=.0164-.00158*i;
    const cane=cylinder(rod,r-.00158,r,.401,0xcca85e,0,0,0);
    cylinder(cane,r+.0013,r+.0013,.023,0x64402b,0,-.181,0);
    segments.push(cane);
  }
  const loop=new T.Group();
  root.add(loop);
  cylinder(loop,.014,.017,.138,0xfaf0c4,0,.038,0);
  cylinder(loop,.021,.021,.086,0xc53b20,0,.089,0);
  cylinder(loop,.015,.034,.081,0x452d20,0,-.034,0);
  const line=new T.BufferGeometry();
  const points=new T.BufferAttribute(new Float32Array(25*3),3);
  line.setAttribute('position',points);
  const silk=new T.Line(line,new T.LineBasicMaterial({color:0xf4e5c1,transparent:true,opacity:.876}));
  silk.frustumCulled=false;
  root.add(silk);
  const fish=solid(root,riverKoi(),new T.MeshStandardMaterial({vertexColors:true,roughness:.296,side:T.DoubleSide}));
  const circles=[];
  for(let i=0;i<3;i++){
    const ripple=solid(root,new T.RingGeometry(.949,1,48),
      new T.MeshBasicMaterial({color:0xf4feff,transparent:true,opacity:.65,depthWrite:false}));
    ripple.rotation.x=-PI/2;
    circles.push(ripple);
  }
  const a=new T.Vector3(),b=new T.Vector3(),direction=new T.Vector3(),tip=new T.Vector3();
  return (s,first,p,time)=>{
    const {cast,castTime:t,pull:k}=s;
    rod.position.set(.168,.826+k*.174,-.443+k*.129);
    rod.rotation.x=-1.365+.956*k;
    a.set(0,.213,0);
    const bend=.127+(cast==='bite'?.287+sin(t*11)*.104:cast==='lift'?k*.534:.064*k);
    for(const [i,part] of segments.entries()){
      const angle=bend*((i+1)/8)**2;
      b.copy(a).addScaledVector(direction.set(0,cos(angle),-sin(angle)),.4);
      part.position.lerpVectors(a,b,.5);
      part.quaternion.setFromUnitVectors(up,direction);
      a.copy(b);
    }
    rod.updateMatrix();
    tip.copy(a).applyMatrix4(rod.matrix);
    const water=(x,z)=>sampleRiverSurfaceY(
      p.position[0]+x*cos(p.yaw)-z*sin(p.yaw),
      p.position[2]+x*sin(p.yaw)+z*cos(p.yaw),time)-p.position[1];
    const lift=cast==='lift'?smoothstep(t,0,.914):0;
    const castOut=cast==='cast'?smoothstep(t,.203,1):1;
    const x=lerp(tip.x,.388,castOut)+.078*sin(s.elapsed*1.053);
    const z=lerp(tip.z,-4.816,castOut)+lift*1.727;
    const h=water(x,z);
    const dip=cast==='bite'?.125*(.657+.562*sin(t*11)):0;
    const y=lerp(tip.y-1.18,h+.043,castOut)+sin(castOut*PI)*.471-dip+lift*.823;
    loop.position.set(x,y,z);
    loop.rotation.z=.111*sin(time*1.349)+dip*4.677;
    loop.visible=cast!=='idle'&&cast!=='release';
    silk.visible=loop.visible;
    for(let i=0;i<points.count;i++){
      const u=i/(points.count-1);
      points.setXYZ(i,lerp(tip.x,x,u),lerp(tip.y,y+.134,u)-sin(u*PI)*(.084+(1-castOut)*.288),lerp(tip.z,z,u));
    }
    points.needsUpdate=true;
    fish.visible=cast==='lift'||cast==='release';
    if(fish.visible){
      const release=cast==='release';
      const f=release?t/1.56:0;
      fish.scale.setScalar(s.size);
      fish.position.set(x+sin(t*21)*.036+f*f*1.389,
        release?h-.08-.56*f:h-.226+1.082*sin(PI*t/1.64),release?-3.09-f*1.808:z);
      fish.rotation.set(release?.21:-1.358+smoothstep(t,.748,1.633)*2.498,
        release?2.686+.286*sin(t*13):.366*sin(t*19),sin(t*12)*.3,'YXZ');
    }
    for(const [i,ripple] of circles.entries()){
      const phase=(time*(cast==='bite'?1.15:.386)+i/3)%1;
      ripple.visible=(loop.visible&&y<h+.277)||cast==='release';
      ripple.position.set(x,h+.016,cast==='release'?-3.09:z);
      ripple.scale.setScalar(.062+phase*(cast==='bite'?.709:.472));
      ripple.material.opacity=.74*(1-phase);
    }
  };
}

// Props use the hero's gameplay pose, outside the first-person hidden mesh.
// Allocate their GPU resources only for the activity the player has tried.
export function leisureProps(scene){
  const make={tea:teaSet,fish:tackle,garden:wateringCan,read:node=>openAlbum(node,0,.783,-.683)};
  const root=new T.Group(),sets=new Map();
  root.name='hand-held-leisure';root.visible=false;scene.add(root);
  let active;
  return {update(s,p,time,first){
    root.visible=!!s&&s.weight>.147&&!!make[s.kind];
    if(!root.visible)return;
    if(active!==s.kind){
      if(active)sets.get(active).node.visible=false;
      active=s.kind;
      if(!sets.has(active)){
        const node=new T.Group();
        root.add(node);
        sets.set(active,{node,update:make[active](node)});
      }
      sets.get(active).node.visible=true;
    }
    root.position.fromArray(p.position);
    root.rotation.y=-p.yaw;
    const set=sets.get(active);
    set.node.scale.setScalar(active==='read'?1:smoothstep(s.weight,.147,.682));
    set.update(s,first,p,time);
  }};
}
