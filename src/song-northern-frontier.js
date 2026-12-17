import * as THREE from 'three/webgpu';
import { finishBuild } from './world/build-sections.js';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildAnimatedSongWalker, buildSongWaterBuffalo } from './song-creatures.js';
import { loadRealSongCarriagePack, createSongCarriagePBRMaterial } from './instanced-morph-pipeline.js';
import { addSongBambooClump, createRiceSeedlingInstancedMesh } from './plains-and-basins.js';
import { createWaterwheelStreamTSLMaterial, createWaterwheelFoamRingTSLMaterial } from './tsl/water-node.js';
import {
  getWaterfrontPropMaterials,
  addRopeWrappedBollard,
  addSwanNeckDockLantern,
  addCatenaryRope,
  addWickerFishTrap,
} from './waterfront-kit.js';
import {
  createOctagonalCurvedRoofGeometry,
} from './song-pagoda.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  addMullionedWindowOrDoor,
  addCraggyCliffBoulders,
  buildAncientGnarledGinkgo,
  buildSongSteppedApproach,
  buildSongGrandTower,
  buildSongArchedSkybridge,
} from './song-architecture-kit.js';
import {
  buildSongMultiStoryShop,
  buildSongBellOrDrumTower,
  buildSongConfucianTemple,
  buildSongYamenCompound,
  buildSongPleasurePavilion,
  buildSongWasheTheater,
  buildSongGentryManor,
  getSongCityLandmarkMaterials,
  createCityPatrolController,
} from './song-city-landmarks.js';
import {
  createWaterfallCascade,
  buildRockyStreamBanks,
  createWaterfallSplash,
} from './waterfall.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
  createSlopedBatteredWallGeometry,
  buildSongWallParapets,
  buildSongRampartTower,
} from './song-city-wall-kit.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export const YUNSHUO_CITY_SPEC = Object.freeze({
  id: 'yunshuo-mountain-city',
  name: '云朔军州城',
  rank: 'military-prefecture',
  cx: -2640,
  cz: -1615,
  cragX: -2450,
  cragZ: -1658,
});

export const NORTHERN_TOWN_SPECS = Object.freeze([
  { id: 'xisai-shipyard-town', name: '西塞船驿镇', cx: -8610, cz: -435 },
  { id: 'diecui-terrace-town', name: '叠翠梯田集', cx: -1120, cz: -1635 },
  { id: 'haimen-tide-town', name: '海门望潮镇', cx: 8120, cz: -1585 },
]);

export function createSongNorthernFrontier(options) {
  return finishBuild(northSteps(options));
}

