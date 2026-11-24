import * as THREE from 'three/webgpu';
import {
  Fn,
  float,
  vec2,
  vec3,
  vec4,
  uniform,
  materialReference,
  attribute,
  varying,
  texture,
  uv,
  positionGeometry,
  positionLocal,
  positionWorld,
  positionView,
  cameraPosition,
  instancedBufferAttribute,
  instancedDynamicBufferAttribute,
  sin,
  cos,
  atan,
  abs,
  exp,
  pow,
  min,
  max,
  fract,
  clamp,
  mix,
  step,
  smoothstep,
  select,
  dot,
  length,
  normalize,
  cross,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import {
  tslNoise2,
  tslFbm2,
  tslEuclidMod,
  createInstancedParticleSprite,
} from './material-base.js';

// ============================================================================
// Three.js r188dev Native TSL World VFX & Particle Systems:
// - Drifting Mountain Clouds (Billboarded Instanced SpriteNodeMaterial)
// - Weather 3D Rain Streaks & Concentric Raindrop Splashes
// - Waterfalls (Cascade, Aerated Veil, Boiling Plunge Pool, Alpine Tarn)
// - Boat & Treasure-Ship Wakes
// - WebGPU Multi-Pixel Instanced Particle Sprites (Stars, Fireflies, Smoke, Petals, Opening Pigments)
// ============================================================================

/**
 * Billboarded Drifting Mountain Cloud Layer (`atmosphere.js`)
 */
export function createMountainCloudLayer({
  name,
  centers,
  layersPerCenter = 3,
  cloudTexture,
  uTime,
  uAlphaValue = 1.0,
  uCloudDark,
  uCloudLit,
  isHigh = false,
}) {
  const count = centers.length * layersPerCenter;
  const posArr = new Float32Array(count * 3);
  const scaleArr = new Float32Array(count * 2);
  const phaseArr = new Float32Array(count);

  centers.forEach(([x, y, z, width, height], i) => {
    for (let j = 0; j < layersPerCenter; j++) {
      const phase = isHigh ? (i * 2.1 + j * 1.7) : (i * 2.399 + j * 1.6);
      const idx = i * layersPerCenter + j;
      if (isHigh) {
        posArr[idx * 3] = x + Math.sin(phase) * width * 0.18;
        posArr[idx * 3 + 1] = y + j * height * 0.22;
        posArr[idx * 3 + 2] = z + Math.cos(phase) * width * 0.12;
        scaleArr[idx * 2] = width * (0.8 + j * 0.16);
        scaleArr[idx * 2 + 1] = height * (0.85 + j * 0.12);
      } else {
        posArr[idx * 3] = x + Math.sin(phase) * width * 0.22;
        posArr[idx * 3 + 1] = y + (j - 1) * height * 0.2;
        posArr[idx * 3 + 2] = z + Math.cos(phase) * width * 0.15;
        scaleArr[idx * 2] = width * (0.75 + j * 0.14);
        scaleArr[idx * 2 + 1] = height * (0.8 + j * 0.1);
      }
      phaseArr[idx] = phase;
    }
  });

  const aPos = instancedBufferAttribute(new THREE.InstancedBufferAttribute(posArr, 3));
  const aScale = instancedBufferAttribute(new THREE.InstancedBufferAttribute(scaleArr, 2));
  const aPhase = instancedBufferAttribute(new THREE.InstancedBufferAttribute(phaseArr, 1));

  const uAlpha = uniform(uAlphaValue);
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;

  const worldCenterNode = Fn(() => {
    const wDir = normalize(uWindDir);
    const driftAmp = float(24.0).add(uWindStrength.mul(68.0));
    const driftWave = sin(uWindTime.mul(0.038).add(aPhase)).mul(driftAmp);
    const wx = aPos.x.add(wDir.x.mul(driftWave)).add(sin(uTime.mul(0.012).add(aPhase)).mul(16.0));
    const wz = aPos.z.add(wDir.y.mul(driftWave)).add(cos(uTime.mul(0.009).add(aPhase.mul(2.0))).mul(10.0));
    return vec3(wx, aPos.y, wz);
  })();

  const vDist = varying(length(cameraPosition.sub(worldCenterNode)), 'vCloudDist');
  const vPhaseAlpha = varying(float(0.28).add(sin(aPhase).mul(0.08)), 'vCloudPhaseA');

  const mat = new THREE.SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  mat.name = 'drifting-mountain-clouds';
  mat.positionNode = worldCenterNode;
  mat.scaleNode = aScale;
  mat.colorNode = Fn(() => {
    const c = texture(cloudTexture, uv());
    return mix(uCloudDark, uCloudLit, c.r);
  })();
  mat.opacityNode = Fn(() => {
    const c = texture(cloudTexture, uv());
    const nearFade = smoothstep(95.0, 320.0, vDist);
    const farFade = float(1.0).sub(smoothstep(3800.0, 5800.0, vDist));
    return c.a.mul(vPhaseAlpha).mul(uAlpha).mul(nearFade).mul(farFade);
  })();

  mat.uniforms = {
    time: uTime,
    uAlpha,
    uCloudDark,
    uCloudLit,
  };

  const sprite = new THREE.Sprite(mat);
  sprite.name = name;
  sprite.count = count;
  sprite.frustumCulled = false;
  return { sprite, material: mat };
}

/**
 * Main World 3D Slanted Weather Rain Streaks (`weather-system.js`)
 */
export function createWeatherRainTSLMaterial(focusVec3, windVec2) {
  const uTime = uniform(0.0);
  const uIntensity = uniform(0.0);
  const uFocus = uniform(focusVec3);
  const uWind = uniform(windVec2);

  const aCorner = attribute('aCorner', 'vec2');
  const aSeed = attribute('aSeed', 'vec2');
  const boxSpan = vec3(136.0, 76.0, 136.0);

  const posNode = Fn(() => {
    const activeMask = smoothstep(aSeed.x.sub(0.08), aSeed.x.add(0.04), uIntensity.mul(1.05));
    const fallSpeed = float(16.0).add(uIntensity.mul(12.5)).mul(aSeed.y);
    const rel = vec3(
      positionGeometry.x.add(uTime.mul(uWind.x).mul(aSeed.y)),
      positionGeometry.y.sub(uTime.mul(fallSpeed)),
      positionGeometry.z.add(uTime.mul(uWind.y).mul(aSeed.y)),
    );
    const wrapped = tslEuclidMod(rel.sub(uFocus).add(boxSpan.mul(0.5)), boxSpan).sub(boxSpan.mul(0.5));
    const dropBase = uFocus.add(wrapped);

    const streakLen = float(0.85).add(uIntensity.mul(1.65)).mul(aSeed.y);
    const fallDir = normalize(vec3(uWind.x.mul(0.045), -1.0, uWind.y.mul(0.045)));
    const toCam = normalize(cameraPosition.sub(dropBase).add(vec3(0.0, 0.0001, 0.0)));
    const sideVec = normalize(cross(fallDir, toCam).add(vec3(0.0001, 0.0, 0.0)));
    const halfWidth = float(0.014).add(uIntensity.mul(0.010));

    const finalPos = dropBase.sub(fallDir.mul(aCorner.y.mul(streakLen))).add(sideVec.mul(aCorner.x.mul(halfWidth)));
    return select(activeMask.greaterThan(0.001), finalPos, uFocus);
  });

  const alphaNode = Fn(() => {
    const activeMask = smoothstep(aSeed.x.sub(0.08), aSeed.x.add(0.04), uIntensity.mul(1.05));
    const fallSpeed = float(16.0).add(uIntensity.mul(12.5)).mul(aSeed.y);
    const rel = vec3(
      positionGeometry.x.add(uTime.mul(uWind.x).mul(aSeed.y)),
      positionGeometry.y.sub(uTime.mul(fallSpeed)),
      positionGeometry.z.add(uTime.mul(uWind.y).mul(aSeed.y)),
    );
    const wrapped = tslEuclidMod(rel.sub(uFocus).add(boxSpan.mul(0.5)), boxSpan).sub(boxSpan.mul(0.5));
    const dropBase = uFocus.add(wrapped);
    const dist = length(wrapped.xz);
    const radialFade = float(1.0).sub(smoothstep(46.0, 67.0, dist));
    const nearClip = smoothstep(1.2, 3.6, length(cameraPosition.sub(dropBase)));
    return activeMask.mul(radialFade).mul(nearClip).mul(float(0.22).add(uIntensity.mul(0.34)));
  });

  const vCorner = varying(aCorner, 'vWRainCorner');
  const vAlpha = varying(alphaNode(), 'vWRainAlpha');

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  mat.positionNode = posNode();
  mat.colorNode = vec3(0.84, 0.91, 0.90);
  mat.opacityNode = Fn(() => {
    const across = float(1.0).sub(abs(vCorner.x));
    const tipFade = sin(vCorner.y.mul(3.14159265));
    const a = vAlpha.mul(across).mul(tipFade);
    a.lessThan(0.002).discard();
    return a;
  })();
  mat.uniforms = { uTime, uIntensity, uFocus, uWind };
  return mat;
}

/**
 * Raindrop Concentric Ripples on Water & Stone (`weather-system.js`)
 */
export function createWeatherSplashTSLMaterial(phaseAttr, isWaterAttr) {
  const uTime = uniform(0.0);
  const uIntensity = uniform(0.0);
  const aPhase = instancedBufferAttribute(phaseAttr);
  const aIsWater = instancedDynamicBufferAttribute(isWaterAttr);

  const cycleNode = fract(uTime.mul(float(1.15).add(fract(aPhase.mul(13.7)).mul(0.65))).add(aPhase.mul(7.3)));
  const activeNode = smoothstep(aPhase.sub(0.08), aPhase.add(0.05), uIntensity.mul(1.08));

  const vLife = varying(cycleNode, 'vSplashLife');
  const vActive = varying(activeNode, 'vSplashActive');
  const vIsWater = varying(aIsWater, 'vSplashWater');

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    fog: true,
  });

  // Note: `positionLocal` is post-instance, so scale around instance center using `positionGeometry`
  const maxScale = mix(0.38, float(0.95).add(uIntensity.mul(0.55)), aIsWater);
  const scaleFactor = float(0.12).add(cycleNode.mul(maxScale));
  mat.positionNode = positionLocal.add(positionGeometry.mul(scaleFactor.sub(1.0)));

  mat.colorNode = vec3(0.86, 0.93, 0.91);
  mat.opacityNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    r.greaterThan(1.0).or(vActive.lessThanEqual(0.01)).discard();
    const a1 = r.sub(0.82).div(0.14);
    const a2 = r.sub(0.44).div(0.12);
    const ring1 = exp(a1.mul(a1).negate());
    const ring2 = exp(a2.mul(a2).negate()).mul(0.55).mul(vIsWater);
    const fade = float(1.0).sub(vLife).mul(sin(min(1.0, vLife.mul(4.0)).mul(1.5707)));
    return ring1.add(ring2).mul(fade).mul(vActive).mul(mix(0.28, 0.52, vIsWater));
  })();
  mat.uniforms = { uTime, uIntensity };
  return mat;
}

