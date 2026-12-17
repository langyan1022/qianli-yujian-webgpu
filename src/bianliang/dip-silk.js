import * as T from 'three/webgpu';
import {pose} from '../world/citizen-pose.js';
import {hold} from '../world/hand-prop.js';
import {liquor,vatReach} from './dye-tools.js';
import {fabricUV,pigments} from './dye-pattern.js';

const {sin,cos,PI,max}=Math;
const {smoothstep}=T.MathUtils;
const rod=new T.CylinderGeometry(.0137,.0137,.874,14).rotateZ(PI/2);
const wood=new T.MeshStandardMaterial({color:0xa77037,roughness:.672});
const drops=new T.SphereGeometry(.0092,6,5).scale(.96,1.318,.96);
const clothW=.384,cols=14,rows=22,band=6;
const X=new T.Vector3(1,0,0);
const point=new T.Vector3(),part=new T.Object3D();
const R=.0158;

// A real grasp goes diagonally across the palm. Fit the rod axis in
// wrist space through the gap between thumb and curled fingers. The
// contact passed to the arm solver includes this fixed wrist rotation.
export function bambooGrips(small){
  return [1,-1].map(s=>{
    const axis=new T.Vector3(1,.4*s,(small?.26:.19)*s).normalize();
    const turn=new T.Quaternion().setFromUnitVectors(axis,X);
    const center=new T.Vector3(0,small?.086:.0915,small?-.0345:-.036);
    return {center,axis,turn,contact:center.clone().applyQuaternion(turn)};
  });
}

function rinsingSilk(dye){
  const g=new T.BufferGeometry(),uvs=[],rgb=[],index=[];
  const count=(rows*2+band+1)*(cols+1);
  for(let j=0;j<=rows*2+band;j++){
    const f=Math.max(0,Math.abs(j-rows-band*.5)-band*.5)/rows;
    for(let k=0;k<=cols;k++){
      fabricUV(uvs,dye,k/cols,.491+f*.501);
      const shade=(j>rows?.6:.83)-.364*f;
      rgb.push(shade,shade,shade);
      if(j===0||k===0)continue;
      const n=j*(cols+1)+k;
      index.push(n-cols-2,n-cols-1,n,n,n-1,n-cols-2);
    }
  }
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage));
  g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setIndex(index);
  g.boundingSphere=new T.Sphere(new T.Vector3(0,.847,.738),.968);
  return g;
}

export function dyeStick(p,atlas,dye,stir){
  const {actor}=p;
  const stick=new T.Mesh(rod,wood);
  stick.name='dipping-rod';
  const silk=new T.Mesh(rinsingSilk(dye),atlas);
  silk.name='double-layer-wet-silk';
  const drip=new T.InstancedMesh(drops,new T.MeshStandardMaterial({
    color:pigments[dye],roughness:.196,metalness:.127}),7);
  drip.name='droplets-of-dye';
  drip.instanceMatrix.setUsage(T.DynamicDrawUsage);
  drip.boundingSphere=silk.geometry.boundingSphere;
  actor.add(stick,silk,drip);
  const grips=bambooGrips(p.key==='song-peasant-woman');
  p.dipping={stick,silk,drip,grips,stir};
}

function dipping(p,time,high){
  const {stick,silk,drip,stir}=p.dipping;
  const {x,y,z}=stick.position;
  const g=silk.geometry,a=g.attributes.position;
  const reach=y-liquor+.033;
  for(let j=0;j<=rows*2+band;j++){
    const f=max(0,Math.abs(j-rows-band*.5)-band*.5)/rows;
    const angle=PI*T.MathUtils.clamp((j-rows)/band,0,1);
    const ease=f*f;
    for(let k=0;k<=cols;k++){
      const d=k/cols-.5;
      const X=x+clothW*d*(1-.076*f)+.031*ease*sin(time+5*d);
      const Y=y+R*sin(angle)-reach*f;
      const Z=z+R*cos(angle)+f*(.139+.163*high+.024*sin(d*26+3*f+time*2)+.037*f*cos(angle));
      a.setXYZ(j*(cols+1)+k,X,Y,Z);
    }
  }
  g.computeVertexNormals();
  g.attributes.normal.setUsage(T.DynamicDrawUsage);
  a.needsUpdate=true;
  if(!drip.visible)return;
  const centre=z+.139+.163*high;
  stir?.(vatReach-centre,x,time);
  let count=0;
  for(let i=0;i<7;i++){
    // Free fall from a crease. Abort a drop already under the surface.
    const age=(time*1.867+i*.143)%1;
    const h=y-.067-4.905*(age*.449)**2;
    if(h<liquor+.009)continue;
    part.position.set(x+sin(1.7*i)*.196,h,z+.045+.13*age);
    part.scale.set(.71,.41+.944*age,.71);part.updateMatrix();
    drip.setMatrixAt(count++,part.matrix);
  }
  drip.count=count;
  drip.instanceMatrix.needsUpdate=true;
}

export function dipSilk(p,t,detail){
  const {stick,drip,grips}=p.dipping;
  const time=t+p.i*2.685,cycle=time/5.782;
  const f=cycle-Math.floor(cycle);
  const high=smoothstep(f,.127,.492)-smoothstep(f,.627,.944);
  const beat=sin(time*3.598);
  const lift=.96+.476*high+.024*beat;
  const z=.538-.093*high+.018*sin(2.075*time);
  const x=.039*sin(1.617*time);
  const lean=.384-high*.322,turn=.125*sin(2.279*time);
  pose(p,t,0,0,lean,turn,.362-.239*high,.312,.296,lift,z);
  stick.position.set(x,lift,z);
  stick.castShadow=detail;
  for(let i=0;i<2;i++){
    const s=i?-1:1;
    point.set(x+.305*s,lift,z);
    const {contact,turn}=grips[i];
    hold(p,i,point.x,point.y,point.z,-s,0,0,null,-.543+.49*high,-.898,contact);
    p.rig.arms[i].wrist.quaternion.multiply(turn);
  }
  drip.visible=detail;
  dipping(p,time,high);
}
