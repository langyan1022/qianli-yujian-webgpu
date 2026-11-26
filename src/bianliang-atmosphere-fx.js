import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getGlobalWindState, computeCookingSmokeFactor } from './wind-field.js';
import { createVolumetricSmokePlumeSprite } from './tsl/vfx-world-node.js';

// ============================================================================
// 《东京梦华录》×《清明上河图》汴梁活态氛围与水岸肌理组件
// 1. 东京夜市「260 盏汴河/金明池/青楼水巷/内金水河放河灯」（昼隐夜明、随波漂流！）
// 2. 市井酒楼炊烟与古刹青烟（随全局实时风向风速袅袅升腾！）
// 3. 1,400+ 水岸芦苇菖蒲带（覆盖护龙河绿堤、金明池、琼林苑、铁塔荷湾与大虹桥河岸！）
// 4. 《清明上河图》汴河东郊「纤夫拉纤队」（躬身拉纤 + 绷紧麻绳牵引漕船！）
// ============================================================================

function createRng(seedStart = 9601127) {
  let s = seedStart >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildReedTuftGeometry() {
  const parts = [];
  const bladeCount = 9;
  for (let i = 0; i < bladeCount; i++) {
    const ang = (i / bladeCount) * Math.PI * 2 + (i % 2) * 0.28;
    const h = 1.15 + (i % 3) * 0.36;
    const lean = 0.24 + (i % 4) * 0.11;
    const g = new THREE.BoxGeometry(0.075, h, 0.024);
    g.translate(0, h * 0.5, 0);
    g.rotateZ(lean);
    g.rotateY(ang);
    g.translate(Math.cos(ang) * 0.16, 0, Math.sin(ang) * 0.16);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

function buildCattailHeadGeometry() {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const ang = i * 2.1 + 0.4;
    const g = new THREE.CylinderGeometry(0.048, 0.048, 0.34, 5);
    g.translate(Math.cos(ang) * 0.24, 1.48 + (i % 2) * 0.18, Math.sin(ang) * 0.24);
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

function buildTowPullerGeometry() {
  const parts = [];
  // 躬身前倾纤夫（头戴斗笠、双腿前后弓步、肩披麻布纤绳）
  const torso = new THREE.CylinderGeometry(0.16, 0.19, 0.72, 6);
  torso.rotateX(0.46);
  torso.translate(0, 1.04, 0.18);
  parts.push(torso);
  const head = new THREE.SphereGeometry(0.14, 6, 5);
  head.translate(0, 1.44, 0.38);
  parts.push(head);
  const hat = new THREE.ConeGeometry(0.32, 0.15, 7);
  hat.translate(0, 1.56, 0.38);
  parts.push(hat);
  const legF = new THREE.CylinderGeometry(0.075, 0.065, 0.74, 5);
  legF.rotateX(-0.32);
  legF.translate(0.10, 0.36, 0.20);
  parts.push(legF);
  const legB = new THREE.CylinderGeometry(0.075, 0.065, 0.78, 5);
  legB.rotateX(0.38);
  legB.translate(-0.10, 0.36, -0.18);
  parts.push(legB);
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

export function createBianliangAtmosphereFX({ parent, groundAt, surfaceYAt = null, previewMode = false }) {
  const rng = createRng(9601127);
  const fxRoot = new THREE.Group();
  fxRoot.name = 'bianliang-atmosphere-fx';
  parent.add(fxRoot);

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  // =========================================================================
  // 1. 1,400+ 水岸芦苇菖蒲带（护龙河绿堤、金明池、琼林苑、铁塔荷湾、大虹桥汴河两岸！）
  // =========================================================================
  const reedPositions = [];
  const tryPushReed = (x, z, y, sc = 1.0) => {
    reedPositions.push({ x, y, z, yaw: rng() * Math.PI * 2, sc: sc * (0.82 + rng() * 0.56) });
  };

  // (a) 外城护龙河 46m 绿堤近水边（沿四面护城河内岸线成簇生长，避开正门大桥）
  for (const s of [-1, 1]) {
    for (let x = -1425; x <= 1425; x += 22) {
      if (Math.abs(x) < 52 || Math.abs(x + 760) < 38 || Math.abs(x - 760) < 38 || Math.abs(x - 460) < 36 || Math.abs(x + 540) < 36 || Math.abs(x - 540) < 36) continue;
      const z = s * (1560 - rng() * 5.0);
      if (groundAt.isWater(x, z, 0)) continue;
      tryPushReed(x + (rng() - 0.5) * 6, z, Math.max(0.25, groundAt(x, z) - 0.15), 1.15);
    }
    for (let z = -1540; z <= 1540; z += 24) {
      if (Math.abs(z - 520) < 42 || Math.abs(z - 412) < 42 || Math.abs(z - 20) < 36 || Math.abs(z + 700) < 38 || Math.abs(z - 210) < 44 || Math.abs(z - 940) < 44 || Math.abs(z + 1020) < 38 || Math.abs(z + 1340) < 38 || Math.abs(z + 840) < 38) continue;
      const x = s * (1440 - rng() * 5.0);
      if (groundAt.isWater(x, z, 0)) continue;
      tryPushReed(x, z + (rng() - 0.5) * 6, Math.max(0.25, groundAt(x, z) - 0.15), 1.15);
    }
  }
  // (b) 西郊有机曲岸金明池 & 琼林苑 & 铁塔荷湾环岸芦苇蒲草
  const lakeShoreRings = [
    { cx: -1710, cz: 385, rx: 158, rz: 102, count: 150, fn: groundAt.isInJinmingLake },
    { cx: -1690, cz: 700, rx: 132, rz: 112, count: 110, fn: groundAt.isInQionglinLake },
    { cx: 755, cz: -1040, rx: 72, rz: 76, count: 80, fn: groundAt.isInIronPagodaLake },
    { cx: 268, cz: -596, rx: 60, rz: 46, count: 55, fn: groundAt.isInGenyueLakes },
    { cx: -230, cz: -648, rx: 88, rz: 62, count: 65, fn: groundAt.isInYanfuLake },
  ];
  for (const lr of lakeShoreRings) {
    for (let i = 0; i < lr.count; i++) {
      const ang = (i / lr.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
      // 沿径向从湖心向外精准找到干湿交界岸线！
      let hitX = null, hitZ = null;
      for (let rFrac = 0.68; rFrac <= 1.48; rFrac += 0.04) {
        const tx = lr.cx + Math.cos(ang) * lr.rx * rFrac;
        const tz = lr.cz + Math.sin(ang) * lr.rz * rFrac;
        if (!lr.fn(tx, tz, 0) && !groundAt.isWater(tx, tz, 0)) {
          hitX = tx;
          hitZ = tz;
          break;
        }
      }
      if (hitX == null) continue;
      // 避开金明池仙桥东接入口与点将台
      if (lr.cx === -1710 && hitX > -1590 && Math.abs(hitZ - 385) < 22) continue;
      tryPushReed(hitX, hitZ, Math.max(0.4, groundAt(hitX, hitZ) - 0.12), 1.12);
    }
  }
  // (c) 东郊大虹桥与城外汴河两岸水边芦苇丛
  for (let x = 1525; x <= 2120; x += 18) {
    if (Math.abs(x - 1660) < 28) continue;
    const cz = groundAt.bianRiverCenterZ(x);
    const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(x) : 24;
    for (const side of [-1, 1]) {
      const z = cz + side * (hw + 4.8 + rng() * 3.5);
      if (!groundAt.isWater(x, z, 0)) tryPushReed(x, z, Math.max(0.5, groundAt(x, z) - 0.1), 1.08);
    }
  }

  const reedCount = previewMode ? Math.min(320, reedPositions.length) : reedPositions.length;
  const reedGeo = buildReedTuftGeometry();
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x4f7844, roughness: 0.88, metalness: 0.02 });
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, Math.max(1, reedCount));
  reedInst.name = 'bianliang-waterfront-reeds';
  reedInst.castShadow = false;
  reedInst.receiveShadow = true;

  const cattailGeo = buildCattailHeadGeometry();
  const cattailMat = new THREE.MeshStandardMaterial({ color: 0x62402b, roughness: 0.90 });
  const cattailCount = Math.max(1, Math.floor(reedCount * 0.45));
  const cattailInst = new THREE.InstancedMesh(cattailGeo, cattailMat, cattailCount);
  cattailInst.name = 'bianliang-waterfront-cattails';
  cattailInst.castShadow = false;

  const reedPalette = [0x4c7442, 0x5c844a, 0x3f673c, 0x6b8c4e, 0x567b48];
  let ctIdx = 0;
  for (let i = 0; i < reedCount; i++) {
    const rp = reedPositions[i];
    dummy.position.set(rp.x, rp.y, rp.z);
    dummy.rotation.set(0, rp.yaw, 0);
    dummy.scale.setScalar(rp.sc);
    dummy.updateMatrix();
    reedInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(reedPalette[i % reedPalette.length]);
    reedInst.setColorAt(i, tmpColor);
    if (i % 2 === 0 && ctIdx < cattailCount) {
      cattailInst.setMatrixAt(ctIdx++, dummy.matrix);
    }
  }
  reedInst.instanceMatrix.needsUpdate = true;
  if (reedInst.instanceColor) reedInst.instanceColor.needsUpdate = true;
  reedInst.computeBoundingSphere();
  cattailInst.count = ctIdx;
  cattailInst.instanceMatrix.needsUpdate = true;
  cattailInst.computeBoundingSphere();
  fxRoot.add(reedInst, cattailInst);

  // =========================================================================
  // 2. 东京夜市「260 盏莲花河灯」（白昼隐藏、入夜于汴河/金明池/青楼水巷/铁塔荷湾/内金水河璀璨飘流！）
  // =========================================================================
  const lanternItems = [];
  // 汴河段 (x ∈ [-1300..+1850])
  for (let i = 0; i < 110; i++) {
    const x = -1260 + (i / 110) * 3100 + (rng() - 0.5) * 18;
    lanternItems.push({ kind: 'bian', x, laneOff: (rng() - 0.5) * 32, speed: 0.75 + rng() * 0.55, phase: rng() * Math.PI * 2, y: 0.08 });
  }
  // 东城青楼水巷小河 (x = +530, z ∈ [-50..+495])
  for (let i = 0; i < 42; i++) {
    const z = -42 + (i / 42) * 525;
    lanternItems.push({ kind: 'creekZ', x: 530 + (rng() - 0.5) * 6.8, z, minZ: -50, maxZ: 495, speed: 0.45 + rng() * 0.35, phase: rng() * Math.PI * 2, y: 2.98 });
  }
  // 皇城前廷内金水河 (z = +112, x ∈ [-205..+175])
  for (let i = 0; i < 24; i++) {
    const x = -198 + (i / 24) * 366;
    lanternItems.push({ kind: 'creekX', x, z: 112 + (rng() - 0.5) * 4.4, minX: -202, maxX: 176, speed: 0.38 + rng() * 0.25, phase: rng() * Math.PI * 2, y: 3.72 });
  }
  // 金明池 / 铁塔荷湾 / 后苑瑶池 / 大宋教坊司莲池环漂河灯
  const orbitPools = [
    { cx: -1710, cz: 385, rx: 94, rz: 58, n: 44, y: 0.08 },
    { cx: 755, cz: -1040, rx: 42, rz: 44, n: 22, y: 0.08 },
    { cx: -165, cz: -468, rx: 64, rz: 22, n: 18, y: 0.08 },
    { cx: 335, cz: -4, rx: 11.4, rz: 10.2, n: 10, y: 3.00 },
  ];
  for (const op of orbitPools) {
    for (let i = 0; i < op.n; i++) {
      const rScale = op.rx < 20 ? (0.90 + rng() * 0.14) : (0.58 + rng() * 0.42);
      lanternItems.push({
        kind: 'orbit',
        cx: op.cx,
        cz: op.cz,
        rx: op.rx * rScale,
        rz: op.rz * rScale,
        angle: (i / op.n) * Math.PI * 2 + rng() * 0.3,
        angSpeed: (0.018 + rng() * 0.015) * (i % 2 === 0 ? 1 : -1),
        phase: rng() * Math.PI * 2,
        y: op.y,
      });
    }
  }

  const lanternCount = previewMode ? 20 : lanternItems.length;
  const lotusBaseGeo = new THREE.CylinderGeometry(0.46, 0.30, 0.14, 7);
  const lotusBaseMat = new THREE.MeshStandardMaterial({ color: 0xd94848, emissive: 0xd93828, emissiveIntensity: 0.65, roughness: 0.45 });
  const lotusFlameGeo = new THREE.OctahedronGeometry(0.24, 0);
  const lotusFlameMat = new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffa634, emissiveIntensity: 3.2, roughness: 0.25 });

  const riverLanternBaseInst = new THREE.InstancedMesh(lotusBaseGeo, lotusBaseMat, lanternCount);
  const riverLanternFlameInst = new THREE.InstancedMesh(lotusFlameGeo, lotusFlameMat, lanternCount);
  riverLanternBaseInst.name = 'bianliang-night-river-lanterns-base';
  riverLanternFlameInst.name = 'bianliang-night-river-lanterns-flame';
  riverLanternBaseInst.frustumCulled = false;
  riverLanternFlameInst.frustumCulled = false;
  riverLanternBaseInst.visible = false;
  riverLanternFlameInst.visible = false;
  fxRoot.add(riverLanternBaseInst, riverLanternFlameInst);

  // =========================================================================
  // 3. 市井酒楼炊烟与古刹青烟（WebGPU 原生 FBM 体积羽化烟缕，精准锚定真实屋脊与香炉，绝无硬边圆圈！）
  // =========================================================================
  const smokeSources = [
    { x: 342, y: 19.8, z: -172, kind: 'tavern', tint: 0xd6d1c6, height: 22, baseSize: 1.25, maxSize: 4.6, alpha: 0.54 }, // 樊楼后厨屋脊
    { x: 323.8, y: 5.5, z: -22.6, kind: 'incense', tint: 0xc2d4d5, height: 15, baseSize: 0.72, maxSize: 2.7, alpha: 0.46 },  // 大宋教坊司梨园正殿西铜鼎檀香青烟
    { x: 346.2, y: 5.5, z: -22.6, kind: 'incense', tint: 0xc2d4d5, height: 15, baseSize: 0.72, maxSize: 2.7, alpha: 0.46 },  // 大宋教坊司梨园正殿东铜鼎檀香青烟
    { x: 422, y: 16.5, z: 118, kind: 'tavern', tint: 0xd5d0c6, height: 19, baseSize: 1.15, maxSize: 4.1, alpha: 0.50 },  // 潘楼酒肆屋脊
    { x: 265, y: 5.4, z: 326, kind: 'incense', tint: 0xbdcecf, height: 18, baseSize: 0.90, maxSize: 3.4, alpha: 0.52 },  // 大相国寺殿前大铜香炉青烟
    { x: 620, y: 5.8, z: -1008, kind: 'incense', tint: 0xbdcecf, height: 17, baseSize: 0.90, maxSize: 3.3, alpha: 0.50 },// 开宝寺铁塔院香炉青烟
    { x: 1612, y: 12.2, z: 1004, kind: 'tavern', tint: 0xd8d1c4, height: 19, baseSize: 1.12, maxSize: 4.0, alpha: 0.52 },// 东郊大虹桥十千脚店炊烟
    { x: 588, y: 12.2, z: 295, kind: 'tavern', tint: 0xd6d0c4, height: 19, baseSize: 1.15, maxSize: 4.1, alpha: 0.50 },  // 桑家瓦子食肆
    { x: -56, y: 9.2, z: 540, kind: 'tavern', tint: 0xd8d1c4, height: 17, baseSize: 1.05, maxSize: 3.6, alpha: 0.50 },   // 州桥西岸临街食肆屋檐
    { x: 56, y: 9.2, z: 575, kind: 'tavern', tint: 0xd8d1c4, height: 17, baseSize: 1.05, maxSize: 3.6, alpha: 0.50 },    // 州桥东岸夜市酒肆屋檐
    { x: 584, y: 12.6, z: 102, kind: 'tavern', tint: 0xd6cfc4, height: 18, baseSize: 1.08, maxSize: 3.8, alpha: 0.48 },  // 翠红楼后厨
    { x: -512, y: 9.8, z: 202, kind: 'dye', tint: 0xc8d3d2, height: 21, baseSize: 1.25, maxSize: 4.4, alpha: 0.54 },     // 西市大染坊蒸汽炊烟
    { x: 860, y: 7.4, z: 1320, kind: 'hearth', tint: 0xd3cbb9, height: 16, baseSize: 0.96, maxSize: 3.4, alpha: 0.48 },  // 东南贫民茅舍灶烟
    { x: -1020, y: 7.4, z: 1260, kind: 'hearth', tint: 0xd3cbb9, height: 16, baseSize: 0.96, maxSize: 3.4, alpha: 0.48 },// 西南农舍灶烟
  ];
  const puffsPerSource = previewMode ? 6 : 22;
  const smokePuffs = [];
  for (let sIdx = 0; sIdx < smokeSources.length; sIdx++) {
    const src = smokeSources[sIdx];
    for (let k = 0; k < puffsPerSource; k++) {
      smokePuffs.push({
        sx: src.x + (rng() - 0.5) * 0.65,
        sy: src.y,
        sz: src.z + (rng() - 0.5) * 0.65,
        kind: src.kind || 'hearth',
        phase: (k / puffsPerSource) + rng() * (0.45 / puffsPerSource),
        speed: 0.068 + rng() * 0.018,
        driftSeed: rng() * Math.PI * 2,
        seed: rng(),
        maxH: src.height + rng() * 5.0,
        baseSize: src.baseSize,
        maxSize: src.maxSize,
        baseAlpha: src.alpha,
        tint: src.tint,
      });
    }
  }
  const smokeBuilt = createVolumetricSmokePlumeSprite(smokePuffs.length, {
    name: 'bianliang-hearth-and-incense-smoke',
  });
  const smokeSprite = smokeBuilt.sprite;
  const smokeAttrs = smokeBuilt.attributes;
  const smokeUniforms = smokeBuilt.material.uniforms;
  for (let i = 0; i < smokePuffs.length; i++) {
    tmpColor.setHex(smokePuffs[i].tint);
    smokeAttrs.aSeed.setX(i, smokePuffs[i].seed);
    smokeAttrs.aColor.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
  }
  smokeAttrs.aSeed.needsUpdate = true;
  smokeAttrs.aColor.needsUpdate = true;
  fxRoot.add(smokeSprite);

  // =========================================================================
  // 4. 《清明上河图》汴河东郊「纤夫拉纤队」（16 名躬身纤夫 + 绷紧长纤绳，再现名画经典动态！）
  // =========================================================================
  const towGroups = [
    { startX: 1558, count: 6, side: -1, dir: -1 }, // 东郊大虹桥西侧北岸纤夫队
    { startX: 1712, count: 6, side: 1, dir: -1 },  // 东郊大虹桥东侧南岸纤夫队
    { startX: 1185, count: 4, side: -1, dir: -1 }, // 汴河城内东段北岸纤夫队
  ];
  const pullerSpecs = [];
  const ropeGroup = new THREE.Group();
  ropeGroup.name = 'bianliang-tow-ropes';
  fxRoot.add(ropeGroup);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xa48e64, roughness: 0.92 });

  for (const tg of towGroups) {
    const pts = [];
    for (let k = 0; k < tg.count; k++) {
      const px = tg.startX + k * 4.2;
      const cz = groundAt.bianRiverCenterZ(px);
      const hw = groundAt.bianRiverHalfWAt ? groundAt.bianRiverHalfWAt(px) : 24;
      const pz = cz + tg.side * (hw + 4.4);
      const py = surfaceYAt ? surfaceYAt(px, pz) : Math.max(2.6, groundAt(px, pz));
      const slope = (groundAt.bianRiverCenterZ(px + 2) - cz) * 0.5;
      const yaw = (tg.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) - Math.atan(slope);
      pullerSpecs.push({ x: px, y: py, z: pz, yaw, phase: k * 0.65 });
      pts.push(new THREE.Vector3(px, py + 1.02, pz));
    }
    // 将队尾纤绳斜牵至河道内漕船桅杆方向
    const tailX = tg.startX + tg.count * 4.2 + 12;
    const tailZ = groundAt.bianRiverCenterZ(tailX) + tg.side * 8.5;
    pts.push(new THREE.Vector3(tailX, 3.1, tailZ));
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const diff = b.clone().sub(a);
      const len = diff.length();
      if (len < 0.2) continue;
      const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 4), ropeMat);
      rMesh.position.copy(a).add(b).multiplyScalar(0.5);
      rMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
      rMesh.castShadow = false;
      ropeGroup.add(rMesh);
    }
  }
  const pullerGeo = buildTowPullerGeometry();
  const pullerMat = new THREE.MeshStandardMaterial({ color: 0x7b6954, roughness: 0.88 });
  const pullerInst = new THREE.InstancedMesh(pullerGeo, pullerMat, Math.max(1, pullerSpecs.length));
  pullerInst.name = 'bianliang-bian-river-tow-pullers';
  pullerInst.castShadow = false;
  for (let i = 0; i < pullerSpecs.length; i++) {
    const ps = pullerSpecs[i];
    dummy.position.set(ps.x, ps.y, ps.z);
    dummy.rotation.set(0, ps.yaw, 0);
    dummy.scale.setScalar(1.06);
    dummy.updateMatrix();
    pullerInst.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(i % 2 === 0 ? 0x9b8668 : 0x6f7e86);
    pullerInst.setColorAt(i, tmpColor);
  }
  pullerInst.instanceMatrix.needsUpdate = true;
  if (pullerInst.instanceColor) pullerInst.instanceColor.needsUpdate = true;
  pullerInst.computeBoundingSphere();
  fxRoot.add(pullerInst);

  const update = (dt, time, nightFactor = 0, hour = null, rain = null) => {
    const nf = THREE.MathUtils.clamp(nightFactor, 0, 1);
    const wind = getGlobalWindState();
    const rainVal = Number.isFinite(rain) ? rain : (wind.rain ?? 0);
    const effHour = Number.isFinite(hour) ? hour : (nf > 0.55 ? 20.2 : 12.0);

    // 1) 入夜璀璨放河灯（白昼彻底隐藏，零 GPU 开销！）
    const showLanterns = nf > 0.22;
    riverLanternBaseInst.visible = showLanterns;
    riverLanternFlameInst.visible = showLanterns;
    if (showLanterns) {
      const glowScale = THREE.MathUtils.smoothstep(nf, 0.22, 0.72);
      lotusFlameMat.emissiveIntensity = 1.6 + glowScale * 3.0 + Math.sin(time * 4.2) * 0.25;
      for (let i = 0; i < lanternCount; i++) {
        const lt = lanternItems[i];
        let x = 0, z = 0;
        if (lt.kind === 'bian') {
          lt.x += lt.speed * dt;
          if (lt.x > 1860) lt.x = -1260;
          x = lt.x;
          z = groundAt.bianRiverCenterZ(x) + lt.laneOff;
        } else if (lt.kind === 'creekZ') {
          lt.z += lt.speed * dt;
          if (lt.z > lt.maxZ) lt.z = lt.minZ;
          x = lt.x;
          z = lt.z;
        } else if (lt.kind === 'creekX') {
          lt.x += lt.speed * dt;
          if (lt.x > lt.maxX) lt.x = lt.minX;
          x = lt.x;
          z = lt.z;
        } else {
          lt.angle += lt.angSpeed * dt;
          x = lt.cx + Math.cos(lt.angle) * lt.rx;
          z = lt.cz + Math.sin(lt.angle) * lt.rz;
        }
        const bob = Math.sin(time * 2.1 + lt.phase) * 0.04;
        const sc = Math.max(0.06, glowScale) * (0.95 + Math.sin(time * 3.6 + lt.phase) * 0.08);
        dummy.position.set(x, lt.y + bob, z);
        dummy.rotation.set(0, time * 0.4 + lt.phase, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        riverLanternBaseInst.setMatrixAt(i, dummy.matrix);
        dummy.position.y = lt.y + bob + 0.24 * sc;
        dummy.scale.setScalar(Math.max(0.05, sc * 0.92));
        dummy.updateMatrix();
        riverLanternFlameInst.setMatrixAt(i, dummy.matrix);
      }
      riverLanternBaseInst.instanceMatrix.needsUpdate = true;
      riverLanternFlameInst.instanceMatrix.needsUpdate = true;
    }

    // 2) 市井酒楼炊烟与古刹青烟（按早/午/晚三餐做饭、夜市与香火真实时段启停，随风向风速袅袅升腾！）
    const kindFactor = {
      hearth: computeCookingSmokeFactor(effHour, { kind: 'hearth', rain: rainVal }),
      tavern: computeCookingSmokeFactor(effHour, { kind: 'tavern', rain: rainVal }),
      incense: computeCookingSmokeFactor(effHour, { kind: 'incense', rain: rainVal }),
      dye: computeCookingSmokeFactor(effHour, { kind: 'dye', rain: rainVal }),
    };
    const maxSmokeFactor = Math.max(kindFactor.hearth, kindFactor.tavern, kindFactor.incense, kindFactor.dye);
    smokeSprite.visible = maxSmokeFactor > 0.01;
    smokeSprite.userData.kindFactor = kindFactor;
    const activeByKind = { hearth: 0, tavern: 0, incense: 0, dye: 0 };
    if (smokeSprite.visible) {
      const windPush = 3.2 + wind.strength * 16.5;
      smokeUniforms.uTime.value = time;
      smokeUniforms.uNight.value = nf;
      const nightAlphaMul = THREE.MathUtils.lerp(1.0, 0.72, nf);
      for (let i = 0; i < smokePuffs.length; i++) {
        const sp = smokePuffs[i];
        const kMul = kindFactor[sp.kind] ?? kindFactor.hearth;
        if (kMul <= 0.01) {
          smokeAttrs.aOpacity.setX(i, 0);
          continue;
        }
        const frac = (sp.phase + time * sp.speed) % 1.0;
        const rise = Math.pow(frac, 0.88) * sp.maxH;
        const curl = (0.32 + frac * 1.35);
        const swayX = Math.sin(time * 0.95 + sp.driftSeed + frac * 4.8) * curl;
        const swayZ = Math.cos(time * 0.82 + sp.driftSeed * 1.3 + frac * 4.2) * curl;
        const bend = frac * frac * windPush;
        const px = sp.sx + wind.dirX * bend + swayX;
        const pz = sp.sz + wind.dirZ * bend + swayZ;
        const py = sp.sy + rise;

        // 底部柔和出烟 -> 中段绵延袅娜 -> 顶部自然稀薄消散
        const birth = THREE.MathUtils.smoothstep(frac, 0.0, 0.16);
        const dissolve = 1.0 - THREE.MathUtils.smoothstep(frac, 0.42, 1.0);
        const alpha = sp.baseAlpha * birth * dissolve * dissolve * nightAlphaMul * kMul;
        const size = THREE.MathUtils.lerp(sp.baseSize, sp.maxSize, Math.pow(frac, 0.75));

        smokeAttrs.position.setXYZ(i, px, py, pz);
        smokeAttrs.aOpacity.setX(i, alpha);
        smokeAttrs.aSize.setX(i, size);
        if (alpha > 0.005) activeByKind[sp.kind] = (activeByKind[sp.kind] || 0) + 1;
      }
      smokeAttrs.position.needsUpdate = true;
      smokeAttrs.aOpacity.needsUpdate = true;
      smokeAttrs.aSize.needsUpdate = true;
    }
    smokeSprite.userData.activeByKind = activeByKind;

    // 3) 纤夫微节奏发力摇摆（极低开销，仅 16 实例！）
    for (let i = 0; i < pullerSpecs.length; i++) {
      const ps = pullerSpecs[i];
      const heave = Math.sin(time * 2.8 + ps.phase) * 0.07;
      dummy.position.set(ps.x, ps.y + Math.abs(heave) * 0.3, ps.z);
      dummy.rotation.set(heave, ps.yaw, 0);
      dummy.scale.setScalar(1.06);
      dummy.updateMatrix();
      pullerInst.setMatrixAt(i, dummy.matrix);
    }
    pullerInst.instanceMatrix.needsUpdate = true;
  };

  update(0.016, 0, 0);

  return {
    root: fxRoot,
    update,
    pullerSpecs,
    stats: {
      reeds: reedCount,
      riverLanterns: lanternCount,
      smokePuffs: smokePuffs.length,
      towPullers: pullerSpecs.length,
    },
  };
}
