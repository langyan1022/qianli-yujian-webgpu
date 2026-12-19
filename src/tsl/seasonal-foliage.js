import {Vector4} from 'three/webgpu';
import {abs, dot, fract, mix, positionWorld, renderGroup, select, smoothstep, uniform, uv, vec2, vec3} from 'three/tsl';

// One set of weights per realm. The clock changes a few uniforms, never
// rebakes the forests, swaps meshes or recompiles materials in flight.
const foliage = uniform(new Vector4(1,0,0,0)).setGroup(renderGroup);
export const blossom = foliage.x;
export const shed = foliage.w;
export const fall = foliage.z;
// Roses persist into summer, the racemes on the trellis drop earlier.
export const rose = foliage.x.add(foliage.y.mul(.86)).min(1);
export const raceme = foliage.x.add(foliage.y.mul(.19)).min(1);
export const lotus = uniform(0).setGroup(renderGroup);
const target = new Vector4();
let previousDay;
export function updateFoliage(date, dt) {
  if (previousDay !== date.day) {
    const {bloom,green,autumn,winter} = date.growth;
    target.set(bloom,green,autumn,winter);
    if (previousDay === undefined) {
      foliage.value.copy(target);
      lotus.value = date.growth.lotus;
    }
    previousDay = date.day;
  }
  if (dt > 0 && (!foliage.value.equals(target) || lotus.value !== date.growth.lotus)) {
    const ease = 1 - Math.exp(-dt * 2.45);
    lotus.value += (date.growth.lotus - lotus.value) * ease;
    if (Math.abs(lotus.value-date.growth.lotus) < .0001) lotus.value = date.growth.lotus;
    foliage.value.lerp(target,ease);
    const v = foliage.value;
    if (Math.abs(v.x-target.x)+Math.abs(v.y-target.y)+Math.abs(v.z-target.z)+Math.abs(v.w-target.w) < .0001) v.copy(target);
  }
  return foliage.value;
}

export function petalDensity() {
  return foliage.value.x;
}

// Preserve the grain, veins and highlights baked into each shoot. Green
// response masks bark and painted flowers on geometry with mixed species.
export function leafColour(rgb, coverage = 1, kind = '') {
  const light = dot(rgb,vec3(.27,.63,.10));
  const green = smoothstep(-.002,.026,rgb.g.sub(rgb.r.mul(.91))).mul(coverage);
  // Vary the timing and pigment in broad patches. World-space coordinates
  // keep a tree's far and near representations in the same patch.
  const p = positionWorld.xz;
  const wave = axis => abs(fract(dot(p,axis)).mul(2).sub(1));
  const exposure = wave(vec2(.058,.021)).mul(.63).add(wave(vec2(-.013,.031)).mul(.37));
  const deep = rgb.mul(vec3(.675,.96,.83));
  const copper = mix(vec3(1.53,.605,.155),vec3(2.39,1.21,.269),exposure);
  const ochre = mix(rgb,light.mul(copper),fall.mul(smoothstep(.03,.67,exposure).mul(.69).add(.31)));
  const dry = mix(vec3(.764,.87,.715),vec3(1.36,.924,.567),exposure);
  const straw = mix(ochre,light.mul(dry),shed.mul(.86));
  const base = mix(rgb,mix(straw,deep,foliage.y),green);
  if (kind === 'orchard') {
    const russet = light.mul(mix(vec3(1.785,.299,.106),vec3(2.31,.836,.139),exposure));
    // The pink per-tree tint belongs to blossoms only. The same cards grow
    // fresh leaves after petal fall, so recover their pigment from luminance.
    const leaves = mix(base,light.mul(vec3(.49,1.31,.32)),foliage.y.mul(.89));
    const peach = mix(leaves,russet,fall.mul(.893));
    return select(uv().y.lessThan(.5),peach,base);
  }
  if (kind !== 'riverbank') return base;
  const s=uv();
  // Top row: willow and ginkgo. Bottom: broadleaf, bamboo, roses, grass.
  const bamboo = s.x.lessThan(0).or(s.y.greaterThan(.5).and(s.x.greaterThanEqual(.25)).and(s.x.lessThan(.5)));
  const ginkgo = s.y.lessThan(.5).and(s.x.greaterThan(.5));
  const needles = rgb.mul(mix(vec3(1),vec3(.77,.78,.91),shed));
  const young = mix(rgb,light.mul(vec3(.67,1.127,.23)),.68);
  const fans = mix(young,light.mul(vec3(2.19,1.29,.137)),fall);
  return select(bamboo,needles,select(ginkgo,mix(fans,straw,shed),base));
}
