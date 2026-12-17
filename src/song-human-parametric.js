import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  Fn,
  float,
  vec3,
  uv,
  positionLocal,
  positionWorld,
  normalView,
  positionViewDirection,
  diffuseColor,
  sin,
  cos,
  dot,
  pow,
  clamp as tslClamp,
  smoothstep as tslSmoothstep,
} from 'three/tsl';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
import { courtRobes } from './song-court-colours.js';
import { GLOBAL_WIND_UNIFORMS } from './wind-field.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const IS_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined';

// ============================================================================
// 北宋全角色「参数化 3A 写实人体与服饰建模系统」 (Parametric Song Dynasty Human System)
// ----------------------------------------------------------------------------
// 通过统一参数驱动任意人物：
//   - height      : 真实身高 (1.15m 孩童 ~ 1.92m 魁梧禁军，自动换算骨架比例)
//   - build       : 体型 ('slender' | 'average' | 'athletic' | 'broad' 或自定义比例)
//   - gender      : 性别 ('male' | 'female')
//   - age         : 年龄 ('youth' | 'adult' | 'elder')
//   - face        : 骨相与五官参数 (jawWidth / cheekFullness / faceLength / noseBridge / chinTaper / skinTone / preset / beard)
//   - outfit      : 角色服饰/甲胄/冠帽/佩饰/器械 (山文铁甲禁军、鎏金凤翅御林、公服官员、儒士道长、禅僧佳人、市井行旅)
// 彻底告别低模几何「纸扎人」，同时全部共享 PBR 纹理与几何缓存，保持 WebGPU 高帧率！
// ============================================================================

const SONG_ROBE_PALETTE = [0x4c6e69, 0x6e806d, 0x897859, 0x455f6b, 0x8e866d, 0x5c6f58, 0x6a6455];
const SONG_WOMAN_PALETTE = [0xb26d62, 0x5e8b82, 0xc29e6c, 0x7b8d6b, 0x9c6e82, 0x668496];
const SONG_YOUTH_PALETTE = [0x58857d, 0xb57b5b, 0x678566, 0x4d6f82, 0xab925e];
const SONG_TAOIST_PALETTE = [0x395160, 0x4b636b, 0x2f4554, 0x536669];
const SONG_MONK_PALETTE = [0xb67f34, 0x9e6c2d, 0x726d61, 0xa87638];

function seededHash(seed, salt = 0) {
  const x = Math.sin(seed * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// ============================================================================
// 1. 共享 PBR 材质与程序化高清纹理库（全局单例缓存，零重复显存与 Draw Call 膨胀）
// ============================================================================
let sharedMaterials = null;
let sharedFaceAtlasTexture = null;
let sharedFaceAtlasMaterial = null;
const headGeoCache = new Map();

const ATLAS_GRID = 4; // 4×4 统一人物 PBR 图集（10 张 3A 国风人脸 + 丝绸绫罗 + 山文铁甲 + 鎏金青铜 + 黑漆熟革 = 唯一共享材质！）
const TILE_SILK = 12;
const TILE_ARMOR = 13;
const TILE_METAL = 14;
const TILE_LEATHER = 15;

function createUnifiedHumanMasterAtlas() {
  // 4×4 统一人物 PBR 超级图集（Albedo + Bump + Roughness + Metalness）
  // 浏览器 512×512（仅用于 Blender 精雕人物加载前的瞬时兜底，立省 ~80 MB GPU 显存与 2s 启动像素绘制时间！），Node 测试 64×64 秒建！
  // 每个静态人物仍仅需 1 个合并 Mesh + 1 个共享 PBR 材质，Draw Call 零膨胀！
  const tile = IS_BROWSER ? 128 : 16;
  const w = tile * ATLAS_GRID;
  const h = tile * ATLAS_GRID;
  const col = new Uint8Array(w * h * 4);
  const bmp = new Uint8Array(w * h * 4);
  const rgh = new Uint8Array(w * h * 4);
  const mtl = new Uint8Array(w * h * 4);

  const put = (px, py, r, g, b, bVal, roughVal, metalVal) => {
    const idx = (py * w + px) * 4;
    col[idx] = clamp(Math.round(r), 0, 255);
    col[idx + 1] = clamp(Math.round(g), 0, 255);
    col[idx + 2] = clamp(Math.round(b), 0, 255);
    col[idx + 3] = 255;
    bmp[idx] = bmp[idx + 1] = bmp[idx + 2] = clamp(Math.round(bVal), 0, 255);
    bmp[idx + 3] = 255;
    rgh[idx] = rgh[idx + 1] = rgh[idx + 2] = clamp(Math.round(roughVal * 255), 0, 255);
    rgh[idx + 3] = 255;
    mtl[idx] = mtl[idx + 1] = mtl[idx + 2] = clamp(Math.round(metalVal * 255), 0, 255);
    mtl[idx + 3] = 255;
  };

  // 1) 格子 0..9：绘制全部 10 种 512px 3A 写实国风中华面庞（同步写入 Albedo + 面部肌理 Bump + 眼眸水润/唇彩/肌肤分区 Roughness！）
  for (let i = 0; i < FACE_PRESET_KEYS.length; i++) {
    const tc = i % ATLAS_GRID;
    const tr = Math.floor(i / ATLAS_GRID);
    const x0 = tc * tile;
    const y0 = tr * tile;
    paintFaceTileIntoAtlas(col, bmp, rgh, mtl, w, x0, y0, tile, tile, FACE_PRESETS[FACE_PRESET_KEYS[i]], i);
  }

  // 2) 格子 12..15（第 4 行）：丝绸绫罗 / 山文铁甲 / 抛光鎏金 / 黑漆熟革
  const cellX = Math.max(2, tile / 16);
  const cellY = Math.max(2, tile / 18);
  const row3Y = 3 * tile;
  for (let y = 0; y < tile; y++) {
    const v = (y / tile) * TAU;
    const row = Math.floor(y / cellY);
    const fy = (y % cellY) / cellY;
    for (let x = 0; x < tile; x++) {
      const u = (x / tile) * TAU;

      // 格子 12 (col=0, row=3): 宋制暗纹真丝绫罗
      const twill = Math.sin((x + y) * 1.45) * 0.55 + Math.sin(x * 2.1) * 0.25 + Math.cos(y * 2.1) * 0.20;
      const cloudA = Math.sin(u * 4 + Math.sin(v * 3) * 1.45) * Math.cos(v * 4 - Math.cos(u * 3) * 1.35);
      const cloudB = Math.cos(u * 8 - Math.sin(v * 6) * 0.8) * Math.sin(v * 8 + Math.cos(u * 6) * 0.8);
      const damask = THREE.MathUtils.smoothstep(cloudA * 0.72 + cloudB * 0.28, 0.16, 0.78);
      const sLum = clamp(238 + twill * 5 + damask * 13, 210, 255);
      put(x, row3Y + y, sLum, sLum, Math.max(206, sLum - 2), 128 + twill * 24 + damask * 68, 0.76 - damask * 0.08, 0.03);

      // 格子 13 (col=1, row=3): 北宋禁军「山文甲」交错铁札甲
      const shiftX = (row & 1) ? cellX * 0.5 : 0;
      const sx = (x + shiftX) % tile;
      const fx = (sx % cellX) / cellX;
      const archDist = Math.abs(fx - 0.5) * 2.0;
      const overlapEdge = fy < 0.16 ? (1.0 - fy / 0.16) : 0.0;
      const sideSeam = archDist > 0.84 ? (archDist - 0.84) / 0.16 : 0.0;
      const vGroove = Math.exp(-Math.pow((Math.abs(fx - 0.5) - fy * 0.36) / 0.075, 2)) * (fy > 0.25 ? 0.55 : 0.0);
      const dome = Math.max(0, 1.0 - archDist * archDist * 0.65) * (0.65 + 0.35 * Math.sin(fy * Math.PI));
      const rivet = Math.exp(-Math.pow((fx - 0.5) / 0.09, 2) - Math.pow((fy - 0.32) / 0.10, 2));
      const grain = (seededHash(x * 1.3 + row * 7, y * 1.7) - 0.5) * 10;
      const shade = clamp(0.46 + dome * 0.42 - overlapEdge * 0.34 - sideSeam * 0.26 - vGroove * 0.16, 0.12, 1.0);
      let ar = shade * 112 + rivet * 84 + grain;
      let ag = shade * 120 + rivet * 66 + grain;
      let ab = shade * 134 + rivet * 28 + grain;
      const isCord = (row % 3 === 0) && fy > 0.44 && fy < 0.54;
      if (isCord) {
        ar = THREE.MathUtils.lerp(ar, 96, 0.55);
        ag = THREE.MathUtils.lerp(ag, 34, 0.55);
        ab = THREE.MathUtils.lerp(ab, 28, 0.55);
      }
      const aBmp = 92 + dome * 135 - overlapEdge * 78 - sideSeam * 62 - vGroove * 42 + rivet * 48;
      put(tile + x, row3Y + y, ar, ag, ab, aBmp, isCord ? 0.72 : (0.34 + overlapEdge * 0.22), isCord ? 0.10 : 0.66);

      // 格子 14 (col=2, row=3): 抛光拉丝鎏金青铜 / 精钢枪尖
      const brush = Math.sin(x * 0.65 + Math.sin(y * 0.08) * 2.0) * 6 + (seededHash(x * 3, y * 5) - 0.5) * 6;
      const mVal = clamp(242 + brush, 220, 255);
      put(tile * 2 + x, row3Y + y, mVal, mVal, mVal, 140 + brush * 2.2, 0.26, 0.82);

      // 格子 15 (col=3, row=3): 黑漆熟革细荔枝纹
      const peb = Math.sin(x * 0.9) * Math.cos(y * 0.9) * 8 + (seededHash(x * 5, y * 7) - 0.5) * 10;
      put(tile * 3 + x, row3Y + y, 228 + peb, 224 + peb, 220 + peb, 128 + peb * 3.0, 0.48, 0.08);
    }
  }

  // 3) 从高精高度图 bmp 通过瓦片内 Sobel 算子烘焙真切线空间 RGB 法线贴图（normalMap）
  //    五官眼睑褶皱、鼻翼人中、宋制云锦织纹与山文甲片倒角全部获得真正方向性法线微立体光影，彻底消除平滑木偶塑料感！
  const nrm = new Uint8Array(w * h * 4);
  for (let tr = 0; tr < ATLAS_GRID; tr++) {
    const y0 = tr * tile;
    const y1 = y0 + tile - 1;
    for (let tc = 0; tc < ATLAS_GRID; tc++) {
      const x0 = tc * tile;
      const x1 = x0 + tile - 1;
      const isFaceTile = tr < 3;
      const strength = isFaceTile ? 1.02 : (tc === 1 ? 2.65 : 1.15);
      const sampleH = (sx, sy) => bmp[(clamp(sy, y0, y1) * w + clamp(sx, x0, x1)) * 4] / 255;
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const tl = sampleH(px - 1, py - 1);
          const tm = sampleH(px, py - 1);
          const trH = sampleH(px + 1, py - 1);
          const ml = sampleH(px - 1, py);
          const mr = sampleH(px + 1, py);
          const bl = sampleH(px - 1, py + 1);
          const bm = sampleH(px, py + 1);
          const br = sampleH(px + 1, py + 1);
          const dX = (trH + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
          const dY = (bl + 2 * bm + br - (tl + 2 * tm + trH)) * strength;
          const invLen = 1 / Math.hypot(-dX, -dY, 1.0);
          const idx = (py * w + px) * 4;
          nrm[idx] = clamp(Math.round(((-dX * invLen) * 0.5 + 0.5) * 255), 0, 255);
          nrm[idx + 1] = clamp(Math.round(((-dY * invLen) * 0.5 + 0.5) * 255), 0, 255);
          nrm[idx + 2] = clamp(Math.round(((1.0 * invLen) * 0.5 + 0.5) * 255), 0, 255);
          nrm[idx + 3] = 255;
        }
      }
    }
  }

  const mkTex = (data, srgb) => {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return {
    map: mkTex(col, true),
    bump: mkTex(bmp, false),
    normalMap: mkTex(nrm, false),
    roughnessMap: mkTex(rgh, false),
    metalnessMap: mkTex(mtl, false),
  };
}

function remapMasterTileUVs(parts, tileIndex) {
  if (!parts || parts.length === 0) return [];
  const tc = tileIndex % ATLAS_GRID;
  const tr = Math.floor(tileIndex / ATLAS_GRID);
  const inv = 1 / ATLAS_GRID;
  const pad = 0.025;
  const u0 = (tc + pad) * inv;
  const v0 = (tr + pad) * inv;
  const span = (1 - pad * 2) * inv;
  for (let p = 0; p < parts.length; p++) {
    const g = parts[p];
    const uv = g?.attributes?.uv;
    if (!uv) continue;
    for (let i = 0; i < uv.count; i++) {
      const fu = ((uv.getX(i) % 1) + 1) % 1;
      const fv = ((uv.getY(i) % 1) + 1) % 1;
      uv.setXY(i, u0 + fu * span, v0 + fv * span);
    }
    uv.needsUpdate = true;
  }
  return parts;
}

export function getSongHumanPBRMaterials() {
  if (sharedMaterials) return sharedMaterials;
  const pbr = createUnifiedHumanMasterAtlas();
  // ★ 原生 WebGPU TSL 3A 次时代宋风人物主材质（单材质零膨胀，同时赋予活人肌肤次表面散射暖晕、真丝锦缎微光泽边缘高光、
  //    真实切线空间法线贴图，以及零 CPU 开销的 GPU 呼吸/微转头/衣袂微风律动，彻底告别木偶僵硬感！）
  const master = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: pbr.map,
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(0.58, 0.58),
    roughness: 1.0,
    roughnessMap: pbr.roughnessMap,
    metalness: 1.0,
    metalnessMap: pbr.metalnessMap,
    side: THREE.DoubleSide,
  });

  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;

  // 1) 肌肤次表面暖红散射（SSS wrap + 轮廓透红）& 宋锦真丝绒面微光泽（Sheen Fresnel）
  master.emissiveNode = Fn(() => {
    const vUv = uv();
    const isSkin = float(1.0).sub(tslSmoothstep(0.73, 0.76, vUv.y));
    const isSilk = tslSmoothstep(0.74, 0.77, vUv.y).mul(float(1.0).sub(tslSmoothstep(0.24, 0.27, vUv.x)));
    const NdotV = tslClamp(dot(normalView, positionViewDirection), 0.0, 1.0);
    const fresnel = pow(float(1.0).sub(NdotV), 2.35);

    // 活人肌肤血色次表面散射（面颊、耳廓、鼻尖与下颌背光边缘散发自然暖红血气，彻底根除冷灰木偶蜡像感！）
    const skinSSS = vec3(0.22, 0.072, 0.044).mul(float(0.11).add(fresnel.mul(0.46))).mul(isSkin);
    // 宋式绫罗绸缎丝光边缘微亮（柔和绒丝光泽，凸显织物垂坠立体感！）
    const silkSheen = diffuseColor.rgb.mul(vec3(0.26, 0.24, 0.21)).mul(pow(float(1.0).sub(NdotV), 2.8)).mul(isSilk);
    return skinSSS.add(silkSheen);
  })();

  // 2) GPU 零开销活体微动（自然胸腹呼吸起伏 + 头部轻微顾盼 + 衣袂飘带随风轻拂，按世界坐标自动错相！）
  master.positionNode = Fn(() => {
    const vUv = uv();
    const isHead = float(1.0).sub(tslSmoothstep(0.73, 0.76, vUv.y));
    const isSilk = tslSmoothstep(0.74, 0.77, vUv.y).mul(float(1.0).sub(tslSmoothstep(0.24, 0.27, vUv.x)));
    const phase = positionWorld.x.mul(0.83).add(positionWorld.z.mul(0.67));
    const breath = sin(uWindTime.mul(1.55).add(phase));
    const glance = sin(uWindTime.mul(0.58).add(phase.mul(1.7)));
    const breeze = sin(uWindTime.mul(2.15).add(positionWorld.y.mul(4.0)).add(phase));
    const windAmt = float(0.0035).add(tslClamp(uWindStrength, 0.0, 1.2).mul(0.011));

    const dx = glance.mul(0.0055).mul(isHead).add(breeze.mul(windAmt).mul(isSilk));
    const dy = breath.mul(0.0042).mul(isHead.add(isSilk.mul(0.45)));
    const dz = cos(uWindTime.mul(0.52).add(phase.mul(1.3))).mul(0.0038).mul(isHead)
      .add(cos(uWindTime.mul(1.85).add(positionWorld.y.mul(3.4)).add(phase)).mul(windAmt.mul(0.75)).mul(isSilk));
    return positionLocal.add(vec3(dx, dy, dz));
  })();

  sharedMaterials = {
    master,
    garment: master,
    cloth: master,
    armor: master,
    metal: master,
    face: master,
  };
  return sharedMaterials;
}

// ============================================================================
// 2. 参数化 3A 写实国风中华面庞纹理生成器（10 大 512px 精绘国风面相 + 同步 PBR 微凹凸与水润眼眸粗糙度图！）
//    统一对齐 3D 头雕坐标常量（FACE_UV_SPAN_X / FACE_UV_Y0 / FACE_UV_SPAN_Y），实现亚毫米级五官贴合！
// ============================================================================
const FACE_UV_SPAN_X = 0.168;
const FACE_UV_Y0 = 0.024;
const FACE_UV_SPAN_Y = 0.244;

