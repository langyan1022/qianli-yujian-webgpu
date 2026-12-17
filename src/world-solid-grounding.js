import * as THREE from 'three/webgpu';
import { actorContact } from './world/actor-contact.js';
import { collectTraffic } from './world/traffic-contacts.js';

// ============================================================================
// 全域真 3D 实体网格着地与穿模防线引擎 (src/world-solid-grounding.js)
// ----------------------------------------------------------------------------
// 解决程序化 3D 世界中「只画盒子不注册台基 / 双套地面高度函数 / 跨文件手猜 +Y / 盲目刷人嵌墙」四类根因：
//   1. 直接扫描实际渲染的静态实体 3D 网格（台基、石阶、城墙、桥梁、殿墙、战鼓、栏杆），
//      构建 2D 空间哈希索引（水平可踏面 flatGrid + 陡立墙体 wallGrid + 碰撞体 colliderGrid）；
//   2. 任意 NPC / 甲士 / 动物在生成或布岗时，自动对齐到实景最高可达台面 (snapActorY)，
//      并检测胸腹区间是否切入实景墙壁/台基边缘/栏杆/碰撞体，若发生切入则自动同层平滑挪移至最近净空，
//      彻底避免「半身陷台、半身嵌墙、城头悬空」等低级穿模；
//   3. 同一套 3D 网格解析器复用于自动化审计脚本与 CI 红线单测，确保零漂移。
// ============================================================================

const IGNORED_STATIC_NAME_RE = /crowd|animal|bird|crane|banner|lantern|smoke|water|river|canal|ditch|lotus|reed|tree|leaf|foliage|canopy|pine|willow|bamboo|flower|grass|cloud|sky|mist|terrain|boat|ship|raft|carriage|rider|donkey|horse|dog|cat|goat|chicken|goose|fish|koi|turtle|hero|player|sword|gate-aura|portal/i;

function isIgnoredStaticObject(obj) {
  if (!obj || !obj.visible) return true;
  if (IGNORED_STATIC_NAME_RE.test(obj.name || '')) return true;
  const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  if (!mat) return true;
  if (mat.transparent && (mat.opacity ?? 1) < 0.92) return true;
  if ((mat.alphaTest ?? 0) > 0.1) return true;
  return false;
}

function pointInTri2D(px, pz, ax, az, bx, bz, cx, cz) {
  const v0x = cx - ax, v0z = cz - az;
  const v1x = bx - ax, v1z = bz - az;
  const v2x = px - ax, v2z = pz - az;
  const dot00 = v0x * v0x + v0z * v0z;
  const dot01 = v0x * v1x + v0z * v1z;
  const dot02 = v0x * v2x + v0z * v2z;
  const dot11 = v1x * v1x + v1z * v1z;
  const dot12 = v1x * v2x + v1z * v2z;
  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-8) return null;
  const inv = 1 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  if (u >= -1e-4 && v >= -1e-4 && (u + v) <= 1.0002) return [1 - u - v, v, u];
  return null;
}

function distSqPointToSeg2D(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-8) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const dx = px - (ax + t * abx);
  const dz = pz - (az + t * abz);
  return dx * dx + dz * dz;
}

// A side face of an inclined pier or a timber can reach head height
// several metres uphill while remaining below the local road. Clip it
// to the body band before projecting. A clipped triangle has ≤5 corners.
const bandX=new Float64Array(6),bandZ=new Float64Array(6);
function addBandEdge(n,lo,hi,x0,y0,z0,x1,y1,z1){
  if(y0>=lo&&y0<=hi){bandX[n]=x0;bandZ[n++]=z0;}
  const dy=y1-y0;
  if(!dy)return n;
  for(let i=0;i<2;i++){
    const t=((i===(dy>0?0:1)?lo:hi)-y0)/dy;
    if(t>0&&t<1){
      bandX[n]=x0+(x1-x0)*t;
      bandZ[n++]=z0+(z1-z0)*t;
    }
  }
  return n;
}

