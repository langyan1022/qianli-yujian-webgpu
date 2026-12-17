import { MathUtils, Quaternion, Vector3 } from 'three/webgpu';

const up = new Vector3(0,1,0);
const turn = new Quaternion();

// Store the shot relative to the rider, so easing into the centre of the
// formation never leaves the camera tracking the old world position.
export function captureFlightView(camera, rider) {
  const [x,y,z]=rider;
  return {
    origin:[x,y,z],
    dx:camera.position.x-x, dy:camera.position.y-y, dz:camera.position.z-z,
    rotation:camera.quaternion.clone(), fov:camera.fov,
  };
}

// Interpolate around the rider. A straight chord through two opposing
// chase cameras would fly through the rider's hair and back out again.
export function blendFlightView(camera, rider, from, amount) {
  if (amount>=1) return;
  const [x,y,z]=rider;
  const to=camera.position;
  const dx=to.x-x, dz=to.z-z;
  const d0=Math.hypot(from.dx,from.dz), d1=Math.hypot(dx,dz);
  if (Math.min(d0,d1)<1) {
    // The first-person eye is just in front of the pivot. Its azimuth
    // would produce a half-turn for an ordinary straight pull-back.
    to.set(x+MathUtils.lerp(from.dx,dx,amount),MathUtils.lerp(y+from.dy,to.y,amount),
      z+MathUtils.lerp(from.dz,dz,amount));
    camera.quaternion.slerp(from.rotation,1-amount);
  } else {
    const delta=Math.atan2(dx*from.dz-dz*from.dx,dx*from.dx+dz*from.dz);
    const angle=Math.atan2(from.dx,from.dz)+delta*amount;
    const distance=MathUtils.lerp(d0,d1,amount);
    to.set(x+Math.sin(angle)*distance,MathUtils.lerp(y+from.dy,to.y,amount),
      z+Math.cos(angle)*distance);
    // Remove the orbit before interpolating the aim, then reapply the
    // same fraction of the orbit to both the lens and camera position.
    camera.quaternion.premultiply(turn.setFromAxisAngle(up,-delta))
      .slerp(from.rotation,1-amount).premultiply(turn.setFromAxisAngle(up,amount*delta));
  }
  camera.fov=MathUtils.lerp(from.fov,camera.fov,amount);
}

export function closeToRider(camera, rider) {
  const [x,y,z]=rider;
  const eye=camera.position;
  return eye.y<y+2.5 && (eye.x-x)**2+(eye.z-z)**2<1.4**2;
}
