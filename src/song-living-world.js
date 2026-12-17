import { isInsideUrbanCityZone } from './world/urban-zones.js';
import { carriageDetail } from './world/carriage-detail.js';
import { horseTraffic } from './world/road-horses.js';
import { buffaloHerd } from './world/lake-buffalo.js';
import { sikaHerd } from './world/garden-sika.js';
import { pheasantFlock } from './world/golden-pheasant.js';
import { woodlandWildlife } from './world/woodland-deer.js';
import { startTownTraffic, streetMargins, townVehiclePose } from './world/town-traffic.js';
import { createStreetDriver } from './world/town-yield.js';
import { collectTraffic } from './world/traffic-contacts.js';
import { planFootpaths, promenadeTime, walkingPoint } from './world/town-footways.js';
import { coachSeat, advanceAxle } from './world/coach-dimensions.js';
import { actorContact } from './world/actor-contact.js';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { createInstancedParticleSprite } from './tsl/material-base.js';
import {
  createWildernessAndLivestockGeometries,
  createUrbanCrowdGeometries,
  createUrbanDynamicAssetGeometries,
} from './song-creatures.js';
import { MARKET_TOWN_SPECS, MARKET_STREET } from './song-market-towns.js';
import { evalJinxiLongCanalX, evalJinxiLongCanalHalfW } from './plains-and-basins.js';
import {
  createAnimalTSLMaterial,
  createCrowdTSLMaterial,
  createCarriageRiderTSLMaterial,
  createBannerTSLMaterial,
  createBirdFlockTSLMaterial,
} from './tsl/crowd-fauna-node.js';
import {
  createSongCrowdPBRTextures,
  createInstancedMorphDriver,
  walkingCrowd,
  createMorphInstancedPBRMaterial,
  createNearSkinnedLODPool,
  createSongHumanPBRMaterial,
  buildSeatedRiderGeometryFromHuman,
  createHumanNearSkinnedLODPool,
  createSongCarriagePBRMaterial,
  loadRealCreatureAssetPack,
  loadRealSongHumanPack,
  loadRealSongCarriagePack,
  yieldMacro,
} from './instanced-morph-pipeline.js';
import { computeCitizenParametricDNA } from './song-character-parametric.js';
import { precompileObjectAsync } from './tsl/webgpu-core.js';
import { sampleWalkableArchitectureY } from './walkable-surfaces.js';
import { populateHomeAnimals, sampleAnimalPath } from './world/home-animals.js';
import { clearPetRoutes, createAnimalEncounters } from './world/doorstep-animals.js';
import { createGroundShade } from './ground-shade.js';

const TAU = Math.PI * 2;

// 晴光下鲜明明快的北宋《清明上河图》矿物与丝绸服色（与青灰石板街形成悦目高对比度）
const CITIZEN_SILK_PALETTE = [
  0xc94838, // 朱砂绯红
  0xdc9e3b, // 杏子明黄
  0x489698, // 天水翠碧
  0xebe3d0, // 象牙月白
  0xc86b72, // 藕荷桃粉
  0x4c8e66, // 翠竹石绿
  0x3e6f98, // 霁青宝蓝
  0xc87a36, // 秋香琥珀
  0x7d9868, // 松花嫩绿
  0xd8b874, // 缃叶鹅黄
  0x8e5676, // 紫檀丁香
  0x568682, // 秘色粉青
];

// 江南彩绘油纸花伞与彩棚马车锦帷高饱和雅色
const PARASOL_AND_CANOPY_PALETTE = [
  0xd84636, // 丹绯花伞
  0xe4a63c, // 金杏油纸
  0x469ba0, // 翠碧花伞
  0xdc7280, // 海棠粉伞
  0xf0e8d4, // 素宣描花
  0x4d78a6, // 群青锦帷
  0x56966b, // 碧玉荷伞
];

// 城门旌旗与酒肆招幌配色
const BANNER_SILK_PALETTE = [
  0xc93b2c, // 丹朱军旗
  0xdda036, // 杏黄酒幌
  0x3b6e94, // 霁蓝市幡
  0x458868, // 翠绿茶幌
  0xe8dfc6, // 素白望子
  0xa84c38, // 赭红商旗
];

const COAT_TINTS = {
  dog: [0xffffff, 0xffffff, 0xffffff, 0xfff0d4, 0xd8a272, 0x9c8e80],
  wolf: [0xffffff, 0xeee8dc, 0xd6cfc2, 0xc4bca8],
  cat: [0xffffff, 0xf2e4cc, 0xc8bdb0],
  horse: [0xffffff, 0xd8c2a8, 0x8e6448, 0xf2eee6, 0x68564b],
  donkey: [0xffffff, 0xe4dcd0, 0xc8bfb2],
  buffalo: [0xffffff, 0xdcded8, 0xbec2bc],
  goat: [0xffffff, 0xf4efe4, 0xdfd6c4],
  chicken: [0xffffff, 0xf0dfc4, 0xd4b892, 0xf6f2e8],
  goose: [0xffffff, 0xfaf8f2],
  deer: [0xffffff, 0xf2e2cc, 0xdcb894],
  hare: [0xffffff, 0xeee6d8, 0xd8ccb8],
  fox: [0xffffff, 0xf4dcc8, 0xe0b89c],
  boar: [0xffffff, 0xd8cec4, 0xb8aba0],
  pheasant: [0xffffff, 0xf5ecd8],
  monkey: [0xffffff, 0xeadcc8, 0xcfbca4],
  egret: [0xffffff],
  mallard: [0xffffff, 0xece6da],
  koi: [0xffffff, 0xf8e2b8, 0xffd2c2],
  turtle: [0xffffff, 0xdce2d4],
};

// 为百兽创建支持 GPU 四足/双足对角步态、俯仰觅食与摇尾呼吸的共享材质 (Native TSL)
function createAnimatedAnimalMaterial(timeUniform, opts = {}) {
  return createAnimalTSLMaterial(timeUniform, { ...opts, roughness: 0.84 });
}

// 为繁华市井百态人物创建支持「仅外衣/油纸伞染色 + GPU 阔步摆腿摆臂」的共享材质 (Native TSL)
function createUrbanCrowdMaterial(timeUniform) {
  return createCrowdTSLMaterial(timeUniform, { roughness: 0.82, guardHeldPole: false });
}

// 为车马骑士创建支持「彩帷/骑装染色 + 辕马对角奔行步态 + 车舆颠簸」的共享材质 (Native TSL)
function createCarriageAndRiderMaterial(timeUniform, { isCarriage = false } = {}) {
  return createCarriageRiderTSLMaterial(timeUniform, { isCarriage });
}

// 为迎风招展旌旗与酒肆布幌创建 GPU 风浪波动材质 (Native TSL)
function createWindBannerMaterial(timeUniform) {
  return createBannerTSLMaterial(timeUniform);
}

// 为城郭钟楼白鸽群创建 GPU 扇翅滑翔材质 (Native TSL)
function createPigeonFlockMaterial(timeUniform) {
  return createBirdFlockTSLMaterial(timeUniform, { roughness: 0.72 });
}