const FACE_PRESETS = {
  guard_young:     { skin: [198, 146, 114], cheek: [188, 112, 90],  browThick: 1.08, browAng: 0.020, eyeOpen: 0.90, eyeTilt: 0.38, lip: [158, 90, 78],  stubble: 0.16, ageLines: 0.05, female: false, greyHair: false, shaved: false, iris: [68, 40, 22] },
  guard_veteran:   { skin: [184, 132, 100], cheek: [174, 102, 82],  browThick: 1.20, browAng: 0.024, eyeOpen: 0.86, eyeTilt: 0.42, lip: [148, 84, 72],  stubble: 0.46, ageLines: 0.28, female: false, greyHair: false, shaved: false, iris: [58, 34, 20] },
  scholar_young:   { skin: [208, 158, 128], cheek: [200, 124, 106], browThick: 0.86, browAng: 0.015, eyeOpen: 0.89, eyeTilt: 0.44, lip: [166, 94, 86],  stubble: 0.00, ageLines: 0.00, female: false, greyHair: false, shaved: false, iris: [72, 42, 24] },
  official_mature: { skin: [198, 148, 118], cheek: [186, 116, 96],  browThick: 1.02, browAng: 0.012, eyeOpen: 0.88, eyeTilt: 0.28, lip: [156, 90, 80],  stubble: 0.28, ageLines: 0.24, female: false, greyHair: false, shaved: false, iris: [64, 38, 22] },
  elder_sage:      { skin: [200, 154, 126], cheek: [188, 122, 104], browThick: 1.06, browAng: 0.004, eyeOpen: 0.84, eyeTilt: 0.15, lip: [152, 92, 84],  stubble: 0.20, ageLines: 0.46, female: false, greyHair: true,  shaved: false, iris: [62, 38, 24] },
  monk_calm:       { skin: [194, 146, 116], cheek: [184, 118, 98],  browThick: 0.88, browAng: -0.004, eyeOpen: 0.82, eyeTilt: 0.08, lip: [156, 92, 82], stubble: 0.00, ageLines: 0.16, female: false, greyHair: false, shaved: true,  iris: [60, 36, 22] },
  lady_noble:      { skin: [218, 172, 146], cheek: [216, 124, 114], browThick: 0.56, browAng: 0.012, eyeOpen: 0.96, eyeTilt: 0.56, lip: [184, 72, 78],  stubble: 0.00, ageLines: 0.00, female: true,  greyHair: false, shaved: false, iris: [78, 46, 26] },
  lady_folk:       { skin: [210, 162, 136], cheek: [208, 128, 112], browThick: 0.66, browAng: 0.010, eyeOpen: 0.94, eyeTilt: 0.44, lip: [174, 88, 84],  stubble: 0.00, ageLines: 0.04, female: true,  greyHair: false, shaved: false, iris: [74, 44, 24] },
  villager_tan:    { skin: [186, 134, 104], cheek: [176, 106, 86],  browThick: 1.00, browAng: 0.008, eyeOpen: 0.90, eyeTilt: 0.22, lip: [152, 86, 76],  stubble: 0.18, ageLines: 0.16, female: false, greyHair: false, shaved: false, iris: [64, 38, 22] },
  youth_child:     { skin: [216, 170, 144], cheek: [214, 134, 120], browThick: 0.72, browAng: 0.008, eyeOpen: 1.04, eyeTilt: 0.28, lip: [180, 102, 94], stubble: 0.00, ageLines: 0.00, female: false, greyHair: false, shaved: false, iris: [72, 42, 24] },
};

const FACE_PRESET_KEYS = Object.keys(FACE_PRESETS);

function rgbaCss(r, g, b, a = 1) {
  return `rgba(${clamp(Math.round(r), 0, 255)},${clamp(Math.round(g), 0, 255)},${clamp(Math.round(b), 0, 255)},${a})`;
}

function paintFaceTileCanvas(tileW, tileH, cfg, seedIdx = 0) {
  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = tileW;
    c.height = tileH;
    return [c, c.getContext('2d')];
  };
  const [colCv, ctx] = mkCanvas();
  const [bmpCv, bctx] = mkCanvas();
  const [rghCv, rctx] = mkCanvas();
  if (!ctx || !bctx || !rctx) return null;

  const W = tileW;
  const H = tileH;
  const ux = u => u * W;
  const vy = v => (1 - v) * H;
  const [sr, sg, sb] = cfg.skin;
  const [cr, cg, cb] = cfg.cheek;
  const [lr, lg, lb] = cfg.lip;
  const [irR, irG, irB] = cfg.iris ?? [76, 44, 24];

  // ── A. 基础粗糙度与凹凸底板（肌肤柔缎 0.56、凹凸中值 128）──
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, W, H);
  rctx.fillStyle = 'rgb(144,144,144)'; // ~0.565 肌肤微缎哑光
  rctx.fillRect(0, 0, W, H);

  // ── B. 真实人体三区色温肌肤底色（额黄暖、颧鼻微红气血、下颌微冷阴暗，彻底破除蜡像塑料平涂！）──
  const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0.00, rgbaCss(sr + 5, sg + 2, sb - 5, 1));
  baseGrad.addColorStop(0.32, rgbaCss(sr + 6, sg + 3, sb - 3, 1));
  baseGrad.addColorStop(0.56, rgbaCss(sr + 4, sg - 2, sb - 4, 1));
  baseGrad.addColorStop(0.84, rgbaCss(sr - 8, sg - 7, sb - 4, 1));
  baseGrad.addColorStop(1.00, rgbaCss(sr * 0.72, sg * 0.66, sb * 0.64, 1));
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // 两侧颞部/下颌立体修容暗影（烘托立体五官浮雕感）
  const sideShadowL = ctx.createLinearGradient(0, 0, W * 0.34, 0);
  sideShadowL.addColorStop(0, rgbaCss(sr * 0.68, sg * 0.60, sb * 0.58, 0.72));
  sideShadowL.addColorStop(1, rgbaCss(sr * 0.72, sg * 0.64, sb * 0.60, 0));
  ctx.fillStyle = sideShadowL;
  ctx.fillRect(0, 0, W * 0.36, H);

  const sideShadowR = ctx.createLinearGradient(W, 0, W * 0.66, 0);
  sideShadowR.addColorStop(0, rgbaCss(sr * 0.68, sg * 0.60, sb * 0.58, 0.72));
  sideShadowR.addColorStop(1, rgbaCss(sr * 0.72, sg * 0.64, sb * 0.60, 0));
  ctx.fillStyle = sideShadowR;
  ctx.fillRect(W * 0.64, 0, W * 0.36, H);

  const softSpot = (c2d, u, v, rxU, ryV, cssInner, cssOuter) => {
    c2d.save();
    c2d.translate(ux(u), vy(v));
    c2d.scale(rxU * W, ryV * H);
    const g = c2d.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, cssInner);
    g.addColorStop(1, cssOuter);
    c2d.fillStyle = g;
    c2d.beginPath();
    c2d.arc(0, 0, 1, 0, TAU);
    c2d.fill();
    c2d.restore();
  };

  // 额心、眉心、鼻梁、苹果肌与下颏柔润提亮 + T区微润皮肤光泽（roughness ~ 0.42）
  softSpot(ctx, 0.50, 0.68, 0.19, 0.11, rgbaCss(sr + 22, sg + 18, sb + 12, 0.45), rgbaCss(sr, sg, sb, 0));
  softSpot(ctx, 0.50, 0.125, 0.10, 0.055, rgbaCss(sr + 16, sg + 12, sb + 8, 0.36), rgbaCss(sr, sg, sb, 0));
  softSpot(rctx, 0.50, 0.67, 0.18, 0.10, 'rgba(110,110,110,0.65)', 'rgba(144,144,144,0)');
  softSpot(rctx, 0.50, 0.41, 0.055, 0.095, 'rgba(104,104,104,0.72)', 'rgba(144,144,144,0)');

  // 颧颊自然次表面血色红晕（含微润苹果肌反光）
  const blushA = cfg.female ? 0.44 : 0.24;
  for (const s of [-1, 1]) {
    softSpot(ctx, 0.5 + s * 0.225, 0.39, 0.145, 0.095, rgbaCss(cr, cg, cb, blushA), rgbaCss(cr, cg, cb, 0));
    softSpot(ctx, 0.5 + s * 0.20, 0.425, 0.085, 0.052, rgbaCss(sr + 18, sg + 14, sb + 10, 0.26), rgbaCss(sr, sg, sb, 0));
    softSpot(rctx, 0.5 + s * 0.20, 0.41, 0.09, 0.06, 'rgba(114,114,114,0.55)', 'rgba(144,144,144,0)');
    // 颧下颊面立体微凹阴影
    softSpot(ctx, 0.5 + s * 0.30, 0.28, 0.11, 0.09, rgbaCss(sr * 0.72, sg * 0.62, sb * 0.58, cfg.female ? 0.18 : 0.32), rgbaCss(sr * 0.72, sg * 0.62, sb * 0.58, 0));
  }

  // 下颌角与下巴底强遮蔽阴暗（杜绝头颈分界浮白！）
  softSpot(ctx, 0.50, 0.03, 0.38, 0.075, rgbaCss(sr * 0.56, sg * 0.48, sb * 0.44, 0.68), rgbaCss(sr * 0.60, sg * 0.52, sb * 0.48, 0));

  // ── C. 立体深邃眼窝、鼻梁山根、鼻翼鼻孔与人中 ──
  for (const s of [-1, 1]) {
    // 上眼窝眉骨下深邃阴影 + 内眼窝山根阴影
    softSpot(ctx, 0.5 + s * 0.155, 0.542, 0.115, 0.048, rgbaCss(sr * 0.66, sg * 0.54, sb * 0.50, 0.46), rgbaCss(sr * 0.66, sg * 0.54, sb * 0.50, 0));
    softSpot(ctx, 0.5 + s * 0.072, 0.526, 0.048, 0.044, rgbaCss(sr * 0.62, sg * 0.50, sb * 0.46, 0.52), rgbaCss(sr * 0.62, sg * 0.50, sb * 0.46, 0));
    // 鼻梁两侧立体修容
    softSpot(ctx, 0.5 + s * 0.048, 0.422, 0.032, 0.088, rgbaCss(sr * 0.70, sg * 0.58, sb * 0.54, 0.54), rgbaCss(sr * 0.70, sg * 0.58, sb * 0.54, 0));
    // 鼻翼外侧沟槽与自然红润
    softSpot(ctx, 0.5 + s * 0.068, 0.342, 0.024, 0.022, rgbaCss(sr * 0.62, sg * 0.48, sb * 0.44, 0.52), rgbaCss(sr * 0.62, sg * 0.48, sb * 0.44, 0));
    softSpot(bctx, 0.5 + s * 0.066, 0.342, 0.016, 0.018, 'rgba(78,78,78,0.85)', 'rgba(128,128,128,0)');
  }
  // 鼻梁柔润高光 + 圆润鼻头高光（温和细腻，避免鼻梁生硬白条！）
  softSpot(ctx, 0.50, 0.430, 0.019, 0.082, rgbaCss(sr + 28, sg + 20, sb + 14, cfg.female ? 0.36 : 0.44), rgbaCss(sr + 16, sg + 10, sb + 8, 0));
  softSpot(ctx, 0.50, 0.354, 0.034, 0.022, rgbaCss(sr + 28, sg + 18, sb + 10, cfg.female ? 0.42 : 0.50), rgbaCss(sr + 14, sg + 8, sb + 4, 0));
  softSpot(bctx, 0.50, 0.425, 0.022, 0.082, 'rgba(158,158,158,0.82)', 'rgba(128,128,128,0)');
  // 鼻底暗面与柔和写实鼻孔（杜绝生硬深色小圆孔！）
  softSpot(ctx, 0.50, 0.326, 0.062, 0.016, rgbaCss(sr * 0.64, sg * 0.52, sb * 0.48, 0.52), rgbaCss(sr * 0.64, sg * 0.52, sb * 0.48, 0));
  for (const s of [-1, 1]) {
    softSpot(ctx, 0.5 + s * 0.032, 0.334, 0.017, 0.0085, rgbaCss(94, 52, 42, 0.56), rgbaCss(94, 52, 42, 0));
    softSpot(bctx, 0.5 + s * 0.032, 0.334, 0.016, 0.009, 'rgba(72,72,72,0.82)', 'rgba(128,128,128,0)');
  }
  // 精致人中沟（中凹两侧微亮）
  softSpot(ctx, 0.50, 0.296, 0.015, 0.026, rgbaCss(sr * 0.76, sg * 0.66, sb * 0.62, 0.42), rgbaCss(sr * 0.76, sg * 0.66, sb * 0.62, 0));
  softSpot(bctx, 0.50, 0.296, 0.014, 0.024, 'rgba(96,96,96,0.80)', 'rgba(128,128,128,0)');
  for (const s of [-1, 1]) {
    softSpot(ctx, 0.5 + s * 0.020, 0.294, 0.012, 0.022, rgbaCss(sr + 16, sg + 12, sb + 8, 0.32), rgbaCss(sr, sg, sb, 0));
  }

  // ── D. 3A 写实传神中华丹凤/杏仁目（典雅 2.8:1 东方眼型 + 虹膜上覆 20% 下贴睑缘零三白眼 + 柔雾眼线与自然双眼皮！）──
  for (const s of [-1, 1]) {
    const uIn = 0.5 + s * 0.074;
    const vIn = 0.494;
    const uOut = 0.5 + s * 0.280;
    const vOut = 0.504 + cfg.eyeTilt * 0.015;
    const open = cfg.eyeOpen;
    const uTop1 = 0.5 + s * 0.132, vTop1 = 0.506 + 0.038 * open;
    const uTop2 = 0.5 + s * 0.228, vTop2 = 0.508 + 0.031 * open;
    const uBot1 = 0.5 + s * 0.224, vBot1 = 0.495 - 0.018 * open;
    const uBot2 = 0.5 + s * 0.130, vBot2 = 0.493 - 0.019 * open;

    const traceEyePath = c2d => {
      c2d.beginPath();
      c2d.moveTo(ux(uIn), vy(vIn));
      c2d.bezierCurveTo(ux(uTop1), vy(vTop1), ux(uTop2), vy(vTop2), ux(uOut), vy(vOut));
      c2d.bezierCurveTo(ux(uBot1), vy(vBot1), ux(uBot2), vy(vBot2), ux(uIn), vy(vIn));
      c2d.closePath();
    };

    // 1) 眼周柔雾光影：上眼皮柔暗、下睑卧蚕微亮与淡暖影
    softSpot(ctx, 0.5 + s * 0.175, 0.518, 0.112, 0.036, rgbaCss(sr * 0.72, sg * 0.58, sb * 0.54, 0.32), rgbaCss(sr * 0.72, sg * 0.58, sb * 0.54, 0));
    softSpot(ctx, 0.5 + s * 0.175, 0.464, 0.088, 0.015, rgbaCss(sr + 14, sg + 10, sb + 6, 0.30), rgbaCss(sr, sg, sb, 0));
    softSpot(ctx, 0.5 + s * 0.175, 0.448, 0.092, 0.012, rgbaCss(sr * 0.76, sg * 0.62, sb * 0.58, 0.28), rgbaCss(sr * 0.76, sg * 0.62, sb * 0.58, 0));

    // 2) 裁剪眼眶内部：绘制自然球面眼白 + 内眼角粉泪阜 + 虹膜（上睑自然微覆 20%、下缘轻触下睑零三白眼！）+ 双目光高光
    ctx.save();
    traceEyePath(ctx);
    ctx.clip();

    const sclGrad = ctx.createRadialGradient(
      ux(0.5 + s * 0.174), vy(0.502), 0.01 * W,
      ux(0.5 + s * 0.174), vy(0.502), 0.115 * W,
    );
    sclGrad.addColorStop(0.00, '#efe7df');
    sclGrad.addColorStop(0.65, '#e2d4ca');
    sclGrad.addColorStop(1.00, '#bda195');
    ctx.fillStyle = sclGrad;
    ctx.fillRect(ux(Math.min(uIn, uOut) - 0.02), vy(0.57), 0.25 * W, 0.14 * H);

    // 内眼角粉润泪阜
    softSpot(ctx, uIn + s * 0.013, vIn + 0.001, 0.019, 0.010, 'rgba(186,108,100,0.72)', 'rgba(186,108,100,0)');

    // 饱满虹膜（直径约占眼裂 48%，左右均见舒展温润眼白、下缘轻贴下睑绝无惊恐三白眼！）
    const icU = 0.5 + s * 0.174;
    const icV = 0.508;
    const irisR = 0.0475 * W * (0.94 + 0.06 * open);
    const ix = ux(icU);
    const iy = vy(icV);

    const irisGrad = ctx.createRadialGradient(ix, iy + irisR * 0.22, irisR * 0.10, ix, iy, irisR);
    irisGrad.addColorStop(0.00, rgbaCss(irR * 1.52, irG * 1.48, irB * 1.38, 1));
    irisGrad.addColorStop(0.56, rgbaCss(irR, irG, irB, 1));
    irisGrad.addColorStop(0.84, rgbaCss(irR * 0.45, irG * 0.42, irB * 0.40, 1));
    irisGrad.addColorStop(1.00, 'rgb(18,12,10)');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ix, iy, irisR, 0, TAU);
    ctx.fill();

    // 28 道细腻虹膜放射状纹理
    ctx.save();
    ctx.strokeStyle = rgbaCss(irR * 1.78, irG * 1.54, irB * 1.22, 0.25);
    ctx.lineWidth = Math.max(0.8, W * 0.0018);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * TAU + seedIdx * 0.17;
      ctx.beginPath();
      ctx.moveTo(ix + Math.cos(a) * irisR * 0.36, iy + Math.sin(a) * irisR * 0.36);
      ctx.lineTo(ix + Math.cos(a) * irisR * 0.88, iy + Math.sin(a) * irisR * 0.88);
      ctx.stroke();
    }
    ctx.restore();

    // 虹膜下部通透琥珀折射月牙光（真实眼球角膜屈光层次，瞬间赋予活人灵气！）
    const amberGlow = ctx.createRadialGradient(ix, iy + irisR * 0.46, irisR * 0.05, ix, iy + irisR * 0.42, irisR * 0.58);
    amberGlow.addColorStop(0.0, rgbaCss(Math.min(255, irR * 2.25), Math.min(255, irG * 2.0), Math.min(255, irB * 1.55), 0.52));
    amberGlow.addColorStop(1.0, rgbaCss(irR, irG, irB, 0));
    ctx.fillStyle = amberGlow;
    ctx.beginPath();
    ctx.arc(ix, iy, irisR * 0.90, 0, TAU);
    ctx.fill();

    // 漆黑深邃瞳孔
    ctx.fillStyle = '#090707';
    ctx.beginPath();
    ctx.arc(ix, iy, irisR * 0.41, 0, TAU);
    ctx.fill();

    // 上眼睑与睫毛自然投射柔影（深沉立体，赋予沉稳眼神！）
    const lidCast = ctx.createLinearGradient(0, vy(vTop1 + 0.005), 0, vy(0.494));
    lidCast.addColorStop(0.0, 'rgba(26,15,14,0.80)');
    lidCast.addColorStop(0.48, 'rgba(34,21,19,0.34)');
    lidCast.addColorStop(1.0, 'rgba(34,21,19,0.0)');
    ctx.fillStyle = lidCast;
    ctx.fillRect(ux(Math.min(uIn, uOut) - 0.02), vy(0.56), 0.25 * W, 0.080 * H);

    // 清澈双高光
    ctx.fillStyle = 'rgba(255,252,246,0.94)';
    ctx.beginPath();
    ctx.ellipse(ix - irisR * 0.28, iy - irisR * 0.24, irisR * 0.19, irisR * 0.145, -0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,232,204,0.58)';
    ctx.beginPath();
    ctx.arc(ix + irisR * 0.24, iy + irisR * 0.22, irisR * 0.09, 0, TAU);
    ctx.fill();

    ctx.restore();

    // 水润眼球极低粗糙度（0.06 晶莹角膜反光）
    rctx.save();
    traceEyePath(rctx);
    rctx.fillStyle = 'rgb(16,16,16)';
    rctx.fill();
    rctx.restore();

    // 3) 柔雾渐变上睫毛阴影 + 精致微细上睑缘 + 柔和下眼影 + 立体双眼皮（告别粗黑马克笔描边！）
    ctx.save();
    ctx.lineCap = 'round';
    // 柔雾外睫毛晕染
    ctx.strokeStyle = rgbaCss(44, 26, 22, cfg.female ? 0.42 : 0.34);
    ctx.lineWidth = (cfg.female ? 0.0135 : 0.0115) * W;
    ctx.beginPath();
    ctx.moveTo(ux(uIn), vy(vIn + 0.001));
    ctx.bezierCurveTo(ux(uTop1), vy(vTop1 + 0.002), ux(uTop2), vy(vTop2 + 0.002), ux(uOut + s * 0.008), vy(vOut + 0.003));
    ctx.stroke();

    // 精致贴缘深棕黑睫毛根
    ctx.strokeStyle = cfg.female ? 'rgba(26,15,14,0.88)' : 'rgba(32,20,17,0.82)';
    ctx.lineWidth = (cfg.female ? 0.0068 : 0.0058) * W;
    ctx.beginPath();
    ctx.moveTo(ux(uIn - s * 0.002), vy(vIn));
    ctx.bezierCurveTo(ux(uTop1), vy(vTop1 + 0.001), ux(uTop2), vy(vTop2 + 0.002), ux(uOut + s * 0.006), vy(vOut + 0.002));
    ctx.stroke();

    // 轻柔下睑缘阴影（不画死黑全框！）
    ctx.strokeStyle = rgbaCss(92, 56, 48, cfg.female ? 0.36 : 0.28);
    ctx.lineWidth = 0.0036 * W;
    ctx.beginPath();
    ctx.moveTo(ux(uIn + s * 0.024), vy(vIn - 0.002));
    ctx.bezierCurveTo(ux(uBot2), vy(vBot2 - 0.001), ux(uBot1), vy(vBot1 - 0.001), ux(uOut), vy(vOut - 0.001));
    ctx.stroke();

    // 优雅柔润双眼皮褶皱线
    ctx.strokeStyle = rgbaCss(sr * 0.52, sg * 0.38, sb * 0.34, 0.48);
    ctx.lineWidth = 0.0038 * W;
    ctx.beginPath();
    ctx.moveTo(ux(uIn + s * 0.014), vy(vIn + 0.010));
    ctx.bezierCurveTo(ux(uTop1), vy(vTop1 + 0.015), ux(uTop2), vy(vTop2 + 0.014), ux(uOut + s * 0.005), vy(vOut + 0.009));
    ctx.stroke();
    ctx.restore();

    // 双眼皮与上下睑缘凹凸
    bctx.save();
    bctx.lineCap = 'round';
    bctx.strokeStyle = 'rgb(78,78,78)';
    bctx.lineWidth = 0.0055 * W;
    bctx.beginPath();
    bctx.moveTo(ux(uIn + s * 0.014), vy(vIn + 0.010));
    bctx.bezierCurveTo(ux(uTop1), vy(vTop1 + 0.015), ux(uTop2), vy(vTop2 + 0.014), ux(uOut + s * 0.005), vy(vOut + 0.009));
    bctx.stroke();
    bctx.strokeStyle = 'rgb(162,162,162)';
    bctx.lineWidth = 0.0085 * W;
    bctx.beginPath();
    bctx.moveTo(ux(uIn), vy(vIn + 0.004));
    bctx.bezierCurveTo(ux(uTop1), vy(vTop1 + 0.005), ux(uTop2), vy(vTop2 + 0.005), ux(uOut), vy(vOut + 0.003));
    bctx.stroke();
    bctx.restore();
  }

  // ── E. 顺势柔雾剑眉 / 远山柳叶眉（沿眉峰走势斜向叠绘 60 根细顺眉丝 + 眉头自然淡入，彻底告别梳齿竖杠！）──
  const [brR, brG, brB] = cfg.greyHair ? [116, 114, 110] : [36, 26, 21];
  for (const s of [-1, 1]) {
    const b0U = 0.5 + s * 0.062, b0V = 0.576;
    const bPeakU = 0.5 + s * 0.214, bPeakV = 0.590 + cfg.browAng * 0.65 + (cfg.female ? 0.009 : 0.004);
    const bTailU = 0.5 + s * 0.312, bTailV = 0.580 + cfg.browAng * 0.72;
    const bBaseH = 0.0185 * cfg.browThick;

    ctx.save();
    ctx.lineCap = 'round';
    // 柔雾底色渐变（眉头轻淡、眉腰饱满、眉尾纤收）
    const browGrad = ctx.createLinearGradient(ux(b0U), 0, ux(bTailU), 0);
    browGrad.addColorStop(0.00, rgbaCss(brR, brG, brB, 0.14));
    browGrad.addColorStop(0.22, rgbaCss(brR, brG, brB, 0.54));
    browGrad.addColorStop(0.75, rgbaCss(brR, brG, brB, 0.58));
    browGrad.addColorStop(1.00, rgbaCss(brR, brG, brB, 0.12));
    ctx.strokeStyle = browGrad;
    ctx.lineWidth = bBaseH * 1.18 * H;
    ctx.beginPath();
    ctx.moveTo(ux(b0U), vy(b0V));
    ctx.quadraticCurveTo(ux(bPeakU), vy(bPeakV), ux(bTailU), vy(bTailV));
    ctx.stroke();

    // 64 根沿眉弓切线走势自然交错的细腻毛丝
    const hairCount = 64;
    for (let i = 0; i < hairCount; i++) {
      const t = i / (hairCount - 1);
      const omt = 1 - t;
      const mu = omt * omt * b0U + 2 * omt * t * bPeakU + t * t * bTailU;
      const mv = omt * omt * b0V + 2 * omt * t * bPeakV + t * t * bTailV;
      // 眉弧切线方向（顺毛向眉尾延伸！）
      const duT = 2 * omt * (bPeakU - b0U) + 2 * t * (bTailU - bPeakU);
      const dvT = 2 * omt * (bPeakV - b0V) + 2 * t * (bTailV - bPeakV);
      const tLen = Math.hypot(duT, dvT) || 1;
      const tx = duT / tLen, ty = dvT / tLen;
      const env = Math.sin(Math.pow(t, 0.62) * Math.PI);
      const vOff = (seededHash(i * 17 + seedIdx * 29, s) - 0.5) * bBaseH * 0.92 * env;
      const strokeLen = 0.024 * (0.65 + 0.55 * env);
      const alpha = (0.16 + 0.42 * env) * (0.78 + 0.22 * seededHash(i, 11));
      ctx.strokeStyle = rgbaCss(brR, brG, brB, alpha);
      ctx.lineWidth = Math.max(0.85, W * (cfg.female ? 0.0019 : 0.0024));
      ctx.beginPath();
      ctx.moveTo(ux(mu - tx * strokeLen * 0.4), vy(mv + vOff - ty * strokeLen * 0.4));
      ctx.lineTo(ux(mu + tx * strokeLen * 0.6), vy(mv + vOff + ty * strokeLen * 0.6 + (t < 0.22 ? 0.004 : -0.002)));
      ctx.stroke();
    }
    ctx.restore();

    rctx.save();
    rctx.lineCap = 'round';
    rctx.strokeStyle = 'rgba(226,226,226,0.85)';
    rctx.lineWidth = bBaseH * 1.35 * H;
    rctx.beginPath();
    rctx.moveTo(ux(b0U), vy(b0V));
    rctx.quadraticCurveTo(ux(bPeakU), vy(bPeakV), ux(bTailU), vy(bTailV));
    rctx.stroke();
    rctx.restore();

    bctx.save();
    bctx.lineCap = 'round';
    bctx.strokeStyle = 'rgba(150,150,150,0.72)';
    bctx.lineWidth = bBaseH * 1.08 * H;
    bctx.beginPath();
    bctx.moveTo(ux(b0U), vy(b0V));
    bctx.quadraticCurveTo(ux(bPeakU), vy(bPeakV), ux(bTailU), vy(bTailV));
    bctx.stroke();
    bctx.restore();
  }

  // ── F. 饱满立体自然双唇（舒展成年人唇宽 + 清晰 M 形唇峰 + 水润下唇微光 + 口角微影 + 颏唇沟！）──
  const lipW = cfg.female ? 0.128 : 0.140;
  const vMid = 0.246;
  const lipScale = cfg.female ? 1.06 : 0.98;
  const lipA = cfg.female ? 0.90 : 0.74;

  // 下唇下方颏唇沟暗影
  softSpot(ctx, 0.50, 0.194, 0.095, 0.022, rgbaCss(sr * 0.62, sg * 0.50, sb * 0.46, 0.56), rgbaCss(sr * 0.62, sg * 0.50, sb * 0.46, 0));

  // 上唇（M 型人中唇峰，自然略暗显立体）
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ux(0.5 - lipW), vy(vMid + 0.002));
  ctx.bezierCurveTo(ux(0.5 - lipW * 0.55), vy(vMid + 0.024 * lipScale), ux(0.5 - 0.028), vy(vMid + 0.029 * lipScale), ux(0.5), vy(vMid + 0.020 * lipScale));
  ctx.bezierCurveTo(ux(0.5 + 0.028), vy(vMid + 0.029 * lipScale), ux(0.5 + lipW * 0.55), vy(vMid + 0.024 * lipScale), ux(0.5 + lipW), vy(vMid + 0.002));
  ctx.quadraticCurveTo(ux(0.5), vy(vMid - 0.004), ux(0.5 - lipW), vy(vMid + 0.002));
  ctx.closePath();
  const upGrad = ctx.createLinearGradient(0, vy(vMid + 0.030), 0, vy(vMid - 0.004));
  upGrad.addColorStop(0, rgbaCss(lr * 0.96, lg * 0.94, lb * 0.94, lipA * 0.85));
  upGrad.addColorStop(1, rgbaCss(lr * 0.74, lg * 0.66, lb * 0.66, lipA));
  ctx.fillStyle = upGrad;
  ctx.fill();

  // 下唇（丰润迎光 + 中央水润柔亮）
  ctx.beginPath();
  ctx.moveTo(ux(0.5 - lipW), vy(vMid + 0.002));
  ctx.quadraticCurveTo(ux(0.5), vy(vMid - 0.004), ux(0.5 + lipW), vy(vMid + 0.002));
  ctx.bezierCurveTo(ux(0.5 + lipW * 0.62), vy(vMid - 0.030 * lipScale), ux(0.5 - lipW * 0.62), vy(vMid - 0.030 * lipScale), ux(0.5 - lipW), vy(vMid + 0.002));
  ctx.closePath();
  const loGrad = ctx.createRadialGradient(ux(0.5), vy(vMid - 0.012), 0.008 * W, ux(0.5), vy(vMid - 0.014), lipW * W);
  loGrad.addColorStop(0, rgbaCss(lr + 26, lg + 20, lb + 18, lipA));
  loGrad.addColorStop(0.65, rgbaCss(lr, lg, lb, lipA * 0.94));
  loGrad.addColorStop(1, rgbaCss(lr * 0.80, lg * 0.72, lb * 0.70, lipA * 0.65));
  ctx.fillStyle = loGrad;
  ctx.fill();

  // 清晰唇缝与柔和口角阴影
  ctx.strokeStyle = rgbaCss(74, 34, 30, 0.80);
  ctx.lineWidth = 0.0046 * W;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ux(0.5 - lipW * 0.94), vy(vMid + 0.002));
  ctx.quadraticCurveTo(ux(0.5), vy(vMid - 0.0045), ux(0.5 + lipW * 0.94), vy(vMid + 0.002));
  ctx.stroke();
  for (const s of [-1, 1]) {
    softSpot(ctx, 0.5 + s * lipW * 0.96, vMid + 0.001, 0.018, 0.010, rgbaCss(84, 42, 36, 0.44), rgbaCss(84, 42, 36, 0));
  }
  ctx.restore();

  // 双唇水润粗糙度（0.34）与唇峰凹凸
  softSpot(rctx, 0.50, vMid - 0.008, lipW * 0.86, 0.024, 'rgba(84,84,84,0.88)', 'rgba(144,144,144,0)');
  softSpot(bctx, 0.50, vMid - 0.012, lipW * 0.85, 0.018, 'rgba(162,162,162,0.8)', 'rgba(128,128,128,0)');
  bctx.save();
  bctx.strokeStyle = 'rgb(76,76,76)';
  bctx.lineWidth = 0.005 * W;
  bctx.beginPath();
  bctx.moveTo(ux(0.5 - lipW * 0.92), vy(vMid + 0.002));
  bctx.quadraticCurveTo(ux(0.5), vy(vMid - 0.0045), ux(0.5 + lipW * 0.92), vy(vMid + 0.002));
  bctx.stroke();
  bctx.restore();

  // ── G. 男士青灰胡茬 / 成熟法令纹 / 柔和发际线与鬓角（彻底告别黑色头盔硬切白蛋！）──
  if (cfg.stubble > 0.02) {
    const [stR, stG, stB] = cfg.greyHair ? [146, 142, 136] : [64, 52, 46];
    softSpot(ctx, 0.50, 0.145, 0.21, 0.11, rgbaCss(stR, stG, stB, cfg.stubble * 0.34), rgbaCss(stR, stG, stB, 0));
    softSpot(ctx, 0.50, 0.285, 0.125, 0.024, rgbaCss(stR, stG, stB, cfg.stubble * 0.36), rgbaCss(stR, stG, stB, 0));
    softSpot(rctx, 0.50, 0.16, 0.20, 0.11, 'rgba(218,218,218,0.65)', 'rgba(144,144,144,0)');
  }
  if (cfg.ageLines > 0.06) {
    ctx.save();
    ctx.strokeStyle = rgbaCss(sr * 0.64, sg * 0.52, sb * 0.48, cfg.ageLines * 0.55);
    ctx.lineWidth = 0.0055 * W;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(ux(0.5 + s * 0.082), vy(0.352));
      ctx.quadraticCurveTo(ux(0.5 + s * 0.145), vy(0.288), ux(0.5 + s * 0.166), vy(0.205));
      ctx.stroke();
    }
    ctx.restore();
  }
  if (!cfg.shaved) {
    const [hrR, hrG, hrB] = cfg.greyHair ? [96, 94, 90] : [26, 20, 17];
    // 顶部弧形自然发际过渡 + 耳前纤细斜尖鬓角（彻底告别脸颊两侧硬切方形大鬓块！）
    const hairTop = ctx.createLinearGradient(0, 0, 0, H * 0.21);
    hairTop.addColorStop(0.0, rgbaCss(hrR, hrG, hrB, 0.90));
    hairTop.addColorStop(0.58, rgbaCss(hrR, hrG, hrB, 0.50));
    hairTop.addColorStop(1.0, rgbaCss(hrR, hrG, hrB, 0.0));
    ctx.fillStyle = hairTop;
    ctx.fillRect(0, 0, W, H * 0.21);
    for (const s of [-1, 1]) {
      const edgeU = s < 0 ? 0.0 : 1.0;
      const inU = s < 0 ? 0.095 : 0.905;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ux(edgeU), vy(0.84));
      ctx.lineTo(ux(inU), vy(0.80));
      ctx.quadraticCurveTo(ux(s < 0 ? 0.068 : 0.932), vy(0.62), ux(edgeU), vy(0.46));
      ctx.closePath();
      const sbGrad = ctx.createLinearGradient(ux(edgeU), 0, ux(inU), 0);
      sbGrad.addColorStop(0.0, rgbaCss(hrR, hrG, hrB, 0.78));
      sbGrad.addColorStop(0.65, rgbaCss(hrR, hrG, hrB, 0.34));
      sbGrad.addColorStop(1.0, rgbaCss(hrR, hrG, hrB, 0.0));
      ctx.fillStyle = sbGrad;
      ctx.fill();
      ctx.restore();
    }
    rctx.fillStyle = 'rgba(224,224,224,0.85)';
    rctx.fillRect(0, 0, W, H * 0.16);
  }

  return {
    col: ctx.getImageData(0, 0, W, H).data,
    bmp: bctx.getImageData(0, 0, W, H).data,
    rgh: rctx.getImageData(0, 0, W, H).data,
  };
}

