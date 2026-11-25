import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
import { makeWorldTreeWindPositionNode, SONG_TERRAIN_TIME_UNIFORM } from './tsl/terrain-foliage-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { MAP, SCENERY } from './config.js';
import { createHero, updateHero } from './hero.js';
import { createRiver, createShorelineMaterial, sampleRiverSurfaceY, WAKE_TRAIL_LENGTH } from './river.js';
import { createAtmosphere } from './atmosphere.js';
import { createAmbientLife } from './ambient-life.js';
import { createVillageLife } from './village-life.js';
import { createMountainHamlets } from './mountain-hamlets.js';
import { createBoat, createBoatMaterials } from './boat.js';
import { scrollBackdropMasses, scrollExtendedMasses, paleColorAttribute, worldToScrollX, scrollToWorldX, riverCenterAt, riverHalfAt } from './scroll-world.js';
import { SCROLL_SEGMENTS } from './scroll-profile.js';
import { WORLD_DISTRICTS, districtAt, districtSpan, districtSouthRidges, districtPeninsulas, districtEdgeMountains, ALLUVIAL_PLAINS, NORTHERN_BACKDROP_RIDGES } from './world-plan.js';
import { waterScaleAt, mountainSubPeaks, sampleSongMountain } from './terrain-field.js';
import { applySongMountainShader, createMirrorPaddyMaterial, createSongRoadMaterial } from './song-shaders.js';
import { buildSongFigure, buildAnimatedSongWalker, buildSongWaterBuffalo, buildSongCormorant, buildSongPastoralScene } from './song-creatures.js';
import { createWaterfallCascade, createWaterfallSplash, buildRockyStreamBanks, createAlpineTarn } from './waterfall.js';
import { createShoreWillows } from './scroll-content.js';
import { createScrollSettlements } from './scroll-settlements.js';
import { addSongBambooClump, buildAlluvialPlainSurface, buildCompactTimberPier, populatePlainsAndBacksideValleys } from './plains-and-basins.js';
import { createSongVignettes } from './song-vignettes.js';
import { createSongCountyTown } from './song-county-town.js';
import { createSongMarketTowns } from './song-market-towns.js';
import { createSongPagodas } from './song-pagoda.js';
import { createWoodlandStiltHomes } from './song-woodland-stilts.js';
import { createSongWoodlands } from './song-woodlands.js';
import { createPaintedMeadows } from './painted-meadows.js';
import { createSongFisherfolk } from './song-fisherfolk.js';
import { GLOBAL_WIND_UNIFORMS, getGlobalWindState } from './wind-field.js';
import {
  createSongMountainSanctuaries,
  MOUNTAIN_TEMPLE_SPECS,
  MOUNTAIN_ABBEY_SPECS,
} from './song-mountain-sanctuaries.js';
import { createSongTreasureShips, buildJiangnanPleasureBarge } from './song-treasure-ships.js';
import { createSongNorthernFrontier } from './song-northern-frontier.js';
import { createSongWaterCity } from './song-water-city.js';
import { createSongWuxiaWondersAndCamps } from './song-wuxia-wonders-and-camps.js';
import { createSongFarmlandsAndSuburbs } from './song-farmlands-and-suburbs.js';
import { createWorldCollisionGuard } from './world-collision-guard.js';
import { createRoadCorridorGuard } from './road-corridor-guard.js';
import { createSongLivingWorld } from './song-living-world.js';
import { createSongTransportSystem } from './song-transport-system.js';
import { planMainWorldSongBuildings, createSongBuildingInstancer } from './song-building-assets.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  getCurvedXuanshanRoofGeometries,
  getCragRockGeometries,
  resetStairAuditLog,
  finalizeWalkableArchitectureSurfaces,
  sampleWalkableArchitectureY,
} from './song-architecture-kit.js';
import {
  createHomesteadTextures,
  buildAuthenticThatchRoof,
  buildAuthenticHaystack,
  buildSpaciousIrregularCourtyard,
} from './song-homestead.js';
import {
  createWaterfrontFlora,
  getWaterfrontPropMaterials,
  addCatenaryRope,
  addRopeWrappedBollard,
  addWickerFishTrap,
  addHangingCrookTrap,
  addReedBundleProp,
  addSwanNeckDockLantern,
  createPileWeedSkirtMesh,
} from './waterfront-kit.js';

const TAU = Math.PI * 2;
const V = a => new THREE.Vector3(...a);
const standard = (color, options = {}) => new SongStandardNodeMaterial({ color, roughness: .92, ...options });

function coastlineClosed(geometry) {
  const positions = geometry.attributes.position, index = geometry.index, edges = new Map();
  for (let face = 0; face < index.count; face += 3) {
    const ids = [index.getX(face), index.getX(face + 1), index.getX(face + 2)];
    for (let side = 0; side < 3; side++) {
      const a = ids[side], b = ids[(side + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) || 0) + 1);
    }
  }
  for (const [edge, count] of edges) {
    if (count !== 1) continue;
    const [a, b] = edge.split(',').map(Number);
    if (positions.getY(a) >= -14.1 || positions.getY(b) >= -14.1) return false;
  }
  return true;
}

function coastHeight(height) {
  if (height >= .35) return height;
  if (height >= .2) return THREE.MathUtils.lerp(.08, .35, (height - .2) / .15);
  if (height >= .05) return THREE.MathUtils.lerp(-.5, .08, (height - .05) / .15);
  if (height >= -.12) return THREE.MathUtils.lerp(-14.12, -.5, (height + .12) / .17);
  return height - 14;
}

function coastGeometry(positions, colors, indices, uvs) {
  const output = positions.slice(), colorOutput = colors.slice(), uvOutput = uvs?.slice(), faces = [], cache = new Map();
  for (let i = 1; i < output.length; i += 3) output[i] = coastHeight(output[i]);
  const vertex = index => ({ index, p: positions.slice(index * 3, index * 3 + 3), c: colors.slice(index * 3, index * 3 + 3), uv: uvs?.slice(index * 2, index * 2 + 2) });
  function intersection(rawA, rawB, level) {
    let a = rawA, b = rawB;
    if (a.rootA && (b === a.rootA || b === a.rootB)) {
      a = b === a.rootA ? a.rootB : a.rootA;
    } else if (b.rootA && (a === b.rootA || a === b.rootB)) {
      b = a === b.rootA ? b.rootB : b.rootA;
    } else if (a.rootA && b.rootA && a.edgeKey === b.edgeKey) {
      a = a.rootA;
      b = a.rootB;
    }
    if (a.p[1] > b.p[1]) [a, b] = [b, a];
    const t = (level - a.p[1]) / (b.p[1] - a.p[1]);
    if (t < 1e-10) return a;
    if (t > 1 - 1e-10) return b;
    const edgeKey = (a.index !== undefined && b.index !== undefined)
      ? `${Math.min(a.index, b.index)}:${Math.max(a.index, b.index)}`
      : null;
    return {
      rootA: a.index !== undefined ? a : a.rootA,
      rootB: b.index !== undefined ? b : b.rootB,
      edgeKey,
      level,
      p: [THREE.MathUtils.lerp(a.p[0], b.p[0], t), level, THREE.MathUtils.lerp(a.p[2], b.p[2], t)],
      c: a.c.map((v, i) => THREE.MathUtils.lerp(v, b.c[i], t)),
      uv: a.uv?.map((v, i) => THREE.MathUtils.lerp(v, b.uv[i], t)),
    };
  }
  function clip(polygon, level, above) {
    const result = [];
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length], insideA = above ? a.p[1] >= level : a.p[1] <= level, insideB = above ? b.p[1] >= level : b.p[1] <= level;
      if (insideA) result.push(a);
      if (insideA !== insideB) result.push(intersection(a, b, level));
    }
    return result;
  }
  function indexOf(point) {
    if (point.index !== undefined) return point.index;
    const key = point.edgeKey
      ? `${point.edgeKey}@${point.level}`
      : point.p.map(value => value.toFixed(6)).join(',');
    if (cache.has(key)) return cache.get(key);
    const index = output.length / 3;
    output.push(point.p[0], coastHeight(point.p[1]), point.p[2]);
    colorOutput.push(...point.c);
    if (uvOutput) uvOutput.push(...point.uv);
    cache.set(key, index);
    return index;
  }
  for (let face = 0; face < indices.length; face += 3) {
    const a = indices[face], b = indices[face + 1], c = indices[face + 2];
    const lo = Math.min(positions[a * 3 + 1], positions[b * 3 + 1], positions[c * 3 + 1]), hi = Math.max(positions[a * 3 + 1], positions[b * 3 + 1], positions[c * 3 + 1]);
    if (hi <= -.12) continue;
    if (lo >= .35) { faces.push(a, b, c); continue; }
    const triangle = [vertex(a), vertex(b), vertex(c)];
    for (const [bottom, top] of [[.35, Infinity], [.2, .35], [.05, .2], [-.12, .05]]) {
      if (hi < bottom || lo > top) continue;
      let polygon = clip(triangle, bottom, true);
      if (Number.isFinite(top)) polygon = clip(polygon, top, false);
      if (polygon.length < 3) continue;
      const first = indexOf(polygon[0]);
      for (let i = 1; i < polygon.length - 1; i++) {
        const next = indexOf(polygon[i]), last = indexOf(polygon[i + 1]);
        if (first !== next && next !== last && first !== last) faces.push(first, next, last);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(output, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colorOutput, 3));
  if (uvOutput) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvOutput, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

let seed = 72819;
function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
UNIT_BOX_GEO.userData.shared = true;
const UNIT_BEAM_GEOS = new Map();
function getUnitBeamGeo(segments) {
  let geo = UNIT_BEAM_GEOS.get(segments);
  if (!geo) {
    geo = new THREE.CylinderGeometry(1, 1, 1, segments);
    geo.userData.shared = true;
    UNIT_BEAM_GEOS.set(segments, geo);
  }
  return geo;
}
function mesh(parent, geometry, material, position = [0, 0, 0], scale) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  if (scale) object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}
function box(parent, size, position, material) { return mesh(parent, UNIT_BOX_GEO, material, position, size); }
function beam(parent, a, b, radius, material, segments = 7) {
  const direction = V(b).sub(V(a));
  const len = direction.length() || 1e-4;
  const object = mesh(parent, getUnitBeamGeo(segments), material, V(a).add(V(b)).multiplyScalar(.5).toArray(), [radius, len, radius]);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.divideScalar(len));
  return object;
}

// 零克隆直写高速几何合并器：彻底消除 consolidate() 与 foundationBatch 的 10 万+ 次 .toNonIndexed()/.clone()/Float64Array GC 风暴！
const _mergeNrmMat = new THREE.Matrix3();
function mergeEntriesDirect(entries, matSlab = null) {
  if (!entries.length) return null;
  const firstGeom = entries[0].geom;
  const attrNames = Object.keys(firstGeom.attributes);
  let totalVerts = 0;
  for (let i = 0; i < entries.length; i++) totalVerts += entries[i].count;
  if (totalVerts <= 0) return null;

  const outArrays = {};
  const itemSizes = {};
  const normalizedFlags = {};
  for (let a = 0; a < attrNames.length; a++) {
    const name = attrNames[a];
    const srcAttr = firstGeom.attributes[name];
    itemSizes[name] = srcAttr.itemSize;
    normalizedFlags[name] = srcAttr.normalized;
    outArrays[name] = new Float32Array(totalVerts * srcAttr.itemSize);
  }

  let vertOffset = 0;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const { geom, start, count } = entry;
    const me = matSlab || entry.me;
    const mo = matSlab ? entry.matOff : 0;
    const indexArr = geom.index ? geom.index.array : null;

    // 预提 4x4 矩阵元素与 3x3 法线逆转置矩阵（内联标量运算，零对象分配）
    const m0 = me[mo], m1 = me[mo + 1], m2 = me[mo + 2];
    const m4 = me[mo + 4], m5 = me[mo + 5], m6 = me[mo + 6];
    const m8 = me[mo + 8], m9 = me[mo + 9], m10 = me[mo + 10];
    const m12 = me[mo + 12], m13 = me[mo + 13], m14 = me[mo + 14];

    const hasNormal = !!outArrays.normal && !!geom.attributes.normal;
    let n0 = 1, n1 = 0, n2 = 0, n3 = 0, n4 = 1, n5 = 0, n6 = 0, n7 = 0, n8 = 1;
    if (hasNormal) {
      const a00 = m0, a01 = m4, a02 = m8;
      const a10 = m1, a11 = m5, a12 = m9;
      const a20 = m2, a21 = m6, a22 = m10;
      const c00 = a11 * a22 - a12 * a21;
      const c01 = a12 * a20 - a10 * a22;
      const c02 = a10 * a21 - a11 * a20;
      const det = a00 * c00 + a01 * c01 + a02 * c02;
      if (det > 1e-12 || det < -1e-12) {
        const invD = 1 / det;
        n0 = c00 * invD;
        n3 = c01 * invD;
        n6 = c02 * invD;
        n1 = (a02 * a21 - a01 * a22) * invD;
        n4 = (a00 * a22 - a02 * a20) * invD;
        n7 = (a01 * a20 - a00 * a21) * invD;
        n2 = (a01 * a12 - a02 * a11) * invD;
        n5 = (a02 * a10 - a00 * a12) * invD;
        n8 = (a00 * a11 - a01 * a10) * invD;
      } else {
        _mergeNrmMat.set(a00, a01, a02, a10, a11, a12, a20, a21, a22);
        const ne = _mergeNrmMat.elements;
        n0 = ne[0]; n1 = ne[1]; n2 = ne[2]; n3 = ne[3]; n4 = ne[4]; n5 = ne[5]; n6 = ne[6]; n7 = ne[7]; n8 = ne[8];
      }
    }

    const srcPos = geom.attributes.position.array;
    const dstPos = outArrays.position;
    if (indexArr) {
      let di = vertOffset * 3;
      for (let k = 0; k < count; k++, di += 3) {
        const si = indexArr[start + k] * 3;
        const x = srcPos[si], y = srcPos[si + 1], z = srcPos[si + 2];
        dstPos[di] = m0 * x + m4 * y + m8 * z + m12;
        dstPos[di + 1] = m1 * x + m5 * y + m9 * z + m13;
        dstPos[di + 2] = m2 * x + m6 * y + m10 * z + m14;
      }
    } else {
      let si = start * 3;
      let di = vertOffset * 3;
      for (let k = 0; k < count; k++, si += 3, di += 3) {
        const x = srcPos[si], y = srcPos[si + 1], z = srcPos[si + 2];
        dstPos[di] = m0 * x + m4 * y + m8 * z + m12;
        dstPos[di + 1] = m1 * x + m5 * y + m9 * z + m13;
        dstPos[di + 2] = m2 * x + m6 * y + m10 * z + m14;
      }
    }

    if (hasNormal) {
      const srcNrm = geom.attributes.normal.array;
      const dstNrm = outArrays.normal;
      if (indexArr) {
        let di = vertOffset * 3;
        for (let k = 0; k < count; k++, di += 3) {
          const si = indexArr[start + k] * 3;
          const x = srcNrm[si], y = srcNrm[si + 1], z = srcNrm[si + 2];
          const nx = n0 * x + n3 * y + n6 * z;
          const ny = n1 * x + n4 * y + n7 * z;
          const nz = n2 * x + n5 * y + n8 * z;
          const lenSq = nx * nx + ny * ny + nz * nz;
          const invL = lenSq > 1e-24 ? (1 / Math.sqrt(lenSq)) : 1;
          dstNrm[di] = nx * invL;
          dstNrm[di + 1] = ny * invL;
          dstNrm[di + 2] = nz * invL;
        }
      } else {
        let si = start * 3;
        let di = vertOffset * 3;
        for (let k = 0; k < count; k++, si += 3, di += 3) {
          const x = srcNrm[si], y = srcNrm[si + 1], z = srcNrm[si + 2];
          const nx = n0 * x + n3 * y + n6 * z;
          const ny = n1 * x + n4 * y + n7 * z;
          const nz = n2 * x + n5 * y + n8 * z;
          const lenSq = nx * nx + ny * ny + nz * nz;
          const invL = lenSq > 1e-24 ? (1 / Math.sqrt(lenSq)) : 1;
          dstNrm[di] = nx * invL;
          dstNrm[di + 1] = ny * invL;
          dstNrm[di + 2] = nz * invL;
        }
      }
    }

    for (let a = 0; a < attrNames.length; a++) {
      const name = attrNames[a];
      if (name === 'position' || name === 'normal') continue;
      const srcAttr = geom.attributes[name];
      if (!srcAttr) continue;
      const srcArr = srcAttr.array;
      const dstArr = outArrays[name];
      const sz = itemSizes[name];
      if (indexArr) {
        if (sz === 2) {
          let di = vertOffset * 2;
          for (let k = 0; k < count; k++, di += 2) {
            const si = indexArr[start + k] * 2;
            dstArr[di] = srcArr[si];
            dstArr[di + 1] = srcArr[si + 1];
          }
        } else if (sz === 3) {
          let di = vertOffset * 3;
          for (let k = 0; k < count; k++, di += 3) {
            const si = indexArr[start + k] * 3;
            dstArr[di] = srcArr[si];
            dstArr[di + 1] = srcArr[si + 1];
            dstArr[di + 2] = srcArr[si + 2];
          }
        } else {
          let di = vertOffset * sz;
          for (let k = 0; k < count; k++, di += sz) {
            const si = indexArr[start + k] * sz;
            for (let c = 0; c < sz; c++) dstArr[di + c] = srcArr[si + c];
          }
        }
      } else {
        dstArr.set(srcArr.subarray(start * sz, (start + count) * sz), vertOffset * sz);
      }
    }

    vertOffset += count;
  }

  const out = new THREE.BufferGeometry();
  for (let a = 0; a < attrNames.length; a++) {
    const name = attrNames[a];
    out.setAttribute(name, new THREE.BufferAttribute(outArrays[name], itemSizes[name], normalizedFlags[name]));
  }
  return out;
}

function consolidate(parent, excluded = new Set()) {
  parent.updateWorldMatrix(true, true);
  const inverse = parent.matrixWorld.clone().invert();
  const groups = new Map();
  const originals = [];
  const transform = new THREE.Matrix4();

  // 共享动态扩容矩阵池（消除 10 万+ 次小 Float64Array 堆分配与 GC 风暴！）
  let matSlab = new Float32Array(4096 * 16);
  let matCursor = 0;
  const allocMat = elems => {
    if (matCursor + 16 > matSlab.length) {
      const next = new Float32Array(matSlab.length * 2);
      next.set(matSlab);
      matSlab = next;
    }
    const off = matCursor;
    matSlab.set(elems, off);
    matCursor += 16;
    return off;
  };

  const pushEntry = (mat, geom, attrKey, matOff, start, count) => {
    if (!mat || count <= 0) return;
    const key = mat.uuid + ':' + attrKey;
    let bucket = groups.get(key);
    if (!bucket) {
      bucket = { material: mat, entries: [] };
      groups.set(key, bucket);
    }
    bucket.entries.push({ geom, matOff, start, count });
  };

  const visit = object => {
    if (object !== parent) {
      if (excluded.has(object) || object.userData?.sceneMergedLine || object.userData?.noConsolidate || object.userData?.keepEmpty) return;
      if (object.isMesh && !object.isInstancedMesh) {
        const geom = object.geometry;
        if (geom && geom.attributes?.position) {
          const totalCount = geom.index ? geom.index.count : geom.attributes.position.count;
          if (totalCount > 0) {
            transform.copy(inverse).multiply(object.matrixWorld);
            const matOff = allocMat(transform.elements);
            let attrKey = geom.userData?._attrKey;
            if (!attrKey) {
              attrKey = Object.keys(geom.attributes).sort().join(',');
              if (geom.userData) geom.userData._attrKey = attrKey;
            }
            if (Array.isArray(object.material)) {
              if (geom.groups && geom.groups.length > 0) {
                for (let g = 0; g < geom.groups.length; g++) {
                  const grp = geom.groups[g];
                  const mat = object.material[grp.materialIndex] ?? object.material[0];
                  const end = Math.min(totalCount, grp.start + grp.count);
                  const cnt = end - grp.start;
                  if (mat && cnt > 0) pushEntry(mat, geom, attrKey, matOff, grp.start, cnt);
                }
              } else if (object.material[0]) {
                pushEntry(object.material[0], geom, attrKey, matOff, 0, totalCount);
              }
            } else {
              pushEntry(object.material, geom, attrKey, matOff, 0, totalCount);
            }
          }
        }
        originals.push(object);
      } else if (object.isLine) {
        originals.push(object);
      }
    }
    const kids = object.children;
    for (let i = 0; i < kids.length; i++) visit(kids[i]);
  };
  visit(parent);
  // 按父节点批量 O(N) 移除，彻底消除万级网格 removeFromParent() 的 O(N²) 数组搬移！
  if (originals.length > 0) {
    const byParent = new Map();
    for (let i = 0; i < originals.length; i++) {
      const o = originals[i];
      const p = o.parent;
      if (!p) continue;
      let set = byParent.get(p);
      if (!set) { set = new Set(); byParent.set(p, set); }
      set.add(o);
      o.parent = null;
    }
    for (const [p, set] of byParent.entries()) {
      const ch = p.children;
      let w = 0;
      for (let r = 0; r < ch.length; r++) {
        if (!set.has(ch[r])) ch[w++] = ch[r];
      }
      ch.length = w;
    }
  }
  // 自底向上裁剪合并后遗留的 1.9 万+ 空建筑/人物骨架 Group，彻底根除每帧 scene.updateMatrixWorld() 19.5ms×2 = 39ms 空转瓶颈！
  const RE_PRUNE_PREFAB = /^(song-(multistory-shop|grand-tower|rampart-tower|town-squire|courtyard-house|hall|gable|eave|pavilion|shop|inn|house|manor|tower|gatehouse|bridge|wharf|villager|scholar|rafter|farmer|merchant|guard|official|lady|monk|porter|laborer|child)|walking-villager|courtyard-|pagoda-)/i;
  const pruneEmptyGroups = (node, depth) => {
    const ch = node.children;
    for (let i = ch.length - 1; i >= 0; i--) {
      const child = ch[i];
      if (excluded.has(child)) continue;
      if (child.isGroup && !child.isMesh && !child.isLight && !child.isCamera) {
        pruneEmptyGroups(child, depth + 1);
        if (child.children.length === 0 && !child.userData?.keepEmpty && !child.userData?.kiteReel && (depth >= 1 || !child.name || RE_PRUNE_PREFAB.test(child.name))) {
          child.parent = null;
          ch.splice(i, 1);
        }
      }
    }
  };
  pruneEmptyGroups(parent, 0);

  for (const { material, entries } of groups.values()) {
    const CHUNK_SIZE = 520;
    const splitSpatial = entries.length >= 2;
    const tileMap = new Map();
    if (splitSpatial) {
      for (let ei = 0; ei < entries.length; ei++) {
        const e = entries[ei];
        const posAttr = e.geom.attributes.position;
        if (!e.geom.boundingBox) e.geom.computeBoundingBox();
        const bb = e.geom.boundingBox;
        let cx = 0, cy = 0, cz = 0;
        if (bb) {
          cx = (bb.min.x + bb.max.x) * 0.5;
          cy = (bb.min.y + bb.max.y) * 0.5;
          cz = (bb.min.z + bb.max.z) * 0.5;
        } else if (posAttr && posAttr.count > 0) {
          cx = posAttr.getX(0); cy = posAttr.getY(0); cz = posAttr.getZ(0);
        }
        const mo = e.matOff;
        const wx = matSlab[mo] * cx + matSlab[mo + 4] * cy + matSlab[mo + 8] * cz + matSlab[mo + 12];
        const wz = matSlab[mo + 2] * cx + matSlab[mo + 6] * cy + matSlab[mo + 10] * cz + matSlab[mo + 14];
        const key = `${Math.floor(wx / CHUNK_SIZE)},${Math.floor(wz / CHUNK_SIZE)}`;
        let list = tileMap.get(key);
        if (!list) { list = []; tileMap.set(key, list); }
        list.push(e);
      }
    } else {
      tileMap.set('0', entries);
    }
    for (const tileEntries of tileMap.values()) {
      const geometry = mergeEntriesDirect(tileEntries, matSlab);
      if (!geometry) throw new Error('景物几何合并失败');
      geometry.computeBoundingSphere();
      const merged = mesh(parent, geometry, material);
      merged.name = 'long-scroll-static-chunk';
      merged.frustumCulled = true;
      merged.updateMatrix();
      merged.matrixAutoUpdate = false;
      if (material.transparent || material.userData?.noCastShadow) {
        merged.castShadow = false;
        if (material.transparent) merged.receiveShadow = false;
      }
    }
  }
}

function mineralTexture() {
  const size = 512, data = new Uint8Array(size * size * 4), noise = new ImprovedNoise();
  const blend = t => t * t * t * (t * (t * 6 - 15) + 10);
  function pigmentNoise(u, v, frequency, layer) {
    const x = u * frequency + 19.7, y = v * frequency + 43.1, z = layer * 11.39;
    const a = noise.noise(x, y, z), b = noise.noise(x - frequency, y, z), c = noise.noise(x, y - frequency, z), d = noise.noise(x - frequency, y - frequency, z);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, blend(u)), THREE.MathUtils.lerp(c, d, blend(u)), blend(v));
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / (size - 1), v = y / (size - 1), cloud = pigmentNoise(u, v, 3.1, 1), crystal = pigmentNoise(u, v, 8.9, 2), flecks = pigmentNoise(u, v, 27.4, 3), grain = pigmentNoise(u, v, 87.1, 4);
    const pigment = THREE.MathUtils.clamp(.92 + cloud * .08 + crystal * .065 + flecks * .04 + grain * .03, .78, 1), i = (y * size + x) * 4;
    data[i] = pigment * 253;
    data[i + 1] = pigment * 255;
    data[i + 2] = pigment * 246;
    data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  texture.anisotropy = 8;
  return texture;
}

function massSeed(index, salt) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// 北宋青绿山水连续地形构建器（矾头主脊 + 折带岩脉 + 凹曲山脚坡积裙 + 闭合水下岸坡）
function terrain(parent, {
  x, z, rx, rz, height, peaks, channel = false, streamChannel = false, alpineFalls = null, mainPeak = false, pale = false, terraces = [], isPlain = false, seedIndex = 0, palette,
}, mats, colliders, detail = true) {
  const divisions = detail ? 88 : 50, positions = [], colors = [], uvs = [], indices = [];
  const phase = massSeed(seedIndex + Math.round(x * .13), 7) * TAU;
  const components = peaks || mountainSubPeaks(seedIndex + Math.round(x * .07) + Math.round(z * .05), { pale, channel, mainPeak });
  const sample = (u, v) => sampleSongMountain(u, v, { components, height, phase, rx, rz, worldX: x, worldZ: z, terraces });

  const channelRows = new Map(), channelPoints = [];
  let tarnSpec = null;
  if (channel || streamChannel) {
    let previous = height;
    const startFrac = channel ? .38 : .40;
    const jStart = Math.ceil(divisions * startFrac);
    for (let j = jStart; j <= divisions; j++) {
      const v = j / divisions * 2 - 1, t = (v - (startFrac * 2 - 1)) / (2 - startFrac * 2);
      const u = channel ? (-.16 + .042 * Math.sin(t * 4.4)) : (.33 + .024 * Math.sin(t * 3.6));
      let floor = sample(u, v).y;
      for (let i = 0; i <= divisions; i++) {
        const column = i / divisions * 2 - 1;
        if (Math.abs(column - u) < .075) floor = Math.min(floor, sample(column, v).y);
      }
      // 三叠飞泉阶梯：急跌段与短潭交替，全程保持严格单调下降
      const tierMod = .15 + .22 * Math.pow(.5 + .5 * Math.cos(t * Math.PI * 3.2), 2);
      const y = Math.max(-.135, Math.min(previous - tierMod, floor - .45));
      previous = y;
      channelRows.set(j, { u, y });
      channelPoints.push([x + u * rx, y + .135, z + v * rz]);
    }
    const headRow = channelRows.get(jStart);
    const vStart = jStart / divisions * 2 - 1;
    if (headRow) {
      tarnSpec = {
        u: headRow.u,
        v: vStart - .135,
        rU: .125,
        rV: .11,
        lakeY: headRow.y + .135,
        spillU: headRow.u,
        spillV: vStart - .014,
        dirV: 1,
      };
    }
  } else if (alpineFalls) {
    const { u: u0, v: v0, rU = .13, rV = .11, dirV = 1 } = alpineFalls;
    const spillV = v0 + dirV * rV * .90;
    const jSpill = THREE.MathUtils.clamp(Math.round(((spillV + 1) * .5) * divisions), 8, divisions - 8);
    const rawLake = Math.min(sample(u0, v0).y * .86, sample(u0, spillV).y - 1.2);
    const lakeFloor = THREE.MathUtils.clamp(rawLake, 42, height * .62);
    let previous = lakeFloor;
    const jEnd = dirV > 0 ? divisions : 0;
    const spanJ = Math.max(1, Math.abs(jEnd - jSpill));
    for (let j = jSpill; dirV > 0 ? j <= divisions : j >= 0; j += dirV) {
      const v = j / divisions * 2 - 1;
      const t = Math.abs(j - jSpill) / spanJ;
      const u = u0 + .038 * Math.sin(t * 4.1);
      let floor = sample(u, v).y;
      for (let i = 0; i <= divisions; i++) {
        const column = i / divisions * 2 - 1;
        if (Math.abs(column - u) < .075) floor = Math.min(floor, sample(column, v).y);
      }
      const tierMod = .22 + .36 * Math.pow(.5 + .5 * Math.cos(t * Math.PI * 3.4), 2);
      const y = Math.max(-.135, Math.min(previous - tierMod, floor - .55));
      previous = y;
      channelRows.set(j, { u, y });
      channelPoints.push([x + u * rx, y + .135, z + v * rz]);
    }
    tarnSpec = {
      u: u0,
      v: v0,
      rU,
      rV,
      lakeY: lakeFloor + .135,
      spillU: u0,
      spillV,
      dirV,
    };
  }

  const paletteColors = palette ?? {
    warm: new THREE.Color(0xb69964),
    green: new THREE.Color(0x6d935f),
    jade: new THREE.Color(0x479678),
    blue: new THREE.Color(0x287898),
    deep: new THREE.Color(0x1b4e78),
  };

  // 预地形整平压印（Cut-and-Fill Terraforming Stamps）：对落在山体包络内的非悬空山寺/道宫自动切削平缓台基，根除斜坡埋墙与 80° 陡阶
  const sanctuaryBenches = [];
  if (!isPlain) {
    const allSanctuarySpecs = [...MOUNTAIN_TEMPLE_SPECS, ...MOUNTAIN_ABBEY_SPECS];
    for (let sIdx = 0; sIdx < allSanctuarySpecs.length; sIdx++) {
      const sp = allSanctuarySpecs[sIdx];
      if (sp.hanging) continue;
      const su = (sp.x - x) / rx;
      const sv = (sp.z - z) / rz;
      if (Math.abs(su) > 0.90 || Math.abs(sv) > 0.90) continue;
      const cInfo = sample(su, sv);
      if (cInfo.y < 6.2) continue;
      sanctuaryBenches.push({
        x: sp.x,
        z: sp.z,
        cosY: Math.cos(sp.yaw || 0),
        sinY: Math.sin(sp.yaw || 0),
        benchY: cInfo.y,
      });
    }
  }

  for (let j = 0; j <= divisions; j++) {
    for (let i = 0; i <= divisions; i++) {
      const u = i / divisions * 2 - 1, v = j / divisions * 2 - 1, info = sample(u, v);
      let y = info.y;
      const channelRow = channelRows.get(j);
      if (channelRow) {
        const separation = Math.abs(u - channelRow.u);
        const weight = 1 - THREE.MathUtils.smoothstep(separation, .058, .125);
        y = THREE.MathUtils.lerp(y, Math.min(y, channelRow.y), weight);
      } else if (tarnSpec) {
        const edgeSafe = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(u), Math.abs(v)), .62, .78);
        if (edgeSafe > .01) {
          const d = Math.hypot((u - tarnSpec.u) / tarnSpec.rU, (v - tarnSpec.v) / tarnSpec.rV);
          const lakeRaw = tarnSpec.lakeY - .135;
          const upstreamProgress = (v - tarnSpec.v) * tarnSpec.dirV;
          if (d < 1.0) {
            // 高山冰斗蓄水湖盆：碗状深潭低于湖面 2.8~3.6m，承接三面来水
            const bowlY = lakeRaw - 3.1 * (1 - d * d) - .45;
            y = THREE.MathUtils.lerp(y, Math.min(y, bowlY), edgeSafe);
          } else if (d <= 1.88 && upstreamProgress < tarnSpec.rV * .52) {
            // 三面高耸集水环峰（唯独向出水溢流口敞开），塑造严密水文地貌合理性
            const rimArc = Math.sin(((d - 1.0) / .88) * Math.PI);
            const cragLift = (alpineFalls ? 24.0 : 16.5) * rimArc * edgeSafe;
            y = Math.max(y, lakeRaw + cragLift);
          }
        }
      }
      if (sanctuaryBenches.length > 0 && (!channelRow || Math.abs(u - channelRow.u) > 0.14)) {
        const wx = x + u * rx;
        const wz = z + v * rz;
        const edgeSafe = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(u), Math.abs(v)), 0.72, 0.90);
        if (edgeSafe > 0.01) {
          for (let bIdx = 0; bIdx < sanctuaryBenches.length; bIdx++) {
            const b = sanctuaryBenches[bIdx];
            const dx = wx - b.x;
            const dz = wz - b.z;
            if (Math.abs(dx) > 68 || Math.abs(dz) > 78) continue;
            const lx = dx * b.cosY - dz * b.sinY;
            const lz = dx * b.sinY + dz * b.cosY;
            const dNorm = Math.hypot(lx / 28.0, lz / 38.0);
            if (dNorm < 1.92) {
              const wBench = (1 - THREE.MathUtils.smoothstep(dNorm, 0.88, 1.92)) * edgeSafe;
              const targetY = Math.max(2.2, b.benchY - THREE.MathUtils.clamp(lz, -18, 36) * 0.048);
              y = THREE.MathUtils.lerp(y, targetY, wBench * 0.96);
            }
          }
        }
      }
      // 消除近水面极小概率水平三角面退化，确保岸坡严格连续入水
      const rawY = y - .135 + (y < .45 ? (u * .00023 + v * .00019) : 0);

      let color;
      if (isPlain) {
        const t = THREE.MathUtils.clamp(y / Math.max(12, height), 0, 1);
        const ochre = new THREE.Color(0xa89463), grass = new THREE.Color(0x6b8c58), deepGrass = new THREE.Color(0x496d49);
        color = ochre.lerp(grass, THREE.MathUtils.smoothstep(t, .04, .45)).lerp(deepGrass, THREE.MathUtils.smoothstep(t, .45, .95) * .65);
      } else {
        const stratum = info.local + .055 * Math.sin(u * 14 + v * 7.5 + phase) + .02 * Math.sin(v * 26);
        color = paletteColors.warm.clone().lerp(paletteColors.green, THREE.MathUtils.smoothstep(stratum, .10, .38));
        color.lerp(paletteColors.jade, THREE.MathUtils.smoothstep(stratum, .30, .60) * .84);
        color.lerp(paletteColors.blue, THREE.MathUtils.smoothstep(stratum, .54, .78) * .86);
        const ridgeCrown = THREE.MathUtils.smoothstep(stratum, .68, .92) * (.55 + .45 * info.ridge);
        color.lerp(paletteColors.deep, ridgeCrown * .62);
        const sunShade = .96 + .04 * Math.sin(info.side * 6 + v * 3);
        color.multiplyScalar(sunShade);
      }
      positions.push(x + u * rx, rawY, z + v * rz);
      colors.push(color.r, color.g, color.b);
      uvs.push(u * rx / 24, v * rz / 24);
    }
  }
  for (let j = 0; j < divisions; j++) for (let i = 0; i < divisions; i++) {
    const a = j * (divisions + 1) + i, b = a + divisions + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geometry = coastGeometry(positions, colors, indices, uvs);
  const surfaceMesh = mesh(parent, geometry, isPlain ? mats.earth : mats.mountain);
  surfaceMesh.name = isPlain ? 'continuous-plain-coast' : 'continuous-mountain-coast';

  function surfaceHeight(u, v) {
    if (Math.abs(u) > 1 || Math.abs(v) > 1) return coastHeight(-.135);
    const gx = (u + 1) * .5 * divisions, gz = (v + 1) * .5 * divisions;
    const ix = Math.min(divisions - 1, Math.floor(gx)), iz = Math.min(divisions - 1, Math.floor(gz));
    const fx = gx - ix, fz = gz - iz;
    const a = (iz * (divisions + 1) + ix) * 3, down = a + (divisions + 1) * 3;
    const h00 = positions[a + 1], h10 = positions[a + 4], h01 = positions[down + 1], h11 = positions[down + 4];
    return coastHeight(fx + fz <= 1 ? h00 + fx * (h10 - h00) + fz * (h01 - h00) : h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11));
  }
  const highest = positions.reduce((peak, value, i) => (i % 3 === 1 ? Math.max(peak, value) : peak), 0);
  const heightAt = (px, pz) => surfaceHeight((px - x) / rx, (pz - z) / rz);

  if (channel || streamChannel || alpineFalls) {
    const source = channelPoints.map(point => [point[0], point[2]]);
    channelPoints.length = 0;
    for (let index = 0; index < source.length; index++) {
      const point = source[index], ground = heightAt(...point);
      if (ground <= -.2) {
        if (index === 0) throw new Error('瀑布源头必须高于江面');
        const previous = source[index - 1];
        let lo = 0, hi = 1;
        for (let step = 0; step < 24; step++) {
          const t = (lo + hi) / 2, px = THREE.MathUtils.lerp(previous[0], point[0], t), pz = THREE.MathUtils.lerp(previous[1], point[1], t);
          if (heightAt(px, pz) > -.2) lo = t; else hi = t;
        }
        channelPoints.push([THREE.MathUtils.lerp(previous[0], point[0], hi), .035, THREE.MathUtils.lerp(previous[1], point[1], hi)]);
        break;
      }
      channelPoints.push([point[0], ground + .2, point[1]]);
    }
  }
  colliders.push({ type: 'heightfield', min: [x - rx, -16, z - rz], max: [x + rx, highest + 1, z + rz], heightAt });
  return {
    mesh: surfaceMesh,
    heightAt,
    components: isPlain ? null : components,
    x, z, rx, rz,
    min: [x - rx, -16, z - rz],
    max: [x + rx, highest + 1, z + rz],
    channelPoints,
    tarnSpec,
  };
}

