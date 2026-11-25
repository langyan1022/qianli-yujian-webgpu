import * as THREE from 'three';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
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
} from './song-architecture-kit.js';
import { getSongCityWallMaterials, addBatteredBrickBlock, buildSongWallParapets } from './song-city-wall-kit.js';
import { createOctagonalCurvedRoofGeometry } from './song-pagoda.js';
import { populateOrganicLotusDrifts } from './waterfront-kit.js';
import { addSongBambooClump } from './plains-and-basins.js';
import { addOpenCarvedDoors, furnishYamenCourtroom } from './song-interiors.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 局部建筑实墙包围盒 -> 精确世界坐标系 AABB（仅阻挡殿堂/楼阁实墙，彻底开放院落、敞门与登殿踏道！）
function pushLocalBoxCollider(colliders, ox, oz, baseY, yaw, scale, lx, ly0, lz, w, h, d) {
  if (!colliders) return;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const wx = ox + (lx * c + lz * s) * scale;
  const wz = oz + (-lx * s + lz * c) * scale;
  const hw = (Math.abs(w * c) + Math.abs(d * s)) * 0.5 * scale;
  const hd = (Math.abs(w * s) + Math.abs(d * c)) * 0.5 * scale;
  colliders.push({
    type: 'box',
    min: [wx - hw, baseY + ly0 * scale, wz - hd],
    max: [wx + hw, baseY + (ly0 + h) * scale, wz + hd],
  });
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

function localBox(group, size, pos, mat, rotY = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  m.position.set(...pos);
  if (rotY) m.rotation.y = rotY;
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

function localCyl(group, rTop, rBot, h, pos, mat, segs = 10, rot = null) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  m.position.set(...pos);
  if (rot) m.rotation.set(...rot);
  m.castShadow = true;
  m.receiveShadow = true;
  group.add(m);
  return m;
}

// 北宋《营造法式》反宇飞檐九脊歇山曲面屋顶（自动根据开间与进深对准正脊与鸱吻方向）
function addCurvedHallRoof(group, spanX, spanZ, height, pos, tileMat) {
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

// ============================================================================
// 1. 北宋二层/三层临街商铺、茶坊、绸庄与「彩楼欢门」三层正店大酒楼
// ============================================================================
export function buildSongMultiStoryShop({
  parent,
  x,
  z,
  yaw = 0,
  stories = 2, // 2 | 3
  width = 6.8,
  depth = 5.8,
  hasMatouWall = false,
  hasHuanmen = stories >= 3,
  hasBanner = true,
  mats,
  groundAt,
  colliders,
  builders: { roof },
  seed = 1,
}) {
  const lm = getSongCityLandmarkMaterials();
  const hw = width * 0.5, hd = depth * 0.5;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);
  const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => {
    const wx = x + lx * cY + lz * sY;
    const wz = z - lx * sY + lz * cY;
    return [wx, wz, groundAt(wx, wz)];
  });
  const minG = Math.min(...corners.map(c => c[2]));
  const maxG = Math.max(...corners.map(c => c[2]));
  if (minG < 0.52 || maxG - minG > 2.6) return null;
  if (groundAt.collisionGuard) {
    if (groundAt.collisionGuard.obbOverlapsRoad(x, z, hw, hd, yaw, 0.18)) return null;
    if (groundAt.collisionGuard.obbOverlapsObstacle(x, z, hw * 0.72, hd * 0.72, yaw, 0, 'buildingOnly')) return null;
  }

  const baseY = maxG + 0.14;
  const skirtDepth = (baseY - minG) + 1.45;

  const g = new THREE.Group();
  g.name = `song-multistory-shop-${stories}f`;
  g.position.set(x, baseY, z);
  g.rotation.y = yaw;
  parent.add(g);

  const tradeIdx = Math.abs(Math.round(seed)) % 4; // 0:酒楼 1:茶坊 2:绸庄 3:香药铺
  const plaqueMat = lm.plaqueShopSet[tradeIdx];
  const bannerMat = lm.bannerShopSet[tradeIdx];

  // 深扎入土青石台基与前后踏步（保证临街与临水/临港双面皆有出入门阶）
  localBox(g, [width + 0.5, skirtDepth, depth + 0.5], [0, -skirtDepth * 0.5, 0], lm.ashlarStone);
  localBox(g, [width * 0.72, 0.22, 0.78], [0, -0.10, hd + 0.42], lm.slatePave);
  localBox(g, [width * 0.46, 0.20, 0.62], [0, -0.11, -hd - 0.34], lm.slatePave);

  const wallMat = seed % 3 === 0 ? lm.whitePlaster : (mats.wall ?? lm.whitePlaster);
  const roofMat = stories >= 3 ? lm.celadonGlazeRoof : lm.greyTileRoof;
  const awningMat = seed % 2 === 0 ? lm.indigoAwning : lm.ochreAwning;

  // 一层敞廊商铺（木构立柱 + 退入粉墙 + 右开间双扇宋式隔扇大门 + 左开间支摘售卖花窗与木柜台 + 背街/临水后门后窗！）
  const h1 = 2.85;
  const wallFrontZ = hd - 0.495;
  const wallBackZ = -hd + 0.055;
  localBox(g, [width - 0.28, h1, depth - 0.55], [0, h1 * 0.5, -0.22], wallMat);
  localBox(g, [width - 0.22, 0.42, depth - 0.50], [0, 0.21, -0.22], lm.ashlarStone);
  const cols = Math.max(3, Math.round(width / 2.2) + 1);
  for (let i = 0; i < cols; i++) {
    const px = -hw + 0.14 + (i / (cols - 1)) * (width - 0.28);
    localCyl(g, 0.085, 0.095, h1, [px, h1 * 0.5, hd - 0.06], lm.cedarTimber, 8);
    localCyl(g, 0.085, 0.095, h1, [px, h1 * 0.5, -hd + 0.06], lm.cedarTimber, 8);
  }

  // 一层正面右侧双扇朱漆/楠木格扇正门 + 门槛抱鼓石；左侧临街售卖敞窗 + 曲尺木柜台
  const doorW = Math.min(2.12, width * 0.35);
  const doorX = width * 0.20;
  addMullionedWindowOrDoor(g, {
    width: doorW,
    height: 2.28,
    pos: [doorX, 1.18, wallFrontZ + 0.03],
    rotY: 0,
    isDoor: true,
    bays: 4,
    frameMat: lm.vermilionTimber,
    glowMat: lm.xuanPaperGlow,
  });
  localBox(g, [doorW + 0.22, 0.12, 0.18], [doorX, 0.06, wallFrontZ + 0.06], lm.cedarTimber);
  for (const ds of [-1, 1]) {
    localCyl(g, 0.16, 0.16, 0.14, [doorX + ds * (doorW * 0.5 + 0.10), 0.22, hd + 0.08], lm.ashlarStone, 10, [0, 0, Math.PI * 0.5]);
  }

  addMullionedWindowOrDoor(g, {
    width: Math.min(2.05, width * 0.34),
    height: 1.32,
    pos: [-width * 0.22, 1.66, wallFrontZ + 0.03],
    rotY: 0,
    isDoor: false,
    bays: 3,
    frameMat: lm.cedarTimber,
    glowMat: lm.xuanPaperGlow,
  });
  localBox(g, [width * 0.44, 0.86, 0.56], [-width * 0.20, 0.43, hd - 0.22], lm.lightCedar);
  for (const jx of [-width * 0.30, -width * 0.12]) {
    localCyl(g, 0.14, 0.18, 0.36, [jx, 1.04, hd - 0.22], lm.vermilionTimber, 8);
  }

  // 一层背面（临港/枕河/背街面）配齐双扇木门 + 左右直棂花窗 + 后檐字号匾额，360° 绝无大白墙！
  addMullionedWindowOrDoor(g, {
    width: Math.min(1.68, width * 0.28),
    height: 2.12,
    pos: [0, 1.10, wallBackZ - 0.03],
    rotY: Math.PI,
    isDoor: true,
    bays: 2,
    frameMat: lm.cedarTimber,
    glowMat: lm.xuanPaperGlow,
  });
  for (const bwx of [-width * 0.31, width * 0.31]) {
    addMullionedWindowOrDoor(g, {
      width: Math.min(1.22, width * 0.20),
      height: 1.12,
      pos: [bwx, 1.58, wallBackZ - 0.03],
      rotY: Math.PI,
      isDoor: false,
      bays: 2,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  localBox(g, [Math.min(1.95, width * 0.34), 0.42, 0.09], [0, h1 - 0.32, -hd - 0.04], plaqueMat);

  // 一层前檐斜挑遮阳布篷 + 左柱悬挂立式白底墨字「冲天竖招」招牌！
  const awn = localBox(g, [width + 0.2, 0.07, 1.32], [0, h1 - 0.32, hd + 0.58], awningMat);
  awn.rotation.x = 0.25;
  localBox(g, [0.40, 1.62, 0.08], [-hw + 0.10, 1.68, hd + 0.26], lm.cedarTimber);
  localBox(g, [0.32, 1.50, 0.10], [-hw + 0.10, 1.68, hd + 0.27], lm.plaqueVertical);

  // 一层腰檐瓦披 + 二层外挑「平坐美人靠」观景木回廊
  roof(g, width + 1.35, depth + 1.30, 0.68, [0, h1 + 0.04, 0], mats, roofMat, wallMat);

  const y2 = h1 + 0.34;
  const h2 = 2.55;
  const balW = width + 0.68, balD = depth + 0.72;
  localBox(g, [balW, 0.14, balD], [0, y2, 0.08], lm.lightCedar);
  // 二层正面平坐栏杆外侧高悬无遮挡「乌木描金大字横匾」（正对街道与海港，字号醒目！）
  const plaqueW = Math.min(2.75, width * 0.46);
  localBox(g, [plaqueW + 0.18, 0.64, 0.10], [0, y2 + 0.42, balD * 0.5 + 0.11], lm.cedarTimber);
  localBox(g, [plaqueW, 0.50, 0.12], [0, y2 + 0.42, balD * 0.5 + 0.13], plaqueMat);

  // 二层木构雕花裙板与宋式细棂支摘格扇花窗（四面通透，侧面无马头墙时亦设山墙亮窗）
  localBox(g, [width - 0.24, h2, depth - 0.28], [0, y2 + h2 * 0.5, 0], wallMat);
  localBox(g, [width - 0.12, 0.76, depth - 0.16], [0, y2 + 0.38, 0], lm.cedarTimber);
  const baySpan2 = width / (cols - 1);
  for (let i = 0; i < cols - 1; i++) {
    const wx = -hw + (i + 0.5) * baySpan2;
    addMullionedWindowOrDoor(g, {
      width: baySpan2 * 0.74,
      height: 1.26,
      pos: [wx, y2 + 1.44, hd - 0.13],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
    addMullionedWindowOrDoor(g, {
      width: baySpan2 * 0.68,
      height: 1.18,
      pos: [wx, y2 + 1.44, -hd + 0.13],
      rotY: Math.PI,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
    if (i % 2 === 0) {
      const sh = localBox(g, [baySpan2 * 0.70, 0.05, 0.58], [wx, y2 + 2.02, hd + 0.20], lm.lightCedar);
      sh.rotation.x = 0.38;
    }
  }
  if (!hasMatouWall) {
    for (const [sx, sry] of [[-hw + 0.11, -Math.PI * 0.5], [hw - 0.11, Math.PI * 0.5]]) {
      addMullionedWindowOrDoor(g, {
        width: Math.min(2.2, depth * 0.48),
        height: 1.16,
        pos: [sx, y2 + 1.44, 0],
        rotY: sry,
        isDoor: false,
        bays: 3,
        frameMat: lm.cedarTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
  }
  addDougongBracketRow(g, { span: width - 0.3, x: 0, y: y2 + h2 - 0.22, z: hd - 0.12, rotY: 0, count: Math.max(4, cols), scale: 0.72, mat: lm.vermilionTimber });
  // 二层正面与两侧美人靠栏杆
  localBox(g, [balW, 0.07, 0.08], [0, y2 + 0.76, balD * 0.5 + 0.04], lm.vermilionTimber);
  localBox(g, [balW, 0.10, 0.06], [0, y2 + 0.38, balD * 0.5 + 0.04], lm.cedarTimber);
  for (let i = 0; i <= cols; i++) {
    const px = -balW * 0.5 + 0.08 + (i / cols) * (balW - 0.16);
    localBox(g, [0.08, 0.84, 0.08], [px, y2 + 0.42, balD * 0.5 + 0.04], lm.cedarTimber);
  }
  for (const sx of [-balW * 0.5 + 0.04, balW * 0.5 - 0.04]) {
    localBox(g, [0.07, 0.07, balD], [sx, y2 + 0.76, 0.08], lm.vermilionTimber);
  }

  let totalTopY = y2 + h2;

  if (stories >= 3) {
    // 二层腰檐 + 三层退台凌云飞阁重楼（《清明上河图》孙羊正店/脚店三层彩楼制式，四面精雕细棂格扇窗 + 檐下斗栱 + 高层金匾！）
    roof(g, width + 1.55, depth + 1.48, 0.76, [0, y2 + h2 + 0.04, 0.06], mats, roofMat, wallMat);
    const y3 = y2 + h2 + 0.38;
    const h3 = 2.28;
    const w3 = width * 0.80, d3 = depth * 0.78;
    localBox(g, [w3 + 0.62, 0.14, d3 + 0.62], [0, y3, 0], lm.lightCedar);
    localBox(g, [w3, h3, d3], [0, y3 + h3 * 0.5, 0], lm.cedarTimber);
    for (const [fz, fry] of [[d3 * 0.5 + 0.02, 0], [-d3 * 0.5 - 0.02, Math.PI]]) {
      addMullionedWindowOrDoor(g, {
        width: w3 * 0.78,
        height: 1.24,
        pos: [0, y3 + 1.28, fz],
        rotY: fry,
        isDoor: false,
        bays: 5,
        frameMat: lm.vermilionTimber,
        glowMat: lm.xuanPaperGlow,
      });
      addDougongBracketRow(g, { span: w3 - 0.25, x: 0, y: y3 + h3 - 0.22, z: fz, rotY: fry, count: 5, scale: 0.72, mat: lm.vermilionTimber });
    }
    for (const [fx, fry] of [[w3 * 0.5 + 0.02, Math.PI * 0.5], [-w3 * 0.5 - 0.02, -Math.PI * 0.5]]) {
      addMullionedWindowOrDoor(g, {
        width: d3 * 0.72,
        height: 1.18,
        pos: [fx, y3 + 1.28, 0],
        rotY: fry,
        isDoor: false,
        bays: 4,
        frameMat: lm.vermilionTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
    for (const wx of [-w3 * 0.46, 0, w3 * 0.46]) {
      localBox(g, [0.08, h3, d3 + 0.08], [wx, y3 + h3 * 0.5, 0], lm.vermilionTimber);
    }
    localBox(g, [w3 + 0.58, 0.07, 0.07], [0, y3 + 0.72, d3 * 0.5 + 0.28], lm.vermilionTimber);
    localBox(g, [w3 + 0.58, 0.07, 0.07], [0, y3 + 0.72, -d3 * 0.5 - 0.28], lm.vermilionTimber);
    localBox(g, [Math.min(2.2, w3 * 0.46), 0.46, 0.12], [0, y3 + h3 - 0.16, d3 * 0.5 + 0.16], plaqueMat);
    roof(g, w3 + 1.75, d3 + 1.65, 1.28, [0, y3 + h3 + 0.05, 0], mats, roofMat, wallMat);
    for (const sx of [-w3 * 0.5 - 0.62, w3 * 0.5 + 0.62]) {
      localCyl(g, 0.16, 0.14, 0.34, [sx, y3 + h3 - 0.08, d3 * 0.5 + 0.52], lm.lanternGlow, 8);
    }
    totalTopY = y3 + h3 + 1.35;
  } else {
    // 二层大屋顶 + 可选江南五岳朝天封火马头山墙！
    roof(g, width + 1.48, depth + 1.40, 1.18, [0, y2 + h2 + 0.05, 0.04], mats, roofMat, wallMat);
    if (hasMatouWall) {
      for (const sx of [-hw - 0.12, hw + 0.12]) {
        localBox(g, [0.22, h1 + h2 + 0.55, depth + 0.35], [sx, (h1 + h2 + 0.55) * 0.5, 0], lm.whitePlaster);
        localBox(g, [0.28, 0.12, depth + 0.45], [sx, h1 + h2 + 0.58, 0], lm.greyTileRoof);
        localBox(g, [0.24, 0.68, depth * 0.56], [sx, h1 + h2 + 0.92, 0], lm.whitePlaster);
        localBox(g, [0.30, 0.12, depth * 0.62], [sx, h1 + h2 + 1.28, 0], lm.greyTileRoof);
      }
    }
    totalTopY = y2 + h2 + 1.25;
  }

  // 《清明上河图》标志性店门竹木彩扎「彩楼欢门」与高挑迎风招幌（酒旗/茶幌/绸幌/药葫芦幌全覆盖！）
  if (hasHuanmen) {
    const hz = hd + 1.35;
    for (const sx of [-1.25, 1.25]) {
      localCyl(g, 0.055, 0.065, 3.85, [sx, 1.90, hz], lm.vermilionTimber, 7);
      localCyl(g, 0.045, 0.050, 3.25, [sx * 0.65, 2.35, hz + 0.12], lm.goldPlaque, 6, [0, 0, sx > 0 ? 0.32 : -0.32]);
    }
    localBox(g, [3.1, 0.18, 0.18], [0, 3.35, hz], lm.vermilionTimber);
    localBox(g, [2.4, 0.46, 0.12], [0, 3.72, hz], plaqueMat);
    roof(g, 3.45, 1.35, 0.58, [0, 3.92, hz], mats, lm.celadonGlazeRoof);
    for (const sx of [-1.15, 1.15]) {
      localCyl(g, 0.15, 0.13, 0.32, [sx, 3.12, hz + 0.15], lm.lanternGlow, 8);
    }
  }
  if (hasBanner) {
    if (stories >= 3 || seed % 2 === 0) {
      // 立竿高挑迎风大招幌（酒/茶/绸/药）+ 葫芦望子
      const sideSign = seed % 4 < 2 ? 1 : -1;
      const bx = sideSign * (hw + 0.52), bz = hd + 0.92;
      const poleH = stories >= 3 ? 6.5 : 5.5;
      localCyl(g, 0.045, 0.065, poleH, [bx, poleH * 0.5 - 0.05, bz], lm.cedarTimber, 7);
      localBox(g, [1.28, 0.06, 0.06], [bx + sideSign * 0.56, poleH - 0.25, bz], lm.cedarTimber);
      localBox(g, [0.92, 1.88, 0.04], [bx + sideSign * 0.62, poleH - 1.24, bz], bannerMat);
      if (tradeIdx === 0 || tradeIdx === 3) {
        // 酒家或香药堂加悬金漆大葫芦幌
        localCyl(g, 0.11, 0.15, 0.24, [bx + sideSign * 1.12, poleH - 0.52, bz], lm.goldPlaque, 8);
        localCyl(g, 0.16, 0.12, 0.28, [bx + sideSign * 1.12, poleH - 0.76, bz], lm.goldPlaque, 8);
      }
    } else {
      // 二层檐角斜挑横竿布幌（不占街面宽度，错落有致）
      const sideSign = seed % 3 === 0 ? -1 : 1;
      const ex = sideSign * (hw - 0.15);
      const pole = localCyl(g, 0.038, 0.048, 2.05, [ex, y2 + 0.96, hd + 0.72], lm.cedarTimber, 6, [Math.PI * 0.38, 0, 0]);
      void pole;
      localBox(g, [0.78, 1.56, 0.04], [ex, y2 + 0.42, hd + 1.46], bannerMat, Math.PI * 0.5);
    }
  }

  groundAt.addPavedZone?.(
    x - Math.max(hw, hd) - 1.5,
    x + Math.max(hw, hd) + 1.5,
    z - Math.max(hw, hd) - 1.5,
    z + Math.max(hw, hd) + 1.5,
  );
  const frontShift = hasHuanmen ? 0.55 : 0;
  groundAt.collisionGuard?.registerObstacle({
    x: x + frontShift * sY,
    z: z + frontShift * cY,
    width: width + 1.15,
    depth: depth + (hasHuanmen ? 2.45 : 1.15),
    yaw,
    kind: 'shop',
    ref: g,
  });
  colliders.push({
    type: 'box',
    min: [x - Math.max(hw, hd) * 0.88, minG - 0.5, z - Math.max(hw, hd) * 0.88],
    max: [x + Math.max(hw, hd) * 0.88, baseY + totalTopY, z + Math.max(hw, hd) * 0.88],
  });

  return { group: g, x, z, baseY, stories, topY: baseY + totalTopY };
}

// ============================================================================
// 2. 北宋县城/州城对称「晨钟楼」与「暮鼓楼」（高耸包砖城台 + 重檐飞阁 + 悬钟/大鼓）
// ============================================================================
export function buildSongBellOrDrumTower({
  parent,
  x,
  z,
  yaw = 0,
  kind = 'bell', // 'bell' | 'drum'
  mats,
  groundAt,
  colliders,
  builders: { roof },
}) {
  const lm = getSongCityLandmarkMaterials();
  const g0 = groundAt(x, z);
  if (g0 < 0.6) return null;

  const group = new THREE.Group();
  group.name = `song-${kind}-tower`;
  group.position.set(x, g0, z);
  group.rotation.y = yaw;
  parent.add(group);

  // 包砖收分高台（宽 9.8m × 深 9.8m × 高 4.8m，真十字穿心券洞门四隅收分墩台 + 汉白玉栏杆）
  const baseH = 4.8;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      localBox(group, [3.55, baseH + 1.6, 3.55], [sx * 3.12, (baseH - 1.6) * 0.5, sz * 3.12], lm.ashlarStone);
    }
  }
  // 十字穿心拱道上部承重过梁券顶与地面穿行青石板铺装
  localBox(group, [9.75, 1.72, 9.75], [0, baseH - 0.86, 0], lm.ashlarStone);
  localBox(group, [2.70, 0.28, 9.85], [0, 0.02, 0], lm.slatePave);
  localBox(group, [9.85, 0.28, 2.70], [0, 0.02, 0], lm.slatePave);
  for (const [ax, az, ary] of [[0, 4.82, 0], [0, -4.82, Math.PI], [4.82, 0, Math.PI * 0.5], [-4.82, 0, -Math.PI * 0.5]]) {
    const archRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.34, 0.16, 6, 14, Math.PI),
      lm.whiteMarble,
    );
    archRing.position.set(ax, 1.82, az);
    archRing.rotation.y = ary;
    group.add(archRing);
  }
  localBox(group, [9.35, 0.32, 9.35], [0, baseH + 0.16, 0], lm.whiteMarble);
  // 台顶汉白玉勾栏与四角望柱
  for (const s of [-1, 1]) {
    localBox(group, [9.0, 0.68, 0.14], [0, baseH + 0.62, s * 4.42], lm.whiteMarble);
    localBox(group, [0.14, 0.68, 9.0], [s * 4.42, baseH + 0.62, 0], lm.whiteMarble);
  }

  // 台上两层重檐木构钟/鼓楼阁（配四面斗栱铺作）
  const deckY = baseH + 0.32;
  const colSpan = 3.1;
  for (const cx of [-colSpan, -colSpan * 0.34, colSpan * 0.34, colSpan]) {
    for (const cz of [-colSpan, colSpan]) {
      localCyl(group, 0.13, 0.15, 6.2, [cx, deckY + 3.1, cz], lm.vermilionTimber, 9);
      localCyl(group, 0.13, 0.15, 6.2, [cz, deckY + 3.1, cx], lm.vermilionTimber, 9);
    }
  }
  for (const [dx, dz, dry] of [[0, 3.15, 0], [0, -3.15, Math.PI], [3.15, 0, Math.PI * 0.5], [-3.15, 0, -Math.PI * 0.5]]) {
    addDougongBracketRow(group, { span: 6.2, x: dx, y: deckY + 2.86, z: dz, rotY: dry, count: 6, scale: 0.80, mat: lm.vermilionTimber });
    addDougongBracketRow(group, { span: 6.0, x: dx * 1.02, y: deckY + 5.76, z: dz * 1.02, rotY: dry, count: 6, scale: 0.80, mat: lm.vermilionTimber });
  }
  // 一层腰檐 + 二层细棂花窗 + 金匾 + 歇山重檐大顶
  roof(group, 8.8, 8.8, 1.15, [0, deckY + 3.15, 0], mats, lm.celadonGlazeRoof);
  localBox(group, [6.4, 2.2, 6.4], [0, deckY + 4.75, 0], lm.cedarTimber);
  for (const [wx, wz, ry] of [[0, 3.22, 0], [0, -3.22, Math.PI], [3.22, 0, Math.PI * 0.5], [-3.22, 0, -Math.PI * 0.5]]) {
    addMullionedWindowOrDoor(group, { width: 3.8, height: 1.25, pos: [wx, deckY + 4.92, wz], rotY: ry, isDoor: false, bays: 6 });
  }
  localBox(group, [2.4, 0.56, 0.14], [0, deckY + 5.75, 3.32], kind === 'bell' ? lm.plaqueBellTower : lm.plaqueDrumTower);
  roof(group, 9.2, 9.2, 1.95, [0, deckY + 6.05, 0], mats, lm.celadonGlazeRoof);

  if (kind === 'bell') {
    // 悬吊青铜巨型华钟（含蒲牢钟钮、弧形钟裙与悬吊撞钟圆木！）
    localBox(group, [3.2, 0.24, 0.24], [0, deckY + 2.88, 0], lm.cedarTimber);
    localCyl(group, 0.52, 0.88, 1.65, [0, deckY + 1.88, 0], lm.bronzeBell, 16);
    localCyl(group, 0.88, 0.98, 0.32, [0, deckY + 0.96, 0], lm.bronzeBell, 16);
    localCyl(group, 0.09, 0.09, 2.2, [1.25, deckY + 1.68, 0], lm.lightCedar, 8, [0, 0, Math.PI * 0.5]);
  } else {
    // 雕花木鼓架承托巨型朱漆牛皮报时大鼓（径 1.95m）+ 司鼓更夫
    for (const sx of [-0.95, 0.95]) {
      localBox(group, [0.22, 1.35, 1.85], [sx, deckY + 0.68, 0], lm.vermilionTimber);
    }
    localCyl(group, 0.96, 0.96, 1.48, [0, deckY + 1.72, 0], lm.crimsonDrum, 18, [Math.PI * 0.5, 0, 0]);
    localCyl(group, 0.92, 0.92, 1.52, [0, deckY + 1.72, 0], lm.drumHide, 18, [Math.PI * 0.5, 0, 0]);
  }

  // 四角风铎宫灯与值守兵丁
  for (const sx of [-3.6, 3.6]) {
    for (const sz of [-3.6, 3.6]) {
      localCyl(group, 0.18, 0.16, 0.38, [sx, deckY + 5.82, sz], lm.lanternGlow, 8);
    }
  }
  const guard = buildSongFigure({ role: 'soldier', carrying: false, scale: 1.0, seed: kind === 'bell' ? 31 : 47 });
  guard.position.set(1.8, deckY, 3.4);
  group.add(guard);

  groundAt.addPavedZone?.(x - 6.5, x + 6.5, z - 6.5, z + 6.5);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: 10.0,
    depth: 10.0,
    yaw,
    kind: `${kind}-tower`,
    ref: group,
  });
  colliders.push({
    type: 'box',
    min: [x - 4.9, g0 - 0.5, z - 4.9],
    max: [x + 4.9, g0 + deckY + 8.1, z + 4.9],
  });

  return { group, x, z, kind, topY: g0 + deckY + 8.1 };
}

// ============================================================================
// 3. 北宋州县「文庙学宫」（万仞宫墙 -> 棂星石门 -> 半月泮池状元桥 -> 东西两庑 -> 重檐大成殿 -> 尊经阁）
// 局部坐标系：+Z 朝向南正门入口，-Z 为北后殿尊经阁（可通过 yaw 任意朝向摆放）
// ============================================================================
export function buildSongConfucianTemple({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders: { roof, pine },
}) {
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.6) return null;

  const compW = 34 * scale, compL = 44 * scale;
  const g = new THREE.Group();
  g.name = 'song-confucian-temple-wenmiao';
  g.position.set(x, baseG, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 整体青石夯筑大院台基（向下深扎裙边 1.8m，绝不悬空）
  localBox(g, [34, 2.0, 44], [0, -0.92, 0], lm.slatePave);
  // 朱红「万仞宫墙」院垣 + 灰瓦压脊
  const wallH = 2.85;
  for (const sx of [-16.6, 16.6]) {
    localBox(g, [0.42, wallH, 43.2], [sx, wallH * 0.5, 0], lm.palaceRedWall);
    localBox(g, [0.64, 0.22, 43.5], [sx, wallH + 0.11, 0], lm.greyTileRoof);
  }
  localBox(g, [33.6, wallH, 0.42], [0, wallH * 0.5, -21.6], lm.palaceRedWall);
  // 南侧正统孔庙门庭（彻底根除盲墙封门！）：
  // 1) 正中设三开间敞门歇山「文廟欑星門樓」(z = +21.6)，朱漆双扇大门豁然洞开、门前设汉白玉踏跺与双石狮；
  // 2) 左右设带敞开朱门与门额的「禮門」(x = +10.2)、「義路」(x = -10.2) 角门楼；
  // 3) 门前 4.6m 处独立耸立外置「萬仞宮牆」影壁照壁 (z = +26.2)，宾客学子自照壁两侧从容步入正门！
  localBox(g, [34, 1.8, 6.2], [0, -0.88, 24.4], lm.slatePave);
  localBox(g, [9.2, 0.36, 3.8], [0, 0.18, 21.6], lm.whiteMarble);
  for (const px of [-4.0, -1.75, 1.75, 4.0]) {
    for (const pz of [20.1, 23.1]) {
      localCyl(g, 0.14, 0.16, 3.55, [px, 0.36 + 1.78, pz], lm.vermilionTimber, 10);
      localCyl(g, 0.22, 0.25, 0.20, [px, 0.36 + 0.10, pz], lm.whiteMarble, 10);
    }
  }
  for (const sx of [-2.88, 2.88]) {
    localBox(g, [2.15, 3.25, 2.9], [sx, 0.36 + 1.62, 21.6], lm.palaceRedWall);
    addMullionedWindowOrDoor(g, {
      width: 1.25,
      height: 1.20,
      pos: [sx, 0.36 + 1.82, 23.08],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.14, 2.95, 1.48], [side * 1.52, 0.36 + 1.48, 21.25], lm.vermilionTimber, side * 0.22);
    localCyl(g, 0.09, 0.09, 0.05, [side * 1.42, 0.36 + 1.45, 21.85], lm.goldPlaque, 8, [Math.PI * 0.5, 0, 0]);
  }
  addDougongBracketRow(g, { span: 8.2, x: 0, y: 0.36 + 3.32, z: 23.12, rotY: 0, count: 7, scale: 0.84, mat: lm.vermilionTimber });
  localBox(g, [3.10, 0.68, 0.18], [0, 0.36 + 3.08, 23.26], lm.plaqueWenmiao);
  addCurvedHallRoof(g, 10.8, 5.2, 1.62, [0, 0.36 + 3.58, 21.6], lm.celadonGlazeRoof);
  addSongGuardianLionPair(g, 23.55, 2.45, 0.86, lm.whiteMarble);

  for (const sx of [-6.45, 6.45]) {
    localBox(g, [4.1, wallH, 0.42], [sx, wallH * 0.5, 21.6], lm.palaceRedWall);
    localBox(g, [4.2, 0.20, 0.60], [sx, wallH + 0.10, 21.6], lm.greyTileRoof);
  }
  for (const sx of [-14.2, 14.2]) {
    localBox(g, [5.0, wallH, 0.42], [sx, wallH * 0.5, 21.6], lm.palaceRedWall);
    localBox(g, [5.1, 0.20, 0.60], [sx, wallH + 0.10, 21.6], lm.greyTileRoof);
  }
  for (const sx of [-10.2, 10.2]) {
    for (const px of [-1.25, 1.25]) {
      localBox(g, [0.55, wallH + 0.35, 0.85], [sx + px, (wallH + 0.35) * 0.5, 21.6], lm.palaceRedWall);
    }
    for (const side of [-1, 1]) {
      localBox(g, [0.10, 2.35, 0.92], [sx + side * 0.88, 1.22, 21.35], lm.vermilionTimber, side * 0.24);
    }
    localBox(g, [2.6, 0.46, 0.82], [sx, wallH + 0.16, 21.6], lm.palaceRedWall);
    localBox(g, [1.58, 0.46, 0.16], [sx, 2.86, 22.05], sx > 0 ? lm.plaqueLiMen : lm.plaqueYiLu);
    addCurvedHallRoof(g, 3.8, 2.4, 0.88, [sx, 3.24, 21.6], lm.greyTileRoof);
  }

  localBox(g, [10.6, 0.48, 0.76], [0, 0.24, 26.2], lm.whiteMarble);
  localBox(g, [9.8, 2.75, 0.52], [0, 0.48 + 1.38, 26.2], lm.palaceRedWall);
  localBox(g, [4.2, 1.15, 0.60], [0, 1.88, 26.2], lm.whiteMarble);
  localBox(g, [3.4, 0.62, 0.64], [0, 1.88, 26.2], lm.plaqueWenmiao);
  addCurvedHallRoof(g, 11.4, 1.75, 0.72, [0, 3.30, 26.2], lm.celadonGlazeRoof);

  // 1) 四柱冲天石雕「棂星门 / 聖門」牌坊 (z = +16.2)
  for (const px of [-4.5, -1.65, 1.65, 4.5]) {
    const ph = Math.abs(px) < 2 ? 5.8 : 4.9;
    localCyl(g, 0.19, 0.22, ph, [px, ph * 0.5, 16.2], lm.whiteMarble, 10);
    localCyl(g, 0.28, 0.24, 0.45, [px, ph + 0.22, 16.2], lm.whiteMarble, 10);
  }
  localBox(g, [9.6, 0.34, 0.28], [0, 4.15, 16.2], lm.whiteMarble);
  localBox(g, [3.6, 0.56, 0.24], [0, 4.95, 16.2], lm.plaqueShengMen);
  addSongDrumStonePair(g, 16.65, 1.65, 0.92, lm.whiteMarble);

  // 2) 标志性「半月泮池」与汉白玉单孔拱形「状元泮桥」(z = +9.8) + 东西「御碑亭」（贔屭驮碑）
  const panPool = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 5.8, 0.16, 24, 1, false, -Math.PI * 0.5, Math.PI),
    lm.panPoolJade,
  );
  panPool.rotation.y = Math.PI * 0.5;
  panPool.position.set(0, 0.12, 12.2);
  g.add(panPool);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(5.85, 0.22, 6, 24, Math.PI),
    lm.whiteMarble,
  );
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(0, 0.32, 12.2);
  g.add(rim);
  localBox(g, [12.0, 0.38, 0.36], [0, 0.28, 12.2], lm.whiteMarble);
  for (let i = 0; i <= 8; i++) {
    const u = (i / 8) * 2 - 1;
    const by = 0.24 + (1 - u * u) * 0.92;
    localBox(g, [2.15, 0.22, 0.85], [0, by, 9.4 + u * 3.1], lm.whiteMarble);
    for (const sx of [-0.98, 0.98]) {
      localBox(g, [0.12, 0.48, 0.82], [sx, by + 0.32, 9.4 + u * 3.1], lm.whiteMarble);
    }
  }
  for (const sx of [-9.2, 9.2]) {
    localBox(g, [3.2, 0.32, 3.2], [sx, 0.16, 10.6], lm.whiteMarble);
    for (const px of [-1.2, 1.2]) for (const pz of [-1.2, 1.2]) {
      localCyl(g, 0.085, 0.095, 2.55, [sx + px, 1.44, 10.6 + pz], lm.vermilionTimber, 8);
    }
    // 贔屭驼御制圣训石碑
    localBox(g, [0.92, 0.36, 1.25], [sx, 0.46, 10.6], lm.ashlarStone);
    localBox(g, [0.82, 1.65, 0.22], [sx, 1.42, 10.6], lm.whiteMarble);
    roof(g, 3.8, 3.8, 1.08, [sx, 2.74, 10.6], mats, lm.celadonGlazeRoof);
  }

  // 3) 大成门 (z = +4.2，中辟 2.5m 真实敞开穿行门洞 + 内启双扇朱红门扇 + 次间直棂窗与匾额) 与东西先贤两庑配殿
  for (const side of [-1, 1]) {
    localBox(g, [3.35, 2.85, 3.8], [side * 2.925, 1.42, 4.2], lm.palaceRedWall);
    localBox(g, [0.14, 2.32, 1.16], [side * 1.15, 1.20, 3.85], lm.vermilionTimber, side * 0.24);
  }
  localBox(g, [2.52, 0.52, 3.8], [0, 2.59, 4.2], lm.palaceRedWall);
  for (const wx of [-3.0, 3.0]) {
    addMullionedWindowOrDoor(g, { width: 1.45, height: 1.25, pos: [wx, 1.62, 6.13], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.4, 0.50, 0.14], [0, 2.62, 6.18], lm.plaqueDachengMen);
  roof(g, 10.6, 5.1, 1.12, [0, 2.90, 4.2], mats, lm.celadonGlazeRoof);

  for (const sx of [-12.6, 12.6]) {
    const inSign = -Math.sign(sx);
    const faceX = sx + inSign * 2.13;
    const faceRot = inSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    localBox(g, [4.2, 2.75, 15.6], [sx, 1.38, -2.5], lm.whitePlaster);
    addMullionedWindowOrDoor(g, { width: 1.85, height: 2.15, pos: [faceX, 1.12, -2.5], rotY: faceRot, isDoor: true, bays: 3, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
    for (const wz of [-7.2, 2.2]) {
      addMullionedWindowOrDoor(g, { width: 1.85, height: 1.18, pos: [faceX, 1.56, wz], rotY: faceRot, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    }
    for (let kz = -9.0; kz <= 4.0; kz += 3.25) {
      localCyl(g, 0.09, 0.10, 2.75, [sx + inSign * 2.38, 1.38, kz], lm.vermilionTimber, 8);
    }
    localBox(g, [1.85, 0.44, 0.12], [sx + inSign * 2.42, 2.46, -2.5], sx > 0 ? lm.plaqueDongWu : lm.plaqueXiWu, faceRot);
    roof(g, 5.4, 17.0, 1.05, [sx, 2.80, -2.5], mats, lm.greyTileRoof);
  }

  // 4) 汉白玉丹墀月台 + 青铜三足大鼎炉 + 重檐歇山顶「大成宝殿」(z = -6.8)
  localBox(g, [16.8, 1.15, 11.4], [0, 0.58, -6.8], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: -6.8, width: 16.8, depth: 11.4, topY: 1.15 });
  buildSongSteppedApproach(g, { x: 0, zStart: -1.1, yStart: 1.15, zEnd: 1.5, yEnd: 0.08, width: 4.4, withSpiritWay: true });
  // 庭心青铜三足鼎香炉
  localBox(g, [1.35, 0.24, 1.35], [0, 0.12, 1.95], lm.whiteMarble);
  localCyl(g, 0.46, 0.36, 0.62, [0, 0.68, 1.95], lm.bronzeBell, 12);
  for (const lx of [-0.28, 0.28]) localCyl(g, 0.06, 0.05, 0.38, [lx, 0.36, 1.95], lm.bronzeBell, 6);

  const hallY = 1.15;
  localBox(g, [14.2, 4.25, 8.8], [0, hallY + 2.12, -6.8], lm.palaceRedWall);
  for (const mx of [-2.6, 0, 2.6]) {
    addMullionedWindowOrDoor(g, { width: 2.0, height: 2.95, pos: [mx, hallY + 1.52, -2.38], isDoor: true, bays: 4 });
  }
  for (const wx of [-5.2, 5.2]) {
    addMullionedWindowOrDoor(g, { width: 1.7, height: 1.65, pos: [wx, hallY + 2.12, -2.38], isDoor: false, bays: 4 });
  }
  for (let px = -6.8; px <= 6.8; px += 2.72) {
    localCyl(g, 0.15, 0.17, 4.25, [px, hallY + 2.12, -2.32], lm.vermilionTimber, 10);
    localCyl(g, 0.15, 0.17, 4.25, [px, hallY + 2.12, -11.28], lm.vermilionTimber, 10);
  }
  addDougongBracketRow(g, { span: 13.6, x: 0, y: hallY + 3.22, z: -2.32, rotY: 0, count: 9, scale: 0.85, mat: lm.vermilionTimber });
  localBox(g, [3.35, 0.72, 0.16], [0, hallY + 3.85, -2.18], lm.cedarTimber);
  localBox(g, [3.10, 0.56, 0.19], [0, hallY + 3.85, -2.16], lm.plaqueDachengDian);
  roof(g, 16.6, 11.2, 1.55, [0, hallY + 3.45, -6.8], mats, lm.celadonGlazeRoof);
  roof(g, 14.8, 9.6, 2.35, [0, hallY + 4.95, -6.8], mats, lm.celadonGlazeRoof);

  // 5) 后进二层「尊經閣」(z = -17.2，补齐一层格扇大门与花窗 + 二层繁体自右向左匾额)
  localBox(g, [12.4, 5.2, 5.6], [0, 2.60, -17.2], lm.cedarTimber);
  addMullionedWindowOrDoor(g, { width: 2.2, height: 2.25, pos: [0, 1.18, -14.38], isDoor: true, bays: 4 });
  for (const lx of [-3.4, 3.4]) {
    addMullionedWindowOrDoor(g, { width: 2.0, height: 1.28, pos: [lx, 1.58, -14.38], isDoor: false, bays: 3 });
  }
  for (const ux of [-3.4, 0, 3.4]) {
    addMullionedWindowOrDoor(g, { width: 2.2, height: 1.35, pos: [ux, 3.95, -14.38], isDoor: false, bays: 4 });
  }
  localBox(g, [2.6, 0.52, 0.14], [0, 4.92, -14.28], lm.plaqueZunjingGe);
  roof(g, 14.0, 7.0, 1.15, [0, 2.85, -17.2], mats, lm.greyTileRoof);
  roof(g, 13.2, 6.4, 1.95, [0, 5.25, -17.2], mats, lm.celadonGlazeRoof);

  for (const [sx, sz, syaw, sd] of [[-3.2, 0.8, 0.6, 11], [3.1, 0.6, -0.7, 23], [0, 7.6, 0, 37]]) {
    const scholar = buildSongFigure({ role: 'scholar', carrying: false, scale: 1.0, seed: sd });
    scholar.position.set(sx, 0.10, sz);
    scholar.rotation.y = syaw;
    g.add(scholar);
  }
  if (pine) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [lx, lz] of [[-7.6, 1.8], [7.6, 1.8], [-7.8, 13.5], [7.8, 13.5]]) {
      const wx = x + (lx * c + lz * s) * scale;
      const wz = z + (-lx * s + lz * c) * scale;
      pine(parent, wx, baseG + 0.08, wz, 1.08 * scale, mats);
    }
  }

  const halfExt = Math.max(compW, compL) * 0.5 + 2;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 0.8,
    yaw,
    kind: 'confucian-temple',
    ref: g,
  });
  // 仅对大成殿、尊经阁与东西两庑实墙设碰撞体，开放棂星门、泮池庭院与丹墀踏道自由步入！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, hallY - 0.1, -6.8, 14.0, 6.8, 8.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, -0.2, -17.2, 12.2, 7.2, 5.4);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -11.4, -0.2, -2.5, 4.2, 3.8, 15.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 11.4, -0.2, -2.5, 4.2, 3.8, 15.8);

  return { group: g, x, z, kind: 'confucian-temple' };
}

// ============================================================================
// 4. 北宋三进「州县官衙（县衙/知州衙）」（八字照壁 + 肃静回避牌 + 石狮 + 鸣冤鼓亭 -> 仪门 -> 戒石坊 -> 六曹科房 -> 重檐正堂 -> 二堂清风楼）
// 局部坐标系：+Z 朝南临街正门，-Z 为北后堂清风楼
// ============================================================================
export function buildSongYamenCompound({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders: { roof },
}) {
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.6) return null;

  const compW = 32 * scale, compL = 42 * scale;
  const g = new THREE.Group();
  g.name = 'song-yamen-compound';
  g.position.set(x, baseG, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 整体深扎青石大院地坪
  localBox(g, [32, 2.0, 42], [0, -0.92, 0], lm.slatePave);
  const wallH = 2.75;
  for (const sx of [-15.6, 15.6]) {
    localBox(g, [0.40, wallH, 36.0], [sx, wallH * 0.5, -2.5], lm.whitePlaster);
    localBox(g, [0.60, 0.20, 36.4], [sx, wallH + 0.10, -2.5], lm.greyTileRoof);
  }
  localBox(g, [31.6, wallH, 0.40], [0, wallH * 0.5, -20.5], lm.whitePlaster);

  // 1) 衙前广场：青砖八字照壁 (z = +20.2) + 双石狮 + 左右「登闻鸣冤鼓亭」与「申明亭」+ 「肃静」「回避」金字仪仗虎头牌！
  localBox(g, [10.8, 3.35, 0.52], [0, 1.68, 20.2], lm.ashlarStone);
  localBox(g, [8.4, 1.85, 0.58], [0, 1.72, 20.2], lm.whiteMarble);
  roof(g, 11.8, 1.45, 0.62, [0, 3.38, 20.2], mats, lm.greyTileRoof);
  for (const sx of [-6.4, 6.4]) {
    const wing = localBox(g, [3.2, 2.85, 0.46], [sx, 1.42, 19.6], lm.ashlarStone, sx < 0 ? 0.38 : -0.38);
    void wing;
  }

  // 三间乌头大门/头门 (z = +14.2，中辟 2.9m 真实敞开通透门洞 + 八字内启朱漆大门扇 + 次间直棂窗与官署金匾)
  for (const side of [-1, 1]) {
    localBox(g, [3.75, 3.35, 4.2], [side * 3.325, 1.68, 14.2], lm.cedarTimber);
    localBox(g, [0.16, 2.65, 1.38], [side * 1.34, 1.36, 13.75], lm.vermilionTimber, side * 0.24);
  }
  localBox(g, [2.92, 0.62, 4.2], [0, 3.04, 14.2], lm.cedarTimber);
  for (const wx of [-3.4, 3.4]) {
    addMullionedWindowOrDoor(g, { width: 1.65, height: 1.28, pos: [wx, 1.72, 16.33], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.85, 0.62, 0.14], [0, 3.05, 16.36], lm.cedarTimber);
  localBox(g, [2.62, 0.48, 0.16], [0, 3.05, 16.38], lm.plaqueYamenGate);
  roof(g, 12.2, 5.6, 1.35, [0, 3.42, 14.2], mats, lm.greyTileRoof);
  for (const sx of [-9.8, 9.8]) {
    localBox(g, [8.4, wallH, 0.40], [sx, wallH * 0.5, 14.2], lm.whitePlaster);
  }
  addSongGuardianLionPair(g, 17.0, 2.8, 1.0, lm.whiteMarble);
  addSongDrumStonePair(g, 16.35, 1.65, 0.90, lm.whiteMarble);

  // 衙门前朱漆木座「肅靜」「迴避」繁体金字虎头仪仗牌（左右共 4 面）
  for (const [px, isSolemn] of [[-5.2, true], [-3.8, false], [3.8, false], [5.2, true]]) {
    localBox(g, [0.58, 0.16, 0.46], [px, 0.08, 16.5], lm.cedarTimber);
    localCyl(g, 0.035, 0.04, 1.65, [px, 0.90, 16.5], lm.vermilionTimber, 6);
    localBox(g, [0.58, 0.92, 0.08], [px, 1.52, 16.5], isSolemn ? lm.plaqueYamenSolemn : lm.plaqueYamenAvoid);
  }

  // 西侧登闻鸣冤鼓亭（内设朱红鸣冤大鼓）+ 东侧申明亭（内立教化榜碑）
  for (const [sx, hasDrum] of [[-8.6, true], [8.6, false]]) {
    for (const px of [-1.15, 1.15]) for (const pz of [-1.15, 1.15]) {
      localCyl(g, 0.08, 0.09, 2.55, [sx + px, 1.28, 17.4 + pz], lm.vermilionTimber, 8);
    }
    roof(g, 3.3, 3.3, 0.98, [sx, 2.58, 17.4], mats, lm.greyTileRoof);
    if (hasDrum) {
      localCyl(g, 0.56, 0.56, 0.72, [sx, 1.28, 17.4], lm.crimsonDrum, 14, [Math.PI * 0.5, 0, 0]);
      localCyl(g, 0.52, 0.52, 0.75, [sx, 1.28, 17.4], lm.drumHide, 14, [Math.PI * 0.5, 0, 0]);
    } else {
      localBox(g, [1.25, 1.55, 0.14], [sx, 0.96, 17.4], lm.plaqueJieshiStele);
    }
  }

  // 衙门前分班肃立执水火棍的值守衙役！
  for (const sx of [-4.5, 4.5]) {
    const bailiff = buildSongFigure({ role: 'bailiff', carrying: false, scale: 1.02, seed: sx < 0 ? 19 : 29 });
    bailiff.position.set(sx, 0.08, 17.3);
    g.add(bailiff);
  }

  // 2) 二进仪门 (z = +6.8，中辟 2.4m 敞开仪门通道 + 两侧内启朱红隔扇门与「儀門」匾额)
  for (const side of [-1, 1]) {
    localBox(g, [2.90, 2.65, 3.0], [side * 2.65, 1.32, 6.8], lm.vermilionTimber);
    localBox(g, [0.13, 2.15, 1.10], [side * 1.12, 1.12, 6.45], lm.vermilionTimber, side * 0.24);
    addMullionedWindowOrDoor(g, { width: 1.55, height: 2.05, pos: [side * 2.65, 1.10, 8.33], rotY: 0, isDoor: true, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.42, 0.48, 3.0], [0, 2.41, 6.8], lm.vermilionTimber);
  localBox(g, [2.1, 0.46, 0.12], [0, 2.45, 8.36], lm.plaqueYiMen);
  roof(g, 9.6, 4.2, 0.95, [0, 2.70, 6.8], mats, lm.greyTileRoof);

  // 戒石亭坊（「尔俸尔禄，民膏民脂，下民易虐，上天难欺」北宋太宗戒石铭！）
  for (const px of [-1.25, 1.25]) {
    localCyl(g, 0.11, 0.12, 2.65, [px, 1.32, 1.4], lm.whiteMarble, 8);
  }
  localBox(g, [1.45, 1.55, 0.24], [0, 0.85, 1.4], lm.whiteMarble);
  localBox(g, [1.15, 1.25, 0.28], [0, 0.88, 1.4], lm.plaqueJieshiStele);
  roof(g, 3.4, 2.2, 0.78, [0, 2.68, 1.4], mats, lm.greyTileRoof);

  // 东西六曹科房廊庑（补齐门窗、廊柱与六曹繁体自右向左木牌）
  for (const sx of [-12.0, 12.0]) {
    const inSign = -Math.sign(sx);
    const faceX = sx + inSign * 2.13;
    const faceRot = inSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    localBox(g, [4.2, 2.65, 14.8], [sx, 1.32, -0.5], lm.whitePlaster);
    for (const dz of [-4.6, 3.6]) {
      addMullionedWindowOrDoor(g, { width: 1.75, height: 2.08, pos: [faceX, 1.08, dz], rotY: faceRot, isDoor: true, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    }
    addMullionedWindowOrDoor(g, { width: 2.2, height: 1.18, pos: [faceX, 1.52, -0.5], rotY: faceRot, isDoor: false, bays: 4, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    for (let kz = -7.0; kz <= 6.0; kz += 3.25) {
      localCyl(g, 0.085, 0.095, 2.65, [sx + inSign * 2.35, 1.32, kz], lm.cedarTimber, 8);
    }
    localBox(g, [1.95, 0.42, 0.12], [sx + inSign * 2.38, 2.36, -0.5], sx > 0 ? lm.plaqueYamenEast : lm.plaqueYamenWest, faceRot);
    roof(g, 5.4, 16.2, 0.98, [sx, 2.70, -0.5], mats, lm.greyTileRoof);
  }

  // 3) 崇台重檐「可步入精装 · 亲民正堂大殿」(z = -7.6，中空四壁 + 4.2m 大敞朱门 + 明镜高悬公堂/包公三铡/太师椅/暖光宫灯！) + 三进「二堂·清風樓」(z = -16.8)
  localBox(g, [15.6, 0.96, 9.8], [0, 0.48, -7.6], lm.ashlarStone);
  registerWalkablePlatform(g, { x: 0, z: -7.6, width: 15.6, depth: 9.8, topY: 0.96, baseY: 0.0 });
  buildSongSteppedApproach(g, { x: 0, zStart: -2.7, yStart: 0.96, zEnd: -1.1, yEnd: 0.06, width: 4.4, withSpiritWay: false });
  const hallY = 0.96;
  const wallThick = 0.38;
  // 中空大殿四壁（北背墙 + 东西侧墙 + 南前墙中辟 4.2m 宽阔敞门洞！）
  localBox(g, [13.6, 3.85, wallThick], [0, hallY + 1.92, -11.42], lm.whitePlaster);
  localBox(g, [wallThick, 3.85, 8.0], [-6.61, hallY + 1.92, -7.6], lm.whitePlaster);
  localBox(g, [wallThick, 3.85, 8.0], [6.61, hallY + 1.92, -7.6], lm.whitePlaster);
  for (const side of [-1, 1]) {
    localBox(g, [4.7, 3.85, wallThick], [side * 4.45, hallY + 1.92, -3.79], lm.whitePlaster);
  }
  localBox(g, [4.2, 0.88, wallThick], [0, hallY + 3.41, -3.79], lm.vermilionTimber); // 敞门额枋过梁
  addOpenCarvedDoors(g, { cx: 0, floorY: hallY, doorZ: -3.79, openWidth: 4.0, doorHeight: 2.95, inwardSign: -1 });
  furnishYamenCourtroom(g, { cx: 0, floorY: hallY, cz: -7.6, width: 13.4, depth: 7.8, height: 3.85, plaqueMat: lm.plaqueMingjing, withPointLight: scale >= 1.4 });
  for (const wx of [-5.0, 5.0]) {
    addMullionedWindowOrDoor(g, { width: 1.65, height: 1.48, pos: [wx, hallY + 1.92, -3.57], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  for (const px of [-6.4, -3.4, -2.18, 2.18, 3.4, 6.4]) {
    localCyl(g, 0.14, 0.16, 3.85, [px, hallY + 1.92, -3.55], lm.vermilionTimber, 9);
  }
  localBox(g, [3.15, 0.62, 0.16], [0, hallY + 3.45, -3.40], lm.cedarTimber);
  localBox(g, [2.92, 0.48, 0.18], [0, hallY + 3.45, -3.38], lm.plaqueMingjing);
  roof(g, 15.8, 10.2, 1.05, [0, hallY + 3.15, -7.6], mats, lm.greyTileRoof);
  roof(g, 14.0, 8.8, 1.65, [0, hallY + 4.45, -7.6], mats, lm.celadonGlazeRoof);

  // 后进二层「清風樓」（补齐一层正门与次间花窗 + 二层细棂花窗、横匾与九脊歇山飞檐）
  localBox(g, [11.6, 4.95, 5.2], [0, 2.48, -16.8], lm.cedarTimber);
  addMullionedWindowOrDoor(g, { width: 2.1, height: 2.20, pos: [0, 1.15, -14.18], isDoor: true, bays: 4 });
  for (const lx of [-3.1, 3.1]) {
    addMullionedWindowOrDoor(g, { width: 1.95, height: 1.22, pos: [lx, 1.52, -14.18], isDoor: false, bays: 3 });
  }
  for (const ux of [-3.1, 0, 3.1]) {
    addMullionedWindowOrDoor(g, { width: 2.1, height: 1.25, pos: [ux, 3.78, -14.18], isDoor: false, bays: 4 });
  }
  localBox(g, [2.45, 0.48, 0.14], [0, 4.68, -14.10], lm.plaqueQingfeng);
  roof(g, 13.0, 6.4, 1.10, [0, 2.68, -16.8], mats, lm.greyTileRoof);
  roof(g, 12.4, 6.0, 1.85, [0, 5.02, -16.8], mats, lm.greyTileRoof);

  const halfExt = Math.max(compW, compL) * 0.5 + 2;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 0.8,
    yaw,
    kind: 'yamen-compound',
    ref: g,
  });
  // 1) 正堂实体青石台基墩体（严防从台基侧面/底下穿模！）+ 分片四壁碰撞体（中辟 4.2m 宽阔敞门洞，主角可直接踏步入公堂观瞻包公断案陈设！）
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, -0.35, -7.6, 15.0, hallY + 0.14, 9.2);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, hallY - 0.05, -11.42, 13.6, 4.2, 0.55); // 北背墙
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -6.61, hallY - 0.05, -7.6, 0.55, 4.2, 8.0); // 西侧墙
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 6.61, hallY - 0.05, -7.6, 0.55, 4.2, 8.0);  // 东侧墙
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -4.45, hallY - 0.05, -3.79, 4.6, 4.2, 0.55); // 南前左墙
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 4.45, hallY - 0.05, -3.79, 4.6, 4.2, 0.55);  // 南前右墙
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, hallY + 3.65, -7.6, 14.0, 2.8, 8.6);      // 大殿屋顶防飞穿
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, -0.2, -16.8, 11.4, 6.8, 5.0);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -10.8, -0.2, -0.5, 4.2, 3.6, 15.0);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 10.8, -0.2, -0.5, 4.2, 3.6, 15.0);

  return { group: g, x, y: baseG, z, scale, yaw, kind: 'yamen-compound' };
}

// ============================================================================
// 5. 北宋风雅「青楼彩馆 · 彩楼欢门绮罗花楼」（《东京梦华录》翠红花馆规制）
// 涵盖：三间彩帛欢门花障牌坊 + 三层重檐雕梁平坐美人靠主楼 + 丝竹琴轩 + 太湖石绯桃雅院 + 琵琶歌伎与风流文士！
// 局部坐标系：+Z 朝向临街/临湖正门，可通过 yaw 与 scale 灵活落位三大雄城
// ============================================================================
export function buildSongPleasurePavilion({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders = {},
  seed = 77,
}) {
  void mats;
  void builders;
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.65) return null;

  const compW = 24 * scale, compL = 18 * scale;
  const g = new THREE.Group();
  g.name = 'song-pleasure-pavilion-qinglou';
  g.position.set(x, baseG + 0.10, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 青石雕栏台基与粉墙漏窗曲院矮垣
  localBox(g, [24.0, 2.2, 18.0], [0, -1.05, 0], lm.slatePave);
  localBox(g, [23.6, 0.24, 17.6], [0, 0.08, 0], lm.whiteMarble);
  for (const sx of [-11.5, 11.5]) {
    localBox(g, [0.34, 2.25, 16.8], [sx, 1.15, 0], lm.whitePlaster);
    localBox(g, [0.52, 0.18, 17.1], [sx, 2.32, 0], lm.celadonGlazeRoof);
  }
  localBox(g, [23.4, 2.35, 0.36], [0, 1.20, -8.5], lm.whitePlaster);
  localBox(g, [23.7, 0.18, 0.54], [0, 2.42, -8.5], lm.celadonGlazeRoof);
  for (const sx of [-8.2, 8.2]) {
    localBox(g, [6.8, 2.15, 0.34], [sx, 1.10, 8.5], lm.whitePlaster);
    localBox(g, [7.0, 0.18, 0.52], [sx, 2.22, 8.5], lm.celadonGlazeRoof);
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.12, 2.05, 1.15], [side * 2.25, 1.08, 7.95], lm.vermilionTimber, side * 0.32);
  }

  // 1) 门前北宋标志性「彩楼欢门花障」大牌坊 (z = +8.6) + 双高竿迎风锦绣「花幌」招牌！
  for (const px of [-3.4, -1.75, 1.75, 3.4]) {
    const ph = Math.abs(px) < 2.2 ? 5.25 : 4.25;
    localCyl(g, 0.09, 0.11, ph, [px, ph * 0.5, 8.6], lm.vermilionTimber, 8);
  }
  // 交叉菱格金竹欢门花束与绛纱彩帛披红
  for (const sx of [-1.1, 1.1]) {
    localCyl(g, 0.045, 0.045, 3.2, [sx, 3.65, 8.72], lm.goldPlaque, 6, [0, 0, sx > 0 ? 0.42 : -0.42]);
    localBox(g, [1.35, 0.52, 0.10], [sx * 1.45, 3.55, 8.76], lm.roseSilk, 0);
  }
  localBox(g, [7.2, 0.22, 0.24], [0, 4.05, 8.6], lm.vermilionTimber);
  localBox(g, [3.35, 0.72, 0.16], [0, 4.65, 8.68], lm.cedarTimber);
  localBox(g, [3.10, 0.58, 0.19], [0, 4.65, 8.70], lm.plaqueCourtesan);
  addCurvedHallRoof(g, 5.4, 2.15, 0.96, [0, 5.28, 8.6], lm.celadonGlazeRoof);
  addCurvedHallRoof(g, 2.95, 1.68, 0.68, [-2.75, 4.22, 8.6], lm.celadonGlazeRoof);
  addCurvedHallRoof(g, 2.95, 1.68, 0.68, [2.75, 4.22, 8.6], lm.celadonGlazeRoof);

  // 门外高挑绣金绯红「翠袖绮罗花幌」与立式名牌
  localCyl(g, 0.055, 0.075, 7.6, [4.55, 3.8, 9.15], lm.vermilionTimber, 8);
  localBox(g, [1.45, 0.07, 0.07], [5.18, 7.35, 9.15], lm.goldPlaque);
  localBox(g, [1.02, 2.25, 0.05], [5.25, 6.12, 9.15], lm.bannerCourtesan);
  localBox(g, [0.38, 1.75, 0.09], [-3.85, 1.72, 8.85], lm.plaqueCourtesanVert);

  // 2) 中轴三层重檐雕梁画栋「绮罗主楼」(z = -1.8，宽 14.8m × 深 7.8m，三层平坐美人靠 + 绛纱暖窗 + 四面格扇门)
  const w1 = 14.8, d1 = 7.8, h1 = 3.25, mz = -1.8;
  localBox(g, [w1 + 0.8, 0.45, d1 + 0.8], [0, 0.22, mz], lm.whiteMarble);
  localBox(g, [w1 - 0.5, h1, d1 - 0.5], [0, 0.45 + h1 * 0.5, mz], lm.whitePlaster);
  for (let px = -6.8; px <= 6.8; px += 3.4) {
    localCyl(g, 0.12, 0.14, h1, [px, 0.45 + h1 * 0.5, mz + d1 * 0.5 - 0.12], lm.vermilionTimber, 9);
    localCyl(g, 0.12, 0.14, h1, [px, 0.45 + h1 * 0.5, mz - d1 * 0.5 + 0.12], lm.vermilionTimber, 9);
  }
  for (const mx of [-3.4, 0, 3.4]) {
    addMullionedWindowOrDoor(g, {
      width: mx === 0 ? 2.35 : 2.05,
      height: mx === 0 ? 2.55 : 1.58,
      pos: [mx, 0.45 + (mx === 0 ? 1.32 : 1.85), mz + d1 * 0.5 - 0.22],
      rotY: 0,
      isDoor: mx === 0,
      bays: 4,
      frameMat: lm.vermilionTimber,
      glowMat: lm.roseSilkGlow,
    });
    addMullionedWindowOrDoor(g, {
      width: 1.95,
      height: mx === 0 ? 2.35 : 1.45,
      pos: [mx, 0.45 + (mx === 0 ? 1.22 : 1.78), mz - d1 * 0.5 + 0.22],
      rotY: Math.PI,
      isDoor: mx === 0,
      bays: 4,
      frameMat: lm.vermilionTimber,
      glowMat: lm.roseSilkGlow,
    });
  }
  // 檐下绯红纱幔披挂与镂空雕花倒挂楣子
  for (const sx of [-5.1, -1.7, 1.7, 5.1]) {
    localBox(g, [1.45, 0.42, 0.06], [sx, 0.45 + h1 - 0.35, mz + d1 * 0.5 + 0.05], lm.roseSilk);
    localBox(g, [2.85, 0.16, 0.08], [sx, 0.45 + h1 - 0.12, mz + d1 * 0.5 + 0.08], lm.cedarTimber);
  }
  addDougongBracketRow(g, { span: w1 - 0.6, x: 0, y: 0.45 + h1 - 0.18, z: mz + d1 * 0.5, rotY: 0, count: 9, scale: 0.82, mat: lm.vermilionTimber });
  addCurvedHallRoof(g, w1 + 2.2, d1 + 2.0, 1.02, [0, 0.45 + h1 + 0.08, mz], lm.celadonGlazeRoof);

  // 二层外挑「平坐美人靠」歌舞回廊 + 描金大匾
  const y2 = 0.45 + h1 + 0.45, h2 = 2.75, w2 = 13.4, d2 = 6.8;
  localBox(g, [w2 + 1.4, 0.16, d2 + 1.4], [0, y2, mz], lm.lightCedar);
  localBox(g, [w2, h2, d2], [0, y2 + h2 * 0.5, mz], lm.vermilionTimber);
  for (const ux of [-4.2, -1.4, 1.4, 4.2]) {
    addMullionedWindowOrDoor(g, {
      width: 2.15,
      height: 1.48,
      pos: [ux, y2 + 1.48, mz + d2 * 0.5 + 0.03],
      rotY: 0,
      isDoor: false,
      bays: 4,
      frameMat: lm.cedarTimber,
      glowMat: lm.roseSilkGlow,
    });
    addMullionedWindowOrDoor(g, {
      width: 1.95,
      height: 1.38,
      pos: [ux, y2 + 1.48, mz - d2 * 0.5 - 0.03],
      rotY: Math.PI,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.roseSilkGlow,
    });
  }
  addDougongBracketRow(g, { span: w2 - 0.4, x: 0, y: y2 + h2 - 0.20, z: mz + d2 * 0.5, rotY: 0, count: 8, scale: 0.80, mat: lm.goldPlaque });
  // 二层美人靠朱红雕栏（鹅颈靠背栏杆 + 雕花望柱）与高悬金匾
  localBox(g, [w2 + 1.36, 0.09, 0.09], [0, y2 + 0.78, mz + d2 * 0.5 + 0.66], lm.vermilionTimber);
  localBox(g, [w2 + 1.36, 0.24, 0.07], [0, y2 + 0.36, mz + d2 * 0.5 + 0.66], lm.roseSilk);
  for (let rx = -6.4; rx <= 6.41; rx += 1.6) {
    localBox(g, [0.10, 0.86, 0.10], [rx, y2 + 0.46, mz + d2 * 0.5 + 0.66], lm.vermilionTimber);
  }
  localBox(g, [3.35, 0.66, 0.14], [0, y2 + h2 - 0.12, mz + d2 * 0.5 + 0.52], lm.cedarTimber);
  localBox(g, [3.12, 0.52, 0.16], [0, y2 + h2 - 0.12, mz + d2 * 0.5 + 0.54], lm.plaqueCourtesan);
  addCurvedHallRoof(g, w2 + 2.4, d2 + 2.3, 1.12, [0, y2 + h2 + 0.10, mz], lm.celadonGlazeRoof);

  // 三层凌波清音飞阁
  const y3 = y2 + h2 + 0.52, h3 = 2.35, w3 = 9.6, d3 = 5.2;
  localBox(g, [w3 + 0.9, 0.15, d3 + 0.9], [0, y3, mz], lm.lightCedar);
  localBox(g, [w3, h3, d3], [0, y3 + h3 * 0.5, mz], lm.vermilionTimber);
  for (const [fz, fry] of [[mz + d3 * 0.5 + 0.03, 0], [mz - d3 * 0.5 - 0.03, Math.PI]]) {
    addMullionedWindowOrDoor(g, {
      width: w3 * 0.76,
      height: 1.28,
      pos: [0, y3 + 1.28, fz],
      rotY: fry,
      isDoor: false,
      bays: 5,
      frameMat: lm.goldPlaque,
      glowMat: lm.roseSilkGlow,
    });
  }
  addDougongBracketRow(g, { span: w3 - 0.4, x: 0, y: y3 + h3 - 0.18, z: mz + d3 * 0.5, rotY: 0, count: 6, scale: 0.76, mat: lm.goldPlaque });
  addCurvedHallRoof(g, w3 + 2.7, d3 + 2.5, 2.02, [0, y3 + h3 + 0.10, mz], lm.celadonGlazeRoof);

  // 仅在干爽陆地院落上方悬挂暖光宫灯（严格检验地面高度杜绝水面悬灯告警）
  if (baseG >= 1.2) {
    for (const lx of [-5.8, -2.2, 2.2, 5.8]) {
      localCyl(g, 0.16, 0.14, 0.36, [lx, y2 + 0.12, mz + d2 * 0.5 + 0.72], lm.lanternGlow, 8);
    }
  }

  // 3) 东侧「丝竹琴轩」飞檐水榭小阁 + 翡翠荷花锦鲤池 + 西侧真实镂孔「太湖奇石绯桃春苑」！
  localBox(g, [4.2, 0.24, 3.0], [8.2, 0.12, 1.2], lm.ashlarStone);
  localBox(g, [3.6, 0.12, 2.4], [8.2, 0.20, 1.2], lm.panPoolJade);
  for (const [lx, lz] of [[7.3, 0.8], [8.6, 1.5], [9.1, 0.6]]) {
    localCyl(g, 0.28, 0.26, 0.03, [lx, 0.28, lz], lm.willowGreen, 9);
  }
  for (const px of [-1.5, 1.5]) for (const pz of [-1.5, 1.5]) {
    localCyl(g, 0.085, 0.095, 2.65, [8.2 + px, 1.42, 4.6 + pz], lm.vermilionTimber, 8);
  }
  localBox(g, [3.4, 0.24, 3.4], [8.2, 0.22, 4.6], lm.whiteMarble);
  localBox(g, [2.6, 0.52, 0.09], [8.2, 0.56, 3.05], lm.vermilionTimber);
  addCurvedHallRoof(g, 4.6, 4.6, 1.32, [8.2, 2.78, 4.6], lm.celadonGlazeRoof);

  // 西院真实多孔奇峭太湖石叠山与虬枝分叉盛放绯桃树（多层扁展花枝簇，拒绝光滑圆球）
  addCraggyCliffBoulders(g, -7.9, 0.85, 4.7, { count: 4, spreadX: 0.95, spreadZ: 0.85, scale: 1.08, seed: seed + 11 });
  localCyl(g, 0.11, 0.18, 1.55, [-8.6, 0.78, 3.2], lm.cedarTimber, 7, [0.10, 0, -0.14]);
  for (const [bAngX, bAngZ, bOffX, bOffZ] of [[-0.45, -0.42, -0.45, -0.35], [0.42, 0.38, 0.42, 0.32], [0.18, -0.48, -0.38, 0.25]]) {
    localCyl(g, 0.055, 0.09, 1.25, [-8.6 + bOffX, 1.82, 3.2 + bOffZ], lm.cedarTimber, 6, [bAngX, 0, bAngZ]);
  }
  for (const [bx, by, bz, br, ry] of [
    [-8.6, 2.58, 3.2, 0.78, 0.2], [-7.85, 2.32, 3.65, 0.68, 1.1], [-9.25, 2.28, 2.75, 0.66, 2.0],
    [-8.95, 2.48, 3.72, 0.58, 0.7], [-8.05, 2.18, 2.68, 0.56, 1.6], [-8.55, 2.86, 3.15, 0.54, 2.5],
  ]) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 1), lm.peachBlossomPink);
    crown.position.set(bx, by, bz);
    crown.rotation.y = ry;
    crown.scale.set(1.45, 0.44, 1.32);
    g.add(crown);
  }

  // 人物点睛：二层美人靠凭栏怀抱琵琶/执纨扇佳人 + 门前迎客歌姬与寻芳文士
  const balconyLadyA = buildSongFigure({ role: 'lady', scale: 1.0, seed: seed + 2 });
  balconyLadyA.position.set(-1.6, y2 + 0.08, mz + d2 * 0.5 + 0.32);
  g.add(balconyLadyA);
  const balconyLadyB = buildSongFigure({ role: 'lady', scale: 0.98, seed: seed + 5 });
  balconyLadyB.position.set(1.8, y2 + 0.08, mz + d2 * 0.5 + 0.32);
  balconyLadyB.rotation.y = -0.25;
  g.add(balconyLadyB);

  const hostLady = buildSongFigure({ role: 'lady', scale: 1.0, seed: seed + 8 });
  hostLady.position.set(-1.3, 0.20, 6.8);
  hostLady.rotation.y = 0.28;
  g.add(hostLady);
  const guestScholar = buildSongFigure({ role: 'scholar', scale: 1.02, seed: seed + 13 });
  guestScholar.position.set(1.2, 0.20, 7.1);
  guestScholar.rotation.y = -0.42;
  g.add(guestScholar);

  const halfExt = Math.max(compW, compL) * 0.5 + 1.8;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 1.2,
    yaw,
    kind: 'pleasure-pavilion',
    ref: g,
  });
  colliders.push({
    type: 'box',
    min: [x - compW * 0.48, baseG - 0.5, z - compL * 0.48],
    max: [x + compW * 0.48, baseG + (y3 + h3 + 2.0) * scale, z + compL * 0.48],
  });

  return { group: g, x, z, kind: 'pleasure-pavilion', topY: baseG + (y3 + h3 + 2.0) * scale };
}

