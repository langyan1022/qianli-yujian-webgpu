import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldToScrollX } from './scroll-world.js';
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
} from './song-architecture-kit.js';
import { createVolumetricSmokePlumeSprite } from './tsl/vfx-world-node.js';
import { getGlobalWindState } from './wind-field.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
} from './song-city-wall-kit.js';
import { createOctagonalCurvedRoofGeometry } from './song-pagoda.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
import { buildSongGentryManor, buildRuralLandlordEstate, getSongCityLandmarkMaterials } from './song-city-landmarks.js';
import {
  addSongBambooClump,
  evalJinxiLongCanalX,
  evalJinxiLongCanalHalfW,
  evalJinxiInnerLakePt,
  JINXI_INNER_LAKE_CENTER,
} from './plains-and-basins.js';
import {
  getWaterfrontPropMaterials,
  addAshlarRevetmentBlock,
  addWickerFishTrap,
  populateOrganicLotusDrifts,
} from './waterfront-kit.js';
import { buildJiangnanPleasureBarge } from './song-treasure-ships.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash2 = (a, b) => {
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
function getWonderMaterials() {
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
function getWonderGeometries() {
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
function getDynamicRigGeometries() {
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

function buildSculptedWarhorse({ wm, seed = 1, saddled = true }) {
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

function buildSculptedSikaDeer({ wm, grazing = false, stag = true, stoneMat = null }) {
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

function addOpenMoonGateWall(parent, {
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

function addWeaponRack(parent, x, y, z, yaw, wm, km) {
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

function addSongArmyTent(parent, x, y, z, yaw, isCommand, wm, km) {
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

// ============================================================================
// 4. 北宋禁厢大营与演武大校场建造器（116m × 100m 宏阔规制：排栅鹿角、辕门双阙、六座哨楼、
//    点将崇台、步人甲长枪阵+神臂弓弩阵+斩马刀戟队、軍器庫、双圆廪軍糧倉、连营二十帐、围栏牧马苑、八道挡土射圃）
// ============================================================================
function buildSongMilitaryCamp({
  staticGroup,
  dynamicGroup,
  spec,
  mats,
  groundAt,
  colliders,
  builders,
  walkZones = [],
  wm,
  km,
}) {
  const { id, name, cx, cz, yaw = 0, roadToCity } = spec;
  const halfW = 58.0;
  const halfL = 50.0;
  let maxCampSurface = groundAt(cx, cz);
  for (const ox of [-56, 0, 56]) {
    for (const oz of [-48, 0, 48]) {
      const c0 = Math.cos(yaw), s0 = Math.sin(yaw);
      maxCampSurface = Math.max(maxCampSurface, groundAt(cx + ox * c0 + oz * s0, cz - ox * s0 + oz * c0));
    }
  }
  const baseY = Math.max(1.8, maxCampSurface + 0.08);

  groundAt.addPavedZone?.(cx - 66, cx + 66, cz - 66, cz + 66);
  if (roadToCity && roadToCity.length >= 2 && builders?.ribbon) {
    // 军道实体条石高路基：逐断面实测左右路缘（±3.0m）与中线最高地势，逢水渠低洼自动架设青石涵洞过水桥，彻底根除草坡横切或沟渠吞噬路面！
    const ctrl = roadToCity.map(([rx, rz]) => new THREE.Vector3(rx, 0, rz));
    const rCurve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    const rSteps = Math.max(16, Math.ceil(rCurve.getLength() / 1.6));
    const rawStations = [];
    const dense2D = [];
    for (let s = 0; s <= rSteps; s++) {
      const u = s / rSteps;
      const pt = rCurve.getPointAt(u);
      const tan = rCurve.getTangentAt(u);
      const tLen = Math.hypot(tan.x, tan.z) || 1;
      const nx = -tan.z / tLen, nz = tan.x / tLen;
      const gC = groundAt(pt.x, pt.z);
      const gL = groundAt(pt.x + nx * 3.0, pt.z + nz * 3.0);
      const gR = groundAt(pt.x - nx * 3.0, pt.z - nz * 3.0);
      const minCross = Math.min(gC, gL, gR);
      const maxCross = Math.max(gC, gL, gR);
      const isWaterDip = minCross < 1.85;
      const rawTopY = isWaterDip ? Math.max(2.95, maxCross + 0.26) : Math.max(1.55, maxCross + 0.20);
      rawStations.push({ x: pt.x, z: pt.z, nx, nz, rawTopY, minCross, isWaterDip });
      dense2D.push([pt.x, pt.z]);
      groundAt.addPavedZone?.(pt.x - 4.2, pt.x + 4.2, pt.z - 4.2, pt.z + 4.2);
    }
    // 跨沟渠凹槽自动拉平弦高（确保涵洞过水桥面水平顺畅，绝不随挖深河岸陡跌入水沟！）
    for (let s = 0; s < rawStations.length; s++) {
      if (!rawStations[s].isWaterDip) continue;
      let i0 = s - 1;
      while (i0 > 0 && rawStations[i0].isWaterDip) i0--;
      let i1 = s + 1;
      while (i1 < rawStations.length - 1 && rawStations[i1].isWaterDip) i1++;
      const spanDeckY = Math.max(rawStations[i0].rawTopY, rawStations[i1].rawTopY) + 0.08;
      rawStations[s].rawTopY = Math.max(rawStations[s].rawTopY, spanDeckY);
    }
    const roadPts3D = rawStations.map((st, idx) => {
      const p0 = rawStations[Math.max(0, idx - 1)].rawTopY;
      const p1 = st.rawTopY;
      const p2 = rawStations[Math.min(rawStations.length - 1, idx + 1)].rawTopY;
      return [st.x, p0 * 0.25 + p1 * 0.50 + p2 * 0.25, st.z];
    });
    builders.ribbon(staticGroup, roadPts3D, 5.8, mats.flagstoneRoad ?? km.bluestone);
    for (let s = 1; s < roadPts3D.length; s++) {
      const a = roadPts3D[s - 1], b = roadPts3D[s];
      const stA = rawStations[s - 1], stB = rawStations[s];
      const mx0 = (a[0] + b[0]) * 0.5, my0 = (a[1] + b[1]) * 0.5, mz0 = (a[2] + b[2]) * 0.5;
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const hLen = Math.hypot(dx, dz) || 0.01;
      const segYaw = Math.atan2(dx, dz);
      const minBot = Math.min(stA.minCross, stB.minCross) - 0.35;
      const bedH = Math.max(0.42, my0 - 0.03 - minBot);
      if (stA.isWaterDip || stB.isWaterDip) {
        // 跨小河支渠青石平梁涵桥护栏
        const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.34, hLen + 0.22), km.ashlarDark);
        deckSlab.position.set(mx0, my0 - 0.18, mz0);
        deckSlab.rotation.y = segYaw;
        staticGroup.add(deckSlab);
        for (const side of [-2.85, 2.85]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.52, hLen + 0.16), km.marbleLight);
          rail.position.set(mx0 + Math.cos(segYaw) * side, my0 + 0.24, mz0 - Math.sin(segYaw) * side);
          rail.rotation.y = segYaw;
          staticGroup.add(rail);
        }
      } else {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(6.15, bedH, Math.hypot(hLen, dy) + 0.20), km.ashlarDark);
        bed.position.set(mx0, my0 - 0.03 - bedH * 0.5, mz0);
        bed.rotation.y = segYaw;
        bed.receiveShadow = true;
        staticGroup.add(bed);
      }
    }
    groundAt.collisionGuard?.registerRoadPolyline?.(dense2D, 6.2);
  }

  const campG = new THREE.Group();
  campG.name = `song-military-camp-${id}`;
  campG.position.set(cx, baseY, cz);
  campG.rotation.y = yaw;
  staticGroup.add(campG);

  const dynCampG = new THREE.Group();
  dynCampG.position.set(cx, baseY, cz);
  dynCampG.rotation.y = yaw;
  dynamicGroup.add(dynCampG);

  const toWorld = (lx, lz) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [cx + lx * c + lz * s, cz - lx * s + lz * c];
  };
  const localGroundDelta = (lx, lz) => {
    const [wx, wz] = toWorld(lx, lz);
    return groundAt(wx, wz) - baseY;
  };

  // 注册整座大营平坦校场行走高程（确保营内士兵、巡哨与游人绝不半截入地）
  {
    const cCorners = [toWorld(-halfW, -halfL), toWorld(halfW, -halfL), toWorld(-halfW, halfL), toWorld(halfW, halfL)];
    walkZones.push({
      minX: Math.min(...cCorners.map(p => p[0])),
      maxX: Math.max(...cCorners.map(p => p[0])),
      minZ: Math.min(...cCorners.map(p => p[1])),
      maxZ: Math.max(...cCorners.map(p => p[1])),
      y: baseY + 0.14,
    });
  }

  const addBox = (sz, pos, mat, parent = campG, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (ry) m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 1) 116m × 100m 夯土黄沙演武大校场地坪 + 收分条石护崖军垒深台基
  const wallKitMats = getSongCityWallMaterials();
  groundAt.collisionGuard?.registerObstacle({
    x: cx,
    z: cz,
    width: halfW * 2 + 32,
    depth: halfL * 2 + 32,
    yaw,
    kind: 'camp',
    priority: 1,
  });
  let minCampG = baseY;
  for (const lx of [-halfW, 0, halfW]) {
    for (const lz of [-halfL, 0, halfL]) {
      const [wx, wz] = toWorld(lx, lz);
      minCampG = Math.min(minCampG, groundAt(wx, wz));
    }
  }
  const campSkirtH = clamp(baseY - minCampG + 2.4, 2.0, 12.0);
  addBatteredBrickBlock(
    campG,
    [halfW * 2 + 0.8, campSkirtH, halfL * 2 + 0.8],
    [0, -campSkirtH * 0.5 + 0.06, 0],
    wallKitMats.northAshlarBrick,
    { batterRatio: 0.86, uvTileMeters: 2.2 },
  );
  if (campSkirtH > 3.5) {
    addCraggyCliffBoulders(campG, -halfW * 0.65, -Math.min(campSkirtH * 0.55, 3.8), halfL + 1.4, { count: 6, spreadX: 5.5, spreadZ: 2.6, scale: 1.9, seed: 881 });
    addCraggyCliffBoulders(campG, halfW * 0.65, -Math.min(campSkirtH * 0.55, 3.8), halfL + 1.4, { count: 6, spreadX: 5.5, spreadZ: 2.6, scale: 1.9, seed: 887 });
  }
  // 辕门外 34m × 7.6m 平整青石护门月台（承载六具拒马鹿角水平齐整列阵，再由 <= 23° 缓坡条石踏道落入军道！）
  const apronDrop = Math.max(2.0, campSkirtH * 0.85);
  addBatteredBrickBlock(campG, [34.0, apronDrop, 7.6], [0, -apronDrop * 0.5 + 0.04, halfL + 3.8], wallKitMats.northAshlarBrick, { batterRatio: 0.88, uvTileMeters: 2.1 });
  addBox([34.2, 0.18, 7.8], [0, 0.02, halfL + 3.8], km.bluestone);
  {
    const probeDelta = Math.abs(baseY - groundAt(...toWorld(0, halfL + 10.5)));
    const stepSpan = Math.max(4.8, probeDelta * 2.25);
    const zFoot = halfL + 7.6 + stepSpan;
    const [gateOutX, gateOutZ] = toWorld(0, zFoot);
    const gateOutG = groundAt(gateOutX, gateOutZ);
    if (Math.abs(baseY - gateOutG) > 0.16) {
      buildSongSteppedApproach(campG, {
        x: 0,
        zStart: halfL + 7.55,
        yStart: 0.10,
        zEnd: zFoot,
        yEnd: gateOutG - baseY + 0.16,
        width: 8.6,
        withSpiritWay: false,
        fixedSpan: true,
        stepMat: km.bluestone,
        railMat: km.ashlarDark,
      });
    }
  }
  addBox([halfW * 2 - 0.8, 0.18, halfL * 2 - 0.8], [0, 0.03, 0], wm.paradeSand);
  // 辕门中轴青石御道 + 中央演武青石压边大操场（52m × 42m）
  addBox([7.2, 0.20, 38.0], [0, 0.05, 30.0], km.bluestone);
  addBox([50.0, 0.22, 40.0], [-6.0, 0.06, -2.0], km.bluestone);
  addBox([48.0, 0.24, 38.0], [-6.0, 0.08, -2.0], wm.paradeSand);

  // 2) 四周尖桩原木排栅寨墙（正面 +Z 中央留 11.2m 辕门大道，一切营房严格置于排栅之内！）
  const stakeParts = [];
  const railParts = [];
  const pushStake = (lx, lz) => {
    const dy = 0.06;
    const body = new THREE.CylinderGeometry(0.11, 0.13, 3.35, 6);
    body.translate(lx, dy + 1.45, lz);
    stakeParts.push(body);
    const tip = new THREE.ConeGeometry(0.11, 0.44, 6);
    tip.translate(lx, dy + 3.34, lz);
    stakeParts.push(tip);
  };
  for (let x = -halfW; x <= halfW; x += 0.50) {
    pushStake(x, -halfL);
    if (Math.abs(x) > 5.6) pushStake(x, halfL);
  }
  for (let z = -halfL + 0.50; z <= halfL - 0.50; z += 0.50) {
    pushStake(-halfW, z);
    pushStake(halfW, z);
  }
  for (const ry of [0.90, 2.28]) {
    const backR = new THREE.BoxGeometry(halfW * 2, 0.13, 0.15);
    backR.translate(0, ry, -halfL - 0.08);
    railParts.push(backR);
    for (const sx of [-1, 1]) {
      const segW = halfW - 5.6;
      const frontR = new THREE.BoxGeometry(segW, 0.13, 0.15);
      frontR.translate(sx * (5.6 + segW * 0.5), ry, halfL + 0.08);
      railParts.push(frontR);
      const sideR = new THREE.BoxGeometry(0.15, 0.13, halfL * 2);
      sideR.translate(sx * (halfW + 0.08), ry, 0);
      railParts.push(sideR);
    }
  }
  const palisadeMesh = new THREE.Mesh(mergeGeometries(stakeParts, false), wm.palisadeWood);
  stakeParts.forEach(g => g.dispose());
  palisadeMesh.castShadow = true;
  palisadeMesh.receiveShadow = true;
  campG.add(palisadeMesh);
  const railMesh = new THREE.Mesh(mergeGeometries(railParts, false), wm.ropeBinding);
  railParts.forEach(g => g.dispose());
  campG.add(railMesh);

  // 门外护门月台上六具交叉尖刺「拒马鹿角」水平严整防线（绝不随陡坡上下悬挑！）
  for (const lx of [-13.6, -10.2, -6.8, 6.8, 10.2, 13.6]) {
    const lz = halfL + 3.8;
    const dy = 0.08;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.4, 6), km.cypressDark);
    spine.rotation.z = Math.PI * 0.5;
    spine.position.set(lx, dy + 0.70, lz);
    campG.add(spine);
    for (const ox of [-0.82, 0, 0.82]) {
      for (const ang of [0.68, -0.68]) {
        const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.062, 1.72, 5), wm.palisadeWood);
        spike.position.set(lx + ox, dy + 0.74, lz);
        spike.rotation.x = ang;
        campG.add(spike);
      }
    }
  }

  // 3) 辕门双阙飞檐谯楼 + 跨门复道 + 繁体右起「振武營」金匾 + 双杆宋字战旗
  for (const sx of [-6.8, 6.8]) {
    addBox([4.4, 3.9, 4.2], [sx, 1.90, halfL], km.ashlarDark);
    for (const px of [-1.65, 1.65]) {
      for (const pz of [-1.55, 1.55]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.05, 8), km.vermilion);
        col.position.set(sx + px, 3.85 + 1.52, halfL + pz);
        campG.add(col);
      }
    }
    const qRoof = getCurvedXieshanRoofGeometries(6.0, 5.8, 1.55);
    const qt = new THREE.Mesh(qRoof.tileGeom, km.greyTile);
    qt.position.set(sx, 6.92, halfL);
    campG.add(qt);
    const qtr = new THREE.Mesh(qRoof.trimGeom, km.cypressDark);
    qtr.position.set(sx, 6.92, halfL);
    campG.add(qtr);
  }
  addBox([9.8, 0.38, 2.8], [0, 4.68, halfL], km.cypressDark);
  addBox([9.8, 0.76, 0.14], [0, 5.24, halfL + 1.34], km.vermilion);
  addBox([2.85, 0.72, 0.14], [0, 5.08, halfL + 1.48], wm.plaqueWu);
  const gateRoof = getCurvedXieshanRoofGeometries(10.6, 4.5, 1.35);
  const grt = new THREE.Mesh(gateRoof.tileGeom, km.greyTile);
  grt.position.set(0, 7.12, halfL);
  campG.add(grt);

  // 4) 四角 + 东西两翼共 6 座高耸原木「瞭望哨楼」与动态巡视弓手
  const sentries = [];
  for (const [cx0, cz0] of [
    [-halfW + 2.8, -halfL + 2.8],
    [halfW - 2.8, -halfL + 2.8],
    [-halfW + 2.8, halfL - 2.8],
    [halfW - 2.8, halfL - 2.8],
    [-halfW + 2.8, 0],
    [halfW - 2.8, 0],
  ]) {
    const dy = 0.06;
    for (const ox of [-1.42, 1.42]) {
      for (const oz of [-1.42, 1.42]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.155, 6.6, 7), km.cypressDark);
        leg.position.set(cx0 + ox * 0.88, dy + 3.2, cz0 + oz * 0.88);
        campG.add(leg);
      }
    }
    addBox([3.5, 0.24, 3.5], [cx0, dy + 5.35, cz0], km.cedarWarm);
    addBox([3.5, 0.84, 0.12], [cx0, dy + 5.86, cz0 + 1.68], wm.palisadeWood);
    addBox([3.5, 0.84, 0.12], [cx0, dy + 5.86, cz0 - 1.68], wm.palisadeWood);
    addBox([0.12, 0.84, 3.5], [cx0 + 1.68, dy + 5.86, cz0], wm.palisadeWood);
    addBox([0.12, 0.84, 3.5], [cx0 - 1.68, dy + 5.86, cz0], wm.palisadeWood);
    const wtRoof = getCurvedXieshanRoofGeometries(5.0, 5.0, 1.42);
    const wtm = new THREE.Mesh(wtRoof.tileGeom, km.greyTile);
    wtm.position.set(cx0, dy + 7.68, cz0);
    campG.add(wtm);

    const sentry = buildSongFigure({ role: 'soldier', scale: 0.96, seed: Math.round(Math.abs(cx + cx0 + cz0)) });
    const baseYaw = cz0 >= 0 ? 0 : Math.PI;
    sentry.position.set(cx0, dy + 5.48, cz0);
    sentry.rotation.y = baseYaw;
    dynCampG.add(sentry);
    sentries.push({ fig: sentry, baseYaw, phase: sentries.length * 1.15 });
  }

  // 5) 校场北端巍峨「点将崇台 + 五开间聚义帅厅 + 13.6m 帥字大纛牙旗 + 聚将夔龙战鼓」
  const rx0 = -6.0, rz0 = -35.5;
  const platH = 2.48;
  addBox([22.4, platH + 0.8, 12.6], [rx0, platH * 0.5 - 0.35, rz0], km.ashlarDark);
  addBox([22.8, 0.26, 13.0], [rx0, platH + 0.06, rz0], km.bluestone);
  addBox([22.4, 0.66, 0.18], [rx0, platH + 0.48, rz0 - 6.2], km.marbleLight);
  for (const sx of [-11.1, 11.1]) {
    addBox([0.18, 0.66, 12.4], [rx0 + sx, platH + 0.48, rz0], km.marbleLight);
  }
  buildSongSteppedApproach(campG, {
    x: rx0,
    z: 0,
    zStart: rz0 + 6.2,
    yStart: platH + 0.14,
    zEnd: rz0 + 11.0,
    yEnd: 0.12,
    width: 5.4,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: km.marbleLight,
  });

  const hallY = platH + 0.18;
  const hallH = 3.65;
  addBox([14.4, hallH, 6.8], [rx0, hallY + hallH * 0.5, rz0 - 1.4], km.whitePlaster);
  for (const px of [-6.8, -3.4, 0, 3.4, 6.8]) {
    for (const pz of [-4.7, 2.0]) {
      if (px === 0 && pz > 0) continue;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, hallH, 8), km.vermilion);
      col.position.set(rx0 + px, hallY + hallH * 0.5, rz0 + pz);
      campG.add(col);
    }
  }
  addMullionedWindowOrDoor(campG, { width: 2.85, height: 2.65, pos: [rx0, hallY + 1.34, rz0 + 2.04], isDoor: true, bays: 4 });
  for (const wxOff of [-4.8, 4.8]) {
    addMullionedWindowOrDoor(campG, { width: 2.05, height: 1.55, pos: [rx0 + wxOff, hallY + 1.85, rz0 + 2.04], isDoor: false, bays: 3 });
  }
  addDougongBracketRow(campG, { x: rx0, z: rz0 - 1.4, width: 14.8, depth: 7.0, y: hallY + hallH + 0.06, countX: 8, countZ: 4, scale: 0.92 });
  const hallRoof = getCurvedXieshanRoofGeometries(17.6, 9.8, 2.25);
  const hrt = new THREE.Mesh(hallRoof.tileGeom, km.greyTile);
  hrt.position.set(rx0, hallY + hallH + 0.24, rz0 - 1.4);
  campG.add(hrt);
  const hrtr = new THREE.Mesh(hallRoof.trimGeom, km.cypressDark);
  hrtr.position.set(rx0, hallY + hallH + 0.24, rz0 - 1.4);
  campG.add(hrtr);
  addBox([1.85, 0.72, 0.12], [rx0, hallY + hallH - 0.28, rz0 + 2.16], wm.plaqueShuai);

  // 台前左右两面巨型朱漆「聚将夔龙战鼓」与擂鼓鼓手
  const drummers = [];
  for (const sx of [-7.8, 7.8]) {
    addBox([1.45, 1.20, 1.02], [rx0 + sx, hallY + 0.60, rz0 + 4.1], km.cypressDark);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 1.15, 14), wm.tentTrimCrimson);
    drum.rotation.x = Math.PI * 0.5;
    drum.position.set(rx0 + sx, hallY + 1.58, rz0 + 4.1);
    campG.add(drum);
    for (const fz of [-0.59, 0.59]) {
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.03, 14), wm.tentCanvas);
      head.rotation.x = Math.PI * 0.5;
      head.position.set(rx0 + sx, hallY + 1.58, rz0 + 4.1 + fz);
      campG.add(head);
    }
    const drummer = buildSongFigure({ role: 'soldier', scale: 1.01, seed: sx < 0 ? 705 : 706 });
    drummer.position.set(rx0 + sx, hallY + 0.04, rz0 + 2.95);
    drummer.rotation.y = 0;
    const sticks = [];
    for (const sideS of [-0.22, 0.22]) {
      const sp = new THREE.Group();
      sp.position.set(sideS, 1.22, 0.18);
      const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.52, 5), km.cedarWarm);
      mallet.rotation.x = Math.PI * 0.42;
      mallet.position.set(0, 0.04, 0.22);
      sp.add(mallet);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), wm.tentTrimCrimson);
      tip.position.set(0, 0.09, 0.46);
      sp.add(tip);
      drummer.add(sp);
      sticks.push(sp);
    }
    dynCampG.add(drummer);
    drummers.push({ fig: drummer, sticks, phase: sx < 0 ? 0 : 0.8 });
  }

  // 13.6m 擎天「帥」字牙旗大纛 + 两杆辕门「宋」字门旗 + 点将台东西旌旗
  const animatedBanners = [];
  const addWarBanner = (bx, by, bz, poleH, plaqueMat) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, poleH, 8), km.vermilion);
    mast.position.set(bx, by + poleH * 0.5, bz);
    campG.add(mast);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.48, 6), km.goldTrim);
    finial.position.set(bx, by + poleH + 0.24, bz);
    campG.add(finial);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.5, 6), km.goldTrim);
    cross.rotation.z = Math.PI * 0.5;
    cross.position.set(bx + 1.08, by + poleH - 0.48, bz);
    campG.add(cross);

    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.25, 2.95, 0.05), plaqueMat);
    flag.position.set(bx + 1.15, by + poleH - 1.98, bz);
    dynCampG.add(flag);
    animatedBanners.push({ mesh: flag, baseRotY: 0, phase: bx * 0.3 + bz * 0.2 });
  };
  addWarBanner(rx0 + 12.6, 0.15, rz0 + 5.6, 13.6, wm.plaqueShuai);
  addWarBanner(rx0 - 14.2, 0.15, rz0 + 5.6, 11.4, wm.plaqueSong);
  addWarBanner(-8.8, 0.15, halfL + 1.8, 9.4, wm.plaqueSong);
  addWarBanner(8.8, 0.15, halfL + 1.8, 9.4, wm.plaqueSong);

  // 台上主帅与四名持戟带甲亲卫
  const general = buildSongFigure({ role: 'scholar', scale: 1.08, seed: 701 });
  general.position.set(rx0, hallY + 0.04, rz0 + 4.2);
  dynCampG.add(general);
  const guards = [];
  for (const gx of [-3.6, -1.8, 1.8, 3.6]) {
    const guard = buildSongFigure({ role: 'soldier', scale: 1.03, seed: 710 + Math.round(gx * 3) });
    guard.position.set(rx0 + gx, hallY + 0.04, rz0 + 4.5);
    dynCampG.add(guard);
    guards.push({ fig: guard, baseX: rx0 + gx, phase: gx });
  }

  // 6) 校场中央三军动态演武大阵（共 66 名甲士 + 督操都头 + 巡营卫队，彻底告别木头桩子！）：
  //    A. 36名北宋步人甲长枪重盾方阵（6排 × 6列，齐步刺枪突刺演武）
  const rg = getDynamicRigGeometries();
  const spearTroopers = [];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const sx = -26.5 + col * 3.5;
      const sz = -17.5 + row * 3.8;
      const trooper = buildSongFigure({ role: 'soldier', scale: 1.0, seed: 800 + row * 7 + col });
      trooper.position.set(sx, 0.18, sz);
      trooper.rotation.y = Math.PI;
      const spearGrp = new THREE.Group();
      spearGrp.position.set(0.32, 1.15, -0.08);
      trooper.add(spearGrp);
      const spear = new THREE.Mesh(rg.spearShaft, km.cedarWarm);
      spear.position.set(0, 0.45, 0);
      spearGrp.add(spear);
      const spearHead = new THREE.Mesh(rg.spearHead, wm.steelBlade);
      spearHead.position.set(0, 2.23, 0);
      spearGrp.add(spearHead);
      const tassel = new THREE.Mesh(rg.spearTassel, wm.redTassel);
      tassel.position.set(0, 1.95, 0);
      spearGrp.add(tassel);
      let shield = null;
      if (row < 2) {
        shield = new THREE.Mesh(rg.shieldBox, wm.shieldFace);
        shield.position.set(-0.30, 0.88, -0.24);
        shield.rotation.x = -0.14;
        const boss = new THREE.Mesh(rg.shieldBoss, wm.steelBlade);
        boss.position.set(0, 0.04, -0.03);
        shield.add(boss);
        trooper.add(shield);
      }
      dynCampG.add(trooper);
      spearTroopers.push({ fig: trooper, spearGrp, shield, baseX: sx, baseZ: sz, row, col });
    }
  }
  //    B. 18名北宋「神臂弓弩手」三叠轮射方阵（3排 × 6列，蹲装·起立·举弩·齐射飞矢！）
  const crossbowTroopers = [];
  const crossbowBolts = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      const sx = -1.5 + col * 3.2;
      const sz = -15.5 + row * 3.8;
      const crossbowman = buildSongFigure({ role: 'soldier', scale: 0.99, seed: 850 + row * 9 + col });
      crossbowman.position.set(sx, 0.18, sz);
      crossbowman.rotation.y = Math.PI;
      const bowGrp = new THREE.Group();
      bowGrp.position.set(0.18, 1.16, 0.32);
      crossbowman.add(bowGrp);
      const stock = new THREE.Mesh(rg.xbowStock, km.cypressDark);
      bowGrp.add(stock);
      const prod = new THREE.Mesh(rg.xbowProd, km.cedarWarm);
      prod.position.set(0, 0.02, 0.36);
      bowGrp.add(prod);
      const str = new THREE.Mesh(rg.xbowString, wm.ropeBinding);
      str.rotation.z = Math.PI * 0.5;
      str.position.set(0, 0.04, 0.12);
      bowGrp.add(str);
      dynCampG.add(crossbowman);
      crossbowTroopers.push({ fig: crossbowman, bowGrp, baseX: sx, baseZ: sz, row, col });
      if (row === 0) {
        const bolt = new THREE.Group();
        const shaft = new THREE.Mesh(rg.boltShaft, km.cedarWarm);
        shaft.rotation.x = Math.PI * 0.5;
        bolt.add(shaft);
        const tip = new THREE.Mesh(rg.boltTip, wm.steelBlade);
        tip.rotation.x = -Math.PI * 0.5;
        tip.position.z = -0.38;
        bolt.add(tip);
        bolt.position.set(sx, 1.36, sz - 0.8);
        dynCampG.add(bolt);
        crossbowBolts.push({ mesh: bolt, baseX: sx, startZ: sz - 0.8, col });
      }
    }
  }
  //    C. 12名斩马大刀与画戟突击队（2排 × 6列，挥斩劈刺演武）+ 两名往返巡阅督操都头 + 四人巡营卫队
  const halberdiers = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const sx = -16.5 + col * 3.8;
      const sz = 8.5 + row * 4.0;
      const halberdier = buildSongFigure({ role: 'soldier', scale: 1.02, seed: 890 + row * 7 + col });
      halberdier.position.set(sx, 0.18, sz);
      halberdier.rotation.y = Math.PI;
      const halberdGrp = new THREE.Group();
      halberdGrp.position.set(0.32, 1.12, -0.04);
      halberdier.add(halberdGrp);
      const pole = new THREE.Mesh(rg.halberdPole, km.cypressDark);
      pole.position.set(0, 0.32, 0);
      halberdGrp.add(pole);
      const blade = new THREE.Mesh(rg.halberdBlade, wm.steelBlade);
      blade.position.set(0.03, 1.86, 0);
      halberdGrp.add(blade);
      const cresc = new THREE.Mesh(rg.halberdCrescent, wm.steelBlade);
      cresc.position.set(-0.08, 1.78, 0);
      halberdGrp.add(cresc);
      const tassel = new THREE.Mesh(rg.spearTassel, wm.redTassel);
      tassel.position.set(0, 1.56, 0);
      halberdGrp.add(tassel);
      dynCampG.add(halberdier);
      halberdiers.push({ fig: halberdier, halberdGrp, baseX: sx, baseZ: sz, row, col });
    }
  }
  const drillMasters = [];
  for (const [mx, mz, myaw, msd, spanZ] of [[-5.0, -5.5, -Math.PI * 0.5, 888, 9.5], [16.8, -6.5, Math.PI * 0.5, 889, 8.5]]) {
    const dm = buildAnimatedSongWalker({ role: 'bailiff', carrying: false, hat: false, scale: 1.05, seed: msd });
    dm.group.position.set(mx, 0.18, mz);
    dm.group.rotation.y = myaw;
    dynCampG.add(dm.group);
    drillMasters.push({ ...dm, baseX: mx, baseZ: mz, spanZ, phase: msd * 0.1 });
  }
  // 辕门中轴御道 4 人列队巡营甲士（自校场南端 z = -12 经辕门门洞巡行至护门月台 z = 54）
  const campPatrol = [];
  for (let p = 0; p < 4; p++) {
    const pw = buildAnimatedSongWalker({ role: 'soldier', carrying: false, hat: false, scale: 1.01, seed: 960 + p * 7 });
    pw.group.position.set(p % 2 === 0 ? -0.85 : 0.85, 0.18, 18.0 + Math.floor(p / 2) * 2.4);
    dynCampG.add(pw.group);
    campPatrol.push({
      ...pw,
      laneX: p % 2 === 0 ? -0.85 : 0.85,
      zOffset: Math.floor(p / 2) * 2.4,
    });
  }

  // 校场西侧六架十八般兵器架 + 演武石锁排
  for (const wz of [-16.0, -10.5, -5.0, 0.5, 6.0, 11.5]) {
    addWeaponRack(campG, -31.5, 0.18, wz, Math.PI * 0.5, wm, km);
  }

  // 7) 西北区后勤重地：五开间砖木「軍器庫」(-44, -32) + 双座高脚圆廪「軍糧倉」(-44, -13 & -1)（严格位于排栅内！）
  {
    const ax = -44.0, az = -32.0;
    const armory = new THREE.Group();
    armory.position.set(ax, 0.14, az);
    armory.rotation.y = Math.PI * 0.5; // 面朝东侧大校场
    campG.add(armory);
    addBox([15.6, 0.42, 8.6], [0, 0.21, 0], km.ashlarDark, armory);
    addBox([14.4, 3.35, 7.2], [0, 0.42 + 1.68, 0], km.whitePlaster, armory);
    for (const px of [-6.6, -2.2, 2.2, 6.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.35, 8), km.cypressDark);
      col.position.set(px, 0.42 + 1.68, 3.68);
      armory.add(col);
    }
    addMullionedWindowOrDoor(armory, { width: 2.45, height: 2.35, pos: [0, 1.60, 3.64], isDoor: true, bays: 4 });
    for (const wxOff of [-4.4, 4.4]) {
      addMullionedWindowOrDoor(armory, { width: 1.75, height: 1.35, pos: [wxOff, 2.05, 3.64], isDoor: false, bays: 3 });
    }
    addBox([2.45, 0.62, 0.12], [0, 3.38, 3.82], wm.plaqueJunqi, armory);
    const armRoof = getCurvedXuanshanRoofGeometries(16.8, 9.2, 1.68);
    const art = new THREE.Mesh(armRoof.tileGeom, km.greyTile);
    art.position.set(0, 3.82, 0);
    armory.add(art);

    // 两座宋制防潮高台圆廪「軍糧倉」（夯土青砖圆仓身 + 攒尖瓦顶 + 透气风楼 + 粮袋垛）
    for (const [gz, gIdx] of [[-14.5, 0], [-2.5, 1]]) {
      const gx = -44.0;
      const gran = new THREE.Group();
      gran.position.set(gx, 0.14, gz);
      gran.rotation.y = Math.PI * 0.5;
      campG.add(gran);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.62, 14), km.ashlarDark);
      plinth.position.y = 0.31;
      gran.add(plinth);
      const drumWall = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.25, 3.35, 16), wm.commandTentCloth);
      drumWall.position.y = 0.62 + 1.68;
      drumWall.castShadow = true;
      drumWall.receiveShadow = true;
      gran.add(drumWall);
      for (let rib = 0; rib < 8; rib++) {
        const ra = (rib / 8) * TAU;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.38, 0.14), km.cypressDark);
        post.position.set(Math.cos(ra) * 4.20, 0.62 + 1.68, Math.sin(ra) * 4.20);
        gran.add(post);
      }
      addBox([1.25, 1.85, 0.18], [0, 1.56, 4.22], km.cypressDark, gran);
      if (gIdx === 0) {
        addBox([2.15, 0.56, 0.12], [0, 3.18, 4.34], wm.plaqueJunliang, gran);
      }
      const coneRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.85, outerR: 5.45, rise: 1.95, cornerLift: 0.22, radialSegs: 6 });
      const crm = new THREE.Mesh(coneRoof, km.greyTile);
      crm.position.y = 3.96;
      gran.add(crm);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.92, 0.68, 8), km.cypressDark);
      vent.position.y = 5.42;
      gran.add(vent);
      const capRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.10, outerR: 1.48, rise: 0.72, cornerLift: 0.14, radialSegs: 4 });
      const capM = new THREE.Mesh(capRoof, km.greyTile);
      capM.position.y = 5.75;
      gran.add(capM);
    }
  }

  // 8) 西南隅：八道「挡土墙草靶大射圃」+ 5名挽弓习射弓手与飞矢破空动画（靶后设夯土护墙，绝不射穿寨栅！）
  addBox([32.0, 2.55, 1.65], [-31.0, 1.32, 42.8], wm.paradeSand);
  addBox([32.4, 0.36, 1.95], [-31.0, 0.22, 42.8], km.ashlarDark);
  const archers = [];
  const flyingArrows = [];
  for (let t = 0; t < 8; t++) {
    const tx = -44.5 + t * 3.85;
    const tz = 40.6;
    addBox([0.12, 1.82, 0.12], [tx, 0.95, tz + 0.35], km.cypressDark);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 16), wm.archeryTarget);
    disc.rotation.x = Math.PI * 0.5 - 0.12;
    disc.position.set(tx, 1.42, tz);
    campG.add(disc);
    if (t % 2 === 0 || t === 3 || t === 5) {
      const archer = buildSongFigure({ role: 'soldier', scale: 0.99, seed: 910 + t });
      archer.position.set(tx, 0.18, 25.5);
      archer.rotation.y = 0;
      const bow = new THREE.Mesh(rg.bowTorus, km.cedarWarm);
      bow.position.set(0.18, 1.24, 0.30);
      bow.rotation.y = Math.PI * 0.5;
      archer.add(bow);
      dynCampG.add(archer);
      archers.push({ fig: archer, bow, tx, phase: archers.length * 0.37 });

      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(rg.arrowShaft, km.cedarWarm);
      shaft.rotation.x = Math.PI * 0.5;
      arrow.add(shaft);
      const head = new THREE.Mesh(rg.boltTip, wm.steelBlade);
      head.rotation.x = Math.PI * 0.5;
      head.position.z = 0.44;
      arrow.add(head);
      const fletch = new THREE.Mesh(rg.arrowFletch, wm.redTassel);
      fletch.rotation.x = Math.PI * 0.5;
      fletch.position.z = -0.36;
      arrow.add(fletch);
      arrow.position.set(tx, 1.42, 26.0);
      dynCampG.add(arrow);
      flyingArrows.push({ mesh: arrow, tx, startZ: 25.9, endZ: 40.48, phase: flyingArrows.length * 0.37 });
    }
  }

  // 9) 营盘东区：2座中军参谋大帐 + 18座宋军连营行军布帐（三列严整营街）+ 4处炊事篝火铁锅
  addSongArmyTent(campG, 29.0, 0.12, -36.5, 0, true, wm, km);
  addSongArmyTent(campG, 44.5, 0.12, -36.5, 0, true, wm, km);
  for (let r = 0; r < 6; r++) {
    const tz = -23.5 + r * 6.8;
    addSongArmyTent(campG, 22.8, 0.12, tz, Math.PI * 0.5, false, wm, km);
    addSongArmyTent(campG, 35.8, 0.12, tz, -Math.PI * 0.5, false, wm, km);
    addSongArmyTent(campG, 47.6, 0.12, tz, -Math.PI * 0.5, false, wm, km);
  }
  for (const [fx, fz] of [[29.2, -16.8], [29.2, 3.6], [41.8, -10.0], [41.8, 10.4]]) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.65, 5), wm.ironDark);
      pole.position.set(fx + Math.cos(a) * 0.36, 0.78, fz + Math.sin(a) * 0.36);
      pole.rotation.z = Math.cos(a) * 0.28;
      pole.rotation.x = -Math.sin(a) * 0.28;
      campG.add(pole);
    }
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8, 0, TAU, Math.PI * 0.35, Math.PI * 0.65), wm.ironDark);
    pot.position.set(fx, 0.72, fz);
    campG.add(pot);
    const ember = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.24, 7), wm.emberGlow);
    ember.position.set(fx, 0.22, fz);
    campG.add(ember);
  }

  // 10) 东南隅：木栏围合「御马苑牧马场」+ 七开间披檐战马厩 + 饮马木槽 + 10匹动态北宋战马 + 巡视圉人马夫
  const stableHorses = [];
  const paddockHorses = [];
  let groomWalker = null;
  {
    const pxMin = 19.5, pxMax = 51.5, pzMin = 21.5, pzMax = 44.5;
    const sx0 = 35.5, sz0 = 40.8;
    // 牧马苑原木横栏围场（北面留 4.6m 牵马敞口）
    for (let x = pxMin; x <= pxMax; x += 3.2) {
      if (Math.abs(x - sx0) > 2.4) addBox([0.14, 1.18, 0.14], [x, 0.65, pzMin], wm.palisadeWood);
      addBox([0.14, 1.18, 0.14], [x, 0.65, pzMax], wm.palisadeWood);
    }
    for (let z = pzMin + 3.2; z < pzMax; z += 3.2) {
      addBox([0.14, 1.18, 0.14], [pxMin, 0.65, z], wm.palisadeWood);
      addBox([0.14, 1.18, 0.14], [pxMax, 0.65, z], wm.palisadeWood);
    }
    for (const ry of [0.52, 0.98]) {
      addBox([13.2, 0.09, 0.09], [pxMin + 6.6, ry, pzMin], wm.ropeBinding);
      addBox([13.2, 0.09, 0.09], [pxMax - 6.6, ry, pzMin], wm.ropeBinding);
      addBox([pxMax - pxMin, 0.09, 0.09], [sx0, ry, pzMax], wm.ropeBinding);
      addBox([0.09, 0.09, pzMax - pzMin], [pxMin, ry, (pzMin + pzMax) * 0.5], wm.ropeBinding);
      addBox([0.09, 0.09, pzMax - pzMin], [pxMax, ry, (pzMin + pzMax) * 0.5], wm.ropeBinding);
    }

    // 长廊披檐战马厩
    addBox([23.6, 0.18, 5.6], [sx0, 0.12, sz0], km.bluestone);
    for (const px of [-10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8]) {
      for (const pz of [-2.4, 2.4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.95, 7), km.cypressDark);
        col.position.set(sx0 + px, 1.56, sz0 + pz);
        campG.add(col);
      }
    }
    const stableRoof = getCurvedXuanshanRoofGeometries(25.2, 6.8, 1.28);
    const srt = new THREE.Mesh(stableRoof.tileGeom, km.greyTile);
    srt.position.set(sx0, 3.08, sz0);
    campG.add(srt);
    addBox([19.6, 0.50, 0.72], [sx0, 0.38, sz0 - 1.65], km.cedarWarm);
    for (let h = 0; h < 6; h++) {
      const horse = buildSculptedWarhorse({ wm, seed: h + 1, saddled: h % 2 === 0 });
      horse.position.set(sx0 - 8.8 + h * 3.5, 0.18, sz0 + 0.18);
      horse.rotation.y = Math.PI + (h % 2 === 0 ? 0.08 : -0.08);
      dynCampG.add(horse);
      stableHorses.push({ horse, phase: h * 1.15 });
    }
    // 牧场内环绕跑马圈信步小跑的 4 匹骏马 + 往返饲马圉人
    for (let k = 0; k < 4; k++) {
      const hsd = 11 + k;
      const freeHorse = buildSculptedWarhorse({ wm, seed: hsd, saddled: k === 0 });
      freeHorse.position.set(35.5, 0.14, 29.5);
      dynCampG.add(freeHorse);
      paddockHorses.push({
        horse: freeHorse,
        phase: (k / 4) * TAU,
        speed: 0.38 + (k % 2) * 0.06,
        rx: 10.6 - (k % 2) * 1.8,
        rz: 3.8 - (k % 2) * 0.6,
      });
    }
    groomWalker = buildAnimatedSongWalker({ role: 'soldier', carrying: false, hat: false, scale: 0.98, seed: 945 });
    groomWalker.group.position.set(35.5, 0.14, 36.2);
    dynCampG.add(groomWalker.group);
  }

  const pushLocalCollider = (lx, lz, w, d, minY, maxY) => {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hw = (w * c + d * s) * 0.5;
    const hd = (w * s + d * c) * 0.5;
    const [wx, wz] = toWorld(lx, lz);
    colliders?.push({
      type: 'box',
      min: [wx - hw, baseY + minY, wz - hd],
      max: [wx + hw, baseY + maxY, wz + hd],
    });
  };
  // 整座大营校场高台与护门月台实体地面碰撞盒（根除低飞或落足时穿入大营地坪下方原坡面的穿模！）
  pushLocalCollider(0, 0, halfW * 2 + 0.8, halfL * 2 + 0.8, -campSkirtH, 0.12);
  pushLocalCollider(0, halfL + 3.8, 34.2, 7.8, -apronDrop, 0.10);
  // 营寨四周原木排栅碰撞体（南门中央留 9.2m 通道供主角出入）
  pushLocalCollider(0, -halfL, halfW * 2, 1.2, -0.5, 3.8);
  pushLocalCollider(-halfW, 0, 1.2, halfL * 2, -0.5, 3.8);
  pushLocalCollider(halfW, 0, 1.2, halfL * 2, -0.5, 3.8);
  pushLocalCollider(-(halfW + 5.6) * 0.5, halfL, halfW - 5.6, 1.2, -0.5, 3.8);
  pushLocalCollider((halfW + 5.6) * 0.5, halfL, halfW - 5.6, 1.2, -0.5, 3.8);
  // 辕门双阙谯楼与跨门复道（门洞下方留空可通行，两侧阙台与上方城楼阻挡穿模）
  pushLocalCollider(-6.8, halfL, 4.8, 4.6, -0.5, 8.6);
  pushLocalCollider(6.8, halfL, 4.8, 4.6, -0.5, 8.6);
  pushLocalCollider(0, halfL, 10.6, 4.5, 4.4, 8.6);
  // 6座四角与两翼瞭望哨楼
  for (const [cx0, cz0] of [
    [-halfW + 2.8, -halfL + 2.8],
    [halfW - 2.8, -halfL + 2.8],
    [-halfW + 2.8, halfL - 2.8],
    [halfW - 2.8, halfL - 2.8],
    [-halfW + 2.8, 0],
    [halfW - 2.8, 0],
  ]) {
    pushLocalCollider(cx0, cz0, 3.6, 3.6, -0.2, 8.8);
  }
  // 北端聚义帅厅与点将崇台
  pushLocalCollider(rx0, rz0 - 1.4, 15.2, 7.6, 0, 9.2);
  pushLocalCollider(rx0, rz0, 22.8, 13.0, -0.8, platH + 0.12);
  // 军器库与两座军粮圆廪
  pushLocalCollider(-44.0, -32.0, 8.8, 15.8, -0.2, 5.8);
  pushLocalCollider(-44.0, -14.5, 9.4, 9.4, -0.2, 6.4);
  pushLocalCollider(-44.0, -2.5, 9.4, 9.4, -0.2, 6.4);
  // 射圃挡土护墙
  pushLocalCollider(-31.0, 42.8, 32.4, 2.0, -0.2, 2.9);
  // 东区中军大帐与18座行军营帐
  pushLocalCollider(29.0, -36.5, 7.4, 7.4, -0.2, 4.8);
  pushLocalCollider(44.5, -36.5, 7.4, 7.4, -0.2, 4.8);
  for (let r = 0; r < 6; r++) {
    const tz = -23.5 + r * 6.8;
    pushLocalCollider(22.8, tz, 4.4, 4.4, -0.2, 3.3);
    pushLocalCollider(35.8, tz, 4.4, 4.4, -0.2, 3.3);
    pushLocalCollider(47.6, tz, 4.4, 4.4, -0.2, 3.3);
  }
  // 东南隅战马厩
  pushLocalCollider(35.5, 40.8, 24.0, 6.0, -0.2, 4.4);

  function update(_dt, t) {
    // 1) 旌旗猎猎迎风招展
    for (const b of animatedBanners) {
      b.mesh.rotation.y = b.baseRotY + Math.sin(t * 2.2 + b.phase) * 0.16;
      b.mesh.rotation.z = Math.cos(t * 2.9 + b.phase) * 0.04;
    }
    // 2) 点将台双夔龙大鼓鼓手激昂擂鼓 + 主帅顾盼挥斥 + 亲卫肃立微动
    for (const d of drummers) {
      const beat = t * 7.2 + d.phase;
      d.fig.rotation.x = Math.sin(beat * 2) * 0.08;
      d.sticks[0].rotation.x = Math.sin(beat) * 0.55;
      d.sticks[1].rotation.x = -Math.sin(beat) * 0.55;
    }
    general.rotation.y = Math.sin(t * 0.75) * 0.24;
    for (const g of guards) {
      g.fig.rotation.y = Math.sin(t * 0.9 + g.phase) * 0.12;
    }
    // 3) 6座哨楼弓手左右巡视戒备
    for (const s of sentries) {
      s.fig.rotation.y = s.baseYaw + Math.sin(t * 0.68 + s.phase) * 0.52;
    }
    // 4) 36名步人甲长枪方阵：随鼓点齐步突刺演武（弓步前冲 + 挺枪猛刺 + 前排架盾）
    for (const st of spearTroopers) {
      const ph = t * 2.8 - st.row * 0.28 + (st.col % 2) * 0.08;
      const wave = Math.sin(ph);
      const lunge = Math.max(0, wave);
      st.fig.position.z = st.baseZ - lunge * 0.34;
      st.fig.position.y = 0.18 + Math.abs(wave) * 0.03;
      st.fig.rotation.x = lunge * 0.14;
      st.spearGrp.position.z = -0.08 + lunge * 0.52;
      st.spearGrp.rotation.x = -0.22 - lunge * 0.62;
      if (st.shield) {
        st.shield.position.z = -0.24 - lunge * 0.12;
        st.shield.rotation.x = -0.14 + lunge * 0.10;
      }
    }
    // 5) 18名神臂弓弩手三叠轮射（蹲装·起立·举弩·发射后坐 + 6支破空弩矢飞掠校场）
    for (const cb of crossbowTroopers) {
      const cyc = (t * 0.72 + cb.row * 0.333) % 1;
      if (cyc < 0.35) {
        // 蹲姿踏张上弦
        const u = Math.sin((cyc / 0.35) * Math.PI);
        cb.fig.position.y = 0.18 - u * 0.16;
        cb.fig.position.z = cb.baseZ;
        cb.fig.rotation.x = u * 0.24;
        cb.bowGrp.rotation.x = 0.35 * u;
      } else if (cyc < 0.78) {
        // 挺身平端瞄准
        cb.fig.position.y = 0.18;
        cb.fig.position.z = cb.baseZ;
        cb.fig.rotation.x = -0.05;
        cb.bowGrp.rotation.x = -0.08;
      } else {
        // 齐射微震后坐
        const rec = Math.sin(((cyc - 0.78) / 0.22) * Math.PI);
        cb.fig.position.y = 0.18;
        cb.fig.position.z = cb.baseZ + rec * 0.14;
        cb.fig.rotation.x = -0.12 * rec;
        cb.bowGrp.rotation.x = -0.18 * rec;
      }
    }
    for (const bolt of crossbowBolts) {
      const bFrac = (t * 1.45 + bolt.col * 0.14) % 1;
      bolt.mesh.position.z = THREE.MathUtils.lerp(bolt.startZ, -29.5, bFrac);
      bolt.mesh.position.y = 1.36 + Math.sin(bFrac * Math.PI) * 0.55;
      bolt.mesh.rotation.x = -Math.cos(bFrac * Math.PI) * 0.12;
    }
    // 6) 12名斩马大刀画戟突击队：旋身劈砍演武
    for (const hb of halberdiers) {
      const ph = t * 2.35 + hb.col * 0.45 + hb.row * 0.9;
      const s = Math.sin(ph), c = Math.cos(ph);
      hb.fig.position.x = hb.baseX + s * 0.22;
      hb.fig.position.z = hb.baseZ - Math.max(0, c) * 0.26;
      hb.fig.rotation.y = Math.PI + s * 0.42;
      hb.halberdGrp.rotation.x = -0.35 + c * 0.68;
      hb.halberdGrp.rotation.z = s * 0.45;
    }
    // 7) 两名督操都头沿阵侧平滑半圆回转巡视 + 4名辕门卫队沿御道平滑环路齐步巡逻（杜绝 180° 瞬间硬翻！）
    const sampleZStadium = (cx, cz, halfSpan, laneR, dist) => {
      const straight = Math.max(2.0, halfSpan * 2);
      const arc = Math.PI * laneR;
      const loop = straight * 2 + arc * 2;
      const s = ((dist % loop) + loop) % loop;
      if (s <= straight) {
        return { x: cx + laneR, z: cz - halfSpan + s, yaw: 0 };
      }
      if (s <= straight + arc) {
        const th = ((s - straight) / arc) * Math.PI;
        return { x: cx + laneR * Math.cos(th), z: cz + halfSpan + laneR * Math.sin(th), yaw: -th };
      }
      if (s <= straight * 2 + arc) {
        return { x: cx - laneR, z: cz + halfSpan - (s - straight - arc), yaw: Math.PI };
      }
      const th = ((s - straight * 2 - arc) / arc) * Math.PI;
      return { x: cx - laneR * Math.cos(th), z: cz - halfSpan - laneR * Math.sin(th), yaw: Math.PI - th };
    };
    for (const dm of drillMasters) {
      const p = sampleZStadium(dm.baseX, dm.baseZ, dm.spanZ, 0.72, t * 1.35 + dm.phase * 8.0);
      dm.group.position.set(p.x, 0.18, p.z);
      dm.group.rotation.y = p.yaw;
      const swing = Math.sin(t * 4.2 + dm.phase) * 0.36;
      dm.leftLeg.rotation.x = swing;
      dm.rightLeg.rotation.x = -swing;
      dm.leftArm.rotation.x = -swing * 0.6;
      dm.rightArm.rotation.x = -0.28 + swing * 0.2;
    }
    campPatrol.forEach((pw, idx) => {
      const p = sampleZStadium(pw.laneX, 19.0, 31.0, 0.85, t * 1.48 - pw.zOffset);
      pw.group.position.set(p.x, 0.18, p.z);
      pw.group.rotation.y = p.yaw;
      const swing = Math.sin(t * 4.6 + idx * 0.8) * 0.38;
      pw.leftLeg.rotation.x = swing;
      pw.rightLeg.rotation.x = -swing;
      pw.leftArm.rotation.x = -swing * 0.6;
      pw.rightArm.rotation.x = -0.28 + swing * 0.15;
    });
    // 8) 西南射圃 5 名弓手挽弓齐射 + 5 支羽箭抛物线破空钉入草靶红心！
    for (let i = 0; i < archers.length; i++) {
      const ar = archers[i];
      const arrow = flyingArrows[i];
      const u = (t * 0.68 + ar.phase) % 1;
      const draw = u < 0.35 ? (u / 0.35) : (u < 0.45 ? 1 - (u - 0.35) * 10 : 0);
      ar.fig.rotation.y = draw * 0.18;
      ar.bow.position.z = 0.30 + draw * 0.08;
      if (u < 0.35) {
        // 搭箭引弓阶段
        arrow.mesh.position.set(ar.tx + 0.16, 1.42, ar.startZ - draw * 0.22);
        arrow.mesh.rotation.set(0, 0, 0);
      } else if (u < 0.82) {
        // 羽箭离弦抛物线飞向草靶
        const f = (u - 0.35) / 0.47;
        const curZ = THREE.MathUtils.lerp(ar.startZ, arrow.endZ, f);
        const curY = 1.42 + Math.sin(f * Math.PI) * 1.18;
        arrow.mesh.position.set(ar.tx, curY, curZ);
        arrow.mesh.rotation.set(-Math.cos(f * Math.PI) * 0.22, 0, 0);
      } else {
        // 钉入靶心微颤
        arrow.mesh.position.set(ar.tx, 1.42, arrow.endZ);
        arrow.mesh.rotation.set(0.05, 0, 0);
      }
    }
    // 9) 东南御马苑：马厩 6 匹战马低头饮水甩尾 + 牧场 4 匹骏马环场小跑 + 圉人往返巡视
    for (const sh of stableHorses) {
      const ud = sh.horse.userData;
      if (ud?.neckPivot) ud.neckPivot.rotation.x = Math.sin(t * 1.6 + sh.phase) * 0.22 + 0.10;
      if (ud?.tailPivot) ud.tailPivot.rotation.z = Math.sin(t * 3.4 + sh.phase) * 0.28;
    }
    for (const ph of paddockHorses) {
      const ang = t * ph.speed + ph.phase;
      const hx = 35.5 + Math.cos(ang) * ph.rx;
      const hz = 29.8 + Math.sin(ang) * ph.rz;
      const dx = -Math.sin(ang) * ph.rx * ph.speed;
      const dz = Math.cos(ang) * ph.rz * ph.speed;
      const gait = t * 7.8 + ph.phase * 3.0;
      ph.horse.position.set(hx, 0.14 + Math.abs(Math.sin(gait)) * 0.06, hz);
      ph.horse.rotation.y = Math.atan2(dx, dz);
      const ud = ph.horse.userData;
      if (ud?.legPivots?.length === 4) {
        const s = Math.sin(gait) * 0.48;
        ud.legPivots[0].rotation.x = s;
        ud.legPivots[1].rotation.x = -s;
        ud.legPivots[2].rotation.x = -s;
        ud.legPivots[3].rotation.x = s;
      }
      if (ud?.neckPivot) ud.neckPivot.rotation.x = Math.cos(gait * 2) * 0.14 - 0.08;
      if (ud?.tailPivot) {
        ud.tailPivot.rotation.x = 0.24 + Math.sin(gait * 2) * 0.14;
        ud.tailPivot.rotation.z = Math.cos(gait) * 0.18;
      }
    }
    if (groomWalker) {
      const gAng = t * 0.42;
      groomWalker.group.position.set(35.5 + Math.sin(gAng) * 7.5, 0.14, 36.6);
      groomWalker.group.rotation.y = Math.cos(gAng) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      const gs = Math.sin(t * 3.8) * 0.32;
      groomWalker.leftLeg.rotation.x = gs;
      groomWalker.rightLeg.rotation.x = -gs;
      groomWalker.leftArm.rotation.x = -gs * 0.5;
      groomWalker.rightArm.rotation.x = gs * 0.5;
    }
  }

  return { id, name, cx, cz, halfW, halfL, animatedBanners, update };
}

