import * as THREE from 'three/webgpu';
import { buildSongFigure, buildAnimatedSongWalker } from '../song-creatures.js';
import {
  addSongGuardianLionPair,
  addSongDrumStonePair,
  addMullionedWindowOrDoor,
  addDougongBracketRow,
  buildSongSteppedApproach,
  registerWalkablePlatform,
  getCurvedXieshanRoofGeometries,
  addCraggyCliffBoulders,
  getSongArchKitMaterials,
  getSongArchTextures,
} from '../song-architecture-kit.js';
import { getSongCityWallMaterials, addBatteredBrickBlock, buildSongWallParapets } from '../song-city-wall-kit.js';
import { createOctagonalCurvedRoofGeometry } from '../song-pagoda.js';
import { populateOrganicLotusDrifts } from '../waterfront-kit.js';
import { addSongBambooClump } from '../plains-and-basins.js';
import { addOpenCarvedDoors, furnishYamenCourtroom } from '../song-interiors.js';

export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 局部建筑实墙/陈设包围盒 -> 精确世界坐标系 OBB（旋转建筑贴合实墙零穿模；轴对齐建筑保持轻量 AABB！）
export function pushLocalObbCollider(colliders, ox, oz, baseY, yaw, scale, lx, ly0, lz, w, h, d) {
  if (!colliders) return;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const wx = ox + (lx * c + lz * s) * scale;
  const wz = oz + (-lx * s + lz * c) * scale;
  const minY = baseY + ly0 * scale;
  const maxY = baseY + (ly0 + h) * scale;
  if (Math.abs(s) <= 1e-4) {
    const hw = Math.abs(w * 0.5 * scale);
    const hd = Math.abs(d * 0.5 * scale);
    colliders.push({
      type: 'box',
      min: [wx - hw, minY, wz - hd],
      max: [wx + hw, maxY, wz + hd],
    });
    return;
  }
  colliders.push({
    type: 'obb',
    cx: wx,
    cz: wz,
    hx: Math.abs(w * 0.5 * scale),
    hz: Math.abs(d * 0.5 * scale),
    cos: c,
    sin: s,
    minY,
    maxY,
  });
}

export function pushLocalBoxCollider(colliders, ox, oz, baseY, yaw, scale, lx, ly0, lz, w, h, d) {
  return pushLocalObbCollider(colliders, ox, oz, baseY, yaw, scale, lx, ly0, lz, w, h, d);
}

