import * as THREE from 'three/webgpu';
import { getGlobalWindState } from './wind-field.js';
import { getWaveSlopeTexture } from './river.js';
import { createBianliangWaterTSLMaterial } from './tsl/water-node.js';
import { createBianliangSkyDome } from './tsl/sky-node.js';
export { createImperialLotusDrifts } from './bianliang/lotus-water.js';

// ============================================================================
// 京都汴梁 3A 写实视觉强化套件：
// 1. 瑞利散射物理感天空穹顶 + 日月辉光 + 星空 + 42 朵宋画水墨流云
// 2. 动态 GLSL 菲涅尔河水着色器（多频波纹漂移、天光反射、波光粼粼高光、水岸深浅渐变）
// 3. 高精程序化微纹理地形/青石御街贴图 + 丝绸布纹法线微凹凸
// 4. 镂空透光叶簇（Alpha-Cutout）写实垂柳、古槐苍松与千年银杏树建模（彻底告别圆球/圆锥树！）
// 5. 莲荷双御沟、龙德瑶池、金明池与琼林苑 900+ 翠绿荷叶与粉白盛绽荷花群落！
// ============================================================================

function makeSeamlessNoiseTexture(size, fillPixel) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      fillPixel(x, y, size, data, idx);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const hash2 = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

// 平滑无缝周期值噪声，用于地形草土、青石板与丝绸微纹理
function tileableNoise(u, v, period) {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % period) + period) % period;
  const x1 = (x0 + 1) % period;
  const y0 = ((iy % period) + period) % period;
  const y1 = (y0 + 1) % period;
  const a = hash2(x0, y0);
  const b = hash2(x1, y0);
  const c = hash2(x0, y1);
  const d = hash2(x1, y1);
  return (a + (b - a) * sx) + ((c - a) + (a - b - c + d) * sx) * sy;
}

function tileableFbm(u, v, basePeriod = 8) {
  return (
    0.50 * tileableNoise(u, v, basePeriod)
    + 0.30 * tileableNoise(u, v, basePeriod * 2)
    + 0.14 * tileableNoise(u, v, basePeriod * 4)
    + 0.06 * tileableNoise(u, v, basePeriod * 8)
  );
}

// ---------------------------------------------------------------------------
// 1. 地形微纹理（草丛/泥土/山岩肌理）、御街青石砖缝贴图与人物丝绸布纹贴图
// ---------------------------------------------------------------------------
let cachedTerrainTextures = null;

export function getRealisticSurfaceTextures() {
  if (cachedTerrainTextures) return cachedTerrainTextures;


  // (c) 宋代绸缎/麻布织纹微凹凸贴图（赋予人物衣袍真实织物光影质感）
  const silkBump = makeSeamlessNoiseTexture(128, (x, y, sz, data, idx) => {
    const weave = 0.5 + 0.22 * Math.sin(x * 1.57) * Math.cos(y * 1.57) + 0.18 * (tileableNoise(x / sz, y / sz, 16) - 0.5);
    const b = Math.min(255, Math.max(0, Math.round(weave * 255)));
    data[idx] = b; data[idx + 1] = b; data[idx + 2] = b; data[idx + 3] = 255;
  });
  silkBump.repeat.set(6, 6);

  cachedTerrainTextures = { silkBump };
  return cachedTerrainTextures;
}

// ---------------------------------------------------------------------------
// 2. 原生 WebGPU + TSL 写实河水着色器（2D-FFT 涟漪 + 实时镜面倒影 + 菲涅尔波光！）
// ---------------------------------------------------------------------------
export function createRealisticSongWaterMaterial({
  polygonOffset = true,
  usePlanarReflection = false,
  reflectionScale = 0.45,
  canal = false,
} = {}) {
  return createBianliangWaterTSLMaterial({
    polygonOffset,
    usePlanarReflection,
    reflectionScale,
    canal,
    waveTexture: getWaveSlopeTexture(256, 11),
  });
}