// ============================================================================
// 5. 极东无边沧海 · 东邪「东海桃花岛」（720m × 540m 浩瀚东海孤悬巨岛：2,800+ 株老·壮·青·幼四态奇门桃海 +
//    因地制宜依山分台干栏吊脚竹院「清音竹莊 · 落英竹樓」+ 九宫八卦太极青玉大坛 + 弹指峰「聽濤竹亭」+ 960 枚三维弧面飘落桃瓣）
// ============================================================================
function buildPeachBlossomIsland({
  staticGroup,
  dynamicGroup,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders,
  walkZones = [],
  wm,
  km,
}) {
  const ix = 10420, iz = 180;
  const wfMats = getWaterfrontPropMaterials(mats);
  const wg = getWonderGeometries();
  const lmMats = getSongCityLandmarkMaterials();
  const islandGrp = new THREE.Group();
  islandGrp.name = 'peach-blossom-island-wonder';
  staticGroup.add(islandGrp);

  // 通用翠竹/金竹圆竿构件生成器（自带凸起竹节环，呈现地道武侠竹楼质感！）
  const upVec = new THREE.Vector3(0, 1, 0);
  const addBambooCulm = (parent, p0, p1, radius = 0.09, culmMat = wm.bambooCulmFresh, nodeSpacing = 0.72) => {
    const v0 = new THREE.Vector3(p0[0], p0[1], p0[2]);
    const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const dir = v1.clone().sub(v0);
    const len = dir.length();
    if (len < 0.05) return;
    const mid = v0.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(upVec, dir.clone().normalize());
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 1.04, len, 7), culmMat);
    stalk.position.copy(mid);
    stalk.quaternion.copy(q);
    stalk.castShadow = true;
    stalk.receiveShadow = true;
    parent.add(stalk);

    const nodes = Math.min(6, Math.max(1, Math.floor(len / nodeSpacing)));
    for (let n = 1; n <= nodes; n++) {
      const f = n / (nodes + 1);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.18, 0.042, 7), wm.bambooNodeRing);
      ring.position.copy(v0).addScaledVector(dir, f);
      ring.quaternion.copy(q);
      parent.add(ring);
    }
  };

  // 1) 西谷九宫八卦奇门桃花阵核心：宏阔太极青玉大阵坛 (10248, 196) + 八门奇门太湖石巨阵（依山势取全坛最高点，绝不半边埋入山坡！）
  const bx0 = 10248, bz0 = 196;
  let minAltarG = Infinity, maxAltarG = -Infinity;
  for (const ox of [-13, -6.5, 0, 6.5, 13]) {
    for (const oz of [-13, -6.5, 0, 6.5, 13]) {
      const g = groundAt(bx0 + ox, bz0 + oz);
      if (g < minAltarG) minAltarG = g;
      if (g > maxAltarG) maxAltarG = g;
    }
  }
  const altarY = Math.max(2.2, maxAltarG + 0.24);
  const altarSkirtH = clamp(altarY - minAltarG + 1.8, 1.6, 9.5);
  groundAt.addPavedZone?.(bx0 - 24, bx0 + 24, bz0 - 24, bz0 + 24);
  walkZones.push({ minX: bx0 - 13.5, maxX: bx0 + 13.5, minZ: bz0 - 13.5, maxZ: bz0 + 13.5, y: altarY + 0.68 });
  colliders?.push({
    type: 'box',
    min: [bx0 - 12.6, minAltarG - 1.0, bz0 - 12.6],
    max: [bx0 + 12.6, altarY + 0.62, bz0 + 12.6],
  });
  const altar = new THREE.Group();
  altar.position.set(bx0, altarY, bz0);
  islandGrp.add(altar);

  const octSkirt = new THREE.Mesh(new THREE.CylinderGeometry(13.1, 14.4, altarSkirtH, 8), wm.mossStone);
  octSkirt.position.y = -altarSkirtH * 0.5 + 0.12;
  octSkirt.rotation.y = Math.PI / 8;
  octSkirt.receiveShadow = true;
  altar.add(octSkirt);

  const octBase = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 13.2, 0.68, 8), wm.baguaJade);
  octBase.position.y = 0.30;
  octBase.rotation.y = Math.PI / 8;
  altar.add(octBase);
  buildSongSteppedApproach(altar, {
    x: 12.6,
    z: 0,
    rotY: Math.PI * 0.5,
    zStart: 0,
    yStart: 0.64,
    zEnd: 5.8,
    yEnd: groundAt(bx0 + 18.4, bz0) - altarY + 0.08,
    width: 3.6,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: wm.baguaJade,
  });
  const innerTaiji = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.4, 0.16, 28), wm.yangLightStone);
  innerTaiji.position.y = 0.66;
  altar.add(innerTaiji);
  const yinHalf = new THREE.Mesh(new THREE.CylinderGeometry(7.16, 7.16, 0.18, 18, 1, false, 0, Math.PI), wm.yinDarkStone);
  yinHalf.position.y = 0.67;
  altar.add(yinHalf);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    for (let bar = 0; bar < 3; bar++) {
      const broken = ((k + bar) % 2 === 1);
      const rBar = 8.6 + bar * 0.68;
      if (broken) {
        for (const side of [-0.68, 0.68]) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.09, 0.34), wm.yinDarkStone);
          seg.position.set(Math.sin(a) * rBar + Math.cos(a) * side, 0.66, Math.cos(a) * rBar - Math.sin(a) * side);
          seg.rotation.y = a;
          altar.add(seg);
        }
      } else {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.09, 0.34), wm.yinDarkStone);
        seg.position.set(Math.sin(a) * rBar, 0.66, Math.cos(a) * rBar);
        seg.rotation.y = a;
        altar.add(seg);
      }
    }
    const monoX = bx0 + Math.sin(a) * 32.0;
    const monoZ = bz0 + Math.cos(a) * 29.0;
    const mg = Math.max(1.4, groundAt(monoX, monoZ));
    addCraggyCliffBoulders(islandGrp, monoX, mg + 1.05, monoZ, {
      count: 5, spreadX: 2.2, spreadZ: 2.0, scale: 2.45, seed: 10248 + k * 17,
    });
  }

  // 2) 岛心腹地坐北朝南【因地制宜 · 依山随坡干栏吊脚竹院】：「清音竹莊 · 落英竹樓」(10420, 146)
  //    彻底废除一刀切大平板压山！每座竹楼、门屋、锦鲤池、月洞门与湘妃竹篱皆随真实山坡等高线自适应架空吊脚入地（0% 掩埋、0% 悬空）！
  const vx = 10420, vz = 146;
  groundAt.addPavedZone?.(vx - 30, vx + 30, vz - 32, vz + 35);
  const villa = new THREE.Group();
  villa.name = 'peach-island-bamboo-villa';
  villa.position.set(vx, 0, vz); // 局部 y 即世界真实海拔高度！
  villa.rotation.y = 0; // 严格坐北朝南！
  islandGrp.add(villa);

  const vBox = (sz, pos, mat, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rx || ry) m.rotation.set(rx, ry, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    villa.add(m);
    return m;
  };
  const vG = (lx, lz) => groundAt(vx + lx, vz + lz);
  const samplePatchG = (cxL, czL, hw, hd) => {
    let minG = Infinity, maxG = -Infinity;
    for (const dx of [-hw, 0, hw]) {
      for (const dz of [-hd, 0, hd]) {
        const g = vG(cxL + dx, czL + dz);
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
      }
    }
    return { minG, maxG };
  };

  // 四周随坡起伏「湘妃金竹篾篱 + 翠竹立柱压顶」竹篱围院（每 3.2m 采样真实山坡高程，竹篱随地形自然跌落起伏，绝不埋入山坡或底部悬空！）
  const buildBambooFenceSpan = (pA, pB, fenceH = 2.35) => {
    const totalLen = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
    const yawF = Math.atan2(pB[0] - pA[0], pB[1] - pA[1]);
    const segCount = Math.max(2, Math.round(totalLen / 3.2));
    const segLen = totalLen / segCount;
    for (let k = 0; k <= segCount; k++) {
      const u = k / segCount;
      const px = THREE.MathUtils.lerp(pA[0], pB[0], u);
      const pz = THREE.MathUtils.lerp(pA[1], pB[1], u);
      const gy = vG(px, pz);
      addBambooCulm(villa, [px, gy - 0.35, pz], [px, gy + fenceH + 0.24, pz], 0.092, k % 2 === 0 ? wm.bambooCulmFresh : wm.bambooCulmSeasoned, 0.65);
      if (k < segCount) {
        const uNext = (k + 1) / segCount;
        const nx = THREE.MathUtils.lerp(pA[0], pB[0], uNext);
        const nz = THREE.MathUtils.lerp(pA[1], pB[1], uNext);
        const gyNext = vG(nx, nz);
        const mxF = (px + nx) * 0.5, mzF = (pz + nz) * 0.5;
        const myF = (gy + gyNext) * 0.5;
        const minSegG = Math.min(gy, gyNext), maxSegG = Math.max(gy, gyNext);
        const curbTop = maxSegG + 0.34;
        const curbH = (curbTop - minSegG) + 0.55;
        // 随坡跌落青苔条石基座（深扎坡地零悬空）
        vBox([0.36, curbH, segLen + 0.12], [mxF, curbTop - curbH * 0.5, mzF], wm.mossStone, yawF);
        // 随坡倾斜人字纹竹篾编壁与上下穿竹横档
        const slopePitch = -Math.atan2(gyNext - gy, segLen);
        const panelH = fenceH - 0.42;
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, panelH, segLen - 0.08), wm.bambooWovenWall);
        panel.position.set(mxF, myF + 0.38 + panelH * 0.5, mzF);
        panel.rotation.order = 'YXZ';
        panel.rotation.set(slopePitch, yawF, 0);
        panel.castShadow = true;
        panel.receiveShadow = true;
        villa.add(panel);
        addBambooCulm(villa, [px, gy + fenceH + 0.06, pz], [nx, gyNext + fenceH + 0.06, nz], 0.075, wm.bambooCulmFresh, 0.85);
        addBambooCulm(villa, [px, gy + 1.22, pz], [nx, gyNext + 1.22, nz], 0.052, wm.bambooCulmSeasoned, 0.85);
        // 3D 防穿模竹篱碰撞体
        const c = Math.abs(Math.cos(yawF)), s = Math.abs(Math.sin(yawF));
        const hwC = (0.45 * c + segLen * s) * 0.5 + 0.15;
        const hdC = (0.45 * s + segLen * c) * 0.5 + 0.15;
        colliders?.push({
          type: 'box',
          min: [vx + mxF - hwC, minSegG - 0.5, vz + mzF - hdC],
          max: [vx + mxF + hwC, maxSegG + fenceH + 0.35, vz + mzF + hdC],
        });
      }
    }
  };
  buildBambooFenceSpan([-26.0, -28.8], [-26.0, 28.8]);
  buildBambooFenceSpan([26.0, -28.8], [26.0, 28.8]);
  buildBambooFenceSpan([-26.0, -28.8], [26.0, -28.8]);
  buildBambooFenceSpan([-26.0, 28.8], [-5.2, 28.8]);
  buildBambooFenceSpan([5.2, 28.8], [26.0, 28.8]);

  // 南向正中因地制宜「清音竹莊」双层竹牌楼歇山门屋（z = +28.8，按门屋局部地形建青石台基与前后踏道，中留 3.8m 敞开门洞！）
  const gatePatch = samplePatchG(0, 28.8, 5.2, 2.0);
  const gateY = gatePatch.maxG + 0.24;
  const gateSkirtH = (gateY - gatePatch.minG) + 0.85;
  vBox([10.8, gateSkirtH, 4.2], [0, gateY - gateSkirtH * 0.5, 28.8], wm.mossStone);
  vBox([10.4, 0.18, 3.8], [0, gateY - 0.05, 28.8], km.bluestone);
  walkZones.push({ minX: vx - 5.4, maxX: vx + 5.4, minZ: vz + 26.5, maxZ: vz + 31.2, y: gateY + 0.04 });
  for (const gx of [-4.6, -2.2, 2.2, 4.6]) {
    for (const gz of [27.3, 30.3]) {
      const colBaseG = Math.min(gateY - 0.2, vG(gx, gz) - 0.35);
      addBambooCulm(villa, [gx, colBaseG, gz], [gx, gateY + 4.15, gz], Math.abs(gx) < 3 ? 0.135 : 0.115, wm.bambooCulmFresh, 0.68);
    }
    addBambooCulm(villa, [gx, gateY + 3.85, 27.1], [gx, gateY + 3.85, 30.5], 0.08, wm.bambooCulmSeasoned, 0.8);
  }
  for (const sx of [-3.4, 3.4]) {
    vBox([2.1, 2.55, 0.14], [sx, gateY + 1.32, 28.8], wm.bambooWovenWall);
    // 敞开的双扇竹编院门（向内旋转 70° 迎客）
    vBox([0.98, 2.35, 0.08], [Math.sign(sx) * 1.95, gateY + 1.22, 28.0], wm.bambooWovenWall, Math.sign(sx) * 1.15);
    // 门屋左右竹墙墩碰撞体（留出中央 [-1.9, 1.9] 门洞可自由穿行！）
    colliders?.push({
      type: 'box',
      min: [vx + sx - 1.35, gatePatch.minG - 0.5, vz + 27.1],
      max: [vx + sx + 1.35, gateY + 4.2, vz + 30.5],
    });
  }
  // 门屋上层飞檐碰撞体（防御剑穿屋顶，门洞下方高 3.4m 畅通）
  colliders?.push({
    type: 'box',
    min: [vx - 5.6, gateY + 3.45, vz + 26.2],
    max: [vx + 5.6, gateY + 6.0, vz + 31.4],
  });
  addBambooCulm(villa, [-4.8, gateY + 3.92, 28.8], [4.8, gateY + 3.92, 28.8], 0.11, wm.bambooCulmSeasoned, 0.85);
  vBox([3.15, 0.68, 0.14], [0, gateY + 3.56, 30.45], wm.plaqueTaohuaZhuang);
  const bGateRoof = getCurvedXieshanRoofGeometries(11.6, 5.8, 1.72);
  const bgrm = new THREE.Mesh(bGateRoof.tileGeom, wm.bambooRoofShingle);
  bgrm.position.set(0, gateY + 4.18, 28.8);
  bgrm.castShadow = true;
  villa.add(bgrm);
  const bgrtr = new THREE.Mesh(bGateRoof.trimGeom, wm.bambooCulmSeasoned);
  bgrtr.position.set(0, gateY + 4.18, 28.8);
  villa.add(bgrtr);
  // 门屋内外双向随坡青石踏步
  buildSongSteppedApproach(villa, {
    x: 0,
    zStart: 30.7,
    yStart: gateY,
    zEnd: 35.2,
    yEnd: vG(0, 35.2) + 0.08,
    width: 4.4,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: wm.bambooCulmSeasoned,
  });
  buildSongSteppedApproach(villa, {
    x: 0,
    zStart: 26.9,
    yStart: gateY,
    zEnd: 23.2,
    yEnd: vG(0, 23.2) + 0.08,
    width: 4.0,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: wm.bambooCulmSeasoned,
  });

  // 辅助：建造【因地制宜 · 依山吊脚干栏式】「武侠竹舍 / 竹楼」
  // 每栋竹楼独立采样自身基底最高点定台面标高（0% 掩埋），每根翠竹吊脚立柱独立延伸至正下方真实山坡并砌青苔石础（0% 悬空），前设接地踏步与防穿模碰撞盒！
  const buildBambooCottage = (cxB, czB, rotY, wB, dB, minStiltH = 0.78, stories = 1, plaqueMat = null) => {
    const verW = wB + 2.4, verD = dB + 2.4;
    const cCos = Math.cos(rotY), cSin = Math.sin(rotY);
    const toLocalWorld = (lx, lz) => [cxB + lx * cCos + lz * cSin, czB - lx * cSin + lz * cCos];

    let minFootG = Infinity, maxFootG = -Infinity;
    for (const lx of [-verW * 0.5, 0, verW * 0.5]) {
      for (const lz of [-verD * 0.5, 0, verD * 0.5]) {
        const [wxL, wzL] = toLocalWorld(lx, lz);
        const g = vG(wxL, wzL);
        if (g < minFootG) minFootG = g;
        if (g > maxFootG) maxFootG = g;
      }
    }
    const deckWorldY = maxFootG + minStiltH + 0.22;

    const cg = new THREE.Group();
    cg.position.set(cxB, deckWorldY, czB);
    cg.rotation.y = rotY;
    villa.add(cg);

    const addCB = (sz, pos, mat, rx = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (rx || ry) m.rotation.set(rx, ry, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      cg.add(m);
      return m;
    };

    // 逐柱采样真实地面高程，每根毛竹吊脚柱直抵山坡青苔石礅，下坡高差处自动加设穿插竹横撑！
    const nxP = Math.max(3, Math.round(verW / 3.2));
    const nzP = Math.max(2, Math.round(verD / 3.2));
    for (let ixP = 0; ixP <= nxP; ixP++) {
      const px = -verW * 0.5 + (ixP / nxP) * verW;
      let maxDropOnRow = 0.8;
      for (let izP = 0; izP <= nzP; izP++) {
        const pz = -verD * 0.5 + (izP / nzP) * verD;
        const [colWx, colWz] = toLocalWorld(px, pz);
        const colG = vG(colWx, colWz);
        const drop = Math.max(0.55, deckWorldY - colG);
        if (drop > maxDropOnRow) maxDropOnRow = drop;
        // 柱脚青苔山石礅座（深埋山坡 0.45m）
        addCB([0.48, 0.58, 0.48], [px, -drop - 0.12, pz], wm.mossStone);
        addBambooCulm(cg, [px, -drop - 0.15, pz], [px, 0.04, pz], 0.12, wm.bambooCulmSeasoned, 0.52);
      }
      addBambooCulm(cg, [px, -0.08, -verD * 0.5], [px, -0.08, verD * 0.5], 0.085, wm.bambooCulmFresh, 0.8);
      if (maxDropOnRow > 1.55) {
        addBambooCulm(cg, [px, -1.15, -verD * 0.5], [px, -1.15, verD * 0.5], 0.075, wm.bambooCulmSeasoned, 0.8);
      }
      if (maxDropOnRow > 2.85) {
        addBambooCulm(cg, [px, -2.35, -verD * 0.5], [px, -2.35, verD * 0.5], 0.075, wm.bambooCulmSeasoned, 0.8);
      }
    }
    for (let izP = 0; izP <= nzP; izP++) {
      const pz = -verD * 0.5 + (izP / nzP) * verD;
      addBambooCulm(cg, [-verW * 0.5, -0.14, pz], [verW * 0.5, -0.14, pz], 0.082, wm.bambooCulmSeasoned, 0.85);
    }

    // 竹排走廊台面与随坡接地前向青石竹梯
    addCB([verW, 0.18, verD], [0, 0.09, 0], wm.bambooCulmSeasoned);
    const [stairFootWx, stairFootWz] = toLocalWorld(0, verD * 0.5 + 2.8);
    const stairDrop = Math.max(0.45, deckWorldY - vG(stairFootWx, stairFootWz));
    const stairRun = clamp(stairDrop * 1.45, 1.8, 4.4);
    const [stairEndWx, stairEndWz] = toLocalWorld(0, verD * 0.5 + stairRun);
    const stairEndDrop = Math.max(0.35, deckWorldY - vG(stairEndWx, stairEndWz));
    const stepCount = Math.max(4, Math.ceil(stairEndDrop / 0.22));
    for (let st = 0; st < stepCount; st++) {
      const u = (st + 1) / stepCount;
      const sy = -u * stairEndDrop + 0.06;
      const sz = verD * 0.5 + u * stairRun;
      addCB([2.45, 0.18, stairRun / stepCount + 0.12], [0, sy - 0.06, sz], wm.mossStone);
      addBambooCulm(cg, [-1.25, sy + 0.04, sz], [1.25, sy + 0.04, sz], 0.075, wm.bambooCulmFresh, 0.7);
    }
    for (const sxR of [-1.28, 1.28]) {
      addBambooCulm(cg, [sxR, 0.88, verD * 0.5], [sxR, -stairEndDrop + 0.78, verD * 0.5 + stairRun], 0.065, wm.bambooCulmSeasoned, 0.65);
      addBambooCulm(cg, [sxR, -stairEndDrop - 0.25, verD * 0.5 + stairRun], [sxR, -stairEndDrop + 0.82, verD * 0.5 + stairRun], 0.075, wm.bambooCulmFresh, 0.5);
    }

    // 四面环廊青竹护栏（正面留 2.6m 登阶敞口）
    const railY = 0.92;
    addBambooCulm(cg, [-verW * 0.5, railY, -verD * 0.5], [verW * 0.5, railY, -verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [-verW * 0.5, railY, -verD * 0.5], [-verW * 0.5, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [verW * 0.5, railY, -verD * 0.5], [verW * 0.5, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [-verW * 0.5, railY, verD * 0.5], [-1.35, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [1.35, railY, verD * 0.5], [verW * 0.5, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);

    const h1 = 3.25;
    const y1 = 0.18;
    // 首层人字竹篾编织墙体 + 四隅与开间青翠毛竹承重明柱
    addCB([wB, h1, dB], [0, y1 + h1 * 0.5, 0], wm.bambooWovenWall);
    for (let ixC = 0; ixC <= nxP; ixC++) {
      const px = -verW * 0.48 + (ixC / nxP) * verW * 0.96;
      for (const pz of [-verD * 0.48, verD * 0.48]) {
        if (Math.abs(px) < 1.2 && pz > 0) continue;
        addBambooCulm(cg, [px, y1, pz], [px, y1 + h1 + 0.12, pz], 0.105, wm.bambooCulmFresh, 0.68);
      }
    }
    // 正中洞开竹格双门 + 两侧斜撑开启的宋式「支摘竹窗」+ 暖光窗心
    addCB([2.15, 2.38, 0.12], [0, y1 + 1.20, dB * 0.5 + 0.04], wm.bambooNodeRing);
    for (const sideS of [-1, 1]) {
      addCB([0.95, 2.28, 0.06], [sideS * 1.18, y1 + 1.20, dB * 0.5 + 0.35], wm.bambooCulmSeasoned, 0, sideS * 0.95);
    }
    for (const wxOff of [-wB * 0.31, wB * 0.31]) {
      addCB([1.58, 1.22, 0.07], [wxOff, y1 + 1.65, dB * 0.5 + 0.04], mats.window ?? wm.yangLightStone);
      // 上支斜撑竹编遮阳窗扇
      addCB([1.68, 0.92, 0.06], [wxOff, y1 + 2.08, dB * 0.5 + 0.42], wm.bambooWovenWall, -0.78, 0);
      addBambooCulm(cg, [wxOff, y1 + 1.15, dB * 0.5 + 0.06], [wxOff, y1 + 1.92, dB * 0.5 + 0.72], 0.028, wm.bambooCulmSeasoned, 0.6);
    }

    const waistRoof = getCurvedXieshanRoofGeometries(verW + 2.2, verD + 2.0, stories > 1 ? 1.38 : 1.78);
    const wrm = new THREE.Mesh(waistRoof.tileGeom, wm.bambooRoofShingle);
    wrm.position.y = y1 + h1 + 0.08;
    wrm.castShadow = true;
    cg.add(wrm);
    const wrtr = new THREE.Mesh(waistRoof.trimGeom, wm.bambooCulmSeasoned);
    wrtr.position.y = y1 + h1 + 0.08;
    cg.add(wrtr);

    if (plaqueMat && stories === 1) {
      addCB([2.35, 0.58, 0.12], [0, y1 + h1 - 0.18, verD * 0.5 + 0.12], plaqueMat);
    }

    let totalTopH = y1 + h1 + 1.95;
    if (stories >= 2) {
      const y2 = y1 + h1 + 0.88;
      const h2 = 2.85;
      const w2 = wB * 0.84, d2 = dB * 0.82;
      addCB([w2 + 2.0, 0.18, d2 + 2.0], [0, y2, 0], wm.bambooCulmSeasoned);
      addCB([w2, h2, d2], [0, y2 + h2 * 0.5, 0], wm.bambooWovenWall);
      // 二楼凭海观花挑廊竹栏杆与立柱
      for (const px of [-w2 * 0.5 - 0.85, -w2 * 0.22, w2 * 0.22, w2 * 0.5 + 0.85]) {
        for (const pz of [-d2 * 0.5 - 0.85, d2 * 0.5 + 0.85]) {
          addBambooCulm(cg, [px, y2, pz], [px, y2 + h2 + 0.10, pz], 0.092, wm.bambooCulmFresh, 0.65);
        }
      }
      addBambooCulm(cg, [-w2 * 0.5 - 0.85, y2 + 0.82, d2 * 0.5 + 0.85], [w2 * 0.5 + 0.85, y2 + 0.82, d2 * 0.5 + 0.85], 0.05, wm.bambooCulmFresh, 0.8);
      addBambooCulm(cg, [-w2 * 0.5 - 0.85, y2 + 0.82, -d2 * 0.5 - 0.85], [w2 * 0.5 + 0.85, y2 + 0.82, -d2 * 0.5 - 0.85], 0.05, wm.bambooCulmFresh, 0.8);
      for (const wx2 of [-w2 * 0.28, 0, w2 * 0.28]) {
        addCB([1.45, 1.35, 0.07], [wx2, y2 + 1.48, d2 * 0.5 + 0.04], mats.window ?? wm.yangLightStone);
      }
      if (plaqueMat) {
        addCB([2.65, 0.64, 0.12], [0, y2 + h2 - 0.18, d2 * 0.5 + 0.92], plaqueMat);
      }
      const topRoof = getCurvedXieshanRoofGeometries(w2 + 4.2, d2 + 3.8, 2.18);
      const trm = new THREE.Mesh(topRoof.tileGeom, wm.bambooRoofShingle);
      trm.position.y = y2 + h2 + 0.10;
      trm.castShadow = true;
      cg.add(trm);
      const trtr = new THREE.Mesh(topRoof.trimGeom, wm.bambooCulmSeasoned);
      trtr.position.y = y2 + h2 + 0.10;
      cg.add(trtr);
      totalTopH = y2 + h2 + 2.35;
    }

    // 注册外廊行走台面与室体 3D 防穿模碰撞体
    const ac = Math.abs(cCos), as = Math.abs(cSin);
    const hwVer = (verW * ac + verD * as) * 0.5;
    const hdVer = (verW * as + verD * ac) * 0.5;
    walkZones.push({
      minX: vx + cxB - hwVer - 0.4,
      maxX: vx + cxB + hwVer + 0.4,
      minZ: vz + czB - hdVer - 0.4,
      maxZ: vz + czB + hdVer + 0.4,
      y: deckWorldY + 0.18,
    });
    const hwWall = (wB * ac + dB * as) * 0.5 + 0.25;
    const hdWall = (wB * as + dB * ac) * 0.5 + 0.25;
    colliders?.push({
      type: 'box',
      min: [vx + cxB - hwWall, minFootG - 0.5, vz + czB - hdWall],
      max: [vx + cxB + hwWall, deckWorldY + totalTopH, vz + czB + hdWall],
    });
  };

  // 前院：依山叠石清泉锦鲤池 + 虹拱翠竹小桥 + 东西对称随坡吊脚竹斋（奇门竹斋 & 九花玉露丹房）
  const koiWaterMat = lmMats.pondWater ?? wm.baguaJade;
  const pondPatch = samplePatchG(0, 15.8, 7.8, 3.1);
  const pondTopY = pondPatch.maxG + 0.28;
  const pondSkirtH = (pondTopY - pondPatch.minG) + 0.95;
  vBox([15.6, pondSkirtH, 6.2], [0, pondTopY - pondSkirtH * 0.5, 15.8], wm.mossStone);
  vBox([14.4, 0.14, 5.2], [0, pondTopY + 0.05, 15.8], koiWaterMat);
  // 跨池弧形翠竹小拱桥（两端自然衔接真实山坡地面）
  const brSouthG = vG(0, 19.2) + 0.14;
  const brNorthG = vG(0, 12.4) + 0.14;
  const brPeakY = Math.max(pondTopY + 0.85, Math.max(brSouthG, brNorthG) + 0.65);
  for (let s = 0; s < 8; s++) {
    const u0 = s / 8, u1 = (s + 1) / 8;
    const zA = THREE.MathUtils.lerp(12.4, 19.2, u0), zB = THREE.MathUtils.lerp(12.4, 19.2, u1);
    const baseA = THREE.MathUtils.lerp(brNorthG, brSouthG, u0);
    const baseB = THREE.MathUtils.lerp(brNorthG, brSouthG, u1);
    const yA = baseA + Math.sin(u0 * Math.PI) * (brPeakY - (brNorthG + brSouthG) * 0.5);
    const yB = baseB + Math.sin(u1 * Math.PI) * (brPeakY - (brNorthG + brSouthG) * 0.5);
    for (const bxR of [-1.05, 1.05]) {
      addBambooCulm(villa, [bxR, yA, zA], [bxR, yB, zB], 0.075, wm.bambooCulmFresh, 0.6);
      addBambooCulm(villa, [bxR, yA + 0.68, zA], [bxR, yB + 0.68, zB], 0.048, wm.bambooCulmSeasoned, 0.6);
    }
    vBox([2.15, 0.10, 0.92], [0, (yA + yB) * 0.5 + 0.04, (zA + zB) * 0.5], wm.bambooCulmSeasoned);
    walkZones.push({
      minX: vx - 1.3, maxX: vx + 1.3,
      minZ: vz + Math.min(zA, zB) - 0.2, maxZ: vz + Math.max(zA, zB) + 0.2,
      y: (yA + yB) * 0.5 + 0.10,
    });
  }
  addCraggyCliffBoulders(villa, -7.8, vG(-7.8, 15.2) + 0.35, 15.2, { count: 4, spreadX: 1.3, spreadZ: 1.1, scale: 1.05, seed: 10401 });
  addCraggyCliffBoulders(villa, 7.8, vG(7.8, 16.4) + 0.35, 16.4, { count: 3, spreadX: 1.2, spreadZ: 1.0, scale: 0.96, seed: 10407 });

  buildBambooCottage(-16.8, 14.5, Math.PI * 0.5, 9.6, 5.8, 0.68, 1, null);
  buildBambooCottage(16.8, 14.5, -Math.PI * 0.5, 9.6, 5.8, 0.68, 1, null);

  // 二进随坡圆竹月洞门隔院竹屏（z = +3.6）+ 「桃花島」右起金匾
  buildBambooFenceSpan([-25.6, 3.6], [-2.2, 3.6], 2.55);
  buildBambooFenceSpan([2.2, 3.6], [25.6, 3.6], 2.55);
  const moonG = Math.max(vG(-1.8, 3.6), vG(0, 3.6), vG(1.8, 3.6)) + 0.12;
  vBox([4.6, 0.65, 0.95], [0, moonG - 0.24, 3.6], wm.mossStone);
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * TAU, a1 = ((i + 1) / 14) * TAU;
    const rM = 1.68;
    const y0 = 1.62 + Math.sin(a0) * rM, y1 = 1.62 + Math.sin(a1) * rM;
    if (y0 < 0.22 && y1 < 0.22) continue;
    addBambooCulm(
      villa,
      [Math.cos(a0) * rM, moonG + Math.max(0.12, y0), 3.6],
      [Math.cos(a1) * rM, moonG + Math.max(0.12, y1), 3.6],
      0.085,
      wm.bambooCulmFresh,
      0.5,
    );
  }
  vBox([2.25, 0.58, 0.12], [0, moonG + 3.42, 3.74], wm.plaqueTaohua);

  // 正北坐北朝南重檐干栏式双层大竹楼：「落英竹樓」（20.5m × 9.6m，高脚竹廊 + 双层竹栏挑台 + 繁体右起「落英竹樓」金匾！）
  buildBambooCottage(0, -14.2, 0, 18.6, 8.4, 0.95, 2, wm.plaqueLuoying);
  // 后院东西湘妃竹琴轩与书阁
  buildBambooCottage(-16.8, -9.8, Math.PI * 0.5, 8.8, 5.4, 0.68, 1, null);
  buildBambooCottage(16.8, -9.8, -Math.PI * 0.5, 8.8, 5.4, 0.68, 1, null);

  // 庭中随坡青石琴台与青玉琴案焦尾古琴 + 院内串联各竹楼的随坡鹅卵石汀步花径
  const qinG = Math.max(vG(-4.5, -2.6), vG(-3.5, -2.6), vG(-5.5, -2.6)) + 0.14;
  vBox([2.6, 0.65, 1.6], [-4.5, qinG - 0.25, -2.6], wm.mossStone);
  vBox([1.85, 0.62, 0.88], [-4.5, qinG + 0.36, -2.6], wm.baguaJade);
  vBox([1.28, 0.06, 0.32], [-4.5, qinG + 0.70, -2.6], km.cypressDark);
  if (builders?.ribbon) {
    const addCourtyardRibbon = (pts, w = 2.0) => {
      const samples = pts.map(([lx, lz]) => {
        const wx = vx + lx, wz = vz + lz;
        const gMax = Math.max(groundAt(wx, wz), groundAt(wx - w * 0.5, wz), groundAt(wx + w * 0.5, wz), groundAt(wx, wz - w * 0.5), groundAt(wx, wz + w * 0.5));
        return [wx, gMax + 0.12, wz];
      });
      builders.ribbon(islandGrp, samples, w, wm.pebbleGardenPath);
    };
    addCourtyardRibbon([[0, 25.5], [0, 22.0], [0, 19.2]], 2.2);
    addCourtyardRibbon([[0, 12.4], [0, 8.0], [0, 3.6], [0, -2.0], [0, -7.2]], 2.2);
    addCourtyardRibbon([[0, 21.0], [-6.0, 18.0], [-11.5, 14.5]], 1.75);
    addCourtyardRibbon([[0, 21.0], [6.0, 18.0], [11.5, 14.5]], 1.75);
    addCourtyardRibbon([[0, -2.5], [-6.0, -6.2], [-11.5, -9.8]], 1.75);
    addCourtyardRibbon([[0, -2.5], [6.0, -6.2], [11.5, -9.8]], 1.75);
  }
  for (const [bxC, bzC, bsd] of [
    [vx - 21.5, vz + 2.0, 10411], [vx + 21.5, vz + 1.5, 10417],
    [vx - 22.0, vz - 21.5, 10423], [vx + 22.0, vz - 21.5, 10429],
    [vx - 31.5, vz + 12.0, 10433], [vx + 31.5, vz + 10.5, 10439],
    [vx - 30.5, vz - 14.0, 10443], [vx + 30.5, vz - 15.0, 10449],
  ]) {
    addSongBambooClump(staticGroup, bxC, bzC, bsd, mats, groundAt, 1.22);
  }

  // 3) 东海绝壁「弹指峰 · 聽濤八角竹亭」与「剑劈试剑巨石」 (10638, 128，取全亭基底最高点 + 盘石护崖深基座，0% 掩埋！)
  const px0 = 10638, pz0 = 128;
  let minPeakG = Infinity, maxPeakG = -Infinity;
  for (const ox of [-6, 0, 6]) {
    for (const oz of [-6, 0, 6]) {
      const g = groundAt(px0 + ox, pz0 + oz);
      if (g < minPeakG) minPeakG = g;
      if (g > maxPeakG) maxPeakG = g;
    }
  }
  const py0 = Math.max(3.5, maxPeakG + 0.24);
  const peakSkirtH = clamp(py0 - minPeakG + 1.6, 1.4, 7.5);
  groundAt.addPavedZone?.(px0 - 14, px0 + 14, pz0 - 14, pz0 + 14);
  walkZones.push({ minX: px0 - 6.5, maxX: px0 + 6.5, minZ: pz0 - 6.5, maxZ: pz0 + 6.5, y: py0 + 0.72 });
  colliders?.push(
    {
      type: 'box',
      min: [px0 - 5.2, minPeakG - 0.8, pz0 - 5.2],
      max: [px0 + 5.2, py0 + 0.68, pz0 + 5.2],
    },
    {
      type: 'box',
      min: [px0 - 4.8, py0 + 2.8, pz0 - 4.8],
      max: [px0 + 4.8, py0 + 6.6, pz0 + 4.8],
    },
  );
  const peakGrp = new THREE.Group();
  peakGrp.position.set(px0, py0, pz0);
  islandGrp.add(peakGrp);

  addCraggyCliffBoulders(islandGrp, px0 + 7.5, py0 + 0.5, pz0 - 4.8, { count: 7, spreadX: 4.2, spreadZ: 3.4, scale: 2.45, seed: 10601 });
  const octSubPlinth = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, peakSkirtH, 8), wm.mossStone);
  octSubPlinth.position.y = -peakSkirtH * 0.5 + 0.10;
  octSubPlinth.rotation.y = Math.PI / 8;
  peakGrp.add(octSubPlinth);
  const octPlinth = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.5, 0.74, 8), wm.mossStone);
  octPlinth.position.y = 0.32;
  octPlinth.rotation.y = Math.PI / 8;
  peakGrp.add(octPlinth);
  for (let c = 0; c < 8; c++) {
    const ca = (c / 8) * TAU + Math.PI / 8;
    const cxP = Math.cos(ca) * 4.15, czP = Math.sin(ca) * 4.15;
    addBambooCulm(peakGrp, [cxP, 0.68, czP], [cxP, 4.12, czP], 0.125, wm.bambooCulmFresh, 0.65);
    if (c !== 4) {
      const nb = ((c + 1) / 8) * TAU + Math.PI / 8;
      addBambooCulm(peakGrp, [cxP, 1.38, czP], [Math.cos(nb) * 4.15, 1.38, Math.sin(nb) * 4.15], 0.06, wm.bambooCulmSeasoned, 0.7);
    }
  }
  const ttPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.56, 0.11), wm.plaqueTingtao);
  ttPlaque.position.set(-4.08, 3.72, 0);
  ttPlaque.rotation.y = -Math.PI * 0.5;
  peakGrp.add(ttPlaque);
  const octRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.22, outerR: 6.45, rise: 2.48, cornerLift: 0.42, radialSegs: 6 });
  const orm = new THREE.Mesh(octRoof, wm.bambooRoofShingle);
  orm.position.y = 4.14;
  peakGrp.add(orm);

  for (const side of [-1, 1]) {
    const halfRock = new THREE.Mesh(new THREE.IcosahedronGeometry(2.05, 1), wm.mossStone);
    halfRock.position.set(side * 1.48, 1.35, 8.2);
    halfRock.scale.set(0.78, 1.55, 1.15);
    halfRock.rotation.z = side * -0.24;
    peakGrp.add(halfRock);
  }
  const fluteMaster = buildSongFigure({ role: 'scholar', scale: 1.08, seed: 10699 });
  fluteMaster.position.set(px0 + 1.5, py0 + 0.72, pz0 + 1.6);
  fluteMaster.rotation.y = Math.PI * 0.48; // 面向浩瀚无边东海吹箫！
  const jadeFlute = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), wm.baguaJade);
  jadeFlute.rotation.z = Math.PI * 0.42;
  jadeFlute.position.set(0.18, 1.40, 0.24);
  fluteMaster.add(jadeFlute);
  dynamicGroup.add(fluteMaster);

  // 九宫八卦青玉大坛与清音竹莊内落英神剑演武弟子（动态旋身舞剑！）
  const swordDisciples = [];
  for (const [dx, dy, dz, r, spd, sd] of [
    [bx0, altarY + 0.68, bz0, 3.6, 1.15, 10681],
    [vx + 2.2, vG(2.2, 7.5) + 0.14, vz + 7.5, 2.2, 1.35, 10682],
  ]) {
    const disc = buildSongFigure({ role: 'scholar', scale: 1.01, seed: sd });
    disc.position.set(dx, dy, dz);
    const swordGrp = new THREE.Group();
    swordGrp.position.set(0.26, 1.12, 0.34);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.96), wm.steelBlade);
    blade.position.z = 0.38;
    swordGrp.add(blade);
    disc.add(swordGrp);
    dynamicGroup.add(disc);
    swordDisciples.push({ fig: disc, swordGrp, cx: dx, cy: dy, cz: dz, r, spd, phase: sd * 0.1 });
  }

  // 南澳「桃花渡」临海竹木长栈埠头 + 六角翠竹接风亭 + 停泊东海画舫与乌篷舟
  const dockX = 10420;
  let dockZ = 426;
  for (let zp = 385; zp <= 465; zp += 3) {
    if (groundAt(dockX, zp) < -0.22) { dockZ = zp; break; }
  }
  for (let pz = dockZ - 18; pz <= dockZ + 12; pz += 3.2) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 3.35), wm.bambooCulmSeasoned);
    deck.position.set(dockX, 1.48, pz);
    islandGrp.add(deck);
    for (const sx of [-1.82, 1.82]) {
      const h = Math.max(1.8, 1.48 - groundAt(dockX + sx, pz) + 1.2);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, h, 7), wfMats.wetMossTimber);
      pile.position.set(dockX + sx, 1.48 - h * 0.5, pz);
      islandGrp.add(pile);
      if (pz < dockZ + 11) {
        addBambooCulm(islandGrp, [dockX + sx, 1.48, pz], [dockX + sx, 2.38, pz], 0.07, wm.bambooCulmFresh, 0.5);
      }
    }
  }
  {
    const pavZ = dockZ - 18.0;
    let maxDockPavG = -Infinity;
    for (const ox of [-3.5, 0, 3.5]) {
      for (const oz of [-3.5, 0, 3.5]) {
        maxDockPavG = Math.max(maxDockPavG, groundAt(dockX + ox, pavZ + oz));
      }
    }
    const pavY = Math.max(1.48, maxDockPavG + 0.22);
    const pav = new THREE.Group();
    pav.position.set(dockX, pavY, pavZ);
    islandGrp.add(pav);
    const hexBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.82, 6), wm.mossStone);
    hexBase.position.y = 0.05;
    pav.add(hexBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      addBambooCulm(pav, [Math.cos(ca) * 2.65, 0.42, Math.sin(ca) * 2.65], [Math.cos(ca) * 2.65, 3.25, Math.sin(ca) * 2.65], 0.105, wm.bambooCulmFresh, 0.6);
    }
    const hexRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.25, rise: 1.75, cornerLift: 0.30, radialSegs: 5 });
    const hrm = new THREE.Mesh(hexRoof, wm.bambooRoofShingle);
    hrm.position.y = 3.28;
    pav.add(hrm);
    colliders?.push({
      type: 'box',
      min: [dockX - 3.2, pavY - 0.5, pavZ - 3.2],
      max: [dockX + 3.2, pavY + 5.0, pavZ + 3.2],
    });
  }
  if (groundAt(dockX + 8, dockZ + 10) < -0.28) {
    const seaBarge = buildJiangnanPleasureBarge({ mats, wfMats, builders, seed: 10488, scale: 0.90 });
    seaBarge.position.set(dockX + 8, 0.05, dockZ + 10);
    seaBarge.rotation.y = -0.35;
    seaBarge.userData.origin = seaBarge.position.clone();
    seaBarge.userData.speed = 0;
    dynamicGroup.add(seaBarge);
    boats?.push(seaBarge);
  }
  if (builders?.createBoat && boatMaterials && groundAt(dockX - 6, dockZ + 8) < -0.22) {
    const skiff = builders.createBoat(boatMaterials, { canopy: true, sail: true, action: 'idle' });
    skiff.position.set(dockX - 6, 0.22, dockZ + 8);
    skiff.rotation.y = 0.42;
    Object.assign(skiff.userData, { origin: skiff.position.clone(), phase: 1.1, speed: 0 });
    dynamicGroup.add(skiff);
    boats?.push(skiff);
  }

  // 贯穿桃花渡、九宫八卦阵、清音竹庄、北岭幽篁坞与弹指峰的蜿蜒鹅卵石花径
  const pathPoints2D = [];
  if (builders?.ribbon) {
    const buildIslandTrail = (pts, w = 2.2) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const steps = Math.max(24, Math.ceil(curve.getLength() / 4.5));
      const samples = [];
      for (let s = 0; s <= steps; s++) {
        const pt = curve.getPointAt(s / steps);
        const gy = groundAt(pt.x, pt.z);
        if (gy < 0.75) continue;
        samples.push([pt.x, gy + 0.08, pt.z]);
        pathPoints2D.push([pt.x, pt.z]);
        groundAt.addPavedZone?.(pt.x - 2.2, pt.x + 2.2, pt.z - 2.2, pt.z + 2.2);
      }
      if (samples.length >= 4) builders.ribbon(islandGrp, samples, w, wm.pebbleGardenPath);
    };
    buildIslandTrail([
      [dockX, dockZ - 17],
      [10412, 345],
      [10396, 268],
      [10420, vz + 35],
    ], 2.5);
    buildIslandTrail([
      [10402, 248],
      [10336, 232],
      [bx0 + 13, bz0 + 6],
    ], 2.2);
    buildIslandTrail([
      [10442, 224],
      [10528, 186],
      [10592, 152],
      [px0 - 6, pz0 + 4],
    ], 2.2);
    buildIslandTrail([
      [bx0, bz0 - 14],
      [10235, 92],
      [10328, 38],
      [10420, 72],
    ], 1.9);
  }

  // 4) 720m × 540m 全岛 2,800+ 株【老·壮·青·幼四代四形态】奇门桃花海！
  //    形态一：千年卧龙盘根老桃 (ancientPeach, scale 1.32..2.18，偏斜扭曲)
  //    形态二：双干分叉连理壮桃 (twinPeach, scale 0.92..1.58，双冠错落)
  //    形态三：单干鹿角青盛绯桃 (peach, scale 0.68..1.35)
  //    形态四：纤秀初绽新栽幼桃 (youngPeach, scale 0.36..0.74，林缘丛生)
  const ancTrunks = [], ancCrimson = [], ancDeep = [], ancSoft = [], ancPale = [];
  const twinTrunks = [], twinCrimson = [], twinDeep = [], twinSoft = [], twinPale = [];
  const primeTrunks = [], primeCrimson = [], primeDeep = [], primeSoft = [], primePale = [];
  const youngTrunks = [], youngDeep = [], youngSoft = [], youngPale = [];
  const driftMatrices = [];

  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
  const tiltEuler = new THREE.Euler();

  // 20 处自然演替「母树花坞」核心锚点（老树领群、双叉伴生、幼苗外拱）
  const groveCenters = [
    [10145, 185], [10190, 95], [10195, 295], [10265, 65], [10285, 325],
    [10345, 20], [10355, 285], [10360, 115], [10425, 25], [10485, 45],
    [10495, 245], [10480, 345], [10555, 85], [10565, 215], [10550, 315],
    [10625, 45], [10635, 235], [10695, 155], [10130, 240], [10665, 285],
  ];

  const onGardenPath = (x, z) => {
    for (let p = 0; p < pathPoints2D.length; p++) {
      const dx = x - pathPoints2D[p][0], dz = z - pathPoints2D[p][1];
      if (dx * dx + dz * dz < 9.5) return true;
    }
    return false;
  };

  const totalCandidates = 3450;
  for (let i = 0; i < totalCandidates; i++) {
    let tx, tz, forcedMorph = -1; // 0=古桃, 1=双叉壮桃, 2=单干青桃, 3=幼桃苗
    if (i < 396) {
      // 九宫八卦奇门十一重迷阵环（36 槽 × 11 环）
      const ring = Math.floor(i / 36);
      const slot = i % 36;
      if (slot % 4 === 0 && (ring + Math.floor(slot / 4)) % 3 === 0) continue;
      const a = (slot / 36) * TAU + ring * 0.17;
      const r = 17.5 + ring * 6.2;
      tx = bx0 + Math.cos(a) * r * 1.12 + (hash2(i, 2) - 0.5) * 1.4;
      tz = bz0 + Math.sin(a) * r * 0.98 + (hash2(i, 4) - 0.5) * 1.4;
      forcedMorph = ring === 0 ? 0 : (slot % 5 === 0 ? 1 : (slot % 7 === 0 ? 3 : 2));
    } else if (i < 1396) {
      // 20 处母树花坞簇团（每坞 50 株：老树居中 -> 双叉大树 -> 青壮树 -> 外缘幼苗）
      const gIdx = (i - 396) % groveCenters.length;
      const localK = Math.floor((i - 396) / groveCenters.length);
      const [gx, gz] = groveCenters[gIdx];
      const a = localK * 2.399963 + gIdx * 0.7;
      const r = localK < 6
        ? (3.2 + localK * 3.4)
        : (10.5 + Math.sqrt((localK - 6) / 44) * 46.0);
      tx = gx + Math.cos(a) * r * 1.15 + (hash2(i, 5) - 0.5) * 3.6;
      tz = gz + Math.sin(a) * r * 0.95 + (hash2(i, 6) - 0.5) * 3.6;
      forcedMorph = localK < 6 ? 0 : (localK < 18 ? 1 : (localK >= 36 ? 3 : 2));
    } else {
      // 720m × 540m 漫山遍野自然散生覆盖
      const k = i - 1396;
      const nRest = totalCandidates - 1396;
      const a = k * 2.399963;
      const rf = Math.pow((k + 0.5) / nRest, 0.54);
      tx = ix + Math.cos(a) * 342 * rf + (hash2(i, 3) - 0.5) * 12.0;
      tz = iz + Math.sin(a) * 252 * rf + (hash2(i, 7) - 0.5) * 10.0;
    }

    if (Math.hypot(tx - bx0, tz - bz0) < 16.0) continue;
    if (Math.abs(tx - vx) < 31.5 && Math.abs(tz - vz) < 34.5) continue;
    if (Math.hypot(tx - px0, tz - pz0) < 12.5) continue;
    if (Math.abs(tx - dockX) < 7.5 && tz > dockZ - 22) continue;
    if (onGardenPath(tx, tz)) continue;

    const gy = groundAt(tx, tz);
    if (gy < 0.92) continue;

    const mRoll = hash2(i, 13);
    const morph = forcedMorph >= 0
      ? forcedMorph
      : (mRoll < 0.16 ? 0 : (mRoll < 0.44 ? 1 : (mRoll < 0.76 ? 2 : 3)));

    let sc, sxSpread, syFactor;
    if (morph === 0) {
      sc = 1.32 + hash2(i, 11) * 0.86;
      sxSpread = 1.05 + hash2(i, 17) * 0.24;
      syFactor = 0.82 + hash2(i, 23) * 0.24;
    } else if (morph === 1) {
      sc = 0.92 + hash2(i, 11) * 0.66;
      sxSpread = 1.02 + hash2(i, 17) * 0.18;
      syFactor = 0.90 + hash2(i, 23) * 0.24;
    } else if (morph === 2) {
      sc = 0.66 + hash2(i, 11) * 0.68;
      sxSpread = 0.92 + hash2(i, 17) * 0.18;
      syFactor = 0.94 + hash2(i, 23) * 0.30;
    } else {
      sc = 0.36 + hash2(i, 11) * 0.38;
      sxSpread = 0.95 + hash2(i, 17) * 0.15;
      syFactor = 0.95 + hash2(i, 23) * 0.28;
    }

    const yaw = hash2(i, 19) * TAU;
    const leanAmp = morph === 0 ? 0.18 : (morph === 1 ? 0.10 : 0.06);
    const leanX = (hash2(i, 29) - 0.5) * leanAmp;
    const leanZ = (hash2(i, 31) - 0.5) * leanAmp;
    tiltEuler.set(leanX, yaw, leanZ, 'YXZ');
    tmpQ.setFromEuler(tiltEuler);
    tmpP.set(tx, gy - 0.06, tz);
    tmpS.set(sc * sxSpread, sc * syFactor, sc * sxSpread);
    tmpM.compose(tmpP, tmpQ, tmpS);
    const matCopy = tmpM.clone();

    const hueRoll = hash2(i, 43);
    if (morph === 0) {
      ancTrunks.push(matCopy);
      if (hueRoll < 0.34) ancCrimson.push(matCopy);
      else if (hueRoll < 0.68) ancDeep.push(matCopy);
      else if (hueRoll < 0.88) ancSoft.push(matCopy);
      else ancPale.push(matCopy);
      if (driftMatrices.length < 380) {
        const dSc = sc * (1.0 + hash2(i, 53) * 0.6);
        tmpP.set(tx + (hash2(i, 59) - 0.5) * 1.1, gy + 0.02, tz + (hash2(i, 61) - 0.5) * 1.1);
        tiltEuler.set(0, yaw * 0.7, 0);
        tmpQ.setFromEuler(tiltEuler);
        tmpS.set(dSc, 1.0, dSc);
        tmpM.compose(tmpP, tmpQ, tmpS);
        driftMatrices.push(tmpM.clone());
      }
    } else if (morph === 1) {
      twinTrunks.push(matCopy);
      if (hueRoll < 0.28) twinCrimson.push(matCopy);
      else if (hueRoll < 0.60) twinDeep.push(matCopy);
      else if (hueRoll < 0.86) twinSoft.push(matCopy);
      else twinPale.push(matCopy);
    } else if (morph === 2) {
      primeTrunks.push(matCopy);
      if (hueRoll < 0.22) primeCrimson.push(matCopy);
      else if (hueRoll < 0.56) primeDeep.push(matCopy);
      else if (hueRoll < 0.84) primeSoft.push(matCopy);
      else primePale.push(matCopy);
    } else {
      youngTrunks.push(matCopy);
      if (hueRoll < 0.35) youngDeep.push(matCopy);
      else if (hueRoll < 0.78) youngSoft.push(matCopy);
      else youngPale.push(matCopy);
    }
  }

  const instMeshes = [];
  const addInst = (geo, mat, list, cast = true, isTrunk = false) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = cast;
    im.receiveShadow = true;
    if (isTrunk) im.userData.isTreeTrunkCollider = true;
    dynamicGroup.add(im);
    instMeshes.push(im);
  };
  addInst(wg.ancientPeachTrunkGeom, wm.peachBarkAncient, ancTrunks, true, true);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomCrimson, ancCrimson);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomDeep, ancDeep);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomSoft, ancSoft);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomPale, ancPale);

  addInst(wg.twinPeachTrunkGeom, wm.peachBark, twinTrunks, true, true);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomCrimson, twinCrimson);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomDeep, twinDeep);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomSoft, twinSoft);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomPale, twinPale);

  addInst(wg.peachTrunkGeom, wm.peachBark, primeTrunks, true, true);
  addInst(wg.peachBlossomGeom, wm.peachBlossomCrimson, primeCrimson);
  addInst(wg.peachBlossomGeom, wm.peachBlossomDeep, primeDeep);
  addInst(wg.peachBlossomGeom, wm.peachBlossomSoft, primeSoft);
  addInst(wg.peachBlossomGeom, wm.peachBlossomPale, primePale);

  addInst(wg.youngPeachTrunkGeom, wm.peachBarkYoung, youngTrunks, true, true);
  addInst(wg.youngPeachBlossomGeom, wm.peachBlossomDeep, youngDeep);
  addInst(wg.youngPeachBlossomGeom, wm.peachBlossomSoft, youngSoft);
  addInst(wg.youngPeachBlossomGeom, wm.peachBlossomPale, youngPale);

  addInst(wg.petalDriftGeom, wm.petalDrift, driftMatrices, false);

  const totalTrees = ancTrunks.length + twinTrunks.length + primeTrunks.length + youngTrunks.length;

  // 5) 漫岛随海风翻飞旋舞的 960 枚真实三维弧面桃瓣薄片（InstancedMesh，100% 根除粉色正方块 THREE.Points！）
  const petalCount = 960;
  const petalState = new Float32Array(petalCount * 5); // x, y, z, phase, scale
  const petalInst = new THREE.InstancedMesh(wg.singlePetalFlakeGeom, wm.petalFlakeMat, petalCount);
  petalInst.name = 'peach-island-3d-fluttering-petals';
  petalInst.frustumCulled = false;
  const pDummy = new THREE.Object3D();
  const pColor = new THREE.Color();
  const petalHexes = [0xffb7ce, 0xf68eae, 0xffdae6, 0xec6d94];
  for (let i = 0; i < petalCount; i++) {
    const a = hash2(i, 31) * TAU;
    const r = Math.sqrt(hash2(i, 37)) * 310;
    const px = ix + Math.cos(a) * r;
    const pz = iz + Math.sin(a) * r * 0.74;
    const py = Math.max(1.5, groundAt(px, pz)) + 0.8 + hash2(i, 41) * 16.5;
    const ph = hash2(i, 47) * TAU;
    const sc = 0.75 + hash2(i, 53) * 0.65;
    petalState[i * 5] = px;
    petalState[i * 5 + 1] = py;
    petalState[i * 5 + 2] = pz;
    petalState[i * 5 + 3] = ph;
    petalState[i * 5 + 4] = sc;
    pDummy.position.set(px, py, pz);
    pDummy.rotation.set(ph, ph * 1.3, ph * 0.7);
    pDummy.scale.setScalar(sc);
    pDummy.updateMatrix();
    petalInst.setMatrixAt(i, pDummy.matrix);
    pColor.setHex(petalHexes[i % petalHexes.length]);
    petalInst.setColorAt(i, pColor);
  }
  petalInst.instanceMatrix.needsUpdate = true;
  if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
  dynamicGroup.add(petalInst);
  instMeshes.push(petalInst);

  return {
    instMeshes,
    totalTrees,
    ageCounts: {
      ancient: ancTrunks.length,
      prime: twinTrunks.length + primeTrunks.length,
      young: youngTrunks.length,
    },
    update(dt, t) {
      fluteMaster.rotation.y = Math.PI * 0.48 + Math.sin(t * 1.1) * 0.16;
      fluteMaster.rotation.z = Math.sin(t * 1.65) * 0.04;
      for (const sd of swordDisciples) {
        const ang = t * sd.spd + sd.phase;
        const px = sd.cx + Math.cos(ang) * sd.r;
        const pz = sd.cz + Math.sin(ang * 2) * sd.r * 0.55;
        const dx = -Math.sin(ang) * sd.r * sd.spd;
        const dz = Math.cos(ang * 2) * 2 * sd.r * 0.55 * sd.spd;
        sd.fig.position.set(px, sd.cy + Math.abs(Math.sin(ang * 3)) * 0.06, pz);
        sd.fig.rotation.y = Math.atan2(dx, dz) + Math.sin(ang * 4) * 0.45;
        sd.swordGrp.rotation.x = Math.sin(ang * 5) * 0.72;
        sd.swordGrp.rotation.z = Math.cos(ang * 4) * 0.58;
      }
      for (let i = 0; i < petalCount; i++) {
        const base = i * 5;
        const ph = petalState[base + 3];
        const sc = petalState[base + 4];
        petalState[base] += Math.sin(t * 0.85 + ph) * dt * 1.35;
        petalState[base + 1] -= (0.68 + 0.24 * Math.cos(ph)) * dt;
        petalState[base + 2] += Math.cos(t * 0.68 + ph) * dt * 0.95;
        const minG = Math.max(0.8, groundAt(petalState[base], petalState[base + 2]) + 0.15);
        if (petalState[base + 1] < minG) {
          const na = (ph * 7.13 + t * 0.11) % TAU;
          const nr = Math.sqrt((i + 0.5) / petalCount) * 295;
          petalState[base] = ix + Math.cos(na) * nr;
          petalState[base + 2] = iz + Math.sin(na) * nr * 0.74;
          petalState[base + 1] = Math.max(2.0, groundAt(petalState[base], petalState[base + 2])) + 14.5 + (ph % 5.5);
        }
        pDummy.position.set(petalState[base], petalState[base + 1], petalState[base + 2]);
        pDummy.rotation.set(t * 1.9 + ph, t * 1.35 + ph * 1.7, Math.sin(t * 2.4 + ph) * 0.85);
        pDummy.scale.setScalar(sc);
        pDummy.updateMatrix();
        petalInst.setMatrixAt(i, pDummy.matrix);
      }
      petalInst.instanceMatrix.needsUpdate = true;
    },
  };
}

