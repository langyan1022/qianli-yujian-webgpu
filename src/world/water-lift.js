import * as THREE from 'three/webgpu';
import {isInsideUrbanCityZone} from './urban-zones.js';

// Paddies are drawn before the civic platforms, at a time when they have no
// colliders yet. Leave ground for their perimeter, apron and approach.
const terraces = [
  [4736,1010,64,62], [112,1114,64,62], [-2836,-1596,64,62],
  [1320,952,72,86],
];

export function reservedDryLand(x,z,pad=0) {
  return isInsideUrbanCityZone(x,z) ||
    terraces.some(([cx,cz,w,d])=>Math.abs(x-cx)<w+pad && Math.abs(z-cz)<d+pad);
}

const minSlope = .005;
const maxSlope = .275;

// Work BACK from the sluice. The head at a station is bounded both by the
// land below it and by the next span's waterline. Never put an uphill stream
// on a hillside. Reject lines needing a long viaduct or a submerged landing.
export function planLift(inlets,targets,groundAt,blocked) {
  let best = null;
  const occupied = (x,z) => blocked(x,z,2.5) || groundAt.collisionGuard?.pointNearRoad(x,z,1.65);
  for(const inlet of inlets) {
    const {bankX:bx,bankZ:bz}=inlet;
    if(occupied(bx,bz))continue;
    const dx=bx-inlet.wheelX,dz=bz-inlet.wheelZ;
    const run=Math.hypot(dx,dz);
    if(run<1)continue;
    for(const [endX,endZ] of targets) {
      const length=Math.hypot(endX-bx,endZ-bz);
      if(length<4 || length>144 || (best && length>=best.score))continue;
      const spans=Math.max(2,Math.ceil(length/3.6)), ds=length/spans;
      const ux=(endX-bx)/length,uz=(endZ-bz)/length;
      // Keep the return trough clear of the turning wheel.
      if(ux*dx+uz*dz<-.18*run)continue;
      const route=[];
      let bad=false;
      for(let k=0;k<=spans;k++) {
        const x=bx+ux*ds*k,z=bz+uz*ds*k;
        const g=groundAt(x,z);
        if(!(g>.24 && g<9.85) || occupied(x,z)) {bad=true;break;}
        route.push({x,z,g,y:g+.37});
      }
      if(bad) continue;
      let timber=0;
      for(let k=spans-1;k>=0;k--) {
        const a=route[k], b=route[k+1];
        const mx=(a.x+b.x)*.5, mz=(a.z+b.z)*.5, mid=groundAt(mx,mz);
        if(!(mid>.24) || occupied(mx,mz)) {bad=true;break;}
        // The centre of the beam must clear convex slopes as well.
        a.y=Math.max(a.y,b.y+ds*minSlope,2*(mid+.255)-b.y);
      }
      if(bad) continue;
      for(let k=1;k<=spans;k++) {
        const p=route[k];
        p.y=Math.max(p.y,route[k-1].y-ds*maxSlope);
        timber+=Math.max(0,p.y-p.g-1);
      }
      const head=route[0].y;
      if(route[spans].y-route[spans].g>1 || head>10 || head-route[0].g>9.25)continue;
      const score=length+head*8+timber*1.6;
      if(best && best.score<=score)continue;
      const radius=Math.max(2.05,(head+.79)/1.81);
      const clear=Math.max(run,radius+3.36);
      const wheelX=bx-dx*clear/run, wheelZ=bz-dz*clear/run;
      if(groundAt(wheelX,wheelZ)>-.14 || groundAt(wheelX+dx*radius/run,wheelZ+dz*radius/run)>.24)continue;
      if(groundAt.scoopWaterwheels?.some(w=>Math.hypot(w.x-wheelX,w.z-wheelZ)<radius+w.radius+2))continue;
      best={wheelX,wheelZ,bankX:bx,bankZ:bz,radius,route,head,score};
    }
  }
  return best;
}

// Raised catch box and jointed timber flume. Each trestle follows the land
// under its two feet. The water between them follows the hydraulic grade.
export function buildFlume(root,lift,groundAt,builders,mats,water) {
  const {route}=lift;
  const timber=mats.timber??mats.darkWood;
  const reed=mats.bamboo??mats.wood??timber;
  const {box,beam}=builders;
  const dx=route[1].x-route[0].x,dz=route[1].z-route[0].z;
  const yaw=Math.atan2(dx,dz),c=Math.cos(yaw),s=Math.sin(yaw);
  const pos=(p,x,y,z=0)=>[p.x+c*x+s*z,p.y+y,p.z-s*x+c*z];
  const beamAt=(v,w,r,material=timber)=>beam(root,v,w,r,material,6);
  const deck=(p,x,y,z,w,h,l,mat,pitch=0)=>{
    const plank=box(root,[w,h,l],pos(p,x,y,z),mat);
    plank.rotation.set(pitch,yaw,0,'YXZ');
  };
  const trestle=(p,half,off=0)=>{
    const left=pos(p,-half,-.2,off), right=pos(p,half,-.2,off);
    const a=pos(p,-half*1.26,0,off), b=pos(p,half*1.26,0,off);
    a[1]=groundAt(a[0],a[2])-.24;
    b[1]=groundAt(b[0],b[2])-.24;
    beamAt(a,left,.079);
    beamAt(b,right,.079);
    beamAt(pos(p,-half-.13,-.17,off),pos(p,half+.13,-.17,off),.083);
    if(p.y-p.g>1.35) {
      const bottom=.58*(p.y-p.g);
      beamAt(pos(p,-half*1.13,-bottom,off),right,.058,reed);
      beamAt(pos(p,half*1.13,-bottom,off),left,.058,reed);
      if(bottom>1.8)beamAt(pos(p,-half*1.17,-bottom,off),pos(p,half*1.17,-bottom,off),.062);
    }
  };
  const p=route[0];
  deck(p,0,-.115,0,2.22,.14,2.22,timber);
  deck(p,0,.025,-1.06,2.21,.28,.10,timber);
  for(const side of [-1,1]){
    trestle(p,.91,side*.92);
    deck(p,side*1.065,.025,0,.13,.28,2.22,timber);
    deck(p,side*.68,.025,1.06,.86,.28,.10,timber);
  }
  const uv=[],xyz=[],ix=[];
  for(let i=0;i<route.length;i++) {
    const a=route[i],b=route[i+1];
    if(i)trestle(a,.36);
    const cut=i>0?0:1;
    for(const side of [-.19,.19]){
      xyz.push(...pos(a,side,0,cut));
      uv.push(side<0?0:1,i);
    }
    if(!b)continue;
    const dz=Math.hypot(a.x-b.x,a.z-b.z),dy=a.y-b.y;
    const pitch=Math.atan2(dy,dz), len=Math.hypot(dz,dy);
    const mid=[(dz+cut)*.5,-dy*(1+cut/dz)*.5];
    const j=i*2;
    ix.push(j,j+2,j+1,j+1,j+2,j+3);
    deck(a,0,mid[1]-.121,mid[0],.50,.09,len+.045-cut,timber,pitch);
    for(const side of [-.218,.218]){
      deck(a,side,mid[1]-.01,mid[0],.067,.225,len+.056-cut,timber,pitch);
    }
  }
  const surface=new THREE.BufferGeometry();
  surface.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  surface.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  surface.setIndex(ix);
  surface.computeVertexNormals();
  const stream=new THREE.Mesh(surface,water);
  stream.name='covered-field-flume';
  stream.receiveShadow=true;
  root.add(stream);
}
