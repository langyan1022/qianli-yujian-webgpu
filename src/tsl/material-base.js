import * as THREE from 'three/webgpu';
import { snowColour } from './snow-cover.js';
import { SurfaceObserver } from './surface-observer.js';
import {
  Fn,
  float,
  vec2,
  vec3,
  vec4,
  sin,
  cos,
  dot,
  fract,
  floor,
  mix,
  clamp,
  step,
  smoothstep,
  positionLocal,
  attribute,
  diffuseColor,
  vertexColor,
  instanceColor,
  instancedBufferAttribute,
  instancedDynamicBufferAttribute,
  uv,
  length,
  pow,
  max,
} from 'three/tsl';

// ============================================================================
// Three.js r188dev Native WebGPU + TSL Base Material Classes & Math Primitives
// ============================================================================

/**
 * Standard PBR NodeMaterial supporting:
 * - `localPositionNode`: runs BEFORE `instancedMesh()` transforms `positionLocal`,
 *   enabling exact instance-local limb/wing/flag/sail deformation on InstancedMesh!
 * - `postDiffuseColorNode(builder)`: runs right after `super.setupDiffuseColor(builder)`,
 *   enabling selective instance-tint masking (e.g. Song silk robes where color.r >= 1.5
 *   takes instanceColor while skin/hair/wood keep vertexColor without double-tinting!).
 */
export class SongStandardNodeMaterial extends THREE.MeshStandardNodeMaterial {
  constructor(parameters = {}) {
    const { localPositionNode = null, postDiffuseColorNode = null, snowProfile = null, ...rest } = parameters;
    super(rest);
    this.localPositionNode = localPositionNode;
    this.postDiffuseColorNode = postDiffuseColorNode;
    this.snowProfile = snowProfile;
    this.isSongStandardNodeMaterial = true;
    // Explicit opt-in after assembling the graph. Clones may add their
    // own time uniforms, so copy() leaves them on Three's normal path.
    this.sharedSurface = false;
  }

  customProgramCacheKey() {
    const key = super.customProgramCacheKey();
    return this.sharedSurface ? key + ':shared-surface' : key;
  }

  setupObserver(builder) {
    if (this.sharedSurface && builder.renderer?.backend?.isWebGPUBackend &&
        !this.localPositionNode && !this.positionNode && !builder.object.isSkinnedMesh) {
      return new SurfaceObserver(builder);
    }
    return super.setupObserver(builder);
  }

  copy(source) {
    super.copy(source);
    this.sharedSurface = false;
    this.localPositionNode = source.localPositionNode ?? null;
    this.postDiffuseColorNode = source.postDiffuseColorNode ?? null;
    this.snowProfile = source.snowProfile ?? null;
    return this;
  }

  setupPosition(builder) {
    if (this.localPositionNode !== null) {
      const nextPos = typeof this.localPositionNode === 'function'
        ? this.localPositionNode(builder)
        : this.localPositionNode;
      if (nextPos) positionLocal.assign(nextPos);
    }
    return super.setupPosition(builder);
  }

  setupDiffuseColor(builder) {
    super.setupDiffuseColor(builder);
    if (this.postDiffuseColorNode !== null) {
      const nextRgb = typeof this.postDiffuseColorNode === 'function'
        ? this.postDiffuseColorNode(builder)
        : this.postDiffuseColorNode;
      if (nextRgb) diffuseColor.rgb.assign(nextRgb);
    }
    if (this.snowProfile) diffuseColor.rgb.assign(snowColour(this.snowProfile));
  }
}

/**
 * Lightweight Lambert NodeMaterial with pre-instancing `localPositionNode`
 * for ambient critters, birds, fish, and insects.
 */
export class SongLambertNodeMaterial extends THREE.MeshLambertNodeMaterial {
  constructor(parameters = {}) {
    const { localPositionNode = null, postDiffuseColorNode = null, snowProfile = null, ...rest } = parameters;
    super(rest);
    this.localPositionNode = localPositionNode;
    this.postDiffuseColorNode = postDiffuseColorNode;
    this.snowProfile = snowProfile;
    this.isSongLambertNodeMaterial = true;
  }

  copy(source) {
    super.copy(source);
    this.localPositionNode = source.localPositionNode ?? null;
    this.postDiffuseColorNode = source.postDiffuseColorNode ?? null;
    this.snowProfile = source.snowProfile ?? null;
    return this;
  }

