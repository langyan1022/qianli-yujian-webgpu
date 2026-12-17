import * as THREE from 'three/webgpu';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
import { addSongBambooClump } from './plains-and-basins.js';
import {
  buildSongMultiStoryShop,
  buildSongGentryManor,
  getSongCityLandmarkMaterials,
} from './song-city-landmarks.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash = (a, b = 0) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

// 全卷五座北宋特色无城墙「草市乡镇」（介于临江清溪县城与散落乡野村舍之间的核心人文聚落层级）
// Street paving, coach circulation and footways use the same bends.
export const MARKET_STREET=[[-52,-4],[-34,-1.86],[-16,.32],[0,0],[18,-1.48],[36,1.28],[54,3.5]];

export const MARKET_TOWN_SPECS = Object.freeze([
  {
    id: 'liuxi-market-town',
    name: '柳溪草市',
    cx: 515,
    cz: 1085,
    yaw: 0.14,
    specialty: 'veranda', // 廊棚百货老街 + 铁匠木作铺 + 戏台墟场
    seed: 101,
  },
  {
    id: 'yunmeng-camphor-town',
    name: '云梦樟树集',
    cx: -4160,
    cz: 980,
    yaw: -0.18,
    specialty: 'stage', // 湖口鱼米乡集 + 古戏台 + 茶寮
    seed: 203,
  },
  {
    id: 'canglang-water-town',
    name: '沧浪古镇',
    cx: 3160,
    cz: 1060,
    yaw: 0.10,
    specialty: 'dyehouse', // 江南丝绸米市大镇 + 蓝染晒布场 + 祠堂戏台
    seed: 307,
  },
  {
    id: 'dongpu-fishing-town',
    name: '东浦渔盐镇',
    cx: 7180,
    cz: 1060,
    yaw: -0.12,
    specialty: 'fishdry', // 海门渔盐乡集 + 竹架晒鱼鲞 + 墟市
    seed: 409,
  },
  {
    id: 'qingchuan-valley-town',
    name: '朔野清川镇',
    cx: 1840,
    cz: -1640,
    yaw: 0.16,
    specialty: 'caravan', // 山阴车马驿镇 + 粮栈草料行 + 乡集
    seed: 511,
  },
]);