function island(parent, x, z, rx, rz, mats, colliders, peakRelief = 0) {
  const positions = [], colors = [], indices = [], divisions = 58, sx = rx * 1.22, sz = rz * 1.22;
  const isVillageCore =
    (x === -390 && z === -50) ||
    (x === -260 && z === -45) ||
    (x === 92 && z === -60) ||
    (x === 560 && z === 180) ||
    (x === 1760 && z === 140) ||
    (x === -1430 && z === 280) ||
    (x === -1730 && z === 410) ||
    (x === 1490 && z === 300) ||
    (x === 2700 && z === 400);
  const autoRelief = peakRelief > 0 ? peakRelief : (isVillageCore ? 0 : Math.min(5.2, Math.max(1.85, rx * .038)));
  for (let j = 0; j <= divisions; j++) for (let i = 0; i <= divisions; i++) {
    const u = (i / divisions * 2 - 1) * 1.22, v = (j / divisions * 2 - 1) * 1.22, a = Math.atan2(v, u);
    const lobe = autoRelief > 0
      ? (1 + .095 * Math.sin(a * 3 + x * .017) + .045 * Math.sin(a * 7 + z * .013))
      : (1 + .08 * Math.sin(a * 3 + x * .017) + .04 * Math.sin(a * 7 + z * .013));
    const radius = Math.hypot(u, v) / lobe;
    const knoll = autoRelief > 0
      ? autoRelief * Math.pow(Math.max(0, 1 - Math.hypot(u * 1.20 - .14 * Math.sin(x * .01), v * 1.20 + .10 * Math.cos(z * .01))), 1.65) +
        autoRelief * .46 * Math.pow(Math.max(0, 1 - Math.hypot(u * 1.42 + .28, v * 1.42 - .20)), 1.85) +
        .52 * Math.sin(u * 3.1 - v * 2.4 + x * .011) * Math.max(0, 1 - radius)
      : (.34 * Math.sin(u * 2.1 + x * .013) + .24 * Math.cos(v * 1.9 - z * .011)) * Math.max(0, 1 - radius);
    const gentleWave = .20 * Math.sin(u * 4.8 + x * .019) * Math.cos(v * 4.1 + z * .017);
    const plateau = (autoRelief > 0 ? 1.88 : 1.78) + knoll + (isVillageCore ? gentleWave * .28 : gentleWave);
    let y = THREE.MathUtils.lerp(plateau, -.32, THREE.MathUtils.smoothstep(radius, .62, autoRelief > 0 ? 1.03 : 1)) + (radius > .58 ? (u * .0023 + v * .0017) : 0);
    if (x === 560 && z === 180) {
      const wx = x + u * rx, wz = z + v * rz;
      const millBay = 1 - THREE.MathUtils.smoothstep(Math.hypot((wx - 607) / 13.5, (wz - 151) / 10.5), .35, 1);
      y = THREE.MathUtils.lerp(y, -.28, millBay);
    }
    const broad = .5 + .27 * Math.sin((x + u * rx) * .049 + (z + v * rz) * .032) + .23 * Math.cos((x + u * rx) * .021 - (z + v * rz) * .068);
    const small = .5 + .5 * Math.sin((x + u * rx) * .23 + Math.sin((z + v * rz) * .17) * 1.4);
    const color = new THREE.Color(0x648659).lerp(new THREE.Color(0x9a9364), THREE.MathUtils.smoothstep(broad, .25, .8) * .32 + small * .08);
    if (knoll > 1.0) color.lerp(new THREE.Color(0x43826d), Math.min(.55, knoll / 16));
    color.lerp(new THREE.Color(0xb1a480), THREE.MathUtils.smoothstep(radius, .64, 1.03) * .80);
    positions.push(x + u * rx, y, z + v * rz);
    colors.push(color.r, color.g, color.b);
  }
  for (let j = 0; j < divisions; j++) for (let i = 0; i < divisions; i++) {
    const a = j * (divisions + 1) + i, b = a + divisions + 1;
    indices.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const geometry = coastGeometry(positions, colors, indices), surfaceMesh = mesh(parent, geometry, mats.earth);
  surfaceMesh.name = 'continuous-island-coast';
  const heightAt = (px, pz) => {
    const u = (px - x) / sx, v = (pz - z) / sz;
    if (Math.abs(u) > 1 || Math.abs(v) > 1) return coastHeight(-.32);
    const gx = (u + 1) * .5 * divisions, gz = (v + 1) * .5 * divisions, ix = Math.min(divisions - 1, Math.floor(gx)), iz = Math.min(divisions - 1, Math.floor(gz)), fx = gx - ix, fz = gz - iz;
    const a = (iz * (divisions + 1) + ix) * 3, b = a + (divisions + 1) * 3, h00 = positions[a + 1], h10 = positions[a + 4], h01 = positions[b + 1], h11 = positions[b + 4];
    return coastHeight(fx + fz <= 1 ? h00 + fx * (h10 - h00) + fz * (h01 - h00) : h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11));
  };
  const surface = { mesh: surfaceMesh, x, z, rx, rz, min: [x - sx, -16, z - sz], max: [x + sx, 3.2 + Math.max(peakRelief, autoRelief * 1.45), z + sz], heightAt };
  colliders.push({ type: 'heightfield', min: surface.min, max: surface.max, heightAt });
  return surface;
}

// 北宋《营造法式》高精度曲面屋顶构建器：
// - 大型殿阁门楼（width >= 5.5 && depth >= 3.8）：九脊歇山反宇飞檐 + 鸱吻走兽 + 深退暗木雕花山花悬鱼（彻底告别平直大黄三角山墙！）
// - 中小廊庑民居：凹曲悬山飞檐 + 博风板悬鱼 + 鸱尾正脊
// - 乡野茅舍：厚披檐四阿/悬山茅草顶
function roof(parent, width, depth, height, position, mats, material = mats.roof, gableMaterial = null) {
  const resolvedMat = material ?? mats.roof;
  const isThatch = resolvedMat === mats.thatch || resolvedMat === mats.thatchDark;
  if (isThatch) {
    return buildAuthenticThatchRoof(parent, width, depth, height, position, mats, resolvedMat, { mesh, beam, box }, gableMaterial);
  }

  const km = getSongArchKitMaterials();
  const group = new THREE.Group();
  group.position.set(...position);
  parent.add(group);

  if (width >= 5.5 && depth >= 3.8) {
    const { tileGeom, trimGeom } = getCurvedXieshanRoofGeometries(width, depth, height);
    mesh(group, tileGeom, resolvedMat);
    mesh(group, trimGeom, km.cypressDark);
    return group;
  }

  const { tileGeom, trimGeom, gableGeom } = getCurvedXuanshanRoofGeometries(width, depth, height);
  mesh(group, tileGeom, resolvedMat);
  mesh(group, trimGeom, km.cypressDark);
  // 杜绝亮黄匾额材质误充山墙大三角，统一采用内退粉墙或深木山花面
  const gableHex = gableMaterial?.color?.getHex?.();
  const safeGableMat = (gableMaterial && gableHex !== 0xd8a83e && gableHex !== 0xd4a43b && gableHex !== 0xcfa243)
    ? gableMaterial
    : mats.wall;
  mesh(group, gableGeom, safeGableMat);
  return group;
}

function house(parent, x, z, size, mats, colliders, groundAt, angle = 0, foundationLimit = .5, variantSeed, options = {}) {
  const footprint = [[-2.3, -1.8], [2.3, -1.8], [2.3, 1.8], [-2.3, 1.8]].map(([u, v]) => [x + (u * Math.cos(angle) + v * Math.sin(angle)) * size, z + (-u * Math.sin(angle) + v * Math.cos(angle)) * size]);
  const ground = footprint.map(([px, pz]) => groundAt(px, pz));
  const gridDiv = foundationLimit > .5 ? 6 : 4;
  for (let row = 0; row <= gridDiv; row++) for (let column = 0; column <= gridDiv; column++) {
    const u = (column / gridDiv - .5) * 4.6 * size, v = (row / gridDiv - .5) * 3.6 * size;
    const px = x + u * Math.cos(angle) + v * Math.sin(angle), pz = z - u * Math.sin(angle) + v * Math.cos(angle);
    ground.push(groundAt(px, pz));
  }
  if (Math.min(...ground) < .52) throw new Error('房屋地基必须全部位于干燥岸面');
  if (groundAt.isNearWaterfall) {
    for (const [px, pz] of [...footprint, [x, z]]) {
      if (groundAt.isNearWaterfall(px, pz, 9.0)) throw new Error('房屋地基严禁侵占瀑布溪流河道');
    }
  }
  const isFixedWatermill = Math.hypot(x - 599, z - 167.5) < 2;
  if (!isFixedWatermill && !options.allowRoadOverlap && groundAt.collisionGuard?.obbOverlapsRoad(x, z, 2.55 * size, 2.05 * size, angle, 0.16)) {
    throw new Error('房屋地基严禁侵占道路');
  }
  // 10 种北宋城乡民居形制：其中 1/2/5/6/7/8 共 6 种为姿态各异的乡野茅草屋（占默认 60%，严禁配粉白墙与青灰石块台基！），0/3/4/9 为粉墙黛瓦及小楼瓦舍（占 40%）
  const variantHash = Math.abs(Math.sin(x * .093 + z * .071) * 43758.5453) % 1;
  const variant = variantSeed ?? Math.floor(variantHash * 10);
  const isThatchHouse = variant === 1 || variant === 2 || variant === 5 || variant === 6 || variant === 7 || variant === 8;
  const timberMat = mats.timber ?? mats.wood;
  const frameMat = isThatchHouse ? timberMat : mats.darkWood;
  const mudMat = mats.mudWall ?? mats.sand;
  const wattleMat = mats.wattleWall ?? mats.sand;

  // 茅草屋一律采用黄泥夯土矮垫基（绝不用青石条块高台基！），瓦舍士绅宅院方用青石台基
  const baseY = Math.max(...ground) + (isThatchHouse ? .09 : .16), bottom = Math.min(...ground) - .2;
  if (baseY - Math.min(...ground) > foundationLimit) throw new Error(`房屋地基高差超出限制 (${x}, ${z})`);
  const foundation = box(parent, [4.6 * size, baseY - bottom, 3.6 * size], [x, (baseY + bottom) / 2, z], isThatchHouse ? mudMat : mats.rock);
  foundation.rotation.y = angle;
  const group = new THREE.Group();
  group.position.set(x, baseY, z);
  group.rotation.y = angle;
  group.scale.setScalar(size);
  parent.add(group);
  let resolvedWallMat = mudMat;

  if (variant === 5) {
    // 形制 5：带偏厦柴草棚的农家茅草屋（夯土台垫 + 地栿枕木 + 版筑黄泥墙 + 直檐折脊茅草顶，右侧敞口原木单坡柴草披厦）
    const mainW = 3.16, mainH = 2.30, mainD = 3.10, mainX = -.52;
    resolvedWallMat = mudMat;
    box(group, [4.36, .22, 3.34], [0, .11, 0], mudMat);
    box(group, [mainW + .12, .12, mainD + .10], [mainX, .24, 0], mats.darkWood);
    box(group, [mainW + .08, .38, mainD + .06], [mainX, .44, 0], wattleMat);
    box(group, [mainW + .06, .08, mainD + .06], [mainX, 1.16, 0], timberMat);
    box(group, [mainW, mainH, mainD], [mainX, mainH / 2 + .12, 0], mudMat);
    box(group, [.78, 1.72, .07], [mainX - .15, .98, mainD / 2 + .03], timberMat);
    beam(group, [mainX - .66, 1.88, mainD / 2 + .06], [mainX + .36, 1.88, mainD / 2 + .06], .052, timberMat, 5);
    for (const px of [mainX - mainW / 2 + .16, mainX + mainW / 2 - .16]) for (const pz of [-1.38, 1.38]) {
      beam(group, [px, .2, pz], [px, mainH + .16, pz], .078, timberMat, 6);
    }
    box(group, [.68, .66, .05], [mainX + .88, 1.46, mainD / 2 + .04], mats.window);
    const shutter5 = box(group, [.72, .44, .04], [mainX + .88, 1.70, mainD / 2 + .20], mats.woodLight);
    shutter5.rotation.x = -.76;
    roof(group, 4.52, 4.62, 1.24, [mainX, mainH + .14, 0], mats, mats.thatch, mudMat);
    // 右侧偏厦柴棚（方正直檐单坡斜披茅草小顶，收在 4.6×3.6 台基内）
    for (const pz of [-1.24, 0, 1.24]) {
      beam(group, [1.96, .20, pz], [1.96, 1.56, pz], .068, timberMat, 6);
    }
    beam(group, [1.96, 1.54, -1.42], [1.96, 1.54, 1.42], .055, timberMat, 6);
    buildAuthenticThatchRoof(group, 1.66, 3.68, .46, [1.46, 1.52, 0], mats, mats.thatchDark ?? mats.thatch, { mesh, beam, box }, mudMat, { style: 'shed-side' });
    // 棚下劈柴垛与散束干草捆
    box(group, [.76, .62, 1.65], [1.46, .52, -.32], mats.wood);
    for (let sb = 0; sb < 3; sb++) {
      const bdl = mesh(group, new THREE.CylinderGeometry(.18, .22, .58, 7), sb % 2 ? mats.thatch : (mats.thatchDark ?? mats.thatch), [1.38 + (sb % 2) * .20, .48 + (sb === 2 ? .28 : 0), .82 + (sb - 1) * .24]);
      bdl.rotation.x = Math.PI * .5;
      bdl.rotation.z = (sb - 1) * .14;
    }
  } else if (variant === 8) {
    // 形制 8：敞廊竹阑茅草堂（夯土垫基 + 原木地栿 + 竹篾编壁抹泥墙 + 前檐退进敞廊竹阑干 + 悬山/歇山直檐茅草顶）
    const hallW = 4.08, hallH = 2.26, hallD = 2.48, hallZ = -.30;
    resolvedWallMat = wattleMat;
    box(group, [4.36, .22, 3.36], [0, .11, 0], mudMat);
    box(group, [hallW + .12, .12, hallD + .10], [0, .24, hallZ], mats.darkWood);
    box(group, [hallW + .08, .36, hallD + .06], [0, .42, hallZ], mudMat);
    box(group, [hallW + .06, .08, hallD + .06], [0, 1.16, hallZ], timberMat);
    box(group, [hallW, hallH, hallD], [0, hallH / 2 + .14, hallZ], wattleMat);
    box(group, [.84, 1.72, .07], [0, 1.0, hallZ + hallD / 2 + .03], timberMat);
    for (const wx of [-1.18, 1.18]) {
      box(group, [.68, .66, .05], [wx, 1.46, hallZ + hallD / 2 + .04], mats.window);
      const shutter8 = box(group, [.72, .44, .04], [wx, 1.70, hallZ + hallD / 2 + .20], mats.woodLight);
      shutter8.rotation.x = -.74;
    }
    // 前檐四根原木廊柱与竹木坐槛栏杆
    for (const vx of [-1.88, -.72, .72, 1.88]) {
      beam(group, [vx, .20, 1.46], [vx, hallH + .16, 1.46], .068, timberMat, 6);
    }
    beam(group, [-1.88, .72, 1.46], [-.72, .72, 1.46], .042, mats.woodLight, 6);
    beam(group, [.72, .72, 1.46], [1.88, .72, 1.46], .042, mats.woodLight, 6);
    roof(group, 5.88, 4.88, 1.30, [0, hallH + .14, -.02], mats, mats.thatch, wattleMat);
  } else {
    const wallHeight = variant === 3 ? 2.18 : variant === 7 ? 2.18 : isThatchHouse ? 2.28 : 2.45;
    const wallWidth = variant === 4 ? 3.45 : variant === 3 ? 4.42 : variant === 7 ? 3.86 : isThatchHouse ? 4.06 : 4.2;
    // 彻底杜绝茅草屋配粉白墙（variant === 6 采用山乡原木杉板壁，1/7 采用版筑黄泥墙，2 采用竹篾泥墙；仅瓦房 0/3/4/9 用粉墙）
    const wallMaterial = isThatchHouse
      ? ((variant === 1 || variant === 7) ? mudMat : variant === 6 ? timberMat : wattleMat)
      : mats.wall;
    resolvedWallMat = wallMaterial;
    const roofMaterial = (variant === 1 || variant === 6)
      ? mats.thatch
      : (variant === 2 || variant === 7)
        ? (mats.thatchDark ?? mats.thatch)
        : variant === 9
          ? mats.slate
          : mats.roof;

    if (isThatchHouse) {
      // 乡野茅舍：压实黄泥筑基垫坪 + 原木地栿枕木 + 夯土防潮墙脚 + 穿斗露木腰枋（严禁灰白石块垒基！）
      box(group, [wallWidth + .26, .20, 3.34], [0, .10, 0], mudMat);
      box(group, [wallWidth + .12, .12, 3.24], [0, .22, 0], mats.darkWood);
      box(group, [wallWidth + .08, .34, 3.20], [0, .40, 0], variant === 6 ? mudMat : wattleMat);
      box(group, [wallWidth + .06, .08, 3.22], [0, 1.18, 0], timberMat);
    } else {
      box(group, [wallWidth + .28, .42, 3.36], [0, .21, 0], mats.rock);
    }
    box(group, [wallWidth, wallHeight, 3.16], [0, wallHeight / 2 + .06, 0], wallMaterial);
    box(group, [.86, 1.80, .07], [0, .94, 1.61], frameMat);
    if (isThatchHouse) {
      // 原木粗过梁门楣
      beam(group, [-.58, 1.86, 1.64], [.58, 1.86, 1.64], .055, timberMat, 5);
    } else {
      // 瓦房/市宅精细正门（双扇门缝 + 门坎 + 门前青石踏阶 + 门楣门簪 + 铜铺首门钹）与后墙（-Z）木门格窗，彻底告别白板无门窗墙！
      box(group, [1.26, .16, .38], [0, .08, 1.82], mats.rock);
      box(group, [.98, .12, .14], [0, .14, 1.63], mats.rock);
      box(group, [1.04, .11, .13], [0, 1.88, 1.64], frameMat);
      box(group, [.03, 1.76, .09], [0, .94, 1.63], mats.darkWood);
      box(group, [.08, .08, .06], [-.13, 1.02, 1.65], mats.woodLight);
      box(group, [.08, .08, .06], [.13, 1.02, 1.65], mats.woodLight);
      // 檐下木构额枋与转角托木
      box(group, [wallWidth + .16, .12, .12], [0, wallHeight - .18, 1.62], mats.darkWood);
      box(group, [wallWidth + .16, .12, .12], [0, wallHeight - .18, -1.62], mats.darkWood);
      if (variant === 0 || variant === 3 || variant === 4 || variant === 8) {
        box(group, [1.24, .28, .08], [0, 2.16, 1.65], mats.darkWood);
        box(group, [1.06, .18, .10], [0, 2.16, 1.66], mats.woodLight);
      }
      // 后墙（-Z）对景木门与门楣
      box(group, [.82, 1.74, .07], [0, .91, -1.61], frameMat);
      box(group, [.96, .10, .12], [0, 1.82, -1.63], frameMat);
      box(group, [.03, 1.70, .09], [0, .91, -1.63], mats.darkWood);
    }
    for (const px of [-wallWidth / 2 + .20, wallWidth / 2 - .20]) for (const pz of [-1.40, 1.40]) {
      beam(group, [px, .18, pz], [px, wallHeight + .16, pz], isThatchHouse ? .078 : .09, frameMat, 6);
    }
    box(group, [wallWidth + .10, .11, 3.26], [0, wallHeight - .02, 0], frameMat);

    const windows = (variant === 1 || variant === 7) ? [-1.08] : variant === 3 ? [-1.32, 1.32] : variant === 4 ? [-.95, .95] : [-1.18, 1.18];
    for (const wx of windows) {
      box(group, [.72, .68, .04], [wx, wallHeight - .78, 1.62], mats.window);
      box(group, [.78, .05, .06], [wx, wallHeight - .78, 1.65], frameMat);
      box(group, [.05, .72, .06], [wx, wallHeight - .78, 1.65], frameMat);
      if (isThatchHouse) {
        // 宋代农舍上支式「支摘竹木窗扇」斜撑开启，生活质感极强
        const shutter = box(group, [.76, .46, .04], [wx, wallHeight - .52, 1.80], mats.woodLight);
        shutter.rotation.x = -.78;
      } else {
        // 瓦房后墙（-Z）同步开设十字花格木窗
        box(group, [.68, .64, .04], [wx, wallHeight - .78, -1.62], mats.window);
        box(group, [.74, .05, .06], [wx, wallHeight - .78, -1.65], frameMat);
        box(group, [.05, .68, .06], [wx, wallHeight - .78, -1.65], frameMat);
      }
    }

    // 乡野农舍生活细节：檐下柴垛、门前披草支蓬、陶瓮、灶台烟囱
    if (variant === 1 || variant === 7) {
      box(group, [.92, .56, .46], [1.18, .44, 1.68], mats.wood);
      beam(group, [.70, .16, 1.90], [.70, .82, 1.90], .035, timberMat, 5);
      beam(group, [1.66, .16, 1.90], [1.66, .82, 1.90], .035, timberMat, 5);
    }
    if (variant === 2) {
      // 门前斜支竹木单坡茅草小披檐
      buildAuthenticThatchRoof(group, 1.88, .92, .34, [0, 1.78, 1.94], mats, mats.thatch, { mesh, beam, box }, wattleMat, { style: 'shed-front' });
      for (const ax of [-.78, .78]) beam(group, [ax, .18, 2.22], [ax, 1.70, 2.22], .038, timberMat, 5);
    }
    if (variant === 6) {
      // 杉木板壁茅舍门畔双陶瓮
      mesh(group, new THREE.CylinderGeometry(.20, .16, .46, 7), timberMat, [1.05, .42, 1.72]);
      mesh(group, new THREE.CylinderGeometry(.16, .13, .36, 7), mudMat, [1.44, .36, 1.68]);
    }
    if (variant === 7) {
      // 农舍黄泥土灶烟囱 + 瓦片遮雨小帽（不用青石烟囱）
      box(group, [.48, 2.15, .48], [1.38, wallHeight + .78, -.55], mudMat);
      box(group, [.60, .10, .60], [1.38, wallHeight + 1.88, -.55], timberMat);
    } else if (variant === 9) {
      box(group, [.52, 2.25, .52], [1.38, wallHeight + .82, -.55], mats.rock);
      box(group, [.66, .14, .66], [1.38, wallHeight + 1.98, -.55], mats.slate);
    }

    if (variant === 3) {
      // 宋式重檐腰檐小楼：首层黛瓦挑出腰檐 + 二层微收粉墙 + 木构平坐美人靠栏杆 + 格扇高窗
      for (const side of [-1, 1]) {
        const skirt = box(group, [wallWidth + .78, .09, .62], [0, wallHeight + .06, side * 1.76], mats.roof);
        skirt.rotation.x = side * .24;
      }
      for (const sideX of [-1, 1]) {
        const sideSkirt = box(group, [.62, .09, 3.88], [sideX * (wallWidth / 2 + .22), wallHeight + .06, 0], mats.roof);
        sideSkirt.rotation.z = -sideX * .24;
      }
      const upperW = 4.02, upperH = 1.46, upperD = 2.86;
      box(group, [upperW, upperH, upperD], [0, wallHeight + upperH / 2, 0], wallMaterial);
      for (const px of [-upperW / 2 + .16, upperW / 2 - .16]) for (const pz of [-upperD / 2 + .12, upperD / 2 - .12]) {
        beam(group, [px, wallHeight, pz], [px, wallHeight + upperH + .08, pz], .075, mats.darkWood);
      }
      beam(group, [-upperW / 2 - .12, wallHeight + .52, 1.62], [upperW / 2 + .12, wallHeight + .52, 1.62], .045, mats.wood);
      for (const rx of [-1.8, -.9, 0, .9, 1.8]) {
        beam(group, [rx, wallHeight + .08, 1.62], [rx, wallHeight + .54, 1.62], .035, mats.darkWood);
      }
      for (const ux of [-1.05, 0, 1.05]) {
        box(group, [.68, .72, .05], [ux, wallHeight + .86, upperD / 2 + .03], mats.window);
        box(group, [.74, .05, .07], [ux, wallHeight + .86, upperD / 2 + .05], mats.darkWood);
      }
      roof(group, 5.75, 4.75, 1.26, [0, wallHeight + upperH, 0], mats);
    } else if (variant === 4) {
      for (const side of [-1, 1]) {
        box(group, [.18, .92, 3.32], [side * 2.04, .46, 0], mats.rock);
        box(group, [.42, 1.38, .42], [side * 2.04, .69, 1.56], mats.rock);
      }
      roof(group, 5.65, 4.75, 1.20, [0, wallHeight + .08, 0], mats);
    } else {
      const rWidth = isThatchHouse ? 5.65 : 5.6;
      const rDepth = isThatchHouse ? 4.72 : 4.6;
      const rHeight = variant === 7 ? 1.38 : isThatchHouse ? 1.28 : 1.32;
      roof(group, rWidth, rDepth, rHeight, [0, wallHeight + .06, 0], mats, roofMaterial, wallMaterial);
    }
  }

  // 大尺度、不规则自然围合农家院落系统（涵盖树枝荆笆篱、青竹编织篱、斑驳黄泥墙、乱石矮垣与折角漏窗雅院！）
  const isWatermillBuilding = Math.hypot(x - 599, z - 167.5) < 2;
  let courtyardFootprint = null;
  if (!isWatermillBuilding && !options.skipCourtyard) {
    courtyardFootprint = buildSpaciousIrregularCourtyard({
      group,
      x,
      z,
      size,
      angle,
      baseY,
      variant,
      isThatchHouse,
      mats,
      groundAt,
      options,
      helpers: { mesh, box, beam, roof },
    });
  }

  const xs = footprint.map(p => p[0]), zs = footprint.map(p => p[1]);
  colliders.push({ type: 'box', min: [Math.min(...xs), bottom, Math.min(...zs)], max: [Math.max(...xs), baseY + (variant === 3 ? 4.9 : 3.78) * size, Math.max(...zs)] });
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: 5.35 * size,
    depth: 4.35 * size,
    yaw: angle,
    kind: 'house',
    ref: group,
  });
  consolidate(group);
  return { group, foundation, footprint, courtyardFootprint, courtyardStyle: group.userData.courtyardStyle ?? null, isThatchHouse, wallMaterial: resolvedWallMat, baseY, bottom, maxFoundationRise: foundationLimit };
}

