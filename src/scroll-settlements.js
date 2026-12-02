import * as THREE from 'three/webgpu';
import { SCROLL_SITES } from './scroll-sites.js';
import { scrollToWorldX, worldToScrollX, scrollDepthToWorldZ, riverCenterAt, riverHalfAt } from './scroll-world.js';
import { SCROLL_SEGMENTS } from './scroll-profile.js';
import { WORLD_DISTRICTS, districtSpan } from './world-plan.js';
import { createWaterfallCascade, createWaterfallSplash, buildRockyStreamBanks } from './waterfall.js';
import { createMirrorPaddyMaterial } from './song-shaders.js';
import { buildSongFigure, buildAnimatedSongWalker, buildSongWaterBuffalo } from './song-creatures.js';
import { buildPaddyMosaicBelt } from './plains-and-basins.js';

const paintingDensityAt = value => {
  for (const [scrollFrom, scrollTo, , , , density] of SCROLL_SEGMENTS) {
    const x0 = scrollToWorldX(scrollFrom), x1 = scrollToWorldX(scrollTo);
    if (value >= Math.min(x0, x1) && value <= Math.max(x0, x1)) return density;
  }
  return .06;
};
const paintingDensityMedian = (() => {
  const list = SCROLL_SEGMENTS.map(segment => segment[5]).sort((a, b) => a - b);
  return list[Math.floor(list.length / 2)];
})();

const TAU = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const seeded = value => {
  const result = Math.sin(value * 12.9898 + 4.1414) * 43758.5453;
  return result - Math.floor(result);
};

// 三条飞行航线的低空走廊，村庄与桥亭避开这些区域，避免阻挡已有路线。
const FLIGHT_CORRIDORS = [
  [[-250, 140], [-310, -45], [-170, -240], [90, -60], [535, 145]],
  [[-250, 130], [-310, -45], [-215, -50], [-80, 45], [100, 20], [270, 90], [420, 20], [570, 165]],
  [[120, 120], [650, 100], [1150, -100], [1450, -420], [1850, -510], [2200, -620], [2480, -540], [2550, 80], [2200, 450]],
];
const FIXED_EXCLUSIONS = [
  [-310, -35, 70], [-390, -4, 40], [620, 177, 45], [1090, -236, 60], [665, 183, 40], [1115, -175, 55], [2560, -360, 55],
  [165, 865, 165],
  [4360, 995, 325], [-2640, -1615, 245],
  [-4160, 980, 115], [515, 1085, 115], [3160, 1060, 115], [7180, 1060, 115], [1840, -1640, 115],
];
// 通读清册里没有单独字段的零散要素，按原画横坐标补在这里。
const WEIR_SITES = [{ scrollX: 7260, depth: .82 }, { scrollX: 9335, depth: .81 }, { scrollX: 17616, depth: .9 }];
const FIELD_SITES = [{ scrollX: 29482, depth: .7 }, { scrollX: 29832, depth: .68 }];
const MILL_SITES = [{ scrollX: 14980, depth: .83 }, { scrollX: 12712, depth: .75 }];
const WEIR_NET_MATERIAL = new THREE.MeshStandardMaterial({ color: 0xb5a883, roughness: .92, transparent: true, opacity: .72, side: THREE.DoubleSide });

function addFisherman(root, x, z, waterDirection, mats, groundAt, seed = 0) {
  const ground = groundAt(x, z);
  if (ground < .5) return false;
  const figure = buildSongFigure({
    role: 'fisherman',
    hat: true,
    strawCape: true,
    rod: true,
    scale: 1.04,
    seed,
  });
  figure.position.set(x, ground, z);
  // buildSongFigure 以 +Z 为正前方（鱼竿伸出方向），waterDirection 为 (cos, sin) 极角
  figure.rotation.y = Math.atan2(Math.cos(waterDirection), Math.sin(waterDirection));
  root.add(figure);
  return true;
}

function segmentDistance(px, pz, start, end) {
  const dx = end[0] - start[0], dz = end[1] - start[1];
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared === 0 ? 0 : clamp(((px - start[0]) * dx + (pz - start[1]) * dz) / lengthSquared, 0, 1);
  return Math.hypot(px - (start[0] + dx * t), pz - (start[1] + dz * t));
}

function corridorDistance(x, z) {
  let distance = Infinity;
  for (const corridor of FLIGHT_CORRIDORS) for (let index = 1; index < corridor.length; index++) {
    distance = Math.min(distance, segmentDistance(x, z, corridor[index - 1], corridor[index]));
  }
  return distance;
}

