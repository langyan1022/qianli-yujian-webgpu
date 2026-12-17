import * as THREE from 'three/webgpu';
import {isInGenyueLakes,isInIronPagodaLake,isInJinmingLake,isInPalacePond,
  isInQionglinLake,isInYanfuLake} from './bianliang/lake-shores.js';
import {createLakeGrid} from './bianliang/lake-grid.js';
import {mountainRise} from './bianliang/garden-hills.js';
import {hillFloor} from './bianliang/outer-hills.js';

// ============================================================================
// 北宋东京开封府（京都汴梁）考古级核心地理规格、四河贯都水网地形与 54 座名桥规格表
// 从 song-imperial-bianliang.js 模块化拆分（P4 架构解耦），100% 兼容原有导出接口！
// 严格依据：
//  1. 孟凡人（中国社科院考古所）《北宋东京开封府城的形制布局》（故宫学刊·2008）
//  2. 星球研究所《在开封，寻找东京梦华》（李合群/张劲/刘春迎考古复原成果）
//  3. 张择端《清明上河图》&《金明池争标图》& 宋徽宗《瑞鹤图》& 李诫《营造法式》
// ============================================================================

export const BIANLIANG_SPEC = Object.freeze({
  id: 'bianliang',
  name: '京都汴梁 · 东京开封府',
  outerHalfX: 1400,      // 外城（罗城）东西 2.80km × 南北 3.04km（真实南北略长！）
  outerHalfZ: 1520,
  outerHalf: 1400,       // 兼容旧引用
  innerHalfX: 820,       // 内城（里城/阙城）东西 1.64km × 南北 1.48km（真实东西略宽！）
  innerHalfZ: 740,
  innerHalf: 820,        // 兼容旧引用
  palaceMinX: -340,      // 宫城（大内）570m × 690m，据内城之中略偏西北，宣德门/大庆殿严居 X=0 中轴！
  palaceMaxX: 230,
  palaceMinZ: -540,
  palaceMaxZ: 150,
  bianRiverZ: 460,       // 州桥处汴河中心 Z=+460（全城自西北向东南斜贯！）
  bianRiverHalfW: 24.0,
  cityGroundY: 2.6,
  palaceGroundY: 3.4,
  startPosition: [0, 48, 635],
  startYaw: 0,
  returnPortal: [0, 96, 260],
  worldHalf: 2800,
});

