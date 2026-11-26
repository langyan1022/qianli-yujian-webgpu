import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createOctagonalCurvedRoofGeometry } from './song-pagoda.js';
import {
  STAIR_AUDIT_LOG,
  resetStairAuditLog,
  finalizeWalkableArchitectureSurfaces,
  getWalkableArchitectureSurfaces,
  registerWalkableRamp,
  registerWalkablePlatform,
  hitsWalkablePlinthWall,
  sampleWalkableArchitectureY,
} from './walkable-surfaces.js';

export {
  STAIR_AUDIT_LOG,
  resetStairAuditLog,
  finalizeWalkableArchitectureSurfaces,
  getWalkableArchitectureSurfaces,
  registerWalkableRamp,
  registerWalkablePlatform,
  hitsWalkablePlinthWall,
  sampleWalkableArchitectureY,
};

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hash2(a, b = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

let sharedArchTextures = null;
export function getSongArchTextures() {
  if (sharedArchTextures) return sharedArchTextures;

  const makeDataTex = (w, h, repeatX, repeatY, fillPixel, srgb = true) => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const [r, g, b, a = 255] = fillPixel(x, y, w, h);
        data[idx] = clamp(Math.round(r), 0, 255);
        data[idx + 1] = clamp(Math.round(g), 0, 255);
        data[idx + 2] = clamp(Math.round(b), 0, 255);
        data[idx + 3] = a;
      }
    }
    const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // 1) 256×256 宋制错缝青石条石 / 城砖砌筑纹理（遵循营造法式：独立 sRGB 漫反射 + 非 sRGB 微高度倒角凹凸 + 独立粗糙度图）
  const ashlarMap = makeDataTex(256, 256, 3.5, 3.5, (x, y) => {
    const row = Math.floor(y / 32);
    const offset = (row % 2) * 64;
    const bx = (x + offset) % 128;
    const by = y % 32;
    const mortarX = Math.min(bx, 127 - bx);
    const mortarY = Math.min(by, 31 - by);
    const mortarEdge = Math.min(mortarX, mortarY);
    const mortarMask = mortarEdge < 2 ? 1.0 : (mortarEdge < 4 ? (4 - mortarEdge) * 0.38 : 0.0);
    // 条石上缘微倒角受光高光 + 下缘轻微暗影，立体块面立现
    const bevelHi = (by >= 2 && by <= 4 && mortarX >= 2) ? 10 : ((by >= 27 && by <= 29 && mortarX >= 2) ? -9 : 0);
    const blockId = row * 13 + Math.floor((x + offset) / 128);
    const blockTone = (hash2(blockId, 7) - 0.5) * 18;
    const cloud = Math.sin(x * 0.065 + y * 0.05) * 5.5 + Math.cos(x * 0.14 - y * 0.11) * 3.5;
    const grain = (hash2(x * 3 + row, y * 5) - 0.5) * 6.5;
    const baseStone = 226 + blockTone + bevelHi + cloud + grain;
    const v = baseStone * (1 - mortarMask) + (170 + grain * 0.3) * mortarMask;
    return [v, v + 2, v + 1, 255];
  }, true);

  const ashlarBump = makeDataTex(256, 256, 3.5, 3.5, (x, y) => {
    const row = Math.floor(y / 32);
    const offset = (row % 2) * 64;
    const bx = (x + offset) % 128;
    const by = y % 32;
    const mortarEdge = Math.min(Math.min(bx, 127 - bx), Math.min(by, 31 - by));
    const mortarMask = mortarEdge < 2 ? 1.0 : (mortarEdge < 4 ? (4 - mortarEdge) * 0.45 : 0.0);
    const chamfer = (mortarEdge >= 2 && mortarEdge < 5) ? (mortarEdge - 2) * 14 : 42;
    const grain = Math.sin(x * 0.21 + y * 0.19) * 9 + (hash2(x * 7, y * 11) - 0.5) * 14;
    const v = (164 + chamfer + grain) * (1 - mortarMask) + 64 * mortarMask;
    return [v, v, v, 255];
  }, false);

  // 2) 256×256 宋式筒瓦板瓦瓦垄纹理（按单瓦片微色差 + 叠瓦灰缝暗影 + 琉璃瓦脊光槽哑独立粗糙度！）
  const tileMap = makeDataTex(256, 256, 6, 4, (x, y) => {
    const col = Math.floor(x / 32);
    const course = Math.floor(y / 64);
    const ribPhase = (x % 32) / 32;
    const ridge = Math.pow(Math.sin(ribPhase * Math.PI), 0.82);
    const coursePhase = (y % 64) / 64;
    const courseShadow = coursePhase < 0.10 ? -24 * (1 - coursePhase / 0.10) : 0;
    const tileTint = (hash2(col * 19 + course * 37, 5) - 0.5) * 14;
    const weather = Math.sin(x * 0.045 + y * 0.035) * 6.5;
    const grain = (hash2(x, y * 3) - 0.5) * 4.5;
    const v = 188 + ridge * 54 + courseShadow + tileTint + weather + grain;
    return [v - 1, v + 2, v + 5, 255];
  }, true);

  const tileBump = makeDataTex(256, 256, 6, 4, (x, y) => {
    const ribPhase = (x % 32) / 32;
    const ridge = Math.sin(ribPhase * Math.PI);
    const coursePhase = (y % 64) / 64;
    const courseShadow = coursePhase < 0.10 ? -42 * (1 - coursePhase / 0.10) : 0;
    const v = 88 + ridge * 148 + courseShadow;
    return [v, v, v, 255];
  }, false);

  // 3) 256×256 粉白灰泥墙面（多尺度矿物云斑 + 檐下轻雨渍 + 墙脚温润返潮 + 独立非 sRGB 微凹凸，色渍绝不作凹坑！）
  const plasterMap = makeDataTex(256, 256, 3, 3, (x, y) => {
    const u = x / 256, vNorm = y / 256;
    const mineral = Math.sin(x * 0.045 + Math.cos(y * 0.038) * 2.1) * 6.5
      + Math.cos(x * 0.095 - y * 0.082) * 3.8;
    // 柔和檐下细雨渍（非循环圆斑，按纵向丝缕淡化）
    const streakWave = Math.pow(Math.max(0, Math.sin(x * 0.17 + Math.sin(x * 0.06) * 2.4)), 4.0);
    const rainStreak = vNorm > 0.58 ? -streakWave * ((vNorm - 0.58) / 0.42) * 11.5 : 0;
    // 墙脚温润青灰潮痕与极轻暗砖隐纹
    const footEdge = 0.09 + 0.025 * Math.sin(x * 0.05) + 0.015 * Math.cos(x * 0.14);
    const footPatina = vNorm < footEdge ? -(1 - vNorm / footEdge) * 16.0 : 0;
    // 极细自然粉灰发丝纹
    const hairline = Math.abs(Math.sin(x * 0.07 + y * 0.055 + Math.sin(y * 0.09) * 1.4)) < 0.014 ? -7 : 0;
    const grain = (hash2(x * 5, y * 7) - 0.5) * 4.5;
    const lum = 239 + mineral + rainStreak + footPatina + hairline + grain;
    return [lum, lum - 1.2, lum - 3.5, 255];
  }, true);

  const plasterBump = makeDataTex(256, 256, 3, 3, (x, y) => {
    // 独立石灰抹面微颗粒高度，与颜色雨渍完全解耦！
    const trowel = Math.sin(x * 0.075 + Math.cos(y * 0.065) * 1.7) * 16;
    const fineSand = (hash2(x * 13, y * 17) - 0.5) * 26;
    const v = 136 + trowel + fineSand;
    return [v, v, v, 255];
  }, false);

  const cragRockMap = makeDataTex(256, 256, 2.5, 2.5, (x, y) => {
    const streak = Math.sin(x * 0.14 + Math.sin(y * 0.04) * 2.2) * 20 + Math.cos(x * 0.31 - y * 0.08) * 10;
    const fissurePhase = ((x + Math.floor(y * 0.22)) % 52) / 52;
    const fissure = fissurePhase < 0.06 ? -30 * Math.sin((fissurePhase / 0.06) * Math.PI) : 0;
    const grain = (hash2(x * 11, y * 13) - 0.5) * 10;
    const base = 210 + streak + fissure + grain;
    const mossHint = y > 175 ? ((y - 175) / 81) * 12 : 0;
    return [base - mossHint * 0.5, base + mossHint * 0.7, base + 2, 255];
  }, true);

  // 4) 256×256 温润楠木/杉木直纹、年轮与木节肌理 + 独立粗糙度（消除木柱、飞檐、斗拱纯色塑料块感）
  const woodGrainMap = makeDataTex(256, 256, 2, 2, (x, y) => {
    const warp = Math.sin(y * 0.032) * 8.5 + Math.cos(x * 0.045 + y * 0.018) * 4.5;
    // 两处自然椭圆木节扰动
    const kd1 = Math.hypot((x - 74) * 1.4, (y - 92) * 0.35);
    const kd2 = Math.hypot((x - 192) * 1.4, (y - 188) * 0.35);
    const knotWarp = (kd1 < 26 ? Math.cos((kd1 / 26) * Math.PI * 0.5) * 7.5 : 0)
      + (kd2 < 22 ? Math.cos((kd2 / 22) * Math.PI * 0.5) * 6.5 : 0);
    const knotShade = (kd1 < 12 ? -18 * (1 - kd1 / 12) : 0) + (kd2 < 10 ? -15 * (1 - kd2 / 10) : 0);
    const rings = Math.sin((x + warp + knotWarp) * 0.34) * 0.5 + 0.5;
    const fineFiber = Math.sin(x * 1.15 + Math.sin(y * 0.08) * 2.0) * 0.5 + 0.5;
    const plankSeam = (x % 64) < 2 ? -20 : ((x % 64) === 2 ? 7 : 0);
    const grain = (hash2(x * 3, Math.floor(y / 2)) - 0.5) * 6;
    const v = 208 + rings * 25 + fineFiber * 10 + plankSeam + knotShade + grain;
    return [v + 5, v, v - 6, 255];
  }, true);

  const woodGrainBump = makeDataTex(256, 256, 2, 2, (x, y) => {
    const warp = Math.sin(y * 0.032) * 8.5;
    const rings = Math.sin((x + warp) * 0.34) * 28;
    const fineFiber = Math.sin(x * 1.15 + y * 0.03) * 14;
    const plankSeam = (x % 64) < 2 ? -58 : 0;
    const v = 165 + rings + fineFiber + plankSeam;
    return [v, v, v, 255];
  }, false);

  // 5) 256×256 茅草编束与土墙夯层肌理（农舍草顶、营帐帆布与黄土墙质感）
  const thatchMap = makeDataTex(256, 256, 4, 4, (x, y) => {
    const straw = Math.sin(x * 0.85 + Math.sin(y * 0.12) * 2.5) * 18 + Math.cos(x * 1.9 + y * 0.05) * 9;
    const layer = ((y % 48) < 4) ? -22 * (1 - (y % 48) / 4) : 0;
    const speckle = (hash2(x * 5, y * 7) - 0.5) * 14;
    const v = 216 + straw + layer + speckle;
    return [v + 6, v + 1, v - 8, 255];
  }, true);

  const thatchBump = makeDataTex(256, 256, 4, 4, (x, y) => {
    const straw = Math.sin(x * 0.85 + Math.sin(y * 0.12) * 2.5) * 42;
    const layer = ((y % 48) < 4) ? -48 : 0;
    const v = 148 + straw + layer + (hash2(x * 3, y * 5) - 0.5) * 16;
    return [v, v, v, 255];
  }, false);

  // 6) 256×256 宋式《营造法式》球文直棂雕花格扇窗纸肌理（暖黄桑皮宣纸纤维 + 深栗色木棂格芯 + 浮雕凹凸！）
  const latticeWindowMap = makeDataTex(256, 256, 1, 1, (x, y) => {
    const u = x / 256, v = y / 256;
    const border = x < 10 || x >= 246 || y < 10 || y >= 246;
    const midRail = Math.abs(y - 128) < 5 || Math.abs(x - 128) < 4;
    const mullionV = (x % 32) < 4;
    const mullionH = (y % 42) < 3;
    const diamond = Math.abs(((x + y) % 64) - 32) < 2 || Math.abs(((x - y + 256) % 64) - 32) < 2;
    const inUpperLattice = v > 0.32;
    const isFrame = border || midRail || mullionV || (inUpperLattice && (mullionH || diamond));
    if (isFrame) {
      const wg = Math.sin(x * 0.7 + y * 0.15) * 8;
      return [78 + wg, 52 + wg * 0.7, 34 + wg * 0.5, 255];
    }
    const paperGlow = 1 - Math.hypot((u - 0.5) * 1.15, (v - 0.52) * 1.15) * 0.24;
    const fiber = (hash2(x * 3, y * 5) - 0.5) * 9 + Math.sin(x * 0.25 + y * 0.18) * 4;
    return [244 * paperGlow + fiber, 218 * paperGlow + fiber * 0.85, 166 * paperGlow + fiber * 0.65, 255];
  }, true);

  const latticeWindowBump = makeDataTex(256, 256, 1, 1, (x, y) => {
    const v = y / 256;
    const border = x < 10 || x >= 246 || y < 10 || y >= 246;
    const midRail = Math.abs(y - 128) < 5 || Math.abs(x - 128) < 4;
    const mullionV = (x % 32) < 4;
    const mullionH = (y % 42) < 3;
    const diamond = Math.abs(((x + y) % 64) - 32) < 2 || Math.abs(((x - y + 256) % 64) - 32) < 2;
    const isFrame = border || midRail || mullionV || (v > 0.32 && (mullionH || diamond));
    const b = isFrame ? 236 : (108 + (hash2(x * 5, y * 7) - 0.5) * 16);
    return [b, b, b, 255];
  }, false);

  sharedArchTextures = {
    ashlarMap,
    ashlarBump,
    tileMap,
    tileBump,
    plasterMap,
    plasterBump,
    cragRockMap,
    woodGrainMap,
    woodGrainBump,
    thatchMap,
    thatchBump,
    latticeWindowMap,
    latticeWindowBump,
  };
  return sharedArchTextures;
}

