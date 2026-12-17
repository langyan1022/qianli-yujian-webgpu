import * as THREE from 'three/webgpu';
import { furnishStreetWindow } from '../world/street-window.js';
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
import { addOpenCarvedDoors, furnishYamenCourtroom, furnishConfucianDachengHall } from '../song-interiors.js';
import { SONG_METRICS, createSongArchPrimitiveBuilder } from '../song-metrics.js';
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
// 1. 北宋二层/三层临街商铺、茶坊、绸庄与「彩楼欢门」三层正店大酒楼
// ============================================================================
export function buildSongMultiStoryShop({
  parent,
  x,
  z,
  yaw = 0,
  stories = 2, // 2 | 3
  width = 6.8,
  depth = 5.8,
  hasMatouWall = false,
  hasHuanmen = stories >= 3,
  hasBanner = true,
  mats,
  groundAt,
  colliders,
  builders: { roof },
  seed = 1,
}) {
  const lm = getSongCityLandmarkMaterials();
  const hw = width * 0.5, hd = depth * 0.5;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);
  const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, lz]) => {
    const wx = x + lx * cY + lz * sY;
    const wz = z - lx * sY + lz * cY;
    return [wx, wz, groundAt(wx, wz)];
  });
  const minG = Math.min(...corners.map(c => c[2]));
  const maxG = Math.max(...corners.map(c => c[2]));
  if (minG < 0.52 || maxG - minG > 2.6) return null;
  if (groundAt.collisionGuard) {
    if (groundAt.collisionGuard.obbOverlapsRoad(x, z, hw, hd, yaw, 0.18)) return null;
    if (groundAt.collisionGuard.obbOverlapsObstacle(x, z, hw * 0.72, hd * 0.72, yaw, 0, 'buildingOnly')) return null;
  }

  const baseY = maxG + 0.14;
  const skirtDepth = (baseY - minG) + 1.45;

  const g = new THREE.Group();
  g.name = `song-multistory-shop-${stories}f`;
  g.position.set(x, baseY, z);
  g.rotation.y = yaw;
  parent.add(g);

  const tradeIdx = Math.abs(Math.round(seed)) % 4; // 0:酒楼 1:茶坊 2:绸庄 3:香药铺
  const plaqueMat = lm.plaqueShopSet[tradeIdx];
  const bannerMat = lm.bannerShopSet[tradeIdx];

  // 深扎入土青石台基与前后踏步（保证临街与临水/临港双面皆有出入门阶）
  localBox(g, [width + 0.5, skirtDepth, depth + 0.5], [0, -skirtDepth * 0.5, 0], lm.ashlarStone);
  localBox(g, [width * 0.72, 0.22, 0.78], [0, -0.10, hd + 0.42], lm.slatePave);
  localBox(g, [width * 0.46, 0.20, 0.62], [0, -0.11, -hd - 0.34], lm.slatePave);

  const wallMat = seed % 3 === 0 ? lm.whitePlaster : (mats.wall ?? lm.whitePlaster);
  const roofMat = stories >= 3 ? lm.celadonGlazeRoof : lm.greyTileRoof;

  // 一层敞廊商铺（严格参照 SONG_METRICS.SHOP 人机尺度！）
  const h1 = SONG_METRICS.SHOP.groundFloorH;
  const upperFloor = h1 + 0.34;
  const wallFrontZ = hd - 0.495;
  const wallBackZ = -hd + 0.055;
  // Close the strip under the balcony. The pitched apron does not close
  // the 34 cm gap between the shop wall and the upper storey.
  localBox(g, [width - 0.28, upperFloor, depth - 0.55], [0, upperFloor * 0.5, -0.22], wallMat);
  localBox(g, [width - 0.22, 0.42, depth - 0.50], [0, 0.21, -0.22], lm.ashlarStone);
  const cols = Math.max(3, Math.round(width / 2.2) + 1);
  for (let i = 0; i < cols; i++) {
    const px = -hw + 0.14 + (i / (cols - 1)) * (width - 0.28);
    localCyl(g, 0.085, 0.095, h1, [px, h1 * 0.5, hd - 0.06], lm.cedarTimber, 8);
    localCyl(g, 0.085, 0.095, h1, [px, h1 * 0.5, -hd + 0.06], lm.cedarTimber, 8);
  }

  // 一层正面右侧双扇朱漆/楠木格扇正门 + 门槛抱鼓石；左侧临街售卖敞窗 + 曲尺木柜台
  const doorW = Math.min(2.12, width * 0.35);
  const doorX = width * 0.20;
  addMullionedWindowOrDoor(g, {
    width: doorW,
    height: SONG_METRICS.SHOP.doorH,
    pos: [doorX, 1.18, wallFrontZ + 0.03],
    rotY: 0,
    isDoor: true,
    bays: 4,
    frameMat: lm.vermilionTimber,
    glowMat: lm.xuanPaperGlow,
  });
  localBox(g, [doorW + 0.22, 0.12, 0.18], [doorX, 0.06, wallFrontZ + 0.06], lm.cedarTimber);
  for (const ds of [-1, 1]) {
    localCyl(g, 0.16, 0.16, 0.14, [doorX + ds * (doorW * 0.5 + 0.10), 0.22, hd + 0.08], lm.ashlarStone, 10, [0, 0, Math.PI * 0.5]);
  }

  addMullionedWindowOrDoor(g, {
    width: Math.min(2.05, width * 0.34),
    height: 1.32,
    pos: [-width * 0.22, 1.66, wallFrontZ + 0.03],
    rotY: 0,
    isDoor: false,
    bays: 3,
    frameMat: lm.cedarTimber,
    glowMat: lm.xuanPaperGlow,
  });
  furnishStreetWindow(g,width,depth,h1,tradeIdx);

  // 一层背面（临港/枕河/背街面）配齐双扇木门 + 左右直棂花窗 + 后檐字号匾额，360° 绝无大白墙！
  addMullionedWindowOrDoor(g, {
    width: Math.min(1.68, width * 0.28),
    height: 2.12,
    pos: [0, 1.10, wallBackZ - 0.03],
    rotY: Math.PI,
    isDoor: true,
    bays: 2,
    frameMat: lm.cedarTimber,
    glowMat: lm.xuanPaperGlow,
  });
  for (const bwx of [-width * 0.31, width * 0.31]) {
    addMullionedWindowOrDoor(g, {
      width: Math.min(1.22, width * 0.20),
      height: 1.12,
      pos: [bwx, 1.58, wallBackZ - 0.03],
      rotY: Math.PI,
      isDoor: false,
      bays: 2,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  localBox(g, [Math.min(1.95, width * 0.34), 0.42, 0.09], [0, h1 - 0.32, -hd - 0.04], plaqueMat);

  // 挑檐一侧的竖招。
  localBox(g, [0.40, 1.62, 0.08], [-hw + 0.10, 1.68, hd + 0.26], lm.cedarTimber);
  localBox(g, [0.32, 1.50, 0.10], [-hw + 0.10, 1.68, hd + 0.27], lm.plaqueVertical);

  // 一层腰檐瓦披 + 二层外挑「平坐美人靠」观景木回廊
  roof(g, width + 1.35, depth + 1.30, 0.68, [0, h1 + 0.04, 0], mats, roofMat, wallMat);

  const y2 = upperFloor;
  const h2 = 2.55;
  const balW = width + 0.68, balD = depth + 0.72;
  localBox(g, [balW, 0.14, balD], [0, y2, 0.08], lm.lightCedar);
  // 二层正面平坐栏杆外侧高悬无遮挡「乌木描金大字横匾」（正对街道与海港，字号醒目！）
  const plaqueW = Math.min(2.75, width * 0.46);
  localBox(g, [plaqueW + 0.18, 0.64, 0.10], [0, y2 + 0.42, balD * 0.5 + 0.11], lm.cedarTimber);
  localBox(g, [plaqueW, 0.50, 0.12], [0, y2 + 0.42, balD * 0.5 + 0.13], plaqueMat);

  // 二层木构雕花裙板与宋式细棂支摘格扇花窗（四面通透，侧面无马头墙时亦设山墙亮窗）
  localBox(g, [width - 0.24, h2, depth - 0.28], [0, y2 + h2 * 0.5, 0], wallMat);
  localBox(g, [width - 0.12, 0.76, depth - 0.16], [0, y2 + 0.38, 0], lm.cedarTimber);
  const baySpan2 = width / (cols - 1);
  for (let i = 0; i < cols - 1; i++) {
    const wx = -hw + (i + 0.5) * baySpan2;
    addMullionedWindowOrDoor(g, {
      width: baySpan2 * 0.74,
      height: 1.26,
      pos: [wx, y2 + 1.44, hd - 0.13],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
    addMullionedWindowOrDoor(g, {
      width: baySpan2 * 0.68,
      height: 1.18,
      pos: [wx, y2 + 1.44, -hd + 0.13],
      rotY: Math.PI,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
    if (i % 2 === 0) {
      const sh = localBox(g, [baySpan2 * 0.70, 0.05, 0.58], [wx, y2 + 2.02, hd + 0.20], lm.lightCedar);
      sh.rotation.x = 0.38;
    }
  }
  if (!hasMatouWall) {
    for (const [sx, sry] of [[-hw + 0.11, -Math.PI * 0.5], [hw - 0.11, Math.PI * 0.5]]) {
      addMullionedWindowOrDoor(g, {
        width: Math.min(2.2, depth * 0.48),
        height: 1.16,
        pos: [sx, y2 + 1.44, 0],
        rotY: sry,
        isDoor: false,
        bays: 3,
        frameMat: lm.cedarTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
  }
  addDougongBracketRow(g, { span: width - 0.3, x: 0, y: y2 + h2 - 0.22, z: hd - 0.12, rotY: 0, count: Math.max(4, cols), scale: 0.72, mat: lm.vermilionTimber });
  // 二层正面与两侧美人靠栏杆
  localBox(g, [balW, 0.07, 0.08], [0, y2 + 0.76, balD * 0.5 + 0.04], lm.vermilionTimber);
  localBox(g, [balW, 0.10, 0.06], [0, y2 + 0.38, balD * 0.5 + 0.04], lm.cedarTimber);
  for (let i = 0; i <= cols; i++) {
    const px = -balW * 0.5 + 0.08 + (i / cols) * (balW - 0.16);
    localBox(g, [0.08, 0.84, 0.08], [px, y2 + 0.42, balD * 0.5 + 0.04], lm.cedarTimber);
  }
  for (const sx of [-balW * 0.5 + 0.04, balW * 0.5 - 0.04]) {
    localBox(g, [0.07, 0.07, balD], [sx, y2 + 0.76, 0.08], lm.vermilionTimber);
  }

  let totalTopY = y2 + h2;

  if (stories >= 3) {
    // 二层腰檐 + 三层退台凌云飞阁重楼（《清明上河图》孙羊正店/脚店三层彩楼制式，四面精雕细棂格扇窗 + 檐下斗栱 + 高层金匾！）
    roof(g, width + 1.55, depth + 1.48, 0.76, [0, y2 + h2 + 0.04, 0.06], mats, roofMat, wallMat);
    const y3 = y2 + h2 + 0.38;
    const h3 = 2.28;
    const w3 = width * 0.80, d3 = depth * 0.78;
    localBox(g, [w3 + 0.62, 0.14, d3 + 0.62], [0, y3, 0], lm.lightCedar);
    localBox(g, [w3, h3, d3], [0, y3 + h3 * 0.5, 0], lm.cedarTimber);
    for (const [fz, fry] of [[d3 * 0.5 + 0.02, 0], [-d3 * 0.5 - 0.02, Math.PI]]) {
      addMullionedWindowOrDoor(g, {
        width: w3 * 0.78,
        height: 1.24,
        pos: [0, y3 + 1.28, fz],
        rotY: fry,
        isDoor: false,
        bays: 5,
        frameMat: lm.vermilionTimber,
        glowMat: lm.xuanPaperGlow,
      });
      addDougongBracketRow(g, { span: w3 - 0.25, x: 0, y: y3 + h3 - 0.22, z: fz, rotY: fry, count: 5, scale: 0.72, mat: lm.vermilionTimber });
    }
    for (const [fx, fry] of [[w3 * 0.5 + 0.02, Math.PI * 0.5], [-w3 * 0.5 - 0.02, -Math.PI * 0.5]]) {
      addMullionedWindowOrDoor(g, {
        width: d3 * 0.72,
        height: 1.18,
        pos: [fx, y3 + 1.28, 0],
        rotY: fry,
        isDoor: false,
        bays: 4,
        frameMat: lm.vermilionTimber,
        glowMat: lm.xuanPaperGlow,
      });
    }
    for (const wx of [-w3 * 0.46, 0, w3 * 0.46]) {
      localBox(g, [0.08, h3, d3 + 0.08], [wx, y3 + h3 * 0.5, 0], lm.vermilionTimber);
    }
    localBox(g, [w3 + 0.58, 0.07, 0.07], [0, y3 + 0.72, d3 * 0.5 + 0.28], lm.vermilionTimber);
    localBox(g, [w3 + 0.58, 0.07, 0.07], [0, y3 + 0.72, -d3 * 0.5 - 0.28], lm.vermilionTimber);
    localBox(g, [Math.min(2.2, w3 * 0.46), 0.46, 0.12], [0, y3 + h3 - 0.16, d3 * 0.5 + 0.16], plaqueMat);
    roof(g, w3 + 1.75, d3 + 1.65, 1.28, [0, y3 + h3 + 0.05, 0], mats, roofMat, wallMat);
    for (const sx of [-w3 * 0.5 - 0.62, w3 * 0.5 + 0.62]) {
      localCyl(g, 0.16, 0.14, 0.34, [sx, y3 + h3 - 0.08, d3 * 0.5 + 0.52], lm.lanternGlow, 8);
    }
    totalTopY = y3 + h3 + 1.35;
  } else {
    // 二层大屋顶 + 可选江南五岳朝天封火马头山墙！
    roof(g, width + 1.48, depth + 1.40, 1.18, [0, y2 + h2 + 0.05, 0.04], mats, roofMat, wallMat);
    if (hasMatouWall) {
      for (const sx of [-hw - 0.12, hw + 0.12]) {
        localBox(g, [0.22, h1 + h2 + 0.55, depth + 0.35], [sx, (h1 + h2 + 0.55) * 0.5, 0], lm.whitePlaster);
        localBox(g, [0.28, 0.12, depth + 0.45], [sx, h1 + h2 + 0.58, 0], lm.greyTileRoof);
        localBox(g, [0.24, 0.68, depth * 0.56], [sx, h1 + h2 + 0.92, 0], lm.whitePlaster);
        localBox(g, [0.30, 0.12, depth * 0.62], [sx, h1 + h2 + 1.28, 0], lm.greyTileRoof);
      }
    }
    totalTopY = y2 + h2 + 1.25;
  }

  // 《清明上河图》标志性店门竹木彩扎「彩楼欢门」与高挑迎风招幌（酒旗/茶幌/绸幌/药葫芦幌全覆盖！）
  if (hasHuanmen) {
    const hz = hd + 1.35;
    for (const sx of [-1.25, 1.25]) {
      localCyl(g, 0.055, 0.065, 3.85, [sx, 1.90, hz], lm.vermilionTimber, 7);
      localCyl(g, 0.045, 0.050, 3.25, [sx * 0.65, 2.35, hz + 0.12], lm.goldPlaque, 6, [0, 0, sx > 0 ? 0.32 : -0.32]);
    }
    localBox(g, [3.1, 0.18, 0.18], [0, 3.35, hz], lm.vermilionTimber);
    localBox(g, [2.4, 0.46, 0.12], [0, 3.72, hz], plaqueMat);
    roof(g, 3.45, 1.35, 0.58, [0, 3.92, hz], mats, lm.celadonGlazeRoof);
    for (const sx of [-1.15, 1.15]) {
      localCyl(g, 0.15, 0.13, 0.32, [sx, 3.12, hz + 0.15], lm.lanternGlow, 8);
    }
  }
  if(hasBanner){
    // Hang the shop flag perpendicular to its own balcony. The old post
    // stood beyond the property line, in the next shop's window.
    const side=seed%4<2?1:-1;
    const bx=side*(hw-.481),by=y2+1.873;
    localCyl(g,.053,.062,2.143,[bx,by,hd+.876],lm.cedarTimber,9,[Math.PI/2,0,0]);
    localCyl(g,.043,.043,1.121,[bx,by-.308,hd+.296],lm.cedarTimber,7,[Math.PI*.319,0,0]);
    localCyl(g,.068,.068,.144,[bx,by,hd+1.917],lm.goldPlaque,8,[Math.PI/2,0,0]);
    for(const z of [hd+.782,hd+1.564]){
      localCyl(g,.018,.018,.178,[bx,by-.072,z],lm.goldPlaque,6);
    }
    localBox(g,[.922,1.483,.03],[bx,by-.887,hd+1.174],bannerMat,Math.PI/2);
    localCyl(g,.022,.023,.971,[bx,by-1.636,hd+1.174],lm.cedarTimber,7,[Math.PI/2,0,0]);
    if(tradeIdx===0||tradeIdx===3){
      localCyl(g,.018,.018,.192,[bx,by-.131,hd+1.877],lm.cedarTimber,6);
      localCyl(g,.066,.077,.164,[bx,by-.268,hd+1.877],lm.goldPlaque,8);
      localCyl(g,.123,.093,.164,[bx,by-.431,hd+1.877],lm.goldPlaque,8);
    }
  }

  groundAt.addPavedZone?.(
    x - Math.max(hw, hd) - 1.5,
    x + Math.max(hw, hd) + 1.5,
    z - Math.max(hw, hd) - 1.5,
    z + Math.max(hw, hd) + 1.5,
  );
  const frontShift = hasHuanmen ? 0.55 : 0;
  groundAt.collisionGuard?.registerObstacle({
    x: x + frontShift * sY,
    z: z + frontShift * cY,
    width: width + 1.15,
    depth: depth + (hasHuanmen ? 2.45 : 1.15),
    yaw,
    kind: 'shop',
    ref: g,
  });
  colliders.push({
    type: 'box',
    min: [x - Math.max(hw, hd) * 0.88, minG - 0.5, z - Math.max(hw, hd) * 0.88],
    max: [x + Math.max(hw, hd) * 0.88, baseY + totalTopY, z + Math.max(hw, hd) * 0.88],
  });

  // Both plaster boxes overlap here, including on the recessed shop
  // front. Exclude the plaque, flags, projecting eaves and third storey.
  const solid = [x,z,hw-.22,hd-.57,cY,sY,baseY+.081,baseY+y2+h2-.13];
  return { group: g, x, z, baseY, stories, topY: baseY + totalTopY, solid };
}

// ============================================================================
// 2. 北宋县城/州城对称「晨钟楼」与「暮鼓楼」（高耸包砖城台 + 重檐飞阁 + 悬钟/大鼓）
// ============================================================================
export function buildSongBellOrDrumTower({
  parent,
  x,
  z,
  yaw = 0,
  kind = 'bell', // 'bell' | 'drum'
  mats,
  groundAt,
  colliders,
  builders: { roof },
}) {
  const lm = getSongCityLandmarkMaterials();
  const g0 = groundAt(x, z);
  if (g0 < 0.6) return null;

  const group = new THREE.Group();
  group.name = `song-${kind}-tower`;
  group.position.set(x, g0, z);
  group.rotation.y = yaw;
  parent.add(group);

  // 包砖收分高台（宽 9.8m × 深 9.8m × 高 4.8m，真十字穿心券洞门四隅收分墩台 + 汉白玉栏杆）
  const baseH = 4.8;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      localBox(group, [3.55, baseH + 1.6, 3.55], [sx * 3.12, (baseH - 1.6) * 0.5, sz * 3.12], lm.ashlarStone);
    }
  }
  // 十字穿心拱道上部承重过梁券顶与地面穿行青石板铺装
  localBox(group, [9.75, 1.72, 9.75], [0, baseH - 0.86, 0], lm.ashlarStone);
  localBox(group, [2.70, 0.28, 9.85], [0, 0.02, 0], lm.slatePave);
  localBox(group, [9.85, 0.28, 2.70], [0, 0.02, 0], lm.slatePave);
  for (const [ax, az, ary] of [[0, 4.82, 0], [0, -4.82, Math.PI], [4.82, 0, Math.PI * 0.5], [-4.82, 0, -Math.PI * 0.5]]) {
    const archRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.34, 0.16, 6, 14, Math.PI),
      lm.whiteMarble,
    );
    archRing.position.set(ax, 1.82, az);
    archRing.rotation.y = ary;
    group.add(archRing);
  }
  localBox(group, [9.35, 0.32, 9.35], [0, baseH + 0.16, 0], lm.whiteMarble);
  // 台顶汉白玉勾栏与四角望柱
  for (const s of [-1, 1]) {
    localBox(group, [9.0, 0.68, 0.14], [0, baseH + 0.62, s * 4.42], lm.whiteMarble);
    localBox(group, [0.14, 0.68, 9.0], [s * 4.42, baseH + 0.62, 0], lm.whiteMarble);
  }

  // 台上两层重檐木构钟/鼓楼阁（配四面斗栱铺作）
  const deckY = baseH + 0.32;
  const colSpan = 3.1;
  for (const cx of [-colSpan, -colSpan * 0.34, colSpan * 0.34, colSpan]) {
    for (const cz of [-colSpan, colSpan]) {
      localCyl(group, 0.13, 0.15, 6.2, [cx, deckY + 3.1, cz], lm.vermilionTimber, 9);
      localCyl(group, 0.13, 0.15, 6.2, [cz, deckY + 3.1, cx], lm.vermilionTimber, 9);
    }
  }
  for (const [dx, dz, dry] of [[0, 3.15, 0], [0, -3.15, Math.PI], [3.15, 0, Math.PI * 0.5], [-3.15, 0, -Math.PI * 0.5]]) {
    addDougongBracketRow(group, { span: 6.2, x: dx, y: deckY + 2.86, z: dz, rotY: dry, count: 6, scale: 0.80, mat: lm.vermilionTimber });
    addDougongBracketRow(group, { span: 6.0, x: dx * 1.02, y: deckY + 5.76, z: dz * 1.02, rotY: dry, count: 6, scale: 0.80, mat: lm.vermilionTimber });
  }
  // 一层腰檐 + 二层细棂花窗 + 金匾 + 歇山重檐大顶
  roof(group, 8.8, 8.8, 1.15, [0, deckY + 3.15, 0], mats, lm.celadonGlazeRoof);
  localBox(group, [6.4, 2.2, 6.4], [0, deckY + 4.75, 0], lm.cedarTimber);
  for (const [wx, wz, ry] of [[0, 3.22, 0], [0, -3.22, Math.PI], [3.22, 0, Math.PI * 0.5], [-3.22, 0, -Math.PI * 0.5]]) {
    addMullionedWindowOrDoor(group, { width: 3.8, height: 1.25, pos: [wx, deckY + 4.92, wz], rotY: ry, isDoor: false, bays: 6 });
  }
  localBox(group, [2.4, 0.56, 0.14], [0, deckY + 5.75, 3.32], kind === 'bell' ? lm.plaqueBellTower : lm.plaqueDrumTower);
  roof(group, 9.2, 9.2, 1.95, [0, deckY + 6.05, 0], mats, lm.celadonGlazeRoof);

  if (kind === 'bell') {
    // 悬吊青铜巨型华钟（含蒲牢钟钮、弧形钟裙与悬吊撞钟圆木！）
    localBox(group, [3.2, 0.24, 0.24], [0, deckY + 2.88, 0], lm.cedarTimber);
    localCyl(group, 0.52, 0.88, 1.65, [0, deckY + 1.88, 0], lm.bronzeBell, 16);
    localCyl(group, 0.88, 0.98, 0.32, [0, deckY + 0.96, 0], lm.bronzeBell, 16);
    localCyl(group, 0.09, 0.09, 2.2, [1.25, deckY + 1.68, 0], lm.lightCedar, 8, [0, 0, Math.PI * 0.5]);
  } else {
    // 雕花木鼓架承托巨型朱漆牛皮报时大鼓（径 1.95m）+ 司鼓更夫
    for (const sx of [-0.95, 0.95]) {
      localBox(group, [0.22, 1.35, 1.85], [sx, deckY + 0.68, 0], lm.vermilionTimber);
    }
    localCyl(group, 0.96, 0.96, 1.48, [0, deckY + 1.72, 0], lm.crimsonDrum, 18, [Math.PI * 0.5, 0, 0]);
    localCyl(group, 0.92, 0.92, 1.52, [0, deckY + 1.72, 0], lm.drumHide, 18, [Math.PI * 0.5, 0, 0]);
  }

  // 四角风铎宫灯与值守兵丁
  for (const sx of [-3.6, 3.6]) {
    for (const sz of [-3.6, 3.6]) {
      localCyl(group, 0.18, 0.16, 0.38, [sx, deckY + 5.82, sz], lm.lanternGlow, 8);
    }
  }
  const guard = buildSongFigure({ role: 'soldier', carrying: false, scale: 1.0, seed: kind === 'bell' ? 31 : 47 });
  guard.position.set(1.8, deckY, 3.4);
  group.add(guard);

  groundAt.addPavedZone?.(x - 6.5, x + 6.5, z - 6.5, z + 6.5);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: 10.0,
    depth: 10.0,
    yaw,
    kind: `${kind}-tower`,
    ref: group,
  });
  colliders.push({
    type: 'box',
    min: [x - 4.9, g0 - 0.5, z - 4.9],
    max: [x + 4.9, g0 + deckY + 8.1, z + 4.9],
  });

  return { group, x, z, kind, topY: g0 + deckY + 8.1 };
}

// ============================================================================
// 3. 北宋州县「文庙学宫」（万仞宫墙 -> 棂星石门 -> 半月泮池状元桥 -> 东西两庑 -> 重檐大成殿 -> 尊经阁）
// 局部坐标系：+Z 朝向南正门入口，-Z 为北后殿尊经阁（可通过 yaw 任意朝向摆放）
// ============================================================================
export function buildSongConfucianTemple({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders: { roof, pine },
}) {
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.6) return null;

  const compW = 34 * scale, compL = 44 * scale;
  const g = new THREE.Group();
  g.name = 'song-confucian-temple-wenmiao';
  g.position.set(x, baseG, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 整体青石夯筑大院台基（向下深扎裙边 1.8m，绝不悬空）
  localBox(g, [34, 2.0, 44], [0, -0.92, 0], lm.slatePave);
  // 朱红「万仞宫墙」院垣 + 灰瓦压脊
  const wallH = 2.85;
  for (const sx of [-16.6, 16.6]) {
    localBox(g, [0.42, wallH, 43.2], [sx, wallH * 0.5, 0], lm.palaceRedWall);
    localBox(g, [0.64, 0.22, 43.5], [sx, wallH + 0.11, 0], lm.greyTileRoof);
  }
  localBox(g, [33.6, wallH, 0.42], [0, wallH * 0.5, -21.6], lm.palaceRedWall);
  // 南侧正统孔庙门庭（彻底根除盲墙封门！）：
  // 1) 正中设三开间敞门歇山「文廟欑星門樓」(z = +21.6)，朱漆双扇大门豁然洞开、门前设汉白玉踏跺与双石狮；
  // 2) 左右设带敞开朱门与门额的「禮門」(x = +10.2)、「義路」(x = -10.2) 角门楼；
  // 3) 门前 4.6m 处独立耸立外置「萬仞宮牆」影壁照壁 (z = +26.2)，宾客学子自照壁两侧从容步入正门！
  localBox(g, [34, 1.8, 6.2], [0, -0.88, 24.4], lm.slatePave);
  localBox(g, [9.2, 0.36, 3.8], [0, 0.18, 21.6], lm.whiteMarble);
  for (const px of [-4.0, -1.75, 1.75, 4.0]) {
    for (const pz of [20.1, 23.1]) {
      localCyl(g, 0.14, 0.16, 3.55, [px, 0.36 + 1.78, pz], lm.vermilionTimber, 10);
      localCyl(g, 0.22, 0.25, 0.20, [px, 0.36 + 0.10, pz], lm.whiteMarble, 10);
    }
  }
  for (const sx of [-2.88, 2.88]) {
    localBox(g, [2.15, 3.25, 2.9], [sx, 0.36 + 1.62, 21.6], lm.palaceRedWall);
    addMullionedWindowOrDoor(g, {
      width: 1.25,
      height: 1.20,
      pos: [sx, 0.36 + 1.82, 23.08],
      rotY: 0,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.xuanPaperGlow,
    });
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.14, 2.95, 1.48], [side * 1.52, 0.36 + 1.48, 21.25], lm.vermilionTimber, side * 0.22);
    localCyl(g, 0.09, 0.09, 0.05, [side * 1.42, 0.36 + 1.45, 21.85], lm.goldPlaque, 8, [Math.PI * 0.5, 0, 0]);
  }
  addDougongBracketRow(g, { span: 8.2, x: 0, y: 0.36 + 3.32, z: 23.12, rotY: 0, count: 7, scale: 0.84, mat: lm.vermilionTimber });
  localBox(g, [3.10, 0.68, 0.18], [0, 0.36 + 3.08, 23.26], lm.plaqueWenmiao);
  addCurvedHallRoof(g, 10.8, 5.2, 1.62, [0, 0.36 + 3.58, 21.6], lm.celadonGlazeRoof);
  addSongGuardianLionPair(g, 23.55, 2.45, 0.86, lm.whiteMarble);

  for (const sx of [-6.45, 6.45]) {
    localBox(g, [4.1, wallH, 0.42], [sx, wallH * 0.5, 21.6], lm.palaceRedWall);
    localBox(g, [4.2, 0.20, 0.60], [sx, wallH + 0.10, 21.6], lm.greyTileRoof);
  }
  for (const sx of [-14.2, 14.2]) {
    localBox(g, [5.0, wallH, 0.42], [sx, wallH * 0.5, 21.6], lm.palaceRedWall);
    localBox(g, [5.1, 0.20, 0.60], [sx, wallH + 0.10, 21.6], lm.greyTileRoof);
  }
  for (const sx of [-10.2, 10.2]) {
    for (const px of [-1.25, 1.25]) {
      localBox(g, [0.55, wallH + 0.35, 0.85], [sx + px, (wallH + 0.35) * 0.5, 21.6], lm.palaceRedWall);
    }
    for (const side of [-1, 1]) {
      localBox(g, [0.10, 2.35, 0.92], [sx + side * 0.88, 1.22, 21.35], lm.vermilionTimber, side * 0.24);
    }
    localBox(g, [2.6, 0.46, 0.82], [sx, wallH + 0.16, 21.6], lm.palaceRedWall);
    localBox(g, [1.58, 0.46, 0.16], [sx, 2.86, 22.05], sx > 0 ? lm.plaqueLiMen : lm.plaqueYiLu);
    addCurvedHallRoof(g, 3.8, 2.4, 0.88, [sx, 3.24, 21.6], lm.greyTileRoof);
  }

  localBox(g, [10.6, 0.48, 0.76], [0, 0.24, 26.2], lm.whiteMarble);
  localBox(g, [9.8, 2.75, 0.52], [0, 0.48 + 1.38, 26.2], lm.palaceRedWall);
  localBox(g, [4.2, 1.15, 0.60], [0, 1.88, 26.2], lm.whiteMarble);
  localBox(g, [3.4, 0.62, 0.64], [0, 1.88, 26.2], lm.plaqueWenmiao);
  addCurvedHallRoof(g, 11.4, 1.75, 0.72, [0, 3.30, 26.2], lm.celadonGlazeRoof);

  // 1) 四柱冲天石雕「棂星门 / 聖門」牌坊 (z = +16.2)
  for (const px of [-4.5, -1.65, 1.65, 4.5]) {
    const ph = Math.abs(px) < 2 ? 5.8 : 4.9;
    localCyl(g, 0.19, 0.22, ph, [px, ph * 0.5, 16.2], lm.whiteMarble, 10);
    localCyl(g, 0.28, 0.24, 0.45, [px, ph + 0.22, 16.2], lm.whiteMarble, 10);
  }
  localBox(g, [9.6, 0.34, 0.28], [0, 4.15, 16.2], lm.whiteMarble);
  localBox(g, [3.6, 0.56, 0.24], [0, 4.95, 16.2], lm.plaqueShengMen);
  addSongDrumStonePair(g, 16.65, 1.65, 0.92, lm.whiteMarble);

  // 2) 标志性「半月泮池」与汉白玉单孔拱形「状元泮桥」(z = +9.8) + 东西「御碑亭」（贔屭驮碑）
  const panPool = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 5.8, 0.16, 24, 1, false, -Math.PI * 0.5, Math.PI),
    lm.panPoolJade,
  );
  panPool.rotation.y = Math.PI * 0.5;
  panPool.position.set(0, 0.12, 12.2);
  g.add(panPool);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(5.85, 0.22, 6, 24, Math.PI),
    lm.whiteMarble,
  );
  rim.rotation.x = Math.PI * 0.5;
  rim.position.set(0, 0.32, 12.2);
  g.add(rim);
  localBox(g, [12.0, 0.38, 0.36], [0, 0.28, 12.2], lm.whiteMarble);
  for (let i = 0; i <= 8; i++) {
    const u = (i / 8) * 2 - 1;
    const by = 0.24 + (1 - u * u) * 0.92;
    localBox(g, [2.15, 0.22, 0.85], [0, by, 9.4 + u * 3.1], lm.whiteMarble);
    for (const sx of [-0.98, 0.98]) {
      localBox(g, [0.12, 0.48, 0.82], [sx, by + 0.32, 9.4 + u * 3.1], lm.whiteMarble);
    }
  }
  for (const sx of [-9.2, 9.2]) {
    localBox(g, [3.2, 0.32, 3.2], [sx, 0.16, 10.6], lm.whiteMarble);
    for (const px of [-1.2, 1.2]) for (const pz of [-1.2, 1.2]) {
      localCyl(g, 0.085, 0.095, 2.55, [sx + px, 1.44, 10.6 + pz], lm.vermilionTimber, 8);
    }
    // 贔屭驼御制圣训石碑
    localBox(g, [0.92, 0.36, 1.25], [sx, 0.46, 10.6], lm.ashlarStone);
    localBox(g, [0.82, 1.65, 0.22], [sx, 1.42, 10.6], lm.whiteMarble);
    roof(g, 3.8, 3.8, 1.08, [sx, 2.74, 10.6], mats, lm.celadonGlazeRoof);
  }

  // 3) 大成门 (z = +4.2，中辟 2.6m 真实敞开穿行门洞 + 内启双扇朱红门扇 + 次间直棂窗与匾额) 与东西先贤两庑配殿（按 1.78m 真人尺度校核高度！）
  for (const side of [-1, 1]) {
    localBox(g, [3.35, 3.65, 3.8], [side * 2.925, 1.825, 4.2], lm.palaceRedWall);
    localBox(g, [0.14, 2.85, 1.16], [side * 1.15, 1.46, 3.85], lm.vermilionTimber, side * 0.24);
  }
  localBox(g, [2.52, 0.72, 3.8], [0, 3.29, 4.2], lm.palaceRedWall);
  for (const wx of [-3.0, 3.0]) {
    addMullionedWindowOrDoor(g, { width: 1.45, height: 1.52, pos: [wx, 2.02, 6.13], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.4, 0.56, 0.14], [0, 3.30, 6.18], lm.plaqueDachengMen);
  roof(g, 10.6, 5.1, 1.25, [0, 3.72, 4.2], mats, lm.celadonGlazeRoof);

  for (const sx of [-12.6, 12.6]) {
    const inSign = -Math.sign(sx);
    const faceX = sx + inSign * 2.13;
    const faceRot = inSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    localBox(g, [4.2, 3.75, 15.6], [sx, 1.875, -2.5], lm.whitePlaster);
    addMullionedWindowOrDoor(g, { width: 1.90, height: 2.70, pos: [faceX, 1.38, -2.5], rotY: faceRot, isDoor: true, bays: 3, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
    for (const wz of [-7.2, 2.2]) {
      addMullionedWindowOrDoor(g, { width: 1.90, height: 1.48, pos: [faceX, 2.04, wz], rotY: faceRot, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    }
    for (let kz = -9.0; kz <= 4.0; kz += 3.25) {
      localCyl(g, 0.10, 0.11, 3.75, [sx + inSign * 2.38, 1.875, kz], lm.vermilionTimber, 8);
    }
    localBox(g, [1.95, 0.48, 0.12], [sx + inSign * 2.42, 3.30, -2.5], sx > 0 ? lm.plaqueDongWu : lm.plaqueXiWu, faceRot);
    roof(g, 5.4, 17.0, 1.22, [sx, 3.82, -2.5], mats, lm.greyTileRoof);
  }

  // 4) 汉白玉丹墀月台 + 青铜三足大鼎炉 + 可步入精装重檐歇山顶「大成宝殿」(z = -6.8，内供 3D PBR 孔子与颜曾思孟四配！)
  localBox(g, [16.8, 1.15, 11.4], [0, 0.58, -6.8], lm.whiteMarble);
  registerWalkablePlatform(g, { x: 0, z: -6.8, width: 16.8, depth: 11.4, topY: 1.15, baseY: 0.0 });
  buildSongSteppedApproach(g, { x: 0, zStart: -1.1, yStart: 1.15, zEnd: 1.5, yEnd: 0.08, width: 4.4, withSpiritWay: true });
  // 庭心青铜三足鼎香炉
  localBox(g, [1.35, 0.24, 1.35], [0, 0.12, 1.95], lm.whiteMarble);
  localCyl(g, 0.46, 0.36, 0.62, [0, 0.68, 1.95], lm.bronzeBell, 12);
  for (const lx of [-0.28, 0.28]) localCyl(g, 0.06, 0.05, 0.38, [lx, 0.36, 1.95], lm.bronzeBell, 6);

  const hallY = 1.15;
  const hallH = 4.85;
  const wallThick = 0.42;
  const wenmiaoPrim = createSongArchPrimitiveBuilder({ parent: g, colliders, ox: x, oz: z, baseY: baseG, yaw, scale });
  // 中空大成殿四壁通过「建模即碰撞」原语同步生成 Mesh 与 OBB 碰撞体（南前墙中辟 4.4m 宽阔敞门洞，自由步入瞻仰至圣先师与四配！）
  wenmiaoPrim.addSolidWall(14.2, hallH, wallThick, [0, hallY + hallH * 0.5, -10.99], lm.palaceRedWall, { colliderPad: 0.10, colliderHeight: hallH + 0.3 });
  wenmiaoPrim.addSolidBox([wallThick, hallH, 8.8], [-6.89, hallY + hallH * 0.5, -6.8], lm.palaceRedWall, { colliderPad: 0.10, colliderHeight: hallH + 0.3, tag: 'wenmiao-hall-wall' });
  wenmiaoPrim.addSolidBox([wallThick, hallH, 8.8], [6.89, hallY + hallH * 0.5, -6.8], lm.palaceRedWall, { colliderPad: 0.10, colliderHeight: hallH + 0.3, tag: 'wenmiao-hall-wall' });
  for (const side of [-1, 1]) {
    wenmiaoPrim.addSolidWall(4.9, hallH, wallThick, [side * 4.65, hallY + hallH * 0.5, -2.61], lm.palaceRedWall, { colliderPad: 0.10, colliderHeight: hallH + 0.3 });
  }
  localBox(g, [4.4, 1.25, wallThick], [0, hallY + hallH - 0.625, -2.61], lm.vermilionTimber); // 敞门额枋过梁
  addOpenCarvedDoors(g, { cx: 0, floorY: hallY, doorZ: -2.61, openWidth: 4.2, doorHeight: 3.55, inwardSign: -1 });
  furnishConfucianDachengHall(g, {
    cx: 0,
    floorY: hallY,
    cz: -6.8,
    width: 13.8,
    depth: 8.4,
    height: hallH,
    plaqueMat: lm.plaqueDachengDian,
    withPointLight: scale >= 1.2,
    colliders,
    colliderTransform: { ox: x, oz: z, baseY: baseG, yaw, scale },
  });
  for (const wx of [-5.2, 5.2]) {
    addMullionedWindowOrDoor(g, { width: 1.75, height: 1.95, pos: [wx, hallY + 2.42, -2.38], isDoor: false, bays: 4 });
  }
  for (const px of [-6.8, -4.08, -2.35, 2.35, 4.08, 6.8]) {
    localCyl(g, 0.16, 0.18, hallH, [px, hallY + hallH * 0.5, -2.32], lm.vermilionTimber, 10);
  }
  for (let px = -6.8; px <= 6.8; px += 2.72) {
    localCyl(g, 0.16, 0.18, hallH, [px, hallY + hallH * 0.5, -11.28], lm.vermilionTimber, 10);
  }
  addDougongBracketRow(g, { span: 13.6, x: 0, y: hallY + 3.82, z: -2.32, rotY: 0, count: 9, scale: 0.88, mat: lm.vermilionTimber });
  localBox(g, [3.45, 0.76, 0.16], [0, hallY + 4.42, -2.18], lm.cedarTimber);
  localBox(g, [3.20, 0.60, 0.19], [0, hallY + 4.42, -2.16], lm.plaqueDachengDian);
  roof(g, 16.6, 11.2, 1.65, [0, hallY + 4.05, -6.8], mats, lm.celadonGlazeRoof);
  roof(g, 14.8, 9.6, 2.45, [0, hallY + 5.55, -6.8], mats, lm.celadonGlazeRoof);

  // 5) 后进二层「尊經閣」(z = -17.2，补齐一层格扇大门与花窗 + 二层繁体自右向左匾额)
  localBox(g, [12.4, 6.0, 5.6], [0, 3.00, -17.2], lm.cedarTimber);
  addMullionedWindowOrDoor(g, { width: 2.25, height: 2.70, pos: [0, 1.38, -14.38], isDoor: true, bays: 4 });
  for (const lx of [-3.4, 3.4]) {
    addMullionedWindowOrDoor(g, { width: 2.0, height: 1.52, pos: [lx, 1.88, -14.38], isDoor: false, bays: 3 });
  }
  for (const ux of [-3.4, 0, 3.4]) {
    addMullionedWindowOrDoor(g, { width: 2.2, height: 1.52, pos: [ux, 4.55, -14.38], isDoor: false, bays: 4 });
  }
  localBox(g, [2.6, 0.56, 0.14], [0, 5.65, -14.28], lm.plaqueZunjingGe);
  roof(g, 14.0, 7.0, 1.25, [0, 3.32, -17.2], mats, lm.greyTileRoof);
  roof(g, 13.2, 6.4, 2.05, [0, 6.05, -17.2], mats, lm.celadonGlazeRoof);

  for (const [sx, sz, syaw, sd] of [[-3.2, 0.8, 0.6, 11], [3.1, 0.6, -0.7, 23], [0, 7.6, 0, 37]]) {
    const scholar = buildSongFigure({ role: 'scholar', carrying: false, scale: 1.0, seed: sd });
    scholar.position.set(sx, 0.10, sz);
    scholar.rotation.y = syaw;
    g.add(scholar);
  }
  if (pine) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [lx, lz] of [[-7.6, 1.8], [7.6, 1.8], [-7.8, 13.5], [7.8, 13.5]]) {
      const wx = x + (lx * c + lz * s) * scale;
      const wz = z + (-lx * s + lz * c) * scale;
      pine(parent, wx, baseG + 0.08, wz, 1.08 * scale, mats);
    }
  }

  const halfExt = Math.max(compW, compL) * 0.5 + 2;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 0.8,
    yaw,
    kind: 'confucian-temple',
    ref: g,
  });
  // The detached screen is outside the enclosure, directly on the footway.
  groundAt.collisionGuard?.registerObstacle({
    x:x+Math.sin(yaw)*26.2*scale,z:z+Math.cos(yaw)*26.2*scale,
    width:10.6*scale,depth:.76*scale,yaw,kind:'temple-screen',blocksRoad:false,
    ref:{userData:{hasPhysicalWalls:true}},
  });
  pushLocalBoxCollider(colliders,x,z,baseG,yaw,scale,0,0,26.2,10.6,3.42,.76);
  // 开放棂星门、泮池庭院、丹墀踏道与可步入「大成宝殿」自由瞻仰；四壁与室内供案乐架已由 wenmiaoPrim / furnishConfucianDachengHall 自动注册 OBB！
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, -0.35, -6.8, 16.4, hallY + 0.18, 11.0);          // 丹墀台基石墩
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, hallY + hallH - 0.15, -6.8, 14.8, 3.6, 9.4);    // 大成殿屋顶防飞穿
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 0, -0.2, -17.2, 12.4, 8.2, 5.6);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, -12.6, -0.2, -2.5, 4.4, 5.0, 15.8);
  pushLocalBoxCollider(colliders, x, z, baseG + 0.08, yaw, scale, 12.6, -0.2, -2.5, 4.4, 5.0, 15.8);

  return { group: g, x, y: baseG, z, yaw, scale, kind: 'confucian-temple' };
}

