import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldToScrollX } from '../scroll-world.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  getCurvedXuanshanRoofGeometries,
  addDougongBracketRow,
  addMullionedWindowOrDoor,
  addCraggyCliffBoulders,
  buildSongSteppedApproach,
  buildAncientGnarledGinkgo,
  addSongDrumStonePair,
  registerWalkablePlatform,
} from '../song-architecture-kit.js';
import { createVolumetricSmokePlumeSprite } from '../tsl/vfx-world-node.js';
import { getGlobalWindState } from '../wind-field.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
} from '../song-city-wall-kit.js';
import { createOctagonalCurvedRoofGeometry } from '../song-pagoda.js';
import { buildSongFigure, buildAnimatedSongWalker } from '../song-creatures.js';
import { buildSongGentryManor, buildRuralLandlordEstate, getSongCityLandmarkMaterials } from '../song-city-landmarks.js';
import {
  addSongBambooClump,
  evalJinxiLongCanalX,
  evalJinxiLongCanalHalfW,
  evalJinxiInnerLakePt,
  JINXI_INNER_LAKE_CENTER,
} from '../plains-and-basins.js';
import {
  getWaterfrontPropMaterials,
  addAshlarRevetmentBlock,
  addWickerFishTrap,
  populateOrganicLotusDrifts,
} from '../waterfront-kit.js';
import { buildJiangnanPleasureBarge } from '../song-treasure-ships.js';

export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const hash2 = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

// ============================================================================
// 1. 12×12 正统北宋繁体楷书牌匾 / 帥字牙旗 / 射圃红心箭靶 DataTexture 生成器
//    横匾一律遵循古制【自右向左】排字，六面材质独立包边，Node 与 WebGL 100% 通用
// ============================================================================
const WONDER_GLYPHS = {
  帥: [
    '001000001000', '011100111110', '010000101010', '011110101010',
    '010010101010', '011110101010', '010000101010', '011110101010',
    '010010001000', '011110001000', '010000001000', '100000001000',
  ],
  宋: [
    '000001100000', '000000100000', '011111111110', '010000000010',
    '000001100000', '011111111110', '000011110000', '000101101000',
    '001001100100', '010001100010', '100001100001', '000001100000',
  ],
  振: [
    '001001111110', '001001000000', '111101011110', '001001000000',
    '001101111110', '011001001010', '101001001100', '001001011010',
    '001001010101', '001010011001', '011010010000', '001001000000',
  ],
  武: [
    '001111001010', '000000001001', '111111111110', '000001001000',
    '001001111000', '001001001000', '001001001000', '001001000100',
    '001111000101', '111000000011', '000000000001', '000000000000',
  ],
  營: [
    '001010010100', '010101101010', '001000000100', '111111111111',
    '100111111001', '000100001000', '000111111000', '000001000000',
    '001111111100', '001000000100', '001111111100', '001000000100',
  ],
  軍: [
    '011111111110', '010001100010', '001111111100', '000001100000',
    '001111111100', '001001100100', '001111111100', '001001100100',
    '001111111100', '111111111111', '000001100000', '000001100000',
  ],
  器: [
    '011110011110', '010010010010', '011110011110', '000001100000',
    '111111111111', '000110011000', '011000000110', '100000000001',
    '011110011110', '010010010010', '011110011110', '000000000000',
  ],
  庫: [
    '000001100000', '011111111111', '010000100000', '010111111110',
    '010000100000', '010011111100', '010010100100', '010011111100',
    '010010100100', '010111111110', '100000100000', '100000100000',
  ],
  糧: [
    '010100111110', '101010101010', '001000111110', '111110000000',
    '011101111111', '101010111110', '001000101010', '001000111110',
    '001000001000', '001000111110', '001001111111', '001000000000',
  ],
  倉: [
    '000001100000', '000110011000', '011001100110', '100111111001',
    '001000000100', '001111111100', '001000000100', '001111111100',
    '001000000000', '010011111100', '010010000100', '100011111100',
  ],
  桃: [
    '001001001000', '001011001010', '111101011100', '001011001000',
    '011101001100', '101011001010', '001010001001', '001100010001',
    '001000100001', '001001001001', '001010001111', '001000000000',
  ],
  花: [
    '000100001000', '111111111111', '000100001000', '001100010000',
    '011000010010', '101000010100', '001000011000', '001000010000',
    '001000010001', '001000010001', '001000001111', '000000000000',
  ],
  島: [
    '000011000000', '001111111000', '001000001000', '001111111000',
    '001000000000', '001111111110', '001000000010', '001111110010',
    '000010000010', '010010010010', '011111110110', '000000000000',
  ],
  山: [
    '000001100000', '000001100000', '000001100000', '011001100110',
    '011001100110', '011001100110', '011001100110', '011001100110',
    '011001100110', '011111111110', '011000000110', '000000000000',
  ],
  莊: [
    '000100001000', '111111111111', '000100001000', '001010001000',
    '011010111110', '001110001000', '000010001000', '011010001000',
    '001110111111', '010010000000', '100010000000', '000000000000',
  ],
  落: [
    '000100001000', '111111111111', '000100001000', '010001100000',
    '001011111100', '100001001000', '010000110000', '001011001110',
    '101001111100', '010001000100', '100001111100', '000000000000',
  ],
  英: [
    '000100001000', '111111111111', '000100101000', '001111111100',
    '001000100100', '001000100100', '111111111111', '000001100000',
    '000011010000', '000110001100', '011000000011', '000000000000',
  ],
  軒: [
    '001000011111', '111110000100', '011100000100', '010100111111',
    '011100000100', '010100000100', '011100000100', '111111000100',
    '001000000100', '001000000100', '001000000100', '000000000000',
  ],
  聽: [
    '111110001000', '010100111110', '011100001000', '010100111110',
    '011100101010', '111110111110', '001010000100', '011100101010',
    '010100100101', '011100100001', '000100011110', '000000000000',
  ],
  濤: [
    '010000001000', '001001111110', '100000001000', '010001111100',
    '001011111111', '100000010000', '010001111110', '001000000100',
    '010011111111', '100001010100', '100000001100', '000000000000',
  ],
  亭: [
    '000001100000', '011111111110', '000111111000', '000100001000',
    '000111111000', '111111111111', '100000000001', '001111111100',
    '000001100000', '000001100000', '000011100000', '000000000000',
  ],
  參: [
    '000011000000', '000100100000', '001111110100', '010100011010',
    '111100111111', '000011100000', '000110110000', '011001100110',
    '100011000001', '001100110000', '010001100000', '000110000000',
  ],
  合: [
    '000001100000', '000010010000', '000100001000', '001011110100',
    '010000000010', '100000000001', '001111111100', '001000000100',
    '001000000100', '001000000100', '001111111100', '000000000000',
  ],
  燕: [
    '000100001000', '111111111111', '000101101000', '011010010110',
    '010011110010', '111010010011', '010011110100', '011000000111',
    '000000000000', '010010010010', '100010010001', '000000000000',
  ],
  子: [
    '011111111100', '000000001000', '000000010000', '000001100000',
    '000001100000', '111111111111', '000001100000', '000001100000',
    '000001100000', '000001100000', '000111100000', '000000000000',
  ],
  堂: [
    '001001100100', '000101101000', '111111111111', '100000000001',
    '000111111000', '000100001000', '000111111000', '000001100000',
    '001111111100', '000001100000', '111111111111', '000000000000',
  ],
  還: [
    '010011111110', '001010100110', '000011111110', '111000000000',
    '001011111110', '001001111100', '010001000100', '001001111100',
    '001000110100', '011001011010', '100111101001', '000000000000',
  ],
  施: [
    '001000010000', '000100010000', '111110111111', '001001001000',
    '001110011111', '001010101001', '001010001011', '010010001000',
    '010010001001', '100110001001', '000000000111', '000000000000',
  ],
  水: [
    '000001100000', '000001100000', '000001100100', '011101101000',
    '000101110000', '001001101000', '001001100100', '010001100010',
    '100001100001', '000001100000', '000011100000', '000000000000',
  ],
  閣: [
    '111110011111', '100010010001', '111110011111', '100010010001',
    '111110011111', '100001000001', '100010111001', '100111010001',
    '100011101001', '100111110001', '100010010011', '100011110001',
  ],
  香: [
    '000011111000', '001100100000', '111111111111', '000011110000',
    '000101101000', '011001100110', '100111111001', '000100001000',
    '000111111000', '000100001000', '000111111000', '000000000000',
  ],
  榭: [
    '001001110010', '001001010010', '111101110010', '001001011111',
    '011101111010', '101011001010', '001001111110', '001000110010',
    '001001010010', '001010010010', '001000110110', '000000000000',
  ],
  松: [
    '001000100100', '001000100100', '111101000010', '001010000001',
    '011100001000', '101010010000', '001000100100', '001001000010',
    '001001111111', '001000000001', '001000000000', '000000000000',
  ],
  風: [
    '011111111100', '010000000100', '010011110100', '010001000100',
    '010011110100', '010010100100', '010011110100', '010001010100',
    '010011111100', '100000000101', '100000000011', '000000000000',
  ],
  雲: [
    '011111111110', '000001100000', '111111111111', '100101101001',
    '001001100100', '000000000000', '001111111100', '000000000000',
    '011111111110', '000011001000', '000100000100', '001111111110',
  ],
  林: [
    '001000001000', '001000001000', '111110111111', '001000001000',
    '011100011100', '011010101100', '101010101010', '001000001001',
    '001000001000', '001000001000', '001000001000', '000000000000',
  ],
  草: [
    '000100001000', '111111111111', '000100001000', '001111111100',
    '001000000100', '001111111100', '001000000100', '001111111100',
    '111111111111', '000001100000', '000001100000', '000000000000',
  ],
  白: [
    '000001100000', '000010000000', '001111111100', '001000000100',
    '001000000100', '001111111100', '001000000100', '001000000100',
    '001000000100', '001111111100', '001000000100', '000000000000',
  ],
  鹿: [
    '000001100000', '011111111110', '010010010000', '010111111110',
    '010010010010', '010111111110', '010010010000', '010011110110',
    '010010011000', '100010010001', '100011001111', '000000000000',
  ],
  書: [
    '000001100000', '001111111100', '000001100100', '111111111111',
    '001111111100', '000001100000', '011111111110', '000000000000',
    '001111111100', '001000000100', '001111111100', '001000000100',
  ],
  院: [
    '111100001000', '100101111111', '101001000001', '110000111110',
    '101000000000', '100101111111', '111000010100', '100000010100',
    '100000100101', '100001000101', '100010000111', '000000000000',
  ],
  禮: [
    '001000111110', '111100101010', '000100111110', '001000101010',
    '011100111110', '101011111111', '001000100010', '001000111110',
    '001000010100', '001000001000', '001001111111', '000000000000',
  ],
  門: [
    '111110011111', '100010010001', '111110011111', '100010010001',
    '111110011111', '100000000001', '100000000001', '100000000001',
    '100000000001', '100000000001', '100000000011', '100000000110',
  ],
  義: [
    '000100001000', '011111111110', '000001100000', '001111111100',
    '011111111110', '000100010100', '111111111111', '000100010100',
    '011110001000', '000100011100', '011100100111', '000000000000',
  ],
  路: [
    '111100010000', '100100111110', '111101000100', '001000101000',
    '001100011000', '011000100110', '011001000001', '011000111110',
    '011100100010', '110000111110', '000000100010', '000000000000',
  ],
  大: [
    '000001100000', '000001100000', '000001100000', '111111111111',
    '000001100000', '000011110000', '000110011000', '001100001100',
    '011000000110', '110000000011', '100000000001', '000000000000',
  ],
  成: [
    '000000010010', '000000010001', '011111111110', '010000010000',
    '010000010010', '011110010010', '010010001100', '010010001100',
    '010110010110', '100000100011', '100001000001', '000000000000',
  ],
  殿: [
    '011111001110', '010001001010', '011111001010', '010101010011',
    '011111000000', '010101011110', '010101010010', '101111001100',
    '100101001100', '001001010010', '010010100001', '000000000000',
  ],
  明: [
    '011110011111', '010010010001', '010010010001', '011110011111',
    '010010010001', '010010011111', '011110010001', '000000010001',
    '000000100001', '000000100011', '000001000110', '000000000000',
  ],
  倫: [
    '001000011000', '001000100100', '011001000010', '101010111101',
    '001000000000', '001011111110', '001010101010', '001011111110',
    '001010101010', '001010101010', '001010101011', '000000000000',
  ],
  尊: [
    '000100001000', '011111111110', '010010010010', '010100001010',
    '011111111110', '010000000010', '011111111110', '000000010000',
    '111111111111', '000100010000', '000010010000', '000000110000',
  ],
  經: [
    '001001111110', '010000101010', '111101010100', '001000101010',
    '010101001001', '111100111110', '001000001000', '011100001000',
    '101010001000', '001001111111', '010100000000', '000000000000',
  ],
  博: [
    '001000001010', '001001111111', '111100111110', '001000101010',
    '001000111110', '001000101010', '001000111110', '001000000100',
    '001011111111', '001000100100', '001000010100', '000000001100',
  ],
  約: [
    '001000010000', '010000010000', '111100111110', '001001000010',
    '010100000010', '111100011010', '001000001010', '011100000010',
    '101010000010', '001000000110', '010100001100', '000000000000',
  ],
  修: [
    '001000010000', '001010100000', '011010111110', '101011010100',
    '001010001000', '001010110110', '001010001100', '001010011000',
    '001010100110', '001010001100', '001010011000', '000000000000',
  ],
  身: [
    '000001000000', '000010000000', '001111111000', '001000001000',
    '001111111000', '001000001000', '001111111010', '111111111100',
    '000000111000', '000011001000', '011100001000', '000000011000',
  ],
  齋: [
    '000001100000', '111111111111', '010101101010', '001001100100',
    '010110011010', '101001100101', '010000000010', '010111111010',
    '010001100010', '010011110010', '100101101010', '000001100010',
  ],
  觀: [
    '010100011110', '111110010010', '010100011110', '011110010010',
    '101000011110', '011110010010', '010100011110', '011110001010',
    '010100010010', '011110010010', '010000100011', '000001000000',
  ],
  德: [
    '001000001000', '010001111110', '001000001000', '011001111110',
    '101001010110', '001001111110', '001000000000', '001001111110',
    '001000000100', '001010100001', '001010111110', '000000000000',
  ],
  望: [
    '001000011110', '111110010010', '010000011110', '010000010010',
    '011110100010', '000001000110', '001111111100', '000001100000',
    '001111111100', '000001100000', '111111111111', '000000000000',
  ],
  海: [
    '010001000000', '001001111110', '100010000000', '010001111100',
    '001001010100', '100011111111', '010001010100', '001001111100',
    '010010000100', '100011111110', '100000000100', '000000001100',
  ],
  塔: [
    '001001000100', '001011111111', '111101000100', '001000011000',
    '001000100100', '001101011010', '011010000001', '100001111100',
    '000001000100', '000001000100', '000001111100', '000000000000',
  ],
  清: [
    '010000011000', '001001111110', '100000011000', '010011111111',
    '001000000000', '100001111110', '010001000010', '001001111110',
    '010001000010', '100001111110', '100001000010', '000001000110',
  ],
  音: [
    '000001100000', '011111111110', '001000000100', '000100001000',
    '111111111111', '000000000000', '001111111100', '001000000100',
    '001111111100', '001000000100', '001111111100', '000000000000',
  ],
  竹: [
    '001000001000', '001111001111', '010010010010', '100010100010',
    '000010000010', '000010000010', '000010000010', '000010000010',
    '000010000010', '000010000010', '000110000110', '000000000000',
  ],
  樓: [
    '001000010000', '001001111110', '111101010010', '001011111111',
    '011101010010', '101001111110', '001000010000', '001001111110',
    '001000100100', '001000011000', '001001100110', '000000000000',
  ],
  琴: [
    '111110011111', '001000000100', '011100001110', '001000000100',
    '111110011111', '000001100000', '000110011000', '011001100110',
    '100111111001', '000000010000', '000111100000', '000000000000',
  ],
  韻: [
    '001000111110', '111110100010', '010100111110', '111110100010',
    '000000100010', '011100101010', '010100101010', '011100111110',
    '010100010010', '011100100001', '000001000000', '000000000000',
  ],
  小: [
    '000001100000', '000001100000', '000001100000', '001001100100',
    '001001100100', '010001100010', '010001100010', '100001100001',
    '000001100000', '000001100000', '000011100000', '000000000000',
  ],
  築: [
    '001000001000', '011110011110', '100100100100', '011110111110',
    '001000101010', '011110101110', '000001100000', '111111111111',
    '000011110000', '001101101100', '110001100011', '000001100000',
  ],
  曼: [
    '001111111100', '001000000100', '001111111100', '000000000000',
    '011111111110', '010010010010', '011111111110', '001111111100',
    '000100001000', '000011110000', '011100001110', '000000000000',
  ],
  陀: [
    '111100001000', '100101111111', '101001000001', '110000000100',
    '101000011000', '100100100000', '111000100000', '100000100001',
    '100000100001', '100000011111', '100000000000', '000000000000',
  ],
};

