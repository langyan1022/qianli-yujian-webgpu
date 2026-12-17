import * as THREE from 'three/webgpu';
import {coachSeat} from './coach-dimensions.js';

const vec=()=>new THREE.Vector3();
const STEPS=20, SIDES=5;
const hand=vec(),bit=vec(),m1=vec(),m2=vec(),a=vec(),b=vec();
const rootInverse=new THREE.Matrix4(),point=vec(),tangent=vec(),u=vec(),v=vec(),dir=vec();
const shaft=vec();
let material;

function anchor(p,object,x,y,z){
  return object.localToWorld(p.set(x,y,z)).applyMatrix4(rootInverse);
}

// Two reins plus the stirrup leathers or the links to the shafts. All four
// move in a single local buffer. A polyline would disappear at a grazing angle.
export function drivingLines(horse,rider,back,head,coach){
  const pos=new THREE.BufferAttribute(new Float32Array(4*(STEPS+1)*SIDES*3),3);
  const norm=new THREE.BufferAttribute(new Float32Array(pos.array.length),3);
  const geo=new THREE.BufferGeometry(),indices=[];
  for(let row=0;row<4;row++)for(let i=0;i<STEPS;i++)for(let j=0;j<SIDES;j++) {
    const start=((STEPS+1)*row+i)*SIDES,l=start+j,r=start+(j+1)%SIDES;
    indices.push(l,r,l+SIDES,r,r+SIDES,l+SIDES);
  }
  geo.setAttribute('position',pos.setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal',norm.setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(indices);
  geo.boundingSphere=new THREE.Sphere(vec().set(0,1.39,0),3.1);
  const mesh=new THREE.Mesh(geo,material??=new THREE.MeshStandardMaterial({color:0x4c2a19,roughness:.59}));
  mesh.name='driving-lines';
  mesh.receiveShadow=true;
  horse.add(mesh);
  function line(row,p0,p1,p2,p3,radius) {
    let index=(STEPS+1)*SIDES*row;
    for(let i=0;i<=STEPS;i++) {
      const t=i/STEPS,s=1-t;
      point.copy(p0).multiplyScalar(s**3).addScaledVector(p1,3*t*s*s)
        .addScaledVector(p2,3*t*t*s).addScaledVector(p3,t**3);
      tangent.subVectors(p1,p0).multiplyScalar(s*s).addScaledVector(dir.subVectors(p2,p1),2*s*t)
        .addScaledVector(dir.subVectors(p3,p2),t*t).normalize();
      if(!i)u.set(Math.abs(tangent.x)<.8?1:0,Math.abs(tangent.x)<.8?0:1,0);
      u.addScaledVector(tangent,-u.dot(tangent)).normalize();
      v.crossVectors(tangent,u);
      for(let j=0;j<SIDES;j++) {
        const angle=2*Math.PI*j/SIDES;
        dir.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));
        norm.setXYZ(index,dir.x,dir.y,dir.z);
        dir.multiplyScalar(radius).add(point);
        pos.setXYZ(index++,dir.x,dir.y,dir.z);
      }
    }
  }
  function update(vehicle,phase,rest){
    horse.updateWorldMatrix(true,false);
    rootInverse.copy(horse.matrixWorld).invert();
    for(let i=0;i<2;i++){
      const s=i?-1:1;
      anchor(hand,rider.palms[i],0,.072,-.026);
      anchor(bit,head,.114*s,1.454,1.113);
      const slack=.022+rest*.089+.01*Math.cos(4*Math.PI*phase);
      if(coach){
        anchor(m1,back,s*.5,1.47-slack,-.598);
        anchor(m2,back,s*.387,1.611-slack,.637);
      }else{
        m1.copy(hand).lerp(bit,.32);
        m2.copy(hand).lerp(bit,.76);
        m1.x+=s*.185;m2.x+=s*.129;
        m1.y-=slack;m2.y-=slack;
      }
      line(i,hand,m1,m2,bit,.0105);
      if(coach){
        const [,,x,y]=coachSeat(vehicle._carriageStyle);
        anchor(shaft,coach,x*vehicle.scale*(vehicle._bodyScale??1)*s,y*vehicle.scale*(vehicle._bodyScale??1),2.221*vehicle.scale*(vehicle._bodyScale??1));
        anchor(a,back,.369*s,1.066,.095);
        m1.copy(a).lerp(shaft,.34);m2.copy(a).lerp(shaft,.68);
        m2.y-=.015;
        line(i+2,a,m1,m2,shaft,.029);
      }else{
        anchor(a,back,.262*s,1.373,.046);
        anchor(b,rider.toes[i].hoop,0,.152,0);
        anchor(m1,back,.345*s,1.31,.076);
        m2.copy(a).lerp(b,.73);m2.x+=.022*s;
        line(i+2,a,m1,m2,b,.022);
      }
    }
    pos.needsUpdate=norm.needsUpdate=true;
  }
  return {mesh,update};
}