function paintFaceTileIntoAtlas(col, bmp, rgh, mtl, atlasW, tileX0, tileY0, tileW, tileH, cfg, seedIdx = 0) {
  if (IS_BROWSER && tileW >= 64) {
    const painted = paintFaceTileCanvas(tileW, tileH, cfg, seedIdx);
    if (painted) {
      const { col: cSrc, bmp: bSrc, rgh: rSrc } = painted;
      // DataTexture flipY=false：目标行 y=0 (下巴 v=0) 对应 Canvas 底部 srcY = tileH - 1 - y！
      // 同时叠加细腻有机皮肤微颗粒，彻底消除 CG 光滑塑料面！
      for (let y = 0; y < tileH; y++) {
        const srcRow = (tileH - 1 - y) * tileW;
        const dstRow = (tileY0 + y) * atlasW + tileX0;
        for (let x = 0; x < tileW; x++) {
          const si = (srcRow + x) * 4;
          const di = (dstRow + x) * 4;
          const pore = (seededHash(x * 1.7 + seedIdx * 11, y * 1.9) - 0.5) * 6;
          const mottle = Math.sin(x * 0.09 + y * 0.07) * 2.2;
          col[di] = clamp(Math.round(cSrc[si] + mottle + pore * 0.45), 0, 255);
          col[di + 1] = clamp(Math.round(cSrc[si + 1] + mottle * 0.7 + pore * 0.35), 0, 255);
          col[di + 2] = clamp(Math.round(cSrc[si + 2] + pore * 0.30), 0, 255);
          col[di + 3] = 255;

          const bVal = clamp(Math.round(bSrc[si] + pore * 1.15), 0, 255);
          bmp[di] = bmp[di + 1] = bmp[di + 2] = bVal;
          bmp[di + 3] = 255;

          const rVal = clamp(Math.round(rSrc[si] + pore * 0.7), 16, 245);
          rgh[di] = rgh[di + 1] = rgh[di + 2] = rVal;
          rgh[di + 3] = 255;

          mtl[di] = mtl[di + 1] = mtl[di + 2] = 4;
          mtl[di + 3] = 255;
        }
      }
      return;
    }
  }

  // Node 无头测试轻量化回退路径（16×16 毫秒级构建）
  const [sr, sg, sb] = cfg.skin;
  for (let y = 0; y < tileH; y++) {
    for (let x = 0; x < tileW; x++) {
      const idx = ((tileY0 + y) * atlasW + (tileX0 + x)) * 4;
      col[idx] = sr; col[idx + 1] = sg; col[idx + 2] = sb; col[idx + 3] = 255;
      bmp[idx] = bmp[idx + 1] = bmp[idx + 2] = 128; bmp[idx + 3] = 255;
      rgh[idx] = rgh[idx + 1] = rgh[idx + 2] = 144; rgh[idx + 3] = 255;
      mtl[idx] = mtl[idx + 1] = mtl[idx + 2] = 4; mtl[idx + 3] = 255;
    }
  }
}

function getParametricFaceMaterial() {
  return getSongHumanPBRMaterials().master;
}