// ============================================================================
// 4. 北宋三进「州县官衙（县衙/知州衙）」（八字照壁 + 肃静回避牌 + 石狮 + 鸣冤鼓亭 -> 仪门 -> 戒石坊 -> 六曹科房 -> 重檐正堂 -> 二堂清风楼）
// 局部坐标系：+Z 朝南临街正门，-Z 为北后堂清风楼
// ============================================================================
export function buildSongYamenCompound({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders: { roof },
}) {
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.6) return null;

  const compW = 32 * scale, compL = 42 * scale;
  const g = new THREE.Group();
  g.name = 'song-yamen-compound';
  g.position.set(x, baseG, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 整体深扎青石大院地坪（严格按 1.78m 真人尺度校核院墙、头门、仪门、东西六曹科房与重檐正堂立面高度！）
  localBox(g, [32, 2.0, 42], [0, -0.92, 0], lm.slatePave);
  const wallH = 3.40;
  for (const sx of [-15.6, 15.6]) {
    localBox(g, [0.44, wallH, 36.0], [sx, wallH * 0.5, -2.5], lm.whitePlaster);
    localBox(g, [0.64, 0.22, 36.4], [sx, wallH + 0.11, -2.5], lm.greyTileRoof);
  }
  localBox(g, [31.6, wallH, 0.44], [0, wallH * 0.5, -20.5], lm.whitePlaster);
  localBox(g, [32.0, 0.22, 0.64], [0, wallH + 0.11, -20.5], lm.greyTileRoof);

  // 1) 衙前广场：青砖八字照壁 (z = +20.2) + 双石狮 + 左右「登闻鸣冤鼓亭」与「申明亭」+ 「肃静」「回避」金字仪仗虎头牌！
  localBox(g, [10.8, 3.65, 0.54], [0, 1.825, 20.2], lm.ashlarStone);
  localBox(g, [8.4, 2.05, 0.60], [0, 1.88, 20.2], lm.whiteMarble);
  roof(g, 11.8, 1.45, 0.68, [0, 3.68, 20.2], mats, lm.greyTileRoof);
  for (const sx of [-6.4, 6.4]) {
    const wing = localBox(g, [3.2, 3.10, 0.46], [sx, 1.55, 19.6], lm.ashlarStone, sx < 0 ? 0.38 : -0.38);
    void wing;
  }

  // 三间乌头大门/头门 (z = +14.2，中辟 3.0m 真实敞开通透门洞 + 八字内启朱漆大门扇 + 次间直棂窗与官署金匾)
  for (const side of [-1, 1]) {
    localBox(g, [3.75, 4.15, 4.2], [side * 3.325, 2.075, 14.2], lm.cedarTimber);
    localBox(g, [0.16, 3.15, 1.38], [side * 1.34, 1.60, 13.75], lm.vermilionTimber, side * 0.24);
  }
  localBox(g, [2.92, 0.90, 4.2], [0, 3.70, 14.2], lm.cedarTimber);
  for (const wx of [-3.4, 3.4]) {
    addMullionedWindowOrDoor(g, { width: 1.65, height: 1.56, pos: [wx, 2.12, 16.33], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.95, 0.68, 0.14], [0, 3.70, 16.36], lm.cedarTimber);
  localBox(g, [2.72, 0.52, 0.16], [0, 3.70, 16.38], lm.plaqueYamenGate);
  roof(g, 12.2, 5.6, 1.48, [0, 4.22, 14.2], mats, lm.greyTileRoof);
  for (const sx of [-9.8, 9.8]) {
    localBox(g, [8.4, wallH, 0.44], [sx, wallH * 0.5, 14.2], lm.whitePlaster);
    localBox(g, [8.6, 0.22, 0.64], [sx, wallH + 0.11, 14.2], lm.greyTileRoof);
  }
  addSongGuardianLionPair(g, 17.0, 2.8, 1.0, lm.whiteMarble);
  addSongDrumStonePair(g, 16.35, 1.65, 0.90, lm.whiteMarble);

  // 衙门前朱漆木座「肅靜」「迴避」繁体金字虎头仪仗牌（左右共 4 面）
  for (const [px, isSolemn] of [[-5.2, true], [-3.8, false], [3.8, false], [5.2, true]]) {
    localBox(g, [0.58, 0.16, 0.46], [px, 0.08, 16.5], lm.cedarTimber);
    localCyl(g, 0.035, 0.04, 1.85, [px, 1.00, 16.5], lm.vermilionTimber, 6);
    localBox(g, [0.58, 0.92, 0.08], [px, 1.72, 16.5], isSolemn ? lm.plaqueYamenSolemn : lm.plaqueYamenAvoid);
  }

  // 西侧登闻鸣冤鼓亭（内设朱红鸣冤大鼓）+ 东侧申明亭（内立教化榜碑）
  for (const [sx, hasDrum] of [[-8.6, true], [8.6, false]]) {
    for (const px of [-1.15, 1.15]) for (const pz of [-1.15, 1.15]) {
      localCyl(g, 0.09, 0.10, 3.25, [sx + px, 1.625, 17.4 + pz], lm.vermilionTimber, 8);
    }
    roof(g, 3.5, 3.5, 1.12, [sx, 3.30, 17.4], mats, lm.greyTileRoof);
    if (hasDrum) {
      localCyl(g, 0.56, 0.56, 0.72, [sx, 1.48, 17.4], lm.crimsonDrum, 14, [Math.PI * 0.5, 0, 0]);
      localCyl(g, 0.52, 0.52, 0.75, [sx, 1.48, 17.4], lm.drumHide, 14, [Math.PI * 0.5, 0, 0]);
    } else {
      localBox(g, [1.25, 1.85, 0.14], [sx, 1.12, 17.4], lm.plaqueJieshiStele);
    }
  }

  // 衙门前分班肃立执水火棍的值守衙役！
  for (const sx of [-4.5, 4.5]) {
    const bailiff = buildSongFigure({ role: 'bailiff', carrying: false, scale: 1.02, seed: sx < 0 ? 19 : 29 });
    bailiff.position.set(sx, 0.08, 17.3);
    g.add(bailiff);
  }

  // 2) 二进仪门 (z = +6.8，中辟 2.6m 敞开仪门通道 + 两侧内启朱红隔扇门与「儀門」匾额)
  for (const side of [-1, 1]) {
    localBox(g, [2.90, 3.65, 3.0], [side * 2.65, 1.825, 6.8], lm.vermilionTimber);
    localBox(g, [0.13, 2.75, 1.10], [side * 1.12, 1.42, 6.45], lm.vermilionTimber, side * 0.24);
    addMullionedWindowOrDoor(g, { width: 1.55, height: 2.65, pos: [side * 2.65, 1.38, 8.33], rotY: 0, isDoor: true, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  localBox(g, [2.42, 0.80, 3.0], [0, 3.25, 6.8], lm.vermilionTimber);
  localBox(g, [2.2, 0.52, 0.12], [0, 3.28, 8.36], lm.plaqueYiMen);
  roof(g, 9.8, 4.4, 1.12, [0, 3.70, 6.8], mats, lm.greyTileRoof);

  // 戒石亭坊（「尔俸尔禄，民膏民脂，下民易虐，上天难欺」北宋太宗戒石铭！）
  for (const px of [-1.25, 1.25]) {
    localCyl(g, 0.11, 0.12, 3.35, [px, 1.675, 1.4], lm.whiteMarble, 8);
  }
  localBox(g, [1.45, 1.85, 0.24], [0, 1.02, 1.4], lm.whiteMarble);
  localBox(g, [1.15, 1.45, 0.28], [0, 1.05, 1.4], lm.plaqueJieshiStele);
  roof(g, 3.5, 2.3, 0.88, [0, 3.38, 1.4], mats, lm.greyTileRoof);

  // 东西六曹科房廊庑（严格参照 SONG_METRICS.CIVIC + 复合原语「建模即碰撞」，彻底根除人物比门高、压顶与穿模！）
  const yamenPrim = createSongArchPrimitiveBuilder({ parent: g, colliders, ox: x, oz: z, baseY: baseG, yaw, scale });
  const sideWingWallH = SONG_METRICS.CIVIC.sideWingWallH;
  const sideWingDoorH = SONG_METRICS.CIVIC.sideWingDoorH;
  const sideWingPlaqueY = SONG_METRICS.CIVIC.sideWingPlaqueY;
  for (const sx of [-12.0, 12.0]) {
    const inSign = -Math.sign(sx);
    const faceX = sx + inSign * 2.13;
    const faceRot = inSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    yamenPrim.addSolidBox([4.2, sideWingWallH, 14.8], [sx, sideWingWallH * 0.5, -0.5], lm.whitePlaster, {
      colliderPad: 0.15,
      colliderHeight: 4.9,
      tag: 'yamen-side-wing',
    });
    for (const dz of [-4.6, 3.6]) {
      addMullionedWindowOrDoor(g, { width: 1.85, height: sideWingDoorH, pos: [faceX, sideWingDoorH * 0.5 + 0.04, dz], rotY: faceRot, isDoor: true, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    }
    addMullionedWindowOrDoor(g, { width: 2.30, height: 1.48, pos: [faceX, 2.02, -0.5], rotY: faceRot, isDoor: false, bays: 4, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
    for (let kz = -7.0; kz <= 6.0; kz += 3.25) {
      localCyl(g, 0.10, 0.11, sideWingWallH, [sx + inSign * 2.35, sideWingWallH * 0.5, kz], lm.cedarTimber, 8);
    }
    localBox(g, [2.10, 0.50, 0.12], [sx + inSign * 2.38, sideWingPlaqueY, -0.5], sx > 0 ? lm.plaqueYamenEast : lm.plaqueYamenWest, faceRot);
    roof(g, 5.6, 16.4, 1.24, [sx, sideWingWallH + 0.06, -0.5], mats, lm.greyTileRoof);
  }

  // 3) 崇台重檐「可步入精装 · 亲民正堂大殿」(z = -7.6，中空四壁高 4.55m + 4.2m 大敞朱门 + 全套公堂实心碰撞体！) + 三进「二堂·清風樓」(z = -16.8)
  localBox(g, [15.6, 0.96, 9.8], [0, 0.48, -7.6], lm.ashlarStone);
  registerWalkablePlatform(g, { x: 0, z: -7.6, width: 15.6, depth: 9.8, topY: 0.96, baseY: 0.0 });
  buildSongSteppedApproach(g, { x: 0, zStart: -2.7, yStart: 0.96, zEnd: -1.1, yEnd: 0.06, width: 4.4, withSpiritWay: false });
  const hallY = 0.96;
  const hallH = 4.55;
  const wallThick = 0.42;
  // 中空大殿四壁通过「建模即碰撞」原语同步生成 Mesh 与 OBB 碰撞体（北背墙 + 东西侧墙 + 南前墙中辟 4.2m 宽阔敞门洞！）
  yamenPrim.addSolidWall(13.6, hallH, wallThick, [0, hallY + hallH * 0.5, -11.42], lm.whitePlaster, { colliderPad: 0.10, colliderHeight: hallH + 0.3 });
  yamenPrim.addSolidBox([wallThick, hallH, 8.0], [-6.61, hallY + hallH * 0.5, -7.6], lm.whitePlaster, { colliderPad: 0.10, colliderHeight: hallH + 0.3, tag: 'yamen-hall-wall' });
  yamenPrim.addSolidBox([wallThick, hallH, 8.0], [6.61, hallY + hallH * 0.5, -7.6], lm.whitePlaster, { colliderPad: 0.10, colliderHeight: hallH + 0.3, tag: 'yamen-hall-wall' });
  for (const side of [-1, 1]) {
    yamenPrim.addSolidWall(4.7, hallH, wallThick, [side * 4.45, hallY + hallH * 0.5, -3.79], lm.whitePlaster, { colliderPad: 0.10, colliderHeight: hallH + 0.3 });
  }
  localBox(g, [4.2, 1.15, wallThick], [0, hallY + hallH - 0.575, -3.79], lm.vermilionTimber); // 敞门额枋过梁
  addOpenCarvedDoors(g, { cx: 0, floorY: hallY, doorZ: -3.79, openWidth: 4.0, doorHeight: 3.38, inwardSign: -1 });
  furnishYamenCourtroom(g, {
    cx: 0,
    floorY: hallY,
    cz: -7.6,
    width: 13.4,
    depth: 7.8,
    height: hallH,
    plaqueMat: lm.plaqueMingjing,
    withPointLight: scale >= 1.2,
    colliders,
    colliderTransform: { ox: x, oz: z, baseY: baseG, yaw, scale },
  });
  for (const wx of [-5.0, 5.0]) {
    addMullionedWindowOrDoor(g, { width: 1.70, height: 1.76, pos: [wx, hallY + 2.28, -3.57], rotY: 0, isDoor: false, bays: 3, frameMat: lm.cedarTimber, glowMat: lm.xuanPaperGlow });
  }
  for (const px of [-6.4, -3.4, -2.18, 2.18, 3.4, 6.4]) {
    localCyl(g, 0.15, 0.17, hallH, [px, hallY + hallH * 0.5, -3.55], lm.vermilionTimber, 9);
  }
  localBox(g, [3.25, 0.68, 0.16], [0, hallY + 4.10, -3.40], lm.cedarTimber);
  localBox(g, [3.02, 0.54, 0.18], [0, hallY + 4.10, -3.38], lm.plaqueMingjing);
  roof(g, 15.8, 10.2, 1.15, [0, hallY + 3.85, -7.6], mats, lm.greyTileRoof);
  roof(g, 14.0, 8.8, 1.78, [0, hallY + 5.18, -7.6], mats, lm.celadonGlazeRoof);

  // 后进二层「清風樓」（补齐一层正门与次间花窗 + 二层细棂花窗、横匾与九脊歇山飞檐）
  localBox(g, [11.6, 5.85, 5.2], [0, 2.925, -16.8], lm.cedarTimber);
  addMullionedWindowOrDoor(g, { width: 2.15, height: 2.68, pos: [0, 1.38, -14.18], isDoor: true, bays: 4 });
  for (const lx of [-3.1, 3.1]) {
    addMullionedWindowOrDoor(g, { width: 1.95, height: 1.48, pos: [lx, 1.85, -14.18], isDoor: false, bays: 3 });
  }
  for (const ux of [-3.1, 0, 3.1]) {
    addMullionedWindowOrDoor(g, { width: 2.1, height: 1.45, pos: [ux, 4.45, -14.18], isDoor: false, bays: 4 });
  }
  localBox(g, [2.55, 0.54, 0.14], [0, 5.45, -14.10], lm.plaqueQingfeng);
  roof(g, 13.0, 6.4, 1.22, [0, 3.22, -16.8], mats, lm.greyTileRoof);
  roof(g, 12.4, 6.0, 1.95, [0, 5.92, -16.8], mats, lm.greyTileRoof);

  const halfExt = Math.max(compW, compL) * 0.5 + 2;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 0.8,
    yaw,
    kind: 'yamen-compound',
    ref: g,
  });
  // 1) 正堂台基实心石墩 + 大殿屋顶防飞穿（四壁与东西六曹科房已由上方 yamenPrim「建模即碰撞」原语自动注册！）
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, -0.35, -7.6, 15.0, hallY + 0.18, 9.2);
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, hallY + hallH - 0.15, -7.6, 14.2, 3.2, 8.8);       // 大殿屋顶防飞穿
  // 2) 后堂清风楼
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, -0.2, -16.8, 11.8, 7.6, 5.4);
  // 3) 四周院墙、头门两翼、仪门两翼、照壁、鼓亭/申明亭与戒石碑实心防穿模碰撞体（保留头门/仪门中轴大门洞畅行！）
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, -15.6, -0.2, -2.5, 0.65, wallH + 0.4, 36.2); // 西院墙
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 15.6, -0.2, -2.5, 0.65, wallH + 0.4, 36.2);  // 东院墙
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, -0.2, -20.5, 31.8, wallH + 0.4, 0.65);    // 北院墙
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, -9.8, -0.2, 14.2, 8.6, wallH + 0.4, 0.65);   // 南西院墙
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 9.8, -0.2, 14.2, 8.6, wallH + 0.4, 0.65);    // 南东院墙
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, -3.325, -0.2, 14.2, 3.85, 4.6, 4.3);         // 头门西厢
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 3.325, -0.2, 14.2, 3.85, 4.6, 4.3);          // 头门东厢
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, -2.65, -0.2, 6.8, 2.95, 4.0, 3.1);           // 仪门西厢
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 2.65, -0.2, 6.8, 2.95, 4.0, 3.1);            // 仪门东厢
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, -0.2, 20.2, 11.2, 4.1, 0.78);             // 八字照壁
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, -8.6, -0.2, 17.4, 2.6, 3.8, 2.6);            // 鸣冤鼓亭
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 8.6, -0.2, 17.4, 2.6, 3.8, 2.6);             // 申明亭
  pushLocalBoxCollider(colliders, x, z, baseG, yaw, scale, 0, -0.2, 1.4, 1.65, 2.4, 0.62);              // 御箴戒石碑

  return {
    group: g,
    x,
    y: baseG,
    z,
    scale,
    yaw,
    kind: 'yamen-compound',
    metrics: {
      category: 'civic',
      wallHeight: hallH,
      doorHeight: 3.38,
      sideWingWallHeight: sideWingWallH,
      sideWingDoorHeight: sideWingDoorH,
      scale,
    },
  };
}