// ---------------------------------------------------------------------------
// 3. 大气物理感天空穹顶（晨曦/晴翠/正阳/落霞/繁星夜市月华）+ 42 朵宋画水墨流云
// ---------------------------------------------------------------------------
function makeSoftCloudTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * 2 - 1;
      const v = (y / size) * 2 - 1;
      const r = Math.hypot(u * 0.85, v * 1.28);
      const n = tileableFbm(x / size, y / size, 4);
      const density = Math.max(0, 1.0 - r * 1.08 + (n - 0.5) * 0.52);
      const alpha = Math.pow(Math.min(1, density), 1.65);
      const shade = 236 + Math.round(n * 19);
      const idx = (y * size + x) * 4;
      data[idx] = shade;
      data[idx + 1] = shade;
      data[idx + 2] = Math.min(255, shade + 4);
      data[idx + 3] = Math.round(alpha * 220);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createBianliangSkySystem(scene) {
  const { mesh: skyDome, material: skyMat, uniforms: skyUniforms } = createBianliangSkyDome({ radius: 420 });
  scene.add(skyDome);

  // 42 朵宋画水墨流云（高空缓慢漂移，随落霞/夜市自动变色）
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'bianliang-drifting-clouds';
  scene.add(cloudGroup);

  const cloudTex = makeSoftCloudTexture();
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex,
    color: 0xfbf8f2,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

  const clouds = [];
  let s = 88421;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const cloudPlaneGeo = new THREE.PlaneGeometry(1, 1);
  cloudPlaneGeo.rotateX(Math.PI * 0.5);

  // All wisps share a tint and an opacity, so their over operation
  // commutes. One instance stream retains all 42 drift rates and shapes.
  const layer = new THREE.InstancedMesh(cloudPlaneGeo, cloudMat, 42);
  layer.frustumCulled = false;
  layer.renderOrder = -12;
  layer.name = 'capital-sky-wisps';
  layer.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cloudMat.forceSinglePass = true;
  cloudGroup.add(layer);
  const m = new THREE.Object3D();
  for (let i = 0; i < layer.count; i++) {
    const x = (rand() - 0.5) * 4600;
    const z = (rand() - 0.5) * 4600;
    const y = 390 + rand() * 240;
    const w = 240 + rand() * 380;
    const d = 110 + rand() * 170;
    m.position.set(x, y, z);
    m.scale.set(w, 1, d);
    m.rotation.y = rand() * Math.PI;
    m.updateMatrix();
    layer.setMatrixAt(i,m.matrix);
    clouds.push({ x, z, speed: 3.5 + rand() * 4.5 });
  }

  return {
    dome: skyDome,
    material: skyMat,
    cloudGroup,
    applyPreset({ skyTop, skyHorizon, sunColor, sunPos, night, cloudTint, cloudOpacity, moonAngle = Math.PI }) {
      skyUniforms.uTopColor.value.setHex(skyTop);
      skyUniforms.uHorizonColor.value.setHex(skyHorizon);
      skyUniforms.uGroundColor.value.setHex(skyHorizon).multiplyScalar(0.75);
      skyUniforms.uSunColor.value.setHex(sunColor);
      skyUniforms.uSunDir.value.set(...sunPos).normalize();
      skyUniforms.uNightFactor.value = night;
      skyUniforms.uMoon.value.set(Math.sin(moonAngle),-Math.cos(moonAngle));
      cloudMat.color.setHex(cloudTint ?? 0xfbf8f2);
      cloudMat.opacity = cloudOpacity ?? 0.50;
    },
    update(dt, time, camPos) {
      skyUniforms.uTime.value = time;
      if (camPos) skyDome.position.set(camPos.x, Math.min(camPos.y * 0.5, 420), camPos.z);
      const wind = getGlobalWindState();
      const windMul = 0.55 + wind.strength * 3.8;
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.x += c.speed * windMul * wind.dirX * dt;
        c.z += c.speed * windMul * wind.dirZ * dt;
        if (c.x > 2500) c.x = -2500;
        if (c.x < -2500) c.x = 2500;
        if (c.z > 2500) c.z = -2500;
        if (c.z < -2500) c.z = 2500;
        layer.instanceMatrix.array[i*16+12] = c.x;
        layer.instanceMatrix.array[i*16+14] = c.z;
      }
      layer.instanceMatrix.needsUpdate = true;
    },
  };
}
