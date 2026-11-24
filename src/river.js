import * as THREE from 'three/webgpu';
import { getGlobalWindState } from './wind-field.js';
import { createGreatRiverTSLMaterial, createShorelineTSLMaterial } from './tsl/water-node.js';

// ============================================================================
// 2D Inverse-FFT Capillary-Gravity Wave Slope Field
// Precomputes a tileable 256x256 complex slope texture:
//   RG = Re(dEta/dx, dEta/dy), BA = Im(dEta/dx, dEta/dy)
// Cached as a module singleton so repeated world builds take 0 ms.
// ============================================================================
let cachedWaveTexture = null;

function fft1(re, im, N, stride, offset) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = offset + i * stride;
      const b = offset + j * stride;
      let t = re[a]; re[a] = re[b]; re[b] = t;
      t = im[a]; im[a] = im[b]; im[b] = t;
    }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const half = len >> 1;
    const ang = (2 * Math.PI) / len;
    const wRe = Math.cos(ang);
    const wIm = Math.sin(ang);
    for (let i = 0; i < N; i += len) {
      let uRe = 1;
      let uIm = 0;
      for (let j = 0; j < half; j++) {
        const a = offset + (i + j) * stride;
        const b = offset + (i + j + half) * stride;
        const vRe = re[b] * uRe - im[b] * uIm;
        const vIm = re[b] * uIm + im[b] * uRe;
        re[b] = re[a] - vRe;
        im[b] = im[a] - vIm;
        re[a] += vRe;
        im[a] += vIm;
        const nextURe = uRe * wRe - uIm * wIm;
        uIm = uRe * wIm + uIm * wRe;
        uRe = nextURe;
      }
    }
  }
}

function fft2(re, im, N) {
  for (let y = 0; y < N; y++) fft1(re, im, N, 1, y * N);
  for (let x = 0; x < N; x++) fft1(re, im, N, N, x);
}

export function getWaveSlopeTexture(N = 256, seed = 11) {
  if (cachedWaveTexture) return cachedWaveTexture;

  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s & 0xffffff) / 0x1000000;
  };
  const gauss = () => {
    const u = Math.max(1e-6, rnd());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  };

  const sxRe = new Float32Array(N * N);
  const sxIm = new Float32Array(N * N);
  const syRe = new Float32Array(N * N);
  const syIm = new Float32Array(N * N);

  const windAngle = 0.58;
  const wx = Math.cos(windAngle);
  const wy = Math.sin(windAngle);
  const peak = 5.6;

  for (let y = 0; y < N; y++) {
    const ky = y < N / 2 ? y : y - N;
    for (let x = 0; x < N; x++) {
      const kx = x < N / 2 ? x : x - N;
      if (kx === 0 && ky === 0) continue;
      const k = Math.hypot(kx, ky);
      if (k < 1.5 || k > N * 0.42) continue;

      const cosA = (kx * wx + ky * wy) / k;
      const spread = Math.pow(Math.max(0, cosA), 2.8) + 0.14 * Math.pow(Math.max(0, -cosA), 1.5);
      const spec = Math.pow(k, -2.1) * Math.exp(-(k * k) / (peak * peak * 18.0)) * spread;
      const amp = Math.sqrt(spec);
      const hRe = gauss() * amp;
      const hIm = gauss() * amp;
      const idx = y * N + x;

      sxRe[idx] = -kx * hIm;
      sxIm[idx] = kx * hRe;
      syRe[idx] = -ky * hIm;
      syIm[idx] = ky * hRe;
    }
  }

  fft2(sxRe, sxIm, N);
  fft2(syRe, syIm, N);

  let rms = 0;
  for (let i = 0; i < N * N; i++) {
    rms += sxRe[i] * sxRe[i] + syRe[i] * syRe[i];
  }
  const norm = 1 / (Math.sqrt(rms / (N * N)) || 1);

  const halfData = new Uint16Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    halfData[i * 4 + 0] = THREE.DataUtils.toHalfFloat(sxRe[i] * norm);
    halfData[i * 4 + 1] = THREE.DataUtils.toHalfFloat(syRe[i] * norm);
    halfData[i * 4 + 2] = THREE.DataUtils.toHalfFloat(sxIm[i] * norm);
    halfData[i * 4 + 3] = THREE.DataUtils.toHalfFloat(syIm[i] * norm);
  }

  const tex = new THREE.DataTexture(halfData, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedWaveTexture = tex;
  return tex;
}

