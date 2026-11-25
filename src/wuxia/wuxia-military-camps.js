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
// 4. 北宋禁厢大营与演武大校场建造器（116m × 100m 宏阔规制：排栅鹿角、辕门双阙、六座哨楼、
//    点将崇台、步人甲长枪阵+神臂弓弩阵+斩马刀戟队、軍器庫、双圆廪軍糧倉、连营二十帐、围栏牧马苑、八道挡土射圃）
// ============================================================================
export function buildSongMilitaryCamp({
  staticGroup,
  dynamicGroup,
  spec,
  mats,
  groundAt,
  colliders,
  builders,
  walkZones = [],
  wm,
  km,
}) {
  const { id, name, cx, cz, yaw = 0, roadToCity } = spec;
  const halfW = 58.0;
  const halfL = 50.0;
  let maxCampSurface = groundAt(cx, cz);
  for (const ox of [-56, 0, 56]) {
    for (const oz of [-48, 0, 48]) {
      const c0 = Math.cos(yaw), s0 = Math.sin(yaw);
      maxCampSurface = Math.max(maxCampSurface, groundAt(cx + ox * c0 + oz * s0, cz - ox * s0 + oz * c0));
    }
  }
  const baseY = Math.max(1.8, maxCampSurface + 0.08);

  groundAt.addPavedZone?.(cx - 66, cx + 66, cz - 66, cz + 66);
  if (roadToCity && roadToCity.length >= 2 && builders?.ribbon) {
    // 军道实体条石高路基：逐断面实测左右路缘（±3.0m）与中线最高地势，逢水渠低洼自动架设青石涵洞过水桥，彻底根除草坡横切或沟渠吞噬路面！
    const ctrl = roadToCity.map(([rx, rz]) => new THREE.Vector3(rx, 0, rz));
    const rCurve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    const rSteps = Math.max(16, Math.ceil(rCurve.getLength() / 1.6));
    const rawStations = [];
    const dense2D = [];
    for (let s = 0; s <= rSteps; s++) {
      const u = s / rSteps;
      const pt = rCurve.getPointAt(u);
      const tan = rCurve.getTangentAt(u);
      const tLen = Math.hypot(tan.x, tan.z) || 1;
      const nx = -tan.z / tLen, nz = tan.x / tLen;
      const gC = groundAt(pt.x, pt.z);
      const gL = groundAt(pt.x + nx * 3.0, pt.z + nz * 3.0);
      const gR = groundAt(pt.x - nx * 3.0, pt.z - nz * 3.0);
      const minCross = Math.min(gC, gL, gR);
      const maxCross = Math.max(gC, gL, gR);
      const isWaterDip = minCross < 1.85;
      const rawTopY = isWaterDip ? Math.max(2.95, maxCross + 0.26) : Math.max(1.55, maxCross + 0.20);
      rawStations.push({ x: pt.x, z: pt.z, nx, nz, rawTopY, minCross, isWaterDip });
      dense2D.push([pt.x, pt.z]);
      groundAt.addPavedZone?.(pt.x - 4.2, pt.x + 4.2, pt.z - 4.2, pt.z + 4.2);
    }
    // 跨沟渠凹槽自动拉平弦高（确保涵洞过水桥面水平顺畅，绝不随挖深河岸陡跌入水沟！）
    for (let s = 0; s < rawStations.length; s++) {
      if (!rawStations[s].isWaterDip) continue;
      let i0 = s - 1;
      while (i0 > 0 && rawStations[i0].isWaterDip) i0--;
      let i1 = s + 1;
      while (i1 < rawStations.length - 1 && rawStations[i1].isWaterDip) i1++;
      const spanDeckY = Math.max(rawStations[i0].rawTopY, rawStations[i1].rawTopY) + 0.08;
      rawStations[s].rawTopY = Math.max(rawStations[s].rawTopY, spanDeckY);
    }
    const roadPts3D = rawStations.map((st, idx) => {
      const p0 = rawStations[Math.max(0, idx - 1)].rawTopY;
      const p1 = st.rawTopY;
      const p2 = rawStations[Math.min(rawStations.length - 1, idx + 1)].rawTopY;
      return [st.x, p0 * 0.25 + p1 * 0.50 + p2 * 0.25, st.z];
    });
    builders.ribbon(staticGroup, roadPts3D, 5.8, mats.flagstoneRoad ?? km.bluestone);
    for (let s = 1; s < roadPts3D.length; s++) {
      const a = roadPts3D[s - 1], b = roadPts3D[s];
      const stA = rawStations[s - 1], stB = rawStations[s];
      const mx0 = (a[0] + b[0]) * 0.5, my0 = (a[1] + b[1]) * 0.5, mz0 = (a[2] + b[2]) * 0.5;
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
      const hLen = Math.hypot(dx, dz) || 0.01;
      const segYaw = Math.atan2(dx, dz);
      const minBot = Math.min(stA.minCross, stB.minCross) - 0.35;
      const bedH = Math.max(0.42, my0 - 0.03 - minBot);
      if (stA.isWaterDip || stB.isWaterDip) {
        // 跨小河支渠青石平梁涵桥护栏
        const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.34, hLen + 0.22), km.ashlarDark);
        deckSlab.position.set(mx0, my0 - 0.18, mz0);
        deckSlab.rotation.y = segYaw;
        staticGroup.add(deckSlab);
        for (const side of [-2.85, 2.85]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.52, hLen + 0.16), km.marbleLight);
          rail.position.set(mx0 + Math.cos(segYaw) * side, my0 + 0.24, mz0 - Math.sin(segYaw) * side);
          rail.rotation.y = segYaw;
          staticGroup.add(rail);
        }
      } else {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(6.15, bedH, Math.hypot(hLen, dy) + 0.20), km.ashlarDark);
        bed.position.set(mx0, my0 - 0.03 - bedH * 0.5, mz0);
        bed.rotation.y = segYaw;
        bed.receiveShadow = true;
        staticGroup.add(bed);
      }
    }
    groundAt.collisionGuard?.registerRoadPolyline?.(dense2D, 6.2);
  }

  const campG = new THREE.Group();
  campG.name = `song-military-camp-${id}`;
  campG.position.set(cx, baseY, cz);
  campG.rotation.y = yaw;
  staticGroup.add(campG);

  const dynCampG = new THREE.Group();
  dynCampG.position.set(cx, baseY, cz);
  dynCampG.rotation.y = yaw;
  dynamicGroup.add(dynCampG);

  const toWorld = (lx, lz) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [cx + lx * c + lz * s, cz - lx * s + lz * c];
  };
  const localGroundDelta = (lx, lz) => {
    const [wx, wz] = toWorld(lx, lz);
    return groundAt(wx, wz) - baseY;
  };

  // 注册整座大营平坦校场行走高程（确保营内士兵、巡哨与游人绝不半截入地）
  {
    const cCorners = [toWorld(-halfW, -halfL), toWorld(halfW, -halfL), toWorld(-halfW, halfL), toWorld(halfW, halfL)];
    walkZones.push({
      minX: Math.min(...cCorners.map(p => p[0])),
      maxX: Math.max(...cCorners.map(p => p[0])),
      minZ: Math.min(...cCorners.map(p => p[1])),
      maxZ: Math.max(...cCorners.map(p => p[1])),
      y: baseY + 0.14,
    });
  }

  const addBox = (sz, pos, mat, parent = campG, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (ry) m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 1) 116m × 100m 夯土黄沙演武大校场地坪 + 收分条石护崖军垒深台基
  const wallKitMats = getSongCityWallMaterials();
  groundAt.collisionGuard?.registerObstacle({
    x: cx,
    z: cz,
    width: halfW * 2 + 32,
    depth: halfL * 2 + 32,
    yaw,
    kind: 'camp',
    priority: 1,
  });
  let minCampG = baseY;
  for (const lx of [-halfW, 0, halfW]) {
    for (const lz of [-halfL, 0, halfL]) {
      const [wx, wz] = toWorld(lx, lz);
      minCampG = Math.min(minCampG, groundAt(wx, wz));
    }
  }
  const campSkirtH = clamp(baseY - minCampG + 2.4, 2.0, 12.0);
  addBatteredBrickBlock(
    campG,
    [halfW * 2 + 0.8, campSkirtH, halfL * 2 + 0.8],
    [0, -campSkirtH * 0.5 + 0.06, 0],
    wallKitMats.northAshlarBrick,
    { batterRatio: 0.86, uvTileMeters: 2.2 },
  );
  if (campSkirtH > 3.5) {
    addCraggyCliffBoulders(campG, -halfW * 0.65, -Math.min(campSkirtH * 0.55, 3.8), halfL + 1.4, { count: 6, spreadX: 5.5, spreadZ: 2.6, scale: 1.9, seed: 881 });
    addCraggyCliffBoulders(campG, halfW * 0.65, -Math.min(campSkirtH * 0.55, 3.8), halfL + 1.4, { count: 6, spreadX: 5.5, spreadZ: 2.6, scale: 1.9, seed: 887 });
  }
  // 辕门外 34m × 7.6m 平整青石护门月台（承载六具拒马鹿角水平齐整列阵，再由 <= 23° 缓坡条石踏道落入军道！）
  const apronDrop = Math.max(2.0, campSkirtH * 0.85);
  addBatteredBrickBlock(campG, [34.0, apronDrop, 7.6], [0, -apronDrop * 0.5 + 0.04, halfL + 3.8], wallKitMats.northAshlarBrick, { batterRatio: 0.88, uvTileMeters: 2.1 });
  addBox([34.2, 0.18, 7.8], [0, 0.02, halfL + 3.8], km.bluestone);
  {
    const probeDelta = Math.abs(baseY - groundAt(...toWorld(0, halfL + 10.5)));
    const stepSpan = Math.max(4.8, probeDelta * 2.25);
    const zFoot = halfL + 7.6 + stepSpan;
    const [gateOutX, gateOutZ] = toWorld(0, zFoot);
    const gateOutG = groundAt(gateOutX, gateOutZ);
    if (Math.abs(baseY - gateOutG) > 0.16) {
      buildSongSteppedApproach(campG, {
        x: 0,
        zStart: halfL + 7.55,
        yStart: 0.10,
        zEnd: zFoot,
        yEnd: gateOutG - baseY + 0.16,
        width: 8.6,
        withSpiritWay: false,
        fixedSpan: true,
        stepMat: km.bluestone,
        railMat: km.ashlarDark,
      });
    }
  }
  addBox([halfW * 2 - 0.8, 0.18, halfL * 2 - 0.8], [0, 0.03, 0], wm.paradeSand);
  // 辕门中轴青石御道 + 中央演武青石压边大操场（52m × 42m）
  addBox([7.2, 0.20, 38.0], [0, 0.05, 30.0], km.bluestone);
  addBox([50.0, 0.22, 40.0], [-6.0, 0.06, -2.0], km.bluestone);
  addBox([48.0, 0.24, 38.0], [-6.0, 0.08, -2.0], wm.paradeSand);

  // 2) 四周尖桩原木排栅寨墙（正面 +Z 中央留 11.2m 辕门大道，一切营房严格置于排栅之内！）
  const stakeParts = [];
  const railParts = [];
  const pushStake = (lx, lz) => {
    const dy = 0.06;
    const body = new THREE.CylinderGeometry(0.11, 0.13, 3.35, 6);
    body.translate(lx, dy + 1.45, lz);
    stakeParts.push(body);
    const tip = new THREE.ConeGeometry(0.11, 0.44, 6);
    tip.translate(lx, dy + 3.34, lz);
    stakeParts.push(tip);
  };
  for (let x = -halfW; x <= halfW; x += 0.50) {
    pushStake(x, -halfL);
    if (Math.abs(x) > 5.6) pushStake(x, halfL);
  }
  for (let z = -halfL + 0.50; z <= halfL - 0.50; z += 0.50) {
    pushStake(-halfW, z);
    pushStake(halfW, z);
  }
  for (const ry of [0.90, 2.28]) {
    const backR = new THREE.BoxGeometry(halfW * 2, 0.13, 0.15);
    backR.translate(0, ry, -halfL - 0.08);
    railParts.push(backR);
    for (const sx of [-1, 1]) {
      const segW = halfW - 5.6;
      const frontR = new THREE.BoxGeometry(segW, 0.13, 0.15);
      frontR.translate(sx * (5.6 + segW * 0.5), ry, halfL + 0.08);
      railParts.push(frontR);
      const sideR = new THREE.BoxGeometry(0.15, 0.13, halfL * 2);
      sideR.translate(sx * (halfW + 0.08), ry, 0);
      railParts.push(sideR);
    }
  }
  const palisadeMesh = new THREE.Mesh(mergeGeometries(stakeParts, false), wm.palisadeWood);
  stakeParts.forEach(g => g.dispose());
  palisadeMesh.castShadow = true;
  palisadeMesh.receiveShadow = true;
  campG.add(palisadeMesh);
  const railMesh = new THREE.Mesh(mergeGeometries(railParts, false), wm.ropeBinding);
  railParts.forEach(g => g.dispose());
  campG.add(railMesh);

  // 门外护门月台上六具交叉尖刺「拒马鹿角」水平严整防线（绝不随陡坡上下悬挑！）
  for (const lx of [-13.6, -10.2, -6.8, 6.8, 10.2, 13.6]) {
    const lz = halfL + 3.8;
    const dy = 0.08;
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.4, 6), km.cypressDark);
    spine.rotation.z = Math.PI * 0.5;
    spine.position.set(lx, dy + 0.70, lz);
    campG.add(spine);
    for (const ox of [-0.82, 0, 0.82]) {
      for (const ang of [0.68, -0.68]) {
        const spike = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.062, 1.72, 5), wm.palisadeWood);
        spike.position.set(lx + ox, dy + 0.74, lz);
        spike.rotation.x = ang;
        campG.add(spike);
      }
    }
  }

  // 3) 辕门双阙飞檐谯楼 + 跨门复道 + 繁体右起「振武營」金匾 + 双杆宋字战旗
  for (const sx of [-6.8, 6.8]) {
    addBox([4.4, 3.9, 4.2], [sx, 1.90, halfL], km.ashlarDark);
    for (const px of [-1.65, 1.65]) {
      for (const pz of [-1.55, 1.55]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.05, 8), km.vermilion);
        col.position.set(sx + px, 3.85 + 1.52, halfL + pz);
        campG.add(col);
      }
    }
    const qRoof = getCurvedXieshanRoofGeometries(6.0, 5.8, 1.55);
    const qt = new THREE.Mesh(qRoof.tileGeom, km.greyTile);
    qt.position.set(sx, 6.92, halfL);
    campG.add(qt);
    const qtr = new THREE.Mesh(qRoof.trimGeom, km.cypressDark);
    qtr.position.set(sx, 6.92, halfL);
    campG.add(qtr);
  }
  addBox([9.8, 0.38, 2.8], [0, 4.68, halfL], km.cypressDark);
  addBox([9.8, 0.76, 0.14], [0, 5.24, halfL + 1.34], km.vermilion);
  addBox([2.85, 0.72, 0.14], [0, 5.08, halfL + 1.48], wm.plaqueWu);
  const gateRoof = getCurvedXieshanRoofGeometries(10.6, 4.5, 1.35);
  const grt = new THREE.Mesh(gateRoof.tileGeom, km.greyTile);
  grt.position.set(0, 7.12, halfL);
  campG.add(grt);

  // 4) 四角 + 东西两翼共 6 座高耸原木「瞭望哨楼」与动态巡视弓手
  const sentries = [];
  for (const [cx0, cz0] of [
    [-halfW + 2.8, -halfL + 2.8],
    [halfW - 2.8, -halfL + 2.8],
    [-halfW + 2.8, halfL - 2.8],
    [halfW - 2.8, halfL - 2.8],
    [-halfW + 2.8, 0],
    [halfW - 2.8, 0],
  ]) {
    const dy = 0.06;
    for (const ox of [-1.42, 1.42]) {
      for (const oz of [-1.42, 1.42]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.155, 6.6, 7), km.cypressDark);
        leg.position.set(cx0 + ox * 0.88, dy + 3.2, cz0 + oz * 0.88);
        campG.add(leg);
      }
    }
    addBox([3.5, 0.24, 3.5], [cx0, dy + 5.35, cz0], km.cedarWarm);
    addBox([3.5, 0.84, 0.12], [cx0, dy + 5.86, cz0 + 1.68], wm.palisadeWood);
    addBox([3.5, 0.84, 0.12], [cx0, dy + 5.86, cz0 - 1.68], wm.palisadeWood);
    addBox([0.12, 0.84, 3.5], [cx0 + 1.68, dy + 5.86, cz0], wm.palisadeWood);
    addBox([0.12, 0.84, 3.5], [cx0 - 1.68, dy + 5.86, cz0], wm.palisadeWood);
    const wtRoof = getCurvedXieshanRoofGeometries(5.0, 5.0, 1.42);
    const wtm = new THREE.Mesh(wtRoof.tileGeom, km.greyTile);
    wtm.position.set(cx0, dy + 7.68, cz0);
    campG.add(wtm);

    const sentry = buildSongFigure({ role: 'soldier', scale: 0.96, seed: Math.round(Math.abs(cx + cx0 + cz0)) });
    const baseYaw = cz0 >= 0 ? 0 : Math.PI;
    sentry.position.set(cx0, dy + 5.48, cz0);
    sentry.rotation.y = baseYaw;
    dynCampG.add(sentry);
    sentries.push({ fig: sentry, baseYaw, phase: sentries.length * 1.15 });
  }

  // 5) 校场北端巍峨「点将崇台 + 五开间聚义帅厅 + 13.6m 帥字大纛牙旗 + 聚将夔龙战鼓」
  const rx0 = -6.0, rz0 = -35.5;
  const platH = 2.48;
  addBox([22.4, platH + 0.8, 12.6], [rx0, platH * 0.5 - 0.35, rz0], km.ashlarDark);
  addBox([22.8, 0.26, 13.0], [rx0, platH + 0.06, rz0], km.bluestone);
  addBox([22.4, 0.66, 0.18], [rx0, platH + 0.48, rz0 - 6.2], km.marbleLight);
  for (const sx of [-11.1, 11.1]) {
    addBox([0.18, 0.66, 12.4], [rx0 + sx, platH + 0.48, rz0], km.marbleLight);
  }
  buildSongSteppedApproach(campG, {
    x: rx0,
    z: 0,
    zStart: rz0 + 6.2,
    yStart: platH + 0.14,
    zEnd: rz0 + 11.0,
    yEnd: 0.12,
    width: 5.4,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: km.marbleLight,
  });

  const hallY = platH + 0.18;
  const hallH = 3.65;
  addBox([14.4, hallH, 6.8], [rx0, hallY + hallH * 0.5, rz0 - 1.4], km.whitePlaster);
  for (const px of [-6.8, -3.4, 0, 3.4, 6.8]) {
    for (const pz of [-4.7, 2.0]) {
      if (px === 0 && pz > 0) continue;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, hallH, 8), km.vermilion);
      col.position.set(rx0 + px, hallY + hallH * 0.5, rz0 + pz);
      campG.add(col);
    }
  }
  addMullionedWindowOrDoor(campG, { width: 2.85, height: 2.65, pos: [rx0, hallY + 1.34, rz0 + 2.04], isDoor: true, bays: 4 });
  for (const wxOff of [-4.8, 4.8]) {
    addMullionedWindowOrDoor(campG, { width: 2.05, height: 1.55, pos: [rx0 + wxOff, hallY + 1.85, rz0 + 2.04], isDoor: false, bays: 3 });
  }
  addDougongBracketRow(campG, { x: rx0, z: rz0 - 1.4, width: 14.8, depth: 7.0, y: hallY + hallH + 0.06, countX: 8, countZ: 4, scale: 0.92 });
  const hallRoof = getCurvedXieshanRoofGeometries(17.6, 9.8, 2.25);
  const hrt = new THREE.Mesh(hallRoof.tileGeom, km.greyTile);
  hrt.position.set(rx0, hallY + hallH + 0.24, rz0 - 1.4);
  campG.add(hrt);
  const hrtr = new THREE.Mesh(hallRoof.trimGeom, km.cypressDark);
  hrtr.position.set(rx0, hallY + hallH + 0.24, rz0 - 1.4);
  campG.add(hrtr);
  addBox([1.85, 0.72, 0.12], [rx0, hallY + hallH - 0.28, rz0 + 2.16], wm.plaqueShuai);

  // 台前左右两面巨型朱漆「聚将夔龙战鼓」与擂鼓鼓手
  const drummers = [];
  for (const sx of [-7.8, 7.8]) {
    addBox([1.45, 1.20, 1.02], [rx0 + sx, hallY + 0.60, rz0 + 4.1], km.cypressDark);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 1.15, 14), wm.tentTrimCrimson);
    drum.rotation.x = Math.PI * 0.5;
    drum.position.set(rx0 + sx, hallY + 1.58, rz0 + 4.1);
    campG.add(drum);
    for (const fz of [-0.59, 0.59]) {
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.03, 14), wm.tentCanvas);
      head.rotation.x = Math.PI * 0.5;
      head.position.set(rx0 + sx, hallY + 1.58, rz0 + 4.1 + fz);
      campG.add(head);
    }
    const drummer = buildSongFigure({ role: 'soldier', scale: 1.01, seed: sx < 0 ? 705 : 706 });
    drummer.position.set(rx0 + sx, hallY + 0.04, rz0 + 2.95);
    drummer.rotation.y = 0;
    const sticks = [];
    for (const sideS of [-0.22, 0.22]) {
      const sp = new THREE.Group();
      sp.position.set(sideS, 1.22, 0.18);
      const mallet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.52, 5), km.cedarWarm);
      mallet.rotation.x = Math.PI * 0.42;
      mallet.position.set(0, 0.04, 0.22);
      sp.add(mallet);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.048, 6, 5), wm.tentTrimCrimson);
      tip.position.set(0, 0.09, 0.46);
      sp.add(tip);
      drummer.add(sp);
      sticks.push(sp);
    }
    dynCampG.add(drummer);
    drummers.push({ fig: drummer, sticks, phase: sx < 0 ? 0 : 0.8 });
  }

  // 13.6m 擎天「帥」字牙旗大纛 + 两杆辕门「宋」字门旗 + 点将台东西旌旗
  const animatedBanners = [];
  const addWarBanner = (bx, by, bz, poleH, plaqueMat) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, poleH, 8), km.vermilion);
    mast.position.set(bx, by + poleH * 0.5, bz);
    campG.add(mast);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.48, 6), km.goldTrim);
    finial.position.set(bx, by + poleH + 0.24, bz);
    campG.add(finial);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 2.5, 6), km.goldTrim);
    cross.rotation.z = Math.PI * 0.5;
    cross.position.set(bx + 1.08, by + poleH - 0.48, bz);
    campG.add(cross);

    const flag = new THREE.Mesh(new THREE.BoxGeometry(2.25, 2.95, 0.05), plaqueMat);
    flag.position.set(bx + 1.15, by + poleH - 1.98, bz);
    dynCampG.add(flag);
    animatedBanners.push({ mesh: flag, baseRotY: 0, phase: bx * 0.3 + bz * 0.2 });
  };
  addWarBanner(rx0 + 12.6, 0.15, rz0 + 5.6, 13.6, wm.plaqueShuai);
  addWarBanner(rx0 - 14.2, 0.15, rz0 + 5.6, 11.4, wm.plaqueSong);
  addWarBanner(-8.8, 0.15, halfL + 1.8, 9.4, wm.plaqueSong);
  addWarBanner(8.8, 0.15, halfL + 1.8, 9.4, wm.plaqueSong);

  // 台上主帅与四名持戟带甲亲卫
  const general = buildSongFigure({ role: 'scholar', scale: 1.08, seed: 701 });
  general.position.set(rx0, hallY + 0.04, rz0 + 4.2);
  dynCampG.add(general);
  const guards = [];
  for (const gx of [-3.6, -1.8, 1.8, 3.6]) {
    const guard = buildSongFigure({ role: 'soldier', scale: 1.03, seed: 710 + Math.round(gx * 3) });
    guard.position.set(rx0 + gx, hallY + 0.04, rz0 + 4.5);
    dynCampG.add(guard);
    guards.push({ fig: guard, baseX: rx0 + gx, phase: gx });
  }

  // 6) 校场中央三军动态演武大阵（共 66 名甲士 + 督操都头 + 巡营卫队，彻底告别木头桩子！）：
  //    A. 36名北宋步人甲长枪重盾方阵（6排 × 6列，齐步刺枪突刺演武）
  const rg = getDynamicRigGeometries();
  const spearTroopers = [];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const sx = -26.5 + col * 3.5;
      const sz = -17.5 + row * 3.8;
      const trooper = buildSongFigure({ role: 'soldier', scale: 1.0, seed: 800 + row * 7 + col });
      trooper.position.set(sx, 0.18, sz);
      trooper.rotation.y = Math.PI;
      const spearGrp = new THREE.Group();
      spearGrp.position.set(0.32, 1.15, -0.08);
      trooper.add(spearGrp);
      const spear = new THREE.Mesh(rg.spearShaft, km.cedarWarm);
      spear.position.set(0, 0.45, 0);
      spearGrp.add(spear);
      const spearHead = new THREE.Mesh(rg.spearHead, wm.steelBlade);
      spearHead.position.set(0, 2.23, 0);
      spearGrp.add(spearHead);
      const tassel = new THREE.Mesh(rg.spearTassel, wm.redTassel);
      tassel.position.set(0, 1.95, 0);
      spearGrp.add(tassel);
      let shield = null;
      if (row < 2) {
        shield = new THREE.Mesh(rg.shieldBox, wm.shieldFace);
        shield.position.set(-0.30, 0.88, -0.24);
        shield.rotation.x = -0.14;
        const boss = new THREE.Mesh(rg.shieldBoss, wm.steelBlade);
        boss.position.set(0, 0.04, -0.03);
        shield.add(boss);
        trooper.add(shield);
      }
      dynCampG.add(trooper);
      spearTroopers.push({ fig: trooper, spearGrp, shield, baseX: sx, baseZ: sz, row, col });
    }
  }
  //    B. 18名北宋「神臂弓弩手」三叠轮射方阵（3排 × 6列，蹲装·起立·举弩·齐射飞矢！）
  const crossbowTroopers = [];
  const crossbowBolts = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 6; col++) {
      const sx = -1.5 + col * 3.2;
      const sz = -15.5 + row * 3.8;
      const crossbowman = buildSongFigure({ role: 'soldier', scale: 0.99, seed: 850 + row * 9 + col });
      crossbowman.position.set(sx, 0.18, sz);
      crossbowman.rotation.y = Math.PI;
      const bowGrp = new THREE.Group();
      bowGrp.position.set(0.18, 1.16, 0.32);
      crossbowman.add(bowGrp);
      const stock = new THREE.Mesh(rg.xbowStock, km.cypressDark);
      bowGrp.add(stock);
      const prod = new THREE.Mesh(rg.xbowProd, km.cedarWarm);
      prod.position.set(0, 0.02, 0.36);
      bowGrp.add(prod);
      const str = new THREE.Mesh(rg.xbowString, wm.ropeBinding);
      str.rotation.z = Math.PI * 0.5;
      str.position.set(0, 0.04, 0.12);
      bowGrp.add(str);
      dynCampG.add(crossbowman);
      crossbowTroopers.push({ fig: crossbowman, bowGrp, baseX: sx, baseZ: sz, row, col });
      if (row === 0) {
        const bolt = new THREE.Group();
        const shaft = new THREE.Mesh(rg.boltShaft, km.cedarWarm);
        shaft.rotation.x = Math.PI * 0.5;
        bolt.add(shaft);
        const tip = new THREE.Mesh(rg.boltTip, wm.steelBlade);
        tip.rotation.x = -Math.PI * 0.5;
        tip.position.z = -0.38;
        bolt.add(tip);
        bolt.position.set(sx, 1.36, sz - 0.8);
        dynCampG.add(bolt);
        crossbowBolts.push({ mesh: bolt, baseX: sx, startZ: sz - 0.8, col });
      }
    }
  }
  //    C. 12名斩马大刀与画戟突击队（2排 × 6列，挥斩劈刺演武）+ 两名往返巡阅督操都头 + 四人巡营卫队
  const halberdiers = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const sx = -16.5 + col * 3.8;
      const sz = 8.5 + row * 4.0;
      const halberdier = buildSongFigure({ role: 'soldier', scale: 1.02, seed: 890 + row * 7 + col });
      halberdier.position.set(sx, 0.18, sz);
      halberdier.rotation.y = Math.PI;
      const halberdGrp = new THREE.Group();
      halberdGrp.position.set(0.32, 1.12, -0.04);
      halberdier.add(halberdGrp);
      const pole = new THREE.Mesh(rg.halberdPole, km.cypressDark);
      pole.position.set(0, 0.32, 0);
      halberdGrp.add(pole);
      const blade = new THREE.Mesh(rg.halberdBlade, wm.steelBlade);
      blade.position.set(0.03, 1.86, 0);
      halberdGrp.add(blade);
      const cresc = new THREE.Mesh(rg.halberdCrescent, wm.steelBlade);
      cresc.position.set(-0.08, 1.78, 0);
      halberdGrp.add(cresc);
      const tassel = new THREE.Mesh(rg.spearTassel, wm.redTassel);
      tassel.position.set(0, 1.56, 0);
      halberdGrp.add(tassel);
      dynCampG.add(halberdier);
      halberdiers.push({ fig: halberdier, halberdGrp, baseX: sx, baseZ: sz, row, col });
    }
  }
  const drillMasters = [];
  for (const [mx, mz, myaw, msd, spanZ] of [[-5.0, -5.5, -Math.PI * 0.5, 888, 9.5], [16.8, -6.5, Math.PI * 0.5, 889, 8.5]]) {
    const dm = buildAnimatedSongWalker({ role: 'bailiff', carrying: false, hat: false, scale: 1.05, seed: msd });
    dm.group.position.set(mx, 0.18, mz);
    dm.group.rotation.y = myaw;
    dynCampG.add(dm.group);
    drillMasters.push({ ...dm, baseX: mx, baseZ: mz, spanZ, phase: msd * 0.1 });
  }
  // 辕门中轴御道 4 人列队巡营甲士（自校场南端 z = -12 经辕门门洞巡行至护门月台 z = 54）
  const campPatrol = [];
  for (let p = 0; p < 4; p++) {
    const pw = buildAnimatedSongWalker({ role: 'soldier', carrying: false, hat: false, scale: 1.01, seed: 960 + p * 7 });
    pw.group.position.set(p % 2 === 0 ? -0.85 : 0.85, 0.18, 18.0 + Math.floor(p / 2) * 2.4);
    dynCampG.add(pw.group);
    campPatrol.push({
      ...pw,
      laneX: p % 2 === 0 ? -0.85 : 0.85,
      zOffset: Math.floor(p / 2) * 2.4,
    });
  }

  // 校场西侧六架十八般兵器架 + 演武石锁排
  for (const wz of [-16.0, -10.5, -5.0, 0.5, 6.0, 11.5]) {
    addWeaponRack(campG, -31.5, 0.18, wz, Math.PI * 0.5, wm, km);
  }

  // 7) 西北区后勤重地：五开间砖木「軍器庫」(-44, -32) + 双座高脚圆廪「軍糧倉」(-44, -13 & -1)（严格位于排栅内！）
  {
    const ax = -44.0, az = -32.0;
    const armory = new THREE.Group();
    armory.position.set(ax, 0.14, az);
    armory.rotation.y = Math.PI * 0.5; // 面朝东侧大校场
    campG.add(armory);
    addBox([15.6, 0.42, 8.6], [0, 0.21, 0], km.ashlarDark, armory);
    addBox([14.4, 3.35, 7.2], [0, 0.42 + 1.68, 0], km.whitePlaster, armory);
    for (const px of [-6.6, -2.2, 2.2, 6.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 3.35, 8), km.cypressDark);
      col.position.set(px, 0.42 + 1.68, 3.68);
      armory.add(col);
    }
    addMullionedWindowOrDoor(armory, { width: 2.45, height: 2.35, pos: [0, 1.60, 3.64], isDoor: true, bays: 4 });
    for (const wxOff of [-4.4, 4.4]) {
      addMullionedWindowOrDoor(armory, { width: 1.75, height: 1.35, pos: [wxOff, 2.05, 3.64], isDoor: false, bays: 3 });
    }
    addBox([2.45, 0.62, 0.12], [0, 3.38, 3.82], wm.plaqueJunqi, armory);
    const armRoof = getCurvedXuanshanRoofGeometries(16.8, 9.2, 1.68);
    const art = new THREE.Mesh(armRoof.tileGeom, km.greyTile);
    art.position.set(0, 3.82, 0);
    armory.add(art);

    // 两座宋制防潮高台圆廪「軍糧倉」（夯土青砖圆仓身 + 攒尖瓦顶 + 透气风楼 + 粮袋垛）
    for (const [gz, gIdx] of [[-14.5, 0], [-2.5, 1]]) {
      const gx = -44.0;
      const gran = new THREE.Group();
      gran.position.set(gx, 0.14, gz);
      gran.rotation.y = Math.PI * 0.5;
      campG.add(gran);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.9, 0.62, 14), km.ashlarDark);
      plinth.position.y = 0.31;
      gran.add(plinth);
      const drumWall = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.25, 3.35, 16), wm.commandTentCloth);
      drumWall.position.y = 0.62 + 1.68;
      drumWall.castShadow = true;
      drumWall.receiveShadow = true;
      gran.add(drumWall);
      for (let rib = 0; rib < 8; rib++) {
        const ra = (rib / 8) * TAU;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.38, 0.14), km.cypressDark);
        post.position.set(Math.cos(ra) * 4.20, 0.62 + 1.68, Math.sin(ra) * 4.20);
        gran.add(post);
      }
      addBox([1.25, 1.85, 0.18], [0, 1.56, 4.22], km.cypressDark, gran);
      if (gIdx === 0) {
        addBox([2.15, 0.56, 0.12], [0, 3.18, 4.34], wm.plaqueJunliang, gran);
      }
      const coneRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.85, outerR: 5.45, rise: 1.95, cornerLift: 0.22, radialSegs: 6 });
      const crm = new THREE.Mesh(coneRoof, km.greyTile);
      crm.position.y = 3.96;
      gran.add(crm);
      const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.92, 0.68, 8), km.cypressDark);
      vent.position.y = 5.42;
      gran.add(vent);
      const capRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.10, outerR: 1.48, rise: 0.72, cornerLift: 0.14, radialSegs: 4 });
      const capM = new THREE.Mesh(capRoof, km.greyTile);
      capM.position.y = 5.75;
      gran.add(capM);
    }
  }

  // 8) 西南隅：八道「挡土墙草靶大射圃」+ 5名挽弓习射弓手与飞矢破空动画（靶后设夯土护墙，绝不射穿寨栅！）
  addBox([32.0, 2.55, 1.65], [-31.0, 1.32, 42.8], wm.paradeSand);
  addBox([32.4, 0.36, 1.95], [-31.0, 0.22, 42.8], km.ashlarDark);
  const archers = [];
  const flyingArrows = [];
  for (let t = 0; t < 8; t++) {
    const tx = -44.5 + t * 3.85;
    const tz = 40.6;
    addBox([0.12, 1.82, 0.12], [tx, 0.95, tz + 0.35], km.cypressDark);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 16), wm.archeryTarget);
    disc.rotation.x = Math.PI * 0.5 - 0.12;
    disc.position.set(tx, 1.42, tz);
    campG.add(disc);
    if (t % 2 === 0 || t === 3 || t === 5) {
      const archer = buildSongFigure({ role: 'soldier', scale: 0.99, seed: 910 + t });
      archer.position.set(tx, 0.18, 25.5);
      archer.rotation.y = 0;
      const bow = new THREE.Mesh(rg.bowTorus, km.cedarWarm);
      bow.position.set(0.18, 1.24, 0.30);
      bow.rotation.y = Math.PI * 0.5;
      archer.add(bow);
      dynCampG.add(archer);
      archers.push({ fig: archer, bow, tx, phase: archers.length * 0.37 });

      const arrow = new THREE.Group();
      const shaft = new THREE.Mesh(rg.arrowShaft, km.cedarWarm);
      shaft.rotation.x = Math.PI * 0.5;
      arrow.add(shaft);
      const head = new THREE.Mesh(rg.boltTip, wm.steelBlade);
      head.rotation.x = Math.PI * 0.5;
      head.position.z = 0.44;
      arrow.add(head);
      const fletch = new THREE.Mesh(rg.arrowFletch, wm.redTassel);
      fletch.rotation.x = Math.PI * 0.5;
      fletch.position.z = -0.36;
      arrow.add(fletch);
      arrow.position.set(tx, 1.42, 26.0);
      dynCampG.add(arrow);
      flyingArrows.push({ mesh: arrow, tx, startZ: 25.9, endZ: 40.48, phase: flyingArrows.length * 0.37 });
    }
  }

  // 9) 营盘东区：2座中军参谋大帐 + 18座宋军连营行军布帐（三列严整营街）+ 4处炊事篝火铁锅
  addSongArmyTent(campG, 29.0, 0.12, -36.5, 0, true, wm, km);
  addSongArmyTent(campG, 44.5, 0.12, -36.5, 0, true, wm, km);
  for (let r = 0; r < 6; r++) {
    const tz = -23.5 + r * 6.8;
    addSongArmyTent(campG, 22.8, 0.12, tz, Math.PI * 0.5, false, wm, km);
    addSongArmyTent(campG, 35.8, 0.12, tz, -Math.PI * 0.5, false, wm, km);
    addSongArmyTent(campG, 47.6, 0.12, tz, -Math.PI * 0.5, false, wm, km);
  }
  for (const [fx, fz] of [[29.2, -16.8], [29.2, 3.6], [41.8, -10.0], [41.8, 10.4]]) {
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.65, 5), wm.ironDark);
      pole.position.set(fx + Math.cos(a) * 0.36, 0.78, fz + Math.sin(a) * 0.36);
      pole.rotation.z = Math.cos(a) * 0.28;
      pole.rotation.x = -Math.sin(a) * 0.28;
      campG.add(pole);
    }
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8, 0, TAU, Math.PI * 0.35, Math.PI * 0.65), wm.ironDark);
    pot.position.set(fx, 0.72, fz);
    campG.add(pot);
    const ember = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.24, 7), wm.emberGlow);
    ember.position.set(fx, 0.22, fz);
    campG.add(ember);
  }

  // 10) 东南隅：木栏围合「御马苑牧马场」+ 七开间披檐战马厩 + 饮马木槽 + 10匹动态北宋战马 + 巡视圉人马夫
  const stableHorses = [];
  const paddockHorses = [];
  let groomWalker = null;
  {
    const pxMin = 19.5, pxMax = 51.5, pzMin = 21.5, pzMax = 44.5;
    const sx0 = 35.5, sz0 = 40.8;
    // 牧马苑原木横栏围场（北面留 4.6m 牵马敞口）
    for (let x = pxMin; x <= pxMax; x += 3.2) {
      if (Math.abs(x - sx0) > 2.4) addBox([0.14, 1.18, 0.14], [x, 0.65, pzMin], wm.palisadeWood);
      addBox([0.14, 1.18, 0.14], [x, 0.65, pzMax], wm.palisadeWood);
    }
    for (let z = pzMin + 3.2; z < pzMax; z += 3.2) {
      addBox([0.14, 1.18, 0.14], [pxMin, 0.65, z], wm.palisadeWood);
      addBox([0.14, 1.18, 0.14], [pxMax, 0.65, z], wm.palisadeWood);
    }
    for (const ry of [0.52, 0.98]) {
      addBox([13.2, 0.09, 0.09], [pxMin + 6.6, ry, pzMin], wm.ropeBinding);
      addBox([13.2, 0.09, 0.09], [pxMax - 6.6, ry, pzMin], wm.ropeBinding);
      addBox([pxMax - pxMin, 0.09, 0.09], [sx0, ry, pzMax], wm.ropeBinding);
      addBox([0.09, 0.09, pzMax - pzMin], [pxMin, ry, (pzMin + pzMax) * 0.5], wm.ropeBinding);
      addBox([0.09, 0.09, pzMax - pzMin], [pxMax, ry, (pzMin + pzMax) * 0.5], wm.ropeBinding);
    }

    // 长廊披檐战马厩
    addBox([23.6, 0.18, 5.6], [sx0, 0.12, sz0], km.bluestone);
    for (const px of [-10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8]) {
      for (const pz of [-2.4, 2.4]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.95, 7), km.cypressDark);
        col.position.set(sx0 + px, 1.56, sz0 + pz);
        campG.add(col);
      }
    }
    const stableRoof = getCurvedXuanshanRoofGeometries(25.2, 6.8, 1.28);
    const srt = new THREE.Mesh(stableRoof.tileGeom, km.greyTile);
    srt.position.set(sx0, 3.08, sz0);
    campG.add(srt);
    addBox([19.6, 0.50, 0.72], [sx0, 0.38, sz0 - 1.65], km.cedarWarm);
    for (let h = 0; h < 6; h++) {
      const horse = buildSculptedWarhorse({ wm, seed: h + 1, saddled: h % 2 === 0 });
      horse.position.set(sx0 - 8.8 + h * 3.5, 0.18, sz0 + 0.18);
      horse.rotation.y = Math.PI + (h % 2 === 0 ? 0.08 : -0.08);
      dynCampG.add(horse);
      stableHorses.push({ horse, phase: h * 1.15 });
    }
    // 牧场内环绕跑马圈信步小跑的 4 匹骏马 + 往返饲马圉人
    for (let k = 0; k < 4; k++) {
      const hsd = 11 + k;
      const freeHorse = buildSculptedWarhorse({ wm, seed: hsd, saddled: k === 0 });
      freeHorse.position.set(35.5, 0.14, 29.5);
      dynCampG.add(freeHorse);
      paddockHorses.push({
        horse: freeHorse,
        phase: (k / 4) * TAU,
        speed: 0.38 + (k % 2) * 0.06,
        rx: 10.6 - (k % 2) * 1.8,
        rz: 3.8 - (k % 2) * 0.6,
      });
    }
    groomWalker = buildAnimatedSongWalker({ role: 'soldier', carrying: false, hat: false, scale: 0.98, seed: 945 });
    groomWalker.group.position.set(35.5, 0.14, 36.2);
    dynCampG.add(groomWalker.group);
  }

  const pushLocalCollider = (lx, lz, w, d, minY, maxY) => {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hw = (w * c + d * s) * 0.5;
    const hd = (w * s + d * c) * 0.5;
    const [wx, wz] = toWorld(lx, lz);
    colliders?.push({
      type: 'box',
      min: [wx - hw, baseY + minY, wz - hd],
      max: [wx + hw, baseY + maxY, wz + hd],
    });
  };
  // 整座大营校场高台与护门月台实体地面碰撞盒（根除低飞或落足时穿入大营地坪下方原坡面的穿模！）
  pushLocalCollider(0, 0, halfW * 2 + 0.8, halfL * 2 + 0.8, -campSkirtH, 0.12);
  pushLocalCollider(0, halfL + 3.8, 34.2, 7.8, -apronDrop, 0.10);
  // 营寨四周原木排栅碰撞体（南门中央留 9.2m 通道供主角出入）
  pushLocalCollider(0, -halfL, halfW * 2, 1.2, -0.5, 3.8);
  pushLocalCollider(-halfW, 0, 1.2, halfL * 2, -0.5, 3.8);
  pushLocalCollider(halfW, 0, 1.2, halfL * 2, -0.5, 3.8);
  pushLocalCollider(-(halfW + 5.6) * 0.5, halfL, halfW - 5.6, 1.2, -0.5, 3.8);
  pushLocalCollider((halfW + 5.6) * 0.5, halfL, halfW - 5.6, 1.2, -0.5, 3.8);
  // 辕门双阙谯楼与跨门复道（门洞下方留空可通行，两侧阙台与上方城楼阻挡穿模）
  pushLocalCollider(-6.8, halfL, 4.8, 4.6, -0.5, 8.6);
  pushLocalCollider(6.8, halfL, 4.8, 4.6, -0.5, 8.6);
  pushLocalCollider(0, halfL, 10.6, 4.5, 4.4, 8.6);
  // 6座四角与两翼瞭望哨楼
  for (const [cx0, cz0] of [
    [-halfW + 2.8, -halfL + 2.8],
    [halfW - 2.8, -halfL + 2.8],
    [-halfW + 2.8, halfL - 2.8],
    [halfW - 2.8, halfL - 2.8],
    [-halfW + 2.8, 0],
    [halfW - 2.8, 0],
  ]) {
    pushLocalCollider(cx0, cz0, 3.6, 3.6, -0.2, 8.8);
  }
  // 北端聚义帅厅与点将崇台
  pushLocalCollider(rx0, rz0 - 1.4, 15.2, 7.6, 0, 9.2);
  pushLocalCollider(rx0, rz0, 22.8, 13.0, -0.8, platH + 0.12);
  // 军器库与两座军粮圆廪
  pushLocalCollider(-44.0, -32.0, 8.8, 15.8, -0.2, 5.8);
  pushLocalCollider(-44.0, -14.5, 9.4, 9.4, -0.2, 6.4);
  pushLocalCollider(-44.0, -2.5, 9.4, 9.4, -0.2, 6.4);
  // 射圃挡土护墙
  pushLocalCollider(-31.0, 42.8, 32.4, 2.0, -0.2, 2.9);
  // 东区中军大帐与18座行军营帐
  pushLocalCollider(29.0, -36.5, 7.4, 7.4, -0.2, 4.8);
  pushLocalCollider(44.5, -36.5, 7.4, 7.4, -0.2, 4.8);
  for (let r = 0; r < 6; r++) {
    const tz = -23.5 + r * 6.8;
    pushLocalCollider(22.8, tz, 4.4, 4.4, -0.2, 3.3);
    pushLocalCollider(35.8, tz, 4.4, 4.4, -0.2, 3.3);
    pushLocalCollider(47.6, tz, 4.4, 4.4, -0.2, 3.3);
  }
  // 东南隅战马厩
  pushLocalCollider(35.5, 40.8, 24.0, 6.0, -0.2, 4.4);

  function update(_dt, t) {
    // 1) 旌旗猎猎迎风招展
    for (const b of animatedBanners) {
      b.mesh.rotation.y = b.baseRotY + Math.sin(t * 2.2 + b.phase) * 0.16;
      b.mesh.rotation.z = Math.cos(t * 2.9 + b.phase) * 0.04;
    }
    // 2) 点将台双夔龙大鼓鼓手激昂擂鼓 + 主帅顾盼挥斥 + 亲卫肃立微动
    for (const d of drummers) {
      const beat = t * 7.2 + d.phase;
      d.fig.rotation.x = Math.sin(beat * 2) * 0.08;
      d.sticks[0].rotation.x = Math.sin(beat) * 0.55;
      d.sticks[1].rotation.x = -Math.sin(beat) * 0.55;
    }
    general.rotation.y = Math.sin(t * 0.75) * 0.24;
    for (const g of guards) {
      g.fig.rotation.y = Math.sin(t * 0.9 + g.phase) * 0.12;
    }
    // 3) 6座哨楼弓手左右巡视戒备
    for (const s of sentries) {
      s.fig.rotation.y = s.baseYaw + Math.sin(t * 0.68 + s.phase) * 0.52;
    }
    // 4) 36名步人甲长枪方阵：随鼓点齐步突刺演武（弓步前冲 + 挺枪猛刺 + 前排架盾）
    for (const st of spearTroopers) {
      const ph = t * 2.8 - st.row * 0.28 + (st.col % 2) * 0.08;
      const wave = Math.sin(ph);
      const lunge = Math.max(0, wave);
      st.fig.position.z = st.baseZ - lunge * 0.34;
      st.fig.position.y = 0.18 + Math.abs(wave) * 0.03;
      st.fig.rotation.x = lunge * 0.14;
      st.spearGrp.position.z = -0.08 + lunge * 0.52;
      st.spearGrp.rotation.x = -0.22 - lunge * 0.62;
      if (st.shield) {
        st.shield.position.z = -0.24 - lunge * 0.12;
        st.shield.rotation.x = -0.14 + lunge * 0.10;
      }
    }
    // 5) 18名神臂弓弩手三叠轮射（蹲装·起立·举弩·发射后坐 + 6支破空弩矢飞掠校场）
    for (const cb of crossbowTroopers) {
      const cyc = (t * 0.72 + cb.row * 0.333) % 1;
      if (cyc < 0.35) {
        // 蹲姿踏张上弦
        const u = Math.sin((cyc / 0.35) * Math.PI);
        cb.fig.position.y = 0.18 - u * 0.16;
        cb.fig.position.z = cb.baseZ;
        cb.fig.rotation.x = u * 0.24;
        cb.bowGrp.rotation.x = 0.35 * u;
      } else if (cyc < 0.78) {
        // 挺身平端瞄准
        cb.fig.position.y = 0.18;
        cb.fig.position.z = cb.baseZ;
        cb.fig.rotation.x = -0.05;
        cb.bowGrp.rotation.x = -0.08;
      } else {
        // 齐射微震后坐
        const rec = Math.sin(((cyc - 0.78) / 0.22) * Math.PI);
        cb.fig.position.y = 0.18;
        cb.fig.position.z = cb.baseZ + rec * 0.14;
        cb.fig.rotation.x = -0.12 * rec;
        cb.bowGrp.rotation.x = -0.18 * rec;
      }
    }
    for (const bolt of crossbowBolts) {
      const bFrac = (t * 1.45 + bolt.col * 0.14) % 1;
      bolt.mesh.position.z = THREE.MathUtils.lerp(bolt.startZ, -29.5, bFrac);
      bolt.mesh.position.y = 1.36 + Math.sin(bFrac * Math.PI) * 0.55;
      bolt.mesh.rotation.x = -Math.cos(bFrac * Math.PI) * 0.12;
    }
    // 6) 12名斩马大刀画戟突击队：旋身劈砍演武
    for (const hb of halberdiers) {
      const ph = t * 2.35 + hb.col * 0.45 + hb.row * 0.9;
      const s = Math.sin(ph), c = Math.cos(ph);
      hb.fig.position.x = hb.baseX + s * 0.22;
      hb.fig.position.z = hb.baseZ - Math.max(0, c) * 0.26;
      hb.fig.rotation.y = Math.PI + s * 0.42;
      hb.halberdGrp.rotation.x = -0.35 + c * 0.68;
      hb.halberdGrp.rotation.z = s * 0.45;
    }
    // 7) 两名督操都头沿阵侧平滑半圆回转巡视 + 4名辕门卫队沿御道平滑环路齐步巡逻（杜绝 180° 瞬间硬翻！）
    const sampleZStadium = (cx, cz, halfSpan, laneR, dist) => {
      const straight = Math.max(2.0, halfSpan * 2);
      const arc = Math.PI * laneR;
      const loop = straight * 2 + arc * 2;
      const s = ((dist % loop) + loop) % loop;
      if (s <= straight) {
        return { x: cx + laneR, z: cz - halfSpan + s, yaw: 0 };
      }
      if (s <= straight + arc) {
        const th = ((s - straight) / arc) * Math.PI;
        return { x: cx + laneR * Math.cos(th), z: cz + halfSpan + laneR * Math.sin(th), yaw: -th };
      }
      if (s <= straight * 2 + arc) {
        return { x: cx - laneR, z: cz + halfSpan - (s - straight - arc), yaw: Math.PI };
      }
      const th = ((s - straight * 2 - arc) / arc) * Math.PI;
      return { x: cx - laneR * Math.cos(th), z: cz - halfSpan - laneR * Math.sin(th), yaw: Math.PI - th };
    };
    for (const dm of drillMasters) {
      const p = sampleZStadium(dm.baseX, dm.baseZ, dm.spanZ, 0.72, t * 1.35 + dm.phase * 8.0);
      dm.group.position.set(p.x, 0.18, p.z);
      dm.group.rotation.y = p.yaw;
      const swing = Math.sin(t * 4.2 + dm.phase) * 0.36;
      dm.leftLeg.rotation.x = swing;
      dm.rightLeg.rotation.x = -swing;
      dm.leftArm.rotation.x = -swing * 0.6;
      dm.rightArm.rotation.x = -0.28 + swing * 0.2;
    }
    campPatrol.forEach((pw, idx) => {
      const p = sampleZStadium(pw.laneX, 19.0, 31.0, 0.85, t * 1.48 - pw.zOffset);
      pw.group.position.set(p.x, 0.18, p.z);
      pw.group.rotation.y = p.yaw;
      const swing = Math.sin(t * 4.6 + idx * 0.8) * 0.38;
      pw.leftLeg.rotation.x = swing;
      pw.rightLeg.rotation.x = -swing;
      pw.leftArm.rotation.x = -swing * 0.6;
      pw.rightArm.rotation.x = -0.28 + swing * 0.15;
    });
    // 8) 西南射圃 5 名弓手挽弓齐射 + 5 支羽箭抛物线破空钉入草靶红心！
    for (let i = 0; i < archers.length; i++) {
      const ar = archers[i];
      const arrow = flyingArrows[i];
      const u = (t * 0.68 + ar.phase) % 1;
      const draw = u < 0.35 ? (u / 0.35) : (u < 0.45 ? 1 - (u - 0.35) * 10 : 0);
      ar.fig.rotation.y = draw * 0.18;
      ar.bow.position.z = 0.30 + draw * 0.08;
      if (u < 0.35) {
        // 搭箭引弓阶段
        arrow.mesh.position.set(ar.tx + 0.16, 1.42, ar.startZ - draw * 0.22);
        arrow.mesh.rotation.set(0, 0, 0);
      } else if (u < 0.82) {
        // 羽箭离弦抛物线飞向草靶
        const f = (u - 0.35) / 0.47;
        const curZ = THREE.MathUtils.lerp(ar.startZ, arrow.endZ, f);
        const curY = 1.42 + Math.sin(f * Math.PI) * 1.18;
        arrow.mesh.position.set(ar.tx, curY, curZ);
        arrow.mesh.rotation.set(-Math.cos(f * Math.PI) * 0.22, 0, 0);
      } else {
        // 钉入靶心微颤
        arrow.mesh.position.set(ar.tx, 1.42, arrow.endZ);
        arrow.mesh.rotation.set(0.05, 0, 0);
      }
    }
    // 9) 东南御马苑：马厩 6 匹战马低头饮水甩尾 + 牧场 4 匹骏马环场小跑 + 圉人往返巡视
    for (const sh of stableHorses) {
      const ud = sh.horse.userData;
      if (ud?.neckPivot) ud.neckPivot.rotation.x = Math.sin(t * 1.6 + sh.phase) * 0.22 + 0.10;
      if (ud?.tailPivot) ud.tailPivot.rotation.z = Math.sin(t * 3.4 + sh.phase) * 0.28;
    }
    for (const ph of paddockHorses) {
      const ang = t * ph.speed + ph.phase;
      const hx = 35.5 + Math.cos(ang) * ph.rx;
      const hz = 29.8 + Math.sin(ang) * ph.rz;
      const dx = -Math.sin(ang) * ph.rx * ph.speed;
      const dz = Math.cos(ang) * ph.rz * ph.speed;
      const gait = t * 7.8 + ph.phase * 3.0;
      ph.horse.position.set(hx, 0.14 + Math.abs(Math.sin(gait)) * 0.06, hz);
      ph.horse.rotation.y = Math.atan2(dx, dz);
      const ud = ph.horse.userData;
      if (ud?.legPivots?.length === 4) {
        const s = Math.sin(gait) * 0.48;
        ud.legPivots[0].rotation.x = s;
        ud.legPivots[1].rotation.x = -s;
        ud.legPivots[2].rotation.x = -s;
        ud.legPivots[3].rotation.x = s;
      }
      if (ud?.neckPivot) ud.neckPivot.rotation.x = Math.cos(gait * 2) * 0.14 - 0.08;
      if (ud?.tailPivot) {
        ud.tailPivot.rotation.x = 0.24 + Math.sin(gait * 2) * 0.14;
        ud.tailPivot.rotation.z = Math.cos(gait) * 0.18;
      }
    }
    if (groomWalker) {
      const gAng = t * 0.42;
      groomWalker.group.position.set(35.5 + Math.sin(gAng) * 7.5, 0.14, 36.6);
      groomWalker.group.rotation.y = Math.cos(gAng) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      const gs = Math.sin(t * 3.8) * 0.32;
      groomWalker.leftLeg.rotation.x = gs;
      groomWalker.rightLeg.rotation.x = -gs;
      groomWalker.leftArm.rotation.x = -gs * 0.5;
      groomWalker.rightArm.rotation.x = gs * 0.5;
    }
  }

  return { id, name, cx, cz, halfW, halfL, animatedBanners, update };
}


