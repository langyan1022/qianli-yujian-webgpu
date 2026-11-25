import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { worldToScrollX } from '../scroll-world.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  getCurvedXuanshanRoofGeometries,
  addDougongBracketRow,
  addMullionedWindowOrDoor,
  addCraggyCliffBoulders,
  buildSongSteppedApproach,
  buildAncientGnarledGinkgo,
  addSongDrumStonePair,
  registerWalkablePlatform,
} from '../song-architecture-kit.js';
import { createVolumetricSmokePlumeSprite } from '../tsl/vfx-world-node.js';
import { getGlobalWindState } from '../wind-field.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
} from '../song-city-wall-kit.js';
import { createOctagonalCurvedRoofGeometry } from '../song-pagoda.js';
import { buildSongFigure, buildAnimatedSongWalker } from '../song-creatures.js';
import { buildSongGentryManor, buildRuralLandlordEstate, getSongCityLandmarkMaterials } from '../song-city-landmarks.js';
import {
  addSongBambooClump,
  evalJinxiLongCanalX,
  evalJinxiLongCanalHalfW,
  evalJinxiInnerLakePt,
  JINXI_INNER_LAKE_CENTER,
} from '../plains-and-basins.js';
import {
  getWaterfrontPropMaterials,
  addAshlarRevetmentBlock,
  addWickerFishTrap,
  populateOrganicLotusDrifts,
} from '../waterfront-kit.js';
import { buildJiangnanPleasureBarge } from '../song-treasure-ships.js';

import {
  TAU,
  clamp,
  hash2,
  getWonderMaterials,
  getWonderGeometries,
  getDynamicRigGeometries,
  buildSculptedWarhorse,
  buildSculptedSikaDeer,
  addOpenMoonGateWall,
  addWeaponRack,
  addSongArmyTent,
} from './wuxia-shared-kit.js';