// ============================================================================
// 6. 北宋市井「瓦舍勾栏大戏台」（《东京梦华录》瓦子勾栏演艺院落）
// 涵盖：彩绘勾栏招子牌门 + 飞檐藻井万年戏台（出将入相屏风/堂鼓/伶人献艺）+ 东西看棚茶座与喝彩看客！
// ============================================================================
export function buildSongWasheTheater({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders = {},
  seed = 109,
}) {
  void mats;
  void builders;
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.65) return null;

  const compW = 22 * scale, compL = 16 * scale;
  const g = new THREE.Group();
  g.name = 'song-washe-goulan-theater';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 青石铺装演艺庭院与竹木粉墙勾栏围垣
  localBox(g, [22.0, 2.0, 16.0], [0, -0.95, 0], lm.slatePave);
  for (const sx of [-10.6, 10.6]) {
    localBox(g, [0.34, 2.15, 15.2], [sx, 1.08, 0], lm.whitePlaster);
    localBox(g, [0.50, 0.16, 15.5], [sx, 2.22, 0], lm.greyTileRoof);
  }
  localBox(g, [21.6, 2.35, 0.36], [0, 1.18, -7.6], lm.whitePlaster);
  for (const sx of [-7.4, 7.4]) {
    localBox(g, [6.6, 2.10, 0.34], [sx, 1.05, 7.6], lm.whitePlaster);
    localBox(g, [6.8, 0.16, 0.50], [sx, 2.16, 7.6], lm.greyTileRoof);
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.12, 2.00, 1.10], [side * 2.15, 1.05, 7.08], lm.vermilionTimber, side * 0.32);
  }

  // 1) 勾栏彩绘正门牌楼 (z = +7.6) + 左右双高竿「杂剧百戏招子」大旗幌！
  for (const px of [-2.4, 2.4]) {
    localCyl(g, 0.10, 0.12, 4.65, [px, 2.32, 7.6], lm.vermilionTimber, 8);
  }
  localBox(g, [5.4, 0.22, 0.22], [0, 3.85, 7.6], lm.vermilionTimber);
  localBox(g, [2.85, 0.62, 0.16], [0, 4.35, 7.68], lm.cedarTimber);
  localBox(g, [2.62, 0.48, 0.18], [0, 4.35, 7.70], lm.plaqueOpera);
  addCurvedHallRoof(g, 6.6, 2.05, 0.94, [0, 4.78, 7.6], lm.celadonGlazeRoof);
  for (const side of [-1, 1]) {
    const bx = side * 3.85;
    localCyl(g, 0.05, 0.065, 6.4, [bx, 3.2, 8.2], lm.cedarTimber, 7);
    localBox(g, [1.18, 0.06, 0.06], [bx + side * 0.52, 6.18, 8.2], lm.cedarTimber);
    localBox(g, [0.88, 1.92, 0.04], [bx + side * 0.56, 5.12, 8.2], lm.bannerOpera);
  }

  // 2) 北侧高筑青石须弥座「飞檐歇山万年大戏台」(z = -3.6)
  localBox(g, [9.2, 1.18, 6.2], [0, 0.59, -3.6], lm.ashlarStone);
  localBox(g, [9.5, 0.16, 6.5], [0, 1.22, -3.6], lm.lightCedar);
  // 后台粉墙与朱金屏风（「出将」「入相」双门）
  localBox(g, [8.6, 2.75, 1.85], [0, 1.28 + 1.38, -5.55], lm.whitePlaster);
  localBox(g, [4.6, 2.25, 0.14], [0, 2.42, -4.45], lm.palaceRedWall);
  localBox(g, [2.4, 0.52, 0.14], [0, 3.85, -0.72], lm.cedarTimber);
  localBox(g, [2.2, 0.42, 0.17], [0, 3.85, -0.70], lm.plaqueOpera);
  for (const mx of [-2.9, 2.9]) {
    addMullionedWindowOrDoor(g, { width: 1.35, height: 2.05, pos: [mx, 2.32, -4.55], rotY: 0, isDoor: true, bays: 2, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  for (const px of [-4.1, 4.1]) {
    for (const pz of [-4.45, -0.75]) {
      localCyl(g, 0.12, 0.14, 3.15, [px, 1.28 + 1.58, pz], lm.vermilionTimber, 8);
    }
    localBox(g, [0.10, 0.56, 3.7], [px, 1.62, -2.6], lm.vermilionTimber);
  }
  localBox(g, [8.1, 0.22, 0.08], [0, 4.18, -0.75], lm.vermilionTimber);
  addDougongBracketRow(g, { span: 8.2, x: 0, y: 4.24, z: -0.75, rotY: 0, count: 6, scale: 0.82, mat: lm.goldPlaque });
  localCyl(g, 0.34, 0.38, 0.46, [3.1, 1.72, -1.6], lm.crimsonDrum, 12, [Math.PI * 0.5, 0, 0]);
  addCurvedHallRoof(g, 11.4, 8.4, 2.02, [0, 4.46, -3.2], lm.celadonGlazeRoof);

  // 3) 东西两侧遮阳「看棚廊庑」与中庭八仙品茗看戏桌凳
  for (const sx of [-8.4, 8.4]) {
    const inSign = -Math.sign(sx);
    localBox(g, [3.4, 0.38, 9.6], [sx, 0.19, 1.4], lm.ashlarStone);
    for (const kz of [-2.8, 0, 2.8, 5.6]) {
      localCyl(g, 0.08, 0.09, 2.45, [sx + inSign * 1.45, 1.38, kz], lm.cedarTimber, 7);
    }
    addCurvedHallRoof(g, 4.3, 10.8, 0.92, [sx, 2.68, 1.4], lm.greyTileRoof);
  }
  for (const [tx, tz] of [[-2.6, 2.2], [2.6, 2.2], [0, 4.4]]) {
    localBox(g, [1.25, 0.68, 1.25], [tx, 0.34, tz], lm.cedarTimber);
    localBox(g, [1.15, 0.38, 0.34], [tx, 0.19, tz + 0.95], lm.lightCedar);
  }

  // 戏台献艺伶人与台下看客
  const actorA = buildSongFigure({ role: 'lady', scale: 1.02, seed: seed + 3 });
  actorA.position.set(-1.1, 1.30, -2.4);
  actorA.rotation.y = 0.22;
  g.add(actorA);
  const actorB = buildSongFigure({ role: 'scholar', scale: 1.04, seed: seed + 7 });
  actorB.position.set(1.1, 1.30, -2.3);
  actorB.rotation.y = -0.25;
  g.add(actorB);

  for (const [ax, az, ayaw, role, sd] of [
    [-2.6, 3.25, Math.PI, 'scholar', 15],
    [2.6, 3.25, Math.PI, 'villager', 21],
    [0.2, 5.45, Math.PI + 0.1, 'scholar', 29],
  ]) {
    const aud = buildSongFigure({ role, seated: true, scale: 0.98, seed: seed + sd });
    aud.position.set(ax, 0.08, az);
    aud.rotation.y = ayaw;
    g.add(aud);
  }

  const halfExt = Math.max(compW, compL) * 0.5 + 1.5;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.6,
    depth: compL + 0.8,
    yaw,
    kind: 'washe-theater',
    ref: g,
  });
  colliders.push({
    type: 'box',
    min: [x - compW * 0.48, baseG - 0.5, z - compL * 0.48],
    max: [x + compW * 0.48, baseG + 6.6 * scale, z + compL * 0.48],
  });

  return { group: g, x, z, kind: 'washe-theater' };
}

