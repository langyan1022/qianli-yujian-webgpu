import * as THREE from 'three/webgpu';
import { updateGlobalWind, createWindGustRibbons, getGlobalWindState } from './wind-field.js';
import { createWeatherRainTSLMaterial, createWeatherSplashTSLMaterial } from './tsl/vfx-world-node.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS } from './song-shaders.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export const WEATHER_PRESETS = Object.freeze({
  clear: {
    id: 'clear',
    label: '晴空微风 · 朗日和风',
    scope: 'none',
    globalRain: 0,
    localCellPeak: 0,
    mistFactor: 0,
    windStrength: 0.22,
    fogHex: 0xdcd3b6,
    fogNearScale: 1.0,
    fogFarScale: 1.0,
    sunScale: 1.0,
    hemiScale: 1.0,
    durationRange: [52, 84],
  },
  windy: {
    id: 'windy',
    label: '长风万里 · 晴空劲风',
    scope: 'none',
    globalRain: 0,
    localCellPeak: 0,
    mistFactor: 0.05,
    windStrength: 0.88,
    fogHex: 0xd7d6c0,
    fogNearScale: 0.96,
    fogFarScale: 0.98,
    sunScale: 0.98,
    hemiScale: 1.02,
    durationRange: [44, 72],
  },
  mist: {
    id: 'mist',
    label: '烟岚轻霭',
    scope: 'global',
    globalRain: 0,
    localCellPeak: 0,
    mistFactor: 0.55,
    windStrength: 0.28,
    fogHex: 0xd2dcd4,
    fogNearScale: 0.72,
    fogFarScale: 0.78,
    sunScale: 0.84,
    hemiScale: 1.04,
    durationRange: [40, 68],
  },
  'localized-light': {
    id: 'localized-light',
    label: '局部微雨 · 东边日出西边雨',
    scope: 'localized',
    globalRain: 0,
    localCellPeak: 0.48,
    mistFactor: 0.25,
    windStrength: 0.48,
    fogHex: 0xcbd7d1,
    fogNearScale: 0.88,
    fogFarScale: 0.90,
    sunScale: 0.92,
    hemiScale: 1.02,
    durationRange: [54, 88],
  },
  'localized-heavy': {
    id: 'localized-heavy',
    label: '局部骤雨 · 山雨欲来',
    scope: 'localized',
    globalRain: 0,
    localCellPeak: 0.96,
    mistFactor: 0.42,
    windStrength: 0.86,
    fogHex: 0xbecbce,
    fogNearScale: 0.80,
    fogFarScale: 0.84,
    sunScale: 0.82,
    hemiScale: 0.98,
    durationRange: [48, 78],
  },
  'global-light': {
    id: 'global-light',
    label: '全境细雨 · 烟雨江南',
    scope: 'global',
    globalRain: 0.46,
    localCellPeak: 0.18,
    mistFactor: 0.62,
    windStrength: 0.52,
    fogHex: 0xc2d1cf,
    fogNearScale: 0.62,
    fogFarScale: 0.68,
    sunScale: 0.66,
    hemiScale: 0.96,
    durationRange: [48, 76],
  },
  'global-heavy': {
    id: 'global-heavy',
    label: '全境大雨 · 潇湘滂沱',
    scope: 'global',
    globalRain: 0.98,
    localCellPeak: 0.35,
    mistFactor: 0.88,
    windStrength: 1.0,
    fogHex: 0xaabcc2,
    fogNearScale: 0.44,
    fogFarScale: 0.52,
    sunScale: 0.45,
    hemiScale: 0.88,
    durationRange: [42, 68],
  },
});

export const WEATHER_MODE_ORDER = Object.freeze([
  'clear',
  'windy',
  'mist',
  'localized-light',
  'localized-heavy',
  'global-light',
  'global-heavy',
]);

// 随机权重表：晴朗、长风万里与局部阵雨/烟雨交替出现，兼顾明丽青绿山水与风雨意境
const RANDOM_WEIGHTS = [
  ['clear', 0.24],
  ['windy', 0.16],
  ['localized-light', 0.18],
  ['global-light', 0.14],
  ['localized-heavy', 0.11],
  ['mist', 0.09],
  ['global-heavy', 0.08],
];