// ============================================================================
// 6. 姑苏「燕子坞 · 参合庄」（天龙八部慕容世家水庄：青石叠涩三岛驳岸 + 扩建参合庄与临水船坞水亭 + 带顶九曲烟雨画廊 + 听香水榭 + 三孔白麻石桥与还施水阁 + 东屿松风茶亭 + 700+万顷荷荡 + 24春燕）
// ============================================================================
function buildYanziwuCanheManor({
  staticGroup,
  dynamicGroup,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders,
  walkZones,
  wm,
  km,
}) {
  const wfMats = getWaterfrontPropMaterials(mats);
  const wg = getWonderGeometries();
  const wallKitMats = getSongCityWallMaterials();
  const yzGroup = new THREE.Group();
  yzGroup.name = 'yanziwu-canhe-water-manor';
  staticGroup.add(yzGroup);

  // 辅助：沿岛屿水际砌筑江南青石叠涩护岸与压顶条石（根除荒野烂泥滩感，尽显姑苏水庄精致人工石岸！）
  const addIslandStoneRevetment = (cx0, cz0, rx0, rz0, segs, skipAngles = []) => {
    const rawR = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * TAU;
      let rShore = 0.88;
      for (let rf = 0.66; rf <= 1.14; rf += 0.03) {
        if (groundAt(cx0 + Math.cos(a) * rx0 * rf, cz0 + Math.sin(a) * rz0 * rf) < 0.36) {
          rShore = rf;
          break;
        }
      }
      rawR.push(rShore);
    }
    const smoothR = rawR.map((v, i) => (rawR[(i - 1 + segs) % segs] + v * 2 + rawR[(i + 1) % segs]) * 0.25);
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * TAU;
      const a1 = ((s + 1) / segs) * TAU;
      const am = (a0 + a1) * 0.5;
      if (skipAngles.some(([sa, ea]) => am >= sa && am <= ea)) continue;
      const r0 = smoothR[s];
      const r1 = smoothR[(s + 1) % segs];
      const x0 = cx0 + Math.cos(a0) * rx0 * r0;
      const z0 = cz0 + Math.sin(a0) * rz0 * r0;
      const x1 = cx0 + Math.cos(a1) * rx0 * r1;
      const z1 = cz0 + Math.sin(a1) * rz0 * r1;
      const xm = (x0 + x1) * 0.5;
      const zm = (z0 + z1) * 0.5;
      const segLen = Math.hypot(x1 - x0, z1 - z0) + 0.44;
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const topY = 1.48;
      const wallH = topY + 1.25;
      const bund = new THREE.Mesh(new THREE.BoxGeometry(1.05, wallH, segLen), wallKitMats.northAshlarBrick);
      bund.position.set(xm, topY - wallH * 0.5, zm);
      bund.rotation.y = yaw;
      bund.receiveShadow = true;
      yzGroup.add(bund);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, segLen + 0.10), km.bluestone);
      cap.position.set(xm, topY + 0.06, zm);
      cap.rotation.y = yaw;
      yzGroup.add(cap);
    }
  };

  // 为主岛 (3640, 1076)、西屿还施水阁岛 (3550, 1106) 与东屿松风茶岛 (3694, 1128) 砌筑青石驳岸
  addIslandStoneRevetment(3640, 1076, 41, 32, 32, [[1.35, 1.78]]);
  addIslandStoneRevetment(3550, 1106, 21, 17, 20, []);
  addIslandStoneRevetment(3694, 1128, 14.5, 12.5, 16, []);

  // 1) 主岛「參合莊」正院 (3640, 1076)：扩建至 36m × 32m 五岳马头墙深宅 + 临水带顶船坞水亭
  const mx = 3640, mz = 1076;
  let maxManorG = -Infinity;
  for (const ox of [-18, -9, 0, 9, 18]) {
    for (const oz of [-16, -8, 0, 8, 16]) {
      maxManorG = Math.max(maxManorG, groundAt(mx + ox, mz + oz));
    }
  }
  const my = Math.max(2.25, maxManorG + 0.24);
  groundAt.addPavedZone?.(mx - 32, mx + 32, mz - 26, mz + 30);
  walkZones.push({ minX: mx - 18.2, maxX: mx + 18.2, minZ: mz - 16.2, maxZ: mz + 16.2, y: my + 0.34 });
  // 參合莊院墙与殿堂 3D 防穿模碰撞体（南门中央 3.0m 敞开可入）
  colliders?.push(
    { type: 'box', min: [mx - 18.3, my - 1.5, mz - 16.2], max: [mx - 17.3, my + 4.8, mz + 16.2] },
    { type: 'box', min: [mx + 17.3, my - 1.5, mz - 16.2], max: [mx + 18.3, my + 4.8, mz + 16.2] },
    { type: 'box', min: [mx - 18.2, my - 1.5, mz - 16.3], max: [mx + 18.2, my + 4.5, mz - 15.3] },
    { type: 'box', min: [mx - 18.2, my - 1.5, mz + 15.2], max: [mx - 1.5, my + 4.5, mz + 16.5] },
    { type: 'box', min: [mx + 1.5, my - 1.5, mz + 15.2], max: [mx + 18.2, my + 4.5, mz + 16.5] },
    { type: 'box', min: [mx - 5.4, my + 3.4, mz + 13.0], max: [mx + 5.4, my + 6.0, mz + 18.6] },
    { type: 'box', min: [mx - 8.6, my, mz - 11.4], max: [mx + 8.6, my + 7.8, mz - 3.0] },
    { type: 'box', min: [mx - 16.4, my, mz - 11.8], max: [mx - 10.8, my + 5.2, mz - 1.8] },
    { type: 'box', min: [mx + 10.8, my, mz - 11.8], max: [mx + 16.4, my + 5.2, mz - 1.8] },
  );
  const manor = new THREE.Group();
  manor.position.set(mx, my, mz);
  yzGroup.add(manor);

  const mBox = (sz, pos, mat, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (ry) m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    manor.add(m);
    return m;
  };

  // 青石大院台基（深埋裙座防悬空）+ 南向临水青石码头大踏步
  mBox([36.4, 2.20, 32.4], [0, -0.78, 0], wallKitMats.northAshlarBrick);
  mBox([36.0, 0.36, 32.0], [0, 0.16, 0], wallKitMats.jiangnanBluestonePave);
  // 四周江南粉墙黛瓦五叠「马头墙」高垣（正面 +Z 中央设广亮乌头大门）
  for (const sx of [-17.8, 17.8]) {
    mBox([0.38, 3.65, 31.6], [sx, 1.82, 0], km.whitePlaster);
    for (let step = 0; step < 5; step++) {
      const szStep = -12.8 + step * 6.4;
      const sh = 4.05 + (2 - Math.abs(step - 2)) * 0.50;
      mBox([0.48, sh, 2.4], [sx, sh * 0.5, szStep], km.whitePlaster);
      mBox([0.64, 0.16, 2.65], [sx, sh + 0.08, szStep], km.greyTile);
    }
  }
  mBox([35.8, 3.7, 0.38], [0, 1.85, -15.8], km.whitePlaster);
  mBox([36.2, 0.18, 0.56], [0, 3.76, -15.8], km.greyTile);
  for (const sx of [-1, 1]) {
    mBox([13.6, 3.45, 0.38], [sx * 11.1, 1.72, 15.8], km.whitePlaster);
    mBox([13.8, 0.16, 0.56], [sx * 11.1, 3.52, 15.8], km.greyTile);
  }
  // 广亮大门楼：中辟 3.0m 真实敞开通透门洞 + 八字内启朱漆大门扇 + 「參合莊」右起繁体金匾
  for (const side of [-1, 1]) {
    mBox([2.9, 3.95, 3.6], [side * 2.95, 1.98, 15.8], km.whitePlaster);
    const leaf = mBox([0.14, 2.85, 1.38], [side * 1.35, 1.50, 15.1], km.vermilion);
    leaf.rotation.y = side * 0.25;
  }
  mBox([3.02, 0.78, 3.6], [0, 3.56, 15.8], km.whitePlaster);
  mBox([2.55, 0.70, 0.14], [0, 3.42, 17.64], wm.plaqueCanhe);
  const gateR = getCurvedXieshanRoofGeometries(10.8, 5.8, 1.72);
  const grm = new THREE.Mesh(gateR.tileGeom, km.greyTile);
  grm.position.set(0, 4.02, 15.8);
  manor.add(grm);
  const grtr = new THREE.Mesh(gateR.trimGeom, km.cypressDark);
  grtr.position.set(0, 4.02, 15.8);
  manor.add(grtr);
  for (const lx of [-2.6, 2.6]) {
    mBox([0.74, 0.58, 0.88], [lx, 0.62, 17.7], km.marbleLight);
    const lionBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), km.marbleLight);
    lionBody.scale.set(0.95, 1.15, 1.25);
    lionBody.position.set(lx, 1.08, 17.64);
    manor.add(lionBody);
    const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), km.marbleLight);
    lionHead.position.set(lx, 1.40, 17.76);
    manor.add(lionHead);
  }
  buildSongSteppedApproach(yzGroup, {
    x: mx,
    z: 0,
    zStart: mz + 16.2,
    yStart: my + 0.32,
    zEnd: 1096.6,
    yEnd: 1.95,
    width: 3.8,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: km.marbleLight,
  });

  // 主岛东南水际「江南带顶临水船坞水亭」(3656.5, 1097.0)：六柱歇山黛瓦水坞，内泊慕容家出行乌篷快舟！
  {
    const bhX = 3656.5, bhZ = 1097.0, bhY = 1.82;
    const bhGrp = new THREE.Group();
    bhGrp.position.set(bhX, bhY, bhZ);
    yzGroup.add(bhGrp);
    for (const sx of [-2.65, 2.65]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 8.6), km.cedarWarm);
      walk.position.set(sx, 0, 0);
      bhGrp.add(walk);
      for (const sz of [-3.6, 0, 3.6]) {
        const ph = Math.max(2.6, bhY - groundAt(bhX + sx, bhZ + sz) + 1.2);
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, ph, 8), wfMats.wetMossTimber);
        pile.position.set(sx, -ph * 0.5, sz);
        bhGrp.add(pile);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.85, 8), km.vermilion);
        col.position.set(sx, 1.45, sz);
        bhGrp.add(col);
      }
    }
    const bhBackWalk = new THREE.Mesh(new THREE.BoxGeometry(6.45, 0.22, 1.45), km.cedarWarm);
    bhBackWalk.position.set(0, 0, -3.75);
    bhGrp.add(bhBackWalk);
    const bhRoof = getCurvedXieshanRoofGeometries(7.6, 10.2, 1.75);
    const bhrm = new THREE.Mesh(bhRoof.tileGeom, km.greyTile);
    bhrm.position.y = 2.92;
    bhGrp.add(bhrm);
    const bhrtr = new THREE.Mesh(bhRoof.trimGeom, km.cypressDark);
    bhrtr.position.y = 2.92;
    bhGrp.add(bhrtr);
    if (builders?.createBoat && boatMaterials && groundAt(bhX, bhZ + 1.2) < -0.15) {
      const manorSkiff = builders.createBoat(boatMaterials, { canopy: true, sail: false, action: 'idle' });
      manorSkiff.position.set(bhX, 0.22, bhZ + 1.2);
      manorSkiff.rotation.y = 0.04;
      Object.assign(manorSkiff.userData, { origin: manorSkiff.position.clone(), phase: 0.5, speed: 0 });
      dynamicGroup.add(manorSkiff);
      boats?.push(manorSkiff);
    }
  }

  // 参合庄主岛四周太湖奇石、翠竹与绯红白玉夹叶桃花树点缀
  addCraggyCliffBoulders(yzGroup, mx - 24.5, my - 0.35, mz + 13.5, { count: 6, spreadX: 3.0, spreadZ: 2.6, scale: 1.72, seed: 3601 });
  addCraggyCliffBoulders(yzGroup, mx + 24.5, my - 0.35, mz + 8.5, { count: 5, spreadX: 2.8, spreadZ: 2.4, scale: 1.65, seed: 3609 });
  addSongBambooClump(staticGroup, mx - 21.5, mz - 7.5, 3615, mats, groundAt, 1.08);
  addSongBambooClump(staticGroup, mx + 21.5, mz - 6.5, 3621, mats, groundAt, 1.05);
  addSongBambooClump(staticGroup, mx - 20.5, mz + 14.2, 3627, mats, groundAt, 0.96);

  const yzPeachSpots = [
    [mx - 22.0, mz + 6.5, 1.02, 0.4, wm.peachBlossomDeep],
    [mx - 19.5, mz + 16.2, 0.92, 1.7, wm.peachBlossomSoft],
    [mx + 22.2, mz + 4.8, 1.04, 2.5, wm.peachBlossomSoft],
    [mx + 19.8, mz - 14.5, 0.90, 4.1, wm.peachBlossomPale],
    [mx - 13.5, mz - 18.2, 0.96, 3.2, wm.peachBlossomDeep],
    [mx + 13.5, mz - 18.0, 0.94, 5.0, wm.peachBlossomSoft],
    [3561.5, 1097.5, 0.90, 1.2, wm.peachBlossomSoft],
    [3541.5, 1113.0, 0.88, 3.8, wm.peachBlossomDeep],
    [3688.5, 1122.5, 0.86, 2.1, wm.peachBlossomSoft],
  ];
  for (const [px, pz, psc, pyaw, pMat] of yzPeachSpots) {
    const py = Math.max(1.42, groundAt(px, pz));
    const trk = new THREE.Mesh(wg.peachTrunkGeom, wm.peachBark);
    trk.position.set(px, py, pz);
    trk.rotation.y = pyaw;
    trk.scale.setScalar(psc);
    trk.castShadow = true;
    yzGroup.add(trk);
    const blm = new THREE.Mesh(wg.peachBlossomGeom, pMat);
    blm.position.set(px, py, pz);
    blm.rotation.y = pyaw;
    blm.scale.setScalar(psc);
    yzGroup.add(blm);
  }

  // 参合庄演武前庭：25根高低错落「梅花桩阵」+ 慕容家传十八般兵器架 + 练功木人桩 + 锦衣公子对剑
  for (let px = -2; px <= 2; px++) {
    for (let pz = -2; pz <= 2; pz++) {
      const h = 0.72 + ((Math.abs(px * 3 + pz * 5)) % 4) * 0.22;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h, 8), km.cypressDark);
      post.position.set(-7.8 + px * 1.22, 0.34 + h * 0.5, 7.6 + pz * 1.22);
      post.castShadow = true;
      manor.add(post);
    }
  }
  addWeaponRack(manor, 9.2, 0.34, 6.2, -Math.PI * 0.5, wm, km);
  addWeaponRack(manor, 9.2, 0.34, 10.6, -Math.PI * 0.5, wm, km);
  const dummyTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 1.68, 8), km.cedarWarm);
  dummyTrunk.position.set(6.2, 1.18, 8.4);
  manor.add(dummyTrunk);
  mBox([0.78, 0.07, 0.07], [6.2, 1.50, 8.4], km.cypressDark, 0.35);

  const murong = buildSongFigure({ role: 'scholar', scale: 1.05, seed: 3641 });
  murong.position.set(mx - 1.2, my + 0.34, mz + 7.6);
  murong.rotation.y = 0.65;
  const murongSwordGrp = new THREE.Group();
  murongSwordGrp.position.set(0.28, 1.12, 0.24);
  const sword = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.96), wm.steelBlade);
  sword.position.set(0, 0, 0.36);
  murongSwordGrp.add(sword);
  murong.add(murongSwordGrp);
  dynamicGroup.add(murong);

  const retainer = buildSongFigure({ role: 'soldier', scale: 1.01, seed: 3642 });
  retainer.position.set(mx + 1.2, my + 0.34, mz + 9.2);
  retainer.rotation.y = -2.45;
  const retainerSwordGrp = new THREE.Group();
  retainerSwordGrp.position.set(0.28, 1.12, 0.24);
  const retBlade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.065, 0.94), wm.steelBlade);
  retBlade.position.set(0, 0, 0.36);
  retainerSwordGrp.add(retBlade);
  retainer.add(retainerSwordGrp);
  dynamicGroup.add(retainer);

  // 二进圆券月洞门隔墙 + 主堂「燕子堂」（重檐歇山飞阁，右起繁体匾）+ 东西抄手厢廊
  addOpenMoonGateWall(manor, {
    width: 35.2, wallH: 2.95, z: 1.6, doorRadius: 1.38,
    wallMat: km.whitePlaster, trimMat: km.ashlarDark, tileMat: km.greyTile,
  });
  mBox([18.4, 0.68, 9.2], [0, 0.64, -7.2], km.marbleLight);
  mBox([16.6, 3.85, 7.8], [0, 0.98 + 1.92, -7.2], km.whitePlaster);
  for (const px of [-7.4, -2.6, 2.6, 7.4]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.85, 8), km.vermilion);
    col.position.set(px, 0.98 + 1.92, -3.22);
    manor.add(col);
  }
  addMullionedWindowOrDoor(manor, { width: 3.0, height: 2.72, pos: [0, 2.34, -3.24], isDoor: true, bays: 4 });
  for (const wxOff of [-5.0, 5.0]) {
    addMullionedWindowOrDoor(manor, { width: 2.15, height: 1.62, pos: [wxOff, 2.54, -3.24], isDoor: false, bays: 4 });
  }
  mBox([2.35, 0.64, 0.12], [0, 4.35, -3.12], wm.plaqueYanzi);
  addDougongBracketRow(manor, { x: 0, z: -7.2, width: 16.8, depth: 8.0, y: 4.86, countX: 7, countZ: 5, scale: 0.92 });
  const hallR = getCurvedXieshanRoofGeometries(19.8, 10.8, 2.42);
  const hrm = new THREE.Mesh(hallR.tileGeom, km.greyTile);
  hrm.position.set(0, 5.06, -7.2);
  manor.add(hrm);
  const hrtr = new THREE.Mesh(hallR.trimGeom, km.cypressDark);
  hrtr.position.set(0, 5.06, -7.2);
  manor.add(hrtr);

  for (const sx of [-13.6, 13.6]) {
    mBox([5.2, 3.05, 9.6], [sx, 1.84, -6.8], km.whitePlaster);
    addMullionedWindowOrDoor(manor, {
      width: 1.85, height: 2.15, pos: [sx - Math.sign(sx) * 2.64, 1.42, -6.8],
      rotY: sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, isDoor: true, bays: 3,
    });
    const wr = getCurvedXuanshanRoofGeometries(6.4, 10.8, 1.38);
    const wrm = new THREE.Mesh(wr.tileGeom, km.greyTile);
    wrm.position.set(sx, 3.42, -6.8);
    manor.add(wrm);
  }

  // 2) 南岸步入深水荷荡的「带顶九曲烟雨水上画廊 + 折廊憩亭」+ 湖上阿朱「聽香水榭」 (3640, 1142)
  const pavX = 3640, pavZ = 1142;
  const pavDeckY = 1.95;
  const zigNodes = [
    [3640.0, 1096.6],
    [3634.8, 1106.8],
    [3645.2, 1117.2],
    [3635.2, 1127.6],
    [3640.0, 1137.5],
  ];
  for (let i = 0; i < zigNodes.length; i++) {
    const [nx, nz] = zigNodes[i];
    const pileH = Math.max(2.6, pavDeckY - groundAt(nx, nz) + 1.35);
    for (const ox of [-0.95, 0.95]) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, pileH, 8), wfMats.wetMossTimber);
      pile.position.set(nx + ox, pavDeckY - pileH * 0.5, nz);
      yzGroup.add(pile);
    }
  }
  for (let i = 1; i < zigNodes.length; i++) {
    const [ax, az] = zigNodes[i - 1], [bx, bz] = zigNodes[i];
    const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
    const len = Math.hypot(bx - ax, bz - az) + 0.48;
    const yaw = Math.atan2(bx - ax, bz - az);
    const segGrp = new THREE.Group();
    segGrp.position.set(midX, pavDeckY, midZ);
    segGrp.rotation.y = yaw;
    yzGroup.add(segGrp);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.24, len), km.cedarWarm);
    deck.receiveShadow = true;
    segGrp.add(deck);
    for (const side of [-1.12, 1.12]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, len), km.vermilion);
      rail.position.set(side, 0.38, 0);
      segGrp.add(rail);
      for (const zf of [-0.36, 0, 0.36]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 2.38, 7), km.vermilion);
        col.position.set(side * 0.96, 1.24, zf * len);
        segGrp.add(col);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, len), km.cypressDark);
      beam.position.set(side * 0.96, 2.36, 0);
      segGrp.add(beam);
    }
    const corrRoof = getCurvedXuanshanRoofGeometries(3.25, len + 0.36, 0.88);
    const crm = new THREE.Mesh(corrRoof.tileGeom, km.greyTile);
    crm.position.y = 2.44;
    crm.castShadow = true;
    segGrp.add(crm);
    walkZones.push({ minX: Math.min(ax, bx) - 1.6, maxX: Math.max(ax, bx) + 1.6, minZ: Math.min(az, bz) - 1.6, maxZ: Math.max(az, bz) + 1.6, y: pavDeckY + 0.12 });
  }
  // 九曲画廊中枢四角攒尖「观荷小憩亭」
  {
    const [kx, kz] = zigNodes[2];
    const kPlat = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 4.2), km.cedarWarm);
    kPlat.position.set(kx, pavDeckY + 0.02, kz);
    yzGroup.add(kPlat);
    for (const ox of [-1.72, 1.72]) {
      for (const oz of [-1.72, 1.72]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.75, 8), km.vermilion);
        col.position.set(kx + ox, pavDeckY + 1.40, kz + oz);
        yzGroup.add(col);
      }
    }
    const kRoof = getCurvedXieshanRoofGeometries(5.4, 5.4, 1.52);
    const krt = new THREE.Mesh(kRoof.tileGeom, km.greyTile);
    krt.position.set(kx, pavDeckY + 2.82, kz);
    yzGroup.add(krt);
  }

  // 湖面凌波「聽香水榭」主体（水上青苔木桩承托、北侧宋式直棂花窗、四面美人靠、轻纱罗帷、飞檐九脊顶与「聽香水榭」右起四字金匾）
  walkZones.push({ minX: pavX - 6.8, maxX: pavX + 6.8, minZ: pavZ - 5.8, maxZ: pavZ + 5.8, y: pavDeckY + 0.14 });
  colliders?.push(
    { type: 'box', min: [pavX - 5.8, pavDeckY - 1.5, pavZ - 4.6], max: [pavX + 5.8, pavDeckY + 0.14, pavZ + 4.6] },
    { type: 'box', min: [pavX - 5.8, pavDeckY + 2.8, pavZ - 4.6], max: [pavX + 5.8, pavDeckY + 5.8, pavZ + 4.6] },
  );
  const txPav = new THREE.Group();
  txPav.position.set(pavX, pavDeckY, pavZ);
  yzGroup.add(txPav);

  for (const px of [-4.8, 0, 4.8]) {
    for (const pz of [-3.8, 3.8]) {
      const ph = Math.max(2.8, pavDeckY - groundAt(pavX + px, pavZ + pz) + 1.5);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, ph, 8), wfMats.wetMossTimber);
      pile.position.set(px, -ph * 0.5, pz);
      txPav.add(pile);
    }
  }
  const txDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.28, 9.2), km.cedarWarm);
  txPav.add(txDeck);
  for (const px of [-4.8, -1.65, 1.65, 4.8]) {
    for (const pz of [-3.65, 3.65]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.25, 8), km.vermilion);
      col.position.set(px, 1.64, pz);
      txPav.add(col);
    }
  }
  // 北向迎廊两侧宋式直棂摘锦花窗 + 四周美人靠朱栏 + 垂落粉红轻纱帷幔
  for (const sx of [-3.25, 3.25]) {
    addMullionedWindowOrDoor(txPav, { width: 2.65, height: 1.58, pos: [sx, 1.56, -3.65], rotY: Math.PI, isDoor: false, bays: 4 });
  }
  for (const pz of [-4.45, 4.45]) {
    if (pz > 0) {
      const rFull = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.58, 0.12), km.vermilion);
      rFull.position.set(0, 0.38, pz);
      txPav.add(rFull);
    } else {
      for (const sx of [-3.5, 3.5]) {
        const rHalf = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.58, 0.12), km.vermilion);
        rHalf.position.set(sx, 0.38, pz);
        txPav.add(rHalf);
      }
    }
  }
  for (const sx of [-5.65, 5.65]) {
    const rSide = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 8.8), km.vermilion);
    rSide.position.set(sx, 0.38, 0);
    txPav.add(rSide);
    for (const czDrape of [-2.85, 2.85]) {
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.38), wm.silkCurtainRose);
      curtain.position.set(sx * 0.86, 1.82, czDrape);
      curtain.rotation.y = Math.PI * 0.5;
      txPav.add(curtain);
    }
  }
  const teaTbl = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 0.78), km.cypressDark);
  teaTbl.position.set(0, 0.40, 0.6);
  txPav.add(teaTbl);

  const txPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.60, 0.12), wm.plaqueTingxiang);
  txPlaque.position.set(0, 3.02, -3.78);
  txPlaque.rotation.y = Math.PI;
  txPav.add(txPlaque);
  const txSouthPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.60, 0.12), wm.plaqueTingxiang);
  txSouthPlaque.position.set(0, 3.02, 3.78);
  txPav.add(txSouthPlaque);

  addDougongBracketRow(txPav, { width: 9.8, depth: 7.5, y: 3.28, countX: 6, countZ: 4, scale: 0.88 });
  const txRoof = getCurvedXieshanRoofGeometries(13.4, 10.8, 2.15);
  const txrt = new THREE.Mesh(txRoof.tileGeom, km.greyTile);
  txrt.position.y = 3.46;
  txPav.add(txrt);
  const txrtr = new THREE.Mesh(txRoof.trimGeom, km.cypressDark);
  txrtr.position.y = 3.46;
  txPav.add(txrtr);

  // 水榭内红衫阿朱与王语嫣凭栏抚琵琶（严格立于 pavDeckY + 0.15 木楼板面）
  const azhu = buildSongFigure({ role: 'lady', scale: 1.0, seed: 3648 });
  azhu.position.set(pavX - 1.45, pavDeckY + 0.15, pavZ + 2.35);
  azhu.rotation.y = 0.25;
  dynamicGroup.add(azhu);
  const yuyan = buildSongFigure({ role: 'lady', scale: 1.0, seed: 3649 });
  yuyan.position.set(pavX + 1.55, pavDeckY + 0.15, pavZ + 2.15);
  yuyan.rotation.y = -0.35;
  dynamicGroup.add(yuyan);

  // 3) 西屿三层「還施水閣」（慕容氏武学藏书水阁，3550, 1106）+ 跨水三孔白麻石拱桥连通主岛！
  const hx = 3550, hz = 1106;
  let maxLibG = -Infinity;
  for (const ox of [-6.5, 0, 6.5]) {
    for (const oz of [-6.5, 0, 6.5]) {
      maxLibG = Math.max(maxLibG, groundAt(hx + ox, hz + oz));
    }
  }
  const hy = Math.max(1.98, maxLibG + 0.24);
  groundAt.addPavedZone?.(hx - 16, hx + 16, hz - 15, hz + 15);
  walkZones.push({ minX: hx - 8.5, maxX: hx + 8.5, minZ: hz - 8.5, maxZ: hz + 8.5, y: hy + 0.98 });
  colliders?.push({ type: 'box', min: [hx - 6.2, hy - 1.0, hz - 6.2], max: [hx + 6.2, hy + 13.6, hz + 6.2] });

  // 跨水三孔白麻石拱桥：自西屿东岸 (3566.5, 1102.5) 飞跨碧波水道直达参合庄主岛西岸 (3603.5, 1084.5)
  {
    const p0 = [3566.5, 1102.5], p1 = [3603.5, 1084.5];
    const span = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
    const archRise = 3.15;
    const segs = 16;
    for (const [ax, az] of [p0, p1]) {
      const ag = groundAt(ax, az);
      const abutH = Math.max(1.6, 2.22 - ag + 0.9);
      const abut = new THREE.Mesh(new THREE.BoxGeometry(3.4, abutH, 2.6), wallKitMats.northAshlarBrick);
      abut.position.set(ax, 2.22 - abutH * 0.5, az);
      abut.rotation.y = yaw;
      yzGroup.add(abut);
    }
    for (const uPier of [0.28, 0.72]) {
      const px = THREE.MathUtils.lerp(p0[0], p1[0], uPier);
      const pz = THREE.MathUtils.lerp(p0[1], p1[1], uPier);
      const topY = 2.05 + Math.sin(uPier * Math.PI) * archRise;
      const pierH = Math.max(2.6, topY - groundAt(px, pz) + 0.9);
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, pierH, 6), km.ashlarDark);
      pier.position.set(px, topY - pierH * 0.5, pz);
      pier.rotation.y = yaw;
      yzGroup.add(pier);
    }
    for (let s = 0; s < segs; s++) {
      const u0 = s / segs, u1 = (s + 1) / segs, um = (u0 + u1) * 0.5;
      const arch0 = Math.sin(u0 * Math.PI) * archRise;
      const arch1 = Math.sin(u1 * Math.PI) * archRise;
      const archM = (arch0 + arch1) * 0.5;
      const wx = THREE.MathUtils.lerp(p0[0], p1[0], um);
      const wz = THREE.MathUtils.lerp(p0[1], p1[1], um);
      const segL = span / segs + 0.24;
      const pitch = -Math.atan2(arch1 - arch0, span / segs);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.36, segL), km.marbleLight);
      slab.position.set(wx, 2.15 + archM, wz);
      slab.rotation.order = 'YXZ';
      slab.rotation.set(pitch, yaw, 0);
      yzGroup.add(slab);
      for (const side of [-1.34, 1.34]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, segL), km.marbleLight);
        rail.position.set(wx + Math.cos(yaw) * side, 2.62 + archM, wz - Math.sin(yaw) * side);
        rail.rotation.order = 'YXZ';
        rail.rotation.set(pitch, yaw, 0);
        yzGroup.add(rail);
      }
      walkZones.push({ minX: wx - 2.0, maxX: wx + 2.0, minZ: wz - 2.0, maxZ: wz + 2.0, y: 2.33 + archM });
    }
  }

  // 三层飞檐藏书阁「還施水閣」（右起四字金匾）+ 阁内成排楠木秘籍书架 + 奇石翠竹
  addCraggyCliffBoulders(yzGroup, hx - 10.5, hy + 0.2, hz + 6.5, { count: 5, spreadX: 2.4, spreadZ: 2.0, scale: 1.58, seed: 3551 });
  addCraggyCliffBoulders(yzGroup, hx + 9.5, hy + 0.2, hz - 7.5, { count: 4, spreadX: 2.2, spreadZ: 1.8, scale: 1.48, seed: 3559 });
  addSongBambooClump(staticGroup, hx - 8.8, hz - 6.2, 3563, mats, groundAt, 0.96);

  const lib = new THREE.Group();
  lib.position.set(hx, hy, hz);
  lib.rotation.y = Math.PI * 0.42; // 朝向东面参合庄与烟波大湖
  yzGroup.add(lib);

  const lPlinth = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.65, 11.0), km.ashlarDark);
  lPlinth.position.y = 0.18;
  lib.add(lPlinth);
  let curY = 1.02;
  for (let tier = 0; tier < 3; tier++) {
    const shrink = Math.pow(0.86, tier);
    const tw = 9.8 * shrink, td = 8.6 * shrink, th = tier === 0 ? 3.55 : 2.92 * shrink;
    if (tier > 0) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(tw + 1.6, 0.22, td + 1.6), km.cedarWarm);
      bal.position.y = curY + 0.11;
      lib.add(bal);
      for (const sz of [-1, 1]) {
        const rl = new THREE.Mesh(new THREE.BoxGeometry(tw + 1.5, 0.56, 0.10), km.vermilion);
        rl.position.set(0, curY + 0.48, sz * (td * 0.5 + 0.72));
        lib.add(rl);
      }
      for (const sx of [-1, 1]) {
        const rl = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.56, td + 1.5), km.vermilion);
        rl.position.set(sx * (tw * 0.5 + 0.72), curY + 0.48, 0);
        lib.add(rl);
      }
      curY += 0.22;
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.5, th, td - 0.5), km.whitePlaster);
    core.position.y = curY + th * 0.5;
    lib.add(core);
    if (tier < 2) {
      for (const rx of [-1.5, 1.5]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.15, th * 0.72, 0.42), km.cypressDark);
        shelf.position.set(rx, curY + th * 0.40, td * 0.5 - 0.48);
        lib.add(shelf);
        for (const sy of [0.25, 0.52, 0.78]) {
          const scrolls = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.46), wm.tentCanvas);
          scrolls.position.set(rx, curY + th * sy * 0.82, td * 0.5 - 0.46);
          lib.add(scrolls);
        }
      }
    }
    addMullionedWindowOrDoor(lib, { width: 2.1 * shrink, height: th * 0.72, pos: [0, curY + th * 0.38, td * 0.5 - 0.22], isDoor: tier === 0, bays: 4 });
    if (tier === 1) {
      const hPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.58, 0.12), wm.plaqueHuanshi);
      hPlaque.position.set(0, curY + th - 0.26, td * 0.5 - 0.14);
      lib.add(hPlaque);
    }
    addDougongBracketRow(lib, { width: tw, depth: td, y: curY + th + 0.05, countX: 5, countZ: 4, scale: 0.85 * shrink });
    const lr = getCurvedXieshanRoofGeometries(tw + 2.7 * shrink, td + 2.5 * shrink, (tier === 2 ? 2.22 : 1.42) * shrink);
    const lrt = new THREE.Mesh(lr.tileGeom, tier === 2 ? km.glazedCeladon : km.greyTile);
    lrt.position.y = curY + th + 0.20;
    lib.add(lrt);
    const lrtr = new THREE.Mesh(lr.trimGeom, km.cypressDark);
    lrtr.position.y = curY + th + 0.20;
    lib.add(lrtr);
    curY += th + 0.92 * shrink;
  }

  // 4) 东侧琴韵茶岛 (3694, 1128)：六角秘色瓷瓦「松風亭」（右起繁体匾）+ 青石茶案 + 奇石修竹！
  {
    const ex = 3694, ez = 1128;
    let maxEastG = -Infinity;
    for (const ox of [-4, 0, 4]) {
      for (const oz of [-4, 0, 4]) {
        maxEastG = Math.max(maxEastG, groundAt(ex + ox, ez + oz));
      }
    }
    const ey = Math.max(1.88, maxEastG + 0.24);
    groundAt.addPavedZone?.(ex - 10, ex + 10, ez - 10, ez + 10);
    walkZones.push({ minX: ex - 4.5, maxX: ex + 4.5, minZ: ez - 4.5, maxZ: ez + 4.5, y: ey + 0.48 });
    colliders?.push({ type: 'box', min: [ex - 3.6, ey - 0.5, ez - 3.6], max: [ex + 3.6, ey + 5.2, ez + 3.6] });
    const eastPav = new THREE.Group();
    eastPav.position.set(ex, ey, ez);
    yzGroup.add(eastPav);

    const epBase = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.85, 0.56, 6), km.ashlarDark);
    epBase.position.y = 0.22;
    eastPav.add(epBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.85, 7), km.vermilion);
      col.position.set(Math.cos(ca) * 2.85, 0.50 + 1.42, Math.sin(ca) * 2.85);
      eastPav.add(col);
    }
    const epPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 0.10), wm.plaqueSongfeng);
    epPlaque.position.set(-2.72, 2.98, 0);
    epPlaque.rotation.y = -Math.PI * 0.5;
    eastPav.add(epPlaque);
    const epRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.55, rise: 1.82, cornerLift: 0.30, radialSegs: 6 });
    const eprm = new THREE.Mesh(epRoof, km.glazedCeladon);
    eprm.position.y = 3.36;
    eastPav.add(eprm);
    const epTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 0.68, 8), wm.baguaJade);
    epTbl.position.y = 0.84;
    eastPav.add(epTbl);
    addCraggyCliffBoulders(yzGroup, ex + 6.5, ey - 0.2, ez + 4.2, { count: 4, spreadX: 2.0, spreadZ: 1.8, scale: 1.38, seed: 3695 });
    addSongBambooClump(staticGroup, ex + 5.8, ez - 5.2, 3699, mats, groundAt, 0.92);
  }

  // 5) 烟波大湖停泊两艘双层丝竹画舫 + 三艘乌篷小舟 + 700+ 株万顷接天莲叶粉白荷花（InstancedMesh）
  for (const [bx, bz, byaw, bsc, bsd] of [
    [3668, 1134, -0.48, 0.88, 3688],
    [3592, 1142, 0.36, 0.84, 3692],
  ]) {
    if (groundAt(bx, bz) < -0.28) {
      const barge = buildJiangnanPleasureBarge({ mats, wfMats, builders, seed: bsd, scale: bsc });
      barge.position.set(bx, 0.04, bz);
      barge.rotation.y = byaw;
      barge.userData.origin = barge.position.clone();
      barge.userData.speed = 0;
      dynamicGroup.add(barge);
      boats?.push(barge);
    }
  }
  if (builders?.createBoat && boatMaterials) {
    for (const [bx, bz, byaw, sd] of [[3616, 1126, 0.45, 1], [3568, 1132, -0.35, 2], [3718, 1116, -0.62, 3]]) {
      if (groundAt(bx, bz) < -0.22) {
        const boat = builders.createBoat(boatMaterials, { canopy: true, sail: sd === 2, action: 'idle' });
        boat.position.set(bx, 0.22, bz);
        boat.rotation.y = byaw;
        Object.assign(boat.userData, { origin: boat.position.clone(), phase: sd * 1.4, speed: 0 });
        dynamicGroup.add(boat);
        boats?.push(boat);
      }
    }
  }

  // 燕子坞万顷接天莲叶与映日荷花（780 候选 -> 680+ 株碧荷粉白莲花！）
  const padGeo = new THREE.CylinderGeometry(0.86, 0.76, 0.036, 10);
  const bloomGeo = new THREE.ConeGeometry(0.24, 0.38, 6);
  bloomGeo.rotateX(Math.PI);
  const padMats1 = [], padMats2 = [], bloomPink = [], bloomWhite = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 780; i++) {
    const a = i * 2.399963;
    const r = 28 + Math.sqrt(i / 780) * 196;
    const lx = 3628 + Math.cos(a) * r * 1.24;
    const lz = 1108 + Math.sin(a) * r * 0.74;
    if (groundAt(lx, lz) > -0.22) continue;
    if (Math.hypot(lx - 3668, lz - 1134) < 10.5) continue;
    if (Math.hypot(lx - 3592, lz - 1142) < 10.2) continue;
    if (Math.hypot(lx - pavX, lz - pavZ) < 7.6) continue;
    const sc = 0.72 + hash2(i, 9) * 0.74;
    tmpQ.setFromAxisAngle(up, hash2(i, 13) * TAU);
    tmpP.set(lx, 0.04, lz);
    tmpS.set(sc, 1, sc);
    tmpM.compose(tmpP, tmpQ, tmpS);
    if (i % 2 === 0) padMats1.push(tmpM.clone());
    else padMats2.push(tmpM.clone());
    if (i % 3 !== 0) {
      tmpP.set(lx + 0.14, 0.22, lz - 0.08);
      tmpS.setScalar(0.86 + (i % 3) * 0.20);
      tmpM.compose(tmpP, tmpQ, tmpS);
      if (i % 4 === 0) bloomWhite.push(tmpM.clone());
      else bloomPink.push(tmpM.clone());
    }
  }
  const instMeshes = [];
  const addInst = (geo, mat, list) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.instanceMatrix.needsUpdate = true;
    dynamicGroup.add(im);
    instMeshes.push(im);
  };
  addInst(padGeo, wm.lotusPadDeep, padMats1);
  addInst(padGeo, wm.lotusPadBright, padMats2);
  addInst(bloomGeo, wm.lotusPink, bloomPink);
  addInst(bloomGeo, wm.lotusWhite, bloomWhite);

  // 6) 绕梁翩跹的 24 只剪尾春燕群（燕子坞灵魂动态点睛！）
  const swallowCount = 24;
  const swallowInst = new THREE.InstancedMesh(wg.swallowGeom, wm.swallowBack, swallowCount);
  swallowInst.frustumCulled = false;
  dynamicGroup.add(swallowInst);
  instMeshes.push(swallowInst);

  const swDummy = new THREE.Object3D();
  return {
    instMeshes,
    lotusCount: padMats1.length + padMats2.length,
    update(_dt, t) {
      // 参合庄前庭慕容公子与家将绕圈对剑拆招
      const duelAng = t * 1.35;
      const lunge = Math.sin(t * 4.2) * 0.42;
      const rDuel = 1.35 - lunge * 0.45;
      const mxA = mx + Math.cos(duelAng) * rDuel;
      const mzA = (mz + 8.4) + Math.sin(duelAng) * rDuel * 0.85;
      const mxB = mx - Math.cos(duelAng) * rDuel;
      const mzB = (mz + 8.4) - Math.sin(duelAng) * rDuel * 0.85;
      murong.position.set(mxA, my + 0.34 + Math.abs(Math.sin(t * 4.2)) * 0.05, mzA);
      murong.rotation.y = Math.atan2(mxB - mxA, mzB - mzA);
      murongSwordGrp.rotation.x = -0.35 + Math.sin(t * 6.4) * 0.68;
      murongSwordGrp.rotation.z = Math.cos(t * 5.2) * 0.48;
      retainer.position.set(mxB, my + 0.34 + Math.abs(Math.cos(t * 4.2)) * 0.04, mzB);
      retainer.rotation.y = Math.atan2(mxA - mxB, mzA - mzB);
      retainerSwordGrp.rotation.x = -0.35 - Math.sin(t * 6.4) * 0.65;
      retainerSwordGrp.rotation.z = -Math.cos(t * 5.2) * 0.45;

      // 听香水榭阿朱与王语嫣凭栏轻摆
      azhu.rotation.y = 0.25 + Math.sin(t * 1.15) * 0.18;
      yuyan.rotation.y = -0.35 + Math.cos(t * 1.05) * 0.16;

      for (let i = 0; i < swallowCount; i++) {
        const ph = (i / swallowCount) * TAU;
        const speed = 0.52 + (i % 4) * 0.08;
        const ang = t * speed + ph;
        const cxSw = i < 14 ? mx : pavX;
        const czSw = i < 14 ? mz + 6 : pavZ;
        const rxSw = i < 14 ? 38 + (i % 3) * 9 : 24 + (i % 3) * 5;
        const rzSw = i < 14 ? 26 + (i % 2) * 8 : 17 + (i % 2) * 4;
        const x = cxSw + Math.cos(ang) * rxSw;
        const z = czSw + Math.sin(ang * 2) * rzSw * 0.65;
        const y = 8.4 + (i % 5) * 1.45 + Math.sin(ang * 3 + ph) * 1.35;
        const dx = -Math.sin(ang) * rxSw * speed;
        const dz = Math.cos(ang * 2) * 2 * rzSw * 0.65 * speed;
        swDummy.position.set(x, y, z);
        swDummy.rotation.order = 'YXZ';
        swDummy.rotation.y = Math.atan2(dx, dz);
        swDummy.rotation.z = Math.sin(ang * 2) * 0.36;
        swDummy.scale.setScalar(1.15);
        swDummy.updateMatrix();
        swallowInst.setMatrixAt(i, swDummy.matrix);
      }
      swallowInst.instanceMatrix.needsUpdate = true;
    },
  };
}

