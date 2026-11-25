import * as THREE from 'three/webgpu';
import {
  createGoldenMistAuraTSLMaterial,
  createGoldenMistRibbonTSLMaterial,
} from './tsl/vfx-flight-aura-node.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

let sharedMoteTexture = null;
export function getGoldenMoteTexture() {
  if (sharedMoteTexture) return sharedMoteTexture;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - size * 0.5) / (size * 0.5);
      const dy = (y + 0.5 - size * 0.5) / (size * 0.5);
      const r = Math.hypot(dx, dy);
      const soft = Math.pow(Math.max(0, 1 - r), 2.6);
      const gleam = Math.pow(Math.max(0, 1 - Math.abs(dx) * 6.0), 2.0) * Math.max(0, 1 - r) * 0.35
        + Math.pow(Math.max(0, 1 - Math.abs(dy) * 6.0), 2.0) * Math.max(0, 1 - r) * 0.35;
      const a = clamp(soft + gleam, 0, 1);
      const idx = (y * size + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 244;
      data[idx + 2] = 202;
      data[idx + 3] = Math.round(a * 255);
    }
  }
  sharedMoteTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  sharedMoteTexture.colorSpace = THREE.SRGBColorSpace;
  sharedMoteTexture.needsUpdate = true;
  return sharedMoteTexture;
}

/**
 * 创建半透明流金灵韵光环 + 旋卷金色雾气材质 (Native TSL)
 */
export function createGoldenMistAuraMaterial(opts = {}) {
  return createGoldenMistAuraTSLMaterial(opts);
}

/**
 * 创建三维立体环绕的轻盈金色烟霞雾带材质 (Native TSL)
 */
export function createGoldenMistRibbonMaterial(opts = {}) {
  return createGoldenMistRibbonTSLMaterial(opts);
}

/**
 * 生成沿 3D 轨道盘旋缭绕的半透明金色雾气丝带几何体
 */
export function buildSwirlingMistRibbonGeo({
  radius = 1.2,
  heightSpan = 0.7,
  turns = 1.35,
  phase = 0,
  tiltX = 0.22,
  tiltZ = -0.16,
  halfWidth = 0.24,
  segments = 44,
} = {}) {
  const pts = [];
  const steps = 18;
  const euler = new THREE.Euler(tiltX, 0, tiltZ, 'XYZ');
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = phase + t * TAU * turns;
    const r = radius * (0.86 + 0.24 * Math.sin(t * Math.PI));
    const v = new THREE.Vector3(
      Math.cos(a) * r,
      (t - 0.5) * heightSpan + Math.sin(a * 2.0) * heightSpan * 0.16,
      Math.sin(a) * r,
    ).applyEuler(euler);
    pts.push(v);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const frames = curve.computeFrenetFrames(segments, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const hw = halfWidth * Math.sin(clamp(t, 0.02, 0.98) * Math.PI);
    const dir = frames.binormals[i];
    positions.push(
      p.x - dir.x * hw, p.y - dir.y * hw, p.z - dir.z * hw,
      p.x + dir.x * hw, p.y + dir.y * hw, p.z + dir.z * hw,
    );
    uvs.push(0, t, 1, t);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 2;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 创建悬浮灵核柔光辉晕材质（温润半透明金珀核心，无死板实心方块/金属球）
 */
export function createSpiritCoreGlowSprite({ scale = 2.4, tintHex = 0xffe89c, opacity = 0.72 } = {}) {
  const mat = new THREE.SpriteMaterial({
    map: getGoldenMoteTexture(),
    color: tintHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

