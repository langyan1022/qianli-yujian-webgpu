import * as THREE from 'three/webgpu';
import {buildImperialWings} from './imperial-wings.js';
import {entrancePlan,gatehouseBounds} from './city-gatehouse.js';
import {gateContacts} from './gate-contacts.js';
import {wallFacing} from '../tsl/city-brick.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addOpenCarvedDoors, furnishFanlouWineHall } from '../song-interiors.js';
import { computeYamenEnterableEntry } from '../song-interior-guide.js';
import {
  getSongArchTextures,
  getSongArchKitMaterials,
  getCurvedXieshanRoofGeometries,
  addSongDrumStonePair,
  buildAncientGnarledGinkgo,
  buildSongCurvedOctagonalPagoda,
  addDougongBracketRow,
  buildSongSteppedApproach,
  buildSongGrandTower,
  buildSongArchedSkybridge,
  addCraggyCliffBoulders,
  resetStairAuditLog,
  registerWalkableRamp,
  registerWalkablePlatform,
  finalizeWalkableArchitectureSurfaces,
  sampleWalkableArchitectureY,
} from '../song-architecture-kit.js';
import {
  getSongCityWallMaterials,
  addBatteredBrickBlock,
  buildSongWallParapets,
} from '../song-city-wall-kit.js';
import {
  buildSongBellOrDrumTower,
  buildSongConfucianTemple,
  buildSongYamenCompound,
  buildSongPleasurePavilion,
  buildSongWasheTheater,
  buildUrbanAristocratMansion,
} from '../song-city-landmarks.js';
import { createOctagonalCurvedRoofGeometry } from '../song-pagoda.js';
import { buildSongFigure, buildAnimatedSongWalker } from '../song-creatures.js';
import { createBoatMaterials, createBoat } from '../boat.js';
import { createBoatSailTSLMaterial } from '../tsl/terrain-foliage-node.js';
import { createBianliangLivingCrowd } from '../bianliang-living-crowd.js';
import { createBianliangTrafficGraph } from '../bianliang-traffic-graph.js';
import { createRoadCorridorGuard } from '../road-corridor-guard.js';
import { createBianliangAtmosphereFX } from '../bianliang-atmosphere-fx.js';
import {
  BIANLIANG_SPEC,
  createBianliangGroundAt,
  createBianliangBridgeSpecs,
} from '../bianliang-terrain-water.js';
import {
  getRealisticSurfaceTextures,
  createRealisticSongWaterMaterial,
  createImperialLotusDrifts,
} from '../bianliang-realism-kit.js';
import { getGlobalWindState } from '../wind-field.js';
import {
  createSeededRng,
  consolidateGroupByMaterial,
  bakePrototypeParts,
  createLightweightSongRoofGeo,
  createBianliangBuildPrimitives,
} from './bianliang-static-merge.js';

