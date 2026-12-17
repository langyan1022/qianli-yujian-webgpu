import * as THREE from 'three/webgpu';
import { SCROLL_MAPPING, SCROLL_SEGMENTS } from './scroll-profile.js';
import { WORLD_DISTRICTS, districtAt } from './world-plan.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
const lerp = THREE.MathUtils.lerp;

function worldToScrollLocal(worldX) {
  return lerp(
    SCROLL_MAPPING.scrollFrom,
    SCROLL_MAPPING.scrollTo,
    (worldX - SCROLL_MAPPING.worldFrom) / (SCROLL_MAPPING.worldTo - SCROLL_MAPPING.worldFrom),
  );
}

function hashSeed(index, salt) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// 按七大区段平滑插值水面开阔倍率
export function waterScaleAt(x) {
  const centers = WORLD_DISTRICTS.map(district => (district.from + district.to) * .5);
  if (x <= centers[0]) return WORLD_DISTRICTS[0].waterScale;
  for (let index = 0; index < centers.length - 1; index++) {
    if (x <= centers[index + 1]) {
      const t = (x - centers[index]) / (centers[index + 1] - centers[index]);
      const smooth = t * t * (3 - 2 * t);
      return lerp(WORLD_DISTRICTS[index].waterScale, WORLD_DISTRICTS[index + 1].waterScale, smooth);
    }
  }
  return WORLD_DISTRICTS[WORLD_DISTRICTS.length - 1].waterScale;
}

export function opennessAt(x) {
  const centers = WORLD_DISTRICTS.map(district => (district.from + district.to) * .5);
  if (x <= centers[0]) return WORLD_DISTRICTS[0].openness ?? .5;
  for (let index = 0; index < centers.length - 1; index++) {
    if (x <= centers[index + 1]) {
      const t = (x - centers[index]) / (centers[index + 1] - centers[index]);
      const smooth = t * t * (3 - 2 * t);
      return lerp(WORLD_DISTRICTS[index].openness ?? .5, WORLD_DISTRICTS[index + 1].openness ?? .5, smooth);
    }
  }
  return WORLD_DISTRICTS[WORLD_DISTRICTS.length - 1].openness ?? .5;
}

// 大曲率自然蜿蜒主江中心线：
// 1. 在七大区段交界处 (-6400, -3200, -800, 1600, 4800, 7200) 保持一阶连续并靠近 z = 0，确保交界水面 100% 贯通；
// 2. 在主峰竞秀核心区 (-800..1600) 精准对齐既有桥梁、码头、水磨与三条逐鹤航线；
// 3. 在其余区段形成 ±140m ~ ±260m 的 S 形大江湾（「水随山转、山因水活」）。
export function riverCenterAt(x) {
  const district = districtAt(x);
  const u = clamp((x - district.from) / (district.to - district.from), 0, 1);
  const arch = Math.pow(Math.sin(Math.PI * u), 2);
  const sCurve = Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u);
  const [archAmp = 0, sAmp = 0] = district.meander ?? [0, 0];
  const coreProtect = 1 - smoothstep(-950, -520, x) * (1 - smoothstep(1380, 1750, x));
  const baseWave = -8 + (28 * Math.sin(x / 1550) + 14 * Math.sin(x / 460)) * (.55 + .45 * coreProtect);
  return baseWave + (archAmp * arch + sAmp * sCurve) * coreProtect;
}

// 大开大合主航道半宽：
// 峡江段（千峰层叠）收束至 ~92-135m，开阔段（卷首水口 / 江湾洲渚 / 平阔烟波）放开至 260-560m（总宽 520-1120m+）。
export function riverHalfAt(x) {
  const scrollX = worldToScrollLocal(x);
  const segment = SCROLL_SEGMENTS.find(([from, to]) => scrollX >= from && scrollX < to);
  const scrollOpen = segment ? clamp(.52 + 1.1 * segment[4], .52, 1.32) : 1;
  const open = opennessAt(x);
  const coreMask = smoothstep(-900, -450, x) * (1 - smoothstep(1350, 1750, x));
  const coreHalf = (66 + 22 * Math.sin(x / 620) + 9 * Math.sin(x / 230)) * scrollOpen;
  const grandHalf = lerp(92, 520, Math.pow(open, 1.22)) * (.88 + .12 * Math.sin(x / 530) + .05 * Math.cos(x / 240));
  return lerp(grandHalf, coreHalf, coreMask);
}

