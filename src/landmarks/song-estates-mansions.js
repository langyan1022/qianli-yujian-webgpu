import * as THREE from 'three/webgpu';
import { buildSongFigure, buildAnimatedSongWalker } from '../song-creatures.js';
import {
  addSongGuardianLionPair,
  addSongDrumStonePair,
  addMullionedWindowOrDoor,
  addDougongBracketRow,
  buildSongSteppedApproach,
  registerWalkablePlatform,
  getCurvedXieshanRoofGeometries,
  addCraggyCliffBoulders,
  getSongArchKitMaterials,
  getSongArchTextures,
} from '../song-architecture-kit.js';
import { getSongCityWallMaterials, addBatteredBrickBlock, buildSongWallParapets } from '../song-city-wall-kit.js';
import { createOctagonalCurvedRoofGeometry } from '../song-pagoda.js';
import { populateOrganicLotusDrifts } from '../waterfront-kit.js';
import { addSongBambooClump } from '../plains-and-basins.js';
import { addOpenCarvedDoors, furnishYamenCourtroom } from '../song-interiors.js';
import {
  TAU,
  clamp,
  pushLocalBoxCollider,
  getSongCityLandmarkMaterials,
  localBox,
  localCyl,
  addCurvedHallRoof,
} from './song-landmark-materials.js';