// ============================================================================
// 5. 北宋风雅「青楼彩馆 · 彩楼欢门绮罗花楼」（《东京梦华录》翠红花馆规制）
// 涵盖：三间彩帛欢门花障牌坊 + 三层重檐雕梁平坐美人靠主楼 + 丝竹琴轩 + 太湖石绯桃雅院 + 琵琶歌伎与风流文士！
// 局部坐标系：+Z 朝向临街/临湖正门，可通过 yaw 与 scale 灵活落位三大雄城
// ============================================================================
export function buildSongPleasurePavilion({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders = {},
  seed = 77,
}) {
  void mats;
  void builders;
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.65) return null;

  const compW = 24 * scale, compL = 18 * scale;
  const g = new THREE.Group();
  g.name = 'song-pleasure-pavilion-qinglou';
  g.position.set(x, baseG + 0.10, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 青石雕栏台基与粉墙漏窗曲院矮垣
  localBox(g, [24.0, 2.2, 18.0], [0, -1.05, 0], lm.slatePave);
  localBox(g, [23.6, 0.24, 17.6], [0, 0.08, 0], lm.whiteMarble);
  for (const sx of [-11.5, 11.5]) {
    localBox(g, [0.34, 2.25, 16.8], [sx, 1.15, 0], lm.whitePlaster);
    localBox(g, [0.52, 0.18, 17.1], [sx, 2.32, 0], lm.celadonGlazeRoof);
  }
  localBox(g, [23.4, 2.35, 0.36], [0, 1.20, -8.5], lm.whitePlaster);
  localBox(g, [23.7, 0.18, 0.54], [0, 2.42, -8.5], lm.celadonGlazeRoof);
  for (const sx of [-8.2, 8.2]) {
    localBox(g, [6.8, 2.15, 0.34], [sx, 1.10, 8.5], lm.whitePlaster);
    localBox(g, [7.0, 0.18, 0.52], [sx, 2.22, 8.5], lm.celadonGlazeRoof);
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.12, 2.05, 1.15], [side * 2.25, 1.08, 7.95], lm.vermilionTimber, side * 0.32);
  }

  // 1) 门前北宋标志性「彩楼欢门花障」大牌坊 (z = +8.6) + 双高竿迎风锦绣「花幌」招牌！
  for (const px of [-3.4, -1.75, 1.75, 3.4]) {
    const ph = Math.abs(px) < 2.2 ? 5.25 : 4.25;
    localCyl(g, 0.09, 0.11, ph, [px, ph * 0.5, 8.6], lm.vermilionTimber, 8);
  }
  // 交叉菱格金竹欢门花束与绛纱彩帛披红
  for (const sx of [-1.1, 1.1]) {
    localCyl(g, 0.045, 0.045, 3.2, [sx, 3.65, 8.72], lm.goldPlaque, 6, [0, 0, sx > 0 ? 0.42 : -0.42]);
    localBox(g, [1.35, 0.52, 0.10], [sx * 1.45, 3.55, 8.76], lm.roseSilk, 0);
  }
  localBox(g, [7.2, 0.22, 0.24], [0, 4.05, 8.6], lm.vermilionTimber);
  localBox(g, [3.35, 0.72, 0.16], [0, 4.65, 8.68], lm.cedarTimber);
  localBox(g, [3.10, 0.58, 0.19], [0, 4.65, 8.70], lm.plaqueCourtesan);
  addCurvedHallRoof(g, 5.4, 2.15, 0.96, [0, 5.28, 8.6], lm.celadonGlazeRoof);
  addCurvedHallRoof(g, 2.95, 1.68, 0.68, [-2.75, 4.22, 8.6], lm.celadonGlazeRoof);
  addCurvedHallRoof(g, 2.95, 1.68, 0.68, [2.75, 4.22, 8.6], lm.celadonGlazeRoof);

  // 门外高挑绣金绯红「翠袖绮罗花幌」与立式名牌
  localCyl(g, 0.055, 0.075, 7.6, [4.55, 3.8, 9.15], lm.vermilionTimber, 8);
  localBox(g, [1.45, 0.07, 0.07], [5.18, 7.35, 9.15], lm.goldPlaque);
  localBox(g, [1.02, 2.25, 0.05], [5.25, 6.12, 9.15], lm.bannerCourtesan);
  localBox(g, [0.38, 1.75, 0.09], [-3.85, 1.72, 8.85], lm.plaqueCourtesanVert);

  // 2) 中轴三层重檐雕梁画栋「绮罗主楼」(z = -1.8，宽 14.8m × 深 7.8m，三层平坐美人靠 + 绛纱暖窗 + 四面格扇门)
  const w1 = 14.8, d1 = 7.8, h1 = 3.25, mz = -1.8;
  localBox(g, [w1 + 0.8, 0.45, d1 + 0.8], [0, 0.22, mz], lm.whiteMarble);
  localBox(g, [w1 - 0.5, h1, d1 - 0.5], [0, 0.45 + h1 * 0.5, mz], lm.whitePlaster);
  for (let px = -6.8; px <= 6.8; px += 3.4) {
    localCyl(g, 0.12, 0.14, h1, [px, 0.45 + h1 * 0.5, mz + d1 * 0.5 - 0.12], lm.vermilionTimber, 9);
    localCyl(g, 0.12, 0.14, h1, [px, 0.45 + h1 * 0.5, mz - d1 * 0.5 + 0.12], lm.vermilionTimber, 9);
  }
  for (const mx of [-3.4, 0, 3.4]) {
    addMullionedWindowOrDoor(g, {
      width: mx === 0 ? 2.35 : 2.05,
      height: mx === 0 ? 2.55 : 1.58,
      pos: [mx, 0.45 + (mx === 0 ? 1.32 : 1.85), mz + d1 * 0.5 - 0.22],
      rotY: 0,
      isDoor: mx === 0,
      bays: 4,
      frameMat: lm.vermilionTimber,
      glowMat: lm.roseSilkGlow,
    });
    addMullionedWindowOrDoor(g, {
      width: 1.95,
      height: mx === 0 ? 2.35 : 1.45,
      pos: [mx, 0.45 + (mx === 0 ? 1.22 : 1.78), mz - d1 * 0.5 + 0.22],
      rotY: Math.PI,
      isDoor: mx === 0,
      bays: 4,
      frameMat: lm.vermilionTimber,
      glowMat: lm.roseSilkGlow,
    });
  }
  // 檐下绯红纱幔披挂与镂空雕花倒挂楣子
  for (const sx of [-5.1, -1.7, 1.7, 5.1]) {
    localBox(g, [1.45, 0.42, 0.06], [sx, 0.45 + h1 - 0.35, mz + d1 * 0.5 + 0.05], lm.roseSilk);
    localBox(g, [2.85, 0.16, 0.08], [sx, 0.45 + h1 - 0.12, mz + d1 * 0.5 + 0.08], lm.cedarTimber);
  }
  addDougongBracketRow(g, { span: w1 - 0.6, x: 0, y: 0.45 + h1 - 0.18, z: mz + d1 * 0.5, rotY: 0, count: 9, scale: 0.82, mat: lm.vermilionTimber });
  addCurvedHallRoof(g, w1 + 2.2, d1 + 2.0, 1.02, [0, 0.45 + h1 + 0.08, mz], lm.celadonGlazeRoof);

  // 二层外挑「平坐美人靠」歌舞回廊 + 描金大匾
  const y2 = 0.45 + h1 + 0.45, h2 = 2.75, w2 = 13.4, d2 = 6.8;
  localBox(g, [w2 + 1.4, 0.16, d2 + 1.4], [0, y2, mz], lm.lightCedar);
  localBox(g, [w2, h2, d2], [0, y2 + h2 * 0.5, mz], lm.vermilionTimber);
  for (const ux of [-4.2, -1.4, 1.4, 4.2]) {
    addMullionedWindowOrDoor(g, {
      width: 2.15,
      height: 1.48,
      pos: [ux, y2 + 1.48, mz + d2 * 0.5 + 0.03],
      rotY: 0,
      isDoor: false,
      bays: 4,
      frameMat: lm.cedarTimber,
      glowMat: lm.roseSilkGlow,
    });
    addMullionedWindowOrDoor(g, {
      width: 1.95,
      height: 1.38,
      pos: [ux, y2 + 1.48, mz - d2 * 0.5 - 0.03],
      rotY: Math.PI,
      isDoor: false,
      bays: 3,
      frameMat: lm.cedarTimber,
      glowMat: lm.roseSilkGlow,
    });
  }
  addDougongBracketRow(g, { span: w2 - 0.4, x: 0, y: y2 + h2 - 0.20, z: mz + d2 * 0.5, rotY: 0, count: 8, scale: 0.80, mat: lm.goldPlaque });
  // 二层美人靠朱红雕栏（鹅颈靠背栏杆 + 雕花望柱）与高悬金匾
  localBox(g, [w2 + 1.36, 0.09, 0.09], [0, y2 + 0.78, mz + d2 * 0.5 + 0.66], lm.vermilionTimber);
  localBox(g, [w2 + 1.36, 0.24, 0.07], [0, y2 + 0.36, mz + d2 * 0.5 + 0.66], lm.roseSilk);
  for (let rx = -6.4; rx <= 6.41; rx += 1.6) {
    localBox(g, [0.10, 0.86, 0.10], [rx, y2 + 0.46, mz + d2 * 0.5 + 0.66], lm.vermilionTimber);
  }
  localBox(g, [3.35, 0.66, 0.14], [0, y2 + h2 - 0.12, mz + d2 * 0.5 + 0.52], lm.cedarTimber);
  localBox(g, [3.12, 0.52, 0.16], [0, y2 + h2 - 0.12, mz + d2 * 0.5 + 0.54], lm.plaqueCourtesan);
  addCurvedHallRoof(g, w2 + 2.4, d2 + 2.3, 1.12, [0, y2 + h2 + 0.10, mz], lm.celadonGlazeRoof);

  // 三层凌波清音飞阁
  const y3 = y2 + h2 + 0.52, h3 = 2.35, w3 = 9.6, d3 = 5.2;
  localBox(g, [w3 + 0.9, 0.15, d3 + 0.9], [0, y3, mz], lm.lightCedar);
  localBox(g, [w3, h3, d3], [0, y3 + h3 * 0.5, mz], lm.vermilionTimber);
  for (const [fz, fry] of [[mz + d3 * 0.5 + 0.03, 0], [mz - d3 * 0.5 - 0.03, Math.PI]]) {
    addMullionedWindowOrDoor(g, {
      width: w3 * 0.76,
      height: 1.28,
      pos: [0, y3 + 1.28, fz],
      rotY: fry,
      isDoor: false,
      bays: 5,
      frameMat: lm.goldPlaque,
      glowMat: lm.roseSilkGlow,
    });
  }
  addDougongBracketRow(g, { span: w3 - 0.4, x: 0, y: y3 + h3 - 0.18, z: mz + d3 * 0.5, rotY: 0, count: 6, scale: 0.76, mat: lm.goldPlaque });
  addCurvedHallRoof(g, w3 + 2.7, d3 + 2.5, 2.02, [0, y3 + h3 + 0.10, mz], lm.celadonGlazeRoof);

  // 仅在干爽陆地院落上方悬挂暖光宫灯（严格检验地面高度杜绝水面悬灯告警）
  if (baseG >= 1.2) {
    for (const lx of [-5.8, -2.2, 2.2, 5.8]) {
      localCyl(g, 0.16, 0.14, 0.36, [lx, y2 + 0.12, mz + d2 * 0.5 + 0.72], lm.lanternGlow, 8);
    }
  }

  // 3) 东侧「丝竹琴轩」飞檐水榭小阁 + 翡翠荷花锦鲤池 + 西侧真实镂孔「太湖奇石绯桃春苑」！
  localBox(g, [4.2, 0.24, 3.0], [8.2, 0.12, 1.2], lm.ashlarStone);
  localBox(g, [3.6, 0.12, 2.4], [8.2, 0.20, 1.2], lm.panPoolJade);
  for (const [lx, lz] of [[7.3, 0.8], [8.6, 1.5], [9.1, 0.6]]) {
    localCyl(g, 0.28, 0.26, 0.03, [lx, 0.28, lz], lm.willowGreen, 9);
  }
  for (const px of [-1.5, 1.5]) for (const pz of [-1.5, 1.5]) {
    localCyl(g, 0.085, 0.095, 2.65, [8.2 + px, 1.42, 4.6 + pz], lm.vermilionTimber, 8);
  }
  localBox(g, [3.4, 0.24, 3.4], [8.2, 0.22, 4.6], lm.whiteMarble);
  localBox(g, [2.6, 0.52, 0.09], [8.2, 0.56, 3.05], lm.vermilionTimber);
  addCurvedHallRoof(g, 4.6, 4.6, 1.32, [8.2, 2.78, 4.6], lm.celadonGlazeRoof);

  // 西院真实多孔奇峭太湖石叠山与虬枝分叉盛放绯桃树（多层扁展花枝簇，拒绝光滑圆球）
  addCraggyCliffBoulders(g, -7.9, 0.85, 4.7, { count: 4, spreadX: 0.95, spreadZ: 0.85, scale: 1.08, seed: seed + 11 });
  localCyl(g, 0.11, 0.18, 1.55, [-8.6, 0.78, 3.2], lm.cedarTimber, 7, [0.10, 0, -0.14]);
  for (const [bAngX, bAngZ, bOffX, bOffZ] of [[-0.45, -0.42, -0.45, -0.35], [0.42, 0.38, 0.42, 0.32], [0.18, -0.48, -0.38, 0.25]]) {
    localCyl(g, 0.055, 0.09, 1.25, [-8.6 + bOffX, 1.82, 3.2 + bOffZ], lm.cedarTimber, 6, [bAngX, 0, bAngZ]);
  }
  for (const [bx, by, bz, br, ry] of [
    [-8.6, 2.58, 3.2, 0.78, 0.2], [-7.85, 2.32, 3.65, 0.68, 1.1], [-9.25, 2.28, 2.75, 0.66, 2.0],
    [-8.95, 2.48, 3.72, 0.58, 0.7], [-8.05, 2.18, 2.68, 0.56, 1.6], [-8.55, 2.86, 3.15, 0.54, 2.5],
  ]) {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 1), lm.peachBlossomPink);
    crown.position.set(bx, by, bz);
    crown.rotation.y = ry;
    crown.scale.set(1.45, 0.44, 1.32);
    g.add(crown);
  }

  // 人物点睛：二层美人靠凭栏怀抱琵琶/执纨扇佳人 + 门前迎客歌姬与寻芳文士
  const balconyLadyA = buildSongFigure({ role: 'lady', scale: 1.0, seed: seed + 2 });
  balconyLadyA.position.set(-1.6, y2 + 0.08, mz + d2 * 0.5 + 0.32);
  g.add(balconyLadyA);
  const balconyLadyB = buildSongFigure({ role: 'lady', scale: 0.98, seed: seed + 5 });
  balconyLadyB.position.set(1.8, y2 + 0.08, mz + d2 * 0.5 + 0.32);
  balconyLadyB.rotation.y = -0.25;
  g.add(balconyLadyB);

  const hostLady = buildSongFigure({ role: 'lady', scale: 1.0, seed: seed + 8 });
  hostLady.position.set(-1.3, 0.20, 6.8);
  hostLady.rotation.y = 0.28;
  g.add(hostLady);
  const guestScholar = buildSongFigure({ role: 'scholar', scale: 1.02, seed: seed + 13 });
  guestScholar.position.set(1.2, 0.20, 7.1);
  guestScholar.rotation.y = -0.42;
  g.add(guestScholar);

  const halfExt = Math.max(compW, compL) * 0.5 + 1.8;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.8,
    depth: compL + 1.2,
    yaw,
    kind: 'pleasure-pavilion',
    ref: g,
  });
  colliders.push({
    type: 'box',
    min: [x - compW * 0.48, baseG - 0.5, z - compL * 0.48],
    max: [x + compW * 0.48, baseG + (y3 + h3 + 2.0) * scale, z + compL * 0.48],
  });

  return { group: g, x, z, kind: 'pleasure-pavilion', topY: baseG + (y3 + h3 + 2.0) * scale };
}

