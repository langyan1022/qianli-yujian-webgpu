import * as THREE from 'three/webgpu';
import { featherTexture } from '../ground-shade.js';
import {rippleMap} from '../world/river-lanterns.js';

const TAU = Math.PI * 2;
const frac = x => x - Math.floor(x);
const rand = i => frac(Math.sin(i * 37.71 + 1.95) * 46547.53);
const smooth = THREE.MathUtils.smoothstep;

// Paper ribs and the flame-to-cinnabar gradient follow Spectrum / 长安·万家灯火.
// The lanterns are in world space so they stay over the Bian river as the
// player turns, travels by boat, or passes them in flight.
function paperGeometry() {
  const g = new THREE.CylinderGeometry(.45,.29,1.12,12,8);
  const p=g.attributes.position, tex=g.attributes.uv;
  const colors=new Float32Array(p.count*3);
  const light=new THREE.Color(), dark=new THREE.Color(1.68,.115,.018);
  const hot=new THREE.Color(3.9,1.94,.50);
  for(let i=0;i<p.count;i++) {
    const t=THREE.MathUtils.clamp(p.getY(i)/1.12+.5,0,1);
    const curve=.94+.18*Math.sin(t*Math.PI);
    p.setXYZ(i,p.getX(i)*curve,p.getY(i),p.getZ(i)*curve);
    light.copy(dark).lerp(hot,(1-t)**1.41)
      .multiplyScalar((.84+.16*Math.cos(12*Math.PI*tex.getX(i)))*(t>.99?.63:1))
      .toArray(colors,i*3);
  }
  g.setAttribute('color',new THREE.BufferAttribute(colors,3));
  return g;
}

