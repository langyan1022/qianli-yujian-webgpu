import * as THREE from 'three/webgpu';
import { streetHorizon } from './world/street-horizon.js';
import { finishBuild } from './world/build-sections.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bridgeCells, quayFooting, stoneSpan, timberSpan } from './world/canal-floor.js';
import { registerParapets } from './world/settlement-footing.js';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
import {
  addSongBambooClump,
  evalJinxiLongCanalX,
  evalJinxiLongCanalHalfW,
  evalJinxiCrossCanalZ,
  evalJinxiCrossCanalHalfW,
  evalJinxiWestMoatX,
  evalJinxiEastMoatX,
  evalJinxiSouthMoatZ,
  evalJinxiCentralBasinR,
  evalJinxiInnerLakePt,
  JINXI_INNER_LAKE_CENTER,
  isPointInJinxiWater,
} from './plains-and-basins.js';
import {
  getWaterfrontPropMaterials,
  addAshlarRevetmentBlock,
  addRopeWrappedBollard,
  addSwanNeckDockLantern,
  addCatenaryRope,
  populateOrganicLotusDrifts,
} from './waterfront-kit.js';
import {
  buildSongMultiStoryShop,
  buildSongBellOrDrumTower,
  buildSongConfucianTemple,
  buildSongYamenCompound,
  buildSongPleasurePavilion,
  buildSongWasheTheater,
  buildSongGentryManor,
  buildUrbanAristocratMansion,
  buildPrefecturalSubCitadelYamen,
  getSongCityLandmarkMaterials,
  createCityPatrolController,
} from './song-city-landmarks.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addDougongBracketRow,
  addCraggyCliffBoulders,
  buildSongGrandTower,
  buildSongArchedSkybridge,
} from './song-architecture-kit.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
  buildSongWallParapets,
  buildSongRampartTower,
} from './song-city-wall-kit.js';
import {jinxiLinks,posternHalf} from './world/jinxi-links.js';
import {addJinxiGates} from './world/jinxi-gates.js';
import {panmenVault} from './world/panmen.js';
import {jinxiQuays,quayHeight} from './world/jinxi-quays.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 据《宋会要辑稿·方域门》《元丰九域志》及南宋《平江图》望州/府城规制扩建：
// 锦溪州城东西阔 464m、南北深 388m（城垣面积 180,032㎡，逾清溪县城 5.38 倍；周长 1,704m，城高二丈七尺五寸即 8.40m）
// 内辟五纵五横通航水巷、知州牙城子城、二十座水陆城门与五十余座江南古桥
export const WATER_CITY_SPEC = Object.freeze({
  id: 'jinxi-water-city',
  name: '锦溪州城',
  rank: 'prefecture',
  cx: 4360,
  cz: 1010,
  westX: 4128,
  eastX: 4592,
  northZ: 816,
  southZ: 1204,
  wallHeight: 8.40,
  longCanalsX: [4192, 4296, 4360, 4424, 4528],
  crossCanalsZ: [884, 954, 1010, 1066, 1136],
});

// ============================================================================
// 真实流线弧形木壳「江南乌篷摇橹船」（杜绝方块船壳：连续龙骨舭部放样 + 拱形黑漆竹篾乌篷 + 船尾摇橹）
// ============================================================================
let cachedWupengHullGeom = null;
function getWupengHullGeometry() {
  if (cachedWupengHullGeom) return cachedWupengHullGeom;
  const L = 7.4, B = 1.62, D = 0.56;
  const stations = 22, rings = 7;
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i <= stations; i++) {
    const u = (i / stations) * 2 - 1; // -1 船尾 -> +1 船首
    const z = u * L * 0.5;
    const absU = Math.abs(u);
    const beam = B * 0.5 * Math.pow(Math.max(0.06, 1 - Math.pow(absU, 1.85) * 0.92), 0.62);
    const rocker = D * Math.pow(absU, 2.35) * 0.92;
    const sheer = 0.28 + Math.pow(Math.max(0, u), 2.1) * 0.34 + Math.pow(Math.max(0, -u), 2.0) * 0.40;
    const keelY = -D + rocker;

    for (let j = 0; j <= rings; j++) {
      const v = j / rings;
      const side = v < 0.5 ? -1 : 1;
      const t = Math.abs(v - 0.5) * 2;
      let x, y;
      if (t < 0.36) {
        const k = t / 0.36;
        x = side * beam * 0.64 * k;
        y = keelY + 0.05 * k * k;
      } else {
        const k = (t - 0.36) / 0.64;
        x = side * beam * (0.64 + 0.36 * Math.sin(k * Math.PI * 0.5));
        y = THREE.MathUtils.lerp(keelY + 0.05, sheer, Math.pow(k, 0.88));
      }
      positions.push(x, y, z);
      uvs.push(v * 2, (u + 1) * 1.8);
    }
  }
  const stride = rings + 1;
  for (let i = 0; i < stations; i++) {
    for (let j = 0; j < rings; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  cachedWupengHullGeom = geom;
  return geom;
}

let cachedWupengMats = null;
function getWupengMaterials(mats) {
  if (cachedWupengMats) return cachedWupengMats;
  cachedWupengMats = {
    hullMat: new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.72, side: THREE.DoubleSide }),
    darkMat: new THREE.MeshStandardMaterial({ color: 0x262826, roughness: 0.86, side: THREE.DoubleSide }),
    bambooTrim: new THREE.MeshStandardMaterial({ color: 0x9c7b48, roughness: 0.76 }),
    deckWood: new THREE.MeshStandardMaterial({ color: 0x825a38, roughness: 0.80 }),
    lanternMat: mats?.windowLit ?? new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0xd88228,
      emissiveIntensity: 0.68,
    }),
  };
  return cachedWupengMats;
}

let cachedWupengGeoms = null;
function getWupengStaticGeometries() {
  if (cachedWupengGeoms) return cachedWupengGeoms;
  const deckGeom = new THREE.BoxGeometry(1.18, 0.07, 5.4);
  deckGeom.translate(0, 0.10, 0);

  const canopyGeom = new THREE.CylinderGeometry(0.68, 0.72, 3.05, 14, 1, true, -Math.PI * 0.5, Math.PI);
  canopyGeom.rotateZ(Math.PI * 0.5);
  canopyGeom.rotateY(Math.PI * 0.5);
  canopyGeom.translate(0, 0.30, 0.05);

  const bambooParts = [];
  for (const rz of [-1.42, -0.45, 0.52, 1.48]) {
    const rib = new THREE.TorusGeometry(0.71, 0.025, 6, 14, Math.PI).toNonIndexed();
    rib.translate(0, 0.30, rz);
    bambooParts.push(rib);
  }
  const pole = new THREE.CylinderGeometry(0.022, 0.028, 1.05, 6).toNonIndexed();
  pole.rotateX(0.28);
  pole.translate(0, 0.68, 2.85);
  bambooParts.push(pole);
  const bambooGeom = mergeGeometries(bambooParts, false);

  const lanternGeom = new THREE.SphereGeometry(0.13, 8, 8);
  lanternGeom.scale(1, 1.28, 1);
  lanternGeom.translate(0, 1.08, 3.04);

  const oarGeom = new THREE.BoxGeometry(0.09, 0.05, 2.55);
  oarGeom.rotateX(-0.22);
  oarGeom.translate(0, -0.22, -1.05);

  cachedWupengGeoms = { deckGeom, canopyGeom, bambooGeom, lanternGeom, oarGeom };
  return cachedWupengGeoms;
}

