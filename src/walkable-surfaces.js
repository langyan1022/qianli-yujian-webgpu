import * as THREE from 'three/webgpu';

// ============================================================================
// 共享可通行建筑台基、须弥座与垂带踏道空间注册表
// 独立于 song-architecture-kit.js 与 song-pagoda.js，彻底消除双模块循环依赖。
// ============================================================================
export const STAIR_AUDIT_LOG = [];
const WALKABLE_ARCH_SURFACES = [];
const WALKABLE_GRID = new Map();
const WALKABLE_CELL = 24;
let walkableDirty = false;
const _tmpWalkMat = new THREE.Matrix4();
const _tmpWalkInv = new THREE.Matrix4();
const _tmpWalkV = new THREE.Vector3();

export function resetStairAuditLog() {
  STAIR_AUDIT_LOG.length = 0;
  WALKABLE_ARCH_SURFACES.length = 0;
  WALKABLE_GRID.clear();
  walkableDirty = false;
}

function resolveWalkableEntry(entry) {
  if (entry.resolved) return true;
  if (!entry.group) return false;
  entry.group.updateWorldMatrix(true, false);
  _tmpWalkMat.copy(entry.group.matrixWorld);
  const det = _tmpWalkMat.determinant();
  if (!Number.isFinite(det) || Math.abs(det) < 1e-8) return false;
  _tmpWalkInv.copy(_tmpWalkMat).invert();
  entry.inv = _tmpWalkInv.clone();
  entry.worldY0 = _tmpWalkMat.elements[13];
  entry.scaleY = Math.hypot(_tmpWalkMat.elements[4], _tmpWalkMat.elements[5], _tmpWalkMat.elements[6]) || 1.0;

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const x0 = entry.xMin, x1 = entry.xMax;
  const z0 = Math.min(entry.zStart, entry.zEnd) - 0.35;
  const z1 = Math.max(entry.zStart, entry.zEnd) + 0.35;
  for (const cx of [x0, x1]) {
    for (const cz of [z0, z1]) {
      _tmpWalkV.set(cx, 0, cz).applyMatrix4(_tmpWalkMat);
      if (_tmpWalkV.x < minX) minX = _tmpWalkV.x;
      if (_tmpWalkV.x > maxX) maxX = _tmpWalkV.x;
      if (_tmpWalkV.z < minZ) minZ = _tmpWalkV.z;
      if (_tmpWalkV.z > maxZ) maxZ = _tmpWalkV.z;
    }
  }
  // Include the reach of a leading toe or trailing hem in neighbouring
  // cells too. The narrow-phase test still uses the actual stair bounds.
  if(entry.treadHeight){
    minX-=1.15;maxX+=1.15;minZ-=1.15;maxZ+=1.15;
    const m=entry.inv.elements,forward=entry.zEnd>entry.zStart?1:-1;
    entry.contact=(x,z)=>{
      const u=x*m[0]+z*m[8]+m[12],v=x*m[2]+z*m[10]+m[14];
      if(u<entry.xMin+.14 || u>entry.xMax-.14)return -Infinity;
      if((v-entry.zStart)*forward<=0)return entry.worldY0+entry.scaleY*entry.yStart;
      const h=entry.treadHeight(u,v);
      return entry.worldY0+entry.scaleY*(h??entry.yEnd);
    };
  }
  entry.minX = minX;
  entry.maxX = maxX;
  entry.minZ = minZ;
  entry.maxZ = maxZ;
  entry.resolved = true;

  const gx0 = Math.floor(minX / WALKABLE_CELL);
  const gx1 = Math.floor(maxX / WALKABLE_CELL);
  const gz0 = Math.floor(minZ / WALKABLE_CELL);
  const gz1 = Math.floor(maxZ / WALKABLE_CELL);
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gz = gz0; gz <= gz1; gz++) {
      const key = `${gx},${gz}`;
      let arr = WALKABLE_GRID.get(key);
      if (!arr) {
        arr = [];
        WALKABLE_GRID.set(key, arr);
      }
      arr.push(entry);
    }
  }
  return true;
}

export function finalizeWalkableArchitectureSurfaces() {
  for (let i = 0; i < WALKABLE_ARCH_SURFACES.length; i++) {
    const e = WALKABLE_ARCH_SURFACES[i];
    if (!e.resolved) resolveWalkableEntry(e);
  }
  walkableDirty = false;
}

export function getWalkableArchitectureSurfaces() {
  if (walkableDirty) finalizeWalkableArchitectureSurfaces();
  return WALKABLE_ARCH_SURFACES;
}