// 纯 Uint8Array DataTexture 生成器（无 DOM Canvas 依赖，Node 单元测试与浏览器 WebGL 100% 通用）
// 全部采用正统北宋【繁体中文】楷书笔意点阵（12×12 高清字模），横匾统一遵循古制【自右向左】书写！
const GLYPH_12X12 = {
  // 酒
  wine: [
    '010011111110',
    '110000101000',
    '000011111110',
    '010010101010',
    '110010101010',
    '000011010110',
    '010010000010',
    '010011111110',
    '110010000010',
    '100010000010',
    '000011111110',
    '000010000010',
  ],
  // 樓（繁體：木 + 婁）
  tower: [
    '010000010000',
    '010001111100',
    '111101010100',
    '010011111110',
    '011001010100',
    '110101111100',
    '010000010000',
    '010000101000',
    '010011111111',
    '010000100100',
    '010000011000',
    '010001100110',
  ],
  // 茶
  tea: [
    '000100001000',
    '111111111111',
    '000100001000',
    '000001100000',
    '000110011000',
    '011000000110',
    '100011110001',
    '000001100000',
    '001111111100',
    '000001100000',
    '001001100100',
    '010001100010',
  ],
  // 堂
  hall: [
    '001001100100',
    '000101101000',
    '011111111110',
    '010000000010',
    '000111111000',
    '000100001000',
    '000111111000',
    '000001100000',
    '001111111100',
    '000001100000',
    '011111111110',
    '111111111111',
  ],
  // 綢（繁體：糹 + 周）
  silk: [
    '001001111110',
    '010001001010',
    '111001111110',
    '001001001010',
    '010001111110',
    '111101000010',
    '001001011010',
    '001001011010',
    '011101011010',
    '101001000010',
    '101101000110',
    '000001000010',
  ],
  // 莊（繁體：艹 + 爿 + 士）
  manor: [
    '000100001000',
    '111111111111',
    '000100001000',
    '010100001000',
    '010100001000',
    '011101111110',
    '000100001000',
    '011100001000',
    '010100001000',
    '010100001000',
    '100101111111',
    '000100000000',
  ],
  // 藥（繁體：艹 + 樂）
  herb: [
    '000100001000',
    '111111111111',
    '001001100100',
    '010010010010',
    '111011110111',
    '010010010010',
    '101011110101',
    '000001100000',
    '011111111110',
    '000011110000',
    '001101101100',
    '110001100011',
  ],
  // 花
  flower: [
    '000100001000',
    '111111111111',
    '000100001000',
    '001000100010',
    '011000100100',
    '101000101000',
    '001000110000',
    '001000100000',
    '001000100001',
    '001000100001',
    '001000111111',
    '001000000000',
  ],
  // 滿（繁體：氵 + 廿 + 兩）
  full: [
    '010001000100',
    '110011111110',
    '000001000100',
    '010000010000',
    '110011111111',
    '000010010001',
    '010010101011',
    '010011010101',
    '110010111011',
    '100010010001',
    '000010010011',
    '000010000001',
  ],
  // 綺（繁體：糹 + 奇）
  brocade: [
    '001000001000',
    '010001111110',
    '111000010100',
    '001000100010',
    '010001111111',
    '111100000010',
    '001001110010',
    '001001010010',
    '011101110010',
    '101000000010',
    '101100000110',
    '000000000010',
  ],
  // 羅（繁體：罒 + 糹 + 隹）
  gauze: [
    '011111111110',
    '010010010010',
    '011111111110',
    '001000100100',
    '010001111110',
    '111010100100',
    '010000111110',
    '111100100100',
    '001000111110',
    '011100100100',
    '101000111111',
    '000000100000',
  ],
  // 戲（繁體：虍豆 + 戈）
  opera: [
    '001000001010',
    '001110001000',
    '011000011111',
    '010111001000',
    '010010001000',
    '010111001010',
    '100101001010',
    '100111000100',
    '000101001100',
    '001010010110',
    '011111100011',
    '000000000001',
  ],
  // 勾
  gou: [
    '000100000000',
    '001111111100',
    '011000000100',
    '100001000100',
    '000010000100',
    '000100000100',
    '001000100100',
    '011111110100',
    '000000110100',
    '000000000100',
    '000000011100',
    '000000001000',
  ],
  // 欄（繁體：木 + 門 + 柬）
  lan: [
    '010011101110',
    '010010101010',
    '111011101110',
    '010010010010',
    '011010111010',
    '110010111010',
    '010010010010',
    '010010111010',
    '010010010010',
    '010010101010',
    '010010000110',
    '010010000010',
  ],
  // 詩（繁體：言 + 寺）
  poetry: [
    '001000001000',
    '111100001000',
    '000000111110',
    '111000001000',
    '000001111111',
    '111000000100',
    '000001111111',
    '111100010100',
    '100100001100',
    '100100000100',
    '111100001100',
    '000000000100',
  ],
  // 禮（繁體：礻 + 豐）
  rite: [
    '010000100100',
    '001001111110',
    '111101011010',
    '001001111110',
    '011000000000',
    '101101111110',
    '001000100100',
    '001000111100',
    '001000100100',
    '001000010100',
    '001001111111',
    '001000000000',
  ],
  // 耕
  plow: [
    '001000010010',
    '011110010010',
    '001000010010',
    '111110111111',
    '001000010010',
    '111110010010',
    '011100111111',
    '011010010010',
    '101000010010',
    '001000100010',
    '001001000010',
    '001000000010',
  ],
  // 讀（繁體：言 + 賣）
  read: [
    '001000001000',
    '111100111110',
    '000000001000',
    '111001111111',
    '000001010101',
    '111001111111',
    '000000111110',
    '111100100010',
    '100100111110',
    '100100100010',
    '111100010100',
    '000001100011',
  ],
  // 第
  house: [
    '001000010000',
    '011110111110',
    '100101001000',
    '000000000000',
    '011111111100',
    '000001000100',
    '011111111100',
    '010001000000',
    '011111111110',
    '000111000010',
    '011001001110',
    '100001000100',
  ],
  // 世
  generation: [
    '000001000000',
    '001001000100',
    '001001000100',
    '111111111111',
    '001001000100',
    '001001000100',
    '001001111100',
    '001000000000',
    '001000000000',
    '001000000000',
    '001111111110',
    '000000000000',
  ],
  // 德
  virtue: [
    '001000010000',
    '010001111110',
    '100000010000',
    '001001111110',
    '011001010110',
    '101001111110',
    '001000000000',
    '001001111110',
    '001000100100',
    '001010100010',
    '001010111100',
    '001000000000',
  ],
  // 鐘（繁體：金 + 童）
  bell: [
    '001000001000',
    '010100111110',
    '101010010100',
    '011101111111',
    '001000111110',
    '111100101010',
    '001000111110',
    '011010001000',
    '101100111110',
    '001000001000',
    '011110111111',
    '100000000000',
  ],
  // 鼓
  drum: [
    '001000000100',
    '111110000100',
    '001000111111',
    '111110000100',
    '011100011110',
    '010100010010',
    '011100001100',
    '010100001100',
    '101010010010',
    '001000100011',
    '111111000001',
    '000000000000',
  ],
  // 文
  wen: [
    '000001100000',
    '000000100000',
    '011111111110',
    '000000000000',
    '000100001000',
    '000010010000',
    '000010010000',
    '000001100000',
    '000011110000',
    '000110011000',
    '011000000110',
    '100000000001',
  ],
  // 廟（繁體：广 + 朝）
  miao: [
    '000001100000',
    '011111111110',
    '010010001110',
    '010111101010',
    '010011001110',
    '010100101010',
    '010111101110',
    '010011001010',
    '010111101010',
    '100010001010',
    '100010010010',
    '000010100110',
  ],
  // 聖（繁體：耳口 + 壬）
  sage: [
    '111111000000',
    '010010011110',
    '011110010010',
    '010010010010',
    '011110011110',
    '111111000000',
    '000010000000',
    '001111111000',
    '000001000000',
    '001111111000',
    '000001000000',
    '111111111110',
  ],
  // 門（繁體：門）
  gate: [
    '111110011111',
    '100010010001',
    '111110011111',
    '100010010001',
    '111110011111',
    '100000000001',
    '100000000001',
    '100000000001',
    '100000000001',
    '100000000001',
    '100000000111',
    '100000000011',
  ],
  // 義（繁體：羊 + 我）
  righteous: [
    '000100001000',
    '011111111110',
    '000001100000',
    '001111111100',
    '000001100000',
    '111111111111',
    '001100010100',
    '111111111110',
    '001000010000',
    '011100001100',
    '101000010110',
    '001001100011',
  ],
  // 路
  way: [
    '011110001000',
    '010010011110',
    '010010100010',
    '011110010100',
    '001000001000',
    '001110010100',
    '010101100011',
    '010100011110',
    '010100010010',
    '011110010010',
    '110000011110',
    '000000000000',
  ],
  // 大
  great: [
    '000001100000',
    '000001100000',
    '000001100000',
    '000001100000',
    '111111111111',
    '000001100000',
    '000011110000',
    '000110011000',
    '001100001100',
    '011000000110',
    '110000000011',
    '100000000001',
  ],
  // 成
  complete: [
    '000000010100',
    '000000010010',
    '011111111111',
    '010000010000',
    '010000010000',
    '011111010010',
    '010001010100',
    '010001001100',
    '010011001100',
    '100010010110',
    '100000100011',
    '000001000001',
  ],
  // 殿
  palace: [
    '011111001110',
    '010001001010',
    '011111001010',
    '010101010011',
    '011111000000',
    '010101011110',
    '011111001010',
    '100101000100',
    '101000101100',
    '010000001010',
    '000000110011',
    '000000000000',
  ],
  // 尊
  revere: [
    '000100001000',
    '011111111110',
    '001001010010',
    '001111111110',
    '001000000010',
    '001111111110',
    '001000000010',
    '000000001000',
    '111111111111',
    '000100001000',
    '000010001000',
    '000000011000',
  ],
  // 經（繁體：糹 + 巠）
  classic: [
    '001001111111',
    '010000010100',
    '111000100100',
    '001001010010',
    '010000001001',
    '111100111110',
    '001000001000',
    '001000001000',
    '011100001000',
    '101000001000',
    '101101111111',
    '000000000000',
  ],
  // 閣（繁體：門 + 各）
  pavilion: [
    '111110011111',
    '100010010001',
    '111110011111',
    '100010010001',
    '100001000001',
    '100011110001',
    '100101010001',
    '100001100001',
    '100110011001',
    '100011110001',
    '100010010111',
    '100011110011',
  ],
  // 東（繁體：東）
  east: [
    '000001100000',
    '001111111100',
    '000001100000',
    '001111111100',
    '001001100100',
    '001111111100',
    '001001100100',
    '001111111100',
    '000011110000',
    '001101101100',
    '110001100011',
    '000001100000',
  ],
  // 西
  west: [
    '000000000000',
    '111111111111',
    '000010010000',
    '011111111110',
    '010010010010',
    '010010010010',
    '010100011110',
    '011000000010',
    '010000000010',
    '010000000010',
    '011111111110',
    '010000000010',
  ],
  // 廡（繁體：广 + 無）
  wing: [
    '000001100000',
    '011111111110',
    '010010000000',
    '010111111110',
    '010010101010',
    '011111111111',
    '010010101010',
    '010111111110',
    '100000000000',
    '100100101001',
    '001000100101',
    '000000000000',
  ],
  // 肅（繁體：肅）
  solemn: [
    '000001100000',
    '011111111100',
    '000001100100',
    '111111111111',
    '011111111100',
    '010001100000',
    '010101101010',
    '010111111010',
    '010101101010',
    '010001100010',
    '100001100010',
    '000001100000',
  ],
  // 靜（繁體：青 + 爭）
  quiet: [
    '001000001111',
    '011110010000',
    '001000010101',
    '111111001010',
    '011110011110',
    '010010111111',
    '011110001010',
    '010010011110',
    '011110001000',
    '010010001000',
    '010110011000',
    '010000001000',
  ],
  // 迴（繁體：辶 + 回）
  turn: [
    '010011111110',
    '001010000010',
    '000010111010',
    '111010101010',
    '001010101010',
    '010010111010',
    '001010000010',
    '001011111110',
    '001000000000',
    '010100000000',
    '100011111111',
    '000000000000',
  ],
  // 避
  avoid: [
    '010011100100',
    '001010101111',
    '000011100101',
    '110010001111',
    '010010110010',
    '010010111111',
    '010100110010',
    '010100000010',
    '010000000010',
    '011000000010',
    '100111111111',
    '000000000000',
  ],
  // 府
  prefecture: [
    '000001100000',
    '011111111110',
    '010000000000',
    '010010000100',
    '010110000100',
    '011010111111',
    '010010000100',
    '010010010100',
    '100010001100',
    '100010000100',
    '000010001100',
    '000010000100',
  ],
  // 衙
  yamen: [
    '001011110000',
    '010000100111',
    '100011110000',
    '001001010000',
    '011011111111',
    '101000000010',
    '001011110010',
    '001010010010',
    '001010010010',
    '001011110010',
    '001000000110',
    '001000000010',
  ],
  // 儀（繁體：亻 + 義）
  ceremony: [
    '001001000100',
    '011011111110',
    '010000010000',
    '110001111100',
    '010000010000',
    '010011111111',
    '010001000100',
    '010011111110',
    '010001000100',
    '010011100010',
    '010001001011',
    '010001010001',
  ],
  // 明
  bright: [
    '000000111110',
    '011110100010',
    '010010100010',
    '010010111110',
    '011110100010',
    '010010100010',
    '010010111110',
    '010010100010',
    '011110100010',
    '000000100010',
    '000001000110',
    '000010000010',
  ],
  // 鏡（繁體：金 + 竟）
  mirror: [
    '001000001000',
    '010100111110',
    '101010010010',
    '011101111111',
    '001000111110',
    '111100100010',
    '001000111110',
    '011010100010',
    '101100111110',
    '001000010100',
    '011110100101',
    '100001000111',
  ],
  // 高
  high: [
    '000001100000',
    '111111111111',
    '000000000000',
    '000111111000',
    '000100001000',
    '000111111000',
    '011111111110',
    '010000000010',
    '010011110010',
    '010010010010',
    '010011110110',
    '010000000010',
  ],
  // 懸（繁體：縣 + 心）
  hang: [
    '011110000110',
    '010010111000',
    '011110001000',
    '010010011100',
    '011110111110',
    '111111001010',
    '001000010100',
    '010100100010',
    '000001000000',
    '010010001010',
    '100100000001',
    '000111111100',
  ],
  // 清
  clear: [
    '010000011000',
    '110001111110',
    '000000011000',
    '010001111110',
    '110011111111',
    '000000000000',
    '010001111110',
    '010001000010',
    '110001111110',
    '100001000010',
    '000001111110',
    '000001000110',
  ],
  // 風（繁體：風）
  wind: [
    '011111111100',
    '010000000100',
    '010011110100',
    '010001100100',
    '010011110100',
    '010010110100',
    '010011110100',
    '010001100100',
    '010001110101',
    '100111111011',
    '100000001011',
    '000000000001',
  ],
  // 煙（繁體：火 + 垔）
  mist: [
    '001001111111',
    '001000010100',
    '101010111110',
    '101100101010',
    '001000101010',
    '001000111110',
    '011000001000',
    '010100001000',
    '010100111110',
    '100000001000',
    '100001111111',
    '000000000000',
  ],
  // 雨
  rain: [
    '000000000000',
    '111111111111',
    '000001100000',
    '011111111110',
    '010001100010',
    '010101101010',
    '010011100110',
    '010001100010',
    '010101101010',
    '010011100110',
    '010001100110',
    '010000000010',
  ],
  // 翠
  emerald: [
    '111110111110',
    '001010001010',
    '010010010010',
    '000110000110',
    '000001100000',
    '011111111110',
    '001000001000',
    '010100010100',
    '000001100000',
    '111111111111',
    '000001100000',
    '000001100000',
  ],
  // 微
  subtle: [
    '001001000100',
    '010010100100',
    '100011100111',
    '001000001010',
    '011011101010',
    '101001000100',
    '001011100100',
    '001010100110',
    '001010101010',
    '001010110001',
    '001100100000',
    '001000000000',
  ],
  // 水
  water: [
    '000001100000',
    '000001100000',
    '000001100010',
    '111101100110',
    '000101101100',
    '000101111000',
    '001001110000',
    '001001111000',
    '010001101100',
    '100001100110',
    '000011100011',
    '000001000000',
  ],
  // 榭
  watersidePavilion: [
    '010001000010',
    '010011110010',
    '111010010010',
    '010011110111',
    '011010010010',
    '110011110010',
    '010010011010',
    '010111110110',
    '010000100010',
    '010001000010',
    '010010110110',
    '010000000010',
  ],
  // 醉
  drunk: [
    '111110001000',
    '010100111110',
    '111110010010',
    '101010101101',
    '110110000000',
    '100010001000',
    '111110001000',
    '100010111111',
    '100010001000',
    '100010001000',
    '111110001000',
    '000000001000',
  ],
  // 月
  moon: [
    '001111111100',
    '001000000100',
    '001000000100',
    '001111111100',
    '001000000100',
    '001000000100',
    '001111111100',
    '001000000100',
    '001000000100',
    '011000000100',
    '010000011100',
    '100000001000',
  ],
  // 亭
  kiosk: [
    '000001100000',
    '111111111111',
    '000000000000',
    '000111111000',
    '000100001000',
    '000111111000',
    '011111111110',
    '010000000010',
    '001111111100',
    '000001100000',
    '000011100000',
    '000001000000',
  ],
  // 尚
  shang: [
    '001001100100', '000101101000', '011111111110', '010000000010',
    '010011110010', '010010010010', '010011110010', '010000000010',
    '010011110010', '010010010010', '010011110110', '010000000010',
  ],
  // 書（繁體）
  shu: [
    '000001100000', '001111111100', '000001100100', '111111111111',
    '001111111100', '000001100000', '011111111110', '000000000000',
    '001111111100', '001000000100', '001111111100', '001000000100',
  ],
  // 太
  tai: [
    '000001100000', '000001100000', '000001100000', '111111111111',
    '000001100000', '000011110000', '000110011000', '001100001100',
    '011001100110', '110000110011', '100000000001', '000000000000',
  ],
  // 師（繁體）
  shi: [
    '001000000000', '011110111111', '010010001100', '011110111110',
    '010000101101', '011110101101', '010010101101', '011110101101',
    '010000101101', '010000001100', '010000001100', '010000001100',
  ],
  // 翰
  han: [
    '001000001000', '111110010100', '010100100010', '011101111111',
    '010100110110', '111110101010', '001000110110', '011100101010',
    '001000110110', '001000100010', '001000100110', '001000100010',
  ],
  // 林
  lin: [
    '001000001000', '001000001000', '111110111111', '001000001000',
    '011100011100', '011010101100', '101010101010', '001000001001',
    '001000001000', '001000001000', '001000001000', '000000000000',
  ],
  // 漱
  shuWater: [
    '010000100100', '110011110100', '000010101111', '010011111001',
    '110000100110', '000001110110', '010010101100', '010000101010',
    '110001010010', '100010001001', '000000010001', '000000100000',
  ],
  // 玉
  yu: [
    '011111111110', '000001100000', '000001100000', '000001100000',
    '001111111100', '000001100000', '000001100000', '000001100100',
    '000001100010', '111111111111', '000000000000', '000000000000',
  ],
  // 聽（繁體）
  ting: [
    '111110001000', '010100111110', '011100001000', '010100111110',
    '011100101010', '111110111110', '001010000100', '011100101010',
    '010100100101', '011100100001', '000100011110', '000000000000',
  ],
  // 望
  wang: [
    '001000011110', '111110010010', '010000011110', '010000010010',
    '011110111110', '000000000000', '011111111110', '000001100000',
    '001111111100', '000001100000', '111111111111', '000000000000',
  ],
  // 春
  chun: [
    '000001100000', '011111111110', '000001100000', '001111111100',
    '000011110000', '111111111111', '001100001100', '010111111010',
    '100100001001', '000111111000', '000100001000', '000111111000',
  ],
  // 藏
  cang: [
    '000100001000', '111111111111', '000100001010', '011111111100',
    '010101110100', '110101010100', '010101110110', '010101011010',
    '010101110100', '100100001010', '100111110011', '000000000001',
  ],
  // 豐（繁體）
  feng: [
    '001001100100', '011111111110', '010101101010', '011111111110',
    '010101101010', '011111111110', '000000000000', '111111111111',
    '001111111100', '001000000100', '001111111100', '111111111111',
  ],
  // 稔
  ren: [
    '011100001000', '001000010100', '111110100010', '001001011101',
    '011100001000', '101010111110', '001000000100', '001000101010',
    '001001010001', '001001010001', '001000011110', '000000000000',
  ],
  // 員（繁體）
  yuan: [
    '001111111100', '001000000100', '001111111100', '000000000000',
    '001111111100', '001000000100', '001111111100', '001000000100',
    '001111111100', '000110011000', '011000000110', '100000000001',
  ],
  // 外
  wai: [
    '001000010000', '001000010000', '011110010000', '010010011000',
    '101010010100', '000110010010', '000100010001', '001000010000',
    '010000010000', '100000010000', '000000010000', '000000010000',
  ],
  // 聚
  ju: [
    '111111010010', '010010011110', '011110010100', '010010001000',
    '111111010110', '000010000000', '001111111000', '010011010100',
    '100101100010', '011001010100', '100101001001', '001001000110',
  ],
  // 瑞
  rui: [
    '111100010000', '011001010100', '011001111100', '011000000000',
    '111101111110', '011000010000', '011001111111', '011001010101',
    '011101010101', '110001010101', '000001010111', '000001000001',
  ],
  // 倉（繁體）
  cangGranary: [
    '000001100000', '000110011000', '011001100110', '100111111001',
    '001000000100', '001111111100', '001000000100', '001111111100',
    '001000000000', '010011111100', '010010000100', '100011111100',
  ],
  // 賬（繁體）
  zhang: [
    '011110011111', '010010010000', '011110011110', '010010010000',
    '011110011110', '010010111111', '011110010100', '001010010010',
    '010001010100', '100001011010', '000000010001', '000000110000',
  ],
  // 房
  fang: [
    '000001100000', '011111111110', '010000000010', '011111111110',
    '010000100000', '010111111111', '010001000000', '010001111100',
    '010010000100', '100010000100', '100100011100', '001000001000',
  ],
  // 知
  zhi: [
    '010000000000', '011111011110', '100100010010', '000100010010',
    '111111010010', '000100010010', '001110010010', '001011010010',
    '010001010010', '010000011110', '100000010010', '000000000000',
  ],
  // 州
  zhou: [
    '000100010001', '000100010001', '000100010001', '010101010101',
    '010101010101', '100100010001', '000100010001', '000100010001',
    '001000010001', '001000010001', '010000010001', '100000000001',
  ],
  // 宣
  xuan: [
    '000001100000', '011111111110', '010000000010', '001111111100',
    '000000000000', '001111111100', '001000000100', '001111111100',
    '001000000100', '001111111100', '000000000000', '111111111111',
  ],
  // 化
  hua: [
    '001000010000', '001000010000', '011000010010', '011000010100',
    '101000011000', '001000110000', '001001010000', '001000010000',
    '001000010001', '001000010001', '001000001111', '000000000000',
  ],
  // 架
  jia: [
    '001000011110', '111110010010', '001010010010', '010010011110',
    '100110000000', '000001100000', '111111111111', '000011110000',
    '000101101000', '001001100100', '010001100010', '100001100001',
  ],
};