  setupPosition(builder) {
    if (this.localPositionNode !== null) {
      const nextPos = typeof this.localPositionNode === 'function'
        ? this.localPositionNode(builder)
        : this.localPositionNode;
      if (nextPos) positionLocal.assign(nextPos);
    }
    return super.setupPosition(builder);
  }

  setupDiffuseColor(builder) {
    super.setupDiffuseColor(builder);
    if (this.postDiffuseColorNode !== null) {
      const nextRgb = typeof this.postDiffuseColorNode === 'function'
        ? this.postDiffuseColorNode(builder)
        : this.postDiffuseColorNode;
      if (nextRgb) diffuseColor.rgb.assign(nextRgb);
    }
    if (this.snowProfile) diffuseColor.rgb.assign(snowColour(this.snowProfile));
  }
}

/**
 * Shared Song cloth-tint post-diffuse resolver:
 * Vertices marked with `color.r >= 1.5` receive `instanceColor * clamp(color.r - 1.0, 0.68, 1.35)`;
 * all other vertices preserve exact `vertexColor` untouched by `instanceColor`.
 */
export function makeClothMaskDiffuseResolver(fallbackRgb = [0.75, 0.42, 0.32]) {
  const fb = vec3(fallbackRgb[0], fallbackRgb[1], fallbackRgb[2]);
  return builder => {
    const rawCol = vertexColor().rgb;
    const mask = step(1.5, rawCol.r);
    const shade = clamp(rawCol.r.sub(1.0), 0.68, 1.35);
    const tint = builder.object?.instanceColor ? instanceColor.rgb : fb;
    return mix(rawCol, tint.mul(shade), mask);
  };
}

// ============================================================================
// Pure TSL Procedural Noise Library (compiles cleanly to both WGSL & GLSL)
// ============================================================================

export const tslHash21 = Fn(([p]) => {
  return fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453123));
});

export const tslHash22 = Fn(([p]) => {
  const q = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(q).mul(43758.5453));
});