// ============================================================================
// 8. 三座大城郊外禁厢驻泊大营规格（116m × 100m，严格对齐地形平整台地！）
// ============================================================================
export const MILITARY_CAMP_SPECS = Object.freeze([
  {
    id: 'qingxi-camp',
    name: '清溪禁厢演武大营',
    cx: 112,
    cz: 1114,
    yaw: 0, // 严格坐北朝南（北中军帅帐、南开辕门），军道顺营东缓坡北接清溪南门御道！
    roadToCity: [[112, 1176], [176, 1170], [178, 1054], [126.8, 1014]],
  },
  {
    id: 'jinxi-camp',
    name: '平江水陆驻泊大营',
    cx: 4736,
    cz: 1010,
    yaw: 0, // 严格坐北朝南，南出辕门绕营西平坦军道直抵锦溪东门护城河石桥！
    roadToCity: [[4736, 1072], [4672, 1068], [4650, 1010], [4619, 1010]],
  },
  {
    id: 'yunshuo-camp',
    name: '朔方神武大营',
    cx: -2836,
    cz: -1596,
    yaw: 0, // 严格坐北朝南，南出辕门循 13.85m 平整军台东接云朔「镇西门」城洞！
    roadToCity: [[-2836, -1534], [-2772, -1542], [-2761, -1596], [-2740, -1596]],
  },
]);

