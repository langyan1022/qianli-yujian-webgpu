import { Frustum, Matrix4, Quaternion, Vector3 } from 'three/webgpu';

// Instanced people used to retain every passenger, villager and animal
// within a full circle, even on the far side of the camera. Cull only
// render slots. Clocks, encounters and right of way stay independent.
export function createActorView() {
  const matrix = new Matrix4();
  const planes = new Frustum();
  const last = new Vector3();
  const orientation = new Quaternion();
  const reach = new Float32Array(6);
  let active = false, projection = 0, changed = false;
  function update(camera,sun) {
    if (!camera?.isPerspectiveCamera) {
      changed=active;
      active=false;
      return;
    }
    camera.updateWorldMatrix(true,false);
    const m=camera.projectionMatrix;
    const lens=m.elements[0]+m.elements[5]*.472;
    changed=!active || Math.abs(orientation.dot(camera.quaternion))<.999991 ||
      camera.position.distanceToSquared(last)>.36 || Math.abs(lens-projection)>.002;
    if(changed) {
      projection=lens;
      last.copy(camera.position);
      orientation.copy(camera.quaternion);
    }
    active=true;
    matrix.multiplyMatrices(m,camera.matrixWorldInverse);
    planes.setFromProjectionMatrix(matrix,camera.coordinateSystem,camera.reversedDepth);
    // Expand the frustum toward the sun so an off-screen actor whose
    // shadow reaches into the frame still casts it.
    for(let i=0;i<6;i++) {
      const n=planes.planes[i].normal;
      reach[i]=sun ? Math.max(0,-n.x*sun.x-n.z*sun.z)/Math.max(.14,sun.y) : 0;
    }
  }
  function sees(x,y,z,r=2.25,h=2.15) {
    if(!active)return true;
    const dx=x-last.x,dy=y-last.y,dz=z-last.z;
    if(dx*dx+dy*dy+dz*dz<52)return true;
    for(let i=0;i<6;i++) {
      const p=planes.planes[i],n=p.normal;
      if(n.x*x+n.y*y+n.z*z+p.constant < -r-h*reach[i])return false;
    }
    return true;
  }
  return {update,sees,get changed(){return changed;}};
}