// ============================================================================
// 9. 北宋天下四大书院规制 · 「白鹿松风书院」（108m × 136m 依山三级礼制大书院：北迎江大牌坊半月泮池礼门义路 + 中轴大成殿与七开间重檐明伦大讲堂四斋 + 西路十二间生徒号舍院 + 东路观德射圃 + 后山三层尊经高阁御书碑亭洗墨池琴台，共 37 名山长学子！）
// ============================================================================
export function buildBailuAcademy({
  staticGroup,
  dynamicGroup,
  mats,
  groundAt,
  colliders,
  builders,
  walkZones,
  wm,
  km,
}) {
  const cx = 1320, cz = 952;
  // 背倚南山苍松修竹（wz 较大处地势渐高），北揖浩渺大江（yaw = Math.PI，局部 +Z 朝北迎江！）
  const yaw = Math.PI;
  const wallKitMats = getSongCityWallMaterials();
  const lmMats = getSongCityLandmarkMaterials();
  let maxTierLG = -Infinity, maxTierMG = -Infinity, maxTierUG = -Infinity;
  for (const ox of [-54, -27, 0, 27, 54]) {
    for (const oz of [-68, -48, -28]) maxTierLG = Math.max(maxTierLG, groundAt(cx + ox, cz + oz));
    for (const oz of [-28, -14, 0, 14, 28]) maxTierMG = Math.max(maxTierMG, groundAt(cx + ox, cz + oz));
    for (const oz of [28, 48, 68]) maxTierUG = Math.max(maxTierUG, groundAt(cx + ox, cz + oz));
  }
  const baseG = Math.max(8.85, maxTierLG + 0.24, maxTierMG + 0.24, maxTierUG + 0.24);
  groundAt.addPavedZone?.(cx - 58, cx + 58, cz - 74, cz + 72);
  groundAt.collisionGuard?.registerObstacle({ x: cx, z: cz, width: 112, depth: 140, yaw: 0, kind: 'bailu-academy' });

  const grp = new THREE.Group();
  grp.name = 'bailu-songfeng-academy';
  grp.position.set(cx, baseG, cz);
  grp.rotation.y = yaw;
  staticGroup.add(grp);

  const toWorld = (lx, lz) => [cx - lx, cz - lz]; // yaw = PI: local +Z -> world -Z (North), local +X -> world -X (West)

  // 三级依山叠涩礼制台地面标高（每一级均严格高于该级真实山坡最高点 >= 0.24m，0% 掩埋！）
  const yL = Math.max(-1.20, maxTierLG - baseG + 0.24); // 北前庭泮池牌坊台地（wz ∈ [884, 924]）
  const yM = Math.max(yL + 1.15, maxTierMG - baseG + 0.24); // 中院大成殿·明伦堂·号舍·射圃主台地（wz ∈ [924, 980]）
  const yU = Math.max(yM + 1.55, maxTierUG - baseG + 0.26); // 后山尊经高阁·碑亭·洗墨池高台（wz ∈ [980, 1020]）

  const makeWorldPavedSlab = (w, d, zCenter, topY, skirtDepth = 7.6) => {
    addBatteredBrickBlock(
      grp,
      [w + 0.8, skirtDepth, d + 0.8],
      [0, topY - skirtDepth * 0.5 - 0.06, zCenter],
      wallKitMats.northAshlarBrick,
      { batterRatio: 0.90, uvTileMeters: 2.2 },
    );
    const pg = new THREE.BoxGeometry(w, 0.18, d);
    const pPos = pg.attributes.position;
    const pNrm = pg.attributes.normal;
    const pUv = pg.attributes.uv;
    const uvScale = 0.34;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i), py = pPos.getY(i), pz = pPos.getZ(i);
      const nx = Math.abs(pNrm.getX(i)), ny = Math.abs(pNrm.getY(i));
      if (ny > 0.5) pUv.setXY(i, (px + w * 0.5) * uvScale, (pz + d * 0.5) * uvScale);
      else if (nx > 0.5) pUv.setXY(i, (pz + d * 0.5) * uvScale, (py + 0.09) * uvScale);
      else pUv.setXY(i, (px + w * 0.5) * uvScale, (py + 0.09) * uvScale);
    }
    pUv.needsUpdate = true;
    const pm = new THREE.Mesh(pg, wallKitMats.jiangnanBluestonePave);
    pm.position.set(0, topY - 0.09, zCenter);
    pm.receiveShadow = true;
    grp.add(pm);
  };

  makeWorldPavedSlab(108.0, 40.0, 48.0, yL, 7.2);
  makeWorldPavedSlab(108.0, 56.0, 0.0, yM, 8.2);
  makeWorldPavedSlab(108.0, 40.0, -48.0, yU, 9.2);

  walkZones.push(
    { minX: cx - 54.5, maxX: cx + 54.5, minZ: cz - 68.5, maxZ: cz - 28.0, y: baseG + yL },
    { minX: cx - 54.5, maxX: cx + 54.5, minZ: cz - 28.0, maxZ: cz + 28.0, y: baseG + yM },
    { minX: cx - 54.5, maxX: cx + 54.5, minZ: cz + 28.0, maxZ: cz + 68.5, y: baseG + yU },
  );

  const aBox = (sz, pos, mat, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (ry) m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
    return m;
  };

  // =========================================================================
  // 外垣与三级跌落粉墙黛瓦大围墙（108m × 136m 恢弘院落边界）
  // =========================================================================
  // 北前墙（lz = 67.5，中央留 14.8m 冲天大牌坊门庭敞口）
  for (const sx of [-30.6, 30.6]) {
    aBox([45.6, 3.05, 0.38], [sx, yL + 1.52, 67.5], km.whitePlaster);
    aBox([46.0, 0.20, 0.58], [sx, yL + 3.14, 67.5], km.greyTile);
  }
  // 东西外山墙依三级台地逐级抬升（[-53.8, 53.8]）
  for (const sx of [-53.8, 53.8]) {
    aBox([0.38, 3.15, 40.0], [sx, yL + 1.58, 48.0], km.whitePlaster);
    aBox([0.58, 0.20, 40.4], [sx, yL + 3.25, 48.0], km.greyTile);
    aBox([0.38, 3.25, 56.0], [sx, yM + 1.62, 0.0], km.whitePlaster);
    aBox([0.58, 0.20, 56.4], [sx, yM + 3.34, 0.0], km.greyTile);
    aBox([0.38, 3.35, 40.0], [sx, yU + 1.68, -48.0], km.whitePlaster);
    aBox([0.58, 0.20, 40.4], [sx, yU + 3.45, -48.0], km.greyTile);
  }
  // 南后山高垣（lz = -67.6）
  aBox([107.8, 3.45, 0.40], [0, yU + 1.72, -67.6], km.whitePlaster);
  aBox([108.2, 0.22, 0.60], [0, yU + 3.55, -67.6], km.greyTile);

  // =========================================================================
  // 第一重台地（北迎江门庭，lz ∈ [28, 68]，yL）：下马碑 + 四柱三间冲天大牌坊 + 22m 半月泮池状元桥 + 白鹿双石雕 + 仪门·礼门·义路
  // =========================================================================
  {
    const [fx, fz] = toWorld(0, 74.2);
    const fg = groundAt(fx, fz);
    buildSongSteppedApproach(grp, {
      x: 0,
      zStart: 67.8,
      yStart: yL,
      zEnd: 74.2,
      yEnd: fg - baseG + 0.08,
      width: 8.6,
      withSpiritWay: true,
    });
    // 门前东西「文武官员至此下马」青石下马碑与镇门石狮
    for (const sx of [-9.2, 9.2]) {
      aBox([1.15, 0.45, 0.65], [sx, yL + 0.22, 68.8], km.ashlarDark);
      aBox([0.78, 2.15, 0.24], [sx, yL + 1.50, 68.8], km.marbleLight);
    }
    for (const lx of [-5.2, 5.2]) {
      aBox([0.88, 0.68, 1.04], [lx, yL + 0.34, 68.6], km.marbleWarm);
      const lionBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), km.marbleLight);
      lionBody.scale.set(0.95, 1.18, 1.28);
      lionBody.position.set(lx, yL + 0.90, 68.52);
      grp.add(lionBody);
      const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), km.marbleLight);
      lionHead.position.set(lx, yL + 1.28, 68.68);
      grp.add(lionHead);
    }
  }

  // 四柱三间五楼冲天石雕大牌坊（高悬「白鹿書院」右起繁体金匾）
  for (const px of [-6.4, -2.55, 2.55, 6.4]) {
    const colH = Math.abs(px) < 3.5 ? 7.4 : 6.0;
    aBox([0.46, colH, 0.46], [px, yL + colH * 0.5, 65.8], km.marbleWarm);
    aBox([0.86, 0.68, 1.12], [px, yL + 0.34, 65.8], km.ashlarDark);
  }
  aBox([13.6, 0.40, 0.40], [0, yL + 4.55, 65.8], km.vermilion);
  aBox([5.8, 0.42, 0.42], [0, yL + 6.08, 65.8], km.vermilion);
  aBox([3.15, 0.78, 0.18], [0, yL + 5.32, 65.92], wm.plaqueBailu);
  const pfMainRoof = getCurvedXieshanRoofGeometries(6.8, 2.6, 1.28);
  const pfmr = new THREE.Mesh(pfMainRoof.tileGeom, km.glazedCeladon);
  pfmr.position.set(0, yL + 6.35, 65.8);
  grp.add(pfmr);
  for (const sx of [-4.5, 4.5]) {
    const subR = getCurvedXuanshanRoofGeometries(4.0, 2.2, 0.96);
    const srm = new THREE.Mesh(subR.tileGeom, km.greyTile);
    srm.position.set(sx, yL + 4.82, 65.8);
    grp.add(srm);
  }
  addSongDrumStonePair(grp, 66.5, 2.65, 1.05);

  // 22m 巨型半月泮池（lz = 48.0）+ 三孔汉白玉状元拱桥 + 东西「瑞雪白鹿双石雕」与千年古银杏双株
  const pondWaterMat = lmMats.pondWater ?? wm.baguaJade;
  const panPool = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.2, 0.14, 28, 1, false, 0, Math.PI), pondWaterMat);
  panPool.rotation.y = -Math.PI * 0.5;
  panPool.position.set(0, yL + 0.08, 46.5);
  grp.add(panPool);
  for (let k = 0; k < 16; k++) {
    const a0 = (k / 16) * Math.PI - Math.PI * 0.5;
    const a1 = ((k + 1) / 16) * Math.PI - Math.PI * 0.5;
    const xm = (Math.sin(a0) + Math.sin(a1)) * 0.5 * 11.25;
    const zm = 46.5 + (Math.cos(a0) + Math.cos(a1)) * 0.5 * 11.25;
    const segYaw = Math.atan2(Math.sin(a1) - Math.sin(a0), Math.cos(a1) - Math.cos(a0));
    aBox([0.42, 0.62, 2.35], [xm, yL + 0.32, zm], km.marbleLight, segYaw);
  }
  aBox([22.8, 0.58, 0.42], [0, yL + 0.30, 46.5], km.marbleLight);
  for (let s = -4; s <= 4; s++) {
    const archY = yL + 0.24 + (1 - (s / 4.5) ** 2) * 0.82;
    aBox([3.2, 0.24, 1.42], [0, archY, 51.8 + s * 1.35], km.marbleWarm);
    for (const rx of [-1.46, 1.46]) {
      aBox([0.14, 0.54, 1.38], [rx, archY + 0.36, 51.8 + s * 1.35], km.marbleLight);
    }
  }

  // 东西对峙汉白玉「瑞雪白鹿双石雕」+ 千年古银杏双株 + 迎宾切磋学子
  for (const side of [-1, 1]) {
    const dx = side * 18.5, dz = 51.0;
    aBox([2.6, 0.68, 1.75], [dx, yL + 0.34, dz], km.ashlarDark);
    aBox([2.3, 0.18, 1.48], [dx, yL + 0.76, dz], km.marbleLight);
    const deerStatue = buildSculptedSikaDeer({ wm, grazing: false, stag: side < 0, stoneMat: km.marbleLight });
    deerStatue.scale.setScalar(1.32);
    deerStatue.position.set(dx, yL + 0.85, dz);
    deerStatue.rotation.y = side < 0 ? 0.55 : -0.55;
    grp.add(deerStatue);
    addCraggyCliffBoulders(grp, side * 22.0, yL + 0.35, 49.0, { count: 4, spreadX: 1.8, spreadZ: 1.5, scale: 1.25, seed: 1327 + side });
    buildAncientGnarledGinkgo(grp, side * 31.5, yL + 0.05, 53.5, 1.08, 1329 + side * 3);
  }
  const frontScholars = [];
  for (const [lx, lz, ry, sd] of [[-6.5, 61.0, 0.8, 1331], [-4.8, 60.2, -2.1, 1332], [7.2, 38.5, 1.4, 1333], [9.0, 38.2, -1.6, 1334]]) {
    const [wx, wz] = toWorld(lx, lz);
    const sch = buildSongFigure({ role: 'scholar', scale: 0.98, seed: sd });
    sch.position.set(wx, baseG + yL + 0.02, wz);
    sch.rotation.y = ry;
    dynamicGroup.add(sch);
    frontScholars.push({ fig: sch, baseRotY: ry, phase: sd * 0.17 });
  }

  // 第一进与第二进交界（lz = 28.5）：三间歇山「大成仪门」+ 东西「禮門」「義路」垣门 + 丹陛御路大石阶直登中院！
  for (const sx of [-37.0, 37.0]) {
    aBox([33.2, 3.15, 0.38], [sx, yM + 1.58, 28.0], km.whitePlaster);
    aBox([33.6, 0.20, 0.56], [sx, yM + 3.25, 28.0], km.greyTile);
  }
  for (const [gx, plaqueMat] of [[-16.2, wm.plaqueLiMen], [16.2, wm.plaqueYiLu]]) {
    for (const side of [-1, 1]) {
      aBox([1.70, 3.45, 1.4], [gx + side * 1.95, yM + 1.72, 28.0], km.whitePlaster);
      aBox([0.12, 2.35, 1.02], [gx + side * 0.98, yM + 1.22, 27.55], km.vermilion, side * 0.25);
    }
    aBox([2.24, 0.88, 1.4], [gx, yM + 3.01, 28.0], km.whitePlaster);
    aBox([1.75, 0.54, 0.14], [gx, yM + 2.95, 28.76], plaqueMat);
    const gRoof = getCurvedXuanshanRoofGeometries(6.8, 2.8, 1.15);
    const grm = new THREE.Mesh(gRoof.tileGeom, km.greyTile);
    grm.position.set(gx, yM + 3.50, 28.0);
    grp.add(grm);
    buildSongSteppedApproach(grp, { x: gx, zStart: 28.6, yStart: yM, zEnd: 32.2, yEnd: yL, width: 2.8, withSpiritWay: false });
  }
  // 中央三开间歇山「仪门 / 棂星内门」（中辟 3.2m 真实贯通门洞 + 八字内启朱红大门扇！）与宽 7.2m 丹陛石阶
  for (const side of [-1, 1]) {
    aBox([4.3, 3.85, 4.2], [side * 3.75, yM + 1.92, 28.0], km.whitePlaster);
    aBox([0.14, 2.68, 1.46], [side * 1.48, yM + 1.38, 27.35], km.vermilion, side * 0.25);
    addMullionedWindowOrDoor(grp, { width: 2.05, height: 2.45, pos: [side * 3.75, yM + 1.28, 30.12], isDoor: true, bays: 4 });
  }
  aBox([3.24, 0.85, 4.2], [0, yM + 3.42, 28.0], km.whitePlaster);
  const yiRoof = getCurvedXieshanRoofGeometries(14.2, 6.4, 1.85);
  const yirt = new THREE.Mesh(yiRoof.tileGeom, km.greyTile);
  yirt.position.set(0, yM + 3.92, 28.0);
  grp.add(yirt);
  buildSongSteppedApproach(grp, { x: 0, zStart: 30.2, yStart: yM, zEnd: 35.6, yEnd: yL, width: 7.2, withSpiritWay: true });

  // =========================================================================
  // 第二重台地（中院礼乐讲学核心，lz ∈ [-28, 28]，yM）：中轴大成殿 + 明伦大讲堂 + 四斋，西路生徒号舍院，东路观德射圃！
  // =========================================================================
  // 中路与东西两路分隔院墙（lx = ±27.5，各辟南北两座圆券月洞门互通三路！）
  for (const sx of [-27.5, 27.5]) {
    for (const zSeg of [-19.5, 0.0, 19.5]) {
      aBox([0.36, 2.95, 11.2], [sx, yM + 1.48, zSeg], km.whitePlaster);
      aBox([0.54, 0.18, 11.5], [sx, yM + 3.04, zSeg], km.greyTile);
    }
    for (const zMoon of [-9.5, 10.0]) {
      const mw = new THREE.Group();
      mw.position.set(sx, yM, zMoon);
      mw.rotation.y = Math.PI * 0.5;
      grp.add(mw);
      addOpenMoonGateWall(mw, {
        width: 8.8, wallH: 2.95, z: 0, doorRadius: 1.35,
        wallMat: km.whitePlaster, trimMat: km.ashlarDark, tileMat: km.greyTile,
      });
    }
  }

  // 2A) 中轴前殿：五开间单檐歇山先圣殿「大成殿」（lz = 14.5，殿前设青铜双耳祭礼大鼎！）
  aBox([19.8, 0.78, 11.2], [0, yM + 0.39, 14.5], km.marbleLight);
  walkZones.push({ minX: cx - 10.2, maxX: cx + 10.2, minZ: cz - 20.2, maxZ: cz - 8.8, y: baseG + yM + 0.78 });
  buildSongSteppedApproach(grp, { x: 0, zStart: 20.1, yStart: yM + 0.78, zEnd: 22.8, yEnd: yM, width: 4.8, withSpiritWay: true });
  buildSongSteppedApproach(grp, { x: 0, zStart: 8.9, yStart: yM + 0.78, zEnd: 6.4, yEnd: yM, width: 4.2, withSpiritWay: false });
  // 殿前青铜三足礼鼎
  aBox([1.45, 0.42, 1.45], [0, yM + 0.21, 24.0], km.ashlarDark);
  const censer = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.46, 0.88, 10), wm.ironDark);
  censer.position.set(0, yM + 0.86, 24.0);
  grp.add(censer);

  aBox([17.6, 3.95, 9.2], [0, yM + 0.78 + 1.98, 14.5], km.whitePlaster);
  for (const px of [-8.2, -4.2, 0, 4.2, 8.2]) {
    if (px !== 0) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.95, 8), km.vermilion);
      col.position.set(px, yM + 0.78 + 1.98, 19.22);
      grp.add(col);
    }
  }
  addMullionedWindowOrDoor(grp, { width: 3.1, height: 2.75, pos: [0, yM + 2.18, 19.14], isDoor: true, bays: 4 });
  for (const wxOff of [-5.6, 5.6]) {
    addMullionedWindowOrDoor(grp, { width: 2.35, height: 1.65, pos: [wxOff, yM + 2.42, 19.14], isDoor: false, bays: 4 });
  }
  aBox([2.65, 0.70, 0.16], [0, yM + 4.22, 19.32], wm.plaqueDacheng);
  addDougongBracketRow(grp, { x: 0, z: 14.5, width: 17.8, depth: 9.4, y: yM + 4.78, countX: 8, countZ: 5, scale: 0.92, mat: km.cypressDark });
  const dcRoof = getCurvedXieshanRoofGeometries(21.2, 12.2, 2.35);
  const dcrt = new THREE.Mesh(dcRoof.tileGeom, km.greyTile);
  dcrt.position.set(0, yM + 4.96, 14.5);
  grp.add(dcrt);
  const dcrtr = new THREE.Mesh(dcRoof.trimGeom, km.cypressDark);
  dcrtr.position.set(0, yM + 4.96, 14.5);
  grp.add(dcrtr);

  // 2B) 中轴正堂：七开间重檐九脊歇山敞厅「明倫堂」（lz = -9.5，25.2m × 13.8m 巨构，内置山长升座与 24 名青衫学子列案听讲！）
  aBox([25.2, 0.96, 13.8], [0, yM + 0.48, -9.5], km.marbleLight);
  walkZones.push({ minX: cx - 12.8, maxX: cx + 12.8, minZ: cz + 2.6, maxZ: cz + 16.4, y: baseG + yM + 0.96 });
  buildSongSteppedApproach(grp, { x: 0, zStart: -2.6, yStart: yM + 0.96, zEnd: 0.8, yEnd: yM, width: 5.8, withSpiritWay: true });
  buildSongSteppedApproach(grp, { x: 0, zStart: -16.4, yStart: yM + 0.96, zEnd: -19.2, yEnd: yM, width: 4.4, withSpiritWay: false });

  aBox([22.8, 4.55, 0.38], [0, yM + 0.96 + 2.28, -15.2], km.whitePlaster);
  for (const sx of [-11.3, 11.3]) {
    aBox([0.38, 4.55, 11.6], [sx, yM + 0.96 + 2.28, -9.5], km.whitePlaster);
  }
  for (const px of [-10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8]) {
    if (px !== 0) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 4.55, 8), km.vermilion);
      col.position.set(px, yM + 0.96 + 2.28, -3.85);
      grp.add(col);
    }
    const rearCol = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 4.55, 8), km.cypressDark);
    rearCol.position.set(px, yM + 0.96 + 2.28, -14.95);
    grp.add(rearCol);
  }
  // 堂心青绿山水大屏风、紫檀讲席与右起繁体「明倫堂」金匾
  aBox([6.8, 3.15, 0.20], [0, yM + 2.65, -13.85], km.cypressDark);
  aBox([6.2, 2.65, 0.24], [0, yM + 2.68, -13.82], wm.baguaJade);
  aBox([3.1, 0.82, 1.15], [0, yM + 1.38, -12.35], km.cypressDark);
  aBox([0.85, 0.10, 0.36], [0, yM + 1.84, -12.30], wm.scrollPaper);
  aBox([2.85, 0.74, 0.16], [0, yM + 4.98, -3.68], wm.plaqueMinglun);

  addDougongBracketRow(grp, { x: 0, z: -9.5, width: 23.2, depth: 11.8, y: yM + 5.56, countX: 10, countZ: 5, scale: 0.98, mat: km.cypressDark });
  const lowerHallRoof = getCurvedXieshanRoofGeometries(26.8, 15.0, 1.92);
  const lhrt = new THREE.Mesh(lowerHallRoof.tileGeom, km.greyTile);
  lhrt.position.set(0, yM + 5.74, -9.5);
  grp.add(lhrt);
  const lhrtr = new THREE.Mesh(lowerHallRoof.trimGeom, km.cypressDark);
  lhrtr.position.set(0, yM + 5.74, -9.5);
  grp.add(lhrtr);

  // 明伦堂重檐上层：朱红倚柱 + 五开间宋式直棂横披明窗 + 上檐铺作斗拱层
  aBox([17.2, 2.35, 8.6], [0, yM + 7.42, -9.5], km.whitePlaster);
  for (const ux of [-8.4, -4.2, 0, 4.2, 8.4]) {
    aBox([0.24, 2.38, 8.74], [ux, yM + 7.42, -9.5], km.vermilion);
  }
  aBox([17.4, 0.22, 8.80], [0, yM + 8.50, -9.5], km.vermilion);
  for (const wxOff of [-6.3, -2.1, 2.1, 6.3]) {
    addMullionedWindowOrDoor(grp, { width: 2.95, height: 1.36, pos: [wxOff, yM + 7.44, -9.5 + 4.35], isDoor: false, bays: 4 });
    addMullionedWindowOrDoor(grp, { width: 2.95, height: 1.36, pos: [wxOff, yM + 7.44, -9.5 - 4.35], rotY: Math.PI, isDoor: false, bays: 4 });
  }
  addDougongBracketRow(grp, { x: 0, z: -9.5, width: 17.5, depth: 8.8, y: yM + 8.58, countX: 8, countZ: 4, scale: 0.92, mat: km.cypressDark });
  const upperHallRoof = getCurvedXieshanRoofGeometries(21.2, 11.8, 2.55);
  const uhrt = new THREE.Mesh(upperHallRoof.tileGeom, km.greyTile);
  uhrt.position.set(0, yM + 8.75, -9.5);
  grp.add(uhrt);
  const uhrtr = new THREE.Mesh(upperHallRoof.trimGeom, km.cypressDark);
  uhrtr.position.set(0, yM + 8.75, -9.5);
  grp.add(uhrtr);

  // 山长升座讲学 + 24 名青衫学子（4 排 × 6 列）端立经案前执简听讲（严格立于 podium 顶面 baseG + yM + 0.98）
  let lecturingMaster = null;
  const lectureStudents = [];
  {
    const [mx, mz] = toWorld(0, -13.1);
    const master = buildSongFigure({ role: 'scholar', scale: 1.10, seed: 1351 });
    master.position.set(mx, baseG + yM + 0.98, mz);
    master.rotation.y = yaw;
    dynamicGroup.add(master);
    lecturingMaster = master;

    for (let row = 0; row < 4; row++) {
      for (let colIdx = 0; colIdx < 6; colIdx++) {
        const lx = -7.5 + colIdx * 3.0;
        const lz = -10.2 + row * 2.05;
        aBox([1.18, 0.44, 0.56], [lx, yM + 1.18, lz - 0.52], km.cedarWarm);
        aBox([0.48, 0.07, 0.26], [lx, yM + 1.43, lz - 0.52], wm.scrollPaper);
        const [sx, sz] = toWorld(lx, lz);
        const student = buildSongFigure({ role: 'scholar', scale: 0.96, seed: 1360 + row * 9 + colIdx * 3 });
        student.position.set(sx, baseG + yM + 0.98, sz);
        const baseRotY = yaw + Math.PI + (colIdx - 2.5) * 0.05;
        student.rotation.y = baseRotY;
        dynamicGroup.add(student);
        lectureStudents.push({ fig: student, baseRotY, phase: row * 0.9 + colIdx * 0.6 });
      }
    }
  }

  // 2C) 中院东西四斋讲舍：「博約齋」与「修身齋」（lx = ±21.2, lz = 14.5 & -9.5，右起繁体匾额 + 藏书木架）
  for (const sx of [-21.2, 21.2]) {
    const faceSign = -Math.sign(sx);
    const rotFace = faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    for (const [zHall, plaqueMat] of [[14.5, sx < 0 ? wm.plaqueBoyue : wm.plaqueXiushen], [-9.5, sx < 0 ? wm.plaqueXiushen : wm.plaqueBoyue]]) {
      aBox([6.6, 0.42, 16.8], [sx, yM + 0.21, zHall], km.ashlarDark);
      aBox([5.8, 3.35, 15.8], [sx, yM + 0.42 + 1.68, zHall], km.whitePlaster);
      for (const wzOff of [-5.0, 0, 5.0]) {
        addMullionedWindowOrDoor(grp, {
          width: 1.85,
          height: wzOff === 0 ? 2.28 : 1.52,
          pos: [sx + faceSign * 2.94, yM + (wzOff === 0 ? 1.56 : 1.88), zHall + wzOff],
          rotY: rotFace,
          isDoor: wzOff === 0,
          bays: 3,
        });
        aBox([0.48, 2.15, 2.2], [sx - faceSign * 1.6, yM + 1.55, zHall + wzOff], km.cypressDark);
        aBox([0.52, 0.22, 1.9], [sx - faceSign * 1.56, yM + 1.85, zHall + wzOff], wm.scrollPaper);
      }
      aBox([1.95, 0.56, 0.12], [sx + faceSign * 3.02, yM + 3.22, zHall], plaqueMat, rotFace);
      const wingRoof = getCurvedXuanshanRoofGeometries(7.6, 17.4, 1.52);
      const wrm = new THREE.Mesh(wingRoof.tileGeom, km.greyTile);
      wrm.position.set(sx, yM + 3.84, zHall);
      grp.add(wrm);
    }
  }

  // 2D) 西路「生徒號舍院」（lx ∈ [-53.5, -28.0]，12 间规整宋制青瓦学子读经号舍 + 八角青石古井 + 翠竹 + 4 名切磋儒生！）
  for (const rowX of [-48.2, -33.2]) {
    const faceSign = rowX < -40 ? 1 : -1;
    const rotFace = faceSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    aBox([6.2, 0.36, 40.8], [rowX, yM + 0.18, 0.0], km.ashlarDark);
    aBox([5.4, 3.05, 39.8], [rowX, yM + 0.36 + 1.52, 0.0], km.whitePlaster);
    for (let c = 0; c < 6; c++) {
      const cellZ = -15.5 + c * 6.2;
      addMullionedWindowOrDoor(grp, {
        width: 1.55, height: 2.05, pos: [rowX + faceSign * 2.74, yM + 1.40, cellZ - 1.1], rotY: rotFace, isDoor: true, bays: 2,
      });
      addMullionedWindowOrDoor(grp, {
        width: 1.65, height: 1.25, pos: [rowX + faceSign * 2.74, yM + 1.72, cellZ + 1.3], rotY: rotFace, isDoor: false, bays: 3,
      });
      // 前廊朱柱
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 3.05, 7), km.vermilion);
      col.position.set(rowX + faceSign * 3.15, yM + 0.36 + 1.52, cellZ + 3.0);
      grp.add(col);
    }
    const dormRoof = getCurvedXuanshanRoofGeometries(7.4, 41.6, 1.42);
    const drm = new THREE.Mesh(dormRoof.tileGeom, km.greyTile);
    drm.position.set(rowX, yM + 3.46, 0.0);
    grp.add(drm);
  }
  // 号舍院心八角青石井栏与论道学子
  const dormScholars = [];
  {
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.92, 0.72, 8), km.bluestone);
    well.position.set(-40.7, yM + 0.36, 1.2);
    grp.add(well);
    for (const [lx, lz, ry, sd] of [[-41.5, 8.5, 0.4, 1401], [-39.6, 9.2, -2.5, 1402], [-42.0, -8.5, 1.2, 1403], [-39.5, -9.0, -1.8, 1404]]) {
      const [wx, wz] = toWorld(lx, lz);
      const sch = buildSongFigure({ role: 'scholar', scale: 0.97, seed: sd });
      sch.position.set(wx, baseG + yM + 0.02, wz);
      sch.rotation.y = ry;
      dynamicGroup.add(sch);
      dormScholars.push({ fig: sch, baseRotY: ry, phase: sd * 0.21 });
    }
  }

  // 2E) 东路「觀德射圃」（宋代儒家六艺「射礼」专苑，lx ∈ [28.0, 53.5]：北设三开间「觀德亭」，南设四座彩绘射侯箭靶与挡箭屏，4 名青衫学子习射！）
  const academyArchers = [];
  const academyArrows = [];
  {
    const gx = 40.8, gz = 18.2;
    aBox([11.6, 0.44, 7.2], [gx, yM + 0.22, gz], km.ashlarDark);
    for (const px of [-4.8, -1.6, 1.6, 4.8]) {
      for (const pz of [-2.8, 2.8]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.35, 8), km.vermilion);
        col.position.set(gx + px, yM + 0.44 + 1.68, gz + pz);
        grp.add(col);
      }
    }
    aBox([11.0, 3.35, 0.30], [gx, yM + 0.44 + 1.68, gz + 2.85], km.whitePlaster);
    aBox([2.15, 0.58, 0.14], [gx, yM + 3.35, gz - 2.92], wm.plaqueGuande, Math.PI);
    const gdRoof = getCurvedXieshanRoofGeometries(13.4, 8.8, 1.88);
    const gdrt = new THREE.Mesh(gdRoof.tileGeom, km.greyTile);
    gdrt.position.set(gx, yM + 3.84, gz);
    grp.add(gdrt);

    // 射圃细沙箭道 + 南端挡箭土屏与 4 面五彩儒礼射侯靶（lz = -19.5）
    aBox([14.2, 0.05, 31.5], [gx, yM + 0.02, -1.8], wm.paradeSand);
    aBox([15.2, 2.35, 1.8], [gx, yM + 1.18, -22.2], km.ashlarDark);
    for (let tIdx = 0; tIdx < 4; tIdx++) {
      const tx0 = gx - 4.8 + tIdx * 3.2;
      const tz0 = -19.6;
      for (const sx of [-0.62, 0.62]) {
        aBox([0.10, 1.85, 0.10], [tx0 + sx, yM + 0.92, tz0], km.cedarWarm);
      }
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.10, 16), wm.archeryTarget);
      disc.rotation.x = Math.PI * 0.5;
      disc.position.set(tx0, yM + 1.25, tz0 + 0.08);
      grp.add(disc);

      // 观德亭前挽弓习礼青衫学子（朝向南面射侯，world +Z 方向）
      const [ax, az] = toWorld(tx0, gz - 4.2);
      const [tarX, tarZ] = toWorld(tx0, tz0);
      const archer = buildSongFigure({ role: 'scholar', scale: 0.98, seed: 1420 + tIdx * 5 });
      archer.position.set(ax, baseG + yM + 0.02, az);
      archer.rotation.y = 0;
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.020, 6, 12, Math.PI * 0.85), km.cypressDark);
      bow.position.set(0.18, 1.22, 0.28);
      bow.rotation.y = Math.PI * 0.5;
      archer.add(bow);
      dynamicGroup.add(archer);
      academyArchers.push({ fig: archer, bow, phase: tIdx * 0.82 });

      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.92, 5), km.cedarWarm);
      shaft.rotation.x = Math.PI * 0.5;
      arrow.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.12, 5), wm.steelBlade);
      tip.rotation.x = Math.PI * 0.5;
      tip.position.z = 0.50;
      arrow.add(tip);
      arrow.position.set(ax, baseG + yM + 1.24, az + 0.5);
      dynamicGroup.add(arrow);
      academyArrows.push({
        mesh: arrow,
        startX: ax,
        startY: baseG + yM + 1.24,
        startZ: az + 0.5,
        endX: tarX,
        endY: baseG + yM + 1.25,
        endZ: tarZ - 0.12,
        phase: tIdx * 0.82,
      });
    }
  }

  // =========================================================================
  // 第三重台地（后山藏书园林高台，lz ∈ [-68, -28]，yU）：三层尊经高阁 + 六角御书碑亭 + 洗墨池与松风琴台！
  // =========================================================================
  for (const sx of [-31.0, 31.0]) {
    aBox([44.0, 2.65, 0.38], [sx, yU + 1.32, -28.0], km.whitePlaster);
    aBox([44.4, 0.18, 0.56], [sx, yU + 2.74, -28.0], km.greyTile);
  }
  buildSongSteppedApproach(grp, { x: 0, zStart: -28.2, yStart: yU, zEnd: -23.0, yEnd: yM, width: 6.4, withSpiritWay: true });

  // 3A) 后山主楼：三层飞檐平座秘色琉璃顶「尊經閣」（lz = -48.5，22.0m × 13.2m 崇台巨阁，右起繁体「尊經閣」金匾）
  aBox([22.0, 1.15, 13.2], [0, yU + 0.58, -48.5], km.ashlarDark);
  buildSongSteppedApproach(grp, { x: 0, zStart: -41.9, yStart: yU + 1.15, zEnd: -39.2, yEnd: yU, width: 4.8, withSpiritWay: false });
  {
    let curY = yU + 1.15;
    for (let tier = 0; tier < 3; tier++) {
      const shrink = Math.pow(0.84, tier);
      const tw = 19.2 * shrink, td = 10.8 * shrink, th = tier === 0 ? 3.85 : 3.05 * shrink;
      if (tier > 0) {
        aBox([tw + 2.0, 0.24, td + 2.0], [0, curY + 0.12, -48.5], km.cedarWarm);
        for (const sz of [-1, 1]) {
          aBox([tw + 1.9, 0.58, 0.12], [0, curY + 0.50, -48.5 + sz * (td * 0.5 + 0.90)], km.vermilion);
        }
        for (const sx of [-1, 1]) {
          aBox([0.12, 0.58, td + 1.9], [sx * (tw * 0.5 + 0.90), curY + 0.50, -48.5], km.vermilion);
        }
        curY += 0.24;
      }
      aBox([tw - 0.6, th, td - 0.6], [0, curY + th * 0.5, -48.5], tier === 0 ? km.whitePlaster : km.cedarWarm);
      // 阁内透见万卷经史书架
      for (const rx of [-3.2 * shrink, 3.2 * shrink]) {
        aBox([1.8 * shrink, th * 0.72, 0.48], [rx, curY + th * 0.42, -48.5 + td * 0.5 - 0.58], km.cypressDark);
        aBox([1.5 * shrink, 0.18, 0.52], [rx, curY + th * 0.56, -48.5 + td * 0.5 - 0.56], wm.scrollPaper);
      }
      for (const wxOff of [-4.2 * shrink, 0, 4.2 * shrink]) {
        addMullionedWindowOrDoor(grp, {
          width: 2.35 * shrink,
          height: th * (wxOff === 0 && tier === 0 ? 0.74 : 0.58),
          pos: [wxOff, curY + th * 0.42, -48.5 + td * 0.5 - 0.26],
          isDoor: tier === 0 && wxOff === 0,
          bays: 4,
        });
      }
      if (tier === 1) {
        aBox([2.45, 0.64, 0.14], [0, curY + th - 0.28, -48.5 + td * 0.5 - 0.16], wm.plaqueZunjing);
      }
      addDougongBracketRow(grp, { x: 0, z: -48.5, width: tw, depth: td, y: curY + th + 0.06, countX: 7, countZ: 4, scale: 0.90 * shrink });
      const lr = getCurvedXieshanRoofGeometries(tw + 3.2 * shrink, td + 2.8 * shrink, (tier === 2 ? 2.45 : 1.55) * shrink);
      const lrt = new THREE.Mesh(lr.tileGeom, tier === 2 ? km.glazedCeladon : km.greyTile);
      lrt.position.set(0, curY + th + 0.22, -48.5);
      grp.add(lrt);
      const lrtr = new THREE.Mesh(lr.trimGeom, km.cypressDark);
      lrtr.position.set(0, curY + th + 0.22, -48.5);
      grp.add(lrtr);
      curY += th + 1.02 * shrink;
    }
  }

  // 3B) 后苑西区：六角秘色瓷瓦「御書碑亭」（lx = -26.5, lz = -46.5）+ 赑屃驮御碑 + 奇石苍松
  {
    const stelePav = new THREE.Group();
    stelePav.position.set(-26.5, yU + 0.04, -46.5);
    grp.add(stelePav);
    const spBase = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.9, 0.56, 6), km.marbleWarm);
    spBase.position.y = 0.28;
    stelePav.add(spBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.05, 7), km.vermilion);
      col.position.set(Math.cos(ca) * 2.95, 0.56 + 1.52, Math.sin(ca) * 2.95);
      stelePav.add(col);
    }
    const bixi = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.98, 0.58, 8), km.ashlarDark);
    bixi.scale.set(1.0, 0.72, 1.38);
    bixi.position.y = 0.76;
    stelePav.add(bixi);
    const stele = new THREE.Mesh(new THREE.BoxGeometry(1.08, 2.35, 0.26), km.marbleLight);
    stele.position.y = 2.08;
    stelePav.add(stele);
    const spRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.75, rise: 1.92, cornerLift: 0.32, radialSegs: 6 });
    const sprm = new THREE.Mesh(spRoof, km.glazedCeladon);
    sprm.position.y = 3.62;
    stelePav.add(sprm);
    addCraggyCliffBoulders(grp, -36.5, yU + 0.35, -52.5, { count: 5, spreadX: 2.6, spreadZ: 2.2, scale: 1.45, seed: 1377 });
  }

  // 3C) 后苑东区：方塘「洗墨池」+ 平桥 + 六角「松風琴臺」（lx = 26.5, lz = -46.5）
  {
    aBox([11.6, 0.44, 8.8], [24.5, yU + 0.22, -41.5], km.ashlarDark);
    aBox([10.6, 0.12, 7.8], [24.5, yU + 0.40, -41.5], pondWaterMat);
    aBox([2.2, 0.22, 8.6], [24.5, yU + 0.50, -41.5], km.marbleLight);

    const qinPav = new THREE.Group();
    qinPav.position.set(34.5, yU + 0.04, -52.5);
    grp.add(qinPav);
    const qpBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.48, 6), km.ashlarDark);
    qpBase.position.y = 0.24;
    qinPav.add(qpBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.85, 7), km.cypressDark);
      col.position.set(Math.cos(ca) * 2.65, 0.48 + 1.42, Math.sin(ca) * 2.65);
      qinPav.add(col);
    }
    const qpPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 0.10), wm.plaqueSongfeng);
    qpPlaque.position.set(0, 3.02, 2.62);
    qinPav.add(qpPlaque);
    const qpRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.35, rise: 1.75, cornerLift: 0.28, radialSegs: 6 });
    const qprm = new THREE.Mesh(qpRoof, km.greyTile);
    qprm.position.y = 3.36;
    qinPav.add(qprm);
  }

  // 书院四周苍松翠竹环抱（远离围墙外侧以衬托名山讲学气象）
  for (const [bx, bz, bSeed] of [
    [cx - 58, cz - 42, 1381],
    [cx + 58, cz - 40, 1383],
    [cx - 58, cz + 18, 1385],
    [cx + 58, cz + 16, 1387],
    [cx - 56, cz + 58, 1389],
    [cx + 56, cz + 58, 1391],
  ]) {
    addSongBambooClump(staticGroup, bx, bz, bSeed, mats, groundAt, 1.15);
  }
  if (builders?.pine) {
    for (const [px, pz, sc] of [
      [cx - 62, cz - 12, 1.38],
      [cx + 62, cz - 10, 1.35],
      [cx - 58, cz + 42, 1.45],
      [cx + 58, cz + 42, 1.42],
      [cx - 32, cz + 74, 1.50],
      [cx + 32, cz + 74, 1.48],
    ]) {
      const py = groundAt(px, pz);
      if (py > 3.0) builders.pine(staticGroup, px, py - 0.1, pz, sc, mats);
    }
  }

  // 北牌坊外蜿蜒青石讲学大道向西平顺衔接官道网
  if (builders?.ribbon) {
    const academyRoad = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1320, 0, 878),
      new THREE.Vector3(1288, 0, 886),
      new THREE.Vector3(1242, 0, 918),
      new THREE.Vector3(1192, 0, 962),
      new THREE.Vector3(1142, 0, 998),
    ]);
    const rPts = [];
    for (let s = 0; s <= 28; s++) {
      const p = academyRoad.getPoint(s / 28);
      const rg = groundAt(p.x, p.z);
      if (rg < 1.2) break;
      rPts.push([p.x, rg + 0.08, p.z]);
      groundAt.addPavedZone?.(p.x - 2.4, p.x + 2.4, p.z - 2.4, p.z + 2.4);
    }
    if (rPts.length >= 4) {
      builders.ribbon(staticGroup, rPts, 3.2, mats.flagstoneRoad ?? wallKitMats.jiangnanBluestonePave);
    }
  }

  // 精细化书院围墙与殿阁碰撞体（敞开北牌坊大门、仪门与礼门义路，允许玩家步入三进院落且严防穿墙穿殿！）
  const pushAcademyLocalCol = (lx, lz, w, d, minY, maxY) => {
    const [wx, wz] = toWorld(lx, lz);
    colliders.push({
      type: 'box',
      min: [wx - w * 0.5, baseG + minY, wz - d * 0.5],
      max: [wx + w * 0.5, baseG + maxY, wz + d * 0.5],
    });
  };
  for (const sx of [-30.6, 30.6]) pushAcademyLocalCol(sx, 67.5, 45.8, 0.9, yL - 1.5, yL + 3.5);
  for (const sx of [-53.8, 53.8]) pushAcademyLocalCol(sx, 0, 0.9, 136.0, yL - 2.0, yU + 3.8);
  pushAcademyLocalCol(0, -67.6, 108.0, 0.9, yU - 1.5, yU + 3.8);
  // 大成殿、明伦堂背墙与两侧斋舍、西路生徒号舍、东路观德亭背墙及后山尊经阁
  pushAcademyLocalCol(0, 14.5, 17.8, 9.4, yM + 0.78, yM + 7.2);
  pushAcademyLocalCol(0, -15.2, 23.0, 0.9, yM + 0.96, yM + 11.2);
  for (const sx of [-11.3, 11.3]) pushAcademyLocalCol(sx, -9.5, 0.9, 11.8, yM + 0.96, yM + 11.2);
  for (const sx of [-21.2, 21.2]) {
    for (const zHall of [14.5, -9.5]) pushAcademyLocalCol(sx, zHall, 6.2, 16.0, yM, yM + 5.2);
  }
  for (const rowX of [-48.2, -33.2]) pushAcademyLocalCol(rowX, 0.0, 5.8, 40.0, yM, yM + 4.8);
  pushAcademyLocalCol(40.8, 21.0, 11.2, 0.8, yM, yM + 5.2);
  pushAcademyLocalCol(0, -48.5, 19.6, 11.2, yU + 1.15, yU + 15.8);

  return {
    x: cx,
    y: baseG,
    z: cz,
    width: 108,
    depth: 136,
    update(_dt, t) {
      if (lecturingMaster) {
        lecturingMaster.rotation.y = yaw + Math.sin(t * 1.45) * 0.22;
        lecturingMaster.rotation.x = Math.sin(t * 2.6) * 0.04;
      }
      for (let i = 0; i < lectureStudents.length; i++) {
        const st = lectureStudents[i];
        st.fig.rotation.x = Math.sin(t * 2.1 + st.phase) * 0.06;
        st.fig.rotation.y = st.baseRotY + Math.sin(t * 1.1 + st.phase) * 0.08;
      }
      for (const s of frontScholars) {
        s.fig.rotation.y = s.baseRotY + Math.sin(t * 1.3 + s.phase) * 0.18;
        s.fig.rotation.z = Math.sin(t * 1.9 + s.phase) * 0.03;
      }
      for (const s of dormScholars) {
        s.fig.rotation.y = s.baseRotY + Math.sin(t * 1.4 + s.phase) * 0.20;
        s.fig.rotation.x = Math.sin(t * 2.2 + s.phase) * 0.04;
      }
      for (let i = 0; i < academyArchers.length; i++) {
        const ar = academyArchers[i];
        const cyc = (t * 0.58 + ar.phase) % 1;
        const draw = cyc < 0.52 ? (cyc / 0.52) : Math.max(0, 1 - (cyc - 0.52) * 5.0);
        ar.fig.rotation.y = -0.10 * draw;
        ar.bow.position.z = 0.28 + draw * 0.07;
      }
      for (let i = 0; i < academyArrows.length; i++) {
        const aw = academyArrows[i];
        const cyc = (t * 0.58 + aw.phase) % 1;
        if (cyc < 0.52) {
          aw.mesh.position.set(aw.startX, aw.startY, aw.startZ);
          aw.mesh.rotation.x = -0.04;
        } else {
          const u = Math.min(1, (cyc - 0.52) / 0.34);
          aw.mesh.position.x = aw.startX + (aw.endX - aw.startX) * u;
          aw.mesh.position.z = aw.startZ + (aw.endZ - aw.startZ) * u;
          aw.mesh.position.y = aw.startY + (aw.endY - aw.startY) * u + Math.sin(u * Math.PI) * 1.15;
          aw.mesh.rotation.x = -Math.cos(u * Math.PI) * 0.10;
        }
      }
    },
  };
}

