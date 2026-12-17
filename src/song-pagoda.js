import * as THREE from 'three/webgpu';
import { distantPagoda } from './world/rigid-batch.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SCENIC_RIVERSIDE_KNOLLS } from './plains-and-basins.js';
import { buildSongFigure } from './song-creatures.js';
import { registerWalkablePlatform, registerWalkableRamp } from './walkable-surfaces.js';

const TAU = Math.PI * 2;
const OCT = 8;

function hash(a, b = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

// 构造八角反宇飞檐瓦顶几何（含瓦垄起伏、深挑出檐与八角翼角起翘；同时兼容位置参数与配置对象调用）
export function createOctagonalCurvedRoofGeometry(innerROrOpts, outerRArg, riseHArg, cornerLiftArg = 0.34, radialSegsArg = 4, ringSegsArg = 6) {
  let innerR = innerROrOpts;
  let outerR = outerRArg;
  let riseH = riseHArg;
  let cornerLift = cornerLiftArg;
  let radialSegs = radialSegsArg;
  let ringSegs = ringSegsArg;
  if (innerROrOpts && typeof innerROrOpts === 'object') {
    innerR = innerROrOpts.innerR ?? 1.2;
    outerR = innerROrOpts.outerR ?? 3.6;
    riseH = innerROrOpts.rise ?? innerROrOpts.riseH ?? 1.2;
    cornerLift = innerROrOpts.cornerLift ?? 0.34;
    radialSegs = innerROrOpts.radialSegs ?? 4;
    ringSegs = innerROrOpts.ringSegs ?? 6;
  }
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  // 八角形在角度 theta 处的折线半径因子（令八条垂脊棱线分明，檐口呈正八边形折边起翘）
  const octFactorAt = theta => {
    const sector = TAU / OCT;
    const local = ((theta % sector) + sector) % sector - sector * 0.5;
    return Math.cos(sector * 0.5) / Math.max(0.7, Math.cos(local));
  };

  const totalAngleSteps = OCT * radialSegs;
  for (let ir = 0; ir <= ringSegs; ir++) {
    const t = ir / ringSegs; // 0 = 内缘（塔身柱头/塔心），1 = 外飞檐口
    // 北宋《营造法式》反宇凹曲曲线：上陡下缓，檐口微翻
    const curveY = riseH * Math.pow(1 - t, 1.52);
    const rBase = THREE.MathUtils.lerp(innerR, outerR, t);

    for (let ia = 0; ia <= totalAngleSteps; ia++) {
      const sectorIdx = (ia % totalAngleSteps) / radialSegs;
      const fracInFace = sectorIdx - Math.floor(sectorIdx); // 0 或 1 为角脊，0.5 为檐面正中
      const cornerness = Math.pow(Math.abs(fracInFace - 0.5) * 2, 1.75); // 0(面中) -> 1(翼角)
      const theta = (ia / totalAngleSteps) * TAU + Math.PI / OCT;
      const octScale = octFactorAt(theta - Math.PI / OCT);
      const r = rBase * octScale * (1 + cornerness * Math.pow(t, 1.8) * 0.055);
      // 翼角起翘 + 细微筒瓦垄起伏
      const tileWave = Math.sin(fracInFace * Math.PI * 10) * 0.016 * t;
      const y = curveY + cornerLift * cornerness * Math.pow(t, 2.05) + tileWave;

      positions.push(Math.cos(theta) * r, y, Math.sin(theta) * r);
      normals.push(0, 1, 0);
      uvs.push(ia / radialSegs, t * 2.0);
    }
  }

  const stride = totalAngleSteps + 1;
  for (let ir = 0; ir < ringSegs; ir++) {
    for (let ia = 0; ia < totalAngleSteps; ia++) {
      const a = ir * stride + ia;
      const b = a + stride;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  // 补齐八角反宇飞檐「实体封檐厚边 + 闭合檐底望板」（源自 threejs-architecture-effects：仰视厚重不透空！）
  const eaveThick = Math.max(0.09, Math.min(0.22, riseH * 0.11));
  const rimBase = positions.length / 3;
  const outerRowStart = ringSegs * stride;
  const innerSoffitStart = Math.max(0, ringSegs - 2) * stride;
  for (let ia = 0; ia <= totalAngleSteps; ia++) {
    const oi = (outerRowStart + ia) * 3;
    const ox = positions[oi], oy = positions[oi + 1], oz = positions[oi + 2];
    const ii = (innerSoffitStart + ia) * 3;
    const ix = positions[ii], iy = positions[ii + 1], iz = positions[ii + 2];
    // 顶点序列：[外檐上沿, 外檐下沿, 内檐底望板]
    positions.push(
      ox, oy, oz,
      ox, oy - eaveThick, oz,
      ix, iy - eaveThick, iz,
    );
    normals.push(0, 0, 0, 0, -1, 0, 0, -1, 0);
    const u = ia / radialSegs;
    uvs.push(u, 0, u, 0.25, u, 1.0);
  }
  for (let ia = 0; ia < totalAngleSteps; ia++) {
    const a0 = rimBase + ia * 3;
    const b0 = rimBase + (ia + 1) * 3;
    // 外檐垂直封边（外向法线）
    indices.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
    // 闭合檐底望板（下向法线）
    indices.push(a0 + 1, b0 + 1, a0 + 2, b0 + 1, b0 + 2, a0 + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// 按材质分类收集几何并在单个层级内一次性合并，令整座千件斗拱木塔仅耗极少 Draw Calls
function createBucketBuilder() {
  const buckets = new Map();
  const up = new THREE.Vector3(0, 1, 0);
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();

  function pushGeo(material, geom) {
    const nonIdx = geom.index ? geom.toNonIndexed() : geom;
    if (!nonIdx.attributes.uv) {
      nonIdx.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(new Float32Array(nonIdx.attributes.position.count * 2), 2),
      );
    }
    if (nonIdx !== geom) geom.dispose();
    let list = buckets.get(material);
    if (!list) {
      list = [];
      buckets.set(material, list);
    }
    list.push(nonIdx);
  }

  return {
    addBox(material, size, center, rotY = 0, rotX = 0, rotZ = 0) {
      const g = new THREE.BoxGeometry(size[0], size[1], size[2]);
      euler.set(rotX, rotY, rotZ);
      quat.setFromEuler(euler);
      pos.set(center[0], center[1], center[2]);
      scl.set(1, 1, 1);
      mat4.compose(pos, quat, scl);
      g.applyMatrix4(mat4);
      pushGeo(material, g);
    },
    addBeam(material, a, b, rBottom, rTop = rBottom, segs = 6) {
      vA.set(a[0], a[1], a[2]);
      vB.set(b[0], b[1], b[2]);
      dir.subVectors(vB, vA);
      const len = dir.length();
      if (len < 1e-3) return;
      const g = new THREE.CylinderGeometry(rTop, rBottom, len, segs, 1);
      quat.setFromUnitVectors(up, dir.normalize());
      pos.addVectors(vA, vB).multiplyScalar(0.5);
      scl.set(1, 1, 1);
      mat4.compose(pos, quat, scl);
      g.applyMatrix4(mat4);
      pushGeo(material, g);
    },
    addCylinder(material, rTop, rBottom, height, segs, center, rotY = 0) {
      const g = new THREE.CylinderGeometry(rTop, rBottom, height, segs, 1);
      if (rotY) g.rotateY(rotY);
      g.translate(center[0], center[1], center[2]);
      pushGeo(material, g);
    },
    addTorus(material, radius, tube, center, rotX = Math.PI * 0.5) {
      const g = new THREE.TorusGeometry(radius, tube, 6, 16);
      g.rotateX(rotX);
      g.translate(center[0], center[1], center[2]);
      pushGeo(material, g);
    },
    addSphere(material, radius, center, scaleY = 1) {
      const g = new THREE.SphereGeometry(radius, 10, 8);
      if (scaleY !== 1) g.scale(1, scaleY, 1);
      g.translate(center[0], center[1], center[2]);
      pushGeo(material, g);
    },
    addCustom(material, geom) {
      pushGeo(material, geom);
    },
    flushTo(group, castShadow = true) {
      for (const [material, list] of buckets.entries()) {
        if (!list.length) continue;
        const merged = mergeGeometries(list, false);
        list.forEach(item => item.dispose());
        merged.computeVertexNormals();
        const m = new THREE.Mesh(merged, material);
        m.castShadow = castShadow;
        m.receiveShadow = true;
        group.add(m);
      }
      buckets.clear();
    },
  };
}

// 在局部坐标添加一攒北宋铺作斗拱（栌斗 + 双抄华拱/下昂 + 横向令拱瓜子拱 + 耍头）
function addDougongCluster(builder, x, y, z, outwardYaw, scale, mats) {
  const cy = Math.cos(outwardYaw);
  const sy = Math.sin(outwardYaw);
  // 局部前向为 (sy, 0, cy)，故 rotY = outwardYaw 时 Z+ 朝外挑出
  const at = (lateral, upOff, outOff) => [
    x + cy * lateral + sy * outOff,
    y + upOff * scale,
    z - sy * lateral + cy * outOff,
  ];

  // 1. 栌斗（坐斗）
  builder.addBox(mats.dougongDark, [0.30 * scale, 0.16 * scale, 0.30 * scale], at(0, 0.08, 0), outwardYaw);
  // 2. 第一跳华拱与泥道拱（十字相交）
  builder.addBox(mats.vermilion, [0.13 * scale, 0.12 * scale, 0.68 * scale], at(0, 0.21, 0.10 * scale), outwardYaw);
  builder.addBox(mats.vermilion, [0.64 * scale, 0.12 * scale, 0.13 * scale], at(0, 0.21, 0), outwardYaw);
  // 3. 第二跳双抄华拱 + 斜出下昂（宋式标志性斜杀尖昂！）
  builder.addBox(mats.dougongWood, [0.12 * scale, 0.12 * scale, 0.96 * scale], at(0, 0.34, 0.22 * scale), outwardYaw);
  builder.addBox(mats.vermilion, [0.82 * scale, 0.11 * scale, 0.12 * scale], at(0, 0.34, 0.24 * scale), outwardYaw);
  builder.addBeam(
    mats.goldWood,
    at(0, 0.44, -0.10 * scale),
    at(0, 0.19, 0.66 * scale),
    0.052 * scale,
    0.028 * scale,
    4,
  );
  // 4. 挑檐令拱与替木枋
  builder.addBox(mats.dougongDark, [0.92 * scale, 0.12 * scale, 0.14 * scale], at(0, 0.46, 0.44 * scale), outwardYaw);
}

// 建造单座北宋八角五层六檐楼阁式观景木塔（支持近距「木塔变身·榫卯凌云展构」呼吸展示）
function buildSingleSongWoodenPagoda({
  spec,
  worldRoot,
  pagodaMats,
  baseMats,
  groundAt,
  colliders,
  roads,
  builders,
}) {
  const { cx, cz, scale = 1.0, isPrimary = false, connectRoadTo = null } = spec;
  const centerGround = groundAt(cx, cz);
  if (centerGround < 2.2) return null;

  // 采样八角台基外缘地面最低高程，确保须弥座深扎入高地土层，绝无一丝悬空
  let minEdgeG = centerGround;
  const pedOuterR = 8.4 * scale;
  for (let i = 0; i < OCT; i++) {
    const a = (i / OCT) * TAU + Math.PI / OCT;
    const g = groundAt(cx + Math.cos(a) * pedOuterR, cz + Math.sin(a) * pedOuterR);
    if (g < minEdgeG) minEdgeG = g;
  }
  const baseY = centerGround;
  const skirtDepth = Math.max(1.8, baseY - minEdgeG + 1.45);

  const pagodaGroup = new THREE.Group();
  pagodaGroup.name = `song-wooden-pagoda-${spec.id}`;
  pagodaGroup.position.set(cx, baseY, cz);
  worldRoot.add(pagodaGroup);

  // ── 1. 八角青石须弥座台基 + 勾栏望柱 + 南北登塔垂带踏跺石阶 + 通天榫卯明柱 ──
  const baseGroup = new THREE.Group();
  baseGroup.name = 'pagoda-sumeru-base-and-fujie';
  pagodaGroup.add(baseGroup);
  const baseBuilder = createBucketBuilder();

  const pedH = 1.58 * scale;
  // 深扎入土的下枭圭脚与束腰须弥座
  baseBuilder.addCylinder(baseMats.rock, 8.25 * scale, 8.75 * scale, skirtDepth, OCT, [0, -skirtDepth * 0.5 + 0.18 * scale, 0], Math.PI / OCT);
  baseBuilder.addCylinder(pagodaMats.bluestone, 8.05 * scale, 8.32 * scale, 0.46 * scale, OCT, [0, 0.36 * scale, 0], Math.PI / OCT);
  baseBuilder.addCylinder(pagodaMats.carvedWaist, 7.52 * scale, 7.52 * scale, 0.54 * scale, OCT, [0, 0.84 * scale, 0], Math.PI / OCT);
  baseBuilder.addCylinder(pagodaMats.bluestone, 8.18 * scale, 7.78 * scale, 0.42 * scale, OCT, [0, 1.32 * scale, 0], Math.PI / OCT);
  baseBuilder.addCylinder(pagodaMats.bluestone, 7.98 * scale, 7.98 * scale, 0.16 * scale, OCT, [0, pedH, 0], Math.PI / OCT);
  // 注册八角须弥座观景台面与南北踏跺石阶，供徒步沿石阶登塔环绕副阶游廊！
  registerWalkablePlatform(pagodaGroup, { x: 0, z: 0, width: 14.8 * scale, depth: 14.8 * scale, topY: pedH + 0.08 * scale });

  // 须弥座台面八角青石勾栏（留出南北踏跺入口）
  const railR = 7.62 * scale;
  for (let i = 0; i < OCT; i++) {
    const a0 = (i / OCT) * TAU + Math.PI / OCT;
    const a1 = ((i + 1) / OCT) * TAU + Math.PI / OCT;
    const x0 = Math.cos(a0) * railR, z0 = Math.sin(a0) * railR;
    const x1 = Math.cos(a1) * railR, z1 = Math.sin(a1) * railR;
    // 转角青石莲花望柱
    baseBuilder.addBox(pagodaMats.bluestone, [0.28 * scale, 0.96 * scale, 0.28 * scale], [x0, pedH + 0.48 * scale, z0], -a0);
    baseBuilder.addSphere(pagodaMats.bluestone, 0.17 * scale, [x0, pedH + 1.02 * scale, z0], 1.18);

    const midX = (x0 + x1) * 0.5, midZ = (z0 + z1) * 0.5;
    const isStairFace = Math.abs(midX) < 1.2 * scale; // 正北面(面江)与正南面留出石阶敞口
    const faceYaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI * 0.5;
    const faceLen = Math.hypot(x1 - x0, z1 - z0);
    if (!isStairFace) {
      baseBuilder.addBeam(pagodaMats.bluestone, [x0, pedH + 0.78 * scale, z0], [x1, pedH + 0.78 * scale, z1], 0.065 * scale, 0.065 * scale, 6);
      baseBuilder.addBox(pagodaMats.carvedWaist, [faceLen * 0.88, 0.52 * scale, 0.11 * scale], [midX, pedH + 0.38 * scale, midZ], faceYaw);
    } else {
      // 垂带踏跺御路石阶（自须弥座顶直通小高地地面）
      const dirZ = Math.sign(midZ) || 1;
      const steps = 9;
      const stairEndZ = midZ + dirZ * 3.80 * scale;
      const stairEndY = Math.max(-1.4, groundAt(cx, cz + stairEndZ) - baseY + 0.12);
      registerWalkableRamp(pagodaGroup, {
        x: 0,
        width: 2.85 * scale,
        zStart: midZ + dirZ * 0.25 * scale,
        zEnd: stairEndZ,
        yStart: pedH + 0.04 * scale,
        yEnd: stairEndY,
        stepPad: 0.04,
      });
      for (let st = 0; st < steps; st++) {
        const frac = (st + 0.5) / steps;
        const stepZ = midZ + dirZ * (0.35 + frac * 3.45) * scale;
        const localGround = groundAt(cx, cz + stepZ) - baseY;
        const topStepY = THREE.MathUtils.lerp(pedH - 0.04 * scale, Math.max(-1.4, localGround + 0.14), frac);
        const hStep = Math.max(0.32, topStepY - localGround + 0.45);
        baseBuilder.addBox(pagodaMats.bluestone, [2.75 * scale, hStep, 0.48 * scale], [0, topStepY - hStep * 0.5, stepZ]);
      }
      // 两侧斜向垂带石护栏
      for (const sx of [-1.48 * scale, 1.48 * scale]) {
        baseBuilder.addBeam(
          pagodaMats.bluestone,
          [sx, pedH + 0.55 * scale, midZ + dirZ * 0.25 * scale],
          [sx, Math.max(-0.9, groundAt(cx + sx, cz + midZ + dirZ * 3.8 * scale) - baseY + 0.45), midZ + dirZ * 3.85 * scale],
          0.14 * scale,
          0.14 * scale,
          4,
        );
      }
    }
  }

  // ── 2. 底层「副阶周匝」（外圈八角十六柱回廊 + 首层厚重塔身 + 副阶飞檐 + 贯通全塔的中央通天刹柱）──
  const floor1H = 3.95 * scale;
  const core1R = 4.85 * scale;
  const verandaR = 6.45 * scale;

  // 贯通全塔的朱漆通天榫卯明柱與暗层金辉木芯（当玩家飞近触发「木塔变身」层间微升展构时，可见内部精妙柱网与金辉藻井！）
  baseBuilder.addCylinder(pagodaMats.vermilion, 0.34 * scale, 0.44 * scale, 20.2 * scale, 8, [0, pedH + 10.1 * scale, 0]);
  for (const ringH of [5.6, 9.2, 12.5, 15.5, 18.2]) {
    baseBuilder.addCylinder(pagodaMats.innerCoreGlow, 1.55 * scale, 1.55 * scale, 0.42 * scale, OCT, [0, pedH + ringH * scale, 0], Math.PI / OCT);
  }

  // 首层八角木骨泥墙塔心室 + 四面朱漆格子门 + 四隅直棂窗 + 副阶檐柱与斗拱
  baseBuilder.addCylinder(pagodaMats.earthWall, core1R * 0.92, core1R * 0.95, floor1H, OCT, [0, pedH + floor1H * 0.5, 0], Math.PI / OCT);
  for (let i = 0; i < OCT; i++) {
    const a0 = (i / OCT) * TAU + Math.PI / OCT;
    const a1 = ((i + 1) / OCT) * TAU + Math.PI / OCT;
    const am = (a0 + a1) * 0.5;
    const c0x = Math.cos(a0) * core1R, c0z = Math.sin(a0) * core1R;
    const c1x = Math.cos(a1) * core1R, c1z = Math.sin(a1) * core1R;
    const v0x = Math.cos(a0) * verandaR, v0z = Math.sin(a0) * verandaR;
    const v1x = Math.cos(a1) * verandaR, v1z = Math.sin(a1) * verandaR;
    const vmx = (v0x + v1x) * 0.5, vmz = (v0z + v1z) * 0.5;

    // 内槽角柱 + 副阶角柱 + 副阶补间中柱
    baseBuilder.addBeam(pagodaMats.vermilion, [c0x, pedH, c0z], [c0x, pedH + floor1H, c0z], 0.19 * scale, 0.17 * scale, 7);
    baseBuilder.addBeam(pagodaMats.vermilion, [v0x, pedH + 0.14 * scale, v0z], [v0x, pedH + floor1H * 0.78, v0z], 0.165 * scale, 0.15 * scale, 7);
    baseBuilder.addBeam(pagodaMats.vermilion, [vmx, pedH + 0.14 * scale, vmz], [vmx, pedH + floor1H * 0.78, vmz], 0.15 * scale, 0.14 * scale, 7);
    // 柱础覆盆石
    baseBuilder.addCylinder(pagodaMats.bluestone, 0.24 * scale, 0.30 * scale, 0.16 * scale, 8, [v0x, pedH + 0.08 * scale, v0z]);
    baseBuilder.addCylinder(pagodaMats.bluestone, 0.22 * scale, 0.28 * scale, 0.16 * scale, 8, [vmx, pedH + 0.08 * scale, vmz]);

    // 副阶阑额、普柏枋与穿插乳栿
    const vTop = pedH + floor1H * 0.78;
    baseBuilder.addBeam(pagodaMats.vermilion, [v0x, vTop - 0.16 * scale, v0z], [v1x, vTop - 0.16 * scale, v1z], 0.11 * scale, 0.11 * scale, 4);
    baseBuilder.addBeam(pagodaMats.dougongDark, [v0x, vTop, v0z], [v1x, vTop, v1z], 0.12 * scale, 0.12 * scale, 4);
    baseBuilder.addBeam(pagodaMats.dougongWood, [c0x, vTop - 0.10 * scale, c0z], [v0x, vTop - 0.10 * scale, v0z], 0.10 * scale, 0.10 * scale, 4);

    // 副阶转角与补间斗拱
    addDougongCluster(baseBuilder, v0x, vTop + 0.02 * scale, v0z, Math.atan2(v0x, v0z), 0.96 * scale, pagodaMats);
    addDougongCluster(baseBuilder, vmx, vTop + 0.02 * scale, vmz, Math.atan2(vmx, vmz), 0.92 * scale, pagodaMats);

    // 首层门窗与匾额
    const cmx = (c0x + c1x) * 0.5, cmz = (c0z + c1z) * 0.5;
    const faceYaw = Math.atan2(cmx, cmz);
    if (i % 2 === 0) {
      // 四正面朱漆格子门
      baseBuilder.addBox(pagodaMats.dougongDark, [1.56 * scale, 2.55 * scale, 0.18 * scale], [cmx, pedH + 1.30 * scale, cmz], faceYaw);
      baseBuilder.addBox(pagodaMats.windowWarm, [1.26 * scale, 2.25 * scale, 0.22 * scale], [cmx, pedH + 1.30 * scale, cmz], faceYaw);
    } else {
      // 四隅直棂窗
      baseBuilder.addBox(pagodaMats.dougongDark, [1.42 * scale, 1.38 * scale, 0.18 * scale], [cmx, pedH + 1.72 * scale, cmz], faceYaw);
      baseBuilder.addBox(pagodaMats.latticeGreen, [1.18 * scale, 1.14 * scale, 0.22 * scale], [cmx, pedH + 1.72 * scale, cmz], faceYaw);
    }
  }

  // 副阶周匝第一重八角反宇深挑瓦檐（外挑至 8.15m）
  const fujieEaveY = pedH + floor1H * 0.78 + 0.52 * scale;
  const fujieRoof = createOctagonalCurvedRoofGeometry(core1R * 0.88, 8.25 * scale, 1.28 * scale, 0.42 * scale);
  fujieRoof.translate(0, fujieEaveY, 0);
  baseBuilder.addCustom(baseMats.roof, fujieRoof);
  // 副阶八条垂脊与檐角风铎
  for (let i = 0; i < OCT; i++) {
    const a = (i / OCT) * TAU + Math.PI / OCT;
    const rIn = core1R * 0.95, rOut = 8.48 * scale;
    baseBuilder.addBeam(
      pagodaMats.ridgeDark,
      [Math.cos(a) * rIn, fujieEaveY + 1.24 * scale, Math.sin(a) * rIn],
      [Math.cos(a) * rOut, fujieEaveY + 0.44 * scale, Math.sin(a) * rOut],
      0.085 * scale,
      0.065 * scale,
      5,
    );
    baseBuilder.addCylinder(
      pagodaMats.bronzeGold,
      0.06 * scale,
      0.11 * scale,
      0.24 * scale,
      6,
      [Math.cos(a) * (rOut - 0.12 * scale), fujieEaveY + 0.20 * scale, Math.sin(a) * (rOut - 0.12 * scale)],
    );
  }

  // 首层上檐斗拱与首层主檐（第二重檐，全塔共「五层六檐」！）
  const f1TopY = pedH + floor1H;
  for (let i = 0; i < OCT; i++) {
    const a0 = (i / OCT) * TAU + Math.PI / OCT;
    const a1 = ((i + 1) / OCT) * TAU + Math.PI / OCT;
    const x0 = Math.cos(a0) * core1R, z0 = Math.sin(a0) * core1R;
    const x1 = Math.cos(a1) * core1R, z1 = Math.sin(a1) * core1R;
    const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;
    baseBuilder.addBeam(pagodaMats.vermilion, [x0, f1TopY - 0.14 * scale, z0], [x1, f1TopY - 0.14 * scale, z1], 0.12 * scale, 0.12 * scale, 4);
    addDougongCluster(baseBuilder, x0, f1TopY, z0, Math.atan2(x0, z0), 1.02 * scale, pagodaMats);
    addDougongCluster(baseBuilder, mx, f1TopY, mz, Math.atan2(mx, mz), 0.96 * scale, pagodaMats);
  }
  // 首层正面北向与南向华带金字匾额（「清溪揽胜」）
  for (const dirZ of [-1, 1]) {
    baseBuilder.addBox(pagodaMats.plaqueBoard, [1.95 * scale, 0.68 * scale, 0.14 * scale], [0, f1TopY + 0.28 * scale, dirZ * (core1R + 0.36 * scale)]);
    baseBuilder.addBox(pagodaMats.bronzeGold, [1.68 * scale, 0.48 * scale, 0.17 * scale], [0, f1TopY + 0.28 * scale, dirZ * (core1R + 0.37 * scale)]);
  }
  const f1MainRoof = createOctagonalCurvedRoofGeometry(core1R * 0.68, 7.15 * scale, 1.38 * scale, 0.44 * scale);
  f1MainRoof.translate(0, f1TopY + 0.52 * scale, 0);
  baseBuilder.addCustom(baseMats.roof, f1MainRoof);
  for (let i = 0; i < OCT; i++) {
    const a = (i / OCT) * TAU + Math.PI / OCT;
    const rOut = 7.36 * scale;
    baseBuilder.addBeam(
      pagodaMats.ridgeDark,
      [Math.cos(a) * (core1R * 0.72), f1TopY + 1.84 * scale, Math.sin(a) * (core1R * 0.72)],
      [Math.cos(a) * rOut, f1TopY + 0.96 * scale, Math.sin(a) * rOut],
      0.08 * scale,
      0.06 * scale,
      5,
    );
  }
  baseBuilder.flushTo(baseGroup, true);

  // ── 3. 二至五层逐层收分八角楼阁层（含平坐暗层斗拱 + 凭栏观景回廊 + 柱网门窗 + 上檐斗拱 + 反宇飞檐）──
  // 每层独立封装为一个 Group，既保证极低 Draw Call，又能在近距触发「木塔变身·榫卯凌云展构」动态微升展示！
  const upperSpecs = [
    { level: 2, rCore: 4.32, hBody: 3.18, rEave: 6.48, roofRise: 1.30, plaque: false },
    { level: 3, rCore: 3.86, hBody: 2.92, rEave: 5.86, roofRise: 1.24, plaque: true },
    { level: 4, rCore: 3.42, hBody: 2.68, rEave: 5.26, roofRise: 1.18, plaque: false },
    { level: 5, rCore: 3.02, hBody: 2.48, rEave: 4.72, roofRise: 1.48, plaque: true },
  ];

  const tierGroups = [];
  let cursorY = f1TopY + 1.56 * scale;

  for (let idx = 0; idx < upperSpecs.length; idx++) {
    const st = upperSpecs[idx];
    const rC = st.rCore * scale;
    const hB = st.hBody * scale;
    const rBalcony = rC + 0.88 * scale;
    const rEave = st.rEave * scale;
    const pingzuoH = 0.68 * scale;

    const tierGrp = new THREE.Group();
    tierGrp.name = `pagoda-tier-${st.level}`;
    tierGrp.position.set(0, cursorY, 0);
    tierGrp.userData.baseY = cursorY;
    tierGrp.userData.tierIndex = idx + 1;
    pagodaGroup.add(tierGrp);

    const tb = createBucketBuilder();

    // (a) 平坐暗层（腰檐之上的八角暗层铺作斗拱 + 外挑观景平坐木楼板 + 宋式寻杖勾片栏杆）
    tb.addCylinder(pagodaMats.dougongDark, rC * 1.02, rC * 1.05, pingzuoH, OCT, [0, pingzuoH * 0.5, 0], Math.PI / OCT);
    tb.addCylinder(pagodaMats.dougongWood, rBalcony * 1.03, rBalcony * 0.98, 0.14 * scale, OCT, [0, pingzuoH + 0.06 * scale, 0], Math.PI / OCT);

    // (b) 本层八角木构塔身（收分倚柱、木骨墙面、四正格子门、四隅直棂窗）
    const deckY = pingzuoH + 0.12 * scale;
    tb.addCylinder(pagodaMats.earthWall, rC * 0.92, rC * 0.95, hB, OCT, [0, deckY + hB * 0.5, 0], Math.PI / OCT);

    for (let i = 0; i < OCT; i++) {
      const a0 = (i / OCT) * TAU + Math.PI / OCT;
      const a1 = ((i + 1) / OCT) * TAU + Math.PI / OCT;
      const x0 = Math.cos(a0) * rC, z0 = Math.sin(a0) * rC;
      const x1 = Math.cos(a1) * rC, z1 = Math.sin(a1) * rC;
      const mx = (x0 + x1) * 0.5, mz = (z0 + z1) * 0.5;

      // 平坐托挑斗拱
      addDougongCluster(tb, x0, 0.08 * scale, z0, Math.atan2(x0, z0), 0.78 * scale, pagodaMats);
      addDougongCluster(tb, mx, 0.08 * scale, mz, Math.atan2(mx, mz), 0.74 * scale, pagodaMats);

      // 外圈观景回廊朱漆木勾栏（望柱 + 寻杖扶手 + 华板蜀柱）
      const bx0 = Math.cos(a0) * rBalcony, bz0 = Math.sin(a0) * rBalcony;
      const bx1 = Math.cos(a1) * rBalcony, bz1 = Math.sin(a1) * rBalcony;
      const bmx = (bx0 + bx1) * 0.5, bmz = (bz0 + bz1) * 0.5;
      const railYaw = Math.atan2(bx1 - bx0, bz1 - bz0) + Math.PI * 0.5;
      const segLen = Math.hypot(bx1 - bx0, bz1 - bz0);
      tb.addBeam(pagodaMats.vermilion, [bx0, deckY, bz0], [bx0, deckY + 0.88 * scale, bz0], 0.065 * scale, 0.055 * scale, 5);
      tb.addBeam(pagodaMats.vermilion, [bx0, deckY + 0.76 * scale, bz0], [bx1, deckY + 0.76 * scale, bz1], 0.052 * scale, 0.052 * scale, 5);
      tb.addBeam(pagodaMats.dougongWood, [bx0, deckY + 0.24 * scale, bz0], [bx1, deckY + 0.24 * scale, bz1], 0.042 * scale, 0.042 * scale, 4);
      tb.addBox(pagodaMats.vermilion, [segLen * 0.90, 0.34 * scale, 0.055 * scale], [bmx, deckY + 0.48 * scale, bmz], railYaw);

      // 本层转角朱漆大倚柱（微带侧脚收分）+ 阑额与普柏枋
      tb.addBeam(pagodaMats.vermilion, [x0, deckY, z0], [x0 * 0.985, deckY + hB, z0 * 0.985], 0.165 * scale, 0.145 * scale, 7);
      tb.addBeam(pagodaMats.vermilion, [x0, deckY + hB - 0.14 * scale, z0], [x1, deckY + hB - 0.14 * scale, z1], 0.105 * scale, 0.105 * scale, 4);
      tb.addBeam(pagodaMats.dougongDark, [x0, deckY + hB, z0], [x1, deckY + hB, z1], 0.115 * scale, 0.115 * scale, 4);

      // 门窗（每层四门四窗，高层暖灯透窗，远望熠熠生辉）
      const faceYaw = Math.atan2(mx, mz);
      if (i % 2 === 0) {
        tb.addBox(pagodaMats.dougongDark, [1.22 * scale, hB * 0.72, 0.15 * scale], [mx, deckY + hB * 0.38, mz], faceYaw);
        tb.addBox(pagodaMats.windowWarm, [0.98 * scale, hB * 0.62, 0.19 * scale], [mx, deckY + hB * 0.38, mz], faceYaw);
      } else {
        tb.addBox(pagodaMats.dougongDark, [1.08 * scale, hB * 0.46, 0.15 * scale], [mx, deckY + hB * 0.50, mz], faceYaw);
        tb.addBox(pagodaMats.latticeGreen, [0.88 * scale, hB * 0.38, 0.19 * scale], [mx, deckY + hB * 0.50, mz], faceYaw);
      }

      // (c) 上檐铺作斗拱层（八攒转角铺作 + 八攒补间铺作）
      addDougongCluster(tb, x0, deckY + hB + 0.02 * scale, z0, Math.atan2(x0, z0), (0.94 - idx * 0.05) * scale, pagodaMats);
      addDougongCluster(tb, mx, deckY + hB + 0.02 * scale, mz, Math.atan2(mx, mz), (0.88 - idx * 0.05) * scale, pagodaMats);
    }

    if (st.plaque) {
      for (const dirZ of [-1, 1]) {
        tb.addBox(pagodaMats.plaqueBoard, [1.56 * scale, 0.54 * scale, 0.12 * scale], [0, deckY + hB + 0.24 * scale, dirZ * (rC + 0.32 * scale)]);
        tb.addBox(pagodaMats.bronzeGold, [1.34 * scale, 0.38 * scale, 0.15 * scale], [0, deckY + hB + 0.24 * scale, dirZ * (rC + 0.33 * scale)]);
      }
    }

    // (d) 本层八角反宇起翘瓦顶（第五层为八角攒尖大顶！）
    const eaveBaseY = deckY + hB + 0.46 * scale;
    const isTopCrown = idx === upperSpecs.length - 1;
    const roofGeo = createOctagonalCurvedRoofGeometry(
      isTopCrown ? 0.28 * scale : rC * 0.62,
      rEave,
      st.roofRise * scale * (isTopCrown ? 1.38 : 1.0),
      (0.42 - idx * 0.03) * scale,
    );
    roofGeo.translate(0, eaveBaseY, 0);
    tb.addCustom(baseMats.roof, roofGeo);

    // 八条垂脊、翼角仙人走兽、铜风铎与檐角红纱风灯
    const ridgeTopR = isTopCrown ? 0.30 * scale : rC * 0.66;
    const ridgeTopY = eaveBaseY + st.roofRise * scale * (isTopCrown ? 1.35 : 0.96);
    for (let i = 0; i < OCT; i++) {
      const a = (i / OCT) * TAU + Math.PI / OCT;
      const rOut = rEave * 1.035;
      tb.addBeam(
        pagodaMats.ridgeDark,
        [Math.cos(a) * ridgeTopR, ridgeTopY, Math.sin(a) * ridgeTopR],
        [Math.cos(a) * rOut, eaveBaseY + (0.42 - idx * 0.03) * scale, Math.sin(a) * rOut],
        0.075 * scale,
        0.055 * scale,
        5,
      );
      // 檐角铜风铎与暖红纱灯（偶数角挂纱灯，奇数角挂铜铎）
      const tipX = Math.cos(a) * (rOut - 0.14 * scale);
      const tipZ = Math.sin(a) * (rOut - 0.14 * scale);
      const tipY = eaveBaseY + (0.20 - idx * 0.02) * scale;
      if (i % 2 === 0) {
        tb.addSphere(pagodaMats.lanternRed, 0.14 * scale, [tipX, tipY - 0.08 * scale, tipZ], 1.25);
      } else {
        tb.addCylinder(pagodaMats.bronzeGold, 0.05 * scale, 0.095 * scale, 0.22 * scale, 6, [tipX, tipY, tipZ]);
      }
    }

    tb.flushTo(tierGrp, true);
    tierGroups.push(tierGrp);

    cursorY += deckY + hB + (isTopCrown ? (0.46 + st.roofRise * 1.36) * scale : (0.46 + st.roofRise * 0.78) * scale);
  }

  // ── 4. 金铜「相轮宝珠塔刹」（刹座 + 覆钵 + 仰莲 + 七重相轮 + 宝盖 + 宝珠 + 通天刹杆）──
  const finialGroup = new THREE.Group();
  finialGroup.name = 'pagoda-golden-finial';
  finialGroup.position.set(0, cursorY - 0.18 * scale, 0);
  finialGroup.userData.baseY = cursorY - 0.18 * scale;
  pagodaGroup.add(finialGroup);

  const fb = createBucketBuilder();
  fb.addCylinder(pagodaMats.ridgeDark, 0.78 * scale, 1.02 * scale, 0.42 * scale, OCT, [0, 0.20 * scale, 0], Math.PI / OCT);
  fb.addSphere(pagodaMats.bronzeGold, 0.68 * scale, [0, 0.62 * scale, 0], 0.62); // 覆钵
  fb.addCylinder(pagodaMats.bronzeGold, 0.82 * scale, 0.52 * scale, 0.28 * scale, 10, [0, 0.98 * scale, 0]); // 仰莲受花
  // 中央刹杆与七重相轮金环
  fb.addBeam(pagodaMats.bronzeGold, [0, 0.40 * scale, 0], [0, 4.75 * scale, 0], 0.085 * scale, 0.032 * scale, 8);
  for (let r = 0; r < 7; r++) {
    const ringT = r / 6;
    const ringR = THREE.MathUtils.lerp(0.66, 0.34, ringT) * scale;
    fb.addTorus(pagodaMats.bronzeGold, ringR, 0.048 * scale, [0, (1.32 + r * 0.29) * scale, 0]);
  }
  // 宝盖、水烟十字华饰与摩尼宝珠
  fb.addCylinder(pagodaMats.bronzeGold, 0.18 * scale, 0.64 * scale, 0.24 * scale, OCT, [0, 3.38 * scale, 0]);
  fb.addSphere(pagodaMats.innerCoreGlow, 0.26 * scale, [0, 3.92 * scale, 0], 1.12);
  fb.addSphere(pagodaMats.bronzeGold, 0.17 * scale, [0, 4.46 * scale, 0], 1.18);
  // 四条斜拉铁链（自宝盖系向顶层四角脊端）
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * TAU + Math.PI / OCT;
    fb.addBeam(
      pagodaMats.bronzeDark,
      [0, 3.35 * scale, 0],
      [Math.cos(a) * 3.85 * scale, -1.45 * scale, Math.sin(a) * 3.85 * scale],
      0.018 * scale,
      0.018 * scale,
      4,
    );
  }
  fb.flushTo(finialGroup, true);

  // ── 5. 塔前临江青石凭栏观景台、记游诗碑与登高望远高士（主塔配置完整胜景游赏区）──
  const terraceGroup = new THREE.Group();
  terraceGroup.name = 'pagoda-riverside-viewing-terrace';
  worldRoot.add(terraceGroup);
  const pb = createBucketBuilder();

  // 北向临江伸出的观景石露台（面朝浩荡大江与县城漕运商埠）
  const lookX = cx + 4.5 * scale;
  const lookZ = cz - 13.8 * scale;
  const lookG = groundAt(lookX, lookZ);
  if (lookG > 1.8) {
    const platH = Math.max(1.2, lookG - groundAt(lookX, lookZ - 3.6) + 0.85);
    pb.addCylinder(baseMats.rock, 4.4 * scale, 4.9 * scale, platH, OCT, [lookX, lookG - platH * 0.5 + 0.18, lookZ], Math.PI / OCT);
    pb.addCylinder(pagodaMats.bluestone, 4.45 * scale, 4.45 * scale, 0.16, OCT, [lookX, lookG + 0.22, lookZ], Math.PI / OCT);
    registerWalkablePlatform(terraceGroup, { x: lookX, z: lookZ, width: 8.2 * scale, depth: 8.2 * scale, topY: lookG + 0.30 });
    for (let i = 0; i < OCT; i++) {
      const a0 = (i / OCT) * TAU + Math.PI / OCT;
      const a1 = ((i + 1) / OCT) * TAU + Math.PI / OCT;
      const x0 = lookX + Math.cos(a0) * 4.15 * scale, z0 = lookZ + Math.sin(a0) * 4.15 * scale;
      const x1 = lookX + Math.cos(a1) * 4.15 * scale, z1 = lookZ + Math.sin(a1) * 4.15 * scale;
      pb.addBox(pagodaMats.bluestone, [0.20, 0.82, 0.20], [x0, lookG + 0.64, z0], -a0);
      // 朝向木塔一侧留出入口
      if (Math.sin((a0 + a1) * 0.5) < 0.65) {
        pb.addBeam(pagodaMats.bluestone, [x0, lookG + 0.90, z0], [x1, lookG + 0.90, z1], 0.052, 0.052, 5);
        pb.addBox(pagodaMats.carvedWaist, [Math.hypot(x1 - x0, z1 - z0) * 0.86, 0.42, 0.08], [(x0 + x1) * 0.5, lookG + 0.52, (z0 + z1) * 0.5], Math.atan2(x1 - x0, z1 - z0) + Math.PI * 0.5);
      }
    }
    // 龟趺诗碑与石灯幢
    pb.addBox(pagodaMats.bluestone, [0.95, 0.36, 0.62], [lookX - 2.4, lookG + 0.42, lookZ + 1.2], 0.35);
    pb.addBox(pagodaMats.ridgeDark, [0.72, 1.55, 0.18], [lookX - 2.4, lookG + 1.32, lookZ + 1.2], 0.35);
    pb.addCylinder(pagodaMats.bluestone, 0.18, 0.24, 1.45, 6, [lookX + 2.6, lookG + 0.95, lookZ - 0.8]);
    pb.addSphere(pagodaMats.windowWarm, 0.20, [lookX + 2.6, lookG + 1.78, lookZ - 0.8], 1.15);

    // 两位凭栏远眺大江与清溪县城的北宋高士
    const scholarA = buildSongFigure({ role: 'scholar', pose: 'stand', robeColor: 0xd8d3c4, scale: 1.05, seed: hash(cx, 1) * 100 });
    scholarA.position.set(lookX - 0.65, lookG + 0.30, lookZ - 2.55);
    scholarA.rotation.y = Math.PI + 0.28;
    terraceGroup.add(scholarA);

    const scholarB = buildSongFigure({ role: 'scholar', pose: 'stand', robeColor: 0x5c7582, scale: 1.02, seed: hash(cz, 2) * 100 });
    scholarB.position.set(lookX + 0.72, lookG + 0.30, lookZ - 2.35);
    scholarB.rotation.y = Math.PI - 0.22;
    terraceGroup.add(scholarB);
  }
  pb.flushTo(terraceGroup, true);

  // 仅对实心塔心柱体设碰撞体（始于须弥座顶面，南北石阶与外圈副阶回廊 100% 开放可登临绕塔！）
  colliders?.push({
    type: 'box',
    min: [cx - 4.8 * scale, baseY + pedH - 0.12, cz - 4.8 * scale],
    max: [cx + 4.8 * scale, baseY + cursorY + 4.8 * scale, cz + 4.8 * scale],
  });
  groundAt.collisionGuard?.registerObstacle({
    x: cx,
    z: cz,
    width: 14.2 * scale,
    depth: 14.2 * scale,
    yaw: 0,
    kind: 'pagoda',
    ref: pagodaGroup,
  });

  // ── 6. 蜿蜒青石登塔盘山步道（自县城西护城河桥外连通小高地木塔！）──
  if (connectRoadTo && builders?.ribbon) {
    const startZ = cz + 11.2 * scale;
    const totalSpan = Math.hypot(connectRoadTo[0] - cx, connectRoadTo[1] - startZ);
    const steps = Math.max(32, Math.ceil(totalSpan / 1.8));
    const trailW = isPrimary ? 2.8 : 2.3;
    const trailMat = isPrimary ? (baseMats.flagstoneRoad ?? pagodaMats.bluestone) : (baseMats.gravelRoad ?? baseMats.sand);
    let chain = [];
    const flushTrail = () => {
      if (chain.length >= 4) {
        const routedChains = groundAt.collisionGuard
          ? groundAt.collisionGuard.routeRoadSamples(chain, trailW, groundAt, {
              minGround: 0.55,
              yLift: 0.065,
              clearance: 0.35,
            })
          : [chain];
        for (const subChain of routedChains) {
          if (subChain.length >= 4) {
            const trailMesh = builders.ribbon(terraceGroup, subChain, trailW, trailMat);
            trailMesh.name = `pagoda-stone-trail-${spec.id}`;
            roads.push({ mesh: trailMesh, samples: subChain, width: trailW });
          }
        }
        groundAt.collisionGuard?.syncRoads();
      }
      chain = [];
    };
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const bend = Math.sin(t * Math.PI) * 9.5;
      const px = THREE.MathUtils.lerp(cx, connectRoadTo[0], t) + bend * 0.35;
      const pz = THREE.MathUtils.lerp(startZ, connectRoadTo[1], t) + Math.cos(t * Math.PI * 2) * 2.4;
      const gy = groundAt(px, pz);
      if (gy >= 0.55) {
        chain.push([px, gy + 0.065, pz]);
      } else {
        flushTrail();
      }
    }
    flushTrail();
  }

  // 注册八角木塔核心碰撞体（防止穿模，同时留出外围回廊与观景台可近身环绕赏析）
  colliders.push({
    type: 'box',
    min: [cx - 5.4 * scale, baseY - 1.5, cz - 5.4 * scale],
    max: [cx + 5.4 * scale, baseY + 23.8 * scale, cz + 5.4 * scale],
  });

  return {
    id: spec.id,
    name: spec.name,
    cx,
    cz,
    baseY,
    group: pagodaGroup,
    terraceGroup,
    tierGroups,
    finialGroup,
    morphBlend: 0,
  };
}

export function createSongPagodas({
  root: worldRoot,
  mats,
  groundAt,
  colliders,
  roads,
  builders = {},
}) {
  const pagodaMats = {
    bluestone: new THREE.MeshStandardMaterial({ color: 0x6f7a78, roughness: 0.86 }),
    carvedWaist: new THREE.MeshStandardMaterial({ color: 0x586362, roughness: 0.88 }),
    vermilion: new THREE.MeshStandardMaterial({ color: 0x8b2f25, roughness: 0.72 }),
    dougongWood: new THREE.MeshStandardMaterial({ color: 0x765338, roughness: 0.80 }),
    dougongDark: new THREE.MeshStandardMaterial({ color: 0x4c3525, roughness: 0.84 }),
    goldWood: new THREE.MeshStandardMaterial({ color: 0x9c7442, roughness: 0.68 }),
    earthWall: new THREE.MeshStandardMaterial({ color: 0xd8ccb4, roughness: 0.90 }),
    latticeGreen: new THREE.MeshStandardMaterial({ color: 0x48685c, roughness: 0.78 }),
    ridgeDark: new THREE.MeshStandardMaterial({ color: 0x353d42, roughness: 0.78 }),
    plaqueBoard: new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.62 }),
    bronzeGold: new THREE.MeshStandardMaterial({
      color: 0xd4ad56,
      emissive: 0x5a3f10,
      emissiveIntensity: 0.22,
      roughness: 0.36,
      metalness: 0.58,
    }),
    bronzeDark: new THREE.MeshStandardMaterial({ color: 0x4b5448, roughness: 0.55, metalness: 0.42 }),
    windowWarm: new THREE.MeshStandardMaterial({
      color: 0xffe2a2,
      emissive: 0xd68428,
      emissiveIntensity: 0.52,
      roughness: 0.52,
    }),
    lanternRed: new THREE.MeshStandardMaterial({
      color: 0xc9412c,
      emissive: 0x942615,
      emissiveIntensity: 0.46,
      roughness: 0.58,
    }),
    innerCoreGlow: new THREE.MeshStandardMaterial({
      color: 0xffdfb0,
      emissive: 0xe39638,
      emissiveIntensity: 0.65,
      roughness: 0.45,
    }),
  };

  const qingxiKnoll = SCENIC_RIVERSIDE_KNOLLS.find(k => k.id === 'qingxi-pagoda-knoll') ?? { x: 16, z: 798 };
  const canglangKnoll = SCENIC_RIVERSIDE_KNOLLS.find(k => k.id === 'canglang-pagoda-knoll') ?? { x: 2618, z: 822 };
  const yunmengKnoll = SCENIC_RIVERSIDE_KNOLLS.find(k => k.id === 'yunmeng-pagoda-knoll') ?? { x: -3985, z: 820 };

  const specs = [
    {
      id: 'qingxi-wangjiang-pagoda',
      name: '清溪望江木塔',
      cx: qingxiKnoll.x,
      cz: qingxiKnoll.z,
      scale: 1.04,
      isPrimary: true,
      // 石阶步道直连清溪县城西门护城石桥桥头 (46, 886)
      connectRoadTo: [46, 886],
    },
    {
      id: 'canglang-pagoda',
      name: '沧浪镇江木塔',
      cx: canglangKnoll.x,
      cz: canglangKnoll.z,
      scale: 0.96,
      isPrimary: false,
      connectRoadTo: [2690, 915],
    },
    {
      id: 'yunmeng-pagoda',
      name: '云梦望湖木塔',
      cx: yunmengKnoll.x,
      cz: yunmengKnoll.z,
      scale: 0.94,
      isPrimary: false,
      connectRoadTo: [-4065, 905],
    },
  ];

  const instances = [];
  const placedSites = [];
  const dynamicExclusions = [];

  for (const spec of specs) {
    const built = buildSingleSongWoodenPagoda({
      spec,
      worldRoot,
      pagodaMats,
      baseMats: mats,
      groundAt,
      colliders,
      roads,
      builders,
    });
    if (!built) continue;
    built.updateSilhouette=distantPagoda(built.group,pagodaMats.windowWarm);
    instances.push(built);
    dynamicExclusions.push(built.group, built.terraceGroup);
    placedSites.push({ kind: 'pagoda', x: built.cx, z: built.cz, name: built.name });
  }

  const noopPagodaMatrix = () => {};
  let animTime = 0;

  // 近距触发「木塔变身 · 榫卯斗拱凌云展构」动态微升分解呼吸与宝珠金相轮旋转，远观恢复严整古塔雄姿
  function update(dt, viewerPosition) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    animTime += dt;

    for (let i = 0; i < instances.length; i++) {
      const inst = instances[i];
      let targetMorph = 0;
      let horizDist = 0;
      if (viewerPosition) {
        const dx = viewerPosition.x - inst.cx;
        const dz = viewerPosition.z - inst.cz;
        horizDist = Math.hypot(dx, dz);
        const vis = horizDist <= 1900;
        if (inst.group.visible !== vis) inst.group.visible = vis;
        if (inst.terraceGroup && inst.terraceGroup.visible !== (horizDist <= 1150)) {
          inst.terraceGroup.visible = horizDist <= 1150;
        }
        if (horizDist < 96) {
          targetMorph = THREE.MathUtils.smoothstep(96 - horizDist, 6, 46);
        }
      }
      inst.morphBlend += (targetMorph - inst.morphBlend) * Math.min(1, dt * 2.4);
      const m = inst.morphBlend;
      inst.updateSilhouette(horizDist,m>.002);

      if (m > 0.002) {
        if (inst.group.updateMatrixWorld === noopPagodaMatrix) {
          delete inst.group.updateMatrixWorld;
        }
        const breathe = 0.76 + 0.24 * Math.sin(animTime * 1.45 + i);
        for (let t = 0; t < inst.tierGroups.length; t++) {
          const tg = inst.tierGroups[t];
          const lift = m * breathe * (t + 1) * 0.26;
          tg.position.y = tg.userData.baseY + lift;
          tg.rotation.y = m * Math.sin(animTime * 0.85 + t * 0.9) * 0.032 * ((t % 2 === 0) ? 1 : -1);
        }
        inst.finialGroup.position.y = inst.finialGroup.userData.baseY + m * breathe * 1.32;
        inst.finialGroup.rotation.y = animTime * 0.55 * m;
      } else if (inst.group.updateMatrixWorld !== noopPagodaMatrix) {
        for (let t = 0; t < inst.tierGroups.length; t++) {
          const tg = inst.tierGroups[t];
          tg.position.y = tg.userData.baseY;
          tg.rotation.y = 0;
        }
        inst.finialGroup.position.y = inst.finialGroup.userData.baseY;
        inst.finialGroup.rotation.y = 0;
        inst.group.updateMatrixWorld(true);
        inst.group.updateMatrixWorld = noopPagodaMatrix;
        if (inst.terraceGroup) {
          inst.terraceGroup.updateMatrixWorld(true);
          inst.terraceGroup.updateMatrixWorld = noopPagodaMatrix;
        }
      }
    }
  }

  return {
    instances,
    primary: instances[0] ?? null,
    placedSites,
    dynamicExclusions,
    update,
  };
}