// ============================================================================
// 7. 幽深古木密林 · 「苍云迷踪密林」 (-620, 1210)：620+ 老中幼多代板根古樟群 + 林间清溪石梁桥 + 雲林草堂隐士山居 + 松風亭 + 8灵鹿 + 丁达尔光束
// ============================================================================
function buildMistyAncientForest({
  staticGroup,
  dynamicGroup,
  mats,
  groundAt,
  colliders,
  builders,
  wm,
  km,
}) {
  const fx = -620, fz = 1210;
  const wg = getWonderGeometries();
  const forestGrp = new THREE.Group();
  forestGrp.name = 'cangyun-misty-ancient-forest';
  staticGroup.add(forestGrp);

  // 1) 林心空谷「松風弈剑亭」 (-620, 1210)：苍苔石台、原木飞檐亭、残局石枰、对弈高士
  let maxGladeG = -Infinity;
  for (const ox of [-5, 0, 5]) {
    for (const oz of [-5, 0, 5]) {
      maxGladeG = Math.max(maxGladeG, groundAt(fx + ox, fz + oz));
    }
  }
  const gy0 = Math.max(2.0, maxGladeG + 0.24);
  groundAt.addPavedZone?.(fx - 12, fx + 12, fz - 12, fz + 12);
  colliders?.push(
    { type: 'box', min: [fx - 4.8, gy0 - 0.8, fz - 4.8], max: [fx + 4.8, gy0 + 0.52, fz + 4.8] },
    { type: 'box', min: [fx - 4.4, gy0 + 2.8, fz - 4.4], max: [fx + 4.4, gy0 + 5.6, fz + 4.4] },
  );
  const glade = new THREE.Group();
  glade.position.set(fx, gy0, fz);
  forestGrp.add(glade);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.9, 0.86, 6), wm.mossStone);
  plinth.position.y = 0.08;
  glade.add(plinth);
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * TAU;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.05, 7), km.cypressDark);
    col.position.set(Math.cos(a) * 3.45, 0.52 + 1.52, Math.sin(a) * 3.45);
    glade.add(col);
  }
  const pavRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 5.25, rise: 1.98, cornerLift: 0.32, radialSegs: 6 });
  const prm = new THREE.Mesh(pavRoof, km.greyTile);
  prm.position.y = 3.56;
  glade.add(prm);
  const sfPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.50, 0.10), wm.plaqueSongfeng);
  sfPlaque.position.set(0, 3.22, 3.42);
  glade.add(sfPlaque);

  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.52, 0.72, 8), wm.baguaJade);
  table.position.y = 0.88;
  glade.add(table);
  const chessMasters = [];
  for (const [sx, role, sd] of [[-1.05, 'taoist', 6201], [1.05, 'scholar', 6202]]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.44, 8), wm.mossStone);
    stool.position.set(sx, 0.74, 0);
    glade.add(stool);
    const master = buildSongFigure({ role, scale: 0.98, seed: sd });
    const baseYaw = sx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    master.position.set(fx + sx * 1.15, gy0 + 0.52, fz);
    master.rotation.y = baseYaw;
    dynamicGroup.add(master);
    chessMasters.push({ fig: master, baseYaw, phase: sx < 0 ? 0 : Math.PI });
  }

  // 2) 幽林深处隐逸山居 · 「雲林草堂」 (-652, 1234)：竹篱柴扉 + 三间茅檐草堂 + 右起「雲林草堂」木匾 + 晒药竹架 + 苍苔石井 + 煮茗隐士！
  const hx = -652, hz = 1234;
  let maxHermG = -Infinity;
  for (const ox of [-9, 0, 9]) {
    for (const oz of [-8, 0, 8]) {
      maxHermG = Math.max(maxHermG, groundAt(hx + ox, hz + oz));
    }
  }
  const hy = Math.max(1.8, maxHermG + 0.24);
  groundAt.addPavedZone?.(hx - 12, hx + 12, hz - 11, hz + 11);
  colliders?.push({ type: 'box', min: [hx - 5.2, hy - 0.8, hz - 5.6], max: [hx + 5.2, hy + 5.4, hz + 0.8] });
  let hermitFig = null;
  {
    const herm = new THREE.Group();
    herm.position.set(hx, hy, hz);
    forestGrp.add(herm);

    const hBox = (sz, pos, mat, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (ry) m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      herm.add(m);
      return m;
    };

    hBox([17.6, 1.8, 15.6], [0, -0.78, 0], wm.mossStone);
    for (const sx of [-8.4, 8.4]) {
      for (let zp = -7.2; zp <= 7.2; zp += 0.9) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.35, 5), km.cedarWarm);
        stake.position.set(sx, 0.76, zp);
        herm.add(stake);
      }
      hBox([0.08, 0.08, 14.6], [sx, 0.62, 0], wm.ropeBinding);
      hBox([0.08, 0.08, 14.6], [sx, 1.08, 0], wm.ropeBinding);
    }
    for (const xp of [-8.0, 8.0]) {
      const halfW = 5.4;
      const xc = Math.sign(xp) * 5.6;
      for (let p = -halfW * 0.5; p <= halfW * 0.5; p += 0.9) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.35, 5), km.cedarWarm);
        stake.position.set(xc + p, 0.76, 7.4);
        herm.add(stake);
      }
      hBox([halfW, 0.08, 0.08], [xc, 0.62, 7.4], wm.ropeBinding);
      hBox([halfW, 0.08, 0.08], [xc, 1.08, 7.4], wm.ropeBinding);
    }
    for (const gx of [-1.45, 1.45]) {
      const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.55, 6), km.cypressDark);
      gp.position.set(gx, 1.36, 7.4);
      herm.add(gp);
      const wicket = hBox([0.06, 1.28, 1.18], [gx - Math.sign(gx) * 0.18, 0.76, 6.85], km.cedarWarm);
      wicket.rotation.y = Math.sign(gx) * 0.35;
    }
    const thatchMat = mats.thatch ?? km.cedarWarm;
    const gateThatch = getCurvedXuanshanRoofGeometries(3.8, 1.8, 0.78);
    const gtm = new THREE.Mesh(gateThatch.tileGeom, thatchMat);
    gtm.position.set(0, 2.62, 7.4);
    herm.add(gtm);

    hBox([10.6, 0.36, 6.6], [0, 0.28, -2.2], wm.mossStone);
    hBox([9.4, 2.85, 5.2], [0, 0.46 + 1.42, -2.5], km.whitePlaster);
    for (const cxCol of [-4.4, -1.5, 1.5, 4.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.85, 7), km.cypressDark);
      col.position.set(cxCol, 0.46 + 1.42, 0.45);
      herm.add(col);
    }
    addMullionedWindowOrDoor(herm, { width: 2.05, height: 2.15, pos: [0, 1.54, 0.12], isDoor: true, bays: 3 });
    for (const wxOff of [-2.95, 2.95]) {
      addMullionedWindowOrDoor(herm, { width: 1.55, height: 1.28, pos: [wxOff, 1.76, 0.12], isDoor: false, bays: 3 });
    }
    hBox([2.18, 0.54, 0.10], [0, 2.96, 0.56], wm.plaqueYunlin);
    const hallThatch = getCurvedXieshanRoofGeometries(12.2, 8.2, 1.95);
    const htm = new THREE.Mesh(hallThatch.tileGeom, thatchMat);
    htm.position.set(0, 3.34, -2.0);
    herm.add(htm);

    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.68, 8), wm.mossStone);
    well.position.set(-4.8, 0.46, 3.6);
    herm.add(well);
    hBox([2.4, 1.45, 0.08], [4.8, 0.85, 3.4], km.cedarWarm, -0.25);
    hBox([2.2, 0.12, 0.95], [4.8, 1.25, 3.4], wm.ropeBinding, -0.25);

    hermitFig = buildSongFigure({ role: 'scholar', hat: false, scale: 1.0, seed: 6235 });
    hermitFig.position.set(hx + 1.2, hy + 0.14, hz + 3.2);
    hermitFig.rotation.y = -0.45;
    dynamicGroup.add(hermitFig);
  }

  // 3) 蜿蜒穿林而过的「苍云清溪」浅涧 + 溪畔青苔卵石 + 独石板古桥（令密林山水灵动通透！）
  const brookPoints2D = [];
  if (builders?.ribbon) {
    const brookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-678, 0, 1146),
      new THREE.Vector3(-654, 0, 1178),
      new THREE.Vector3(-634, 0, 1202),
      new THREE.Vector3(-612, 0, 1226),
      new THREE.Vector3(-588, 0, 1256),
      new THREE.Vector3(-566, 0, 1292),
    ]);
    const brookSamples = [];
    for (let s = 0; s <= 28; s++) {
      const pt = brookCurve.getPoint(s / 28);
      const bg = Math.max(1.05, groundAt(pt.x, pt.z));
      brookSamples.push([pt.x, bg + 0.06, pt.z]);
      brookPoints2D.push([pt.x, pt.z]);
      groundAt.addPavedZone?.(pt.x - 2.4, pt.x + 2.4, pt.z - 2.4, pt.z + 2.4);
      if (s % 3 === 1) {
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58 + (s % 3) * 0.22, 1), wm.mossStone);
        const side = s % 2 === 0 ? 1.85 : -1.85;
        rock.position.set(pt.x + side, bg + 0.18, pt.z + (s % 2 === 0 ? -0.6 : 0.6));
        rock.scale.set(1.25, 0.68, 1.05);
        forestGrp.add(rock);
      }
    }
    builders.ribbon(forestGrp, brookSamples, 3.35, wm.forestStreamWater);

    const trail = [
      [-604, 1102], [-614, 1136], [-626, 1172], [-620, 1204], [-615, 1224], [-610, 1252], [-626, 1286], [-636, 1314],
    ].map(([wx, wz]) => [wx, Math.max(1.2, groundAt(wx, wz)) + 0.08, wz]);
    builders.ribbon(forestGrp, trail, 2.15, wm.mossStone);

    const hermBranch = [
      [-615, 1224], [-632, 1232], [-652, 1243],
    ].map(([wx, wz]) => [wx, Math.max(1.2, groundAt(wx, wz)) + 0.08, wz]);
    builders.ribbon(forestGrp, hermBranch, 1.75, wm.mossStone);

    const brX = -615.0, brZ = 1224.0;
    const brY = Math.max(1.2, groundAt(brX, brZ)) + 0.42;
    const bridgeGrp = new THREE.Group();
    bridgeGrp.position.set(brX, brY, brZ);
    bridgeGrp.rotation.y = 0.22;
    forestGrp.add(bridgeGrp);
    for (const sz of [-2.1, 2.1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 0.75), wm.mossStone);
      pier.position.set(0, -0.35, sz);
      bridgeGrp.add(pier);
    }
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.26, 5.4), km.bluestone);
    slab.castShadow = true;
    slab.receiveShadow = true;
    bridgeGrp.add(slab);
    for (const sx of [-1.08, 1.08]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 5.3), wm.mossStone);
      curb.position.set(sx, 0.22, 0);
      bridgeGrp.add(curb);
    }
  }

  // 林间溪畔 8 只动态饮水/觅食/漫步「梅花灵鹿」+ 倒伏苍苔古木枯干
  const deerList = [];
  for (const [dx, dz, ry, grz, stg] of [
    [-11.5, 8.2, 0.85, true, true],
    [-14.2, 5.8, 0.42, false, false],
    [13.4, -7.6, -1.25, true, true],
    [10.8, 11.2, -2.10, false, true],
    [-6.5, 17.5, 1.35, true, false],
    [-21.0, -9.5, 0.65, true, true],
    [22.5, 19.0, -1.85, false, false],
    [-42.0, 12.5, 0.95, true, true],
  ]) {
    const deer = buildSculptedSikaDeer({ wm, grazing: grz, stag: stg });
    const bx = fx + dx, bz = fz + dz;
    deer.position.set(bx, groundAt(bx, bz), bz);
    deer.rotation.y = ry;
    dynamicGroup.add(deer);
    deerList.push({
      deer,
      baseX: bx,
      baseZ: bz,
      baseYaw: ry,
      grazing: grz,
      walking: deerList.length === 1 || deerList.length === 3,
      phase: deerList.length * 1.17,
    });
  }
  const fallenLog = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 7.8, 8), wm.peachBark);
  fallenLog.rotation.z = Math.PI * 0.48;
  fallenLog.rotation.y = 0.55;
  fallenLog.position.set(fx - 8.5, groundAt(fx - 8.5, fz - 9.5) + 0.35, fz - 9.5);
  forestGrp.add(fallenLog);

  for (const [bx, bz, sd] of [[-648, 1185, 621], [-592, 1228, 622], [-638, 1262, 623], [-586, 1176, 624], [-672, 1212, 625]]) {
    addCraggyCliffBoulders(forestGrp, bx, groundAt(bx, bz) + 0.45, bz, { count: 5, spreadX: 3.2, spreadZ: 2.8, scale: 1.85, seed: sd });
  }

  // 4) 620+ 株遮天蔽日【老·中·幼三层龄级】板根古樟巨木 + 42 丛幽篁修竹 + 46 株苍松 + 900+ 株林下凤尾蕨！
  const trunkMats = [], crownDeep = [], crownBright = [], fernMats = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const nearBrook = (x, z) => {
    for (let b = 0; b < brookPoints2D.length; b++) {
      const dx = x - brookPoints2D[b][0], dz = z - brookPoints2D[b][1];
      if (dx * dx + dz * dz < 11.5) return true;
    }
    return false;
  };

  for (let i = 0; i < 580; i++) {
    const a = i * 2.399963;
    const rf = Math.pow((i + 0.5) / 580, 0.52);
    const tx = fx + Math.cos(a) * 162 * rf + (hash2(i, 5) - 0.5) * 9.5;
    const tz = fz + Math.sin(a) * 128 * rf + (hash2(i, 9) - 0.5) * 8.5;
    if (Math.hypot(tx - fx, tz - fz) < 14.2) continue;
    if (Math.abs(tx - hx) < 12.2 && Math.abs(tz - hz) < 11.2) continue;
    if (nearBrook(tx, tz)) continue;
    const pathX = -618 + Math.sin((tz - 1100) * 0.04) * 10;
    if (Math.abs(tx - pathX) < 3.4) continue;
    const gy = groundAt(tx, tz);
    if (gy < 1.2) continue;

    const ageRoll = hash2(i, 15);
    const sc = ageRoll < 0.22
      ? (1.48 + hash2(i, 17) * 0.70)
      : (ageRoll < 0.74 ? (0.90 + hash2(i, 17) * 0.56) : (0.48 + hash2(i, 17) * 0.40));
    tmpQ.setFromAxisAngle(up, hash2(i, 21) * TAU);
    tmpP.set(tx, gy - 0.12, tz);
    tmpS.set(sc, sc * (0.92 + hash2(i, 27) * 0.34), sc);
    tmpM.compose(tmpP, tmpQ, tmpS);
    trunkMats.push(tmpM.clone());
    if (i % 2 === 0) crownDeep.push(tmpM.clone());
    else crownBright.push(tmpM.clone());

    for (let f = 0; f < 2; f++) {
      const fa = hash2(i + f, 33) * TAU;
      const fx0 = tx + Math.cos(fa) * (1.5 + f * 1.15);
      const fz0 = tz + Math.sin(fa) * (1.5 + f * 1.15);
      tmpP.set(fx0, groundAt(fx0, fz0), fz0);
      tmpS.setScalar(0.82 + hash2(i, 39 + f) * 0.72);
      tmpM.compose(tmpP, tmpQ, tmpS);
      fernMats.push(tmpM.clone());
    }
  }

  for (let b = 0; b < 42; b++) {
    const a = (b / 42) * TAU + 0.35;
    const r = 22 + (b % 5) * 24;
    const bx = fx + Math.cos(a) * r * 1.18;
    const bz = fz + Math.sin(a) * r * 0.90;
    if (Math.abs(bx - hx) < 11 && Math.abs(bz - hz) < 10) continue;
    if (nearBrook(bx, bz)) continue;
    addSongBambooClump(staticGroup, bx, bz, 6300 + b * 7, mats, groundAt, 0.95 + (b % 3) * 0.18);
  }
  if (builders?.pine) {
    for (let p = 0; p < 46; p++) {
      const a = (p / 46) * TAU + 0.18;
      const r = 28 + (p % 6) * 21;
      const px = fx + Math.cos(a) * r * 1.22;
      const pz = fz + Math.sin(a) * r * 0.92;
      if (Math.abs(px - hx) < 12 && Math.abs(pz - hz) < 11) continue;
      const py = groundAt(px, pz);
      if (py > 1.3) builders.pine(dynamicGroup, px, py, pz, 1.05 + (p % 4) * 0.24, mats);
    }
  }

  const instMeshes = [];
  const addInst = (geo, mat, list, isTrunk = false) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    im.receiveShadow = true;
    if (isTrunk) im.userData.isTreeTrunkCollider = true;
    dynamicGroup.add(im);
    instMeshes.push(im);
  };
  addInst(wg.ancientCamphorTrunkGeom, km.ginkgoBark, trunkMats, true);
  addInst(wg.ancientCamphorCrownGeom, km.camphorLeafDeep, crownDeep);
  addInst(wg.ancientCamphorCrownGeom, km.camphorLeafBright, crownBright);
  addInst(wg.fernGeom, wm.fernLeaf, fernMats);

  // 5) 穿透幽深树冠洒入空谷的 8 道金色丁达尔林间晨曦光柱 + 260 粒悬浮金尘流萤粒子
  const shaftGeo = new THREE.CylinderGeometry(1.1, 3.8, 22.0, 12, 1, true);
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * TAU + 0.5;
    const r = s === 0 ? 2.5 : 15 + (s % 3) * 9;
    const beamMesh = new THREE.Mesh(shaftGeo, wm.sunbeamShaft);
    beamMesh.position.set(fx + Math.cos(a) * r, gy0 + 10.5, fz + Math.sin(a) * r);
    beamMesh.rotation.z = -0.24;
    beamMesh.rotation.x = 0.16;
    dynamicGroup.add(beamMesh);
    instMeshes.push(beamMesh);
  }

  const moteCount = 260;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = hash2(i, 53) * TAU;
    const r = Math.sqrt(hash2(i, 59)) * 116;
    const mx = fx + Math.cos(a) * r;
    const mz = fz + Math.sin(a) * r * 0.82;
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = groundAt(mx, mz) + 1.0 + hash2(i, 61) * 7.5;
    motePos[i * 3 + 2] = mz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xe8f29e,
    size: 0.34,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  dynamicGroup.add(motePoints);
  instMeshes.push(motePoints);

  return {
    instMeshes,
    camphorCount: trunkMats.length,
    update(_dt, t) {
      moteMat.opacity = 0.55 + 0.25 * Math.sin(t * 1.4);
      for (const cm of chessMasters) {
        cm.fig.rotation.y = cm.baseYaw + Math.sin(t * 0.9 + cm.phase) * 0.16;
        cm.fig.rotation.x = Math.max(0, Math.sin(t * 0.7 + cm.phase)) * 0.14;
      }
      if (hermitFig) {
        const hWalk = Math.sin(t * 0.55) * 1.8;
        hermitFig.position.x = hx + 1.2 + hWalk;
        hermitFig.rotation.y = Math.cos(t * 0.55) >= 0 ? Math.PI * 0.45 : -Math.PI * 0.45;
      }
      for (const d of deerList) {
        const ud = d.deer.userData;
        if (d.walking) {
          const wAng = t * 0.42 + d.phase;
          const wx = d.baseX + Math.sin(wAng) * 3.6;
          const wz = d.baseZ + Math.cos(wAng) * 2.2;
          const dx = Math.cos(wAng) * 3.6;
          const dz = -Math.sin(wAng) * 2.2;
          d.deer.position.set(wx, groundAt(wx, wz), wz);
          d.deer.rotation.y = Math.atan2(dx, dz);
          const gait = t * 4.8 + d.phase;
          if (ud?.legPivots?.length === 4) {
            const s = Math.sin(gait) * 0.34;
            ud.legPivots[0].rotation.x = s;
            ud.legPivots[1].rotation.x = -s;
            ud.legPivots[2].rotation.x = -s;
            ud.legPivots[3].rotation.x = s;
          }
          if (ud?.neckPivot) ud.neckPivot.rotation.x = Math.sin(gait * 2) * 0.08;
        } else if (ud?.neckPivot) {
          ud.neckPivot.rotation.x = Math.sin(t * 1.25 + d.phase) * 0.24;
          ud.neckPivot.rotation.y = Math.cos(t * 0.85 + d.phase) * 0.22;
        }
        if (ud?.tailPivot) {
          ud.tailPivot.rotation.z = Math.sin(t * 4.2 + d.phase) * 0.28;
        }
      }
    },
  };
}

