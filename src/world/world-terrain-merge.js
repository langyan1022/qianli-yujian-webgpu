import * as THREE from 'three/webgpu';
import { streetPieces,streetProfiles } from './street-pieces.js';
import { stationaryBranch } from './visible-matrices.js';
import { ridgePalette } from './scroll-pigments.js';
import { lizhuValley } from './lizhu-plan.js';
import { uniform } from 'three/tsl';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { makeWorldTreeWindPositionNode, SONG_TERRAIN_TIME_UNIFORM } from '../tsl/terrain-foliage-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { MAP, SCENERY } from '../config.js';
import { createHero, updateHero } from '../hero.js';
import { createRiver, createShorelineMaterial, sampleRiverSurfaceY, WAKE_TRAIL_LENGTH } from '../river.js';
import { createAtmosphere } from '../atmosphere.js';
import { createAmbientLife } from '../ambient-life.js';
import { createVillageLife } from '../village-life.js';
import { createMountainHamlets } from '../mountain-hamlets.js';
import { createBoat, createBoatMaterials } from '../boat.js';
import { scrollBackdropMasses, scrollExtendedMasses, paleColorAttribute, worldToScrollX, scrollToWorldX, riverCenterAt, riverHalfAt } from '../scroll-world.js';
import { SCROLL_SEGMENTS } from '../scroll-profile.js';
import { WORLD_DISTRICTS, districtAt, districtSpan, districtSouthRidges, districtPeninsulas, districtEdgeMountains, ALLUVIAL_PLAINS, NORTHERN_BACKDROP_RIDGES } from '../world-plan.js';
import { waterScaleAt, mountainSubPeaks, sampleSongMountain } from '../terrain-field.js';
import {headwaterSlopes} from './headwater-slopes.js';
import { bakeRidgeLight } from './rock-relief.js';
import { applySongMountainShader, createMirrorPaddyMaterial, createSongRoadMaterial } from '../song-shaders.js';
import { buildSongFigure, buildAnimatedSongWalker, buildSongWaterBuffalo, buildSongCormorant, buildSongPastoralScene } from '../song-creatures.js';
import { createWaterfallCascade, createWaterfallSplash, buildRockyStreamBanks, createAlpineTarn } from '../waterfall.js';
import { createShoreWillows } from '../scroll-content.js';
import { createScrollSettlements } from '../scroll-settlements.js';
import { addSongBambooClump, buildAlluvialPlainSurface, buildCompactTimberPier, populatePlainsAndBacksideValleys } from '../plains-and-basins.js';
import { createSongVignettes } from '../song-vignettes.js';
import { createSongCountyTown } from '../song-county-town.js';
import { createSongMarketTowns } from '../song-market-towns.js';
import { createSongPagodas } from '../song-pagoda.js';
import { createWoodlandStiltHomes } from '../song-woodland-stilts.js';
import { createSongWoodlands } from '../song-woodlands.js';
import { createPaintedMeadows } from '../painted-meadows.js';
import { createSongFisherfolk } from '../song-fisherfolk.js';
import { GLOBAL_WIND_UNIFORMS, getGlobalWindState } from '../wind-field.js';
import {
  createSongMountainSanctuaries,
  MOUNTAIN_TEMPLE_SPECS,
  MOUNTAIN_ABBEY_SPECS,
} from '../song-mountain-sanctuaries.js';
import { createSongTreasureShips, buildJiangnanPleasureBarge } from '../song-treasure-ships.js';
import { createSongNorthernFrontier } from '../song-northern-frontier.js';
import { createSongWaterCity } from '../song-water-city.js';
import { createSongWuxiaWondersAndCamps } from '../song-wuxia-wonders-and-camps.js';
import { createSongFarmlandsAndSuburbs } from '../song-farmlands-and-suburbs.js';
import { createWorldCollisionGuard } from '../world-collision-guard.js';
import { createRoadCorridorGuard } from '../road-corridor-guard.js';
import { createSongLivingWorld } from '../song-living-world.js';
import { createSongTransportSystem } from '../song-transport-system.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  getCurvedXuanshanRoofGeometries,
  getCragRockGeometries,
  resetStairAuditLog,
  finalizeWalkableArchitectureSurfaces,
  sampleWalkableArchitectureY,
} from '../song-architecture-kit.js';
import {
  createHomesteadTextures,
  buildAuthenticThatchRoof,
  buildAuthenticHaystack,
  buildSpaciousIrregularCourtyard,
} from '../song-homestead.js';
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
} from '../waterfront-kit.js';


