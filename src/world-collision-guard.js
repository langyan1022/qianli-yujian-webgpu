// ============================================================================
// 全图统一分层土地利用掩码与空间优先级账本 (Hierarchical Spatial Ledger & Collision Guard)
// 采用业界开放世界标准「优先级掩码账本 + 32m 空间哈希 + 2D OBB 分离轴 (SAT) + Liang-Barsky 裁剪」：
//   P0 WATERWAY       河湖、运河、护城河、灌溉渠、水车深潭
//   P1 LANDMARK       城池、军营、名胜、山寺道宫、书院、庄园、观景亭台
//   P2 INFRASTRUCTURE 官道、石桥、军道、登山石阶、沟渠堤岸
//   P3 SETTLEMENT     村镇民居、坊市院落、水磨坊
//   P4 AGRICULTURE    梯田、水田、茶园、菜畦、瓜棚
//   P5 WOODLAND       山林乔木、竹林、柑橘果园、灌丛
//   P6 VIGNETTE       野花草甸、梅花鹿群、放纸鸢、闲谈雅集等动态人文小景
// 低优先级图层严禁侵入高优先级图层包络，从架构根源杜绝跨图层叠印与穿模。
// ============================================================================

export const WORLD_LAYER_PRIORITY = Object.freeze({
  WATERWAY: 0,
  LANDMARK: 1,
  INFRASTRUCTURE: 2,
  SETTLEMENT: 3,
  AGRICULTURE: 4,
  WOODLAND: 5,
  VIGNETTE: 6,
});

function inferPriorityByKind(kind = 'building') {
  if (
    kind === 'camp' ||
    kind === 'temple-compound' ||
    kind === 'abbey-compound' ||
    kind === 'scenic-overlook' ||
    kind === 'pavilion' ||
    kind === 'academy' ||
    kind === 'landmark' ||
    kind === 'manor' ||
    kind === 'estate' ||
    kind === 'gatehouse'
  ) {
    return WORLD_LAYER_PRIORITY.LANDMARK;
  }
  if (kind === 'bridge' || kind === 'canal' || kind === 'stair') {
    return WORLD_LAYER_PRIORITY.INFRASTRUCTURE;
  }
  return WORLD_LAYER_PRIORITY.SETTLEMENT;
}

const GRID = 32;
const TAU = Math.PI * 2;

function cellKey(cx, cz) {
  return `${cx},${cz}`;
}

function distToSegSq(px, pz, ax, az, bx, bz) {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-8) {
    const dx = px - ax;
    const dz = pz - az;
    return dx * dx + dz * dz;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
  const dx = px - (ax + vx * t);
  const dz = pz - (az + vz * t);
  return dx * dx + dz * dz;
}

