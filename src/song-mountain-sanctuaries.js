import * as THREE from 'three/webgpu';
import { PLANK_TOP, PLANK_BOTTOM, trestleBrace, trestleSlab } from './world/trail-deck.js';
import { scrollBands } from './world/scroll-bands.js';
import { plaqueGlyphs } from './plaque.js';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
import { addSongBambooClump } from './plains-and-basins.js';
import {
  getSongArchKitMaterials,
  addSongGuardianLionPair,
  addSongDrumStonePair,
  buildAncientGnarledGinkgo,
  buildSanctuaryAncientTree,
  buildSongCurvedOctagonalPagoda,
  addMullionedWindowOrDoor,
  addCraggyCliffBoulders,
  buildSongSteppedApproach,
  registerWalkableRamp,
  registerWalkablePlatform,
  finalizeWalkableArchitectureSurfaces,
} from './song-architecture-kit.js';
import { createVolumetricSmokePlumeSprite } from './tsl/vfx-world-node.js';
import { getGlobalWindState } from './wind-field.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
} from './song-city-wall-kit.js';
import {
  addOpenCarvedDoors,
  furnishTempleBuddhaHall,
  furnishDaoistSanqingHall,
  furnishTianwangOrLingguanHall,
  furnishRearSanctumHall,
} from './song-interiors.js';
import { pushLocalObbCollider } from './landmarks/song-landmark-materials.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const REST_PAVILION_ROOF = 4.35;

// 旋转后的亭顶会在世界空间生成轴对齐碰撞盒。按实檐投影与整段路宽验空，
// 避免只测路点或亭心时，栈道转角擦过屋檐碰撞盒的角部。
export function restPavilionClearsTrail(x, z, yaw, samples, width) {
  const half = REST_PAVILION_ROOF * .5 * (Math.abs(Math.sin(yaw)) + Math.abs(Math.cos(yaw)));
  const margin = width * .5 + .18;
  for (let i = 1; i < samples.length; ++i) {
    const a = samples[i - 1], b = samples[i];
    const dx = b[0] - a[0], dz = b[2] - a[2];
    if (Math.abs(x - (a[0] + b[0]) / 2) > half + margin + Math.abs(dx) / 2 ||
        Math.abs(z - (a[2] + b[2]) / 2) > half + margin + Math.abs(dz) / 2) continue;
    const perpendicular = Math.abs((x - a[0]) * dz - (z - a[2]) * dx);
    if (perpendicular <= half * (Math.abs(dx) + Math.abs(dz)) + margin * Math.hypot(dx, dz)) return false;
  }
  return true;
}

// 与 ribbon() 共用前后节点差分切线，让折弯处共用同一断面，分别测两边坡脚。
export function addMountainTrailSupports(parent, chain, width, groundAt, materials, { box, beam, colliders }) {
  const half = width * .5 + .12;
  const sections = chain.map(([x, y, z], i) => {
    const prev = chain[Math.max(0, i - 1)], next = chain[Math.min(chain.length - 1, i + 1)];
    const dx = next[0] - prev[0], dz = next[2] - prev[2];
    const len = Math.hypot(dx, dz) || 1;
    return section(x, y, z, dz / len, -dx / len);
  });

  function section(x, y, z, nx, nz) {
    const left = groundAt(x - half * nx, z - half * nz);
    const right = groundAt(x + half * nx, z + half * nz);
    const center = groundAt(x, z);
    return { x, y, z, nx, nz, left, right, center, drop: y - Math.min(left, right, center) };
  }

  function midpoint(a, b) {
    return section((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2,
      (a.nx + b.nx) / 2, (a.nz + b.nz) / 2);
  }

  const point = (p, offset, y) => [p.x + p.nx * offset, y, p.z + p.nz * offset];
  const timber = [], masonry = [];
  const at = (a, b, t) => [
    a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
  ];

  // 每条山道仅按木、石两种材质汇总，避免每块板单独绘制。
  function emit(quads, material, name) {
    if (!quads.length) return;
    const pos = [], uv = [], indices = [];
    for (const [a, b, c, d] of quads) {
      const i = pos.length / 3;
      const u = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 3;
      const v = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / 3;
      pos.push(...a, ...b, ...c, ...d);
      uv.push(0, 0, u, 0, u, v, 0, v);
      indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  function profile(p, wood) {
    const y = p.y + (wood ? PLANK_TOP : -.018);
    const floor = g => wood ? p.y + PLANK_BOTTOM : Math.min(p.y - .36, g - .48, p.center - .40);
    return {
      l: point(p, -half, y), r: point(p, half, y),
      lb: point(p, -half, floor(p.left)), rb: point(p, half, floor(p.right)),
    };
  }

  function bed(a, b, wood, capA, capB) {
    const q = wood ? timber : masonry;
    const p0 = profile(a, wood), p1 = profile(b, wood);
    q.push([p0.l, p0.lb, p1.lb, p1.l], [p0.r, p1.r, p1.rb, p0.rb]);
    if (capA) q.push([p0.l, p0.r, p0.rb, p0.lb]);
    if (capB) q.push([p1.l, p1.lb, p1.rb, p1.r]);
    if (!wood) {
      q.push([p0.l, p1.l, p1.r, p0.r]);
      return;
    }
    q.push([p0.lb, p0.rb, p1.rb, p1.lb]);
    const count = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .42));
    for (let i = 0; i < count; ++i) {
      const t0 = i / count, t1 = (i + .965) / count;
      q.push([at(p0.r, p1.r, t0), at(p0.l, p1.l, t0), at(p0.l, p1.l, t1), at(p0.r, p1.r, t1)]);
    }
  }

  function brace(a, b, r, material) {
    beam(parent, a, b, r, material, 4);
    colliders?.push(trestleBrace(a, b, r));
  }

  // 相邻跨共用一道穿梁和柱脚。量柱位的实际落差，靠山一侧可直接搁在岩面上。
  function pier(p) {
    if (p.feet) return p.feet;
    const yaw = Math.atan2(-p.nz, p.nx);
    const sill = box(parent, [width + .45, .22, .29], [p.x, p.y - .284, p.z], materials.cypressDark);
    sill.rotation.y = yaw;
    colliders?.push({ type: 'obb', tag: 'trestle-frame', cx: p.x, cz: p.z,
      hx: half + .225, hz: .145, yaw, minY: p.y - .394, maxY: p.y - .174 });
    p.feet = [-1, 1].map(sign => {
      const top = point(p, sign * (half - .24), p.y - .25);
      const [x, , z] = top, g = groundAt(x, z);
      const bottom = Math.min(g, groundAt(x + .18, z), groundAt(x - .18, z),
        groundAt(x, z + .18), groundAt(x, z - .18)) - .31;
      const foot = Math.min(g + .27, bottom + .75, top[1]);
      if (top[1] <= bottom) return null;
      const block = box(parent, [.51, foot - bottom, .51], [x, (foot + bottom) * .5, z], materials.stoneBase);
      block.rotation.y = yaw;
      if (top[1] <= foot + .025) return null;
      const h = top[1] - foot;
      const post = box(parent, [.235, h + .06, .235], [x, (foot + top[1]) * .5, z], materials.cypressDark);
      post.rotation.y = yaw;
      colliders?.push({ type: 'obb', tag: 'trestle-frame', cx: x, cz: z, hx: .12, hz: .12, yaw, minY: bottom, maxY: top[1] });
      return { top, h };
    });
    // 只有临空侧有立柱时，增设一道斜撑回接靠山端。
    const lone = p.feet[0] && p.feet[1] ? null : p.feet[0] || p.feet[1];
    if (lone && lone.h > 1.8) {
      const [x, y, z] = lone.top;
      brace([x, y - Math.min(lone.h * .86, width), z],
        point(p, (p.feet[0] ? 1 : -1) * width * .32, y), .096, materials.cedarWarm);
    }
    return p.feet;
  }

  function trestle(a, b) {
    const left = pier(a), right = pier(b);
    for (let side = 0; side < 2; ++side) {
      const from = left[side], to = right[side];
      if (!from && !to) continue;
      const tall = !to || (from && from.h > to.h) ? from : to;
      const next = tall === from ? b : a;
      const shoulder = point(next, (side ? 1 : -1) * (half - .24), next.y - .25);
      if (tall.h < .57) continue;
      const [x, y, z] = tall.top;
      // 矮栈道用短托木，高栈道增设下层横枋和反向斜撑。
      const end = at(tall.top, shoulder, tall.h < 1.6 ? .47 : 1);
      brace([x, y - Math.min(tall.h * .9, 3.4), z], end, .106, materials.cedarWarm);
      if (from && to && Math.min(from.h, to.h) > 5) {
        const tie = -Math.min(from.h, to.h) * .62;
        const p = [from.top[0], from.top[1] + tie, from.top[2]];
        const q = [to.top[0], to.top[1] + tie, to.top[2]];
        brace(p, q, .11, materials.cypressDark);
        brace(tall === from ? q : p, [x, y - 2.45, z], .095, materials.cedarWarm);
      }
    }
  }

  const spans = [];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1], b = sections[i];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const mid = midpoint(a, b);
    const depth = Math.max(a.drop, mid.drop, b.drop);
    spans.push({ a, b, mid, length, wood: depth > 1.75 });
  }
  for (let i = 0; i < spans.length; i++) {
    const { a, b, mid, length, wood } = spans[i];
    if (length < .01) continue;
    const capA = spans[i - 1]?.wood !== wood, capB = spans[i + 1]?.wood !== wood;
    if (wood) {
      bed(a, b, true, capA, capB);
      colliders?.push(trestleSlab(a, b, half, length));
      if (length > 3.5 || (mid.drop > 1.75 && Math.max(a.drop, b.drop) < .9)) {
        trestle(a, mid);
        trestle(mid, b);
      } else trestle(a, b);
    } else {
      bed(a, mid, false, capA, false);
      bed(mid, b, false, false, capB);
    }

    // 步行和相机采样架空路面；静态几何合并前统一锁定世界变换。
    if (wood || Math.max(a.y - a.center, mid.y - mid.center, b.y - b.center) > .32) {
      const frame = new THREE.Group();
      frame.position.set(a.x, 0, a.z);
      frame.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      parent.add(frame);
      registerWalkableRamp(frame, {
        width: width - .22, zStart: 0, zEnd: length,
        yStart: a.y, yEnd: b.y, stepPad: wood ? PLANK_TOP : .04, suspended: wood,
      });
    }
  }
  emit(masonry, materials.stoneBase, 'mountain-trail-stone-bed');
  emit(timber, materials.cedarWarm, 'mountain-trail-timber-deck');
  return spans;
}

// ============================================================================
// 群山深处：六座依山三进叠院古刹禅寺（九脊歇山大殿 + 八角飞檐舍利塔 + 虬枝古银杏 + 贴地青石香道）
//           六座云霞玄门道宫（三洞雕花牌坊 + 重檐三清阁 + 汉白玉八卦丹墀 + 悬岩望云亭）
//           五处幽谷山村与六处绝壁松风揽胜台
// ============================================================================
export const MOUNTAIN_TEMPLE_SPECS = Object.freeze([
  { id: 'lingyan-temple', name: '灵岩古刹', x: -222, z: -218, yaw: 0, hanging: false },
  { id: 'yunlin-waterfall-temple', name: '云林观瀑禅寺', x: 575, z: -245, yaw: 0, hanging: false },
  { id: 'hanshan-temple', name: '寒山钟声寺', x: 1785, z: -455, yaw: 0, hanging: false },
  { id: 'xiling-temple', name: '西岭栖禅古寺', x: -2860, z: -565, yaw: 0, hanging: false },
  { id: 'tiantai-temple', name: '天台宝华禅院', x: 4620, z: -495, yaw: 0, hanging: false },
  { id: 'beiyue-hanging-temple', name: '北岳悬空古寺', x: -1865, z: -1135, yaw: 0, hanging: true },
]);

export const MOUNTAIN_ABBEY_SPECS = Object.freeze([
  { id: 'qingcheng-abbey', name: '青城玄真道宫', x: -642, z: -322, yaw: 0 },
  { id: 'zixia-abbey', name: '太虚紫霞观', x: -1490, z: -445, yaw: 0 },
  { id: 'xuanzhen-abbey', name: '云台玉清宫', x: 1555, z: -415, yaw: 0 },
  { id: 'qixia-abbey', name: '南山栖霞道院', x: -2805, z: 965, yaw: 0 },
  { id: 'penglai-abbey', name: '沧海蓬莱仙观', x: 4790, z: -520, yaw: 0 },
  { id: 'yunshuo-beiji-abbey', name: '云朔北极道宫', x: -2640, z: -1860, yaw: 0 },
]);

export const ALPINE_VILLAGE_SPECS = Object.freeze([
  {
    id: 'songfeng-hamlet',
    name: '松风山坞',
    cx: -1572,
    cz: -392,
    yaw: 0.08,
    offsets: [[-14, -8, 0.90, 0.12], [-3, -10, 0.94, -0.06], [10, -7, 0.88, -0.15], [-9, 7, 0.92, 0.05], [7, 8, 0.86, -0.10]],
  },
  {
    id: 'qiyun-hamlet',
    name: '栖云山村',
    cx: 1638,
    cz: -365,
    yaw: -0.06,
    offsets: [[-15, -7, 0.92, 0.10], [-2, -9, 0.96, -0.04], [11, -6, 0.88, -0.14], [-8, 8, 0.90, 0.08], [8, 9, 0.88, -0.08]],
  },
  {
    id: 'yanlan-hamlet',
    name: '烟岚山寨',
    cx: -5020,
    cz: -485,
    yaw: 0.05,
    offsets: [[-15, -8, 0.92, 0.08], [-2, -9, 0.94, -0.05], [12, -7, 0.90, -0.12], [-8, 8, 0.88, 0.06], [8, 8, 0.90, -0.09]],
  },
  {
    id: 'cuiwei-hamlet',
    name: '翠微幽居',
    cx: 650,
    cz: -468,
    yaw: 0.04,
    offsets: [[-12, -5, 0.88, 0.08], [0, -6, 0.90, -0.05], [12, -4, 0.86, -0.12], [-4, 6, 0.86, 0.04]],
  },
  {
    id: 'biyun-tea-hamlet',
    name: '碧云茶坞',
    cx: -890,
    cz: -375,
    yaw: 0.10,
    offsets: [[-13, -6, 0.90, 0.09], [0, -8, 0.92, -0.04], [12, -5, 0.88, -0.12], [-6, 7, 0.88, 0.06]],
  },
]);

export const SCENIC_OVERLOOK_SPECS = Object.freeze([
  { id: 'yunmen-gorge-overlook', name: '云门观澜台', x: -3445, z: -435, yaw: -Math.PI * 0.5 },
  { id: 'mainpeak-cloud-overlook', name: '主峰揽胜阁', x: -268, z: -178, yaw: 0.12 },
  { id: 'waterfall-echo-overlook', name: '听泉观瀑台', x: 552, z: -198, yaw: -0.24 },
  { id: 'south-gorge-overlook', name: '千峰吞江台', x: -2095, z: 695, yaw: Math.PI },
  { id: 'west-pass-overlook', name: '西塞望江亭', x: -6390, z: -435, yaw: 0.08 },
  { id: 'east-bay-overlook', name: '归帆揽翠台', x: 7195, z: -455, yaw: -0.08 },
]);