export const TAU = Math.PI * 2;
export const V = a => new THREE.Vector3(...a);
export const standard = (color, options = {}) => new SongStandardNodeMaterial({ color, roughness: .92, ...options });

export function coastlineClosed(geometry) {
  const positions = geometry.attributes.position, index = geometry.index, edges = new Map();
  // Numeric undirected edge IDs. Submerged edges never fail the closure check.
  const stride = positions.count;
  for (let face = 0; face < index.count; face += 3) {
    let a = index.getX(face + 2);
    for (let side = 0; side < 3; side++) {
      const b = index.getX(face + side);
      if (positions.getY(a) >= -14.1 || positions.getY(b) >= -14.1) {
        const key = a < b ? a * stride + b : b * stride + a;
        edges.set(key, (edges.get(key) || 0) + 1);
      }
      a = b;
    }
  }
  for (const count of edges.values()) if (count === 1) return false;
  return true;
}

export function coastHeight(height) {
  if (height >= .35) return height;
  if (height >= .2) return THREE.MathUtils.lerp(.08, .35, (height - .2) / .15);
  if (height >= .05) return THREE.MathUtils.lerp(-.5, .08, (height - .05) / .15);
  if (height >= -.12) return THREE.MathUtils.lerp(-14.12, -.5, (height + .12) / .17);
  return height - 14;
}