export function* northSteps({
  root: worldRoot,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  buildings,
  roads,
  boats,
  branches,
  pilingWaterPoints = [],
  detailScale = 1,
  paddyMaterial = null,
  bundMat = null,
  treasureShipBuilders = null,
  builders: { house, ribbon, box, beam, roof, pine, createBoat, consolidate },
}) {
  const frontierRoot = new THREE.Group();
  frontierRoot.name = 'song-northern-frontier';
  worldRoot.add(frontierRoot);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'northern-frontier-static';
  frontierRoot.add(staticGroup);

  const wfMats = getWaterfrontPropMaterials(mats);
  const wallKitMats = getSongCityWallMaterials();
  const placedSites = [];
  const walkers = [];
  const waterwheels = [];
  const brineWindmills = [];
  const kites = [];
  const patrols = [];
  const frontierWaterfalls = [];

  // 山阴军州专属风物材质：苍青错缝条石大砖（含世界米制灰缝贴图与凹凸法线）、青灰石板街坊、栗木梁柱、玄青板瓦、雪白海盐与水镜梯田
  const archTex = getSongArchTextures();
  const northMats = {
    cliffAshlar: wallKitMats.northAshlarBrick,
    cliffAshlarDark: wallKitMats.northAshlarDark,
    mountainStone: wallKitMats.northAshlarBrick,
    slatePave: wallKitMats.northFlagstonePave,
    courtyardFlagstone: wallKitMats.northFlagstonePave,
    slateRoof: new THREE.MeshStandardMaterial({ color: 0x2e414b, roughness: 0.78, map: archTex.tileMap, bumpMap: archTex.tileBump, bumpScale: 0.036 }),
    ochreTimber: new THREE.MeshStandardMaterial({ color: 0x6b492e, roughness: 0.80, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.022 }),
    rawHullCedar: new THREE.MeshStandardMaterial({ color: 0x9b6d43, roughness: 0.76, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.020 }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0x8c3328, roughness: 0.74, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.016 }),
    bannerAmber: new THREE.MeshStandardMaterial({ color: 0xc5893c, roughness: 0.85, side: THREE.DoubleSide }),
    bannerSlate: new THREE.MeshStandardMaterial({ color: 0x31546b, roughness: 0.85, side: THREE.DoubleSide }),
    bannerRust: new THREE.MeshStandardMaterial({ color: 0x993e2e, roughness: 0.85, side: THREE.DoubleSide }),
    bannerHemp: new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.86, side: THREE.DoubleSide }),
    goldPlaque: new THREE.MeshStandardMaterial({ color: 0xcea044, roughness: 0.46, metalness: 0.36 }),
    brazierFire: new THREE.MeshStandardMaterial({
      color: 0xffcf75,
      emissive: 0xe66e19,
      emissiveIntensity: 0.82,
      roughness: 0.48,
    }),
    saltCrystal: new THREE.MeshStandardMaterial({ color: 0xf1efe7, roughness: 0.68 }),
    brineMirror: new THREE.MeshStandardMaterial({
      color: 0x5a8c92,
      roughness: 0.14,
      metalness: 0.18,
    }),
    terraceMirror: new THREE.MeshStandardMaterial({
      color: 0x487d76,
      roughness: 0.16,
      metalness: 0.15,
    }),
    terraceGrassLip: new THREE.MeshStandardMaterial({ color: 0x5c7242, roughness: 0.90 }),
    terraceEarthBank: new THREE.MeshStandardMaterial({ color: 0x626b45, roughness: 0.92 }),
    riceShoot: new THREE.MeshStandardMaterial({ color: 0x5f9642, roughness: 0.84 }),
  };
  northMats.slatePave.userData.isSongRoad = true;
  const BANNER_SET = [northMats.bannerAmber, northMats.bannerSlate, northMats.bannerRust, northMats.bannerHemp];
  const TILED_VARIANTS = [0, 3, 4, 9];

  const addMesh = (parent, geom, mat, pos, rot = null, scl = null) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scl) m.scale.set(scl[0], scl[1], scl[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  let seedCounter = 701;

  function addPavedRoad(pts2d, width = 5.0, mat = mats.flagstoneRoad ?? northMats.slatePave) {
    const pts3d = pts2d.map(([x, z]) => [x, Math.max(0.75, groundAt(x, z)) + 0.08, z]);
    const roadMesh = ribbon(frontierRoot, pts3d, width, mat);
    roadMesh.name = 'northern-frontier-road';
    roads.push({ mesh: roadMesh, samples: pts3d, width });
    groundAt.collisionGuard?.syncRoads();
    for (let i = 1; i < pts2d.length; i++) {
      const [ax, az] = pts2d[i - 1], [bx, bz] = pts2d[i];
      const minX = Math.min(ax, bx) - width * 0.72;
      const maxX = Math.max(ax, bx) + width * 0.72;
      const minZ = Math.min(az, bz) - width * 0.72;
      const maxZ = Math.max(az, bz) + width * 0.72;
      groundAt.addPavedZone?.(minX, maxX, minZ, maxZ);
    }
  }

  // 街坊青石板连续贴地整铺网格（单网格贴合地形起伏，彻底消除断缝与草皮外露，同时大幅降低 Draw Calls！）
  function addWardStonePaving(minX, maxX, minZ, maxZ, step = 4.5) {
    groundAt.addPavedZone?.(minX - 3, maxX + 3, minZ - 3, maxZ + 3);
    const nx = Math.max(2, Math.round((maxX - minX) / Math.min(step, 4.5)));
    const nz = Math.max(2, Math.round((maxZ - minZ) / Math.min(step, 4.5)));
    const positions = [];
    const uvs = [];
    const indices = [];
    const heights = new Float32Array((nx + 1) * (nz + 1));
    for (let iz = 0; iz <= nz; iz++) {
      const vz = THREE.MathUtils.lerp(minZ, maxZ, iz / nz);
      for (let ix = 0; ix <= nx; ix++) {
        const vx = THREE.MathUtils.lerp(minX, maxX, ix / nx);
        const g = groundAt(vx, vz);
        heights[iz * (nx + 1) + ix] = g;
        positions.push(vx, g + 0.12, vz);
        uvs.push((vx - minX) * 0.25, (vz - minZ) * 0.25);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const i00 = iz * (nx + 1) + ix;
        const i10 = i00 + 1;
        const i01 = i00 + (nx + 1);
        const i11 = i01 + 1;
        const minH = Math.min(heights[i00], heights[i10], heights[i01], heights[i11]);
        if (minH < 1.2) continue;
        indices.push(i00, i01, i10, i10, i01, i11);
      }
    }
    if (!indices.length) return;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, northMats.courtyardFlagstone);
    mesh.receiveShadow = true;
    staticGroup.add(mesh);
  }

  const stairRamps = [];
  const bridgeDecks = [];

  function walkSurfaceYAt(wx, wz, { allowWater = false } = {}) {
    const rawG = groundAt(wx, wz);
    let bestY = allowWater ? rawG : Math.max(0.8, rawG);
    bestY=Math.max(bestY,groundAt.roadTop?.(wx,wz)??-Infinity);
    if (rawG >= 1.2 && groundAt.isInPavedZone?.(wx, wz, 0.45)) {
      bestY = Math.max(bestY, rawG + 0.14);
    }
    const { cx: yCx } = YUNSHUO_CITY_SPEC;
    if (wx >= yCx - 104.5 && wx <= yCx + 104.5 && wz >= -1795 && wz <= -1420) {
      const dx = wx - yCx;
      const coveZ = -1443.0 + 12.0 * Math.pow(dx / 96, 2);
      const inPierStairNotch =
        (Math.abs(dx + 30) < 2.85 || Math.abs(dx) < 3.45 || Math.abs(dx - 30) < 2.85) &&
        wz >= coveZ - 0.95;
      const zSouthLimit = -1443.8 + 12.0 * Math.pow(dx / 96, 2);
      if (!inPierStairNotch && wz <= zSouthLimit + 1.8) {
        const quayBlend = clamp((wz - (-1458)) / 13.0, 0, 1);
        const minWardBase = THREE.MathUtils.lerp(4.1, 4.65, quayBlend);
        const stepSafeG = Math.max(rawG, groundAt(wx, wz - 1.25) - 0.04, groundAt(wx, wz + 1.25) - 0.04);
        bestY = Math.max(bestY, Math.max(minWardBase, stepSafeG) + 0.24);
      }
      // 临海条石海塘压顶面保护（精确避开三座栈桥凹口踏跺石阶！）
      if (!inPierStairNotch && wz >= coveZ - 3.6 && wz <= coveZ + 0.45) {
        const qy = Math.max(4.6, groundAt(wx, coveZ - 4.5));
        bestY = Math.max(bestY, qy + 0.25);
      }
    }
    for (let i = 0; i < stairRamps.length; i++) {
      const st = stairRamps[i];
      const dx = wx - st.x0, dz = wz - st.z0;
      const along = (dx * st.ux + dz * st.uz) / st.dist;
      if (along < -0.04 || along > 1.04) continue;
      const cross = Math.abs(-dx * st.uz + dz * st.ux);
      if (cross > st.halfW) continue;
      const t = clamp(along, 0, 1);
      const sy = Math.max(rawG + 0.15, THREE.MathUtils.lerp(st.y0, st.y1, t) + 0.15);
      if (sy > bestY) bestY = sy;
    }
    for (let i = 0; i < bridgeDecks.length; i++) {
      const br = bridgeDecks[i];
      const dx = wx - br.x0, dz = wz - br.z0;
      const along = (dx * br.ux + dz * br.uz) / br.span;
      if (along < -0.06 || along > 1.06) continue;
      const cross = Math.abs(-dx * br.uz + dz * br.ux);
      if (cross > br.halfW) continue;
      const t = clamp(along, 0, 1);
      const by = br.evalY(t) + 0.14;
      if (by > bestY) bestY = by;
    }
    return bestY;
  }

  function buildSteppedStoneStairway(x0, z0, x1, z1, width = 5.4) {
    const y0 = groundAt(x0, z0);
    const y1 = groundAt(x1, z1);
    const dist = Math.hypot(x1 - x0, z1 - z0);
    if (dist > 0.5) {
      stairRamps.push({
        x0,
        z0,
        y0,
        x1,
        z1,
        y1,
        dist,
        ux: (x1 - x0) / dist,
        uz: (z1 - z0) / dist,
        halfW: width * 0.5 + 0.45,
      });
    }
    const steps = Math.max(12, Math.round(dist / 0.95));
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    const nx = Math.cos(yaw), nz = -Math.sin(yaw);
    groundAt.addPavedZone?.(
      Math.min(x0, x1) - width,
      Math.max(x0, x1) + width,
      Math.min(z0, z1) - width,
      Math.max(z0, z1) + width,
    );
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sx = THREE.MathUtils.lerp(x0, x1, t);
      const sz = THREE.MathUtils.lerp(z0, z1, t);
      const g = groundAt(sx, sz);
      const sy = Math.max(g + 0.14, THREE.MathUtils.lerp(y0, y1, t) + 0.14);
      const skirtH = Math.max(0.55, sy - g + 0.65);
      addMesh(
        staticGroup,
        new THREE.BoxGeometry(width, skirtH, 1.12),
        northMats.slatePave,
        [sx, sy - skirtH * 0.5, sz],
        [0, yaw, 0],
      );
      if (i % 3 === 0) {
        // Stop each run at the landing. A full slab centred on the last
        // post would project 1.475 m into the crossing used by the carts.
        const before=Math.min(1.475,t*dist+.34),after=Math.min(1.475,(1-t)*dist+.34);
        const length=before+after,mid=(after-before)*.5;
        for (const side of [-1, 1]) {
          const rx = sx + nx * side * (width * 0.5 + 0.22);
          const rz = sz + nz * side * (width * 0.5 + 0.22);
          const mx=rx+Math.sin(yaw)*mid,mz=rz+nx*mid;
          addMesh(staticGroup,new THREE.BoxGeometry(.36,.96,length),
            northMats.cliffAshlar,[mx,sy+.34,mz],[0,yaw,0]);
          box(staticGroup, [0.46, 0.58, 0.46], [rx, sy + 0.92, rz], northMats.mountainStone);
          groundAt.collisionGuard?.registerObstacle({x:mx,z:mz,width:.4,depth:length,yaw,
            kind:'stair-rail',blocksRoad:false,ref:{userData:{hasPhysicalWalls:true}}});
          colliders.push({type:'obb',tag:'stair-rail',cx:mx,cz:mz,hx:.23,hz:length*.5,cos:nx,sin:-nz,
            minY:sy-.14,maxY:sy+1.21});
        }
      }
    }
  }

  // 一至三层错落排布的山城商肆与民居（混合 1 层宋屋与 2F/3F 楼阁酒肆，绝不千篇一律！）
  function placeNorthernBuilding(x, z, yaw = 0, scale = 0.92, isShop = true, forceStories = 0) {
    // 严格保证与东侧飞云深涧瀑布中心线 (-2504, -1795..-1735) 距离 >= 24m
    if (Math.hypot(x - (-2504), Math.max(0, -1732 - z)) < 18) return false;
    const g = groundAt(x, z);
    if (g < 2.2) return false;
    const gA = groundAt(x - 3.0, z - 3.0);
    const gB = groundAt(x + 3.0, z + 3.0);
    const gC = groundAt(x - 3.0, z + 3.0);
    const gD = groundAt(x + 3.0, z - 3.0);
    const minG = Math.min(gA, gB, gC, gD);
    const maxG = Math.max(gA, gB, gC, gD);
    const slopeDiff = maxG - minG;
    if (slopeDiff > 3.85) return false;
    // Both builders fit their own foundations to their final rotated
    // footprints. A separate slab here survives a rejected lot and can
    // cut through the next road or sit above the jittered entrance.
    const idx = seedCounter++;
    const hVar = Math.abs(Math.sin(x * 19.7 + z * 31.3 + idx * 7.1) * 43758.5453) % 1;
    const hVar2 = Math.abs(Math.sin(x * 41.3 - z * 17.9 + idx * 13.7) * 29431.7123) % 1;
    // 自然退红进深错落，彻底打破笔直一线复制粘贴排屋！
    const fxJitter = Math.sin(yaw) * (hVar - 0.5) * 1.15;
    const fzJitter = Math.cos(yaw) * (hVar - 0.5) * 1.15;
    const bx = x + fxJitter;
    const bz = z + fzJitter;
    const effScale = scale * (0.86 + hVar2 * 0.24);
    const stories = forceStories
      ? (hVar < 0.24 ? Math.max(1, forceStories - 1) : forceStories)
      : (isShop ? (hVar > 0.80 ? 3 : (hVar > 0.36 ? 2 : 1)) : (hVar > 0.68 ? 2 : 1));

    if (stories >= 2) {
      const shopW = (stories === 3 ? 6.6 + hVar2 * 1.5 : 5.6 + hVar2 * 1.4) * scale;
      const shopD = (stories === 3 ? 5.4 + hVar * 1.1 : 4.8 + hVar * 1.0) * scale;
      const built = buildSongMultiStoryShop({
        parent: staticGroup,
        x: bx,
        z: bz,
        yaw,
        stories,
        width: shopW,
        depth: shopD,
        hasMatouWall: hVar2 > 0.58,
        hasHuanmen: stories === 3 || (isShop && hVar > 0.62),
        hasBanner: isShop && hVar2 > 0.28,
        mats,
        groundAt,
        colliders,
        builders: { roof },
        seed: idx * 3 + Math.round(hVar * 17),
      });
      if (built) return true;
    }

    if (groundAt.collisionGuard) {
      if (groundAt.collisionGuard.obbOverlapsRoad(bx, bz, 2.72 * effScale, 2.22 * effScale, yaw, 0.22)) return false;
      if (groundAt.collisionGuard.obbOverlapsObstacle(bx, bz, 2.02 * effScale, 1.72 * effScale, yaw, 0.08, 'buildingOnly')) return false;
    }

    const variant = TILED_VARIANTS[(idx + Math.floor(hVar * 7)) % TILED_VARIANTS.length];
    const useCourtyard = !isShop && hVar2 > 0.42;
    let rec = null;
    try {
      rec = house(frontierRoot, bx, bz, effScale, mats, colliders, groundAt, yaw, 1.35, variant, {
        skipCourtyard: !useCourtyard,
        courtyardScale: 0.68 + hVar * 0.16,
      });
      buildings.push(rec);
    } catch {
      return false;
    }
    groundAt.addPavedZone?.(bx - 4.8, bx + 4.8, bz - 4.8, bz + 4.8);
    if (isShop) {
      const lmSignMats = getSongCityLandmarkMaterials();
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const frontX = bx + fx * (3.2 * effScale);
      const frontZ = bz + fz * (3.2 * effScale);
      const fg = groundAt(frontX, frontZ);
      const bannerMat = BANNER_SET[idx % BANNER_SET.length];
      addMesh(
        staticGroup,
        new THREE.BoxGeometry(3.2 * effScale, 0.08, 1.28),
        bannerMat,
        [frontX, fg + 2.38, frontZ],
        [0.24, yaw, 0],
      );
      // 门楣鎏金字号匾额 + 迎风双面书法幌子（酒/茶/绸/药）
      const plaqueMat = lmSignMats.plaqueShopSet[idx % lmSignMats.plaqueShopSet.length];
      const signFlagMat = lmSignMats.bannerShopSet[idx % lmSignMats.bannerShopSet.length];
      addMesh(
        staticGroup,
        new THREE.BoxGeometry(1.52 * effScale, 0.44 * effScale, 0.09),
        plaqueMat,
        [bx + fx * (2.06 * effScale), fg + 2.52, bz + fz * (2.06 * effScale)],
        [0, yaw, 0],
      );
      const sideSign = idx % 2 === 0 ? 1 : -1;
      const px = frontX + rx * (2.18 * sideSign);
      const pz = frontZ + rz * (2.18 * sideSign);
      const pg = groundAt(px, pz);
      addMesh(staticGroup, new THREE.CylinderGeometry(0.05, 0.06, 4.35, 6), northMats.ochreTimber, [px, pg + 2.18, pz]);
      addMesh(
        staticGroup,
        new THREE.BoxGeometry(0.95, 0.06, 0.06),
        northMats.vermilion,
        [px - fx * 0.40, pg + 4.22, pz - fz * 0.40],
        [0, yaw + Math.PI * 0.5, 0],
      );
      addMesh(
        staticGroup,
        new THREE.BoxGeometry(0.72, 1.52, 0.036),
        signFlagMat,
        [px - fx * 0.42, pg + 3.40, pz - fz * 0.42],
        [0, yaw + Math.PI * 0.5, 0],
      );
    }
    return true;
  }

  // 街坊小景辅助：石栏八角古井 + 苍松银杏庭树，点染坊巷空坪烟火气（告别大面积裸露灰石板！）
  function addNeighborhoodWellAndTrees(wx, wz, seed = 1) {
    const wy = groundAt(wx, wz);
    if (wy < 3.2 || groundAt.collisionGuard?.pointInObstacle(wx, wz, 2.6, 'all')) return;
    if (groundAt.collisionGuard?.pointNearRoad(wx, wz, 2.4)) return;
    addMesh(staticGroup, new THREE.CylinderGeometry(0.78, 0.88, 0.68, 8), northMats.cliffAshlar, [wx, wy + 0.34, wz]);
    addMesh(staticGroup, new THREE.CylinderGeometry(0.56, 0.56, 0.72, 8), wallKitMats.loopholeRecess, [wx, wy + 0.35, wz]);
    for (const sx of [-0.72, 0.72]) {
      beam(staticGroup, [wx + sx, wy + 0.65, wz], [wx + sx, wy + 2.18, wz], 0.065, northMats.ochreTimber, 6);
    }
    beam(staticGroup, [wx - 0.85, wy + 2.12, wz], [wx + 0.85, wy + 2.12, wz], 0.06, northMats.ochreTimber, 6);
    roof(staticGroup, 2.2, 1.6, 0.62, [wx, wy + 2.22, wz], mats, northMats.slateRoof);
    groundAt.collisionGuard?.registerObstacle({ x: wx, z: wz, width: 2.2, depth: 2.2, yaw: 0, kind: 'well' });
    if (seed % 2 === 0 && pine) {
      pine(frontierRoot, wx + 3.1, groundAt(wx + 3.1, wz - 1.4) - 0.06, wz - 1.4, 1.05, mats, branches);
    } else {
      buildAncientGnarledGinkgo(staticGroup, wx - 3.0, groundAt(wx - 3.0, wz + 1.2), wz + 1.2, 0.78, seed);
    }
  }

  // 山城石砌绿圃花坛（青石围栏 + 翠松/古银杏/修竹 + 石灯笼，彻底打破大面积裸露灰石板空坪！）
  function addTerraceGardenPlanter(gx, gz, seed = 1, width = 5.4, depth = 3.8) {
    const gy = groundAt(gx, gz);
    if (gy < 3.4 || groundAt.collisionGuard?.pointInObstacle(gx, gz, Math.max(width, depth) * 0.55, 'all')) return;
    if (groundAt.collisionGuard?.pointNearRoad(gx, gz, 2.2)) return;
    const pGrp = new THREE.Group();
    pGrp.position.set(gx, gy, gz);
    staticGroup.add(pGrp);
    box(pGrp, [width, 0.62, depth], [0, 0.31, 0], northMats.cliffAshlar);
    box(pGrp, [width + 0.16, 0.12, depth + 0.16], [0, 0.66, 0], northMats.slatePave);
    box(pGrp, [width - 0.56, 0.14, depth - 0.56], [0, 0.60, 0], mats.foliage);
    if (seed % 3 === 0) {
      buildAncientGnarledGinkgo(staticGroup, gx, gy + 0.52, gz, 0.82, 4100 + seed);
    } else if (seed % 3 === 1 && pine) {
      pine(frontierRoot, gx - width * 0.18, gy + 0.48, gz, 1.15, mats, branches);
      addSongBambooClump(frontierRoot, gx + width * 0.18, gz + 0.12, 4200 + seed, mats, () => gy + 0.56, 0.68);
    } else if (pine) {
      pine(frontierRoot, gx, gy + 0.48, gz, 1.28, mats, branches);
    }
    groundAt.collisionGuard?.registerObstacle({ x: gx, z: gz, width: width + 0.4, depth: depth + 0.4, yaw: 0, kind: 'planter' });
  }

  // 悬崖临渊吊脚飞阁酒楼（粗壮斜撑木柱直抵下层岩壁，凭栏俯瞰宝船海澳或飞云深涧！）
  function buildCliffCantileverTavern(x, z, yaw = 0, stories = 2, seed = 1) {
    const gBack = groundAt(x, z);
    if (gBack < 8.0) return false;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const frontX = x + fx * 3.8, frontZ = z + fz * 3.8;
    const gFront = groundAt(frontX, frontZ);
    const dropH = Math.max(3.6, gBack - gFront + 2.2);
    const lmSignMats = getSongCityLandmarkMaterials();

    const group = new THREE.Group();
    group.name = 'yunshuo-cliff-cantilever-tavern';
    group.position.set(x, Math.max(gBack + 0.14, walkSurfaceYAt(x, z) + 0.02), z);
    group.rotation.y = yaw;
    staticGroup.add(group);
    groundAt.addPavedZone?.(x - 5.2, x + 5.2, z - 5.2, z + 5.2);

    // 后部青石压基与挑出木平台梁架
    box(group, [7.2, 2.2, 4.2], [0, -1.05, -1.2], northMats.cliffAshlar);
    box(group, [7.4, 0.34, 6.8], [0, 0.0, 0.9], northMats.ochreTimber);

    // 悬崖斜撑巨木排柱（深入崖底岩壁！）
    for (const sx of [-3.1, -1.05, 1.05, 3.1]) {
      addMesh(
        group,
        new THREE.CylinderGeometry(0.14, 0.17, dropH, 8),
        northMats.ochreTimber,
        [sx, -dropH * 0.5 + 0.05, 3.6],
      );
      addMesh(
        group,
        new THREE.CylinderGeometry(0.11, 0.13, dropH * 0.88, 7),
        northMats.ochreTimber,
        [sx, -dropH * 0.38, 1.85],
        [-0.38, 0, 0],
      );
    }

    // 临崖观景挑台与美人靠勾栏
    box(group, [7.3, 0.72, 0.12], [0, 0.42, 4.18], northMats.vermilion);
    for (const sz of [0.9, 4.18]) {
      for (const side of [-3.58, 3.58]) {
        box(group, [0.12, 0.72, 3.2], [side, 0.42, 2.55], northMats.vermilion);
      }
    }

    // 一层酒肆堂屋（前后皆设宋式格扇大门、支摘花窗与金字匾额！）+ 二层重檐望海茶楼
    box(group, [6.6, 2.85, 4.8], [0, 1.45, 0.2], mats.wall);
    for (const [zFace, rotFace] of [[2.63, 0], [-2.23, Math.PI]]) {
      addMullionedWindowOrDoor(group, { width: 1.78, height: 2.18, pos: [0, 1.12, zFace], rotY: rotFace, isDoor: true, bays: 4 });
      for (const wxOff of [-2.12, 2.12]) {
        addMullionedWindowOrDoor(group, { width: 1.24, height: 1.22, pos: [wxOff, 1.48, zFace], rotY: rotFace, isDoor: false, bays: 3 });
      }
      addMesh(
        group,
        new THREE.BoxGeometry(1.75, 0.48, 0.09),
        lmSignMats.plaqueShopSet[seed % lmSignMats.plaqueShopSet.length],
        [0, 2.48, zFace + (rotFace === 0 ? 0.06 : -0.06)],
        [0, rotFace, 0],
      );
    }
    roof(group, 8.2, 6.6, 1.02, [0, 2.92, 0.35], mats, northMats.slateRoof);
    if (stories >= 2) {
      box(group, [5.8, 2.45, 4.2], [0, 4.28, 0.2], northMats.ochreTimber);
      box(group, [4.6, 1.32, 4.32], [0, 4.42, 0.2], mats.windowLit ?? northMats.bannerHemp);
      roof(group, 7.6, 6.0, 1.58, [0, 5.58, 0.2], mats, northMats.slateRoof, northMats.goldPlaque);
    }
    // 挑出崖外的迎风双面书法酒幌与暖色宫灯
    addMesh(group, new THREE.CylinderGeometry(0.05, 0.05, 3.6, 6), northMats.ochreTimber, [3.4, 2.8, 4.0], [0.42, 0, 0]);
    addMesh(
      group,
      new THREE.BoxGeometry(0.74, 1.58, 0.038),
      lmSignMats.bannerShopSet[seed % lmSignMats.bannerShopSet.length],
      [3.4, 2.85, 4.85],
      [0, Math.PI * 0.5, 0],
    );
    const diner = buildSongFigure({ role: 'scholar', carrying: false, scale: 0.96, seed: 1800 + seed });
    diner.position.set(-1.2, 0.18, 3.55);
    group.add(diner);

    colliders.push({
      type: 'box',
      min: [x - 3.6, gBack - 0.5, z - 3.2],
      max: [x + 3.6, gBack + (stories >= 2 ? 7.2 : 4.2), z + 4.2],
    });
    groundAt.collisionGuard?.registerObstacle({
      x: x + fx * 0.45,
      z: z + fz * 0.45,
      width: 7.6,
      depth: 7.4,
      yaw,
      kind: 'cliff-tavern',
      ref: group,
    });
    return true;
  }

  function addWalkerRoute(rawPts2d, count = 2, speed = 0.72, role = 'villager') {
    const pts2d = groundAt.collisionGuard
      ? groundAt.collisionGuard.sanitizeWalkerPolyline(rawPts2d, groundAt, {
          clearance: 0.6,
          minGround: 1.5,
        })
      : rawPts2d;
    if (!pts2d || pts2d.length < 2) return;
    const segs = [];
    let totalLen = 0;
    for (let i = 1; i < pts2d.length; i++) {
      const a = pts2d[i - 1], b = pts2d[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.2) continue;
      segs.push({ a, b, start: totalLen, len });
      totalLen += len;
    }
    if (!segs.length) return;
    for (let k = 0; k < count; k++) {
      const w = buildAnimatedSongWalker({
        role,
        carrying: k % 2 === 0 && role === 'villager',
        hat: k % 3 === 0,
        scale: 1.0,
        seed: 900 + walkers.length * 13,
      });
      frontierRoot.add(w.group);
      walkers.push({
        ...w,
        segs,
        totalLen,
        progress: (k / count) * totalLen * 1.6,
        speed: speed * (0.9 + (k % 3) * 0.1),
        walkDist: k * 2.1,
      });
    }
  }

  // 海滨草甸纸鸢（仅用于海门望潮镇与西塞郊野草坪，彻底移出云朔山城上城！）
  function addFrontierKite(x, z, yaw = 0.4, seed = 1) {
    const g = groundAt(x, z);
    if (g < 1.2) return;
    const flier = buildSongFigure({ role: 'kiteFlier', carrying: false, hat: false, scale: 0.96, seed });
    flier.name = 'northern-kite-flier';
    flier.position.set(x, g, z);
    flier.rotation.y = yaw;
    frontierRoot.add(flier);

    const kite = new THREE.Group();
    kite.name = 'northern-hawk-kite';
    addMesh(kite, new THREE.BoxGeometry(1.52, 0.03, 0.42), northMats.bannerRust, [0, 0, 0]);
    addMesh(kite, new THREE.BoxGeometry(0.42, 0.03, 0.95), northMats.bannerAmber, [0, 0.01, -0.14]);
    const kx = x + Math.sin(yaw) * 14.5;
    const kz = z + Math.cos(yaw) * 14.5;
    const ky = g + 17.5 + (seed % 4) * 2.2;
    kite.position.set(kx, ky, kz);
    kite.rotation.set(0.32, yaw, 0.08);
    frontierRoot.add(kite);

    const lineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, g + 1.05, z),
      new THREE.Vector3((x + kx) * 0.5, (g + ky) * 0.5 - 1.2, (z + kz) * 0.5),
      new THREE.Vector3(kx, ky, kz),
    ]);
    const line = new THREE.Line(
      lineGeom,
      new THREE.LineBasicMaterial({ color: 0xe6dec8, transparent: true, opacity: 0.68 }),
    );
    frontierRoot.add(line);
    kites.push({ kite, lineGeom, hand: [x, g + 1.05, z], anchor: [kx, ky, kz], phase: seed * 1.3, yaw });
  }

  // ============================================================================
  // 一、山阴雄城 —— 「云朔山城」（cx = -2640, cz = -1615）
  // 背倚 216m 巍峨苍山，东临飞云入海深涧与大瀑布，三级叠涩高台 + 200+ 错落楼阁 + 兵丁衙役巡防！
  // ============================================================================
  const { cx, cragX, cragZ } = YUNSHUO_CITY_SPEC;
  let yunshuoHouses = 0;

  const km = getSongArchKitMaterials();

  // 0. 三级街坊按城墙多边形精确满铺青石板台坪直抵城根与海澳驳岸（单网格严丝合缝贴合地形，零草皮外露、零越墙穿帮！）
  {
    const westWallInnerX = z => {
      if (z >= -1448) return cx - 89.5;
      if (z >= -1512) return THREE.MathUtils.lerp(cx - 90, cx - 102, (-1448 - z) / 64) + 0.4;
      if (z >= -1596) return THREE.MathUtils.lerp(cx - 102, cx - 106, (-1512 - z) / 84) + 0.4;
      if (z >= -1688) return THREE.MathUtils.lerp(cx - 106, cx - 102, (-1596 - z) / 92) + 0.4;
      return THREE.MathUtils.lerp(cx - 102, cx - 94, Math.min(1, (-1688 - z) / 90)) + 0.4;
    };
    const eastWallInnerX = z => {
      if (z >= -1448) return cx + 89.5;
      if (z >= -1508) return THREE.MathUtils.lerp(cx + 90, cx + 98, (-1448 - z) / 60) - 0.4;
      if (z >= -1586) return THREE.MathUtils.lerp(cx + 98, cx + 104, (-1508 - z) / 78) - 0.4;
      if (z >= -1650) return THREE.MathUtils.lerp(cx + 104, cx + 102, (-1586 - z) / 64) - 0.4;
      if (z >= -1688) return cx + 101.6;
      return THREE.MathUtils.lerp(cx + 102, cx + 94, Math.min(1, (-1688 - z) / 90)) - 0.4;
    };
    for (let zBand = -1778; zBand <= -1444; zBand += 14) {
      groundAt.addPavedZone?.(westWallInnerX(zBand) - 1.5, eastWallInnerX(zBand) + 1.5, zBand - 8, zBand + 8);
    }
    const nu = 96, nv = 160;
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let iv = 0; iv <= nv; iv++) {
      const v = iv / nv;
      for (let iu = 0; iu <= nu; iu++) {
        const u = iu / nu;
        const xApprox = (u - 0.5) * 180;
        const zSouth = -1444.4 + 12.0 * Math.pow(xApprox / 96, 2);
        const vz = THREE.MathUtils.lerp(-1778.5, zSouth, v);
        const vx = THREE.MathUtils.lerp(westWallInnerX(vz), eastWallInnerX(vz), u);
        const quayBlend = clamp((vz - (-1458)) / 13.0, 0, 1);
        const minWardBase = THREE.MathUtils.lerp(4.1, 4.63, quayBlend);
        const g0 = groundAt(vx, vz);
        const gSmooth = (g0 * 0.50
          + groundAt(vx - 1.2, vz) * 0.125 + groundAt(vx + 1.2, vz) * 0.125
          + groundAt(vx, vz - 1.2) * 0.125 + groundAt(vx, vz + 1.2) * 0.125);
        const vy = Math.max(minWardBase, g0, gSmooth) + 0.22;
        positions.push(vx, vy, vz);
        uvs.push((vx - cx) * 0.25, (vz + 1615) * 0.25);
      }
    }
    for (let iv = 0; iv < nv; iv++) {
      for (let iu = 0; iu < nu; iu++) {
        const i00 = iv * (nu + 1) + iu;
        const i10 = i00 + 1;
        const i01 = i00 + (nu + 1);
        const i11 = i01 + 1;
        indices.push(i00, i01, i10, i10, i01, i11);
      }
    }
    const wardGeom = new THREE.BufferGeometry();
    wardGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    wardGeom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    wardGeom.setIndex(indices);
    wardGeom.computeVertexNormals();
    const wardMesh = new THREE.Mesh(wardGeom, northMats.courtyardFlagstone);
    wardMesh.receiveShadow = true;
    staticGroup.add(wardMesh);
  }

  // 1. 第一台（5.15m）：顺滑切线收分弧形防波大石堤 + 八角重檐飞檐「镇海烽火灯楼」+ 护栏栈桥码头！
  for (const side of [-1, 1]) {
    // 顺滑样条曲线防波堤（每段严格沿曲线切线旋转并配外海消浪顽石与雉堞女墙，彻底根除锯齿未旋转方块！）
    const moleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx + side * 90, 0, -1447),
      new THREE.Vector3(cx + side * 86, 0, -1425),
      new THREE.Vector3(cx + side * 74, 0, -1402),
      new THREE.Vector3(cx + side * 54, 0, -1386),
    ]);
    const moleSegs = 26;
    for (let s = 0; s < moleSegs; s++) {
      const u0 = s / moleSegs;
      const u1 = (s + 1) / moleSegs;
      const um = (u0 + u1) * 0.5;
      const p0 = moleCurve.getPoint(u0);
      const p1 = moleCurve.getPoint(u1);
      const pm = moleCurve.getPoint(um);
      const segLen = p0.distanceTo(p1) + 0.55;
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);
      // 指向港外大洋的法向量
      const outX = side * Math.cos(yaw);
      const outZ = -side * Math.sin(yaw);

      // 下部梯形收分巨石堤身 + 顶部青石巡道 + 外侧防浪雉堞垛墙
      addMesh(staticGroup, new THREE.BoxGeometry(6.4, 3.2, segLen), northMats.cliffAshlar, [pm.x, 0.35, pm.z], [0, yaw, 0]);
      addMesh(staticGroup, new THREE.BoxGeometry(5.0, 2.35, segLen), northMats.mountainStone, [pm.x, 2.85, pm.z], [0, yaw, 0]);
      addMesh(staticGroup, new THREE.BoxGeometry(4.4, 0.30, segLen + 0.12), northMats.slatePave, [pm.x, 4.08, pm.z], [0, yaw, 0]);
      addMesh(
        staticGroup,
        new THREE.BoxGeometry(0.46, 0.62, segLen + 0.05),
        northMats.cliffAshlar,
        [pm.x + outX * 1.88, 4.52, pm.z + outZ * 1.88],
        [0, yaw, 0],
      );
      if (s % 2 === 0) {
        addMesh(
          staticGroup,
          new THREE.BoxGeometry(0.50, 0.44, segLen * 0.58),
          northMats.mountainStone,
          [pm.x + outX * 1.88, 5.02, pm.z + outZ * 1.88],
          [0, yaw, 0],
        );
      }
      // 外海堤脚自然抛石消浪礁石群
      if (s % 3 === 1) {
        addCraggyCliffBoulders(staticGroup, pm.x + outX * 3.6, 0.15, pm.z + outZ * 3.6, {
          count: 3,
          spreadX: 1.6,
          spreadZ: 1.6,
          scale: 1.45,
          mat: northMats.cliffAshlar,
          seed: 400 + side * 30 + s,
        });
      }
    }

    // 海澳口 19.5m 北宋八角重檐反宇飞檐「镇海烽火灯楼」（彻底取代圆锥方墩！）
    const lx = cx + side * 53;
    const lz = -1385;
    const octRot = Math.PI / 8;
    // 八角收分巨石海堡基座 + 拍浪礁石 + 寻杖栏杆
    addMesh(staticGroup, new THREE.CylinderGeometry(5.2, 6.4, 5.4, 8), northMats.cliffAshlar, [lx, 1.6, lz], [0, octRot, 0]);
    addMesh(staticGroup, new THREE.CylinderGeometry(5.45, 5.3, 0.42, 8), northMats.slatePave, [lx, 4.45, lz], [0, octRot, 0]);
    addCraggyCliffBoulders(staticGroup, lx + side * 4.2, 0.2, lz + 2.5, {
      count: 5,
      spreadX: 2.8,
      spreadZ: 2.8,
      scale: 1.65,
      mat: northMats.cliffAshlar,
      seed: 510 + side * 17,
    });
    // 八角收分条石塔身 + 朱漆倚柱 + 券窗
    addMesh(staticGroup, new THREE.CylinderGeometry(2.85, 3.65, 8.8, 8), northMats.mountainStone, [lx, 9.0, lz], [0, octRot, 0]);
    for (let k = 0; k < 8; k++) {
      const ka = (k / 8) * TAU + octRot;
      addMesh(
        staticGroup,
        new THREE.CylinderGeometry(0.11, 0.13, 8.8, 6),
        northMats.vermilion,
        [lx + Math.cos(ka) * 3.15, 9.0, lz + Math.sin(ka) * 3.15],
      );
      if (k % 2 === 0) {
        const wa = (k / 8) * TAU;
        addMullionedWindowOrDoor(staticGroup, {
          width: 0.92,
          height: 1.55,
          pos: [lx + Math.sin(wa) * 3.08, 9.6, lz + Math.cos(wa) * 3.08],
          rotY: wa,
          isDoor: false,
          bays: 2,
        });
      }
    }
    // 一层八角反宇飞檐腰檐 + 平坐朱栏望火层 + 二层八角攒尖飞檐宝顶
    const lowerOctRoof = createOctagonalCurvedRoofGeometry({ innerR: 2.35, outerR: 4.55, rise: 1.18, cornerLift: 0.30, radialSegs: 6 });
    addMesh(staticGroup, lowerOctRoof, northMats.slateRoof, [lx, 13.45, lz]);
    addMesh(staticGroup, new THREE.CylinderGeometry(2.95, 2.75, 0.45, 8, 1, true), northMats.vermilion, [lx, 14.85, lz], [0, octRot, 0]);
    for (let k = 0; k < 8; k++) {
      const ka = (k / 8) * TAU + octRot;
      addMesh(
        staticGroup,
        new THREE.CylinderGeometry(0.10, 0.11, 2.95, 6),
        northMats.vermilion,
        [lx + Math.cos(ka) * 2.25, 16.05, lz + Math.sin(ka) * 2.25],
      );
    }
    addMesh(staticGroup, new THREE.CylinderGeometry(1.15, 0.90, 1.25, 10), northMats.brazierFire, [lx, 15.65, lz]);
    const topOctRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.05, rise: 2.05, cornerLift: 0.34, radialSegs: 6 });
    addMesh(staticGroup, topOctRoof, northMats.slateRoof, [lx, 17.52, lz]);
    addMesh(staticGroup, new THREE.CylinderGeometry(0.10, 0.22, 1.65, 8), km.goldTrim, [lx, 20.15, lz]);
    addMesh(staticGroup, new THREE.SphereGeometry(0.24, 8, 6), km.goldTrim, [lx, 21.02, lz]);
  }

  // 海澳南岸整石驳岸长堤（精确在三座栈桥入口留出踏跺石阶凹口，绝不让木栈桥死撞高石墙！）与深水丁字大栈桥
  const evalHarborCoveZ = x => -1443 + 12 * ((x - cx) / 96) * ((x - cx) / 96);
  const evalHarborQuayY = x => Math.max(4.6, groundAt(x, evalHarborCoveZ(x) - 4.5));
  const seawallSpans = [
    [cx - 89.5, cx - 32.8],
    [cx - 27.2, cx - 3.4],
    [cx + 3.4, cx + 27.2],
    [cx + 32.8, cx + 89.5],
  ];
  let bollardCounter = 0;
  for (const [xa, xb] of seawallSpans) {
    const spanLen = xb - xa;
    const bays = Math.max(3, Math.round(spanLen / 7.2));
    const bayW = spanLen / bays;
    for (let b = 0; b < bays; b++) {
      const mx = xa + (b + 0.5) * bayW;
      const coveZ = evalHarborCoveZ(mx);
      const qy = evalHarborQuayY(mx);
      box(staticGroup, [bayW + 0.14, qy + 2.6, 3.8], [mx, (qy - 2.6) * 0.5, coveZ - 1.5], northMats.cliffAshlar);
      box(staticGroup, [bayW + 0.18, 0.34, 4.2], [mx, qy + 0.08, coveZ - 1.5], northMats.slatePave);
      box(staticGroup, [bayW - 0.12, 0.54, 0.36], [mx, qy + 0.48, coveZ + 0.2], northMats.mountainStone);
      bollardCounter++;
      if (bollardCounter % 3 === 1) {
        addRopeWrappedBollard(staticGroup, mx - 1.2, qy - 0.35, qy + 0.95, coveZ + 0.08, 0.14, mats);
        addSwanNeckDockLantern(staticGroup, mx + 1.6, qy + 0.25, coveZ - 0.5, 0, 1, mats, false);
      }
    }
  }

  // 从 5.1m 石岸经「凹口青石垂带踏跺石阶 + 青石桥台」自然衔接到 1.65m 木栈桥（零断层撞墙、零水中孤立残石墙！）
  const deckY = 1.65;
  for (const pierX of [cx - 30, cx, cx + 30]) {
    const isMain = pierX === cx;
    const zEnd = isMain ? -1374 : -1406;
    const pierW = isMain ? 6.0 : 4.8;
    const coveZ = evalHarborCoveZ(pierX);
    const qy = evalHarborQuayY(pierX);
    const plazaTopY = qy + 0.25;
    const zTop = coveZ - 0.7;
    const zBot = -1434.2;
    const stairSteps = 16;
    const runZ = zBot - zTop;
    const treadD = runZ / stairSteps;

    // 凹口后侧平头迎宾石台与两侧抱鼓望柱（与台坪及驳岸护栏严丝合缝交接，零三角穿插！）
    const padCenterZ = (coveZ - 3.6 + zTop) * 0.5;
    const padDepth = zTop - (coveZ - 3.6) + 0.08;
    box(staticGroup, [pierW + 1.08, qy + 2.6, padDepth], [pierX, (qy - 2.6) * 0.5, padCenterZ], northMats.cliffAshlar);
    box(staticGroup, [pierW + 1.12, 0.34, padDepth + 0.08], [pierX, qy + 0.08, padCenterZ], northMats.slatePave);
    for (const sx of [-1, 1]) {
      const postX = pierX + sx * (pierW * 0.5 + 0.26);
      box(staticGroup, [0.56, 0.92, 0.56], [postX, plazaTopY + 0.44, coveZ + 0.18], northMats.mountainStone);
      box(staticGroup, [0.64, 0.16, 0.64], [postX, plazaTopY + 0.96, coveZ + 0.18], northMats.slatePave);
    }

    // 16 级实心深扎海床的青石踏跺台阶 + 自护栏线向外逐级收落的垂带护阶石栏
    for (let st = 0; st < stairSteps; st++) {
      const t = (st + 0.5) / stairSteps;
      const stepTopY = THREE.MathUtils.lerp(plazaTopY - 0.06, deckY + 0.10, (st + 1) / stairSteps);
      const stepZ = zTop + t * runZ;
      const underH = stepTopY + 2.4;
      box(staticGroup, [pierW + 0.12, underH, treadD + 0.10], [pierX, stepTopY - underH * 0.5 - 0.08, stepZ], northMats.cliffAshlar);
      box(staticGroup, [pierW, 0.16, treadD + 0.14], [pierX, stepTopY - 0.04, stepZ], northMats.slatePave);

      if (stepZ >= coveZ + 0.05) {
        const cheekTopY = stepTopY + 0.42;
        const cheekH = cheekTopY + 2.4;
        for (const sx of [-1, 1]) {
          const cxWall = pierX + sx * (pierW * 0.5 + 0.22);
          box(staticGroup, [0.38, cheekH, treadD + 0.10], [cxWall, cheekTopY - cheekH * 0.5, stepZ], northMats.cliffAshlar);
          box(staticGroup, [0.44, 0.12, treadD + 0.14], [cxWall, cheekTopY + 0.04, stepZ], northMats.slatePave);
        }
      }
    }

    // 栈桥端头青石桥台（承托首跨木栈桥，配系缆石柱）
    const abutZ = zBot + 1.05;
    box(staticGroup, [pierW + 0.52, deckY + 2.4, 2.2], [pierX, (deckY - 2.4) * 0.5, abutZ], northMats.cliffAshlar);
    box(staticGroup, [pierW + 0.60, 0.28, 2.3], [pierX, deckY, abutZ], northMats.slatePave);
    for (const sx of [-1, 1]) {
      box(staticGroup, [0.44, 0.52, 0.44], [pierX + sx * (pierW * 0.5 + 0.12), deckY + 0.36, abutZ + 0.72], northMats.mountainStone);
    }

    stairRamps.push({
      x0: pierX,
      z0: zTop - 0.4,
      y0: plazaTopY,
      x1: pierX,
      z1: abutZ,
      y1: deckY,
      dist: Math.max(0.5, abutZ - (zTop - 0.4)),
      ux: 0,
      uz: 1,
      halfW: pierW * 0.5 + 0.25,
    });
    const pierSpan = Math.max(1, zEnd - abutZ);
    bridgeDecks.push({
      x0: pierX,
      z0: abutZ,
      span: pierSpan,
      ux: 0,
      uz: 1,
      halfW: pierW * 0.5,
      evalY: () => deckY,
    });

    for (let pz = -1431.2; pz <= zEnd; pz += 4.5) {
      box(staticGroup, [pierW, 0.28, 4.65], [pierX, deckY, pz], northMats.ochreTimber);
      // 两侧木栈道护边梁栿与低矮防坠立柱
      for (const sx of [-1, 1]) {
        const edgeX = pierX + sx * (pierW * 0.5 - 0.16);
        box(staticGroup, [0.22, 0.22, 4.65], [edgeX, deckY + 0.22, pz], km.cypressDark);
        const poleX = pierX + sx * (pierW * 0.5 - 0.38);
        const wg = groundAt(poleX, pz);
        const h = deckY - wg + 1.5;
        addMesh(staticGroup, new THREE.CylinderGeometry(0.15, 0.17, h, 8), wfMats.wetMossTimber, [poleX, deckY - h * 0.5 + 0.2, pz]);
        if (wg < -0.12) pilingWaterPoints.push([poleX, 0, pz, 0.15]);
      }
      // 桩排剪刀交叉斜撑木
      beam(staticGroup, [pierX - pierW * 0.4, deckY - 1.35, pz], [pierX + pierW * 0.4, deckY - 0.15, pz], 0.075, wfMats.wetMossTimber, 5);
    }
    // 副栈桥尽头系船柱、鹅颈风灯、货箱与停泊小舟
    if (!isMain) {
      addRopeWrappedBollard(staticGroup, pierX - 1.6, deckY - 0.1, deckY + 0.88, zEnd - 0.4, 0.13, mats);
      addSwanNeckDockLantern(staticGroup, pierX + 1.6, deckY + 0.12, zEnd - 0.6, 0, 1, mats, false);
      box(staticGroup, [1.15, 0.78, 0.92], [pierX - 1.1, deckY + 0.52, zEnd - 3.2], northMats.rawHullCedar);
      if (createBoat && boatMaterials && groundAt(pierX + (pierX < cx ? -4.8 : 4.8), zEnd - 6) < -0.25) {
        const skiff = createBoat(boatMaterials, { canopy: true, action: 'idle' });
        skiff.position.set(pierX + (pierX < cx ? -4.8 : 4.8), 0.24, zEnd - 6.0);
        skiff.rotation.y = 0.08;
        Object.assign(skiff.userData, { origin: skiff.position.clone(), phase: 0, speed: 0 });
        frontierRoot.add(skiff);
        boats.push(skiff);
      }
    }
  }
  // 中央宝船横栈头（宽 42m，深水泊位）
  for (let hx = cx - 21; hx <= cx + 21; hx += 5.25) {
    box(staticGroup, [5.4, 0.30, 5.8], [hx, deckY, -1372], northMats.ochreTimber);
    for (const sz of [-1374.4, -1369.6]) {
      const wg = groundAt(hx, sz);
      const h = deckY - wg + 1.5;
      addMesh(staticGroup, new THREE.CylinderGeometry(0.15, 0.17, h, 8), wfMats.wetMossTimber, [hx, deckY - h * 0.5 + 0.2, sz]);
      if (wg < -0.12) pilingWaterPoints.push([hx, 0, sz, 0.15]);
    }
  }
  // 港口单臂木辘轳起货吊车与成堆木箱瓷瓮
  for (const craneX of [cx - 14, cx + 14]) {
    addMesh(staticGroup, new THREE.CylinderGeometry(0.16, 0.19, 5.2, 8), northMats.ochreTimber, [craneX, deckY + 2.6, -1372]);
    addMesh(staticGroup, new THREE.CylinderGeometry(0.10, 0.12, 4.2, 7), northMats.ochreTimber, [craneX, deckY + 4.3, -1370.4], [0.95, 0, 0]);
    box(staticGroup, [1.4, 0.95, 1.1], [craneX + 1.8, deckY + 0.55, -1372.4], northMats.rawHullCedar);
    addRopeWrappedBollard(staticGroup, craneX - 1.8, deckY - 0.15, deckY + 0.92, -1370.0, 0.14, mats);
  }

  // 泊靠两艘全新流线肋骨大船（五桅海运宝船 + 三层彩绘大楼船，严格检验深水区 groundAt < -0.25）
  if (treasureShipBuilders) {
    const cargoX = cx - 22, cargoZ = -1356;
    if (groundAt(cargoX, cargoZ) < -0.25 && groundAt(cargoX - 15, cargoZ) < -0.20 && groundAt(cargoX + 15, cargoZ) < -0.20) {
      const dockedCargo = treasureShipBuilders.buildGrandCargoTreasureShip({
        mats,
        wfMats,
        builders: { roof },
        seed: 811,
        scale: 0.94,
      });
      dockedCargo.position.set(cargoX, 0.04, cargoZ);
      dockedCargo.rotation.y = 0.05;
      dockedCargo.userData.origin = dockedCargo.position.clone();
      frontierRoot.add(dockedCargo);
      boats.push(dockedCargo);
      addCatenaryRope(staticGroup, [cx - 16, deckY + 0.55, -1369.6], [cargoX + 6.5, 1.85, cargoZ - 4.0], 0.48, 0.03, wfMats.hempRope, 8);
    }

    const louX = cx + 24, louZ = -1354;
    if (groundAt(louX, louZ) < -0.25 && groundAt(louX - 14, louZ) < -0.20 && groundAt(louX + 14, louZ) < -0.20) {
      const dockedLou = treasureShipBuilders.buildGrandPassengerLouChuan({
        mats,
        wfMats,
        builders: { roof },
        seed: 823,
        scale: 0.94,
      });
      dockedLou.position.set(louX, 0.04, louZ);
      dockedLou.rotation.y = Math.PI - 0.06;
      dockedLou.userData.origin = dockedLou.position.clone();
      frontierRoot.add(dockedLou);
      boats.push(dockedLou);
      addCatenaryRope(staticGroup, [cx + 16, deckY + 0.55, -1369.6], [louX - 6.0, 1.85, louZ - 4.0], 0.48, 0.03, wfMats.hempRope, 8);
    }
  }

  // 第一台：海门中央双四层「迎舶崇楼」+ 跨御街拱形天桥 + 四排密集 2F~3F 海贸市舶牙行、茶酒楼与货栈！
  addPavedRoad([[cx - 92, -1478], [cx + 92, -1478]], 8.7);
  addPavedRoad([[cx - 90, -1516], [cx + 90, -1516]], 5.6);
  addPavedRoad([[cx, -1448], [cx, -1542]], 6.6);
  {
    const gW = groundAt(cx - 12.2, -1497);
    const gE = groundAt(cx + 12.2, -1497);
    const baseHarborY = Math.max(gW, gE);
    const westHarborTower = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx - 12.2,
      y: baseHarborY,
      z: -1497,
      yaw: Math.PI * 0.5,
      stories: 4,
      width: 9.8,
      depth: 8.6,
      stairDirs: ['+z', '-z', '-x'],
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 101,
    });
    const eastHarborTower = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx + 12.2,
      y: baseHarborY,
      z: -1497,
      yaw: -Math.PI * 0.5,
      stories: 4,
      width: 9.8,
      depth: 8.6,
      stairDirs: ['+z', '-z', '-x'],
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 102,
    });
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [cx - 12.2 + 4.3, -1497],
      p1: [cx + 12.2 - 4.3, -1497],
      deckY: Math.min(westHarborTower.floorY[2], eastHarborTower.floorY[2]),
      archRise: 2.35,
      width: 3.4,
      withPavilion: true,
      tileMat: km.glazedCeladon,
      roof,
      mats,
      colliders,
    });
    groundAt.collisionGuard?.registerObstacle({ x: cx - 12.2, z: -1497, width: 10.8, depth: 9.6, yaw: Math.PI * 0.5, kind: 'grand-tower' });
    groundAt.collisionGuard?.registerObstacle({ x: cx + 12.2, z: -1497, width: 10.8, depth: 9.6, yaw: -Math.PI * 0.5, kind: 'grand-tower' });
    yunshuoHouses += 2;
  }
  {
    // 非等距错落街坊布局 + 纵街东西向临街铺面 + 坊内带院落民居与古井嘉树，彻底告别单调排屋！
    const tier1XOffsets = [-84, -75.2, -65.4, -55.0, -45.6, -35.8, -26.4, -17.2, 17.4, 26.8, 36.2, 46.0, 55.6, 65.8, 75.4, 84.2];
    for (let k = 0; k < tier1XOffsets.length; k++) {
      const xOff = tier1XOffsets[k];
      const nearCenter = Math.abs(xOff) < 30;
      const nearHarborTowers = Math.abs(xOff) < 19.5;
      if (placeNorthernBuilding(cx + xOff, -1466, 0, 0.96, true, nearCenter ? 3 : 0)) yunshuoHouses++;
      if (!nearHarborTowers && k % 4 !== 2 && placeNorthernBuilding(cx + xOff, -1489.5, 0, 0.94, k % 2 === 0, 0)) yunshuoHouses++;
      if (!nearHarborTowers && k % 5 !== 3 && placeNorthernBuilding(cx + xOff, -1506.0, Math.PI, 0.92, k % 3 !== 0, 0)) yunshuoHouses++;
      if (placeNorthernBuilding(cx + xOff, -1527.5, 0, 0.94, Math.abs(xOff) < 52, nearCenter ? 3 : 0)) yunshuoHouses++;
    }
    // 临中轴纵街与东西坊巷交叉口转角横置商肆（yaw = ±PI/2），营造真实十字坊市围合感
    for (const [lx, lz, lyaw] of [
      [cx - 9.8, -1476, Math.PI * 0.5], [cx + 9.8, -1476, -Math.PI * 0.5],
      [cx - 9.8, -1517, Math.PI * 0.5], [cx + 9.8, -1517, -Math.PI * 0.5],
      [cx - 50.5, -1498, Math.PI * 0.5], [cx + 50.8, -1498, -Math.PI * 0.5],
      // 东西城根海贸仓栈与港务坊宅，填实第一台两翼空白石坪！
      [cx - 89.5, -1494, Math.PI * 0.5], [cx - 89.5, -1510, Math.PI * 0.5],
      [cx - 89.5, -1526, Math.PI * 0.5], [cx + 89.2, -1494, -Math.PI * 0.5],
      [cx + 89.2, -1510, -Math.PI * 0.5], [cx + 89.2, -1526, -Math.PI * 0.5],
    ]) {
      if (placeNorthernBuilding(lx, lz, lyaw, 0.92, true, 2)) yunshuoHouses++;
    }
    // 第一台后排紧贴二台崖墙脚的坐北朝南市舶仓储与民居排院（z = -1536.5）与前坪绿圃花坛
    for (const xOff of [-82, -72, -62, -46, -36, -24, 24, 36, 46, 62, 72, 82]) {
      if (placeNorthernBuilding(cx + xOff, -1535.5, 0, 0.90, false, 1)) yunshuoHouses++;
    }
    // 填补第一台中段南北街坊疏朗处，增设青石松柏绿圃破除裸露灰坪
    for (const [px, pz, ps] of [
      [cx - 82, -1478, 101], [cx - 56, -1478, 102], [cx - 32, -1478, 103],
      [cx + 32, -1478, 104], [cx + 56, -1478, 105], [cx + 82, -1478, 106],
      [cx - 64, -1518, 107], [cx - 24, -1518, 108], [cx + 24, -1518, 109], [cx + 64, -1518, 110],
    ]) {
      addTerraceGardenPlanter(px, pz, ps, 4.8, 3.4);
    }
    addNeighborhoodWellAndTrees(cx - 39.5, -1497.5, 11);
    addNeighborhoodWellAndTrees(cx + 39.5, -1497.5, 12);
    addNeighborhoodWellAndTrees(cx - 70.0, -1497.5, 13);
    addNeighborhoodWellAndTrees(cx + 70.0, -1497.5, 14);
    addNeighborhoodWellAndTrees(cx - 28.0, -1497.5, 15);
    addNeighborhoodWellAndTrees(cx + 28.0, -1497.5, 16);
  }

  // 第一台临海大坪百工市舶烟火点景（z ∈ [-1457.5, -1448.0]）：海埠招凉茶肆棚、青瓷酒瓮堆、麻绳捆扎货箱、双轮木推货车与搬运脚夫！
  {
    const wharfPlazaY = (wx, wz) => walkSurfaceYAt(wx, wz);
    // 1) 东西两座临港招凉布棚茶鱼肆（四柱竹木架 + 靛蓝/麻白斜披遮阳棚 + 茶案条凳 + 铜茶炊 + 歇脚海商）
    for (const [sIdx, sx] of [cx - 26.5, cx + 26.5].entries()) {
      const sz = -1452.6;
      const py = wharfPlazaY(sx, sz);
      if (py > 3.6 && !groundAt.collisionGuard?.pointInObstacle(sx, sz, 2.2)) {
        const stallGrp = new THREE.Group();
        stallGrp.position.set(sx, py, sz);
        staticGroup.add(stallGrp);
        for (const px of [-1.85, 1.85]) {
          for (const pz of [-1.35, 1.35]) {
            const h = pz < 0 ? 2.55 : 2.18;
            addMesh(stallGrp, new THREE.CylinderGeometry(0.055, 0.065, h, 6), northMats.ochreTimber, [px, h * 0.5, pz]);
          }
        }
        addMesh(stallGrp, new THREE.BoxGeometry(4.25, 0.06, 3.25), sIdx === 0 ? northMats.bannerSlate : northMats.bannerAmber, [0, 2.38, 0], [0.13, 0, 0]);
        box(stallGrp, [4.25, 0.24, 0.04], [0, 2.10, 1.58], northMats.bannerHemp);
        // 临海茶案、长条木凳与青瓷茶瓮
        box(stallGrp, [1.55, 0.68, 0.78], [-0.55, 0.34, 0.10], northMats.rawHullCedar);
        box(stallGrp, [1.45, 0.38, 0.30], [-0.55, 0.19, 0.78], northMats.ochreTimber);
        box(stallGrp, [1.45, 0.38, 0.30], [-0.55, 0.19, -0.58], northMats.ochreTimber);
        addMesh(stallGrp, new THREE.CylinderGeometry(0.16, 0.20, 0.36, 8), northMats.goldPlaque, [-0.35, 0.86, 0.10]);
        addMesh(stallGrp, new THREE.CylinderGeometry(0.28, 0.34, 0.64, 9), km.glazedCeladon, [1.15, 0.32, -0.35]);
        addMesh(stallGrp, new THREE.CylinderGeometry(0.26, 0.31, 0.58, 9), km.glazedCeladon, [1.48, 0.29, 0.32]);
        groundAt.collisionGuard?.registerObstacle({ x: sx, z: sz, width: 4.4, depth: 3.4, yaw: 0, kind: 'wharf-stall' });

        const teaGuest = buildSongFigure({ role: 'merchant', scale: 0.98, seed: 2810 + sIdx * 17 });
        teaGuest.position.set(sx - 0.55, py, sz + 1.05);
        teaGuest.rotation.y = Math.PI;
        frontierRoot.add(teaGuest);
      }
    }

    // 2) 六处市舶司待运货堆（叠放樟木大货箱 + 麻绳捆扎十字箍 + 青瓷大酒瓮堆 + 麻布盐粮袋）
    for (const [cIdx, xOff] of [-64, -45, -15.5, 15.5, 45, 64].entries()) {
      const gx = cx + xOff;
      const gz = cIdx % 2 === 0 ? -1450.6 : -1454.2;
      const gy = wharfPlazaY(gx, gz);
      if (gy < 3.6 || groundAt.collisionGuard?.pointInObstacle(gx, gz, 1.8)) continue;
      const cg = new THREE.Group();
      cg.position.set(gx, gy, gz);
      cg.rotation.y = (cIdx % 3 - 1) * 0.18;
      staticGroup.add(cg);
      // 底层双大木箱 + 顶层叠箱 + 麻绳箍带
      box(cg, [1.32, 0.86, 1.04], [-0.62, 0.43, 0], northMats.rawHullCedar);
      box(cg, [1.36, 0.90, 0.05], [-0.62, 0.45, 0.52], wfMats.hempRope);
      box(cg, [1.18, 0.78, 0.96], [0.68, 0.39, 0.14], northMats.ochreTimber);
      box(cg, [1.02, 0.72, 0.86], [-0.36, 1.22, 0.04], northMats.rawHullCedar);
      // 旁列三只青瓷封泥大酒瓮
      for (const [jx, jz, jr] of [[1.52, -0.34, 0.30], [1.96, 0.16, 0.28], [1.44, 0.42, 0.26]]) {
        addMesh(cg, new THREE.CylinderGeometry(jr * 0.68, jr * 0.86, jr * 2.15, 9), km.glazedCeladon, [jx, jr * 1.08, jz]);
        addMesh(cg, new THREE.CylinderGeometry(jr * 0.48, jr * 0.52, 0.10, 8), northMats.bannerRust, [jx, jr * 2.18, jz]);
      }
      groundAt.collisionGuard?.registerObstacle({ x: gx, z: gz, width: 3.6, depth: 2.2, yaw: 0, kind: 'wharf-cargo' });
    }

    // 3) 两辆北宋双轮木推货车（辐条大木轮 + 双辕木杠 + 满载货箱麻袋）与验货押运脚夫
    for (const [wIdx, wxCart] of [cx - 35.8, cx + 36.2].entries()) {
      const wzCart = -1451.8;
      const wyCart = wharfPlazaY(wxCart, wzCart);
      if (wyCart < 3.6 || groundAt.collisionGuard?.pointInObstacle(wxCart, wzCart, 2.0)) continue;
      const cart = new THREE.Group();
      cart.position.set(wxCart, wyCart, wzCart);
      cart.rotation.y = wIdx === 0 ? 0.28 : -0.32;
      staticGroup.add(cart);
      box(cart, [1.46, 0.14, 2.15], [0, 0.62, 0], northMats.ochreTimber);
      for (const sx of [-0.62, 0.62]) {
        box(cart, [0.10, 0.10, 3.35], [sx, 0.56, 0.45], northMats.ochreTimber);
      }
      for (const side of [-0.82, 0.82]) {
        addMesh(cart, new THREE.TorusGeometry(0.54, 0.055, 6, 14), northMats.ochreTimber, [side, 0.58, -0.05], [0, Math.PI * 0.5, 0]);
        addMesh(cart, new THREE.CylinderGeometry(0.11, 0.11, 0.18, 8), northMats.ochreTimber, [side, 0.58, -0.05], [0, 0, Math.PI * 0.5]);
        for (let sp = 0; sp < 4; sp++) {
          addMesh(cart, new THREE.BoxGeometry(0.04, 1.04, 0.045), northMats.rawHullCedar, [side, 0.58, -0.05], [(sp * Math.PI) / 4, 0, 0]);
        }
      }
      box(cart, [1.18, 0.72, 1.12], [0, 1.05, -0.22], northMats.rawHullCedar);
      addMesh(cart, new THREE.CylinderGeometry(0.32, 0.36, 0.86, 8), northMats.bannerHemp, [0, 0.96, 0.62], [0, 0, Math.PI * 0.46]);
      if (typeof window !== 'undefined') {
        cart.traverse(o => { if (o.isMesh) o.userData.noConsolidate = true; });
        loadRealSongCarriagePack().then(cPack => {
          const cEntry = cPack?.['carriage-freight-cart'];
          if (!cEntry?.geometry) return;
          for (const ch of [...cart.children]) ch.visible = false;
          const cMat = createSongCarriagePBRMaterial(cEntry.srcMaterial, {
            isInstanced: false,
            hasTintZone: false,
            wheelCenterY: cEntry.wheelCenterY,
            wheelCenterZ: cEntry.wheelCenterZ,
            wheelRadius: cEntry.wheelRadius,
            wheelMinX: cEntry.wheelMinX,
            carriageKey: 'frontier-wharf-freight',
          });
          const m = new THREE.Mesh(cEntry.geometry.clone(), cMat);
          m.scale.setScalar(0.95);
          m.receiveShadow = true;
          m.userData.noConsolidate = true;
          cart.add(m);
        });
      }
      groundAt.collisionGuard?.registerObstacle({ x: wxCart, z: wzCart, width: 2.2, depth: 3.4, yaw: 0, kind: 'wharf-cart' });

      const porter = buildSongFigure({ role: wIdx === 0 ? 'villager' : 'merchant', carrying: false, hat: wIdx === 0, scale: 0.99, seed: 2890 + wIdx * 23 });
      porter.position.set(wxCart + (wIdx === 0 ? 1.25 : -1.25), wyCart, wzCart + 0.85);
      porter.rotation.y = wIdx === 0 ? -0.8 : 0.8;
      frontierRoot.add(porter);
    }
  }

  yield [0.18, '正在修造山城中段的街坊与酒楼'];
  // 2. 第一台与第二台交界：收分叠涩马面高崖石城台 + 雉堞压顶护栏 + 护坡山石 + 天街大石阶！
  for (let x = cx - 101; x <= cx + 99; x += 9.0) {
    if (Math.abs(x - cx) < 11.5) continue;
    const bayIdx = Math.round((x - cx) / 9);
    const arch = 12.0 * (1 - Math.min(1.2, ((x - cx) / 136) ** 2));
    const rz = -1546 + arch * 0.35;
    const yTop = groundAt(x, rz - 8);
    const yBot = groundAt(x, rz + 8);
    const h = Math.max(4.5, yTop - yBot + 1.6);
    // 下层收分虎皮条石砖墙基 + 上层世界米制条石大砖墙面 + 外侧雉堞垛口射孔压顶
    addBatteredBrickBlock(staticGroup, [9.35, h * 0.92, 3.85], [x, yBot + h * 0.46 - 0.78, rz + 0.16], northMats.cliffAshlar, { batterRatio: 0.84, uvTileMeters: 2.08 });
    box(staticGroup, [9.45, 0.34, 3.48], [x, yTop + 0.06, rz + 0.10], northMats.slatePave);
    // 每隔两跨外凸「马面」扶壁石墩，打破长墙平板感
    if (bayIdx % 2 === 0) {
      addBatteredBrickBlock(staticGroup, [2.75, h * 0.90, 1.42], [x, yBot + h * 0.45 - 0.72, rz + 2.08], northMats.cliffAshlar, { batterRatio: 0.86, uvTileMeters: 2.08 });
      box(staticGroup, [2.95, 0.32, 1.52], [x, yTop + 0.05, rz + 2.08], northMats.slatePave);
    }
    // 崖顶外侧标准雉堞射孔垛口与玄瓦压顶
    {
      const pGrp = new THREE.Group();
      pGrp.position.set(x, 0, rz + 0.10);
      staticGroup.add(pGrp);
      buildSongWallParapets(pGrp, {
        len: 9.25,
        walkTopY: yTop + 0.23,
        topThick: 3.20,
        localOutZ: 1,
        brickMat: northMats.cliffAshlar,
        darkBrickMat: northMats.cliffAshlarDark,
        slabMat: northMats.slatePave,
        roofMat: northMats.slateRoof,
        box,
        withInnerParapet: false,
      });
    }
    if (Math.abs(bayIdx) % 3 === 1) {
      addCraggyCliffBoulders(staticGroup, x, yBot + 0.15, rz + 2.65, {
        count: 3,
        spreadX: 2.2,
        spreadZ: 1.2,
        scale: 1.35,
        mat: northMats.cliffAshlar,
        seed: 680 + bayIdx * 13,
      });
    }
  }
  buildSteppedStoneStairway(cx, -1534, cx, -1564, 6.8);
  buildSteppedStoneStairway(cx - 58, -1535, cx - 58, -1562, 4.2);
  buildSteppedStoneStairway(cx + 58, -1535, cx + 58, -1562, 4.2);

  // 3. 第二台（13.85m）：城心四座 4F~5F「天街飞阁崇楼」+ 四座跨街凌空拱形天桥 + 密集 2F/3F 繁华商肆 + 6 座悬崖吊脚酒楼！
  const midStreet1 = [];
  const midStreet2 = [];
  for (let xOff = -92; xOff <= 92; xOff += 9.2) {
    const arch = 7.5 * (1 - (xOff / 108) * (xOff / 108));
    midStreet1.push([cx + xOff, -1586 + arch]);
    midStreet2.push([cx + xOff, -1622 + arch * 0.7]);
  }
  addPavedRoad(midStreet1, 8.7);
  addPavedRoad(midStreet2, 5.6);
  addPavedRoad([[cx, -1564], [cx - 6, -1652]], 6.4);

  // 城池正中心地标建筑群：四座高耸入云的北宋五层/四层彩楼飞阁，以四道「凌空飞虹拱形天桥」横跨中央天街与百工横街！
  const midGrandTowerCenters = [
    [cx - 14.2, -1597],
    [cx + 10.2, -1597],
    [cx - 16.0, -1630],
    [cx + 7.6, -1630],
  ];
  {
    const baseMidSouthY = Math.max(groundAt(cx - 14.2, -1597), groundAt(cx + 10.2, -1597));
    const baseMidNorthY = Math.max(groundAt(cx - 16.0, -1630), groundAt(cx + 7.6, -1630));

    const towerSW = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx - 14.2,
      y: baseMidSouthY,
      z: -1597,
      yaw: Math.PI * 0.5,
      stories: 5,
      width: 11.0,
      depth: 9.4,
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 201,
    });
    const towerSE = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx + 10.2,
      y: baseMidSouthY,
      z: -1597,
      yaw: -Math.PI * 0.5,
      stories: 5,
      width: 11.0,
      depth: 9.4,
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 202,
    });
    const towerNW = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx - 16.0,
      y: baseMidNorthY,
      z: -1630,
      yaw: Math.PI * 0.5,
      stories: 4,
      width: 10.2,
      depth: 8.8,
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 203,
    });
    const towerNE = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx + 7.6,
      y: baseMidNorthY,
      z: -1630,
      yaw: -Math.PI * 0.5,
      stories: 4,
      width: 10.2,
      depth: 8.8,
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 204,
    });

    // (1) 南跨天街四层高空主飞虹拱形天桥（横跨中央御道，离地 ~11.5m，桥心凌云重檐亭！）
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [cx - 14.2 + 4.4, -1597],
      p1: [cx + 10.2 - 4.4, -1597],
      deckY: Math.min(towerSW.floorY[3], towerSE.floorY[3]),
      archRise: 2.55,
      width: 3.6,
      withPavilion: true,
      tileMat: km.glazedCeladon,
      roof,
      mats,
      colliders,
    });
    // (2) 北跨天街三层拱形天桥
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [cx - 16.0 + 4.3, -1630],
      p1: [cx + 7.6 - 4.3, -1630],
      deckY: Math.min(towerNW.floorY[2], towerNE.floorY[2]),
      archRise: 2.30,
      width: 3.4,
      withPavilion: true,
      tileMat: km.greyTile,
      roof,
      mats,
      colliders,
    });
    // (3) 西翼南北跨百工横街复道拱形天桥
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [cx - 14.8, -1597 - 4.8],
      p1: [cx - 15.6, -1630 + 4.5],
      deckY: Math.min(towerSW.floorY[2], towerNW.floorY[2]),
      archRise: 2.45,
      width: 3.2,
      withPavilion: true,
      tileMat: km.greyTile,
      roof,
      mats,
      colliders,
    });
    // (4) 东翼南北跨百工横街复道拱形天桥
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [cx + 9.6, -1597 - 4.8],
      p1: [cx + 8.0, -1630 + 4.5],
      deckY: Math.min(towerSE.floorY[2], towerNE.floorY[2]),
      archRise: 2.45,
      width: 3.2,
      withPavilion: true,
      tileMat: km.greyTile,
      roof,
      mats,
      colliders,
    });
    groundAt.collisionGuard?.registerObstacle({ x: cx - 14.2, z: -1597, width: 12.0, depth: 10.4, yaw: Math.PI * 0.5, kind: 'grand-tower' });
    groundAt.collisionGuard?.registerObstacle({ x: cx + 10.2, z: -1597, width: 12.0, depth: 10.4, yaw: -Math.PI * 0.5, kind: 'grand-tower' });
    groundAt.collisionGuard?.registerObstacle({ x: cx - 16.0, z: -1630, width: 11.2, depth: 9.8, yaw: Math.PI * 0.5, kind: 'grand-tower' });
    groundAt.collisionGuard?.registerObstacle({ x: cx + 7.6, z: -1630, width: 11.2, depth: 9.8, yaw: -Math.PI * 0.5, kind: 'grand-tower' });
    yunshuoHouses += 4;
  }

  const frontierLandmarks = [];

  // 第二台西街「绛雪琵琶楼」（三层朱漆彩楼青楼，红绡彩幔、丝竹凭栏）与东街「朔方瓦舍勾栏」（演武杂剧勾栏）
  const midPleasureSpec = [cx - 54, -1603];
  const midWasheSpec = [cx + 54, -1603];
  {
    const pleasure = buildSongPleasurePavilion({
      parent: staticGroup,
      x: midPleasureSpec[0],
      z: midPleasureSpec[1],
      yaw: 0,
      scale: 0.86,
      mats,
      groundAt,
      colliders,
      builders: { roof },
    });
    if (pleasure) {
      frontierLandmarks.push(pleasure);
      yunshuoHouses += 3;
    }
    const washe = buildSongWasheTheater({
      parent: staticGroup,
      x: midWasheSpec[0],
      z: midWasheSpec[1],
      yaw: 0,
      scale: 0.86,
      mats,
      groundAt,
      colliders,
      builders: { roof },
    });
    if (washe) {
      frontierLandmarks.push(washe);
      yunshuoHouses += 3;
    }
  }

  const nearMidGrandTower = (wx, wz) =>
    midGrandTowerCenters.some(([tx, tz]) => Math.hypot(wx - tx, wz - tz) < 9.4) ||
    Math.hypot(wx - midPleasureSpec[0], wz - midPleasureSpec[1]) < 14.2 ||
    Math.hypot(wx - midWasheSpec[0], wz - midWasheSpec[1]) < 14.2;

  // 贯通西城「镇西门」（z = -1596）直抵中央天街的青石军州横衢
  addPavedRoad([[cx - 109, -1596], [cx - 72, -1596], [cx - 4, -1596]], 5.6);

  {
    const tier2XOffsets = [-92, -82.4, -72.2, -61.8, -52.0, -41.6, -31.8, -21.5, -12.0, 11.8, 21.6, 31.4, 41.8, 52.2, 62.0, 72.4, 82.2, 91.8];
    for (let k = 0; k < tier2XOffsets.length; k++) {
      const xOff = tier2XOffsets[k];
      const arch = 7.5 * (1 - (xOff / 108) * (xOff / 108));
      const yaw = -xOff * 0.0014;
      const isInner = Math.abs(xOff) < 32;
      const candidates = [
        [cx + xOff, -1576.08 + arch, Math.PI + yaw, 0.96, true, isInner && k % 2 === 0 ? 3 : 0],
        [cx + xOff, -1596.05 + arch, yaw, 0.95, true, 0],
        [cx + xOff, -1613.8 + arch * 0.7, Math.PI + yaw, 0.94, k % 3 !== 1, 0],
        [cx + xOff, -1630.4 + arch * 0.7, yaw, 0.93, k % 2 === 0, 0],
        [cx + xOff, -1644.8 + arch * 0.5, Math.PI + yaw, 0.92, false, 0],
      ];
      for (const [bx, bz, byaw, bsc, bshop, bstories] of candidates) {
        const streetCenterX = THREE.MathUtils.lerp(cx, cx - 6, clamp((-1564 - bz) / 88, 0, 1));
        if (Math.abs(bx - streetCenterX) < 7.8) continue;
        // 留出镇西门横街净空（x < cx, z ≈ -1596）
        if (bx < cx - 6 && Math.abs(bz - (-1596)) < 6.4) continue;
        if (nearMidGrandTower(bx, bz)) continue;
        if (placeNorthernBuilding(bx, bz, byaw, bsc, bshop, bstories)) yunshuoHouses++;
      }
    }
    // 中央天街两侧与东西坊口南北纵列横铺商宅，丰富街巷纵横层次，彻底消除第二台东西城根与中段荒凉空坪！
    for (const [lx, lz, lyaw, lshop] of [
      [cx - 10.2, -1604, Math.PI * 0.5, true], [cx + 6.4, -1604, -Math.PI * 0.5, true],
      [cx - 11.4, -1636, Math.PI * 0.5, true], [cx + 5.2, -1636, -Math.PI * 0.5, true],
      [cx - 96.2, -1572, Math.PI * 0.5, false], [cx - 96.2, -1585, Math.PI * 0.5, false],
      [cx - 96.2, -1608, Math.PI * 0.5, false], [cx - 95.5, -1624, Math.PI * 0.5, false],
      [cx - 95.5, -1640, Math.PI * 0.5, false], [cx - 94.5, -1654, Math.PI * 0.5, false],
      [cx + 94.0, -1572, -Math.PI * 0.5, false], [cx + 94.0, -1586, -Math.PI * 0.5, false],
      [cx + 94.0, -1602, -Math.PI * 0.5, false], [cx + 94.0, -1622, -Math.PI * 0.5, false],
      [cx + 94.0, -1638, -Math.PI * 0.5, false], [cx + 93.2, -1650, -Math.PI * 0.5, false],
    ]) {
      if (!nearMidGrandTower(lx, lz) && placeNorthernBuilding(lx, lz, lyaw, 0.92, lshop, 0)) yunshuoHouses++;
    }
    // 第二台东西翼坐北朝南军州工坊与厢兵马厩营舍（填充 z = -1652 城崖脚与瓦舍/琵琶楼南北侧空档）
    for (const xOff of [-84, -74, -64, -54, -44, -34, -24, 18, 28, 38, 48, 58, 68, 78, 86]) {
      if (placeNorthernBuilding(cx + xOff, -1653.2, 0, 0.90, false, 0)) yunshuoHouses++;
    }
    for (const [gx, gz] of [[cx - 76, -1596], [cx - 36, -1604], [cx + 34, -1604], [cx + 76, -1602]]) {
      if (!nearMidGrandTower(gx, gz) && placeNorthernBuilding(gx, gz, 0, 0.92, true, 2)) yunshuoHouses++;
    }
    addNeighborhoodWellAndTrees(cx - 66, -1603, 21);
    addNeighborhoodWellAndTrees(cx + 66, -1603, 22);
    addNeighborhoodWellAndTrees(cx - 38, -1622, 23);
    addNeighborhoodWellAndTrees(cx + 38, -1622, 24);
    addNeighborhoodWellAndTrees(cx - 84, -1636, 25);
    addNeighborhoodWellAndTrees(cx + 82, -1636, 26);
    addNeighborhoodWellAndTrees(cx - 32, -1574, 27);
    addNeighborhoodWellAndTrees(cx + 32, -1574, 28);
  }

  // 6 座凌空悬挑吊脚大酒楼 + 第二台南缘「临崖观海天街商肆长排与松柏花坛」（彻底填实二台崖前 25m 宽空旷灰石板带！）
  for (const [idx, xOff] of [-36, 28, 72].entries()) {
    const arch = 12.0 * (1 - ((xOff / 136) ** 2));
    if (buildCliffCantileverTavern(cx + xOff, -1553 + arch * 0.35, 0, idx === 1 ? 3 : 2, idx + 1)) {
      yunshuoHouses++;
    }
  }
  for (const [idx, xOff] of [-88, -77, -68, -48, -24, -14, 14, 24, 42, 50, 68, 84].entries()) {
    // 避开三座登台大石阶 (cx, cx-58, cx+58) 及三座悬挑酒楼中心
    if (Math.abs(xOff + 58) < 6.5 || Math.abs(xOff - 58) < 6.5) continue;
    const arch = 10.0 * (1 - Math.min(1.1, (xOff / 120) ** 2));
    const bz = -1561.5 + arch * 0.45;
    if (Math.abs(xOff + 36) < 7.5 || Math.abs(xOff - 28) < 7.5 || Math.abs(xOff - 72) < 7.5) {
      addTerraceGardenPlanter(cx + xOff, bz - 1.5, 200 + idx, 5.2, 3.6);
      continue;
    }
    if (placeNorthernBuilding(cx + xOff, bz, 0, 0.94, true, idx % 3 === 0 ? 2 : 0)) yunshuoHouses++;
  }
  for (const [idx, xOff] of [-82, -66, -46, -26, -15, 16, 36, 48, 66, 82].entries()) {
    const arch = 8.5 * (1 - Math.min(1.1, (xOff / 118) ** 2));
    addTerraceGardenPlanter(cx + xOff, -1570.5 + arch * 0.4, 230 + idx, 4.8, 3.4);
  }
  for (const [idx, czCliff] of [-1580, -1608, -1636].entries()) {
    if (buildCliffCantileverTavern(-2540, czCliff, Math.PI * 0.5, idx === 1 ? 3 : 2, idx + 10)) {
      yunshuoHouses++;
    }
  }

  // 百工山街石雕乌头牌坊与夹杆抱鼓石
  for (const px of [cx - 44, cx + 44]) {
    const pg = groundAt(px, -1582);
    for (const sz of [-2.8, 2.8]) {
      addMesh(staticGroup, new THREE.BoxGeometry(0.46, 5.6, 0.46), northMats.cliffAshlar, [px, pg + 2.8, -1582 + sz]);
      const pz=-1582+sz;
      addMesh(staticGroup, new THREE.BoxGeometry(0.95, 0.75, 0.75), northMats.mountainStone, [px, pg + 0.38, pz]);
      colliders.push({type:'box',tag:'arch-base',min:[px-.475,pg,pz-.375],max:[px+.475,pg+.755,pz+.375]},
        {type:'box',tag:'arch-post',min:[px-.23,pg,pz-.23],max:[px+.23,pg+5.6,pz+.23]});
    }
    box(staticGroup, [0.36, 0.48, 6.2], [px, pg + 4.55, -1582], northMats.vermilion);
    box(staticGroup, [0.42, 0.58, 2.1], [px, pg + 5.10, -1582], km.plaqueFrame);
    roof(staticGroup, 2.5, 7.8, 1.05, [px, pg + 5.7, -1582], mats, northMats.slateRoof);
  }

  // 4. 第二台与第三台交界：收分叠涩马面虎皮石城崖 + 雉堞护栏 + 中央及东西三座云梯大石阶（贯通上下城！）
  for (let x = cx - 99; x <= cx + 98; x += 9.0) {
    if (Math.abs(x - (cx - 6)) < 11.5) continue;
    if (Math.abs(x - (cx - 56)) < 4.6 || Math.abs(x - (cx + 52)) < 4.6) continue;
    const bayIdx = Math.round((x - cx) / 9);
    const arch = 12.0 * (1 - Math.min(1.2, ((x - cx) / 136) ** 2));
    const rz = -1664 + arch * 0.50;
    const yTop = groundAt(x, rz - 8);
    const yBot = groundAt(x, rz + 8);
    const h = Math.max(5.5, yTop - yBot + 1.6);
    addBatteredBrickBlock(staticGroup, [9.35, h * 0.92, 4.05], [x, yBot + h * 0.46 - 0.78, rz + 0.18], northMats.cliffAshlar, { batterRatio: 0.84, uvTileMeters: 2.08 });
    box(staticGroup, [9.45, 0.36, 3.62], [x, yTop + 0.06, rz + 0.12], northMats.slatePave);
    groundAt.collisionGuard?.registerObstacle({x,z:rz+.12,width:9.45,depth:3.62,yaw:0,
      kind:'terrace-wall',blocksRoad:false,ref:{userData:{hasPhysicalWalls:true}}});
    colliders.push({type:'box',tag:'terrace-wall',min:[x-4.725,yBot-.76,rz-1.69],max:[x+4.725,yTop+.24,rz+1.93]});
    if (bayIdx % 2 === 0) {
      addBatteredBrickBlock(staticGroup, [2.85, h * 0.90, 1.48], [x, yBot + h * 0.45 - 0.72, rz + 2.18], northMats.cliffAshlar, { batterRatio: 0.86, uvTileMeters: 2.08 });
      box(staticGroup, [3.05, 0.34, 1.58], [x, yTop + 0.05, rz + 2.18], northMats.slatePave);
    }
    {
      const pGrp = new THREE.Group();
      pGrp.position.set(x, 0, rz + 0.12);
      staticGroup.add(pGrp);
      buildSongWallParapets(pGrp, {
        len: 9.25,
        walkTopY: yTop + 0.24,
        topThick: 3.32,
        localOutZ: 1,
        brickMat: northMats.cliffAshlar,
        darkBrickMat: northMats.cliffAshlarDark,
        slabMat: northMats.slatePave,
        roofMat: northMats.slateRoof,
        box,
        withInnerParapet: false,
      });
    }
    if (Math.abs(bayIdx) % 3 === 0) {
      addCraggyCliffBoulders(staticGroup, x, yBot + 0.15, rz + 2.75, {
        count: 3,
        spreadX: 2.3,
        spreadZ: 1.3,
        scale: 1.42,
        mat: northMats.cliffAshlar,
        seed: 740 + bayIdx * 17,
      });
    }
  }
  buildSteppedStoneStairway(cx - 6, -1650, cx - 6, -1680, 6.8);
  buildSteppedStoneStairway(cx - 56, -1651, cx - 56, -1678, 4.2);
  buildSteppedStoneStairway(cx + 52, -1651, cx + 52, -1678, 4.2);

  yield [0.34, '正在搭建高台上的谯楼与衙署'];
  // 5. 第三台（24.65m）：镇朔谯楼 + 对称晨钟暮鼓楼 + 知州大衙 + 云朔州学文庙 + 官宦书院街坊（零风筝斜线！）
  addPavedRoad([[cx - 86, -1706], [cx + 86, -1706]], 8.7);
  addPavedRoad([[cx - 84, -1754], [cx + 84, -1754]], 5.4);
  addPavedRoad([[cx - 6, -1680], [cx - 6, -1774]], 6.4);

  // 台口中央重檐九脊歇山「镇朔谯楼」（城门畅通，配朱漆檐柱、直棂花窗与牌匾，绝无黄三角山墙！）
  {
    const qx = cx - 6, qz = -1684;
    const qg = groundAt(qx, qz);
    for (const sx of [-7.6, 7.6]) {
      addBatteredBrickBlock(staticGroup, [6.2, 5.4, 8.1], [qx + sx, qg + 2.6, qz], northMats.cliffAshlar, { batterRatio: 0.86, uvTileMeters: 2.08 });
      colliders.push({
        type: 'box',
        min: [qx + sx - 2.9, qg - 0.5, qz - 3.8],
        max: [qx + sx + 2.9, qg + 5.4, qz + 3.8],
      });
      groundAt.collisionGuard?.registerObstacle({
        x: qx + sx,
        z: qz,
        width: 6.4,
        depth: 8.3,
        yaw: 0,
        kind: 'gate-pier',
      });
    }
    addBatteredBrickBlock(staticGroup, [21.4, 1.15, 8.0], [qx, qg + 4.75, qz], northMats.cliffAshlar, { batterRatio: 0.94, uvTileMeters: 2.08 });
    box(staticGroup, [21.6, 0.34, 8.2], [qx, qg + 5.34, qz], northMats.slatePave);
    // 谯楼城台外侧雉堞垛口与内侧宇墙
    {
      const qGrp = new THREE.Group();
      qGrp.position.set(qx, 0, qz);
      staticGroup.add(qGrp);
      buildSongWallParapets(qGrp, {
        len: 21.2,
        walkTopY: qg + 5.51,
        topThick: 7.8,
        localOutZ: 1,
        brickMat: northMats.cliffAshlar,
        darkBrickMat: northMats.cliffAshlarDark,
        slabMat: northMats.slatePave,
        roofMat: northMats.slateRoof,
        box,
      });
    }
    box(staticGroup, [15.4, 3.35, 5.8], [qx, qg + 5.45 + 1.68, qz], mats.wall);
    for (let px = -7.2; px <= 7.2; px += 3.6) {
      for (const pz of [-2.85, 2.85]) {
        addMesh(staticGroup, new THREE.CylinderGeometry(0.15, 0.17, 3.35, 8), northMats.vermilion, [qx + px, qg + 5.45 + 1.68, qz + pz]);
      }
    }
    for (const wxOff of [-5.2, 0, 5.2]) {
      addMullionedWindowOrDoor(staticGroup, {
        width: 2.2,
        height: 1.55,
        pos: [qx + wxOff, qg + 7.12, qz + 2.94],
        isDoor: wxOff === 0,
        bays: 4,
      });
    }
    addMesh(staticGroup, new THREE.BoxGeometry(3.1, 0.66, 0.18), getSongCityLandmarkMaterials().plaqueQingfeng, [qx, qg + 8.32, qz + 3.05]);
    roof(staticGroup, 18.4, 8.4, 1.38, [qx, qg + 8.82, qz], mats, northMats.slateRoof);
    box(staticGroup, [11.2, 2.55, 4.5], [qx, qg + 9.88 + 1.28, qz], northMats.ochreTimber);
    for (const wxOff of [-3.2, 0, 3.2]) {
      addMullionedWindowOrDoor(staticGroup, {
        width: 1.85,
        height: 1.28,
        pos: [qx + wxOff, qg + 11.15, qz + 2.28],
        isDoor: false,
        bays: 3,
      });
    }
    roof(staticGroup, 14.4, 7.2, 2.08, [qx, qg + 12.48, qz], mats, northMats.slateRoof);
  }

  // 东西对称「晨钟楼」与「暮鼓楼」
  if (buildSongBellOrDrumTower({
    parent: staticGroup,
    x: cx + 26,
    z: -1691,
    yaw: 0,
    kind: 'bell',
    mats,
    groundAt,
    colliders,
    builders: { roof },
  })) yunshuoHouses++;

  if (buildSongBellOrDrumTower({
    parent: staticGroup,
    x: cx - 38,
    z: -1691,
    yaw: 0,
    kind: 'drum',
    mats,
    groundAt,
    colliders,
    builders: { roof },
  })) yunshuoHouses++;

  // 上城西翼「云朔知州衙」（三进北宋州衙，严格符合 SONG_METRICS.CIVIC 人机尺度！）
  const yunshuoYamen = buildSongYamenCompound({
    parent: staticGroup,
    x: cx - 46,
    z: -1734,
    yaw: 0,
    scale: 0.96,
    mats,
    groundAt,
    colliders,
    builders: { roof },
  });
  if (yunshuoYamen) yunshuoHouses += 4;

  // 上城东翼「云朔州学文庙」（棂星门 + 半月泮池 + 可步入大成殿与孔子四配）
  const yunshuoWenmiao = buildSongConfucianTemple({
    parent: staticGroup,
    x: cx + 44,
    z: -1734,
    yaw: 0,
    scale: 0.92,
    mats,
    groundAt,
    colliders,
    builders: {
      roof,
      pine: (_grp, wx, wy, wz, sc, m) => pine?.(frontierRoot, wx, wy, wz, sc, m, branches),
    },
  });
  if (yunshuoWenmiao) yunshuoHouses += 4;

  // 上城中央御街双四层「筹边崇楼 / 奎文藏书阁」+ 凌霄跨街拱形天桥 + 环绕官宦宅第与书院街坊！
  {
    const gUpper = Math.max(groundAt(cx - 17.8, -1724), groundAt(cx + 5.8, -1724));
    const upperWestTower = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx - 17.8,
      y: gUpper,
      z: -1724,
      yaw: Math.PI * 0.5,
      stories: 4,
      width: 9.8,
      depth: 8.6,
      stairDirs: ['+z', '-z', '-x'],
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 301,
    });
    const upperEastTower = buildSongGrandTower({
      guard: groundAt.collisionGuard,
      parent: staticGroup,
      x: cx + 5.8,
      y: gUpper,
      z: -1724,
      yaw: -Math.PI * 0.5,
      stories: 4,
      width: 9.8,
      depth: 8.6,
      stairDirs: ['+z', '-z', '-x'],
      style: 'northern',
      roof,
      mats,
      colliders,
      seed: 302,
    });
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [cx - 17.8 + 4.3, -1724],
      p1: [cx + 5.8 - 4.3, -1724],
      deckY: Math.min(upperWestTower.floorY[2], upperEastTower.floorY[2]),
      archRise: 2.30,
      width: 3.3,
      withPavilion: true,
      tileMat: km.glazedCeladon,
      roof,
      mats,
      colliders,
    });
    groundAt.collisionGuard?.registerObstacle({ x: cx - 17.8, z: -1724, width: 10.8, depth: 9.6, yaw: Math.PI * 0.5, kind: 'grand-tower' });
    groundAt.collisionGuard?.registerObstacle({ x: cx + 5.8, z: -1724, width: 10.8, depth: 9.6, yaw: -Math.PI * 0.5, kind: 'grand-tower' });
    yunshuoHouses += 2;
  }

  // 上城东西两翼「镇朔将门世家宅第 / 诗礼大户人家」（严格坐北朝南 yaw=0！三进青砖乌头大门、影壁、抄手游廊、月洞门与后花园）
  for (const [mx, mz, myaw, mseed] of [
    [cx - 74, -1730, 0, 2671],
    [cx + 72, -1730, 0, 2679],
  ]) {
    const manor = buildSongGentryManor({
      parent: staticGroup,
      x: mx,
      z: mz,
      yaw: myaw,
      scale: 0.72,
      style: 'urbanGentry',
      mats,
      groundAt,
      colliders,
      builders: { roof },
      seed: mseed,
    });
    if (manor) {
      frontierLandmarks.push(manor);
      yunshuoHouses += 3;
    }
  }

  // 留足州衙与文庙门前礼仪瞻仰广场（z ∈ [-1716, -1706]），并在东西两翼及后山朔风门内充实官仓、厢房、庭院民居与古松石井！
  addPavedRoad([[cx - 6, -1682], [cx - 5, -1788]], 6.0);
  addPavedRoad([[cx - 90, -1708], [cx + 90, -1708]], 5.2);
  addPavedRoad([[cx + 6, -1660], [cx + 102, -1659]], 5.0);

  const isReservedUpperSpot = (wx, wz) => {
    if (Math.abs(wx - (cx - 5.5)) < 8.4) return true;
    if (Math.hypot(wx - (cx - 17.8), wz - (-1724)) < 9.2) return true;
    if (Math.hypot(wx - (cx + 5.8), wz - (-1724)) < 9.2) return true;
    if (Math.hypot(wx - (cx + 26), wz - (-1691)) < 9.2) return true;
    if (Math.hypot(wx - (cx - 38), wz - (-1691)) < 9.2) return true;
    // 州衙（cx-46, -1734，scale 0.78 -> 25m×33m）与文庙（cx+44, -1734，scale 0.76 -> 26m×33m）精确范围及门前礼仪通道净空
    if (Math.abs(wx - (cx - 46)) < 16.5 && wz >= -1753 && wz <= -1711) return true;
    if (Math.abs(wx - (cx + 44)) < 16.5 && wz >= -1753 && wz <= -1711) return true;
    if (Math.hypot(wx - (cx - 74), wz - (-1730)) < 13.8) return true;
    if (Math.hypot(wx - (cx + 72), wz - (-1730)) < 13.8) return true;
    if (Math.abs(wx - (cx - 6)) < 13.5 && wz > -1692) return true;
    return false;
  };

  {
    const tier3XOffsets = [-91, -82.5, -73.8, -65.0, -56.2, -47.4, -38.5, -29.6, -20.4, 10.5, 19.6, 28.8, 38.0, 47.2, 56.4, 65.5, 74.6, 83.4, 91.0];
    for (let k = 0; k < tier3XOffsets.length; k++) {
      const xOff = tier3XOffsets[k];
      for (const [zRow, ryaw, isShop, st] of [
        [-1691.0, 0, true, k % 3 === 0 ? 2 : 0],
        [-1699.5, 0, true, k % 3 === 0 ? 3 : 0],
        [-1718.5, 0, false, 0],
        [-1736.5, 0, false, 0],
        [-1758.5, 0, false, 0], // 后山官仓厢舍严格坐北朝南 (yaw=0)！
        [-1770.5, 0, false, 0],
      ]) {
        if (isReservedUpperSpot(cx + xOff, zRow)) continue;
        if (placeNorthernBuilding(cx + xOff, zRow, ryaw, 0.91, isShop, st)) yunshuoHouses++;
      }
    }
    // 东西城根与后山常平军仓、厢兵营舍及官宦庭院（全部严格坐北朝南 yaw=0，彻底填实第三台大片空地！）
    for (const [lx, lz, lyaw] of [
      [cx - 91.5, -1706, 0], [cx - 91.5, -1722, 0], [cx - 91.5, -1738, 0], [cx - 91.5, -1754, 0], [cx - 90.0, -1768, 0],
      [cx + 91.2, -1706, 0], [cx + 91.2, -1722, 0], [cx + 91.2, -1738, 0], [cx + 91.2, -1754, 0], [cx + 89.8, -1768, 0],
      [cx - 25.0, -1742, 0], [cx + 18.0, -1742, 0], [cx - 17.5, -1744, 0], [cx + 12.5, -1744, 0],
      [cx - 16.0, -1764, 0], [cx + 6.5, -1764, 0], [cx - 60.0, -1692, 0], [cx + 58.0, -1692, 0],
      [cx - 72.0, -1692, 0], [cx + 70.0, -1692, 0], [cx - 84.0, -1692, 0], [cx + 82.0, -1692, 0],
    ]) {
      if (!isReservedUpperSpot(lx, lz) && placeNorthernBuilding(lx, lz, lyaw, 0.92, false, 0)) yunshuoHouses++;
    }
    // 第三台南缘崖前（z ∈ [-1688, -1670]）增建「军州值房、武库亭廊与松柏碑林花坛」（彻底填实三台前坪 25m 宽裸露灰石带！）
    for (const [idx, xOff] of [-88, -78, -68, -46, -26, 12, 38, 62, 74, 84].entries()) {
      if (Math.abs(xOff + 56) < 6.0 || Math.abs(xOff - 52) < 6.0) continue;
      const arch = 9.0 * (1 - Math.min(1.1, (xOff / 122) ** 2));
      const bz = -1678.5 + arch * 0.45;
      if (!isReservedUpperSpot(cx + xOff, bz) && placeNorthernBuilding(cx + xOff, bz, 0, 0.92, true, idx % 3 === 0 ? 2 : 0)) {
        yunshuoHouses++;
      }
    }
    for (const [px, pz, ps] of [
      [cx - 82, -1694, 301], [cx - 66, -1694, 302], [cx - 24, -1694, 303],
      [cx + 12, -1694, 304], [cx + 42, -1694, 305], [cx + 68, -1694, 306], [cx + 84, -1694, 307],
      [cx - 56, -1712, 308], [cx - 34, -1712, 309], [cx + 32, -1712, 310], [cx + 56, -1712, 311],
    ]) {
      addTerraceGardenPlanter(px, pz, ps, 5.0, 3.6);
    }
    // 东侧飞云深涧两岸点缀天然青岩礁石与崖畔苍松，打破笔直水道岸线生硬感
    for (let zc = -1755; zc <= -1465; zc += 26) {
      for (const [bx, sx] of [[-2530, 1], [-2488, -1]]) {
        const bg = groundAt(bx, zc);
        if (bg > 2.2) {
          addCraggyCliffBoulders(staticGroup, bx, bg - 0.25, zc, {
            count: 3, spreadX: 2.8, spreadZ: 4.2, scale: 1.55, mat: northMats.cliffAshlar, seed: Math.abs(zc) + (sx > 0 ? 17 : 53),
          });
          if (pine && Math.abs(zc) % 52 < 26) {
            pine(frontierRoot, bx - sx * 2.5, groundAt(bx - sx * 2.5, zc + 4) - 0.1, zc + 4, 1.35, mats, branches);
          }
        }
      }
    }
    // 州衙前与文庙前增设对称石狮旗杆照壁松柏小景 + 后山常平粮仓圆廪，令全城步步皆景、绝无大片裸露灰坪！
    for (const [gx, gz] of [[cx - 56, -1766], [cx - 38, -1766], [cx + 36, -1766], [cx + 54, -1766]]) {
      const gy = groundAt(gx, gz);
      if (gy > 18 && !groundAt.collisionGuard?.pointInObstacle(gx, gz, 3.2)) {
        addMesh(staticGroup, new THREE.CylinderGeometry(3.2, 3.4, 3.6, 14), northMats.cliffAshlar, [gx, gy + 1.8, gz]);
        addMesh(staticGroup, new THREE.ConeGeometry(4.1, 1.9, 14), northMats.slateRoof, [gx, gy + 4.5, gz]);
        groundAt.collisionGuard?.registerObstacle({ x: gx, z: gz, width: 7.4, depth: 7.4, yaw: 0, kind: 'granary' });
        yunshuoHouses++;
      }
    }
    addNeighborhoodWellAndTrees(cx - 46, -1711.5, 31);
    addNeighborhoodWellAndTrees(cx + 44, -1711.5, 32);
    addNeighborhoodWellAndTrees(cx - 66, -1752, 33);
    addNeighborhoodWellAndTrees(cx + 64, -1752, 34);
    addNeighborhoodWellAndTrees(cx - 24, -1766, 35);
    addNeighborhoodWellAndTrees(cx + 22, -1766, 36);
    addNeighborhoodWellAndTrees(cx - 80, -1710, 37);
    addNeighborhoodWellAndTrees(cx + 80, -1710, 38);

    // 三级台地坊区自动补密扫描（彻底填满前坊、中坊、后坊大片裸露青石空坪，严格避让御街、城墙、崖阶、礼仪广场与既有楼阁！）
    const wallMinXAt = z => {
      if (z >= -1512) return THREE.MathUtils.lerp(cx - 90, cx - 102, (-1448 - z) / 64) + 7.2;
      if (z >= -1596) return THREE.MathUtils.lerp(cx - 102, cx - 105, (-1512 - z) / 84) + 7.2;
      if (z >= -1688) return THREE.MathUtils.lerp(cx - 105, cx - 102, (-1596 - z) / 92) + 7.2;
      return THREE.MathUtils.lerp(cx - 102, cx - 94, Math.min(1, (-1688 - z) / 90)) + 7.2;
    };
    const wallMaxXAt = z => {
      if (z >= -1508) return THREE.MathUtils.lerp(cx + 90, cx + 98, (-1448 - z) / 60) - 7.2;
      if (z >= -1586) return THREE.MathUtils.lerp(cx + 98, cx + 104, (-1508 - z) / 78) - 7.2;
      if (z >= -1688) return cx + 101.6 - 7.2;
      return THREE.MathUtils.lerp(cx + 102, cx + 94, Math.min(1, (-1688 - z) / 90)) - 7.2;
    };
    const tierRanges = [
      [-1533, -1459, false], // 第一台前坊（海澳市舶坊）
      [-1654, -1564, false], // 第二台中坊（商贾闹市坊）
      [-1770, -1693, true],  // 第三台后坊（官署营坊）
    ];
    let fillIdx = 0;
    for (const [zMin, zMax, isUpper] of tierRanges) {
      for (let pz = zMin; pz <= zMax; pz += 6.6) {
        const shift = ((Math.round(Math.abs(pz)) * 7) % 3) * 0.9;
        const xStart = wallMinXAt(pz) + shift;
        const xEnd = wallMaxXAt(pz);
        for (let px = xStart; px <= xEnd; px += 6.6) {
          // 保留中轴御街及楼阁视野廊道
          if (Math.abs(px - cx) < 12.2) continue;
          // 避让西关镇西门内广场与东崖飞云门内广场
          if (Math.hypot(px - (cx - 100), pz - (-1596)) < 14.5) continue;
          if (Math.hypot(px - (cx + 98), pz - (-1659)) < 14.5) continue;
          // 避让前坊港口正中大牌楼礼仪通道
          if (!isUpper && pz > -1478 && Math.abs(px - cx) < 22) continue;
          if (isUpper && isReservedUpperSpot(px, pz)) continue;
          if (groundAt.collisionGuard?.obbOverlapsRoad(px, pz, 3.1, 2.6, 0, 0.28)) continue;
          if (groundAt.collisionGuard?.obbOverlapsObstacle(px, pz, 2.7, 2.3, 0, 0.14, 'buildingOnly')) continue;
          fillIdx++;
          const st = fillIdx % 4 === 0 ? 2 : 1;
          if (placeNorthernBuilding(px, pz, 0, 0.88, !isUpper && fillIdx % 3 === 0, st)) {
            yunshuoHouses++;
          }
        }
      }
    }
  }

  // 6. 包山合围连续顺坡青石城垣 + 三座雄关城楼（后山「朔风门」、西关「镇西门」、东崖「飞云门」）
  //    使用 createSlopedBatteredWallGeometry 顺坡斜顶无缝接榫 + 水平砌筑砖缝 + 竖直平顶雉堞垛口，彻底消除方块穿插马道与锯齿断阶！
  const mountainWallNodes = [
    [cx - 90, -1448],
    [cx - 102, -1512],
    [cx - 105, -1587], // 西关镇西门北翼
    [cx - 105, -1605], // 西关镇西门南翼
    [cx - 102, -1688],
    [cx - 94, -1778],
    [cx - 18, -1784], // 后山朔风门西翼
    [cx + 8, -1784],  // 后山朔风门东翼
    [cx + 94, -1778],
    [cx + 102, -1688],
    [cx + 102, -1668], // 东崖飞云虹桥门北侧
    [cx + 102, -1650], // 东崖飞云虹桥门南侧
    [cx + 104, -1586],
    [cx + 98, -1508],
    [cx + 90, -1448],
  ];

  const rampartRoutes = [];
  for (let i = 0; i < mountainWallNodes.length - 1; i++) {
    // 跳过三处城门楼通道口（西关镇西门 i===2，后山朔风门 i===6，东崖飞云门 i===10）
    if (i === 2 || i === 6 || i === 10) continue;
    const [ax, az] = mountainWallNodes[i];
    const [bx, bz] = mountainWallNodes[i + 1];
    const segLen = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(8, Math.ceil(segLen / 5.2));
    const yaw = Math.atan2(bx - ax, bz - az);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const segRampartPts = [];

    // 预采样并 3 轮光滑滤波城墙顶线高程（严格保持 >= 地面 + 5.05m，彻底消除生硬折角与跌落断坎！）
    const nodeG = new Float32Array(steps + 1);
    const nodeY = new Float32Array(steps + 1);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = THREE.MathUtils.lerp(ax, bx, t);
      const pz = THREE.MathUtils.lerp(az, bz, t);
      const g = Math.max(3.6, groundAt(px, pz));
      nodeG[s] = g;
      nodeY[s] = g + 5.25;
    }
    for (let pass = 0; pass < 4; pass++) {
      const prev = Float32Array.from(nodeY);
      for (let s = 1; s < steps; s++) {
        const smoothed = prev[s - 1] * 0.28 + prev[s] * 0.44 + prev[s + 1] * 0.28;
        nodeY[s] = Math.max(nodeG[s] + 4.95, smoothed);
      }
    }

    let uAccum = 0;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps;
      const p0x = THREE.MathUtils.lerp(ax, bx, t0), p0z = THREE.MathUtils.lerp(az, bz, t0);
      const p1x = THREE.MathUtils.lerp(ax, bx, t1), p1z = THREE.MathUtils.lerp(az, bz, t1);
      const y0 = nodeY[s];
      const y1 = nodeY[s + 1];
      const mx = (p0x + p1x) * 0.5;
      const my = (y0 + y1) * 0.5;
      const mz = (p0z + p1z) * 0.5;
      const hLen = Math.hypot(p1x - p0x, p1z - p0z);
      const dy = y1 - y0;
      const slopeLen = Math.hypot(hLen, dy) + 0.14;
      const pitch = Math.atan2(-dy, hLen);

      // 计算该段城墙朝向城外一侧的局部 X 符号（局部 +X 世界方向为 (cos(yaw), 0, -sin(yaw))）
      const dotOut = (mx - cx) * cosY + (mz - (-1615)) * (-sinY);
      const outSign = dotOut >= 0 ? 1 : -1;

      const yBot0 = Math.min(nodeG[s], nodeG[s + 1]) - 3.6;
      const yBot1 = yBot0;
      // 1) 连续顺坡梯形收分城墙主体：顶面与马道 100% 共面齐平，零阶梯方盒凸出马道，砖缝严格保持水平！
      const wallGeom = createSlopedBatteredWallGeometry({
        len: hLen + 0.12,
        yBot0,
        yBot1,
        yTop0: y0 - 0.12,
        yTop1: y1 - 0.12,
        bottomThick: 4.15,
        topThick: 3.46,
        uvTileMeters: 2.08,
        uOffset: uAccum,
      });
      addMesh(staticGroup, wallGeom, northMats.cliffAshlar, [mx, 0, mz], [0, yaw, 0]);
      uAccum += hLen;

      // 城墙主体防穿模碰撞盒（沿斜坡细分 3.2m 紧贴砖墙厚度，杜绝斜段膨胀阻街且彻底防止主角穿墙！）
      const colSubs = Math.max(1, Math.ceil(hLen / 3.2));
      const cCos = Math.abs(cosY), cSin = Math.abs(sinY);
      for (let cs = 0; cs < colSubs; cs++) {
        const cu0 = cs / colSubs, cu1 = (cs + 1) / colSubs, cum = (cu0 + cu1) * 0.5;
        const cxm = THREE.MathUtils.lerp(p0x, p1x, cum);
        const czm = THREE.MathUtils.lerp(p0z, p1z, cum);
        const subLen = hLen / colSubs;
        const rx = cCos * 2.05 + cSin * (subLen * 0.5 + 0.18);
        const rz = cSin * 2.05 + cCos * (subLen * 0.5 + 0.18);
        const subTopY = Math.max(THREE.MathUtils.lerp(y0, y1, cu0), THREE.MathUtils.lerp(y0, y1, cu1)) + 0.72;
        colliders.push({
          type: 'box',
          min: [cxm - rx, yBot0, czm - rz],
          max: [cxm + rx, subTopY, czm + rz],
        });
      }

      // 2) 顺坡连续青石马道铺板、外挑石腰线、外侧顺坡胸墙与内侧矮宇墙（无缝连接下一跨！）
      const deckGroup = new THREE.Group();
      deckGroup.position.set(mx, my, mz);
      deckGroup.rotation.order = 'YXZ';
      deckGroup.rotation.set(pitch, yaw, 0);
      staticGroup.add(deckGroup);

      box(deckGroup, [3.58, 0.24, slopeLen], [0, 0.0, 0], northMats.slatePave);
      box(deckGroup, [0.22, 0.16, slopeLen + 0.04], [outSign * 1.80, 0.04, 0], northMats.slatePave);
      // 外侧顺坡胸墙（高度足以承托平顶阶梯雉堞底部深嵌）
      box(deckGroup, [0.46, 0.72, slopeLen], [outSign * 1.50, 0.44, 0], northMats.cliffAshlar);
      // 内侧防坠矮宇墙（女墙）与压顶石条
      box(deckGroup, [0.34, 0.56, slopeLen], [-outSign * 1.54, 0.38, 0], northMats.cliffAshlarDark);
      box(deckGroup, [0.40, 0.08, slopeLen + 0.04], [-outSign * 1.54, 0.69, 0], northMats.slatePave);

      // 3) 遵循真实中国山地城墙形制（如临海府城/明清长城）：外侧雉堞垛口本身严格保持「竖直平顶」并深嵌顺坡胸墙，绝不歪斜悬空！
      const merlonCount = Math.max(2, Math.round(hLen / 2.55));
      const mPitch = hLen / merlonCount;
      const mLen = Math.min(1.52, mPitch * 0.62);
      for (let mIdx = 0; mIdx < merlonCount; mIdx++) {
        const mu = (mIdx + 0.5) / merlonCount;
        const mWx = THREE.MathUtils.lerp(p0x, p1x, mu) + cosY * (outSign * 1.50);
        const mWz = THREE.MathUtils.lerp(p0z, p1z, mu) - sinY * (outSign * 1.50);
        const mLocalY = THREE.MathUtils.lerp(y0, y1, mu);
        const extraSkirt = Math.abs(dy / merlonCount) * 0.55;
        const mH = 0.64 + extraSkirt;
        const mTopY = mLocalY + 1.32;
        addMesh(staticGroup, new THREE.BoxGeometry(0.48, mH, mLen), northMats.cliffAshlar, [mWx, mTopY - mH * 0.5, mWz], [0, yaw, 0]);
        addMesh(staticGroup, new THREE.BoxGeometry(0.50, 0.24, 0.14), wallKitMats.loopholeRecess, [mWx, mTopY - 0.34, mWz], [0, yaw, 0]);
        addMesh(staticGroup, new THREE.BoxGeometry(0.58, 0.10, mLen + 0.10), northMats.slateRoof, [mWx, mTopY + 0.05, mWz], [0, yaw, 0]);
      }

      // 巡逻路线收束在角楼门道外侧（跳过首尾角楼中心格），确保兵丁沿平滑顺坡马道行走绝不悬空或卡入砖块！
      if (s === 1) segRampartPts.push([p0x, y0 + 0.14, p0z]);
      if (s >= 1 && s <= steps - 2) segRampartPts.push([p1x, y1 + 0.14, p1z]);
    }
    if (segLen >= 42 && segRampartPts.length >= 2) {
      rampartRoutes.push({ pts: segRampartPts, squadSize: 2, speed: 0.66, initFrac: (i * 0.23) % 1 });
    }
  }

  // 建造三座北宋雄关城门楼：后山主关「朔风门」(cx-5, -1784)、西营要冲「镇西门」(cx-105, -1596)、东崖悬桥门「飞云门」(cx+102, -1659)
  const lmGateMats = getSongCityLandmarkMaterials();
  function buildMountainFortressGate(gx, gz, totalSpan, alongX, outwardSign, clearHalf = 3.4, stories = 2) {
    const g0 = Math.max(3.8, groundAt(gx, gz));
    const topY = g0 + 5.35;
    const walkTopY = topY + 0.24;
    const g = new THREE.Group();
    g.name = 'yunshuo-fortress-gate';
    g.position.set(gx, 0, gz);
    if (!alongX) g.rotation.y = -Math.PI * 0.5;
    staticGroup.add(g);
    groundAt.addPavedZone?.(gx - 11, gx + 11, gz - 11, gz + 11);

    const localOutZ = alongX ? Math.sign(outwardSign) : -Math.sign(outwardSign);
    const pierW = Math.max(3.8, (totalSpan - clearHalf * 2) * 0.5);
    const gateD = 5.4;
    const botY = g0 - 2.4;

    for (const side of [-1, 1]) {
      const px = side * (clearHalf + pierW * 0.5);
      addBatteredBrickBlock(
        g,
        [pierW + 0.35, topY - botY, gateD],
        [px, (topY + botY) * 0.5, 0],
        northMats.cliffAshlar,
        { batterRatio: 0.86, uvTileMeters: 2.08 },
      );
      if (alongX) {
        colliders.push({ type: 'box', min: [gx + px - pierW * 0.48, botY, gz - 2.6], max: [gx + px + pierW * 0.48, walkTopY, gz + 2.6] });
      } else {
        colliders.push({ type: 'box', min: [gx - 2.6, botY, gz - px - pierW * 0.48], max: [gx + 2.6, walkTopY, gz - px + pierW * 0.48] });
      }
      const leaf = box(g, [clearHalf * 0.86, 3.55, 0.16], [side * (clearHalf - 0.28), g0 + 1.82, -localOutZ * 0.65], northMats.vermilion);
      leaf.rotation.y = side * localOutZ * 1.28;
    }
    // 拱券门额条石与贯通城台
    for (let k = -5; k <= 5; k++) {
      const u = k / 5;
      const ax = u * clearHalf;
      const archY = g0 + 3.15 + (1 - u * u) * 0.95;
      const fillH = Math.max(0.55, topY - archY);
      addBatteredBrickBlock(g, [(clearHalf * 2) / 9.5, fillH, gateD * 0.92], [ax, archY + fillH * 0.5, 0], northMats.cliffAshlar, { batterRatio: 0.94 });
      box(g, [(clearHalf * 2) / 9.0, 0.24, gateD + 0.12], [ax, archY, 0], northMats.slatePave);
    }
    box(g, [totalSpan + 0.5, 0.24, gateD + 0.22], [0, topY + 0.12, 0], northMats.slatePave);
    buildSongWallParapets(g, {
      len: totalSpan + 0.2,
      walkTopY,
      topThick: gateD * 0.92,
      localOutZ,
      brickMat: northMats.cliffAshlar,
      darkBrickMat: northMats.cliffAshlarDark,
      slabMat: northMats.slatePave,
      roofMat: northMats.slateRoof,
      box,
    });
    buildSongRampartTower(g, {
      width: Math.min(13.6, totalSpan * 0.72),
      depth: 4.5,
      yBase: walkTopY,
      stories,
      openDirs: ['-x', '+x'],
      plaqueMat: lmGateMats.plaqueQingfeng,
      plaqueOutZ: localOutZ,
      roofTileMat: northMats.slateRoof,
    });
    // 城门拱顶以上门额与重檐城楼碰撞盒（保留门洞净高 < g0+3.55 可自由穿行！）
    const uHalfW = totalSpan * 0.5;
    const uHalfD = gateD * 0.5;
    if (alongX) {
      colliders.push({ type: 'box', min: [gx - uHalfW, g0 + 3.65, gz - uHalfD], max: [gx + uHalfW, walkTopY + 7.2, gz + uHalfD] });
    } else {
      colliders.push({ type: 'box', min: [gx - uHalfD, g0 + 3.65, gz - uHalfW], max: [gx + uHalfD, walkTopY + 7.2, gz + uHalfW] });
    }
    return walkTopY;
  }
  const shuofengTopY = buildMountainFortressGate(cx - 5, -1784, 26.0, true, -1, 3.8, 2);
  const zhenxiTopY = buildMountainFortressGate(cx - 105, -1596, 18.0, false, -1, 3.2, 2);
  const feiyunTopY = buildMountainFortressGate(cx + 102, -1659, 18.0, false, 1, 2.8, 2);

  // 6 座宋式重檐歇山「城角包山敌楼」（外向两面雉堞垛口 + 内向两面洞开木门直通城墙马道！）
  const yunshuoCornerSentries = [];
  for (const [bx, bz] of [
    [cx - 90, -1448], [cx + 90, -1448],
    [cx - 102, -1512], [cx + 104, -1586],
    [cx - 94, -1778], [cx + 94, -1778],
  ]) {
    const bg = Math.max(3.8, groundAt(bx, bz));
    const walkTopY = bg + 6.62;
    const cGrp = new THREE.Group();
    cGrp.position.set(bx, 0, bz);
    staticGroup.add(cGrp);
    addBatteredBrickBlock(cGrp, [7.8, 6.8, 7.8], [0, bg + 3.0, 0], northMats.cliffAshlar, { batterRatio: 0.86, uvTileMeters: 2.08 });
    colliders.push({ type: 'box', min: [bx - 3.9, bg - 2.4, bz - 3.9], max: [bx + 3.9, walkTopY + 7.4, bz + 3.9] });
    box(cGrp, [7.6, 0.34, 7.6], [0, bg + 6.45, 0], northMats.slatePave);
    const outX = bx < cx ? -1 : 1;
    const outZ = bz < -1615 ? -1 : 1;
    for (const mOff of [-2.1, 0, 2.1]) {
      box(cGrp, [1.32, 0.82, 0.42], [mOff, walkTopY + 0.41, outZ * 3.45], northMats.cliffAshlar);
      box(cGrp, [1.44, 0.10, 0.50], [mOff, walkTopY + 0.87, outZ * 3.45], northMats.slateRoof);
      box(cGrp, [0.42, 0.82, 1.32], [outX * 3.45, walkTopY + 0.41, mOff], northMats.cliffAshlar);
      box(cGrp, [0.50, 0.10, 1.44], [outX * 3.45, walkTopY + 0.87, mOff], northMats.slateRoof);
    }
    const openDirs = [bx < cx ? '+x' : '-x', bz < -1615 ? '+z' : '-z'];
    buildSongRampartTower(cGrp, {
      width: 5.2,
      depth: 5.2,
      yBase: walkTopY,
      stories: 2,
      openDirs,
      roofTileMat: northMats.slateRoof,
    });
    yunshuoCornerSentries.push({ x: bx + outX * 2.8, y: walkTopY + 0.02, z: bz + outZ * 2.8, yaw: Math.atan2(outX, outZ) });
  }

  // 云朔三门城头与六座角楼披甲值守枪兵（22+ 名城头哨兵 + 全线马道巡逻枪兵队！）
  for (const [sIdx, sp] of [
    ...yunshuoCornerSentries,
    { x: cx - 12, y: shuofengTopY + 0.02, z: -1784, yaw: Math.PI },
    { x: cx + 2, y: shuofengTopY + 0.02, z: -1784, yaw: Math.PI },
    { x: cx - 105, y: zhenxiTopY + 0.02, z: -1590, yaw: -Math.PI * 0.5 },
    { x: cx - 105, y: zhenxiTopY + 0.02, z: -1602, yaw: -Math.PI * 0.5 },
    { x: cx + 102, y: feiyunTopY + 0.02, z: -1664, yaw: Math.PI * 0.5 },
    { x: cx + 102, y: feiyunTopY + 0.02, z: -1654, yaw: Math.PI * 0.5 },
  ].entries()) {
    const gFig = buildSongFigure({ role: 'soldier', carrying: false, hat: true, scale: 1.0, seed: 2510 + sIdx * 7 });
    gFig.position.set(sp.x, sp.y, sp.z);
    gFig.rotation.y = sp.yaw;
    frontierRoot.add(gFig);
  }

  // 云朔山城城墙兵丁巡防 + 三级大街衙役与披甲巡兵！
  const yunshuoPatrol = createCityPatrolController({
    parent: frontierRoot,
    groundAt,
    heightAt: walkSurfaceYAt,
    rampartRoutes,
    streetRoutes: [
      { pts: [[cx - 78, -1478], [cx + 78, -1478]], roles: ['soldier', 'soldier'], speed: 0.72, initFrac: 0.15 },
      { pts: [[cx - 98, -1596], [cx - 4, -1596], [cx + 78, -1582]], roles: ['soldier', 'bailiff'], speed: 0.68, initFrac: 0.42 },
      { pts: [[cx - 74, -1708], [cx + 74, -1708]], roles: ['bailiff', 'soldier'], speed: 0.66, initFrac: 0.68 },
      { pts: [[cx, -1455], [cx, -1565], [cx - 6, -1682], [cx - 5, -1776]], roles: ['soldier', 'soldier', 'soldier'], speed: 0.70, initFrac: 0.30 },
    ],
    staticGuards: [
      { x: cx - 10.5, z: -1680, yaw: 0, role: 'soldier' },
      { x: cx - 1.5, z: -1680, yaw: 0, role: 'soldier' },
      { x: cx - 4.5, z: -1444, yaw: 0, role: 'soldier' },
      { x: cx + 4.5, z: -1444, yaw: 0, role: 'soldier' },
      { x: cx - 9.2, z: -1787.2, yaw: Math.PI, role: 'soldier' },
      { x: cx - 0.8, z: -1787.2, yaw: Math.PI, role: 'soldier' },
      { x: cx - 108.2, z: -1592.5, yaw: -Math.PI * 0.5, role: 'soldier' },
      { x: cx - 108.2, z: -1599.5, yaw: -Math.PI * 0.5, role: 'soldier' },
      { x: cx + 98.6, z: -1662.2, yaw: -Math.PI * 0.5, role: 'soldier' },
      { x: cx + 98.6, z: -1655.8, yaw: -Math.PI * 0.5, role: 'soldier' },
    ],
    seedBase: 2400,
  });
  patrols.push(yunshuoPatrol);

  yield [0.49, '正在搭建飞瀑前的虹桥'];
  // 7. 东翼「飞云入海深涧」大瀑布 + 深涧扁舟 + 42.8m「望海孤峰」+ 宋式贯木拱「飞云虹桥」！
  {
    const wfX = -2504;
    const wfPoints = [
      [wfX - 1.2, groundAt(wfX - 1.2, -1802) + 0.22, -1802],
      [wfX - 0.6, groundAt(wfX - 0.6, -1790) + 0.20, -1790],
      [wfX, 34.8, -1776],
      [wfX + 0.5, 24.5, -1763],
      [wfX + 0.3, 12.2, -1750],
      [wfX, 2.8, -1740],
      [wfX, -0.02, -1732],
    ];
    const fjordCascade = createWaterfallCascade({
      points: wfPoints,
      width: 5.2,
      colorTop: 0x7cb0be,
      colorBottom: 0xf4fbf6,
    });
    fjordCascade.mesh.name = 'yunshuo-fjord-waterfall';
    frontierRoot.add(fjordCascade.mesh);
    buildRockyStreamBanks(staticGroup, wfPoints, mats, groundAt, { halfWidth: 2.8, seed: 2641 });
    const fjordSplash = createWaterfallSplash({ x: wfX, y: 0.05, z: -1731, radius: 3.4, seed: 2641 });
    frontierRoot.add(fjordSplash.group);
    frontierWaterfalls.push(fjordCascade, fjordSplash);

    // 飞云入海深涧内游弋/停泊的青篷渔舟
    if (createBoat && boatMaterials) {
      for (const [bx, bz, byaw] of [[-2503, -1686, 0.12], [-2501, -1608, -0.18]]) {
        if (groundAt(bx, bz) < -0.25) {
          const sampan = createBoat(boatMaterials, { canopy: true, action: 'idle' });
          sampan.position.set(bx, 0.25, bz);
          sampan.rotation.y = byaw;
          sampan.scale.setScalar(0.88);
          Object.assign(sampan.userData, { origin: sampan.position.clone(), phase: 0, speed: 0 });
          frontierRoot.add(sampan);
          boats.push(sampan);
        }
      }
    }

    // 跨深涧北宋贯木拱廊亭虹桥 ——「飞云虹桥」（西出飞云门门洞，东端稳落于望海孤峰峰顶迎仙石台并拾级直通八角仙阁，彻底根除桥头悬断岩壁！）
    const peakYForBridge = groundAt(cragX, cragZ);
    const startX = -2535.2, startZ = -1659;
    const endX = cragX - 9.2, endZ = cragZ;
    const startY = groundAt(-2538, -1659) + 0.32;
    const endY = peakYForBridge + 0.52;

    // 西岸出飞云门栈桥承台 + 东岸孤峰深嵌崖体 16m 收分青石巨墩与登阁垂带踏道！
    box(staticGroup, [4.8, 5.8, 5.6], [startX - 1.0, startY - 2.85, startZ], northMats.cliffAshlar);
    box(staticGroup, [5.0, 0.34, 5.8], [startX - 1.0, startY + 0.04, startZ], northMats.slatePave);
    const eastCliffG = groundAt(endX, endZ);
    const eastPierH = Math.max(8.5, endY - eastCliffG + 4.5);
    addBatteredBrickBlock(
      staticGroup,
      [5.4, eastPierH, 6.2],
      [endX + 1.1, endY - eastPierH * 0.5, endZ],
      northMats.cliffAshlar,
      { batterRatio: 0.84, uvTileMeters: 2.08 },
    );
    box(staticGroup, [5.6, 0.36, 6.4], [endX + 1.1, endY + 0.04, endZ], northMats.slatePave);
    const cragStairGrp = new THREE.Group();
    cragStairGrp.name = 'feiyun-crag-summit-stair';
    cragStairGrp.position.set(cragX, 0, cragZ);
    cragStairGrp.rotation.y = -Math.PI * 0.5;
    staticGroup.add(cragStairGrp);
    buildSongSteppedApproach(cragStairGrp, {
      x: 0,
      zStart: 7.4,
      yStart: peakYForBridge + 1.84,
      zEnd: 9.8,
      yEnd: endY + 0.06,
      width: 3.2,
      withSpiritWay: false,
      fixedSpan: true,
    });
    for (const [abX, abY, abZ, dirSign] of [[startX - 1.2, startY, startZ, 1], [endX + 1.2, endY - 5.5, endZ, -1]]) {
      addCraggyCliffBoulders(staticGroup, abX + dirSign * 2.2, abY - 4.8, abZ, {
        count: 5,
        spreadX: 1.8,
        spreadZ: 2.6,
        scale: 1.55,
        mat: northMats.cliffAshlar,
        seed: Math.round(Math.abs(abX)),
      });
    }

    const evalBridgePt = (t) => {
      const sx = THREE.MathUtils.lerp(startX, endX, t);
      const sz = THREE.MathUtils.lerp(startZ, endZ, t);
      const sy = THREE.MathUtils.lerp(startY, endY, Math.pow(t, 0.86)) + Math.sin(t * Math.PI) * 4.2;
      return new THREE.Vector3(sx, sy, sz);
    };
    const brSpan = Math.hypot(endX - startX, endZ - startZ) || 1;
    bridgeDecks.push({
      x0: startX,
      z0: startZ,
      span: brSpan,
      ux: (endX - startX) / brSpan,
      uz: (endZ - startZ) / brSpan,
      halfW: 1.95,
      evalY: t => THREE.MathUtils.lerp(startY, endY, Math.pow(t, 0.86)) + Math.sin(t * Math.PI) * 4.2,
    });
    const evalArchRibPt = (t) => {
      const sx = THREE.MathUtils.lerp(startX + 1.2, endX - 1.2, t);
      const sz = THREE.MathUtils.lerp(startZ, endZ, t);
      const springY = THREE.MathUtils.lerp(startY - 3.6, endY - 3.6, Math.pow(t, 0.86));
      const archRise = Math.pow(Math.sin(t * Math.PI), 0.78) * 7.25;
      return new THREE.Vector3(sx, springY + archRise, sz);
    };

    const spanSteps = 32;
    for (let i = 0; i < spanSteps; i++) {
      const t0 = i / spanSteps;
      const t1 = (i + 1) / spanSteps;
      const p0 = evalBridgePt(t0);
      const p1 = evalBridgePt(t1);
      const pm = p0.clone().add(p1).multiplyScalar(0.5);
      const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
      const hLen = Math.hypot(dx, dz);
      const segLen = Math.hypot(hLen, dy) + 0.10;
      const yaw = Math.atan2(dx, dz);
      const pitch = Math.atan2(-dy, hLen);

      const segGroup = new THREE.Group();
      segGroup.position.copy(pm);
      segGroup.rotation.order = 'YXZ';
      segGroup.rotation.set(pitch, yaw, 0);
      staticGroup.add(segGroup);

      // 顺切线倾斜厚木桥面板 + 两侧深褐压边地栿梁
      box(segGroup, [3.35, 0.24, segLen], [0, 0, 0], northMats.ochreTimber);
      for (const side of [-1, 1]) {
        const rx = side * 1.56;
        box(segGroup, [0.22, 0.28, segLen], [rx, 0.08, 0], km.cypressDark);
        // 宋式镂空寻杖勾栏（望柱 + 寻杖扶手 + 盆唇中槛 + 雕花华板，彻底告别水平红方块锯齿！）
        box(segGroup, [0.12, 0.98, 0.12], [rx, 0.58, 0], northMats.vermilion);
        box(segGroup, [0.17, 0.09, 0.17], [rx, 1.10, 0], km.goldTrim);
        box(segGroup, [0.13, 0.10, segLen + 0.04], [rx, 0.95, 0], northMats.vermilion);
        box(segGroup, [0.09, 0.07, segLen + 0.04], [rx, 0.56, 0], northMats.vermilion);
        box(segGroup, [0.05, 0.22, segLen * 0.80], [rx, 0.28, 0], km.darkWalnut);
      }

      // 桥底双层交织贯木主拱肋与立柱横系梁
      const r0 = evalArchRibPt(t0);
      const r1 = evalArchRibPt(t1);
      for (const zRibOff of [-1.28, -0.45, 0.45, 1.28]) {
        beam(
          staticGroup,
          [r0.x, r0.y, r0.z + zRibOff],
          [r1.x, r1.y, r1.z + zRibOff],
          Math.abs(zRibOff) > 1.0 ? 0.12 : 0.095,
          Math.abs(zRibOff) > 1.0 ? northMats.vermilion : northMats.ochreTimber,
          6,
        );
      }
      if (i % 2 === 1) {
        const rm = r0.clone().add(r1).multiplyScalar(0.5);
        beam(staticGroup, [rm.x, rm.y, rm.z - 1.38], [rm.x, rm.y, rm.z + 1.38], 0.10, km.cypressDark, 6);
        if (pm.y - rm.y > 0.30) {
          for (const zCol of [-1.25, 1.25]) {
            beam(staticGroup, [rm.x, rm.y, rm.z + zCol], [pm.x, pm.y - 0.1, pm.z + zCol], 0.085, northMats.ochreTimber, 6);
          }
        }
      }
    }

    // 两端绝壁斜撑巨木擎梁（自两侧岩壁石窝斜向支顶桥腹，彻底取代突兀悬空单根竖棍！）
    const pWestBrace = evalArchRibPt(0.18);
    const pEastBrace = evalArchRibPt(0.82);
    for (const zOff of [-1.28, 1.28]) {
      beam(staticGroup, [startX + 0.5, startY - 6.8, startZ + zOff], [pWestBrace.x, pWestBrace.y, pWestBrace.z + zOff], 0.16, northMats.ochreTimber, 7);
      beam(staticGroup, [endX - 0.5, endY - 7.4, endZ + zOff], [pEastBrace.x, pEastBrace.y, pEastBrace.z + zOff], 0.16, northMats.ochreTimber, 7);
    }

    // 虹桥拱顶中央四柱九脊歇山「飞云桥亭」
    const crownPt = evalBridgePt(0.5);
    const crownGroup = new THREE.Group();
    crownGroup.position.set(crownPt.x, crownPt.y + 0.12, crownPt.z);
    crownGroup.rotation.y = Math.atan2(endZ - startZ, -(endX - startX));
    staticGroup.add(crownGroup);
    for (const px of [-2.05, 2.05]) {
      for (const pz of [-1.52, 1.52]) {
        addMesh(crownGroup, new THREE.CylinderGeometry(0.13, 0.15, 2.95, 8), northMats.vermilion, [px, 1.48, pz]);
      }
    }
    box(crownGroup, [4.35, 0.24, 3.30], [0, 2.86, 0], km.cypressDark);
    roof(crownGroup, 5.8, 4.8, 1.45, [0, 3.02, 0], mats, northMats.slateRoof);

    // 42.8m「望海孤峰」峰顶八角重檐反宇飞檐「望溟揽胜仙阁」+ 迎客苍松 + 凭栏剑客
    const peakY = groundAt(cragX, cragZ);
    const octRot = Math.PI / 8;
    groundAt.addPavedZone?.(cragX - 13, cragX + 13, cragZ - 13, cragZ + 13);
    addMesh(staticGroup, new THREE.CylinderGeometry(8.8, 9.8, 2.2, 8), northMats.cliffAshlar, [cragX, peakY + 0.5, cragZ], [0, octRot, 0]);
    addMesh(staticGroup, new THREE.CylinderGeometry(8.5, 8.5, 0.34, 8), northMats.slatePave, [cragX, peakY + 1.70, cragZ], [0, octRot, 0]);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + octRot;
      const px = cragX + Math.cos(a) * 5.2;
      const pz = cragZ + Math.sin(a) * 5.2;
      addMesh(staticGroup, new THREE.CylinderGeometry(0.18, 0.21, 7.1, 8), northMats.vermilion, [px, peakY + 1.78 + 3.55, pz]);
      // 台基外缘石望柱护栏（留出西面虹桥入口 k===4）
      if (k !== 3 && k !== 4) {
        const nextA = ((k + 1) / 8) * TAU + octRot;
        const rx0 = cragX + Math.cos(a) * 7.8, rz0 = cragZ + Math.sin(a) * 7.8;
        const rx1 = cragX + Math.cos(nextA) * 7.8, rz1 = cragZ + Math.sin(nextA) * 7.8;
        beam(staticGroup, [rx0, peakY + 2.45, rz0], [rx1, peakY + 2.45, rz1], 0.08, northMats.mountainStone, 6);
        addMesh(staticGroup, new THREE.CylinderGeometry(0.11, 0.12, 0.85, 6), northMats.mountainStone, [rx0, peakY + 2.22, rz0]);
      }
      if (k % 2 === 0) {
        const wa = (k / 8) * TAU;
        addMullionedWindowOrDoor(staticGroup, {
          width: 1.55,
          height: 2.15,
          pos: [cragX + Math.sin(wa) * 4.38, peakY + 3.35, cragZ + Math.cos(wa) * 4.38],
          rotY: wa,
          isDoor: k === 6,
          bays: 3,
        });
      }
    }
    addMesh(staticGroup, new THREE.CylinderGeometry(4.4, 4.6, 3.6, 8), mats.wall, [cragX, peakY + 3.62, cragZ], [0, octRot, 0]);
    const cragRoof1 = createOctagonalCurvedRoofGeometry({ innerR: 3.6, outerR: 7.2, rise: 1.52, cornerLift: 0.36, radialSegs: 6 });
    addMesh(staticGroup, cragRoof1, northMats.slateRoof, [cragX, peakY + 5.42, cragZ]);
    addMesh(staticGroup, new THREE.CylinderGeometry(3.4, 3.6, 2.8, 8), northMats.ochreTimber, [cragX, peakY + 7.55, cragZ], [0, octRot, 0]);
    const cragRoof2 = createOctagonalCurvedRoofGeometry({ innerR: 0.22, outerR: 5.8, rise: 2.45, cornerLift: 0.38, radialSegs: 6 });
    addMesh(staticGroup, cragRoof2, northMats.slateRoof, [cragX, peakY + 8.95, cragZ]);
    addMesh(staticGroup, new THREE.CylinderGeometry(0.12, 0.26, 1.75, 8), km.goldTrim, [cragX, peakY + 12.15, cragZ]);

    pine?.(frontierRoot, cragX + 8.6, groundAt(cragX + 8.6, cragZ - 5.4), cragZ - 5.4, 1.25, mats, branches);
    pine?.(frontierRoot, cragX - 7.8, groundAt(cragX - 7.8, cragZ + 6.8), cragZ + 6.8, 1.12, mats, branches);
    addSongBambooClump(staticGroup, cragX + 6.8, cragZ + 6.4, 2609, mats, groundAt, 0.9);

    const observer = buildSongFigure({ role: 'scholar', carrying: false, hat: false, scale: 1.04, seed: 2611 });
    observer.position.set(cragX, peakY + 1.88, cragZ + 6.8);
    observer.rotation.y = 0;
    frontierRoot.add(observer);
  }

  // 云朔山城商旅挑夫与市民行旅
  addWalkerRoute([[cx - 80, -1478], [cx, -1478], [cx + 80, -1478]], 5, 0.78, 'merchant');
  addWalkerRoute(midStreet1.slice(1, -1), 5, 0.74, 'villager');
  addWalkerRoute([[cx - 72, -1706], [cx - 6, -1706], [cx + 72, -1706]], 3, 0.68, 'scholar');
  addWalkerRoute([[cx, -1442], [cx, -1534], [cx, -1564], [cx - 6, -1650], [cx - 6, -1710]], 3, 0.70, 'villager');

  placedSites.push({
    kind: 'town',
    scrollX: Math.round(worldToScrollX(cx)),
    x: cx,
    z: -1598,
    houses: yunshuoHouses,
  });

  // ============================================================================
  yield [0.59, '正在修造西塞船驿与梯田集'];
  // 二、三座地域风貌鲜明的北境特色市镇（彻底告别雷同布局！）
  // ============================================================================

  // 1) 「西塞船驿镇」 (-8610, -435)：官营造船船台（真实弧形龙骨肋骨木船壳 + 脚手架）+ 西塞烽堠戍楼！
  {
    const tx = -8610, tz = -435;
    let count = 0;
    addWardStonePaving(tx - 48, tx + 48, tz - 18, tz + 18, 11.0);
    addPavedRoad([[tx - 48, tz], [tx + 54, tz]], 5.6);
    addPavedRoad([[tx, tz - 34], [tx, tz + 36]], 4.8);
    for (const xOff of [-46, -38, -30, -22, -13, 13, 22, 30, 38, 46]) {
      if (placeNorthernBuilding(tx + xOff, tz - 9.96, 0, 0.94, true)) count++;
      if (placeNorthernBuilding(tx + xOff, tz + 9.96, Math.PI, 0.94, true)) count++;
    }
    // 西塞烽堠戍楼
    const bg = groundAt(tx - 54, tz);
    if (bg > 2.0) {
      box(staticGroup, [6.6, 3.8, 6.6], [tx - 54, bg + 1.7, tz], northMats.cliffAshlar);
      box(staticGroup, [6.0, 3.8, 6.0], [tx - 54, bg + 5.4, tz], northMats.mountainStone);
      roof(staticGroup, 7.8, 7.8, 1.65, [tx - 54, bg + 8.1, tz], mats, northMats.slateRoof);
      addMesh(staticGroup, new THREE.CylinderGeometry(0.68, 0.55, 0.85, 8), northMats.brazierFire, [tx - 54, bg + 7.9, tz]);
      groundAt.collisionGuard?.registerObstacle({
        x: tx - 54,
        z: tz,
        width: 7.4,
        depth: 7.4,
        yaw: 0,
        kind: 'beacon-tower',
      });
    }
    // 两座临水「官营造船船台滑道」（弧形龙骨 + 14 道弯曲肋骨 + 竹木脚手架 + 造船木匠！）
    for (const [idx, sx] of [tx - 16, tx + 18].entries()) {
      const sz = tz + 30;
      const sg = groundAt(sx, sz);
      if (sg > 1.2) {
        groundAt.addPavedZone?.(sx - 6, sx + 6, sz - 9, sz + 9);
        for (let k = -6.5; k <= 6.5; k += 1.3) {
          box(staticGroup, [4.6, 0.24, 0.34], [sx, sg + 0.16, sz + k], northMats.ochreTimber);
        }
        for (let k = -7.0; k <= 7.0; k += 0.7) {
          const u = k / 7.0;
          const keelY = sg + 0.52 + Math.pow(Math.abs(u), 2.3) * 0.95;
          box(staticGroup, [0.34, 0.38, 0.82], [sx, keelY, sz + k], northMats.rawHullCedar);
        }
        for (let r = -6; r <= 6; r++) {
          const u = r / 6.5;
          const beamHalf = 2.05 * Math.pow(Math.max(0.18, 1 - u * u * 0.82), 0.58);
          const keelY = sg + 0.56 + Math.pow(Math.abs(u), 2.3) * 0.92;
          const gunwaleY = keelY + 1.45 + Math.abs(u) * 0.35;
          for (const side of [-1, 1]) {
            const ribCurve = new THREE.CatmullRomCurve3([
              new THREE.Vector3(sx, keelY, sz + r * 1.05),
              new THREE.Vector3(sx + side * beamHalf * 0.72, keelY + 0.42, sz + r * 1.05),
              new THREE.Vector3(sx + side * beamHalf, gunwaleY, sz + r * 1.05),
            ]);
            addMesh(staticGroup, new THREE.TubeGeometry(ribCurve, 8, 0.065, 6, false), northMats.rawHullCedar, [0, 0, 0]);
          }
        }
        for (const side of [-2.85, 2.85]) {
          for (const pz of [-5.2, 0, 5.2]) {
            addMesh(staticGroup, new THREE.CylinderGeometry(0.06, 0.07, 3.2, 6), northMats.ochreTimber, [sx + side, sg + 1.6, sz + pz]);
          }
          box(staticGroup, [0.68, 0.08, 11.4], [sx + side, sg + 1.85, sz], northMats.rawHullCedar);
        }
        const wright = buildSongFigure({ role: 'villager', carrying: false, hat: false, scale: 1.02, seed: 1501 + idx * 17 });
        wright.position.set(sx + 2.85, sg + 1.89, sz - 1.2);
        wright.rotation.y = -Math.PI * 0.5;
        frontierRoot.add(wright);
      }
    }
    // 西塞船驿镇 · 船商大户庄院（耕读义仓世家宅第）
    for (const [mx, mz, myaw] of [[tx + 25, tz - 24.5, 0], [tx - 25, tz - 24.5, 0], [tx + 28, tz - 26.0, 0]]) {
      const m = buildSongGentryManor({
        parent: staticGroup, x: mx, z: mz, yaw: myaw, scale: 0.68, style: 'townSquire',
        mats, groundAt, colliders, builders: { roof }, seed: 8611,
      });
      if (m) { frontierLandmarks.push(m); count += 3; break; }
    }
    addFrontierKite(tx + 58, tz - 16, 0.45, 1519);
    addWalkerRoute([[tx - 46, tz], [tx + 46, tz]], 3, 0.74, 'merchant');
    addWalkerRoute([[tx - 38, tz], [tx + 38, tz]], 2, 0.68, 'bailiff');
    placedSites.push({ kind: 'town', scrollX: Math.round(worldToScrollX(tx)), x: tx, z: tz, houses: count });
  }

  // 2) 「叠翠梯田集」 (-1120, -1635)：七叠随山势等高线蜿蜒环抱的月牙云阶水镜梯田 + 草泥田埂斜坡 + 水车磨坊！
  let terraceSeedlingInst = null;
  {
    const tx = -1120, tz = -1635;
    let count = 0;
    addWardStonePaving(tx - 44, tx + 44, -1668, -1646, 10.5);
    addWardStonePaving(tx - 42, tx + 42, -1622, -1600, 10.5);
    addPavedRoad([[tx - 46, -1658], [tx + 46, -1658]], 5.0);
    addPavedRoad([[tx - 44, -1610], [tx + 44, -1610]], 4.8);
    buildSteppedStoneStairway(tx, -1614, tx, -1654, 5.2);

    for (const xOff of [-40, -32, -24, -16, -9, 9, 16, 24, 32, 40]) {
      if (placeNorthernBuilding(tx + xOff, -1666, Math.PI, 0.92, true)) count++;
      if (placeNorthernBuilding(tx + xOff, -1602, 0, 0.90, true)) count++;
    }
    for (const xOff of [-36, -26, -16, 16, 26, 36]) {
      if (placeNorthernBuilding(tx + xOff, -1648, 0, 0.90, false)) count++;
    }

    // 连续随山势等高线蜿蜒收尖的八叠月牙云阶水镜梯田（无断缝连续水面 + 错位有机曲线 + 两翼月牙收尖 + 柔缓草泥护坎！）
    const wzContourTier = (dxT, prog, tierIdx = 0) => (
      -1675.2
      - prog
      - 14.2 * Math.pow(dxT / 86, 2)
      + 3.1 * Math.sin(dxT * 0.058 + tierIdx * 0.62)
      + 1.6 * Math.cos(dxT * 0.125 - tierIdx * 0.85)
    );
    const wzContour = (dxT, prog) => wzContourTier(dxT, prog, 2);
    const terraceWaterMat = paddyMaterial ?? northMats.terraceMirror;
    const lipMat = northMats.terraceGrassLip;
    const bankMat = northMats.terraceEarthBank;
    const crossBundMat = bundMat ?? northMats.terraceGrassLip;
    const terraceSeedlings = [];
    const buffaloSpots = [];
    const farmerSpots = [];

    const tierCount = 8;
    const prevBackByStation = [];

    for (let tierIdx = 0; tierIdx < tierCount; tierIdx++) {
      const halfSpan = 76 - tierIdx * 4.8;
      const stations = 44;
      const baseProg = tierIdx * 11.4;
      const baseDepth = 9.4 - tierIdx * 0.22;

      // 整层共享同一水平基准水面（仅随山腰大势在两翼有 ≤0.12m 柔顺微调，彻底消灭同排高低断阶！）
      const centerFrontZ = wzContourTier(0, baseProg + 2.2, tierIdx);
      const centerMidZ = wzContourTier(0, baseProg + 2.2 + baseDepth * 0.5, tierIdx);
      let maxCenterG = Math.max(groundAt(tx, centerFrontZ), groundAt(tx, centerMidZ));
      for (const probeX of [-halfSpan * 0.45, halfSpan * 0.45]) {
        const pmz = wzContourTier(probeX, baseProg + 2.2 + baseDepth * 0.45, tierIdx);
        maxCenterG = Math.max(maxCenterG, groundAt(tx + probeX, pmz) - 0.35);
      }
      const prevWaterY = prevBackByStation.length ? prevBackByStation[0].waterY : 12.2;
      const waterY = Math.max(prevWaterY + 2.05, maxCenterG + 0.28);
      const lipY = waterY + 0.15;

      const rowPts = [];
      for (let s = 0; s <= stations; s++) {
        const u = (s / stations) * 2 - 1; // -1 .. +1
        const dx = u * halfSpan;
        const wx = tx + dx;
        // 月牙收尖包络：中央宽阔饱满，两翼自然收束汇入山坡草甸，绝无生硬方块断头！
        const crescentEnv = Math.pow(Math.max(0, 1 - u * u), 0.58);
        const localDepth = Math.max(1.15, baseDepth * (0.14 + 0.86 * crescentEnv));
        const zFront = wzContourTier(dx, baseProg + 2.3 + (1 - crescentEnv) * 2.2, tierIdx);
        const zBack = zFront - localDepth;
        const zToe = tierIdx === 0
          ? wzContourTier(dx, -3.2, 0)
          : wzContourTier(dx, (tierIdx - 1) * 11.4 + 9.2, tierIdx - 1);
        const yToe = tierIdx === 0
          ? groundAt(wx, zToe) - 0.35
          : prevWaterY - 0.15;
        const gHere = groundAt(wx, (zFront + zBack) * 0.5);
        // 若两翼天然山脊略高于水平面，柔和抬升田面避免穿草
        const localWaterY = Math.max(waterY, gHere + 0.14);
        rowPts.push({ u, dx, wx, zFront, zBack, zToe, yToe, localWaterY, localLipY: localWaterY + 0.15, crescentEnv });
      }
      prevBackByStation[0] = { waterY };

      // 1) 整层一气呵成、无任何断缝的月牙水镜曲面网格
      const wPos = [], wUvs = [], wIdx = [];
      for (let s = 0; s <= stations; s++) {
        const r = rowPts[s];
        wPos.push(r.wx, r.localWaterY, r.zFront - 0.25);
        wPos.push(r.wx, r.localWaterY, r.zBack - 0.35);
        wUvs.push(r.wx * 0.07, (r.zFront - 0.25) * 0.07);
        wUvs.push(r.wx * 0.07, (r.zBack - 0.35) * 0.07);
        if (s < stations) {
          const a = s * 2, b = s * 2 + 1, c0 = (s + 1) * 2, d0 = (s + 1) * 2 + 1;
          wIdx.push(a, c0, b, b, c0, d0);
        }
      }
      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUvs, 2));
      waterGeo.setIndex(wIdx);
      waterGeo.computeVertexNormals();
      const waterMesh = new THREE.Mesh(waterGeo, terraceWaterMat);
      waterMesh.receiveShadow = true;
      frontierRoot.add(waterMesh);

      // 2) 连续弧曲青草泥埂顶唇 + 柔顺斜坡护坎（自田唇斜铺没入下层水面/坡脚，零垂直水泥墙！）
      const lipPts = rowPts.map(r => [r.wx, r.localLipY, r.zFront]);
      ribbon(staticGroup, lipPts, 1.05, lipMat);

      const bPos = [], bIdx = [];
      for (let s = 0; s <= stations; s++) {
        const r = rowPts[s];
        const zMidSlope = THREE.MathUtils.lerp(r.zFront + 0.18, r.zToe, 0.48);
        const yMidSlope = THREE.MathUtils.lerp(r.localLipY - 0.02, r.yToe, 0.42) + 0.16;
        bPos.push(r.wx, r.localLipY - 0.02, r.zFront + 0.18);
        bPos.push(r.wx, yMidSlope, zMidSlope);
        bPos.push(r.wx, r.yToe, r.zToe);
        if (s < stations) {
          const a = s * 3, b = a + 1, c0 = a + 2;
          const d0 = (s + 1) * 3, e0 = d0 + 1, f0 = d0 + 2;
          bIdx.push(a, b, d0, b, e0, d0, b, c0, e0, c0, f0, e0);
        }
      }
      const bankGeo = new THREE.BufferGeometry();
      bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      bankGeo.setIndex(bIdx);
      bankGeo.computeVertexNormals();
      addMesh(staticGroup, bankGeo, bankMat, [0, 0, 0]);

      // 3) 错落交织的窄细弧形分田泥埂（仅以 0.55m 窄草泥埂自然划分大小水田，相邻水面无缝相依！）
      const bundFracs = tierIdx % 2 === 0
        ? [0.18, 0.37, 0.58, 0.80]
        : [0.25, 0.49, 0.72];
      const allBounds = [0.04, ...bundFracs, 0.96];
      for (const bf of bundFracs) {
        const sIdx = Math.round(bf * stations);
        const r = rowPts[sIdx];
        if (!r || r.crescentEnv < 0.25) continue;
        const midXShift = Math.sin(tierIdx * 3.1 + bf * 11) * 1.1;
        ribbon(staticGroup, [
          [r.wx, r.localLipY + 0.02, r.zFront],
          [r.wx + midXShift, r.localLipY + 0.02, (r.zFront + r.zBack) * 0.5],
          [r.wx + midXShift * 0.5, r.localLipY + 0.03, r.zBack],
        ], 0.58, crossBundMat);
      }

      // 4) 在自然划分的月牙田格中穿插嫩绿秧苗与留白水镜（云影天光与青秧相映成趣！）
      for (let pIdx = 0; pIdx < allBounds.length - 1; pIdx++) {
        const sStart = Math.round(allBounds[pIdx] * stations) + 1;
        const sEnd = Math.round(allBounds[pIdx + 1] * stations) - 1;
        const sMid = Math.round((sStart + sEnd) * 0.5);
        const midR = rowPts[sMid];
        if (midR) {
          groundAt.addPaddyPlot?.(midR.wx, (midR.zFront + midR.zBack) * 0.5, 11, 5.5, 0);
        }
        const paddyMode = (tierIdx * 5 + pIdx * 3) % 5;
        if (paddyMode !== 1 && paddyMode !== 4) {
          const isLush = paddyMode === 2;
          const baseHex = isLush ? 0x629b3e : 0x82b84e;
          for (let s = sStart; s <= sEnd; s++) {
            const r = rowPts[s];
            if (!r || r.crescentEnv < 0.22) continue;
            for (const fFrac of [0.24, 0.46, 0.68, 0.86]) {
              const sz = THREE.MathUtils.lerp(r.zFront - 0.7, r.zBack + 0.6, fFrac);
              const jx = r.wx + Math.sin(tierIdx * 13 + s * 3 + fFrac * 19) * 0.36;
              const jz = sz + Math.cos(tierIdx * 11 + s * 7 + fFrac * 17) * 0.25;
              terraceSeedlings.push([
                jx,
                r.localWaterY,
                jz,
                isLush ? 1.14 : 0.96,
                isLush ? 1.24 : 0.96,
                (s + fFrac) * 1.7,
                baseHex,
                ((s + pIdx) % 3 - 1) * 0.025,
              ]);
            }
          }
        } else if (buffaloSpots.length < 3 && (tierIdx === 1 || tierIdx === 3) && pIdx === 2 && midR) {
          buffaloSpots.push([midR.wx, midR.localWaterY, (midR.zFront + midR.zBack) * 0.5]);
        }
        if (farmerSpots.length < 4 && (pIdx === 1 || pIdx === 3) && tierIdx < 4 && (tierIdx + pIdx) % 2 === 0 && midR) {
          farmerSpots.push([midR.wx, midR.localLipY, midR.zFront]);
        }
      }
    }

    terraceSeedlingInst = createRiceSeedlingInstancedMesh(
      frontierRoot,
      terraceSeedlings,
      mats.water?.uniforms?.time ?? null,
    );

    // 贯穿梯田中脊的蜿蜒青石巡田小径
    const terraceTrail = [];
    for (let p = -4; p <= 88; p += 3.2) {
      const dxPath = Math.sin(p * 0.08) * 3.6;
      const wx = tx + dxPath;
      const wz = wzContour(dxPath, p);
      terraceTrail.push([wx, groundAt(wx, wz) + 0.18, wz]);
    }
    ribbon(staticGroup, terraceTrail, 1.65, northMats.courtyardFlagstone);

    // 梯田间趟水耕牛与巡埂农人
    buffaloSpots.forEach(([bx, by, bz], idx) => {
      const buf = buildSongWaterBuffalo({ scale: 0.94, grazing: idx % 2 === 0, seed: 1120 + idx * 19 });
      buf.group.position.set(bx, by - 0.04, bz);
      buf.group.rotation.y = 0.65 - idx * 1.1;
      staticGroup.add(buf.group);
    });
    farmerSpots.forEach(([fx, fy, fz], idx) => {
      const farmer = buildSongFigure({ role: 'farmer', carrying: idx % 2 === 0, hat: true, scale: 0.98, seed: 1180 + idx * 23 });
      farmer.position.set(fx, fy + 0.02, fz);
      farmer.rotation.y = 0.5 + idx * 0.9;
      frontierRoot.add(farmer);
    });

    // 东侧引泉山涧石渠 + 尾水青石深潭 + 多排架支撑木渡槽 + 北宋双联水轮水磨坊（彻底根除旱地空转水车与悬空跷跷板横木！）
    {
      const wx = tx + 47.0;
      const millWaterMat = paddyMaterial ?? new THREE.MeshStandardMaterial({ color: 0x3b7d86, roughness: 0.16, metalness: 0.14 });
      const millFlumeMat = createWaterwheelStreamTSLMaterial({ mode: 'chute', speed: 2.8, flowAxis: 'v', flowSign: -1, repeatAlong: 6.5 });
      const millBasinMat = createWaterwheelStreamTSLMaterial({ mode: 'basin', speed: 2.5, repeatAlong: 2.8 });
      const foamMat = createWaterwheelStreamTSLMaterial({ mode: 'cascade', speed: 3.9, repeatAlong: 3.4 });
      const millChurnMat = createWaterwheelFoamRingTSLMaterial({ isRiverChurn: true });
      groundAt.addPavedZone?.(wx - 7.5, wx + 11.5, -1655, -1610);

      // 1) 山坡引泉青石溪渠（z: -1652 -> -1614）与水车底部下卧青石受水潭
      const streamPts = [];
      for (let s = 0; s <= 12; s++) {
        const sz = THREE.MathUtils.lerp(-1652, -1614, s / 12);
        const sg = groundAt(wx, sz);
        streamPts.push([wx, sg + 0.09, sz]);
      }
      const streamRibbon = ribbon(staticGroup, streamPts, 2.65, millWaterMat, 0, 1);
      streamRibbon.name = 'diecui-millstream-water';
      const startBank=staticGroup.children.length;
      buildRockyStreamBanks(staticGroup, streamPts, mats, groundAt, { halfWidth: 1.55, seed: 1141 });
      // Reserve the stream's exposed rocks before placing groups of visitors.
      for(const rock of staticGroup.children.slice(startBank)){
        const bounds=new THREE.Box3().setFromObject(rock);
        const size=bounds.getSize(new THREE.Vector3()),p=bounds.getCenter(new THREE.Vector3());
        if(size.y<.56||bounds.max.y<groundAt(p.x,p.z)+.23)continue;
        groundAt.collisionGuard?.registerObstacle({x:p.x,z:p.z,width:size.x,depth:size.z,yaw:0,
          kind:'stream-rock',blocksRoad:false,ref:{userData:{hasPhysicalWalls:true}}});
        colliders.push({type:'box',tag:'stream-rock',
          min:[p.x-size.x*.39,bounds.min.y,p.z-size.z*.39],max:[p.x+size.x*.39,bounds.max.y,p.z+size.z*.39]});
      }

      // 2) 多榀双柱斜撑木排架渡槽（z: -1646 -> -1622，每 4.0m 一榀扎实落地的木排架，零悬空横梁！）
      const gNorth = groundAt(wx, -1624);
      const gSouth = groundAt(wx, -1640);
      const flumeSouthY = Math.max(gNorth, gSouth) + 4.35;
      const flumeNorthY = flumeSouthY - 0.55;
      const flumeLen = 23.0;
      const flumeMidZ = -1633.0;
      const flumeMidY = (flumeSouthY + flumeNorthY) * 0.5;
      const flumePitch = Math.atan2(flumeSouthY - flumeNorthY, 22.0);
      const flumeGrp = new THREE.Group();
      flumeGrp.position.set(wx - 0.85, flumeMidY, flumeMidZ);
      flumeGrp.rotation.x = flumePitch;
      staticGroup.add(flumeGrp);
      box(flumeGrp, [0.88, 0.12, flumeLen], [0, 0, 0], northMats.ochreTimber);
      box(flumeGrp, [0.10, 0.36, flumeLen], [-0.40, 0.18, 0], northMats.ochreTimber);
      box(flumeGrp, [0.10, 0.36, flumeLen], [0.40, 0.18, 0], northMats.ochreTimber);
      const flumeFlowMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.68, flumeLen - 0.2, 4, 28), millFlumeMat);
      flumeFlowMesh.rotation.x = -Math.PI * 0.5;
      flumeFlowMesh.position.set(0, 0.16, 0);
      flumeFlowMesh.userData.noConsolidate = true;
      flumeGrp.add(flumeFlowMesh);

      for (const tzBent of [-1644, -1638.5, -1633, -1627.5, -1622]) {
        const u = (-1644 - tzBent) / -22.0;
        const topBentY = THREE.MathUtils.lerp(flumeSouthY, flumeNorthY, clamp((tzBent - (-1644)) / 22.0, 0, 1)) - 0.08;
        const bentG = groundAt(wx - 0.85, tzBent) - 0.35;
        for (const sx of [-0.52, 0.52]) {
          beam(staticGroup, [wx - 0.85 + sx * 1.35, bentG, tzBent], [wx - 0.85 + sx, topBentY, tzBent], 0.095, northMats.ochreTimber, 6);
        }
        beam(staticGroup, [wx - 0.85 - 0.65, topBentY - 0.06, tzBent], [wx - 0.85 + 0.65, topBentY - 0.06, tzBent], 0.085, km.cypressDark, 6);
        beam(staticGroup, [wx - 0.85 - 0.62, bentG + (topBentY - bentG) * 0.52, tzBent], [wx - 0.85 + 0.62, bentG + (topBentY - bentG) * 0.52, tzBent], 0.07, northMats.ochreTimber, 5);
        void u;
      }

      // 3) 双联木轮浸入青石水潭 + 渡槽飞瀑冲轮水帘
      for (const [idx, wz] of [-1625, -1639].entries()) {
        const wg = groundAt(wx, wz);
        // 青石围砌尾水受水池（TSL 动态涟漪活水 + 水轮入水白沫激浪，轮叶下半圈真正浸入碧波之中！）
        box(staticGroup, [3.2, 1.45, 5.6], [wx, wg - 0.48, wz], northMats.cliffAshlar);
        const millPoolMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 4.9, 10, 14), millBasinMat);
        millPoolMesh.rotation.x = -Math.PI * 0.5;
        millPoolMesh.position.set(wx, wg + 0.29, wz);
        frontierRoot.add(millPoolMesh);
        const millChurnMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 3.2), millChurnMat);
        millChurnMesh.rotation.x = -Math.PI * 0.5;
        millChurnMesh.position.set(wx, wg + 0.31, wz);
        frontierRoot.add(millChurnMesh);
        for (const sideX of [-1.42, 1.42]) {
          box(staticGroup, [0.36, 0.42, 5.6], [wx + sideX, wg + 0.28, wz], northMats.slatePave);
        }

        const hubY = wg + 2.05;
        const wheel = new THREE.Group();
        wheel.position.set(wx, hubY, wz);
        frontierRoot.add(wheel);
        for (const rxOff of [-0.42, 0.42]) {
          addMesh(wheel, new THREE.TorusGeometry(2.05, 0.10, 8, 24), northMats.ochreTimber, [rxOff, 0, 0], [0, Math.PI * 0.5, 0]);
        }
        addMesh(wheel, new THREE.CylinderGeometry(0.16, 0.16, 4.2, 8), km.cypressDark, [1.25, 0, 0], [0, 0, Math.PI * 0.5]);
        for (let s = 0; s < 12; s++) {
          const ang = (s / 12) * TAU;
          addMesh(wheel, new THREE.BoxGeometry(0.78, 0.08, 4.0), northMats.ochreTimber, [0, 0, 0], [ang, 0, 0]);
          addMesh(wheel, new THREE.BoxGeometry(0.84, 0.28, 0.07), northMats.rawHullCedar, [0, Math.sin(ang) * 2.0, Math.cos(ang) * 2.0], [-ang, 0, 0]);
        }
        box(staticGroup, [0.46, 2.45, 0.46], [wx - 0.78, wg + 1.15, wz], northMats.cliffAshlar);
        box(staticGroup, [0.46, 2.45, 0.46], [wx + 0.78, wg + 1.15, wz], northMats.cliffAshlar);
        // 渡槽侧口倾泻冲轮动态飞瀑水帘
        const pourTopY = THREE.MathUtils.lerp(flumeSouthY, flumeNorthY, clamp((wz - (-1644)) / 22.0, 0, 1));
        const pourH = Math.max(0.65, pourTopY - (hubY + 1.65));
        addMesh(frontierRoot, new THREE.CylinderGeometry(0.14, 0.28, pourH, 10, 6, true), foamMat, [wx - 0.35, hubY + 1.65 + pourH * 0.5, wz]);
        waterwheels.push(wheel);
        void idx;
      }

      // 4) 紧邻水轮东侧的北宋山乡青石基白墙黛瓦「双轮水磨坊」（传动横轴直入磨坊墙内！）
      const millX = wx + 5.2, millZ = -1632.0;
      const millG = Math.max(groundAt(millX, millZ), groundAt(wx, -1632));
      const millSkirt = Math.max(1.8, millG - Math.min(groundAt(millX + 4, millZ - 6), groundAt(millX + 4, millZ + 6)) + 1.2);
      box(staticGroup, [7.6, millSkirt, 18.2], [millX, millG - millSkirt * 0.5 + 0.32, millZ], northMats.cliffAshlar);
      box(staticGroup, [7.0, 3.35, 17.4], [millX, millG + 0.32 + 1.68, millZ], mats.wall);
      for (const dz of [-5.2, 0, 5.2]) {
        addMullionedWindowOrDoor(staticGroup, {
          width: dz === 0 ? 1.85 : 1.45,
          height: dz === 0 ? 2.25 : 1.28,
          pos: [millX + 3.53, millG + (dz === 0 ? 1.45 : 1.98), millZ + dz],
          rotY: Math.PI * 0.5,
          isDoor: dz === 0,
          bays: 3,
        });
      }
      roof(staticGroup, 8.8, 19.2, 2.05, [millX, millG + 3.68, millZ], mats, northMats.slateRoof);
      groundAt.collisionGuard?.registerObstacle({ x: millX - 1.4, z: millZ, width: 11.8, depth: 20.5, yaw: 0, kind: 'watermill', priority: 2 });
      count += 2;
    }
    // 叠翠梯田集 · 山乡大户义庄（严格坐北朝南 yaw=0！带义仓粮囤与石磨晒场）
    for (const [mx, mz, myaw] of [[tx - 58, -1655, 0], [tx + 56, -1655, 0], [tx - 26, -1678, 0], [tx + 24, -1584, 0]]) {
      const m = buildSongGentryManor({
        parent: staticGroup, x: mx, z: mz, yaw: myaw, scale: 0.68, style: 'townSquire',
        mats, groundAt, colliders, builders: { roof }, seed: 1129,
      });
      if (m) { frontierLandmarks.push(m); count += 3; break; }
    }
    addWalkerRoute([[tx - 40, -1658], [tx + 40, -1658]], 3, 0.70, 'villager');
    addWalkerRoute([[tx - 38, -1610], [tx + 38, -1610]], 2, 0.68, 'bailiff');
    placedSites.push({ kind: 'town', scrollX: Math.round(worldToScrollX(tx)), x: tx, z: tz, houses: count });
  }

  yield [0.72, '正在布置海门望潮镇'];
  // 3) 「海门望潮镇」 (8120, -1585)：10.45m 临海高崖镇街 + 重檐歇山望潮海神阁 + 贴地入海青石渔埠、双木栈桥、晒鱼网架与泊舟！（彻底清除悬空蓝白盐板！）
  {
    const tx = 8120, tz = -1585;
    let count = 0;
    addWardStonePaving(tx - 48, tx + 48, tz - 18, tz + 18, 11.0);
    addPavedRoad([[tx - 50, tz], [tx + 50, tz]], 8.7);
    addPavedRoad([[tx, tz - 28], [tx, tz + 23.0]], 4.8);
    for (const xOff of [-44, -36, -28, -20, -12, 12, 20, 28, 36, 44]) {
      if (placeNorthernBuilding(tx + xOff, tz - 9.98, 0, 0.94, true)) count++;
      if (placeNorthernBuilding(tx + xOff, tz + 9.98, Math.PI, 0.94, true)) count++;
    }

    // 崖端重檐九脊歇山「望潮海神阁」（配青石踏道、朱漆檐柱、直棂槅扇与匾额，绝无黄三角山墙！）
    const cliffZ = tz + 30;
    const cg = groundAt(tx, cliffZ);
    if (cg > 8.0) {
      groundAt.addPavedZone?.(tx - 11, tx + 11, cliffZ - 9, cliffZ + 9);
      const pav = new THREE.Group();
      pav.position.set(tx, cg, cliffZ);
      staticGroup.add(pav);
      groundAt.collisionGuard?.registerObstacle({
        x: tx,
        z: cliffZ,
        width: 12.2,
        depth: 10.4,
        yaw: 0,
        kind: 'sea-pavilion',
        ref: pav,
      });
      box(pav, [11.6, 1.45, 9.2], [0, 0.58, 0], northMats.cliffAshlar);
      box(pav, [11.8, 0.26, 9.4], [0, 1.38, 0], northMats.slatePave);
      buildSongSteppedApproach(pav, {
        width: 3.6,
        zStart: -4.70,
        yStart: 1.45,
        zEnd: -7.60,
        yEnd: 0.02,
        stepMat: northMats.slatePave,
        railMat: northMats.cliffAshlar,
      });
      box(pav, [8.8, 3.35, 6.6], [0, 1.45 + 1.68, 0], mats.wall);
      for (const px of [-4.2, -1.5, 1.5, 4.2]) {
        for (const pz of [-3.2, 3.2]) {
          addMesh(pav, new THREE.CylinderGeometry(0.14, 0.16, 3.35, 8), northMats.vermilion, [px, 1.45 + 1.68, pz]);
        }
      }
      for (const zSide of [-3.34, 3.34]) {
        addMullionedWindowOrDoor(pav, {
          width: 2.2,
          height: 2.15,
          pos: [0, 2.65, zSide],
          rotY: zSide > 0 ? 0 : Math.PI,
          isDoor: true,
          bays: 4,
        });
      }
      addMesh(pav, new THREE.BoxGeometry(2.5, 0.56, 0.16), getSongCityLandmarkMaterials().plaqueQingfeng, [0, 4.35, 3.43]);
      roof(pav, 11.4, 9.2, 1.38, [0, 4.82, 0], mats, northMats.slateRoof);
      box(pav, [6.4, 2.65, 5.0], [0, 5.82 + 1.32, 0], northMats.ochreTimber);
      for (const wxOff of [-1.8, 1.8]) {
        addMullionedWindowOrDoor(pav, {
          width: 1.55,
          height: 1.22,
          pos: [wxOff, 7.12, 2.54],
          isDoor: false,
          bays: 3,
        });
      }
      roof(pav, 9.2, 7.6, 2.12, [0, 8.50, 0], mats, northMats.slateRoof);
    }

    // 动态探测崖下真实水际岸线，令盘山青石阶梯一路贴地直抵滨海青石渔埠！
    let shoreZ = -1468;
    for (let zProbe = -1512; zProbe <= -1405; zProbe += 2) {
      if (groundAt(tx, zProbe) <= 0.92) {
        shoreZ = zProbe;
        break;
      }
    }
    const quayZ = shoreZ - 4.0;
    buildSteppedStoneStairway(tx - 24, tz + 28, tx - 24, quayZ - 2.5, 4.2);
    addPavedRoad([[tx - 38, quayZ - 2.2], [tx + 38, quayZ - 2.2]], 4.2);

    // 贴地深扎海滩的「海门青石渔埠驳岸」（每跨独立采样地形并下探 2.8m 石裙，100% 严丝合缝贴地，绝无悬空！）
    for (let qx = tx - 40; qx <= tx + 40; qx += 8.0) {
      const gq = Math.max(0.85, groundAt(qx, quayZ));
      const quayTop = gq + 0.42;
      box(staticGroup, [8.25, quayTop + 2.4, 4.8], [qx, (quayTop - 2.4) * 0.5, quayZ], northMats.cliffAshlar);
      box(staticGroup, [8.35, 0.28, 5.0], [qx, quayTop + 0.06, quayZ], northMats.slatePave);
      if (Math.abs(qx - (tx - 18)) > 4.2 && Math.abs(qx - (tx + 18)) > 4.2) {
        box(staticGroup, [7.6, 0.42, 0.34], [qx, quayTop + 0.38, quayZ + 2.15], northMats.mountainStone);
      }
    }
    addCraggyCliffBoulders(staticGroup, tx - 48, Math.max(0.4, groundAt(tx - 48, quayZ)), quayZ + 1.5, {
      count: 5, spreadX: 3.4, spreadZ: 2.4, scale: 1.45, mat: northMats.cliffAshlar, seed: 8101,
    });
    addCraggyCliffBoulders(staticGroup, tx + 48, Math.max(0.4, groundAt(tx + 48, quayZ)), quayZ + 1.5, {
      count: 5, spreadX: 3.4, spreadZ: 2.4, scale: 1.45, mat: northMats.cliffAshlar, seed: 8109,
    });

    // 两座伸入深水航道的沧桑木栈渔埠码头 + 系缆乌篷渔舟 + 鱼篓风灯！
    const pierDeckY = 1.48;
    for (const [pIdx, pierX] of [tx - 18, tx + 18].entries()) {
      const zStart = quayZ + 2.4;
      const zEnd = shoreZ + 24.0;
      for (let pz = zStart; pz <= zEnd; pz += 4.2) {
        box(staticGroup, [4.2, 0.24, 4.35], [pierX, pierDeckY, pz], northMats.ochreTimber);
        for (const sx of [-1, 1]) {
          box(staticGroup, [0.18, 0.20, 4.35], [pierX + sx * 1.96, pierDeckY + 0.18, pz], km.cypressDark);
          const poleX = pierX + sx * 1.75;
          const wg = groundAt(poleX, pz);
          const h = Math.max(1.8, pierDeckY - wg + 1.4);
          addMesh(staticGroup, new THREE.CylinderGeometry(0.13, 0.15, h, 7), wfMats.wetMossTimber, [poleX, pierDeckY - h * 0.5 + 0.15, pz]);
          if (wg < -0.12) pilingWaterPoints.push([poleX, 0, pz, 0.14]);
        }
        beam(staticGroup, [pierX - 1.65, pierDeckY - 1.15, pz], [pierX + 1.65, pierDeckY - 0.12, pz], 0.065, wfMats.wetMossTimber, 5);
      }
      addRopeWrappedBollard(staticGroup, pierX - 1.35, pierDeckY - 0.12, pierDeckY + 0.82, zEnd - 0.6, 0.12, mats);
      addSwanNeckDockLantern(staticGroup, pierX + 1.35, pierDeckY + 0.10, zEnd - 0.8, 0, 1, mats, false);
      addWickerFishTrap(staticGroup, pierX - 1.1, pierDeckY + 0.12, zEnd - 3.4, 0.5, 0, 1.05, mats);
      box(staticGroup, [1.05, 0.68, 0.86], [pierX + 1.0, pierDeckY + 0.44, zEnd - 4.2], northMats.rawHullCedar);

      const boatX = pierX + (pIdx === 0 ? -4.4 : 4.4);
      const boatZ = zEnd - 4.5;
      if (createBoat && boatMaterials && groundAt(boatX, boatZ) < -0.22) {
        const sampan = createBoat(boatMaterials, { canopy: true, sail: pIdx === 1, action: 'idle' });
        sampan.position.set(boatX, 0.24, boatZ);
        sampan.rotation.y = pIdx === 0 ? 0.12 : -0.16;
        Object.assign(sampan.userData, { origin: sampan.position.clone(), phase: pIdx * 1.7, speed: 0 });
        frontierRoot.add(sampan);
        boats.push(sampan);
      }
    }

    // 埠后沙汀贴地布置「竹架晾网晒鱼排」、渔家木桶竹篓与补网渔民（浓厚北宋海隅渔港风情！）
    for (const [rIdx, rx] of [tx - 32, tx - 6, tx + 8, tx + 32].entries()) {
      const rz = quayZ - 6.8;
      const rg = groundAt(rx, rz);
      if (rg < 0.85 || rg > 5.5) continue;
      // 人字竹木晒网晒鱼架
      for (const sideX of [-2.4, 2.4]) {
        const pg = groundAt(rx + sideX, rz);
        beam(staticGroup, [rx + sideX, pg - 0.25, rz - 0.85], [rx + sideX, pg + 2.15, rz], 0.065, northMats.rawHullCedar, 6);
        beam(staticGroup, [rx + sideX, pg - 0.25, rz + 0.85], [rx + sideX, pg + 2.15, rz], 0.065, northMats.rawHullCedar, 6);
      }
      const gMid = Math.max(groundAt(rx - 2.4, rz), groundAt(rx + 2.4, rz));
      beam(staticGroup, [rx - 2.6, gMid + 2.08, rz], [rx + 2.6, gMid + 2.08, rz], 0.06, northMats.ochreTimber, 6);
      beam(staticGroup, [rx - 2.5, gMid + 1.32, rz + 0.35], [rx + 2.5, gMid + 1.32, rz + 0.35], 0.045, northMats.rawHullCedar, 5);
      // 垂挂渔网/海带帘与渔获竹篓
      addMesh(
        staticGroup,
        new THREE.PlaneGeometry(4.4, 1.25),
        rIdx % 2 === 0 ? northMats.bannerHemp : northMats.bannerSlate,
        [rx, gMid + 1.42, rz],
        [0.08, 0, 0],
      );
      addWickerFishTrap(staticGroup, rx + 1.6, rg, rz + 1.4, 0.8, 0, 1.0, mats);
    }

    for (const [fx, fz, fyaw] of [[tx - 18, quayZ - 1.2, 0.4], [tx + 6, quayZ - 5.4, -0.7], [tx + 22, quayZ - 1.4, 1.1]]) {
      const fg = groundAt(fx, fz);
      if (fg > 0.85 && fg < 5.5) {
        const fisher = buildSongFigure({ role: 'fisherman', hat: true, carrying: true, scale: 1.0, seed: Math.round(fx + Math.abs(fz)) });
        fisher.position.set(fx, fg + 0.05, fz);
        fisher.rotation.y = fyaw;
        frontierRoot.add(fisher);
      }
    }

    // 海崖西侧草甸放纸鸢游人
    addFrontierKite(tx - 62, tz - 12, -0.35, 1631);
    addFrontierKite(tx + 62, tz - 10, 0.42, 1647);

    // 海门望潮镇 · 海商缙绅大宅（三进院落、照壁、月洞门与荷池假山）
    for (const [mx, mz, myaw] of [[tx + 25, tz - 25.5, 0], [tx - 25, tz - 25.5, 0], [tx + 28, tz - 27.0, 0]]) {
      const m = buildSongGentryManor({
        parent: staticGroup, x: mx, z: mz, yaw: myaw, scale: 0.68, style: 'townSquire',
        mats, groundAt, colliders, builders: { roof }, seed: 8123,
      });
      if (m) { frontierLandmarks.push(m); count += 3; break; }
    }
    addWalkerRoute([[tx - 44, tz], [tx + 44, tz]], 3, 0.74, 'merchant');
    addWalkerRoute([[tx - 36, tz], [tx + 36, tz]], 2, 0.68, 'bailiff');
    placedSites.push({ kind: 'town', scrollX: Math.round(worldToScrollX(tx)), x: tx, z: tz, houses: count });
  }

  yield [0.82, '正在整理山城的楼阁与栈道'];
  consolidate(staticGroup);

  let frontierTime = 0;
  function update(dt) {
    if (!(dt > 0)) return;
    frontierTime += dt;

    for (const p of patrols) p.update(dt);

    for (const w of walkers) {
      const cycle = w.totalLen * 2;
      w.progress = (w.progress + dt * w.speed) % cycle;
      w.walkDist += dt * w.speed;
      const forward = w.progress <= w.totalLen;
      const d = forward ? w.progress : (cycle - w.progress);
      let seg = w.segs[0];
      for (const s of w.segs) {
        if (d >= s.start && d <= s.start + s.len) { seg = s; break; }
      }
      const t = seg.len > 0 ? clamp((d - seg.start) / seg.len, 0, 1) : 0;
      const px = THREE.MathUtils.lerp(seg.a[0], seg.b[0], t);
      const pz = THREE.MathUtils.lerp(seg.a[1], seg.b[1], t);
      const dir = forward ? 1 : -1;
      w.group.position.set(px, walkSurfaceYAt(px, pz) + 0.025, pz);
      w.group.rotation.y = Math.atan2((seg.b[0] - seg.a[0]) * dir, (seg.b[1] - seg.a[1]) * dir);
      const stride = Math.sin(w.walkDist * 2.45) * 0.25;
      if (w.legs) { w.legs[0].rotation.x = stride; w.legs[1].rotation.x = -stride; }
      if (w.arms) { w.arms[0].rotation.x = -stride * 0.5; w.arms[1].rotation.x = stride * 0.5; }
    }

    for (const wheel of waterwheels) {
      wheel.rotation.x += dt * 0.85;
    }
    for (const rotor of brineWindmills) {
      rotor.rotation.z += dt * 0.72;
    }

    for (const k of kites) {
      const swayX = Math.sin(frontierTime * 1.15 + k.phase) * 1.15;
      const bobY = Math.cos(frontierTime * 0.88 + k.phase) * 0.72;
      const kx = k.anchor[0] + Math.cos(k.yaw) * swayX;
      const ky = k.anchor[1] + bobY;
      const kz = k.anchor[2] - Math.sin(k.yaw) * swayX;
      k.kite.position.set(kx, ky, kz);
      const arr = k.lineGeom.attributes.position.array;
      arr[3] = (k.hand[0] + kx) * 0.5;
      arr[4] = (k.hand[1] + ky) * 0.5 - 1.25;
      arr[5] = (k.hand[2] + kz) * 0.5;
      arr[6] = kx;
      arr[7] = ky;
      arr[8] = kz;
      k.lineGeom.attributes.position.needsUpdate = true;
    }
  }
  update(0.0001);

  return {
    root: frontierRoot,
    staticGroup,
    walkSurfaceYAt,
    bridgeDeckYAt: walkSurfaceYAt,
    yunshuoHouses,
    placedSites,
    landmarks: frontierLandmarks,
    yamen: yunshuoYamen,
    confucianTemple: yunshuoWenmiao,
    waterfalls: frontierWaterfalls,
    patrols,
    dynamicExclusions: [
      ...walkers.map(w => w.group),
      ...patrols.map(p => p.group),
      ...waterwheels,
      ...brineWindmills,
      ...kites.map(k => k.kite),
      ...(terraceSeedlingInst ? [terraceSeedlingInst] : []),
      ...frontierWaterfalls.flatMap(wf => [wf.mesh, wf.veilMesh, wf.group]).filter(Boolean),
    ],
    update,
  };
}