export function createSongMarketTowns({
  root: worldRoot,
  mats,
  groundAt,
  colliders,
  buildings,
  roads,
  branches,
  detailScale = 1,
  builders: { house, pavilion, ribbon, box, beam, roof, pine, consolidate },
}) {
  const townsRoot = new THREE.Group();
  townsRoot.name = 'song-market-townships';
  worldRoot.add(townsRoot);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'market-townships-static';
  townsRoot.add(staticGroup);

  const twMats = {
    vermilion: new THREE.MeshStandardMaterial({ color: 0x88382d, roughness: 0.82 }),
    plaqueGold: new THREE.MeshStandardMaterial({ color: 0xc5a358, roughness: 0.56, metalness: 0.2 }),
    awningIndigo: new THREE.MeshStandardMaterial({ color: 0x3d5c6e, roughness: 0.89, side: THREE.DoubleSide }),
    awningOchre: new THREE.MeshStandardMaterial({ color: 0xb3894c, roughness: 0.89, side: THREE.DoubleSide }),
    awningCeladon: new THREE.MeshStandardMaterial({ color: 0x58796b, roughness: 0.89, side: THREE.DoubleSide }),
    awningHemp: new THREE.MeshStandardMaterial({ color: 0xd8cdb2, roughness: 0.92, side: THREE.DoubleSide }),
    sack: new THREE.MeshStandardMaterial({ color: 0xc2ad7f, roughness: 0.95 }),
    ember: new THREE.MeshStandardMaterial({
      color: 0xd95626,
      emissive: 0xb83814,
      emissiveIntensity: 0.55,
      roughness: 0.7,
    }),
  };

  const addMesh = (parent, geom, mat, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot[0] || rot[1] || rot[2]) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scl[0] !== 1 || scl[1] !== 1 || scl[2] !== 1) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const addTownshipRoad = (pts, width = 3.8, kind = 'gravel') => {
    const samples = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const steps = Math.max(6, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.8));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const px = THREE.MathUtils.lerp(a[0], b[0], t);
        const pz = THREE.MathUtils.lerp(a[1], b[1], t);
        const gy = groundAt(px, pz);
        if (gy < 0.55) return null;
        samples.push([px, gy + (kind === 'flagstone' ? 0.055 : 0.045), pz]);
      }
    }
    const last = pts.at(-1);
    const endG = groundAt(last[0], last[1]);
    if (endG < 0.55) return null;
    samples.push([last[0], endG + (kind === 'flagstone' ? 0.055 : 0.045), last[1]]);
    if (samples.length < 2) return null;
    const roadMat = kind === 'flagstone'
      ? (mats.flagstoneRoad ?? mats.rock)
      : kind === 'gravel'
        ? (mats.gravelRoad ?? mats.sand)
        : (mats.dirtRoad ?? mats.sand);
    const roadMesh = ribbon(townsRoot, samples, width, roadMat);
    roadMesh.name = 'market-township-street';
    roads.push({ mesh: roadMesh, samples, width });
    groundAt.collisionGuard?.syncRoads();
    return samples;
  };

  // 构建镇口木石牌坊（二柱一间三楼或四柱三间冲天式乡集牌楼，无城墙，敞迎四方乡民）
  function buildTownArchway(wx, wz, yaw) {
    const g0 = groundAt(wx, wz);
    if (g0 < 0.7) return;
    const grp = new THREE.Group();
    grp.position.set(wx, g0, wz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    for (const px of [-5.36, -3.45, 3.45, 5.36]) {
      const inner = Math.abs(px) < 4.1;
      const h = inner ? 4.95 : 3.95;
      box(grp, [0.48, 0.65, 0.68], [px, 0.32, 0], mats.rock);
      beam(grp, [px, 0.2, 0], [px, h, 0], 0.115, mats.darkWood, 6);
    }
    beam(grp, [-5.54, 3.87, 0], [5.54, 3.87, 0], 0.085, mats.darkWood, 6);
    box(grp, [3.65, 0.61, 0.14], [0, 4.35, 0], twMats.plaqueGold);
    roof(grp, 8.26, 2.37, 0.85, [0, 4.88, 0], mats);
    roof(grp, 2.35, 1.55, 0.62, [-4.59, 3.91, 0], mats);
    roof(grp, 2.35, 1.55, 0.62, [4.59, 3.91, 0], mats);
  }

  // 构建乡集核心「万年台古戏台」（高筑青石台基 + 敞口四角飞檐歇山顶 + 藻井屏风 + 锣鼓案）
  function buildVillageOperaStage(wx, wz, yaw) {
    const g0 = groundAt(wx, wz);
    if (g0 < 0.7) return;
    const grp = new THREE.Group();
    grp.position.set(wx, g0, wz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    box(grp, [7.2, 1.12, 6.2], [0, 0.56, 0], mats.rock);
    box(grp, [7.4, 0.14, 6.4], [0, 1.16, 0], mats.woodLight);
    // 后场木隔屏风（「出将」「入相」双门）与后台山墙
    box(grp, [6.6, 2.55, 1.85], [0, 1.22 + 1.28, -1.95], mats.wall);
    box(grp, [3.6, 1.95, 0.12], [0, 2.22, -0.96], twMats.vermilion);
    box(grp, [1.8, 0.45, 0.15], [0, 3.35, 2.65], twMats.plaqueGold);
    // 前台四根雕梁木柱与美人靠矮栏
    for (const px of [-3.1, 3.1]) {
      for (const pz of [-0.95, 2.65]) {
        beam(grp, [px, 1.20, pz], [px, 3.88, pz], 0.115, twMats.vermilion, 6);
      }
      beam(grp, [px, 1.62, -0.95], [px, 1.62, 2.65], 0.045, mats.darkWood, 5);
    }
    // 戏台大红堂鼓
    addMesh(grp, new THREE.CylinderGeometry(0.32, 0.36, 0.42, 9), twMats.vermilion, [2.1, 1.68, 0.2], [Math.PI * 0.5, 0, 0]);
    roof(grp, 8.8, 7.8, 1.85, [0, 3.88, 0.35], mats);
    colliders.push({
      type: 'box',
      min: [wx - 3.8, g0, wz - 3.4],
      max: [wx + 3.8, g0 + 5.6, wz + 3.4],
    });
    groundAt.collisionGuard?.registerObstacle({
      x: wx,
      z: wz,
      width: 7.8,
      depth: 6.8,
      yaw,
      kind: 'opera-stage',
      ref: grp,
    });
  }

  // 构建临街木构遮阳避雨「廊棚骑楼」（江南草市与水乡老街最具辨识度的建筑特征）
  function buildMarketVeranda(wx, wz, yaw, length = 18) {
    const g0 = groundAt(wx, wz);
    if (g0 < 0.7) return;
    const grp = new THREE.Group();
    grp.position.set(wx, g0, wz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const posts = Math.max(3, Math.round(length / 3.6));
    for (let i = 0; i <= posts; i++) {
      const lx = -length * 0.5 + (i / posts) * length;
      beam(grp, [lx, 0, -1.1], [lx, 2.65, -1.1], 0.075, mats.timber ?? mats.wood, 6);
      beam(grp, [lx, 0, 1.1], [lx, 2.25, 1.1], 0.070, mats.timber ?? mats.wood, 6);
    }
    beam(grp, [-length * 0.5, 2.62, -1.1], [length * 0.5, 2.62, -1.1], 0.065, mats.darkWood, 6);
    beam(grp, [-length * 0.5, 2.22, 1.1], [length * 0.5, 2.22, 1.1], 0.065, mats.darkWood, 6);
    const shed = box(grp, [length + 0.8, 0.11, 2.95], [0, 2.45, 0.05], mats.roof);
    shed.rotation.x = 0.18;
    // 廊下长条茶歇木凳与米袋竹篓
    for (let k = -1; k <= 1; k++) {
      box(grp, [2.2, 0.42, 0.38], [k * 4.8, 0.21, 0.85], mats.woodLight);
      addMesh(grp, new THREE.SphereGeometry(0.32, 7, 5), twMats.sack, [k * 4.8 + 1.4, 0.26, -0.65], [0, 0, 0], [1.1, 0.65, 0.9]);
    }
    groundAt.collisionGuard?.registerObstacle({
      x: wx,
      z: wz,
      width: length + 0.6,
      depth: 2.6,
      yaw,
      kind: 'veranda',
      ref: grp,
    });
  }

  // 构建赶集墟市摊位（圆油布市伞 / 竹竿斜布篷 + 扁竹匾果蔬粮米 + 铁匠炉或豆腐石磨）
  function buildFairStall(wx, wz, yaw, seedVal) {
    const g0 = groundAt(wx, wz);
    if (g0 < 0.7) return;
    if (groundAt.collisionGuard?.pointNearRoad(wx, wz, 0.95)) return;
    const grp = new THREE.Group();
    grp.position.set(wx, g0, wz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const awnings = [twMats.awningHemp, twMats.awningIndigo, twMats.awningOchre, twMats.awningCeladon];
    const awMat = awnings[seedVal % awnings.length];
    if (seedVal % 2 === 0) {
      // 竹骨圆油布大市伞 + 地摊双竹匾
      beam(grp, [0, 0, 0], [0.08, 2.48, 0], 0.045, mats.reed, 6);
      addMesh(grp, new THREE.ConeGeometry(1.72, 0.52, 9), awMat, [0.08, 2.42, 0]);
      for (const bx of [-0.62, 0.58]) {
        addMesh(grp, new THREE.CylinderGeometry(0.48, 0.44, 0.10, 9), mats.thatch, [bx, 0.06, 0.35]);
        addMesh(grp, new THREE.SphereGeometry(0.22, 6, 5), bx < 0 ? mats.foliage : twMats.plaqueGold, [bx, 0.16, 0.35], [0, 0, 0], [1.2, 0.45, 1.1]);
      }
    } else {
      // 四竹竿斜支粗布货棚 + 木案台
      for (const px of [-1.05, 1.05]) for (const pz of [-0.55, 0.55]) {
        beam(grp, [px, 0, pz], [px, pz < 0 ? 2.22 : 1.86, pz], 0.04, mats.reed, 5);
      }
      const cloth = box(grp, [2.45, 0.06, 1.55], [0, 2.06, 0], awMat);
      cloth.rotation.x = 0.24;
      box(grp, [2.15, 0.74, 1.05], [0, 0.37, 0], mats.wood);
      if (seedVal % 5 === 1) {
        // 乡集铁匠打铁红炉与铁砧
        box(grp, [0.78, 0.68, 0.68], [1.55, 0.34, 0.15], mats.rock);
        addMesh(grp, new THREE.SphereGeometry(0.24, 6, 5), twMats.ember, [1.55, 0.72, 0.15], [0, 0, 0], [1, 0.45, 1]);
      }
    }
    groundAt.collisionGuard?.registerObstacle({
      x: wx,
      z: wz,
      width: 2.6,
      depth: 1.8,
      yaw,
      kind: 'stall',
      ref: grp,
    });
  }

  const movers = [];
  const placedSites = [];
  const gentryManors = [];

  for (const spec of MARKET_TOWN_SPECS) {
    const { cx, cz, yaw, specialty, seed } = spec;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const toWorld = (lx, lz) => [
      cx + lx * cosY + lz * sinY,
      cz - lx * sinY + lz * cosY,
    ];

    // 1. 蜿蜒曲折的「丁字青石老街 + 乡野黄沙支巷」（绝非死板正交网格，富有自然聚落生长肌理！）
    const mainStreetLocal = MARKET_STREET;
    const branchStreetLocal = [
      [0, 0], [1.8, 16], [-1.5, 32], [2.2, 46],
    ];
    const backLaneLocal = [
      [-32, -22], [-8, -20], [18, -23], [36, -19],
    ];
    addTownshipRoad(mainStreetLocal.map(([u, v]) => toWorld(u, v)), 8.72, 'flagstone');
    addTownshipRoad(branchStreetLocal.map(([u, v]) => toWorld(u, v)), 3.6, 'gravel');
    addTownshipRoad(backLaneLocal.map(([u, v]) => toWorld(u, v)), 2.6, 'dirt');

    // 2. 镇西头木石牌坊 + 镇东头施茶路亭（移至老街北侧空地，绝不侵占老街路面！）+ 核心墟集广场万年台古戏台
    const [archX, archZ] = toWorld(-47, -3.5);
    buildTownArchway(archX, archZ, yaw + Math.PI * 0.5);

    const [pavX, pavZ] = toWorld(49, -11.5);
    try { pavilion(townsRoot, pavX, pavZ, 0.92, mats, colliders, groundAt); } catch {}

    const [stageX, stageZ] = toWorld(-11, 16.5);
    buildVillageOperaStage(stageX, stageZ, yaw);

    // 3. 临街廊棚与地方特色工坊（晒鱼鲞架 / 蓝染晒布架 / 车马拴马桩草料场）
    const [verX, verZ] = toWorld(14, -8.14);
    buildMarketVeranda(verX, verZ, yaw, 16.5);

    if (specialty === 'dyehouse') {
      const [dx, dz] = toWorld(-28, 15);
      const dg = groundAt(dx, dz);
      for (let r = 0; r < 3; r++) {
        const [rx0, rz0] = toWorld(-30.5, 12 + r * 2.8);
        const [rx1, rz1] = toWorld(-25.5, 12 + r * 2.8);
        beam(staticGroup, [rx0, dg, rz0], [rx0, dg + 2.95, rz0], 0.05, mats.timber ?? mats.wood, 5);
        beam(staticGroup, [rx1, dg, rz1], [rx1, dg + 2.95, rz1], 0.05, mats.timber ?? mats.wood, 5);
        beam(staticGroup, [rx0, dg + 2.88, rz0], [rx1, dg + 2.88, rz1], 0.04, mats.reed, 5);
        const [mx, mz] = toWorld(-28, 12 + r * 2.8);
        const cloth = box(staticGroup, [3.8, 2.05, 0.04], [mx, dg + 1.82, mz], r % 2 === 0 ? twMats.awningIndigo : twMats.awningCeladon);
        cloth.rotation.y = yaw;
      }
    } else if (specialty === 'fishdry') {
      const [fx, fz] = toWorld(-28, 15);
      const fg = groundAt(fx, fz);
      for (let r = 0; r < 3; r++) {
        const [rx0, rz0] = toWorld(-31, 12 + r * 2.6);
        const [rx1, rz1] = toWorld(-25, 12 + r * 2.6);
        beam(staticGroup, [rx0, fg, rz0], [rx0, fg + 2.25, rz0], 0.05, mats.reed, 5);
        beam(staticGroup, [rx1, fg, rz1], [rx1, fg + 2.25, rz1], 0.05, mats.reed, 5);
        beam(staticGroup, [rx0, fg + 2.18, rz0], [rx1, fg + 2.18, rz1], 0.04, mats.reed, 5);
        const [mx, mz] = toWorld(-28, 12 + r * 2.6);
        addMesh(staticGroup, new THREE.CylinderGeometry(0.85, 0.85, 0.08, 9), mats.thatch, [mx, fg + 0.85, mz]);
      }
    } else if (specialty === 'caravan') {
      // 拴马石桩与高堆草料垛
      for (let p = 0; p < 4; p++) {
        const [tx, tz] = toWorld(-29 + p * 2.6, 13);
        const tg = groundAt(tx, tz);
        box(staticGroup, [0.24, 1.35, 0.24], [tx, tg + 0.68, tz], mats.rock);
      }
    }

    // 4. 墟场与丁字街口 8 座五彩乡集货摊 + 赶集摊主看客
    const fairOffsets = [
      [-14, 7.2, 0], [-7.5, 7.6, 1], [-15, 24.5, 0], [-6.5, 24.2, 1],
      [6.5, 6.2, 2], [6.8, 15.5, 3], [-21, -5.8, 2], [26, 5.8, 0],
    ];
    fairOffsets.forEach(([fu, fv, rotIdx], fIdx) => {
      const [fx, fz] = toWorld(fu, fv);
      const fyaw = yaw + rotIdx * Math.PI * 0.5;
      if (groundAt.collisionGuard?.pointNearRoad(fx, fz, 0.95)) return;
      buildFairStall(fx, fz, fyaw, seed + fIdx * 3);
      const fg = groundAt(fx, fz);
      if (fg > 0.75) {
        const villager = buildSongFigure({
          role: fIdx % 4 === 0 ? 'scholar' : (fIdx % 4 === 3 ? 'traveler' : 'vendor'),
          carrying: fIdx % 4 === 3,
          hat: fIdx % 2 === 0,
          scale: 1.02,
          seed: seed + 40 + fIdx * 11,
        });
        villager.position.set(fx + Math.cos(fyaw) * 1.15, fg, fz - Math.sin(fyaw) * 1.15);
        villager.rotation.y = fyaw + Math.PI;
        townsRoot.add(villager);
      }
    });

    // 5. 沿丁字老街与外围村巷错落布置约 20 栋瓦舍商铺与农家大院茅舍（城乡交融：核心街口瓦肆小楼 + 外围宽敞篱落茅草农院！）
    const housePlots = [
      // 主街北侧商铺与人家（紧凑街院）
      [-38, -11.5, 0, 0.94, 0, 0.62, true],
      [-27, -10.8, 0.06, 0.96, 3, 0.58, true],
      [-15, -9.8, -0.05, 0.92, 9, 0.60, false],
      [-3, -10.5, 0.04, 0.98, 3, 0.55, true],
      [27, -9.8, -0.06, 0.94, 4, 0.62, true],
      [39, -9.2, 0.08, 0.90, 1, 0.85, false],
      // 主街南侧商铺与人家
      [-39, 8.55, Math.PI - 0.06, 0.92, 2, 0.85, false],
      [-27, 9.33, Math.PI + 0.05, 0.95, 0, 0.65, true],
      [15, 8.8, Math.PI - 0.04, 0.96, 3, 0.58, true],
      [27, 9.2, Math.PI + 0.06, 0.92, 9, 0.65, false],
      [39, 10.5, Math.PI - 0.08, 0.90, 6, 0.95, false],
      // 南支街两侧酒肆、米铺、豆腐坊与竹篱茅舍大院
      [9.8, 21, -Math.PI * 0.5 + 0.05, 0.94, 0, 0.68, true],
      [9.5, 33, -Math.PI * 0.5 - 0.06, 0.92, 5, 1.0, false],
      [10.2, 44, -Math.PI * 0.5 + 0.08, 0.88, 1, 1.05, false],
      [-9.8, 33, Math.PI * 0.5 - 0.05, 0.92, 7, 1.0, false],
      [-10.4, 44, Math.PI * 0.5 + 0.07, 0.90, 2, 1.05, false],
      // 后巷外环宽敞农家大院（展示树枝柴篱、青竹篱笆与泥巴矮墙大院！）
      [-36, -30, 0.12, 0.96, 1, 1.12, false],
      [-16, -31, -0.09, 0.94, 8, 1.12, false],
      [6, -31, 0.08, 0.96, 5, 1.10, false],
      [28, -30, -0.11, 0.92, 2, 1.12, false],
    ];

    let builtCount = 0;
    housePlots.forEach(([hu, hv, localAng, sz, variant, yardScale, hasFlag], hIdx) => {
      const [hx, hz] = toWorld(hu, hv);
      const hAng = yaw + localAng;
      if (groundAt.collisionGuard?.obbOverlapsRoad(hx, hz, 2.72 * sz, 2.22 * sz, hAng, 0.25)) return;
      if (groundAt.obbOverlapsPaddy?.(hx, hz, 2.65 * sz, 2.15 * sz, hAng, 0.85)) return;
      try {
        const skipYard = (variant === 3 && yardScale < 0.6) || Boolean(groundAt.obbOverlapsPaddy?.(hx, hz, 5.2 * sz * Math.max(0.75, yardScale), 4.8 * sz * Math.max(0.75, yardScale), hAng, 0.5));
        const rec = house(townsRoot, hx, hz, sz, mats, colliders, groundAt, hAng, 1.1, variant, {
          courtyardScale: yardScale,
          skipCourtyard: skipYard,
        });
        buildings.push(rec);
        builtCount++;
        if (hasFlag) {
          const lm = getSongCityLandmarkMaterials();
          const fx = Math.sin(hAng), fz = Math.cos(hAng);
          const rx = Math.cos(hAng), rz = -Math.sin(hAng);
          const px = hx + fx * 2.2 * sz + rx * 2.1 * sz;
          const pz = hz + fz * 2.2 * sz + rz * 2.1 * sz;
          const py = groundAt(px, pz);
          beam(staticGroup, [px, py, pz], [px, py + 5.3, pz], 0.055, mats.timber ?? mats.wood, 5);
          beam(staticGroup, [px, py + 5.0, pz], [px + fx * 1.25, py + 5.0, pz + fz * 1.25], 0.035, mats.darkWood, 5);
          const bannerMat = lm.bannerShopSet[(seed + hIdx) % lm.bannerShopSet.length];
          const banner = box(
            staticGroup,
            [0.86, 1.38, 0.05],
            [px + fx * 0.68, py + 4.24, pz + fz * 0.68],
            bannerMat,
          );
          banner.rotation.y = hAng + Math.PI * 0.5;
          // 门头描金字号匾额
          const plaqueMat = lm.plaqueShopSet[(seed + hIdx) % lm.plaqueShopSet.length];
          const plqY = groundAt(hx, hz) + 2.38 * sz;
          const plaque = box(
            staticGroup,
            [1.36 * sz, 0.36 * sz, 0.09],
            [hx + fx * 1.88 * sz, plqY, hz + fz * 1.88 * sz],
            plaqueMat,
          );
          plaque.rotation.y = hAng;
        }
      } catch {
        // 个别边缘点若遇坡度超限则安全跳过
      }
    });

    // 5b. 乡镇丁字街口二层茶楼/绸缎庄与三层「彩楼欢门」镇头大酒楼（五镇各有错落高楼！）
    for (const [mu, mv, mAng, mStories, mw, md, matou, mSeed] of [
      [6.8, -10.8, 0, 3, 6.8, 5.6, false, 11],
      [17.2, -10.4, 0, 2, 6.2, 5.2, true, 23],
      [-17.2, 8.6, Math.PI, 2, 6.2, 5.2, true, 37],
      [9.8, 12.2, -Math.PI * 0.5, 2, 6.0, 5.0, false, 53],
    ]) {
      const [mx, mz] = toWorld(mu, mv);
      if (groundAt.obbOverlapsPaddy?.(mx, mz, mw * 0.52, md * 0.52, yaw + mAng, 0.9)) continue;
      const built = buildSongMultiStoryShop({
        parent: staticGroup,
        x: mx,
        z: mz,
        yaw: yaw + mAng,
        stories: mStories,
        width: mw,
        depth: md,
        hasMatouWall: matou,
        hasHuanmen: mStories >= 3,
        hasBanner: true,
        mats,
        groundAt,
        colliders,
        builders: { roof },
        seed: seed + mSeed,
      });
      if (built) builtCount++;
    }

    // 5c. 每座乡镇外围宽敞平地坐落一座三进马头墙「乡绅耕读大户庄院」（严格坐北朝南 yaw=0！配抱鼓石、栓马桩、丰稔义仓粮楼与月洞门荷花池！）
    for (const [gu, gv] of [
      [-42.0, -28.0],
      [42.0, -28.0],
      [29.5, 29.0],
      [-31.0, 32.0],
    ]) {
      const [gx, gz] = toWorld(gu, gv);
      const manor = buildSongGentryManor({
        parent: staticGroup,
        x: gx,
        z: gz,
        yaw: 0,
        scale: 0.80,
        style: 'townSquire',
        mats,
        groundAt,
        colliders,
        builders: { roof },
        seed: seed + 71,
      });
      if (manor) {
        gentryManors.push(manor);
        builtCount++;
        break;
      }
    }

    // 6. 镇头古松与修竹林掩映
    for (const [bu, bv, bs] of [[-44, 14, 17], [44, -18, 29], [-24, 38, 43]]) {
      const [bx, bz] = toWorld(bu, bv);
      addSongBambooClump(townsRoot, bx, bz, seed + bs, mats, groundAt, detailScale * 0.85);
    }
    if (pine && branches) {
      for (const [pu, pv, ps] of [[-48, -11, 1.32], [46, 15, 1.25], [-19, 24, 1.18]]) {
        const [px, pz] = toWorld(pu, pv);
        const py = groundAt(px, pz);
        if (py > 1.0) pine(townsRoot, px, py - 0.06, pz, ps, mats, branches);
      }
    }

    // 7. 乡镇赶集动态挑担村民与往来行人（每镇 6 人沿老街与支街穿梭，严格经碰撞守卫消解穿屋路径）
    const walkRoutes = [
      mainStreetLocal.map(([u, v]) => toWorld(u, v + 0.8)),
      branchStreetLocal.map(([u, v]) => toWorld(u - 0.8, v)),
    ];
    walkRoutes.forEach((rawPts, rIdx) => {
      const pts = groundAt.collisionGuard
        ? groundAt.collisionGuard.sanitizeWalkerPolyline(rawPts, groundAt, {
            clearance: 0.65,
            minGround: 0.7,
          })
        : rawPts;
      if (!pts || pts.length < 2) return;
      const segs = [];
      let totalLen = 0;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.1) continue;
        segs.push({ a, b, start: totalLen, len: l });
        totalLen += l;
      }
      if (!segs.length) return;
      const nActors = rIdx === 0 ? 4 : 2;
      for (let m = 0; m < nActors; m++) {
        const isPatrol = rIdx === 0 && m === nActors - 1;
        const w = buildAnimatedSongWalker({
          role: isPatrol ? 'bailiff' : 'villager',
          carrying: !isPatrol && ((m + rIdx) % 2 === 0),
          hat: !isPatrol && ((m + seed) % 3 !== 0),
          scale: 1.04,
          seed: seed * 3 + rIdx * 19 + m * 7,
        });
        townsRoot.add(w.group);
        movers.push({
          group: w.group,
          legs: w.legs,
          arms: w.arms,
          segs,
          totalLen,
          speed: 0.58 + (hash(seed, m) * 0.16),
          progress: (m / nActors) * totalLen * 2,
          walkDist: m * 1.9,
        });
      }
    });

    placedSites.push({
      kind: 'township',
      scrollX: Math.round(worldToScrollX(cx)),
      x: cx,
      z: cz,
      houses: builtCount,
      name: spec.name,
    });
  }

  // 一次性将五座北宋乡镇所有牌坊、戏台、廊棚、墟摊、酒旗合并，极度节省 Draw Calls！
  consolidate(staticGroup);

  function update(dt) {
    if (!(dt > 0)) return;
    for (const m of movers) {
      const cycle = m.totalLen * 2;
      m.progress = (m.progress + dt * m.speed) % cycle;
      m.walkDist += dt * m.speed;
      const forward = m.progress <= m.totalLen;
      const d = forward ? m.progress : (cycle - m.progress);
      let seg = m.segs[0];
      for (const s of m.segs) {
        if (d >= s.start && d <= s.start + s.len) { seg = s; break; }
      }
      const t = seg.len > 0 ? clamp((d - seg.start) / seg.len, 0, 1) : 0;
      const px = THREE.MathUtils.lerp(seg.a[0], seg.b[0], t);
      const pz = THREE.MathUtils.lerp(seg.a[1], seg.b[1], t);
      const dirSign = forward ? 1 : -1;
      const heading = Math.atan2((seg.b[0] - seg.a[0]) * dirSign, (seg.b[1] - seg.a[1]) * dirSign);
      const gy = Math.max(0.65, groundAt(px, pz));
      m.group.position.set(px, gy + 0.03, pz);
      m.group.rotation.y = heading;

      const stride = Math.sin(m.walkDist * 2.45) * 0.25;
      if (m.legs) {
        m.legs[0].rotation.x = stride;
        m.legs[1].rotation.x = -stride;
      }
      if (m.arms) {
        m.arms[0].rotation.x = -stride * 0.5;
        m.arms[1].rotation.x = stride * 0.5;
      }
    }
  }

  return {
    root: townsRoot,
    staticGroup,
    gentryManors,
    dynamicExclusions: movers.map(m => m.group),
    update,
    placedSites,
  };
}