// 南岸内湖/洲渚港汊中心线（在江天渔村、江湾洲渚段形成与主江贯通的双水道洲渚格局）
export function southernChannelCenterAt(x) {
  const district = districtAt(x);
  const base = district.branch ? district.branch.z : x < 0 ? 410 : 440;
  return base + 56 * Math.sin(x / 840 + .5) + 20 * Math.sin(x / 310);
}

export function southernChannelHalfAt(x) {
  const district = districtAt(x);
  if (!district.branch) return 0;
  const u = clamp((x - district.from) / (district.to - district.from), 0, 1);
  const fade = smoothstep(0, .05, u) * smoothstep(1, .95, u);
  return district.branch.half * (.9 + .18 * Math.sin(x / 420)) * fade;
}

// 生成符合北宋「主山堂堂、群峰揖让」章法的 7 峰结构（确保 components.length >= 6 兼容聚落生态采样）
export function mountainSubPeaks(seedIndex, { pale = false, channel = false, mainPeak = false } = {}) {
  if (channel) {
    // 飞泉山体：东西双崖夹峙中央山涧，形成深邃三叠瀑谷
    return [
      { x: -.42, z: -.18, sx: .38, sz: .46, h: .98, angle: -.18 },
      { x: .14, z: -.20, sx: .42, sz: .48, h: 1.0, angle: .16 },
      { x: -.16, z: -.48, sx: .44, sz: .34, h: .92, angle: .04 },
      { x: .46, z: .14, sx: .32, sz: .38, h: .64, angle: -.22 },
      { x: -.54, z: .28, sx: .28, sz: .36, h: .54, angle: .24 },
      { x: .16, z: .42, sx: .36, sz: .32, h: .42, angle: .10 },
      { x: -.44, z: .54, sx: .26, sz: .28, h: .30, angle: -.12 },
    ];
  }
  if (mainPeak) {
    // 核心主峰：矾头方阔主巅，保证御剑登顶稳固落脚
    return [
      { x: -.08, z: -.14, sx: .46, sz: .46, h: 1.0, angle: .06 },
      { x: .34, z: .04, sx: .35, sz: .40, h: .68, angle: -.22 },
      { x: -.42, z: .18, sx: .33, sz: .36, h: .52, angle: .24 },
      { x: .08, z: .48, sx: .38, sz: .30, h: .36, angle: -.08 },
      { x: .52, z: .38, sx: .26, sz: .30, h: .34, angle: .18 },
      { x: -.56, z: -.12, sx: .28, sz: .34, h: .35, angle: -.26 },
      { x: -.58, z: .46, sx: .25, sz: .26, h: .22, angle: .14 },
    ];
  }
  const stretch = pale ? 1.32 : 1;
  const templates = [
    { x: -.12, z: -.18, sx: .44, sz: .44, h: 1.0 },
    { x: .34, z: -.02, sx: .36, sz: .40, h: .72 },
    { x: -.42, z: .16, sx: .34, sz: .37, h: .56 },
    { x: .08, z: .48, sx: .40, sz: .30, h: .36 },
    { x: .50, z: .36, sx: .28, sz: .32, h: .38 },
    { x: -.56, z: -.12, sx: .29, sz: .34, h: .36 },
    { x: -.58, z: .46, sx: .26, sz: .27, h: .24 },
  ];
  return templates.map((base, idx) => {
    const jx = (hashSeed(seedIndex, idx * 3 + 1) - .5) * .11;
    const jz = (hashSeed(seedIndex, idx * 3 + 2) - .5) * .10;
    const jh = idx === 0 ? 1 : .86 + hashSeed(seedIndex, idx * 3 + 3) * .24;
    const rot = (hashSeed(seedIndex, idx * 3 + 4) - .5) * (pale ? .45 : .78);
    return {
      x: clamp(base.x + jx, -.68, .68),
      z: clamp(base.z + jz, -.64, .64),
      sx: base.sx * stretch,
      sz: base.sz * (pale ? .88 : 1),
      h: base.h * jh,
      angle: rot,
    };
  });
}

function smoothMax(a, b, k = .095) {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.max(a, b) + h * h * k * .25;
}