// ============================================================================
// 6. 北宋市井「瓦舍勾栏大戏台」（《东京梦华录》瓦子勾栏演艺院落）
// 涵盖：彩绘勾栏招子牌门 + 飞檐藻井万年戏台（出将入相屏风/堂鼓/伶人献艺）+ 东西看棚茶座与喝彩看客！
// ============================================================================
export function buildSongWasheTheater({
  parent,
  x,
  z,
  yaw = 0,
  scale = 1,
  mats,
  groundAt,
  colliders,
  builders = {},
  seed = 109,
}) {
  void mats;
  void builders;
  const lm = getSongCityLandmarkMaterials();
  const baseG = groundAt(x, z);
  if (baseG < 0.65) return null;

  const compW = 22 * scale, compL = 16 * scale;
  const g = new THREE.Group();
  g.name = 'song-washe-goulan-theater';
  g.position.set(x, baseG + 0.08, z);
  g.rotation.y = yaw;
  if (scale !== 1) g.scale.setScalar(scale);
  parent.add(g);

  // 青石铺装演艺庭院与竹木粉墙勾栏围垣
  localBox(g, [22.0, 2.0, 16.0], [0, -0.95, 0], lm.slatePave);
  for (const sx of [-10.6, 10.6]) {
    localBox(g, [0.34, 2.15, 15.2], [sx, 1.08, 0], lm.whitePlaster);
    localBox(g, [0.50, 0.16, 15.5], [sx, 2.22, 0], lm.greyTileRoof);
  }
  localBox(g, [21.6, 2.35, 0.36], [0, 1.18, -7.6], lm.whitePlaster);
  for (const sx of [-7.4, 7.4]) {
    localBox(g, [6.6, 2.10, 0.34], [sx, 1.05, 7.6], lm.whitePlaster);
    localBox(g, [6.8, 0.16, 0.50], [sx, 2.16, 7.6], lm.greyTileRoof);
  }
  for (const side of [-1, 1]) {
    localBox(g, [0.12, 2.00, 1.10], [side * 2.15, 1.05, 7.08], lm.vermilionTimber, side * 0.32);
  }

  // 1) 勾栏彩绘正门牌楼 (z = +7.6) + 左右双高竿「杂剧百戏招子」大旗幌！
  for (const px of [-2.4, 2.4]) {
    localCyl(g, 0.10, 0.12, 4.65, [px, 2.32, 7.6], lm.vermilionTimber, 8);
  }
  localBox(g, [5.4, 0.22, 0.22], [0, 3.85, 7.6], lm.vermilionTimber);
  localBox(g, [2.85, 0.62, 0.16], [0, 4.35, 7.68], lm.cedarTimber);
  localBox(g, [2.62, 0.48, 0.18], [0, 4.35, 7.70], lm.plaqueOpera);
  addCurvedHallRoof(g, 6.6, 2.05, 0.94, [0, 4.78, 7.6], lm.celadonGlazeRoof);
  for (const side of [-1, 1]) {
    const bx = side * 3.85;
    localCyl(g, 0.05, 0.065, 6.4, [bx, 3.2, 8.2], lm.cedarTimber, 7);
    localBox(g, [1.18, 0.06, 0.06], [bx + side * 0.52, 6.18, 8.2], lm.cedarTimber);
    localBox(g, [0.88, 1.92, 0.04], [bx + side * 0.56, 5.12, 8.2], lm.bannerOpera);
  }

  // 2) 北侧高筑青石须弥座「飞檐歇山万年大戏台」(z = -3.6)
  localBox(g, [9.2, 1.18, 6.2], [0, 0.59, -3.6], lm.ashlarStone);
  localBox(g, [9.5, 0.16, 6.5], [0, 1.22, -3.6], lm.lightCedar);
  // 后台粉墙与朱金屏风（「出将」「入相」双门）
  localBox(g, [8.6, 2.75, 1.85], [0, 1.28 + 1.38, -5.55], lm.whitePlaster);
  localBox(g, [4.6, 2.25, 0.14], [0, 2.42, -4.45], lm.palaceRedWall);
  localBox(g, [2.4, 0.52, 0.14], [0, 3.85, -0.72], lm.cedarTimber);
  localBox(g, [2.2, 0.42, 0.17], [0, 3.85, -0.70], lm.plaqueOpera);
  for (const mx of [-2.9, 2.9]) {
    addMullionedWindowOrDoor(g, { width: 1.35, height: 2.05, pos: [mx, 2.32, -4.55], rotY: 0, isDoor: true, bays: 2, frameMat: lm.vermilionTimber, glowMat: lm.xuanPaperGlow });
  }
  for (const px of [-4.1, 4.1]) {
    for (const pz of [-4.45, -0.75]) {
      localCyl(g, 0.12, 0.14, 3.15, [px, 1.28 + 1.58, pz], lm.vermilionTimber, 8);
    }
    localBox(g, [0.10, 0.56, 3.7], [px, 1.62, -2.6], lm.vermilionTimber);
  }
  localBox(g, [8.1, 0.22, 0.08], [0, 4.18, -0.75], lm.vermilionTimber);
  addDougongBracketRow(g, { span: 8.2, x: 0, y: 4.24, z: -0.75, rotY: 0, count: 6, scale: 0.82, mat: lm.goldPlaque });
  localCyl(g, 0.34, 0.38, 0.46, [3.1, 1.72, -1.6], lm.crimsonDrum, 12, [Math.PI * 0.5, 0, 0]);
  addCurvedHallRoof(g, 11.4, 8.4, 2.02, [0, 4.46, -3.2], lm.celadonGlazeRoof);

  // 3) 东西两侧遮阳「看棚廊庑」与中庭八仙品茗看戏桌凳
  for (const sx of [-8.4, 8.4]) {
    const inSign = -Math.sign(sx);
    localBox(g, [3.4, 0.38, 9.6], [sx, 0.19, 1.4], lm.ashlarStone);
    for (const kz of [-2.8, 0, 2.8, 5.6]) {
      localCyl(g, 0.08, 0.09, 2.45, [sx + inSign * 1.45, 1.38, kz], lm.cedarTimber, 7);
    }
    addCurvedHallRoof(g, 4.3, 10.8, 0.92, [sx, 2.68, 1.4], lm.greyTileRoof);
  }
  for (const [tx, tz] of [[-2.6, 2.2], [2.6, 2.2], [0, 4.4]]) {
    localBox(g, [1.25, 0.68, 1.25], [tx, 0.34, tz], lm.cedarTimber);
    localBox(g, [1.15, 0.38, 0.34], [tx, 0.19, tz + 0.95], lm.lightCedar);
  }

  // 戏台献艺伶人与台下看客
  const actorA = buildSongFigure({ role: 'lady', scale: 1.02, seed: seed + 3 });
  actorA.position.set(-1.1, 1.30, -2.4);
  actorA.rotation.y = 0.22;
  g.add(actorA);
  const actorB = buildSongFigure({ role: 'scholar', scale: 1.04, seed: seed + 7 });
  actorB.position.set(1.1, 1.30, -2.3);
  actorB.rotation.y = -0.25;
  g.add(actorB);

  for (const [ax, az, ayaw, role, sd] of [
    [-2.6, 3.25, Math.PI, 'scholar', 15],
    [2.6, 3.25, Math.PI, 'villager', 21],
    [0.2, 5.45, Math.PI + 0.1, 'scholar', 29],
  ]) {
    const aud = buildSongFigure({ role, scale: 0.98, seed: seed + sd });
    aud.position.set(ax, 0.08, az);
    aud.rotation.y = ayaw;
    g.add(aud);
  }

  const halfExt = Math.max(compW, compL) * 0.5 + 1.5;
  groundAt.addPavedZone?.(x - halfExt, x + halfExt, z - halfExt, z + halfExt);
  groundAt.collisionGuard?.registerObstacle({
    x,
    z,
    width: compW + 0.6,
    depth: compL + 0.8,
    yaw,
    kind: 'washe-theater',
    ref: g,
  });
  colliders.push({
    type: 'box',
    min: [x - compW * 0.48, baseG - 0.5, z - compL * 0.48],
    max: [x + compW * 0.48, baseG + 6.6 * scale, z + compL * 0.48],
  });

  return { group: g, x, z, kind: 'washe-theater' };
}