function ribbon(parent, points, width, material) {
  const positions = [], uvs = [], indices = [];
  let length = 0;
  for (let i = 0; i < points.length; i++) {
    if (i) length += V(points[i]).distanceTo(V(points[i - 1]));
    const before = points[Math.max(0, i - 1)], after = points[Math.min(points.length - 1, i + 1)], direction = new THREE.Vector3(after[0] - before[0], 0, after[2] - before[2]).normalize();
    const dx = -direction.z * width / 2, dz = direction.x * width / 2;
    positions.push(points[i][0] + dx, points[i][1], points[i][2] + dz, points[i][0] - dx, points[i][1], points[i][2] - dz);
    uvs.push(0, length / 12, 1, length / 12);
    if (i) { const a = (i - 1) * 2; indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(parent, geometry, material);
}

function shoreline(parent, surface, material) {
  const positions = [], uvs = [], indices = [], segments = 96;
  for (let i = 0; i <= segments; i++) {
    const a = i / segments * TAU, contour = 1 + .095 * Math.sin(a * 3 + surface.x * .017) + .045 * Math.sin(a * 7 + surface.z * .013);
    for (const radius of [.99, 1.09]) {
      positions.push(surface.x + Math.cos(a) * surface.rx * radius * contour, .075, surface.z + Math.sin(a) * surface.rz * radius * contour);
      uvs.push((radius - .99) / .10, i / segments);
    }
    if (i) { const p = (i - 1) * 2; indices.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const waves = mesh(parent, geometry, material);
  waves.castShadow = false;
  waves.receiveShadow = false;
  return waves;
}

function pavilion(parent, x, z, size, mats, colliders, groundAt) {
  // 多点四角与中点高程包络解算：台基顶面严格高于最高角坡面，深埋条石护脚直至最低角以下，杜绝坡地野草/梅花鹿穿出亭面！
  const hw = 4.6 * size;
  const hd = 4.1 * size;
  let minG = groundAt(x, z);
  let maxG = minG;
  for (const dx of [-hw, 0, hw]) {
    for (const dz of [-hd, 0, hd]) {
      const g = groundAt(x + dx, z + dz);
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
    }
  }
  const deckTopWorldY = maxG + 0.34 * size;
  const baseWorldY = deckTopWorldY - 0.55 * size;
  const plinthBottomLocal = Math.min(-0.65, (minG - 1.20 - baseWorldY) / size);
  const plinthH = 0.55 - plinthBottomLocal;

  const group = new THREE.Group();
  group.position.set(x, baseWorldY, z);
  group.scale.setScalar(size);
  parent.add(group);

  box(group, [9.15, plinthH, 8.15], [0, 0.55 - plinthH * 0.5, 0], mats.rock);
  box(group, [9.36, 0.14, 8.36], [0, 0.50, 0], mats.stoneSlab ?? mats.rock);
  // 前后（±Z）出入口青石踏跺，确保上下坡皆可自然登亭
  for (const szSign of [-1, 1]) {
    const edgeG = groundAt(x, z + szSign * (hd + 1.1 * size));
    const drop = Math.max(0.28, (deckTopWorldY - edgeG) / size);
    const steps = Math.min(7, Math.max(2, Math.ceil(drop / 0.18)));
    for (let s = 0; s < steps; s++) {
      const stY = 0.55 - (s + 0.5) * (drop / steps);
      const stH = Math.max(0.24, stY - plinthBottomLocal * 0.55);
      box(group, [2.8, stH, 0.42], [0, stY - stH * 0.5 + 0.06, szSign * (4.22 + s * 0.36)], mats.stoneSlab ?? mats.rock);
    }
  }

  for (const px of [-3.7, 3.7]) for (const pz of [-3, 3]) {
    beam(group, [px, .55, pz], [px, 5.2, pz], .17, mats.darkWood);
    beam(group, [px, 3.7, pz], [px * .5, 4.9, pz], .12, mats.wood);
  }
  for (const pz of [-3, 3]) beam(group, [-3.7, 4.9, pz], [3.7, 4.9, pz], .15, mats.darkWood);
  roof(group, 10.8, 9.6, 2.5, [0, 4.7, 0], mats);
  for (const px of [-3.7, 3.7]) {
    box(group, [.4, .35, 5.6], [px, 1.05, 0], mats.wood);
    beam(group, [px, 1.8, -2.8], [px, 1.8, 2.8], .09, mats.darkWood);
  }

  groundAt.addPavedZone?.(x - 5.6 * size, x + 5.6 * size, z - 5.2 * size, z + 5.2 * size);
  colliders.push({
    type: 'box',
    min: [x - 4.6 * size, Math.min(minG - 0.5, baseWorldY), z - 4.1 * size],
    max: [x + 4.6 * size, deckTopWorldY, z + 4.1 * size],
  });
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: 9.8 * size,
    depth: 9.2 * size,
    yaw: 0,
    kind: 'pavilion',
    priority: 1,
    ref: group,
  });
  consolidate(group);
  return group;
}

function distantBridge(parent, start, end, mats, colliders, groundAt) {
  const wfMats = getWaterfrontPropMaterials(mats);
  const a = [start[0], groundAt(...start) + .08, start[1]], b = [end[0], groundAt(...end) + .08, end[1]], points = [];
  if (a[1] < .6 || b[1] < .6) throw new Error('远岸桥的入口必须接在实地');
  const direction = V(b).sub(V(a)), side = new THREE.Vector3(-direction.z, 0, direction.x).normalize(), span = Math.hypot(direction.x, direction.z);
  const bridgeYaw = Math.atan2(direction.x, direction.z);
  const group = new THREE.Group();
  parent.add(group);

  const stoneBodyMat = mats.stoneSlab ?? mats.rock;
  const paleGraniteMat = standard(0xcfcac0, { roughness: .81 });
  const vermilionMat = standard(0x8d342a, { roughness: .78 });
  const bridgeWidth = 4.8;
  const halfW = bridgeWidth * .5;
  const archRise = Math.min(8.2, Math.max(4.6, span * .044));
  const segCount = 60;
  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    points.push([
      THREE.MathUtils.lerp(a[0], b[0], t),
      THREE.MathUtils.lerp(a[1], b[1], t) + Math.sin(t * Math.PI) * archRise,
      THREE.MathUtils.lerp(a[2], b[2], t),
    ]);
  }
  ribbon(group, points, bridgeWidth, mats.flagstoneRoad ?? stoneBodyMat);

  // 两端八字雁翅青石桥台与抱鼓石
  for (const [ep, dirSign] of [[a, 1], [b, -1]]) {
    const abut = box(group, [bridgeWidth + 1.4, Math.max(1.8, ep[1] + 1.4), 2.8], [ep[0], (ep[1] - 1.2) * .5, ep[2]], mats.rock);
    abut.rotation.y = bridgeYaw;
    for (const s of [-1, 1]) {
      const dx = ep[0] + side.x * s * (halfW + .28) - (direction.x / span) * dirSign * .65;
      const dz = ep[2] + side.z * s * (halfW + .28) - (direction.z / span) * dirSign * .65;
      const drumBase = box(group, [.34, .42, .85], [dx, ep[1] + .21, dz], paleGraniteMat);
      drumBase.rotation.y = bridgeYaw;
      const drum = mesh(group, new THREE.CylinderGeometry(.36, .36, .24, 14), paleGraniteMat, [dx, ep[1] + .56, dz]);
      drum.rotation.z = Math.PI * .5;
      drum.rotation.y = bridgeYaw;
    }
  }

  // 确定涉水重型条石分水尖桥墩节点（多孔宝带连拱制式！）
  const pierIndices = [];
  for (let i = 8; i <= segCount - 8; i += 8) {
    const p = points[i];
    if (groundAt(p[0], p[2]) < .12) pierIndices.push(i);
  }
  const allArchNodes = [0, ...pierIndices, segCount];

  // 1) 重型条石桥墩（墩顶位于水面上 y=0.85m 起券线）+ 上下游破浪「棱形分水尖」+ 水际青苔箍带
  for (const idx of pierIndices) {
    const p = points[idx];
    const bedY = Math.min(-1.65, groundAt(p[0], p[2]) - .45);
    const topPierY = 1.05;
    const pierH = Math.max(2.2, topPierY - bedY);
    const pierCore = box(group, [bridgeWidth + .48, pierH, 2.35], [p[0], bedY + pierH * .5, p[2]], mats.rock);
    pierCore.rotation.y = bridgeYaw;
    const mossH = Math.max(.85, .55 - bedY * .32);
    const mossBand = box(group, [bridgeWidth + .56, mossH, 2.45], [p[0], .08, p[2]], wfMats.wetMossTimber);
    mossBand.rotation.y = bridgeYaw;
    for (const s of [-1, 1]) {
      const cwX = p[0] + side.x * s * (halfW + .68);
      const cwZ = p[2] + side.z * s * (halfW + .68);
      const cutwater = mesh(group, new THREE.CylinderGeometry(1.02, 1.18, pierH * .95, 3), paleGraniteMat, [cwX, bedY + pierH * .475, cwZ]);
      cutwater.rotation.y = bridgeYaw + (s > 0 ? 0 : Math.PI);
    }
    const cap = box(group, [bridgeWidth + .78, .32, 2.68], [p[0], topPierY + .06, p[2]], paleGraniteMat);
    cap.rotation.y = bridgeYaw;
    colliders.push({ type: 'box', min: [p[0] - 1.6, bedY, p[2] - 1.6], max: [p[0] + 1.6, p[1] - .4, p[2] + 1.6] });
  }

  // 2) 多孔宝带连环圆弧石拱券筒（从 y=0.92 水上起券石墩饱满圆润起拱至孔心桥顶，配连续无接缝撞券实腹石墙！）
  const spPos = [], spUv = [], spIdx = [];
  for (let sIdx = 1; sIdx < allArchNodes.length; sIdx++) {
    const i0 = allArchNodes[sIdx - 1], i1 = allArchNodes[sIdx];
    const spanSteps = i1 - i0;
    const pMid = points[Math.floor((i0 + i1) * .5)];
    const crownIntrados = pMid[1] - .44;
    const springStart = sIdx === 1 ? Math.max(.75, a[1] - .55) : .92;
    const springEnd = sIdx === allArchNodes.length - 1 ? Math.max(.75, b[1] - .55) : .92;

    const intradosAt = (u) => {
      const baseSpring = THREE.MathUtils.lerp(springStart, springEnd, u);
      return baseSpring + Math.sin(u * Math.PI) * Math.max(.65, crownIntrados - baseSpring);
    };

    // 连续左右两侧实腹撞券青石墙（严丝合缝无锯齿！）
    for (const s of [-1, 1]) {
      const offX = side.x * s * (halfW - .06), offZ = side.z * s * (halfW - .06);
      const baseV = spPos.length / 3;
      for (let k = 0; k <= spanSteps; k++) {
        const u = k / spanSteps;
        const pt = points[i0 + k];
        const topY = pt[1] - .16;
        const botY = Math.min(topY - .16, intradosAt(u));
        spPos.push(pt[0] + offX, botY, pt[2] + offZ, pt[0] + offX, topY, pt[2] + offZ);
        spUv.push(u, 0, u, 1);
        if (k > 0) {
          const c0 = baseV + (k - 1) * 2, c1 = baseV + k * 2;
          spIdx.push(c0, c1, c0 + 1, c0 + 1, c1, c1 + 1, c0, c0 + 1, c1, c1, c0 + 1, c1 + 1);
        }
      }
    }

    for (let k = 0; k < spanSteps; k++) {
      const u0 = k / spanSteps, u1 = (k + 1) / spanSteps, um = (u0 + u1) * .5;
      const p = points[i0 + k], q = points[i0 + k + 1];
      const segVec = V(q).sub(V(p));
      const segLen = segVec.length();
      const segNorm = segVec.clone().normalize();
      const deckMidY = .5 * (p[1] + q[1]);
      const mx = .5 * (p[0] + q[0]), mz = .5 * (p[2] + q[2]);

      const intradosY0 = intradosAt(u0);
      const intradosY1 = intradosAt(u1);
      const archVec = new THREE.Vector3(q[0] - p[0], intradosY1 - intradosY0, q[2] - p[2]);
      const archLen = archVec.length();
      const archNorm = archVec.clone().normalize();
      const archMidY = .5 * (intradosY0 + intradosY1);

      // 凸出花岗石锁口拱券筒
      const vault = box(group, [bridgeWidth + .26, .38, archLen + .09], [mx, archMidY + .06, mz], paleGraniteMat);
      vault.rotation.set(-Math.asin(THREE.MathUtils.clamp(archNorm.y, -0.99, 0.99)), Math.atan2(archNorm.x, archNorm.z), 0, 'YXZ');

      const slab = box(group, [bridgeWidth + .24, .34, segLen + .05], [mx, deckMidY - .18, mz], stoneBodyMat);
      slab.rotation.set(-Math.asin(THREE.MathUtils.clamp(segNorm.y, -0.99, 0.99)), Math.atan2(segNorm.x, segNorm.z), 0, 'YXZ');
      if ((i0 + k) % 2 === 0 && Math.abs(um - .5) > .08) {
        const tread = box(group, [bridgeWidth - .28, .08, segLen * .52], [mx, deckMidY + .02, mz], paleGraniteMat);
        tread.rotation.y = bridgeYaw;
      }

      colliders.push({
        type: 'box',
        min: [Math.min(p[0], q[0]) - 2.1, Math.min(p[1], q[1]) - .5, Math.min(p[2], q[2]) - 2.1],
        max: [Math.max(p[0], q[0]) + 2.1, Math.max(p[1], q[1]) + .05, Math.max(p[2], q[2]) + 2.1],
      });

      for (const s of [-1, 1]) {
        const rx0 = p[0] + side.x * s * (halfW - .18), rz0 = p[2] + side.z * s * (halfW - .18);
        const rx1 = q[0] + side.x * s * (halfW - .18), rz1 = q[2] + side.z * s * (halfW - .18);
        const rmx = .5 * (rx0 + rx1), rmz = .5 * (rz0 + rz1);
        const panel = box(group, [.13, .54, segLen * .88], [rmx, deckMidY + .42, rmz], paleGraniteMat);
        panel.rotation.set(-Math.asin(THREE.MathUtils.clamp(segNorm.y, -0.99, 0.99)), Math.atan2(segNorm.x, segNorm.z), 0, 'YXZ');
        beam(group, [rx0, p[1] + .88, rz0], [rx1, q[1] + .88, rz1], .068, stoneBodyMat);
        if ((i0 + k) % 3 === 0) {
          beam(group, [rx1, q[1] - .06, rz1], [rx1, q[1] + 1.06, rz1], .088, paleGraniteMat, 6);
          box(group, [.26, .12, .26], [rx1, q[1] + 1.12, rz1], stoneBodyMat);
        }
      }
      if (Math.abs(um - .5) < .5 / spanSteps) {
        for (const s of [-1, 1]) {
          const kx = mx + side.x * s * (halfW + .18), kz = mz + side.z * s * (halfW + .18);
          const key = box(group, [.34, .48, .44], [kx, archMidY + .10, kz], paleGraniteMat);
          key.rotation.y = bridgeYaw;
        }
      }
    }
  }
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
  spGeo.setAttribute('uv', new THREE.Float32BufferAttribute(spUv, 2));
  spGeo.setIndex(spIdx);
  spGeo.computeVertexNormals();
  mesh(group, spGeo, stoneBodyMat);

  // 3) 桥心重檐飞角「观澜桥亭」
  const crown = points[Math.floor(segCount * .5)];
  const ux = direction.x / span, uz = direction.z / span;
  const pavGroup = new THREE.Group();
  pavGroup.position.set(crown[0], crown[1], crown[2]);
  pavGroup.rotation.y = Math.atan2(ux, uz);
  group.add(pavGroup);
  for (const px of [-2.05, 2.05]) {
    for (const pz of [-2.35, 2.35]) {
      beam(pavGroup, [px, -.05, pz], [px, 3.25, pz], .125, vermilionMat, 8);
      box(pavGroup, [.34, .16, .34], [px, .06, pz], paleGraniteMat);
    }
    box(pavGroup, [.34, .12, 4.4], [px, .46, 0], vermilionMat);
    box(pavGroup, [.09, .30, 4.4], [px + Math.sign(px) * .15, .76, 0], vermilionMat);
    box(pavGroup, [.18, .22, 4.8], [px, 3.12, 0], vermilionMat);
  }
  for (const pz of [-2.35, 2.35]) {
    box(pavGroup, [4.3, .22, .18], [0, 3.12, pz], vermilionMat);
  }
  roof(pavGroup, 6.2, 6.8, 1.48, [0, 3.24, 0], mats);
  box(pavGroup, [2.75, .78, 3.05], [0, 3.92, 0], vermilionMat);
  roof(pavGroup, 4.1, 4.5, 1.38, [0, 4.28, 0], mats);

  addSwanNeckDockLantern(group, a[0] + side.x * (halfW + .15), a[1], a[2] + side.z * (halfW + .15), side.x, side.z, mats, false);
  addSwanNeckDockLantern(group, b[0] - side.x * (halfW + .15), b[1], b[2] - side.z * (halfW + .15), -side.x, -side.z, mats, false);
  group.name = 'lake-crossing-baodai-pavilion-bridge';
  group.userData.bridgeStyle = 'baodai-multi-arch-pavilion';
  return { group, entrances: [a, b], samples: points, span, bridgeStyle: 'baodai-multi-arch-pavilion' };
}

// 北宋郭熙/王希孟「攒针车轮松叶簇」几何（双层辐射松针扇羽 + 疏朗云片透空，彻底告别圆球/汉堡叶饼！）
const pineCrownGeometry = (() => {
  const posArr = [], colArr = [], uvArr = [], idxArr = [];
  const cBase = new THREE.Color(0x1d4130);
  const cMid = new THREE.Color(0x316247);
  const cTip = new THREE.Color(0x588b62);
  const cSunTip = new THREE.Color(0x6b9d70);

  const pushNeedleFan = (ox, oy, oz, yaw, pitch, len, width, bright = false) => {
    const start = posArr.length / 3;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const dx = cp * cy, dy = sp, dz = cp * sy;
    const sx = -sy, sz = cy;
    const hw = width * 0.5;
    // 五顶点车轮松针小扇（细蒂 -> 左右针翼 -> 中央三叉针尖，轻盈锐利、疏影透光）
    posArr.push(
      ox, oy, oz,
      ox + dx * len * 0.62 - sx * hw, oy + dy * len * 0.62 + width * 0.14, oz + dz * len * 0.62 - sz * hw,
      ox + dx * len * 0.96 - sx * hw * 0.34, oy + dy * len * 0.96 + width * 0.06, oz + dz * len * 0.96 - sz * hw * 0.34,
      ox + dx * len * 1.06, oy + dy * len * 1.06 - len * 0.05, oz + dz * len * 1.06,
      ox + dx * len * 0.64 + sx * hw, oy + dy * len * 0.64 + width * 0.14, oz + dz * len * 0.64 + sz * hw,
    );
    const tipC = bright ? cSunTip : cTip;
    colArr.push(
      cBase.r, cBase.g, cBase.b,
      cMid.r, cMid.g, cMid.b,
      tipC.r, tipC.g, tipC.b,
      tipC.r, tipC.g, tipC.b,
      cMid.r, cMid.g, cMid.b,
    );
    uvArr.push(0.5, 0, 0, 0.72, 0.3, 1, 0.55, 1, 1, 0.72);
    idxArr.push(
      start, start + 1, start + 2,
      start, start + 2, start + 3,
      start, start + 3, start + 4,
    );
  };

  // 由 7 簇错落有致的小松针轮共同拼成一片横展透空的「宋画松针云台」
  const subClusters = [
    [0.0, 0.08, 0.0, 1.02, 0.1],
    [-0.58, -0.02, 0.16, 0.88, 0.8],
    [0.60, 0.01, -0.14, 0.88, 1.7],
    [-0.26, -0.06, -0.46, 0.82, 2.5],
    [0.30, -0.04, 0.44, 0.82, 3.4],
    [-0.86, -0.11, -0.18, 0.72, 4.2],
    [0.84, -0.09, 0.22, 0.72, 5.1],
  ];

  subClusters.forEach(([cx, cy, cz, sc, rot0], cIdx) => {
    // 下层展开长松针轮（9 扇）
    const lowerFans = 9;
    for (let f = 0; f < lowerFans; f++) {
      const yaw = rot0 + (f / lowerFans) * TAU;
      const pitch = 0.12 + (f % 2) * 0.14;
      const r0 = 0.06 * sc;
      pushNeedleFan(
        cx + Math.cos(yaw) * r0,
        cy + (f % 2) * 0.03,
        cz + Math.sin(yaw) * r0,
        yaw,
        pitch,
        (0.58 + (f % 3) * 0.07) * sc,
        0.34 * sc,
        (f + cIdx) % 3 === 0,
      );
    }
    // 上层仰起嫩翠短松针轮（6 扇，形成立体松针刺簇感）
    const upperFans = 6;
    for (let f = 0; f < upperFans; f++) {
      const yaw = rot0 + 0.34 + (f / upperFans) * TAU;
      const pitch = 0.42 + (f % 2) * 0.16;
      pushNeedleFan(
        cx,
        cy + 0.10 * sc,
        cz,
        yaw,
        pitch,
        0.42 * sc,
        0.28 * sc,
        true,
      );
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  geometry.setIndex(idxArr);
  geometry.computeVertexNormals();
  const nrm = geometry.attributes.normal;
  const v = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nrm.count; i++) {
    v.fromBufferAttribute(nrm, i);
    if (v.y < 0) v.negate();
    v.lerp(up, 0.46).normalize();
    nrm.setXYZ(i, v.x, v.y, v.z);
  }
  const nonIdx = geometry.toNonIndexed();
  geometry.dispose();
  return nonIdx;
})();

function pine(parent, x, y, z, size, mats, branches) {
  const group = new THREE.Group();
  group.name = 'pine';
  group.position.set(x, y, z);
  // 严格保持恰好 2 次 random() 调用，确保全卷种子序列零偏移！
  const randRot = random();
  const randBend = random();
  group.rotation.y = randRot * TAU;
  parent.add(group);
  const bend = (randBend - .5) * .9;

  // 基于世界坐标哈希确定树龄与树姿五大形态（零额外 random 调用）：
  // 0: 百年虬曲盘根迎客古松 (18%) | 1: 双干分叉连理大松 (22%) | 2: 挺拔修长乔松 (22%)
  // 3: 临风斜逸悬崖松 (18%)       | 4: 清翠低矮幼株新松 (20%)
  const hAge = Math.abs(Math.sin(x * 127.1 + z * 311.7) * 43758.5453) % 1;
  const hShape = Math.abs(Math.sin(x * 269.5 + z * 183.3) * 29431.7123) % 1;

  if (hAge < 0.20) {
    // 【形态五：稚龄新松幼株】低矮紧簇、细干嫩冠（高约成树一半）
    const saplingScale = size * (0.52 + hShape * 0.24);
    group.scale.setScalar(saplingScale);
    const p1 = [bend * .28, 1.15, .06];
    const p2 = [bend * .42, 2.28, -.04];
    beam(group, [0, -.06, 0], p1, .085, mats.wood, 5);
    beam(group, [p1[0], p1[1] - .05, p1[2]], p2, .052, mats.wood, 5);
    for (const [idx, [by, ba, br, sx, sy]] of [
      [1.18, 0.4, 0.72, 0.72, 0.56],
      [1.68, 2.6, 0.62, 0.66, 0.54],
      [2.05, 4.7, 0.48, 0.58, 0.52],
    ].entries()) {
      const ex = p1[0] + Math.cos(ba) * br, ez = p1[2] + Math.sin(ba) * br;
      beam(group, [p1[0] * 0.7, by - .10, p1[2] * 0.7], [ex, by + .18, ez], .032, mats.wood, 4);
      const c = mesh(group, pineCrownGeometry, mats.foliage, [ex * 0.85, by + .22, ez * 0.85], [sx, sy, sx * 0.92]);
      c.rotation.y = ba + idx;
      branches.push(c);
    }
    const topC = mesh(group, pineCrownGeometry, mats.foliage, [p2[0], p2[1] + .08, p2[2]], [0.64, 0.58, 0.62]);
    topC.rotation.y = bend;
    branches.push(topC);
    return;
  }

  if (hAge < 0.38) {
    // 【形态一：百年虬龙盘根迎客古松】粗壮苍干 + 露根 + 横伸二米迎客长臂 + 宽阔平展层云冠
    const patriarchScale = size * (1.18 + hShape * 0.34);
    group.scale.setScalar(patriarchScale);
    // 三道盘曲露根抓地
    for (let r = 0; r < 3; r++) {
      const ra = r * 2.09 + hShape * 3.0;
      beam(group, [Math.cos(ra) * 0.46, -.10, Math.sin(ra) * 0.46], [Math.cos(ra) * 0.08, .28, Math.sin(ra) * 0.08], .072, mats.darkWood, 5);
    }
    const p1 = [bend * .65 + .18, 1.35, .14];
    const p2 = [bend * 1.05 - .12, 2.55, -.10];
    const p3 = [bend * .72 + .08, 3.65, .08];
    beam(group, [0, -.10, 0], p1, .162, mats.darkWood, 7);
    beam(group, [p1[0], p1[1] - .08, p1[2]], p2, .118, mats.darkWood, 6);
    beam(group, [p2[0], p2[1] - .06, p2[2]], p3, .082, mats.darkWood, 6);
    // 标志性低垂横探「迎客长臂」
    const wArmMid = [p1[0] + 1.15, 1.62, p1[2] + 0.25];
    const wArmEnd = [p1[0] + 2.08, 1.48, p1[2] + 0.42];
    beam(group, [p1[0], 1.32, p1[2]], wArmMid, .076, mats.darkWood, 6);
    beam(group, wArmMid, wArmEnd, .052, mats.darkWood, 5);
    const wCrown1 = mesh(group, pineCrownGeometry, mats.foliage, [wArmMid[0] + 0.2, wArmMid[1] + .12, wArmMid[2]], [1.14, 0.56, 0.96]);
    const wCrown2 = mesh(group, pineCrownGeometry, mats.foliage, [wArmEnd[0], wArmEnd[1] + .10, wArmEnd[2]], [1.05, 0.52, 0.90]);
    branches.push(wCrown1, wCrown2);

    for (const [i, [by, ba, br, sx, sy]] of [
      [2.05, 2.75, 1.32, 1.12, 0.58],
      [2.65, 4.45, 1.16, 1.04, 0.56],
      [3.18, 1.55, 0.98, 0.96, 0.55],
    ].entries()) {
      const ex = p2[0] + Math.cos(ba) * br, ez = p2[2] + Math.sin(ba) * br;
      beam(group, [p2[0], by - .12, p2[2]], [ex, by + .22, ez], .055 - i * .006, mats.darkWood, 5);
      const c = mesh(group, pineCrownGeometry, mats.foliage, [ex * 0.92, by + .28, ez * 0.92], [sx, sy, sx * 0.88]);
      c.rotation.y = ba + i;
      branches.push(c);
    }
    const topC = mesh(group, pineCrownGeometry, mats.foliage, [p3[0], p3[1] + .12, p3[2]], [1.18, 0.58, 1.08]);
    topC.rotation.y = hShape * TAU;
    branches.push(topC);
    return;
  }

  if (hAge < 0.60) {
    // 【形态二：双干分叉连理松】自低处分出高低主副双干，树冠错落成双峰
    const twinScale = size * (0.94 + hShape * 0.30);
    group.scale.setScalar(twinScale);
    const forkPt = [bend * .22, 0.92, 0.04];
    beam(group, [0, -.08, 0], forkPt, .138, mats.darkWood, 6);
    // 主高干 (左倾)
    const a1 = [forkPt[0] - 0.38, 2.35, 0.16], a2 = [forkPt[0] - 0.62, 4.08, 0.08];
    beam(group, forkPt, a1, .096, mats.darkWood, 6);
    beam(group, a1, a2, .064, mats.darkWood, 5);
    // 副斜干 (右探)
    const b1 = [forkPt[0] + 0.56, 2.02, -0.18], b2 = [forkPt[0] + 1.02, 3.05, -0.26];
    beam(group, forkPt, b1, .084, mats.darkWood, 5);
    beam(group, b1, b2, .054, mats.darkWood, 5);

    for (const [ox, oy, oz, ba, br, sx] of [
      [a1[0], 2.30, a1[2], 2.5, 0.92, 0.88],
      [a1[0] - 0.15, 3.25, a1[2], 4.2, 0.82, 0.82],
      [b1[0], 2.05, b1[2], 0.3, 0.88, 0.84],
      [b2[0], 2.75, b2[2], 5.4, 0.72, 0.76],
    ]) {
      const ex = ox + Math.cos(ba) * br, ez = oz + Math.sin(ba) * br;
      beam(group, [ox, oy - .10, oz], [ex, oy + .22, ez], .040, mats.darkWood, 4);
      const c = mesh(group, pineCrownGeometry, mats.foliage, [ex, oy + .26, ez], [sx, 0.58, sx * 0.88]);
      c.rotation.y = ba;
      branches.push(c);
    }
    const topA = mesh(group, pineCrownGeometry, mats.foliage, [a2[0], a2[1] + .10, a2[2]], [0.92, 0.60, 0.86]);
    const topB = mesh(group, pineCrownGeometry, mats.foliage, [b2[0], b2[1] + .10, b2[2]], [0.80, 0.56, 0.76]);
    branches.push(topA, topB);
    return;
  }

  if (hAge < 0.82) {
    // 【形态三：高耸劲直乔松】修长耸拔高干（高冠疏枝，形成高低天际线落差）
    const tallScale = size * (1.02 + hShape * 0.32);
    group.scale.setScalar(tallScale);
    const p1 = [bend * .25, 1.95, .06];
    const p2 = [bend * .42, 3.65, -.05];
    const p3 = [bend * .28, 5.05, .04];
    beam(group, [0, -.08, 0], p1, .112, mats.darkWood, 6);
    beam(group, [p1[0], p1[1] - .06, p1[2]], p2, .082, mats.darkWood, 6);
    beam(group, [p2[0], p2[1] - .05, p2[2]], p3, .054, mats.darkWood, 5);
    for (const [i, [by, ba, br, sx]] of [
      [2.85, 0.5, 0.92, 0.82],
      [3.55, 2.7, 0.86, 0.80],
      [4.15, 4.6, 0.76, 0.74],
      [4.62, 1.6, 0.64, 0.68],
    ].entries()) {
      const tx = THREE.MathUtils.lerp(p1[0], p3[0], (by - 1.9) / 3.1);
      const tz = THREE.MathUtils.lerp(p1[2], p3[2], (by - 1.9) / 3.1);
      const ex = tx + Math.cos(ba) * br, ez = tz + Math.sin(ba) * br;
      beam(group, [tx, by - .12, tz], [ex, by + .24, ez], .040 - i * .003, mats.darkWood, 4);
      const c = mesh(group, pineCrownGeometry, mats.foliage, [ex * 0.90 + tx * 0.10, by + .28, ez * 0.90 + tz * 0.10], [sx, 0.58, sx * 0.88]);
      c.rotation.y = ba + i;
      branches.push(c);
    }
    const topCrown = mesh(group, pineCrownGeometry, mats.foliage, [p3[0], p3[1] + .10, p3[2]], [0.84, 0.62, 0.78]);
    topCrown.rotation.y = bend;
    branches.push(topCrown);
    return;
  }

  // 【形态四：临风斜逸曲干松】S 形大弧度斜探曲干与偏冠松云
  group.scale.setScalar(size * (0.86 + hShape * 0.34));
  const leanSign = bend >= 0 ? 1 : -1;
  const p1 = [leanSign * 0.58, 1.32, .14];
  const p2 = [leanSign * 1.28, 2.52, -.08];
  const p3 = [leanSign * 1.62, 3.58, .06];
  beam(group, [0, -.08, 0], p1, .122, mats.darkWood, 6);
  beam(group, [p1[0], p1[1] - .06, p1[2]], p2, .088, mats.darkWood, 6);
  beam(group, [p2[0], p2[1] - .05, p2[2]], p3, .058, mats.darkWood, 5);

  const boughSpecs = [
    { y0: 1.55, a: leanSign > 0 ? 0.12 : 3.05, reach: 1.26, rise: 0.16, sx: 0.98, sy: 0.58, sz: 0.86 },
    { y0: 2.08, a: 2.75, reach: 0.98, rise: 0.28, sx: 0.88, sy: 0.58, sz: 0.78 },
    { y0: 2.58, a: leanSign > 0 ? 5.95 : 3.45, reach: 1.12, rise: 0.24, sx: 0.90, sy: 0.56, sz: 0.80 },
    { y0: 3.06, a: 4.35, reach: 0.82, rise: 0.30, sx: 0.78, sy: 0.56, sz: 0.72 },
  ];
  for (let i = 0; i < boughSpecs.length; i++) {
    const sp = boughSpecs[i];
    const tFrac = (sp.y0 - 1.3) / 2.3;
    const tx = THREE.MathUtils.lerp(p1[0], p3[0], THREE.MathUtils.clamp(tFrac, 0, 1));
    const tz = THREE.MathUtils.lerp(p1[2], p3[2], THREE.MathUtils.clamp(tFrac, 0, 1));
    const az = sp.a + bend * 0.35;
    const ex = tx + Math.cos(az) * sp.reach;
    const ey = sp.y0 + sp.rise;
    const ez = tz + Math.sin(az) * sp.reach;
    beam(group, [tx, sp.y0 - .14, tz], [ex, ey, ez], .046 - i * .004, mats.darkWood, 5);
    const crown = mesh(group, pineCrownGeometry, mats.foliage, [ex * 0.90 + tx * 0.10, ey + .08, ez * 0.90 + tz * 0.10], [sp.sx, sp.sy, sp.sz]);
    crown.rotation.y = az + i * .7;
    branches.push(crown);
  }
  const topCrown = mesh(group, pineCrownGeometry, mats.foliage, [p3[0], p3[1] + .10, p3[2]], [0.92, 0.58, 0.84]);
  topCrown.rotation.y = bend * 1.4;
  branches.push(topCrown);
}

function scrollScenes(root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, monasteryStreamPoints = []) {
  const foundations = [], paths = [], dynamic = [];
  function terrace(x, z, width, depth) {
    const footprint = [[-width / 2, -depth / 2], [width / 2, -depth / 2], [width / 2, depth / 2], [-width / 2, depth / 2]].map(([dx, dz]) => [x + dx, z + dz]);
    const heights = [];
    for (let row = 0; row <= 8; row++) for (let column = 0; column <= 8; column++) heights.push(groundAt(x + (column / 8 - .5) * width, z + (row / 8 - .5) * depth));
    if (Math.min(...heights) < .5) throw new Error('亭阁基座必须完整连接岸面');
    const top = Math.max(...heights) + .16, bottom = Math.min(...heights) - .2;
    const foundation = box(root, [width, top - bottom, depth], [x, (top + bottom) / 2, z], mats.rock);
    colliders.push({ type: 'box', min: [x - width / 2, bottom, z - depth / 2], max: [x + width / 2, top, z + depth / 2] });
    groundAt.addPavedZone?.(x - width / 2, x + width / 2, z - depth / 2, z + depth / 2);
    foundations.push({ mesh: foundation, footprint, top, bottom });
    return top;
  }
  function path(points, width = 2.1) {
    const samples = [];
    for (let segment = 1; segment < points.length; segment++) {
      const a = points[segment - 1], b = points[segment], count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .3);
      for (let i = 0; i < count; i++) {
        const t = i / count, x = THREE.MathUtils.lerp(a[0], b[0], t), z = THREE.MathUtils.lerp(a[1], b[1], t), height = groundAt(x, z);
        if (height < .4) throw new Error('通往亭阁的道路必须连接干燥地面');
        samples.push([x, height + .08, z]);
      }
    }
    const end = points.at(-1);
    samples.push([end[0], groundAt(...end) + .08, end[1]]);
    const roadMesh = ribbon(root, samples, width, mats.dirtRoad ?? mats.sand);
    roads.push({ mesh: roadMesh, samples, width });
    paths.push({ mesh: roadMesh, samples, width });
    groundAt.collisionGuard?.syncRoads();
    return samples;
  }

  const mill = house(root, 599, 167.5, 1.5, mats, colliders, groundAt);
  mill.group.name = 'river-watermill';
  buildings.push(mill);
  path([[568, 180], [584, 180], [599, 174], [599, 171.6]]);
  const millPorch = box(root, [6.4, .22, 10.4], [599, mill.baseY - .11, 159.5], mats.woodLight);
  colliders.push({ type: 'box', min: [595.8, mill.baseY - .22, 154.3], max: [602.2, mill.baseY, 164.7] });
  for (const x of [596.2, 601.8]) for (const z of [154.7, 159, 164]) beam(root, [x, groundAt(x, z) - .25, z], [x, mill.baseY, z], .13, mats.darkWood);
  beam(root, [599, 2.65, 154], [608.4, 2.65, 154], .16, mats.darkWood);
  const wheel = new THREE.Group();
  wheel.name = 'turning-watermill-wheel';
  wheel.position.set(607, 2.65, 154);
  root.add(wheel);
  dynamic.push(wheel);
  if (groundAt(607, 154) > -.08) throw new Error('水磨轮下方必须有江水');
  for (const x of [-.48, .48]) {
    const rim = mesh(wheel, new THREE.TorusGeometry(2.72, .12, 7, 40), mats.darkWood, [x, 0, 0]);
    rim.rotation.y = Math.PI / 2;
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; beam(wheel, [x, 0, 0], [x, Math.sin(a) * 2.72, Math.cos(a) * 2.72], .085, mats.wood); }
  }
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU, paddle = box(wheel, [1.15, .16, .8], [0, Math.sin(a) * 2.72, Math.cos(a) * 2.72], mats.woodLight);
    paddle.rotation.x = -a;
  }
  consolidate(wheel);

  const pavilionBase = terrace(620, 177, 13, 11);
  const riverPavilion = pavilion(root, 620, 177, 1.15, mats, colliders, () => pavilionBase);
  riverPavilion.name = 'river-view-pavilion';
  groundAt.collisionGuard?.registerObstacle({
    x: 620,
    z: 177,
    width: 9.2 * 1.15,
    depth: 8.2 * 1.15,
    yaw: 0,
    kind: 'pavilion',
    ref: riverPavilion,
  });
  path([[603.8, 171.6], [610, 177], [613.2, 177]]);
  path([[626.8, 177], [632, 177]]);
  const wfMats = getWaterfrontPropMaterials(mats);
  const ferrySamples = Array.from({ length: 24 }, (_, i) => {
    const t = i / 23;
    return [THREE.MathUtils.lerp(632, 665, t), THREE.MathUtils.lerp(groundAt(632, 177) + .12, 2.05, t), 177];
  });
  const ferryDeck = ribbon(root, ferrySamples, 3.2, mats.woodLight);
  ferryDeck.name = 'eastern-ferry-pier';
  for (let i = 1; i < ferrySamples.length; i++) {
    const a = ferrySamples[i - 1], b = ferrySamples[i], center = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .12, 177];
    const plank = box(root, [b[0] - a[0] - .03, .22, 3.26 + ((i % 3) - 1) * .08], center, i % 2 ? mats.wood : (mats.timber ?? mats.wood));
    plank.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
    colliders.push({ type: 'box', min: [a[0], Math.min(a[1], b[1]) - .24, 175.4], max: [b[0], Math.max(a[1], b[1]), 178.6] });
    for (const zWale of [175.48, 178.52]) {
      beam(root, [a[0], a[1] - .26, zWale], [b[0], b[1] - .26, zWale], .075, mats.darkWood, 6);
    }
    if (i % 4 === 0) {
      const inWater = groundAt(b[0], 177) < .15;
      for (const z of [175.65, 178.35]) {
        beam(root, [b[0], groundAt(b[0], z) - .35, z], [b[0], b[1] + .8, z], .15, mats.darkWood);
        if (inWater) beam(root, [b[0], -.42, z], [b[0], .38, z], .172, wfMats.wetMossTimber, 8);
      }
      if (inWater) {
        beam(root, [b[0], .22, 175.68], [b[0], b[1] - .26, 178.32], .055, mats.wood, 5);
        beam(root, [b[0], .22, 178.32], [b[0], b[1] - .26, 175.68], .055, mats.wood, 5);
      }
    }
  }
  addRopeWrappedBollard(root, 664.2, -.55, 2.86, 178.42, .15, mats);
  addRopeWrappedBollard(root, 664.2, -.55, 2.82, 175.58, .15, mats);
  const ferryBoat = createBoat(boatMaterials, { canopy: true, action: 'idle' });
  ferryBoat.position.set(665, .25, 183);
  ferryBoat.rotation.y = Math.PI / 2;
  ferryBoat.scale.setScalar(1.2);
  ferryBoat.name = 'ferry-moored-boat';
  if (groundAt(665, 183) > -.08) throw new Error('渡口船只必须停在水面');
  Object.assign(ferryBoat.userData, { origin: ferryBoat.position.clone(), phase: 1.8, speed: 0 });
  root.add(ferryBoat);
  boats.push(ferryBoat);
  beam(root, [663, 2.6, 178.4], [665, 1.1, 181], .025, mats.darkWood);
  addCatenaryRope(root, [664.2, 2.52, 178.42], [665, 1.08, 181.1], .28, .024, wfMats.hempRope, 8);
  addWickerFishTrap(root, 661.4, 2.26, 175.95, .42, 0, .95, mats);
  addReedBundleProp(root, 658.4, 2.03, 178.02, -.35, .92, mats);
  addSwanNeckDockLantern(root, 663.6, 2.04, 175.65, .6, -.8, mats, true);

  const monasteryBase = terrace(1090, -236, 18, 15), monastery = new THREE.Group();
  monastery.name = 'mountain-side-monastery';
  monastery.position.set(1090, monasteryBase, -236);
  root.add(monastery);
  box(monastery, [15, .35, 11], [0, .175, 0], mats.rock);
  box(monastery, [12, 4.9, 8], [0, 2.7, 0], mats.wall);
  for (const x of [-6.5, 6.5]) for (const z of [-4.7, 4.7]) beam(monastery, [x, .35, z], [x, 5.5, z], .2, mats.darkWood);
  roof(monastery, 19, 15, 2.8, [0, 5.2, 0], mats);
  box(monastery, [8, 3.2, 6], [0, 8.3, 0], mats.wall);
  roof(monastery, 12, 10, 3, [0, 9.9, 0], mats);
  for (const x of [-4, 0, 4]) {
    box(monastery, [1.2, 2, .08], [x, 2.1, 4.05], mats.darkWood);
    box(monastery, [1.6, .09, .1], [x, 2.1, 4.12], mats.woodLight);
  }
  for (const x of [-2.5, 2.5]) box(monastery, [1.4, 1.6, .1], [x, 8.3, 3.06], mats.darkWood);
  colliders.push({ type: 'box', min: [1082.5, monasteryBase, -241.5], max: [1097.5, monasteryBase + 13, -230.5] });
  const mountainPath = path([[1104, -172], [1116, -190], [1112, -208], [1090, -223.5]], 2.1);
  for (let i = 1; i < mountainPath.length; i += 2) {
    const a = mountainPath[i - 1], b = mountainPath[i], height = Math.max(a[1], b[1]);
    const step = box(root, [2.1, .16, .6], [b[0], height + .02, b[2]], mats.rock);
    step.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]);
  }
  const entryStairs = [], entranceHeight = mountainPath.at(-1)[1], entranceEnd = monasteryBase - .01;
  function entranceStep(startZ, endZ, top) {
    const width = 3, depth = startZ - endZ, centerZ = (startZ + endZ) / 2, heights = [];
    for (let row = 0; row <= 4; row++) for (let column = 0; column <= 8; column++) heights.push(groundAt(1090 + (column / 8 - .5) * width, THREE.MathUtils.lerp(startZ, endZ, row / 4)));
    const bottom = Math.min(...heights) - .12;
    const safeTop = Math.max(top, Math.max(...heights) + .04);
    box(root, [width, safeTop - bottom, depth + .006], [1090, (safeTop + bottom) / 2, centerZ], mats.rock);
    colliders.push({ type: 'box', min: [1088.5, bottom, endZ - .003], max: [1091.5, safeTop, startZ + .003] });
    entryStairs.push({ startZ, endZ, top: safeTop, bottom, width });
  }
  const entranceCount = Math.max(4, Math.ceil(Math.abs(entranceEnd - entranceHeight) / .22));
  for (let i = 0; i < entranceCount; i++) {
    entranceStep(
      THREE.MathUtils.lerp(-223.5, -228.52, i / entranceCount),
      THREE.MathUtils.lerp(-223.5, -228.52, (i + 1) / entranceCount),
      THREE.MathUtils.lerp(entranceHeight, entranceEnd, (i + 1) / entranceCount),
    );
  }
  entranceStep(-229.7, -230.11, monasteryBase + .17);
  entranceStep(-230.11, -230.52, monasteryBase + .34);

  let cascadePath = monasteryStreamPoints.length >= 6
    ? monasteryStreamPoints.map(([x, y, z], idx, arr) => [x, idx === arr.length - 1 ? .005 : Math.max(.02, groundAt(x, z) + .2), z])
    : null;
  if (!cascadePath) {
    for (const start of [[1196, -375], [1205, -295], [1195, -295], [1165, -310], [1140, -315], [1225, -255]]) {
      const points = [[start[0], groundAt(...start) + .2, start[1]]];
      if (points[0][1] < 45) continue;
      for (let i = 0; i < 420; i++) {
        const previous = points.at(-1);
        let next = null;
        for (let sample = 0; sample < 24; sample++) {
          const angle = -Math.PI * .75 + sample / 23 * Math.PI * 1.5, x = previous[0] + Math.sin(angle) * 1.5, z = previous[2] + Math.cos(angle) * 1.5, height = groundAt(x, z) + .2;
          const draining = height < previous[1] - .003 || (previous[1] < .35 && height <= previous[1] + 1e-5);
          if (draining && (!next || height < next[1] - 1e-6 || (Math.abs(height - next[1]) < 1e-6 && z > next[2]))) next = [x, height, z];
        }
        if (!next) break;
        points.push(next);
        if (groundAt(next[0], next[2]) < -.08) { next[1] = .005; cascadePath = points; break; }
      }
      if (cascadePath) break;
    }
  }
  if (!cascadePath) throw new Error('山间瀑布必须连续流向江面');
  if (groundAt.waterfallStreams) groundAt.waterfallStreams.push({ points: cascadePath, halfWidth: 5.5 });
  const eastCascade = createWaterfallCascade({ points: cascadePath, width: 2.85, colorTop: 0x8fb8c6, colorBottom: 0xe8f3ec });
  eastCascade.mesh.name = 'eastern-mountain-cascade';
  root.add(eastCascade.mesh);
  dynamic.push(eastCascade.mesh);
  buildRockyStreamBanks(root, cascadePath, mats, groundAt, { halfWidth: 1.78, seed: 77 });
  const mouth = cascadePath.at(-1);
  const eastSplash = createWaterfallSplash({ x: mouth[0], y: .04, z: mouth[2], radius: 1.55, seed: 77 });
  root.add(eastSplash.group);
  dynamic.push(eastSplash.group);
  return {
    foundations, paths, dynamic,
    mill: { building: mill, porch: millPorch, wheel },
    pavilion: riverPavilion,
    ferry: { deck: ferryDeck, samples: ferrySamples, boat: ferryBoat },
    monastery: { group: monastery, base: monasteryBase, path: mountainPath, entryStairs },
    cascade: { mesh: eastCascade.mesh, path: cascadePath },
    update(dt, time = 0) {
      if (dt > 0) {
        wheel.rotation.x -= dt * .28;
        eastCascade.update(dt);
        eastSplash.update(dt, time);
      }
    },
  };
}

