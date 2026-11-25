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
// 6. 姑苏「燕子坞 · 参合庄」（天龙八部慕容世家水庄：青石叠涩三岛驳岸 + 扩建参合庄与临水船坞水亭 + 带顶九曲烟雨画廊 + 听香水榭 + 三孔白麻石桥与还施水阁 + 东屿松风茶亭 + 700+万顷荷荡 + 24春燕）
// ============================================================================
export function buildYanziwuCanheManor({
  staticGroup,
  dynamicGroup,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders,
  walkZones,
  wm,
  km,
}) {
  const wfMats = getWaterfrontPropMaterials(mats);
  const wg = getWonderGeometries();
  const wallKitMats = getSongCityWallMaterials();
  const yzGroup = new THREE.Group();
  yzGroup.name = 'yanziwu-canhe-water-manor';
  staticGroup.add(yzGroup);

  // 辅助：沿岛屿水际砌筑江南青石叠涩护岸与压顶条石（根除荒野烂泥滩感，尽显姑苏水庄精致人工石岸！）
  const addIslandStoneRevetment = (cx0, cz0, rx0, rz0, segs, skipAngles = []) => {
    const rawR = [];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * TAU;
      let rShore = 0.88;
      for (let rf = 0.66; rf <= 1.14; rf += 0.03) {
        if (groundAt(cx0 + Math.cos(a) * rx0 * rf, cz0 + Math.sin(a) * rz0 * rf) < 0.36) {
          rShore = rf;
          break;
        }
      }
      rawR.push(rShore);
    }
    const smoothR = rawR.map((v, i) => (rawR[(i - 1 + segs) % segs] + v * 2 + rawR[(i + 1) % segs]) * 0.25);
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * TAU;
      const a1 = ((s + 1) / segs) * TAU;
      const am = (a0 + a1) * 0.5;
      if (skipAngles.some(([sa, ea]) => am >= sa && am <= ea)) continue;
      const r0 = smoothR[s];
      const r1 = smoothR[(s + 1) % segs];
      const x0 = cx0 + Math.cos(a0) * rx0 * r0;
      const z0 = cz0 + Math.sin(a0) * rz0 * r0;
      const x1 = cx0 + Math.cos(a1) * rx0 * r1;
      const z1 = cz0 + Math.sin(a1) * rz0 * r1;
      const xm = (x0 + x1) * 0.5;
      const zm = (z0 + z1) * 0.5;
      const segLen = Math.hypot(x1 - x0, z1 - z0) + 0.44;
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      const topY = 1.48;
      const wallH = topY + 1.25;
      const bund = new THREE.Mesh(new THREE.BoxGeometry(1.05, wallH, segLen), wallKitMats.northAshlarBrick);
      bund.position.set(xm, topY - wallH * 0.5, zm);
      bund.rotation.y = yaw;
      bund.receiveShadow = true;
      yzGroup.add(bund);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.18, segLen + 0.10), km.bluestone);
      cap.position.set(xm, topY + 0.06, zm);
      cap.rotation.y = yaw;
      yzGroup.add(cap);
    }
  };

  // 为主岛 (3640, 1076)、西屿还施水阁岛 (3550, 1106) 与东屿松风茶岛 (3694, 1128) 砌筑青石驳岸
  addIslandStoneRevetment(3640, 1076, 41, 32, 32, [[1.35, 1.78]]);
  addIslandStoneRevetment(3550, 1106, 21, 17, 20, []);
  addIslandStoneRevetment(3694, 1128, 14.5, 12.5, 16, []);

  // 1) 主岛「參合莊」正院 (3640, 1076)：扩建至 36m × 32m 五岳马头墙深宅 + 临水带顶船坞水亭
  const mx = 3640, mz = 1076;
  let maxManorG = -Infinity;
  for (const ox of [-18, -9, 0, 9, 18]) {
    for (const oz of [-16, -8, 0, 8, 16]) {
      maxManorG = Math.max(maxManorG, groundAt(mx + ox, mz + oz));
    }
  }
  const my = Math.max(2.25, maxManorG + 0.24);
  groundAt.addPavedZone?.(mx - 32, mx + 32, mz - 26, mz + 30);
  walkZones.push({ minX: mx - 18.2, maxX: mx + 18.2, minZ: mz - 16.2, maxZ: mz + 16.2, y: my + 0.34 });
  // 參合莊院墙与殿堂 3D 防穿模碰撞体（南门中央 3.0m 敞开可入）
  colliders?.push(
    { type: 'box', min: [mx - 18.3, my - 1.5, mz - 16.2], max: [mx - 17.3, my + 4.8, mz + 16.2] },
    { type: 'box', min: [mx + 17.3, my - 1.5, mz - 16.2], max: [mx + 18.3, my + 4.8, mz + 16.2] },
    { type: 'box', min: [mx - 18.2, my - 1.5, mz - 16.3], max: [mx + 18.2, my + 4.5, mz - 15.3] },
    { type: 'box', min: [mx - 18.2, my - 1.5, mz + 15.2], max: [mx - 1.5, my + 4.5, mz + 16.5] },
    { type: 'box', min: [mx + 1.5, my - 1.5, mz + 15.2], max: [mx + 18.2, my + 4.5, mz + 16.5] },
    { type: 'box', min: [mx - 5.4, my + 3.4, mz + 13.0], max: [mx + 5.4, my + 6.0, mz + 18.6] },
    { type: 'box', min: [mx - 8.6, my, mz - 11.4], max: [mx + 8.6, my + 7.8, mz - 3.0] },
    { type: 'box', min: [mx - 16.4, my, mz - 11.8], max: [mx - 10.8, my + 5.2, mz - 1.8] },
    { type: 'box', min: [mx + 10.8, my, mz - 11.8], max: [mx + 16.4, my + 5.2, mz - 1.8] },
  );
  const manor = new THREE.Group();
  manor.position.set(mx, my, mz);
  yzGroup.add(manor);

  const mBox = (sz, pos, mat, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (ry) m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    manor.add(m);
    return m;
  };

  // 青石大院台基（深埋裙座防悬空）+ 南向临水青石码头大踏步
  mBox([36.4, 2.20, 32.4], [0, -0.78, 0], wallKitMats.northAshlarBrick);
  mBox([36.0, 0.36, 32.0], [0, 0.16, 0], wallKitMats.jiangnanBluestonePave);
  // 四周江南粉墙黛瓦五叠「马头墙」高垣（正面 +Z 中央设广亮乌头大门）
  for (const sx of [-17.8, 17.8]) {
    mBox([0.38, 3.65, 31.6], [sx, 1.82, 0], km.whitePlaster);
    for (let step = 0; step < 5; step++) {
      const szStep = -12.8 + step * 6.4;
      const sh = 4.05 + (2 - Math.abs(step - 2)) * 0.50;
      mBox([0.48, sh, 2.4], [sx, sh * 0.5, szStep], km.whitePlaster);
      mBox([0.64, 0.16, 2.65], [sx, sh + 0.08, szStep], km.greyTile);
    }
  }
  mBox([35.8, 3.7, 0.38], [0, 1.85, -15.8], km.whitePlaster);
  mBox([36.2, 0.18, 0.56], [0, 3.76, -15.8], km.greyTile);
  for (const sx of [-1, 1]) {
    mBox([13.6, 3.45, 0.38], [sx * 11.1, 1.72, 15.8], km.whitePlaster);
    mBox([13.8, 0.16, 0.56], [sx * 11.1, 3.52, 15.8], km.greyTile);
  }
  // 广亮大门楼：中辟 3.0m 真实敞开通透门洞 + 八字内启朱漆大门扇 + 「參合莊」右起繁体金匾
  for (const side of [-1, 1]) {
    mBox([2.9, 3.95, 3.6], [side * 2.95, 1.98, 15.8], km.whitePlaster);
    const leaf = mBox([0.14, 2.85, 1.38], [side * 1.35, 1.50, 15.1], km.vermilion);
    leaf.rotation.y = side * 0.25;
  }
  mBox([3.02, 0.78, 3.6], [0, 3.56, 15.8], km.whitePlaster);
  mBox([2.55, 0.70, 0.14], [0, 3.42, 17.64], wm.plaqueCanhe);
  const gateR = getCurvedXieshanRoofGeometries(10.8, 5.8, 1.72);
  const grm = new THREE.Mesh(gateR.tileGeom, km.greyTile);
  grm.position.set(0, 4.02, 15.8);
  manor.add(grm);
  const grtr = new THREE.Mesh(gateR.trimGeom, km.cypressDark);
  grtr.position.set(0, 4.02, 15.8);
  manor.add(grtr);
  for (const lx of [-2.6, 2.6]) {
    mBox([0.74, 0.58, 0.88], [lx, 0.62, 17.7], km.marbleLight);
    const lionBody = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), km.marbleLight);
    lionBody.scale.set(0.95, 1.15, 1.25);
    lionBody.position.set(lx, 1.08, 17.64);
    manor.add(lionBody);
    const lionHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), km.marbleLight);
    lionHead.position.set(lx, 1.40, 17.76);
    manor.add(lionHead);
  }
  buildSongSteppedApproach(yzGroup, {
    x: mx,
    z: 0,
    zStart: mz + 16.2,
    yStart: my + 0.32,
    zEnd: 1096.6,
    yEnd: 1.95,
    width: 3.8,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: km.marbleLight,
  });

  // 主岛东南水际「江南带顶临水船坞水亭」(3656.5, 1097.0)：六柱歇山黛瓦水坞，内泊慕容家出行乌篷快舟！
  {
    const bhX = 3656.5, bhZ = 1097.0, bhY = 1.82;
    const bhGrp = new THREE.Group();
    bhGrp.position.set(bhX, bhY, bhZ);
    yzGroup.add(bhGrp);
    for (const sx of [-2.65, 2.65]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 8.6), km.cedarWarm);
      walk.position.set(sx, 0, 0);
      bhGrp.add(walk);
      for (const sz of [-3.6, 0, 3.6]) {
        const ph = Math.max(2.6, bhY - groundAt(bhX + sx, bhZ + sz) + 1.2);
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, ph, 8), wfMats.wetMossTimber);
        pile.position.set(sx, -ph * 0.5, sz);
        bhGrp.add(pile);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.85, 8), km.vermilion);
        col.position.set(sx, 1.45, sz);
        bhGrp.add(col);
      }
    }
    const bhBackWalk = new THREE.Mesh(new THREE.BoxGeometry(6.45, 0.22, 1.45), km.cedarWarm);
    bhBackWalk.position.set(0, 0, -3.75);
    bhGrp.add(bhBackWalk);
    const bhRoof = getCurvedXieshanRoofGeometries(7.6, 10.2, 1.75);
    const bhrm = new THREE.Mesh(bhRoof.tileGeom, km.greyTile);
    bhrm.position.y = 2.92;
    bhGrp.add(bhrm);
    const bhrtr = new THREE.Mesh(bhRoof.trimGeom, km.cypressDark);
    bhrtr.position.y = 2.92;
    bhGrp.add(bhrtr);
    if (builders?.createBoat && boatMaterials && groundAt(bhX, bhZ + 1.2) < -0.15) {
      const manorSkiff = builders.createBoat(boatMaterials, { canopy: true, sail: false, action: 'idle' });
      manorSkiff.position.set(bhX, 0.22, bhZ + 1.2);
      manorSkiff.rotation.y = 0.04;
      Object.assign(manorSkiff.userData, { origin: manorSkiff.position.clone(), phase: 0.5, speed: 0 });
      dynamicGroup.add(manorSkiff);
      boats?.push(manorSkiff);
    }
  }

  // 参合庄主岛四周太湖奇石、翠竹与绯红白玉夹叶桃花树点缀
  addCraggyCliffBoulders(yzGroup, mx - 24.5, my - 0.35, mz + 13.5, { count: 6, spreadX: 3.0, spreadZ: 2.6, scale: 1.72, seed: 3601 });
  addCraggyCliffBoulders(yzGroup, mx + 24.5, my - 0.35, mz + 8.5, { count: 5, spreadX: 2.8, spreadZ: 2.4, scale: 1.65, seed: 3609 });
  addSongBambooClump(staticGroup, mx - 21.5, mz - 7.5, 3615, mats, groundAt, 1.08);
  addSongBambooClump(staticGroup, mx + 21.5, mz - 6.5, 3621, mats, groundAt, 1.05);
  addSongBambooClump(staticGroup, mx - 20.5, mz + 14.2, 3627, mats, groundAt, 0.96);

  const yzPeachSpots = [
    [mx - 22.0, mz + 6.5, 1.02, 0.4, wm.peachBlossomDeep],
    [mx - 19.5, mz + 16.2, 0.92, 1.7, wm.peachBlossomSoft],
    [mx + 22.2, mz + 4.8, 1.04, 2.5, wm.peachBlossomSoft],
    [mx + 19.8, mz - 14.5, 0.90, 4.1, wm.peachBlossomPale],
    [mx - 13.5, mz - 18.2, 0.96, 3.2, wm.peachBlossomDeep],
    [mx + 13.5, mz - 18.0, 0.94, 5.0, wm.peachBlossomSoft],
    [3561.5, 1097.5, 0.90, 1.2, wm.peachBlossomSoft],
    [3541.5, 1113.0, 0.88, 3.8, wm.peachBlossomDeep],
    [3688.5, 1122.5, 0.86, 2.1, wm.peachBlossomSoft],
  ];
  for (const [px, pz, psc, pyaw, pMat] of yzPeachSpots) {
    const py = Math.max(1.42, groundAt(px, pz));
    const trk = new THREE.Mesh(wg.peachTrunkGeom, wm.peachBark);
    trk.position.set(px, py, pz);
    trk.rotation.y = pyaw;
    trk.scale.setScalar(psc);
    trk.castShadow = true;
    yzGroup.add(trk);
    const blm = new THREE.Mesh(wg.peachBlossomGeom, pMat);
    blm.position.set(px, py, pz);
    blm.rotation.y = pyaw;
    blm.scale.setScalar(psc);
    yzGroup.add(blm);
  }

  // 参合庄演武前庭：25根高低错落「梅花桩阵」+ 慕容家传十八般兵器架 + 练功木人桩 + 锦衣公子对剑
  for (let px = -2; px <= 2; px++) {
    for (let pz = -2; pz <= 2; pz++) {
      const h = 0.72 + ((Math.abs(px * 3 + pz * 5)) % 4) * 0.22;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h, 8), km.cypressDark);
      post.position.set(-7.8 + px * 1.22, 0.34 + h * 0.5, 7.6 + pz * 1.22);
      post.castShadow = true;
      manor.add(post);
    }
  }
  addWeaponRack(manor, 9.2, 0.34, 6.2, -Math.PI * 0.5, wm, km);
  addWeaponRack(manor, 9.2, 0.34, 10.6, -Math.PI * 0.5, wm, km);
  const dummyTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 1.68, 8), km.cedarWarm);
  dummyTrunk.position.set(6.2, 1.18, 8.4);
  manor.add(dummyTrunk);
  mBox([0.78, 0.07, 0.07], [6.2, 1.50, 8.4], km.cypressDark, 0.35);

  const murong = buildSongFigure({ role: 'scholar', scale: 1.05, seed: 3641 });
  murong.position.set(mx - 1.2, my + 0.34, mz + 7.6);
  murong.rotation.y = 0.65;
  const murongSwordGrp = new THREE.Group();
  murongSwordGrp.position.set(0.28, 1.12, 0.24);
  const sword = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.96), wm.steelBlade);
  sword.position.set(0, 0, 0.36);
  murongSwordGrp.add(sword);
  murong.add(murongSwordGrp);
  dynamicGroup.add(murong);

  const retainer = buildSongFigure({ role: 'soldier', scale: 1.01, seed: 3642 });
  retainer.position.set(mx + 1.2, my + 0.34, mz + 9.2);
  retainer.rotation.y = -2.45;
  const retainerSwordGrp = new THREE.Group();
  retainerSwordGrp.position.set(0.28, 1.12, 0.24);
  const retBlade = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.065, 0.94), wm.steelBlade);
  retBlade.position.set(0, 0, 0.36);
  retainerSwordGrp.add(retBlade);
  retainer.add(retainerSwordGrp);
  dynamicGroup.add(retainer);

  // 二进圆券月洞门隔墙 + 主堂「燕子堂」（重檐歇山飞阁，右起繁体匾）+ 东西抄手厢廊
  addOpenMoonGateWall(manor, {
    width: 35.2, wallH: 2.95, z: 1.6, doorRadius: 1.38,
    wallMat: km.whitePlaster, trimMat: km.ashlarDark, tileMat: km.greyTile,
  });
  mBox([18.4, 0.68, 9.2], [0, 0.64, -7.2], km.marbleLight);
  mBox([16.6, 3.85, 7.8], [0, 0.98 + 1.92, -7.2], km.whitePlaster);
  for (const px of [-7.4, -2.6, 2.6, 7.4]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 3.85, 8), km.vermilion);
    col.position.set(px, 0.98 + 1.92, -3.22);
    manor.add(col);
  }
  addMullionedWindowOrDoor(manor, { width: 3.0, height: 2.72, pos: [0, 2.34, -3.24], isDoor: true, bays: 4 });
  for (const wxOff of [-5.0, 5.0]) {
    addMullionedWindowOrDoor(manor, { width: 2.15, height: 1.62, pos: [wxOff, 2.54, -3.24], isDoor: false, bays: 4 });
  }
  mBox([2.35, 0.64, 0.12], [0, 4.35, -3.12], wm.plaqueYanzi);
  addDougongBracketRow(manor, { x: 0, z: -7.2, width: 16.8, depth: 8.0, y: 4.86, countX: 7, countZ: 5, scale: 0.92 });
  const hallR = getCurvedXieshanRoofGeometries(19.8, 10.8, 2.42);
  const hrm = new THREE.Mesh(hallR.tileGeom, km.greyTile);
  hrm.position.set(0, 5.06, -7.2);
  manor.add(hrm);
  const hrtr = new THREE.Mesh(hallR.trimGeom, km.cypressDark);
  hrtr.position.set(0, 5.06, -7.2);
  manor.add(hrtr);

  for (const sx of [-13.6, 13.6]) {
    mBox([5.2, 3.05, 9.6], [sx, 1.84, -6.8], km.whitePlaster);
    addMullionedWindowOrDoor(manor, {
      width: 1.85, height: 2.15, pos: [sx - Math.sign(sx) * 2.64, 1.42, -6.8],
      rotY: sx > 0 ? -Math.PI * 0.5 : Math.PI * 0.5, isDoor: true, bays: 3,
    });
    const wr = getCurvedXuanshanRoofGeometries(6.4, 10.8, 1.38);
    const wrm = new THREE.Mesh(wr.tileGeom, km.greyTile);
    wrm.position.set(sx, 3.42, -6.8);
    manor.add(wrm);
  }

  // 2) 南岸步入深水荷荡的「带顶九曲烟雨水上画廊 + 折廊憩亭」+ 湖上阿朱「聽香水榭」 (3640, 1142)
  const pavX = 3640, pavZ = 1142;
  const pavDeckY = 1.95;
  const zigNodes = [
    [3640.0, 1096.6],
    [3634.8, 1106.8],
    [3645.2, 1117.2],
    [3635.2, 1127.6],
    [3640.0, 1137.5],
  ];
  for (let i = 0; i < zigNodes.length; i++) {
    const [nx, nz] = zigNodes[i];
    const pileH = Math.max(2.6, pavDeckY - groundAt(nx, nz) + 1.35);
    for (const ox of [-0.95, 0.95]) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, pileH, 8), wfMats.wetMossTimber);
      pile.position.set(nx + ox, pavDeckY - pileH * 0.5, nz);
      yzGroup.add(pile);
    }
  }
  for (let i = 1; i < zigNodes.length; i++) {
    const [ax, az] = zigNodes[i - 1], [bx, bz] = zigNodes[i];
    const midX = (ax + bx) * 0.5, midZ = (az + bz) * 0.5;
    const len = Math.hypot(bx - ax, bz - az) + 0.48;
    const yaw = Math.atan2(bx - ax, bz - az);
    const segGrp = new THREE.Group();
    segGrp.position.set(midX, pavDeckY, midZ);
    segGrp.rotation.y = yaw;
    yzGroup.add(segGrp);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.24, len), km.cedarWarm);
    deck.receiveShadow = true;
    segGrp.add(deck);
    for (const side of [-1.12, 1.12]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, len), km.vermilion);
      rail.position.set(side, 0.38, 0);
      segGrp.add(rail);
      for (const zf of [-0.36, 0, 0.36]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 2.38, 7), km.vermilion);
        col.position.set(side * 0.96, 1.24, zf * len);
        segGrp.add(col);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, len), km.cypressDark);
      beam.position.set(side * 0.96, 2.36, 0);
      segGrp.add(beam);
    }
    const corrRoof = getCurvedXuanshanRoofGeometries(3.25, len + 0.36, 0.88);
    const crm = new THREE.Mesh(corrRoof.tileGeom, km.greyTile);
    crm.position.y = 2.44;
    crm.castShadow = true;
    segGrp.add(crm);
    walkZones.push({ minX: Math.min(ax, bx) - 1.6, maxX: Math.max(ax, bx) + 1.6, minZ: Math.min(az, bz) - 1.6, maxZ: Math.max(az, bz) + 1.6, y: pavDeckY + 0.12 });
  }
  // 九曲画廊中枢四角攒尖「观荷小憩亭」
  {
    const [kx, kz] = zigNodes[2];
    const kPlat = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 4.2), km.cedarWarm);
    kPlat.position.set(kx, pavDeckY + 0.02, kz);
    yzGroup.add(kPlat);
    for (const ox of [-1.72, 1.72]) {
      for (const oz of [-1.72, 1.72]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.75, 8), km.vermilion);
        col.position.set(kx + ox, pavDeckY + 1.40, kz + oz);
        yzGroup.add(col);
      }
    }
    const kRoof = getCurvedXieshanRoofGeometries(5.4, 5.4, 1.52);
    const krt = new THREE.Mesh(kRoof.tileGeom, km.greyTile);
    krt.position.set(kx, pavDeckY + 2.82, kz);
    yzGroup.add(krt);
  }

  // 湖面凌波「聽香水榭」主体（水上青苔木桩承托、北侧宋式直棂花窗、四面美人靠、轻纱罗帷、飞檐九脊顶与「聽香水榭」右起四字金匾）
  walkZones.push({ minX: pavX - 6.8, maxX: pavX + 6.8, minZ: pavZ - 5.8, maxZ: pavZ + 5.8, y: pavDeckY + 0.14 });
  colliders?.push(
    { type: 'box', min: [pavX - 5.8, pavDeckY - 1.5, pavZ - 4.6], max: [pavX + 5.8, pavDeckY + 0.14, pavZ + 4.6] },
    { type: 'box', min: [pavX - 5.8, pavDeckY + 2.8, pavZ - 4.6], max: [pavX + 5.8, pavDeckY + 5.8, pavZ + 4.6] },
  );
  const txPav = new THREE.Group();
  txPav.position.set(pavX, pavDeckY, pavZ);
  yzGroup.add(txPav);

  for (const px of [-4.8, 0, 4.8]) {
    for (const pz of [-3.8, 3.8]) {
      const ph = Math.max(2.8, pavDeckY - groundAt(pavX + px, pavZ + pz) + 1.5);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, ph, 8), wfMats.wetMossTimber);
      pile.position.set(px, -ph * 0.5, pz);
      txPav.add(pile);
    }
  }
  const txDeck = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.28, 9.2), km.cedarWarm);
  txPav.add(txDeck);
  for (const px of [-4.8, -1.65, 1.65, 4.8]) {
    for (const pz of [-3.65, 3.65]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.25, 8), km.vermilion);
      col.position.set(px, 1.64, pz);
      txPav.add(col);
    }
  }
  // 北向迎廊两侧宋式直棂摘锦花窗 + 四周美人靠朱栏 + 垂落粉红轻纱帷幔
  for (const sx of [-3.25, 3.25]) {
    addMullionedWindowOrDoor(txPav, { width: 2.65, height: 1.58, pos: [sx, 1.56, -3.65], rotY: Math.PI, isDoor: false, bays: 4 });
  }
  for (const pz of [-4.45, 4.45]) {
    if (pz > 0) {
      const rFull = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.58, 0.12), km.vermilion);
      rFull.position.set(0, 0.38, pz);
      txPav.add(rFull);
    } else {
      for (const sx of [-3.5, 3.5]) {
        const rHalf = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.58, 0.12), km.vermilion);
        rHalf.position.set(sx, 0.38, pz);
        txPav.add(rHalf);
      }
    }
  }
  for (const sx of [-5.65, 5.65]) {
    const rSide = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.58, 8.8), km.vermilion);
    rSide.position.set(sx, 0.38, 0);
    txPav.add(rSide);
    for (const czDrape of [-2.85, 2.85]) {
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.38), wm.silkCurtainRose);
      curtain.position.set(sx * 0.86, 1.82, czDrape);
      curtain.rotation.y = Math.PI * 0.5;
      txPav.add(curtain);
    }
  }
  const teaTbl = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.52, 0.78), km.cypressDark);
  teaTbl.position.set(0, 0.40, 0.6);
  txPav.add(teaTbl);

  const txPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.60, 0.12), wm.plaqueTingxiang);
  txPlaque.position.set(0, 3.02, -3.78);
  txPlaque.rotation.y = Math.PI;
  txPav.add(txPlaque);
  const txSouthPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.60, 0.12), wm.plaqueTingxiang);
  txSouthPlaque.position.set(0, 3.02, 3.78);
  txPav.add(txSouthPlaque);

  addDougongBracketRow(txPav, { width: 9.8, depth: 7.5, y: 3.28, countX: 6, countZ: 4, scale: 0.88 });
  const txRoof = getCurvedXieshanRoofGeometries(13.4, 10.8, 2.15);
  const txrt = new THREE.Mesh(txRoof.tileGeom, km.greyTile);
  txrt.position.y = 3.46;
  txPav.add(txrt);
  const txrtr = new THREE.Mesh(txRoof.trimGeom, km.cypressDark);
  txrtr.position.y = 3.46;
  txPav.add(txrtr);

  // 水榭内红衫阿朱与王语嫣凭栏抚琵琶（严格立于 pavDeckY + 0.15 木楼板面）
  const azhu = buildSongFigure({ role: 'lady', scale: 1.0, seed: 3648 });
  azhu.position.set(pavX - 1.45, pavDeckY + 0.15, pavZ + 2.35);
  azhu.rotation.y = 0.25;
  dynamicGroup.add(azhu);
  const yuyan = buildSongFigure({ role: 'lady', scale: 1.0, seed: 3649 });
  yuyan.position.set(pavX + 1.55, pavDeckY + 0.15, pavZ + 2.15);
  yuyan.rotation.y = -0.35;
  dynamicGroup.add(yuyan);

  // 3) 西屿三层「還施水閣」（慕容氏武学藏书水阁，3550, 1106）+ 跨水三孔白麻石拱桥连通主岛！
  const hx = 3550, hz = 1106;
  let maxLibG = -Infinity;
  for (const ox of [-6.5, 0, 6.5]) {
    for (const oz of [-6.5, 0, 6.5]) {
      maxLibG = Math.max(maxLibG, groundAt(hx + ox, hz + oz));
    }
  }
  const hy = Math.max(1.98, maxLibG + 0.24);
  groundAt.addPavedZone?.(hx - 16, hx + 16, hz - 15, hz + 15);
  walkZones.push({ minX: hx - 8.5, maxX: hx + 8.5, minZ: hz - 8.5, maxZ: hz + 8.5, y: hy + 0.98 });
  colliders?.push({ type: 'box', min: [hx - 6.2, hy - 1.0, hz - 6.2], max: [hx + 6.2, hy + 13.6, hz + 6.2] });

  // 跨水三孔白麻石拱桥：自西屿东岸 (3566.5, 1102.5) 飞跨碧波水道直达参合庄主岛西岸 (3603.5, 1084.5)
  {
    const p0 = [3566.5, 1102.5], p1 = [3603.5, 1084.5];
    const span = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
    const archRise = 3.15;
    const segs = 16;
    for (const [ax, az] of [p0, p1]) {
      const ag = groundAt(ax, az);
      const abutH = Math.max(1.6, 2.22 - ag + 0.9);
      const abut = new THREE.Mesh(new THREE.BoxGeometry(3.4, abutH, 2.6), wallKitMats.northAshlarBrick);
      abut.position.set(ax, 2.22 - abutH * 0.5, az);
      abut.rotation.y = yaw;
      yzGroup.add(abut);
    }
    for (const uPier of [0.28, 0.72]) {
      const px = THREE.MathUtils.lerp(p0[0], p1[0], uPier);
      const pz = THREE.MathUtils.lerp(p0[1], p1[1], uPier);
      const topY = 2.05 + Math.sin(uPier * Math.PI) * archRise;
      const pierH = Math.max(2.6, topY - groundAt(px, pz) + 0.9);
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.88, pierH, 6), km.ashlarDark);
      pier.position.set(px, topY - pierH * 0.5, pz);
      pier.rotation.y = yaw;
      yzGroup.add(pier);
    }
    for (let s = 0; s < segs; s++) {
      const u0 = s / segs, u1 = (s + 1) / segs, um = (u0 + u1) * 0.5;
      const arch0 = Math.sin(u0 * Math.PI) * archRise;
      const arch1 = Math.sin(u1 * Math.PI) * archRise;
      const archM = (arch0 + arch1) * 0.5;
      const wx = THREE.MathUtils.lerp(p0[0], p1[0], um);
      const wz = THREE.MathUtils.lerp(p0[1], p1[1], um);
      const segL = span / segs + 0.24;
      const pitch = -Math.atan2(arch1 - arch0, span / segs);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.36, segL), km.marbleLight);
      slab.position.set(wx, 2.15 + archM, wz);
      slab.rotation.order = 'YXZ';
      slab.rotation.set(pitch, yaw, 0);
      yzGroup.add(slab);
      for (const side of [-1.34, 1.34]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, segL), km.marbleLight);
        rail.position.set(wx + Math.cos(yaw) * side, 2.62 + archM, wz - Math.sin(yaw) * side);
        rail.rotation.order = 'YXZ';
        rail.rotation.set(pitch, yaw, 0);
        yzGroup.add(rail);
      }
      walkZones.push({ minX: wx - 2.0, maxX: wx + 2.0, minZ: wz - 2.0, maxZ: wz + 2.0, y: 2.33 + archM });
    }
  }

  // 三层飞檐藏书阁「還施水閣」（右起四字金匾）+ 阁内成排楠木秘籍书架 + 奇石翠竹
  addCraggyCliffBoulders(yzGroup, hx - 10.5, hy + 0.2, hz + 6.5, { count: 5, spreadX: 2.4, spreadZ: 2.0, scale: 1.58, seed: 3551 });
  addCraggyCliffBoulders(yzGroup, hx + 9.5, hy + 0.2, hz - 7.5, { count: 4, spreadX: 2.2, spreadZ: 1.8, scale: 1.48, seed: 3559 });
  addSongBambooClump(staticGroup, hx - 8.8, hz - 6.2, 3563, mats, groundAt, 0.96);

  const lib = new THREE.Group();
  lib.position.set(hx, hy, hz);
  lib.rotation.y = Math.PI * 0.42; // 朝向东面参合庄与烟波大湖
  yzGroup.add(lib);

  const lPlinth = new THREE.Mesh(new THREE.BoxGeometry(12.4, 1.65, 11.0), km.ashlarDark);
  lPlinth.position.y = 0.18;
  lib.add(lPlinth);
  let curY = 1.02;
  for (let tier = 0; tier < 3; tier++) {
    const shrink = Math.pow(0.86, tier);
    const tw = 9.8 * shrink, td = 8.6 * shrink, th = tier === 0 ? 3.55 : 2.92 * shrink;
    if (tier > 0) {
      const bal = new THREE.Mesh(new THREE.BoxGeometry(tw + 1.6, 0.22, td + 1.6), km.cedarWarm);
      bal.position.y = curY + 0.11;
      lib.add(bal);
      for (const sz of [-1, 1]) {
        const rl = new THREE.Mesh(new THREE.BoxGeometry(tw + 1.5, 0.56, 0.10), km.vermilion);
        rl.position.set(0, curY + 0.48, sz * (td * 0.5 + 0.72));
        lib.add(rl);
      }
      for (const sx of [-1, 1]) {
        const rl = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.56, td + 1.5), km.vermilion);
        rl.position.set(sx * (tw * 0.5 + 0.72), curY + 0.48, 0);
        lib.add(rl);
      }
      curY += 0.22;
    }
    const core = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.5, th, td - 0.5), km.whitePlaster);
    core.position.y = curY + th * 0.5;
    lib.add(core);
    if (tier < 2) {
      for (const rx of [-1.5, 1.5]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.15, th * 0.72, 0.42), km.cypressDark);
        shelf.position.set(rx, curY + th * 0.40, td * 0.5 - 0.48);
        lib.add(shelf);
        for (const sy of [0.25, 0.52, 0.78]) {
          const scrolls = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.46), wm.tentCanvas);
          scrolls.position.set(rx, curY + th * sy * 0.82, td * 0.5 - 0.46);
          lib.add(scrolls);
        }
      }
    }
    addMullionedWindowOrDoor(lib, { width: 2.1 * shrink, height: th * 0.72, pos: [0, curY + th * 0.38, td * 0.5 - 0.22], isDoor: tier === 0, bays: 4 });
    if (tier === 1) {
      const hPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.58, 0.12), wm.plaqueHuanshi);
      hPlaque.position.set(0, curY + th - 0.26, td * 0.5 - 0.14);
      lib.add(hPlaque);
    }
    addDougongBracketRow(lib, { width: tw, depth: td, y: curY + th + 0.05, countX: 5, countZ: 4, scale: 0.85 * shrink });
    const lr = getCurvedXieshanRoofGeometries(tw + 2.7 * shrink, td + 2.5 * shrink, (tier === 2 ? 2.22 : 1.42) * shrink);
    const lrt = new THREE.Mesh(lr.tileGeom, tier === 2 ? km.glazedCeladon : km.greyTile);
    lrt.position.y = curY + th + 0.20;
    lib.add(lrt);
    const lrtr = new THREE.Mesh(lr.trimGeom, km.cypressDark);
    lrtr.position.y = curY + th + 0.20;
    lib.add(lrtr);
    curY += th + 0.92 * shrink;
  }

  // 4) 东侧琴韵茶岛 (3694, 1128)：六角秘色瓷瓦「松風亭」（右起繁体匾）+ 青石茶案 + 奇石修竹！
  {
    const ex = 3694, ez = 1128;
    let maxEastG = -Infinity;
    for (const ox of [-4, 0, 4]) {
      for (const oz of [-4, 0, 4]) {
        maxEastG = Math.max(maxEastG, groundAt(ex + ox, ez + oz));
      }
    }
    const ey = Math.max(1.88, maxEastG + 0.24);
    groundAt.addPavedZone?.(ex - 10, ex + 10, ez - 10, ez + 10);
    walkZones.push({ minX: ex - 4.5, maxX: ex + 4.5, minZ: ez - 4.5, maxZ: ez + 4.5, y: ey + 0.48 });
    colliders?.push({ type: 'box', min: [ex - 3.6, ey - 0.5, ez - 3.6], max: [ex + 3.6, ey + 5.2, ez + 3.6] });
    const eastPav = new THREE.Group();
    eastPav.position.set(ex, ey, ez);
    yzGroup.add(eastPav);

    const epBase = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.85, 0.56, 6), km.ashlarDark);
    epBase.position.y = 0.22;
    eastPav.add(epBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.85, 7), km.vermilion);
      col.position.set(Math.cos(ca) * 2.85, 0.50 + 1.42, Math.sin(ca) * 2.85);
      eastPav.add(col);
    }
    const epPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 0.10), wm.plaqueSongfeng);
    epPlaque.position.set(-2.72, 2.98, 0);
    epPlaque.rotation.y = -Math.PI * 0.5;
    eastPav.add(epPlaque);
    const epRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.55, rise: 1.82, cornerLift: 0.30, radialSegs: 6 });
    const eprm = new THREE.Mesh(epRoof, km.glazedCeladon);
    eprm.position.y = 3.36;
    eastPav.add(eprm);
    const epTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 0.68, 8), wm.baguaJade);
    epTbl.position.y = 0.84;
    eastPav.add(epTbl);
    addCraggyCliffBoulders(yzGroup, ex + 6.5, ey - 0.2, ez + 4.2, { count: 4, spreadX: 2.0, spreadZ: 1.8, scale: 1.38, seed: 3695 });
    addSongBambooClump(staticGroup, ex + 5.8, ez - 5.2, 3699, mats, groundAt, 0.92);
  }

  // 5) 烟波大湖停泊两艘双层丝竹画舫 + 三艘乌篷小舟 + 700+ 株万顷接天莲叶粉白荷花（InstancedMesh）
  for (const [bx, bz, byaw, bsc, bsd] of [
    [3668, 1134, -0.48, 0.88, 3688],
    [3592, 1142, 0.36, 0.84, 3692],
  ]) {
    if (groundAt(bx, bz) < -0.28) {
      const barge = buildJiangnanPleasureBarge({ mats, wfMats, builders, seed: bsd, scale: bsc });
      barge.position.set(bx, 0.04, bz);
      barge.rotation.y = byaw;
      barge.userData.origin = barge.position.clone();
      barge.userData.speed = 0;
      dynamicGroup.add(barge);
      boats?.push(barge);
    }
  }
  if (builders?.createBoat && boatMaterials) {
    for (const [bx, bz, byaw, sd] of [[3616, 1126, 0.45, 1], [3568, 1132, -0.35, 2], [3718, 1116, -0.62, 3]]) {
      if (groundAt(bx, bz) < -0.22) {
        const boat = builders.createBoat(boatMaterials, { canopy: true, sail: sd === 2, action: 'idle' });
        boat.position.set(bx, 0.22, bz);
        boat.rotation.y = byaw;
        Object.assign(boat.userData, { origin: boat.position.clone(), phase: sd * 1.4, speed: 0 });
        dynamicGroup.add(boat);
        boats?.push(boat);
      }
    }
  }

  // 燕子坞万顷接天莲叶与映日荷花（780 候选 -> 680+ 株碧荷粉白莲花！）
  const padGeo = new THREE.CylinderGeometry(0.86, 0.76, 0.036, 10);
  const bloomGeo = new THREE.ConeGeometry(0.24, 0.38, 6);
  bloomGeo.rotateX(Math.PI);
  const padMats1 = [], padMats2 = [], bloomPink = [], bloomWhite = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 780; i++) {
    const a = i * 2.399963;
    const r = 28 + Math.sqrt(i / 780) * 196;
    const lx = 3628 + Math.cos(a) * r * 1.24;
    const lz = 1108 + Math.sin(a) * r * 0.74;
    if (groundAt(lx, lz) > -0.22) continue;
    if (Math.hypot(lx - 3668, lz - 1134) < 10.5) continue;
    if (Math.hypot(lx - 3592, lz - 1142) < 10.2) continue;
    if (Math.hypot(lx - pavX, lz - pavZ) < 7.6) continue;
    const sc = 0.72 + hash2(i, 9) * 0.74;
    tmpQ.setFromAxisAngle(up, hash2(i, 13) * TAU);
    tmpP.set(lx, 0.04, lz);
    tmpS.set(sc, 1, sc);
    tmpM.compose(tmpP, tmpQ, tmpS);
    if (i % 2 === 0) padMats1.push(tmpM.clone());
    else padMats2.push(tmpM.clone());
    if (i % 3 !== 0) {
      tmpP.set(lx + 0.14, 0.22, lz - 0.08);
      tmpS.setScalar(0.86 + (i % 3) * 0.20);
      tmpM.compose(tmpP, tmpQ, tmpS);
      if (i % 4 === 0) bloomWhite.push(tmpM.clone());
      else bloomPink.push(tmpM.clone());
    }
  }
  const instMeshes = [];
  const addInst = (geo, mat, list) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.instanceMatrix.needsUpdate = true;
    dynamicGroup.add(im);
    instMeshes.push(im);
  };
  addInst(padGeo, wm.lotusPadDeep, padMats1);
  addInst(padGeo, wm.lotusPadBright, padMats2);
  addInst(bloomGeo, wm.lotusPink, bloomPink);
  addInst(bloomGeo, wm.lotusWhite, bloomWhite);

  // 6) 绕梁翩跹的 24 只剪尾春燕群（燕子坞灵魂动态点睛！）
  const swallowCount = 24;
  const swallowInst = new THREE.InstancedMesh(wg.swallowGeom, wm.swallowBack, swallowCount);
  swallowInst.frustumCulled = false;
  dynamicGroup.add(swallowInst);
  instMeshes.push(swallowInst);

  const swDummy = new THREE.Object3D();
  return {
    instMeshes,
    lotusCount: padMats1.length + padMats2.length,
    update(_dt, t) {
      // 参合庄前庭慕容公子与家将绕圈对剑拆招
      const duelAng = t * 1.35;
      const lunge = Math.sin(t * 4.2) * 0.42;
      const rDuel = 1.35 - lunge * 0.45;
      const mxA = mx + Math.cos(duelAng) * rDuel;
      const mzA = (mz + 8.4) + Math.sin(duelAng) * rDuel * 0.85;
      const mxB = mx - Math.cos(duelAng) * rDuel;
      const mzB = (mz + 8.4) - Math.sin(duelAng) * rDuel * 0.85;
      murong.position.set(mxA, my + 0.34 + Math.abs(Math.sin(t * 4.2)) * 0.05, mzA);
      murong.rotation.y = Math.atan2(mxB - mxA, mzB - mzA);
      murongSwordGrp.rotation.x = -0.35 + Math.sin(t * 6.4) * 0.68;
      murongSwordGrp.rotation.z = Math.cos(t * 5.2) * 0.48;
      retainer.position.set(mxB, my + 0.34 + Math.abs(Math.cos(t * 4.2)) * 0.04, mzB);
      retainer.rotation.y = Math.atan2(mxA - mxB, mzA - mzB);
      retainerSwordGrp.rotation.x = -0.35 - Math.sin(t * 6.4) * 0.65;
      retainerSwordGrp.rotation.z = -Math.cos(t * 5.2) * 0.45;

      // 听香水榭阿朱与王语嫣凭栏轻摆
      azhu.rotation.y = 0.25 + Math.sin(t * 1.15) * 0.18;
      yuyan.rotation.y = -0.35 + Math.cos(t * 1.05) * 0.16;

      for (let i = 0; i < swallowCount; i++) {
        const ph = (i / swallowCount) * TAU;
        const speed = 0.52 + (i % 4) * 0.08;
        const ang = t * speed + ph;
        const cxSw = i < 14 ? mx : pavX;
        const czSw = i < 14 ? mz + 6 : pavZ;
        const rxSw = i < 14 ? 38 + (i % 3) * 9 : 24 + (i % 3) * 5;
        const rzSw = i < 14 ? 26 + (i % 2) * 8 : 17 + (i % 2) * 4;
        const x = cxSw + Math.cos(ang) * rxSw;
        const z = czSw + Math.sin(ang * 2) * rzSw * 0.65;
        const y = 8.4 + (i % 5) * 1.45 + Math.sin(ang * 3 + ph) * 1.35;
        const dx = -Math.sin(ang) * rxSw * speed;
        const dz = Math.cos(ang * 2) * 2 * rzSw * 0.65 * speed;
        swDummy.position.set(x, y, z);
        swDummy.rotation.order = 'YXZ';
        swDummy.rotation.y = Math.atan2(dx, dz);
        swDummy.rotation.z = Math.sin(ang * 2) * 0.36;
        swDummy.scale.setScalar(1.15);
        swDummy.updateMatrix();
        swallowInst.setMatrixAt(i, swDummy.matrix);
      }
      swallowInst.instanceMatrix.needsUpdate = true;
    },
  };
}

