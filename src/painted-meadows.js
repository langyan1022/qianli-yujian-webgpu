import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldToScrollX } from './scroll-world.js';
import { SCENIC_RIVERSIDE_KNOLLS } from './plains-and-basins.js';
import { createPaintedMeadowTSLMaterial } from './tsl/terrain-foliage-node.js';

const TAU = Math.PI * 2;

// 全卷三大「千亩芳甸花海」权威坐标（与 song-shaders.js 远景山坡花斑罩染严格同源！）
export const GRAND_FLOWER_SEAS = Object.freeze([
  { id: 'qingxi-grand-flower-sea', name: '芳甸花海', x: -112, z: 886, rx: 158, rz: 112, clusters: 2200 },
  { id: 'dongjiao-brocade-sea', name: '东郊锦甸', x: 425, z: 945, rx: 132, rz: 96, clusters: 1250 },
  { id: 'canglang-cloud-sea', name: '沧浪花海', x: 2820, z: 945, rx: 145, rz: 102, clusters: 1300 },
]);

function hash2(a, b = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function stylizeBotanicalPart(geom, bottomHex, topHex, yMin = 0, yMax = 1, upwardNormalBlend = 0.72) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  }
  g.computeVertexNormals();
  const pos = g.attributes.position;
  const nrm = g.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const c0 = new THREE.Color(bottomHex);
  const c1 = new THREE.Color(topHex);
  const tmp = new THREE.Color();
  const span = Math.max(0.001, yMax - yMin);
  const vN = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < pos.count; i++) {
    const t = THREE.MathUtils.clamp((pos.getY(i) - yMin) / span, 0, 1);
    tmp.copy(c0).lerp(c1, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;

    vN.fromBufferAttribute(nrm, i).lerp(up, upwardNormalBlend).normalize();
    nrm.setXYZ(i, vN.x, vN.y, vN.z);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function mergeBotanicalParts(parts) {
  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  return merged;
}

function buildCurvedBlade(ox, oz, yaw, height, archReach, baseWidth, bottomHex, topHex) {
  const positions = [];
  const indices = [];
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const sideX = -sy, sideZ = cy;
  const stations = [
    [0.0, 1.0, 0.0],
    [0.36, 0.78, 0.16],
    [0.72, 0.42, 0.52],
    [1.0, 0.0, 1.0],
  ];

  for (let s = 0; s < stations.length; s++) {
    const [hFrac, wFrac, rFrac] = stations[s];
    const px = ox + cy * archReach * rFrac;
    const py = height * hFrac - archReach * 0.14 * rFrac * rFrac;
    const pz = oz + sy * archReach * rFrac;
    const hw = baseWidth * wFrac * 0.5;
    if (wFrac === 0) {
      positions.push(px, py, pz);
    } else {
      positions.push(px - sideX * hw, py, pz - sideZ * hw);
      positions.push(px + sideX * hw, py, pz + sideZ * hw);
    }
  }
  indices.push(
    0, 2, 1,
    1, 2, 3,
    2, 4, 3,
    3, 4, 5,
    4, 6, 5,
  );
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  return stylizeBotanicalPart(geom, bottomHex, topHex, 0, height, 0.82);
}

// 1. 近景清晰柔草与白茅荻穗丛
function createLushGrassTuftGeometry() {
  const parts = [];
  const bladeCount = 9;
  const tipPalette = [0x5c906f, 0x709c73, 0x54896c, 0x889464];
  for (let i = 0; i < bladeCount; i++) {
    const yaw = (i / bladeCount) * TAU + (i % 2 ? 0.24 : -0.18);
    const dist = (i % 3) * 0.095;
    const ox = Math.cos(yaw) * dist;
    const oz = Math.sin(yaw) * dist;
    const h = 0.44 + (i % 4) * 0.105;
    const reach = 0.19 + ((i + 1) % 3) * 0.085;
    const w = 0.076 + (i % 2) * 0.020;
    parts.push(buildCurvedBlade(ox, oz, yaw, h, reach, w, 0x3d6c4d, tipPalette[i % tipPalette.length]));
  }
  for (let s = 0; s < 2; s++) {
    const yaw = s * 2.7 + 0.6;
    const tx = Math.cos(yaw) * 0.16, tz = Math.sin(yaw) * 0.16;
    const stalk = new THREE.CylinderGeometry(0.008, 0.013, 0.72, 4, 1);
    stalk.rotateZ(-0.19);
    stalk.rotateY(-yaw);
    stalk.translate(tx * 0.5, 0.35, tz * 0.5);
    parts.push(stylizeBotanicalPart(stalk, 0x3e6b4e, 0x7b9668, 0, 0.72, 0.76));

    const plume = new THREE.SphereGeometry(0.040, 6, 5);
    plume.scale(0.82, 2.85, 0.82);
    plume.rotateZ(-0.30);
    plume.rotateY(-yaw);
    plume.translate(tx * 1.06, 0.72, tz * 1.06);
    parts.push(stylizeBotanicalPart(plume, 0xb4ab84, 0xdcd3ad, 0.62, 0.85, 0.68));
  }
  return mergeBotanicalParts(parts);
}

// 锐利微弯花瓣面片（2 三角面替代 40 三角面球体，兼顾北宋没骨花海清晰花瓣与 10× GPU 性能跃升！）
function buildCuppedPetalGeo(length = 0.09, halfW = 0.042, cup = 0.014) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([
    0, 0, 0,
    length * 0.52, cup, -halfW,
    length * 0.52, cup, halfW,
    length, cup * 0.45, 0,
  ]);
  const uv = new Float32Array([0.5, 0, 0, 0.5, 1, 0.5, 0.5, 1]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  g.computeVertexNormals();
  return g;
}

// 中远景（44m..165m）「没骨柔焦花草簇」几何：采用疏朗微弯草叶与细碎花星（严禁扁圆饼块！），远看呈柔和朦胧花草点缀，走近无缝衔接清晰花瓣！
function createSoftFocusFloraDabGeometry() {
  const parts = [];
  for (let k = 0; k < 6; k++) {
    const yaw = (k / 6) * TAU + (k % 2 ? 0.22 : -0.16);
    const rOff = (k % 2) * 0.08;
    parts.push(
      buildCurvedBlade(
        Math.cos(yaw) * rOff,
        Math.sin(yaw) * rOff,
        yaw,
        0.44 + (k % 3) * 0.09,
        0.21 + (k % 2) * 0.07,
        0.088,
        0x346247,
        0x669671,
      ),
    );
  }
  const specks = [
    [0.0, 0.54, 0.0, 0.088],
    [-0.17, 0.46, 0.11, 0.076],
    [0.18, 0.48, -0.10, 0.078],
    [-0.08, 0.42, -0.17, 0.070],
    [0.10, 0.43, 0.16, 0.072],
  ];
  for (const [dx, dy, dz, r] of specks) {
    for (let p = 0; p < 4; p++) {
      const a = (p / 4) * TAU + dx * 2.5;
      const petal = buildCuppedPetalGeo(r * 1.45, r * 0.56, r * 0.18);
      petal.rotateZ(0.18);
      petal.rotateY(a);
      petal.translate(dx, dy, dz);
      parts.push(stylizeBotanicalPart(petal, 0xd8dfd4, 0xffffff, 0.25, 0.62, 0.86));
    }
  }
  return mergeBotanicalParts(parts);
}

function addMultiPetalBloom(parts, cx, cy, cz, radius, nPetals, petalInnerHex, petalOuterHex, centerHex, tiltX = 0.16, tiltZ = 0.08) {
  const bloomParts = [];
  for (let p = 0; p < nPetals; p++) {
    const a = (p / nPetals) * TAU;
    const petal = buildCuppedPetalGeo(radius * 1.18, radius * 0.42, radius * 0.14);
    petal.rotateZ(0.16);
    petal.rotateY(a);
    bloomParts.push(stylizeBotanicalPart(petal, petalInnerHex, petalOuterHex, -0.05, 0.06, 0.68));
  }
  const disc = new THREE.OctahedronGeometry(radius * 0.30, 0);
  disc.scale(1, 0.46, 1);
  disc.translate(0, radius * 0.05, 0);
  bloomParts.push(stylizeBotanicalPart(disc, centerHex, centerHex, 0, 0.1, 0.65));

  const mergedBloom = mergeBotanicalParts(bloomParts);
  mergedBloom.rotateX(tiltX);
  mergedBloom.rotateZ(tiltZ);
  mergedBloom.translate(cx, cy, cz);
  parts.push(mergedBloom);
}

// 2. 宋画藤黄野甘菊丛
function createButtercupMeadowGeometry() {
  const parts = [];
  for (let b = 0; b < 6; b++) {
    const yaw = (b / 6) * TAU + 0.3;
    parts.push(buildCurvedBlade(Math.cos(yaw) * 0.08, Math.sin(yaw) * 0.08, yaw, 0.42 + (b % 2) * 0.10, 0.22, 0.072, 0x3d6c4d, 0x67956d));
  }
  const blooms = [
    [0.02, 0.62, 0.03, 0.142, 0.12, -0.08],
    [-0.19, 0.54, 0.12, 0.128, -0.18, 0.14],
    [0.18, 0.56, -0.11, 0.130, 0.15, 0.16],
    [-0.08, 0.46, -0.19, 0.116, -0.14, -0.18],
    [0.14, 0.48, 0.18, 0.120, 0.20, -0.12],
  ];
  for (const [bx, by, bz, r, tx, tz] of blooms) {
    const stem = new THREE.CylinderGeometry(0.010, 0.015, by, 3, 1);
    stem.translate(bx * 0.65, by * 0.5, bz * 0.65);
    parts.push(stylizeBotanicalPart(stem, 0x3c6848, 0x628d64, 0, by, 0.72));
    addMultiPetalBloom(parts, bx, by, bz, r, 6, 0xc28f36, 0xe4c26c, 0x6b401b, tx, tz);
  }
  // 纤柔绒毛蒲公英冠毛伞球（多枚放射纤薄羽绒瓣，告别多面体硬球）
  for (let p = 0; p < 6; p++) {
    const pa = (p / 6) * TAU;
    const plume = buildCuppedPetalGeo(0.11, 0.038, 0.016);
    plume.rotateZ(0.35);
    plume.rotateY(pa);
    plume.translate(-0.14, 0.64, -0.04);
    parts.push(stylizeBotanicalPart(plume, 0xc6be9f, 0xe8e1c8, 0.55, 0.73, 0.48));
  }
  return mergeBotanicalParts(parts);
}

// 3. 宋画蛤粉碎玉野兰与白苹野菊丛
function createWhiteDaisyMeadowGeometry() {
  const parts = [];
  for (let b = 0; b < 6; b++) {
    const yaw = (b / 6) * TAU + 0.15;
    parts.push(buildCurvedBlade(Math.cos(yaw) * 0.08, Math.sin(yaw) * 0.08, yaw, 0.40 + (b % 3) * 0.08, 0.20, 0.068, 0x3b6a4e, 0x649470));
  }
  const blooms = [
    [0.0, 0.65, 0.0, 0.152, 0.08, 0.06],
    [-0.21, 0.56, 0.09, 0.134, -0.16, 0.12],
    [0.20, 0.58, 0.10, 0.138, 0.18, -0.10],
    [0.05, 0.50, -0.21, 0.124, -0.12, -0.18],
    [-0.14, 0.47, -0.15, 0.118, -0.18, -0.10],
    [0.15, 0.45, 0.21, 0.115, 0.14, 0.18],
  ];
  for (const [bx, by, bz, r, tx, tz] of blooms) {
    const stem = new THREE.CylinderGeometry(0.010, 0.015, by, 3, 1);
    stem.translate(bx * 0.65, by * 0.5, bz * 0.65);
    parts.push(stylizeBotanicalPart(stem, 0x3a6649, 0x5f8b66, 0, by, 0.72));
    addMultiPetalBloom(parts, bx, by, bz, r, 7, 0xc7c1ac, 0xebe4cf, 0xc28e35, tx, tz);
  }
  return mergeBotanicalParts(parts);
}

// 4. 北宋石青/花青翠雀溪荪兰花穗丛
function createVioletMeadowGeometry() {
  const parts = [];
  for (let b = 0; b < 6; b++) {
    const yaw = (b / 6) * TAU + 0.42;
    parts.push(buildCurvedBlade(Math.cos(yaw) * 0.09, Math.sin(yaw) * 0.09, yaw, 0.40 + (b % 2) * 0.09, 0.21, 0.070, 0x386850, 0x5c8f76));
  }
  const spikes = [
    [0.0, 0.66, 0.0, 1.08],
    [-0.18, 0.58, 0.11, 0.96],
    [0.19, 0.60, -0.09, 0.98],
    [-0.10, 0.52, -0.18, 0.90],
    [0.12, 0.53, 0.17, 0.92],
    [0.02, 0.48, 0.22, 0.86],
  ];
  for (let i = 0; i < spikes.length; i++) {
    const [sx, sy, sz, sc] = spikes[i];
    const stem = new THREE.CylinderGeometry(0.009, 0.014, sy * 0.78, 3, 1);
    stem.translate(sx, sy * 0.39, sz);
    parts.push(stylizeBotanicalPart(stem, 0x37644c, 0x58866c, 0, sy, 0.72));

    for (let tier = 0; tier < 3; tier++) {
      const rFloret = (0.068 - tier * 0.011) * sc;
      const fy = sy * 0.68 + tier * 0.088 * sc;
      const fx = sx + (tier - 1) * 0.012;
      for (let p = 0; p < 3; p++) {
        const pa = (p / 3) * TAU + i * 1.1 + tier * 0.8;
        const bell = buildCuppedPetalGeo(rFloret * 1.55, rFloret * 0.65, rFloret * 0.24);
        bell.rotateZ(0.32);
        bell.rotateY(pa);
        bell.translate(fx, fy, sz);
        parts.push(stylizeBotanicalPart(bell, 0x2a5970, tier === 2 ? 0x90bcc9 : 0x5b91a8, 0.3, 0.75, 0.62));
      }
    }
  }
  return mergeBotanicalParts(parts);
}

// 5. 宋画红蓼垂穗与古法胭脂山踯躅丛
function createCinnabarPoppyGeometry() {
  const parts = [];
  for (let b = 0; b < 6; b++) {
    const yaw = (b / 6) * TAU + 0.2;
    parts.push(buildCurvedBlade(Math.cos(yaw) * 0.08, Math.sin(yaw) * 0.08, yaw, 0.40 + (b % 2) * 0.09, 0.20, 0.068, 0x3e6b4b, 0x6b9467));
  }
  const blooms = [
    [0.02, 0.62, 0.01, 0.146, 0.12, -0.08],
    [-0.18, 0.53, 0.11, 0.132, -0.18, 0.14],
    [0.17, 0.54, -0.12, 0.134, 0.16, 0.14],
  ];
  for (const [bx, by, bz, r, tx, tz] of blooms) {
    const stem = new THREE.CylinderGeometry(0.010, 0.015, by, 3, 1);
    stem.translate(bx * 0.65, by * 0.5, bz * 0.65);
    parts.push(stylizeBotanicalPart(stem, 0x456646, 0x6b8959, 0, by, 0.72));
    addMultiPetalBloom(parts, bx, by, bz, r, 5, 0xa24036, 0xd67c6c, 0x3d261c, tx, tz);
  }
  for (let t = 0; t < 2; t++) {
    const dir = t === 0 ? 1 : -1;
    const stalk = new THREE.CylinderGeometry(0.008, 0.013, 0.64, 3, 1);
    stalk.rotateZ(-0.22 * dir);
    stalk.translate(0.07 * dir, 0.31, -0.08 * dir);
    parts.push(stylizeBotanicalPart(stalk, 0x486444, 0x778455, 0, 0.64, 0.72));
    for (let bead = 0; bead < 4; bead++) {
      const bGeo = new THREE.OctahedronGeometry(0.036 - bead * 0.004, 0);
      bGeo.scale(0.95, 1.35, 0.95);
      bGeo.translate(0.15 * dir + bead * 0.038 * dir, 0.63 - bead * 0.032, -0.13 * dir);
      parts.push(stylizeBotanicalPart(bGeo, 0x9b3c35, 0xde8e80, 0.50, 0.68, 0.64));
    }
  }
  return mergeBotanicalParts(parts);
}

function createInteractiveMeadowMaterial(_timeUniform, playerWakeUniform, _cacheTag, softFocus = false) {
  return createPaintedMeadowTSLMaterial(playerWakeUniform, { softFocus });
}

function grandFlowerSeaMaskAt(px, pz) {
  let m = 0;
  for (let i = 0; i < GRAND_FLOWER_SEAS.length; i++) {
    const s = GRAND_FLOWER_SEAS[i];
    const d = Math.hypot((px - s.x) / s.rx, (pz - s.z) / s.rz);
    if (d < 1.12) {
      m = Math.max(m, 1 - THREE.MathUtils.smoothstep(d, 0.45, 1.10));
    }
  }
  return m;
}

export function createPaintedMeadows({
  root: worldRoot,
  mats = null,
  plains = [],
  islandSurfaces = [],
  buildings = [],
  roads = [],
  groundAt,
  detailScale = 1,
  builders = {},
}) {
  const meadowRoot = new THREE.Group();
  meadowRoot.name = 'painted-valley-flower-meadows';
  worldRoot.add(meadowRoot);

  // 先在「芳甸花海」与「东郊锦甸」铺设蜿蜒夯土赏花小径并注册进 roads，确保小径上绝对一棵草都不长！
  if (builders.ribbon && mats) {
    const trailSpecs = [
      // 清溪芳甸花海蜿蜒土路（东接清溪望江木塔与西护城桥口 [46, 886]，向西曲折穿行千亩花海！）
      [[46, 886], [8, 892], [-34, 876], [-78, 868], [-122, 888], [-168, 906], [-216, 894], [-252, 882]],
      // 花海支径通往南坡观花台
      [[-122, 888], [-116, 922], [-96, 952]],
      // 东郊锦甸赏花乡间土径
      [[348, 886], [386, 916], [426, 944], [472, 962], [512, 998]],
    ];
    const dirtRoadMat = mats.dirtRoad ?? mats.sand;
    for (const ctrl of trailSpecs) {
      const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
      const segs = Math.max(24, Math.ceil(curve.getLength() / 1.8));
      const samples = [];
      let valid = true;
      for (let i = 0; i <= segs; i++) {
        const p = curve.getPointAt(i / segs);
        const gy = groundAt(p.x, p.z);
        if (gy < 0.65) { valid = false; break; }
        samples.push([p.x, gy + 0.048, p.z]);
      }
      if (valid && samples.length >= 4) {
        const width = 2.25;
        const chains = groundAt.collisionGuard
          ? groundAt.collisionGuard.routeRoadSamples(samples, width, groundAt, {
              minGround: 0.65,
              lift: 0.048,
            })
          : [samples];
        for (const chain of chains) {
          const mesh = builders.ribbon(meadowRoot, chain, width, dirtRoadMat);
          mesh.name = 'flower-sea-meandering-trail';
          roads.push({ mesh, samples: chain, width });
        }
        groundAt.collisionGuard?.syncRoads();
      }
    }
  }

  const meadowTime = uniform(0);
  const playerWake = uniform(new THREE.Vector4(-250, 28, 200, 5.2));

  // ── 1. 构建高精度 12m 空间禁草网格（逐米光栅化全卷所有道路宽幅、房屋与院落，并联合校验水田与硬质铺装！）──
  const CELL = 12;
  const blockedCircles = new Map();
  const blockedBoxes = new Map();

  const pushCellItem = (map, x0, x1, z0, z1, item) => {
    const c0 = Math.floor(x0 / CELL), c1 = Math.floor(x1 / CELL);
    const r0 = Math.floor(z0 / CELL), r1 = Math.floor(z1 / CELL);
    for (let ix = c0; ix <= c1; ix++) {
      for (let iz = r0; iz <= r1; iz++) {
        const key = ix * 32768 + iz;
        let list = map.get(key);
        if (!list) { list = []; map.set(key, list); }
        list.push(item);
      }
    }
  };

  const addBlockedCircle = (cx, cz, radius) => {
    pushCellItem(blockedCircles, cx - radius, cx + radius, cz - radius, cz + radius, [cx, cz, radius * radius]);
  };

  const addBlockedBox = (minX, maxX, minZ, maxZ) => {
    pushCellItem(blockedBoxes, minX, maxX, minZ, maxZ, [minX, maxX, minZ, maxZ]);
  };

  // 逐段 1.0m 连续采样所有道路（含 7.2m 宽县城青石御街、碎石官道、乡间土路、桥面），杜绝任何路中漏网长草！
  for (const road of roads) {
    const pts = road?.samples ?? [];
    if (!pts.length) continue;
    const halfClear = (road.width ?? 2.6) * 0.5 + 1.42;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1][0], az = pts[i - 1][2];
      const bx = pts[i][0], bz = pts[i][2];
      const segLen = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.ceil(segLen / 1.0));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        addBlockedCircle(ax + (bx - ax) * t, az + (bz - az) * t, halfClear);
      }
    }
  }

  for (const b of buildings) {
    for (const fp of [b.footprint, b.courtyardFootprint]) {
      if (!fp?.length) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [px, pz] of fp) {
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      addBlockedBox(minX - 1.05, maxX + 1.05, minZ - 1.05, maxZ + 1.05);
    }
  }

  const isClearForMeadow = (px, pz) => {
    // 铁律 1：稻田、灌溉水渠、水车深潭及田埂周边 1.45m 绝对禁长杂草野花！
    if (groundAt.isInPaddy?.(px, pz, 1.45)) return false;
    // 铁律 2：晒谷场、码头石坪、凉亭台基、钟鼓楼广场、县衙、军营等铺装区绝对禁长草！
    if (groundAt.isInPavedZone?.(px, pz, 1.25)) return false;
    // 铁律 3：统一空间账本中的所有建筑、凉亭、军营、庄园、山寺道宫及军道周边绝对禁长草！
    if (groundAt.collisionGuard?.pointInObstacle(px, pz, 1.35, 'all')) return false;
    if (groundAt.collisionGuard?.pointNearRoad(px, pz, 1.35)) return false;

    const key = Math.floor(px / CELL) * 32768 + Math.floor(pz / CELL);
    const boxes = blockedBoxes.get(key);
    if (boxes) {
      for (let i = 0; i < boxes.length; i++) {
        const [minX, maxX, minZ, maxZ] = boxes[i];
        if (px >= minX && px <= maxX && pz >= minZ && pz <= maxZ) return false;
      }
    }
    const circles = blockedCircles.get(key);
    if (circles) {
      for (let i = 0; i < circles.length; i++) {
        const [bx, bz, rSq] = circles[i];
        const dx = px - bx, dz = pz - bz;
        if (dx * dx + dz * dz < rSq) return false;
      }
    }
    if (groundAt.isNearWaterfall?.(px, pz, 5.5)) return false;
    return true;
  };

  // ── 2. 植物几何与近景清晰 / 中景柔焦双材质 ──
  const grassGeo = createLushGrassTuftGeometry();
  const buttercupGeo = createButtercupMeadowGeometry();
  const daisyGeo = createWhiteDaisyMeadowGeometry();
  const violetGeo = createVioletMeadowGeometry();
  const poppyGeo = createCinnabarPoppyGeometry();
  const softDabGeo = createSoftFocusFloraDabGeometry();

  const meadowMat = createInteractiveMeadowMaterial(meadowTime, playerWake, 'flora', false);
  const midSoftMat = createInteractiveMeadowMaterial(meadowTime, playerWake, 'mid-soft-dab', true);

  const grassPlacements = [];
  const buttercupPlacements = [];
  const daisyPlacements = [];
  const violetPlacements = [];
  const poppyPlacements = [];

  function pushMeadowCluster(px, pz, seed, flowerBoost = 0) {
    const gy = groundAt(px, pz);
    if (gy < 0.80 || gy > 52) return false;
    const gx = groundAt(px + 1.5, pz);
    const gz = groundAt(px, pz + 1.5);
    if (gx < 0.55 || gz < 0.55) return false;
    if (Math.hypot(gx - gy, gz - gy) / 1.5 > 0.52) return false;
    if (!isClearForMeadow(px, pz)) return false;

    const yaw = hash2(seed, 11) * TAU;
    const scale = 0.86 + hash2(seed, 17) * 0.58;
    const speciesField = smoothNoise(px * 0.017 + 11.3, pz * 0.017 - 7.1);
    const patchDensity = smoothNoise(px * 0.031 - 4.2, pz * 0.031 + 15.8);
    const roll = hash2(seed, 29);
    const flowerChance = Math.min(0.92, 0.36 + patchDensity * 0.38 + flowerBoost);

    if (roll > flowerChance) {
      const grassTint = roll > 0.72 ? 0xe6e4ce : (roll > 0.45 ? 0xd9eae3 : 0xe0ece0);
      grassPlacements.push([px, gy - 0.03, pz, scale * 1.12, yaw, grassTint]);
      return true;
    }

    if (speciesField < 0.30) {
      if (roll < 0.10) poppyPlacements.push([px, gy - 0.03, pz, scale, yaw, 0xf2e0d8]);
      else buttercupPlacements.push([px, gy - 0.03, pz, scale, yaw, 0xf3ebd2]);
    } else if (speciesField < 0.62) {
      if (roll < 0.12) buttercupPlacements.push([px, gy - 0.03, pz, scale * 0.95, yaw, 0xf3ebd2]);
      else daisyPlacements.push([px, gy - 0.03, pz, scale, yaw, 0xf0ece0]);
    } else if (speciesField < 0.86) {
      if (roll < 0.14) daisyPlacements.push([px, gy - 0.03, pz, scale * 0.95, yaw, 0xf0ece0]);
      else violetPlacements.push([px, gy - 0.03, pz, scale * 1.06, yaw, 0xdcecf0]);
    } else {
      poppyPlacements.push([px, gy - 0.03, pz, scale * 1.04, yaw, 0xf2e0d8]);
    }
    return true;
  }

  function sprinkleFlowerPatch(cx, cz, rx, rz, count, seedBase, flowerBoost = 0.35) {
    const total = Math.max(8, Math.round(count * Math.max(0.68, detailScale)));
    for (let i = 0; i < total; i++) {
      const s = seedBase + i * 13.7;
      const a = hash2(s, 1) * TAU;
      const r = Math.pow(hash2(s, 3), 0.58);
      const px = cx + Math.cos(a) * r * rx;
      const pz = cz + Math.sin(a) * r * rz;
      pushMeadowCluster(px, pz, s, flowerBoost);
    }
  }

  // ── 3A. 三大壮观「千亩芳甸花海」（漫山遍野连绵起伏的四色花潮，远近皆见！）──
  const placedSites = [];
  GRAND_FLOWER_SEAS.forEach((sea, sIdx) => {
    sprinkleFlowerPatch(sea.x, sea.z, sea.rx, sea.rz, sea.clusters, 80000 + sIdx * 9000, 0.56);
    placedSites.push({
      kind: 'flowerSea',
      scrollX: Math.round(worldToScrollX(sea.x)),
      x: sea.x,
      z: sea.z,
      houses: 0,
    });
  });

  // ── 3B. 重点胜景高密花坡与全卷起伏原野点缀 ──
  SCENIC_RIVERSIDE_KNOLLS.forEach((kn, idx) => {
    sprinkleFlowerPatch(kn.x, kn.z, kn.rx * 1.05, kn.rz * 1.05, idx === 0 ? 420 : 260, 1000 + idx * 500, 0.44);
  });

  const heroFlowerZones = [
    [18, 842, 46, 38, 220, 0.44],     // 望江木塔至西护城河畔花坡
    [178, 1022, 108, 44, 280, 0.40],  // 清溪南护城河外放鸢芳草甸
    [352, 862, 68, 52, 320, 0.46],    // 清溪东护城河外十里桃花甸「落英芳草」
    [525, 1155, 84, 54, 220, 0.38],   // 柳溪草市南坡果林花草地
    [-255, 195, 68, 46, 160, 0.36],   // 起飞点近岸洲渚
    [-388, -54, 58, 40, 210, 0.36],   // 长桥春渡桥村花草岸
    [92, -60, 68, 26, 170, 0.40],     // 平洲远水芳草洲
    [560, 182, 86, 36, 210, 0.38],    // 晴沙渔岸花草沙洲
    [-4160, 1060, 96, 64, 220, 0.38],
    [3160, 1145, 98, 66, 230, 0.38],
    [7180, 1145, 96, 64, 210, 0.38],
    [1840, -1555, 96, 64, 210, 0.38],
  ];
  heroFlowerZones.forEach(([cx, cz, rx, rz, cnt, boost], idx) => {
    sprinkleFlowerPatch(cx, cz, rx, rz, cnt, 5000 + idx * 700, boost);
  });

  plains.forEach((plain, pIdx) => {
    const meadowBelts = plain.side === 'north-levee' ? 7 : 16;
    for (let b = 0; b < meadowBelts; b++) {
      const s = 20000 + pIdx * 1300 + b * 97;
      const u = (hash2(s, 1) * 2 - 1) * 0.78;
      const v = (hash2(s, 2) * 2 - 1) * 0.72;
      const cx = plain.x + u * plain.rx;
      const cz = plain.z + v * plain.rz;
      sprinkleFlowerPatch(cx, cz, 112, 84, 135, s, 0.30);
    }
  });

  islandSurfaces.forEach((isl, iIdx) => {
    const count = Math.min(135, Math.max(30, Math.round(isl.rx * 0.74)));
    sprinkleFlowerPatch(isl.x, isl.z, isl.rx * 0.86, isl.rz * 0.82, count, 45000 + iIdx * 311, 0.32);
  });

  // ── 4. 6400m 大区段分块静态实例化 ──
  const SECTOR = 6400;
  function buildSectorInstanced(namePrefix, geometry, placements) {
    if (!placements.length) return;
    const sectors = new Map();
    for (let i = 0; i < placements.length; i++) {
      const item = placements[i];
      const key = `${Math.floor(item[0] / SECTOR)}_${Math.floor(item[2] / SECTOR)}`;
      let bucket = sectors.get(key);
      if (!bucket) { bucket = []; sectors.set(key, bucket); }
      bucket.push(item);
    }

    const dummy = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();

    for (const [key, list] of sectors.entries()) {
      const inst = new THREE.InstancedMesh(geometry, meadowMat, list.length);
      inst.name = `${namePrefix}-${key}`;
      inst.castShadow = false;
      inst.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const [x, y, z, s, yaw, tintHex] = list[i];
        pos.set(x, y, z);
        quat.setFromAxisAngle(up, yaw);
        scl.set(s, s * (0.90 + (i % 5) * 0.05), s);
        dummy.compose(pos, quat, scl);
        inst.setMatrixAt(i, dummy);
        col.setHex(tintHex).offsetHSL(((i % 7) - 3) * 0.01, 0, ((i % 5) - 2) * 0.025);
        inst.setColorAt(i, col);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      meadowRoot.add(inst);
    }
  }

  buildSectorInstanced('painted-grass-tufts', grassGeo, grassPlacements);
  buildSectorInstanced('meadow-buttercups', buttercupGeo, buttercupPlacements);
  buildSectorInstanced('meadow-white-daisies', daisyGeo, daisyPlacements);
  buildSectorInstanced('meadow-violet-vetches', violetGeo, violetPlacements);
  buildSectorInstanced('meadow-cinnabar-poppies', poppyGeo, poppyPlacements);

  // ── 5. 双环渐进景深动态花草系统（彻底告别「脚下一小圈突兀生草、远处光秃」！）──
  // 内环（0..62m）：清晰精细柔草 + 四色立体花朵；
  // 外环（46..170m）：朦胧没骨柔焦花草团簇，与地面着色器远山花色罩染无缝衔接！
  const makeDynamicRing = (name, geom, mat, capacity) => {
    const inst = new THREE.InstancedMesh(geom, mat, capacity);
    inst.name = name;
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.count = 0;
    meadowRoot.add(inst);
    return inst;
  };

  const NEAR_GRID = 48; // 48×48 * 2.45m => 半径 ~59m 宽广清晰近景花草场！
  const NEAR_STEP = 2.45;
  const nearGrassRing = makeDynamicRing('touch-grass-camera-ring', grassGeo, meadowMat, NEAR_GRID * NEAR_GRID);
  const nearButtercupRing = makeDynamicRing('near-buttercup-ring', buttercupGeo, meadowMat, 640);
  const nearDaisyRing = makeDynamicRing('near-daisy-ring', daisyGeo, meadowMat, 640);
  const nearVioletRing = makeDynamicRing('near-violet-ring', violetGeo, meadowMat, 520);
  const nearPoppyRing = makeDynamicRing('near-poppy-ring', poppyGeo, meadowMat, 420);

  const MID_GRID = 44;  // 44×44 * 7.5m => 覆盖 46m..165m 广袤中远景朦胧点缀带！
  const MID_STEP = 7.5;
  const midSoftFloraRing = makeDynamicRing('mid-soft-focus-flora-ring', softDabGeo, midSoftMat, MID_GRID * MID_GRID);

  const dynamicRings = [
    nearGrassRing,
    nearButtercupRing,
    nearDaisyRing,
    nearVioletRing,
    nearPoppyRing,
    midSoftFloraRing,
  ];

  let lastSnapX = Infinity;
  let lastSnapZ = Infinity;
  let lastMidSnapX = Infinity;
  let lastMidSnapZ = Infinity;
  const ringDummy = new THREE.Matrix4();
  const ringPos = new THREE.Vector3();
  const ringQuat = new THREE.Quaternion();
  const ringScl = new THREE.Vector3();
  const ringUp = new THREE.Vector3(0, 1, 0);
  const ringCol = new THREE.Color();

  function refreshCameraGrassRing(vx, vy, vz, force = false) {
    const centerGround = groundAt(vx, vz);
    const alt = vy - Math.max(0, centerGround);

    // (A) 更新 0..59m 清晰近景花草环
    const baseGx = Math.round(vx / NEAR_STEP);
    const baseGz = Math.round(vz / NEAR_STEP);
    if (force || Math.hypot(baseGx - lastSnapX, baseGz - lastSnapZ) >= 2) {
      lastSnapX = baseGx;
      lastSnapZ = baseGz;

      if (alt > 78) {
        nearGrassRing.count = 0;
        nearButtercupRing.count = 0;
        nearDaisyRing.count = 0;
        nearVioletRing.count = 0;
        nearPoppyRing.count = 0;
      } else {
        const half = Math.floor(NEAR_GRID * 0.5);
        const maxR = half * NEAR_STEP;
        let cGrass = 0, cBut = 0, cDai = 0, cVio = 0, cPop = 0;

        for (let dz = -half; dz < half; dz++) {
          const cellZ = baseGz + dz;
          const wzBase = cellZ * NEAR_STEP;
          for (let dx = -half; dx < half; dx++) {
            const cellX = baseGx + dx;
            const wxBase = cellX * NEAR_STEP;
            const jx = (hash2(cellX, cellZ) - 0.5) * NEAR_STEP * 0.86;
            const jz = (hash2(cellX + 71, cellZ - 37) - 0.5) * NEAR_STEP * 0.86;
            const px = wxBase + jx;
            const pz = wzBase + jz;
            const dist = Math.hypot(px - vx, pz - vz);
            if (dist > maxR) continue;

            const gy = groundAt(px, pz);
            if (gy < 0.82 || gy > 48) continue;
            // 斜率过滤，不在陡崖壁立面插草
            if (Math.abs(groundAt(px + 1.4, pz) - gy) > 0.78 || Math.abs(groundAt(px, pz + 1.4) - gy) > 0.78) continue;
            if (!isClearForMeadow(px, pz)) continue;

            const edgeFade = 1 - THREE.MathUtils.smoothstep(dist, maxR * 0.68, maxR);
            const seaMask = grandFlowerSeaMaskAt(px, pz);
            const patchDensity = smoothNoise(px * 0.031 - 4.2, pz * 0.031 + 15.8);
            const speciesField = smoothNoise(px * 0.017 + 11.3, pz * 0.017 - 7.1);
            const roll = hash2(cellX * 13 + 5, cellZ * 17 - 9);

            const s = (0.78 + hash2(cellX * 3, cellZ * 5) * 0.54) * (0.50 + 0.50 * edgeFade);
            ringPos.set(px, gy - 0.03, pz);
            ringQuat.setFromAxisAngle(ringUp, hash2(cellX * 7, cellZ * 11) * TAU);
            ringScl.set(s, s, s);
            ringDummy.compose(ringPos, ringQuat, ringScl);

            const flowerThreshold = 0.14 + Math.max(0, patchDensity - 0.35) * 0.42 + seaMask * 0.52;
            if (roll < flowerThreshold) {
              if (speciesField < 0.30 && cBut < nearButtercupRing.instanceMatrix.count) {
                nearButtercupRing.setMatrixAt(cBut, ringDummy);
                ringCol.setHex(0xf3ebd2);
                nearButtercupRing.setColorAt(cBut, ringCol);
                cBut++;
                continue;
              }
              if (speciesField < 0.62 && cDai < nearDaisyRing.instanceMatrix.count) {
                nearDaisyRing.setMatrixAt(cDai, ringDummy);
                ringCol.setHex(0xf0ece0);
                nearDaisyRing.setColorAt(cDai, ringCol);
                cDai++;
                continue;
              }
              if (speciesField < 0.86 && cVio < nearVioletRing.instanceMatrix.count) {
                nearVioletRing.setMatrixAt(cVio, ringDummy);
                ringCol.setHex(0xdcecf0);
                nearVioletRing.setColorAt(cVio, ringCol);
                cVio++;
                continue;
              }
              if (cPop < nearPoppyRing.instanceMatrix.count) {
                nearPoppyRing.setMatrixAt(cPop, ringDummy);
                ringCol.setHex(0xf2e0d8);
                nearPoppyRing.setColorAt(cPop, ringCol);
                cPop++;
                continue;
              }
            }

            if (cGrass < nearGrassRing.instanceMatrix.count) {
              nearGrassRing.setMatrixAt(cGrass, ringDummy);
              ringCol.setHex(0xdfebe0).offsetHSL((hash2(cellX, cellZ * 3) - 0.5) * 0.025, 0, (hash2(cellZ, cellX) - 0.5) * 0.05);
              nearGrassRing.setColorAt(cGrass, ringCol);
              cGrass++;
            }
          }
        }

        nearGrassRing.count = cGrass;
        nearButtercupRing.count = cBut;
        nearDaisyRing.count = cDai;
        nearVioletRing.count = cVio;
        nearPoppyRing.count = cPop;
        for (const ring of [nearGrassRing, nearButtercupRing, nearDaisyRing, nearVioletRing, nearPoppyRing]) {
          ring.instanceMatrix.needsUpdate = true;
          if (ring.instanceColor) ring.instanceColor.needsUpdate = true;
        }
      }
    }

    // (B) 更新 44..165m 中远景「柔焦没骨花草点缀环」（让远处原野亦有柔和模糊的花草团簇点缀！）
    const midGx = Math.round(vx / MID_STEP);
    const midGz = Math.round(vz / MID_STEP);
    if (force || Math.hypot(midGx - lastMidSnapX, midGz - lastMidSnapZ) >= 2) {
      lastMidSnapX = midGx;
      lastMidSnapZ = midGz;

      if (alt > 145) {
        midSoftFloraRing.count = 0;
      } else {
        const halfM = Math.floor(MID_GRID * 0.5);
        const maxMidR = halfM * MID_STEP;
        const minMidR = 44.0;
        let cMid = 0;

        for (let dz = -halfM; dz < halfM; dz++) {
          const cellZ = midGz + dz;
          const wzBase = cellZ * MID_STEP;
          for (let dx = -halfM; dx < halfM; dx++) {
            const cellX = midGx + dx;
            const wxBase = cellX * MID_STEP;
            // 自然稀疏度抽样，形成宋画错落有致的远坡草花簇
            const keepRoll = hash2(cellX * 19, cellZ * 23);
            const px = wxBase + (hash2(cellX, cellZ) - 0.5) * MID_STEP * 0.88;
            const pz = wzBase + (hash2(cellX + 41, cellZ - 53) - 0.5) * MID_STEP * 0.88;
            const seaMask = grandFlowerSeaMaskAt(px, pz);
            if (keepRoll > 0.58 + seaMask * 0.36) continue;

            const dist = Math.hypot(px - vx, pz - vz);
            if (dist < minMidR || dist > maxMidR) continue;

            const gy = groundAt(px, pz);
            if (gy < 0.88 || gy > 50) continue;
            if (Math.abs(groundAt(px + 2.2, pz) - gy) > 1.15 || Math.abs(groundAt(px, pz + 2.2) - gy) > 1.15) continue;
            if (!isClearForMeadow(px, pz)) continue;

            const inRamp = THREE.MathUtils.smoothstep(dist, minMidR, minMidR + 14);
            const outRamp = 1 - THREE.MathUtils.smoothstep(dist, maxMidR * 0.74, maxMidR);
            const s = (0.92 + hash2(cellX * 5, cellZ * 7) * 0.56) * inRamp * (0.48 + 0.52 * outRamp);
            if (s < 0.22) continue;

            ringPos.set(px, gy - 0.035, pz);
            ringQuat.setFromAxisAngle(ringUp, hash2(cellX * 11, cellZ * 13) * TAU);
            ringScl.set(s * 1.08, s * 0.96, s * 1.08);
            ringDummy.compose(ringPos, ringQuat, ringScl);
            midSoftFloraRing.setMatrixAt(cMid, ringDummy);

            const speciesField = smoothNoise(px * 0.017 + 11.3, pz * 0.017 - 7.1);
            const patchDensity = smoothNoise(px * 0.031 - 4.2, pz * 0.031 + 15.8);
            const isBloomDab = keepRoll < (0.22 + patchDensity * 0.28 + seaMask * 0.46);
            if (isBloomDab) {
              const dabHex = speciesField < 0.30
                ? 0xe2c678 // 柔焦藤黄花星
                : (speciesField < 0.62 ? 0xe5e2cf : (speciesField < 0.86 ? 0x90bac8 : 0xd28b7e));
              ringCol.setHex(dabHex);
            } else {
              ringCol.setHex(0x6d9c76); // 柔焦青绿草丛簇
            }
            midSoftFloraRing.setColorAt(cMid, ringCol);
            cMid++;
          }
        }
        midSoftFloraRing.count = cMid;
        midSoftFloraRing.instanceMatrix.needsUpdate = true;
        if (midSoftFloraRing.instanceColor) midSoftFloraRing.instanceColor.needsUpdate = true;
      }
    }
  }

  refreshCameraGrassRing(-250, 28, 200, true);

  function update(dt, viewerPosition) {
    if (Number.isFinite(dt) && dt > 0) {
      meadowTime.value += dt;
    }
    if (viewerPosition) {
      playerWake.value.set(viewerPosition.x, viewerPosition.y, viewerPosition.z, 5.4);
      refreshCameraGrassRing(viewerPosition.x, viewerPosition.y, viewerPosition.z, false);
    }
  }

  const totalFlowers =
    buttercupPlacements.length +
    daisyPlacements.length +
    violetPlacements.length +
    poppyPlacements.length;

  return {
    root: meadowRoot,
    flowerSeas: GRAND_FLOWER_SEAS,
    placedSites,
    dynamicRings,
    isClearForMeadow,
    stats: {
      grassTufts: grassPlacements.length,
      flowerClusters: totalFlowers,
      buttercups: buttercupPlacements.length,
      daisies: daisyPlacements.length,
      violets: violetPlacements.length,
      poppies: poppyPlacements.length,
    },
    update,
  };
}
