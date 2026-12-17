import * as THREE from 'three/webgpu';
import {structureGeometry} from '../world/song-structures.js';
import {SONG_BUILDING_BY_ID} from '../song-building-assets.js';

// Layer 29 is enabled only on the sun's shadow camera. ShadowNode keeps this
// explicit mask and replaces our material with its depth pass material.
const LAYER = 29;
const CELL = 72;

function roofGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([
    -.5,0,-.5,  .5,0,-.5,  .5,0,.5,  -.5,0,.5,  -.33,1,0,  .33,1,0,
  ], 3));
  g.setIndex([0,1,2, 0,2,3, 0,4,5, 0,5,1, 3,2,5, 3,5,4, 0,3,4, 1,5,2]);
  g.computeVertexNormals();
  return g;
}

function outline() {
  const walls = [], roofs = [];
  const part = (out, x, y, z, w, h, d, yaw) => {
    const m = new THREE.Matrix4().makeRotationY(yaw);
    m.scale(new THREE.Vector3(w,h,d));
    m.setPosition(x,y,z);
    out.push(m);
  };
  const wall = (x,z,w,d,h,y=0,yaw=0) => part(walls,x,y+h/2,z,w,h,d,yaw);
  const roof = (x,z,w,d,y,h,yaw=0) => {
    if (d > w) part(roofs,x,y,z,d,h,w,yaw + Math.PI/2);
    else part(roofs,x,y,z,w,h,d,yaw);
  };
  return { walls, roofs, wall, roof };
}

function wardOutline({houses,plan=[],props=[]}) {
  const shape = outline();
  for (const {x,z,w,d,rotY,eave,rise} of houses) {
    shape.wall(x,z,w-.08,d-.08,eave,0,rotY);
    shape.roof(x,z,w+1.72,d+1.72,eave,rise-.12,rotY);
  }
  for(const [x,z,w,d,top,kind,turn=0] of plan){
    if(['wall','post','vats','wood','crops','seat','yard','hinge'].includes(kind)){
      shape.wall(x,z,w,d,Math.max(.094,top-.29),.28,turn);
    }
    if(kind==='table'){
      shape.wall(x,z,.574,.574,.72,.28);
      shape.wall(x,z,1.195,1.195,.091,.994);
    }
    if(kind==='well'){
      shape.wall(x,z,1.614,1.614,.681,.28);
      shape.wall(x,z,1.657,.152,.172,1.589,turn);
    }
    if(kind==='straw'){
      shape.wall(x,z,w*.709,d*.709,w*.44,.28);
      shape.roof(x,z,w*.814,d*.814,.28+w*.42,w*.45);
    }
  }
  for(const {type,x,z,yaw} of props)if(type==='wash'){
    for(const u of [-2.1,2.1])shape.wall(x+u*Math.cos(yaw),z-u*Math.sin(yaw),.109,.117,2.324,.28,yaw);
    shape.wall(x,z,4.479,.086,.086,2.452,yaw);
  }
  return shape;
}

// Project the same rooms and roofs that generated the visible plan.
// In particular, gateways and open stages let the sun through.
function landmarkOutline(id) {
  const spec=SONG_BUILDING_BY_ID[id];
  if(!spec||spec.category==='bridge')return null;
  const {blocks,roofs}=structureGeometry(spec,true).userData.site;
  const shape=outline();
  for(const b of blocks){
    if(['wall','post','door','shed','sill','foot'].includes(b.tag))
      shape.wall(b.x,b.z,b.w,b.d,b.h,b.y);
  }
  for(const r of roofs)shape.roof(...r);
  return shape;
}

export function createBuildingShadows(parent, prototypes, matrices, instancer) {
  // Reuse each block's own transform, including rotations and non-uniform
  // scales. Keep the existing courtyards free instead of filling the block.
  const cells = new Map();
  const key = (x,z) => (x+128)*256 + z+128;
  const add = (matrix, shape) => {
    const x = matrix.elements[12], z = matrix.elements[14];
    const k = key(Math.floor(x/CELL), Math.floor(z/CELL));
    if (!cells.has(k)) cells.set(k, { list:[], walls:0, roofs:0 });
    const cell = cells.get(k);
    cell.list.push({matrix, shape});
    cell.walls += shape.walls.length;
    cell.roofs += shape.roofs.length;
  };
  for (let i=0; i<prototypes.length; i++) {
    if (!prototypes[i].houses.length) continue;
    const shape = wardOutline(prototypes[i]);
    for (const matrix of matrices[i]) add(matrix,shape);
  }
  const outlines = new Map();
  for (const p of instancer.placements) {
    if (!outlines.has(p.id)) outlines.set(p.id, landmarkOutline(p.id));
    const shape = outlines.get(p.id);
    if (!shape) continue;
    const matrix = new THREE.Matrix4().makeRotationY(p.yaw);
    matrix.scale(new THREE.Vector3(p.scaleX,p.scaleY,p.scaleZ));
    matrix.setPosition(p.x,p.y,p.z);
    add(matrix,shape);
  }

  const mat = new THREE.MeshBasicMaterial({ shadowSide:THREE.BackSide });
  function batch(geometry, type) {
    // The largest 25 cells bound every possible 5x5 neighborhood.
    const counts = Array.from(cells.values(), c => c[type]).sort((a,b) => b-a);
    const capacity = counts.slice(0,25).reduce((a,b) => a+b,0);
    const mesh = new THREE.InstancedMesh(geometry,mat,Math.max(1,capacity));
    mesh.name = 'bianliang-shadow-' + type;
    mesh.layers.set(LAYER);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.count = 0;
    mesh.visible = false;
    parent.add(mesh);
    return mesh;
  }
  const walls = batch(new THREE.BoxGeometry(),'walls');
  const roofs = batch(roofGeometry(),'roofs');
  const temp = new THREE.Matrix4();
  function append(mesh, world, local) {
    for (const part of local) mesh.setMatrixAt(mesh.count++,temp.multiplyMatrices(world,part));
  }
  const commit = mesh => {
    mesh.visible = mesh.count > 0;
    if (!mesh.visible) return;
    const attr = mesh.instanceMatrix;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,mesh.count*16);
    attr.needsUpdate = true;
  };

  let previousKey;
  function update(camera) {
    if (!camera) return;
    const x = Math.floor(camera.x/CELL), z = Math.floor(camera.z/CELL);
    const currentKey = key(x,z);
    if(currentKey===previousKey)return;
    previousKey=currentKey;
    walls.count = roofs.count = 0;
    for (let i=x-2;i<=x+2;i++) for (let j=z-2;j<=z+2;j++) {
      const cell = cells.get(key(i,j));
      if (!cell) continue;
      for (const {matrix,shape} of cell.list) {
        append(walls,matrix,shape.walls);
        append(roofs,matrix,shape.roofs);
      }
    }
    commit(walls);
    commit(roofs);
  }
  return { walls, roofs, update };
}