// ============================================================================
// 3. 参数化 3A 精雕解剖学头骨建模（40×44 实雕眼窝/立体眼睑/眼球微弧/颧骨/挺直鼻翼/丰润双唇/真实耳廓/修长颈项！）
// ============================================================================
function buildParametricHeadGeometry({
  jawWidth = 1.0,
  cheekFullness = 1.0,
  faceLength = 1.0,
  noseBridge = 1.0,
  chinTaper = 1.0,
  eyeSize = 1.0,
  eyeTilt = 0.0,
  lipFullness = 1.0,
  isFemale = false,
  presetKey = 'villager_tan',
} = {}) {
  const tileIdx = Math.max(0, FACE_PRESET_KEYS.indexOf(presetKey));
  const tileCol = tileIdx % ATLAS_GRID;
  const tileRow = Math.floor(tileIdx / ATLAS_GRID);
  const atlasMapU = localU => (tileCol + clamp(localU, 0.022, 0.978)) / ATLAS_GRID;
  const atlasMapV = localV => (tileRow + clamp(localV, 0.022, 0.978)) / ATLAS_GRID;

  const qKey = [
    Math.round(jawWidth * 10),
    Math.round(cheekFullness * 10),
    Math.round(faceLength * 10),
    Math.round(noseBridge * 10),
    Math.round(chinTaper * 10),
    Math.round(eyeSize * 10),
    Math.round(eyeTilt * 10),
    Math.round(lipFullness * 10),
    isFemale ? 1 : 0,
    tileIdx,
  ].join('|');
  if (headGeoCache.has(qKey)) return headGeoCache.get(qKey);

  const rows = IS_BROWSER ? 48 : 14;
  const cols = IS_BROWSER ? 48 : 16;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const cy = 0.008;
  const cz = 0.006;
  const baseRx = (isFemale ? 0.075 : 0.081) * (0.91 + 0.09 * cheekFullness);
  const baseRy = (isFemale ? 0.109 : 0.115) * faceLength;
  const baseRz = isFemale ? 0.093 : 0.099;

  for (let r = 0; r <= rows; r++) {
    const vLat = r / rows; // 0 = 下巴底, 1 = 颅顶
    const phi = (vLat - 0.5) * Math.PI;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    for (let c = 0; c <= cols; c++) {
      const uLon = c / cols;
      const az = (uLon - 0.5) * TAU; // 0 = 正脸 (+Z), ±PI = 后脑 (-Z)
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);
      const frontMask = THREE.MathUtils.smoothstep(cosA, -0.15, 0.62);

      let rx = baseRx;
      let ry = baseRy;
      let rz = cosA >= 0 ? baseRz : baseRz * 0.95;
      let jawPushZ = 0;

      if (sinPhi < 0) {
        const tDown = -sinPhi;
        // 顺滑立体下颌角骨相（平滑柔和过渡，杜绝颊颌折角棱！）
        const jawAngle = Math.exp(-Math.pow((tDown - 0.44) / 0.26, 2))
          * THREE.MathUtils.smoothstep(Math.abs(sinA), 0.48, 0.90)
          * THREE.MathUtils.smoothstep(cosA, -0.28, 0.52);
        rx *= 1 + jawAngle * (isFemale ? 0.010 : 0.056 * jawWidth);

        // 下巴柔顺弧线收束（鹅蛋脸/瓜子脸/刚毅方颌零折角！）
        const chinRefine = THREE.MathUtils.smoothstep(tDown, 0.32, 0.96);
        const taperAmt = (isFemale ? 0.34 : 0.26) * chinTaper;
        rx *= 1 - Math.pow(chinRefine, 1.32) * (taperAmt * frontMask + taperAmt * 0.86 * (1 - frontMask));

        // 清晰前翘立体下巴颏 + 颌底收平（摆脱圆鸡蛋轮廓！）
        const chinPad = Math.exp(-Math.pow((tDown - 0.80) / 0.18, 2))
          * Math.pow(Math.max(0, cosA), 1.9)
          * Math.exp(-Math.pow(sinA / 0.36, 2));
        jawPushZ += chinPad * (isFemale ? 0.012 : 0.015);

        // 后脑枕骨收束颈窝
        const napeTuck = Math.pow(tDown, 1.18) * THREE.MathUtils.smoothstep(-cosA, 0.05, 0.85);
        rz *= 1 - napeTuck * 0.34;
      } else {
        // 颞部略平收、额头饱满圆润
        const templeFlat = Math.exp(-Math.pow((sinPhi - 0.32) / 0.24, 2))
          * THREE.MathUtils.smoothstep(Math.abs(sinA), 0.62, 0.94);
        rx *= 1 - templeFlat * 0.032 + Math.sin(sinPhi * Math.PI) * frontMask * 0.018;
      }

      let px = sinA * cosPhi * rx;
      let py = cy + sinPhi * ry;
      let pz = cz + cosA * cosPhi * rz + jawPushZ;
      const ax = Math.abs(px);

      // 与 512px 精绘面庞完全共享的统一纵向局部高度 hy 与对齐 UV
      const hy = (py - cy) / faceLength + 0.140;
      const rawU = clamp(0.5 + px / FACE_UV_SPAN_X, 0.02, 0.98);
      const rawV = clamp((hy - FACE_UV_Y0) / FACE_UV_SPAN_Y, 0.02, 0.98);
      const absDu = Math.abs(rawU - 0.5);

      if (cosA > 0.30) {
        // 1) 立体眉弓骨与印堂微收（男角眉弓深邃、女角舒展温婉）
        const browArchV = 0.586 + clamp((absDu - 0.06) / 0.22, 0, 1) * 0.012;
        const browRidge = Math.exp(-Math.pow((rawV - browArchV) / 0.036, 2))
          * (1 - THREE.MathUtils.smoothstep(absDu, 0.26, 0.38));
        pz += browRidge * (isFemale ? 0.0038 : 0.0066);

        // 2) 深邃真实眼眶 + 球面眼球微凸 + 立体上下眼睑缘（彻底告别平面画眼！）
        const eyeDu = absDu - 0.172;
        const eyeDv = rawV - (0.502 + eyeTilt * 0.006 * clamp((absDu - 0.14) / 0.14, -1, 1));
        const eyeSocket = Math.exp(-Math.pow(eyeDu / 0.112, 2) - Math.pow(eyeDv / 0.064, 2));
        pz -= eyeSocket * 0.0072;

        const eyeballDome = Math.exp(-Math.pow(eyeDu / (0.068 * eyeSize), 2) - Math.pow(eyeDv / (0.044 * eyeSize), 2));
        pz += eyeballDome * 0.0044;

        const upLidRidge = Math.exp(-Math.pow(eyeDu / 0.095, 2) - Math.pow((eyeDv - 0.038 * eyeSize) / 0.016, 2));
        const loLidRidge = Math.exp(-Math.pow(eyeDu / 0.085, 2) - Math.pow((eyeDv + 0.032 * eyeSize) / 0.015, 2));
        pz += upLidRidge * 0.0042 + loLidRidge * 0.0022;

        // 3) 立体高颧骨与颧下颊窝（赋予真实东方骨相明暗转折！）
        const cheekbone = Math.exp(-Math.pow((absDu - 0.265) / 0.115, 2) - Math.pow((rawV - 0.395) / 0.072, 2));
        const cheekHollow = Math.exp(-Math.pow((absDu - 0.305) / 0.105, 2) - Math.pow((rawV - 0.275) / 0.075, 2));
        pz += cheekbone * (isFemale ? 0.0044 : 0.0056) - cheekHollow * (isFemale ? 0.0018 : 0.0032);

        // 4) 挺拔高鼻梁、精致鼻尖、鼻翼与微凹鼻孔
        if (absDu < 0.14 && rawV > 0.30 && rawV < 0.56) {
          const noseT = clamp((0.525 - rawV) / 0.175, 0, 1);
          const noseEnv = THREE.MathUtils.smoothstep(rawV, 0.312, 0.348) * (1 - THREE.MathUtils.smoothstep(rawV, 0.510, 0.558));
          const ridgeW = THREE.MathUtils.lerp(0.036, 0.056, noseT);
          const ridgeProf = Math.exp(-Math.pow(absDu / ridgeW, 2.0)) * noseEnv;
          const tipLift = Math.pow(noseT, 1.08) * 0.0175 * noseBridge + Math.exp(-Math.pow((rawV - 0.354) / 0.026, 2)) * 0.0042;
          pz += ridgeProf * (0.0032 + tipLift);

          const alarWing = Math.exp(-Math.pow((absDu - 0.064) / 0.028, 2) - Math.pow((rawV - 0.346) / 0.022, 2));
          const nostrilDip = Math.exp(-Math.pow((absDu - 0.035) / 0.016, 2) - Math.pow((rawV - 0.330) / 0.012, 2));
          pz += alarWing * 0.0052 - nostrilDip * 0.0038;
        }

        // 5) 人中凹槽、饱满 3D 丘比特弓双唇、深口角与颏唇沟
        if (absDu < 0.19 && rawV > 0.15 && rawV < 0.34) {
          const philtrum = Math.exp(-Math.pow(absDu / 0.024, 2) - Math.pow((rawV - 0.296) / 0.024, 2));
          pz -= philtrum * 0.0022;

          const lipSpan = Math.exp(-Math.pow(absDu / 0.125, 2.2));
          const upLip = Math.exp(-Math.pow((rawV - 0.264) / 0.018, 2)) * 0.0054 * lipFullness;
          const loLip = Math.exp(-Math.pow((rawV - 0.228) / 0.021, 2)) * 0.0064 * lipFullness;
          const lipSeam = Math.exp(-Math.pow((rawV - 0.246) / 0.0085, 2)) * 0.0030;
          const mentoFold = Math.exp(-Math.pow((rawV - 0.190) / 0.024, 2)) * 0.0044;
          const cornerDip = Math.exp(-Math.pow((absDu - 0.136) / 0.026, 2) - Math.pow((rawV - 0.246) / 0.018, 2)) * 0.0026;
          pz += lipSpan * (upLip + loLip - lipSeam - mentoFold) - cornerDip;
        }
      }

      positions.push(px, py, pz);

      const frontUvBlend = THREE.MathUtils.smoothstep(cosA, -0.06, 0.24);
      uvs.push(
        atlasMapU(THREE.MathUtils.lerp(0.05, rawU, frontUvBlend)),
        atlasMapV(THREE.MathUtils.lerp(0.50, rawV, frontUvBlend)),
      );

      // 下颌底与眼窝自然微 AO 顶点色（与 512px 贴图相得益彰）
      const underChin = (1 - THREE.MathUtils.smoothstep(hy, 0.028, 0.064)) * 0.10;
      const shade = 1.0 - underChin;
      colors.push(shade, shade * 0.99, shade * 0.98);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }

  const headGeo = new THREE.BufferGeometry();
  headGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  headGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  headGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  headGeo.setIndex(indices);
  headGeo.computeVertexNormals();

  // 保留真实 3D 五官雕琢法线（正面仅微融 5% 消除网格棱，彻底告别旧版 54% 球面法线抹平五官！）
  const pAttr = headGeo.attributes.position;
  const nAttr = headGeo.attributes.normal;
  const vGeo = new THREE.Vector3();
  const vSph = new THREE.Vector3();
  for (let i = 0; i < pAttr.count; i++) {
    const px = pAttr.getX(i), py = pAttr.getY(i), pz = pAttr.getZ(i);
    vGeo.set(nAttr.getX(i), nAttr.getY(i), nAttr.getZ(i));
    vSph.set(px / baseRx, (py - cy) / baseRy, (pz - cz) / baseRz).normalize();
    const isFrontFace = pz > 0.032;
    vGeo.lerp(vSph, isFrontFace ? 0.05 : 0.22).normalize();
    nAttr.setXYZ(i, vGeo.x, vGeo.y, vGeo.z);
  }
  nAttr.needsUpdate = true;

  // 解剖学精雕圆润双耳（连续平滑耳甲微凹 + 柔和耳垂贴颅收拢，零锯齿尖耳！）与自然斜肌颈项
  const makeEar = side => {
    const g = new THREE.SphereGeometry(1, 14, 12);
    const ep = g.attributes.position;
    for (let i = 0; i < ep.count; i++) {
      let ex = ep.getX(i), ey = ep.getY(i), ez = ep.getZ(i);
      const lobe = THREE.MathUtils.lerp(0.76, 1.0, THREE.MathUtils.smoothstep(ey, -0.85, 0.15));
      const conchaMask = THREE.MathUtils.smoothstep(side * ex, 0.10, 0.65)
        * (1 - THREE.MathUtils.smoothstep(Math.abs(ey), 0.22, 0.68))
        * THREE.MathUtils.smoothstep(ez, -0.35, 0.45);
      const concha = -0.26 * conchaMask;
      ep.setXYZ(i, (ex + side * concha) * 0.0115, ey * 0.028, ez * 0.019 * lobe);
    }
    g.computeVertexNormals();
    g.rotateY(side * 0.16);
    g.rotateZ(-side * 0.06);
    g.translate(side * baseRx * 0.92, cy - 0.006, cz - 0.015);
    return g;
  };
  const neckGeo = (() => {
    // 向上深插下颌底 (+0.048)、向下深插胸领 (-0.135)，配颌下自然投影过渡，彻底杜绝头颈缝隙与浮空颈环！
    const rings = [
      { y: cy - baseRy - 0.132, z: cz - 0.010, rx: isFemale ? 0.058 : 0.068, rz: isFemale ? 0.054 : 0.062 },
      { y: cy - baseRy - 0.062, z: cz - 0.008, rx: isFemale ? 0.045 : 0.053, rz: isFemale ? 0.046 : 0.054 },
      { y: cy - baseRy - 0.006, z: cz - 0.006, rx: isFemale ? 0.044 : 0.052, rz: isFemale ? 0.045 : 0.053 },
      { y: cy - baseRy + 0.048, z: cz - 0.002, rx: isFemale ? 0.050 : 0.058, rz: isFemale ? 0.052 : 0.060 },
    ];
    const seg = IS_BROWSER ? 16 : 8;
    const nPos = [], nIdx = [];
    for (let r = 0; r < rings.length; r++) {
      const rg = rings[r];
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU;
        nPos.push(Math.sin(a) * rg.rx, rg.y, rg.z + Math.cos(a) * rg.rz);
      }
    }
    for (let r = 0; r < rings.length - 1; r++) {
      for (let s = 0; s < seg; s++) {
        const a = r * (seg + 1) + s, b = a + seg + 1;
        nIdx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(nPos, 3));
    g.setIndex(nIdx);
    g.computeVertexNormals();
    return g;
  })();

  const ensureIndexed = geo => {
    if (!geo.index) {
      const cnt = geo.attributes.position.count;
      const idx = cnt > 65535 ? new Uint32Array(cnt) : new Uint16Array(cnt);
      for (let i = 0; i < cnt; i++) idx[i] = i;
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
    }
    return geo;
  };

  const skinAddons = [makeEar(-1), makeEar(1), neckGeo].map((g, gIdx) => {
    const idxG = ensureIndexed(g);
    const cnt = idxG.attributes.position.count;
    const u = new Float32Array(cnt * 2);
    const col = new Float32Array(cnt * 3);
    const isNeck = gIdx === 2;
    for (let i = 0; i < cnt; i++) {
      u[i * 2] = atlasMapU(0.24);
      u[i * 2 + 1] = atlasMapV(0.36);
      const py = idxG.attributes.position.getY(i);
      const pz = idxG.attributes.position.getZ(i);
      let s = 0.90;
      if (isNeck) {
        // 下巴底强阴暗 AO (0.58) -> 中颈 (0.82) -> 领口微暗 (0.74)，真实自然衔接！
        const topNearJaw = THREE.MathUtils.smoothstep(py, cy - baseRy - 0.042, cy - baseRy + 0.015);
        const frontUnderChin = pz > 0 ? 0.14 : 0.04;
        s = 0.84 - topNearJaw * (0.18 + frontUnderChin);
      }
      col[i * 3] = s; col[i * 3 + 1] = s * 0.95; col[i * 3 + 2] = s * 0.92;
    }
    idxG.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    idxG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return idxG;
  });

  ensureIndexed(headGeo);
  const merged = mergeGeometries([headGeo, ...skinAddons], false);
  headGeo.dispose();
  skinAddons.forEach(g => g.dispose());
  headGeoCache.set(qKey, merged);
  return merged;
}

// ============================================================================
// 4. 高精几何基元工具（带规范 UV 与柔滑顶点着色，适配丝绸/山文甲 PBR 凹凸贴图！）
// ============================================================================
function prepPart(rawGeo, colorHex, shadeFn = null, uvScale = 2.6) {
  const g = rawGeo;
  if (!g.index) {
    const cnt = g.attributes.position.count;
    const idx = cnt > 65535 ? new Uint32Array(cnt) : new Uint16Array(cnt);
    for (let i = 0; i < cnt; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  const pos = g.attributes.position;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ang = Math.atan2(x, z);
      uvs[i * 2] = (ang / TAU + 0.5) * uvScale;
      uvs[i * 2 + 1] = y * uvScale;
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  }
  const c = new THREE.Color(colorHex);
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = shadeFn ? shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i)) : 1.0;
    cols[i * 3] = clamp(c.r * s, 0, 1);
    cols[i * 3 + 1] = clamp(c.g * s, 0, 1);
    cols[i * 3 + 2] = clamp(c.b * s, 0, 1);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
}

function mergeParts(parts) {
  if (!parts || parts.length === 0) return null;
  const clean = parts.filter(Boolean);
  if (clean.length === 0) return null;
  const merged = mergeGeometries(clean, false);
  for (const g of clean) g.dispose();
  return merged;
}

function loftBody(rings, radialSeg = 18, colorHex = 0x556666, shadeFn = null, arcRange = null) {
  const seg = IS_BROWSER ? radialSeg : Math.max(8, Math.round(radialSeg * 0.55));
  const a0 = arcRange ? arcRange[0] : 0;
  const a1 = arcRange ? arcRange[1] : TAU;
  const closed = !arcRange;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const cx = ring.x ?? 0;
    const cz = ring.z ?? 0;
    const rx = ring.rx ?? 0.14;
    const rzF = ring.rzFront ?? ring.rz ?? rx;
    const rzB = ring.rzBack ?? ring.rz ?? rx;
    const pleat = ring.pleat ?? 0;
    const pFreq = ring.pleatFreq ?? 8;
    const pPhase = ring.pleatPhase ?? 0;
    const vCoord = r / Math.max(1, rings.length - 1);

    for (let s = 0; s <= seg; s++) {
      const u = s / seg;
      const ang = a0 + (a1 - a0) * u;
      const sa = Math.sin(ang);
      const ca = Math.cos(ang);
      const wave = pleat ? (1 + pleat * Math.sin(ang * pFreq + pPhase)) : 1;
      const rz = ca >= 0 ? rzF : rzB;
      positions.push(cx + sa * rx * wave, ring.y, cz + ca * rz * wave);
      uvs.push(u * 2.2, vCoord * 1.8);
    }
  }
  const stride = seg + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * stride + s;
      const b = a + stride;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  if (closed) {
    // 焊接闭合缝处法线，彻底消除竖向接缝阴影！
    const nAttr = geo.attributes.normal;
    for (let r = 0; r < rings.length; r++) {
      const i0 = r * stride;
      const i1 = r * stride + seg;
      const nx = (nAttr.getX(i0) + nAttr.getX(i1)) * 0.5;
      const ny = (nAttr.getY(i0) + nAttr.getY(i1)) * 0.5;
      const nz = (nAttr.getZ(i0) + nAttr.getZ(i1)) * 0.5;
      const l = Math.hypot(nx, ny, nz) || 1;
      nAttr.setXYZ(i0, nx / l, ny / l, nz / l);
      nAttr.setXYZ(i1, nx / l, ny / l, nz / l);
    }
  }
  return prepPart(geo, colorHex, shadeFn);
}

