import { Vector3 } from 'three/webgpu';
import {
  attribute, cameraPosition, clamp, dot, fract, length, positionWorld, screenCoordinate, smoothstep, uniform, vec2, vec3,
} from 'three/tsl';

// Clear only the material between the lens and the traveller. Dithered cutouts
// continue to write depth and need no transparent sorting or extra render pass.
export function forestSightline() {
  const target = uniform(new Vector3());
  const ray = target.sub(cameraPosition);
  const local = positionWorld.sub(cameraPosition);
  const along = clamp(dot(local, ray).div(dot(ray,ray).max(.001)),0,1);
  const offset = local.sub(ray.mul(along)).mul(vec3(1,.69,1));
  const ring = smoothstep(.43,1.19,length(offset));
  const near = smoothstep(.58,1.55,length(local));
  const noise = fract(fract(dot(screenCoordinate.xy, vec2(.06711056,.00583715))).mul(52.982));
  const mask = noise.lessThan(near.mul(ring));
  // Both LODs cover complementary pixels for a short walk through the fade.
  const detail = attribute('branchCoverage','float');
  const fineShadow = noise.lessThan(detail);
  const coarseShadow = fineShadow.not();
  const fine = mask.and(fineShadow);
  const coarse = mask.and(coarseShadow);
  function update(eye, feet) {
    const v = target.value;
    if (!feet || eye.distanceToSquared(feet) > 21*21) v.copy(eye);
    else v.copy(feet).y += .99;
  }
  return { fine, coarse, fineShadow, coarseShadow, update };
}