export function buildJiangnanWupengBoat({ mats, seed = 1, hasPassenger = true }) {
  const g = new THREE.Group();
  g.name = 'jiangnan-wupeng-boat';
  const { hullMat, darkMat, bambooTrim, deckWood, lanternMat } = getWupengMaterials(mats);
  const { deckGeom, canopyGeom, bambooGeom, lanternGeom, oarGeom } = getWupengStaticGeometries();

  const hull = new THREE.Mesh(getWupengHullGeometry(), hullMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  g.add(hull);

  // 舱底木甲板与标志性江南「黑漆拱形乌篷」+ 竹蔑压肋 + 船头弯杆暖黄纸灯笼
  g.add(new THREE.Mesh(deckGeom, deckWood));
  const canopy = new THREE.Mesh(canopyGeom, darkMat);
  canopy.castShadow = true;
  g.add(canopy);
  g.add(new THREE.Mesh(bambooGeom, bambooTrim));
  g.add(new THREE.Mesh(lanternGeom, lanternMat));

  // 船尾摇橹枢轴与长木橹（供动画摇摆）
  const scullPivot = new THREE.Group();
  scullPivot.position.set(0.24, 0.42, -2.95);
  scullPivot.add(new THREE.Mesh(oarGeom, bambooTrim));
  g.add(scullPivot);
  g.userData.scullPivot = scullPivot;
  g.userData.hullLofted = true;
  g.userData.skipConsolidate = true;
  g.userData.speed = 0;
  g.userData.phase = seed * 0.73;
  g.userData.baseWaterY = 0.03;

  // 船尾戴笠摇橹船夫 + 篷前赏景雅士
  const boatman = buildSongFigure({ role: 'fisherman', carrying: false, hat: true, scale: 0.94, seed: 3100 + seed });
  boatman.position.set(-0.12, 0.14, -2.35);
  boatman.rotation.y = 0;
  g.add(boatman);

  g.userData.animate = (time) => {
    const ph = g.userData.phase ?? 0;
    const sweep = Math.sin(time * 2.1 + ph);
    scullPivot.rotation.y = sweep * 0.24;
    scullPivot.rotation.z = Math.cos(time * 2.1 + ph) * 0.12;
    boatman.rotation.z = sweep * 0.05;
  };

  if (hasPassenger) {
    const guest = buildSongFigure({
      role: seed % 2 === 0 ? 'scholar' : 'merchant',
      carrying: false,
      hat: false,
      scale: 0.90,
      seed: 3300 + seed,
    });
    guest.position.set(0, 0.14, 1.88);
    guest.rotation.y = 0.15;
    g.add(guest);
  }

  return g;
}

// ============================================================================
// 主构建器：江南平江式双棋盘水陆大城 —— 「锦溪水城」
// ============================================================================
export function createSongWaterCity(options) {
  return finishBuild(waterCitySteps(options));
}

export function* waterCitySteps({
  root: worldRoot,
  mats,
  groundAt,
  colliders,
  buildings,
  roads,
  boats,
  branches = [],
  pilingWaterPoints = [],
  treasureShipBuilders = null,
  builders: { house, ribbon, box, roof, pine, consolidate },
}) {
  const cityRoot = new THREE.Group();
  cityRoot.name = 'song-jinxi-water-city';
  worldRoot.add(cityRoot);

  const staticGroup = new THREE.Group();
  staticGroup.name = 'jinxi-water-city-static';
  cityRoot.add(staticGroup);

  const wfMats = getWaterfrontPropMaterials(mats);
  const wallKitMats = getSongCityWallMaterials();
  const lmSignMats = getSongCityLandmarkMaterials();
  const { cx, cz, westX, eastX, northZ, southZ, longCanalsX, crossCanalsZ } = WATER_CITY_SPEC;

  // 江南粉墙黛瓦与州府顺丁青砖材质（城砖配备真实世界米制砖缝纹理与凹凸贴图！）
  const archTex = getSongArchTextures();
  const jnMats = {
    whitePlaster: new THREE.MeshStandardMaterial({ color: 0xebe6da, roughness: 0.86, map: archTex.plasterMap, bumpMap: archTex.plasterMap, bumpScale: 0.02 }),
    blackTile: new THREE.MeshStandardMaterial({ color: 0x2c3439, roughness: 0.78, map: archTex.tileMap, bumpMap: archTex.tileBump, bumpScale: 0.036 }),
    graniteQuay: wfMats.ashlarRevetment,
    bluestonePave: wallKitMats.jiangnanBluestonePave,
    bridgeStone: wfMats.graniteCoping,
    paleGranite: wfMats.carvedBaluster,
    archVaultStone: new THREE.MeshStandardMaterial({ color: 0x67726f, roughness: 0.88, map: archTex.ashlarMap, bumpMap: archTex.ashlarBump, bumpScale: 0.03 }),
    oiledTeak: new THREE.MeshStandardMaterial({ color: 0x765335, roughness: 0.76, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.022 }),
    cityBrick: wallKitMats.prefectBrick,
    cityBrickDark: wallKitMats.prefectBrickDark,
    cedarWood: new THREE.MeshStandardMaterial({ color: 0x5f422a, roughness: 0.78, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.022 }),
    vermilionWood: new THREE.MeshStandardMaterial({ color: 0x8b3126, roughness: 0.72, map: archTex.woodGrainMap, bumpMap: archTex.woodGrainBump, bumpScale: 0.016 }),
    portcullisIron: new THREE.MeshStandardMaterial({ color: 0x2e3234, roughness: 0.56, metalness: 0.55 }),
    goldPlaque: new THREE.MeshStandardMaterial({ color: 0xd0a243, roughness: 0.44, metalness: 0.38 }),
    silkCyan: new THREE.MeshStandardMaterial({ color: 0x3b6d72, roughness: 0.84, map: archTex.thatchMap, side: THREE.DoubleSide }),
    silkCrimson: new THREE.MeshStandardMaterial({ color: 0xa43b2e, roughness: 0.84, map: archTex.thatchMap, side: THREE.DoubleSide }),
  };

  const addMesh = (parent, geom, mat, pos, rot = null) => {
    const m = new THREE.Mesh(geom, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  const bridges = [];
  const spans = bridgeCells();
  const walkers = [];
  const canalTraffic = [];
  const skyline = streetHorizon(.27);
  let totalBuildings = 0;
  let multiStoryCount = 0;
  let totalWaterCityBoats = 0;
  const quayStrips = quayFooting(groundAt.collisionGuard,colliders);

  // 拱桥/折梁桥/伸臂木桥桥面 + 花岗条石驳岸压顶 + 岛坊青石板街面统一行走高度查询（彻底杜绝人车陷入石板或穿桥底而过！）
  function cityWalkHeightAt(wx, wz, { allowWater = false } = {}) {
    const rawG = groundAt(wx, wz);
    let bestY = allowWater ? rawG : Math.max(0.85, rawG);
    bestY=Math.max(bestY,groundAt.roadTop?.(wx,wz)??-Infinity);

    // 1) 城内与北关岛坊青石铺装板顶面（y = g + 0.055）
    if (rawG >= 1.55 && groundAt.isInPavedZone?.(wx, wz, 0.35)) {
      bestY = Math.max(bestY, rawG + 0.058);
    }

    // 2) 跨曲水拱桥/折梁桥/廊桥桥面及两端 1.45m 八字引道踏跺斜坡（支持任意切向转角 br.yaw！）
    for (const br of spans.at(wx,wz)) {
      const dx = wx - br.x;
      const dz = wz - br.z;
      const ux = br.ux ?? (br.axis === 'z' ? 0 : 1);
      const uz = br.uz ?? (br.axis === 'z' ? -1 : 0);
      const absAlong = Math.abs(dx * ux + dz * uz);
      const absAcross = Math.abs(-dx * uz + dz * ux);
      if (absAlong <= br.halfSpan + 1.55 && absAcross <= br.halfWidth + 0.65) {
        let deckY;
        if (absAlong <= br.halfSpan) {
          const u = absAlong / br.halfSpan;
          deckY = (br.deckYAt ? br.deckYAt(u) : (br.baseY + (1 - u * u) * br.archRise)) + br.capHeight;
        } else {
          const rampT = 1 - (absAlong - br.halfSpan) / 1.55;
          const endDeckY = (br.deckYAt ? br.deckYAt(1) : br.baseY) + br.capHeight;
          deckY = THREE.MathUtils.lerp(Math.max(bestY, br.baseY), endDeckY, clamp(rampT, 0, 1));
        }
        if (deckY > bestY) bestY = deckY;
      }
    }

    return Math.max(bestY,quayStrips.height(wx,wz),quayHeight(wx,wz,rawG));
  }

  // ============================================================================
  // 1. 自然曲水岛坊青石板铺装 + 五纵五横蜿蜒水巷花岗条石护岸、城心有机水心荡与江南「河埠头」
  // ============================================================================
  const [innerLakeX0, innerLakeZ0] = JINXI_INNER_LAKE_CENTER;
  const isInsideInnerLakeArea = (wx, wz, pad = 0) => {
    const dx = wx - innerLakeX0, dz = wz - innerLakeZ0;
    if (Math.abs(dx) > 74 + pad || Math.abs(dz) > 60 + pad) return false;
    const ang = Math.atan2(dz, dx);
    const [ex, ez] = evalJinxiInnerLakePt(ang);
    return Math.hypot(dx, dz) < Math.hypot(ex - innerLakeX0, ez - innerLakeZ0) + pad;
  };
  const isInsideCentralBasin = (wx, wz, pad = 0) => {
    const dx = wx - cx, dz = wz - cz;
    return Math.hypot(dx, dz) < evalJinxiCentralBasinR(Math.atan2(dz, dx)) + pad;
  };

  // 全城及北关七里山塘顺丁青石板整铺网格（自动按曲水地形高度过滤掉蜿蜒水道、水心荡与烟雨翠湖水面，100% 贴合自然弧岸零缺口！）
  function addJinxiWardStonePaving(minX, maxX, minZ, maxZ, minGround = 1.62, step = 3.2) {
    groundAt.addPavedZone?.(minX - 2, maxX + 2, minZ - 2, maxZ + 2);
    const nx = Math.max(2, Math.round((maxX - minX) / step));
    const nz = Math.max(2, Math.round((maxZ - minZ) / step));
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
        positions.push(vx, g + 0.05, vz);
        uvs.push((vx - 4120) * 0.35, (vz - 750) * 0.35);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      const czMid = THREE.MathUtils.lerp(minZ, maxZ, (iz + 0.5) / nz);
      for (let ix = 0; ix < nx; ix++) {
        const cxMid = THREE.MathUtils.lerp(minX, maxX, (ix + 0.5) / nx);
        if (isInsideCentralBasin(cxMid, czMid, -0.4)) continue;
        const i00 = iz * (nx + 1) + ix;
        const i10 = i00 + 1;
        const i01 = i00 + (nx + 1);
        const i11 = i01 + 1;
        const minH = Math.min(heights[i00], heights[i10], heights[i01], heights[i11]);
        if (minH < minGround) continue;
        indices.push(i00, i01, i10, i10, i01, i11);
      }
    }
    if (!indices.length) return;
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, jnMats.bluestonePave);
    mesh.receiveShadow = true;
    staticGroup.add(mesh);
  }

  // 全城陆岛分区铺装 + 北关七里山塘外港水街铺装（自动随曲线河岸裁切，告别 36 块死板方块！）
  for (let gx = westX + 4; gx < eastX - 4; gx += 112) {
    const gx1 = Math.min(eastX - 4, gx + 112);
    for (let gz = northZ + 4; gz < southZ - 4; gz += 96) {
      const gz1 = Math.min(southZ - 4, gz + 96);
      addJinxiWardStonePaving(gx, gx1, gz, gz1, 1.38, 3.2);
    }
  }
  addJinxiWardStonePaving(4196, 4524, 757, 813, 1.38, 3.4);

  // ============================================================================
  // 1b. 预先根据真实蜿蜒曲水中心线计算全城 58+ 座切向古桥落位（供护岸石栏与河埠头精确退让！）
  // ============================================================================
  const longBridgePlan = [];
  for (let k = 0; k < 5; k++) {
    const baseLx = longCanalsX[k];
    for (const bz of [848, 926, 980, 1040, 1094, 1172]) {
      if ((k === 0 && (bz === 926 || bz === 1094)) || (k === 1 && (bz === 926 || bz === 1094 || bz === 1172))
        || (k === 4 && bz === 1094) || ((k === 3 || k === 4) && (bz === 848 || bz === 1172))) continue;
      const bx = evalJinxiLongCanalX(k, bz);
      if (isInsideCentralBasin(bx, bz, 3.5) || isInsideInnerLakeArea(bx, bz, -2.0)) continue;
      const slope = evalJinxiLongCanalX(k, bz + 0.5) - evalJinxiLongCanalX(k, bz - 0.5);
      const yaw = -Math.atan(slope);
      let style = 'moon-bluestone';
      if (k === 2 && (bz === 980 || bz === 1040)) style = 'gallery-pavilion';
      else if (bz === 848 || (k === 3 && bz === 926) || (k === 0 && bz === 1172)) style = 'granite-trapezoid';
      else if ((k === 1 && bz === 980) || (k === 3 && bz === 1040) || (k === 4 && bz === 980) || (k === 0 && bz === 1040)) style = 'timber-cantilever';
      longBridgePlan.push({ bx, bz, yaw, style, halfSpan: evalJinxiLongCanalHalfW(k, bz) + 3.1, kind: 'long', k, baseLx });
    }
  }
  for (const k of [0, 4]) {
    const bz = 1010;
    const bx = evalJinxiLongCanalX(k, bz);
    const slope = evalJinxiLongCanalX(k, bz + 0.5) - evalJinxiLongCanalX(k, bz - 0.5);
    longBridgePlan.push({ bx, bz, yaw: -Math.atan(slope), style: 'granite-trapezoid', halfSpan: evalJinxiLongCanalHalfW(k, bz) + 3.1, kind: 'long', k });
  }
  for (let k = 0; k < 5; k++) {
    const bz = 782;
    const bx = evalJinxiLongCanalX(k, bz);
    const slope = evalJinxiLongCanalX(k, bz + 0.5) - evalJinxiLongCanalX(k, bz - 0.5);
    longBridgePlan.push({ bx, bz, yaw: -Math.atan(slope), style: k === 2 ? 'gallery-pavilion' : 'moon-bluestone', halfSpan: evalJinxiLongCanalHalfW(k, bz) + 3.0, kind: 'long', k });
  }
  // 烟雨翠湖纵水巷南北入湖口古桥
  for (const bz of [1079.5, 1192.5]) {
    const bx = evalJinxiLongCanalX(1, bz);
    const slope = evalJinxiLongCanalX(1, bz + 0.5) - evalJinxiLongCanalX(1, bz - 0.5);
    longBridgePlan.push({ bx, bz, yaw: -Math.atan(slope), style: 'granite-trapezoid', halfSpan: evalJinxiLongCanalHalfW(1, bz) + 3.1, kind: 'long', k: 1 });
  }

  const crossBridgePlan = [];
  for (let m = 0; m < 5; m++) {
    const bxList = m === 2 ? [4254, 4324, 4396, 4466] : [4158, 4244, 4328, 4394, 4482, 4562];
    for (const rawBx of bxList) {
      if (m === 0 && rawBx === 4244) continue;
      if (m === 4 && (rawBx === 4244 || rawBx === 4328)) continue;
      const bx = (m === 0 && rawBx === 4482) ? 4464 : (m === 4 && rawBx === 4482) ? 4440 : rawBx;
      const bz = evalJinxiCrossCanalZ(m, bx);
      if (isInsideCentralBasin(bx, bz, 3.5) || isInsideInnerLakeArea(bx, bz, -2.0)) continue;
      const slope = evalJinxiCrossCanalZ(m, bx + 0.5) - evalJinxiCrossCanalZ(m, bx - 0.5);
      const yaw = Math.PI * 0.5 + Math.atan(slope);
      let style = 'moon-bluestone';
      if (m === 2 && (rawBx === 4324 || rawBx === 4396)) style = 'gallery-pavilion';
      else if ((m === 0 && rawBx === 4328) || (m === 1 && rawBx === 4244) || (m === 3 && rawBx === 4482)) style = 'granite-trapezoid';
      else if ((m === 1 && rawBx === 4394) || (m === 3 && rawBx === 4244) || (m === 0 && rawBx === 4482) || (m === 4 && rawBx === 4158)) style = 'timber-cantilever';
      crossBridgePlan.push({ bx, bz, yaw, style, halfSpan: evalJinxiCrossCanalHalfW(m, bx) + 3.1, kind: 'cross', m });
    }
  }
  // 烟雨翠湖横水巷东西入湖口古桥
  for (const bx of [4205.0, 4345.0]) {
    const bz = evalJinxiCrossCanalZ(4, bx);
    const slope = evalJinxiCrossCanalZ(4, bx + 0.5) - evalJinxiCrossCanalZ(4, bx - 0.5);
    crossBridgePlan.push({ bx, bz, yaw: Math.PI * 0.5 + Math.atan(slope), style: 'moon-bluestone', halfSpan: evalJinxiCrossCanalHalfW(4, bx) + 3.1, kind: 'cross', m: 4 });
  }
  // 环城四门外跨柔弯护城河石拱大御桥（四座旱门全用宏阔青石拱桥，正对城门仪仗贯通！）
  const moatBridgePlan = [
    { bx: evalJinxiWestMoatX(1010), bz: 1010, yaw: -Math.atan(evalJinxiWestMoatX(1010.5) - evalJinxiWestMoatX(1009.5)), style: 'granite-trapezoid', halfSpan: 10.2, kind: 'moat' },
    { bx: evalJinxiEastMoatX(1010), bz: 1010, yaw: -Math.atan(evalJinxiEastMoatX(1010.5) - evalJinxiEastMoatX(1009.5)), style: 'granite-trapezoid', halfSpan: 10.2, kind: 'moat' },
    { bx: 4244, bz: evalJinxiSouthMoatZ(4244), yaw: Math.PI * 0.5 + Math.atan(evalJinxiSouthMoatZ(4244.5) - evalJinxiSouthMoatZ(4243.5)), style: 'granite-trapezoid', halfSpan: 10.2, kind: 'moat' },
    { bx: 4328, bz: evalJinxiSouthMoatZ(4328), yaw: Math.PI * 0.5 + Math.atan(evalJinxiSouthMoatZ(4328.5) - evalJinxiSouthMoatZ(4327.5)), style: 'moon-bluestone', halfSpan: 10.2, kind: 'moat' },
  ];
  // 车马大街顺接两岸。桥身加长以跨过斜向河岸，预留双向车道和廊下步道。
  for (const plan of longBridgePlan) {
    if (![782, 980, 1040].includes(plan.bz)) continue;
    plan.halfSpan += Math.max(.9, Math.abs(Math.tan(plan.yaw)) * 5.2);
    plan.yaw = 0;
    plan.halfWidth = plan.style === 'gallery-pavilion' ? 5.08 : 4.66;
  }
  const allBridgePlans = [...longBridgePlan, ...crossBridgePlan, ...moatBridgePlan];
  // The two postern bridges are placed with the landmarks, after the
  // banks. Leave their openings in the stone rail on BOTH sides of the
  // moat so the site search and pedestrians see the same clear crossing.
  const isNearPlannedBridge = (px, pz, pad = 4.6) =>
    jinxiLinks.some(({tx,tz,wallX}) => Math.abs(px-tx) < Math.abs(wallX-tx) && Math.abs(pz-tz) < posternHalf) ||
    allBridgePlans.some(b => Math.hypot(px - b.bx, pz - b.bz) < b.halfSpan + pad * 0.5);

  let landingCount = 0;

  function buildCleanQuaySpan(ax, az, bx, bz, waterNx, waterNz, withLanding = true) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 1.6) return;
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const yaw = Math.atan2(bx - ax, bz - az);
    const topY = 2.34;
    const quayDepth = 2.65;

    const wallCx = mx - waterNx * (quayDepth * 0.5 - 0.14);
    const wallCz = mz - waterNz * (quayDepth * 0.5 - 0.14);
    const toeCx = mx - waterNx * (quayDepth * 0.5 - 0.24);
    const toeCz = mz - waterNz * (quayDepth * 0.5 - 0.24);
    const capCx = mx - waterNx * (quayDepth * 0.5 - 0.20);
    const capCz = mz - waterNz * (quayDepth * 0.5 - 0.20);

    addAshlarRevetmentBlock(staticGroup, [quayDepth + 0.16, 1.26, len + 0.36], [toeCx, -0.24, toeCz], yaw, wfMats.mossyWaterBase, 2.4);
    addAshlarRevetmentBlock(staticGroup, [quayDepth, topY - 0.42, len + 0.28], [wallCx, 0.36 + (topY - 0.42) * 0.5, wallCz], yaw, jnMats.graniteQuay, 2.4);
    addAshlarRevetmentBlock(staticGroup, [quayDepth + 0.22, 0.22, len + 0.36], [capCx, topY + 0.06, capCz], yaw, jnMats.bridgeStone, 2.2);

    quayStrips.add(capCx,capCz,quayDepth+.22,len+.36,yaw,topY+.17);

    let hasLanding = false;
    if (withLanding && landingCount < 58 && !isNearPlannedBridge(mx, mz, 5.5)) {
      hasLanding = true;
      landingCount++;
      const lx0 = mx + waterNx * 0.04;
      const lz0 = mz + waterNz * 0.04;
      for (let st = 1; st <= 4; st++) {
        const stepTop = topY - st * 0.42;
        const stepH = stepTop + 0.72;
        const out = st * 0.34;
        addAshlarRevetmentBlock(
          staticGroup,
          [0.42, stepH, 2.65],
          [lx0 + waterNx * out, stepTop - stepH * 0.5, lz0 + waterNz * out],
          yaw,
          jnMats.bridgeStone,
          1.8,
        );
      }
      const tanX = (bx - ax) / len, tanZ = (bz - az) / len;
      for (const sideS of [-1.42, 1.42]) {
        addMesh(
          staticGroup,
          new THREE.BoxGeometry(1.38, 0.52, 0.22),
          jnMats.paleGranite,
          [lx0 + tanX * sideS + waterNx * 0.60, topY - 0.12, lz0 + tanZ * sideS + waterNz * 0.60],
          [0, yaw, 0],
        );
      }
      addRopeWrappedBollard(staticGroup, mx - waterNx * 0.62 + tanX * 1.85, topY - 0.12, topY + 0.82, mz - waterNz * 0.62 + tanZ * 1.85, 0.12, mats);
      if (landingCount % 4 === 0) {
        addSwanNeckDockLantern(staticGroup, mx - waterNx * 0.72 - tanX * 1.85, topY + 0.14, mz - waterNz * 0.72 - tanZ * 1.85, waterNx, waterNz, mats, false);
      }
    }

    if (!hasLanding && !isNearPlannedBridge(mx, mz, 3.2)) {
      const rx = mx - waterNx * 0.18;
      const rz = mz - waterNz * 0.18;
      quayStrips.rail(rx,rz,.21,len+.08,yaw,topY+.16,topY+.635);
      addMesh(staticGroup, new THREE.BoxGeometry(0.14, 0.12, len * 0.96), jnMats.bridgeStone, [rx, topY + 0.23, rz], [0, yaw, 0]);
      addMesh(staticGroup, new THREE.BoxGeometry(0.09, 0.24, len * 0.86), jnMats.paleGranite, [rx, topY + 0.42, rz], [0, yaw, 0]);
      addMesh(staticGroup, new THREE.BoxGeometry(0.17, 0.09, len + 0.08), jnMats.paleGranite, [rx, topY + 0.59, rz], [0, yaw, 0]);
      addMesh(staticGroup, new THREE.BoxGeometry(0.21, 0.64, 0.21), jnMats.paleGranite, [ax - waterNx * 0.18, topY + 0.46, az - waterNz * 0.18], [0, yaw, 0]);
    }
  }

  // 1c. 沿全部五道弯曲纵运河、五道弯曲横水巷、城心有机水心荡及柔弯外护城河双岸连续顺切线砌筑花岗条石驳岸！
  const isBankBlockedByOtherCross = (wx, wz, skipCross = -1) => {
    for (let m = 0; m < 5; m++) {
      if (m === skipCross) continue;
      if (m === 2 && (wx < 4244 || wx > 4476)) continue;
      const czM = evalJinxiCrossCanalZ(m, wx);
      if (Math.abs(wz - czM) < evalJinxiCrossCanalHalfW(m, wx) + 0.4) return true;
    }
    return false;
  };
  const isBankBlockedByOtherLong = (wx, wz, skipLong = -1) => {
    for (let k = 0; k < 5; k++) {
      if (k === skipLong) continue;
      const cxK = evalJinxiLongCanalX(k, wz);
      if (Math.abs(wx - cxK) < evalJinxiLongCanalHalfW(k, wz) + 0.4) return true;
    }
    return false;
  };

  // (a) 五纵弯曲运河双岸护岸（涵盖城内 + 北关七里山塘外港）
  for (let k = 0; k < 5; k++) {
    const zRanges = [[760, 811.5], [820, 1200]];
    for (const [zStart, zEnd] of zRanges) {
      const segs = Math.max(8, Math.round((zEnd - zStart) / 6.2));
      for (const side of [-1, 1]) {
        for (let s = 0; s < segs; s++) {
          const z0 = THREE.MathUtils.lerp(zStart, zEnd, s / segs);
          const z1 = THREE.MathUtils.lerp(zStart, zEnd, (s + 1) / segs);
          const zm = (z0 + z1) * 0.5;
          if (zStart < 815 && ((k === 0 && side === -1) || (k === 4 && side === 1))) continue;
          const evalBank = (z) => {
            const cxK = evalJinxiLongCanalX(k, z);
            const slope = evalJinxiLongCanalX(k, z + 0.5) - evalJinxiLongCanalX(k, z - 0.5);
            const normLen = Math.hypot(1, slope);
            const nx = 1 / normLen, nz = -slope / normLen;
            const hw = evalJinxiLongCanalHalfW(k, z) + 0.35;
            return [cxK + side * nx * hw, z + side * nz * hw, -side * nx, -side * nz];
          };
          const [x0, bz0] = evalBank(z0);
          const [x1, bz1] = evalBank(z1);
          const [xm, bzm, wNx, wNz] = evalBank(zm);
          if (xm < westX + 3.5 || xm > eastX - 3.5) continue;
          if (isBankBlockedByOtherCross(xm, bzm)) continue;
          if (isInsideCentralBasin(xm, bzm, 0.2)) continue;
          if (isInsideInnerLakeArea(xm, bzm, 0.5)) continue;
          buildCleanQuaySpan(x0, bz0, x1, bz1, wNx, wNz, (s % 7 === 3) && zStart > 815);
        }
      }
    }
  }

  // (b) 五横弯曲水巷双岸护岸
  for (let m = 0; m < 5; m++) {
    const xStart = m === 2 ? 4248 : westX + 4.5;
    const xEnd = m === 2 ? 4472 : eastX - 4.5;
    const segs = Math.max(12, Math.round((xEnd - xStart) / 6.2));
    for (const side of [-1, 1]) {
      for (let s = 0; s < segs; s++) {
        const x0 = THREE.MathUtils.lerp(xStart, xEnd, s / segs);
        const x1 = THREE.MathUtils.lerp(xStart, xEnd, (s + 1) / segs);
        const xm = (x0 + x1) * 0.5;
        const evalBank = (x) => {
          const czM = evalJinxiCrossCanalZ(m, x);
          const slope = evalJinxiCrossCanalZ(m, x + 0.5) - evalJinxiCrossCanalZ(m, x - 0.5);
          const normLen = Math.hypot(slope, 1);
          const nx = -slope / normLen, nz = 1 / normLen;
          const hw = evalJinxiCrossCanalHalfW(m, x) + 0.35;
          return [x + side * nx * hw, czM + side * nz * hw, -side * nx, -side * nz];
        };
        const [bx0, z0] = evalBank(x0);
        const [bx1, z1] = evalBank(x1);
        const [bxm, zm, wNx, wNz] = evalBank(xm);
        if (zm < northZ + 3.5 || zm > southZ - 3.5) continue;
        if (isBankBlockedByOtherLong(bxm, zm)) continue;
        if (isInsideCentralBasin(bxm, zm, 0.2)) continue;
        if (isInsideInnerLakeArea(bxm, zm, 0.5)) continue;
        buildCleanQuaySpan(bx0, z0, bx1, z1, wNx, wNz, (s % 8 === 4));
      }
    }
  }

  // (c) 城心有机莲叶弯「锦溪画舫水心荡」弧形青石护岸（自然衔接四道出入曲水口！）
  {
    const basinSegs = 48;
    for (let s = 0; s < basinSegs; s++) {
      const a0 = (s / basinSegs) * TAU;
      const a1 = ((s + 1) / basinSegs) * TAU;
      const am = (a0 + a1) * 0.5;
      const r0 = evalJinxiCentralBasinR(a0) + 0.55;
      const r1 = evalJinxiCentralBasinR(a1) + 0.55;
      const rm = evalJinxiCentralBasinR(am) + 0.55;
      const x0 = cx + Math.cos(a0) * r0, z0 = cz + Math.sin(a0) * r0;
      const x1 = cx + Math.cos(a1) * r1, z1 = cz + Math.sin(a1) * r1;
      const xm = cx + Math.cos(am) * rm, zm = cz + Math.sin(am) * rm;
      if (Math.abs(xm - evalJinxiLongCanalX(2, zm)) < evalJinxiLongCanalHalfW(2, zm) + 0.5) continue;
      if (Math.abs(zm - evalJinxiCrossCanalZ(2, xm)) < evalJinxiCrossCanalHalfW(2, xm) + 0.5) continue;
      buildCleanQuaySpan(x0, z0, x1, z1, -Math.cos(am), -Math.sin(am), false);
    }
  }

  // (d) 柔弯环城外护城河双岸花岗条石驳岸（精确避开四座入城横水关与南北五纵运河口！）
  {
    const moatSegs = 48;
    for (let s = 0; s < moatSegs; s++) {
      const z0 = THREE.MathUtils.lerp(808, 1212, s / moatSegs);
      const z1 = THREE.MathUtils.lerp(808, 1212, (s + 1) / moatSegs);
      const zm = (z0 + z1) * 0.5;
      // 西护城河
      const wx0 = evalJinxiWestMoatX(z0), wx1 = evalJinxiWestMoatX(z1), wxm = evalJinxiWestMoatX(zm);
      if (!isBankBlockedByOtherCross(wxm, zm)) {
        buildCleanQuaySpan(wx0 + 8.0, z0, wx1 + 8.0, z1, -1, 0, false);
        buildCleanQuaySpan(wx0 - 8.0, z0, wx1 - 8.0, z1, 1, 0, false);
      }
      // 东护城河
      const ex0 = evalJinxiEastMoatX(z0), ex1 = evalJinxiEastMoatX(z1), exm = evalJinxiEastMoatX(zm);
      if (!isBankBlockedByOtherCross(exm, zm)) {
        buildCleanQuaySpan(ex0 - 8.0, z0, ex1 - 8.0, z1, 1, 0, false);
        buildCleanQuaySpan(ex0 + 8.0, z0, ex1 + 8.0, z1, -1, 0, false);
      }
    }
    const southSegs = 56;
    for (let s = 0; s < southSegs; s++) {
      const x0 = THREE.MathUtils.lerp(4118, 4602, s / southSegs);
      const x1 = THREE.MathUtils.lerp(4118, 4602, (s + 1) / southSegs);
      const xm = (x0 + x1) * 0.5;
      const sz0 = evalJinxiSouthMoatZ(x0), sz1 = evalJinxiSouthMoatZ(x1), szm = evalJinxiSouthMoatZ(xm);
      if (!isBankBlockedByOtherLong(xm, szm)) {
        buildCleanQuaySpan(x0, sz0 - 8.0, x1, sz1 - 8.0, 0, 1, false);
        buildCleanQuaySpan(x0, sz0 + 8.0, x1, sz1 + 8.0, 0, -1, false);
      }
    }
    for (const [xa, xb] of [[4118, evalJinxiLongCanalX(0, 799.5) - 8.0], [evalJinxiLongCanalX(4, 799.5) + 8.0, 4602]]) {
      buildCleanQuaySpan(xa, 807.4, xb, 807.4, 0, -1, false);
      buildCleanQuaySpan(xa, 791.6, xb, 791.6, 0, 1, false);
    }
  }

  for (const [wx, wz] of [[cx - 25, cz - 21], [cx + 25, cz - 21], [cx - 25, cz + 21], [cx + 25, cz + 21]]) {
    if (groundAt(wx, wz) > 1.8 && pine) pine(cityRoot, wx, groundAt(wx, wz) - 0.06, wz, 1.08, mats, branches);
  }

  // ============================================================================
  yield [0.12, '正在修筑城墙与水陆并列的城门'];
  // 2. 《平江图》望州城墙与盘门式水陆并列城门体系
  //    （高 8.40m 收分顺丁青砖州城墙 + 外侧雉堞射孔垛口 + 内侧女墙 + 18 座水关 + 6 座重檐旱门 + 16 座马面敌台）
  // ============================================================================
  const wallHeight = WATER_CITY_SPEC.wallHeight; // 8.40m（宋制二丈七尺五寸州府城垣）
  const wallBottomThick = 4.68;
  const footingHalf = (wallBottomThick + .36) * .5;
  const wallTopThick = 3.84;

  const waterVault=panmenVault(2.32+wallHeight);
  function buildArchedWaterGate(gx, gz, alongX = true, outwardSign = -1, hasTower = false) {
    // alongX=true：墙沿 X，局部 +Z 为世界 +Z；alongX=false：rotation.y = -PI/2，局部 +Z 为世界 -X
    const g = new THREE.Group();
    g.name = 'jinxi-panmen-water-gate';
    g.position.set(gx, 0, gz);
    if (!alongX) g.rotation.y = -Math.PI * 0.5;
    staticGroup.add(g);

    const localOutZ = alongX ? Math.sign(outwardSign) : -Math.sign(outwardSign);
    const {half:clearHalf,wing:pierW,depth:gateD,crown}=waterVault;
    addMesh(g,waterVault.shell,jnMats.cityBrick,[0,0,0]);
    waterVault.place(g,colliders);
    const topY = 2.32 + wallHeight;
    const walkTopY = topY + 0.24;
    const totalW = clearHalf * 2 + pierW * 2;

    for (const side of [-1, 1]) {
      const px = side * (clearHalf + pierW * 0.5);
      box(g, [pierW + 0.36, 2.4, gateD + 0.5], [px, 0.3, 0], jnMats.graniteQuay);
      // Keep the raised sluice guides in the reveals, clear of the boat path.
      box(g,[.109,.96,.19],[side*(clearHalf-.04),1.91,0],jnMats.portcullisIron);
      for(const lip of [-2.7,2.7]){
        const top=1.4,base=1.6,h=3.2;
        addMesh(g,new THREE.CylinderGeometry(top,base,h,4),jnMats.graniteQuay,
          [px,1,lip],[0,Math.PI*.25,0]);
        quayStrips.cutwater(alongX?gx+px:gx-lip,alongX?gz+lip:gz+px,top,base,1+h*.5,1-h*.5);
      }
    }

    box(g, [totalW + 0.24, 0.24, gateD + 0.20], [0, topY + 0.12, 0], jnMats.bluestonePave);
    buildSongWallParapets(g, {
      len: totalW,
      walkTopY,
      topThick: gateD * 0.90,
      localOutZ,
      brickMat: jnMats.cityBrick,
      darkBrickMat: jnMats.cityBrickDark,
      slabMat: jnMats.bridgeStone,
      roofMat: jnMats.blackTile,
      box,
    });

    if (hasTower) {
      buildSongRampartTower(g, {
        width: 11.8,
        depth: 4.5,
        yBase: walkTopY,
        stories: 2,
        openDirs: ['-x', '+x'],
        plaqueMat: lmSignMats.plaqueQingfeng,
        plaqueOutZ: localOutZ,
        roofTileMat: jnMats.blackTile,
      });
    }
    // 券顶以上和两岸用整段碰撞，券肩随拱腹收窄。
    const uTop = hasTower ? walkTopY + 7.2 : walkTopY + 0.85;
    for (const side of [-1, 1]) {
      const px = side * (clearHalf + pierW * 0.5);
      const cx=alongX?gx+px:gx,cz=alongX?gz:gz+px;
      colliders.push({type:'obb',tag:'water-gate',cx,cz,hx:pierW*.5+.18,hz:gateD*.5+.25,
        cos:alongX?1:0,sin:alongX?0:-1,minY:-1,maxY:walkTopY+.85});
    }
    if (alongX) {
      colliders.push({ type: 'box', min: [gx - totalW * 0.5, crown, gz - gateD * 0.5], max: [gx + totalW * 0.5, uTop, gz + gateD * 0.5] });
    } else {
      colliders.push({ type: 'box', min: [gx - gateD * 0.5, crown, gz - totalW * 0.5], max: [gx + gateD * 0.5, uTop, gz + totalW * 0.5] });
    }
  }

  function buildLandCityGate(gx, gz, alongX = true, outwardSign = -1, isMain = true) {
    const g0 = Math.max(2.2, groundAt(gx, gz));
    const topY = g0 + wallHeight;
    const walkTopY = topY + 0.26;
    const g = new THREE.Group();
    g.name = 'jinxi-land-gate';
    g.position.set(gx, 0, gz);
    if (!alongX) g.rotation.y = -Math.PI * 0.5;
    staticGroup.add(g);
    groundAt.addPavedZone?.(gx - 12, gx + 12, gz - 12, gz + 12);

    const localOutZ = alongX ? Math.sign(outwardSign) : -Math.sign(outwardSign);
    const clearHalf = 4.2; // 净宽 8.4m 城门通道
    const pierW = 4.6;
    const gateD = 5.8;
    const totalW = clearHalf * 2 + pierW * 2;
    for (const side of [-1, 1]) {
      const px = side * (clearHalf + pierW * 0.5);
      box(g, [pierW + 0.36, 1.45, gateD + 0.42], [px, g0 + 0.35, 0], jnMats.graniteQuay);
      addBatteredBrickBlock(g, [pierW, topY - (g0 + 0.85), gateD], [px, (topY + g0 + 0.85) * 0.5, 0], jnMats.cityBrick, { batterRatio: 0.86 });
      if (alongX) {
        colliders.push({
          type: 'box',
          min: [gx + px - pierW * 0.48, g0 - 0.5, gz - 2.8],
          max: [gx + px + pierW * 0.48, walkTopY, gz + 2.8],
        });
      } else {
        colliders.push({
          type: 'box',
          min: [gx - 2.8, g0 - 0.5, gz - px - pierW * 0.48],
          max: [gx + 2.8, walkTopY, gz - px + pierW * 0.48],
        });
      }
    }
    // 门洞内两侧半启包铁朱漆千斤城门扇
    for (const side of [-1, 1]) {
      const leaf = box(g, [3.6, 3.85, 0.16], [side * (clearHalf - 0.32), g0 + 1.98, -localOutZ * 0.8], jnMats.vermilionWood);
      leaf.rotation.y = side * localOutZ * 1.32;
    }

    const lintelBot = g0 + 4.30;
    addBatteredBrickBlock(g, [totalW, topY - lintelBot, gateD * 0.92], [0, (topY + lintelBot) * 0.5, 0], jnMats.cityBrick, { batterRatio: 0.93 });
    box(g, [totalW + 0.36, 0.26, gateD + 0.24], [0, topY + 0.13, 0], jnMats.bluestonePave);
    buildSongWallParapets(g, {
      len: totalW,
      walkTopY,
      topThick: gateD * 0.92,
      localOutZ,
      brickMat: jnMats.cityBrick,
      darkBrickMat: jnMats.cityBrickDark,
      slabMat: jnMats.bridgeStone,
      roofMat: jnMats.blackTile,
      box,
    });

    const w1 = isMain ? 14.2 : 12.6;
    buildSongRampartTower(g, {
      width: w1,
      depth: 4.8,
      yBase: walkTopY,
      stories: 2,
      openDirs: ['-x', '+x'],
      plaqueMat: lmSignMats.plaqueQingfeng,
      plaqueOutZ: localOutZ,
      roofTileMat: jnMats.blackTile,
    });
    // 旱门拱顶以上门额与重檐城门楼碰撞盒（保留 8.4m × 4.3m 城门通道畅通！）
    if (alongX) {
      colliders.push({ type: 'box', min: [gx - totalW * 0.5, lintelBot, gz - gateD * 0.5], max: [gx + totalW * 0.5, walkTopY + 7.4, gz + gateD * 0.5] });
    } else {
      colliders.push({ type: 'box', min: [gx - gateD * 0.5, lintelBot, gz - totalW * 0.5], max: [gx + gateD * 0.5, walkTopY + 7.4, gz + totalW * 0.5] });
    }
  }

  // 建造 18 座随蜿蜒曲水精准对口落位的盘门式拱券水关（南北各 5 座、东西各 4 座）+ 6 座州府重檐旱城门
  const northWaterGateXs = [];
  const southWaterGateXs = [];
  for (let k = 0; k < 5; k++) {
    const nx = evalJinxiLongCanalX(k, northZ);
    const sx = evalJinxiLongCanalX(k, southZ);
    northWaterGateXs.push(nx);
    southWaterGateXs.push(sx);
    buildArchedWaterGate(nx, northZ, true, -1, k === 1 || k === 2 || k === 3);
    buildArchedWaterGate(sx, southZ, true, 1, k === 2);
  }
  const westWaterGateZs = [];
  const eastWaterGateZs = [];
  for (const m of [0, 1, 3, 4]) {
    const wz = evalJinxiCrossCanalZ(m, westX);
    const ez = evalJinxiCrossCanalZ(m, eastX);
    westWaterGateZs.push(wz);
    eastWaterGateZs.push(ez);
    buildArchedWaterGate(westX, wz, false, -1, false);
    buildArchedWaterGate(eastX, ez, false, 1, false);
  }
  waterVault.finish(staticGroup);
  buildLandCityGate(4244, northZ, true, -1, false);
  buildLandCityGate(4328, northZ, true, -1, true);
  buildLandCityGate(4244, southZ, true, 1, false);
  buildLandCityGate(4328, southZ, true, 1, true);
  buildLandCityGate(westX, 1010, false, -1, true);
  buildLandCityGate(eastX, 1010, false, 1, true);
  const watch=addJinxiGates(cityRoot,staticGroup,jnMats,colliders,box,addMesh);

  const mamianSentrySpots = [];
  function addMamianBastion(bx, bz, outNx, outNz) {
    const g0 = 2.32;
    const topY = g0 + wallHeight;
    const walkTopY = topY + 0.24;
    const mx = bx + outNx * 3.15;
    const mz = bz + outNz * 3.15;
    const mGrp = new THREE.Group();
    mGrp.position.set(mx, 0, mz);
    mGrp.rotation.y = outNx !== 0 ? -Math.PI * 0.5 : 0;
    staticGroup.add(mGrp);
    const localOutZ = outNx !== 0 ? -Math.sign(outNx) : Math.sign(outNz);
    box(mGrp, [7.6, 1.55, 3.2], [0, g0 + 0.35, 0], jnMats.graniteQuay);
    addBatteredBrickBlock(mGrp, [7.2, wallHeight - 0.85, 2.95], [0, g0 + 0.85 + (wallHeight - 0.85) * 0.5, 0], jnMats.cityBrick, { batterRatio: 0.88 });
    box(mGrp, [7.35, 0.24, 3.05], [0, topY + 0.12, 0], jnMats.bluestonePave);
    // 马面正面雉堞（skipInnerWall: true 敞通主城墙马道，绝无悬空断墙横拦！）
    buildSongWallParapets(mGrp, {
      len: 7.2,
      walkTopY,
      topThick: 2.90,
      localOutZ,
      brickMat: jnMats.cityBrick,
      darkBrickMat: jnMats.cityBrickDark,
      slabMat: jnMats.bridgeStone,
      roofMat: jnMats.blackTile,
      box,
      skipInnerWall: true,
    });
    // 马面左右两翼侧向雉堞垛口（合围成标准三面敌台）
    for (const sideX of [-1, 1]) {
      const sideG = new THREE.Group();
      sideG.position.set(sideX * 3.41, 0, 0);
      sideG.rotation.y = -Math.PI * 0.5;
      mGrp.add(sideG);
      buildSongWallParapets(sideG, {
        len: 2.65,
        walkTopY,
        topThick: 0.38,
        localOutZ: -sideX,
        brickMat: jnMats.cityBrick,
        darkBrickMat: jnMats.cityBrickDark,
        slabMat: jnMats.bridgeStone,
        roofMat: jnMats.blackTile,
        box,
        skipInnerWall: true,
        endInset: 0.28,
      });
    }
    mamianSentrySpots.push({
      x: bx + outNx * 3.3,
      y: walkTopY,
      z: bz + outNz * 3.3,
      yaw: Math.atan2(outNx, outNz),
    });
    const mRx = outNx !== 0 ? 1.65 : 3.7;
    const mRz = outNx !== 0 ? 3.7 : 1.65;
    colliders.push({ type: 'box', min: [mx - mRx, g0 - 0.5, mz - mRz], max: [mx + mRx, walkTopY + 0.85, mz + mRz] });
  }

  // 连接所有水关与旱门的四面州城墙（主墙在马面处精确留出 outerGapRanges 豁口，角楼处留 endInset，零垛口穿插！）
  const wallSegRecords=[];
  function buildWallSpanAlongX(zWall, xA, xB, outwardNz) {
    const len = xB - xA;
    if (len < 2) return null;
    const mx = (xA + xB) * 0.5;
    const g0 = 2.32;
    const topY = g0 + wallHeight;
    const walkTopY = topY + 0.24;
    const segGrp = new THREE.Group();
    segGrp.position.set(mx, 0, zWall);
    wallSegRecords.push({x0:xA,z0:zWall,x1:xB,z1:zWall,walkTopY,baseBot:g0-.425});
    staticGroup.add(segGrp);

    const outerGapRanges = [];
    if (len >= 72) {
      const o1 = -len * 0.22;
      const o2 = len * 0.22;
      outerGapRanges.push([o1 - 3.65, o1 + 3.65], [-3.65, 3.65], [o2 - 3.65, o2 + 3.65]);
    } else if (len >= 32) {
      outerGapRanges.push([-3.65, 3.65]);
    }
    const endInsetStart = Math.abs(xA - westX) < 1.0 ? 4.2 : 0.2;
    const endInsetEnd = Math.abs(xB - eastX) < 1.0 ? 4.2 : 0.2;

    box(segGrp, [len + 0.24, 1.55, wallBottomThick + 0.36], [0, g0 + 0.35, 0], jnMats.graniteQuay);
    addBatteredBrickBlock(
      segGrp,
      [len, wallHeight - 0.85, wallBottomThick],
      [0, g0 + 0.85 + (wallHeight - 0.85) * 0.5, 0],
      jnMats.cityBrick,
      { batterRatio: wallTopThick / wallBottomThick, uvTileMeters: 1.92 },
    );
    box(segGrp, [len + 0.16, 0.24, wallTopThick + 0.22], [0, topY + 0.12, 0], jnMats.bluestonePave);
    buildSongWallParapets(segGrp, {
      len,
      walkTopY,
      topThick: wallTopThick,
      localOutZ: Math.sign(outwardNz),
      brickMat: jnMats.cityBrick,
      darkBrickMat: jnMats.cityBrickDark,
      slabMat: jnMats.bridgeStone,
      roofMat: jnMats.blackTile,
      box,
      outerGapRanges,
      endInsetStart,
      endInsetEnd,
    });
    if (len >= 32) {
      addMamianBastion(mx, zWall, 0, Math.sign(outwardNz));
      if (len >= 72) {
        addMamianBastion(xA + len * 0.28, zWall, 0, Math.sign(outwardNz));
        addMamianBastion(xA + len * 0.72, zWall, 0, Math.sign(outwardNz));
      }
    }
    colliders.push({type:'box',tag:'jinxi-wall-footing',
      min:[xA-.12,g0-.425,zWall-footingHalf],max:[xB+.12,g0+1.125,zWall+footingHalf]});
    colliders.push({ type: 'box', min: [xA, g0 - 0.5, zWall - 2.35], max: [xB, walkTopY + 0.85, zWall + 2.35] });
    return walkTopY;
  }

  function buildWallSpanAlongZ(xWall, zA, zB, outwardNx) {
    const len = zB - zA;
    if (len < 2) return null;
    const mz = (zA + zB) * 0.5;
    const g0 = 2.32;
    const topY = g0 + wallHeight;
    const walkTopY = topY + 0.24;
    const segGrp = new THREE.Group();
    segGrp.position.set(xWall, 0, mz);
    wallSegRecords.push({x0:xWall,z0:zA,x1:xWall,z1:zB,walkTopY,baseBot:g0-.425});
    segGrp.rotation.y = -Math.PI * 0.5; // 局部 +Z 指向世界 -X，局部 +X 指向世界 +Z！
    staticGroup.add(segGrp);

    const outerGapRanges = len >= 34 ? [[-3.65, 3.65]] : [];
    const endInsetStart = Math.abs(zA - northZ) < 1.0 ? 4.2 : 0.2;
    const endInsetEnd = Math.abs(zB - southZ) < 1.0 ? 4.2 : 0.2;

    box(segGrp, [len + 0.24, 1.55, wallBottomThick + 0.36], [0, g0 + 0.35, 0], jnMats.graniteQuay);
    addBatteredBrickBlock(
      segGrp,
      [len, wallHeight - 0.85, wallBottomThick],
      [0, g0 + 0.85 + (wallHeight - 0.85) * 0.5, 0],
      jnMats.cityBrick,
      { batterRatio: wallTopThick / wallBottomThick, uvTileMeters: 1.92 },
    );
    box(segGrp, [len + 0.16, 0.24, wallTopThick + 0.22], [0, topY + 0.12, 0], jnMats.bluestonePave);
    buildSongWallParapets(segGrp, {
      len,
      walkTopY,
      topThick: wallTopThick,
      localOutZ: -Math.sign(outwardNx),
      brickMat: jnMats.cityBrick,
      darkBrickMat: jnMats.cityBrickDark,
      slabMat: jnMats.bridgeStone,
      roofMat: jnMats.blackTile,
      box,
      outerGapRanges,
      endInsetStart,
      endInsetEnd,
    });
    if (len >= 34) {
      addMamianBastion(xWall, mz, Math.sign(outwardNx), 0);
    }
    colliders.push({type:'box',tag:'jinxi-wall-footing',
      min:[xWall-footingHalf,g0-.425,zA-.12],max:[xWall+footingHalf,g0+1.125,zB+.12]});
    colliders.push({ type: 'box', min: [xWall - 2.35, g0 - 0.5, zA], max: [xWall + 2.35, walkTopY + 0.85, zB] });
    return walkTopY;
  }

  // 按曲水入城口动态切割四面城垣段（精准衔接 18 座曲线水关 + 6 座旱门，零错位零缝隙！）
  const computeWallSpans = (start, end, openings) => {
    const sorted = [...openings].sort((a, b) => a[0] - b[0]);
    const spans = [];
    let cur = start;
    for (const [center, halfOpen] of sorted) {
      const a = center - halfOpen;
      const b = center + halfOpen;
      if (a > cur + 2.0) spans.push([cur, a]);
      cur = Math.max(cur, b);
    }
    if (end > cur + 2.0) spans.push([cur, end]);
    return spans;
  };
  const northXSpans = computeWallSpans(westX, eastX, [...northWaterGateXs.map(x => [x, waterVault.extent]), [4244, 8.8], [4328, 8.8]]);
  const southXSpans = computeWallSpans(westX, eastX, [...southWaterGateXs.map(x => [x, waterVault.extent]), [4244, 8.8], [4328, 8.8]]);
  const posterns=x=>jinxiLinks.filter(b=>b.wallX===x).map(b=>[b.tz,posternHalf]);
  const westZSpans = computeWallSpans(northZ, southZ, [...westWaterGateZs.map(z => [z, waterVault.extent]), [1010, 8.8], ...posterns(westX)]);
  const eastZSpans = computeWallSpans(northZ, southZ, [...eastWaterGateZs.map(z => [z, waterVault.extent]), [1010, 8.8], ...posterns(eastX)]);
  for (const [xa, xb] of northXSpans) buildWallSpanAlongX(northZ, xa, xb, -1);
  for (const [xa, xb] of southXSpans) buildWallSpanAlongX(southZ, xa, xb, 1);
  for (const [za, zb] of westZSpans) buildWallSpanAlongZ(westX, za, zb, -1);
  for (const [za, zb] of eastZSpans) buildWallSpanAlongZ(eastX, za, zb, 1);
  // 四隅北宋《营造法式》重檐九脊州城角楼（朱柱格窗、斗栱平坐、两面马道洞开木门直通城头！）
  for (const [kx, kz] of [[westX, northZ], [eastX, northZ], [westX, southZ], [eastX, southZ]]) {
    const topY = 2.32 + wallHeight;
    const walkTopY = topY + 0.26;
    const cGrp = new THREE.Group();
    cGrp.name = 'jinxi-corner-tower';
    cGrp.position.set(kx, 0, kz);
    staticGroup.add(cGrp);
    box(cGrp, [9.2, 1.6, 9.2], [0, 2.32 + 0.4, 0], jnMats.graniteQuay);
    addBatteredBrickBlock(cGrp, [8.6, wallHeight - 0.7, 8.6], [0, 2.32 + 0.8 + (wallHeight - 0.7) * 0.5, 0], jnMats.cityBrick, { batterRatio: 0.86 });
    box(cGrp, [8.9, 0.26, 8.9], [0, topY + 0.13, 0], jnMats.bluestonePave);
    const outX = kx < cx ? -1 : 1;
    const outZ = kz < cz ? -1 : 1;
    // 外向两面雉堞垛口（绝不阻挡内向两道城墙马道口）
    for (const mOff of [-2.4, 0, 2.4]) {
      addBatteredBrickBlock(cGrp, [1.42, 0.86, 0.38], [mOff, walkTopY + 0.43, outZ * 4.08], jnMats.cityBrick, { batterRatio: 0.94 });
      box(cGrp, [1.54, 0.11, 0.46], [mOff, walkTopY + 0.91, outZ * 4.08], jnMats.blackTile);
      addBatteredBrickBlock(cGrp, [0.38, 0.86, 1.42], [outX * 4.08, walkTopY + 0.43, mOff], jnMats.cityBrick, { batterRatio: 0.94 });
      box(cGrp, [0.46, 0.11, 1.54], [outX * 4.08, walkTopY + 0.91, mOff], jnMats.blackTile);
    }
    const openDirs = [kx < cx ? '+x' : '-x', kz < cz ? '+z' : '-z'];
    buildSongRampartTower(cGrp, {
      width: 6.2,
      depth: 6.2,
      yBase: walkTopY,
      stories: 2,
      openDirs,
      roofTileMat: jnMats.blackTile,
    });
    colliders.push({ type: 'box', min: [kx - 4.4, 1.8, kz - 4.4], max: [kx + 4.4, walkTopY + 7.4, kz + 4.4] });
  }

  // ============================================================================
  yield [0.22, '正在连接锦溪两岸的桥梁'];
  // 3. 二十七座江南四制古桥：青石薄墩半圆月洞桥、重檐粉墙烟雨廊桥、苏式白麻三折石梁桥、乌木朱栏伸臂木拱桥
  //    （全部保持中央主航道净高 > 4.2m、净宽 > 10.6m，画舫乌篷畅行无阻！）
  // ============================================================================
  function buildJiangnanBridge(bx, bz, yawOrAxis = 0, style = 'moon-bluestone', customHalfSpan = 9.8, avenueWidth) {
    const yaw = typeof yawOrAxis === 'number' ? yawOrAxis : (yawOrAxis === 'z' ? Math.PI * 0.5 : 0);
    const halfSpan = customHalfSpan;
    const isRoofedGallery = style === 'gallery-pavilion';
    const isGraniteTrapezoid = style === 'granite-trapezoid';
    const isTimberCantilever = style === 'timber-cantilever';
    const halfWidth = avenueWidth ?? (isRoofedGallery ? 2.22 : isGraniteTrapezoid ? 1.86 : 1.76);
    const baseY = 2.34;
    const archRise = isGraniteTrapezoid ? 2.28 : isTimberCantilever ? 2.36 : 2.50;

    // u ∈ [0, 1] 为距桥心的归一化半跨比
    const stone = isGraniteTrapezoid && stoneSpan(halfSpan,baseY,archRise);
    const timber=isTimberCantilever&&timberSpan(halfSpan,baseY,archRise);
    const deckYAt=stone?stone.y:timber?timber.y:u=>baseY+(1-u*u)*archRise;

    const g = new THREE.Group();
    g.name = `jiangnan-bridge-${style}`;
    g.userData.bridgeStyle = style;
    g.position.set(bx, 0, bz);
    if (yaw) g.rotation.y = yaw;
    staticGroup.add(g);

    // 两岸石砌八字桥台 + 桥头四角抱鼓石
    const abutMat = isGraniteTrapezoid ? jnMats.paleGranite : jnMats.graniteQuay;
    for (const side of [-1, 1]) {
      box(g, [2.7, baseY + 1.5, halfWidth * 2 + 0.6], [side * (halfSpan - 0.6), (baseY - 1.5) * 0.5, 0], abutMat);
      for (const rz of [-halfWidth - 0.08, halfWidth + 0.08]) {
        addMesh(g, new THREE.CylinderGeometry(0.26, 0.26, 0.18, 12), jnMats.paleGranite, [side * (halfSpan - 0.15), baseY + 0.30, rz], [Math.PI * 0.5, 0, 0]);
      }
    }

    if (isGraniteTrapezoid) {
      // 【形制 A：苏式白麻花岗岩三折石梁桥】
      // 破水墩支承在斜梁下。盖石高度取外缘最低点，不能高出斜坡。
      const {pier,crown,outer,capTop}=stone;
      const crownY=baseY+archRise;
      for (const side of [-1, 1]) {
        const px = side * pier;
        const pierH = capTop - .22 + 1.15;
        box(g,[.86,pierH,halfWidth*2+.28],[px,-1.15+pierH*.5,0],jnMats.paleGranite);
        box(g,[1.18,.24,halfWidth*2+.52],[px,capTop-.12,0],jnMats.bridgeStone);
        const cos=Math.cos(yaw),sin=Math.sin(yaw);
        colliders.push({type:'obb',tag:'bridge-pier',cx:bx+px*cos,cz:bz-px*sin,hx:.46,hz:halfWidth+.32,
          cos,sin,minY:-1.15,maxY:capTop-.16});
        // 上下游三角破浪分水尖石棱
        for (const czSign of [-1, 1]) {
          addMesh(
            g,
            new THREE.CylinderGeometry(0.42, 0.52, pierH * 0.88, 3),
            jnMats.paleGranite,
            [px, -1.15 + pierH * 0.44, czSign * (halfWidth + 0.34)],
            [0, czSign > 0 ? 0 : Math.PI, 0],
          );
        }
      }
      // 三根承重梁与折点对齐，斜段压到两侧墩帽上。
      const drop=crownY-deckYAt(outer/halfSpan);
      const pitch=Math.atan2(drop,outer-crown);
      for(const gz of [-halfWidth*.72,0,halfWidth*.72]){
        box(g,[2*crown+.08,.38,.52],[0,crownY-.284,gz],jnMats.paleGranite);
        for(const side of [-1,1]){
          addMesh(g,new THREE.BoxGeometry(Math.hypot(outer-crown,drop)+.08,.38,.52),
            jnMats.paleGranite,[side*(outer+crown)*.5,crownY-.284-drop*.5,gz],[0,0,-side*pitch]);
        }
      }
      const segs = 18;
      for (let i = 0; i < segs; i++) {
        const s0 = (i / segs) * 2 - 1, s1 = ((i + 1) / segs) * 2 - 1;
        const x0 = s0 * halfSpan, x1 = s1 * halfSpan, xm = (x0 + x1) * 0.5;
        const y0 = deckYAt(Math.abs(s0)), y1 = deckYAt(Math.abs(s1)), ym = (y0 + y1) * 0.5;
        const pitch = Math.atan2(y1 - y0, x1 - x0);
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        addMesh(g, new THREE.BoxGeometry(segLen + 0.08, 0.24, halfWidth * 2 + 0.12), jnMats.paleGranite, [xm, ym - 0.08, 0], [0, 0, pitch]);
        if (Math.abs(s0+s1)>.67) {
          addMesh(g,new THREE.BoxGeometry(segLen*.55,.064,halfWidth*2-.24),
            jnMats.bridgeStone,[xm,ym+.045,0],[0,0,pitch]);
        }
        for (const rz of [-halfWidth + 0.14, halfWidth - 0.14]) {
          addMesh(g, new THREE.BoxGeometry(segLen * 0.90, 0.46, 0.11), jnMats.bridgeStone, [xm, ym + 0.32, rz], [0, 0, pitch]);
          addMesh(g, new THREE.BoxGeometry(segLen + 0.06, 0.09, 0.18), jnMats.paleGranite, [xm, ym + 0.62, rz], [0, 0, pitch]);
          if (i % 3 === 0 || i === 6 || i === 12) {
            box(g, [0.20, 0.88, 0.20], [x0, y0 + 0.42, rz], jnMats.paleGranite);
          }
        }
      }
    } else if (isTimberCantilever) {
      // 【形制 B：乌木朱栏叠涩伸臂木拱桥】
      // 两岸石台内探出三层叠涩老杉伸臂托木 + 八字斜撑贯木拱肋 + 桐油厚木桥板 + 朱漆寻杖勾栏！
      for (const side of [-1, 1]) {
        for (let tier = 0; tier < 3; tier++) {
          const reach = 2.4 + tier * 1.35;
          const cy = 1.45 + tier * 0.62;
          for (const tz of [-halfWidth * 0.78, 0, halfWidth * 0.78]) {
            box(g, [reach, 0.24, 0.26], [side * (halfSpan - 0.8 - reach * 0.45), cy, tz], jnMats.cedarWood);
          }
        }
      }
      // 桥下五折贯木八字拱架（确保中心净高 > 4.25m）
      const nodes = [-0.86, -0.44, 0, 0.44, 0.86];
      for (const tz of [-halfWidth + 0.14, 0, halfWidth - 0.14]) {
        const ribMat = tz === 0 ? jnMats.cedarWood : jnMats.vermilionWood;
        for (let k = 1; k < nodes.length; k++) {
          const x0 = nodes[k - 1] * halfSpan, x1 = nodes[k] * halfSpan;
          const y0 = k === 1 ? 1.15 : deckYAt(Math.abs(nodes[k - 1])) - 0.36;
          const y1 = k === nodes.length - 1 ? 1.15 : deckYAt(Math.abs(nodes[k])) - 0.36;
          const dxR = x1 - x0, dyR = y1 - y0, lenR = Math.hypot(dxR, dyR);
          addMesh(g, new THREE.BoxGeometry(lenR + 0.08, 0.20, 0.18), ribMat, [(x0 + x1) * 0.5, (y0 + y1) * 0.5, tz], [0, 0, Math.atan2(dyR, dxR)]);
        }
      }
      // Cross-laid planks, with a narrow drainage gap above the dark ties.
      for(const [i,p] of timber.boards.entries()){
        const board=(i*31+Math.floor(bx)+Math.floor(bz))%7;
        addMesh(g,new THREE.BoxGeometry(p.length,p.thickness,halfWidth*2+.06),
          board===1||board===4?jnMats.cedarWood:jnMats.oiledTeak,[p.x,p.y,0],[0,0,p.pitch]);
      }
      for(let i=0;i<18;i++){
        const s0=timber.node(i),s1=timber.node(i+1);
        const x0 = s0 * halfSpan, x1 = s1 * halfSpan, xm = (x0 + x1) * 0.5;
        const y0 = deckYAt(Math.abs(s0)), y1 = deckYAt(Math.abs(s1)), ym = (y0 + y1) * 0.5;
        const pitch = Math.atan2(y1 - y0, x1 - x0);
        const segLen = Math.hypot(x1 - x0, y1 - y0);
        addMesh(g, new THREE.BoxGeometry(segLen + 0.06, 0.20, halfWidth * 2 + 0.18), jnMats.cedarWood, [xm, ym - 0.06, 0], [0, 0, pitch]);
        for (const rz of [-halfWidth + 0.12, halfWidth - 0.12]) {
          addMesh(g, new THREE.BoxGeometry(segLen + 0.05, 0.08, 0.12), jnMats.vermilionWood, [xm, ym + 0.86, rz], [0, 0, pitch]);
          addMesh(g, new THREE.BoxGeometry(segLen + 0.04, 0.06, 0.08), jnMats.oiledTeak, [xm, ym + 0.46, rz], [0, 0, pitch]);
          if (i % 2 === 0) {
            box(g, [0.14, 0.98, 0.14], [x0, y0 + 0.44, rz], jnMats.vermilionWood);
            box(g, [0.18, 0.07, 0.18], [x0, y0 + 0.95, rz], jnMats.goldPlaque);
          }
        }
      }
    } else {
      // 【形制 C & D：江南青石薄墩半圆月洞拱桥 + 重檐粉墙黛瓦烟雨廊桥】
      // 采用连续闭合双侧撞券石壁网格 + 圆弧石砌券筒拱腹（零阶梯漏缝、零桥台三角空隙，正中净高 4.48m 畅通画舫！）
      const segs = 22;
      const archLimit = 0.78;
      const crownIntrados = baseY + archRise - 0.36; // 4.50m 通航净空
      const intradosAtS = (s) => {
        const absS = Math.abs(s);
        if (absS >= archLimit) return -0.45;
        const a = clamp((s + archLimit) / (2 * archLimit), 0, 1);
        return 0.25 + Math.sin(a * Math.PI) * (crownIntrados - 0.25);
      };

      // 连续实腹撞券石壁（左右两侧严丝合缝贴合曲线拱券与斜坡桥面）
      const spPos = [], spUv = [], spIdx = [];
      for (const sideZ of [-1, 1]) {
        const zPlane = sideZ * (halfWidth - 0.04);
        const baseVert = spPos.length / 3;
        for (let i = 0; i <= segs; i++) {
          const s = (i / segs) * 2 - 1;
          const x = s * halfSpan;
          const topY = deckYAt(Math.abs(s)) - 0.08;
          const botY = Math.min(topY - 0.14, intradosAtS(s));
          spPos.push(x, botY, zPlane, x, topY, zPlane);
          spUv.push((s + 1) * 0.5, 0, (s + 1) * 0.5, 1);
          if (i > 0) {
            const c0 = baseVert + (i - 1) * 2, c1 = baseVert + i * 2;
            if (sideZ > 0) spIdx.push(c0, c1, c0 + 1, c1, c1 + 1, c0 + 1);
            else spIdx.push(c0, c0 + 1, c1, c1, c0 + 1, c1 + 1);
          }
        }
      }
      const spGeo = new THREE.BufferGeometry();
      spGeo.setAttribute('position', new THREE.Float32BufferAttribute(spPos, 3));
      spGeo.setAttribute('uv', new THREE.Float32BufferAttribute(spUv, 2));
      spGeo.setIndex(spIdx);
      spGeo.computeVertexNormals();
      addMesh(g, spGeo, jnMats.archVaultStone, [0, 0, 0]);

      // 圆弧石砌券筒拱腹与凸出锁口花岗石拱圈 + 拱顶吸水兽龙门石
      const archSegs = 20;
      for (let k = 0; k < archSegs; k++) {
        const a0 = k / archSegs, a1 = (k + 1) / archSegs;
        const s0 = -archLimit + a0 * 2 * archLimit;
        const s1 = -archLimit + a1 * 2 * archLimit;
        const x0 = s0 * halfSpan, x1 = s1 * halfSpan, xm = (x0 + x1) * 0.5;
        const iy0 = 0.25 + Math.sin(a0 * Math.PI) * (crownIntrados - 0.25);
        const iy1 = 0.25 + Math.sin(a1 * Math.PI) * (crownIntrados - 0.25);
        const im = (iy0 + iy1) * 0.5;
        const archPitch = Math.atan2(iy1 - iy0, x1 - x0);
        const archLen = Math.hypot(x1 - x0, iy1 - iy0);
        addMesh(g, new THREE.BoxGeometry(archLen + 0.08, 0.34, halfWidth * 2 + 0.22), jnMats.paleGranite, [xm, im + 0.06, 0], [0, 0, archPitch]);
      }
      for (const rz of [-halfWidth - 0.14, halfWidth + 0.14]) {
        box(g, [0.44, 0.48, 0.26], [0, crownIntrados + 0.12, rz], jnMats.whitePlaster);
      }

      for (let i = 0; i < segs; i++) {
        const s0 = (i / segs) * 2 - 1, s1 = ((i + 1) / segs) * 2 - 1, sm = (s0 + s1) * 0.5;
        const x0 = s0 * halfSpan, x1 = s1 * halfSpan, xm = (x0 + x1) * 0.5;
        const y0 = deckYAt(Math.abs(s0)), y1 = deckYAt(Math.abs(s1)), ym = (y0 + y1) * 0.5;
        const pitch = Math.atan2(y1 - y0, x1 - x0);
        const segLen = Math.hypot(x1 - x0, y1 - y0);

        addMesh(g, new THREE.BoxGeometry(segLen + 0.12, 0.26, halfWidth * 2 + 0.14), jnMats.bridgeStone, [xm, ym - 0.08, 0], [0, 0, pitch]);
        if (Math.abs(sm) > 0.12) {
          box(g, [segLen * 0.54, 0.075, halfWidth * 2 - 0.22], [xm, ym + 0.05, 0], jnMats.paleGranite);
        }

        // 雕花青石栏板与莲花望柱
        for (const rz of [-halfWidth + 0.12, halfWidth - 0.12]) {
          addMesh(g, new THREE.BoxGeometry(segLen * 0.88, 0.52, 0.12), jnMats.archVaultStone, [xm, ym + 0.36, rz], [0, 0, pitch]);
          addMesh(g, new THREE.BoxGeometry(segLen + 0.08, 0.09, 0.18), jnMats.paleGranite, [xm, ym + 0.68, rz], [0, 0, pitch]);
          if (i % 3 === 0) {
            box(g, [0.22, 0.92, 0.22], [x0, y0 + 0.44, rz], jnMats.whitePlaster);
            box(g, [0.28, 0.08, 0.28], [x0, y0 + 0.92, rz], jnMats.bridgeStone);
          }
        }
      }

      // 【形制 D：重檐粉墙黛瓦烟雨廊桥】桥顶加筑粉墙圆洞窗耳壁、朱漆廊柱、美人靠长椅、重檐歇山瓦顶与红纱宫灯！
      if (isRoofedGallery) {
        const topDeckY = baseY + archRise + 0.16;
        const headroom = avenueWidth ? 1.53 : 0;
        for (const px of [-3.8, -1.3, 1.3, 3.8]) {
          const py = deckYAt(Math.abs(px) / halfSpan);
          for (const pz of [-halfWidth + 0.24, halfWidth - 0.24]) {
            const colH = topDeckY + 2.58 + headroom - py;
            addMesh(g, new THREE.CylinderGeometry(0.105, 0.12, colH, 8), jnMats.vermilionWood, [px, py + colH * 0.5, pz]);
          }
        }
        // 两端粉白短山墙配黛瓦压脊，中开敞亮观景廊间
        for (const side of [-1, 1]) {
          for (const pz of [-halfWidth + 0.24, halfWidth - 0.24]) {
            box(g, [1.85, 1.95, 0.12], [side * 2.75, topDeckY + 1.12, pz], jnMats.whitePlaster);
            addMesh(g, new THREE.TorusGeometry(0.42, 0.055, 6, 16), jnMats.blackTile, [side * 2.75, topDeckY + 1.25, pz + Math.sign(pz) * 0.06], [0, Math.PI * 0.5, 0]);
          }
        }
        for (const pz of [-halfWidth + 0.26, halfWidth - 0.26]) {
          box(g, [7.9, 0.16, 0.34], [0, topDeckY + 0.42, pz], jnMats.vermilionWood);
          box(g, [7.9, 0.28, 0.08], [0, topDeckY + 0.78, pz + Math.sign(pz) * 0.14], jnMats.vermilionWood);
          box(g, [8.1, 0.22, 0.18], [0, topDeckY + headroom + 2.50, pz], jnMats.vermilionWood);
          addMesh(g, new THREE.SphereGeometry(0.18, 8, 6), wfMats.lanternCore ?? jnMats.silkCrimson, [0, topDeckY + headroom + 2.16, pz]);
        }
        roof(g, 10.2, halfWidth * 2 + 1.6, 1.42, [0, topDeckY + headroom + 2.64, 0], mats, jnMats.blackTile);
        roof(g, 6.0, halfWidth * 2 + 2.0, 1.75, [0, topDeckY + headroom + 3.68, 0], mats, jnMats.blackTile);
      }
    }

    bridges.push({
      x: bx,
      z: bz,
      yaw,
      ux: Math.cos(yaw),
      uz: -Math.sin(yaw),
      axis: Math.abs(Math.cos(yaw)) >= Math.abs(Math.sin(yaw)) ? 'x' : 'z',
      halfSpan,
      halfWidth,
      baseY,
      archRise,
      // Walk on the crown of the planks and treads.
      capHeight:timber?timber.capHeight:isGraniteTrapezoid?.067:.075,
      style,
      deckYAt,
    });
    spans.add(bridges.at(-1));
    registerParapets(bridges.at(-1),groundAt.collisionGuard,colliders);
  }

  // 窄巷桥顺应河道切线，车马桥顺应街道。
  for (const plan of allBridgePlans) {
    buildJiangnanBridge(plan.bx, plan.bz, plan.yaw, plan.style, plan.halfSpan, plan.halfWidth);
  }
  // 四门外接柔弯护城河石桥的双岸青石引道
  const sm4244 = evalJinxiSouthMoatZ(4244);
  const sm4328 = evalJinxiSouthMoatZ(4328);
  box(staticGroup, [22.0, 0.14, 6.4], [4091.5, 2.34, 1010], jnMats.bluestonePave);
  box(staticGroup, [westX + 5.5 - 4120.0, 0.16, 6.4], [(4120.0 + westX + 5.5) * 0.5, 2.36, 1010], jnMats.bluestonePave);
  box(staticGroup, [22.0, 0.14, 6.4], [4628.5, 2.34, 1010], jnMats.bluestonePave);
  box(staticGroup, [4600.0 - (eastX - 5.5), 0.16, 6.4], [(4600.0 + eastX - 5.5) * 0.5, 2.36, 1010], jnMats.bluestonePave);
  box(staticGroup, [6.4, 0.14, 16.0], [4244, 2.34, sm4244 + 17.0], jnMats.bluestonePave);
  box(staticGroup, [6.4, 0.16, Math.max(4, sm4244 - 9.0 - (southZ - 5.5))], [4244, 2.36, (sm4244 - 9.0 + southZ - 5.5) * 0.5], jnMats.bluestonePave);
  box(staticGroup, [6.4, 0.14, 16.0], [4328, 2.34, sm4328 + 17.0], jnMats.bluestonePave);
  box(staticGroup, [6.4, 0.16, Math.max(4, sm4328 - 9.0 - (southZ - 5.5))], [4328, 2.36, (sm4328 - 9.0 + southZ - 5.5) * 0.5], jnMats.bluestonePave);
  groundAt.addPavedZone?.(4078, westX + 6, 1005, 1015);
  groundAt.addPavedZone?.(eastX - 6, 4642, 1005, 1015);
  groundAt.addPavedZone?.(4239, 4249, southZ - 6, sm4244 + 26);
  groundAt.addPavedZone?.(4323, 4333, southZ - 6, sm4328 + 26);

  // 逐岛分段主干石板街路注册到 roads：严格在古桥引道与曲线水巷驳岸收束断开，100% 杜绝平铺石板路悬空跨越曲水！
  const isInsideAnyBridgeSpan = (px, pz) => spans.at(px,pz).some(br => {
    const dx = px - br.x, dz = pz - br.z;
    const along = Math.abs(dx * br.ux + dz * br.uz);
    const across = Math.abs(-dx * br.uz + dz * br.ux);
    return along < br.halfSpan - 0.35 && across < br.halfWidth + 0.95;
  });
  const addJinxiDryStreet = (ax, az, bx, bz, rWidth, meshName) => {
    const total = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(total / 2.0));
    let subSamples = [];
    const flushChain = () => {
      if (subSamples.length >= 2) {
        const segLen = Math.hypot(
          subSamples[subSamples.length - 1][0] - subSamples[0][0],
          subSamples[subSamples.length - 1][2] - subSamples[0][2],
        );
        if (segLen >= 3.2) {
          const roadMesh = ribbon(cityRoot, subSamples, rWidth, mats.flagstoneRoad ?? jnMats.bluestonePave);
          roadMesh.name = meshName;
          roads.push({ mesh: roadMesh, samples: subSamples, width: rWidth });
        }
      }
      subSamples = [];
    };
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const px = THREE.MathUtils.lerp(ax, bx, u);
      const pz = THREE.MathUtils.lerp(az, bz, u);
      const g = groundAt(px, pz);
      if (g < 1.72 || isInsideAnyBridgeSpan(px, pz)) {
        flushChain();
      } else {
        subSamples.push([px, Math.max(2.35, g) + 0.045, pz]);
      }
    }
    flushChain();
  };

  for (const [zRoad, xStart, xEnd] of [
    [848, 4138, 4412],
    [848, 4540, 4582],
    [871.5, 4442, 4508], // 尚書第南临水正门青石街沿
    [926, 4308, 4589.653],
    [942.0, 4216, 4272], // 平江知州牙城宣化门南广场前街
    [980, 4138, 4582],
    [1010, 4128, 4236],
    [1010, 4484, 4592],
    [1040, 4138, 4582],
    [1094, 4138, 4182],
    [1094, 4348, 4460],
    [1123.5, 4438, 4508], // 锦溪府学文庙万仞宫墙与棂星门南广场街沿
    [1077.2, 4204, 4348],
    [1195.0, 4204, 4348],
    [1195.2, 4438, 4512], // 太師第南临城垣乌头大门前街
    [1172, 4138, 4202],
    [1172, 4348, 4412],
    [1172, 4540, 4582],
    [782, 4212, 4508],
  ]) {
    addJinxiDryStreet(xStart, zRoad, xEnd, zRoad, [782,980,1040].includes(zRoad) ? 8.7 : 4.2, 'jinxi-water-city-street');
  }
  addJinxiDryStreet(4130.374,926,4158,926,2.496,'jinxi-west-lane');
  for (const [xRoad, zStart, zEnd, rWidth] of [
    [4158, 824, 1196, 3.6],
    [4204.2, 1077, 1195, 3.8],
    [4244, 816, 872, 4.0],
    [4244, 940, 998, 4.2],
    [4244, 1022, 1076, 4.0],
    [4328, 762, 1076, 4.4],
    [4347.5, 1077, 1195, 4.0],
    [4394, 824, 1196, 3.8],
    [4464, 868, 942, 3.8],
    [4482, 966, 1072, 3.8],
    [4440, 1078, 1195, 3.8],
    [4562, 824, 1196, 3.6],
  ]) {
    addJinxiDryStreet(xRoad, zStart, xRoad, zEnd, rWidth, 'jinxi-water-city-main-avenue');
  }
  groundAt.collisionGuard?.syncRoads();

  // ============================================================================
  yield [0.35, '正在修建州府与烟雨湖畔的园林'];
  // 4. 《平江图》规制坐北朝南「平江知州府牙城子城」、钟鼓楼、坐北朝南「锦溪府学文庙」+ 达官显贵甲第与三十六岛坊楼阁！
  // ============================================================================
  // 中央水心荡北侧岛坊对称「临水晨钟楼」与「临水暮鼓楼」（严格坐北朝南 yaw=0！）
  if (buildSongBellOrDrumTower({
    parent: staticGroup,
    x: 4401.0,
    z: 970.5,
    yaw: 0,
    kind: 'bell',
    mats,
    groundAt,
    colliders,
    builders: { roof },
  })) totalBuildings++;

  if (buildSongBellOrDrumTower({
    parent: staticGroup,
    x: 4319.0,
    z: 970.5,
    yaw: 0,
    kind: 'drum',
    mats,
    groundAt,
    colliders,
    builders: { roof },
  })) totalBuildings++;

  // 西北内坊《平江图》三路合院规制「平江知州府牙城子城」（严格坐北朝南 yaw=0！青砖雉堞子城满铺全坊，南正中辟宣化门对跨河石桥，中路仪门/戒石坊/重檐设厅/清风楼，西路六曹架阁库，东路东花厅荷池水榭假山！）
  const prefecturalYamen = buildPrefecturalSubCitadelYamen({
    parent: staticGroup,
    figureParent: cityRoot,
    x: 4244.0,
    z: 917.8,
    yaw: 0,
    scale: 0.94,
    mats,
    groundAt,
    colliders,
    seed: 4201,
  });
  if (prefecturalYamen) totalBuildings += 8;

  // 东南文昌坊「锦溪府学文庙」（严格坐北朝南 yaw=0！三开间洞开棂星门楼、礼门义路、万仞宫墙南广场、半月泮池状元桥、可步入大成殿与尊经阁！）
  const jinxiWenmiao = buildSongConfucianTemple({
    parent: staticGroup,
    x: 4482.0,
    z: 1099.2,
    yaw: 0,
    scale: 0.78,
    mats,
    groundAt,
    colliders,
    builders: {
      roof,
      pine: (_grp, wx, wy, wz, sc, m) => pine?.(cityRoot, wx, wy, wz, sc, m, branches),
    },
  });
  if (jinxiWenmiao) totalBuildings += 4;

  // Derive both fire walls and shop fittings from the actual house frame.
  // A fixed offset used to leave the gable freestanding in the next lane.
  function finishJinxiHouse(rec,idx,hasSign) {
    const gable=idx%2===0;
    if(!gable&&!hasSign)return;
    const g=new THREE.Group();
    g.position.copy(rec.group.position);
    g.rotation.copy(rec.group.rotation);
    g.scale.copy(rec.group.scale);
    staticGroup.add(g);
    const h=rec.metrics.wallHeight;
    if(gable) {
      // The short house has two stone cheeks at ±2.04. Seat the other
      // pair against the plaster, inside the same 4.6 × 3.6 foundation.
      const x=rec.variant===4?2.04:2.144;
      for(const side of [-x,x]){
        const courses=[[-1.18,h+.845],[0,h+1.448],[1.18,h+.732]];
        for(const [z,top] of courses){
          box(g,[.244,top,1.18],[side,top*.5,z],jnMats.whitePlaster);
          box(g,[.292,.108,1.205],[side,top+.054,z],jnMats.graniteQuay);
          box(g,[.368,.094,1.292],[side,top+.154,z],jnMats.blackTile);
        }
      }
    }
    if(!hasSign)return;
    const scale=g.scale.x;
    const plaqueMat=lmSignMats.plaqueShopSet[idx%lmSignMats.plaqueShopSet.length];
    const bannerMat=lmSignMats.bannerShopSet[idx%lmSignMats.bannerShopSet.length];
    box(g,[1.51,.456,.161],[0,h-.44,1.655],jnMats.oiledTeak);
    box(g,[1.38,.358,.045],[0,h-.44,1.752],plaqueMat);
    const u=(rec.variant===4?1.58:1.914)*(gable?1:-1);
    const top=h-.167;
    const drop=Math.min(.99,top-2.105/scale);
    box(g,[.092,.657,.139],[u,top-.239,1.635],jnMats.oiledTeak);
    box(g,[.072,.079,1.17],[u,top,2.175],jnMats.oiledTeak);
    if(drop>.21)box(g,[.474,drop,.024],[u,top-drop*.5,2.706],bannerMat);
  }

  // 中央水心荡四角「烟雨飞虹四大名楼」（4F~5F 江南重檐飞阁，稳坐有机莲叶水心荡四隅干岸！）+ 四道凌波跨河「拱形天桥」！
  const km = getSongArchKitMaterials();
  const centralGrandTowerCoords = [
    [4337.0, 991.4, Math.PI * 0.5, 5, 401],
    [4383.0, 991.4, -Math.PI * 0.5, 5, 402],
    [4337.0, 1028.6, Math.PI * 0.5, 4, 403],
    [4383.0, 1028.6, -Math.PI * 0.5, 4, 404],
  ];
  {
    const builtTowers = centralGrandTowerCoords.map(([tx, tz, tyaw, tstories, tseed]) => {
      const baseY = Math.max(2.34, groundAt(tx, tz));
      // 水际整石驳岸护基深扎河床，稳托百尺崇楼
      box(staticGroup, [12.6, baseY + 1.4, 11.2], [tx, (baseY - 1.4) * 0.5, tz], jnMats.graniteQuay);
      const t = buildSongGrandTower({
        guard: groundAt.collisionGuard,
        parent: staticGroup,
        x: tx,
        y: baseY,
        z: tz,
        yaw: tyaw,
        stories: tstories,
        width: tstories === 5 ? 10.4 : 9.8,
        depth: tstories === 5 ? 8.8 : 8.4,
        style: 'jiangnan',
        roof,
        mats,
        colliders,
        seed: tseed,
      });
      groundAt.collisionGuard?.registerObstacle({
        x: tx,
        z: tz,
        width: (tstories===5?10.4:9.8)+2.12,
        depth: (tstories===5?8.8:8.4)+2.12,
        yaw: tyaw,
        kind: 'grand-tower',
        ref: t.group,
      });
      totalBuildings++;
      multiStoryCount++;
      return t;
    });

    const [tNW, tNE, tSW, tSE] = builtTowers;
    const skyDeckEW = Math.min(tNW.floorY[2], tNE.floorY[2]);
    const skyDeckSouth = Math.min(tSW.floorY[2], tSE.floorY[2]);
    // 1) 北跨中央御河拱形天桥
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [4337.0 + 4.2, 991.4],
      p1: [4383.0 - 4.2, 991.4],
      deckY: skyDeckEW,
      archRise: 2.85,
      width: 3.4,
      withPavilion: true,
      tileMat: km.greyTile,
      roof,
      mats,
      colliders,
    });
    // 2) 南跨中央御河拱形天桥
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [4337.0 + 4.1, 1028.6],
      p1: [4383.0 - 4.1, 1028.6],
      deckY: skyDeckSouth,
      archRise: 2.75,
      width: 3.4,
      withPavilion: true,
      tileMat: km.greyTile,
      roof,
      mats,
      colliders,
    });
    // 3) 西跨水心荡烟波拱形天桥（桥洞净高 > 11m，丝竹画舫与乌篷船从容穿行！）
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [4337.0, 991.4 + 4.4],
      p1: [4337.0, 1028.6 - 4.2],
      deckY: Math.min(tNW.floorY[2], tSW.floorY[2]),
      archRise: 3.05,
      width: 3.2,
      withPavilion: true,
      tileMat: km.greyTile,
      roof,
      mats,
      colliders,
    });
    // 4) 东跨水心荡烟波拱形天桥
    buildSongArchedSkybridge({
      parent: staticGroup,
      p0: [4383.0, 991.4 + 4.4],
      p1: [4383.0, 1028.6 - 4.2],
      deckY: Math.min(tNE.floorY[2], tSE.floorY[2]),
      archRise: 3.05,
      width: 3.2,
      withPavilion: true,
      tileMat: km.greyTile,
      roof,
      mats,
      colliders,
    });
  }

  // ============================================================================
  // 4b. 锦溪四坊合抱宏阔园林大湖「烟雨翠湖 + 蓬莱烟雨洲 + 小瀛洲翠屿 + 烟雨水榭 + 双九曲桥 + 荷风画舫」
  //     （135.5m × 110m 城内烟波大湖，繁体从右至左匾额：「煙雨閣」「醉月亭」「煙雨水榭」）
  // ============================================================================
  const innerLakeCenter = JINXI_INNER_LAKE_CENTER;
  {
    const lakeGroup = new THREE.Group();
    lakeGroup.name = 'jinxi-inner-yanyu-lake';
    staticGroup.add(lakeGroup);

    // 1) 有机多湾江南湖岸雕栏条石驳岸（严格复用 evalJinxiInnerLakePt，留出弯曲纵横运河四道通航水口！）
    const evalLakePerimeterPt = u => evalJinxiInnerLakePt(u * TAU);
    const rimSegs = 96;
    for (let s = 0; s < rimSegs; s++) {
      const [xA, zA] = evalLakePerimeterPt(s / rimSegs);
      const [xB, zB] = evalLakePerimeterPt((s + 1) / rimSegs);
      const mx = (xA + xB) * 0.5;
      const mz = (zA + zB) * 0.5;
      // 留出四道蜿蜒运河穿湖通航口（沿实际弯曲河中心线动态退让！）
      if (Math.abs(mx - evalJinxiLongCanalX(1, mz)) < evalJinxiLongCanalHalfW(1, mz) + 1.1 && (mz < 1094 || mz > 1178)) continue;
      if (Math.abs(mz - evalJinxiCrossCanalZ(4, mx)) < evalJinxiCrossCanalHalfW(4, mx) + 1.1 && (mx < 4220 || mx > 4330)) continue;
      const segLen = Math.hypot(xB - xA, zB - zA) + 0.34;
      const yaw = Math.atan2(xB - xA, zB - zA);
      const shoreY = 2.34;
      addMesh(lakeGroup, new THREE.BoxGeometry(1.65, shoreY + 1.55, segLen), jnMats.graniteQuay, [mx, (shoreY - 1.55) * 0.5, mz], [0, yaw, 0]);
      addMesh(lakeGroup, new THREE.BoxGeometry(1.86, 0.22, segLen + 0.10), jnMats.bridgeStone, [mx, shoreY + 0.08, mz], [0, yaw, 0]);
      quayStrips.add(mx,mz,1.86,segLen+.1,yaw,shoreY+.19);
      const nearNorthBridge = Math.abs(mx - 4250.0) < 2.8 && mz < 1086;
      const nearSouthBridge = Math.abs(mx - 4322.0) < 2.6 && mz > 1186;
      const nearEastXie = mx > 4339 && Math.abs(mz - 1104.0) < 6.4;
      if (!nearNorthBridge && !nearSouthBridge && !nearEastXie && s % 8 !== 3) {
        quayStrips.rail(mx,mz,.14,segLen*.9,yaw,shoreY+.18,shoreY+.72);
        addMesh(lakeGroup, new THREE.BoxGeometry(0.14, 0.54, segLen * 0.90), jnMats.bridgeStone, [mx, shoreY + 0.45, mz], [0, yaw, 0]);
      }
    }
    // 四岸白麻石实心亲水画舫埠头踏跺（底座深扎湖底，绝无悬空薄片！）
    for (const [stX, stZ, dxStep, dzStep] of [
      [4274.0, 1082.0, 0, 1],
      [4232.0, 1189.8, 0, -1],
      [4209.2, 1108.0, 1, 0],
      [4342.4, 1156.0, -1, 0],
    ]) {
      const yaw = dxStep !== 0 ? Math.PI * 0.5 : 0;
      for (let st = 1; st <= 4; st++) {
        const stepTop = 2.40 - st * 0.44;
        const stepH = stepTop + 0.95;
        addMesh(
          lakeGroup,
          new THREE.BoxGeometry(3.4, stepH, 0.54),
          jnMats.bridgeStone,
          [stX + dxStep * st * 0.46, stepTop - stepH * 0.5, stZ + dzStep * st * 0.46],
          [0, yaw, 0],
        );
      }
    }

    // 2) 北部主岛「烟雨蓬莱洲」(4250, 1106) 青石叠岸、太湖石峰、翠竹垂柳与重檐歇山「煙雨閣」
    const ixMain = 4250.0, izMain = 1106.0;
    const isleY = Math.max(2.30, groundAt(ixMain, izMain));
    const isleRimSegs = 32;
    for (let s = 0; s < isleRimSegs; s++) {
      const a0 = (s / isleRimSegs) * TAU;
      const a1 = ((s + 1) / isleRimSegs) * TAU;
      const xA = ixMain + Math.cos(a0) * 15.2, zA = izMain + Math.sin(a0) * 10.8;
      const xB = ixMain + Math.cos(a1) * 15.2, zB = izMain + Math.sin(a1) * 10.8;
      const mx = (xA + xB) * 0.5, mz = (zA + zB) * 0.5;
      const segLen = Math.hypot(xB - xA, zB - zA) + 0.28;
      const yaw = Math.atan2(xB - xA, zB - zA);
      addMesh(lakeGroup, new THREE.BoxGeometry(1.35, isleY + 1.45, segLen), jnMats.graniteQuay, [mx, (isleY - 1.45) * 0.5, mz], [0, yaw, 0]);
      addMesh(lakeGroup, new THREE.BoxGeometry(1.52, 0.20, segLen + 0.08), jnMats.bridgeStone, [mx, isleY + 0.06, mz], [0, yaw, 0]);
    }
    quayStrips.add(ixMain,izMain,30.4,21.6,0,isleY+.16,'island');
    // 填平湖心岛驳岸内侧饱满芳草土丘，与花岗压顶石齐平，彻底消除“下陷石浴盆”！
    const mainIsleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.04, 1.45, 32), mats.grass ?? mats.earth);
    mainIsleCap.scale.set(14.7, 1, 10.3);
    mainIsleCap.position.set(ixMain, isleY - 0.60, izMain);
    mainIsleCap.receiveShadow = true;
    lakeGroup.add(mainIsleCap);

    const pavG = new THREE.Group();
    pavG.position.set(ixMain, isleY, izMain + 0.8);
    lakeGroup.add(pavG);
    addMesh(pavG, new THREE.BoxGeometry(9.6, 0.64, 7.4), jnMats.bridgeStone, [0, 0.32, 0]);
    const pY1 = 0.64;
    const h1 = 2.92;
    for (const px of [-3.9, -1.3, 1.3, 3.9]) {
      for (const pz of [-2.9, 2.9]) {
        addMesh(pavG, new THREE.CylinderGeometry(0.14, 0.16, h1, 10), km.vermilion, [px, pY1 + h1 * 0.5, pz]);
        addMesh(pavG, new THREE.CylinderGeometry(0.22, 0.26, 0.16, 10), jnMats.bridgeStone, [px, pY1 + 0.08, pz]);
      }
    }
    addMesh(pavG, new THREE.BoxGeometry(7.9, 0.44, 0.14), km.vermilion, [0, pY1 + 0.26, 2.9]);
    addMesh(pavG, new THREE.BoxGeometry(2.8, 0.44, 0.14), km.vermilion, [-2.55, pY1 + 0.26, -2.9]);
    addMesh(pavG, new THREE.BoxGeometry(2.8, 0.44, 0.14), km.vermilion, [2.55, pY1 + 0.26, -2.9]);
    for (const sx of [-3.9, 3.9]) {
      addMesh(pavG, new THREE.BoxGeometry(0.14, 0.44, 5.8), km.vermilion, [sx, pY1 + 0.26, 0]);
    }
    addDougongBracketRow(pavG, { width: 8.1, depth: 6.0, y: pY1 + h1 + 0.12, countX: 6, countZ: 4, scale: 0.90 });
    const waistRoof = getCurvedXieshanRoofGeometries(11.2, 8.8, 1.48);
    addMesh(pavG, waistRoof.tileGeom, jnMats.blackTile, [0, pY1 + h1 + 0.22, 0]);
    addMesh(pavG, waistRoof.trimGeom, km.cypressDark, [0, pY1 + h1 + 0.22, 0]);

    const pY2 = pY1 + h1 + 0.90;
    const h2 = 2.42;
    addMesh(pavG, new THREE.BoxGeometry(6.6, 0.24, 5.0), km.cedarWarm, [0, pY2, 0]);
    for (const px of [-2.75, 0, 2.75]) {
      for (const pz of [-2.05, 2.05]) {
        addMesh(pavG, new THREE.CylinderGeometry(0.115, 0.13, h2, 8), km.vermilion, [px, pY2 + h2 * 0.5, pz]);
      }
    }
    addMesh(pavG, new THREE.BoxGeometry(5.6, 0.48, 0.11), km.vermilion, [0, pY2 + 0.28, 2.05]);
    addMesh(pavG, new THREE.BoxGeometry(5.6, 0.48, 0.11), km.vermilion, [0, pY2 + 0.28, -2.05]);
    addDougongBracketRow(pavG, { width: 5.8, depth: 4.3, y: pY2 + h2 + 0.10, countX: 5, countZ: 4, scale: 0.80 });
    const topRoof = getCurvedXieshanRoofGeometries(8.8, 7.0, 1.78);
    addMesh(pavG, topRoof.tileGeom, jnMats.blackTile, [0, pY2 + h2 + 0.18, 0]);
    addMesh(pavG, topRoof.trimGeom, km.cypressDark, [0, pY2 + h2 + 0.18, 0]);
    // 繁体自右向左描金横匾「煙雨閣」（南北双面悬挂）
    addMesh(pavG, new THREE.BoxGeometry(1.96, 0.56, 0.10), lmSignMats.plaqueYanyuPavilion, [0, pY1 + h1 - 0.18, -3.02]);
    addMesh(pavG, new THREE.BoxGeometry(1.96, 0.56, 0.10), lmSignMats.plaqueYanyuPavilion, [0, pY1 + h1 - 0.18, 3.02]);

    addCraggyCliffBoulders(lakeGroup, ixMain - 9.8, isleY + 0.35, izMain - 1.8, { count: 5, spreadX: 2.0, spreadZ: 1.5, scale: 1.38, seed: 4244 });
    addCraggyCliffBoulders(lakeGroup, ixMain + 9.6, isleY + 0.35, izMain + 2.2, { count: 4, spreadX: 1.8, spreadZ: 1.4, scale: 1.26, seed: 4249 });
    addSongBambooClump(cityRoot, ixMain + 8.6, izMain - 3.6, 4251, mats, groundAt, 0.92);
    addSongBambooClump(cityRoot, ixMain - 8.4, izMain + 3.8, 4257, mats, groundAt, 0.86);
    if (pine) pine(cityRoot, ixMain - 10.6, isleY - 0.04, izMain + 1.4, 1.06, mats, branches);
    const isleLady = buildSongFigure({ role: 'lady', scale: 0.98, seed: 4261 });
    isleLady.position.set(ixMain - 1.4, isleY + pY1, izMain - 1.6);
    isleLady.rotation.y = Math.PI;
    cityRoot.add(isleLady);
    const isleScholar = buildSongFigure({ role: 'scholar', scale: 0.98, seed: 4262 });
    isleScholar.position.set(ixMain + 1.3, isleY + pY1, izMain - 1.6);
    isleScholar.rotation.y = -Math.PI * 0.75;
    cityRoot.add(isleScholar);

    // 3) 东南副岛「小瀛洲翠屿」(4322, 1164) 叠石驳岸与飞檐歇山「醉月亭」
    const ixSub = 4322.0, izSub = 1164.0;
    const subY = Math.max(2.28, groundAt(ixSub, izSub));
    const subSegs = 24;
    for (let s = 0; s < subSegs; s++) {
      const a0 = (s / subSegs) * TAU;
      const a1 = ((s + 1) / subSegs) * TAU;
      const xA = ixSub + Math.cos(a0) * 9.4, zA = izSub + Math.sin(a0) * 7.8;
      const xB = ixSub + Math.cos(a1) * 9.4, zB = izSub + Math.sin(a1) * 7.8;
      const mx = (xA + xB) * 0.5, mz = (zA + zB) * 0.5;
      const segLen = Math.hypot(xB - xA, zB - zA) + 0.24;
      const yaw = Math.atan2(xB - xA, zB - zA);
      addMesh(lakeGroup, new THREE.BoxGeometry(1.22, subY + 1.38, segLen), jnMats.graniteQuay, [mx, (subY - 1.38) * 0.5, mz], [0, yaw, 0]);
      addMesh(lakeGroup, new THREE.BoxGeometry(1.38, 0.18, segLen + 0.06), jnMats.bridgeStone, [mx, subY + 0.06, mz], [0, yaw, 0]);
    }
    quayStrips.add(ixSub,izSub,18.8,15.6,0,subY+.15,'island');
    const subIsleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.04, 1.40, 24), mats.grass ?? mats.earth);
    subIsleCap.scale.set(8.9, 1, 7.3);
    subIsleCap.position.set(ixSub, subY - 0.58, izSub);
    subIsleCap.receiveShadow = true;
    lakeGroup.add(subIsleCap);
    const kioskG = new THREE.Group();
    kioskG.position.set(ixSub, subY, izSub - 0.6);
    lakeGroup.add(kioskG);
    addMesh(kioskG, new THREE.BoxGeometry(5.6, 0.50, 5.6), jnMats.bridgeStone, [0, 0.25, 0]);
    const ky1 = 0.50, kh = 2.62;
    for (const px of [-2.2, 2.2]) {
      for (const pz of [-2.2, 2.2]) {
        addMesh(kioskG, new THREE.CylinderGeometry(0.115, 0.13, kh, 10), km.vermilion, [px, ky1 + kh * 0.5, pz]);
        addMesh(kioskG, new THREE.CylinderGeometry(0.19, 0.23, 0.14, 10), jnMats.bridgeStone, [px, ky1 + 0.07, pz]);
      }
    }
    for (const sx of [-2.2, 2.2]) addMesh(kioskG, new THREE.BoxGeometry(0.13, 0.40, 4.4), km.vermilion, [sx, ky1 + 0.24, 0]);
    addMesh(kioskG, new THREE.BoxGeometry(4.4, 0.40, 0.13), km.vermilion, [0, ky1 + 0.24, -2.2]);
    addDougongBracketRow(kioskG, { width: 4.6, depth: 4.6, y: ky1 + kh + 0.10, countX: 4, countZ: 4, scale: 0.80 });
    const kioskRoof = getCurvedXieshanRoofGeometries(7.2, 7.2, 1.65);
    addMesh(kioskG, kioskRoof.tileGeom, jnMats.blackTile, [0, ky1 + kh + 0.18, 0]);
    addMesh(kioskG, kioskRoof.trimGeom, km.cypressDark, [0, ky1 + kh + 0.18, 0]);
    addMesh(kioskG, new THREE.BoxGeometry(1.56, 0.48, 0.09), lmSignMats.plaqueZuiyueKiosk, [0, ky1 + kh - 0.16, 2.32]);
    addCraggyCliffBoulders(lakeGroup, ixSub - 5.4, subY + 0.30, izSub + 1.8, { count: 3, spreadX: 1.3, spreadZ: 1.1, scale: 1.18, seed: 4322 });
    addSongBambooClump(cityRoot, ixSub + 5.2, izSub - 2.0, 4329, mats, groundAt, 0.80);
    const subScholar = buildSongFigure({ role: 'scholar', scale: 0.97, seed: 4331 });
    subScholar.position.set(ixSub - 0.6, subY + ky1, izSub - 1.2);
    subScholar.rotation.y = Math.PI * 0.85;
    cityRoot.add(subScholar);

    // 4) 东岸随自然弯弧湖堤顺切线凌波观荷「煙雨水榭」（动态贴合 evalJinxiInnerLakePt 弧岸，木桩探入碧波零歪斜压堤！）
    {
      const xieG = new THREE.Group();
      const xieTheta = -0.32;
      const [sx0, sz0] = evalJinxiInnerLakePt(xieTheta);
      const [sxA, szA] = evalJinxiInnerLakePt(xieTheta - 0.06);
      const [sxB, szB] = evalJinxiInnerLakePt(xieTheta + 0.06);
      const tx = sxB - sxA, tz = szB - szA;
      const tLen = Math.hypot(tx, tz) || 1;
      let inNx = -tz / tLen, inNz = tx / tLen;
      if (inNx * (JINXI_INNER_LAKE_CENTER.x - sx0) + inNz * (JINXI_INNER_LAKE_CENTER.z - sz0) < 0) {
        inNx = -inNx; inNz = -inNz;
      }
      const xieX = sx0 + inNx * 2.15;
      const xieZ = sz0 + inNz * 2.15;
      const xieY = 2.42;
      xieG.position.set(xieX, xieY, xieZ);
      xieG.rotation.y = Math.atan2(inNx, inNz);
      lakeGroup.add(xieG);
      addMesh(xieG, new THREE.BoxGeometry(10.2, 0.30, 6.2), jnMats.cedarWood, [0, 0, 0]);
      for (const px of [-4.2, -1.4, 1.4, 4.2]) {
        for (const pz of [-2.4, 0.2, 2.4]) {
          addMesh(xieG, new THREE.CylinderGeometry(0.13, 0.15, xieY + 1.35, 8), wfMats.wetMossTimber, [px, -(xieY + 1.35) * 0.5, pz]);
        }
      }
      const xh = 2.68;
      for (const px of [-4.2, -1.4, 1.4, 4.2]) {
        for (const pz of [-2.3, 2.3]) {
          addMesh(xieG, new THREE.CylinderGeometry(0.12, 0.135, xh, 10), km.vermilion, [px, 0.15 + xh * 0.5, pz]);
        }
      }
      addMesh(xieG, new THREE.BoxGeometry(8.4, 0.44, 0.13), km.vermilion, [0, 0.38, 2.35]);
      for (const sx of [-4.2, 4.2]) addMesh(xieG, new THREE.BoxGeometry(0.13, 0.44, 4.7), km.vermilion, [sx, 0.38, 0]);
      addDougongBracketRow(xieG, { width: 8.6, depth: 4.8, y: 0.15 + xh + 0.10, countX: 6, countZ: 4, scale: 0.84 });
      const xieRoof = getCurvedXieshanRoofGeometries(11.0, 7.2, 1.48);
      addMesh(xieG, xieRoof.tileGeom, jnMats.blackTile, [0, 0.15 + xh + 0.18, 0]);
      addMesh(xieG, xieRoof.trimGeom, km.cypressDark, [0, 0.15 + xh + 0.18, 0]);
      addMesh(xieG, new THREE.BoxGeometry(2.24, 0.54, 0.10), lmSignMats.plaqueYanyuXie, [0, 0.15 + xh - 0.16, 2.46]);
      addMesh(xieG, new THREE.BoxGeometry(2.24, 0.54, 0.10), lmSignMats.plaqueYanyuXie, [0, 0.15 + xh - 0.16, -2.46]);
      quayStrips.add(xieX,xieZ,9.2,9.2,0,xieY+.15);
    }

    // 5) 南北双座「九曲白麻石桥」（北岸七折通烟雨蓬莱洲，南岸五折通小瀛洲翠屿，全量注册入 quayStrips！）
    const buildZigzagLakeBridge = (pts, zigDeckY = 2.52) => {
      for (let i = 1; i < pts.length; i++) {
        const [ax, az] = pts[i - 1];
        const [bx, bz] = pts[i];
        const mx = (ax + bx) * 0.5, mz = (az + bz) * 0.5;
        const segL = Math.hypot(bx - ax, bz - az) + 0.36;
        const yaw = Math.atan2(bx - ax, bz - az);
        addMesh(lakeGroup, new THREE.BoxGeometry(2.25, 0.24, segL), jnMats.bridgeStone, [mx, zigDeckY, mz], [0, yaw, 0]);
        for (const side of [-0.98, 0.98]) {
          const rx = mx + Math.cos(yaw) * side;
          const rz = mz - Math.sin(yaw) * side;
          addMesh(lakeGroup, new THREE.BoxGeometry(0.11, 0.54, segL), jnMats.bridgeStone, [rx, zigDeckY + 0.36, rz], [0, yaw, 0]);
        }
        addMesh(lakeGroup, new THREE.CylinderGeometry(0.22, 0.26, zigDeckY + 1.4, 8), jnMats.graniteQuay, [bx, (zigDeckY - 1.4) * 0.5, bz]);
        addMesh(lakeGroup, new THREE.SphereGeometry(0.14, 8, 6), jnMats.bridgeStone, [bx - 0.98, zigDeckY + 0.72, bz]);
        addMesh(lakeGroup, new THREE.SphereGeometry(0.14, 8, 6), jnMats.bridgeStone, [bx + 0.98, zigDeckY + 0.72, bz]);
        quayStrips.add(mx,mz,2.25,segL,yaw,zigDeckY+.12,'span');
      }
    };
    buildZigzagLakeBridge([
      [4250.0, 1080.2],
      [4246.8, 1083.0],
      [4252.8, 1085.8],
      [4247.2, 1088.8],
      [4252.6, 1091.8],
      [4250.0, 1095.2],
    ], 2.52);
    buildZigzagLakeBridge([
      [4322.0, 1191.2],
      [4319.0, 1186.6],
      [4324.8, 1181.8],
      [4319.4, 1177.0],
      [4322.0, 1172.2],
    ], 2.50);

    // 6) 自然群落分片写实 3D 荷塘（浮水蜡质荷叶 + 挺水立叶 + 三重粉白莲瓣金蕊莲蓬 + 尖头花苞，严让 x=4296 / z=1136 通航水道与画舫泊位！）
    const bargeAvoid = [
      [4224.0, 1106.0], [4276.0, 1108.0], [4246.0, 1164.0], [4318.0, 1114.0],
      [4222.0, 1152.0], [4274.0, 1176.0], [4334.0, 1148.0],
    ];
    populateOrganicLotusDrifts({
      root: cityRoot,
      groundAt,
      maxGround: -0.26,
      seedBase: 4610,
      avoidFn: (px, pz) => {
        if (Math.abs(px - 4296.0) < 8.6 || Math.abs(pz - 1136.0) < 8.4) return true;
        if (bargeAvoid.some(([bx, bz]) => Math.hypot(px - bx, pz - bz) < 6.8)) return true;
        if (Math.abs(px - 4250.0) < 4.8 && pz < 1096) return true;
        if (Math.abs(px - 4322.0) < 4.5 && pz > 1171) return true;
        if (px > 4334 && Math.abs(pz - 1104.0) < 7.5) return true;
        return false;
      },
      coves: [
        { cx: 4218.5, cz: 1092.5, rx: 12.5, rz: 9.5, padCount: 56, bloomRatio: 0.44, whiteRatio: 0.28 },
        { cx: 4233.0, cz: 1121.0, rx: 14.0, rz: 9.2, padCount: 62, bloomRatio: 0.46, whiteRatio: 0.34 },
        { cx: 4268.5, cz: 1094.0, rx: 13.5, rz: 9.0, padCount: 58, bloomRatio: 0.42, whiteRatio: 0.25 },
        { cx: 4268.0, cz: 1122.0, rx: 13.0, rz: 8.8, padCount: 54, bloomRatio: 0.45, whiteRatio: 0.30 },
        { cx: 4316.0, cz: 1094.5, rx: 12.5, rz: 9.0, padCount: 52, bloomRatio: 0.44, whiteRatio: 0.36 },
        { cx: 4219.0, cz: 1174.0, rx: 13.5, rz: 11.5, padCount: 64, bloomRatio: 0.46, whiteRatio: 0.26 },
        { cx: 4258.5, cz: 1152.0, rx: 14.5, rz: 9.5, padCount: 62, bloomRatio: 0.42, whiteRatio: 0.32 },
        { cx: 4256.0, cz: 1181.5, rx: 15.0, rz: 8.8, padCount: 58, bloomRatio: 0.45, whiteRatio: 0.30 },
        { cx: 4310.0, cz: 1154.0, rx: 10.5, rz: 8.5, padCount: 46, bloomRatio: 0.48, whiteRatio: 0.35 },
        { cx: 4336.5, cz: 1176.5, rx: 10.0, rz: 10.5, padCount: 48, bloomRatio: 0.44, whiteRatio: 0.28 },
      ],
    });
  }

  // 锦溪州城「烟雨绮罗楼（青楼彩馆）」「锦溪瓦舍勾栏」与两座全坊规制达官显贵大宅「尚書第」「太師第」（全部严格坐北朝南 yaw=0！）
  const jinxiPleasurePavilion = buildSongPleasurePavilion({
    parent: staticGroup,
    figureParent: cityRoot,
    x: 4448.5,
    z: 907.5,
    yaw: 0,
    scale: 0.78,
    mats,
    groundAt,
    colliders,
    seed: 4901,
  });
  if (jinxiPleasurePavilion) totalBuildings += 3;

  const jinxiWasheTheater = buildSongWasheTheater({
    parent: staticGroup,
    figureParent: cityRoot,
    x: 4266.0,
    z: 836.2,
    yaw: 0,
    scale: 0.78,
    mats,
    groundAt,
    colliders,
    seed: 4917,
  });
  if (jinxiWasheTheater) totalBuildings += 2;

  const jinxiGentryManors = [];
  yield [0.52, '正在搭建沿河宅院与坊市'];
  // 1) 城内达官显贵四进加东路私家山水园林甲第：「尚書第」(东北大坊) 与 「太師第」(东南大坊)，严格坐北朝南 yaw=0！
  for (const [aIdx, [ax, az, ascale, titleVariant]] of [
    [4478.0, 847.2, 0.94, 0],
    [4482.0, 1175.8, 0.88, 1],
  ].entries()) {
    const mansion = buildUrbanAristocratMansion({
      parent: staticGroup,
      figureParent: cityRoot,
      x: ax,
      z: az,
      yaw: 0,
      scale: ascale,
      titleVariant,
      mats,
      groundAt,
      colliders,
      seed: 4920 + aIdx * 23,
    });
    if (mansion) {
      jinxiGentryManors.push(mansion);
      totalBuildings += 9;
    }
  }
  // 2) 诗礼世家三进官绅宅院（严格坐北朝南 yaw=0）
  const gentryManorPlaced = [];
  for (const [mIdx, [gx, gz, gyaw, gsc]] of [
    [4502.0, 907.5, 0, 0.72],
    [4220.5, 835.0, 0, 0.68],
  ].entries()) {
    const manor = buildSongGentryManor({
      parent: staticGroup,
      figureParent: cityRoot,
      x: gx,
      z: gz,
      yaw: gyaw,
      scale: gsc,
      style: 'urbanGentry',
      mats,
      groundAt,
      colliders,
      seed: 4950 + mIdx * 19,
    });
    gentryManorPlaced.push(Boolean(manor));
    if (manor) {
      jinxiGentryManors.push(manor);
      totalBuildings += 5;
    }
  }

  const isOnJinxiStreetCorridor = (x, z, pad = 5.6) => {
    if (Math.abs(z - 848) < pad && ((x >= 4135 && x <= 4416) || (x >= 4536 && x <= 4585))) return true;
    if (Math.abs(z - 871.5) < 4.2 && x >= 4440 && x <= 4510) return true;
    if (Math.abs(z - 926) < pad && x >= 4304 && x <= 4585) return true;
    if (Math.abs(z - 942.0) < 4.2 && x >= 4214 && x <= 4274) return true;
    if (Math.abs(z - 980) < pad && x >= 4135 && x <= 4585) return true;
    if (Math.abs(z - 1010) < pad && (x <= 4242 || x >= 4478)) return true;
    if (Math.abs(z - 1040) < pad && x >= 4135 && x <= 4585) return true;
    if (Math.abs(z - 1094) < pad && ((x >= 4135 && x <= 4186) || (x >= 4345 && x <= 4464))) return true;
    if (Math.abs(z - 1123.5) < 4.2 && x >= 4436 && x <= 4510) return true;
    if (Math.abs(z - 1077.2) < pad && x >= 4200 && x <= 4352) return true;
    if (Math.abs(z - 1195.0) < pad && x >= 4200 && x <= 4352) return true;
    if (Math.abs(z - 1195.2) < 4.2 && x >= 4436 && x <= 4514) return true;
    if (Math.abs(z - 1172) < pad && ((x >= 4135 && x <= 4204) || (x >= 4346 && x <= 4416) || (x >= 4536 && x <= 4585))) return true;
    if (Math.abs(z - 782) < pad && x >= 4208 && x <= 4512) return true;
    if (Math.abs(x - 4158) < pad - 0.3 && z >= 820 && z <= 1200) return true;
    if (Math.abs(x - 4204.2) < pad && z >= 1074 && z <= 1199) return true;
    if (Math.abs(x - 4244) < pad && ((z >= 814 && z <= 875) || (z >= 938 && z <= 1001) || (z >= 1019 && z <= 1079))) return true;
    if (Math.abs(x - 4328) < pad && z >= 758 && z <= 1080) return true;
    if (Math.abs(x - 4347.5) < pad && z >= 1074 && z <= 1199) return true;
    if (Math.abs(x - 4394) < pad - 0.2 && z >= 820 && z <= 1200) return true;
    if (Math.abs(x - 4464) < pad - 0.2 && z >= 866 && z <= 945) return true;
    if (Math.abs(x - 4482) < pad - 0.2 && z >= 963 && z <= 1075) return true;
    if (Math.abs(x - 4440) < pad - 0.2 && z >= 1076 && z <= 1198) return true;
    if (Math.abs(x - 4562) < pad - 0.3 && z >= 820 && z <= 1200) return true;
    return false;
  };

  let houseSeed = 4001;
  function placeJiangnanWaterfrontHouse(x, z, yaw = 0, scale = 0.88, stories = 0, allowCourtyard = false) {
    // 严格避开蜿蜒曲水运河、有机水心荡、多湾烟雨翠湖、城墙、四大名楼、平江知州牙城、府学文庙、尚書第、太師第、绮罗楼、瓦舍、世家宅第、钟鼓楼、古桥及主街！
    if (x < westX + 7.5 || x > eastX - 7.5) return false;
    if (z > southZ - 7.5 || (z > 808 && z < northZ + 7.5) || z < 763) return false;
    if (isPointInJinxiWater(x, z, 4.1)) return false;
    if (isInsideCentralBasin(x, z, 4.4)) return false;
    if (isInsideInnerLakeArea(x, z, 4.2)) return false;
    if (isOnJinxiStreetCorridor(x, z, 5.2)) return false;
    const toAvenue = Math.min(Math.abs(z - 782), Math.abs(z - 980), Math.abs(z - 1040));
    if (toAvenue < 8.04) return false;
    for (const [tx, tz] of centralGrandTowerCoords) {
      if (Math.hypot(x - tx, z - tz) < 9.8) return false;
    }
    // 平江知州府牙城子城
    if (x >= 4203 && x <= 4285 && z >= 892 && z <= 944) return false;
    // 尚書第与太師第全坊甲第
    if (x >= 4439 && x <= 4513 && z >= 822 && z <= 872) return false;
    if (x >= 4439 && x <= 4513 && z >= 1146 && z <= 1195) return false;
    // 锦溪府学文庙
    if (x >= 4463 && x <= 4501 && z >= 1075 && z <= 1123) return false;
    // 绮罗楼、瓦舍、诗礼世家（仅在真实落成时才保留占地，防止未落成时留下整块空白石板！）
    if (jinxiPleasurePavilion && x >= 4435 && x <= 4462 && z >= 894 && z <= 921) return false;
    if (jinxiWasheTheater && x >= 4251 && x <= 4281 && z >= 822 && z <= 849) return false;
    if (gentryManorPlaced[0] && x >= 4488 && x <= 4516 && z >= 893 && z <= 922) return false;
    if (gentryManorPlaced[1] && x >= 4207 && x <= 4234 && z >= 821 && z <= 849) return false;
    if (Math.hypot(x - 4401.0, z - 970.5) < 9.0 || Math.hypot(x - 4319.0, z - 970.5) < 9.0) return false;
    for (const br of bridges) {
      const bdx = x - br.x, bdz = z - br.z;
      const along = Math.abs(bdx * br.ux + bdz * br.uz);
      const across = Math.abs(-bdx * br.uz + bdz * br.ux);
      if (along < br.halfSpan + 3.5 && across < br.halfWidth + 3.4) return false;
    }
    // 避开东西旱门引道
    if (Math.abs(z - 1010) < 6.0 && (x < 4246 || x > 4474)) return false;

    const g = groundAt(x, z);
    if (g < 1.98) return false;
    if (groundAt(x - 2.6, z) < 1.75 || groundAt(x + 2.6, z) < 1.75 || groundAt(x, z - 2.6) < 1.75 || groundAt(x, z + 2.6) < 1.75) return false;

    const idx = houseSeed++;
    const isHeartWard = Math.abs(x - cx) < 72 && Math.abs(z - cz) < 64;
    const chosenStories = stories || (allowCourtyard
      ? (idx % 4 === 0 ? 2 : 1)
      : (isHeartWard
        ? (idx % 3 === 0 ? 3 : 2)
        : (idx % 6 === 0 ? 3 : (idx % 2 === 0 ? 2 : 1))));

    const probeW = (chosenStories === 3 ? 6.8 : 6.0) * scale * 0.5;
    const probeD = (chosenStories === 3 ? 6.8 : (allowCourtyard ? 6.6 : 5.2)) * scale * 0.5;
    if (groundAt.collisionGuard?.obbOverlapsRoad(x, z, probeW, probeD, yaw, 0.38)) return false;
    if (groundAt.collisionGuard?.obbOverlapsObstacle(x, z, probeW, probeD, yaw, 0.20, 'buildingOnly')) return false;

    if (chosenStories >= 2 && !allowCourtyard) {
      const shop = buildSongMultiStoryShop({
        parent: staticGroup,
        x,
        z,
        yaw,
        stories: chosenStories,
        width: (chosenStories === 3 ? 6.6 : 5.9) * scale,
        depth: (chosenStories === 3 ? 5.2 : 4.8) * scale,
        hasMatouWall: true,
        hasHuanmen: chosenStories === 3 && toAvenue > 9.27 && !isOnJinxiStreetCorridor(x, z, 6.8),
        hasBanner: true,
        mats,
        groundAt,
        colliders,
        builders: { roof },
        seed: idx,
      });
      if (shop) {
        skyline.rectangle(...shop.solid);
        totalBuildings++;
        multiStoryCount++;
        return true;
      }
    }

    let rec;
    try {
      rec = house(cityRoot, x, z, scale, mats, colliders, groundAt, yaw, 1.15, [0, 3, 4, 9][idx % 4], {
        skipCourtyard: !allowCourtyard,
        courtyardScale: allowCourtyard ? 0.56 : 0.45,
        courtyardStyle: 'urban',
        isUrbanShop: !allowCourtyard,
      });
    } catch {
      return false;
    }
    // Only the uninterrupted plaster core. Courtyards, gables and the
    // forecourt are never treated as walls.
    if([0,3,4,9].includes(rec.variant)){
      skyline.rectangle(x,z,1.62*scale,1.46*scale,Math.cos(yaw),Math.sin(yaw),
        rec.baseY+.16*scale,rec.baseY+(rec.metrics.wallHeight-.06)*scale);
    }
    buildings.push(rec);
    finishJinxiHouse(rec,idx,!allowCourtyard&&idx%3!==2);
    totalBuildings++;
    return true;
  }

  // 沿全部五纵五横弯曲水巷双岸顺势筑起「江南枕河人家与临水商肆」（随河岸曲线自然错落转向！），再在有机河岛腹地密布「坐北朝南 (yaw=0) 江南粉墙黛瓦合院民居」、古井与竹松！
  // A) 五纵蜿蜒运河两岸枕水商肆排屋（随曲线切向面向河道）
  for (let k = 0; k < 5; k++) {
    for (let pz = 826; pz <= 1194; pz += 7.0) {
      const cxK = evalJinxiLongCanalX(k, pz);
      const slope = evalJinxiLongCanalX(k, pz + 0.5) - evalJinxiLongCanalX(k, pz - 0.5);
      const nLen = Math.hypot(1, slope);
      const nx = 1 / nLen, nz = -slope / nLen;
      const offset = evalJinxiLongCanalHalfW(k, pz) + 5.15;
      const bankYaw = Math.atan2(slope, 1);
      placeJiangnanWaterfrontHouse(cxK - nx * offset, pz - nz * offset, bankYaw + Math.PI * 0.5, 0.84);
      placeJiangnanWaterfrontHouse(cxK + nx * offset, pz + nz * offset, bankYaw - Math.PI * 0.5, 0.84);
    }
  }
  // B) 五横蜿蜒水巷两岸枕水商肆排屋
  for (let m = 0; m < 5; m++) {
    const xStart = m === 2 ? 4254 : westX + 12;
    const xEnd = m === 2 ? 4466 : eastX - 12;
    for (let px = xStart; px <= xEnd; px += 7.2) {
      const czM = evalJinxiCrossCanalZ(m, px);
      const slope = evalJinxiCrossCanalZ(m, px + 0.5) - evalJinxiCrossCanalZ(m, px - 0.5);
      const nLen = Math.hypot(slope, 1);
      const nx = -slope / nLen, nz = 1 / nLen;
      const offset = evalJinxiCrossCanalHalfW(m, px) + 5.15;
      const bankAngle = Math.atan(slope);
      placeJiangnanWaterfrontHouse(px - nx * offset, czM - nz * offset, -bankAngle, 0.84);
      placeJiangnanWaterfrontHouse(px + nx * offset, czM + nz * offset, Math.PI - bankAngle, 0.84);
    }
  }
  // C) 有机河岛腹地密布严格「坐北朝南 (yaw=0)」江南合院民居与坊心商宅 + 巷口翠竹/古松/六角古井（消除外环坊块大片裸露灰坪！）
  yield [0.65, '正在布置临水街巷与店铺'];
  for (let pz = 828; pz <= 1192; pz += 8.4) {
    const rowJitter = ((Math.round(pz) * 17) % 5) * 0.65;
    for (let px = 4138 + rowJitter; px <= 4582; px += 7.0) {
      const isRoadside = Math.abs(pz - 980) < 9 || Math.abs(pz - 1040) < 9 || Math.abs(pz - 848) < 9;
      if (!isRoadside) {
        placeJiangnanWaterfrontHouse(px, pz, 0, 0.82, 0, true);
      } else {
        const faceSouth = (pz < 980 || (pz > 1005 && pz < 1040) || pz < 848);
        placeJiangnanWaterfrontHouse(px, pz, faceSouth ? 0 : Math.PI, 0.80, 0, false);
      }
    }
  }
  // D) 精细缝隙补密扫描（5.8m×5.8m）：将南湖东侧、中区广场边与各水岛剩余裸露灰地彻底填实为粉墙黛瓦连片坊巷！
  for (let pz = 824; pz <= 1196; pz += 5.8) {
    const shift = ((Math.round(pz) * 13) % 3) * 0.9;
    for (let px = 4134 + shift; px <= 4588; px += 5.8) {
      placeJiangnanWaterfrontHouse(px, pz, 0, 0.78, 0, false);
    }
  }
  for (let pz = 834; pz <= 1190; pz += 16.5) {
    for (let px = 4146; px <= 4576; px += 16.5) {
      if (isPointInJinxiWater(px, pz, 4.2) || isInsideCentralBasin(px, pz, 4.8) || isInsideInnerLakeArea(px, pz, 4.2)) continue;
      if (isOnJinxiStreetCorridor(px, pz, 4.6)) continue;
      if (px >= 4203 && px <= 4285 && pz >= 892 && pz <= 944) continue;
      if (px >= 4439 && px <= 4513 && ((pz >= 822 && pz <= 872) || (pz >= 1146 && pz <= 1195))) continue;
      if (px >= 4463 && px <= 4501 && pz >= 1075 && pz <= 1123) continue;
      const gy = groundAt(px, pz);
      if (gy < 2.05) continue;
      if (groundAt.collisionGuard?.obbOverlapsRoad(px, pz, 1.5, 1.5, 0, 0.3)) continue;
      if (groundAt.collisionGuard?.obbOverlapsObstacle(px, pz, 1.6, 1.6, 0, 0.25, 'buildingOnly')) continue;
      const pick = Math.round(px * 3 + pz * 7) % 3;
      if (pick === 0) {
        addSongBambooClump(cityRoot, px, pz, Math.round(px + pz), mats, groundAt, 0.85);
      } else if (pick === 1 && pine) {
        pine(cityRoot, px, gy - 0.04, pz, 0.92, mats, branches);
      } else {
        addMesh(staticGroup, new THREE.CylinderGeometry(0.62, 0.68, 0.56, 6), jnMats.graniteQuay, [px, gy + 0.28, pz]);
        addMesh(staticGroup, new THREE.CylinderGeometry(0.44, 0.44, 0.58, 6), jnMats.cityBrickDark, [px, gy + 0.29, pz]);
        colliders.push({type:'box',tag:'quay-well',min:[px-.59,gy,pz-.68],max:[px+.59,gy+.58,pz+.68]});
        groundAt.collisionGuard?.registerObstacle({x:px,z:pz,width:1.18,depth:1.36,
          kind:'quay-well',blocksRoad:false,ref:{userData:{hasPhysicalWalls:true}}});
      }
    }
  }

  // 北关七里山塘外港曲水街商肆、市舶漕仓与临江大码头（全幅充实五道水口与四座外港河岛，告别大片空石坪！）
  for (const pz of [767, 777, 787, 797]) {
    for (let k = 0; k < 5; k++) {
      const cxK = evalJinxiLongCanalX(k, pz);
      const hwK = evalJinxiLongCanalHalfW(k, pz) + 5.2;
      placeJiangnanWaterfrontHouse(cxK - hwK, pz, Math.PI * 0.5, 0.86);
      placeJiangnanWaterfrontHouse(cxK + hwK, pz, -Math.PI * 0.5, 0.86);
    }
    // 填实外港四块洲岛腹地（坐北朝南市舶仓储、客栈与茶肆）
    for (let k = 0; k < 4; k++) {
      const xL = evalJinxiLongCanalX(k, pz) + evalJinxiLongCanalHalfW(k, pz) + 11.5;
      const xR = evalJinxiLongCanalX(k + 1, pz) - evalJinxiLongCanalHalfW(k + 1, pz) - 11.5;
      if (xR > xL + 4) {
        for (let px = xL; px <= xR; px += 8.4) {
          placeJiangnanWaterfrontHouse(px, pz, 0, 0.84, 0, pz > 772 && pz < 792);
        }
      }
    }
  }
  // 北关外港洲岛岸畔点缀迎江古松与翠竹
  for (let px = 4158; px <= 4562; px += 24) {
    for (const pz of [772, 792]) {
      if (isPointInJinxiWater(px, pz, 4.5) || isOnJinxiStreetCorridor(px, pz, 4.8)) continue;
      if (groundAt.collisionGuard?.obbOverlapsObstacle(px, pz, 1.8, 1.8, 0, 0.25, 'buildingOnly')) continue;
      const gy = groundAt(px, pz);
      if (gy > 2.0) {
        if ((Math.round(px) % 48) === 0 && pine) pine(cityRoot, px, gy - 0.04, pz, 0.96, mats, branches);
        else addSongBambooClump(cityRoot, px, pz, Math.round(px + pz), mats, groundAt, 0.84);
      }
    }
  }

  // 北岸通江花岗条石驳岸与深水四座官栈大码头（按五道曲水北出口动态留口！）
  const shantangQuaySpans = [];
  for (let k = 0; k < 4; k++) {
    const xa = evalJinxiLongCanalX(k, 759.2) + evalJinxiLongCanalHalfW(k, 759.2) + 1.4;
    const xb = evalJinxiLongCanalX(k + 1, 759.2) - evalJinxiLongCanalHalfW(k + 1, 759.2) - 1.4;
    if (xb - xa > 8) shantangQuaySpans.push([xa, xb]);
  }
  for (const [qx0, qx1] of shantangQuaySpans) {
    const qSpan = qx1 - qx0;
    const qSegs = Math.max(2, Math.round(qSpan / 10));
    const qW = qSpan / qSegs;
    for (let s = 0; s < qSegs; s++) {
      const qx = qx0 + (s + 0.5) * qW;
      const qg = Math.max(2.15, groundAt(qx, 762));
      box(staticGroup, [qW + 0.16, qg + 1.55, 2.8], [qx, (qg - 1.55) * 0.5, 759.2], jnMats.graniteQuay);
      box(staticGroup, [qW + 0.22, 0.22, 3.0], [qx, qg + 0.06, 759.2], jnMats.bridgeStone);
      quayStrips.add(qx,759.2,qW+.22,3,0,qg+.17);
    }
  }
  const pierDeckY = 1.62;
  for (const [qx0, qx1] of shantangQuaySpans) {
    const pierX = (qx0 + qx1) * 0.5;
    const landTopY = Math.max(2.18, groundAt(pierX, 762)) + 0.14;
    for (let st = 0; st < 4; st++) {
      const sy = THREE.MathUtils.lerp(landTopY, pierDeckY + 0.08, (st + 1) / 4);
      const sz = 758.2 - st * 0.68;
      box(staticGroup, [5.6, sy + 1.4, 0.78], [pierX, (sy - 1.4) * 0.5, sz], jnMats.graniteQuay);
      box(staticGroup, [5.4, 0.14, 0.82], [pierX, sy, sz], jnMats.bridgeStone);
    }
    for (let pz = 753.5; pz >= 718; pz -= 4.5) {
      box(staticGroup, [5.2, 0.28, 4.65], [pierX, pierDeckY, pz], jnMats.cedarWood);
      for (const sx of [-2.2, 2.2]) {
        const wg = groundAt(pierX + sx, pz);
        const h = pierDeckY - wg + 1.3;
        addMesh(staticGroup, new THREE.CylinderGeometry(0.13, 0.15, h, 8), wfMats.wetMossTimber, [pierX + sx, pierDeckY - h * 0.5 + 0.2, pz]);
        if (wg < -0.12) pilingWaterPoints.push([pierX + sx, 0, pz, 0.14]);
      }
    }
    addSwanNeckDockLantern(staticGroup, pierX - 2.0, pierDeckY + 0.14, 719, 0, -1, mats, false);
    addRopeWrappedBollard(staticGroup, pierX + 2.0, pierDeckY - 0.10, pierDeckY + 0.88, 719, 0.14, mats);
  }

  // ============================================================================
  yield [0.74, '正在安排画舫与城中行人'];
  // 5. 百舸争流！江南画舫、大楼船与乌篷船密集穿梭十八座水关与五纵五横水巷（42+ 艘！）
  // ============================================================================
  function registerSafeBoat(boatGroup, x, z, yaw = 0) {
    if (groundAt(x, z) >= -0.18) return false;
    boatGroup.position.set(x, 0.03, z);
    boatGroup.rotation.y = yaw;
    boatGroup.userData.origin = boatGroup.position.clone();
    cityRoot.add(boatGroup);
    boats.push(boatGroup);
    totalWaterCityBoats++;
    return true;
  }

  // A. 北港外江深水泊靠一艘三层彩绘大楼船（迎接四方水陆商客！）
  if (treasureShipBuilders && groundAt(4360, 696) < -0.35 && groundAt(4344, 696) < -0.25 && groundAt(4376, 696) < -0.25) {
    const grandLou = treasureShipBuilders.buildGrandPassengerLouChuan({
      mats,
      wfMats,
      builders: { roof },
      seed: 4501,
      scale: 0.92,
    });
    registerSafeBoat(grandLou, 4360, 696, Math.PI * 0.5);
  }

  // B. 停泊于蜿蜒水巷各家河埠头石阶畔的乌篷船与丝竹画舫（沿真实曲水切向顺岸靠边停泊，绝不搁浅或横拦撞船！）
  const mooredSpecs = [];
  for (const [k, zMoor, side, kind] of [
    [0, 858, -1, 'wupeng'], [0, 1102, 1, 'wupeng'],
    [1, 834, -1, 'wupeng'], [1, 916, 1, 'wupeng'], [1, 988, -1, 'wupeng'], [1, 1108, 1, 'wupeng'],
    [2, 858, -1, 'barge'], [2, 932, 1, 'wupeng'],
    [3, 836, -1, 'wupeng'], [3, 930, 1, 'wupeng'], [3, 1036, -1, 'wupeng'], [3, 1110, 1, 'wupeng'],
    [4, 916, -1, 'wupeng'], [4, 1104, 1, 'wupeng'],
  ]) {
    const cxK = evalJinxiLongCanalX(k, zMoor);
    const slope = evalJinxiLongCanalX(k, zMoor + 0.5) - evalJinxiLongCanalX(k, zMoor - 0.5);
    const off = side * Math.max(2.6, evalJinxiLongCanalHalfW(k, zMoor) - 2.55);
    mooredSpecs.push([cxK + off, zMoor, Math.atan2(slope, 1) + (side > 0 ? Math.PI : 0), kind]);
  }
  mooredSpecs.push(
    [4348.0, 1004, 0.35, 'barge'],
    [4372.0, 1016, -2.65, 'barge'],
    [4224.0, 1106.0, 0.24, 'barge'],
    [4276.0, 1108.0, -2.75, 'barge'],
    [4246.0, 1164.0, 0.65, 'barge'],
    [4318.0, 1114.0, -2.25, 'barge'],
    [4222.0, 1152.0, 1.18, 'wupeng'],
    [4274.0, 1176.0, -0.82, 'wupeng'],
    [4334.0, 1148.0, 2.35, 'wupeng'],
  );
  mooredSpecs.forEach(([bx, bz, byaw, kind], idx) => {
    if (groundAt(bx, bz) >= -0.22) return;
    const vessel = (kind === 'barge' && treasureShipBuilders?.buildJiangnanPleasureBarge)
      ? treasureShipBuilders.buildJiangnanPleasureBarge({ mats, wfMats, builders: { roof }, seed: 4600 + idx, scale: 0.86 })
      : buildJiangnanWupengBoat({ mats, wfMats, seed: 4700 + idx, hasPassenger: idx % 2 === 0 });
    registerSafeBoat(vessel, bx, bz, byaw);
  });

  // C. 30+ 艘动态往来船只（严格沿五纵四横自然蛇行曲线河道平稳巡航 + 水巷交汇口主动礼让防撞！）
  const sampleLongRoute = (k, z0 = 706, z1 = 1214, count = 28) => {
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const z = THREE.MathUtils.lerp(z0, z1, i / count);
      pts.push([evalJinxiLongCanalX(k, z), z]);
    }
    return pts;
  };
  const sampleCrossRoute = (m, x0 = 4118, x1 = 4602, count = 28) => {
    const pts = [];
    for (let i = 0; i <= count; i++) {
      const x = THREE.MathUtils.lerp(x0, x1, i / count);
      pts.push([x, evalJinxiCrossCanalZ(m, x)]);
    }
    return pts;
  };
  function addCanalRoute(waypoints, vesselCount, speed, usePleasureBarge = false, loop = false) {
    // 严格校验航线每段采样点全部处于真实深水 (< -0.20m)
    for (let i = 1; i < waypoints.length; i++) {
      for (let s = 0; s <= 12; s++) {
        const t = s / 12;
        const tx = THREE.MathUtils.lerp(waypoints[i - 1][0], waypoints[i][0], t);
        const tz = THREE.MathUtils.lerp(waypoints[i - 1][1], waypoints[i][1], t);
        if (groundAt(tx, tz) >= -0.20) return;
      }
    }
    const segs = [];
    let totalLen = 0;
    const pts = loop ? [...waypoints, waypoints[0]] : waypoints;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.5) continue;
      segs.push({ ax, az, bx, bz, start: totalLen, len });
      totalLen += len;
    }
    if (!segs.length) return;

    for (let k = 0; k < vesselCount; k++) {
      const seed = 4800 + canalTraffic.length * 13 + k * 7;
      const isBarge = usePleasureBarge && treasureShipBuilders?.buildJiangnanPleasureBarge && (k % 2 === 0);
      const boat = isBarge
        ? treasureShipBuilders.buildJiangnanPleasureBarge({ mats, wfMats, builders: { roof }, seed, scale: 0.84 })
        : buildJiangnanWupengBoat({ mats, wfMats, seed, hasPassenger: true });
      const initProg = ((k + 0.25) / vesselCount) * (loop ? totalLen : totalLen * 2);
      const [ix, iz, iyaw] = sampleRoutePose(segs, totalLen, initProg, loop, loop ? 0 : 1.32);
      if (registerSafeBoat(boat, ix, iz, iyaw)) {
        canalTraffic.push({
          boat,
          segs,
          totalLen,
          loop,
          lateralOffset: loop ? 0 : 1.32,
          progress: initProg,
          speed: speed * (0.92 + (k % 3) * 0.08),
          phase: seed * 0.37,
        });
      }
    }
  }

  function sampleRoutePose(segs, totalLen, progress, loop, lateralOffset = 0) {
    const forward = loop ? true : (progress <= totalLen);
    const d = loop ? (progress % totalLen) : (forward ? progress : (totalLen * 2 - progress));
    let seg = segs[segs.length - 1];
    for (let i = 0; i < segs.length; i++) {
      if (d <= segs[i].start + segs[i].len || i === segs.length - 1) {
        seg = segs[i];
        break;
      }
    }
    const t = clamp((d - seg.start) / Math.max(0.01, seg.len), 0, 1);
    let px = THREE.MathUtils.lerp(seg.ax, seg.bx, t);
    let pz = THREE.MathUtils.lerp(seg.az, seg.bz, t);
    const dx = (seg.bx - seg.ax) * (forward ? 1 : -1);
    const dz = (seg.bz - seg.az) * (forward ? 1 : -1);
    const segNorm = Math.hypot(dx, dz) || 1;
    if (lateralOffset !== 0) {
      // 船头右舷方向为 (-dz/norm, dx/norm)，对向舟楫自然各行一侧绝不相撞
      const rx = (-dz / segNorm) * lateralOffset;
      const rz = (dx / segNorm) * lateralOffset;
      if (groundAt(px + rx, pz + rz) < -0.18) {
        px += rx;
        pz += rz;
      }
    }
    return [px, pz, Math.atan2(dx, dz)];
  }

  // 1) 五纵弯曲运河穿城航线（顺蜿蜒 S 曲河道畅游南北水关！）
  addCanalRoute(sampleLongRoute(0, 706, 1214, 28), 3, 2.30, false, false);
  addCanalRoute(sampleLongRoute(1, 706, 1214, 28), 4, 2.35, false, false);
  addCanalRoute(sampleLongRoute(2, 708, 1214, 28), 5, 2.20, true, false);
  addCanalRoute(sampleLongRoute(3, 706, 1214, 28), 4, 2.40, false, false);
  addCanalRoute(sampleLongRoute(4, 706, 1214, 28), 3, 2.30, false, false);
  // 2) 四横弯曲水巷穿水关航线
  addCanalRoute(sampleCrossRoute(0, 4120, 4600, 28), 2, 2.10, false, false);
  addCanalRoute(sampleCrossRoute(1, 4120, 4600, 28), 3, 2.15, false, false);
  addCanalRoute(sampleCrossRoute(3, 4120, 4600, 28), 3, 2.15, false, false);
  addCanalRoute(sampleCrossRoute(4, 4120, 4600, 28), 2, 2.10, false, false);
  // 3) 北门外大江前港画舫巡游环线
  addCanalRoute([[4216, 702], [4504, 702], [4504, 732], [4216, 732]], 4, 2.85, true, true);

  // ============================================================================
  // 6. 州城四面城垣与马面、角楼、城门满编披甲守卒（动态对齐曲线水关分段马道，零碰撞门楼！）
  // ============================================================================
  const rampartTopY = 2.32 + wallHeight + 0.24;
  mamianSentrySpots.forEach((sp, sIdx) => {
    const gFig = buildSongFigure({ role: 'soldier', carrying: false, hat: true, scale: 1.0, seed: 5200 + sIdx * 7 });
    gFig.position.set(sp.x, sp.y + 0.02, sp.z);
    gFig.rotation.y = sp.yaw;
    cityRoot.add(gFig);
  });
  for (const [cIdx, [kx, kz, kyaw]] of [
    [westX + 3.2, northZ + 1.2, Math.PI],
    [eastX - 3.2, northZ + 1.2, Math.PI],
    [westX + 3.2, southZ - 1.2, 0],
    [eastX - 3.2, southZ - 1.2, 0],
    [4237, northZ, Math.PI], [4251, northZ, Math.PI],
    [4321, northZ, Math.PI], [4335, northZ, Math.PI],
    [4237, southZ, 0],       [4251, southZ, 0],
    [4321, southZ, 0],       [4335, southZ, 0],
    [westX, 1003, -Math.PI * 0.5], [westX, 1017, -Math.PI * 0.5],
    [eastX, 1003, Math.PI * 0.5],  [eastX, 1017, Math.PI * 0.5],
  ].entries()) {
    const gFig = buildSongFigure({ role: 'soldier', carrying: false, hat: true, scale: 1.0, seed: 5320 + cIdx * 5 });
    gFig.position.set(kx, rampartTopY + 0.02, kz);
    gFig.rotation.y = kyaw;
    cityRoot.add(gFig);
  }

  const dynamicRampartRoutes = [];
  let rSeedIdx = 0;
  for (const [xa, xb] of northXSpans) {
    if (xb - xa >= 26) dynamicRampartRoutes.push({ pts: [[xa + 5.5, rampartTopY, northZ], [xb - 5.5, rampartTopY, northZ]], squadSize: (xb - xa > 55) ? 3 : 2, speed: 0.65, initFrac: ((rSeedIdx++ * 0.27) % 1) });
  }
  for (const [xa, xb] of southXSpans) {
    if (xb - xa >= 26) dynamicRampartRoutes.push({ pts: [[xa + 5.5, rampartTopY, southZ], [xb - 5.5, rampartTopY, southZ]], squadSize: (xb - xa > 55) ? 3 : 2, speed: 0.65, initFrac: ((rSeedIdx++ * 0.31) % 1) });
  }
  for (const [za, zb] of westZSpans) {
    if (zb - za >= 28) dynamicRampartRoutes.push({ pts: [[westX, rampartTopY, za + 5.5], [westX, rampartTopY, zb - 5.5]], squadSize: 2, speed: 0.65, initFrac: ((rSeedIdx++ * 0.23) % 1) });
  }
  for (const [za, zb] of eastZSpans) {
    if (zb - za >= 28) dynamicRampartRoutes.push({ pts: [[eastX, rampartTopY, za + 5.5], [eastX, rampartTopY, zb - 5.5]], squadSize: 2, speed: 0.65, initFrac: ((rSeedIdx++ * 0.19) % 1) });
  }

  const patrolController = createCityPatrolController({
    parent: cityRoot,
    groundAt,
    heightAt: cityWalkHeightAt,
    rampartRoutes: dynamicRampartRoutes,
    streetRoutes: [
      {
        pts: [[4310, 926], [4360, 926], [4424, 926], [4528, 926], [4578, 926]],
        roles: ['bailiff', 'bailiff'],
        speed: 0.68,
        heightAt: cityWalkHeightAt,
        initFrac: 0.22,
      },
      {
        pts: [[4347.5, 1094], [4360, 1094], [4424, 1094], [4458, 1094]],
        roles: ['soldier', 'bailiff'],
        speed: 0.68,
        heightAt: cityWalkHeightAt,
        initFrac: 0.64,
      },
      {
        pts: [[4328, 824], [4328, 884], [4328, 954], [4328, 1010], [4328, 1077.2], [4347.5, 1077.2], [4347.5, 1136], [4347.5, 1195]],
        roles: ['bailiff', 'bailiff'],
        speed: 0.66,
        heightAt: cityWalkHeightAt,
        initFrac: 0.38,
      },
    ],
    staticGuards: [
      { x: 4239.5, z: northZ - 2.8, yaw: Math.PI, role: 'soldier' },
      { x: 4248.5, z: northZ - 2.8, yaw: Math.PI, role: 'soldier' },
      { x: 4323.5, z: northZ - 2.8, yaw: Math.PI, role: 'soldier' },
      { x: 4332.5, z: northZ - 2.8, yaw: Math.PI, role: 'soldier' },
      { x: 4239.5, z: southZ + 2.8, yaw: 0, role: 'soldier' },
      { x: 4248.5, z: southZ + 2.8, yaw: 0, role: 'soldier' },
      { x: 4323.5, z: southZ + 2.8, yaw: 0, role: 'soldier' },
      { x: 4332.5, z: southZ + 2.8, yaw: 0, role: 'soldier' },
      { x: westX - 2.8, z: 1005.5, yaw: -Math.PI * 0.5, role: 'soldier' },
      { x: westX - 2.8, z: 1014.5, yaw: -Math.PI * 0.5, role: 'soldier' },
      { x: eastX + 2.8, z: 1005.5, yaw: Math.PI * 0.5, role: 'soldier' },
      { x: eastX + 2.8, z: 1014.5, yaw: Math.PI * 0.5, role: 'soldier' },
    ],
    seedBase: 5100,
  });

  // 跨拱桥漫步的江南商旅、书生与挑担市民（严格沿有桥大街行走，绝不涉水穿屋）
  const civilianRoutes = [
    [[4310, 926], [4394, 926], [4562, 926]],
    [[4206, 1077.2], [4296, 1077.2], [4347.5, 1077.2]],
    [[4394, 828], [4394, 884], [4394, 954], [4394, 1010], [4394, 1066], [4394, 1136], [4394, 1192]],
    [[4144, 848], [4192, 848], [4296, 848], [4360, 848], [4412, 848]],
    [[4216, 1195], [4296, 1195], [4347.5, 1195]],
  ];
  civilianRoutes.forEach((rawPts, rIdx) => {
    const pts = groundAt.collisionGuard
      ? groundAt.collisionGuard.sanitizeWalkerPolyline(rawPts, groundAt, {
          clearance: 0.65,
          minGround: 1.8,
          heightAt: cityWalkHeightAt,
        })
      : rawPts;
    if (!pts || pts.length < 2) return;
    const segs = [];
    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (len < 0.1) continue;
      segs.push({ ax: pts[i - 1][0], az: pts[i - 1][1], bx: pts[i][0], bz: pts[i][1], start: totalLen, len });
      totalLen += len;
    }
    if (!segs.length) return;
    for (let k = 0; k < 4; k++) {
      const role = ['scholar', 'merchant', 'villager', 'villager'][k % 4];
      const w = buildAnimatedSongWalker({
        role,
        carrying: k === 3,
        hat: k === 2,
        scale: 1.0,
        seed: 5400 + rIdx * 19 + k * 7,
      });
      cityRoot.add(w.group);
      walkers.push({
        ...w,
        segs,
        totalLen,
        progress: ((k / 4) + rIdx * 0.17) * totalLen,
        speed: 0.70 + (k % 3) * 0.06,
        walkDist: k * 1.9,
      });
    }
  });

  yield [0.84, '正在整理锦溪的河岸与街坊'];
  consolidate(staticGroup);
  const approaches=jinxiQuays(cityRoot,groundAt,colliders,box,jnMats);

  let cityTime = 0;
  function update(dt,viewer=null,night=0) {
    watch.night.value=night;
    approaches.update(viewer);
    const step = Math.max(0, dt);
    cityTime += step;
    const dist=viewer?Math.min(...jinxiLinks.map(b=>Math.hypot(viewer.x-b.wallX,viewer.z-b.tz))):0;
    watch.glow(cityTime,night,dist,viewer);
    patrolController.update(step);

    // 更新穿城乌篷船与丝竹画舫航行（水巷交汇十字口主动停船礼让先入船只，彻底杜绝十字撞船！）
    for (let idx = 0; idx < canalTraffic.length; idx++) {
      const v = canalTraffic[idx];
      const cycle = v.loop ? v.totalLen : v.totalLen * 2;
      let moveStep = step * v.speed;
      if (moveStep > 0) {
        const probeProg = (v.progress + Math.max(moveStep, 2.2)) % cycle;
        const [nx, nz] = sampleRoutePose(v.segs, v.totalLen, probeProg, v.loop, v.lateralOffset ?? 0);
        for (let j = 0; j < idx; j++) {
          const u = canalTraffic[j];
          const dx = u.boat.position.x - nx;
          const dz = u.boat.position.z - nz;
          if (dx * dx + dz * dz < 88) { // 9.38m 安全防撞水距
            moveStep = 0;
            break;
          }
        }
        v.progress = (v.progress + moveStep) % cycle;
      }
      const [px, pz, pyaw] = sampleRoutePose(v.segs, v.totalLen, v.progress, v.loop, v.lateralOffset ?? 0);
      if (groundAt(px, pz) < -0.15) {
        v.boat.position.set(px, 0.03 + Math.sin(cityTime * 2.1 + v.phase) * 0.025, pz);
        v.boat.rotation.y = pyaw;
        v.boat.rotation.z = Math.sin(cityTime * 1.7 + v.phase) * 0.022;
      }
      if (v.boat.userData.scullPivot) {
        v.boat.userData.scullPivot.rotation.y = Math.sin(cityTime * 4.2 + v.phase) * 0.34;
      }
    }

    // 更新跨桥行人
    for (const w of walkers) {
      const cycle = w.totalLen * 2;
      if (step > 0) {
        w.progress = (w.progress + step * w.speed) % cycle;
        w.walkDist += step * w.speed;
      }
      const [px, pz, pyaw] = sampleRoutePose(w.segs, w.totalLen, w.progress, false, 0);
      w.group.position.set(px, cityWalkHeightAt(px, pz) + 0.02, pz);
      w.group.rotation.y = pyaw;
      const swing = Math.sin(w.walkDist * 2.6) * 0.28;
      if (w.legs?.length >= 2) {
        w.legs[0].rotation.x = swing;
        w.legs[1].rotation.x = -swing;
      }
      if (w.arms?.length >= 2) {
        w.arms[0].rotation.x = -swing * 0.5;
        w.arms[1].rotation.x = swing * 0.5;
      }
    }
  }
  update(0);

  const placedSites = [{
    kind: 'water-city',
    name: WATER_CITY_SPEC.name,
    scrollX: Math.round(worldToScrollX(cx)),
    x: cx,
    z: cz,
    houses: totalBuildings,
    bridges: bridges.length,
    boats: totalWaterCityBoats,
  }];

  return {
    root: cityRoot,
    staticGroup,
    wallSegRecords, skyline,
    spec: WATER_CITY_SPEC,
    totalBuildings,
    multiStoryCount,
    bridgeCount: bridges.length,
    bridges,
    cityWalkHeightAt,
    bankHeightAt: (x,z,r)=>quayStrips.height(x,z,r,true),
    bridgeDeckYAt: cityWalkHeightAt,
    walkSurfaceYAt: cityWalkHeightAt,
    boatCount: totalWaterCityBoats,
    movingBoatCount: canalTraffic.length,
    landmarks: {
      innerLake: { center: innerLakeCenter, island: [4250.0, 1106.0], southIsland: [4322.0, 1164.0] },
      confucianTemple: jinxiWenmiao,
      pleasurePavilion: jinxiPleasurePavilion,
      washeTheater: jinxiWasheTheater,
      gentryManors: jinxiGentryManors,
    },
    patrols: patrolController,
    placedSites,
    streetLights:watch.lamps,
    dynamicExclusions: [
      approaches.root,watch.mesh,watch.lanterns,
      patrolController.group,
      ...walkers.map(w => w.group),
      ...canalTraffic.map(v => v.boat),
    ],
    update,
  };
}