function makeSoftSmokeTexture() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1;
      const dy = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(dx, dy);
      const a = Math.pow(Math.max(0, 1 - r), 2.2);
      const idx = (y * size + x) * 4;
      data[idx] = 242;
      data[idx + 1] = 240;
      data[idx + 2] = 234;
      data[idx + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

export function createSongLivingWorld({
  root: worldRoot,
  groundAt,
  settleAnimal,
  passing = null,
  glades = [],trunks = null,
  surfaces = [],
  plains = [],
  islandSurfaces = [],
  buildings = [],
  roads = [],
  placedSites = [],
  countyTown = null,
  waterCity = null,
  northernFrontier = null,
}) {
  const root = new THREE.Group();
  root.name = 'song-living-world';
  worldRoot.add(root);

  const timeUniform = uniform(0);
  let seed = 872341;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const guard = groundAt.collisionGuard ?? null;
  const isClearGround = (x, z, minY = 0.72, maxY = 120, maxSlope = 1.6, clearance = 0.65, avoidRoads = false) => {
    if (groundAt.isInPaddy?.(x, z, 1.2)) return null;
    if (groundAt.isNearWaterfall?.(x, z, 9.0)) return null;
    const y = groundAt(x, z);
    if (y < minY || y > maxY) return null;
    const h1 = groundAt(x + 1.4, z), h2 = groundAt(x - 1.4, z);
    const h3 = groundAt(x, z + 1.4), h4 = groundAt(x, z - 1.4);
    const lo = Math.min(y, h1, h2, h3, h4), hi = Math.max(y, h1, h2, h3, h4);
    if (lo < minY - 0.25 || hi - lo > maxSlope) return null;
    if (guard?.pointInObstacle(x, z, clearance + 0.45, 'all')) return null;
    if (avoidRoads && guard?.pointNearRoad(x, z, 1.25)) return null;
    return y;
  };

  // ============================================================================
  // 一、三座大城、八座市镇与奇观观景台熙攘市井人潮（1,800+ 宋装士庶商贾、撑花伞仕女、挑幌货郎，仅 8 Draw Calls！）
  // ============================================================================
  const useBrowserMorph = typeof window !== 'undefined';
  const crowdPBR = useBrowserMorph ? createSongCrowdPBRTextures() : null;
  const crowdGeos = createUrbanCrowdGeometries({ compact: useBrowserMorph, withMorphs: useBrowserMorph });
  const crowdMat = useBrowserMorph
    ? createMorphInstancedPBRMaterial({
      clothTint: true,
      bumpMap: crowdPBR.silkBump,
      roughnessMap: crowdPBR.silkRough,
      bumpScale: 0.022,
      roughness: 0.66,
      metalness: 0.04,
      doubleSide: false,
    })
    : createUrbanCrowdMaterial(timeUniform);
  const crowdMatDouble = useBrowserMorph
    ? createMorphInstancedPBRMaterial({
      clothTint: true,
      bumpMap: crowdPBR.silkBump,
      roughnessMap: crowdPBR.silkRough,
      bumpScale: 0.022,
      roughness: 0.66,
      metalness: 0.04,
      doubleSide: true,
    })
    : crowdMat;
  const crowdBuckets = {
    scholar: [],
    lady: [],
    parasolLady: [],
    merchant: [],
    townsfolk: [],
    porter: [],
    hawker: [],
    child: [],
  };
  const crowdKeys = Object.keys(crowdBuckets);

  const archYAt = (px, pz) => sampleWalkableArchitectureY(px, pz) ?? -Infinity;
  const qingxiHeightAt = countyTown?.walkSurfaceYAt
    ? (px, pz) => Math.max(groundAt(px, pz) + 0.055, countyTown.walkSurfaceYAt(px, pz), archYAt(px, pz))
    : (countyTown?.bridgeDeckYAt
      ? (px, pz) => Math.max(groundAt(px, pz) + 0.055, countyTown.bridgeDeckYAt(px, pz), archYAt(px, pz))
      : (px, pz) => Math.max(groundAt(px, pz) + 0.055, archYAt(px, pz)));
  const jinxiHeightAt = waterCity?.cityWalkHeightAt
    ? (px, pz) => Math.max(groundAt(px, pz), waterCity.cityWalkHeightAt(px, pz), archYAt(px, pz))
    : (waterCity?.bridgeDeckYAt
      ? (px, pz) => Math.max(groundAt(px, pz), waterCity.bridgeDeckYAt(px, pz), archYAt(px, pz))
      : (px, pz) => Math.max(groundAt(px, pz), archYAt(px, pz)));
  const yunshuoHeightAt = northernFrontier?.walkSurfaceYAt
    ? (px, pz) => Math.max(groundAt(px, pz) + 0.08, northernFrontier.walkSurfaceYAt(px, pz), archYAt(px, pz))
    : (px, pz) => Math.max(groundAt(px, pz) + 0.08, archYAt(px, pz));
  const townStreetHeightAt = (px, pz) => Math.max(groundAt(px, pz) + 0.062, archYAt(px, pz));
  const walkHeightAt = settleAnimal?.height ?? ((px, pz) => {
    if (px >= 36 && px <= 322 && pz >= 728 && pz <= 1036) return qingxiHeightAt(px, pz);
    if (px >= 4110 && px <= 4610 && pz >= 750 && pz <= 1220) return jinxiHeightAt(px, pz);
    if (px >= -2780 && px <= -2480 && pz >= -1820 && pz <= -1360) return yunshuoHeightAt(px, pz);
    const base = groundAt.isInPavedZone?.(px, pz, 0.35) ? groundAt(px, pz) + 0.062 : groundAt(px, pz);
    return Math.max(base, archYAt(px, pz));
  });

  const pickRoleTint = role => (
    role === 'parasolLady' || role === 'hawker'
      ? PARASOL_AND_CANOPY_PALETTE[Math.floor(rand() * PARASOL_AND_CANOPY_PALETTE.length)]
      : CITIZEN_SILK_PALETTE[Math.floor(rand() * CITIZEN_SILK_PALETTE.length)]
  );

  // 自动将整条长街拆分为全部无障合法街段，并按各街段长度比例均匀投放行人（彻底根治长街只剩单截有人！）
  // 逐米级严格涉水阻断器：凡遇真实水面且无桥面/石岸承托 (groundAt < 0.28 && heightFn < 1.55) 立即截断路径，100% 根绝“人在河中走”！
  const splitDryWalkableSubchains = (chains, heightFn, minSurfY = 0.76) => {
    const out = [];
    for (const pts of chains) {
      if (!pts || pts.length < 2) continue;
      let cur = [];
      const flush = () => {
        if (cur.length >= 2) out.push(cur);
        cur = [];
      };
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) {
          const g0 = groundAt(pts[0][0], pts[0][1]);
          const h0 = heightFn(pts[0][0], pts[0][1]);
          if (h0 >= minSurfY && !(g0 < 0.28 && h0 < 1.55)) cur.push(pts[0]);
          continue;
        }
        const a = pts[i - 1], b = pts[i];
        const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(1, Math.ceil(segLen / 1.0));
        for (let s = 1; s <= steps; s++) {
          const u = s / steps;
          const px = THREE.MathUtils.lerp(a[0], b[0], u);
          const pz = THREE.MathUtils.lerp(a[1], b[1], u);
          const g = groundAt(px, pz);
          const h = heightFn(px, pz);
          if (h < minSurfY || (g < 0.28 && h < 1.55)) {
            flush();
          } else {
            const last = cur[cur.length - 1];
            if (!last || Math.hypot(px - last[0], pz - last[1]) >= 0.45) {
              cur.push([px, pz]);
            }
          }
        }
      }
      flush();
    }
    return out;
  };

  const addWalkerRouteToCrowd = (rawPts, count, heightFn, roleWeights, speedBase = 0.96, laneSpread = 1.15, visiting = false, footway = false) => {
    const rawSubchains = footway ? rawPts : guard?.sanitizeWalkerSubchains
      ? guard.sanitizeWalkerSubchains(rawPts, groundAt, {
        clearance: 0.56,
        minGround: 0.56,
        minLength: 5.0,
        heightAt: heightFn,
      })
      : [rawPts];
    const subchains = splitDryWalkableSubchains(rawSubchains || [], heightFn, 0.78);

    if (!subchains || subchains.length === 0) return;

    const prepared = [];
    let sumLen = 0;
    for (const pts of subchains) {
      if (!pts || pts.length < 2) continue;
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
      const totalLen = cum[cum.length - 1];
      if (totalLen >= 5.0) {
        prepared.push({ pts, cum, totalLen });
        sumLen += totalLen;
      }
    }
    if (!prepared.length || sumLen < 5.0) return;

    let assigned = 0;
    for (let sIdx = 0; sIdx < prepared.length; sIdx++) {
      const seg = prepared[sIdx];
      const segCount = sIdx === prepared.length - 1
        ? Math.max(0, count - assigned)
        : Math.max(1, Math.round((count * seg.totalLen) / sumLen));
      assigned += segCount;
      // Lanes through the hamlets already have locals, porters and families.
      // Spread visiting traders out on usable length, including short stubs.
      const capacity=visiting?Math.min(segCount,Math.max(1,Math.floor(seg.totalLen/8.2))):segCount;

      for (let k = 0; k < segCount; k++) {
        const role = roleWeights[(k + Math.floor(rand() * roleWeights.length)) % roleWeights.length];
        const lateral = (rand() - 0.5) * 2 * laneSpread;
        const person={
          role,footway,
          moving: true,
          pts: seg.pts,
          cum: seg.cum,
          totalLen: seg.totalLen,
          heightFn,
          lateral,
          progress: rand() * seg.totalLen * 2,
          speed: speedBase + rand() * 0.36,
          scale: role === 'child' ? (1.06 + rand() * 0.14) : (1.16 + rand() * 0.14),
          tint: pickRoleTint(role),
          phase: rand() * TAU,
        };
        if(k>=capacity)continue;
        if(visiting){
          const u=person.phase/TAU;
          person.progress=(k+.2+.55*u)*seg.totalLen/capacity+(k%2)*seg.totalLen;
          person.opens=5.45+2.23*u;
          person.closes=18.1+u*3.05;
        }
        if(footway){
          person.progress=seg.totalLen*2*(k+.1+.8*person.phase/TAU)/segCount;
        }
        crowdBuckets[role].push(person);
      }
    }
  };

  const chats=[];
  const addConversingCluster = (cx, cz, radius, pairs, heightFn = groundAt) => {
    const roles = ['scholar', 'merchant', 'lady', 'parasolLady', 'townsfolk', 'hawker', 'child'];
    for (let p = 0; p < pairs; p++) {
      const ang = rand() * TAU;
      const dist = 1.2 + rand() * radius;
      const gx = cx + Math.cos(ang) * dist;
      const gz = cz + Math.sin(ang) * dist;
      const gy = heightFn(gx, gz);
      const rawG = groundAt(gx, gz);
      if (gy < 0.82 || (rawG < 0.30 && gy < 1.60) || guard?.pointInObstacle(gx, gz, 0.75, 'walker')) continue;
      if (guard && !guard.pointNearRoad(gx, gz, 11.5)) continue;
      const faceYaw = rand() * TAU;
      const rA = roles[Math.floor(rand() * 6)];
      const rB = p % 3 === 0 ? 'child' : roles[Math.floor(rand() * 5)];
      const dx = Math.sin(faceYaw) * 0.56, dz = Math.cos(faceYaw) * 0.56;
      const yA = heightFn(gx - dx, gz - dz), yB = heightFn(gx + dx, gz + dz);
      if (yA < 0.82 || yB < 0.82) continue;
      if ((groundAt(gx - dx, gz - dz) < 0.30 && yA < 1.60) || (groundAt(gx + dx, gz + dz) < 0.30 && yB < 1.60)) continue;
      if (guard?.pointInObstacle(gx + dx, gz + dz, 0.62, 'walker') || guard?.pointInObstacle(gx - dx, gz - dz, 0.62, 'walker')) continue;
      crowdBuckets[rA].push({
        moving: false,
        x: gx - dx,
        y: yA,
        z: gz - dz,
        yaw: faceYaw,
        scale: rA === 'child' ? 1.08 : (1.16 + rand() * 0.10),
        tint: pickRoleTint(rA),
        phase: rand() * TAU,
      });
      crowdBuckets[rB].push({
        moving: false,
        x: gx + dx,
        y: yB,
        z: gz + dz,
        yaw: faceYaw + Math.PI + (rand() - 0.5) * 0.35,
        scale: rB === 'child' ? 1.08 : (1.16 + rand() * 0.10),
        tint: pickRoleTint(rB),
        phase: rand() * TAU,
      });
      chats.push([crowdBuckets[rA].at(rA===rB?-2:-1),crowdBuckets[rB].at(-1),heightFn]);
    }
  };

  const URBAN_ROLES = ['scholar', 'parasolLady', 'merchant', 'lady', 'townsfolk', 'porter', 'hawker', 'child'];
  const WATER_CITY_ROLES = ['parasolLady', 'scholar', 'lady', 'merchant', 'townsfolk', 'hawker', 'child'];
  const FRONTIER_ROLES = ['merchant', 'townsfolk', 'porter', 'hawker', 'scholar', 'lady', 'parasolLady', 'child'];

  const addFootways=(path,count,ground,roles,speed=1)=>{
    const roads=streetMargins(path,guard);
    for(let side=0;side<2;side++){
      const n=side?Math.floor(count/2):Math.ceil(count/2);
      addWalkerRouteToCrowd(roads[side],n,ground,roles,speed,.044,false,true);
    }
  };
  // 清溪城门到河埠，两条贯通钟鼓楼的御街。
  addFootways([[178,754],[178,1020]],134,qingxiHeightAt,URBAN_ROLES);
  addFootways([[38,886],[326,886]],124,qingxiHeightAt,URBAN_ROLES,.976);
  // 穿城河两岸瓦子酒肆长街与虹桥/州桥
  addWalkerRouteToCrowd([[86, 851.5], [136, 851.5], [190, 851.5], [248, 851.5], [272, 851.5]], 42, qingxiHeightAt, WATER_CITY_ROLES, 0.92, 0.95);
  addWalkerRouteToCrowd([[86, 828.5], [136, 828.5], [194, 828.5], [248, 828.5], [272, 828.5]], 38, qingxiHeightAt, WATER_CITY_ROLES, 0.92, 0.95);
  // 四大坊巷纵横支街与北门临江大漕埠
  addWalkerRouteToCrowd([[130.0, 810], [130.0, 882], [130.0, 960]], 22, qingxiHeightAt, URBAN_ROLES, 0.92, 0.80);
  addWalkerRouteToCrowd([[80.8, 900.2], [80.8, 962.0], [130.0, 962.0]], 20, qingxiHeightAt, URBAN_ROLES, 0.92, 0.55);
  addWalkerRouteToCrowd([[232, 810], [232, 882], [232, 960]], 34, qingxiHeightAt, URBAN_ROLES, 0.92, 0.90);
  addWalkerRouteToCrowd([[152, 926], [178, 926], [268, 926]], 28, qingxiHeightAt, URBAN_ROLES, 0.92, 0.90);
  addWalkerRouteToCrowd([[116, 754], [178, 754], [242, 754]], 36, qingxiHeightAt, URBAN_ROLES, 0.96, 1.25);
  addConversingCluster(178, 886, 11.0, 12, qingxiHeightAt);
  addConversingCluster(178, 756, 14.0, 9, qingxiHeightAt);
  addConversingCluster(212, 851, 8.0, 7, qingxiHeightAt);
  addConversingCluster(132, 851, 8.0, 6, qingxiHeightAt);
  addConversingCluster(178, 940, 9.0, 6, qingxiHeightAt);

  // 2) 锦溪州城（严格沿有古桥跨接的主干青石大街 + 岛内封闭河岸廊道漫步，100% 杜绝无桥涉水过河！）
  for (const [ax, az, bx, bz, cnt] of [
    [4158, 826, 4158, 1194, 34],
    [4204.2, 1077.5, 4204.2, 1194.5, 22],
    [4244, 941, 4244, 996, 16],
    [4328, 764, 4328, 1077.2, 42],
    [4347.5, 1077.5, 4347.5, 1194.5, 24],
    [4394, 828, 4394, 1192, 42],
    [4464, 869, 4464, 940, 18],
    [4482, 968, 4482, 1072, 18],
    [4440, 1079, 4440, 1194, 22],
    [4562, 828, 4562, 1192, 34],
    [4142, 848, 4412, 848, 30],
    [4310, 926, 4578, 926, 30],
    [4142, 980, 4578, 980, 44],
    [4142, 1040, 4578, 1040, 44],
    [4205, 1077.2, 4347, 1077.2, 22],
    [4205, 1195.0, 4347, 1195.0, 22],
    [4216, 782, 4504, 782, 32],
  ]) {
    if(az===bz && [980,1040,782].includes(az)) {
      addFootways([[ax,az],[bx,bz]],cnt,jinxiHeightAt,WATER_CITY_ROLES,.96);
    } else addWalkerRouteToCrowd([[ax, az], [bx, bz]], cnt, jinxiHeightAt, WATER_CITY_ROLES, 0.96, 0.90);
  }
  // 沿五道弯曲运河双岸临水青石步道的曲水漫步人流（精准贴合蜿蜒河岸线，绝不涉水！）
  for (let k = 0; k < 5; k++) {
    for (const side of [-1, 1]) {
      for (const [za, zb] of [[825, 871], [898, 941], [1079, 1122]]) {
        if (k === 1 && za > 1070) continue;
        const pts = [];
        for (let s = 0; s <= 6; s++) {
          const pz = THREE.MathUtils.lerp(za, zb, s / 6);
          const bx = evalJinxiLongCanalX(k, pz) + side * (evalJinxiLongCanalHalfW(k, pz) + 1.35);
          pts.push([bx, pz]);
        }
        addWalkerRouteToCrowd(pts, 4, jinxiHeightAt, WATER_CITY_ROLES, 0.92, 0.35);
      }
    }
  }
  addConversingCluster(4328, 784, 8.5, 8, jinxiHeightAt);
  addConversingCluster(4328, 982, 7.5, 7, jinxiHeightAt);
  addConversingCluster(4394, 1038, 7.5, 7, jinxiHeightAt);
  addConversingCluster(4244, 942, 6.5, 6, jinxiHeightAt);
  addConversingCluster(4560, 1010, 7.5, 6, jinxiHeightAt);

  // 3) 云朔山城（精准坐标 cx=-2640, cz=-1615！三叠石城海贸港埠、飞阁天街与上城瓮城全面繁华，~420 人）
  const yx = -2640;
  const yunshuoMid1 = [];
  const yunshuoMid2 = [];
  for (let xOff = -88; xOff <= 88; xOff += 11) {
    const arch = 7.5 * (1 - (xOff / 108) * (xOff / 108));
    yunshuoMid1.push([yx + xOff, -1586 + arch]);
    yunshuoMid2.push([yx + xOff, -1622 + arch * 0.7]);
  }
  addFootways([[yx - 88, -1478], [yx, -1478], [yx + 88, -1478]], 56, yunshuoHeightAt, FRONTIER_ROLES, 1.00);
  addWalkerRouteToCrowd([[yx - 88, -1516], [yx, -1516], [yx + 88, -1516]], 48, yunshuoHeightAt, FRONTIER_ROLES, 0.98, 1.25);
  addFootways(yunshuoMid1, 58, yunshuoHeightAt, FRONTIER_ROLES, 0.98);
  addWalkerRouteToCrowd(yunshuoMid2, 52, yunshuoHeightAt, FRONTIER_ROLES, 0.96, 1.20);
  addFootways([[yx - 72, -1706], [yx - 6, -1706], [yx + 72, -1706]], 40, yunshuoHeightAt, FRONTIER_ROLES, 0.94);
  addWalkerRouteToCrowd([[yx, -1449], [yx, -1534], [yx, -1564], [yx - 6, -1652], [yx - 6, -1718]], 54, yunshuoHeightAt, FRONTIER_ROLES, 0.96, 1.15);
  addWalkerRouteToCrowd([[yx - 58, -1473.3], [yx - 58, -1535], [yx - 58, -1562], [yx - 58, -1622]], 28, yunshuoHeightAt, FRONTIER_ROLES, 0.92, 0.95);
  addWalkerRouteToCrowd([[yx + 58, -1473.3], [yx + 58, -1535], [yx + 58, -1562], [yx + 58, -1622]], 28, yunshuoHeightAt, FRONTIER_ROLES, 0.92, 0.95);
  addConversingCluster(yx, -1478, 10.5, 9, yunshuoHeightAt);
  addConversingCluster(yx - 2, -1608, 9.5, 9, yunshuoHeightAt);
  addConversingCluster(yx - 6, -1706, 8.5, 6, yunshuoHeightAt);

  // 4) 八座南北特色市镇（动态读取 MARKET_TOWN_SPECS 真实旋转主街！彻底根除草地无人路悬空人群与招幌）+ 江心桥村赶集人流
  const townMainLocal = MARKET_STREET;
  const townStreets = [
    ...MARKET_TOWN_SPECS.map(({ cx: tx, cz: tz, yaw: tyaw }) => {
      const c = Math.cos(tyaw), s = Math.sin(tyaw);
      return townMainLocal.map(([u, v]) => [tx + u * c + v * s, tz - u * s + v * c]);
    }),
    [[-8610 - 44, -435], [-8610 + 48, -435]],
    [[-1120 - 40, -1658], [-1120 + 40, -1658]],
    [[8120 - 44, -1585], [8120 + 44, -1585]],
    [[-428, -34], [-398, -31], [-366, -35]],
    [[-1468, 274], [-1406, 274]],
    [[-1768, 404], [-1706, 404]],
    [[1452, 294], [1514, 294]],
    [[2662, 394], [2724, 394]],
  ];
  for (const seg of townStreets) {
    const visiting=townStreets.indexOf(seg)>=townStreets.length-5;
    if(visiting)addWalkerRouteToCrowd(seg,24,townStreetHeightAt,URBAN_ROLES,.96,.64,true);
    else addFootways(seg,24,townStreetHeightAt,URBAN_ROLES,.96);
    const mid = seg[Math.floor(seg.length * 0.5)];
    addConversingCluster(mid[0], mid[1] + 2.0, 5.2, visiting?1:3, townStreetHeightAt);
  }


  // Spread shop visitors down the lanes. The cart paths on the towpath
  // remain clear and the same walkers now reach the southern market.
  for(const [points,count] of [
    [[[150,896],[150,956]],6], [[[188,910],[229,910]],5],
    [[[234,961.5],[275,961.5]],5], [[[123.5,814],[123.5,849]],4],
    [[[117,1014],[171,1014]],6], [[[186,1034.5],[214,1034.5]],4],
  ])addWalkerRouteToCrowd(points,count,qingxiHeightAt,URBAN_ROLES,.912,.536,true);

  // ============================================================================
  // 一（续）、城池高辨识度动态风物四件套：
  //   1) 宋式彩棚骡马太平车（Carriages） & 执缰骏马骑士（Riders）
  //   2) 迎风招展城头旌旗与市肆酒幌（Wind Banners）
  //   3) 绕城钟鼓楼/崇楼振翅盘旋白鸽群（Pigeon Flocks）
  //   4) 城郭万家袅袅炊烟（Chimney Hearth Smoke）
  // ============================================================================
  const dynAssets = createUrbanDynamicAssetGeometries();
  const carriageList = [];
  const riderList = [];
  const coachScale=.96;
  let vehicleId=0;

  const addVehicleRoute = (kind, rawPts, count, heightFn, speedBase = 2.35, junction = null) => {
    const rawSubchains = guard?.sanitizeWalkerSubchains
      ? guard.sanitizeWalkerSubchains(rawPts, groundAt, {
        clearance: 0.92,
        minGround: 0.62,
        minLength: 18.0,
        heightAt: heightFn,
      })
      : [rawPts];
    const subchains = splitDryWalkableSubchains(rawSubchains || [], heightFn, 0.82);
    if (!subchains?.length) return;

    for (const pts of subchains) {
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
      const totalLen = cum[cum.length - 1];
      if (totalLen < 18.0) continue;
      const n = Math.max(1, Math.round(count / subchains.length));
      const target = kind === 'carriage' ? carriageList : riderList;
      for (let k = 0; k < n; k++) {
        target.push({
          id:++vehicleId,kind,moving:true,halfWheelbase:kind==='carriage'?1.15:.56,
          pts,
          cum,
          totalLen,
          heightFn,
          junction,
          progress: ((k + rand() * 0.65) / n) * totalLen * 2,
          speed: speedBase + rand() * 0.65,
          scale: kind === 'carriage' ? (1.02 + rand() * 0.08) : (1.06 + rand() * 0.10),
          tint: PARASOL_AND_CANOPY_PALETTE[Math.floor(rand() * PARASOL_AND_CANOPY_PALETTE.length)],
          phase: rand() * TAU,
        });
        target.at(-1).cruiseSpeed=target.at(-1).speed;
      }
    }
  };

  // 清溪御街与城外官道车水马龙
  const northSouth={at:132,beat:12.4,shift:0};
  const eastWest={at:140,beat:12.4,shift:.5};
  addVehicleRoute('carriage', [[178, 754], [178, 804], [178, 886], [178, 966], [178, 1020]], 8, qingxiHeightAt, 2.25,northSouth);
  addVehicleRoute('carriage', [[38, 886], [84, 886], [178, 886], [276, 886], [326, 886]], 8, qingxiHeightAt, 2.20,eastWest);
  addVehicleRoute('rider', [[178, 754], [178, 886], [178, 1020]], 8, qingxiHeightAt, 3.35,northSouth);
  addVehicleRoute('rider', [[38, 886], [178, 886], [326, 886]], 8, qingxiHeightAt, 3.25,eastWest);

  // 锦溪州城北关山塘桥街与通衢有桥大街车马（严禁在城外无桥河网草地行驶！）
  addVehicleRoute('carriage', [[4216, 782], [4296, 782], [4360, 782], [4424, 782], [4504, 782]], 6, jinxiHeightAt, 2.15);
  addVehicleRoute('carriage', [[4142, 980], [4296, 980], [4360, 980], [4424, 980], [4578, 980]], 6, jinxiHeightAt, 2.15);
  addVehicleRoute('rider', [[4216, 782], [4360, 782], [4504, 782]], 7, jinxiHeightAt, 3.20);
  addVehicleRoute('rider', [[4142, 1040], [4296, 1040], [4360, 1040], [4424, 1040], [4578, 1040]], 6, jinxiHeightAt, 3.10);

  // 云朔山城海贸大街、天街与上城车马骑队
  addVehicleRoute('carriage', [[yx - 88, -1478], [yx, -1478], [yx + 88, -1478]], 7, yunshuoHeightAt, 2.25);
  addVehicleRoute('carriage', yunshuoMid1, 6, yunshuoHeightAt, 2.15);
  addVehicleRoute('rider', [[yx - 88, -1478], [yx, -1478], [yx + 88, -1478]], 8, yunshuoHeightAt, 3.40);
  addVehicleRoute('rider', yunshuoMid1, 7, yunshuoHeightAt, 3.30);
  addVehicleRoute('rider', [[yx - 70, -1706], [yx + 70, -1706]], 5, yunshuoHeightAt, 3.20);

  // 八座市镇长街驿骑与太平车
  for (const seg of townStreets.slice(0, 8)) {
    addVehicleRoute('carriage', seg, 2, townStreetHeightAt, 2.10);
    addVehicleRoute('rider', seg, 2, townStreetHeightAt, 3.15);
  }
  const vehicles=[...riderList,...carriageList];
  const avenues=startTownTraffic(vehicles);
  const drive=createStreetDriver(vehicles);
  planFootpaths(crowdBuckets,chats,avenues,vehicles,guard);

  const visitors = Object.values(crowdBuckets).flat().filter(p=>p.opens!==undefined);
  const crowdMeshes = {};
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let totalCrowdCount = 0;

  for (const key of crowdKeys) {
    const list = crowdBuckets[key];
    if (!list.length) continue;
    totalCrowdCount += list.length;
    const geo = crowdGeos[key].clone();
    let animAttr = null;
    let baseAnim = null;
    if (!useBrowserMorph) {
      const animArr = new Float32Array(list.length * 4);
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        animArr[i * 4] = item.phase;
        animArr[i * 4 + 1] = item.moving ? item.speed * 5.6 : 1.65;
        animArr[i * 4 + 2] = item.moving ? 0.25 : 0.0;
        animArr[i * 4 + 3] = item.moving ? 0.0 : 1.0;
      }
      animAttr = new THREE.InstancedBufferAttribute(animArr, 4);
      geo.setAttribute('aCrowdAnim', animAttr);
      baseAnim = new Float32Array(animArr);
    }
    const roleMat = (key === 'parasolLady' || key === 'hawker') ? crowdMatDouble : crowdMat;
    const inst = new THREE.InstancedMesh(geo, roleMat, list.length);
    inst.name = `song-urban-crowd-${key}`;
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      tmpColor.setHex(item.tint);
      inst.setColorAt(i, tmpColor);
      if (!item.moving) {
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, item.yaw, 0);
        dummy.scale.setScalar(item.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
    }
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    const morphDriver = useBrowserMorph ? createInstancedMorphDriver(inst) : null;
    root.add(inst);
    crowdMeshes[key] = {
      mesh: inst,
      list,
      baseMat: new Float32Array(inst.instanceMatrix.array),
      baseCol: inst.instanceColor ? new Float32Array(inst.instanceColor.array) : null,
      baseAnim,
      animAttr,
      morphDriver,
      compacted: false,
    };
  }

  let carriageMesh = null;
  let mwCarriageBuckets = null;
  if (carriageList.length > 0) {
    const cGeo = dynAssets.carriage.clone();
    const animArr = new Float32Array(carriageList.length * 4);
    for (let i = 0; i < carriageList.length; i++) {
      animArr[i * 4] = carriageList[i].phase;
      animArr[i * 4 + 1] = carriageList[i].speed * 3.6;
      animArr[i * 4 + 2] = 0.22;
      animArr[i * 4 + 3] = 1.0;
    }
    const cAnimAttr = new THREE.InstancedBufferAttribute(animArr, 4);
    cAnimAttr.setUsage(THREE.DynamicDrawUsage);
    cGeo.setAttribute('aVehAnim', cAnimAttr);
    carriageMesh = new THREE.InstancedMesh(cGeo, createCarriageAndRiderMaterial(timeUniform, { isCarriage: true }), carriageList.length);
    carriageMesh.userData._animAttr = cAnimAttr;
    carriageMesh.name = 'song-urban-carriages';
    carriageMesh.frustumCulled = false;
    carriageMesh.receiveShadow = true;
    carriageMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < carriageList.length; i++) {
      tmpColor.setHex(carriageList[i].tint);
      carriageMesh.setColorAt(i, tmpColor);
    }
    if (carriageMesh.instanceColor) carriageMesh.instanceColor.needsUpdate = true;
    root.add(carriageMesh);
  }

  let riderMesh = null;
  if (riderList.length > 0) {
    const rGeo = dynAssets.rider.clone();
    const animArr = new Float32Array(riderList.length * 4);
    for (let i = 0; i < riderList.length; i++) {
      animArr[i * 4] = riderList[i].phase;
      animArr[i * 4 + 1] = riderList[i].speed * 3.4;
      animArr[i * 4 + 2] = 0.26;
      animArr[i * 4 + 3] = 1.0;
    }
    const rAnimAttr = new THREE.InstancedBufferAttribute(animArr, 4);
    rGeo.setAttribute('aVehAnim', rAnimAttr);
    riderMesh = new THREE.InstancedMesh(rGeo, createCarriageAndRiderMaterial(timeUniform, { isCarriage: false }), riderList.length);
    riderMesh.userData._animAttr = rAnimAttr;
    riderMesh.name = 'song-urban-riders';
    riderMesh.frustumCulled = false;
    riderMesh.receiveShadow = true;
    riderMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < riderList.length; i++) {
      tmpColor.setHex(riderList[i].tint);
      riderMesh.setColorAt(i, tmpColor);
    }
    if (riderMesh.instanceColor) riderMesh.instanceColor.needsUpdate = true;
    root.add(riderMesh);
  }

  // 2) 迎风招展城门大纛旌旗与长街酒楼招幌（静态矩阵 + GPU 顶点迎风猎猎波动，仅 1 Draw Call！）
  const bannerSpecs = [];
  const pushBanner = (x, y, z, yaw = 0, scale = 1.0, tint = null, isRampart = false) => {
    if (!isRampart) {
      if (groundAt(x, z) < 1.55) return;
      if (guard && !guard.pointNearRoad(x, z, 7.2)) return;
      if (x >= 4200 && x <= 4346 && z >= 1076 && z <= 1196) return;
      if (x >= 80 && x <= 132 && z >= 899 && z <= 963) return;
    }
    bannerSpecs.push({
      x,
      y,
      z,
      yaw,
      scale,
      tint: tint ?? BANNER_SILK_PALETTE[Math.floor(rand() * BANNER_SILK_PALETTE.length)],
      phase: rand() * TAU,
      speed: 3.4 + rand() * 1.4,
    });
  };

  // 清溪四门城垣旌旗与御街酒幌（匹配 6.80m 县城墙高）
  for (let bx = 92; bx <= 264; bx += 22) {
    if (Math.abs(bx - 178) < 12) continue;
    pushBanner(bx, qingxiHeightAt(bx, 804) + 7.75, 804, 0.18, 1.15, 0xc93b2c, true);
    pushBanner(bx, qingxiHeightAt(bx, 968) + 7.75, 968, 0.18, 1.15, 0xc93b2c, true);
  }
  for (let bz = 820; bz <= 952; bz += 22) {
    if (Math.abs(bz - 886) < 14) continue;
    pushBanner(76, qingxiHeightAt(76, bz) + 7.75, bz, 0.25, 1.15, 0xdda036, true);
    pushBanner(280, qingxiHeightAt(280, bz) + 7.75, bz, 0.25, 1.15, 0xdda036, true);
  }
  for (let zOff = 816; zOff <= 956; zOff += 18) {
    if (Math.abs(zOff - 886) < 12 || Math.abs(zOff - 840) < 12) continue;
    pushBanner(178 - 6.2, qingxiHeightAt(178 - 6.2, zOff), zOff, 0.15, 0.92);
    pushBanner(178 + 6.2, qingxiHeightAt(178 + 6.2, zOff), zOff, 2.95, 0.92);
  }
  for (let xOff = 96; xOff <= 262; xOff += 20) {
    if (Math.abs(xOff - 178) < 12) continue;
    pushBanner(xOff, qingxiHeightAt(xOff, 886 - 5.8), 886 - 5.8, 1.35, 0.90);
    pushBanner(xOff, qingxiHeightAt(xOff, 886 + 5.8), 886 + 5.8, -1.55, 0.90);
  }

  // 锦溪州城城垣大纛旌旗 + 河埠廊街与拱桥彩幡酒幌
  for (const bx of [4160, 4220, 4270, 4390, 4460, 4560]) {
    pushBanner(bx, 2.32 + 8.40 + 1.05, 816, 0.16, 1.22, 0xc93b2c, true);
    pushBanner(bx, 2.32 + 8.40 + 1.05, 1204, 0.16, 1.22, 0xc93b2c, true);
  }
  for (const bx of [4181, 4203, 4285, 4307, 4349, 4371, 4413, 4435, 4517, 4539]) {
    for (let bz = 836; bz <= 1184; bz += 32) {
      const gy = jinxiHeightAt(bx, bz);
      if (gy > 0.7) pushBanner(bx, gy, bz, (bx % 2 === 0 ? 0.2 : 2.9), 0.92);
    }
  }
  for (const bz of [874, 894, 944, 964, 1056, 1076, 1126, 1146]) {
    for (let bx = 4150; bx <= 4570; bx += 42) {
      const gy = jinxiHeightAt(bx, bz);
      if (gy > 0.7) pushBanner(bx, gy, bz, 1.45, 0.90);
    }
  }

  // 云朔山城崖顶雉堞战旗与天街商幌
  for (let xOff = -88; xOff <= 88; xOff += 18) {
    pushBanner(yx + xOff, groundAt(yx + xOff, -1492) + 0.6, -1492, 0.15, 1.12, 0xc93b2c);
    pushBanner(yx + xOff, groundAt(yx + xOff, -1548) + 0.8, -1548, 0.12, 1.18, 0xc93b2c);
    pushBanner(yx + xOff, groundAt(yx + xOff, -1668) + 0.8, -1668, 0.12, 1.18, 0xdda036);
    pushBanner(yx + xOff, groundAt(yx + xOff, -1582), -1582, 0.35, 0.94);
  }

  // 八座市镇街口与双侧酒旗招幌（顺应真实街道切向与法向）
  for (const seg of townStreets.slice(0, 8)) {
    const a = seg[0], b = seg[seg.length - 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    for (const t of [0.15, 0.38, 0.62, 0.85]) {
      for (const side of [-1, 1]) {
        const fx = THREE.MathUtils.lerp(a[0], b[0], t) + nx * side * 4.2;
        const fz = THREE.MathUtils.lerp(a[1], b[1], t) + nz * side * 4.2;
        const fy = groundAt(fx, fz);
        if (fy > 0.7 && !guard?.pointInObstacle(fx, fz, 0.45, 'walker')) {
          pushBanner(fx, fy, fz, side > 0 ? 0.25 : 2.85, 0.95);
        }
      }
    }
  }

  let bannerMesh = null;
  let bannerBaseMat = null;
  let bannerBaseCol = null;
  let bannerBaseAnim = null;
  let bannerAnimAttr = null;
  let bannerLastVx = Infinity;
  let bannerLastVz = Infinity;
  if (bannerSpecs.length > 0) {
    const bGeo = dynAssets.banner.clone();
    const animArr = new Float32Array(bannerSpecs.length * 4);
    for (let i = 0; i < bannerSpecs.length; i++) {
      animArr[i * 4] = bannerSpecs[i].phase;
      animArr[i * 4 + 1] = bannerSpecs[i].speed;
    }
    bannerBaseAnim = new Float32Array(animArr);
    bannerAnimAttr = new THREE.InstancedBufferAttribute(animArr, 4);
    bGeo.setAttribute('aBannerAnim', bannerAnimAttr);
    bannerMesh = new THREE.InstancedMesh(bGeo, createWindBannerMaterial(timeUniform), bannerSpecs.length);
    bannerMesh.name = 'song-urban-wind-banners';
    bannerMesh.frustumCulled = false;
    for (let i = 0; i < bannerSpecs.length; i++) {
      const s = bannerSpecs[i];
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.yaw, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      bannerMesh.setMatrixAt(i, dummy.matrix);
      tmpColor.setHex(s.tint);
      bannerMesh.setColorAt(i, tmpColor);
    }
    if (bannerMesh.instanceColor) bannerMesh.instanceColor.needsUpdate = true;
    bannerBaseMat = new Float32Array(bannerMesh.instanceMatrix.array);
    bannerBaseCol = bannerMesh.instanceColor ? new Float32Array(bannerMesh.instanceColor.array) : null;
    root.add(bannerMesh);
  }

  // 3) 三座大城钟鼓楼/飞阁崇楼上空盘旋白鸽群（108 只，仅 1 Draw Call！）
  const pigeonHubs = [
    { cx: 178, cy: 26, cz: 886, rx: 32, rz: 26, count: 24 },
    { cx: 214, cy: 24, cz: 842, rx: 24, rz: 20, count: 16 },
    { cx: 4360, cy: 26, cz: 982, rx: 36, rz: 28, count: 28 },
    { cx: -2640, cy: 36, cz: -1597, rx: 34, rz: 26, count: 24 },
    { cx: -2640, cy: 24, cz: -1497, rx: 26, rz: 20, count: 16 },
  ];
  const pigeonList = [];
  for (const ph of pigeonHubs) {
    for (let k = 0; k < ph.count; k++) {
      pigeonList.push({
        cx: ph.cx,
        cy: ph.cy + (rand() - 0.5) * 8.5,
        cz: ph.cz,
        rx: ph.rx * (0.72 + rand() * 0.48),
        rz: ph.rz * (0.72 + rand() * 0.48),
        angSpeed: (0.28 + rand() * 0.16) * (k % 3 === 0 ? -1 : 1),
        bobAmp: 1.2 + rand() * 1.6,
        phase: (k / ph.count) * TAU + rand() * 0.6,
        scale: 1.15 + rand() * 0.28,
      });
    }
  }
  const pGeo = dynAssets.pigeon.clone();
  const pAnim = new Float32Array(pigeonList.length * 4);
  for (let i = 0; i < pigeonList.length; i++) {
    pAnim[i * 4] = pigeonList[i].phase;
    pAnim[i * 4 + 1] = 11.5 + (i % 5) * 1.1;
  }
  pGeo.setAttribute('aBirdAnim', new THREE.InstancedBufferAttribute(pAnim, 4));
  const pigeonMesh = new THREE.InstancedMesh(pGeo, createPigeonFlockMaterial(timeUniform), pigeonList.length);
  pigeonMesh.name = 'song-urban-pigeon-flocks';
  pigeonMesh.frustumCulled = false;
  pigeonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(pigeonMesh);

  // 4) 城池与市镇万家屋顶袅袅炊烟（Points 粒子柔和升腾，仅 1 Draw Call！）
  const smokeAnchors = [];
  const smokeSeedSpots = [
    ...Array.from({ length: 28 }, (_, i) => [94 + (i % 7) * 26, 818 + Math.floor(i / 7) * 42]),
    ...Array.from({ length: 36 }, (_, i) => [4152 + (i % 6) * 82, 836 + Math.floor(i / 6) * 68]),
    ...Array.from({ length: 24 }, (_, i) => [-2715 + (i % 6) * 30, -1485 - Math.floor(i / 6) * 52]),
    ...townStreets.slice(0, 8).flatMap(seg => [
      [seg[0][0] + 18, seg[0][1] - 10],
      [seg[0][0] + 56, seg[0][1] + 10],
    ]),
  ];
  for (const [sx, sz] of smokeSeedSpots) {
    const sy = groundAt(sx, sz);
    if (sy > 0.6) {
      for (let puff = 0; puff < 3; puff++) {
        smokeAnchors.push({
          baseX: sx + (rand() - 0.5) * 4.0,
          baseY: sy + 5.6 + rand() * 2.4,
          baseZ: sz + (rand() - 0.5) * 4.0,
          phase: puff / 3 + rand() * 0.33,
          riseSpeed: 0.085 + rand() * 0.035,
          driftX: 3.4 + rand() * 2.2,
          driftZ: (rand() - 0.5) * 2.4,
        });
      }
    }
  }
  const { sprite: urbanSmokePoints, material: smokeMat, attributes: smokeAttrs } = createInstancedParticleSprite({
    name: 'song-urban-chimney-smoke',
    positions: new Float32Array(smokeAnchors.length * 3),
    count: smokeAnchors.length,
    dynamicPositions: true,
    materialOptions: {
      map: makeSoftSmokeTexture(), color: 0xebe7dd, size: 4.8,
      sizeAttenuation: true, opacity: 0.26,
    },
  });
  urbanSmokePoints.count = 0;
  root.add(urbanSmokePoints);

  // ============================================================================
  // 二、城乡家畜家禽 + 旷野野生动物群
  // ============================================================================
  const animalGeos = createWildernessAndLivestockGeometries();
  const speciesDefs = {
    dog: { legTopY: 0.34, neckZ: 0.22, tailZ: 0.22, scale: [0.95, 1.15] },
    cat: { legTopY: 0.178, neckZ: 0.119, tailZ: 0.20, scale: [0.89, 1.07] },
    horse: { legTopY: 0.90, neckZ: 0.44, tailZ: 0.50, scale: [0.96, 1.12] },
    donkey: { legTopY: 0.64, neckZ: 0.42, tailZ: 0.50, scale: [0.92, 1.06] },
    buffalo: { legTopY: 0.74, neckZ: 0.46, tailZ: 0.54, scale: [0.94, 1.10] },
    goat: { legTopY: 0.444, neckZ: 0.20, tailZ: 0.36, browses: true, scale: [0.92, 1.12] },
    chicken: { legTopY: 0.15, neckZ: 0.08, tailZ: 0.10, isBiped: true, pecks: true, scale: [0.95, 1.22] },
    goose: { legTopY: 0.16, neckZ: 0.12, tailZ: 0.16, isBiped: true, scale: [0.95, 1.18] },
    deer: { legTopY: 0.68, neckZ: 0.24, tailZ: 0.34, scale: [0.92, 1.16] },
    hare: { legTopY: 0.16, neckZ: 0.14, tailZ: 0.16, scale: [0.95, 1.22] },
    fox: { legTopY: 0.28, neckZ: 0.18, tailZ: 0.22, scale: [0.96, 1.16] },
    wolf: { legTopY: 0.42, neckZ: 0.28, tailZ: 0.30, scale: [0.96, 1.14] },
    boar: { legTopY: 0.32, neckZ: 0.24, tailZ: 0.28, scale: [0.88, 1.16] },
    pheasant: { legTopY: 0.18, neckZ: 0.09, tailZ: 0.14, isBiped: true, scale: [0.98, 1.22] },
    monkey: { legTopY: 0.22, neckZ: 0.06, tailZ: 0.12, scale: [0.92, 1.15] },
    egret: { legTopY: 0.40, neckZ: 0.14, tailZ: 0.18, isBiped: true, scale: [0.96, 1.18] },
    mallard: { legTopY: 0.0, neckZ: 0.14, tailZ: 0.16, isAquatic: true, scale: [0.95, 1.18] },
    koi: { legTopY: 0.0, neckZ: 0.12, tailZ: 0.08, isAquatic: true, scale: [0.95, 1.35] },
    turtle: { legTopY: 0.04, neckZ: 0.14, tailZ: 0.12, scale: [0.95, 1.25] },
  };

  const animalBuckets = {};
  for (const sp of Object.keys(speciesDefs)) animalBuckets[sp] = [];

  let domesticAnimalCount = 0;
  let wildernessAnimalCount = 0;

  const pushAnimal = (species, record, isWilderness) => {
    const def = speciesDefs[species];
    const tints = COAT_TINTS[species] ?? [0xffffff];
    const scale = record.scale ?? THREE.MathUtils.lerp(def.scale[0], def.scale[1], rand());
    animalBuckets[species].push({
      ...record,
      scale,
      tint: tints[Math.floor(rand() * tints.length)],
      phase: rand() * TAU,
      isWilderness,
    });
    if (isWilderness) wildernessAnimalCount++;
    else domesticAnimalCount++;
  };

  // 严格区分府城/县城/水城/市镇城池核心区：城池内严禁散养鸡鸭鹅、水牛与山羊，仅保留骏马驴骡、看家犬猫与河中红白锦鲤！
  const RURAL_ONLY_SPECIES = new Set(['chicken', 'goose', 'mallard', 'buffalo', 'goat']);

  // 严格避让城池内湖（锦溪「烟雨翠湖」「水心荡」与清溪「翠微内湖」）驳岸石栏，杜绝马驴犬立于湖石栏顶！
  const isNearInnerCityLake = (wx, wz) => {
    if (Math.hypot((wx - 4244.0) / 39.5, (wz - 1101.0) / 23.5) < 1.0) return true;
    if (Math.abs(wx - 4360.0) < 23.5 && Math.abs(wz - 1010.0) < 21.5) return true;
    if (Math.hypot((wx - 104.5) / 29.5, (wz - 929.0) / 21.5) < 1.0) return true;
    return false;
  };

  const tryPlaceOrbitOrStaticAnimal = (species, cx, cz, {
    minR = 0,
    maxR = 10,
    roamRadius = 0,
    speed = 0.55,
    minY = 0.72,
    maxY = 120,
    maxSlope = 1.6,
    avoidRoads = true,
    isWilderness = true,
    scale = null,
  } = {}) => {
    for (let attempt = 0; attempt < 10; attempt++) {
      const a = rand() * TAU;
      const r = minR + Math.sqrt(rand()) * (maxR - minR);
      const px = cx + Math.cos(a) * r;
      const pz = cz + Math.sin(a) * r;
      if (isNearInnerCityLake(px, pz)) continue;
      if (RURAL_ONLY_SPECIES.has(species) && isInsideUrbanCityZone(px, pz)) continue;
      const py = isClearGround(px, pz, minY, maxY, maxSlope, 0.7, avoidRoads);
      if (py === null) continue;

      if (roamRadius > 0.5) {
        let validOrbit = true;
        for (let k = 0; k < 8; k++) {
          const oa = (k / 8) * TAU;
          const ox = px + Math.cos(oa) * roamRadius;
          const oz = pz + Math.sin(oa) * roamRadius * 0.72;
          if (isNearInnerCityLake(ox, oz)) {
            validOrbit = false;
            break;
          }
          if (RURAL_ONLY_SPECIES.has(species) && isInsideUrbanCityZone(ox, oz)) {
            validOrbit = false;
            break;
          }
          if (isClearGround(ox, oz, minY, maxY, maxSlope + 0.5, 0.65, false) === null) {
            validOrbit = false;
            break;
          }
        }
        if (validOrbit) {
          pushAnimal(species, {
            mode: 'orbit',
            cx: px,
            cz: pz,
            rx: roamRadius,
            rz: roamRadius * 0.72,
            speed,
            scale,
          }, isWilderness);
          return true;
        }
      }

      pushAnimal(species, {
        mode: 'static',
        x: px,
        y: py,
        z: pz,
        yaw: rand() * TAU,
        scale,
      }, isWilderness);
      return true;
    }
    return false;
  };

  // (A) 城池与市镇驿马、驮驴、守门黄犬、檐下卧猫（严格对齐 MARKET_TOWN_SPECS 与北境市镇坐标！）
  const cityHubs = [
    { x: 178, z: 886, r: 95 },
    { x: 4360, z: 1010, r: 195 },
    { x: -2640, z: -1595, r: 115 },
    ...MARKET_TOWN_SPECS.map(sp => ({ x: sp.cx, z: sp.cz, r: 44 })),
    { x: -8610, z: -435, r: 46 },
    { x: -1120, z: -1635, r: 44 },
    { x: 8120, z: -1585, r: 44 },
  ];
  for (const hub of cityHubs) {
    const isMajorCity = hub.r >= 90;
    const horseCount = isMajorCity ? 10 : 4;
    const donkeyCount = isMajorCity ? 8 : 3;
    const dogCount = isMajorCity ? 12 : 4;
    const catCount = isMajorCity ? 9 : 3;
    for (let i = 0; i < horseCount; i++) {
      tryPlaceOrbitOrStaticAnimal('horse', hub.x, hub.z, { minR: 10, maxR: hub.r, roamRadius: i % 2 === 0 ? 5.0 : 0, speed: 0.78, avoidRoads: true, isWilderness: false });
    }
    for (let i = 0; i < donkeyCount; i++) {
      tryPlaceOrbitOrStaticAnimal('donkey', hub.x, hub.z, { minR: 8, maxR: hub.r, roamRadius: i % 2 === 0 ? 4.5 : 0, speed: 0.62, avoidRoads: true, isWilderness: false });
    }
    for (let i = 0; i < dogCount; i++) {
      tryPlaceOrbitOrStaticAnimal('dog', hub.x, hub.z, { minR: 6, maxR: hub.r, roamRadius: 5.2, speed: 0.85, avoidRoads: false, isWilderness: false });
    }
    for (let i = 0; i < catCount; i++) {
      tryPlaceOrbitOrStaticAnimal('cat', hub.x, hub.z, { minR: 6, maxR: hub.r, roamRadius: 0, avoidRoads: true, isWilderness: false });
    }
  }

  // 锦溪州城五纵五横水道与清溪穿城河：城池水道清雅游弋红白锦鲤群（杜绝城内河街漂满农家鸡鸭鹅！）
  const canalLanes = [
    { x0: 4192, z0: 824, x1: 4192, z1: 1196, count: 12 },
    { x0: 4296, z0: 824, x1: 4296, z1: 1196, count: 14 },
    { x0: 4360, z0: 824, x1: 4360, z1: 1196, count: 18 },
    { x0: 4424, z0: 824, x1: 4424, z1: 1196, count: 14 },
    { x0: 4528, z0: 824, x1: 4528, z1: 1196, count: 12 },
    { x0: 4138, z0: 884, x1: 4582, z1: 884, count: 10 },
    { x0: 4138, z0: 954, x1: 4582, z1: 954, count: 12 },
    { x0: 4252, z0: 1010, x1: 4468, z1: 1010, count: 12 },
    { x0: 4138, z0: 1066, x1: 4582, z1: 1066, count: 12 },
    { x0: 4138, z0: 1136, x1: 4582, z1: 1136, count: 10 },
    { x0: 96, z0: 840, x1: 268, z1: 840, count: 14 },
  ];
  for (const lane of canalLanes) {
    for (let k = 0; k < lane.count; k++) {
      const t = (k + 0.5) / lane.count;
      const wx = THREE.MathUtils.lerp(lane.x0, lane.x1, t) + (rand() - 0.5) * 2.4;
      const wz = THREE.MathUtils.lerp(lane.z0, lane.z1, t) + (rand() - 0.5) * 2.4;
      if (groundAt(wx, wz) < -0.12) {
        pushAnimal('koi', {
          mode: 'water-drift',
          cx: wx,
          cz: wz,
          rx: 2.6 + rand() * 2.2,
          rz: 1.5 + rand() * 1.3,
          waterY: -.159,
          speed: 0.58,
        }, false);
      }
    }
  }

  // (B) 全卷乡野村落农家鸡犬相闻、水牛耕牧、草坡羊群与村头溪塘鸭鹅（100% 避开三大城池及石铺市镇！）
  const ruralBuildings = buildings.filter(b => b?.group && !isInsideUrbanCityZone(b.group.position.x, b.group.position.z));
  const stepBuilding = Math.max(1, Math.floor(ruralBuildings.length / 235));
  for (let bIdx = 0; bIdx < ruralBuildings.length; bIdx += stepBuilding) {
    const b = ruralBuildings[bIdx];
    const bx = b.group.position.x, bz = b.group.position.z;
    for (let c = 0; c < 3; c++) {
      tryPlaceOrbitOrStaticAnimal('chicken', bx, bz, { minR: 3.8, maxR: 8.8, roamRadius: c === 0 ? 1.8 : 0, speed: 0.42, avoidRoads: true, isWilderness: false });
    }
    if (bIdx % (stepBuilding * 2) === 0) {
      tryPlaceOrbitOrStaticAnimal('dog', bx, bz, { minR: 4.2, maxR: 9.5, roamRadius: 3.8, speed: 0.72, avoidRoads: false, isWilderness: false });
    }
    if (bIdx % (stepBuilding * 3) === 0) {
      tryPlaceOrbitOrStaticAnimal('cat', bx, bz, { minR: 3.2, maxR: 6.5, roamRadius: 0, avoidRoads: true, isWilderness: false });
    }
    if (bIdx % (stepBuilding * 3) === stepBuilding) {
      tryPlaceOrbitOrStaticAnimal('goose', bx, bz, { minR: 5.5, maxR: 13.0, roamRadius: 2.2, speed: 0.38, avoidRoads: true, isWilderness: false });
      // 若农舍临近乡野河湾/池塘，则在村头水面放养白鹅与麻鸭
      for (let p = 0; p < 8; p++) {
        const pa = (p / 8) * TAU;
        const wx = bx + Math.cos(pa) * 20;
        const wz = bz + Math.sin(pa) * 20;
        if (!isInsideUrbanCityZone(wx, wz) && groundAt(wx, wz) < -0.18) {
          pushAnimal(p % 2 === 0 ? 'goose' : 'mallard', {
            mode: 'water-drift',
            cx: wx,
            cz: wz,
            rx: 2.8,
            rz: 1.8,
            waterY: 0.03,
            speed: 0.38,
          }, false);
          break;
        }
      }
    }
    if (bIdx % (stepBuilding * 5) === 0) {
      tryPlaceOrbitOrStaticAnimal('buffalo', bx, bz, { minR: 11.0, maxR: 24.0, roamRadius: 4.5, speed: 0.44, avoidRoads: true, isWilderness: false });
    }
    if (bIdx % (stepBuilding * 5) === stepBuilding) {
      for (let g = 0; g < 2; g++) {
        tryPlaceOrbitOrStaticAnimal('goat', bx, bz, { minR: 10.0, maxR: 22.0, roamRadius: 3.6, speed: 0.52, avoidRoads: true, isWilderness: false });
      }
    }
  }

  // (C) 广袤旷野野生动物生态群落
  const nearAnySettlement = (x, z) => {
    for (let i = 0; i < cityHubs.length; i++) {
      const h = cityHubs[i];
      if (Math.hypot(x - h.x, z - h.z) < h.r + 65) return true;
    }
    return guard?.pointInObstacle(x, z, 14, 'all') ?? false;
  };

  for (const plain of plains) {
    const pxMin = (plain.xRange ? plain.xRange[0] : plain.x - plain.rx * 0.86) + 60;
    const pxMax = (plain.xRange ? plain.xRange[1] : plain.x + plain.rx * 0.86) - 60;
    const pzMin = (plain.zRange ? Math.min(plain.zRange[0], plain.zRange[1]) : plain.z - plain.rz * 0.82) + 40;
    const pzMax = (plain.zRange ? Math.max(plain.zRange[0], plain.zRange[1]) : plain.z + plain.rz * 0.82) - 40;
    if (pxMax <= pxMin || pzMax <= pzMin) continue;
    const areaFactor = Math.max(1, Math.round(((pxMax - pxMin) * (pzMax - pzMin)) / 420000));
    const herdSpots = Math.min(18, Math.max(5, areaFactor * 4));

    for (let h = 0; h < herdSpots; h++) {
      const hx = THREE.MathUtils.lerp(pxMin, pxMax, rand());
      const hz = THREE.MathUtils.lerp(pzMin, pzMax, rand());
      if (nearAnySettlement(hx, hz)) continue;
      const hy = isClearGround(hx, hz, 0.85, 48, 1.5, 2.0, true);
      if (hy === null) continue;

      const roll = h % 6;
      if (roll === 0) {
        const count = 4 + Math.floor(rand() * 3);
        for (let m = 0; m < count; m++) {
          tryPlaceOrbitOrStaticAnimal('deer', hx, hz, { minR: 1.5, maxR: 15, roamRadius: m < 3 ? 6.5 : 0, speed: 0.72, minY: 0.85, maxY: 55, isWilderness: true, scale: m === count - 1 ? 0.74 : null });
        }
      } else if (roll === 1) {
        const count = 4 + Math.floor(rand() * 3);
        for (let m = 0; m < count; m++) {
          tryPlaceOrbitOrStaticAnimal('hare', hx, hz, { minR: 1.0, maxR: 12, roamRadius: 4.8, speed: 1.15, minY: 0.80, maxY: 48, isWilderness: true });
        }
      } else if (roll === 2) {
        for (let m = 0; m < 4; m++) {
          tryPlaceOrbitOrStaticAnimal('boar', hx, hz, { minR: 1.5, maxR: 11, roamRadius: 4.2, speed: 0.64, minY: 0.90, maxY: 52, isWilderness: true, scale: m === 0 ? 1.16 : 0.72 + m * 0.06 });
        }
      } else if (roll === 3) {
        const count = 3 + Math.floor(rand() * 3);
        for (let m = 0; m < count; m++) {
          tryPlaceOrbitOrStaticAnimal('horse', hx, hz, { minR: 2.0, maxR: 18, roamRadius: 8.5, speed: 1.08, minY: 0.95, maxY: 45, isWilderness: true });
        }
      } else if (roll === 4) {
        for (let m = 0; m < 2; m++) {
          tryPlaceOrbitOrStaticAnimal('fox', hx, hz, { minR: 1.5, maxR: 12, roamRadius: 5.6, speed: 0.92, minY: 0.85, maxY: 52, isWilderness: true });
        }
        for (let m = 0; m < 4; m++) {
          tryPlaceOrbitOrStaticAnimal('pheasant', hx, hz, { minR: 2.0, maxR: 14, roamRadius: 2.8, speed: 0.48, minY: 0.85, maxY: 52, isWilderness: true });
        }
      } else {
        for (let m = 0; m < 4; m++) {
          tryPlaceOrbitOrStaticAnimal('goat', hx, hz, { minR: 1.5, maxR: 13, roamRadius: 4.5, speed: 0.62, minY: 0.90, maxY: 65, isWilderness: true });
        }
        // 深山旷野偶遇北宋山林灰狼小群（严禁靠近城镇村落）
        if (h % 12 === 5) {
          for (let m = 0; m < 3; m++) {
            tryPlaceOrbitOrStaticAnimal('wolf', hx, hz, { minR: 2.0, maxR: 16, roamRadius: 8.5, speed: 1.12, minY: 2.0, maxY: 65, isWilderness: true });
          }
        }
      }
    }
  }

  for (const isl of islandSurfaces) {
    if (isl.rx < 42) continue;
    const isStartBridge = Math.hypot(isl.x + 390, isl.z + 45) < 95;
    if (!isStartBridge) {
      for (let k = 0; k < 3; k++) {
        tryPlaceOrbitOrStaticAnimal('hare', isl.x, isl.z, { minR: 4, maxR: isl.rx * 0.55, roamRadius: 3.8, speed: 1.05, minY: 0.72, maxY: 18, isWilderness: true });
      }
      if (isl.rx > 75) {
        for (let k = 0; k < 3; k++) {
          tryPlaceOrbitOrStaticAnimal('deer', isl.x, isl.z, { minR: 6, maxR: isl.rx * 0.48, roamRadius: 5.2, speed: 0.68, minY: 0.85, maxY: 22, isWilderness: true });
        }
        tryPlaceOrbitOrStaticAnimal('fox', isl.x, isl.z, { minR: 6, maxR: isl.rx * 0.5, roamRadius: 4.5, speed: 0.86, minY: 0.80, maxY: 20, isWilderness: true });
      }
    }
    for (let s = 0; s < 5; s++) {
      const ang = rand() * TAU;
      const sx = isl.x + Math.cos(ang) * isl.rx * (0.78 + rand() * 0.22);
      const sz = isl.z + Math.sin(ang) * isl.rz * (0.78 + rand() * 0.22);
      const sy = groundAt(sx, sz);
      if (sy > 0.12 && sy < 0.88 && !guard?.pointInObstacle(sx, sz, 1.0)) {
        const sp = s % 2 === 0 ? 'egret' : 'turtle';
        pushAnimal(sp, { mode: 'static', x: sx, y: sy, z: sz, yaw: rand() * TAU }, true);
      } else if (sy < -0.14 && sy > -1.8) {
        pushAnimal('mallard', {
          mode: 'water-drift',
          cx: sx,
          cz: sz,
          rx: 3.2,
          rz: 2.2,
          waterY: 0.03,
          speed: 0.38,
        }, true);
      }
    }
  }

  for (const surf of surfaces.filter(s => s.components)) {
    for (let m = 0; m < 6; m++) {
      tryPlaceOrbitOrStaticAnimal('monkey', surf.x, surf.z, {
        minR: surf.rx * 0.18,
        maxR: surf.rx * 0.68,
        roamRadius: m % 2 === 0 ? 2.6 : 0,
        speed: 0.88,
        minY: 8.0,
        maxY: 92.0,
        maxSlope: 2.8,
        isWilderness: true,
      });
    }
    for (let d = 0; d < 4; d++) {
      tryPlaceOrbitOrStaticAnimal('deer', surf.x, surf.z, {
        minR: surf.rx * 0.32,
        maxR: surf.rx * 0.78,
        roamRadius: 4.5,
        speed: 0.68,
        minY: 3.5,
        maxY: 46.0,
        maxSlope: 2.0,
        isWilderness: true,
      });
    }
    for (let p = 0; p < 3; p++) {
      tryPlaceOrbitOrStaticAnimal('pheasant', surf.x, surf.z, {
        minR: surf.rx * 0.28,
        maxR: surf.rx * 0.75,
        roamRadius: 2.4,
        speed: 0.50,
        minY: 3.0,
        maxY: 52.0,
        maxSlope: 2.2,
        isWilderness: true,
      });
    }
    for (let b = 0; b < 2; b++) {
      tryPlaceOrbitOrStaticAnimal('boar', surf.x, surf.z, {
        minR: surf.rx * 0.35,
        maxR: surf.rx * 0.80,
        roamRadius: 3.8,
        speed: 0.62,
        minY: 2.5,
        maxY: 38.0,
        maxSlope: 1.9,
        isWilderness: true,
      });
    }
    // 深山松岭巡游大灰狼小群（2 只成对巡山）
    for (let w = 0; w < 2; w++) {
      tryPlaceOrbitOrStaticAnimal('wolf', surf.x, surf.z, {
        minR: surf.rx * 0.34,
        maxR: surf.rx * 0.78,
        roamRadius: 7.2,
        speed: 1.08,
        minY: 4.0,
        maxY: 52.0,
        maxSlope: 2.0,
        isWilderness: true,
      });
    }
  }

  for (const [hx, hz] of [[-468, -96], [-332, -88], [362, 825], [645, 215]]) {
    for (let k = 0; k < 4; k++) {
      tryPlaceOrbitOrStaticAnimal('deer', hx, hz, { minR: 1.5, maxR: 11, roamRadius: 4.2, speed: 0.68, minY: 0.8, maxY: 42, isWilderness: true });
    }
    for (let k = 0; k < 3; k++) {
      tryPlaceOrbitOrStaticAnimal('hare', hx, hz, { minR: 2.0, maxR: 10, roamRadius: 3.6, speed: 1.05, minY: 0.8, maxY: 42, isWilderness: true });
    }
  }
  // 幽谷松林与北境山野固定野狼栖息点（方便玩家御剑低掠或漫步邂逅大灰狼群！）
  for (const [wx, wz] of [[-485, -135], [685, 255], [-2480, -1420], [-2760, -1620]]) {
    for (let k = 0; k < 3; k++) {
      tryPlaceOrbitOrStaticAnimal('wolf', wx, wz, { minR: 2.5, maxR: 14, roamRadius: 7.5, speed: 1.10, minY: 1.2, maxY: 58, isWilderness: true });
    }
  }

  const previousSeed=seed;
  const ruralPets=populateHomeAnimals(ruralBuildings,animalBuckets,(x,z,kind)=>{
    if(isInsideUrbanCityZone(x,z)||isNearInnerCityLake(x,z))return null;
    const pet=kind==='dog'||kind==='cat';
    const r=pet?.42:.35,y=isClearGround(x,z,.76,120,.97,r,!pet);
    if(y===null||settleAnimal?.landClear?.(x,y,z,r)===false)return null;
    const ground=walkHeightAt(x,z);
    return ground<=y+.29?ground:null;
  },pushAnimal);
  const townHomes=buildings.filter(b=>b?.group && isInsideUrbanCityZone(b.group.position.x,b.group.position.z));
  const townPets=populateHomeAnimals(townHomes,animalBuckets,(x,z)=>{
    if(isNearInnerCityLake(x,z))return null;
    const y=isClearGround(x,z,.76,120,1.1,.36,false);
    if(y===null||settleAnimal?.landClear?.(x,y,z,.43)===false)return null;
    const surface=walkHeightAt(x,z);
    return surface<=y+.4?surface:null;
  },pushAnimal,true);
  seed=previousSeed;
  // Check the last household pets too. Preserve all random draws so a
  // change to a single landing leaves the rest of the valley intact.
  if(settleAnimal){
    for(const [kind,animals] of Object.entries(animalBuckets)){
      for(const a of animals){
        if(a.mode==='water-drift')settleAnimal.fitSwim?.(a,waterCity?.bankHeightAt);
        if(a.mode!=='static'||kind==='deer'||kind==='pheasant')continue;
        const site=settleAnimal(kind,a.x,a.y,a.z);
        if(site)Object.assign(a,site);
      }
    }
  }
  const petRoutes=clearPetRoutes(avenues,animalBuckets,(x,z,r)=>{
    if(isNearInnerCityLake(x,z))return null;
    const y=isClearGround(x,z,.76,120,1.1,r,false);
    if(y===null||settleAnimal?.landClear?.(x,y,z,r)===false)return null;
    const surface=walkHeightAt(x,z);
    return surface<=y+.4?surface:null;
  });
  for(const {ox} of groundAt.riceWork??[]) {
    if(!ox||isInsideUrbanCityZone(ox.cx??ox.x,ox.cz??ox.z))continue;
    animalBuckets.buffalo.push(ox);
    domesticAnimalCount++;
  }
  for(const a of animalBuckets.buffalo)a.browse=true;
  const herd=useBrowserMorph?buffaloHerd(root,animalBuckets.buffalo,walkHeightAt):null;
  const {deerRoutes,pheasantRoutes}=woodlandWildlife(animalBuckets,glades,groundAt,guard,trunks,settleAnimal?.wildClear);
  wildernessAnimalCount+=glades.length-deerRoutes.skipped-pheasantRoutes.skipped;
  const sika=useBrowserMorph?sikaHerd(root,animalBuckets.deer,groundAt):null;
  const pheasants=useBrowserMorph?pheasantFlock(root,animalBuckets.pheasant,groundAt):null;
  const encounters=createAnimalEncounters(animalBuckets,walkHeightAt);
  const animalShade=useBrowserMorph?createGroundShade(root,128,'song-animal-contacts',{opacity:.74}):null;
  const humanShade=useBrowserMorph?createGroundShade(root,384,'song-traveller-contacts',{opacity:.69,walker:true}):null;
  const pathSample={};
  const animalMeshes = {};
  const speciesCounts = {};

  for (const [sp, list] of Object.entries(animalBuckets)) {
    speciesCounts[sp] = list.length;
    if (!list.length) continue;
    const def = speciesDefs[sp];
    const geo = (animalGeos[sp] || animalGeos.dog).clone();
    const animArr = new Float32Array(list.length * 4);
    const mat = createAnimatedAnimalMaterial(timeUniform, def);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    inst.name = `song-living-animal-${sp}`;
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = true;

    let hasDynamic = false;
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const moving = item.mode === 'orbit' || item.mode === 'water-drift';
      if (moving) hasDynamic = true;
      animArr[i * 4] = item.phase;
      item.forage = item.mode==='orbit' && (sp==='deer'||sp==='pheasant'||!item.isWilderness &&
        (sp==='cat'||sp==='dog'||sp==='chicken'||sp==='goose'||sp==='goat'||sp==='buffalo'));
      animArr[i * 4 + 1] = moving ? (3.6 + item.speed * 3.4) : 1.35;
      animArr[i * 4 + 2] = moving ? (def.isAquatic ? 0.16 : 0.14) : 0.0;
      animArr[i * 4 + 3] = moving ? 0.025 : 0.055;

      tmpColor.setHex(item.tint);
      inst.setColorAt(i, tmpColor);

      if (!moving) {
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, item.yaw, 0);
        dummy.scale.setScalar(item.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
    }
    geo.setAttribute('aAnim', new THREE.InstancedBufferAttribute(animArr, 4));
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
    animalMeshes[sp] = {
      mesh: inst,
      list,
      hasDynamic,
      baseMat: new Float32Array(inst.instanceMatrix.array),
      baseCol: inst.instanceColor ? new Float32Array(inst.instanceColor.array) : null,
      baseAnim: new Float32Array(animArr),
      animAttr: geo.attributes.aAnim,
      morphDriver: null,
      morphSpeedMul: 1.0,
      scaleMul: 1.0,
      compacted: false,
      lastVx: Infinity,
      lastVz: Infinity,
    };
  }

  // ----------------------------------------------------------------------------
  // 浏览器端异步升级写实开源动物资产包（WebGPU Morph Instancing + 近景 SkinnedMesh LOD！）
  // ----------------------------------------------------------------------------
  const HORSE_COAT_PALETTE = [0x9e643a, 0x7a4828, 0xc29864, 0xd8d2c6, 0x4b3b30, 0xa86e42];
  let morphPigeonMesh = null;
  let morphPigeonDriver = null;
  let carriageHorseMorphMesh = null;
  let carriageHorseMorphDriver = null;
  let carriageCoachmanMesh = null;
  let pendingMwCarriageBuckets = null;
  const activateMwCarriagesIfReady = () => {
    if (!pendingMwCarriageBuckets || !carriageHorseMorphMesh) return;
    mwCarriageBuckets = pendingMwCarriageBuckets;
    pendingMwCarriageBuckets = null;
    if (carriageMesh) carriageMesh.visible = false;
    needsFullMorphSync = true;
  };
  let riderHorseMorphMesh = null;
  let riderHorseMorphDriver = null;
  let mwRiderBuckets = null;
  let mwRiderSaddleSwapped = false;
  const swapMwRiderMeshToSaddleOnly = () => {
    if (mwRiderSaddleSwapped || !riderMesh || !riderHorseMorphMesh || !mwRiderBuckets || !dynAssets.riderSaddle) return;
    mwRiderSaddleSwapped = true;
    const oldAnim = riderMesh.userData._animAttr;
    const sadGeo = dynAssets.riderSaddle.clone();
    sadGeo.translate(0, 0.02, 0.02);
    if (oldAnim) sadGeo.setAttribute('aVehAnim', oldAnim);
    const oldGeo = riderMesh.geometry;
    riderMesh.geometry = sadGeo;
    oldGeo?.dispose?.();
  };
  let foxNearLOD = null;
  let foxNearOccupied = null;
  let dogNearLOD = null;
  let dogNearOccupied = null;
  let wolfNearLOD = null;
  let wolfNearOccupied = null;
  let creaturePackRef = null;
  let needsFullMorphSync = false;

  if (useBrowserMorph && crowdPBR) {
    loadRealCreatureAssetPack().then(async pack => {
      if (!pack) return;
      creaturePackRef = pack;

      // 1) 绕城白鸽群 -> Parrot.glb 12 帧扇翅 Morph（宋画素雪灵鸽配色！）
      if (pack.pigeon?.geometry && pigeonList.length > 0) {
        const pMat = createMorphInstancedPBRMaterial({
          bumpMap: crowdPBR.furBump,
          bumpScale: 0.010,
          roughness: 0.62,
          metalness: 0.03,
          vertexColors: true,
          doubleSide: true,
        });
        morphPigeonMesh = new THREE.InstancedMesh(pack.pigeon.geometry.clone(), pMat, pigeonList.length);
        morphPigeonMesh.name = 'song-urban-pigeon-flocks-morph';
        morphPigeonMesh.frustumCulled = false;
        morphPigeonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        morphPigeonDriver = createInstancedMorphDriver(morphPigeonMesh);
        await precompileObjectAsync(morphPigeonMesh);
        pigeonMesh.visible = false;
        root.add(morphPigeonMesh);
      }

      // 2) 写实奔马 Horse.glb 15 帧 Morph -> 接管主世界城池彩棚马车辕马、执缰骑士坐骑与牧野骏马！
      if (pack.horse?.geometry) {
        const hMat = createMorphInstancedPBRMaterial({
          bumpMap: crowdPBR.furBump,
          bumpScale: 0.016,
          roughness: 0.56,
          metalness: 0.05,
          vertexColors: true,
        });

        if (carriageMesh && carriageList.length > 0 && dynAssets.carriageBox) {
          const oldAnim = carriageMesh.userData._animAttr;
          const boxGeo = dynAssets.carriageBox.clone();
          if (oldAnim) boxGeo.setAttribute('aVehAnim', oldAnim);
          const oldGeo = carriageMesh.geometry;
          carriageMesh.geometry = boxGeo;
          oldGeo?.dispose?.();

          carriageHorseMorphMesh = new THREE.InstancedMesh(pack.horse.geometry.clone(), hMat, carriageList.length);
          carriageHorseMorphMesh.name = 'song-urban-carriage-horses-morph';
          carriageHorseMorphMesh.frustumCulled = false;
          carriageHorseMorphMesh.receiveShadow = true;
          carriageHorseMorphMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          for (let i = 0; i < carriageList.length; i++) {
            tmpColor.setHex(HORSE_COAT_PALETTE[i % HORSE_COAT_PALETTE.length]);
            carriageHorseMorphMesh.setColorAt(i, tmpColor);
          }
          if (carriageHorseMorphMesh.instanceColor) carriageHorseMorphMesh.instanceColor.needsUpdate = true;
          carriageHorseMorphDriver = createInstancedMorphDriver(carriageHorseMorphMesh);
          await precompileObjectAsync(carriageHorseMorphMesh);
          root.add(carriageHorseMorphMesh);
          // 1:1 配套宋代坐姿马车夫 + 双股牛皮缰绳 + 竹鞭（彻底根除主世界空马车奔跑！）
          if (dynAssets.carriageCoachman && !carriageCoachmanMesh) {
            const cmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.04 });
            carriageCoachmanMesh = new THREE.InstancedMesh(dynAssets.carriageCoachman.clone(), cmMat, carriageList.length);
            carriageCoachmanMesh.name = 'song-urban-carriage-coachmen';
            carriageCoachmanMesh.frustumCulled = false;
            carriageCoachmanMesh.receiveShadow = true;
            carriageCoachmanMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            carriageCoachmanMesh.count = 0;
            carriageCoachmanMesh.visible = false;
            root.add(carriageCoachmanMesh);
          }
          activateMwCarriagesIfReady();
        }

        if (riderMesh && riderList.length > 0 && dynAssets.riderTop) {
          const oldAnim = riderMesh.userData._animAttr;
          const topGeo = dynAssets.riderTop.clone();
          topGeo.translate(0, 0.02, 0.02);
          if (oldAnim) topGeo.setAttribute('aVehAnim', oldAnim);
          const oldGeo = riderMesh.geometry;
          riderMesh.geometry = topGeo;
          oldGeo?.dispose?.();

          riderHorseMorphMesh = new THREE.InstancedMesh(pack.horse.geometry.clone(), hMat, riderList.length);
          riderHorseMorphMesh.name = 'song-urban-rider-horses-morph';
          riderHorseMorphMesh.frustumCulled = false;
          riderHorseMorphMesh.receiveShadow = true;
          riderHorseMorphMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          for (let i = 0; i < riderList.length; i++) {
            tmpColor.setHex(HORSE_COAT_PALETTE[(i + 2) % HORSE_COAT_PALETTE.length]);
            riderHorseMorphMesh.setColorAt(i, tmpColor);
          }
          if (riderHorseMorphMesh.instanceColor) riderHorseMorphMesh.instanceColor.needsUpdate = true;
          riderHorseMorphDriver = createInstancedMorphDriver(riderHorseMorphMesh);
          await precompileObjectAsync(riderHorseMorphMesh);
          root.add(riderHorseMorphMesh);
          swapMwRiderMeshToSaddleOnly();
        }

        const horseEntry = animalMeshes.horse;
        if (horseEntry && horseEntry.list.length > 0) {
          const mInst = new THREE.InstancedMesh(pack.horse.geometry.clone(), hMat, horseEntry.list.length);
          mInst.name = 'song-living-animal-horse-morph';
          mInst.frustumCulled = false;
          mInst.receiveShadow = true;
          mInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          const newBaseCol = new Float32Array(horseEntry.list.length * 3);
          for (let i = 0; i < horseEntry.list.length; i++) {
            tmpColor.setHex(HORSE_COAT_PALETTE[i % HORSE_COAT_PALETTE.length]);
            mInst.setColorAt(i, tmpColor);
            newBaseCol[i * 3] = tmpColor.r;
            newBaseCol[i * 3 + 1] = tmpColor.g;
            newBaseCol[i * 3 + 2] = tmpColor.b;
          }
          if (mInst.instanceColor) mInst.instanceColor.needsUpdate = true;
          mInst.instanceMatrix.array.set(horseEntry.baseMat);
          mInst.instanceMatrix.needsUpdate = true;
          const horseDriver=createInstancedMorphDriver(mInst);
          mInst.count=0;
          mInst.visible=false;
          await precompileObjectAsync(mInst);
          horseEntry.mesh.visible = false;
          horseEntry.mesh = mInst;
          horseEntry.baseCol = newBaseCol;
          horseEntry.animAttr = null;
          horseEntry.morphDriver = horseDriver;
          horseEntry.morphSpeedMul = 0.72;
          horseEntry.lastVx = Infinity;
          horseEntry.lastVz = Infinity;
          root.add(mInst);
        }
      }

      // 3) 真实骨骼动画 Fox / 中华田园犬·大黄 / 大灰狼 -> 远中景 12 帧 Morph InstancedMesh + 近景按需懒建实时 SkinnedMesh LOD！
      const upgradeSkinnedSpecies = async (spKey, packItem, { morphSpeedMul = 1.15, roughness = 0.78, keepTint = true } = {}) => {
        const spEntry = animalMeshes[spKey];
        if (!packItem?.geometry || !spEntry || spEntry.list.length === 0) return;
        const sMat = createMorphInstancedPBRMaterial({
          textureMap: packItem.textureMap || null,
          normalMap: packItem.normalMap || null,
          normalScale: 0.65,
          roughnessMap: packItem.roughnessMap || null,
          bumpMap: packItem.normalMap ? null : crowdPBR.furBump,
          bumpScale: 0.012,
          roughness,
          metalness: 0.02,
          vertexColors: !packItem.textureMap,
        });
        const sInst = new THREE.InstancedMesh(packItem.geometry.clone(), sMat, spEntry.list.length);
        sInst.name = `song-living-animal-${spKey}-morph`;
        sInst.frustumCulled = false;
        sInst.receiveShadow = true;
        sInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const newBaseCol = new Float32Array(spEntry.list.length * 3);
        for (let i = 0; i < spEntry.list.length; i++) {
          const hex = keepTint ? (spEntry.list[i].tint ?? 0xffffff) : 0xffffff;
          tmpColor.setHex(hex);
          sInst.setColorAt(i, tmpColor);
          newBaseCol[i * 3] = tmpColor.r;
          newBaseCol[i * 3 + 1] = tmpColor.g;
          newBaseCol[i * 3 + 2] = tmpColor.b;
        }
        if (sInst.instanceColor) sInst.instanceColor.needsUpdate = true;
        sInst.instanceMatrix.array.set(spEntry.baseMat);
        sInst.instanceMatrix.needsUpdate = true;
        // 初始隐藏并清零绘制数，交由下一帧按视距紧凑裁剪，杜绝首次挂载瞬间全图 324 匹狼/198 只犬一次性砸出数百万三角面！
        sInst.count = 0;
        sInst.visible = false;
        const driver=createInstancedMorphDriver(sInst);
        await precompileObjectAsync(sInst);
        spEntry.mesh.visible = false;
        spEntry.mesh = sInst;
        spEntry.baseCol = newBaseCol;
        spEntry.animAttr = null;
        spEntry.morphDriver = driver;
        spEntry.morphSpeedMul = morphSpeedMul;
        spEntry.lastVx = Infinity;
        spEntry.lastVz = Infinity;
        root.add(sInst);
      };

      await upgradeSkinnedSpecies('fox', pack.fox, { morphSpeedMul: 1.20, roughness: 0.68, keepTint: false });
      await upgradeSkinnedSpecies('dog', pack.dog, { morphSpeedMul: 1.12, roughness: 0.80, keepTint: true });
      await upgradeSkinnedSpecies('wolf', pack.wolf, { morphSpeedMul: 1.05, roughness: 0.80, keepTint: true });

      needsFullMorphSync = true;
    });
  }

  // 主世界城池与驿道同步接入 6 套 Blender 5.2 不同形制北宋精雕马车 GLB（匹配真实 Horse.glb + GPU 车轮滚动！）
  if (useBrowserMorph && carriageList.length > 0) {
    loadRealSongCarriagePack().then(async cPack => {
      if (!cPack) return;
      const styles = [
        'carriage-wood-cabin',
        'carriage-noble-pavilion',
        'carriage-lacquer-noble',
        'carriage-vermilion-canopy',
        'carriage-freight-cart',
        'carriage-folk-covered',
      ].filter(id => cPack[id]?.geometry);
      if (!styles.length) return;

      const buckets = [];
      const groups = new Map(styles.map(id => [id, []]));
      for (let i = 0; i < carriageList.length; i++) {
        groups.get(styles[i % styles.length]).push(i);
      }
      for (const [sid, idxs] of groups.entries()) {
        if (!idxs.length) continue;
        const cEntry = cPack[sid];
        const geo = cEntry.geometry.clone();
        const animArr = new Float32Array(idxs.length * 4);
        for (let j = 0; j < idxs.length; j++) {
          const item = carriageList[idxs[j]];
          item._horseOffZ = cEntry.horseOffsetZ ?? 1.85;
          item._bodyScale=coachScale;
          item._carriageStyle=sid;
          item._axleZ=cEntry.wheelCenterZ;
          animArr[j * 4] = item.phase;
          animArr[j * 4 + 1] = 8.4;
          animArr[j * 4 + 2] = 0.28;
          animArr[j * 4 + 3] = item.wheelAngle ?? item.phase;
        }
        const animAttr = new THREE.InstancedBufferAttribute(animArr, 4);
        animAttr.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aVehAnim', animAttr);

        const cMat = createSongCarriagePBRMaterial(cEntry.srcMaterial, {
          timeUniform,
          isInstanced: true,
          hasTintZone: cEntry.hasTintZone,
          tintStrength: 0.74,
          wheelCenterY: cEntry.wheelCenterY,
          wheelCenterZ: cEntry.wheelCenterZ,
          wheelRadius: cEntry.wheelRadius,
          wheelMinX: cEntry.wheelMinX,
          carriageKey: `mw-${sid}`,
        });
        const inst = new THREE.InstancedMesh(geo, cMat, idxs.length);
        inst.name = `song-living-blender-${sid}`;
        inst.frustumCulled = false;
        inst.receiveShadow = inst.castShadow = true;
        inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let j = 0; j < idxs.length; j++) {
          const item = carriageList[idxs[j]];
          tmpColor.setHex(item.tint ?? 0xc94838);
          inst.setColorAt(j, tmpColor);
        }
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.count = 0;
        inst.visible = false;
        const detail=carriageDetail(inst,cEntry.levels);
        await precompileObjectAsync(inst);
        root.add(inst);
        buckets.push({ id: sid, idxs, mesh: inst, animAttr, detail, wheelRadius: cEntry.wheelRadius ?? 0.62 });
      }
      if (buckets.length > 0) {
        pendingMwCarriageBuckets = buckets;
        activateMwCarriagesIfReady();
      }
    });
  }

  // 主世界城池与集镇同步接入全部 25 套全年龄/双性别雕刻骨骼北宋人物（含州府文官、城防禁军与巡城厢兵！）+ 实时参数微雕！
  const MW_ROLE_TO_ARCHETYPE = {
    scholar: {
      split: [
        { id: 'song-scholar',       scaleMul: 0.78, tintStrength: 0.86, dnaRole: 'scholar' },
        { id: 'song-scholar-white', scaleMul: 0.78, tintStrength: 0.86, dnaRole: 'scholar' },
        { id: 'song-official',      scaleMul: 0.78, tintStrength: 0.88, dnaRole: 'courtOfficial' },
        { id: 'song-monk',          scaleMul: 0.78, tintStrength: 0.60, dnaRole: 'scholar' },
      ],
    },
    merchant: {
      split: [
        { id: 'song-merchant',      scaleMul: 0.78, tintStrength: 0.76, dnaRole: 'merchant' },
        { id: 'song-commoner',      scaleMul: 0.78, tintStrength: 0.84, dnaRole: 'merchant' },
        { id: 'song-patrol',        scaleMul: 0.78, tintStrength: 0.88, dnaRole: 'citySoldier' },
      ],
    },
    lady: {
      split: [
        { id: 'song-lady',          scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-celadon',  scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-plum',     scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady-ivory',    scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-woman',         scaleMul: 0.78, tintStrength: 0.84 },
      ],
    },
    parasolLady: {
      split: [
        { id: 'song-lady-cloak',    scaleMul: 0.78, tintStrength: 0.82 },
        { id: 'song-lady-cyan',     scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-lady',          scaleMul: 0.78, tintStrength: 0.84 },
      ],
    },
    townsfolk: {
      split: [
        { id: 'song-woman',         scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-woman-tan',     scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-peasant-woman', scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-elder-woman',   scaleMul: 0.78, tintStrength: 0.74 },
        { id: 'song-elder-matron',  scaleMul: 0.78, tintStrength: 0.74 },
        { id: 'song-commoner',      scaleMul: 0.78, tintStrength: 0.84 },
      ],
    },
    porter: {
      split: [
        { id: 'song-porter',        scaleMul: 0.78, tintStrength: 0.84, dnaRole: 'porter' },
        { id: 'song-laborer',       scaleMul: 0.78, tintStrength: 0.80, dnaRole: 'porter' },
        { id: 'song-guard',         scaleMul: 0.78, tintStrength: 0.88, dnaRole: 'imperialGuard' },
      ],
    },
    hawker: {
      split: [
        { id: 'song-porter',        scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-peasant-woman', scaleMul: 0.78, tintStrength: 0.80 },
        { id: 'song-merchant',      scaleMul: 0.78, tintStrength: 0.76 },
      ],
    },
    child: {
      split: [
        { id: 'song-boy',           scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-boy-toddler',   scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-girl',          scaleMul: 0.78, tintStrength: 0.84 },
        { id: 'song-kid-straw',     scaleMul: 0.78, tintStrength: 0.82 },
      ],
    },
  };
  const MW_NEAR_BUDGET = {
    'song-scholar':       2,
    'song-scholar-white': 2,
    'song-official':      2,
    'song-guard':         2,
    'song-patrol':        2,
    'song-monk':          2,
    'song-merchant':      2,
    'song-lady':          2,
    'song-lady-cloak':    2,
    'song-lady-ivory':    2,
    'song-lady-plum':     2,
    'song-lady-cyan':     2,
    'song-lady-celadon':  2,
    'song-woman':         2,
    'song-woman-tan':     2,
    'song-peasant-woman': 2,
    'song-elder-woman':   2,
    'song-elder-matron':  2,
    'song-commoner':      2,
    'song-laborer':       2,
    'song-porter':        2,
    'song-boy':           2,
    'song-boy-toddler':   2,
    'song-girl':          2,
    'song-kid-straw':     2,
  };
  const MW_NEAR_R2 = 24 * 24;
  const MAX_MW_SKINNED_HUMANS = 12;
  let mwHumanPools = null;
  let mwHumanPackRef = null;
  const mwHumanCands = Object.fromEntries(Object.keys(MW_NEAR_BUDGET).map(k => [k, []]));
  const mwGlobalHumanCands = [];
  const mwHumanOccupied = new Set();

  if (useBrowserMorph) {
    loadRealSongHumanPack().then(async humanPack => {
      if (!humanPack) return;
      const sharedMats = new Map();
      const getMat = (archId, tintStrength, srcMat) => {
        const matKey = `${archId}_${tintStrength.toFixed(2)}`;
        let hMat = sharedMats.get(matKey);
        if (!hMat) {
          hMat = createSongHumanPBRMaterial(srcMat, {
            isInstancedMorph: true,
            tintStrength,
            archetypeKey: archId,
          });
          sharedMats.set(matKey, hMat);
        }
        return hMat;
      };

      const origKeys = [...crowdKeys];
      for (const key of origKeys) {
        const entry = crowdMeshes[key];
        const cfg = MW_ROLE_TO_ARCHETYPE[key];
        if (!entry || !cfg) continue;
        const splits = (cfg.split ? cfg.split : [cfg]).filter(s => humanPack[s.id]?.geometry);
        if (!splits.length) continue;

        const origList = entry.list;
        const origBaseMat = entry.baseMat;
        const subIdxBuckets = splits.map(() => []);
        for (let i = 0; i < origList.length; i++) {
          subIdxBuckets[i % splits.length].push(i);
        }
        entry.mesh.visible = false;

        for (let si = 0; si < splits.length; si++) {
          const spec = splits[si];
          const idxs = subIdxBuckets[si];
          if (!idxs.length) continue;
          const hEntry = humanPack[spec.id];
          const hMat = getMat(spec.id, spec.tintStrength, hEntry.srcMaterial);
          const n = idxs.length;
          const subList = new Array(n);
          const subMat = new Float32Array(n * 16);
          const subCol = new Float32Array(n * 3);
          const hInst = walkingCrowd(hEntry.geometry, hMat, n);
          hInst.name = `song-living-blender-human-${key}-${spec.id}-${si}`;
          hInst.frustumCulled = false;
          hInst.receiveShadow = true;
          hInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

          const sm = spec.scaleMul;
          for (let j = 0; j < n; j++) {
            const origI = idxs[j];
            const item = origList[origI];
            const dna = computeCitizenParametricDNA(origI + 1 + si * 313 + key.length * 97, spec.dnaRole || key, spec.id);
            item._dna = dna;
            item.tint = dna.primaryTint;
            subList[j] = item;

            tmpColor.setHex(dna.primaryTint);
            subCol[j * 3] = tmpColor.r;
            subCol[j * 3 + 1] = tmpColor.g;
            subCol[j * 3 + 2] = tmpColor.b;
            hInst.setColorAt(j, tmpColor);

            const so = origI * 16;
            const doff = j * 16;
            const sx = sm * dna.shoulderScale;
            const sy = sm * dna.heightScale;
            const sz = sm * dna.torsoDepth;
            subMat[doff]     = origBaseMat[so]     * sx;
            subMat[doff + 1] = origBaseMat[so + 1] * sx;
            subMat[doff + 2] = origBaseMat[so + 2] * sx;
            subMat[doff + 3] = 0;
            subMat[doff + 4] = origBaseMat[so + 4] * sy;
            subMat[doff + 5] = origBaseMat[so + 5] * sy;
            subMat[doff + 6] = origBaseMat[so + 6] * sy;
            subMat[doff + 7] = 0;
            subMat[doff + 8] = origBaseMat[so + 8] * sz;
            subMat[doff + 9] = origBaseMat[so + 9] * sz;
            subMat[doff + 10] = origBaseMat[so + 10] * sz;
            subMat[doff + 11] = 0;
            subMat[doff + 12] = origBaseMat[so + 12];
            subMat[doff + 13] = origBaseMat[so + 13];
            subMat[doff + 14] = origBaseMat[so + 14];
            subMat[doff + 15] = 1;
          }
          if (hInst.instanceColor) {
            hInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
            hInst.instanceColor.needsUpdate = true;
          }
          hInst.instanceMatrix.array.set(subMat);
          hInst.instanceMatrix.needsUpdate = true;

          const driver = createInstancedMorphDriver(hInst);
          hInst.count = 0;
          hInst.visible = false;
          await precompileObjectAsync(hInst);
          root.add(hInst);
          await yieldMacro();
          if (si === 0) {
            entry.mesh = hInst;
            entry.list = subList;
            entry.baseMat = subMat;
            entry.baseCol = subCol;
            entry.animAttr = null;
            entry.morphDriver = driver;
            entry.scaleMul = sm;
            entry.archetypeId = spec.id;
            entry.tintStrength = spec.tintStrength;
          } else {
            const subKey = `${key}_${spec.id}_${si}`;
            crowdMeshes[subKey] = {
              mesh: hInst,
              list: subList,
              baseMat: subMat,
              baseCol: subCol,
              baseAnim: null,
              animAttr: null,
              morphDriver: driver,
              scaleMul: sm,
              archetypeId: spec.id,
              tintStrength: spec.tintStrength,
              compacted: false,
            };
            crowdKeys.push(subKey);
          }
        }
      }
      // 将主世界所有骑马骑士从旧程序化木偶（riderTop）无缝升级为 5 类 Blender 精雕骨骼跨鞍北宋骑士！
      if (riderMesh && riderList.length > 0) {
        const MW_RIDER_ARCHS = [
          { id: 'song-guard',    tintStrength: 0.72 },
          { id: 'song-patrol',   tintStrength: 0.80 },
          { id: 'song-official', tintStrength: 0.86 },
          { id: 'song-scholar',  tintStrength: 0.84 },
          { id: 'song-merchant', tintStrength: 0.78 },
        ].filter(spec => humanPack[spec.id]?.sourceScene);
        if (MW_RIDER_ARCHS.length > 0) {
          const buckets = [];
          const byArch = MW_RIDER_ARCHS.map(() => []);
          for (let i = 0; i < riderList.length; i++) {
            byArch[i % MW_RIDER_ARCHS.length].push(i);
          }
          for (let ai = 0; ai < MW_RIDER_ARCHS.length; ai++) {
            const spec = MW_RIDER_ARCHS[ai];
            const idxs = byArch[ai];
            if (!idxs.length) continue;
            const hEntry = humanPack[spec.id];
            const riderGeo = buildSeatedRiderGeometryFromHuman(hEntry, { saddleY: 1.42, saddleZ: 0.02, scale: 0.85 });
            if (!riderGeo) continue;
            const rMat = createSongHumanPBRMaterial(hEntry.srcMaterial, {
              isStaticInstanced: true,
              tintStrength: spec.tintStrength,
              archetypeKey: spec.id,
            });
            const rInst = new THREE.InstancedMesh(riderGeo, rMat, idxs.length);
            rInst.name = `song-urban-sculpted-rider-${spec.id}`;
            rInst.frustumCulled = false;
            rInst.receiveShadow = true;
            rInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            for (let j = 0; j < idxs.length; j++) {
              tmpColor.setHex(riderList[idxs[j]].tint ?? 0xffffff);
              rInst.setColorAt(j, tmpColor);
            }
            if (rInst.instanceColor) {
              rInst.instanceColor.setUsage(THREE.DynamicDrawUsage);
              rInst.instanceColor.needsUpdate = true;
            }
            rInst.count = 0;
            rInst.visible = false;
            // Finish the seated variant before making it selectable on the street.
            await precompileObjectAsync(rInst);
            root.add(rInst);
            await yieldMacro();
            buckets.push({ id: spec.id, idxs, mesh: rInst });
          }
          if (buckets.length > 0) {
            mwRiderBuckets = buckets;
            swapMwRiderMeshToSaddleOnly();
          }
        }
      }

      // 近景真骨骼池按需懒创建（仅当该原型人物首次进入 <=24m 时克隆，启动阶段 0 次 SkeletonUtils.clone！）
      for(const line of [countyTown?.deliveries,countyTown?.landings,countyTown?.shops,countyTown?.fair,countyTown?.lanes]){
        if(!line)continue;
        line.dress(humanPack);
        await yieldMacro();
      }
      mwHumanPackRef = humanPack;
      mwHumanPools = {};
      needsFullMorphSync = true;
    });
  }

  function sampleRoutePose(item, elapsed) {
    const cycleLen = item.totalLen * 2;
    const time=item.crossings?promenadeTime(item,elapsed):elapsed;
    const rawP = (item.progress + time * item.speed) % cycleLen;
    const forward = rawP <= item.totalLen;
    const dist = forward ? rawP : cycleLen - rawP;
    const {x,z,cx,cz,yaw:heading}=walkingPoint(item,dist,forward?1:-1);
    const centerY=item.heightFn(cx,cz);
    let wx=x,wz=z;
    let wy = item.heightFn(wx, wz);
    // 桥栏、踏步和院墙边收回到已验证的步道。
    if (wy < 0.78 || (groundAt(wx, wz) < 0.25 && wy < 1.55) || centerY - wy > 0.36 || guard?.pointInObstacle(wx, wz, 0.38, 'walker')) {
      wx = cx;
      wz = cz;
      wy = Math.max(0.78, centerY);
    }
    const yaw=heading+(item.waiting?.49*Math.sin(elapsed*1.79+item.phase):0);
    const pass=passing?.pass(item,wx,wy,wz,heading,item.role==='porter');
    if(pass){wx=pass.x;wy=pass.y;wz=pass.z;}
    // Collision must see this frame's rendered pose without stepping twice.
    const pose={wx,wy:wy+.002,wz,yaw};
    item.walkTime=elapsed;
    item.walkPose=pose;
    return pose;
  }

  dummy.rotation.order = 'YXZ';
  // 预缓存所有移动路线的几何中心与半径，实现 O(1) 距离剔除（20km 全卷非视野区零 CPU 矩阵与地形查询开销！）
  const cacheRouteBounds = list => {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item.pts || item.pts.length === 0) continue;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let k = 0; k < item.pts.length; k++) {
        const px = item.pts[k][0], pz = item.pts[k][1];
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (pz < minZ) minZ = pz;
        if (pz > maxZ) maxZ = pz;
      }
      item._cx = (minX + maxX) * 0.5;
      item._cz = (minZ + maxZ) * 0.5;
      item._r = Math.hypot(maxX - minX, maxZ - minZ) * 0.5 + 16;
    }
  };
  for (const key of crowdKeys) {
    if (crowdMeshes[key]) cacheRouteBounds(crowdMeshes[key].list);
  }
  cacheRouteBounds(carriageList);
  cacheRouteBounds(riderList);

  const mounted=useBrowserMorph?horseTraffic(root,groundAt,riderList,carriageList):null;
  function vehiclePose(item,elapsed) {
    if(item.roadTime===elapsed)return item.roadPose;
    const pose=townVehiclePose(item,elapsed);
    item.roadTime=elapsed;
    item.roadPose=pose;
    item.curX=pose.wx;item.curZ=pose.wz;
    item.ux=Math.sin(pose.yaw);item.uz=Math.cos(pose.yaw);
    item.yaw=pose.yaw;
    item.carriagePitch=pose.pitch;
    item.carriageY=pose.wy;
    return pose;
  }
  function sampleNearby(viewer,elapsed,dt,active) {
    if(!mounted)return;
    if(viewer)for(const item of vehicles){
      const dx=item._cx-viewer.x,dz=item._cz-viewer.z;
      item.offRoad=dx*dx+dz*dz>(item._r+62)**2;
      if(item.offRoad)continue;
      const p=vehiclePose(item,elapsed);
      item.offRoad=viewer.y-p.wy>57;
    }
    mounted.update(viewer,dt,elapsed,mwHumanPackRef,active);
  }

  const markBufRange = (attr, count, itemSize) => {
    if (!attr || count <= 0) return;
    if (typeof attr.clearUpdateRanges === 'function') {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, count * itemSize);
    }
    attr.needsUpdate = true;
  };
  let morphCommitTick = 0;
  let prevViewerX = NaN, prevViewerZ = NaN, fastFlightHold = 0, nextGpuWarmTime = 0;
  function applyTransforms(elapsed, viewerPos = null, dt = 0.016) {
    const view = worldRoot.userData.actorView;
    morphCommitTick++;
    const hasViewer = Boolean(viewerPos && Number.isFinite(viewerPos.x) && Number.isFinite(viewerPos.z));
    const vx = hasViewer ? viewerPos.x : 0;
    const vz = hasViewer ? viewerPos.z : 0;
    let viewerMoveSpeed = 0;
    if (hasViewer && Number.isFinite(prevViewerX) && dt > 1e-4) {
      viewerMoveSpeed = Math.hypot(vx - prevViewerX, vz - prevViewerZ) / dt;
    }
    if (hasViewer) { prevViewerX = vx; prevViewerZ = vz; }
    if (viewerMoveSpeed > 15) fastFlightHold = 0.55;
    else fastFlightHold = Math.max(0, fastFlightHold - dt);
    const isFastFlight = fastFlightHold > 0;
    let warmedNewGpuThisFrame = 0;
    const canActivateGpuMesh = (mesh, isHeavy) => {
      if (!isHeavy || mesh.userData._gpuWarmed) return true;
      if (isFastFlight || warmedNewGpuThisFrame >= 1 || elapsed < nextGpuWarmTime) return false;
      mesh.userData._gpuWarmed = true;
      warmedNewGpuThisFrame++;
      nextGpuWarmTime = elapsed + 0.25;
      return true;
    };
    const isStreetLevel = hasViewer && (viewerPos.y - Math.max(0, groundAt(vx, vz))) < 18;
    const CROWD_CULL_R = isStreetLevel ? 115 : 155;
    const CROWD_CULL_R2 = CROWD_CULL_R * CROWD_CULL_R;
    const AIR_CULL_R2 = 460 * 460;
    const ANIMAL_CULL_R2 = 145 * 145;
    const forceSyncAll = needsFullMorphSync;
    if (needsFullMorphSync) needsFullMorphSync = false;

    // 1. 更新市井移动人流矩阵与骨骼烘焙 GPU Morph（近景 <= 36m 无缝切换为真骨骼 SkinnedMesh！）
    if (mwHumanPools) {
      for (const k in mwHumanCands) mwHumanCands[k].length = 0;
    }
    for (let ki = 0; ki < crowdKeys.length; ki++) {
      const key = crowdKeys[ki];
      const entry = crowdMeshes[key];
      if (!entry) continue;
      const { mesh: inst, list, baseMat, baseCol, baseAnim, animAttr, morphDriver } = entry;
      const scMul = entry.scaleMul ?? 1.0;
      const archId = entry.archetypeId || null;
      const stride = mwHumanPackRef?.[archId]?.strideMeters;
      const nearList = (mwHumanPools && hasViewer && archId) ? mwHumanCands[archId] : null;
      const shouldCommitCrowdMorph = inst.walkCycle || view?.changed || (ki % 3) === (morphCommitTick % 3) || morphCommitTick < 4;
      if (hasViewer) {
        const dstMat = inst.instanceMatrix.array;
        const dstCol = baseCol && inst.instanceColor ? inst.instanceColor.array : null;
        const dstAnim = animAttr ? animAttr.array : null;
        let active = 0;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (item.indoors) continue;
          let px = 0, py = 0, pz = 0, pyaw = 0, d2 = Infinity;
          if (item.moving) {
            const dx = item._cx - vx, dz = item._cz - vz;
            const lim = CROWD_CULL_R + item._r;
            if (dx * dx + dz * dz > lim * lim) continue;
            const { wx, wy, wz, yaw } = sampleRoutePose(item, elapsed);
            const rdx = wx - vx, rdz = wz - vz;
            d2 = rdx * rdx + rdz * rdz;
            if (d2 > CROWD_CULL_R2) continue;
            px = wx; py = wy; pz = wz; pyaw = yaw;
          } else {
            const dx = item.x - vx, dz = item.z - vz;
            d2 = dx * dx + dz * dz;
            if (d2 > CROWD_CULL_R2) continue;
            px = item.x; py = item.y; pz = item.z; pyaw = item.yaw ?? 0;
          }

          if (view && !view.sees(px,py+.95,pz)) continue;
          const effHumanSc = (item.scale ?? 1.0) * scMul;
          if (humanShade && d2 < 42*42) {
            const stance = (item.scale ?? 1) * (item._dna?.heightScale ?? 1) * (key === 'child' ? .73 : 1);
            humanShade.person(px,py,pz,stance,item.heightFn ?? walkHeightAt);
          }
          const stepMetres = stride ? stride * effHumanSc * (item._dna?.heightScale ?? 1) : 1.24 * effHumanSc;
          const humanStrideRate = item.moving ? Math.min(2.4, (item.speed ?? 1.4) / Math.max(.67,stepMetres)) : .85;
          if (nearList && d2 <= MW_NEAR_R2) {
            nearList.push({
              ref: item,
              x: px,
              y: py,
              z: pz,
              yaw: pyaw,
              scale: effHumanSc,
              tint: item.tint ?? 0xffffff,
              tintStrength: entry.tintStrength,
              dna: item._dna || null,
              isMoving: item.moving&&!item.waiting,
              phase: item.phase ?? 0,
              animSpeed: humanStrideRate,
              metresPerSecond: item.waiting?0:(item.speed??1.4), gait: (item.travelTime??elapsed) * humanStrideRate + (item.phase ?? 0) * .35,
              d2,
            });
          }
          if (mwHumanOccupied.size > 0 && mwHumanOccupied.has(item)) continue;

          if (item.moving) {
            dummy.position.set(px, py, pz);
            dummy.rotation.set(0, pyaw, 0);
            const bsc = effHumanSc;
            const dna = item._dna;
            if (dna) {
              dummy.scale.set(bsc * dna.shoulderScale, bsc * dna.heightScale, bsc * (stride ? dna.heightScale : dna.torsoDepth));
            } else {
              dummy.scale.setScalar(bsc);
            }
            dummy.updateMatrix();
            inst.setMatrixAt(active, dummy.matrix);
          } else {
            const srcOff = i * 16;
            dstMat.set(baseMat.subarray(srcOff, srcOff + 16), active * 16);
          }
          if (dstCol) {
            const cSrc = i * 3, cDst = active * 3;
            dstCol[cDst] = baseCol[cSrc];
            dstCol[cDst + 1] = baseCol[cSrc + 1];
            dstCol[cDst + 2] = baseCol[cSrc + 2];
          }
          if (dstAnim) {
            const aSrc = i * 4, aDst = active * 4;
            dstAnim[aDst] = baseAnim[aSrc];
            dstAnim[aDst + 1] = baseAnim[aSrc + 1];
            dstAnim[aDst + 2] = baseAnim[aSrc + 2];
            dstAnim[aDst + 3] = baseAnim[aSrc + 3];
          }
          if (morphDriver) {
            if (item.moving&&!item.waiting) {
              morphDriver.setPhase(active, (item.travelTime??elapsed) * humanStrideRate + item.phase * 0.35, 1.0);
            } else {
              morphDriver.setPhase(active, 0, 0.0);
            }
          }
          active++;
        }
        const allowShow = active > 0 && canActivateGpuMesh(inst, Boolean(morphDriver));
        inst.count = allowShow ? active : 0;
        inst.visible = allowShow;
        entry.compacted = true;
        if (allowShow) {
          markBufRange(inst.instanceMatrix, active, 16);
          if (dstCol && inst.instanceColor) markBufRange(inst.instanceColor, active, 3);
          if (animAttr) markBufRange(animAttr, active, 4);
          if (morphDriver && shouldCommitCrowdMorph) morphDriver.commit();
        }
      } else {
        if (entry.compacted) {
          entry.compacted = false;
          inst.count = list.length;
          inst.visible = true;
          inst.instanceMatrix.array.set(baseMat);
          if (baseCol && inst.instanceColor) {
            inst.instanceColor.array.set(baseCol);
            inst.instanceColor.needsUpdate = true;
          }
          if (animAttr) {
            animAttr.array.set(baseAnim);
            animAttr.needsUpdate = true;
          }
          inst.instanceMatrix.needsUpdate = true;
        }
        let dirty = false;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (!item.moving) {
            if (morphDriver) morphDriver.setPhase(i, 0, 0.0);
            continue;
          }
          dirty = true;
          const { wx, wy, wz, yaw } = sampleRoutePose(item, elapsed);
          dummy.position.set(wx, wy, wz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.setScalar((item.scale ?? 1.0) * scMul);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          if (morphDriver) morphDriver.setPhase(i, (item.travelTime??elapsed) * (item.speed * 0.56) + item.phase * 0.35, 1.0);
        }
        if (dirty) inst.instanceMatrix.needsUpdate = true;
        if (morphDriver) morphDriver.commit();
      }
    }
    if (mwHumanPools && hasViewer) {
      mwHumanOccupied.clear();
      // 全局硬上限 <= 12 名近景真骨骼人物（按距相机由近到远严格遴选），且每帧最多懒建 1 个新原型骨骼池，永不暴涨骨骼矩阵！
      mwGlobalHumanCands.length = 0;
      for (const archId in mwHumanCands) {
        const list = mwHumanCands[archId];
        for (let i = 0; i < list.length; i++) {
          list[i]._archId = archId;
          mwGlobalHumanCands.push(list[i]);
        }
        list.length = 0;
      }
      if (mwGlobalHumanCands.length > MAX_MW_SKINNED_HUMANS) {
        mwGlobalHumanCands.sort((a, b) => a.d2 - b.d2);
        mwGlobalHumanCands.length = MAX_MW_SKINNED_HUMANS;
      }
      for (let i = 0; i < mwGlobalHumanCands.length; i++) {
        const c = mwGlobalHumanCands[i];
        mwHumanCands[c._archId].push(c);
      }
      let lazyCreatedPool = 0;
      for (const archId in mwHumanCands) {
        const cands = isFastFlight ? [] : mwHumanCands[archId];
        let pool = mwHumanPools[archId];
        if (!isFastFlight && !pool && cands.length > 0 && lazyCreatedPool < 1 && mwHumanPackRef?.[archId]?.sourceScene) {
          lazyCreatedPool++;
          const hEntry = mwHumanPackRef[archId];
          pool = createHumanNearSkinnedLODPool({
            parent: root,
            sourceScene: hEntry.sourceScene,
            srcMaterial: hEntry.srcMaterial,
            walkClip: hEntry.walkClip,
            idleClip: hEntry.idleClip,
            maxSlots: MW_NEAR_BUDGET[archId] || 2,
            baseScale: 1.0,
            yOffset: hEntry.yOffset ?? 0,
            rotY: 0,
            maxDist: 24,
            tintStrength: 0.84,
            name: `song-living-human-skinned-${archId}`,
          });
          mwHumanPools[archId] = pool;
        }
        if (pool) {
          const occ = pool.update(dt, cands, worldRoot.userData.walkingShadows);
          for (const ref of occ) mwHumanOccupied.add(ref);
        }
      }
    }

    sampleNearby(hasViewer?viewerPos:null,elapsed,dt,mwCarriageBuckets);
    // 上近景后，车体仍走同一批实例。跳过重复的远景车夫和马。
    if (mwCarriageBuckets) {
      const CAR_CULL_R2 = 240 * 240;
      const hColArr = carriageHorseMorphMesh?.instanceColor?.array;
      let activeHorse = 0;
      let activeCoachman = 0;
      for (let bi = 0; bi < mwCarriageBuckets.length; bi++) {
        const bk = mwCarriageBuckets[bi];
        const cArr = bk.animAttr?.array;
        const cColArr = bk.mesh.instanceColor?.array;
        const [seatY,seatZ]=coachSeat(bk.id);
        let activeCar = 0;
        for (let j = 0; j < bk.idxs.length; j++) {
          const i = bk.idxs[j];
          const item = carriageList[i];
          if (hasViewer) {
            const dx = item._cx - vx, dz = item._cz - vz;
            const lim = 320 + item._r;
            if (dx * dx + dz * dz > lim * lim) continue;
          }
          const { wx, wy, wz, yaw, pitch } = vehiclePose(item,elapsed);
          advanceAxle(item,wx,wz,item.ux,item.uz,bk.wheelRadius,item.scale*coachScale);
          if (hasViewer) {
            const rdx = wx - vx, rdz = wz - vz;
            if (rdx * rdx + rdz * rdz > CAR_CULL_R2) continue;
            if (view && !view.sees(wx,wy+1.3,wz,4.87,3.5)) continue;
          }
          dummy.position.set(wx, wy, wz);
          dummy.rotation.set(pitch, yaw, 0);
          dummy.scale.setScalar(item.scale*coachScale);
          dummy.updateMatrix();
          bk.mesh.setMatrixAt(activeCar, dummy.matrix);
          if (cColArr) {
            tmpColor.setHex(item.tint ?? 0xc94838);
            cColArr[activeCar * 3] = tmpColor.r;
            cColArr[activeCar * 3 + 1] = tmpColor.g;
            cColArr[activeCar * 3 + 2] = tmpColor.b;
          }
          if (cArr) {
            cArr[activeCar * 4] = item.phase;
            cArr[activeCar * 4 + 1] = 8.4;
            cArr[activeCar * 4 + 2] = 0.28;
            cArr[activeCar * 4 + 3] = item.wheelAngle;
          }
          activeCar++;
          if(mounted?.pulled.has(item))continue;
          const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
          if (carriageHorseMorphMesh && carriageHorseMorphDriver && activeHorse < carriageHorseMorphMesh.instanceMatrix.count) {
            const fwdOff = 2.21 * item.scale * coachScale;
            const hx = wx + sinY * fwdOff;
            const hz = wz + cosY * fwdOff;
            const hy = item.heightFn(hx, hz) + 0.02;
            dummy.position.set(hx, hy, hz);
            dummy.rotation.set(pitch, yaw, 0);
            dummy.scale.setScalar(item.scale * 1.00);
            dummy.updateMatrix();
            carriageHorseMorphMesh.setMatrixAt(activeHorse, dummy.matrix);
            if (hColArr) {
              tmpColor.setHex(HORSE_COAT_PALETTE[i % HORSE_COAT_PALETTE.length]);
              hColArr[activeHorse * 3] = tmpColor.r;
              hColArr[activeHorse * 3 + 1] = tmpColor.g;
              hColArr[activeHorse * 3 + 2] = tmpColor.b;
            }
            carriageHorseMorphDriver.setPhase(activeHorse, (elapsed-item.roadDelay) * 0.92 + item.phase * 0.35, 0.85);
            activeHorse++;
          }
          if (carriageCoachmanMesh && activeCoachman < carriageCoachmanMesh.instanceMatrix.count) {
            const cmOff = seatZ * item.scale * coachScale;
            const cx = wx + sinY * cmOff;
            const cz = wz + cosY * cmOff;
            const cy = wy + seatY * item.scale * coachScale;
            dummy.position.set(cx, cy, cz);
            dummy.rotation.set(pitch, yaw, 0);
            dummy.scale.setScalar(item.scale * 1.14);
            dummy.updateMatrix();
            carriageCoachmanMesh.setMatrixAt(activeCoachman, dummy.matrix);
            activeCoachman++;
          }
        }
        // The entire team must become visible in the same frame. These
        // buckets were already precompiled before joining the road pool.
        const allowCar = activeCar > 0;
        bk.mesh.count = allowCar ? activeCar : 0;
        bk.mesh.visible = allowCar;
        if (allowCar) {
          bk.detail(hasViewer?viewerPos:null);
          markBufRange(bk.mesh.instanceMatrix, activeCar, 16);
          if (bk.mesh.instanceColor) markBufRange(bk.mesh.instanceColor, activeCar, 3);
          if (bk.animAttr) markBufRange(bk.animAttr, activeCar, 4);
        }
      }
      if (carriageHorseMorphMesh && carriageHorseMorphDriver) {
        carriageHorseMorphMesh.count = activeHorse;
        carriageHorseMorphMesh.visible = activeHorse > 0;
        if (activeHorse > 0) {
          markBufRange(carriageHorseMorphMesh.instanceMatrix, activeHorse, 16);
          if (carriageHorseMorphMesh.instanceColor) markBufRange(carriageHorseMorphMesh.instanceColor, activeHorse, 3);
          if ((morphCommitTick & 1) === 0 || morphCommitTick < 3 || forceSyncAll) carriageHorseMorphDriver.commit();
        }
      }
      if (carriageCoachmanMesh) {
        carriageCoachmanMesh.count = activeCoachman;
        carriageCoachmanMesh.visible = activeCoachman > 0;
        if (activeCoachman > 0) markBufRange(carriageCoachmanMesh.instanceMatrix, activeCoachman, 16);
      }
    } else if (carriageMesh) {
      let activeCar = 0;
      const cAnimAttr = carriageMesh.userData?._animAttr;
      const cAnimArr = cAnimAttr?.array;
      const cColArr = carriageMesh.instanceColor?.array;
      for (let i = 0; i < carriageList.length; i++) {
        const item = carriageList[i];
        item.wheelAngle = (item.wheelAngle ?? item.phase) + (item.speed * item.roadPace * dt) / (0.65 * item.scale);
        if (hasViewer) {
          const dx = item._cx - vx, dz = item._cz - vz;
          const lim = CROWD_CULL_R + item._r;
          if (dx * dx + dz * dz > lim * lim) continue;
        }
        const { wx, wy, wz, yaw, pitch } = vehiclePose(item,elapsed);
        if (hasViewer) {
          const rdx = wx - vx, rdz = wz - vz;
          if (rdx * rdx + rdz * rdz > CROWD_CULL_R * CROWD_CULL_R) continue;
          if (view && !view.sees(wx,wy+1.3,wz,4.87,3.5)) continue;
        }
        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(pitch, yaw, 0);
        dummy.scale.setScalar(item.scale);
        dummy.updateMatrix();
        carriageMesh.setMatrixAt(activeCar, dummy.matrix);
        if (cColArr) {
          tmpColor.setHex(item.tint ?? 0xc94838);
          cColArr[activeCar * 3] = tmpColor.r;
          cColArr[activeCar * 3 + 1] = tmpColor.g;
          cColArr[activeCar * 3 + 2] = tmpColor.b;
        }
        if (cAnimArr) {
          cAnimArr[activeCar * 4] = item.phase;
          cAnimArr[activeCar * 4 + 1] = item.speed * 3.6;
          cAnimArr[activeCar * 4 + 2] = 0.22;
          cAnimArr[activeCar * 4 + 3] = item.wheelAngle;
        }
        if (carriageHorseMorphMesh && carriageHorseMorphDriver) {
          const fwdOff = 2.21 * item.scale * coachScale;
          const hx = wx + Math.sin(yaw) * fwdOff;
          const hz = wz + Math.cos(yaw) * fwdOff;
          const hy = item.heightFn(hx, hz) + 0.02;
          dummy.position.set(hx, hy, hz);
          dummy.rotation.set(pitch, yaw, 0);
          dummy.scale.setScalar(item.scale * 1.00);
          dummy.updateMatrix();
          carriageHorseMorphMesh.setMatrixAt(activeCar, dummy.matrix);
          carriageHorseMorphDriver.setPhase(activeCar, (elapsed-item.roadDelay) * 0.92 + item.phase * 0.35, 0.85);
        }
        activeCar++;
      }
      carriageMesh.count = activeCar;
      carriageMesh.visible = activeCar > 0;
      if (activeCar > 0) {
        markBufRange(carriageMesh.instanceMatrix, activeCar, 16);
        if (cColArr && carriageMesh.instanceColor) markBufRange(carriageMesh.instanceColor, activeCar, 3);
        if (cAnimAttr) markBufRange(cAnimAttr, activeCar, 4);
      }
      if (carriageHorseMorphMesh && carriageHorseMorphDriver) {
        carriageHorseMorphMesh.count = activeCar;
        carriageHorseMorphMesh.visible = activeCar > 0;
        if (activeCar > 0) {
          markBufRange(carriageHorseMorphMesh.instanceMatrix, activeCar, 16);
          if ((morphCommitTick & 1) === 0 || morphCommitTick < 3 || forceSyncAll) carriageHorseMorphDriver.commit();
        }
      }
    }
    if (bannerMesh && bannerBaseMat) {
      if (hasViewer) {
        const bdx = vx - bannerLastVx, bdz = vz - bannerLastVz;
        if (view?.changed || bdx * bdx + bdz * bdz > 400) {
          bannerLastVx = vx;
          bannerLastVz = vz;
          const BANNER_R2 = 420 * 420;
          const dstMat = bannerMesh.instanceMatrix.array;
          const dstCol = bannerBaseCol && bannerMesh.instanceColor ? bannerMesh.instanceColor.array : null;
          const dstAnim = bannerAnimAttr ? bannerAnimAttr.array : null;
          let activeB = 0;
          for (let i = 0; i < bannerSpecs.length; i++) {
            const s = bannerSpecs[i];
            const dx = s.x - vx, dz = s.z - vz;
            if (dx * dx + dz * dz > BANNER_R2) continue;
            if (view && !view.sees(s.x,s.y,s.z,6.84,6.2)) continue;
            dstMat.set(bannerBaseMat.subarray(i * 16, i * 16 + 16), activeB * 16);
            if (dstCol) {
              dstCol[activeB * 3] = bannerBaseCol[i * 3];
              dstCol[activeB * 3 + 1] = bannerBaseCol[i * 3 + 1];
              dstCol[activeB * 3 + 2] = bannerBaseCol[i * 3 + 2];
            }
            if (dstAnim) {
              dstAnim[activeB * 4] = bannerBaseAnim[i * 4];
              dstAnim[activeB * 4 + 1] = bannerBaseAnim[i * 4 + 1];
              dstAnim[activeB * 4 + 2] = bannerBaseAnim[i * 4 + 2];
              dstAnim[activeB * 4 + 3] = bannerBaseAnim[i * 4 + 3];
            }
            activeB++;
          }
          bannerMesh.count = activeB;
          bannerMesh.visible = activeB > 0;
          if (activeB > 0) {
            markBufRange(bannerMesh.instanceMatrix, activeB, 16);
            if (dstCol && bannerMesh.instanceColor) markBufRange(bannerMesh.instanceColor, activeB, 3);
            if (bannerAnimAttr) markBufRange(bannerAnimAttr, activeB, 4);
          }
        }
      } else if (bannerMesh.count !== bannerSpecs.length) {
        bannerMesh.instanceMatrix.array.set(bannerBaseMat);
        if (bannerBaseCol && bannerMesh.instanceColor) {
          bannerMesh.instanceColor.array.set(bannerBaseCol);
          bannerMesh.instanceColor.needsUpdate = true;
        }
        if (bannerAnimAttr && bannerBaseAnim) {
          bannerAnimAttr.array.set(bannerBaseAnim);
          bannerAnimAttr.needsUpdate = true;
        }
        bannerMesh.count = bannerSpecs.length;
        bannerMesh.visible = true;
        bannerMesh.instanceMatrix.needsUpdate = true;
        bannerLastVx = Infinity;
        bannerLastVz = Infinity;
      }
    }
    if (riderMesh) {
      let activeRider = 0;
      const rMeshCol = riderMesh.instanceColor?.array;
      const hMeshCol = riderHorseMorphMesh?.instanceColor?.array;
      for (let i = 0; i < riderList.length; i++) {
        const item = riderList[i];
        if (hasViewer) {
          const dx = item._cx - vx, dz = item._cz - vz;
          const lim = CROWD_CULL_R + item._r;
          if (dx * dx + dz * dz > lim * lim) continue;
        }
        if(mounted?.riders.has(item))continue;
        const { wx, wy, wz, yaw, pitch } = vehiclePose(item,elapsed);
        if (hasViewer && view && !view.sees(wx,wy+1.24,wz,3.1,3.03)) continue;
        const gallopBob = riderHorseMorphMesh
          ? (0.5 - 0.5 * Math.cos(((elapsed-item.roadDelay) * 1.25 + item.phase * 0.35) * Math.PI * 2)) * 0.06 * item.scale
          : 0;
        dummy.position.set(wx, wy + gallopBob, wz);
        dummy.rotation.set(pitch, yaw, 0);
        dummy.scale.setScalar(item.scale);
        dummy.updateMatrix();
        riderMesh.setMatrixAt(activeRider, dummy.matrix);
        if (rMeshCol) {
          tmpColor.setHex(item.tint ?? 0xffffff);
          rMeshCol[activeRider * 3] = tmpColor.r;
          rMeshCol[activeRider * 3 + 1] = tmpColor.g;
          rMeshCol[activeRider * 3 + 2] = tmpColor.b;
        }
        if (riderHorseMorphMesh && riderHorseMorphDriver) {
          dummy.position.set(wx, wy, wz);
          dummy.rotation.set(pitch, yaw, 0);
          dummy.scale.setScalar(item.scale * 1.04);
          dummy.updateMatrix();
          riderHorseMorphMesh.setMatrixAt(activeRider, dummy.matrix);
          if (hMeshCol) {
            tmpColor.setHex(HORSE_COAT_PALETTE[(i + 2) % HORSE_COAT_PALETTE.length]);
            hMeshCol[activeRider * 3] = tmpColor.r;
            hMeshCol[activeRider * 3 + 1] = tmpColor.g;
            hMeshCol[activeRider * 3 + 2] = tmpColor.b;
          }
          riderHorseMorphDriver.setPhase(activeRider, (elapsed-item.roadDelay) * 1.25 + item.phase * 0.35, 1.0);
        }
        activeRider++;
      }
      riderMesh.count = activeRider;
      riderMesh.visible = activeRider > 0;
      if (activeRider > 0) {
        markBufRange(riderMesh.instanceMatrix, activeRider, 16);
        if (rMeshCol && riderMesh.instanceColor) markBufRange(riderMesh.instanceColor, activeRider, 3);
      }
      if (riderHorseMorphMesh && riderHorseMorphDriver) {
        riderHorseMorphMesh.count = activeRider;
        riderHorseMorphMesh.visible = activeRider > 0;
        if (activeRider > 0) {
          markBufRange(riderHorseMorphMesh.instanceMatrix, activeRider, 16);
          if (hMeshCol && riderHorseMorphMesh.instanceColor) markBufRange(riderHorseMorphMesh.instanceColor, activeRider, 3);
          if ((morphCommitTick & 1) === 0 || morphCommitTick < 3 || forceSyncAll) riderHorseMorphDriver.commit();
        }
      }
      if (mwRiderBuckets && riderHorseMorphMesh) {
        for (let bi = 0; bi < mwRiderBuckets.length; bi++) {
          const bk = mwRiderBuckets[bi];
          const rColArr = bk.mesh.instanceColor?.array;
          let activeR = 0;
          for (let j = 0; j < bk.idxs.length; j++) {
            const i = bk.idxs[j];
            const item = riderList[i];
            if (hasViewer) {
              const dx = item._cx - vx, dz = item._cz - vz;
              const lim = CROWD_CULL_R + item._r;
              if (dx * dx + dz * dz > lim * lim) continue;
            }
            if(mounted?.riders.has(item))continue;
            const { wx, wy, wz, yaw, pitch } = vehiclePose(item,elapsed);
            if (hasViewer && view && !view.sees(wx,wy+1.24,wz,3.1,3.03)) continue;
            const gallopBob = (0.5 - 0.5 * Math.cos(((elapsed-item.roadDelay) * 1.25 + item.phase * 0.35) * Math.PI * 2)) * 0.06 * item.scale;
            dummy.position.set(wx, wy + gallopBob, wz);
            dummy.rotation.set(pitch, yaw, 0);
            dummy.scale.setScalar(item.scale);
            dummy.updateMatrix();
            bk.mesh.setMatrixAt(activeR, dummy.matrix);
            if (rColArr) {
              tmpColor.setHex(item.tint ?? 0xffffff);
              rColArr[activeR * 3] = tmpColor.r;
              rColArr[activeR * 3 + 1] = tmpColor.g;
              rColArr[activeR * 3 + 2] = tmpColor.b;
            }
            activeR++;
          }
          const allowR = activeR > 0;
          bk.mesh.count = allowR ? activeR : 0;
          bk.mesh.visible = allowR;
          if (allowR) {
            markBufRange(bk.mesh.instanceMatrix, activeR, 16);
            if (rColArr && bk.mesh.instanceColor) markBufRange(bk.mesh.instanceColor, activeR, 3);
          }
        }
      }
    }

    // 3. 更新绕城盘旋白鸽群矩阵（带视距紧凑裁剪 + 盘旋倾侧角 + Parrot.glb 12 帧真扇翅 Morph！）
    {
      const activePigeonMesh = morphPigeonMesh || pigeonMesh;
      const pScaleMul = morphPigeonMesh ? 0.86 : 1.0;
      let activePigeons = 0;
      for (let i = 0; i < pigeonList.length; i++) {
        const p = pigeonList[i];
        if (hasViewer) {
          const dx = p.cx - vx, dz = p.cz - vz;
          if (dx * dx + dz * dz > AIR_CULL_R2) continue;
        }
        const th = p.phase + elapsed * p.angSpeed;
        const px = p.cx + Math.cos(th) * p.rx;
        const pz = p.cz + Math.sin(th) * p.rz;
        const py = p.cy + Math.sin(elapsed * 0.9 + p.phase * 1.7) * p.bobAmp;
        const vxP = -Math.sin(th) * p.rx * p.angSpeed;
        const vzP = Math.cos(th) * p.rz * p.angSpeed;
        const bank = (p.angSpeed > 0 ? -0.26 : 0.26);
        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, Math.atan2(vxP, vzP), bank);
        dummy.scale.setScalar(p.scale * pScaleMul);
        dummy.updateMatrix();
        activePigeonMesh.setMatrixAt(activePigeons, dummy.matrix);
        if (morphPigeonDriver) {
          morphPigeonDriver.setPhase(activePigeons, elapsed * 1.65 + p.phase * 0.4, 1.0);
        }
        activePigeons++;
      }
      activePigeonMesh.count = activePigeons;
      activePigeonMesh.visible = activePigeons > 0;
      if (activePigeons > 0) {
        markBufRange(activePigeonMesh.instanceMatrix, activePigeons, 16);
        if (morphPigeonDriver && ((morphCommitTick & 1) === 1 || morphCommitTick < 3 || forceSyncAll)) morphPigeonDriver.commit();
      }
    }

    // 4. 更新万家炊烟柔和升腾（仅在三餐生火做饭时段升烟，非饭点自动隐去零开销！）
    {
      const sFactor = Number.isFinite(currentSmokeFactor) ? Math.max(0, Math.min(1, currentSmokeFactor)) : 1;
      urbanSmokePoints.visible = sFactor > 0.01;
      smokeMat.opacity = 0.26 * sFactor;
      if (urbanSmokePoints.visible) {
        const sAttr = smokeAttrs.position;
        let activePuffs = 0;
        for (let i = 0; i < smokeAnchors.length; i++) {
          const s = smokeAnchors[i];
          if (hasViewer) {
            const dx = s.baseX - vx, dz = s.baseZ - vz;
            if (dx * dx + dz * dz > AIR_CULL_R2) continue;
          }
          const u = (s.phase + elapsed * s.riseSpeed) % 1;
          sAttr.setXYZ(
            activePuffs++,
            s.baseX + u * s.driftX + Math.sin(elapsed * 0.8 + i) * 0.65 * u,
            s.baseY + u * 15.5,
            s.baseZ + u * s.driftZ + Math.cos(elapsed * 0.7 + i * 1.3) * 0.55 * u,
          );
        }
        urbanSmokePoints.count = activePuffs;
        if (activePuffs) {
          sAttr.clearUpdateRanges();
          sAttr.addUpdateRange(0, activePuffs * 3);
          sAttr.needsUpdate = true;
        }
      }
    }

    // 4b. 近景 26m~32m 赤狐 / 中华田园犬·大黄 / 深山大灰狼按需懒建真实骨骼 SkinnedMesh + 步频速度严格同步！
    const sampleAnimalNearPose = (item, baseStrideLen = 0.96, keepTint = true) => {
      const dx=(item.cx??item.x)-vx,dz=(item.cz??item.z)-vz;
      if(dx*dx+dz*dz>46*46)return null;
      if (item.mode === 'orbit') {
        const {x:wx,z:wz,yaw,speed:linSpd,motion}=sampleAnimalPath(item,elapsed,pathSample);
        const stride = baseStrideLen * Math.max(0.65, item.scale ?? 1.0);
        const rate = Math.min(2.4, Math.max(0.45*motion, linSpd / stride));
        return {
          x: wx,
          y: walkHeightAt(wx, wz),
          z: wz,
          yaw,
          scale: item.scale,
          tint: keepTint ? (item.tint ?? 0xffffff) : 0xffffff,
          animSpeed: rate,
          useRun: linSpd > 2.25,
          runSpeed: linSpd / (stride * 1.45),
        };
      }
      return { x: item.x, y: item.y, z: item.z, yaw: item.yaw, scale: item.scale, tint: keepTint ? (item.tint ?? 0xffffff) : 0xffffff, animSpeed: 0.0 };
    };
    const hasAnyWithinR = (list, maxDist) => {
      const r2 = (maxDist + 14) * (maxDist + 14);
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const px = it.mode === 'orbit' ? it.cx : it.x;
        const pz = it.mode === 'orbit' ? it.cz : it.z;
        const dx = px - vx, dz = pz - vz;
        if (dx * dx + dz * dz <= r2) return true;
      }
      return false;
    };
    const ensureNearCreaturePool = (existing, packKey, maxDist, maxSlots, poolName, list) => {
      if (existing) return existing;
      if (isFastFlight) return null;
      const itemPack = creaturePackRef?.[packKey];
      if (!itemPack?.sourceScene || !itemPack?.clip || !hasAnyWithinR(list, maxDist)) return null;
      return createNearSkinnedLODPool({
        parent: root,
        sourceScene: itemPack.sourceScene,
        clip: itemPack.clip,
        runClip: itemPack.runClip,
        maxSlots,
        baseScale: itemPack.baseScale,
        yOffset: itemPack.yOffset,
        rotY: itemPack.rotY ?? 0,
        maxDist,
        name: poolName,
      });
    };

    if (hasViewer && !isFastFlight && animalMeshes.fox) {
      foxNearLOD = ensureNearCreaturePool(foxNearLOD, 'fox', 26, 2, 'song-living-fox-skinned-lod', animalMeshes.fox.list);
      foxNearOccupied = foxNearLOD ? foxNearLOD.update(dt, animalMeshes.fox.list, viewerPos, it => sampleAnimalNearPose(it, 0.78, false)) : null;
    } else {
      if (foxNearLOD) foxNearLOD.update(dt, [], viewerPos, () => null);
      foxNearOccupied = null;
    }
    if (hasViewer && !isFastFlight && animalMeshes.dog) {
      dogNearLOD = ensureNearCreaturePool(dogNearLOD, 'dog', 28, 2, 'song-living-dog-skinned-lod', animalMeshes.dog.list);
      dogNearOccupied = dogNearLOD ? dogNearLOD.update(dt, animalMeshes.dog.list, viewerPos, it => sampleAnimalNearPose(it, 0.94, true)) : null;
    } else {
      if (dogNearLOD) dogNearLOD.update(dt, [], viewerPos, () => null);
      dogNearOccupied = null;
    }
    if (hasViewer && !isFastFlight && animalMeshes.wolf) {
      wolfNearLOD = ensureNearCreaturePool(wolfNearLOD, 'wolf', 32, 2, 'song-living-wolf-skinned-lod', animalMeshes.wolf.list);
      wolfNearOccupied = wolfNearLOD ? wolfNearLOD.update(dt, animalMeshes.wolf.list, viewerPos, it => sampleAnimalNearPose(it, 1.18, true)) : null;
    } else {
      if (wolfNearLOD) wolfNearLOD.update(dt, [], viewerPos, () => null);
      wolfNearOccupied = null;
    }

    // 5. 更新巡游家畜与旷野兽群矩阵（按视距动态紧凑实例缓冲 + 写实 Morph 动画！）
    const nearBuffalo=herd?.update(hasViewer&&!isFastFlight?viewerPos:null,elapsed,animalShade,view);
    const nearDeer=sika?.update(hasViewer?viewerPos:null,elapsed,animalShade,view);
    const nearBirds=pheasants?.update(hasViewer?viewerPos:null,elapsed,animalShade,view);
    for (const [sp, entry] of Object.entries(animalMeshes)) {
      const { mesh: inst, list, hasDynamic, baseMat, baseCol, baseAnim, animAttr, morphDriver } = entry;
      const mSpeed = entry.morphSpeedMul ?? 1.0;
      const nearOcc = sp==='deer'?nearDeer:sp==='pheasant'?nearBirds:sp==='buffalo'?nearBuffalo:
        sp==='fox'?foxNearOccupied:sp==='dog'?dogNearOccupied:sp==='wolf'?wolfNearOccupied:null;
      const hasNear = Boolean(nearOcc);
      if (hasViewer) {
        if (!hasDynamic && !morphDriver && !hasNear && entry.compacted) {
          const mdx = vx - entry.lastVx, mdz = vz - entry.lastVz;
          if (mdx * mdx + mdz * mdz <= 625) continue;
        }
        entry.lastVx = vx;
        entry.lastVz = vz;
        const dstMat = inst.instanceMatrix.array;
        const dstCol = baseCol && inst.instanceColor ? inst.instanceColor.array : null;
        const dstAnim = animAttr ? animAttr.array : null;
        let active = 0;
        for (let i = 0; i < list.length; i++) {
          const isNear=nearOcc?.has(i);
          const item = list[i];
          const moving = item.mode === 'orbit' || item.mode === 'water-drift';
          const dx = (moving?item.cx:item.x) - vx, dz = (moving?item.cz:item.z) - vz;
          const d2=dx*dx+dz*dz;
          if(d2>ANIMAL_CULL_R2)continue;
          const contact=animalShade && d2<36*36 && item.mode!=='water-drift';
          let weight=moving?1:0, travel=elapsed;
          if(moving){
            const p=sampleAnimalPath(item,elapsed,pathSample);
            const y=item.bed??(item.mode==='orbit'?walkHeightAt(p.x,p.z):item.waterY);
            if(view && !view.sees(p.x,y+.73,p.z,2.18,1.63))continue;
            if(contact)animalShade.animal(sp,p.x,item.paddy?y+.073:y,p.z,p.yaw,item.scale);
            if(isNear)continue;
            weight=p.motion;
            travel=p.travel;
            dummy.position.set(p.x,y,p.z);
            dummy.rotation.set(0,p.yaw,0);
            dummy.scale.setScalar(item.scale);
            dummy.updateMatrix();
            inst.setMatrixAt(active,dummy.matrix);
          }else{
            if(view && !view.sees(item.x,item.y+.73,item.z,2.18,1.63))continue;
            if(contact)animalShade.animal(sp,item.x,item.y,item.z,item.yaw,item.scale);
            if(isNear)continue;
            const srcOff=i*16;
            dstMat.set(baseMat.subarray(srcOff,srcOff+16),active*16);
          }
          if (dstCol) {
            const cSrc = i * 3, cDst = active * 3;
            dstCol[cDst] = baseCol[cSrc];
            dstCol[cDst + 1] = baseCol[cSrc + 1];
            dstCol[cDst + 2] = baseCol[cSrc + 2];
          }
          if (dstAnim) {
            const aSrc = i * 4, aDst = active * 4;
            dstAnim[aDst] = baseAnim[aSrc];
            dstAnim[aDst + 1] = baseAnim[aSrc + 1];
            dstAnim[aDst + 2] = baseAnim[aSrc + 2]*weight;
            dstAnim[aDst + 3] = baseAnim[aSrc + 3]+(item.forage?.062*(1-weight):0);
          }
          if (morphDriver) {
            const spStride = sp === 'wolf' ? 1.18 : (sp === 'dog' ? 0.94 : (sp === 'fox' ? 0.78 : 1.05));
            const aRate = moving ? Math.min(2.4, (item.speed ?? 1.2) / Math.max(0.65, spStride * (item.scale ?? 1.0))) : 0;
            morphDriver.setPhase(active, travel * (aRate || mSpeed) + item.phase * 0.35, weight);
          }
          active++;
        }
        const allowAn = active > 0 && canActivateGpuMesh(inst, Boolean(morphDriver));
        inst.count = allowAn ? active : 0;
        inst.visible = allowAn;
        entry.compacted = true;
        if (allowAn) {
          markBufRange(inst.instanceMatrix, active, 16);
          if (dstCol && inst.instanceColor) markBufRange(inst.instanceColor, active, 3);
          if (animAttr) markBufRange(animAttr, active, 4);
          if (morphDriver && ((morphCommitTick & 1) === 1 || morphCommitTick < 3 || forceSyncAll)) morphDriver.commit();
        }
      } else {
        if (entry.compacted) {
          entry.compacted = false;
          inst.count = list.length;
          inst.visible = true;
          inst.instanceMatrix.array.set(baseMat);
          if (baseCol && inst.instanceColor) {
            inst.instanceColor.array.set(baseCol);
            inst.instanceColor.needsUpdate = true;
          }
          if (animAttr) {
            animAttr.array.set(baseAnim);
            animAttr.needsUpdate = true;
          }
          inst.instanceMatrix.needsUpdate = true;
        }
        if (!hasDynamic && !morphDriver) continue;
        let dirty = false;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          const moving = item.mode === 'orbit' || item.mode === 'water-drift';
          const p=moving?sampleAnimalPath(item,elapsed,pathSample):null;
          if (morphDriver) morphDriver.setPhase(i,(p?.travel??elapsed)*mSpeed+item.phase*.35,p?.motion??0);
          if (!moving) continue;
          dirty = true;
          dummy.position.set(p.x,item.bed??(item.mode==='orbit'?walkHeightAt(p.x,p.z):item.waterY),p.z);
          dummy.rotation.set(0,p.yaw,0);
          dummy.scale.setScalar(item.scale);
          dummy.updateMatrix();
          inst.setMatrixAt(i,dummy.matrix);
          if(animAttr && item.forage){
            animAttr.array[i*4+2]=baseAnim[i*4+2]*p.motion;
            animAttr.array[i*4+3]=baseAnim[i*4+3]+.062*(1-p.motion);
          }
        }
        if(dirty && animAttr)animAttr.needsUpdate=true;
        if (dirty) inst.instanceMatrix.needsUpdate = true;
        if (morphDriver) morphDriver.commit();
      }
    }
    animalShade?.commit();
    humanShade?.commit();
  }

  let currentSmokeFactor = 1;
  applyTransforms(0, null, 0);

  let elapsed = 0;
  let lastCompactVx = Infinity;
  let lastCompactVz = Infinity;
  let lastMinute=null;
  function update(dt, viewerPos = null, smokeFactor = 1, hour = 12, sun = null, sunlight = 1, pedestrian = null) {
    humanShade?.setSun(sun, worldRoot.userData.walkingShadows ? 0 : sunlight);
    if (!Number.isFinite(dt) || dt < 0) return;
    const minute=viewerPos?Math.floor(hour*60):null;
    const scheduleChanged=minute!==lastMinute;
    if (scheduleChanged) {
      for (const item of visitors) item.indoors=Boolean(viewerPos && (hour<item.opens || hour>=item.closes));
      lastMinute=minute;
    }
    const nextSmoke = Number.isFinite(smokeFactor) ? Math.max(0, Math.min(1, smokeFactor)) : 1;
    const smokeChanged = Math.abs(nextSmoke - currentSmokeFactor) > 0.01;
    currentSmokeFactor = nextSmoke;
    urbanSmokePoints.visible = currentSmokeFactor > 0.01;
    smokeMat.opacity = 0.26 * currentSmokeFactor;
    if (dt === 0) {
      if (smokeChanged || (viewerPos && Number.isFinite(viewerPos.x) && Number.isFinite(viewerPos.z))) {
        const dx = viewerPos ? (viewerPos.x - lastCompactVx) : 0;
        const dz = viewerPos ? (viewerPos.z - lastCompactVz) : 0;
        if (worldRoot.userData.actorView?.changed || scheduleChanged || smokeChanged || dx * dx + dz * dz > 64) {
          if (viewerPos) {
            lastCompactVx = viewerPos.x;
            lastCompactVz = viewerPos.z;
          }
          applyTransforms(elapsed, viewerPos, 0);
        }
      }
      return;
    }
    if (viewerPos && Number.isFinite(viewerPos.x) && Number.isFinite(viewerPos.z)) {
      lastCompactVx = viewerPos.x;
      lastCompactVz = viewerPos.z;
    }
    drive(elapsed,dt,pedestrian);
    encounters.update(elapsed,dt,pedestrian);
    elapsed += dt;
    timeUniform.value = elapsed;
    applyTransforms(elapsed, viewerPos, dt);
  }

  function collectActors({x:cx,z:cz,add}) {
    encounters.collect({x:cx,z:cz,add},elapsed);
    for (let ki = 0; ki < crowdKeys.length; ki++) {
      const entry = crowdMeshes[crowdKeys[ki]];
      if (!entry) continue;
      const list = entry.list;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        if (item.indoors) continue;
        if (item.moving) {
          const dx0 = item._cx - cx, dz0 = item._cz - cz;
          const lim = (item._r || 0) + 4;
          if (dx0 * dx0 + dz0 * dz0 > lim * lim) continue;
          const pose = item.walkTime===elapsed ? item.walkPose : sampleRoutePose(item, elapsed);
          add(pose.wx, pose.wy, pose.wz, 0.32);
        } else {
          if (Math.abs(item.x - cx) > 4 || Math.abs(item.z - cz) > 4) continue;
          add(item.x, item.y, item.z, 0.32);
        }
      }
    }
    for (const item of vehicles) {
      const dx=item._cx-cx, dz=item._cz-cz;
      if (dx*dx+dz*dz > (item._r+7)**2) continue;
      const {wx,wy,wz}=vehiclePose(item,elapsed);
      if ((wx-cx)**2+(wz-cz)**2 < 8**2) collectTraffic(item,wy,add);
    }
  }
  function resolveActorCollision(x,y,z,heroRadius) {
    const query=actorContact(x,y,z,heroRadius);
    collectActors(query);
    return query.solve();
  }

  return {
    root,
    update,
    mounted,
    herd,
    sika,deerRoutes,pheasants,pheasantRoutes,
    petRoutes,
    vehicles, avenues, crowdBuckets,
    collectActors,
    resolveActorCollision,
    animalBuckets,
    isInsideUrbanCityZone,
    stats: {
      urbanCrowds: totalCrowdCount,
      urbanCarriages: carriageList.length,
      urbanRiders: riderList.length,
      urbanBanners: bannerSpecs.length,
      urbanPigeons: pigeonList.length,
      domesticAnimals: domesticAnimalCount,
      householdAnimals:ruralPets+townPets,
      ruralPets,
      townPets,
      wildernessAnimals: wildernessAnimalCount,
      speciesCounts,
    },
  };
}