export const tslHash31 = Fn(([p]) => {
  const q = fract(p.mul(0.1031)).toVar();
  q.addAssign(dot(q, q.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
});

export const tslNoise2 = Fn(([p]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
  const a = tslHash21(i);
  const b = tslHash21(i.add(vec2(1.0, 0.0)));
  const c = tslHash21(i.add(vec2(0.0, 1.0)));
  const d = tslHash21(i.add(vec2(1.0, 1.0)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
});

export const tslNoise2Deriv = Fn(([p]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
  const du = f.mul(6.0).mul(float(1.0).sub(f));
  const a = tslHash21(i);
  const b = tslHash21(i.add(vec2(1.0, 0.0)));
  const c = tslHash21(i.add(vec2(0.0, 1.0)));
  const d = tslHash21(i.add(vec2(1.0, 1.0)));
  const val = mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  const dx = mix(b.sub(a), d.sub(c), u.y).mul(du.x);
  const dy = mix(c.sub(a), d.sub(b), u.x).mul(du.y);
  return vec3(val, dx, dy);
});

export const tslFbm2 = Fn(([p]) => {
  const v0 = tslNoise2(p).mul(0.55);
  const v1 = tslNoise2(p.mul(2.07).add(vec2(3.1, 1.7))).mul(0.30);
  const v2 = tslNoise2(p.mul(4.23).sub(vec2(1.9, 4.3))).mul(0.15);
  return v0.add(v1).add(v2);
});

export const tslNoise3 = Fn(([p]) => {
  const i = floor(p);
  const f = fract(p);
  const u = f.mul(f).mul(float(3.0).sub(f.mul(2.0)));
  const n000 = tslHash31(i);
  const n100 = tslHash31(i.add(vec3(1, 0, 0)));
  const n010 = tslHash31(i.add(vec3(0, 1, 0)));
  const n110 = tslHash31(i.add(vec3(1, 1, 0)));
  const n001 = tslHash31(i.add(vec3(0, 0, 1)));
  const n101 = tslHash31(i.add(vec3(1, 0, 1)));
  const n011 = tslHash31(i.add(vec3(0, 1, 1)));
  const n111 = tslHash31(i.add(vec3(1, 1, 1)));
  const nx00 = mix(n000, n100, u.x);
  const nx10 = mix(n010, n110, u.x);
  const nx01 = mix(n001, n101, u.x);
  const nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
});

/**
 * Euclidean modulo guaranteed >= 0 in both WGSL and GLSL (unlike WGSL `%` which is truncated).
 */
export function tslEuclidMod(x, y) {
  return x.sub(y.mul(floor(x.div(y))));
}

/**
 * Creates a WebGPU-native instanced quad particle system using `THREE.Sprite` + `PointsNodeMaterial`.
 * Unlike hardware `point-list` primitives (locked to 1px in WebGPU), instanced Sprite quads support
 * arbitrary smooth multi-pixel/world sizes, soft radial edges, and custom TSL animation in WebGPU & WebGL2!
 */
export function createInstancedParticleSprite({
  count,
  positions,
  dynamicPositions = false,
  extraAttributes = {},
  materialOptions = {},
  buildNodes,
  name = 'webgpu-particles',
  cacheKey = null,
}) {
  const posAttr = new THREE.InstancedBufferAttribute(positions, 3);
  if (dynamicPositions) posAttr.setUsage(THREE.DynamicDrawUsage);
  const useGeomInstAttrs = Boolean(cacheKey);
  const posNode = useGeomInstAttrs
    ? attribute('aInstPos', 'vec3')
    : (dynamicPositions
      ? instancedDynamicBufferAttribute(posAttr)
      : instancedBufferAttribute(posAttr));

  const attrNodes = { position: posNode };
  const rawAttrs = { position: posAttr };
  const extraGeomAttrs = [];

  for (const [key, spec] of Object.entries(extraAttributes)) {
    const arr = spec.array;
    const itemSize = spec.itemSize ?? 1;
    const isDyn = Boolean(spec.dynamic);
    const attr = new THREE.InstancedBufferAttribute(arr, itemSize);
    if (isDyn) attr.setUsage(THREE.DynamicDrawUsage);
    rawAttrs[key] = attr;
    if (useGeomInstAttrs) {
      const aName = `aInst_${key}`;
      const aType = itemSize === 1 ? 'float' : itemSize === 2 ? 'vec2' : itemSize === 4 ? 'vec4' : 'vec3';
      extraGeomAttrs.push([aName, attr]);
      attrNodes[key] = attribute(aName, aType);
    } else {
      attrNodes[key] = isDyn ? instancedDynamicBufferAttribute(attr) : instancedBufferAttribute(attr);
    }
  }

  const mat = new THREE.PointsNodeMaterial({
    transparent: true,
    depthWrite: false,
    ...materialOptions,
  });
  if (cacheKey) {
    mat.customProgramCacheKey = () => cacheKey;
  }

  if (typeof buildNodes === 'function') {
    const built = buildNodes({ mat, attrs: attrNodes, rawAttrs });
    if (built?.positionNode) mat.positionNode = built.positionNode;
    else mat.positionNode = posNode;
    if (built?.sizeNode) mat.sizeNode = built.sizeNode;
    if (built?.colorNode) mat.colorNode = built.colorNode;
    if (built?.opacityNode) mat.opacityNode = built.opacityNode;
    if (built?.scaleNode) mat.scaleNode = built.scaleNode;
  } else {
    mat.positionNode = posNode;
  }

  const sprite = new THREE.Sprite(mat);
  if (useGeomInstAttrs && sprite.geometry) {
    sprite.geometry = sprite.geometry.clone();
    sprite.geometry.setAttribute('aInstPos', posAttr);
    for (let i = 0; i < extraGeomAttrs.length; i++) {
      sprite.geometry.setAttribute(extraGeomAttrs[i][0], extraGeomAttrs[i][1]);
    }
  }
  sprite.name = name;
  sprite.count = count;
  sprite.userData.particleAttributes = rawAttrs;
  sprite.frustumCulled = false;

  // Expose live attribute handles for easy CPU buffer updates & test inspection
  sprite.userData.particleAttributes = rawAttrs;
  return { sprite, material: mat, attributes: rawAttrs };
}

/**
 * Helper for soft circular radial falloff on Sprite particle UVs (0..1).
 */
export function tslSoftParticleMask(power = 2.0) {
  const d = uv().sub(0.5).mul(2.0);
  const r = length(d);
  return pow(max(0.0, float(1.0).sub(r)), power).mul(float(1.0).sub(smoothstep(0.85, 1.0, r)));
}