function stampGlyph(data, texW, texH, glyphRows, boxX, boxY, boxW, boxH, rgb) {
  if (!glyphRows || !glyphRows.length) return;
  const rowsN = glyphRows.length;
  const colsN = glyphRows[0].length;
  for (let py = 0; py < boxH; py++) {
    const gy = Math.min(rowsN - 1, Math.floor((py / Math.max(1, boxH)) * rowsN));
    const row = glyphRows[gy];
    for (let px = 0; px < boxW; px++) {
      const gx = Math.min(colsN - 1, Math.floor((px / Math.max(1, boxW)) * colsN));
      if (row[gx] !== '1') continue;
      const tx = boxX + px;
      const ty = texH - 1 - (boxY + py); // DataTexture 行序自底向上，翻转 Y 令字迹正立
      if (tx < 0 || tx >= texW || ty < 0 || ty >= texH) continue;
      const idx = (ty * texW + tx) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = 255;
    }
  }
}

const GLYPH_KEY_TO_CHAR = {
  wine: '酒', tower: '樓', tea: '茶', hall: '堂', silk: '綢', manor: '莊',
  herb: '藥', flower: '花', full: '滿', brocade: '綺', gauze: '羅', opera: '戲',
  gou: '勾', lan: '欄', poetry: '詩', rite: '禮', plow: '耕', read: '讀',
  house: '第', generation: '世', virtue: '德', bell: '鐘', drum: '鼓',
  wen: '文', miao: '廟', sage: '聖', gate: '門', righteous: '義', way: '路',
  great: '大', complete: '成', palace: '殿', revere: '尊', classic: '經',
  pavilion: '閣', east: '東', west: '西', wing: '廡', solemn: '肅', quiet: '靜',
  turn: '迴', avoid: '避', prefecture: '府', yamen: '衙', ceremony: '儀',
  bright: '明', mirror: '鏡', high: '高', hang: '懸', clear: '清', wind: '風',
  mist: '煙', rain: '雨', emerald: '翠', subtle: '微', water: '水',
  watersidePavilion: '榭', drunk: '醉', moon: '月', kiosk: '亭', shang: '尚',
  shu: '書', tai: '太', shi: '師', han: '翰', lin: '林', shuWater: '漱',
  yu: '玉', ting: '聽', wang: '望', chun: '春', cang: '藏', feng: '豐',
  ren: '稔', yuan: '員', wai: '外', ju: '聚', rui: '瑞', cangGranary: '倉',
  zhang: '賬', fang: '房', zhi: '知', zhou: '州', xuan: '宣', hua: '化', jia: '架',
};