function tubePart(pts, radii, radialSeg = 8, tubularSeg = 10, colorHex = 0x554433, shadeFn = null, aspect = 1.0) {
  const segR = IS_BROWSER ? radialSeg : Math.max(5, Math.round(radialSeg * 0.6));
  const segT = IS_BROWSER ? tubularSeg : Math.max(4, Math.round(tubularSeg * 0.6));
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  const frames = curve.computeFrenetFrames(segT, false);
  const positions = [];
  const uvs = [];
  const indices = [];
  const pt = new THREE.Vector3();

  for (let i = 0; i <= segT; i++) {
    const t = i / segT;
    curve.getPointAt(t, pt);
    const rf = t * (radii.length - 1);
    const i0 = Math.min(radii.length - 2, Math.floor(rf));
    const rad = THREE.MathUtils.lerp(radii[i0], radii[i0 + 1], rf - i0);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= segR; j++) {
      const ang = (j / segR) * TAU;
      const ca = Math.cos(ang) * rad;
      const sa = Math.sin(ang) * rad * aspect;
      positions.push(
        pt.x + N.x * ca + B.x * sa,
        pt.y + N.y * ca + B.y * sa,
        pt.z + N.z * ca + B.z * sa,
      );
      uvs.push(j / segR, t * 2.0);
    }
  }
  const stride = segR + 1;
  for (let i = 0; i < segT; i++) {
    for (let j = 0; j < segR; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return prepPart(geo, colorHex, shadeFn);
}

function spherePart(radii, pos, colorHex, seg = 12, rot = null, shadeFn = null) {
  const s = IS_BROWSER ? seg : Math.max(6, Math.round(seg * 0.6));
  const g = new THREE.SphereGeometry(1, s, Math.max(6, Math.round(s * 0.78)));
  g.scale(radii[0], radii[1], radii[2]);
  if (rot) {
    if (rot[0]) g.rotateX(rot[0]);
    if (rot[1]) g.rotateY(rot[1]);
    if (rot[2]) g.rotateZ(rot[2]);
  }
  g.translate(pos[0], pos[1], pos[2]);
  return prepPart(g, colorHex, shadeFn);
}

function boxPart(dims, pos, colorHex, rot = null) {
  const g = new THREE.BoxGeometry(dims[0], dims[1], dims[2]);
  if (rot) {
    if (rot[0]) g.rotateX(rot[0]);
    if (rot[1]) g.rotateY(rot[1]);
    if (rot[2]) g.rotateZ(rot[2]);
  }
  g.translate(pos[0], pos[1], pos[2]);
  return prepPart(g, colorHex);
}

function buildHandParts(origin, side, skinHex = 0xd8b290) {
  const [ox, oy, oz] = origin;
  return [
    spherePart([0.026, 0.036, 0.018], [ox, oy - 0.018, oz + 0.004], skinHex, 10),
    tubePart(
      [[ox, oy - 0.032, oz + 0.006], [ox, oy - 0.068, oz + 0.016], [ox - side * 0.008, oy - 0.086, oz + 0.008]],
      [0.020, 0.017, 0.011],
      8, 6, skinHex, null, 0.56,
    ),
    tubePart(
      [[ox - side * 0.018, oy - 0.015, oz + 0.010], [ox - side * 0.030, oy - 0.044, oz + 0.025]],
      [0.009, 0.006],
      6, 5, skinHex,
    ),
  ];
}

function buildCurvedHelmetDome(radius, height, colorHex, seg = 22) {
  const rings = [];
  const steps = 6;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = radius * Math.pow(1 - t, 0.72) + 0.008;
    const y = Math.pow(t, 0.85) * height;
    rings.push({ y, rx: r, rz: r * 1.03 });
  }
  return loftBody(rings, seg, colorHex, (x, y) => 0.84 + 0.24 * (y / Math.max(0.05, height)));
}

// ============================================================================
// 5. 参数规范化：根据角色/性别/年龄/身高/体型/面相/服饰生成完整配置
// ============================================================================
const BUILD_PRESETS = {
  slender:  { shoulder: 0.90, chest: 0.88, waist: 0.84, hip: 0.90, limb: 0.88 },
  average:  { shoulder: 1.00, chest: 1.00, waist: 1.00, hip: 1.00, limb: 1.00 },
  athletic: { shoulder: 1.12, chest: 1.08, waist: 0.96, hip: 1.02, limb: 1.06 },
  broad:    { shoulder: 1.18, chest: 1.16, waist: 1.12, hip: 1.10, limb: 1.12 },
};

export function normalizeSongHumanParams(opts = {}) {
  const role = opts.role || 'villager';
  const seed = Number.isFinite(opts.seed) ? opts.seed : 0;
  const h1 = seededHash(seed, 1);
  const h2 = seededHash(seed, 2);
  const h3 = seededHash(seed, 3);
  const h4 = seededHash(seed, 4);

  const isSoldier = role === 'soldier' || role === 'imperialGuard';
  const isImperial = role === 'imperialGuard' || opts.armorStyle === 'imperial';
  const isBailiff = role === 'bailiff';
  const isOfficial = role === 'official' || role === 'emperor';
  const isEmperor = role === 'emperor';
  const isEmpress = role === 'empress';
  const isTaoist = role === 'taoist';
  const isMonk = role === 'monk';
  const isScholar = role === 'scholar';
  const isLady = role === 'lady' || isEmpress;
  const isWoman = opts.gender === 'female' || role === 'washer' || isLady;
  const isKiteFlier = role === 'kiteFlier' || Boolean(opts.kiteReel);
  const isChild = (opts.scale != null && opts.scale < 0.86) || opts.age === 'child';

  const gender = opts.gender || (isWoman ? 'female' : 'male');
  const age = opts.age || (
    isChild ? 'youth'
    : (isTaoist || role === 'fisherman' || (isScholar && h1 > 0.65) || (isOfficial && h1 > 0.55)) ? 'elder'
    : (isSoldier && h1 > 0.52) ? 'adult'
    : (isLady || isKiteFlier) ? 'youth'
    : 'adult'
  );

  // 真实世界身高 -> 统一换算到场景骨架比例（基础标准模型高 1.66m）
  const defaultHeight = isChild ? 1.20
    : isWoman ? (1.60 + h1 * 0.08)
    : isSoldier ? (1.76 + h1 * 0.09)
    : isOfficial ? (1.72 + h1 * 0.07)
    : (1.68 + h1 * 0.09);
  const height = Number.isFinite(opts.height) ? clamp(opts.height, 1.05, 2.05) : defaultHeight;
  const baseScale = opts.scale != null ? opts.scale : (height / 1.66);

  const buildKey = typeof opts.build === 'string'
    ? opts.build
    : (isWoman ? 'slender' : isSoldier ? 'athletic' : isOfficial ? 'average' : (h2 > 0.72 ? 'broad' : 'average'));
  const buildDims = typeof opts.build === 'object'
    ? { ...BUILD_PRESETS.average, ...opts.build }
    : (BUILD_PRESETS[buildKey] || BUILD_PRESETS.average);

  // 面相预设与骨相微调参数（让同屏每个人五官脸型均有自然个体差异！）
  const facePreset = opts.face?.preset || (
    isChild ? 'youth_child'
    : isEmpress || isLady ? 'lady_noble'
    : isWoman ? 'lady_folk'
    : isMonk ? 'monk_calm'
    : (age === 'elder' && (isTaoist || isScholar || isOfficial)) ? 'elder_sage'
    : isOfficial ? 'official_mature'
    : isScholar ? 'scholar_young'
    : isSoldier ? (h1 > 0.48 ? 'guard_veteran' : 'guard_young')
    : 'villager_tan'
  );

  const face = {
    preset: facePreset,
    jawWidth: opts.face?.jawWidth ?? (isWoman ? 0.85 : isSoldier ? (1.06 + (h2 - 0.5) * 0.16) : (0.96 + (h2 - 0.5) * 0.16)),
    cheekFullness: opts.face?.cheekFullness ?? (0.95 + (h3 - 0.5) * 0.16),
    faceLength: opts.face?.faceLength ?? (0.98 + (h4 - 0.5) * 0.10),
    noseBridge: opts.face?.noseBridge ?? (0.98 + h2 * 0.18),
    chinTaper: opts.face?.chinTaper ?? (isWoman ? 1.08 : 0.94 + h3 * 0.16),
    eyeSize: opts.face?.eyeSize ?? (isWoman || isChild ? 1.08 : 1.02 + (h3 - 0.5) * 0.12),
    eyeTilt: opts.face?.eyeTilt ?? (isWoman ? 0.45 : isSoldier ? 0.35 : 0.22),
    lipFullness: opts.face?.lipFullness ?? (isWoman ? 1.08 : 0.98 + (h4 - 0.5) * 0.12),
    beard: opts.face?.beard ?? (!isChild && !isWoman && !isMonk && (
      isTaoist || role === 'fisherman' || isEmperor || (isScholar && h1 > 0.62) || (isOfficial && h1 > 0.45)
    )),
  };

  const palette = isEmpress ? [courtRobes.empress]
    : isEmperor ? [courtRobes.emperor]
    : isWoman ? SONG_WOMAN_PALETTE
    : isTaoist ? SONG_TAOIST_PALETTE
    : isMonk ? SONG_MONK_PALETTE
    : isSoldier ? [0x8e2b22, 0x7e251e, 0x993227]
    : isBailiff ? [0x262d34, 0x222830]
    : isOfficial ? [0x6e2832, 0x8e2e2a, 0x2c4f49, 0x354962]
    : isKiteFlier ? SONG_YOUTH_PALETTE
    : SONG_ROBE_PALETTE;

  const robeColor = opts.color ?? opts.robeColor ?? opts.robeHex
    ?? palette[Math.abs(Math.round(seed * 17 + 5)) % palette.length];
  const skirtColor = opts.skirtColor ?? SONG_ROBE_PALETTE[(Math.abs(Math.round(seed * 11)) + 2) % SONG_ROBE_PALETTE.length];

  const hat = opts.hat ?? (role === 'traveler' || role === 'fisherman' || role === 'rafter' || role === 'farmer');
  const headgear = opts.headgear || (
    isEmpress ? 'phoenixCrown'
    : isImperial ? 'imperialHelmet'
    : isSoldier ? 'soldierHelmet'
    : isOfficial ? 'officialFutou'
    : isBailiff ? 'bailiffFutou'
    : isMonk ? 'shaved'
    : hat ? 'strawHat'
    : (isKiteFlier && isChild) ? 'childBuns'
    : isTaoist ? 'taoistCrown'
    : isScholar ? 'dongpo'
    : isWoman ? 'womanBun'
    : (Math.abs(Math.round(seed * 7)) % 2 === 0 ? 'clothWrap' : 'topknot')
  );

  const armorStyle = opts.armorStyle || (isImperial ? 'imperial' : isSoldier ? 'shanwen' : 'none');

  return {
    role,
    seed,
    gender,
    age,
    height,
    scale: baseScale,
    build: buildDims,
    face,
    robeColor,
    skirtColor,
    headgear,
    armorStyle,
    hat,
    carrying: Boolean(opts.carrying) && !isKiteFlier && !isTaoist && !isMonk && !isSoldier && !isBailiff && !isScholar && !isOfficial && !isWoman && !opts.rod,
    kiteReel: isKiteFlier,
    rod: Boolean(opts.rod) || role === 'fisherman',
    cape: Boolean(opts.cape) || Boolean(opts.strawCape) || role === 'fisherman' || role === 'rafter',
    seated: Boolean(opts.seated),
    withWeapon: opts.withWeapon !== false,
  };
}

