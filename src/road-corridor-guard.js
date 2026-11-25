// ============================================================================
// 统一全域路权走廊防穿模守卫 (Unified Road Corridor & Water Prop Guard)
// ----------------------------------------------------------------------------
// 同时服务《京都汴梁》与《千里江山》主世界：
//   - 基于 24m 空间哈希网格实现 O(1) 路权检测（支持单幅道路、双幅带中央禁区大道及路口矩形禁区）
//   - 自动接入汴梁 trafficGraph 全路网（十里御街 / 通衢干道 / 宫墙东大街 / 大虹桥商道）与主世界官道/城街
//   - 任何路边静态物件（古树、垂柳、酒旗幌竿、路灯、摊位、袖珍里坊）落地前必须经此校验或自动外推至安全路缘
//   - 杜绝「树干穿马车、旗杆立车心、坊墙堵巷口、物件入水域」四类穿模！
// ============================================================================

function closestPointOnSegment2D(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    const ex = px - ax;
    const ez = pz - az;
    return { cx: ax, cz: az, distSq: ex * ex + ez * ez, t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  const ex = px - cx;
  const ez = pz - cz;
  return { cx, cz, distSq: ex * ex + ez * ez, t };
}

export function createRoadCorridorGuard({ cellSize = 24, waterCheck = null } = {}) {
  const segments = [];
  const boxes = [];
  const segGrid = new Map();
  const boxGrid = new Map();

  function insertIntoGrid(grid, item, minX, maxX, minZ, maxZ) {
    const gx0 = Math.floor(minX / cellSize);
    const gx1 = Math.floor(maxX / cellSize);
    const gz0 = Math.floor(minZ / cellSize);
    const gz1 = Math.floor(maxZ / cellSize);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = `${gx},${gz}`;
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  function registerSegment(ax, az, bx, bz, halfWidth, kind = 'road', meta = null) {
    if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) return;
    const hw = Math.max(0.5, Number(halfWidth) || 3.5);
    const seg = {
      id: segments.length,
      ax,
      az,
      bx,
      bz,
      halfWidth: hw,
      kind,
      meta,
      minX: Math.min(ax, bx) - hw,
      maxX: Math.max(ax, bx) + hw,
      minZ: Math.min(az, bz) - hw,
      maxZ: Math.max(az, bz) + hw,
    };
    segments.push(seg);
    insertIntoGrid(segGrid, seg, seg.minX - 6, seg.maxX + 6, seg.minZ - 6, seg.maxZ + 6);
  }

  function registerPolyline(points, halfWidth, kind = 'road', meta = null) {
    if (!Array.isArray(points) || points.length < 2) return;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const ax = Array.isArray(p0) ? p0[0] : p0?.x;
      const az = Array.isArray(p0) ? (p0.length >= 3 ? p0[2] : p0[1]) : p0?.z;
      const bx = Array.isArray(p1) ? p1[0] : p1?.x;
      const bz = Array.isArray(p1) ? (p1.length >= 3 ? p1[2] : p1[1]) : p1?.z;
      if (Math.hypot(bx - ax, bz - az) < 0.05) continue;
      registerSegment(ax, az, bx, bz, halfWidth, kind, meta);
    }
  }

  function registerBoxExclusion(cx, cz, halfW, halfD, kind = 'plaza') {
    const hw = Math.max(0.5, halfW);
    const hd = Math.max(0.5, halfD);
    const box = {
      id: boxes.length,
      cx,
      cz,
      halfW: hw,
      halfD: hd,
      kind,
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
    };
    boxes.push(box);
    insertIntoGrid(boxGrid, box, box.minX - 4, box.maxX + 4, box.minZ - 4, box.maxZ + 4);
  }

  function ingestBianliangTrafficGraph(trafficGraph) {
    if (!trafficGraph?.edges || !trafficGraph?.nodes) return 0;
    const seen = new Set();
    let added = 0;
    for (const edge of trafficGraph.edges) {
      const a = trafficGraph.nodes.get ? trafficGraph.nodes.get(edge.from) : trafficGraph.nodes[edge.from];
      const b = trafficGraph.nodes.get ? trafficGraph.nodes.get(edge.to) : trafficGraph.nodes[edge.to];
      if (!a || !b) continue;
      const key = edge.from < edge.to ? `${edge.from}|${edge.to}` : `${edge.to}|${edge.from}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const rc = edge.roadClass || 'avenue';
      // 严守各等级车道真实包络（含马车/骑手/毛驴/人行道 + 0.8m 路缘净空）：
      // - yujie 十里御街: 御道+双御沟+车马/行人全宽 ±24.2m
      // - avenue / rainbow 通衢干道与大虹桥: 车马±1.75、骑手±4.65、行人±7.15 -> ±8.2m
      // - corridor 宫墙东大街等内街: 车马±1.75、骑手±4.10、行人±6.20 -> ±7.0m
      const hw = rc === 'yujie' ? 24.2 : (rc === 'corridor' ? 7.0 : 8.2);
      registerSegment(a.x, a.z, b.x, b.z, hw, rc, `${edge.from}-${edge.to}`);
      added++;
    }
    return added;
  }

  function ingestWorldRoads(roads, extraPad = 1.2) {
    if (!Array.isArray(roads)) return 0;
    let added = 0;
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const pts = r?.samples ?? r?.points ?? r?.pts ?? (Array.isArray(r) ? r : null);
      if (!Array.isArray(pts) || pts.length < 2) continue;
      const hw = Math.max(2.2, ((r?.width ?? 4.2) * 0.5) + extraPad);
      registerPolyline(pts, hw, r?.kind ?? 'world-road', r?.name ?? null);
      added++;
    }
    return added;
  }

  function checkPoint(x, z, propRadius = 0, { ignoreWater = false } = {}) {
    const r = Math.max(0, propRadius);
    if (!ignoreWater && typeof waterCheck === 'function' && waterCheck(x, z, r)) {
      return { blocked: true, reason: 'water', kind: 'water', dist: 0, pushX: 0, pushZ: 0 };
    }

    const gx0 = Math.floor((x - r - 6) / cellSize);
    const gx1 = Math.floor((x + r + 6) / cellSize);
    const gz0 = Math.floor((z - r - 6) / cellSize);
    const gz1 = Math.floor((z + r + 6) / cellSize);

    let worstPen = 0;
    let worstHit = null;
    const seenSeg = new Set();

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const key = `${gx},${gz}`;
        const sBucket = segGrid.get(key);
        if (sBucket) {
          for (let i = 0; i < sBucket.length; i++) {
            const seg = sBucket[i];
            if (seenSeg.has(seg.id)) continue;
            seenSeg.add(seg.id);
            const limit = seg.halfWidth + r;
            if (x < seg.minX - r || x > seg.maxX + r || z < seg.minZ - r || z > seg.maxZ + r) continue;
            const hit = closestPointOnSegment2D(x, z, seg.ax, seg.az, seg.bx, seg.bz);
            if (hit.distSq < limit * limit) {
              const dist = Math.sqrt(hit.distSq);
              const pen = limit - dist;
              if (pen > worstPen) {
                worstPen = pen;
                let nx = x - hit.cx;
                let nz = z - hit.cz;
                const nLen = Math.hypot(nx, nz);
                if (nLen > 1e-4) {
                  nx /= nLen;
                  nz /= nLen;
                } else {
                  const sdx = seg.bx - seg.ax;
                  const sdz = seg.bz - seg.az;
                  const sLen = Math.hypot(sdx, sdz) || 1;
                  nx = -sdz / sLen;
                  nz = sdx / sLen;
                }
                worstHit = {
                  blocked: true,
                  reason: 'corridor',
                  kind: seg.kind,
                  meta: seg.meta,
                  dist,
                  limit,
                  penetration: pen,
                  pushX: nx * (pen + 0.35),
                  pushZ: nz * (pen + 0.35),
                };
              }
            }
          }
        }

        const bBucket = boxGrid.get(key);
        if (bBucket) {
          for (let i = 0; i < bBucket.length; i++) {
            const box = bBucket[i];
            const dx = x - box.cx;
            const dz = z - box.cz;
            const ox = box.halfW + r - Math.abs(dx);
            const oz = box.halfD + r - Math.abs(dz);
            if (ox > 0 && oz > 0) {
              const pen = Math.min(ox, oz);
              if (pen > worstPen) {
                worstPen = pen;
                const pushX = ox <= oz ? (dx >= 0 ? ox + 0.35 : -(ox + 0.35)) : 0;
                const pushZ = ox > oz ? (dz >= 0 ? oz + 0.35 : -(oz + 0.35)) : 0;
                worstHit = {
                  blocked: true,
                  reason: 'box',
                  kind: box.kind,
                  dist: 0,
                  penetration: pen,
                  pushX,
                  pushZ,
                };
              }
            }
          }
        }
      }
    }

    return worstHit ?? { blocked: false, reason: null, kind: null, dist: Infinity, pushX: 0, pushZ: 0 };
  }

  function isBlocked(x, z, propRadius = 0, opts = undefined) {
    return checkPoint(x, z, propRadius, opts).blocked;
  }

  function resolvePropPosition(x, z, propRadius = 0, { maxPush = 5.5, allowPush = true } = {}) {
    const first = checkPoint(x, z, propRadius);
    if (!first.blocked) return { ok: true, x, z, pushed: false, reason: null };
    if (!allowPush || first.reason === 'water') {
      return { ok: false, x, z, pushed: false, reason: first.reason };
    }
    const pushLen = Math.hypot(first.pushX, first.pushZ);
    if (pushLen > maxPush) {
      return { ok: false, x, z, pushed: false, reason: first.reason };
    }
    const nx = x + first.pushX;
    const nz = z + first.pushZ;
    const second = checkPoint(nx, nz, propRadius);
    if (!second.blocked) {
      return { ok: true, x: nx, z: nz, pushed: true, reason: null };
    }
    return { ok: false, x, z, pushed: false, reason: second.reason };
  }

  return {
    registerSegment,
    registerPolyline,
    registerBoxExclusion,
    ingestBianliangTrafficGraph,
    ingestWorldRoads,
    checkPoint,
    isBlocked,
    resolvePropPosition,
    getSegments: () => segments,
    getBoxes: () => boxes,
    getStats: () => ({ segments: segments.length, boxes: boxes.length }),
  };
}
