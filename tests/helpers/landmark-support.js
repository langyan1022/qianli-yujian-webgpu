import * as THREE from 'three/webgpu';
import {structureGeometry} from '../../src/world/song-structures.js';

// Rendering compacts visible instances every few metres. Check the actual
// triangles of each full-size prototype at its world transform, regardless
// of the camera, without consulting the analytical floor/bridge functions.
export function landmarkSupport(instancer,scene){
  const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
  const parts=[];
  for(const p of instancer.placements){
    const obj=new THREE.Mesh(structureGeometry(p,true),mat);
    obj.position.set(p.x,p.y,p.z);
    obj.rotation.y=p.yaw;
    obj.scale.set(p.scaleX,p.scaleY,p.scaleZ);
    obj.updateMatrixWorld();
    parts.push({obj,bounds:obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld)});
  }
  const stairs=instancer.root.getObjectByName('site-stair-extensions');
  if(stairs)parts.push({obj:new THREE.Mesh(stairs.geometry,mat),bounds:stairs.geometry.boundingBox});
  // River arches and landing stages are independently culled by camera
  // distance. Audit all districts, including those outside the initial view.
  const decks=new Set(['wharf-landing-stage','arched-roadbed','jinming-trestle','jinming-boathouse']);
  scene.updateMatrixWorld(true);
  scene.traverse(obj=>{
    if(!obj.isMesh||!(decks.has(obj.name)||obj.name.startsWith('palace-lake-bridge-')))return;
    if(!obj.geometry.boundingBox)obj.geometry.computeBoundingBox();
    parts.push({obj,bounds:obj.geometry.boundingBox.clone().applyMatrix4(obj.matrixWorld)});
  });
  const normal=new THREE.Vector3();
  const ray=new THREE.Raycaster();
  ray.ray.direction.set(0,-1,0);
  const hits=[];
  return (x,y,z)=>{
    let top=-Infinity;
    ray.ray.origin.set(x,y+.081,z);
    for(const {obj,bounds:b} of parts){
      if(x<b.min.x||x>b.max.x||z<b.min.z||z>b.max.z)continue;
      hits.length=0;
      for(const hit of ray.intersectObject(obj,false,hits)){
        if(Math.abs(normal.copy(hit.face.normal).transformDirection(obj.matrixWorld).y)>.51){
          top=Math.max(top,hit.point.y);
          break;
        }
      }
    }
    return top;
  };
}