export function registerWalkableRamp(group, {
  x = 0,
  width = 3.6,
  zStart = 0,
  zEnd = 4.0,
  yStart = 0,
  yEnd = -1.2,
  stepPad = 0.04,
  treadHeight = null,
  suspended = false,
} = {}) {
  if (!group) return;
  const hw = width * 0.5 + 0.14;
  WALKABLE_ARCH_SURFACES.push({
    kind: 'ramp',
    suspended, treadHeight,
    group,
    xMin: x - hw,
    xMax: x + hw,
    zStart,
    zEnd,
    yStart: yStart + stepPad,
    yEnd: yEnd + stepPad,
    resolved: false,
  });
  walkableDirty = true;
}

// Uneven ground is walkable, but is neither a solid foundation nor a
// staircase. It must not suppress a nearby wall or drive stair foot IK.
export function registerWalkablePatch(group, width, depth, heightAt, x=0, z=0) {
  WALKABLE_ARCH_SURFACES.push({
    kind: 'patch', group, heightAt,
    xMin: x-width*.5, xMax: x+width*.5, zStart: z-depth*.5, zEnd: z+depth*.5,
    resolved: false,
  });
  walkableDirty = true;
}

export function registerWalkablePlatform(group, {
  x = 0,
  z = 0,
  width = 4.0,
  // A fitted stair already reaches the edge. A lip here would mask the top tread.
  exact = false,
  depth = 4.0,
  topY = 0,
  baseY = null,
  // Distance from the centre to each flat face. Useful for an octagonal
  // podium with a column at every corner and water beneath the overhang.
  sides = 0,
  faceAngle = 0,
  cutout = null,
} = {}) {
  if (!group) return;
  const hw = width * 0.5 + (exact ? 0 : 0.12);
  const hd = depth * 0.5 + (exact ? 0 : 0.12);
  WALKABLE_ARCH_SURFACES.push({
    kind: 'platform', exact, cutout,
    polygon:sides>=3?{x,z,faceAngle,angle:2*Math.PI/sides,apothem:width*.5*Math.cos(Math.PI/sides)}:null,
    group,
    xMin: x - hw,
    xMax: x + hw,
    zStart: z - hd,
    zEnd: z + hd,
    yStart: topY,
    yEnd: topY,
    baseY: Number.isFinite(baseY) ? baseY : (topY - 4.2),
    resolved: false,
  });
  walkableDirty = true;
}

function insidePlatform(p,x,z,clearance=0){
  const dx=x-p.x,dz=z-p.z;
  const a=Math.round((Math.atan2(dz,dx)-p.faceAngle)/p.angle)*p.angle+p.faceAngle;
  return dx*Math.cos(a)+dz*Math.sin(a)<=p.apothem+clearance;
}

/**
 * 实体石构台基侧壁阻挡查询（彻底根除从高台/须弥座侧边或台底钻入穿模！）：
 * 当角色脚底 footY 明显低于台基顶面（< topY - 0.36m）且不在衔接踏道坡面上时，
 * 拦截水平进入台基石座实体范围；而一旦沿踏道登阶或起跳升至台面高度（footY >= topY - 0.36m），即可畅步全平台！
 */