export function createRiverFestival(parent,groundAt,bridgeLanterns=[]) {
  const root=new THREE.Group();
  root.name='zhouqiao-night-lanterns';
  root.visible=false;
  parent.add(root);
  function batch(name,geometry,props,count){
    const mat=new THREE.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false,...props});
    const mesh=new THREE.InstancedMesh(geometry,mat,count);
    mesh.name=name;mesh.frustumCulled=false;mesh.renderOrder=4;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  }
  const count=188;
  const glowMap=featherTexture();
  const paper=batch('silk-lights',paperGeometry(),{vertexColors:true},count);
  const glows=batch('silk-light-bloom',new THREE.PlaneGeometry(),{map:glowMap,blending:THREE.AdditiveBlending,color:0xff7025},count+bridgeLanterns.length);
  const streaks=batch('broken-gold-on-the-bian',new THREE.PlaneGeometry().rotateX(-Math.PI*.5),
    {map:rippleMap(),blending:THREE.AdditiveBlending},count+bridgeLanterns.length);
  const blooms=batch('festival-star-showers',new THREE.PlaneGeometry(),
    {map:glowMap,blending:THREE.AdditiveBlending},2*86*5);
  const beams = Array.from({length:count},(_,i)=>{
    const riverside=i<145;
    const x=riverside ? -268+rand(8*i)*660 : 98+rand(8*i)*314;
    const z=riverside ? groundAt.bianRiverCenterZ(x)+(rand(i*8+1)-.5)*38 : 612+(rand(i*8+1)-.5)*22;
    return {x,z,phase:rand(8*i+2),speed:.012+.012*rand(8*i+3),s:.55+rand(8*i+4)*.87,
      base:riverside&&Math.abs(x)>29?3.7:13.5};
  });
  const burstColors = [new THREE.Color(4,1.76,.46),new THREE.Color(1.45,2.95,3.5),new THREE.Color(3.4,.64,.25)];
  const dummy=new THREE.Object3D(), color=new THREE.Color();
  function put(mesh,i){
    dummy.updateMatrix();
    mesh.setMatrixAt(i,dummy.matrix);
  }
  function uploadVisible(attribute,n){
    attribute.clearUpdateRanges();
    if(n<attribute.count) attribute.addUpdateRange(0,n*attribute.itemSize);
    attribute.needsUpdate=true;
  }
  function end(mesh,n,opacity){
    mesh.visible=n>0; mesh.count=n;
    mesh.material.opacity=opacity;
    if(!n)return;
    uploadVisible(mesh.instanceMatrix,n);
    if(mesh.instanceColor) uploadVisible(mesh.instanceColor,n);
  }
  function update(t,night,hour,camera,rain=0) {
    const strength=smooth(night,.30,.89)*(1-smooth(rain,.3,.85));
    root.visible=!!camera && strength>.025 && hour>=18 && hour<23.5 &&
      Math.abs(camera.x-64)<690 && Math.abs(camera.z-500)<540 && camera.y<275;
    if(!root.visible)return;
    let n=0,k=0;
    for(const a of beams){
      const d=frac(a.phase+t*a.speed);
      const scale=a.s*smooth(d,0,.10)*(1-smooth(d,.76,1));
      if(scale<.055)continue;
      const x=a.x+d*9+Math.sin(t*.41+a.phase*31)*1.2,y=a.base+68*d,z=a.z+d*5;
      const dx=camera.x-x,dz=camera.z-z,dist=Math.hypot(dx,dz);
      if(dist>490)continue;
      const yaw=Math.atan2(dx,dz);
      dummy.rotation.set(0,yaw,.105*Math.sin(t*1.3+31*a.phase),'YXZ');
      dummy.position.set(x,y,z);dummy.scale.setScalar(scale);
      put(paper,n);
      dummy.rotation.set(-Math.atan2(camera.y-y,dist),yaw,0,'YXZ');
      dummy.scale.setScalar(scale*(5.4+.22*Math.sin(t*4.2+a.phase*18)));
      dummy.position.y-=scale*.25;
      put(glows,n++);
      // Intersect the camera-to-mirrored-light ray with y=0. The river
      // spline masks dry land. Each footprint fragments across the ripples.
      if(camera.y<=.1 || dist>335)continue;
      const ratio=camera.y/(camera.y+y);
      const px=camera.x-dx*ratio, pz=camera.z-dz*ratio;
      if(Math.abs(pz-groundAt.bianRiverCenterZ(px))>groundAt.bianRiverHalfWAt(px)-3)continue;
      dummy.position.set(px,.095,pz);
      dummy.rotation.set(0,yaw,0);
      dummy.scale.set(scale*(2.65+.32*Math.sin(t*3+a.x)),1,scale*Math.min(20,3+dist*.12));
      put(streaks,k++);
    }
    end(paper,n,strength);
    for (const [x,y,z,s=1] of bridgeLanterns) {
      const dx=camera.x-x,dz=camera.z-z,dist=Math.hypot(dx,dz);
      if(dist>302)continue;
      const yaw=Math.atan2(dx,dz);
      dummy.position.set(x,y,z);
      dummy.rotation.set(-Math.atan2(camera.y-y,dist),yaw,0,'YXZ');
      const haze=s*(2.31+3.047*smooth(dist,9,54)+.164*Math.cos(t*3+x+z));
      dummy.scale.setScalar(haze);
      put(glows,n++);
      if(camera.y<=.09||dist>195)continue;
      const fraction=camera.y/(camera.y+y);
      const px=camera.x-dx*fraction,pz=camera.z-dz*fraction;
      if(Math.abs(pz-groundAt.bianRiverCenterZ(px))>groundAt.bianRiverHalfWAt(px)-1.12)continue;
      if(Math.abs(px)<26.1&&Math.abs(pz-460)<33)continue;
      dummy.position.set(px,.063,pz);
      dummy.rotation.set(0,yaw,0);
      const ripples=.962+.134*Math.sin(t*2.71+z+px*.12);
      dummy.scale.set((1.75+dist*.017)*s*ripples,1,s*Math.min(15.0,1.642+dist*.177)*ripples);
      put(streaks,k++);
    }
    end(glows,n,strength*.58);end(streaks,k,strength*.81);

    // Staggered shells. Spherical directions, delayed trails and gravity
    // follow the festival in Spectrum, at a smaller real-time particle count.
    let stars=0;
    for(let b=0;b<2;b++){
      const cycle=t/10.8+b*.20,age=frac(cycle)*10.8;
      if(age>3.7||hour<19||hour>=22.4||rain>.12)continue;
      const seed=Math.floor(cycle)*19+b;
      const x0=35+125*rand(seed+12), z0=groundAt.bianRiverCenterZ(x0);
      const y0=59+25*rand(seed);
      const col=burstColors[(Math.floor(cycle)+b)%3];
      dummy.rotation.set(0,Math.atan2(camera.x-x0,camera.z-z0),0);
      for(let j=0;j<86;j++){
        const y=2*(j+.5)/86-1,ang=2.399963*j+seed;
        const r=Math.sqrt(1-y*y), radius=26*(.62+rand(seed*300+j)*.38);
        for(let l=0;l<5;l++){
          const a=age-.05*l;
          if(a<0)continue;
          const u=a-.8,fade=(1-smooth(u,.91,2.8))*(1-l*.17);
          if(fade<.03)continue;
          if(u<0){
            if(j>0)continue;
            dummy.position.set(x0,4+(y0-4)*(1-(1-a/.8)**2),z0);
          }else{
            const f=radius*(1-Math.exp(-u*2));
            dummy.position.set(x0+Math.cos(ang)*r*f,y0+y*f-4.9*u*u,z0+Math.sin(ang)*r*f);
          }
          dummy.scale.setScalar((u<0?3.5:1.86)*Math.sqrt(fade));
          blooms.setColorAt(stars,color.copy(col).multiplyScalar(fade));
          put(blooms,stars++);
        }
      }
    }
    end(blooms,stars,strength);
  }
  return {root,update};
}