// ============================================================================
// 7. 幽深古木密林 · 「苍云迷踪密林」 (-620, 1210)：620+ 老中幼多代板根古樟群 + 林间清溪石梁桥 + 雲林草堂隐士山居 + 松風亭 + 8灵鹿 + 丁达尔光束
// ============================================================================
export function buildMistyAncientForest({
  staticGroup,
  dynamicGroup,
  mats,
  groundAt,
  colliders,
  builders,
  wm,
  km,
}) {
  const fx = -620, fz = 1210;
  const wg = getWonderGeometries();
  const forestGrp = new THREE.Group();
  forestGrp.name = 'cangyun-misty-ancient-forest';
  staticGroup.add(forestGrp);

  // 1) 林心空谷「松風弈剑亭」 (-620, 1210)：苍苔石台、原木飞檐亭、残局石枰、对弈高士
  let maxGladeG = -Infinity;
  for (const ox of [-5, 0, 5]) {
    for (const oz of [-5, 0, 5]) {
      maxGladeG = Math.max(maxGladeG, groundAt(fx + ox, fz + oz));
    }
  }
  const gy0 = Math.max(2.0, maxGladeG + 0.24);
  groundAt.addPavedZone?.(fx - 12, fx + 12, fz - 12, fz + 12);
  colliders?.push(
    { type: 'box', min: [fx - 4.8, gy0 - 0.8, fz - 4.8], max: [fx + 4.8, gy0 + 0.52, fz + 4.8] },
    { type: 'box', min: [fx - 4.4, gy0 + 2.8, fz - 4.4], max: [fx + 4.4, gy0 + 5.6, fz + 4.4] },
  );
  const glade = new THREE.Group();
  glade.position.set(fx, gy0, fz);
  forestGrp.add(glade);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.9, 0.86, 6), wm.mossStone);
  plinth.position.y = 0.08;
  glade.add(plinth);
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * TAU;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.05, 7), km.cypressDark);
    col.position.set(Math.cos(a) * 3.45, 0.52 + 1.52, Math.sin(a) * 3.45);
    glade.add(col);
  }
  const pavRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 5.25, rise: 1.98, cornerLift: 0.32, radialSegs: 6 });
  const prm = new THREE.Mesh(pavRoof, km.greyTile);
  prm.position.y = 3.56;
  glade.add(prm);
  const sfPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.50, 0.10), wm.plaqueSongfeng);
  sfPlaque.position.set(0, 3.22, 3.42);
  glade.add(sfPlaque);

  const table = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.52, 0.72, 8), wm.baguaJade);
  table.position.y = 0.88;
  glade.add(table);
  const chessMasters = [];
  for (const [sx, role, sd] of [[-1.05, 'taoist', 6201], [1.05, 'scholar', 6202]]) {
    const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.44, 8), wm.mossStone);
    stool.position.set(sx, 0.74, 0);
    glade.add(stool);
    const master = buildSongFigure({ role, scale: 0.98, seed: sd });
    const baseYaw = sx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    master.position.set(fx + sx * 1.15, gy0 + 0.52, fz);
    master.rotation.y = baseYaw;
    dynamicGroup.add(master);
    chessMasters.push({ fig: master, baseYaw, phase: sx < 0 ? 0 : Math.PI });
  }

  // 2) 幽林深处隐逸山居 · 「雲林草堂」 (-652, 1234)：竹篱柴扉 + 三间茅檐草堂 + 右起「雲林草堂」木匾 + 晒药竹架 + 苍苔石井 + 煮茗隐士！
  const hx = -652, hz = 1234;
  let maxHermG = -Infinity;
  for (const ox of [-9, 0, 9]) {
    for (const oz of [-8, 0, 8]) {
      maxHermG = Math.max(maxHermG, groundAt(hx + ox, hz + oz));
    }
  }
  const hy = Math.max(1.8, maxHermG + 0.24);
  groundAt.addPavedZone?.(hx - 12, hx + 12, hz - 11, hz + 11);
  colliders?.push({ type: 'box', min: [hx - 5.2, hy - 0.8, hz - 5.6], max: [hx + 5.2, hy + 5.4, hz + 0.8] });
  let hermitFig = null;
  {
    const herm = new THREE.Group();
    herm.position.set(hx, hy, hz);
    forestGrp.add(herm);

    const hBox = (sz, pos, mat, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (ry) m.rotation.y = ry;
      m.castShadow = true;
      m.receiveShadow = true;
      herm.add(m);
      return m;
    };

    hBox([17.6, 1.8, 15.6], [0, -0.78, 0], wm.mossStone);
    for (const sx of [-8.4, 8.4]) {
      for (let zp = -7.2; zp <= 7.2; zp += 0.9) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.35, 5), km.cedarWarm);
        stake.position.set(sx, 0.76, zp);
        herm.add(stake);
      }
      hBox([0.08, 0.08, 14.6], [sx, 0.62, 0], wm.ropeBinding);
      hBox([0.08, 0.08, 14.6], [sx, 1.08, 0], wm.ropeBinding);
    }
    for (const xp of [-8.0, 8.0]) {
      const halfW = 5.4;
      const xc = Math.sign(xp) * 5.6;
      for (let p = -halfW * 0.5; p <= halfW * 0.5; p += 0.9) {
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.35, 5), km.cedarWarm);
        stake.position.set(xc + p, 0.76, 7.4);
        herm.add(stake);
      }
      hBox([halfW, 0.08, 0.08], [xc, 0.62, 7.4], wm.ropeBinding);
      hBox([halfW, 0.08, 0.08], [xc, 1.08, 7.4], wm.ropeBinding);
    }
    for (const gx of [-1.45, 1.45]) {
      const gp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.55, 6), km.cypressDark);
      gp.position.set(gx, 1.36, 7.4);
      herm.add(gp);
      const wicket = hBox([0.06, 1.28, 1.18], [gx - Math.sign(gx) * 0.18, 0.76, 6.85], km.cedarWarm);
      wicket.rotation.y = Math.sign(gx) * 0.35;
    }
    const thatchMat = mats.thatch ?? km.cedarWarm;
    const gateThatch = getCurvedXuanshanRoofGeometries(3.8, 1.8, 0.78);
    const gtm = new THREE.Mesh(gateThatch.tileGeom, thatchMat);
    gtm.position.set(0, 2.62, 7.4);
    herm.add(gtm);

    hBox([10.6, 0.36, 6.6], [0, 0.28, -2.2], wm.mossStone);
    hBox([9.4, 2.85, 5.2], [0, 0.46 + 1.42, -2.5], km.whitePlaster);
    for (const cxCol of [-4.4, -1.5, 1.5, 4.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 2.85, 7), km.cypressDark);
      col.position.set(cxCol, 0.46 + 1.42, 0.45);
      herm.add(col);
    }
    addMullionedWindowOrDoor(herm, { width: 2.05, height: 2.15, pos: [0, 1.54, 0.12], isDoor: true, bays: 3 });
    for (const wxOff of [-2.95, 2.95]) {
      addMullionedWindowOrDoor(herm, { width: 1.55, height: 1.28, pos: [wxOff, 1.76, 0.12], isDoor: false, bays: 3 });
    }
    hBox([2.18, 0.54, 0.10], [0, 2.96, 0.56], wm.plaqueYunlin);
    const hallThatch = getCurvedXieshanRoofGeometries(12.2, 8.2, 1.95);
    const htm = new THREE.Mesh(hallThatch.tileGeom, thatchMat);
    htm.position.set(0, 3.34, -2.0);
    herm.add(htm);

    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.68, 8), wm.mossStone);
    well.position.set(-4.8, 0.46, 3.6);
    herm.add(well);
    hBox([2.4, 1.45, 0.08], [4.8, 0.85, 3.4], km.cedarWarm, -0.25);
    hBox([2.2, 0.12, 0.95], [4.8, 1.25, 3.4], wm.ropeBinding, -0.25);

    hermitFig = buildSongFigure({ role: 'scholar', hat: false, scale: 1.0, seed: 6235 });
    hermitFig.position.set(hx + 1.2, hy + 0.14, hz + 3.2);
    hermitFig.rotation.y = -0.45;
    dynamicGroup.add(hermitFig);
  }

  // 3) 蜿蜒穿林而过的「苍云清溪」浅涧 + 溪畔青苔卵石 + 独石板古桥（令密林山水灵动通透！）
  const brookPoints2D = [];
  if (builders?.ribbon) {
    const brookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-678, 0, 1146),
      new THREE.Vector3(-654, 0, 1178),
      new THREE.Vector3(-634, 0, 1202),
      new THREE.Vector3(-612, 0, 1226),
      new THREE.Vector3(-588, 0, 1256),
      new THREE.Vector3(-566, 0, 1292),
    ]);
    const brookSamples = [];
    for (let s = 0; s <= 28; s++) {
      const pt = brookCurve.getPoint(s / 28);
      const bg = Math.max(1.05, groundAt(pt.x, pt.z));
      brookSamples.push([pt.x, bg + 0.06, pt.z]);
      brookPoints2D.push([pt.x, pt.z]);
      groundAt.addPavedZone?.(pt.x - 2.4, pt.x + 2.4, pt.z - 2.4, pt.z + 2.4);
      if (s % 3 === 1) {
        const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58 + (s % 3) * 0.22, 1), wm.mossStone);
        const side = s % 2 === 0 ? 1.85 : -1.85;
        rock.position.set(pt.x + side, bg + 0.18, pt.z + (s % 2 === 0 ? -0.6 : 0.6));
        rock.scale.set(1.25, 0.68, 1.05);
        forestGrp.add(rock);
      }
    }
    builders.ribbon(forestGrp, brookSamples, 3.35, wm.forestStreamWater);

    const trail = [
      [-604, 1102], [-614, 1136], [-626, 1172], [-620, 1204], [-615, 1224], [-610, 1252], [-626, 1286], [-636, 1314],
    ].map(([wx, wz]) => [wx, Math.max(1.2, groundAt(wx, wz)) + 0.08, wz]);
    builders.ribbon(forestGrp, trail, 2.15, wm.mossStone);

    const hermBranch = [
      [-615, 1224], [-632, 1232], [-652, 1243],
    ].map(([wx, wz]) => [wx, Math.max(1.2, groundAt(wx, wz)) + 0.08, wz]);
    builders.ribbon(forestGrp, hermBranch, 1.75, wm.mossStone);

    const brX = -615.0, brZ = 1224.0;
    const brY = Math.max(1.2, groundAt(brX, brZ)) + 0.42;
    const bridgeGrp = new THREE.Group();
    bridgeGrp.position.set(brX, brY, brZ);
    bridgeGrp.rotation.y = 0.22;
    forestGrp.add(bridgeGrp);
    for (const sz of [-2.1, 2.1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 0.75), wm.mossStone);
      pier.position.set(0, -0.35, sz);
      bridgeGrp.add(pier);
    }
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.26, 5.4), km.bluestone);
    slab.castShadow = true;
    slab.receiveShadow = true;
    bridgeGrp.add(slab);
    for (const sx of [-1.08, 1.08]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 5.3), wm.mossStone);
      curb.position.set(sx, 0.22, 0);
      bridgeGrp.add(curb);
    }
  }

  // 林间溪畔 8 只动态饮水/觅食/漫步「梅花灵鹿」+ 倒伏苍苔古木枯干
  const deerList = [];
  for (const [dx, dz, ry, grz, stg] of [
    [-11.5, 8.2, 0.85, true, true],
    [-14.2, 5.8, 0.42, false, false],
    [13.4, -7.6, -1.25, true, true],
    [10.8, 11.2, -2.10, false, true],
    [-6.5, 17.5, 1.35, true, false],
    [-21.0, -9.5, 0.65, true, true],
    [22.5, 19.0, -1.85, false, false],
    [-42.0, 12.5, 0.95, true, true],
  ]) {
    const deer = buildSculptedSikaDeer({ wm, grazing: grz, stag: stg });
    const bx = fx + dx, bz = fz + dz;
    deer.position.set(bx, groundAt(bx, bz), bz);
    deer.rotation.y = ry;
    dynamicGroup.add(deer);
    deerList.push({
      deer,
      baseX: bx,
      baseZ: bz,
      baseYaw: ry,
      grazing: grz,
      walking: deerList.length === 1 || deerList.length === 3,
      phase: deerList.length * 1.17,
    });
  }
  const fallenLog = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 7.8, 8), wm.peachBark);
  fallenLog.rotation.z = Math.PI * 0.48;
  fallenLog.rotation.y = 0.55;
  fallenLog.position.set(fx - 8.5, groundAt(fx - 8.5, fz - 9.5) + 0.35, fz - 9.5);
  forestGrp.add(fallenLog);

  for (const [bx, bz, sd] of [[-648, 1185, 621], [-592, 1228, 622], [-638, 1262, 623], [-586, 1176, 624], [-672, 1212, 625]]) {
    addCraggyCliffBoulders(forestGrp, bx, groundAt(bx, bz) + 0.45, bz, { count: 5, spreadX: 3.2, spreadZ: 2.8, scale: 1.85, seed: sd });
  }

  // 4) 620+ 株遮天蔽日【老·中·幼三层龄级】板根古樟巨木 + 42 丛幽篁修竹 + 46 株苍松 + 900+ 株林下凤尾蕨！
  const trunkMats = [], crownDeep = [], crownBright = [], fernMats = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  const nearBrook = (x, z) => {
    for (let b = 0; b < brookPoints2D.length; b++) {
      const dx = x - brookPoints2D[b][0], dz = z - brookPoints2D[b][1];
      if (dx * dx + dz * dz < 11.5) return true;
    }
    return false;
  };

  for (let i = 0; i < 580; i++) {
    const a = i * 2.399963;
    const rf = Math.pow((i + 0.5) / 580, 0.52);
    const tx = fx + Math.cos(a) * 162 * rf + (hash2(i, 5) - 0.5) * 9.5;
    const tz = fz + Math.sin(a) * 128 * rf + (hash2(i, 9) - 0.5) * 8.5;
    if (Math.hypot(tx - fx, tz - fz) < 14.2) continue;
    if (Math.abs(tx - hx) < 12.2 && Math.abs(tz - hz) < 11.2) continue;
    if (nearBrook(tx, tz)) continue;
    const pathX = -618 + Math.sin((tz - 1100) * 0.04) * 10;
    if (Math.abs(tx - pathX) < 3.4) continue;
    const gy = groundAt(tx, tz);
    if (gy < 1.2) continue;

    const ageRoll = hash2(i, 15);
    const sc = ageRoll < 0.22
      ? (1.48 + hash2(i, 17) * 0.70)
      : (ageRoll < 0.74 ? (0.90 + hash2(i, 17) * 0.56) : (0.48 + hash2(i, 17) * 0.40));
    tmpQ.setFromAxisAngle(up, hash2(i, 21) * TAU);
    tmpP.set(tx, gy - 0.12, tz);
    tmpS.set(sc, sc * (0.92 + hash2(i, 27) * 0.34), sc);
    tmpM.compose(tmpP, tmpQ, tmpS);
    trunkMats.push(tmpM.clone());
    if (i % 2 === 0) crownDeep.push(tmpM.clone());
    else crownBright.push(tmpM.clone());

    for (let f = 0; f < 2; f++) {
      const fa = hash2(i + f, 33) * TAU;
      const fx0 = tx + Math.cos(fa) * (1.5 + f * 1.15);
      const fz0 = tz + Math.sin(fa) * (1.5 + f * 1.15);
      tmpP.set(fx0, groundAt(fx0, fz0), fz0);
      tmpS.setScalar(0.82 + hash2(i, 39 + f) * 0.72);
      tmpM.compose(tmpP, tmpQ, tmpS);
      fernMats.push(tmpM.clone());
    }
  }

  for (let b = 0; b < 42; b++) {
    const a = (b / 42) * TAU + 0.35;
    const r = 22 + (b % 5) * 24;
    const bx = fx + Math.cos(a) * r * 1.18;
    const bz = fz + Math.sin(a) * r * 0.90;
    if (Math.abs(bx - hx) < 11 && Math.abs(bz - hz) < 10) continue;
    if (nearBrook(bx, bz)) continue;
    addSongBambooClump(staticGroup, bx, bz, 6300 + b * 7, mats, groundAt, 0.95 + (b % 3) * 0.18);
  }
  if (builders?.pine) {
    for (let p = 0; p < 46; p++) {
      const a = (p / 46) * TAU + 0.18;
      const r = 28 + (p % 6) * 21;
      const px = fx + Math.cos(a) * r * 1.22;
      const pz = fz + Math.sin(a) * r * 0.92;
      if (Math.abs(px - hx) < 12 && Math.abs(pz - hz) < 11) continue;
      const py = groundAt(px, pz);
      if (py > 1.3) builders.pine(dynamicGroup, px, py, pz, 1.05 + (p % 4) * 0.24, mats);
    }
  }

  const instMeshes = [];
  const addInst = (geo, mat, list, isTrunk = false) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true;
    im.receiveShadow = true;
    if (isTrunk) im.userData.isTreeTrunkCollider = true;
    dynamicGroup.add(im);
    instMeshes.push(im);
  };
  addInst(wg.ancientCamphorTrunkGeom, km.ginkgoBark, trunkMats, true);
  addInst(wg.ancientCamphorCrownGeom, km.camphorLeafDeep, crownDeep);
  addInst(wg.ancientCamphorCrownGeom, km.camphorLeafBright, crownBright);
  addInst(wg.fernGeom, wm.fernLeaf, fernMats);

  // 5) 穿透幽深树冠洒入空谷的 8 道金色丁达尔林间晨曦光柱 + 260 粒悬浮金尘流萤粒子
  const shaftGeo = new THREE.CylinderGeometry(1.1, 3.8, 22.0, 12, 1, true);
  for (let s = 0; s < 8; s++) {
    const a = (s / 8) * TAU + 0.5;
    const r = s === 0 ? 2.5 : 15 + (s % 3) * 9;
    const beamMesh = new THREE.Mesh(shaftGeo, wm.sunbeamShaft);
    beamMesh.position.set(fx + Math.cos(a) * r, gy0 + 10.5, fz + Math.sin(a) * r);
    beamMesh.rotation.z = -0.24;
    beamMesh.rotation.x = 0.16;
    dynamicGroup.add(beamMesh);
    instMeshes.push(beamMesh);
  }

  const moteCount = 260;
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = hash2(i, 53) * TAU;
    const r = Math.sqrt(hash2(i, 59)) * 116;
    const mx = fx + Math.cos(a) * r;
    const mz = fz + Math.sin(a) * r * 0.82;
    motePos[i * 3] = mx;
    motePos[i * 3 + 1] = groundAt(mx, mz) + 1.0 + hash2(i, 61) * 7.5;
    motePos[i * 3 + 2] = mz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xe8f29e,
    size: 0.34,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  dynamicGroup.add(motePoints);
  instMeshes.push(motePoints);

  return {
    instMeshes,
    camphorCount: trunkMats.length,
    update(_dt, t) {
      moteMat.opacity = 0.55 + 0.25 * Math.sin(t * 1.4);
      for (const cm of chessMasters) {
        cm.fig.rotation.y = cm.baseYaw + Math.sin(t * 0.9 + cm.phase) * 0.16;
        cm.fig.rotation.x = Math.max(0, Math.sin(t * 0.7 + cm.phase)) * 0.14;
      }
      if (hermitFig) {
        const hWalk = Math.sin(t * 0.55) * 1.8;
        hermitFig.position.x = hx + 1.2 + hWalk;
        hermitFig.rotation.y = Math.cos(t * 0.55) >= 0 ? Math.PI * 0.45 : -Math.PI * 0.45;
      }
      for (const d of deerList) {
        const ud = d.deer.userData;
        if (d.walking) {
          const wAng = t * 0.42 + d.phase;
          const wx = d.baseX + Math.sin(wAng) * 3.6;
          const wz = d.baseZ + Math.cos(wAng) * 2.2;
          const dx = Math.cos(wAng) * 3.6;
          const dz = -Math.sin(wAng) * 2.2;
          d.deer.position.set(wx, groundAt(wx, wz), wz);
          d.deer.rotation.y = Math.atan2(dx, dz);
          const gait = t * 4.8 + d.phase;
          if (ud?.legPivots?.length === 4) {
            const s = Math.sin(gait) * 0.34;
            ud.legPivots[0].rotation.x = s;
            ud.legPivots[1].rotation.x = -s;
            ud.legPivots[2].rotation.x = -s;
            ud.legPivots[3].rotation.x = s;
          }
          if (ud?.neckPivot) ud.neckPivot.rotation.x = Math.sin(gait * 2) * 0.08;
        } else if (ud?.neckPivot) {
          ud.neckPivot.rotation.x = Math.sin(t * 1.25 + d.phase) * 0.24;
          ud.neckPivot.rotation.y = Math.cos(t * 0.85 + d.phase) * 0.22;
        }
        if (ud?.tailPivot) {
          ud.tailPivot.rotation.z = Math.sin(t * 4.2 + d.phase) * 0.28;
        }
      }
    },
  };
}