function createNimbusCloudTexture() {
  const w = 128, h = 64;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x / (w - 1)) * 2 - 1;
      const v = (y / (h - 1)) * 2 - 1;
      const rSq = u * u * 1.08 + v * v * 1.28;
      const wave = (0.11 * Math.sin(u * 5.1 + v * 2.8) + 0.06 * Math.cos(u * 9.3 - v * 6.1)) * Math.max(0, 1 - rSq);
      const env = clamp(1 - rSq + wave, 0, 1);
      const borderFade = smoothstep(0.0, 0.30, 1.0 - Math.abs(u)) * smoothstep(0.0, 0.30, 1.0 - Math.abs(v));
      const alpha = smoothstep(0.08, 0.72, env) * borderFade;
      const shade = clamp(0.46 + (v + 1) * 0.18 + wave * 0.4, 0.32, 0.86);
      const i = (y * w + x) * 4;
      data[i] = Math.round(shade * 228);
      data[i + 1] = Math.round(shade * 240);
      data[i + 2] = Math.round(shade * 244);
      data[i + 3] = Math.round(alpha * 210);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createSoftRainVeilTexture() {
  const size = 96;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / (size - 1)) * 2 - 1;
      const v = (y / (size - 1)) * 2 - 1;
      const radial = Math.max(0, 1 - (u * u * 1.12 + v * v * 1.12));
      const borderFade = smoothstep(0.0, 0.32, 1.0 - Math.abs(u)) * smoothstep(0.0, 0.32, 1.0 - Math.abs(v));
      const streak = 0.82 + 0.18 * Math.sin(u * 14.0 + v * 2.5);
      const alpha = Math.pow(radial, 2.6) * borderFade * streak;
      const i = (y * size + x) * 4;
      data[i] = 194;
      data[i + 1] = 212;
      data[i + 2] = 216;
      data[i + 3] = Math.round(alpha * 92);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createWeatherSystem({
  scene,
  groundAt,
  rendering = null,
  waterfalls = [],
  onWeatherChange = null,
  initialMode = 'clear',
  seed = 202611,
} = {}) {
  const root = new THREE.Group();
  root.name = 'song-weather-system';
  scene.add(root);

  let rngState = seed >>> 0;
  const nextRand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  // 记录晴日基准雾效与光照参数
  const baseFog = {
    color: scene.fog ? scene.fog.color.clone() : new THREE.Color(0xdcd3b6),
    near: scene.fog ? scene.fog.near : 640,
    far: scene.fog ? scene.fog.far : 5800,
  };
  let baseSunIntensity = rendering?.sun?.intensity ?? 1.52;
  let baseHemiIntensity = null;
  let hemiLight = null;
  const fogSyncedWaters = [];
  scene.traverse(obj => {
    if (obj.isHemisphereLight && !hemiLight) {
      hemiLight = obj;
      baseHemiIntensity = obj.intensity;
    }
    if (obj.isWater && obj.material?.uniforms?.uFogColor) {
      fogSyncedWaters.push(obj.material.uniforms);
    }
  });

  // ==========================================================================
  // 1. 三团漫游全卷的「局部积雨云团与垂天雨幕」（核心江城带、北境山海带、江南水城带）
  // ==========================================================================
  const rainCells = [
    {
      id: 'central-qingxi-cell',
      name: '清溪千峰雨云',
      x: 110,
      z: 620,
      vx: 14.5,
      vz: -5.2,
      radius: 1080,
      minX: -1650,
      maxX: 1950,
      minZ: -580,
      maxZ: 1280,
      group: new THREE.Group(),
    },
    {
      id: 'north-yunshuo-cell',
      name: '云朔沧溟雨云',
      x: -2520,
      z: -1480,
      vx: 18.0,
      vz: 4.0,
      radius: 1220,
      minX: -4800,
      maxX: 600,
      minZ: -2100,
      maxZ: -780,
      group: new THREE.Group(),
    },
    {
      id: 'east-jinxi-cell',
      name: '锦溪烟波雨云',
      x: 4280,
      z: 920,
      vx: -16.0,
      vz: 4.6,
      radius: 1180,
      minX: 2100,
      maxX: 6800,
      minZ: 120,
      maxZ: 1620,
      group: new THREE.Group(),
    },
  ];

  const nimbusTex = createNimbusCloudTexture();
  const nimbusCloudMat = new THREE.SpriteMaterial({
    map: nimbusTex,
    color: 0x566b73,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const rainVeilTex = createSoftRainVeilTexture();
  const rainVeilSprites = [];

  rainCells.forEach((cell, cIdx) => {
    cell.group.name = `local-rain-cell-${cIdx}`;
    cell.group.position.set(cell.x, 0, cell.z);
    // 多层高空水墨积雨乌云团（置于 415m~475m 峰顶之上，四周 alpha 归零，绝不横切山体或产生直线折痕）
    for (let k = 0; k < 7; k++) {
      const sprite = new THREE.Sprite(nimbusCloudMat);
      const a = (k / 7) * TAU + cIdx;
      const dist = (k === 0 ? 0 : 0.22 + (k % 3) * 0.12) * cell.radius;
      sprite.position.set(Math.cos(a) * dist, 415 + (k % 3) * 28, Math.sin(a) * dist);
      sprite.scale.set(cell.radius * (0.72 + (k % 2) * 0.18), 118 + (k % 3) * 22, 1);
      cell.group.add(sprite);
    }
    // 远眺柔化烟雨团雾（纯径向高次衰减 Sprite，彻底废除硬边几何圆筒雨幕墙！）
    for (let v = 0; v < 4; v++) {
      const veilMat = new THREE.SpriteMaterial({
        map: rainVeilTex,
        color: 0xb6c8cb,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const veil = new THREE.Sprite(veilMat);
      const a = (v / 4) * TAU + cIdx * 0.7;
      const dist = v === 0 ? 0 : cell.radius * 0.22;
      veil.position.set(Math.cos(a) * dist, 165 + (v % 2) * 35, Math.sin(a) * dist);
      veil.scale.set(cell.radius * 0.68, 240, 1);
      cell.group.add(veil);
      rainVeilSprites.push({ cell, sprite: veil, mat: veilMat });
    }
    cell.group.visible = false;
    root.add(cell.group);
  });

  // ==========================================================================
  // 2. 近景环绕镜头三维迎风斜雨丝（GPU 顶点循环包裹，零每帧粒子遍历开销！）
  // ==========================================================================
  const RAIN_DROP_COUNT = 3400;
  const rainPositions = new Float32Array(RAIN_DROP_COUNT * 4 * 3);
  const rainCorners = new Float32Array(RAIN_DROP_COUNT * 4 * 2);
  const rainSeeds = new Float32Array(RAIN_DROP_COUNT * 4 * 2); // [threshold, speedScale]
  const rainIndices = [];

  for (let i = 0; i < RAIN_DROP_COUNT; i++) {
    const ox = (nextRand() - 0.5) * 136;
    const oy = (nextRand() - 0.5) * 76;
    const oz = (nextRand() - 0.5) * 136;
    const threshold = nextRand();
    const speedVar = 0.82 + nextRand() * 0.38;
    const base = i * 4;
    const corners = [[-1, 0], [1, 0], [-1, 1], [1, 1]];
    for (let c = 0; c < 4; c++) {
      const v3 = (base + c) * 3;
      const v2 = (base + c) * 2;
      rainPositions[v3] = ox;
      rainPositions[v3 + 1] = oy;
      rainPositions[v3 + 2] = oz;
      rainCorners[v2] = corners[c][0];
      rainCorners[v2 + 1] = corners[c][1];
      rainSeeds[v2] = threshold;
      rainSeeds[v2 + 1] = speedVar;
    }
    rainIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  const rainGeom = new THREE.BufferGeometry();
  rainGeom.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  rainGeom.setAttribute('aCorner', new THREE.BufferAttribute(rainCorners, 2));
  rainGeom.setAttribute('aSeed', new THREE.BufferAttribute(rainSeeds, 2));
  rainGeom.setIndex(rainIndices);

  const focusCenter = new THREE.Vector3();
  const rainWindVec = new THREE.Vector2(3.6, 1.4);

  const rainMat = createWeatherRainTSLMaterial(focusCenter, rainWindVec);
  const rainMesh = new THREE.Mesh(rainGeom, rainMat);
  rainMesh.name = 'weather-rain-streaks';
  rainMesh.frustumCulled = false;
  rainMesh.visible = false;
  rainMesh.renderOrder = 8;
  root.add(rainMesh);

  // 长风丝缕流线（晴空劲风「长风万里」与暴风雨中清晰展现风向风力！）
  const windRibbons = createWindGustRibbons(root);

  // ==========================================================================
  // 3. 水面与青石地面「雨打浮萍同心涟漪水花」（滚动贴合水面/地面高度）
  // ==========================================================================
  const SPLASH_COUNT = 360;
  const splashGeom = new THREE.PlaneGeometry(1, 1);
  splashGeom.rotateX(-Math.PI / 2);
  const splashPhases = new Float32Array(SPLASH_COUNT);
  const splashWaterFlag = new Float32Array(SPLASH_COUNT);
  for (let i = 0; i < SPLASH_COUNT; i++) splashPhases[i] = nextRand();
  const splashPhaseAttr = new THREE.InstancedBufferAttribute(splashPhases, 1);
  const splashWaterAttr = new THREE.InstancedBufferAttribute(splashWaterFlag, 1).setUsage(THREE.DynamicDrawUsage);
  splashGeom.setAttribute('aPhase', splashPhaseAttr);
  splashGeom.setAttribute('aIsWater', splashWaterAttr);

  const splashMat = createWeatherSplashTSLMaterial(splashPhaseAttr, splashWaterAttr);
  const splashMesh = new THREE.InstancedMesh(splashGeom, splashMat, SPLASH_COUNT);
  splashMesh.name = 'weather-rain-splashes';
  splashMesh.frustumCulled = false;
  splashMesh.visible = false;
  splashMesh.renderOrder = 4;
  root.add(splashMesh);

  const splashDummy = new THREE.Object3D();
  let splashCursor = 0;

  // ==========================================================================
  // 4. 天气状态机与平滑插值引擎
  // ==========================================================================
  let currentMode = WEATHER_PRESETS[initialMode] ? initialMode : 'clear';
  let autoCycle = true;
  let stateTimer = 28; // 开局晴好片刻后即可自然迎来第一场烟雨/局部微雨！

  let smoothGlobalRain = WEATHER_PRESETS[currentMode].globalRain;
  let smoothCellPeak = WEATHER_PRESETS[currentMode].localCellPeak;
  let smoothMist = WEATHER_PRESETS[currentMode].mistFactor;
  let smoothWind = WEATHER_PRESETS[currentMode].windStrength;
  const currentFogTint = new THREE.Color(WEATHER_PRESETS[currentMode].fogHex);
  const targetFogTint = new THREE.Color(WEATHER_PRESETS[currentMode].fogHex);
  let lastFocusIntensity = 0;
  let elapsedClock = 0;
  let lightningFlash = 0;

  function pickNextRandomMode() {
    const candidates = RANDOM_WEIGHTS.filter(([id]) => id !== currentMode);
    const total = candidates.reduce((s, [, w]) => s + w, 0);
    let r = nextRand() * total;
    for (const [id, w] of candidates) {
      r -= w;
      if (r <= 0) return id;
    }
    return candidates[0][0];
  }

  function applyModeTarget(mode, { immediate = false } = {}) {
    const preset = WEATHER_PRESETS[mode];
    if (!preset) return false;
    currentMode = mode;
    const [dMin, dMax] = preset.durationRange;
    stateTimer = dMin + nextRand() * (dMax - dMin);
    targetFogTint.setHex(preset.fogHex);
    if (immediate) {
      smoothGlobalRain = preset.globalRain;
      smoothCellPeak = preset.localCellPeak;
      smoothMist = preset.mistFactor;
      smoothWind = preset.windStrength;
      currentFogTint.copy(targetFogTint);
      updateGlobalWind(0, { targetStrength: smoothWind, rainIntensity: Math.max(smoothGlobalRain, smoothCellPeak * 0.4), immediate: true });
    }
    onWeatherChange?.(getState());
    return true;
  }

  function getRainIntensityAt(wx, wz) {
    let localMax = 0;
    if (smoothCellPeak > 0.005) {
      for (const cell of rainCells) {
        const d = Math.hypot(wx - cell.x, wz - cell.z);
        if (d < cell.radius * 1.15) {
          const w = 1 - smoothstep(cell.radius * 0.38, cell.radius * 1.05, d);
          if (w > localMax) localMax = w;
        }
      }
    }
    return clamp(Math.max(smoothGlobalRain, localMax * smoothCellPeak), 0, 1);
  }

  function setWeather(mode, options = {}) {
    if (mode === 'auto') {
      autoCycle = true;
      return getState();
    }
    if (options.lockAuto !== undefined) autoCycle = !options.lockAuto;
    applyModeTarget(mode, options);
    return getState();
  }

  function cycleWeather() {
    const idx = WEATHER_MODE_ORDER.indexOf(currentMode);
    const next = WEATHER_MODE_ORDER[(idx + 1) % WEATHER_MODE_ORDER.length];
    autoCycle = true;
    applyModeTarget(next, { immediate: false });
    return getState();
  }

  function refreshSplashBatch(centerX, centerZ, count = 28) {
    if (typeof groundAt !== 'function') return;
    const attr = splashGeom.attributes.aIsWater;
    for (let k = 0; k < count; k++) {
      const slot = splashCursor;
      splashCursor = (splashCursor + 1) % SPLASH_COUNT;
      const ang = nextRand() * TAU;
      const rad = Math.sqrt(nextRand()) * 54;
      const sx = centerX + Math.cos(ang) * rad;
      const sz = centerZ + Math.sin(ang) * rad;
      const gy = groundAt(sx, sz);
      const isWater = gy < 0.04 || Boolean(groundAt.isInPaddy?.(sx, sz, 0));
      attr.setX(slot, isWater ? 1 : 0);
      splashDummy.position.set(sx, isWater ? Math.max(0.035, gy + 0.025) : gy + 0.035, sz);
      splashDummy.updateMatrix();
      splashMesh.setMatrixAt(slot, splashDummy.matrix);
    }
    attr.needsUpdate = true;
    splashMesh.instanceMatrix.needsUpdate = true;
  }

  function getState() {
    const preset = WEATHER_PRESETS[currentMode];
    const inLocalRain = preset.scope === 'localized' && lastFocusIntensity > 0.08;
    const wind = getGlobalWindState();
    const baseShort = preset.scope === 'localized'
      ? (inLocalRain ? `${preset.label.split(' · ')[0]}（雨中）` : `${preset.label.split(' · ')[0]}（远眺）`)
      : preset.label.split(' · ')[0];
    return {
      mode: currentMode,
      label: `${preset.label}（${wind.beaufortLabel}）`,
      shortLabel: `${baseShort} · ${wind.beaufort}级风`,
      scope: preset.scope,
      globalIntensity: Number(smoothGlobalRain.toFixed(3)),
      intensityAtFocus: Number(lastFocusIntensity.toFixed(3)),
      windStrength: Number(wind.strength.toFixed(3)),
      windDir: [Number(wind.dirX.toFixed(3)), Number(wind.dirZ.toFixed(3))],
      beaufort: wind.beaufort,
      beaufortLabel: wind.beaufortLabel,
      inRain: lastFocusIntensity > 0.06,
      autoCycle,
      timeRemaining: Math.round(stateTimer),
      cells: rainCells.map(c => ({ id: c.id, name: c.name, x: Math.round(c.x), z: Math.round(c.z), radius: c.radius })),
    };
  }

  // 初始化水花矩阵
  refreshSplashBatch(-250, 200, SPLASH_COUNT);

  function update(dt, focusPosition = [0, 20, 0], { photoMode = false } = {}) {
    const step = Math.max(0, Math.min(dt, 0.1));
    elapsedClock += step;

    if (autoCycle && step > 0) {
      stateTimer -= step;
      if (stateTimer <= 0) {
        applyModeTarget(pickNextRandomMode());
      }
    }

    // 漫游更新三处局部积雨云团位置（往返巡游各自山川水域走廊）
    for (const cell of rainCells) {
      cell.x += cell.vx * step;
      cell.z += cell.vz * step;
      if (cell.x < cell.minX || cell.x > cell.maxX) cell.vx *= -1;
      if (cell.z < cell.minZ || cell.z > cell.maxZ) cell.vz *= -1;
      cell.x = clamp(cell.x, cell.minX, cell.maxX);
      cell.z = clamp(cell.z, cell.minZ, cell.maxZ);
      cell.group.position.set(cell.x, 0, cell.z);
      cell.group.visible = smoothCellPeak > 0.02;
    }

    const preset = WEATHER_PRESETS[currentMode];
    const blend = 1 - Math.exp(-step * 0.42);
    smoothGlobalRain = THREE.MathUtils.lerp(smoothGlobalRain, preset.globalRain, blend);
    smoothCellPeak = THREE.MathUtils.lerp(smoothCellPeak, preset.localCellPeak, blend);
    smoothMist = THREE.MathUtils.lerp(smoothMist, preset.mistFactor, blend);
    smoothWind = THREE.MathUtils.lerp(smoothWind, preset.windStrength, blend);
    currentFogTint.lerp(targetFogTint, blend);

    const fx = Array.isArray(focusPosition) ? focusPosition[0] : (focusPosition?.x ?? 0);
    const fy = Array.isArray(focusPosition) ? focusPosition[1] : (focusPosition?.y ?? 20);
    const fz = Array.isArray(focusPosition) ? focusPosition[2] : (focusPosition?.z ?? 0);
    focusCenter.set(fx, fy, fz);

    lastFocusIntensity = getRainIntensityAt(fx, fz);

    // 驱动全局物理风场（植物、帆船、宝船、大江波浪、旌旗、云层同步响应风向与风速！）
    const wind = updateGlobalWind(step, {
      targetStrength: smoothWind + (lastFocusIntensity > 0.6 ? 0.14 : 0),
      rainIntensity: lastFocusIntensity,
    });
    windRibbons.update(elapsedClock, focusCenter);

    // 局部积雨云与远眺柔化烟雨团雾强度（近距离或高空俯瞰时平滑隐去，绝无直线半透明隔层）
    nimbusCloudMat.opacity = clamp(smoothCellPeak * 0.50, 0, 0.52);
    const altFade = 1.0 - smoothstep(135, 260, fy);
    for (const item of rainVeilSprites) {
      const d = Math.hypot(fx - item.cell.x, fz - item.cell.z);
      const distMask = smoothstep(560, 1180, d) * (1.0 - smoothstep(4200, 6600, d));
      item.mat.opacity = clamp(smoothCellPeak * distMask * altFade * 0.34, 0, 0.32);
    }

    // 环绕镜头三维斜雨丝与水花涟漪（雨丝倾角严格与风向/风速一致！）
    const showRain = lastFocusIntensity > 0.015;
    rainMesh.visible = showRain;
    splashMesh.visible = showRain && fy < 95;
    if (showRain) {
      const rainSpeed = 2.4 + wind.strength * 10.5;
      rainWindVec.set(wind.dirX * rainSpeed, wind.dirZ * rainSpeed);
      rainMat.uniforms.uTime.value = elapsedClock;
      rainMat.uniforms.uIntensity.value = lastFocusIntensity;
      splashMat.uniforms.uTime.value = elapsedClock;
      splashMat.uniforms.uIntensity.value = lastFocusIntensity;
      if (step > 0) refreshSplashBatch(fx, fz, 26);
    }

    // 暴雨偶发柔和远天云间电光微闪
    if (lastFocusIntensity > 0.82 && step > 0 && nextRand() < step * 0.09) {
      lightningFlash = 0.36;
    }
    lightningFlash = Math.max(0, lightningFlash - step * 2.4);

    // 瀑布雨季丰水联动
    for (const wf of waterfalls) {
      if (wf?.material?.uniforms?.uRainBoost) {
        wf.material.uniforms.uRainBoost.value = Math.max(smoothGlobalRain, smoothCellPeak * 0.5);
      }
    }

    // 大气雾效与天光柔和耦合（拍照滤镜开启时不抢占滤镜设置，夜间按当前雾色亮度自适应烟雨暗度）
    if (!photoMode && scene.fog) {
      const localAtmosphereWeight = clamp(Math.max(smoothMist * 0.7, lastFocusIntensity * 0.92), 0, 1);
      const baseLuma = baseFog.color.r * 0.299 + baseFog.color.g * 0.587 + baseFog.color.b * 0.114;
      const lumaScale = clamp(baseLuma / 0.78, 0.12, 1.0);
      scene.fog.color.setRGB(
        THREE.MathUtils.lerp(baseFog.color.r, currentFogTint.r * lumaScale, clamp(localAtmosphereWeight + smoothMist * 0.35, 0, 1)),
        THREE.MathUtils.lerp(baseFog.color.g, currentFogTint.g * lumaScale, clamp(localAtmosphereWeight + smoothMist * 0.35, 0, 1)),
        THREE.MathUtils.lerp(baseFog.color.b, currentFogTint.b * lumaScale, clamp(localAtmosphereWeight + smoothMist * 0.35, 0, 1)),
      );
      if (lightningFlash > 0.01) {
        scene.fog.color.offsetHSL(0, 0, lightningFlash * 0.18);
      }
      const nearMul = THREE.MathUtils.lerp(1.0, preset.fogNearScale, localAtmosphereWeight);
      const farMul = THREE.MathUtils.lerp(1.0, preset.fogFarScale, Math.max(localAtmosphereWeight, smoothMist * 0.5));
      scene.fog.near = baseFog.near * nearMul;
      scene.fog.far = baseFog.far * farMul;
      SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogColor.value.copy(scene.fog.color);
      SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogNear.value = scene.fog.near;
      SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogFar.value = scene.fog.far;
      for (let i = 0; i < fogSyncedWaters.length; i++) {
        const wu = fogSyncedWaters[i];
        wu.uFogColor.value.copy(scene.fog.color);
        wu.uFogNear.value = scene.fog.near;
        wu.uFogFar.value = scene.fog.far;
      }
    }
    if (rendering?.sun) {
      const sunMul = THREE.MathUtils.lerp(1.0, preset.sunScale, clamp(lastFocusIntensity * 0.85 + smoothMist * 0.35, 0, 1));
      rendering.sun.intensity = baseSunIntensity * sunMul + lightningFlash * 0.9;
    }
    if (hemiLight && baseHemiIntensity !== null) {
      const hemiMul = THREE.MathUtils.lerp(1.0, preset.hemiScale, clamp(lastFocusIntensity * 0.75 + smoothMist * 0.3, 0, 1));
      hemiLight.intensity = baseHemiIntensity * hemiMul + lightningFlash * 0.35;
    }
  }

  return {
    root,
    rainMesh,
    splashMesh,
    rainCells,
    getState,
    setWeather,
    cycleWeather,
    getRainIntensityAt,
    syncBaseFog() {
      if (scene.fog) {
        baseFog.color.copy(scene.fog.color);
        baseFog.near = scene.fog.near;
        baseFog.far = scene.fog.far;
      }
      if (rendering?.sun) baseSunIntensity = rendering.sun.intensity;
      if (hemiLight) baseHemiIntensity = hemiLight.intensity;
    },
    update,
  };
}