export function buildBianliangWallsAndGates(ctx) {
  const {
    previewMode, rng, root, staticGroup, instancedGroup, dynamicGroup, groundAt, roadCorridorGuard, colliders, buildings, groundChecks, gateControllers, archTex, km, wallKitMats, songPalaceTile, songEmeraldGlaze, songPalaceWallBrick, songPalaceWallBrickDark, songPalaceTimber, songPalaceDougong, songPalaceWallWarm, songStonePave, songRoadFlagstone, songYuDaoStone, songRainbowTimber, songStrawAwning, songBannerCyan, songBannerRed, songBannerOchre, gateDoorCrimsonMat, gateIronStrapMat, gateBronzeStudMat, peonyCrimsonMat, peonyPinkMat, peonyGoldMat, gardenLoamMat, gardenShrubMat, nightLanternRed, nightLanternGold, nightWindowGlow, mats, addBox, addCyl, addBeam, addMountedLantern, roofBuilder, addOrganicSongTree, pineBuilder, majorAvenuesX, majorAvenuesZ, ditchWaterMat, ditchBedMat
  } = ctx;
  // =========================================================================
  // 3. 考古级三重城郭建造器（外城 12 旱门 + 6 水门 + 两类真实瓮城 + 拐子城 / 内城 10+2 门 / 宫城 7 门！）
  // =========================================================================
  const gateLayouts=[],ramparts=[],wallSegRecords=[],gatePiers=[];
  function towerAt(p){
    ramparts.push(p);
    gatehouseBounds(p,(w,d,a,b,tag)=>{
      const dx=(p.yaw?d:w)*.5,dz=(p.yaw?w:d)*.5;
      colliders.push({type:'box',tag:'rampart-'+tag,
        min:[p.x-dx,p.y+a,p.z-dz],max:[p.x+dx,p.y+b,p.z+dz]});
    });
  }
  const makePlaqueMat = tex => [
    km.plaqueFrame, km.plaqueFrame, km.plaqueFrame, km.plaqueFrame,
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44, metalness: 0.22 }),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.44, metalness: 0.22 }),
  ];

  function buildCityWallSegment({ x0, z0, x1, z1, wallH, baseThick, topThick, outSign, brickMat, darkBrickMat, roofMat, withMamian = true, mamianStep = 148 }) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 2.0) return;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    const g0 = BIANLIANG_SPEC.cityGroundY;
    const walkTopY = g0 + wallH;
    wallSegRecords.push({x0,z0,x1,z1,walkTopY,baseBot:g0-2.8});

    const g = new THREE.Group();
    g.position.set(mx, 0, mz);
    if (!alongX) g.rotation.y = Math.PI * 0.5;
    staticGroup.add(g);

    // Three.js Ry(+PI/2) 将局部 +Z 映射到世界 +X，因此沿 X 与沿 Z 城墙的局部朝外方向恒为 outSign！
    const localOutZ = outSign;
    addBatteredBrickBlock(g, [len + 0.8, wallH + 2.8, baseThick], [0, g0 + (wallH - 2.8) * 0.5, 0], brickMat, {
      batterRatio: topThick / baseThick,
      uvTileMeters: 3.0,
    });
    addBox(g, [len + 0.9, 0.36, topThick + 0.22], [0, walkTopY - 0.12, 0], songStonePave);
    buildSongWallParapets(g, {
      len: len + 0.3,
      walkTopY,
      topThick,
      localOutZ,
      brickMat,
      darkBrickMat,
      slabMat: songStonePave,
      roofMat,
      box: addBox,
      merlonStep: 6.0,
      merlonWidth: 2.8,
      merlonHeight: 1.05,
    });

    const halfT = baseThick * 0.54;
    if (alongX) {
      colliders.push({ type: 'box', min: [Math.min(x0, x1), g0 - 1.5, mz - halfT], max: [Math.max(x0, x1), walkTopY + 1.4, mz + halfT] });
    } else {
      colliders.push({ type: 'box', min: [mx - halfT, g0 - 1.5, Math.min(z0, z1)], max: [mx + halfT, walkTopY + 1.4, Math.max(z0, z1)] });
    }

    if (withMamian && len >= 145) {
      const count = Math.floor(len / mamianStep);
      for (let i = 1; i <= count; i++) {
        const t = i / (count + 1);
        const px = THREE.MathUtils.lerp(x0, x1, t);
        const pz = THREE.MathUtils.lerp(z0, z1, t);
        const mOff = baseThick * 0.5 + 4.8;
        const mmX = alongX ? px : px + outSign * mOff;
        const mmZ = alongX ? pz + outSign * mOff : pz;
        const mW = alongX ? 13.5 : 10.2;
        const mD = alongX ? 10.2 : 13.5;
        addBatteredBrickBlock(staticGroup, [mW, wallH + 2.4, mD], [mmX, g0 + (wallH - 2.4) * 0.5, mmZ], brickMat, { batterRatio: 0.88, uvTileMeters: 3.0 });
        addBox(staticGroup, [mW * 0.92, 0.32, mD * 0.92], [mmX, walkTopY - 0.1, mmZ], songStonePave);
        if(i%2===1){
          const width=10.067,depth=7.016;
          towerAt({x:mmX,y:walkTopY,z:mmZ,yaw:alongX?0:Math.PI/2,width,depth,shape:'lookout'});
        }
        colliders.push({ type: 'box', min: [mmX - mW * 0.52, g0 - 1.5, mmZ - mD * 0.52], max: [mmX + mW * 0.52, walkTopY + .064, mmZ + mD * 0.52] });
      }
    }
  }

  // 辅助：构建真实北宋「砖券圆弧拱门洞」（外城门、内城单门、水门、瓮城外门与半圆瓮城屈曲门洞！）
  // 包含：实体挤出砖砌拱肩墙 + 正背两面青石辐射发券券脸石 + 拱顶锁石 + 拱脚青石 + 深邃暗砖圆弧券顶内膛！
  const buildBrickArchPortal = (parent, { bayMinX, bayMaxX, baseY, archTopY, depth, zCenter = 0, brickMat, darkBrickMat, voussoirMat, ashlar=false }) => {
    const midX = (bayMinX + bayMaxX) * 0.5;
    const halfSpan = (bayMaxX - bayMinX) * 0.5;
    if (halfSpan < 1.2) return { springY: archTopY, archRise: 0 };
    // Keep clearance for the flying pose beneath the timber transom
    // at the five-bay palace gate. The leaf and stone spring move together.
    const maxRise = Math.max(1.8, (archTopY - baseY) * 0.374);
    const archRise = Math.min(halfSpan * 0.78, maxRise, 5.2);
    const springY = archTopY - archRise;
    const segs = ashlar?48:14;

    // 1) 实体挤出砖砌拱肩墙（将拱券曲线之上至 archTopY 严实砌筑，无任何穿帮缝隙！）
    const spShape = new THREE.Shape();
    spShape.moveTo(-halfSpan - 0.16, archTopY + 0.14);
    spShape.lineTo(halfSpan + 0.16, archTopY + 0.14);
    spShape.lineTo(halfSpan + 0.16, springY);
    for (let i = 0; i <= segs; i++) {
      const ang = (i / segs) * Math.PI;
      spShape.lineTo(Math.cos(ang) * halfSpan, springY + Math.sin(ang) * archRise);
    }
    spShape.lineTo(-halfSpan - 0.16, springY);
    spShape.closePath();

    const spGeo = new THREE.ExtrudeGeometry(spShape, { depth: depth * 0.96, bevelEnabled: false, curveSegments: segs });
    spGeo.translate(midX, 0, zCenter - depth * 0.48);
    const uvAttr = spGeo.attributes.uv;
    if (uvAttr) {
      for (let i = 0; i < uvAttr.count; i++) uvAttr.setXY(i, uvAttr.getX(i) / 3.0, uvAttr.getY(i) / 3.0);
      uvAttr.needsUpdate = true;
    }
    const spMesh = new THREE.Mesh(spGeo, brickMat);
    spMesh.castShadow = true;
    spMesh.receiveShadow = true;
    parent.add(spMesh);
    if(ashlar)return {springY,archRise};

    // 2) 正背两面辐射状「青石发券券脸石」+ 拱顶锁石 + 拱脚青石（古建城门极具辨识度的圆弧石拱！）
    const vCount = 11;
    const vRadThick = Math.min(0.82, Math.max(0.46, archRise * 0.18));
    for (let i = 0; i < vCount; i++) {
      const a0 = (i / vCount) * Math.PI;
      const a1 = ((i + 1) / vCount) * Math.PI;
      const am = (a0 + a1) * 0.5;
      const isKeystone = i === Math.floor(vCount / 2);
      const x0 = Math.cos(a0) * halfSpan, y0 = springY + Math.sin(a0) * archRise;
      const x1 = Math.cos(a1) * halfSpan, y1 = springY + Math.sin(a1) * archRise;
      const segW = Math.hypot(x1 - x0, y1 - y0) + 0.10;
      const tangAng = Math.atan2(y1 - y0, x1 - x0);
      const nx = Math.cos(am), ny = Math.sin(am);
      const cx = midX + nx * (halfSpan + vRadThick * 0.42);
      const cy = springY + ny * (archRise + vRadThick * 0.42);
      const hBlock = isKeystone ? vRadThick * 1.32 : vRadThick;
      // 券洞内膛深邃暗砖圆弧拱腹（贯通整座门洞纵深！）
      addBox(
        parent,
        [segW + 0.08, 0.28, depth * 0.94],
        [midX + nx * (halfSpan + 0.06), springY + ny * (archRise + 0.06), zCenter],
        darkBrickMat,
        [0, 0, tangAng],
        3.0,
      );
      // 正背门脸突出浮雕青石券石
      for (const faceSign of [-1, 1]) {
        addBox(
          parent,
          [segW, hBlock, isKeystone ? 0.46 : 0.34],
          [cx, cy, zCenter + faceSign * (depth * 0.48 + (isKeystone ? 0.10 : 0.05))],
          voussoirMat,
          [0, 0, tangAng],
          2.0,
        );
      }
    }
    // 两侧拱脚雕石垫块（Impost stones）
    for (const side of [-1, 1]) {
      addBox(parent, [0.95, 0.46, depth * 0.98 + 0.26], [midX + side * (halfSpan + 0.42), springY - 0.16, zCenter], voussoirMat, null, 2.0);
    }

    return { springY, archRise };
  };

  // 辅助：创建单个朱漆鎏金门钉双开门扇组（合批为每扇仅 3 个网格，彻底消除 3,500+ 零散门钉 DrawCall！）
  const createStuddedDoorPair = (dynParent, staticParent, { bayMinX, bayMaxX, doorBaseY, doorH, doorZ, archClearTop, isPalace, isSideBay = false, arched = false, archSpringY = null, archRise = 0 }) => {
    const bayW = bayMaxX - bayMinX;
    const leafW = bayW * 0.5;
    const leafT = 0.42;
    const midX = (bayMinX + bayMaxX) * 0.5;
    const effDoorH = arched && archSpringY != null ? archSpringY - doorBaseY + 0.12 : doorH;
    const lintelY = arched && archSpringY != null ? (archSpringY + 0.14) : (archClearTop - 0.12);
    addBox(staticParent, [bayW + 0.36, 0.38, 0.88], [midX, lintelY, doorZ], km.cypressDark);
    addBox(staticParent, [bayW, 0.14, 0.72], [midX, doorBaseY - 0.03, doorZ], km.marbleWarm);
    // 若为圆弧券拱门洞，在门扇门额之上补筑暗木半圆拱心封板（门楣 tympanum），闭门时与券拱严丝合缝！
    if (arched && archSpringY != null && archRise > 0.5) {
      const halfSpan = bayW * 0.5;
      const tymp = new THREE.Shape();
      tymp.moveTo(-halfSpan, archSpringY);
      for (let i = 0; i <= 12; i++) {
        const ang = Math.PI - (i / 12) * Math.PI;
        tymp.lineTo(Math.cos(ang) * halfSpan, archSpringY + Math.sin(ang) * archRise);
      }
      tymp.closePath();
      const tympGeo = new THREE.ExtrudeGeometry(tymp, { depth: 0.62, bevelEnabled: false, curveSegments: 12 });
      tympGeo.translate(midX, 0, doorZ - 0.31);
      const tympMesh = new THREE.Mesh(tympGeo, km.cypressDark);
      tympMesh.castShadow = false;
      tympMesh.receiveShadow = true;
      staticParent.add(tympMesh);
    }

    const buildLeaf = (hingeX, dirSign) => {
      const pivot = new THREE.Group();
      pivot.position.set(hingeX, doorBaseY, doorZ);
      dynParent.add(pivot);
      // The palace portal kit supplies the leaf on this same hinge.
      if(isPalace)return pivot;
      const cx = dirSign * leafW * 0.5;

      // 1) 朱漆木门板（1 DrawCall）
      const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.04, effDoorH, leafT), gateDoorCrimsonMat);
      panel.position.set(cx, effDoorH * 0.5, 0);
      panel.castShadow = true;
      panel.receiveShadow = true;
      pivot.add(panel);

      // 2) 玄铁包边与横箍合批为单个 Mesh（1 DrawCall，不投射微弱阴影）
      const ironGeos = [];
      for (const barY of [0.22, effDoorH * 0.48, effDoorH - 0.24]) {
        const g = new THREE.BoxGeometry(leafW - 0.02, 0.22, leafT + 0.08);
        g.translate(cx, barY, 0);
        ironGeos.push(g);
      }
      const edgeGeo = new THREE.BoxGeometry(0.24, effDoorH, leafT + 0.10);
      edgeGeo.translate(dirSign * (leafW - 0.14), effDoorH * 0.5, 0);
      ironGeos.push(edgeGeo);
      const mergedIron = mergeGeometries(ironGeos, false);
      for (const g of ironGeos) g.dispose();
      if (mergedIron) {
        const ironMesh = new THREE.Mesh(mergedIron, gateIronStrapMat);
        ironMesh.castShadow = false;
        ironMesh.receiveShadow = true;
        pivot.add(ironMesh);
      }

      // 3) 全部鎏金门钉与铺首衔环合批为单个 Mesh（1 DrawCall，零 35 个散网格开销！）
      const bronzeGeos = [];
      const studCols = Math.max(3, Math.min(7, Math.round(leafW * 0.85)));
      const studRows = isPalace ? 6 : 5;
      for (let r = 0; r < studRows; r++) {
        const sy = effDoorH * (0.20 + (r / Math.max(1, studRows - 1)) * 0.64);
        for (let c = 0; c < studCols; c++) {
          const sx = dirSign * leafW * (0.14 + (c / Math.max(1, studCols - 1)) * 0.72);
          const sg = new THREE.BoxGeometry(0.14, 0.14, leafT + 0.14);
          sg.translate(sx, sy, 0);
          bronzeGeos.push(sg);
        }
      }
      const knockerGeo = new THREE.BoxGeometry(0.44, 0.44, leafT + 0.18);
      knockerGeo.translate(dirSign * (leafW - Math.min(1.0, leafW * 0.26)), effDoorH * 0.42, 0);
      bronzeGeos.push(knockerGeo);
      const mergedBronze = mergeGeometries(bronzeGeos, false);
      for (const g of bronzeGeos) g.dispose();
      if (mergedBronze) {
        const bronzeMesh = new THREE.Mesh(mergedBronze, gateBronzeStudMat);
        bronzeMesh.castShadow = false;
        bronzeMesh.receiveShadow = false;
        pivot.add(bronzeMesh);
      }
      return pivot;
    };

    const leftPivot = buildLeaf(bayMinX, 1);
    const rightPivot = buildLeaf(bayMaxX, -1);
    return {leftPivot,rightPivot,isSideBay,leafW,height:effDoorH,archTop:archClearTop,lintelY};
  };

  function buildCityGate({
    gx,
    gz,
    alongX,
    outSign,
    totalW,
    clearHalf,
    wallH,
    gateD,
    stories = 2,
    brickMat,
    darkBrickMat,
    roofMat,
    isWaterGate = false,
    gateId = '',
    isPalace = false,
    tripleBay = false,
    fiveBay = false,
    barbicanStyle = null, // 'rect' (长方形直门两重) | 'semi' (半圆形屈曲开门) | 'guaizi' (拐子城)
    dayOpen = 1.0,
    nightOpen = 0.0,
    daySideOpen = null,
    nightSideOpen = null,
  }) {
    const g0 = isWaterGate ? 0.0 : (isPalace ? BIANLIANG_SPEC.palaceGroundY : BIANLIANG_SPEC.cityGroundY);
    const walkTopY = BIANLIANG_SPEC.cityGroundY + wallH;
    const archClearTop = Math.min(isWaterGate?10.2:g0+9.2,walkTopY-3.382);
    const contacts=gateContacts(colliders,gx,gz,alongX);
    const solid=contacts.wall;
    function lookout(x,z,y,width,depth,yaw=0){
      const plan={x:gx+(alongX?x:z),z:gz+(alongX?z:-x),y,yaw:g.rotation.y+yaw,
        shape:'lookout',width,depth};
      ramparts.push(plan);
      gatehouseBounds(plan,(w,d,a,b)=>solid(x,z,w,d,y+a,y+b,'barbican-house',yaw));
    }
    const g = new THREE.Group();
    g.position.set(gx, 0, gz);
    if (!alongX) g.rotation.y = Math.PI * 0.5;
    staticGroup.add(g);

    // Three.js Ry(+PI/2) 下局部 +Z 即世界 +X，故所有东西/南北城门、瓮城、拐子城与牌匾朝外方向恒为 outSign！
    const localOutZ = outSign;
    const inwardZSign = -localOutZ;
    const pierW = Math.max(9.0, (totalW - clearHalf * 2) * 0.5);
    const botY = isWaterGate ? -3.0 : g0 - 1.5;

    for (const side of [-1, 1]) {
      const px = side * (clearHalf + pierW * 0.5);
      // Only the closed masonry counts, even on a gate with a shut door.
      // The taper is in depth. Its centre plane spans the full width.
      const edge=(alongX?gx:gz)+side*clearHalf;
      gatePiers.push({alongX,at:alongX?gz:gx,inner:edge,outer:edge+side*pierW,
        baseBot:botY,walkTopY});
      addBatteredBrickBlock(g, [pierW + 0.6, walkTopY - botY, gateD], [px, (walkTopY + botY) * 0.5, 0], brickMat, { batterRatio: 0.88, uvTileMeters: 3.0 });
      if (alongX) {
        colliders.push({ type: 'box', min: [gx + px - pierW * 0.52, botY, gz - gateD * 0.54], max: [gx + px + pierW * 0.52, walkTopY + .11, gz + gateD * 0.54] });
      } else {
        colliders.push({ type: 'box', min: [gx - gateD * 0.54, botY, gz + px - pierW * 0.52], max: [gx + gateD * 0.54, walkTopY + .11, gz + px + pierW * 0.52] });
      }
    }

    const lintelH = Math.max(2.8, walkTopY - archClearTop);
    addBatteredBrickBlock(g, [clearHalf * 2 + 1.8, lintelH, gateD * 0.94], [0, archClearTop + lintelH * 0.5, 0], brickMat, { batterRatio: 0.94, uvTileMeters: 3.0 });
    addBox(g, [totalW + 1.0, 0.42, gateD + 0.42], [0, walkTopY - 0.1, 0], songStonePave);
    buildSongWallParapets(g, {
      len: totalW + 0.4,
      walkTopY,
      topThick: gateD * 0.92,
      localOutZ,
      brickMat,
      darkBrickMat,
      slabMat: songStonePave,
      roofMat,
      box: addBox,
      merlonStep: 5.0,
      merlonWidth: 2.4,
      merlonHeight: 1.0,
    });

    const tower=entrancePlan({gateId,gx,gz,alongX,totalW,gateD,walkTopY,archClearTop,
      isPalace,isWaterGate,tripleBay,fiveBay,stories});
    gateLayouts.push(tower);

    solid(0,0,totalW+.971,gateD+.434,archClearTop,walkTopY+.11,'gate-deck');
    solid(0,localOutZ*(gateD*.46-.22),totalW,.935,walkTopY,walkTopY+1.614,'gate-parapet');
    solid(0,-localOutZ*(gateD*.46-.18),totalW,.593,walkTopY,walkTopY+1.167,'gate-parapet');
    gatehouseBounds(tower,(w,d,a,b,tag)=>solid(0,0,w,d,walkTopY+a,walkTopY+b,'gate-'+tag));

    const dynGateGroup = new THREE.Group();
    dynGateGroup.position.set(gx, 0, gz);
    if (!alongX) dynGateGroup.rotation.y = Math.PI * 0.5;
    dynGateGroup.name = `bianliang-gate-doors-${gateId || `${gx}_${gz}`}`;
    dynamicGroup.add(dynGateGroup);

    const doorH = Math.max(6.2, archClearTop - g0 - 0.16);
    const doorBaseY = g0 + 0.08;
    const doorZ = -inwardZSign * (gateD * 0.24);
    const doorPairs = [];
    let waterGrille = null;

    if (!isWaterGate) {
      for (const side of [-1, 1]) {
        if(isPalace){
          solid(side*(clearHalf+1.8),localOutZ*(gateD*.5+3.2),1.053,1.053,g0-1,g0+2.553,'gate-lamp');
          continue;
        }
        const lx = side * (clearHalf + 1.45);
        for (const faceZ of [-1, 1]) {
          const lz = faceZ * (gateD * 0.5 + 0.85);
          addMountedLantern(g, {
            x: lx,
            topY: archClearTop - 0.6,
            z: lz,
            mat: isPalace ? nightLanternGold : nightLanternRed,
            radius: 0.46,
            height: 0.90,
            cordLen: 0.34,
            armFrom: [lx, archClearTop - 0.6, faceZ * (gateD * 0.5 - 0.1)],
          });
        }
        // 守门铁火盆篝火（照亮守门禁军甲士！）+ 拒马鹿角护栏
        const bzOut = localOutZ * (gateD * 0.5 + (barbicanStyle === 'rect' ? 30.5 : 3.2));
        const bxPos = side * (clearHalf + 1.8);
        addCyl(g, 0.52, 0.34, 1.05, [bxPos, g0 + 0.55, bzOut], gateIronStrapMat, 8);
        addCyl(g, 0.64, 0.46, 0.38, [bxPos, g0 + 1.18, bzOut], gateIronStrapMat, 8);
        addCyl(g, 0.44, 0.24, 0.52, [bxPos, g0 + 1.56, bzOut], nightLanternGold, 7);
        // 门侧军用木拒马
        if (clearHalf < 24) {
          addBox(g, [3.2, 0.16, 0.18], [side * (clearHalf + 4.4), g0 + 0.95, bzOut], km.cypressDark);
          for (const dx of [-1.2, 0, 1.2]) {
            addBox(g, [0.14, 1.65, 0.14], [side * (clearHalf + 4.4) + dx, g0 + 0.78, bzOut], km.cypressDark, [0.55, 0, 0]);
            addBox(g, [0.14, 1.65, 0.14], [side * (clearHalf + 4.4) + dx, g0 + 0.78, bzOut], km.cypressDark, [-0.55, 0, 0]);
          }
        }
      }

      if (fiveBay && clearHalf >= 25) {
        // 宣德门「列五门」皇家白玉发券圆弧砖券五拱门（中央皇道大券拱 + 东西四偏门圆弧券拱，彻底告别矩形平顶门洞！）
        const bays = [
          [-6.2, 6.2, false],
          [-16.2, -8.2, true],
          [8.2, 16.2, true],
          [-26.0, -18.2, true],
          [18.2, 26.0, true],
        ];
        // Build the missing returns from the two outer arches to the piers.
        for(const s of [-1,1]){
          addBatteredBrickBlock(g,[1.046,archClearTop-botY,gateD*.96],
            [s*26.515,(archClearTop+botY)*.5,0],brickMat,{batterRatio:.94,uvTileMeters:3});
          solid(s*26.515,0,1.046,gateD*.96,botY,archClearTop,'gate-return');
        }
        for (const px of [-17.2, -7.2, 7.2, 17.2]) {
          addBatteredBrickBlock(g, [2.02, archClearTop - botY, gateD * 0.96], [px, (archClearTop + botY) * 0.5, 0], brickMat, { batterRatio: 0.94, uvTileMeters: 3.0 });
          solid(px,0,2.02,gateD*.96,botY,archClearTop,'gate-pier');
        }
        // 五门洞上方碾玉青绿彩画木额枋（居五券拱之上形成华美皇城门楼层次！）
        addBox(g, [clearHalf * 2 + 1.4, 0.58, gateD * 0.98], [0, archClearTop + 0.42, 0], songPalaceDougong);
        for (const [b0, b1, isSide] of bays) {
          const bayArch = buildBrickArchPortal(g, {
            bayMinX: b0,
            bayMaxX: b1,
            baseY: g0,
            archTopY: archClearTop,
            depth: gateD * 0.96,
            zCenter: 0,
            brickMat,
            darkBrickMat,
            ashlar:true,
          });
          doorPairs.push(createStuddedDoorPair(dynGateGroup, g, {
            bayMinX: b0,
            bayMaxX: b1,
            doorBaseY,
            doorH,
            doorZ,
            archClearTop,
            isPalace,
            isSideBay: isSide,
            arched: true,
            archSpringY: bayArch.springY,
            archRise: bayArch.archRise,
          }));
        }
      } else if (tripleBay && clearHalf >= 24) {
        // 朱雀门 / 南薰门三门洞 + 双御沟铜水栅 + 砖券圆弧拱门洞（实景展现北宋券拱城门！）
        for (const sx of [-1, 1]) {
          addBatteredBrickBlock(g, [1.0, archClearTop - botY, gateD * 0.92], [sx * 8.6, (archClearTop + botY) * 0.5, 0], brickMat, { batterRatio: 0.94, uvTileMeters: 3.0 });
          addBatteredBrickBlock(g, [1.0, archClearTop - botY, gateD * 0.92], [sx * 13.8, (archClearTop + botY) * 0.5, 0], brickMat, { batterRatio: 0.94, uvTileMeters: 3.0 });
          for(const x of [8.6,13.8])solid(sx*x,0,1,gateD*.92,botY,archClearTop,'gate-pier');
          solid(sx*11.2,doorZ,4.2,.21,2.97,archClearTop-1.469,'drain-grille');
          // 御沟过墙小券拱 + 铜水栅
          buildBrickArchPortal(g, { bayMinX: sx > 0 ? 9.1 : -13.3, bayMaxX: sx > 0 ? 13.3 : -9.1, baseY: g0, archTopY: archClearTop, depth: gateD * 0.94, zCenter: 0, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
          addBox(g, [4.3, 0.24, 0.24], [sx * 11.2, archClearTop - 1.6, doorZ], gateIronStrapMat);
          for (let bi = -2; bi <= 2; bi++) {
            addBox(g, [0.14, archClearTop - 4.6, 0.16], [sx * 11.2 + bi * 0.86, (archClearTop - 1.6 + 3.0) * 0.5, doorZ], gateIronStrapMat);
          }
        }
        // 中门与东西双侧门全部采用真实砖券青石发券圆弧拱门洞！
        const cArch = buildBrickArchPortal(g, { bayMinX: -8.1, bayMaxX: 8.1, baseY: g0, archTopY: archClearTop, depth: gateD * 0.96, zCenter: 0, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
        const lArch = buildBrickArchPortal(g, { bayMinX: -clearHalf, bayMaxX: -14.3, baseY: g0, archTopY: archClearTop, depth: gateD * 0.96, zCenter: 0, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
        const rArch = buildBrickArchPortal(g, { bayMinX: 14.3, bayMaxX: clearHalf, baseY: g0, archTopY: archClearTop, depth: gateD * 0.96, zCenter: 0, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
        doorPairs.push(createStuddedDoorPair(dynGateGroup, g, { bayMinX: -8.1, bayMaxX: 8.1, doorBaseY, doorH, doorZ, archClearTop, isPalace, isSideBay: false, arched: true, archSpringY: cArch.springY, archRise: cArch.archRise }));
        doorPairs.push(createStuddedDoorPair(dynGateGroup, g, { bayMinX: -clearHalf, bayMaxX: -14.3, doorBaseY, doorH, doorZ, archClearTop, isPalace, isSideBay: true, arched: true, archSpringY: lArch.springY, archRise: lArch.archRise }));
        doorPairs.push(createStuddedDoorPair(dynGateGroup, g, { bayMinX: 14.3, bayMaxX: clearHalf, doorBaseY, doorH, doorZ, archClearTop, isPalace, isSideBay: true, arched: true, archSpringY: rArch.springY, archRise: rArch.archRise }));
      } else {
        // 全城宫门（左右掖门/东西华门/拱辰门/謻门/阳华门）与内外城旱门统一采用真实砖券圆弧拱门洞！
        const archInfo = buildBrickArchPortal(g, {
          bayMinX: -clearHalf,
          bayMaxX: clearHalf,
          baseY: g0,
          archTopY: archClearTop,
          depth: gateD * 0.96,
          zCenter: 0,
          brickMat,
          darkBrickMat,
          ashlar:isPalace, voussoirMat:km.marbleWarm,
        });
        if (isPalace) {
          addBox(g, [clearHalf * 2 + 1.0, 0.50, gateD * 0.98], [0, archClearTop + 0.36, 0], songPalaceDougong);
        }
        doorPairs.push(createStuddedDoorPair(dynGateGroup, g, {
          bayMinX: -clearHalf,
          bayMaxX: clearHalf,
          doorBaseY,
          doorH,
          doorZ,
          archClearTop,
          isPalace,
          isSideBay: false,
          arched: true,
          archSpringY: archInfo.springY,
          archRise: archInfo.archRise,
        }));
      }
    } else {
      // 水门砖券圆弧发券大水拱（汴河/蔡河/金水河/五丈河 8 座水门全为真实青石发券圆弧大水拱！）+ 合批玄铁升降闸门！
      buildBrickArchPortal(g, { bayMinX: -clearHalf, bayMaxX: clearHalf, baseY: 0.4, archTopY: archClearTop, depth: gateD * 0.96, zCenter: 0, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
      waterGrille = new THREE.Group();
      const grilleH = 5.4;
      const grilleW = clearHalf * 1.92;
      contacts.grille(grilleW);
      const grilleGeos = [];
      for (const gyBar of [0.16, grilleH * 0.5, grilleH]) {
        const bg = new THREE.BoxGeometry(grilleW, 0.32, 0.32);
        bg.translate(0, gyBar, 0);
        grilleGeos.push(bg);
      }
      const barCount = Math.max(7, Math.min(18, Math.round(grilleW / 2.2)));
      for (let bi = 0; bi <= barCount; bi++) {
        const bx = -grilleW * 0.5 + (bi / barCount) * grilleW;
        const vg = new THREE.BoxGeometry(0.18, grilleH, 0.20);
        vg.translate(bx, grilleH * 0.5, 0);
        grilleGeos.push(vg);
      }
      const mergedGrille = mergeGeometries(grilleGeos, false);
      for (const gg of grilleGeos) gg.dispose();
      if (mergedGrille) {
        const grilleMesh = new THREE.Mesh(mergedGrille, gateIronStrapMat);
        grilleMesh.castShadow = false;
        waterGrille.add(grilleMesh);
      }
      waterGrille.position.set(0, archClearTop - 0.8, 0);
      dynGateGroup.add(waterGrille);
    }

    // 真实北宋两类瓮城 + 汴河东水门「拐子城」（严居外城墙与护龙河之间 40m 干爽城堤之上！）
    if (barbicanStyle === 'rect') {
      // 长方形「直门两重」瓮城（四大御路正门：南薰、新郑、新宋、新封丘！）
      const bDepth = 25.0;
      const bHalfW = clearHalf + 11.5;
      const bWallH = wallH - 2.4;
      const bWalkY = BIANLIANG_SPEC.cityGroundY + bWallH;
      const bT = 5.6;
      const outerZ = localOutZ * (gateD * 0.5 + bDepth);
      const midZ = localOutZ * (gateD * 0.5 + bDepth * 0.5);
      // 东西翼墙
      for (const side of [-1, 1]) {
        addBatteredBrickBlock(g, [bT, bWallH + 2.0, bDepth + 3.0], [side * bHalfW, BIANLIANG_SPEC.cityGroundY + (bWallH - 2.0) * 0.5, midZ], brickMat, { batterRatio: 0.90, uvTileMeters: 3.0 });
        addBox(g, [bT * 0.9, 0.32, bDepth + 2.4], [side * bHalfW, bWalkY - 0.1, midZ], songStonePave);
        solid(side*bHalfW,midZ,bT,bDepth+3,botY,bWalkY+.159,'barbican-flank');
      }
      // 瓮城外重直门双墩 + 砖券圆弧拱门洞 + 外瓮城楼 + 第二重朱漆金钉巨扉！
      const outPierW = Math.max(6.5, bHalfW - clearHalf + 2.8);
      for (const side of [-1, 1]) {
        const px = side * (clearHalf + outPierW * 0.5);
        addBatteredBrickBlock(g, [outPierW, bWallH + 2.0, bT + 2.4], [px, BIANLIANG_SPEC.cityGroundY + (bWallH - 2.0) * 0.5, outerZ], brickMat, { batterRatio: 0.90, uvTileMeters: 3.0 });
        solid(px,outerZ,outPierW,bT+2.4,botY,bWalkY+.159,'barbican-pier');
      }
      const oLintelH = Math.max(2.4, bWalkY - archClearTop);
      addBatteredBrickBlock(g, [clearHalf * 2 + 1.4, oLintelH, bT + 2.0], [0, archClearTop + oLintelH * 0.5, outerZ], brickMat, { batterRatio: 0.94, uvTileMeters: 3.0 });
      addBox(g, [bHalfW * 2 + bT, 0.34, bT + 2.2], [0, bWalkY - 0.1, outerZ], songStonePave);
      solid(0,outerZ,clearHalf*2+.11,bT+2,archClearTop,bWalkY+.12,'barbican-lintel');
      if (tripleBay && clearHalf >= 24) {
        // 南薰门外瓮城三券拱门洞（中央大圆弧券门 + 东西偏门圆弧券门 + 实体厚墩，气势巍峨无竖缝！）
        for (const sx of [-1, 1]) {
          addBatteredBrickBlock(g, [6.6, archClearTop - botY, bT + 2.0], [sx * 11.2, (archClearTop + botY) * 0.5, outerZ], brickMat, { batterRatio: 0.94, uvTileMeters: 3.0 });
          solid(sx*11.2,outerZ,6.6,bT+2,botY,archClearTop,'barbican-pier');
        }
        buildBrickArchPortal(g, { bayMinX: -8.0, bayMaxX: 8.0, baseY: g0, archTopY: archClearTop, depth: bT + 2.0, zCenter: outerZ, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
        buildBrickArchPortal(g, { bayMinX: -clearHalf, bayMaxX: -14.4, baseY: g0, archTopY: archClearTop, depth: bT + 2.0, zCenter: outerZ, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
        buildBrickArchPortal(g, { bayMinX: 14.4, bayMaxX: clearHalf, baseY: g0, archTopY: archClearTop, depth: bT + 2.0, zCenter: outerZ, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
      } else {
        const outArch = buildBrickArchPortal(g, { bayMinX: -clearHalf, bayMaxX: clearHalf, baseY: g0, archTopY: archClearTop, depth: bT + 2.0, zCenter: outerZ, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
        doorPairs.push(createStuddedDoorPair(dynGateGroup, g, { bayMinX: -clearHalf, bayMaxX: clearHalf, doorBaseY, doorH, doorZ: outerZ, archClearTop, isPalace: false, isSideBay: false, arched: true, archSpringY: outArch.springY, archRise: outArch.archRise }));
      }
      const x=gx+(alongX?0:outerZ),z=gz+(alongX?outerZ:0);
      tower.outer=entrancePlan({gateId,gx:x,gz:z,alongX,gateD:bT+2,
        totalW:Math.min(54,clearHalf*2.34+16.12),walkTopY:bWalkY,archClearTop,stories:1});
      gatehouseBounds(tower.outer,(w,d,a,b)=>solid(0,outerZ,w,d,bWalkY+a,bWalkY+b,'barbican-house'));
    } else if (barbicanStyle === 'semi') {
      // 半圆形「屈曲开门」瓮城（其余八座外城门，孟凡人图 12/16/42！侧出瓮城门洞采用实体圆弧砖券拱门！）
      const bRad = 22.5;
      const bWallH = wallH - 2.6;
      const bWalkY = BIANLIANG_SPEC.cityGroundY + bWallH;
      const segs = 10;
      const baseZ = localOutZ * (gateD * 0.44);
      for (let si = 0; si < segs; si++) {
        const a0 = (si / segs) * Math.PI;
        const a1 = ((si + 1) / segs) * Math.PI;
        const xA = Math.cos(a0) * bRad, zA = baseZ + localOutZ * Math.sin(a0) * bRad;
        const xB = Math.cos(a1) * bRad, zB = baseZ + localOutZ * Math.sin(a1) * bRad;
        const segLen = Math.hypot(xB - xA, zB - zA) + 1.4;
        const segYaw = -Math.atan2(zB - zA, xB - xA);
        const mx = (xA + xB) * 0.5, mz = (zA + zB) * 0.5;
        const segG = new THREE.Group();
        segG.position.set(mx, 0, mz);
        segG.rotation.y = segYaw;
        g.add(segG);
        if (si === 2) {
          // 屈曲侧开圆弧券拱瓮城门洞（门顶承重过桥砖墙 + 实体青石发券圆弧拱！）
          const bArchTop = g0 + 7.6;
          const bHalfOpen = Math.min(3.4, segLen * 0.42);
          solid(mx,mz,segLen+.6,5.2,bArchTop,bWalkY+.156,'barbican-arch',segYaw);
          const strip=segLen*.5-bHalfOpen;
          for(const sign of [-1,1]){
            const offset=sign*(bHalfOpen+strip*.5);
            solid(mx+Math.cos(segYaw)*offset,mz-Math.sin(segYaw)*offset,strip,5.2,
              g0,bArchTop,'barbican-reveal',segYaw);
            addBox(segG,[strip,bArchTop-g0,5.2],[offset,(g0+bArchTop)*.5,0],brickMat);
          }
          const oH = Math.max(2.0, bWalkY - bArchTop);
          addBatteredBrickBlock(segG, [segLen + 0.6, oH, 5.2], [0, bArchTop + oH * 0.5, 0], brickMat, { batterRatio: 0.92, uvTileMeters: 3.0 });
          addBox(segG, [segLen + 0.6, 0.30, 4.8], [0, bWalkY - 0.1, 0], songStonePave);
          buildBrickArchPortal(segG, { bayMinX: -bHalfOpen, bayMaxX: bHalfOpen, baseY: g0, archTopY: bArchTop, depth: 5.2, zCenter: 0, brickMat, darkBrickMat, voussoirMat: km.marbleWarm });
          continue;
        }
        addBatteredBrickBlock(segG, [segLen, bWallH + 2.0, 5.2], [0, BIANLIANG_SPEC.cityGroundY + (bWallH - 2.0) * 0.5, 0], brickMat, { batterRatio: 0.90, uvTileMeters: 3.0 });
        addBox(segG, [segLen, 0.30, 4.8], [0, bWalkY - 0.1, 0], songStonePave);
        solid(mx,mz,segLen,5.2,botY,bWalkY+.151,'barbican-curve',segYaw);
        if (si === 5) {
          lookout(mx,mz,bWalkY,9.855,4.264,segYaw);
        }
      }
    } else if (barbicanStyle === 'guaizi') {
      // 汴河东水门「拐子城」：两岸前伸 26m 夹河箭台敌堡（还原孟凡人 p.11！）
      const bWallH = wallH - 2.0;
      const bWalkY = BIANLIANG_SPEC.cityGroundY + bWallH;
      for (const side of [-1, 1]) {
        const px = side * (clearHalf + 7.2);
        const pz = localOutZ * (gateD * 0.5 + 13.0);
        addBatteredBrickBlock(g, [9.5, bWallH + 3.0, 26.0], [px, BIANLIANG_SPEC.cityGroundY + (bWallH - 3.0) * 0.5, pz], brickMat, { batterRatio: 0.88, uvTileMeters: 3.0 });
        addBox(g, [9.0, 0.34, 25.4], [px, bWalkY - 0.1, pz], songStonePave);
        solid(px,pz,9.5,26,botY,bWalkY+.181,'river-gate-flank');
        lookout(px,localOutZ*(gateD*.5+20.38),bWalkY,7.651,7.524);
      }
    }

    for(const pair of doorPairs)contacts.pair(pair);
    const effDaySide = daySideOpen ?? dayOpen;
    const effNightSide = nightSideOpen ?? nightOpen;
    const ctrl = {
      id: gateId || `gate_${gx}_${gz}`,
      gx,
      gz,
      alongX,
      clearHalf,
      gateD,
      isPalace,
      isWaterGate,
      barbicanStyle,
      inwardZSign,
      dayOpen,
      nightOpen,
      daySideOpen: effDaySide,
      nightSideOpen: effNightSide,
      currentOpen: dayOpen,
      currentSideOpen: effDaySide,
      doorPairs,
      waterGrille,
      archClearTop,
      contacts,
      applyOpen(mainRatio, sideRatio, hero) {
        const main=THREE.MathUtils.clamp(mainRatio,0,1);
        const side=THREE.MathUtils.clamp(sideRatio,0,1);
        const closedY=this.clearHalf>=22?4.4:.45;
        const level=THREE.MathUtils.lerp(closedY,this.archClearTop-.55,main);
        if(contacts.wouldSweep(hero,this.inwardZSign,main,side,level))return;
        this.currentOpen=main;
        this.currentSideOpen=side;
        if(this.waterGrille){
          this.waterGrille.position.y=level;
          contacts.raise(level);
        }else contacts.swing(this.inwardZSign,main,side);
      },
    };
    ctrl.applyOpen(dayOpen, effDaySide);
    gateControllers.push(ctrl);
  }

  function buildCornerBastionTower(kx, kz, wallH, halfSize, brickMat, roofMat, stories = 2, isPalace = false) {
    const g0 = BIANLIANG_SPEC.cityGroundY;
    const walkTopY = g0 + wallH;
    addBatteredBrickBlock(staticGroup, [halfSize * 2, wallH + 2.8, halfSize * 2], [kx, g0 + (wallH - 2.8) * 0.5, kz], brickMat, { batterRatio: 0.88, uvTileMeters: 3.0 });
    addBox(staticGroup, [halfSize * 1.92, 0.40, halfSize * 1.92], [kx, walkTopY - 0.1, kz], songStonePave);
    towerAt({x:kx,y:walkTopY,z:kz,yaw:0,width:halfSize*1.48,depth:halfSize*1.38,
      shape:isPalace?'palace-corner':'corner',tall:stories>1});
    colliders.push({
      type: 'box',
      min: [kx - halfSize * 1.04, g0 - 1.5, kz - halfSize * 1.04],
      max: [kx + halfSize * 1.04, walkTopY + .103, kz + halfSize * 1.04],
    });
  }

  const cityBrick = wallFacing();
  const cityBrickDark = wallFacing(false,true);

  // 辅助：自动根据门洞列表切分一整面城墙并建造所有墙段与马面敌楼（零缝隙、零重叠！）
  function buildWallFaceWithGates({ fixedCoord, startCoord, endCoord, alongX, outSign, wallH, baseThick, topThick, brickMat, darkBrickMat, roofMat, gates, withMamian = true }) {
    const sorted = [...gates].sort((a, b) => a.pos - b.pos);
    let cursor = startCoord;
    for (const gt of sorted) {
      const gapHalf = gt.totalW * 0.5;
      const segEnd = gt.pos - gapHalf;
      if (segEnd - cursor > 2.5) {
        buildCityWallSegment({
          x0: alongX ? cursor : fixedCoord,
          z0: alongX ? fixedCoord : cursor,
          x1: alongX ? segEnd : fixedCoord,
          z1: alongX ? fixedCoord : segEnd,
          wallH,
          baseThick,
          topThick,
          outSign,
          brickMat,
          darkBrickMat,
          roofMat,
          withMamian,
        });
      }
      cursor = Math.max(cursor, gt.pos + gapHalf);
    }
    if (endCoord - cursor > 2.5) {
      buildCityWallSegment({
        x0: alongX ? cursor : fixedCoord,
        z0: alongX ? fixedCoord : cursor,
        x1: alongX ? endCoord : fixedCoord,
        z1: alongX ? fixedCoord : endCoord,
        wallH,
        baseThick,
        topThick,
        outSign,
        brickMat,
        darkBrickMat,
        roofMat,
        withMamian,
      });
    }
    for (const gt of sorted) {
      buildCityGate({
        gx: alongX ? gt.pos : fixedCoord,
        gz: alongX ? fixedCoord : gt.pos,
        alongX,
        outSign,
        wallH: gt.wallH ?? wallH,
        brickMat,
        darkBrickMat,
        roofMat: gt.roofMat ?? roofMat,
        ...gt,
      });
    }
  }

  // --- (A) 2.80km × 3.04km 外城罗城 (X = ±1400, Z = ±1520, 高 18m, 完整 12 旱门 + 6 水门 + 两类真实瓮城 + 拐子城!) ---
  {
    const RX = BIANLIANG_SPEC.outerHalfX, RZ = BIANLIANG_SPEC.outerHalfZ, H = 18.0;
    // 南外城墙：戴楼门(-760半圆瓮城)、广利水门(-540)、南薰门(0长方直门两重)、普济水门(+540)、陈州门(+760半圆瓮城)
    buildWallFaceWithGates({
      fixedCoord: RZ, startCoord: -RX, endCoord: RX, alongX: true, outSign: 1,
      wallH: H, baseThick: 12.0, topThick: 9.2, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -760, gateId: 'dailou', totalW: 58, clearHalf: 11.0, gateD: 14.5, wallH: H + 1.0, barbicanStyle: 'semi', dayOpen: 1.0, nightOpen: 0.0 },
        { pos: -540, gateId: 'guangli-water', totalW: 52, clearHalf: 16.0, gateD: 15.0, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 0, gateId: 'nanxun', totalW: 96, clearHalf: 27.0, gateD: 16.5, wallH: H + 2.2, roofMat: songPalaceTile, tripleBay: true, barbicanStyle: 'rect', dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 540, gateId: 'puji-water', totalW: 52, clearHalf: 16.0, gateD: 15.0, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 760, gateId: 'chenzhou', totalW: 58, clearHalf: 11.0, gateD: 14.5, wallH: H + 1.0, barbicanStyle: 'semi', dayOpen: 1.0, nightOpen: 0.0 },
      ],
    });
    // 北外城墙：卫州门(-980闭)、新酸枣门(-180闭)、新封丘门(+460长方直门两重,半启)、陈桥门(+1060闭)
    buildWallFaceWithGates({
      fixedCoord: -RZ, startCoord: -RX, endCoord: RX, alongX: true, outSign: -1,
      wallH: H, baseThick: 12.0, topThick: 9.2, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -980, gateId: 'weizhou', totalW: 56, clearHalf: 10.5, gateD: 14.0, wallH: H + 0.8, barbicanStyle: 'semi', dayOpen: 0.0, nightOpen: 0.0 },
        { pos: -180, gateId: 'xinsuanzao', totalW: 56, clearHalf: 10.5, gateD: 14.0, wallH: H + 0.8, barbicanStyle: 'semi', dayOpen: 0.0, nightOpen: 0.0 },
        { pos: 460, gateId: 'xinfengqiu', totalW: 68, clearHalf: 12.5, gateD: 15.5, wallH: H + 1.5, roofMat: songPalaceTile, barbicanStyle: 'rect', dayOpen: 0.55, nightOpen: 0.0 },
        { pos: 1060, gateId: 'chenqiao', totalW: 56, clearHalf: 10.5, gateD: 14.0, wallH: H + 0.8, barbicanStyle: 'semi', dayOpen: 0.0, nightOpen: 0.0 },
      ],
    });
    // 西外城墙：永顺水门(-1340)、咸丰水门(-1020)、固子门(-700半启)、万胜门(+20)、汴河西水门(+210，严居金明池以北！)、新郑门(+520长方直门两重)
    buildWallFaceWithGates({
      fixedCoord: -RX, startCoord: -RZ, endCoord: RZ, alongX: false, outSign: -1,
      wallH: H, baseThick: 12.0, topThick: 9.2, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -1340, gateId: 'yongshun-water', totalW: 52, clearHalf: 17.5, gateD: 15.0, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: -1020, gateId: 'xianfeng-water', totalW: 52, clearHalf: 16.5, gateD: 15.0, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: -700, gateId: 'guzi', totalW: 56, clearHalf: 10.5, gateD: 14.0, wallH: H + 0.8, barbicanStyle: 'semi', dayOpen: 0.35, nightOpen: 0.0 },
        { pos: 20, gateId: 'wansheng', totalW: 60, clearHalf: 11.5, gateD: 14.5, wallH: H + 1.0, barbicanStyle: 'semi', dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 210, gateId: 'bianwest-outer-water', totalW: 74, clearHalf: 24.5, gateD: 15.5, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.25 },
        { pos: 520, gateId: 'xinzheng', totalW: 68, clearHalf: 12.5, gateD: 15.5, wallH: H + 1.6, roofMat: songPalaceTile, barbicanStyle: 'rect', dayOpen: 1.0, nightOpen: 0.0 },
      ],
    });
    // 东外城墙：善利水门(-840)、新曹门(+20)、新宋门(+412长方直门两重)、汴河东水门+拐子城(+940)
    buildWallFaceWithGates({
      fixedCoord: RX, startCoord: -RZ, endCoord: RZ, alongX: false, outSign: 1,
      wallH: H, baseThick: 12.0, topThick: 9.2, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -840, gateId: 'shanli-water', totalW: 52, clearHalf: 16.0, gateD: 15.0, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 20, gateId: 'xincao', totalW: 60, clearHalf: 11.5, gateD: 14.5, wallH: H + 1.0, barbicanStyle: 'semi', dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 412, gateId: 'xinsong', totalW: 68, clearHalf: 12.5, gateD: 15.5, wallH: H + 1.6, roofMat: songPalaceTile, barbicanStyle: 'rect', dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 940, gateId: 'bianeast-outer-water', totalW: 74, clearHalf: 24.5, gateD: 15.5, isWaterGate: true, roofMat: songEmeraldGlaze, barbicanStyle: 'guaizi', dayOpen: 1.0, nightOpen: 0.25 },
      ],
    });
    for (const kx of [-RX, RX]) for (const kz of [-RZ, RZ]) {
      buildCornerBastionTower(kx, kz, H + 1.4, 13.0, cityBrick, km.greyTile, 2, false);
    }
  }

  // --- (B) 1.64km × 1.48km 内城旧城 (X = ±820, Z = ±740, 高 15.0m, 完整 10 旱门 + 2 汴河角门子 + 2 宫苑水涵!) ---
  {
    const RX = BIANLIANG_SPEC.innerHalfX, RZ = BIANLIANG_SPEC.innerHalfZ, H = 15.0;
    // 南内城墙：新门(-440半启)、朱雀门(0中门夜闭侧门保夜市)、保康门(+460半启)
    buildWallFaceWithGates({
      fixedCoord: RZ, startCoord: -RX, endCoord: RX, alongX: true, outSign: 1,
      wallH: H, baseThick: 9.6, topThick: 7.4, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -440, gateId: 'xinmen', totalW: 54, clearHalf: 10.5, gateD: 13.0, wallH: H + 0.8, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 0, gateId: 'zhuque', totalW: 94, clearHalf: 27.0, gateD: 14.5, wallH: H + 1.8, roofMat: songPalaceTile, tripleBay: true, dayOpen: 1.0, nightOpen: 0.0, daySideOpen: 1.0, nightSideOpen: 1.0 },
        { pos: 460, gateId: 'baokang', totalW: 54, clearHalf: 10.5, gateD: 13.0, wallH: H + 0.8, dayOpen: 1.0, nightOpen: 0.0 },
      ],
    });
    // 北内城墙：天波门(-440半启)、延福水涵(-230)、景龙门(+120半启)、艮岳水涵(+265)、旧封丘门(+460马行街正门)
    buildWallFaceWithGates({
      fixedCoord: -RZ, startCoord: -RX, endCoord: RX, alongX: true, outSign: -1,
      wallH: H, baseThick: 9.6, topThick: 7.4, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -440, gateId: 'tianbo', totalW: 54, clearHalf: 10.5, gateD: 13.0, wallH: H + 0.8, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: -230, gateId: 'yanfu-water', totalW: 48, clearHalf: 15.5, gateD: 13.5, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 120, gateId: 'jinglong', totalW: 56, clearHalf: 10.5, gateD: 13.5, wallH: H + 1.0, roofMat: songPalaceTile, dayOpen: 0.35, nightOpen: 0.0 },
        { pos: 265, gateId: 'genyue-water', totalW: 48, clearHalf: 15.5, gateD: 13.5, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 460, gateId: 'jiufengqiu', totalW: 62, clearHalf: 11.5, gateD: 14.0, wallH: H + 1.2, roofMat: songPalaceTile, dayOpen: 1.0, nightOpen: 0.0 },
      ],
    });
    // 西内城墙：梁门(+185)、汴河西角门子(+350)、旧郑门(+520) + 西华门通道(-90)
    buildWallFaceWithGates({
      fixedCoord: -RX, startCoord: -RZ, endCoord: RZ, alongX: false, outSign: -1,
      wallH: H, baseThick: 9.6, topThick: 7.4, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -90, gateId: 'west-inner-hua', totalW: 52, clearHalf: 10.0, gateD: 12.8, wallH: H + 0.6, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 185, gateId: 'liangmen', totalW: 60, clearHalf: 11.5, gateD: 13.5, wallH: H + 1.2, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 350, gateId: 'bianwest-inner-water', totalW: 72, clearHalf: 24.0, gateD: 14.5, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.30 },
        { pos: 520, gateId: 'jiuzheng', totalW: 62, clearHalf: 11.5, gateD: 13.5, wallH: H + 1.2, roofMat: songPalaceTile, dayOpen: 1.0, nightOpen: 0.0 },
      ],
    });
    // 东内城墙：东华外通道(-90)、旧曹门(+185)、旧宋门(+412)、汴河东角门子(+580)
    buildWallFaceWithGates({
      fixedCoord: RX, startCoord: -RZ, endCoord: RZ, alongX: false, outSign: 1,
      wallH: H, baseThick: 9.6, topThick: 7.4, brickMat: cityBrick, darkBrickMat: cityBrickDark, roofMat: km.greyTile,
      gates: [
        { pos: -90, gateId: 'east-inner-hua', totalW: 52, clearHalf: 10.0, gateD: 12.8, wallH: H + 0.6, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 185, gateId: 'jiucao', totalW: 60, clearHalf: 11.5, gateD: 13.5, wallH: H + 1.2, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 412, gateId: 'jiusong', totalW: 62, clearHalf: 11.5, gateD: 13.5, wallH: H + 1.2, roofMat: songPalaceTile, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 580, gateId: 'bianeast-inner-water', totalW: 72, clearHalf: 24.0, gateD: 14.5, isWaterGate: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.30 },
      ],
    });
    for (const kx of [-RX, RX]) for (const kz of [-RZ, RZ]) {
      buildCornerBastionTower(kx, kz, H + 1.2, 11.2, cityBrick, km.greyTile, 2, false);
    }
  }

  // --- (C) 570m × 690m 北宋青砖宫城大内 (X∈[-340..+230], Z∈[-540..+150]) ---
  //     宣德门「列五门 + 曲尺斜廊 + 朵楼 + 子母双阙 + 阙亭」+ 左右掖门 + 东西华门 + 謻门 + 拱辰门（100% 平坦零山叠合！）
  {
    const px0 = BIANLIANG_SPEC.palaceMinX, px1 = BIANLIANG_SPEC.palaceMaxX;
    const pz0 = BIANLIANG_SPEC.palaceMinZ, pz1 = BIANLIANG_SPEC.palaceMaxZ;
    const H = 13.5;

    // 宫城南墙 (Z = +150)：右掖门(-150半启)、宣德门(0列五门!)、左掖门(+150半启)
    buildWallFaceWithGates({
      fixedCoord: pz1, startCoord: px0, endCoord: px1, alongX: true, outSign: 1,
      wallH: H, baseThick: 8.4, topThick: 6.2, brickMat: songPalaceWallBrick, darkBrickMat: songPalaceWallBrickDark, roofMat: songPalaceTile,
      withMamian: false,
      gates: [
        { pos: -150, gateId: 'youye', totalW: 40, clearHalf: 7.5, gateD: 11.5, wallH: H + 1.0, isPalace: true, dayOpen: 0.35, nightOpen: 0.0 },
        { pos: 0, gateId: 'xuande', totalW: 94, clearHalf: 27.0, gateD: 15.0, wallH: H + 2.4, stories: 2, isPalace: true, fiveBay: true, dayOpen: 1.0, nightOpen: 0.0, daySideOpen: 0.82, nightSideOpen: 0.0 },
        { pos: 150, gateId: 'zuoye', totalW: 40, clearHalf: 7.5, gateD: 11.5, wallH: H + 1.0, isPalace: true, dayOpen: 0.35, nightOpen: 0.0 },
      ],
    });
    buildImperialWings(ctx,ramparts,BIANLIANG_SPEC.cityGroundY+H+2.4,pz1);

    // 宫城北墙 (Z = -540)：西北后苑水涵(-215)、拱辰门(0，常闭重兵把守，100% 平坦通往延福宫，零山体叠合！)
    buildWallFaceWithGates({
      fixedCoord: pz0, startCoord: px0, endCoord: px1, alongX: true, outSign: -1,
      wallH: H, baseThick: 8.4, topThick: 6.2, brickMat: songPalaceWallBrick, darkBrickMat: songPalaceWallBrickDark, roofMat: songPalaceTile,
      withMamian: false,
      gates: [
        { pos: -215, gateId: 'palace-nw-water', totalW: 46, clearHalf: 15.5, gateD: 12.0, isWaterGate: true, isPalace: true, roofMat: songEmeraldGlaze, dayOpen: 1.0, nightOpen: 0.0 },
        { pos: 0, gateId: 'gongchen', totalW: 58, clearHalf: 10.5, gateD: 12.5, wallH: H + 1.4, isPalace: true, dayOpen: 0.0, nightOpen: 0.0 },
      ],
    });
    // 宫城西墙 (X = -340)：西华门 (-90半启)
    buildWallFaceWithGates({
      fixedCoord: px0, startCoord: pz0, endCoord: pz1, alongX: false, outSign: -1,
      wallH: H, baseThick: 8.4, topThick: 6.2, brickMat: songPalaceWallBrick, darkBrickMat: songPalaceWallBrickDark, roofMat: songPalaceTile,
      withMamian: false,
      gates: [
        { pos: -90, gateId: 'xihua', totalW: 54, clearHalf: 10.0, gateD: 12.5, wallH: H + 1.4, isPalace: true, dayOpen: 0.35, nightOpen: 0.0 },
      ],
    });
    // 宫城东墙 (X = +230)：謻门(-310常闭)、东华门(-90半启，正对樊楼宫市！)
    buildWallFaceWithGates({
      fixedCoord: px1, startCoord: pz0, endCoord: pz1, alongX: false, outSign: 1,
      wallH: H, baseThick: 8.4, topThick: 6.2, brickMat: songPalaceWallBrick, darkBrickMat: songPalaceWallBrickDark, roofMat: songPalaceTile,
      withMamian: false,
      gates: [
        { pos: -310, gateId: 'yimen', totalW: 42, clearHalf: 7.5, gateD: 11.5, wallH: H + 0.8, isPalace: true, dayOpen: 0.0, nightOpen: 0.0 },
        { pos: -90, gateId: 'donghua', totalW: 54, clearHalf: 10.0, gateD: 12.5, wallH: H + 1.4, isPalace: true, dayOpen: 0.35, nightOpen: 0.0 },
      ],
    });
    // 开创中国宫城角楼之先河的北宋宫城高耸四角楼！
    for (const kx of [px0, px1]) for (const kz of [pz0, pz1]) {
      buildCornerBastionTower(kx, kz, H + 1.2, 10.8, songPalaceWallBrick, songPalaceTile, 2, true);
    }
  }
  return { gateLayouts, ramparts, wallSegRecords, gatePiers, makePlaqueMat, buildCityGate };
}
