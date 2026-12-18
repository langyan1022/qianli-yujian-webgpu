import * as THREE from 'three/webgpu';
import { worldToScrollX } from './scroll-world.js';
import { getSongArchKitMaterials, registerWalkablePlatform } from './song-architecture-kit.js';
import { buildSongGentryManor, buildRuralLandlordEstate } from './song-city-landmarks.js';
import { getWonderMaterials } from './wuxia/wuxia-shared-kit.js';
import {
  MILITARY_CAMP_SPECS,
  buildSongMilitaryCamp,
  buildWorldWeepingWillows,
} from './wuxia/wuxia-military-camps.js';
import { buildPeachBlossomIsland } from './wuxia/wuxia-peach-island.js';
import { buildYanziwuCanheManor, buildMistyAncientForest } from './wuxia/wuxia-yanziwu-forest.js';
import { buildBailuAcademy, buildHaimenBeaconAndFishingCove } from './wuxia/wuxia-bailu-haimen.js';

export { MILITARY_CAMP_SPECS };


export function createSongWuxiaWondersAndCamps({
  root: worldRoot,
  peachCover,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders = {},
}) {
  const wm = getWonderMaterials();
  const km = getSongArchKitMaterials();

  const staticGroup = new THREE.Group();
  staticGroup.name = 'wuxia-wonders-and-camps-static';
  worldRoot.add(staticGroup);

  const dynamicGroup = new THREE.Group();
  dynamicGroup.name = 'wuxia-wonders-and-camps-dynamic';
  worldRoot.add(dynamicGroup);

  const walkZones = [];
  function walkSurfaceYAt(wx, wz, feet = Infinity) {
    let best = groundAt(wx, wz);
    for (let i = 0; i < walkZones.length; i++) {
      const z = walkZones[i];
      if (wx >= z.minX && wx <= z.maxX && wz >= z.minZ && wz <= z.maxZ) {
        if (z.y > best && z.y <= feet + .56) best = z.y;
      }
    }
    return best;
  }

  // 1) 三座大城郊外北宋禁厢军营与演武校场（116m × 100m）
  const camps = MILITARY_CAMP_SPECS.map(spec =>
    buildSongMilitaryCamp({
      staticGroup,
      dynamicGroup,
      spec,
      mats,
      groundAt,
      colliders,
      builders,
      walkZones,
      wm,
      km,
    }),
  );

  // 2) 桃花岛的山路、阵门与林地共用地形上的一张覆盖图。
  const peachBlossom = buildPeachBlossomIsland({
    cover: peachCover,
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
  });

  // 3) 姑苏「燕子坞 · 参合庄 + 听香水榭 + 还施水阁」
  const yanziwu = buildYanziwuCanheManor({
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
  });

  // 4) 幽深古木密林 · 「苍云迷踪密林」
  const mistyForest = buildMistyAncientForest({
    staticGroup,
    dynamicGroup,
    mats,
    groundAt,
    colliders,
    builders,
    wm,
    km,
  });

  // 5) 北宋山林讲学圣地 · 「白鹿松风书院」
  const bailuAcademy = buildBailuAcademy({
    staticGroup,
    dynamicGroup,
    mats,
    groundAt,
    colliders,
    builders,
    walkZones,
    wm,
    km,
  });

  // 6) 海丝航标奇观 · 「望海航标石塔与晒网渔澳」
  const haimenBeacon = buildHaimenBeaconAndFishingCove({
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
  });

  // 为所有高台、栈道、廊桥与竹庄庭院的 walkZones 注入物理顶面碰撞板，防止主角踏上高台时穿过台板陷入下方斜坡！
  for (const wz of walkZones) {
    colliders?.push({
      type: 'box',
      min: [wz.minX, wz.y - 1.5, wz.minZ],
      max: [wz.maxX, wz.y, wz.maxZ],
    });
  }

  // 7) 乡野村畔增设「乡绅耕读大户庄院」与「田园地主三进望楼庄园」（先于农田图层注册碰撞包络，零菜地茶园叠压！）
  const ruralManors = [];
  for (const candidates of [
    [[-335, 1018, 0, 9101], [-365, 995, 0, 9101], [-290, 1045, 0, 9101]],
    [[3968, 862, 0, 9202], [3940, 885, 0, 9202], [4012, 835, 0, 9202]],
  ]) {
    for (const [mx, mz, myaw, mseed] of candidates) {
      const m = buildSongGentryManor({
        parent: staticGroup,
        x: mx,
        z: mz,
        yaw: myaw,
        scale: 0.78,
        style: 'townSquire',
        mats,
        groundAt,
        colliders,
        builders,
        seed: mseed,
      });
      if (m) {
        ruralManors.push(m);
        break;
      }
    }
  }
  for (const [eIdx, [anchorX, anchorZ, eseed]] of [
    [2940, 1090, 9301],
    [-3880, 1065, 9402],
    [760, 1085, 9503],
    [-1520, 1055, 9604],
    [1940, 1080, 9705],
    [5240, 1065, 9806],
    [-540, 1090, 9907],
    [3360, 980, 9918],
    [-2360, 1075, 9929],
  ].entries()) {
    let placedEstate = false;
    for (const dzOff of [0, 55, -55, 110, -110]) {
      if (placedEstate) break;
      for (const dxOff of [0, 65, -65, 130, -130]) {
        const est = buildRuralLandlordEstate({
          parent: staticGroup,
          figureParent: dynamicGroup,
          x: anchorX + dxOff,
          z: anchorZ + dzOff,
          yaw: 0,
          scale: 0.84,
          titleVariant: eIdx,
          mats,
          groundAt,
          colliders,
          seed: eseed,
        });
        if (est) {
          ruralManors.push(est);
          placedEstate = true;
          break;
        }
      }
    }
  }

  // 8) 全卷水岸「江南拂水垂柳」批量植栽（锦溪烟雨翠湖与水巷、清溪翠微内湖、姑苏燕子坞、白鹿书院泮池）
  const weepingWillows = buildWorldWeepingWillows({
    dynamicGroup,
    groundAt,
    wm,
  });

  // 将书院/军营/奇观全部台基步坪统一注册到全卷可行走建筑表面注册表
  for (let i = 0; i < walkZones.length; i++) {
    const wz = walkZones[i];
    if (!wz || !(wz.maxX > wz.minX) || !(wz.maxZ > wz.minZ)) continue;
    registerWalkablePlatform(worldRoot, {
      x: (wz.minX + wz.maxX) * 0.5,
      z: (wz.minZ + wz.maxZ) * 0.5,
      width: wz.maxX - wz.minX,
      depth: wz.maxZ - wz.minZ,
      topY: wz.y,
    });
  }
  builders.consolidate?.(staticGroup);

  const placedSites = [
    ...MILITARY_CAMP_SPECS.map(s => ({
      kind: 'militaryCamp',
      name: s.name,
      scrollX: Math.round(worldToScrollX(s.cx)),
      x: s.cx,
      z: s.cz,
    })),
    { kind: 'wuxiaWonder', name: '东邪桃花岛', scrollX: Math.round(worldToScrollX(10420)), x: 10420, z: 180 },
    { kind: 'wuxiaWonder', name: '燕子坞·参合庄', scrollX: Math.round(worldToScrollX(3640)), x: 3640, z: 1085 },
    { kind: 'wuxiaWonder', name: '苍云迷踪密林', scrollX: Math.round(worldToScrollX(-620)), x: -620, z: 1210 },
    { kind: 'academy', name: '白鹿松风书院', scrollX: Math.round(worldToScrollX(1320)), x: 1320, z: 952 },
    { kind: 'lighthouse', name: '望海航标石塔', scrollX: Math.round(worldToScrollX(7932)), x: 7932, z: 844 },
  ];

  // 预计算 dynamicGroup 非实例化动态子项的世界中心坐标，千米外自动隐藏以节省 ~2000+ 远距 Draw Calls
  dynamicGroup.updateWorldMatrix(true, true);
  const cullableDynNodes = [];
  const tmpDynBox = new THREE.Box3();
  const tmpDynCenter = new THREE.Vector3();
  for (const child of dynamicGroup.children) {
    if (!child || child.isInstancedMesh) continue;
    tmpDynBox.setFromObject(child);
    if (tmpDynBox.isEmpty()) continue;
    tmpDynBox.getCenter(tmpDynCenter);
    const radius = tmpDynBox.getSize(new THREE.Vector3()).length() * 0.5;
    // 大型建筑/山岛奇观放宽至 1200m，小件营兵/人物 900m
    const cullDist = Math.max(900, Math.min(1450, 900 + radius * 1.4));
    cullableDynNodes.push({ obj: child, cx: tmpDynCenter.x, cz: tmpDynCenter.z, maxDistSq: cullDist * cullDist });
  }

  const unplaced = [];
  function checkPlacement(node) {
    const p = node.position;
    if (!Number.isFinite(p.x + p.y + p.z)) {
      node.visible = false;
      unplaced.push(node);
    }
  }

  let elapsed = 0;
  let warmedOnce = false;
  function update(dt, time, viewerPos = null) {
    if (dt > 0) {
      for (const node of unplaced) node.visible = true;
      unplaced.length = 0;
    }
    const vx = viewerPos?.x ?? (Array.isArray(viewerPos) ? viewerPos[0] : null);
    const vz = viewerPos?.z ?? (Array.isArray(viewerPos) ? viewerPos[2] : null);
    if (Number.isFinite(vx) && Number.isFinite(vz)) {
      for (let i = 0; i < cullableDynNodes.length; i++) {
        const item = cullableDynNodes[i];
        const dx = item.cx - vx;
        const dz = item.cz - vz;
        item.obj.visible = dx * dx + dz * dz <= item.maxDistSq;
      }
    }
    if (!(dt > 0)) return;
    elapsed = Number.isFinite(time) ? time : (elapsed + dt);
    const hasViewer = warmedOnce && Number.isFinite(vx) && Number.isFinite(vz);
    const nearSite = (sx, sz, maxDist = 1150) => !hasViewer || Math.hypot(vx - sx, vz - sz) <= maxDist;
    for (const c of camps) {
      if (nearSite(c.cx, c.cz, 1150)) c.update(dt, elapsed, vx, vz);
    }
    if (nearSite(10420, 180, 1450)) peachBlossom.update(dt, elapsed, viewerPos);
    if (nearSite(3640, 1085, 1150)) yanziwu.update(dt, elapsed);
    if (nearSite(-620, 1210, 1150)) mistyForest.update(dt, elapsed);
    if (nearSite(1320, 952, 1150)) bailuAcademy.update(dt, elapsed);
    if (nearSite(7932, 844, 1200)) haimenBeacon.update(dt, elapsed);
    // Hide unplaced descendants for this simulation step, before the colour,
    // depth or reflection pass can see a non-finite transform.
    dynamicGroup.traverseVisible(checkPlacement);
    warmedOnce = true;
  }

  return {
    staticGroup,
    dynamicGroup,
    walkSurfaceYAt,
    camps,
    peachBlossom,
    yanziwu,
    mistyForest,
    bailuAcademy,
    haimenBeacon,
    weepingWillows,
    ruralManors,
    placedSites,
    dynamicExclusions: [dynamicGroup],
    update,
  };
}