export function createScrollSettlements({ root, mats, boatMaterials, groundAt, colliders, roads, buildings, boats, waterfallStreams = groundAt.waterfallStreams ?? [], builders }) {
  const { house, pavilion, ribbon, box, beam, roof, createBoat } = builders;
  const millWheels = [];
  const scrollWaterfalls = [];
  const paddyTime = { value: 0 };
  const paddyMaterial = createMirrorPaddyMaterial(paddyTime);

  const stats = {
    villages: 0, estates: 0, waterVillages: 0, houses: 0, pavilions: 0,
    bridges: 0, longBridges: 0, boats: 0, waterfalls: 0, weirs: 0,
    fieldSets: 0, oxen: 0, mills: 0, fishermen: 0, skipped: 0, noCenter: 0, noHouses: 0,
  };
  const placedSites = [];
  const occupied = buildings.map(building => ({ x: building.group.position.x, z: building.group.position.z, r: 3.9 + 2.7 * (building.group.scale.x || 1) }));
  const roadSamples = roads.flatMap(road => road.samples);
  const placedWillows = [];

  const nearWaterfallStream = (x, z, pad = 11) => {
    if (groundAt.isNearWaterfall?.(x, z, pad)) return true;
    for (const entry of waterfallStreams) {
      if (entry.tarn) {
        const dx = (x - entry.tarn.cx) / Math.max(4, entry.tarn.rx + pad);
        const dz = (z - entry.tarn.cz) / Math.max(4, entry.tarn.rz + pad);
        if (dx * dx + dz * dz < 1) return true;
        continue;
      }
      const pts = entry.points;
      if (!pts || pts.length < 2) continue;
      const limit = (entry.halfWidth ?? 5) + pad;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const az = a.length === 3 ? a[2] : a[1];
        const bz = b.length === 3 ? b[2] : b[1];
        if (segmentDistance(x, z, [a[0], az], [b[0], bz]) < limit) return true;
      }
    }
    return false;
  };
  const nearBuilding = (x, z, pad = 6) => occupied.some(item => Math.hypot(item.x - x, item.z - z) < item.r + pad);
  const nearRoad = (x, z, pad = 4) => roadSamples.some(point => Math.hypot(point[0] - x, point[2] - z) < pad);
  const nearFixed = (x, z, pad = 0) => FIXED_EXCLUSIONS.some(([fx, fz, radius]) => Math.hypot(fx - x, fz - z) < radius + pad);
  const blocked = (x, z, pad = 0) => nearBuilding(x, z, pad) || nearRoad(x, z, 3) || nearFixed(x, z, pad) || nearWaterfallStream(x, z, Math.max(12, pad + 6)) || corridorDistance(x, z) < 36 || Boolean(groundAt.isInPaddy?.(x, z, Math.max(4.5, pad + 3)));

  // 严格校验船体四周都在真实深水中，绝不搁浅在滩涂或岛岸上
  function isOpenWater(x, z, radius = 5.5, maxGround = -.24) {
    if (groundAt(x, z) > maxGround) return false;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      if (groundAt(x + Math.cos(a) * radius, z + Math.sin(a) * radius) > maxGround + .04) return false;
    }
    return true;
  }

  // 裁剪摆渡航线，确保整条往返轨迹 100% 位于连续开阔水面上
  function clampWaterSegment(fromX, fromZ, dirX, dirZ, maxDist = 46) {
    if (!isOpenWater(fromX, fromZ, 4.5, -.22)) return null;
    let validDist = 0;
    for (let dist = 4; dist <= maxDist; dist += 3) {
      const px = fromX + dirX * dist, pz = fromZ + dirZ * dist;
      if (!isOpenWater(px, pz, 4.5, -.20)) break;
      validDist = dist;
    }
    if (validDist < 14) return null;
    return [fromX + dirX * validDist, fromZ + dirZ * validDist];
  }

  function flatness(x, z, radius) {
    const heights = [];
    for (let index = 0; index < 8; index++) {
      const angle = index / 8 * TAU;
      heights.push(groundAt(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius));
    }
    return Math.max(...heights) - Math.min(...heights);
  }

  function findCenter(worldX, zTarget, options = {}) {
    const { groundMin = .9, groundMax = 40, clearRadius = 22, spread = 260, waterNear = 0, flatLimit = 4.4 } = options;
    const candidates = [];
    for (let ring = 0; ring <= spread; ring += 20) {
      for (let step = 0; step < 16; step++) {
        const angle = step / 16 * TAU + ring * .11;
        const x = worldX + Math.cos(angle) * ring;
        const z = zTarget + Math.sin(angle) * ring * .8;
        const ground = groundAt(x, z);
        if (ground < groundMin || ground > groundMax) continue;
        if (blocked(x, z, clearRadius * .35)) continue;
        if (flatness(x, z, clearRadius * .7) > flatLimit) continue;
        if (waterNear > 0) {
          let nearestWater = Infinity;
          for (let index = 0; index < 16; index++) {
            const probe = index / 16 * TAU;
            for (const distance of [8, 16, 24, 32, 44]) {
              if (groundAt(x + Math.cos(probe) * distance, z + Math.sin(probe) * distance) < -.15) nearestWater = Math.min(nearestWater, distance);
            }
          }
          if (nearestWater > waterNear) continue;
        }
        candidates.push({ x, z, ground, ring });
      }
      if (candidates.length >= 3 && ring > 60) break;
    }
    candidates.sort((a, b) => a.ring - b.ring);
    return { candidates, best: candidates[0] ?? null };
  }

  function findCandidates(worldX, zTarget, options) {
    return findCenter(worldX, zTarget, options).candidates.slice(0, 5);
  }

  function addRoad(points, width = 1.7, maxGrade = 0.19) {
    if (points.length < 2) return null;
    if (groundAt.collisionGuard) {
      const chains = groundAt.collisionGuard.routeRoadSamples(points, width, groundAt, {
        minGround: 0.28,
        maxGround: 32,
        yOffset: 0.055,
        stepLen: 1.6,
        pad: 0.55,
        maxGrade,
        maxCrossSlope: 0.30,
      });
      if (!chains.length) return null;
      const roadMat = width >= 2.1 ? (mats.gravelRoad ?? mats.sand) : (mats.dirtRoad ?? mats.sand);
      let firstRecord = null;
      for (const samples of chains) {
        const clamped = samples.map(([sx, sy, sz]) => [sx, Math.max(0.405, sy), sz]);
        const roadMesh = ribbon(root, clamped, width, roadMat);
        const record = { mesh: roadMesh, samples: clamped, width };
        roads.push(record);
        roadSamples.push(...clamped);
        if (!firstRecord) firstRecord = record;
      }
      groundAt.collisionGuard.syncRoads();
      return firstRecord;
    }
    const samples = [];
    for (let index = 1; index < points.length; index++) {
      const previous = points[index - 1], current = points[index];
      const count = Math.max(2, Math.ceil(Math.hypot(current[0] - previous[0], current[1] - previous[1]) / 1.5));
      for (let step = 0; step < count; step++) {
        const t = step / count;
        const x = THREE.MathUtils.lerp(previous[0], current[0], t), z = THREE.MathUtils.lerp(previous[1], current[1], t);
        const g = groundAt(x, z);
        if (g < .28 || g > 32) return null;
        const ny = Math.max(.35, g) + .055;
        if (samples.length > 0) {
          const prev = samples[samples.length - 1];
          const ds = Math.hypot(x - prev[0], z - prev[2]);
          if (ds > 0.2 && Math.abs(ny - prev[1]) / ds > maxGrade) return null;
        }
        samples.push([x, ny, z]);
      }
    }
    const end = points.at(-1);
    const endG = groundAt(...end);
    if (endG < .28 || endG > 32) return null;
    const endY = Math.max(.35, endG) + .055;
    if (samples.length > 0) {
      const prev = samples[samples.length - 1];
      const ds = Math.hypot(end[0] - prev[0], end[1] - prev[2]);
      if (ds > 0.2 && Math.abs(endY - prev[1]) / ds > maxGrade) return null;
    }
    samples.push([end[0], endY, end[1]]);
    const roadMat = width >= 2.1 ? (mats.gravelRoad ?? mats.sand) : (mats.dirtRoad ?? mats.sand);
    const roadMesh = ribbon(root, samples, width, roadMat);
    const record = { mesh: roadMesh, samples, width };
    roads.push(record);
    roadSamples.push(...samples);
    return record;
  }

  function placeHouse(x, z, size, angle, variantSeed, options = {}) {
    if (groundAt.collisionGuard?.obbOverlapsRoad(x, z, 2.72 * size, 2.22 * size, angle, 0.28)) return null;
    if (groundAt.collisionGuard?.obbOverlapsObstacle(x, z, 2.55 * size, 2.05 * size, angle, 0.35)) return null;
    if (groundAt.obbOverlapsPaddy?.(x, z, 2.65 * size, 2.15 * size, angle, 0.85)) return null;
    const yardScale = options.courtyardScale ?? 1.0;
    const resolvedOptions = !options.skipCourtyard && groundAt.obbOverlapsPaddy?.(x, z, 5.4 * size * yardScale, 5.0 * size * yardScale, angle, 0.5)
      ? { ...options, skipCourtyard: true }
      : options;
    try {
      const record = house(root, x, z, size, mats, colliders, groundAt, angle, 1.35, variantSeed, resolvedOptions);
      buildings.push(record);
      occupied.push({ x, z, r: 3.9 + 2.7 * size });
      stats.houses++;
      return record;
    } catch (error) {
      return null;
    }
  }

  function buildEstate(center, angle, want) {
    const columns = Math.min(4, Math.ceil(want / 2));
    const placedList = [];
    const manorVariants = [0, 4, 3, 9, 0, 4, 9, 0];
    for (let column = 0; column < columns; column++) for (let row = 0; row < 2; row++) {
      if (placedList.length >= want) break;
      const offsetX = (column - (columns - 1) / 2) * 10.2;
      const offsetZ = row === 0 ? -6.4 : 6.4;
      const x = center.x + Math.cos(angle) * offsetX - Math.sin(angle) * offsetZ;
      const z = center.z + Math.sin(angle) * offsetX + Math.cos(angle) * offsetZ;
      if (blocked(x, z, 1.8)) continue;
      const vSeed = manorVariants[(column * 2 + row) % manorVariants.length];
      if (placeHouse(x, z, .92, angle, vSeed, { skipCourtyard: true })) placedList.push({ x, z, ox: offsetX, oz: offsetZ });
    }
    const placed = placedList.length;
    if (placed < 2) return 0;

    // 严格依据实际落成房屋的真实外包框生成粉墙黛瓦院墙，逐段 9 点检验干燥平地且绝不穿屋或悬挑入水！
    const minOx = Math.min(...placedList.map(h => h.ox)) - 4.2;
    const maxOx = Math.max(...placedList.map(h => h.ox)) + 4.2;
    const minOz = Math.min(...placedList.map(h => h.oz)) - 3.9;
    const maxOz = Math.max(...placedList.map(h => h.oz)) + 3.9;
    const toWorld = (ox, oz) => [
      center.x + Math.cos(angle) * ox - Math.sin(angle) * oz,
      center.z + Math.sin(angle) * ox + Math.cos(angle) * oz,
    ];
    const distToSegment = (px, pz, x0, z0, x1, z1) => {
      const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1;
      const t = clamp(((px - x0) * dx + (pz - z0) * dz) / l2, 0, 1);
      return Math.hypot(px - (x0 + t * dx), pz - (z0 + t * dz));
    };
    const addSafeWall = (x0, z0, x1, z1, wallH = 1.68) => {
      const length = Math.hypot(x1 - x0, z1 - z0);
      if (length < 2.2 || length > 52) return false;
      const samples = [];
      for (let s = 0; s <= 8; s++) {
        const t = s / 8;
        const sx = THREE.MathUtils.lerp(x0, x1, t), sz = THREE.MathUtils.lerp(z0, z1, t);
        const g = groundAt(sx, sz);
        if (g < .88) return false;
        if (groundAt.collisionGuard?.pointNearRoad(sx, sz, 0.6)) return false;
        samples.push(g);
      }
      const minG = Math.min(...samples), maxG = Math.max(...samples);
      if (maxG - minG > 1.15) return false;
      if (placedList.some(h => distToSegment(h.x, h.z, x0, z0, x1, z1) < 2.85)) return false;

      const mx = (x0 + x1) * .5, mz = (z0 + z1) * .5;
      const rotY = Math.atan2(-(z1 - z0), x1 - x0);
      const bottomY = minG - .18, topY = maxG + wallH;
      const bodyH = topY - bottomY;
      const wall = box(root, [length, bodyH, .30], [mx, (bottomY + topY) * .5, mz], mats.wall);
      wall.rotation.y = rotY;
      // 黛瓦压顶脊线与青石墙基
      const coping = box(root, [length + .18, .14, .44], [mx, topY + .07, mz], mats.roof);
      coping.rotation.y = rotY;
      const plinth = box(root, [length + .06, Math.max(.26, maxG - bottomY + .22), .36], [mx, (bottomY + maxG + .22) * .5, mz], mats.rock);
      plinth.rotation.y = rotY;
      groundAt.collisionGuard?.registerObstacle({
        x: mx,
        z: mz,
        width: length + 0.3,
        depth: 0.72,
        yaw: rotY,
        kind: 'estate-wall',
        ref: wall,
      });
      return true;
    };

    for (const oz of [minOz, maxOz]) {
      const [x0, z0] = toWorld(minOx, oz), [x1, z1] = toWorld(maxOx, oz);
      addSafeWall(x0, z0, x1, z1, 1.68);
    }
    const [backX0, backZ0] = toWorld(maxOx, minOz), [backX1, backZ1] = toWorld(maxOx, maxOz);
    addSafeWall(backX0, backZ0, backX1, backZ1, 1.68);

    // 乌头门楼与两侧短翼墙（严格校验门柱两侧均在平实干岸）
    const [frontX, frontZ] = toWorld(minOx, (minOz + maxOz) * .5);
    const [postAX, postAZ] = toWorld(minOx, (minOz + maxOz) * .5 - 2.4);
    const [postBX, postBZ] = toWorld(minOx, (minOz + maxOz) * .5 + 2.4);
    const gateGround = groundAt(frontX, frontZ);
    if (gateGround > .9 && groundAt(postAX, postAZ) > .88 && groundAt(postBX, postBZ) > .88 && Math.abs(groundAt(postAX, postAZ) - groundAt(postBX, postBZ)) < .8) {
      for (const [px, pz] of [[postAX, postAZ], [postBX, postBZ]]) {
        box(root, [.42, 2.35, .42], [px, gateGround + 1.18, pz], mats.darkWood).rotation.y = angle;
      }
      const gateRoof = roof(root, 6.2, 3.4, 1.05, [frontX, gateGround + 2.35, frontZ], mats);
      gateRoof.rotation.y = angle + Math.PI * .5;
      const [c0x, c0z] = toWorld(minOx, minOz), [c1x, c1z] = toWorld(minOx, maxOz);
      addSafeWall(c0x, c0z, postAX, postAZ, 1.62);
      addSafeWall(postBX, postBZ, c1x, c1z, 1.62);
    }
    // 庄门前迎宾道止于乌头门外，绝不穿入庄宅大院或穿堂越屋！
    addRoad([toWorld(minOx - 19, (minOz + maxOz) * .5), toWorld(minOx - 3.0, (minOz + maxOz) * .5)], 2.1);
    return placed;
  }

  const VILLAGE_VARIANT_SEQ = [1, 2, 0, 5, 6, 4, 7, 1, 8, 9, 2, 5, 3, 6, 7];
  function buildVillage(center, angle, want, seed) {
    // 先铺设穿村主巷并同步至 collisionGuard，随后民居自动夹巷错落择址，零压路、零穿墙！
    addRoad([
      [center.x - Math.cos(angle) * 22, center.z - Math.sin(angle) * 22],
      [center.x, center.z],
      [center.x + Math.cos(angle) * 22, center.z + Math.sin(angle) * 22],
    ], 1.6);
    let placed = 0;
    for (let attempt = 0; attempt < want * 28 && placed < want; attempt++) {
      const ringT = Math.min(1, attempt / Math.max(8, want * 16));
      const radius = 5.4 + (ringT * .55 + seeded(attempt + seed) * .45) * 23;
      const theta = angle + attempt * 2.39996 + (seeded(attempt * 3 + seed) - .5) * .45;
      const x = center.x + Math.cos(theta) * radius, z = center.z + Math.sin(theta) * radius;
      if (blocked(x, z, 1.35)) continue;
      const houseYaw = angle + (seeded(attempt * 5 + seed) > .5 ? 0 : Math.PI) + (seeded(attempt * 7 + seed) - .5) * .38;
      const vSeed = VILLAGE_VARIANT_SEQ[(placed + Math.abs(Math.round(seed))) % VILLAGE_VARIANT_SEQ.length];
      if (placeHouse(x, z, .76 + seeded(attempt + 7) * .26, houseYaw, vSeed)) placed++;
    }
    if (placed < 1) return 0;
    // 村边随附 2~3 座金黄圆顶谷草垛，增强村舍烟火聚落感
    for (let h = 0; h < 2; h++) {
      const ha = angle + h * 2.7 + .6, hr = 11 + h * 4.5;
      const hx = center.x + Math.cos(ha) * hr, hz = center.z + Math.sin(ha) * hr;
      const hg = groundAt(hx, hz);
      if (hg > .9 && !nearBuilding(hx, hz, .5)) {
        const hayLight = mats.thatch;
        const hayDark = mats.thatchDark ?? mats.thatch;
        const base = new THREE.Mesh(new THREE.CylinderGeometry(.88, 1.12, 1.18, 9), hayLight);
        base.position.set(hx, hg + .59, hz); root.add(base);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(1.22, 1.24, 9), hayDark);
        cap.position.set(hx, hg + 1.80, hz); root.add(cap);
        beam(root, [hx, hg, hz], [hx, hg + 2.62, hz], .05, mats.timber ?? mats.darkWood, 5);
      }
    }
    return placed;
  }

  // 返回位于真实水面 (<= -.28) 的近岸点，其中 direction 指向干燥陆地 (> .7)
  function findWaterShore(worldX, zTarget, spread = 380) {
    let best = null;
    for (let ring = 0; ring <= spread; ring += 16) {
      for (let step = 0; step < 20; step++) {
        const angle = step / 20 * TAU + ring * .05;
        const x = worldX + Math.cos(angle) * ring, z = zTarget + Math.sin(angle) * ring * .85;
        if (groundAt(x, z) > -.28) continue;
        let land = null;
        for (let probe = 0; probe < 16 && !land; probe++) {
          const direction = probe / 16 * TAU;
          for (const distance of [10, 18, 26, 34, 42]) {
            if (groundAt(x + Math.cos(direction) * distance, z + Math.sin(direction) * distance) > .7) {
              land = { direction, distance };
              break;
            }
          }
        }
        if (!land) continue;
        if (blocked(x, z, 6)) continue;
        if (corridorDistance(x, z) < 30) continue;
        if (!best || ring < best.ring) best = { x, z, direction: land.direction, distance: land.distance, ring };
      }
      if (best) break;
    }
    return best;
  }

  // 构建精致宋式水上吊脚渔舍（木桩台基、护栏、四角穿斗立柱、板门、花格木窗、厚草脊束与叉手压脊木，彻底杜绝无窗方盒子）
  function buildDetailedStiltHut(hutX, hutZ, deckY, angle, isThatchHut, hutWallMat, hutRoofMat, postMat) {
    const grp = new THREE.Group();
    grp.position.set(hutX, deckY, hutZ);
    grp.rotation.y = angle;
    root.add(grp);

    // 1. 临水木平台与水下四立桩 + 斜撑横木
    box(grp, [4.6, .22, 3.8], [0, 0, 0], mats.woodLight);
    for (const dx of [-1.95, 1.95]) for (const dz of [-1.55, 1.55]) {
      beam(grp, [dx, -deckY - 1.25, dz], [dx, .06, dz], .11, mats.darkWood, 6);
    }
    beam(grp, [-1.95, -.55, -1.55], [1.95, -.55, -1.55], .06, mats.darkWood, 5);
    beam(grp, [-1.95, -.55, 1.55], [1.95, -.55, 1.55], .06, mats.darkWood, 5);

    // 2. 平台临水木竹护栏（正面留出登船踏口）
    for (const sx of [-2.12, 2.12]) {
      beam(grp, [sx, .08, -1.72], [sx, .78, -1.72], .045, postMat, 5);
      beam(grp, [sx, .08, 1.72], [sx, .78, 1.72], .045, postMat, 5);
      beam(grp, [sx, .72, -1.72], [sx, .72, 1.72], .04, mats.woodLight, 5);
    }
    beam(grp, [-2.12, .72, -1.72], [2.12, .72, -1.72], .04, mats.woodLight, 5);
    beam(grp, [-2.12, .72, 1.72], [-.75, .72, 1.72], .04, mats.woodLight, 5);
    beam(grp, [.75, .72, 1.72], [2.12, .72, 1.72], .04, mats.woodLight, 5);

    // 3. 墙体、外露穿斗木柱、双扇木板门与四面木框支摘窗
    const w = 3.6, h = 2.12, d = 2.76;
    box(grp, [w, h, d], [0, .11 + h * .5, 0], hutWallMat);
    for (const cx of [-w * .49, w * .49]) for (const cz of [-d * .49, d * .49]) {
      beam(grp, [cx, .10, cz], [cx, .11 + h, cz], .065, postMat, 5);
    }
    // 正背双面木门与左右花格木窗
    for (const faceSign of [1, -1]) {
      const fz = faceSign * (d * .5 + .025);
      if (faceSign === 1) {
        box(grp, [.78, 1.52, .06], [0, .87, fz], postMat);
        box(grp, [.92, .08, .10], [0, 1.66, fz], mats.woodLight);
      }
      for (const wx of [-1.08, 1.08]) {
        box(grp, [.62, .58, .06], [wx, 1.24, fz], mats.window ?? postMat);
        box(grp, [.72, .07, .09], [wx, 1.55, fz], postMat);
        box(grp, [.72, .06, .09], [wx, .93, fz], mats.woodLight);
      }
    }
    // 左右山墙通气木窗与廊下鱼篓
    for (const sideSign of [-1, 1]) {
      const sx = sideSign * (w * .5 + .025);
      box(grp, [.06, .54, .64], [sx, 1.24, 0], mats.window ?? postMat);
      box(grp, [.09, .07, .74], [sx, 1.53, 0], postMat);
    }
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, .42, 7), mats.reed ?? mats.woodLight);
    basket.position.set(1.45, .32, 1.52);
    grp.add(basket);

    // 4. 屋顶：茅草渔舍配直檐人字悬山/歇山叠草顶，瓦舍配青黛飞檐
    if (isThatchHut) {
      roof(grp, 4.95, 4.05, 1.24, [0, .11 + h, 0], mats, hutRoofMat, hutWallMat);
    } else {
      roof(grp, 4.85, 3.92, 1.15, [0, .11 + h, 0], mats, hutRoofMat, hutWallMat);
    }
  }

  function buildWaterVillage(worldX, zTarget, want, seed) {
    const shore = findWaterShore(worldX, zTarget);
    if (!shore) return 0;
    const toLand = new THREE.Vector3(Math.cos(shore.direction), 0, Math.sin(shore.direction));
    const along = new THREE.Vector3(-toLand.z, 0, toLand.x);
    const deckY = 1.18;
    const count = clamp(want + 2, 4, 7);
    let placed = 0;
    const platforms = [];
    for (let index = 0; index < count; index++) {
      const shift = (index - (count - 1) / 2) * 8.2;
      const depth = 5 + seeded(seed + index) * 8.5;
      const x = shore.x + along.x * shift - toLand.x * depth;
      const z = shore.z + along.z * shift - toLand.z * depth;
      if (groundAt(x, z) > -.24) continue;
      if (platforms.some(point => Math.hypot(point[0] - x, point[1] - z) < 5.2)) continue;
      const angle = Math.atan2(along.x, along.z) + (seeded(seed + index * 7) - .5) * .18;
      const isThatchHut = (index + Math.abs(Math.round(seed))) % 3 !== 2;
      const hutWallMat = isThatchHut
        ? (index % 2 === 0 ? (mats.mudWall ?? mats.sand) : (mats.wattleWall ?? mats.sand))
        : mats.wall;
      const hutRoofMat = isThatchHut
        ? (index % 2 === 0 ? mats.thatch : (mats.thatchDark ?? mats.thatch))
        : mats.roof;
      const postMat = isThatchHut ? (mats.timber ?? mats.darkWood) : mats.darkWood;

      buildDetailedStiltHut(x, z, deckY, angle, isThatchHut, hutWallMat, hutRoofMat, postMat);
      const halfWidth = 3.7 / 2, halfDepth = 2.8 / 2;
      const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle));
      const extentX = halfWidth * cos + halfDepth * sin, extentZ = halfWidth * sin + halfDepth * cos;
      colliders.push({ type: 'box', min: [x - extentX, deckY - .1, z - extentZ], max: [x + extentX, deckY + 2.2, z + extentZ] });
      platforms.push([x, z]);
      placed++;
    }
    if (placed === 0) return 0;
    // 相邻水上吊脚渔舍之间架设穿水木栈连廊，使水村浑然一体
    for (let k = 1; k < platforms.length; k++) {
      const [x0, z0] = platforms[k - 1];
      const [x1, z1] = platforms[k];
      const dSpan = Math.hypot(x1 - x0, z1 - z0);
      if (dSpan > 3.8 && dSpan < 14.5) {
        const mx = (x0 + x1) * .5, mz = (z0 + z1) * .5;
        const catwalk = box(root, [dSpan - 2.4, .14, 1.05], [mx, deckY - .03, mz], mats.woodLight);
        catwalk.rotation.y = Math.atan2(-(z1 - z0), x1 - x0);
        beam(root, [mx, -1.2, mz], [mx, deckY, mz], .08, mats.darkWood, 5);
      }
    }
    const first = platforms[Math.floor(platforms.length / 2)];
    // 沿从水村向岸边的方向寻找最近干岸水际点，用短促立体木栈桥衔接，绝不横拉长条纸带穿过海滩
    let edgeDist = shore.distance;
    for (let d = 6; d <= shore.distance; d += 3) {
      if (groundAt(shore.x + toLand.x * d, shore.z + toLand.z * d) > .38) { edgeDist = d; break; }
    }
    const shorePoint = [shore.x + toLand.x * edgeDist, shore.z + toLand.z * edgeDist];
    const walkDx = first[0] - shorePoint[0], walkDz = first[1] - shorePoint[1];
    const walkLen = Math.hypot(walkDx, walkDz);
    if (walkLen > 1 && walkLen < 24) {
      const walkMidX = (shorePoint[0] + first[0]) * .5, walkMidZ = (shorePoint[1] + first[1]) * .5;
      const walkPlank = box(root, [walkLen, .16, 1.55], [walkMidX, deckY - .04, walkMidZ], mats.woodLight);
      walkPlank.rotation.y = Math.atan2(-walkDz, walkDx);
      beam(root, [walkMidX, -1.0, walkMidZ], [walkMidX, deckY, walkMidZ], .09, mats.darkWood);
    }
    stats.houses += placed;
    stats.waterVillages++;
    const center = platforms[Math.floor(platforms.length / 2)];
    placedSites.push({ kind: 'water-village', scrollX: seed, x: center[0], z: center[1], houses: placed });
    return placed;
  }

  function placeVillage(site) {
    const worldX = scrollToWorldX(site.scrollX);
    const mountainFoot = site.setting === '山脚';
    const footZone = { groundMin: 1.8, groundMax: 25, waterNear: 0, flatLimit: 3.8, spread: 420 };
    const zones = mountainFoot ? [[-240, footZone], [-160, footZone], [-95, footZone], [260, { groundMin: 1.0, groundMax: 24, waterNear: 0, flatLimit: 3.8, spread: 420 }]] : [
      [250, { groundMin: .9, groundMax: 22, waterNear: 65, flatLimit: 3.8, spread: 340 }],
      [175, { groundMin: .9, groundMax: 20, waterNear: 65, flatLimit: 3.6, spread: 340 }],
      [70, { groundMin: .9, groundMax: 20, waterNear: 55, flatLimit: 3.8 }],
      [350, { groundMin: .9, groundMax: 24, waterNear: 85, flatLimit: 4.0, spread: 380 }],
      [520, { groundMin: .9, groundMax: 25, waterNear: 110, flatLimit: 4.0, spread: 420 }],
      [-175, footZone],
    ];
    const want = site.kind === 'estate'
      ? clamp((site.houses ?? 4) + 3, 5, 12)
      : clamp(Math.round((site.houses ?? 3) * 2.2 + 3), 7, 13);
    const angle = (site.scrollX * .017) % TAU;
    let candidates = [];
    for (const [zTarget, options] of zones) {
      candidates = findCandidates(worldX, zTarget, { ...options, clearRadius: site.kind === 'estate' ? 26 : 22 });
      if (candidates.length) break;
    }
    if (candidates.length === 0) {
      let relaxed = [];
      for (const [zTarget, options] of zones) {
        relaxed = findCandidates(worldX, zTarget, { ...options, clearRadius: site.kind === 'estate' ? 16 : 12, spread: 680 });
        if (relaxed.length) break;
      }
      if (relaxed.length) {
        const center = relaxed[0];
        if (site.kind === 'estate') {
          const placed = buildEstate(center, angle, 6);
          if (placed) { stats.estates++; placedSites.push({ kind: 'estate', scrollX: site.scrollX, x: center.x, z: center.z, houses: placed }); return; }
        } else {
          const placed = buildVillage(center, angle, 6, site.scrollX);
          if (placed) { stats.villages++; placedSites.push({ kind: 'village', scrollX: site.scrollX, x: center.x, z: center.z, houses: placed }); return; }
        }
      }
      // 注意：若降级为水村，保持 kind === 'water-village'，以确保所有 village/estate 地标都在干燥陆面、所有 water-village 都在水面上！
      const waterPlaced = buildWaterVillage(worldX, mountainFoot ? -80 : 190, want, site.scrollX);
      if (waterPlaced) return;
      const fallbackDry = findCandidates(worldX, mountainFoot ? -180 : 320, { groundMin: .85, groundMax: 26, waterNear: 0, flatLimit: 4.2, spread: 1200, clearRadius: 8 });
      if (fallbackDry.length) {
        const center = fallbackDry[0];
        if (placeHouse(center.x, center.z, .72, angle)) {
          if (site.kind === 'estate') stats.estates++; else stats.villages++;
          placedSites.push({ kind: site.kind, scrollX: site.scrollX, x: center.x, z: center.z, houses: 1 });
          return;
        }
      }
      stats.skipped++; stats.noCenter++; return;
    }
    for (const center of candidates) {
      if (site.kind === 'estate') {
        const placed = buildEstate(center, angle, want);
        if (placed) { stats.estates++; placedSites.push({ kind: 'estate', scrollX: site.scrollX, x: center.x, z: center.z, houses: placed }); return; }
      } else {
        const placed = buildVillage(center, angle, want, site.scrollX);
        if (placed) { stats.villages++; placedSites.push({ kind: 'village', scrollX: site.scrollX, x: center.x, z: center.z, houses: placed }); return; }
      }
    }
    const waterPlaced = buildWaterVillage(worldX, mountainFoot ? -80 : 190, want, site.scrollX);
    if (waterPlaced) return;
    const fallback = findCandidates(worldX, mountainFoot ? -140 : 180, { groundMin: .85, groundMax: 26, waterNear: 0, flatLimit: 4.2, spread: 1100, clearRadius: 8 });
    if (fallback.length) {
      const center = fallback[0];
      if (placeHouse(center.x, center.z, .7, angle)) {
        if (site.kind === 'estate') stats.estates++; else stats.villages++;
        placedSites.push({ kind: site.kind, scrollX: site.scrollX, x: center.x, z: center.z, houses: 1 });
        return;
      }
    }
    stats.skipped++; stats.noHouses++;
  }

  function placePavilion(site) {
    const worldX = scrollToWorldX(site.scrollX);
    const candidates = [
      ...findCandidates(worldX, 150, { groundMin: .8, groundMax: 28, clearRadius: 14, spread: 240, waterNear: 52 }),
      ...findCandidates(worldX, -140, { groundMin: 1.2, groundMax: 42, clearRadius: 14, spread: 240, waterNear: 65 }),
      ...findCandidates(worldX, 340, { groundMin: .8, groundMax: 30, clearRadius: 14, spread: 260, waterNear: 60 }),
    ];
    if (candidates.length === 0) { stats.skipped++; return; }
    for (const center of candidates) {
      if (!site.onWater) {
        try {
          pavilion(root, center.x, center.z, .62 + seeded(site.scrollX) * .22, mats, colliders, groundAt);
          placedSites.push({ kind: 'pavilion', scrollX: site.scrollX, x: center.x, z: center.z, houses: 0 });
          stats.pavilions++;
          return;
        } catch (error) {
          continue;
        }
      }
      let shore = null;
      for (let index = 0; index < 48 && !shore; index++) {
        const angle = seeded(index + site.scrollX) * TAU, distance = 8 + seeded(index * 5 + site.scrollX) * 32;
        const x = center.x + Math.cos(angle) * distance, z = center.z + Math.sin(angle) * distance;
        if (groundAt(x, z) < -.24) shore = { x, z };
      }
      if (!shore) continue;
      const deckY = 1.55;
      const deck = box(root, [6.4, .22, 6], [shore.x, deckY, shore.z], mats.woodLight);
      deck.rotation.y = seeded(site.scrollX) * TAU;
      for (const dx of [-2.6, 2.6]) for (const dz of [-2.4, 2.4]) beam(root, [shore.x + dx, -1.2, shore.z + dz], [shore.x + dx, deckY, shore.z + dz], .13, mats.darkWood);
      for (const side of [-1, 1]) beam(root, [shore.x - 2.8, deckY + .9, shore.z + side * 2.6], [shore.x + 2.8, deckY + .9, shore.z + side * 2.6], .07, mats.darkWood);
      roof(root, 7.2, 6.8, 1.8, [shore.x, deckY + 2.6, shore.z], mats);
      for (const dx of [-2.6, 2.6]) for (const dz of [-2.4, 2.4]) beam(root, [shore.x + dx, deckY, shore.z + dz], [shore.x + dx, deckY + 2.2, shore.z + dz], .12, mats.darkWood);
      colliders.push({ type: 'box', min: [shore.x - 3.2, deckY - .2, shore.z - 3.1], max: [shore.x + 3.2, deckY + 2.4, shore.z + 3.1] });
      ribbon(root, [[center.x, Math.max(.45, center.ground) + .1, center.z], [shore.x, deckY - .04, shore.z]], 1.35, mats.woodLight);
      placedSites.push({ kind: 'pavilion', scrollX: site.scrollX, x: shore.x, z: shore.z, houses: 0 });
      stats.pavilions++;
      return;
    }
    stats.skipped++;
  }

  // 返回位于干燥岸面 (.6..6.5m) 且紧邻深水的桥头候选点，direction 指向水面
  function findShoreCandidates(worldX, zPreferences = [150, 320, -110, 440], maxRing = 280, perBandLimit = 10) {
    const list = [];
    for (const zPreference of zPreferences) {
      let bandCount = 0;
      for (let ring = 0; ring <= maxRing; ring += 18) {
        for (let step = 0; step < 20; step++) {
          const angle = step / 20 * TAU + ring * .07;
          const x = worldX + Math.cos(angle) * ring;
          const z = zPreference + Math.sin(angle) * ring;
          const ground = groundAt(x, z);
          if (ground < .6 || ground > 6.5) continue;
          if (blocked(x, z, 6)) continue;
          for (let probe = 0; probe < 16; probe++) {
            const direction = probe / 16 * TAU;
            let water = null;
            for (const distance of [4, 8, 14, 20]) {
              if (groundAt(x + Math.cos(direction) * distance, z + Math.sin(direction) * distance) < -.2) {
                water = { direction, distance };
                break;
              }
            }
            if (water) {
              list.push({ x, z, ground, direction: water.direction, ring });
              bandCount++;
              break;
            }
          }
          if (bandCount >= perBandLimit) break;
        }
        if (bandCount >= perBandLimit) break;
      }
    }
    return list.sort((a, b) => a.ring - b.ring);
  }

  function findShore(worldX, zPreference = 150) {
    return findShoreCandidates(worldX, [zPreference, 300, -120])[0] ?? null;
  }

  // 严格寻找两岸均为干燥实地、桥下中央为真实水道的跨水桥位，绝不修建悬在半江的断头桥！
  function findTwoBankCrossing(worldX, long) {
    const candidates = findShoreCandidates(worldX, [160, 320, 430, -90, 520], 620, 8);
    const minSpan = long ? 36 : 12;
    const maxSpan = long ? 235 : 148;
    let best = null;
    for (const shore of candidates) {
      for (let probe = -6; probe <= 6; probe++) {
        const angle = shore.direction + probe * .20;
        const dx = Math.cos(angle), dz = Math.sin(angle);
        let sawWater = false;
        for (let dist = 6; dist <= maxSpan; dist += 2) {
          const px = shore.x + dx * dist, pz = shore.z + dz * dist;
          const g = groundAt(px, pz);
          if (g < -.18) {
            sawWater = true;
            continue;
          }
          if (sawWater && dist >= minSpan && g > .6 && g < 9.5 && !blocked(px, pz, 5)) {
            const midG = groundAt(shore.x + dx * dist * .5, shore.z + dz * dist * .5);
            if (midG < -.16) {
              const score = shore.ring * .45 + dist;
              if (!best || score < best.score) {
                best = { shore, farLand: { x: px, z: pz, ground: g }, span: dist, direction: new THREE.Vector3(dx, 0, dz), score };
              }
            }
            break;
          }
        }
      }
      if (best && shore.ring > 180) break;
    }
    return best;
  }

  const scrollBridgeMaterials = {
    paleGranite: new THREE.MeshStandardMaterial({ color: 0xcfcac0, roughness: 0.82 }),
    bluestone: new THREE.MeshStandardMaterial({ color: 0x7b8783, roughness: 0.87 }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0x8a3328, roughness: 0.78 }),
    bambooCulm: new THREE.MeshStandardMaterial({ color: 0x829555, roughness: 0.80 }),
    bambooAged: new THREE.MeshStandardMaterial({ color: 0xa49663, roughness: 0.86 }),
  };

  function placeBridge(site) {
    const worldX = scrollToWorldX(site.scrollX);
    const wantLong = site.bridgeKind === '长桥' || site.bridgeKind === '廊桥';
    const covered = site.bridgeKind === '廊桥';
    const crossing = findTwoBankCrossing(worldX, wantLong) ?? (wantLong ? findTwoBankCrossing(worldX, false) : null);
    if (!crossing) { stats.skipped++; return; }

    const { shore, farLand, span, direction } = crossing;
    const long = wantLong && span >= 36;
    if (long) stats.longBridges++;

    // 四大画卷桥梁形制与材质：
    // 1) covered ('廊桥'): 飞檐黛瓦八字撑拱木石风雨廊桥
    // 2) long ('长桥'): 北宋贯木拱骨飞阁长桥 + 棱形分水尖石墩
    // 3) stoneArch: 乡野青石单券/双券实腹古石拱桥（配券筒、撞券石墙、石栏板与抱鼓石）
    // 4) bambooLog: 山溪青竹楠木栈桥（竹排捆扎梁 + 交叉竹木排架）
    const styleHash = seeded(site.scrollX * 0.137 + span);
    const bridgeArchetype = covered
      ? 'covered-gallery'
      : long
        ? 'song-rainbow-long'
        : (span <= 30 && styleHash < 0.48)
          ? 'stone-arch'
          : (styleHash < 0.78 ? 'bamboo-log' : 'timber-trestle');

    const isStoneBridge = bridgeArchetype === 'stone-arch';
    const isBambooBridge = bridgeArchetype === 'bamboo-log';
    const bridgeWidth = covered ? 3.1 : long ? 2.9 : isStoneBridge ? 2.45 : 1.85;
    const archRise = covered ? 1.85 : long ? 2.35 : isStoneBridge ? 2.05 : (isBambooBridge ? 0.68 : 1.15);

    const baseStart = Math.max(shore.ground, .8) + .22;
    const baseEnd = Math.max(farLand.ground, .8) + .22;
    const steps = Math.max(10, Math.ceil(span / 1.9));
    const samples = [];
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const x = shore.x + direction.x * t * span, z = shore.z + direction.z * t * span;
      const arch = Math.sin(t * Math.PI) * archRise;
      samples.push([x, THREE.MathUtils.lerp(baseStart, baseEnd, t) + arch, z]);
    }
    const deckMat = isStoneBridge
      ? (mats.flagstoneRoad ?? scrollBridgeMaterials.bluestone)
      : isBambooBridge
        ? scrollBridgeMaterials.bambooAged
        : mats.woodLight;
    ribbon(root, samples, bridgeWidth, deckMat);

    const bridgeYaw = Math.atan2(direction.x, direction.z);
    const sideX = -direction.z, sideZ = direction.x;

    // 两岸石砌雁翅桥台（竹木栈桥配卵石干砌驳岸，石拱/廊桥/长桥配条石八字桥台与抱鼓石）
    for (const [ep, dirSign] of [[samples[0], 1], [samples[samples.length - 1], -1]]) {
      const abutMat = isBambooBridge ? mats.rock : scrollBridgeMaterials.bluestone;
      const abut = box(root, [bridgeWidth + (isBambooBridge ? .5 : 1.0), Math.max(1.5, ep[1] + 1.1), isBambooBridge ? 1.4 : 2.1], [ep[0], (ep[1] - 1.0) * .5, ep[2]], abutMat);
      abut.rotation.y = bridgeYaw;
      if (isStoneBridge || covered || long) {
        for (const s of [-1, 1]) {
          const dx = ep[0] + sideX * s * (bridgeWidth * .5 + .14) - direction.x * dirSign * .35;
          const dz = ep[2] + sideZ * s * (bridgeWidth * .5 + .14) - direction.z * dirSign * .35;
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .18, 12), scrollBridgeMaterials.paleGranite);
          drum.position.set(dx, ep[1] + .28, dz);
          drum.rotation.z = Math.PI * .5;
          drum.rotation.y = bridgeYaw;
          drum.castShadow = true;
          root.add(drum);
        }
      }
    }

    const deckHalf = bridgeWidth / 2 + .18;
    for (let step = 0; step + 1 < samples.length; step += 2) {
      const a = samples[step], b = samples[Math.min(step + 2, samples.length - 1)];
      const corners = [
        [a[0] + sideX * deckHalf, a[2] + sideZ * deckHalf],
        [a[0] - sideX * deckHalf, a[2] - sideZ * deckHalf],
        [b[0] + sideX * deckHalf, b[2] + sideZ * deckHalf],
        [b[0] - sideX * deckHalf, b[2] - sideZ * deckHalf],
      ];
      const xs = corners.map(point => point[0]), zs = corners.map(point => point[1]);
      const low = Math.min(a[1], b[1]) - .18, high = Math.max(a[1], b[1]) + .28;
      colliders.push({ type: 'box', min: [Math.min(...xs), low, Math.min(...zs)], max: [Math.max(...xs), high, Math.max(...zs)] });
    }

    // 若为北宋虹桥长桥或风雨廊桥：桥下增设八字贯木拱肋，彻底消除薄板悬空感！
    if (long || covered) {
      const chordTs = [0.04, 0.24, 0.50, 0.76, 0.96];
      for (const s of [-1, 0, 1]) {
        const off = s * (bridgeWidth * .44);
        const ribMat = s === 0 ? mats.timber ?? mats.wood : scrollBridgeMaterials.vermilion;
        for (let k = 1; k < chordTs.length; k++) {
          const t0 = chordTs[k - 1], t1 = chordTs[k];
          const p0 = samples[Math.round(t0 * steps)], p1 = samples[Math.round(t1 * steps)];
          beam(
            root,
            [p0[0] + sideX * off, p0[1] - (k === 1 || k === chordTs.length - 1 ? .68 : .36), p0[2] + sideZ * off],
            [p1[0] + sideX * off, p1[1] - (k === chordTs.length - 1 ? .68 : .36), p1[2] + sideZ * off],
            .085,
            ribMat,
          );
        }
      }
    }

    for (let step = 1; step < samples.length; step++) {
      const previous = samples[step - 1], current = samples[step];
      const u0 = (step - 1) / steps, u1 = step / steps, um = (u0 + u1) * .5;
      const segDx = current[0] - previous[0], segDy = current[1] - previous[1], segDz = current[2] - previous[2];
      const segLen = Math.hypot(segDx, segDy, segDz) || .5;
      const mx = (previous[0] + current[0]) * .5, my = (previous[1] + current[1]) * .5, mz = (previous[2] + current[2]) * .5;
      const railOffset = bridgeWidth * .5 - .14;

      if (isStoneBridge) {
        // 乡野青石古拱桥：真实圆弧石砌券筒 + 实腹撞券石墙 + 拾级青石阶 + 雕花石栏板
        const archDrop0 = THREE.MathUtils.lerp(1.55, .30, Math.sin(u0 * Math.PI));
        const archDrop1 = THREE.MathUtils.lerp(1.55, .30, Math.sin(u1 * Math.PI));
        const iy0 = previous[1] - archDrop0, iy1 = current[1] - archDrop1;
        const archMidY = (iy0 + iy1) * .5;
        const archPitch = -Math.atan2(iy1 - iy0, Math.hypot(segDx, segDz));
        const vault = box(root, [bridgeWidth + .14, .28, segLen + .08], [mx, archMidY, mz], scrollBridgeMaterials.paleGranite);
        vault.rotation.set(archPitch, bridgeYaw, 0, 'YXZ');

        const spandrelH = Math.max(.14, (my - .14) - (archMidY + .10));
        if (spandrelH > .16) {
          const spandrel = box(root, [bridgeWidth - .08, spandrelH, segLen + .05], [mx, archMidY + .10 + spandrelH * .5, mz], scrollBridgeMaterials.bluestone);
          spandrel.rotation.y = bridgeYaw;
        }
        const tread = box(root, [bridgeWidth + .08, .12, segLen * .92], [mx, my - .04, mz], scrollBridgeMaterials.paleGranite);
        tread.rotation.y = bridgeYaw;

        for (const side of [-1, 1]) {
          const ox = sideX * side * railOffset, oz = sideZ * side * railOffset;
          const panel = box(root, [.11, .48, segLen * .88], [mx + ox, my + .34, mz + oz], scrollBridgeMaterials.bluestone);
          panel.rotation.y = bridgeYaw;
          beam(root, [previous[0] + ox, previous[1] + .72, previous[2] + oz], [current[0] + ox, current[1] + .72, current[2] + oz], .055, scrollBridgeMaterials.paleGranite);
          if (step % 3 === 0 || step === 1 || step === samples.length - 1) {
            beam(root, [current[0] + ox, current[1] - .05, current[2] + oz], [current[0] + ox, current[1] + .92, current[2] + oz], .072, scrollBridgeMaterials.paleGranite);
          }
        }
        if (Math.abs(um - .5) < .55 / steps) {
          for (const side of [-1, 1]) {
            const kx = mx + sideX * side * (bridgeWidth * .5 + .10), kz = mz + sideZ * side * (bridgeWidth * .5 + .10);
            const key = box(root, [.24, .36, .32], [kx, archMidY + .06, kz], scrollBridgeMaterials.paleGranite);
            key.rotation.y = bridgeYaw;
          }
        }
      } else if (isBambooBridge) {
        // 山溪青竹原木栈桥：五根翠绿老楠竹捆扎纵梁 + 横向劈竹踏板 + 双道青竹扶手
        for (const bOff of [-.72, -.36, 0, .36, .72]) {
          const bxOff = sideX * bOff, bzOff = sideZ * bOff;
          beam(root, [previous[0] + bxOff, previous[1] - .10, previous[2] + bzOff], [current[0] + bxOff, current[1] - .10, current[2] + bzOff], .052, scrollBridgeMaterials.bambooCulm);
        }
        const slat = box(root, [bridgeWidth + .12, .055, .32], [mx, my + .016, mz], step % 2 === 0 ? scrollBridgeMaterials.bambooAged : scrollBridgeMaterials.bambooCulm);
        slat.rotation.y = bridgeYaw;
        for (const side of [-1, 1]) {
          const ox = sideX * side * railOffset, oz = sideZ * side * railOffset;
          beam(root, [previous[0] + ox, previous[1] + .84, previous[2] + oz], [current[0] + ox, current[1] + .84, current[2] + oz], .038, scrollBridgeMaterials.bambooCulm);
          beam(root, [previous[0] + ox, previous[1] + .44, previous[2] + oz], [current[0] + ox, current[1] + .44, current[2] + oz], .028, scrollBridgeMaterials.bambooAged);
          if (step % 2 === 0 || step === 1) {
            beam(root, [current[0] + ox, current[1] - .12, current[2] + oz], [current[0] + ox, current[1] + .92, current[2] + oz], .042, scrollBridgeMaterials.bambooCulm);
          }
        }
      } else {
        // 宋式木梁桥 / 廊桥 / 虹桥：朱漆或老杉木寻杖勾栏 + 厚木横铺桥板
        const railMat = (covered || long) ? scrollBridgeMaterials.vermilion : mats.darkWood;
        for (const side of [-1, 1]) {
          const ox = sideX * side * railOffset, oz = sideZ * side * railOffset;
          beam(root, [previous[0] + ox * .92, previous[1] - .14, previous[2] + oz * .92], [current[0] + ox * .92, current[1] - .14, current[2] + oz * .92], .082, mats.darkWood);
          beam(root, [previous[0] + ox, previous[1] + .94, previous[2] + oz], [current[0] + ox, current[1] + .94, current[2] + oz], .052, railMat);
          beam(root, [previous[0] + ox, previous[1] + .48, previous[2] + oz], [current[0] + ox, current[1] + .48, current[2] + oz], .034, mats.wood);
          if (step % 2 === 0 || step === 1 || step === samples.length - 1) {
            beam(root, [current[0] + ox, current[1] + 1.02, current[2] + oz], [current[0] + ox, current[1] - .16, current[2] + oz], .056, railMat);
          }
        }
        const plank = box(root, [bridgeWidth + .10, .072, .38], [mx, my + .018, mz], step % 2 === 0 ? mats.woodLight : mats.wood);
        plank.rotation.y = bridgeYaw;
      }

      // 涉水桥墩/排架（严格避开正中航道跨中点，确保桥洞下舟船通航净空！）
      const midDist = Math.abs(step - samples.length * .5);
      if (!isStoneBridge && step % 3 === 0 && midDist > 2.4 && groundAt(current[0], current[2]) < .2) {
        const pierSpan = bridgeWidth * .42;
        const pAx = current[0] - direction.z * pierSpan, pAz = current[2] + direction.x * pierSpan;
        const pBx = current[0] + direction.z * pierSpan, pBz = current[2] - direction.x * pierSpan;
        const postMat = isBambooBridge ? scrollBridgeMaterials.bambooCulm : mats.darkWood;
        beam(root, [pAx, -1.25, pAz], [pAx, current[1] - .12, pAz], isBambooBridge ? .078 : .10, postMat);
        beam(root, [pBx, -1.25, pBz], [pBx, current[1] - .12, pBz], isBambooBridge ? .078 : .10, postMat);
        beam(root, [pAx, -.22, pAz], [pAx, .22, pAz], .112, mats.foliage ?? mats.darkWood);
        beam(root, [pBx, -.22, pBz], [pBx, .22, pBz], .112, mats.foliage ?? mats.darkWood);
        if (current[1] > 1.15) {
          beam(root, [pAx, .18, pAz], [pBx, current[1] - .22, pBz], .045, isBambooBridge ? scrollBridgeMaterials.bambooAged : mats.wood);
          beam(root, [pBx, .18, pBz], [pAx, current[1] - .22, pAz], .045, isBambooBridge ? scrollBridgeMaterials.bambooAged : mats.wood);
        }
      }
      if (covered && step % 2 === 0) {
        for (const side of [-1, 1]) {
          const ox = sideX * side * (bridgeWidth * .5 - .12), oz = sideZ * side * (bridgeWidth * .5 - .12);
          beam(root, [current[0] + ox, current[1], current[2] + oz], [current[0] + ox, current[1] + 2.28, current[2] + oz], .078, scrollBridgeMaterials.vermilion);
        }
      }
    }
    // 两端桥头暖光引路风灯柱
    for (const endSample of [samples[0], samples[samples.length - 1]]) {
      const lx = endSample[0] + sideX * (bridgeWidth * .5 + .22);
      const lz = endSample[2] + sideZ * (bridgeWidth * .5 + .22);
      beam(root, [lx, endSample[1] - .2, lz], [lx, endSample[1] + 1.68, lz], .055, isStoneBridge ? scrollBridgeMaterials.bluestone : mats.darkWood);
      box(root, [.24, .32, .24], [lx, endSample[1] + 1.80, lz], mats.window);
    }
    if (covered) {
      const middle = samples[Math.floor(samples.length / 2)];
      // 美人靠长凳与飞檐黛瓦长廊屋面
      for (const side of [-1, 1]) {
        const bxOff = sideX * side * (bridgeWidth * .5 - .18), bzOff = sideZ * side * (bridgeWidth * .5 - .18);
        const bench = box(root, [.30, .12, Math.min(span * .50, 19)], [middle[0] + bxOff, middle[1] + .42, middle[2] + bzOff], scrollBridgeMaterials.vermilion);
        bench.rotation.y = bridgeYaw;
      }
      const covRoof = roof(root, bridgeWidth + 1.35, Math.min(span * .58, 22), 1.42, [middle[0], middle[1] + 2.30, middle[2]], mats);
      covRoof.rotation.y = bridgeYaw;
    }
    if (long && span > 36) {
      const middle = samples[Math.floor(samples.length / 2)];
      for (const offset of [-1.45, 1.45]) {
        for (const alongOff of [-2.2, 2.2]) {
          const px = middle[0] + sideX * offset + direction.x * alongOff;
          const pz = middle[2] + sideZ * offset + direction.z * alongOff;
          beam(root, [px, middle[1], pz], [px, middle[1] + 2.68, pz], .115, scrollBridgeMaterials.vermilion);
        }
      }
      const midPavRoof = roof(root, bridgeWidth + 2.4, 6.6, 1.75, [middle[0], middle[1] + 2.62, middle[2]], mats);
      midPavRoof.rotation.y = bridgeYaw;
      for (let step = 3; step + 2 < samples.length; step += 4) {
        if (Math.abs(step - samples.length * .5) < 2.2) continue;
        const p = samples[step];
        const foot = groundAt(p[0], p[2]);
        if (foot > -1.2) continue;
        const pierHeight = Math.max(2.4, p[1] - foot + .6);
        const stonePier = box(root, [bridgeWidth + .24, pierHeight, 1.35], [p[0], p[1] - pierHeight * .5 - .2, p[2]], scrollBridgeMaterials.bluestone);
        stonePier.rotation.y = bridgeYaw;
        // 分水尖三角形迎水石棱
        for (const s of [-1, 1]) {
          const cw = new THREE.Mesh(new THREE.CylinderGeometry(.62, .74, pierHeight * .9, 3), scrollBridgeMaterials.paleGranite);
          cw.position.set(p[0] + sideX * s * (bridgeWidth * .5 + .35), p[1] - pierHeight * .5 - .2, p[2] + sideZ * s * (bridgeWidth * .5 + .35));
          cw.rotation.y = bridgeYaw + (s > 0 ? 0 : Math.PI);
          cw.castShadow = true;
          root.add(cw);
        }
      }
      for (const side of [-1, 1]) {
        const bx = middle[0] - direction.z * side * 9 + direction.x * side * 6;
        const bz = middle[2] + direction.x * side * 9 + direction.z * side * 6;
        if (!isOpenWater(bx, bz, 5.5, -.24)) continue;
        const boat = createBoat(boatMaterials, { canopy: side < 0, action: side < 0 ? 'pole' : 'row' });
        boat.position.set(bx, .25, bz);
        boat.scale.setScalar(.95);
        root.add(boat);
        boats.push(boat);
        Object.assign(boat.userData, { origin: boat.position.clone(), phase: 1.7 + side, speed: .55 });
      }
      placedSites.push({ kind: 'long-bridge', scrollX: site.scrollX, x: middle[0], z: middle[2], houses: 0, bridgeArchetype });
    }
    if (addFisherman(root, shore.x - direction.z * 3.2, shore.z + direction.x * 3.2, Math.atan2(direction.z, direction.x), mats, groundAt, site.scrollX)) {
      stats.fishermen++;
    }
    const mid = samples[Math.floor(samples.length / 2)];
    placedSites.push({ kind: 'bridge', scrollX: site.scrollX, x: mid[0], z: mid[2], houses: 0, bridgeArchetype });
    stats.bridges++;
  }

  function placeWaterMill(worldX, seed) {
    const shoreList = findShoreCandidates(worldX, [150, 320, -110, 440, 620], 420, 18);
    let chosen = null;
    for (const candidate of shoreList) {
      const toW = new THREE.Vector3(Math.cos(candidate.direction), 0, Math.sin(candidate.direction));
      let waterDist = null;
      for (let d = 2.5; d <= 24; d += 1.5) {
        if (groundAt(candidate.x + toW.x * d, candidate.z + toW.z * d) <= -.12) {
          waterDist = d;
          break;
        }
      }
      if (waterDist === null) continue;
      const edgeX = candidate.x + toW.x * (waterDist - 2.6);
      const edgeZ = candidate.z + toW.z * (waterDist - 2.6);
      if (groundAt(edgeX + toW.x * 3.4, edgeZ + toW.z * 3.4) > -.08) continue;
      for (const setback of [4.8, 6.4, 8.2, 10.0]) {
        const hx = edgeX - toW.x * setback, hz = edgeZ - toW.z * setback;
        if (nearBuilding(hx, hz, 3.0) || nearRoad(hx, hz, 2.5) || nearFixed(hx, hz, 3.0) || nearWaterfallStream(hx, hz, 10)) continue;
        const angle = Math.atan2(toW.x, toW.z);
        const millHouse = placeHouse(hx, hz, .92, angle, 0, { skipCourtyard: true });
        if (millHouse) {
          millHouse.group.name = `scroll-watermill-hut-${seed}`;
          chosen = {
            shore: { x: edgeX, z: edgeZ },
            toWater: toW,
            hutX: hx,
            hutZ: hz,
            hutGround: millHouse.baseY - .16,
            angle,
          };
          break;
        }
      }
      if (chosen) break;
    }
    if (!chosen) { stats.skipped++; return; }
    const { shore, toWater, hutX, hutZ, hutGround, angle } = chosen;
    const along = new THREE.Vector3(-toWater.z, 0, toWater.x);
    const wheelCenter = [shore.x + toWater.x * 3.4, .95, shore.z + toWater.z * 3.4];
    const wheel = new THREE.Group();
    wheel.name = 'water-mill-wheel';
    wheel.position.set(...wheelCenter);
    wheel.rotation.y = Math.atan2(-along.z, along.x);
    root.add(wheel);
    const spinner = new THREE.Group();
    wheel.add(spinner);
    for (const side of [-1.1, 1.1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.1, .12, 7, 28), mats.darkWood);
      rim.rotation.y = Math.PI / 2;
      rim.position.x = side;
      rim.castShadow = true;
      spinner.add(rim);
    }
    for (let index = 0; index < 10; index++) {
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(2.3, .85, .16), mats.wood);
      const angle2 = index / 10 * TAU;
      paddle.position.set(0, Math.sin(angle2) * 2.1, Math.cos(angle2) * 2.1);
      paddle.rotation.x = -angle2;
      paddle.castShadow = true;
      spinner.add(paddle);
    }
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 3.2, 8), mats.darkWood);
    axle.rotation.z = Math.PI / 2;
    axle.castShadow = true;
    spinner.add(axle);
    for (const side of [-1.6, 1.6]) {
      const px = wheelCenter[0] + along.x * side, pz = wheelCenter[2] + along.z * side;
      const py = Math.max(-.6, groundAt(px, pz));
      beam(root, [px + toWater.x * .5, py, pz + toWater.z * .5], [wheelCenter[0] + along.x * side, wheelCenter[1], wheelCenter[2] + along.z * side], .11, mats.darkWood);
      beam(root, [px - toWater.x * .5, py, pz - toWater.z * .5], [wheelCenter[0] + along.x * side, wheelCenter[1], wheelCenter[2] + along.z * side], .11, mats.darkWood);
      beam(root, [px - toWater.x * .45, py + .9, pz - toWater.z * .45], [px + toWater.x * .45, py + .9, pz + toWater.z * .45], .07, mats.darkWood);
    }
    beam(root, [wheelCenter[0] - along.x * 1.6, wheelCenter[1] + .05, wheelCenter[2] - along.z * 1.6], [wheelCenter[0] + along.x * 1.6, wheelCenter[1] + .05, wheelCenter[2] + along.z * 1.6], .08, mats.darkWood);
    const chute = new THREE.Mesh(new THREE.BoxGeometry(.8, .16, 5.2), new THREE.MeshStandardMaterial({ color: 0x7db0bb, transparent: true, opacity: .72, roughness: .3 }));
    chute.position.set(shore.x + toWater.x * .8, wheelCenter[1] + 2.5, shore.z + toWater.z * .8);
    chute.rotation.y = angle; chute.rotation.x = -.42; root.add(chute);
    const flume = new THREE.Mesh(new THREE.BoxGeometry(.9, .35, 6.5), mats.woodLight);
    flume.position.set(hutX - toWater.x * 2.5, hutGround + 2.2, hutZ - toWater.z * 2.5);
    flume.rotation.y = angle;
    root.add(flume);
    millWheels.push({ wheel, spinner, speed: .32 + seeded(seed) * .12 });
    stats.mills++;
    placedSites.push({ kind: 'mill', scrollX: seed, x: wheelCenter[0], z: wheelCenter[2], houses: 0 });
  }

  let movingBoats = 0;
  function placeBoat(site, index) {
    const worldX = scrollToWorldX(site.scrollX);
    const zTarget = clamp(scrollDepthToWorldZ(site.depth), -120, 440);
    const boatKind = site.boatKind ?? '渔船';
    const moving = !site.moored && boatKind !== '帆船' && movingBoats < 6;
    let water = null;
    for (let ring = 0; ring <= 420 && !water; ring += 20) {
      for (let step = 0; step < 20; step++) {
        const angle = (index * 2.3 + step / 20 + ring * .03) * TAU;
        const x = worldX + Math.cos(angle) * ring, z = zTarget + Math.sin(angle) * ring * .85;
        if (!isOpenWater(x, z, 7, -.26)) continue;
        if (boats.some(boat => Math.hypot(boat.position.x - x, boat.position.z - z) < 12)) continue;
        water = { x, z };
        break;
      }
    }
    if (!water) {
      const centerZ = riverCenterAt(worldX);
      if (isOpenWater(worldX, centerZ, 7, -.26)) water = { x: worldX, z: centerZ };
    }
    if (!water) { stats.skipped++; return; }
    const action = moving ? (boatKind === '客船' ? 'pole' : 'row') : 'idle';
    const sail = boatKind === '帆船';
    const boat = createBoat(boatMaterials, { canopy: action === 'pole', action, sail });
    boat.position.set(water.x, .25, water.z);
    boat.rotation.y = seeded(index * 13) * TAU;
    boat.scale.setScalar(sail ? 1.2 : .95 + seeded(index * 7) * .25);
    boat.name = `scroll-boat-${index}`;
    Object.assign(boat.userData, { origin: boat.position.clone(), phase: seeded(index * 17) * TAU, speed: moving ? .55 + seeded(index * 5) * .2 : 0 });
    if (moving) movingBoats++;
    root.add(boat);
    boats.push(boat);
    stats.boats++;
    placedSites.push({ kind: 'boat', scrollX: site.scrollX, x: water.x, z: water.z, houses: 0 });
  }

  function placeWaterfall(site) {
    const worldX = scrollToWorldX(site.scrollX);
    let source = null;
    for (let ring = 0; ring <= 280 && !source; ring += 26) {
      for (let step = 0; step < 16; step++) {
        const angle = step / 16 * TAU + ring * .05;
        const x = worldX + Math.cos(angle) * ring, z = -300 + Math.sin(angle) * (ring + 100) * .7;
        const ground = groundAt(x, z);
        if (ground < 18 || ground > 165) continue;
        if (blocked(x, z, 22)) continue;
        let reach = null;
        for (const direction of [.3, 1.1, 1.57, 2.0, 2.6, 4.7]) {
          let bottom = null;
          let prevG = ground;
          let monotonic = true;
          for (let distance = 16; distance <= 220; distance += 10) {
            const px = x + Math.cos(direction) * distance, pz = z + Math.sin(direction) * distance;
            const g = groundAt(px, pz);
            if (g > prevG + 4 || nearBuilding(px, pz, 16) || nearFixed(px, pz, 16) || nearWaterfallStream(px, pz, 22)) {
              monotonic = false;
              break;
            }
            prevG = Math.min(prevG, g);
            if (g < .2) { bottom = { x: px, z: pz }; break; }
          }
          if (monotonic && bottom) { reach = { bottom, direction }; break; }
        }
        if (reach) { source = { x, z, ground, ...reach }; break; }
      }
    }
    if (!source) { stats.skipped++; return; }
    const points = [];
    for (let step = 0; step <= 26; step++) {
      const t = step / 26;
      const bow = Math.sin(t * Math.PI) * 2.2;
      const len = Math.hypot(source.bottom.x - source.x, source.bottom.z - source.z) || 1;
      const x = THREE.MathUtils.lerp(source.x, source.bottom.x, t) + (source.bottom.x - source.x) / len * bow;
      const z = THREE.MathUtils.lerp(source.z, source.bottom.z, t) + (source.bottom.z - source.z) / len * bow;
      if (nearBuilding(x, z, 15) || nearFixed(x, z, 15)) { stats.skipped++; return; }
      points.push([x, Math.max(.08, groundAt(x, z) + .18), z]);
    }
    waterfallStreams.push({ points, halfWidth: 6.5 });
    const last = points.at(-1), first = points[0];
    const fallLength = Math.hypot(last[0] - first[0], last[2] - first[2]) || 1;
    const sideX = -(last[2] - first[2]) / fallLength, sideZ = (last[0] - first[0]) / fallLength;
    const shifted = offset => points.map(([x, y, z]) => [x + sideX * offset, y, z + sideZ * offset]);
    const main = createWaterfallCascade({ points, width: 5.4, colorTop: 0x8fb8c6, colorBottom: 0xe8f3ec });
    root.add(main.mesh);
    scrollWaterfalls.push(main);
    // 沿整条飞泉涧槽全程铺筑夹岸青绿苍岩与暗青湿石河床，彻底告别绿草皮裸贴纸带
    buildRockyStreamBanks(root, points, mats, groundAt, { halfWidth: 2.9, seed: site.scrollX });
    const tierFoamMaterial = new THREE.MeshBasicMaterial({ color: 0xe8f2ec, transparent: true, opacity: .44, depthWrite: false, side: THREE.DoubleSide });
    tierFoamMaterial.userData.noCastShadow = true;
    for (const tierIndex of [9, 18]) {
      const [tierX, tierY, tierZ] = points[tierIndex];
      const tierFoam = new THREE.Mesh(new THREE.CircleGeometry(2.1 + tierIndex * .06, 18), tierFoamMaterial);
      tierFoam.castShadow = false;
      tierFoam.rotation.x = -Math.PI / 2; tierFoam.position.set(tierX, tierY + .03, tierZ); root.add(tierFoam);
    }
    for (const offset of [-2.3, 2.2]) {
      const strand = createWaterfallCascade({ points: shifted(offset), width: 1.6, colorTop: 0x9dbfcb, colorBottom: 0xe8f2ec });
      strand.material.opacity = .34;
      root.add(strand.mesh);
      scrollWaterfalls.push(strand);
    }
    const mouth = points.at(-1);
    box(root, [5.2, 1.5, 2.8], [source.x, source.ground - .35, source.z], mats.rock);
    const splash = createWaterfallSplash({ x: mouth[0], y: .05, z: mouth[2], radius: 3.0, seed: site.scrollX });
    root.add(splash.group);
    scrollWaterfalls.push(splash);
    placedSites.push({ kind: 'waterfall', scrollX: site.scrollX, x: source.x, z: source.z, houses: 0 });
    stats.waterfalls++;
  }

  function placeWeir(site) {
    const worldX = scrollToWorldX(site.scrollX);
    const water = findWaterShore(worldX, 150);
    if (!water) { stats.skipped++; return; }
    const toLand = new THREE.Vector3(Math.cos(water.direction), 0, Math.sin(water.direction));
    const along = new THREE.Vector3(-toLand.z, 0, toLand.x);
    const stakes = [];
    for (let index = 0; index <= 10; index++) {
      const t = index / 10;
      const offset = (t - .5) * 17, depth = 2 + Math.sin(t * Math.PI) * 6;
      const x = water.x + along.x * offset - toLand.x * depth, z = water.z + along.z * offset - toLand.z * depth;
      if (groundAt(x, z) > -.2) continue;
      beam(root, [x, -1, z], [x, 1.5, z], .045, mats.wood);
      stakes.push([x, z]);
    }
    if (stakes.length < 4) { stats.skipped++; return; }
    const positions = [], uvs = [], indices = [];
    stakes.forEach(([x, z], index) => {
      positions.push(x, 1.45, z, x, .45, z);
      uvs.push(index / 10, 1, index / 10, 0);
      if (index) { const a = (index - 1) * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const netGeometry = new THREE.BufferGeometry();
    netGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    netGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    netGeometry.setIndex(indices);
    netGeometry.computeVertexNormals();
    const net = new THREE.Mesh(netGeometry, WEIR_NET_MATERIAL);
    net.castShadow = true;
    net.name = 'fishing-weir-net';
    root.add(net);
    const basketX = water.x + toLand.x * water.distance, basketZ = water.z + toLand.z * water.distance;
    box(root, [.5, .5, .5], [basketX, Math.max(.4, groundAt(basketX, basketZ)) + .55, basketZ], mats.wood);
    const fisherX = water.x + toLand.x * (water.distance + 1.2), fisherZ = water.z + toLand.z * (water.distance + 1.2);
    if (addFisherman(root, fisherX, fisherZ, water.direction + Math.PI, mats, groundAt, site.scrollX)) stats.fishermen++;
    placedSites.push({ kind: 'weir', scrollX: site.scrollX, x: water.x, z: water.z, houses: 0 });
    stats.weirs++;
  }

  const fieldBundMat = new THREE.MeshStandardMaterial({ color: 0x7b734e, roughness: .95 });
  function placeFields(worldX) {
    const candidates = [
      ...findCandidates(worldX, 960, { groundMin: 1.2, groundMax: 16, clearRadius: 28, spread: 420, waterNear: 0, flatLimit: 1.4 }),
      ...findCandidates(worldX, 260, { groundMin: 1.1, groundMax: 16, clearRadius: 22, spread: 320, waterNear: 90, flatLimit: 1.5 }),
      ...findCandidates(worldX, -1560, { groundMin: 1.2, groundMax: 16, clearRadius: 28, spread: 420, waterNear: 0, flatLimit: 1.4 }),
    ];
    if (candidates.length === 0) { stats.skipped++; return; }
    const center = candidates[0];
    const angle = (seeded(worldX) - .5) * .45;
    const patches = buildPaddyMosaicBelt(root, {
      cx: center.x, cz: center.z, rx: 40, rz: 27, angle,
      seed: Math.abs(Math.round(worldX)) + 11,
      paddyMaterial, bundMat: fieldBundMat, mats, groundAt, buildings,
      timeUniform: paddyTime,
      builders: { box, beam, roof },
    });
    if (patches === 0) { stats.skipped++; return; }
    placedSites.push({ kind: 'field', scrollX: Math.round(worldToScrollX(center.x)), x: center.x, z: center.z, houses: 0 });
    stats.fieldSets++;
    stats.oxen += 2;
  }

  // 第一遍先生成所有山涧飞瀑并登记整条溪瀑走廊，彻底杜绝山脚村舍、庄院与小院压在瀑布溪流上！
  for (const site of SCROLL_SITES) {
    if (site.kind === 'waterfall') placeWaterfall(site);
  }
  for (const site of SCROLL_SITES) {
    if (site.kind === 'village' || site.kind === 'estate') placeVillage(site);
    else if (site.kind === 'pavilion') placePavilion(site);
    else if (site.kind === 'bridge') placeBridge(site);
  }
  for (const site of WEIR_SITES) placeWeir(site);
  for (const site of FIELD_SITES) placeFields(scrollToWorldX(site.scrollX));
  for (const site of MILL_SITES) placeWaterMill(scrollToWorldX(site.scrollX), site.scrollX);
  for (const district of WORLD_DISTRICTS) {
    for (let villageIndex = 0; villageIndex < district.villages; villageIndex++) {
      const worldX = districtSpan(district, villageIndex, district.villages);
      if (paintingDensityAt(worldX) < paintingDensityMedian) continue;
      placeVillage({ kind: 'village', scrollX: worldToScrollX(worldX), houses: 3 + (villageIndex % 3), setting: villageIndex % 2 ? '山脚' : '江岸' });
    }
  }
  const boatSites = SCROLL_SITES.filter(site => site.kind === 'boat').sort((a, b) => a.scrollX - b.scrollX);
  const boatsToPlace = [];
  for (let index = 0; index < boatSites.length; index += 3) boatsToPlace.push(boatSites[index]);
  boatsToPlace.forEach((site, index) => placeBoat(site, index));

  let waterfallTime = 0;

  function buildOpenWaterHamlet(x, z, want, seed) {
    if (!isOpenWater(x, z, 12, -.25)) return 0;
    const count = clamp(want, 2, 4);
    let placed = 0;
    for (let index = 0; index < count; index++) {
      const angle = seeded(seed + index * 3) * TAU;
      const hx = x + Math.cos(angle) * (index * 7 + seeded(seed + index) * 6);
      const hz = z + Math.sin(angle) * (index * 7 + seeded(seed + index * 2) * 6);
      if (!isOpenWater(hx, hz, 4, -.24)) continue;
      const heading = seeded(seed + index * 5) * Math.PI;
      const isThatchHut = (index + Math.abs(Math.round(seed))) % 3 !== 2;
      const hutWallMat = isThatchHut ? (mats.mudWall ?? mats.sand) : mats.wall;
      const hutRoofMat = isThatchHut ? (index % 2 === 0 ? mats.thatch : (mats.thatchDark ?? mats.thatch)) : mats.roof;
      const postMat = isThatchHut ? (mats.timber ?? mats.darkWood) : mats.darkWood;
      buildDetailedStiltHut(hx, hz, 1.18, heading, isThatchHut, hutWallMat, hutRoofMat, postMat);
      const halfWidth = 1.85, halfDepth = 1.4, cos = Math.abs(Math.cos(heading)), sin = Math.abs(Math.sin(heading));
      colliders.push({ type: 'box', min: [hx - (halfWidth * cos + halfDepth * sin), 1.05, hz - (halfWidth * sin + halfDepth * cos)], max: [hx + (halfWidth * cos + halfDepth * sin), 3.35, hz + (halfWidth * sin + halfDepth * cos)] });
      placed++;
    }
    if (placed === 0) return 0;
    ribbon(root, [[x - 10, 1.13, z], [x + 10, 1.13, z]], 1.1, mats.woodLight);
    for (let index = 0; index < 2; index++) {
      const bx = x - 14 - index * 9, bz = z + 8 + index * 6;
      if (!isOpenWater(bx, bz, 6, -.26)) continue;
      const boat = createBoat(boatMaterials, { canopy: index === 0, action: index === 0 ? 'pole' : 'row' });
      boat.position.set(bx, .25, bz);
      boat.scale.setScalar(.95 + seeded(seed + index) * .2);
      root.add(boat); boats.push(boat);
      Object.assign(boat.userData, { origin: boat.position.clone(), phase: seeded(seed + index * 3) * 6.28, speed: .5 + seeded(seed + index * 5) * .3 });
    }
    stats.houses += placed; stats.waterVillages++;
    placedSites.push({ kind: 'water-village', scrollX: seed, x, z, houses: placed });
    return placed;
  }

  const farVillages = [[-7200, -180, 4], [-5200, 190, 3], [-3800, 210, 4], [2400, 220, 3], [4200, 240, 4], [7600, 160, 3]];
  for (const [worldX, zTarget, want] of farVillages) {
    if (paintingDensityAt(worldX) < paintingDensityMedian * .8) continue;
    const placed = buildWaterVillage(worldX, zTarget, want, worldX * .37);
    if (placed > 0) {
      for (let index = 0; index < 2; index++) {
        const bx = worldX - 90 + seeded(worldX + index * 7) * 180, bz = riverCenterAt(bx) + (seeded(worldX + index * 11) - .5) * riverHalfAt(bx) * .9;
        if (!isOpenWater(bx, bz, 6.5, -.26)) continue;
        const boat = createBoat(boatMaterials, { canopy: index === 0, action: index === 0 ? 'pole' : 'row' });
        boat.position.set(bx, .25, bz);
        boat.scale.setScalar(.95 + seeded(worldX + index) * .2);
        root.add(boat);
        boats.push(boat);
        Object.assign(boat.userData, { origin: boat.position.clone(), phase: seeded(worldX + index * 3) * 6.28, speed: .5 + seeded(worldX + index * 5) * .3 });
      }
    }
  }

  function isGentleWalkSpot(x, z, maxSlope = 0.22) {
    const g0 = groundAt(x, z);
    if (g0 < 0.5 || g0 > 32) return false;
    const gx = Math.abs(groundAt(x + 1.2, z) - groundAt(x - 1.2, z)) / 2.4;
    const gz = Math.abs(groundAt(x, z + 1.2) - groundAt(x, z - 1.2)) / 2.4;
    return Math.hypot(gx, gz) <= maxSlope;
  }

  function addTraveler(x, z, angle, seed, surfaceY = null) {
    const ground = groundAt(x, z);
    if (!isGentleWalkSpot(x, z, 0.22)) return false;
    if (groundAt.collisionGuard?.pointInObstacle(x, z, 0.55, 'walker')) return false;
    const figure = buildSongFigure({
      role: seed % 4 === 0 ? 'scholar' : 'traveler',
      carrying: seed % 4 !== 0,
      hat: seed % 4 !== 0,
      scale: 1.05,
      seed,
    });
    figure.position.set(x, Number.isFinite(surfaceY) ? Math.max(ground, surfaceY) : ground + 0.04, z);
    figure.rotation.y = angle;
    root.add(figure);
    return true;
  }

  const ferryRoutes = [];
  function registerFerry(boat, fromX, fromZ, toX, toZ, phase) {
    boat.name = 'ferry-shuttle';
    ferryRoutes.push({ boat, from: [fromX, fromZ], to: [toX, toZ], phase: phase ?? 0, speed: .06 });
  }

  // 建造紧贴真实干岸、栈桥入水、渡船在深水往返的标准宋式渡口（修正旧版 toWater 方向颠倒冲入山体的缺陷）
  function buildShoreFerry(shore, seed, registerShuttle = true) {
    const toLandX = Math.cos(shore.direction), toLandZ = Math.sin(shore.direction);
    const toWaterX = -toLandX, toWaterZ = -toLandZ;
    const landX = shore.x + toLandX * shore.distance, landZ = shore.z + toLandZ * shore.distance;
    const landGround = groundAt(landX, landZ);
    if (landGround < .55) return null;

    const boatStartX = shore.x + toWaterX * 5.5, boatStartZ = shore.z + toWaterZ * 5.5;
    if (!isOpenWater(boatStartX, boatStartZ, 5.5, -.24)) return null;

    const deckX = shore.x + toLandX * 1.5, deckZ = shore.z + toLandZ * 1.5;
    const deckYaw = Math.atan2(toWaterX, toWaterZ);
    const ferryGroup = new THREE.Group();
    ferryGroup.position.set(deckX, 1.08, deckZ);
    ferryGroup.rotation.y = deckYaw;
    root.add(ferryGroup);

    // 底层承重纵梁 + 逐块风化横铺木踏板 + 缠绳系船桩 + 叠放竹编鱼篓
    box(ferryGroup, [3.1, .12, 5.4], [0, -.06, 0], mats.darkWood);
    box(ferryGroup, [.18, .26, 5.6], [-1.52, -.08, 0], mats.darkWood);
    box(ferryGroup, [.18, .26, 5.6], [1.52, -.08, 0], mats.darkWood);
    for (let p = 0; p < 12; p++) {
      const zLoc = -2.55 + p * .46;
      const bPlank = box(ferryGroup, [3.46, .075, .39], [(p % 2 - .5) * .04, .035, zLoc], p % 3 === 0 ? mats.wood : mats.woodLight);
      bPlank.rotation.y = ((p * 7) % 5 - 2) * .008;
    }
    ribbon(root, [[landX, landGround + .08, landZ], [deckX, 1.06, deckZ]], 2.2, mats.woodLight);

    for (const dx of [-1.42, 1.42]) for (const dz of [-2.2, 0, 2.3]) {
      const px = deckX + toWaterX * dz - toWaterZ * dx, pz = deckZ + toWaterZ * dz + toWaterX * dx;
      if (groundAt(px, pz) > .45) continue;
      const isHead = dz > 1.5;
      beam(root, [px, -1.5, pz], [px, isHead ? 1.82 : 1.10, pz], isHead ? .12 : .10, mats.darkWood);
      beam(root, [px, -.22, pz], [px, .24, pz], .128, mats.foliage ?? mats.darkWood);
      if (isHead) {
        for (let r = 0; r < 3; r++) {
          const coil = new THREE.Mesh(new THREE.TorusGeometry(.13, .024, 6, 11), mats.thatch ?? mats.woodLight);
          coil.rotation.x = Math.PI * .5;
          coil.position.set(px, 1.42 + r * .055, pz);
          root.add(coil);
        }
      }
    }
    // 埠头竹编鱼篓
    const trapBody = new THREE.Mesh(new THREE.CylinderGeometry(.15, .21, .68, 8), mats.thatch ?? mats.woodLight);
    trapBody.rotation.z = Math.PI * .5;
    trapBody.position.set(-1.05, .22, .85);
    ferryGroup.add(trapBody);

    // 渡头弯钩暖光风灯（Swan-neck Ferry Lantern）
    const lanternX = landX + toLandX * 1.2 - toLandZ * 1.8, lanternZ = landZ + toLandZ * 1.2 + toLandX * 1.8;
    const lanternG = groundAt(lanternX, lanternZ);
    if (lanternG > .5) {
      beam(root, [lanternX, lanternG, lanternZ], [lanternX, lanternG + 2.25, lanternZ], .065, mats.darkWood);
      beam(root, [lanternX, lanternG + 2.18, lanternZ], [lanternX + toWaterX * .42, lanternG + 2.42, lanternZ + toWaterZ * .42], .028, mats.slate ?? mats.darkWood);
      box(root, [.28, .38, .28], [lanternX + toWaterX * .42, lanternG + 2.16, lanternZ + toWaterZ * .42], mats.window);
    }
    addTraveler(landX + toLandX * 2.4 + toLandZ * 1.6, landZ + toLandZ * 2.4 - toLandX * 1.6, deckYaw, seed);
    addTraveler(landX + toLandX * 4.2 - toLandZ * 1.2, landZ + toLandZ * 4.2 + toLandX * 1.2, deckYaw, seed + 7);

    const routeEnd = registerShuttle ? clampWaterSegment(boatStartX, boatStartZ, toWaterX, toWaterZ, 48) : null;
    const ferry = createBoat(boatMaterials, { canopy: true, action: routeEnd ? 'pole' : 'idle' });
    ferry.position.set(boatStartX, .25, boatStartZ);
    ferry.rotation.y = deckYaw;
    root.add(ferry);
    boats.push(ferry);
    Object.assign(ferry.userData, { origin: ferry.position.clone(), phase: seeded(seed) * 6.28, speed: 0 });
    if (routeEnd) registerFerry(ferry, boatStartX, boatStartZ, routeEnd[0], routeEnd[1], seeded(seed) * 6.28);
    return { deckX, deckZ };
  }

  for (const [worldX, zTarget, seed] of [[-6800, 120, 71], [-3400, 170, 131], [200, 150, 191], [3600, 180, 251], [6900, 160, 311]]) {
    const shore = findWaterShore(worldX, zTarget);
    if (!shore) continue;
    const built = buildShoreFerry(shore, seed, true);
    if (built) placedSites.push({ kind: 'ferry', scrollX: seed, x: built.deckX, z: built.deckZ, houses: 0 });
  }

  for (const district of WORLD_DISTRICTS) {
    for (let fieldIndex = 0; fieldIndex < district.fields; fieldIndex++) {
      const fieldX = districtSpan(district, fieldIndex, district.fields);
      if (paintingDensityAt(fieldX) >= paintingDensityMedian) placeFields(fieldX);
    }
  }
  for (const worldX of [-6100, -2600, 1500, 5200]) placeWeir({ scrollX: worldToScrollX(worldX) });

  const roadTravelers = [];
  let travelerTime = 0;
  function extractSafeTravelerSamples(rawSamples) {
    let best = [];
    let cur = [];
    for (const pt of rawSamples) {
      if (isGentleWalkSpot(pt[0], pt[2], 0.21) && !groundAt.collisionGuard?.pointInObstacle(pt[0], pt[2], .55, 'walker')) {
        if (cur.length > 0) {
          const prev = cur.at(-1);
          const ds = Math.hypot(pt[0] - prev[0], pt[2] - prev[2]);
          const segGrade = ds > 0.2 ? Math.abs(pt[1] - prev[1]) / ds : 0;
          if (segGrade > 0.19 || groundAt.collisionGuard?.segmentHitsObstacle(prev[0], prev[2], pt[0], pt[2], .5, 'walker')) {
            if (cur.length > best.length) best = cur;
            cur = [pt];
            continue;
          }
        }
        cur.push(pt);
      } else {
        if (cur.length > best.length) best = cur;
        cur = [];
      }
    }
    if (cur.length > best.length) best = cur;
    return best;
  }
  function buildRoadTraveler(safeSamples, startIndex, seed) {
    if (safeSamples.length < 4) return;
    const clampedIdx = clamp(startIndex, 0, safeSamples.length - 2);
    const walker = buildAnimatedSongWalker({
      carrying: seed % 2 === 0,
      hat: seed % 3 !== 1,
      scale: 1.05,
      seed,
    });
    walker.group.name = 'road-traveler';
    const sample = safeSamples[clampedIdx];
    walker.group.position.set(sample[0], Math.max(groundAt(sample[0], sample[2]), sample[1]), sample[2]);
    root.add(walker.group);
    roadTravelers.push({ ...walker, samples: safeSamples, index: clampedIdx, dir: 1, seed, speed: 1.35 + seeded(seed) * .45 });
  }
  for (const [index, road] of roads.filter(road => road.samples.length > 20).slice(0, 6).entries()) {
    const safeSamples = extractSafeTravelerSamples(road.samples);
    if (safeSamples.length < 8) continue;
    for (let k = 0; k < 2; k++) {
      buildRoadTraveler(safeSamples, Math.floor(safeSamples.length * (.22 + (index % 3) * .2 + k * .08)), 53 + index * 19 + k);
    }
    if (roadTravelers.length >= 8) break;
  }

  for (const district of WORLD_DISTRICTS) {
    for (let villageIndex = 0; villageIndex < district.waterVillages; villageIndex++) {
      const worldX = districtSpan(district, villageIndex, district.waterVillages);
      if (Math.abs(worldX) < 800 || paintingDensityAt(worldX) < paintingDensityMedian) continue;
      buildWaterVillage(worldX, villageIndex % 2 === 0 ? 260 : -60, 2, worldX * .013 + 17);
    }
  }

  let planFerries = 0;
  for (const district of WORLD_DISTRICTS) {
    for (let ferryIndex = 0; ferryIndex < district.ferries; ferryIndex++) {
      const worldX = districtSpan(district, ferryIndex, district.ferries);
      if (Math.abs(worldX) < 1200 || paintingDensityAt(worldX) < paintingDensityMedian) continue;
      const site = findWaterShore(worldX, ferryIndex % 2 === 0 ? 150 : -120);
      if (!site) continue;
      const built = buildShoreFerry(site, 401 + planFerries * 31, true);
      if (built) {
        placedSites.push({ kind: 'ferry', scrollX: worldToScrollX(worldX), x: built.deckX, z: built.deckZ, houses: 0 });
        planFerries++;
      }
    }
  }

  const travelerRoads = roads.filter(road => road.samples.length > 30).slice(0, 5);
  travelerRoads.forEach((road, index) => {
    const safeSamples = extractSafeTravelerSamples(road.samples);
    if (safeSamples.length < 8) return;
    const step = Math.floor(safeSamples.length * (.32 + (index % 3) * .17));
    const [x, sy, z] = safeSamples[Math.min(safeSamples.length - 1, step)];
    const prev = safeSamples[Math.max(0, step - 2)];
    const yaw = Math.atan2(x - prev[0], z - prev[2]);
    for (let k = 0; k < 2; k++) {
      addTraveler(x - Math.sin(yaw) * k * 2.6, z - Math.cos(yaw) * k * 2.6, yaw, 41 + index * 17 + k, sy);
    }
  });

  function update(dt) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('画卷设施动画时间必须是非负有限数值');
    if (dt === 0) return;
    waterfallTime += dt;
    paddyTime.value = waterfallTime;
    for (const route of ferryRoutes) {
      const cycle = (Math.sin(travelerTime * .12 + route.phase) + 1) * .5;
      const x = route.from[0] + (route.to[0] - route.from[0]) * cycle;
      const z = route.from[1] + (route.to[1] - route.from[1]) * cycle;
      route.boat.position.set(x, .25, z);
      route.boat.rotation.y = Math.atan2(route.to[0] - route.from[0], route.to[1] - route.from[1]) + (cycle > .5 ? 0 : Math.PI);
    }
    travelerTime += dt;
    for (const traveler of roadTravelers) {
      const samples = traveler.samples;
      const maxIdx = samples.length - 1;
      if (maxIdx < 1) continue;
      traveler.index += (traveler.dir ?? 1) * traveler.speed * dt / 2.4;
      if (traveler.index >= maxIdx) {
        traveler.index = maxIdx;
        traveler.dir = -1;
      } else if (traveler.index <= 0) {
        traveler.index = 0;
        traveler.dir = 1;
      }
      const step = Math.min(maxIdx - 1, Math.floor(traveler.index));
      const t = traveler.index - step;
      const a = samples[step], b = samples[step + 1];
      const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
      const roadY = a[1] + (b[1] - a[1]) * t;
      const stride = travelerTime * 4.8 + traveler.seed;
      traveler.group.position.set(x, Math.max(groundAt(x, z), roadY) + Math.abs(Math.sin(stride)) * .035, z);
      const dirSign = traveler.dir ?? 1;
      traveler.group.rotation.y = Math.atan2((b[0] - a[0]) * dirSign, (b[2] - a[2]) * dirSign);
      const swing = Math.sin(stride) * .42;
      traveler.leftLeg.rotation.x = swing;
      traveler.rightLeg.rotation.x = -swing;
      traveler.leftArm.rotation.x = -.25 - swing * .3;
      traveler.rightArm.rotation.x = -.25 + swing * .3;
    }
    for (const mill of millWheels) mill.spinner.rotation.x += dt * mill.speed;
    for (const waterfall of scrollWaterfalls) {
      if (waterfall.material) waterfall.update(dt);
      else waterfall.update(dt, waterfallTime);
    }
  }

  const meadowTufts = [];
  const moundMaterial = new THREE.MeshStandardMaterial({ color: 0x6a8455, roughness: .96 });
  const buildHaystack = (x, z) => {
    const ground = groundAt(x, z);
    if (ground < .8) return;
    const hayMaterial = mats.reedTip ?? mats.sand;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.3, 1.5, 9), hayMaterial);
    base.position.set(x, ground + .75, z); root.add(base);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.4, 9), hayMaterial);
    cap.position.set(x, ground + 2.2, z); root.add(cap);
  };
  const buildOx = (x, z, angle) => {
    const ground = groundAt(x, z);
    if (ground < 1) return;
    const buffalo = buildSongWaterBuffalo({ scale: 1.02, grazing: true, tint: 0x4d504c });
    buffalo.group.position.set(x, ground - .02, z);
    buffalo.group.rotation.y = angle;
    root.add(buffalo.group);
  };
  const buildDryingYard = (x, z, angle) => {
    const ground = groundAt(x, z);
    if (ground < 1) return;
    groundAt.addPavedZone?.(x - 4.4, x + 4.4, z - 4.4, z + 4.4);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 4.3, .12, 16), mats.mudWall ?? mats.sand);
    disc.position.set(x, ground + .06, z); root.add(disc);
    for (let patch = 0; patch < 2; patch++) {
      const patchAngle = angle + patch * 2.4;
      const grain = box(root, [2.2, .05, 1.35], [x + Math.cos(patchAngle) * 1.7, ground + .15, z + Math.sin(patchAngle) * 1.7], mats.reedTip ?? mats.sand);
      grain.rotation.y = patchAngle;
    }
    for (let basket = 0; basket < 2; basket++) {
      const basketAngle = angle + basket * 2.6;
      const basketMesh = new THREE.Mesh(new THREE.CylinderGeometry(.3, .4, .5, 7), mats.woodLight);
      basketMesh.position.set(x + Math.cos(basketAngle) * 2.9, ground + .3, z + Math.sin(basketAngle) * 2.9); root.add(basketMesh);
    }
  };
  const buildThreshingRack = (x, z, angle) => {
    const ground = groundAt(x, z);
    if (ground < 1) return;
    const group = new THREE.Group(); group.position.set(x, ground, z); group.rotation.y = angle; root.add(group);
    for (const sx of [-1.5, 1.5]) for (const sz of [-.45, .45]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.1, .13, 2.6, 5), mats.darkWood);
      post.position.set(sx, 1.3, sz); group.add(post);
    }
    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(3.6, .14, .14), mats.darkWood); beamTop.position.y = 2.55; group.add(beamTop);
    for (const sx of [-1.1, 0, 1.1]) {
      const sheaf = new THREE.Mesh(new THREE.ConeGeometry(.32, .9, 6), mats.reedTip ?? mats.sand);
      sheaf.position.set(sx, 1.95, 0); group.add(sheaf);
    }
  };
  const buildWell = (x, z) => {
    const ground = groundAt(x, z);
    if (ground < 1) return;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, .9, 12, 1, true), mats.rock);
    ring.position.set(x, ground + .45, z); root.add(ring);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, 2.1, 4), mats.darkWood);
      post.position.set(x + side * .95, ground + 1.05, z); root.add(post);
    }
    const wellRoof = new THREE.Mesh(new THREE.ConeGeometry(1.7, .85, 4), mats.roof);
    wellRoof.position.set(x, ground + 2.15, z); wellRoof.rotation.y = Math.PI / 4; root.add(wellRoof);
  };
  const buildMound = (x, z, seed) => {
    const ground = groundAt(x, z);
    if (ground < 1.2) return;
    const radius = 4.5 + seeded(seed) * 4.5, height = 1.0 + seeded(seed + 1) * .8;
    const mound = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 6), moundMaterial);
    mound.scale.y = height / radius;
    mound.position.set(x, ground - .35, z);
    mound.rotation.y = seeded(seed + 2) * TAU;
    root.add(mound);
    for (let tuft = 0; tuft < 6; tuft++) {
      const tuftAngle = seeded(seed + tuft * 3) * TAU;
      const tuftRadius = radius * (.3 + seeded(seed + tuft * 5) * .5);
      const lift = Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, tuftRadius / radius), 2))) * height;
      const mtx = x + Math.cos(tuftAngle) * tuftRadius, mtz = z + Math.sin(tuftAngle) * tuftRadius;
      if (!nearRoad(mtx, mtz, 3.2) && !groundAt.isInPaddy?.(mtx, mtz, 1.4)) {
        meadowTufts.push([mtx, ground - .35 + lift, mtz]);
      }
    }
  };

  // 顺应山脚等高线与缓谷走势的乡径寻路（严禁无视山峰直接拉直线翻越陡峭山锥！）
  placedSites.filter(site => site.kind === 'village' || site.kind === 'estate').forEach((site, index) => {
    const riverZ = riverCenterAt(site.x) + Math.sign(site.z - riverCenterAt(site.x) || 1) * (riverHalfAt(site.x) + 26);
    const totalSpan = Math.abs(riverZ - site.z);
    if (totalSpan < 34) return;
    const dirZ = Math.sign(riverZ - site.z) || 1;
    let curX = site.x + (seeded(index * 5 + 1) - 0.5) * 8;
    let curZ = site.z + dirZ * Math.min(24, totalSpan * 0.35);
    let curG = groundAt(curX, curZ);
    if (curG < 0.78 || curG > 25) return;
    const maxAllowedG = Math.min(26, curG + 2.8);
    const rawPoints = [[curX, curZ]];
    const stepLen = 2.6;
    let curAng = dirZ > 0 ? 0 : Math.PI;
    const maxSteps = Math.min(95, Math.ceil(totalSpan / stepLen) + 26);
    for (let s = 0; s < maxSteps; s++) {
      const targetAng = Math.atan2((site.x - curX) * 0.18, riverZ - curZ);
      let best = null;
      let bestScore = Infinity;
      for (const off of [0, 0.24, -0.24, 0.52, -0.52, 0.84, -0.84, 1.16, -1.16]) {
        const candAng = targetAng + off;
        const nx = curX + Math.sin(candAng) * stepLen;
        const nz = curZ + Math.cos(candAng) * stepLen;
        const ng = groundAt(nx, nz);
        if (ng < 0.75 || ng > maxAllowedG) continue;
        const grade = Math.abs(ng - curG) / stepLen;
        if (grade > 0.165) continue;
        const cnx = Math.cos(candAng), cnz = -Math.sin(candAng);
        const cross = Math.abs(groundAt(nx + cnx * 1.1, nz + cnz * 1.1) - groundAt(nx - cnx * 1.1, nz - cnz * 1.1)) / 2.2;
        if (cross > 0.26) continue;
        const score = Math.abs(off) + grade * 3.5 + Math.abs(candAng - curAng) * 0.3;
        if (score < bestScore) {
          bestScore = score;
          best = { nx, nz, ng, candAng };
        }
      }
      if (!best) break;
      curX = best.nx;
      curZ = best.nz;
      curG = best.ng;
      curAng = best.candAng;
      rawPoints.push([curX, curZ]);
      if (Math.abs(riverZ - curZ) < 6 || curG < 1.05) break;
    }
    if (rawPoints.length >= 5) {
      addRoad(rawPoints, 1.55, 0.175);
    }
  });

  placedSites.filter(site => site.kind === 'village' || site.kind === 'estate').forEach((site, index) => {
    if (index % 2 === 1) return;
    const angle = seeded(index * 7 + 1) * TAU, radius = 14 + seeded(index * 11 + 2) * 10;
    const px = site.x + Math.cos(angle) * radius, pz = site.z + Math.sin(angle) * radius;
    const ground = groundAt(px, pz);
    if (ground < 1) return;
    const plotAngle = seeded(index * 13) * TAU;
    for (let row = -1; row <= 1; row++) {
      const ox = Math.cos(plotAngle) * row * 1.5, oz = Math.sin(plotAngle) * row * 1.5;
      const bed = box(root, [3.6, .2, .9], [px + ox, ground + .15, pz + oz], mats.mudWall ?? mats.sand); bed.rotation.y = plotAngle;
      const plant = new THREE.Mesh(new THREE.ConeGeometry(.17, .42, 4), mats.foliage);
      plant.position.set(px + ox, ground + .4, pz + oz); root.add(plant);
    }
    for (let post = 0; post < 4; post++) {
      const postAngle = plotAngle + post * 1.2;
      const fx = px + Math.cos(postAngle) * 4.2, fz = pz + Math.sin(postAngle) * 4.2;
      beam(root, [fx, ground, fz], [fx, ground + 1.05, fz], .06, mats.darkWood);
    }
    buildHaystack(px + Math.cos(plotAngle + 1.2) * 6.5, pz + Math.sin(plotAngle + 1.2) * 6.5);
    if (index % 4 === 0) buildDryingYard(px + Math.cos(plotAngle + 2.6) * 19, pz + Math.sin(plotAngle + 2.6) * 19, plotAngle);
    if (index % 4 === 2) buildThreshingRack(px + Math.cos(plotAngle + 3.4) * 15, pz + Math.sin(plotAngle + 3.4) * 15, plotAngle + .6);
    if (index % 3 === 0) buildWell(px + Math.cos(plotAngle + 4.2) * 11, pz + Math.sin(plotAngle + 4.2) * 11);
    if (index % 3 === 0) buildOx(px + Math.cos(plotAngle + 5) * 8, pz + Math.sin(plotAngle + 5) * 8, plotAngle + 5);
    const moundCount = index % 2 === 0 ? 2 : 1;
    for (let mound = 0; mound < moundCount; mound++) buildMound(px + Math.cos(index + mound * 2.1) * 28, pz + Math.sin(index + mound * 2.1) * 28, index * 7 + mound);
    for (let tuft = 0; tuft < 8; tuft++) {
      const tuftAngle = seeded(index * 17 + tuft) * TAU, tuftRadius = 4 + seeded(index * 19 + tuft) * 9;
      const tx = px + Math.cos(tuftAngle) * tuftRadius, tz = pz + Math.sin(tuftAngle) * tuftRadius;
      const ty = groundAt(tx, tz);
      if (ty > 1 && !nearRoad(tx, tz, 3.2) && !groundAt.isInPaddy?.(tx, tz, 1.4) && !groundAt.isInPavedZone?.(tx, tz, 0.9)) {
        meadowTufts.push([tx, ty, tz]);
      }
    }
  });

  if (meadowTufts.length) {
    const tuftGeometry = new THREE.ConeGeometry(.13, .55, 3);
    const tuftMaterial = new THREE.MeshStandardMaterial({ color: 0x5d7a4f, roughness: .95, side: THREE.DoubleSide });
    const tufts = new THREE.InstancedMesh(tuftGeometry, tuftMaterial, meadowTufts.length);
    const tuftMatrix = new THREE.Matrix4();
    meadowTufts.forEach(([tx, ty, tz], index) => {
      tuftMatrix.compose(
        new THREE.Vector3(tx, ty + .26, tz),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), seeded(index) * TAU),
        new THREE.Vector3(1, .8 + seeded(index + 3) * .7, 1),
      );
      tufts.setMatrixAt(index, tuftMatrix);
    });
    tufts.instanceMatrix.needsUpdate = true; tufts.name = 'village-meadow-grass'; root.add(tufts);
  }

  const animated = [
    ...millWheels.map(mill => mill.wheel),
    ...roadTravelers.map(t => t.group),
    ...scrollWaterfalls.map(w => w.mesh ?? w.group).filter(Boolean),
    ...ferryRoutes.map(r => r.boat),
  ];
  return { stats, placedSites, occupied, willows: placedWillows, animated, update };
}