// ============================================================================
// 7. 城墙马道兵丁列队巡逻 & 城内御街衙役/兵丁巡街控制器
// 支持：① 城墙顶固定/插值高度马道巡逻（rampart=true）；② 城内街道/桥梁贴地巡逻！
// ============================================================================
export function createCityPatrolController({
  parent,
  groundAt,
  heightAt = null,
  rampartRoutes = [], // [{ pts: [[x, y, z], ...], squadSize: 2, speed: 0.68 }]
  streetRoutes = [],  // [{ pts: [[x, z], ...], roles: ['bailiff', 'bailiff'], speed: 0.66, heightAt?: fn }]
  staticGuards = [],  // [{ x, y, z, yaw, role: 'soldier' | 'bailiff', heightAt?: fn }]
  seedBase = 900,
}) {
  const patrolGroup = new THREE.Group();
  patrolGroup.name = 'city-patrols-and-sentries';
  parent.add(patrolGroup);

  const guards = [];
  staticGuards.forEach((sg, idx) => {
    const surfaceAt = sg.heightAt ?? heightAt ?? groundAt;
    const gy = sg.y ?? surfaceAt(sg.x, sg.z);
    if (gy < 0.4) return;
    if (!sg.y && groundAt.collisionGuard?.pointInObstacle(sg.x, sg.z, 0.45, 'walker')) return;
    const fig = buildSongFigure({
      role: sg.role ?? 'soldier',
      carrying: false,
      scale: 1.02,
      seed: seedBase + idx * 7,
    });
    fig.position.set(sg.x, gy, sg.z);
    fig.rotation.y = sg.yaw ?? 0;
    patrolGroup.add(fig);
    guards.push(fig);
  });

  const squads = [];

  const compile3DRoute = (rawPts, is3D) => {
    const segs = [];
    let totalLen = 0;
    for (let i = 1; i < rawPts.length; i++) {
      const a = rawPts[i - 1], b = rawPts[i];
      const ax = a[0], ay = is3D ? a[1] : 0, az = is3D ? a[2] : a[1];
      const bx = b[0], by = is3D ? b[1] : 0, bz = is3D ? b[2] : b[1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      segs.push({ ax, ay, az, bx, by, bz, start: totalLen, len });
      totalLen += len;
    }
    return { segs, totalLen };
  };

  rampartRoutes.forEach((rr, rIdx) => {
    const { segs, totalLen } = compile3DRoute(rr.pts, true);
    if (totalLen < 4) return;
    const squadSize = rr.squadSize ?? 2;
    for (let m = 0; m < squadSize; m++) {
      const walker = buildAnimatedSongWalker({
        role: 'soldier',
        carrying: false,
        hat: false,
        scale: 1.02,
        seed: seedBase + 100 + rIdx * 13 + m * 5,
      });
      patrolGroup.add(walker.group);
      squads.push({
        ...walker,
        role: 'soldier',
        isRampart: true,
        segs,
        totalLen,
        speed: rr.speed ?? 0.66,
        // 同班巡逻兵丁前后相隔 ~2.1m 列队齐步巡城！
        progress: ((rr.initFrac ?? (rIdx * 0.27)) * totalLen + m * 2.15) % (totalLen * 2),
        walkDist: m * 1.4,
      });
    }
  });

  streetRoutes.forEach((sr, sIdx) => {
    const routeHeightAt = sr.heightAt ?? heightAt ?? null;
    const safePts = groundAt.collisionGuard
      ? groundAt.collisionGuard.sanitizeWalkerPolyline(sr.pts, groundAt, {
          clearance: 0.65,
          minGround: 0.45,
          heightAt: routeHeightAt,
        })
      : sr.pts;
    const { segs, totalLen } = compile3DRoute(safePts, false);
    if (totalLen < 6) return;
    const roles = sr.roles ?? ['bailiff', 'bailiff'];
    roles.forEach((role, m) => {
      const walker = buildAnimatedSongWalker({
        role,
        carrying: false,
        hat: false,
        scale: 1.03,
        seed: seedBase + 300 + sIdx * 17 + m * 7,
      });
      patrolGroup.add(walker.group);
      squads.push({
        ...walker,
        role,
        isRampart: false,
        heightAt: routeHeightAt,
        segs,
        totalLen,
        speed: sr.speed ?? 0.68,
        progress: ((sr.initFrac ?? (sIdx * 0.31)) * totalLen + m * 2.1) % (totalLen * 2),
        walkDist: m * 1.6,
      });
    });
  });

  function sampleSmoothStadiumPolyline(segs, totalLen, dist, laneHalfW, isRampart) {
    const turnArcLen = Math.PI * laneHalfW;
    const loopLen = totalLen * 2 + turnArcLen * 2;
    const s = ((dist % loopLen) + loopLen) % loopLen;

    const sampleSeg = (d, dir) => {
      let seg = segs[segs.length - 1];
      for (let i = 0; i < segs.length; i++) {
        if (d <= segs[i].start + segs[i].len || i === segs.length - 1) {
          seg = segs[i];
          break;
        }
      }
      const t = clamp((d - seg.start) / Math.max(0.01, seg.len), 0, 1);
      const bx = THREE.MathUtils.lerp(seg.ax, seg.bx, t);
      const bz = THREE.MathUtils.lerp(seg.az, seg.bz, t);
      const by = isRampart ? THREE.MathUtils.lerp(seg.ay, seg.by, t) : 0;
      const ux = ((seg.bx - seg.ax) / Math.max(0.01, seg.len)) * dir;
      const uz = ((seg.bz - seg.az) / Math.max(0.01, seg.len)) * dir;
      // 右侧法向 (rx, rz) = (-uz, ux) -> 去程靠右 +laneHalfW，回程自然靠对侧 -laneHalfW，双列错肩零互穿！
      return { bx, by, bz, ux, uz, rx: -uz, rz: ux };
    };

    if (s <= totalLen) {
      const p = sampleSeg(s, 1);
      return {
        wx: p.bx + p.rx * laneHalfW,
        wy: p.by,
        wz: p.bz + p.rz * laneHalfW,
        yaw: Math.atan2(p.ux, p.uz),
      };
    }
    if (s <= totalLen + turnArcLen) {
      // 终点平滑 180° 半圆弧调头（C1 连续转角，绝无瞬间后转！）
      const theta = ((s - totalLen) / turnArcLen) * Math.PI;
      const p = sampleSeg(totalLen, 1);
      const wx = p.bx + p.rx * (laneHalfW * Math.cos(theta)) + p.ux * (laneHalfW * Math.sin(theta));
      const wz = p.bz + p.rz * (laneHalfW * Math.cos(theta)) + p.uz * (laneHalfW * Math.sin(theta));
      const tx = -p.rx * Math.sin(theta) + p.ux * Math.cos(theta);
      const tz = -p.rz * Math.sin(theta) + p.uz * Math.cos(theta);
      return { wx, wy: p.by, wz, yaw: Math.atan2(tx, tz) };
    }
    if (s <= totalLen * 2 + turnArcLen) {
      const dBack = totalLen - (s - (totalLen + turnArcLen));
      const p = sampleSeg(dBack, -1);
      return {
        wx: p.bx + p.rx * laneHalfW,
        wy: p.by,
        wz: p.bz + p.rz * laneHalfW,
        yaw: Math.atan2(p.ux, p.uz),
      };
    }
    // 起点平滑 180° 半圆弧调头回归去程！
    const theta = ((s - (totalLen * 2 + turnArcLen)) / turnArcLen) * Math.PI;
    const p = sampleSeg(0, -1);
    const wx = p.bx + p.rx * (laneHalfW * Math.cos(theta)) + p.ux * (laneHalfW * Math.sin(theta));
    const wz = p.bz + p.rz * (laneHalfW * Math.cos(theta)) + p.uz * (laneHalfW * Math.sin(theta));
    const tx = -p.rx * Math.sin(theta) + p.ux * Math.cos(theta);
    const tz = -p.rz * Math.sin(theta) + p.uz * Math.cos(theta);
    return { wx, wy: p.by, wz, yaw: Math.atan2(tx, tz) };
  }

  function update(dt) {
    const cycle = Math.max(0, dt);
    for (const u of squads) {
      const laneHalfW = u.isRampart ? 0.52 : 0.78;
      const loopLen = u.totalLen * 2 + Math.PI * laneHalfW * 2;
      if (cycle > 0) {
        u.progress = (u.progress + cycle * u.speed) % loopLen;
        u.walkDist += cycle * u.speed;
      }
      const pose = sampleSmoothStadiumPolyline(u.segs, u.totalLen, u.progress, laneHalfW, u.isRampart);
      const wy = u.isRampart
        ? pose.wy
        : (u.heightAt ? u.heightAt(pose.wx, pose.wz) : Math.max(0.85, groundAt(pose.wx, pose.wz)));

      u.group.position.set(pose.wx, wy, pose.wz);
      u.group.rotation.y = pose.yaw;

      const stride = u.walkDist * 3.1;
      const swing = Math.sin(stride) * 0.34;
      if (u.legs?.length >= 2) {
        u.legs[0].rotation.x = swing;
        u.legs[1].rotation.x = -swing;
      }
      if (u.leftArm) u.leftArm.rotation.x = -swing * 0.62;
      // 右手擎红缨长枪或水火棍稳健微摆
      if (u.rightArm) u.rightArm.rotation.x = -0.28 + swing * 0.12;
    }
  }

  update(0);

  const rampartSoldiers = squads.filter(s => s.isRampart).length;
  const streetPatrollers = squads.filter(s => !s.isRampart).length;

  return {
    group: patrolGroup,
    dynamicExclusions: [patrolGroup],
    guards,
    squads,
    guardCount: guards.length,
    rampartSoldiers,
    streetPatrollers,
    rampartCount: rampartSoldiers,
    streetCount: streetPatrollers,
    update,
  };
}

// ============================================================================
// 8. 北宋「大户人家」（城内缙绅世家门第 urbanGentry / 乡镇村落耕读大户庄院 townSquire）
// 规制：五岳朝天马头墙封火院 + 一进广亮乌头大门（抱鼓石/石狮/栓马桩/上马石/迎门雕花照壁）
//       + 二进抄手游廊、东西厢房（乡绅配高脚义仓石磨晒匾）、太平铜水缸与崇台五开间正堂
//       + 三进镂空圆月洞门、二层藏书闺阁绣楼、太湖奇石假山、翡翠荷花池与漱玉亭！
// ============================================================================
export function buildSongGentryManor({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  style = 'urbanGentry', // 'urbanGentry' | 'townSquire'
  mats,
  groundAt,
  colliders,
  builders = {},
  seed = 131,
}) {
  void mats;
  void builders;
  const lm = getSongCityLandmarkMaterials();
  const isUrban = style !== 'townSquire';
  const compW = 24.6 * scale;
  const compL = 32.4 * scale;
  const hw = compW * 0.5;
  const hl = compL * 0.5;
  const cY = Math.cos(yaw);
  const sY = Math.sin(yaw);

  // 采样四角与中心地面高度，确保庄院稳扎平缓干爽陆地且绝不压占官道河渠
  const samplePts = [];
  for (const lx of [-hw * 0.92, 0, hw * 0.92]) {
    for (const lz of [-hl * 0.92, 0, hl * 0.92]) {
      const wx = x + lx * cY + lz * sY;
      const wz = z - lx * sY + lz * cY;
      samplePts.push(groundAt(wx, wz));
    }
  }
  const minG = Math.min(...samplePts);
  const maxG = Math.max(...samplePts);
  const baseG = maxG + 0.04;
  if (minG < 0.72 || maxG - minG > 3.6) return null;
  if (groundAt.isInPaddy?.(x, z, Math.max(hw, hl) + 3.5)) return null;
  if (groundAt.collisionGuard) {
    if (groundAt.collisionGuard.obbOverlapsRoad(x, z, hw + 0.6, hl + 0.6, yaw, 0.35)) return null;
    if (groundAt.collisionGuard.obbOverlapsObstacle(x, z, hw + 0.4, hl + 0.4, yaw, 0.25, 'buildingOnly')) return null;
  }

  const g = new THREE.Group();
  g.name = isUrban ? 'song-urban-gentry-manor' : 'song-town-squire-manor';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  const mainRoofMat = isUrban ? lm.celadonGlazeRoof : lm.greyTileRoof;

  // 0) 整体深扎青石台基裙座（彻底杜绝缓坡悬空）+ 满铺青白石板院坪
  localBox(g, [24.6, 3.0, 32.4], [0, -1.45, 0], lm.ashlarStone);
  localBox(g, [24.1, 0.22, 31.8], [0, 0.06, 0], lm.slatePave);

  // 东西两侧粉墙黛瓦「五岳朝天马头墙」封火高垣 (x = ±12.0, z = -15.6 .. +14.2)
  const wallH = 2.85;
  for (const sx of [-12.0, 12.0]) {
    localBox(g, [0.42, 0.62, 29.8], [sx, 0.31, -0.7], lm.ashlarStone);
    localBox(g, [0.36, wallH - 0.55, 29.8], [sx, 0.58 + (wallH - 0.55) * 0.5, -0.7], lm.whitePlaster);
    localBox(g, [0.56, 0.18, 30.1], [sx, wallH + 0.08, -0.7], lm.greyTileRoof);
    // 三段跌落式徽浙宋风「马头封火山墙」垛头 + 鹊尾翘角
    for (const mz of [9.2, -0.8, -10.8]) {
      for (const [stepIdx, stepW, stepH] of [[0, 3.4, 0.46], [1, 2.2, 0.90], [2, 1.05, 1.32]]) {
        localBox(g, [0.40, 0.46, stepW], [sx, wallH + 0.22 + stepIdx * 0.42, mz], lm.whitePlaster);
        localBox(g, [0.60, 0.14, stepW + 0.28], [sx, wallH + stepH + 0.06, mz], lm.greyTileRoof);
      }
      localBox(g, [0.22, 0.26, 0.18], [sx, wallH + 1.50, mz + 0.62], lm.greyTileRoof);
      localBox(g, [0.22, 0.26, 0.18], [sx, wallH + 1.50, mz - 0.62], lm.greyTileRoof);
    }
  }
  // 北后花园封火院墙 (z = -15.6)
  localBox(g, [24.2, 0.62, 0.42], [0, 0.31, -15.6], lm.ashlarStone);
  localBox(g, [24.2, wallH - 0.55, 0.36], [0, 0.58 + (wallH - 0.55) * 0.5, -15.6], lm.whitePlaster);
  localBox(g, [24.5, 0.18, 0.58], [0, wallH + 0.08, -15.6], lm.greyTileRoof);

  // 南临街八字粉墙翼垣 + 镂空木雕「什锦漏窗」(z = +14.2)
  for (const sx of [-7.9, 7.9]) {
    localBox(g, [8.2, 0.62, 0.42], [sx, 0.31, 14.2], lm.ashlarStone);
    localBox(g, [8.2, wallH - 0.55, 0.36], [sx, 0.58 + (wallH - 0.55) * 0.5, 14.2], lm.whitePlaster);
    localBox(g, [8.4, 0.18, 0.58], [sx, wallH + 0.08, 14.2], lm.greyTileRoof);
    // 嵌墙十字海棠漏窗框格
    for (const wx of [sx - 1.9, sx + 1.9]) {
      localBox(g, [1.28, 0.92, 0.42], [wx, 1.72, 14.2], lm.cedarTimber);
      localBox(g, [1.04, 0.68, 0.44], [wx, 1.72, 14.2], lm.ashlarStone);
      localBox(g, [1.06, 0.07, 0.46], [wx, 1.72, 14.2], lm.lightCedar);
      localBox(g, [0.07, 0.70, 0.46], [wx, 1.72, 14.2], lm.lightCedar);
    }
  }

  // ==========================================================================
  // 1) 一进：广亮乌头高门楼 (z = +13.8) + 抱鼓石/石狮 + 雕狮栓马桩 + 上马石 + 迎门照壁
  // ==========================================================================
  localBox(g, [8.0, 0.54, 4.2], [0, 0.27, 13.8], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: 13.8, width: 8.0, depth: 4.2, topY: 0.54 });
  buildSongSteppedApproach(g, {
    x: 0,
    zStart: 15.85,
    yStart: 0.54,
    zEnd: 16.95,
    yEnd: 0.02,
    width: 4.2,
    withSpiritWay: false,
  });

  // 门楼四柱与退进式「广亮大门」门樘
  for (const px of [-3.4, -1.65, 1.65, 3.4]) {
    for (const pz of [12.15, 15.45]) {
      localCyl(g, 0.12, 0.14, 3.45, [px, 0.54 + 1.72, pz], lm.vermilionTimber, 9);
      localCyl(g, 0.20, 0.23, 0.22, [px, 0.54 + 0.11, pz], lm.whiteMarble, 10);
    }
  }
  // 次间封墙与直棂小窗
  for (const sx of [-2.52, 2.52]) {
    localBox(g, [1.62, 3.25, 3.2], [sx, 0.54 + 1.62, 13.8], lm.whitePlaster);
    addMullionedWindowOrDoor(g, {
      width: 1.08,
      height: 1.08,
      pos: [sx, 0.54 + 1.85, 15.42],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  // 中央 2.9m 真实敞开乌头大门洞 + 八字内启朱红铜钉双扇板门（一目望穿前庭照壁与厅堂，彻底告别封死门墙！）
  localBox(g, [3.15, 0.42, 0.28], [0, 0.54 + 2.98, 13.95], lm.cedarTimber);
  for (const side of [-1, 1]) {
    localBox(g, [0.14, 2.76, 1.36], [side * 1.36, 0.54 + 1.44, 13.38], lm.vermilionTimber, side * 0.24);
    for (let r = 0; r < 4; r++) {
      localBox(g, [0.05, 0.05, 0.85], [side * 1.28, 0.54 + 0.65 + r * 0.52, 13.38], lm.goldPlaque, side * 0.24);
    }
  }
  // 低平青石门枕与门楣四枚六方门簪
  localBox(g, [2.95, 0.10, 0.26], [0, 0.54 + 0.05, 14.12], lm.ashlarStone);
  for (const zx of [-1.05, -0.35, 0.35, 1.05]) {
    localCyl(g, 0.10, 0.10, 0.26, [zx, 0.54 + 2.96, 14.18], lm.goldPlaque, 6, [Math.PI * 0.5, 0, 0]);
  }
  // 门楼斗栱、黑漆描金门第大匾（「诗礼第」/「耕读第」）与反宇飞檐九脊歇山顶
  addDougongBracketRow(g, {
    span: 6.8,
    x: 0,
    y: 0.54 + 3.28,
    z: 15.48,
    rotY: 0,
    count: 6,
    scale: 0.82,
    mat: lm.vermilionTimber,
  });
  localBox(g, [2.68, 0.66, 0.15], [0, 0.54 + 3.05, 15.54], lm.cedarTimber);
  localBox(
    g,
    [2.46, 0.52, 0.17],
    [0, 0.54 + 3.05, 15.56],
    isUrban ? lm.plaqueGentryUrban : lm.plaqueGentryTown,
  );
  addCurvedHallRoof(g, 9.2, 5.6, 1.52, [0, 0.54 + 3.52, 13.8], mainRoofMat);

  if (baseG >= 1.2) {
    for (const lx of [-2.05, 2.05]) {
      localCyl(g, 0.15, 0.13, 0.36, [lx, 0.54 + 2.72, 15.72], lm.lanternGlow, 8);
    }
  }

  // 门前汉白玉抱鼓石 + 城内缙绅门前威武双石狮 + 雕狮栓马桩 + 三级青石上马石
  addSongDrumStonePair(g, 15.82, 1.62, 0.92, lm.whiteMarble);
  if (isUrban) {
    addSongGuardianLionPair(g, 16.55, 2.65, 0.88, lm.whiteMarble);
  }
  for (const hx of [-5.8, -4.5]) {
    localBox(g, [0.38, 0.24, 0.38], [hx, 0.12, 15.65], lm.ashlarStone);
    localBox(g, [0.22, 1.32, 0.22], [hx, 0.78, 15.65], lm.whiteMarble);
    localCyl(g, 0.16, 0.13, 0.26, [hx, 1.56, 15.65], lm.goldPlaque, 8);
  }
  // 东侧三级踏步「上马石」
  localBox(g, [1.18, 0.26, 0.58], [5.35, 0.13, 15.65], lm.ashlarStone);
  localBox(g, [0.82, 0.52, 0.56], [5.53, 0.26, 15.65], lm.ashlarStone);
  localBox(g, [0.46, 0.78, 0.54], [5.71, 0.39, 15.65], lm.whiteMarble);

  // 入门迎面「须弥座青砖雕花大照壁」(z = +10.25，内外有别、藏风聚气)
  localBox(g, [5.8, 0.52, 0.64], [0, 0.26, 10.25], lm.whiteMarble);
  localBox(g, [5.4, 2.18, 0.44], [0, 0.52 + 1.09, 10.25], lm.whitePlaster);
  localBox(g, [3.6, 1.46, 0.50], [0, 0.52 + 1.10, 10.25], lm.ashlarStone);
  localCyl(g, 0.58, 0.58, 0.54, [0, 0.52 + 1.12, 10.25], lm.whiteMarble, 12, [Math.PI * 0.5, 0, 0]);
  addCurvedHallRoof(g, 6.5, 1.48, 0.58, [0, 0.52 + 2.22, 10.25], lm.greyTileRoof);

  // ==========================================================================
  // 2) 二进：抄手游廊 + 东西厢房（乡绅配高脚丰稔义仓+石磨晒匾）+ 太平铜水缸 + 五开间崇台正堂
  // ==========================================================================
  for (const sx of [-10.1, 10.1]) {
    const inSign = -Math.sign(sx);
    localBox(g, [2.2, 0.32, 13.6], [sx, 0.16, 3.8], lm.whiteMarble);
    for (let kz = -2.4; kz <= 10.2; kz += 2.5) {
      localCyl(g, 0.085, 0.095, 2.52, [sx + inSign * 0.92, 0.32 + 1.26, kz], lm.vermilionTimber, 8);
    }
    // 美人靠鹅颈木栏与檐下雕花倒挂楣子
    localBox(g, [0.08, 0.52, 12.6], [sx + inSign * 0.92, 0.32 + 0.44, 3.8], lm.vermilionTimber);
    localBox(g, [0.06, 0.26, 12.6], [sx + inSign * 0.92, 0.32 + 2.32, 3.8], lm.cedarTimber);
    addCurvedHallRoof(g, 2.9, 14.4, 0.72, [sx, 0.32 + 2.56, 3.8], lm.greyTileRoof);
  }

  // 西厢书斋花厅 (x = -7.2, z = +5.2)
  const buildWingHall = (wx, wz, facingSign) => {
    const faceX = wx + facingSign * 1.92;
    const faceRot = facingSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    localBox(g, [3.8, 0.42, 8.6], [wx, 0.21, wz], lm.ashlarStone);
    localBox(g, [3.5, 2.75, 8.2], [wx, 0.42 + 1.38, wz], lm.whitePlaster);
    addMullionedWindowOrDoor(g, {
      width: 1.72,
      height: 2.15,
      pos: [faceX, 0.42 + 1.12, wz],
      rotY: faceRot,
      isDoor: true,
      bays: 4,
      frameMat: lm.vermilionTimber,
      glowMat: lm.xuanPaperGlow,
    });
    for (const oz of [-2.45, 2.45]) {
      addMullionedWindowOrDoor(g, {
        width: 1.55,
        height: 1.18,
        pos: [faceX, 0.42 + 1.56, wz + oz],
        rotY: faceRot,
        isDoor: false,
        bays: 3,
        frameMat: lm.cedarTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
    addCurvedHallRoof(g, 4.9, 9.6, 1.12, [wx, 0.42 + 2.82, wz], lm.greyTileRoof);
  };
  buildWingHall(-7.2, 5.2, 1);

  if (isUrban) {
    buildWingHall(7.2, 5.2, -1);
  } else {
    // 乡镇村落大户特色：高脚防潮木构「丰稔义仓」粮仓楼 + 青石石磨 + 三只金黄晒谷竹匾！
    const gx = 7.1, gz = 5.4;
    for (const px of [-1.45, 0, 1.45]) {
      for (const pz of [-2.6, 0, 2.6]) {
        localBox(g, [0.34, 0.28, 0.34], [gx + px, 0.14, gz + pz], lm.ashlarStone);
        localCyl(g, 0.10, 0.11, 1.15, [gx + px, 0.72, gz + pz], lm.cedarTimber, 7);
        // 防鼠覆盆石笠盘
        localCyl(g, 0.24, 0.14, 0.10, [gx + px, 1.32, gz + pz], lm.whiteMarble, 8);
      }
    }
    localBox(g, [3.6, 0.18, 6.2], [gx, 1.42, gz], lm.lightCedar);
    localBox(g, [3.3, 2.35, 5.8], [gx, 1.51 + 1.18, gz], lm.cedarTimber);
    addMullionedWindowOrDoor(g, {
      width: 1.45,
      height: 1.88,
      pos: [gx - 1.68, 1.51 + 0.98, gz],
      rotY: -Math.PI * 0.5,
      isDoor: true,
      bays: 2,
      frameMat: lm.vermilionTimber,
      glowMat: lm.xuanPaperGlow,
    });
    addCurvedHallRoof(g, 4.6, 7.2, 1.18, [gx, 1.51 + 2.40, gz], lm.greyTileRoof);
    // 院前青石石磨与三只晒粮圆竹匾
    localCyl(g, 0.52, 0.56, 0.36, [4.2, 0.20, 8.2], lm.ashlarStone, 10);
    localCyl(g, 0.42, 0.42, 0.22, [4.2, 0.48, 8.2], lm.whiteMarble, 10);
    for (const [bx, bz] of [[3.8, 6.2], [4.9, 6.6], [3.9, 4.8]]) {
      localCyl(g, 0.58, 0.54, 0.08, [bx, 0.12, bz], lm.lightCedar, 10);
      localCyl(g, 0.48, 0.48, 0.06, [bx, 0.17, bz], lm.ochreAwning, 10);
    }
  }

  // 庭院双座鎏金太平防火铜水缸 (z = +2.3) + 青石鼓桌四石凳
  for (const vx of [-3.1, 3.1]) {
    localCyl(g, 0.46, 0.52, 0.22, [vx, 0.18, 2.35], lm.whiteMarble, 10);
    localCyl(g, 0.52, 0.38, 0.68, [vx, 0.62, 2.35], lm.goldPlaque, 12);
    localCyl(g, 0.46, 0.46, 0.05, [vx, 0.94, 2.35], lm.panPoolJade, 10);
  }
  localCyl(g, 0.62, 0.48, 0.64, [-2.8, 0.36, 7.2], lm.whiteMarble, 12);
  for (const [dx, dz] of [[-0.95, 0], [0.95, 0], [0, -0.95], [0, 0.95]]) {
    localCyl(g, 0.22, 0.18, 0.40, [-2.8 + dx, 0.24, 7.2 + dz], lm.whiteMarble, 9);
  }

  // 二进核心：汉白玉崇台五开间正堂大厅「世德堂 / 荣寿堂」(z = -1.55)
  const hallW = 14.6, hallD = 7.4, hallBaseY = 0.86, hallH = 4.05, hz = -1.55;
  localBox(g, [hallW + 1.4, hallBaseY, hallD + 1.8], [0, hallBaseY * 0.5, hz + 0.3], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: hz + 0.3, width: hallW + 1.4, depth: hallD + 1.8, topY: hallBaseY });
  buildSongSteppedApproach(g, {
    x: 0,
    zStart: hz + hallD * 0.5 + 1.15,
    yStart: hallBaseY,
    zEnd: hz + hallD * 0.5 + 2.85,
    yEnd: 0.08,
    width: 4.4,
    withSpiritWay: false,
  });
  // 月台汉白玉栏板望柱
  for (const sx of [-5.2, 5.2]) {
    localBox(g, [5.2, 0.52, 0.14], [sx, hallBaseY + 0.26, hz + hallD * 0.5 + 1.1], lm.whiteMarble);
  }
  localBox(g, [hallW - 0.5, hallH, hallD - 0.5], [0, hallBaseY + hallH * 0.5, hz], lm.whitePlaster);
  for (let px = -6.8; px <= 6.81; px += 2.72) {
    localCyl(g, 0.14, 0.16, hallH, [px, hallBaseY + hallH * 0.5, hz + hallD * 0.5 - 0.12], lm.vermilionTimber, 9);
    localCyl(g, 0.14, 0.16, hallH, [px, hallBaseY + hallH * 0.5, hz - hallD * 0.5 + 0.12], lm.vermilionTimber, 9);
  }
  // 前后两面均设通透「六抹格扇门窗」（前迎宾客、后通私家月洞花园，彻底杜绝盲墙！）
  for (const [fz, fry] of [[hz + hallD * 0.5 - 0.22, 0], [hz - hallD * 0.5 + 0.22, Math.PI]]) {
    for (const mx of [-2.72, 0, 2.72]) {
      addMullionedWindowOrDoor(g, {
        width: mx === 0 ? 2.35 : 1.98,
        height: 2.82,
        pos: [mx, hallBaseY + 1.46, fz],
        rotY: fry,
        isDoor: true,
        bays: 4,
        frameMat: lm.vermilionTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
    for (const wx of [-5.44, 5.44]) {
      addMullionedWindowOrDoor(g, {
        width: 1.72,
        height: 1.56,
        pos: [wx, hallBaseY + 2.02, fz],
        rotY: fry,
        isDoor: false,
        bays: 4,
        frameMat: lm.cedarTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
  }
  addDougongBracketRow(g, {
    span: hallW - 0.6,
    x: 0,
    y: hallBaseY + hallH - 0.20,
    z: hz + hallD * 0.5,
    rotY: 0,
    count: 9,
    scale: 0.86,
    mat: lm.vermilionTimber,
  });
  localBox(g, [3.25, 0.68, 0.16], [0, hallBaseY + hallH - 0.52, hz + hallD * 0.5 + 0.08], lm.cedarTimber);
  localBox(
    g,
    [3.02, 0.54, 0.18],
    [0, hallBaseY + hallH - 0.52, hz + hallD * 0.5 + 0.10],
    lm.plaqueGentryHall,
  );
  addCurvedHallRoof(g, hallW + 2.5, hallD + 2.3, 1.95, [0, hallBaseY + hallH + 0.10, hz], mainRoofMat);

  // ==========================================================================
  // 3) 三进内眷后花园：真镂空十四瓣「粉墙圆月洞门」+ 二层闺阁绣楼 + 太湖奇石锦鲤荷花池 + 漱玉亭
  // ==========================================================================
  const mgZ = -6.55;
  for (const sx of [-6.85, 6.85]) {
    localBox(g, [10.1, 2.55, 0.34], [sx, 1.28, mgZ], lm.whitePlaster);
    localBox(g, [10.3, 0.16, 0.52], [sx, 2.62, mgZ], lm.greyTileRoof);
    // 隔墙雕花什锦漏窗
    localBox(g, [1.55, 0.96, 0.40], [sx * 0.62, 1.52, mgZ], lm.cedarTimber);
    localBox(g, [1.32, 0.72, 0.42], [sx * 0.62, 1.52, mgZ], lm.ashlarStone);
  }
  // 中央圆月洞门过梁与 14 段青砖圆拱真镂空门洞（半径 1.28m，可一眼望穿荷塘太湖石！）
  localBox(g, [3.65, 0.42, 0.34], [0, 2.48, mgZ], lm.whitePlaster);
  localBox(g, [3.95, 0.18, 0.54], [0, 2.74, mgZ], lm.greyTileRoof);
  localBox(g, [2.45, 0.14, 0.44], [0, 0.10, mgZ], lm.whiteMarble);
  const moonR = 1.26, moonCY = 1.32, moonSegs = 14;
  for (let i = 0; i < moonSegs; i++) {
    const a = (i / moonSegs) * TAU;
    const bx = Math.cos(a) * moonR;
    const by = moonCY + Math.sin(a) * moonR;
    if (by < 0.16) continue;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.40), lm.ashlarStone);
    seg.position.set(bx, by, mgZ);
    seg.rotation.z = a + Math.PI * 0.5;
    seg.castShadow = true;
    g.add(seg);
  }

  // 西北隅：二层「藏书阁 / 闺阁绣楼」(x = -5.6, z = -11.6) + 二层美人靠凭栏佳人
  const lx = -5.6, lz = -11.6, lw = 8.2, ld = 5.2, lh1 = 2.65, lh2 = 2.35;
  localBox(g, [lw + 0.5, 0.38, ld + 0.5], [lx, 0.19, lz], lm.whiteMarble);
  localBox(g, [lw - 0.4, lh1, ld - 0.4], [lx, 0.38 + lh1 * 0.5, lz], lm.whitePlaster);
  for (const mx of [-2.2, 0, 2.2]) {
    addMullionedWindowOrDoor(g, {
      width: 1.65,
      height: mx === 0 ? 2.15 : 1.28,
      pos: [lx + mx, 0.38 + (mx === 0 ? 1.12 : 1.52), lz + ld * 0.5 - 0.18],
      rotY: 0,
      isDoor: mx === 0,
      bays: 3,
      frameMat: lm.vermilionTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  addCurvedHallRoof(g, lw + 1.6, ld + 1.5, 0.78, [lx, 0.38 + lh1 + 0.05, lz], mainRoofMat);

  const ly2 = 0.38 + lh1 + 0.35;
  localBox(g, [lw + 0.9, 0.15, ld + 0.9], [lx, ly2, lz], lm.lightCedar);
  localBox(g, [lw - 0.8, lh2, ld - 0.8], [lx, ly2 + lh2 * 0.5, lz], lm.cedarTimber);
  for (const ux of [-2.1, 0, 2.1]) {
    addMullionedWindowOrDoor(g, {
      width: 1.68,
      height: 1.32,
      pos: [lx + ux, ly2 + 1.26, lz + (ld - 0.8) * 0.5 + 0.03],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.vermilionTimber,
      glowMat: lm.roseSilkGlow,
    });
  }
  // 绣楼临池东向与南向美人靠雕栏
  localBox(g, [lw + 0.86, 0.52, 0.08], [lx, ly2 + 0.32, lz + ld * 0.5 + 0.40], lm.vermilionTimber);
  localBox(g, [0.08, 0.52, ld + 0.86], [lx + lw * 0.5 + 0.40, ly2 + 0.32, lz], lm.vermilionTimber);
  addCurvedHallRoof(g, lw + 1.8, ld + 1.7, 1.35, [lx, ly2 + lh2 + 0.08, lz], mainRoofMat);

  // 东北隅：私家「翡翠锦鲤荷花池」+ 白麻石平桥 + 多孔奇峭太湖石叠山 + 漱玉赏花亭 + 绯桃垂柳！
  const px = 4.6, pz = -10.9;
  localBox(g, [8.6, 0.30, 6.8], [px, 0.15, pz], lm.ashlarStone);
  localBox(g, [7.8, 0.14, 6.0], [px, 0.23, pz], lm.panPoolJade);
  // 池面翠绿荷叶、粉红荷花苞与红白锦鲤点缀
  for (const [ox, oz, lr, hasBloom] of [
    [-2.4, -1.5, 0.36, true], [-1.5, -2.0, 0.28, false], [1.8, 1.4, 0.38, true],
    [2.5, 0.6, 0.30, false], [-0.4, 1.9, 0.34, true], [2.1, -1.7, 0.32, false],
  ]) {
    localCyl(g, lr, lr * 0.92, 0.03, [px + ox, 0.32, pz + oz], lm.willowGreen, 9);
    if (hasBloom) {
      const bud = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 6), lm.peachBlossomPink);
      bud.position.set(px + ox + 0.05, 0.44, pz + oz);
      g.add(bud);
    }
  }
  for (const [kx, kz, kyaw] of [[-0.8, -0.4, 0.5], [0.7, 0.3, -0.9], [0.2, -1.1, 1.8]]) {
    localBox(g, [0.34, 0.05, 0.10], [px + kx, 0.30, pz + kz], lm.crimsonDrum, kyaw);
  }
  // 跨池白麻石折曲平桥
  localBox(g, [1.28, 0.16, 6.2], [px - 0.6, 0.38, pz], lm.whiteMarble);
  // 池北奇峭多孔「太湖石假山」与盛放绯桃树
  addCraggyCliffBoulders(g, px + 2.4, 0.92, pz - 2.2, {
    count: 5,
    spreadX: 1.15,
    spreadZ: 0.95,
    scale: 1.15,
    seed: seed + 19,
  });
  localCyl(g, 0.11, 0.19, 1.62, [px - 2.9, 0.82, pz - 2.3], lm.cedarTimber, 7, [0.10, 0, 0.15]);
  for (const [bAngX, bAngZ, bOffX, bOffZ] of [[-0.42, 0.44, 0.42, -0.32], [0.38, -0.42, -0.42, 0.30], [-0.22, -0.45, -0.34, -0.28]]) {
    localCyl(g, 0.055, 0.09, 1.28, [px - 2.9 + bOffX, 1.88, pz - 2.3 + bOffZ], lm.cedarTimber, 6, [bAngX, 0, bAngZ]);
  }
  for (const [cx0, cy0, cz0, cr, ry] of [
    [px - 2.9, 2.66, pz - 2.3, 0.80, 0.3],
    [px - 2.1, 2.40, pz - 1.9, 0.68, 1.2],
    [px - 3.6, 2.35, pz - 2.7, 0.66, 2.1],
    [px - 2.35, 2.24, pz - 2.8, 0.58, 0.8],
    [px - 3.35, 2.48, pz - 1.85, 0.56, 1.7],
    [px - 2.85, 2.94, pz - 2.25, 0.54, 2.6],
  ]) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), lm.peachBlossomPink);
    crown.position.set(cx0, cy0, cz0);
    crown.rotation.y = ry;
    crown.scale.set(1.48, 0.44, 1.34);
    g.add(crown);
  }
  // 池畔四角攒尖飞檐「漱玉亭」(x = +8.5, z = -12.8)
  const tx = 8.5, tz = -12.8;
  localBox(g, [3.1, 0.34, 3.1], [tx, 0.17, tz], lm.whiteMarble);
  for (const cx1 of [-1.22, 1.22]) {
    for (const cz1 of [-1.22, 1.22]) {
      localCyl(g, 0.08, 0.09, 2.48, [tx + cx1, 0.34 + 1.24, tz + cz1], lm.vermilionTimber, 8);
    }
  }
  localBox(g, [2.45, 0.42, 0.08], [tx, 0.34 + 0.32, tz - 1.22], lm.vermilionTimber);
  localBox(g, [0.08, 0.42, 2.45], [tx + 1.22, 0.34 + 0.32, tz], lm.vermilionTimber);
  addCurvedHallRoof(g, 4.1, 4.1, 1.38, [tx, 0.34 + 2.52, tz], mainRoofMat);

  // ==========================================================================
  // 4) 鲜活宅院人物：缙绅家主/老员外、二层绣楼凭栏千金小姐与庭前管家仆从
  // ==========================================================================
  const master = buildSongFigure({ role: 'scholar', scale: 1.03, seed: seed + 3 });
  master.position.set(-1.35, 0.14, 5.8);
  master.rotation.y = 0.35;
  g.add(master);

  const steward = buildSongFigure({ role: 'villager', scale: 1.0, seed: seed + 11 });
  steward.position.set(2.1, 0.14, 8.2);
  steward.rotation.y = -0.52;
  g.add(steward);

  const manorLady = buildSongFigure({ role: 'lady', scale: 0.99, seed: seed + 17 });
  manorLady.position.set(lx + 0.8, ly2 + 0.08, lz + ld * 0.5 + 0.12);
  manorLady.rotation.y = 0.42;
  g.add(manorLady);

  const halfExt = Math.max(compW, compL) * 0.5 + 1.6;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 1.2,
    yaw,
    kind: 'gentry-manor',
    ref: g,
  });
  // 仅阻挡正堂、绣楼与东西厢房实墙，彻底开放广亮大门、庭院、月洞门与登堂石阶！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, hallBaseY - 0.1, hz, hallW - 0.6, hallH + 2.0, hallD - 0.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, lx, 0.1, lz, lw - 0.6, lh1 + lh2 + 2.0, ld - 0.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -7.2, 0.1, 5.2, 3.6, 3.6, 8.2);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 7.2, 0.1, 5.2, 3.6, 3.6, 8.2);

  return { group: g, x, z, kind: 'gentry-manor', style };
}

// ============================================================================
// 8. 城内达官显贵四进园林大府邸（「尚書第」/「太師第」/「翰林第」，标准 68m × 46m，严格坐北朝南 yaw=0！）
//    - 西路四进正宅轴线（x = -10.5，宽 42m）：
//      南迎宾八字影壁与石狮上马石 -> 五开间广亮乌头洞开朱漆大门 -> 一进轿厅与倒座门房 ->
//      二进重檐垂花门、抄手游廊、东西厢房与汉白玉崇台重檐五开间「世德堂」 ->
//      三进内宅正房与东西耳房 -> 四进三层重檐高阁「千金藏書繡樓」！
//    - 东路私家山水大花园轴线（x = +19.5，宽 25m × 深 45m，双圆月洞门连通）：
//      真三维曲岸翡翠荷花锦鲤池（createRealisticLotusSystem）+ 汉白玉单孔拱桥 + 九曲红栏栈桥 +
//      临波「聽雨水榭」+ 太湖石叠山主峰顶六角「漱玉亭」+ 二层飞檐「望春閣」+ 曲廊松竹绯桃！
// ============================================================================
export function buildUrbanAristocratMansion({
  parent,
  figureParent = null,
  x,
  z,
  yaw = 0, // 严格默认坐北朝南！
  scale = 1,
  titleVariant = 0, // 0: 尚書第, 1: 太師第, 2: 翰林第
  mats,
  groundAt,
  colliders,
  seed = 601,
}) {
  const lm = getSongCityLandmarkMaterials();
  const compW = 68.0 * scale;
  const compL = 46.0 * scale;
  const hw = compW * 0.5;
  const hl = compL * 0.5;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);

  const samplePts = [
    [0, 0],
    [-hw * 0.9, -hl * 0.9],
    [hw * 0.9, -hl * 0.9],
    [hw * 0.9, hl * 0.9],
    [-hw * 0.9, hl * 0.9],
  ].map(([lx, lz]) => groundAt(x + lx * cY + lz * sY, z - lx * sY + lz * cY));
  const minG = Math.min(...samplePts);
  const maxG = Math.max(...samplePts);
  if (minG < 0.72 || maxG - minG > 5.5) return null;
  const baseG = maxG + 0.04;

  const g = new THREE.Group();
  g.name = 'song-urban-aristocrat-mansion';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  const figRoot = figureParent || parent;
  const placeWorldFig = (lx, ly, lz, fyaw, role, sc = 1.0, fseed = 1) => {
    const f = buildSongFigure({ role, scale: sc, seed: fseed });
    const wx = x + (lx * cY + lz * sY) * scale;
    const wz = z + (-lx * sY + lz * cY) * scale;
    f.position.set(wx, baseG + 0.08 + ly * scale, wz);
    f.rotation.y = yaw + fyaw;
    figRoot.add(f);
  };

  const gatePlaqueMat = [lm.plaqueShangshu, lm.plaqueTaishi, lm.plaqueHanlin][titleVariant % 3];
  const roofGlaze = lm.celadonGlazeRoof;
  const skirtH = Math.max(2.6, (baseG - minG) + 1.9);

  // 0) 整座甲第大台基与四周徽浙官式高耸五叠「马头封火山墙」外垣 (x ∈ [-33.6, +33.6], z ∈ [-22.6, +20.8])
  localBox(g, [68.0, skirtH, 46.0], [0, -skirtH * 0.5 + 0.06, 0], lm.ashlarStone);
  localBox(g, [67.4, 0.22, 45.4], [0, 0.08, 0], lm.slatePave);

  const wallH = 3.35;
  for (const sx of [-33.4, 33.4]) {
    localBox(g, [0.46, 0.72, 43.6], [sx, 0.36, -0.9], lm.ashlarStone);
    localBox(g, [0.38, wallH - 0.65, 43.6], [sx, 0.68 + (wallH - 0.65) * 0.5, -0.9], lm.whitePlaster);
    localBox(g, [0.62, 0.20, 44.0], [sx, wallH + 0.10, -0.9], lm.greyTileRoof);
    for (const mz of [15.5, 4.5, -6.5, -17.5]) {
      for (const [stIdx, stW, stH] of [[0, 3.8, 0.50], [1, 2.4, 0.96], [2, 1.2, 1.42]]) {
        localBox(g, [0.44, 0.48, stW], [sx, wallH + 0.24 + stIdx * 0.45, mz], lm.whitePlaster);
        localBox(g, [0.66, 0.15, stW + 0.30], [sx, wallH + stH + 0.07, mz], lm.greyTileRoof);
      }
    }
  }
  // 北后墙
  localBox(g, [67.2, 0.72, 0.46], [0, 0.36, -22.5], lm.ashlarStone);
  localBox(g, [67.2, wallH - 0.65, 0.38], [0, 0.68 + (wallH - 0.65) * 0.5, -22.5], lm.whitePlaster);
  localBox(g, [67.6, 0.20, 0.64], [0, wallH + 0.10, -22.5], lm.greyTileRoof);

  // 中路与东路私家大花园之间的南北隔院花墙 (x = +7.5) + 两道真镂空圆券「月洞门」通往园林！
  for (const [za, zb] of [[-22.2, -13.2], [-9.2, 3.8], [7.8, 20.6]]) {
    const segL = zb - za, mz = (za + zb) * 0.5;
    localBox(g, [0.34, 2.78, segL], [7.5, 1.39, mz], lm.whitePlaster);
    localBox(g, [0.54, 0.18, segL + 0.2], [7.5, 2.86, mz], lm.greyTileRoof);
    if (segL > 8) {
      localBox(g, [0.42, 0.95, 1.65], [7.5, 1.56, mz], lm.cedarTimber);
      localBox(g, [0.44, 0.74, 1.42], [7.5, 1.56, mz], lm.ashlarStone);
    }
  }
  for (const mgZ of [5.8, -11.2]) {
    localBox(g, [0.36, 0.48, 4.0], [7.5, 2.62, mgZ], lm.whitePlaster);
    localBox(g, [0.56, 0.18, 4.2], [7.5, 2.90, mgZ], lm.greyTileRoof);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      const bz = Math.cos(a) * 1.36;
      const by = 1.38 + Math.sin(a) * 1.36;
      if (by < 0.18) continue;
      const archSeg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.64), lm.ashlarStone);
      archSeg.position.set(7.5, by, mgZ + bz);
      archSeg.rotation.x = -(a + Math.PI * 0.5);
      g.add(archSeg);
    }
  }

  // 南临街门庭：西路轴心 ax = -12.8 设五开间重檐广亮乌头大门（洞开迎宾！），东段花园南花墙配什锦漏窗
  const ax = -12.8;
  for (const [xa, xb] of [[-33.4, ax - 6.8], [ax + 6.8, 33.4]]) {
    const wLen = xb - xa, wx0 = (xa + xb) * 0.5;
    localBox(g, [wLen, 0.72, 0.46], [wx0, 0.36, 20.6], lm.ashlarStone);
    localBox(g, [wLen, wallH - 0.65, 0.38], [wx0, 0.68 + (wallH - 0.65) * 0.5, 20.6], lm.whitePlaster);
    localBox(g, [wLen + 0.3, 0.20, 0.62], [wx0, wallH + 0.10, 20.6], lm.greyTileRoof);
    for (let lx = xa + 4.2; lx <= xb - 4.2; lx += 5.6) {
      localBox(g, [1.45, 0.96, 0.44], [lx, 1.78, 20.6], lm.cedarTimber);
      localBox(g, [1.20, 0.72, 0.46], [lx, 1.78, 20.6], lm.ashlarStone);
    }
  }

  // 五开间广亮乌头朱漆大门楼 (x = ax, z = +20.2，中门八字大开，一眼望见轿厅与垂花门！)
  localBox(g, [13.8, 0.52, 4.8], [ax, 0.26, 20.2], lm.whiteMarble);
  buildSongSteppedApproach(g, { x: ax, zStart: 22.4, yStart: 0.52, zEnd: 23.6, yEnd: 0.05, width: 5.4, withSpiritWay: false });
  for (const px of [-6.0, -3.6, -1.75, 1.75, 3.6, 6.0]) {
    for (const pz of [18.2, 22.1]) {
      localCyl(g, 0.14, 0.16, 3.85, [ax + px, 0.52 + 1.92, pz], lm.vermilionTimber, 10);
      localCyl(g, 0.22, 0.25, 0.22, [ax + px, 0.52 + 0.11, pz], lm.whiteMarble, 10);
    }
  }
  for (const sx of [-4.8, 4.8]) {
    localBox(g, [2.35, 3.55, 3.7], [ax + sx, 0.52 + 1.78, 20.2], lm.whitePlaster);
    addMullionedWindowOrDoor(g, { width: 1.38, height: 1.25, pos: [ax + sx, 0.52 + 1.95, 22.08], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  // 中央 3.5m 敞开通透门洞 + 内侧半掩朱红鎏金铜钉大门扇
  for (const side of [-1, 1]) {
    localBox(g, [0.16, 3.25, 1.65], [ax + side * 1.60, 0.52 + 1.64, 19.65], lm.vermilionTimber, side * 0.24);
    for (let r = 0; r < 4; r++) {
      localBox(g, [0.06, 0.06, 0.95], [ax + side * 1.50, 0.52 + 0.75 + r * 0.62, 19.65], lm.goldPlaque, side * 0.24);
    }
  }
  addDougongBracketRow(g, { span: 12.2, x: ax, y: 0.52 + 3.65, z: 22.15, rotY: 0, count: 9, scale: 0.88, mat: lm.vermilionTimber });
  localBox(g, [3.35, 0.76, 0.18], [ax, 0.52 + 3.36, 22.30], gatePlaqueMat);
  addCurvedHallRoof(g, 15.6, 6.4, 1.88, [ax, 0.52 + 3.92, 20.2], roofGlaze);
  addSongDrumStonePair(g, 22.45, 2.05, 0.96, lm.whiteMarble);
  for (const lx of [-3.35, 3.35]) {
    localBox(g, [0.85, 0.62, 1.05], [ax + lx, 0.31, 22.65], lm.whiteMarble);
    localCyl(g, 0.34, 0.42, 0.92, [ax + lx, 1.04, 22.65], lm.whiteMarble, 8);
  }
  // 上马石 + 雕狮栓马桩 + 门前护院家丁
  localBox(g, [1.28, 0.30, 0.62], [ax + 7.6, 0.15, 22.1], lm.ashlarStone);
  localBox(g, [0.86, 0.58, 0.60], [ax + 7.8, 0.29, 22.1], lm.whiteMarble);
  for (const hx of [-8.4, -7.0]) {
    localBox(g, [0.24, 1.42, 0.24], [ax + hx, 0.72, 22.1], lm.whiteMarble);
    localCyl(g, 0.17, 0.14, 0.28, [ax + hx, 1.54, 22.1], lm.goldPlaque, 8);
  }
  placeWorldFig(ax - 2.4, 0.12, 22.1, 0.15, 'soldier', 1.02, seed + 1);
  placeWorldFig(ax + 2.4, 0.12, 22.1, -0.15, 'soldier', 1.02, seed + 2);

  // ==================== 【第一进：迎宾轿厅院落 z ∈ [+11.6, +18.2]】 ====================
  // 东侧停放八抬绿呢官轿，两侧倒座门房/账房，正中敞轩「轿厅」(z = +14.6)
  localBox(g, [9.6, 0.34, 4.2], [ax, 0.17, 14.6], lm.whiteMarble);
  for (const px of [-4.2, -1.5, 1.5, 4.2]) {
    for (const pz of [12.8, 16.4]) {
      localCyl(g, 0.12, 0.13, 3.05, [ax + px, 0.34 + 1.52, pz], lm.vermilionTimber, 8);
    }
  }
  addCurvedHallRoof(g, 11.2, 5.4, 1.32, [ax, 0.34 + 3.12, 14.6], lm.greyTileRoof);
  // 官轿（翠帷轿厢 + 长轿杠）
  localBox(g, [1.25, 1.62, 1.35], [ax - 6.8, 1.05, 15.6], lm.celadonGlazeRoof);
  localBox(g, [0.09, 0.09, 4.2], [ax - 7.48, 0.68, 15.6], lm.lightCedar);
  localBox(g, [0.09, 0.09, 4.2], [ax - 6.12, 0.68, 15.6], lm.lightCedar);
  for (const [sx, wFace] of [[-17.2, 1], [1.6, -1]]) {
    localBox(g, [4.2, 2.85, 6.2], [ax + sx, 1.48, 15.0], lm.whitePlaster);
    addCurvedHallRoof(g, 5.2, 7.2, 1.08, [ax + sx, 2.95, 15.0], lm.greyTileRoof);
    addMullionedWindowOrDoor(g, {
      width: 1.65, height: 2.08, pos: [ax + sx + wFace * 2.14, 1.16, 15.0],
      rotY: wFace > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, isDoor: true, bays: 3,
      frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
    });
  }

  // ==================== 【第二进：垂花门 + 抄手游廊 + 五开间重檐正堂「世德堂」 z ∈ [-3.2, +10.8]】 ====================
  // 二进隔墙与雕梁画栋重檐「垂花门」(z = +10.4)
  for (const sx of [-13.2, 13.2]) {
    localBox(g, [13.2, 2.68, 0.34], [ax + sx, 1.34, 10.4], lm.whitePlaster);
    localBox(g, [13.4, 0.16, 0.52], [ax + sx, 2.76, 10.4], lm.greyTileRoof);
  }
  localBox(g, [5.4, 0.38, 3.2], [ax, 0.19, 10.4], lm.whiteMarble);
  for (const px of [-2.15, 2.15]) {
    for (const pz of [9.1, 11.7]) {
      localCyl(g, 0.12, 0.13, 3.15, [ax + px, 0.38 + 1.58, pz], lm.vermilionTimber, 9);
    }
    // 垂莲柱悬雕金莲珠
    localCyl(g, 0.10, 0.08, 0.68, [ax + px * 0.58, 2.82, 11.82], lm.vermilionTimber, 8);
    localCyl(g, 0.15, 0.06, 0.24, [ax + px * 0.58, 2.40, 11.82], lm.goldPlaque, 8);
  }
  addCurvedHallRoof(g, 6.8, 4.4, 1.48, [ax, 0.38 + 3.22, 10.4], roofGlaze);

  // 东西两侧贯通二三进「抄手游廊」与东西大厢房 (z = +4.2)
  for (const sx of [-18.2, 18.2]) {
    const inS = -Math.sign(sx);
    localBox(g, [2.3, 0.32, 22.8], [ax + sx, 0.16, -0.8], lm.whiteMarble);
    for (let kz = -11.4; kz <= 9.8; kz += 2.65) {
      localCyl(g, 0.09, 0.10, 2.62, [ax + sx + inS * 0.95, 0.32 + 1.31, kz], lm.vermilionTimber, 8);
    }
    localBox(g, [0.09, 0.50, 21.8], [ax + sx + inS * 0.95, 0.58, -0.8], lm.vermilionTimber);
    addCurvedHallRoof(g, 3.1, 23.6, 0.78, [ax + sx, 0.32 + 2.68, -0.8], lm.greyTileRoof);
  }
  for (const sx of [-14.2, 14.2]) {
    const inS = -Math.sign(sx);
    localBox(g, [4.6, 0.42, 9.4], [ax + sx, 0.21, 4.2], lm.ashlarStone);
    localBox(g, [4.2, 3.05, 8.8], [ax + sx, 0.42 + 1.52, 4.2], lm.whitePlaster);
    addMullionedWindowOrDoor(g, {
      width: 1.95, height: 2.28, pos: [ax + sx + inS * 2.14, 0.42 + 1.18, 4.2],
      rotY: inS > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, isDoor: true, bays: 4,
      frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
    });
    addCurvedHallRoof(g, 5.6, 10.2, 1.24, [ax + sx, 0.42 + 3.12, 4.2], lm.greyTileRoof);
  }
  // 庭院双鎏金防火铜缸 + 汉白玉丹墀重檐五开间正堂「世德堂」(z = -1.6)
  for (const vx of [-4.2, 4.2]) {
    localCyl(g, 0.55, 0.42, 0.76, [ax + vx, 0.52, 4.6], lm.goldPlaque, 12);
  }
  const hallW = 18.2, hallD = 8.4, hallBaseY = 1.02, hallH = 4.35, hz = -1.6;
  localBox(g, [hallW + 2.2, hallBaseY, hallD + 2.6], [ax, hallBaseY * 0.5, hz + 0.4], lm.whiteMarble);
  registerWalkablePlatform(g, { x: ax, z: hz + 0.4, width: hallW + 2.2, depth: hallD + 2.6, topY: hallBaseY });
  buildSongSteppedApproach(g, { x: ax, zStart: hz + hallD * 0.5 + 1.7, yStart: hallBaseY, zEnd: hz + hallD * 0.5 + 3.6, yEnd: 0.08, width: 5.2, withSpiritWay: true });
  for (const sx of [-6.8, 6.8]) {
    localBox(g, [6.2, 0.56, 0.16], [ax + sx, hallBaseY + 0.28, hz + hallD * 0.5 + 1.6], lm.whiteMarble);
  }
  localBox(g, [hallW - 0.5, hallH, hallD - 0.5], [ax, hallBaseY + hallH * 0.5, hz], lm.whitePlaster);
  for (let px = -8.4; px <= 8.41; px += 3.36) {
    localCyl(g, 0.16, 0.18, hallH, [ax + px, hallBaseY + hallH * 0.5, hz + hallD * 0.5 - 0.12], lm.vermilionTimber, 10);
    localCyl(g, 0.16, 0.18, hallH, [ax + px, hallBaseY + hallH * 0.5, hz - hallD * 0.5 + 0.12], lm.vermilionTimber, 10);
  }
  for (const [fz, fry] of [[hz + hallD * 0.5 - 0.22, 0], [hz - hallD * 0.5 + 0.22, Math.PI]]) {
    for (const mx of [-3.36, 0, 3.36]) {
      addMullionedWindowOrDoor(g, { width: mx === 0 ? 2.65 : 2.18, height: 3.02, pos: [ax + mx, hallBaseY + 1.56, fz], rotY: fry, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
    }
    for (const wx of [-6.72, 6.72]) {
      addMullionedWindowOrDoor(g, { width: 1.95, height: 1.68, pos: [ax + wx, hallBaseY + 2.15, fz], rotY: fry, isDoor: false, bays: 4, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    }
  }
  addDougongBracketRow(g, { span: hallW - 0.6, x: ax, y: hallBaseY + hallH - 0.18, z: hz + hallD * 0.5, rotY: 0, count: 11, scale: 0.92, mat: lm.vermilionTimber });
  localBox(g, [3.45, 0.72, 0.18], [ax, hallBaseY + hallH - 0.54, hz + hallD * 0.5 + 0.12], lm.plaqueGentryHall);
  addCurvedHallRoof(g, hallW + 3.0, hallD + 2.8, 1.38, [ax, hallBaseY + 3.35, hz], lm.greyTileRoof);
  addCurvedHallRoof(g, hallW + 2.2, hallD + 2.0, 2.25, [ax, hallBaseY + hallH + 0.22, hz], roofGlaze);

  // ==================== 【第三、四进：内宅正院 + 三层重檐高阁「千金藏書繡樓」 z ∈ [-21.5, -8.2]】 ====================
  for (const sx of [-11.5, 11.5]) {
    localBox(g, [4.4, 2.95, 6.6], [ax + sx, 1.52, -11.4], lm.whitePlaster);
    addCurvedHallRoof(g, 5.4, 7.6, 1.15, [ax + sx, 3.02, -11.4], lm.greyTileRoof);
  }
  // 后进压轴：三层飞檐凭栏「千金藏書繡樓」(x = ax, z = -16.8，高耸入云，越过院墙即可仰望亭台重楼！)
  const tzLou = -16.8, tw0 = 15.6, td0 = 7.4;
  localBox(g, [tw0 + 1.0, 0.62, td0 + 1.0], [ax, 0.31, tzLou], lm.whiteMarble);
  let curY = 0.62;
  for (let tier = 0; tier < 3; tier++) {
    const sh = Math.pow(0.84, tier);
    const wT = tw0 * sh, dT = td0 * sh, hT = tier === 0 ? 3.25 : (tier === 1 ? 2.78 : 2.45);
    if (tier > 0) {
      localBox(g, [wT + 1.6, 0.20, dT + 1.6], [ax, curY + 0.10, tzLou], lm.lightCedar);
      localBox(g, [wT + 1.5, 0.54, 0.10], [ax, curY + 0.46, tzLou + dT * 0.5 + 0.72], lm.vermilionTimber);
      localBox(g, [0.10, 0.54, dT + 1.5], [ax + wT * 0.5 + 0.72, curY + 0.46, tzLou], lm.vermilionTimber);
      localBox(g, [0.10, 0.54, dT + 1.5], [ax - wT * 0.5 - 0.72, curY + 0.46, tzLou], lm.vermilionTimber);
      curY += 0.20;
    }
    localBox(g, [wT - 0.5, hT, dT - 0.5], [ax, curY + hT * 0.5, tzLou], tier === 0 ? lm.whitePlaster : lm.cedarTimber);
    for (const ux of [-wT * 0.28, 0, wT * 0.28]) {
      addMullionedWindowOrDoor(g, {
        width: 1.85 * sh,
        height: (tier === 0 && ux === 0) ? 2.35 : 1.38 * sh,
        pos: [ax + ux, curY + ((tier === 0 && ux === 0) ? 1.18 : hT * 0.54), tzLou + dT * 0.5 - 0.20],
        rotY: 0,
        isDoor: tier === 0 && ux === 0,
        bays: 4,
        frameMat: lm.vermilionTimber,
        glowMat: tier >= 1 ? lm.roseSilkGlow : lm.xuanPaperGlow,
      });
    }
    if (tier === 1) {
      localBox(g, [2.65, 0.58, 0.15], [ax, curY + hT - 0.28, tzLou + dT * 0.5 - 0.08], lm.plaqueCangshuLou);
    }
    addCurvedHallRoof(g, wT + 2.4 * sh, dT + 2.2 * sh, (tier === 2 ? 2.05 : 1.25) * sh, [ax, curY + hT + 0.12, tzLou], tier === 2 ? roofGlaze : lm.greyTileRoof);
    curY += hT + 0.72 * sh;
  }

  // ==================== 【东路：私家古典山水大花园（亭·台·楼·阁·轩·榭·廊·荷池·假山齐备！） x ∈ [+8.0, +33.0]】 ====================
  const gx = 20.4;
  // 1) 园林中央 16m × 22m 曲岸叠石翡翠荷花池 (z ∈ [-9.5, +12.5])
  localBox(g, [15.8, 0.34, 21.8], [gx, 0.17, 1.5], lm.ashlarStone);
  localBox(g, [14.6, 0.16, 20.6], [gx, 0.26, 1.5], lm.panPoolJade);
  // 沿池岸堆叠自然曲折太湖青石驳岸与红白锦鲤
  for (let s = 0; s < 16; s++) {
    const a = (s / 16) * TAU;
    const rx = gx + Math.cos(a) * 7.2, rz = 1.5 + Math.sin(a) * 10.1;
    addCraggyCliffBoulders(g, rx, 0.38, rz, { count: 2, spreadX: 0.75, spreadZ: 0.75, scale: 0.68, seed: seed + 40 + s });
  }
  for (const [kx, kz, ky] of [[-2.4, 2.2, 0.4], [1.8, -1.6, -0.8], [-0.5, 5.4, 1.2], [2.6, 4.1, 2.4], [-1.9, -4.8, -1.5]]) {
    localBox(g, [0.42, 0.06, 0.12], [gx + kx, 0.35, 1.5 + kz], lm.crimsonDrum, ky);
  }
  // 池中植入真正三维分叉叶脉立叶与三层舟瓣粉白荷花（createRealisticLotusSystem！）
  populateOrganicLotusDrifts({
    root: g,
    coves: [
      { cx: gx - 2.6, cz: 6.4, rx: 3.6, rz: 4.2, count: 26, scaleMul: 0.88 },
      { cx: gx + 2.5, cz: -3.6, rx: 3.6, rz: 4.4, count: 28, scaleMul: 0.90 },
    ],
    groundAt: null,
    timeUniform: mats?.water?.uniforms?.time ?? { value: 0 },
    seedBase: seed + 300,
  });

  // 2) 跨池汉白玉单孔拱桥 (z = +1.8) + 南湾朱漆九曲平桥
  for (let i = 0; i <= 8; i++) {
    const u = (i / 8) * 2 - 1;
    const by = 0.36 + (1 - u * u) * 0.96;
    localBox(g, [1.25, 0.20, 2.15], [gx + u * 6.8, by, 1.8], lm.whiteMarble);
    for (const sz of [-0.95, 0.95]) {
      localBox(g, [1.20, 0.46, 0.10], [gx + u * 6.8, by + 0.30, 1.8 + sz], lm.whiteMarble);
    }
  }

  // 3) 南岸挑出碧波之上的凌水「聽雨水榭」(x = gx, z = +14.8，配美人靠与「聽雨榭」右起金匾)
  localBox(g, [9.2, 0.28, 5.8], [gx, 0.48, 14.6], lm.lightCedar);
  for (const px of [-3.8, -1.3, 1.3, 3.8]) {
    for (const pz of [12.1, 17.1]) {
      localCyl(g, 0.12, 0.14, 0.72, [gx + px, 0.14, pz], lm.ashlarStone, 8);
      localCyl(g, 0.11, 0.13, 2.95, [gx + px, 0.48 + 1.48, pz], lm.vermilionTimber, 9);
    }
  }
  localBox(g, [8.6, 0.48, 0.11], [gx, 0.82, 11.9], lm.vermilionTimber);
  localBox(g, [0.11, 0.48, 5.2], [gx - 4.2, 0.82, 14.6], lm.vermilionTimber);
  localBox(g, [0.11, 0.48, 5.2], [gx + 4.2, 0.82, 14.6], lm.vermilionTimber);
  localBox(g, [2.35, 0.56, 0.14], [gx, 3.16, 11.82], lm.plaqueTingyuXie, Math.PI);
  addCurvedHallRoof(g, 10.8, 7.2, 1.65, [gx, 0.48 + 3.02, 14.6], roofGlaze);

  // 4) 东岸二层飞檐临池观景「望春閣」(x = +29.4, z = +1.8，面西俯瞰全园荷池与四进宅院！)
  const wgx = 29.4, wgz = 1.8;
  localBox(g, [5.8, 0.56, 8.8], [wgx, 0.28, wgz], lm.whiteMarble);
  localBox(g, [5.0, 2.95, 7.8], [wgx, 0.56 + 1.48, wgz], lm.whitePlaster);
  addMullionedWindowOrDoor(g, { width: 2.1, height: 2.25, pos: [wgx - 2.52, 0.56 + 1.15, wgz], rotY: -Math.PI * 0.5, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  addCurvedHallRoof(g, 6.8, 9.6, 1.15, [wgx, 0.56 + 3.02, wgz], lm.greyTileRoof);
  const wy2 = 0.56 + 3.42;
  localBox(g, [5.6, 0.18, 8.4], [wgx, wy2, wgz], lm.lightCedar);
  localBox(g, [0.10, 0.52, 8.2], [wgx - 2.72, wy2 + 0.34, wgz], lm.vermilionTimber);
  localBox(g, [4.4, 2.55, 6.8], [wgx, wy2 + 1.32, wgz], lm.cedarTimber);
  addMullionedWindowOrDoor(g, { width: 2.4, height: 1.45, pos: [wgx - 2.22, wy2 + 1.35, wgz], rotY: -Math.PI * 0.5, isDoor: false, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.roseSilkGlow });
  localBox(g, [2.25, 0.54, 0.14], [wgx - 2.34, wy2 + 2.32, wgz], lm.plaqueWangchunGe, -Math.PI * 0.5);
  addCurvedHallRoof(g, 6.6, 8.8, 1.78, [wgx, wy2 + 2.65, wgz], roofGlaze);

  // 5) 北端高耸「太湖石大假山叠石主峰」+ 峰顶六角攒尖飞檐「漱玉亭」(x = gx + 1.2, z = -15.6)
  addCraggyCliffBoulders(g, gx + 1.2, 1.65, -15.6, { count: 14, spreadX: 4.8, spreadZ: 3.6, scale: 2.25, seed: seed + 88 });
  const pkY = 2.65, pkX = gx + 1.2, pkZ = -15.6;
  localCyl(g, 3.35, 3.75, 0.62, [pkX, pkY - 0.25, pkZ], lm.ashlarStone, 6);
  for (let c = 0; c < 6; c++) {
    const ca = (c / 6) * TAU + Math.PI / 6;
    localCyl(g, 0.10, 0.12, 2.88, [pkX + Math.cos(ca) * 2.72, pkY + 1.48, pkZ + Math.sin(ca) * 2.72], lm.vermilionTimber, 8);
  }
  localBox(g, [1.78, 0.48, 0.12], [pkX, pkY + 2.68, pkZ + 2.76], lm.plaqueShuyu);
  const hexRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.45, rise: 1.88, cornerLift: 0.32, radialSegs: 6 });
  const hrm = new THREE.Mesh(hexRoof, roofGlaze);
  hrm.position.set(pkX, pkY + 2.94, pkZ);
  hrm.castShadow = true;
  g.add(hrm);

  // 6) 园内盛放绯桃、修竹丛与游园官眷宾客
  for (const [tx0, tz0] of [[gx - 8.2, 14.5], [gx - 8.5, -14.8], [gx + 8.8, -12.5]]) {
    localCyl(g, 0.14, 0.22, 2.15, [tx0, 1.08, tz0], lm.cedarTimber, 7, [0.08, 0, 0.12]);
    for (const [dx, dy, dz, r] of [[0, 2.6, 0, 0.95], [0.7, 2.3, 0.4, 0.78], [-0.7, 2.35, -0.4, 0.76], [0.2, 2.95, -0.3, 0.72]]) {
      const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), lm.peachBlossomPink);
      cr.position.set(tx0 + dx, dy, tz0 + dz);
      cr.scale.set(1.45, 0.46, 1.35);
      g.add(cr);
    }
  }
  addSongBambooClump(figRoot, x + (gx + 9.2) * scale * cY + 14.2 * scale * sY, z - (gx + 9.2) * scale * sY + 14.2 * scale * cY, seed + 91, mats, groundAt, 0.95);
  placeWorldFig(ax - 1.5, 0.12, 5.2, 0.3, 'scholar', 1.04, seed + 5);
  placeWorldFig(ax + 1.6, 0.12, 5.4, -0.4, 'scholar', 1.02, seed + 6);
  placeWorldFig(gx - 0.8, 0.62, 14.2, Math.PI * 0.85, 'lady', 1.0, seed + 7);
  placeWorldFig(gx + 1.1, 0.62, 14.5, -Math.PI * 0.75, 'lady', 0.98, seed + 8);
  placeWorldFig(ax, 3.85, tzLou + 3.2, 0.1, 'lady', 0.99, seed + 9);

  groundAt.addPavedZone?.(x - hw - 2, x + hw + 2, z - hl - 2, z + hl + 3);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 1.2,
    depth: compL + 2.0,
    yaw,
    kind: 'urban-aristocrat-mansion',
    ref: g,
  });
  // 仅对正堂、后进绣楼与东西厢房实墙加碰撞体，开放府门、四进院落、东路园林与踏道！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax, hallBaseY - 0.1, hz, hallW - 0.8, hallH + 2.4, hallD - 0.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax, 0.2, -16.5, 16.0, 11.0, 7.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax - 14.2, 0.2, 4.2, 4.2, 4.2, 8.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax + 14.2, 0.2, 4.2, 4.2, 4.2, 8.8);

  return { group: g, x, z, yaw, width: compW, depth: compL, kind: 'urban-aristocrat-mansion' };
}

// ============================================================================
// 9. 城外地主老财大庄园（「豐稔莊」/「員外第」，标准 62m × 70m，严格坐北朝南 yaw=0！）
//    - 高筑灰砖夯土防盗庄墙 + 对角两座三层收分青砖「防盗望楼/炮楼更楼」（高 11.8m，地主庄院灵魂天际线！）
//    - 南门重檐灰瓦高门楼（「豐稔莊」/「員外第」右起大匾）+ 石鼓、四根雕狮栓马桩、饮马石槽、运粮牛马大车与护院庄丁
//    - 一进「收租晒谷大场院」：12 只金黄稻谷/火红辣椒大晒匾、青石碾子、石磨、手摇木风谷车、高耸金黄草垛、麻袋粮垛、
//      东厢敞廊「賬房」（算盘账桌、量米斗斛、交租佃户）、西厢「骡马牲口棚」
//    - 二进「员外正宅大院」：青砖仪门 -> 五开间硬山/歇山高脊大堂「聚瑞堂」+ 东西耳房厢房 + 青砖古井
//    - 三进「后院藏银库楼与四大丰盈粮仓群」：西坐二层铁窗厚砖「藏银库楼」，东列 4 座架空防潮圆顶/歇山大粮仓（「豐倉」匾）！
// ============================================================================
export function buildRuralLandlordEstate({
  parent,
  figureParent = null,
  x,
  z,
  yaw = 0, // 严格默认坐北朝南！
  scale = 1,
  titleVariant = 0,
  mats,
  groundAt,
  colliders,
  seed = 801,
}) {
  const lm = getSongCityLandmarkMaterials();
  const wallMats = getSongCityWallMaterials();
  const compW = 62.0 * scale;
  const compL = 70.0 * scale;
  const hw = compW * 0.5;
  const hl = compL * 0.5;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);

  const samplePts = [];
  for (const lx of [-hw * 0.92, 0, hw * 0.92]) {
    for (const lz of [-hl * 0.92, 0, hl * 0.92]) {
      samplePts.push(groundAt(x + lx * cY + lz * sY, z - lx * sY + lz * cY));
    }
  }
  const minG = Math.min(...samplePts);
  const maxG = Math.max(...samplePts);
  if (minG < 0.85 || maxG - minG > 5.8) return null;
  if (groundAt.isInPaddy?.(x, z, Math.max(hw, hl) + 6)) return null;
  if (groundAt.collisionGuard?.obbOverlapsRoad(x, z, hw + 1.5, hl + 1.5, yaw, 0.5)) return null;
  if (groundAt.collisionGuard?.obbOverlapsObstacle(x, z, hw + 1.0, hl + 1.0, yaw, 0.5, 'buildingOnly')) return null;

  const baseG = maxG + 0.04;
  const skirtH = Math.max(2.8, (baseG - minG) + 2.2);

  const g = new THREE.Group();
  g.name = 'song-rural-landlord-estate';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  const figRoot = figureParent || parent;
  const placeWorldFig = (lx, ly, lz, fyaw, role, carrying = false, fseed = 1) => {
    const f = buildSongFigure({ role, carrying, hat: carrying, scale: 1.0, seed: fseed });
    const wx = x + (lx * cY + lz * sY) * scale;
    const wz = z + (-lx * sY + lz * cY) * scale;
    f.position.set(wx, baseG + 0.08 + ly * scale, wz);
    f.rotation.y = yaw + fyaw;
    figRoot.add(f);
  };

  const brickMat = wallMats.countyBrick ?? lm.ashlarStone;
  const tampedMat = mats?.mudWall ?? lm.ochreAwning;
  const goldenGrainMat = lm.goldPlaque;

  // 0) 庄园厚重条石台基与青灰砖夯土高墙 (62m × 70m, x ∈ [-30.5, +30.5], z ∈ [-34.5, +32.5])
  localBox(g, [62.0, skirtH, 70.0], [0, -skirtH * 0.5 + 0.06, -1.0], lm.ashlarStone);
  localBox(g, [61.2, 0.22, 69.2], [0, 0.08, -1.0], lm.slatePave);

  const wallH = 3.65;
  for (const sx of [-30.3, 30.3]) {
    localBox(g, [0.68, 1.05, 67.2], [sx, 0.52, -1.0], lm.ashlarStone);
    localBox(g, [0.56, wallH - 0.95, 67.2], [sx, 1.0 + (wallH - 0.95) * 0.5, -1.0], brickMat);
    localBox(g, [0.82, 0.22, 67.6], [sx, wallH + 0.11, -1.0], lm.greyTileRoof);
  }
  localBox(g, [61.2, 1.05, 0.68], [0, 0.52, -34.4], lm.ashlarStone);
  localBox(g, [61.2, wallH - 0.95, 0.56], [0, 1.0 + (wallH - 0.95) * 0.5, -34.4], brickMat);
  localBox(g, [61.6, 0.22, 0.82], [0, wallH + 0.11, -34.4], lm.greyTileRoof);
  for (const sx of [-18.2, 18.2]) {
    localBox(g, [24.2, 1.05, 0.68], [sx, 0.52, 32.4], lm.ashlarStone);
    localBox(g, [24.2, wallH - 0.95, 0.56], [sx, 1.0 + (wallH - 0.95) * 0.5, 32.4], brickMat);
    localBox(g, [24.6, 0.22, 0.82], [sx, wallH + 0.11, 32.4], lm.greyTileRoof);
  }

  // 1) 地主老财标志性防盗建筑：东南角与西北角双座三层收分青砖「防盗望楼 / 庄院更楼」（高 11.4m！）
  for (const [wxT, wzT] of [[28.2, 30.2], [-28.2, -32.2]]) {
    addBatteredBrickBlock(g, [6.2, 7.6, 6.2], [wxT, 3.85, wzT], brickMat, { batterRatio: 0.84, uvTileMeters: 1.9 });
    for (const wy of [3.8, 6.1]) {
      localBox(g, [0.36, 0.68, 6.4], [wxT, wy, wzT], lm.cedarTimber);
      localBox(g, [6.4, 0.68, 0.36], [wxT, wy, wzT], lm.cedarTimber);
    }
    // 顶层外挑木构巡更廊与歇山灰瓦尖顶
    localBox(g, [6.8, 0.24, 6.8], [wxT, 7.75, wzT], lm.lightCedar);
    localBox(g, [6.6, 0.56, 0.12], [wxT, 8.12, wzT + 3.25], lm.cedarTimber);
    localBox(g, [6.6, 0.56, 0.12], [wxT, 8.12, wzT - 3.25], lm.cedarTimber);
    localBox(g, [0.12, 0.56, 6.6], [wxT + 3.25, 8.12, wzT], lm.cedarTimber);
    localBox(g, [0.12, 0.56, 6.6], [wxT - 3.25, 8.12, wzT], lm.cedarTimber);
    localBox(g, [5.0, 2.45, 5.0], [wxT, 9.10, wzT], lm.cedarTimber);
    addCurvedHallRoof(g, 7.8, 7.8, 1.95, [wxT, 10.38, wzT], lm.greyTileRoof);
  }

  // 2) 南向三开间厚重门楼（「豐稔莊」/「員外第」右起横匾）+ 门前栓马桩列、饮马石槽与满载粮袋大车
  localBox(g, [12.8, 0.48, 4.8], [0, 0.24, 32.4], lm.ashlarStone);
  buildSongSteppedApproach(g, { x: 0, zStart: 34.6, yStart: 0.48, zEnd: 36.2, yEnd: 0.04, width: 5.2, withSpiritWay: false });
  for (const sx of [-4.2, 4.2]) {
    localBox(g, [3.8, 3.85, 4.2], [sx, 0.48 + 1.92, 32.4], brickMat);
  }
  for (const px of [-2.2, 2.2]) {
    for (const pz of [30.5, 34.3]) {
      localCyl(g, 0.16, 0.18, 3.95, [px, 0.48 + 1.98, pz], lm.cedarTimber, 9);
    }
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.18, 3.35, 1.85], [side * 1.92, 0.48 + 1.68, 31.8], lm.cedarTimber, side * 0.25);
  }
  localBox(g, [3.35, 0.74, 0.18], [0, 0.48 + 3.55, 34.48], titleVariant % 2 === 0 ? lm.plaqueFengrenZhuang : lm.plaqueYuanwaiDi);
  addCurvedHallRoof(g, 14.6, 6.4, 1.88, [0, 0.48 + 4.02, 32.4], lm.greyTileRoof);
  addSongDrumStonePair(g, 34.65, 2.25, 0.98, lm.ashlarStone);
  for (let hx = -12.5; hx <= -7.5; hx += 1.65) {
    localBox(g, [0.26, 1.45, 0.26], [hx, 0.75, 34.6], lm.ashlarStone);
    localCyl(g, 0.18, 0.15, 0.28, [hx, 1.58, 34.6], lm.whiteMarble, 8);
  }
  localBox(g, [3.2, 0.62, 0.95], [9.8, 0.32, 34.6], lm.ashlarStone);
  placeWorldFig(-2.8, 0.12, 34.4, 0.1, 'soldier', false, seed + 1);
  placeWorldFig(2.8, 0.12, 34.4, -0.1, 'soldier', false, seed + 2);

  // ==================== 【第一进：宽敞「收租晒谷大场院」 z ∈ [+9.5, +29.8]】 ====================
  // 场院铺设金黄夯土晒坪 (38m × 17m) + 12 只晒粮/晒辣椒大竹匾 + 石碾 + 石磨 + 手摇风谷车 + 双高草垛！
  localBox(g, [38.0, 0.12, 17.5], [0, 0.16, 20.2], tampedMat);
  const traySpots = [
    [-9.5, 24.5, true], [-6.2, 24.8, true], [-2.8, 24.2, false], [0.8, 24.6, true],
    [-9.2, 20.8, false], [-5.8, 21.2, true], [-2.4, 20.6, true], [1.2, 21.0, false],
    [-8.8, 17.2, true], [-5.2, 17.5, true], [4.6, 23.8, true], [7.8, 23.4, false],
  ];
  for (const [tx0, tz0, isGrain] of traySpots) {
    localCyl(g, 1.18, 1.10, 0.10, [tx0, 0.26, tz0], lm.lightCedar, 12);
    localCyl(g, 1.04, 1.06, 0.12, [tx0, 0.33, tz0], isGrain ? goldenGrainMat : lm.crimsonDrum, 12);
  }
  // 大青石碾子 (x = +7.5, z = +18.2) + 石磨 + 木风谷车 + 成垛粮袋 + 运粮板车
  localCyl(g, 1.35, 1.45, 0.48, [7.5, 0.42, 18.2], lm.ashlarStone, 14);
  localCyl(g, 0.48, 0.48, 0.96, [7.5, 0.92, 18.2], lm.whiteMarble, 12, [0, 0, Math.PI * 0.5]);
  localBox(g, [2.2, 1.65, 0.95], [11.8, 1.02, 18.4], lm.cedarTimber);
  localCyl(g, 0.62, 0.62, 0.98, [11.0, 1.25, 18.4], lm.lightCedar, 10, [Math.PI * 0.5, 0, 0]);
  for (let s = 0; s < 9; s++) {
    const sr = Math.floor(s / 3), sc = s % 3;
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), lm.ochreAwning);
    sack.scale.set(1.25, 0.58, 0.92);
    sack.position.set(14.5 + sc * 0.95, 0.36 + sr * 0.42, 22.8);
    g.add(sack);
  }
  // 高耸双圆锥金黄麦秸大草垛 (x = -14.8, z = +25.5 / +21.5)
  for (const [hx0, hz0, hr] of [[-14.8, 25.6, 1.85], [-15.2, 21.4, 1.55]]) {
    localCyl(g, hr * 0.88, hr, 1.85, [hx0, 1.10, hz0], lm.ochreAwning, 12);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(hr * 1.06, 2.05, 12), goldenGrainMat);
    cone.position.set(hx0, 2.95, hz0);
    g.add(cone);
  }

  // 东厢敞廊「賬房」（x = +22.8, z = +20.2，挂「賬房」右起木匾，账房先生执算盘收租，佃农挑担交粮！）
  localBox(g, [6.8, 0.42, 15.6], [22.8, 0.21, 20.2], lm.ashlarStone);
  localBox(g, [5.6, 3.15, 14.8], [23.4, 0.42 + 1.58, 20.2], lm.whitePlaster);
  for (let kz = 13.8; kz <= 26.6; kz += 3.2) {
    localCyl(g, 0.11, 0.12, 3.15, [19.8, 0.42 + 1.58, kz], lm.cedarTimber, 8);
  }
  localBox(g, [2.05, 0.54, 0.15], [19.65, 3.22, 20.2], lm.plaqueZhangfang, -Math.PI * 0.5);
  addCurvedHallRoof(g, 8.2, 16.8, 1.48, [22.8, 0.42 + 3.22, 20.2], lm.greyTileRoof);
  localBox(g, [1.15, 0.78, 2.2], [20.4, 0.82, 20.2], lm.cedarTimber); // 收租账桌
  placeWorldFig(21.3, 0.42, 20.2, -Math.PI * 0.5, 'scholar', false, seed + 11); // 账房先生
  placeWorldFig(17.8, 0.16, 19.6, Math.PI * 0.45, 'villager', true, seed + 12); // 交租佃户
  placeWorldFig(16.4, 0.16, 21.4, Math.PI * 0.35, 'villager', true, seed + 13);
  placeWorldFig(2.5, 0.18, 22.0, -0.6, 'villager', false, seed + 14); // 翻晒稻谷庄客

  // 西厢敞棚「骡马牲口厩」（x = -23.2, z = +18.2）
  localBox(g, [6.4, 0.26, 13.6], [-23.2, 0.13, 18.2], lm.ashlarStone);
  for (const px of [-25.8, -20.6]) {
    for (let kz = 12.2; kz <= 24.2; kz += 4.0) {
      localCyl(g, 0.11, 0.13, 2.95, [px, 1.60, kz], lm.cedarTimber, 7);
    }
  }
  localBox(g, [0.85, 0.58, 10.6], [-22.2, 0.52, 18.2], lm.lightCedar); // 饲马槽
  addCurvedHallRoof(g, 7.6, 14.8, 1.32, [-23.2, 3.12, 18.2], lm.greyTileRoof);

  // ==================== 【第二进：青砖仪门 + 员外五开间正堂「聚瑞堂」 z ∈ [-11.5, +8.8]】 ====================
  for (const sx of [-16.8, 16.8]) {
    localBox(g, [25.2, 2.85, 0.44], [sx, 1.42, 8.8], brickMat);
    localBox(g, [25.4, 0.18, 0.62], [sx, 2.94, 8.8], lm.greyTileRoof);
  }
  // 二进青砖仪门：中辟 3.1m 真实贯通门洞 + 两侧墩墙与八字大开朱红仪门扇！
  for (const side of [-1, 1]) {
    localBox(g, [1.85, 3.45, 3.2], [side * 2.475, 1.72, 8.8], brickMat);
    localBox(g, [0.14, 2.75, 1.42], [side * 1.42, 1.42, 8.25], lm.vermilionTimber, side * 0.25);
  }
  localBox(g, [3.12, 0.62, 3.2], [0, 3.14, 8.8], brickMat);
  addCurvedHallRoof(g, 8.2, 4.6, 1.38, [0, 3.52, 8.8], lm.greyTileRoof);

  // 二进东西厢房与大堂「聚瑞堂」(z = -3.8)
  for (const sx of [-19.5, 19.5]) {
    const inS = -Math.sign(sx);
    localBox(g, [5.6, 0.44, 11.8], [sx, 0.22, 0.2], lm.ashlarStone);
    localBox(g, [5.2, 3.15, 11.2], [sx, 0.44 + 1.58, 0.2], brickMat);
    addMullionedWindowOrDoor(g, {
      width: 2.05, height: 2.28, pos: [sx + inS * 2.64, 0.44 + 1.18, 0.2],
      rotY: inS > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, isDoor: true, bays: 4,
      frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
    });
    addCurvedHallRoof(g, 6.8, 12.6, 1.38, [sx, 0.44 + 3.22, 0.2], lm.greyTileRoof);
  }
  const mW = 21.6, mD = 9.4, mBase = 0.96, mH = 4.35, mz0 = -4.2;
  localBox(g, [mW + 1.8, mBase, mD + 2.2], [0, mBase * 0.5, mz0 + 0.3], lm.ashlarStone);
  registerWalkablePlatform(g, { x: 0, z: mz0 + 0.3, width: mW + 1.8, depth: mD + 2.2, topY: mBase });
  buildSongSteppedApproach(g, { x: 0, zStart: mz0 + mD * 0.5 + 1.4, yStart: mBase, zEnd: mz0 + mD * 0.5 + 3.2, yEnd: 0.08, width: 5.2, withSpiritWay: false });
  localBox(g, [mW - 0.6, mH, mD - 0.6], [0, mBase + mH * 0.5, mz0], brickMat);
  for (let px = -9.8; px <= 9.81; px += 3.92) {
    localCyl(g, 0.17, 0.19, mH, [px, mBase + mH * 0.5, mz0 + mD * 0.5 - 0.14], lm.vermilionTimber, 10);
  }
  for (const mx of [-3.92, 0, 3.92]) {
    addMullionedWindowOrDoor(g, { width: 2.55, height: 2.95, pos: [mx, mBase + 1.52, mz0 + mD * 0.5 - 0.24], rotY: 0, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [3.55, 0.74, 0.18], [0, mBase + mH - 0.52, mz0 + mD * 0.5 + 0.08], lm.plaqueJuruiTang);
  addCurvedHallRoof(g, mW + 2.8, mD + 2.6, 2.25, [0, mBase + mH + 0.15, mz0], lm.greyTileRoof);
  placeWorldFig(0, 0.98, mz0 + 5.2, 0, 'merchant', false, seed + 21); // 锦袍胖员外立于堂前巡视！

  // ==================== 【第三进：后院「藏銀庫樓」+ 四座大型「豐盈倉」圆/方大粮仓群 z ∈ [-33.2, -13.5]】 ====================
  // 西北：二层厚砖铁棂「员外藏银库楼」(x = -14.5, z = -22.8)
  localBox(g, [14.6, 0.65, 8.6], [-14.5, 0.32, -22.8], lm.ashlarStone);
  localBox(g, [13.8, 3.45, 7.8], [-14.5, 0.65 + 1.72, -22.8], brickMat);
  addCurvedHallRoof(g, 15.4, 9.2, 1.15, [-14.5, 0.65 + 3.50, -22.8], lm.greyTileRoof);
  localBox(g, [12.4, 2.95, 6.8], [-14.5, 4.45 + 1.48, -22.8], brickMat);
  for (const wx of [-18.2, -14.5, -10.8]) {
    addMullionedWindowOrDoor(g, { width: 1.45, height: 1.15, pos: [wx, 5.95, -19.35], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  addCurvedHallRoof(g, 14.4, 8.6, 1.95, [-14.5, 7.48, -22.8], lm.greyTileRoof);

  // 东北：地主老财核心财富象征 —— 3 座巨型高脚防鼠圆顶大粮囤 + 1 座五开间架空「豐倉」大仓廒！
  localBox(g, [13.8, 0.95, 6.8], [13.5, 0.55, -27.2], lm.ashlarStone);
  localBox(g, [13.2, 3.25, 6.2], [13.5, 1.02 + 1.62, -27.2], lm.cedarTimber);
  localBox(g, [2.45, 0.58, 0.16], [13.5, 3.85, -24.02], lm.plaqueFengyingCang);
  addCurvedHallRoof(g, 15.0, 7.8, 1.65, [13.5, 4.35, -27.2], lm.greyTileRoof);

  for (const [gx0, gz0] of [[6.2, -17.8], [14.2, -17.8], [22.2, -17.8]]) {
    localCyl(g, 3.05, 3.25, 0.72, [gx0, 0.36, gz0], lm.ashlarStone, 14);
    localCyl(g, 2.85, 2.85, 3.25, [gx0, 0.72 + 1.62, gz0], lm.ochreAwning, 16);
    for (const bandY of [1.35, 2.35, 3.35]) {
      localCyl(g, 2.91, 2.91, 0.10, [gx0, bandY, gz0], lm.cedarTimber, 16);
    }
    const gCone = new THREE.Mesh(new THREE.ConeGeometry(3.55, 2.15, 16), lm.greyTileRoof);
    gCone.position.set(gx0, 0.72 + 3.25 + 1.05, gz0);
    gCone.castShadow = true;
    g.add(gCone);
  }

  groundAt.addPavedZone?.(x - hw - 3, x + hw + 3, z - hl - 3, z + hl + 4);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 2.0,
    depth: compL + 2.5,
    yaw,
    kind: 'rural-landlord-estate',
    ref: g,
  });
  // 仅对聚瑞堂、藏银库楼、丰仓与厢房实墙设碰撞体，开放庄门、晒谷场、二进仪门与登堂石阶！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, mBase - 0.1, mz0, mW - 0.8, mH + 2.4, mD - 0.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -14.5, 0.2, -22.8, 13.8, 8.8, 7.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 13.5, 0.2, -27.2, 13.2, 5.6, 6.2);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -19.5, 0.2, 0.2, 5.2, 4.4, 11.2);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 19.5, 0.2, 0.2, 5.2, 4.4, 11.2);

  return { group: g, x, z, yaw, width: compW, depth: compL, kind: 'rural-landlord-estate' };
}

// ============================================================================
// 10. 《平江图》北宋望州一体式「平江知州府牙城子城」（78m × 48m，严格坐北朝南 yaw=0！）
//     彻底取代旧版“东门朝西小衙门嵌套大空院”的不合理布局：
//     - 外筑 4.2m 青砖雉堞子城垣 + 四隅角台 + 正南居中重檐歇山「宣化子城门楼」（挂「知州府」「宣化門」双匾）
//     - 中路礼制正轴（x = 0，坐北朝南）：石狮肃静回避仪仗 -> 三开间「儀門」 -> 御制「戒石坊」 ->
//       汉白玉丹墀重檐七开间正堂「設廳」（明鏡高懸） -> 二堂议事厅与重檐「清風樓」
//     - 西路吏治轴（x = -23.5）：吏户礼兵刑工「六曹科房廊院」+ 二层「架閣庫」官牍楼
//     - 东路州衙后苑轴（x = +24.0）：知州「東花廳」+ 叠石翡翠荷池 + 六角赏荷亭与修竹苍松！
// ============================================================================
export function buildPrefecturalSubCitadelYamen({
  parent,
  figureParent = null,
  x,
  z,
  yaw = 0, // 严格坐北朝南！
  mats,
  groundAt,
  colliders,
}) {
  const lm = getSongCityLandmarkMaterials();
  const wallMats = getSongCityWallMaterials();
  const compW = 78.0, compL = 48.0;
  const hw = compW * 0.5, hl = compL * 0.5;
  const baseG = Math.max(2.34, groundAt(x, z));

  const g = new THREE.Group();
  g.name = 'song-prefectural-subcitadel-yamen';
  g.position.set(x, baseG, z);
  g.rotation.y = yaw;
  parent.add(g);

  const cityBrick = wallMats.prefectBrick ?? lm.ashlarStone;
  const darkBrick = wallMats.prefectBrickDark ?? lm.ashlarStone;
  const boxFn = (grp, sz, pos, mat) => localBox(grp, sz, pos, mat);

  // 0) 满铺青白条石牙城大院台基
  localBox(g, [compW, 2.2, compL], [0, -1.02, 0], lm.ashlarStone);
  localBox(g, [compW - 0.8, 0.18, compL - 0.8], [0, 0.06, 0], lm.slatePave);

  // 1) 四周 4.1m 收分青砖雉堞子城墙（正南 z = +23.2 正中豁开 8.8m 宣化门洞，绝不偏置东墙！）
  const subWallH = 4.10;
  const buildSpan = (cxW, czW, len, alongX, outSign) => {
    const sg = new THREE.Group();
    sg.position.set(cxW, 0, czW);
    if (!alongX) sg.rotation.y = -Math.PI * 0.5;
    g.add(sg);
    localBox(sg, [len + 0.2, 0.85, 1.95], [0, 0.42, 0], lm.ashlarStone);
    addBatteredBrickBlock(sg, [len, subWallH - 0.75, 1.75], [0, 0.75 + (subWallH - 0.75) * 0.5, 0], cityBrick, { batterRatio: 0.88, uvTileMeters: 1.92 });
    localBox(sg, [len + 0.16, 0.18, 1.66], [0, subWallH + 0.09, 0], lm.slatePave);
    buildSongWallParapets(sg, {
      len,
      walkTopY: subWallH + 0.18,
      topThick: 1.56,
      localOutZ: alongX ? Math.sign(outSign) : -Math.sign(outSign),
      brickMat: cityBrick,
      darkBrickMat: darkBrick,
      slabMat: lm.whiteMarble,
      roofMat: lm.greyTileRoof,
      box: boxFn,
      merlonPitch: 2.1,
      merlonWidth: 1.32,
      breastHeight: 0.46,
      merlonHeight: 0.42,
    });
  };
  buildSpan(0, -23.2, 76.4, true, -1);            // 北子城垣
  buildSpan(-22.2, 23.2, 32.0, true, 1);          // 南子城垣西翼
  buildSpan(22.2, 23.2, 32.0, true, 1);           // 南子城垣东翼
  buildSpan(-38.2, 0, 46.4, false, -1);           // 西子城垣
  buildSpan(38.2, 0, 46.4, false, 1);             // 东子城垣

  // 正南中央重檐子城门楼「宣化門 / 知州府」(x = 0, z = +23.2) + 双石狮 + 申明亭/旌善亭鸣冤大鼓
  for (const sx of [-5.2, 5.2]) {
    addBatteredBrickBlock(g, [3.6, subWallH + 0.4, 3.8], [sx, (subWallH + 0.4) * 0.5, 23.2], cityBrick, { batterRatio: 0.88 });
  }
  localBox(g, [14.2, 1.25, 3.6], [0, subWallH - 0.15, 23.2], cityBrick);
  localBox(g, [14.6, 0.24, 3.9], [0, subWallH + 0.55, 23.2], lm.whiteMarble);
  for (const side of [-1, 1]) {
    localBox(g, [0.18, 3.45, 1.85], [side * 2.95, 1.78, 22.8], lm.vermilionTimber, side * 0.22);
  }
  localBox(g, [11.6, 3.05, 3.4], [0, subWallH + 0.67 + 1.52, 23.2], lm.palaceRedWall);
  for (let px = -5.2; px <= 5.21; px += 2.6) {
    localCyl(g, 0.13, 0.15, 3.05, [px, subWallH + 0.67 + 1.52, 24.92], lm.vermilionTimber, 9);
  }
  localBox(g, [3.25, 0.72, 0.18], [0, subWallH + 3.35, 25.08], lm.plaqueZhizhouFu);
  localBox(g, [2.85, 0.60, 0.18], [0, subWallH - 0.22, 25.06], lm.plaqueXuanhuaMen);
  addCurvedHallRoof(g, 14.4, 5.6, 1.82, [0, subWallH + 3.82, 23.2], lm.celadonGlazeRoof);
  addSongGuardianLionPair(g, 25.4, 3.4, 0.96, lm.whiteMarble);
  for (const sx of [-9.2, 9.2]) {
    localBox(g, [3.4, 0.36, 3.4], [sx, 0.18, 18.8], lm.whiteMarble);
    for (const px of [-1.3, 1.3]) for (const pz of [-1.3, 1.3]) {
      localCyl(g, 0.09, 0.10, 2.55, [sx + px, 1.62, 18.8 + pz], lm.vermilionTimber, 8);
    }
    if (sx < 0) localCyl(g, 0.44, 0.48, 0.56, [sx, 1.55, 18.8], lm.crimsonDrum, 12, [Math.PI * 0.5, 0, 0]);
    addCurvedHallRoof(g, 4.4, 4.4, 1.18, [sx, 2.95, 18.8], lm.greyTileRoof);
  }
  for (const [sx, signMat] of [[-5.6, lm.plaqueYamenSolemn], [5.6, lm.plaqueYamenAvoid]]) {
    localBox(g, [0.10, 1.95, 0.10], [sx, 1.02, 19.6], lm.vermilionTimber);
    localBox(g, [0.68, 1.12, 0.12], [sx, 1.85, 19.6], signMat);
  }

  // 2) 中路正轴（x = 0）：三开间朱红「儀門」(z = +13.2) -> 「戒石铭碑亭」(z = +6.8) -> 七开间重檐大堂「設廳」(z = -2.4) -> 二层「清風樓」(z = -15.8)
  localBox(g, [11.2, 0.38, 3.6], [0, 0.19, 13.2], lm.whiteMarble);
  for (const px of [-4.8, -1.8, 1.8, 4.8]) {
    for (const pz of [11.7, 14.7]) localCyl(g, 0.13, 0.15, 3.15, [px, 0.38 + 1.58, pz], lm.vermilionTimber, 9);
  }
  for (const sx of [-3.3, 3.3]) localBox(g, [2.8, 2.95, 2.8], [sx, 0.38 + 1.48, 13.2], lm.palaceRedWall);
  localBox(g, [2.35, 0.54, 0.16], [0, 3.28, 14.82], lm.plaqueYiMen);
  addCurvedHallRoof(g, 12.8, 5.2, 1.45, [0, 3.62, 13.2], lm.celadonGlazeRoof);
  for (const sx of [-9.8, 9.8]) {
    localBox(g, [8.4, 2.65, 0.36], [sx, 1.32, 13.2], lm.whitePlaster);
    localBox(g, [8.6, 0.18, 0.54], [sx, 2.72, 13.2], lm.greyTileRoof);
  }

  // 御制戒石碑亭 (z = +6.8)
  localBox(g, [3.2, 0.34, 2.6], [0, 0.17, 6.8], lm.whiteMarble);
  for (const px of [-1.25, 1.25]) for (const pz of [5.8, 7.8]) {
    localCyl(g, 0.09, 0.10, 2.65, [px, 1.66, pz], lm.vermilionTimber, 8);
  }
  localBox(g, [0.96, 1.75, 0.24], [0, 1.22, 6.8], lm.plaqueJieshiStele);
  addCurvedHallRoof(g, 4.2, 3.6, 1.12, [0, 3.04, 6.8], lm.celadonGlazeRoof);

  // 汉白玉崇台七开间重檐歇山知州大堂「設廳」(z = -2.6，挂「明鏡高懸」巨匾)
  const hW = 22.8, hD = 10.2, hBase = 1.22, hH = 4.65, hz = -2.6;
  localBox(g, [hW + 2.6, hBase, hD + 3.2], [0, hBase * 0.5, hz + 0.5], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: hz + 0.5, width: hW + 2.6, depth: hD + 3.2, topY: hBase });
  buildSongSteppedApproach(g, { x: 0, zStart: hz + hD * 0.5 + 2.1, yStart: hBase, zEnd: hz + hD * 0.5 + 4.4, yEnd: 0.08, width: 6.2, withSpiritWay: true });
  localBox(g, [hW - 0.6, hH, hD - 0.6], [0, hBase + hH * 0.5, hz], lm.palaceRedWall);
  for (let px = -10.8; px <= 10.81; px += 3.6) {
    localCyl(g, 0.17, 0.19, hH, [px, hBase + hH * 0.5, hz + hD * 0.5 - 0.12], lm.vermilionTimber, 10);
    localCyl(g, 0.17, 0.19, hH, [px, hBase + hH * 0.5, hz - hD * 0.5 + 0.12], lm.vermilionTimber, 10);
  }
  for (const mx of [-3.6, 0, 3.6]) {
    addMullionedWindowOrDoor(g, { width: 2.55, height: 3.15, pos: [mx, hBase + 1.62, hz + hD * 0.5 - 0.24], rotY: 0, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  for (const wx of [-7.2, 7.2]) {
    addMullionedWindowOrDoor(g, { width: 2.15, height: 1.75, pos: [wx, hBase + 2.25, hz + hD * 0.5 - 0.24], rotY: 0, isDoor: false, bays: 4, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  addDougongBracketRow(g, { span: hW - 0.8, x: 0, y: hBase + hH - 0.18, z: hz + hD * 0.5, rotY: 0, count: 13, scale: 0.94, mat: lm.vermilionTimber });
  localBox(g, [3.85, 0.80, 0.20], [0, hBase + hH - 0.56, hz + hD * 0.5 + 0.12], lm.plaqueMingjing);
  addCurvedHallRoof(g, hW + 3.4, hD + 3.0, 1.48, [0, hBase + 3.55, hz], lm.greyTileRoof);
  addCurvedHallRoof(g, hW + 2.4, hD + 2.2, 2.42, [0, hBase + hH + 0.24, hz], lm.celadonGlazeRoof);

  // 后进二层重檐「清風樓」与退思二堂 (z = -16.2)
  localBox(g, [17.2, 0.56, 7.2], [0, 0.28, -16.2], lm.whiteMarble);
  localBox(g, [16.2, 3.25, 6.4], [0, 0.56 + 1.62, -16.2], lm.whitePlaster);
  addCurvedHallRoof(g, 18.0, 8.0, 1.15, [0, 0.56 + 3.32, -16.2], lm.greyTileRoof);
  localBox(g, [14.2, 2.75, 5.4], [0, 4.25 + 1.38, -16.2], lm.cedarTimber);
  for (const ux of [-4.2, 0, 4.2]) {
    addMullionedWindowOrDoor(g, { width: 2.2, height: 1.45, pos: [ux, 5.65, -13.48], rotY: 0, isDoor: false, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.85, 0.62, 0.16], [0, 6.72, -13.38], lm.plaqueQingfeng);
  addCurvedHallRoof(g, 16.2, 7.4, 1.95, [0, 7.08, -16.2], lm.celadonGlazeRoof);

  // 3) 西路吏治院（x ∈ [-36, -15]）：南北双排「六曹科房」连廊官署 + 二层「架閣庫」档案楼（填满西翼绝无空地！）
  for (const sx of [-14.2, 14.2]) {
    for (const [za, zb] of [[-22.6, -6.5], [-2.5, 22.6]]) {
      localBox(g, [0.34, 2.75, zb - za], [sx, 1.38, (za + zb) * 0.5], lm.whitePlaster);
      localBox(g, [0.52, 0.16, zb - za + 0.2], [sx, 2.82, (za + zb) * 0.5], lm.greyTileRoof);
    }
  }
  for (const [cxK, czK, ryK] of [[-31.5, 8.5, Math.PI * 0.5], [-19.5, 8.5, -Math.PI * 0.5]]) {
    localBox(g, [5.2, 0.36, 18.6], [cxK, 0.18, czK], lm.ashlarStone);
    localBox(g, [4.6, 3.05, 17.8], [cxK, 0.36 + 1.52, czK], lm.whitePlaster);
    for (const oz of [-5.4, 0, 5.4]) {
      addMullionedWindowOrDoor(g, {
        width: 1.95, height: 2.18, pos: [cxK + Math.sin(ryK) * 2.34, 0.36 + 1.15, czK + oz],
        rotY: ryK, isDoor: true, bays: 3, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
      });
    }
    addCurvedHallRoof(g, 6.2, 19.2, 1.28, [cxK, 0.36 + 3.12, czK], lm.greyTileRoof);
  }
  // 西北二层官府文书「架閣庫」(x = -25.5, z = -14.8)
  localBox(g, [14.8, 0.52, 7.6], [-25.5, 0.26, -14.8], lm.ashlarStone);
  localBox(g, [14.0, 3.15, 6.8], [-25.5, 0.52 + 1.58, -14.8], lm.whitePlaster);
  addCurvedHallRoof(g, 15.6, 8.2, 1.10, [-25.5, 0.52 + 3.20, -14.8], lm.greyTileRoof);
  localBox(g, [12.4, 2.65, 5.8], [-25.5, 4.05 + 1.32, -14.8], lm.cedarTimber);
  localBox(g, [2.35, 0.56, 0.16], [-25.5, 6.38, -11.82], lm.plaqueJiageKu);
  addCurvedHallRoof(g, 14.2, 7.4, 1.75, [-25.5, 6.78, -14.8], lm.greyTileRoof);

  // 4) 东路州衙花厅后苑（x ∈ [+15, +36]）：五开间「東花廳」+ 翡翠荷花池 + 太湖石假山六角亭（填满东翼！）
  localBox(g, [15.2, 0.48, 7.4], [25.8, 0.24, -14.8], lm.whiteMarble);
  localBox(g, [14.2, 3.45, 6.6], [25.8, 0.48 + 1.72, -14.8], lm.whitePlaster);
  for (const mx of [-3.6, 0, 3.6]) {
    addMullionedWindowOrDoor(g, { width: 2.15, height: 2.38, pos: [25.8 + mx, 0.48 + 1.25, -11.46], rotY: 0, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.65, 0.58, 0.16], [25.8, 3.58, -11.38], lm.plaqueDongHuaTing);
  addCurvedHallRoof(g, 16.4, 8.2, 1.72, [25.8, 0.48 + 3.52, -14.8], lm.celadonGlazeRoof);

  // 东苑荷池与六角亭 (z ∈ [-4.5, +16.5])
  localBox(g, [13.6, 0.30, 15.8], [25.5, 0.15, 5.5], lm.ashlarStone);
  localBox(g, [12.4, 0.14, 14.6], [25.5, 0.24, 5.5], lm.panPoolJade);
  populateOrganicLotusDrifts({
    root: g,
    coves: [{ cx: 25.5, cz: 5.5, rx: 4.2, rz: 5.2, count: 24, scaleMul: 0.85 }],
    groundAt: null,
    timeUniform: mats?.water?.uniforms?.time ?? { value: 0 },
    seedBase: 4299,
  });
  addCraggyCliffBoulders(g, 31.8, 1.15, 16.2, { count: 8, spreadX: 2.8, spreadZ: 2.4, scale: 1.65, seed: 4305 });
  localCyl(g, 2.9, 3.2, 0.48, [19.8, 0.28, 16.8], lm.whiteMarble, 6);
  for (let c = 0; c < 6; c++) {
    const ca = (c / 6) * TAU + Math.PI / 6;
    localCyl(g, 0.095, 0.11, 2.65, [19.8 + Math.cos(ca) * 2.35, 1.82, 16.8 + Math.sin(ca) * 2.35], lm.vermilionTimber, 8);
  }
  const yHex = createOctagonalCurvedRoofGeometry({ innerR: 0.16, outerR: 3.85, rise: 1.62, cornerLift: 0.28, radialSegs: 6 });
  const yhMesh = new THREE.Mesh(yHex, lm.celadonGlazeRoof);
  yhMesh.position.set(19.8, 3.16, 16.8);
  g.add(yhMesh);

  // 衙役仪仗与知州官员点景
  const figTarget = figureParent || parent;
  for (const [fx, fz, fyaw, role, sd] of [
    [-3.2, 24.8, 0, 'soldier', 4201],
    [3.2, 24.8, 0, 'soldier', 4202],
    [-3.6, 8.8, Math.PI * 0.5, 'bailiff', 4203],
    [3.6, 8.8, -Math.PI * 0.5, 'bailiff', 4204],
    [0, 3.2, 0, 'scholar', 4205],
    [-25.5, 8.5, 0.4, 'scholar', 4206],
    [25.8, -9.8, 0.2, 'scholar', 4207],
  ]) {
    const fig = buildSongFigure({ role, scale: 1.02, seed: sd });
    fig.position.set(x + fx, baseG + 0.16, z + fz);
    fig.rotation.y = fyaw;
    figTarget.add(fig);
  }

  groundAt.addPavedZone?.(x - hw - 3, x + hw + 3, z - hl - 3, z + hl + 4);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 1.6,
    depth: compL + 2.4,
    yaw,
    kind: 'prefectural-sub-citadel',
    ref: g,
  });
  // 仅对设厅大堂与后进清风楼实墙设碰撞体，开放子城谯楼大门、庭院与升堂御路踏道！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, 1, 0, hBase - 0.1, hz, hW - 0.8, hH + 2.8, hD - 0.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, 1, 0, 0.2, -16.2, 16.2, 8.6, 6.4);

  return { group: g, x, z, yaw, width: compW, depth: compL, kind: 'prefectural-sub-citadel' };
}


