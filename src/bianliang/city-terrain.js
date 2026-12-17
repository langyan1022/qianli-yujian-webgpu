import * as THREE from 'three/webgpu';
import { finishBuild } from '../world/build-sections.js';
import {lakeTriangles} from './lake-grid.js';
import {shoreDistance} from './lake-shores.js';
import {outerRanges} from './outer-hills.js';

// Keep the physical terrain diagonal on both the 10 m city lattice and
// the shoreline grid. Edges crossed by a revetment share a pair of cuts.
export function cityTerrain(groundAt, material, tint) {
  return finishBuild(terrainSteps(groundAt, material, tint));
}

export function* terrainSteps(groundAt, material, tint) {
  const segments=groundAt.terrainSegs, size=groundAt.terrainSize;
  const stride=segments+1, count=stride*stride;
  const step=size/segments, half=size*.5;
  const original=new Float32Array(count);
  const distances=new Float32Array(count);
  const position=new Float32Array(count*3);
  const color=new Float32Array(count*3);
  const edges=new Map(),extra=[],hues=[];
  const bed=-2.8;
  for(let j=0,i=0;j<=segments;j++){
    const z=j*step-half;
    for(let k=0;k<=segments;k++,i++){
      const x=k*step-half;
      const distance=groundAt.channelMargin(x,z);
      const h=groundAt(x,z);
      original[i]=h;
      distances[i]=distance;
      const y=distance<0?Math.min(bed,h):h;
      position[i*3]=x;
      position[i*3+1]=y;
      position[i*3+2]=z;
      tint(x,y,z).toArray(color,i*3);
    }
  }

  yield [0.5, '正在勾勒沿河石岸'];
  function intersection(wet,dry) {
    const key=wet*count+dry;
    let pair=edges.get(key);
    if(pair)return pair;
    // Interpolate along the original triangle, so moving the wall or the
    // waterline never changes the adjoining lane. Put the vertical seam
    // inside the masonry, clear of both its faces.
    const t=THREE.MathUtils.clamp(distances[wet]/(distances[wet]-distances[dry]),.001,.999);
    const x=THREE.MathUtils.lerp(position[3*wet],position[3*dry],t);
    const z=THREE.MathUtils.lerp(position[3*wet+2],position[3*dry+2],t);
    const high=THREE.MathUtils.lerp(original[wet],original[dry],t);
    const lo=count+extra.length/3;
    extra.push(x,bed,z);
    const a=tint(x,bed,z);
    hues.push(a.r,a.g,a.b);
    const different=high>bed+.0001;
    if(different){
      extra.push(x,high,z);
      const b=tint(x,high,z);
      hues.push(b.r,b.g,b.b);
    }
    pair=[lo,different?lo+1:lo];
    edges.set(key,pair);
    return pair;
  }

  function split(indices,a,b,c,aloneWet) {
    const ab=aloneWet?intersection(a,b):intersection(b,a);
    const ac=aloneWet?intersection(a,c):intersection(c,a);
    const l=aloneWet?0:1,r=1-l;
    indices.push(a,ab[l],ac[l], ab[r],b,c, ab[r],c,ac[r]);
    if(ab[l]!==ab[r])indices.push(ab[l],ab[r],ac[r]);
    if(ac[l]!==ac[r])indices.push(ab[l],ac[r],ac[l]);
  }
  function triangle(indices,a,b,c) {
    const wa=distances[a]<0, wb=distances[b]<0, wc=distances[c]<0;
    if(wa===wb && wb===wc)indices.push(a,b,c);
    else if(wb===wc)split(indices,a,b,c,wa);
    else if(wc===wa)split(indices,b,c,a,wb);
    else split(indices,c,a,b,wc);
  }

  const assembleBank=lakeTriangles(groundAt.lakeGrid,(x,y,z,corner)=>{
    if(corner){
      const i=((z+half)/step)*stride+(x+half)/step;
      position[3*i+1]=y;
      tint(x,y,z).toArray(color,i*3);
      return i;
    }
    const index=count+extra.length/3;
    extra.push(x,y,z);
    const c=tint(x,y,z);
    hues.push(c.r,c.g,c.b);
    return index;
  });
  const tiles=[];
  const width=80;
  for(let j=0;j<segments;j+=width)for(let k=0;k<segments;k+=width) {
    const indices=[];
    for(let z=j;z<Math.min(j+width,segments);z++){
      for(let x=k;x<Math.min(k+width,segments);x++){
        if(assembleBank(indices,x*step-half,z*step-half))continue;
        const a=z*stride+x;
        triangle(indices,a,a+stride,a+1);
        triangle(indices,a+stride,a+stride+1,a+1);
      }
    }
    tiles.push(new Uint32Array(indices));
  }

  yield [0.75, '正在铺设郊野山势'];
  outerRanges(groundAt,(x,y,z)=>{
    const index=count+extra.length/3;
    extra.push(x,y,z);
    const c=tint(x,y,z,true);
    hues.push(c.r,c.g,c.b);
    return index;
  },tiles);

  function extend(main,addition){
    const array=new Float32Array(main.length+addition.length);
    array.set(main);
    array.set(addition,main.length);
    return new THREE.BufferAttribute(array,3);
  }
  const vertices=extend(position,extra);
  const colors=extend(color,hues);
  const turf=new THREE.BufferAttribute(new Float32Array(vertices.count),1);
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getZ(i);
    if(z<-1190||z>885)continue;
    const edge=1-THREE.MathUtils.smoothstep(shoreDistance(x,z),5,14);
    const orchard=x>-322&&x<-53&&z>-536&&z<-419;
    const terraces=x>-326&&x<-106&&z>-714&&z<-557;
    const hill=x>=-100&&x<62&&z>=-713&&z<-610;
    const ridge=x>226&&x<=410&&z>-712&&z<-427;
    turf.setX(i,orchard||terraces||hill||ridge?1:edge);
  }
  // Accumulate normals only once. Sharing the vertex buffers across tiles
  // prevents seams, and leaves off-screen districts out of the depth pass.
  const index=new Uint32Array(tiles.reduce((n,t)=>n+t.length,0));
  let start=0;
  for(const ids of tiles){index.set(ids,start);start+=ids.length;}
  const field=new THREE.BufferGeometry().setAttribute('position',vertices);
  field.setIndex(new THREE.BufferAttribute(index,1));
  field.computeVertexNormals();
  const root=new THREE.Group(),p=new THREE.Vector3();
  root.name='bianliang-terrain';
  root.userData.cuts=edges.size;
  for(const ids of tiles) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',vertices);
    geo.setAttribute('normal',field.attributes.normal);
    geo.setAttribute('color',colors);
    geo.setAttribute('riparian',turf);
    geo.setIndex(new THREE.BufferAttribute(ids,1));
    const box=new THREE.Box3();
    for(let i=0;i<ids.length;i++)box.expandByPoint(p.fromBufferAttribute(vertices,ids[i]));
    geo.boundingBox=box;
    geo.boundingSphere=box.getBoundingSphere(new THREE.Sphere());
    const mesh=new THREE.Mesh(geo,material);
    mesh.receiveShadow=true;
    mesh.userData.noConsolidate=true;
    mesh.name='bianliang-terrain-sector';
    root.add(mesh);
  }
  return root;
}