// ============================================================================
// 6. 精雕发冠与宋代冠帽部件（与 3A 解剖学头骨严丝合缝，零浮空零穿面！）
// ============================================================================
function buildHeadgearAndHairParts(params, headY, { clothParts, armorParts, metalParts }) {
  const { headgear, face, gender, role } = params;
  const hairInk = face.preset === 'elder_sage' ? 0x5c5b58 : 0x1d1a18;
  const isFemale = gender === 'female';
  const baseY = headY; // 头心 y = 1.505 + hipDrop

  // 1) 贴合颅骨与后颈弧度的乌发发套（后收于耳后、枕骨自然贴颈，彻底告别脸侧垂挂黑色硬板！）
  if (headgear !== 'shaved') {
    const isHelmeted = headgear === 'soldierHelmet' || headgear === 'imperialHelmet';
    const hairArc = isHelmeted ? [1.24, TAU - 1.24] : [1.08, TAU - 1.08];
    clothParts.push(
      loftBody(
        [
          { y: baseY - 0.058, z: -0.028, rx: isFemale ? 0.060 : 0.066, rzFront: 0.024, rzBack: 0.082 },
          { y: baseY - 0.012, z: -0.018, rx: isFemale ? 0.072 : 0.078, rzFront: 0.052, rzBack: 0.098 },
          { y: baseY + 0.048, z: -0.008, rx: isFemale ? 0.078 : 0.083, rzFront: 0.084, rzBack: 0.102 },
          { y: baseY + 0.088, z: -0.005, rx: isFemale ? 0.071 : 0.076, rzFront: 0.086, rzBack: 0.092 },
          { y: baseY + 0.114, z: -0.006, rx: isFemale ? 0.044 : 0.048, rzFront: 0.052, rzBack: 0.054 },
        ],
        20,
        hairInk,
        (x, y) => 0.84 + 0.20 * ((y - (baseY - 0.058)) / 0.175),
        hairArc,
      ),
    );
    // 顶部饱满圆润发顶（微微靠后贴合发际线弧度，杜绝额前生硬黑块！）
    clothParts.push(spherePart([isFemale ? 0.074 : 0.079, 0.042, 0.089], [0, baseY + 0.084, -0.008], hairInk, 16));
  }

  // 2) 长髯 / 三绺须（道长/高士/官员/老渔翁）
  if (face.beard) {
    const beardCol = face.preset === 'elder_sage' ? 0xcac6bc : 0x26221f;
    clothParts.push(
      tubePart(
        [[0, baseY - 0.076, 0.082], [0, baseY - 0.145, 0.092], [0, baseY - 0.215, 0.084]],
        [0.024, 0.020, 0.006],
        7, 8, beardCol, null, 0.55,
      ),
    );
    for (const side of [-1, 1]) {
      clothParts.push(
        tubePart(
          [[side * 0.012, baseY - 0.048, 0.094], [side * 0.042, baseY - 0.068, 0.088], [side * 0.054, baseY - 0.102, 0.078]],
          [0.009, 0.007, 0.003],
          5, 6, beardCol,
        ),
      );
    }
  }

  // 3) 各类正宗北宋冠帽与盔甲头盔
  if (headgear === 'soldierHelmet' || headgear === 'imperialHelmet') {
    const isImp = headgear === 'imperialHelmet';
    const domeCol = isImp ? 0xcaa03d : 0x3b4249;
    const domeTarget = isImp ? metalParts : armorParts;
    // 精雕弧面宋式「铁笠盔 / 鎏金兜鍪」（光滑 22 瓣双曲弧面 + 8 条鎏金盔骨 + 宽卷檐 + 鎏金宝顶 + 朱红飘逸盔缨！）
    const dome = buildCurvedHelmetDome(isImp ? 0.228 : 0.218, 0.128, domeCol, 22);
    dome.translate(0, baseY + 0.072, 0.002);
    domeTarget.push(dome);
    // 盔檐包边铜圈
    const rim = new THREE.TorusGeometry(isImp ? 0.228 : 0.218, 0.010, 6, 22);
    rim.rotateX(Math.PI * 0.5);
    rim.translate(0, baseY + 0.072, 0.002);
    metalParts.push(prepPart(rim, isImp ? 0xe5be52 : 0xb28a3e));
    // 8 条放射盔脊骨棱
    for (let r = 0; r < 8; r++) {
      const ang = (r / 8) * TAU;
      metalParts.push(
        tubePart(
          [[Math.sin(ang) * 0.215, baseY + 0.076, Math.cos(ang) * 0.22], [Math.sin(ang) * 0.025, baseY + 0.198, Math.cos(ang) * 0.025]],
          [0.006, 0.005],
          4, 4, isImp ? 0xebd06c : 0x9c7b38,
        ),
      );
    }
    // 鎏金盔顶宝刹与分层朱红马尾盔缨
    metalParts.push(spherePart([0.022, 0.026, 0.022], [0, baseY + 0.206, 0.002], 0xd9ad42, 10));
    clothParts.push(
      loftBody(
        [
          { y: baseY + 0.202, z: 0.002, rx: 0.016, rz: 0.016 },
          { y: baseY + 0.236, z: 0.002, rx: 0.044, rz: 0.044, pleat: 0.12, pleatFreq: 10 },
          { y: baseY + 0.268, z: 0.002, rx: 0.026, rz: 0.026 },
        ],
        12,
        0xb8241c,
      ),
    );
    // 顿项护颈铁甲帘（24 段光滑曲面后收于耳后 [0.96..TAU-0.96]，柔和包覆颈后并完整展现英武颧颊！）
    armorParts.push(
      loftBody(
        [
          { y: baseY - 0.068, z: -0.018, rx: 0.128, rzFront: 0.076, rzBack: 0.134, pleat: 0.016, pleatFreq: 14 },
          { y: baseY + 0.006, z: -0.014, rx: 0.110, rzFront: 0.075, rzBack: 0.115 },
          { y: baseY + 0.074, z: -0.006, rx: 0.098, rzFront: 0.080, rzBack: 0.102 },
        ],
        24,
        isImp ? 0x8e241d : 0x4b5158,
        null,
        [0.96, TAU - 0.96],
      ),
    );
    // 顿项底缘鎏金包边
    metalParts.push(
      loftBody(
        [
          { y: baseY - 0.074, z: -0.018, rx: 0.130, rzFront: 0.078, rzBack: 0.136 },
          { y: baseY - 0.062, z: -0.017, rx: 0.127, rzFront: 0.076, rzBack: 0.132 },
        ],
        22,
        isImp ? 0xe5be52 : 0xb28a3e,
        null,
        [0.96, TAU - 0.96],
      ),
    );
    // 弧面鎏金额前眉庇（贴合前额发际弧度，稳居剑眉上方，完整展现英气眉眼！）
    metalParts.push(
      loftBody(
        [
          { y: baseY + 0.064, z: 0.006, rx: 0.088, rzFront: 0.104, rzBack: 0.085 },
          { y: baseY + 0.082, z: 0.004, rx: 0.086, rzFront: 0.098, rzBack: 0.085 },
        ],
        14,
        isImp ? 0xe5be52 : 0xb08a3e,
        null,
        [-0.74, 0.74],
      ),
    );
    if (isImp) {
      for (const side of [-1, 1]) {
        metalParts.push(boxPart([0.055, 0.048, 0.014], [side * 0.112, baseY + 0.130, -0.006], 0xe2b84a, [0, side * 0.2, -side * 0.35]));
      }
    }
  } else if (headgear === 'officialFutou' || headgear === 'bailiffFutou' || headgear === 'emperorCrown') {
    const isLong = headgear === 'officialFutou' || headgear === 'emperorCrown';
    clothParts.push(
      loftBody(
        [
          { y: baseY + 0.044, z: -0.004, rx: 0.094, rzFront: 0.092, rzBack: 0.102 },
          { y: baseY + 0.108, z: -0.008, rx: 0.092, rzFront: 0.088, rzBack: 0.100 },
        ],
        16,
        0x1d2025,
      ),
    );
    clothParts.push(boxPart([0.146, 0.092, 0.132], [0, baseY + 0.132, -0.016], 0x181b20, [-0.05, 0, 0]));
    for (const side of [-1, 1]) {
      clothParts.push(
        boxPart(
          [isLong ? 0.38 : 0.22, 0.022, 0.012],
          [side * (isLong ? 0.25 : 0.16), baseY + 0.116, -0.032],
          0x1f2329,
        ),
      );
    }
    if (headgear === 'emperorCrown') {
      metalParts.push(boxPart([0.095, 0.055, 0.022], [0, baseY + 0.142, 0.052], 0xe8be4a));
    }
  } else if (headgear === 'phoenixCrown') {
    // 宋制皇后九龙花钗凤冠（翠锦冠体 + 鎏金博鬓双翼 + 顶立金凤！）
    clothParts.push(
      loftBody(
        [
          { y: baseY + 0.048, z: -0.008, rx: 0.098, rzFront: 0.096, rzBack: 0.108 },
          { y: baseY + 0.142, z: -0.010, rx: 0.122, rzFront: 0.110, rzBack: 0.124 },
          { y: baseY + 0.195, z: -0.012, rx: 0.095, rzFront: 0.090, rzBack: 0.098 },
        ],
        18,
        0x266c5c,
      ),
    );
    metalParts.push(boxPart([0.28, 0.045, 0.06], [0, baseY + 0.145, 0.02], 0xe8be4a));
    metalParts.push(spherePart([0.038, 0.048, 0.042], [0, baseY + 0.222, 0.032], 0xf0c954, 10));
  } else if (headgear === 'taoistCrown' || headgear === 'dongpo') {
    const capCol = headgear === 'taoistCrown' ? 0x22303c : 0x262a2e;
    clothParts.push(
      loftBody(
        [
          { y: baseY + 0.055, z: -0.006, rx: 0.090, rzFront: 0.088, rzBack: 0.096 },
          { y: baseY + 0.155, z: -0.010, rx: 0.072, rzFront: 0.070, rzBack: 0.078 },
        ],
        16,
        capCol,
      ),
    );
    if (headgear === 'taoistCrown') {
      metalParts.push(tubePart([[-0.090, baseY + 0.132, -0.010], [0.090, baseY + 0.132, -0.010]], [0.007, 0.007], 6, 4, 0x8cc2ad));
    }
  } else if (headgear === 'womanBun') {
    // 宋代仕女高髻 + 珠花玉簪 + 贴颅弯弧柔美蝉翼鬓（严丝合缝包裹颞部并渐细收于耳际，彻底告别直垂门帘黑条！）
    clothParts.push(spherePart([0.062, 0.056, 0.064], [0, baseY + 0.128, -0.018], hairInk, 16));
    clothParts.push(spherePart([0.044, 0.038, 0.044], [0, baseY + 0.084, -0.076], hairInk, 12));
    // 两侧温婉蓬松弧形发包（蝉翼轻鬓，紧贴颞部曲线向耳后弧收）
    for (const side of [-1, 1]) {
      clothParts.push(
        spherePart([0.022, 0.040, 0.056], [side * 0.066, baseY + 0.062, -0.008], hairInk, 12, [0.18, side * 0.12, -side * 0.22]),
        tubePart(
          [
            [side * 0.054, baseY + 0.076, 0.046],
            [side * 0.072, baseY + 0.040, 0.020],
            [side * 0.074, baseY - 0.004, -0.006],
            [side * 0.064, baseY - 0.038, -0.020],
          ],
          [0.0095, 0.009, 0.0065, 0.003],
          8, 10, hairInk,
        ),
      );
    }
    metalParts.push(tubePart([[-0.086, baseY + 0.126, -0.018], [0.086, baseY + 0.132, -0.018]], [0.005, 0.005], 6, 4, 0xdfb860));
    metalParts.push(spherePart([0.015, 0.015, 0.012], [0.046, baseY + 0.114, 0.025], 0xe8d9bc, 10));
  } else if (headgear === 'childBuns') {
    for (const sx of [-0.068, 0.068]) {
      clothParts.push(spherePart([0.032, 0.036, 0.032], [sx, baseY + 0.128, -0.01], hairInk, 9));
      clothParts.push(spherePart([0.024, 0.012, 0.024], [sx, baseY + 0.098, -0.01], 0xc2382a, 8));
    }
  } else if (headgear === 'strawHat') {
    const dome = buildCurvedHelmetDome(0.285, 0.135, 0xc4ad72, 22);
    dome.translate(0, baseY + 0.056, 0.002);
    clothParts.push(dome);
    clothParts.push(
      tubePart(
        [[-0.086, baseY + 0.055, 0.012], [-0.072, baseY - 0.042, 0.044], [0, baseY - 0.092, 0.062], [0.072, baseY - 0.042, 0.044], [0.086, baseY + 0.055, 0.012]],
        [0.003, 0.003],
        4, 10, 0x5c4a30,
      ),
    );
  } else if (headgear === 'clothWrap') {
    clothParts.push(
      loftBody(
        [
          { y: baseY + 0.048, z: -0.004, rx: 0.090, rzFront: 0.088, rzBack: 0.096 },
          { y: baseY + 0.112, z: -0.008, rx: 0.084, rzFront: 0.080, rzBack: 0.090 },
        ],
        16,
        role === 'taoist' ? 0x2a3f4c : 0x455a60,
      ),
    );
  } else if (headgear !== 'shaved') {
    clothParts.push(spherePart([0.044, 0.052, 0.044], [0, baseY + 0.124, -0.016], hairInk, 10));
    metalParts.push(tubePart([[-0.066, baseY + 0.122, -0.016], [0.066, baseY + 0.124, -0.016]], [0.0045, 0.0045], 5, 4, 0x8a6d42));
  }
}

// ============================================================================
// 7. 宋代写实身躯、山文铁甲禁军与百官士女衣袍部件构建
// ============================================================================
function buildUpperBodyAndArmorParts(params, hipDrop, { clothParts, armorParts, metalParts }) {
  const { role, build, robeColor, armorStyle, gender } = params;
  const isFemale = gender === 'female';
  const isArmored = armorStyle !== 'none';
  const isImp = armorStyle === 'imperial';
  const isTaoist = role === 'taoist';
  const isMonk = role === 'monk';
  const isBailiff = role === 'bailiff';
  const isScholar = role === 'scholar';
  const isOfficial = role === 'official' || role === 'emperor';
  const isLongRobe = isScholar || isTaoist || isMonk || isBailiff || isOfficial;

  const sh = build.shoulder * (isFemale ? 0.88 : 1.0);
  const ch = build.chest * (isFemale ? 0.90 : 1.0);
  const wa = build.waist * (isFemale ? 0.84 : 1.0);
  const hp = build.hip * (isFemale ? 1.04 : 1.0);

  // 1) 解剖学流线中衣与外袍上身（地道北宋温婉溜肩/宽肩自然廓形，精准采样胸廓曲面让交领永不埋胸或悬空！）
  const tunicHex = isMonk ? 0x676359 : robeColor;
  const torsoRings = [
    { y: 0.86 + hipDrop, rx: 0.148 * wa, rzFront: 0.118 * wa, rzBack: 0.116 * wa },
    { y: 1.02 + hipDrop, rx: 0.168 * ch, rzFront: 0.132 * ch, rzBack: 0.128 * ch },
    { y: 1.18 + hipDrop, rx: 0.194 * sh, rzFront: 0.138 * ch, rzBack: 0.134 * ch },
    { y: 1.275 + hipDrop, rx: 0.198 * sh, rzFront: 0.126 * ch, rzBack: 0.124 * ch },
    { y: 1.328 + hipDrop, rx: 0.160 * sh, rzFront: Math.max(0.088, 0.110 * ch), rzBack: Math.max(0.088, 0.108 * ch) },
    { y: 1.362 + hipDrop, rx: 0.104 * sh, rzFront: 0.086, rzBack: 0.086 },
    { y: 1.378 + hipDrop, rx: 0.080, rzFront: 0.078, rzBack: 0.078 },
  ];
  const sampleTorsoFrontZ = (x, y) => {
    for (let i = 0; i < torsoRings.length - 1; i++) {
      const a = torsoRings[i], b = torsoRings[i + 1];
      if (y >= a.y - 0.002 && y <= b.y + 0.002) {
        const t = clamp((y - a.y) / Math.max(1e-5, b.y - a.y), 0, 1);
        const rx = THREE.MathUtils.lerp(a.rx, b.rx, t);
        const rz = THREE.MathUtils.lerp(a.rzFront, b.rzFront, t);
        const ratio = clamp(x / Math.max(0.01, rx), -0.96, 0.96);
        return rz * Math.sqrt(Math.max(0.04, 1 - ratio * ratio));
      }
    }
    return 0.082;
  };
  clothParts.push(
    loftBody(
      torsoRings,
      24,
      tunicHex,
      (x, y) => 0.88 + 0.14 * ((y - (0.86 + hipDrop)) / 0.52),
    ),
  );

  // 2) 非铠甲角色：无穿插双层「中单白领 + 严格贴合胸廓交领右衽」+ 垂坠飘带
  if (!isArmored) {
    const trimHex = isTaoist ? 0xd9d4c5
      : isBailiff ? 0xa82e24
      : isMonk ? 0xc28a38
      : isOfficial ? 0xd4ad4c
      : isScholar ? 0x26353b
      : new THREE.Color(tunicHex).multiplyScalar(0.70).getHex();
    // 洁净立体的丝绢中衣内领（严格居外袍领口内侧 1.4cm 处垂直升起，零交叉零锯齿！）
    clothParts.push(
      loftBody(
        [
          { y: 1.345 + hipDrop, rx: 0.066, rzFront: 0.066, rzBack: 0.065 },
          { y: 1.385 + hipDrop, rx: 0.062, rzFront: 0.062, rzBack: 0.062 },
          { y: 1.416 + hipDrop, rx: 0.058, rzFront: 0.058, rzBack: 0.059 },
        ],
        20,
        0xeee7d8,
      ),
    );
    // 环绕外袍领缘的整洁深色滚边领圈（完美收口，绝无上方露头短棍！）
    clothParts.push(
      loftBody(
        [
          { y: 1.368 + hipDrop, rx: 0.088, rzFront: 0.084, rzBack: 0.084 },
          { y: 1.384 + hipDrop, rx: 0.078, rzFront: 0.076, rzBack: 0.077 },
        ],
        20,
        trimHex,
      ),
    );
    // 数学精准贴胸「交领右衽」滚边（按 sampleTorsoFrontZ 实时解算表面 Z + 4.5mm，任何男女体型/瘦胖参数绝不断裂埋胸！）
    const lapelPt = (x, yOff, proud = 0.0045) => {
      const y = yOff + hipDrop;
      return [x, y, sampleTorsoFrontZ(x, y) + proud];
    };
    clothParts.push(
      tubePart(
        [
          lapelPt(-0.058, 1.372, 0.0035),
          lapelPt(-0.040, 1.342, 0.0045),
          lapelPt(-0.018, 1.296, 0.0050),
          lapelPt(0.014, 1.224, 0.0052),
          lapelPt(0.044, 1.132, 0.0052),
          lapelPt(0.070, 1.028, 0.0050),
          lapelPt(0.092 * wa, 0.905, 0.0045),
        ],
        [0.0095, 0.0105, 0.0110, 0.0112, 0.0110, 0.0102, 0.0085],
        6, 18, trimHex, null, 0.25,
      ),
    );
    clothParts.push(
      tubePart(
        [
          lapelPt(0.058, 1.372, 0.0032),
          lapelPt(0.040, 1.342, 0.0042),
          lapelPt(0.018, 1.298, 0.0046),
          lapelPt(-0.004, 1.248, 0.0042),
        ],
        [0.009, 0.0098, 0.0098, 0.0075],
        6, 10, trimHex, null, 0.25,
      ),
    );
    // 衣裾外摆（丰富垂坠褶皱，与下装自然衔接）
    const pepY = isLongRobe ? 0.66 : 0.56;
    clothParts.push(
      loftBody(
        [
          { y: pepY + hipDrop * 0.65, rx: 0.236 * hp, rzFront: 0.186 * hp, rzBack: 0.190 * hp, pleat: 0.046, pleatFreq: 12 },
          { y: (pepY + 0.87) * 0.5 + hipDrop * 0.82, rx: 0.200 * hp, rzFront: 0.158 * hp, rzBack: 0.160 * hp, pleat: 0.028, pleatFreq: 12 },
          { y: 0.88 + hipDrop, rx: 0.156 * wa, rzFront: 0.124 * wa, rzBack: 0.122 * wa },
        ],
        22,
        tunicHex,
        (x, y) => 0.85 + 0.16 * ((y - pepY) / Math.max(0.15, 0.88 - pepY)),
      ),
    );
    // 束腰布带与自然垂坠丝绶飘带
    const sashHex = isTaoist ? 0x1e2d36 : isBailiff ? 0xa82e24 : isMonk ? 0x9b6b29 : isOfficial ? 0x202226 : isFemale ? 0xe6dcc8 : 0x323e42;
    clothParts.push(
      loftBody(
        [
          { y: 0.855 + hipDrop, rx: 0.160 * wa, rzFront: 0.130 * wa, rzBack: 0.126 * wa },
          { y: 0.905 + hipDrop, rx: 0.164 * wa, rzFront: 0.134 * wa, rzBack: 0.130 * wa },
          { y: 0.942 + hipDrop, rx: 0.158 * wa, rzFront: 0.128 * wa, rzBack: 0.124 * wa },
        ],
        18,
        sashHex,
      ),
    );
    // 前垂双丝绶飘带（赋予飘逸宋服动感！）
    for (const side of [-1, 1]) {
      clothParts.push(
        tubePart(
          [
            [side * 0.028, 0.88 + hipDrop, 0.136 * wa],
            [side * 0.046, 0.66 + hipDrop * 0.7, 0.175 * hp],
            [side * 0.058, 0.42 + hipDrop * 0.5, 0.202 * hp],
          ],
          [0.016, 0.018, 0.015],
          6, 8, isFemale ? 0xd9a89a : sashHex, null, 0.22,
        ),
      );
    }
    if (isOfficial || isScholar || isTaoist) {
      metalParts.push(boxPart([0.056, 0.042, 0.016], [0, 0.90 + hipDrop, 0.138 * wa], isOfficial ? 0xe5be52 : 0x8cc2ad));
    }
    if (isMonk) {
      clothParts.push(
        tubePart(
          [[-0.135 * sh, 1.33 + hipDrop, 0.05], [-0.015, 1.15 + hipDrop, 0.152 * ch], [0.115 * ch, 0.94 + hipDrop, 0.142 * ch], [0.155 * hp, 0.62 + hipDrop, 0.135]],
          [0.054, 0.072, 0.078, 0.066],
          8, 12, 0xc48832, null, 0.30,
        ),
      );
    }
  } else {
    // 3) ★ 北宋 3A 写实「山文铁甲 / 步人甲」精工铠甲（完全贴合人体胸肩曲线，彻底根除直筒黑桶、浮空红管与平黄饼！）
    const armorBaseCol = isImp ? 0x9e8854 : 0xd8dee4; // 乘以山文甲贴图呈现精钢玄铁 / 鎏金铁甲光泽
    const trimGold = isImp ? 0xebc254 : 0xc69b42;

    // 3A) 护喉立领（严格内收于甲领之内，与山文甲胸廓零穿插零锯齿！）
    clothParts.push(
      loftBody(
        [
          { y: 1.335 + hipDrop, rx: 0.094 * sh, rzFront: 0.086, rzBack: 0.086 },
          { y: 1.388 + hipDrop, rx: 0.072, rzFront: 0.071, rzBack: 0.071 },
          { y: 1.415 + hipDrop, rx: 0.068, rzFront: 0.067, rzBack: 0.067 },
        ],
        18,
        0x8a261e,
      ),
    );
    metalParts.push(
      loftBody(
        [
          { y: 1.398 + hipDrop, rx: 0.071, rzFront: 0.070, rzBack: 0.070 },
          { y: 1.418 + hipDrop, rx: 0.069, rzFront: 0.068, rzBack: 0.068 },
        ],
        18,
        trimGold,
      ),
    );

    // 3B) 贴身解剖学曲线「山文甲身甲」（从收束细腰 -> 饱满胸肌 -> 自然收拢斜肩锁骨！）
    armorParts.push(
      loftBody(
        [
          { y: 0.87 + hipDrop, rx: 0.164 * wa, rzFront: 0.134 * wa, rzBack: 0.130 * wa },
          { y: 0.99 + hipDrop, rx: 0.180 * ch, rzFront: 0.146 * ch, rzBack: 0.138 * ch },
          { y: 1.14 + hipDrop, rx: 0.204 * sh, rzFront: 0.156 * ch, rzBack: 0.146 * ch },
          { y: 1.25 + hipDrop, rx: 0.198 * sh, rzFront: 0.142 * ch, rzBack: 0.136 * ch },
          { y: 1.325 + hipDrop, rx: 0.164 * sh, rzFront: 0.118 * ch, rzBack: 0.116 * ch },
          { y: 1.368 + hipDrop, rx: 0.112 * sh, rzFront: 0.098, rzBack: 0.098 },
        ],
        22,
        armorBaseCol,
        (x, y) => 0.86 + 0.18 * ((y - (0.87 + hipDrop)) / 0.50),
      ),
    );

    // 3C) 左右对称「兽面双层弧面披膊护肩甲」（完美弧覆双肩三角肌与臂袖衔接处！）
    for (const side of [-1, 1]) {
      const sx = side * 0.198 * sh;
      // 上层弧形吞肩铁甲
      armorParts.push(
        spherePart([0.086 * sh, 0.072, 0.098 * ch], [sx, 1.275 + hipDrop, 0.002], armorBaseCol, 14, [0, 0, -side * 0.34]),
      );
      // 披膊下沿双层山文甲片与鎏金包边
      armorParts.push(
        loftBody(
          [
            { x: side * 0.218 * sh, y: 1.125 + hipDrop, z: 0.002, rx: 0.078, rzFront: 0.092, rzBack: 0.090, pleat: 0.03, pleatFreq: 8 },
            { x: side * 0.204 * sh, y: 1.235 + hipDrop, z: 0.002, rx: 0.082, rzFront: 0.094, rzBack: 0.092 },
          ],
          14,
          armorBaseCol,
          null,
          side > 0 ? [-0.35, Math.PI + 0.35] : [Math.PI - 0.35, TAU + 0.35],
        ),
      );
      metalParts.push(
        spherePart([0.038, 0.034, 0.044], [side * 0.184 * sh, 1.298 + hipDrop, 0.032], trimGold, 10),
      );
    }

    // 3D) 精雕「浮雕鎏金护心圆镜」+ 紧贴甲面的黑漆熟革十字胸带（绝非悬空大黄饼与粗红管！）
    const mirrorZ = 0.154 * ch;
    const mirrorY = 1.155 + hipDrop;
    // 护心镜外缘铆钉铜环 + 微凸弧面镜心
    const mRim = new THREE.TorusGeometry(0.056, 0.009, 8, 20);
    mRim.translate(0, mirrorY, mirrorZ);
    metalParts.push(prepPart(mRim, 0x7e5f28));
    metalParts.push(spherePart([0.052, 0.052, 0.016], [0, mirrorY, mirrorZ + 0.004], trimGold, 14));
    metalParts.push(spherePart([0.024, 0.024, 0.012], [0, mirrorY, mirrorZ + 0.014], 0xf0cf68, 10));
    // 紧贴铠甲曲面的细窄黑漆熟革双肩负重带
    for (const side of [-1, 1]) {
      clothParts.push(
        tubePart(
          [
            [side * 0.098 * sh, 1.335 + hipDrop, 0.072],
            [side * 0.054 * ch, 1.235 + hipDrop, 0.146 * ch],
            [side * 0.028 * ch, 1.155 + hipDrop, 0.156 * ch],
          ],
          [0.012, 0.012, 0.010],
          6, 6, 0x2a201a, null, 0.28,
        ),
      );
    }

    // 3E) 宽幅「黑漆金銙蹀躞革带」+ 鎏金兽面带扣
    clothParts.push(
      loftBody(
        [
          { y: 0.845 + hipDrop, rx: 0.172 * wa, rzFront: 0.140 * wa, rzBack: 0.136 * wa },
          { y: 0.905 + hipDrop, rx: 0.176 * wa, rzFront: 0.144 * wa, rzBack: 0.140 * wa },
          { y: 0.945 + hipDrop, rx: 0.170 * wa, rzFront: 0.138 * wa, rzBack: 0.134 * wa },
        ],
        20,
        0x241d18,
      ),
    );
    metalParts.push(boxPart([0.072, 0.056, 0.022], [0, 0.895 + hipDrop, 0.146 * wa], trimGold));
    for (const side of [-1, 1]) {
      metalParts.push(boxPart([0.030, 0.036, 0.016], [side * 0.105 * wa, 0.895 + hipDrop, 0.125 * wa], trimGold));
    }

    // 3F) 分片层叠「宋制山文甲裙（腿裙 + 腹吞锦缘）」：内层绯红战袍下摆 + 外层分片玄铁甲裙，层次分明！
    clothParts.push(
      loftBody(
        [
          { y: 0.50 + hipDrop * 0.6, rx: 0.242 * hp, rzFront: 0.194 * hp, rzBack: 0.196 * hp, pleat: 0.03, pleatFreq: 10 },
          { y: 0.85 + hipDrop, rx: 0.168 * wa, rzFront: 0.136 * wa, rzBack: 0.134 * wa },
        ],
        20,
        tunicHex,
        (x, y) => 0.82 + 0.18 * ((y - 0.50) / 0.35),
      ),
    );
    // 左右双片弧形大腿甲裙（正面开衩露出绯红内袍与锦带）
    for (const [aStart, aEnd] of [[0.32, Math.PI - 0.22], [Math.PI + 0.22, TAU - 0.32]]) {
      armorParts.push(
        loftBody(
          [
            { y: 0.54 + hipDrop * 0.65, rx: 0.256 * hp, rzFront: 0.202 * hp, rzBack: 0.204 * hp, pleat: 0.022, pleatFreq: 12 },
            { y: 0.72 + hipDrop * 0.82, rx: 0.214 * hp, rzFront: 0.172 * hp, rzBack: 0.172 * hp },
            { y: 0.86 + hipDrop, rx: 0.174 * wa, rzFront: 0.142 * wa, rzBack: 0.140 * wa },
          ],
          14,
          armorBaseCol,
          (x, y) => 0.84 + 0.16 * ((y - 0.54) / 0.32),
          [aStart, aEnd],
        ),
      );
    }
    // 腹前「吊腿锦缘护裆甲片」
    armorParts.push(
      loftBody(
        [
          { y: 0.59 + hipDrop * 0.65, rx: 0.198 * hp, rzFront: 0.188 * hp, rzBack: 0.150 },
          { y: 0.85 + hipDrop, rx: 0.172 * wa, rzFront: 0.145 * wa, rzBack: 0.140 },
        ],
        10,
        armorBaseCol,
        null,
        [-0.42, 0.42],
      ),
    );
  }
}

