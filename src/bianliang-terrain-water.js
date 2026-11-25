import * as THREE from 'three/webgpu';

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

  // 自然多频曲岸湖泊轮廓（自然海湾、半岛与柔和弧线，彻底根除生硬矩形池塘！）
  const organicLakeRadius = (x, z, cx, cz, seed = 0.6, amp = 1.0) => {
    const ang = Math.atan2(z - cz, x - cx);
    return (
      1.0
      + 0.125 * amp * Math.sin(ang * 2 + seed)
      + 0.095 * amp * Math.cos(ang * 3 - seed * 0.75)
      + 0.055 * amp * Math.sin(ang * 5 + seed * 1.35)
      + 0.032 * amp * Math.cos(ang * 4 - seed * 0.4)
    );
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

  // 西郊「金明池」（自然多弯有机大湖 + 弯曲水心五殿仙岛 + 北湾「奥屋」船坞 + 东岸演武水军校场！严居汴河以南 65m，绝不矩形！）
  const isInJinmingLake = (x, z, pad = 0) => {
    // 东岸引水入湖清溪连通西护龙河（改道北移至北湾船坞口 z=316，深入湖湾至 x=-1668 确保单连通水系，彻底让开 z=385 东岸骆驼虹仙桥落脚干岸！）
    if (x >= -1668 - pad && x <= -1438 + pad && Math.abs(z - 316) <= 16.0 + pad) return true;
    const cx = -1710, cz = 385;
    const mod = organicLakeRadius(x, z, cx, cz, 1.35, 1.48);
    // 东岸收缩至 rx=124（同琼林苑对称），在金明池与西护龙河之间留出 48m 宽敞干爽东岸堤坪，令骆驼虹仙桥东端与宝津楼稳坐陆岸！
    const dx = (x - cx) / ((124 + pad) * mod);
    const dz = (z - cz) / ((92 + pad) * mod);
    // 北岸柔和弧形「奥屋」船坞港湾 (-1710, 294) + 西南柔和荷湾 (-1785, 452)
    const inNorthCove = Math.hypot((x - cx) / (68 + pad), (z - 294) / (26 + pad)) <= 1.0;
    const inSwCove = Math.hypot((x - (-1785)) / (52 + pad), (z - 454) / (34 + pad)) <= 1.0;
    if (dx * dx + dz * dz > 1.0 && !inNorthCove && !inSwCove) return false;
    // 排除自然有机曲岸中央仙岛「水心五殿」(-1710, 385)
    const islMod = organicLakeRadius(x, z, cx, cz, 2.2, 0.72);
    const idx = (x - cx) / (Math.max(24, 41 - pad * 0.45) * islMod);
    const idz = (z - cz) / (Math.max(22, 36 - pad * 0.45) * islMod);
    if (idx * idx + idz * idz <= 1.0) return false;
    return true;
  };

  // 新郑门外道南「琼林苑」皇家进士御宴自然曲岸大湖 (X∈[-1830,-1555], Z∈[590,810]，连通西护龙河！)
  const isInQionglinLake = (x, z, pad = 0) => {
    // 东岸引水入湖清溪北移至 z=636（深入东岸至 x=-1624 确保单连通水系），彻底让开 z=700 东岸仙桥桥头稳落干岸！
    if (x >= -1624 - pad && x <= -1438 + pad && Math.abs(z - 636) <= 15.0 + pad) return true;
    const mod = organicLakeRadius(x, z, -1690, 700, 1.85, 1.05);
    const dx = (x - (-1690)) / ((124 + pad) * mod);
    const dz = (z - 700) / ((104 + pad) * mod);
    if (dx * dx + dz * dz > 1.0) return false;
    const islMod = organicLakeRadius(x, z, -1690, 700, 0.5, 0.65);
    if (Math.hypot((x - (-1690)) / (Math.max(18, 34 - pad * 0.4) * islMod), (z - 700) / (Math.max(18, 30 - pad * 0.4) * islMod)) <= 1.0) return false;
    return true;
  };

  // 大内后苑瑶池（自然有机曲岸仙湖，严居宫城西北部，彻底让开拱辰门 X∈[-46..+46]！）
  const isInPalacePond = (x, z, pad = 0) => {
    if (z >= -600 - pad && z <= -468 + pad && Math.abs(x - (-215)) <= 16.0 + pad) return true;
    const mod = organicLakeRadius(x, z, -165, -468, 2.5, 1.10);
    const dx = (x - (-165)) / ((96 + pad) * mod);
    const dz = (z - (-468)) / ((34 + pad) * mod);
    if (dx * dx + dz * dz > 1.0) return false;
    const islMod = organicLakeRadius(x, z, -165, -468, 1.1, 0.55);
    if (Math.hypot(x - (-165), z - (-468)) <= Math.max(11, 17 - pad * 0.35) * islMod) return false;
    return true;
  };

  // 延福宫明池（自然有机曲岸御湖）
  const isInYanfuLake = (x, z, pad = 0) => {
    if (z >= -784 - pad && z <= -640 + pad && Math.abs(x - (-230)) <= 16.5 + pad) return true;
    const mod = organicLakeRadius(x, z, -230, -648, 1.2, 1.12);
    const dx = (x - (-230)) / ((80 + pad) * mod);
    const dz = (z - (-648)) / ((54 + pad) * mod);
    if (dx * dx + dz * dz > 1.0) return false;
    const islMod = organicLakeRadius(x, z, -230, -650, 2.9, 0.55);
    if (Math.hypot(x - (-230), z - (-650)) <= Math.max(13, 21 - pad * 0.35) * islMod) return false;
    return true;
  };

  // 东北「艮岳」三有机曲湖（鉴湖 + 大方沼/凤池 + 雁池，由景龙江 +265 引水南贯！）
  const isInGenyueLakes = (x, z, pad = 0) => {
    if (z >= -784 - pad && z <= -474 + pad && Math.abs(x - 265) <= 16.5 + pad) return true;
    const m1 = organicLakeRadius(x, z, 265, -692, 0.8, 1.15);
    if (Math.hypot((x - 265) / ((42 + pad) * m1), (z - (-692)) / ((24 + pad) * m1)) <= 1.0) return true;
    const m2 = organicLakeRadius(x, z, 268, -596, 2.1, 1.15);
    if (Math.hypot((x - 268) / ((52 + pad) * m2), (z - (-596)) / ((38 + pad) * m2)) <= 1.0) return true;
    const m3 = organicLakeRadius(x, z, 268, -474, 3.3, 1.15);
    if (Math.hypot((x - 268) / ((54 + pad) * m3), (z - (-474)) / ((30 + pad) * m3)) <= 1.0) return true;
    return false;
  };

  // 开宝寺十三层琉璃铁塔东畔「铁塔碧波荷湾」（自然曲岸荷湖，直连五丈河/东内护城河 x=+856！）
  const isInIronPagodaLake = (x, z, pad = 0) => {
    if (x >= 740 - pad && x <= 864 + pad && Math.abs(z - (-1040)) <= 18.0 + pad) return true;
    const m = organicLakeRadius(x, z, 755, -1040, 1.4, 1.15);
    return Math.hypot((x - 755) / ((64 + pad) * m), (z - (-1040)) / ((68 + pad) * m)) <= 1.0;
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

    // 宫城大内（570m × 690m）台基整体略高于内城，完全平坦端正，拱辰门北门 100% 零山体叠合！
    if (x >= palaceMinX && x <= palaceMaxX && z >= palaceMinZ && z <= palaceMaxZ) {
      return palaceGroundY;
    }

    // 东北「艮岳（万岁山 / 华阳宫）」皇家叠山（严居宫城东北 X∈[+155..+425], Z∈[-726..-420]，绝不侵占拱辰门！）
    if (x >= 155 && x <= 425 && z >= -726 && z <= -420) {
      const wansuiPeak = plateauPeak(Math.hypot((x - 360) / 58, (z - (-650)) / 52), 34.0);
      const shouPeak = plateauPeak(Math.hypot((x - 360) / 52, (z - (-508)) / 50), 22.0);
      const westRidge = plateauPeak(Math.hypot((x - 196) / 34, (z - (-576)) / 40), 12.0);
      return cityGroundY + 0.5 + Math.max(wansuiPeak, shouPeak, westRidge);
    }

    // 延福宫北苑假山丘陵（严居 Z∈[-718..-616], X∈[-108..+72]，远离拱辰门 Z=-540！）
    if (x >= -112 && x <= 78 && z >= -722 && z <= -608) {
      const yanfuHill = plateauPeak(Math.hypot((x - (-18)) / 78, (z - (-666)) / 42), 14.5);
      return cityGroundY + 0.4 + yanfuHill;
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

    // 城外中原沃野与远山青黛天际线（1960m 外缓缓隆起，且四大干河入山处自然平缓展开河谷，绝无垂直槽峡！）
    const dist = Math.hypot(x, z);
    let hillBlend = THREE.MathUtils.smoothstep(dist, 1960, 2700);
    if (hillBlend > 0.001) {
      const valleyBian = THREE.MathUtils.smoothstep(Math.abs(z - bianRiverCenterZ(x)), 32, 165);
      const valleyJin = x < -856 ? THREE.MathUtils.smoothstep(Math.abs(z - jinshuiWestCenterZ(x)), 26, 145) : 1.0;
      const valleyWu = x < 856
        ? THREE.MathUtils.smoothstep(Math.abs(z - wuzhangNorthCenterZ(x)), 26, 145)
        : THREE.MathUtils.smoothstep(Math.abs(z - wuzhangEastCenterZ(x)), 26, 145);
      const valleyCai = z > 1500
        ? Math.min(
          THREE.MathUtils.smoothstep(Math.abs(x - caiWestCenterX(z)), 26, 145),
          THREE.MathUtils.smoothstep(Math.abs(x - caiEastCenterX(z)), 26, 145),
        )
        : 1.0;
      hillBlend *= Math.min(valleyBian, valleyJin, valleyWu, valleyCai);
    }
    const ridge1 = 1.0 - Math.abs(Math.sin(x * 0.0021 + z * 0.0014 + 0.5));
    const ridge2 = 1.0 - Math.abs(Math.cos(x * 0.0033 - z * 0.0027));
    const wave = (
      Math.sin(x * 0.0017 + 0.6) * Math.cos(z * 0.0016 - 0.3) * 76
      + Math.sin((x + z) * 0.0011) * 46
      + Math.pow(ridge1, 1.8) * 56
      + Math.pow(ridge2, 2.2) * 24
    );
    return 2.2 + hillBlend * Math.max(0, wave + 44);
  };

  // 560×560 精确 10m 地形网格采样器
  const TERRAIN_HALF = 2800;
  const TERRAIN_SEGS = 560;
  const TERRAIN_STEP = (TERRAIN_HALF * 2) / TERRAIN_SEGS; // 10.0m
  const meshGroundAt = (x, z) => {
    const gx = THREE.MathUtils.clamp((x + TERRAIN_HALF) / TERRAIN_STEP, 0, TERRAIN_SEGS - 0.001);
    const gz = THREE.MathUtils.clamp((z + TERRAIN_HALF) / TERRAIN_STEP, 0, TERRAIN_SEGS - 0.001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const x0 = -TERRAIN_HALF + ix * TERRAIN_STEP;
    const z0 = -TERRAIN_HALF + iz * TERRAIN_STEP;
    const h00 = groundAt(x0, z0);
    const h10 = groundAt(x0 + TERRAIN_STEP, z0);
    const h01 = groundAt(x0, z0 + TERRAIN_STEP);
    const h11 = groundAt(x0 + TERRAIN_STEP, z0 + TERRAIN_STEP);
    if (fx + fz <= 1.0) {
      return h00 + fx * (h10 - h00) + fz * (h01 - h00);
    }
    return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
  };

  groundAt.terrainSegs = TERRAIN_SEGS;
  groundAt.meshGroundAt = meshGroundAt;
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
    { bx: 265, bz: -712, span: 44, width: 12.0, archRise: 2.8, alongZ: false, style: 'zhouqiao' },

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
    { bx: -440, bz: 985, span: 20, width: 18.0, archRise: 1.8, alongZ: true, style: 'zhouqiao' },
    { bx: 460, bz: 985, span: 20, width: 20.0, archRise: 1.8, alongZ: true, style: 'zhouqiao' },
  ];
}
