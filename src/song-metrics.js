import * as THREE from 'three/webgpu';

// ============================================================================
// 北宋《营造法式》全局人机尺度真源 + 「建模即碰撞 / 建模即踏面」复合原语 (src/song-metrics.js)
// ----------------------------------------------------------------------------
// 架构约束（零循环依赖叶模块，仅依赖 three/webgpu）：
//   1. 所有建筑门洞、檐高、台阶容差、多进殿堂配置统一参照 SONG_METRICS，杜绝拍脑袋魔法数字。
//   2. 墙体/立柱/家具/台基/石阶优先通过 createSongArchPrimitiveBuilder 生成，
//      单次调用同时产出视觉 Mesh、精确 OBB 碰撞体与可站立踏面，从源头根除「视觉与物理两张皮」。
// ============================================================================

// Stature is measured ankle-supported to the crown, without shoes or hair.
// The HD rig has no bare scalp mesh. Its bounds include the 52 mm rise
// of the hair knot over the crown and a 20 mm outsole.
export const heroTrim=.052+.020;
export const SONG_METRICS = Object.freeze({
  HERO_HEIGHT_M: 1.78,
  HERO_EYE_HEIGHT_M: 1.67,
  COMPANION_HEIGHT_M: 1.68,
  HERO_COLLISION_RADIUS_M: 0.42,

  // 硬红线（由 tests/world-experience-invariants.test.js 自动审计）
  MIN_DOOR_CLEAR_HEIGHT_M: 2.15,
  MIN_RESIDENTIAL_WALL_HEIGHT_M: 2.75,
  MIN_CIVIC_HALL_WALL_HEIGHT_M: 3.60,
  MIN_SANCTUARY_HALL_WALL_HEIGHT_M: 4.20,
  MAX_STAIR_STEP_ERROR_M: 0.08,
  MIN_GRAND_SANCTUARY_HALLS: 3,

  HOUSE: Object.freeze({
    minWallH: 2.86,
    shedWallH: 2.92,
    porchWallH: 2.88,
    standardThatchWallH: 2.94,
    tileWallH: 3.22,
    doorH: 2.24,
    porchDoorH: 2.22,
    tileDoorH: 2.28,
    backDoorH: 2.18,
    upperStoryH: 2.08,
  }),

  SHOP: Object.freeze({
    groundFloorH: 2.85,
    doorH: 2.28,
  }),

  CIVIC: Object.freeze({
    sideWingWallH: 3.80,
    sideWingDoorH: 2.72,
    sideWingPlaqueY: 3.32,
    countyYamenScale: 1.0,
    frontierYamenScale: 0.96,
  }),
});

/**
 * 局部建筑实墙/陈设包围盒 -> 精确世界坐标系 OBB（旋转建筑严格贴合实墙零穿模；轴对齐建筑保持轻量 AABB）。
 */
export function pushAlignedOrObbCollider(colliders, {
  ox = 0,
  oz = 0,
  baseY = 0,
  yaw = 0,
  scale = 1,
  lx = 0,
  ly0 = 0,
  lz = 0,
  w = 1,
  h = 1,
  d = 1,
  tag = null,
} = {}) {
  if (!colliders) return null;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const wx = ox + (lx * c + lz * s) * scale;
  const wz = oz + (-lx * s + lz * c) * scale;
  const minY = baseY + ly0 * scale;
  const maxY = baseY + (ly0 + h) * scale;
  if (Math.abs(s) <= 1e-4) {
    const hw = Math.abs(w * 0.5 * scale);
    const hd = Math.abs(d * 0.5 * scale);
    const entry = {
      type: 'box',
      min: [wx - hw, minY, wz - hd],
      max: [wx + hw, maxY, wz + hd],
    };
    if (tag) entry.tag = tag;
    colliders.push(entry);
    return entry;
  }
  const entry = {
    type: 'obb',
    cx: wx,
    cz: wz,
    hx: Math.abs(w * 0.5 * scale),
    hz: Math.abs(d * 0.5 * scale),
    cos: c,
    sin: s,
    minY,
    maxY,
  };
  if (tag) entry.tag = tag;
  colliders.push(entry);
  return entry;
}