function cylinderIntersectsSteepTri(px,pz,r,yLo,yHi,tri){
  if(tri.maxY<yLo||tri.minY>yHi)return false;
  if(px+r<tri.minX||px-r>tri.maxX||pz+r<tri.minZ||pz-r>tri.maxZ)return false;
  const {ax,ay,az,bx,by,bz,cx,cy,cz}=tri;
  let n=addBandEdge(0,yLo,yHi,ax,ay,az,bx,by,bz);
  n=addBandEdge(n,yLo,yHi,bx,by,bz,cx,cy,cz);
  n=addBandEdge(n,yLo,yHi,cx,cy,cz,ax,ay,az);
  let left=false,right=false;
  for(let i=0,j=n-1;i<n;j=i++){
    const x=bandX[j],z=bandZ[j],u=bandX[i],v=bandZ[i];
    if(distSqPointToSeg2D(px,pz,x,z,u,v)<=r*r)return true;
    const side=(u-x)*(pz-z)-(v-z)*(px-x);
    if(side>1e-10)left=true;
    if(side< -1e-10)right=true;
  }
  return n>=3&&left!==right;
}

function packCell(gx, gz) {
  return ((gx + 8192) << 15) | (gz + 8192);
}

export function createSolidArchitectureGrounder(roots, {
  colliders = [],
  baseSurfaceYAt = null,
  cellSize = 8,
  maxY = 28.0,
} = {}) {
  const flatGrid = new Map();
  const wallGrid = new Map();
  const colliderGrid = new Map();
  const flatSlabs = [];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const nrm = new THREE.Vector3();

  const insertTri = (grid, tri) => {
    const gx0 = Math.floor(tri.minX / cellSize);
    const gx1 = Math.floor(tri.maxX / cellSize);
    const gz0 = Math.floor(tri.minZ / cellSize);
    const gz1 = Math.floor(tri.maxZ / cellSize);
    if ((gx1 - gx0) * (gz1 - gz0) > 6400) return;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = packCell(gx, gz);
        let list = grid.get(k);
        if (!list) { list = []; grid.set(k, list); }
        list.push(tri);
      }
    }
  };

  let meshCount = 0;
  let flatCount = 0;
  let wallCount = 0;

  const ingestGeometry = (geo, matrixWorld, srcName) => {
    const pos = geo.attributes?.position;
    if (!pos || pos.count < 3) return;
    const idx = geo.index;
    const triTotal = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let t = 0; t < triTotal; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      vA.fromBufferAttribute(pos, i0).applyMatrix4(matrixWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matrixWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matrixWorld);
      e1.subVectors(vB, vA);
      e2.subVectors(vC, vA);
      nrm.crossVectors(e1, e2);
      const area2 = nrm.length();
      if (area2 < 0.04) continue;
      nrm.multiplyScalar(1 / area2);

      const minX = Math.min(vA.x, vB.x, vC.x);
      const maxX = Math.max(vA.x, vB.x, vC.x);
      const minY = Math.min(vA.y, vB.y, vC.y);
      const maxYTri = Math.max(vA.y, vB.y, vC.y);
      const minZ = Math.min(vA.z, vB.z, vC.z);
      const maxZ = Math.max(vA.z, vB.z, vC.z);
      if (minY > maxY || maxYTri < -2.0) continue;

      const tri = {
        ax: vA.x, ay: vA.y, az: vA.z,
        bx: vB.x, by: vB.y, bz: vB.z,
        cx: vC.x, cy: vC.y, cz: vC.z,
        nx: nrm.x, ny: nrm.y, nz: nrm.z,
        minX, maxX, minY, maxY: maxYTri, minZ, maxZ,
        area: area2 * 0.5,
        src: srcName,
      };
      if (nrm.y > 0.62 && (maxYTri - minY) < 1.45) {
        insertTri(flatGrid, tri);
        flatCount++;
        if (nrm.y > 0.96 && tri.area >= 12.0 && maxYTri >= 3.1 && maxYTri <= 9.0) {
          flatSlabs.push(tri);
        }
      } else if (Math.abs(nrm.y) < 0.42 && (maxYTri - minY) >= 0.35 && Math.hypot(maxX - minX, maxZ - minZ) >= 0.25) {
        insertTri(wallGrid, tri);
        wallCount++;
      }
    }
  };

  const rootList = Array.isArray(roots) ? roots : [roots];
  for (let ri = 0; ri < rootList.length; ri++) {
    const root = rootList[ri];
    if (!root) continue;
    root.updateMatrixWorld(true);
    root.traverse(obj => {
      if (!obj.isMesh || obj.isInstancedMesh || !obj.geometry) return;
      if (isIgnoredStaticObject(obj)) return;
      meshCount++;
      ingestGeometry(obj.geometry, obj.matrixWorld, obj.name || obj.parent?.name || 'static');
    });
  }

  // 构建碰撞体 2D 网格索引
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    // Sloping roadbeds are sampled as floors. Their broad phase
    // boxes would otherwise reach chest height halfway up a slope.
    if (!c || c.isBridgeDeck) continue;
    let minX = 0, maxX = 0, minZ = 0, maxZ = 0;
    if (c.type === 'box' && c.min && c.max) {
      minX = c.min[0]; maxX = c.max[0]; minZ = c.min[2]; maxZ = c.max[2];
    } else if (c.type==='obb'&&Number.isFinite(c.cx)) {
      // Song buildings use Simulation's compact world axes. Include
      // quarter-turns, whose world width is their original depth.
      const rx=Math.abs(c.cos)*c.hx+Math.abs(c.sin)*c.hz;
      const rz=Math.abs(c.cos)*c.hz+Math.abs(c.sin)*c.hx;
      minX=c.cx-rx; maxX=c.cx+rx; minZ=c.cz-rz; maxZ=c.cz+rz;
    } else if (c.type === 'obb' && c.center && c.half) {
      const r = Math.hypot(c.half[0], c.half[2]);
      minX = c.center[0] - r; maxX = c.center[0] + r; minZ = c.center[2] - r; maxZ = c.center[2] + r;
    } else if (c.type === 'cylinder' && c.center) {
      const r = c.radius || 0.5;
      minX = c.center[0] - r; maxX = c.center[0] + r; minZ = c.center[2] - r; maxZ = c.center[2] + r;
    } else {
      continue;
    }
    // Body probes look up the centre cell only. Pad to cover probes
    // straddling a grid line, including wide crowd route checks.
    const pad=1.5;
    const gx0 = Math.floor((minX-pad) / cellSize);
    const gx1 = Math.floor((maxX+pad) / cellSize);
    const gz0 = Math.floor((minZ-pad) / cellSize);
    const gz1 = Math.floor((maxZ+pad) / cellSize);
    if ((gx1 - gx0) * (gz1 - gz0) > 1024) continue;
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = packCell(gx, gz);
        let list = colliderGrid.get(k);
        if (!list) { list = []; colliderGrid.set(k, list); }
        list.push(c);
      }
    }
  }

  // 查询 (x, z) 处落在 [minSearchY, maxSearchY] 内的最高实景水平可踏面
  const sampleSolidFloorY = (x, z, approxY, { maxClimbUp = 2.2, maxDropDown = 1.6 } = {}) => {
    const list = flatGrid.get(packCell(Math.floor(x / cellSize), Math.floor(z / cellSize)));
    if (!list) return null;
    const yMin = approxY - maxDropDown;
    const yMax = approxY + maxClimbUp;
    let best = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const tri = list[i];
      if (tri.maxY < yMin || tri.minY > yMax) continue;
      if (x < tri.minX - 0.01 || x > tri.maxX + 0.01 || z < tri.minZ - 0.01 || z > tri.maxZ + 0.01) continue;
      const bary = pointInTri2D(x, z, tri.ax, tri.az, tri.bx, tri.bz, tri.cx, tri.cz);
      if (!bary) continue;
      const ty = bary[0] * tri.ay + bary[1] * tri.by + bary[2] * tri.cy;
      if (ty >= yMin && ty <= yMax && ty > best) best = ty;
    }
    return best > -Infinity ? best : null;
  };

  // 查找脚底之上 0.18m~1.55m 内是否有吞没腰胸的实体台面（与审计器同口径）
  const findSlabSwallowingFeet = (x, y, z, low = .18, high = 1.56) => {
    const list = flatGrid.get(packCell(Math.floor(x / cellSize), Math.floor(z / cellSize)));
    if (!list) return null;
    let best = -Infinity;
    let src = '';
    for (let i = 0; i < list.length; i++) {
      const tri = list[i];
      if (tri.maxY <= y + low || tri.minY >= y + high) continue;
      if (x < tri.minX - 0.01 || x > tri.maxX + 0.01 || z < tri.minZ - 0.01 || z > tri.maxZ + 0.01) continue;
      const bary = pointInTri2D(x, z, tri.ax, tri.az, tri.bx, tri.bz, tri.cx, tri.cz);
      if (!bary) continue;
      const ty = bary[0] * tri.ay + bary[1] * tri.by + bary[2] * tri.cy;
      if (ty > y + low && ty < y + high && ty > best) {
        best = ty;
        src = tri.src;
      }
    }
    return best > -Infinity ? { slabY: best, src } : null;
  };

  // 查找脚底下方（含 0.20m 容差）最高实景支撑面
  const findHighestSolidBelow = (x, y, z) => {
    const list = flatGrid.get(packCell(Math.floor(x / cellSize), Math.floor(z / cellSize)));
    if (!list) return -Infinity;
    let best = -Infinity;
    for (let i = 0; i < list.length; i++) {
      const tri = list[i];
      if (tri.minY > y + 0.22) continue;
      if (x < tri.minX - 0.01 || x > tri.maxX + 0.01 || z < tri.minZ - 0.01 || z > tri.maxZ + 0.01) continue;
      const bary = pointInTri2D(x, z, tri.ax, tri.az, tri.bx, tri.bz, tri.cx, tri.cz);
      if (!bary) continue;
      const ty = bary[0] * tri.ay + bary[1] * tri.by + bary[2] * tri.cy;
      if (ty <= y + 0.22 && ty > best) best = ty;
    }
    return best;
  };

  const hitsSolidWall = (x, y, z, radius = 0.26, low = .40, high = 1.40) => {
    const gx = Math.floor(x / cellSize);
    const gz = Math.floor(z / cellSize);
    const yLo = y + low;
    const yHi = y + high;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = wallGrid.get(packCell(gx + dx, gz + dz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          if (cylinderIntersectsSteepTri(x, z, radius, yLo, yHi, list[i])) return list[i];
        }
      }
    }
    return null;
  };

  const hitsColliderAtChest = (x, y, z, radius = 0.24) => {
    const list = colliderGrid.get(packCell(Math.floor(x / cellSize), Math.floor(z / cellSize)));
    if (!list) return null;
    const yLo = y + 0.42;
    const yHi = y + 1.40;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.type === 'box' && c.min && c.max) {
        if (yHi < c.min[1] || yLo > c.max[1]) continue;
        if (x + radius > c.min[0] && x - radius < c.max[0] && z + radius > c.min[2] && z - radius < c.max[2]) return c;
      } else if (c.type==='obb'&&Number.isFinite(c.cx)) {
        if(yHi<c.minY||yLo>c.maxY)continue;
        const dx=x-c.cx,dz=z-c.cz;
        const u=dx*c.cos-dz*c.sin,v=dx*c.sin+dz*c.cos;
        if(Math.abs(u)<c.hx+radius&&Math.abs(v)<c.hz+radius)return c;
      } else if (c.type === 'obb' && c.center && c.half) {
        if (yHi < c.center[1] - c.half[1] || yLo > c.center[1] + c.half[1]) continue;
        const dx = x - c.center[0], dz = z - c.center[2];
        const cy = Math.cos(-(c.yaw || 0)), sy = Math.sin(-(c.yaw || 0));
        const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
        if (Math.abs(lx) < c.half[0] + radius && Math.abs(lz) < c.half[2] + radius) return c;
      } else if (c.type === 'cylinder' && c.center) {
        const cy0 = c.minY ?? (c.center[1] - (c.height || 2) * 0.5);
        const cy1 = c.maxY ?? (c.center[1] + (c.height || 2) * 0.5);
        if (yHi < cy0 || yLo > cy1) continue;
        const cr = (c.radius || 0.5) + radius;
        const dx = x - c.center[0], dz = z - c.center[2];
        if (dx * dx + dz * dz < cr * cr) return c;
      }
    }
    return null;
  };

  // 自动将演员脚底贴合到实景水平面（既消沉陷也消城头悬空）
  const snapActorY = (x, z, approxY, { maxClimbUp = 2.2, maxDropDown = 1.6, snapDownIfFloating = false, baseYAt = null } = {}) => {
    const baseFn = baseYAt || baseSurfaceYAt;
    const baseY = baseFn ? baseFn(x, z) : approxY;
    const refY = Math.max(approxY, approxY < 8 ? baseY : approxY);
    const slab = sampleSolidFloorY(x, z, refY, { maxClimbUp, maxDropDown });
    if (slab !== null) {
      if (slab > refY + 0.08 && slab <= refY + maxClimbUp) return slab + 0.015;
      if (snapDownIfFloating && refY > slab + 0.25 && refY - slab <= maxDropDown) return slab + 0.015;
    }
    if (snapDownIfFloating) {
      const below = Math.max(baseY, findHighestSolidBelow(x, refY, z));
      if (refY > below + 0.35) return below + 0.015;
    }
    return refY;
  };

  // 为任意静态岗哨 / 百姓 / 动物解算 100% 零穿墙、零陷地、零悬空、零误推入车马道的安全落点
  const resolveSafeActorSpot = (x, z, approxY, {
    radius = 0.32,
    waterGuard = null,
    roadGuard = null,
    baseYAt = null,
    checkColliders = false,
    maxClimbUp = 2.2,
    allowHighWall = false,
    snapDownIfFloating = true,
    maxSearchR = 3.8,
  } = {}) => {
    const baseFn = baseYAt || baseSurfaceYAt;
    const origOffRoad = Boolean(roadGuard && !allowHighWall && !roadGuard.isBlocked(x, z, 0.4));
    const isSpotClean = (cx, cz, refY, isNudged = false) => {
      if (!allowHighWall && waterGuard?.isOnForbiddenWater?.(cx, cz, 0.45)) return null;
      // 严禁把原本在路肩/城门侧的岗哨或百姓挪进车马主车道引发堵车！
      if (isNudged && origOffRoad && roadGuard.isBlocked(cx, cz, 1.0, { ignoreWater: true })) return null;
      let cy = snapActorY(cx, cz, refY, { maxClimbUp, maxDropDown: allowHighWall ? 6.0 : 1.6, snapDownIfFloating, baseYAt: baseFn });
      // 二次确认脚底之上不再被更高一级台面吞没（例如双阶台基）
      const swallow = findSlabSwallowingFeet(cx, cy, cz);
      if (swallow) {
        if (swallow.slabY - cy <= maxClimbUp) cy = swallow.slabY + 0.015;
        else return null;
      }
      if (findSlabSwallowingFeet(cx, cy, cz)) return null;
      // 高处岗哨必须真正踩在实景城墙/城台上（不得凭空悬浮！）；地面角色亦不得高于下方支撑面 0.42m
      const below = findHighestSolidBelow(cx, cy, cz);
      if (allowHighWall) {
        if (below < 5.0 || cy - below > 0.35) return null;
      } else if (snapDownIfFloating) {
        const baseSupport = Math.max(baseFn ? baseFn(cx, cz) : -Infinity, below);
        if (cy > baseSupport + 0.42) cy = baseSupport + 0.015;
      }
      if (hitsSolidWall(cx, cy, cz, radius)) return null;
      if (checkColliders && hitsColliderAtChest(cx, cy, cz, radius * 0.85)) return null;
      return { ok: true, x: cx, y: cy, z: cz };
    };

    const direct = isSpotClean(x, z, approxY, false);
    if (direct) return direct;

    const rings = [0.75, 1.45, 2.25, 3.05, 3.8].filter(r => r <= maxSearchR + 0.05);
    for (let ri = 0; ri < rings.length; ri++) {
      const dist = rings[ri];
      for (let ai = 0; ai < 8; ai++) {
        const ang = (ai / 8) * Math.PI * 2;
        const cand = isSpotClean(x + Math.cos(ang) * dist, z + Math.sin(ang) * dist, approxY, true);
        if (cand) return cand;
      }
    }
    return { ok: false, x, y: approxY, z };
  };

  // 校验并侧向纠偏巡逻/步行走廊线段，杜绝巡逻队或桥面行人切入护栏或石台边缘
  const sanitizeSegmentLane = (x0, z0, x1, z1, fixedY = null, {
    radius = 0.34,
    waterGuard = null,
    shifts = [0, 0.9, -0.9, 1.8, -1.8, 2.6, -2.6],
  } = {}) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 1e-3) return { ok: true, x0, z0, x1, z1 };
    const ux = (x1 - x0) / len, uz = (z1 - z0) / len;
    const rx = -uz, rz = ux;
    const steps = Math.max(4, Math.min(28, Math.ceil(len / 8)));
    for (let si = 0; si < shifts.length; si++) {
      const sh = shifts[si];
      const ax = x0 + rx * sh, az = z0 + rz * sh;
      const bx = x1 + rx * sh, bz = z1 + rz * sh;
      let clean = true;
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const px = ax + (bx - ax) * t;
        const pz = az + (bz - az) * t;
        if (fixedY == null && waterGuard?.isOnForbiddenWater?.(px, pz, 0.40)) { clean = false; break; }
        const py = fixedY != null ? fixedY : snapActorY(px, pz, baseSurfaceYAt ? baseSurfaceYAt(px, pz) : 2.74);
        if (hitsSolidWall(px, py, pz, radius)) { clean = false; break; }
        if (findSlabSwallowingFeet(px, py, pz)) { clean = false; break; }
      }
      if (clean) return { ok: true, x0: ax, z0: az, x1: bx, z1: bz, shift: sh };
    }
    return { ok: false, x0, z0, x1, z1, shift: 0 };
  };

  return {
    stats: { meshCount, flatCount, wallCount, colliderCount: colliders.length },
    flatSlabs,
    sampleSolidFloorY,
    findSlabSwallowingFeet,
    findHighestSolidBelow,
    hitsSolidWall,
    hitsColliderAtChest,
    snapActorY,
    resolveSafeActorSpot,
    sanitizeSegmentLane,
  };
}

