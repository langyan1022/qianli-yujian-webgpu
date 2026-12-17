import * as THREE from 'three/webgpu';
import { uploadInstances } from '../instance-upload.js';
import {paperLotus} from './paper-lotus.js';

const smooth=THREE.MathUtils.smoothstep;
const rand=i=>THREE.MathUtils.euclideanModulo(Math.sin(21.775*i)*17713.941,1);

// Shape the lower half of the glow to die off before it intersects
// the water plane, including at a shallow viewing angle.
function candleMap(){
  const size=96, pixels=new Uint8Array(size*size*4);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=(i+.5)/size-.5,y=(j+.5)/size-.5;
    const r=x*x+y*y;
    const a=Math.max(0,1-4*r);
    const offset=(j*size+i)*4;
    pixels.fill(255,offset,offset+3);
    pixels[offset+3]=255*a*a*(.27+.73*Math.exp(-r*67))*smooth(y,-.146,-.011);
  }
  const t=new THREE.DataTexture(pixels,size,size);
  t.magFilter=t.minFilter=THREE.LinearFilter;
  t.needsUpdate=true;
  return t;
}

export function rippleMap(){
  const w=64,h=128, data=new Uint8Array(w*h*4);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const u=(i+.5)/w-.5, v=(j+.5)/h-.5;
    const x=(u+.239*(rand(j)-.5)+.057*Math.sin(24*v))/(.25+.75*rand(j+22));
    const a=Math.max(0,1-4*(x*x+v*v))*(.7+.3*rand(i*81+j));
    const k=(j*w+i)*4;
    data[k]=255; data[k+1]=178; data[k+2]=78;
    data[k+3]=255*a*a*(.16+.84*rand(j+5)**2);
  }
  const t=new THREE.DataTexture(data,w,h);
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;
  return t;
}

