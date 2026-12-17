import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { dressQuarryStone } from '../tsl/settlement-node.js';

function block(x,y,z,r,seed) {
  const g=mergeVertices(new RoundedBoxGeometry(x,y,z,1,r));
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const u=p.getX(i),v=p.getY(i),w=p.getZ(i);
    // Ground-down lip, small chips to break the perfectly machined outline.
    const wear=Math.max(0,Math.sin(21*u+seed+1.73*w))**4;
    const rim=THREE.MathUtils.smoothstep(w/z,.32,.48);
    const dent=.0049*wear*rim;
    p.setXYZ(i,u,v-dent,w-dent*2);
  }
  return g;
}

function nosing(part){
  return part((box,place)=>{
    // Three stones span one step. All three share the same walkable top
    // datum. The end stones project a finger's breadth beyond the riser.
    for(const s of [-1,1]){
      place(block(.528,.087,.337,.013,s),s<0?0x8d8a79:0x999583,s*.762,-.044,.013);
    }
    place(block(.987,.089,.342,.014,7),0x9d9c89,0,-.044,.016);
  });
}

function foot(part) {
  return part((box,place)=>{
    place(block(.408,.164,.412,.021,5),0x737264,0,.076,0);
    place(block(.402,.047,.404,.012,6),0x999483,0,.167,0);
    const lathe=[[.175,.175],[.181,.199],[.177,.214],[.155,.226],
      [.154,.236],[.173,.241],[.175,.253],[.167,.26],[.11,.259]]
      .map(([r,h])=>new THREE.Vector2(r,h));
    place(new THREE.LatheGeometry(lathe,16),0x918e7a,0,0,0);
    // Shallow flutes below the collar of the stone drum.
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      place(new THREE.SphereGeometry(.031,6,4).scale(1,.665,.51),
        i%3===0?0x89836f:0x938e7b,.173*Math.sin(a),.198,.173*Math.cos(a),0,a);
    }
  });
}

export function porchStonework(part,recipes,light) {
  const material=dressQuarryStone(new SongStandardNodeMaterial({
    roughness:.79,vertexColors:true,side:THREE.DoubleSide,
  }));
  material.name='split-porch-stone';
  light?.light(material,{shade:.24,spill:1.26});
  const caps={name:'step-caps',matrices:[],geometry:nosing(part),material};
  const bases={name:'post-bases',matrices:[],geometry:foot(part),material};
  for(const r of recipes)if(r.name.startsWith('flagstone-'))r.material=material;
  recipes.push(caps,bases);
  return (place,d,baseY)=>{
    const climb=Math.max(.12,baseY+.195-d.groundAtStep);
    for(let i=1;i<d.steps;i++){
      const y=.195-climb*i/d.steps;
      place(caps,0,y,d.approach+.29*i-.025,0,(d.doorWidth+.71+i*.076)/2);
    }
    for(const s of [-1,1])for(const u of [d.half-.137,d.bay]) {
      place(bases,u*s,.193,d.approach-.085);
    }
  };
}