// ============================================================================
// 8. 三座大城郊外禁厢驻泊大营规格（116m × 100m，严格对齐地形平整台地！）
// ============================================================================
export const MILITARY_CAMP_SPECS = Object.freeze([
  {
    id: 'qingxi-camp',
    name: '清溪禁厢演武大营',
    cx: 112,
    cz: 1114,
    yaw: 0, // 严格坐北朝南（北中军帅帐、南开辕门），军道顺营东缓坡北接清溪南门御道！
    roadToCity: [[112, 1176], [176, 1170], [178, 1054], [126.8, 1014]],
  },
  {
    id: 'jinxi-camp',
    name: '平江水陆驻泊大营',
    cx: 4736,
    cz: 1010,
    yaw: 0, // 严格坐北朝南，南出辕门绕营西平坦军道直抵锦溪东门护城河石桥！
    roadToCity: [[4736, 1072], [4672, 1068], [4650, 1010], [4619, 1010]],
  },
  {
    id: 'yunshuo-camp',
    name: '朔方神武大营',
    cx: -2836,
    cz: -1596,
    yaw: 0, // 严格坐北朝南，南出辕门循 13.85m 平整军台东接云朔「镇西门」城洞！
    roadToCity: [[-2836, -1534], [-2772, -1542], [-2761, -1596], [-2740, -1596]],
  },
]);