// 北宋山水山体高度合成：
// - 山顶：矾头圆融主脊（避免尖刺与圆球秃顶，保证御剑落脚稳定）
// - 山腰：折带/斧劈层理与山坳沟谷
// - 山脚：凹曲坡积裙柔和入水或铺入平畴（彻底消除 60° 陡壁窝头山脚，且单调顺坡排水无死坑）
export function sampleSongMountain(u, v, { components, height, phase = 0, rx = 180, rz = 140, worldX = 0, worldZ = 0, terraces = [], relief = true, fractures = true }) {
  const edgeU = 1 - Math.abs(u), edgeV = 1 - Math.abs(v);
  const edge = Math.min(edgeU, edgeV);
  if (edge <= 0) return { y: 0, local: 0, side: 0, ridge: 0 };

  const radial = Math.hypot(u, v);
  // 两座临江渡口山居岛（古寺渡与东坞渡）保持原有平顺岸线梯度，其余群山向平地伸展辐射支脉
  const preserveShore = (worldX === 1100 && worldZ === -340) || (worldX === 2460 && worldZ === -600);
  const spurScale = preserveShore ? 0 : 1;
  // 扭曲极角形成向四周平地自然伸展的辐射状山脚支脉余脉与扇形山前坳口（外框 edge=0 严格归零确保水线闭合！）
  const theta = Math.atan2(v, u) + .24 * Math.sin(u * 2.6 + v * 2.2 + phase) + .12 * Math.cos(u * 4.5 - v * 3.8 - phase * .7);
  const spurFinger =
    .50 * (.5 + .5 * Math.cos(theta * 5 + phase * 1.15)) +
    .32 * (.5 + .5 * Math.sin(theta * 8 - phase * .65)) +
    .18 * (.5 + .5 * Math.cos(theta * 13 + phase * 1.85));
  const outerReach = 1.15 + .16 * spurFinger * spurScale * smoothstep(.10, .30, edge);
  const apronEnvelope = smoothstep(0, .14, edge) * (1 - smoothstep(.94, outerReach, radial));
  if (apronEnvelope <= 0) return { y: 0, local: 0, side: 0, ridge: 0 };

  const warpFade = smoothstep(.03, .22, edge);
  const warpU = (.046 * Math.sin(v * 4.1 + phase) + .020 * Math.sin(v * 8.4 - u * 2.8 + phase * .7)) * warpFade;
  const warpV = (.042 * Math.cos(u * 3.7 - phase * .6) + .018 * Math.sin(u * 7.5 + v * 3.9)) * warpFade;

  let top1 = 0, top2 = 0, bestLocal = 0, bestSide = 0, bestRidge = 0;
  for (let idx = 0; idx < components.length; idx++) {
    const p = components[idx];
    const ca = Math.cos(p.angle || 0), sa = Math.sin(p.angle || 0);
    const a = u + warpU - p.x, b = v + warpV - p.z;
    const du = (a * ca - b * sa) / p.sx;
    const dv = (a * sa + b * ca) / p.sz;
    const d2 = du * du * .64 + dv * dv * .79;
    const dLimit = 1.52 + .14 * spurFinger * spurScale;
    if (d2 >= dLimit + .04) continue;

    // 凹曲山麓坡积裙 + 支脉裙摆延伸
    const piedmont = Math.pow(Math.max(0, 1 - d2 / dLimit), lerp(1.82, 1.70, spurScale));
    // 宋画主脊脉络与矾头顶（0.058 平顶核避免刀刃尖顶，两侧陡立雄浑）
    const spineDist = Math.sqrt(du * du + .058);
    const alongEnvelope = Math.pow(Math.max(0, 1 - dv * dv * .88), 1.42);
    const crest = Math.exp(-(spineDist - .24) * 1.95) * alongEnvelope * .82;

    let raw = .58 * piedmont + .42 * crest;
    // 中高坡度区叠加岩层折带与顺坡水口
    const midBand = smoothstep(.18, .50, raw) * (1 - smoothstep(.78, .96, raw));
    const strata = .028 * Math.sin(raw * 11.5 + dv * 3.4 + phase) * midBand;
    const gully = -.042 * Math.pow(.5 + .5 * Math.sin(du * 5.2 + Math.sin(dv * 3.1) * .9 + phase + idx), 2.6) * midBand;
    // 山脚过渡带（raw ∈ [0.028, 0.46]，避开 y≈0 水际线）：叠加支脉岗垄、坡积扇与坡麓鼓丘，告别山脚直接一刀切入平地！
    const footBand = spurScale * smoothstep(.028, .10, raw) * (1 - smoothstep(.26, .46, raw));
    const knollWave =
      (.5 + .5 * Math.sin((u + warpU) * 7.2 + (v + warpV) * 5.8 + phase * 1.3 + idx)) *
      (.5 + .5 * Math.cos((u - warpV) * 5.4 - (v + warpU) * 6.9 - phase * .8));
    const foothillUndulation = footBand * (.052 * (spurFinger - .30) + .036 * Math.pow(knollWave, 1.35));

    const local = Math.max(0, raw + strata + gully + foothillUndulation);
    const value = p.h * local;
    if (value >= top1) {
      top2 = top1;
      top1 = value;
      bestLocal = local;
      bestSide = du;
      bestRidge = crest;
    } else if (value > top2) {
      top2 = value;
    }
  }

  const fused = top2 > 0 ? smoothMax(top1, top2 * .88, .095) : top1;
  // 外围坡脚余脉小丘包（仅在真实山脚 fused>0.028 处隆起，绝不伸入江面造成浅滩，高度约 3~18m）
  const skirtBand = spurScale * smoothstep(.028, .095, fused) * smoothstep(.06, .22, edge) * smoothstep(.50, .80, radial) * (1 - smoothstep(.96, outerReach, radial));
  const toeHummock =
    Math.min(18, height * .09) *
    skirtBand *
    Math.pow(spurFinger, 1.3) *
    (.58 + .42 * Math.sin(u * 9.4 - v * 8.2 + phase * 1.7));

  let y = height * fused * apronEnvelope + Math.max(0, toeHummock);

  // 矾头与折带。让高处的山脊偏向一侧，沿岩脉削出有长短的沟壑。
  // 只改变真实顶点，地面采样与碰撞共用。保留水线、渡口和下方台地整平。
  if (relief && !preserveShore && height > 42 && y > 13) {
    const crestMask = smoothstep(13, 46, y) * smoothstep(42, 86, height);
    const along = u * 13 - v * 7 + phase + .86 * Math.sin(8 * v + phase);
    const across = v * 17 + u * 5 - phase * 1.6 + .60 * Math.sin(along * .8);
    const fold = Math.sin(along + .65 * Math.sin(across * .56));
    const notch = Math.max(0, Math.cos(across + .6 * fold));
    const flutes = Math.abs(Math.sin(along * 1.88 + across * .29 + .48 * Math.cos(across)));
    const crown = smoothstep(.40, .86, bestLocal);
    const lift = .058 * fold - .088 * notch ** 3 + .064 * (flutes - .48)
      + crown * (.044 - .042 * Math.abs(Math.cos(across * 1.35)));
    let fault = 0;
    if (fractures) {
      // Slabs tilt differently on each undeveloped massif.
      const strike = along * 1.53 - across * .33 + .28 * Math.sin(across * 2.1);
      const seam = Math.abs(Math.sin(strike + .35 * Math.sin(strike*1.9 + phase)));
      const shelf = y / Math.min(height,190) * 31 + u * 6 - v * 3 + phase;
      const bedding = Math.atan(3.6 * Math.sin(shelf + fold * .85));
      const split = .044 * (seam - .48) - .065 * Math.max(0, 1 - seam*2.6) ** 2;
      fault = split + .018 * bedding + .034 * crown * Math.sin(across*.52 + phase);
    }
    y += Math.min(height, 188, y * 2.1) * (lift + fault) * crestMask;
  }

  // 自然半山平坡台地（供古寺、山居稳固落位，并与周围山坡平滑融合）
  if (terraces.length > 0 && y > .8) {
    const wx = worldX + u * rx, wz = worldZ + v * rz;
    for (const bench of terraces) {
      const dx = (wx - bench.x) / bench.rx, dz = (wz - bench.z) / bench.rz;
      const dist = Math.hypot(dx, dz);
      if (dist >= 1) continue;
      const weight = Math.pow(1 - smoothstep(.42, 1, dist), 1.35) * bench.strength;
      const targetY = bench.y + (wz - bench.z) * (bench.slopeZ ?? -.16) + (wx - bench.x) * (bench.slopeX ?? 0);
      y = lerp(y, Math.max(1.2, targetY), weight);
    }
  }

  return { y, local: bestLocal, side: bestSide, ridge: bestRidge };
}
