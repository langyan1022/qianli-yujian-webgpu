import * as T from 'three/webgpu';

export function architectureStone(){
  const p=[],n=[],col=[],idx=[];
  const obj=new T.Object3D(),v=new T.Vector3(),dir=new T.Matrix3();
  function add(g,x,y,z,w,h,d,pitch,yaw,roll){
    obj.position.set(x,y,z);
    obj.rotation.set(pitch,yaw,roll,'YXZ');
    obj.scale.set(w,h,d);
    obj.updateMatrix();
    dir.getNormalMatrix(obj.matrix);
    const {position,normal,color}=g.attributes;
    const j=p.length/3;
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(obj.matrix);
      p.push(v.x,v.y,v.z);
      v.fromBufferAttribute(normal,i).applyNormalMatrix(dir);
      n.push(v.x,v.y,v.z);
      col.push(color.getX(i),color.getY(i),color.getZ(i));
    }
    for(const i of g.index.array)idx.push(i+j);
  }
  function finish(root,material,name,shadow){
    if(!idx.length)return;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(n,3));
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);
    mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  return {add,finish};
}