// ============================================================================
// 8b. 全卷水岸「江南拂水垂柳」批量实例化系统（环绕扩建后的烟雨翠湖、翠微内湖、燕子坞三岛与书院门庭！）
// ============================================================================
function buildWorldWeepingWillows({ dynamicGroup, groundAt, wm }) {
  const wg = getWonderGeometries();
  const candidates = [];

  // 1) 锦溪州城有机多湾「烟雨翠湖」弧形柳堤外缘 + 双湖心洲 + 中央有机莲叶「水心荡」四隅
  const [lakeCx, lakeCz] = JINXI_INNER_LAKE_CENTER;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const [ex, ez] = evalJinxiInnerLakePt(a);
    const dx = ex - lakeCx, dz = ez - lakeCz;
    const len = Math.hypot(dx, dz) || 1;
    // 沿湖岸外法线退后 3.2m 植于石堤陆侧，垂柳柔丝自然低垂拂水！
    const wx = ex + (dx / len) * 3.2;
    const wz = ez + (dz / len) * 3.2;
    candidates.push([wx, wz, ex - (dx / len) * 8.0, ez - (dz / len) * 8.0, 1.06]);
  }
  candidates.push(
    [4241.5, 1104.5, 4230.0, 1104.5, 0.96],
    [4258.5, 1107.5, 4270.0, 1107.5, 0.98],
    [4315.5, 1162.5, 4305.0, 1162.5, 0.94],
    [4328.5, 1165.5, 4338.0, 1165.5, 0.94],
  );
  for (const [wx, wz] of [[4335.0, 989.5], [4385.0, 989.5], [4335.0, 1030.5], [4385.0, 1030.5]]) {
    candidates.push([wx, wz, 4360.0, 1010.0, 1.12]);
  }
  // 2) 锦溪州城五纵蜿蜒曲水河岸垂柳（严格贴合 evalJinxiLongCanalX 曲线水际！）
  for (let k = 0; k < 5; k++) {
    for (let zp = 832; zp <= 1188; zp += 24) {
      const cxK = evalJinxiLongCanalX(k, zp);
      if (cxK >= 4202 && cxK <= 4350 && zp >= 1072 && zp <= 1198) continue;
      const hwK = evalJinxiLongCanalHalfW(k, zp);
      for (const side of [-1, 1]) {
        const wx = cxK + side * (hwK + 2.5);
        const wz = zp + (side > 0 ? 4 : -4);
        candidates.push([wx, wz, cxK, zp, 0.96]);
      }
    }
  }
  // 3) 清溪县城扩建后「翠微内湖」(83.5..128.5, 902.5..959.5) 环湖石岸与湖心洲 + 穿城清溪两岸垂柳
  for (const xp of [90, 106, 122]) {
    candidates.push([xp, 898.8, xp, 908.0, 1.04]);
    candidates.push([xp, 963.2, xp, 954.0, 1.04]);
  }
  for (const zp of [912, 931, 950]) {
    candidates.push([79.8, zp, 89.0, zp, 1.02]);
    candidates.push([132.2, zp, 123.0, zp, 1.02]);
  }
  candidates.push([100.2, 929.5, 91.0, 929.5, 0.90], [108.5, 932.5, 118.0, 932.5, 0.90]);
  for (let xp = 92; xp <= 264; xp += 24) {
    if (Math.abs(xp - 178) < 15 || Math.abs(xp - 122) < 12 || Math.abs(xp - 234) < 12) continue;
    candidates.push([xp, 829.2, xp, 840.0, 0.98]);
    candidates.push([xp + 8, 850.8, xp + 8, 840.0, 0.98]);
  }
  // 4) 姑苏燕子坞 · 参合庄三岛水岸与白鹿松风书院迎江门庭垂柳
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    candidates.push([3640 + Math.cos(a) * 33.5, 1076 + Math.sin(a) * 25.5, 3640 + Math.cos(a) * 52, 1076 + Math.sin(a) * 42, 1.10]);
  }
  for (const [wx, wz, tx, tz] of [
    [3562, 1098, 3578, 1098],
    [3538, 1114, 3524, 1114],
    [3548, 1094, 3548, 1082],
    [3686, 1124, 3674, 1124],
    [3702, 1133, 3714, 1133],
    [1300, 882, 1320, 870],
    [1340, 882, 1320, 870],
  ]) {
    candidates.push([wx, wz, tx, tz, 1.06]);
  }

  const matrices = [];
  const placed = [];
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpP = new THREE.Vector3();
  const tmpS = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  candidates.forEach(([wx, wz, waterX, waterZ, baseSc], idx) => {
    const gy = groundAt(wx, wz);
    if (gy < 1.35 || gy > 24.0) return;
    if (groundAt.collisionGuard?.pointOnRoad?.(wx, wz, 2.3)) return;
    if (groundAt.collisionGuard?.pointInObstacle?.(wx, wz, 2.1)) return;
    if (placed.some(([px, pz]) => Math.hypot(wx - px, wz - pz) < 7.2)) return;
    placed.push([wx, wz]);

    // 令局部 +X 朝向水面方向，使柳干与垂丝柔枝自然拂向碧波！
    const yawToWater = Math.atan2(-(waterZ - wz), waterX - wx) + (hash2(idx, 13) - 0.5) * 0.35;
    const sc = baseSc * (0.90 + hash2(idx, 29) * 0.26);
    tmpQ.setFromAxisAngle(up, yawToWater);
    tmpP.set(wx, gy - 0.08, wz);
    tmpS.set(sc, sc * (0.94 + hash2(idx, 37) * 0.16), sc);
    tmpM.compose(tmpP, tmpQ, tmpS);
    matrices.push(tmpM.clone());
  });

  if (!matrices.length) return { count: 0, trunkInst: null, frondInst: null };

  const trunkInst = new THREE.InstancedMesh(wg.willowTrunkGeom, wm.willowBark, matrices.length);
  const frondInst = new THREE.InstancedMesh(wg.willowCurtainGeom, wm.willowFrond, matrices.length);
  trunkInst.name = 'jiangnan-weeping-willow-trunks';
  frondInst.name = 'jiangnan-weeping-willow-fronds';
  matrices.forEach((m, i) => {
    trunkInst.setMatrixAt(i, m);
    frondInst.setMatrixAt(i, m);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  frondInst.instanceMatrix.needsUpdate = true;
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  frondInst.castShadow = false;
  frondInst.receiveShadow = true;
  dynamicGroup.add(trunkInst, frondInst);

  return { count: matrices.length, trunkInst, frondInst };
}

// ============================================================================
// 9. 北宋天下四大书院规制 · 「白鹿松风书院」（108m × 136m 依山三级礼制大书院：北迎江大牌坊半月泮池礼门义路 + 中轴大成殿与七开间重檐明伦大讲堂四斋 + 西路十二间生徒号舍院 + 东路观德射圃 + 后山三层尊经高阁御书碑亭洗墨池琴台，共 37 名山长学子！）
// ============================================================================
function buildBailuAcademy({
  staticGroup,
  dynamicGroup,
  mats,
  groundAt,
  colliders,
  builders,
  walkZones,
  wm,
  km,
}) {
  const cx = 1320, cz = 952;
  // 背倚南山苍松修竹（wz 较大处地势渐高），北揖浩渺大江（yaw = Math.PI，局部 +Z 朝北迎江！）
  const yaw = Math.PI;
  const wallKitMats = getSongCityWallMaterials();
  const lmMats = getSongCityLandmarkMaterials();
  let maxTierLG = -Infinity, maxTierMG = -Infinity, maxTierUG = -Infinity;
  for (const ox of [-54, -27, 0, 27, 54]) {
    for (const oz of [-68, -48, -28]) maxTierLG = Math.max(maxTierLG, groundAt(cx + ox, cz + oz));
    for (const oz of [-28, -14, 0, 14, 28]) maxTierMG = Math.max(maxTierMG, groundAt(cx + ox, cz + oz));
    for (const oz of [28, 48, 68]) maxTierUG = Math.max(maxTierUG, groundAt(cx + ox, cz + oz));
  }
  const baseG = Math.max(8.85, maxTierLG + 0.24, maxTierMG + 0.24, maxTierUG + 0.24);
  groundAt.addPavedZone?.(cx - 58, cx + 58, cz - 74, cz + 72);
  groundAt.collisionGuard?.registerObstacle({ x: cx, z: cz, width: 112, depth: 140, yaw: 0, kind: 'bailu-academy' });

  const grp = new THREE.Group();
  grp.name = 'bailu-songfeng-academy';
  grp.position.set(cx, baseG, cz);
  grp.rotation.y = yaw;
  staticGroup.add(grp);

  const toWorld = (lx, lz) => [cx - lx, cz - lz]; // yaw = PI: local +Z -> world -Z (North), local +X -> world -X (West)

  // 三级依山叠涩礼制台地面标高（每一级均严格高于该级真实山坡最高点 >= 0.24m，0% 掩埋！）
  const yL = Math.max(-1.20, maxTierLG - baseG + 0.24); // 北前庭泮池牌坊台地（wz ∈ [884, 924]）
  const yM = Math.max(yL + 1.15, maxTierMG - baseG + 0.24); // 中院大成殿·明伦堂·号舍·射圃主台地（wz ∈ [924, 980]）
  const yU = Math.max(yM + 1.55, maxTierUG - baseG + 0.26); // 后山尊经高阁·碑亭·洗墨池高台（wz ∈ [980, 1020]）

  const makeWorldPavedSlab = (w, d, zCenter, topY, skirtDepth = 7.6) => {
    addBatteredBrickBlock(
      grp,
      [w + 0.8, skirtDepth, d + 0.8],
      [0, topY - skirtDepth * 0.5 - 0.06, zCenter],
      wallKitMats.northAshlarBrick,
      { batterRatio: 0.90, uvTileMeters: 2.2 },
    );
    const pg = new THREE.BoxGeometry(w, 0.18, d);
    const pPos = pg.attributes.position;
    const pNrm = pg.attributes.normal;
    const pUv = pg.attributes.uv;
    const uvScale = 0.34;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i), py = pPos.getY(i), pz = pPos.getZ(i);
      const nx = Math.abs(pNrm.getX(i)), ny = Math.abs(pNrm.getY(i));
      if (ny > 0.5) pUv.setXY(i, (px + w * 0.5) * uvScale, (pz + d * 0.5) * uvScale);
      else if (nx > 0.5) pUv.setXY(i, (pz + d * 0.5) * uvScale, (py + 0.09) * uvScale);
      else pUv.setXY(i, (px + w * 0.5) * uvScale, (py + 0.09) * uvScale);
    }
    pUv.needsUpdate = true;
    const pm = new THREE.Mesh(pg, wallKitMats.jiangnanBluestonePave);
    pm.position.set(0, topY - 0.09, zCenter);
    pm.receiveShadow = true;
    grp.add(pm);
  };

  makeWorldPavedSlab(108.0, 40.0, 48.0, yL, 7.2);
  makeWorldPavedSlab(108.0, 56.0, 0.0, yM, 8.2);
  makeWorldPavedSlab(108.0, 40.0, -48.0, yU, 9.2);

  walkZones.push(
    { minX: cx - 54.5, maxX: cx + 54.5, minZ: cz - 68.5, maxZ: cz - 28.0, y: baseG + yL },
    { minX: cx - 54.5, maxX: cx + 54.5, minZ: cz - 28.0, maxZ: cz + 28.0, y: baseG + yM },
    { minX: cx - 54.5, maxX: cx + 54.5, minZ: cz + 28.0, maxZ: cz + 68.5, y: baseG + yU },
  );

  const aBox = (sz, pos, mat, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (ry) m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
    return m;
  };

  // =========================================================================
  // 外垣与三级跌落粉墙黛瓦大围墙（108m × 136m 恢弘院落边界）
  // =========================================================================
  // 北前墙（lz = 67.5，中央留 14.8m 冲天大牌坊门庭敞口）
  for (const sx of [-30.6, 30.6]) {
    aBox([45.6, 3.05, 0.38], [sx, yL + 1.52, 67.5], km.whitePlaster);
    aBox([46.0, 0.20, 0.58], [sx, yL + 3.14, 67.5], km.greyTile);
  }
  // 东西外山墙依三级台地逐级抬升（[-53.8, 53.8]）
  for (const sx of [-53.8, 53.8]) {
    aBox([0.38, 3.15, 40.0], [sx, yL + 1.58, 48.0], km.whitePlaster);
    aBox([0.58, 0.20, 40.4], [sx, yL + 3.25, 48.0], km.greyTile);
    aBox([0.38, 3.25, 56.0], [sx, yM + 1.62, 0.0], km.whitePlaster);
    aBox([0.58, 0.20, 56.4], [sx, yM + 3.34, 0.0], km.greyTile);
    aBox([0.38, 3.35, 40.0], [sx, yU + 1.68, -48.0], km.whitePlaster);
    aBox([0.58, 0.20, 40.4], [sx, yU + 3.45, -48.0], km.greyTile);
  }
  // 南后山高垣（lz = -67.6）
  aBox([107.8, 3.45, 0.40], [0, yU + 1.72, -67.6], km.whitePlaster);
  aBox([108.2, 0.22, 0.60], [0, yU + 3.55, -67.6], km.greyTile);

  // =========================================================================
  // 第一重台地（北迎江门庭，lz ∈ [28, 68]，yL）：下马碑 + 四柱三间冲天大牌坊 + 22m 半月泮池状元桥 + 白鹿双石雕 + 仪门·礼门·义路
  // =========================================================================
  {
    const [fx, fz] = toWorld(0, 74.2);
    const fg = groundAt(fx, fz);
    buildSongSteppedApproach(grp, {
      x: 0,
      zStart: 67.8,
      yStart: yL,
      zEnd: 74.2,
      yEnd: fg - baseG + 0.08,
      width: 8.6,
      withSpiritWay: true,
    });
    // 门前东西「文武官员至此下马」青石下马碑与镇门石狮
    for (const sx of [-9.2, 9.2]) {
      aBox([1.15, 0.45, 0.65], [sx, yL + 0.22, 68.8], km.ashlarDark);
      aBox([0.78, 2.15, 0.24], [sx, yL + 1.50, 68.8], km.marbleLight);
    }
    for (const lx of [-5.2, 5.2]) {
      aBox([0.88, 0.68, 1.04], [lx, yL + 0.34, 68.6], km.marbleWarm);
      const lionBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), km.marbleLight);
      lionBody.scale.set(0.95, 1.18, 1.28);
      lionBody.position.set(lx, yL + 0.90, 68.52);
      grp.add(lionBody);
      const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), km.marbleLight);
      lionHead.position.set(lx, yL + 1.28, 68.68);
      grp.add(lionHead);
    }
  }

  // 四柱三间五楼冲天石雕大牌坊（高悬「白鹿書院」右起繁体金匾）
  for (const px of [-6.4, -2.55, 2.55, 6.4]) {
    const colH = Math.abs(px) < 3.5 ? 7.4 : 6.0;
    aBox([0.46, colH, 0.46], [px, yL + colH * 0.5, 65.8], km.marbleWarm);
    aBox([0.86, 0.68, 1.12], [px, yL + 0.34, 65.8], km.ashlarDark);
  }
  aBox([13.6, 0.40, 0.40], [0, yL + 4.55, 65.8], km.vermilion);
  aBox([5.8, 0.42, 0.42], [0, yL + 6.08, 65.8], km.vermilion);
  aBox([3.15, 0.78, 0.18], [0, yL + 5.32, 65.92], wm.plaqueBailu);
  const pfMainRoof = getCurvedXieshanRoofGeometries(6.8, 2.6, 1.28);
  const pfmr = new THREE.Mesh(pfMainRoof.tileGeom, km.glazedCeladon);
  pfmr.position.set(0, yL + 6.35, 65.8);
  grp.add(pfmr);
  for (const sx of [-4.5, 4.5]) {
    const subR = getCurvedXuanshanRoofGeometries(4.0, 2.2, 0.96);
    const srm = new THREE.Mesh(subR.tileGeom, km.greyTile);
    srm.position.set(sx, yL + 4.82, 65.8);
    grp.add(srm);
  }
  addSongDrumStonePair(grp, 66.5, 2.65, 1.05);

  // 22m 巨型半月泮池（lz = 48.0）+ 三孔汉白玉状元拱桥 + 东西「瑞雪白鹿双石雕」与千年古银杏双株
  const pondWaterMat = lmMats.pondWater ?? wm.baguaJade;
  const panPool = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.2, 0.14, 28, 1, false, 0, Math.PI), pondWaterMat);
  panPool.rotation.y = -Math.PI * 0.5;
  panPool.position.set(0, yL + 0.08, 46.5);
  grp.add(panPool);
  for (let k = 0; k < 16; k++) {
    const a0 = (k / 16) * Math.PI - Math.PI * 0.5;
    const a1 = ((k + 1) / 16) * Math.PI - Math.PI * 0.5;
    const xm = (Math.sin(a0) + Math.sin(a1)) * 0.5 * 11.25;
    const zm = 46.5 + (Math.cos(a0) + Math.cos(a1)) * 0.5 * 11.25;
    const segYaw = Math.atan2(Math.sin(a1) - Math.sin(a0), Math.cos(a1) - Math.cos(a0));
    aBox([0.42, 0.62, 2.35], [xm, yL + 0.32, zm], km.marbleLight, segYaw);
  }
  aBox([22.8, 0.58, 0.42], [0, yL + 0.30, 46.5], km.marbleLight);
  for (let s = -4; s <= 4; s++) {
    const archY = yL + 0.24 + (1 - (s / 4.5) ** 2) * 0.82;
    aBox([3.2, 0.24, 1.42], [0, archY, 51.8 + s * 1.35], km.marbleWarm);
    for (const rx of [-1.46, 1.46]) {
      aBox([0.14, 0.54, 1.38], [rx, archY + 0.36, 51.8 + s * 1.35], km.marbleLight);
    }
  }

  // 东西对峙汉白玉「瑞雪白鹿双石雕」+ 千年古银杏双株 + 迎宾切磋学子
  for (const side of [-1, 1]) {
    const dx = side * 18.5, dz = 51.0;
    aBox([2.6, 0.68, 1.75], [dx, yL + 0.34, dz], km.ashlarDark);
    aBox([2.3, 0.18, 1.48], [dx, yL + 0.76, dz], km.marbleLight);
    const deerStatue = buildSculptedSikaDeer({ wm, grazing: false, stag: side < 0, stoneMat: km.marbleLight });
    deerStatue.scale.setScalar(1.32);
    deerStatue.position.set(dx, yL + 0.85, dz);
    deerStatue.rotation.y = side < 0 ? 0.55 : -0.55;
    grp.add(deerStatue);
    addCraggyCliffBoulders(grp, side * 22.0, yL + 0.35, 49.0, { count: 4, spreadX: 1.8, spreadZ: 1.5, scale: 1.25, seed: 1327 + side });
    buildAncientGnarledGinkgo(grp, side * 31.5, yL + 0.05, 53.5, 1.08, 1329 + side * 3);
  }
  const frontScholars = [];
  for (const [lx, lz, ry, sd] of [[-6.5, 61.0, 0.8, 1331], [-4.8, 60.2, -2.1, 1332], [7.2, 38.5, 1.4, 1333], [9.0, 38.2, -1.6, 1334]]) {
    const [wx, wz] = toWorld(lx, lz);
    const sch = buildSongFigure({ role: 'scholar', scale: 0.98, seed: sd });
    sch.position.set(wx, baseG + yL + 0.02, wz);
    sch.rotation.y = ry;
    dynamicGroup.add(sch);
    frontScholars.push({ fig: sch, baseRotY: ry, phase: sd * 0.17 });
  }

  // 第一进与第二进交界（lz = 28.5）：三间歇山「大成仪门」+ 东西「禮門」「義路」垣门 + 丹陛御路大石阶直登中院！
  for (const sx of [-37.0, 37.0]) {
    aBox([33.2, 3.15, 0.38], [sx, yM + 1.58, 28.0], km.whitePlaster);
    aBox([33.6, 0.20, 0.56], [sx, yM + 3.25, 28.0], km.greyTile);
  }
  for (const [gx, plaqueMat] of [[-16.2, wm.plaqueLiMen], [16.2, wm.plaqueYiLu]]) {
    for (const side of [-1, 1]) {
      aBox([1.70, 3.45, 1.4], [gx + side * 1.95, yM + 1.72, 28.0], km.whitePlaster);
      aBox([0.12, 2.35, 1.02], [gx + side * 0.98, yM + 1.22, 27.55], km.vermilion, side * 0.25);
    }
    aBox([2.24, 0.88, 1.4], [gx, yM + 3.01, 28.0], km.whitePlaster);
    aBox([1.75, 0.54, 0.14], [gx, yM + 2.95, 28.76], plaqueMat);
    const gRoof = getCurvedXuanshanRoofGeometries(6.8, 2.8, 1.15);
    const grm = new THREE.Mesh(gRoof.tileGeom, km.greyTile);
    grm.position.set(gx, yM + 3.50, 28.0);
    grp.add(grm);
    buildSongSteppedApproach(grp, { x: gx, zStart: 28.6, yStart: yM, zEnd: 32.2, yEnd: yL, width: 2.8, withSpiritWay: false });
  }
  // 中央三开间歇山「仪门 / 棂星内门」（中辟 3.2m 真实贯通门洞 + 八字内启朱红大门扇！）与宽 7.2m 丹陛石阶
  for (const side of [-1, 1]) {
    aBox([4.3, 3.85, 4.2], [side * 3.75, yM + 1.92, 28.0], km.whitePlaster);
    aBox([0.14, 2.68, 1.46], [side * 1.48, yM + 1.38, 27.35], km.vermilion, side * 0.25);
    addMullionedWindowOrDoor(grp, { width: 2.05, height: 2.45, pos: [side * 3.75, yM + 1.28, 30.12], isDoor: true, bays: 4 });
  }
  aBox([3.24, 0.85, 4.2], [0, yM + 3.42, 28.0], km.whitePlaster);
  const yiRoof = getCurvedXieshanRoofGeometries(14.2, 6.4, 1.85);
  const yirt = new THREE.Mesh(yiRoof.tileGeom, km.greyTile);
  yirt.position.set(0, yM + 3.92, 28.0);
  grp.add(yirt);
  buildSongSteppedApproach(grp, { x: 0, zStart: 30.2, yStart: yM, zEnd: 35.6, yEnd: yL, width: 7.2, withSpiritWay: true });

  // =========================================================================
  // 第二重台地（中院礼乐讲学核心，lz ∈ [-28, 28]，yM）：中轴大成殿 + 明伦大讲堂 + 四斋，西路生徒号舍院，东路观德射圃！
  // =========================================================================
  // 中路与东西两路分隔院墙（lx = ±27.5，各辟南北两座圆券月洞门互通三路！）
  for (const sx of [-27.5, 27.5]) {
    for (const zSeg of [-19.5, 0.0, 19.5]) {
      aBox([0.36, 2.95, 11.2], [sx, yM + 1.48, zSeg], km.whitePlaster);
      aBox([0.54, 0.18, 11.5], [sx, yM + 3.04, zSeg], km.greyTile);
    }
    for (const zMoon of [-9.5, 10.0]) {
      const mw = new THREE.Group();
      mw.position.set(sx, yM, zMoon);
      mw.rotation.y = Math.PI * 0.5;
      grp.add(mw);
      addOpenMoonGateWall(mw, {
        width: 8.8, wallH: 2.95, z: 0, doorRadius: 1.35,
        wallMat: km.whitePlaster, trimMat: km.ashlarDark, tileMat: km.greyTile,
      });
    }
  }

  // 2A) 中轴前殿：五开间单檐歇山先圣殿「大成殿」（lz = 14.5，殿前设青铜双耳祭礼大鼎！）
  aBox([19.8, 0.78, 11.2], [0, yM + 0.39, 14.5], km.marbleLight);
  walkZones.push({ minX: cx - 10.2, maxX: cx + 10.2, minZ: cz - 20.2, maxZ: cz - 8.8, y: baseG + yM + 0.78 });
  buildSongSteppedApproach(grp, { x: 0, zStart: 20.1, yStart: yM + 0.78, zEnd: 22.8, yEnd: yM, width: 4.8, withSpiritWay: true });
  buildSongSteppedApproach(grp, { x: 0, zStart: 8.9, yStart: yM + 0.78, zEnd: 6.4, yEnd: yM, width: 4.2, withSpiritWay: false });
  // 殿前青铜三足礼鼎
  aBox([1.45, 0.42, 1.45], [0, yM + 0.21, 24.0], km.ashlarDark);
  const censer = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.46, 0.88, 10), wm.ironDark);
  censer.position.set(0, yM + 0.86, 24.0);
  grp.add(censer);

  aBox([17.6, 3.95, 9.2], [0, yM + 0.78 + 1.98, 14.5], km.whitePlaster);
  for (const px of [-8.2, -4.2, 0, 4.2, 8.2]) {
    if (px !== 0) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.95, 8), km.vermilion);
      col.position.set(px, yM + 0.78 + 1.98, 19.22);
      grp.add(col);
    }
  }
  addMullionedWindowOrDoor(grp, { width: 3.1, height: 2.75, pos: [0, yM + 2.18, 19.14], isDoor: true, bays: 4 });
  for (const wxOff of [-5.6, 5.6]) {
    addMullionedWindowOrDoor(grp, { width: 2.35, height: 1.65, pos: [wxOff, yM + 2.42, 19.14], isDoor: false, bays: 4 });
  }
  aBox([2.65, 0.70, 0.16], [0, yM + 4.22, 19.32], wm.plaqueDacheng);
  addDougongBracketRow(grp, { x: 0, z: 14.5, width: 17.8, depth: 9.4, y: yM + 4.78, countX: 8, countZ: 5, scale: 0.92, mat: km.cypressDark });
  const dcRoof = getCurvedXieshanRoofGeometries(21.2, 12.2, 2.35);
  const dcrt = new THREE.Mesh(dcRoof.tileGeom, km.greyTile);
  dcrt.position.set(0, yM + 4.96, 14.5);
  grp.add(dcrt);
  const dcrtr = new THREE.Mesh(dcRoof.trimGeom, km.cypressDark);
  dcrtr.position.set(0, yM + 4.96, 14.5);
  grp.add(dcrtr);

  // 2B) 中轴正堂：七开间重檐九脊歇山敞厅「明倫堂」（lz = -9.5，25.2m × 13.8m 巨构，内置山长升座与 24 名青衫学子列案听讲！）
  aBox([25.2, 0.96, 13.8], [0, yM + 0.48, -9.5], km.marbleLight);
  walkZones.push({ minX: cx - 12.8, maxX: cx + 12.8, minZ: cz + 2.6, maxZ: cz + 16.4, y: baseG + yM + 0.96 });
  buildSongSteppedApproach(grp, { x: 0, zStart: -2.6, yStart: yM + 0.96, zEnd: 0.8, yEnd: yM, width: 5.8, withSpiritWay: true });
  buildSongSteppedApproach(grp, { x: 0, zStart: -16.4, yStart: yM + 0.96, zEnd: -19.2, yEnd: yM, width: 4.4, withSpiritWay: false });

  aBox([22.8, 4.55, 0.38], [0, yM + 0.96 + 2.28, -15.2], km.whitePlaster);
  for (const sx of [-11.3, 11.3]) {
    aBox([0.38, 4.55, 11.6], [sx, yM + 0.96 + 2.28, -9.5], km.whitePlaster);
  }
  for (const px of [-10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8]) {
    if (px !== 0) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 4.55, 8), km.vermilion);
      col.position.set(px, yM + 0.96 + 2.28, -3.85);
      grp.add(col);
    }
    const rearCol = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.55, 8), km.cypressDark);
    rearCol.position.set(px, yM + 0.96 + 2.28, -14.95);
    grp.add(rearCol);
  }
  // 堂心青绿山水大屏风、紫檀讲席与右起繁体「明倫堂」金匾
  aBox([6.8, 3.15, 0.20], [0, yM + 2.65, -13.85], km.cypressDark);
  aBox([6.2, 2.65, 0.24], [0, yM + 2.68, -13.82], wm.baguaJade);
  aBox([3.1, 0.82, 1.15], [0, yM + 1.38, -12.35], km.cypressDark);
  aBox([0.85, 0.10, 0.36], [0, yM + 1.84, -12.30], wm.scrollPaper);
  aBox([2.85, 0.74, 0.16], [0, yM + 4.98, -3.68], wm.plaqueMinglun);

  addDougongBracketRow(grp, { x: 0, z: -9.5, width: 23.2, depth: 11.8, y: yM + 5.56, countX: 10, countZ: 5, scale: 0.98, mat: km.cypressDark });
  const lowerHallRoof = getCurvedXieshanRoofGeometries(26.8, 15.0, 1.92);
  const lhrt = new THREE.Mesh(lowerHallRoof.tileGeom, km.greyTile);
  lhrt.position.set(0, yM + 5.74, -9.5);
  grp.add(lhrt);
  const lhrtr = new THREE.Mesh(lowerHallRoof.trimGeom, km.cypressDark);
  lhrtr.position.set(0, yM + 5.74, -9.5);
  grp.add(lhrtr);

  // 明伦堂重檐上层：朱红倚柱 + 五开间宋式直棂横披明窗 + 上檐铺作斗拱层
  aBox([17.2, 2.35, 8.6], [0, yM + 7.42, -9.5], km.whitePlaster);
  for (const ux of [-8.4, -4.2, 0, 4.2, 8.4]) {
    aBox([0.24, 2.38, 8.74], [ux, yM + 7.42, -9.5], km.vermilion);
  }
  aBox([17.4, 0.22, 8.80], [0, yM + 8.50, -9.5], km.vermilion);
  for (const wxOff of [-6.3, -2.1, 2.1, 6.3]) {
    addMullionedWindowOrDoor(grp, { width: 2.95, height: 1.36, pos: [wxOff, yM + 7.44, -9.5 + 4.35], isDoor: false, bays: 4 });
    addMullionedWindowOrDoor(grp, { width: 2.95, height: 1.36, pos: [wxOff, yM + 7.44, -9.5 - 4.35], rotY: Math.PI, isDoor: false, bays: 4 });
  }
  addDougongBracketRow(grp, { x: 0, z: -9.5, width: 17.5, depth: 8.8, y: yM + 8.58, countX: 8, countZ: 4, scale: 0.92, mat: km.cypressDark });
  const upperHallRoof = getCurvedXieshanRoofGeometries(21.2, 11.8, 2.55);
  const uhrt = new THREE.Mesh(upperHallRoof.tileGeom, km.greyTile);
  uhrt.position.set(0, yM + 8.75, -9.5);
  grp.add(uhrt);
  const uhrtr = new THREE.Mesh(upperHallRoof.trimGeom, km.cypressDark);
  uhrtr.position.set(0, yM + 8.75, -9.5);
  grp.add(uhrtr);

  // 山长升座讲学 + 24 名青衫学子（4 排 × 6 列）端立经案前执简听讲（严格立于 podium 顶面 baseG + yM + 0.98）
  let lecturingMaster = null;
  const lectureStudents = [];
  {
    const [mx, mz] = toWorld(0, -13.1);
    const master = buildSongFigure({ role: 'scholar', scale: 1.10, seed: 1351 });
    master.position.set(mx, baseG + yM + 0.98, mz);
    master.rotation.y = yaw;
    dynamicGroup.add(master);
    lecturingMaster = master;

    for (let row = 0; row < 4; row++) {
      for (let colIdx = 0; colIdx < 6; colIdx++) {
        const lx = -7.5 + colIdx * 3.0;
        const lz = -10.2 + row * 2.05;
        aBox([1.18, 0.44, 0.56], [lx, yM + 1.18, lz - 0.52], km.cedarWarm);
        aBox([0.48, 0.07, 0.26], [lx, yM + 1.43, lz - 0.52], wm.scrollPaper);
        const [sx, sz] = toWorld(lx, lz);
        const student = buildSongFigure({ role: 'scholar', scale: 0.96, seed: 1360 + row * 9 + colIdx * 3 });
        student.position.set(sx, baseG + yM + 0.98, sz);
        const baseRotY = yaw + Math.PI + (colIdx - 2.5) * 0.05;
        student.rotation.y = baseRotY;
        dynamicGroup.add(student);
        lectureStudents.push({ fig: student, baseRotY, phase: row * 0.9 + colIdx * 0.6 });
      }
    }
  }

  // 2C) 中院东西四斋讲舍：「博約齋」与「修身齋」（lx = ±21.2, lz = 14.5 & -9.5，右起繁体匾额 + 藏书木架）
  for (const sx of [-21.2, 21.2]) {
    const faceSign = -Math.sign(sx);
    const rotFace = faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (const [zHall, plaqueMat] of [[14.5, sx < 0 ? wm.plaqueBoyue : wm.plaqueXiushen], [-9.5, sx < 0 ? wm.plaqueXiushen : wm.plaqueBoyue]]) {
      aBox([6.6, 0.42, 16.8], [sx, yM + 0.21, zHall], km.ashlarDark);
      aBox([5.8, 3.35, 15.8], [sx, yM + 0.42 + 1.68, zHall], km.whitePlaster);
      for (const wzOff of [-5.0, 0, 5.0]) {
        addMullionedWindowOrDoor(grp, {
          width: 1.85,
          height: wzOff === 0 ? 2.28 : 1.52,
          pos: [sx + faceSign * 2.94, yM + (wzOff === 0 ? 1.56 : 1.88), zHall + wzOff],
          rotY: rotFace,
          isDoor: wzOff === 0,
          bays: 3,
        });
        aBox([0.48, 2.15, 2.2], [sx - faceSign * 1.6, yM + 1.55, zHall + wzOff], km.cypressDark);
        aBox([0.52, 0.22, 1.9], [sx - faceSign * 1.56, yM + 1.85, zHall + wzOff], wm.scrollPaper);
      }
      aBox([1.95, 0.56, 0.12], [sx + faceSign * 3.02, yM + 3.22, zHall], plaqueMat, rotFace);
      const wingRoof = getCurvedXuanshanRoofGeometries(7.6, 17.4, 1.52);
      const wrm = new THREE.Mesh(wingRoof.tileGeom, km.greyTile);
      wrm.position.set(sx, yM + 3.84, zHall);
      grp.add(wrm);
    }
  }

  // 2D) 西路「生徒號舍院」（lx ∈ [-53.5, -28.0]，12 间规整宋制青瓦学子读经号舍 + 八角青石古井 + 翠竹 + 4 名切磋儒生！）
  for (const rowX of [-48.2, -33.2]) {
    const faceSign = rowX < -40 ? 1 : -1;
    const rotFace = faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    aBox([6.2, 0.36, 40.8], [rowX, yM + 0.18, 0.0], km.ashlarDark);
    aBox([5.4, 3.05, 39.8], [rowX, yM + 0.36 + 1.52, 0.0], km.whitePlaster);
    for (let c = 0; c < 6; c++) {
      const cellZ = -15.5 + c * 6.2;
      addMullionedWindowOrDoor(grp, {
        width: 1.55, height: 2.05, pos: [rowX + faceSign * 2.74, yM + 1.40, cellZ - 1.1], rotY: rotFace, isDoor: true, bays: 2,
      });
      addMullionedWindowOrDoor(grp, {
        width: 1.65, height: 1.25, pos: [rowX + faceSign * 2.74, yM + 1.72, cellZ + 1.3], rotY: rotFace, isDoor: false, bays: 3,
      });
      // 前廊朱柱
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 3.05, 7), km.vermilion);
      col.position.set(rowX + faceSign * 3.15, yM + 0.36 + 1.52, cellZ + 3.0);
      grp.add(col);
    }
    const dormRoof = getCurvedXuanshanRoofGeometries(7.4, 41.6, 1.42);
    const drm = new THREE.Mesh(dormRoof.tileGeom, km.greyTile);
    drm.position.set(rowX, yM + 3.46, 0.0);
    grp.add(drm);
  }
  // 号舍院心八角青石井栏与论道学子
  const dormScholars = [];
  {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.72, 8), km.bluestone);
    well.position.set(-40.7, yM + 0.36, 1.2);
    grp.add(well);
    for (const [lx, lz, ry, sd] of [[-41.5, 8.5, 0.4, 1401], [-39.6, 9.2, -2.5, 1402], [-42.0, -8.5, 1.2, 1403], [-39.5, -9.0, -1.8, 1404]]) {
      const [wx, wz] = toWorld(lx, lz);
      const sch = buildSongFigure({ role: 'scholar', scale: 0.97, seed: sd });
      sch.position.set(wx, baseG + yM + 0.02, wz);
      sch.rotation.y = ry;
      dynamicGroup.add(sch);
      dormScholars.push({ fig: sch, baseRotY: ry, phase: sd * 0.21 });
    }
  }

  // 2E) 东路「觀德射圃」（宋代儒家六艺「射礼」专苑，lx ∈ [28.0, 53.5]：北设三开间「觀德亭」，南设四座彩绘射侯箭靶与挡箭屏，4 名青衫学子习射！）
  const academyArchers = [];
  const academyArrows = [];
  {
    const gx = 40.8, gz = 18.2;
    aBox([11.6, 0.44, 7.2], [gx, yM + 0.22, gz], km.ashlarDark);
    for (const px of [-4.8, -1.6, 1.6, 4.8]) {
      for (const pz of [-2.8, 2.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.35, 8), km.vermilion);
        col.position.set(gx + px, yM + 0.44 + 1.68, gz + pz);
        grp.add(col);
      }
    }
    aBox([11.0, 3.35, 0.30], [gx, yM + 0.44 + 1.68, gz + 2.85], km.whitePlaster);
    aBox([2.15, 0.58, 0.14], [gx, yM + 3.35, gz - 2.92], wm.plaqueGuande, Math.PI);
    const gdRoof = getCurvedXieshanRoofGeometries(13.4, 8.8, 1.88);
    const gdrt = new THREE.Mesh(gdRoof.tileGeom, km.greyTile);
    gdrt.position.set(gx, yM + 3.84, gz);
    grp.add(gdrt);

    // 射圃细沙箭道 + 南端挡箭土屏与 4 面五彩儒礼射侯靶（lz = -19.5）
    aBox([14.2, 0.05, 31.5], [gx, yM + 0.02, -1.8], wm.paradeSand);
    aBox([15.2, 2.35, 1.8], [gx, yM + 1.18, -22.2], km.ashlarDark);
    for (let tIdx = 0; tIdx < 4; tIdx++) {
      const tx0 = gx - 4.8 + tIdx * 3.2;
      const tz0 = -19.6;
      for (const sx of [-0.62, 0.62]) {
        aBox([0.10, 1.85, 0.10], [tx0 + sx, yM + 0.92, tz0], km.cedarWarm);
      }
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.10, 16), wm.archeryTarget);
      disc.rotation.x = Math.PI * 0.5;
      disc.position.set(tx0, yM + 1.25, tz0 + 0.08);
      grp.add(disc);

      // 观德亭前挽弓习礼青衫学子（朝向南面射侯，world +Z 方向）
      const [ax, az] = toWorld(tx0, gz - 4.2);
      const [tarX, tarZ] = toWorld(tx0, tz0);
      const archer = buildSongFigure({ role: 'scholar', scale: 0.98, seed: 1420 + tIdx * 5 });
      archer.position.set(ax, baseG + yM + 0.02, az);
      archer.rotation.y = 0;
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.020, 6, 12, Math.PI * 0.85), km.cypressDark);
      bow.position.set(0.18, 1.22, 0.28);
      bow.rotation.y = Math.PI * 0.5;
      archer.add(bow);
      dynamicGroup.add(archer);
      academyArchers.push({ fig: archer, bow, phase: tIdx * 0.82 });

      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.92, 5), km.cedarWarm);
      shaft.rotation.x = Math.PI * 0.5;
      arrow.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 5), wm.steelBlade);
      tip.rotation.x = Math.PI * 0.5;
      tip.position.z = 0.50;
      arrow.add(tip);
      arrow.position.set(ax, baseG + yM + 1.24, az + 0.5);
      dynamicGroup.add(arrow);
      academyArrows.push({
        mesh: arrow,
        startX: ax,
        startY: baseG + yM + 1.24,
        startZ: az + 0.5,
        endX: tarX,
        endY: baseG + yM + 1.25,
        endZ: tarZ - 0.12,
        phase: tIdx * 0.82,
      });
    }
  }

  // =========================================================================
  // 第三重台地（后山藏书园林高台，lz ∈ [-68, -28]，yU）：三层尊经高阁 + 六角御书碑亭 + 洗墨池与松风琴台！
  // =========================================================================
  for (const sx of [-31.0, 31.0]) {
    aBox([44.0, 2.65, 0.38], [sx, yU + 1.32, -28.0], km.whitePlaster);
    aBox([44.4, 0.18, 0.56], [sx, yU + 2.74, -28.0], km.greyTile);
  }
  buildSongSteppedApproach(grp, { x: 0, zStart: -28.2, yStart: yU, zEnd: -23.0, yEnd: yM, width: 6.4, withSpiritWay: true });

  // 3A) 后山主楼：三层飞檐平座秘色琉璃顶「尊經閣」（lz = -48.5，22.0m × 13.2m 崇台巨阁，右起繁体「尊經閣」金匾）
  aBox([22.0, 1.15, 13.2], [0, yU + 0.58, -48.5], km.ashlarDark);
  buildSongSteppedApproach(grp, { x: 0, zStart: -41.9, yStart: yU + 1.15, zEnd: -39.2, yEnd: yU, width: 4.8, withSpiritWay: false });
  {
    let curY = yU + 1.15;
    for (let tier = 0; tier < 3; tier++) {
      const shrink = Math.pow(0.84, tier);
      const tw = 19.2 * shrink, td = 10.8 * shrink, th = tier === 0 ? 3.85 : 3.05 * shrink;
      if (tier > 0) {
        aBox([tw + 2.0, 0.24, td + 2.0], [0, curY + 0.12, -48.5], km.cedarWarm);
        for (const sz of [-1, 1]) {
          aBox([tw + 1.9, 0.58, 0.12], [0, curY + 0.50, -48.5 + sz * (td * 0.5 + 0.90)], km.vermilion);
        }
        for (const sx of [-1, 1]) {
          aBox([0.12, 0.58, td + 1.9], [sx * (tw * 0.5 + 0.90), curY + 0.50, -48.5], km.vermilion);
        }
        curY += 0.24;
      }
      aBox([tw - 0.6, th, td - 0.6], [0, curY + th * 0.5, -48.5], tier === 0 ? km.whitePlaster : km.cedarWarm);
      // 阁内透见万卷经史书架
      for (const rx of [-3.2 * shrink, 3.2 * shrink]) {
        aBox([1.8 * shrink, th * 0.72, 0.48], [rx, curY + th * 0.42, -48.5 + td * 0.5 - 0.58], km.cypressDark);
        aBox([1.5 * shrink, 0.18, 0.52], [rx, curY + th * 0.56, -48.5 + td * 0.5 - 0.56], wm.scrollPaper);
      }
      for (const wxOff of [-4.2 * shrink, 0, 4.2 * shrink]) {
        addMullionedWindowOrDoor(grp, {
          width: 2.35 * shrink,
          height: th * (wxOff === 0 && tier === 0 ? 0.74 : 0.58),
          pos: [wxOff, curY + th * 0.42, -48.5 + td * 0.5 - 0.26],
          isDoor: tier === 0 && wxOff === 0,
          bays: 4,
        });
      }
      if (tier === 1) {
        aBox([2.45, 0.64, 0.14], [0, curY + th - 0.28, -48.5 + td * 0.5 - 0.16], wm.plaqueZunjing);
      }
      addDougongBracketRow(grp, { x: 0, z: -48.5, width: tw, depth: td, y: curY + th + 0.06, countX: 7, countZ: 4, scale: 0.90 * shrink });
      const lr = getCurvedXieshanRoofGeometries(tw + 3.2 * shrink, td + 2.8 * shrink, (tier === 2 ? 2.45 : 1.55) * shrink);
      const lrt = new THREE.Mesh(lr.tileGeom, tier === 2 ? km.glazedCeladon : km.greyTile);
      lrt.position.set(0, curY + th + 0.22, -48.5);
      grp.add(lrt);
      const lrtr = new THREE.Mesh(lr.trimGeom, km.cypressDark);
      lrtr.position.set(0, curY + th + 0.22, -48.5);
      grp.add(lrtr);
      curY += th + 1.02 * shrink;
    }
  }

  // 3B) 后苑西区：六角秘色瓷瓦「御書碑亭」（lx = -26.5, lz = -46.5）+ 赑屃驮御碑 + 奇石苍松
  {
    const stelePav = new THREE.Group();
    stelePav.position.set(-26.5, yU + 0.04, -46.5);
    grp.add(stelePav);
    const spBase = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 0.56, 6), km.marbleWarm);
    spBase.position.y = 0.28;
    stelePav.add(spBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.05, 7), km.vermilion);
      col.position.set(Math.cos(ca) * 2.95, 0.56 + 1.52, Math.sin(ca) * 2.95);
      stelePav.add(col);
    }
    const bixi = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.98, 0.58, 8), km.ashlarDark);
    bixi.scale.set(1.0, 0.72, 1.38);
    bixi.position.y = 0.76;
    stelePav.add(bixi);
    const stele = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.35, 0.26), km.marbleLight);
    stele.position.y = 2.08;
    stelePav.add(stele);
    const spRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.75, rise: 1.92, cornerLift: 0.32, radialSegs: 6 });
    const sprm = new THREE.Mesh(spRoof, km.glazedCeladon);
    sprm.position.y = 3.62;
    stelePav.add(sprm);
    addCraggyCliffBoulders(grp, -36.5, yU + 0.35, -52.5, { count: 5, spreadX: 2.6, spreadZ: 2.2, scale: 1.45, seed: 1377 });
  }

  // 3C) 后苑东区：方塘「洗墨池」+ 平桥 + 六角「松風琴臺」（lx = 26.5, lz = -46.5）
  {
    aBox([11.6, 0.44, 8.8], [24.5, yU + 0.22, -41.5], km.ashlarDark);
    aBox([10.6, 0.12, 7.8], [24.5, yU + 0.40, -41.5], pondWaterMat);
    aBox([2.2, 0.22, 8.6], [24.5, yU + 0.50, -41.5], km.marbleLight);

    const qinPav = new THREE.Group();
    qinPav.position.set(34.5, yU + 0.04, -52.5);
    grp.add(qinPav);
    const qpBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.48, 6), km.ashlarDark);
    qpBase.position.y = 0.24;
    qinPav.add(qpBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.85, 7), km.cypressDark);
      col.position.set(Math.cos(ca) * 2.65, 0.48 + 1.42, Math.sin(ca) * 2.65);
      qinPav.add(col);
    }
    const qpPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 0.10), wm.plaqueSongfeng);
    qpPlaque.position.set(0, 3.02, 2.62);
    qinPav.add(qpPlaque);
    const qpRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.35, rise: 1.75, cornerLift: 0.28, radialSegs: 6 });
    const qprm = new THREE.Mesh(qpRoof, km.greyTile);
    qprm.position.y = 3.36;
    qinPav.add(qprm);
  }

  // 书院四周苍松翠竹环抱（远离围墙外侧以衬托名山讲学气象）
  for (const [bx, bz, bSeed] of [
    [cx - 58, cz - 42, 1381],
    [cx + 58, cz - 40, 1383],
    [cx - 58, cz + 18, 1385],
    [cx + 58, cz + 16, 1387],
    [cx - 56, cz + 58, 1389],
    [cx + 56, cz + 58, 1391],
  ]) {
    addSongBambooClump(staticGroup, bx, bz, bSeed, mats, groundAt, 1.15);
  }
  if (builders?.pine) {
    for (const [px, pz, sc] of [
      [cx - 62, cz - 12, 1.38],
      [cx + 62, cz - 10, 1.35],
      [cx - 58, cz + 42, 1.45],
      [cx + 58, cz + 42, 1.42],
      [cx - 32, cz + 74, 1.50],
      [cx + 32, cz + 74, 1.48],
    ]) {
      const py = groundAt(px, pz);
      if (py > 3.0) builders.pine(staticGroup, px, py - 0.1, pz, sc, mats);
    }
  }

  // 北牌坊外蜿蜒青石讲学大道向西平顺衔接官道网
  if (builders?.ribbon) {
    const academyRoad = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1320, 0, 878),
      new THREE.Vector3(1288, 0, 886),
      new THREE.Vector3(1242, 0, 918),
      new THREE.Vector3(1192, 0, 962),
      new THREE.Vector3(1142, 0, 998),
    ]);
    const rPts = [];
    for (let s = 0; s <= 28; s++) {
      const p = academyRoad.getPoint(s / 28);
      const rg = groundAt(p.x, p.z);
      if (rg < 1.2) break;
      rPts.push([p.x, rg + 0.08, p.z]);
      groundAt.addPavedZone?.(p.x - 2.4, p.x + 2.4, p.z - 2.4, p.z + 2.4);
    }
    if (rPts.length >= 4) {
      builders.ribbon(staticGroup, rPts, 3.2, mats.flagstoneRoad ?? wallKitMats.jiangnanBluestonePave);
    }
  }

  // 精细化书院围墙与殿阁碰撞体（敞开北牌坊大门、仪门与礼门义路，允许玩家步入三进院落且严防穿墙穿殿！）
  const pushAcademyLocalCol = (lx, lz, w, d, minY, maxY) => {
    const [wx, wz] = toWorld(lx, lz);
    colliders.push({
      type: 'box',
      min: [wx - w * 0.5, baseG + minY, wz - d * 0.5],
      max: [wx + w * 0.5, baseG + maxY, wz + d * 0.5],
    });
  };
  for (const sx of [-30.6, 30.6]) pushAcademyLocalCol(sx, 67.5, 45.8, 0.9, yL - 1.5, yL + 3.5);
  for (const sx of [-53.8, 53.8]) pushAcademyLocalCol(sx, 0, 0.9, 136.0, yL - 2.0, yU + 3.8);
  pushAcademyLocalCol(0, -67.6, 108.0, 0.9, yU - 1.5, yU + 3.8);
  // 大成殿、明伦堂背墙与两侧斋舍、西路生徒号舍、东路观德亭背墙及后山尊经阁
  pushAcademyLocalCol(0, 14.5, 17.8, 9.4, yM + 0.78, yM + 7.2);
  pushAcademyLocalCol(0, -15.2, 23.0, 0.9, yM + 0.96, yM + 11.2);
  for (const sx of [-11.3, 11.3]) pushAcademyLocalCol(sx, -9.5, 0.9, 11.8, yM + 0.96, yM + 11.2);
  for (const sx of [-21.2, 21.2]) {
    for (const zHall of [14.5, -9.5]) pushAcademyLocalCol(sx, zHall, 6.2, 16.0, yM, yM + 5.2);
  }
  for (const rowX of [-48.2, -33.2]) pushAcademyLocalCol(rowX, 0.0, 5.8, 40.0, yM, yM + 4.8);
  pushAcademyLocalCol(40.8, 21.0, 11.2, 0.8, yM, yM + 5.2);
  pushAcademyLocalCol(0, -48.5, 19.6, 11.2, yU + 1.15, yU + 15.8);

  return {
    x: cx,
    y: baseG,
    z: cz,
    width: 108,
    depth: 136,
    update(_dt, t) {
      if (lecturingMaster) {
        lecturingMaster.rotation.y = yaw + Math.sin(t * 1.45) * 0.22;
        lecturingMaster.rotation.x = Math.sin(t * 2.6) * 0.04;
      }
      for (let i = 0; i < lectureStudents.length; i++) {
        const st = lectureStudents[i];
        st.fig.rotation.x = Math.sin(t * 2.1 + st.phase) * 0.06;
        st.fig.rotation.y = st.baseRotY + Math.sin(t * 1.1 + st.phase) * 0.08;
      }
      for (const s of frontScholars) {
        s.fig.rotation.y = s.baseRotY + Math.sin(t * 1.3 + s.phase) * 0.18;
        s.fig.rotation.z = Math.sin(t * 1.9 + s.phase) * 0.03;
      }
      for (const s of dormScholars) {
        s.fig.rotation.y = s.baseRotY + Math.sin(t * 1.4 + s.phase) * 0.20;
        s.fig.rotation.x = Math.sin(t * 2.2 + s.phase) * 0.04;
      }
      for (let i = 0; i < academyArchers.length; i++) {
        const ar = academyArchers[i];
        const cyc = (t * 0.58 + ar.phase) % 1;
        const draw = cyc < 0.52 ? (cyc / 0.52) : Math.max(0, 1 - (cyc - 0.52) * 5.0);
        ar.fig.rotation.y = -0.10 * draw;
        ar.bow.position.z = 0.28 + draw * 0.07;
      }
      for (let i = 0; i < academyArrows.length; i++) {
        const aw = academyArrows[i];
        const cyc = (t * 0.58 + aw.phase) % 1;
        if (cyc < 0.52) {
          aw.mesh.position.set(aw.startX, aw.startY, aw.startZ);
          aw.mesh.rotation.x = -0.04;
        } else {
          const u = Math.min(1, (cyc - 0.52) / 0.34);
          aw.mesh.position.x = aw.startX + (aw.endX - aw.startX) * u;
          aw.mesh.position.z = aw.startZ + (aw.endZ - aw.startZ) * u;
          aw.mesh.position.y = aw.startY + (aw.endY - aw.startY) * u + Math.sin(u * Math.PI) * 1.15;
          aw.mesh.rotation.x = -Math.cos(u * Math.PI) * 0.10;
        }
      }
    },
  };
}