// Liang-Barsky 精确检测局部线段 (u0,v0)->(u1,v1) 是否穿过轴对齐矩形 [-hx,hx] x [-hz,hz]
function segmentIntersectsLocalBox(u0, v0, u1, v1, hx, hz) {
  if (Math.abs(u0) <= hx && Math.abs(v0) <= hz) return true;
  if (Math.abs(u1) <= hx && Math.abs(v1) <= hz) return true;

  let t0 = 0;
  let t1 = 1;
  const du = u1 - u0;
  const dv = v1 - v0;
  const checks = [
    [-du, u0 + hx],
    [du, hx - u0],
    [-dv, v0 + hz],
    [dv, hz - v0],
  ];
  for (let i = 0; i < 4; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

// 2D SAT 检测两个有向包围盒是否重叠
export function obbOverlap2D(a, b, margin = 0) {
  const aw = a.halfW + margin;
  const ad = a.halfD + margin;
  const bw = b.halfW;
  const bd = b.halfD;
  const dx = b.x - a.x;
  const dz = b.z - a.z;

  // Three.js Y 轴旋转局部轴：
  // U 轴世界方向: (cosY, -sinY), V 轴世界方向: (sinY, cosY)
  const axes = [
    [a.cosY, -a.sinY],
    [a.sinY, a.cosY],
    [b.cosY, -b.sinY],
    [b.sinY, b.cosY],
  ];
  for (let i = 0; i < 4; i++) {
    const nx = axes[i][0];
    const nz = axes[i][1];
    const ra =
      Math.abs(nx * a.cosY - nz * a.sinY) * aw +
      Math.abs(nx * a.sinY + nz * a.cosY) * ad;
    const rb =
      Math.abs(nx * b.cosY - nz * b.sinY) * bw +
      Math.abs(nx * b.sinY + nz * b.cosY) * bd;
    if (Math.abs(dx * nx + dz * nz) > ra + rb) return false;
  }
  return true;
}

export function createWorldCollisionGuard({ roads = [] } = {}) {
  const obstacles = [];
  const obstacleGrid = new Map();
  const roadSegs = [];
  const roadGrid = new Map();
  let indexedRoadCount = 0;
  let nextObstacleId = 1;

  function insertGrid(grid, item, minX, maxX, minZ, maxZ) {
    const c0 = Math.floor(minX / GRID);
    const c1 = Math.floor(maxX / GRID);
    const r0 = Math.floor(minZ / GRID);
    const r1 = Math.floor(maxZ / GRID);
    for (let cx = c0; cx <= c1; cx++) {
      for (let cz = r0; cz <= r1; cz++) {
        const key = cellKey(cx, cz);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  function queryGridUnique(grid, minX, maxX, minZ, maxZ) {
    const c0 = Math.floor(minX / GRID);
    const c1 = Math.floor(maxX / GRID);
    const r0 = Math.floor(minZ / GRID);
    const r1 = Math.floor(maxZ / GRID);
    if (c0 === c1 && r0 === r1) {
      return grid.get(cellKey(c0, r0)) ?? [];
    }
    const seen = new Set();
    const out = [];
    for (let cx = c0; cx <= c1; cx++) {
      for (let cz = r0; cz <= r1; cz++) {
        const bucket = grid.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!seen.has(item)) {
            seen.add(item);
            out.push(item);
          }
        }
      }
    }
    return out;
  }

  function registerObstacle({
    x,
    z,
    width,
    depth,
    yaw = 0,
    kind = 'building',
    priority = null,
    blocksRoad = true,
    blocksWalker = true,
    blocksFoliage = true,
    hasOpenPortal = null,
    ref = null,
  }) {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !(width > 0) || !(depth > 0)) return null;
    const halfW = width * 0.5;
    const halfD = depth * 0.5;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const extX = Math.abs(cosY) * halfW + Math.abs(sinY) * halfD;
    const extZ = Math.abs(sinY) * halfW + Math.abs(cosY) * halfD;
    const resolvedPriority = Number.isFinite(priority) ? priority : inferPriorityByKind(kind);
    const ob = {
      id: nextObstacleId++,
      kind,
      priority: resolvedPriority,
      x,
      z,
      yaw,
      halfW,
      halfD,
      cosY,
      sinY,
      minX: x - extX,
      maxX: x + extX,
      minZ: z - extZ,
      maxZ: z + extZ,
      blocksRoad,
      blocksWalker,
      blocksFoliage,
      hasOpenPortal,
      ref,
    };
    obstacles.push(ob);
    insertGrid(obstacleGrid, ob, ob.minX - 2.0, ob.maxX + 2.0, ob.minZ - 2.0, ob.maxZ + 2.0);
    return ob;
  }

  function registerPolygonObstacle(points2D, {
    kind = 'courtyard',
    yaw = 0,
    priority = null,
    blocksRoad = true,
    blocksWalker = true,
    blocksFoliage = true,
    hasOpenPortal = null,
    ref = null,
  } = {}) {
    if (!Array.isArray(points2D) || points2D.length < 3) return null;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    // 计算旋转对齐包围盒中心与半宽高，比世界轴 AABB 更紧致贴合斜向院落
    let cx = 0;
    let cz = 0;
    for (const p of points2D) {
      cx += p[0];
      cz += p[1];
    }
    cx /= points2D.length;
    cz /= points2D.length;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of points2D) {
      const dx = p[0] - cx;
      const dz = p[1] - cz;
      const u = dx * cosY - dz * sinY;
      const v = dx * sinY + dz * cosY;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    const midU = (minU + maxU) * 0.5;
    const midV = (minV + maxV) * 0.5;
    const wx = cx + midU * cosY + midV * sinY;
    const wz = cz - midU * sinY + midV * cosY;
    return registerObstacle({
      x: wx,
      z: wz,
      width: Math.max(0.8, maxU - minU),
      depth: Math.max(0.8, maxV - minV),
      yaw,
      kind,
      priority,
      blocksRoad,
      blocksWalker,
      blocksFoliage,
      hasOpenPortal,
      ref,
    });
  }

  const extraRoadObjects = [];
  function registerRoadPolyline(pts, width = 3.6, meta = {}) {
    if (!Array.isArray(pts) || pts.length < 2) return null;
    const roadObj = { samples: pts, width, ...meta };
    extraRoadObjects.push(roadObj);
    indexRoadObject(roadObj);
    return roadObj;
  }

  function indexRoadObject(road) {
    if (!road?.samples || road.samples.length < 2) return;
    const halfWidth = Math.max(0.6, (Number.isFinite(road.width) ? road.width : 2.0) * 0.5);
    const pts = road.samples;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const ax = a[0];
      const az = a.length === 3 ? a[2] : a[1];
      const bx = b[0];
      const bz = b.length === 3 ? b[2] : b[1];
      if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) continue;
      if (Math.hypot(bx - ax, bz - az) < 1e-4) continue;
      const seg = {
        ax,
        az,
        bx,
        bz,
        halfWidth,
        road,
        minX: Math.min(ax, bx) - halfWidth,
        maxX: Math.max(ax, bx) + halfWidth,
        minZ: Math.min(az, bz) - halfWidth,
        maxZ: Math.max(az, bz) + halfWidth,
      };
      roadSegs.push(seg);
      insertGrid(roadGrid, seg, seg.minX - 1.5, seg.maxX + 1.5, seg.minZ - 1.5, seg.maxZ + 1.5);
    }
  }

  function syncRoads() {
    while (indexedRoadCount < roads.length) {
      indexRoadObject(roads[indexedRoadCount]);
      indexedRoadCount++;
    }
  }

  function rebuildRoads() {
    roadSegs.length = 0;
    roadGrid.clear();
    indexedRoadCount = 0;
    syncRoads();
    for (let i = 0; i < extraRoadObjects.length; i++) {
      indexRoadObject(extraRoadObjects[i]);
    }
  }

  function pointNearRoad(px, pz, extraMargin = 0.4) {
    syncRoads();
    const pad = Math.max(0, extraMargin) + 3.6;
    const candidates = queryGridUnique(roadGrid, px - pad, px + pad, pz - pad, pz + pad);
    for (let i = 0; i < candidates.length; i++) {
      const s = candidates[i];
      const r = s.halfWidth + extraMargin;
      if (px < s.minX - extraMargin || px > s.maxX + extraMargin || pz < s.minZ - extraMargin || pz > s.maxZ + extraMargin) continue;
      if (distToSegSq(px, pz, s.ax, s.az, s.bx, s.bz) < r * r) return true;
    }
    return false;
  }

  function obbOverlapsRoad(cx, cz, halfW, halfD, yaw = 0, extraMargin = 0.35) {
    syncRoads();
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const extX = Math.abs(cosY) * halfW + Math.abs(sinY) * halfD + extraMargin + 4.0;
    const extZ = Math.abs(sinY) * halfW + Math.abs(cosY) * halfD + extraMargin + 4.0;
    const candidates = queryGridUnique(roadGrid, cx - extX, cx + extX, cz - extZ, cz + extZ);
    for (let i = 0; i < candidates.length; i++) {
      const s = candidates[i];
      const pad = s.halfWidth + extraMargin;
      const dx0 = s.ax - cx;
      const dz0 = s.az - cz;
      const u0 = dx0 * cosY - dz0 * sinY;
      const v0 = dx0 * sinY + dz0 * cosY;
      const dx1 = s.bx - cx;
      const dz1 = s.bz - cz;
      const u1 = dx1 * cosY - dz1 * sinY;
      const v1 = dx1 * sinY + dz1 * cosY;
      if (segmentIntersectsLocalBox(u0, v0, u1, v1, halfW + pad, halfD + pad)) {
        return s;
      }
    }
    return null;
  }

  function shouldCheckObstacle(ob, mode, maxPriority = Infinity) {
    if (ob.priority > maxPriority) return false;
    if (mode === 'all') return true;
    if (mode === 'foliage') return ob.blocksFoliage !== false;
    if (mode === 'road') return Boolean(ob.blocksRoad);
    if (mode === 'walker') return Boolean(ob.blocksWalker);
    if (mode === 'buildingOnly') return ob.kind !== 'courtyard';
    return true;
  }

  // Broad phase only. Landmark siting also checks the circular clearance
  // at corners and must include structures with open portals.
  function nearbyObstacles(px,pz,radius) {
    return queryGridUnique(obstacleGrid, px-radius, px+radius, pz-radius, pz+radius);
  }

  function pointInObstacle(px, pz, margin = 0.35, mode = 'walker', maxPriority = Infinity) {
    const candidates = nearbyObstacles(px,pz,margin);
    for (let i = 0; i < candidates.length; i++) {
      const ob = candidates[i];
      if (!shouldCheckObstacle(ob, mode, maxPriority)) continue;
      if (px < ob.minX - margin || px > ob.maxX + margin || pz < ob.minZ - margin || pz > ob.maxZ + margin) continue;
      const dx = px - ob.x;
      const dz = pz - ob.z;
      const u = dx * ob.cosY - dz * ob.sinY;
      const v = dx * ob.sinY + dz * ob.cosY;
      if (Math.abs(u) <= ob.halfW + margin && Math.abs(v) <= ob.halfD + margin) {
        return ob;
      }
    }
    return null;
  }

  function obbOverlapsObstacle(cx, cz, halfW, halfD, yaw = 0, margin = 0.35, mode = 'road', maxPriority = Infinity) {
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const extX = Math.abs(cosY) * halfW + Math.abs(sinY) * halfD + margin;
    const extZ = Math.abs(sinY) * halfW + Math.abs(cosY) * halfD + margin;
    const probe = { x: cx, z: cz, halfW, halfD, cosY, sinY };
    const candidates = queryGridUnique(obstacleGrid, cx - extX, cx + extX, cz - extZ, cz + extZ);
    for (let i = 0; i < candidates.length; i++) {
      const ob = candidates[i];
      if (!shouldCheckObstacle(ob, mode, maxPriority)) continue;
      if (obbOverlap2D(probe, ob, margin)) return ob;
    }
    return null;
  }

  function segmentHitsObstacle(ax, az, bx, bz, margin = 0.5, mode = 'walker', maxPriority = Infinity) {
    const minX = Math.min(ax, bx) - margin;
    const maxX = Math.max(ax, bx) + margin;
    const minZ = Math.min(az, bz) - margin;
    const maxZ = Math.max(az, bz) + margin;
    const candidates = queryGridUnique(obstacleGrid, minX, maxX, minZ, maxZ);
    for (let i = 0; i < candidates.length; i++) {
      const ob = candidates[i];
      if (!shouldCheckObstacle(ob, mode, maxPriority)) continue;
      if (maxX < ob.minX - margin || minX > ob.maxX + margin || maxZ < ob.minZ - margin || minZ > ob.maxZ + margin) continue;
      const dx0 = ax - ob.x;
      const dz0 = az - ob.z;
      const u0 = dx0 * ob.cosY - dz0 * ob.sinY;
      const v0 = dx0 * ob.sinY + dz0 * ob.cosY;
      const dx1 = bx - ob.x;
      const dz1 = bz - ob.z;
      const u1 = dx1 * ob.cosY - dz1 * ob.sinY;
      const v1 = dx1 * ob.sinY + dz1 * ob.cosY;
      if (segmentIntersectsLocalBox(u0, v0, u1, v1, ob.halfW + margin, ob.halfD + margin)) {
        return ob;
      }
    }
    return null;
  }

  // 统一跨图层准入校验：农田(P4) / 林木果园(P5) / 野花动物人文小景(P6) 调用此接口，自动避让一切高优先级水系、硬铺装、建筑群、军营、庄园、名胜与路网
  function canPlaceAtLayer({
    x,
    z,
    halfW = 0,
    halfD = 0,
    yaw = 0,
    layerPriority = WORLD_LAYER_PRIORITY.WOODLAND,
    margin = 1.6,
    roadMargin = 1.2,
    pavedMargin = 1.5,
    minGround = 0.48,
    groundAt = null,
  }) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (groundAt) {
      if (groundAt(x, z) < minGround) return false;
      if (groundAt.isInPavedZone?.(x, z, pavedMargin)) return false;
      if (layerPriority >= WORLD_LAYER_PRIORITY.WOODLAND && groundAt.isInPaddy?.(x, z, 1.2)) return false;
    }
    const maxPrior = layerPriority - 1;
    if (halfW > 0.05 && halfD > 0.05) {
      if (obbOverlapsObstacle(x, z, halfW, halfD, yaw, margin, 'all', maxPrior)) return false;
      if (roadMargin > 0 && obbOverlapsRoad(x, z, halfW, halfD, yaw, roadMargin)) return false;
    } else {
      if (pointInObstacle(x, z, margin, 'all', maxPrior)) return false;
      if (roadMargin > 0 && pointNearRoad(x, z, roadMargin)) return false;
    }
    return true;
  }

  function getAuditSnapshot() {
    syncRoads();
    return {
      obstacleCount: obstacles.length,
      roadSegCount: roadSegs.length,
      obstacles,
      roadSegs,
    };
  }

  // 将落在建筑/院落内部的点平滑推至最近安全侧外沿
  function pushPointOutsideObstacle(px, pz, ob, clearance = 0.95) {
    const dx = px - ob.x;
    const dz = pz - ob.z;
    const u = dx * ob.cosY - dz * ob.sinY;
    const v = dx * ob.sinY + dz * ob.cosY;
    const hu = ob.halfW + clearance;
    const hv = ob.halfD + clearance;
    if (Math.abs(u) > hu || Math.abs(v) > hv) return [px, pz];
    const penU = hu - Math.abs(u);
    const penV = hv - Math.abs(v);
    let nu = u;
    let nv = v;
    if (penU <= penV) {
      nu = (u >= 0 ? 1 : -1) * hu;
    } else {
      nv = (v >= 0 ? 1 : -1) * hv;
    }
    return [
      ob.x + nu * ob.cosY + nv * ob.sinY,
      ob.z - nu * ob.sinY + nv * ob.cosY,
    ];
  }

  // 当候选建房点压在既有道路或建筑上时，自动在近邻干爽平地寻找不压路的偏移位
  function findClearHouseSpot(cx, cz, halfW, halfD, yaw, groundAt, {
    roadMargin = 0.55,
    buildingMargin = 0.40,
    maxSearchRadius = 9.5,
    minGround = 0.55,
  } = {}) {
    if (
      !obbOverlapsRoad(cx, cz, halfW, halfD, yaw, roadMargin) &&
      !obbOverlapsObstacle(cx, cz, halfW, halfD, yaw, buildingMargin, 'buildingOnly')
    ) {
      return [cx, cz];
    }
    for (let r = 1.6; r <= maxSearchRadius + 1e-4; r += 1.6) {
      for (let k = 0; k < 16; k++) {
        const ang = yaw + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
        const nx = cx + Math.cos(ang) * r;
        const nz = cz + Math.sin(ang) * r;
        if (groundAt(nx, nz) < minGround) continue;
        if (groundAt.isNearWaterfall?.(nx, nz, 9.0)) continue;
        if (obbOverlapsRoad(nx, nz, halfW, halfD, yaw, roadMargin)) continue;
        if (obbOverlapsObstacle(nx, nz, halfW, halfD, yaw, buildingMargin, 'buildingOnly')) continue;
        return [nx, nz];
      }
    }
    return null;
  }

  // 为后置生成的乡村道路/连接路自动绕开一切既有房屋与院落，同时严格限制纵坡与横坡，彻底杜绝近乎垂直的不合理悬崖山路
  function routeRoadSamples(rawPoints, width, groundAt, {
    minGround = 0.36,
    maxGround = Infinity,
    lift = undefined,
    yOffset = undefined,
    clearance = null,
    pad: padAlias = null,
    stepLen = 2.0,
    maxGrade = 0.22,
    maxCrossSlope = 0.36,
    mode = 'road',
  } = {}) {
    if (!Array.isArray(rawPoints) || rawPoints.length < 2) return [];
    const effLift = Number.isFinite(lift) ? lift : (Number.isFinite(yOffset) ? yOffset : 0.048);
    const effStep = Math.max(0.8, Number.isFinite(stepLen) ? stepLen : 2.0);
    const pad = clearance ?? padAlias ?? Math.max(0.75, width * 0.5 + 0.48);
    const crossProbe = Math.max(0.85, (Number.isFinite(width) ? width : 2.0) * 0.5);

    // 1) 加密采样
    const dense = [];
    for (let i = 0; i < rawPoints.length; i++) {
      const p = rawPoints[i];
      const px = p[0];
      const pz = p.length === 3 ? p[2] : p[1];
      if (i === 0) {
        dense.push([px, pz]);
      } else {
        const prev = dense[dense.length - 1];
        const dist = Math.hypot(px - prev[0], pz - prev[1]);
        const steps = Math.max(1, Math.ceil(dist / effStep));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          dense.push([
            prev[0] + (px - prev[0]) * t,
            prev[1] + (pz - prev[1]) * t,
          ]);
        }
      }
    }

    // 2) 多轮障碍外推绕行 + 邻点顺滑松弛（不推向深水或绝壁）
    for (let iter = 0; iter < 5; iter++) {
      let moved = false;
      for (let i = 0; i < dense.length; i++) {
        let [px, pz] = dense[i];
        const hit = pointInObstacle(px, pz, pad + 0.18, mode);
        if (hit) {
          const [nx, nz] = pushPointOutsideObstacle(px, pz, hit, pad + 0.32);
          const ng = groundAt(nx, nz);
          if (ng >= minGround && ng <= maxGround) {
            dense[i] = [nx, nz];
            moved = true;
          }
        }
      }
      if (!moved) break;
      // 轻柔拉顺中间折角（仅在拉顺后不重新入屋且保持安全坡地时生效）
      for (let i = 1; i < dense.length - 1; i++) {
        const sx = dense[i - 1][0] * 0.22 + dense[i][0] * 0.56 + dense[i + 1][0] * 0.22;
        const sz = dense[i - 1][1] * 0.22 + dense[i][1] * 0.56 + dense[i + 1][1] * 0.22;
        const sg = groundAt(sx, sz);
        if (sg >= minGround && sg <= maxGround && !pointInObstacle(sx, sz, pad + 0.1, mode)) {
          dense[i] = [sx, sz];
        }
      }
    }

    // 3) 逐段严格复核：彻底剔除任何穿屋、下水、超海拔或纵坡/横坡超限的陡崖采样段，输出 100% 合理平顺的 3D 道路链数组
    const chains = [];
    let cur = [];
    const flush = () => {
      if (cur.length >= 2) {
        let len = 0;
        for (let i = 1; i < cur.length; i++) {
          len += Math.hypot(cur[i][0] - cur[i - 1][0], cur[i][2] - cur[i - 1][2]);
        }
        if (len >= 5.5) chains.push(cur);
      }
      cur = [];
    };

    for (let i = 0; i < dense.length; i++) {
      const [px, pz] = dense[i];
      const gy = groundAt(px, pz);
      if (!Number.isFinite(gy) || gy < minGround || gy > maxGround || pointInObstacle(px, pz, pad * 0.92, mode)) {
        flush();
        continue;
      }

      // 横向山壁陡度检测：避免道路贴挂在近乎垂直的山体锥面上
      const refPrev = i > 0 ? dense[i - 1] : dense[Math.min(dense.length - 1, i + 1)];
      const tdx = (i > 0 ? px - refPrev[0] : refPrev[0] - px);
      const tdz = (i > 0 ? pz - refPrev[1] : refPrev[1] - pz);
      const tLen = Math.hypot(tdx, tdz);
      if (tLen > 1e-3 && Number.isFinite(maxCrossSlope)) {
        const cnx = -tdz / tLen;
        const cnz = tdx / tLen;
        const gL = groundAt(px + cnx * crossProbe, pz + cnz * crossProbe);
        const gR = groundAt(px - cnx * crossProbe, pz - cnz * crossProbe);
        if (Math.abs(gL - gR) / (crossProbe * 2) > maxCrossSlope) {
          flush();
          continue;
        }
      }

      const nextY = gy + effLift;
      if (cur.length > 0) {
        const prev = cur[cur.length - 1];
        const segDist = Math.hypot(px - prev[0], pz - prev[2]);
        if (segDist < 0.2) continue;
        if (
          segmentHitsObstacle(prev[0], prev[2], px, pz, pad * 0.90, mode) ||
          (Number.isFinite(maxGrade) && Math.abs(nextY - prev[1]) / segDist > maxGrade)
        ) {
          flush();
          continue;
        }
      }
      cur.push([px, nextY, pz]);
    }
    flush();
    return chains;
  }

  // 为任意行人/车马巡逻折线自动绕开障碍并拆分为全部合法无障子路段（避免长街跨桥/跨门洞时丢弃后半截！）
  function sanitizeWalkerSubchains(pts2D, groundAt, {
    clearance = 0.68,
    minGround = 0.45,
    minLength = 4.5,
    heightAt = null,
  } = {}) {
    if (!Array.isArray(pts2D) || pts2D.length < 2) return [];
    const sampleH = (x, z) => (heightAt ? heightAt(x, z) : groundAt(x, z));

    // 先将长折线按 1.6m 加密并尝试绕开单个建筑 OBB
    const dense = [];
    for (let i = 0; i < pts2D.length; i++) {
      const p = pts2D[i];
      const px = p[0];
      const pz = p.length === 3 ? p[2] : p[1];
      if (i === 0) {
        dense.push([px, pz]);
      } else {
        const prev = dense[dense.length - 1];
        const d = Math.hypot(px - prev[0], pz - prev[1]);
        const steps = Math.max(1, Math.ceil(d / 1.6));
        for (let s = 1; s <= steps; s++) {
          const t = s / steps;
          dense.push([prev[0] + (px - prev[0]) * t, prev[1] + (pz - prev[1]) * t]);
        }
      }
    }

    for (let iter = 0; iter < 5; iter++) {
      let changed = false;
      for (let i = 0; i < dense.length; i++) {
        const [px, pz] = dense[i];
        const ob = pointInObstacle(px, pz, clearance + 0.12, 'walker');
        if (ob) {
          const [nx, nz] = pushPointOutsideObstacle(px, pz, ob, clearance + 0.28);
          if (sampleH(nx, nz) >= minGround) {
            dense[i] = [nx, nz];
            changed = true;
          }
        }
      }
      if (!changed) break;
      for (let i = 1; i < dense.length - 1; i++) {
        const sx = dense[i - 1][0] * 0.2 + dense[i][0] * 0.6 + dense[i + 1][0] * 0.2;
        const sz = dense[i - 1][1] * 0.2 + dense[i][1] * 0.6 + dense[i + 1][1] * 0.2;
        if (sampleH(sx, sz) >= minGround && !pointInObstacle(sx, sz, clearance + 0.05, 'walker')) {
          dense[i] = [sx, sz];
        }
      }
    }

    // 拆分为绝不穿墙的连续子路径
    const subChains = [];
    let chain = [];
    const flush = () => {
      if (chain.length >= 2) subChains.push(chain);
      chain = [];
    };
    for (let i = 0; i < dense.length; i++) {
      const [px, pz] = dense[i];
      if (sampleH(px, pz) < minGround || pointInObstacle(px, pz, clearance * 0.88, 'walker')) {
        flush();
        continue;
      }
      if (chain.length > 0) {
        const prev = chain[chain.length - 1];
        if (segmentHitsObstacle(prev[0], prev[1], px, pz, clearance * 0.85, 'walker')) {
          flush();
        }
      }
      chain.push([px, pz]);
    }
    flush();

    if (subChains.length === 0) return [];

    const results = [];
    for (const rawChain of subChains) {
      let rawLen = 0;
      for (let i = 1; i < rawChain.length; i++) {
        rawLen += Math.hypot(rawChain[i][0] - rawChain[i - 1][0], rawChain[i][1] - rawChain[i - 1][1]);
      }
      if (rawLen < minLength) continue;
      // 简化共线冗余中间点，保持路径精炼流畅
      const simplified = [rawChain[0]];
      for (let i = 1; i < rawChain.length - 1; i++) {
        const a = simplified[simplified.length - 1];
        const c = rawChain[i + 1];
        if (
          Math.hypot(c[0] - a[0], c[1] - a[1]) > 4.2 ||
          segmentHitsObstacle(a[0], a[1], c[0], c[1], clearance * 0.92, 'walker')
        ) {
          simplified.push(rawChain[i]);
        }
      }
      simplified.push(rawChain[rawChain.length - 1]);
      results.push({ pts: simplified, length: rawLen });
    }

    results.sort((a, b) => b.length - a.length);
    return results.map(r => r.pts);
  }

  // 为任意行人/巡逻折线自动绕开障碍（返回最长合法子路径）
  function sanitizeWalkerPolyline(pts2D, groundAt, options = {}) {
    const all = sanitizeWalkerSubchains(pts2D, groundAt, { ...options, minLength: 0.5 });
    return all[0] ?? [];
  }

  return {
    obstacles,
    roadSegs,
    registerObstacle,
    registerPolygonObstacle,
    registerRoadPolyline,
    syncRoads,
    rebuildRoads,
    pointNearRoad,
    obbOverlapsRoad,
    nearbyObstacles,
    pointInObstacle,
    obbOverlapsObstacle,
    segmentHitsObstacle,
    canPlaceAtLayer,
    getAuditSnapshot,
    findClearHouseSpot,
    routeRoadSamples,
    sanitizeWalkerPolyline,
    sanitizeWalkerSubchains,
  };
}