function makePlaqueDataTexture(chars, bgHex, fgHex, borderHex, { vertical = false } = {}) {
  const n = chars.length;
  // 横匾一律自右向左书写（BoxGeometry 前后大面 u=1 为观者右侧，u=0 为观者左侧，反转字符排入左->右槽位即得正统右起横匾！）
  const ordered = vertical ? chars : [...chars].reverse();

  // 浏览器端采用 256×128 POT 楷书/宋体金箔匾额 CanvasTexture（兼顾清晰字迹与 4× 更快的显存上传）
  if (typeof document !== 'undefined') {
    const cw = vertical ? 128 : 256;
    const ch = vertical ? 256 : 128;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const hexCss = h => `#${(h & 0xffffff).toString(16).padStart(6, '0')}`;
      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0, hexCss(bgHex));
      grad.addColorStop(0.55, hexCss(bgHex));
      grad.addColorStop(1, '#120e0c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = hexCss(borderHex);
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, cw - 10, ch - 10);
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, cw - 24, ch - 24);
      const fontSize = vertical ? Math.min(60, Math.floor((ch - 36) / Math.max(1, n))) : Math.min(64, Math.floor(((cw - 36) / Math.max(1, n)) * 0.90));
      ctx.font = `700 ${fontSize}px "STKaiti", "KaiTi", "Songti SC", "Noto Serif SC", "SimSun", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ordered.forEach((chStr, idx) => {
        const px = vertical ? cw * 0.5 : (18 + ((idx + 0.5) / Math.max(1, n)) * (cw - 36));
        const py = vertical ? (18 + ((idx + 0.5) / Math.max(1, n)) * (ch - 36)) : ch * 0.52;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillText(chStr, px + 2, py + 2.5);
        ctx.fillStyle = hexCss(fgHex);
        ctx.fillText(chStr, px, py);
      });
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      return tex;
    }
  }

  const w = vertical ? 36 : Math.max(56, n * 28 + 16);
  const h = vertical ? Math.max(44, n * 28 + 16) : 34;
  const data = new Uint8Array(w * h * 4);
  const bg = [(bgHex >> 16) & 255, (bgHex >> 8) & 255, bgHex & 255];
  const fg = [(fgHex >> 16) & 255, (fgHex >> 8) & 255, fgHex & 255];
  const bd = [(borderHex >> 16) & 255, (borderHex >> 8) & 255, borderHex & 255];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isBorder = x < 2 || x >= w - 2 || y < 2 || y >= h - 2 || x === 4 || x === w - 5 || y === 4 || y === h - 5;
      const c = isBorder ? bd : bg;
      data[idx] = c[0];
      data[idx + 1] = c[1];
      data[idx + 2] = c[2];
      data[idx + 3] = 255;
    }
  }
  ordered.forEach((ch, cIdx) => {
    const rows = WONDER_GLYPHS[ch];
    if (!rows) return;
    const rowsN = rows.length;
    const colsN = rows[0].length;
    const ox = vertical ? 6 : (8 + cIdx * 28 + 2);
    const oy = vertical ? (h - 8 - (cIdx + 1) * 28 + 2) : 5;
    for (let gy = 0; gy < rowsN; gy++) {
      for (let gx = 0; gx < colsN; gx++) {
        if (rows[rowsN - 1 - gy][gx] !== '1') continue;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const px = ox + gx * 2 + dx;
            const py = oy + gy * 2 + dy;
            if (px <= 3 || px >= w - 4 || py <= 3 || py >= h - 4) continue;
            const idx = (py * w + px) * 4;
            data[idx] = fg[0];
            data[idx + 1] = fg[1];
            data[idx + 2] = fg[2];
          }
        }
      }
    }
  });
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function makeArcheryTargetTexture() {
  const s = 64;
  const data = new Uint8Array(s * s * 4);
  const cx = (s - 1) * 0.5;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const r = Math.hypot(x - cx, y - cx) / cx;
      let col = [196, 168, 112]; // 蒲草底圈
      if (r < 0.18) col = [188, 36, 30];       // 朱红靶心
      else if (r < 0.36) col = [236, 224, 198]; // 宣白二环
      else if (r < 0.54) col = [34, 42, 48];    // 玄黑三环
      else if (r < 0.72) col = [48, 92, 128];   // 靛青四环
      else if (r < 0.88) col = [188, 36, 30];   // 外朱环
      const idx = (y * s + x) * 4;
      data[idx] = col[0];
      data[idx + 1] = col[1];
      data[idx + 2] = col[2];
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makePebbleGardenPathTexture() {
  const s = 128;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = (y * s + x) * 4;
      // 江南园林「鹅卵石花街铺地」：两侧青砖压边 + 中央鹅卵石拼花与零星落英花瓣
      const edgeDist = Math.min(x, s - 1 - x);
      if (edgeDist < 12) {
        const seam = (y % 16 === 0 || edgeDist === 11) ? -22 : 0;
        const v = 116 + seam + (hash2(x, y) - 0.5) * 14;
        data[idx] = clamp(Math.round(v), 0, 255);
        data[idx + 1] = clamp(Math.round(v + 4), 0, 255);
        data[idx + 2] = clamp(Math.round(v + 3), 0, 255);
        data[idx + 3] = 255;
      } else {
        const cellX = Math.floor(x / 8);
        const cellY = Math.floor((y + (cellX % 2) * 4) / 8);
        const cx = cellX * 8 + 4;
        const cy = cellY * 8 - (cellX % 2) * 4 + 4;
        const d = Math.hypot((x - cx) * 1.05, (y - cy) * 0.92);
        const seed = hash2(cellX * 19 + 3, cellY * 29 + 7);
        if (d < 3.1) {
          if (seed > 0.94) {
            data[idx] = 236;
            data[idx + 1] = 152;
            data[idx + 2] = 176;
          } else {
            const base = 148 + (seed - 0.5) * 46;
            data[idx] = clamp(Math.round(base + 4), 0, 255);
            data[idx + 1] = clamp(Math.round(base + 3), 0, 255);
            data[idx + 2] = clamp(Math.round(base - 3), 0, 255);
          }
        } else {
          const m = 98 + (hash2(x * 2, y * 2) - 0.5) * 16;
          data[idx] = clamp(Math.round(m - 4), 0, 255);
          data[idx + 1] = clamp(Math.round(m + 6), 0, 255);
          data[idx + 2] = clamp(Math.round(m - 6), 0, 255);
        }
        data[idx + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.needsUpdate = true;
  return tex;
}

function makeDiamondFishnetTexture() {
  const s = 64;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = (y * s + x) * 4;
      const d1 = Math.abs((x + y) % 8 - 4);
      const d2 = Math.abs((x - y + 64) % 8 - 4);
      const isBorder = y < 3 || y >= s - 3;
      if (isBorder || d1 === 0 || d2 === 0) {
        const knot = (d1 === 0 && d2 === 0) ? 18 : 0;
        data[idx] = clamp(62 + knot, 0, 255);
        data[idx + 1] = clamp(86 + knot, 0, 255);
        data[idx + 2] = clamp(88 + knot, 0, 255);
        data[idx + 3] = isBorder ? 255 : 225;
      } else {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 0;
      }
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.needsUpdate = true;
  return tex;
}

function makeWovenBambooMatTexture() {
  const s = 128;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      // 人字纹劈篾竹席编织肌理（金竹篾条交错压叠阴影）
      const stripW = 8;
      const u = Math.floor(x / stripW);
      const v = Math.floor(y / stripW);
      const lx = x % stripW;
      const ly = y % stripW;
      const over = ((u + v) % 2 === 0);
      const edgeDark = over
        ? (lx === 0 || lx === stripW - 1 ? -26 : (ly < 2 ? -12 : 6))
        : (ly === 0 || ly === stripW - 1 ? -26 : (lx < 2 ? -12 : 4));
      const grain = (hash2(over ? x : y, over ? v : u) - 0.5) * 14;
      const tone = over ? 0 : -11;
      const r = clamp(Math.round(188 + tone + edgeDark + grain), 85, 232);
      const g = clamp(Math.round(162 + tone + edgeDark + grain * 0.9), 72, 208);
      const b = clamp(Math.round(104 + tone * 0.8 + edgeDark * 0.8 + grain * 0.6), 42, 148);
      const p = (y * s + x) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.needsUpdate = true;
  return tex;
}

function makeSplitBambooRoofTexture() {
  const s = 128;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    const nodeRow = (y % 32) < 3;
    for (let x = 0; x < s; x++) {
      const culmX = x % 8;
      const arch = Math.sin((culmX / 8) * Math.PI);
      const seam = culmX === 0 ? -24 : 0;
      const node = nodeRow ? -18 : 0;
      const r = clamp(Math.round(66 + arch * 26 + seam + node), 28, 118);
      const g = clamp(Math.round(92 + arch * 34 + seam + node), 42, 148);
      const b = clamp(Math.round(62 + arch * 18 + seam + node), 28, 102);
      const p = (y * s + x) * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.needsUpdate = true;
  return tex;
}

function makeSoftGlowDiscTexture() {
  const s = 32;
  const data = new Uint8Array(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (x + 0.5 - s * 0.5) / (s * 0.5);
      const dy = (y + 0.5 - s * 0.5) / (s * 0.5);
      const d = Math.hypot(dx, dy);
      const a = Math.round(Math.pow(clamp(1 - d, 0, 1), 2.2) * 255);
      const p = (y * s + x) * 4;
      data[p] = 255;
      data[p + 1] = 255;
      data[p + 2] = 240;
      data[p + 3] = a;
    }
  }
  const tex = new THREE.DataTexture(data, s, s, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let cachedWonderMats = null;
export function getWonderMaterials() {
  if (cachedWonderMats) return cachedWonderMats;
  const archTex = getSongArchTextures();
  const plaqueWoodFrame = new THREE.MeshStandardMaterial({ color: 0x2c1e16, roughness: 0.72, metalness: 0.10, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.016 });
  const plaqueRedFrame = new THREE.MeshStandardMaterial({ color: 0x6b1d17, roughness: 0.66, metalness: 0.12, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.014 });
  const mkPlaque = (chars, bg = 0x1b1512, fg = 0xe4bd58, bd = 0xc59a38, frame = plaqueWoodFrame, opts = {}) => {
    const face = new THREE.MeshStandardMaterial({
      map: makePlaqueDataTexture(chars, bg, fg, bd, opts),
      roughness: 0.44,
      metalness: 0.24,
    });
    return [frame, frame, frame, frame, face, face];
  };

  const pebbleGardenPath = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makePebbleGardenPathTexture(),
    roughness: 0.88,
  });
  pebbleGardenPath.userData.isSongRoad = true;

  cachedWonderMats = {
    palisadeWood: new THREE.MeshStandardMaterial({ color: 0x725236, roughness: 0.88, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.032 }),
    palisadeTip: new THREE.MeshStandardMaterial({ color: 0x94704c, roughness: 0.84, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.024 }),
    ropeBinding: new THREE.MeshStandardMaterial({ color: 0xa48a5c, roughness: 0.92, map: archTex.thatchMap, bumpMap: archTex.thatchBump, bumpScale: 0.028 }),
    tentCanvas: new THREE.MeshStandardMaterial({ color: 0xdfd4bc, roughness: 0.86, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.016 }),
    tentTrimCrimson: new THREE.MeshStandardMaterial({ color: 0x922a24, roughness: 0.74, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.012 }),
    tentTrimIndigo: new THREE.MeshStandardMaterial({ color: 0x2b4860, roughness: 0.76, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.012 }),
    commandTentCloth: new THREE.MeshStandardMaterial({ color: 0xd0be98, roughness: 0.80, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.016 }),
    paradeSand: new THREE.MeshStandardMaterial({ color: 0xc2ac7e, roughness: 0.94, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.028 }),
    steelBlade: new THREE.MeshStandardMaterial({ color: 0xc4ccd2, roughness: 0.28, metalness: 0.80 }),
    ironDark: new THREE.MeshStandardMaterial({ color: 0x30353a, roughness: 0.52, metalness: 0.58 }),
    redTassel: new THREE.MeshStandardMaterial({ color: 0xbc2b26, roughness: 0.68, map: archTex.thatchMap, bumpMap: archTex.thatchBump, bumpScale: 0.012 }),
    shieldFace: new THREE.MeshStandardMaterial({ color: 0x822520, roughness: 0.62, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.018 }),
    horseBay: new THREE.MeshStandardMaterial({ color: 0x744228, roughness: 0.68, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.010 }),
    horseChestnut: new THREE.MeshStandardMaterial({ color: 0x905430, roughness: 0.68, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.010 }),
    horseDapple: new THREE.MeshStandardMaterial({ color: 0xd0cac0, roughness: 0.72, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.012 }),
    horseMane: new THREE.MeshStandardMaterial({ color: 0x241d18, roughness: 0.84 }),
    saddleLeather: new THREE.MeshStandardMaterial({ color: 0x4c2c1a, roughness: 0.62, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.014 }),
    emberGlow: new THREE.MeshStandardMaterial({
      color: 0xe86a24,
      emissive: new THREE.Color(0xd94e14),
      emissiveIntensity: 0.10,
      roughness: 0.65,
    }),
    archeryTarget: new THREE.MeshStandardMaterial({
      map: makeArcheryTargetTexture(),
      roughness: 0.82,
    }),
    peachBarkAncient: new THREE.MeshStandardMaterial({ color: 0x3d2a25, roughness: 0.92, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.036 }),
    peachBark: new THREE.MeshStandardMaterial({ color: 0x4e352e, roughness: 0.88, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.030 }),
    peachBarkYoung: new THREE.MeshStandardMaterial({ color: 0x68483d, roughness: 0.84, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.024 }),
    peachBlossomCrimson: new THREE.MeshStandardMaterial({ color: 0xd14c74, roughness: 0.72, side: THREE.DoubleSide }),
    peachBlossomDeep: new THREE.MeshStandardMaterial({ color: 0xe47191, roughness: 0.72, side: THREE.DoubleSide }),
    peachBlossomSoft: new THREE.MeshStandardMaterial({ color: 0xf4a8be, roughness: 0.70, side: THREE.DoubleSide }),
    peachBlossomPale: new THREE.MeshStandardMaterial({ color: 0xfce4ec, roughness: 0.68, side: THREE.DoubleSide }),
    petalDrift: new THREE.MeshStandardMaterial({
      color: 0xf29ab4,
      roughness: 0.86,
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
    }),
    baguaJade: new THREE.MeshStandardMaterial({ color: 0x5c8074, roughness: 0.52, metalness: 0.08 }),
    yinDarkStone: new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.62 }),
    yangLightStone: new THREE.MeshStandardMaterial({ color: 0xdad6cb, roughness: 0.58 }),
    lotusPadDeep: new THREE.MeshStandardMaterial({ color: 0x356942, roughness: 0.82 }),
    lotusPadBright: new THREE.MeshStandardMaterial({ color: 0x498152, roughness: 0.80 }),
    lotusPink: new THREE.MeshStandardMaterial({ color: 0xf09cb6, roughness: 0.64 }),
    lotusWhite: new THREE.MeshStandardMaterial({ color: 0xf7efe8, roughness: 0.62 }),
    silkCurtainRose: new THREE.MeshStandardMaterial({
      color: 0xd96b84,
      roughness: 0.68,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    }),
    swallowBack: new THREE.MeshStandardMaterial({ color: 0x1e2631, roughness: 0.55 }),
    swallowBelly: new THREE.MeshStandardMaterial({ color: 0xebe6dc, roughness: 0.65 }),
    deerCoat: new THREE.MeshStandardMaterial({ color: 0xa66b3b, roughness: 0.78 }),
    deerBelly: new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.82 }),
    deerAntler: new THREE.MeshStandardMaterial({ color: 0xcab898, roughness: 0.68 }),
    fernLeaf: new THREE.MeshStandardMaterial({ color: 0x3d6e41, roughness: 0.82, side: THREE.DoubleSide }),
    mossStone: new THREE.MeshStandardMaterial({ color: 0x526b54, roughness: 0.88 }),
    forestStreamWater: new THREE.MeshStandardMaterial({
      color: 0x3f7872,
      roughness: 0.16,
      metalness: 0.12,
      transparent: true,
      opacity: 0.84,
    }),
    sunbeamShaft: new THREE.MeshBasicMaterial({
      color: 0xf4e3a4,
      transparent: true,
      opacity: 0.065,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
    // 全部繁体中文 + 自右向左横匾！
    plaqueShuai: mkPlaque(['帥'], 0x8b1e19, 0xf2cd68, 0xd8ad45, plaqueRedFrame),
    plaqueSong: mkPlaque(['宋'], 0x8b1e19, 0xf2cd68, 0xd8ad45, plaqueRedFrame),
    plaqueWu: mkPlaque(['振', '武', '營'], 0x1b1512, 0xe8c35e, 0xc89d3c),
    plaqueJunqi: mkPlaque(['軍', '器', '庫'], 0x1e1714, 0xebd078, 0xc89d3c),
    plaqueJunliang: mkPlaque(['軍', '糧', '倉'], 0x241914, 0xebd078, 0xc89d3c),
    plaqueTaohuaZhuang: mkPlaque(['清', '音', '竹', '莊'], 0x1b261c, 0xf2d478, 0xb89c46),
    plaqueTaohua: mkPlaque(['桃', '花', '島'], 0x1f1715, 0xf2c96b, 0xc99c3e),
    plaqueLuoying: mkPlaque(['落', '英', '竹', '樓'], 0x1d281e, 0xf4d67c, 0xc49c3e),
    plaqueTingtao: mkPlaque(['聽', '濤', '竹', '亭'], 0x1b2422, 0xeed488, 0xb89642),
    plaqueCanhe: mkPlaque(['參', '合', '莊'], 0x191615, 0xebd89c, 0xb89642),
    plaqueYanzi: mkPlaque(['燕', '子', '堂'], 0x191615, 0xe8c464, 0xc59a38),
    plaqueHuanshi: mkPlaque(['還', '施', '水', '閣'], 0x182126, 0xebd078, 0xc59a38),
    plaqueTingxiang: mkPlaque(['聽', '香', '水', '榭'], 0x2b171b, 0xf4d27a, 0xc99c3e, plaqueRedFrame),
    plaqueQinyun: mkPlaque(['琴', '韻', '小', '築'], 0x1b2422, 0xeed488, 0xb89642),
    plaqueMantuo: mkPlaque(['曼', '陀', '花', '莊'], 0x2c161c, 0xf4d27c, 0xc99c3e, plaqueRedFrame),
    plaqueGuanxing: mkPlaque(['觀', '星', '閣'], 0x182026, 0xf0d47e, 0xc69b3d),
    bambooCulmFresh: new THREE.MeshStandardMaterial({ color: 0x5c8448, roughness: 0.58 }),
    bambooCulmSeasoned: new THREE.MeshStandardMaterial({ color: 0x9e884e, roughness: 0.62 }),
    bambooNodeRing: new THREE.MeshStandardMaterial({ color: 0x3b522e, roughness: 0.72 }),
    bambooWovenWall: new THREE.MeshStandardMaterial({ map: makeWovenBambooMatTexture(), roughness: 0.86 }),
    bambooRoofShingle: new THREE.MeshStandardMaterial({ map: makeSplitBambooRoofTexture(), roughness: 0.78 }),
    petalFlakeMat: new THREE.MeshStandardMaterial({
      color: 0xf9aec6,
      emissive: new THREE.Color(0x4a1828),
      emissiveIntensity: 0.18,
      roughness: 0.62,
      side: THREE.DoubleSide,
    }),
    softGlowDiscTex: makeSoftGlowDiscTexture(),
    plaqueSongfeng: mkPlaque(['松', '風', '亭'], 0x1d241e, 0xdcc68a, 0x9c8650),
    plaqueYunlin: mkPlaque(['雲', '林', '草', '堂'], 0x221d17, 0xe8d08e, 0xa88a48),
    plaqueBailu: mkPlaque(['白', '鹿', '書', '院'], 0x1a2220, 0xf0d27a, 0xc69b3d),
    plaqueLiMen: mkPlaque(['禮', '門'], 0x241816, 0xedd07a, 0xc69b3d),
    plaqueYiLu: mkPlaque(['義', '路'], 0x241816, 0xedd07a, 0xc69b3d),
    plaqueDacheng: mkPlaque(['大', '成', '殿'], 0x641915, 0xf6d882, 0xd4a844, plaqueRedFrame),
    plaqueMinglun: mkPlaque(['明', '倫', '堂'], 0x241614, 0xf5d67e, 0xc99c3e),
    plaqueBoyue: mkPlaque(['博', '約', '齋'], 0x1e1a17, 0xebd07a, 0xbe953c),
    plaqueXiushen: mkPlaque(['修', '身', '齋'], 0x1e1a17, 0xebd07a, 0xbe953c),
    plaqueGuande: mkPlaque(['觀', '德', '亭'], 0x1c2420, 0xebd07a, 0xbe953c),
    plaqueZunjing: mkPlaque(['尊', '經', '閣'], 0x182024, 0xf2d680, 0xc89d3c),
    plaqueWanghai: mkPlaque(['望', '海', '塔'], 0x1c2226, 0xefd076, 0xb8933c),
    pebbleGardenPath,
    fishnetMeshMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeDiamondFishnetTexture(),
      alphaTest: 0.35,
      transparent: true,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    willowBark: new THREE.MeshStandardMaterial({ color: 0x4b3d2e, roughness: 0.91 }),
    willowFrond: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.82,
      side: THREE.DoubleSide,
    }),
    beaconFlame: new THREE.MeshStandardMaterial({
      color: 0xffcf6e,
      emissive: new THREE.Color(0xff5e18),
      emissiveIntensity: 1.35,
      roughness: 0.36,
    }),
    beaconSmoke: new THREE.MeshStandardMaterial({
      color: 0xd8dfd8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      roughness: 0.95,
    }),
    scrollPaper: new THREE.MeshStandardMaterial({ color: 0xe8dec3, roughness: 0.80 }),
  };
  return cachedWonderMats;
}

// ============================================================================
// 2. 精细化几何体缓存：老·中·青·幼多树龄宋画夹叶桃花冠（绝不用球体！）、多树种古木、战马、梅花鹿、春燕
// ============================================================================
let cachedWonderGeoms = null;
export function getWonderGeometries() {
  if (cachedWonderGeoms) return cachedWonderGeoms;

  const buildLimbInto = (arr, p0, p1, r0, r1, segs = 6) => {
    const v0 = new THREE.Vector3(...p0);
    const v1 = new THREE.Vector3(...p1);
    const dir = v1.clone().sub(v0);
    const len = dir.length();
    const cyl = new THREE.CylinderGeometry(r1, r0, len, segs);
    const mid = v0.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cyl.applyQuaternion(q);
    cyl.translate(mid.x, mid.y, mid.z);
    arr.push(cyl);
  };

  // 1A) 千年虬干古桃（苍劲板根 + 卧龙斜倚粗干 + 八道盘曲横展老枝 + 九团层叠繁花云盖，绝无圆球感！）
  const ancTrunkParts = [];
  for (let r = 0; r < 4; r++) {
    const ra = (r / 4) * TAU + 0.45;
    buildLimbInto(ancTrunkParts, [Math.cos(ra) * 0.56, -0.20, Math.sin(ra) * 0.56], [Math.cos(ra) * 0.14, 0.58, Math.sin(ra) * 0.14], 0.16, 0.11, 5);
  }
  buildLimbInto(ancTrunkParts, [0, -0.18, 0], [0.32, 1.32, 0.12], 0.36, 0.27, 8);
  buildLimbInto(ancTrunkParts, [0.30, 1.24, 0.10], [-0.18, 2.38, -0.16], 0.25, 0.18, 7);
  buildLimbInto(ancTrunkParts, [-0.16, 2.30, -0.15], [0.46, 3.45, 0.18], 0.17, 0.10, 6);
  const ancBoughs = [
    [[0.26, 1.18, 0.08], [1.65, 2.05, 0.62], [2.42, 2.48, 0.92], 0.16, 0.09, 0.048],
    [[0.22, 1.42, 0.06], [-1.52, 2.28, 0.78], [-2.28, 2.68, 1.16], 0.15, 0.085, 0.045],
    [[-0.10, 2.05, -0.10], [-1.38, 2.96, -1.15], [-2.05, 3.35, -1.68], 0.14, 0.08, 0.042],
    [[-0.08, 2.18, -0.12], [1.28, 3.12, -1.08], [1.96, 3.52, -1.58], 0.135, 0.078, 0.040],
    [[0.18, 2.85, 0.04], [1.45, 3.78, 0.88], [2.02, 4.05, 1.24], 0.12, 0.07, 0.038],
    [[0.22, 2.95, 0.06], [-0.95, 3.92, 0.64], [-1.42, 4.22, 0.96], 0.115, 0.068, 0.036],
    [[0.42, 3.38, 0.16], [0.58, 4.36, -0.46], [0.72, 4.65, -0.78], 0.10, 0.06, 0.034],
  ];
  ancBoughs.forEach(([p0, p1, p2, r0, r1, r2]) => {
    buildLimbInto(ancTrunkParts, p0, p1, r0, r1, 6);
    buildLimbInto(ancTrunkParts, p1, p2, r1, r2, 5);
  });
  const ancientPeachTrunkGeom = mergeGeometries(ancTrunkParts, false);
  ancTrunkParts.forEach(g => g.dispose());

  const ancBlossomParts = [];
  const ancHubs = [
    [2.32, 2.56, 0.88, 1.18],
    [-2.18, 2.76, 1.12, 1.14],
    [-1.96, 3.44, -1.62, 1.12],
    [1.88, 3.60, -1.52, 1.10],
    [1.94, 4.12, 1.18, 1.16],
    [-1.36, 4.28, 0.92, 1.14],
    [0.68, 4.72, -0.74, 1.22],
    [0.12, 3.88, 0.08, 1.36],
    [-0.45, 3.15, 0.24, 1.20],
  ];
  ancHubs.forEach(([hx, hy, hz, sc], hIdx) => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + hIdx * 0.63;
      const rad = (0.20 + (i % 4) * 0.24) * sc;
      const px = hx + Math.cos(a) * rad;
      const py = hy + ((i % 4) - 1.5) * 0.15 * sc;
      const pz = hz + Math.sin(a) * rad;
      const disc = new THREE.CylinderGeometry(0.38 * sc, 0.24 * sc, 0.065 * sc, 5);
      disc.rotateX((hash2(hIdx + 11, i) - 0.5) * 0.62);
      disc.rotateZ((hash2(i, hIdx + 17) - 0.5) * 0.62);
      disc.rotateY(a);
      disc.translate(px, py, pz);
      ancBlossomParts.push(disc);
    }
  });
  const ancientPeachBlossomGeom = mergeGeometries(ancBlossomParts, false);
  ancBlossomParts.forEach(g => g.dispose());

  // 1B) 盛年繁花大桃（盘虬曲折桃树主干 + 六向鹿角侧枝 + 六团饱满五瓣绯桃云簇）
  const trunkParts = [];
  buildLimbInto(trunkParts, [0, -0.15, 0], [0.18, 1.35, 0.06], 0.22, 0.16, 7);
  buildLimbInto(trunkParts, [0.18, 1.30, 0.06], [0.34, 2.48, -0.08], 0.15, 0.10, 6);
  buildLimbInto(trunkParts, [0.16, 1.28, 0.05], [-0.94, 2.38, 0.46], 0.11, 0.055, 5);
  buildLimbInto(trunkParts, [0.30, 2.02, -0.04], [1.24, 2.98, 0.40], 0.098, 0.046, 5);
  buildLimbInto(trunkParts, [0.32, 2.26, -0.06], [-0.28, 3.26, -0.98], 0.092, 0.042, 5);
  buildLimbInto(trunkParts, [0.34, 2.44, -0.08], [0.46, 3.56, 0.62], 0.086, 0.038, 5);
  buildLimbInto(trunkParts, [0.24, 1.78, 0.02], [0.68, 2.66, -0.78], 0.088, 0.042, 5);
  const peachTrunkGeom = mergeGeometries(trunkParts, false);
  trunkParts.forEach(g => g.dispose());

  const blossomParts = [];
  const crownHubs = [
    [-0.98, 2.45, 0.48, 0.96],
    [1.28, 3.05, 0.42, 1.06],
    [-0.30, 3.32, -1.02, 0.98],
    [0.48, 3.64, 0.64, 1.10],
    [0.72, 2.72, -0.82, 0.92],
    [0.14, 3.20, 0.04, 1.18],
  ];
  crownHubs.forEach(([hx, hy, hz, sc], hIdx) => {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + hIdx * 0.7;
      const rad = (0.18 + (i % 3) * 0.26) * sc;
      const px = hx + Math.cos(a) * rad;
      const py = hy + ((i % 4) - 1.5) * 0.14 * sc;
      const pz = hz + Math.sin(a) * rad;
      const disc = new THREE.CylinderGeometry(0.35 * sc, 0.22 * sc, 0.06 * sc, 5);
      disc.rotateX((hash2(hIdx, i) - 0.5) * 0.65);
      disc.rotateZ((hash2(i, hIdx + 3) - 0.5) * 0.65);
      disc.rotateY(a);
      disc.translate(px, py, pz);
      blossomParts.push(disc);
    }
  });
  const peachBlossomGeom = mergeGeometries(blossomParts, false);
  blossomParts.forEach(g => g.dispose());

  // 1C) 稚龄幼桃 / 新栽小桃株（纤秀挺拔幼干 + 四枝斜逸新梢 + 疏朗清新初绽花蕾簇）
  const youngTrunkParts = [];
  buildLimbInto(youngTrunkParts, [0, -0.10, 0], [0.05, 0.98, 0.02], 0.092, 0.064, 6);
  buildLimbInto(youngTrunkParts, [0.05, 0.94, 0.02], [-0.04, 1.82, -0.03], 0.062, 0.036, 5);
  buildLimbInto(youngTrunkParts, [0.04, 0.88, 0.02], [0.54, 1.72, 0.26], 0.048, 0.024, 5);
  buildLimbInto(youngTrunkParts, [0.02, 1.16, 0.01], [-0.52, 1.94, 0.22], 0.045, 0.022, 5);
  buildLimbInto(youngTrunkParts, [-0.02, 1.38, -0.02], [0.22, 2.18, -0.48], 0.042, 0.020, 5);
  const youngPeachTrunkGeom = mergeGeometries(youngTrunkParts, false);
  youngTrunkParts.forEach(g => g.dispose());

  const youngBlossomParts = [];
  const youngHubs = [
    [0.56, 1.78, 0.28, 0.58],
    [-0.54, 2.00, 0.24, 0.62],
    [0.24, 2.24, -0.50, 0.60],
    [-0.04, 1.98, -0.02, 0.68],
  ];
  youngHubs.forEach(([hx, hy, hz, sc], hIdx) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + hIdx * 0.85;
      const rad = (0.14 + (i % 2) * 0.22) * sc;
      const disc = new THREE.CylinderGeometry(0.32 * sc, 0.20 * sc, 0.05 * sc, 5);
      disc.rotateX((hash2(hIdx + 31, i) - 0.5) * 0.70);
      disc.rotateZ((hash2(i, hIdx + 37) - 0.5) * 0.70);
      disc.rotateY(a);
      disc.translate(hx + Math.cos(a) * rad, hy + ((i % 3) - 1) * 0.13 * sc, hz + Math.sin(a) * rad);
      youngBlossomParts.push(disc);
    }
  });
  const youngPeachBlossomGeom = mergeGeometries(youngBlossomParts, false);
  youngBlossomParts.forEach(g => g.dispose());

  // 1D) 树下缤纷「落英花毯」贴地花瓣簇几何体
  const driftParts = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3;
    const r = i === 0 ? 0 : (0.34 + (i % 3) * 0.32);
    const petalPatch = new THREE.CylinderGeometry(0.28 + (i % 2) * 0.12, 0.32 + (i % 2) * 0.12, 0.018, 5);
    petalPatch.rotateY(a * 1.7);
    petalPatch.translate(Math.cos(a) * r, 0.025 + (i % 2) * 0.008, Math.sin(a) * r);
    driftParts.push(petalPatch);
  }
  const petalDriftGeom = mergeGeometries(driftParts, false);
  driftParts.forEach(g => g.dispose());

  // 3) 参天古樟巨木（带八字板状盘根 + 虬曲粗壮主干 + 六向横展巨枝）& 分层翠盖叶簇
  const camphorParts = [];
  const pushCamphor = (p0, p1, r0, r1, segs = 7) => {
    const v0 = new THREE.Vector3(...p0);
    const v1 = new THREE.Vector3(...p1);
    const dir = v1.clone().sub(v0);
    const len = dir.length();
    const cyl = new THREE.CylinderGeometry(r1, r0, len, segs);
    const mid = v0.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cyl.applyQuaternion(q);
    cyl.translate(mid.x, mid.y, mid.z);
    camphorParts.push(cyl);
  };
  // 八字外张苍劲板根
  for (let r = 0; r < 5; r++) {
    const ra = (r / 5) * TAU + 0.3;
    pushCamphor([Math.cos(ra) * 0.85, -0.22, Math.sin(ra) * 0.85], [Math.cos(ra) * 0.18, 1.05, Math.sin(ra) * 0.18], 0.22, 0.14, 5);
  }
  pushCamphor([0, -0.2, 0], [0.14, 2.8, 0.06], 0.52, 0.38, 8);
  pushCamphor([0.14, 2.7, 0.06], [-0.08, 5.4, -0.10], 0.37, 0.24, 7);
  pushCamphor([-0.08, 5.3, -0.10], [0.10, 7.6, 0.08], 0.23, 0.11, 6);
  const camphorBranches = [
    [[0.10, 3.4, 0.04], [2.45, 4.85, 0.65], 0.18, 0.08],
    [[0.06, 3.8, 0.02], [-2.35, 5.15, 0.82], 0.17, 0.08],
    [[-0.02, 4.5, -0.05], [0.75, 6.05, -2.40], 0.16, 0.075],
    [[-0.05, 4.9, -0.08], [-1.35, 6.35, -2.05], 0.15, 0.07],
    [[0.02, 5.8, -0.04], [1.85, 7.25, 1.55], 0.14, 0.065],
    [[0.08, 6.4, 0.02], [-1.45, 7.85, 1.35], 0.13, 0.06],
  ];
  camphorBranches.forEach(([a, b, r0, r1]) => pushCamphor(a, b, r0, r1, 6));
  const ancientCamphorTrunkGeom = mergeGeometries(camphorParts, false);
  camphorParts.forEach(g => g.dispose());

  const foliageParts = [];
  const camphorPads = [
    [2.50, 5.05, 0.68, 1.45],
    [-2.40, 5.35, 0.85, 1.42],
    [0.78, 6.25, -2.45, 1.38],
    [-1.40, 6.55, -2.10, 1.32],
    [1.90, 7.45, 1.60, 1.40],
    [-1.50, 8.02, 1.38, 1.35],
    [0.12, 8.35, 0.08, 1.68],
  ];
  camphorPads.forEach(([cx, cy, cz, sc], idx) => {
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + idx * 0.9;
      const r = (0.25 + (k % 3) * 0.36) * sc;
      const leaf = new THREE.CylinderGeometry(0.56 * sc, 0.38 * sc, 0.11 * sc, 6);
      leaf.rotateX((hash2(idx, k) - 0.5) * 0.38);
      leaf.rotateZ((hash2(k, idx + 5) - 0.5) * 0.38);
      leaf.rotateY(a);
      leaf.translate(cx + Math.cos(a) * r, cy + ((k % 3) - 1) * 0.18 * sc, cz + Math.sin(a) * r);
      foliageParts.push(leaf);
    }
  });
  const ancientCamphorCrownGeom = mergeGeometries(foliageParts, false);
  foliageParts.forEach(g => g.dispose());

  // 4) 林下凤尾蕨丛几何体
  const fernParts = [];
  for (let f = 0; f < 9; f++) {
    const a = (f / 9) * TAU;
    const frond = new THREE.BoxGeometry(0.16, 0.02, 0.88);
    frond.translate(0, 0.28, 0.42);
    frond.rotateX(-0.48 - (f % 2) * 0.16);
    frond.rotateY(a);
    fernParts.push(frond);
  }
  const fernGeom = mergeGeometries(fernParts, false);
  fernParts.forEach(g => g.dispose());

  // 5) 燕子坞剪尾春燕几何体（流线燕身 + 掠翼 + 剪刀分叉燕尾）
  const swParts = [];
  const body = new THREE.ConeGeometry(0.065, 0.36, 6);
  body.rotateX(Math.PI * 0.5);
  swParts.push(body);
  for (const sx of [-1, 1]) {
    const wing = new THREE.BoxGeometry(0.42, 0.015, 0.12);
    wing.rotateY(sx * -0.28);
    wing.rotateZ(sx * 0.14);
    wing.translate(sx * 0.20, 0.02, 0.02);
    swParts.push(wing);
    const tailFork = new THREE.BoxGeometry(0.025, 0.012, 0.24);
    tailFork.rotateY(sx * 0.22);
    tailFork.translate(sx * 0.045, 0.01, -0.24);
    swParts.push(tailFork);
  }
  const swallowGeom = mergeGeometries(swParts, false);
  swParts.forEach(g => g.dispose());

  // 6) 江南拂水垂柳几何体（绝不用球体！向水微倾苍劲柳干 + 五道拱曲探水主枝 + 48 缕悬垂至水面之柳丝嫩叶帘幕）
  const wTrunkParts = [];
  const pushWillowLimb = (p0, p1, r0, r1, segs = 6) => {
    const v0 = new THREE.Vector3(...p0);
    const v1 = new THREE.Vector3(...p1);
    const dir = v1.clone().sub(v0);
    const len = dir.length();
    const cyl = new THREE.CylinderGeometry(r1, r0, len, segs);
    const mid = v0.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    cyl.applyQuaternion(q);
    cyl.translate(mid.x, mid.y, mid.z);
    wTrunkParts.push(cyl);
  };
  // 主干向 +X（临水侧）袅娜斜倚，分生五道拱形柔枝
  pushWillowLimb([0, -0.18, 0], [0.22, 1.55, 0.04], 0.24, 0.17, 7);
  pushWillowLimb([0.22, 1.50, 0.04], [0.48, 2.88, -0.02], 0.17, 0.12, 7);
  const willowBoughs = [
    [[0.44, 2.72, 0.0], [1.75, 4.15, 0.36], [2.42, 4.48, 0.58]],
    [[0.44, 2.76, 0.0], [1.42, 4.35, -0.95], [1.96, 4.62, -1.42]],
    [[0.46, 2.82, 0.0], [0.25, 4.55, 1.48], [0.42, 4.78, 2.08]],
    [[0.42, 2.68, -0.02], [-0.96, 4.25, 0.72], [-1.48, 4.45, 1.12]],
    [[0.42, 2.74, -0.04], [-0.82, 4.32, -1.05], [-1.32, 4.52, -1.56]],
  ];
  willowBoughs.forEach(([a, b, c]) => {
    pushWillowLimb(a, b, 0.105, 0.062, 6);
    pushWillowLimb(b, c, 0.062, 0.032, 5);
  });
  const willowTrunkGeom = mergeGeometries(wTrunkParts, false);
  wTrunkParts.forEach(g => g.dispose());

  // 92 缕纤细拂水柳丝帘（28 缕冠顶蓬松短柳梢 + 64 缕修长悬垂柔丝细绦，宽度收窄至真实柳叶丝缕，彻底告别宽芦苇叶感！）
  const cTop = new THREE.Color(0x235232);
  const cMid = new THREE.Color(0x488642);
  const cTip = new THREE.Color(0x86bf52);
  const cTmp = new THREE.Color();
  const frondPos = [], frondCol = [], frondIdx = [];
  for (let i = 0; i < 92; i++) {
    const isCrownTuft = i < 28;
    const bIdx = i % willowBoughs.length;
    const [baseB, midB, tipB] = willowBoughs[bIdx];
    const along = isCrownTuft ? (0.08 + hash2(i, 67) * 0.72) : (0.20 + hash2(i, 71) * 0.80);
    const spreadA = hash2(i, 73) * TAU;
    const spreadR = isCrownTuft ? (0.10 + hash2(i, 79) * 0.48) : (0.14 + hash2(i, 79) * 0.68);
    const anchor0 = isCrownTuft ? baseB : midB;
    const ox = THREE.MathUtils.lerp(anchor0[0], tipB[0], along) + Math.cos(spreadA) * spreadR;
    const oy = THREE.MathUtils.lerp(anchor0[1], tipB[1], along) + (hash2(i, 83) - 0.32) * 0.38;
    const oz = THREE.MathUtils.lerp(anchor0[2], tipB[2], along) + Math.sin(spreadA) * spreadR;
    const dropLen = isCrownTuft
      ? (0.95 + hash2(i, 89) * 0.85)
      : (2.65 + hash2(i, 89) * 1.30);
    const driftX = (isCrownTuft ? 0.12 : 0.26) + (hash2(i, 97) - 0.5) * 0.18;
    const driftZ = (hash2(i, 101) - 0.5) * 0.22;
    const ribbonYaw = spreadA + (i % 2 === 0 ? 0.45 : 1.95);
    const sx = -Math.sin(ribbonYaw), sz = Math.cos(ribbonYaw);
    const segs = isCrownTuft ? 4 : 6;
    const baseV = frondPos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const curve = t * t;
      const microWave = Math.sin(t * Math.PI * 1.5 + i * 0.7) * 0.045 * t;
      const px = ox + driftX * curve + sx * microWave;
      const py = oy - dropLen * t;
      const pz = oz + driftZ * curve + sz * microWave;
      const halfW = s === segs
        ? 0.006
        : (isCrownTuft
          ? (0.036 + 0.026 * Math.sin(t * Math.PI))
          : (0.030 + 0.026 * Math.sin(t * Math.PI)));
      if (t < 0.5) cTmp.copy(cTop).lerp(cMid, t * 2.0);
      else cTmp.copy(cMid).lerp(cTip, (t - 0.5) * 2.0);
      frondPos.push(px - sx * halfW, py, pz - sz * halfW);
      frondCol.push(cTmp.r, cTmp.g, cTmp.b);
      frondPos.push(px + sx * halfW, py, pz + sz * halfW);
      frondCol.push(cTmp.r, cTmp.g, cTmp.b);
      if (s > 0) {
        const r0 = baseV + (s - 1) * 2;
        const r1 = baseV + s * 2;
        frondIdx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
      }
    }
  }
  const willowCurtainGeom = new THREE.BufferGeometry();
  willowCurtainGeom.setAttribute('position', new THREE.Float32BufferAttribute(frondPos, 3));
  willowCurtainGeom.setAttribute('color', new THREE.Float32BufferAttribute(frondCol, 3));
  willowCurtainGeom.setIndex(frondIdx);
  willowCurtainGeom.computeVertexNormals();

  // 附加多树龄多形态柳树几何（百年卧波疙瘩古柳 / 双干分叉连理垂柳 / 纤秀低矮初植嫩柳）
  const buildCustomWillowPair = (trunkSegs, boughs, strandCount, dropMin, dropSpan, seedOff) => {
    const tParts = [];
    trunkSegs.forEach(([p0, p1, r0, r1, segs]) => buildLimbInto(tParts, p0, p1, r0, r1, segs ?? 6));
    boughs.forEach(([a, b, c, r0 = 0.095, r1 = 0.055, r2 = 0.028]) => {
      buildLimbInto(tParts, a, b, r0, r1, 6);
      buildLimbInto(tParts, b, c, r1, r2, 5);
    });
    const tGeom = mergeGeometries(tParts, false);
    tParts.forEach(g => g.dispose());

    const fPos = [], fCol = [], fIdx = [];
    for (let i = 0; i < strandCount; i++) {
      const isTuft = i < Math.floor(strandCount * 0.30);
      const [baseB, midB, tipB] = boughs[i % boughs.length];
      const along = isTuft ? (0.10 + hash2(i + seedOff, 67) * 0.72) : (0.18 + hash2(i + seedOff, 71) * 0.82);
      const spA = hash2(i + seedOff, 73) * TAU;
      const spR = isTuft ? (0.10 + hash2(i + seedOff, 79) * 0.44) : (0.14 + hash2(i + seedOff, 79) * 0.65);
      const anc = isTuft ? baseB : midB;
      const ox = THREE.MathUtils.lerp(anc[0], tipB[0], along) + Math.cos(spA) * spR;
      const oy = THREE.MathUtils.lerp(anc[1], tipB[1], along) + (hash2(i + seedOff, 83) - 0.32) * 0.35;
      const oz = THREE.MathUtils.lerp(anc[2], tipB[2], along) + Math.sin(spA) * spR;
      const dLen = isTuft ? (0.85 + hash2(i + seedOff, 89) * 0.75) : (dropMin + hash2(i + seedOff, 89) * dropSpan);
      const dX = (isTuft ? 0.12 : 0.28) + (hash2(i + seedOff, 97) - 0.5) * 0.18;
      const dZ = (hash2(i + seedOff, 101) - 0.5) * 0.22;
      const rYaw = spA + (i % 2 === 0 ? 0.45 : 1.95);
      const sx = -Math.sin(rYaw), sz = Math.cos(rYaw);
      const segs = isTuft ? 4 : 6;
      const bV = fPos.length / 3;
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const mWave = Math.sin(t * Math.PI * 1.5 + i * 0.7) * 0.045 * t;
        const px = ox + dX * t * t + sx * mWave;
        const py = oy - dLen * t;
        const pz = oz + dZ * t * t + sz * mWave;
        const hW = s === segs ? 0.006 : (0.032 + 0.026 * Math.sin(t * Math.PI));
        if (t < 0.5) cTmp.copy(cTop).lerp(cMid, t * 2.0);
        else cTmp.copy(cMid).lerp(cTip, (t - 0.5) * 2.0);
        fPos.push(px - sx * hW, py, pz - sz * hW, px + sx * hW, py, pz + sz * hW);
        fCol.push(cTmp.r, cTmp.g, cTmp.b, cTmp.r, cTmp.g, cTmp.b);
        if (s > 0) {
          const r0 = bV + (s - 1) * 2, r1 = bV + s * 2;
          fIdx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
        }
      }
    }
    const cGeom = new THREE.BufferGeometry();
    cGeom.setAttribute('position', new THREE.Float32BufferAttribute(fPos, 3));
    cGeom.setAttribute('color', new THREE.Float32BufferAttribute(fCol, 3));
    cGeom.setIndex(fIdx);
    cGeom.computeVertexNormals();
    return [tGeom, cGeom];
  };

  // 形态 A：百年盘根卧水古柳（粗壮瘤节斜干大幅度横探水面 + 浓密长垂丝）
  const [ancientWillowTrunkGeom, ancientWillowCurtainGeom] = buildCustomWillowPair(
    [
      [[-0.38, -0.18, 0.25], [0.0, 0.45, 0.0], 0.16, 0.11, 5],
      [[-0.32, -0.18, -0.28], [0.0, 0.45, 0.0], 0.16, 0.11, 5],
      [[0, -0.18, 0], [0.92, 1.55, 0.08], 0.36, 0.27, 8],
      [[0.88, 1.48, 0.08], [2.15, 2.75, -0.06], 0.26, 0.18, 7],
    ],
    [
      [[2.05, 2.68, -0.05], [3.35, 3.85, 0.42], [4.08, 4.02, 0.68], 0.14, 0.08, 0.04],
      [[2.05, 2.68, -0.05], [3.05, 4.05, -0.95], [3.65, 4.22, -1.45], 0.13, 0.075, 0.038],
      [[1.55, 2.25, 0.02], [1.65, 3.95, 1.48], [1.95, 4.25, 2.08], 0.12, 0.07, 0.035],
      [[1.35, 2.05, 0.04], [0.35, 3.85, -1.25], [0.05, 4.18, -1.78], 0.11, 0.065, 0.032],
      [[2.10, 2.72, -0.06], [2.45, 4.48, 0.12], [2.85, 4.82, 0.22], 0.12, 0.07, 0.035],
    ],
    108, 3.05, 1.45, 200,
  );

  // 形态 B：双干连理分叉柳（低处分叉成一高一斜双干）
  const [twinWillowTrunkGeom, twinWillowCurtainGeom] = buildCustomWillowPair(
    [
      [[0, -0.15, 0], [0.16, 0.92, 0.0], 0.27, 0.21, 7],
      [[0.14, 0.86, 0.0], [0.88, 2.65, 0.56], 0.17, 0.11, 6],
      [[0.14, 0.86, 0.0], [-0.32, 3.15, -0.58], 0.18, 0.11, 6],
    ],
    [
      [[0.85, 2.58, 0.54], [2.05, 3.95, 0.95], [2.62, 4.22, 1.25]],
      [[0.85, 2.58, 0.54], [1.65, 4.08, -0.18], [2.15, 4.35, -0.45]],
      [[-0.30, 3.08, -0.55], [0.45, 4.58, -1.35], [0.78, 4.85, -1.82]],
      [[-0.30, 3.08, -0.55], [-1.35, 4.45, -0.35], [-1.85, 4.68, -0.18]],
    ],
    88, 2.55, 1.25, 400,
  );

  // 形态 C：新栽纤秀嫩柳株（细干疏丝，高约成树六成）
  const [youngWillowTrunkGeom, youngWillowCurtainGeom] = buildCustomWillowPair(
    [
      [[0, -0.12, 0], [0.22, 1.68, 0.03], 0.13, 0.085, 6],
    ],
    [
      [[0.20, 1.62, 0.02], [0.95, 2.68, 0.35], [1.32, 2.92, 0.52], 0.065, 0.038, 0.02],
      [[0.20, 1.62, 0.02], [0.68, 2.78, -0.58], [0.98, 3.02, -0.86], 0.060, 0.036, 0.02],
      [[0.18, 1.58, 0.02], [-0.52, 2.65, 0.38], [-0.78, 2.88, 0.58], 0.058, 0.034, 0.018],
    ],
    52, 1.65, 0.85, 600,
  );

  // 双干斜叉盛花壮桃树几何（第四种桃树形态，与卧龙古桃、单干大桃、初绽幼桃共同构成四态桃林！）
  const twinPeachTParts = [];
  buildLimbInto(twinPeachTParts, [0, -0.14, 0], [0.08, 0.78, 0.02], 0.24, 0.18, 7);
  buildLimbInto(twinPeachTParts, [0.06, 0.72, 0.02], [0.96, 2.18, 0.42], 0.14, 0.085, 6);
  buildLimbInto(twinPeachTParts, [0.06, 0.72, 0.02], [-0.78, 2.45, -0.36], 0.145, 0.088, 6);
  buildLimbInto(twinPeachTParts, [0.92, 2.12, 0.40], [1.78, 3.05, 0.86], 0.08, 0.04, 5);
  buildLimbInto(twinPeachTParts, [0.85, 2.02, 0.36], [0.82, 3.12, -0.55], 0.075, 0.038, 5);
  buildLimbInto(twinPeachTParts, [-0.74, 2.38, -0.34], [-1.58, 3.35, -0.78], 0.082, 0.04, 5);
  buildLimbInto(twinPeachTParts, [-0.68, 2.28, -0.30], [-0.45, 3.48, 0.65], 0.075, 0.038, 5);
  const twinPeachTrunkGeom = mergeGeometries(twinPeachTParts, false);
  twinPeachTParts.forEach(g => g.dispose());

  const twinPeachBParts = [];
  [
    [1.76, 3.12, 0.86, 1.04],
    [0.82, 3.18, -0.56, 0.96],
    [-1.56, 3.42, -0.78, 1.08],
    [-0.45, 3.55, 0.66, 1.02],
    [0.12, 2.85, 0.08, 0.92],
  ].forEach(([hx, hy, hz, sc], hIdx) => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + hIdx * 0.75;
      const rad = (0.18 + (i % 3) * 0.25) * sc;
      const disc = new THREE.CylinderGeometry(0.35 * sc, 0.22 * sc, 0.058 * sc, 5);
      disc.rotateX((hash2(hIdx + 51, i) - 0.5) * 0.65);
      disc.rotateZ((hash2(i, hIdx + 57) - 0.5) * 0.65);
      disc.rotateY(a);
      disc.translate(hx + Math.cos(a) * rad, hy + ((i % 3) - 1) * 0.14 * sc, hz + Math.sin(a) * rad);
      twinPeachBParts.push(disc);
    }
  });
  const twinPeachBlossomGeom = mergeGeometries(twinPeachBParts, false);
  twinPeachBParts.forEach(g => g.dispose());

  // 真实三维微曲桃瓣薄片几何体（心形微凹瓣尖 + 舟状弧度，100% 取代方块粒子 THREE.Points！）
  const singlePetalFlakeGeom = new THREE.BufferGeometry();
  singlePetalFlakeGeom.setAttribute('position', new THREE.Float32BufferAttribute([
    0.00, 0.000, -0.090,  // 0: 瓣蒂尖端
    -0.055, 0.012, -0.025, // 1: 左下腹
    0.055, 0.012, -0.025,  // 2: 右下腹
    -0.068, 0.018, 0.042,  // 3: 左上翼
    0.000, 0.006, 0.022,   // 4: 中脉凹谷
    0.068, 0.018, 0.042,   // 5: 右上翼
    -0.032, 0.008, 0.088,  // 6: 左瓣尖
    0.000, 0.004, 0.068,   // 7: 桃瓣微缺口
    0.032, 0.008, 0.088,   // 8: 右瓣尖
  ], 3));
  singlePetalFlakeGeom.setIndex([
    0, 1, 4, 0, 4, 2,
    1, 3, 4, 4, 5, 2,
    3, 6, 4, 4, 6, 7,
    4, 7, 8, 4, 8, 5,
  ]);
  singlePetalFlakeGeom.computeVertexNormals();

  cachedWonderGeoms = {
    ancientPeachTrunkGeom,
    ancientPeachBlossomGeom,
    twinPeachTrunkGeom,
    twinPeachBlossomGeom,
    peachTrunkGeom,
    peachBlossomGeom,
    youngPeachTrunkGeom,
    youngPeachBlossomGeom,
    petalDriftGeom,
    singlePetalFlakeGeom,
    ancientCamphorTrunkGeom,
    ancientCamphorCrownGeom,
    fernGeom,
    swallowGeom,
    willowTrunkGeom,
    willowCurtainGeom,
    ancientWillowTrunkGeom,
    ancientWillowCurtainGeom,
    twinWillowTrunkGeom,
    twinWillowCurtainGeom,
    youngWillowTrunkGeom,
    youngWillowCurtainGeom,
  };
  return cachedWonderGeoms;
}

// ============================================================================
// 3. 精细雕塑组件：北宋战马、林间梅花鹿、开放式14段圆券月洞门、兵器架、宋军行营帐幕
// ============================================================================
let cachedRigGeoms = null;
export function getDynamicRigGeometries() {
  if (cachedRigGeoms) return cachedRigGeoms;
  const horseBarrel = new THREE.CylinderGeometry(0.32, 0.34, 1.18, 14);
  horseBarrel.rotateX(Math.PI * 0.5);
  const horseHead = new THREE.CylinderGeometry(0.082, 0.148, 0.52, 12);
  horseHead.rotateX(Math.PI * 0.5);
  const horseBridle = new THREE.CylinderGeometry(0.092, 0.155, 0.28, 12);
  horseBridle.rotateX(Math.PI * 0.5);
  const saddleCloth = new THREE.CylinderGeometry(0.365, 0.365, 0.62, 12, 1, false, -1.25, 2.5);
  saddleCloth.rotateX(Math.PI * 0.5);
  saddleCloth.translate(0, -0.24, 0);
  const deerBody = new THREE.CylinderGeometry(0.20, 0.22, 0.88, 12);
  deerBody.rotateX(Math.PI * 0.5);
  const deerBelly = new THREE.SphereGeometry(0.18, 10, 8);
  deerBelly.scale(0.85, 0.38, 2.2);
  const deerHead = new THREE.CylinderGeometry(0.045, 0.092, 0.32, 10);
  deerHead.rotateX(Math.PI * 0.5);
  const deerSpot = new THREE.SphereGeometry(0.032, 8, 6);
  deerSpot.scale(0.45, 0.9, 1.1);
  const shieldBox = new THREE.BoxGeometry(0.58, 1.12, 0.055, 4, 1, 1);
  // 将宋式步人甲长盾折弯为弧面防箭曲盾，告别平板方块
  const sPos = shieldBox.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const sx = sPos.getX(i);
    sPos.setZ(i, sPos.getZ(i) - sx * sx * 0.28);
  }
  shieldBox.computeVertexNormals();
  cachedRigGeoms = {
    horseBarrel,
    horseChest: new THREE.SphereGeometry(0.34, 14, 10),
    horseRump: new THREE.SphereGeometry(0.33, 14, 10),
    horseNeck: new THREE.CylinderGeometry(0.14, 0.23, 0.72, 12),
    horseHead,
    horseEar: new THREE.ConeGeometry(0.038, 0.14, 7),
    horseMane: new THREE.CapsuleGeometry(0.042, 0.54, 4, 8),
    horseTail: new THREE.CylinderGeometry(0.035, 0.088, 0.76, 9),
    horseLegUpper: new THREE.CylinderGeometry(0.068, 0.088, 0.56, 10),
    horseLegLower: new THREE.CylinderGeometry(0.050, 0.062, 0.50, 10),
    horseHoof: new THREE.CylinderGeometry(0.064, 0.072, 0.08, 10),
    saddleCloth,
    saddleSeat: new THREE.CylinderGeometry(0.22, 0.24, 0.44, 10),
    saddleFront: new THREE.CylinderGeometry(0.19, 0.21, 0.08, 10),
    saddleRear: new THREE.CylinderGeometry(0.19, 0.21, 0.08, 10),
    horseBridle,
    horseTassel: new THREE.ConeGeometry(0.058, 0.18, 8),
    stirrupStrap: new THREE.BoxGeometry(0.02, 0.48, 0.04),
    stirrupRing: new THREE.TorusGeometry(0.055, 0.012, 6, 10),
    deerBody,
    deerBelly,
    deerSpot,
    deerNeck: new THREE.CylinderGeometry(0.072, 0.12, 0.52, 10),
    deerHead,
    deerEar: new THREE.ConeGeometry(0.034, 0.12, 7),
    deerAntlerMain: new THREE.CylinderGeometry(0.014, 0.022, 0.34, 7),
    deerAntlerTine: new THREE.CylinderGeometry(0.010, 0.015, 0.18, 6),
    deerTail: new THREE.ConeGeometry(0.045, 0.16, 7),
    deerLeg: new THREE.CylinderGeometry(0.030, 0.042, 0.68, 8),
    spearShaft: new THREE.CylinderGeometry(0.022, 0.028, 3.25, 7),
    spearHead: new THREE.ConeGeometry(0.048, 0.36, 6),
    spearTassel: new THREE.ConeGeometry(0.075, 0.20, 8),
    shieldBox,
    shieldBoss: new THREE.SphereGeometry(0.11, 10, 8),
    xbowStock: new THREE.BoxGeometry(0.07, 0.09, 0.82),
    xbowProd: new THREE.CylinderGeometry(0.024, 0.024, 0.86, 8),
    xbowString: new THREE.CylinderGeometry(0.006, 0.006, 0.82, 5),
    boltShaft: new THREE.CylinderGeometry(0.012, 0.012, 0.68, 6),
    boltTip: new THREE.ConeGeometry(0.028, 0.14, 6),
    halberdPole: new THREE.CylinderGeometry(0.024, 0.030, 2.85, 7),
    halberdBlade: new THREE.BoxGeometry(0.16, 0.62, 0.025),
    halberdCrescent: new THREE.BoxGeometry(0.14, 0.28, 0.022),
    bowTorus: new THREE.TorusGeometry(0.42, 0.022, 8, 16, Math.PI * 0.85),
    arrowShaft: new THREE.CylinderGeometry(0.012, 0.012, 0.82, 6),
    arrowFletch: new THREE.ConeGeometry(0.042, 0.14, 6),
  };
  cachedRigGeoms.saddleSeat.rotateX(Math.PI * 0.5);
  cachedRigGeoms.saddleFront.rotateX(Math.PI * 0.5);
  cachedRigGeoms.saddleRear.rotateX(Math.PI * 0.5);
  cachedRigGeoms.xbowProd.rotateZ(Math.PI * 0.5);
  for (const g of Object.values(cachedRigGeoms)) {
    g.computeBoundingSphere();
  }
  return cachedRigGeoms;
}

export function buildSculptedWarhorse({ wm, seed = 1, saddled = true }) {
  const rg = getDynamicRigGeometries();
  const g = new THREE.Group();
  const coatMat = seed % 3 === 0 ? wm.horseDapple : (seed % 2 === 0 ? wm.horseChestnut : wm.horseBay);
  const add = (geo, mat, pos, rot = null, parent = g, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  // 饱满躯干、胸廓与臀胯
  add(rg.horseBarrel, coatMat, [0, 1.14, 0]);
  add(rg.horseChest, coatMat, [0, 1.16, 0.52]);
  add(rg.horseRump, coatMat, [0, 1.16, -0.52]);
  // 可动颈首枢轴（昂首骏颈、马首、双耳、黑鬃、笼头缰绳与胸前红缨）
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.26, 0.54);
  g.add(neckPivot);
  add(rg.horseNeck, coatMat, [0, 0.26, 0.20], [0.52, 0, 0], neckPivot);
  add(rg.horseHead, coatMat, [0, 0.52, 0.48], [0.38, 0, 0], neckPivot);
  add(rg.horseBridle, wm.saddleLeather, [0, 0.50, 0.50], [0.38, 0, 0], neckPivot, false);
  add(rg.horseTassel, wm.redTassel, [0, 0.26, 0.36], [Math.PI, 0, 0], neckPivot, false);
  for (const sx of [-0.07, 0.07]) {
    add(rg.horseEar, coatMat, [sx, 0.70, 0.34], [-0.15, 0, sx * -0.2], neckPivot, false);
  }
  add(rg.horseMane, wm.horseMane, [0, 0.32, 0.12], [0.52, 0, 0], neckPivot, false);
  // 可动马尾枢轴
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.18, -0.78);
  g.add(tailPivot);
  add(rg.horseTail, wm.horseMane, [0, -0.28, -0.14], [-0.28, 0, 0], tailPivot, false);
  // 四条可动关节健硕马腿与铁蹄
  const legPivots = [];
  for (const [lx, lz] of [[-0.19, 0.52], [0.19, 0.52], [-0.19, -0.50], [0.19, -0.50]]) {
    const lp = new THREE.Group();
    lp.position.set(lx, 1.00, lz);
    g.add(lp);
    add(rg.horseLegUpper, coatMat, [0, -0.26, 0], null, lp, false);
    add(rg.horseLegLower, coatMat, [0, -0.75, 0], null, lp, false);
    add(rg.horseHoof, wm.ironDark, [0, -0.96, 0], null, lp, false);
    legPivots.push(lp);
  }
  if (saddled) {
    add(rg.saddleCloth, wm.tentTrimCrimson, [0, 1.38, 0.02], null, g, false);
    add(rg.saddleSeat, wm.saddleLeather, [0, 1.50, 0.02], null, g, false);
    add(rg.saddleFront, wm.saddleLeather, [0, 1.56, 0.22], null, g, false);
    add(rg.saddleRear, wm.saddleLeather, [0, 1.55, -0.18], null, g, false);
    for (const sx of [-0.36, 0.36]) {
      add(rg.stirrupStrap, wm.saddleLeather, [sx, 1.14, 0.04], null, g, false);
      add(rg.stirrupRing, wm.ironDark, [sx, 0.86, 0.04], [0, Math.PI * 0.5, 0], g, false);
    }
  }
  g.userData = { neckPivot, tailPivot, legPivots };
  return g;
}

export function buildSculptedSikaDeer({ wm, grazing = false, stag = true, stoneMat = null }) {
  const rg = getDynamicRigGeometries();
  const g = new THREE.Group();
  const mainMat = stoneMat ?? wm.deerCoat;
  const subMat = stoneMat ?? wm.deerBelly;
  const antlerMat = stoneMat ?? wm.deerAntler;
  const add = (geo, mat, pos, rot = null, parent = g, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = cast;
    parent.add(m);
    return m;
  };
  add(rg.deerBody, mainMat, [0, 0.78, 0]);
  add(rg.deerBelly, subMat, [0, 0.60, 0], null, g, false);
  // 梅花白斑点缀（石雕白鹿免斑点）
  if (!stoneMat) {
    for (const [sx, sy, sz] of [[-0.20, 0.84, 0.18], [0.20, 0.84, -0.14], [-0.19, 0.78, -0.22], [0.19, 0.82, 0.22]]) {
      add(rg.deerSpot, subMat, [sx, sy, sz], null, g, false);
    }
  }
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.82, 0.36);
  g.add(neckPivot);
  const neckPitch = grazing ? 1.18 : 0.36;
  const neckY = (grazing ? 0.68 : 1.02) - 0.82;
  const neckZ = (grazing ? 0.56 : 0.46) - 0.36;
  add(rg.deerNeck, mainMat, [0, neckY, neckZ], [neckPitch, 0, 0], neckPivot);
  const headY = (grazing ? 0.46 : 1.24) - 0.82;
  const headZ = (grazing ? 0.82 : 0.64) - 0.36;
  add(rg.deerHead, mainMat, [0, headY, headZ], [grazing ? 0.85 : 0.22, 0, 0], neckPivot, false);
  for (const sx of [-0.09, 0.09]) {
    add(rg.deerEar, mainMat, [sx, headY + 0.10, headZ - 0.06], [0, 0, sx * -0.45], neckPivot, false);
    if (stag) {
      add(rg.deerAntlerMain, antlerMat, [sx * 0.85, headY + 0.24, headZ - 0.08], [-0.18, 0, sx * -0.28], neckPivot, false);
      add(rg.deerAntlerTine, antlerMat, [sx * 1.35, headY + 0.28, headZ + 0.02], [0.35, 0, sx * -0.65], neckPivot, false);
    }
  }
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.84, -0.44);
  g.add(tailPivot);
  add(rg.deerTail, subMat, [0, 0, -0.04], [-0.6, 0, 0], tailPivot, false);
  const legPivots = [];
  for (const [lx, lz] of [[-0.12, 0.34], [0.12, 0.34], [-0.12, -0.34], [0.12, -0.34]]) {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.68, lz);
    g.add(lp);
    add(rg.deerLeg, mainMat, [0, -0.34, 0], null, lp, false);
    legPivots.push(lp);
  }
  g.userData = { neckPivot, tailPivot, legPivots, grazing, stag };
  return g;
}

export function addOpenMoonGateWall(parent, {
  width = 16.0,
  wallH = 2.95,
  z = 0,
  doorRadius = 1.18,
  wallMat,
  trimMat,
  tileMat,
}) {
  const sideW = Math.max(1.2, (width - doorRadius * 2 - 0.6) * 0.5);
  for (const sx of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sideW, wallH, 0.32), wallMat);
    m.position.set(sx * (doorRadius + 0.3 + sideW * 0.5), wallH * 0.5, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }
  const lintelH = Math.max(0.38, wallH - (doorRadius * 2 + 0.18));
  const topWall = new THREE.Mesh(new THREE.BoxGeometry(doorRadius * 2 + 0.62, lintelH, 0.32), wallMat);
  topWall.position.set(0, wallH - lintelH * 0.5, z);
  parent.add(topWall);

  // 14段真实中空圆券青砖月洞门框（绝不封堵洞心，游人飞剑可直穿月洞观景！）
  const ringCy = doorRadius + 0.10;
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * TAU;
    const a1 = ((i + 1) / 14) * TAU;
    const am = (a0 + a1) * 0.5;
    const segLen = 2 * (doorRadius + 0.11) * Math.sin(Math.PI / 14) + 0.05;
    const brick = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.22, 0.38), trimMat);
    brick.position.set(Math.cos(am) * (doorRadius + 0.11), ringCy + Math.sin(am) * (doorRadius + 0.11), z);
    brick.rotation.z = am + Math.PI * 0.5;
    parent.add(brick);
  }
  const coping = new THREE.Mesh(new THREE.BoxGeometry(width + 0.36, 0.16, 0.52), tileMat);
  coping.position.set(0, wallH + 0.08, z);
  parent.add(coping);
}

export function addWeaponRack(parent, x, y, z, yaw, wm, km) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  parent.add(g);

  const box = (sz, p, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(p[0], p[1], p[2]);
    m.castShadow = true;
    g.add(m);
  };
  for (const sx of [-1.25, 1.25]) {
    box([0.14, 1.68, 0.14], [sx, 0.84, 0], km.cypressDark);
    box([0.18, 0.12, 0.76], [sx, 0.06, 0], km.cypressDark);
  }
  box([2.76, 0.11, 0.16], [0, 1.38, 0], km.vermilion);
  box([2.72, 0.11, 0.18], [0, 0.42, 0], km.cypressDark);

  // 架上陈列十八般长兵（方天画戟、钩镰枪、偃月大刀、红缨长矛）
  for (let i = 0; i < 6; i++) {
    const wx = -1.0 + i * 0.40;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 2.55, 6), km.cedarWarm);
    shaft.position.set(wx, 1.32, 0.04);
    shaft.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.025;
    g.add(shaft);

    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), wm.redTassel);
    tassel.position.set(wx, 2.48, 0.04);
    g.add(tassel);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.34, 4), wm.steelBlade);
    tip.position.set(wx, 2.74, 0.04);
    g.add(tip);

    if (i === 1 || i === 4) {
      // 画戟月牙耳刃 / 偃月刀身
      const crescent = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.022), wm.steelBlade);
      crescent.position.set(wx + (i === 1 ? 0.09 : -0.09), 2.62, 0.04);
      g.add(crescent);
    }
  }
}

export function addSongArmyTent(parent, x, y, z, yaw, isCommand, wm, km) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  parent.add(g);

  const w = isCommand ? 7.6 : 4.6;
  const d = isCommand ? 6.2 : 4.2;
  const wallH = isCommand ? 1.65 : 1.18;
  const ridgeH = isCommand ? 1.55 : 1.25;
  const clothMat = isCommand ? wm.commandTentCloth : wm.tentCanvas;
  const trimMat = isCommand ? wm.tentTrimCrimson : wm.tentTrimIndigo;

  const base = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, wallH, d - 0.2), clothMat);
  base.position.set(0, wallH * 0.5, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // 双坡人字军帐布顶 + 挑檐压边 + 前帘撩起门洞
  const slopeLen = Math.hypot(w * 0.54, ridgeH);
  const slopeAng = Math.atan2(ridgeH, w * 0.54);
  for (const sx of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.08, d + 0.36), clothMat);
    panel.position.set(sx * w * 0.26, wallH + ridgeH * 0.48, 0);
    panel.rotation.z = -sx * slopeAng;
    panel.castShadow = true;
    panel.receiveShadow = true;
    g.add(panel);

    const valance = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, d + 0.38), trimMat);
    valance.position.set(sx * w * 0.51, wallH - 0.04, 0);
    g.add(valance);
  }
  // 前后三角形帐山与帐脊横梁
  const ridgePole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, d + 0.65, 6), km.cypressDark);
  ridgePole.rotation.x = Math.PI * 0.5;
  ridgePole.position.set(0, wallH + ridgeH - 0.02, 0);
  g.add(ridgePole);

  // 正面深暗帐门与两侧撩起束带帐帘
  const doorOpen = new THREE.Mesh(new THREE.BoxGeometry(isCommand ? 1.85 : 1.25, wallH * 0.92, 0.12), wm.ironDark);
  doorOpen.position.set(0, wallH * 0.46, d * 0.5 - 0.06);
  g.add(doorOpen);
  for (const sx of [-1, 1]) {
    const flap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, wallH * 0.95, 6), trimMat);
    flap.position.set(sx * (isCommand ? 1.05 : 0.72), wallH * 0.48, d * 0.5 + 0.02);
    flap.rotation.z = sx * -0.18;
    g.add(flap);
  }
  // 四角绷绳木桩
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.35, 4), wm.ropeBinding);
      rope.position.set(sx * (w * 0.5 + 0.42), wallH * 0.48, sz * (d * 0.44));
      rope.rotation.z = sx * 0.62;
      g.add(rope);
    }
  }
  if (isCommand) {
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 0.08), wm.plaqueShuai);
    plaque.position.set(0, wallH + 0.52, d * 0.5 + 0.12);
    g.add(plaque);
  }
}