export function coastGeometry(positions, colors, indices, uvs) {
  const output = positions.slice(), colorOutput = colors.slice(), uvOutput = uvs?.slice(), faces = [], cache = new Map();
  const stride=positions.length/3;
  const bands=[[.35,Infinity],[.2,.35],[.05,.2],[-.12,.05]];
  for (let i = 1; i < output.length; i += 3) output[i] = coastHeight(output[i]);
  const vertex = index => ({ index, p: positions.slice(index * 3, index * 3 + 3), c: colors.slice(index * 3, index * 3 + 3), uv: uvs?.slice(index * 2, index * 2 + 2) });
  function intersection(rawA, rawB, level) {
    let a = rawA, b = rawB;
    if (a.rootA && (b === a.rootA || b === a.rootB)) {
      a = b === a.rootA ? a.rootB : a.rootA;
    } else if (b.rootA && (a === b.rootA || a === b.rootB)) {
      b = a === b.rootA ? b.rootB : b.rootA;
    } else if (a.rootA && b.rootA && a.edgeKey === b.edgeKey) {
      b = a.rootB;
      a = a.rootA;
    }
    if (a.p[1] > b.p[1]) [a, b] = [b, a];
    const t = (level - a.p[1]) / (b.p[1] - a.p[1]);
    if (t < 1e-10) return a;
    if (t > 1 - 1e-10) return b;
    const edgeKey = (a.index !== undefined && b.index !== undefined)
      ? Math.min(a.index,b.index)*stride + Math.max(a.index,b.index)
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
    // Each undirected edge has at most four cuts. Numeric IDs avoid
    // allocating a string per triangle on the shoreline.
    const level=point.level;
    const key = point.edgeKey!=null
      ? 4*point.edgeKey + (level===.35 ? 0 : level===.2 ? 1 : level===.05 ? 2 : 3)
      : point.p.map(value => value.toFixed(6)).join(',');
    const existing=cache.get(key);
    if (existing!==undefined) return existing;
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
    const withinBand = (lo>.2 && hi<.35) || (lo>.05 && hi<.2) || (lo>-.12 && hi<.05);
    if (lo>=.35 || (withinBand && a!==b && b!==c && a!==c)) {
      faces.push(a,b,c);
      continue;
    }
    const triangle = [vertex(a), vertex(b), vertex(c)];
    for (const [bottom, top] of bands) {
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
export function resetWorldSeed(val = 72819) { seed = val; }
export function random() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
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
export function mesh(parent, geometry, material, position = [0, 0, 0], scale) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  if (scale) object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}
export function box(parent, size, position, material) { return mesh(parent, UNIT_BOX_GEO, material, position, size); }
export function beam(parent, a, b, radius, material, segments = 7) {
  const direction = V(b).sub(V(a));
  const len = direction.length() || 1e-4;
  const object = mesh(parent, getUnitBeamGeo(segments), material, V(a).add(V(b)).multiplyScalar(.5).toArray(), [radius, len, radius]);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.divideScalar(len));
  return object;
}

// 零克隆直写高速索引保留几何合并器：彻底消除 consolidate() 与 foundationBatch 的非索引 4× 顶点膨胀与 GC 风暴！
const _mergeNrmMat = new THREE.Matrix3();
let _remapStamp = new Int32Array(65536);
let _remapIdx = new Int32Array(65536);
let _remapGen = 1;
export function mergeEntriesDirect(entries, matSlab = null, trackPieces = false) {
  if (!entries.length) return null;
  const firstGeom = entries[0].geom;
  const attrNames = Object.keys(firstGeom.attributes);
  // Only a material subrange needs a remap. Whole meshes keep their
  // vertex order, so do not allocate a plan per roof tile or railing.
  let plans;
  let totalVerts = 0;
  let totalIndices = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const { geom, start, count } = entry;
    const posCount = geom.attributes.position.count;
    const indexArr = geom.index ? geom.index.array : null;
    totalIndices += count;

    if (!indexArr) {
      totalVerts += count;
    } else if (start === 0 && count === indexArr.length) {
      totalVerts += posCount;
    } else {
      if (posCount > _remapStamp.length) {
        const cap = Math.max(posCount, _remapStamp.length * 2);
        _remapStamp = new Int32Array(cap);
        _remapIdx = new Int32Array(cap);
        _remapGen = 1;
      }
      _remapGen++;
      if (_remapGen > 0x7fffffff) {
        _remapStamp.fill(0);
        _remapGen = 1;
      }
      const gen = _remapGen;
      const localIndices = new Uint32Array(count);
      const localVertsTmp = new Uint32Array(Math.min(posCount, count));
      let uCnt = 0;
      for (let k = 0; k < count; k++) {
        const v = indexArr[start + k];
        if (_remapStamp[v] !== gen) {
          _remapStamp[v] = gen;
          _remapIdx[v] = uCnt;
          localVertsTmp[uCnt++] = v;
        }
        localIndices[k] = _remapIdx[v];
      }
      const localVerts = uCnt === localVertsTmp.length ? localVertsTmp : localVertsTmp.subarray(0, uCnt);
      plans ??= new Array(entries.length);
      plans[i] = { uniqueCount: uCnt, localVerts, localIndices };
      totalVerts += uCnt;
    }
  }
  if (totalVerts <= 0 || totalIndices <= 0) return null;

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
  const tints = entries[0].tint && !outArrays.color ? new Float32Array(totalVerts * 3) : null;
  const outIndices = totalVerts <= 65535 ? new Uint16Array(totalIndices) : new Uint32Array(totalIndices);

  // A district may be consolidated twice. The second pass combines
  // already merged streets. Retain the original component boundaries,
  // not a single near/far decision for an entire neighbourhood.
  let ranges=0;
  if(trackPieces&&totalIndices>=14400){
    for(let i=0;i<entries.length;i++){
      const geometry=entries[i].geom;
      const previous=!plans?.[i]&&geometry.index&&streetPieces.get(geometry);
      ranges+=previous?previous.length:2;
    }
  }
  const ends=ranges>2?new Int32Array(ranges):null;
  const profiles=[];
  let cursor=0;
  let vertOffset = 0;
  let idxOffset = 0;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const { geom, start, count } = entry;
    const plan = plans?.[i];
    const mode = plan ? 2 : geom.index ? 1 : 0;
    const uniqueCount = plan?.uniqueCount ?? (geom.index ? geom.attributes.position.count : count);
    const localVerts = plan?.localVerts;
    const me = matSlab || entry.me;
    const mo = matSlab ? entry.matOff : 0;
    const indexArr = geom.index ? geom.index.array : null;

    if (mode === 0) {
      for (let k = 0; k < count; k++) outIndices[idxOffset + k] = vertOffset + k;
    } else if (mode === 1) {
      if (vertOffset === 0) outIndices.set(indexArr,idxOffset);
      else for (let k = 0; k < count; k++) outIndices[idxOffset + k] = vertOffset + indexArr[k];
    } else {
      const localIndices=plan.localIndices;
      for (let k = 0; k < count; k++) outIndices[idxOffset + k] = vertOffset + localIndices[k];
    }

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
    if (mode === 1 && m0===1 && m5===1 && m10===1 &&
        m1===0 && m2===0 && m4===0 && m6===0 && m8===0 && m9===0 &&
        m12===0 && m13===0 && m14===0) {
      // The second pass over merged street chunks is already in place.
      dstPos.set(srcPos,vertOffset*3);
    } else if (mode === 2) {
      let di = vertOffset * 3;
      for (let k = 0; k < uniqueCount; k++, di += 3) {
        const si = localVerts[k] * 3;
        const x = srcPos[si], y = srcPos[si + 1], z = srcPos[si + 2];
        dstPos[di] = m0 * x + m4 * y + m8 * z + m12;
        dstPos[di + 1] = m1 * x + m5 * y + m9 * z + m13;
        dstPos[di + 2] = m2 * x + m6 * y + m10 * z + m14;
      }
    } else {
      let si = (mode === 0 ? start : 0) * 3;
      let di = vertOffset * 3;
      for (let k = 0; k < uniqueCount; k++, si += 3, di += 3) {
        const x = srcPos[si], y = srcPos[si + 1], z = srcPos[si + 2];
        dstPos[di] = m0 * x + m4 * y + m8 * z + m12;
        dstPos[di + 1] = m1 * x + m5 * y + m9 * z + m13;
        dstPos[di + 2] = m2 * x + m6 * y + m10 * z + m14;
      }
    }

    if (hasNormal) {
      const srcNrm = geom.attributes.normal.array;
      const dstNrm = outArrays.normal;
      if (mode === 2) {
        let di = vertOffset * 3;
        for (let k = 0; k < uniqueCount; k++, di += 3) {
          const si = localVerts[k] * 3;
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
        let si = (mode === 0 ? start : 0) * 3;
        let di = vertOffset * 3;
        for (let k = 0; k < uniqueCount; k++, si += 3, di += 3) {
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
      if (mode === 2) {
        if (sz === 2) {
          let di = vertOffset * 2;
          for (let k = 0; k < uniqueCount; k++, di += 2) {
            const si = localVerts[k] * 2;
            dstArr[di] = srcArr[si];
            dstArr[di + 1] = srcArr[si + 1];
          }
        } else if (sz === 3) {
          let di = vertOffset * 3;
          for (let k = 0; k < uniqueCount; k++, di += 3) {
            const si = localVerts[k] * 3;
            dstArr[di] = srcArr[si];
            dstArr[di + 1] = srcArr[si + 1];
            dstArr[di + 2] = srcArr[si + 2];
          }
        } else {
          let di = vertOffset * sz;
          for (let k = 0; k < uniqueCount; k++, di += sz) {
            const si = localVerts[k] * sz;
            for (let c = 0; c < sz; c++) dstArr[di + c] = srcArr[si + c];
          }
        }
      } else {
        const srcBase = mode === 0 ? start : 0;
        dstArr.set(srcArr.subarray(srcBase * sz, (srcBase + uniqueCount) * sz), vertOffset * sz);
      }
    }

    if (tints) {
      const { r, g, b } = entry.tint;
      for (let v = 3 * vertOffset, end = v + 3 * uniqueCount; v < end; v += 3) {
        tints[v] = r;
        tints[v + 1] = g;
        tints[v + 2] = b;
      }
    }
    // Only intact indexed pieces retain the source vertex numbering.
    // Partial material groups have already been remapped above.
    const shapes=trackPieces&&mode===1&&streetProfiles.get(geom);
    if(shapes){
      const scale=Math.sqrt(Math.max(m0*m0+m1*m1+m2*m2,m4*m4+m5*m5+m6*m6,m8*m8+m9*m9+m10*m10));
      for(const shape of shapes){
        profiles.push({start:idxOffset+shape.start,end:idxOffset+shape.end,
          base:vertOffset+shape.base,reach:shape.reach*scale,indices:shape.indices,crestCount:shape.crestCount});
      }
    }
    vertOffset += uniqueCount;
    idxOffset += count;
    if(ends){
      const previous=mode===1&&streetPieces.get(geom);
      if(previous){
        const startXYZ=(vertOffset-uniqueCount)*3,startIndex=idxOffset-count;
        for(let j=0;j<previous.length;j+=2){
          const limit=previous[j+1];
          ends[cursor++]=startXYZ+previous[j];
          ends[cursor++]=limit<0?limit-startIndex:limit+startIndex;
        }
      }else{
        ends[cursor++]=vertOffset*3;
        ends[cursor++]=mode===2||mode===0&&count!==geom.attributes.position.count?-idxOffset:idxOffset;
      }
    }
  }

  const out = new THREE.BufferGeometry();
  if (tints) out.setAttribute('color', new THREE.BufferAttribute(tints, 3));
  for (let a = 0; a < attrNames.length; a++) {
    const name = attrNames[a];
    out.setAttribute(name, new THREE.BufferAttribute(outArrays[name], itemSizes[name], normalizedFlags[name]));
  }
  out.setIndex(new THREE.BufferAttribute(outIndices, 1));
  if(ends)streetPieces.set(out,ends);
  if(profiles.length)streetProfiles.set(out,profiles);
  return out;
}

function noopUpdateMatrixWorld() {}

const staticTiles=new WeakSet();
const showing=child=>child.visible;

// Only a bucket made entirely of distance-managed leaves can be closed.
// Read the same visibility bits used by shadows and mirrors, so walking
// back into a tile or arriving from a portal reopens it on that tick.
export function staticTileSelection(entries){
  const counts=new Map();
  for(const {obj,maxVisDist} of entries){
    const parent=obj.parent;
    if(maxVisDist>0&&!obj.children.length&&staticTiles.has(parent)){
      counts.set(parent,(counts.get(parent)||0)+1);
    }
  }
  const tiles=[];
  for(const [tile,n] of counts){
    if(tile.visible&&tile.children.length===n)tiles.push(tile);
  }
  return ()=>{
    for(let i=0;i<tiles.length;i++){
      const tile=tiles[i];
      tile.visible=tile.children.some(showing);
    }
  };
}

/**
 * 冻结纯静态子树的世界矩阵，彻底消除 Three.js `scene.updateMatrixWorld()` 每帧递归遍历数万静止节点与 `multiplyMatrices` 的 15~20ms CPU 开销！
 */
export function freezeStaticSubtree(rootObj, { freezeUpdate = false } = {}) {
  if (!rootObj) return rootObj;
  rootObj.updateWorldMatrix(true, true);
  let stationary = freezeUpdate && rootObj.children.length > 0;
  rootObj.traverse(o => {
    if (o.isMesh && (o.children.length || o.isSkinnedMesh || o.morphTargetInfluences)) stationary = false;
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
    if (freezeUpdate) o.updateMatrixWorld = noopUpdateMatrixWorld;
  });
  if (stationary) rootObj.updateMatrixWorld = stationaryBranch;
  return rootObj;
}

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
const keyOfMat = (m, ignoreColor = false) => {
  if (!m || m.uniforms || m.userData?.noDedupe || m.userData?.dynamicMat) return null;
  const plainNode = isPlainStaticNodeMat(m);
  if (m.isNodeMaterial && !plainNode) return null;
  if (!plainNode && m.type !== 'MeshStandardMaterial' && m.type !== 'MeshBasicMaterial' && m.type !== 'MeshLambertMaterial') return null;
  if (m.userData?.isNightLamp || m.userData?.lanternGlow || m.name?.includes('lantern') || m.name?.includes('glow')) return null;
  return [
    m.type,
    !ignoreColor && m.color ? m.color.getHex() : -1,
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

// Only fold plain, immutable, opaque swatches. Keep authored shader graphs,
// textured finishes, lamps and per-vertex paints in their original batches.
function tintGroup(m) {
  if (!m.color || m.vertexColors || m.transparent || m.name || m.emissive?.getHex()
      || Object.keys(m.userData).length || Object.values(m).some(v => v?.isTexture)) return null;
  const key = keyOfMat(m, true);
  return key && ['tint', key, m.roughness, m.metalness, m.envMapIntensity, m.toneMapped].join('|');
}

/**
 * 无损静态材质去重 + 缺失 UV 兜底：合批前将属性完全等价的静态标准/基础 NodeMaterial 合并为同一规范实例，
 * 避免每个区县/建筑各自生成数百个相同材质，导致 consolidate() 拆出过量静态分块与重复 WGSL 管线编译。
 */
export function dedupeStaticMaterials(rootObj, excluded = null) {
  if (!rootObj) return rootObj;
  const canonicalMats = new Map();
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
  // Materials are shared by thousands of roof tiles and columns. The cache
  // is local to this pass so a later edit to a material is never lost.
  const resolved = new Map();
  function canonical(mat) {
    if (!mat) return mat;
    const previous = resolved.get(mat);
    if (previous) return previous;
    const key = keyOfMat(mat);
    const result = key && canonicalMats.get(key) || mat;
    if (key && result === mat) canonicalMats.set(key,mat);
    resolved.set(mat,result);
    return result;
  }
  const walk = obj => {
    if (obj !== rootObj && excluded?.has(obj)) return;
    if (obj.isMesh || obj.isInstancedMesh) {
      if (Array.isArray(obj.material)) {
        for (let i = 0; i < obj.material.length; i++) {
          obj.material[i] = canonical(obj.material[i]);
          ensureUv(obj.geometry, obj.material[i]);
        }
      } else if (obj.material) {
        obj.material = canonical(obj.material);
        ensureUv(obj.geometry, obj.material);
      }
    }
    const ch = obj.children;
    for (let i = 0; i < ch.length; i++) walk(ch[i]);
  };
  walk(rootObj);
  return rootObj;
}

// Static batches have tightly packed float positions. Walk the typed array
// directly instead of dispatching getX/Y/Z for every vertex in both passes.
// Keep the exact box midpoint and farthest point used by BufferGeometry.
function staticBounds(geo, sphere = false) {
  const p = geo.attributes.position;
  if (!p || p.itemSize !== 3 || p.normalized || !(p.array instanceof Float32Array)
      || p.isInterleavedBufferAttribute || geo.morphAttributes.position?.length || !p.count) {
    if (sphere) geo.computeBoundingSphere();
    else geo.computeBoundingBox();
    return;
  }
  const arr = p.array;
  let x0=Infinity, y0=Infinity, z0=Infinity, x1=-Infinity, y1=-Infinity, z1=-Infinity;
  for (let i=0; i<arr.length; i+=3) {
    const x=arr[i], y=arr[i+1], z=arr[i+2];
    x0=Math.min(x0,x); y0=Math.min(y0,y); z0=Math.min(z0,z);
    x1=Math.max(x1,x); y1=Math.max(y1,y); z1=Math.max(z1,z);
  }
  if (!sphere) {
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(x0,y0,z0), new THREE.Vector3(x1,y1,z1));
    return;
  }
  const cx=(x0+x1)*.5, cy=(y0+y1)*.5, cz=(z0+z1)*.5;
  let r2=0;
  for (let i=0; i<arr.length; i+=3) {
    const x=arr[i]-cx, y=arr[i+1]-cy, z=arr[i+2]-cz;
    r2=Math.max(r2,x*x+y*y+z*z);
  }
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx,cy,cz), Math.sqrt(r2));
}

export function consolidate(parent, excluded, options) {
  // Preview tools and synchronous scene builders use the exact same merge.
  const work = consolidateSteps(parent, excluded, options);
  while (!work.next().done) { /* consume all batches */ }
}

export function* consolidateSteps(parent, excluded = new Set(), { palette = false, deduped = false } = {}) {
  if (!deduped) dedupeStaticMaterials(parent, excluded);
  parent.updateWorldMatrix(true, true);
  // 合并并剥离建筑子 Group 前必须先结算所有已挂接的台阶/月台世界矩阵，否则合批后子 Group 脱链导致楼梯高度落空！
  finalizeWalkableArchitectureSurfaces();
  yield .08;
  const inverse = parent.matrixWorld.clone().invert();
  const groups = new Map();
  const originals = [];
  const transform = new THREE.Matrix4();

  // Most local groups contain tens of parts. Let the few nested
  // districts grow their own slab without reserving 256 KiB per house.
  const capacity=Math.min(4096,Math.max(32,parent.children.length));
  let matSlab = new Float32Array(capacity * 16);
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

  const tints = new Map();
  const pushEntry = (mat, geom, attrKey, matOff, start, count) => {
    if (!mat || count <= 0) return;
    let tintKey;
    if (palette && !geom.attributes.color) {
      if (!tints.has(mat)) tints.set(mat, tintGroup(mat));
      tintKey = tints.get(mat);
    }
    const key = (tintKey || mat.uuid) + ':' + attrKey;
    let bucket = groups.get(key);
    if (!bucket) {
      bucket = { material: mat, entries: [] };
      groups.set(key, bucket);
    }
    bucket.entries.push({ geom, matOff, start, count, swatch: tintKey && mat });
  };

  const hasNoConsolidateMaterial = material => {
    if (!material) return false;
    if (Array.isArray(material)) return material.some(m => Boolean(m?.userData?.noConsolidate));
    return Boolean(material.userData?.noConsolidate);
  };

  const visit = object => {
    if (object !== parent) {
      if (
        excluded.has(object) ||
        object.userData?.sceneMergedLine ||
        object.userData?.noConsolidate ||
        object.userData?.keepEmpty ||
        hasNoConsolidateMaterial(object.material)
      ) return;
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
  yield .27;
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
  yield .35;

  // 按空间区块分组挂接静态合批块（海量顶点的超重材质按 480m 紧致切片便于近景视锥与距离剔除，中小材质保持 840m 降低 Draw Call）
  const tileGroupMap = new Map();
  const getTileHost = (tileKey, useTileGroups) => {
    if (!useTileGroups) return parent;
    let tg = tileGroupMap.get(tileKey);
    if (!tg) {
      tg = new THREE.Group();
      tg.name = `static-tile-${tileKey}`;
      tg.matrixAutoUpdate = false;
      tg.matrixWorldAutoUpdate = false;
      tg.updateMatrix();
      tg.matrixWorld.copy(parent.matrixWorld);
      tg.updateMatrixWorld = stationaryBranch;
      staticTiles.add(tg);
      parent.add(tg);
      tileGroupMap.set(tileKey, tg);
    }
    return tg;
  };

  let totalWork = 0, finished = 0, nextReport = .125;
  for (const { entries } of groups.values()) {
    for (const entry of entries) totalWork += entry.count;
  }
  for (const { material, entries } of groups.values()) {
    let totalVerts = 0;
    for (let ei = 0; ei < entries.length; ei++) totalVerts += entries[ei].count;
    // Even a few crates can occupy two harbours kilometres apart. A
    // continent-sized sphere would keep every one in the main and depth passes.
    const splitSpatial = entries.length >= 2;
    let paint;
    const chunkSize = totalVerts >= 24000 ? 480 : 840;
    const tileMap = new Map();
    if (splitSpatial) {
      let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
      for (let ei = 0; ei < entries.length; ei++) {
        const e = entries[ei];
        const posAttr = e.geom.attributes.position;
        if (!e.geom.boundingBox) staticBounds(e.geom);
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
        minX=Math.min(minX,wx);maxX=Math.max(maxX,wx);
        minZ=Math.min(minZ,wz);maxZ=Math.max(maxZ,wz);
        const key = `${chunkSize}:${Math.floor(wx / chunkSize)},${Math.floor(wz / chunkSize)}`;
        let list = tileMap.get(key);
        if (!list) { list = []; tileMap.set(key, list); }
        list.push(e);
      }
      // A small local model straddles the axes of its own coordinate
      // system. Keep a single batch for neighbouring posts and windows.
      if(tileMap.size>1&&maxX-minX<48&&maxZ-minZ<48){
        tileMap.clear();
        tileMap.set('0',entries);
      }
    } else {
      tileMap.set('0', entries);
    }
    const useTileGroups = splitSpatial && tileMap.size >= 3;
    for (const [tileKey, tileEntries] of tileMap.entries()) {
      const swatch = tileEntries[0].swatch;
      let finish = swatch || material;
      if (swatch && tileEntries.some(e => e.swatch !== swatch)) {
        for (const entry of tileEntries) entry.tint = entry.swatch.color;
        if (!paint) {
          paint = material.clone();
          paint.color.setScalar(1);
          paint.vertexColors = true;
        }
        finish = paint;
      }
      const geometry = mergeEntriesDirect(tileEntries, matSlab, !finish.transparent);
      if (!geometry) throw new Error('景物几何合并失败');
      staticBounds(geometry, true);
      const host = getTileHost(tileKey, useTileGroups);
      const merged = mesh(host, geometry, finish);
      merged.name = 'long-scroll-static-chunk';
      merged.frustumCulled = true;
      merged.updateMatrix();
      merged.matrixWorld.copy(parent.matrixWorld);
      merged.matrixAutoUpdate = false;
      merged.matrixWorldAutoUpdate = false;
      merged.updateMatrixWorld = noopUpdateMatrixWorld;
      if (material.transparent || material.userData?.noCastShadow) {
        merged.castShadow = false;
        if (material.transparent) merged.receiveShadow = false;
      }
    }
    finished += totalVerts;
    if (finished >= totalWork*nextReport && finished < totalWork) {
      // Report the actual share of indices processed. A large batch can
      // cross multiple thresholds and should still yield only once.
      const fraction = finished / totalWork;
      nextReport = fraction + .125;
      yield .35 + fraction * .65;
    }
  }
}

export function mineralTexture() {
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

export function massSeed(index, salt) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// 北宋青绿山水连续地形构建器（矾头主脊 + 折带岩脉 + 凹曲山脚坡积裙 + 闭合水下岸坡）
export function terrain(parent, {
  x, z, rx, rz, height, peaks, channel = false, streamChannel = false, alpineFalls = null, mainPeak = false, pale = false, terraces = [], isPlain = false, seedIndex = 0, palette,
}, mats, colliders, detail = true) {
  const divisions = detail ? 88 : 50, positions = [], colors = [], uvs = [], indices = [];
  const phase = massSeed(seedIndex + Math.round(x * .13), 7) * TAU;
  const components = peaks || mountainSubPeaks(seedIndex + Math.round(x * .07) + Math.round(z * .05), { pale, channel, mainPeak });
  const relief = !isPlain && !channel && !streamChannel && !alpineFalls;
  // Keep authored channels intact during the first pass. Erode their exposed sides below.
  const holdsSanctuary = s => Math.abs(s.x-x) < rx+72 && Math.abs(s.z-z) < rz+72;
  const fractures = !pale && !terraces.length &&
    !MOUNTAIN_TEMPLE_SPECS.some(holdsSanctuary) && !MOUNTAIN_ABBEY_SPECS.some(holdsSanctuary);
  const sample = (u, v) => sampleSongMountain(u, v, { components, height, phase, rx, rz, worldX: x, worldZ: z, terraces, relief, fractures });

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

  const paletteColors=palette??ridgePalette();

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

  const erode=tarnSpec&&headwaterSlopes({
    x,z,rx,rz,height,phase,tarn:tarnSpec,terraces,
    sanctuaries:[...MOUNTAIN_TEMPLE_SPECS,...MOUNTAIN_ABBEY_SPECS].filter(holdsSanctuary),
  });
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
      if(erode)y=erode(u,v,y,channelRow);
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
      let rawY = y - .135 + (y < .45 ? (u * .00023 + v * .00019) : 0);
      if(channel)rawY=lizhuValley(x+u*rx,z+v*rz,rawY);

      let color;
      if (isPlain) {
        const t = THREE.MathUtils.clamp(y / Math.max(12, height), 0, 1);
        const ochre = new THREE.Color(0xa89463), grass = new THREE.Color(0x6b8c58), deepGrass = new THREE.Color(0x496d49);
        color = ochre.lerp(grass, THREE.MathUtils.smoothstep(t, .04, .45)).lerp(deepGrass, THREE.MathUtils.smoothstep(t, .45, .95) * .65);
      } else {
        const stratum = info.local + .055 * Math.sin(u * 14 + v * 7.5 + phase) + .02 * Math.sin(v * 26);
        color = paletteColors.warm.clone().lerp(paletteColors.green, THREE.MathUtils.smoothstep(stratum, .10, .38));
        color.lerp(paletteColors.jade, THREE.MathUtils.smoothstep(stratum, .30, .60) * .84);
        color.lerp(paletteColors.blue, THREE.MathUtils.smoothstep(stratum, .47, .739) * .967);
        const ridgeCrown = THREE.MathUtils.smoothstep(stratum, .714, .924) * (.52 + .48 * info.ridge);
        color.lerp(paletteColors.deep, ridgeCrown * .749);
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
  if (!isPlain) {
    const exposure = bakeRidgeLight(geometry.attributes.position, divisions, rx, rz);
    geometry.setAttribute('ridgeLight', new THREE.BufferAttribute(exposure, 1));
  }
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

export function island(parent, x, z, rx, rz, mats, colliders, peakRelief = 0) {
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