export function createDefaultActivityCenters() {
  return [
    new THREE.Vector4(-390.0, 12.0, 6.2, 0.85),   // 0: 桥村主木栈码头桩群
    new THREE.Vector4(-386.0, 9.0, 5.2, 0.92),    // 1: 码头停泊乌篷渔舟
    new THREE.Vector4(-325.0, -35.0, 6.8, 0.88),  // 2: 主虹桥西水墩
    new THREE.Vector4(-295.0, -35.0, 6.8, 0.88),  // 3: 主虹桥东水墩
    new THREE.Vector4(607.0, 154.0, 8.2, 1.25),   // 4: 江畔转动大水磨轮激水涟漪
    new THREE.Vector4(665.0, 181.0, 6.4, 0.90),   // 5: 东津渡口与渡船
    new THREE.Vector4(-340.0, 26.0, 5.5, 0.65),   // 6..11: 动态舟楫涟漪槽位
    new THREE.Vector4(-260.0, -18.0, 5.5, 0.65),
    new THREE.Vector4(140.0, 85.0, 5.5, 0.65),
    new THREE.Vector4(520.0, 210.0, 5.5, 0.65),
    new THREE.Vector4(-1420.0, 325.0, 5.5, 0.65),
    new THREE.Vector4(1540.0, 260.0, 5.5, 0.65),
  ];
}

export const WAKE_TRAIL_LENGTH = 16;

export function createDefaultWakeTrail() {
  return Array.from({ length: WAKE_TRAIL_LENGTH }, () => new THREE.Vector4(0, 0, 0.4, 0));
}

export function sampleRiverSurfaceY(x, z, time = 0) {
  const wind = getGlobalWindState();
  const wScale = 0.75 + wind.strength * 2.2;
  const flow = 1.0 + wind.strength * 0.85;
  return -0.06 + (
    Math.sin(x * 0.021 + z * 0.014 + time * 0.48 * flow) * 0.026
    + Math.sin(z * 0.038 - x * 0.009 - time * 0.34 * flow) * 0.014
    + Math.sin(x * 0.0085 - z * 0.012 + time * 0.24 * flow) * 0.018
  ) * wScale;
}

/**
 * Native Three.js r188dev WebGPU + TSL Great River with real-time planar `reflector()`,
 * 2D Inverse-FFT capillary-gravity waves, analytic swells, rain ripples & Kelvin V-wake!
 */
export function createRiver({ usePlanarReflection = true } = {}) {
  const waveTexture = getWaveSlopeTexture(256, 11);
  const wakeTrailArray = createDefaultWakeTrail();
  const activityCentersArray = createDefaultActivityCenters();

  const { material, reflection } = createGreatRiverTSLMaterial({
    waveTexture,
    wakeTrailArray,
    activityCentersArray,
    sunDirectionVec: new THREE.Vector3(-0.64, 0.60, 0.48).normalize(),
    sunColorHex: 0xfff0c8,
    waterColorHex: 0x29685e,
    usePlanarReflection,
    reflectionScale: 0.24,
  });

  const geometry = new THREE.PlaneGeometry(52000, 36000, 520, 190);
  const river = new THREE.Mesh(geometry, material);
  river.name = 'reflective-great-river';
  river.isWater = true;
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -0.06, 100);
  river.castShadow = false;
  river.receiveShadow = true;

  if (reflection?.target) {
    river.add(reflection.target);
    river.userData.reflector = reflection;
  }

  return river;
}

export function createShorelineMaterial(time) {
  return createShorelineTSLMaterial(time);
}