// The paper casts light on the water even when the expensive mirror
// pass is off. Put the broken trail at the reflected wick's intersection
// with the water, not at an arbitrary offset in screen coordinates.
export function launchRiverLights(parent,routes,{surface=null,boats=[]}={}){
  const count=routes.reduce((n,r)=>n+r.lamps.length,0);
  const root=new THREE.Group();
  root.name='lotus-river-lights';
  root.visible=false;
  parent.add(root);
  const stats={count,visible:0,near:0};
  function batch(name,geo,props={}){
    const mat=new THREE.MeshBasicMaterial({
      toneMapped:false,side:THREE.DoubleSide,vertexColors:!!geo.attributes.color,...props,
    });
    const m=new THREE.InstancedMesh(geo,mat,count);
    m.name=name;m.frustumCulled=false;m.count=0;
    m.instanceMatrix.setUsage(THREE.StreamDrawUsage);
    root.add(m);
    return m;
  }
  const fine=batch('paper-lotus-close',paperLotus(true));
  const distant=batch('paper-lotus',paperLotus(false));
  const halo={transparent:true,side:THREE.FrontSide,depthWrite:false,blending:THREE.AdditiveBlending};
  const flame=batch('lotus-candle-halo',new THREE.PlaneGeometry(),{...halo,map:candleMap()});
  const trails=batch('lotus-candle-reflections',new THREE.PlaneGeometry().rotateX(-Math.PI/2),{...halo,map:rippleMap()});
  flame.renderOrder=5;trails.renderOrder=4;
  const stacks=[fine,distant,flame,trails];
  const temp=new THREE.Object3D(),p={},color=new THREE.Color(),nearBoats=[];
  for(const m of stacks){
    m.setColorAt(0,color);
    m.instanceColor.setUsage(THREE.StreamDrawUsage);
  }
  function place(layer){
    temp.updateMatrix();
    layer.setColorAt(layer.count,color);
    layer.setMatrixAt(layer.count++,temp.matrix);
  }

  function update(time,night,view,storm=0){
    const amount=smooth(night,.18,.75)*(1-.96*smooth(storm,.13,.92));
    stats.visible=stats.near=0;
    root.visible=!!view&&amount>.02&&view.y<205;
    if(!root.visible)return;
    const base=amount*(1-smooth(view.y,121,205));
    const radius=282+Math.max(0,view.y)*.63;
    for(const mesh of stacks)mesh.count=0;
    nearBoats.length=0;
    for(const b of boats){
      const boat=b.group??b;
      const q=boat.position;
      if(!q||!boat.visible||Math.abs(q.x-view.x)>radius+20||Math.abs(q.z-view.z)>radius+20)continue;
      nearBoats.push(boat);
    }
    for(const route of routes){
      if(!route.visible(view.x,view.z,radius))continue;
      for(const lamp of route.lamps){
        if(!route.project(lamp,time,p))continue;
        const {x,z,fade}=p;
        const dx=view.x-x,dz=view.z-z,dist2=dx*dx+dz*dz;
        if(dist2>radius*radius)continue;
        let away=1;
        // Tuck out of sight alongside a moored hull or a passing ferry.
        for(const boat of nearBoats){
          const a=x-boat.position.x,b=z-boat.position.z;
          if(Math.abs(a)>19||Math.abs(b)>19)continue;
          const c=Math.cos(boat.rotation.y),s=Math.sin(boat.rotation.y);
          // boat.js spans -4.05 .. +3.25 m along local Z with a .93 m
          // half-beam. Include the rim of the paper dish beyond the bow.
          const u=(a*c-b*s)/(.98*boat.scale.x+.32);
          const v=(a*s+b*c+.4*boat.scale.z)/(3.85*boat.scale.z+.38);
          away=Math.min(away,smooth(u*u+v*v,1.03,2.37));
        }
        const dist=Math.sqrt(dist2);
        const power=fade*away*base*(1-smooth(dist,radius*.72,radius));
        if(power<.018)continue;
        const size=lamp.size*Math.sqrt(power);
        const phase=lamp.phase;
        const flicker=power*(.95+.053*Math.sin(5.83*time+phase)+.036*Math.sin(11.75*time+x));
        const level=surface?surface(x,z):p.y;
        const y=level+.008+.007*Math.sin(time*2.39+phase);
        const wick=y+.174*size;
        const gold=lamp.dye>.747;
        color.setRGB(1,gold?1.59:.85+lamp.dye*.32,gold?.844:.836+lamp.dye*.69)
          .multiplyScalar(flicker*(.869+.123*Math.cos(phase)));
        temp.position.set(x,y,z);
        temp.scale.setScalar(size);
        temp.rotation.set(.061*Math.sin(time*1.756+phase),
          phase+.147*time+.267*Math.sin(time*.467+phase),.047*Math.cos(time*2.45+phase));
        place(dist<37?fine:distant);
        const yaw=Math.atan2(dx,dz);
        const spread=(.952+Math.min(.933,.0163*dist))*size;
        temp.position.set(x,wick,z);
        temp.rotation.set(-Math.atan2(view.y-wick,dist),yaw,0,'YXZ');
        temp.scale.setScalar(spread);
        color.setRGB(1,.354,.088).multiplyScalar(flicker*(.344-.124*smooth(dist,11,55)));
        place(flame);
        if(view.y<=level+.04||dist>169)continue;
        const ratio=(wick-level)/(view.y+wick-2*level);
        const offset=Math.min(2.75,ratio*dist);
        const width=(.542+Math.min(.225,.0078*dist))*size;
        const length=size*(.796+Math.min(3.19,offset*1.57)+.16*Math.sin(2.75*time+phase));
        temp.position.set(x+Math.sin(yaw)*offset,level+.015,z+Math.cos(yaw)*offset);
        temp.rotation.set(0,yaw,0);
        temp.scale.set(width,1,length);
        color.setRGB(1,.816,.583).multiplyScalar(.928*flicker);
        place(trails);
      }
    }
    for(const m of stacks){
      m.visible=m.count>0;
      if(!m.visible)continue;
      uploadInstances(m);
    }
    stats.visible=fine.count+distant.count;
    stats.near=fine.count;
    root.visible=stats.visible>0;
  }
  return {root,routes,stats,update};
}