// ============================================================================
// 10. 海丝航标奇观 · 「望海航标石塔与海石渔村晒网澳」（泉州六胜塔规制五层八角仿木花岗岩石塔 + 右起「望海塔」石额 + 4 座滨海石砌渔家小院晒鱼鲞架 + 晒网场 + 入海长栈渔埠）
// ============================================================================
export function buildHaimenBeaconAndFishingCove({
  staticGroup,
  dynamicGroup,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders,
  wm,
  km,
}) {
  const tx = 7932, tz = 844;
  const wallKitMats = getSongCityWallMaterials();
  const wfMats = getWaterfrontPropMaterials(mats);
  let maxTowerG = -Infinity;
  for (const ox of [-10, -5, 0, 5, 10]) {
    for (const oz of [-10, -5, 0, 5, 10]) {
      maxTowerG = Math.max(maxTowerG, groundAt(tx + ox, tz + oz));
    }
  }
  const towerGround = Math.max(4.5, maxTowerG + 0.35);
  groundAt.addPavedZone?.(tx - 15, tx + 15, tz - 15, tz + 15);
  groundAt.collisionGuard?.registerObstacle({ x: tx, z: tz, width: 22, depth: 22, yaw: 0, kind: 'haimen-lighthouse' });

  const towerGrp = new THREE.Group();
  towerGrp.name = 'haimen-stone-beacon-pagoda';
  towerGrp.position.set(tx, towerGround, tz);
  staticGroup.add(towerGrp);

  // 1) 海岬盘石护崖深基座 + 双层八角花岗岩须弥台基与寻杖石栏
  let minCliffG = towerGround;
  for (const ox of [-9, 0, 9]) {
    for (const oz of [-9, 0, 9]) {
      minCliffG = Math.min(minCliffG, groundAt(tx + ox, tz + oz));
    }
  }
  const cliffDrop = clamp(towerGround - minCliffG + 2.6, 2.4, 14.0);
  addBatteredBrickBlock(towerGrp, [17.6, cliffDrop, 17.6], [0, -cliffDrop * 0.5 + 0.1, 0], wallKitMats.northAshlarBrick, { batterRatio: 0.84, uvTileMeters: 2.15 });
  addCraggyCliffBoulders(towerGrp, -8.5, -Math.min(cliffDrop * 0.55, 3.6), 7.8, { count: 6, spreadX: 3.4, spreadZ: 2.8, scale: 2.15, seed: 7931 });
  addCraggyCliffBoulders(towerGrp, 8.2, -Math.min(cliffDrop * 0.55, 3.6), -7.5, { count: 5, spreadX: 3.0, spreadZ: 2.8, scale: 2.05, seed: 7937 });

  const sumeru1 = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.9, 1.35, 8), wallKitMats.northAshlarBrick);
  sumeru1.position.y = 0.68;
  sumeru1.rotation.y = Math.PI / 8;
  sumeru1.castShadow = true;
  sumeru1.receiveShadow = true;
  towerGrp.add(sumeru1);

  const sumeruCap = new THREE.Mesh(new THREE.CylinderGeometry(7.45, 7.45, 0.24, 8), km.marbleWarm);
  sumeruCap.position.y = 1.44;
  sumeruCap.rotation.y = Math.PI / 8;
  towerGrp.add(sumeruCap);

  // 八角须弥座寻杖石栏杆与西向（朝向海澳与水道）「望海塔」右起繁体石额
  for (let side = 0; side < 8; side++) {
    const a0 = (side / 8) * TAU + Math.PI / 8;
    const a1 = ((side + 1) / 8) * TAU + Math.PI / 8;
    const p0x = Math.cos(a0) * 6.85, p0z = Math.sin(a0) * 6.85;
    const p1x = Math.cos(a1) * 6.85, p1z = Math.sin(a1) * 6.85;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.88, 0.24), km.marbleLight);
    post.position.set(p0x, 1.56 + 0.44, p0z);
    towerGrp.add(post);
    if (side !== 4) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, Math.hypot(p1x - p0x, p1z - p0z) - 0.16), km.bluestone);
      rail.position.set((p0x + p1x) * 0.5, 1.56 + 0.36, (p0z + p1z) * 0.5);
      rail.rotation.y = Math.atan2(p1x - p0x, p1z - p0z);
      towerGrp.add(rail);
    }
  }
  buildSongSteppedApproach(towerGrp, {
    x: 0,
    z: 0,
    rotY: Math.PI * 0.5,
    zStart: -6.85,
    yStart: 1.56,
    zEnd: -8.85,
    yEnd: 0.12,
    width: 3.2,
    withSpiritWay: false,
  });

  // 2) 五层八角仿木构花岗岩石塔塔身（逐层收分、八角石倚柱、四面壶门券龛、叠涩石斗拱腰檐与平座勾栏，总高 ~22.6m）
  let curY = 1.56;
  for (let tier = 0; tier < 5; tier++) {
    const rBody = 4.65 * Math.pow(0.84, tier);
    const tierH = 3.25 * Math.pow(0.90, tier);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 0.95, rBody, tierH, 8), wallKitMats.northAshlarBrick);
    shaft.position.y = curY + tierH * 0.5;
    shaft.rotation.y = Math.PI / 8;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    towerGrp.add(shaft);

    for (let c = 0; c < 8; c++) {
      const ca = (c / 8) * TAU + Math.PI / 8;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, tierH, 6), km.ashlarDark);
      pil.position.set(Math.cos(ca) * (rBody * 0.94), curY + tierH * 0.5, Math.sin(ca) * (rBody * 0.94));
      towerGrp.add(pil);
    }
    for (let d = 0; d < 4; d++) {
      const da = (d / 4) * TAU;
      const faceDist = rBody * Math.cos(Math.PI / 8) * 0.98;
      const niche = new THREE.Mesh(new THREE.BoxGeometry(0.14, tierH * 0.56, rBody * 0.36), wallKitMats.loopholeRecess);
      niche.position.set(Math.cos(da) * faceDist, curY + tierH * 0.44, Math.sin(da) * faceDist);
      niche.rotation.y = -da;
      towerGrp.add(niche);
    }
    if (tier === 0) {
      // 修正为 BoxGeometry(width, height, depth) + rotation.y = -PI/2，使 +Z 正面朝西面向渔澳且严格右起「望海塔」！
      const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.66, 0.16), wm.plaqueWanghai);
      plaque.position.set(-rBody * 0.97, curY + tierH * 0.76, 0);
      plaque.rotation.y = -Math.PI * 0.5;
      towerGrp.add(plaque);
    }

    const corbel = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 1.12, rBody * 0.96, 0.34, 8), km.ashlarDark);
    corbel.position.y = curY + tierH + 0.14;
    corbel.rotation.y = Math.PI / 8;
    towerGrp.add(corbel);

    const eaveRoof = createOctagonalCurvedRoofGeometry({
      innerR: tier === 4 ? 0.22 : rBody * 0.72,
      outerR: rBody * 1.52,
      rise: tier === 4 ? 1.55 : 0.92,
      cornerLift: 0.24,
      radialSegs: 5,
    });
    const erm = new THREE.Mesh(eaveRoof, tier === 4 ? km.glazedCeladon : km.bluestone);
    erm.position.y = curY + tierH + 0.28;
    erm.castShadow = true;
    towerGrp.add(erm);

    curY += tierH + 0.56;
    if (tier < 4) {
      const balRing = new THREE.Mesh(new THREE.CylinderGeometry(rBody * 0.92, rBody * 0.92, 0.42, 8, 1, true), km.marbleWarm);
      balRing.position.y = curY + 0.20;
      balRing.rotation.y = Math.PI / 8;
      towerGrp.add(balRing);
    }
  }

  // 3) 塔刹顶「镇海长明赤焰航标大铜盆」与迎风海烟星火
  const brazierY = curY + 1.05;
  const tripodBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 0.62, 0.72, 10), wm.ironDark);
  tripodBowl.position.y = brazierY;
  towerGrp.add(tripodBowl);
  const flameGroup = new THREE.Group();
  flameGroup.position.set(tx, towerGround + brazierY + 0.42, tz);
  dynamicGroup.add(flameGroup);
  for (let f = 0; f < 5; f++) {
    const fa = (f / 5) * TAU;
    const tongue = new THREE.Mesh(new THREE.ConeGeometry(f === 0 ? 0.56 : 0.34, f === 0 ? 1.65 : 1.18, 6), wm.beaconFlame);
    tongue.position.set(f === 0 ? 0 : Math.cos(fa) * 0.32, (f === 0 ? 0.68 : 0.48), f === 0 ? 0 : Math.sin(fa) * 0.32);
    tongue.rotation.z = f === 0 ? 0 : Math.cos(fa) * -0.18;
    flameGroup.add(tongue);
  }
  // 烽火台柔边体积狼烟（WebGPU 原生 FBM 羽化烟柱，彻底告别硬边白球！）
  const BEACON_PUFFS = 14;
  const beaconSmokeBuilt = createVolumetricSmokePlumeSprite(BEACON_PUFFS, { name: 'haimen-beacon-volumetric-smoke' });
  const beaconSmokeAttrs = beaconSmokeBuilt.attributes;
  const beaconSmokeUniforms = beaconSmokeBuilt.material.uniforms;
  const bSmokeCol = new THREE.Color(0xd5dad4);
  for (let p = 0; p < BEACON_PUFFS; p++) {
    beaconSmokeAttrs.aSeed.setX(p, p * 2.37 + 0.7);
    beaconSmokeAttrs.aColor.setXYZ(p, bSmokeCol.r, bSmokeCol.g, bSmokeCol.b);
    beaconSmokeAttrs.aOpacity.setX(p, 0);
    beaconSmokeAttrs.aSize.setX(p, 1.0);
  }
  beaconSmokeAttrs.aSeed.needsUpdate = true;
  beaconSmokeAttrs.aColor.needsUpdate = true;
  dynamicGroup.add(beaconSmokeBuilt.sprite);
  const beaconOriginY = towerGround + brazierY + 1.35;

  // 塔侧石砌「守塔司灯石庐」与凭栏眺海司灯官
  const lodge = new THREE.Group();
  lodge.position.set(6.2, 0.14, -9.8);
  towerGrp.add(lodge);
  const lodgeWall = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.65, 4.4), wallKitMats.northAshlarBrick);
  lodgeWall.position.y = 1.32;
  lodgeWall.castShadow = true;
  lodge.add(lodgeWall);
  addMullionedWindowOrDoor(lodge, { width: 1.35, height: 1.95, pos: [0, 1.05, 2.24], isDoor: true, bays: 2 });
  const lodgeRoof = getCurvedXuanshanRoofGeometries(6.6, 5.4, 1.18);
  const lrm = new THREE.Mesh(lodgeRoof.tileGeom, km.greyTile);
  lrm.position.y = 2.72;
  lodge.add(lrm);
  colliders.push({
    type: 'box',
    min: [tx + 6.2 - 3.1, towerGround - 0.5, tz - 9.8 - 2.5],
    max: [tx + 6.2 + 3.1, towerGround + 4.2, tz - 9.8 + 2.5],
  });

  const keeper = buildSongFigure({ role: 'official', scale: 1.02, seed: 7949 });
  keeper.position.set(tx - 6.0, towerGround + 1.58, tz + 1.2);
  keeper.rotation.y = -Math.PI * 0.62;
  dynamicGroup.add(keeper);

  // 4) 海岬北坡盘石阶道（(7923, 838) -> (7886, 786) 连续直达入海木栈渔埠石阶口，不留断头路！）
  if (builders?.ribbon) {
    const cliffPts = [
      [7923, 838], [7915, 828], [7907, 818], [7900, 808], [7892, 797], [7886, 786.5],
    ].map(([px, pz]) => {
      groundAt.addPavedZone?.(px - 2.2, px + 2.2, pz - 2.2, pz + 2.2);
      return [px, Math.max(0.85, groundAt(px, pz)) + 0.08, pz];
    });
    builders.ribbon(staticGroup, cliffPts, 2.45, mats.flagstoneRoad ?? wallKitMats.jiangnanBluestonePave);
  }

  // 5) 岬下滨海渔家聚落与晒网渔澳（4 座闽浙沿海防风乱石矮垣瓦屋渔舍 + 晒鱼鲞海带竹架 + 六排高竹渔网场 + 入海长栈渔埠）
  const coveGrp = new THREE.Group();
  coveGrp.name = 'haimen-fishing-net-cove';
  staticGroup.add(coveGrp);

  // 4 座依山面海「海石瓦屋渔家小院」（每户独立按基底最高点定台基，绝不埋入山坡，并设 3D 防穿模碰撞体！）
  const cottageSpecs = [
    [7916, 807, Math.PI + 0.22, 8.6, 5.6, 7971],
    [7901, 813, Math.PI + 0.08, 7.8, 5.2, 7972],
    [7873, 806, Math.PI - 0.16, 8.4, 5.4, 7973],
    [7860, 799, Math.PI - 0.32, 7.6, 5.0, 7974],
  ];
  cottageSpecs.forEach(([cx0, cz0, cyaw, cw, cd, cSeed], cIdx) => {
    let minCotG = Infinity, maxCotG = -Infinity;
    for (const ox of [-cw * 0.6, 0, cw * 0.6]) {
      for (const oz of [-cd * 0.6, 0, cd * 0.6]) {
        const g = groundAt(cx0 + ox, cz0 + oz);
        if (g < minCotG) minCotG = g;
        if (g > maxCotG) maxCotG = g;
      }
    }
    const cg = groundAt(cx0, cz0);
    if (cg < 0.95) return;
    const cotY = maxCotG + 0.24;
    const plinthH = Math.max(2.6, (cotY - minCotG) + 1.8);
    groundAt.addPavedZone?.(cx0 - 7, cx0 + 7, cz0 - 6, cz0 + 6);
    const cot = new THREE.Group();
    cot.position.set(cx0, cotY, cz0);
    cot.rotation.y = cyaw;
    coveGrp.add(cot);
    const ac = Math.abs(Math.cos(cyaw)), as = Math.abs(Math.sin(cyaw));
    const hwCot = (cw * ac + cd * as) * 0.5 + 0.4;
    const hdCot = (cw * as + cd * ac) * 0.5 + 0.4;
    colliders.push({
      type: 'box',
      min: [cx0 - hwCot, minCotG - 0.6, cz0 - hdCot],
      max: [cx0 + hwCot, cotY + 4.3, cz0 + hdCot],
    });

    // 深扎坡地的海石防潮台基 + 前院防海风乱石矮墙
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(cw + 3.2, plinthH, cd + 4.8), wallKitMats.northAshlarBrick);
    basePlinth.position.set(0, -plinthH * 0.5 + 0.04, 1.2);
    basePlinth.receiveShadow = true;
    cot.add(basePlinth);

    for (const sx of [-(cw * 0.5 + 1.3), cw * 0.5 + 1.3]) {
      const yw = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.15, 3.8), km.ashlarDark);
      yw.position.set(sx, 0.58, cd * 0.5 + 1.6);
      cot.add(yw);
    }
    for (const side of [-1, 1]) {
      const fyw = new THREE.Mesh(new THREE.BoxGeometry((cw + 2.6 - 2.2) * 0.5, 1.12, 0.36), km.ashlarDark);
      fyw.position.set(side * (1.1 + (cw + 0.4) * 0.25), 0.56, cd * 0.5 + 3.45);
      cot.add(fyw);
      const gateLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.96), km.cedarWarm);
      gateLeaf.position.set(side * 1.02, 0.56, cd * 0.5 + 3.02);
      gateLeaf.rotation.y = side * 0.32;
      cot.add(gateLeaf);
    }
    // 海石砌筑厚墙抗台风正屋 + 压风石青瓦悬山顶
    const body = new THREE.Mesh(new THREE.BoxGeometry(cw, 2.75, cd), wallKitMats.northAshlarBrick);
    body.position.y = 1.38;
    body.castShadow = true;
    body.receiveShadow = true;
    cot.add(body);
    addMullionedWindowOrDoor(cot, { width: 1.55, height: 2.05, pos: [0, 1.06, cd * 0.5 + 0.04], isDoor: true, bays: 2 });
    for (const wxOff of [-cw * 0.30, cw * 0.30]) {
      addMullionedWindowOrDoor(cot, { width: 1.25, height: 1.08, pos: [wxOff, 1.48, cd * 0.5 + 0.04], isDoor: false, bays: 2 });
    }
    const cRoof = getCurvedXuanshanRoofGeometries(cw + 1.3, cd + 1.3, 1.22);
    const crm = new THREE.Mesh(cRoof.tileGeom, km.greyTile);
    crm.position.y = 2.82;
    crm.castShadow = true;
    cot.add(crm);

    // 院前竹竿晾晒咸鱼鲞与海带排架 + 鱼篓
    const rackX = cIdx % 2 === 0 ? -2.2 : 2.2;
    const rackZ = cd * 0.5 + 2.3;
    for (const rx of [-1.1, 1.1]) {
      const rp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.68, 5), km.cedarWarm);
      rp.position.set(rackX + rx, 0.84, rackZ);
      cot.add(rp);
    }
    const rBar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 5), km.cedarWarm);
    rBar.rotation.z = Math.PI * 0.5;
    rBar.position.set(rackX, 1.58, rackZ);
    cot.add(rBar);
    for (let f = -3; f <= 3; f++) {
      const driedFish = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 4), f % 2 === 0 ? wm.tentCanvas : wm.mossStone);
      driedFish.position.set(rackX + f * 0.28, 1.30, rackZ);
      cot.add(driedFish);
    }
    addWickerFishTrap(cot, -rackX * 0.9, 0.04, cd * 0.5 + 1.4, 0.5, 0, 0.92, mats);

    if (cIdx < 2) {
      const villager = buildSongFigure({ role: cIdx === 0 ? 'lady' : 'fisherman', hat: cIdx === 1, scale: 0.97, seed: cSeed });
      villager.position.set(cx0 + Math.sin(cyaw) * (cd * 0.5 + 1.8), cg + 0.22, cz0 + Math.cos(cyaw) * (cd * 0.5 + 1.8));
      villager.rotation.y = cyaw;
      villager.userData.baseRotY = cyaw;
      dynamicGroup.add(villager);
    }
  });

  const createDrapedNetGeo = (span, dropH, sag = 0.42) => {
    const nx = 10, ny = 5;
    const pos = [], uv = [], idx = [];
    for (let iy = 0; iy <= ny; iy++) {
      const v = iy / ny;
      for (let ix = 0; ix <= nx; ix++) {
        const u = ix / nx;
        const x = (u - 0.5) * span;
        const catenary = Math.sin(u * Math.PI) * sag * (1 - v * 0.35);
        const y = -v * dropH - catenary;
        const z = Math.sin(u * Math.PI) * (0.18 + v * 0.28);
        pos.push(x, y, z);
        uv.push(u, v);
      }
    }
    for (let iy = 0; iy < ny; iy++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iy * (nx + 1) + ix;
        const b = a + 1;
        const c = a + (nx + 1);
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const sharedNetGeo = createDrapedNetGeo(5.4, 2.25, 0.38);

  const netRackSpots = [
    [7896, 787, 0.16],
    [7876, 788, -0.18],
    [7898, 796, 0.28],
    [7875, 796, -0.12],
    [7906, 791, -0.22],
    [7886, 799, 0.08],
  ];
  const netMeshes = [];
  const coveFishers = [];
  netRackSpots.forEach(([nx, nz, nyaw], rIdx) => {
    const ng = groundAt(nx, nz);
    if (ng < 0.55) return;
    groundAt.addPavedZone?.(nx - 3.2, nx + 3.2, nz - 2.0, nz + 2.0);
    const rg = new THREE.Group();
    rg.position.set(nx, ng, nz);
    rg.rotation.y = nyaw;
    coveGrp.add(rg);
    for (const sx of [-2.75, 2.75]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.35, 6), km.cedarWarm);
      pole.position.set(sx, 1.62, 0);
      pole.castShadow = true;
      rg.add(pole);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.65, 5), km.cedarWarm);
      brace.position.set(sx, 0.72, -0.46);
      brace.rotation.x = 0.58;
      rg.add(brace);
    }
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 5.8, 6), km.cedarWarm);
    topBar.rotation.z = Math.PI * 0.5;
    topBar.position.y = 3.12;
    rg.add(topBar);
    const netMesh = new THREE.Mesh(sharedNetGeo, wm.fishnetMeshMat);
    netMesh.position.set(nx, ng + 3.08, nz);
    netMesh.rotation.y = nyaw;
    dynamicGroup.add(netMesh);
    netMeshes.push({ mesh: netMesh, baseRotY: nyaw, phase: rIdx * 0.95 });

    if (rIdx % 2 === 0) {
      addWickerFishTrap(rg, -1.6, 0.02, 0.75, 0.4, 0, 0.95, mats);
      addWickerFishTrap(rg, 1.8, 0.02, -0.65, -0.6, 0, 0.88, mats);
    }
    if (rIdx < 3) {
      const fxPos = nx + 0.6, fzPos = nz - 0.85;
      const fisher = buildSongFigure({ role: 'fisherman', hat: rIdx !== 1, scale: 0.98, seed: 7960 + rIdx * 11 });
      fisher.position.set(fxPos, groundAt(fxPos, fzPos) + 0.02, fzPos);
      fisher.rotation.y = nyaw + Math.PI;
      dynamicGroup.add(fisher);
      coveFishers.push({ fig: fisher, baseRotY: nyaw + Math.PI, phase: rIdx * 1.3 });
    }
  });

  // 渔家翻扣修补木渔舟与修船茅草工棚（立于 (7909, 798)）
  {
    const shedX = 7909, shedZ = 798;
    const sg = groundAt(shedX, shedZ);
    if (sg > 0.9) {
      groundAt.addPavedZone?.(shedX - 5, shedX + 4, shedZ - 4, shedZ + 4);
      const shed = new THREE.Group();
      shed.position.set(shedX, sg, shedZ);
      shed.rotation.y = Math.PI - 0.25;
      coveGrp.add(shed);
      for (const sx of [-2.1, 2.1]) {
        for (const sz of [-1.6, 1.6]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 2.45, 6), km.cedarWarm);
          p.position.set(sx, 1.22, sz);
          shed.add(p);
        }
      }
      const shedRoof = getCurvedXuanshanRoofGeometries(5.2, 4.2, 1.05);
      const srm = new THREE.Mesh(shedRoof.tileGeom, mats.thatch ?? km.cedarWarm);
      srm.position.y = 2.45;
      shed.add(srm);
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.68, 3.8, 7, 1, false, 0, Math.PI), km.cedarWarm);
      hull.rotation.z = Math.PI * 0.5;
      hull.position.set(-4.6, 0.62, 1.2);
      shed.add(hull);
    }
  }

  // 入海长栈木渔埠：自金沙滩岸际 (7886, 783) 向北直伸入真实沧海深水，两侧系泊三艘宋式渔舟！
  const pierX = 7886;
  const pierDeckY = 1.48;
  const shoreG = groundAt(pierX, 785.2);
  buildSongSteppedApproach(coveGrp, {
    x: pierX,
    zStart: 783.2,
    yStart: pierDeckY + 0.08,
    zEnd: 786.6,
    yEnd: shoreG + 0.06,
    width: 3.1,
    withSpiritWay: false,
  });
  let seaEndZ = 754;
  for (let zp = 780; zp >= 746; zp -= 3) {
    if (groundAt(pierX, zp) < -0.24) { seaEndZ = zp - 14; break; }
  }
  for (let zp = 782.0; zp >= seaEndZ; zp -= 3.1) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 3.25), km.cedarWarm);
    deck.position.set(pierX, pierDeckY, zp);
    deck.castShadow = true;
    deck.receiveShadow = true;
    coveGrp.add(deck);
    for (const sx of [-1.36, 1.36]) {
      const h = Math.max(1.8, pierDeckY - groundAt(pierX + sx, zp) + 1.15);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h, 6), wfMats.wetMossTimber);
      pile.position.set(pierX + sx, pierDeckY - h * 0.5, zp);
      coveGrp.add(pile);
      if (Math.round((782.0 - zp) / 3.1) % 3 === 0) {
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.10, 0.52, 6), km.cypressDark);
        bollard.position.set(pierX + sx, pierDeckY + 0.34, zp);
        coveGrp.add(bollard);
      }
    }
  }
  if (builders?.createBoat && boatMaterials) {
    const coveBoatSpots = [
      [pierX - 3.6, seaEndZ + 4.5, Math.PI * 0.52],
      [pierX + 3.7, seaEndZ + 8.5, -Math.PI * 0.46],
      [pierX - 11.5, seaEndZ + 6.0, 0.32],
    ];
    coveBoatSpots.forEach(([bx, bz, byaw], bIdx) => {
      if (groundAt(bx, bz) < -0.20) {
        const fBoat = builders.createBoat(boatMaterials, { canopy: bIdx !== 1, sail: bIdx === 2, action: 'idle' });
        fBoat.position.set(bx, 0.22, bz);
        fBoat.rotation.y = byaw;
        Object.assign(fBoat.userData, { origin: fBoat.position.clone(), phase: 0.7 + bIdx * 1.1, speed: 0 });
        dynamicGroup.add(fBoat);
        boats?.push(fBoat);
      }
    });
  }

  // 仅对望海石塔内核心筒设碰撞体（始于须弥台基之上，开放西侧登塔石阶与八角观海台！）
  colliders.push({ type: 'box', min: [tx - 6.0, towerGround + 1.6, tz - 6.0], max: [tx + 6.0, towerGround + 24.5, tz + 6.0] });
  return {
    x: tx,
    y: towerGround,
    z: tz,
    update(_dt, t) {
      flameGroup.rotation.y = Math.sin(t * 2.8) * 0.12;
      const flicker = 0.94 + Math.sin(t * 9.5) * 0.08 + Math.cos(t * 14.3) * 0.05;
      flameGroup.scale.set(1.0, flicker, 1.0);
      const wind = getGlobalWindState();
      beaconSmokeUniforms.uTime.value = t;
      const wPush = 1.6 + (wind.strength || 0.25) * 6.5;
      for (let i = 0; i < BEACON_PUFFS; i++) {
        const u = (t * 0.22 + i / BEACON_PUFFS) % 1.0;
        const rise = Math.pow(u, 0.88) * 9.5;
        const curl = 0.22 + u * 0.85;
        const px = tx + (wind.dirX || -0.7) * u * u * wPush + Math.sin(t * 1.1 + i * 1.6) * curl;
        const pz = tz + (wind.dirZ || 0.4) * u * u * wPush + Math.cos(t * 0.9 + i * 1.9) * curl;
        const py = beaconOriginY + rise;
        const birth = THREE.MathUtils.smoothstep(u, 0.0, 0.14);
        const fade = 1.0 - THREE.MathUtils.smoothstep(u, 0.36, 1.0);
        beaconSmokeAttrs.position.setXYZ(i, px, py, pz);
        beaconSmokeAttrs.aOpacity.setX(i, 0.44 * birth * fade * fade);
        beaconSmokeAttrs.aSize.setX(i, THREE.MathUtils.lerp(0.95, 3.4, Math.pow(u, 0.78)));
      }
      beaconSmokeAttrs.position.needsUpdate = true;
      beaconSmokeAttrs.aOpacity.needsUpdate = true;
      beaconSmokeAttrs.aSize.needsUpdate = true;
      keeper.rotation.y = -Math.PI * 0.62 + Math.sin(t * 0.75) * 0.36;
      for (const nm of netMeshes) {
        nm.mesh.rotation.x = Math.sin(t * 2.2 + nm.phase) * 0.09;
        nm.mesh.rotation.y = nm.baseRotY + Math.cos(t * 1.7 + nm.phase) * 0.04;
      }
      for (const cf of coveFishers) {
        cf.fig.rotation.y = cf.baseRotY + Math.sin(t * 1.6 + cf.phase) * 0.24;
        cf.fig.rotation.x = Math.sin(t * 2.8 + cf.phase) * 0.06;
      }
    },
  };
}