// ============================================================================
// 通用实时人物/车马实体碰撞分离引擎（供汴梁与主世界共用，根除主角穿人 & 行人互穿！）
// ============================================================================
export function createStaticPersonGrid(crowdGroups, cellSize = 3.0) {
  const grid = new Map();
  for (let gi = 0; gi < crowdGroups.length; gi++) {
    const lst = crowdGroups[gi].list;
    for (let li = 0; li < lst.length; li++) {
      const p = lst[li];
      if (p.mode === 'walk') continue;
      const key = ((Math.floor(p.x / cellSize) + 2048) << 12) | (Math.floor(p.z / cellSize) + 2048);
      let bucket = grid.get(key);
      if (!bucket) { bucket = []; grid.set(key, bucket); }
      bucket.push(p);
    }
  }
  return { grid, cellSize };
}

export function resolveBianliangCrowdHeroCollision({
  x, y, z, heroRadius = 0.34,
  staticPersonIndex, pedGrid, pedCell, vehGrid, vehCell, surfaceYAt,
  animals=null,animalTime=0,
}) {
  const {add,solve}=actorContact(x,y,z,heroRadius);
  const sGrid = staticPersonIndex.grid, sCell = staticPersonIndex.cellSize;
  const sgx = Math.floor(x / sCell), sgz = Math.floor(z / sCell);
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const cell = sGrid.get(((sgx + ox + 2048) << 12) | (sgz + oz + 2048));
    if (!cell) continue;
    for (let k = 0; k < cell.length; k++) add(cell[k].x, cell[k].y, cell[k].z, 0.32);
  }
  const pgx = Math.floor(x / pedCell), pgz = Math.floor(z / pedCell);
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const cell = pedGrid.get(((pgx + ox + 2048) << 12) | (pgz + oz + 2048));
    if (!cell) continue;
    for (let k = 0; k < cell.length; k++) {
      const q = cell[k];
      add(q.curX + (q._wOffX || 0) + (q._cOffX || 0), q.curY, q.curZ + (q._wOffZ || 0) + (q._cOffZ || 0), 0.32);
    }
  }
  const vgx = Math.floor(x / vehCell), vgz = Math.floor(z / vehCell);
  for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const cell = vehGrid.get(((vgx + ox + 512) << 10) | (vgz + oz + 512));
    if (!cell) continue;
    for (let k = 0; k < cell.length; k++) {
      const vc = cell[k];
      if ((x-vc.curX)**2+(z-vc.curZ)**2 > 9**2) continue;
      collectTraffic(vc,surfaceYAt(vc.curX,vc.curZ),add);
    }
  }
  animals?.collect({x,z,add},animalTime);
  return solve();
}