// ============================================================================
// 10. 海丝航标奇观 · 「望海航标石塔与海石渔村晒网澳」（泉州六胜塔规制五层八角仿木花岗岩石塔 + 右起「望海塔」石额 + 4 座滨海石砌渔家小院晒鱼鲞架 + 晒网场 + 入海长栈渔埠）
// ============================================================================
function buildHaimenBeaconAndFishingCove({
  staticGroup,
  dynamicGroup,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders,
  wm,
  km,
}) {
  const tx = 7932, tz = 844;
  const wallKitMats = getSongCityWallMaterials();
  const wfMats = getWaterfrontPropMaterials(mats);
  let maxTowerG = -Infinity;
  for (const ox of [-10, -5, 0, 5, 10]) {
    for (const oz of [-10, -5, 0, 5, 10]) {
      maxTowerG = Math.max(maxTowerG, groundAt(tx + ox, tz + oz));
    }
  }
  const towerGround = Math.max(4.5, maxTowerG + 0.35);
  groundAt.addPavedZone?.(tx - 15, tx + 15, tz - 15, tz + 15);
  groundAt.collisionGuard?.registerObstacle({ x: tx, z: tz, width: 22, depth: 22, yaw: 0, kind: 'haimen-lighthouse' });

  const towerGrp = new THREE.Group();
  towerGrp.name = 'haimen-stone-beacon-pagoda';
  towerGrp.position.set(tx, towerGround, tz);
  staticGroup.add(towerGrp);

  // 1) 海岬盘石护崖深基座 + 双层八角花岗岩须弥台基与寻杖石栏
  let minCliffG = towerGround;
  for (const ox of [-9, 0, 9]) {
    for (const oz of [-9, 0, 9]) {
      minCliffG = Math.min(minCliffG, groundAt(tx + ox, tz + oz));
    }
  }
  const cliffDrop = clamp(towerGround - minCliffG + 2.6, 2.4, 14.0);
  addBatteredBrickBlock(towerGrp, [17.6, cliffDrop, 17.6], [0, -cliffDrop * 0.5 + 0.1, 0], wallKitMats.northAshlarBrick, { batterRatio: 0.84, uvTileMeters: 2.15 });
  addCraggyCliffBoulders(towerGrp, -8.5, -Math.min(cliffDrop * 0.55, 3.6), 7.8, { count: 6, spreadX: 3.4, spreadZ: 2.8, scale: 2.15, seed: 7931 });
  addCraggyCliffBoulders(towerGrp, 8.2, -Math.min(cliffDrop * 0.55, 3.6), -7.5, { count: 5, spreadX: 3.0, spreadZ: 2.8, scale: 2.05, seed: 7937 });

  const sumeru1 = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.9, 1.35, 8), wallKitMats.northAshlarBrick);
  sumeru1.position.y = 0.68;
  sumeru1.rotation.y = Math.PI / 8;
  sumeru1.castShadow = true;
  sumeru1.receiveShadow = true;
  towerGrp.add(sumeru1);

  const sumeruCap = new THREE.Mesh(new THREE.CylinderGeometry(7.45, 7.45, 0.24, 8), km.marbleWarm);
  sumeruCap.position.y = 1.44;
  sumeruCap.rotation.y = Math.PI / 8;
  towerGrp.add(sumeruCap);

  // 八角须弥座寻杖石栏杆与西向（朝向海澳与水道）「望海塔」右起繁体石额
  for (let side = 0; side < 8; side++) {
    const a0 = (side / 8) * TAU + Math.PI / 8;
    const a1 = ((side + 1) / 8) * TAU + Math.PI / 8;
    const p0x = Math.cos(a0) * 6.85, p0z = Math.sin(a0) * 6.85;
    const p1x = Math.cos(a1) * 6.85, p1z = Math.sin(a1) * 6.85;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.24), km.marbleLight);
    post.position.set(p0x, 1.56 + 0.44, p0z);
    towerGrp.add(post);
    if (side !== 4) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, Math.hypot(p1x - p0x, p1z - p0z) - 0.16), km.bluestone);
      rail.position.set((p0x + p1x) * 0.5, 1.56 + 0.36, (p0z + p1z) * 0.5);
      rail.rotation.y = Math.atan2(p1x - p0x, p1z - p0z);
      towerGrp.add(rail);
    }
  }
  buildSongSteppedApproach(towerGrp, {
    x: 0,
    z: 0,
    rotY: Math.PI * 0.5,
    zStart: -6.85,
    yStart: 1.56,
    zEnd: -8.85,
    yEnd: 0.12,
    width: 3.2,
    withSpiritWay: false,
  });

  // 2) 五层八角仿木构花岗岩石塔塔身（逐层收分、八角石倚柱、四面壶门券龛、叠涩石斗拱腰檐与平座勾栏，总高 ~22.6m）
  let curY = 1.56;
  for (let tier = 0; tier < 5; tier++) {
    const rBody = 4.65 * Math.pow(0.84, tier);
    const tierH = 3.25 * Math.pow(0.90, tier);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 0.95, rBody, tierH, 8), wallKitMats.northAshlarBrick);
    shaft.position.y = curY + tierH * 0.5;
    shaft.rotation.y = Math.PI / 8;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    towerGrp.add(shaft);

    for (let c = 0; c < 8; c++) {
      const ca = (c / 8) * TAU + Math.PI / 8;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, tierH, 6), km.ashlarDark);
      pil.position.set(Math.cos(ca) * (rBody * 0.94), curY + tierH * 0.5, Math.sin(ca) * (rBody * 0.94));
      towerGrp.add(pil);
    }
    for (let d = 0; d < 4; d++) {
      const da = (d / 4) * TAU;
      const faceDist = rBody * Math.cos(Math.PI / 8) * 0.98;
      const niche = new THREE.Mesh(new THREE.BoxGeometry(0.14, tierH * 0.56, rBody * 0.36), wallKitMats.loopholeRecess);
      niche.position.set(Math.cos(da) * faceDist, curY + tierH * 0.44, Math.sin(da) * faceDist);
      niche.rotation.y = -da;
      towerGrp.add(niche);
    }
    if (tier === 0) {
      // 修正为 BoxGeometry(width, height, depth) + rotation.y = -PI/2，使 +Z 正面朝西面向渔澳且严格右起「望海塔」！
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.66, 0.16), wm.plaqueWanghai);
      plaque.position.set(-rBody * 0.97, curY + tierH * 0.76, 0);
      plaque.rotation.y = -Math.PI * 0.5;
      towerGrp.add(plaque);
    }

    const corbel = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 1.12, rBody * 0.96, 0.34, 8), km.ashlarDark);
    corbel.position.y = curY + tierH + 0.14;
    corbel.rotation.y = Math.PI / 8;
    towerGrp.add(corbel);

    const eaveRoof = createOctagonalCurvedRoofGeometry({
      innerR: tier === 4 ? 0.22 : rBody * 0.72,
      outerR: rBody * 1.52,
      rise: tier === 4 ? 1.55 : 0.92,
      cornerLift: 0.24,
      radialSegs: 5,
    });
    const erm = new THREE.Mesh(eaveRoof, tier === 4 ? km.glazedCeladon : km.bluestone);
    erm.position.y = curY + tierH + 0.28;
    erm.castShadow = true;
    towerGrp.add(erm);

    curY += tierH + 0.56;
    if (tier < 4) {
      const balRing = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 0.92, rBody * 0.92, 0.42, 8, 1, true), km.marbleWarm);
      balRing.position.y = curY + 0.20;
      balRing.rotation.y = Math.PI / 8;
      towerGrp.add(balRing);
    }
  }

  // 3) 塔刹顶「镇海长明赤焰航标大铜盆」与迎风海烟星火
  const brazierY = curY + 1.05;
  const tripodBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 0.62, 0.72, 10), wm.ironDark);
  tripodBowl.position.y = brazierY;
  towerGrp.add(tripodBowl);
  const flameGroup = new THREE.Group();
  flameGroup.position.set(tx, towerGround + brazierY + 0.42, tz);
  dynamicGroup.add(flameGroup);
  for (let f = 0; f < 5; f++) {
    const fa = (f / 5) * TAU;
    const tongue = new THREE.Mesh(new THREE.ConeGeometry(f === 0 ? 0.56 : 0.34, f === 0 ? 1.65 : 1.18, 6), wm.beaconFlame);
    tongue.position.set(f === 0 ? 0 : Math.cos(fa) * 0.32, (f === 0 ? 0.68 : 0.48), f === 0 ? 0 : Math.sin(fa) * 0.32);
    tongue.rotation.z = f === 0 ? 0 : Math.cos(fa) * -0.18;
    flameGroup.add(tongue);
  }
  // 烽火台柔边体积狼烟（WebGPU 原生 FBM 羽化烟柱，彻底告别硬边白球！）
  const BEACON_PUFFS = 14;
  const beaconSmokeBuilt = createVolumetricSmokePlumeSprite(BEACON_PUFFS, { name: 'haimen-beacon-volumetric-smoke' });
  const beaconSmokeAttrs = beaconSmokeBuilt.attributes;
  const beaconSmokeUniforms = beaconSmokeBuilt.material.uniforms;
  const bSmokeCol = new THREE.Color(0xd5dad4);
  for (let p = 0; p < BEACON_PUFFS; p++) {
    beaconSmokeAttrs.aSeed.setX(p, p * 2.37 + 0.7);
    beaconSmokeAttrs.aColor.setXYZ(p, bSmokeCol.r, bSmokeCol.g, bSmokeCol.b);
    beaconSmokeAttrs.aOpacity.setX(p, 0);
    beaconSmokeAttrs.aSize.setX(p, 1.0);
  }
  beaconSmokeAttrs.aSeed.needsUpdate = true;
  beaconSmokeAttrs.aColor.needsUpdate = true;
  dynamicGroup.add(beaconSmokeBuilt.sprite);
  const beaconOriginY = towerGround + brazierY + 1.35;

  // 塔侧石砌「守塔司灯石庐」与凭栏眺海司灯官
  const lodge = new THREE.Group();
  lodge.position.set(6.2, 0.14, -9.8);
  towerGrp.add(lodge);
  const lodgeWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.65, 4.4), wallKitMats.northAshlarBrick);
  lodgeWall.position.y = 1.32;
  lodgeWall.castShadow = true;
  lodge.add(lodgeWall);
  addMullionedWindowOrDoor(lodge, { width: 1.35, height: 1.95, pos: [0, 1.05, 2.24], isDoor: true, bays: 2 });
  const lodgeRoof = getCurvedXuanshanRoofGeometries(6.6, 5.4, 1.18);
  const lrm = new THREE.Mesh(lodgeRoof.tileGeom, km.greyTile);
  lrm.position.y = 2.72;
  lodge.add(lrm);
  colliders.push({
    type: 'box',
    min: [tx + 6.2 - 3.1, towerGround - 0.5, tz - 9.8 - 2.5],
    max: [tx + 6.2 + 3.1, towerGround + 4.2, tz - 9.8 + 2.5],
  });

  const keeper = buildSongFigure({ role: 'official', scale: 1.02, seed: 7949 });
  keeper.position.set(tx - 6.0, towerGround + 1.58, tz + 1.2);
  keeper.rotation.y = -Math.PI * 0.62;
  dynamicGroup.add(keeper);

  // 4) 海岬北坡盘石阶道（(7923, 838) -> (7886, 786) 连续直达入海木栈渔埠石阶口，不留断头路！）
  if (builders?.ribbon) {
    const cliffPts = [
      [7923, 838], [7915, 828], [7907, 818], [7900, 808], [7892, 797], [7886, 786.5],
    ].map(([px, pz]) => {
      groundAt.addPavedZone?.(px - 2.2, px + 2.2, pz - 2.2, pz + 2.2);
      return [px, Math.max(0.85, groundAt(px, pz)) + 0.08, pz];
    });
    builders.ribbon(staticGroup, cliffPts, 2.45, mats.flagstoneRoad ?? wallKitMats.jiangnanBluestonePave);
  }

  // 5) 岬下滨海渔家聚落与晒网渔澳（4 座闽浙沿海防风乱石矮垣瓦屋渔舍 + 晒鱼鲞海带竹架 + 六排高竹渔网场 + 入海长栈渔埠）
  const coveGrp = new THREE.Group();
  coveGrp.name = 'haimen-fishing-net-cove';
  staticGroup.add(coveGrp);

  // 4 座依山面海「海石瓦屋渔家小院」（每户独立按基底最高点定台基，绝不埋入山坡，并设 3D 防穿模碰撞体！）
  const cottageSpecs = [
    [7916, 807, Math.PI + 0.22, 8.6, 5.6, 7971],
    [7901, 813, Math.PI + 0.08, 7.8, 5.2, 7972],
    [7873, 806, Math.PI - 0.16, 8.4, 5.4, 7973],
    [7860, 799, Math.PI - 0.32, 7.6, 5.0, 7974],
  ];
  cottageSpecs.forEach(([cx0, cz0, cyaw, cw, cd, cSeed], cIdx) => {
    let minCotG = Infinity, maxCotG = -Infinity;
    for (const ox of [-cw * 0.6, 0, cw * 0.6]) {
      for (const oz of [-cd * 0.6, 0, cd * 0.6]) {
        const g = groundAt(cx0 + ox, cz0 + oz);
        if (g < minCotG) minCotG = g;
        if (g > maxCotG) maxCotG = g;
      }
    }
    const cg = groundAt(cx0, cz0);
    if (cg < 0.95) return;
    const cotY = maxCotG + 0.24;
    const plinthH = Math.max(2.6, (cotY - minCotG) + 1.8);
    groundAt.addPavedZone?.(cx0 - 7, cx0 + 7, cz0 - 6, cz0 + 6);
    const cot = new THREE.Group();
    cot.position.set(cx0, cotY, cz0);
    cot.rotation.y = cyaw;
    coveGrp.add(cot);
    const ac = Math.abs(Math.cos(cyaw)), as = Math.abs(Math.sin(cyaw));
    const hwCot = (cw * ac + cd * as) * 0.5 + 0.4;
    const hdCot = (cw * as + cd * ac) * 0.5 + 0.4;
    colliders.push({
      type: 'box',
      min: [cx0 - hwCot, minCotG - 0.6, cz0 - hdCot],
      max: [cx0 + hwCot, cotY + 4.3, cz0 + hdCot],
    });

    // 深扎坡地的海石防潮台基 + 前院防海风乱石矮墙
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(cw + 3.2, plinthH, cd + 4.8), wallKitMats.northAshlarBrick);
    basePlinth.position.set(0, -plinthH * 0.5 + 0.04, 1.2);
    basePlinth.receiveShadow = true;
    cot.add(basePlinth);

    for (const sx of [-(cw * 0.5 + 1.3), cw * 0.5 + 1.3]) {
      const yw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.15, 3.8), km.ashlarDark);
      yw.position.set(sx, 0.58, cd * 0.5 + 1.6);
      cot.add(yw);
    }
    for (const side of [-1, 1]) {
      const fyw = new THREE.Mesh(new THREE.BoxGeometry((cw + 2.6 - 2.2) * 0.5, 1.12, 0.36), km.ashlarDark);
      fyw.position.set(side * (1.1 + (cw + 0.4) * 0.25), 0.56, cd * 0.5 + 3.45);
      cot.add(fyw);
      const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.96), km.cedarWarm);
      gateLeaf.position.set(side * 1.02, 0.56, cd * 0.5 + 3.02);
      gateLeaf.rotation.y = side * 0.32;
      cot.add(gateLeaf);
    }
    // 海石砌筑厚墙抗台风正屋 + 压风石青瓦悬山顶
    const body = new THREE.Mesh(new THREE.BoxGeometry(cw, 2.75, cd), wallKitMats.northAshlarBrick);
    body.position.y = 1.38;
    body.castShadow = true;
    body.receiveShadow = true;
    cot.add(body);
    addMullionedWindowOrDoor(cot, { width: 1.55, height: 2.05, pos: [0, 1.06, cd * 0.5 + 0.04], isDoor: true, bays: 2 });
    for (const wxOff of [-cw * 0.30, cw * 0.30]) {
      addMullionedWindowOrDoor(cot, { width: 1.25, height: 1.08, pos: [wxOff, 1.48, cd * 0.5 + 0.04], isDoor: false, bays: 2 });
    }
    const cRoof = getCurvedXuanshanRoofGeometries(cw + 1.3, cd + 1.3, 1.22);
    const crm = new THREE.Mesh(cRoof.tileGeom, km.greyTile);
    crm.position.y = 2.82;
    crm.castShadow = true;
    cot.add(crm);

    // 院前竹竿晾晒咸鱼鲞与海带排架 + 鱼篓
    const rackX = cIdx % 2 === 0 ? -2.2 : 2.2;
    const rackZ = cd * 0.5 + 2.3;
    for (const rx of [-1.1, 1.1]) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.68, 5), km.cedarWarm);
      rp.position.set(rackX + rx, 0.84, rackZ);
      cot.add(rp);
    }
    const rBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 5), km.cedarWarm);
    rBar.rotation.z = Math.PI * 0.5;
    rBar.position.set(rackX, 1.58, rackZ);
    cot.add(rBar);
    for (let f = -3; f <= 3; f++) {
      const driedFish = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 4), f % 2 === 0 ? wm.tentCanvas : wm.mossStone);
      driedFish.position.set(rackX + f * 0.28, 1.30, rackZ);
      cot.add(driedFish);
    }
    addWickerFishTrap(cot, -rackX * 0.9, 0.04, cd * 0.5 + 1.4, 0.5, 0, 0.92, mats);

    if (cIdx < 2) {
      const villager = buildSongFigure({ role: cIdx === 0 ? 'lady' : 'fisherman', hat: cIdx === 1, scale: 0.97, seed: cSeed });
      villager.position.set(cx0 + Math.sin(cyaw) * (cd * 0.5 + 1.8), cg + 0.22, cz0 + Math.cos(cyaw) * (cd * 0.5 + 1.8));
      villager.rotation.y = cyaw;
      villager.userData.baseRotY = cyaw;
      dynamicGroup.add(villager);
    }
  });

  const createDrapedNetGeo = (span, dropH, sag = 0.42) => {
    const nx = 10, ny = 5;
    const pos = [], uv = [], idx = [];
    for (let iy = 0; iy <= ny; iy++) {
      const v = iy / ny;
      for (let ix = 0; ix <= nx; ix++) {
        const u = ix / nx;
        const x = (u - 0.5) * span;
        const catenary = Math.sin(u * Math.PI) * sag * (1 - v * 0.35);
        const y = -v * dropH - catenary;
        const z = Math.sin(u * Math.PI) * (0.18 + v * 0.28);
        pos.push(x, y, z);
        uv.push(u, v);
      }
    }
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iy * (nx + 1) + ix;
        const b = a + 1;
        const c = a + (nx + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const sharedNetGeo = createDrapedNetGeo(5.4, 2.25, 0.38);

  const netRackSpots = [
    [7896, 787, 0.16],
    [7876, 788, -0.18],
    [7898, 796, 0.28],
    [7875, 796, -0.12],
    [7906, 791, -0.22],
    [7886, 799, 0.08],
  ];
  const netMeshes = [];
  const coveFishers = [];
  netRackSpots.forEach(([nx, nz, nyaw], rIdx) => {
    const ng = groundAt(nx, nz);
    if (ng < 0.55) return;
    groundAt.addPavedZone?.(nx - 3.2, nx + 3.2, nz - 2.0, nz + 2.0);
    const rg = new THREE.Group();
    rg.position.set(nx, ng, nz);
    rg.rotation.y = nyaw;
    coveGrp.add(rg);
    for (const sx of [-2.75, 2.75]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.35, 6), km.cedarWarm);
      pole.position.set(sx, 1.62, 0);
      pole.castShadow = true;
      rg.add(pole);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.65, 5), km.cedarWarm);
      brace.position.set(sx, 0.72, -0.46);
      brace.rotation.x = 0.58;
      rg.add(brace);
    }
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 5.8, 6), km.cedarWarm);
    topBar.rotation.z = Math.PI * 0.5;
    topBar.position.y = 3.12;
    rg.add(topBar);
    const netMesh = new THREE.Mesh(sharedNetGeo, wm.fishnetMeshMat);
    netMesh.position.set(nx, ng + 3.08, nz);
    netMesh.rotation.y = nyaw;
    dynamicGroup.add(netMesh);
    netMeshes.push({ mesh: netMesh, baseRotY: nyaw, phase: rIdx * 0.95 });

    if (rIdx % 2 === 0) {
      addWickerFishTrap(rg, -1.6, 0.02, 0.75, 0.4, 0, 0.95, mats);
      addWickerFishTrap(rg, 1.8, 0.02, -0.65, -0.6, 0, 0.88, mats);
    }
    if (rIdx < 3) {
      const fxPos = nx + 0.6, fzPos = nz - 0.85;
      const fisher = buildSongFigure({ role: 'fisherman', hat: rIdx !== 1, scale: 0.98, seed: 7960 + rIdx * 11 });
      fisher.position.set(fxPos, groundAt(fxPos, fzPos) + 0.02, fzPos);
      fisher.rotation.y = nyaw + Math.PI;
      dynamicGroup.add(fisher);
      coveFishers.push({ fig: fisher, baseRotY: nyaw + Math.PI, phase: rIdx * 1.3 });
    }
  });

  // 渔家翻扣修补木渔舟与修船茅草工棚（立于 (7909, 798)）
  {
    const shedX = 7909, shedZ = 798;
    const sg = groundAt(shedX, shedZ);
    if (sg > 0.9) {
      groundAt.addPavedZone?.(shedX - 5, shedX + 4, shedZ - 4, shedZ + 4);
      const shed = new THREE.Group();
      shed.position.set(shedX, sg, shedZ);
      shed.rotation.y = Math.PI - 0.25;
      coveGrp.add(shed);
      for (const sx of [-2.1, 2.1]) {
        for (const sz of [-1.6, 1.6]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 2.45, 6), km.cedarWarm);
          p.position.set(sx, 1.22, sz);
          shed.add(p);
        }
      }
      const shedRoof = getCurvedXuanshanRoofGeometries(5.2, 4.2, 1.05);
      const srm = new THREE.Mesh(shedRoof.tileGeom, mats.thatch ?? km.cedarWarm);
      srm.position.y = 2.45;
      shed.add(srm);
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.68, 3.8, 7, 1, false, 0, Math.PI), km.cedarWarm);
      hull.rotation.z = Math.PI * 0.5;
      hull.position.set(-4.6, 0.62, 1.2);
      shed.add(hull);
    }
  }

  // 入海长栈木渔埠：自金沙滩岸际 (7886, 783) 向北直伸入真实沧海深水，两侧系泊三艘宋式渔舟！
  const pierX = 7886;
  const pierDeckY = 1.48;
  const shoreG = groundAt(pierX, 785.2);
  buildSongSteppedApproach(coveGrp, {
    x: pierX,
    zStart: 783.2,
    yStart: pierDeckY + 0.08,
    zEnd: 786.6,
    yEnd: shoreG + 0.06,
    width: 3.1,
    withSpiritWay: false,
  });
  let seaEndZ = 754;
  for (let zp = 780; zp >= 746; zp -= 3) {
    if (groundAt(pierX, zp) < -0.24) { seaEndZ = zp - 14; break; }
  }
  for (let zp = 782.0; zp >= seaEndZ; zp -= 3.1) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 3.25), km.cedarWarm);
    deck.position.set(pierX, pierDeckY, zp);
    deck.castShadow = true;
    deck.receiveShadow = true;
    coveGrp.add(deck);
    for (const sx of [-1.36, 1.36]) {
      const h = Math.max(1.8, pierDeckY - groundAt(pierX + sx, zp) + 1.15);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h, 6), wfMats.wetMossTimber);
      pile.position.set(pierX + sx, pierDeckY - h * 0.5, zp);
      coveGrp.add(pile);
      if (Math.round((782.0 - zp) / 3.1) % 3 === 0) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.52, 6), km.cypressDark);
        bollard.position.set(pierX + sx, pierDeckY + 0.34, zp);
        coveGrp.add(bollard);
      }
    }
  }
  if (builders?.createBoat && boatMaterials) {
    const coveBoatSpots = [
      [pierX - 3.6, seaEndZ + 4.5, Math.PI * 0.52],
      [pierX + 3.7, seaEndZ + 8.5, -Math.PI * 0.46],
      [pierX - 11.5, seaEndZ + 6.0, 0.32],
    ];
    coveBoatSpots.forEach(([bx, bz, byaw], bIdx) => {
      if (groundAt(bx, bz) < -0.20) {
        const fBoat = builders.createBoat(boatMaterials, { canopy: bIdx !== 1, sail: bIdx === 2, action: 'idle' });
        fBoat.position.set(bx, 0.22, bz);
        fBoat.rotation.y = byaw;
        Object.assign(fBoat.userData, { origin: fBoat.position.clone(), phase: 0.7 + bIdx * 1.1, speed: 0 });
        dynamicGroup.add(fBoat);
        boats?.push(fBoat);
      }
    });
  }

  // 仅对望海石塔内核心筒设碰撞体（始于须弥台基之上，开放西侧登塔石阶与八角观海台！）
  colliders.push({ type: 'box', min: [tx - 6.0, towerGround + 1.6, tz - 6.0], max: [tx + 6.0, towerGround + 24.5, tz + 6.0] });
  return {
    x: tx,
    y: towerGround,
    z: tz,
    update(_dt, t) {
      flameGroup.rotation.y = Math.sin(t * 2.8) * 0.12;
      const flicker = 0.94 + Math.sin(t * 9.5) * 0.08 + Math.cos(t * 14.3) * 0.05;
      flameGroup.scale.set(1.0, flicker, 1.0);
      const wind = getGlobalWindState();
      beaconSmokeUniforms.uTime.value = t;
      const wPush = 1.6 + (wind.strength || 0.25) * 6.5;
      for (let i = 0; i < BEACON_PUFFS; i++) {
        const u = (t * 0.22 + i / BEACON_PUFFS) % 1.0;
        const rise = Math.pow(u, 0.88) * 9.5;
        const curl = 0.22 + u * 0.85;
        const px = tx + (wind.dirX || -0.7) * u * u * wPush + Math.sin(t * 1.1 + i * 1.6) * curl;
        const pz = tz + (wind.dirZ || 0.4) * u * u * wPush + Math.cos(t * 0.9 + i * 1.9) * curl;
        const py = beaconOriginY + rise;
        const birth = THREE.MathUtils.smoothstep(u, 0.0, 0.14);
        const fade = 1.0 - THREE.MathUtils.smoothstep(u, 0.36, 1.0);
        beaconSmokeAttrs.position.setXYZ(i, px, py, pz);
        beaconSmokeAttrs.aOpacity.setX(i, 0.44 * birth * fade * fade);
        beaconSmokeAttrs.aSize.setX(i, THREE.MathUtils.lerp(0.95, 3.4, Math.pow(u, 0.78)));
      }
      beaconSmokeAttrs.position.needsUpdate = true;
      beaconSmokeAttrs.aOpacity.needsUpdate = true;
      beaconSmokeAttrs.aSize.needsUpdate = true;
      keeper.rotation.y = -Math.PI * 0.62 + Math.sin(t * 0.75) * 0.36;
      for (const nm of netMeshes) {
        nm.mesh.rotation.x = Math.sin(t * 2.2 + nm.phase) * 0.09;
        nm.mesh.rotation.y = nm.baseRotY + Math.cos(t * 1.7 + nm.phase) * 0.04;
      }
      for (const cf of coveFishers) {
        cf.fig.rotation.y = cf.baseRotY + Math.sin(t * 1.6 + cf.phase) * 0.24;
        cf.fig.rotation.x = Math.sin(t * 2.8 + cf.phase) * 0.06;
      }
    },
  };
}