// 宋式青竹弯筏（微翘竹排首尾 + 横档竹篾绑扎 + 竹鱼篓）
function buildBambooRaftMesh(mats) {
  const raft = new THREE.Group();
  raft.name = 'river-raft';
  const bambooMat = standard(0x7c8f52, { roughness: .82 });
  const ropeMat = standard(0x5b4a31, { roughness: .92 });
  for (let idx = 0; idx < 6; idx++) {
    const zOff = (idx - 2.5) * .28;
    const pts = [
      new THREE.Vector3(-2.15, .14, zOff),
      new THREE.Vector3(-1.1, .06, zOff),
      new THREE.Vector3(.2, .05, zOff),
      new THREE.Vector3(1.35, .09, zOff),
      new THREE.Vector3(2.25, .28, zOff),
    ];
    const culm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, .072, 7, false), bambooMat);
    culm.castShadow = true;
    culm.receiveShadow = true;
    raft.add(culm);
  }
  for (const xBar of [-1.35, -.35, .75, 1.65]) {
    const yBar = xBar > 1.2 ? .15 : .09;
    beam(raft, [xBar, yBar, -.82], [xBar, yBar, .82], .042, ropeMat, 6);
  }
  // 鼓腹收颈竹编鱼篓 + 竹箍圈口
  const creelProfile = [
    new THREE.Vector2(.01, 0),
    new THREE.Vector2(.15, .01),
    new THREE.Vector2(.24, .11),
    new THREE.Vector2(.23, .22),
    new THREE.Vector2(.14, .31),
    new THREE.Vector2(.16, .35),
  ];
  const creel = new THREE.Mesh(new THREE.LatheGeometry(creelProfile, 16), mats.woodLight);
  creel.position.set(-.12, .12, .22);
  creel.castShadow = true;
  raft.add(creel);
  const creelRim = new THREE.Mesh(new THREE.TorusGeometry(.155, .016, 6, 16), ropeMat);
  creelRim.rotation.x = Math.PI / 2;
  creelRim.position.set(-.12, .465, .22);
  raft.add(creelRim);
  const creelMouth = new THREE.Mesh(new THREE.CircleGeometry(.14, 14), mats.darkWood);
  creelMouth.rotation.x = -Math.PI / 2;
  creelMouth.position.set(-.12, .455, .22);
  raft.add(creelMouth);
  return raft;
}