let sharedKitMaterials = null;
export function getSongArchKitMaterials() {
  if (sharedKitMaterials) return sharedKitMaterials;
  const tex = getSongArchTextures();
  const kitGlyphs = {
    // 雲（繁體）
    cloud: [
      '011111111110', '000001100000', '111111111111', '101101101101',
      '000001100000', '001111111100', '000000000000', '011111111110',
      '000011000000', '000110001000', '011111111100', '000000000110',
    ],
    // 霄
    sky: [
      '011111111110', '111111111111', '101101101101', '000001100000',
      '001001100100', '010011110010', '001111111100', '001000000100',
      '001111111100', '001000000100', '001111111100', '001000011100',
    ],
    // 樓（繁體）
    tower: [
      '010000010000', '010001111100', '111101010100', '010011111111',
      '011001010100', '110001111100', '010000010000', '010001111100',
      '010000101000', '010011111110', '010000110000', '010001001100',
    ],
    // 飛（繁體）
    fly: [
      '011111111010', '000000010100', '001001011000', '011101001100',
      '101001000110', '011111111000', '001001010100', '011101011000',
      '101001010100', '001001010010', '001001010011', '001001000001',
    ],
    // 虹
    rainbow: [
      '001000000000', '001000111111', '111110001100', '101010001100',
      '111110001100', '001000001100', '001000001100', '001010001100',
      '111110001100', '000010001100', '000001111111', '000000000000',
    ],
    // 閣（繁體）
    pavilion: [
      '111110011111', '100010010001', '111110011111', '100010010001',
      '111110011111', '100011000001', '100111110001', '101001101001',
      '100010010001', '100111110001', '100100010011', '100111110001',
    ],
    // 酒
    wine: [
      '010011111110', '110000101000', '000011111110', '010010101010',
      '110010101010', '000011010110', '010010000010', '010011111110',
      '110010000010', '100010000010', '000011111110', '000010000010',
    ],
  };
  const kitCharMap = { cloud: '雲', sky: '霄', tower: '樓', fly: '飛', rainbow: '虹', pavilion: '閣', wine: '酒' };
  const makeKitPlaqueTex = (keys, bg = [30, 22, 18], fg = [238, 194, 82], vertical = false) => {
    const ordered = vertical ? keys : [...keys].reverse(); // 横匾严格自右向左！
    if (typeof document !== 'undefined') {
      const cw = vertical ? 128 : 256, ch = vertical ? 256 : 128;
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
        ctx.fillStyle = css(bg);
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = css(fg);
        ctx.lineWidth = 6;
        ctx.strokeRect(5, 5, cw - 10, ch - 10);
        ctx.lineWidth = 2;
        ctx.strokeRect(12, 12, cw - 24, ch - 24);
        const n = Math.max(1, ordered.length);
        const fs = vertical ? Math.min(64, Math.floor((ch - 36) / n)) : Math.min(64, Math.floor(((cw - 36) / n) * 0.90));
        ctx.font = `700 ${fs}px "STKaiti", "KaiTi", "Songti SC", "Noto Serif SC", "SimSun", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ordered.forEach((gk, idx) => {
          const chStr = kitCharMap[gk] || '閣';
          const px = vertical ? cw * 0.5 : (18 + ((idx + 0.5) / n) * (cw - 36));
          const py = vertical ? (18 + ((idx + 0.5) / n) * (ch - 36)) : ch * 0.52;
          ctx.fillStyle = 'rgba(0,0,0,0.48)';
          ctx.fillText(chStr, px + 2, py + 2.5);
          ctx.fillStyle = css(fg);
          ctx.fillText(chStr, px, py);
        });
        const t = new THREE.CanvasTexture(canvas);
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 4;
        t.needsUpdate = true;
        return t;
      }
    }
    const w = vertical ? 48 : 156, h = vertical ? 116 : 50;
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = ((h - 1 - y) * w + x) * 4;
        const border = x < 3 || x >= w - 3 || y < 3 || y >= h - 3 || x === 5 || x === w - 6 || y === 5 || y === h - 6;
        const c = border ? fg : bg;
        data[idx] = c[0]; data[idx + 1] = c[1]; data[idx + 2] = c[2]; data[idx + 3] = 255;
      }
    }
    if (vertical) {
      const slotH = Math.floor((h - 24) / Math.max(1, ordered.length));
      ordered.forEach((gk, i) => {
        const rows = kitGlyphs[gk];
        const gh = Math.min(36, slotH - 4), gw = 28;
        const bx = Math.floor((w - gw) * 0.5), by = 12 + i * slotH + Math.floor((slotH - gh) * 0.5);
        for (let py = 0; py < gh; py++) {
          const r = rows[Math.min(11, Math.floor((py / gh) * 12))];
          for (let px = 0; px < gw; px++) {
            if (r[Math.min(11, Math.floor((px / gw) * 12))] !== '1') continue;
            const idx = ((h - 1 - (by + py)) * w + (bx + px)) * 4;
            data[idx] = fg[0]; data[idx + 1] = fg[1]; data[idx + 2] = fg[2];
          }
        }
      });
    } else {
      const slotW = Math.floor((w - 20) / Math.max(1, ordered.length));
      ordered.forEach((gk, i) => {
        const rows = kitGlyphs[gk];
        const gw = Math.min(34, slotW - 6), gh = 30;
        const bx = 10 + i * slotW + Math.floor((slotW - gw) * 0.5), by = 10;
        for (let py = 0; py < gh; py++) {
          const r = rows[Math.min(11, Math.floor((py / gh) * 12))];
          for (let px = 0; px < gw; px++) {
            if (r[Math.min(11, Math.floor((px / gw) * 12))] !== '1') continue;
            const idx = ((h - 1 - (by + py)) * w + (bx + px)) * 4;
            data[idx] = fg[0]; data[idx + 1] = fg[1]; data[idx + 2] = fg[2];
          }
        }
      });
    }
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  const plaqueFrameMat = new THREE.MeshStandardMaterial({ color: 0x3b281c, roughness: 0.72, metalness: 0.08, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.015 });
  const towerPlaqueFace = new THREE.MeshStandardMaterial({ map: makeKitPlaqueTex(['cloud', 'sky', 'tower']), roughness: 0.48, metalness: 0.24 });
  const skybridgePlaqueFace = new THREE.MeshStandardMaterial({ map: makeKitPlaqueTex(['fly', 'rainbow', 'pavilion'], [88, 24, 20], [242, 198, 86]), roughness: 0.48, metalness: 0.24 });
  const towerBannerMat = new THREE.MeshStandardMaterial({ map: makeKitPlaqueTex(['wine'], [178, 52, 36], [244, 208, 108], true), roughness: 0.80, side: THREE.DoubleSide });

  sharedKitMaterials = {
    towerPlaque: [plaqueFrameMat, plaqueFrameMat, plaqueFrameMat, plaqueFrameMat, towerPlaqueFace, towerPlaqueFace],
    skybridgePlaque: [plaqueFrameMat, plaqueFrameMat, plaqueFrameMat, plaqueFrameMat, skybridgePlaqueFace, skybridgePlaqueFace],
    towerBanner: towerBannerMat,
    marbleLight: new THREE.MeshStandardMaterial({
      color: 0xd8d4c6,
      roughness: 0.84,
      map: tex.ashlarMap,
      bumpMap: tex.ashlarBump,
      bumpScale: 0.018,
    }),
    marbleWarm: new THREE.MeshStandardMaterial({
      color: 0xcac3b2,
      roughness: 0.86,
      map: tex.ashlarMap,
      bumpMap: tex.ashlarBump,
      bumpScale: 0.024,
    }),
    bluestone: new THREE.MeshStandardMaterial({
      color: 0x7c8682,
      roughness: 0.90,
      map: tex.ashlarMap,
      bumpMap: tex.ashlarBump,
      bumpScale: 0.035,
    }),
    ashlarDark: new THREE.MeshStandardMaterial({
      color: 0x616c6e,
      roughness: 0.92,
      map: tex.ashlarMap,
      bumpMap: tex.ashlarBump,
      bumpScale: 0.045,
    }),
    cragStone: new THREE.MeshStandardMaterial({
      color: 0xa6b8b0,
      roughness: 0.85,
      vertexColors: true,
      map: tex.cragRockMap,
      bumpMap: tex.cragRockMap,
      bumpScale: 0.065,
    }),
    cypressDark: new THREE.MeshStandardMaterial({ color: 0x453528, roughness: 0.88, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.024 }),
    cedarWarm: new THREE.MeshStandardMaterial({ color: 0x765538, roughness: 0.84, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.022 }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0x943529, roughness: 0.74, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.014 }),
    palaceOchre: new THREE.MeshStandardMaterial({
      color: 0x984430,
      roughness: 0.88,
      map: tex.plasterMap,
      bumpMap: tex.plasterBump,
      bumpScale: 0.016,
    }),
    whitePlaster: new THREE.MeshStandardMaterial({
      color: 0xe5dfd2,
      roughness: 0.90,
      map: tex.plasterMap,
      bumpMap: tex.plasterBump,
      bumpScale: 0.014,
    }),
    glazedCeladon: new THREE.MeshStandardMaterial({
      color: 0x2f585e,
      roughness: 0.54,
      metalness: 0.12,
      map: tex.tileMap,
      bumpMap: tex.tileBump,
      bumpScale: 0.040,
      side: THREE.DoubleSide,
    }),
    greyTile: new THREE.MeshStandardMaterial({
      color: 0x37434a,
      roughness: 0.82,
      map: tex.tileMap,
      bumpMap: tex.tileBump,
      bumpScale: 0.038,
      side: THREE.DoubleSide,
    }),
    amberGlazeTile: new THREE.MeshStandardMaterial({
      color: 0x705332,
      roughness: 0.60,
      metalness: 0.10,
      map: tex.tileMap,
      bumpMap: tex.tileBump,
      bumpScale: 0.040,
      side: THREE.DoubleSide,
    }),
    darkWalnut: new THREE.MeshStandardMaterial({ color: 0x523927, roughness: 0.84, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.022 }),
    plaqueFrame: plaqueFrameMat,
    ridgeDark: new THREE.MeshStandardMaterial({ color: 0x2c363c, roughness: 0.76, map: tex.ashlarMap, bumpMap: tex.ashlarBump, bumpScale: 0.02 }),
    goldTrim: new THREE.MeshStandardMaterial({ color: 0xcfa243, roughness: 0.42, metalness: 0.44 }),
    bronzePatina: new THREE.MeshStandardMaterial({ color: 0x4e6655, roughness: 0.44, metalness: 0.60 }),
    xuanPaperGlow: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.latticeWindowMap,
      bumpMap: tex.latticeWindowBump,
      bumpScale: 0.032,
      emissive: 0xc27a2c,
      emissiveMap: tex.latticeWindowMap,
      emissiveIntensity: 0.30,
      roughness: 0.66,
    }),
    ginkgoBark: new THREE.MeshStandardMaterial({ color: 0x524234, roughness: 0.90, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.035 }),
    ginkgoCanopyDeep: new THREE.MeshStandardMaterial({ color: 0xc88e1e, roughness: 0.80, side: THREE.DoubleSide }),
    ginkgoCanopyGold: new THREE.MeshStandardMaterial({ color: 0xe4b530, roughness: 0.78, side: THREE.DoubleSide }),
    ginkgoCanopyBright: new THREE.MeshStandardMaterial({ color: 0xf4cf56, roughness: 0.75, side: THREE.DoubleSide }),
    cypressLeafDeep: new THREE.MeshStandardMaterial({ color: 0x204534, roughness: 0.84, side: THREE.DoubleSide }),
    cypressLeafJade: new THREE.MeshStandardMaterial({ color: 0x3b6d4c, roughness: 0.82, side: THREE.DoubleSide }),
    mapleLeafDeep: new THREE.MeshStandardMaterial({ color: 0x9b3322, roughness: 0.82, side: THREE.DoubleSide }),
    mapleLeafAmber: new THREE.MeshStandardMaterial({ color: 0xd46a28, roughness: 0.80, side: THREE.DoubleSide }),
    camphorLeafDeep: new THREE.MeshStandardMaterial({ color: 0x2b573b, roughness: 0.84, side: THREE.DoubleSide }),
    camphorLeafBright: new THREE.MeshStandardMaterial({ color: 0x568955, roughness: 0.80, side: THREE.DoubleSide }),
    lanternSilkRed: new THREE.MeshStandardMaterial({
      color: 0xc93b29,
      emissive: 0x962515,
      emissiveIntensity: 0.42,
      roughness: 0.62,
    }),
  };
  return sharedKitMaterials;
}

// ============================================================================
// 1. 宋式《营造法式》九脊歇山顶 / 反宇悬山顶高精度曲面几何缓存
//    - 含举折凹曲屋面、四角翼角飞檐起翘、瓦垄微起伏，彻底告别呆板平三角屋顶！
// ============================================================================
const xieshanRoofCache = new Map();

export function getCurvedXieshanRoofGeometries(width, depth, height) {
  const key = `${width.toFixed(2)}_${depth.toFixed(2)}_${height.toFixed(2)}`;
  if (xieshanRoofCache.has(key)) return xieshanRoofCache.get(key);

  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const ridgeHalfZ = Math.max(halfD * 0.42, halfD - Math.min(halfW * 0.62, halfD * 0.54));
  const gableShoulderY = height * 0.52;

  const positions = [];
  const uvs = [];
  const indices = [];

  const pushGrid = (rows, cols, evalPt, flip = false) => {
    const base = positions.length / 3;
    for (let r = 0; r <= rows; r++) {
      const tr = r / rows;
      for (let c = 0; c <= cols; c++) {
        const tc = c / cols;
        const [px, py, pz] = evalPt(tr, tc);
        positions.push(px, py, pz);
        uvs.push(tc * 4, tr * 3);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = base + r * (cols + 1) + c;
        const b = a + 1;
        const d = a + (cols + 1);
        const e = d + 1;
        if (!flip) indices.push(a, b, d, b, e, d);
        else indices.push(a, d, b, b, d, e);
      }
    }
  };

  // 左右两坡主瓦面（自正脊/山花博风下沿凹曲滑向两侧飞檐，四角翼角反宇昂起）
  for (const sideX of [-1, 1]) {
    pushGrid(9, 10, (tx, tzRaw) => {
      const tz = tzRaw * 2 - 1; // -1 .. 1
      const zSpanAtTop = ridgeHalfZ + (halfD - ridgeHalfZ) * Math.pow(tx, 0.85);
      const z = tz * (zSpanAtTop + 0.32 * tx);
      const x = sideX * (halfW + 0.28) * tx;
      const concave = height * Math.pow(1 - tx, 1.48) + height * 0.15 * Math.pow(tx, 5.2) - 0.03;
      const cornerFactor = Math.pow(tx, 2.0) * Math.pow(Math.abs(tz), 2.5);
      const cornerLift = height * 0.22 * cornerFactor;
      const cornerFlareX = sideX * 0.16 * cornerFactor;
      const cornerFlareZ = Math.sign(tz) * 0.16 * cornerFactor;
      const tileRipple = 0.012 * Math.sin(z * 11.5) * tx;
      return [x + cornerFlareX, concave + cornerLift + tileRipple, z + cornerFlareZ];
    }, sideX < 0);
  }

  // 前后两坡歇山抢檐裙坡（自山花底脚 gableShoulderY 凹曲滑向前后檐口与翼角）
  for (const sideZ of [-1, 1]) {
    pushGrid(6, 10, (ty, txRaw) => {
      const tx = txRaw * 2 - 1; // -1 .. 1
      const topHalfW = halfW * (1 - gableShoulderY / Math.max(0.2, height)) * 1.06;
      const xAtRow = THREE.MathUtils.lerp(topHalfW, halfW + 0.28, ty) * tx;
      const zAtRow = sideZ * THREE.MathUtils.lerp(ridgeHalfZ, halfD + 0.32, ty);
      const concave = gableShoulderY * Math.pow(1 - ty, 1.38) + height * 0.12 * Math.pow(ty, 4.8) - 0.03;
      const cornerFactor = Math.pow(ty, 2.0) * Math.pow(Math.abs(tx), 2.5);
      const cornerLift = height * 0.22 * cornerFactor;
      const flareX = Math.sign(tx) * 0.16 * cornerFactor;
      const flareZ = sideZ * 0.16 * cornerFactor;
      const tileRipple = 0.012 * Math.sin(xAtRow * 11.5) * ty;
      return [xAtRow + flareX, concave + cornerLift + tileRipple, zAtRow + flareZ];
    }, sideZ > 0);
  }

  const tileGeom = new THREE.BufferGeometry();
  tileGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  tileGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  tileGeom.setIndex(indices);
  tileGeom.computeVertexNormals();

  // 歇山内凹木雕山花面 + 博风板 + 悬鱼 + 正脊鸱吻 + 弧形垂脊戗脊 + 实体厚檐封板/闭合檐底木望板/飞檐椽头/圆形瓦当！
  const trimParts = [];
  const topHalfW = halfW * (1 - gableShoulderY / Math.max(0.2, height)) * 1.04;
  const eaveThick = clamp(height * 0.085, 0.11, 0.22);

  // 辅助：为屋面四向曲面檐口补齐「实体封檐厚边 + 闭合檐底木望板 + 飞檐椽头 + 圆形瓦当」（源自 threejs-architecture-effects 工艺规范）
  const evalSideX = (sideX, tx, tz) => {
    const zSpanAtTop = ridgeHalfZ + (halfD - ridgeHalfZ) * Math.pow(tx, 0.85);
    const z = tz * (zSpanAtTop + 0.32 * tx);
    const x = sideX * (halfW + 0.28) * tx;
    const concave = height * Math.pow(1 - tx, 1.48) + height * 0.15 * Math.pow(tx, 5.2) - 0.03;
    const cornerFactor = Math.pow(tx, 2.0) * Math.pow(Math.abs(tz), 2.5);
    return [
      x + sideX * 0.16 * cornerFactor,
      concave + height * 0.22 * cornerFactor,
      z + Math.sign(tz) * 0.16 * cornerFactor,
    ];
  };
  const evalSideZ = (sideZ, ty, tx) => {
    const topHW = halfW * (1 - gableShoulderY / Math.max(0.2, height)) * 1.06;
    const xAtRow = THREE.MathUtils.lerp(topHW, halfW + 0.28, ty) * tx;
    const zAtRow = sideZ * THREE.MathUtils.lerp(ridgeHalfZ, halfD + 0.32, ty);
    const concave = gableShoulderY * Math.pow(1 - ty, 1.38) + height * 0.12 * Math.pow(ty, 4.8) - 0.03;
    const cornerFactor = Math.pow(ty, 2.0) * Math.pow(Math.abs(tx), 2.5);
    return [
      xAtRow + Math.sign(tx) * 0.16 * cornerFactor,
      concave + height * 0.22 * cornerFactor,
      zAtRow + sideZ * 0.16 * cornerFactor,
    ];
  };
  const buildStrip = (rows, cols, evalFn, flip = false) => {
    const pArr = [], uArr = [], iArr = [];
    for (let r = 0; r <= rows; r++) {
      const tr = r / rows;
      for (let c = 0; c <= cols; c++) {
        const tc = c / cols;
        const [px, py, pz] = evalFn(tr, tc);
        pArr.push(px, py, pz);
        uArr.push(tc * 3, tr * 2);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c, b = a + 1, d = a + (cols + 1), e = d + 1;
        if (!flip) iArr.push(a, b, d, b, e, d);
        else iArr.push(a, d, b, b, d, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pArr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uArr, 2));
    g.setIndex(iArr);
    return g;
  };

  // 闭合檐底木望板与厚边封檐板（精简 1×4 曲面条带，保持 100% 实体厚檐观感且零面数膨胀！）
  const addDetailRafters = width >= 11.5 || depth >= 11.5;
  for (const sideX of [-1, 1]) {
    trimParts.push(buildStrip(1, 4, (tr, tc) => {
      const pt = evalSideX(sideX, 0.55 + tr * 0.45, tc * 2 - 1);
      return [pt[0], pt[1] - eaveThick, pt[2]];
    }, sideX > 0));
    trimParts.push(buildStrip(1, 4, (tr, tc) => {
      const pt = evalSideX(sideX, 1.0, tc * 2 - 1);
      return [pt[0], pt[1] - tr * eaveThick, pt[2]];
    }, sideX > 0));
    if (addDetailRafters) {
      const rafterN = clamp(Math.round((halfD * 2) / 2.6), 4, 6);
      for (let ri = 0; ri < rafterN; ri++) {
        const tz = ((ri + 0.5) / rafterN) * 2 - 1;
        if (Math.abs(tz) > 0.90) continue;
        const pOut = evalSideX(sideX, 1.0, tz);
        const rTail = new THREE.BoxGeometry(0.42, 0.09, 0.09);
        rTail.translate(pOut[0] - sideX * 0.22, pOut[1] - eaveThick - 0.04, pOut[2]);
        trimParts.push(rTail);
      }
    }
  }
  for (const sideZ of [-1, 1]) {
    trimParts.push(buildStrip(1, 4, (tr, tc) => {
      const pt = evalSideZ(sideZ, 0.50 + tr * 0.50, tc * 2 - 1);
      return [pt[0], pt[1] - eaveThick, pt[2]];
    }, sideZ < 0));
    trimParts.push(buildStrip(1, 4, (tr, tc) => {
      const pt = evalSideZ(sideZ, 1.0, tc * 2 - 1);
      return [pt[0], pt[1] - tr * eaveThick, pt[2]];
    }, sideZ < 0));
    if (addDetailRafters) {
      const rafterN = clamp(Math.round((halfW * 2) / 2.6), 4, 6);
      for (let ri = 0; ri < rafterN; ri++) {
        const tx = ((ri + 0.5) / rafterN) * 2 - 1;
        if (Math.abs(tx) > 0.90) continue;
        const pOut = evalSideZ(sideZ, 1.0, tx);
        const rTail = new THREE.BoxGeometry(0.09, 0.09, 0.42);
        rTail.translate(pOut[0], pOut[1] - eaveThick - 0.04, pOut[2] - sideZ * 0.22);
        trimParts.push(rTail);
      }
    }
  }

  // 正脊（微向两端翘起的弧形瓦脊）+ 两端高耸卷尾「鸱吻」
  const mainRidgeSegs = 6;
  for (let s = 0; s < mainRidgeSegs; s++) {
    const t0 = (s / mainRidgeSegs) * 2 - 1;
    const t1 = ((s + 1) / mainRidgeSegs) * 2 - 1;
    const tm = (t0 + t1) * 0.5;
    const segLen = ((t1 - t0) * ridgeHalfZ) + 0.06;
    const ry = height + 0.06 + 0.08 * tm * tm;
    const rBox = new THREE.BoxGeometry(0.22, 0.22, segLen);
    rBox.rotateX(-tm * 0.08);
    rBox.translate(0, ry, tm * ridgeHalfZ);
    trimParts.push(rBox);
  }
  for (const sz of [-1, 1]) {
    const chiwenBase = new THREE.BoxGeometry(0.24, 0.46, 0.30);
    chiwenBase.translate(0, height + 0.31, sz * (ridgeHalfZ + 0.02));
    trimParts.push(chiwenBase);
    const chiwenTail = new THREE.BoxGeometry(0.18, 0.42, 0.22);
    chiwenTail.rotateX(sz * -0.38);
    chiwenTail.translate(0, height + 0.60, sz * (ridgeHalfZ - 0.09));
    trimParts.push(chiwenTail);
    const chiwenFin = new THREE.BoxGeometry(0.12, 0.20, 0.26);
    chiwenFin.rotateX(sz * 0.42);
    chiwenFin.translate(0, height + 0.78, sz * (ridgeHalfZ - 0.02));
    trimParts.push(chiwenFin);
  }

  // 四条歇山垂脊 + 四条三段曲弧戗脊 + 翼角上卷翘头与仙人走兽
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const dx1 = sx * topHalfW;
      const dy1 = gableShoulderY - height;
      const len1 = Math.hypot(dx1, dy1) + 0.12;
      const barge = new THREE.BoxGeometry(len1, 0.18, 0.16);
      barge.rotateZ(Math.atan2(dy1, dx1));
      barge.translate(dx1 * 0.5, (height + gableShoulderY) * 0.5 - 0.02, sz * (ridgeHalfZ + 0.08));
      trimParts.push(barge);

      // 曲弧两段戗脊（严格贴合反宇举折曲线，翼角末端优雅上翘！）
      const hipPts = [0, 0.52, 1.0].map(u => {
        const pt = evalSideZ(sz, u, sx);
        return new THREE.Vector3(pt[0], pt[1] + 0.08 + 0.06 * Math.pow(u, 3), pt[2]);
      });
      for (let hi = 0; hi < hipPts.length - 1; hi++) {
        const a = hipPts[hi], b = hipPts[hi + 1];
        const dir = b.clone().sub(a);
        const qLen = dir.length() + 0.05;
        const qiang = new THREE.BoxGeometry(0.14, 0.14, qLen);
        const qMesh = new THREE.Mesh(qiang);
        qMesh.position.copy(a).addScaledVector(dir, 0.5);
        qMesh.lookAt(b);
        qMesh.updateMatrix();
        qiang.applyMatrix4(qMesh.matrix);
        trimParts.push(qiang);
      }
      // 翼角挑翘尾饰
      const tipEnd = hipPts[hipPts.length - 1];
      const tipUp = new THREE.BoxGeometry(0.11, 0.24, 0.11);
      tipUp.rotateZ(-sx * 0.36);
      tipUp.rotateX(sz * 0.36);
      tipUp.translate(tipEnd.x + sx * 0.04, tipEnd.y + 0.11, tipEnd.z + sz * 0.04);
      trimParts.push(tipUp);

      // 翼角翘头走兽小脊饰
      for (const bt of [0.72, 0.92]) {
        const pt = evalSideZ(sz, bt, sx);
        const beast = new THREE.ConeGeometry(0.068, 0.20, 4);
        beast.translate(pt[0], pt[1] + 0.21, pt[2]);
        trimParts.push(beast);
      }
    }
  }

  // 前后歇山深退暗木「山花板」与雕花「悬鱼」垂饰（取代一切刺眼大黄三角板！）
  for (const sz of [-1, 1]) {
    const gz = sz * (ridgeHalfZ - 0.08);
    const shanhua = new THREE.BufferGeometry();
    shanhua.setAttribute('position', new THREE.Float32BufferAttribute([
      -topHalfW, gableShoulderY - 0.04, gz,
      topHalfW, gableShoulderY - 0.04, gz,
      0, height - 0.02, gz,
    ], 3));
    shanhua.setIndex(sz > 0 ? [0, 1, 2] : [0, 2, 1]);
    shanhua.computeVertexNormals();
    trimParts.push(shanhua);

    // 悬鱼雕饰
    const xuanyu = new THREE.ConeGeometry(0.16, 0.42, 4);
    xuanyu.rotateX(Math.PI);
    xuanyu.translate(0, height - 0.26, sz * (ridgeHalfZ + 0.12));
    trimParts.push(xuanyu);
  }

  const normalizedTrim = trimParts.map(g => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.uv) {
      const cnt = nonIdx.attributes.position.count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    nonIdx.computeVertexNormals();
    return nonIdx;
  });
  const trimGeom = mergeGeometries(normalizedTrim, false);

  const built = { tileGeom, trimGeom };
  xieshanRoofCache.set(key, built);
  return built;
}

const xuanshanRoofCache = new Map();

export function getCurvedXuanshanRoofGeometries(width, depth, height) {
  const key = `${width.toFixed(2)}_${depth.toFixed(2)}_${height.toFixed(2)}`;
  if (xuanshanRoofCache.has(key)) return xuanshanRoofCache.get(key);

  const halfW = width * 0.5;
  const halfD = depth * 0.5;
  const overhangZ = 0.34;
  const positions = [];
  const uvs = [];
  const indices = [];
  const segX = 9, segZ = 7;

  for (const side of [-1, 1]) {
    const offset = positions.length / 3;
    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const x = side * (halfW + 0.18) * tx;
      const baseY = height * Math.pow(1 - tx, 1.46) + height * 0.15 * Math.pow(tx, 5.2) - 0.03;
      for (let iz = 0; iz <= segZ; iz++) {
        const tz = (iz / segZ) * 2 - 1;
        const z = tz * (halfD + overhangZ);
        const cornerLift = height * 0.16 * Math.pow(tx, 2.1) * Math.pow(Math.abs(tz), 2.4);
        const ripple = 0.01 * Math.sin(z * 12) * tx;
        positions.push(x, baseY + cornerLift + ripple, z);
        uvs.push(tx * 2, (tz + 1) * 2);
      }
    }
    for (let ix = 0; ix < segX; ix++) {
      for (let iz = 0; iz < segZ; iz++) {
        const a = offset + ix * (segZ + 1) + iz;
        const b = a + 1;
        const c = a + segZ + 1;
        const d = c + 1;
        if (side === 1) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    }
  }

  const tileGeom = new THREE.BufferGeometry();
  tileGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  tileGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  tileGeom.setIndex(indices);
  tileGeom.computeVertexNormals();

  // 正脊 + 两端鸱尾 + 人字博风板 + 悬鱼 + 檐口槫木
  const trimParts = [];
  const spanZ = (halfD + overhangZ) * 2;
  const ridge = new THREE.BoxGeometry(0.20, 0.19, spanZ);
  ridge.translate(0, height + 0.03, 0);
  trimParts.push(ridge);

  for (const sz of [-1, 1]) {
    const tail = new THREE.BoxGeometry(0.18, 0.34, 0.22);
    tail.rotateX(sz * -0.26);
    tail.translate(0, height + 0.22, sz * (halfD + overhangZ - 0.08));
    trimParts.push(tail);

    const xuanyu = new THREE.ConeGeometry(0.13, 0.34, 4);
    xuanyu.rotateX(Math.PI);
    xuanyu.translate(0, height - 0.22, sz * (halfD + overhangZ - 0.04));
    trimParts.push(xuanyu);

    for (const sx of [-1, 1]) {
      const dx = sx * (halfW + 0.16);
      const dy = -height;
      const blen = Math.hypot(dx, dy) + 0.08;
      const barge = new THREE.BoxGeometry(blen, 0.14, 0.10);
      barge.rotateZ(Math.atan2(dy, dx));
      barge.translate(dx * 0.5, height * 0.5 - 0.02, sz * (halfD + overhangZ - 0.03));
      trimParts.push(barge);
    }
  }

  for (const sx of [-1, 1]) {
    // 悬山连续封檐厚木与檐槫（单盒 12 面即提供立体厚檐，避免千余栋村舍合批膨胀！）
    const fascia = new THREE.BoxGeometry(0.15, 0.16, spanZ);
    fascia.translate(sx * (halfW + 0.14), 0.01, 0);
    trimParts.push(fascia);
    if (spanZ >= 12.0) {
      const rCount = clamp(Math.round(spanZ / 2.6), 4, 6);
      for (let ri = 0; ri < rCount; ri++) {
        const tz = ((ri + 0.5) / rCount) * 2 - 1;
        const rz = tz * (halfD + overhangZ - 0.22);
        const liftY = height * 0.16 * Math.pow(Math.abs(tz), 2.4);
        const rTail = new THREE.BoxGeometry(0.34, 0.075, 0.075);
        rTail.translate(sx * (halfW - 0.02), liftY - 0.08, rz);
        trimParts.push(rTail);
      }
    }
  }

  // 内退阴影山墙三角面
  const gableTris = [];
  for (const sz of [-1, 1]) {
    const gz = sz * (halfD - 0.04);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      -halfW * 0.96, -0.02, gz,
      halfW * 0.96, -0.02, gz,
      0, height - 0.04, gz,
    ], 3));
    g.setIndex(sz > 0 ? [0, 1, 2] : [0, 2, 1]);
    g.computeVertexNormals();
    const nonIdx = g.toNonIndexed();
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(9 * 2 / 3), 2));
    gableTris.push(nonIdx);
  }

  const normalizedTrim = trimParts.map(g => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (!nonIdx.attributes.uv) {
      const cnt = nonIdx.attributes.position.count;
      nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    nonIdx.computeVertexNormals();
    return nonIdx;
  });

  const built = {
    tileGeom,
    trimGeom: mergeGeometries(normalizedTrim, false),
    gableGeom: mergeGeometries(gableTris, false),
  };
  xuanshanRoofCache.set(key, built);
  return built;
}

// ============================================================================
// 2. 精雕北宋镇门蹲狮 & 须弥抱鼓石（3A 圆雕解剖石狮 + 16 螺髻卷鬣 + 束腰莲瓣须弥座，彻底取代粗糙块体！）
// ============================================================================
let cachedStoneLionGeoms = null;
function getStoneLionGeometries() {
  if (cachedStoneLionGeoms) return cachedStoneLionGeoms;

  const makeLion = (side = 1) => {
    const parts = [];
    const push = (geom, sx, sy, sz, px, py, pz, rx = 0, ry = 0, rz = 0) => {
      const g = geom.index ? geom.toNonIndexed() : geom.clone();
      g.scale(sx, sy, sz);
      if (rx) g.rotateX(rx);
      if (ry) g.rotateY(ry);
      if (rz) g.rotateZ(rz);
      g.translate(px, py, pz);
      if (!g.attributes.uv) {
        const pos = g.attributes.position;
        const uvArr = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          uvArr[i * 2] = (pos.getX(i) + pos.getZ(i)) * 0.9;
          uvArr[i * 2 + 1] = pos.getY(i) * 0.9;
        }
        g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      }
      g.computeVertexNormals();
      parts.push(g);
    };

    // 1) 三层雕花束腰须弥莲花宝座（带倒角下枋、束腰圭脚、仰莲台面与披巾浮雕，高 0.66m）
    push(new THREE.BoxGeometry(0.96, 0.16, 1.12), 1, 1, 1, 0, 0.08, 0);
    push(new THREE.BoxGeometry(0.84, 0.10, 0.98), 1, 1, 1, 0, 0.20, 0);
    push(new THREE.BoxGeometry(0.72, 0.22, 0.86), 1, 1, 1, 0, 0.36, 0);
    push(new THREE.BoxGeometry(0.90, 0.14, 1.06), 1, 1, 1, 0, 0.54, 0);
    push(new THREE.CylinderGeometry(0.44, 0.48, 0.08, 16), 1.0, 1.0, 1.14, 0, 0.64, 0);

    // 2) 圆雕蹲坐雄健狮躯（饱满后臀 + 弓背脊线 + 雄阔胸肌，16×12 平滑曲面！）
    push(new THREE.SphereGeometry(0.31, 16, 12), 1.02, 0.94, 1.16, 0, 0.86, -0.18);
    push(new THREE.CylinderGeometry(0.26, 0.30, 0.56, 16), 1.06, 1, 1.02, 0, 1.08, 0.02, -0.44, 0, 0);
    push(new THREE.SphereGeometry(0.29, 16, 12), 1.14, 1.04, 0.98, 0, 1.26, 0.14);
    // 胸前绶带铜铃项圈
    push(new THREE.TorusGeometry(0.24, 0.032, 8, 18), 1.06, 0.96, 1.0, 0, 1.32, 0.18, 1.15, 0, 0);
    push(new THREE.SphereGeometry(0.068, 12, 10), 1, 1, 1, 0, 1.24, 0.40);

    // 3) 健硕双前肢、蹲盘后腿、刻爪狮掌、绣球/幼狮与 S 形卷云花尾
    for (const legS of [-1, 1]) {
      const isBallLeg = legS === side;
      push(new THREE.CylinderGeometry(0.082, 0.072, 0.56, 12), 1, 1, 1, legS * 0.18, isBallLeg ? 0.98 : 0.92, 0.25, isBallLeg ? -0.16 : 0.06, 0, 0);
      push(new THREE.SphereGeometry(0.092, 12, 10), 1.05, 0.68, 1.32, legS * 0.18, isBallLeg ? 0.82 : 0.70, isBallLeg ? 0.31 : 0.30);
      // 蹲盘后股与后爪
      push(new THREE.SphereGeometry(0.18, 12, 10), 0.78, 1.05, 1.22, legS * 0.25, 0.82, -0.22, 0.25, 0, 0);
      push(new THREE.SphereGeometry(0.085, 10, 8), 1.0, 0.65, 1.28, legS * 0.25, 0.70, -0.08);
    }
    // 雕花绣球（足下镇球）
    push(new THREE.SphereGeometry(0.14, 14, 12), 1, 1, 1, side * 0.18, 0.76, 0.32);
    // S 形上扬莲云狮尾
    push(new THREE.TorusGeometry(0.16, 0.045, 8, 14, Math.PI * 1.35), 1, 1, 1, 0, 0.98, -0.45, 0, Math.PI * 0.5, 0.45);
    push(new THREE.SphereGeometry(0.085, 10, 8), 0.9, 1.2, 0.9, 0, 1.15, -0.42);

    // 4) 威严圆雕狮首（微向御道内侧顾盼！圆润阔吻、高眉骨、双耳、张口含珠 + 双圈 16 螺髻鬃毛！）
    const headYaw = -side * 0.24;
    push(new THREE.SphereGeometry(0.255, 16, 14), 1.10, 1.02, 1.06, 0, 1.56, 0.18, 0.06, headYaw, 0);
    // 圆润上吻、鼻梁与微张下颌（彻底取代尖角方块盒吻！）
    push(new THREE.SphereGeometry(0.145, 14, 12), 1.16, 0.74, 1.12, -side * 0.04, 1.52, 0.36, 0.08, headYaw, 0);
    push(new THREE.SphereGeometry(0.115, 12, 10), 1.08, 0.64, 1.02, -side * 0.04, 1.41, 0.34, 0.18, headYaw, 0);
    push(new THREE.SphereGeometry(0.055, 10, 8), 1, 1, 1, -side * 0.04, 1.46, 0.42); // 口中含宝珠
    // 高耸威严眉弓与立耳
    for (const es of [-1, 1]) {
      push(new THREE.SphereGeometry(0.062, 10, 8), 1.2, 0.75, 0.9, es * 0.11 - side * 0.02, 1.66, 0.34, 0, headYaw, 0);
      push(new THREE.SphereGeometry(0.058, 10, 8), 0.75, 1.15, 0.85, es * 0.22, 1.72, 0.16, 0, headYaw, -es * 0.28);
    }
    // 16 颗双圈精雕螺旋莲花鬃毛螺髻
    for (let ring = 0; ring < 2; ring++) {
      const n = ring === 0 ? 9 : 7;
      const rad = ring === 0 ? 0.255 : 0.215;
      const zOff = ring === 0 ? 0.05 : -0.05;
      for (let k = 0; k < n; k++) {
        const a = (k / (n - 1)) * Math.PI * 1.15 - Math.PI * 0.575;
        push(
          new THREE.SphereGeometry(0.068, 9, 8),
          1, 1, 0.92,
          Math.sin(a) * rad,
          1.56 + Math.cos(a) * (rad * 0.82),
          zOff,
        );
      }
    }
    return mergeGeometries(parts, false);
  };

  // 抱鼓石（须弥座 + 浑圆雕花石鼓 + 卷草披肩）
  const drumParts = [];
  const pushD = (geom, px, py, pz, rx = 0, ry = 0, rz = 0) => {
    const g = geom.index ? geom.toNonIndexed() : geom.clone();
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(px, py, pz);
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    g.computeVertexNormals();
    drumParts.push(g);
  };
  pushD(new THREE.BoxGeometry(0.46, 0.18, 0.96), 0, 0.09, 0);
  pushD(new THREE.BoxGeometry(0.38, 0.20, 0.82), 0, 0.28, 0);
  pushD(new THREE.BoxGeometry(0.44, 0.12, 0.92), 0, 0.44, 0);
  pushD(new THREE.CylinderGeometry(0.36, 0.36, 0.32, 16), 0, 0.82, 0.06, 0, 0, Math.PI * 0.5);
  pushD(new THREE.CylinderGeometry(0.14, 0.14, 0.38, 12), 0, 0.82, 0.06, 0, 0, Math.PI * 0.5);
  pushD(new THREE.BoxGeometry(0.34, 0.46, 0.32), 0, 0.72, -0.26, -0.24, 0, 0);
  const drumGeom = mergeGeometries(drumParts, false);

  cachedStoneLionGeoms = {
    leftLion: makeLion(-1),
    rightLion: makeLion(1),
    drumGeom,
  };
  return cachedStoneLionGeoms;
}

export function addSongGuardianLionPair(parent, zPos, halfSpan = 2.6, scale = 1.0, mat = null) {
  const km = getSongArchKitMaterials();
  const { leftLion, rightLion } = getStoneLionGeometries();
  const useMat = mat ?? km.marbleLight;
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(side < 0 ? leftLion : rightLion, useMat);
    m.position.set(side * halfSpan, 0, zPos);
    m.scale.setScalar(scale);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }
}

export function addSongDrumStonePair(parent, zPos, halfSpan = 1.85, scale = 1.0, mat = null) {
  const km = getSongArchKitMaterials();
  const { drumGeom } = getStoneLionGeometries();
  const useMat = mat ?? km.marbleWarm;
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(drumGeom, useMat);
    m.position.set(side * halfSpan, 0, zPos);
    m.scale.setScalar(scale);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }
}

// ============================================================================
// 3. 宋画虬枝盘根「千年古银杏」与「古刹道院古柏/红枫/古樟」（纯叶片疏簇，零球体团块！）
// ============================================================================
function pushFanLeaf(posArr, uvArr, idxArr, ox, oy, oz, yaw, pitch, roll, len, fanWidth, notch = 0.14) {
  const start = posArr.length / 3;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);

  // 叶片局部坐标轴：forward 沿叶柄伸展，right 为扇面展开，up 为叶面微拱法向
  const fx = cp * cy, fy = sp, fz = cp * sy;
  const rx0 = -sy, rz0 = cy;
  const ux0 = -sp * cy, uy0 = cp, uz0 = -sp * sy;
  const rx = rx0 * cr + ux0 * sr;
  const ry = uy0 * sr;
  const rz = rz0 * cr + uz0 * sr;
  const ux = -rx0 * sr + ux0 * cr;
  const uy = uy0 * cr;
  const uz = -rz0 * sr + uz0 * cr;

  const hw = fanWidth * 0.5;
  const arch = len * 0.12;
  // 银杏折扇双裂叶（5 顶点：叶柄基点 + 左扇翼 + 左前裂峰 + 中央微凹缺刻 + 右前裂峰/右扇翼）
  posArr.push(
    ox, oy, oz,
    ox + fx * len * 0.82 - rx * hw + ux * arch,
    oy + fy * len * 0.82 - ry * hw + uy * arch,
    oz + fz * len * 0.82 - rz * hw + uz * arch,
    ox + fx * len * 1.02 - rx * hw * 0.36 + ux * arch * 0.45,
    oy + fy * len * 1.02 - ry * hw * 0.36 + uy * arch * 0.45 - len * 0.05,
    oz + fz * len * 1.02 - rz * hw * 0.36 + uz * arch * 0.45,
    ox + fx * len * (1 - notch) + ux * arch * 0.3,
    oy + fy * len * (1 - notch) + uy * arch * 0.3 - len * 0.04,
    oz + fz * len * (1 - notch) + uz * arch * 0.3,
    ox + fx * len * 0.90 + rx * hw + ux * arch,
    oy + fy * len * 0.90 + ry * hw + uy * arch - len * 0.03,
    oz + fz * len * 0.90 + rz * hw + uz * arch,
  );
  uvArr.push(0.5, 0, 0, 0.85, 0.28, 1, 0.52, 0.88, 1, 0.9);
  idxArr.push(
    start, start + 1, start + 2,
    start, start + 2, start + 3,
    start, start + 3, start + 4,
  );
}

function pushPointedSprayLeaf(posArr, uvArr, idxArr, ox, oy, oz, yaw, pitch, len, width) {
  const start = posArr.length / 3;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const dx = cp * cy, dy = sp, dz = cp * sy;
  const sx = -sy, sz = cy;
  const hw = width * 0.5;
  posArr.push(
    ox, oy, oz,
    ox + dx * len * 0.46 - sx * hw, oy + dy * len * 0.46 + width * 0.16, oz + dz * len * 0.46 - sz * hw,
    ox + dx * len, oy + dy * len - len * 0.09, oz + dz * len,
    ox + dx * len * 0.46 + sx * hw, oy + dy * len * 0.46 + width * 0.16, oz + dz * len * 0.46 + sz * hw,
  );
  uvArr.push(0.5, 0, 0, 0.5, 0.5, 1, 1, 0.5);
  idxArr.push(start, start + 1, start + 2, start, start + 2, start + 3);
}

function finalizeAiryFoliageGeometry(posArr, uvArr, idxArr) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  geo.setIndex(idxArr);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const v = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nrm.count; i++) {
    v.fromBufferAttribute(nrm, i);
    if (v.y < 0) v.negate();
    v.lerp(up, 0.48).normalize();
    nrm.setXYZ(i, v.x, v.y, v.z);
  }
  const nonIdx = geo.toNonIndexed();
  geo.dispose();
  return nonIdx;
}

let cachedGinkgoSprayVariants = null;
function getGinkgoFanSprayGeometries() {
  if (cachedGinkgoSprayVariants) return cachedGinkgoSprayVariants;
  cachedGinkgoSprayVariants = [0, 1, 2].map(variant => {
    const pos = [], uv = [], idx = [];
    // 每个疏簇由 3 组错落小枝叶轮（共 27 片独立折扇银杏叶）构成，疏影透光，彻底告别圆球！
    const subHubs = [
      [0, 0, 0, 1.0],
      [0.34, 0.09, 0.18, 0.84],
      [-0.32, -0.05, -0.16, 0.82],
    ];
    subHubs.forEach(([hx, hy, hz, sc], hIdx) => {
      const count = 9;
      for (let i = 0; i < count; i++) {
        const seed = variant * 31 + hIdx * 11 + i;
        const yaw = (i / count) * TAU + hash2(seed, 1) * 0.42;
        const pitch = 0.34 - (i % 3) * 0.24 + (hash2(seed, 2) - 0.5) * 0.18;
        const roll = (hash2(seed, 3) - 0.5) * 0.55;
        const rOff = (0.06 + (i % 2) * 0.11) * sc;
        const ox = hx + Math.cos(yaw) * rOff;
        const oy = hy + ((i % 3) - 1) * 0.055 * sc;
        const oz = hz + Math.sin(yaw) * rOff;
        const len = (0.36 + hash2(seed, 4) * 0.16) * sc;
        const width = len * (0.92 + hash2(seed, 5) * 0.22);
        pushFanLeaf(pos, uv, idx, ox, oy, oz, yaw, pitch, roll, len, width, 0.16);
      }
    });
    return finalizeAiryFoliageGeometry(pos, uv, idx);
  });
  return cachedGinkgoSprayVariants;
}

let cachedFallenGinkgoScatter = null;
function getFallenGinkgoScatterGeometry() {
  if (cachedFallenGinkgoScatter) return cachedFallenGinkgoScatter;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < 44; i++) {
    const a = hash2(i * 13, 1) * TAU;
    const r = 0.35 + Math.sqrt(hash2(i * 17, 2)) * 2.15;
    const lx = Math.cos(a) * r;
    const lz = Math.sin(a) * r;
    const yaw = hash2(i * 23, 3) * TAU;
    const len = 0.13 + (i % 3) * 0.04;
    pushFanLeaf(pos, uv, idx, lx, 0.025 + (i % 4) * 0.004, lz, yaw, 0.04, 0, len, len * 0.95, 0.14);
  }
  cachedFallenGinkgoScatter = finalizeAiryFoliageGeometry(pos, uv, idx);
  return cachedFallenGinkgoScatter;
}

function addTaperedLimb(parent, pA, pB, rBot, rTop, mat, radial = 6) {
  const vA = new THREE.Vector3(pA[0], pA[1], pA[2]);
  const vB = new THREE.Vector3(pB[0], pB[1], pB[2]);
  const dir = vB.clone().sub(vA);
  const len = Math.max(0.02, dir.length());
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, radial), mat);
  m.position.copy(vA).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function buildAncientGnarledGinkgo(parent, x, y, z, scale = 1.0, seed = 1) {
  const km = getSongArchKitMaterials();
  const sprays = getGinkgoFanSprayGeometries();
  const g = new THREE.Group();
  g.name = 'ancient-gnarled-ginkgo';
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  g.rotation.y = hash2(seed, 11) * TAU;
  parent.add(g);

  const add = (geom, mat, pos, rot = null, scl = null) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // 八角青石古树围栏树池 + 树下零星散落金扇叶（摒弃整块黄圆饼！）
  add(new THREE.CylinderGeometry(1.58, 1.68, 0.32, 8), km.bluestone, [0, 0.14, 0]);
  add(new THREE.CylinderGeometry(1.36, 1.42, 0.35, 8), km.ashlarDark, [0, 0.14, 0]);
  const fallen = add(getFallenGinkgoScatterGeometry(), km.ginkgoCanopyGold, [0, 0.01, 0]);
  fallen.castShadow = false;

  // 苍劲板根 + 曲折收分三段主干
  for (let r = 0; r < 5; r++) {
    const a = (r / 5) * TAU + 0.35;
    addTaperedLimb(g, [Math.cos(a) * 0.56, 0.06, Math.sin(a) * 0.56], [Math.cos(a) * 0.18, 0.88, Math.sin(a) * 0.18], 0.21, 0.10, km.ginkgoBark, 6);
  }
  addTaperedLimb(g, [0, 0.05, 0], [0.08, 1.85, -0.04], 0.44, 0.32, km.ginkgoBark, 8);
  addTaperedLimb(g, [0.08, 1.78, -0.04], [-0.08, 3.35, 0.07], 0.31, 0.21, km.ginkgoBark, 8);
  addTaperedLimb(g, [-0.08, 3.25, 0.07], [0.05, 4.75, -0.04], 0.20, 0.11, km.ginkgoBark, 7);

  // 六大斜逸鹿角主枝 + 二级分叉细枝 + 疏朗透光金扇叶簇（枝干清晰穿插，零球形叶团！）
  const boughs = [
    { a: 0.18, tilt: 0.78, len: 2.35, y0: 2.55, r: 0.145 },
    { a: 1.24, tilt: 0.72, len: 2.50, y0: 2.85, r: 0.140 },
    { a: 2.32, tilt: 0.80, len: 2.28, y0: 2.70, r: 0.135 },
    { a: 3.46, tilt: 0.74, len: 2.42, y0: 3.05, r: 0.138 },
    { a: 4.52, tilt: 0.76, len: 2.32, y0: 2.92, r: 0.132 },
    { a: 5.48, tilt: 0.58, len: 2.18, y0: 3.55, r: 0.120 },
  ];
  const leafMats = [km.ginkgoCanopyDeep, km.ginkgoCanopyGold, km.ginkgoCanopyBright];

  boughs.forEach((b, idx) => {
    const p0 = [0, b.y0, 0];
    const p1 = [
      Math.cos(b.a) * Math.sin(b.tilt) * b.len,
      b.y0 + Math.cos(b.tilt) * b.len,
      Math.sin(b.a) * Math.sin(b.tilt) * b.len,
    ];
    addTaperedLimb(g, p0, p1, b.r, b.r * 0.54, km.ginkgoBark, 6);

    // 每条主枝再分出两道鹿角二级细枝，撑开透气树冠
    for (const forkSign of [-1, 1]) {
      const fa = b.a + forkSign * (0.44 + (idx % 2) * 0.08);
      const subLen = 1.22 + (idx % 3) * 0.14;
      const startFrac = forkSign < 0 ? 0.64 : 0.88;
      const s0 = [
        p1[0] * startFrac,
        THREE.MathUtils.lerp(p0[1], p1[1], startFrac),
        p1[2] * startFrac,
      ];
      const s1 = [
        s0[0] + Math.cos(fa) * subLen * 0.86,
        s0[1] + subLen * (forkSign < 0 ? 0.56 : 0.44),
        s0[2] + Math.sin(fa) * subLen * 0.86,
      ];
      addTaperedLimb(g, s0, s1, b.r * 0.52, b.r * 0.24, km.ginkgoBark, 5);

      add(
        sprays[(idx + (forkSign > 0 ? 1 : 0)) % 3],
        leafMats[(idx + (forkSign > 0 ? 2 : 0)) % 3],
        [s1[0], s1[1] + 0.06, s1[2]],
        [(forkSign * 0.08), fa, 0],
        [1.18, 0.92, 1.15],
      );
    }

    // 主枝梢头扇叶疏簇
    add(
      sprays[(idx + 2) % 3],
      leafMats[(idx + 1) % 3],
      [p1[0] * 1.05, p1[1] + 0.10, p1[2] * 1.05],
      [0.05, b.a + 0.3, 0],
      [1.24, 0.95, 1.20],
    );
  });

  // 顶部三叉冲霄冠梢（露干透空，金叶扶疏）
  for (let t = 0; t < 3; t++) {
    const ta = (t / 3) * TAU + 0.45;
    const tip = [Math.cos(ta) * 0.92, 5.58 + (t % 2) * 0.26, Math.sin(ta) * 0.92];
    addTaperedLimb(g, [0.04, 4.55, -0.03], tip, 0.10, 0.045, km.ginkgoBark, 5);
    add(
      sprays[t % 3],
      leafMats[(t + 1) % 3],
      [tip[0], tip[1] + 0.08, tip[2]],
      [0, ta, 0],
      [1.28, 0.96, 1.25],
    );
  }
  add(sprays[0], km.ginkgoCanopyBright, [0.04, 6.02, -0.02], [0, 0.9, 0], [1.32, 0.94, 1.28]);

  return g;
}

let cachedSanctuarySprays = null;
function getSanctuarySprayGeometries() {
  if (cachedSanctuarySprays) return cachedSanctuarySprays;
  // 1) 禅院古柏水平羽鳞叶疏簇（扁平横展车轮细叶，绝不用球体）
  const cPos = [], cUv = [], cIdx = [];
  const cypressHubs = [
    [0, 0, 0, 1.0],
    [0.42, 0.04, 0.16, 0.82],
    [-0.38, -0.03, -0.18, 0.80],
    [0.08, 0.11, -0.34, 0.76],
  ];
  cypressHubs.forEach(([hx, hy, hz, sc], hIdx) => {
    for (let i = 0; i < 8; i++) {
      const yaw = (i / 8) * TAU + hIdx * 0.55;
      const pitch = 0.14 - (i % 2) * 0.18;
      const ox = hx + Math.cos(yaw) * 0.08 * sc;
      const oz = hz + Math.sin(yaw) * 0.08 * sc;
      pushPointedSprayLeaf(cPos, cUv, cIdx, ox, hy + (i % 2) * 0.03, oz, yaw, pitch, 0.48 * sc, 0.19 * sc);
    }
  });

  // 2) 山寺丹枫/古樟「攒三聚五」夹叶点疏簇
  const bPos = [], bUv = [], bIdx = [];
  const broadHubs = [
    [0, 0.02, 0, 1.0],
    [0.36, 0.10, 0.22, 0.86],
    [-0.35, 0.06, -0.20, 0.84],
  ];
  broadHubs.forEach(([hx, hy, hz, sc], hIdx) => {
    for (let i = 0; i < 7; i++) {
      const yaw = (i / 7) * TAU + hIdx * 0.68;
      const pitch = 0.28 - (i % 3) * 0.22;
      const ox = hx + Math.cos(yaw) * 0.10 * sc;
      const oz = hz + Math.sin(yaw) * 0.10 * sc;
      pushPointedSprayLeaf(bPos, bUv, bIdx, ox, hy + (i % 2) * 0.04, oz, yaw, pitch, 0.44 * sc, 0.24 * sc);
    }
  });

  cachedSanctuarySprays = {
    cypress: finalizeAiryFoliageGeometry(cPos, cUv, cIdx),
    broadleaf: finalizeAiryFoliageGeometry(bPos, bUv, bIdx),
  };
  return cachedSanctuarySprays;
}

export function buildSanctuaryAncientTree(parent, x, y, z, {
  kind = 'cypress', // 'cypress' | 'maple' | 'camphor'
  scale = 1.0,
  seed = 1,
} = {}) {
  const km = getSongArchKitMaterials();
  const sprays = getSanctuarySprayGeometries();
  const g = new THREE.Group();
  g.name = `sanctuary-ancient-${kind}`;
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  g.rotation.y = hash2(seed, 19) * TAU;
  parent.add(g);

  const barkMat = kind === 'cypress' ? km.cypressDark : km.ginkgoBark;
  const sprayGeo = kind === 'cypress' ? sprays.cypress : sprays.broadleaf;
  const matDeep = kind === 'cypress'
    ? km.cypressLeafDeep
    : (kind === 'maple' ? km.mapleLeafDeep : km.camphorLeafDeep);
  const matBright = kind === 'cypress'
    ? km.cypressLeafJade
    : (kind === 'maple' ? km.mapleLeafAmber : km.camphorLeafBright);

  const lean = (hash2(seed, 3) - 0.5) * 0.55;
  // 曲折盘虬三段主干
  addTaperedLimb(g, [0, -0.12, 0], [lean * 0.35, 1.85, 0.08], 0.32, 0.23, barkMat, 7);
  addTaperedLimb(g, [lean * 0.35, 1.78, 0.08], [lean * 0.65, 3.55, -0.06], 0.22, 0.15, barkMat, 7);
  addTaperedLimb(g, [lean * 0.65, 3.48, -0.06], [lean * 0.42, 5.05, 0.04], 0.14, 0.075, barkMat, 6);

  // 五层横斜鹿角分叉侧枝 + 疏朗分层叶簇
  const limbSpecs = [
    { y0: 2.15, a: 0.2, reach: 2.05, rise: 0.72, r: 0.11 },
    { y0: 2.65, a: 2.25, reach: 2.15, rise: 0.82, r: 0.105 },
    { y0: 3.18, a: 4.15, reach: 1.95, rise: 0.88, r: 0.098 },
    { y0: 3.72, a: 1.18, reach: 1.78, rise: 0.92, r: 0.090 },
    { y0: 4.25, a: 3.28, reach: 1.58, rise: 0.86, r: 0.082 },
    { y0: 4.65, a: 5.35, reach: 1.35, rise: 0.78, r: 0.074 },
  ];

  limbSpecs.forEach((lb, idx) => {
    const trunkX = lean * (0.35 + (idx / 6) * 0.25);
    const p0 = [trunkX, lb.y0, 0];
    const a = lb.a + (hash2(seed, idx + 7) - 0.5) * 0.35;
    const p1 = [trunkX + Math.cos(a) * lb.reach, lb.y0 + lb.rise, Math.sin(a) * lb.reach];
    addTaperedLimb(g, p0, p1, lb.r, lb.r * 0.45, barkMat, 5);

    // 二级分叉小枝
    const subA = a + (idx % 2 === 0 ? 0.56 : -0.56);
    const s0 = [(p0[0] + p1[0]) * 0.52, (p0[1] + p1[1]) * 0.52, (p0[2] + p1[2]) * 0.52];
    const s1 = [s0[0] + Math.cos(subA) * lb.reach * 0.58, s0[1] + lb.rise * 0.55, s0[2] + Math.sin(subA) * lb.reach * 0.58];
    addTaperedLimb(g, s0, s1, lb.r * 0.52, lb.r * 0.24, barkMat, 5);

    for (const [pt, yaw, isBright, sc] of [
      [p1, a, idx % 2 === 0, 1.18],
      [s1, subA, idx % 2 === 1, 1.02],
    ]) {
      const m = new THREE.Mesh(sprayGeo, isBright ? matBright : matDeep);
      m.position.set(pt[0], pt[1] + 0.05, pt[2]);
      m.rotation.set(0, yaw, 0);
      m.scale.set(sc, kind === 'cypress' ? 0.76 : 0.96, sc);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
  });

  // 冠顶双梢清疏云盖
  for (const [dx, dy, dz, yaw, mat] of [
    [lean * 0.42 + 0.32, 5.38, 0.16, 0.4, matBright],
    [lean * 0.42 - 0.36, 5.18, -0.22, 2.3, matDeep],
  ]) {
    const topM = new THREE.Mesh(sprayGeo, mat);
    topM.position.set(dx, dy, dz);
    topM.rotation.y = yaw;
    topM.scale.set(1.22, kind === 'cypress' ? 0.78 : 0.95, 1.22);
    topM.castShadow = true;
    topM.receiveShadow = true;
    g.add(topM);
  }

  return g;
}

// ============================================================================
// 4. 北宋七级八角飞檐楼阁式舍利佛塔（采用真实八角反宇飞檐 + 平坐勾栏 + 券龛 + 十三天相轮宝刹！）
// ============================================================================
export function buildSongCurvedOctagonalPagoda(parent, x, y, z, {
  tiers = 7,
  scale = 1.0,
  wallMat = null,
  trimMat = null,
  roofMat = null,
  railMat = null,
} = {}) {
  const km = getSongArchKitMaterials();
  const useWallMat = wallMat ?? km.whitePlaster;
  const useTrimMat = trimMat ?? km.vermilion;
  const useRoofMat = roofMat ?? km.greyTile;
  const useRailMat = railMat ?? km.cedarWarm;
  const group = new THREE.Group();
  group.name = 'song-octagonal-curved-pagoda';
  group.position.set(x, y, z);
  if (scale !== 1) group.scale.setScalar(scale);
  parent.add(group);

  const add = (geom, mat, pos, rotY = 0) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rotY) m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const octRot = Math.PI / 8;
  // 1) 八角束腰须弥石座 + 雕花栏板
  add(new THREE.CylinderGeometry(4.35, 4.65, 0.52, 8), km.bluestone, [0, 0.26, 0], octRot);
  add(new THREE.CylinderGeometry(3.85, 3.85, 0.46, 8), km.marbleWarm, [0, 0.75, 0], octRot);
  add(new THREE.CylinderGeometry(4.28, 4.05, 0.36, 8), km.marbleLight, [0, 1.16, 0], octRot);
  // 南面登塔垂带细阶
  for (let s = 0; s < 7; s++) {
    const sy = (s + 0.5) * (1.34 / 7);
    const sz = 4.15 + (6 - s) * 0.24;
    add(new THREE.BoxGeometry(1.65, 1.34 / 7 + 0.04, 0.28), km.marbleLight, [0, sy, sz]);
  }

  let curY = 1.34;
  for (let t = 0; t < tiers; t++) {
    const shrink = Math.pow(0.885, t);
    const bodyR = 2.88 * shrink;
    const storyH = (t === 0 ? 2.65 : 1.98) * Math.pow(0.93, t);

    // 二层以上挑出八角「平坐斗栱勾栏」回廊
    if (t > 0) {
      add(new THREE.CylinderGeometry(bodyR + 0.38, bodyR + 0.16, 0.24, 8), useTrimMat, [0, curY + 0.12, 0], octRot);
      add(new THREE.CylinderGeometry(bodyR + 0.42, bodyR + 0.42, 0.38, 8, 1, true), useRailMat, [0, curY + 0.42, 0], octRot);
      curY += 0.24;
    }

    // 八角塔身（支持普通粉墙砖塔或开宝寺褐紫铁色琉璃砖铁塔！）+ 八隅倚柱 + 普拍阑额 + 四向券门佛龛
    add(new THREE.CylinderGeometry(bodyR * 0.96, bodyR, storyH, 8), useWallMat, [0, curY + storyH * 0.5, 0], octRot);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + octRot;
      add(
        new THREE.CylinderGeometry(0.085 * shrink, 0.095 * shrink, storyH, 6),
        useTrimMat,
        [Math.cos(a) * (bodyR * 0.96), curY + storyH * 0.5, Math.sin(a) * (bodyR * 0.96)],
      );
    }
    add(new THREE.CylinderGeometry(bodyR * 1.03, bodyR * 1.01, 0.22 * shrink, 8), useTrimMat, [0, curY + storyH - 0.10, 0], octRot);
    add(new THREE.CylinderGeometry(bodyR * 1.12, bodyR * 1.02, 0.24 * shrink, 8), km.cypressDark, [0, curY + storyH + 0.10, 0], octRot);

    // 四正方向壶门券龛与暖光格扇
    for (let f = 0; f < 4; f++) {
      const fa = (f / 4) * TAU;
      const dist = bodyR * Math.cos(Math.PI / 8) * 0.97;
      const w = 0.72 * shrink;
      const h = storyH * 0.58;
      const door = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), f === 0 && t === 0 ? useTrimMat : km.xuanPaperGlow);
      door.position.set(Math.sin(fa) * dist, curY + h * 0.52, Math.cos(fa) * dist);
      door.rotation.y = fa;
      group.add(door);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.09), km.cypressDark);
      frame.position.set(Math.sin(fa) * (dist - 0.01), curY + h * 0.52, Math.cos(fa) * (dist - 0.01));
      frame.rotation.y = fa;
      group.add(frame);
    }

    // 真实八角凹曲反宇飞檐瓦顶 + 八道戗脊 + 檐角风铎
    const eaveOuterR = bodyR + 1.22 * shrink;
    const eaveRise = 0.88 * shrink + (t === tiers - 1 ? 0.42 : 0);
    const roofGeo = createOctagonalCurvedRoofGeometry({
      innerR: t === tiers - 1 ? 0.18 : bodyR * 0.76,
      outerR: eaveOuterR,
      rise: eaveRise,
      cornerLift: 0.24 * shrink,
      radialSegs: 6,
    });
    add(roofGeo, useRoofMat, [0, curY + storyH + 0.18, 0]);

    // 八条深色戗脊棱线与风铎铜铃
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + octRot;
      const r0 = t === tiers - 1 ? 0.22 : bodyR * 0.78;
      const r1 = eaveOuterR * 1.01;
      const p0 = new THREE.Vector3(Math.cos(a) * r0, curY + storyH + 0.18 + eaveRise, Math.sin(a) * r0);
      const p1 = new THREE.Vector3(Math.cos(a) * r1, curY + storyH + 0.22 + 0.20 * shrink, Math.sin(a) * r1);
      const dVec = p1.clone().sub(p0);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08 * shrink, 0.09 * shrink, dVec.length()), km.ridgeDark);
      rib.position.copy(p0).addScaledVector(dVec, 0.5);
      rib.lookAt(p1);
      group.add(rib);

      if (t < 4) {
        add(
          new THREE.ConeGeometry(0.055, 0.14, 5),
          km.bronzePatina,
          [p1.x, p1.y - 0.12, p1.z],
        );
      }
    }

    curY += storyH + eaveRise * 0.76;
  }

  // 2) 塔顶青铜覆钵 + 仰莲受花 + 十三天相轮 + 鎏金摩尼宝珠刹顶
  const spireBase = curY + 0.26;
  add(new THREE.CylinderGeometry(0.62, 0.84, 0.36, 12), km.bronzePatina, [0, spireBase, 0]);
  add(new THREE.SphereGeometry(0.56, 12, 8, 0, TAU, 0, Math.PI * 0.65), km.bronzePatina, [0, spireBase + 0.18, 0]);
  add(new THREE.CylinderGeometry(0.08, 0.16, 2.65, 10), km.goldTrim, [0, spireBase + 1.58, 0]);
  for (let r = 0; r < 7; r++) {
    const ry = spireBase + 0.68 + r * 0.24;
    const rad = 0.42 * (1 - r * 0.085);
    add(new THREE.TorusGeometry(rad, 0.032, 6, 14), km.goldTrim, [0, ry, 0]).rotation.x = Math.PI * 0.5;
  }
  add(new THREE.SphereGeometry(0.22, 10, 8), km.goldTrim, [0, spireBase + 2.68, 0]);

  return { group, topY: (spireBase + 3.05) * scale };
}

// ============================================================================
// 5. 宋式格子门 / 支摘花窗 & 斧劈皴护坡山石簇（消除方盒感与生硬地基切边！）
// ============================================================================
export function addMullionedWindowOrDoor(parent, {
  width = 1.6,
  height = 2.1,
  pos = [0, 1.05, 0],
  rotY = 0,
  isDoor = false,
  bays = 3,
  frameMat = null,
  glowMat = null,
}) {
  const km = getSongArchKitMaterials();
  const fMat = frameMat ?? km.cypressDark;
  const gMat = glowMat ?? km.xuanPaperGlow;

  const holder = new THREE.Group();
  holder.position.set(pos[0], pos[1], pos[2]);
  if (rotY) holder.rotation.y = rotY;
  parent.add(holder);

  const add = (sz, p, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(p[0], p[1], p[2]);
    holder.add(m);
  };

  // 外框上下槛与抱框立柱
  add([width + 0.10, 0.08, 0.12], [0, height * 0.5 - 0.04, 0], fMat);
  add([width + 0.10, 0.09, 0.12], [0, -height * 0.5 + 0.045, 0], fMat);

  if (isDoor) {
    // 宋式格扇门：下部雕花实木裙板（占 38%）+ 上部透光宣纸细棂格心
    const skirtH = height * 0.38;
    const upperH = height - skirtH - 0.08;
    add([width, skirtH, 0.08], [0, -height * 0.5 + skirtH * 0.5 + 0.04, 0], km.vermilion);
    add([width - 0.06, upperH, 0.06], [0, -height * 0.5 + skirtH + upperH * 0.5 + 0.04, 0], gMat);
  } else {
    add([width - 0.06, height - 0.10, 0.06], [0, 0, 0], gMat);
  }

  for (let i = 0; i <= bays; i++) {
    const lx = -width * 0.5 + (i / bays) * width;
    add([0.055, height, 0.11], [lx, 0, 0], fMat);
  }
  const hBars = isDoor ? [0.02, height * 0.24] : [-height * 0.18, height * 0.18];
  for (const hy of hBars) {
    add([width, 0.045, 0.10], [0, hy, 0], fMat);
  }
  return holder;
}

let cachedCragRockGeoms = null;
export function getCragRockGeometries() {
  if (cachedCragRockGeoms) return cachedCragRockGeoms;

  const cShadow = new THREE.Color(0x3a4549);
  const cMid = new THREE.Color(0x66716f);
  const cLight = new THREE.Color(0x8d958b);
  const cMoss = new THREE.Color(0x496950);
  const tmp = new THREE.Color();

  cachedCragRockGeoms = [0, 1, 2, 3].map(variant => {
    const parts = [];
    const slabSpecs = [
      [0.0, 0.02, 0.0, 0.56, 0.74, 1.38, 6, 0.14, -0.10],
      [-0.42, -0.10, 0.24, 0.42, 0.58, 1.05, 5, -0.18, 0.15],
      [0.44, -0.06, -0.18, 0.38, 0.54, 1.12, 6, 0.20, 0.12],
      [0.14, -0.18, 0.44, 0.44, 0.60, 0.86, 5, -0.12, -0.20],
      [-0.26, -0.14, -0.40, 0.40, 0.55, 0.94, 5, 0.16, -0.14],
      [(variant % 2 === 0 ? -0.18 : 0.22), 0.26, 0.06, 0.30, 0.44, 1.18, 5, 0.08, 0.18],
    ];

    slabSpecs.forEach(([ox, oy, oz, topR, botR, h, segs, rx, rz], idx) => {
      const h1 = hash2(variant * 13 + idx, 3);
      const h2 = hash2(variant * 17 + idx, 7);
      const cyl = new THREE.CylinderGeometry(
        topR * (0.86 + h1 * 0.28),
        botR * (0.90 + h2 * 0.26),
        h * (0.88 + h1 * 0.28),
        segs,
        2,
      );
      const pos = cyl.attributes.position;
      const shearX = (h1 - 0.5) * 0.36;
      const shearZ = (h2 - 0.5) * 0.32;
      for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        // 李唐《万壑松风图》大斧劈皴：硬朗劈削折面、斜层节理、平压入土底座
        const ang = Math.atan2(vz, vx);
        const facet = 0.84 + 0.28 * Math.cos(ang * 2.0 + variant * 1.7 + idx);
        vx = vx * facet + vy * shearX;
        vz = vz * (1.72 - facet * 0.68) + vy * shearZ;
        if (vy > h * 0.22) {
          vy -= (vx * 0.22 - vz * 0.16) * (h1 > 0.5 ? 1 : -1);
        }
        if (vy < -h * 0.28) {
          vy = vy * 0.68 - 0.08;
        }
        pos.setXYZ(i, vx, vy, vz);
      }
      cyl.rotateX(rx * (0.7 + h2 * 0.6));
      cyl.rotateY(h1 * TAU);
      cyl.rotateZ(rz * (0.7 + h1 * 0.6));
      cyl.translate(
        ox + (h1 - 0.5) * 0.18,
        oy + (h2 - 0.5) * 0.12,
        oz + (h2 - 0.5) * 0.18,
      );

      const nonIdx = cyl.toNonIndexed();
      nonIdx.computeVertexNormals();
      const nPos = nonIdx.attributes.position;
      const nNrm = nonIdx.attributes.normal;
      const colors = new Float32Array(nPos.count * 3);
      for (let i = 0; i < nPos.count; i++) {
        const py = nPos.getY(i);
        const ny = nNrm.getY(i);
        const tH = clamp((py + 0.75) / 1.65, 0, 1);
        tmp.copy(cShadow).lerp(cMid, clamp(tH * 1.25, 0, 1));
        if (tH > 0.55) {
          tmp.lerp(cLight, (tH - 0.55) * 1.5);
        }
        if (ny > 0.62 && py > 0.08) {
          tmp.lerp(cMoss, clamp((ny - 0.62) * 1.65, 0, 0.62));
        }
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      parts.push(nonIdx);
    });

    return mergeGeometries(parts, false);
  });
  return cachedCragRockGeoms;
}

export function addCraggyCliffBoulders(parent, x, y, z, {
  count = 5,
  spreadX = 4.5,
  spreadZ = 3.5,
  scale = 1.8,
  mat = null,
  seed = 1,
} = {}) {
  const km = getSongArchKitMaterials();
  const rocks = getCragRockGeometries();
  const useMat = mat ?? km.cragStone;
  for (let i = 0; i < count; i++) {
    const h1 = hash2(seed, i * 3 + 1);
    const h2 = hash2(seed, i * 5 + 2);
    const h3 = hash2(seed, i * 7 + 3);
    const m = new THREE.Mesh(rocks[i % rocks.length], useMat);
    m.position.set(
      x + (h1 - 0.5) * spreadX * 2,
      y + (h2 - 0.52) * scale * 0.48,
      z + (h3 - 0.5) * spreadZ * 2,
    );
    m.rotation.set((h2 - 0.5) * 0.22, h1 * TAU, (h3 - 0.5) * 0.22);
    m.scale.set(
      scale * (0.85 + h1 * 0.62),
      scale * (0.78 + h2 * 0.72),
      scale * (0.82 + h3 * 0.58),
    );
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }
}

// ============================================================================
// 5b. 北宋《营造法式》云形铺作斗栱（真实内凹贝塞尔云形华栱/瓜子栱 + 栌斗散斗 + 斜杀下昂 + 连续撩檐枋，整排合并为单 Mesh 零负担！）
// ============================================================================
const dougongRowCache = new Map();
let cachedCurvedGongArm = null;
function getCurvedGongArmTemplate() {
  if (cachedCurvedGongArm) return cachedCurvedGongArm;
  // 极简 6 折点宋式云形内凹拱（仅 20 三角面，保留弧腹与卷翘端头剪影，比高细分轻 10 倍！）
  const shape = new THREE.Shape();
  shape.moveTo(-0.34, 0.065);
  shape.lineTo(0.34, 0.065);
  shape.lineTo(0.28, -0.025);
  shape.lineTo(0.12, -0.105);
  shape.lineTo(-0.12, -0.105);
  shape.lineTo(-0.28, -0.025);
  shape.closePath();
  const ext = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false, steps: 1, curveSegments: 1 });
  ext.translate(0, 0, -0.06);
  const nonIdx = ext.index ? ext.toNonIndexed() : ext;
  nonIdx.computeVertexNormals();
  cachedCurvedGongArm = nonIdx;
  return cachedCurvedGongArm;
}

function getDougongRowGeometry(span, count, scale = 1.0) {
  const qSpan = Math.max(1.2, Math.round(span * 4) / 4);
  const qCount = Math.max(2, Math.round(count));
  const qScale = Math.round(scale * 20) / 20;
  const key = `${qSpan}|${qCount}|${qScale}`;
  if (dougongRowCache.has(key)) return dougongRowCache.get(key);

  const armProto = getCurvedGongArmTemplate();
  const parts = [];
  const normalizePart = g => {
    const out = g.index ? g.toNonIndexed() : g;
    if (!out.attributes.uv) {
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
    }
    if (!out.attributes.normal) out.computeVertexNormals();
    for (const k of Object.keys(out.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') out.deleteAttribute(k);
    }
    return out;
  };
  const pushBox = (sx, sy, sz, px, py, pz, rx = 0) => {
    const b = new THREE.BoxGeometry(sx * qScale, sy * qScale, sz * qScale);
    if (rx) b.rotateX(rx);
    b.translate(px, py * qScale, pz * qScale);
    parts.push(normalizePart(b));
  };
  const pushArm = (scaleX, scaleY, scaleZ, px, py, pz, ry = 0) => {
    const a = armProto.clone();
    a.scale(scaleX * qScale, scaleY * qScale, scaleZ * qScale);
    if (ry) a.rotateY(ry);
    a.translate(px, py * qScale, pz * qScale);
    parts.push(normalizePart(a));
  };

  // 贯通全跨的承重阑额与顶层撩檐枋
  pushBox(qSpan / qScale, 0.13, 0.18, 0, -0.02, 0.0);
  pushBox((qSpan / qScale) + 0.16, 0.10, 0.14, 0, 0.35, 0.28);

  for (let i = 0; i < qCount; i++) {
    const u = qCount === 1 ? 0 : (i / (qCount - 1) - 0.5);
    const bx = u * (qSpan - 0.44 * qScale);
    // 1) 坐斗（栌斗）
    pushBox(0.24, 0.14, 0.24, bx, 0.07, 0.0);
    // 2) 外跳雕弧云形令拱（仅 20 面即可呈现典型宋式斗拱弧腹剪影，面数压缩 4×！）
    pushArm(1.04, 0.92, 1.15, bx, 0.24, 0.18, 0);
    // 3) 外挑斜杀下昂嘴（进深穿插出挑，仰视立体层次分明！）
    pushBox(0.11, 0.09, 0.50, bx, 0.20, 0.29, 0.34);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  dougongRowCache.set(key, merged);
  return merged;
}

export function addDougongBracketRow(parent, {
  span = 8.0,
  width = null,
  depth = null,
  x = 0,
  y = 3.0,
  z = 0,
  rotY = 0,
  count = 5,
  countX = 5,
  countZ = 4,
  scale = 1.0,
  mat = null,
} = {}) {
  const km = getSongArchKitMaterials();
  const useMat = mat ?? km.vermilion;
  if (Number.isFinite(width) && Number.isFinite(depth)) {
    const gX = getDougongRowGeometry(width, countX, scale);
    const gZ = getDougongRowGeometry(depth, countZ, scale);
    for (const sz of [-1, 1]) {
      const mx = new THREE.Mesh(gX, useMat);
      mx.position.set(x, y, z + sz * depth * 0.5);
      mx.rotation.y = sz > 0 ? 0 : Math.PI;
      mx.castShadow = true;
      mx.receiveShadow = true;
      parent.add(mx);
    }
    for (const sx of [-1, 1]) {
      const mz = new THREE.Mesh(gZ, useMat);
      mz.position.set(x + sx * width * 0.5, y, z);
      mz.rotation.y = sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      mz.castShadow = true;
      mz.receiveShadow = true;
      parent.add(mz);
    }
    return null;
  }
  const geom = getDougongRowGeometry(span, count, scale);
  const m = new THREE.Mesh(geom, useMat);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ============================================================================
// 6. 精细宋式垂带丹陛踏道（每级高 ≤ 0.16m，配斜坡垂带石、御路雕石与莲花望柱栏杆，严禁米高方块阶梯！）
//    注：可通行台基与踏道注册表已抽离至 ./walkable-surfaces.js 并在文件顶部透传导出。
// ============================================================================

export function buildSongSteppedApproach(parent, {
  x = 0,
  z = 0,
  rotY = 0,
  zStart = 0,
  yStart = 0,
  zEnd = 4.0,
  yEnd = -1.2,
  width = 3.6,
  withSpiritWay = false,
  fixedSpan = false,
  maxSlopeRatio = 0.52,
  stepMat = null,
  railMat = null,
}) {
  const km = getSongArchKitMaterials();
  const sMat = stepMat ?? km.bluestone;
  const rMat = railMat ?? km.marbleLight;

  const drop = Math.max(0.18, yStart - yEnd);
  const rawRun = zEnd - zStart;
  const dirZ = Math.sign(rawRun) || 1;
  const minErgonomicRun = !fixedSpan && drop > 0.95 ? drop / Math.max(0.28, maxSlopeRatio) : 0.72;
  const absRun = Math.max(0.72, Math.abs(rawRun), minErgonomicRun);
  const effZEnd = zStart + dirZ * absRun;
  const stepCount = Math.max(3, Math.min(64, Math.ceil(drop / 0.155)));
  const stepRise = drop / stepCount;
  const stepDepth = absRun / stepCount;
  const slopeDeg = (Math.atan2(drop, absRun) * 180) / Math.PI;

  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  g.userData.stairMeta = { zStart, zEnd: effZEnd, drop, run: absRun, slopeDeg, stepCount };
  if (STAIR_AUDIT_LOG.length < 2500) {
    STAIR_AUDIT_LOG.push({
      parentName: parent?.name || 'unnamed',
      drop,
      run: absRun,
      slopeDeg,
      stepCount,
    });
  }
  parent.add(g);
  registerWalkableRamp(g, {
    x: 0,
    width,
    zStart,
    zEnd: effZEnd,
    yStart,
    yEnd,
    stepPad: 0.06,
  });

  const stepParts = [];
  const hasMidLanding = drop > 3.2 && stepCount >= 18;
  const landingIdx = hasMidLanding ? Math.floor(stepCount * 0.5) : -1;
  for (let i = 0; i < stepCount; i++) {
    const topY = hasMidLanding && i === landingIdx + 1
      ? yStart - (landingIdx + 0.5) * stepRise
      : yStart - (i + 0.5) * stepRise;
    const bodyH = Math.max(0.24, topY - (yEnd - 0.48));
    const sz = zStart + dirZ * (i + 0.5) * stepDepth;
    const stepBox = new THREE.BoxGeometry(width, bodyH, stepDepth + 0.06);
    stepBox.translate(0, topY - bodyH * 0.5, sz);
    stepParts.push(stepBox);
  }
  const stepMesh = new THREE.Mesh(mergeGeometries(stepParts, false), sMat);
  stepParts.forEach(p => p.dispose());
  stepMesh.castShadow = true;
  stepMesh.receiveShadow = true;
  g.add(stepMesh);

  // 两侧斜向垂带条石 + 寻杖栏杆 + 起止莲花望柱
  const pitch = Math.atan2(drop, absRun) * dirZ;
  const diagLen = Math.hypot(drop, absRun) + 0.24;
  const midY = (yStart + yEnd) * 0.5;
  const midZ = (zStart + effZEnd) * 0.5;

  for (const side of [-1, 1]) {
    const cx = side * (width * 0.5 + 0.16);
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, diagLen), rMat);
    cheek.position.set(cx, midY + 0.06, midZ);
    cheek.rotation.x = pitch;
    cheek.castShadow = true;
    g.add(cheek);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, diagLen), rMat);
    rail.position.set(cx, midY + 0.68, midZ);
    rail.rotation.x = pitch;
    g.add(rail);

    for (const [pz, py] of [[zStart, yStart], [effZEnd, yEnd]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.90, 0.24), rMat);
      post.position.set(cx, py + 0.45, pz);
      post.castShadow = true;
      g.add(post);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.10, 6), rMat);
      neck.position.set(cx, py + 0.94, pz);
      g.add(neck);
      const lotus = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.20, 6), km.goldTrim);
      lotus.position.set(cx, py + 1.07, pz);
      g.add(lotus);
    }
  }

  // 御路螭陛雕石（嵌平于石级之间，配双边压阑石与卷云浮雕，绝不突兀隆起白板！）
  if (withSpiritWay && width >= 4.2) {
    const swW = width * 0.30;
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(swW, 0.10, diagLen - 0.18), km.marbleWarm ?? rMat);
    ramp.position.set(0, midY - 0.01, midZ);
    ramp.rotation.x = pitch;
    g.add(ramp);
    for (const bs of [-1, 1]) {
      const border = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, diagLen - 0.14), km.ashlarDark ?? sMat);
      border.position.set(bs * (swW * 0.5 + 0.045), midY + 0.01, midZ);
      border.rotation.x = pitch;
      g.add(border);
    }
  }

  return g;
}

// ============================================================================
// 7. 北宋城心重檐高阁崇楼（4F~5F 樊楼式彩楼欢门飞阁）与「跨街凌空拱形天桥（飞虹复道廊桥）」
// ============================================================================
function addPerimeterBalustrade(parent, halfW, halfD, yFloor, km, openGateWidth = 0) {
  const railH = 0.72;
  const addRailRun = (len, cx, cz, alongX) => {
    if (len < 0.35) return;
    const sx = alongX ? len : 0.13;
    const sz = alongX ? 0.13 : len;
    const kerb = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.12, sz), km.cypressDark);
    kerb.position.set(cx, yFloor + 0.06, cz);
    parent.add(kerb);

    const px = alongX ? Math.max(0.18, len - 0.10) : 0.07;
    const pz = alongX ? 0.07 : Math.max(0.18, len - 0.10);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(px, 0.30, pz), km.vermilion);
    panel.position.set(cx, yFloor + 0.29, cz);
    parent.add(panel);

    const tx = alongX ? len + 0.08 : 0.15;
    const tz = alongX ? 0.15 : len + 0.08;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(tx, 0.09, tz), km.vermilion);
    topRail.position.set(cx, yFloor + railH, cz);
    parent.add(topRail);
  };

  for (const sz of [-1, 1]) {
    const z = sz * halfD;
    if (openGateWidth > 0.4) {
      const segW = halfW - openGateWidth * 0.5;
      for (const side of [-1, 1]) {
        addRailRun(segW, side * (openGateWidth * 0.5 + segW * 0.5), z, true);
        const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.15, railH + 0.18, 0.15), km.vermilion);
        gPost.position.set(side * openGateWidth * 0.5, yFloor + (railH + 0.18) * 0.5, z);
        parent.add(gPost);
      }
    } else {
      addRailRun(halfW * 2, 0, z, true);
    }
  }
  for (const sx of [-1, 1]) {
    const x = sx * halfW;
    if (openGateWidth > 0.4) {
      const segD = halfD - openGateWidth * 0.5;
      for (const side of [-1, 1]) {
        addRailRun(segD, x, side * (openGateWidth * 0.5 + segD * 0.5), false);
        const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.15, railH + 0.18, 0.15), km.vermilion);
        gPost.position.set(x, yFloor + (railH + 0.18) * 0.5, side * openGateWidth * 0.5);
        parent.add(gPost);
      }
    } else {
      addRailRun(halfD * 2, x, 0, false);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, railH + 0.20, 0.17), km.vermilion);
      post.position.set(sx * halfW, yFloor + (railH + 0.20) * 0.5, sz * halfD);
      parent.add(post);
    }
  }
}

function addHangingPalaceLantern(parent, x, y, z, km) {
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 4), km.cypressDark);
  cord.position.set(x, y - 0.17, z);
  parent.add(cord);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.08, 6), km.cypressDark);
  cap.position.set(x, y - 0.34, z);
  parent.add(cap);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.34, 6), km.lanternSilkRed);
  body.position.set(x, y - 0.53, z);
  body.castShadow = false;
  parent.add(body);
  const botRim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.06, 6), km.cypressDark);
  botRim.position.set(x, y - 0.72, z);
  parent.add(botRim);
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.018, 0.22, 5), km.goldTrim);
  tassel.position.set(x, y - 0.85, z);
  parent.add(tassel);
}

export function buildSongGrandTower({
  parent,
  x,
  y,
  z,
  yaw = 0,
  stories = 4,
  width = 10.6,
  depth = 9.0,
  style = 'northern', // 'northern' | 'jiangnan'
  stairDirs = ['+z', '-z', '+x', '-x'],
  openSouthEntrance = false,
  roof: _unusedRoof,
  mats,
  colliders = null,
  seed = 1,
}) {
  const km = getSongArchKitMaterials();
  const group = new THREE.Group();
  group.name = `song-grand-tower-${stories}f`;
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  parent.add(group);

  const addBox = (sz, pos, mat, cast = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.castShadow = cast;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  const tileMat = style === 'jiangnan'
    ? km.greyTile
    : (seed % 3 === 0 ? km.glazedCeladon : (seed % 4 === 1 ? km.amberGlazeTile : km.greyTile));
  const wallMat = style === 'jiangnan' ? km.whitePlaster : (mats?.wall ?? km.whitePlaster);

  // 1) 雕石须弥束腰高台基座（深压入地 1.4m 杜绝坡面悬空；底基顶面严格止于 plinthH - 0.22，杜绝与顶层汉白玉盖板共面 Z-fighting！）
  const plinthH = 1.24;
  addBox([width + 2.0, plinthH + 1.18, depth + 2.0], [0, (plinthH - 1.62) * 0.5, 0], km.ashlarDark);
  addBox([width + 1.68, 0.36, depth + 1.68], [0, plinthH - 0.54, 0], km.marbleWarm);
  addBox([width + 2.12, 0.22, depth + 2.12], [0, plinthH - 0.11, 0], km.marbleLight);

  const stairSet = new Set(stairDirs);
  registerWalkablePlatform(group, {
    x: 0,
    z: 0,
    width: width + 2.0,
    depth: depth + 2.0,
    topY: plinthH,
  });

  for (const dirZ of [-1, 1]) {
    const key = dirZ > 0 ? '+z' : '-z';
    if (stairSet.has(key)) {
      buildSongSteppedApproach(group, {
        x: 0,
        zStart: dirZ * (depth * 0.5 + 0.96),
        yStart: plinthH,
        zEnd: dirZ * (depth * 0.5 + 2.72),
        yEnd: 0.02,
        width: 3.3,
        withSpiritWay: false,
        stepMat: km.bluestone,
        railMat: km.marbleLight,
      });
    }
  }
  for (const dirX of [-1, 1]) {
    const key = dirX > 0 ? '+x' : '-x';
    if (stairSet.has(key)) {
      buildSongSteppedApproach(group, {
        x: 0,
        z: 0,
        rotY: Math.PI * 0.5,
        zStart: dirX * (width * 0.5 + 0.96),
        yStart: plinthH,
        zEnd: dirX * (width * 0.5 + 2.62),
        yEnd: 0.02,
        width: 2.9,
        withSpiritWay: false,
        stepMat: km.bluestone,
        railMat: km.marbleLight,
      });
    }
  }

  // 门前北宋《清明上河图》标志性「彩楼欢门」（朱红栀子灯架与镂空欢门坊）
  const frontZ = depth * 0.5 + 0.78;
  for (const hx of [-1.85, 1.85]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.085, 4.15, 6), km.vermilion);
    pole.position.set(hx, plinthH + 2.05, frontZ);
    pole.castShadow = true;
    group.add(pole);
  }
  addBox([4.15, 0.20, 0.18], [0, plinthH + 3.42, frontZ], km.vermilion);
  addBox([2.85, 0.54, 0.12], [0, plinthH + 3.78, frontZ], km.towerPlaque);
  for (const lx of [-1.45, 1.45]) {
    addHangingPalaceLantern(group, lx, plinthH + 3.36, frontZ + 0.06, km);
  }

  const floorY = [];
  const balconyHalfW = [];
  const balconyHalfD = [];

  let curY = plinthH;
  const totalStories = clamp(Math.round(stories), 3, 5);

  for (let s = 0; s < totalStories; s++) {
    const shrink = Math.pow(0.90, s);
    const w = width * shrink;
    const d = depth * shrink;
    const h = s === 0 ? 3.85 : (3.24 * Math.pow(0.94, s - 1));
    const isTop = s === totalStories - 1;

    // 二层及以上挑出四面贯通「平坐铺作斗栱 + 寻杖勾栏」观景回廊（留出跨街天桥通行豁口！）
    if (s > 0) {
      const suppW = w + 1.38;
      const suppD = d + 1.38;
      for (const sz of [-1, 1]) {
        addDougongBracketRow(group, {
          span: w,
          x: 0,
          y: curY + 0.02,
          z: sz * (d * 0.5 + 0.06),
          rotY: sz > 0 ? 0 : Math.PI,
          count: Math.max(5, Math.round(w / 1.45)),
          scale: 0.92 * shrink,
          mat: km.vermilion,
        });
      }
      for (const sx of [-1, 1]) {
        addDougongBracketRow(group, {
          span: d,
          x: sx * (w * 0.5 + 0.06),
          y: curY + 0.02,
          z: 0,
          rotY: sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
          count: Math.max(4, Math.round(d / 1.45)),
          scale: 0.92 * shrink,
          mat: km.vermilion,
        });
      }
      addBox([suppW - 0.28, 0.22, suppD - 0.28], [0, curY + 0.34, 0], km.vermilion);
      addBox([suppW + 0.22, 0.16, suppD + 0.22], [0, curY + 0.50, 0], km.cedarWarm);
      curY += 0.58;
      addPerimeterBalustrade(group, suppW * 0.5, suppD * 0.5, curY, km, s >= 2 ? 2.55 : 0);
      floorY.push(curY);
      balconyHalfW.push(suppW * 0.5);
      balconyHalfD.push(suppD * 0.5);
    } else {
      floorY.push(curY);
      balconyHalfW.push(w * 0.5 + 0.35);
      balconyHalfD.push(d * 0.5 + 0.35);
    }

    // 首层采用「副阶周匝」退进檐廊营造真实柱廊深影；若开启 openSouthEntrance，则首层改为中空四壁 + 5m 宽大敞正门供玩家入内！
    const recess = s === 0 ? 0.44 : 0.16;
    const coreW = w - recess * 2;
    const coreD = d - recess * 2;
    const coreMat = (isTop && style !== 'jiangnan') ? km.palaceOchre : wallMat;
    if (s === 0 && openSouthEntrance) {
      const wt = 0.44;
      const openW = Math.min(5.2, coreW * 0.34);
      const wingW = (coreW - openW) * 0.5;
      addBox([coreW, h, wt], [0, curY + h * 0.5, -coreD * 0.5 + wt * 0.5], coreMat); // 北壁
      addBox([wt, h, coreD], [-coreW * 0.5 + wt * 0.5, curY + h * 0.5, 0], coreMat); // 西壁
      addBox([wt, h, coreD], [coreW * 0.5 - wt * 0.5, curY + h * 0.5, 0], coreMat);  // 东壁
      for (const side of [-1, 1]) {
        const wx = side * (openW * 0.5 + wingW * 0.5);
        addBox([wingW, h, wt], [wx, curY + h * 0.5, coreD * 0.5 - wt * 0.5], coreMat);
        addBox([wingW + 0.04, h * 0.28, wt + 0.08], [wx, curY + h * 0.14, coreD * 0.5 - wt * 0.5], km.cypressDark);
      }
      addBox([openW + 0.2, 0.78, wt + 0.06], [0, curY + h - 0.39, coreD * 0.5 - wt * 0.5], km.vermilion); // 敞门额枋
    } else {
      addBox([coreW, h, coreD], [0, curY + h * 0.5, 0], coreMat);
      addBox([coreW + 0.06, h * 0.28, coreD + 0.06], [0, curY + h * 0.14, 0], km.cypressDark);
      addBox([coreW + 0.10, 0.09, coreD + 0.10], [0, curY + h * 0.29, 0], km.vermilion);
    }

    // 四面外圈朱漆檐柱
    const colXs = [-w * 0.48, -w * 0.17, w * 0.17, w * 0.48];
    const colZs = [-d * 0.48, -d * 0.17, d * 0.17, d * 0.48];
    for (const cx0 of colXs) {
      for (const cz0 of [-d * 0.48, d * 0.48]) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * shrink, 0.19 * shrink, 0.14, 7), km.marbleLight);
        base.position.set(cx0, curY + 0.07, cz0);
        group.add(base);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * shrink, 0.135 * shrink, h, 8), km.vermilion);
        col.position.set(cx0, curY + h * 0.5, cz0);
        col.castShadow = true;
        group.add(col);
      }
    }
    for (const cz0 of [colZs[1], colZs[2]]) {
      for (const cx0 of [-w * 0.48, w * 0.48]) {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * shrink, 0.19 * shrink, 0.14, 7), km.marbleLight);
        base.position.set(cx0, curY + 0.07, cz0);
        group.add(base);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * shrink, 0.135 * shrink, h, 8), km.vermilion);
        col.position.set(cx0, curY + h * 0.5, cz0);
        col.castShadow = true;
        group.add(col);
      }
    }

    // 阑额、普拍枋与檐下整排营造法式铺作斗栱！
    addBox([w + 0.26, 0.18, d + 0.26], [0, curY + h - 0.16, 0], km.vermilion);
    addBox([w + 0.44, 0.14, d + 0.44], [0, curY + h - 0.01, 0], km.cypressDark);
    for (const sz of [-1, 1]) {
      addDougongBracketRow(group, {
        span: w,
        x: 0,
        y: curY + h + 0.05,
        z: sz * (d * 0.49),
        rotY: sz > 0 ? 0 : Math.PI,
        count: Math.max(5, Math.round(w / 1.35)),
        scale: (isTop ? 1.05 : 0.92) * shrink,
        mat: km.vermilion,
      });
    }
    for (const sx of [-1, 1]) {
      addDougongBracketRow(group, {
        span: d,
        x: sx * (w * 0.49),
        y: curY + h + 0.05,
        z: 0,
        rotY: sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        count: Math.max(4, Math.round(d / 1.35)),
        scale: (isTop ? 1.05 : 0.92) * shrink,
        mat: km.vermilion,
      });
    }

    // 四面全部配齐中开间雕花格扇大门与次间直棂花窗（开启 openSouthEntrance 时留空首层正南中开间敞门洞！）
    for (const sz of [-1, 1]) {
      for (const ox of [-coreW * 0.32, 0, coreW * 0.32]) {
        const isCenterDoor = ox === 0;
        if (s === 0 && openSouthEntrance && sz > 0 && isCenterDoor) continue;
        addMullionedWindowOrDoor(group, {
          width: (isCenterDoor ? 1.92 : 1.52) * shrink,
          height: (isCenterDoor ? h * 0.76 : h * 0.50),
          pos: [ox, curY + (isCenterDoor ? h * 0.40 : h * 0.56), sz * (coreD * 0.5 + 0.04)],
          rotY: sz < 0 ? Math.PI : 0,
          isDoor: isCenterDoor,
          bays: isCenterDoor ? 4 : 3,
        });
      }
    }
    for (const sx of [-1, 1]) {
      for (const oz of [-coreD * 0.30, 0, coreD * 0.30]) {
        const isCenterDoor = oz === 0;
        addMullionedWindowOrDoor(group, {
          width: (isCenterDoor ? 1.76 : 1.38) * shrink,
          height: (isCenterDoor ? h * 0.75 : h * 0.48),
          pos: [sx * (coreW * 0.5 + 0.04), curY + (isCenterDoor ? h * 0.40 : h * 0.56), oz],
          rotY: sx * Math.PI * 0.5,
          isDoor: isCenterDoor,
          bays: isCenterDoor ? 4 : 3,
        });
      }
    }

    // 首层正门、二层与顶层四面皆悬乌木金字名楼匾额，首层门前挑出迎风锦绣大招幌
    if (s === 0 || s === 1 || isTop) {
      for (const sz of [-1, 1]) {
        const pm = new THREE.Mesh(new THREE.BoxGeometry(2.32 * shrink, 0.54 * shrink, 0.12), km.towerPlaque);
        pm.position.set(0, curY + h - 0.32, sz * (d * 0.5 + 0.15));
        if (sz < 0) pm.rotation.y = Math.PI;
        pm.castShadow = true;
        group.add(pm);
      }
      for (const sx of [-1, 1]) {
        const pm = new THREE.Mesh(new THREE.BoxGeometry(2.12 * shrink, 0.52 * shrink, 0.12), km.towerPlaque);
        pm.position.set(sx * (w * 0.5 + 0.15), curY + h - 0.32, 0);
        pm.rotation.y = sx * Math.PI * 0.5;
        pm.castShadow = true;
        group.add(pm);
      }
      if (s === 0) {
        const bpX = w * 0.5 + 0.85, bpZ = d * 0.5 + 0.85;
        const bpPole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, h * 1.55, 7), km.vermilion);
        bpPole.position.set(bpX, curY + h * 0.78, bpZ);
        bpPole.castShadow = true;
        group.add(bpPole);
        addBox([1.18, 0.06, 0.06], [bpX + 0.54, curY + h * 1.50, bpZ], km.goldTrim);
        addBox([0.86, 1.95, 0.04], [bpX + 0.58, curY + h * 1.50 - 1.02, bpZ], km.towerBanner);
      }
    }

    // 统一采用北宋真实反宇飞檐「九脊歇山顶」（腰檐紧凑利落绝不与上层天桥干涉，顶层高耸起翘！）
    const roofW = w + (isTop ? 3.25 : 2.15);
    const roofD = d + (isTop ? 3.15 : 2.05);
    const roofH = isTop ? 2.95 : (1.02 * Math.pow(0.95, s));
    const roofY = curY + h + 0.32;

    const { tileGeom, trimGeom } = getCurvedXieshanRoofGeometries(roofW, roofD, roofH);
    const tm = new THREE.Mesh(tileGeom, tileMat);
    tm.position.set(0, roofY, 0);
    tm.castShadow = true;
    tm.receiveShadow = true;
    group.add(tm);
    const trm = new THREE.Mesh(trimGeom, km.ridgeDark);
    trm.position.set(0, roofY, 0);
    trm.castShadow = true;
    group.add(trm);

    if (isTop && seed % 2 === 1) {
      const { tileGeom: crossTile, trimGeom: crossTrim } = getCurvedXieshanRoofGeometries(roofD * 0.72, roofW * 0.86, roofH * 0.76);
      const ctm = new THREE.Mesh(crossTile, tileMat);
      ctm.position.set(0, roofY + 0.08, 0);
      ctm.rotation.y = Math.PI * 0.5;
      ctm.castShadow = true;
      group.add(ctm);
      const ctrm = new THREE.Mesh(crossTrim, km.ridgeDark);
      ctrm.position.set(0, roofY + 0.08, 0);
      ctrm.rotation.y = Math.PI * 0.5;
      group.add(ctrm);
    }

    if (s === 0 || s === 2 || isTop) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addHangingPalaceLantern(
            group,
            sx * (roofW * 0.45),
            roofY + 0.06,
            sz * (roofD * 0.45),
            km,
          );
        }
      }
    }

    curY += h + (isTop ? roofH + 0.32 : 0.78);
  }

  // 攒尖鎏金覆钵相轮宝顶刹
  const finialBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.22, 8), km.goldTrim);
  finialBase.position.set(0, curY + 0.08, 0);
  group.add(finialBase);
  const finialSpire = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.72, 8), km.goldTrim);
  finialSpire.position.set(0, curY + 0.52, 0);
  group.add(finialSpire);

  if (colliders) {
    // 1) 台基实体青石墩体碰撞（低于台面 0.24m，彻底防止从台基侧面/底面钻入穿模，同时绝不影响台面漫步与登阶！）
    const cR = Math.abs(Math.cos(yaw));
    const sR = Math.abs(Math.sin(yaw));
    const pHW = (width * 0.5 + 0.80) * cR + (depth * 0.5 + 0.80) * sR;
    const pHD = (width * 0.5 + 0.80) * sR + (depth * 0.5 + 0.80) * cR;
    if (plinthH >= 0.55) {
      colliders.push({
        type: 'box',
        min: [x - pHW, y - 0.65, z - pHD],
        max: [x + pHW, y + plinthH - 0.24, z + pHD],
      });
    }
    // 2) 楼体核心实墙（若开启 openSouthEntrance 则首层按四壁分片碰撞留空 5m 南门洞供入内，二层以上全包防飞穿！）
    if (openSouthEntrance && Math.abs(yaw) < 0.01) {
      const cW0 = width - 0.88, cD0 = depth - 0.88;
      const openHalf = Math.min(2.6, cW0 * 0.17);
      const wingW = (cW0 * 0.5 - openHalf);
      const wallY0 = y + plinthH - 0.05;
      const wallY1 = y + plinthH + 3.95;
      colliders.push({ type: 'box', min: [x - cW0 * 0.5, wallY0, z - cD0 * 0.5], max: [x + cW0 * 0.5, wallY1, z - cD0 * 0.5 + 0.65] }); // 北壁
      colliders.push({ type: 'box', min: [x - cW0 * 0.5, wallY0, z - cD0 * 0.5], max: [x - cW0 * 0.5 + 0.65, wallY1, z + cD0 * 0.5] }); // 西壁
      colliders.push({ type: 'box', min: [x + cW0 * 0.5 - 0.65, wallY0, z - cD0 * 0.5], max: [x + cW0 * 0.5, wallY1, z + cD0 * 0.5] }); // 东壁
      colliders.push({ type: 'box', min: [x - cW0 * 0.5, wallY0, z + cD0 * 0.5 - 0.65], max: [x - openHalf, wallY1, z + cD0 * 0.5] }); // 南左壁
      colliders.push({ type: 'box', min: [x + openHalf, wallY0, z + cD0 * 0.5 - 0.65], max: [x + cW0 * 0.5, wallY1, z + cD0 * 0.5] }); // 南右壁
      // 二层以上高空楼体实墙
      const coreHW = width * 0.44, coreHD = depth * 0.44;
      colliders.push({ type: 'box', min: [x - coreHW, wallY1, z - coreHD], max: [x + coreHW, y + curY + 0.6, z + coreHD] });
    } else {
      const coreHW = (width * 0.44) * cR + (depth * 0.44) * sR;
      const coreHD = (width * 0.44) * sR + (depth * 0.44) * cR;
      colliders.push({
        type: 'box',
        min: [x - coreHW, y + plinthH - 0.12, z - coreHD],
        max: [x + coreHW, y + curY + 0.6, z + coreHD],
      });
    }
  }

  return {
    group,
    topY: y + curY + 0.6,
    plinthH,
    floorY: floorY.map(fy => y + fy),
    balconyHalfW,
    balconyHalfD,
  };
}

export function buildSongArchedSkybridge({
  parent,
  p0,
  p1,
  deckY,
  archRise = 2.25,
  width = 3.4,
  withPavilion = true,
  tileMat = null,
  roof: _unusedRoof = null,
  mats: _unusedMats = null,
  colliders = null,
}) {
  const km = getSongArchKitMaterials();
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  const span = Math.hypot(dx, dz);
  if (span < 3.5) return null;

  const halfSpan = span * 0.5;
  const halfW = width * 0.5;
  const midX = (p0[0] + p1[0]) * 0.5;
  const midZ = (p0[1] + p1[1]) * 0.5;
  const yaw = Math.atan2(dx, dz);

  const g = new THREE.Group();
  g.name = 'song-arched-skybridge';
  g.position.set(midX, 0, midZ);
  g.rotation.y = yaw;
  parent.add(g);

  const useTileMat = tileMat ?? km.greyTile;

  // 1) 两端精准坐落于平坐斗栱挑梁层外缘的宋式雀替牛腿支座（起拱点仅低于平坐面 0.44m，100% 高于下层屋檐绝不穿模！）
  for (const endSign of [-1, 1]) {
    const ez = endSign * halfSpan;
    const transom = new THREE.Mesh(new THREE.BoxGeometry(width + 0.24, 0.26, 0.42), km.cypressDark);
    transom.position.set(0, deckY - 0.18, ez);
    g.add(transom);
    for (const sx of [-halfW + 0.20, halfW - 0.20]) {
      addTaperedLimb(
        g,
        [sx, deckY - 0.56, ez],
        [sx, deckY - 0.12, ez - endSign * 1.35],
        0.14,
        0.12,
        km.vermilion,
        6,
      );
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.58, 0.52), km.vermilion);
      corbel.position.set(sx, deckY - 0.30, ez - endSign * 0.14);
      g.add(corbel);
    }
  }

  // 2) 《清明上河图》汴水虹桥式「双系编木飞虹主拱肋」+ 透空腹杆 + 拾级青石阶梯桥面 + 雕花朱漆寻杖勾栏
  const segs = Math.max(14, Math.min(26, Math.round(span / 1.3)));
  const evalDeckY = u => deckY + (1 - u * u) * archRise;
  const evalRibY = u => (deckY - 0.44) + (1 - u * u) * (archRise + 0.20);

  for (let i = 0; i < segs; i++) {
    const u0 = (i / segs) * 2 - 1;
    const u1 = ((i + 1) / segs) * 2 - 1;
    const um = (u0 + u1) * 0.5;
    const z0 = u0 * halfSpan;
    const z1 = u1 * halfSpan;
    const zm = um * halfSpan;

    const dy0 = evalDeckY(u0);
    const dy1 = evalDeckY(u1);
    const dym = evalDeckY(um);
    const slope = (dy1 - dy0) / Math.max(0.05, z1 - z0);
    const pitch = -Math.atan(slope);
    const deckChord = Math.hypot(z1 - z0, dy1 - dy0) + 0.08;

    const subDeck = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.16, deckChord), km.cedarWarm);
    subDeck.position.set(0, dym - 0.12, zm);
    subDeck.rotation.x = pitch;
    subDeck.castShadow = true;
    g.add(subDeck);

    const stepTread = new THREE.Mesh(new THREE.BoxGeometry(width - 0.22, 0.12, Math.abs(z1 - z0) + 0.06), km.bluestone);
    stepTread.position.set(0, dym + 0.01, zm);
    stepTread.receiveShadow = true;
    g.add(stepTread);

    const ry0 = evalRibY(u0);
    const ry1 = evalRibY(u1);
    const rym = evalRibY(um);

    for (const sx of [-halfW + 0.14, halfW - 0.14]) {
      addTaperedLimb(g, [sx, ry0, z0], [sx, ry1, z1], 0.135, 0.135, km.vermilion, 6);
      addTaperedLimb(g, [sx * 0.72, ry0 - 0.08, z0], [sx * 0.72, ry1 - 0.08, z1], 0.095, 0.095, km.cedarWarm, 5);

      if (dym - rym > 0.22) {
        addTaperedLimb(g, [sx, rym, zm], [sx, dym - 0.08, zm], 0.062, 0.062, km.cypressDark, 5);
      }

      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, deckChord), km.cypressDark);
      fascia.position.set(sx, dym - 0.10, zm);
      fascia.rotation.x = pitch;
      g.add(fascia);

      const lowSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, deckChord - 0.02), km.vermilion);
      lowSkirt.position.set(sx, dym + 0.16, zm);
      lowSkirt.rotation.x = pitch;
      g.add(lowSkirt);

      const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, deckChord), km.cedarWarm);
      midBar.position.set(sx, dym + 0.44, zm);
      midBar.rotation.x = pitch;
      g.add(midBar);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, deckChord + 0.06), km.vermilion);
      topRail.position.set(sx, dym + 0.74, zm);
      topRail.rotation.x = pitch;
      g.add(topRail);

      if (i % 2 === 0 || i === segs - 1) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.90, 0.15), km.vermilion);
        post.position.set(sx, dy0 + 0.45, z0);
        g.add(post);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.14, 6), km.goldTrim);
        cap.position.set(sx, dy0 + 0.96, z0);
        g.add(cap);
      }
    }

    if (i % 2 === 1) {
      addTaperedLimb(g, [-halfW - 0.16, rym - 0.04, zm], [halfW + 0.16, rym - 0.04, zm], 0.095, 0.095, km.cypressDark, 6);
    }
    if (i === Math.floor(segs * 0.24) || i === Math.floor(segs * 0.76)) {
      for (const sx of [-halfW - 0.16, halfW + 0.16]) {
        addHangingPalaceLantern(g, sx, dym - 0.04, zm, km);
      }
    }
  }

  const crownY = deckY + archRise;
  if (withPavilion) {
    const pavW = width + 1.05;
    const pavD = Math.min(5.2, Math.max(3.8, span * 0.22));
    const plat = new THREE.Mesh(new THREE.BoxGeometry(pavW, 0.24, pavD), km.cedarWarm);
    plat.position.set(0, crownY + 0.02, 0);
    plat.castShadow = true;
    g.add(plat);

    for (const sx of [-pavW * 0.5 + 0.18, pavW * 0.5 - 0.18]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, pavD - 0.4), km.vermilion);
      bench.position.set(sx, crownY + 0.42, 0);
      g.add(bench);
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.32, pavD - 0.3), km.vermilion);
      backrest.position.set(sx + Math.sign(sx) * 0.14, crownY + 0.70, 0);
      backrest.rotation.z = -Math.sign(sx) * 0.18;
      g.add(backrest);

      for (const sz of [-pavD * 0.44, pavD * 0.44]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 2.95, 8), km.vermilion);
        col.position.set(sx, crownY + 1.48, sz);
        col.castShadow = true;
        g.add(col);
      }

      addDougongBracketRow(g, {
        span: pavD,
        x: sx,
        y: crownY + 2.94,
        z: 0,
        rotY: sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        count: 4,
        scale: 0.78,
        mat: km.vermilion,
      });
    }
    for (const sz of [-pavD * 0.45, pavD * 0.45]) {
      addDougongBracketRow(g, {
        span: pavW,
        x: 0,
        y: crownY + 2.94,
        z: sz,
        rotY: sz > 0 ? 0 : Math.PI,
        count: 4,
        scale: 0.78,
        mat: km.vermilion,
      });
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(pavW + 0.18, 0.18, pavD + 0.18), km.vermilion);
    lintel.position.set(0, crownY + 2.86, 0);
    g.add(lintel);
    for (const sx of [-1, 1]) {
      const pm = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.46, 0.11), km.skybridgePlaque);
      pm.position.set(sx * (pavW * 0.5 + 0.11), crownY + 2.74, 0);
      pm.rotation.y = sx * Math.PI * 0.5;
      g.add(pm);
    }

    const rW = pavW + 1.95;
    const rD = pavD + 1.95;
    const { tileGeom, trimGeom } = getCurvedXieshanRoofGeometries(rW, rD, 1.75);
    const tm = new THREE.Mesh(tileGeom, useTileMat);
    tm.position.set(0, crownY + 3.16, 0);
    tm.castShadow = true;
    tm.receiveShadow = true;
    g.add(tm);
    const trm = new THREE.Mesh(trimGeom, km.ridgeDark);
    trm.position.set(0, crownY + 3.16, 0);
    trm.castShadow = true;
    g.add(trm);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addHangingPalaceLantern(g, sx * (rW * 0.44), crownY + 3.22, sz * (rD * 0.44), km);
      }
    }
  }

  // 仅在高空桥面层设置薄碰撞体（桥下净空 8~11m 完全敞开，飞剑穿桥洞、画舫行船、兵丁巡街 100% 畅行无阻！）
  if (colliders) {
    colliders.push({
      type: 'box',
      min: [Math.min(p0[0], p1[0]) - halfW, deckY - 0.35, Math.min(p0[1], p1[1]) - halfW],
      max: [Math.max(p0[0], p1[0]) + halfW, crownY + 0.45, Math.max(p0[1], p1[1]) + halfW],
    });
  }

  return { group: g, crownY };
}
