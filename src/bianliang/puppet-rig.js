import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {architecturalMesh} from '../world/architectural-mesh.js';

// A carved joint has no soft weights. Keep the cuts and pins rigid,
// but batch all its separate plates into one draw per puppet.
export function hingedFigure(){
  const bones=[],panels=[];
  function joint(parent,x,y,z,paint){
    const bone=new T.Bone();
    bone.position.set(x,y,z);
    parent?.add(bone);
    const index=bones.push(bone)-1;
    if(paint){
      const m=architecturalMesh();
      paint(m);
      const g=m.finish();
      bone.updateWorldMatrix(true,false);
      g.applyMatrix4(bone.matrixWorld);
      const n=g.attributes.position.count;
      const ids=new Uint16Array(n*4),weights=new Float32Array(n*4);
      for(let i=0;i<n;i++){
        ids[i*4]=index;
        weights[i*4]=1;
      }
      g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4));
      g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
      panels.push(g);
    }
    return bone;
  }
  function finish(parent,name,material,radius=2.083){
    const mesh=new T.SkinnedMesh(mergeGeometries(panels,false),material);
    mesh.name=name;
    mesh.add(bones[0]);
    mesh.bind(new T.Skeleton(bones));
    mesh.boundingSphere=new T.Sphere(new T.Vector3(0,.715,0),radius);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    return mesh;
  }
  return {joint,finish};
}

// Lines are in the performer's frame. Endpoints are queried after the
// hinges settle, so fast turns never separate a cord from its pin.
export function controls(parent,count,radius,color){
  const rod=new T.CylinderGeometry(radius,radius,1,6,1,true);
  const mat=new T.MeshStandardMaterial({color,roughness:.798});
  const mesh=new T.InstancedMesh(rod,mat,count);
  mesh.name='washe-controls';
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1,.738),3.161);
  parent.add(mesh);
  const up=new T.Vector3(0,1,0),a=new T.Vector3(),b=a.clone(),scale=a.clone();
  const q=new T.Quaternion(),matrix=new T.Matrix4(),inverse=matrix.clone();
  let index=0;
  function begin(){
    parent.updateWorldMatrix(true,true);
    inverse.copy(parent.matrixWorld).invert();
    index=0;
  }
  function point(out,object,x,y,z){
    out.set(x,y,z).applyMatrix4(object.matrixWorld).applyMatrix4(inverse);
  }
  function link(from,x,y,z,to,u,v,w){
    point(a,from,x,y,z);
    point(b,to,u,v,w);
    b.sub(a);
    scale.set(1,b.length(),1);
    a.addScaledVector(b,.5);
    q.setFromUnitVectors(up,b.normalize());
    mesh.setMatrixAt(index++,matrix.compose(a,q,scale));
    mesh.instanceMatrix.needsUpdate=true;
  }
  return {begin,link,mesh};
}