function rgbCss(rgb) {
  return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
}

function createSongBannerTexture({ bgRgb, borderRgb, inkRgb, glyphKey, accentRgb = borderRgb }) {
  if (typeof document !== 'undefined') {
    const cw = 128, ch = 256;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = rgbCss(bgRgb);
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = 'rgba(255,250,235,0.045)';
      ctx.lineWidth = 1;
      for (let y = 4; y < ch; y += 6) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke();
      }
      ctx.fillStyle = rgbCss(borderRgb);
      ctx.fillRect(0, 0, cw, 34);
      ctx.strokeStyle = rgbCss(borderRgb);
      ctx.lineWidth = 9;
      ctx.strokeRect(5, 5, cw - 10, ch - 10);
      ctx.strokeStyle = rgbCss(accentRgb);
      ctx.lineWidth = 3;
      ctx.strokeRect(13, 13, cw - 26, ch - 26);
      ctx.beginPath();
      ctx.arc(cw * 0.5, ch * 0.52, 42, 0, Math.PI * 2);
      ctx.strokeStyle = rgbCss(accentRgb);
      ctx.lineWidth = 4;
      ctx.stroke();
      const chStr = GLYPH_KEY_TO_CHAR[glyphKey] || '酒';
      ctx.font = '700 62px "STKaiti", "KaiTi", "Songti SC", "Noto Serif SC", "SimSun", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillText(chStr, cw * 0.5 + 1.5, ch * 0.53 + 2);
      ctx.fillStyle = rgbCss(inkRgb);
      ctx.fillText(chStr, cw * 0.5, ch * 0.53);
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
  const w = 52, h = 116;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = ((h - 1 - y) * w + x) * 4;
      const weave = ((x + y) % 3 === 0) ? -7 : ((x * 3 + y) % 5 === 0 ? 5 : 0);
      const onOuterBorder = x < 4 || x >= w - 4 || y < 5 || y >= h - 10;
      const onInnerTrim = (x === 6 || x === w - 7 || y === 8 || y === h - 14) && !onOuterBorder;
      const onTopHeader = y < 16;
      const c = onOuterBorder || onTopHeader ? borderRgb : (onInnerTrim ? accentRgb : bgRgb);
      data[idx] = clamp(c[0] + weave, 0, 255);
      data[idx + 1] = clamp(c[1] + weave, 0, 255);
      data[idx + 2] = clamp(c[2] + weave, 0, 255);
      data[idx + 3] = 255;
    }
  }
  // 中央圆形团窠衬底 + 醒目大字繁体楷书印章
  const cx = w * 0.5, cy = h * 0.49, rad = 17.0;
  for (let y = 22; y < 90; y++) {
    for (let x = 6; x < w - 6; x++) {
      const d = Math.hypot(x - cx, (y - cy) * 0.88);
      if (Math.abs(d - rad) < 1.6) {
        const idx = ((h - 1 - y) * w + x) * 4;
        data[idx] = accentRgb[0];
        data[idx + 1] = accentRgb[1];
        data[idx + 2] = accentRgb[2];
      }
    }
  }
  stampGlyph(data, w, h, GLYPH_12X12[glyphKey], 12, 37, 28, 38, inkRgb);
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// 北宋匾额生成器：
// 1) 竖招（vertical=true）：自上而下排列繁体汉字；
// 2) 横匾（vertical=false）：严格遵循古建正统【自右向左】顺序（Three.js BoxGeometry 前后大面 u=1 在观者右侧，u=0 在观者左侧，故将字符数组反转排入左->右槽位，观者正面与背面仰视均为自右向左！）
export function createSongPlaqueTexture({ bgRgb = [28, 21, 18], borderRgb = [214, 168, 66], glyphs = ['wine', 'tower'], vertical = false }) {
  if (typeof document !== 'undefined') {
    const n = Math.max(1, glyphs.length);
    const cw = vertical ? 128 : 256;
    const ch = vertical ? 256 : 128;
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0, rgbCss(bgRgb));
      grad.addColorStop(1, `rgb(${Math.max(0, bgRgb[0] - 10)},${Math.max(0, bgRgb[1] - 10)},${Math.max(0, bgRgb[2] - 10)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = rgbCss(borderRgb);
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, cw - 10, ch - 10);
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, cw - 24, ch - 24);
      const ordered = vertical ? glyphs : [...glyphs].reverse();
      const fontSize = vertical ? Math.min(60, Math.floor((ch - 36) / n)) : Math.min(64, Math.floor(((cw - 36) / n) * 0.90));
      ctx.font = `700 ${fontSize}px "STKaiti", "KaiTi", "Songti SC", "Noto Serif SC", "SimSun", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ordered.forEach((gk, idx) => {
        const chStr = GLYPH_KEY_TO_CHAR[gk] || (typeof gk === 'string' && gk.length === 1 ? gk : '');
        if (!chStr) return;
        const px = vertical ? cw * 0.5 : (18 + ((idx + 0.5) / n) * (cw - 36));
        const py = vertical ? (18 + ((idx + 0.5) / n) * (ch - 36)) : ch * 0.52;
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        ctx.fillText(chStr, px + 2, py + 2.5);
        ctx.fillStyle = rgbCss(borderRgb);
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
  const w = vertical ? 48 : 160;
  const h = vertical ? 136 : 52;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = ((h - 1 - y) * w + x) * 4;
      const grain = ((x * 5 + y * 3) % 7 === 0) ? 4 : 0;
      const isEdge = x < 3 || x >= w - 3 || y < 3 || y >= h - 3;
      const isInner = !isEdge && (x === 5 || x === w - 6 || y === 5 || y === h - 6);
      const c = isEdge || isInner ? borderRgb : bgRgb;
      data[idx] = clamp(c[0] + grain, 0, 255);
      data[idx + 1] = clamp(c[1] + grain, 0, 255);
      data[idx + 2] = clamp(c[2] + grain, 0, 255);
      data[idx + 3] = 255;
    }
  }
  const n = glyphs.length;
  if (vertical) {
    const slotH = Math.floor((h - 20) / Math.max(1, n));
    glyphs.forEach((gk, i) => {
      const gh = Math.min(32, slotH - 4);
      const gy = 10 + i * slotH + Math.floor((slotH - gh) * 0.5);
      stampGlyph(data, w, h, GLYPH_12X12[gk], 10, gy, 28, gh, borderRgb);
    });
  } else {
    const ordered = [...glyphs].reverse(); // 横匾自右向左！
    const slotW = Math.floor((w - 24) / Math.max(1, n));
    ordered.forEach((gk, i) => {
      const gw = Math.min(32, slotW - 6);
      const gx = 12 + i * slotW + Math.floor((slotW - gw) * 0.5);
      stampGlyph(data, w, h, GLYPH_12X12[gk], gx, 10, gw, 32, borderRgb);
    });
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function makePlaqueBoxMat(faceMat, frameMat) {
  return [frameMat, frameMat, frameMat, frameMat, faceMat, faceMat];
}

let sharedCityLandmarkMats = null;
export function getSongCityLandmarkMaterials() {
  if (sharedCityLandmarkMats) return sharedCityLandmarkMats;
  const tex = getSongArchTextures();
  const bannerWineTex = createSongBannerTexture({ bgRgb: [228, 178, 86], borderRgb: [162, 42, 32], inkRgb: [42, 22, 16], glyphKey: 'wine', accentRgb: [196, 62, 42] });
  const bannerTeaTex = createSongBannerTexture({ bgRgb: [212, 224, 198], borderRgb: [56, 98, 86], inkRgb: [36, 58, 48], glyphKey: 'tea', accentRgb: [92, 134, 108] });
  const bannerSilkTex = createSongBannerTexture({ bgRgb: [52, 82, 116], borderRgb: [212, 166, 68], inkRgb: [242, 212, 132], glyphKey: 'silk', accentRgb: [228, 184, 88] });
  const bannerHerbTex = createSongBannerTexture({ bgRgb: [232, 220, 192], borderRgb: [132, 68, 38], inkRgb: [54, 34, 22], glyphKey: 'herb', accentRgb: [176, 96, 48] });
  const bannerCourtesanTex = createSongBannerTexture({ bgRgb: [186, 52, 78], borderRgb: [236, 192, 92], inkRgb: [255, 236, 182], glyphKey: 'flower', accentRgb: [244, 168, 184] });
  const bannerOperaTex = createSongBannerTexture({ bgRgb: [178, 56, 38], borderRgb: [46, 78, 108], inkRgb: [246, 222, 152], glyphKey: 'opera', accentRgb: [226, 178, 68] });

  // 商铺正统繁体自右向左横匾：酒樓、茶堂、綢莊、藥堂
  const plaqueWineTex = createSongPlaqueTexture({ bgRgb: [26, 20, 18], borderRgb: [224, 178, 72], glyphs: ['wine', 'tower'] });
  const plaqueTeaTex = createSongPlaqueTexture({ bgRgb: [24, 32, 28], borderRgb: [222, 182, 82], glyphs: ['tea', 'hall'] });
  const plaqueSilkTex = createSongPlaqueTexture({ bgRgb: [32, 22, 20], borderRgb: [228, 184, 78], glyphs: ['silk', 'manor'] });
  const plaqueHerbTex = createSongPlaqueTexture({ bgRgb: [30, 24, 18], borderRgb: [218, 174, 72], glyphs: ['herb', 'hall'] });
  const plaqueVerticalTex = createSongPlaqueTexture({ bgRgb: [242, 232, 208], borderRgb: [42, 26, 18], glyphs: ['wine', 'tea', 'silk'], vertical: true });
  // 青楼彩馆：花滿樓（横匾）+ 綺羅樓（竖招）；瓦舍勾栏：勾欄樓（横匾）
  const plaqueCourtesanTex = createSongPlaqueTexture({ bgRgb: [112, 24, 38], borderRgb: [242, 198, 96], glyphs: ['flower', 'full', 'tower'] });
  const plaqueCourtesanVertTex = createSongPlaqueTexture({ bgRgb: [112, 24, 38], borderRgb: [242, 198, 96], glyphs: ['brocade', 'gauze', 'tower'], vertical: true });
  const plaqueOperaTex = createSongPlaqueTexture({ bgRgb: [98, 28, 22], borderRgb: [236, 190, 84], glyphs: ['gou', 'lan', 'tower'] });
  // 大户人家门第：詩禮第、耕讀第、世德堂
  const plaqueGentryUrbanTex = createSongPlaqueTexture({ bgRgb: [24, 20, 18], borderRgb: [232, 188, 78], glyphs: ['poetry', 'rite', 'house'] });
  const plaqueGentryTownTex = createSongPlaqueTexture({ bgRgb: [36, 24, 18], borderRgb: [226, 180, 74], glyphs: ['plow', 'read', 'house'] });
  const plaqueGentryHallTex = createSongPlaqueTexture({ bgRgb: [26, 20, 18], borderRgb: [236, 192, 82], glyphs: ['generation', 'virtue', 'hall'] });
  // 钟鼓楼：鐘樓、鼓樓
  const plaqueBellTowerTex = createSongPlaqueTexture({ bgRgb: [26, 22, 18], borderRgb: [238, 194, 82], glyphs: ['bell', 'tower'] });
  const plaqueDrumTowerTex = createSongPlaqueTexture({ bgRgb: [26, 22, 18], borderRgb: [238, 194, 82], glyphs: ['drum', 'tower'] });
  // 文庙学宫全套正统繁体横匾：文廟、禮門、義路、聖門、大成門、東廡、西廡、大成殿、尊經閣
  const plaqueWenmiaoTex = createSongPlaqueTexture({ bgRgb: [96, 24, 20], borderRgb: [240, 198, 86], glyphs: ['wen', 'miao'] });
  const plaqueLiMenTex = createSongPlaqueTexture({ bgRgb: [30, 22, 18], borderRgb: [232, 188, 78], glyphs: ['rite', 'gate'] });
  const plaqueYiLuTex = createSongPlaqueTexture({ bgRgb: [30, 22, 18], borderRgb: [232, 188, 78], glyphs: ['righteous', 'way'] });
  const plaqueShengMenTex = createSongPlaqueTexture({ bgRgb: [236, 232, 220], borderRgb: [132, 34, 26], glyphs: ['sage', 'gate'] });
  const plaqueDachengMenTex = createSongPlaqueTexture({ bgRgb: [92, 22, 18], borderRgb: [240, 196, 84], glyphs: ['great', 'complete', 'gate'] });
  const plaqueDongWuTex = createSongPlaqueTexture({ bgRgb: [28, 22, 18], borderRgb: [228, 184, 76], glyphs: ['east', 'wing'] });
  const plaqueXiWuTex = createSongPlaqueTexture({ bgRgb: [28, 22, 18], borderRgb: [228, 184, 76], glyphs: ['west', 'wing'] });
  const plaqueDachengDianTex = createSongPlaqueTexture({ bgRgb: [98, 22, 18], borderRgb: [246, 204, 88], glyphs: ['great', 'complete', 'palace'] });
  const plaqueZunjingGeTex = createSongPlaqueTexture({ bgRgb: [24, 30, 34], borderRgb: [236, 192, 82], glyphs: ['revere', 'classic', 'pavilion'] });
  // 州县官衙全套正统繁体牌匾：肅靜、迴避、府衙、儀門、明鏡高懸、清風樓、東堂/西堂、戒石竖碑
  const plaqueYamenSignATex = createSongPlaqueTexture({ bgRgb: [152, 34, 26], borderRgb: [236, 192, 78], glyphs: ['solemn', 'quiet'], vertical: true });
  const plaqueYamenSignBTex = createSongPlaqueTexture({ bgRgb: [152, 34, 26], borderRgb: [236, 192, 78], glyphs: ['turn', 'avoid'], vertical: true });
  const plaqueYamenGateTex = createSongPlaqueTexture({ bgRgb: [24, 20, 18], borderRgb: [238, 194, 82], glyphs: ['prefecture', 'yamen'] });
  const plaqueYiMenTex = createSongPlaqueTexture({ bgRgb: [88, 24, 20], borderRgb: [236, 190, 80], glyphs: ['ceremony', 'gate'] });
  const plaqueMingjingTex = createSongPlaqueTexture({ bgRgb: [96, 22, 18], borderRgb: [246, 204, 88], glyphs: ['bright', 'mirror', 'high', 'hang'] });
  const plaqueQingfengTex = createSongPlaqueTexture({ bgRgb: [26, 30, 32], borderRgb: [232, 188, 80], glyphs: ['clear', 'wind', 'tower'] });
  const plaqueYamenEastTex = createSongPlaqueTexture({ bgRgb: [28, 22, 18], borderRgb: [224, 180, 74], glyphs: ['east', 'hall'] });
  const plaqueYamenWestTex = createSongPlaqueTexture({ bgRgb: [28, 22, 18], borderRgb: [224, 180, 74], glyphs: ['west', 'hall'] });
  const plaqueJieshiSteleTex = createSongPlaqueTexture({ bgRgb: [232, 228, 216], borderRgb: [46, 42, 38], glyphs: ['clear', 'wind', 'bright', 'mirror'], vertical: true });
  // 江南与县城内湖楼阁水榭专享繁体横匾：煙雨閣、醉月亭、煙雨水榭、翠微閣、翠微水榭
  const plaqueYanyuPavilionTex = createSongPlaqueTexture({ bgRgb: [24, 34, 34], borderRgb: [238, 196, 86], glyphs: ['mist', 'rain', 'pavilion'] });
  const plaqueZuiyueKioskTex = createSongPlaqueTexture({ bgRgb: [28, 24, 22], borderRgb: [236, 192, 82], glyphs: ['drunk', 'moon', 'kiosk'] });
  const plaqueYanyuXieTex = createSongPlaqueTexture({ bgRgb: [26, 36, 34], borderRgb: [236, 194, 84], glyphs: ['mist', 'rain', 'water', 'watersidePavilion'] });
  const plaqueCuiweiPavilionTex = createSongPlaqueTexture({ bgRgb: [24, 34, 30], borderRgb: [238, 196, 86], glyphs: ['emerald', 'subtle', 'pavilion'] });
  const plaqueCuiweiXieTex = createSongPlaqueTexture({ bgRgb: [26, 36, 32], borderRgb: [236, 194, 84], glyphs: ['emerald', 'subtle', 'water', 'watersidePavilion'] });
  // 城内达官显贵府邸 & 城外地主老财庄园 & 知州牙城子城全套繁体右起横匾
  const plaqueShangshuTex = createSongPlaqueTexture({ bgRgb: [92, 20, 18], borderRgb: [246, 204, 88], glyphs: ['shang', 'shu', 'house'] });
  const plaqueTaishiTex = createSongPlaqueTexture({ bgRgb: [88, 18, 22], borderRgb: [246, 204, 88], glyphs: ['tai', 'shi', 'house'] });
  const plaqueHanlinTex = createSongPlaqueTexture({ bgRgb: [22, 32, 36], borderRgb: [242, 198, 86], glyphs: ['han', 'lin', 'house'] });
  const plaqueShuyuTex = createSongPlaqueTexture({ bgRgb: [24, 34, 32], borderRgb: [236, 194, 84], glyphs: ['shuWater', 'yu', 'kiosk'] });
  const plaqueTingyuXieTex = createSongPlaqueTexture({ bgRgb: [24, 36, 34], borderRgb: [236, 194, 84], glyphs: ['ting', 'rain', 'watersidePavilion'] });
  const plaqueWangchunGeTex = createSongPlaqueTexture({ bgRgb: [30, 22, 24], borderRgb: [242, 198, 88], glyphs: ['wang', 'chun', 'pavilion'] });
  const plaqueCangshuLouTex = createSongPlaqueTexture({ bgRgb: [26, 22, 18], borderRgb: [236, 192, 82], glyphs: ['cang', 'shu', 'tower'] });
  const plaqueFengrenZhuangTex = createSongPlaqueTexture({ bgRgb: [38, 26, 18], borderRgb: [240, 194, 78], glyphs: ['feng', 'ren', 'manor'] });
  const plaqueYuanwaiDiTex = createSongPlaqueTexture({ bgRgb: [36, 24, 18], borderRgb: [238, 192, 78], glyphs: ['yuan', 'wai', 'house'] });
  const plaqueJuruiTangTex = createSongPlaqueTexture({ bgRgb: [86, 22, 18], borderRgb: [244, 200, 84], glyphs: ['ju', 'rui', 'hall'] });
  const plaqueFengyingCangTex = createSongPlaqueTexture({ bgRgb: [42, 28, 18], borderRgb: [234, 188, 74], glyphs: ['feng', 'cangGranary'] });
  const plaqueZhangfangTex = createSongPlaqueTexture({ bgRgb: [32, 24, 18], borderRgb: [232, 186, 76], glyphs: ['zhang', 'fang'] });
  const plaqueZhizhouFuTex = createSongPlaqueTexture({ bgRgb: [96, 20, 18], borderRgb: [248, 206, 90], glyphs: ['zhi', 'zhou', 'prefecture'] });
  const plaqueXuanhuaMenTex = createSongPlaqueTexture({ bgRgb: [88, 22, 18], borderRgb: [242, 198, 84], glyphs: ['xuan', 'hua', 'gate'] });
  const plaqueJiageKuTex = createSongPlaqueTexture({ bgRgb: [28, 24, 20], borderRgb: [230, 186, 78], glyphs: ['jia', 'pavilion'] });
  const plaqueDongHuaTingTex = createSongPlaqueTexture({ bgRgb: [26, 34, 30], borderRgb: [236, 194, 82], glyphs: ['east', 'flower', 'hall'] });

  const cedarFrameMat = new THREE.MeshStandardMaterial({ color: 0x3b281a, roughness: 0.78 });
  const redFrameMat = new THREE.MeshStandardMaterial({ color: 0x6e2018, roughness: 0.72 });
  const stoneFrameMat = new THREE.MeshStandardMaterial({ color: 0xd4cfc0, roughness: 0.80 });
  const mkPlaque = (t, frame = cedarFrameMat) => makePlaqueBoxMat(
    new THREE.MeshStandardMaterial({ map: t, roughness: 0.50, metalness: 0.24 }),
    frame,
  );

  const plaqueWineMat = mkPlaque(plaqueWineTex);
  const plaqueTeaMat = mkPlaque(plaqueTeaTex);
  const plaqueSilkMat = mkPlaque(plaqueSilkTex);
  const plaqueHerbMat = mkPlaque(plaqueHerbTex);

  sharedCityLandmarkMats = {
    ashlarStone: new THREE.MeshStandardMaterial({
      color: 0x7b8280,
      roughness: 0.88,
      map: tex.ashlarMap,
      bumpMap: tex.ashlarBump,
      bumpScale: 0.036,
    }),
    whiteMarble: new THREE.MeshStandardMaterial({
      color: 0xe2dfd4,
      roughness: 0.74,
      map: tex.ashlarMap,
      bumpMap: tex.ashlarBump,
      bumpScale: 0.018,
    }),
    slatePave: new THREE.MeshStandardMaterial({
      color: 0x8d918b,
      roughness: 0.90,
      map: tex.ashlarMap,
      bumpMap: tex.ashlarBump,
      bumpScale: 0.024,
    }),
    palaceRedWall: new THREE.MeshStandardMaterial({
      color: 0x8e382c,
      roughness: 0.85,
      map: tex.plasterMap,
      bumpMap: tex.plasterMap,
      bumpScale: 0.020,
    }),
    whitePlaster: new THREE.MeshStandardMaterial({
      color: 0xe4ded0,
      roughness: 0.88,
      map: tex.plasterMap,
      bumpMap: tex.plasterMap,
      bumpScale: 0.022,
    }),
    vermilionTimber: new THREE.MeshStandardMaterial({ color: 0x8a2f24, roughness: 0.72, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.016 }),
    cedarTimber: new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.80, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.022 }),
    lightCedar: new THREE.MeshStandardMaterial({ color: 0x866340, roughness: 0.78, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.020 }),
    greyTileRoof: new THREE.MeshStandardMaterial({
      color: 0x3a4348,
      roughness: 0.78,
      map: tex.tileMap,
      bumpMap: tex.tileBump,
      bumpScale: 0.036,
      side: THREE.DoubleSide,
    }),
    celadonGlazeRoof: new THREE.MeshStandardMaterial({
      color: 0x2f535a,
      roughness: 0.66,
      metalness: 0.06,
      map: tex.tileMap,
      bumpMap: tex.tileBump,
      bumpScale: 0.034,
      side: THREE.DoubleSide,
    }),
    bronzeBell: new THREE.MeshStandardMaterial({ color: 0x566958, roughness: 0.44, metalness: 0.62 }),
    goldPlaque: new THREE.MeshStandardMaterial({ color: 0xcfa03e, roughness: 0.46, metalness: 0.36 }),
    crimsonDrum: new THREE.MeshStandardMaterial({ color: 0x9c2b22, roughness: 0.66, map: tex.woodGrainMap, bumpMap: tex.woodGrainBump, bumpScale: 0.015 }),
    drumHide: new THREE.MeshStandardMaterial({ color: 0xdfd3b4, roughness: 0.78, map: tex.plasterMap }),
    panPoolJade: new THREE.MeshStandardMaterial({ color: 0x2c635e, roughness: 0.24, metalness: 0.08 }),
    silkBanner: new THREE.MeshStandardMaterial({ color: 0xb83c2c, roughness: 0.84, map: tex.thatchMap, side: THREE.DoubleSide }),
    roseSilk: new THREE.MeshStandardMaterial({ color: 0xc84b68, roughness: 0.78, map: tex.thatchMap, side: THREE.DoubleSide }),
    peachBlossomPink: new THREE.MeshStandardMaterial({ color: 0xf29bb2, roughness: 0.82 }),
    willowGreen: new THREE.MeshStandardMaterial({ color: 0x5d8a52, roughness: 0.84 }),
    indigoAwning: new THREE.MeshStandardMaterial({ color: 0x3b5868, roughness: 0.86, map: tex.thatchMap }),
    ochreAwning: new THREE.MeshStandardMaterial({ color: 0xb58844, roughness: 0.86, map: tex.thatchMap }),
    bannerWine: new THREE.MeshStandardMaterial({ map: bannerWineTex, roughness: 0.84, side: THREE.DoubleSide }),
    bannerTea: new THREE.MeshStandardMaterial({ map: bannerTeaTex, roughness: 0.84, side: THREE.DoubleSide }),
    bannerSilk: new THREE.MeshStandardMaterial({ map: bannerSilkTex, roughness: 0.82, side: THREE.DoubleSide }),
    bannerHerb: new THREE.MeshStandardMaterial({ map: bannerHerbTex, roughness: 0.85, side: THREE.DoubleSide }),
    bannerCourtesan: new THREE.MeshStandardMaterial({ map: bannerCourtesanTex, roughness: 0.78, side: THREE.DoubleSide }),
    bannerOpera: new THREE.MeshStandardMaterial({ map: bannerOperaTex, roughness: 0.82, side: THREE.DoubleSide }),
    plaqueWine: plaqueWineMat,
    plaqueTea: plaqueTeaMat,
    plaqueSilk: plaqueSilkMat,
    plaqueHerb: plaqueHerbMat,
    plaqueShopSet: [
      plaqueWineMat,
      plaqueTeaMat,
      plaqueSilkMat,
      plaqueHerbMat,
    ],
    plaqueVertical: mkPlaque(plaqueVerticalTex),
    plaqueCourtesan: mkPlaque(plaqueCourtesanTex, redFrameMat),
    plaqueCourtesanVert: mkPlaque(plaqueCourtesanVertTex, redFrameMat),
    plaqueOpera: mkPlaque(plaqueOperaTex, redFrameMat),
    plaqueGentryUrban: mkPlaque(plaqueGentryUrbanTex),
    plaqueGentryTown: mkPlaque(plaqueGentryTownTex),
    plaqueGentryHall: mkPlaque(plaqueGentryHallTex),
    plaqueBellTower: mkPlaque(plaqueBellTowerTex),
    plaqueDrumTower: mkPlaque(plaqueDrumTowerTex),
    plaqueWenmiao: mkPlaque(plaqueWenmiaoTex, stoneFrameMat),
    plaqueLiMen: mkPlaque(plaqueLiMenTex),
    plaqueYiLu: mkPlaque(plaqueYiLuTex),
    plaqueShengMen: mkPlaque(plaqueShengMenTex, stoneFrameMat),
    plaqueDachengMen: mkPlaque(plaqueDachengMenTex, redFrameMat),
    plaqueDongWu: mkPlaque(plaqueDongWuTex),
    plaqueXiWu: mkPlaque(plaqueXiWuTex),
    plaqueDachengDian: mkPlaque(plaqueDachengDianTex, redFrameMat),
    plaqueZunjingGe: mkPlaque(plaqueZunjingGeTex),
    plaqueYamenSolemn: mkPlaque(plaqueYamenSignATex, redFrameMat),
    plaqueYamenAvoid: mkPlaque(plaqueYamenSignBTex, redFrameMat),
    plaqueYamenGate: mkPlaque(plaqueYamenGateTex),
    plaqueYiMen: mkPlaque(plaqueYiMenTex, redFrameMat),
    plaqueMingjing: mkPlaque(plaqueMingjingTex, redFrameMat),
    plaqueQingfeng: mkPlaque(plaqueQingfengTex),
    plaqueYamenEast: mkPlaque(plaqueYamenEastTex),
    plaqueYamenWest: mkPlaque(plaqueYamenWestTex),
    plaqueJieshiStele: mkPlaque(plaqueJieshiSteleTex, stoneFrameMat),
    plaqueYanyuPavilion: mkPlaque(plaqueYanyuPavilionTex),
    plaqueZuiyueKiosk: mkPlaque(plaqueZuiyueKioskTex),
    plaqueYanyuXie: mkPlaque(plaqueYanyuXieTex),
    plaqueCuiweiPavilion: mkPlaque(plaqueCuiweiPavilionTex),
    plaqueCuiweiXie: mkPlaque(plaqueCuiweiXieTex),
    plaqueShangshu: mkPlaque(plaqueShangshuTex, redFrameMat),
    plaqueTaishi: mkPlaque(plaqueTaishiTex, redFrameMat),
    plaqueHanlin: mkPlaque(plaqueHanlinTex),
    plaqueShuyu: mkPlaque(plaqueShuyuTex),
    plaqueTingyuXie: mkPlaque(plaqueTingyuXieTex),
    plaqueWangchunGe: mkPlaque(plaqueWangchunGeTex),
    plaqueCangshuLou: mkPlaque(plaqueCangshuLouTex),
    plaqueFengrenZhuang: mkPlaque(plaqueFengrenZhuangTex),
    plaqueYuanwaiDi: mkPlaque(plaqueYuanwaiDiTex),
    plaqueJuruiTang: mkPlaque(plaqueJuruiTangTex, redFrameMat),
    plaqueFengyingCang: mkPlaque(plaqueFengyingCangTex),
    plaqueZhangfang: mkPlaque(plaqueZhangfangTex),
    plaqueZhizhouFu: mkPlaque(plaqueZhizhouFuTex, redFrameMat),
    plaqueXuanhuaMen: mkPlaque(plaqueXuanhuaMenTex, redFrameMat),
    plaqueJiageKu: mkPlaque(plaqueJiageKuTex),
    plaqueDongHuaTing: mkPlaque(plaqueDongHuaTingTex),
    xuanPaperGlow: new THREE.MeshStandardMaterial({
      color: 0xedd8ae,
      emissive: 0xb87026,
      emissiveIntensity: 0.22,
      roughness: 0.70,
    }),
    roseSilkGlow: new THREE.MeshStandardMaterial({
      color: 0xf7bfd0,
      emissive: 0xc94a6a,
      emissiveIntensity: 0.10,
      roughness: 0.66,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xffe2a2,
      emissive: 0xd88228,
      emissiveIntensity: 0.56,
      roughness: 0.48,
    }),
  };
  sharedCityLandmarkMats.bannerShopSet = [
    sharedCityLandmarkMats.bannerWine,
    sharedCityLandmarkMats.bannerTea,
    sharedCityLandmarkMats.bannerSilk,
    sharedCityLandmarkMats.bannerHerb,
  ];
  return sharedCityLandmarkMats;
}

export function localBox(group, size, pos, mat, rotY = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  m.position.set(...pos);
  if (rotY) m.rotation.y = rotY;
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

export function localCyl(group, rTop, rBot, h, pos, mat, segs = 10, rot = null) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

// 北宋《营造法式》反宇飞檐九脊歇山曲面屋顶（自动根据开间与进深对准正脊与鸱吻方向）
export function addCurvedHallRoof(group, spanX, spanZ, height, pos, tileMat) {
  const km = getSongArchKitMaterials();
  const wideFront = spanX >= spanZ;
  const { tileGeom, trimGeom } = wideFront
    ? getCurvedXieshanRoofGeometries(spanZ, spanX, height)
    : getCurvedXieshanRoofGeometries(spanX, spanZ, height);
  const ry = wideFront ? Math.PI * 0.5 : 0;
  const tm = new THREE.Mesh(tileGeom, tileMat);
  tm.position.set(pos[0], pos[1], pos[2]);
  tm.rotation.y = ry;
  tm.castShadow = true;
  tm.receiveShadow = true;
  group.add(tm);
  const trm = new THREE.Mesh(trimGeom, km.ridgeDark);
  trm.position.set(pos[0], pos[1], pos[2]);
  trm.rotation.y = ry;
  trm.castShadow = true;
  group.add(trm);
}

