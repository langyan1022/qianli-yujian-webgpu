import { Box3,Matrix4,Mesh } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Distant enclosure walls share a finish, a ground level and one static
// coordinate frame. Assemble only their small, opaque models, keeping
// every real opening. A closer view always uses the individual walls.
export function wallRuns(targets){
  const cells=new Map(),runs=[];
  for(const item of targets){
    const {mesh:m,reach}=item;
    if(!reach||!m.parent||!m.layers.isEnabled(0)||!m.receiveShadow||
        !['palace-court-wall','garden-boundary'].includes(m.name))continue;
    const x=Math.floor(m.position.x/236),z=Math.floor(m.position.z/236);
    const key=[m.parent.id,m.material.id,m.position.y,x,z].join(':');
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(item);
  }
  for(const members of cells.values()){
    if(members.length<3)continue;
    const first=members[0].mesh,box=new Box3();
    const inverse=new Matrix4().copy(first.matrixWorld).invert();
    const local=new Matrix4();
    const parts=members.map(({mesh,far,box:part})=>{
      box.union(part);
      local.multiplyMatrices(inverse,mesh.matrixWorld);
      return far.clone().applyMatrix4(local);
    });
    const geometry=mergeGeometries(parts);
    for(const part of parts)part.dispose();
    if(!geometry)continue;
    geometry.computeBoundingSphere();
    const m=new Mesh(geometry,first.material);
    m.name='capital-distant-walls';
    m.matrixAutoUpdate=false;
    m.matrix.copy(first.matrix);
    m.matrixWorld.copy(first.matrixWorld);
    m.receiveShadow=true;
    m.visible=false;
    first.parent.add(m);
    runs.push({m,box,members});
  }

  // The primary view has already selected the parts and their precision.
  // Each member must be active at its own far distance. A clipped part,
  // closed room, hidden building, detail change or shadow invalidates it.
  function combine(skip){
    for(const {m,members} of runs){
      if(members.some(({mesh,far})=>!mesh.visible||mesh.castShadow||
          !(mesh.layers.mask&1)||mesh.geometry!==far))continue;
      for(const {mesh} of members)skip(mesh);
      m.visible=true;
    }
  }
  function restore(){
    for(const {m} of runs)m.visible=false;
  }
  function dispose(){
    for(const {m} of runs){
      m.removeFromParent();
      m.geometry.dispose();
    }
    runs.length=0;
  }
  return {runs,combine,restore,dispose};
}