function buildSpearParts(ox, oy, oz, tiltX, { clothParts, metalParts }) {
  clothParts.push(
    tubePart(
      [[ox, oy + 0.02, oz - Math.sin(tiltX) * 0.9], [ox, oy + 1.15, oz], [ox, oy + 2.24, oz + Math.sin(tiltX) * 1.1]],
      [0.015, 0.016, 0.013],
      8, 10, 0x5c4026,
    ),
  );
  clothParts.push(
    loftBody(
      [
        { x: ox, y: oy + 2.08, z: oz + Math.sin(tiltX) * 0.96, rx: 0.044, rz: 0.044, pleat: 0.10, pleatFreq: 12 },
        { x: ox, y: oy + 2.24, z: oz + Math.sin(tiltX) * 1.10, rx: 0.016, rz: 0.016 },
      ],
      12,
      0xc22820,
    ),
  );
  metalParts.push(
    tubePart(
      [[ox, oy + 2.22, oz + Math.sin(tiltX) * 1.09], [ox, oy + 2.36, oz + Math.sin(tiltX) * 1.22], [ox, oy + 2.52, oz + Math.sin(tiltX) * 1.38]],
      [0.020, 0.015, 0.002],
      6, 6, 0xdce2e8, null, 0.42,
    ),
  );
}

// ============================================================================
// 8. 主构建接口：静态精雕人物 (buildParametricSongFigure) & 动态关节行者 (buildParametricSongWalker)
// ============================================================================
const STATIC_HUMAN_CACHE = new Map();
const WALKER_HUMAN_CACHE = new Map();

function buildStaticHumanTemplates(params) {
  const buildBucket = params.build.shoulder > 1.05 ? 2 : (params.build.shoulder < 0.94 ? 0 : 1);
  const cacheKey = JSON.stringify({
    r: params.role, g: params.gender, a: params.age,
    b: buildBucket,
    f: [params.face.preset, params.face.beard ? 1 : 0],
    c: params.robeColor, sc: params.skirtColor, hg: params.headgear,
    ar: params.armorStyle, car: params.carrying, kr: params.kiteReel,
    rd: params.rod, cp: params.cape, st: params.seated, wp: params.withWeapon,
  });
  if (STATIC_HUMAN_CACHE.has(cacheKey)) return STATIC_HUMAN_CACHE.get(cacheKey);

  const clothParts = [];
  const armorParts = [];
  const metalParts = [];
  const hipDrop = params.seated ? -0.26 : params.role === 'washer' ? -0.18 : 0;
  const isArmored = params.armorStyle !== 'none';
  const isFemale = params.gender === 'female';
  const isLongRobe = params.role === 'scholar' || params.role === 'taoist' || params.role === 'monk' || params.role === 'bailiff' || params.role === 'official' || params.role === 'emperor';
  const hp = params.build.hip;
  const sh = params.build.shoulder * (isFemale ? 0.88 : 1.0);
  const lb = params.build.limb;
  const _srgbSkin = FACE_PRESETS[params.face.preset]?.skin ?? [198, 148, 116];
  const skinCol = new THREE.Color().setRGB(
    _srgbSkin[0] / 255,
    _srgbSkin[1] / 255,
    _srgbSkin[2] / 255,
    THREE.SRGBColorSpace,
  ).getHex();

  // 1) 下装与鞋靴
  if (isLongRobe) {
    const hemHex = params.role === 'taoist' ? 0x1e2c36 : 0x263238;
    clothParts.push(
      loftBody(
        [
          { y: 0.06, rx: 0.272 * hp, rzFront: 0.224 * hp, rzBack: 0.232 * hp, pleat: 0.038, pleatFreq: 12 },
          { y: 0.14, rx: 0.262 * hp, rzFront: 0.214 * hp, rzBack: 0.222 * hp, pleat: 0.034, pleatFreq: 12 },
        ],
        20, hemHex,
      ),
      loftBody(
        [
          { y: 0.13, rx: 0.256 * hp, rzFront: 0.208 * hp, rzBack: 0.218 * hp, pleat: 0.038, pleatFreq: 12 },
          { y: 0.50, rx: 0.212 * hp, rzFront: 0.170 * hp, rzBack: 0.176 * hp, pleat: 0.024, pleatFreq: 12 },
          { y: 0.86, rx: 0.160 * params.build.waist, rzFront: 0.128 * params.build.waist, rzBack: 0.126 * params.build.waist },
        ],
        20, params.robeColor, (x, y) => 0.86 + 0.16 * (y / 0.86),
      ),
    );
    for (const side of [-1, 1]) {
      clothParts.push(spherePart([0.050, 0.032, 0.104], [side * 0.088, 0.032, 0.044], params.role === 'taoist' ? 0xdad6c8 : 0x222528, 10));
    }
  } else if (isFemale) {
    clothParts.push(
      loftBody(
        [
          { y: 0.05, rx: 0.285 * hp, rzFront: 0.242 * hp, rzBack: 0.252 * hp, pleat: 0.048, pleatFreq: 18 },
          { y: 0.42, rx: 0.222 * hp, rzFront: 0.184 * hp, rzBack: 0.194 * hp, pleat: 0.036, pleatFreq: 18 },
          { y: 0.78, rx: 0.156 * params.build.waist, rzFront: 0.126 * params.build.waist, rzBack: 0.126 * params.build.waist },
        ],
        24, params.skirtColor, (x, y) => 0.86 + 0.16 * (y / 0.78),
      ),
    );
  } else if (!params.seated) {
    for (const side of [-1, 1]) {
      const lx = side * 0.098 * hp;
      // 解剖学顺滑大腿裤管 + 紧缚护胫绑腿 + 黑革战靴/草履
      clothParts.push(
        loftBody(
          [
            { x: lx, y: 0.41, rx: 0.068 * lb, rz: 0.072 * lb },
            { x: lx, y: 0.58, rx: 0.084 * lb, rz: 0.088 * lb },
            { x: lx, y: 0.78, rx: 0.078 * lb, rz: 0.082 * lb },
          ],
          14, isArmored ? 0x2c3338 : 0x3b433f,
        ),
        loftBody(
          [
            { x: lx, y: 0.08, rx: 0.044 * lb, rz: 0.048 * lb },
            { x: lx, y: 0.24, rx: 0.054 * lb, rz: 0.058 * lb },
            { x: lx, y: 0.42, rx: 0.062 * lb, rz: 0.066 * lb },
          ],
          14, isArmored ? 0x762620 : 0xded7c5,
          (x, y) => 0.90 + 0.10 * Math.sin(y * 58),
        ),
      );
      if (isArmored) {
        // 小腿护胫甲片 + 乌革短靴
        armorParts.push(
          loftBody(
            [
              { x: lx, y: 0.12, rx: 0.048 * lb, rzFront: 0.054 * lb, rzBack: 0.044 * lb },
              { x: lx, y: 0.38, rx: 0.064 * lb, rzFront: 0.070 * lb, rzBack: 0.058 * lb },
            ],
            10, 0xc8d0d8, null, [-1.1, 1.1],
          ),
        );
      }
      clothParts.push(
        spherePart([0.052, 0.034, 0.114], [lx, 0.036, 0.036], isArmored ? 0x22201e : 0x35312b, 10),
        boxPart([0.086, 0.014, 0.205], [lx, 0.011, 0.036], isArmored ? 0x2f2b27 : 0xa99364),
      );
    }
  }

  // 2) 上身躯干与山文铁甲
  buildUpperBodyAndArmorParts(params, hipDrop, { clothParts, armorParts, metalParts });

  // 3) 自然非对称古典仪态双臂衣袖 + 护腕 + 精雕手掌（彻底打破左右镜像僵直木偶架势！）
  for (const side of [-1, 1]) {
    const isLadyFan = params.role === 'lady' && (Math.abs(Math.round(params.seed)) % 2 !== 0);
    const isLadyPipa = params.role === 'lady' && !isLadyFan;
    const fwd = params.kiteReel ? (side > 0 ? 0.25 : 0.28)
      : params.rod ? (side > 0 ? 0.27 : 0.19)
      : params.role === 'rafter' ? (side > 0 ? 0.24 : 0.16)
      : isLadyFan ? (side > 0 ? 0.24 : 0.17)
      : isLadyPipa ? (side > 0 ? 0.22 : 0.24)
      : isFemale ? (side > 0 ? 0.20 : 0.16)
      : isLongRobe ? (side > 0 ? 0.18 : 0.15)
      : params.carrying ? 0.14
      : isArmored ? (side > 0 ? 0.155 : 0.105)
      : (side > 0 ? 0.09 : 0.05);
    const lift = params.kiteReel ? (side > 0 ? 0.24 : 0.16)
      : params.rod ? 0.06
      : params.carrying ? 0.12
      : params.role === 'washer' ? -0.14
      : isLadyFan ? (side > 0 ? 0.21 : 0.04)
      : isLadyPipa ? (side > 0 ? 0.10 : 0.24)
      : isLongRobe ? (side > 0 ? 0.075 : 0.035)
      : isArmored ? (side > 0 ? 0.24 : 0.015)
      : (side > 0 ? 0.01 : -0.02);
    const handX = params.kiteReel ? side * 0.095
      : isLadyFan ? (side > 0 ? 0.135 : -0.088)
      : isLadyPipa ? (side > 0 ? 0.085 : -0.105)
      : isLongRobe ? (side > 0 ? 0.062 : -0.072)
      : (params.rod || params.role === 'rafter') ? side * 0.105
      : isArmored ? (side > 0 ? 0.202 * sh : -0.158 * sh)
      : side * (0.195 * sh);
    const handY = 0.89 + hipDrop + lift;
    const handZ = fwd;

    // 顺滑 16 段连肩溜袖（首节点斜向内收埋入锁骨肩坡 + 腋下微收 AO 阴影，自然垂坠丝毫不显僵直木筒！）
    clothParts.push(
      tubePart(
        [
          [side * 0.106 * sh, 1.326 + hipDrop, 0.002],
          [side * 0.162 * sh, 1.268 + hipDrop, 0.004],
          [side * (isLongRobe ? 0.208 : 0.196) * sh, 1.07 + hipDrop + lift * 0.42, fwd * 0.52],
          [handX, handY + 0.032, handZ - 0.018],
        ],
        isLongRobe
          ? [0.022 * lb, 0.052 * lb, 0.072 * lb, 0.058 * lb]
          : [0.020 * lb, 0.048 * lb, 0.056 * lb, 0.038 * lb],
        16, 16, params.robeColor,
        (x, y) => 0.84 + (y - 0.84) * 0.24,
        isLongRobe ? 1.24 : 1.0,
      ),
    );
    if (isArmored) {
      // 禁军铁革护腕（右手挺握红缨枪杆、左手按于蹀躞金带，威仪生动！）
      armorParts.push(
        tubePart(
          [
            [side * 0.202 * sh, 1.04 + hipDrop + lift * 0.55, fwd * 0.62],
            [handX, handY + 0.035, handZ - 0.014],
          ],
          [0.048 * lb, 0.038 * lb],
          12, 6, 0xcad2da,
        ),
      );
    } else {
      clothParts.push(spherePart([0.042, 0.024, 0.042], [handX, handY + 0.026, handZ - 0.010], 0xf0eadb, 10));
    }
    clothParts.push(...buildHandParts([handX, handY + 0.018, handZ], side, skinCol));
  }

  // 4) 角色专属器械（红缨长枪/水火棍/拂尘/画轴/琵琶/团扇/风筝线车/挑担/鱼竿/蓑衣）
  if (isArmored && params.withWeapon) {
    buildSpearParts(0.205 * sh, 0, 0.145, 0.02, { clothParts, metalParts });
  } else if (params.role === 'bailiff' && params.withWeapon) {
    clothParts.push(
      tubePart([[0.20 * sh, 0.02, 0.14], [0.20 * sh, 0.88, 0.18]], [0.015, 0.016], 7, 5, 0x222528),
      tubePart([[0.20 * sh, 0.88, 0.18], [0.20 * sh, 1.68, 0.22]], [0.016, 0.014], 7, 5, 0xa82e24),
    );
  } else if (params.role === 'taoist') {
    clothParts.push(
      tubePart([[0.06, 0.96 + hipDrop, 0.19], [-0.08, 1.16 + hipDrop, 0.22]], [0.012, 0.009], 7, 6, 0x4b3826),
      tubePart([[-0.08, 1.16 + hipDrop, 0.22], [-0.18, 1.24 + hipDrop, 0.20], [-0.26, 1.06 + hipDrop, 0.16], [-0.28, 0.88 + hipDrop, 0.14]], [0.016, 0.030, 0.022, 0.005], 8, 10, 0xeae7dd),
    );
  } else if (params.role === 'scholar') {
    clothParts.push(tubePart([[-0.12, 0.93, 0.19], [0.14, 0.96, 0.19]], [0.017, 0.017], 8, 6, 0xdad1b8));
  } else if (params.role === 'lady') {
    if (Math.abs(Math.round(params.seed)) % 2 === 0) {
      clothParts.push(
        spherePart([0.11, 0.16, 0.05], [0.04, 1.04 + hipDrop, 0.23], 0x8a5832, 10, [0, 0, -0.45]),
        tubePart([[0.09, 1.14 + hipDrop, 0.23], [-0.13, 1.40 + hipDrop, 0.21]], [0.024, 0.014], 7, 7, 0x5c3820),
      );
    } else {
      // 轻举宋锦素纨团扇至胸肩侧（优雅古典仕女姿态，而非僵直垂手！）
      clothParts.push(
        spherePart([0.105, 0.105, 0.009], [0.14, 1.24 + hipDrop, 0.25], 0xf4ead6, 14, [-0.14, -0.22, -0.18]),
        tubePart([[0.135, 1.04 + hipDrop, 0.25], [0.14, 1.25 + hipDrop, 0.25]], [0.007, 0.0065], 6, 6, 0x7c5c36),
      );
    }
  } else if (params.role === 'washer') {
    clothParts.push(
      loftBody([{ y: 0.17, z: 0.44, rx: 0.185, rz: 0.185 }, { y: 0.31, z: 0.44, rx: 0.238, rz: 0.238 }], 16, 0x8d6f45),
      spherePart([0.185, 0.036, 0.185], [0, 0.285, 0.44], 0xdfe6df, 10),
    );
  }
  if (params.kiteReel) {
    const ry = 1.13 + hipDrop, rz = 0.27;
    clothParts.push(
      tubePart([[-0.13, ry - 0.02, rz], [0.13, ry + 0.02, rz - 0.02]], [0.011, 0.011], 6, 5, 0x7c603a),
      tubePart([[-0.048, ry - 0.01, rz - 0.008], [0.048, ry + 0.01, rz - 0.012]], [0.034, 0.034], 8, 5, 0xe6dfd0),
    );
  }
  if (params.cape) {
    for (const t of [
      { y0: 0.90, y1: 1.09, rx0: 0.275, rz0: 0.222, rx1: 0.222, rz1: 0.178, hex: 0x847044 },
      { y0: 1.06, y1: 1.24, rx0: 0.245, rz0: 0.198, rx1: 0.185, rz1: 0.150, hex: 0x947f4e },
    ]) {
      clothParts.push(
        loftBody(
          [
            { y: t.y0 + hipDrop, rx: t.rx0, rzFront: t.rz0 * 0.92, rzBack: t.rz0 * 1.06, pleat: 0.06, pleatFreq: 18 },
            { y: t.y1 + hipDrop, rx: t.rx1, rzFront: t.rz1 * 0.92, rzBack: t.rz1 * 1.04, pleat: 0.02, pleatFreq: 18 },
          ],
          18, t.hex, null, [0.34, TAU - 0.34],
        ),
      );
    }
  }
  if (params.carrying) {
    clothParts.push(
      tubePart([[-0.76, 1.24 + hipDrop, 0.02], [0, 1.31 + hipDrop, 0.02], [0.76, 1.24 + hipDrop, 0.02]], [0.019, 0.028, 0.019], 8, 12, 0x8d7446, null, 0.42),
    );
    for (const sx of [-0.70, 0.70]) {
      clothParts.push(
        loftBody(
          [
            { x: sx, y: 0.55 + hipDrop, z: 0.02, rx: 0.11, rz: 0.11 },
            { x: sx, y: 0.72 + hipDrop, z: 0.02, rx: 0.18, rz: 0.18, pleat: 0.028, pleatFreq: 14 },
            { x: sx, y: 0.84 + hipDrop, z: 0.02, rx: 0.19, rz: 0.19 },
          ],
          14, 0xad955f,
        ),
        spherePart([0.13, 0.08, 0.12], [sx, 0.85 + hipDrop, 0.02], 0xd8d0b8, 8),
      );
    }
  }
  if (params.rod) {
    clothParts.push(
      tubePart([[0.09, 0.93 + hipDrop, 0.24], [0.05, 1.38 + hipDrop, 0.96], [0.02, 1.75 + hipDrop, 1.82], [0, 1.86 + hipDrop, 2.62]], [0.018, 0.012, 0.008, 0.004], 6, 14, 0x8d834b),
      tubePart([[0, 1.86 + hipDrop, 2.62], [0, 0.42 + hipDrop, 2.68], [0, -0.12, 2.70]], [0.0025, 0.002], 4, 8, 0xd4d9cc),
    );
  } else if (params.role === 'rafter') {
    clothParts.push(
      tubePart([[-0.14, 1.42 + hipDrop, -0.22], [0.04, 0.95 + hipDrop, 0.25], [0.24, 0.36 + hipDrop, 0.88], [0.42, -0.22, 1.48]], [0.018, 0.020, 0.018, 0.015], 7, 12, 0x9c8c54),
    );
  }

  // 5) 发冠与冠帽 + 自然微偏头颈韵律（避免百人千面全员正视镜头如提线木偶！）
  const headY = 1.505 + hipDrop;
  const headCloth = [];
  const headArmor = [];
  const headMetal = [];
  buildHeadgearAndHairParts(params, headY, { clothParts: headCloth, armorParts: headArmor, metalParts: headMetal });

  const headGeo = buildParametricHeadGeometry({
    jawWidth: params.face.jawWidth,
    cheekFullness: params.face.cheekFullness,
    faceLength: params.face.faceLength,
    noseBridge: params.face.noseBridge,
    chinTaper: params.face.chinTaper,
    eyeSize: params.face.eyeSize,
    eyeTilt: params.face.eyeTilt,
    lipFullness: params.face.lipFullness,
    isFemale,
    presetKey: params.face.preset,
  });

  const headClone = headGeo.clone();
  headClone.translate(0, headY, 0);
  // 赋予每位角色自然的微微顾盼侧首与轻颔首弧度（围绕颈枢 y=headY-0.12 同步旋转头颅与冠帽！）
  const hPoseYaw = ((seededHash(params.seed, 91) - 0.5) * 0.22) + (params.role === 'lady' ? -0.07 : params.role === 'scholar' ? 0.06 : 0);
  const hPoseRoll = (seededHash(params.seed, 97) - 0.5) * 0.075 + (params.role === 'lady' ? 0.04 : 0);
  const hPosePitch = params.role === 'lady' ? 0.04 : (seededHash(params.seed, 101) - 0.5) * 0.05;
  const neckPivotY = headY - 0.11;
  const rotateHeadPart = g => {
    if (!g) return g;
    g.translate(0, -neckPivotY, 0);
    g.rotateZ(hPoseRoll);
    g.rotateX(hPosePitch);
    g.rotateY(hPoseYaw);
    g.translate(0, neckPivotY, 0);
    return g;
  };
  rotateHeadPart(headClone);
  headCloth.forEach(rotateHeadPart);
  headArmor.forEach(rotateHeadPart);
  headMetal.forEach(rotateHeadPart);
  clothParts.push(...headCloth);
  armorParts.push(...headArmor);
  metalParts.push(...headMetal);
  const tpl = {
    headGeo: null,
    headY,
    facePreset: params.face.preset,
    clothGeo: mergeParts([
      ...remapMasterTileUVs(clothParts, TILE_SILK),
      ...remapMasterTileUVs(armorParts, TILE_ARMOR),
      ...remapMasterTileUVs(metalParts, TILE_METAL),
      headClone,
    ]),
    armorGeo: null,
    metalGeo: null,
  };
  STATIC_HUMAN_CACHE.set(cacheKey, tpl);
  return tpl;
}

