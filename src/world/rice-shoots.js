import * as THREE from 'three/webgpu';
import {createMirrorPaddyTSLMaterial} from '../tsl/terrain-foliage-node.js';

const {cos,sin,floor,min,max}=Math;
const roots=[[-.18,-.177],[.173,-.169],[-.172,.186],[.192,.17]];

// Four hills in a transplanting grid, each with its own fan and growth.
// A blade is a short ribbon with an arched spine. The pale end turns toward
// the light, the submerged sheath stays dark even against bright sky.
export function riceCluster(distant=false){
  const p=[],c=[],idx=[],n=[];
  const push=(x,y,z,side,k,nx,nz)=>{
    p.push(x,y,z);
    c.push(.204+1.04*k,.317+.818*k,.177+.383*k);
    const l=1/Math.hypot(nx,side,nz);
    n.push(nx*l,side*l,nz*l);
  };
  for(const [j,[x,z]] of roots.entries()){
    for(let i=0;i<9;i++){
      // Preserve all four roots and a fan with roughly even azimuths. At
      // distance the two edges are subpixel, so combine their coverage.
      if(distant && i%2)continue;
      const a=3.74*j+2.4*i+.19*sin(i+1.73*j);
      const u=cos(a),v=sin(a),q=.5+.5*sin(31.3*j+7.29*i+.19);
      const outer=i/8;
      const h=.447+.089*q-.183*outer;
      const r=.032+.025*q+.207*outer;
      const w=.0076+.0032*q+.0026*outer;
      const m=.308*r,b=p.length/3;
      const yaw=.072+.43*q;
      const tx=cos(a+yaw)*w*.694,tz=sin(a+yaw)*w*.694;
      const light=.565+.23*q-.107*outer;
      push(x,-.076,z,.878,.031,-u,-v);
      if(distant){
        const width=w*2.09, tip=r*(.81+.20*outer*outer);
        push(x+u*m-v*width,h*.657,z+v*m+u*width,.84,light*1.054,-u,-v);
        push(x+u*m+v*width,h*.657,z+v*m-u*width,.99,light*.94,-u,-v);
        push(x+u*tip,h*(1.077-.205*outer*outer),z+v*tip,1.61,light*1.497,-u,-v);
        idx.push(b,b+1,b+2,b+1,b+3,b+2);
        continue;
      }
      push(x+u*m-v*w,h*.687,z+v*m+u*w,.79,light,-u,-v);
      push(x+u*m+v*w,h*.687,z+v*m-u*w,.92,light*.866,-u,-v);
      push(x+u*r*.623-tz,h*.941,z+v*r*.623+tx,1.09,light*1.316,-u,-v);
      push(x+u*r*.623+tz,h*.941,z+v*r*.623-tx,1.27,light*1.131,-u,-v);
      push(x+u*r,h*(1.064-.361*outer*outer),z+v*r,1.75,light*1.667,-u,-v);
      idx.push(b,b+1,b+2, b+1,b+3,b+2, b+2,b+3,b+4, b+3,b+5,b+4);
    }
  }
  const geo=new THREE.BufferGeometry();
  for(const [a,data] of [['position',p],['normal',n],['color',c]]){
    geo.setAttribute(a,new THREE.Float32BufferAttribute(data,3));
  }
  geo.setIndex(idx);
  return geo;
}

let distantFan;
export function pairRiceShoots(batch) {
  const src=batch.obj;
  const far=new THREE.InstancedMesh(distantFan??=riceCluster(true),src.material,batch.total);
  far.name='rice-seedling-distant';
  far.userData.reflectionDetail=true;
  far.castShadow=false;
  far.receiveShadow=src.receiveShadow;
  far.layers.mask=src.layers.mask;
  far.frustumCulled=false;
  far.matrixAutoUpdate=false;
  far.matrix.copy(src.matrix);
  far.matrixWorldAutoUpdate=src.matrixWorldAutoUpdate;
  far.matrixWorld.copy(src.matrixWorld);
  if(batch.baseCol)far.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(batch.total*3),3);
  far.count=0;
  far.visible=false;
  src.parent.add(far);
  // One immutable placement list, one neighbourhood query, two GPU prefixes.
  batch.distant={obj:far};
  return far;
}

// Shallow water only needs the neighbouring hills. Pack their actual root
// density into a single-channel atlas, one guarded square per terrace belt.
// A full page covers 16 belts. No extra planar reflection pass per elevation.
const pages=new WeakMap(),size=2048,tile=512;
function pageFor(base,time){
  let page=pages.get(base);
  if(page&&page.next<16)return page;
  const data=new Uint8Array(size*size);
  const map=new THREE.DataTexture(data,size,size,THREE.RedFormat);
  map.name='rice-root-density';
  map.minFilter=map.magFilter=THREE.LinearFilter;
  const material=createMirrorPaddyTSLMaterial(time,map);
  page={data,map,next:0,material};
  pages.set(base,page);
  return page;
}

export function paddyPane(geometry,placements,base,time){
  if(!base||!placements.length)return base;
  const page=pageFor(base,time);
  const id=page.next++,col=(id%4)*tile,row=floor(id/4)*tile;
  geometry.computeBoundingBox();
  const box=geometry.boundingBox;
  // Room for the reflected crown and two texels of bilinear filter.
  const scale=min(13,(tile-4)/(Math.max(box.max.x-box.min.x,box.max.z-box.min.z)+6));
  const x0=box.min.x-3,z0=box.min.z-3;
  const pos=geometry.attributes.position;
  const uvw=new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
  for(let i=0;i<pos.count;i++){
    uvw.setXYZ(i,(col+2+(pos.getX(i)-x0)*scale)/size,(row+2+(pos.getZ(i)-z0)*scale)/size,scale/size);
  }
  geometry.setAttribute('shoots',uvw);
  for(const [x,,z,w,h,a] of placements){
    const u=cos(a)*w,v=sin(a)*w;
    const r=max(1.19,scale*w*.199);
    for(const [dx,dz] of roots){
      const px=col+2+(x-x0+dx*u+dz*v)*scale-.5;
      const pz=row+2+(z-z0+dz*u-dx*v)*scale-.5;
      for(let j=max(row,floor(pz-r));j<=min(row+tile-1,pz+r);j++){
        for(let i=max(col,floor(px-r));i<=min(col+tile-1,px+r);i++){
          const f=1-((px-i)**2+(pz-j)**2)/(r*r);
          if(f>0)page.data[j*size+i]=max(page.data[j*size+i],min(255,201*f*h));
        }
      }
    }
  }
  page.map.needsUpdate=true;
  return page.material;
}
