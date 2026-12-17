import { Color, Vector2, Vector3 } from 'three/webgpu';
import { abs, float, max, mix, smoothstep, texture, renderGroup, uniform, vec3 } from 'three/tsl';
import { createRoofMap, ROOF_SPAN } from '../weather/roof-map.js';
import { createSnowTracks, TRAIL_WIDTH } from '../weather/snow-tracks.js';

// Like the wind, the field belongs to one playing realm (one document).
// These bindings stay alive across weather changes and camera jumps.
export const roofs = createRoofMap();
export const tracks = createSnowTracks();
const feet = uniform(tracks.origin).setGroup(renderGroup);
export function trackMask(p) {
  const st = p.xz.sub(feet.xz).div(TRAIL_WIDTH);
  const edge = abs(st.sub(.5));
  const falloff = smoothstep(.372,.493,max(edge.x,edge.y)).oneMinus();
  const onFloor = smoothstep(1,1.78,abs(p.y.sub(feet.y))).oneMinus();
  return texture(tracks.map,st).level(0).r.mul(falloff).mul(onFloor);
}
const origin = uniform(new Vector2()).setGroup(renderGroup);
export const skyField = {
  cloud:uniform(0), snow:uniform(0), cover:uniform(0), rain:uniform(0),
  air:uniform(new Color()), shift:uniform(new Vector2()), light:uniform(1),
  sun:uniform(new Vector3(-.66,.62,.43).normalize()),
};

for(const node of Object.values(skyField))node.setGroup(renderGroup);

export function alignShelter(sim,x,z) {
  if (roofs.update(sim,x,z)) origin.value.set(roofs.x,roofs.z);
}

// Explicit LOD also works in the vertex shader and within uniform branches.
export function roofHeight(p) {
  const st = p.xz.sub(origin).div(ROOF_SPAN);
  const edge = abs(st.sub(.5));
  const inner = smoothstep(.454,.497,max(edge.x,edge.y)).oneMinus();
  return texture(roofs.map,st).level(0).r.mul(inner).add(roofs.below);
}

// Overcast sky, retaining the time-of-day hue near the sun and at dusk.
export function overcast(rgb,elevation) {
  const {cloud,snow,rain,air} = skyField;
  const veil = max(max(cloud.mul(.68),snow.mul(.927)),rain.mul(.566));
  const zenith = smoothstep(0,.721,elevation);
  const layer = air.mul(mix(vec3(1.04,1.06,1.04),vec3(.626,.697,.77),zenith));
  return mix(rgb,layer,veil.mul(float(1).sub(zenith.mul(.087))));
}