// ============================================================================
// 8. 北宋「大户人家」（城内缙绅世家门第 urbanGentry / 乡镇村落耕读大户庄院 townSquire）
// 规制：五岳朝天马头墙封火院 + 一进广亮乌头大门（抱鼓石/石狮/栓马桩/上马石/迎门雕花照壁）
//       + 二进抄手游廊、东西厢房（乡绅配高脚义仓石磨晒匾）、太平铜水缸与崇台五开间正堂
//       + 三进镂空圆月洞门、二层藏书闺阁绣楼、太湖奇石假山、翡翠荷花池与漱玉亭！
// ============================================================================
export function buildSongGentryManor({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  style = 'urbanGentry', // 'urbanGentry' | 'townSquire'
  mats,
  groundAt,
  colliders,
  builders = {},
  seed = 131,
}) {
  void mats;
  void builders;
  const lm = getSongCityLandmarkMaterials();
  const isUrban = style !== 'townSquire';
  const compW = 24.6 * scale;
  const compL = 32.4 * scale;
  const hw = compW * 0.5;
  const hl = compL * 0.5;
  const cY = Math.cos(yaw);
  const sY = Math.sin(yaw);

  // 采样四角与中心地面高度，确保庄院稳扎平缓干爽陆地且绝不压占官道河渠
  const samplePts = [];
  for (const lx of [-hw * 0.92, 0, hw * 0.92]) {
    for (const lz of [-hl * 0.92, 0, hl * 0.92]) {
      const wx = x + lx * cY + lz * sY;
      const wz = z - lx * sY + lz * cY;
      samplePts.push(groundAt(wx, wz));
    }
  }
  const minG = Math.min(...samplePts);
  const maxG = Math.max(...samplePts);
  const baseG = maxG + 0.04;
  if (minG < 0.72 || maxG - minG > 3.6) return null;
  if (groundAt.isInPaddy?.(x, z, Math.max(hw, hl) + 3.5)) return null;
  if (groundAt.collisionGuard) {
    if (groundAt.collisionGuard.obbOverlapsRoad(x, z, hw + 0.6, hl + 0.6, yaw, 0.35)) return null;
    if (groundAt.collisionGuard.obbOverlapsObstacle(x, z, hw + 0.4, hl + 0.4, yaw, 0.25, 'buildingOnly')) return null;
  }

  const g = new THREE.Group();
  g.name = isUrban ? 'song-urban-gentry-manor' : 'song-town-squire-manor';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  const mainRoofMat = isUrban ? lm.celadonGlazeRoof : lm.greyTileRoof;

  // 0) 整体深扎青石台基裙座（彻底杜绝缓坡悬空）+ 满铺青白石板院坪
  localBox(g, [24.6, 3.0, 32.4], [0, -1.45, 0], lm.ashlarStone);
  localBox(g, [24.1, 0.22, 31.8], [0, 0.06, 0], lm.slatePave);

  // 东西两侧粉墙黛瓦「五岳朝天马头墙」封火高垣 (x = ±12.0, z = -15.6 .. +14.2)
  const wallH = 2.85;
  for (const sx of [-12.0, 12.0]) {
    localBox(g, [0.42, 0.62, 29.8], [sx, 0.31, -0.7], lm.ashlarStone);
    localBox(g, [0.36, wallH - 0.55, 29.8], [sx, 0.58 + (wallH - 0.55) * 0.5, -0.7], lm.whitePlaster);
    localBox(g, [0.56, 0.18, 30.1], [sx, wallH + 0.08, -0.7], lm.greyTileRoof);
    // 三段跌落式徽浙宋风「马头封火山墙」垛头 + 鹊尾翘角
    for (const mz of [9.2, -0.8, -10.8]) {
      for (const [stepIdx, stepW, stepH] of [[0, 3.4, 0.46], [1, 2.2, 0.90], [2, 1.05, 1.32]]) {
        localBox(g, [0.40, 0.46, stepW], [sx, wallH + 0.22 + stepIdx * 0.42, mz], lm.whitePlaster);
        localBox(g, [0.60, 0.14, stepW + 0.28], [sx, wallH + stepH + 0.06, mz], lm.greyTileRoof);
      }
      localBox(g, [0.22, 0.26, 0.18], [sx, wallH + 1.50, mz + 0.62], lm.greyTileRoof);
      localBox(g, [0.22, 0.26, 0.18], [sx, wallH + 1.50, mz - 0.62], lm.greyTileRoof);
    }
  }
  // 北后花园封火院墙 (z = -15.6)
  localBox(g, [24.2, 0.62, 0.42], [0, 0.31, -15.6], lm.ashlarStone);
  localBox(g, [24.2, wallH - 0.55, 0.36], [0, 0.58 + (wallH - 0.55) * 0.5, -15.6], lm.whitePlaster);
  localBox(g, [24.5, 0.18, 0.58], [0, wallH + 0.08, -15.6], lm.greyTileRoof);

  // 南临街八字粉墙翼垣 + 镂空木雕「什锦漏窗」(z = +14.2)
  for (const sx of [-7.9, 7.9]) {
    localBox(g, [8.2, 0.62, 0.42], [sx, 0.31, 14.2], lm.ashlarStone);
    localBox(g, [8.2, wallH - 0.55, 0.36], [sx, 0.58 + (wallH - 0.55) * 0.5, 14.2], lm.whitePlaster);
    localBox(g, [8.4, 0.18, 0.58], [sx, wallH + 0.08, 14.2], lm.greyTileRoof);
    // 嵌墙十字海棠漏窗框格
    for (const wx of [sx - 1.9, sx + 1.9]) {
      localBox(g, [1.28, 0.92, 0.42], [wx, 1.72, 14.2], lm.cedarTimber);
      localBox(g, [1.04, 0.68, 0.44], [wx, 1.72, 14.2], lm.ashlarStone);
      localBox(g, [1.06, 0.07, 0.46], [wx, 1.72, 14.2], lm.lightCedar);
      localBox(g, [0.07, 0.70, 0.46], [wx, 1.72, 14.2], lm.lightCedar);
    }
  }

  // ==========================================================================
  // 1) 一进：广亮乌头高门楼 (z = +13.8) + 抱鼓石/石狮 + 雕狮栓马桩 + 上马石 + 迎门照壁
  // ==========================================================================
  localBox(g, [8.0, 0.54, 4.2], [0, 0.27, 13.8], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: 13.8, width: 8.0, depth: 4.2, topY: 0.54 });
  buildSongSteppedApproach(g, {
    x: 0,
    zStart: 15.85,
    yStart: 0.54,
    zEnd: 16.95,
    yEnd: 0.02,
    width: 4.2,
    withSpiritWay: false,
  });

  // 门楼四柱与退进式「广亮大门」门樘
  for (const px of [-3.4, -1.65, 1.65, 3.4]) {
    for (const pz of [12.15, 15.45]) {
      localCyl(g, 0.12, 0.14, 3.45, [px, 0.54 + 1.72, pz], lm.vermilionTimber, 9);
      localCyl(g, 0.20, 0.23, 0.22, [px, 0.54 + 0.11, pz], lm.whiteMarble, 10);
    }
  }
  // 次间封墙与直棂小窗
  for (const sx of [-2.52, 2.52]) {
    localBox(g, [1.62, 3.25, 3.2], [sx, 0.54 + 1.62, 13.8], lm.whitePlaster);
    addMullionedWindowOrDoor(g, {
      width: 1.08,
      height: 1.08,
      pos: [sx, 0.54 + 1.85, 15.42],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  // 中央 2.9m 真实敞开乌头大门洞 + 八字内启朱红铜钉双扇板门（一目望穿前庭照壁与厅堂，彻底告别封死门墙！）
  localBox(g, [3.15, 0.42, 0.28], [0, 0.54 + 2.98, 13.95], lm.cedarTimber);
  for (const side of [-1, 1]) {
    localBox(g, [0.14, 2.76, 1.36], [side * 1.36, 0.54 + 1.44, 13.38], lm.vermilionTimber, side * 0.24);
    for (let r = 0; r < 4; r++) {
      localBox(g, [0.05, 0.05, 0.85], [side * 1.28, 0.54 + 0.65 + r * 0.52, 13.38], lm.goldPlaque, side * 0.24);
    }
  }
  // 低平青石门枕与门楣四枚六方门簪
  localBox(g, [2.95, 0.10, 0.26], [0, 0.54 + 0.05, 14.12], lm.ashlarStone);
  for (const zx of [-1.05, -0.35, 0.35, 1.05]) {
    localCyl(g, 0.10, 0.10, 0.26, [zx, 0.54 + 2.96, 14.18], lm.goldPlaque, 6, [Math.PI * 0.5, 0, 0]);
  }
  // 门楼斗栱、黑漆描金门第大匾（「诗礼第」/「耕读第」）与反宇飞檐九脊歇山顶
  addDougongBracketRow(g, {
    span: 6.8,
    x: 0,
    y: 0.54 + 3.28,
    z: 15.48,
    rotY: 0,
    count: 6,
    scale: 0.82,
    mat: lm.vermilionTimber,
  });
  localBox(g, [2.68, 0.66, 0.15], [0, 0.54 + 3.05, 15.54], lm.cedarTimber);
  localBox(
    g,
    [2.46, 0.52, 0.17],
    [0, 0.54 + 3.05, 15.56],
    isUrban ? lm.plaqueGentryUrban : lm.plaqueGentryTown,
  );
  addCurvedHallRoof(g, 9.2, 5.6, 1.52, [0, 0.54 + 3.52, 13.8], mainRoofMat);

  if (baseG >= 1.2) {
    for (const lx of [-2.05, 2.05]) {
      localCyl(g, 0.15, 0.13, 0.36, [lx, 0.54 + 2.72, 15.72], lm.lanternGlow, 8);
    }
  }

  // 门前汉白玉抱鼓石 + 城内缙绅门前威武双石狮 + 雕狮栓马桩 + 三级青石上马石
  addSongDrumStonePair(g, 15.82, 1.62, 0.92, lm.whiteMarble);
  if (isUrban) {
    addSongGuardianLionPair(g, 16.55, 2.65, 0.88, lm.whiteMarble);
  }
  for (const hx of [-5.8, -4.5]) {
    localBox(g, [0.38, 0.24, 0.38], [hx, 0.12, 15.65], lm.ashlarStone);
    localBox(g, [0.22, 1.32, 0.22], [hx, 0.78, 15.65], lm.whiteMarble);
    localCyl(g, 0.16, 0.13, 0.26, [hx, 1.56, 15.65], lm.goldPlaque, 8);
  }
  // 东侧三级踏步「上马石」
  localBox(g, [1.18, 0.26, 0.58], [5.35, 0.13, 15.65], lm.ashlarStone);
  localBox(g, [0.82, 0.52, 0.56], [5.53, 0.26, 15.65], lm.ashlarStone);
  localBox(g, [0.46, 0.78, 0.54], [5.71, 0.39, 15.65], lm.whiteMarble);

  // 入门迎面「须弥座青砖雕花大照壁」(z = +10.25，内外有别、藏风聚气)
  localBox(g, [5.8, 0.52, 0.64], [0, 0.26, 10.25], lm.whiteMarble);
  localBox(g, [5.4, 2.18, 0.44], [0, 0.52 + 1.09, 10.25], lm.whitePlaster);
  localBox(g, [3.6, 1.46, 0.50], [0, 0.52 + 1.10, 10.25], lm.ashlarStone);
  localCyl(g, 0.58, 0.58, 0.54, [0, 0.52 + 1.12, 10.25], lm.whiteMarble, 12, [Math.PI * 0.5, 0, 0]);
  addCurvedHallRoof(g, 6.5, 1.48, 0.58, [0, 0.52 + 2.22, 10.25], lm.greyTileRoof);

  // ==========================================================================
  // 2) 二进：抄手游廊 + 东西厢房（乡绅配高脚丰稔义仓+石磨晒匾）+ 太平铜水缸 + 五开间崇台正堂
  // ==========================================================================
  for (const sx of [-10.1, 10.1]) {
    const inSign = -Math.sign(sx);
    localBox(g, [2.2, 0.32, 13.6], [sx, 0.16, 3.8], lm.whiteMarble);
    for (let kz = -2.4; kz <= 10.2; kz += 2.5) {
      localCyl(g, 0.085, 0.095, 2.52, [sx + inSign * 0.92, 0.32 + 1.26, kz], lm.vermilionTimber, 8);
    }
    // 美人靠鹅颈木栏与檐下雕花倒挂楣子
    localBox(g, [0.08, 0.52, 12.6], [sx + inSign * 0.92, 0.32 + 0.44, 3.8], lm.vermilionTimber);
    localBox(g, [0.06, 0.26, 12.6], [sx + inSign * 0.92, 0.32 + 2.32, 3.8], lm.cedarTimber);
    addCurvedHallRoof(g, 2.9, 14.4, 0.72, [sx, 0.32 + 2.56, 3.8], lm.greyTileRoof);
  }

  // 西厢书斋花厅 (x = -7.2, z = +5.2)
  const buildWingHall = (wx, wz, facingSign) => {
    const faceX = wx + facingSign * 1.92;
    const faceRot = facingSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    localBox(g, [3.8, 0.42, 8.6], [wx, 0.21, wz], lm.ashlarStone);
    localBox(g, [3.5, 2.75, 8.2], [wx, 0.42 + 1.38, wz], lm.whitePlaster);
    addMullionedWindowOrDoor(g, {
      width: 1.72,
      height: 2.15,
      pos: [faceX, 0.42 + 1.12, wz],
      rotY: faceRot,
      isDoor: true,
      bays: 4,
      frameMat: lm.vermilionTimber,
      glowMat: lm.xuanPaperGlow,
    });
    for (const oz of [-2.45, 2.45]) {
      addMullionedWindowOrDoor(g, {
        width: 1.55,
        height: 1.18,
        pos: [faceX, 0.42 + 1.56, wz + oz],
        rotY: faceRot,
        isDoor: false,
        bays: 3,
        frameMat: lm.cedarTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
    addCurvedHallRoof(g, 4.9, 9.6, 1.12, [wx, 0.42 + 2.82, wz], lm.greyTileRoof);
  };
  buildWingHall(-7.2, 5.2, 1);

  if (isUrban) {
    buildWingHall(7.2, 5.2, -1);
  } else {
    // 乡镇村落大户特色：高脚防潮木构「丰稔义仓」粮仓楼 + 青石石磨 + 三只金黄晒谷竹匾！
    const gx = 7.1, gz = 5.4;
    for (const px of [-1.45, 0, 1.45]) {
      for (const pz of [-2.6, 0, 2.6]) {
        localBox(g, [0.34, 0.28, 0.34], [gx + px, 0.14, gz + pz], lm.ashlarStone);
        localCyl(g, 0.10, 0.11, 1.15, [gx + px, 0.72, gz + pz], lm.cedarTimber, 7);
        // 防鼠覆盆石笠盘
        localCyl(g, 0.24, 0.14, 0.10, [gx + px, 1.32, gz + pz], lm.whiteMarble, 8);
      }
    }
    localBox(g, [3.6, 0.18, 6.2], [gx, 1.42, gz], lm.lightCedar);
    localBox(g, [3.3, 2.35, 5.8], [gx, 1.51 + 1.18, gz], lm.cedarTimber);
    addMullionedWindowOrDoor(g, {
      width: 1.45,
      height: 1.88,
      pos: [gx - 1.68, 1.51 + 0.98, gz],
      rotY: -Math.PI * 0.5,
      isDoor: true,
      bays: 2,
      frameMat: lm.vermilionTimber,
      glowMat: lm.xuanPaperGlow,
    });
    addCurvedHallRoof(g, 4.6, 7.2, 1.18, [gx, 1.51 + 2.40, gz], lm.greyTileRoof);
    // 院前青石石磨与三只晒粮圆竹匾
    localCyl(g, 0.52, 0.56, 0.36, [4.2, 0.20, 8.2], lm.ashlarStone, 10);
    localCyl(g, 0.42, 0.42, 0.22, [4.2, 0.48, 8.2], lm.whiteMarble, 10);
    for (const [bx, bz] of [[3.8, 6.2], [4.9, 6.6], [3.9, 4.8]]) {
      localCyl(g, 0.58, 0.54, 0.08, [bx, 0.12, bz], lm.lightCedar, 10);
      localCyl(g, 0.48, 0.48, 0.06, [bx, 0.17, bz], lm.ochreAwning, 10);
    }
  }

  // 庭院双座鎏金太平防火铜水缸 (z = +2.3) + 青石鼓桌四石凳
  for (const vx of [-3.1, 3.1]) {
    localCyl(g, 0.46, 0.52, 0.22, [vx, 0.18, 2.35], lm.whiteMarble, 10);
    localCyl(g, 0.52, 0.38, 0.68, [vx, 0.62, 2.35], lm.goldPlaque, 12);
    localCyl(g, 0.46, 0.46, 0.05, [vx, 0.94, 2.35], lm.panPoolJade, 10);
  }
  localCyl(g, 0.62, 0.48, 0.64, [-2.8, 0.36, 7.2], lm.whiteMarble, 12);
  for (const [dx, dz] of [[-0.95, 0], [0.95, 0], [0, -0.95], [0, 0.95]]) {
    localCyl(g, 0.22, 0.18, 0.40, [-2.8 + dx, 0.24, 7.2 + dz], lm.whiteMarble, 9);
  }

  // 二进核心：汉白玉崇台五开间正堂大厅「世德堂 / 荣寿堂」(z = -1.55)
  const hallW = 14.6, hallD = 7.4, hallBaseY = 0.86, hallH = 4.05, hz = -1.55;
  localBox(g, [hallW + 1.4, hallBaseY, hallD + 1.8], [0, hallBaseY * 0.5, hz + 0.3], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: hz + 0.3, width: hallW + 1.4, depth: hallD + 1.8, topY: hallBaseY });
  buildSongSteppedApproach(g, {
    x: 0,
    zStart: hz + hallD * 0.5 + 1.15,
    yStart: hallBaseY,
    zEnd: hz + hallD * 0.5 + 2.85,
    yEnd: 0.08,
    width: 4.4,
    withSpiritWay: false,
  });
  // 月台汉白玉栏板望柱
  for (const sx of [-5.2, 5.2]) {
    localBox(g, [5.2, 0.52, 0.14], [sx, hallBaseY + 0.26, hz + hallD * 0.5 + 1.1], lm.whiteMarble);
  }
  localBox(g, [hallW - 0.5, hallH, hallD - 0.5], [0, hallBaseY + hallH * 0.5, hz], lm.whitePlaster);
  for (let px = -6.8; px <= 6.81; px += 2.72) {
    localCyl(g, 0.14, 0.16, hallH, [px, hallBaseY + hallH * 0.5, hz + hallD * 0.5 - 0.12], lm.vermilionTimber, 9);
    localCyl(g, 0.14, 0.16, hallH, [px, hallBaseY + hallH * 0.5, hz - hallD * 0.5 + 0.12], lm.vermilionTimber, 9);
  }
  // 前后两面均设通透「六抹格扇门窗」（前迎宾客、后通私家月洞花园，彻底杜绝盲墙！）
  for (const [fz, fry] of [[hz + hallD * 0.5 - 0.22, 0], [hz - hallD * 0.5 + 0.22, Math.PI]]) {
    for (const mx of [-2.72, 0, 2.72]) {
      addMullionedWindowOrDoor(g, {
        width: mx === 0 ? 2.35 : 1.98,
        height: 2.82,
        pos: [mx, hallBaseY + 1.46, fz],
        rotY: fry,
        isDoor: true,
        bays: 4,
        frameMat: lm.vermilionTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
    for (const wx of [-5.44, 5.44]) {
      addMullionedWindowOrDoor(g, {
        width: 1.72,
        height: 1.56,
        pos: [wx, hallBaseY + 2.02, fz],
        rotY: fry,
        isDoor: false,
        bays: 4,
        frameMat: lm.cedarTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
  }
  addDougongBracketRow(g, {
    span: hallW - 0.6,
    x: 0,
    y: hallBaseY + hallH - 0.20,
    z: hz + hallD * 0.5,
    rotY: 0,
    count: 9,
    scale: 0.86,
    mat: lm.vermilionTimber,
  });
  localBox(g, [3.25, 0.68, 0.16], [0, hallBaseY + hallH - 0.52, hz + hallD * 0.5 + 0.08], lm.cedarTimber);
  localBox(
    g,
    [3.02, 0.54, 0.18],
    [0, hallBaseY + hallH - 0.52, hz + hallD * 0.5 + 0.10],
    lm.plaqueGentryHall,
  );
  addCurvedHallRoof(g, hallW + 2.5, hallD + 2.3, 1.95, [0, hallBaseY + hallH + 0.10, hz], mainRoofMat);

  // ==========================================================================
  // 3) 三进内眷后花园：真镂空十四瓣「粉墙圆月洞门」+ 二层闺阁绣楼 + 太湖奇石锦鲤荷花池 + 漱玉亭
  // ==========================================================================
  const mgZ = -6.55;
  for (const sx of [-6.85, 6.85]) {
    localBox(g, [10.1, 2.55, 0.34], [sx, 1.28, mgZ], lm.whitePlaster);
    localBox(g, [10.3, 0.16, 0.52], [sx, 2.62, mgZ], lm.greyTileRoof);
    // 隔墙雕花什锦漏窗
    localBox(g, [1.55, 0.96, 0.40], [sx * 0.62, 1.52, mgZ], lm.cedarTimber);
    localBox(g, [1.32, 0.72, 0.42], [sx * 0.62, 1.52, mgZ], lm.ashlarStone);
  }
  // 中央圆月洞门过梁与 14 段青砖圆拱真镂空门洞（半径 1.28m，可一眼望穿荷塘太湖石！）
  localBox(g, [3.65, 0.42, 0.34], [0, 2.48, mgZ], lm.whitePlaster);
  localBox(g, [3.95, 0.18, 0.54], [0, 2.74, mgZ], lm.greyTileRoof);
  localBox(g, [2.45, 0.14, 0.44], [0, 0.10, mgZ], lm.whiteMarble);
  const moonR = 1.26, moonCY = 1.32, moonSegs = 14;
  for (let i = 0; i < moonSegs; i++) {
    const a = (i / moonSegs) * TAU;
    const bx = Math.cos(a) * moonR;
    const by = moonCY + Math.sin(a) * moonR;
    if (by < 0.16) continue;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.40), lm.ashlarStone);
    seg.position.set(bx, by, mgZ);
    seg.rotation.z = a + Math.PI * 0.5;
    seg.castShadow = true;
    g.add(seg);
  }

  // 西北隅：二层「藏书阁 / 闺阁绣楼」(x = -5.6, z = -11.6) + 二层美人靠凭栏佳人
  const lx = -5.6, lz = -11.6, lw = 8.2, ld = 5.2, lh1 = 2.65, lh2 = 2.35;
  localBox(g, [lw + 0.5, 0.38, ld + 0.5], [lx, 0.19, lz], lm.whiteMarble);
  localBox(g, [lw - 0.4, lh1, ld - 0.4], [lx, 0.38 + lh1 * 0.5, lz], lm.whitePlaster);
  for (const mx of [-2.2, 0, 2.2]) {
    addMullionedWindowOrDoor(g, {
      width: 1.65,
      height: mx === 0 ? 2.15 : 1.28,
      pos: [lx + mx, 0.38 + (mx === 0 ? 1.12 : 1.52), lz + ld * 0.5 - 0.18],
      rotY: 0,
      isDoor: mx === 0,
      bays: 3,
      frameMat: lm.vermilionTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  addCurvedHallRoof(g, lw + 1.6, ld + 1.5, 0.78, [lx, 0.38 + lh1 + 0.05, lz], mainRoofMat);

  const ly2 = 0.38 + lh1 + 0.35;
  localBox(g, [lw + 0.9, 0.15, ld + 0.9], [lx, ly2, lz], lm.lightCedar);
  localBox(g, [lw - 0.8, lh2, ld - 0.8], [lx, ly2 + lh2 * 0.5, lz], lm.cedarTimber);
  for (const ux of [-2.1, 0, 2.1]) {
    addMullionedWindowOrDoor(g, {
      width: 1.68,
      height: 1.32,
      pos: [lx + ux, ly2 + 1.26, lz + (ld - 0.8) * 0.5 + 0.03],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.vermilionTimber,
      glowMat: lm.roseSilkGlow,
    });
  }
  // 绣楼临池东向与南向美人靠雕栏
  localBox(g, [lw + 0.86, 0.52, 0.08], [lx, ly2 + 0.32, lz + ld * 0.5 + 0.40], lm.vermilionTimber);
  localBox(g, [0.08, 0.52, ld + 0.86], [lx + lw * 0.5 + 0.40, ly2 + 0.32, lz], lm.vermilionTimber);
  addCurvedHallRoof(g, lw + 1.8, ld + 1.7, 1.35, [lx, ly2 + lh2 + 0.08, lz], mainRoofMat);

  // 东北隅：私家「翡翠锦鲤荷花池」+ 白麻石平桥 + 多孔奇峭太湖石叠山 + 漱玉赏花亭 + 绯桃垂柳！
  const px = 4.6, pz = -10.9;
  localBox(g, [8.6, 0.30, 6.8], [px, 0.15, pz], lm.ashlarStone);
  localBox(g, [7.8, 0.14, 6.0], [px, 0.23, pz], lm.panPoolJade);
  // 池面翠绿荷叶、粉红荷花苞与红白锦鲤点缀
  for (const [ox, oz, lr, hasBloom] of [
    [-2.4, -1.5, 0.36, true], [-1.5, -2.0, 0.28, false], [1.8, 1.4, 0.38, true],
    [2.5, 0.6, 0.30, false], [-0.4, 1.9, 0.34, true], [2.1, -1.7, 0.32, false],
  ]) {
    localCyl(g, lr, lr * 0.92, 0.03, [px + ox, 0.32, pz + oz], lm.willowGreen, 9);
    if (hasBloom) {
      const bud = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 6), lm.peachBlossomPink);
      bud.position.set(px + ox + 0.05, 0.44, pz + oz);
      g.add(bud);
    }
  }
  for (const [kx, kz, kyaw] of [[-0.8, -0.4, 0.5], [0.7, 0.3, -0.9], [0.2, -1.1, 1.8]]) {
    localBox(g, [0.34, 0.05, 0.10], [px + kx, 0.30, pz + kz], lm.crimsonDrum, kyaw);
  }
  // 跨池白麻石折曲平桥
  localBox(g, [1.28, 0.16, 6.2], [px - 0.6, 0.38, pz], lm.whiteMarble);
  // 池北奇峭多孔「太湖石假山」与盛放绯桃树
  addCraggyCliffBoulders(g, px + 2.4, 0.92, pz - 2.2, {
    count: 5,
    spreadX: 1.15,
    spreadZ: 0.95,
    scale: 1.15,
    seed: seed + 19,
  });
  localCyl(g, 0.11, 0.19, 1.62, [px - 2.9, 0.82, pz - 2.3], lm.cedarTimber, 7, [0.10, 0, 0.15]);
  for (const [bAngX, bAngZ, bOffX, bOffZ] of [[-0.42, 0.44, 0.42, -0.32], [0.38, -0.42, -0.42, 0.30], [-0.22, -0.45, -0.34, -0.28]]) {
    localCyl(g, 0.055, 0.09, 1.28, [px - 2.9 + bOffX, 1.88, pz - 2.3 + bOffZ], lm.cedarTimber, 6, [bAngX, 0, bAngZ]);
  }
  for (const [cx0, cy0, cz0, cr, ry] of [
    [px - 2.9, 2.66, pz - 2.3, 0.80, 0.3],
    [px - 2.1, 2.40, pz - 1.9, 0.68, 1.2],
    [px - 3.6, 2.35, pz - 2.7, 0.66, 2.1],
    [px - 2.35, 2.24, pz - 2.8, 0.58, 0.8],
    [px - 3.35, 2.48, pz - 1.85, 0.56, 1.7],
    [px - 2.85, 2.94, pz - 2.25, 0.54, 2.6],
  ]) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(cr, 1), lm.peachBlossomPink);
    crown.position.set(cx0, cy0, cz0);
    crown.rotation.y = ry;
    crown.scale.set(1.48, 0.44, 1.34);
    g.add(crown);
  }
  // 池畔四角攒尖飞檐「漱玉亭」(x = +8.5, z = -12.8)
  const tx = 8.5, tz = -12.8;
  localBox(g, [3.1, 0.34, 3.1], [tx, 0.17, tz], lm.whiteMarble);
  for (const cx1 of [-1.22, 1.22]) {
    for (const cz1 of [-1.22, 1.22]) {
      localCyl(g, 0.08, 0.09, 2.48, [tx + cx1, 0.34 + 1.24, tz + cz1], lm.vermilionTimber, 8);
    }
  }
  localBox(g, [2.45, 0.42, 0.08], [tx, 0.34 + 0.32, tz - 1.22], lm.vermilionTimber);
  localBox(g, [0.08, 0.42, 2.45], [tx + 1.22, 0.34 + 0.32, tz], lm.vermilionTimber);
  addCurvedHallRoof(g, 4.1, 4.1, 1.38, [tx, 0.34 + 2.52, tz], mainRoofMat);

  // ==========================================================================
  // 4) 鲜活宅院人物：缙绅家主/老员外、二层绣楼凭栏千金小姐与庭前管家仆从
  // ==========================================================================
  const master = buildSongFigure({ role: 'scholar', scale: 1.03, seed: seed + 3 });
  master.position.set(-1.35, 0.14, 5.8);
  master.rotation.y = 0.35;
  g.add(master);

  const steward = buildSongFigure({ role: 'villager', scale: 1.0, seed: seed + 11 });
  steward.position.set(2.1, 0.14, 8.2);
  steward.rotation.y = -0.52;
  g.add(steward);

  const manorLady = buildSongFigure({ role: 'lady', scale: 0.99, seed: seed + 17 });
  manorLady.position.set(lx + 0.8, ly2 + 0.08, lz + ld * 0.5 + 0.12);
  manorLady.rotation.y = 0.42;
  g.add(manorLady);

  const halfExt = Math.max(compW, compL) * 0.5 + 1.6;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 1.2,
    yaw,
    kind: 'gentry-manor',
    ref: g,
  });
  // 仅阻挡正堂、绣楼与东西厢房实墙，彻底开放广亮大门、庭院、月洞门与登堂石阶！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, hallBaseY - 0.1, hz, hallW - 0.6, hallH + 2.0, hallD - 0.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, lx, 0.1, lz, lw - 0.6, lh1 + lh2 + 2.0, ld - 0.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -7.2, 0.1, 5.2, 3.6, 3.6, 8.2);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 7.2, 0.1, 5.2, 3.6, 3.6, 8.2);

  return { group: g, x, z, kind: 'gentry-manor', style };
}

// ============================================================================
// 8. 城内达官显贵四进园林大府邸（「尚書第」/「太師第」/「翰林第」，标准 68m × 46m，严格坐北朝南 yaw=0！）
//    - 西路四进正宅轴线（x = -10.5，宽 42m）：
//      南迎宾八字影壁与石狮上马石 -> 五开间广亮乌头洞开朱漆大门 -> 一进轿厅与倒座门房 ->
//      二进重檐垂花门、抄手游廊、东西厢房与汉白玉崇台重檐五开间「世德堂」 ->
//      三进内宅正房与东西耳房 -> 四进三层重檐高阁「千金藏書繡樓」！
//    - 东路私家山水大花园轴线（x = +19.5，宽 25m × 深 45m，双圆月洞门连通）：
//      真三维曲岸翡翠荷花锦鲤池（createRealisticLotusSystem）+ 汉白玉单孔拱桥 + 九曲红栏栈桥 +
//      临波「聽雨水榭」+ 太湖石叠山主峰顶六角「漱玉亭」+ 二层飞檐「望春閣」+ 曲廊松竹绯桃！
// ============================================================================
export function buildUrbanAristocratMansion({
  parent,
  figureParent = null,
  x,
  z,
  yaw = 0, // 严格默认坐北朝南！
  scale = 1,
  titleVariant = 0, // 0: 尚書第, 1: 太師第, 2: 翰林第
  mats,
  groundAt,
  colliders,
  seed = 601,
}) {
  const lm = getSongCityLandmarkMaterials();
  const compW = 68.0 * scale;
  const compL = 46.0 * scale;
  const hw = compW * 0.5;
  const hl = compL * 0.5;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);

  const samplePts = [
    [0, 0],
    [-hw * 0.9, -hl * 0.9],
    [hw * 0.9, -hl * 0.9],
    [hw * 0.9, hl * 0.9],
    [-hw * 0.9, hl * 0.9],
  ].map(([lx, lz]) => groundAt(x + lx * cY + lz * sY, z - lx * sY + lz * cY));
  const minG = Math.min(...samplePts);
  const maxG = Math.max(...samplePts);
  if (minG < 0.72 || maxG - minG > 5.5) return null;
  const baseG = maxG + 0.04;

  const g = new THREE.Group();
  g.name = 'song-urban-aristocrat-mansion';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  const figRoot = figureParent || parent;
  const placeWorldFig = (lx, ly, lz, fyaw, role, sc = 1.0, fseed = 1) => {
    const f = buildSongFigure({ role, scale: sc, seed: fseed });
    const wx = x + (lx * cY + lz * sY) * scale;
    const wz = z + (-lx * sY + lz * cY) * scale;
    f.position.set(wx, baseG + 0.08 + ly * scale, wz);
    f.rotation.y = yaw + fyaw;
    figRoot.add(f);
  };

  const gatePlaqueMat = [lm.plaqueShangshu, lm.plaqueTaishi, lm.plaqueHanlin][titleVariant % 3];
  const roofGlaze = lm.celadonGlazeRoof;
  const skirtH = Math.max(2.6, (baseG - minG) + 1.9);

  // 0) 整座甲第大台基与四周徽浙官式高耸五叠「马头封火山墙」外垣 (x ∈ [-33.6, +33.6], z ∈ [-22.6, +20.8])
  localBox(g, [68.0, skirtH, 46.0], [0, -skirtH * 0.5 + 0.06, 0], lm.ashlarStone);
  localBox(g, [67.4, 0.22, 45.4], [0, 0.08, 0], lm.slatePave);

  const wallH = 3.35;
  for (const sx of [-33.4, 33.4]) {
    localBox(g, [0.46, 0.72, 43.6], [sx, 0.36, -0.9], lm.ashlarStone);
    localBox(g, [0.38, wallH - 0.65, 43.6], [sx, 0.68 + (wallH - 0.65) * 0.5, -0.9], lm.whitePlaster);
    localBox(g, [0.62, 0.20, 44.0], [sx, wallH + 0.10, -0.9], lm.greyTileRoof);
    for (const mz of [15.5, 4.5, -6.5, -17.5]) {
      for (const [stIdx, stW, stH] of [[0, 3.8, 0.50], [1, 2.4, 0.96], [2, 1.2, 1.42]]) {
        localBox(g, [0.44, 0.48, stW], [sx, wallH + 0.24 + stIdx * 0.45, mz], lm.whitePlaster);
        localBox(g, [0.66, 0.15, stW + 0.30], [sx, wallH + stH + 0.07, mz], lm.greyTileRoof);
      }
    }
  }
  // 北后墙
  localBox(g, [67.2, 0.72, 0.46], [0, 0.36, -22.5], lm.ashlarStone);
  localBox(g, [67.2, wallH - 0.65, 0.38], [0, 0.68 + (wallH - 0.65) * 0.5, -22.5], lm.whitePlaster);
  localBox(g, [67.6, 0.20, 0.64], [0, wallH + 0.10, -22.5], lm.greyTileRoof);

  // 中路与东路私家大花园之间的南北隔院花墙 (x = +7.5) + 两道真镂空圆券「月洞门」通往园林！
  for (const [za, zb] of [[-22.2, -13.2], [-9.2, 3.8], [7.8, 20.6]]) {
    const segL = zb - za, mz = (za + zb) * 0.5;
    localBox(g, [0.34, 2.78, segL], [7.5, 1.39, mz], lm.whitePlaster);
    localBox(g, [0.54, 0.18, segL + 0.2], [7.5, 2.86, mz], lm.greyTileRoof);
    if (segL > 8) {
      localBox(g, [0.42, 0.95, 1.65], [7.5, 1.56, mz], lm.cedarTimber);
      localBox(g, [0.44, 0.74, 1.42], [7.5, 1.56, mz], lm.ashlarStone);
    }
  }
  for (const mgZ of [5.8, -11.2]) {
    localBox(g, [0.36, 0.48, 4.0], [7.5, 2.62, mgZ], lm.whitePlaster);
    localBox(g, [0.56, 0.18, 4.2], [7.5, 2.90, mgZ], lm.greyTileRoof);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      const bz = Math.cos(a) * 1.36;
      const by = 1.38 + Math.sin(a) * 1.36;
      if (by < 0.18) continue;
      const archSeg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.64), lm.ashlarStone);
      archSeg.position.set(7.5, by, mgZ + bz);
      archSeg.rotation.x = -(a + Math.PI * 0.5);
      g.add(archSeg);
    }
  }

  // 南临街门庭：西路轴心 ax = -12.8 设五开间重檐广亮乌头大门（洞开迎宾！），东段花园南花墙配什锦漏窗
  const ax = -12.8;
  for (const [xa, xb] of [[-33.4, ax - 6.8], [ax + 6.8, 33.4]]) {
    const wLen = xb - xa, wx0 = (xa + xb) * 0.5;
    localBox(g, [wLen, 0.72, 0.46], [wx0, 0.36, 20.6], lm.ashlarStone);
    localBox(g, [wLen, wallH - 0.65, 0.38], [wx0, 0.68 + (wallH - 0.65) * 0.5, 20.6], lm.whitePlaster);
    localBox(g, [wLen + 0.3, 0.20, 0.62], [wx0, wallH + 0.10, 20.6], lm.greyTileRoof);
    for (let lx = xa + 4.2; lx <= xb - 4.2; lx += 5.6) {
      localBox(g, [1.45, 0.96, 0.44], [lx, 1.78, 20.6], lm.cedarTimber);
      localBox(g, [1.20, 0.72, 0.46], [lx, 1.78, 20.6], lm.ashlarStone);
    }
  }

  // 五开间广亮乌头朱漆大门楼 (x = ax, z = +20.2，中门八字大开，一眼望见轿厅与垂花门！)
  localBox(g, [13.8, 0.52, 4.8], [ax, 0.26, 20.2], lm.whiteMarble);
  buildSongSteppedApproach(g, { x: ax, zStart: 22.4, yStart: 0.52, zEnd: 23.6, yEnd: 0.05, width: 5.4, withSpiritWay: false });
  for (const px of [-6.0, -3.6, -1.75, 1.75, 3.6, 6.0]) {
    for (const pz of [18.2, 22.1]) {
      localCyl(g, 0.14, 0.16, 3.85, [ax + px, 0.52 + 1.92, pz], lm.vermilionTimber, 10);
      localCyl(g, 0.22, 0.25, 0.22, [ax + px, 0.52 + 0.11, pz], lm.whiteMarble, 10);
    }
  }
  for (const sx of [-4.8, 4.8]) {
    localBox(g, [2.35, 3.55, 3.7], [ax + sx, 0.52 + 1.78, 20.2], lm.whitePlaster);
    addMullionedWindowOrDoor(g, { width: 1.38, height: 1.25, pos: [ax + sx, 0.52 + 1.95, 22.08], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  // 中央 3.5m 敞开通透门洞 + 内侧半掩朱红鎏金铜钉大门扇
  for (const side of [-1, 1]) {
    localBox(g, [0.16, 3.25, 1.65], [ax + side * 1.60, 0.52 + 1.64, 19.65], lm.vermilionTimber, side * 0.24);
    for (let r = 0; r < 4; r++) {
      localBox(g, [0.06, 0.06, 0.95], [ax + side * 1.50, 0.52 + 0.75 + r * 0.62, 19.65], lm.goldPlaque, side * 0.24);
    }
  }
  addDougongBracketRow(g, { span: 12.2, x: ax, y: 0.52 + 3.65, z: 22.15, rotY: 0, count: 9, scale: 0.88, mat: lm.vermilionTimber });
  localBox(g, [3.35, 0.76, 0.18], [ax, 0.52 + 3.36, 22.30], gatePlaqueMat);
  addCurvedHallRoof(g, 15.6, 6.4, 1.88, [ax, 0.52 + 3.92, 20.2], roofGlaze);
  addSongDrumStonePair(g, 22.45, 2.05, 0.96, lm.whiteMarble);
  for (const lx of [-3.35, 3.35]) {
    localBox(g, [0.85, 0.62, 1.05], [ax + lx, 0.31, 22.65], lm.whiteMarble);
    localCyl(g, 0.34, 0.42, 0.92, [ax + lx, 1.04, 22.65], lm.whiteMarble, 8);
  }
  // 上马石 + 雕狮栓马桩 + 门前护院家丁
  localBox(g, [1.28, 0.30, 0.62], [ax + 7.6, 0.15, 22.1], lm.ashlarStone);
  localBox(g, [0.86, 0.58, 0.60], [ax + 7.8, 0.29, 22.1], lm.whiteMarble);
  for (const hx of [-8.4, -7.0]) {
    localBox(g, [0.24, 1.42, 0.24], [ax + hx, 0.72, 22.1], lm.whiteMarble);
    localCyl(g, 0.17, 0.14, 0.28, [ax + hx, 1.54, 22.1], lm.goldPlaque, 8);
  }
  placeWorldFig(ax - 2.4, 0.12, 22.1, 0.15, 'soldier', 1.02, seed + 1);
  placeWorldFig(ax + 2.4, 0.12, 22.1, -0.15, 'soldier', 1.02, seed + 2);

  // ==================== 【第一进：迎宾轿厅院落 z ∈ [+11.6, +18.2]】 ====================
  // 东侧停放八抬绿呢官轿，两侧倒座门房/账房，正中敞轩「轿厅」(z = +14.6)
  localBox(g, [9.6, 0.34, 4.2], [ax, 0.17, 14.6], lm.whiteMarble);
  for (const px of [-4.2, -1.5, 1.5, 4.2]) {
    for (const pz of [12.8, 16.4]) {
      localCyl(g, 0.12, 0.13, 3.05, [ax + px, 0.34 + 1.52, pz], lm.vermilionTimber, 8);
    }
  }
  addCurvedHallRoof(g, 11.2, 5.4, 1.32, [ax, 0.34 + 3.12, 14.6], lm.greyTileRoof);
  // 官轿（翠帷轿厢 + 长轿杠）
  localBox(g, [1.25, 1.62, 1.35], [ax - 6.8, 1.05, 15.6], lm.celadonGlazeRoof);
  localBox(g, [0.09, 0.09, 4.2], [ax - 7.48, 0.68, 15.6], lm.lightCedar);
  localBox(g, [0.09, 0.09, 4.2], [ax - 6.12, 0.68, 15.6], lm.lightCedar);
  for (const [sx, wFace] of [[-17.2, 1], [1.6, -1]]) {
    localBox(g, [4.2, 2.85, 6.2], [ax + sx, 1.48, 15.0], lm.whitePlaster);
    addCurvedHallRoof(g, 5.2, 7.2, 1.08, [ax + sx, 2.95, 15.0], lm.greyTileRoof);
    addMullionedWindowOrDoor(g, {
      width: 1.65, height: 2.08, pos: [ax + sx + wFace * 2.14, 1.16, 15.0],
      rotY: wFace > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, isDoor: true, bays: 3,
      frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
    });
  }

  // ==================== 【第二进：垂花门 + 抄手游廊 + 五开间重檐正堂「世德堂」 z ∈ [-3.2, +10.8]】 ====================
  // 二进隔墙与雕梁画栋重檐「垂花门」(z = +10.4)
  for (const sx of [-13.2, 13.2]) {
    localBox(g, [13.2, 2.68, 0.34], [ax + sx, 1.34, 10.4], lm.whitePlaster);
    localBox(g, [13.4, 0.16, 0.52], [ax + sx, 2.76, 10.4], lm.greyTileRoof);
  }
  localBox(g, [5.4, 0.38, 3.2], [ax, 0.19, 10.4], lm.whiteMarble);
  for (const px of [-2.15, 2.15]) {
    for (const pz of [9.1, 11.7]) {
      localCyl(g, 0.12, 0.13, 3.15, [ax + px, 0.38 + 1.58, pz], lm.vermilionTimber, 9);
    }
    // 垂莲柱悬雕金莲珠
    localCyl(g, 0.10, 0.08, 0.68, [ax + px * 0.58, 2.82, 11.82], lm.vermilionTimber, 8);
    localCyl(g, 0.15, 0.06, 0.24, [ax + px * 0.58, 2.40, 11.82], lm.goldPlaque, 8);
  }
  addCurvedHallRoof(g, 6.8, 4.4, 1.48, [ax, 0.38 + 3.22, 10.4], roofGlaze);

  // 东西两侧贯通二三进「抄手游廊」与东西大厢房 (z = +4.2)
  for (const sx of [-18.2, 18.2]) {
    const inS = -Math.sign(sx);
    localBox(g, [2.3, 0.32, 22.8], [ax + sx, 0.16, -0.8], lm.whiteMarble);
    for (let kz = -11.4; kz <= 9.8; kz += 2.65) {
      localCyl(g, 0.09, 0.10, 2.62, [ax + sx + inS * 0.95, 0.32 + 1.31, kz], lm.vermilionTimber, 8);
    }
    localBox(g, [0.09, 0.50, 21.8], [ax + sx + inS * 0.95, 0.58, -0.8], lm.vermilionTimber);
    addCurvedHallRoof(g, 3.1, 23.6, 0.78, [ax + sx, 0.32 + 2.68, -0.8], lm.greyTileRoof);
  }
  for (const sx of [-14.2, 14.2]) {
    const inS = -Math.sign(sx);
    localBox(g, [4.6, 0.42, 9.4], [ax + sx, 0.21, 4.2], lm.ashlarStone);
    localBox(g, [4.2, 3.05, 8.8], [ax + sx, 0.42 + 1.52, 4.2], lm.whitePlaster);
    addMullionedWindowOrDoor(g, {
      width: 1.95, height: 2.28, pos: [ax + sx + inS * 2.14, 0.42 + 1.18, 4.2],
      rotY: inS > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, isDoor: true, bays: 4,
      frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
    });
    addCurvedHallRoof(g, 5.6, 10.2, 1.24, [ax + sx, 0.42 + 3.12, 4.2], lm.greyTileRoof);
  }
  // 庭院双鎏金防火铜缸 + 汉白玉丹墀重檐五开间正堂「世德堂」(z = -1.6)
  for (const vx of [-4.2, 4.2]) {
    localCyl(g, 0.55, 0.42, 0.76, [ax + vx, 0.52, 4.6], lm.goldPlaque, 12);
  }
  const hallW = 18.2, hallD = 8.4, hallBaseY = 1.02, hallH = 4.35, hz = -1.6;
  localBox(g, [hallW + 2.2, hallBaseY, hallD + 2.6], [ax, hallBaseY * 0.5, hz + 0.4], lm.whiteMarble);
  registerWalkablePlatform(g, { x: ax, z: hz + 0.4, width: hallW + 2.2, depth: hallD + 2.6, topY: hallBaseY });
  buildSongSteppedApproach(g, { x: ax, zStart: hz + hallD * 0.5 + 1.7, yStart: hallBaseY, zEnd: hz + hallD * 0.5 + 3.6, yEnd: 0.08, width: 5.2, withSpiritWay: true });
  for (const sx of [-6.8, 6.8]) {
    localBox(g, [6.2, 0.56, 0.16], [ax + sx, hallBaseY + 0.28, hz + hallD * 0.5 + 1.6], lm.whiteMarble);
  }
  localBox(g, [hallW - 0.5, hallH, hallD - 0.5], [ax, hallBaseY + hallH * 0.5, hz], lm.whitePlaster);
  for (let px = -8.4; px <= 8.41; px += 3.36) {
    localCyl(g, 0.16, 0.18, hallH, [ax + px, hallBaseY + hallH * 0.5, hz + hallD * 0.5 - 0.12], lm.vermilionTimber, 10);
    localCyl(g, 0.16, 0.18, hallH, [ax + px, hallBaseY + hallH * 0.5, hz - hallD * 0.5 + 0.12], lm.vermilionTimber, 10);
  }
  for (const [fz, fry] of [[hz + hallD * 0.5 - 0.22, 0], [hz - hallD * 0.5 + 0.22, Math.PI]]) {
    for (const mx of [-3.36, 0, 3.36]) {
      addMullionedWindowOrDoor(g, { width: mx === 0 ? 2.65 : 2.18, height: 3.02, pos: [ax + mx, hallBaseY + 1.56, fz], rotY: fry, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
    }
    for (const wx of [-6.72, 6.72]) {
      addMullionedWindowOrDoor(g, { width: 1.95, height: 1.68, pos: [ax + wx, hallBaseY + 2.15, fz], rotY: fry, isDoor: false, bays: 4, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    }
  }
  addDougongBracketRow(g, { span: hallW - 0.6, x: ax, y: hallBaseY + hallH - 0.18, z: hz + hallD * 0.5, rotY: 0, count: 11, scale: 0.92, mat: lm.vermilionTimber });
  localBox(g, [3.45, 0.72, 0.18], [ax, hallBaseY + hallH - 0.54, hz + hallD * 0.5 + 0.12], lm.plaqueGentryHall);
  addCurvedHallRoof(g, hallW + 3.0, hallD + 2.8, 1.38, [ax, hallBaseY + 3.35, hz], lm.greyTileRoof);
  addCurvedHallRoof(g, hallW + 2.2, hallD + 2.0, 2.25, [ax, hallBaseY + hallH + 0.22, hz], roofGlaze);

  // ==================== 【第三、四进：内宅正院 + 三层重檐高阁「千金藏書繡樓」 z ∈ [-21.5, -8.2]】 ====================
  for (const sx of [-11.5, 11.5]) {
    localBox(g, [4.4, 2.95, 6.6], [ax + sx, 1.52, -11.4], lm.whitePlaster);
    addCurvedHallRoof(g, 5.4, 7.6, 1.15, [ax + sx, 3.02, -11.4], lm.greyTileRoof);
  }
  // 后进压轴：三层飞檐凭栏「千金藏書繡樓」(x = ax, z = -16.8，高耸入云，越过院墙即可仰望亭台重楼！)
  const tzLou = -16.8, tw0 = 15.6, td0 = 7.4;
  localBox(g, [tw0 + 1.0, 0.62, td0 + 1.0], [ax, 0.31, tzLou], lm.whiteMarble);
  let curY = 0.62;
  for (let tier = 0; tier < 3; tier++) {
    const sh = Math.pow(0.84, tier);
    const wT = tw0 * sh, dT = td0 * sh, hT = tier === 0 ? 3.25 : (tier === 1 ? 2.78 : 2.45);
    if (tier > 0) {
      localBox(g, [wT + 1.6, 0.20, dT + 1.6], [ax, curY + 0.10, tzLou], lm.lightCedar);
      localBox(g, [wT + 1.5, 0.54, 0.10], [ax, curY + 0.46, tzLou + dT * 0.5 + 0.72], lm.vermilionTimber);
      localBox(g, [0.10, 0.54, dT + 1.5], [ax + wT * 0.5 + 0.72, curY + 0.46, tzLou], lm.vermilionTimber);
      localBox(g, [0.10, 0.54, dT + 1.5], [ax - wT * 0.5 - 0.72, curY + 0.46, tzLou], lm.vermilionTimber);
      curY += 0.20;
    }
    localBox(g, [wT - 0.5, hT, dT - 0.5], [ax, curY + hT * 0.5, tzLou], tier === 0 ? lm.whitePlaster : lm.cedarTimber);
    for (const ux of [-wT * 0.28, 0, wT * 0.28]) {
      addMullionedWindowOrDoor(g, {
        width: 1.85 * sh,
        height: (tier === 0 && ux === 0) ? 2.35 : 1.38 * sh,
        pos: [ax + ux, curY + ((tier === 0 && ux === 0) ? 1.18 : hT * 0.54), tzLou + dT * 0.5 - 0.20],
        rotY: 0,
        isDoor: tier === 0 && ux === 0,
        bays: 4,
        frameMat: lm.vermilionTimber,
        glowMat: tier >= 1 ? lm.roseSilkGlow : lm.xuanPaperGlow,
      });
    }
    if (tier === 1) {
      localBox(g, [2.65, 0.58, 0.15], [ax, curY + hT - 0.28, tzLou + dT * 0.5 - 0.08], lm.plaqueCangshuLou);
    }
    addCurvedHallRoof(g, wT + 2.4 * sh, dT + 2.2 * sh, (tier === 2 ? 2.05 : 1.25) * sh, [ax, curY + hT + 0.12, tzLou], tier === 2 ? roofGlaze : lm.greyTileRoof);
    curY += hT + 0.72 * sh;
  }

  // ==================== 【东路：私家古典山水大花园（亭·台·楼·阁·轩·榭·廊·荷池·假山齐备！） x ∈ [+8.0, +33.0]】 ====================
  const gx = 20.4;
  // 1) 园林中央 16m × 22m 曲岸叠石翡翠荷花池 (z ∈ [-9.5, +12.5]，池底青石严止于 0.28m，翡翠水面位于 0.40m，彻底杜绝水面与石底共面 Z-fighting！)
  localBox(g, [15.8, 0.28, 21.8], [gx, 0.14, 1.5], lm.ashlarStone);
  localBox(g, [14.6, 0.16, 20.6], [gx, 0.32, 1.5], lm.panPoolJade);
  // 沿池岸堆叠自然曲折太湖青石驳岸与红白锦鲤
  for (let s = 0; s < 16; s++) {
    const a = (s / 16) * TAU;
    const rx = gx + Math.cos(a) * 7.2, rz = 1.5 + Math.sin(a) * 10.1;
    addCraggyCliffBoulders(g, rx, 0.38, rz, { count: 2, spreadX: 0.75, spreadZ: 0.75, scale: 0.68, seed: seed + 40 + s });
  }
  for (const [kx, kz, ky] of [[-2.4, 2.2, 0.4], [1.8, -1.6, -0.8], [-0.5, 5.4, 1.2], [2.6, 4.1, 2.4], [-1.9, -4.8, -1.5]]) {
    localBox(g, [0.42, 0.06, 0.12], [gx + kx, 0.35, 1.5 + kz], lm.crimsonDrum, ky);
  }
  // 池中植入真正三维分叉叶脉立叶与三层舟瓣粉白荷花（createRealisticLotusSystem！）
  populateOrganicLotusDrifts({
    root: g,
    coves: [
      { cx: gx - 2.6, cz: 6.4, rx: 3.6, rz: 4.2, count: 26, scaleMul: 0.88 },
      { cx: gx + 2.5, cz: -3.6, rx: 3.6, rz: 4.4, count: 28, scaleMul: 0.90 },
    ],
    groundAt: null,
    timeUniform: mats?.water?.uniforms?.time ?? { value: 0 },
    seedBase: seed + 300,
  });

  // 2) 跨池汉白玉单孔拱桥 (z = +1.8) + 南湾朱漆九曲平桥
  for (let i = 0; i <= 8; i++) {
    const u = (i / 8) * 2 - 1;
    const by = 0.36 + (1 - u * u) * 0.96;
    localBox(g, [1.25, 0.20, 2.15], [gx + u * 6.8, by, 1.8], lm.whiteMarble);
    for (const sz of [-0.95, 0.95]) {
      localBox(g, [1.20, 0.46, 0.10], [gx + u * 6.8, by + 0.30, 1.8 + sz], lm.whiteMarble);
    }
  }

  // 3) 南岸挑出碧波之上的凌水「聽雨水榭」(x = gx, z = +14.8，配美人靠与「聽雨榭」右起金匾)
  localBox(g, [9.2, 0.28, 5.8], [gx, 0.48, 14.6], lm.lightCedar);
  for (const px of [-3.8, -1.3, 1.3, 3.8]) {
    for (const pz of [12.1, 17.1]) {
      localCyl(g, 0.12, 0.14, 0.72, [gx + px, 0.14, pz], lm.ashlarStone, 8);
      localCyl(g, 0.11, 0.13, 2.95, [gx + px, 0.48 + 1.48, pz], lm.vermilionTimber, 9);
    }
  }
  localBox(g, [8.6, 0.48, 0.11], [gx, 0.82, 11.9], lm.vermilionTimber);
  localBox(g, [0.11, 0.48, 5.2], [gx - 4.2, 0.82, 14.6], lm.vermilionTimber);
  localBox(g, [0.11, 0.48, 5.2], [gx + 4.2, 0.82, 14.6], lm.vermilionTimber);
  localBox(g, [2.35, 0.56, 0.14], [gx, 3.16, 11.82], lm.plaqueTingyuXie, Math.PI);
  addCurvedHallRoof(g, 10.8, 7.2, 1.65, [gx, 0.48 + 3.02, 14.6], roofGlaze);

  // 4) 东岸二层飞檐临池观景「望春閣」(x = +29.4, z = +1.8，面西俯瞰全园荷池与四进宅院！)
  const wgx = 29.4, wgz = 1.8;
  localBox(g, [5.8, 0.56, 8.8], [wgx, 0.28, wgz], lm.whiteMarble);
  localBox(g, [5.0, 2.95, 7.8], [wgx, 0.56 + 1.48, wgz], lm.whitePlaster);
  addMullionedWindowOrDoor(g, { width: 2.1, height: 2.25, pos: [wgx - 2.52, 0.56 + 1.15, wgz], rotY: -Math.PI * 0.5, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  addCurvedHallRoof(g, 6.8, 9.6, 1.15, [wgx, 0.56 + 3.02, wgz], lm.greyTileRoof);
  const wy2 = 0.56 + 3.42;
  localBox(g, [5.6, 0.18, 8.4], [wgx, wy2, wgz], lm.lightCedar);
  localBox(g, [0.10, 0.52, 8.2], [wgx - 2.72, wy2 + 0.34, wgz], lm.vermilionTimber);
  localBox(g, [4.4, 2.55, 6.8], [wgx, wy2 + 1.32, wgz], lm.cedarTimber);
  addMullionedWindowOrDoor(g, { width: 2.4, height: 1.45, pos: [wgx - 2.22, wy2 + 1.35, wgz], rotY: -Math.PI * 0.5, isDoor: false, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.roseSilkGlow });
  localBox(g, [2.25, 0.54, 0.14], [wgx - 2.34, wy2 + 2.32, wgz], lm.plaqueWangchunGe, -Math.PI * 0.5);
  addCurvedHallRoof(g, 6.6, 8.8, 1.78, [wgx, wy2 + 2.65, wgz], roofGlaze);

  // 5) 北端高耸「太湖石大假山叠石主峰」+ 峰顶六角攒尖飞檐「漱玉亭」(x = gx + 1.2, z = -15.6)
  addCraggyCliffBoulders(g, gx + 1.2, 1.65, -15.6, { count: 14, spreadX: 4.8, spreadZ: 3.6, scale: 2.25, seed: seed + 88 });
  const pkY = 2.65, pkX = gx + 1.2, pkZ = -15.6;
  localCyl(g, 3.35, 3.75, 0.62, [pkX, pkY - 0.25, pkZ], lm.ashlarStone, 6);
  for (let c = 0; c < 6; c++) {
    const ca = (c / 6) * TAU + Math.PI / 6;
    localCyl(g, 0.10, 0.12, 2.88, [pkX + Math.cos(ca) * 2.72, pkY + 1.48, pkZ + Math.sin(ca) * 2.72], lm.vermilionTimber, 8);
  }
  localBox(g, [1.78, 0.48, 0.12], [pkX, pkY + 2.68, pkZ + 2.76], lm.plaqueShuyu);
  const hexRoof = createOctagonalCurvedRoofGeometry({ innerR: 0.18, outerR: 4.45, rise: 1.88, cornerLift: 0.32, radialSegs: 6 });
  const hrm = new THREE.Mesh(hexRoof, roofGlaze);
  hrm.position.set(pkX, pkY + 2.94, pkZ);
  hrm.castShadow = true;
  g.add(hrm);

  // 6) 园内盛放绯桃、修竹丛与游园官眷宾客
  for (const [tx0, tz0] of [[gx - 8.2, 14.5], [gx - 8.5, -14.8], [gx + 8.8, -12.5]]) {
    localCyl(g, 0.14, 0.22, 2.15, [tx0, 1.08, tz0], lm.cedarTimber, 7, [0.08, 0, 0.12]);
    for (const [dx, dy, dz, r] of [[0, 2.6, 0, 0.95], [0.7, 2.3, 0.4, 0.78], [-0.7, 2.35, -0.4, 0.76], [0.2, 2.95, -0.3, 0.72]]) {
      const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), lm.peachBlossomPink);
      cr.position.set(tx0 + dx, dy, tz0 + dz);
      cr.scale.set(1.45, 0.46, 1.35);
      g.add(cr);
    }
  }
  addSongBambooClump(figRoot, x + (gx + 9.2) * scale * cY + 14.2 * scale * sY, z - (gx + 9.2) * scale * sY + 14.2 * scale * cY, seed + 91, mats, groundAt, 0.95);
  placeWorldFig(ax - 1.5, 0.12, 5.2, 0.3, 'scholar', 1.04, seed + 5);
  placeWorldFig(ax + 1.6, 0.12, 5.4, -0.4, 'scholar', 1.02, seed + 6);
  placeWorldFig(gx - 0.8, 0.62, 14.2, Math.PI * 0.85, 'lady', 1.0, seed + 7);
  placeWorldFig(gx + 1.1, 0.62, 14.5, -Math.PI * 0.75, 'lady', 0.98, seed + 8);
  placeWorldFig(ax, 3.85, tzLou + 3.2, 0.1, 'lady', 0.99, seed + 9);

  groundAt.addPavedZone?.(x - hw - 2, x + hw + 2, z - hl - 2, z + hl + 3);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 1.2,
    depth: compL + 2.0,
    yaw,
    kind: 'urban-aristocrat-mansion',
    ref: g,
  });
  // 仅对正堂、后进绣楼与东西厢房实墙加碰撞体，开放府门、四进院落、东路园林与踏道！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax, hallBaseY - 0.1, hz, hallW - 0.8, hallH + 2.4, hallD - 0.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax, 0.2, -16.5, 16.0, 11.0, 7.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax - 14.2, 0.2, 4.2, 4.2, 4.2, 8.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, ax + 14.2, 0.2, 4.2, 4.2, 4.2, 8.8);

  return { group: g, x, z, yaw, width: compW, depth: compL, kind: 'urban-aristocrat-mansion' };
}

// ============================================================================
// 9. 城外地主老财大庄园（「豐稔莊」/「員外第」，标准 62m × 70m，严格坐北朝南 yaw=0！）
//    - 高筑灰砖夯土防盗庄墙 + 对角两座三层收分青砖「防盗望楼/炮楼更楼」（高 11.8m，地主庄院灵魂天际线！）
//    - 南门重檐灰瓦高门楼（「豐稔莊」/「員外第」右起大匾）+ 石鼓、四根雕狮栓马桩、饮马石槽、运粮牛马大车与护院庄丁
//    - 一进「收租晒谷大场院」：12 只金黄稻谷/火红辣椒大晒匾、青石碾子、石磨、手摇木风谷车、高耸金黄草垛、麻袋粮垛、
//      东厢敞廊「賬房」（算盘账桌、量米斗斛、交租佃户）、西厢「骡马牲口棚」
//    - 二进「员外正宅大院」：青砖仪门 -> 五开间硬山/歇山高脊大堂「聚瑞堂」+ 东西耳房厢房 + 青砖古井
//    - 三进「后院藏银库楼与四大丰盈粮仓群」：西坐二层铁窗厚砖「藏银库楼」，东列 4 座架空防潮圆顶/歇山大粮仓（「豐倉」匾）！
// ============================================================================
export function buildRuralLandlordEstate({
  parent,
  figureParent = null,
  x,
  z,
  yaw = 0, // 严格默认坐北朝南！
  scale = 1,
  titleVariant = 0,
  mats,
  groundAt,
  colliders,
  seed = 801,
}) {
  const lm = getSongCityLandmarkMaterials();
  const wallMats = getSongCityWallMaterials();
  const compW = 62.0 * scale;
  const compL = 70.0 * scale;
  const hw = compW * 0.5;
  const hl = compL * 0.5;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);

  const samplePts = [];
  for (const lx of [-hw * 0.92, 0, hw * 0.92]) {
    for (const lz of [-hl * 0.92, 0, hl * 0.92]) {
      samplePts.push(groundAt(x + lx * cY + lz * sY, z - lx * sY + lz * cY));
    }
  }
  const minG = Math.min(...samplePts);
  const maxG = Math.max(...samplePts);
  if (minG < 0.85 || maxG - minG > 5.8) return null;
  if (groundAt.isInPaddy?.(x, z, Math.max(hw, hl) + 6)) return null;
  if (groundAt.collisionGuard?.obbOverlapsRoad(x, z, hw + 1.5, hl + 1.5, yaw, 0.5)) return null;
  if (groundAt.collisionGuard?.obbOverlapsObstacle(x, z, hw + 1.0, hl + 1.0, yaw, 0.5, 'buildingOnly')) return null;

  const baseG = maxG + 0.04;
  const skirtH = Math.max(2.8, (baseG - minG) + 2.2);

  const g = new THREE.Group();
  g.name = 'song-rural-landlord-estate';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  const figRoot = figureParent || parent;
  const placeWorldFig = (lx, ly, lz, fyaw, role, carrying = false, fseed = 1) => {
    const f = buildSongFigure({ role, carrying, hat: carrying, scale: 1.0, seed: fseed });
    const wx = x + (lx * cY + lz * sY) * scale;
    const wz = z + (-lx * sY + lz * cY) * scale;
    f.position.set(wx, baseG + 0.08 + ly * scale, wz);
    f.rotation.y = yaw + fyaw;
    figRoot.add(f);
  };

  const brickMat = wallMats.countyBrick ?? lm.ashlarStone;
  const tampedMat = mats?.mudWall ?? lm.ochreAwning;
  const goldenGrainMat = lm.goldPlaque;

  // 0) 庄园厚重条石台基与青灰砖夯土高墙 (62m × 70m, x ∈ [-30.5, +30.5], z ∈ [-34.5, +32.5])
  localBox(g, [62.0, skirtH, 70.0], [0, -skirtH * 0.5 + 0.06, -1.0], lm.ashlarStone);
  localBox(g, [61.2, 0.22, 69.2], [0, 0.08, -1.0], lm.slatePave);

  const wallH = 3.65;
  for (const sx of [-30.3, 30.3]) {
    localBox(g, [0.68, 1.05, 67.2], [sx, 0.52, -1.0], lm.ashlarStone);
    localBox(g, [0.56, wallH - 0.95, 67.2], [sx, 1.0 + (wallH - 0.95) * 0.5, -1.0], brickMat);
    localBox(g, [0.82, 0.22, 67.6], [sx, wallH + 0.11, -1.0], lm.greyTileRoof);
  }
  localBox(g, [61.2, 1.05, 0.68], [0, 0.52, -34.4], lm.ashlarStone);
  localBox(g, [61.2, wallH - 0.95, 0.56], [0, 1.0 + (wallH - 0.95) * 0.5, -34.4], brickMat);
  localBox(g, [61.6, 0.22, 0.82], [0, wallH + 0.11, -34.4], lm.greyTileRoof);
  for (const sx of [-18.2, 18.2]) {
    localBox(g, [24.2, 1.05, 0.68], [sx, 0.52, 32.4], lm.ashlarStone);
    localBox(g, [24.2, wallH - 0.95, 0.56], [sx, 1.0 + (wallH - 0.95) * 0.5, 32.4], brickMat);
    localBox(g, [24.6, 0.22, 0.82], [sx, wallH + 0.11, 32.4], lm.greyTileRoof);
  }

  // 1) 地主老财标志性防盗建筑：东南角与西北角双座三层收分青砖「防盗望楼 / 庄院更楼」（高 11.4m！）
  for (const [wxT, wzT] of [[28.2, 30.2], [-28.2, -32.2]]) {
    addBatteredBrickBlock(g, [6.2, 7.6, 6.2], [wxT, 3.85, wzT], brickMat, { batterRatio: 0.84, uvTileMeters: 1.9 });
    for (const wy of [3.8, 6.1]) {
      localBox(g, [0.36, 0.68, 6.4], [wxT, wy, wzT], lm.cedarTimber);
      localBox(g, [6.4, 0.68, 0.36], [wxT, wy, wzT], lm.cedarTimber);
    }
    // 顶层外挑木构巡更廊与歇山灰瓦尖顶
    localBox(g, [6.8, 0.24, 6.8], [wxT, 7.75, wzT], lm.lightCedar);
    localBox(g, [6.6, 0.56, 0.12], [wxT, 8.12, wzT + 3.25], lm.cedarTimber);
    localBox(g, [6.6, 0.56, 0.12], [wxT, 8.12, wzT - 3.25], lm.cedarTimber);
    localBox(g, [0.12, 0.56, 6.6], [wxT + 3.25, 8.12, wzT], lm.cedarTimber);
    localBox(g, [0.12, 0.56, 6.6], [wxT - 3.25, 8.12, wzT], lm.cedarTimber);
    localBox(g, [5.0, 2.45, 5.0], [wxT, 9.10, wzT], lm.cedarTimber);
    addCurvedHallRoof(g, 7.8, 7.8, 1.95, [wxT, 10.38, wzT], lm.greyTileRoof);
  }

  // 2) 南向三开间厚重门楼（「豐稔莊」/「員外第」右起横匾）+ 门前栓马桩列、饮马石槽与满载粮袋大车
  localBox(g, [12.8, 0.48, 4.8], [0, 0.24, 32.4], lm.ashlarStone);
  buildSongSteppedApproach(g, { x: 0, zStart: 34.6, yStart: 0.48, zEnd: 36.2, yEnd: 0.04, width: 5.2, withSpiritWay: false });
  for (const sx of [-4.2, 4.2]) {
    localBox(g, [3.8, 3.85, 4.2], [sx, 0.48 + 1.92, 32.4], brickMat);
  }
  for (const px of [-2.2, 2.2]) {
    for (const pz of [30.5, 34.3]) {
      localCyl(g, 0.16, 0.18, 3.95, [px, 0.48 + 1.98, pz], lm.cedarTimber, 9);
    }
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.18, 3.35, 1.85], [side * 1.92, 0.48 + 1.68, 31.8], lm.cedarTimber, side * 0.25);
  }
  localBox(g, [3.35, 0.74, 0.18], [0, 0.48 + 3.55, 34.48], titleVariant % 2 === 0 ? lm.plaqueFengrenZhuang : lm.plaqueYuanwaiDi);
  addCurvedHallRoof(g, 14.6, 6.4, 1.88, [0, 0.48 + 4.02, 32.4], lm.greyTileRoof);
  addSongDrumStonePair(g, 34.65, 2.25, 0.98, lm.ashlarStone);
  for (let hx = -12.5; hx <= -7.5; hx += 1.65) {
    localBox(g, [0.26, 1.45, 0.26], [hx, 0.75, 34.6], lm.ashlarStone);
    localCyl(g, 0.18, 0.15, 0.28, [hx, 1.58, 34.6], lm.whiteMarble, 8);
  }
  localBox(g, [3.2, 0.62, 0.95], [9.8, 0.32, 34.6], lm.ashlarStone);
  placeWorldFig(-2.8, 0.12, 34.4, 0.1, 'soldier', false, seed + 1);
  placeWorldFig(2.8, 0.12, 34.4, -0.1, 'soldier', false, seed + 2);

  // ==================== 【第一进：宽敞「收租晒谷大场院」 z ∈ [+9.5, +29.8]】 ====================
  // 场院铺设金黄夯土晒坪 (38m × 17m) + 12 只晒粮/晒辣椒大竹匾 + 石碾 + 石磨 + 手摇风谷车 + 双高草垛！
  localBox(g, [38.0, 0.12, 17.5], [0, 0.16, 20.2], tampedMat);
  const traySpots = [
    [-9.5, 24.5, true], [-6.2, 24.8, true], [-2.8, 24.2, false], [0.8, 24.6, true],
    [-9.2, 20.8, false], [-5.8, 21.2, true], [-2.4, 20.6, true], [1.2, 21.0, false],
    [-8.8, 17.2, true], [-5.2, 17.5, true], [4.6, 23.8, true], [7.8, 23.4, false],
  ];
  for (const [tx0, tz0, isGrain] of traySpots) {
    localCyl(g, 1.18, 1.10, 0.10, [tx0, 0.26, tz0], lm.lightCedar, 12);
    localCyl(g, 1.04, 1.06, 0.12, [tx0, 0.33, tz0], isGrain ? goldenGrainMat : lm.crimsonDrum, 12);
  }
  // 大青石碾子 (x = +7.5, z = +18.2) + 石磨 + 木风谷车 + 成垛粮袋 + 运粮板车
  localCyl(g, 1.35, 1.45, 0.48, [7.5, 0.42, 18.2], lm.ashlarStone, 14);
  localCyl(g, 0.48, 0.48, 0.96, [7.5, 0.92, 18.2], lm.whiteMarble, 12, [0, 0, Math.PI * 0.5]);
  localBox(g, [2.2, 1.65, 0.95], [11.8, 1.02, 18.4], lm.cedarTimber);
  localCyl(g, 0.62, 0.62, 0.98, [11.0, 1.25, 18.4], lm.lightCedar, 10, [Math.PI * 0.5, 0, 0]);
  for (let s = 0; s < 9; s++) {
    const sr = Math.floor(s / 3), sc = s % 3;
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), lm.ochreAwning);
    sack.scale.set(1.25, 0.58, 0.92);
    sack.position.set(14.5 + sc * 0.95, 0.36 + sr * 0.42, 22.8);
    g.add(sack);
  }
  // 高耸双圆锥金黄麦秸大草垛 (x = -14.8, z = +25.5 / +21.5)
  for (const [hx0, hz0, hr] of [[-14.8, 25.6, 1.85], [-15.2, 21.4, 1.55]]) {
    localCyl(g, hr * 0.88, hr, 1.85, [hx0, 1.10, hz0], lm.ochreAwning, 12);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(hr * 1.06, 2.05, 12), goldenGrainMat);
    cone.position.set(hx0, 2.95, hz0);
    g.add(cone);
  }

  // 东厢敞廊「賬房」（x = +22.8, z = +20.2，挂「賬房」右起木匾，账房先生执算盘收租，佃农挑担交粮！）
  localBox(g, [6.8, 0.42, 15.6], [22.8, 0.21, 20.2], lm.ashlarStone);
  localBox(g, [5.6, 3.15, 14.8], [23.4, 0.42 + 1.58, 20.2], lm.whitePlaster);
  for (let kz = 13.8; kz <= 26.6; kz += 3.2) {
    localCyl(g, 0.11, 0.12, 3.15, [19.8, 0.42 + 1.58, kz], lm.cedarTimber, 8);
  }
  localBox(g, [2.05, 0.54, 0.15], [19.65, 3.22, 20.2], lm.plaqueZhangfang, -Math.PI * 0.5);
  addCurvedHallRoof(g, 8.2, 16.8, 1.48, [22.8, 0.42 + 3.22, 20.2], lm.greyTileRoof);
  localBox(g, [1.15, 0.78, 2.2], [20.4, 0.82, 20.2], lm.cedarTimber); // 收租账桌
  placeWorldFig(21.3, 0.42, 20.2, -Math.PI * 0.5, 'scholar', false, seed + 11); // 账房先生
  placeWorldFig(17.8, 0.16, 19.6, Math.PI * 0.45, 'villager', true, seed + 12); // 交租佃户
  placeWorldFig(16.4, 0.16, 21.4, Math.PI * 0.35, 'villager', true, seed + 13);
  placeWorldFig(2.5, 0.18, 22.0, -0.6, 'villager', false, seed + 14); // 翻晒稻谷庄客

  // 西厢敞棚「骡马牲口厩」（x = -23.2, z = +18.2）
  localBox(g, [6.4, 0.26, 13.6], [-23.2, 0.13, 18.2], lm.ashlarStone);
  for (const px of [-25.8, -20.6]) {
    for (let kz = 12.2; kz <= 24.2; kz += 4.0) {
      localCyl(g, 0.11, 0.13, 2.95, [px, 1.60, kz], lm.cedarTimber, 7);
    }
  }
  localBox(g, [0.85, 0.58, 10.6], [-22.2, 0.52, 18.2], lm.lightCedar); // 饲马槽
  addCurvedHallRoof(g, 7.6, 14.8, 1.32, [-23.2, 3.12, 18.2], lm.greyTileRoof);

  // ==================== 【第二进：青砖仪门 + 员外五开间正堂「聚瑞堂」 z ∈ [-11.5, +8.8]】 ====================
  for (const sx of [-16.8, 16.8]) {
    localBox(g, [25.2, 2.85, 0.44], [sx, 1.42, 8.8], brickMat);
    localBox(g, [25.4, 0.18, 0.62], [sx, 2.94, 8.8], lm.greyTileRoof);
  }
  // 二进青砖仪门：中辟 3.1m 真实贯通门洞 + 两侧墩墙与八字大开朱红仪门扇！
  for (const side of [-1, 1]) {
    localBox(g, [1.85, 3.45, 3.2], [side * 2.475, 1.72, 8.8], brickMat);
    localBox(g, [0.14, 2.75, 1.42], [side * 1.42, 1.42, 8.25], lm.vermilionTimber, side * 0.25);
  }
  localBox(g, [3.12, 0.62, 3.2], [0, 3.14, 8.8], brickMat);
  addCurvedHallRoof(g, 8.2, 4.6, 1.38, [0, 3.52, 8.8], lm.greyTileRoof);

  // 二进东西厢房与大堂「聚瑞堂」(z = -3.8)
  for (const sx of [-19.5, 19.5]) {
    const inS = -Math.sign(sx);
    localBox(g, [5.6, 0.44, 11.8], [sx, 0.22, 0.2], lm.ashlarStone);
    localBox(g, [5.2, 3.15, 11.2], [sx, 0.44 + 1.58, 0.2], brickMat);
    addMullionedWindowOrDoor(g, {
      width: 2.05, height: 2.28, pos: [sx + inS * 2.64, 0.44 + 1.18, 0.2],
      rotY: inS > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, isDoor: true, bays: 4,
      frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
    });
    addCurvedHallRoof(g, 6.8, 12.6, 1.38, [sx, 0.44 + 3.22, 0.2], lm.greyTileRoof);
  }
  const mW = 21.6, mD = 9.4, mBase = 0.96, mH = 4.35, mz0 = -4.2;
  localBox(g, [mW + 1.8, mBase, mD + 2.2], [0, mBase * 0.5, mz0 + 0.3], lm.ashlarStone);
  registerWalkablePlatform(g, { x: 0, z: mz0 + 0.3, width: mW + 1.8, depth: mD + 2.2, topY: mBase });
  buildSongSteppedApproach(g, { x: 0, zStart: mz0 + mD * 0.5 + 1.4, yStart: mBase, zEnd: mz0 + mD * 0.5 + 3.2, yEnd: 0.08, width: 5.2, withSpiritWay: false });
  localBox(g, [mW - 0.6, mH, mD - 0.6], [0, mBase + mH * 0.5, mz0], brickMat);
  for (let px = -9.8; px <= 9.81; px += 3.92) {
    localCyl(g, 0.17, 0.19, mH, [px, mBase + mH * 0.5, mz0 + mD * 0.5 - 0.14], lm.vermilionTimber, 10);
  }
  for (const mx of [-3.92, 0, 3.92]) {
    addMullionedWindowOrDoor(g, { width: 2.55, height: 2.95, pos: [mx, mBase + 1.52, mz0 + mD * 0.5 - 0.24], rotY: 0, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [3.55, 0.74, 0.18], [0, mBase + mH - 0.52, mz0 + mD * 0.5 + 0.08], lm.plaqueJuruiTang);
  addCurvedHallRoof(g, mW + 2.8, mD + 2.6, 2.25, [0, mBase + mH + 0.15, mz0], lm.greyTileRoof);
  placeWorldFig(0, 0.98, mz0 + 5.2, 0, 'merchant', false, seed + 21); // 锦袍胖员外立于堂前巡视！

  // ==================== 【第三进：后院「藏銀庫樓」+ 四座大型「豐盈倉」圆/方大粮仓群 z ∈ [-33.2, -13.5]】 ====================
  // 西北：二层厚砖铁棂「员外藏银库楼」(x = -14.5, z = -22.8)
  localBox(g, [14.6, 0.65, 8.6], [-14.5, 0.32, -22.8], lm.ashlarStone);
  localBox(g, [13.8, 3.45, 7.8], [-14.5, 0.65 + 1.72, -22.8], brickMat);
  addCurvedHallRoof(g, 15.4, 9.2, 1.15, [-14.5, 0.65 + 3.50, -22.8], lm.greyTileRoof);
  localBox(g, [12.4, 2.95, 6.8], [-14.5, 4.45 + 1.48, -22.8], brickMat);
  for (const wx of [-18.2, -14.5, -10.8]) {
    addMullionedWindowOrDoor(g, { width: 1.45, height: 1.15, pos: [wx, 5.95, -19.35], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  addCurvedHallRoof(g, 14.4, 8.6, 1.95, [-14.5, 7.48, -22.8], lm.greyTileRoof);

  // 东北：地主老财核心财富象征 —— 3 座巨型高脚防鼠圆顶大粮囤 + 1 座五开间架空「豐倉」大仓廒！
  localBox(g, [13.8, 0.95, 6.8], [13.5, 0.55, -27.2], lm.ashlarStone);
  localBox(g, [13.2, 3.25, 6.2], [13.5, 1.02 + 1.62, -27.2], lm.cedarTimber);
  localBox(g, [2.45, 0.58, 0.16], [13.5, 3.85, -24.02], lm.plaqueFengyingCang);
  addCurvedHallRoof(g, 15.0, 7.8, 1.65, [13.5, 4.35, -27.2], lm.greyTileRoof);

  for (const [gx0, gz0] of [[6.2, -17.8], [14.2, -17.8], [22.2, -17.8]]) {
    localCyl(g, 3.05, 3.25, 0.72, [gx0, 0.36, gz0], lm.ashlarStone, 14);
    localCyl(g, 2.85, 2.85, 3.25, [gx0, 0.72 + 1.62, gz0], lm.ochreAwning, 16);
    for (const bandY of [1.35, 2.35, 3.35]) {
      localCyl(g, 2.91, 2.91, 0.10, [gx0, bandY, gz0], lm.cedarTimber, 16);
    }
    const gCone = new THREE.Mesh(new THREE.ConeGeometry(3.55, 2.15, 16), lm.greyTileRoof);
    gCone.position.set(gx0, 0.72 + 3.25 + 1.05, gz0);
    gCone.castShadow = true;
    g.add(gCone);
  }

  groundAt.addPavedZone?.(x - hw - 3, x + hw + 3, z - hl - 3, z + hl + 4);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 2.0,
    depth: compL + 2.5,
    yaw,
    kind: 'rural-landlord-estate',
    ref: g,
  });
  // 仅对聚瑞堂、藏银库楼、丰仓与厢房实墙设碰撞体，开放庄门、晒谷场、二进仪门与登堂石阶！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, mBase - 0.1, mz0, mW - 0.8, mH + 2.4, mD - 0.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -14.5, 0.2, -22.8, 13.8, 8.8, 7.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 13.5, 0.2, -27.2, 13.2, 5.6, 6.2);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -19.5, 0.2, 0.2, 5.2, 4.4, 11.2);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 19.5, 0.2, 0.2, 5.2, 4.4, 11.2);

  return { group: g, x, z, yaw, width: compW, depth: compL, kind: 'rural-landlord-estate' };
}

// ============================================================================
// 10. 《平江图》北宋望州一体式「平江知州府牙城子城」（78m × 48m，严格坐北朝南 yaw=0！）
//     彻底取代旧版“东门朝西小衙门嵌套大空院”的不合理布局：
//     - 外筑 4.2m 青砖雉堞子城垣 + 四隅角台 + 正南居中重檐歇山「宣化子城门楼」（挂「知州府」「宣化門」双匾）
//     - 中路礼制正轴（x = 0，坐北朝南）：石狮肃静回避仪仗 -> 三开间「儀門」 -> 御制「戒石坊」 ->
//       汉白玉丹墀重檐七开间正堂「設廳」（明鏡高懸） -> 二堂议事厅与重檐「清風樓」
//     - 西路吏治轴（x = -23.5）：吏户礼兵刑工「六曹科房廊院」+ 二层「架閣庫」官牍楼
//     - 东路州衙后苑轴（x = +24.0）：知州「東花廳」+ 叠石翡翠荷池 + 六角赏荷亭与修竹苍松！
// ============================================================================
export function buildPrefecturalSubCitadelYamen({
  parent,
  figureParent = null,
  x,
  z,
  yaw = 0, // 严格坐北朝南！
  mats,
  groundAt,
  colliders,
}) {
  const lm = getSongCityLandmarkMaterials();
  const wallMats = getSongCityWallMaterials();
  const compW = 78.0, compL = 48.0;
  const hw = compW * 0.5, hl = compL * 0.5;
  const baseG = Math.max(2.34, groundAt(x, z));

  const g = new THREE.Group();
  g.name = 'song-prefectural-subcitadel-yamen';
  g.position.set(x, baseG, z);
  g.rotation.y = yaw;
  parent.add(g);

  const cityBrick = wallMats.prefectBrick ?? lm.ashlarStone;
  const darkBrick = wallMats.prefectBrickDark ?? lm.ashlarStone;
  const boxFn = (grp, sz, pos, mat) => localBox(grp, sz, pos, mat);

  // 0) 满铺青白条石牙城大院台基
  localBox(g, [compW, 2.2, compL], [0, -1.02, 0], lm.ashlarStone);
  localBox(g, [compW - 0.8, 0.18, compL - 0.8], [0, 0.06, 0], lm.slatePave);

  // 1) 四周 4.1m 收分青砖雉堞子城墙（正南 z = +23.2 正中豁开 8.8m 宣化门洞，绝不偏置东墙！）
  const subWallH = 4.10;
  const buildSpan = (cxW, czW, len, alongX, outSign) => {
    const sg = new THREE.Group();
    sg.position.set(cxW, 0, czW);
    if (!alongX) sg.rotation.y = -Math.PI * 0.5;
    g.add(sg);
    localBox(sg, [len + 0.2, 0.85, 1.95], [0, 0.42, 0], lm.ashlarStone);
    addBatteredBrickBlock(sg, [len, subWallH - 0.75, 1.75], [0, 0.75 + (subWallH - 0.75) * 0.5, 0], cityBrick, { batterRatio: 0.88, uvTileMeters: 1.92 });
    localBox(sg, [len + 0.16, 0.18, 1.66], [0, subWallH + 0.09, 0], lm.slatePave);
    buildSongWallParapets(sg, {
      len,
      walkTopY: subWallH + 0.18,
      topThick: 1.56,
      localOutZ: alongX ? Math.sign(outSign) : -Math.sign(outSign),
      brickMat: cityBrick,
      darkBrickMat: darkBrick,
      slabMat: lm.whiteMarble,
      roofMat: lm.greyTileRoof,
      box: boxFn,
      merlonPitch: 2.1,
      merlonWidth: 1.32,
      breastHeight: 0.46,
      merlonHeight: 0.42,
    });
  };
  buildSpan(0, -23.2, 76.4, true, -1);            // 北子城垣
  buildSpan(-22.2, 23.2, 32.0, true, 1);          // 南子城垣西翼
  buildSpan(22.2, 23.2, 32.0, true, 1);           // 南子城垣东翼
  buildSpan(-38.2, 0, 46.4, false, -1);           // 西子城垣
  buildSpan(38.2, 0, 46.4, false, 1);             // 东子城垣

  // 正南中央重檐子城门楼「宣化門 / 知州府」(x = 0, z = +23.2) + 双石狮 + 申明亭/旌善亭鸣冤大鼓
  for (const sx of [-5.2, 5.2]) {
    addBatteredBrickBlock(g, [3.6, subWallH + 0.4, 3.8], [sx, (subWallH + 0.4) * 0.5, 23.2], cityBrick, { batterRatio: 0.88 });
  }
  localBox(g, [14.2, 1.25, 3.6], [0, subWallH - 0.15, 23.2], cityBrick);
  localBox(g, [14.6, 0.24, 3.9], [0, subWallH + 0.55, 23.2], lm.whiteMarble);
  for (const side of [-1, 1]) {
    localBox(g, [0.18, 3.45, 1.85], [side * 2.95, 1.78, 22.8], lm.vermilionTimber, side * 0.22);
  }
  localBox(g, [11.6, 3.05, 3.4], [0, subWallH + 0.67 + 1.52, 23.2], lm.palaceRedWall);
  for (let px = -5.2; px <= 5.21; px += 2.6) {
    localCyl(g, 0.13, 0.15, 3.05, [px, subWallH + 0.67 + 1.52, 24.92], lm.vermilionTimber, 9);
  }
  localBox(g, [3.25, 0.72, 0.18], [0, subWallH + 3.35, 25.08], lm.plaqueZhizhouFu);
  localBox(g, [2.85, 0.60, 0.18], [0, subWallH - 0.22, 25.06], lm.plaqueXuanhuaMen);
  addCurvedHallRoof(g, 14.4, 5.6, 1.82, [0, subWallH + 3.82, 23.2], lm.celadonGlazeRoof);
  addSongGuardianLionPair(g, 25.4, 3.4, 0.96, lm.whiteMarble);
  for (const sx of [-9.2, 9.2]) {
    localBox(g, [3.4, 0.36, 3.4], [sx, 0.18, 18.8], lm.whiteMarble);
    for (const px of [-1.3, 1.3]) for (const pz of [-1.3, 1.3]) {
      localCyl(g, 0.09, 0.10, 2.55, [sx + px, 1.62, 18.8 + pz], lm.vermilionTimber, 8);
    }
    if (sx < 0) localCyl(g, 0.44, 0.48, 0.56, [sx, 1.55, 18.8], lm.crimsonDrum, 12, [Math.PI * 0.5, 0, 0]);
    addCurvedHallRoof(g, 4.4, 4.4, 1.18, [sx, 2.95, 18.8], lm.greyTileRoof);
  }
  for (const [sx, signMat] of [[-5.6, lm.plaqueYamenSolemn], [5.6, lm.plaqueYamenAvoid]]) {
    localBox(g, [0.10, 1.95, 0.10], [sx, 1.02, 19.6], lm.vermilionTimber);
    localBox(g, [0.68, 1.12, 0.12], [sx, 1.85, 19.6], signMat);
  }

  // 2) 中路正轴（x = 0）：三开间朱红「儀門」(z = +13.2) -> 「戒石铭碑亭」(z = +6.8) -> 七开间重檐大堂「設廳」(z = -2.4) -> 二层「清風樓」(z = -15.8)
  localBox(g, [11.2, 0.38, 3.6], [0, 0.19, 13.2], lm.whiteMarble);
  for (const px of [-4.8, -1.8, 1.8, 4.8]) {
    for (const pz of [11.7, 14.7]) localCyl(g, 0.13, 0.15, 3.15, [px, 0.38 + 1.58, pz], lm.vermilionTimber, 9);
  }
  for (const sx of [-3.3, 3.3]) localBox(g, [2.8, 2.95, 2.8], [sx, 0.38 + 1.48, 13.2], lm.palaceRedWall);
  localBox(g, [2.35, 0.54, 0.16], [0, 3.28, 14.82], lm.plaqueYiMen);
  addCurvedHallRoof(g, 12.8, 5.2, 1.45, [0, 3.62, 13.2], lm.celadonGlazeRoof);
  for (const sx of [-9.8, 9.8]) {
    localBox(g, [8.4, 2.65, 0.36], [sx, 1.32, 13.2], lm.whitePlaster);
    localBox(g, [8.6, 0.18, 0.54], [sx, 2.72, 13.2], lm.greyTileRoof);
  }

  // 御制戒石碑亭 (z = +6.8)
  localBox(g, [3.2, 0.34, 2.6], [0, 0.17, 6.8], lm.whiteMarble);
  for (const px of [-1.25, 1.25]) for (const pz of [5.8, 7.8]) {
    localCyl(g, 0.09, 0.10, 2.65, [px, 1.66, pz], lm.vermilionTimber, 8);
  }
  localBox(g, [0.96, 1.75, 0.24], [0, 1.22, 6.8], lm.plaqueJieshiStele);
  addCurvedHallRoof(g, 4.2, 3.6, 1.12, [0, 3.04, 6.8], lm.celadonGlazeRoof);

  // 汉白玉崇台七开间重檐歇山知州大堂「設廳」(z = -2.6，挂「明鏡高懸」巨匾)
  const hW = 22.8, hD = 10.2, hBase = 1.22, hH = 4.65, hz = -2.6;
  localBox(g, [hW + 2.6, hBase, hD + 3.2], [0, hBase * 0.5, hz + 0.5], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: hz + 0.5, width: hW + 2.6, depth: hD + 3.2, topY: hBase });
  buildSongSteppedApproach(g, { x: 0, zStart: hz + hD * 0.5 + 2.1, yStart: hBase, zEnd: hz + hD * 0.5 + 4.4, yEnd: 0.08, width: 6.2, withSpiritWay: true });
  localBox(g, [hW - 0.6, hH, hD - 0.6], [0, hBase + hH * 0.5, hz], lm.palaceRedWall);
  for (let px = -10.8; px <= 10.81; px += 3.6) {
    localCyl(g, 0.17, 0.19, hH, [px, hBase + hH * 0.5, hz + hD * 0.5 - 0.12], lm.vermilionTimber, 10);
    localCyl(g, 0.17, 0.19, hH, [px, hBase + hH * 0.5, hz - hD * 0.5 + 0.12], lm.vermilionTimber, 10);
  }
  for (const mx of [-3.6, 0, 3.6]) {
    addMullionedWindowOrDoor(g, { width: 2.55, height: 3.15, pos: [mx, hBase + 1.62, hz + hD * 0.5 - 0.24], rotY: 0, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  for (const wx of [-7.2, 7.2]) {
    addMullionedWindowOrDoor(g, { width: 2.15, height: 1.75, pos: [wx, hBase + 2.25, hz + hD * 0.5 - 0.24], rotY: 0, isDoor: false, bays: 4, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  addDougongBracketRow(g, { span: hW - 0.8, x: 0, y: hBase + hH - 0.18, z: hz + hD * 0.5, rotY: 0, count: 13, scale: 0.94, mat: lm.vermilionTimber });
  localBox(g, [3.85, 0.80, 0.20], [0, hBase + hH - 0.56, hz + hD * 0.5 + 0.12], lm.plaqueMingjing);
  addCurvedHallRoof(g, hW + 3.4, hD + 3.0, 1.48, [0, hBase + 3.55, hz], lm.greyTileRoof);
  addCurvedHallRoof(g, hW + 2.4, hD + 2.2, 2.42, [0, hBase + hH + 0.24, hz], lm.celadonGlazeRoof);

  // 后进二层重檐「清風樓」与退思二堂 (z = -16.2)
  localBox(g, [17.2, 0.56, 7.2], [0, 0.28, -16.2], lm.whiteMarble);
  localBox(g, [16.2, 3.25, 6.4], [0, 0.56 + 1.62, -16.2], lm.whitePlaster);
  addCurvedHallRoof(g, 18.0, 8.0, 1.15, [0, 0.56 + 3.32, -16.2], lm.greyTileRoof);
  localBox(g, [14.2, 2.75, 5.4], [0, 4.25 + 1.38, -16.2], lm.cedarTimber);
  for (const ux of [-4.2, 0, 4.2]) {
    addMullionedWindowOrDoor(g, { width: 2.2, height: 1.45, pos: [ux, 5.65, -13.48], rotY: 0, isDoor: false, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.85, 0.62, 0.16], [0, 6.72, -13.38], lm.plaqueQingfeng);
  addCurvedHallRoof(g, 16.2, 7.4, 1.95, [0, 7.08, -16.2], lm.celadonGlazeRoof);

  // 3) 西路吏治院（x ∈ [-36, -15]）：南北双排「六曹科房」连廊官署 + 二层「架閣庫」档案楼（填满西翼绝无空地！）
  for (const sx of [-14.2, 14.2]) {
    for (const [za, zb] of [[-22.6, -6.5], [-2.5, 22.6]]) {
      localBox(g, [0.34, 2.75, zb - za], [sx, 1.38, (za + zb) * 0.5], lm.whitePlaster);
      localBox(g, [0.52, 0.16, zb - za + 0.2], [sx, 2.82, (za + zb) * 0.5], lm.greyTileRoof);
    }
  }
  for (const [cxK, czK, ryK] of [[-31.5, 8.5, Math.PI * 0.5], [-19.5, 8.5, -Math.PI * 0.5]]) {
    localBox(g, [5.2, 0.36, 18.6], [cxK, 0.18, czK], lm.ashlarStone);
    localBox(g, [4.6, 3.05, 17.8], [cxK, 0.36 + 1.52, czK], lm.whitePlaster);
    for (const oz of [-5.4, 0, 5.4]) {
      addMullionedWindowOrDoor(g, {
        width: 1.95, height: 2.18, pos: [cxK + Math.sin(ryK) * 2.34, 0.36 + 1.15, czK + oz],
        rotY: ryK, isDoor: true, bays: 3, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow,
      });
    }
    addCurvedHallRoof(g, 6.2, 19.2, 1.28, [cxK, 0.36 + 3.12, czK], lm.greyTileRoof);
  }
  // 西北二层官府文书「架閣庫」(x = -25.5, z = -14.8)
  localBox(g, [14.8, 0.52, 7.6], [-25.5, 0.26, -14.8], lm.ashlarStone);
  localBox(g, [14.0, 3.15, 6.8], [-25.5, 0.52 + 1.58, -14.8], lm.whitePlaster);
  addCurvedHallRoof(g, 15.6, 8.2, 1.10, [-25.5, 0.52 + 3.20, -14.8], lm.greyTileRoof);
  localBox(g, [12.4, 2.65, 5.8], [-25.5, 4.05 + 1.32, -14.8], lm.cedarTimber);
  localBox(g, [2.35, 0.56, 0.16], [-25.5, 6.38, -11.82], lm.plaqueJiageKu);
  addCurvedHallRoof(g, 14.2, 7.4, 1.75, [-25.5, 6.78, -14.8], lm.greyTileRoof);

  // 4) 东路州衙花厅后苑（x ∈ [+15, +36]）：五开间「東花廳」+ 翡翠荷花池 + 太湖石假山六角亭（填满东翼！）
  localBox(g, [15.2, 0.48, 7.4], [25.8, 0.24, -14.8], lm.whiteMarble);
  localBox(g, [14.2, 3.45, 6.6], [25.8, 0.48 + 1.72, -14.8], lm.whitePlaster);
  for (const mx of [-3.6, 0, 3.6]) {
    addMullionedWindowOrDoor(g, { width: 2.15, height: 2.38, pos: [25.8 + mx, 0.48 + 1.25, -11.46], rotY: 0, isDoor: true, bays: 4, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.65, 0.58, 0.16], [25.8, 3.58, -11.38], lm.plaqueDongHuaTing);
  addCurvedHallRoof(g, 16.4, 8.2, 1.72, [25.8, 0.48 + 3.52, -14.8], lm.celadonGlazeRoof);

  // 东苑荷池与六角亭 (z ∈ [-4.5, +16.5])
  localBox(g, [13.6, 0.30, 15.8], [25.5, 0.15, 5.5], lm.ashlarStone);
  localBox(g, [12.4, 0.14, 14.6], [25.5, 0.24, 5.5], lm.panPoolJade);
  populateOrganicLotusDrifts({
    root: g,
    coves: [{ cx: 25.5, cz: 5.5, rx: 4.2, rz: 5.2, count: 24, scaleMul: 0.85 }],
    groundAt: null,
    timeUniform: mats?.water?.uniforms?.time ?? { value: 0 },
    seedBase: 4299,
  });
  addCraggyCliffBoulders(g, 31.8, 1.15, 16.2, { count: 8, spreadX: 2.8, spreadZ: 2.4, scale: 1.65, seed: 4305 });
  localCyl(g, 2.9, 3.2, 0.48, [19.8, 0.28, 16.8], lm.whiteMarble, 6);
  for (let c = 0; c < 6; c++) {
    const ca = (c / 6) * TAU + Math.PI / 6;
    localCyl(g, 0.095, 0.11, 2.65, [19.8 + Math.cos(ca) * 2.35, 1.82, 16.8 + Math.sin(ca) * 2.35], lm.vermilionTimber, 8);
  }
  const yHex = createOctagonalCurvedRoofGeometry({ innerR: 0.16, outerR: 3.85, rise: 1.62, cornerLift: 0.28, radialSegs: 6 });
  const yhMesh = new THREE.Mesh(yHex, lm.celadonGlazeRoof);
  yhMesh.position.set(19.8, 3.16, 16.8);
  g.add(yhMesh);

  // 衙役仪仗与知州官员点景
  const figTarget = figureParent || parent;
  for (const [fx, fz, fyaw, role, sd] of [
    [-3.2, 24.8, 0, 'soldier', 4201],
    [3.2, 24.8, 0, 'soldier', 4202],
    [-3.6, 8.8, Math.PI * 0.5, 'bailiff', 4203],
    [3.6, 8.8, -Math.PI * 0.5, 'bailiff', 4204],
    [0, 3.2, 0, 'scholar', 4205],
    [-25.5, 8.5, 0.4, 'scholar', 4206],
    [25.8, -9.8, 0.2, 'scholar', 4207],
  ]) {
    const fig = buildSongFigure({ role, scale: 1.02, seed: sd });
    fig.position.set(x + fx, baseG + 0.16, z + fz);
    fig.rotation.y = fyaw;
    figTarget.add(fig);
  }

  groundAt.addPavedZone?.(x - hw - 3, x + hw + 3, z - hl - 3, z + hl + 4);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 1.6,
    depth: compL + 2.4,
    yaw,
    kind: 'prefectural-sub-citadel',
    ref: g,
  });
  // 仅对设厅大堂与后进清风楼实墙设碰撞体，开放子城谯楼大门、庭院与升堂御路踏道！
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, 1, 0, hBase - 0.1, hz, hW - 0.8, hH + 2.8, hD - 0.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, 1, 0, 0.2, -16.2, 16.2, 8.6, 6.4);

  return { group: g, x, z, yaw, width: compW, depth: compL, kind: 'prefectural-sub-citadel' };
}