function* generateWorld(scene, { textures = true, quality = 'high' } = {}) {
  const step = (stage, percent, label, detail) => ({ stage, percent, label, detail });
  yield step('mountains', 4, '研墨调青 · 铺展宣绡与江河水脉', '调配石青石绿矿物设色，生成万里长卷底纹与水波着色器…');
  const detailScale = quality === 'low' ? .35 : quality === 'medium' ? .72 : 1;
  seed = 72819;
  const root = new THREE.Group();
  root.name = 'long-scroll-landscape';
  scene.add(root);
  const colliders = [], branches = [], waterMeshes = [], boats = [];
  const mineral = textures ? mineralTexture() : null, river = createRiver(), atmosphere = createAtmosphere();
  const homesteadTex = textures ? createHomesteadTextures() : null;
  const archTex = textures ? getSongArchTextures() : null;
  const boatMaterials = createBoatMaterials();
  const mats = {
    mountain: standard(0xffffff, { vertexColors: true, map: mineral, bumpMap: mineral, bumpScale: .065 }),
    earth: standard(0xffffff, { vertexColors: true, roughness: .94 }),
    rock: standard(0x698574, { map: mineral, bumpMap: mineral, bumpScale: .035 }),
    blueRock: standard(0x3a7b92, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    jadeRock: standard(0x5b917d, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    wood: standard(0x745b3f, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    woodLight: standard(0xad9364, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .020 }),
    darkWood: standard(0x3a4d42, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    roof: standard(0x3a5f56, { side: THREE.DoubleSide, roughness: .80, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .036 }),
    thatch: standard(0xb89f60, { side: THREE.DoubleSide, roughness: .95, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    thatchDark: standard(0x8e7b4b, { side: THREE.DoubleSide, roughness: .97, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    mudWall: standard(0xc9b487, { roughness: .95, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .08 }),
    wattleWall: standard(0xb7a06f, { roughness: .94, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .09 }),
    timber: standard(0x836844, { roughness: .86, map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    slate: standard(0x4a5962, { roughness: .82, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .032 }),
    stoneSlab: standard(0x788583, { roughness: .86, map: archTex?.ashlarMap ?? mineral, bumpMap: archTex?.ashlarBump ?? mineral, bumpScale: .032 }),
    flagstoneRoad: createSongRoadMaterial('flagstone'),
    gravelRoad: createSongRoadMaterial('gravel'),
    dirtRoad: createSongRoadMaterial('dirt'),
    reed: standard(0x7c8a52),
    reedTip: standard(0xc8bc8e),
    wall: standard(0xdcd1b6, { roughness: .88, map: archTex?.plasterMap ?? null, bumpMap: archTex?.plasterMap ?? null, bumpScale: .020 }),
    foliage: standard(0x2f5a43),
    sand: standard(0xb5a476, { roughness: .94, map: mineral, bumpMap: mineral, bumpScale: .025 }),
    window: standard(0x5e583c, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .012 }),
    water: river.material,
  };
  mats.mountain.userData.noCastShadow = true;
  mats.earth.userData.noCastShadow = true;
  applySongMountainShader(mats.mountain, { isEarth: false });
  applySongMountainShader(mats.earth, { isEarth: true });

  root.add(river, atmosphere.clouds);
  waterMeshes.push(river);
  resetStairAuditLog();

  // 废除旧版水平切片 mistPlanes（原 10 张 y=128/150/172m 的 1400×480 水平半透明矩形会在远景海湾拉出笔直半透明带并横切圆锥山体）；
  // 山腰烟岚全权交由 applySongMountainShader 三维曲面连续雾化与高空柔边流云自然呈现！
  const mistPlanes = [];

  function massPalette(index) {
    const a = massSeed(index, 11), b = massSeed(index, 17), c = massSeed(index, 23);
    const warm = new THREE.Color(0xb59863).offsetHSL((a - .5) * .028, (b - .5) * .06, (c - .5) * .05);
    const green = new THREE.Color(0x69915c).offsetHSL((b - .5) * .032, (a - .5) * .07, (c - .5) * .04);
    const jade = new THREE.Color(0x459476).offsetHSL((c - .5) * .028, (a - .5) * .08, (b - .5) * .04);
    const blue = new THREE.Color(0x287696).offsetHSL((a - .5) * .024, (b - .5) * .06, (c - .5) * .035);
    const deep = new THREE.Color(0x1a4c76).offsetHSL((c - .5) * .018, (a - .5) * .05, (b - .5) * .03);
    return { warm, green, jade, blue, deep };
  }

  // =========================================================================
  // Phase A: 统一山川水系地貌构建（所有陆地、山体、半岛、洲渚先入 surfaces 确定真实 groundAt）
  // =========================================================================
  const masses = [
    {
      x: -650, z: -300, rx: 165, rz: 100, height: 67,
      terraces: [
        { x: -642, z: -322, rx: 44, rz: 38, y: 44.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: -640, z: -280, rx: 36, rz: 28, y: 31.0, slopeZ: -.22, slopeX: 0, strength: .94 },
      ],
    },
    { x: -480, z: -270, rx: 105, rz: 105, height: 94 },
    {
      x: -260, z: -240, rx: 110, rz: 110, height: 96,
      terraces: [
        { x: -222, z: -218, rx: 42, rz: 36, y: 52.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: -220, z: -180, rx: 34, rz: 26, y: 38.5, slopeZ: -.22, slopeX: 0, strength: .94 },
        { x: -268, z: -178, rx: 22, rz: 18, y: 28.0, slopeZ: -.08, slopeX: 0, strength: .96 },
      ],
    },
    {
      x: SCENERY.mainPeak[0], z: SCENERY.mainPeak[2], rx: 98, rz: 108, height: SCENERY.mainPeak[1], mainPeak: true,
      terraces: [
        { x: -222, z: -218, rx: 42, rz: 36, y: 52.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: -220, z: -180, rx: 34, rz: 26, y: 38.5, slopeZ: -.22, slopeX: 0, strength: .94 },
      ],
    },
    { x: -95, z: -180, rx: 90, rz: 74, height: 63 },
    { x: -390, z: -145, rx: 82, rz: 50, height: 30 },
    { x: SCENERY.waterfall[0], z: SCENERY.waterfall[2], rx: 119, rz: 110, height: SCENERY.waterfall[1], channel: true },
    {
      x: 570, z: -245, rx: 115, rz: 99, height: 81,
      terraces: [
        { x: 575, z: -245, rx: 42, rz: 36, y: 36.0, slopeZ: -.055, slopeX: 0, strength: .985 },
        { x: 552, z: -198, rx: 22, rz: 18, y: 22.0, slopeZ: -.08, slopeX: 0, strength: .96 },
      ],
    },
    { x: 710, z: -330, rx: 180, rz: 113, height: 72 },
    { x: -820, z: -445, rx: 165, rz: 88, height: 58 },
    { x: -420, z: -450, rx: 160, rz: 80, height: 67 },
    { x: 30, z: -440, rx: 170, rz: 65, height: 31 },
    { x: 285, z: -430, rx: 120, rz: 68, height: 43 },
    { x: 650, z: -470, rx: 195, rz: 60, height: 50 },
    { x: -1110, z: -360, rx: 260, rz: 210, height: 180, alpineFalls: { u: -.10, v: -.26, rU: .14, rV: .115, dirV: 1 } },
    {
      x: -1530, z: -570, rx: 350, rz: 260, height: 260,
      terraces: [
        { x: -1490, z: -445, rx: 58, rz: 48, y: 52.0, slopeZ: -.09, slopeX: .01, strength: .985 },
        { x: -1572, z: -392, rx: 52, rz: 44, y: 29.5, slopeZ: -.11, slopeX: -.01, strength: .98 },
      ],
    },
    { x: -1970, z: -700, rx: 300, rz: 270, height: 350 },
    { x: -2410, z: -620, rx: 390, rz: 310, height: 420, alpineFalls: { u: .08, v: -.24, rU: .13, rV: .11, dirV: 1 } },
    {
      x: -2880, z: -760, rx: 330, rz: 260, height: 300,
      terraces: [
        { x: -2860, z: -565, rx: 48, rz: 42, y: 54.0, slopeZ: -.06, slopeX: 0, strength: .985 },
      ],
    },
    { x: -3190, z: -680, rx: 330, rz: 260, height: 245 },
    { x: -1260, z: -990, rx: 400, rz: 160, height: 240 },
    { x: -2200, z: -1000, rx: 470, rz: 155, height: 220 },
    { x: -2980, z: -1010, rx: 390, rz: 145, height: 190 },
    { x: -2100, z: 760, rx: 290, rz: 215, height: 185 },
    {
      x: -2820, z: 1080, rx: 350, rz: 250, height: 270,
      terraces: [
        { x: -2805, z: 965, rx: 58, rz: 48, y: 46.5, slopeZ: .09, slopeX: -.01, strength: .985 },
      ],
    },
    { x: -3260, z: 1260, rx: 250, rz: 260, height: 175 },
    // Mass 26: 半山古寺与山寺邻舍（内置自然山腰平坡台地，坡脚顺畅入江）
    {
      x: 1100, z: -340, rx: 290, rz: 210, height: 175, streamChannel: true,
      terraces: [
        { x: 1114, z: -230, rx: 68, rz: 54, y: 23.0, slopeZ: -.18, slopeX: -.015, strength: .98 },
        { x: 1106, z: -175, rx: 78, rz: 48, y: 11.5, slopeZ: -.24, slopeX: 0, strength: .92 },
      ],
    },
    {
      x: 1580, z: -540, rx: 360, rz: 250, height: 270,
      terraces: [
        { x: 1555, z: -415, rx: 58, rz: 48, y: 54.5, slopeZ: -.09, slopeX: -.01, strength: .985 },
        { x: 1638, z: -365, rx: 52, rz: 44, y: 28.0, slopeZ: -.11, slopeX: .01, strength: .98 },
      ],
    },
    { x: 2000, z: -660, rx: 330, rz: 270, height: 330 },
    // Mass 29: 东岭山居与临江栈道渡口（内置宽阔山腰缓坡台地与顺坡引道，西侧高耸天池悬瀑避开东坡山居）
    {
      x: 2460, z: -600, rx: 390, rz: 290, height: 470,
      alpineFalls: { u: -.28, v: -.24, rU: .13, rV: .11, dirV: 1 },
      terraces: [
        { x: 2560, z: -423, rx: 82, rz: 76, y: 31.5, slopeZ: -.18, slopeX: -.015, strength: .985 },
        { x: 2552, z: -358, rx: 92, rz: 56, y: 15.2, slopeZ: -.28, slopeX: 0, strength: .94 },
      ],
    },
    { x: 2930, z: -740, rx: 340, rz: 300, height: 370 },
    { x: 3280, z: -930, rx: 290, rz: 210, height: 250 },
    { x: 1390, z: -995, rx: 380, rz: 155, height: 210 },
    { x: 2230, z: -1000, rx: 470, rz: 155, height: 240 },
    { x: 3080, z: -1005, rx: 400, rz: 140, height: 180 },
    { x: 2040, z: 1910, rx: 310, rz: 230, height: 185 },
    { x: 2650, z: 1980, rx: 390, rz: 280, height: 285 },
    { x: 3280, z: 1940, rx: 340, rz: 250, height: 205 },
  ];

  // 北岸山脉鞍部余脉（自然衔接各大主峰，并在 x = -3680 劈开「云门穿山大峡口」贯通南北水道！）
  const northernSaddles = [
    { x: -6400, z: -560, rx: 440, rz: 250, height: 155 },
    {
      x: -5050, z: -620, rx: 460, rz: 260, height: 178,
      terraces: [{ x: -5020, z: -485, rx: 56, rz: 46, y: 38.5, slopeZ: -.09, slopeX: .01, strength: .985 }],
    },
    { x: -4120, z: -590, rx: 330, rz: 250, height: 228 },
    {
      x: -3260, z: -430, rx: 270, rz: 215, height: 215,
      terraces: [{ x: -3445, z: -435, rx: 44, rz: 38, y: 36.0, slopeZ: 0, slopeX: -.11, strength: .98 }],
    },
    {
      x: -800, z: -520, rx: 340, rz: 220, height: 125,
      terraces: [{ x: -642, z: -322, rx: 44, rz: 38, y: 44.0, slopeZ: -.055, slopeX: 0, strength: .985 }],
    },
    {
      x: 1600, z: -560, rx: 390, rz: 240, height: 195,
      terraces: [{ x: 1785, z: -455, rx: 48, rz: 42, y: 42.0, slopeZ: -.06, slopeX: 0, strength: .985 }],
    },
    { x: 3950, z: -680, rx: 460, rz: 260, height: 215 },
    {
      x: 4800, z: -660, rx: 440, rz: 250, height: 165,
      terraces: [
        { x: 4790, z: -520, rx: 56, rz: 46, y: 42.0, slopeZ: -.09, slopeX: 0, strength: .985 },
        { x: 4620, z: -495, rx: 48, rz: 42, y: 38.5, slopeZ: -.06, slopeX: 0, strength: .985 },
      ],
    },
    { x: 6050, z: -740, rx: 470, rz: 250, height: 145 },
    { x: 7200, z: -590, rx: 440, rz: 250, height: 185 },
    // 丹枫赤龙谷 360° 崇山峻岭四面合围峰群（怀抱中央潜龙幽潭 x≈5380, z≈-1555，使其深藏群山腹地而非浮于海面，且避让 x<=4350 与 x>=5850 航线端头）
    { x: 5380, z: -1950, rx: 430, rz: 280, height: 355 },
    { x: 4960, z: -1830, rx: 350, rz: 270, height: 310 },
    { x: 5780, z: -1830, rx: 335, rz: 265, height: 318 },
    { x: 4955, z: -1535, rx: 335, rz: 280, height: 285 },
    { x: 5765, z: -1560, rx: 295, rz: 235, height: 275 },
    { x: 5065, z: -1205, rx: 310, rz: 235, height: 258 },
    { x: 5380, z: -1195, rx: 285, rz: 230, height: 236 },
    { x: 5555, z: -1245, rx: 215, rz: 195, height: 228 },
    { x: 5260, z: -915, rx: 380, rz: 245, height: 215 },
  ];

  let waterfallTerrain, monasteryStreamTerrain;
  const terrainSurfaces = [], alpineWaterfallSurfaces = [];
  masses.push(...scrollBackdropMasses(), ...scrollExtendedMasses(), ...northernSaddles);

  const densityAt = x => {
    const scrollX = worldToScrollX(x);
    const segment = SCROLL_SEGMENTS.find(([from, to]) => scrollX >= from && scrollX < to);
    return segment ? segment[5] : .06;
  };

  const mossPositions = [];
  const halfMassIdx = Math.floor(masses.length / 2);
  for (let i = 0; i < masses.length; i++) {
    if (i === halfMassIdx) {
      yield step('mountains-core', 12, '皴染重峦 · 叠筑千峰竞秀', '刻画矾头主峰、折带岩脉与高山天池冰斗…');
    }
    const mass = masses[i];
    const retries = mass.scrollSegment === undefined ? 1 : 6;
    const atlasIndex = i < 9 || [14, 15, 17, 26, 27, 29, 36].includes(i);
    let made = null;
    for (let attempt = 0; attempt < retries; attempt++) {
      const colliderCount = colliders.length;
      made = terrain(root, { ...mass, seedIndex: i + attempt * 97, palette: massPalette(i) }, mats, colliders, atlasIndex);
      if (mass.pale) paleColorAttribute(made.mesh.geometry, mass.z < -700 ? .32 : .18);
      if (coastlineClosed(made.mesh.geometry)) break;
      root.remove(made.mesh);
      made.mesh.geometry.dispose();
      colliders.length = colliderCount;
      made = null;
    }
    if (made) {
      terrainSurfaces.push(made);
      if (i === 6) waterfallTerrain = made;
      if (i === 26) monasteryStreamTerrain = made;
      if (mass.alpineFalls) alpineWaterfallSurfaces.push(made);
      const segmentDensity = densityAt(mass.x);
      if (!mass.pale && mass.height > 55) {
        const mossCount = Math.round(Math.max(2, Math.min(48, segmentDensity * 330 * detailScale)));
        for (let k = 0; k < mossCount; k++) {
          const angle = massSeed(i, k + 101) * TAU, radius = .18 + massSeed(i, k + 111) * .56;
          const px = mass.x + Math.cos(angle) * radius * mass.rx, pz = mass.z + Math.sin(angle) * radius * mass.rz;
          const baseY = made.heightAt(px, pz);
          if (baseY < mass.height * .36) continue;
          // 采样四邻域最低高程，跳过陡峭网格弦切带并深嵌岩坡，彻底杜绝山腰悬空绿石块！
          const minNeighborY = Math.min(
            baseY,
            made.heightAt(px + 2.4, pz),
            made.heightAt(px - 2.4, pz),
            made.heightAt(px, pz + 2.4),
            made.heightAt(px, pz - 2.4),
          );
          if (baseY - minNeighborY > 1.85) continue;
          const mSize = .48 + massSeed(i, k + 121) * .68;
          mossPositions.push([px, minNeighborY - mSize * .22, pz, mSize]);
        }
      }
    }
  }

  yield step('mountains-far', 20, '远岫横云 · 合拢南北群山屏障', '推远南岸夹江峭壁、北山远黛与四隅山郭…');

  // 南岸远山主脊 + 千峰层叠段夹江峭壁 + 北山山后远黛屏障（合拢南北群山视野）
  const southRidgeSpecs = [
    ...districtSouthRidges(),
    [-2560, 580, 290, 175, 225],
    [-1320, 595, 270, 165, 210],
  ];
  for (let idx = 0; idx < southRidgeSpecs.length; idx++) {
    const [rx, rz, w, d, height] = southRidgeSpecs[idx];
    const isSouthGorgeFalls = rx === -2560 && rz === 580;
    const made = terrain(
      root,
      {
        x: rx,
        z: rz,
        rx: w,
        rz: d,
        height,
        alpineFalls: isSouthGorgeFalls ? { u: -.22, v: .24, rU: .13, rV: .11, dirV: -1 } : null,
        seedIndex: 400 + idx,
        palette: massPalette(Math.round(rx / 100) + 13),
      },
      mats,
      colliders,
      isSouthGorgeFalls,
    );
    if (rz > 980) paleColorAttribute(made.mesh.geometry, .18);
    terrainSurfaces.push(made);
    if (isSouthGorgeFalls) alpineWaterfallSurfaces.push(made);
  }
  for (let idx = 0; idx < NORTHERN_BACKDROP_RIDGES.length; idx++) {
    const [rx, rz, w, d, height] = NORTHERN_BACKDROP_RIDGES[idx];
    const made = terrain(root, { x: rx, z: rz, rx: w, rz: d, height, pale: true, seedIndex: 460 + idx, palette: massPalette(Math.round(rx / 100) + 41) }, mats, colliders, false);
    paleColorAttribute(made.mesh.geometry, .24);
    terrainSurfaces.push(made);
  }

  // 半岛矶头（江湾洲渚段调至双水道之间的洲渚带 z=350..380，绝不堵塞 z=620..720 南支航道）
  const peninsulaSpecs = districtPeninsulas().map(([px, pz, w, d, h]) => {
    if (px > 1600 && px < 4800 && pz > 420) return [px, 365, w * .92, 125, h];
    return [px, pz, w, d, h];
  });
  for (let idx = 0; idx < peninsulaSpecs.length; idx++) {
    const [rx, rz, w, d, height] = peninsulaSpecs[idx];
    const surface = terrain(root, { x: rx, z: rz, rx: w, rz: d, height, seedIndex: 520 + idx, palette: massPalette(Math.round(rx / 100) + 29) }, mats, colliders, false);
    terrainSurfaces.push(surface);
  }

  // 卷首与卷尾四隅远山屏障（真实连续山体取代旧版圆柱圆锥）
  const surroundSpecs = districtEdgeMountains();
  for (let idx = 0; idx < surroundSpecs.length; idx++) {
    const [mx, mz, rx, rz, height] = surroundSpecs[idx];
    const surface = terrain(root, { x: mx, z: mz, rx, rz, height, pale: true, seedIndex: 620 + idx, palette: massPalette(70 + idx) }, mats, colliders, false);
    paleColorAttribute(surface.mesh.geometry, .22);
    terrainSurfaces.push(surface);
  }

  yield step('plains-west', 28, '开疆平畴 · 塑形江南冲积沃野', '开凿九大冲积平原、蜿蜒内河水系与山麓坡积扇…');

  // 广袤冲积大平原与蜿蜒内陆大河（传入全部山脉锚点以塑形“山脚支脉余脉 -> 山前坡积扇 -> 层叠缓丘岗垄”丰富过渡带！）
  const foothillAnchors = terrainSurfaces.map(s => [s.x, s.z, s.rx, s.rz, Math.max(20, s.max[1])]);
  const alluvialPlainSurfaces = [];
  for (let pIdx = 0; pIdx < ALLUVIAL_PLAINS.length; pIdx++) {
    if (pIdx === Math.ceil(ALLUVIAL_PLAINS.length / 2)) {
      yield step('plains-east', 32, '疏浚川泽 · 贯通山阴平川与海门滩涂', '雕琢云朔山台、叠翠等高线梯田与海门渔港岸线…');
    }
    alluvialPlainSurfaces.push(
      buildAlluvialPlainSurface(root, ALLUVIAL_PLAINS[pIdx], mats, colliders, { coastGeometry, coastHeight }, textures, foothillAnchors),
    );
  }

  // 山脊苍松与青绿山石点缀
  const earlyMountainRocks = [];
  terrainSurfaces.filter((surface, index) => surface.components && (index < 9 || (index >= 14 && index < 42))).forEach(surface => {
    surface.components.forEach((p, i) => {
      const px = surface.x + p.x * surface.rx, pz = surface.z + (p.z + .12) * surface.rz;
      const py = surface.heightAt(px, pz);
      if (py > 5) pine(root, px, py - .15, pz, (.75 + random() * .68) * (surface.rx > 200 ? 1.55 : 1), mats, branches);
      if (i === 0 || i === 4) return;
      const xx = surface.x + (p.x + p.sx * .46) * surface.rx, zz = surface.z + (p.z + p.sz * .58) * surface.rz;
      const yy = surface.heightAt(xx, zz), size = 1.4 + random() * 1.5;
      if (yy > 2.5) {
        const cragGeoms = getCragRockGeometries();
        const rock = mesh(root, cragGeoms[i % cragGeoms.length], i % 2 ? mats.blueRock : mats.jadeRock, [xx, yy - size * .36, zz], [size * .95, size * .78, size * 1.35]);
        rock.rotation.y = .3 + i * .72;
        rock.rotation.z = (random() - .5) * .16;
        earlyMountainRocks.push({ mesh: rock, x: xx, z: zz, size });
      }
    });
  });

  yield step('islands', 37, '烟波洲渚 · 点染江心沙洲与瀑布飞泉', '生成五十二处沙洲群岛与百米高山悬瀑水网…');
  // 32 处核心洲渚（精确承接既有桥村、水磨、长桥与四大聚落）
  const shores = [
    [-390, -50, 61, 44], [-260, -45, 31, 25], [-445, -96, 46, 28], [-80, -104, 42, 22], [92, -60, 73, 25], [183, -84, 28, 16],
    [-600, 185, 85, 35], [560, 180, 95, 37], [685, 230, 67, 22],
    [-1120, 70, 104, 47], [-1430, 280, 150, 85], [-1730, 410, 175, 90], [-1980, 180, 100, 48], [-2300, 390, 170, 70], [-2650, 120, 120, 55], [-3070, 320, 155, 80],
    [-1860, 540, 76, 29], [-1550, 470, 63, 28], [-2170, 460, 87, 33], [-1260, 540, 72, 30], [-2700, 520, 85, 32],
    [1120, 105, 116, 54], [1490, 300, 150, 86], [1760, 140, 95, 42], [2040, 340, 166, 80], [2380, 110, 120, 50], [2700, 400, 160, 84], [3130, 200, 145, 75],
    [1710, 470, 80, 33], [2250, 550, 70, 27], [2920, 560, 85, 35], [1230, 620, 85, 34],
  ];

  // 按七大区段水系章法有机布置洲渚（卷首与平阔段彻底敞开 650~1100m 浩荡大江主航道！）
  const generatedShores = [
    // 卷首水口：洲渚退居南侧沙湾(z≈470..530)，令 z∈[-200,400] 成为浩浩汤汤的开阔大江！
    [-8750, 480, 110, 48, 2.0], [-7950, 510, 122, 52, 2.8], [-6680, 470, 105, 45, 2.2],
    // 江天渔村：主江与南支航道(z≈540..660)之间的错落渔浦群岛（避开 x=-3680 云门穿山水道南口！）
    [-6080, 340, 145, 68, 4.2], [-5620, 415, 125, 58, 2.6], [-5120, 355, 155, 72, 5.0],
    [-4640, 420, 132, 62, 3.2], [-4180, 345, 148, 66, 4.4], [-3390, 415, 126, 56, 2.8],
    // 江湾洲渚东段(3350..4680)：延续双水道洲渚链，南侧留通畅内河(z≈615..725)
    [3480, 260, 138, 64, 3.8], [3690, 475, 112, 50, 2.2], [3980, 335, 152, 72, 4.8],
    [4290, 485, 108, 48, 2.0], [4560, 310, 135, 62, 3.4],
    // 平阔烟波(4800..7200)：江心完全留白，仅在南岸远水天际点缀两叶孤屿（「大江浩渺、一苇横江」）
    [5580, 890, 68, 30, 6.5], [6480, 920, 62, 28, 5.8],
    // 卷尾人家(7200..9000)：山环水抱田园洲渚，承接归山村落
    [7420, 265, 142, 68, 2.8], [7860, 355, 158, 76, 3.6], [8320, 240, 136, 64, 2.5], [8760, 340, 148, 70, 3.2],
  ];

  const islandSurfaces = [
    ...shores.map(([x, z, rx, rz]) => island(root, x, z, rx, rz, mats, colliders, 0)),
    ...generatedShores.map(([x, z, rx, rz, relief = 0]) => island(root, x, z, rx, rz, mats, colliders, relief)),
  ];

  // 东邪「东海桃花岛」奇门落英秘岛（孤悬画卷极东无边大海，720m × 540m 宏阔海岛，x=10420, z=180，四望沧海无际！）
  const peachBlossomSurface = island(root, 10420, 180, 360, 270, mats, colliders, 24.5);

  // 所有山脉、广袤平原与岛屿全部汇总为统一权威地形表 surfaces（附 512m 空间网格加速，令百万次高程采样提速 30 倍）！
  const surfaces = [...terrainSurfaces, ...alluvialPlainSurfaces, ...islandSurfaces, peachBlossomSurface];
  const SURFACE_CELL = 512;
  const surfaceBuckets = new Map();
  for (const surface of surfaces) {
    const cx0 = Math.floor(surface.min[0] / SURFACE_CELL);
    const cx1 = Math.floor(surface.max[0] / SURFACE_CELL);
    const cz0 = Math.floor(surface.min[2] / SURFACE_CELL);
    const cz1 = Math.floor(surface.max[2] / SURFACE_CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = cx * 8192 + cz;
        let list = surfaceBuckets.get(key);
        if (!list) { list = []; surfaceBuckets.set(key, list); }
        list.push(surface);
      }
    }
  }
  const groundAt = (x, z) => {
    let height = -.32;
    const list = surfaceBuckets.get(Math.floor(x / SURFACE_CELL) * 8192 + Math.floor(z / SURFACE_CELL));
    if (!list) return height;
    for (let i = 0; i < list.length; i++) {
      const surface = list[i];
      if (x >= surface.min[0] && x <= surface.max[0] && z >= surface.min[2] && z <= surface.max[2]) {
        const h = surface.heightAt(x, z);
        if (h > height) height = h;
      }
    }
    return height;
  };

  // 预先追踪全卷每一条瀑布溪涧与高山天池湖域并挂载到 groundAt，确保任何房屋、水磨与农家大院绝不侵占瀑布溪流！
  const waterfallStreams = [];
  const waterfallTarns = [];
  if (waterfallTerrain?.channelPoints?.length) {
    waterfallStreams.push({ points: waterfallTerrain.channelPoints, halfWidth: 5.5 });
  }
  if (monasteryStreamTerrain?.channelPoints?.length) {
    waterfallStreams.push({ points: monasteryStreamTerrain.channelPoints, halfWidth: 5.5 });
  }
  [waterfallTerrain, monasteryStreamTerrain, ...alpineWaterfallSurfaces].forEach(surf => {
    if (!surf?.tarnSpec) return;
    const ts = surf.tarnSpec;
    waterfallTarns.push({
      cx: surf.x + ts.u * surf.rx,
      cz: surf.z + ts.v * surf.rz,
      rx: surf.rx * ts.rU + 12,
      rz: surf.rz * ts.rV + 12,
    });
  });
  const alpineWaterfallPaths = alpineWaterfallSurfaces.map(surf => {
    if (!surf?.channelPoints || surf.channelPoints.length < 4) return null;
    const dirZ = surf.tarnSpec?.dirV ?? 1;
    const rawPts = [];
    let prevY = Infinity;
    for (const [px, , pz] of surf.channelPoints) {
      const g = groundAt(px, pz);
      if (g <= -.12 && rawPts.length >= 3) {
        rawPts.push([px, .04, pz]);
        prevY = .04;
        break;
      }
      const nextY = Math.min(prevY - .04, Math.max(.08, g + .24));
      rawPts.push([px, nextY, pz]);
      prevY = nextY;
    }
    for (let step = 0; step < 140 && prevY > .10; step++) {
      const last = rawPts.at(-1);
      let best = null;
      for (let s = 0; s < 17; s++) {
        const ang = (s / 16 - .5) * Math.PI * 1.15;
        const nx = last[0] + Math.sin(ang) * 2.8;
        const nz = last[2] + Math.cos(ang) * dirZ * 2.8;
        const ng = groundAt(nx, nz);
        if (!best || ng < best[3]) best = [nx, Math.max(.04, Math.min(prevY - .03, ng + .22)), nz, ng];
      }
      if (!best || best[3] > prevY + .35) break;
      rawPts.push([best[0], best[1], best[2]]);
      prevY = best[1];
      if (best[3] <= -.10) {
        rawPts[rawPts.length - 1][1] = .04;
        prevY = .04;
        break;
      }
    }
    if (rawPts.length < 6 || rawPts.at(-1)[1] > .8) return null;
    waterfallStreams.push({ points: rawPts, halfWidth: 6.5 });
    return rawPts;
  });
  groundAt.waterfallStreams = waterfallStreams;
  groundAt.isNearWaterfall = (px, pz, pad = 9.0) => {
    for (const tarn of waterfallTarns) {
      const ux = (px - tarn.cx) / (tarn.rx + pad);
      const uz = (pz - tarn.cz) / (tarn.rz + pad);
      if (ux * ux + uz * uz <= 1) return true;
    }
    for (const stream of waterfallStreams) {
      const pts = stream?.points;
      if (!pts || pts.length < 2) continue;
      const limitSq = ((stream.halfWidth ?? 5.5) + pad) ** 2;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0], az = pts[i - 1][2];
        const bx = pts[i][0], bz = pts[i][2];
        const vx = bx - ax, vz = bz - az;
        const lenSq = vx * vx + vz * vz || 1e-6;
        const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq));
        const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
        if (dx * dx + dz * dz < limitSq) return true;
      }
    }
    return false;
  };

  // 水田与硬质铺装禁草空间哈希索引（供草甸、野花、林木与村落植被 O(1) 查询，彻底杜绝稻田与道路长草！）
  const paddyPlots = [];
  const paddyBuckets = new Map();
  const PADDY_CELL = 24;
  const pointInTri2D = (px, pz, ax, az, bx, bz, cx, cz) => {
    const d1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz);
    const d2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz);
    const d3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
    const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
    const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
    return !(hasNeg && hasPos);
  };
  const distSqToSeg2D = (px, pz, ax, az, bx, bz) => {
    const vx = bx - ax, vz = bz - az;
    const l2 = vx * vx + vz * vz || 1e-6;
    const t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / l2));
    const dx = px - (ax + vx * t), dz = pz - (az + vz * t);
    return dx * dx + dz * dz;
  };
  groundAt.paddyPlots = paddyPlots;
  groundAt.addPaddyPlot = (q00, q10, q11, q01, maybeYaw = 0) => {
    if (!Array.isArray(q00)) {
      const cx0 = Number(q00), cz0 = Number(q10);
      const hw = Number(q11) || 8, hd = Number(q01) || 8;
      if (!Number.isFinite(cx0) || !Number.isFinite(cz0)) return;
      const ca = Math.cos(maybeYaw || 0), sa = Math.sin(maybeYaw || 0);
      const rot = (lx, lz) => [cx0 + lx * ca - lz * sa, cz0 + lx * sa + lz * ca];
      q00 = rot(-hw, -hd);
      q10 = rot(hw, -hd);
      q11 = rot(hw, hd);
      q01 = rot(-hw, hd);
    }
    if (!Array.isArray(q00) || !Array.isArray(q10) || !Array.isArray(q11) || !Array.isArray(q01)) return;
    const minX = Math.min(q00[0], q10[0], q11[0], q01[0]);
    const maxX = Math.max(q00[0], q10[0], q11[0], q01[0]);
    const minZ = Math.min(q00[1], q10[1], q11[1], q01[1]);
    const maxZ = Math.max(q00[1], q10[1], q11[1], q01[1]);
    if (!Number.isFinite(minX) || !Number.isFinite(maxZ)) return;
    const cx = (q00[0] + q10[0] + q11[0] + q01[0]) * 0.25;
    const cz = (q00[1] + q10[1] + q11[1] + q01[1]) * 0.25;
    const y = groundAt(cx, cz);
    const plot = { q: [q00, q10, q11, q01], minX, maxX, minZ, maxZ, cx, y, cz };
    paddyPlots.push(plot);
    const c0 = Math.floor((minX - 3) / PADDY_CELL), c1 = Math.floor((maxX + 3) / PADDY_CELL);
    const r0 = Math.floor((minZ - 3) / PADDY_CELL), r1 = Math.floor((maxZ + 3) / PADDY_CELL);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = `${c},${r}`;
        let list = paddyBuckets.get(key);
        if (!list) { list = []; paddyBuckets.set(key, list); }
        list.push(plot);
      }
    }
  };
  groundAt.isInPaddy = (px, pz, margin = 1.25) => {
    const key = `${Math.floor(px / PADDY_CELL)},${Math.floor(pz / PADDY_CELL)}`;
    const list = paddyBuckets.get(key);
    if (!list) return false;
    const mSq = margin * margin;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (px < p.minX - margin || px > p.maxX + margin || pz < p.minZ - margin || pz > p.maxZ + margin) continue;
      const [a, b, c, d] = p.q;
      if (
        pointInTri2D(px, pz, a[0], a[1], b[0], b[1], c[0], c[1]) ||
        pointInTri2D(px, pz, a[0], a[1], c[0], c[1], d[0], d[1])
      ) return true;
      if (margin > 0) {
        if (
          distSqToSeg2D(px, pz, a[0], a[1], b[0], b[1]) <= mSq ||
          distSqToSeg2D(px, pz, b[0], b[1], c[0], c[1]) <= mSq ||
          distSqToSeg2D(px, pz, c[0], c[1], d[0], d[1]) <= mSq ||
          distSqToSeg2D(px, pz, d[0], d[1], a[0], a[1]) <= mSq
        ) return true;
      }
    }
    return false;
  };

  const pavedZones = [];
  const pavedBuckets = new Map();
  const PAVED_CELL = 24;
  groundAt.pavedZones = pavedZones;
  groundAt.addPavedZone = (minX, maxX, minZ, maxZ) => {
    const loX = Math.min(minX, maxX), hiX = Math.max(minX, maxX);
    const loZ = Math.min(minZ, maxZ), hiZ = Math.max(minZ, maxZ);
    const zone = { minX: loX, maxX: hiX, minZ: loZ, maxZ: hiZ };
    pavedZones.push(zone);
    const c0 = Math.floor((loX - 3) / PAVED_CELL), c1 = Math.floor((hiX + 3) / PAVED_CELL);
    const r0 = Math.floor((loZ - 3) / PAVED_CELL), r1 = Math.floor((hiZ + 3) / PAVED_CELL);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const key = `${c},${r}`;
        let list = pavedBuckets.get(key);
        if (!list) { list = []; pavedBuckets.set(key, list); }
        list.push(zone);
      }
    }
  };
  groundAt.isInPavedZone = (px, pz, margin = 0.85) => {
    const key = `${Math.floor(px / PAVED_CELL)},${Math.floor(pz / PAVED_CELL)}`;
    const list = pavedBuckets.get(key);
    if (!list) return false;
    for (let i = 0; i < list.length; i++) {
      const z = list[i];
      if (px >= z.minX - margin && px <= z.maxX + margin && pz >= z.minZ - margin && pz <= z.maxZ + margin) return true;
    }
    return false;
  };

  // 水际烟波拍岸与岛岸植被
  const shoreMaterial = createShorelineMaterial(mats.water.uniforms.time);
  const shoreNoise = value => { const n = Math.sin(value * 12.9898 + 7.71) * 43758.5453; return n - Math.floor(n); };
  for (const surface of islandSurfaces) {
    shoreline(root, surface, shoreMaterial);
    const count = surface.x === 92 ? 12 : Math.max(6, Math.round(surface.rx * .12));
    for (let i = 0; i < Math.max(2, Math.round(count * detailScale)); i++) {
      const px = surface.x + (random() - .5) * surface.rx * 1.25, pz = surface.z + (random() - .5) * surface.rz * .82;
      const py = groundAt(px, pz);
      if (py > .85) pine(root, px, py - .04, pz, .72 + random() * 1.1, mats, branches);
    }
  }
  shoreline(root, peachBlossomSurface, shoreMaterial);

  // 苔点实例化（北宋攒点山林灌丛与苍苔叶簇，0 多面体石球！）
  if (mossPositions.length > 0) {
    const mPos = [], mCol = [], mIdx = [];
    const cRoot = new THREE.Color(0x1b3728);
    const cMid = new THREE.Color(0x2d583d);
    const cTip = new THREE.Color(0x528255);
    const cTmp = new THREE.Color();
    for (let b = 0; b < 11; b++) {
      const a = (b / 11) * TAU + (b % 2) * 0.19;
      const tilt = 0.34 + (b % 3) * 0.24;
      const ca = Math.cos(a), sa = Math.sin(a);
      const len = 0.88 + (b % 4) * 0.14;
      const hw = 0.24;
      const px = -sa * hw, pz = ca * hw;
      const v0 = mPos.length / 3;
      mPos.push(
        ca * 0.10 - px * 0.65, -0.18, sa * 0.10 - pz * 0.65,
        ca * 0.10 + px * 0.65, -0.18, sa * 0.10 + pz * 0.65,
        ca * len * 0.56 - px, len * Math.cos(tilt) * 0.58, sa * len * 0.56 - pz,
        ca * len * 0.56 + px, len * Math.cos(tilt) * 0.58, sa * len * 0.56 + pz,
        ca * len * Math.sin(tilt + 0.35), len * Math.cos(tilt * 0.82), sa * len * Math.sin(tilt + 0.35),
      );
      cTmp.copy(cMid).lerp(cTip, (b % 3) * 0.35);
      mCol.push(
        cRoot.r, cRoot.g, cRoot.b,
        cRoot.r, cRoot.g, cRoot.b,
        cMid.r, cMid.g, cMid.b,
        cMid.r, cMid.g, cMid.b,
        cTmp.r, cTmp.g, cTmp.b,
      );
      mIdx.push(v0, v0 + 1, v0 + 3, v0, v0 + 3, v0 + 2, v0 + 2, v0 + 3, v0 + 4);
    }
    const mossGeometry = new THREE.BufferGeometry();
    mossGeometry.setAttribute('position', new THREE.Float32BufferAttribute(mPos, 3));
    mossGeometry.setAttribute('color', new THREE.Float32BufferAttribute(mCol, 3));
    mossGeometry.setIndex(mIdx);
    mossGeometry.computeVertexNormals();
    const mossMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: .90,
      side: THREE.DoubleSide,
    });
    const moss = new THREE.InstancedMesh(mossGeometry, mossMaterial, mossPositions.length);
    const mossMatrix = new THREE.Matrix4();
    const mossQuat = new THREE.Quaternion();
    const mossUp = new THREE.Vector3(0, 1, 0);
    mossPositions.forEach(([x, y, z, size], index) => {
      mossQuat.setFromAxisAngle(mossUp, (index * 2.39996) % TAU);
      mossMatrix.compose(new THREE.Vector3(x, y + size * 0.08, z), mossQuat, new THREE.Vector3(size * 1.12, size * .88, size * 1.12));
      moss.setMatrixAt(index, mossMatrix);
    });
    moss.instanceMatrix.needsUpdate = true;
    moss.name = 'painted-moss-dots';
    root.add(moss);
  }

  // 分区生态植被（苍松、潇湘修竹、浅滩荻芦，全部严格检验真实 groundAt 高程）
  // 分区生态植被（苍松、潇湘修竹 + 移植自 What the water keeps 的 14 羽芒荻芦花穗、天鹅绒香蒲与黄菖蒲）
  const waterfrontTime = uniform(0);
  const waterfrontFlora = createWaterfrontFlora({
    root,
    groundAt,
    islandSurfaces,
    plains: ALLUVIAL_PLAINS,
    detailScale,
    timeUniform: waterfrontTime,
  });
  {
    const vegetationZones = [[-9600, -4300, 'pine'], [-4300, -400, 'bamboo'], [-400, 3400, 'reed'], [3400, 9600, 'mixed']];
    const vegetationAt = x => vegetationZones.find(([from, to]) => x >= from && x < to)?.[2] ?? 'mixed';
    const addBambooClump = (x, z, s) => addSongBambooClump(root, x, z, s, mats, groundAt, detailScale);
    const addReedClump = (x, z, s) => {
      const count = Math.max(4, Math.round((8 + shoreNoise(s) * 6) * detailScale));
      for (let k = 0; k < count; k++) {
        const px = x + (shoreNoise(s + k * 3) - .5) * 7, pz = z + (shoreNoise(s + k * 5) - .5) * 7;
        const ground = groundAt(px, pz);
        if (ground > .22 || ground < -.55) continue;
        const height = 1.7 + shoreNoise(s + k * 7) * 1.5;
        const lean = (shoreNoise(s + k * 9) - .5) * .32;
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(.032, .052, height * .82, 4), mats.reed);
        stalk.name = 'reed-stalk';
        stalk.position.set(px, .12 + height * .41, pz);
        stalk.rotation.z = lean;
        root.add(stalk);
        if (k % 3 === 0) {
          const head = new THREE.Mesh(new THREE.ConeGeometry(.068, height * .3, 4), mats.reedTip);
          head.name = 'reed-head';
          head.position.set(px + lean * .18, .12 + height * .88, pz);
          head.rotation.z = lean;
          root.add(head);
        }
      }
    };
    islandSurfaces.forEach((surface, index) => {
      const zone = vegetationAt(surface.x);
      for (let k = 0; k < Math.max(2, Math.round(7 * detailScale)); k++) {
        const radius = zone === 'reed' ? .92 + shoreNoise(index * 13 + k) * .12 : .52 + shoreNoise(index * 11 + k) * .3;
        const angle = shoreNoise(index * 7 + k) * TAU;
        const px = surface.x + Math.cos(angle) * surface.rx * radius, pz = surface.z + Math.sin(angle) * surface.rz * radius;
        const ground = groundAt(px, pz);
        if (zone === 'pine' || zone === 'mixed') {
          if (ground > 1.15) pine(root, px, ground - .08, pz, .95 + shoreNoise(index * 13 + k) * .75, mats, branches);
        } else if (zone === 'bamboo') {
          if (ground > .85) addBambooClump(px, pz, index * 19 + k);
        } else if (ground < .22 && ground > -.5) {
          addReedClump(px, pz, index * 23 + k);
        }
      }
    });
  }

  // =========================================================================
  // Phase B: 人文村落、桥梁码头、镜面水田、舟楫航标与精雕宋代点景人物动物
  // =========================================================================
  const settlements = [[-1430, 280], [-1730, 410], [1490, 300], [2700, 400]];
  const roads = [];
  groundAt.roadsRef = roads;
  const collisionGuard = createWorldCollisionGuard({ roads });
  groundAt.collisionGuard = collisionGuard;
  const roadCorridorGuard = createRoadCorridorGuard({
    cellSize: 24,
    waterCheck: (x, z) => groundAt(x, z) < 0.32,
  });
  groundAt.roadCorridorGuard = roadCorridorGuard;
  function road(points, width = 2.4) {
    const sampled = [];
    for (let i = 1; i < points.length; i++) {
      const segLen = Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
      const steps = Math.max(12, Math.ceil(segLen / 1.5));
      for (let j = 0; j < steps; j++) {
        const t = j / steps, x = THREE.MathUtils.lerp(points[i - 1][0], points[i][0], t), z = THREE.MathUtils.lerp(points[i - 1][1], points[i][1], t);
        sampled.push([x, groundAt(x, z) + .035, z]);
      }
    }
    const last = points.at(-1);
    sampled.push([last[0], groundAt(...last) + .035, last[1]]);
    const roadMat = width >= 2.5 ? mats.gravelRoad : mats.dirtRoad;
    const roadMesh = ribbon(root, sampled, width, roadMat);
    roads.push({ mesh: roadMesh, samples: sampled, width });
    collisionGuard.syncRoads();
    return roadMesh;
  }
  road([[-428, -34], [-411, -34], [-398, -31], [-385, -36], [-367, -35]], 2.6);
  road([[-393, -75], [-396, -61], [-392, -47], [-391, -32], [-390, -20]], 2.0);
  road([[-255, -35], [-246, -45], [-253, -54]], 2.2);
  road([[-392, -47], [-384, -52], [-374, -54], [-365, -52]], 1.35);
  road([[-396, -61], [-398, -68], [-400, -69]], 1.2);
  for (const [x, z] of settlements) {
    road([[x - 42, z - 6], [x + 26, z - 6], [x + 40.5, z + 1.0]], 3.1);
    road([[x - 4, z - 31], [x - 4, z + 30]], 2.6);
  }
  road([[1525, 294], [1542, 280], [1560, 270]], 3);
  road([[1720, 155], [1745, 145], [1770, 140]], 3);

  const buildings = [];
  groundAt.buildingsRef = buildings;
  const bridgeVillageVariants = [0, 1, 2, 5, 3, 6, 1, 4, 7, 2, 8, 9];
  const bridgeVillage = [[-416, -44, 1.04, .12], [-402, -45, .87, -.13], [-376, -46, 1.07, .17], [-366, -56.4, .95, -.12], [-381, -62, 1.12, .14], [-371, -72, .86, -.17], [-400, -72.6, .96, .11], [-414, -65, .98, -.10], [-423, -55, .83, .18], [-381, -75, .90, .08], [-428, -39.6, .81, -.14], [-405, -58, .93, .20]];
  bridgeVillage.forEach(([x, z, size, angle], idx) => {
    let placed = null;
    try {
      placed = house(root, x, z, size, mats, colliders, groundAt, angle, .5, bridgeVillageVariants[idx]);
    } catch {
      for (let r = 1.0; r <= 9.0 && !placed; r += 1.0) {
        for (let aStep = 0; aStep < 12 && !placed; aStep++) {
          const a = (aStep / 12) * TAU;
          try {
            placed = house(root, x + Math.cos(a) * r, z + Math.sin(a) * r, size, mats, colliders, groundAt, angle, .5, bridgeVillageVariants[idx]);
          } catch {}
        }
      }
    }
    if (placed) buildings.push(placed);
  });
  for (const [hx, hz, hs] of [[-429, -62, .95], [-363, -67, 1.02]]) {
    const hg = groundAt(hx, hz);
    if (hg > .9) {
      buildAuthenticHaystack(root, hx, hg, hz, hs, mats, { mesh, beam });
    }
  }
  for (let i = 0; i < 7; i++) {
    try {
      buildings.push(house(root, 534 + i * 6.8, 177 + (i % 2) * 7.5, .76 + random() * .22, mats, colliders, groundAt, .22 + (i % 3 - 1) * .12, .5, [1, 2, 0, 5, 6, 7, 4][i]));
    } catch {}
  }
  for (let i = 0; i < 5; i++) {
    try {
      buildings.push(house(root, 76 + i * 7.2, -59 + (i % 2) * 5.2, .62 + random() * .18, mats, colliders, groundAt, -.28, .5, [1, 6, 0, 2, 5][i]));
    } catch {}
  }
  const settlementVariants = [1, 0, 2, 5, 6, 4, 7, 1, 8, 3, 2, 9, 5, 6, 0, 1, 7, 2];
  for (const [cx, cz] of settlements) {
    // 18 栋紧凑聚族民居（严格避开 z=cz-6 与 x=cx-4 十字主街，茅瓦相间、街巷绵密）
    const homes = [
      [-38, -15], [-28, -14], [-18, -15], [5, -15], [15, -14], [25, -15], [35, -16],
      [-36, 4], [-26, 5], [-15, 4], [5, 4], [15, 5], [26, 4], [36, 6],
      [-31, -24], [19, -24], [-24, 16], [18, 16],
    ];
    for (let i = 0; i < homes.length; i++) {
      const [dx, dz] = homes[i], x = cx + dx, z = cz + dz;
      try {
        buildings.push(house(root, x, z, .84 + random() * .26, mats, colliders, groundAt, (random() - .5) * .32, .5, settlementVariants[i % settlementVariants.length]));
      } catch {}
    }
    for (const [hdx, hdz] of [[-44, -14], [42, -14], [-34, 18], [29, 17]]) {
      const hx = cx + hdx, hz = cz + hdz, hg = groundAt(hx, hz);
      if (hg > .95) {
        buildAuthenticHaystack(root, hx, hg, hz, 1.0, mats, { mesh, beam });
      }
    }
    pavilion(root, cx + 47, cz + 4, 1.3, mats, colliders, groundAt);
  }

  const distantBridges = [distantBridge(root, [1560, 270], [1720, 155], mats, colliders, groundAt)];

  const wfMatsMain = getWaterfrontPropMaterials(mats);
  const pilingWaterPoints = [];
  const bridge = new THREE.Group();
  root.add(bridge);
  const bx = SCENERY.bridge.x, bz = SCENERY.bridge.z, bh = 6.4;
  const entranceX = [-367, -255], entrances = entranceX.map(x => [x, groundAt(x, bz) + .05, bz]);
  const heightAt = x => (x < -335 ? THREE.MathUtils.lerp(entrances[0][1], bh, (x - entranceX[0]) / (-335 - entranceX[0])) : x > -285 ? THREE.MathUtils.lerp(bh, entrances[1][1], (x + 285) / (entranceX[1] + 285)) : bh);
  const bridgeSamples = Array.from({ length: 57 }, (_, i) => {
    const x = THREE.MathUtils.lerp(...entranceX, i / 56);
    return [x, heightAt(x), bz];
  });
  const bridgeDeck = ribbon(bridge, bridgeSamples, 3.8, mats.woodLight);
  bridgeDeck.name = 'bridge-deck';
  const pierFeet = [];
  for (let i = 1; i < bridgeSamples.length; i++) {
    const a = bridgeSamples[i - 1], b = bridgeSamples[i], length = V(b).distanceTo(V(a));
    const midX = (a[0] + b[0]) / 2, midY = (a[1] + b[1]) / 2;
    const pitchZ = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const slab = box(bridge, [length, .28, 3.8], [midX, midY - .14, bz], mats.wood);
    slab.rotation.z = pitchZ;
    colliders.push({ type: 'box', min: [a[0], Math.min(a[1], b[1]) - .28, bz - 1.9], max: [b[0], Math.max(a[1], b[1]), bz + 1.9] });
    // 风化横铺木板肌理与桥侧双纵梁（置于 root 上，严格保持 bridge 中心桥洞净高 bh - 0.28 不变）
    for (let s = 0; s < 3; s++) {
      const st = (s + .5) / 3;
      const sx = THREE.MathUtils.lerp(a[0], b[0], st), sy = THREE.MathUtils.lerp(a[1], b[1], st);
      const slat = box(root, [length * .29, .08, 3.92 + ((i + s) % 3 - 1) * .06], [sx, sy - .06, bz], (i + s) % 2 ? mats.wood : (mats.timber ?? mats.woodLight));
      slat.rotation.z = pitchZ;
    }
    for (const zBeam of [bz - 1.56, bz + 1.56]) {
      beam(root, [a[0], a[1] - .31, zBeam], [b[0], b[1] - .31, zBeam], .085, mats.darkWood, 6);
    }
  }
  for (const x of [-325, -295]) {
    for (const z of [bz - 1.3, bz + 1.3]) {
      if (groundAt(x, z) > .05) throw new Error('桥墩必须位于水道内');
      const foot = [x, -.45, z];
      pierFeet.push(foot);
      pilingWaterPoints.push([x, 0, z, .23]);
      beam(bridge, foot, [x, bh - .28, z], .22, mats.darkWood);
      beam(root, [x, -.45, z], [x, .42, z], .245, wfMatsMain.wetMossTimber, 8);
      colliders.push({ type: 'box', min: [x - .22, -.45, z - .22], max: [x + .22, bh - .28, z + .22] });
      beam(bridge, [x - 3, bh - .3, z], [x, bh - 2.3, z], .13, mats.wood);
      beam(bridge, [x + 3, bh - .3, z], [x, bh - 2.3, z], .13, mats.wood);
    }
    // 桥墩横向交叉剪刀撑
    beam(root, [x, .55, bz - 1.28], [x, bh - 1.1, bz + 1.28], .075, mats.wood, 6);
    beam(root, [x, .55, bz + 1.28], [x, bh - 1.1, bz - 1.28], .075, mats.wood, 6);
  }
  for (const side of [-1, 1]) {
    const rail = bridgeSamples.map(([x, y, z]) => [x, y + 1.05, z + side * 1.75]);
    for (let i = 0; i < rail.length; i += 2) {
      beam(bridge, [rail[i][0], rail[i][1] - 1.05, rail[i][2]], rail[i], .055, mats.darkWood);
      if (i + 2 < rail.length) {
        addCatenaryRope(
          root,
          [rail[i][0], rail[i][1] - .36, rail[i][2]],
          [rail[i + 2][0], rail[i + 2][1] - .36, rail[i + 2][2]],
          .10,
          .018,
          wfMatsMain.hempRope,
          5,
        );
      }
    }
    for (let i = 1; i < rail.length; i++) {
      beam(bridge, rail[i - 1], rail[i], .065, mats.wood);
      beam(bridge, rail[i - 1].map((v, a) => (a === 1 ? v - .55 : v)), rail[i].map((v, a) => (a === 1 ? v - .55 : v)), .035, mats.wood);
    }
  }
  // 桥侧斜探叉木垂挂竹编鱼篓与桥头弯钩风灯
  for (const [tx, sideZ] of [[-336, 1], [-322, -1], [-298, 1], [-282, -1]]) {
    addHangingCrookTrap(root, tx, heightAt(tx), bz + sideZ * 1.82, 0, sideZ, mats);
  }
  addSwanNeckDockLantern(root, -363, heightAt(-363), bz + 1.82, -.35, .94, mats, true);
  addSwanNeckDockLantern(root, -259, heightAt(-259), bz - 1.82, .35, -.94, mats, false);
  for (const x of [bx - 2.5, bx + 2.5]) for (const z of [bz - 1.4, bz + 1.4]) beam(bridge, [x, bh, z], [x, bh + 3.64, z], .11, mats.darkWood);
  for (const z of [bz - 1.4, bz + 1.4]) beam(bridge, [bx - 2.6, bh + 3.55, z], [bx + 2.6, bh + 3.55, z], .12, mats.darkWood);
  for (const x of [bx - 2.5, bx + 2.5]) beam(bridge, [x, bh + 3.55, bz - 1.5], [x, bh + 3.55, bz + 1.5], .10, mats.darkWood);
  roof(bridge, 6.5, 5.4, 1.5, [bx, bh + 3.3, bz], mats);

  const dockEntrance = [-390, groundAt(-390, -20) + .05, -20], dockEnd = [-390, 1.92, 12];
  const dockSamples = Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    return [-390, THREE.MathUtils.lerp(dockEntrance[1], dockEnd[1], t), THREE.MathUtils.lerp(-20, 12, t)];
  });
  const dockDeck = ribbon(root, dockSamples, 3.5, mats.woodLight);
  dockDeck.name = 'dock-deck';
  for (let i = 1; i < dockSamples.length; i++) {
    const a = dockSamples[i - 1], b = dockSamples[i], length = V(b).distanceTo(V(a));
    const pitchX = -Math.atan2(b[1] - a[1], b[2] - a[2]);
    const plank = box(root, [3.5, .20, length], [-390, (a[1] + b[1]) / 2 - .11, (a[2] + b[2]) / 2], mats.wood);
    plank.rotation.x = pitchX;
    // 风化错落横铺木板条与两侧承重夹桩纵梁（复刻 What the water keeps 栈桥质感）
    for (let s = 0; s < 3; s++) {
      const st = (s + .5) / 3;
      const sy = THREE.MathUtils.lerp(a[1], b[1], st), sz = THREE.MathUtils.lerp(a[2], b[2], st);
      const slat = box(root, [3.62 + ((i + s) % 3 - 1) * .09, .075, length * .29], [-390 + ((i + s) % 2 ? .02 : -.02), sy - .045, sz], (i + s) % 2 ? mats.wood : (mats.timber ?? mats.woodLight));
      slat.rotation.x = pitchX;
    }
    for (const xWale of [-391.68, -388.32]) {
      beam(root, [xWale, a[1] - .24, a[2]], [xWale, b[1] - .24, b[2]], .075, mats.darkWood, 6);
    }
  }
  for (let z = -4; z <= 12; z += 8) for (const x of [-391.5, -388.5]) beam(root, [x, -.5, z], [x, 1.96, z], .12, mats.darkWood);
  for (let z = -8; z <= 12; z += 5) {
    const inWater = groundAt(-390, z) < .10;
    const deckYHere = THREE.MathUtils.lerp(dockEntrance[1], dockEnd[1], (z + 20) / 32);
    for (const x of [-391.55, -388.45]) {
      const topY = z === 12 ? 2.68 : deckYHere + .32;
      if (z >= 7) {
        addRopeWrappedBollard(root, x, -.65, topY, z, .135, mats);
      } else {
        beam(root, [x, -.65, z], [x, topY, z], .125, mats.darkWood);
        if (inWater) beam(root, [x, -.42, z], [x, .38, z], .145, wfMatsMain.wetMossTimber, 8);
      }
      if (inWater) pilingWaterPoints.push([x, 0, z, .14]);
    }
    if (inWater) {
      beam(root, [-391.52, .18, z], [-388.48, deckYHere - .24, z], .052, mats.wood, 5);
      beam(root, [-388.48, .18, z], [-391.52, deckYHere - .24, z], .052, mats.wood, 5);
    }
  }
  for (const xFend of [-391.68, -388.32]) {
    addCatenaryRope(root, [xFend, 2.22, 7], [xFend, 2.38, 12], .18, .022, wfMatsMain.hempRope, 7);
  }
  colliders.push({ type: 'box', min: [-391.75, 1.6, -20], max: [-388.25, 1.96, 12] });

  // 关键不变量：桥村码头停泊渔舟作为第一艘 speed===0 船只入列！
  const fishing = createBoat(boatMaterials, { canopy: true, action: 'idle' });
  fishing.position.set(-386, .25, 9);
  fishing.rotation.y = 0;
  Object.assign(fishing.userData, { origin: fishing.position.clone(), phase: 0, speed: 0 });
  root.add(fishing);
  boats.push(fishing);
  // 真实悬链缆绳将乌篷渔舟系于栈桥缠绳木桩，栈桥陈列竹编鱼篓、苇束与弯钩风灯
  addCatenaryRope(root, [-388.45, 2.36, 12], [-386.35, .82, 10.6], .28, .024, wfMatsMain.hempRope, 8);
  addCatenaryRope(root, [-388.45, 2.18, 7], [-386.45, .78, 7.5], .22, .020, wfMatsMain.hempRope, 7);
  addWickerFishTrap(root, -390.95, 2.12, 9.6, .36, 0, .96, mats);
  addWickerFishTrap(root, -391.08, 2.10, 8.7, 1.18, -.16, .84, mats);
  addReedBundleProp(root, -389.1, 1.88, 2.8, .48, .94, mats);
  addSwanNeckDockLantern(root, -391.38, 1.92, 11.2, -.85, .52, mats, true);
  for (const zMill of [154.7, 159, 164]) for (const xMill of [596.2, 601.8]) {
    if (groundAt(xMill, zMill) < .08) pilingWaterPoints.push([xMill, 0, zMill, .14]);
  }
  for (let i = 4; i < 24; i += 4) {
    const fx = THREE.MathUtils.lerp(632, 665, i / 23);
    if (groundAt(fx, 177) < .08) {
      pilingWaterPoints.push([fx, 0, 175.65, .15], [fx, 0, 178.35, .15]);
    }
  }

  // 检验任意水面坐标是否处于真实开阔水域（绝不搁浅在洲渚或山脚上）
  const isOpenWater = (x, z, radius = 9, maxGround = -.22) => {
    if (groundAt(x, z) > maxGround) return false;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * TAU;
      if (groundAt(x + Math.cos(ang) * radius, z + Math.sin(ang) * radius) > maxGround) return false;
    }
    return true;
  };
  const findOpenWaterNear = (x, preferZ, maxShift = 220) => {
    for (let step = 0; step <= maxShift; step += 12) {
      for (const sign of [1, -1]) {
        const cz = preferZ + (step === 0 ? 0 : sign * step);
        if (isOpenWater(x, cz, 10, -.24)) return cz;
      }
    }
    return null;
  };

  for (let i = 0; i < 9; i++) {
    const bx0 = -420 + i * 128, bz0 = findOpenWaterNear(bx0, 22 + (i % 3) * 35, 120);
    if (bz0 === null) continue;
    const boat = createBoat(boatMaterials, { canopy: i % 2 === 0, action: i % 2 === 0 ? 'pole' : 'row' });
    boat.position.set(bx0, .25, bz0);
    boat.scale.setScalar(.85 + random() * .2);
    Object.assign(boat.userData, { origin: boat.position.clone(), phase: random() * TAU, speed: .8 + random() * .45 });
    root.add(boat);
    boats.push(boat);
  }
  for (const [x, z] of [
    [-8650, 95], [-7800, 125], [-7050, 85],
    [-1280, 350], [-1600, 170], [-2250, 170], [-2880, 440],
    [1310, 210], [1880, 370], [2540, 220], [2920, 350],
    [-5200, 140], [-4200, 180], [4100, 95],
    [5320, 185], [5850, 210], [6380, 255], [6820, 190], [7650, 90],
    // 增密大江全卷与锦溪江南水城外江航道舟楫往来
    [-6100, 165], [-3320, 210], [-920, 145], [480, 115], [960, 175],
    [3420, 240], [3780, 310], [4040, 420], [4280, 520], [4480, 490], [4720, 340], [5040, 240],
  ]) {
    const wz = findOpenWaterNear(x, z, 180);
    if (wz === null) continue;
    const isJiangnanBarge = x >= 3400 && x <= 4800 && boats.length % 2 === 0;
    if (isJiangnanBarge) {
      const barge = buildJiangnanPleasureBarge(0.90, boats.length + 17);
      barge.position.set(x, .03, wz);
      Object.assign(barge.userData, { origin: barge.position.clone(), phase: random() * TAU, speed: .82 + random() * .28 });
      root.add(barge);
      boats.push(barge);
      continue;
    }
    const isGrandReach = x < -6500 || (x > 4900 && x < 7100);
    const sail = isGrandReach || boats.length % 3 === 0;
    const boat = createBoat(boatMaterials, { canopy: !sail && boats.length % 2 === 0, sail, action: sail ? 'row' : 'pole' });
    boat.position.set(x, .25, wz);
    boat.scale.setScalar(sail ? 1.16 : 1.04);
    Object.assign(boat.userData, { origin: boat.position.clone(), phase: random() * TAU, speed: .78 + random() * .34 });
    root.add(boat);
    boats.push(boat);
  }

  // 主峰东侧三叠飞泉 + 全卷群峰环抱高山天池（高山蓄水湖泊 -> 溢口石梁 -> 多级悬泉飞瀑直泻大江！）
  const fallsPath = waterfallTerrain.channelPoints.map(([x, y, z]) => [x, Math.max(.035, y), z]);
  const fallsCascade = createWaterfallCascade({ points: fallsPath, width: 3.95, colorTop: 0x7fb4c4, colorBottom: 0xf1f8f2 });
  const fallsMesh = fallsCascade.mesh;
  root.add(fallsMesh);
  buildRockyStreamBanks(root, fallsPath, mats, groundAt, { halfWidth: 2.35, seed: 11 });
  const outlet = fallsPath.at(-1);
  const fallsSplash = createWaterfallSplash({ x: outlet[0], y: .05, z: outlet[2], radius: 2.45, seed: 11 });
  root.add(fallsSplash.group);
  const waterfalls = [fallsCascade, fallsSplash];
  const alpineExclusions = [fallsSplash.group];
  for (const ledgeRatio of [0.34, 0.66]) {
    const lp = fallsPath[Math.floor(fallsPath.length * ledgeRatio)];
    if (lp && lp[1] > 2.2) {
      const ledgeSplash = createWaterfallSplash({ x: lp[0], y: lp[1] + .06, z: lp[2], radius: 1.55, seed: Math.round(ledgeRatio * 100) });
      root.add(ledgeSplash.group);
      waterfalls.push(ledgeSplash);
      alpineExclusions.push(ledgeSplash.group);
    }
  }

  // 为主峰飞泉、古寺溪瀑及四大高山悬泉山体全部装设三面环峰蓄水天池
  [waterfallTerrain, monasteryStreamTerrain, ...alpineWaterfallSurfaces].forEach((surf, tIdx) => {
    if (!surf?.tarnSpec) return;
    const ts = surf.tarnSpec;
    const tarn = createAlpineTarn({
      cx: surf.x + ts.u * surf.rx,
      cz: surf.z + ts.v * surf.rz,
      waterY: ts.lakeY,
      rx: surf.rx * ts.rU * .88,
      rz: surf.rz * ts.rV * .88,
      spillDirZ: ts.dirV,
      spillX: surf.x + ts.spillU * surf.rx,
      spillZ: surf.z + ts.spillV * surf.rz,
      mats,
      groundAt,
      seed: 21 + tIdx * 13,
    });
    root.add(tarn.group);
    waterfalls.push(tarn);
    alpineExclusions.push(tarn.group);
  });

  // 构建四处百米级高山天池悬瀑（西岭云峰、千峰北壁、千峰南壁、东岭主峰）直泻入江
  alpineWaterfallSurfaces.forEach((_, aIdx) => {
    const rawPts = alpineWaterfallPaths[aIdx];
    if (!rawPts) return;
    const alpineCascade = createWaterfallCascade({
      points: rawPts,
      width: 3.65,
      colorTop: 0x8cb8c8,
      colorBottom: 0xeef7f0,
    });
    alpineCascade.mesh.name = `alpine-lake-waterfall-${aIdx}`;
    root.add(alpineCascade.mesh);
    waterfalls.push(alpineCascade);
    alpineExclusions.push(alpineCascade.mesh);
    buildRockyStreamBanks(root, rawPts, mats, groundAt, { halfWidth: 2.35, seed: 51 + aIdx * 17 });

    const midPt = rawPts[Math.floor(rawPts.length * .52)];
    if (midPt && midPt[1] > 8) {
      const midSplash = createWaterfallSplash({ x: midPt[0], y: midPt[1] + .06, z: midPt[2], radius: 1.5, seed: 61 + aIdx * 11 });
      root.add(midSplash.group);
      waterfalls.push(midSplash);
      alpineExclusions.push(midSplash.group);
    }
    const footPt = rawPts.at(-1);
    const footSplash = createWaterfallSplash({ x: footPt[0], y: .05, z: footPt[2], radius: 2.05, seed: 81 + aIdx * 19 });
    root.add(footSplash.group);
    waterfalls.push(footSplash);
    alpineExclusions.push(footSplash.group);
  });

  const mountainPines = [[-222, -155], [-287, -158], [-145, -127], [390, -121], [481, -121], [510, -163]];
  for (const [x, z] of mountainPines) for (let i = 0; i < 6; i++) {
    const px = x + i * 2.8, pz = z + random() * 6, py = groundAt(px, pz);
    if (py > .2) pine(root, px, py - .04, pz, .8 + random() * .7, mats, branches);
  }

  const details = scrollScenes(root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, monasteryStreamTerrain?.channelPoints ?? []);
  yield step('settlements', 44, '长桥卧波 · 构筑飞梁水磨与沿江村舍', '搭建主卷虹桥、水碓磨坊、垂柳江岸与山坞人家…');
  const scrollSettlements = createScrollSettlements({
    root, mats, boatMaterials, groundAt, colliders, roads, buildings, boats,
    builders: { house, pavilion, ribbon, box, beam, roof, createBoat },
  });
  const willows = createShoreWillows({ root, mats, groundAt, surfaces });
  const mountainHamlets = createMountainHamlets({
    root, mats, groundAt, surfaces, colliders, roads, buildings,
    builders: {
      house: (x, z, size, angle, foundationLimit) => house(root, x, z, size, mats, colliders, groundAt, angle, foundationLimit),
      pavilion: (x, z, size) => pavilion(root, x, z, size, mats, colliders, groundAt),
      box, beam, roof, ribbon, consolidate,
    },
  });
  for (const ferry of mountainHamlets.ferries) {
    const boat = createBoat(boatMaterials, { canopy: true, action: 'idle' });
    boat.position.fromArray(ferry.boatPosition);
    boat.rotation.y = ferry.boatYaw;
    Object.assign(boat.userData, { origin: boat.position.clone(), phase: random() * TAU, speed: 0 });
    boat.name = 'mountain-ferry-moored-boat';
    root.add(boat);
    boats.push(boat);
  }

  // =========================================================================
  // 真实水陆交界人文点景：精雕沿河行旅、青竹鱼鹰筏、溪畔浣衣妇、观山高士、渔梁与渡口
  // =========================================================================
  const riverLandmarkSites = [], riverWalkers = [], riverRafts = [];

  // 在洲渚与平缓河岸精确定位紧贴水际线的「近水干岸沿 (y≈0.55..1.25) -> 深水 (y<-0.25)」交界点
  function findTrueShoreTransition(surface, angleHint = -Math.PI / 2) {
    for (let step = 0; step < 16; step++) {
      const a = angleHint + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * .26;
      const dirX = Math.cos(a), dirZ = Math.sin(a);
      const baseX = surface.x + dirX * surface.rx * .74;
      const baseZ = surface.z + dirZ * surface.rz * .74;
      const baseY = groundAt(baseX, baseZ);
      if (baseY < .8 || baseY > 4.2) continue;
      for (let dist = 6; dist <= 36; dist += 2.5) {
        const wx = baseX + dirX * dist, wz = baseZ + dirZ * dist;
        if (isOpenWater(wx, wz, 5, -.24)) {
          // 沿该射线反向退回最近的水际干岸边缘（距水面仅 6~9m），避免栈桥横跨大片沙滩
          let edgeX = baseX, edgeZ = baseZ, edgeY = baseY;
          for (let back = 3; back <= dist; back += 2) {
            const tx = wx - dirX * back, tz = wz - dirZ * back, ty = groundAt(tx, tz);
            if (ty >= .52) { edgeX = tx; edgeZ = tz; edgeY = ty; break; }
          }
          const landX = edgeX - dirX * 2.2, landZ = edgeZ - dirZ * 2.2;
          const landY = Math.max(.6, groundAt(landX, landZ));
          return { landX, landY, landZ, edgeX, edgeY, edgeZ, waterX: wx, waterZ: wz, dirX, dirZ, yaw: Math.atan2(dirX, dirZ) };
        }
      }
    }
    return null;
  }

  // 1. 洲渚与江岸真实立体木埠头、渔梁、溪畔浣衣妇与观山高士
  const vignetteIslands = islandSurfaces.filter((_, idx) => idx % 2 === 0);
  vignetteIslands.forEach((surface, idx) => {
    const shore = findTrueShoreTransition(surface, idx % 2 === 0 ? -Math.PI * .5 : Math.PI * .5);
    if (!shore) return;
    if (idx % 3 === 0) {
      // 紧凑三维宋式木栈埠头 + 观山高士/候船行旅
      const pier = buildCompactTimberPier(root, shore, mats, { box, beam });
      const scholar = buildSongFigure({ role: idx % 6 === 0 ? 'scholar' : 'traveler', scale: 1.05, seed: idx + 5 });
      scholar.position.set(shore.landX, shore.landY, shore.landZ);
      scholar.rotation.y = shore.yaw;
      root.add(scholar);
      riverLandmarkSites.push({ kind: 'ferry', scrollX: Math.round(worldToScrollX(pier.endX)), x: pier.endX, z: pier.endZ, houses: 0 });
    } else if (idx % 3 === 1) {
      // 浅水竹编渔梁（设在真实近岸浅水中）+ 蓑衣斗笠守梁渔父
      const wx = shore.waterX, wz = shore.waterZ;
      for (let p = -2; p <= 2; p++) {
        const px = wx - shore.dirZ * p * 1.8, pz = wz + shore.dirX * p * 1.8;
        beam(root, [px, -.8, pz], [px, 1.15, pz], .055, mats.darkWood);
      }
      const netMat = new THREE.MeshBasicMaterial({ color: 0xdce4cf, transparent: true, opacity: .36, side: THREE.DoubleSide });
      netMat.userData.noCastShadow = true;
      const net = new THREE.Mesh(new THREE.PlaneGeometry(7.2, .95), netMat);
      net.castShadow = false;
      net.position.set(wx, .55, wz);
      net.rotation.y = shore.yaw;
      root.add(net);
      const fisherman = buildSongFigure({ role: 'fisherman', hat: true, cape: true, rod: true, scale: 1.06, seed: idx + 11 });
      fisherman.position.set(shore.landX, shore.landY, shore.landZ);
      fisherman.rotation.y = shore.yaw;
      root.add(fisherman);
      riverLandmarkSites.push({ kind: 'weir', scrollX: Math.round(worldToScrollX(wx)), x: wx, z: wz, houses: 0 });
    } else {
      // 溪石浣衣村妇（立于真实岸边湿石旁，绝不泡在深水中央）
      const gy = groundAt(shore.edgeX, shore.edgeZ);
      if (gy > .5) {
        const washer = buildSongFigure({ role: 'washer', scale: 1.04, seed: idx + 19 });
        washer.position.set(shore.edgeX, gy, shore.edgeZ);
        washer.rotation.y = shore.yaw;
        root.add(washer);
        const flatStone = mesh(root, new THREE.CylinderGeometry(.52, .62, .22, 8), mats.rock, [shore.edgeX + shore.dirX * .55, gy + .06, shore.edgeZ + shore.dirZ * .55]);
        flatStone.scale.z = .78;
      }
    }
  });

  // 2. 沿江洲渚挑担行旅与牧牛人（真实宋人从容步速 ~0.70 m/s，按真实步幅摆腿摆袖，绝不飞奔！）
  // 2. 沿江洲渚挑担行旅与骑牛牧童（真实宋人从容步速 ~0.68 m/s；骑牛横笛/遥指杏花村牧童与水牛四蹄自然迈步！）
  // 先在起飞桥村河畔草滩配置一处骑牛吹笛牧童展示点景，开局近岸即可一眼欣赏！
  {
    const heroPastoralX = -356, heroPastoralZ = -48;
    const heroPastoralG = groundAt(heroPastoralX, heroPastoralZ);
    if (heroPastoralG > .65) {
      const heroBoy = buildSongPastoralScene({ mode: 'ridingFlute', animated: false, scale: 1.02, seed: 3 });
      heroBoy.group.position.set(heroPastoralX, heroPastoralG, heroPastoralZ);
      heroBoy.group.rotation.y = .68;
      root.add(heroBoy.group);
    }
  }
  const walkerIslands = islandSurfaces.filter(s => s.rx >= 72);
  walkerIslands.slice(0, 14).forEach((surface, idx) => {
    const spanX = surface.rx * .52;
    const zLine = surface.z + (idx % 2 ? .12 : -.12) * surface.rz;
    if (groundAt(surface.x - spanX, zLine) < .65 || groundAt(surface.x + spanX, zLine) < .65) return;
    for (let member = 0; member < 2; member++) {
      const baseStartX = surface.x + (member - .5) * 4.5;
      const baseStartZ = zLine + (member ? .8 : -.8);
      const baseSpan = Math.max(14, spanX - 5);
      let chosenStartX = null, chosenStartZ = null, chosenSpan = null;
      for (const candidateSpan of [baseSpan, Math.max(14, baseSpan * .68), 14]) {
        for (const zOff of [0, 5.5, -5.5, 11, -11, 17, -17, 24, -24]) {
          const czCandidate = baseStartZ + zOff;
          let dryAndClear = true;
          for (let s = 0; s <= 8; s++) {
            const sx = THREE.MathUtils.lerp(baseStartX - candidateSpan, baseStartX + candidateSpan, s / 8);
            if (groundAt(sx, czCandidate) < .65) { dryAndClear = false; break; }
          }
          if (!dryAndClear) continue;
          if (collisionGuard.segmentHitsObstacle(baseStartX - candidateSpan, czCandidate, baseStartX + candidateSpan, czCandidate, .58, 'walker')) continue;
          chosenStartX = baseStartX;
          chosenStartZ = czCandidate;
          chosenSpan = candidateSpan;
          break;
        }
        if (chosenStartZ !== null) break;
      }
      if (chosenStartZ === null) continue;

      const isPastoralRider = idx % 3 === 0 && member === 0;
      const walker = isPastoralRider
        ? buildSongPastoralScene({
            mode: idx % 6 === 0 ? 'ridingFlute' : 'ridingPointing',
            animated: true,
            scale: .98,
            seed: idx * 5 + 1,
          })
        : buildAnimatedSongWalker({
            carrying: (idx + member) % 2 === 0,
            hat: (idx + member) % 3 !== 1,
            scale: 1.08,
            seed: idx * 7 + member * 3,
          });
      const walkSpan = chosenSpan;
      const initPhase = (riverWalkers.length === 0) ? 0 : (idx * .85 + member * 1.1);
      const startX = chosenStartX;
      const startZ = chosenStartZ;
      const initX = startX + Math.sin(initPhase) * walkSpan;
      walker.group.position.set(initX, groundAt(initX, startZ), startZ);
      root.add(walker.group);
      if (idx % 4 === 0 && member === 0) {
        const buffalo = buildSongWaterBuffalo({ scale: .92, animated: false });
        buffalo.group.position.set(-1.35, 0, -.55);
        buffalo.group.rotation.y = Math.PI * .5;
        walker.group.add(buffalo.group);
      }
      riverWalkers.push({
        ...walker,
        isQuadruped: isPastoralRider,
        startX,
        walkSpan,
        fixedZ: startZ,
        phase: initPhase,
        linearSpeed: isPastoralRider ? .56 : (.68 + ((idx + member) % 3) * .06),
        walkDist: (idx * 3 + member) * 1.7,
      });
      if (member === 0 && idx % 3 === 0) {
        riverLandmarkSites.push({ kind: 'traveler', scrollX: Math.round(worldToScrollX(startX)), x: startX, z: startZ, houses: 0 });
      }
    }
  });

  // 3. 主航道顺流缓漂青竹鱼鹰筏（真实缓流漂速 ~0.58 m/s，全程校验深水走廊）
  for (let raftIdx = 0; raftIdx < 9; raftIdx++) {
    const nominalX = -7600 + raftIdx * 1900;
    const driftRange = 90;
    let chosenX = null, chosenZ = null;
    for (const shiftX of [0, -220, 220, -440, 440]) {
      const candidateX = nominalX + shiftX;
      const centerZ = riverCenterAt(candidateX);
      for (let stepZ = 0; stepZ <= 240; stepZ += 16) {
        for (const sign of [1, -1]) {
          const cz = centerZ + (raftIdx % 2 ? 24 : -24) + (stepZ === 0 ? 0 : sign * stepZ);
          let clear = true;
          for (let sx = candidateX - driftRange - 12; sx <= candidateX + driftRange + 12; sx += 15) {
            if (!isOpenWater(sx, cz, 7, -.24)) { clear = false; break; }
          }
          if (clear) { chosenX = candidateX; chosenZ = cz; break; }
        }
        if (chosenZ !== null) break;
      }
      if (chosenZ !== null) break;
    }
    if (chosenX === null || chosenZ === null) continue;
    const raft = buildBambooRaftMesh(mats);
    const initPhase = raftIdx === 0 ? 0 : raftIdx * .9;
    raft.position.set(chosenX + Math.sin(initPhase) * driftRange, .03, chosenZ);
    const rafter = buildSongFigure({ role: 'rafter', hat: true, cape: true, scale: 1.04, seed: raftIdx + 31 });
    rafter.position.set(-.55, .14, 0);
    rafter.rotation.y = Math.PI / 2;
    raft.add(rafter);
    const bird = buildSongCormorant({ scale: 1.05, spreadWings: raftIdx % 2 === 0 });
    bird.position.set(1.55, .24, .06);
    bird.rotation.y = Math.PI / 2;
    raft.add(bird);
    root.add(raft);
    riverRafts.push({
      group: raft,
      bird,
      baseX: chosenX,
      laneZ: chosenZ,
      driftRange,
      phase: initPhase,
      linearSpeed: .56 + (raftIdx % 3) * .08,
    });
  }

  // =========================================================================
  // 南支水道真实水村吊脚水榭（water-village 架于真实水面 groundAt < -0.25）、渡船、浮标与洲渚行人
  // =========================================================================
  function buildStiltWaterVillage(islandSurface, angleToWater, seedVal) {
    const shore = findTrueShoreTransition(islandSurface, angleToWater);
    if (!shore) return null;
    // 向外推进至确保水深 groundAt < -0.26 的真实水面处架设木桩水榭与连廊
    let wx = shore.waterX, wz = shore.waterZ;
    for (let d = 9; d <= 26; d += 3) {
      const tx = shore.edgeX + shore.dirX * d, tz = shore.edgeZ + shore.dirZ * d;
      if (isOpenWater(tx, tz, 6.5, -.26)) { wx = tx; wz = tz; break; }
    }
    if (groundAt(wx, wz) >= -.22) return null;

    const deckY = 1.85;
    const villageGroup = new THREE.Group();
    villageGroup.name = 'song-stilt-water-village';
    villageGroup.position.set(wx, 0, wz);
    villageGroup.rotation.y = shore.yaw;
    root.add(villageGroup);

    // 水上主木平台 + 8 根深入江底的乌木桥桩
    box(villageGroup, [11.6, .24, 7.8], [0, deckY, 0], mats.woodLight);
    for (const px of [-5.0, -1.7, 1.7, 5.0]) for (const pz of [-3.3, 3.3]) {
      beam(villageGroup, [px, -2.2, pz], [px, deckY + .95, pz], .13, mats.darkWood);
    }
    // 三座错落宋式临水吊脚渔舍（带木门、支摘格窗、穿斗立柱、加厚草脊与叉手压脊木）
    const decorateCabin = (grp, cw, ch, cd, wallM, roofM, postM, isThatch) => {
      box(grp, [cw, ch, cd], [0, ch * .5, 0], wallM);
      for (const cx of [-cw * .49, cw * .49]) for (const cz of [-cd * .49, cd * .49]) {
        beam(grp, [cx, 0, cz], [cx, ch, cz], .06, postM, 5);
      }
      box(grp, [.74, 1.56, .08], [0, .78, cd * .5 + .03], postM);
      for (const face of [1, -1]) {
        const fz = face * (cd * .5 + .03);
        for (const wx of [-cw * .28, cw * .28]) {
          if (face === 1 && Math.abs(wx) < .5) continue;
          box(grp, [.56, .54, .06], [wx, 1.18, fz], mats.window);
          box(grp, [.66, .07, .09], [wx, 1.48, fz], postM);
        }
      }
      for (const sx of [-cw * .5 - .03, cw * .5 + .03]) {
        box(grp, [.06, .52, .58], [sx, 1.18, 0], mats.window);
      }
      roof(grp, cw + 1.18, cd + 1.08, isThatch ? 1.22 : 1.14, [0, ch + .02, 0], mats, roofM, wallM);
    };

    const h1 = new THREE.Group();
    h1.position.set(-3.2, deckY + .12, -.5);
    h1.rotation.y = .10;
    villageGroup.add(h1);
    decorateCabin(h1, 3.7, 2.20, 3.1, mats.mudWall, mats.thatch, mats.timber, true);

    const h2 = new THREE.Group();
    h2.position.set(.45, deckY + .12, .65);
    h2.rotation.y = -.14;
    villageGroup.add(h2);
    const midTile = Math.round(seedVal * 10) % 3 === 0;
    decorateCabin(
      h2, 3.5, 2.28, 3.0,
      midTile ? mats.wall : mats.wattleWall,
      midTile ? mats.roof : mats.thatchDark,
      midTile ? mats.darkWood : mats.timber,
      !midTile,
    );

    const h3 = new THREE.Group();
    h3.position.set(3.85, deckY + .12, -.35);
    h3.rotation.y = -.24;
    villageGroup.add(h3);
    decorateCabin(h3, 3.0, 1.98, 2.7, mats.mudWall, mats.thatch, mats.timber, true);

    // 水榭四围木栏杆与晒网竹竿
    beam(villageGroup, [-5.4, deckY + .82, 3.6], [5.4, deckY + .82, 3.6], .052, mats.wood);
    beam(villageGroup, [-5.4, deckY + .82, -3.6], [-1.5, deckY + .82, -3.6], .052, mats.wood);
    beam(villageGroup, [1.5, deckY + .82, -3.6], [5.4, deckY + .82, -3.6], .052, mats.wood);
    // 短促立体木栈桥连接水际干岸边缘与水上吊脚楼（带木桩支撑，绝无沙滩长纸条）
    const spanDx = wx - shore.edgeX, spanDz = wz - shore.edgeZ;
    const spanLen = Math.hypot(spanDx, spanDz);
    if (spanLen > 1 && spanLen < 28) {
      const midX = (shore.edgeX + wx) * .5, midZ = (shore.edgeZ + wz) * .5;
      const bridgePlank = box(root, [spanLen, .16, 1.9], [midX, (shore.edgeY + .25 + deckY) * .5, midZ], mats.woodLight);
      bridgePlank.rotation.y = Math.atan2(-spanDz, spanDx);
      beam(root, [midX, -1.2, midZ], [midX, deckY + .1, midZ], .10, mats.darkWood);
    }
    colliders.push({ type: 'box', min: [wx - 4.6, -.5, wz - 3.8], max: [wx + 4.6, deckY + 3.6, wz + 3.8] });
    collisionGuard.registerObstacle({
      x: wx,
      z: wz,
      width: 12.0,
      depth: 8.2,
      yaw: shore.yaw,
      kind: 'water-village',
      ref: villageGroup,
    });

    // 水榭旁真实水面停泊乌篷渔舟
    const boatX = wx + shore.dirX * 6.8, boatZ = wz + shore.dirZ * 6.8;
    if (isOpenWater(boatX, boatZ, 5, -.24)) {
      const moored = createBoat(boatMaterials, { canopy: true, action: 'idle' });
      moored.scale.setScalar(.92);
      moored.position.set(boatX, .25, boatZ);
      moored.rotation.y = shore.yaw + Math.PI * .5;
      Object.assign(moored.userData, { origin: moored.position.clone(), phase: seedVal, speed: 0 });
      root.add(moored);
      boats.push(moored);
    }

    riverLandmarkSites.push({ kind: 'water-village', scrollX: Math.round(worldToScrollX(wx)), x: wx, z: wz, houses: 2 });
    return { island: islandSurface, wx, wz, boatX, boatZ };
  }

  // 在江天渔村、江湾洲渚、平阔烟波天际孤屿与卷尾洲渚布置 9 处真实临水吊脚水村
  const southVillageCenters = [];
  const waterVillageCandidates = islandSurfaces.filter(s => (
    (s.x >= -6200 && s.x <= -3400 && s.z > 280) ||
    (s.x >= 1700 && s.x <= 4650 && s.z > 300) ||
    (s.x >= 5400 && s.x <= 6600 && s.z > 800) ||
    (s.x >= 7350 && s.x <= 8800 && s.z > 220)
  ));
  waterVillageCandidates.forEach((surface, idx) => {
    if (riverLandmarkSites.filter(s => s.kind === 'water-village').length >= 10 && idx % 2 === 1) return;
    const built = buildStiltWaterVillage(surface, Math.PI * .5, idx * 1.3);
    if (built) southVillageCenters.push([surface.x, surface.z, built.wx, built.wz, surface]);
  });

  // 南支内河渡船航线与水上航标浮灯（全程校验 100% 连续深水航道，绝无陆上行舟或泥饼垫底！）
  const southShuttles = [], southBuoys = [], southWalkers = [];
  const buoyMaterial = new THREE.MeshStandardMaterial({ color: 0xf2bc68, emissive: 0x6e4312, emissiveIntensity: .55, roughness: .58 });
  const shuttleCorridors = [
    { fromX: -6050, toX: -3650, z: 575 },
    { fromX: 1820, toX: 3180, z: 665 },
    { fromX: 3360, toX: 4680, z: 655 },
  ];
  shuttleCorridors.forEach((corridor, routeIndex) => {
    // 采样验证整条航线全部处于真实深水
    let validStart = null, validEnd = null;
    for (let x = corridor.fromX; x <= corridor.toX; x += 40) {
      if (isOpenWater(x, corridor.z, 8, -.24)) {
        if (validStart === null) validStart = x;
        validEnd = x;
      } else if (validStart !== null && validEnd - validStart > 360) {
        break;
      } else {
        validStart = null;
      }
    }
    if (validStart === null || validEnd - validStart < 280) return;
    const from = [validStart + 30, corridor.z], to = [validEnd - 30, corridor.z];
    let allClear = true;
    for (let t = 0; t <= 1.001; t += .05) {
      const sx = THREE.MathUtils.lerp(from[0], to[0], t);
      if (groundAt(sx, corridor.z) > -.22) { allClear = false; break; }
    }
    if (!allClear) return;

    const routeLen = Math.max(80, Math.hypot(to[0] - from[0], to[1] - from[1]));
    const initPhase = routeIndex === 0 ? 0 : routeIndex * .9;
    const initT = (Math.sin(initPhase) + 1) * .5;
    const shuttle = createBoat(boatMaterials, { canopy: true, action: 'pole' });
    shuttle.scale.setScalar(.94);
    shuttle.position.set(THREE.MathUtils.lerp(from[0], to[0], initT), .25, THREE.MathUtils.lerp(from[1], to[1], initT));
    Object.assign(shuttle.userData, { origin: shuttle.position.clone(), phase: initPhase, speed: 0 });
    root.add(shuttle);
    boats.push(shuttle);
    southShuttles.push({ boat: shuttle, from, to, routeLen, phase: initPhase, linearSpeed: 1.05 });

    // 水面木桩航标灯浮（直接立于清波之中，不垫圆形沙洲）
    for (let buoyIndex = 1; buoyIndex <= 3; buoyIndex++) {
      const t = buoyIndex / 4;
      const bx0 = THREE.MathUtils.lerp(from[0], to[0], t), bz0 = corridor.z + (buoyIndex % 2 ? 12 : -12);
      if (groundAt(bx0, bz0) > -.22) continue;
      beam(root, [bx0, -1.8, bz0], [bx0, 1.55, bz0], .10, mats.darkWood, 6);
      const buoy = new THREE.Mesh(new THREE.OctahedronGeometry(.46, 1), buoyMaterial);
      buoy.position.set(bx0, 1.85, bz0);
      root.add(buoy);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(.58, .28, 8), mats.darkWood);
      cap.position.set(0, .38, 0);
      buoy.add(cap);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffdca0, transparent: true, opacity: .18, depthWrite: false });
      glowMat.userData.noCastShadow = true;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.95, 10, 8), glowMat);
      glow.castShadow = false;
      glow.position.set(bx0, 1.85, bz0);
      root.add(glow);
      southBuoys.push({ mesh: buoy, glow, phase: bx0 * .05 + bz0 * .03, baseY: 1.85 });
    }
  });

  // 南岸洲渚村落行人（从容漫步 ~0.56 m/s，步态沉稳自然）
  southVillageCenters.slice(0, 6).forEach(([baseCx, baseCz, , , surface], islandIndex) => {
    if (southWalkers.length >= 8) return;
    const baseR = Math.min(14, surface.rz * .32);
    let chosenCenter = null, chosenR = null;
    const centerShifts = [
      [0, 0], [0, -10], [0, 10], [-14, 0], [14, 0],
      [-14, -10], [14, -10], [-22, 0], [22, 0], [0, -18], [0, 18],
    ];
    for (const rTry of [baseR, Math.max(6.5, baseR * .72), 6.5]) {
      for (const [dx, dz] of centerShifts) {
        const cxTry = baseCx + dx, czTry = baseCz + dz;
        let ringOk = true;
        let prevX = null, prevZ = null;
        for (let k = 0; k <= 16; k++) {
          const ang = (k / 16) * TAU;
          const px = cxTry + Math.cos(ang) * rTry;
          const pz = czTry + Math.sin(ang) * rTry * .62;
          if (groundAt(px, pz) < .68 || collisionGuard.pointInObstacle(px, pz, .58, 'walker')) {
            ringOk = false;
            break;
          }
          if (prevX !== null && collisionGuard.segmentHitsObstacle(prevX, prevZ, px, pz, .55, 'walker')) {
            ringOk = false;
            break;
          }
          prevX = px;
          prevZ = pz;
        }
        if (ringOk) {
          chosenCenter = [cxTry, czTry];
          chosenR = rTry;
          break;
        }
      }
      if (chosenCenter) break;
    }
    if (!chosenCenter) return;

    const [cx, cz] = chosenCenter;
    const walkR = chosenR;
    for (let member = 0; member < 2; member++) {
      const walker = buildAnimatedSongWalker({
        carrying: member === 0,
        hat: (islandIndex + member) % 2 === 0,
        scale: .98,
        seed: 80 + islandIndex * 5 + member,
      });
      const initPhase = (southWalkers.length === 0) ? Math.PI * .5 : (islandIndex * 1.3 + member * Math.PI);
      const gx = cx + Math.cos(initPhase) * walkR, gz = cz + Math.sin(initPhase) * walkR * .62;
      walker.group.position.set(gx, Math.max(1.0, groundAt(gx, gz)), gz);
      root.add(walker.group);
      southWalkers.push({
        ...walker,
        center: [cx, cz],
        radius: walkR,
        phase: initPhase,
        linearSpeed: .54 + member * .06,
        walkDist: (islandIndex * 3 + member) * 1.5,
      });
    }
  });

  // 南支水道跨岸虹桥/石拱桥（自动搜索北侧洲渚干岸与南侧平畴干岸之间的真实窄水口，彻底杜绝断头桥！）
  for (const probeX of [-5100, 2260, 2920, 3980]) {
    let northBankZ = null, southBankZ = null;
    for (let z = 340; z <= 640; z += 6) {
      if (groundAt(probeX, z) > .85 && groundAt(probeX, z + 14) < -.15) { northBankZ = z - 2; break; }
    }
    if (northBankZ === null) continue;
    for (let z = northBankZ + 28; z <= 920; z += 6) {
      if (groundAt(probeX, z) > .85 && groundAt(probeX, z - 12) < -.15) { southBankZ = z + 2; break; }
    }
    if (southBankZ === null || southBankZ - northBankZ < 35 || southBankZ - northBankZ > 260) continue;
    let hasWater = false;
    for (let z = northBankZ + 12; z < southBankZ - 12; z += 8) {
      if (groundAt(probeX, z) < -.2) { hasWater = true; break; }
    }
    if (hasWater) {
      distantBridges.push(distantBridge(root, [probeX, northBankZ], [probeX, southBankZ], mats, colliders, groundAt));
    }
  }

  // =========================================================================
  // 江南广袤冲积大平原 + 山体另一侧（北山背坡河谷大平川）：村落、阡陌乡道、成片水田、石拱桥与内河舟楫
  // =========================================================================
  yield step('river-vignettes', 51, '百舸千帆 · 排布渔浦吊脚楼与渡船航标', '安放江天渔村、水上航标灯浮与跨水石拱桥…');
  const paddyMaterial = createMirrorPaddyMaterial(mats.water.uniforms.time);
  const bundMat = standard(0x7c744e, { roughness: .96 });
  populatePlainsAndBacksideValleys({
    root,
    plains: ALLUVIAL_PLAINS,
    mats,
    boatMaterials,
    paddyMaterial,
    bundMat,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    distantBridges,
    landmarkSites: riverLandmarkSites,
    detailScale,
    branches,
    builders: { house, pavilion, distantBridge, ribbon, box, beam, roof, createBoat, pine },
  });
  yield step('plains', 58, '阡陌炊烟 · 营建平原聚落与连片稻畴', '铺设乡野庄园、村旁镜面水田带与内河舟楫…');

  // 北宋临江大邑「清溪县城」与五座无城墙水陆草市乡镇（构建完整「州县—草市集镇—乡野村墟」三级人间烟火聚落体系！）
  const countyTown = createSongCountyTown({
    root,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    branches,
    pilingWaterPoints,
    detailScale,
    builders: { house, pavilion, ribbon, box, beam, roof, pine, consolidate, createBoat },
  });
  riverLandmarkSites.push(...countyTown.placedSites);
  yield step('county-town', 65, '州县冠冕 · 筑造清溪县城与水陆草市', '立起城垣瓮城、十字御街、文庙州衙与望江木塔…');

  const marketTowns = createSongMarketTowns({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    branches,
    detailScale,
    builders: { house, pavilion, ribbon, box, beam, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...marketTowns.placedSites);

  // 临江小高地北宋八角五层六檐楼阁式观景木塔（清溪县城西畔临江望江木塔 + 沧浪/云梦沿江高地木塔，支持近距榫卯展构！）
  const pagodas = createSongPagodas({
    root,
    mats,
    groundAt,
    colliders,
    roads,
    builders: { ribbon, box, beam, roof },
  });
  riverLandmarkSites.push(...pagodas.placedSites);

  // 群山之间的零散云霞道观、幽谷山村与绝壁松风观景胜地
  const mountainSanctuaries = createSongMountainSanctuaries({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    branches,
    detailScale,
    builders: { house, ribbon, box, beam, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...mountainSanctuaries.placedSites);
  yield step('sanctuaries', 71, '深山钟磬 · 修造飞檐古刹与玄门道宫', '雕琢叠涩山门、九脊歇山大殿、八角舍利塔与千年古银杏…');

  // 贯通地图东西海门、云门穿山大峡口与山阴沧溟水道的五桅货运大宝船与重檐客运大楼船船队
  const treasureShips = createSongTreasureShips({
    root,
    mats,
    groundAt,
    boats,
    builders: { box, beam, roof, consolidate },
  });
  riverLandmarkSites.push(...treasureShips.placedSites);
  yield step('treasure-ships', 76, '沧溟楼船 · 扬帆五桅宝船与穿峡舰队', '启航跨海商船、重檐客运楼船与穿峡护航舟师…');

  // 山阴三叠磐石高台县城「云朔山城」（含飞云入海深涧大瀑布、望海孤峰飞云栈桥、双阙望火塔深水宝船港）与三座差异化地形市镇
  const northernFrontier = createSongNorthernFrontier({
    root,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    branches,
    pilingWaterPoints,
    detailScale,
    paddyMaterial,
    bundMat,
    treasureShipBuilders: treasureShips,
    builders: { house, ribbon, box, beam, roof, pine, consolidate, createBoat },
  });
  riverLandmarkSites.push(...northernFrontier.placedSites);
  if (northernFrontier.waterfalls?.length) waterfalls.push(...northernFrontier.waterfalls);
  yield step('northern-frontier', 82, '朔方雄城 · 垒筑云朔山城与叠翠梯田', '构筑弧形防波石堤、贯木飞云虹桥、层叠梯田与海门渔埠…');

  // 江南平江式双棋盘水陆大城 —— 「锦溪水城」（十座通航水关 + 三纵三横水巷 + 二十七座月桥烟雨廊桥 + 160+ 粉墙黛瓦枕水楼阁 + 百舸争流画舫乌篷！）
  const waterCity = createSongWaterCity({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    branches,
    pilingWaterPoints,
    treasureShipBuilders: treasureShips,
    builders: { house, ribbon, box, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...waterCity.placedSites);
  yield step('water-city', 87, '烟雨水国 · 雕琢锦溪水城与二十七桥', '贯通三纵三横水巷、十道水关、烟雨廊桥与乌篷画舫…');

  // 武侠仙侠奇景与城外禁厢演武大营：三座郊野军营校场 + 东邪桃花岛 + 姑苏燕子坞（参合庄/还施水阁/听香水榭）+ 苍云迷踪密林 + 乡野大户庄院！
  const wuxiaWonders = createSongWuxiaWondersAndCamps({
    root,
    mats,
    boatMaterials,
    groundAt,
    colliders,
    boats,
    builders: {
      ribbon,
      box,
      beam,
      roof,
      pine: (grp, wx, wy, wz, sc, m) => pine(grp, wx, wy, wz, sc, m, branches),
      consolidate,
      createBoat,
    },
  });
  riverLandmarkSites.push(...(wuxiaWonders.placedSites ?? []));

  // 十五座环城卫星村落与五大类北宋特色农田（油菜花田 / 金黄麦田与晒麦场 / 半山层叠茶园 / 城郊精耕菜畦瓜棚 / 江南桑基鱼塘）
  const farmlandsAndSuburbs = createSongFarmlandsAndSuburbs({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    extraVillages: [
      ...(scrollSettlements.placedSites ?? []),
      ...(marketTowns.placedSites ?? []),
    ],
    groundAt,
    colliders,
    buildings,
    roads,
    branches,
    detailScale,
    builders: { house, ribbon, box, beam, roof, pine, consolidate },
  });
  riverLandmarkSites.push(...farmlandsAndSuburbs.placedSites);
  yield step('farmlands', 91, '村田相依 · 铺展五色农畴与城郊桑麻', '环绕村落排布连片菜花、金麦、茶垄、菜畦与桑基鱼塘…');

  // 密林修竹与缓丘林坡间的北宋干栏高脚草堂、双层望竹敞轩木楼及不规则柴扉篱笆小院
  const woodlandStilts = createWoodlandStiltHomes({
    root,
    mats,
    groundAt,
    colliders,
    buildings,
    roads,
    detailScale,
    builders: { mesh, box, beam, roof },
  });
  for (const site of woodlandStilts.sites) {
    collisionGuard.registerObstacle({
      x: site.x,
      z: site.z,
      width: 5.2 * site.size,
      depth: 4.6 * site.size,
      yaw: site.angle,
      kind: 'stilt-house',
      ref: site.building?.group,
    });
    if (site.building?.courtyardFootprint?.length >= 3) {
      collisionGuard.registerPolygonObstacle(site.building.courtyardFootprint, 'courtyard');
    }
  }
  collisionGuard.syncRoads();
  riverLandmarkSites.push(...woodlandStilts.placedSites);

  // 全卷水陆立体交通体系：有人洲岛渡口码头与横水渡、村村通陆路支线、宋制官道急递铺驿站/十里长亭茶寮与江心望火航标
  const transportSystem = createSongTransportSystem({
    root,
    mats,
    boatMaterials,
    islandSurfaces,
    groundAt,
    colliders,
    buildings,
    roads,
    boats,
    southShuttles,
    pilingWaterPoints,
    placedSites: [...riverLandmarkSites, ...(scrollSettlements.placedSites ?? [])],
    mountainSanctuaries,
    builders: { ribbon, box, beam, roof, consolidate, createBoat },
  });
  riverLandmarkSites.push(...transportSystem.placedSites);
  for (const rObj of earlyMountainRocks) {
    const pad = rObj.size * 1.15 + 1.8;
    if (groundAt.isInPavedZone(rObj.x, rObj.z, pad) || collisionGuard.pointNearRoad?.(rObj.x, rObj.z, pad)) {
      root.remove(rObj.mesh);
    }
  }

  // 后置复核沿江行旅与南岸洲渚行人走廊，确保晚生成的郊野民居/干栏小院/津渡驿站亦零侵占行人路线
  for (const rw of riverWalkers) {
    if (collisionGuard.segmentHitsObstacle(rw.startX - rw.walkSpan, rw.fixedZ, rw.startX + rw.walkSpan, rw.fixedZ, .55, 'walker')) {
      for (const spanTry of [rw.walkSpan, Math.max(12, rw.walkSpan * .65), 12]) {
        let resolved = false;
        for (const zShift of [0, 6, -6, 12, -12, 18, -18, 25, -25]) {
          const zTry = rw.fixedZ + zShift;
          let dry = true;
          for (let s = 0; s <= 6; s++) {
            const sx = THREE.MathUtils.lerp(rw.startX - spanTry, rw.startX + spanTry, s / 6);
            if (groundAt(sx, zTry) < .65) { dry = false; break; }
          }
          if (!dry) continue;
          if (!collisionGuard.segmentHitsObstacle(rw.startX - spanTry, zTry, rw.startX + spanTry, zTry, .55, 'walker')) {
            rw.fixedZ = zTry;
            rw.walkSpan = spanTry;
            const wx = rw.startX + Math.sin(rw.phase) * rw.walkSpan;
            rw.group.position.set(wx, groundAt(wx, rw.fixedZ), rw.fixedZ);
            resolved = true;
            break;
          }
        }
        if (resolved) break;
      }
    }
  }

  // 提前同步全部官道与城街路权走廊，供 15 类 Blender 实雕宋代建筑全域防穿模规划使用（先于林木生成，树木自动绕开建筑！）
  roadCorridorGuard.ingestWorldRoads(roads, 1.0);
  const mainWorldSongBuildingPlacements = planMainWorldSongBuildings({
    groundAt,
    collisionGuard,
    roadCorridorGuard,
    colliders,
    buildings,
  });
  const songBuildingInstancer = createSongBuildingInstancer(root, mainWorldSongBuildingPlacements, {
    namePrefix: 'world-sculpted-bldg',
    castShadowLod0: true,
    streetNearScale: 0.92,
    streetFarScale: 0.85,
  });

  // 全卷苍翠混交林、万竿潇湘竹海、十里绯桃林、农家硕果园与山野水岸灌木丛（并环抱每处林间高脚屋与竹篱小院）
  const woodlands = createSongWoodlands({
    root,
    surfaces,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    stiltSites: woodlandStilts.sites,
    detailScale,
  });
  riverLandmarkSites.push(...woodlands.placedSites);
  yield step('woodlands', 95, '万木春深 · 晕染潇湘竹海与十里桃林', '植下层峦苍松、万竿修竹、春郊绯桃与山间高脚草堂…');

  // 渔村、江滩、内河与湖畔北宋渔家风物：搁浅残破旧渔舟、竹竿晾晒菱纹麻渔网架、鱼篓修网渔翁与水岸四角扳罾大网
  const fisherfolk = createSongFisherfolk({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    detailScale,
  });
  riverLandmarkSites.push(...(fisherfolk.placedSites ?? []));

  // Painted Valley + touch-grass 手绘茵茵柔草甸与四色缤纷花草地（近景清晰、中景没骨柔晕、远景山水花色罩染 + 千亩芳甸花海！）
  const paintedMeadows = createPaintedMeadows({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    detailScale,
    builders: { ribbon },
  });
  riverLandmarkSites.push(...(paintedMeadows.placedSites ?? []));
  yield step('meadows', 98, '芳甸点睛 · 罩染四色花海与人间风物', '点缀千亩芳草花甸、水岸荷塘、白鹅酒旗与御剑仙踪…');

  const weedSkirtMesh = createPileWeedSkirtMesh(pilingWaterPoints, waterfrontTime);
  if (weedSkirtMesh) root.add(weedSkirtMesh);

  // 全卷北宋风物小景系统：水村山郭酒旗茶肆、春岸绯桃落英、浅湾十里碧荷红莲、曲项白鹅、晒秋竹匾、青蓝染布、大竹筒水车与苍松石案雅集
  const songVignettes = createSongVignettes({
    root,
    mats,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    groundAt,
    detailScale,
    builders: { box, beam, roof },
  });

  // 主角御剑入画与柔光补光
  const player = createHero();
  player.position.set(...MAP.start);
  root.add(player);
  const heroFill = new THREE.PointLight(0xffe9ce, .38, 3.8, 2);
  heroFill.position.set(0, 1.72, -.62);
  player.add(heroFill);

  const ambient = createAmbientLife(root, boats, groundAt, colliders);
  for (const boat of boats) {
    if (!boat?.isGroup) continue;
    if (boat.userData?.skipConsolidate || boat.userData?.isGrandTreasureShip) continue;
    const excluded = new Set();
    const crew = boat.getObjectByName('boat-crew');
    const idle = (boat.userData.action ?? 'pole') === 'idle' && !(boat.userData.speed > 0);
    if (crew && !idle) excluded.add(crew);
    boat.traverse(object => { if (object.isMesh && object.geometry?.type === 'RingGeometry') excluded.add(object); });
    try { consolidate(boat, excluded); } catch (error) { console.warn('船只合并失败', error); }
    if (crew) {
      crew.traverse(object => { if (object.isMesh) object.castShadow = false; });
      if (idle) crew.visible = true;
    }
  }

  const villageLife = createVillageLife(root, { groundAt, buildings, roads, surfaces, colliders });
  const livingWorld = createSongLivingWorld({
    root,
    groundAt,
    surfaces,
    plains: ALLUVIAL_PLAINS,
    islandSurfaces,
    buildings,
    roads,
    placedSites: [...riverLandmarkSites, ...(scrollSettlements.placedSites ?? [])],
    countyTown,
    waterCity,
    northernFrontier,
  });
  const pineBuildingBoxes = buildings.map(building => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of building.footprint) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minZ) minZ = p[1];
      if (p[1] > maxZ) maxZ = p[1];
    }
    let cMinX = 1, cMaxX = -1, cMinZ = 1, cMaxZ = -1;
    if (building.courtyardFootprint?.length) {
      cMinX = Infinity; cMaxX = -Infinity; cMinZ = Infinity; cMaxZ = -Infinity;
      for (const p of building.courtyardFootprint) {
        if (p[0] < cMinX) cMinX = p[0];
        if (p[0] > cMaxX) cMaxX = p[0];
        if (p[1] < cMinZ) cMinZ = p[1];
        if (p[1] > cMaxZ) cMaxZ = p[1];
      }
    }
    return { minX: minX - 2.3, maxX: maxX + 2.3, minZ: minZ - 2.3, maxZ: maxZ + 2.3, cMinX: cMinX - 0.5, cMaxX: cMaxX + 0.5, cMinZ: cMinZ - 0.5, cMaxZ: cMaxZ + 0.5 };
  });
  const pineRoadBoxes = roads.map(roadItem => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of roadItem.samples) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[2] < minZ) minZ = p[2];
      if (p[2] > maxZ) maxZ = p[2];
    }
    return { minX: minX - 2, maxX: maxX + 2, minZ: minZ - 2, maxZ: maxZ + 2, samples: roadItem.samples };
  });
  const PINE_CELL = 64;
  const pineBldGrid = new Map();
  const pineRoadGrid = new Map();
  const addToGrid = (grid, minX, maxX, minZ, maxZ, item) => {
    const gx0 = Math.floor(minX / PINE_CELL), gx1 = Math.floor(maxX / PINE_CELL);
    const gz0 = Math.floor(minZ / PINE_CELL), gz1 = Math.floor(maxZ / PINE_CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const k = `${gx},${gz}`;
        let arr = grid.get(k);
        if (!arr) { arr = []; grid.set(k, arr); }
        arr.push(item);
      }
    }
  };
  for (let i = 0; i < pineBuildingBoxes.length; i++) {
    const b = pineBuildingBoxes[i];
    const ux0 = b.cMinX <= b.cMaxX ? Math.min(b.minX, b.cMinX) : b.minX;
    const ux1 = b.cMinX <= b.cMaxX ? Math.max(b.maxX, b.cMaxX) : b.maxX;
    const uz0 = b.cMinZ <= b.cMaxZ ? Math.min(b.minZ, b.cMinZ) : b.minZ;
    const uz1 = b.cMinZ <= b.cMaxZ ? Math.max(b.maxZ, b.cMaxZ) : b.maxZ;
    addToGrid(pineBldGrid, ux0, ux1, uz0, uz1, b);
  }
  for (let i = 0; i < pineRoadBoxes.length; i++) {
    const r = pineRoadBoxes[i];
    addToGrid(pineRoadGrid, r.minX, r.maxX, r.minZ, r.maxZ, r);
  }
  const removedPines = new Set();
  for (const tree of root.children.filter(object => object.name === 'pine')) {
    const tx = tree.position.x, tz = tree.position.z;
    const gKey = `${Math.floor(tx / PINE_CELL)},${Math.floor(tz / PINE_CELL)}`;
    const bCand = pineBldGrid.get(gKey);
    let intersectsBuilding = false;
    if (bCand) {
      for (let i = 0; i < bCand.length; i++) {
        const b = bCand[i];
        if ((tx > b.minX && tx < b.maxX && tz > b.minZ && tz < b.maxZ) ||
            (tx > b.cMinX && tx < b.cMaxX && tz > b.cMinZ && tz < b.cMaxZ)) {
          intersectsBuilding = true;
          break;
        }
      }
    }
    let intersectsRoad = false;
    if (!intersectsBuilding) {
      const rCand = pineRoadGrid.get(gKey);
      if (rCand) {
        for (let i = 0; i < rCand.length && !intersectsRoad; i++) {
          const r = rCand[i];
          if (tx > r.minX && tx < r.maxX && tz > r.minZ && tz < r.maxZ) {
            const samps = r.samples;
            for (let j = 0; j < samps.length; j++) {
              const dx = samps[j][0] - tx, dz = samps[j][2] - tz;
              if (dx * dx + dz * dz < 4) { intersectsRoad = true; break; }
            }
          }
        }
      }
    }
    const intersectsPaved = !intersectsBuilding && !intersectsRoad && Boolean(groundAt.isInPavedZone?.(tx, tz, 1.2));
    if (intersectsBuilding || intersectsRoad || intersectsPaved) {
      removedPines.add(tree);
      tree.removeFromParent();
    }
  }
  if (removedPines.size > 0) {
    let w = 0;
    for (let i = 0; i < branches.length; i++) {
      if (!removedPines.has(branches[i].parent)) branches[w++] = branches[i];
    }
    branches.length = w;
  }

  const foliageTime = uniform(0);
  const worldWindPosNode = makeWorldTreeWindPositionNode();
  mats.foliage.positionNode = worldWindPosNode;
  const pineCrownMaterial = standard(0xffffff, {
    vertexColors: true,
    roughness: .85,
    side: THREE.DoubleSide,
  });
  pineCrownMaterial.positionNode = worldWindPosNode;
  const crownInstances = new THREE.InstancedMesh(pineCrownGeometry, pineCrownMaterial, branches.length);
  root.add(crownInstances);
  root.updateWorldMatrix(true, true);
  const rootInverse = root.matrixWorld.clone().invert(), crownMatrix = new THREE.Matrix4();
  branches.forEach((branch, i) => {
    crownInstances.setMatrixAt(i, crownMatrix.copy(rootInverse).multiply(branch.matrixWorld));
    branch.visible = false;
  });
  crownInstances.computeBoundingSphere();

  consolidate(bridge, new Set([bridgeDeck]));

  yield step('pre-consolidate', 99, '合卷润色 · 凝练万象山河光影', '合并全卷静态批次，校验无瑕网格与水面波光…');
  // 贴地台基、平铺道路与细微动态点景免投射冗余阴影（主体殿宇楼阁、山峦、巨舰与飞剑完整投射阴影，Draw Call 立减 2000+！）
  for (const b of buildings) {
    if (b?.foundation) b.foundation.castShadow = false;
  }
  for (const r of roads) {
    if (r?.mesh) r.mesh.castShadow = false;
  }
  for (const boat of boats) {
    if (boat && !boat.userData?.isGrandTreasureShip) {
      boat.traverse(obj => { if (obj.isMesh) obj.castShadow = false; });
    }
  }
  for (const dyn of [
    ...countyTown.dynamicExclusions,
    ...marketTowns.dynamicExclusions,
    ...northernFrontier.dynamicExclusions,
    ...waterCity.dynamicExclusions,
    ...wuxiaWonders.dynamicExclusions,
    ...farmlandsAndSuburbs.dynamicExclusions,
    ...transportSystem.dynamicExclusions,
    ...mountainHamlets.exclusions,
    ...details.dynamic,
    ...riverWalkers.map(w => w.group),
    ...southWalkers.map(w => w.group),
    ...riverRafts.map(r => r.group),
    ...alpineExclusions,
    ...scrollSettlements.animated,
    ...songVignettes.dynamic,
  ]) {
    dyn?.traverse?.(obj => { if (obj.isMesh) obj.castShadow = false; });
  }
  const bridgeRoadMeshes = roads
    .filter(r => r?.samples?.some(p => Math.abs(p[0] + 310) < 180 && Math.abs(p[2]) < 180))
    .map(r => r.mesh)
    .filter(Boolean);

  // ★ 全卷无损材质去重 + 缺失 UV 兜底（覆盖全部静态标准材质与无自定义节点的静态 NodeMaterial，立减数百个重复 WGSL 管线编译与 Draw Call！）
  {
    const canonicalMats = new Map();
    const isPlainStaticNodeMat = m => (
      m.isNodeMaterial
      && (m.type === 'MeshStandardNodeMaterial' || m.type === 'MeshLambertNodeMaterial' || m.type === 'MeshBasicNodeMaterial')
      && !m.localPositionNode
      && !m.postDiffuseColorNode
      && !m.positionNode
      && !m.colorNode
      && !m.opacityNode
      && !m.emissiveNode
      && !m.normalNode
      && !m.roughnessNode
      && !m.metalnessNode
      && !m.fragmentNode
      && !m.outputNode
      && !m.backdropNode
      && !m.alphaTestNode
      && !m.vertexNode
      && !m.envNode
    );
    const keyOfMat = m => {
      if (!m || m.uniforms || m.userData?.noDedupe || m.userData?.dynamicMat) return null;
      const plainNode = isPlainStaticNodeMat(m);
      if (m.isNodeMaterial && !plainNode) return null;
      if (!plainNode && m.type !== 'MeshStandardMaterial' && m.type !== 'MeshBasicMaterial' && m.type !== 'MeshLambertMaterial') return null;
      // 仅对静态非发光动画材质去重（跳过带自定义 emissive 动画或夜灯标记的材质）
      if (m.userData?.isNightLamp || m.userData?.lanternGlow || m.name?.includes('lantern') || m.name?.includes('glow')) return null;
      return [
        m.type,
        m.color ? m.color.getHex() : -1,
        m.emissive ? m.emissive.getHex() : 0,
        Math.round((m.emissiveIntensity ?? 1) * 100),
        Math.round((m.roughness ?? 1) * 100),
        Math.round((m.metalness ?? 0) * 100),
        Math.round((m.opacity ?? 1) * 100),
        m.transparent ? 1 : 0,
        m.depthWrite ? 1 : 0,
        m.depthTest === false ? 0 : 1,
        m.vertexColors ? 1 : 0,
        m.side,
        Math.round((m.alphaTest ?? 0) * 100),
        m.flatShading ? 1 : 0,
        m.fog === false ? 0 : 1,
        m.polygonOffset ? `${m.polygonOffsetFactor},${m.polygonOffsetUnits}` : '0',
        m.map?.id ?? 0,
        m.bumpMap?.id ?? 0,
        Math.round((m.bumpScale ?? 0) * 1000),
        m.normalMap?.id ?? 0,
        m.normalScale ? `${Math.round(m.normalScale.x * 100)},${Math.round(m.normalScale.y * 100)}` : '0',
        m.roughnessMap?.id ?? 0,
        m.metalnessMap?.id ?? 0,
        m.alphaMap?.id ?? 0,
        m.aoMap?.id ?? 0,
        m.emissiveMap?.id ?? 0,
        m.blending,
        m.userData?.noCastShadow ? 1 : 0,
        m.userData?.isSongRoad ? 1 : 0,
      ].join('|');
    };
    const ensureUv = (geom, mat) => {
      if (!geom?.attributes?.position || geom.attributes.uv) return;
      if (mat && (mat.map || mat.bumpMap || mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.alphaMap || mat.isNodeMaterial)) {
        const pos = geom.attributes.position;
        const uvArr = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          uvArr[i * 2] = (pos.getX(i) + pos.getZ(i)) * 0.25;
          uvArr[i * 2 + 1] = pos.getY(i) * 0.25;
        }
        geom.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
      }
    };
    root.traverse(obj => {
      if (!obj.isMesh && !obj.isInstancedMesh) return;
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) {
          const m = obj.material[i];
          const k = keyOfMat(m);
          if (k) {
            let shared = canonicalMats.get(k);
            if (!shared) { shared = m; canonicalMats.set(k, shared); }
            else obj.material[i] = shared;
          }
          ensureUv(obj.geometry, obj.material[i]);
        }
      } else if (obj.material) {
        const k = keyOfMat(obj.material);
        if (k) {
          let shared = canonicalMats.get(k);
          if (!shared) { shared = obj.material; canonicalMats.set(k, shared); }
          else obj.material = shared;
        }
        ensureUv(obj.geometry, obj.material);
      }
    });
  }

  // 合并静态建筑与点景网格，完整保留所有动态行人、竹筏、航标、烟云、舟楫与水面！
  consolidate(root, new Set([
    player,
    atmosphere.clouds,
    ambient.root,
    villageLife.root,
    livingWorld.root,
    countyTown.staticGroup,
    marketTowns.staticGroup,
    mountainSanctuaries.staticGroup,
    northernFrontier.staticGroup,
    waterCity.staticGroup,
    wuxiaWonders.staticGroup,
    farmlandsAndSuburbs.staticGroup,
    transportSystem.staticGroup,
    ...mistPlanes,
    ...mountainHamlets.exclusions,
    ...details.dynamic,
    ...details.foundations.map(item => item.mesh),
    details.ferry.deck,
    ...waterMeshes,
    ...boats,
    ...riverWalkers.map(walker => walker.group),
    ...southWalkers.map(walker => walker.group),
    ...riverRafts.map(raft => raft.group),
    ...southBuoys.flatMap(buoy => [buoy.mesh, buoy.glow].filter(Boolean)),
    ...branches,
    ...surfaces.map(s => s.mesh),
    ...buildings.map(b => b.foundation),
    bridge,
    ...bridgeRoadMeshes,
    dockDeck,
    fallsMesh,
    ...alpineExclusions,
    ...(weedSkirtMesh ? [weedSkirtMesh] : []),
    ...scrollSettlements.animated,
    ...songVignettes.dynamic,
    ...countyTown.dynamicExclusions,
    ...marketTowns.dynamicExclusions,
    ...pagodas.dynamicExclusions,
    ...mountainSanctuaries.dynamicExclusions,
    ...treasureShips.dynamicExclusions,
    ...northernFrontier.dynamicExclusions,
    ...waterCity.dynamicExclusions,
    ...wuxiaWonders.dynamicExclusions,
    ...farmlandsAndSuburbs.dynamicExclusions,
    ...transportSystem.dynamicExclusions,
    woodlands.root,
    fisherfolk.root,
    paintedMeadows.root,
  ]));
  branches.forEach(branch => branch.removeFromParent());
  root.children.filter(object => object.name === 'pine' && object.children.length === 0).forEach(tree => tree.removeFromParent());

  // 预合并全部房屋台基为单批次网格（零克隆直写加速，节省 ~2400 Draw Calls！）
  root.updateWorldMatrix(true, true);
  // 冻结全卷全部踏道/丹陛/高台可行走表面世界矩阵，保证徒步与NPC登阶零陷膝！
  finalizeWalkableArchitectureSurfaces();
  const rootInvForFoundations = root.matrixWorld.clone().invert();
  const foundationGeosByMat = new Map();
  const fMat4 = new THREE.Matrix4();
  for (const b of buildings) {
    const f = b?.foundation;
    if (!f?.isMesh || !f.geometry?.attributes?.position || !f.material) continue;
    const totalCount = f.geometry.index ? f.geometry.index.count : f.geometry.attributes.position.count;
    if (totalCount <= 0) continue;
    fMat4.copy(rootInvForFoundations).multiply(f.matrixWorld);
    const key = f.material.uuid + ':' + Object.keys(f.geometry.attributes).sort().join(',');
    let bucket = foundationGeosByMat.get(key);
    if (!bucket) {
      bucket = { material: f.material, entries: [] };
      foundationGeosByMat.set(key, bucket);
    }
    bucket.entries.push({ geom: f.geometry, me: Float64Array.from(fMat4.elements), start: 0, count: totalCount });
  }
  const foundationBatchMeshes = [];
  for (const { material, entries } of foundationGeosByMat.values()) {
    const mergedF = mergeEntriesDirect(entries);
    if (mergedF) {
      const fm = mesh(root, mergedF, material);
      fm.castShadow = false;
      fm.receiveShadow = true;
      fm.visible = false;
      foundationBatchMeshes.push(fm);
    }
  }
  let foundationsBatched = false;

  // 为全卷 ~15,000 株实例化古木树干建立 O(1) 空间哈希圆柱碰撞网格（trunkGrid，彻底告别林木穿模且零性能损耗！）
  {
    const TRUNK_CELL = 16;
    const trunkCells = new Map();
    const instM = new THREE.Matrix4();
    const worldM = new THREE.Matrix4();
    const tPos = new THREE.Vector3();
    const tQuat = new THREE.Quaternion();
    const tScale = new THREE.Vector3();
    let indexedTrunkCount = 0;

    const classifyTrunkMesh = obj => {
      if (!obj.isInstancedMesh || obj.count <= 0) return null;
      const n = (obj.name || '').toLowerCase();
      if (obj.userData?.isTreeTrunkCollider) return { radius: 0.44, height: 5.4 };
      if (n.startsWith('broadleaf-trunks-')) return { radius: 0.42, height: 6.2 };
      if (n.startsWith('song-cypresses-')) return { radius: 0.45, height: 7.4 };
      if (n.startsWith('peach-grove-trunks-')) return { radius: 0.36, height: 4.5 };
      if (n.startsWith('orchard-trunks-')) return { radius: 0.34, height: 4.2 };
      if (n === 'willow-trunks' || n === 'jiangnan-weeping-willow-trunks') return { radius: 0.40, height: 5.2 };
      return null;
    };

    root.traverse(obj => {
      const spec = classifyTrunkMesh(obj);
      if (!spec) return;
      for (let i = 0; i < obj.count; i++) {
        obj.getMatrixAt(i, instM);
        worldM.multiplyMatrices(obj.matrixWorld, instM);
        worldM.decompose(tPos, tQuat, tScale);
        const s = Math.max(0.4, (Math.abs(tScale.x) + Math.abs(tScale.z)) * 0.5);
        const sy = Math.max(0.4, Math.abs(tScale.y));
        const tx = tPos.x, ty = tPos.y, tz = tPos.z;
        // 保护起始点附近空中安全区
        if (Math.hypot(tx - MAP.start[0], tz - MAP.start[2]) < 14) continue;
        const r = Math.min(1.1, spec.radius * s);
        const topY = ty + spec.height * sy;
        const gx = Math.floor(tx / TRUNK_CELL);
        const gz = Math.floor(tz / TRUNK_CELL);
        const key = `${gx},${gz}`;
        let bucket = trunkCells.get(key);
        if (!bucket) {
          bucket = [];
          trunkCells.set(key, bucket);
        }
        bucket.push(tx, tz, r, ty - 0.5, topY);
        indexedTrunkCount++;
      }
    });

    if (indexedTrunkCount > 0) {
      colliders.push({
        type: 'trunkGrid',
        cell: TRUNK_CELL,
        cells: trunkCells,
        count: indexedTrunkCount,
      });
    }
  }

  // 收集细微动态行人/小舟供千米外亚像素视距裁剪（建筑、城垣、山峦、林木与巨舰全程常驻可见！）
  const positionCulledProps = [
    ...boats.filter(b => b && !b.userData?.isGrandTreasureShip),
    ...riverWalkers.map(w => w.group),
    ...southWalkers.map(w => w.group),
    ...riverRafts.map(r => r.group),
    ...scrollSettlements.animated,
    ...songVignettes.dynamic.filter(o => o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...farmlandsAndSuburbs.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...marketTowns.dynamicExclusions.filter(o => o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...mountainSanctuaries.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...northernFrontier.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
    ...transportSystem.dynamicExclusions.filter(o => !o?.isInstancedMesh && o?.position && (o.position.x !== 0 || o.position.z !== 0)),
  ].filter(Boolean);

  // WebGPU TSL 平面反射通道（ReflectorBaseNode.updateBefore）：镜像渲染时跳过细碎草花、农田茶树、村间鸡犬、
  // 远处细微行人，并收束反射视距至 3400m 且复用主通道阴影贴图（主相机 100% 完整保留，省去大量重复渲染！）
  let waterMirrorWarmupDefer = 0;
  let curViewerSpeed = 0;
  const setWaterMirrorWarmupDefer = (frames = 0) => { waterMirrorWarmupDefer = Math.max(0, frames | 0); };
  const reflBase = river?.userData?.reflector?._reflectorBaseNode;
  if (reflBase && typeof reflBase.updateBefore === 'function') {
    const skipInWaterMirror = [
      player,
      woodlands.root,
      villageLife.root,
      livingWorld.root,
      paintedMeadows.root,
      fisherfolk.root,
      ambient.root,
      farmlandsAndSuburbs.root,
      transportSystem.root,
      marketTowns.root,
      mountainSanctuaries.root,
      countyTown.staticGroup,
      northernFrontier.staticGroup,
      waterCity.staticGroup,
      wuxiaWonders.staticGroup,
      wuxiaWonders.dynamicGroup,
      ...(waterfrontFlora?.meshes ?? []),
      ...farmlandsAndSuburbs.dynamicExclusions,
      ...transportSystem.dynamicExclusions,
      ...countyTown.dynamicExclusions,
      ...marketTowns.dynamicExclusions,
      ...pagodas.dynamicExclusions,
      ...mountainSanctuaries.dynamicExclusions,
      ...northernFrontier.dynamicExclusions,
      ...waterCity.dynamicExclusions,
      ...wuxiaWonders.dynamicExclusions,
      ...scrollSettlements.animated,
      ...riverWalkers.map(w => w.group),
      ...southWalkers.map(w => w.group),
      ...details.dynamic,
      ...songVignettes.dynamic,
      ...alpineExclusions,
    ].filter(Boolean);
    const origUpdateBefore = reflBase.updateBefore;
    let reflFrameTick = 0;
    reflBase.updateBefore = function (frame) {
      // 首帧 96% 预热期间暂缓平面水镜二次渲染，进画第 2 帧在揭幕丝绢渐隐期间立刻补齐镜面反射，直降首帧卡顿！
      if (waterMirrorWarmupDefer > 0) {
        waterMirrorWarmupDefer--;
        return;
      }
      // 缓飞/漫步每 2 帧更新平面水镜，高速疾飞 (>26m/s) 每 4 帧更新并收束反射远裁至 1000m，大幅缓解高速御剑 GPU 双通道压力！
      const reflStep = curViewerSpeed > 26 ? 4 : 2;
      if (reflFrameTick++ > 1 && (reflFrameTick % reflStep) !== 0) return;
      const prevVis = new Array(skipInWaterMirror.length);
      for (let i = 0; i < skipInWaterMirror.length; i++) {
        prevVis[i] = skipInWaterMirror[i].visible;
        skipInWaterMirror[i].visible = false;
      }
      const cam = frame?.camera;
      const prevFar = cam?.far;
      const reflFarLimit = curViewerSpeed > 26 ? 1000 : 1250;
      const clampedFar = Boolean(cam && typeof cam.updateProjectionMatrix === 'function' && prevFar > reflFarLimit);
      if (clampedFar) {
        cam.far = reflFarLimit;
        cam.updateProjectionMatrix();
      }
      const shadowMap = frame?.renderer?.shadowMap;
      const prevShadowAuto = shadowMap?.autoUpdate;
      if (shadowMap) shadowMap.autoUpdate = false;
      try {
        return origUpdateBefore.call(this, frame);
      } finally {
        if (shadowMap) shadowMap.autoUpdate = prevShadowAuto;
        if (clampedFar) {
          cam.far = prevFar;
          cam.updateProjectionMatrix();
        }
        for (let i = 0; i < skipInWaterMirror.length; i++) {
          skipInWaterMirror[i].visible = prevVis[i];
        }
      }
    };
  }

  // P0 GPU 分层视距与阴影裁剪表 + 20km 全卷超宽静态 InstancedMesh 实例紧凑器（彻底消除千万级远景草木/庄稼/芦苇/林冠三角面！）
  let instCullTable = null;
  let staticInstCompactors = null;
  let lastCullX = 1e9, lastCullZ = 1e9;
  let lastCompactX = 1e9, lastCompactZ = 1e9;
  const isDescendantOf = (obj, ancestor) => {
    if (!ancestor) return false;
    let p = obj;
    while (p) {
      if (p === ancestor) return true;
      p = p.parent;
    }
    return false;
  };
  const villageActorSet = new Set(villageLife?.actorMeshes ?? []);
  const buildInstCullTable = () => {
    const list = [];
    const compactors = [];
    const tmpBox = new THREE.Box3();
    const tmpSphere = new THREE.Sphere();
    const tmpVec = new THREE.Vector3();
    root.updateMatrixWorld(true);
    root.traverse(obj => {
      if (!obj.isMesh || obj.isWater) return;
      if (isDescendantOf(obj, player)) return;
      const inDynamicLife = isDescendantOf(obj, livingWorld?.root) || villageActorSet.has(obj) || isDescendantOf(obj, ambient?.root);
      const nm = obj.name || '';
      const pnm = obj.parent?.name || '';
      const isFineFoliage = /tea-bushes|wheat-fields|rapeseed|vegetable-beds|rice-seedling|paddy|reeds|cattails|yellow-iris|shrubs|fallen-petals|baskets|shoots|moss-dots|meadow|crop|flower|grass|lotus|lily|tuft|petal|bush/i.test(nm)
        || /rice-seedling|painted-valley-flower-meadows/i.test(pnm)
        || isDescendantOf(obj, paintedMeadows?.root);
      const isTreeChunk = !isFineFoliage && (
        /broadleaf|cypress|bamboo|peach-grove|orchard|pine|willow|tree|canopy|crown|trunk/i.test(nm)
        || isDescendantOf(obj, woodlands?.root)
      );
      const isTerrainOrHorizon = /continuous-mountain-coast|continuous-plain-coast|continuous-island-coast|alluvial-plain-|reflective-great-river/i.test(nm)
        || obj.material === mats.mountain
        || obj.material === mats.earth;
      if (isTerrainOrHorizon) {
        if (obj.castShadow) obj.castShadow = false;
        obj.matrixAutoUpdate = false;
      }
      const isMergedPropChunk = !isTerrainOrHorizon && !isFineFoliage && !isTreeChunk && (
        nm === 'long-scroll-static-chunk'
        || nm === 'song-fisherfolk-props-merged'
        || nm === 'song-fishing-nets-merged'
        || isDescendantOf(obj, villageLife?.root)
        || isDescendantOf(obj, wuxiaWonders?.staticGroup)
        || isDescendantOf(obj, farmlandsAndSuburbs?.root)
      );
      if (!inDynamicLife && (isMergedPropChunk || isFineFoliage || isTreeChunk) && !isDescendantOf(obj, transportSystem?.root)) {
        obj.matrixAutoUpdate = false;
      }
      if (obj.isInstancedMesh) {
        if (!obj.boundingSphere) obj.computeBoundingSphere();
        if (obj.boundingSphere) {
          tmpSphere.copy(obj.boundingSphere).applyMatrix4(obj.matrixWorld);
        } else {
          tmpBox.setFromObject(obj);
          tmpBox.getBoundingSphere(tmpSphere);
        }
        if (!Number.isFinite(tmpSphere.radius) || tmpSphere.radius <= 0) return;

        // 对大跨度静态 InstancedMesh（林木区块 >160m，全卷其他实例化 >650m）启用近清远淡按距离动态紧凑缓冲！
        const compactRadMin = (isFineFoliage || isTreeChunk) ? 160 : 650;
        if (!inDynamicLife && obj.count >= 48 && tmpSphere.radius > compactRadMin && obj.instanceMatrix.usage !== THREE.DynamicDrawUsage) {
          const total = obj.count;
          const baseMat = new Float32Array(obj.instanceMatrix.array);
          const baseCol = obj.instanceColor ? new Float32Array(obj.instanceColor.array) : null;
          const instAttrs = [];
          const attrs = obj.geometry?.attributes;
          if (attrs) {
            for (const aName of Object.keys(attrs)) {
              const attr = attrs[aName];
              if (attr?.isInstancedBufferAttribute && attr.count >= total) {
                instAttrs.push({
                  attr,
                  itemSize: attr.itemSize,
                  base: new Float32Array(attr.array),
                });
              }
            }
          }
          const xs = new Float32Array(total);
          const zs = new Float32Array(total);
          const wm = obj.matrixWorld;
          for (let i = 0; i < total; i++) {
            const off = i * 16;
            tmpVec.set(baseMat[off + 12], baseMat[off + 13], baseMat[off + 14]).applyMatrix4(wm);
            xs[i] = tmpVec.x;
            zs[i] = tmpVec.z;
          }
          const isMountainPine = /mountain-pine/i.test(nm) || /mountain-pine/i.test(pnm);
          const cullR = isFineFoliage ? 210 : (isMountainPine ? 820 : (isTreeChunk ? 480 : 840));
          // 远景大块林木树冠/植被紧凑实例关闭全局阴影投射，避免 50 万+ 树冠三角面重复光栅入阴影贴图！
          if (isTreeChunk || isFineFoliage) obj.castShadow = false;
          obj.frustumCulled = false;
          compactors.push({
            obj,
            total,
            baseMat,
            baseCol,
            instAttrs,
            xs,
            zs,
            cullR2: cullR * cullR,
          });
          return;
        }
      } else {
        if (!obj.castShadow && !isMergedPropChunk) return;
        if (!obj.geometry?.boundingSphere) obj.geometry?.computeBoundingSphere();
        if (obj.geometry?.boundingSphere) {
          tmpSphere.copy(obj.geometry.boundingSphere).applyMatrix4(obj.matrixWorld);
        } else {
          return;
        }
      }
      if (inDynamicLife) return;
      if (!isFineFoliage && !isTreeChunk && !isMergedPropChunk && !obj.castShadow) return;
      if (!Number.isFinite(tmpSphere.radius) || tmpSphere.radius <= 0) return;
      const isFisherProp = nm === 'song-fisherfolk-props-merged' || nm === 'song-fishing-nets-merged';
      list.push({
        obj,
        cx: tmpSphere.center.x,
        cz: tmpSphere.center.z,
        radius: tmpSphere.radius,
        origCastShadow: Boolean(obj.castShadow),
        maxVisDist: isFineFoliage ? 210 : (isTreeChunk ? 560 : (isFisherProp ? 520 : (isMergedPropChunk ? 700 : 0))),
      });
    });
    staticInstCompactors = compactors;
    return list;
  };

  const viewerPosition = new THREE.Vector3(...MAP.start);
  const prevViewerPos = new THREE.Vector3(...MAP.start);
  let wakeDirX = 0, wakeDirZ = -1, wakeTrailTimer = 0, wakeInitialized = false;
  let compactQueueIdx = -1;
  let compactTargetX = 0, compactTargetZ = 0, compactFastScale = 1.0;
  let lastFastLodState = false;
  function update(dt, time, state = {}) {
    mats.water.uniforms.time.value = time;
    SONG_TERRAIN_TIME_UNIFORM.value = time;
    if (dt > 0) {
      foliageTime.value += dt;
      waterfrontTime.value += dt;
    }
    atmosphere.update(time);
    updateHero(player, dt, time, state);
    if (state.player) {
      if (!foundationsBatched) {
        foundationsBatched = true;
        for (const b of buildings) {
          if (b?.foundation) b.foundation.visible = false;
        }
        for (const fm of foundationBatchMeshes) fm.visible = true;
      }
      viewerPosition.fromArray(state.player.position);
      const rawSpd = state.player?.speed ?? (dt > 1e-4 ? viewerPosition.distanceTo(prevViewerPos) / dt : 0);
      curViewerSpeed = Number.isFinite(rawSpd) ? rawSpd : 0;
      const vx = viewerPosition.x, vz = viewerPosition.z;
      const fastFlightLod = curViewerSpeed > 34;
      const npcMaxDistSq = fastFlightLod ? (520 * 520) : (720 * 720);
      for (let i = 0; i < positionCulledProps.length; i++) {
        const obj = positionCulledProps[i];
        const dx = obj.position.x - vx, dz = obj.position.z - vz;
        obj.visible = dx * dx + dz * dz <= npcMaxDistSq;
      }
      if (!instCullTable) instCullTable = buildInstCullTable();
      const cullThreshSq = fastFlightLod ? (55 * 55) : (18 * 18);
      if (fastFlightLod !== lastFastLodState || (vx - lastCullX) * (vx - lastCullX) + (vz - lastCullZ) * (vz - lastCullZ) > cullThreshSq) {
        lastCullX = vx;
        lastCullZ = vz;
        lastFastLodState = fastFlightLod;
        const visScale = fastFlightLod ? 0.78 : 1.0;
        for (let i = 0; i < instCullTable.length; i++) {
          const item = instCullTable[i];
          const d = Math.hypot(item.cx - vx, item.cz - vz);
          if (item.maxVisDist > 0) {
            item.obj.visible = d <= item.maxVisDist * visScale + item.radius;
          }
          if (item.origCastShadow) {
            item.obj.castShadow = item.obj.visible && d <= 150 + Math.min(item.radius, 180);
          }
        }
      }
      const compactThreshSq = fastFlightLod ? (72 * 72) : (32 * 32);
      if (staticInstCompactors && (compactQueueIdx < 0) && ((vx - lastCompactX) * (vx - lastCompactX) + (vz - lastCompactZ) * (vz - lastCompactZ) > compactThreshSq)) {
        lastCompactX = vx;
        lastCompactZ = vz;
        compactTargetX = vx;
        compactTargetZ = vz;
        compactFastScale = fastFlightLod ? 0.65 : 1.0;
        compactQueueIdx = 0;
      }
      if (staticInstCompactors && compactQueueIdx >= 0) {
        // 分帧紧凑刷新（首帧全清，运行期每帧最多 3 组 + addUpdateRange 局部上传），彻底消除高速疾飞时的 13.5ms CPU/总线尖峰！
        const maxPerFrame = dt === 0 ? staticInstCompactors.length : 3;
        const endCi = Math.min(staticInstCompactors.length, compactQueueIdx + maxPerFrame);
        const cvx = compactTargetX, cvz = compactTargetZ;
        const rScaleSq = compactFastScale * compactFastScale;
        for (let ci = compactQueueIdx; ci < endCi; ci++) {
          const sc = staticInstCompactors[ci];
          const { obj, total, baseMat, baseCol, instAttrs, xs, zs, cullR2 } = sc;
          const effR2 = cullR2 <= (240 * 240) ? (cullR2 * rScaleSq) : cullR2;
          const dstMat = obj.instanceMatrix.array;
          const dstCol = baseCol && obj.instanceColor ? obj.instanceColor.array : null;
          let active = 0;
          for (let i = 0; i < total; i++) {
            const dx = xs[i] - cvx;
            const dz = zs[i] - cvz;
            if (dx * dx + dz * dz <= effR2) {
              const srcOff = i * 16;
              dstMat.set(baseMat.subarray(srcOff, srcOff + 16), active * 16);
              if (dstCol) {
                const cSrc = i * 3, cDst = active * 3;
                dstCol[cDst] = baseCol[cSrc];
                dstCol[cDst + 1] = baseCol[cSrc + 1];
                dstCol[cDst + 2] = baseCol[cSrc + 2];
              }
              for (let ai = 0; ai < instAttrs.length; ai++) {
                const ia = instAttrs[ai];
                const sz = ia.itemSize;
                const sOff = i * sz, dOff = active * sz;
                for (let k = 0; k < sz; k++) ia.attr.array[dOff + k] = ia.base[sOff + k];
              }
              active++;
            }
          }
          obj.count = active;
          obj.visible = active > 0;
          if (active > 0) {
            obj.instanceMatrix.clearUpdateRanges?.();
            obj.instanceMatrix.addUpdateRange?.(0, active * 16);
            obj.instanceMatrix.needsUpdate = true;
            if (dstCol && obj.instanceColor) {
              obj.instanceColor.clearUpdateRanges?.();
              obj.instanceColor.addUpdateRange?.(0, active * 3);
              obj.instanceColor.needsUpdate = true;
            }
            for (let ai = 0; ai < instAttrs.length; ai++) {
              const ia = instAttrs[ai];
              ia.attr.clearUpdateRanges?.();
              ia.attr.addUpdateRange?.(0, active * ia.itemSize);
              ia.attr.needsUpdate = true;
            }
          }
        }
        compactQueueIdx = endCi >= staticInstCompactors.length ? -1 : endCi;
      }
      const qingxiDistSq = (vx - 178) * (vx - 178) + (vz - 885) * (vz - 885);
      const qingxiVisible = qingxiDistSq <= 680 * 680;
      for (const dyn of countyTown.dynamicExclusions) {
        if (dyn && !dyn.isInstancedMesh) dyn.visible = qingxiVisible;
      }
      const jinxiDistSq = (vx - 4360) * (vx - 4360) + (vz - 1010) * (vz - 1010);
      if (waterCity?.root) waterCity.root.visible = jinxiDistSq <= 2650 * 2650;
      const jinxiVisible = jinxiDistSq <= 750 * 750;
      for (const dyn of waterCity.dynamicExclusions) {
        if (dyn && !dyn.isInstancedMesh) dyn.visible = jinxiVisible;
      }
      const yunshuoDistSq = (vx + 2640) * (vx + 2640) + (vz + 1615) * (vz + 1615);
      if (northernFrontier?.root) northernFrontier.root.visible = yunshuoDistSq <= 2650 * 2650;
      const yunshuoVisible = yunshuoDistSq <= 780 * 780;
      for (const p of northernFrontier.patrols ?? []) {
        if (p?.group) p.group.visible = yunshuoVisible;
      }
    }
    let viewerSpeed = state.player?.speed ?? 0;
    if (state.player) {
      if (dt > 1e-4 && !viewerSpeed) {
        viewerSpeed = viewerPosition.distanceTo(prevViewerPos) / dt;
      }
      prevViewerPos.copy(viewerPosition);
    }
    // 实时驱动江面低空掠水“一剑分波”凯尔文尾迹、悬停镇水涟漪与近处舟楫水纹
    const wakeUniform = mats.water.uniforms.uWakePos?.value;
    const wakeVelUniform = mats.water.uniforms.uWakeVel?.value;
    const wakeTrail = mats.water.uniforms.uWakeTrail?.value;
    if (wakeUniform) {
      const pv = state.player?.velocity;
      const hSpeed = pv ? Math.hypot(pv[0], pv[2]) : viewerSpeed;
      let targetDirX = wakeDirX, targetDirZ = wakeDirZ;
      if (pv && hSpeed > 0.35) {
        targetDirX = pv[0] / hSpeed;
        targetDirZ = pv[2] / hSpeed;
      } else if (state.player) {
        targetDirX = Math.sin(state.player.yaw);
        targetDirZ = -Math.cos(state.player.yaw);
      }
      const dirBlend = dt > 0 ? (1 - Math.exp(-14 * dt)) : 1;
      wakeDirX = THREE.MathUtils.lerp(wakeDirX, targetDirX, dirBlend);
      wakeDirZ = THREE.MathUtils.lerp(wakeDirZ, targetDirZ, dirBlend);
      const dirNorm = Math.hypot(wakeDirX, wakeDirZ) || 1;
      wakeDirX /= dirNorm;
      wakeDirZ /= dirNorm;

      // 泛舟/踏水/低空御剑三态统一驱动大江凯尔文 V 字分波水纹与船首/足底破浪涟漪！
      const isBoatMode = state.touringMode === 'boat';
      const isWaterWalkMode = Boolean(state.waterWalking);
      const bowOffset = isBoatMode ? 3.85 : (isWaterWalkMode ? 0.35 : 2.25);
      const bowX = viewerPosition.x + wakeDirX * bowOffset;
      const bowZ = viewerPosition.z + wakeDirZ * bowOffset;
      const groundUnderSword = Math.min(groundAt(viewerPosition.x, viewerPosition.z), groundAt(bowX, bowZ));
      const overWater = groundUnderSword < -0.05;
      const waterSurfaceY = sampleRiverSurfaceY(bowX, bowZ, time);
      const altAboveWater = viewerPosition.y - waterSurfaceY;
      const lowAltFade = isBoatMode
        ? (overWater ? (0.55 + Math.min(0.65, hSpeed * 0.085)) : 0)
        : (isWaterWalkMode
          ? (overWater ? Math.max(0, 1 - altAboveWater / 3.0) * (0.62 + Math.min(0.45, hSpeed * 0.045)) : 0)
          : (overWater ? (1 - THREE.MathUtils.smoothstep(altAboveWater, 1.82, 10.6)) : 0));
      const boostFactor = state.player?.boosting ? 1 : THREE.MathUtils.smoothstep(hSpeed, isBoatMode ? 9 : 34, isBoatMode ? 18 : 96);

      wakeUniform.set(bowX, altAboveWater, bowZ, lowAltFade);
      if (wakeVelUniform) {
        wakeVelUniform.set(wakeDirX, wakeDirZ, hSpeed, boostFactor);
      }

      if (wakeTrail && wakeTrail.length === WAKE_TRAIL_LENGTH) {
        const minSkimSpeed = isBoatMode ? 0.45 : (isWaterWalkMode ? 0.55 : 1.8);
        const fullSkimSpeed = isBoatMode ? 3.5 : (isWaterWalkMode ? 4.2 : 7.2);
        const activeSkim = lowAltFade * THREE.MathUtils.smoothstep(hSpeed, minSkimSpeed, fullSkimSpeed);
        const baseHalfW = isBoatMode ? (0.72 + 0.25 * boostFactor) : (isWaterWalkMode ? (0.36 + 0.16 * boostFactor) : (0.34 + 0.16 * boostFactor));
        const jumpDist = Math.hypot(bowX - wakeTrail[1].x, bowZ - wakeTrail[1].y);
        if (!wakeInitialized || jumpDist > 34) {
          for (let k = 0; k < WAKE_TRAIL_LENGTH; k++) {
            wakeTrail[k].set(bowX - wakeDirX * (k * 0.35), bowZ - wakeDirZ * (k * 0.35), baseHalfW, 0);
          }
          wakeInitialized = true;
        } else if (dt > 0) {
          wakeTrailTimer += dt;
          const expandRate = isBoatMode
            ? (0.98 + Math.min(hSpeed, 22) * 0.09)
            : (1.28 + Math.min(hSpeed, 96) * 0.036);
          const decay = Math.exp(-dt * (isBoatMode ? 0.65 : 1.12));
          for (let k = 1; k < WAKE_TRAIL_LENGTH; k++) {
            wakeTrail[k].z = Math.min(11.5, wakeTrail[k].z + dt * expandRate);
            wakeTrail[k].w *= decay;
            if (wakeTrail[k].w < 0.002) wakeTrail[k].w = 0;
          }
          const targetSpacing = isBoatMode
            ? THREE.MathUtils.clamp(0.95 + hSpeed * 0.075, 0.95, 3.6)
            : THREE.MathUtils.clamp(1.55 + hSpeed * 0.048, 1.55, 5.2);
          if (jumpDist >= targetSpacing || (wakeTrailTimer >= 0.075 && jumpDist >= 0.35)) {
            for (let k = WAKE_TRAIL_LENGTH - 1; k >= 2; k--) {
              wakeTrail[k].copy(wakeTrail[k - 1]);
            }
            // 若该采样点岸线已高于水面，自动截断尾迹强度防止冲上陆地
            const sampleShoreFade = 1 - THREE.MathUtils.smoothstep(groundUnderSword, -0.10, -0.02);
            wakeTrail[1].set(bowX, bowZ, baseHalfW, activeSkim * sampleShoreFade);
            wakeTrailTimer = 0;
          }
        }
        const liveShoreFade = 1 - THREE.MathUtils.smoothstep(groundUnderSword, -0.10, -0.02);
        wakeTrail[0].set(
          bowX + wakeDirX * 0.28,
          bowZ + wakeDirZ * 0.28,
          baseHalfW * 0.72,
          activeSkim * liveShoreFade,
        );
      }
    }
    const activityCenters = mats.water.uniforms.uActivityCenters?.value;
    if (activityCenters && boats.length > 0) {
      // 选出距玩家最近的 6 艘江舟更新动态涟漪槽位 [6..11]
      let s0 = null, s1 = null, s2 = null, s3 = null, s4 = null, s5 = null;
      let d0 = Infinity, d1 = Infinity, d2 = Infinity, d3 = Infinity, d4 = Infinity, d5 = Infinity;
      for (let bi = 0; bi < boats.length; bi++) {
        const bp = boats[bi].position;
        const dx = bp.x - viewerPosition.x, dz = bp.z - viewerPosition.z;
        const d2Sq = dx * dx + dz * dz;
        if (d2Sq < d0) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2; s3 = s2; d2 = d1; s2 = s1; d1 = d0; s1 = s0; d0 = d2Sq; s0 = boats[bi]; }
        else if (d2Sq < d1) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2; s3 = s2; d2 = d1; s2 = s1; d1 = d2Sq; s1 = boats[bi]; }
        else if (d2Sq < d2) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2; s3 = s2; d2 = d2Sq; s2 = boats[bi]; }
        else if (d2Sq < d3) { d5 = d4; s5 = s4; d4 = d3; s4 = s3; d3 = d2Sq; s3 = boats[bi]; }
        else if (d2Sq < d4) { d5 = d4; s5 = s4; d4 = d2Sq; s4 = boats[bi]; }
        else if (d2Sq < d5) { d5 = d2Sq; s5 = boats[bi]; }
      }
      const picked = [s0, s1, s2, s3, s4, s5];
      for (let k = 0; k < 6; k++) {
        const bItem = picked[k];
        if (bItem && activityCenters[6 + k]) {
          const moving = (bItem.userData?.speed ?? 0) > .1 || bItem.userData?.isGrandTreasureShip ? 1.15 : .78;
          const wakeR = bItem.userData?.wakeRadius ?? 5.8;
          activityCenters[6 + k].set(bItem.position.x, bItem.position.z, wakeR, moving);
        }
      }
    }
    for (const waterfall of waterfalls) {
      if (waterfall.material) waterfall.update(dt);
      else waterfall.update(dt, time);
    }
    const hasViewer = Boolean(state?.player?.position);
    const activeViewer = hasViewer ? viewerPosition : null;
    ambient.update(dt, activeViewer);
    villageLife.update(dt, activeViewer);
    livingWorld.update(dt, activeViewer);
    details.update(dt, time);
    songVignettes.update(dt);
    countyTown.update(dt);
    marketTowns.update(dt);
    pagodas.update(dt, viewerPosition);
    mountainSanctuaries.update(dt);
    treasureShips.update(dt);
    northernFrontier.update(dt);
    waterCity.update(dt);
    wuxiaWonders.update(dt, time, viewerPosition);
    farmlandsAndSuburbs.update(dt, activeViewer);
    transportSystem.update(dt);
    woodlands.update(dt);
    fisherfolk.update?.(dt);
    paintedMeadows.update(dt, viewerPosition);
    songBuildingInstancer.update(activeViewer, {
      isFastFlight: viewerSpeed > 22,
      isStreetLevel: hasViewer ? (viewerPosition.y - Math.max(0, groundAt(viewerPosition.x, viewerPosition.z))) < 22 : false,
    });

    const wLive = getGlobalWindState();
    const wBoost = 0.75 + wLive.strength * 2.2;
    const vx = viewerPosition.x, vz = viewerPosition.z;
    const WORLD_DYN_R2 = 820 * 820;
    for (const buoy of southBuoys) {
      if (hasViewer && dt > 0 && (buoy.mesh.position.x - vx) ** 2 + (buoy.mesh.position.z - vz) ** 2 > WORLD_DYN_R2) continue;
      const bobY = buoy.baseY + Math.sin(time * (1.35 + wLive.strength * 1.2) + buoy.phase) * (.09 * wBoost);
      buoy.mesh.position.y = bobY;
      buoy.mesh.rotation.z = Math.sin(time * (1.2 + wLive.strength * 1.1) + buoy.phase) * (.05 * wBoost);
      if (buoy.glow) buoy.glow.position.y = bobY;
    }
    for (const shuttle of southShuttles) {
      if (hasViewer && dt > 0 && (shuttle.boat.position.x - vx) ** 2 + (shuttle.boat.position.z - vz) ** 2 > 1100 * 1100) continue;
      const phaseRate = (shuttle.linearSpeed * 2) / shuttle.routeLen;
      shuttle.phase += dt * phaseRate;
      const t = (Math.sin(shuttle.phase) + 1) * .5;
      const shuttleX = shuttle.from[0] + (shuttle.to[0] - shuttle.from[0]) * t;
      const shuttleZ = shuttle.from[1] + (shuttle.to[1] - shuttle.from[1]) * t;
      const dir = Math.cos(shuttle.phase) >= 0 ? 1 : -1;
      shuttle.boat.position.set(shuttleX, .25 + Math.sin(time * (1.5 + wLive.strength * 1.2) + shuttle.phase) * (.03 * wBoost), shuttleZ);
      shuttle.boat.rotation.y = Math.atan2((shuttle.to[0] - shuttle.from[0]) * dir, (shuttle.to[1] - shuttle.from[1]) * dir);
      shuttle.boat.rotation.z = Math.sin(time * (1.4 + wLive.strength * 1.1) + shuttle.phase) * (.025 * wBoost);
      if (shuttle.boat.userData.animate) shuttle.boat.userData.animate(time, viewerPosition);
    }
    for (const walker of southWalkers) {
      if (hasViewer && dt > 0 && (walker.center[0] - vx) ** 2 + (walker.center[1] - vz) ** 2 > WORLD_DYN_R2) continue;
      const angularRate = walker.linearSpeed / Math.max(4, walker.radius * .82);
      walker.phase += dt * angularRate;
      walker.walkDist += dt * walker.linearSpeed;
      const wx = walker.center[0] + Math.cos(walker.phase) * walker.radius;
      const wz = walker.center[1] + Math.sin(walker.phase) * walker.radius * .62;
      const gy = Math.max(.85, groundAt(wx, wz));
      walker.group.position.set(wx, gy + Math.abs(Math.sin(walker.walkDist * 2.35)) * .018, wz);
      walker.group.rotation.y = Math.atan2(-Math.sin(walker.phase) * walker.radius, Math.cos(walker.phase) * walker.radius * .62);
      const stride = Math.sin(walker.walkDist * 2.35) * .25;
      if (walker.legs) { walker.legs[0].rotation.x = stride; walker.legs[1].rotation.x = -stride; }
      if (walker.arms) { walker.arms[0].rotation.x = -stride * .5; walker.arms[1].rotation.x = stride * .5; }
    }
    for (const plane of mistPlanes) {
      plane.position.x += dt * (1.2 + wLive.strength * 6.5) * wLive.dirX;
      if (plane.position.x > 9600) plane.position.x = -9600;
      if (plane.position.x < -9600) plane.position.x = 9600;
    }
    for (const raft of riverRafts) {
      if (hasViewer && dt > 0 && (raft.baseX - vx) ** 2 + (raft.laneZ - vz) ** 2 > 1050 * 1050) continue;
      const angularRate = raft.linearSpeed / raft.driftRange;
      raft.phase += dt * angularRate;
      const driftX = raft.baseX + Math.sin(raft.phase) * raft.driftRange;
      const dir = Math.cos(raft.phase) >= 0 ? 1 : -1;
      raft.group.position.x = driftX;
      raft.group.position.z = raft.laneZ + Math.sin(raft.phase * 2.0) * 1.6;
      raft.group.rotation.y = dir > 0 ? 0 : Math.PI;
      raft.group.position.y = .025 + Math.sin(time * (1.6 + wLive.strength * 1.3) + raft.baseX * .01) * (.022 * wBoost);
      raft.group.rotation.z = Math.sin(time * (1.4 + wLive.strength * 1.2) + raft.baseX * .02) * (.022 * wBoost);
      raft.bird.position.y = .24 + Math.sin(time * 2.1 + raft.baseX * .01) * .02;
      raft.bird.rotation.z = Math.sin(time * 1.6) * .035;
    }
    for (const walker of riverWalkers) {
      if (hasViewer && dt > 0 && (walker.startX - vx) ** 2 + (walker.fixedZ - vz) ** 2 > WORLD_DYN_R2) continue;
      const angularRate = walker.linearSpeed / walker.walkSpan;
      walker.phase += dt * angularRate;
      const speedFactor = Math.abs(Math.cos(walker.phase));
      walker.walkDist += dt * walker.linearSpeed * speedFactor;
      const walkX = walker.startX + Math.sin(walker.phase) * walker.walkSpan;
      const walkZ = walker.fixedZ;
      const gy = Math.max(.65, groundAt(walkX, walkZ));
      walker.group.position.set(walkX, gy + Math.abs(Math.sin(walker.walkDist * 2.35)) * .016 * speedFactor, walkZ);
      walker.group.rotation.y = Math.cos(walker.phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      const stride = Math.sin(walker.walkDist * 2.35) * .24 * (.35 + .65 * speedFactor);
      if (walker.legs) {
        if (walker.isQuadruped && walker.legs.length >= 4) {
          walker.legs[0].rotation.x = stride;
          walker.legs[1].rotation.x = -stride;
          walker.legs[2].rotation.x = -stride;
          walker.legs[3].rotation.x = stride;
        } else {
          walker.legs[0].rotation.x = stride;
          walker.legs[1].rotation.x = -stride;
        }
      }
      if (walker.arms) { walker.arms[0].rotation.x = -stride * .5; walker.arms[1].rotation.x = stride * .5; }
    }
    scrollSettlements.update(dt);
  }

  function setGrowth(t) { root.scale.y = Math.max(.01, t); }
  for (const site of riverLandmarkSites) scrollSettlements.placedSites.push(site);

  const landscape = {
    surfaces, groundAt, buildings, roads, collisionGuard, livingWorld, distantBridges, details, mountainHamlets,
    countyTown, marketTowns, pagodas, mountainSanctuaries, treasureShips, northernFrontier,
    waterCity, wuxiaWonders, farmlandsAndSuburbs, transportSystem, waterfalls,
    woodlandStilts, woodlands, fisherfolk, paintedMeadows,
    scroll: { settlements: scrollSettlements.stats, placedSites: scrollSettlements.placedSites },
    willows: { count: willows.count, placements: willows.placements },
    bridge: { deck: bridgeDeck, deckMesh: bridgeDeck, entrances, samples: bridgeSamples, pierFeet, heightAt, center: [bx, bh, bz], centerClearance: bh - .28 },
    dock: { deck: dockDeck, entrance: dockEntrance, end: dockEnd, samples: dockSamples },
    waterfall: { mesh: fallsMesh, centerline: fallsPath },
  };

  // 补齐所有 2D collisionGuard 障碍物的 3D 物理防穿模包围盒（空间哈希 O(1) 匹配，敞轩亭台拆分为基座+屋盖碰撞）
  if (Array.isArray(collisionGuard?.obstacles) && Array.isArray(colliders)) {
    const CELL = 24;
    const boxGrid = new Map();
    for (const c of colliders) {
      if (c.type !== 'box' || (c.max[1] - c.min[1]) <= 1.8) continue;
      const gx0 = Math.floor((c.min[0] - 2.0) / CELL);
      const gx1 = Math.floor((c.max[0] + 2.0) / CELL);
      const gz0 = Math.floor((c.min[2] - 2.0) / CELL);
      const gz1 = Math.floor((c.max[2] + 2.0) / CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = `${gx},${gz}`;
          let arr = boxGrid.get(key);
          if (!arr) { arr = []; boxGrid.set(key, arr); }
          arr.push(c);
        }
      }
    }
    const skipKinds = new Set([
      'stair',
      'bailu-academy',
      'camp',
      'temple-compound',
      'abbey-compound',
      'scenic-overlook',
      'confucian-temple',
      'yamen-compound',
      'gentry-manor',
      'urban-aristocrat-mansion',
      'rural-landlord-estate',
      'prefectural-sub-citadel',
      'pagoda',
      'haimen-lighthouse',
    ]);
    const openPavilionKinds = new Set(['pavilion', 'ferry-pavilion', 'wayfarer-pavilion', 'sea-pavilion']);
    const heightByKind = {
      shrine: 4.8,
      'beacon-tower': 12.5,
      watermill: 5.4,
      'estate-wall': 3.3,
      wall: 3.1,
      stall: 3.0,
      'wharf-stall': 3.0,
      'wharf-cargo': 2.0,
      'wharf-cart': 1.9,
      well: 1.4,
    };
    for (const o of collisionGuard.obstacles) {
      if (!o || skipKinds.has(o.kind)) continue;
      const bucket = boxGrid.get(`${Math.floor(o.x / CELL)},${Math.floor(o.z / CELL)}`);
      let has3D = false;
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          if (o.x >= b.min[0] - 2.0 && o.x <= b.max[0] + 2.0 && o.z >= b.min[2] - 2.0 && o.z <= b.max[2] + 2.0) {
            has3D = true;
            break;
          }
        }
      }
      if (has3D) continue;
      const gy = Math.max(0.2, groundAt(o.x, o.z));
      const c = Math.abs(Math.cos(o.yaw || 0)), s = Math.abs(Math.sin(o.yaw || 0));
      const w = Math.max(1.2, (o.halfW ? o.halfW * 2 : o.width) || 3.2);
      const d = Math.max(1.2, (o.halfD ? o.halfD * 2 : o.depth) || 3.2);
      const hw = (w * c + d * s) * 0.46;
      const hd = (w * s + d * c) * 0.46;
      if (openPavilionKinds.has(o.kind)) {
        colliders.push(
          { type: 'box', min: [o.x - hw, gy - 1.5, o.z - hd], max: [o.x + hw, gy + 0.55, o.z + hd] },
          { type: 'box', min: [o.x - hw * 1.08, gy + 2.75, o.z - hd * 1.08], max: [o.x + hw * 1.08, gy + 5.2, o.z + hd * 1.08] },
        );
      } else {
        const h = heightByKind[o.kind] ?? 3.4;
        colliders.push({
          type: 'box',
          min: [o.x - hw, gy - 1.2, o.z - hd],
          max: [o.x + hw, gy + h, o.z + hd],
        });
      }
    }
  }

  let sanitizedVertices = 0;
  const seenGeos = new Set();
  root.traverse(object => {
    if (object.isInstancedMesh && !object.boundingSphere) {
      object.computeBoundingSphere();
    }
    const geometry = object.geometry;
    if (!geometry || seenGeos.has(geometry) || !geometry.attributes?.position) return;
    seenGeos.add(geometry);
    const array = geometry.attributes.position.array;
    const len = array.length;
    let changed = false;
    for (let index = 0; index < len; index++) {
      const v = array[index];
      if (!(v === v && v > -1e30 && v < 1e30)) { array[index] = 0; changed = true; sanitizedVertices++; }
    }
    if (changed) {
      geometry.attributes.position.needsUpdate = true;
      geometry.computeBoundingSphere();
      if (geometry.computeBoundingBox) geometry.computeBoundingBox();
    } else if (!geometry.boundingSphere) {
      geometry.computeBoundingSphere();
    }
  });

  // 汇总主世界全部官道与城街路权走廊供 CI 与动态校验共享！
  roadCorridorGuard.ingestWorldRoads(roads, 1.0);

  // 统一主世界单一真相可行走表面高程查询（涵括：地形、主虹桥、三大城池 60+ 拱桥/石阶/驳岸、武侠奇观及全部建筑踏道/月台！）
  const surfaceYAt = (x, z, refY = Infinity) => {
    const gy = groundAt(x, z);
    const onMainBridge = x >= -367 && x <= -255 && Math.abs(z - bz) <= 2.35;
    const brY = onMainBridge ? heightAt(x) : -Infinity;
    let cityY = -Infinity;
    if (x >= 20 && x <= 340 && z >= 750 && z <= 1040 && countyTown?.walkSurfaceYAt) {
      cityY = Math.max(cityY, countyTown.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (x >= 4080 && x <= 4640 && z >= 770 && z <= 1250 && waterCity?.walkSurfaceYAt) {
      cityY = Math.max(cityY, waterCity.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (northernFrontier?.walkSurfaceYAt && ((x >= -2820 && x <= -2380 && z >= -1840 && z <= -1380) || x <= -8400 || x >= 7900)) {
      cityY = Math.max(cityY, northernFrontier.walkSurfaceYAt(x, z, { allowWater: true }));
    }
    if (wuxiaWonders?.walkSurfaceYAt) {
      cityY = Math.max(cityY, wuxiaWonders.walkSurfaceYAt(x, z));
    }
    const archY = sampleWalkableArchitectureY(x, z, refY);
    return Math.max(gy, brY, cityY, archY);
  };

  update(0, 0, {});
  return {
    root, player, heroFill, colliders, waterMeshes, mats, update, setGrowth, boats,
    birds: ambient.birds, ambient, villageLife, livingWorld, collisionGuard, roadCorridorGuard,
    surfaceYAt, bridge, landscape,
    riverWalkers, riverRafts, riverLandmarkSites, sanitizedVertices,
    southShuttles, southWalkers, southBuoys, southVillageCenters,
    songVignettes, countyTown, marketTowns, pagodas, mountainSanctuaries, treasureShips, northernFrontier,
    waterCity, wuxiaWonders, farmlandsAndSuburbs, transportSystem, waterfalls,
    woodlandStilts, woodlands, fisherfolk, paintedMeadows, songBuildingInstancer,
    planDistrictAt: value => districtAt(value),
    waterScaleAt,
    setWaterMirrorWarmupDefer,
  };
}

export function createWorld(scene, options = {}) {
  const { onProgress } = options;
  const iter = generateWorld(scene, options);
  let res = iter.next();
  while (!res.done) {
    if (typeof onProgress === 'function') onProgress(res.value.stage, res.value);
    res = iter.next();
  }
  if (typeof onProgress === 'function') {
    onProgress('ready', { stage: 'ready', percent: 100, label: '画卷初成 · 御剑乘风破云来', detail: '千里江山万象齐备，即刻入画御剑！' });
  }
  return res.value;
}

function yieldToPaintFrame() {
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const fallback = setTimeout(finish, 26);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        clearTimeout(fallback);
        setTimeout(finish, 0);
      });
    }
  });
}