// ============================================================================
// 8b. 全卷水岸「江南拂水垂柳」批量实例化系统（环绕扩建后的烟雨翠湖、翠微内湖、燕子坞三岛与书院门庭！）
// ============================================================================
export function buildWorldWeepingWillows({ dynamicGroup, groundAt, wm }) {
  const wg = getWonderGeometries();
  const candidates = [];

  // 1) 锦溪州城有机多湾「烟雨翠湖」弧形柳堤外缘 + 双湖心洲 + 中央有机莲叶「水心荡」四隅
  const [lakeCx, lakeCz] = JINXI_INNER_LAKE_CENTER;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const [ex, ez] = evalJinxiInnerLakePt(a);
    const dx = ex - lakeCx, dz = ez - lakeCz;
    const len = Math.hypot(dx, dz) || 1;
    // 沿湖岸外法线退后 3.2m 植于石堤陆侧，垂柳柔丝自然低垂拂水！
    const wx = ex + (dx / len) * 3.2;
    const wz = ez + (dz / len) * 3.2;
    candidates.push([wx, wz, ex - (dx / len) * 8.0, ez - (dz / len) * 8.0, 1.06]);
  }
  candidates.push(
    [4241.5, 1104.5, 4230.0, 1104.5, 0.96],
    [4258.5, 1107.5, 4270.0, 1107.5, 0.98],
    [4315.5, 1162.5, 4305.0, 1162.5, 0.94],
    [4328.5, 1165.5, 4338.0, 1165.5, 0.94],
  );
  for (const [wx, wz] of [[4335.0, 989.5], [4385.0, 989.5], [4335.0, 1030.5], [4385.0, 1030.5]]) {
    candidates.push([wx, wz, 4360.0, 1010.0, 1.12]);
  }
  // 2) 锦溪州城五纵蜿蜒曲水河岸垂柳（严格贴合 evalJinxiLongCanalX 曲线水际！）
  for (let k = 0; k < 5; k++) {
    for (let zp = 832; zp <= 1188; zp += 24) {
      const cxK = evalJinxiLongCanalX(k, zp);
      if (cxK >= 4202 && cxK <= 4350 && zp >= 1072 && zp <= 1198) continue;
      const hwK = evalJinxiLongCanalHalfW(k, zp);
      for (const side of [-1, 1]) {
        const wx = cxK + side * (hwK + 2.5);
        const wz = zp + (side > 0 ? 4 : -4);
        candidates.push([wx, wz, cxK, zp, 0.96]);
      }
    }
  }
  // 3) 清溪县城扩建后「翠微内湖」(83.5..128.5, 902.5..959.5) 环湖石岸与湖心洲 + 穿城清溪两岸垂柳
  for (const xp of [90, 106, 122]) {
    candidates.push([xp, 898.8, xp, 908.0, 1.04]);
    candidates.push([xp, 963.2, xp, 954.0, 1.04]);
  }
  for (const zp of [912, 931, 950]) {
    candidates.push([79.8, zp, 89.0, zp, 1.02]);
    candidates.push([132.2, zp, 123.0, zp, 1.02]);
  }
  candidates.push([100.2, 929.5, 91.0, 929.5, 0.90], [108.5, 932.5, 118.0, 932.5, 0.90]);
  for (let xp = 92; xp <= 264; xp += 24) {
    if (Math.abs(xp - 178) < 15 || Math.abs(xp - 122) < 12 || Math.abs(xp - 234) < 12) continue;
    candidates.push([xp, 829.2, xp, 840.0, 0.98]);
    candidates.push([xp + 8, 850.8, xp + 8, 840.0, 0.98]);
  }
  // 4) 姑苏燕子坞 · 参合庄三岛水岸与白鹿松风书院迎江门庭垂柳
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    candidates.push([3640 + Math.cos(a) * 33.5, 1076 + Math.sin(a) * 25.5, 3640 + Math.cos(a) * 52, 1076 + Math.sin(a) * 42, 1.10]);
  }
  for (const [wx, wz, tx, tz] of [
    [3562, 1098, 3578, 1098],
    [3538, 1114, 3524, 1114],
    [3548, 1094, 3548, 1082],
    [3686, 1124, 3674, 1124],
    [3702, 1133, 3714, 1133],
    [1300, 882, 1320, 870],
    [1340, 882, 1320, 870],
  ]) {
    candidates.push([wx, wz, tx, tz, 1.06]);
  }

  const matrices = [];
  const placed = [];
  const tmpM = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpP = new THREE.Vector3();
  const tmpS = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  candidates.forEach(([wx, wz, waterX, waterZ, baseSc], idx) => {
    const gy = groundAt(wx, wz);
    if (gy < 1.35 || gy > 24.0) return;
    if (groundAt.collisionGuard?.pointOnRoad?.(wx, wz, 2.3)) return;
    if (groundAt.collisionGuard?.pointInObstacle?.(wx, wz, 2.1)) return;
    if (placed.some(([px, pz]) => Math.hypot(wx - px, wz - pz) < 7.2)) return;
    placed.push([wx, wz]);

    // 令局部 +X 朝向水面方向，使柳干与垂丝柔枝自然拂向碧波！
    const yawToWater = Math.atan2(-(waterZ - wz), waterX - wx) + (hash2(idx, 13) - 0.5) * 0.35;
    const sc = baseSc * (0.90 + hash2(idx, 29) * 0.26);
    tmpQ.setFromAxisAngle(up, yawToWater);
    tmpP.set(wx, gy - 0.08, wz);
    tmpS.set(sc, sc * (0.94 + hash2(idx, 37) * 0.16), sc);
    tmpM.compose(tmpP, tmpQ, tmpS);
    matrices.push(tmpM.clone());
  });

  if (!matrices.length) return { count: 0, trunkInst: null, frondInst: null };

  const trunkInst = new THREE.InstancedMesh(wg.willowTrunkGeom, wm.willowBark, matrices.length);
  const frondInst = new THREE.InstancedMesh(wg.willowCurtainGeom, wm.willowFrond, matrices.length);
  trunkInst.name = 'jiangnan-weeping-willow-trunks';
  frondInst.name = 'jiangnan-weeping-willow-fronds';
  matrices.forEach((m, i) => {
    trunkInst.setMatrixAt(i, m);
    frondInst.setMatrixAt(i, m);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  frondInst.instanceMatrix.needsUpdate = true;
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;
  frondInst.castShadow = false;
  frondInst.receiveShadow = true;
  dynamicGroup.add(trunkInst, frondInst);

  return { count: matrices.length, trunkInst, frondInst };
}

