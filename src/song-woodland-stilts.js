import * as THREE from 'three/webgpu';
import { worldToScrollX } from './scroll-world.js';
import { buildAuthenticThatchRoof, buildAuthenticHaystack } from './song-homestead.js';
import { buildSongFigure } from './song-creatures.js';

const TAU = Math.PI * 2;

function hash2(a, b = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// 模块级共享基础几何体（标记 shared 防止合并时误销毁）
const SHARED_PLINTH_DODECA = new THREE.IcosahedronGeometry(1, 1);
SHARED_PLINTH_DODECA.userData.shared = true;
const SHARED_DISC_10 = new THREE.CylinderGeometry(1, 1.05, 1, 10);
SHARED_DISC_10.userData.shared = true;
const SHARED_JAR_8 = new THREE.CylinderGeometry(1, 0.78, 1, 8);
SHARED_JAR_8.userData.shared = true;
const SHARED_CONE_7 = new THREE.ConeGeometry(1, 1, 7);
SHARED_CONE_7.userData.shared = true;
const SHARED_LANTERN_6 = new THREE.CylinderGeometry(0.86, 0.74, 1, 6);
SHARED_LANTERN_6.userData.shared = true;

// 全卷 28 处山林、修竹海、绯桃林缘与缓丘坡地「干栏式高脚屋 & 篱笆小院」目标选址锚点
const STILT_ANCHORS = [
  // 1. 清溪县城西郊·修竹海与望江木塔缓丘坡地（西护城河外修竹掩映高脚屋群）
  { x: 18, z: 868, theme: 'bamboo', archetype: 0, fence: 'bamboo', size: 1.04, landmark: true },
  { x: -4, z: 852, theme: 'bamboo', archetype: 1, fence: 'branch', size: 1.00, landmark: false },
  { x: 24, z: 832, theme: 'forest', archetype: 2, fence: 'bamboo', size: 0.98, landmark: false },

  // 2. 清溪东郊·春郊十里绯桃与苍松混交林缓丘（东护城河外桃竹掩映高脚草堂与双层望林竹楼）
  { x: 336, z: 892, theme: 'peach-bamboo', archetype: 1, fence: 'bamboo', size: 1.04, landmark: true },
  { x: 364, z: 852, theme: 'peach-bamboo', archetype: 0, fence: 'branch', size: 1.00, landmark: false },
  { x: 376, z: 888, theme: 'forest', archetype: 2, fence: 'stone-rail', size: 0.98, landmark: false },

  // 3. 长桥春渡西岸·潇湘修竹林山居（出生点近岸即可御剑探访）
  { x: -442, z: -68, theme: 'bamboo', archetype: 0, fence: 'bamboo', size: 1.02, landmark: true },
  { x: -456, z: -88, theme: 'forest', archetype: 1, fence: 'branch', size: 0.96, landmark: false },

  // 4. 柳溪草市南麓·竹海与丹柿林坡地林居群
  { x: 594, z: 1088, theme: 'bamboo', archetype: 0, fence: 'branch', size: 1.04, landmark: true },
  { x: 620, z: 1108, theme: 'bamboo', archetype: 1, fence: 'bamboo', size: 1.00, landmark: false },
  { x: 566, z: 1136, theme: 'forest', archetype: 2, fence: 'branch', size: 0.98, landmark: false },

  // 5. 晴沙渔岸后岗与松溪/云岭山林坡台
  { x: 538, z: 206, theme: 'bamboo', archetype: 0, fence: 'bamboo', size: 0.98, landmark: false },
  { x: 1138, z: -190, theme: 'forest', archetype: 2, fence: 'stone-rail', size: 0.96, landmark: true },
  { x: 2526, z: -376, theme: 'forest', archetype: 0, fence: 'branch', size: 0.98, landmark: false },

  // 6. 全卷东西十一大洲渚竹林、山麓森林与乡镇外围林盘高脚屋群
  { x: -1118, z: 74, theme: 'bamboo', archetype: 0, fence: 'bamboo', size: 1.00, landmark: false },
  { x: -1462, z: 254, theme: 'forest', archetype: 2, fence: 'branch', size: 0.98, landmark: false },
  { x: -1858, z: 542, theme: 'bamboo', archetype: 1, fence: 'bamboo', size: 1.02, landmark: true },
  { x: -2425, z: 982, theme: 'forest', archetype: 0, fence: 'branch', size: 1.00, landmark: false },
  { x: -3068, z: 324, theme: 'bamboo', archetype: 1, fence: 'bamboo', size: 1.00, landmark: false },
  { x: -4242, z: 998, theme: 'peach-bamboo', archetype: 0, fence: 'branch', size: 1.02, landmark: true },
  { x: -1622, z: -1580, theme: 'forest', archetype: 2, fence: 'stone-rail', size: 0.98, landmark: false },
  { x: 1522, z: 278, theme: 'bamboo', archetype: 0, fence: 'bamboo', size: 1.00, landmark: false },
  { x: 2732, z: 378, theme: 'forest', archetype: 1, fence: 'branch', size: 1.00, landmark: false },
  { x: 3242, z: 1078, theme: 'bamboo', archetype: 0, fence: 'bamboo', size: 1.04, landmark: true },
  { x: 4395, z: 995, theme: 'forest', archetype: 2, fence: 'branch', size: 1.00, landmark: false },
  { x: 7246, z: 1092, theme: 'bamboo', archetype: 1, fence: 'bamboo', size: 1.02, landmark: false },
  { x: 8318, z: 246, theme: 'forest', archetype: 0, fence: 'branch', size: 0.98, landmark: false },
  { x: 1898, z: -1668, theme: 'peach-bamboo', archetype: 0, fence: 'bamboo', size: 1.02, landmark: false },
];

// 生成不规则十边形林间篱笆小院局部顶点（包裹高脚屋与前伸木梯，绝不呈死板方框）
function computeYardLocalPolygon(seed, yardScale = 1.0) {
  const halfW = (5.45 + hash2(seed, 1) * 1.15) * yardScale;
  const frontD = (6.35 + hash2(seed, 2) * 1.15) * yardScale;
  const backD = -(2.35 + hash2(seed, 3) * 0.45);
  const gateShift = (hash2(seed, 4) - 0.5) * 1.65;
  const gateHalf = 0.88;

  const j = (idx, amp = 0.45) => (hash2(seed * 13.7, idx) - 0.5) * 2 * amp;

  const leftChain = [
    [-2.45 + j(11, 0.25), backD + j(12, 0.22)],
    [-halfW * 0.94 + j(13, 0.38), -0.45 + j(14, 0.35)],
    [-halfW * 1.04 + j(15, 0.42), frontD * 0.42 + j(16, 0.38)],
    [-halfW * 0.74 + j(17, 0.36), frontD * 0.88 + j(18, 0.28)],
    [gateShift - gateHalf, frontD + j(19, 0.16)],
  ];

  const rightChain = [
    [gateShift + gateHalf, frontD + j(21, 0.16)],
    [halfW * 0.76 + j(22, 0.36), frontD * 0.86 + j(23, 0.28)],
    [halfW * 1.03 + j(24, 0.42), frontD * 0.40 + j(25, 0.38)],
    [halfW * 0.93 + j(26, 0.38), -0.42 + j(27, 0.35)],
    [2.45 + j(28, 0.25), backD + j(29, 0.22)],
  ];

  const loop = [...leftChain, ...rightChain];
  return { leftChain, rightChain, loop, halfW, frontD, backD, gateShift };
}

export function createWoodlandStiltHomes({
  root,
  mats,
  groundAt,
  colliders,
  buildings,
  roads,
  detailScale = 1,
  builders,
}) {
  const { mesh, box, beam, roof } = builders;
  const timberMat = mats.timber ?? mats.wood;
  const bambooMat = mats.reed ?? mats.woodLight ?? timberMat;
  const mudMat = mats.mudWall ?? mats.sand;
  const wattleMat = mats.wattleWall ?? mudMat;

  // 山居暖光风灯材质（全卷所有林居共用同一材质实例，合并后仅占 1 次 Draw Call）
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf9e,
    emissive: 0xffa844,
    emissiveIntensity: 0.72,
    roughness: 0.55,
  });
  const sunProduceRedMat = new THREE.MeshStandardMaterial({ color: 0xb84632, roughness: 0.88 });
  const sunProduceGoldMat = new THREE.MeshStandardMaterial({ color: 0xd49b38, roughness: 0.88 });

  const insideWalledCounty = (x, z) => x > 76 && x < 254 && z > 790 && z < 934;
  const nearPagoda = (x, z) =>
    Math.hypot(x - 16, z - 798) < 17.5 ||
    Math.hypot(x - 2618, z - 822) < 16.5 ||
    Math.hypot(x + 3985, z - 820) < 16.5;

  // 预计算既有建筑/院落包围盒列表（新建林居也会实时追加，杜绝互相重叠）
  const occupiedBoxes = buildings.map(b => {
    const pts = b.courtyardFootprint?.length ? [...b.footprint, ...b.courtyardFootprint] : b.footprint;
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  });

  const hitsOccupied = (x, z, pad = 2.8) => {
    for (let i = 0; i < occupiedBoxes.length; i++) {
      const r = occupiedBoxes[i];
      if (x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad) return true;
    }
    return false;
  };

  const roadBuckets = new Map();
  for (const r of roads) {
    for (const p of r.samples) {
      const cx = Math.floor(p[0] / 14), cz = Math.floor(p[2] / 14);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const k = (cx + dx) * 32768 + (cz + dz);
          let arr = roadBuckets.get(k);
          if (!arr) { arr = []; roadBuckets.set(k, arr); }
          arr.push(p);
        }
      }
    }
  }

  const hitsRoad = (x, z, pad = 3.6) => {
    if (groundAt.collisionGuard?.pointNearRoad(x, z, Math.max(0.6, pad - 2.2))) return true;
    const arr = roadBuckets.get(Math.floor(x / 14) * 32768 + Math.floor(z / 14));
    if (!arr) return false;
    const pSq = pad * pad;
    for (let i = 0; i < arr.length; i++) {
      const dx = arr[i][0] - x, dz = arr[i][2] - z;
      if (dx * dx + dz * dz < pSq) return true;
    }
    return false;
  };

  const toWorld = (cx, cz, cos, sin, size, u, v) => [
    cx + (u * cos + v * sin) * size,
    cz + (-u * sin + v * cos) * size,
  ];

  // 在锚点周边螺旋搜索干燥、缓坡、远离溪瀑与道路的最佳林间空地，并顺应坡势确定朝向
  function findDryForestClearing(anchor, idx) {
    const size = anchor.size ?? 1.0;
    const seed = idx * 17.31 + Math.abs(anchor.x * 0.03 + anchor.z * 0.05);
    const yard = computeYardLocalPolygon(seed, 1.0);

    for (let ring = 0; ring <= 11; ring++) {
      const steps = ring === 0 ? 1 : ring * 8;
      const rad = ring * 4.5;
      for (let s = 0; s < steps; s++) {
        const theta = (s / steps) * TAU + idx * 0.618;
        const cx = anchor.x + Math.cos(theta) * rad;
        const cz = anchor.z + Math.sin(theta) * rad;

        if (insideWalledCounty(cx, cz) || nearPagoda(cx, cz)) continue;
        const centerG = groundAt(cx, cz);
        if (centerG < 1.05 || centerG > 78) continue;

        // 顺应局部地形下坡方向确定干栏前廊与木梯朝向（令高脚屋背靠林坡、面朝开阔缓坡！）
        const gx1 = groundAt(cx + 4.5, cz), gx0 = groundAt(cx - 4.5, cz);
        const gz1 = groundAt(cx, cz + 4.5), gz0 = groundAt(cx, cz - 4.5);
        const downX = gx0 - gx1, downZ = gz0 - gz1;
        const gradMag = Math.hypot(downX, downZ);
        const baseAngle = gradMag > 0.14
          ? Math.atan2(downX, downZ)
          : Math.atan2(-cx * 0.02, cz > 200 ? -1 : 1);
        const angle = baseAngle + (hash2(idx, ring + s) - 0.5) * 0.28;
        const cos = Math.cos(angle), sin = Math.sin(angle);

        // 1) 校验 4.4×3.4 主屋柱基垫坪四角与 5×5 网格：严保干燥、缓坡且绝不侵占水系瀑布
        const footprint = [
          [-2.2, -1.7],
          [2.2, -1.7],
          [2.2, 1.7],
          [-2.2, 1.7],
        ].map(([u, v]) => toWorld(cx, cz, cos, sin, size, u, v));

        const padGrounds = [];
        let padValid = true;
        for (let r = 0; r <= 4 && padValid; r++) {
          for (let c = 0; c <= 4; c++) {
            const u = (c / 4 - 0.5) * 4.4;
            const v = (r / 4 - 0.5) * 3.4;
            const [px, pz] = toWorld(cx, cz, cos, sin, size, u, v);
            const g = groundAt(px, pz);
            if (g < 0.92 || hitsOccupied(px, pz, 2.8) || hitsRoad(px, pz, 3.8) || groundAt.isNearWaterfall?.(px, pz, 11.0) || groundAt.isInPaddy?.(px, pz, 1.8)) {
              padValid = false;
              break;
            }
            padGrounds.push(g);
          }
        }
        if (!padValid) continue;
        const minPadG = Math.min(...padGrounds);
        const maxPadG = Math.max(...padGrounds);
        if (maxPadG - minPadG > 1.52) continue;

        // 2) 校验不规则篱笆小院全部 10 个折点 + 院内木梯落脚点与前庭采样点
        const worldYardLoop = yard.loop.map(([u, v]) => toWorld(cx, cz, cos, sin, size, u, v));
        const extraChecks = [
          [0, 2.8],
          [0, 4.2],
          [-2.8, 2.6],
          [2.8, 2.6],
          [yard.gateShift, yard.frontD + 0.6],
        ].map(([u, v]) => toWorld(cx, cz, cos, sin, size, u, v));

        let yardValid = true;
        let minYardG = Infinity, maxYardG = -Infinity;
        for (const [px, pz] of [...worldYardLoop, ...extraChecks]) {
          if (insideWalledCounty(px, pz) || nearPagoda(px, pz)) { yardValid = false; break; }
          const g = groundAt(px, pz);
          if (g < 0.72 || hitsOccupied(px, pz, 1.6) || hitsRoad(px, pz, 2.8) || groundAt.isNearWaterfall?.(px, pz, 10.5) || groundAt.isInPaddy?.(px, pz, 1.5)) {
            yardValid = false;
            break;
          }
          minYardG = Math.min(minYardG, g);
          maxYardG = Math.max(maxYardG, g);
        }
        if (!yardValid || maxYardG - minYardG > 3.2) continue;

        return {
          x: cx,
          z: cz,
          angle,
          size,
          seed,
          minPadG,
          maxPadG,
          footprint,
          yard,
          worldYardLoop,
        };
      }
    }
    return null;
  }

  // 绘制山居檐角暖黄竹骨风灯 + 屋檐挂晒黄金山苞谷/草药串
  function addEaveLanternAndHerbs(group, lx, ly, lz, sideSign = 1) {
    beam(group, [lx, ly + 0.16, lz - 0.18], [lx, ly + 0.04, lz + 0.16], 0.022, mats.darkWood, 5);
    beam(group, [lx, ly + 0.04, lz + 0.14], [lx, ly - 0.16, lz + 0.14], 0.012, mats.darkWood, 4);
    box(group, [0.22, 0.04, 0.22], [lx, ly - 0.17, lz + 0.14], mats.darkWood);
    mesh(group, SHARED_LANTERN_6, lanternGlowMat, [lx, ly - 0.30, lz + 0.14], [0.11, 0.24, 0.11]);
    box(group, [0.20, 0.04, 0.20], [lx, ly - 0.43, lz + 0.14], mats.darkWood);

    // 另一侧廊檐垂挂三串金黄山苞谷与朱红山椒束
    const hx = -lx * 0.85 * sideSign;
    for (let k = 0; k < 3; k++) {
      const cx = hx + (k - 1) * 0.22;
      beam(group, [cx, ly + 0.02, lz + 0.04], [cx, ly - 0.42 - (k % 2) * 0.08, lz + 0.04], 0.036, k === 1 ? sunProduceRedMat : sunProduceGoldMat, 6);
    }
  }

  // 绘制宋式高脚露台寻杖美人靠木竹栏杆（自动留出登楼木梯豁口）
  function buildVerandaRailing(group, deckW, deckBackV, deckFrontV, deckY, stairU, stairHalfW, railMat, postMat) {
    const halfW = deckW * 0.5 - 0.08;
    const railH = 0.68;
    const midH = 0.34;
    const lowH = 0.12;

    const addSpan = (u0, v0, u1, v1) => {
      const len = Math.hypot(u1 - u0, v1 - v0);
      if (len < 0.22) return;
      beam(group, [u0, deckY + railH, v0], [u1, deckY + railH, v1], 0.034, postMat, 6);
      beam(group, [u0, deckY + midH, v0], [u1, deckY + midH, v1], 0.024, railMat, 5);
      beam(group, [u0, deckY + lowH, v0], [u1, deckY + lowH, v1], 0.022, railMat, 5);
      const count = Math.max(2, Math.round(len / 0.44));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const pu = THREE.MathUtils.lerp(u0, u1, t);
        const pv = THREE.MathUtils.lerp(v0, v1, t);
        const isEnd = i === 0 || i === count;
        beam(
          group,
          [pu, deckY, pv],
          [pu, deckY + (isEnd ? railH + 0.10 : railH), pv],
          isEnd ? 0.042 : 0.022,
          isEnd ? postMat : railMat,
          5,
        );
      }
    };

    // 左右两侧挑廊护栏
    addSpan(-halfW, deckBackV, -halfW, deckFrontV);
    addSpan(halfW, deckBackV, halfW, deckFrontV);
    // 前廊护栏（分左右两段，中间留出登楼木梯口）
    addSpan(-halfW, deckFrontV, stairU - stairHalfW, deckFrontV);
    addSpan(stairU + stairHalfW, deckFrontV, halfW, deckFrontV);
  }

  // 绘制斜搭登楼双梁木梯 + 踏步板 + 双侧竹木扶手 + 阶前青石迎客拜石
  function buildSlantedTimberStair(group, stairU, deckFrontV, deckY, localGroundY) {
    const footV = deckFrontV + 1.62;
    const footG = localGroundY(stairU, footV);
    const stairW = 0.96;
    const halfSW = stairW * 0.5;

    // 阶前青石迎客大拜石
    box(group, [1.34, 0.14, 0.78], [stairU, footG + 0.05, footV + 0.24], mats.slate);

    // 左右两道斜向承重梯帮木梁 + 中段落地小撑柱
    for (const side of [-1, 1]) {
      const su = stairU + side * halfSW;
      const sg = localGroundY(su, footV);
      beam(group, [su, sg + 0.04, footV], [su, deckY + 0.02, deckFrontV - 0.04], 0.052, mats.darkWood, 6);
      // 梯腰斜撑短柱
      const midV = (footV + deckFrontV) * 0.5;
      const midY = (sg + deckY) * 0.5;
      const mg = localGroundY(su, midV);
      beam(group, [su, mg - 0.18, midV], [su, midY, midV], 0.040, timberMat, 5);
      // 登楼扶手立柱与斜向寻杖扶手
      beam(group, [su, sg + 0.06, footV], [su, sg + 0.78, footV], 0.032, mats.darkWood, 5);
      beam(group, [su, midY, midV], [su, midY + 0.74, midV], 0.026, timberMat, 5);
      beam(group, [su, sg + 0.76, footV], [su, deckY + 0.70, deckFrontV], 0.028, bambooMat, 5);
    }

    // 8 级厚实原木踏步板
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const tv = THREE.MathUtils.lerp(footV - 0.04, deckFrontV + 0.04, t);
      const ty = THREE.MathUtils.lerp(footG + 0.10, deckY - 0.04, t);
      box(group, [stairW - 0.04, 0.055, 0.24], [stairU, ty, tv], i % 2 === 0 ? timberMat : mats.woodLight ?? timberMat);
    }

    return [stairU, footV + 0.36];
  }

  // 绘制高脚架空层（「干栏底层」）的井字劈柴垛、竹编山货篓与陶瓮水缸
  function populateUndercroft(group, stiltLift, localGroundY, seed) {
    // 1) 井字交错干燥劈柴垛
    const fwU = -1.18, fwV = 0.45;
    const fwG = Math.max(0, localGroundY(fwU, fwV));
    for (let layer = 0; layer < 4; layer++) {
      const ly = fwG + 0.08 + layer * 0.13;
      const alongX = layer % 2 === 0;
      for (let k = -2; k <= 2; k++) {
        if (alongX) {
          beam(group, [fwU - 0.46, ly, fwV + k * 0.11], [fwU + 0.46, ly, fwV + k * 0.11], 0.058, k % 2 ? timberMat : mats.wood, 6);
        } else {
          beam(group, [fwU + k * 0.14, ly, fwV - 0.36], [fwU + k * 0.14, ly, fwV + 0.36], 0.058, mats.darkWood, 6);
        }
      }
    }

    // 2) 粗陶山泉水瓮与酱菜坛群
    const jU = 1.15, jV = 0.58;
    const jG = Math.max(0, localGroundY(jU, jV));
    mesh(group, SHARED_JAR_8, mats.darkWood, [jU, jG + 0.28, jV], [0.25, 0.56, 0.25]);
    mesh(group, SHARED_JAR_8, timberMat, [jU + 0.42, jG + 0.20, jV - 0.22], [0.18, 0.40, 0.18]);
    mesh(group, SHARED_JAR_8, wattleMat, [jU - 0.36, jG + 0.18, jV + 0.24], [0.20, 0.36, 0.20]);

    // 3) 架空横杆悬挂干草束/农具与竹箩筐
    if (seed > 0.3) {
      beam(group, [-1.85, stiltLift * 0.68, -0.85], [1.85, stiltLift * 0.68, -0.85], 0.026, bambooMat, 5);
      box(group, [0.62, 0.52, 0.04], [0.25, stiltLift * 0.48, -0.85], mats.wall);
    }
  }

  // 绘制林间不规则十边形「柴扉竹篱小院」（树枝荆笆篱 / 潇湘青竹编篱 / 山石夹横木栏，绝不使用死板白墙！）
  function buildForestFenceCourtyard(group, yard, fenceStyle, stairFootUV, localGroundY, seed) {
    const { leftChain, rightChain, halfW, frontD, gateShift } = yard;

    const drawChain = (pts, salt) => {
      for (let i = 1; i < pts.length; i++) {
        const [u0, v0] = pts[i - 1];
        const [u1, v1] = pts[i];
        const segLen = Math.hypot(u1 - u0, v1 - v0);
        if (segLen < 0.25) continue;
        const g0 = localGroundY(u0, v0), g1 = localGroundY(u1, v1);

        if (fenceStyle === 'branch') {
          // 树枝荆笆野柴篱：高低歪斜带树杈的原木枯枝桩 + 交叉横绑山荆条
          const stakes = Math.max(3, Math.round(segLen / 0.44));
          for (let k = 0; k <= stakes; k++) {
            const kt = k / stakes;
            const su = THREE.MathUtils.lerp(u0, u1, kt);
            const sv = THREE.MathUtils.lerp(v0, v1, kt);
            const sg = THREE.MathUtils.lerp(g0, g1, kt);
            const h = 0.92 + hash2(salt + i * 13, k) * 0.54;
            const leanU = (hash2(k * 7, salt + i) - 0.5) * 0.28;
            const leanV = (hash2(k * 11, salt + i * 3) - 0.5) * 0.28;
            const rad = 0.028 + hash2(k, i * 19) * 0.020;
            const bMat = k % 3 === 0 ? mats.darkWood : k % 2 === 0 ? timberMat : mats.wood;
            beam(group, [su, sg - 0.16, sv], [su + leanU, sg + h, sv + leanV], rad, bMat, 5);
            if (k % 2 === 0) {
              beam(
                group,
                [su + leanU * 0.65, sg + h * 0.66, sv + leanV * 0.65],
                [su + leanU + (k % 4 === 0 ? 0.24 : -0.22), sg + h + 0.20, sv + leanV + 0.15],
                rad * 0.60,
                bMat,
                4,
              );
            }
          }
          for (const [rh0, rh1] of [[0.26, 0.34], [0.56, 0.48], [0.86, 0.95]]) {
            beam(group, [u0, g0 + rh0, v0], [u1, g1 + rh1, v1], 0.024, timberMat, 5);
          }
          beam(group, [u0, g0 + 0.18, v0], [u1, g1 + 0.90, v1], 0.019, mats.wood, 4);
        } else if (fenceStyle === 'bamboo') {
          // 青黄竹菱格斜编篱落：疏密青竹立竿 + 三道横竹篾 + 菱格斜编竹条
          const postCnt = Math.max(2, Math.round(segLen / 0.82));
          for (let k = 0; k <= postCnt; k++) {
            const kt = k / postCnt;
            const bu = THREE.MathUtils.lerp(u0, u1, kt);
            const bv = THREE.MathUtils.lerp(v0, v1, kt);
            const bg = THREE.MathUtils.lerp(g0, g1, kt);
            const bh = 1.06 + hash2(salt + k, i * 17) * 0.38;
            beam(group, [bu, bg - 0.16, bv], [bu, bg + bh, bv], 0.038, k % 3 === 0 ? (mats.woodLight ?? bambooMat) : bambooMat, 5);
          }
          for (const railH of [0.25, 0.62, 0.98]) {
            beam(group, [u0, g0 + railH, v0], [u1, g1 + railH, v1], 0.025, bambooMat, 5);
          }
          const weaves = Math.max(2, Math.round(segLen / 0.56));
          for (let w = 0; w < weaves; w++) {
            const t0 = w / weaves, t1 = (w + 1) / weaves;
            const wu0 = THREE.MathUtils.lerp(u0, u1, t0), wv0 = THREE.MathUtils.lerp(v0, v1, t0), wg0 = THREE.MathUtils.lerp(g0, g1, t0);
            const wu1 = THREE.MathUtils.lerp(u0, u1, t1), wv1 = THREE.MathUtils.lerp(v0, v1, t1), wg1 = THREE.MathUtils.lerp(g0, g1, t1);
            beam(group, [wu0, wg0 + 0.16, wv0], [wu1, wg1 + 1.02, wv1], 0.017, mats.woodLight ?? bambooMat, 4);
            beam(group, [wu0, wg0 + 1.02, wv0], [wu1, wg1 + 0.16, wv1], 0.017, bambooMat, 4);
          }
        } else {
          // 山石叠墩夹原木横栏：青苔山石矮墩 + 三根剥皮杉木横杠（极具深山樵户野趣）
          const pierCnt = Math.max(2, Math.round(segLen / 1.45));
          for (let k = 0; k <= pierCnt; k++) {
            const kt = k / pierCnt;
            const pu = THREE.MathUtils.lerp(u0, u1, kt);
            const pv = THREE.MathUtils.lerp(v0, v1, kt);
            const pg = THREE.MathUtils.lerp(g0, g1, kt);
            mesh(group, SHARED_PLINTH_DODECA, mats.rock, [pu, pg + 0.20, pv], [0.30, 0.24, 0.28]);
            mesh(group, SHARED_PLINTH_DODECA, mats.jadeRock ?? mats.slate, [pu + 0.03, pg + 0.48, pv - 0.02], [0.24, 0.20, 0.23]);
            beam(group, [pu, pg - 0.14, pv], [pu, pg + 1.08, pv], 0.048, mats.darkWood, 6);
          }
          for (const railH of [0.34, 0.66, 0.96]) {
            beam(group, [u0, g0 + railH, v0], [u1, g1 + railH, v1], 0.034, timberMat, 6);
          }
        }
      }
    };

    drawChain(leftChain, 17);
    drawChain(rightChain, 43);

    // 篱笆小院半掩柴扉 / 青竹瓜藤拱门 / 披草山门
    const [glU, glV] = leftChain.at(-1);
    const [grU, grV] = rightChain[0];
    const gMidU = (glU + grU) * 0.5, gMidV = (glV + grV) * 0.5;
    const gGateY = localGroundY(gMidU, gMidV);
    const gateYaw = Math.atan2(-(grV - glV), grU - glU);

    if (fenceStyle === 'bamboo') {
      beam(group, [glU, gGateY - 0.16, glV], [glU, gGateY + 2.15, glV], 0.055, bambooMat, 6);
      beam(group, [grU, gGateY - 0.16, grV], [grU, gGateY + 2.15, grV], 0.055, bambooMat, 6);
      beam(group, [glU - 0.16, gGateY + 2.08, glV], [grU + 0.16, gGateY + 2.08, grV], 0.046, bambooMat, 6);
      beam(group, [glU - 0.12, gGateY + 1.86, glV], [grU + 0.12, gGateY + 1.86, grV], 0.032, mats.woodLight ?? bambooMat, 5);
      // 拱门顶攀援青翠山藤与葫芦叶团 + 镂空竹栅半掩柴扉
      mesh(group, SHARED_PLINTH_DODECA, mats.foliage, [gMidU - 0.34, gGateY + 2.14, gMidV], [0.46, 0.22, 0.34]);
      mesh(group, SHARED_PLINTH_DODECA, mats.foliage, [gMidU + 0.36, gGateY + 2.08, gMidV], [0.38, 0.19, 0.30]);
      const wicket = new THREE.Group();
      wicket.position.set(glU + 0.06, gGateY, glV);
      wicket.rotation.y = gateYaw + 0.58;
      group.add(wicket);
      for (let s = 0; s < 6; s++) {
        beam(wicket, [0.12 + s * 0.14, 0.06, 0], [0.12 + s * 0.14, 1.04 + (s % 2) * 0.05, 0], 0.020, s % 2 === 0 ? bambooMat : (mats.woodLight ?? bambooMat), 5);
      }
      beam(wicket, [0.04, 0.24, 0], [0.90, 0.24, 0], 0.022, bambooMat, 5);
      beam(wicket, [0.04, 0.82, 0], [0.90, 0.82, 0], 0.022, bambooMat, 5);
      beam(wicket, [0.06, 0.24, 0], [0.88, 0.82, 0], 0.016, mats.woodLight ?? bambooMat, 4);
    } else if (fenceStyle === 'stone-rail') {
      beam(group, [glU, gGateY - 0.18, glV], [glU, gGateY + 2.02, glV], 0.072, mats.darkWood, 6);
      beam(group, [grU, gGateY - 0.18, grV], [grU, gGateY + 2.02, grV], 0.072, mats.darkWood, 6);
      beam(group, [glU - 0.18, gGateY + 1.96, glV], [grU + 0.18, gGateY + 1.96, grV], 0.062, timberMat, 6);
      buildAuthenticThatchRoof(group, 2.35, 1.12, 0.48, [gMidU, gGateY + 2.00, gMidV], mats, mats.thatchDark ?? mats.thatch, { mesh, beam });
      const wicket = box(group, [0.78, 1.24, 0.05], [glU + 0.36, gGateY + 0.68, glV + 0.24], timberMat);
      wicket.rotation.y = gateYaw + 0.52;
    } else {
      // 原木立桩 + 半敞歪斜树枝柴扉（「柴门闻犬吠 / 小扣柴扉久不开」意境）
      beam(group, [glU, gGateY - 0.16, glV], [glU - 0.05, gGateY + 1.44, glV], 0.062, mats.darkWood, 6);
      beam(group, [grU, gGateY - 0.16, grV], [grU + 0.06, gGateY + 1.40, grV], 0.062, mats.darkWood, 6);
      const wicket = new THREE.Group();
      wicket.position.set(glU + 0.08, gGateY, glV);
      wicket.rotation.y = gateYaw + 0.62;
      group.add(wicket);
      for (let s = 0; s < 5; s++) {
        beam(wicket, [0.15 + s * 0.17, 0.08, 0], [0.17 + s * 0.17, 1.02 + (s % 2) * 0.09, 0], 0.024, timberMat, 4);
      }
      beam(wicket, [0.05, 0.28, 0], [0.94, 0.32, 0], 0.024, mats.wood, 4);
      beam(wicket, [0.05, 0.78, 0], [0.94, 0.74, 0], 0.024, mats.wood, 4);
    }

    // 蜿蜒青石板汀步（从柴扉门一路曲折接至高脚屋木梯前的迎客拜石！）
    const [stU, stV] = stairFootUV;
    const stoneSteps = 5;
    for (let s = 0; s < stoneSteps; s++) {
      const t = (s + 0.5) / stoneSteps;
      const su = THREE.MathUtils.lerp(stU, gMidU, t) + Math.sin(t * Math.PI) * 0.36;
      const sv = THREE.MathUtils.lerp(stV + 0.35, gMidV - 0.18, t);
      const sg = localGroundY(su, sv);
      const slab = box(
        group,
        [0.64 + (s % 2) * 0.16, 0.075, 0.42 + ((s + 1) % 2) * 0.08],
        [su, sg + 0.035, sv],
        s % 2 === 0 ? mats.slate : mats.rock,
      );
      slab.rotation.y = (hash2(seed, s * 7) - 0.5) * 0.38;
    }

    // 小院左侧：晒山笋/红椒/药材圆竹匾木架 + 袖珍山草垛
    const traySide = stU >= 0 ? -1 : 1;
    const rackU = traySide * halfW * 0.54;
    const rackV = 2.65 + (frontD - 2.65) * 0.40;
    const rackG = localGroundY(rackU, rackV);
    for (const du of [-0.58, 0.58]) {
      beam(group, [rackU + du, rackG - 0.12, rackV - 0.36], [rackU + du, rackG + 0.78, rackV], 0.032, bambooMat, 5);
      beam(group, [rackU + du, rackG - 0.12, rackV + 0.36], [rackU + du, rackG + 0.78, rackV], 0.032, bambooMat, 5);
    }
    beam(group, [rackU - 0.72, rackG + 0.74, rackV], [rackU + 0.72, rackG + 0.74, rackV], 0.028, timberMat, 5);
    mesh(group, SHARED_DISC_10, mats.thatch, [rackU - 0.34, rackG + 0.78, rackV], [0.38, 0.04, 0.38]);
    mesh(group, SHARED_DISC_10, sunProduceRedMat, [rackU - 0.34, rackG + 0.81, rackV], [0.28, 0.035, 0.28]);
    mesh(group, SHARED_DISC_10, mats.thatch, [rackU + 0.36, rackG + 0.78, rackV], [0.38, 0.04, 0.38]);
    mesh(group, SHARED_DISC_10, sunProduceGoldMat, [rackU + 0.36, rackG + 0.81, rackV], [0.29, 0.035, 0.29]);

    const rickU = traySide * halfW * 0.68, rickV = 0.85;
    buildAuthenticHaystack(group, rickU, localGroundY(rickU, rickV), rickV, 0.52, mats, { mesh, beam });

    // 小院右侧：林间山蔬菜畦茶垄 + 青石茶案石鼓凳 + 院中劳作樵夫/山民
    const gardenU = -traySide * halfW * 0.54;
    for (let row = 0; row < 2; row++) {
      const rv = 2.45 + row * 0.76;
      const rg = localGroundY(gardenU, rv);
      box(group, [1.52, 0.13, 0.46], [gardenU, rg + 0.06, rv], mudMat);
      for (const vu of [-0.48, 0, 0.48]) {
        mesh(group, SHARED_PLINTH_DODECA, mats.foliage, [gardenU + vu, rg + 0.20, rv], [0.20, 0.13, 0.18]);
      }
    }
    const teaU = -traySide * halfW * 0.46, teaV = 4.55;
    const teaG = localGroundY(teaU, teaV);
    mesh(group, SHARED_DISC_10, mats.rock, [teaU, teaG + 0.22, teaV], [0.20, 0.44, 0.20]);
    mesh(group, SHARED_DISC_10, mats.slate, [teaU, teaG + 0.46, teaV], [0.50, 0.07, 0.50]);
    for (const su of [-0.52, 0.52]) {
      mesh(group, SHARED_DISC_10, mats.rock, [teaU + su, teaG + 0.15, teaV], [0.15, 0.30, 0.15]);
    }

    const yardFolkColor = fenceStyle === 'bamboo' ? 0x567164 : 0x7d6e54;
    const yardFolk = buildSongFigure(mats, {
      role: 'farmer',
      robeColor: yardFolkColor,
      robeHex: yardFolkColor,
      hat: true,
      scale: 0.94,
      seed: seed + 19,
    });
    const folkU = traySide * 0.95, folkV = 3.55;
    yardFolk.position.set(folkU, localGroundY(folkU, folkV), folkV);
    yardFolk.rotation.y = traySide > 0 ? -0.8 : 0.8;
    group.add(yardFolk);
  }

  const sites = [];

  STILT_ANCHORS.forEach((anchor, idx) => {
    if (detailScale < 0.55 && idx % 2 === 1 && !anchor.landmark) return;
    const clearing = findDryForestClearing(anchor, idx);
    if (!clearing) return;

    const { x, z, angle, size, seed, minPadG, maxPadG, footprint, yard, worldYardLoop } = clearing;
    const cos = Math.cos(angle), sin = Math.sin(angle);

    // 底层夯土卵石护柱垫坪（严格满足 landscape.test.js 对 building.foundation 四角包络与中心射线高度契约）
    const baseY = maxPadG + 0.12;
    const bottom = minPadG - 0.28;
    const foundationLimit = 2.1;
    const foundation = box(
      root,
      [4.4 * size, baseY - bottom, 3.4 * size],
      [x, (baseY + bottom) * 0.5, z],
      mudMat,
    );
    foundation.rotation.y = angle;

    const group = new THREE.Group();
    group.name = `woodland-stilt-homestead-${idx}`;
    group.position.set(x, baseY, z);
    group.rotation.y = angle;
    group.scale.setScalar(size);
    root.add(group);

    const localGroundY = (u, v) => {
      const wx = x + (u * cos + v * sin) * size;
      const wz = z + (-u * sin + v * cos) * size;
      return (groundAt(wx, wz) - baseY) / size;
    };

    // 真正高耸架空的北宋干栏立柱层高（1.72m ~ 2.26m，下方通透可见剪刀斜撑、柱础与柴垛！）
    const archetype = anchor.archetype ?? (idx % 3);
    const stiltLift = (archetype === 1 ? 1.96 : archetype === 2 ? 1.86 : 1.78) + hash2(idx, 91) * 0.28;
    const deckW = 5.08;
    const deckBackV = -1.86;
    const deckFrontV = 2.66;
    const deckCenterV = (deckBackV + deckFrontV) * 0.5;
    const deckDepth = deckFrontV - deckBackV;

    // 1. 十二根干栏圆木/束竹高脚立柱（3 列 × 4 排，含前出挑廊立柱），每根直抵真实坡面并垫青苔磉石柱础！
    const colUs = [-2.12, 0, 2.12];
    const colVs = [-1.62, -0.18, 1.32, 2.46];
    const postMat = archetype === 1 ? bambooMat : mats.darkWood;

    for (let iu = 0; iu < colUs.length; iu++) {
      for (let iv = 0; iv < colVs.length; iv++) {
        const pu = colUs[iu], pv = colVs[iv];
        const gY = localGroundY(pu, pv);
        const footY = Math.min(0, gY) - 0.24;
        const plinthY = iv === 3 ? gY : Math.max(0, gY);
        // 青石磉墩柱础
        mesh(
          group,
          SHARED_PLINTH_DODECA,
          (iu + iv) % 2 === 0 ? mats.rock : mats.slate,
          [pu, plinthY + 0.08, pv],
          [0.21, 0.14, 0.21],
        );
        // 高脚主承重圆木柱（竹楼形制辅以双竿青竹束柱）
        const rad = iv === 3 ? 0.078 : 0.092;
        beam(group, [pu, footY, pv], [pu, stiltLift + 0.06, pv], rad, iv === 3 ? timberMat : postMat, 7);
        if (archetype === 1 && (iu !== 1 || iv === 3)) {
          beam(group, [pu + 0.075, footY + 0.1, pv + 0.04], [pu + 0.075, stiltLift + 0.04, pv + 0.04], 0.036, mats.woodLight ?? bambooMat, 5);
        }
      }
    }

    // 2. 纵横穿插地栿横梁 + 外圈剪刀叉斜撑木（干栏榫卯抗风结构核心视觉特征！）
    const tieY1 = stiltLift * 0.44;
    const tieY2 = stiltLift - 0.14;
    for (const pv of colVs) {
      beam(group, [colUs[0] - 0.12, tieY2, pv], [colUs[2] + 0.12, tieY2, pv], 0.056, mats.darkWood, 6);
      if (pv < 2.0) {
        beam(group, [colUs[0], tieY1, pv], [colUs[2], tieY1, pv], 0.042, timberMat, 5);
      }
    }
    for (const pu of colUs) {
      beam(group, [pu, tieY2 - 0.05, colVs[0] - 0.14], [pu, tieY2 - 0.05, colVs[3] + 0.14], 0.058, mats.darkWood, 6);
    }
    // 左右山墙面与后檐剪刀叉斜撑（X-braces）
    for (const sideU of [colUs[0], colUs[2]]) {
      beam(group, [sideU, 0.16, colVs[0]], [sideU, tieY2 - 0.04, colVs[2]], 0.036, timberMat, 5);
      beam(group, [sideU, tieY2 - 0.04, colVs[0]], [sideU, 0.16, colVs[2]], 0.036, timberMat, 5);
      // 前廊悬挑斜牛腿撑拱
      beam(group, [sideU, tieY1 + 0.08, colVs[2]], [sideU, stiltLift - 0.06, colVs[3]], 0.044, mats.darkWood, 5);
    }
    beam(group, [colUs[0], 0.18, colVs[0]], [0, tieY2, colVs[0]], 0.036, timberMat, 5);
    beam(group, [colUs[2], 0.18, colVs[0]], [0, tieY2, colVs[0]], 0.036, timberMat, 5);

    // 3. 外探原木楼楞椽头 + 宽敞悬挑高脚木露台楼板
    for (let j = 0; j < 9; j++) {
      const ju = ((j / 8) - 0.5) * (deckW - 0.36);
      beam(group, [ju, stiltLift - 0.05, deckBackV - 0.10], [ju, stiltLift - 0.05, deckFrontV + 0.12], 0.036, timberMat, 5);
    }
    box(group, [deckW, 0.13, deckDepth], [0, stiltLift + 0.04, deckCenterV], timberMat);
    box(group, [deckW + 0.10, 0.08, 0.12], [0, stiltLift + 0.05, deckFrontV + 0.02], mats.darkWood);

    // 4. 美人靠木竹回廊栏杆 + 斜搭九级登楼木梯 + 架空层柴垛水瓮
    const stairU = (idx % 2 === 0 ? -1 : 1) * 1.18;
    buildVerandaRailing(
      group,
      deckW,
      deckBackV + 0.12,
      deckFrontV - 0.06,
      stiltLift + 0.10,
      stairU,
      0.56,
      archetype === 1 ? bambooMat : timberMat,
      mats.darkWood,
    );
    const stairFootUV = buildSlantedTimberStair(group, stairU, deckFrontV - 0.04, stiltLift + 0.08, localGroundY);
    populateUndercroft(group, stiltLift, localGroundY, hash2(idx, 33));

    // 5. 高脚屋上部堂室与屋顶（三大北宋山林建筑形制）
    const floorY = stiltLift + 0.10;
    let totalCabinH = 3.85;

    if (archetype === 0) {
      // 【形制 A：林间三重披草干栏高脚茅庐】（竹篾编壁 + 支摘格扇窗 + 四阿歇山参差厚茅草顶）
      const cabW = 4.16, cabH = 2.24, cabD = 2.86, cabV = -0.34;
      box(group, [cabW, cabH, cabD], [0, floorY + cabH * 0.5, cabV], wattleMat);
      box(group, [cabW + 0.08, 0.10, cabD + 0.08], [0, floorY + 0.05, cabV], mats.darkWood);
      for (const cu of [-cabW * 0.5 + 0.12, 0, cabW * 0.5 - 0.12]) {
        for (const cv of [cabV - cabD * 0.5 + 0.10, cabV + cabD * 0.5 - 0.10]) {
          beam(group, [cu, floorY, cv], [cu, floorY + cabH + 0.10, cv], 0.072, mats.darkWood, 6);
        }
      }
      // 前廊双扇板门与上翻支摘竹格窗
      box(group, [0.88, 1.72, 0.07], [0, floorY + 0.88, cabV + cabD * 0.5 + 0.03], timberMat);
      for (const wu of [-1.24, 1.24]) {
        box(group, [0.72, 0.68, 0.05], [wu, floorY + 1.34, cabV + cabD * 0.5 + 0.04], mats.window);
        const shutter = box(group, [0.76, 0.46, 0.04], [wu, floorY + 1.62, cabV + cabD * 0.5 + 0.22], mats.woodLight ?? bambooMat);
        shutter.rotation.x = -0.76;
      }
      // 前廊挑檐柱（承托深挑草檐覆盖前露台）
      for (const pu of [-2.06, 2.06]) {
        beam(group, [pu, floorY, deckFrontV - 0.16], [pu, floorY + cabH - 0.08, deckFrontV - 0.16], 0.068, timberMat, 6);
      }
      beam(group, [-2.18, floorY + cabH - 0.10, deckFrontV - 0.16], [2.18, floorY + cabH - 0.10, deckFrontV - 0.16], 0.058, mats.darkWood, 6);

      buildAuthenticThatchRoof(
        group,
        5.56,
        5.12,
        1.36,
        [0, floorY + cabH + 0.04, 0.28],
        mats,
        idx % 3 === 0 ? (mats.thatchDark ?? mats.thatch) : mats.thatch,
        { mesh, beam, box },
        wattleMat,
        { style: idx % 2 === 0 ? 'gable' : 'hip-gable' },
      );
      addEaveLanternAndHerbs(group, 1.88, floorY + cabH - 0.12, deckFrontV - 0.12, 1);
      totalCabinH = cabH + 1.65;
    } else if (archetype === 1) {
      // 【形制 B：修竹林双层望竹敞轩高脚竹木楼】（首层竹编茶室 + 挑腰檐 + 二层四面透空凭栏望林敞轩）
      const cabW = 4.04, cabH = 2.08, cabD = 2.76, cabV = -0.32;
      box(group, [cabW, cabH, cabD], [0, floorY + cabH * 0.5, cabV], wattleMat);
      for (const cu of [-cabW * 0.5 + 0.12, cabW * 0.5 - 0.12]) {
        for (const cv of [cabV - cabD * 0.5 + 0.10, cabV + cabD * 0.5 - 0.10]) {
          beam(group, [cu, floorY, cv], [cu, floorY + cabH + 0.12, cv], 0.072, bambooMat, 6);
        }
      }
      box(group, [0.84, 1.66, 0.07], [0, floorY + 0.85, cabV + cabD * 0.5 + 0.03], mats.darkWood);
      for (const wu of [-1.18, 1.18]) {
        box(group, [0.68, 0.66, 0.05], [wu, floorY + 1.28, cabV + cabD * 0.5 + 0.04], mats.window);
      }
      for (const pu of [-1.98, 1.98]) {
        beam(group, [pu, floorY, deckFrontV - 0.18], [pu, floorY + cabH, deckFrontV - 0.18], 0.064, bambooMat, 6);
      }
      // 首层四面挑出青黛腰檐
      for (const sgnZ of [-1, 1]) {
        const skirtZ = box(group, [cabW + 1.15, 0.09, 0.68], [0, floorY + cabH + 0.04, cabV + sgnZ * (cabD * 0.5 + 0.24)], mats.roof);
        skirtZ.rotation.x = sgnZ * 0.24;
      }
      for (const sgnX of [-1, 1]) {
        const skirtX = box(group, [0.68, 0.09, cabD + 0.96], [sgnX * (cabW * 0.5 + 0.24), floorY + cabH + 0.04, cabV], mats.roof);
        skirtX.rotation.z = -sgnX * 0.24;
      }

      // 二层透空望竹敞轩（宋画林间高士凭栏听竹意境！）
      const loftY = floorY + cabH + 0.10;
      const loftW = 3.24, loftD = 2.36, loftH = 1.54;
      box(group, [loftW + 0.24, 0.10, loftD + 0.24], [0, loftY, cabV], timberMat);
      for (const lu of [-loftW * 0.5, loftW * 0.5]) {
        for (const lv of [cabV - loftD * 0.5, cabV + loftD * 0.5]) {
          beam(group, [lu, loftY, lv], [lu, loftY + loftH, lv], 0.062, mats.darkWood, 6);
        }
        beam(group, [lu, loftY + 0.48, cabV - loftD * 0.5], [lu, loftY + 0.48, cabV + loftD * 0.5], 0.028, bambooMat, 5);
      }
      for (const lv of [cabV - loftD * 0.5, cabV + loftD * 0.5]) {
        beam(group, [-loftW * 0.5, loftY + 0.48, lv], [loftW * 0.5, loftY + 0.48, lv], 0.028, bambooMat, 5);
      }
      // 二层竹茶案与凭栏隐士
      box(group, [0.76, 0.34, 0.48], [0, loftY + 0.22, cabV], mats.darkWood);
      const hermit = buildSongFigure(mats, {
        role: 'hermit',
        robeColor: 0x48646a,
        robeHex: 0x48646a,
        hat: false,
        scale: 0.88,
        seed: seed + 37,
      });
      hermit.position.set(0.55, loftY + 0.05, cabV + loftD * 0.36);
      group.add(hermit);

      buildAuthenticThatchRoof(
        group,
        4.68,
        3.86,
        1.18,
        [0, loftY + loftH, cabV],
        mats,
        mats.thatch,
        { mesh, beam, box },
        wattleMat,
        { style: idx % 2 === 0 ? 'hip-gable' : 'hip' },
      );
      addEaveLanternAndHerbs(group, 1.82, floorY + cabH - 0.08, deckFrontV - 0.16, -1);
      totalCabinH = cabH + loftH + 1.35;
    } else {
      // 【形制 C：半坡穿斗式飞檐青瓦吊脚木楼】（露明深色木骨 + 杉木板壁 + 宋式凹曲反宇青瓦屋顶）
      const cabW = 4.24, cabH = 2.28, cabD = 2.92, cabV = -0.30;
      box(group, [cabW, cabH, cabD], [0, floorY + cabH * 0.5, cabV], timberMat);
      // 穿斗露明深色立柱与横穿枋
      for (const cu of [-cabW * 0.5 + 0.08, -0.72, 0.72, cabW * 0.5 - 0.08]) {
        for (const cv of [cabV - cabD * 0.5 + 0.06, cabV + cabD * 0.5 - 0.06]) {
          beam(group, [cu, floorY, cv], [cu, floorY + cabH + 0.08, cv], 0.066, mats.darkWood, 6);
        }
      }
      beam(group, [-cabW * 0.5 - 0.04, floorY + 1.12, cabV + cabD * 0.5 + 0.03], [cabW * 0.5 + 0.04, floorY + 1.12, cabV + cabD * 0.5 + 0.03], 0.042, mats.darkWood, 5);
      box(group, [0.88, 1.74, 0.07], [0, floorY + 0.89, cabV + cabD * 0.5 + 0.04], mats.darkWood);
      for (const wu of [-1.34, 1.34]) {
        box(group, [0.74, 0.72, 0.05], [wu, floorY + 1.38, cabV + cabD * 0.5 + 0.05], mats.window);
      }
      for (const pu of [-2.06, 2.06]) {
        beam(group, [pu, floorY, deckFrontV - 0.16], [pu, floorY + cabH - 0.04, deckFrontV - 0.16], 0.072, mats.darkWood, 6);
      }
      roof(group, 5.68, 5.18, 1.34, [0, floorY + cabH + 0.04, 0.30], mats, mats.roof, timberMat);
      addEaveLanternAndHerbs(group, -1.86, floorY + cabH - 0.10, deckFrontV - 0.12, 1);
      totalCabinH = cabH + 1.55;
    }

    // 高脚前廊凭栏远眺或品茗的宋装山居主人 + 露台小木茶几
    const verandaTeaU = -stairU * 0.85;
    box(group, [0.72, 0.32, 0.46], [verandaTeaU, floorY + 0.18, 1.85], mats.darkWood);
    const verandaHost = buildSongFigure(mats, {
      role: idx % 2 === 0 ? 'scholar' : 'hermit',
      robeColor: 0x5c756e,
      robeHex: 0x5c756e,
      hat: idx % 3 === 0,
      scale: 0.92,
      seed: seed + 53,
    });
    verandaHost.position.set(verandaTeaU + (stairU > 0 ? 0.52 : -0.52), floorY + 0.02, 2.05);
    verandaHost.rotation.y = 0.15;
    group.add(verandaHost);

    // 6. 外围不规则林间柴扉竹篱小院
    const fenceStyle = anchor.fence ?? (idx % 2 === 0 ? 'bamboo' : 'branch');
    buildForestFenceCourtyard(group, yard, fenceStyle, stairFootUV, localGroundY, seed);

    // 7. 登记碰撞盒、建筑台账（含 stiltLift 与 courtyardFootprint）与地标清册
    const xs = footprint.map(p => p[0]), zs = footprint.map(p => p[1]);
    colliders.push({
      type: 'box',
      min: [Math.min(...xs), bottom, Math.min(...zs)],
      max: [Math.max(...xs), baseY + (stiltLift + totalCabinH) * size, Math.max(...zs)],
    });

    const allPts = [...footprint, ...worldYardLoop];
    const allXs = allPts.map(p => p[0]), allZs = allPts.map(p => p[1]);
    occupiedBoxes.push({
      minX: Math.min(...allXs),
      maxX: Math.max(...allXs),
      minZ: Math.min(...allZs),
      maxZ: Math.max(...allZs),
    });

    const buildingRecord = {
      group,
      foundation,
      footprint,
      courtyardFootprint: worldYardLoop,
      courtyardStyle: fenceStyle,
      isStiltHouse: true,
      stiltLift,
      archetype,
      baseY,
      bottom,
      maxFoundationRise: foundationLimit,
    };
    buildings.push(buildingRecord);

    const yardRadius = Math.max(
      ...worldYardLoop.map(([px, pz]) => Math.hypot(px - x, pz - z)),
    );

    sites.push({
      x,
      z,
      baseY,
      angle,
      size,
      stiltLift,
      archetype,
      fenceStyle,
      theme: anchor.theme ?? 'bamboo',
      yardRadius,
      gateDir: [
        Math.sin(angle),
        Math.cos(angle),
      ],
      landmark: Boolean(anchor.landmark),
      building: buildingRecord,
    });
  });

  const placedSites = sites
    .filter(s => s.landmark)
    .map(s => ({
      kind: 'stiltHome',
      scrollX: Math.round(worldToScrollX(s.x)),
      x: Math.round(s.x),
      z: Math.round(s.z),
      houses: 1,
    }));

  return {
    sites,
    count: sites.length,
    placedSites,
  };
}