export function hitsWalkablePlinthWall(x, z, footY, radius = 0.44) {
  if (WALKABLE_ARCH_SURFACES.length === 0 || !Number.isFinite(footY)) return false;
  if (walkableDirty) finalizeWalkableArchitectureSurfaces();
  const cellX = Math.floor(x / WALKABLE_CELL);
  const cellZ = Math.floor(z / WALKABLE_CELL);
  let onConnectingRamp = false;
  let hitsPlinth = false;

  for (let gx = cellX - 1; gx <= cellX + 1; gx++) {
    for (let gz = cellZ - 1; gz <= cellZ + 1; gz++) {
      const bucket = WALKABLE_GRID.get(`${gx},${gz}`);
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const e = bucket[i];
        if (e.kind === 'patch') continue;
        if (x < e.minX - radius - 0.3 || x > e.maxX + radius + 0.3 || z < e.minZ - radius - 0.3 || z > e.maxZ + radius + 0.3) continue;
        _tmpWalkV.set(x, 0, z).applyMatrix4(e.inv);
        const lx = _tmpWalkV.x;
        const lz = _tmpWalkV.z;
        const rLoc = radius / Math.max(0.25, e.scaleY || 1);
        const zLo = Math.min(e.zStart, e.zEnd);
        const zHi = Math.max(e.zStart, e.zEnd);
        if (e.kind === 'ramp') {
          if (lx >= e.xMin - 0.15 && lx <= e.xMax + 0.15 && lz >= zLo - 0.32 && lz <= zHi + 0.32) {
            const span = e.zEnd - e.zStart;
            const u = Math.abs(span) > 1e-4 ? THREE.MathUtils.clamp((lz - e.zStart) / span, 0, 1) : 0;
            const wy = e.worldY0 + (e.yStart + (e.yEnd - e.yStart) * u) * e.scaleY;
            if (Math.abs(wy - footY) <= 0.72) onConnectingRamp = true;
          }
          continue;
        }
        // platform solid stone plinth core (inset 0.12m from outer stair-lip so top step never snags!)
        if(e.polygon&&!insidePlatform(e.polygon,lx,lz,rLoc))continue;
        if(e.cutout?.(lx,lz,rLoc))continue;
        const lip=e.exact?0:.12;
        if (lx >= e.xMin + lip - rLoc && lx <= e.xMax - lip + rLoc
          && lz >= zLo + lip - rLoc && lz <= zHi - lip + rLoc) {
          const platTopY = e.worldY0 + e.yStart * e.scaleY;
          const platBaseY = e.worldY0 + (Number.isFinite(e.baseY) ? e.baseY : (e.yStart - 4.2)) * e.scaleY;
          if (footY < platTopY - 0.36 && footY + 1.65 > platBaseY + 0.08) {
            hitsPlinth = true;
          }
        }
      }
    }
  }
  return hitsPlinth && !onConnectingRamp;
}

// One lookup for a whole pose. This surface can be sampled in the inner
// skinning loop without walking the city's architecture grid per vertex.
export function treadPatchAt(x,y,z){
  if(walkableDirty)finalizeWalkableArchitectureSurfaces();
  const bucket=WALKABLE_GRID.get(`${Math.floor(x/WALKABLE_CELL)},${Math.floor(z/WALKABLE_CELL)}`);
  if(bucket)for(const e of bucket){
    if(!e.contact||x<e.minX||x>e.maxX||z<e.minZ||z>e.maxZ)continue;
    if(Math.abs(e.contact(x,z)-y)<.185)return e.contact;
  }
  return null;
}

export function sampleWalkableArchitectureY(x, z, refY = Infinity) {
  if (WALKABLE_ARCH_SURFACES.length === 0) return -Infinity;
  if (walkableDirty) finalizeWalkableArchitectureSurfaces();
  const bucket = WALKABLE_GRID.get(`${Math.floor(x / WALKABLE_CELL)},${Math.floor(z / WALKABLE_CELL)}`);
  if (!bucket) return -Infinity;
  let best = -Infinity;
  const maxAllowed = Number.isFinite(refY) ? (refY + 1.55) : Infinity;
  for (let i = 0; i < bucket.length; i++) {
    const e = bucket[i];
    if (x < e.minX || x > e.maxX || z < e.minZ || z > e.maxZ) continue;
    _tmpWalkV.set(x, 0, z).applyMatrix4(e.inv);
    const lx = _tmpWalkV.x;
    const lz = _tmpWalkV.z;
    if (lx < e.xMin || lx > e.xMax) continue;
    const zLo = Math.min(e.zStart, e.zEnd);
    const zHi = Math.max(e.zStart, e.zEnd);
    const zPad = e.kind === 'ramp' ? 0.24 : (e.kind === 'platform' && !e.exact ? 0.04 : 0);
    if (lz < zLo - zPad || lz > zHi + zPad) continue;
    let ly;
    if (e.kind === 'platform') {
      if(e.polygon&&!insidePlatform(e.polygon,lx,lz))continue;
      if(e.cutout?.(lx,lz,0))continue;
      ly = e.yStart;
    } else if(e.heightAt){
      ly=e.heightAt(lx,lz);
      if(!Number.isFinite(ly))continue;
    } else if(e.treadHeight){
      ly=e.treadHeight(lx,lz);
      if(!Number.isFinite(ly))continue;
    } else {
      const span = e.zEnd - e.zStart;
      const u = Math.abs(span) > 1e-4 ? THREE.MathUtils.clamp((lz - e.zStart) / span, 0, 1) : 0;
      ly = e.yStart + (e.yEnd - e.yStart) * u;
    }
    const wy = e.worldY0 + ly * e.scaleY;
    // A hanging deck is a landing surface only from above or within a step.
    if (e.suspended && wy > refY + .56) continue;
    if (wy <= maxAllowed && wy > best) best = wy;
  }
  return best;
}