export function createSongMountainSanctuaries({
  root: worldRoot,
  mats,
  groundAt,
  colliders,
  buildings,
  roads,
  branches,
  detailScale = 1,
  builders: { house, ribbon, box, beam, roof, pine, consolidate },
}) {
  const root = new THREE.Group();
  root.name = 'song-mountain-sanctuaries';
  worldRoot.add(root);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'mountain-sanctuaries-static';
  root.add(staticGroup);

  const km = getSongArchKitMaterials();
  const wallKitMats = getSongCityWallMaterials();
  const placedSites = [];
  const placedFigures = [];
  const temples = [];
  const abbeys = [];
  const alpineVillages = [];
  const overlooks = [];
  const incenseWisps = [];
  const pilgrimWalkers = [];

  const sanctuaryMats = {
    slateTile: km.greyTile,
    templeAmberTile: km.amberGlazeTile,
    celadonTile: km.glazedCeladon,
    templeOchreWall: km.palaceOchre,
    plasterWall: km.whitePlaster,
    stoneBase: km.bluestone,
    stoneDark: km.ashlarDark,
    stoneLight: km.marbleLight,
    marbleWarm: km.marbleWarm,
    cypressDark: km.cypressDark,
    cedarWarm: km.cedarWarm,
    vermilion: km.vermilion,
    bronze: km.bronzePatina,
    goldPlaque: km.goldTrim,
    lanternGlow: km.xuanPaperGlow,
    incenseSmoke: new THREE.MeshBasicMaterial({
      color: 0xe7efe9,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  };
  sanctuaryMats.incenseSmoke.userData.noCastShadow = true;

  const addMesh = (parent, geom, mat, pos, rot = null, scl = null) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = !mat.userData?.noCastShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  function sampleFootprint(cx, cz, w, d, angle = 0) {
    let min = Infinity, max = -Infinity;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (let rz = -1; rz <= 1; rz++) {
      for (let rx = -1; rx <= 1; rx++) {
        const lx = rx * w * 0.5, lz = rz * d * 0.5;
        const px = cx + lx * c + lz * s;
        const pz = cz - lx * s + lz * c;
        const gy = groundAt(px, pz);
        if (gy < min) min = gy;
        if (gy > max) max = gy;
      }
    }
    return { min, max, delta: max - min };
  }

  function findBestMountainSpot(targetX, targetZ, w, d, angle = 0, searchR = 28, maxDelta = 6.5, minElev = 15.5) {
    let best = null;
    const step = 3.5;
    for (let dz = -searchR; dz <= searchR; dz += step) {
      for (let dx = -searchR; dx <= searchR; dx += step) {
        const px = targetX + dx, pz = targetZ + dz;
        if (groundAt.isNearWaterfall?.(px, pz, 14)) continue;
        const fp = sampleFootprint(px, pz, w, d, angle);
        if (fp.min < minElev || fp.delta > maxDelta) continue;
        const score = Math.hypot(dx, dz) * 0.36 + fp.delta * 3.2;
        if (!best || score < best.score) {
          best = { x: px, z: pz, min: fp.min, max: fp.max, delta: fp.delta, score };
        }
      }
    }
    if (!best) {
      for (let dz = -48; dz <= 48; dz += 4) {
        for (let dx = -48; dx <= 48; dx += 4) {
          const px = targetX + dx, pz = targetZ + dz;
          if (groundAt.isNearWaterfall?.(px, pz, 14)) continue;
          const cg = groundAt(px, pz);
          if (cg < minElev) continue;
          const fp = sampleFootprint(px, pz, w * 0.72, d * 0.72, angle);
          if (fp.min < minElev - 3.5) continue;
          const score = Math.hypot(dx, dz) * 0.4 + fp.delta * 2.0;
          if (!best || score < best.score) {
            best = { x: px, z: pz, min: Math.min(fp.min, cg), max: Math.max(fp.max, cg), delta: fp.delta, score };
          }
        }
      }
    }
    return best;
  }

  // 宋式青石寻杖勾栏（望柱 + 寻杖 + 华板束腰，令台基边缘精致通透）
  function addStoneBalustradeRun(parent, p0, p1, yBase, postSpacing = 2.8) {
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.8) return;
    const yaw = Math.atan2(dx, dz);
    const midX = (p0[0] + p1[0]) * 0.5;
    const midZ = (p0[1] + p1[1]) * 0.5;

    // 底部地栿石 + 雕花栏板 + 顶部寻杖扶手
    addMesh(parent, new THREE.BoxGeometry(0.24, 0.16, len), sanctuaryMats.stoneBase, [midX, yBase + 0.08, midZ], [0, yaw, 0]);
    addMesh(parent, new THREE.BoxGeometry(0.14, 0.44, len - 0.12), sanctuaryMats.marbleWarm, [midX, yBase + 0.42, midZ], [0, yaw, 0]);
    addMesh(parent, new THREE.BoxGeometry(0.20, 0.11, len + 0.08), sanctuaryMats.stoneLight, [midX, yBase + 0.78, midZ], [0, yaw, 0]);

    const count = Math.max(1, Math.round(len / postSpacing));
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const px = THREE.MathUtils.lerp(p0[0], p1[0], t);
      const pz = THREE.MathUtils.lerp(p0[1], p1[1], t);
      addMesh(parent, new THREE.BoxGeometry(0.24, 0.96, 0.24), sanctuaryMats.stoneLight, [px, yBase + 0.48, pz], [0, yaw, 0]);
      addMesh(parent, new THREE.SphereGeometry(0.125, 7, 6), sanctuaryMats.stoneLight, [px, yBase + 1.02, pz]);
    }
  }

  // 宋代御题金字匾额纹理缓存（无 DOM 时优雅降级为鎏金匾心）
  const plaqueCache = new Map();
  function getPlaqueMaterial(text) {
    if (!text || typeof document === 'undefined') return sanctuaryMats.goldPlaque;
    if (plaqueCache.has(text)) return plaqueCache.get(text);
    const cvs = document.createElement('canvas');
    cvs.width = 512;
    cvs.height = 144;
    const ctx = cvs.getContext('2d');
    if (!ctx) return sanctuaryMats.goldPlaque;
    const bg = ctx.createLinearGradient(0, 0, 0, 144);
    bg.addColorStop(0, '#1e2c36');
    bg.addColorStop(0.5, '#131d25');
    bg.addColorStop(1, '#1a2730');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = '#d9a944';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 492, 124);
    ctx.strokeStyle = '#9e7226';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, 472, 104);
    ctx.fillStyle = '#f2ca65';
    ctx.font = '700 68px "KaiTi","STKaiti","Noto Serif SC",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 4;
    ctx.fillText(plaqueGlyphs(text).join(''), 256, 76, 446);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: 0.25,
    });
    plaqueCache.set(text, mat);
    return mat;
  }

  // 牌匾（深色木框包边 + 内嵌金字御匾，绝不刺眼）
  function addFramedPlaque(parent, pos, width = 1.9, height = 0.54, rotY = 0, text = '') {
    const g = new THREE.Group();
    g.position.set(pos[0], pos[1], pos[2]);
    if (rotY) g.rotation.y = rotY;
    parent.add(g);
    box(g, [width + 0.18, height + 0.16, 0.10], [0, 0, 0], sanctuaryMats.cypressDark);
    box(g, [width, height, 0.13], [0, 0, 0.02], getPlaqueMaterial(text));
  }

  // 依山三叠青石台基与山石护坡（取代生硬 16m 方盒高台！前低后高随山势自然三级递升，外缘叠石盘松）
  function buildSteppedMountainTerraces(grp, wx, wz, yaw, baseY, {
    hanging = false,
    seed = 1,
    wallColorMat = sanctuaryMats.templeOchreWall,
  }) {
    const cYaw = Math.cos(yaw), sYaw = Math.sin(yaw);
    const toWorld = (lx, lz) => [wx + lx * cYaw + lz * sYaw, wz - lx * sYaw + lz * cYaw];

    // 三进标高（相对于 baseY）：实测每进四角与中点最高山坡标高，动态抬升台基以确保侧厢、配殿、院墙与庭树 0% 被山体斜坡掩埋！
    let yFore = 0;
    let yMid = 0.68;
    let yRear = 1.62;
    let yBack = 2.65;
    const sampleGroundRange = (lxList, lzList) => {
      let minG = Infinity;
      let maxG = -Infinity;
      for (const lx of lxList) {
        for (const lz of lzList) {
          const [px, pz] = toWorld(lx, lz);
          const g = groundAt(px, pz);
          if (g < minG) minG = g;
          if (g > maxG) maxG = g;
        }
      }
      return { minG, maxG };
    };

    if (!hanging) {
      const foreRange = sampleGroundRange([-11.2, -5.5, 0, 5.5, 11.2], [8.0, 11.0, 13.8]);
      const midRange = sampleGroundRange([-14.0, -7.0, 0, 7.0, 14.0], [-3.2, 2.5, 8.0]);
      const rearRange = sampleGroundRange([-14.0, -7.0, 0, 7.0, 14.0], [-15.4, -9.1, -3.0]);
      const backRange = sampleGroundRange([-13.0, -6.5, 0, 6.5, 13.0], [-26.2, -20.6, -15.2]);
      yFore = Math.max(0, foreRange.maxG - baseY + 0.30);
      yMid = Math.max(yFore + 0.68, midRange.maxG - baseY + 0.30);
      yRear = Math.max(yMid + 0.94, rearRange.maxG - baseY + 0.30);
      yBack = Math.max(yRear + 1.05, backRange.maxG - baseY + 0.32);
    }

    if (hanging) {
      // 北岳悬空古寺：上承危崖探石，下托交叉斜撑巨木排架立于万仞山岩！
      box(grp, [25.0, 0.46, 22.0], [0, yMid - 0.22, -2.0], sanctuaryMats.cypressDark);
      box(grp, [24.4, 0.18, 21.4], [0, yMid + 0.06, -2.0], sanctuaryMats.stoneBase);
      for (let ix = -10.5; ix <= 10.51; ix += 3.5) {
        for (const iz of [7.8, 2.2, -4.5]) {
          const [fx, fz] = toWorld(ix, iz);
          const cliffBot = Math.min(-3.8, groundAt(fx, fz) - 1.2 - baseY);
          beam(grp, [ix, cliffBot, iz - 0.6], [ix, yMid - 0.15, iz], 0.16, sanctuaryMats.cypressDark, 7);
          beam(grp, [ix, cliffBot * 0.55, iz - 2.4], [ix, yMid - 0.18, iz + 0.6], 0.13, sanctuaryMats.cedarWarm, 6);
        }
      }
      addCraggyCliffBoulders(grp, 0, yRear + 6.5, -13.5, { count: 9, spreadX: 11.5, spreadZ: 3.2, scale: 3.2, seed: seed + 31 });
      addCraggyCliffBoulders(grp, -11.5, -2.5, -2.0, { count: 5, spreadX: 2.5, spreadZ: 6.5, scale: 2.6, seed: seed + 41 });
      addCraggyCliffBoulders(grp, 11.5, -2.5, -2.0, { count: 5, spreadX: 2.5, spreadZ: 6.5, scale: 2.6, seed: seed + 51 });
    } else {
      // 普通山寺/道宫：逐角实测真实山坡最低标高，以宋制上敛下丰收分条石护崖台基深扎入山体岩层，下缘叠筑斧劈皴奇石群，100% 根除陡坡悬空薄片！
      const sampleMinGround = (lxList, lzList) => sampleGroundRange(lxList, lzList).minG;

      // 1) 前坪（山门外月台 z ∈ [8.0, 13.6], 宽 21.6m）
      const foreMinG = sampleMinGround([-10.8, 0, 10.8], [8.0, 11.0, 13.8]);
      const foreDrop = clamp((baseY + yFore) - foreMinG + 2.6, 2.0, 18.5);
      addBatteredBrickBlock(grp, [21.6, foreDrop, 5.8], [0, yFore - foreDrop * 0.5, 10.85], wallKitMats.northAshlarBrick, { batterRatio: 0.84, uvTileMeters: 2.15 });
      box(grp, [22.0, 0.22, 6.0], [0, yFore - 0.08, 10.85], sanctuaryMats.stoneLight);
      box(grp, [21.2, 0.12, 5.7], [0, yFore + 0.06, 10.85], sanctuaryMats.stoneBase);
      registerWalkablePlatform(grp, { x: 0, z: 10.85, width: 21.6, depth: 5.8, topY: yFore + 0.12 });

      // 2) 中庭（钟鼓丹墀 z ∈ [-3.1, 8.0], 宽 27.6m —— 前沿严控在 z=8.0，绝不探出 z=8.1 牌坊/山门外横切踏道！）
      const midMinG = sampleMinGround([-13.8, 0, 13.8], [-3.2, 2.5, 8.0]);
      const midDrop = clamp(Math.max(foreDrop + 0.75, (baseY + yMid) - midMinG + 2.8), 2.6, 20.5);
      addBatteredBrickBlock(grp, [27.6, midDrop, 11.1], [0, yMid - midDrop * 0.5, 2.45], wallKitMats.northAshlarBrick, { batterRatio: 0.84, uvTileMeters: 2.15 });
      box(grp, [28.0, 0.22, 11.2], [0, yMid - 0.08, 2.40], sanctuaryMats.stoneLight);
      box(grp, [27.2, 0.12, 11.0], [0, yMid + 0.06, 2.45], sanctuaryMats.stoneBase);
      registerWalkablePlatform(grp, { x: 0, z: 2.45, width: 27.2, depth: 11.0, topY: yMid + 0.12 });

      // 3) 后进主殿崇台（大雄宝殿 / 三清宝殿台基 z ∈ [-15.2, -3.0], 宽 28.0m）
      const rearMinG = sampleMinGround([-13.8, 0, 13.8], [-15.2, -9.1, -3.0]);
      const rearDrop = clamp((baseY + yRear) - rearMinG + 2.8, 2.8, 22.0);
      addBatteredBrickBlock(grp, [28.0, rearDrop, 12.2], [0, yRear - rearDrop * 0.5, -9.1], wallKitMats.northAshlarBrick, { batterRatio: 0.84, uvTileMeters: 2.15 });
      box(grp, [28.4, 0.24, 12.5], [0, yRear - 0.08, -9.1], sanctuaryMats.stoneLight);
      box(grp, [27.6, 0.12, 12.0], [0, yRear + 0.06, -9.1], sanctuaryMats.stoneBase);
      registerWalkablePlatform(grp, { x: 0, z: -9.1, width: 27.6, depth: 12.0, topY: yRear + 0.12 });

      // 4) 第三进后阁高台（藏经宝阁 / 玉皇宝阁崇台 z ∈ [-26.2, -15.2], 宽 26.8m，令名山古刹/道宫呈宏大三重大殿叠进！）
      const backMinG = sampleMinGround([-13.0, 0, 13.0], [-26.2, -20.6, -15.2]);
      const backDrop = clamp((baseY + yBack) - backMinG + 2.8, 2.8, 24.0);
      addBatteredBrickBlock(grp, [26.8, backDrop, 11.0], [0, yBack - backDrop * 0.5, -20.7], wallKitMats.northAshlarBrick, { batterRatio: 0.84, uvTileMeters: 2.15 });
      box(grp, [27.2, 0.24, 11.4], [0, yBack - 0.08, -20.7], sanctuaryMats.stoneLight);
      box(grp, [26.4, 0.12, 10.8], [0, yBack + 0.06, -20.7], sanctuaryMats.stoneBase);
      registerWalkablePlatform(grp, { x: 0, z: -20.7, width: 26.4, depth: 10.8, topY: yBack + 0.12 });
      // 后阁台基随山势抬高，双侧石阶以 2.6 米为最短进深，落差大时向前延展。
      for (const sSide of [-1, 1]) {
        buildSongSteppedApproach(grp, {
          x: sSide * 10.2,
          zStart: -15.25,
          yStart: yBack + 0.10,
          zEnd: -12.65,
          yEnd: yRear + 0.10,
          width: 2.8,
          withSpiritWay: false,
          maxSlopeRatio: 0.5,
        });
      }

      // 四周坡脚自然斧劈皴山石簇（高低双层叠护条石护坡脚线，宛若从青绿山岩自然生长而出！）
      addCraggyCliffBoulders(grp, -9.6, yFore - Math.min(foreDrop * 0.62, 4.2), 12.8, { count: 6, spreadX: 3.8, spreadZ: 2.4, scale: 2.25, seed: seed + 3 });
      addCraggyCliffBoulders(grp, 9.6, yFore - Math.min(foreDrop * 0.62, 4.2), 12.8, { count: 6, spreadX: 3.8, spreadZ: 2.4, scale: 2.25, seed: seed + 7 });
      if (foreDrop > 5.0) {
        addCraggyCliffBoulders(grp, 0, yFore - foreDrop * 0.78, 13.4, { count: 7, spreadX: 8.5, spreadZ: 2.6, scale: 2.55, seed: seed + 11 });
      }
      addCraggyCliffBoulders(grp, -14.2, yMid - Math.min(midDrop * 0.55, 4.0), 2.0, { count: 6, spreadX: 2.0, spreadZ: 5.8, scale: 2.25, seed: seed + 13 });
      addCraggyCliffBoulders(grp, 14.2, yMid - Math.min(midDrop * 0.55, 4.0), 2.0, { count: 6, spreadX: 2.0, spreadZ: 5.8, scale: 2.25, seed: seed + 17 });
      addCraggyCliffBoulders(grp, -14.2, yRear - Math.min(rearDrop * 0.52, 3.8), -9.2, { count: 5, spreadX: 2.0, spreadZ: 5.0, scale: 2.15, seed: seed + 23 });
      addCraggyCliffBoulders(grp, 14.2, yRear - Math.min(rearDrop * 0.52, 3.8), -9.2, { count: 5, spreadX: 2.0, spreadZ: 5.0, scale: 2.15, seed: seed + 29 });
    }

    // 前坪外沿三面汉白玉寻杖勾栏（留中央 4.6m 御道踏道缺口）
    addStoneBalustradeRun(grp, [-10.4, 13.55], [-2.5, 13.55], yFore + 0.08, 2.6);
    addStoneBalustradeRun(grp, [2.5, 13.55], [10.4, 13.55], yFore + 0.08, 2.6);
    addStoneBalustradeRun(grp, [-10.4, 8.2], [-10.4, 13.55], yFore + 0.08, 2.6);
    addStoneBalustradeRun(grp, [10.4, 8.2], [10.4, 13.55], yFore + 0.08, 2.6);

    // 前坪升中庭细密条石踏道（自牌坊/山门前沿 z=8.05 缓降落入前坪，绝无白条横挡！）
    const foreMidStepRun = Math.max(1.85, (yMid - yFore) * 2.15);
    buildSongSteppedApproach(grp, {
      x: 0,
      zStart: 8.02,
      yStart: yMid + 0.10,
      zEnd: Math.min(12.2, 8.02 + foreMidStepRun),
      yEnd: yFore + 0.10,
      width: 4.4,
      withSpiritWay: false,
      fixedSpan: true,
    });

    // 中庭升后进大殿丹陛踏道（z: -3.05 -> 缓降中庭，坡度严格 <= 25°）
    const midRearStepRun = Math.max(2.25, (yRear - yMid) * 2.05);
    buildSongSteppedApproach(grp, {
      x: 0,
      zStart: -3.05,
      yStart: yRear + 0.10,
      zEnd: Math.min(1.15, -3.05 + midRearStepRun),
      yEnd: yMid + 0.10,
      width: 5.0,
      withSpiritWay: true,
      fixedSpan: true,
    });

    // 随三级台地逐级跌落的院墙与压顶乌瓦（前墙立于 z=8.1 中庭前沿，两侧墙分两阶，后墙环抱大殿）
    const buildCappedWall = (wLen, h, lx, ly, lz, rotY = 0) => {
      const wg = new THREE.Group();
      wg.position.set(lx, ly, lz);
      if (rotY) wg.rotation.y = rotY;
      grp.add(wg);
      box(wg, [wLen, 0.36, 0.50], [0, 0.18, 0], sanctuaryMats.stoneBase);
      box(wg, [wLen, h, 0.40], [0, 0.36 + h * 0.5, 0], wallColorMat);
      box(wg, [wLen + 0.24, 0.16, 0.64], [0, 0.36 + h + 0.06, 0], sanctuaryMats.slateTile);
      box(wg, [wLen + 0.12, 0.12, 0.20], [0, 0.36 + h + 0.18, 0], sanctuaryMats.cypressDark);
    };

    // 前院墙（留山门/牌坊缺口 ±4.4m）
    buildCappedWall(9.0, 2.65, -9.0, yMid + 0.08, 8.1, 0);
    buildCappedWall(9.0, 2.65, 9.0, yMid + 0.08, 8.1, 0);
    // 东西两侧中庭院墙、主殿院墙与第三进后阁院墙（随台基高差自然跌落）
    for (const side of [-1, 1]) {
      buildCappedWall(11.4, 2.75, side * 13.6, yMid + 0.08, 2.4, Math.PI * 0.5);
      buildCappedWall(12.2, 2.85, side * 13.6, yRear + 0.08, -9.1, Math.PI * 0.5);
      if (!hanging) {
        buildCappedWall(11.2, 2.85, side * 13.2, yBack + 0.08, -20.6, Math.PI * 0.5);
      }
    }
    // 后院墙
    if (hanging) {
      buildCappedWall(27.0, 2.65, 0, yRear + 0.08, -15.0, 0);
    } else {
      buildCappedWall(26.8, 2.85, 0, yBack + 0.08, -26.0, 0);
    }

    // 中轴御道白石铺装
    box(grp, [3.8, 0.06, 8.2], [0, yMid + 0.13, 3.2], sanctuaryMats.stoneLight);

    return { yFore: yFore + 0.12, yMid: yMid + 0.12, yRear: yRear + 0.12, yBack: yBack + 0.12 };
  }

  const mountainTrails = [];

  function addStoneLanternPillar(parent, lx, ly, lz) {
    addMesh(parent, new THREE.CylinderGeometry(0.28, 0.34, 0.24, 6), sanctuaryMats.stoneBase, [lx, ly + 0.12, lz]);
    addMesh(parent, new THREE.CylinderGeometry(0.11, 0.13, 1.05, 6), sanctuaryMats.stoneLight, [lx, ly + 0.74, lz]);
    addMesh(parent, new THREE.CylinderGeometry(0.20, 0.20, 0.30, 6), sanctuaryMats.lanternGlow, [lx, ly + 1.40, lz]);
    addMesh(parent, new THREE.ConeGeometry(0.38, 0.26, 6), sanctuaryMats.slateTile, [lx, ly + 1.68, lz]);
  }

  function buildMidSlopeRestPavilion(px, pz, yaw = 0, seed = 1) {
    const fp = sampleFootprint(px, pz, 3.6, 3.6, yaw);
    if (fp.min < 1.8 || fp.delta > 1.75) return false;
    if (groundAt.isNearWaterfall?.(px, pz, 8.0)) return false;
    if (groundAt.collisionGuard?.pointInObstacle(px, pz, 2.8)) return false;
    if (buildings.some(b => {
      const bcx = b?.group?.position?.x ?? (b?.footprint ? (b.footprint[0][0] + b.footprint[2][0]) * 0.5 : null);
      const bcz = b?.group?.position?.z ?? (b?.footprint ? (b.footprint[0][1] + b.footprint[2][1]) * 0.5 : null);
      return Number.isFinite(bcx) && Number.isFinite(bcz) && Math.hypot(px - bcx, pz - bcz) < 9.5;
    })) return false;

    const deckY = fp.max + 0.18;
    const skirtH = Math.max(0.75, deckY - fp.min + 0.55);
    const pGrp = new THREE.Group();
    pGrp.position.set(px, deckY, pz);
    pGrp.rotation.y = yaw;
    staticGroup.add(pGrp);

    box(pGrp, [3.6, skirtH, 3.6], [0, -skirtH * 0.5, 0], sanctuaryMats.stoneBase);
    box(pGrp, [3.35, 0.14, 3.35], [0, 0.07, 0], sanctuaryMats.stoneLight);
    for (const cx of [-1.28, 1.28]) {
      for (const cz of [-1.28, 1.28]) {
        box(pGrp, [0.30, 0.20, 0.30], [cx, 0.18, cz], sanctuaryMats.stoneDark);
        beam(pGrp, [cx, 0.22, cz], [cx, 2.52, cz], 0.095, sanctuaryMats.cypressDark, 7);
      }
    }
    // 歇脚美人靠长凳
    for (const side of [-1, 1]) {
      box(pGrp, [0.34, 0.36, 2.28], [side * 1.18, 0.30, 0], sanctuaryMats.cedarWarm);
      beam(pGrp, [side * 1.30, 0.72, -1.24], [side * 1.30, 0.72, 1.24], 0.048, sanctuaryMats.vermilion, 5);
    }
    box(pGrp, [2.72, 0.16, 2.72], [0, 2.50, 0], sanctuaryMats.cypressDark);
    roof(pGrp, REST_PAVILION_ROOF, REST_PAVILION_ROOF, 1.48, [0, 2.58, 0], mats, sanctuaryMats.slateTile);

    groundAt.addPavedZone?.(px - 2.4, px + 2.4, pz - 2.4, pz + 2.4);
    groundAt.collisionGuard?.registerObstacle({
      x: px,
      z: pz,
      width: 3.8,
      depth: 3.8,
      yaw,
      kind: 'wayfarer-pavilion',
      ref: pGrp,
    });
    const guest = buildSongFigure({
      role: seed % 2 === 0 ? 'scholar' : 'farmer',
      carrying: seed % 3 === 0,
      hat: seed % 2 === 1,
      scale: 0.98,
      seed: 1400 + seed * 7,
    });
    guest.position.set(px, deckY + 0.16, pz);
    guest.rotation.y = yaw + 0.4;
    root.add(guest);
    placedFigures.push(guest);
    return true;
  }

  function findNearestValleyRoadPoint(wx, wz, maxY, maxDist = 420) {
    let best = null;
    let bestD2 = maxDist * maxDist;
    for (const r of roads) {
      const samples = r?.samples;
      if (!samples || samples.length < 2) continue;
      for (let i = 0; i < samples.length; i += 2) {
        const p = samples[i];
        if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[2])) continue;
        const ry = Number.isFinite(p[1]) ? p[1] : groundAt(p[0], p[2]);
        if (ry > maxY || ry < 0.75) continue;
        const dx = p[0] - wx, dz = p[2] - wz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 36 && d2 < bestD2) {
          bestD2 = d2;
          best = [p[0], ry, p[2]];
        }
      }
    }
    return best;
  }

  function normAngleDiff(a, b) {
    let d = (a - b) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }

  const houseBands=scrollBands();
  let indexedHouses=0;
  function pointNearAnyBuilding(px,pz,pad=6.2) {
    while(indexedHouses<buildings.length) {
      const b=buildings[indexedHouses++];
      if(b?.min && b.max)houseBands.add(b,b.min[0],b.max[0]);
      else if(b?.group?.position){
        const x=b.group.position.x;
        houseBands.add(b,x-3.6,x+3.6);
      }
    }
    return houseBands.some(px,pad,b=>{
      if(b.min && b.max)return px>=b.min[0]-pad && px<=b.max[0]+pad &&
        pz>=b.min[2]-pad && pz<=b.max[2]+pad;
      const {x,z}=b.group.position;
      return Math.abs(px-x)<=3.6+pad && Math.abs(pz-z)<=3.2+pad;
    });
  }

  // ==========================================================================
  // 通用之字形盘山青石阶道寻路与精雕营造（严格控坡 <= 17% + 傍山条石护坡路基 + 踏跺条石 + 石柱木栏 + 半山歇脚亭）
  // ==========================================================================
  function findNearestMountainTrailPoint(px, pz, maxDist = 140, maxTargetY = Infinity) {
    let bestPt = null;
    let bestDSq = maxDist * maxDist;
    for (let t = 0; t < mountainTrails.length; t++) {
      const pts = mountainTrails[t]?.samples;
      if (!Array.isArray(pts)) continue;
      for (let i = 0; i < pts.length; i += 2) {
        const p = pts[i];
        if (p[1] > maxTargetY) continue;
        const dx = p[0] - px;
        const dz = p[2] - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDSq && dSq > 4.0) {
          bestDSq = dSq;
          bestPt = p;
        }
      }
    }
    return bestPt;
  }

  function distPointToSeg2D(px, pz, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
    const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
    return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
  }

  function traceDescendingMountainTrail(startWx, startWz, startY, initDirX, initDirZ, opts = {}) {
    const width = Number(opts.width) > 0 ? Number(opts.width) : 2.45;
    const roadMat = opts.roadMat ?? mats.flagstoneRoad ?? mats.gravelRoad;
    const seed = opts.seed ?? 1;
    const avoidCenter = opts.avoidCenter ?? null;
    const avoidRadius = opts.avoidRadius ?? 17.5;
    const withRestPavilion = opts.withRestPavilion !== false;
    const snapToExistingTrails = Boolean(opts.snapToExistingTrails);
    const walkerRole = opts.walkerRole ?? (seed % 2 === 0 ? 'monk' : 'scholar');
    const maxSteps = Math.max(240, opts.maxSteps ?? 360);
    const stepLen = 2.65;
    const maxDropPerStep = stepLen * 0.34;
    const maxClimbPerStep = snapToExistingTrails ? stepLen * 0.14 : stepLen * 0.06;
    const minSelfClearance = width + 3.65;
    const minOtherTrailClearance = width + 3.25;

    if (!Number.isFinite(startWx) || !Number.isFinite(startWz) || !Number.isFinite(startY)) return null;

    let curX = startWx;
    let curZ = startWz;
    let curG = groundAt(curX, curZ);
    if (!Number.isFinite(curG) || curG < 0.9) return null;

    const nearTrailTarget = snapToExistingTrails ? findNearestMountainTrailPoint(startWx, startWz, 150, curG + 4.5) : null;
    const valleyTarget = nearTrailTarget ?? findNearestValleyRoadPoint(startWx, startWz, Math.max(4.5, curG - 1.2), 560);
    let curAng = nearTrailTarget
      ? Math.atan2(nearTrailTarget[0] - startWx, nearTrailTarget[2] - startWz)
      : Math.atan2(initDirX, initDirZ);
    let zigSign = seed % 2 === 0 ? 1 : -1;
    let zigCounter = 0;

    const sampleCrossHighG = (px, pz, ang) => {
      const nx = Math.cos(ang), nz = -Math.sin(ang);
      const hw = width * 0.56;
      const gC = groundAt(px, pz);
      const gL = groundAt(px + nx * hw, pz + nz * hw);
      const gR = groundAt(px - nx * hw, pz - nz * hw);
      return Math.max(gC, gL, gR);
    };

    const initHighG = sampleCrossHighG(startWx, startWz, curAng);
    const initRoadY = Math.max(startY, initHighG + 0.16);
    const rawPts = [[startWx, initRoadY, startWz]];
    let joinedRoad = false;

    const hitsOtherTrail = (nx, nz, allowNearSnapTarget = false) => {
      for (let t = 0; t < mountainTrails.length; t++) {
        const pts = mountainTrails[t]?.samples;
        if (!Array.isArray(pts) || pts.length < 2) continue;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          const d = distPointToSeg2D(nx, nz, a[0], a[2], b[0], b[2]);
          if (d < minOtherTrailClearance) {
            if (allowNearSnapTarget && nearTrailTarget && Math.hypot(nx - nearTrailTarget[0], nz - nearTrailTarget[2]) < 5.5) {
              continue;
            }
            return true;
          }
        }
      }
      return false;
    };

    for (let step = 1; step <= maxSteps; step++) {
      const gx = groundAt(curX - 2.4, curZ) - groundAt(curX + 2.4, curZ);
      const gz = groundAt(curX, curZ - 2.4) - groundAt(curX, curZ + 2.4);
      const gradMag = Math.hypot(gx, gz) / 4.8;
      const downAng = gradMag > 0.015 ? Math.atan2(gx, gz) : curAng;

      zigCounter++;
      if (gradMag > 0.24 && zigCounter >= 24) {
        zigSign = -zigSign;
        zigCounter = 0;
      }

      const tryFindStep = (signTry, alongPath = false) => {
        let desiredAng;
        if (nearTrailTarget) {
          desiredAng = Math.atan2(nearTrailTarget[0] - curX, nearTrailTarget[2] - curZ);
        } else if (gradMag > 0.22) {
          // 顺山势大弧度斜切等高线盘旋而下，严禁 180° 急折返导致上下两层石阶重叠穿模！
          const cosNeeded = clamp(0.18 / Math.max(0.22, gradMag), 0.28, 0.88);
          desiredAng = downAng + signTry * Math.acos(cosNeeded);
        } else {
          desiredAng = downAng + Math.sin(step * 0.22 + seed) * 0.14;
        }

        if (valleyTarget && !nearTrailTarget && gradMag <= 0.25) {
          const distToTarget = Math.hypot(valleyTarget[0] - curX, valleyTarget[2] - curZ);
          if (curG < 11.5 || distToTarget < 135) {
            const targetAng = Math.atan2(valleyTarget[0] - curX, valleyTarget[2] - curZ);
            const blend = curG < 4.5 ? 0.72 : 0.38;
            desiredAng = desiredAng + normAngleDiff(targetAng, desiredAng) * blend;
          }
        }

        // 入口落在窄山脊时，最近的山道可能隔着沟壑。沿入口切向再找可行的等高线。
        if (alongPath) desiredAng = curAng;
        const angleOffsets = [
          0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36,
          0.48, -0.48, 0.62, -0.62, 0.76, -0.76,
        ];

        let best = null;
        let bestScore = Infinity;
        for (const off of angleOffsets) {
          const candAng = desiredAng + off;
          if (step > 1 && Math.cos(candAng - curAng) < 0.32) continue;
          const nx = curX + Math.sin(candAng) * stepLen;
          const nz = curZ + Math.cos(candAng) * stepLen;
          if (!Number.isFinite(nx) || !Number.isFinite(nz)) continue;
          const ng = groundAt(nx, nz);
          if (!Number.isFinite(ng) || ng < 0.88) continue;
          const drop = curG - ng;
          if (drop > maxDropPerStep || -drop > maxClimbPerStep) continue;
          if (avoidCenter && step > 1 && Math.hypot(nx - avoidCenter[0], nz - avoidCenter[1]) < avoidRadius) continue;
          if (groundAt.isNearWaterfall?.(nx, nz, 7.2)) continue;
          if (pointNearAnyBuilding(nx, nz, width * 0.5 + 2.4)) continue;
          if (groundAt.collisionGuard?.pointInObstacle(nx, nz, width * 0.5 + 1.15, 'road')) continue;
          if (groundAt.collisionGuard?.segmentHitsObstacle(curX, curZ, nx, nz, width * 0.5 + 1.05, 'road')) continue;

          // 严格自避让校验：与本山道任何非相邻历史线段保持 >= minSelfClearance (6.1m) 净距，根除上下两层盘山道挤压重叠！
          let selfHit = false;
          for (let pIdx = 1; pIdx < rawPts.length - 2; pIdx++) {
            const a = rawPts[pIdx - 1], b = rawPts[pIdx];
            if (distPointToSeg2D(nx, nz, a[0], a[2], b[0], b[2]) < minSelfClearance) {
              selfHit = true;
              break;
            }
          }
          if (selfHit) continue;
          if (hitsOtherTrail(nx, nz, step >= 4)) continue;

          const idealDrop = nearTrailTarget
            ? (curG - nearTrailTarget[1]) / Math.max(4, Math.hypot(nearTrailTarget[0] - curX, nearTrailTarget[2] - curZ) / stepLen)
            : stepLen * 0.13;
          const slopeFit = Math.abs(drop - idealDrop) * 2.6 + Math.max(0, -drop) * 6.5;
          const turnPenalty = Math.abs(normAngleDiff(candAng, curAng)) * 0.85;
          const targetBonus = nearTrailTarget ? Math.hypot(nearTrailTarget[0] - nx, nearTrailTarget[2] - nz) * 0.22 : 0;
          const score = Math.abs(off) * 0.78 + slopeFit + turnPenalty + targetBonus;
          if (score < bestScore) {
            bestScore = score;
            best = { nx, nz, ng, candAng };
          }
        }
        return best;
      };

      let bestCand = tryFindStep(zigSign);
      if (!bestCand) {
        zigSign = -zigSign;
        zigCounter = 0;
        bestCand = tryFindStep(zigSign);
      }
      if (!bestCand && step <= 3) bestCand = tryFindStep(zigSign, true);
      if (!bestCand) break;

      curX = bestCand.nx;
      curZ = bestCand.nz;
      curG = bestCand.ng;
      curAng = bestCand.candAng;
      const highG = sampleCrossHighG(curX, curZ, curAng);
      rawPts.push([curX, highG + 0.16, curZ]);

      // 若已接近既有盘山道或主干道，立即平顺单点汇入并结束，绝不平行伴行重叠！
      const nearExistingTrail = step >= 3 ? findNearestMountainTrailPoint(curX, curZ, minOtherTrailClearance + 1.8, curG + 2.2) : null;
      if (nearExistingTrail) {
        const dSnap = Math.hypot(nearExistingTrail[0] - curX, nearExistingTrail[2] - curZ);
        if (
          dSnap >= 1.2 &&
          Math.abs(nearExistingTrail[1] - (highG + 0.16)) / dSnap <= 0.34 &&
          !pointNearAnyBuilding(nearExistingTrail[0], nearExistingTrail[2], width * 0.5 + 1.8) &&
          !groundAt.collisionGuard?.segmentHitsObstacle(curX, curZ, nearExistingTrail[0], nearExistingTrail[2], width * 0.5 + 0.9, 'road')
        ) {
          const snapHighG = sampleCrossHighG(nearExistingTrail[0], nearExistingTrail[2], curAng);
          rawPts.push([nearExistingTrail[0], Math.max(nearExistingTrail[1], snapHighG + 0.14), nearExistingTrail[2]]);
        }
        joinedRoad = true;
        break;
      }

      if (step >= 5 && groundAt.collisionGuard?.pointNearRoad(curX, curZ, 3.8)) {
        const snap = findNearestValleyRoadPoint(curX, curZ, curG + 1.5, 7.5);
        if (
          snap &&
          Math.hypot(snap[0] - curX, snap[2] - curZ) >= 0.85 &&
          Math.abs(snap[1] - (highG + 0.16)) / Math.hypot(snap[0] - curX, snap[2] - curZ) <= 0.32 &&
          !pointNearAnyBuilding(snap[0], snap[2], width * 0.5 + 1.8) &&
          !groundAt.collisionGuard?.segmentHitsObstacle(curX, curZ, snap[0], snap[2], width * 0.5 + 0.9, 'road')
        ) {
          const snapHighG = sampleCrossHighG(snap[0], snap[2], curAng);
          rawPts.push([snap[0], Math.max(snap[1], snapHighG + 0.14), snap[2]]);
        }
        joinedRoad = true;
        break;
      }

      if (step >= 18 && curG <= 1.65 && (!valleyTarget || Math.hypot(valleyTarget[0] - curX, valleyTarget[2] - curZ) > 95)) {
        break;
      }
    }

    if (rawPts.length < 4) return null;

    // 对整条山道做无障碍圆角顺滑（绝不切碎成断头残段、绝不跳过中间点拉出斜向三角破面，且全程保证路基高于横断面两侧最高山坡！）
    const smoothedXZ = rawPts.map(p => [p[0], p[2]]);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < smoothedXZ.length - 1; i++) {
        const mx = smoothedXZ[i - 1][0] * 0.25 + smoothedXZ[i][0] * 0.50 + smoothedXZ[i + 1][0] * 0.25;
        const mz = smoothedXZ[i - 1][1] * 0.25 + smoothedXZ[i][1] * 0.50 + smoothedXZ[i + 1][1] * 0.25;
        if (
          !pointNearAnyBuilding(mx, mz, width * 0.5 + 2.0) &&
          !groundAt.collisionGuard?.pointInObstacle(mx, mz, width * 0.5 + 0.9, 'road')
        ) {
          smoothedXZ[i] = [mx, mz];
        }
      }
    }

    const clean = [];
    for (let i = 0; i < smoothedXZ.length; i++) {
      const [px, pz] = smoothedXZ[i];
      if (!Number.isFinite(px) || !Number.isFinite(pz)) continue;
      if (clean.length > 0) {
        const prev = clean[clean.length - 1];
        if (Math.hypot(px - prev[0], pz - prev[2]) < 0.75) continue;
      }
      const pPrev = smoothedXZ[Math.max(0, i - 1)];
      const pNext = smoothedXZ[Math.min(smoothedXZ.length - 1, i + 1)];
      const tanAng = Math.atan2(pNext[0] - pPrev[0], pNext[1] - pPrev[1]);
      const highG = sampleCrossHighG(px, pz, tanAng);
      const y = Math.max(i === 0 ? initRoadY : 0, highG + 0.16);
      clean.push([px, y, pz]);
    }
    if (clean.length < 3) return null;

    // 纵向包络顺滑（只抬高凹陷点，确保任何一段全宽皆浮于山体表面之上，0% 被草坡掩埋！）
    for (let i = 1; i < clean.length - 1; i++) {
      const avgNeighborY = (clean[i - 1][1] + clean[i + 1][1]) * 0.5;
      if (avgNeighborY > clean[i][1]) {
        clean[i][1] = THREE.MathUtils.lerp(clean[i][1], avgNeighborY, 0.45);
      }
    }

    const builtChains = [clean];
    let totalTrailLen = 0;

    builtChains.forEach((chain) => {
      const meshRoad = ribbon(staticGroup, chain, width, roadMat, 0, 1);
      roads.push({ mesh: meshRoad, samples: chain, width });
      groundAt.collisionGuard?.registerRoadPolyline?.(chain, width + 1.8);

      // 全程加密注册硬质禁草禁树禁石带，确保山道与石阶上绝不长出林木、野花或乱石！
      for (let i = 0; i < chain.length; i++) {
        const pad = width * 0.95 + 1.4;
        groundAt.addPavedZone?.(chain[i][0] - pad, chain[i][0] + pad, chain[i][2] - pad, chain[i][2] + pad);
      }

      const trailSpans = addMountainTrailSupports(staticGroup, chain, width, groundAt, sanctuaryMats, { box, beam, colliders });
      let prevLeftTop = null;
      let prevRightTop = null;
      let segAcc = 0;
      let nextLanternAt = 18;

      for (let i = 1; i < chain.length; i++) {
        const a = chain[i - 1], b = chain[i];
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const lenXZ = Math.hypot(dx, dz);
        if (lenXZ < 0.45) continue;
        const dy = a[1] - b[1];
        const grade = Math.abs(dy) / lenXZ;
        const segYaw = Math.atan2(dx, dz);
        const nx = dz / lenXZ, nz = -dx / lenXZ;
        const midX = (a[0] + b[0]) * 0.5, midY = (a[1] + b[1]) * 0.5, midZ = (a[2] + b[2]) * 0.5;

        const { wood, mid } = trailSpans[i - 1];
        // 石阶只落在实砌护坡段，木栈道保留横向铺板和板缝。
        if (!wood && grade > 0.075) {
          const treadSteps = Math.max(1, Math.floor(lenXZ / 0.88));
          for (let sIdx = 0; sIdx < treadSteps; sIdx++) {
            const u = (sIdx + 0.5) / treadSteps;
            const sx = THREE.MathUtils.lerp(a[0], b[0], u);
            const sy = THREE.MathUtils.lerp(a[1], b[1], u);
            const sz = THREE.MathUtils.lerp(a[2], b[2], u);
            const tread = box(staticGroup, [width * 0.94, 0.16, 0.58], [sx, sy - 0.01, sz], sanctuaryMats.stoneLight);
            tread.rotation.y = segYaw;
          }
        }

        // 石道临崖处立望柱，木栈两侧沿实际板边设扶手，避免转弯处的柱脚悬在外侧。
        const railOff = width * 0.5 + 0.055;
        const probeOff = width * 0.5 + 1.35;

        const gLeft = groundAt(midX + nx * probeOff, midZ + nz * probeOff);
        if (wood || (midY - gLeft > 0.85 && i % 2 === 1)) {
          const rx = midX + mid.nx * railOff, rz = midZ + mid.nz * railOff;
          const postBase = midY - (wood ? .18 : .30);
          const postH = (midY + 0.72) - postBase;
          box(staticGroup, [0.16, postH, 0.16], [rx, postBase + postH * 0.5, rz], wood ? sanctuaryMats.cypressDark : sanctuaryMats.stoneLight);
          const curTop = [rx, midY + 0.66, rz];
          if (prevLeftTop && Math.hypot(curTop[0] - prevLeftTop[0], curTop[2] - prevLeftTop[2]) < 6.2) {
            beam(staticGroup, prevLeftTop, curTop, 0.046, sanctuaryMats.cypressDark, 5);
          }
          prevLeftTop = curTop;
        } else if (midY - gLeft <= 0.85) {
          prevLeftTop = null;
        }

        const gRight = groundAt(midX - nx * probeOff, midZ - nz * probeOff);
        if (wood || (midY - gRight > 0.85 && i % 2 === 1)) {
          const rx = midX - mid.nx * railOff, rz = midZ - mid.nz * railOff;
          const postBase = midY - (wood ? .18 : .30);
          const postH = (midY + 0.72) - postBase;
          box(staticGroup, [0.16, postH, 0.16], [rx, postBase + postH * 0.5, rz], wood ? sanctuaryMats.cypressDark : sanctuaryMats.stoneLight);
          const curTop = [rx, midY + 0.66, rz];
          if (prevRightTop && Math.hypot(curTop[0] - prevRightTop[0], curTop[2] - prevRightTop[2]) < 6.2) {
            beam(staticGroup, prevRightTop, curTop, 0.046, sanctuaryMats.cypressDark, 5);
          }
          prevRightTop = curTop;
        } else if (midY - gRight <= 0.85) {
          prevRightTop = null;
        }

        segAcc += lenXZ;
        if (i >= 7 && segAcc >= nextLanternAt && midY > 2.2) {
          const sideSign = Math.round(segAcc) % 2 === 0 ? 1 : -1;
          const lx = midX + nx * sideSign * (width * 0.5 + 1.15);
          const lz = midZ + nz * sideSign * (width * 0.5 + 1.15);
          const ly = groundAt(lx, lz);
          if (ly > 1.8 && Math.abs(ly - midY) < 0.95 && !groundAt.collisionGuard?.pointInObstacle(lx, lz, 0.85, 'all')) {
            addStoneLanternPillar(staticGroup, lx, ly, lz);
            nextLanternAt = segAcc + 32;
          }
        }
      }

      totalTrailLen += segAcc;
    });

    if (builtChains.length === 0) return null;

    // 半山歇脚亭（长盘山道中段择平缓山肩立四柱黛瓦凉亭）
    let builtRestPavilion = false;
    const primaryChain = builtChains[0];
    if (withRestPavilion && primaryChain.length >= 22 && totalTrailLen >= 52) {
      const midIdx = Math.floor(primaryChain.length * 0.48);
      for (const idxOff of [0, -3, 3, -6, 6]) {
        const k = clamp(midIdx + idxOff, 4, primaryChain.length - 5);
        const a = primaryChain[k - 1], b = primaryChain[k + 1];
        const dx = b[0] - a[0], dz = b[2] - a[2];
        const len = Math.hypot(dx, dz) || 1;
        const nx = dz / len, nz = -dx / len;
        const yawPav = Math.atan2(dx, dz);
        const projectedHalf = REST_PAVILION_ROOF * .5 * (Math.abs(nx) + Math.abs(nz)) ** 2;
        const setback = width * .5 + projectedHalf + .38;
        for (const side of [1, -1]) {
          const px = primaryChain[k][0] + nx * side * setback;
          const pz = primaryChain[k][2] + nz * side * setback;
          if (!restPavilionClearsTrail(px, pz, yawPav, primaryChain, width)) continue;
          if (mountainTrails.some(t => !restPavilionClearsTrail(px, pz, yawPav, t.samples, t.width))) continue;
          if (buildMidSlopeRestPavilion(px, pz, yawPav, seed)) {
            builtRestPavilion = true;
            break;
          }
        }
        if (builtRestPavilion) break;
      }
    }

    groundAt.collisionGuard?.syncRoads();

    // 朝山僧道 / 樵夫农人沿盘山古道上下徐行
    if (primaryChain.length >= 8) {
      const segs = [];
      let acc = 0;
      for (let i = 1; i < primaryChain.length; i++) {
        const a = primaryChain[i - 1], b = primaryChain[i];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        if (len > 0.05) {
          segs.push({ a, b, len, start: acc });
          acc += len;
        }
      }
      if (acc > 10) {
        const walkerCount = acc > 85 ? 2 : 1;
        for (let w = 0; w < walkerCount; w++) {
          const walker = buildAnimatedSongWalker({
            role: w === 0 ? walkerRole : (seed % 2 === 0 ? 'farmer' : 'scholar'),
            carrying: (seed + w) % 2 === 0,
            hat: w === 1,
            scale: 1.0,
            seed: 900 + seed * 17 + w * 13,
          });
          const initPt = primaryChain[Math.min(primaryChain.length - 2, 2 + w * 8)];
          walker.group.position.set(...initPt);
          root.add(walker.group);
          pilgrimWalkers.push({
            ...walker,
            segs,
            totalLen: acc,
            progress: ((seed * 7.3 + w * acc * 0.52) % acc),
            speed: 0.56 + w * 0.05,
            walkDist: seed * 2.1 + w * 4.0,
          });
        }
      }
    }

    const record = {
      samples: primaryChain,
      totalLength: totalTrailLen,
      joinedRoad,
      builtRestPavilion,
      width,
    };
    mountainTrails.push(record);
    return record;
  }

  // ==========================================================================
  // 山门迎客青石方坪 + 垂带丹陛 + 之字形盘山青石阶道（彻底消除台阶尽头断在草皮上的悬空感！）
  // ==========================================================================
  function buildPilgrimMountainTrail(wx, wz, foreWorldY, yaw, seed = 1) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const toWorld = (lx, lz) => [wx + lx * c + lz * s, wz - lx * s + lz * c];

    // 1) 根据前坪实测落差动态解算缓坡踏道长度（严格 <= 25°，彻底消灭近 90° 悬崖天梯！）
    const [probeFootWx, probeFootWz] = toWorld(0, 19.5);
    const probeFootG = groundAt(probeFootWx, probeFootWz);
    const estDrop = clamp(foreWorldY - (probeFootG + 0.25), 0.55, 5.2);
    const stairRun = Math.max(4.6, estDrop * 2.15);
    const zStairEnd = 13.55 + stairRun;
    const zPlazaCenter = zStairEnd + 2.75;
    const zPlazaBack = zStairEnd + 5.45;

    const [footWx, footWz] = toWorld(0, zStairEnd);
    const rawFootG = groundAt(footWx, footWz);
    const midFootG = groundAt(...toWorld(0, (13.55 + zStairEnd) * 0.5));
    let foreMinG = rawFootG, foreMaxG = rawFootG;
    let minPWx = Infinity, maxPWx = -Infinity, minPWz = Infinity, maxPWz = -Infinity;
    for (const lx of [-3.8, 0, 3.8]) {
      for (const lz of [13.5, zStairEnd, zPlazaCenter, zPlazaBack]) {
        const [pwx, pwz] = toWorld(lx, lz);
        const g = groundAt(pwx, pwz);
        if (lz >= zStairEnd - 0.2) {
          if (g < foreMinG) foreMinG = g;
          if (g > foreMaxG) foreMaxG = g;
        }
        if (pwx < minPWx) minPWx = pwx;
        if (pwx > maxPWx) maxPWx = pwx;
        if (pwz < minPWz) minPWz = pwz;
        if (pwz > maxPWz) maxPWz = pwz;
      }
    }
    const [plazaExitWx, plazaExitWz] = toWorld(0, zPlazaBack);
    const exitGround = groundAt(plazaExitWx, plazaExitWz);

    const safePlazaY = Math.max(
      foreWorldY - stairRun * 0.46,
      rawFootG + 0.18,
      foreMaxG + 0.16,
      exitGround + 0.16,
      midFootG * 2 - foreWorldY + 0.14,
    );
    const yPlaza = Math.min(foreWorldY - 0.38, safePlazaY);
    const yStairEnd = yPlaza + 0.06;

    const stairLocalGrp = new THREE.Group();
    stairLocalGrp.name = `sanctuary-pilgrim-stair-${seed}`;
    stairLocalGrp.position.set(wx, 0, wz);
    stairLocalGrp.rotation.y = yaw;
    staticGroup.add(stairLocalGrp);

    buildSongSteppedApproach(stairLocalGrp, {
      x: 0,
      zStart: 13.55,
      yStart: foreWorldY,
      zEnd: zStairEnd,
      yEnd: yStairEnd,
      width: 4.2,
      withSpiritWay: false,
      fixedSpan: true,
    });

    // 2) 阶脚迎客青石方坪（7.6m × 5.5m）：石灯与下马碑严置栏板内侧两端（|x| = 3.02, z > zStairEnd + 1.45），100% 杜绝石灯卡入阶梯！
    const plazaSkirtH = Math.max(1.25, yPlaza - foreMinG + 0.85);
    box(stairLocalGrp, [7.6, plazaSkirtH, 5.5], [0, yPlaza - plazaSkirtH * 0.5, zPlazaCenter], sanctuaryMats.stoneBase);
    box(stairLocalGrp, [7.2, 0.14, 5.1], [0, yPlaza + 0.07, zPlazaCenter], sanctuaryMats.stoneLight);
    registerWalkablePlatform(stairLocalGrp, { x: 0, z: zPlazaCenter, width: 7.4, depth: 5.3, topY: yPlaza + 0.14 });
    for (const side of [-1, 1]) {
      box(stairLocalGrp, [0.28, 0.30, 5.1], [side * 3.46, yPlaza + 0.22, zPlazaCenter], sanctuaryMats.stoneDark);
      box(stairLocalGrp, [0.34, 0.56, 0.34], [side * 3.46, yPlaza + 0.38, zStairEnd + 0.35], sanctuaryMats.stoneLight);
      box(stairLocalGrp, [0.34, 0.56, 0.34], [side * 3.46, yPlaza + 0.38, zPlazaBack - 0.25], sanctuaryMats.stoneLight);
      addStoneLanternPillar(stairLocalGrp, side * 3.02, yPlaza + 0.14, zStairEnd + 1.45);
      addCraggyCliffBoulders(stairLocalGrp, side * 4.1, yPlaza - plazaSkirtH * 0.45, zPlazaCenter, {
        count: 3,
        spreadX: 0.9,
        spreadZ: 1.5,
        scale: 1.25,
        seed: seed * 19 + (side > 0 ? 7 : 2),
      });
    }
    // 迎客坪侧山门指路石碑
    box(stairLocalGrp, [0.96, 0.30, 0.48], [-2.75, yPlaza + 0.28, zPlazaBack - 1.05], sanctuaryMats.stoneDark);
    box(stairLocalGrp, [0.76, 1.58, 0.22], [-2.75, yPlaza + 1.18, zPlazaBack - 1.05], sanctuaryMats.stoneLight);
    box(stairLocalGrp, [0.92, 0.22, 0.36], [-2.75, yPlaza + 2.04, zPlazaBack - 1.05], sanctuaryMats.slateTile);

    // 3) 若迎客石坪前沿仍高于自然坡面，严格锁定踏跺最大坡度 <= 24.7°（maxSubDrop = subSpan * 0.46），若遇陡崖则落于护崖石台后沿横坡之字香道下山！
    let trailStartLocalZ = zPlazaBack + 0.15;
    let [trailStartWx, trailStartWz] = toWorld(0, trailStartLocalZ);
    let trailStartY = Math.max(exitGround + 0.14, yPlaza);
    let trailDirX = s;
    let trailDirZ = c;
    if (yPlaza - exitGround > 0.32) {
      const subRun = Math.max(3.8, Math.min(9.6, (yPlaza - exitGround) * 2.15));
      const zSubFinal = zPlazaBack + subRun;
      const [subFinalWx, subFinalWz] = toWorld(0, zSubFinal);
      const subFinalG = groundAt(subFinalWx, subFinalWz);
      const subSpan = zSubFinal - (zPlazaBack - 0.12);
      const ySubEnd = Math.max(
        yPlaza + 0.08 - subSpan * 0.46,
        Math.min(yPlaza - 0.18, subFinalG + 0.16),
      );
      buildSongSteppedApproach(stairLocalGrp, {
        x: 0,
        zStart: zPlazaBack - 0.12,
        yStart: yPlaza + 0.08,
        zEnd: zSubFinal,
        yEnd: ySubEnd,
        width: 3.2,
        withSpiritWay: false,
        fixedSpan: true,
      });
      const subDrop = clamp(ySubEnd - subFinalG + 1.2, 0.85, 16.0);
      addBatteredBrickBlock(stairLocalGrp, [4.0, subDrop, 2.4], [0, ySubEnd - subDrop * 0.5, zSubFinal + 0.85], wallKitMats.northAshlarBrick, { batterRatio: 0.86, uvTileMeters: 2.1 });
      box(stairLocalGrp, [4.2, 0.16, 2.5], [0, ySubEnd + 0.04, zSubFinal + 0.85], sanctuaryMats.stoneLight);
      if (ySubEnd - subFinalG > 0.95) {
        // 前方陡落时，从石坪侧翼平顺等高线接入盘山香道，杜绝阶脚悬断！
        const gSideL = groundAt(...toWorld(-4.6, zPlazaCenter));
        const gSideR = groundAt(...toWorld(4.6, zPlazaCenter));
        const useRight = Math.abs(gSideR - yPlaza) < Math.abs(gSideL - yPlaza);
        const sideSign = useRight ? 1 : -1;
        [trailStartWx, trailStartWz] = toWorld(sideSign * 4.4, zPlazaCenter);
        trailStartY = groundAt(trailStartWx, trailStartWz) + 0.14;
        trailDirX = sideSign * c;
        trailDirZ = -sideSign * s;
      } else {
        trailStartLocalZ = zSubFinal + 1.15;
        [trailStartWx, trailStartWz] = toWorld(0, trailStartLocalZ);
        trailStartY = Math.max(groundAt(trailStartWx, trailStartWz) + 0.14, ySubEnd - 0.04);
      }
      minPWx = Math.min(minPWx, subFinalWx);
      maxPWx = Math.max(maxPWx, subFinalWx);
      minPWz = Math.min(minPWz, subFinalWz);
      maxPWz = Math.max(maxPWz, subFinalWz);
    }

    // 将阶道与迎客方坪整体注册为禁草禁树高优铺装包络（防止森林树木或随机小景长在台阶与石坪上！）
    groundAt.addPavedZone?.(minPWx - 2.2, maxPWx + 2.2, minPWz - 2.2, maxPWz + 2.2);
    const [stairMidWx, stairMidWz] = toWorld(0, (13.5 + trailStartLocalZ) * 0.5);
    groundAt.collisionGuard?.registerObstacle({
      x: stairMidWx,
      z: stairMidWz,
      width: 8.6,
      depth: Math.max(6.0, trailStartLocalZ - 13.0),
      yaw,
      kind: 'stair',
      priority: 1,
      blocksRoad: false,
      blocksWalker: false,
      blocksFoliage: true,
    });

    // 4) 顺山势蜿蜒直抵山下谷底或官道的长距离之字形盘山青石香道
    traceDescendingMountainTrail(trailStartWx, trailStartWz, trailStartY, trailDirX, trailDirZ, {
      width: 2.55,
      roadMat: mats.flagstoneRoad,
      seed,
      avoidCenter: [wx, wz],
      avoidRadius: 16.5,
      withRestPavilion: true,
      walkerRole: seed >= 20 ? 'taoist' : 'monk',
      maxSteps: 420,
    });
  }

  // 香炉袅袅青烟（正统宋制「三足双耳青铜宝鼎」+ WebGPU 原生 FBM 体积羽化烟缕！）
  const incenseSources = [];
  const cauldronLathePts = [
    new THREE.Vector2(0.0, 0.62),
    new THREE.Vector2(0.28, 0.64),
    new THREE.Vector2(0.48, 0.74),
    new THREE.Vector2(0.58, 0.90),
    new THREE.Vector2(0.60, 1.04),
    new THREE.Vector2(0.52, 1.22),
    new THREE.Vector2(0.62, 1.32),
    new THREE.Vector2(0.58, 1.36),
    new THREE.Vector2(0.46, 1.34),
    new THREE.Vector2(0.44, 1.18),
    new THREE.Vector2(0.0, 1.16),
  ];
  const sharedSanctuaryCauldronGeo = new THREE.LatheGeometry(cauldronLathePts, 16);
  sharedSanctuaryCauldronGeo.computeVertexNormals();
  const sharedSanctuaryEarGeo = new THREE.TorusGeometry(0.13, 0.042, 6, 12, Math.PI);
  const sharedSanctuaryRingGeo = new THREE.TorusGeometry(0.58, 0.028, 6, 18);
  function addIncenseBurner(grp, worldMatrixHelper, lx, ly, lz, phase = 0) {
    // 两层汉白玉莲花基座
    box(grp, [1.58, 0.16, 1.58], [lx, ly + 0.08, lz], sanctuaryMats.stoneLight);
    box(grp, [1.32, 0.14, 1.32], [lx, ly + 0.23, lz], sanctuaryMats.marbleWarm);
    // 三根外撇高挑青铜鼎足（鼎底镂空透光）
    for (let k = 0; k < 3; k++) {
      const a = Math.PI * 0.5 + (k * TAU) / 3;
      const fx = lx + Math.cos(a) * 0.46, fz = lz + Math.sin(a) * 0.46;
      const tx = lx + Math.cos(a) * 0.34, tz = lz + Math.sin(a) * 0.34;
      addMesh(grp, new THREE.CylinderGeometry(0.095, 0.12, 0.08, 8), sanctuaryMats.bronze, [fx, ly + 0.34, fz]);
      beam(grp, [fx, ly + 0.36, fz], [tx, ly + 0.78, tz], 0.075, sanctuaryMats.bronze, 7);
      addMesh(grp, new THREE.CylinderGeometry(0.10, 0.095, 0.07, 8), sanctuaryMats.goldPlaque, [lx + Math.cos(a) * 0.39, ly + 0.62, lz + Math.sin(a) * 0.39]);
    }
    // 旋削青铜鼓腹鼎身 + 鎏金腰带 + 冲天双立耳 + 香灰三柱高香
    addMesh(grp, sharedSanctuaryCauldronGeo, sanctuaryMats.bronze, [lx, ly, lz]);
    addMesh(grp, sharedSanctuaryRingGeo, sanctuaryMats.goldPlaque, [lx, ly + 1.06, lz], [Math.PI * 0.5, 0, 0]);
    for (const sx of [-1, 1]) {
      const ex = lx + sx * 0.54;
      beam(grp, [ex - sx * 0.11, ly + 1.30, lz], [ex - sx * 0.11, ly + 1.56, lz], 0.042, sanctuaryMats.bronze, 6);
      beam(grp, [ex + sx * 0.11, ly + 1.30, lz], [ex + sx * 0.11, ly + 1.56, lz], 0.042, sanctuaryMats.bronze, 6);
      addMesh(grp, sharedSanctuaryEarGeo, sanctuaryMats.bronze, [ex, ly + 1.55, lz]);
      box(grp, [0.28, 0.05, 0.10], [ex, ly + 1.34, lz], sanctuaryMats.goldPlaque);
    }
    addMesh(grp, new THREE.CylinderGeometry(0.42, 0.42, 0.05, 10), sanctuaryMats.marbleWarm, [lx, ly + 1.22, lz]);
    for (const ox of [-0.09, 0, 0.09]) {
      beam(grp, [lx + ox, ly + 1.24, lz], [lx + ox, ly + 1.62, lz], 0.012, sanctuaryMats.cypressDark, 5);
    }
    const [ix, iz] = worldMatrixHelper(lx, lz);
    incenseSources.push({
      x: ix,
      y: grp.position.y + ly + 1.66,
      z: iz,
      phase,
    });
  }

  // ============================================================================
  // 1. 六座深山千年古刹禅寺（三进叠院 + 蹲狮山门 + 钟鼓重楼 + 九脊歇山重檐大雄宝殿 + 八角飞檐舍利塔 + 虬枝古银杏）
  // ============================================================================
  for (let tIdx = 0; tIdx < MOUNTAIN_TEMPLE_SPECS.length; tIdx++) {
    const spec = MOUNTAIN_TEMPLE_SPECS[tIdx];
    const fit = findBestMountainSpot(
      spec.x,
      spec.z,
      26,
      26,
      spec.yaw,
      spec.hanging ? 36 : 24,
      spec.hanging ? 14.0 : 5.6,
      16.0,
    );
    if (!fit) continue;

    const tx = fit.x, tz = fit.z, yaw = spec.yaw;
    const cYaw = Math.cos(yaw), sYaw = Math.sin(yaw);
    const toWorld = (lx, lz) => [tx + lx * cYaw + lz * sYaw, tz - lx * sYaw + lz * cYaw];
    // 取前坪中心地势为基准，令整座三进寺院顺山势拾级而上，绝不拔地悬挑 16 米方盒！
    const [foreWx, foreWz] = toWorld(0, 10.5);
    const baseY = spec.hanging ? fit.min + 4.8 : Math.max(fit.min + 0.85, groundAt(foreWx, foreWz) + 0.55);

    groundAt.addPavedZone?.(tx - 16, tx + 16, tz - 18, tz + 18);

    const grp = new THREE.Group();
    grp.name = spec.id;
    grp.position.set(tx, baseY, tz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const { yFore, yMid, yRear, yBack } = buildSteppedMountainTerraces(grp, tx, tz, yaw, baseY, {
      hanging: spec.hanging,
      seed: tIdx * 13 + 1,
      wallColorMat: sanctuaryMats.templeOchreWall,
    });
    const pushCol = (lx, ly0, lz, w, h, d) => pushLocalObbCollider(colliders, tx, tz, baseY, yaw, 1, lx, ly0, lz, w, h, d);
    const colTx = { ox: tx, oz: tz, baseY, yaw, scale: 1 };

    // (A) 第一进「山门天王殿」（跨立于中庭前沿 z = 8.1）：中央真正贯通敞开 3.0m 门洞 + 内启双扇朱漆板门 + 镇门石狮！
    const gateZ = 8.1;
    const gateH = 3.85;
    for (const side of [-1, 1]) {
      box(grp, [3.35, gateH, 4.4], [side * 3.175, yMid + gateH * 0.5, gateZ], sanctuaryMats.templeOchreWall);
      pushCol(side * 3.175, yMid - 0.1, gateZ, 3.45, gateH + 0.5, 4.5);
    }
    box(grp, [3.02, 0.85, 4.4], [0, yMid + gateH - 0.425, gateZ], sanctuaryMats.templeOchreWall);
    for (const side of [-1, 1]) {
      const leaf = box(grp, [1.22, 2.85, 0.09], [side * 1.36, yMid + 1.44, gateZ + 1.45], sanctuaryMats.vermilion);
      leaf.rotation.y = side * 1.18;
    }
    for (const gx of [-4.6, -1.75, 1.75, 4.6]) {
      for (const gz of [gateZ - 2.05, gateZ + 2.05]) {
        beam(grp, [gx, yMid, gz], [gx, yMid + gateH + 0.06, gz], 0.14, sanctuaryMats.vermilion, 8);
      }
    }
    for (const sx of [-3.1, 3.1]) {
      addMullionedWindowOrDoor(grp, { width: 1.50, height: 1.58, pos: [sx, yMid + 2.02, gateZ + 2.22], isDoor: false, bays: 3 });
    }
    addFramedPlaque(grp, [0, yMid + gateH - 0.35, gateZ + 2.28], 2.25, 0.56, 0, spec.name || '靈巖古剎');
    roof(grp, 11.4, 6.0, 2.35, [0, yMid + gateH + 0.08, gateZ], mats, sanctuaryMats.templeAmberTile);

    // 前坪御道两侧：精雕宋式卷毛蹲狮一对 + 抱鼓石一对！
    const lionHolder = new THREE.Group();
    lionHolder.position.set(0, yFore, 0);
    grp.add(lionHolder);
    addSongGuardianLionPair(lionHolder, 11.4, 2.85, 0.96);
    const drumHolder = new THREE.Group();
    drumHolder.position.set(0, yMid, 0);
    grp.add(drumHolder);
    addSongDrumStonePair(drumHolder, gateZ + 2.45, 1.75, 0.88);

    // (B) 晨钟暮鼓二楼（中庭东西两侧 x = ±9.0, z = 3.2）：青石束腰须弥高台 + 平坐勾栏 + 九脊歇山飞檐 + 悬钟大鼓
    for (const side of [-1, 1]) {
      const bx = side * 9.0, bz = 3.2;
      box(grp, [4.6, 1.65, 4.6], [bx, yMid + 0.825, bz], sanctuaryMats.stoneBase);
      box(grp, [4.85, 0.20, 4.85], [bx, yMid + 1.70, bz], sanctuaryMats.stoneLight);
      addStoneBalustradeRun(grp, [bx - 2.2, bz + 2.25], [bx + 2.2, bz + 2.25], yMid + 1.80, 2.2);
      for (const px of [-1.75, 1.75]) {
        for (const pz of [-1.75, 1.75]) {
          beam(grp, [bx + px, yMid + 1.80, bz + pz], [bx + px, yMid + 4.75, bz + pz], 0.12, sanctuaryMats.vermilion, 8);
        }
      }
      if (side < 0) {
        addMesh(grp, new THREE.CylinderGeometry(0.42, 0.64, 1.05, 12), sanctuaryMats.bronze, [bx, yMid + 3.25, bz]);
      } else {
        addMesh(grp, new THREE.CylinderGeometry(0.58, 0.58, 0.88, 12), sanctuaryMats.vermilion, [bx, yMid + 3.28, bz], [0, 0, Math.PI * 0.5]);
        addMesh(grp, new THREE.CylinderGeometry(0.59, 0.59, 0.90, 12), sanctuaryMats.marbleWarm, [bx, yMid + 3.28, bz], [0, 0, Math.PI * 0.5]);
      }
      roof(grp, 5.8, 5.8, 2.15, [bx, yMid + 4.72, bz], mats, sanctuaryMats.templeAmberTile);
      pushCol(bx, yMid - 0.1, bz, 4.8, 6.8, 4.8);
    }

    // (C) 东西禅堂配殿（罗汉堂 / 伽蓝殿，按 1.78m 真人比例拔高至 3.65m 檐高 + 2.65m 雕花大门 + 实心碰撞！）
    for (const side of [-1, 1]) {
      const wx0 = side * 10.2, wz0 = -3.4;
      box(grp, [4.4, 0.42, 7.6], [wx0, yMid + 0.21, wz0], sanctuaryMats.stoneBase);
      box(grp, [4.0, 3.65, 7.2], [wx0, yMid + 2.24, wz0], sanctuaryMats.plasterWall);
      for (const dz of [-2.4, 0, 2.4]) {
        addMullionedWindowOrDoor(grp, {
          width: 1.48,
          height: dz === 0 ? 2.65 : 1.56,
          pos: [wx0 - side * 2.02, yMid + (dz === 0 ? 1.76 : 2.30), wz0 + dz],
          rotY: -side * Math.PI * 0.5,
          isDoor: dz === 0,
          bays: 3,
        });
      }
      const r = roof(grp, 7.8, 5.2, 1.85, [wx0, yMid + 4.08, wz0], mats, sanctuaryMats.slateTile);
      r.rotation.y = Math.PI * 0.5;
      pushCol(wx0, yMid - 0.1, wz0, 4.5, 5.4, 7.6);
    }

    // (D) 第二进主殿：宏伟可步入精装重檐九脊歇山顶「大雄宝殿」（横三世佛金身 + 4.6m 挑高 + 全套实心碰撞！）
    const hallZ = -8.8;
    const isGrand = !spec.hanging;
    const platW = isGrand ? 17.6 : 15.8;
    const platD = isGrand ? 11.0 : 10.6;
    const hallW = isGrand ? 15.6 : 13.2;
    const hallD = isGrand ? 8.8 : 8.0;
    const hallH = isGrand ? 4.65 : 4.25;
    const doorOpenW = isGrand ? 4.2 : 3.8;
    const sideWallW = (hallW - doorOpenW) * 0.5;
    const sideWallX = (doorOpenW + sideWallW) * 0.5;

    box(grp, [platW, 0.86, platD], [0, yRear + 0.43, hallZ], sanctuaryMats.stoneLight);
    box(grp, [platW - 0.6, 0.42, platD - 0.6], [0, yRear + 0.43, hallZ], sanctuaryMats.marbleWarm);
    addStoneBalustradeRun(grp, [-platW * 0.5 + 0.25, hallZ + platD * 0.5 - 0.15], [-2.7, hallZ + platD * 0.5 - 0.15], yRear + 0.86, 2.4);
    addStoneBalustradeRun(grp, [2.7, hallZ + platD * 0.5 - 0.15], [platW * 0.5 - 0.25, hallZ + platD * 0.5 - 0.15], yRear + 0.86, 2.4);

    const hallFloorY = yRear + 0.86;
    registerWalkablePlatform(grp, { x: 0, z: hallZ, width: platW, depth: platD, topY: hallFloorY, baseY: yRear });
    buildSongSteppedApproach(grp, {
      x: 0,
      zStart: hallZ + platD * 0.5 - 0.05,
      yStart: hallFloorY,
      zEnd: hallZ + platD * 0.5 + 1.55,
      yEnd: yRear + 0.08,
      width: 4.8,
      withSpiritWay: false,
      stepMat: sanctuaryMats.stoneLight,
      railMat: sanctuaryMats.marbleWarm,
    });
    const tWt = 0.42;
    box(grp, [hallW, hallH, tWt], [0, hallFloorY + hallH * 0.5, hallZ - hallD * 0.5 + tWt * 0.5], sanctuaryMats.templeOchreWall);
    box(grp, [tWt, hallH, hallD], [-hallW * 0.5 + tWt * 0.5, hallFloorY + hallH * 0.5, hallZ], sanctuaryMats.templeOchreWall);
    box(grp, [tWt, hallH, hallD], [hallW * 0.5 - tWt * 0.5, hallFloorY + hallH * 0.5, hallZ], sanctuaryMats.templeOchreWall);
    for (const side of [-1, 1]) {
      box(grp, [sideWallW, hallH, tWt], [side * sideWallX, hallFloorY + hallH * 0.5, hallZ + hallD * 0.5 - tWt * 0.5], sanctuaryMats.templeOchreWall);
    }
    box(grp, [doorOpenW, 1.25, tWt], [0, hallFloorY + hallH - 0.625, hallZ + hallD * 0.5 - tWt * 0.5], sanctuaryMats.vermilion);
    addOpenCarvedDoors(grp, { cx: 0, floorY: hallFloorY, doorZ: hallZ + hallD * 0.5 - tWt * 0.5, openWidth: doorOpenW - 0.2, doorHeight: 3.35, inwardSign: -1 });
    furnishTempleBuddhaHall(grp, {
      cx: 0,
      floorY: hallFloorY,
      cz: hallZ,
      width: hallW - 0.4,
      depth: hallD - 0.4,
      height: hallH,
      tripleBuddha: isGrand,
      statueScale: isGrand ? 1.06 : 1.0,
      withPointLight: tIdx < 3,
      colliders,
      colliderTransform: colTx,
    });
    const colXs = isGrand ? [-7.8, -5.0, -2.3, 2.3, 5.0, 7.8] : [-6.8, -4.1, -2.1, 2.1, 4.1, 6.8];
    for (const cx0 of colXs) {
      for (const cz0 of [hallZ - hallD * 0.5 - 0.35, hallZ + hallD * 0.5 + 0.35]) {
        beam(grp, [cx0, hallFloorY, cz0], [cx0, hallFloorY + hallH - 0.12, cz0], 0.17, sanctuaryMats.vermilion, 8);
      }
    }
    box(grp, [hallW + 1.0, 0.24, hallD + 1.1], [0, hallFloorY + hallH + 0.08, hallZ], sanctuaryMats.vermilion);
    box(grp, [hallW + 1.5, 0.22, hallD + 1.5], [0, hallFloorY + hallH + 0.28, hallZ], sanctuaryMats.cypressDark);
    addFramedPlaque(grp, [0, hallFloorY + hallH - 0.50, hallZ + hallD * 0.5 + 0.12], 2.55, 0.62, 0, '大雄寶殿');

    for (const wx1 of [-hallW * 0.36, hallW * 0.36]) {
      addMullionedWindowOrDoor(grp, {
        width: 1.95,
        height: 1.85,
        pos: [wx1, hallFloorY + 2.32, hallZ + hallD * 0.5 + 0.06],
        isDoor: false,
        bays: 4,
      });
    }

    roof(grp, hallW + 3.4, hallD + 3.2, 2.05, [0, hallFloorY + hallH - 0.06, hallZ], mats, sanctuaryMats.templeAmberTile);
    box(grp, [hallW * 0.78, 2.25, hallD * 0.76], [0, hallFloorY + hallH + 1.55, hallZ], sanctuaryMats.cypressDark);
    for (const ux of [-hallW * 0.24, hallW * 0.24]) {
      addMullionedWindowOrDoor(grp, {
        width: 1.85,
        height: 1.32,
        pos: [ux, hallFloorY + hallH + 1.58, hallZ + hallD * 0.38 + 0.04],
        isDoor: false,
        bays: 4,
      });
    }
    addFramedPlaque(grp, [0, hallFloorY + hallH + 1.82, hallZ + hallD * 0.38 + 0.12], 2.75, 0.68, 0, '大雄寶殿');
    roof(grp, hallW + 1.2, hallD + 1.8, 3.25, [0, hallFloorY + hallH + 2.58, hallZ], mats, sanctuaryMats.templeAmberTile);

    // (D2) 第三进宏伟可步入重阁：「藏经宝阁 / 观音大殿」（非悬空五座古刹标配多重大殿纵深，楼下敞门入内可赏观音金像与满架龙藏经橱！）
    let backHallFloorY = null;
    if (isGrand) {
      const bHallZ = -20.6;
      const bPlatW = 15.8, bPlatD = 9.0;
      const bW = 14.0, bD = 7.6, bH = 4.20;
      const bDoorW = 3.6;
      const bSideW = (bW - bDoorW) * 0.5;
      const bSideX = (bDoorW + bSideW) * 0.5;
      box(grp, [bPlatW, 0.80, bPlatD], [0, yBack + 0.40, bHallZ], sanctuaryMats.stoneLight);
      backHallFloorY = yBack + 0.80;
      registerWalkablePlatform(grp, { x: 0, z: bHallZ, width: bPlatW, depth: bPlatD, topY: backHallFloorY, baseY: yBack });
      buildSongSteppedApproach(grp, {
        x: 0,
        zStart: bHallZ + bPlatD * 0.5 - 0.05,
        yStart: backHallFloorY,
        zEnd: bHallZ + bPlatD * 0.5 + 1.35,
        yEnd: yBack + 0.08,
        width: 4.2,
        withSpiritWay: false,
        stepMat: sanctuaryMats.stoneLight,
        railMat: sanctuaryMats.marbleWarm,
      });
      box(grp, [bW, bH, tWt], [0, backHallFloorY + bH * 0.5, bHallZ - bD * 0.5 + tWt * 0.5], sanctuaryMats.templeOchreWall);
      box(grp, [tWt, bH, bD], [-bW * 0.5 + tWt * 0.5, backHallFloorY + bH * 0.5, bHallZ], sanctuaryMats.templeOchreWall);
      box(grp, [tWt, bH, bD], [bW * 0.5 - tWt * 0.5, backHallFloorY + bH * 0.5, bHallZ], sanctuaryMats.templeOchreWall);
      for (const side of [-1, 1]) {
        box(grp, [bSideW, bH, tWt], [side * bSideX, backHallFloorY + bH * 0.5, bHallZ + bD * 0.5 - tWt * 0.5], sanctuaryMats.templeOchreWall);
      }
      box(grp, [bDoorW, 1.05, tWt], [0, backHallFloorY + bH - 0.525, bHallZ + bD * 0.5 - tWt * 0.5], sanctuaryMats.vermilion);
      addOpenCarvedDoors(grp, { cx: 0, floorY: backHallFloorY, doorZ: bHallZ + bD * 0.5 - tWt * 0.5, openWidth: bDoorW - 0.2, doorHeight: 3.10, inwardSign: -1 });
      furnishRearSanctumHall(grp, {
        cx: 0,
        floorY: backHallFloorY,
        cz: bHallZ,
        width: bW - 0.4,
        depth: bD - 0.4,
        height: bH,
        mode: 'sutra',
        withPointLight: tIdx < 2,
        colliders,
        colliderTransform: colTx,
      });
      for (const bx0 of [-6.8, -3.6, -2.0, 2.0, 3.6, 6.8]) {
        beam(grp, [bx0, backHallFloorY, bHallZ + bD * 0.5 + 0.25], [bx0, backHallFloorY + bH, bHallZ + bD * 0.5 + 0.25], 0.15, sanctuaryMats.vermilion, 8);
      }
      roof(grp, bW + 3.0, bD + 2.8, 1.85, [0, backHallFloorY + bH - 0.05, bHallZ], mats, sanctuaryMats.templeAmberTile);
      // 上层藏经重阁
      box(grp, [bW * 0.80, 2.65, bD * 0.78], [0, backHallFloorY + bH + 1.85, bHallZ], sanctuaryMats.cypressDark);
      for (const ux of [-3.2, 0, 3.2]) {
        addMullionedWindowOrDoor(grp, { width: 1.75, height: 1.45, pos: [ux, backHallFloorY + bH + 1.88, bHallZ + bD * 0.39 + 0.04], isDoor: false, bays: 4 });
      }
      addFramedPlaque(grp, [0, backHallFloorY + bH + 2.95, bHallZ + bD * 0.39 + 0.12], 2.50, 0.62, 0, '藏經寶閣');
      roof(grp, bW + 1.2, bD + 1.6, 3.05, [0, backHallFloorY + bH + 3.10, bHallZ], mats, sanctuaryMats.templeAmberTile);

      // 藏经宝阁实体台基与分片四壁防穿模碰撞体
      pushCol(0, yBack - 0.3, bHallZ, bPlatW - 0.4, 0.92, bPlatD - 0.4);
      pushCol(0, backHallFloorY - 0.05, bHallZ - bD * 0.5 + tWt * 0.5, bW, bH + 0.25, 0.62);
      pushCol(-bW * 0.5 + tWt * 0.5, backHallFloorY - 0.05, bHallZ, 0.62, bH + 0.25, bD);
      pushCol(bW * 0.5 - tWt * 0.5, backHallFloorY - 0.05, bHallZ, 0.62, bH + 0.25, bD);
      pushCol(-bSideX, backHallFloorY - 0.05, bHallZ + bD * 0.5 - tWt * 0.5, bSideW, bH + 0.25, 0.62);
      pushCol(bSideX, backHallFloorY - 0.05, bHallZ + bD * 0.5 - tWt * 0.5, bSideW, bH + 0.25, 0.62);
      pushCol(0, backHallFloorY + bH - 0.1, bHallZ, bW + 1.0, 6.4, bD + 1.0);
    }

    // (E) 寺后山岗：北宋七级八角反宇飞檐「舍利宝塔」（让开第三进藏经宝阁，屹立左后侧苍松崖巅！）
    const [pagWx, pagWz] = toWorld(isGrand ? -14.2 : -9.5, isGrand ? -24.8 : -19.2);
    const pagGroundY = spec.hanging ? baseY + yRear : Math.max(baseY + yRear - 0.4, groundAt(pagWx, pagWz));
    if (!spec.hanging) {
      addCraggyCliffBoulders(staticGroup, pagWx, pagGroundY - 0.8, pagWz, { count: 6, spreadX: 4.2, spreadZ: 4.2, scale: 1.85, seed: tIdx * 19 + 5 });
    }
    buildSongCurvedOctagonalPagoda(staticGroup, pagWx, pagGroundY, pagWz, { tiers: 7, scale: 0.96 });

    // (F) 庭前双株虬枝盘根千年古银杏 + 后院古柏 + 中庭大宝鼎香烟
    buildAncientGnarledGinkgo(grp, -4.8, yMid, 3.2, 0.92, tIdx * 7 + 1);
    buildAncientGnarledGinkgo(grp, 4.8, yMid, 3.2, 0.88, tIdx * 7 + 2);
    buildSanctuaryAncientTree(grp, 12.1, yRear, -9.4, { kind: 'cypress', scale: 0.86, seed: tIdx * 11 + 3 });
    addIncenseBurner(grp, toWorld, 0, yMid, 2.6, tIdx * 1.3);
    pushCol(0, yMid - 0.1, 2.6, 1.75, 1.45, 1.75);

    // 寺外苍松、鹿角古柏、霜枫古樟与修竹环抱山门与院墙
    if (pine && branches) {
      for (const [ox, oz, sc] of [[-16.8, 9.5, 1.45], [16.8, 8.8, 1.38], [-17.2, -8.5, 1.52], [17.4, -9.2, 1.48]]) {
        const [pwx, pwz] = toWorld(ox, oz);
        const pwy = groundAt(pwx, pwz);
        if (pwy > 4) pine(root, pwx, pwy - 0.12, pwz, sc, mats, branches);
      }
    }
    for (const [ox, oz, kind, sc, sd] of [
      [-15.6, 2.4, 'cypress', 1.08, 1],
      [15.8, -14.2, 'maple', 1.04, 2],
      [-15.4, -14.6, 'camphor', 1.10, 3],
    ]) {
      const [twx, twz] = toWorld(ox, oz);
      const twy = groundAt(twx, twz);
      if (twy > 4 && !spec.hanging) {
        buildSanctuaryAncientTree(staticGroup, twx, twy - 0.12, twz, { kind, scale: sc, seed: tIdx * 19 + sd });
      }
    }
    const [bamX, bamZ] = toWorld(16.2, -2.5);
    if (groundAt(bamX, bamZ) > 4) {
      addSongBambooClump(staticGroup, bamX, bamZ, 610 + tIdx * 17, mats, groundAt, detailScale);
    }

    buildPilgrimMountainTrail(tx, tz, baseY + yFore, yaw, tIdx + 1);

    for (let m = 0; m < 3; m++) {
      const monk = buildSongFigure({
        role: m < 2 ? 'monk' : 'scholar',
        carrying: false,
        hat: false,
        scale: 1.02,
        seed: 720 + tIdx * 13 + m,
      });
      const lx = m === 0 ? -2.6 : (m === 1 ? 2.6 : 1.5);
      const lz = m === 0 ? 1.8 : (m === 1 ? 3.8 : 5.8);
      const [mwx, mwz] = toWorld(lx, lz);
      monk.position.set(mwx, baseY + yMid + 0.12, mwz);
      monk.rotation.y = yaw + (m === 2 ? 0 : Math.PI) + (m - 1) * 0.25;
      root.add(monk);
      placedFigures.push(monk);
    }

    // 大雄宝殿台基实心石墩 + 分片四壁精确 OBB 碰撞体 + 四周院墙防穿模碰撞体！
    pushCol(0, yRear - 0.3, hallZ, platW - 0.4, 0.96, platD - 0.4);
    pushCol(0, hallFloorY - 0.05, hallZ - hallD * 0.5 + tWt * 0.5, hallW, hallH + 0.25, 0.62);
    pushCol(-hallW * 0.5 + tWt * 0.5, hallFloorY - 0.05, hallZ, 0.62, hallH + 0.25, hallD);
    pushCol(hallW * 0.5 - tWt * 0.5, hallFloorY - 0.05, hallZ, 0.62, hallH + 0.25, hallD);
    pushCol(-sideWallX, hallFloorY - 0.05, hallZ + hallD * 0.5 - tWt * 0.5, sideWallW, hallH + 0.25, 0.62);
    pushCol(sideWallX, hallFloorY - 0.05, hallZ + hallD * 0.5 - tWt * 0.5, sideWallW, hallH + 0.25, 0.62);
    pushCol(0, hallFloorY + hallH - 0.1, hallZ, hallW + 1.2, 6.8, hallD + 1.2);
    // 寺院外圈围墙碰撞体
    pushCol(-9.0, yMid, 8.1, 9.2, 3.2, 0.68);
    pushCol(9.0, yMid, 8.1, 9.2, 3.2, 0.68);
    pushCol(-13.6, yMid, 2.4, 0.68, 3.4, 11.6);
    pushCol(13.6, yMid, 2.4, 0.68, 3.4, 11.6);
    pushCol(-13.6, yRear, -9.1, 0.68, 3.5, 12.4);
    pushCol(13.6, yRear, -9.1, 0.68, 3.5, 12.4);
    if (isGrand) {
      pushCol(-13.2, yBack, -20.6, 0.68, 3.5, 11.4);
      pushCol(13.2, yBack, -20.6, 0.68, 3.5, 11.4);
      pushCol(0, yBack, -26.0, 27.0, 3.5, 0.68);
    } else {
      pushCol(0, yRear, -15.0, 27.0, 3.3, 0.68);
    }
    groundAt.collisionGuard?.registerObstacle({
      x: tx,
      z: tz,
      width: 29.0,
      depth: isGrand ? 40.0 : 29.0,
      yaw,
      kind: 'temple-compound',
      ref: grp,
    });
    temples.push({ id: spec.id, name: spec.name, x: tx, y: baseY, z: tz, yaw, yRear, hallFloorY, yBack, backHallFloorY, hanging: spec.hanging });
    placedSites.push({ kind: 'temple', scrollX: Math.round(worldToScrollX(tx)), x: tx, z: tz, houses: isGrand ? 9 : 6 });
  }

  // ============================================================================
  // 2. 六座深山宏伟三进玄门道宫（四柱三间冲天牌坊 -> 钟鼓二楼 + 八卦丹墀 + 东西三官/丹房配殿 ->
  //    宏大可步入「三清宝殿」 -> 第三进可步入重檐「玉皇宝阁」！全套精装内饰与精确 OBB 防穿模！）
  // ============================================================================
  for (let aIdx = 0; aIdx < MOUNTAIN_ABBEY_SPECS.length; aIdx++) {
    const spec = MOUNTAIN_ABBEY_SPECS[aIdx];
    const fit = findBestMountainSpot(spec.x, spec.z, 26, 26, spec.yaw, 24, 5.6, 16.0);
    if (!fit) continue;

    const ax = fit.x, az = fit.z, yaw = spec.yaw;
    const cYaw = Math.cos(yaw), sYaw = Math.sin(yaw);
    const toWorld = (lx, lz) => [ax + lx * cYaw + lz * sYaw, az - lx * sYaw + lz * cYaw];
    const [foreWx, foreWz] = toWorld(0, 10.5);
    const baseY = Math.max(fit.min + 0.85, groundAt(foreWx, foreWz) + 0.55);

    groundAt.addPavedZone?.(ax - 17, ax + 17, az - 28, az + 18);

    const grp = new THREE.Group();
    grp.name = spec.id;
    grp.position.set(ax, baseY, az);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    const { yFore, yMid, yRear, yBack } = buildSteppedMountainTerraces(grp, ax, az, yaw, baseY, {
      hanging: false,
      seed: 100 + aIdx * 17,
      wallColorMat: sanctuaryMats.plasterWall,
    });
    const pushCol = (lx, ly0, lz, w, h, d) => pushLocalObbCollider(colliders, ax, az, baseY, yaw, 1, lx, ly0, lz, w, h, d);
    const colTx = { ox: ax, oz: az, baseY, yaw, scale: 1 };

    // (A) 玄门四柱三间五楼冲天石木牌坊（立于中庭前沿 z = 8.1，配抱鼓石与前坪瑞狮！）
    const gateZ = 8.1;
    for (const px of [-4.4, -1.85, 1.85, 4.4]) {
      const colH = Math.abs(px) < 2.2 ? 5.65 : 4.65;
      box(grp, [0.60, 0.50, 0.74], [px, yMid + 0.25, gateZ], sanctuaryMats.stoneLight);
      beam(grp, [px, yMid + 0.35, gateZ], [px, yMid + colH, gateZ], 0.155, sanctuaryMats.cypressDark, 8);
      addMesh(grp, new THREE.SphereGeometry(0.17, 8, 6), sanctuaryMats.goldPlaque, [px, yMid + colH + 0.15, gateZ]);
      pushCol(px, yMid - 0.1, gateZ, 0.72, colH, 0.78);
    }
    box(grp, [9.2, 0.30, 0.30], [0, yMid + 3.85, gateZ], sanctuaryMats.vermilion);
    box(grp, [4.0, 0.34, 0.32], [0, yMid + 4.82, gateZ], sanctuaryMats.vermilion);
    addFramedPlaque(grp, [0, yMid + 4.35, gateZ + 0.10], 2.45, 0.58, 0, spec.name || '玄都仙宮');
    roof(grp, 5.0, 2.4, 1.25, [0, yMid + 5.08, gateZ], mats, sanctuaryMats.celadonTile);
    for (const sx of [-3.1, 3.1]) {
      roof(grp, 3.0, 2.0, 0.96, [sx, yMid + 4.08, gateZ], mats, sanctuaryMats.celadonTile);
    }

    const foreDecor = new THREE.Group();
    foreDecor.position.set(0, yFore, 0);
    grp.add(foreDecor);
    addSongGuardianLionPair(foreDecor, 11.4, 2.85, 0.92);
    const gateDrums = new THREE.Group();
    gateDrums.position.set(0, yMid, 0);
    grp.add(gateDrums);
    addSongDrumStonePair(gateDrums, gateZ + 0.65, 1.85, 0.86);

    // (B) 中庭汉白玉八角太极丹墀 + 三足双耳青铜丹鼎 + 左右青绿琉璃「钟楼 & 鼓楼」
    //     同步注册太极丹墀为可步入平台（主角踏上绝不陷足），并令铜鼎稳落台顶！
    addMesh(grp, new THREE.CylinderGeometry(3.35, 3.58, 0.22, 8), sanctuaryMats.stoneLight, [0, yMid + 0.12 + 0.11, 2.6], [0, Math.PI / 8, 0]);
    addMesh(grp, new THREE.CylinderGeometry(2.42, 2.42, 0.28, 24), sanctuaryMats.celadonTile, [0, yMid + 0.12 + 0.14, 2.6]);
    addMesh(grp, new THREE.CylinderGeometry(1.26, 1.26, 0.34, 20), sanctuaryMats.stoneLight, [0, yMid + 0.12 + 0.17, 2.6]);
    registerWalkablePlatform(grp, { x: 0, z: 2.6, width: 6.4, depth: 6.4, topY: yMid + 0.42, baseY: yMid + 0.12 });
    addIncenseBurner(grp, toWorld, 0, yMid + 0.46, 2.6, aIdx * 1.7 + 0.5);
    pushCol(0, yMid - 0.1, 2.6, 1.85, 2.05, 1.85);

    for (const side of [-1, 1]) {
      const bx = side * 9.0, bz = 3.2;
      box(grp, [4.4, 1.60, 4.4], [bx, yMid + 0.80, bz], sanctuaryMats.stoneBase);
      box(grp, [4.65, 0.20, 4.65], [bx, yMid + 1.65, bz], sanctuaryMats.stoneLight);
      for (const px of [-1.65, 1.65]) {
        for (const pz of [-1.65, 1.65]) {
          beam(grp, [bx + px, yMid + 1.75, bz + pz], [bx + px, yMid + 4.65, bz + pz], 0.115, sanctuaryMats.cypressDark, 8);
        }
      }
      if (side < 0) {
        addMesh(grp, new THREE.CylinderGeometry(0.40, 0.60, 1.0, 12), sanctuaryMats.bronze, [bx, yMid + 3.20, bz]);
      } else {
        addMesh(grp, new THREE.CylinderGeometry(0.54, 0.54, 0.84, 12), sanctuaryMats.vermilion, [bx, yMid + 3.22, bz], [0, 0, Math.PI * 0.5]);
      }
      roof(grp, 5.6, 5.6, 2.05, [bx, yMid + 4.62, bz], mats, sanctuaryMats.celadonTile);
      pushCol(bx, yMid - 0.1, bz, 4.6, 6.6, 4.6);
    }

    // (C) 东西配殿（「三官殿」 & 「丹房道院」，檐高 3.65m / 隔扇大门 2.65m + 实心碰撞！）
    for (const side of [-1, 1]) {
      const wx0 = side * 10.2, wz0 = -3.4;
      box(grp, [4.4, 0.42, 7.6], [wx0, yMid + 0.21, wz0], sanctuaryMats.stoneBase);
      box(grp, [4.0, 3.65, 7.2], [wx0, yMid + 2.24, wz0], sanctuaryMats.plasterWall);
      for (const dz of [-2.4, 0, 2.4]) {
        addMullionedWindowOrDoor(grp, {
          width: 1.48,
          height: dz === 0 ? 2.65 : 1.56,
          pos: [wx0 - side * 2.02, yMid + (dz === 0 ? 1.76 : 2.30), wz0 + dz],
          rotY: -side * Math.PI * 0.5,
          isDoor: dz === 0,
          bays: 3,
        });
      }
      addFramedPlaque(grp, [wx0 - side * 2.08, yMid + 3.45, wz0], 1.75, 0.44, -side * Math.PI * 0.5, side < 0 ? '三官寶殿' : '太虛丹房');
      const r = roof(grp, 7.8, 5.2, 1.85, [wx0, yMid + 4.08, wz0], mats, sanctuaryMats.celadonTile);
      r.rotation.y = Math.PI * 0.5;
      pushCol(wx0, yMid - 0.1, wz0, 4.5, 5.4, 7.6);
    }

    // 东隅古银杏与西隅望云古柏
    buildAncientGnarledGinkgo(grp, 12.1, yRear, -9.4, 0.84, 50 + aIdx * 9);
    buildSanctuaryAncientTree(grp, -12.1, yRear, -9.4, { kind: 'cypress', scale: 0.86, seed: 80 + aIdx * 13 });

    // (D) 第二进宏大可步入主殿：重檐九脊青绿琉璃歇山顶「三清宝殿」（中空四壁 + 4.2m 大敞朱门 + 三清尊神 + 太极八卦地雕 + 全套防穿模！）
    const hallZ = -8.8;
    const platW = 17.6, platD = 11.0;
    const hallW = 15.6, hallD = 8.8, hallH = 4.65;
    const doorOpenW = 4.2;
    const sideWallW = (hallW - doorOpenW) * 0.5;
    const sideWallX = (doorOpenW + sideWallW) * 0.5;
    const dWt = 0.42;

    box(grp, [platW, 0.86, platD], [0, yRear + 0.43, hallZ], sanctuaryMats.stoneLight);
    box(grp, [platW - 0.6, 0.42, platD - 0.6], [0, yRear + 0.43, hallZ], sanctuaryMats.marbleWarm);
    addStoneBalustradeRun(grp, [-platW * 0.5 + 0.25, hallZ + platD * 0.5 - 0.15], [-2.7, hallZ + platD * 0.5 - 0.15], yRear + 0.86, 2.4);
    addStoneBalustradeRun(grp, [2.7, hallZ + platD * 0.5 - 0.15], [platW * 0.5 - 0.25, hallZ + platD * 0.5 - 0.15], yRear + 0.86, 2.4);

    const hallFloorY = yRear + 0.86;
    registerWalkablePlatform(grp, { x: 0, z: hallZ, width: platW, depth: platD, topY: hallFloorY, baseY: yRear });
    buildSongSteppedApproach(grp, {
      x: 0,
      zStart: hallZ + platD * 0.5 - 0.05,
      yStart: hallFloorY,
      zEnd: hallZ + platD * 0.5 + 1.55,
      yEnd: yRear + 0.08,
      width: 4.8,
      withSpiritWay: false,
      stepMat: sanctuaryMats.stoneLight,
      railMat: sanctuaryMats.marbleWarm,
    });
    // 中空大殿四壁 + 大敞朱漆雕花门扇
    box(grp, [hallW, hallH, dWt], [0, hallFloorY + hallH * 0.5, hallZ - hallD * 0.5 + dWt * 0.5], sanctuaryMats.plasterWall);
    box(grp, [dWt, hallH, hallD], [-hallW * 0.5 + dWt * 0.5, hallFloorY + hallH * 0.5, hallZ], sanctuaryMats.plasterWall);
    box(grp, [dWt, hallH, hallD], [hallW * 0.5 - dWt * 0.5, hallFloorY + hallH * 0.5, hallZ], sanctuaryMats.plasterWall);
    for (const side of [-1, 1]) {
      box(grp, [sideWallW, hallH, dWt], [side * sideWallX, hallFloorY + hallH * 0.5, hallZ + hallD * 0.5 - dWt * 0.5], sanctuaryMats.plasterWall);
    }
    box(grp, [doorOpenW, 1.25, dWt], [0, hallFloorY + hallH - 0.625, hallZ + hallD * 0.5 - dWt * 0.5], sanctuaryMats.vermilion);
    addOpenCarvedDoors(grp, { cx: 0, floorY: hallFloorY, doorZ: hallZ + hallD * 0.5 - dWt * 0.5, openWidth: doorOpenW - 0.2, doorHeight: 3.35, inwardSign: -1 });
    furnishDaoistSanqingHall(grp, {
      cx: 0,
      floorY: hallFloorY,
      cz: hallZ,
      width: hallW - 0.4,
      depth: hallD - 0.4,
      height: hallH,
      plaqueMat: getPlaqueMaterial(spec.id === 'yunshuo-beiji-abbey' ? '玄天上帝' : '道法自然'),
      withPointLight: aIdx < 4,
      statueScale: 1.05,
      sanqingVariant: spec.id === 'yunshuo-beiji-abbey' ? 'zhenwu' : (aIdx % 2 === 0 ? 'imperial' : 'mountain'),
      colliders,
      colliderTransform: colTx,
    });
    for (const cx0 of [-7.8, -5.0, -2.3, 2.3, 5.0, 7.8]) {
      for (const cz0 of [hallZ - hallD * 0.5 - 0.35, hallZ + hallD * 0.5 + 0.35]) {
        beam(grp, [cx0, hallFloorY, cz0], [cx0, hallFloorY + hallH - 0.12, cz0], 0.16, sanctuaryMats.vermilion, 8);
      }
    }
    box(grp, [hallW + 1.0, 0.24, hallD + 1.1], [0, hallFloorY + hallH + 0.08, hallZ], sanctuaryMats.cypressDark);
    for (const wx1 of [-hallW * 0.36, hallW * 0.36]) {
      addMullionedWindowOrDoor(grp, {
        width: 1.95,
        height: 1.85,
        pos: [wx1, hallFloorY + 2.32, hallZ + hallD * 0.5 + 0.06],
        isDoor: false,
        bays: 4,
      });
    }
    addFramedPlaque(grp, [0, hallFloorY + hallH - 0.50, hallZ + hallD * 0.5 + 0.12], 2.55, 0.62, 0, '三清寶殿');
    roof(grp, hallW + 3.4, hallD + 3.2, 2.05, [0, hallFloorY + hallH - 0.06, hallZ], mats, sanctuaryMats.celadonTile);

    // 上层「三清重阁」
    box(grp, [hallW * 0.78, 2.25, hallD * 0.76], [0, hallFloorY + hallH + 1.55, hallZ], sanctuaryMats.cypressDark);
    for (const ux of [-hallW * 0.24, 0, hallW * 0.24]) {
      addMullionedWindowOrDoor(grp, {
        width: 1.80,
        height: 1.35,
        pos: [ux, hallFloorY + hallH + 1.58, hallZ + hallD * 0.38 + 0.04],
        isDoor: false,
        bays: 4,
      });
    }
    addFramedPlaque(grp, [0, hallFloorY + hallH + 2.32, hallZ + hallD * 0.38 + 0.12], 2.65, 0.64, 0, '三清寶殿');
    roof(grp, hallW + 1.2, hallD + 1.8, 3.15, [0, hallFloorY + hallH + 2.58, hallZ], mats, sanctuaryMats.celadonTile);

    // (D2) 第三进宏伟可步入后阁：重檐青绿琉璃「玉皇宝阁」（敞门入内可拜玉皇大帝与万寿道藏经橱！）
    const bHallZ = -20.6;
    const bPlatW = 15.8, bPlatD = 9.0;
    const bW = 14.0, bD = 7.6, bH = 4.20;
    const bDoorW = 3.6;
    const bSideW = (bW - bDoorW) * 0.5;
    const bSideX = (bDoorW + bSideW) * 0.5;
    box(grp, [bPlatW, 0.80, bPlatD], [0, yBack + 0.40, bHallZ], sanctuaryMats.stoneLight);
    const backHallFloorY = yBack + 0.80;
    registerWalkablePlatform(grp, { x: 0, z: bHallZ, width: bPlatW, depth: bPlatD, topY: backHallFloorY, baseY: yBack });
    buildSongSteppedApproach(grp, {
      x: 0,
      zStart: bHallZ + bPlatD * 0.5 - 0.05,
      yStart: backHallFloorY,
      zEnd: bHallZ + bPlatD * 0.5 + 1.35,
      yEnd: yBack + 0.08,
      width: 4.2,
      withSpiritWay: false,
      stepMat: sanctuaryMats.stoneLight,
      railMat: sanctuaryMats.marbleWarm,
    });
    box(grp, [bW, bH, dWt], [0, backHallFloorY + bH * 0.5, bHallZ - bD * 0.5 + dWt * 0.5], sanctuaryMats.plasterWall);
    box(grp, [dWt, bH, bD], [-bW * 0.5 + dWt * 0.5, backHallFloorY + bH * 0.5, bHallZ], sanctuaryMats.plasterWall);
    box(grp, [dWt, bH, bD], [bW * 0.5 - dWt * 0.5, backHallFloorY + bH * 0.5, bHallZ], sanctuaryMats.plasterWall);
    for (const side of [-1, 1]) {
      box(grp, [bSideW, bH, dWt], [side * bSideX, backHallFloorY + bH * 0.5, bHallZ + bD * 0.5 - dWt * 0.5], sanctuaryMats.plasterWall);
    }
    box(grp, [bDoorW, 1.05, dWt], [0, backHallFloorY + bH - 0.525, bHallZ + bD * 0.5 - dWt * 0.5], sanctuaryMats.vermilion);
    addOpenCarvedDoors(grp, { cx: 0, floorY: backHallFloorY, doorZ: bHallZ + bD * 0.5 - dWt * 0.5, openWidth: bDoorW - 0.2, doorHeight: 3.10, inwardSign: -1 });
    furnishRearSanctumHall(grp, {
      cx: 0,
      floorY: backHallFloorY,
      cz: bHallZ,
      width: bW - 0.4,
      depth: bD - 0.4,
      height: bH,
      mode: 'yuhuang',
      withPointLight: aIdx < 3,
      colliders,
      colliderTransform: colTx,
    });
    for (const bx0 of [-6.8, -3.6, -2.0, 2.0, 3.6, 6.8]) {
      beam(grp, [bx0, backHallFloorY, bHallZ + bD * 0.5 + 0.25], [bx0, backHallFloorY + bH, bHallZ + bD * 0.5 + 0.25], 0.15, sanctuaryMats.vermilion, 8);
    }
    roof(grp, bW + 3.0, bD + 2.8, 1.85, [0, backHallFloorY + bH - 0.05, bHallZ], mats, sanctuaryMats.celadonTile);
    box(grp, [bW * 0.80, 2.65, bD * 0.78], [0, backHallFloorY + bH + 1.85, bHallZ], sanctuaryMats.cypressDark);
    for (const ux of [-3.2, 0, 3.2]) {
      addMullionedWindowOrDoor(grp, { width: 1.75, height: 1.45, pos: [ux, backHallFloorY + bH + 1.88, bHallZ + bD * 0.39 + 0.04], isDoor: false, bays: 4 });
    }
    addFramedPlaque(grp, [0, backHallFloorY + bH + 2.95, bHallZ + bD * 0.39 + 0.12], 2.50, 0.62, 0, '玉皇寶閣');
    roof(grp, bW + 1.2, bD + 1.6, 3.05, [0, backHallFloorY + bH + 3.10, bHallZ], mats, sanctuaryMats.celadonTile);

    // 宫外苍松、玄门古柏、丹枫与翠竹掩映
    if (pine && branches) {
      for (const [ox, oz, sc] of [[-16.4, 9.2, 1.42], [16.6, 8.6, 1.36], [-17.0, -8.8, 1.48], [17.0, -9.0, 1.45]]) {
        const [pwx, pwz] = toWorld(ox, oz);
        const pwy = groundAt(pwx, pwz);
        if (pwy > 4) pine(root, pwx, pwy - 0.12, pwz, sc, mats, branches);
      }
    }
    for (const [ox, oz, kind, sc, sd] of [
      [15.8, 1.8, 'cypress', 1.08, 5],
      [-15.6, -14.2, 'camphor', 1.06, 6],
      [15.6, -14.4, 'maple', 1.02, 7],
    ]) {
      const [twx, twz] = toWorld(ox, oz);
      const twy = groundAt(twx, twz);
      if (twy > 4) {
        buildSanctuaryAncientTree(staticGroup, twx, twy - 0.12, twz, { kind, scale: sc, seed: 120 + aIdx * 17 + sd });
      }
    }
    const [bamX, bamZ] = toWorld(-16.2, 1.5);
    if (groundAt(bamX, bamZ) > 4) {
      addSongBambooClump(staticGroup, bamX, bamZ, 680 + aIdx * 19, mats, groundAt, detailScale);
    }

    buildPilgrimMountainTrail(ax, az, baseY + yFore, yaw, 20 + aIdx);

    for (let t = 0; t < 3; t++) {
      const taoist = buildSongFigure({
        role: t < 2 ? 'taoist' : 'scholar',
        carrying: false,
        hat: false,
        scale: 1.02,
        seed: 810 + aIdx * 13 + t,
      });
      // 严避中央 r=3.58 太极八卦丹墀 (0, 2.6) 且精确对齐中庭青石台面 yMid + 0.12（彻底根除陷足圆台与偏浮！）
      const lx = t === 0 ? -4.4 : (t === 1 ? 4.4 : 1.8);
      const lz = t === 0 ? 2.2 : (t === 1 ? 3.2 : 5.8);
      const [twx, twz] = toWorld(lx, lz);
      taoist.position.set(twx, baseY + yMid + 0.12, twz);
      taoist.rotation.y = yaw + (t === 2 ? 0 : Math.PI) + (t - 1) * 0.3;
      root.add(taoist);
      placedFigures.push(taoist);
    }

    // 三清宝殿 + 玉皇宝阁 + 四周院墙全套精确 OBB 防穿模碰撞体（两座大殿皆开放敞门自由步入且室内外 100% 不可穿墙！）
    pushCol(0, yRear - 0.3, hallZ, platW - 0.4, 0.96, platD - 0.4);
    pushCol(0, hallFloorY - 0.05, hallZ - hallD * 0.5 + dWt * 0.5, hallW, hallH + 0.25, 0.62);
    pushCol(-hallW * 0.5 + dWt * 0.5, hallFloorY - 0.05, hallZ, 0.62, hallH + 0.25, hallD);
    pushCol(hallW * 0.5 - dWt * 0.5, hallFloorY - 0.05, hallZ, 0.62, hallH + 0.25, hallD);
    pushCol(-sideWallX, hallFloorY - 0.05, hallZ + hallD * 0.5 - dWt * 0.5, sideWallW, hallH + 0.25, 0.62);
    pushCol(sideWallX, hallFloorY - 0.05, hallZ + hallD * 0.5 - dWt * 0.5, sideWallW, hallH + 0.25, 0.62);
    pushCol(0, hallFloorY + hallH - 0.1, hallZ, hallW + 1.2, 6.8, hallD + 1.2);
    // 第三进玉皇宝阁台基与分片四壁碰撞体
    pushCol(0, yBack - 0.3, bHallZ, bPlatW - 0.4, 0.92, bPlatD - 0.4);
    pushCol(0, backHallFloorY - 0.05, bHallZ - bD * 0.5 + dWt * 0.5, bW, bH + 0.25, 0.62);
    pushCol(-bW * 0.5 + dWt * 0.5, backHallFloorY - 0.05, bHallZ, 0.62, bH + 0.25, bD);
    pushCol(bW * 0.5 - dWt * 0.5, backHallFloorY - 0.05, bHallZ, 0.62, bH + 0.25, bD);
    pushCol(-bSideX, backHallFloorY - 0.05, bHallZ + bD * 0.5 - dWt * 0.5, bSideW, bH + 0.25, 0.62);
    pushCol(bSideX, backHallFloorY - 0.05, bHallZ + bD * 0.5 - dWt * 0.5, bSideW, bH + 0.25, 0.62);
    pushCol(0, backHallFloorY + bH - 0.1, bHallZ, bW + 1.0, 6.4, bD + 1.0);
    // 道宫外圈围墙碰撞体
    pushCol(-9.0, yMid, 8.1, 9.2, 3.2, 0.68);
    pushCol(9.0, yMid, 8.1, 9.2, 3.2, 0.68);
    pushCol(-13.6, yMid, 2.4, 0.68, 3.4, 11.6);
    pushCol(13.6, yMid, 2.4, 0.68, 3.4, 11.6);
    pushCol(-13.6, yRear, -9.1, 0.68, 3.5, 12.4);
    pushCol(13.6, yRear, -9.1, 0.68, 3.5, 12.4);
    pushCol(-13.2, yBack, -20.6, 0.68, 3.5, 11.4);
    pushCol(13.2, yBack, -20.6, 0.68, 3.5, 11.4);
    pushCol(0, yBack, -26.0, 27.0, 3.5, 0.68);
    groundAt.collisionGuard?.registerObstacle({
      x: ax,
      z: az,
      width: 29.0,
      depth: 40.0,
      yaw,
      kind: 'abbey-compound',
      ref: grp,
    });
    abbeys.push({ id: spec.id, name: spec.name, x: ax, y: baseY, z: az, yaw, yRear, hallFloorY, yBack, backHallFloorY, enterable: true });
    placedSites.push({ kind: 'abbey', scrollX: Math.round(worldToScrollX(ax)), x: ax, z: az, houses: 9 });
  }

  // ============================================================================
  // 3. 五处幽谷山村（翠竹掩映柴扉民居、古井石磨与贴地山径）
  // ============================================================================
  for (let vIdx = 0; vIdx < ALPINE_VILLAGE_SPECS.length; vIdx++) {
    const vSpec = ALPINE_VILLAGE_SPECS[vIdx];
    const vSpot = findBestMountainSpot(vSpec.cx, vSpec.cz, 28, 20, vSpec.yaw, 26, 6.5, 16.0);
    const vCx = vSpot ? vSpot.x : vSpec.cx;
    const vCz = vSpot ? vSpot.z : vSpec.cz;
    const centerGround = groundAt(vCx, vCz);
    if (centerGround < 6.5) continue;

    let builtCount = 0;
    const builtPositions = [];
    const cV = Math.cos(vSpec.yaw), sV = Math.sin(vSpec.yaw);
    const toVillageWorld = (lx, lz) => [vCx + lx * cV + lz * sV, vCz - lx * sV + lz * cV];
    const rawTrailPts = [
      toVillageWorld(-16, 0.8),
      toVillageWorld(0, 1.4),
      toVillageWorld(16, 0.8),
    ];
    groundAt.collisionGuard?.registerRoadPolyline(rawTrailPts,1.85);
    vSpec.offsets.forEach(([ox, oz, sc, rotOff], hIdx) => {
      const c = Math.cos(vSpec.yaw), s = Math.sin(vSpec.yaw);
      const hx = vCx + ox * c + oz * s;
      const hz = vCz - ox * s + oz * c;
      if (groundAt.isNearWaterfall?.(hx, hz, 12)) return;
      const fp = sampleFootprint(hx, hz, 5.2 * sc, 4.2 * sc, vSpec.yaw + rotOff);
      if (fp.min < 5.5 || fp.delta > 4.6) return;
      const variant = (hIdx + vIdx) % 3 === 0 ? 0 : 1;
      let rec = null;
      try {
        rec = house(
          staticGroup, hx, hz, sc, mats, colliders, groundAt,
          vSpec.yaw + rotOff, 2.35, variant,
          { courtyardScale: 0.81 },
        );
      } catch {
        try {
          rec = house(
            staticGroup, hx, hz, sc, mats, colliders, groundAt,
            vSpec.yaw + rotOff, 2.65, variant,
            { skipCourtyard: true },
          );
        } catch { }
      }
      if (rec) {
        buildings.push(rec);
        builtPositions.push([rec.group.position.x, rec.group.position.z]);
        builtCount++;
      }
    });

    if (builtCount >= 2) {
      if (groundAt.collisionGuard) {
        const chains = groundAt.collisionGuard.routeRoadSamples(rawTrailPts, 1.85, groundAt, {
          minGround: 5.0,
          yOffset: 0.06,
          stepLen: 1.6,
          pad: 0.5,
        });
        for (const chain of chains) {
          const roadMesh = ribbon(staticGroup, chain, 1.85, mats.dirtRoad, 0, 1);
          roads.push({ mesh: roadMesh, samples: chain, width: 1.85 });
        }
        groundAt.collisionGuard.syncRoads();
      } else {
        const pathPts = rawTrailPts.map(([px, pz]) => [px, groundAt(px, pz) + 0.06, pz]);
        const roadMesh = ribbon(staticGroup, pathPts, 1.85, mats.dirtRoad, 0, 1);
        roads.push({ mesh: roadMesh, samples: pathPts, width: 1.85 });
      }

      const [wellX, wellZ] = toVillageWorld(2.5, 1.2);
      const wellY = groundAt(wellX, wellZ);
      if (!groundAt.collisionGuard?.pointInObstacle(wellX, wellZ, 0.6)) {
        addMesh(staticGroup, new THREE.CylinderGeometry(0.68, 0.74, 0.65, 10), sanctuaryMats.stoneBase, [wellX, wellY + 0.30, wellZ]);
        colliders.push({type:'box',tag:'hamlet-well',min:[wellX-.7,wellY-.025,wellZ-.74],
          max:[wellX+.7,wellY+.625,wellZ+.74]});
      }
      addSongBambooClump(staticGroup, vCx - 18, vCz - 6, 750 + vIdx * 13, mats, groundAt, detailScale);
      if (pine && branches) {
        const py = groundAt(vCx + 18, vCz - 8);
        if (py > 5) pine(root, vCx + 18, py - 0.1, vCz - 8, 1.25, mats, branches);
      }

      const [vilX, vilZ] = toVillageWorld(-1.5, 1.6);
      if (!groundAt.collisionGuard?.pointInObstacle(vilX, vilZ, 0.55, 'walker')) {
        const villager = buildSongFigure({ role: 'farmer', carrying: vIdx % 2 === 0, hat: true, scale: 1.0, seed: 990 + vIdx * 11 });
        villager.position.set(vilX, groundAt(vilX, vilZ) + 0.02, vilZ);
        villager.rotation.y = vSpec.yaw + 0.5;
        root.add(villager);
        placedFigures.push(villager);
      }

      // 幽谷山村出山盘道：择村口低处无遮挡方向铺设青石砂砾盘山支线，直通山下平坝与主干路网
      const exitCandidates = [
        [toVillageWorld(0, 14.5), [sV, cV]],
        [toVillageWorld(-22, 1.0), [-cV, sV]],
        [toVillageWorld(22, 1.0), [cV, -sV]],
        [toVillageWorld(0, -14.5), [-sV, -cV]],
      ];
      let bestExit = null;
      let bestExitG = Infinity;
      for (const [[ex, ez], [edx, edz]] of exitCandidates) {
        const eg = groundAt(ex, ez);
        if (eg < 3.5 || eg > centerGround + 1.8) continue;
        if (pointNearAnyBuilding(ex, ez, 4.2)) continue;
        if (groundAt.collisionGuard?.pointInObstacle(ex, ez, 2.2)) continue;
        if (eg < bestExitG) {
          bestExitG = eg;
          bestExit = { ex, ez, eg, edx, edz };
        }
      }
      if (bestExit) {
        traceDescendingMountainTrail(
          bestExit.ex,
          bestExit.ez,
          bestExit.eg + 0.12,
          bestExit.edx,
          bestExit.edz,
          {
            width: 2.15,
            roadMat: mats.gravelRoad ?? mats.dirtRoad,
            seed: 40 + vIdx,
            avoidCenter: [vCx, vCz],
            avoidRadius: 11.5,
            withRestPavilion: true,
            walkerRole: 'farmer',
            maxSteps: 150,
          },
        );
      }

      alpineVillages.push({ id: vSpec.id, name: vSpec.name, x: vCx, y: centerGround, z: vCz, houses: builtCount, builtPositions });
      placedSites.push({ kind: 'village', scrollX: Math.round(worldToScrollX(vCx)), x: vCx, z: vCz, houses: builtCount });
    }
  }

  // ============================================================================
  // 4. 六处绝壁松风揽胜台（斧劈山岩基座 + 悬挑飞檐歇山揽胜亭 + 汉白玉石栏 + 松下石弈高士）
  // ============================================================================
  for (let oIdx = 0; oIdx < SCENIC_OVERLOOK_SPECS.length; oIdx++) {
    const spec = SCENIC_OVERLOOK_SPECS[oIdx];
    const fit = findBestMountainSpot(spec.x, spec.z, 10.5, 11.5, spec.yaw, 28, 5.2, 12.5);
    if (!fit) continue;

    const ox = fit.x, oz = fit.z, yaw = spec.yaw;
    const cYaw = Math.cos(yaw), sYaw = Math.sin(yaw);
    const toOverlookWorld = (lx, lz) => [ox + lx * cYaw + lz * sYaw, oz - lx * sYaw + lz * cYaw];
    let ovMinG = fit.min, ovMaxG = fit.max;
    for (const lx of [-4.8, 0, 4.8]) {
      for (const lz of [-4.8, 0, 5.8]) {
        const [pwx, pwz] = toOverlookWorld(lx, lz);
        const g = groundAt(pwx, pwz);
        ovMinG = Math.min(ovMinG, g);
        ovMaxG = Math.max(ovMaxG, g);
      }
    }
    const deckY = ovMaxG + 0.34;
    groundAt.addPavedZone?.(ox - 9.0, ox + 9.0, oz - 9.0, oz + 9.0);

    const grp = new THREE.Group();
    grp.name = spec.id;
    grp.position.set(ox, deckY, oz);
    grp.rotation.y = yaw;
    staticGroup.add(grp);

    // 自然收分条石护崖高台 + 斧劈山石群（实测四角山坡最低与最高标高，0% 埋台、0% 悬空！）
    const drop = clamp(deckY - ovMinG + 2.4, 2.0, 18.5);
    addBatteredBrickBlock(grp, [9.0, drop, 7.6], [0, -drop * 0.5, -0.4], wallKitMats.northAshlarBrick, { batterRatio: 0.84, uvTileMeters: 2.15 });
    addCraggyCliffBoulders(grp, 0, -Math.min(drop * 0.62, 4.2), -0.4, { count: 8, spreadX: 4.8, spreadZ: 3.8, scale: 2.15, seed: 300 + oIdx * 11 });
    box(grp, [9.4, 0.22, 10.4], [0, 0.11, 0.8], sanctuaryMats.stoneBase);
    box(grp, [8.8, 0.14, 4.2], [0, 0.24, 3.8], sanctuaryMats.cedarWarm);

    for (const sx of [-3.6, -1.2, 1.2, 3.6]) {
      const worldFootX = ox + sx * cYaw + 1.6 * sYaw;
      const worldFootZ = oz - sx * sYaw + 1.6 * cYaw;
      const cliffY = groundAt(worldFootX, worldFootZ) - 0.8 - deckY;
      beam(grp, [sx, Math.min(-1.8, cliffY), 1.4], [sx, 0.05, 5.4], 0.12, sanctuaryMats.cypressDark, 6);
      beam(grp, [sx, Math.min(-0.9, cliffY * 0.5), 1.2], [sx, 0.05, 3.2], 0.095, sanctuaryMats.cedarWarm, 5);
    }

    // 美人靠朱漆凭栏
    const railZ = 5.75;
    beam(grp, [-4.4, 1.02, railZ], [4.4, 1.02, railZ], 0.065, sanctuaryMats.vermilion, 6);
    box(grp, [8.6, 0.14, 0.38], [0, 0.48, railZ - 0.14], sanctuaryMats.cedarWarm);
    for (const side of [-1, 1]) {
      beam(grp, [side * 4.4, 1.02, -3.8], [side * 4.4, 1.02, railZ], 0.065, sanctuaryMats.vermilion, 6);
      for (const rz of [-3.6, -1.2, 1.2, 3.6, railZ]) {
        beam(grp, [side * 4.4, 0.12, rz], [side * 4.4, 1.12, rz], 0.07, sanctuaryMats.vermilion, 6);
      }
    }
    for (let rx = -3.3; rx <= 3.31; rx += 2.2) {
      beam(grp, [rx, 0.12, railZ], [rx, 1.12, railZ], 0.07, sanctuaryMats.vermilion, 6);
    }

    // 九脊歇山飞檐揽胜亭
    const pavZ = -0.8;
    for (const px of [-2.2, 2.2]) {
      for (const pz of [pavZ - 2.2, pavZ + 2.2]) {
        beam(grp, [px, 0.22, pz], [px, 3.38, pz], 0.115, sanctuaryMats.vermilion, 8);
      }
    }
    addFramedPlaque(grp, [0, 3.08, pavZ + 2.22], 1.75, 0.44);
    roof(grp, 6.2, 6.2, 2.05, [0, 3.38, pavZ], mats, sanctuaryMats.slateTile);

    // 石弈棋枰与摩崖碑刻
    addMesh(grp, new THREE.CylinderGeometry(0.62, 0.56, 0.62, 8), sanctuaryMats.stoneLight, [0, 0.52, pavZ]);
    for (const sa of [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5]) {
      addMesh(grp, new THREE.CylinderGeometry(0.22, 0.24, 0.42, 8), sanctuaryMats.stoneLight, [Math.cos(sa) * 1.05, 0.42, pavZ + Math.sin(sa) * 1.05]);
    }
    box(grp, [1.18, 0.36, 0.56], [-3.4, 0.40, -2.6], sanctuaryMats.stoneDark);
    box(grp, [0.92, 2.05, 0.26], [-3.4, 1.55, -2.6], sanctuaryMats.stoneLight);
    addMesh(grp, new THREE.CylinderGeometry(0.52, 0.52, 0.28, 8), sanctuaryMats.stoneLight, [-3.4, 2.58, -2.6], [0, 0, Math.PI * 0.5]);

    if (pine && branches) {
      const px = ox + cYaw * 5.6 - sYaw * 2.2;
      const pz = oz - sYaw * 5.6 - cYaw * 2.2;
      const py = groundAt(px, pz);
      if (py > 4) pine(root, px, py - 0.1, pz, 1.38, mats, branches);
    }

    const scholar1 = buildSongFigure({ role: 'scholar', carrying: false, hat: false, scale: 1.04, seed: 1120 + oIdx * 11 });
    scholar1.position.set(ox - cYaw * 1.1 + sYaw * 4.6, deckY + 0.30, oz + sYaw * 1.1 + cYaw * 4.6);
    scholar1.rotation.y = yaw + 0.08;
    root.add(scholar1);
    placedFigures.push(scholar1);

    const guest2 = buildSongFigure({ role: oIdx % 2 === 0 ? 'taoist' : 'monk', carrying: false, hat: false, scale: 1.02, seed: 1180 + oIdx * 11 });
    guest2.position.set(ox + cYaw * 1.2 + sYaw * 4.4, deckY + 0.30, oz - sYaw * 1.2 + cYaw * 4.4);
    guest2.rotation.y = yaw - 0.18;
    root.add(guest2);
    placedFigures.push(guest2);

    // 揽胜台背坡入口石阶方坪 + 登山游步道衔接山下路网
    const [backWx, backWz] = toOverlookWorld(0, -7.8);
    const backG = groundAt(backWx, backWz);
    const stairDropY = Math.min(deckY - 0.12, Math.max(deckY - 2.2, backG + 0.16));
    const ovStairGrp = new THREE.Group();
    ovStairGrp.position.set(ox, 0, oz);
    ovStairGrp.rotation.y = yaw + Math.PI;
    staticGroup.add(ovStairGrp);
    buildSongSteppedApproach(ovStairGrp, {
      x: 0,
      zStart: 4.35,
      yStart: deckY + 0.20,
      zEnd: 7.6,
      yEnd: stairDropY,
      width: 2.8,
      withSpiritWay: false,
    });
    const ovSkirt = Math.max(0.85, stairDropY - backG + 0.55);
    box(ovStairGrp, [3.6, ovSkirt, 2.2], [0, stairDropY - ovSkirt * 0.5, 8.2], sanctuaryMats.stoneBase);
    box(ovStairGrp, [3.3, 0.12, 1.9], [0, stairDropY + 0.06, 8.2], sanctuaryMats.stoneLight);
    registerWalkablePlatform(ovStairGrp, { x: 0, z: 0, width: 8.8, depth: 8.8, topY: deckY + 0.20 });
    registerWalkablePlatform(ovStairGrp, { x: 0, z: 8.2, width: 3.4, depth: 2.0, topY: stairDropY + 0.12 });

    // 揽胜亭仅保留亭盖高空碰撞体（地面观景平台与石阶 100% 开放可登临凭栏远眺！）
    colliders.push({
      type: 'box',
      min: [ox - 4.4, deckY + 2.75, oz - 4.4],
      max: [ox + 4.4, deckY + 5.6, oz + 4.4],
    });
    groundAt.collisionGuard?.registerObstacle({
      x: ox,
      z: oz,
      width: 10.2,
      depth: 11.2,
      yaw,
      kind: 'scenic-overlook',
      ref: grp,
    });

    const [ovTrailWx, ovTrailWz] = toOverlookWorld(0, -9.2);
    const ovTrailG = groundAt(ovTrailWx, ovTrailWz);
    if (ovTrailG > 2.2) {
      traceDescendingMountainTrail(
        ovTrailWx,
        ovTrailWz,
        Math.max(ovTrailG + 0.14, stairDropY - 0.08),
        -sYaw,
        -cYaw,
        {
          width: 2.05,
          roadMat: mats.flagstoneRoad,
          seed: 60 + oIdx,
          avoidCenter: [ox, oz],
          avoidRadius: 7.4,
          withRestPavilion: false,
          snapToExistingTrails: true,
          walkerRole: 'scholar',
          maxSteps: 360,
        },
      );
    }

    overlooks.push({ id: spec.id, name: spec.name, x: ox, y: deckY, z: oz });
    placedSites.push({ kind: 'pavilion', scrollX: Math.round(worldToScrollX(ox)), x: ox, z: oz, houses: 0 });
  }

  // 合并静态组前锁定全部山寺/道宫踏道与三级院坪世界矩阵，供徒步实时登阶！
  finalizeWalkableArchitectureSurfaces();
  consolidate(staticGroup);

  // WebGPU 原生 FBM 柔边檀香青烟精灵池（零硬边球体！）
  const PUFFS_PER_BURNER = 10;
  const incensePuffCount = incenseSources.length * PUFFS_PER_BURNER;
  let incenseSmokeSprite = null;
  let incenseSmokeAttrs = null;
  let incenseSmokeUniforms = null;
  if (incensePuffCount > 0) {
    const built = createVolumetricSmokePlumeSprite(incensePuffCount, {
      name: 'sanctuary-volumetric-incense-smoke',
    });
    incenseSmokeSprite = built.sprite;
    incenseSmokeAttrs = built.attributes;
    incenseSmokeUniforms = built.material.uniforms;
    const col = new THREE.Color(0xcbdad9);
    for (let i = 0; i < incensePuffCount; i++) {
      incenseSmokeAttrs.aSeed.setX(i, ((i * 0.6180339) % 1) * 19.3 + 1.1);
      incenseSmokeAttrs.aColor.setXYZ(i, col.r, col.g, col.b);
      incenseSmokeAttrs.aOpacity.setX(i, 0);
      incenseSmokeAttrs.aSize.setX(i, 0.5);
    }
    incenseSmokeAttrs.aSeed.needsUpdate = true;
    incenseSmokeAttrs.aColor.needsUpdate = true;
    root.add(incenseSmokeSprite);
  }

  let sanctuaryTime = 0;
  function update(dt) {
    if (!(dt > 0)) return;
    sanctuaryTime += dt;

    if (incenseSmokeAttrs && incenseSmokeUniforms) {
      const wind = getGlobalWindState();
      incenseSmokeUniforms.uTime.value = sanctuaryTime;
      const wPush = 0.45 + (wind.strength || 0.2) * 2.2;
      let idx = 0;
      for (let s = 0; s < incenseSources.length; s++) {
        const src = incenseSources[s];
        for (let k = 0; k < PUFFS_PER_BURNER; k++, idx++) {
          const frac = (sanctuaryTime * 0.24 + src.phase + k / PUFFS_PER_BURNER) % 1.0;
          const rise = Math.pow(frac, 0.90) * 3.8;
          const curl = 0.08 + frac * 0.34;
          const px = src.x + (wind.dirX || 0.7) * frac * frac * wPush + Math.sin(sanctuaryTime * 1.15 + k * 1.7 + src.phase) * curl;
          const pz = src.z + (wind.dirZ || 0.3) * frac * frac * wPush + Math.cos(sanctuaryTime * 0.95 + k * 2.1 + src.phase) * curl;
          const py = src.y + rise;
          const birth = THREE.MathUtils.smoothstep(frac, 0.0, 0.16);
          const fade = 1.0 - THREE.MathUtils.smoothstep(frac, 0.38, 1.0);
          const alpha = 0.34 * birth * fade * fade;
          const size = THREE.MathUtils.lerp(0.26, 1.08, Math.pow(frac, 0.78));
          incenseSmokeAttrs.position.setXYZ(idx, px, py, pz);
          incenseSmokeAttrs.aOpacity.setX(idx, alpha);
          incenseSmokeAttrs.aSize.setX(idx, size);
        }
      }
      incenseSmokeAttrs.position.needsUpdate = true;
      incenseSmokeAttrs.aOpacity.needsUpdate = true;
      incenseSmokeAttrs.aSize.needsUpdate = true;
    }

    for (const pw of pilgrimWalkers) {
      const cycle = pw.totalLen * 2;
      pw.progress = (pw.progress + dt * pw.speed) % cycle;
      pw.walkDist += dt * pw.speed;
      const forward = pw.progress <= pw.totalLen;
      const d = forward ? pw.progress : (cycle - pw.progress);
      let seg = pw.segs[0];
      for (const s of pw.segs) {
        if (d >= s.start && d <= s.start + s.len) { seg = s; break; }
      }
      const u = clamp((d - seg.start) / seg.len, 0, 1);
      const px = THREE.MathUtils.lerp(seg.a[0], seg.b[0], u);
      const py = THREE.MathUtils.lerp(seg.a[1], seg.b[1], u);
      const pz = THREE.MathUtils.lerp(seg.a[2], seg.b[2], u);
      const dirSign = forward ? 1 : -1;
      pw.group.position.set(px, py + 0.02, pz);
      pw.group.rotation.y = Math.atan2((seg.b[0] - seg.a[0]) * dirSign, (seg.b[2] - seg.a[2]) * dirSign);

      const stride = Math.sin(pw.walkDist * 2.4) * 0.25;
      if (pw.legs) {
        pw.legs[0].rotation.x = stride;
        pw.legs[1].rotation.x = -stride;
      }
      if (pw.arms) {
        pw.arms[0].rotation.x = -stride * 0.52;
        pw.arms[1].rotation.x = stride * 0.52;
      }
    }
  }

  return {
    root,
    staticGroup,
    temples,
    abbeys,
    alpineVillages,
    overlooks,
    mountainTrails,
    placedSites,
    dynamicExclusions: [...(incenseSmokeSprite ? [incenseSmokeSprite] : []), ...incenseWisps.map(w => w.group), ...pilgrimWalkers.map(p => p.group), ...placedFigures],
    update,
  };
}