/**
 * 「建模即碰撞 / 建模即踏面」建筑复合原语构造器：
 * 单次调用同步生成 Three.js Mesh、精确世界坐标 OBB 碰撞体与可选可站立表面，
 * 从架构层面消灭视觉与物理分离导致的穿模、陷脚和悬浮。
 */
export function createSongArchPrimitiveBuilder({
  parent,
  colliders = null,
  ox = 0,
  oz = 0,
  baseY = 0,
  yaw = 0,
  scale = 1,
  registerWalkablePlatform = null,
  buildSongSteppedApproach = null,
} = {}) {
  const pushCollider = (lx, ly0, lz, w, h, d, tag = null) => pushAlignedOrObbCollider(colliders, {
    ox, oz, baseY, yaw, scale, lx, ly0, lz, w, h, d, tag,
  });

  const addSolidBox = (size, pos, mat, {
    castShadow = false,
    receiveShadow = true,
    colliderPad = 0,
    colliderHeight = null,
    tag = null,
  } = {}) => {
    const [w, h, d] = size;
    const [x, y, z] = pos;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    const ly0 = y - h * 0.5;
    pushCollider(x, ly0, z, w + colliderPad * 2, colliderHeight ?? h, d + colliderPad * 2, tag);
    return m;
  };

  const addSolidWall = (width, height, thickness, pos, mat, opts = {}) =>
    addSolidBox([width, height, thickness], pos, mat, { tag: 'solid-wall', ...opts });

  const addSolidColumn = (rTop, rBottom, height, pos, mat, segs = 10, {
    castShadow = false,
    receiveShadow = true,
    colliderScale = 2.4,
    tag = 'solid-column',
  } = {}) => {
    const [x, y, z] = pos;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, height, segs), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    const rMax = Math.max(rTop, rBottom);
    pushCollider(x, y - height * 0.5, z, rMax * colliderScale, height, rMax * colliderScale, tag);
    return m;
  };

  const addWalkableSlab = (width, height, depth, pos, mat, {
    castShadow = false,
    receiveShadow = true,
    walkPad = 0.04,
    solidSideCollider = false,
  } = {}) => {
    const [x, y, z] = pos;
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    parent.add(m);
    if (typeof registerWalkablePlatform === 'function') {
      registerWalkablePlatform(parent, {
        cx: x,
        cz: z,
        width,
        depth,
        topY: y + height * 0.5,
        pad: walkPad,
      });
    }
    if (solidSideCollider) {
      pushCollider(x, y - height * 0.5, z, width, height, depth, 'walkable-slab');
    }
    return m;
  };

  const addWalkableStairs = stairOpts => {
    if (typeof buildSongSteppedApproach !== 'function') return null;
    return buildSongSteppedApproach(parent, {
      stepPad: 0.06,
      ...stairOpts,
    });
  };

  return {
    pushCollider,
    addSolidBox,
    addSolidWall,
    addSolidColumn,
    addWalkableSlab,
    addWalkableStairs,
  };
}

/**
 * 建筑人机尺度合规校验器（供构建期与 CI 红线测试共用）。
 */
export function validateBuildingMetrics({
  name = 'unknown',
  category = 'residential', // 'residential' | 'civic' | 'sanctuary'
  wallHeight = null,
  doorHeight = null,
  scale = 1,
} = {}) {
  const violations = [];
  const effWall = wallHeight != null ? wallHeight * scale : null;
  const effDoor = doorHeight != null ? doorHeight * scale : null;
  const minWall = category === 'sanctuary'
    ? SONG_METRICS.MIN_SANCTUARY_HALL_WALL_HEIGHT_M
    : (category === 'civic' ? SONG_METRICS.MIN_CIVIC_HALL_WALL_HEIGHT_M : SONG_METRICS.MIN_RESIDENTIAL_WALL_HEIGHT_M);
  if (effWall != null && effWall < minWall - 1e-4) {
    violations.push(`${name}: wallHeight ${effWall.toFixed(2)}m < min ${minWall.toFixed(2)}m`);
  }
  if (effDoor != null && effDoor < SONG_METRICS.MIN_DOOR_CLEAR_HEIGHT_M - 1e-4) {
    violations.push(`${name}: doorHeight ${effDoor.toFixed(2)}m < min ${SONG_METRICS.MIN_DOOR_CLEAR_HEIGHT_M.toFixed(2)}m`);
  }
  return { ok: violations.length === 0, violations };
}