export function createSongWuxiaWondersAndCamps({
  root: worldRoot,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders = {},
}) {
  const wm = getWonderMaterials();
  const km = getSongArchKitMaterials();

  const staticGroup = new THREE.Group();
  staticGroup.name = 'wuxia-wonders-and-camps-static';
  worldRoot.add(staticGroup);

  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'wuxia-wonders-and-camps-dynamic';
  worldRoot.add(dynamicGroup);

  const walkZones = [];
  function walkSurfaceYAt(wx, wz) {
    let best = groundAt(wx, wz);
    for (let i = 0; i < walkZones.length; i++) {
      const z = walkZones[i];
      if (wx >= z.minX && wx <= z.maxX && wz >= z.minZ && wz <= z.maxZ) {
        if (z.y > best) best = z.y;
      }
    }
    return best;
  }

  // 1) 三座大城郊外北宋禁厢军营与演武校场（116m × 100m）
  const camps = MILITARY_CAMP_SPECS.map(spec =>
    buildSongMilitaryCamp({
      staticGroup,
      dynamicGroup,
      spec,
      mats,
      groundAt,
      colliders,
      builders,
      walkZones,
      wm,
      km,
    }),
  );

  // 2) 东邪「桃花岛」奇门落英秘岛（336m × 236m，老中青幼四代 1,350+ 株桃海）
  const peachBlossom = buildPeachBlossomIsland({
    staticGroup,
    dynamicGroup,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    boats,
    builders,
    walkZones,
    wm,
    km,
  });

  // 3) 姑苏「燕子坞 · 参合庄 + 听香水榭 + 还施水阁」
  const yanziwu = buildYanziwuCanheManor({
    staticGroup,
    dynamicGroup,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    boats,
    builders,
    walkZones,
    wm,
    km,
  });

  // 4) 幽深古木密林 · 「苍云迷踪密林」
  const mistyForest = buildMistyAncientForest({
    staticGroup,
    dynamicGroup,
    mats,
    groundAt,
    colliders,
    builders,
    wm,
    km,
  });

  // 5) 北宋山林讲学圣地 · 「白鹿松风书院」
  const bailuAcademy = buildBailuAcademy({
    staticGroup,
    dynamicGroup,
    mats,
    groundAt,
    colliders,
    builders,
    walkZones,
    wm,
    km,
  });

  // 6) 海丝航标奇观 · 「望海航标石塔与晒网渔澳」
  const haimenBeacon = buildHaimenBeaconAndFishingCove({
    staticGroup,
    dynamicGroup,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    boats,
    builders,
    wm,
    km,
  });

  // 为所有高台、栈道、廊桥与竹庄庭院的 walkZones 注入物理顶面碰撞板，防止主角踏上高台时穿过台板陷入下方斜坡！
  for (const wz of walkZones) {
    colliders?.push({
      type: 'box',
      min: [wz.minX, wz.y - 1.5, wz.minZ],
      max: [wz.maxX, wz.y, wz.maxZ],
    });
  }

  // 7) 乡野村畔增设「乡绅耕读大户庄院」与「田园地主三进望楼庄园」（先于农田图层注册碰撞包络，零菜地茶园叠压！）
  const ruralManors = [];
  for (const candidates of [
    [[-335, 1018, 0, 9101], [-365, 995, 0, 9101], [-290, 1045, 0, 9101]],
    [[3968, 862, 0, 9202], [3940, 885, 0, 9202], [4012, 835, 0, 9202]],
  ]) {
    for (const [mx, mz, myaw, mseed] of candidates) {
      const m = buildSongGentryManor({
        parent: staticGroup,
        x: mx,
        z: mz,
        yaw: myaw,
        scale: 0.78,
        style: 'townSquire',
        mats,
        groundAt,
        colliders,
        builders,
        seed: mseed,
      });
      if (m) {
        ruralManors.push(m);
        break;
      }
    }
  }
  for (const [eIdx, [anchorX, anchorZ, eseed]] of [
    [2940, 1090, 9301],
    [-3880, 1065, 9402],
    [760, 1085, 9503],
    [-1520, 1055, 9604],
    [1940, 1080, 9705],
    [5240, 1065, 9806],
    [-540, 1090, 9907],
    [3360, 980, 9918],
    [-2360, 1075, 9929],
  ].entries()) {
    let placedEstate = false;
    for (const dzOff of [0, 55, -55, 110, -110]) {
      if (placedEstate) break;
      for (const dxOff of [0, 65, -65, 130, -130]) {
        const est = buildRuralLandlordEstate({
          parent: staticGroup,
          figureParent: dynamicGroup,
          x: anchorX + dxOff,
          z: anchorZ + dzOff,
          yaw: 0,
          scale: 0.84,
          titleVariant: eIdx,
          mats,
          groundAt,
          colliders,
          seed: eseed,
        });
        if (est) {
          ruralManors.push(est);
          placedEstate = true;
          break;
        }
      }
    }
  }

  // 8) 全卷水岸「江南拂水垂柳」批量植栽（锦溪烟雨翠湖与水巷、清溪翠微内湖、姑苏燕子坞、白鹿书院泮池）
  const weepingWillows = buildWorldWeepingWillows({
    dynamicGroup,
    groundAt,
    wm,
  });

  // 将书院/军营/奇观全部台基步坪统一注册到全卷可行走建筑表面注册表
  for (let i = 0; i < walkZones.length; i++) {
    const wz = walkZones[i];
    if (!wz || !(wz.maxX > wz.minX) || !(wz.maxZ > wz.minZ)) continue;
    registerWalkablePlatform(worldRoot, {
      x: (wz.minX + wz.maxX) * 0.5,
      z: (wz.minZ + wz.maxZ) * 0.5,
      width: wz.maxX - wz.minX,
      depth: wz.maxZ - wz.minZ,
      topY: wz.y,
    });
  }
  builders.consolidate?.(staticGroup);

  const placedSites = [
    ...MILITARY_CAMP_SPECS.map(s => ({
      kind: 'militaryCamp',
      name: s.name,
      scrollX: Math.round(worldToScrollX(s.cx)),
      x: s.cx,
      z: s.cz,
    })),
    { kind: 'wuxiaWonder', name: '东邪桃花岛', scrollX: Math.round(worldToScrollX(6020)), x: 6020, z: 640 },
    { kind: 'wuxiaWonder', name: '燕子坞·参合庄', scrollX: Math.round(worldToScrollX(3640)), x: 3640, z: 1085 },
    { kind: 'wuxiaWonder', name: '苍云迷踪密林', scrollX: Math.round(worldToScrollX(-620)), x: -620, z: 1210 },
    { kind: 'academy', name: '白鹿松风书院', scrollX: Math.round(worldToScrollX(1320)), x: 1320, z: 952 },
    { kind: 'lighthouse', name: '望海航标石塔', scrollX: Math.round(worldToScrollX(7932)), x: 7932, z: 844 },
  ];

  // 预计算 dynamicGroup 非实例化动态子项的世界中心坐标，千米外自动隐藏以节省 ~2000+ 远距 Draw Calls
  dynamicGroup.updateWorldMatrix(true, true);
  const cullableDynNodes = [];
  const tmpDynBox = new THREE.Box3();
  const tmpDynCenter = new THREE.Vector3();
  for (const child of dynamicGroup.children) {
    if (!child || child.isInstancedMesh) continue;
    tmpDynBox.setFromObject(child);
    if (tmpDynBox.isEmpty()) continue;
    tmpDynBox.getCenter(tmpDynCenter);
    const radius = tmpDynBox.getSize(new THREE.Vector3()).length() * 0.5;
    // 大型建筑/山岛奇观放宽至 1200m，小件营兵/人物 900m
    const cullDist = Math.max(900, Math.min(1450, 900 + radius * 1.4));
    cullableDynNodes.push({ obj: child, cx: tmpDynCenter.x, cz: tmpDynCenter.z, maxDistSq: cullDist * cullDist });
  }

  let elapsed = 0;
  let warmedOnce = false;
  function update(dt, time, viewerPos = null) {
    const vx = viewerPos?.x ?? (Array.isArray(viewerPos) ? viewerPos[0] : null);
    const vz = viewerPos?.z ?? (Array.isArray(viewerPos) ? viewerPos[2] : null);
    if (Number.isFinite(vx) && Number.isFinite(vz)) {
      for (let i = 0; i < cullableDynNodes.length; i++) {
        const item = cullableDynNodes[i];
        const dx = item.cx - vx;
        const dz = item.cz - vz;
        item.obj.visible = dx * dx + dz * dz <= item.maxDistSq;
      }
    }
    if (!(dt > 0)) return;
    elapsed = Number.isFinite(time) ? time : (elapsed + dt);
    const hasViewer = warmedOnce && Number.isFinite(vx) && Number.isFinite(vz);
    const nearSite = (sx, sz, maxDist = 1150) => !hasViewer || Math.hypot(vx - sx, vz - sz) <= maxDist;
    for (const c of camps) {
      if (nearSite(c.x, c.z, 1150)) c.update(dt, elapsed);
    }
    if (nearSite(10420, 180, 1450)) peachBlossom.update(dt, elapsed);
    if (nearSite(3640, 1085, 1150)) yanziwu.update(dt, elapsed);
    if (nearSite(-620, 1210, 1150)) mistyForest.update(dt, elapsed);
    if (nearSite(1320, 952, 1150)) bailuAcademy.update(dt, elapsed);
    if (nearSite(7932, 844, 1200)) haimenBeacon.update(dt, elapsed);
    warmedOnce = true;
  }

  return {
    staticGroup,
    dynamicGroup,
    walkSurfaceYAt,
    camps,
    peachBlossom,
    yanziwu,
    mistyForest,
    bailuAcademy,
    haimenBeacon,
    weepingWillows,
    ruralManors,
    placedSites,
    dynamicExclusions: [dynamicGroup],
    update,
  };
}