export function buildParametricSongFigure(opts = {}) {
  const params = normalizeSongHumanParams(opts);
  const tpl = opts.portraitOnly ? {
    clothGeo: buildParametricHeadGeometry({
      ...params.face, presetKey: params.face.preset, isFemale: params.gender === 'female',
    }),
  } : buildStaticHumanTemplates(params);
  const mats = getSongHumanPBRMaterials();

  const group = new THREE.Group();
  group.name = `song-${params.role}`;
  group.userData = {
    role: params.role,
    carrying: params.carrying,
    kiteReel: params.kiteReel,
    humanParams: params,
  };

  if (tpl.clothGeo) {
    const m = new THREE.Mesh(tpl.clothGeo, mats.cloth);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  if (tpl.armorGeo) {
    const m = new THREE.Mesh(tpl.armorGeo, mats.armor);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  if (tpl.metalGeo) {
    const m = new THREE.Mesh(tpl.metalGeo, mats.metal);
    m.castShadow = true; m.receiveShadow = true;
    group.add(m);
  }
  if (tpl.headGeo) {
    const headMesh = new THREE.Mesh(tpl.headGeo, getParametricFaceMaterial(tpl.facePreset));
    headMesh.position.set(0, tpl.headY, 0);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    group.add(headMesh);
  }

  if (params.scale !== 1) group.scale.setScalar(params.scale);
  return group;
}

export function buildParametricSongWalker(opts = {}) {
  const params = normalizeSongHumanParams(opts);
  const buildBucket = params.build.shoulder > 1.05 ? 2 : (params.build.shoulder < 0.94 ? 0 : 1);
  const cacheKey = JSON.stringify({
    r: params.role, g: params.gender, a: params.age,
    b: buildBucket,
    f: [params.face.preset, params.face.beard ? 1 : 0],
    c: params.robeColor, hg: params.headgear, ar: params.armorStyle, car: params.carrying, wp: params.withWeapon,
  });

  let tpl = WALKER_HUMAN_CACHE.get(cacheKey);
  if (!tpl) {
    const clothParts = [];
    const armorParts = [];
    const metalParts = [];
    const isArmored = params.armorStyle !== 'none';
    const isFemale = params.gender === 'female';
    const sh = params.build.shoulder * (isFemale ? 0.88 : 1.0);
    const lb = params.build.limb;
    const _wSkin = FACE_PRESETS[params.face.preset]?.skin ?? [198, 148, 116];
    const skinCol = new THREE.Color().setRGB(
      _wSkin[0] / 255,
      _wSkin[1] / 255,
      _wSkin[2] / 255,
      THREE.SRGBColorSpace,
    ).getHex();

    buildUpperBodyAndArmorParts(params, 0, { clothParts, armorParts, metalParts });
    const headY = 1.505;
    buildHeadgearAndHairParts(params, headY, { clothParts, armorParts, metalParts });

    if (params.carrying) {
      clothParts.push(
        tubePart([[-0.76, 1.25, 0.02], [0, 1.32, 0.02], [0.76, 1.25, 0.02]], [0.019, 0.028, 0.019], 8, 12, 0x8d7446, null, 0.42),
      );
      for (const sx of [-0.70, 0.70]) {
        clothParts.push(
          loftBody([{ x: sx, y: 0.56, z: 0.02, rx: 0.11, rz: 0.11 }, { x: sx, y: 0.74, z: 0.02, rx: 0.18, rz: 0.18 }, { x: sx, y: 0.85, z: 0.02, rx: 0.19, rz: 0.19 }], 14, 0xad955f),
          spherePart([0.13, 0.08, 0.12], [sx, 0.86, 0.02], 0xd8d0b8, 8),
        );
      }
    }

    // 独立髋关节摆腿（光滑解剖学裤管 + 护胫绑腿 + 皂靴）
    const legCloth = [
      loftBody(
        [
          { y: -0.35, rx: 0.068 * lb, rz: 0.072 * lb },
          { y: -0.18, rx: 0.084 * lb, rz: 0.088 * lb },
          { y: 0.02, rx: 0.078 * lb, rz: 0.082 * lb },
        ],
        14, isArmored ? 0x2c3338 : (params.role === 'bailiff' ? 0x1e2226 : 0x3b433f),
      ),
      loftBody(
        [
          { y: -0.68, rx: 0.044 * lb, rz: 0.048 * lb },
          { y: -0.52, rx: 0.054 * lb, rz: 0.058 * lb },
          { y: -0.34, rx: 0.062 * lb, rz: 0.066 * lb },
        ],
        14, isArmored ? 0x762620 : (params.role === 'bailiff' ? 0x22262a : 0xe0d9c8),
        (x, y) => 0.90 + 0.10 * Math.sin(y * 58),
      ),
      spherePart([0.052, 0.034, 0.114], [0, -0.724, 0.036], 0x242220, 10),
      boxPart([0.086, 0.015, 0.205], [0, -0.748, 0.036], isArmored || params.role === 'bailiff' ? 0x322e2a : 0xa99364),
    ];
    const legArmor = isArmored ? [
      loftBody(
        [
          { y: -0.64, rx: 0.048 * lb, rzFront: 0.054 * lb, rzBack: 0.044 * lb },
          { y: -0.38, rx: 0.064 * lb, rzFront: 0.070 * lb, rzBack: 0.058 * lb },
        ],
        10, 0xc8d0d8, null, [-1.1, 1.1],
      ),
    ] : [];

    // 独立肩关节摆臂（顶部连肩弧形收口埋入肩窝 + 光滑流线袖管 + 禁军护腕 + 精雕手掌）
    const makeArmTpl = side => {
      const aCloth = [
        loftBody(
          [
            { x: -side * 0.026, y: 0.054, rx: 0.018 * lb, rz: 0.022 * lb },
            { x: -side * 0.008, y: 0.024, rx: 0.048 * lb, rz: 0.052 * lb },
            { x: 0, y: -0.024, rx: 0.056 * lb, rz: 0.058 * lb },
            { x: 0, y: -0.175, rx: 0.066 * lb, rz: 0.072 * lb, z: 0.014 },
            { x: 0, y: -0.355, rx: 0.046 * lb, rz: 0.050 * lb, z: 0.032 },
          ],
          14, params.robeColor,
          (x, y) => 0.90 + y * 0.18,
        ),
        ...buildHandParts([0, -0.372, 0.038], side, skinCol),
      ];
      const aArmor = [];
      const aMetal = [];
      if (isArmored) {
        aArmor.push(
          loftBody(
            [
              { y: -0.22, rx: 0.054 * lb, rz: 0.058 * lb, z: 0.020 },
              { y: -0.36, rx: 0.044 * lb, rz: 0.048 * lb, z: 0.034 },
            ],
            12, 0xcad2da,
          ),
        );
      } else {
        aCloth.push(loftBody([{ y: -0.352, rx: 0.046 * lb, rz: 0.048 * lb, z: 0.032 }, { y: -0.380, rx: 0.040 * lb, rz: 0.042 * lb, z: 0.036 }], 12, 0xeee8da));
      }
      if (side === 1 && isArmored && params.withWeapon) {
        buildSpearParts(0.01, -1.04, 0.08, 0.10, { clothParts: aCloth, metalParts: aMetal });
      } else if (side === 1 && params.role === 'bailiff' && params.withWeapon) {
        aCloth.push(
          tubePart([[0.01, -0.95, -0.02], [0.01, -0.15, 0.06]], [0.015, 0.016], 6, 5, 0x222528),
          tubePart([[0.01, -0.15, 0.06], [0.01, 0.62, 0.14]], [0.016, 0.014], 6, 5, 0xa82e24),
        );
      }
      return {
        clothGeo: mergeParts([
          ...remapMasterTileUVs(aCloth, TILE_SILK),
          ...remapMasterTileUVs(aArmor, TILE_ARMOR),
          ...remapMasterTileUVs(aMetal, TILE_METAL),
        ]),
        armorGeo: null,
        metalGeo: null,
      };
    };

    const headGeo = buildParametricHeadGeometry({
      jawWidth: params.face.jawWidth,
      cheekFullness: params.face.cheekFullness,
      faceLength: params.face.faceLength,
      noseBridge: params.face.noseBridge,
      chinTaper: params.face.chinTaper,
      eyeSize: params.face.eyeSize,
      eyeTilt: params.face.eyeTilt,
      lipFullness: params.face.lipFullness,
      isFemale,
      presetKey: params.face.preset,
    });

    tpl = {
      headGeo,
      headY,
      facePreset: params.face.preset,
      sh,
      hp: params.build.hip,
      bodyCloth: mergeParts([
        ...remapMasterTileUVs(clothParts, TILE_SILK),
        ...remapMasterTileUVs(armorParts, TILE_ARMOR),
        ...remapMasterTileUVs(metalParts, TILE_METAL),
      ]),
      bodyArmor: null,
      bodyMetal: null,
      legCloth: mergeParts([
        ...remapMasterTileUVs(legCloth, TILE_SILK),
        ...remapMasterTileUVs(legArmor, TILE_ARMOR),
      ]),
      legArmor: null,
      leftArm: makeArmTpl(-1),
      rightArm: makeArmTpl(1),
    };
    WALKER_HUMAN_CACHE.set(cacheKey, tpl);
  }

  const mats = getSongHumanPBRMaterials();
  const group = new THREE.Group();
  group.name = `animated-song-${params.role}`;
  group.userData = {
    role: params.role,
    holdRightWeapon: params.armorStyle !== 'none' || params.role === 'bailiff',
    humanParams: params,
  };

  if (tpl.bodyCloth) { const m = new THREE.Mesh(tpl.bodyCloth, mats.cloth); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  if (tpl.bodyArmor) { const m = new THREE.Mesh(tpl.bodyArmor, mats.armor); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  if (tpl.bodyMetal) { const m = new THREE.Mesh(tpl.bodyMetal, mats.metal); m.castShadow = true; m.receiveShadow = true; group.add(m); }

  if (tpl.headGeo) {
    const headMesh = new THREE.Mesh(tpl.headGeo, getParametricFaceMaterial(tpl.facePreset));
    headMesh.position.set(0, tpl.headY, 0);
    headMesh.castShadow = true;
    headMesh.receiveShadow = true;
    group.add(headMesh);
  }

  const makeLimbGroup = (clothGeo, armorGeo, metalGeo) => {
    const g = new THREE.Group();
    if (clothGeo) { const m = new THREE.Mesh(clothGeo, mats.cloth); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    if (armorGeo) { const m = new THREE.Mesh(armorGeo, mats.armor); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    if (metalGeo) { const m = new THREE.Mesh(metalGeo, mats.metal); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    return g;
  };

  const leftLeg = makeLimbGroup(tpl.legCloth, tpl.legArmor, null);
  leftLeg.position.set(-0.098 * tpl.hp, 0.76, 0);
  const rightLeg = makeLimbGroup(tpl.legCloth, tpl.legArmor, null);
  rightLeg.position.set(0.098 * tpl.hp, 0.76, 0);
  group.add(leftLeg, rightLeg);

  const leftArm = makeLimbGroup(tpl.leftArm.clothGeo, tpl.leftArm.armorGeo, tpl.leftArm.metalGeo);
  leftArm.position.set(-0.194 * tpl.sh, 1.24, 0);
  const rightArm = makeLimbGroup(tpl.rightArm.clothGeo, tpl.rightArm.armorGeo, tpl.rightArm.metalGeo);
  rightArm.position.set(0.194 * tpl.sh, 1.24, 0);
  if (params.carrying) {
    leftArm.rotation.x = -0.52;
    rightArm.rotation.x = -0.52;
  } else if (params.armorStyle !== 'none' || params.role === 'bailiff') {
    rightArm.rotation.x = -0.22;
  }
  group.add(leftArm, rightArm);

  if (params.scale !== 1) group.scale.setScalar(params.scale);

  return {
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    legs: [leftLeg, rightLeg],
    arms: [leftArm, rightArm],
    role: params.role,
    humanParams: params,
  };
}
