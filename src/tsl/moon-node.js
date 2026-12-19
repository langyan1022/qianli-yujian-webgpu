import {SpriteNodeMaterial, Vector2} from 'three/webgpu';
import {materialOpacity, smoothstep, uniform, uv} from 'three/tsl';

// Dot the visible hemisphere's surface normal with the direction to the
// sun in disc space. Positive X lights the right limb of a waxing moon.
export function moonShade(x, radiusSquared, phase) {
  const depth = radiusSquared.oneMinus().max(0).sqrt();
  return smoothstep(-.035,.045,x.mul(phase.x).add(depth.mul(phase.y)));
}

export function createMoonDisc(options) {
  const material = new SpriteNodeMaterial(options);
  const phase = uniform(new Vector2(0,1));
  const point = uv().sub(.5).div(.48);
  material.opacityNode = materialOpacity.mul(moonShade(point.x,point.dot(point),phase));
  return {material,phase};
}