// ============================================================================
// Waterfalls & Alpine Cirque Tarns (`waterfall.js`) — Cached Singletons
// Eliminates 60+ redundant WGSL->DXIL shader compilations during WebGPU boot!
// ============================================================================
const WATERFALL_CASCADE_MAT_CACHE = new Map();
const WATERFALL_VEIL_MAT_CACHE = new WeakMap();
let SHARED_PLUNGE_BOIL_MAT = null;
const ALPINE_TARN_MAT_CACHE = new Map();
const BOAT_WAKE_MAT_CACHE = new Map();

export function createWaterfallCascadeTSLMaterial({ colorTop = 0x7daab8, colorBottom = 0xf0f8f2 } = {}) {
  const key = `${colorTop}|${colorBottom}`;
  if (WATERFALL_CASCADE_MAT_CACHE.has(key)) return WATERFALL_CASCADE_MAT_CACHE.get(key);
  const uTime = uniform(0.0);
  const uRainBoost = uniform(0.0);
  const uTop = uniform(new THREE.Color(colorTop));
  const uBottom = uniform(new THREE.Color(colorBottom));
  const aSteep = attribute('aSteep', 'float');
  const vSteep = varying(aSteep, 'vWfSteep');

  const rgbaNode = Fn(() => {
    const vUv = uv();
    const accelX = vUv.x.add(vUv.x.mul(vUv.x).mul(0.36));
    const speed = float(2.9).add(uRainBoost.mul(1.1));

    const sprayEdgeNoise = tslNoise2(vec2(accelX.mul(14.0).sub(uTime.mul(speed).mul(0.85)), vUv.y.mul(12.0))).mul(0.11);
    const edge = smoothstep(0.0, float(0.22).add(sprayEdgeNoise), vUv.y)
      .mul(float(1.0).sub(smoothstep(float(0.78).sub(sprayEdgeNoise), 1.0, vUv.y)));
    const centerCore = float(1.0).sub(smoothstep(0.04, 0.5, abs(vUv.y.sub(0.5))));

    const streamChords = float(0.55).add(sin(vUv.y.mul(18.8495).add(sin(vUv.x.mul(9.0)).mul(0.8))).mul(0.45));
    const streakCoarse = tslFbm2(vec2(accelX.mul(9.5).sub(uTime.mul(speed)), vUv.y.mul(28.0)));
    const streakFine = tslNoise2(vec2(accelX.mul(24.0).sub(uTime.mul(speed.mul(1.55))), vUv.y.mul(64.0).add(4.2)));
    const silkyThreads = smoothstep(0.30, 0.85, streakCoarse.mul(0.62).add(streakFine.mul(0.38)));

    const lipCrest = smoothstep(0.34, 0.78, vSteep).mul(float(0.42).add(silkyThreads.mul(streamChords).mul(0.58)));
    const ledgeSteps = smoothstep(0.58, 0.96, sin(vUv.x.mul(22.0).sub(0.5)).mul(0.5).add(0.5)).mul(0.34).mul(float(0.4).add(vSteep.mul(0.6)));
    const plungeFoam = smoothstep(0.76, 1.0, vUv.x).mul(float(0.72).add(streakFine.mul(0.28)));

    const whiteWater = clamp(
      silkyThreads.mul(float(0.34).add(vSteep.mul(0.48)).add(centerCore.mul(0.26))).mul(streamChords)
        .add(lipCrest.mul(0.45))
        .add(ledgeSteps)
        .add(plungeFoam),
      0.0,
      1.0,
    );

    const deepJade = vec3(0.16, 0.38, 0.42);
    const clearEmerald = mix(uTop, uBottom, smoothstep(0.0, 0.90, vUv.x));
    const waterBody = mix(deepJade, clearEmerald, float(0.55).add(centerCore.mul(0.45)));
    const foamSnow = vec3(0.95, 0.985, 0.965);
    const sparkle = pow(max(0.0, streakFine.mul(streakCoarse)), 4.0).mul(0.42);
    const col = mix(waterBody, foamSnow, whiteWater.mul(0.90)).add(vec3(0.30, 0.36, 0.34).mul(sparkle));
    const alpha = edge.mul(clamp(float(0.48).add(whiteWater.mul(0.46)).add(centerCore.mul(0.14)).add(uRainBoost.mul(0.08)), 0.0, 0.96));
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  mat.userData.noCastShadow = true;
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime, uRainBoost, uTop, uBottom };
  WATERFALL_CASCADE_MAT_CACHE.set(key, mat);
  return mat;
}

export function createWaterfallVeilTSLMaterial(uTime) {
  if (uTime && WATERFALL_VEIL_MAT_CACHE.has(uTime)) return WATERFALL_VEIL_MAT_CACHE.get(uTime);
  const aSteep = attribute('aSteep', 'float');
  const vSteep = varying(aSteep, 'vWfVeilSteep');

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  mat.userData.noCastShadow = true;
  mat.colorNode = vec3(0.96, 0.995, 0.98);
  mat.opacityNode = Fn(() => {
    const activeDrop = smoothstep(0.14, 0.56, vSteep);
    activeDrop.lessThan(0.02).discard();
    const vUv = uv();
    const edge = sin(vUv.y.mul(3.14159265));
    const droplets = tslNoise2(vec2(vUv.x.mul(26.0).sub(uTime.mul(5.4)), vUv.y.mul(34.0)));
    const mist = tslNoise2(vec2(vUv.x.mul(8.5).sub(uTime.mul(2.5)), vUv.y.mul(10.0).add(3.1)));
    return activeDrop.mul(pow(max(0.0, edge), 0.75)).mul(smoothstep(0.28, 0.85, droplets.mul(0.62).add(mist.mul(0.38)))).mul(0.72);
  })();
  mat.uniforms = { uTime };
  if (uTime) WATERFALL_VEIL_MAT_CACHE.set(uTime, mat);
  return mat;
}

export function createPlungeBoilTSLMaterial(_seed = 0) {
  if (SHARED_PLUNGE_BOIL_MAT) return SHARED_PLUNGE_BOIL_MAT;
  const uTime = uniform(0.0);
  const rgbaNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    r.greaterThan(1.0).discard();
    const ang = atan(p.y, p.x);
    const worldPhase = positionWorld.x.add(positionWorld.z).mul(0.19);
    const tLoc = uTime.add(worldPhase);
    const waveRing = sin(r.mul(22.0).sub(tLoc.mul(4.8)).add(tslNoise2(p.mul(4.0)).mul(2.2))).mul(0.5).add(0.5);
    const churn = tslNoise2(vec2(ang.mul(3.8), r.mul(7.5).sub(tLoc.mul(2.6))));
    const coreFoam = float(1.0).sub(smoothstep(0.06, 0.68, r)).mul(float(0.58).add(churn.mul(0.42)));
    const outerRings = float(1.0).sub(smoothstep(0.30, 1.0, r)).mul(pow(waveRing, 2.6)).mul(0.52);
    const alpha = clamp(coreFoam.mul(0.82).add(outerRings), 0.0, 0.88).mul(float(1.0).sub(smoothstep(0.82, 1.0, r)));
    const col = mix(vec3(0.76, 0.90, 0.87), vec3(0.97, 0.99, 0.98), clamp(coreFoam.add(waveRing.mul(0.35)), 0.0, 1.0));
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    fog: true,
  });
  mat.userData.noCastShadow = true;
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime };
  SHARED_PLUNGE_BOIL_MAT = mat;
  return mat;
}