// ============================================================================
// 真实考古级「四河贯都（汴/蔡/金水/五丈）+ 护龙河 + 景龙江 + 宫苑有机曲湖 + 城内小河流」地形与水网
// 数学保底：四大干河全线贯通城外天际，全部湖泊池塘采用多频自然曲线驳岸（绝无矩形水池！），
//          10m 地形网格 100% 连通为单一水网 (waterComps === 1)！
// ============================================================================
export function createBianliangGroundAt() {
  const {
    outerHalfX,
    outerHalfZ,
    bianRiverHalfW,
    cityGroundY,
    palaceGroundY,
    palaceMinX,
    palaceMaxX,
    palaceMinZ,
    palaceMaxZ,
  } = BIANLIANG_SPEC;

  const smoothstep01 = t => {
    const c = THREE.MathUtils.clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  };
  const near = (v, target, sigma) => Math.exp(-Math.pow((v - target) / sigma, 2));

  const sampleSmoothSpline = (wps, v) => {
    if (v <= wps[0][0]) return wps[0][1];
    const last = wps[wps.length - 1];
    if (v >= last[0]) return last[1];
    for (let i = 0; i < wps.length - 1; i++) {
      const [u0, w0] = wps[i];
      const [u1, w1] = wps[i + 1];
      if (v >= u0 && v <= u1) {
        const t = (v - u0) / Math.max(1e-6, u1 - u0);
        return w0 + (w1 - w0) * smoothstep01(t);
      }
    }
    return last[1];
  };

  // ① 「汴河」（贯通西北至东南天际！西水门 z=+210 严居金明池以北 65m 之外，绝不重叠加水！）
  //    WNW (-2800,120) -> 西水门 (-1400,210) -> 西角门子 (-820,350) -> 州桥 (0,460)
  //    -> 东角门子 (+820,580) -> 东水门/拐子城 (+1400,940) -> 东郊大虹桥 (+1660,1060) -> SE (+2800,1320)
  const BIAN_WPS = [
    [-2800, 120],
    [-1680, 192],
    [-1400, 210],
    [-1368, 216],
    [-1100, 285],
    [-820, 350],
    [-440, 398],
    [0, 460],
    [460, 526],
    [820, 580],
    [1100, 750],
    [1400, 940],
    [1660, 1060],
    [2800, 1320],
  ];
  const bianRiverCenterZ = x => sampleSmoothSpline(BIAN_WPS, x);
  const bianRiverHalfWAt = x => {
    const pinch = Math.min(1, near(x, 0, 72) + near(Math.abs(x), 820, 62) + near(Math.abs(x), 1400, 68) + near(x, 1660, 62));
    return bianRiverHalfW + (2.6 * Math.sin(x * 0.0045 + 0.4)) * (1 - pinch);
  };

  // ② 「蔡河 / 惠民河」（西南天际 -> 四里桥 -> 广利水门 -540,+1520 -> 折东北贯龙津桥 0,+860 -> 普济水门 +540,+1520 -> 东南天际！）
  const CAI_WEST_WPS = [
    [860, -480],
    [1140, -540],
    [1488, -540],
    [1520, -540],
    [1620, -560],
    [1940, -820],
    [2800, -1480],
  ];
  const CAI_EAST_WPS = [
    [860, 490],
    [1140, 540],
    [1488, 540],
    [1520, 540],
    [1620, 560],
    [1940, 820],
    [2800, 1480],
  ];
  const caiWestCenterX = z => sampleSmoothSpline(CAI_WEST_WPS, z);
  const caiEastCenterX = z => sampleSmoothSpline(CAI_EAST_WPS, z);

  // ③ 「金水河 / 天源河」（西北天际 -> 咸丰水门 -1400,-1020 -> 斜穿西北外城至西内护城河/天波门/景龙江 -> 贯皇城后苑/延福宫/艮岳 -> 东汇五丈河！）
  const JINSHUI_WEST_WPS = [
    [-2800, -1260],
    [-1620, -1060],
    [-1400, -1020],
    [-1368, -1015],
    [-1100, -960],
    [-856, -860],
  ];
  const jinshuiWestCenterZ = x => sampleSmoothSpline(JINSHUI_WEST_WPS, x);

  // ④ 「五丈河 / 广济河」（西北天际 -> 永顺水门 -1400,-1340 -> 横斜贯北外城经开宝寺铁塔北 -> 善利水门 +1400,-840 -> 东北天际通梁山泊！）
  const WUZHANG_NORTH_WPS = [
    [-2800, -1620],
    [-1620, -1385],
    [-1400, -1340],
    [-1368, -1334],
    [-1100, -1295],
    [-980, -1285],
    [-440, -1260],
    [-180, -1255],
    [120, -1250],
    [460, -1240],
    [660, -1230],
    [856, -1210],
  ];
  const WUZHANG_EAST_WPS = [
    [856, -840],
    [1100, -840],
    [1368, -840],
    [1400, -840],
    [1620, -805],
    [2800, -540],
  ];
  const wuzhangNorthCenterZ = x => sampleSmoothSpline(WUZHANG_NORTH_WPS, x);
  const wuzhangEastCenterZ = x => sampleSmoothSpline(WUZHANG_EAST_WPS, x);

  // 外城护城大河「护龙河」（留出 46m 绿荫城根护堤承载全部 12 座瓮城与马面，护城河宽 64m！）
  const isInOuterMoat = (x, z, pad = 0) => {
    const ax = Math.abs(x), az = Math.abs(z);
    const rippleX = 6.0 * Math.sin(z * 0.005 + 0.5) * (1 - near(z, 520, 70) - near(z, 412, 70) - near(z, 20, 70));
    const rippleZ = 6.0 * Math.sin(x * 0.005 - 0.3) * (1 - near(x, 0, 90) - near(x, 460, 70));
    const maxX = 1510 + Math.max(-3, rippleX) + pad;
    const maxZ = 1630 + Math.max(-3, rippleZ) + pad;
    return (ax >= 1446 - pad && ax <= maxX && az <= maxZ)
      || (az >= 1566 - pad && az <= maxZ && ax <= maxX);
  };

  const isInBianRiver = (x, z, pad = 0) => {
    const cz = bianRiverCenterZ(x);
    const hw = bianRiverHalfWAt(x);
    return Math.abs(z - cz) <= hw + pad;
  };

  const isInCaiRiver = (x, z, pad = 0) => {
    const hw = 17.5 + pad;
    // 横贯段 z = +860, x ∈ [-480, +490]（穿龙津桥！）
    if (x >= -480 - pad && x <= 490 + pad && Math.abs(z - 860) <= hw) return true;
    // 西南斜贯段 (广利水门 -> 四里桥 -> 西南天际)
    if (z >= 860 - pad && z <= 2800 + pad) {
      const wx = caiWestCenterX(z);
      if (Math.abs(x - wx) <= hw) return true;
      const ex = caiEastCenterX(z);
      if (Math.abs(x - ex) <= hw) return true;
    }
    if (Math.hypot(x + 480, z - 860) <= hw || Math.hypot(x - 490, z - 860) <= hw) return true;
    return false;
  };

  // ③ 金水河 + 景龙江（内城北护城河）+ 内城东西护城河（自西北天际入咸丰水门 -> 景龙江 -> 东汇五丈河！）
  const isInJinshuiRiver = (x, z, pad = 0) => {
    const hw = 16.5 + pad;
    if (x >= -2800 - pad && x <= -856 + pad) {
      const cz = jinshuiWestCenterZ(x);
      if (Math.abs(z - cz) <= hw) return true;
    }
    if (z >= -860 - pad && z <= 358 + pad && Math.abs(x - (-856)) <= hw) return true;
    if (x >= -856 - pad && x <= 856 + pad && Math.abs(z - (-776)) <= hw) return true;
    if (z >= -840 - pad && z <= 588 + pad && Math.abs(x - 856) <= hw) return true;
    if (Math.hypot(x + 856, z + 860) <= hw) return true;
    return false;
  };

  // ④ 五丈河 / 广济河（西北天际 -> 永顺水门 -1400,-1340 -> 贯北外城经铁塔北 -> 折南接东内护城河 -> 善利水门 +1400,-840 -> 东北天际通梁山泊！）
  const isInWuzhangRiver = (x, z, pad = 0) => {
    const hw = 17.5 + pad;
    if (x >= -2800 - pad && x <= 856 + pad) {
      const cz = wuzhangNorthCenterZ(x);
      if (Math.abs(z - cz) <= hw) return true;
    }
    if (z >= -1210 - pad && z <= -840 + pad && Math.abs(x - 856) <= hw) return true;
    if (x >= 856 - pad && x <= 2800 + pad) {
      const cz = wuzhangEastCenterZ(x);
      if (Math.abs(z - cz) <= hw) return true;
    }
    if (Math.hypot(x - 856, z + 1210) <= hw || Math.hypot(x - 856, z + 840) <= hw) return true;
    return false;
  };

  // ⑤ 城内清韵「小河流 / 水巷支渠」+ 皇城「内金水河」（精雕石岸建筑级清流，与四大干河相连！）
  const isInUrbanCreek = (x, z, pad = 0) => {
    const hw = 5.6 + pad;
    if (z >= -64 - pad && z <= 516 + pad && Math.abs(x - 530) <= hw) return true;
    if (z >= 10 - pad && z <= 372 + pad && Math.abs(x - (-560)) <= hw) return true;
    if (Math.abs(z - 985) <= hw && ((x >= -498 - pad && x <= -42 + pad) || (x >= 42 - pad && x <= 506 + pad))) return true;
    return false;
  };

  const isInPalaceCanal = (x, z, pad = 0) => {
    const hw = 3.8 + pad;
    if (x >= -214 - pad && x <= 185 + pad && Math.abs(z - 112) <= hw) return true;
    if (z >= -445 - pad && z <= 112 + pad && Math.abs(x - (-214)) <= hw) return true;
    return false;
  };

  const isWater = (x, z, pad = 0) =>
    isInOuterMoat(x, z, pad)
    || isInBianRiver(x, z, pad)
    || isInCaiRiver(x, z, pad)
    || isInJinshuiRiver(x, z, pad)
    || isInWuzhangRiver(x, z, pad)
    || isInJinmingLake(x, z, pad)
    || isInQionglinLake(x, z, pad)
    || isInPalacePond(x, z, pad)
    || isInYanfuLake(x, z, pad)
    || isInGenyueLakes(x, z, pad)
    || isInIronPagodaLake(x, z, pad);

  const plateauPeak = (distNorm, height) => {
    if (distNorm >= 1.0) return 0;
    const flat = Math.max(0, (distNorm - 0.24) / 0.76);
    return Math.pow(1 - flat, 1.38) * height;
  };

  const groundAt = (x, z) => {
    if (isInBianRiver(x, z, 0)) return -2.8;
    if (isInOuterMoat(x, z, 0)) return -2.4;
    if (isInJinmingLake(x, z, 0)) return -2.1;
    if (isInQionglinLake(x, z, 0)) return -1.7;
    if (isInPalacePond(x, z, 0)) return -1.5;
    if (isInYanfuLake(x, z, 0)) return -1.6;
    if (isInGenyueLakes(x, z, 0)) return -1.6;
    if (isInIronPagodaLake(x, z, 0)) return -1.8;
    if (isInJinshuiRiver(x, z, 0)) return -1.8;
    if (isInWuzhangRiver(x, z, 0)) return -1.8;
    if (isInCaiRiver(x, z, 0)) return -1.9;
    return dryLand(x,z);
  };

  function dryLand(x,z){

    // 宫城大内（570m × 690m）台基整体略高于内城，完全平坦端正，拱辰门北门 100% 零山体叠合！
    if (x >= palaceMinX && x <= palaceMaxX && z >= palaceMinZ && z <= palaceMaxZ) {
      return palaceGroundY;
    }

    // 东北「艮岳（万岁山 / 华阳宫）」皇家叠山（严居宫城东北 X∈[+155..+425], Z∈[-726..-420]，绝不侵占拱辰门！）
    if (x >= 155 && x <= 425 && z >= -726 && z <= -420) {
      return cityGroundY + .5 + mountainRise(x,z);
    }

    // 延福宫北苑假山丘陵（严居 Z∈[-718..-616], X∈[-108..+72]，远离拱辰门 Z=-540！）
    if (x >= -112 && x <= 78 && z >= -722 && z <= -608) {
      return cityGroundY + .4*THREE.MathUtils.smoothstep(x,-112,-102) + mountainRise(x,z);
    }

    // 东南外城「繁台」古高台（天清寺繁塔矗立其上，紧贴蔡河东岸！）
    if (x >= 575 && x <= 715 && z >= 1240 && z <= 1380) {
      const fantai = plateauPeak(Math.hypot((x - 645) / 58, (z - 1310) / 58), 5.2);
      return cityGroundY + fantai;
    }

    // 外城以内干爽平原 + 西郊金明池/琼林苑自然仙岛
    if (Math.abs(x) <= outerHalfX + 50 && Math.abs(z) <= outerHalfZ + 50) {
      return cityGroundY;
    }
    if (Math.hypot((x - (-1710)) / 44, (z - 385) / 38) <= 1.0) return 2.55;
    if (Math.hypot((x - (-1690)) / 36, (z - 700) / 32) <= 1.0) return 2.5;

    const dist=Math.hypot(x,z);
    if(dist<=1952)return 2.2;
    let channel=Math.abs(z-bianRiverCenterZ(x))-bianRiverHalfWAt(x)-8;
    if(x< -856)channel=Math.min(channel,Math.abs(z-jinshuiWestCenterZ(x))-25);
    const wu=x<856?wuzhangNorthCenterZ(x):wuzhangEastCenterZ(x);
    channel=Math.min(channel,Math.abs(z-wu)-26);
    if(z>1500)channel=Math.min(channel,Math.abs(x-caiWestCenterX(z))-26,Math.abs(x-caiEastCenterX(z))-26);
    return hillFloor(x,z,dist,channel);
  }

  // The masonry is 3.2 m wide. The channel boundary follows its centre.
  // Positive margins lie on the land side. Cap only outside the grid cell.
  function channelMargin(x,z) {
    let margin=38;
    if(z>116&&z<1350&&x>=-1880&&x<=1980){
      margin=Math.min(margin, Math.max(-1860-x,x-1960,
        Math.abs(z-bianRiverCenterZ(x))-bianRiverHalfWAt(x)-1.5));
    }
    if(z>820&&z<2120) {
      margin=Math.min(margin,Math.max(-475-x,x-485,Math.abs(z-860)-19));
      if(z>850){
        const side=Math.min(Math.abs(x-caiWestCenterX(z)),Math.abs(x-caiEastCenterX(z)));
        margin=Math.min(margin,Math.max(880-z,z-2100,side-19));
      }
    }
    if(z< -640&&x>=-1870&&x<=1940){
      margin=Math.min(margin,Math.max(-1850-x,x-840,Math.abs(z-wuzhangNorthCenterZ(x))-19),
        Math.max(872-x,x-1920,Math.abs(z-wuzhangEastCenterZ(x))-19));
      if(x < -840)margin=Math.min(margin,Math.max(-1850-x,x+872,Math.abs(z-jinshuiWestCenterZ(x))-18));
    }
    return margin;
  }

  // 城内基础格网，苑囿水岸局部细分
  const TERRAIN_HALF = 2800;
  const TERRAIN_SEGS = 560;
  const TERRAIN_STEP = (TERRAIN_HALF * 2) / TERRAIN_SEGS; // 10.0m
  // A city's coarse terrain never moves. Share its exact corner heights
  // across all the feet and wheels in a cell, but keep the cut-bank and
  // lake tests per point. Don't quantise the interpolated floor or bridge.
  const stride=TERRAIN_SEGS+1;
  const heights=new Float64Array(stride*stride).fill(NaN);
  function corner(i,j){
    const k=j*stride+i;
    const y=heights[k];
    if(!Number.isNaN(y))return y;
    return heights[k]=groundAt(i*TERRAIN_STEP-TERRAIN_HALF,j*TERRAIN_STEP-TERRAIN_HALF);
  }
  const coarseHeight = (x, z) => {
    if (channelMargin(x,z)<0) return -2.8;
    const gx = THREE.MathUtils.clamp((x + TERRAIN_HALF) / TERRAIN_STEP, 0, TERRAIN_SEGS - 0.001);
    const gz = THREE.MathUtils.clamp((z + TERRAIN_HALF) / TERRAIN_STEP, 0, TERRAIN_SEGS - 0.001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const h00=corner(ix,iz),h10=corner(ix+1,iz);
    const h01=corner(ix,iz+1),h11=corner(ix+1,iz+1);
    if (fx + fz <= 1.0) {
      return h00 + fx * (h10 - h00) + fz * (h01 - h00);
    }
    return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
  };

  groundAt.terrainSize = TERRAIN_HALF * 2;
  groundAt.channelMargin = channelMargin;
  groundAt.terrainSegs = TERRAIN_SEGS;
  groundAt.lakeGrid=createLakeGrid(groundAt,dryLand,coarseHeight);
  groundAt.meshGroundAt=(x,z)=>groundAt.lakeGrid.at(x,z)??coarseHeight(x,z);
  groundAt.bianRiverCenterZ = bianRiverCenterZ;
  groundAt.bianRiverHalfWAt = bianRiverHalfWAt;
  groundAt.caiWestCenterX = caiWestCenterX;
  groundAt.caiEastCenterX = caiEastCenterX;
  groundAt.jinshuiWestCenterZ = jinshuiWestCenterZ;
  groundAt.wuzhangNorthCenterZ = wuzhangNorthCenterZ;
  groundAt.wuzhangEastCenterZ = wuzhangEastCenterZ;
  groundAt.isWater = isWater;
  groundAt.isInBianRiver = isInBianRiver;
  groundAt.isInOuterMoat = isInOuterMoat;
  groundAt.isInCaiRiver = isInCaiRiver;
  groundAt.isInJinshuiRiver = isInJinshuiRiver;
  groundAt.isInWuzhangRiver = isInWuzhangRiver;
  groundAt.isInJinmingLake = isInJinmingLake;
  groundAt.isInQionglinLake = isInQionglinLake;
  groundAt.isInPalacePond = isInPalacePond;
  groundAt.isInYanfuLake = isInYanfuLake;
  groundAt.isInGenyueLakes = isInGenyueLakes;
  groundAt.isInIronPagodaLake = isInIronPagodaLake;
  groundAt.isInUrbanCreek = isInUrbanCreek;
  groundAt.isInPalaceCanal = isInPalaceCanal;
  groundAt.addPavedZone = () => {};
  return groundAt;
}

// ============================================================================
// 全城 54 座考古级名桥规格表（同步四河贯都全线 + 护龙河 + 城内小河流过街桥！）
// ============================================================================
export function createBianliangBridgeSpecs(groundAt) {
  return [
    // ① 汴河十大名桥（含州桥、浚仪桥、相国寺桥、东外城大虹桥、《清明上河图》东郊编木无柱大虹桥！）
    { bx: 0, bz: groundAt.bianRiverCenterZ(0), span: 72, width: 52.0, archRise: 5.4, alongZ: true, style: 'zhouqiao' },
    { bx: -440, bz: groundAt.bianRiverCenterZ(-440), span: 70, width: 18.0, archRise: 5.8, alongZ: true, style: 'zhouqiao' },
    { bx: 460, bz: groundAt.bianRiverCenterZ(460), span: 70, width: 19.0, archRise: 6.2, alongZ: true, style: 'zhouqiao' },
    { bx: -1100, bz: groundAt.bianRiverCenterZ(-1100), span: 70, width: 18.0, archRise: 6.8, alongZ: true, style: 'rainbow' },
    { bx: 1100, bz: groundAt.bianRiverCenterZ(1100), span: 72, width: 19.0, archRise: 7.4, alongZ: true, style: 'rainbow' },
    { bx: 1660, bz: groundAt.bianRiverCenterZ(1660), span: 78, width: 24.0, archRise: 8.6, alongZ: true, style: 'rainbow', heroRainbow: true },
    // 顺城环路跨汴河四桥
    { bx: -790, bz: groundAt.bianRiverCenterZ(-790), span: 68, width: 14.0, archRise: 4.4, alongZ: true, style: 'zhouqiao' },
    { bx: 790, bz: groundAt.bianRiverCenterZ(790), span: 68, width: 14.0, archRise: 4.4, alongZ: true, style: 'zhouqiao' },
    { bx: -1368, bz: groundAt.bianRiverCenterZ(-1368), span: 68, width: 14.0, archRise: 4.4, alongZ: true, style: 'zhouqiao' },
    { bx: 1368, bz: groundAt.bianRiverCenterZ(1368), span: 68, width: 14.0, archRise: 4.4, alongZ: true, style: 'zhouqiao' },

    // ② 蔡河 / 惠民河八大名桥（含御街「龙津桥」晓市 + 西南郊「四里桥」！）
    { bx: 0, bz: 860, span: 56, width: 50.0, archRise: 4.8, alongZ: true, style: 'zhouqiao' },
    { bx: -440, bz: 860, span: 54, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: 460, bz: 860, span: 54, width: 19.0, archRise: 4.0, alongZ: true, style: 'zhouqiao' },
    { bx: -540, bz: 1140, span: 54, width: 18.0, archRise: 3.8, alongZ: false, style: 'zhouqiao' },
    { bx: 540, bz: 1140, span: 54, width: 18.0, archRise: 3.8, alongZ: false, style: 'zhouqiao' },
    { bx: -540, bz: 1488, span: 50, width: 14.0, archRise: 3.0, alongZ: false, style: 'zhouqiao' },
    { bx: 540, bz: 1488, span: 50, width: 14.0, archRise: 3.0, alongZ: false, style: 'zhouqiao' },
    { bx: -820, bz: 1940, span: 56, width: 15.0, archRise: 4.4, alongZ: false, style: 'rainbow' }, // 西南郊「四里桥」

    // ③ 景龙江、金水河（含西北斜贯段！）与内城东西护城河十三桥
    { bx: -440, bz: -776, span: 54, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: 120, bz: -776, span: 54, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: 460, bz: -776, span: 54, width: 19.0, archRise: 4.0, alongZ: true, style: 'zhouqiao' },
    { bx: -856, bz: 185, span: 54, width: 20.0, archRise: 3.8, alongZ: false, style: 'zhouqiao' },
    { bx: -856, bz: -90, span: 54, width: 18.0, archRise: 3.6, alongZ: false, style: 'zhouqiao' },
    { bx: 856, bz: 412, span: 54, width: 20.0, archRise: 4.0, alongZ: false, style: 'zhouqiao' },
    { bx: 856, bz: 185, span: 54, width: 20.0, archRise: 3.8, alongZ: false, style: 'zhouqiao' },
    { bx: 856, bz: -90, span: 54, width: 18.0, archRise: 3.6, alongZ: false, style: 'zhouqiao' },
    { bx: -1100, bz: groundAt.jinshuiWestCenterZ(-1100), span: 52, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: -1368, bz: groundAt.jinshuiWestCenterZ(-1368), span: 50, width: 14.0, archRise: 3.2, alongZ: true, style: 'zhouqiao' },
    { bx: -230, bz: -712, span: 44, width: 12.0, archRise: 2.8, alongZ: false, style: 'zhouqiao' },
    // The west bank of the Genyue lake curves away from the channel.
    // Both ends must clear the shore across the full walking width.
    { bx: 265, bz: -712, span: 88, width: 12.0, archRise: 2.8, alongZ: false, style: 'zhouqiao' },

    // ④ 五丈河十座名桥（自西而东贯通北外城、卫州/酸枣/封丘马行街、开宝寺铁塔与善利水门！）
    { bx: -1368, bz: groundAt.wuzhangNorthCenterZ(-1368), span: 50, width: 14.0, archRise: 3.2, alongZ: true, style: 'zhouqiao' },
    { bx: -1100, bz: groundAt.wuzhangNorthCenterZ(-1100), span: 54, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: -980, bz: groundAt.wuzhangNorthCenterZ(-980), span: 54, width: 16.0, archRise: 3.6, alongZ: true, style: 'zhouqiao' },
    { bx: -440, bz: groundAt.wuzhangNorthCenterZ(-440), span: 54, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: -180, bz: groundAt.wuzhangNorthCenterZ(-180), span: 54, width: 16.0, archRise: 3.6, alongZ: true, style: 'zhouqiao' },
    { bx: 120, bz: groundAt.wuzhangNorthCenterZ(120), span: 54, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: 460, bz: groundAt.wuzhangNorthCenterZ(460), span: 56, width: 20.0, archRise: 4.4, alongZ: true, style: 'rainbow' },
    { bx: 856, bz: -1140, span: 54, width: 18.0, archRise: 3.8, alongZ: false, style: 'zhouqiao' },
    { bx: 1100, bz: groundAt.wuzhangEastCenterZ(1100), span: 54, width: 18.0, archRise: 4.0, alongZ: true, style: 'rainbow' },
    { bx: 1368, bz: groundAt.wuzhangEastCenterZ(1368), span: 50, width: 14.0, archRise: 3.2, alongZ: true, style: 'zhouqiao' },

    // ⑤ 外城「护龙河」十二座城门御桥（一一对应外城全部 12 座旱门瓮城！）
    { bx: -760, bz: 1598, span: 86, width: 20.0, archRise: 4.2, alongZ: true, style: 'zhouqiao' },
    { bx: 0, bz: 1598, span: 86, width: 48.0, archRise: 4.6, alongZ: true, style: 'zhouqiao' },
    { bx: 760, bz: 1598, span: 86, width: 20.0, archRise: 4.2, alongZ: true, style: 'zhouqiao' },
    { bx: -1478, bz: 520, span: 86, width: 22.0, archRise: 4.4, alongZ: false, style: 'zhouqiao' },
    { bx: -1478, bz: 20, span: 86, width: 20.0, archRise: 4.0, alongZ: false, style: 'zhouqiao' },
    { bx: -1478, bz: -700, span: 86, width: 18.0, archRise: 3.8, alongZ: false, style: 'zhouqiao' },
    { bx: 1478, bz: 412, span: 86, width: 22.0, archRise: 4.4, alongZ: false, style: 'zhouqiao' },
    { bx: 1478, bz: 20, span: 86, width: 20.0, archRise: 4.0, alongZ: false, style: 'zhouqiao' },
    { bx: -980, bz: -1598, span: 86, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: -180, bz: -1598, span: 86, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },
    { bx: 460, bz: -1598, span: 86, width: 22.0, archRise: 4.2, alongZ: true, style: 'zhouqiao' },
    { bx: 1060, bz: -1598, span: 86, width: 18.0, archRise: 3.8, alongZ: true, style: 'zhouqiao' },

    // ⑥ 城内小河流（青楼水巷/西市染坊小河/南城花柳小河）干道石拱桥
    { bx: 530, bz: 412, span: 20, width: 20.0, archRise: 1.8, alongZ: false, style: 'zhouqiao' },
    { bx: 530, bz: 185, span: 20, width: 22.0, archRise: 1.8, alongZ: false, style: 'zhouqiao' },
    { bx: -560, bz: 185, span: 20, width: 22.0, archRise: 1.8, alongZ: false, style: 'zhouqiao' },
    { bx: -440, bz: 985, span: 22, width: 18.0, archRise: 1.8, alongZ: true, style: 'zhouqiao' },
    { bx: 460, bz: 985, span: 22, width: 20.0, archRise: 1.8, alongZ: true, style: 'zhouqiao' },
  ];
}