// ============================================================================
// 7. 城墙马道兵丁列队巡逻 & 城内御街衙役/兵丁巡街控制器
// 支持：① 城墙顶固定/插值高度马道巡逻（rampart=true）；② 城内街道/桥梁贴地巡逻！
// ============================================================================
export function createCityPatrolController({
  parent,
  groundAt,
  heightAt = null,
  rampartRoutes = [], // [{ pts: [[x, y, z], ...], squadSize: 2, speed: 0.68 }]
  streetRoutes = [],  // [{ pts: [[x, z], ...], roles: ['bailiff', 'bailiff'], speed: 0.66, heightAt?: fn }]
  staticGuards = [],  // [{ x, y, z, yaw, role: 'soldier' | 'bailiff', heightAt?: fn }]
  seedBase = 900,
}) {
  const patrolGroup = new THREE.Group();
  patrolGroup.name = 'city-patrols-and-sentries';
  parent.add(patrolGroup);

  const guards = [];
  staticGuards.forEach((sg, idx) => {
    const surfaceAt = sg.heightAt ?? heightAt ?? groundAt;
    const gy = sg.y ?? surfaceAt(sg.x, sg.z);
    if (gy < 0.4) return;
    if (!sg.y && groundAt.collisionGuard?.pointInObstacle(sg.x, sg.z, 0.45, 'walker')) return;
    const fig = buildSongFigure({
      role: sg.role ?? 'soldier',
      carrying: false,
      scale: 1.02,
      seed: seedBase + idx * 7,
    });
    fig.position.set(sg.x, gy, sg.z);
    fig.rotation.y = sg.yaw ?? 0;
    patrolGroup.add(fig);
    guards.push(fig);
  });

  const squads = [];

  const compile3DRoute = (rawPts, is3D) => {
    const segs = [];
    let totalLen = 0;
    for (let i = 1; i < rawPts.length; i++) {
      const a = rawPts[i - 1], b = rawPts[i];
      const ax = a[0], ay = is3D ? a[1] : 0, az = is3D ? a[2] : a[1];
      const bx = b[0], by = is3D ? b[1] : 0, bz = is3D ? b[2] : b[1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.05) continue;
      segs.push({ ax, ay, az, bx, by, bz, start: totalLen, len });
      totalLen += len;
    }
    return { segs, totalLen };
  };

  rampartRoutes.forEach((rr, rIdx) => {
    const { segs, totalLen } = compile3DRoute(rr.pts, true);
    if (totalLen < 4) return;
    const squadSize = rr.squadSize ?? 2;
    for (let m = 0; m < squadSize; m++) {
      const walker = buildAnimatedSongWalker({
        role: 'soldier',
        carrying: false,
        hat: false,
        scale: 1.02,
        seed: seedBase + 100 + rIdx * 13 + m * 5,
      });
      patrolGroup.add(walker.group);
      squads.push({
        ...walker,
        role: 'soldier',
        isRampart: true,
        segs,
        totalLen,
        speed: rr.speed ?? 0.66,
        // 同班巡逻兵丁前后相隔 ~2.1m 列队齐步巡城！
        progress: ((rr.initFrac ?? (rIdx * 0.27)) * totalLen + m * 2.15) % (totalLen * 2),
        walkDist: m * 1.4,
      });
    }
  });

  streetRoutes.forEach((sr, sIdx) => {
    const routeHeightAt = sr.heightAt ?? heightAt ?? null;
    const safePts = groundAt.collisionGuard
      ? groundAt.collisionGuard.sanitizeWalkerPolyline(sr.pts, groundAt, {
          clearance: 0.65,
          minGround: 0.45,
          heightAt: routeHeightAt,
        })
      : sr.pts;
    const { segs, totalLen } = compile3DRoute(safePts, false);
    if (totalLen < 6) return;
    const roles = sr.roles ?? ['bailiff', 'bailiff'];
    roles.forEach((role, m) => {
      const walker = buildAnimatedSongWalker({
        role,
        carrying: false,
        hat: false,
        scale: 1.03,
        seed: seedBase + 300 + sIdx * 17 + m * 7,
      });
      patrolGroup.add(walker.group);
      squads.push({
        ...walker,
        role,
        isRampart: false,
        heightAt: routeHeightAt,
        segs,
        totalLen,
        speed: sr.speed ?? 0.68,
        progress: ((sr.initFrac ?? (sIdx * 0.31)) * totalLen + m * 2.1) % (totalLen * 2),
        walkDist: m * 1.6,
      });
    });
  });

  function sampleSmoothStadiumPolyline(segs, totalLen, dist, laneHalfW, isRampart) {
    const turnArcLen = Math.PI * laneHalfW;
    const loopLen = totalLen * 2 + turnArcLen * 2;
    const s = ((dist % loopLen) + loopLen) % loopLen;

    const sampleSeg = (d, dir) => {
      let seg = segs[segs.length - 1];
      for (let i = 0; i < segs.length; i++) {
        if (d <= segs[i].start + segs[i].len || i === segs.length - 1) {
          seg = segs[i];
          break;
        }
      }
      const t = clamp((d - seg.start) / Math.max(0.01, seg.len), 0, 1);
      const bx = THREE.MathUtils.lerp(seg.ax, seg.bx, t);
      const bz = THREE.MathUtils.lerp(seg.az, seg.bz, t);
      const by = isRampart ? THREE.MathUtils.lerp(seg.ay, seg.by, t) : 0;
      const ux = ((seg.bx - seg.ax) / Math.max(0.01, seg.len)) * dir;
      const uz = ((seg.bz - seg.az) / Math.max(0.01, seg.len)) * dir;
      // 右侧法向 (rx, rz) = (-uz, ux) -> 去程靠右 +laneHalfW，回程自然靠对侧 -laneHalfW，双列错肩零互穿！
      return { bx, by, bz, ux, uz, rx: -uz, rz: ux };
    };

    if (s <= totalLen) {
      const p = sampleSeg(s, 1);
      return {
        wx: p.bx + p.rx * laneHalfW,
        wy: p.by,
        wz: p.bz + p.rz * laneHalfW,
        yaw: Math.atan2(p.ux, p.uz),
      };
    }
    if (s <= totalLen + turnArcLen) {
      // 终点平滑 180° 半圆弧调头（C1 连续转角，绝无瞬间后转！）
      const theta = ((s - totalLen) / turnArcLen) * Math.PI;
      const p = sampleSeg(totalLen, 1);
      const wx = p.bx + p.rx * (laneHalfW * Math.cos(theta)) + p.ux * (laneHalfW * Math.sin(theta));
      const wz = p.bz + p.rz * (laneHalfW * Math.cos(theta)) + p.uz * (laneHalfW * Math.sin(theta));
      const tx = -p.rx * Math.sin(theta) + p.ux * Math.cos(theta);
      const tz = -p.rz * Math.sin(theta) + p.uz * Math.cos(theta);
      return { wx, wy: p.by, wz, yaw: Math.atan2(tx, tz) };
    }
    if (s <= totalLen * 2 + turnArcLen) {
      const dBack = totalLen - (s - (totalLen + turnArcLen));
      const p = sampleSeg(dBack, -1);
      return {
        wx: p.bx + p.rx * laneHalfW,
        wy: p.by,
        wz: p.bz + p.rz * laneHalfW,
        yaw: Math.atan2(p.ux, p.uz),
      };
    }
    // 起点平滑 180° 半圆弧调头回归去程！
    const theta = ((s - (totalLen * 2 + turnArcLen)) / turnArcLen) * Math.PI;
    const p = sampleSeg(0, -1);
    const wx = p.bx + p.rx * (laneHalfW * Math.cos(theta)) + p.ux * (laneHalfW * Math.sin(theta));
    const wz = p.bz + p.rz * (laneHalfW * Math.cos(theta)) + p.uz * (laneHalfW * Math.sin(theta));
    const tx = -p.rx * Math.sin(theta) + p.ux * Math.cos(theta);
    const tz = -p.rz * Math.sin(theta) + p.uz * Math.cos(theta);
    return { wx, wy: p.by, wz, yaw: Math.atan2(tx, tz) };
  }

  function update(dt) {
    const cycle = Math.max(0, dt);
    for (const u of squads) {
      const laneHalfW = u.isRampart ? 0.52 : 0.78;
      const loopLen = u.totalLen * 2 + Math.PI * laneHalfW * 2;
      if (cycle > 0) {
        u.progress = (u.progress + cycle * u.speed) % loopLen;
        u.walkDist += cycle * u.speed;
      }
      const pose = sampleSmoothStadiumPolyline(u.segs, u.totalLen, u.progress, laneHalfW, u.isRampart);
      const wy = u.isRampart
        ? pose.wy
        : (u.heightAt ? u.heightAt(pose.wx, pose.wz) : Math.max(0.85, groundAt(pose.wx, pose.wz)));

      u.group.position.set(pose.wx, wy, pose.wz);
      u.group.rotation.y = pose.yaw;

      const stride = u.walkDist * 3.1;
      const swing = Math.sin(stride) * 0.34;
      if (u.legs?.length >= 2) {
        u.legs[0].rotation.x = swing;
        u.legs[1].rotation.x = -swing;
      }
      if (u.leftArm) u.leftArm.rotation.x = -swing * 0.62;
      // 右手擎红缨长枪或水火棍稳健微摆
      if (u.rightArm) u.rightArm.rotation.x = -0.28 + swing * 0.12;
    }
  }

  update(0);

  const rampartSoldiers = squads.filter(s => s.isRampart).length;
  const streetPatrollers = squads.filter(s => !s.isRampart).length;

  return {
    group: patrolGroup,
    dynamicExclusions: [patrolGroup],
    guards,
    squads,
    guardCount: guards.length,
    rampartSoldiers,
    streetPatrollers,
    rampartCount: rampartSoldiers,
    streetCount: streetPatrollers,
    update,
  };
}

