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
import { createTaijiBaguaFloorMesh } from '../song-interiors.js';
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
// 5. 极东无边沧海 · 东邪「东海桃花岛」（720m × 540m 浩瀚东海孤悬巨岛：2,800+ 株老·壮·青·幼四态奇门桃海 +
//    因地制宜依山分台干栏吊脚竹院「清音竹莊 · 落英竹樓」+ 九宫八卦太极青玉大坛 + 弹指峰「聽濤竹亭」+ 960 枚三维弧面飘落桃瓣）
// ============================================================================
export function buildPeachBlossomIsland({
  staticGroup,
  dynamicGroup,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders,
  walkZones = [],
  wm,
  km,
}) {
  const ix = 10420, iz = 180;
  const wfMats = getWaterfrontPropMaterials(mats);
  const wg = getWonderGeometries();
  const lmMats = getSongCityLandmarkMaterials();
  const islandGrp = new THREE.Group();
  islandGrp.name = 'peach-blossom-island-wonder';
  staticGroup.add(islandGrp);

  // 通用翠竹/金竹圆竿构件生成器（自带凸起竹节环，呈现地道武侠竹楼质感！）
  const upVec = new THREE.Vector3(0, 1, 0);
  const addBambooCulm = (parent, p0, p1, radius = 0.09, culmMat = wm.bambooCulmFresh, nodeSpacing = 0.72) => {
    const v0 = new THREE.Vector3(p0[0], p0[1], p0[2]);
    const v1 = new THREE.Vector3(p1[0], p1[1], p1[2]);
    const dir = v1.clone().sub(v0);
    const len = dir.length();
    if (len < 0.05) return;
    const mid = v0.clone().addScaledVector(dir, 0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(upVec, dir.clone().normalize());
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.94, radius * 1.04, len, 7), culmMat);
    stalk.position.copy(mid);
    stalk.quaternion.copy(q);
    stalk.castShadow = true;
    stalk.receiveShadow = true;
    parent.add(stalk);

    const nodes = Math.min(6, Math.max(1, Math.floor(len / nodeSpacing)));
    for (let n = 1; n <= nodes; n++) {
      const f = n / (nodes + 1);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.18, 0.042, 7), wm.bambooNodeRing);
      ring.position.copy(v0).addScaledVector(dir, f);
      ring.quaternion.copy(q);
      parent.add(ring);
    }
  };

  // 1) 西谷九宫八卦奇门桃花阵核心：宏阔太极青玉大阵坛 (10248, 196) + 八门奇门太湖石巨阵（依山势取全坛最高点，绝不半边埋入山坡！）
  const bx0 = 10248, bz0 = 196;
  let minAltarG = Infinity, maxAltarG = -Infinity;
  for (const ox of [-13, -6.5, 0, 6.5, 13]) {
    for (const oz of [-13, -6.5, 0, 6.5, 13]) {
      const g = groundAt(bx0 + ox, bz0 + oz);
      if (g < minAltarG) minAltarG = g;
      if (g > maxAltarG) maxAltarG = g;
    }
  }
  const altarY = Math.max(2.2, maxAltarG + 0.24);
  const altarSkirtH = clamp(altarY - minAltarG + 1.8, 1.6, 9.5);
  groundAt.addPavedZone?.(bx0 - 24, bx0 + 24, bz0 - 24, bz0 + 24);
  walkZones.push({ minX: bx0 - 13.5, maxX: bx0 + 13.5, minZ: bz0 - 13.5, maxZ: bz0 + 13.5, y: altarY + 0.68 });
  colliders?.push({
    type: 'box',
    min: [bx0 - 12.6, minAltarG - 1.0, bz0 - 12.6],
    max: [bx0 + 12.6, altarY + 0.62, bz0 + 12.6],
  });
  const altar = new THREE.Group();
  altar.position.set(bx0, altarY, bz0);
  islandGrp.add(altar);

  const octSkirt = new THREE.Mesh(new THREE.CylinderGeometry(13.1, 14.4, altarSkirtH, 8), wm.mossStone);
  octSkirt.position.y = -altarSkirtH * 0.5 + 0.12;
  octSkirt.rotation.y = Math.PI / 8;
  octSkirt.receiveShadow = true;
  altar.add(octSkirt);

  const octBase = new THREE.Mesh(new THREE.CylinderGeometry(12.2, 13.2, 0.68, 8), wm.baguaJade);
  octBase.position.y = 0.30;
  octBase.rotation.y = Math.PI / 8;
  altar.add(octBase);
  buildSongSteppedApproach(altar, {
    x: 12.6,
    z: 0,
    rotY: Math.PI * 0.5,
    zStart: 0,
    yStart: 0.64,
    zEnd: 5.8,
    yEnd: groundAt(bx0 + 18.4, bz0) - altarY + 0.08,
    width: 3.6,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: wm.baguaJade,
  });
  const peachTaiji = createTaijiBaguaFloorMesh({
    cx: 0,
    y: 0.58,
    cz: 0,
    radius: 7.2,
    height: 0.16,
    rimMargin: 0,
    rotY: Math.PI * 0.5,
    yangHex: 0xeee9da,
    yinHex: 0x223842,
    goldHex: 0x5c8c78,
    withOctagonRim: false,
    withBagua: false,
  });
  altar.add(peachTaiji);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    for (let bar = 0; bar < 3; bar++) {
      const broken = ((k + bar) % 2 === 1);
      const rBar = 8.6 + bar * 0.68;
      if (broken) {
        for (const side of [-0.68, 0.68]) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.09, 0.34), wm.yinDarkStone);
          seg.position.set(Math.sin(a) * rBar + Math.cos(a) * side, 0.66, Math.cos(a) * rBar - Math.sin(a) * side);
          seg.rotation.y = a;
          altar.add(seg);
        }
      } else {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.09, 0.34), wm.yinDarkStone);
        seg.position.set(Math.sin(a) * rBar, 0.66, Math.cos(a) * rBar);
        seg.rotation.y = a;
        altar.add(seg);
      }
    }
    const monoX = bx0 + Math.sin(a) * 32.0;
    const monoZ = bz0 + Math.cos(a) * 29.0;
    const mg = Math.max(1.4, groundAt(monoX, monoZ));
    addCraggyCliffBoulders(islandGrp, monoX, mg + 1.05, monoZ, {
      count: 5, spreadX: 2.2, spreadZ: 2.0, scale: 2.45, seed: 10248 + k * 17,
    });
  }

  // 2) 岛心腹地坐北朝南【因地制宜 · 依山随坡干栏吊脚竹院】：「清音竹莊 · 落英竹樓」(10420, 146)
  //    彻底废除一刀切大平板压山！每座竹楼、门屋、锦鲤池、月洞门与湘妃竹篱皆随真实山坡等高线自适应架空吊脚入地（0% 掩埋、0% 悬空）！
  const vx = 10420, vz = 146;
  groundAt.addPavedZone?.(vx - 30, vx + 30, vz - 32, vz + 35);
  const villa = new THREE.Group();
  villa.name = 'peach-island-bamboo-villa';
  villa.position.set(vx, 0, vz); // 局部 y 即世界真实海拔高度！
  villa.rotation.y = 0; // 严格坐北朝南！
  islandGrp.add(villa);

  const vBox = (sz, pos, mat, ry = 0, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rx || ry) m.rotation.set(rx, ry, 0);
    m.castShadow = true;
    m.receiveShadow = true;
    villa.add(m);
    return m;
  };
  const vG = (lx, lz) => groundAt(vx + lx, vz + lz);
  const samplePatchG = (cxL, czL, hw, hd) => {
    let minG = Infinity, maxG = -Infinity;
    for (const dx of [-hw, 0, hw]) {
      for (const dz of [-hd, 0, hd]) {
        const g = vG(cxL + dx, czL + dz);
        if (g < minG) minG = g;
        if (g > maxG) maxG = g;
      }
    }
    return { minG, maxG };
  };

  // 四周随坡起伏「湘妃金竹篾篱 + 翠竹立柱压顶」竹篱围院（每 3.2m 采样真实山坡高程，竹篱随地形自然跌落起伏，绝不埋入山坡或底部悬空！）
  const buildBambooFenceSpan = (pA, pB, fenceH = 2.35) => {
    const totalLen = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
    const yawF = Math.atan2(pB[0] - pA[0], pB[1] - pA[1]);
    const segCount = Math.max(2, Math.round(totalLen / 3.2));
    const segLen = totalLen / segCount;
    for (let k = 0; k <= segCount; k++) {
      const u = k / segCount;
      const px = THREE.MathUtils.lerp(pA[0], pB[0], u);
      const pz = THREE.MathUtils.lerp(pA[1], pB[1], u);
      const gy = vG(px, pz);
      addBambooCulm(villa, [px, gy - 0.35, pz], [px, gy + fenceH + 0.24, pz], 0.092, k % 2 === 0 ? wm.bambooCulmFresh : wm.bambooCulmSeasoned, 0.65);
      if (k < segCount) {
        const uNext = (k + 1) / segCount;
        const nx = THREE.MathUtils.lerp(pA[0], pB[0], uNext);
        const nz = THREE.MathUtils.lerp(pA[1], pB[1], uNext);
        const gyNext = vG(nx, nz);
        const mxF = (px + nx) * 0.5, mzF = (pz + nz) * 0.5;
        const myF = (gy + gyNext) * 0.5;
        const minSegG = Math.min(gy, gyNext), maxSegG = Math.max(gy, gyNext);
        const curbTop = maxSegG + 0.34;
        const curbH = (curbTop - minSegG) + 0.55;
        // 随坡跌落青苔条石基座（深扎坡地零悬空）
        vBox([0.36, curbH, segLen + 0.12], [mxF, curbTop - curbH * 0.5, mzF], wm.mossStone, yawF);
        // 随坡倾斜人字纹竹篾编壁与上下穿竹横档
        const slopePitch = -Math.atan2(gyNext - gy, segLen);
        const panelH = fenceH - 0.42;
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.12, panelH, segLen - 0.08), wm.bambooWovenWall);
        panel.position.set(mxF, myF + 0.38 + panelH * 0.5, mzF);
        panel.rotation.order = 'YXZ';
        panel.rotation.set(slopePitch, yawF, 0);
        panel.castShadow = true;
        panel.receiveShadow = true;
        villa.add(panel);
        addBambooCulm(villa, [px, gy + fenceH + 0.06, pz], [nx, gyNext + fenceH + 0.06, nz], 0.075, wm.bambooCulmFresh, 0.85);
        addBambooCulm(villa, [px, gy + 1.22, pz], [nx, gyNext + 1.22, nz], 0.052, wm.bambooCulmSeasoned, 0.85);
        // 3D 防穿模竹篱碰撞体
        const c = Math.abs(Math.cos(yawF)), s = Math.abs(Math.sin(yawF));
        const hwC = (0.45 * c + segLen * s) * 0.5 + 0.15;
        const hdC = (0.45 * s + segLen * c) * 0.5 + 0.15;
        colliders?.push({
          type: 'box',
          min: [vx + mxF - hwC, minSegG - 0.5, vz + mzF - hdC],
          max: [vx + mxF + hwC, maxSegG + fenceH + 0.35, vz + mzF + hdC],
        });
      }
    }
  };
  buildBambooFenceSpan([-26.0, -28.8], [-26.0, 28.8]);
  buildBambooFenceSpan([26.0, -28.8], [26.0, 28.8]);
  buildBambooFenceSpan([-26.0, -28.8], [26.0, -28.8]);
  buildBambooFenceSpan([-26.0, 28.8], [-5.2, 28.8]);
  buildBambooFenceSpan([5.2, 28.8], [26.0, 28.8]);

  // 南向正中因地制宜「清音竹莊」双层竹牌楼歇山门屋（z = +28.8，按门屋局部地形建青石台基与前后踏道，中留 3.8m 敞开门洞！）
  const gatePatch = samplePatchG(0, 28.8, 5.2, 2.0);
  const gateY = gatePatch.maxG + 0.24;
  const gateSkirtH = (gateY - gatePatch.minG) + 0.85;
  vBox([10.8, gateSkirtH, 4.2], [0, gateY - gateSkirtH * 0.5, 28.8], wm.mossStone);
  vBox([10.4, 0.18, 3.8], [0, gateY - 0.05, 28.8], km.bluestone);
  walkZones.push({ minX: vx - 5.4, maxX: vx + 5.4, minZ: vz + 26.5, maxZ: vz + 31.2, y: gateY + 0.04 });
  for (const gx of [-4.6, -2.2, 2.2, 4.6]) {
    for (const gz of [27.3, 30.3]) {
      const colBaseG = Math.min(gateY - 0.2, vG(gx, gz) - 0.35);
      addBambooCulm(villa, [gx, colBaseG, gz], [gx, gateY + 4.15, gz], Math.abs(gx) < 3 ? 0.135 : 0.115, wm.bambooCulmFresh, 0.68);
    }
    addBambooCulm(villa, [gx, gateY + 3.85, 27.1], [gx, gateY + 3.85, 30.5], 0.08, wm.bambooCulmSeasoned, 0.8);
  }
  for (const sx of [-3.4, 3.4]) {
    vBox([2.1, 2.55, 0.14], [sx, gateY + 1.32, 28.8], wm.bambooWovenWall);
    // 敞开的双扇竹编院门（向内旋转 70° 迎客）
    vBox([0.98, 2.35, 0.08], [Math.sign(sx) * 1.95, gateY + 1.22, 28.0], wm.bambooWovenWall, Math.sign(sx) * 1.15);
    // 门屋左右竹墙墩碰撞体（留出中央 [-1.9, 1.9] 门洞可自由穿行！）
    colliders?.push({
      type: 'box',
      min: [vx + sx - 1.35, gatePatch.minG - 0.5, vz + 27.1],
      max: [vx + sx + 1.35, gateY + 4.2, vz + 30.5],
    });
  }
  // 门屋上层飞檐碰撞体（防御剑穿屋顶，门洞下方高 3.4m 畅通）
  colliders?.push({
    type: 'box',
    min: [vx - 5.6, gateY + 3.45, vz + 26.2],
    max: [vx + 5.6, gateY + 6.0, vz + 31.4],
  });
  addBambooCulm(villa, [-4.8, gateY + 3.92, 28.8], [4.8, gateY + 3.92, 28.8], 0.11, wm.bambooCulmSeasoned, 0.85);
  vBox([3.15, 0.68, 0.14], [0, gateY + 3.56, 30.45], wm.plaqueTaohuaZhuang);
  const bGateRoof = getCurvedXieshanRoofGeometries(11.6, 5.8, 1.72);
  const bgrm = new THREE.Mesh(bGateRoof.tileGeom, wm.bambooRoofShingle);
  bgrm.position.set(0, gateY + 4.18, 28.8);
  bgrm.castShadow = true;
  villa.add(bgrm);
  const bgrtr = new THREE.Mesh(bGateRoof.trimGeom, wm.bambooCulmSeasoned);
  bgrtr.position.set(0, gateY + 4.18, 28.8);
  villa.add(bgrtr);
  // 门屋内外双向随坡青石踏步
  buildSongSteppedApproach(villa, {
    x: 0,
    zStart: 30.7,
    yStart: gateY,
    zEnd: 35.2,
    yEnd: vG(0, 35.2) + 0.08,
    width: 4.4,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: wm.bambooCulmSeasoned,
  });
  buildSongSteppedApproach(villa, {
    x: 0,
    zStart: 26.9,
    yStart: gateY,
    zEnd: 23.2,
    yEnd: vG(0, 23.2) + 0.08,
    width: 4.0,
    withSpiritWay: false,
    stepMat: km.bluestone,
    railMat: wm.bambooCulmSeasoned,
  });

  // 辅助：建造【因地制宜 · 依山吊脚干栏式】「武侠竹舍 / 竹楼」
  // 每栋竹楼独立采样自身基底最高点定台面标高（0% 掩埋），每根翠竹吊脚立柱独立延伸至正下方真实山坡并砌青苔石础（0% 悬空），前设接地踏步与防穿模碰撞盒！
  const buildBambooCottage = (cxB, czB, rotY, wB, dB, minStiltH = 0.78, stories = 1, plaqueMat = null) => {
    const verW = wB + 2.4, verD = dB + 2.4;
    const cCos = Math.cos(rotY), cSin = Math.sin(rotY);
    const toLocalWorld = (lx, lz) => [cxB + lx * cCos + lz * cSin, czB - lx * cSin + lz * cCos];

    let minFootG = Infinity, maxFootG = -Infinity;
    for (const lx of [-verW * 0.5, 0, verW * 0.5]) {
      for (const lz of [-verD * 0.5, 0, verD * 0.5]) {
        const [wxL, wzL] = toLocalWorld(lx, lz);
        const g = vG(wxL, wzL);
        if (g < minFootG) minFootG = g;
        if (g > maxFootG) maxFootG = g;
      }
    }
    const deckWorldY = maxFootG + minStiltH + 0.22;

    const cg = new THREE.Group();
    cg.position.set(cxB, deckWorldY, czB);
    cg.rotation.y = rotY;
    villa.add(cg);

    const addCB = (sz, pos, mat, rx = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sz[0], sz[1], sz[2]), mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (rx || ry) m.rotation.set(rx, ry, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      cg.add(m);
      return m;
    };

    // 逐柱采样真实地面高程，每根毛竹吊脚柱直抵山坡青苔石礅，下坡高差处自动加设穿插竹横撑！
    const nxP = Math.max(3, Math.round(verW / 3.2));
    const nzP = Math.max(2, Math.round(verD / 3.2));
    for (let ixP = 0; ixP <= nxP; ixP++) {
      const px = -verW * 0.5 + (ixP / nxP) * verW;
      let maxDropOnRow = 0.8;
      for (let izP = 0; izP <= nzP; izP++) {
        const pz = -verD * 0.5 + (izP / nzP) * verD;
        const [colWx, colWz] = toLocalWorld(px, pz);
        const colG = vG(colWx, colWz);
        const drop = Math.max(0.55, deckWorldY - colG);
        if (drop > maxDropOnRow) maxDropOnRow = drop;
        // 柱脚青苔山石礅座（深埋山坡 0.45m）
        addCB([0.48, 0.58, 0.48], [px, -drop - 0.12, pz], wm.mossStone);
        addBambooCulm(cg, [px, -drop - 0.15, pz], [px, 0.04, pz], 0.12, wm.bambooCulmSeasoned, 0.52);
      }
      addBambooCulm(cg, [px, -0.08, -verD * 0.5], [px, -0.08, verD * 0.5], 0.085, wm.bambooCulmFresh, 0.8);
      if (maxDropOnRow > 1.55) {
        addBambooCulm(cg, [px, -1.15, -verD * 0.5], [px, -1.15, verD * 0.5], 0.075, wm.bambooCulmSeasoned, 0.8);
      }
      if (maxDropOnRow > 2.85) {
        addBambooCulm(cg, [px, -2.35, -verD * 0.5], [px, -2.35, verD * 0.5], 0.075, wm.bambooCulmSeasoned, 0.8);
      }
    }
    for (let izP = 0; izP <= nzP; izP++) {
      const pz = -verD * 0.5 + (izP / nzP) * verD;
      addBambooCulm(cg, [-verW * 0.5, -0.14, pz], [verW * 0.5, -0.14, pz], 0.082, wm.bambooCulmSeasoned, 0.85);
    }

    // 竹排走廊台面与随坡接地前向青石竹梯
    addCB([verW, 0.18, verD], [0, 0.09, 0], wm.bambooCulmSeasoned);
    const [stairFootWx, stairFootWz] = toLocalWorld(0, verD * 0.5 + 2.8);
    const stairDrop = Math.max(0.45, deckWorldY - vG(stairFootWx, stairFootWz));
    const stairRun = clamp(stairDrop * 1.45, 1.8, 4.4);
    const [stairEndWx, stairEndWz] = toLocalWorld(0, verD * 0.5 + stairRun);
    const stairEndDrop = Math.max(0.35, deckWorldY - vG(stairEndWx, stairEndWz));
    const stepCount = Math.max(4, Math.ceil(stairEndDrop / 0.22));
    for (let st = 0; st < stepCount; st++) {
      const u = (st + 1) / stepCount;
      const sy = -u * stairEndDrop + 0.06;
      const sz = verD * 0.5 + u * stairRun;
      addCB([2.45, 0.18, stairRun / stepCount + 0.12], [0, sy - 0.06, sz], wm.mossStone);
      addBambooCulm(cg, [-1.25, sy + 0.04, sz], [1.25, sy + 0.04, sz], 0.075, wm.bambooCulmFresh, 0.7);
    }
    for (const sxR of [-1.28, 1.28]) {
      addBambooCulm(cg, [sxR, 0.88, verD * 0.5], [sxR, -stairEndDrop + 0.78, verD * 0.5 + stairRun], 0.065, wm.bambooCulmSeasoned, 0.65);
      addBambooCulm(cg, [sxR, -stairEndDrop - 0.25, verD * 0.5 + stairRun], [sxR, -stairEndDrop + 0.82, verD * 0.5 + stairRun], 0.075, wm.bambooCulmFresh, 0.5);
    }

    // 四面环廊青竹护栏（正面留 2.6m 登阶敞口）
    const railY = 0.92;
    addBambooCulm(cg, [-verW * 0.5, railY, -verD * 0.5], [verW * 0.5, railY, -verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [-verW * 0.5, railY, -verD * 0.5], [-verW * 0.5, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [verW * 0.5, railY, -verD * 0.5], [verW * 0.5, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [-verW * 0.5, railY, verD * 0.5], [-1.35, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);
    addBambooCulm(cg, [1.35, railY, verD * 0.5], [verW * 0.5, railY, verD * 0.5], 0.055, wm.bambooCulmFresh, 0.8);

    const h1 = 3.25;
    const y1 = 0.18;
    // 首层人字竹篾编织墙体 + 四隅与开间青翠毛竹承重明柱
    addCB([wB, h1, dB], [0, y1 + h1 * 0.5, 0], wm.bambooWovenWall);
    for (let ixC = 0; ixC <= nxP; ixC++) {
      const px = -verW * 0.48 + (ixC / nxP) * verW * 0.96;
      for (const pz of [-verD * 0.48, verD * 0.48]) {
        if (Math.abs(px) < 1.2 && pz > 0) continue;
        addBambooCulm(cg, [px, y1, pz], [px, y1 + h1 + 0.12, pz], 0.105, wm.bambooCulmFresh, 0.68);
      }
    }
    // 正中洞开竹格双门 + 两侧斜撑开启的宋式「支摘竹窗」+ 暖光窗心
    addCB([2.15, 2.38, 0.12], [0, y1 + 1.20, dB * 0.5 + 0.04], wm.bambooNodeRing);
    for (const sideS of [-1, 1]) {
      addCB([0.95, 2.28, 0.06], [sideS * 1.18, y1 + 1.20, dB * 0.5 + 0.35], wm.bambooCulmSeasoned, 0, sideS * 0.95);
    }
    for (const wxOff of [-wB * 0.31, wB * 0.31]) {
      addCB([1.58, 1.22, 0.07], [wxOff, y1 + 1.65, dB * 0.5 + 0.04], mats.window ?? wm.yangLightStone);
      // 上支斜撑竹编遮阳窗扇
      addCB([1.68, 0.92, 0.06], [wxOff, y1 + 2.08, dB * 0.5 + 0.42], wm.bambooWovenWall, -0.78, 0);
      addBambooCulm(cg, [wxOff, y1 + 1.15, dB * 0.5 + 0.06], [wxOff, y1 + 1.92, dB * 0.5 + 0.72], 0.028, wm.bambooCulmSeasoned, 0.6);
    }

    const waistRoof = getCurvedXieshanRoofGeometries(verW + 2.2, verD + 2.0, stories > 1 ? 1.38 : 1.78);
    const wrm = new THREE.Mesh(waistRoof.tileGeom, wm.bambooRoofShingle);
    wrm.position.y = y1 + h1 + 0.08;
    wrm.castShadow = true;
    cg.add(wrm);
    const wrtr = new THREE.Mesh(waistRoof.trimGeom, wm.bambooCulmSeasoned);
    wrtr.position.y = y1 + h1 + 0.08;
    cg.add(wrtr);

    if (plaqueMat && stories === 1) {
      addCB([2.35, 0.58, 0.12], [0, y1 + h1 - 0.18, verD * 0.5 + 0.12], plaqueMat);
    }

    let totalTopH = y1 + h1 + 1.95;
    if (stories >= 2) {
      const y2 = y1 + h1 + 0.88;
      const h2 = 2.85;
      const w2 = wB * 0.84, d2 = dB * 0.82;
      addCB([w2 + 2.0, 0.18, d2 + 2.0], [0, y2, 0], wm.bambooCulmSeasoned);
      addCB([w2, h2, d2], [0, y2 + h2 * 0.5, 0], wm.bambooWovenWall);
      // 二楼凭海观花挑廊竹栏杆与立柱
      for (const px of [-w2 * 0.5 - 0.85, -w2 * 0.22, w2 * 0.22, w2 * 0.5 + 0.85]) {
        for (const pz of [-d2 * 0.5 - 0.85, d2 * 0.5 + 0.85]) {
          addBambooCulm(cg, [px, y2, pz], [px, y2 + h2 + 0.10, pz], 0.092, wm.bambooCulmFresh, 0.65);
        }
      }
      addBambooCulm(cg, [-w2 * 0.5 - 0.85, y2 + 0.82, d2 * 0.5 + 0.85], [w2 * 0.5 + 0.85, y2 + 0.82, d2 * 0.5 + 0.85], 0.05, wm.bambooCulmFresh, 0.8);
      addBambooCulm(cg, [-w2 * 0.5 - 0.85, y2 + 0.82, -d2 * 0.5 - 0.85], [w2 * 0.5 + 0.85, y2 + 0.82, -d2 * 0.5 - 0.85], 0.05, wm.bambooCulmFresh, 0.8);
      for (const wx2 of [-w2 * 0.28, 0, w2 * 0.28]) {
        addCB([1.45, 1.35, 0.07], [wx2, y2 + 1.48, d2 * 0.5 + 0.04], mats.window ?? wm.yangLightStone);
      }
      if (plaqueMat) {
        addCB([2.65, 0.64, 0.12], [0, y2 + h2 - 0.18, d2 * 0.5 + 0.92], plaqueMat);
      }
      const topRoof = getCurvedXieshanRoofGeometries(w2 + 4.2, d2 + 3.8, 2.18);
      const trm = new THREE.Mesh(topRoof.tileGeom, wm.bambooRoofShingle);
      trm.position.y = y2 + h2 + 0.10;
      trm.castShadow = true;
      cg.add(trm);
      const trtr = new THREE.Mesh(topRoof.trimGeom, wm.bambooCulmSeasoned);
      trtr.position.y = y2 + h2 + 0.10;
      cg.add(trtr);
      totalTopH = y2 + h2 + 2.35;
    }

    // 注册外廊行走台面与室体 3D 防穿模碰撞体
    const ac = Math.abs(cCos), as = Math.abs(cSin);
    const hwVer = (verW * ac + verD * as) * 0.5;
    const hdVer = (verW * as + verD * ac) * 0.5;
    walkZones.push({
      minX: vx + cxB - hwVer - 0.4,
      maxX: vx + cxB + hwVer + 0.4,
      minZ: vz + czB - hdVer - 0.4,
      maxZ: vz + czB + hdVer + 0.4,
      y: deckWorldY + 0.18,
    });
    const hwWall = (wB * ac + dB * as) * 0.5 + 0.25;
    const hdWall = (wB * as + dB * ac) * 0.5 + 0.25;
    colliders?.push({
      type: 'box',
      min: [vx + cxB - hwWall, minFootG - 0.5, vz + czB - hdWall],
      max: [vx + cxB + hwWall, deckWorldY + totalTopH, vz + czB + hdWall],
    });
  };

  // 前院：依山叠石清泉锦鲤池 + 虹拱翠竹小桥 + 东西对称随坡吊脚竹斋（奇门竹斋 & 九花玉露丹房）
  const koiWaterMat = lmMats.pondWater ?? wm.baguaJade;
  const pondPatch = samplePatchG(0, 15.8, 7.8, 3.1);
  const pondTopY = pondPatch.maxG + 0.28;
  const pondSkirtH = (pondTopY - pondPatch.minG) + 0.95;
  vBox([15.6, pondSkirtH, 6.2], [0, pondTopY - pondSkirtH * 0.5, 15.8], wm.mossStone);
  vBox([14.4, 0.14, 5.2], [0, pondTopY + 0.05, 15.8], koiWaterMat);
  // 跨池弧形翠竹小拱桥（两端自然衔接真实山坡地面）
  const brSouthG = vG(0, 19.2) + 0.14;
  const brNorthG = vG(0, 12.4) + 0.14;
  const brPeakY = Math.max(pondTopY + 0.85, Math.max(brSouthG, brNorthG) + 0.65);
  for (let s = 0; s < 8; s++) {
    const u0 = s / 8, u1 = (s + 1) / 8;
    const zA = THREE.MathUtils.lerp(12.4, 19.2, u0), zB = THREE.MathUtils.lerp(12.4, 19.2, u1);
    const baseA = THREE.MathUtils.lerp(brNorthG, brSouthG, u0);
    const baseB = THREE.MathUtils.lerp(brNorthG, brSouthG, u1);
    const yA = baseA + Math.sin(u0 * Math.PI) * (brPeakY - (brNorthG + brSouthG) * 0.5);
    const yB = baseB + Math.sin(u1 * Math.PI) * (brPeakY - (brNorthG + brSouthG) * 0.5);
    for (const bxR of [-1.05, 1.05]) {
      addBambooCulm(villa, [bxR, yA, zA], [bxR, yB, zB], 0.075, wm.bambooCulmFresh, 0.6);
      addBambooCulm(villa, [bxR, yA + 0.68, zA], [bxR, yB + 0.68, zB], 0.048, wm.bambooCulmSeasoned, 0.6);
    }
    vBox([2.15, 0.10, 0.92], [0, (yA + yB) * 0.5 + 0.04, (zA + zB) * 0.5], wm.bambooCulmSeasoned);
    walkZones.push({
      minX: vx - 1.3, maxX: vx + 1.3,
      minZ: vz + Math.min(zA, zB) - 0.2, maxZ: vz + Math.max(zA, zB) + 0.2,
      y: (yA + yB) * 0.5 + 0.10,
    });
  }
  addCraggyCliffBoulders(villa, -7.8, vG(-7.8, 15.2) + 0.35, 15.2, { count: 4, spreadX: 1.3, spreadZ: 1.1, scale: 1.05, seed: 10401 });
  addCraggyCliffBoulders(villa, 7.8, vG(7.8, 16.4) + 0.35, 16.4, { count: 3, spreadX: 1.2, spreadZ: 1.0, scale: 0.96, seed: 10407 });

  buildBambooCottage(-16.8, 14.5, Math.PI * 0.5, 9.6, 5.8, 0.68, 1, null);
  buildBambooCottage(16.8, 14.5, -Math.PI * 0.5, 9.6, 5.8, 0.68, 1, null);

  // 二进随坡圆竹月洞门隔院竹屏（z = +3.6）+ 「桃花島」右起金匾
  buildBambooFenceSpan([-25.6, 3.6], [-2.2, 3.6], 2.55);
  buildBambooFenceSpan([2.2, 3.6], [25.6, 3.6], 2.55);
  const moonG = Math.max(vG(-1.8, 3.6), vG(0, 3.6), vG(1.8, 3.6)) + 0.12;
  vBox([4.6, 0.65, 0.95], [0, moonG - 0.24, 3.6], wm.mossStone);
  for (let i = 0; i < 14; i++) {
    const a0 = (i / 14) * TAU, a1 = ((i + 1) / 14) * TAU;
    const rM = 1.68;
    const y0 = 1.62 + Math.sin(a0) * rM, y1 = 1.62 + Math.sin(a1) * rM;
    if (y0 < 0.22 && y1 < 0.22) continue;
    addBambooCulm(
      villa,
      [Math.cos(a0) * rM, moonG + Math.max(0.12, y0), 3.6],
      [Math.cos(a1) * rM, moonG + Math.max(0.12, y1), 3.6],
      0.085,
      wm.bambooCulmFresh,
      0.5,
    );
  }
  vBox([2.25, 0.58, 0.12], [0, moonG + 3.42, 3.74], wm.plaqueTaohua);

  // 正北坐北朝南重檐干栏式双层大竹楼：「落英竹樓」（20.5m × 9.6m，高脚竹廊 + 双层竹栏挑台 + 繁体右起「落英竹樓」金匾！）
  buildBambooCottage(0, -14.2, 0, 18.6, 8.4, 0.95, 2, wm.plaqueLuoying);
  // 后院东西湘妃竹琴轩与书阁
  buildBambooCottage(-16.8, -9.8, Math.PI * 0.5, 8.8, 5.4, 0.68, 1, null);
  buildBambooCottage(16.8, -9.8, -Math.PI * 0.5, 8.8, 5.4, 0.68, 1, null);

  // 庭中随坡青石琴台与青玉琴案焦尾古琴 + 院内串联各竹楼的随坡鹅卵石汀步花径
  const qinG = Math.max(vG(-4.5, -2.6), vG(-3.5, -2.6), vG(-5.5, -2.6)) + 0.14;
  vBox([2.6, 0.65, 1.6], [-4.5, qinG - 0.25, -2.6], wm.mossStone);
  vBox([1.85, 0.62, 0.88], [-4.5, qinG + 0.36, -2.6], wm.baguaJade);
  vBox([1.28, 0.06, 0.32], [-4.5, qinG + 0.70, -2.6], km.cypressDark);
  if (builders?.ribbon) {
    const addCourtyardRibbon = (pts, w = 2.0) => {
      const samples = pts.map(([lx, lz]) => {
        const wx = vx + lx, wz = vz + lz;
        const gMax = Math.max(groundAt(wx, wz), groundAt(wx - w * 0.5, wz), groundAt(wx + w * 0.5, wz), groundAt(wx, wz - w * 0.5), groundAt(wx, wz + w * 0.5));
        return [wx, gMax + 0.12, wz];
      });
      builders.ribbon(islandGrp, samples, w, wm.pebbleGardenPath);
    };
    addCourtyardRibbon([[0, 25.5], [0, 22.0], [0, 19.2]], 2.2);
    addCourtyardRibbon([[0, 12.4], [0, 8.0], [0, 3.6], [0, -2.0], [0, -7.2]], 2.2);
    addCourtyardRibbon([[0, 21.0], [-6.0, 18.0], [-11.5, 14.5]], 1.75);
    addCourtyardRibbon([[0, 21.0], [6.0, 18.0], [11.5, 14.5]], 1.75);
    addCourtyardRibbon([[0, -2.5], [-6.0, -6.2], [-11.5, -9.8]], 1.75);
    addCourtyardRibbon([[0, -2.5], [6.0, -6.2], [11.5, -9.8]], 1.75);
  }
  for (const [bxC, bzC, bsd] of [
    [vx - 21.5, vz + 2.0, 10411], [vx + 21.5, vz + 1.5, 10417],
    [vx - 22.0, vz - 21.5, 10423], [vx + 22.0, vz - 21.5, 10429],
    [vx - 31.5, vz + 12.0, 10433], [vx + 31.5, vz + 10.5, 10439],
    [vx - 30.5, vz - 14.0, 10443], [vx + 30.5, vz - 15.0, 10449],
  ]) {
    addSongBambooClump(staticGroup, bxC, bzC, bsd, mats, groundAt, 1.22);
  }

  // 3) 东海绝壁「弹指峰 · 聽濤八角竹亭」与「剑劈试剑巨石」 (10638, 128，取全亭基底最高点 + 盘石护崖深基座，0% 掩埋！)
  const px0 = 10638, pz0 = 128;
  let minPeakG = Infinity, maxPeakG = -Infinity;
  for (const ox of [-6, 0, 6]) {
    for (const oz of [-6, 0, 6]) {
      const g = groundAt(px0 + ox, pz0 + oz);
      if (g < minPeakG) minPeakG = g;
      if (g > maxPeakG) maxPeakG = g;
    }
  }
  const py0 = Math.max(3.5, maxPeakG + 0.24);
  const peakSkirtH = clamp(py0 - minPeakG + 1.6, 1.4, 7.5);
  groundAt.addPavedZone?.(px0 - 14, px0 + 14, pz0 - 14, pz0 + 14);
  walkZones.push({ minX: px0 - 6.5, maxX: px0 + 6.5, minZ: pz0 - 6.5, maxZ: pz0 + 6.5, y: py0 + 0.72 });
  colliders?.push(
    {
      type: 'box',
      min: [px0 - 5.2, minPeakG - 0.8, pz0 - 5.2],
      max: [px0 + 5.2, py0 + 0.68, pz0 + 5.2],
    },
    {
      type: 'box',
      min: [px0 - 4.8, py0 + 2.8, pz0 - 4.8],
      max: [px0 + 4.8, py0 + 6.6, pz0 + 4.8],
    },
  );
  const peakGrp = new THREE.Group();
  peakGrp.position.set(px0, py0, pz0);
  islandGrp.add(peakGrp);

  addCraggyCliffBoulders(islandGrp, px0 + 7.5, py0 + 0.5, pz0 - 4.8, { count: 7, spreadX: 4.2, spreadZ: 3.4, scale: 2.45, seed: 10601 });
  const octSubPlinth = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, peakSkirtH, 8), wm.mossStone);
  octSubPlinth.position.y = -peakSkirtH * 0.5 + 0.10;
  octSubPlinth.rotation.y = Math.PI / 8;
  peakGrp.add(octSubPlinth);
  const octPlinth = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 5.5, 0.74, 8), wm.mossStone);
  octPlinth.position.y = 0.32;
  octPlinth.rotation.y = Math.PI / 8;
  peakGrp.add(octPlinth);
  for (let c = 0; c < 8; c++) {
    const ca = (c / 8) * TAU + Math.PI / 8;
    const cxP = Math.cos(ca) * 4.15, czP = Math.sin(ca) * 4.15;
    addBambooCulm(peakGrp, [cxP, 0.68, czP], [cxP, 4.12, czP], 0.125, wm.bambooCulmFresh, 0.65);
    if (c !== 4) {
      const nb = ((c + 1) / 8) * TAU + Math.PI / 8;
      addBambooCulm(peakGrp, [cxP, 1.38, czP], [Math.cos(nb) * 4.15, 1.38, Math.sin(nb) * 4.15], 0.06, wm.bambooCulmSeasoned, 0.7);
    }
  }
  const ttPlaque = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.56, 0.11), wm.plaqueTingtao);
  ttPlaque.position.set(-4.08, 3.72, 0);
  ttPlaque.rotation.y = -Math.PI * 0.5;
  peakGrp.add(ttPlaque);
  const octRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.22, outerR: 6.45, rise: 2.48, cornerLift: 0.42, radialSegs: 6 });
  const orm = new THREE.Mesh(octRoof, wm.bambooRoofShingle);
  orm.position.y = 4.14;
  peakGrp.add(orm);

  for (const side of [-1, 1]) {
    const halfRock = new THREE.Mesh(new THREE.IcosahedronGeometry(2.05, 1), wm.mossStone);
    halfRock.position.set(side * 1.48, 1.35, 8.2);
    halfRock.scale.set(0.78, 1.55, 1.15);
    halfRock.rotation.z = side * -0.24;
    peakGrp.add(halfRock);
  }
  const fluteMaster = buildSongFigure({ role: 'scholar', scale: 1.08, seed: 10699 });
  fluteMaster.position.set(px0 + 1.5, py0 + 0.72, pz0 + 1.6);
  fluteMaster.rotation.y = Math.PI * 0.48; // 面向浩瀚无边东海吹箫！
  const jadeFlute = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), wm.baguaJade);
  jadeFlute.rotation.z = Math.PI * 0.42;
  jadeFlute.position.set(0.18, 1.40, 0.24);
  fluteMaster.add(jadeFlute);
  dynamicGroup.add(fluteMaster);

  // 九宫八卦青玉大坛与清音竹莊内落英神剑演武弟子（动态旋身舞剑！）
  const swordDisciples = [];
  for (const [dx, dy, dz, r, spd, sd] of [
    [bx0, altarY + 0.68, bz0, 3.6, 1.15, 10681],
    [vx + 2.2, vG(2.2, 7.5) + 0.14, vz + 7.5, 2.2, 1.35, 10682],
  ]) {
    const disc = buildSongFigure({ role: 'scholar', scale: 1.01, seed: sd });
    disc.position.set(dx, dy, dz);
    const swordGrp = new THREE.Group();
    swordGrp.position.set(0.26, 1.12, 0.34);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.96), wm.steelBlade);
    blade.position.z = 0.38;
    swordGrp.add(blade);
    disc.add(swordGrp);
    dynamicGroup.add(disc);
    swordDisciples.push({ fig: disc, swordGrp, cx: dx, cy: dy, cz: dz, r, spd, phase: sd * 0.1 });
  }

  // 南澳「桃花渡」临海竹木长栈埠头 + 六角翠竹接风亭 + 停泊东海画舫与乌篷舟
  const dockX = 10420;
  let dockZ = 426;
  for (let zp = 385; zp <= 465; zp += 3) {
    if (groundAt(dockX, zp) < -0.22) { dockZ = zp; break; }
  }
  for (let pz = dockZ - 18; pz <= dockZ + 12; pz += 3.2) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 3.35), wm.bambooCulmSeasoned);
    deck.position.set(dockX, 1.48, pz);
    islandGrp.add(deck);
    for (const sx of [-1.82, 1.82]) {
      const h = Math.max(1.8, 1.48 - groundAt(dockX + sx, pz) + 1.2);
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, h, 7), wfMats.wetMossTimber);
      pile.position.set(dockX + sx, 1.48 - h * 0.5, pz);
      islandGrp.add(pile);
      if (pz < dockZ + 11) {
        addBambooCulm(islandGrp, [dockX + sx, 1.48, pz], [dockX + sx, 2.38, pz], 0.07, wm.bambooCulmFresh, 0.5);
      }
    }
  }
  {
    const pavZ = dockZ - 18.0;
    let maxDockPavG = -Infinity;
    for (const ox of [-3.5, 0, 3.5]) {
      for (const oz of [-3.5, 0, 3.5]) {
        maxDockPavG = Math.max(maxDockPavG, groundAt(dockX + ox, pavZ + oz));
      }
    }
    const pavY = Math.max(1.48, maxDockPavG + 0.22);
    const pav = new THREE.Group();
    pav.position.set(dockX, pavY, pavZ);
    islandGrp.add(pav);
    const hexBase = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.82, 6), wm.mossStone);
    hexBase.position.y = 0.05;
    pav.add(hexBase);
    for (let c = 0; c < 6; c++) {
      const ca = (c / 6) * TAU + Math.PI / 6;
      addBambooCulm(pav, [Math.cos(ca) * 2.65, 0.42, Math.sin(ca) * 2.65], [Math.cos(ca) * 2.65, 3.25, Math.sin(ca) * 2.65], 0.105, wm.bambooCulmFresh, 0.6);
    }
    const hexRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.25, rise: 1.75, cornerLift: 0.30, radialSegs: 5 });
    const hrm = new THREE.Mesh(hexRoof, wm.bambooRoofShingle);
    hrm.position.y = 3.28;
    pav.add(hrm);
    colliders?.push({
      type: 'box',
      min: [dockX - 3.2, pavY - 0.5, pavZ - 3.2],
      max: [dockX + 3.2, pavY + 5.0, pavZ + 3.2],
    });
  }
  if (groundAt(dockX + 8, dockZ + 10) < -0.28) {
    const seaBarge = buildJiangnanPleasureBarge({ mats, wfMats, builders, seed: 10488, scale: 0.90 });
    seaBarge.position.set(dockX + 8, 0.05, dockZ + 10);
    seaBarge.rotation.y = -0.35;
    seaBarge.userData.origin = seaBarge.position.clone();
    seaBarge.userData.speed = 0;
    dynamicGroup.add(seaBarge);
    boats?.push(seaBarge);
  }
  if (builders?.createBoat && boatMaterials && groundAt(dockX - 6, dockZ + 8) < -0.22) {
    const skiff = builders.createBoat(boatMaterials, { canopy: true, sail: true, action: 'idle' });
    skiff.position.set(dockX - 6, 0.22, dockZ + 8);
    skiff.rotation.y = 0.42;
    Object.assign(skiff.userData, { origin: skiff.position.clone(), phase: 1.1, speed: 0 });
    dynamicGroup.add(skiff);
    boats?.push(skiff);
  }

  // 贯穿桃花渡、九宫八卦阵、清音竹庄、北岭幽篁坞与弹指峰的蜿蜒鹅卵石花径
  const pathPoints2D = [];
  if (builders?.ribbon) {
    const buildIslandTrail = (pts, w = 2.2) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const steps = Math.max(24, Math.ceil(curve.getLength() / 4.5));
      const samples = [];
      for (let s = 0; s <= steps; s++) {
        const pt = curve.getPointAt(s / steps);
        const gy = groundAt(pt.x, pt.z);
        if (gy < 0.75) continue;
        samples.push([pt.x, gy + 0.08, pt.z]);
        pathPoints2D.push([pt.x, pt.z]);
        groundAt.addPavedZone?.(pt.x - 2.2, pt.x + 2.2, pt.z - 2.2, pt.z + 2.2);
      }
      if (samples.length >= 4) builders.ribbon(islandGrp, samples, w, wm.pebbleGardenPath);
    };
    buildIslandTrail([
      [dockX, dockZ - 17],
      [10412, 345],
      [10396, 268],
      [10420, vz + 35],
    ], 2.5);
    buildIslandTrail([
      [10402, 248],
      [10336, 232],
      [bx0 + 13, bz0 + 6],
    ], 2.2);
    buildIslandTrail([
      [10442, 224],
      [10528, 186],
      [10592, 152],
      [px0 - 6, pz0 + 4],
    ], 2.2);
    buildIslandTrail([
      [bx0, bz0 - 14],
      [10235, 92],
      [10328, 38],
      [10420, 72],
    ], 1.9);
  }

  // 4) 720m × 540m 全岛 2,800+ 株【老·壮·青·幼四代四形态】奇门桃花海！
  //    形态一：千年卧龙盘根老桃 (ancientPeach, scale 1.32..2.18，偏斜扭曲)
  //    形态二：双干分叉连理壮桃 (twinPeach, scale 0.92..1.58，双冠错落)
  //    形态三：单干鹿角青盛绯桃 (peach, scale 0.68..1.35)
  //    形态四：纤秀初绽新栽幼桃 (youngPeach, scale 0.36..0.74，林缘丛生)
  const ancTrunks = [], ancCrimson = [], ancDeep = [], ancSoft = [], ancPale = [];
  const twinTrunks = [], twinCrimson = [], twinDeep = [], twinSoft = [], twinPale = [];
  const primeTrunks = [], primeCrimson = [], primeDeep = [], primeSoft = [], primePale = [];
  const youngTrunks = [], youngDeep = [], youngSoft = [], youngPale = [];
  const driftMatrices = [];

  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
  const tiltEuler = new THREE.Euler();

  // 20 处自然演替「母树花坞」核心锚点（老树领群、双叉伴生、幼苗外拱）
  const groveCenters = [
    [10145, 185], [10190, 95], [10195, 295], [10265, 65], [10285, 325],
    [10345, 20], [10355, 285], [10360, 115], [10425, 25], [10485, 45],
    [10495, 245], [10480, 345], [10555, 85], [10565, 215], [10550, 315],
    [10625, 45], [10635, 235], [10695, 155], [10130, 240], [10665, 285],
  ];

  const onGardenPath = (x, z) => {
    for (let p = 0; p < pathPoints2D.length; p++) {
      const dx = x - pathPoints2D[p][0], dz = z - pathPoints2D[p][1];
      if (dx * dx + dz * dz < 9.5) return true;
    }
    return false;
  };

  const totalCandidates = 3450;
  for (let i = 0; i < totalCandidates; i++) {
    let tx, tz, forcedMorph = -1; // 0=古桃, 1=双叉壮桃, 2=单干青桃, 3=幼桃苗
    if (i < 396) {
      // 九宫八卦奇门十一重迷阵环（36 槽 × 11 环）
      const ring = Math.floor(i / 36);
      const slot = i % 36;
      if (slot % 4 === 0 && (ring + Math.floor(slot / 4)) % 3 === 0) continue;
      const a = (slot / 36) * TAU + ring * 0.17;
      const r = 17.5 + ring * 6.2;
      tx = bx0 + Math.cos(a) * r * 1.12 + (hash2(i, 2) - 0.5) * 1.4;
      tz = bz0 + Math.sin(a) * r * 0.98 + (hash2(i, 4) - 0.5) * 1.4;
      forcedMorph = ring === 0 ? 0 : (slot % 5 === 0 ? 1 : (slot % 7 === 0 ? 3 : 2));
    } else if (i < 1396) {
      // 20 处母树花坞簇团（每坞 50 株：老树居中 -> 双叉大树 -> 青壮树 -> 外缘幼苗）
      const gIdx = (i - 396) % groveCenters.length;
      const localK = Math.floor((i - 396) / groveCenters.length);
      const [gx, gz] = groveCenters[gIdx];
      const a = localK * 2.399963 + gIdx * 0.7;
      const r = localK < 6
        ? (3.2 + localK * 3.4)
        : (10.5 + Math.sqrt((localK - 6) / 44) * 46.0);
      tx = gx + Math.cos(a) * r * 1.15 + (hash2(i, 5) - 0.5) * 3.6;
      tz = gz + Math.sin(a) * r * 0.95 + (hash2(i, 6) - 0.5) * 3.6;
      forcedMorph = localK < 6 ? 0 : (localK < 18 ? 1 : (localK >= 36 ? 3 : 2));
    } else {
      // 720m × 540m 漫山遍野自然散生覆盖
      const k = i - 1396;
      const nRest = totalCandidates - 1396;
      const a = k * 2.399963;
      const rf = Math.pow((k + 0.5) / nRest, 0.54);
      tx = ix + Math.cos(a) * 342 * rf + (hash2(i, 3) - 0.5) * 12.0;
      tz = iz + Math.sin(a) * 252 * rf + (hash2(i, 7) - 0.5) * 10.0;
    }

    if (Math.hypot(tx - bx0, tz - bz0) < 16.0) continue;
    if (Math.abs(tx - vx) < 31.5 && Math.abs(tz - vz) < 34.5) continue;
    if (Math.hypot(tx - px0, tz - pz0) < 12.5) continue;
    if (Math.abs(tx - dockX) < 7.5 && tz > dockZ - 22) continue;
    if (onGardenPath(tx, tz)) continue;

    const gy = groundAt(tx, tz);
    if (gy < 0.92) continue;

    const mRoll = hash2(i, 13);
    const morph = forcedMorph >= 0
      ? forcedMorph
      : (mRoll < 0.16 ? 0 : (mRoll < 0.44 ? 1 : (mRoll < 0.76 ? 2 : 3)));

    let sc, sxSpread, syFactor;
    if (morph === 0) {
      sc = 1.32 + hash2(i, 11) * 0.86;
      sxSpread = 1.05 + hash2(i, 17) * 0.24;
      syFactor = 0.82 + hash2(i, 23) * 0.24;
    } else if (morph === 1) {
      sc = 0.92 + hash2(i, 11) * 0.66;
      sxSpread = 1.02 + hash2(i, 17) * 0.18;
      syFactor = 0.90 + hash2(i, 23) * 0.24;
    } else if (morph === 2) {
      sc = 0.66 + hash2(i, 11) * 0.68;
      sxSpread = 0.92 + hash2(i, 17) * 0.18;
      syFactor = 0.94 + hash2(i, 23) * 0.30;
    } else {
      sc = 0.36 + hash2(i, 11) * 0.38;
      sxSpread = 0.95 + hash2(i, 17) * 0.15;
      syFactor = 0.95 + hash2(i, 23) * 0.28;
    }

    const yaw = hash2(i, 19) * TAU;
    const leanAmp = morph === 0 ? 0.18 : (morph === 1 ? 0.10 : 0.06);
    const leanX = (hash2(i, 29) - 0.5) * leanAmp;
    const leanZ = (hash2(i, 31) - 0.5) * leanAmp;
    tiltEuler.set(leanX, yaw, leanZ, 'YXZ');
    tmpQ.setFromEuler(tiltEuler);
    tmpP.set(tx, gy - 0.06, tz);
    tmpS.set(sc * sxSpread, sc * syFactor, sc * sxSpread);
    tmpM.compose(tmpP, tmpQ, tmpS);
    const matCopy = tmpM.clone();

    const hueRoll = hash2(i, 43);
    if (morph === 0) {
      ancTrunks.push(matCopy);
      if (hueRoll < 0.34) ancCrimson.push(matCopy);
      else if (hueRoll < 0.68) ancDeep.push(matCopy);
      else if (hueRoll < 0.88) ancSoft.push(matCopy);
      else ancPale.push(matCopy);
      if (driftMatrices.length < 380) {
        const dSc = sc * (1.0 + hash2(i, 53) * 0.6);
        tmpP.set(tx + (hash2(i, 59) - 0.5) * 1.1, gy + 0.02, tz + (hash2(i, 61) - 0.5) * 1.1);
        tiltEuler.set(0, yaw * 0.7, 0);
        tmpQ.setFromEuler(tiltEuler);
        tmpS.set(dSc, 1.0, dSc);
        tmpM.compose(tmpP, tmpQ, tmpS);
        driftMatrices.push(tmpM.clone());
      }
    } else if (morph === 1) {
      twinTrunks.push(matCopy);
      if (hueRoll < 0.28) twinCrimson.push(matCopy);
      else if (hueRoll < 0.60) twinDeep.push(matCopy);
      else if (hueRoll < 0.86) twinSoft.push(matCopy);
      else twinPale.push(matCopy);
    } else if (morph === 2) {
      primeTrunks.push(matCopy);
      if (hueRoll < 0.22) primeCrimson.push(matCopy);
      else if (hueRoll < 0.56) primeDeep.push(matCopy);
      else if (hueRoll < 0.84) primeSoft.push(matCopy);
      else primePale.push(matCopy);
    } else {
      youngTrunks.push(matCopy);
      if (hueRoll < 0.35) youngDeep.push(matCopy);
      else if (hueRoll < 0.78) youngSoft.push(matCopy);
      else youngPale.push(matCopy);
    }
  }

  const instMeshes = [];
  const addInst = (geo, mat, list, cast = true, isTrunk = false) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((m, idx) => im.setMatrixAt(idx, m));
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = cast;
    im.receiveShadow = true;
    if (isTrunk) im.userData.isTreeTrunkCollider = true;
    dynamicGroup.add(im);
    instMeshes.push(im);
  };
  addInst(wg.ancientPeachTrunkGeom, wm.peachBarkAncient, ancTrunks, true, true);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomCrimson, ancCrimson);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomDeep, ancDeep);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomSoft, ancSoft);
  addInst(wg.ancientPeachBlossomGeom, wm.peachBlossomPale, ancPale);

  addInst(wg.twinPeachTrunkGeom, wm.peachBark, twinTrunks, true, true);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomCrimson, twinCrimson);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomDeep, twinDeep);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomSoft, twinSoft);
  addInst(wg.twinPeachBlossomGeom, wm.peachBlossomPale, twinPale);

  addInst(wg.peachTrunkGeom, wm.peachBark, primeTrunks, true, true);
  addInst(wg.peachBlossomGeom, wm.peachBlossomCrimson, primeCrimson);
  addInst(wg.peachBlossomGeom, wm.peachBlossomDeep, primeDeep);
  addInst(wg.peachBlossomGeom, wm.peachBlossomSoft, primeSoft);
  addInst(wg.peachBlossomGeom, wm.peachBlossomPale, primePale);

  addInst(wg.youngPeachTrunkGeom, wm.peachBarkYoung, youngTrunks, true, true);
  addInst(wg.youngPeachBlossomGeom, wm.peachBlossomDeep, youngDeep);
  addInst(wg.youngPeachBlossomGeom, wm.peachBlossomSoft, youngSoft);
  addInst(wg.youngPeachBlossomGeom, wm.peachBlossomPale, youngPale);

  addInst(wg.petalDriftGeom, wm.petalDrift, driftMatrices, false);

  const totalTrees = ancTrunks.length + twinTrunks.length + primeTrunks.length + youngTrunks.length;

  // 5) 漫岛随海风翻飞旋舞的 960 枚真实三维弧面桃瓣薄片（InstancedMesh，100% 根除粉色正方块 THREE.Points！）
  const petalCount = 960;
  const petalState = new Float32Array(petalCount * 5); // x, y, z, phase, scale
  const petalInst = new THREE.InstancedMesh(wg.singlePetalFlakeGeom, wm.petalFlakeMat, petalCount);
  petalInst.name = 'peach-island-3d-fluttering-petals';
  petalInst.frustumCulled = false;
  const pDummy = new THREE.Object3D();
  const pColor = new THREE.Color();
  const petalHexes = [0xffb7ce, 0xf68eae, 0xffdae6, 0xec6d94];
  for (let i = 0; i < petalCount; i++) {
    const a = hash2(i, 31) * TAU;
    const r = Math.sqrt(hash2(i, 37)) * 310;
    const px = ix + Math.cos(a) * r;
    const pz = iz + Math.sin(a) * r * 0.74;
    const py = Math.max(1.5, groundAt(px, pz)) + 0.8 + hash2(i, 41) * 16.5;
    const ph = hash2(i, 47) * TAU;
    const sc = 0.75 + hash2(i, 53) * 0.65;
    petalState[i * 5] = px;
    petalState[i * 5 + 1] = py;
    petalState[i * 5 + 2] = pz;
    petalState[i * 5 + 3] = ph;
    petalState[i * 5 + 4] = sc;
    pDummy.position.set(px, py, pz);
    pDummy.rotation.set(ph, ph * 1.3, ph * 0.7);
    pDummy.scale.setScalar(sc);
    pDummy.updateMatrix();
    petalInst.setMatrixAt(i, pDummy.matrix);
    pColor.setHex(petalHexes[i % petalHexes.length]);
    petalInst.setColorAt(i, pColor);
  }
  petalInst.instanceMatrix.needsUpdate = true;
  if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
  dynamicGroup.add(petalInst);
  instMeshes.push(petalInst);

  return {
    instMeshes,
    totalTrees,
    ageCounts: {
      ancient: ancTrunks.length,
      prime: twinTrunks.length + primeTrunks.length,
      young: youngTrunks.length,
    },
    update(dt, t) {
      fluteMaster.rotation.y = Math.PI * 0.48 + Math.sin(t * 1.1) * 0.16;
      fluteMaster.rotation.z = Math.sin(t * 1.65) * 0.04;
      for (const sd of swordDisciples) {
        const ang = t * sd.spd + sd.phase;
        const px = sd.cx + Math.cos(ang) * sd.r;
        const pz = sd.cz + Math.sin(ang * 2) * sd.r * 0.55;
        const dx = -Math.sin(ang) * sd.r * sd.spd;
        const dz = Math.cos(ang * 2) * 2 * sd.r * 0.55 * sd.spd;
        sd.fig.position.set(px, sd.cy + Math.abs(Math.sin(ang * 3)) * 0.06, pz);
        sd.fig.rotation.y = Math.atan2(dx, dz) + Math.sin(ang * 4) * 0.45;
        sd.swordGrp.rotation.x = Math.sin(ang * 5) * 0.72;
        sd.swordGrp.rotation.z = Math.cos(ang * 4) * 0.58;
      }
      for (let i = 0; i < petalCount; i++) {
        const base = i * 5;
        const ph = petalState[base + 3];
        const sc = petalState[base + 4];
        petalState[base] += Math.sin(t * 0.85 + ph) * dt * 1.35;
        petalState[base + 1] -= (0.68 + 0.24 * Math.cos(ph)) * dt;
        petalState[base + 2] += Math.cos(t * 0.68 + ph) * dt * 0.95;
        const minG = Math.max(0.8, groundAt(petalState[base], petalState[base + 2]) + 0.15);
        if (petalState[base + 1] < minG) {
          const na = (ph * 7.13 + t * 0.11) % TAU;
          const nr = Math.sqrt((i + 0.5) / petalCount) * 295;
          petalState[base] = ix + Math.cos(na) * nr;
          petalState[base + 2] = iz + Math.sin(na) * nr * 0.74;
          petalState[base + 1] = Math.max(2.0, groundAt(petalState[base], petalState[base + 2])) + 14.5 + (ph % 5.5);
        }
        pDummy.position.set(petalState[base], petalState[base + 1], petalState[base + 2]);
        pDummy.rotation.set(t * 1.9 + ph, t * 1.35 + ph * 1.7, Math.sin(t * 2.4 + ph) * 0.85);
        pDummy.scale.setScalar(sc);
        pDummy.updateMatrix();
        petalInst.setMatrixAt(i, pDummy.matrix);
      }
      petalInst.instanceMatrix.needsUpdate = true;
    },
  };
}

