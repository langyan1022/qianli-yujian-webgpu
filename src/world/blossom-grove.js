import * as THREE from 'three/webgpu';
import {orchardTree} from './orchard-tree.js';
import {orchardMaterials} from '../tsl/orchard-node.js';

// The spring atlas already contains pink calyces, sepals and bark. Tinting
// the entire crown saturated red would dye the branches as well as petals.
const bloom = [
  new THREE.Color(1.03,.49,.58),
  new THREE.Color(1.08,.77,.79),
  new THREE.Color(1.13,1.04,1.05),
  new THREE.Color(1.15,1.33,1.24),
];
const height = { ancient:3.66, twin:3.84, prime:3.86, sapling:3.61 };
const orchard = new Map();

export function plantBlossoms(parent,habit,mats,palette,range=false) {
  if (!mats.length) return [];
  const meshes=[];
  const {bark,crown}=orchardMaterials();
  const h=height[habit];
  for (const far of range ? [false,true] : [false]) {
    const key=habit+(far?'-far':'-near');
    if (!orchard.has(key)) {
      const model=orchardTree('peach',habit,far);
      for(const geo of [model.trunk,model.crown]) {
        geo.scale(h,h,h);
        geo.computeBoundingSphere();
      }
      orchard.set(key,model);
    }
    const tree=orchard.get(key);
    for (const isStem of [true,false]) {
      const o = new THREE.InstancedMesh(isStem?tree.trunk:tree.crown, isStem?bark:crown,mats.length);
      o.name='orchard-blossom-'+key+(isStem?'-trunks':'-petals');
      o.receiveShadow=true;
      if (range) o.userData.orchardLOD={far,distance:86};
      if (isStem && !far) {
        o.userData.isTreeTrunkCollider=true;
        o.userData.trunkProfile={radius:h*(habit==='ancient'?.086:.066),height:h*.56};
      }
      for(let j=0;j<mats.length;j++){
        o.setMatrixAt(j,mats[j]);
        if(!isStem)o.setColorAt(j,bloom[palette[j]]);
      }
      o.instanceMatrix.needsUpdate=true;
      if(o.instanceColor)o.instanceColor.needsUpdate=true;
      parent.add(o);
      meshes.push(o);
    }
  }
  return meshes;
}

// Windrows of individual curled petals, in the local tangent plane of the
// slope, rather than solid discs that project through the hillside.
export function petalDrifts(plots,groundAt) {
  let seed=87821;
  function rand(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
  const v=[],idx=[],colors=[];
  for(let j=0;j<98;j++){
    const yaw=rand()*Math.PI*2, scale=.011+rand()*.019;
    const side=Math.cos(yaw)*scale, run=Math.sin(yaw)*scale;
    const x=(rand()+rand()+rand()-1.5)*1.47,z=(rand()+rand()+rand()-1.5)*.83+.23*Math.sin(2.3*x);
    const m=v.length/3,light=rand();
    for(const [a,b,h] of [[0,-1.22,0],[.72,.22,.28],[.32,.9,.15],[-.5,.87,.16],[-.72,.14,.28]]) {
      v.push(x+a*side-b*run,h*scale,z+a*run+b*side);
      colors.push(.93,.29+light*.37,.401+.28*light);
    }
    idx.push(m,m+2,m+1,m,m+3,m+2,m,m+4,m+3);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.78,side:THREE.DoubleSide});
  const drift=new THREE.InstancedMesh(geo,m,plots.length);
  drift.name='fallen-petals-island';
  drift.receiveShadow=true;
  const slope=new THREE.Matrix4();
  for(let i=0;i<plots.length;i++){
    const p=plots[i],x=p.elements[12],z=p.elements[14];
    const dx=groundAt(x+.5,z)-groundAt(x-.5,z),dz=groundAt(x,z+.5)-groundAt(x,z-.5);
    slope.set(1,0,0,0,dx,1,dz,0,0,0,1,0,0,0,0,1);
    const pos=new THREE.Vector3(x,groundAt(x,z)+.019,z);
    drift.setMatrixAt(i,slope.multiply(p).setPosition(pos));
  }
  return drift;
}
