import * as THREE from 'three/webgpu';
import {canalArches,creekCrossings} from './creek-crossings.js';
import {bridgePlan} from '../world/landmark-bridges.js';
import {basin,scholarBridge,inBasin,basinMargin} from './academy-water.js';

const {abs,min,max}=Math;
const fade=(d,a,b)=>1-THREE.MathUtils.smoothstep(d,a,b);
const spans=canalArches.map(p=>[p.x,p.z,p.alongZ,p.half,p.halfWidth]);
for(const b of creekCrossings){
  const plan=bridgePlan(b.id);
  spans.push([b.x,b.z,b.z!==985,b.scaleX*plan.half,b.scaleXZ*plan.width]);
}

// Bake diffuse occlusion into spare UVs. A soft penumbra and a narrow
// contact zone remain when direct sunlight and reflections disappear.
export function shelteredWater(x,z){
  if(inBasin(x,z,.36)){
    const d=abs(x-basin.x);
    return max(fade(d,scholarBridge.side-.361,scholarBridge.side+1.262),.61*fade(basinMargin(x,z),0,.978));
  }
  const u=abs(x-335),v=abs(z+4);
  if(u<16&&v<14){
    const oct=max(u,v,(u+v)*Math.SQRT1_2);
    return max(fade(oct,8.04,10.61),fade(u,1.99,3.61));
  }
  let shade=0;
  for(const [cx,cz,acrossX,length,half] of spans){
    const a=abs(x-cx),b=abs(z-cz);
    if(a>14||b>14)continue;
    shade=max(shade,fade(acrossX?a:b,length-1,length+.6)*
      fade(acrossX?b:a,half-.91,half+1.56));
  }
  return shade;
}

export function prepareCanalWater(root,material){
  const reaches=[],camMatrix=new THREE.Matrix4(),frustum=new THREE.Frustum();
  root.traverse(m=>{
    if(!m.isMesh||m.material!==material)return;
    // Cut-corner courtyard pools are already tessellated to their
    // coping. The plane is a child of the raised stonework.
    if(m.name==='court-pond-water'){
      m.updateWorldMatrix(true,false);
      m.geometry.computeBoundingBox();
      const box=m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
      const y=box.max.y;
      box.max.y+=.018;
      box.min.y-=.018;
      reaches.push({y,box});
      return;
    }
    if(m.position.y<2)return; // angled spillway
    const {width:w,height:d}=m.geometry.parameters;
    const {x,y,z}=m.position;
    const pan=m.name==='pan-pond-water';
    const g=new THREE.PlaneGeometry(w,d,pan?124:Math.ceil(w/.54),Math.ceil(d/.54));
    g.rotateX(-Math.PI/2);
    const {position:p,uv}=g.attributes;
    for(let j=0;j<p.count;j++){
      let a=p.getX(j),b=p.getZ(j),edge=min(w*.5-abs(a),d*.5-abs(b));
      if(pan){
        // Fit each column to the half ellipse and keep the two end
        // columns just inside its tips to avoid zero-area triangles.
        const t=a/w*(Math.PI-.006);
        a=w*.5*Math.sin(t);
        b=(b+d*.5)*Math.cos(t)-d*.5;
        edge=basinMargin(x+a,z+b);
        p.setXYZ(j,a,0,b);
      }
      uv.setXY(j,1+shelteredWater(x+a,z+b),fade(edge,.02,.81));
    }
    m.geometry.dispose();
    m.geometry=g;
    if(!m.name)m.name=y>3?'jinshui-canal-water':'street-canal-water';
    reaches.push({y,box:new THREE.Box3(new THREE.Vector3(x-w*.5,y-.018,z-d*.5),
      new THREE.Vector3(x+w*.5,y+.018,z+d*.5))});
  });
  const target=material.userData.reflector?.target;
  if(target){
    target.rotation.x=-Math.PI*.5;
    root.add(target);
  }
  // The ditches, palace and street canals lie at different elevations.
  // Only render one plane at a time, for the nearest visible reach.
  return function choose(camera){
    if(!target||camera.position.y>81)return 0;
    camMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(camMatrix,camera.coordinateSystem,camera.reversedDepth);
    let level=0,best=96;
    for(const reach of reaches){
      if(camera.position.y<=reach.y+.015)continue;
      const d=reach.box.distanceToPoint(camera.position);
      if(d>=best||!frustum.intersectsBox(reach.box))continue;
      level=reach.y;best=d;
    }
    if(!level)return 0;
    material.uniforms.uMirrorLevel.value=level;
    target.position.y=level;
    target.updateWorldMatrix(true,false);
    return fade(best,45,96)*fade(camera.position.y,25,81);
  };
}

// Keep both kinds of bridges, railings, lanterns and their abutments.
// Omit distant buildings, crowds and vegetation from the small reflection.
export function canalOmissions(instancedGroup,landmarks){
  const omit=[];
  for(const o of instancedGroup.children){
    if(o===landmarks){
      for(const part of o.children)if(!part.name.includes('arch-bridge'))omit.push(part);
    }else if(!o.name.startsWith('imperial-canal-'))omit.push(o);
  }
  return omit;
}