export function createAlpineTarnTSLMaterial(spillDirZ = 1) {
  const dirKey = spillDirZ >= 0 ? 1 : -1;
  if (ALPINE_TARN_MAT_CACHE.has(dirKey)) return ALPINE_TARN_MAT_CACHE.get(dirKey);
  const uTime = uniform(0.0);
  const uSpillDir = uniform(dirKey);

  const rgbaNode = Fn(() => {
    const tUv = uv();
    const rad = clamp(tUv.x, 0.0, 1.0);
    const towardSpill = clamp(tUv.y, -1.0, 1.0);
    const wp = positionWorld.xz;

    const flowT = uTime.mul(0.55);
    const w1 = tslNoise2(wp.mul(0.22).add(vec2(0.0, uSpillDir.negate().mul(flowT).mul(1.4))));
    const w2 = tslNoise2(wp.mul(0.52).add(vec2(flowT.mul(0.35), uSpillDir.negate().mul(flowT).mul(2.1))));
    const ripple = w1.mul(0.6).add(w2.mul(0.4)).sub(0.5);

    const deepTarn = vec3(0.010, 0.056, 0.072);
    const shallowJade = vec3(0.036, 0.148, 0.134);
    const peakRefl = vec3(0.014, 0.082, 0.096);
    const skyRefl = vec3(0.16, 0.28, 0.27);

    const V = normalize(cameraPosition.sub(positionWorld).add(vec3(0.0, 0.0001, 0.0)));
    const N = normalize(vec3(ripple.mul(0.22), 1.0, ripple.mul(0.26)));
    const fresnel = float(0.08).add(pow(float(1.0).sub(max(dot(N, V), 0.0)), 3.6).mul(0.56));
    const reflBand = smoothstep(-0.18, 0.28, sin(wp.x.mul(0.35).add(ripple.mul(4.2))).mul(0.5).add(towardSpill.mul(0.35)));

    const c0 = mix(deepTarn, shallowJade, smoothstep(0.42, 0.96, rad));
    const c1 = mix(c0, mix(peakRefl, skyRefl, reflBand), fresnel.mul(0.68));
    const sunSpark = pow(max(0.0, ripple.add(0.36)), 6.0).mul(0.35);
    const spillDraw = smoothstep(0.55, 0.98, towardSpill).mul(smoothstep(0.38, 0.95, w2));
    const col = mix(c1.add(vec3(0.32, 0.42, 0.38).mul(sunSpark)), vec3(0.52, 0.68, 0.66), spillDraw.mul(0.55));
    const shoreAlpha = float(1.0).sub(smoothstep(0.80, 1.0, rad)).mul(0.96);
    return vec4(col, shoreAlpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  mat.name = 'alpine-tarn-water';
  mat.userData.noCastShadow = true;
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime, uSpillDir };
  ALPINE_TARN_MAT_CACHE.set(dirKey, mat);
  return mat;
}

/**
 * Animated Boat & Treasure-Ship Wake Foam Trail (`ambient-life.js`, `song-treasure-ships.js`)
 */
export function createBoatWakeTSLMaterial({
  color = [0.79, 0.87, 0.75],
  rippleFreq = 58.0,
  speed = 2.8,
  alphaScale = 0.38,
  fadeEndStart = 0.28,
} = {}) {
  const key = `${color.join(',')}|${rippleFreq}|${speed}|${alphaScale}|${fadeEndStart}`;
  if (BOAT_WAKE_MAT_CACHE.has(key)) return BOAT_WAKE_MAT_CACHE.get(key);
  const uTime = uniform(0.0);
  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  mat.colorNode = vec3(color[0], color[1], color[2]);
  mat.opacityNode = Fn(() => {
    const vUv = uv();
    const edge = sin(vUv.x.mul(3.14159265));
    const fade = smoothstep(0.0, 0.085, vUv.y).mul(float(1.0).sub(smoothstep(fadeEndStart, 1.0, vUv.y)));
    const ripples = float(0.68).add(sin(vUv.y.mul(rippleFreq).sub(uTime.mul(speed))).mul(0.32));
    return edge.mul(fade).mul(ripples).mul(alphaScale);
  })();
  mat.uniforms = { time: uTime };
  BOAT_WAKE_MAT_CACHE.set(key, mat);
  return mat;
}

// ============================================================================
// WebGPU Native Multi-Pixel Instanced Particle Sprites
// (Replaces legacy WebGL gl_PointSize Points shaders cleanly!)
// ============================================================================

/**
 * Night Sky Twinkling Starfield (`day-night-system.js`)
 */
export function createStarfieldSprite({ positions, colors, meta }) {
  const uTime = uniform(0.0);
  const uAlpha = uniform(0.0);
  const count = positions.length / 3;

  const built = createInstancedParticleSprite({
    count,
    positions,
    extraAttributes: {
      color: { array: colors, itemSize: 3 },
      aStarMeta: { array: meta, itemSize: 2 },
    },
    materialOptions: {
      sizeAttenuation: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    },
    name: 'song-night-starfield',
    buildNodes: ({ attrs }) => {
      const dir = normalize(attrs.position);
      const horizonFade = smoothstep(0.03, 0.22, dir.y);
      const twinkle = float(0.72).add(sin(uTime.mul(float(1.8).add(fract(attrs.aStarMeta.y).mul(2.6))).add(attrs.aStarMeta.y)).mul(0.28));
      const vColor = varying(attrs.color, 'vStarColor');
      const vWeight = varying(horizonFade.mul(twinkle), 'vStarWeight');

      return {
        positionNode: attrs.position,
        sizeNode: attrs.aStarMeta.x.mul(1.45),
        colorNode: vColor,
        opacityNode: Fn(() => {
          const r = length(uv().sub(0.5).mul(2.0));
          r.greaterThan(1.0).discard();
          const core = pow(float(1.0).sub(r), 2.55).mul(float(1.0).sub(smoothstep(0.65, 1.0, r)));
          return core.mul(vWeight).mul(uAlpha);
        })(),
      };
    },
  });

  built.material.uniforms = { uTime, uAlpha };
  built.sprite.renderOrder = -980;
  built.sprite.visible = false;
  return built;
}

/**
 * Night Glowing Meadow Fireflies (`day-night-system.js`)
 */
export function createFireflySprite({ offsets, phases }) {
  const uTime = uniform(0.0);
  const uAlpha = uniform(0.0);
  const uCenter = uniform(new THREE.Vector3());
  const count = offsets.length / 3;

  const built = createInstancedParticleSprite({
    count,
    positions: offsets,
    extraAttributes: {
      aPhase: { array: phases, itemSize: 1 },
    },
    materialOptions: {
      sizeAttenuation: true,
      fog: false,
      blending: THREE.AdditiveBlending,
    },
    name: 'song-night-fireflies',
    buildNodes: ({ attrs }) => {
      const posNode = Fn(() => {
        const px = uCenter.x.add(attrs.position.x).add(sin(uTime.mul(0.9).add(attrs.aPhase)).mul(2.2));
        const py = max(1.2, uCenter.y.mul(0.35)).add(attrs.position.y).add(sin(uTime.mul(1.4).add(attrs.aPhase.mul(1.7))).mul(0.85));
        const pz = uCenter.z.add(attrs.position.z).add(cos(uTime.mul(0.8).add(attrs.aPhase.mul(1.3))).mul(2.2));
        return vec3(px, py, pz);
      })();
      const pulse = pow(sin(uTime.mul(2.8).add(attrs.aPhase.mul(3.1))).mul(0.5).add(0.5), 2.2);
      const vPulse = varying(pulse, 'vFfPulse');

      return {
        positionNode: posNode,
        sizeNode: float(0.45),
        colorNode: vec3(0.84, 1.05, 0.46),
        opacityNode: Fn(() => {
          const r = length(uv().sub(0.5).mul(2.0));
          r.greaterThan(1.0).discard();
          return pow(float(1.0).sub(r), 2.0).mul(vPulse).mul(uAlpha);
        })(),
      };
    },
  });

  built.material.uniforms = { uTime, uAlpha, uCenter };
  built.sprite.visible = false;
  return built;
}

/**
 * Opening Scroll Rising Mineral Pigments (`opening.js`)
 */
export function createOpeningPigmentSprite({ positions, seeds }) {
  const uTime = uniform(0.0);
  const uOpacity = uniform(0.0);
  const count = seeds.length;

  const built = createInstancedParticleSprite({
    count,
    positions,
    extraAttributes: {
      seed: { array: seeds, itemSize: 1 },
    },
    materialOptions: {
      sizeAttenuation: true,
      fog: false,
      blending: THREE.AdditiveBlending,
    },
    name: 'opening-mineral-pigments',
    buildNodes: ({ attrs }) => {
      const posNode = Fn(() => {
        const px = attrs.position.x.add(sin(attrs.seed.mul(31.0).add(uTime.mul(0.8))).mul(9.0));
        const py = attrs.position.y.add(uTime.sub(3.0).mul(float(9.0).add(attrs.seed.mul(10.0))));
        const pz = attrs.position.z.add(cos(attrs.seed.mul(19.0).add(uTime.mul(0.5))).mul(12.0));
        return vec3(px, py, pz);
      })();
      const vSeed = varying(attrs.seed, 'vOpenSeed');

      return {
        positionNode: posNode,
        sizeNode: float(2.2).add(attrs.seed.mul(3.2)),
        colorNode: mix(vec3(0.25, 0.68, 0.64), vec3(1.35, 1.06, 0.49), step(0.64, vSeed)),
        opacityNode: Fn(() => {
          const r = length(uv().sub(0.5).mul(2.0));
          r.greaterThan(1.0).discard();
          const s = sin(vSeed.mul(38.0).add(uTime.mul(2.0)));
          return pow(max(0.0, float(1.0).sub(r)), 2.0).mul(uOpacity).mul(float(0.35).add(s.mul(s).mul(0.65)));
        })(),
      };
    },
  });

  built.material.uniforms = { time: uTime, opacity: uOpacity };
  return built;
}

/**
 * Realistic Soft-Feathered Volumetric Hearth & Temple Incense Smoke Plumes (`bianliang-atmosphere-fx.js`)
 * Uses FBM-warped billowing wisps + cubic radial feathering + top-lit self-shadowing (ZERO hard circles!)
 */
export function createVolumetricSmokePlumeSprite(count, { name = 'volumetric-smoke-plumes' } = {}) {
  const posArr = new Float32Array(count * 3);
  const alphaArr = new Float32Array(count);
  const sizeArr = new Float32Array(count);
  const seedArr = new Float32Array(count);
  const colArr = new Float32Array(count * 3);
  const uTime = uniform(0.0);
  const uNight = uniform(0.0);

  const built = createInstancedParticleSprite({
    count,
    positions: posArr,
    dynamicPositions: true,
    extraAttributes: {
      aOpacity: { array: alphaArr, itemSize: 1, dynamic: true },
      aSize: { array: sizeArr, itemSize: 1, dynamic: true },
      aSeed: { array: seedArr, itemSize: 1, dynamic: false },
      aColor: { array: colArr, itemSize: 3, dynamic: false },
    },
    materialOptions: {
      sizeAttenuation: true,
      fog: true,
    },
    name,
    buildNodes: ({ attrs }) => {
      const vAlpha = varying(attrs.aOpacity, 'vVSmokeA');
      const vSeed = varying(attrs.aSeed, 'vVSmokeS');
      const vColor = varying(attrs.aColor, 'vVSmokeC');

      const rgbaNode = Fn(() => {
        vAlpha.lessThanEqual(0.002).discard();
        const rawP = uv().sub(0.5).mul(2.0);
        const rBase = length(rawP);
        rBase.greaterThan(0.99).discard();

        // Gentle per-puff curl rotation & organic FBM billowing silhouette (never a circular disc!)
        const spinSign = select(fract(vSeed.mul(13.7)).greaterThan(0.5), float(1.0), float(-1.0));
        const rotAng = vSeed.mul(6.2831853).add(uTime.mul(0.24).mul(spinSign));
        const cA = cos(rotAng);
        const sA = sin(rotAng);
        const rotP = vec2(
          rawP.x.mul(cA).sub(rawP.y.mul(sA)),
          rawP.x.mul(sA).add(rawP.y.mul(cA)),
        );

        const uvCoarse = rotP.mul(1.85).add(vec2(vSeed.mul(17.3), uTime.mul(-0.34).add(vSeed.mul(9.1))));
        const uvFine = rotP.mul(3.9).sub(vec2(uTime.mul(0.22).add(vSeed.mul(5.7)), uTime.mul(0.52)));
        const nCoarse = tslFbm2(uvCoarse);
        const nFine = tslNoise2(uvFine);

        // Warp radial contour with FBM turbulence so edges break into delicate rising wisps
        const warp = nCoarse.sub(0.5).mul(0.62).add(nFine.sub(0.5).mul(0.24));
        const rWarped = clamp(rBase.add(warp), 0.0, 1.0);
        const softCore = pow(max(0.0, float(1.0).sub(rWarped)), 2.15);
        const edgeFade = float(1.0).sub(smoothstep(0.58, 0.98, rBase));
        const wisps = float(0.42).add(smoothstep(0.22, 0.80, nCoarse.mul(0.55).add(nFine.mul(0.45))).mul(0.58));
        const alpha = softCore.mul(edgeFade).mul(wisps).mul(vAlpha);
        alpha.lessThan(0.003).discard();

        // Top-lit sunlit woodsmoke cream vs cool misty shadow underside; softly hearth-warmed at night
        const topLit = smoothstep(-0.55, 0.65, rawP.y.add(nCoarse.sub(0.5).mul(0.55)));
        const dayCol = mix(vColor.mul(0.72), vColor.mul(1.06), topLit);
        const nightCol = mix(vec3(0.14, 0.14, 0.16), vec3(0.36, 0.28, 0.20), topLit);
        const finalCol = mix(dayCol, nightCol, uNight);

        return vec4(finalCol, clamp(alpha, 0.0, 0.52));
      })();

      return {
        positionNode: attrs.position,
        sizeNode: select(attrs.aOpacity.greaterThan(0.002), attrs.aSize, float(0.0)),
        colorNode: rgbaNode.rgb,
        opacityNode: rgbaNode.a,
      };
    },
  });

  built.material.uniforms = { uTime, uNight };
  built.sprite.renderOrder = 3;
  return built;
}

/**
 * Village Chimney Cooking Smoke (`village-life.js`)
 */
export function createChimneySmokeSprite(count) {
  const posArr = new Float32Array(count * 3);
  const alphaArr = new Float32Array(count);
  const sizeArr = new Float32Array(count);

  const built = createInstancedParticleSprite({
    count,
    positions: posArr,
    dynamicPositions: true,
    extraAttributes: {
      aOpacity: { array: alphaArr, itemSize: 1, dynamic: true },
      aSize: { array: sizeArr, itemSize: 1, dynamic: true },
    },
    materialOptions: {
      sizeAttenuation: true,
      fog: true,
    },
    name: 'thin-village-cooking-smoke',
    buildNodes: ({ attrs }) => {
      const vAlpha = varying(attrs.aOpacity, 'vSmokeA');
      return {
        positionNode: attrs.position,
        sizeNode: attrs.aSize.mul(2.2),
        colorNode: vec3(0.90, 0.91, 0.86),
        opacityNode: Fn(() => {
          const r = length(uv().sub(0.5).mul(2.0));
          r.greaterThan(1.0).discard();
          return pow(max(0.0, float(1.0).sub(r.mul(r))), 1.75).mul(vAlpha);
        })(),
      };
    },
  });

  return built;
}

/**
 * Drifting Peach Blossom Petals (`song-woodlands.js`)
 */
export function createPeachPetalSprite(positions) {
  const count = positions.length / 3;
  return createInstancedParticleSprite({
    count,
    positions,
    dynamicPositions: true,
    materialOptions: {
      sizeAttenuation: true,
      fog: true,
    },
    name: 'drifting-peach-blossom-petals',
    buildNodes: ({ attrs }) => ({
      positionNode: attrs.position,
      sizeNode: float(0.28),
      colorNode: vec3(0.95, 0.68, 0.75),
      opacityNode: Fn(() => {
        const p = uv().sub(0.5);
        const d = length(vec2(p.x.mul(1.35), p.y)).mul(2.0);
        d.greaterThan(1.0).discard();
        return float(1.0).sub(d.mul(d)).mul(0.82);
      })(),
    }),
  });
}

/**
 * Waterfall Plunge Pool Rising Mist Cloud Sprite (`waterfall.js`)
 */
export function createPlungeMistSprite({ positions, textureMap, worldSize = 4.4 }) {
  const count = positions.length / 3;

  // 全卷 55+ 处瀑布飞沫严格共享 1 条 WGSL 粒子管线（通过 materialReference 驱动各自缩放与透明度，根除 55 次重复 DXC 编译！）
  const refSize = materialReference('_worldSize', 'float');
  const refOpacity = materialReference('_uOpacity', 'float');
  const built = createInstancedParticleSprite({
    count,
    positions,
    dynamicPositions: true,
    materialOptions: {
      sizeAttenuation: true,
      fog: true,
    },
    name: 'plunge-spray-mist',
    cacheKey: 'song-plunge-mist-sprite-v1',
    buildNodes: ({ mat, attrs }) => {
      mat._worldSize = worldSize;
      mat._uOpacity = 0.55;
      return {
        positionNode: attrs.position,
        sizeNode: refSize,
        colorNode: vec3(0.96, 0.98, 0.96),
        opacityNode: texture(textureMap, uv()).a.mul(refOpacity),
      };
    },
  });
  built.material.uniforms = {
    uOpacity: {
      get value() { return built.material._uOpacity; },
      set value(v) { built.material._uOpacity = v; },
    },
  };
  built.sprite.renderOrder = 4;
  return built;
}