export async function createWorldAsync(scene, options = {}) {
  const { onProgress } = options;
  const iter = generateWorld(scene, options);
  let res = iter.next();
  while (!res.done) {
    if (typeof onProgress === 'function') {
      await onProgress(res.value);
    }
    await yieldToPaintFrame();
    res = iter.next();
  }
  const doneInfo = { stage: 'ready', percent: 100, label: '画卷初成 · 御剑乘风破云来', detail: '千里江山万象齐备，即刻入画御剑！' };
  if (typeof onProgress === 'function') {
    await onProgress(doneInfo);
  }
  return res.value;
}

// 极速单城真机 WebGL 航拍与街巷检视构造器（仅构筑目标城池单幅平原 + 城池全量建筑与道路，1~2s 内完成零超时！）
export function createCityPreview(scene, cityKey = 'yunshuo') {
  seed = 72819;
  const presets = {
    yunshuo: {
      cx: -2640, cy: 20, cz: -1615,
      views: [
        { pos: [-2640, 390, -1600], target: [-2640, 18, -1615], fov: 46 },
        { pos: [-2640, 150, -1330], target: [-2640, 20, -1625], fov: 46 },
        { pos: [-2940, 120, -1530], target: [-2640, 22, -1620], fov: 44 },
        { pos: [-2525, 68, -1475], target: [-2645, 22, -1610], fov: 44 },
      ],
    },
    jinxi: {
      cx: 4360, cy: 4, cz: 1010,
      views: [
        { pos: [4360, 560, 1020], target: [4360, 4, 1010], fov: 46 },
        { pos: [4360, 195, 1395], target: [4360, 4, 1015], fov: 46 },
        { pos: [4015, 165, 1215], target: [4360, 4, 1030], fov: 44 },
        { pos: [4285, 62, 1175], target: [4370, 5, 1015], fov: 44 },
      ],
    },
    qingxi: {
      cx: 178, cy: 4, cz: 885,
      views: [
        { pos: [178, 430, 895], target: [178, 4, 885], fov: 46 },
        { pos: [178, 155, 1185], target: [178, 4, 885], fov: 46 },
        { pos: [-95, 140, 1040], target: [178, 4, 885], fov: 44 },
        { pos: [95, 58, 990], target: [178, 5, 865], fov: 44 },
      ],
    },
  };
  const spec = presets[cityKey] ?? presets.yunshuo;
  const root = new THREE.Group();
  root.name = `city-preview-${cityKey}`;
  scene.add(root);

  const colliders = [], branches = [], boats = [], buildings = [], roads = [], pilingWaterPoints = [];
  const mineral = mineralTexture();
  const homesteadTex = createHomesteadTextures();
  const archTex = getSongArchTextures();
  const boatMaterials = createBoatMaterials();
  const fakeTimeUniform = uniform(1.2);
  const waterMat = standard(0x3a6f75, { roughness: .22, metalness: .12 });
  const mats = {
    mountain: standard(0xffffff, { vertexColors: true, map: mineral, bumpMap: mineral, bumpScale: .065 }),
    earth: standard(0xffffff, { vertexColors: true, roughness: .94 }),
    rock: standard(0x698574, { map: mineral, bumpMap: mineral, bumpScale: .035 }),
    blueRock: standard(0x3a7b92, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    jadeRock: standard(0x5b917d, { map: mineral, bumpMap: mineral, bumpScale: .05 }),
    wood: standard(0x745b3f, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    woodLight: standard(0xad9364, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .020 }),
    darkWood: standard(0x3a4d42, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    roof: standard(0x3a5f56, { side: THREE.DoubleSide, roughness: .80, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .036 }),
    thatch: standard(0xb89f60, { side: THREE.DoubleSide, roughness: .95, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    thatchDark: standard(0x8e7b4b, { side: THREE.DoubleSide, roughness: .97, map: homesteadTex?.thatchMap ?? archTex?.thatchMap ?? null, bumpMap: homesteadTex?.thatchBump ?? archTex?.thatchBump ?? null, bumpScale: .16 }),
    mudWall: standard(0xc9b487, { roughness: .95, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .08 }),
    wattleWall: standard(0xb7a06f, { roughness: .94, map: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpMap: homesteadTex?.mudMap ?? archTex?.plasterMap ?? null, bumpScale: .09 }),
    timber: standard(0x836844, { roughness: .86, map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .024 }),
    slate: standard(0x4a5962, { roughness: .82, map: archTex?.tileMap ?? null, bumpMap: archTex?.tileBump ?? null, bumpScale: .032 }),
    stoneSlab: standard(0x788583, { roughness: .86, map: archTex?.ashlarMap ?? mineral, bumpMap: archTex?.ashlarBump ?? mineral, bumpScale: .032 }),
    flagstoneRoad: createSongRoadMaterial('flagstone'),
    gravelRoad: createSongRoadMaterial('gravel'),
    dirtRoad: createSongRoadMaterial('dirt'),
    reed: standard(0x7c8a52),
    reedTip: standard(0xc8bc8e),
    wall: standard(0xdcd1b6, { roughness: .88, map: archTex?.plasterMap ?? null, bumpMap: archTex?.plasterMap ?? null, bumpScale: .020 }),
    foliage: standard(0x2f5a43),
    sand: standard(0xb5a476, { roughness: .94, map: mineral, bumpMap: mineral, bumpScale: .025 }),
    window: standard(0x5e583c, { map: archTex?.woodGrainMap ?? null, bumpMap: archTex?.woodGrainBump ?? null, bumpScale: .012 }),
    water: { uniforms: { time: fakeTimeUniform } },
  };
  applySongMountainShader(mats.earth, { isEarth: true });

  const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(spec.cx, 0, spec.cz);
  waterPlane.receiveShadow = true;
  root.add(waterPlane);

  const nearbyPlains = ALLUVIAL_PLAINS.filter(p => Math.hypot(p.x - spec.cx, p.z - spec.cz) < Math.max(p.rx, p.rz) + 500);
  const plainSurfaces = nearbyPlains.map(p => buildAlluvialPlainSurface(root, p, mats, colliders, { coastGeometry, coastHeight }, true, []));

  const groundAt = (x, z) => {
    let h = -.32;
    for (let i = 0; i < plainSurfaces.length; i++) {
      const s = plainSurfaces[i];
      if (x >= s.min[0] && x <= s.max[0] && z >= s.min[2] && z <= s.max[2]) {
        const sh = s.heightAt(x, z);
        if (sh > h) h = sh;
      }
    }
    return h;
  };
  const pavedZones = [];
  groundAt.pavedZones = pavedZones;
  groundAt.addPavedZone = (minX, maxX, minZ, maxZ) => pavedZones.push({ minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ) });
  groundAt.isInPavedZone = (px, pz, m = 0.85) => pavedZones.some(z => px >= z.minX - m && px <= z.maxX + m && pz >= z.minZ - m && pz <= z.maxZ + m);
  groundAt.paddyPlots = [];
  groundAt.addPaddyPlot = () => {};
  groundAt.isInPaddy = () => false;
  groundAt.isInWaterfallStream = () => false;

  const paddyMaterial = createMirrorPaddyMaterial(fakeTimeUniform);
  const bundMat = standard(0x7c744e, { roughness: .96 });

  if (cityKey === 'qingxi') {
    createSongCountyTown({
      root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, branches, pilingWaterPoints,
      detailScale: 1,
      builders: { house, pavilion, ribbon, box, beam, roof, pine, consolidate, createBoat },
    });
  } else if (cityKey === 'jinxi') {
    createSongWaterCity({
      root, mats, groundAt, colliders, buildings, roads, boats, branches, pilingWaterPoints,
      builders: { house, ribbon, box, roof, pine, consolidate },
    });
  } else {
    createSongNorthernFrontier({
      root, mats, boatMaterials, groundAt, colliders, buildings, roads, boats, branches, pilingWaterPoints,
      detailScale: 1, paddyMaterial, bundMat,
      builders: { house, ribbon, box, beam, roof, pine, consolidate, createBoat },
    });
  }
  // 将城内全部静态网格合并为 ~40 次 Draw Call，确保软件 WebGL 4 视角秒渲不卡顿！
  try { consolidate(root, new Set()); } catch (e) {}

  if (branches.length > 0) {
    const pineCrownMat = standard(0xffffff, { vertexColors: true, roughness: .85, side: THREE.DoubleSide });
    const crownInstances = new THREE.InstancedMesh(pineCrownGeometry, pineCrownMat, branches.length);
    root.add(crownInstances);
    root.updateWorldMatrix(true, true);
    const rootInv = root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
    branches.forEach((b, i) => {
      crownInstances.setMatrixAt(i, m4.copy(rootInv).multiply(b.matrixWorld));
      b.visible = false;
    });
    crownInstances.computeBoundingSphere();
  }

  return { root, spec, buildings, roads };
}