export function computePedestrianYieldTarget({
  p, x, y, z, yaw, heroPos, pedGrid, pedCell, grpDt, waterGuard, surfaceYAt, solidGrounder,
  clearance=.936,lead=2.61,canMove=null,
}) {
  let ctX = 0, ctZ = 0;
  // Plan a side step before the hands and shoulders touch. A radial push
  // directly in front of a stopped visitor would send a walker backwards
  // until the two centres cross, then teleport them to the opposite side.
  const withHero=heroPos?.active && Math.abs(y-heroPos.y)<1.5;
  const hx=withHero?x-heroPos.x:4,hz=withHero?z-heroPos.z:4;
  let sidestep=0,rx=0,rz=0,along=4,lateral=0;
  if(hx*hx+hz*hz<lead*lead+clearance*clearance+.61){
    rx=Math.cos(yaw);rz=-Math.sin(yaw);
    along=hz*rx-hx*rz;
    lateral=hx*rx+hz*rz;
    if(along> -lead&&along<2.172&&Math.abs(lateral)<clearance){
      const side=p._passSide||Math.sign(lateral)||1;
      const reach=along<0?lead:2.172;
      const gain=1-THREE.MathUtils.smoothstep(Math.abs(along),.466,reach);
      sidestep=(side*clearance-lateral)*gain;
      p._passSide=side;
    }
  }
  if(!sidestep)p._passSide=0;
  const pgx = Math.floor(x / (pedCell||8)), pgz = Math.floor(z / (pedCell||8));
  if (pedGrid) for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
    const cell = pedGrid.get(((pgx + ox + 2048) << 12) | (pgz + oz + 2048));
    if (!cell) continue;
    for (let k = 0; k < cell.length; k++) {
      const q = cell[k];
      if (q === p || Math.abs(q.curY - y) > 1.2) continue;
      const ddx = x - q.curX, ddz = z - q.curZ;
      const d2q = ddx * ddx + ddz * ddz;
      if (d2q < 0.36 && d2q > 1e-5) {
        const dq = Math.sqrt(d2q);
        const sep = (0.60 - dq) * 0.55;
        ctX += (ddx / dq) * sep;
        ctZ += (ddz / dq) * sep;
      }
    }
  }
  const ctLen = Math.hypot(ctX, ctZ);
  if(ctLen>.49){ctX*=.49/ctLen;ctZ*=.49/ctLen;}
  const pcX=p._cOffX||0,pcZ=p._cOffZ||0;
  if(!sidestep&&ctX===0&&ctZ===0&&pcX===0&&pcZ===0)return null;

  function tryStep(offset){
    const vx=ctX+rx*offset,vz=ctZ+rz*offset;
    const dist=Math.hypot(vx-pcX,vz-pcZ);
    const amount=Math.min(1,Math.max(.015,grpDt*1.355)/Math.max(dist,.001));
    let dx=pcX+(vx-pcX)*amount,dz=pcZ+(vz-pcZ)*amount;
    // Keep one shoulder clear even if another pedestrian enters the lane
    // on this frame, or the player has arrived on top of the route.
    if(offset && Math.abs(along)<.962){
      const side=Math.sign(offset);
      const edge=side*(lateral+dx*rx+dz*rz);
      const guard=Math.sqrt(.962**2-along**2)*.87;
      if(edge<guard){
        dx+=rx*side*(guard-edge);
        dz+=rz*side*(guard-edge);
      }
    }
    if(!offset && Math.abs(dx)+Math.abs(dz)<.007 && !ctLen){dx=0;dz=0;}
    const nx=x+dx,nz=z+dz;
    if(waterGuard?.isOnForbiddenWater(nx,nz,.35))return null;
    // An upper gallery and the room below share a footprint. Check
    // the sidestep against the walker's current storey, not the yard.
    const ny=p.court?.floor?.(nx,nz)??surfaceYAt(nx,nz,y);
    if(!Number.isFinite(ny)||Math.abs(ny-y)>.39)return null;
    if(solidGrounder&&(solidGrounder.hitsSolidWall(nx,ny,nz,.24)||solidGrounder.findSlabSwallowingFeet(nx,ny,nz)))return null;
    if(canMove&&!canMove(nx,ny,nz))return null;
    p._cOffX=dx;p._cOffZ=dz;
    return {x:nx,y:ny,z:nz};
  }

  const moved=tryStep(sidestep);
  if(moved)return moved;
  if(sidestep){
    const opposite=tryStep(-p._passSide*clearance-lateral);
    if(opposite){p._passSide*=-1;return opposite;}
  }
  // Never leave an invisible collider at an offset rejected by the renderer.
  p._cOffX=p._cOffZ=p._passSide=0;
  return null;
}
