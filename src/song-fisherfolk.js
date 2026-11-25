import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { worldToScrollX } from './scroll-world.js';
import { compilePlainWater } from './plains-and-basins.js';
import { buildSongFigure } from './song-creatures.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash = (a, b = 0) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

function createFishingNetTexture() {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  // 先铺一层极淡半透麻纱底韵（防止远景 Mipmap 稀释后整幅渔网凭空消失，远看如烟纱悬垂、近看菱格分明！）
  ctx.fillStyle = 'rgba(198, 184, 150, 0.24)';
  ctx.fillRect(0, 0, size, size);

  // 编织麻线菱形网眼（带粗细微变、网结加粗与上下纲绳包边）
  const step = 20;
  ctx.lineCap = 'round';
  for (let i = -size; i < size * 2; i += step) {
    ctx.strokeStyle = 'rgba(222, 206, 170, 0.92)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(204, 186, 148, 0.90)';
    ctx.beginPath();
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
  }
  // 菱格交叉网结
  ctx.fillStyle = 'rgba(162, 140, 98, 0.96)';
  for (let y = 0; y <= size; y += step * 0.5) {
    const shift = (Math.round(y / (step * 0.5)) % 2) * (step * 0.5);
    for (let x = shift; x <= size; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 2.7, 0, TAU);
      ctx.fill();
    }
  }
  // 上下纲绳包边（顶纲粗绳 + 底纲坠脚绳）
  ctx.fillStyle = 'rgba(148, 124, 84, 0.98)';
  ctx.fillRect(0, 0, size, 9);
  ctx.fillRect(0, size - 7, size, 7);

  // 局部旧渔网破洞（擦除若干网眼形成自然修补/沧桑破损感）
  ctx.globalCompositeOperation = 'destination-out';
  for (const [hx, hy, hr] of [[68, 168, 18], [186, 192, 22], [128, 226, 16]]) {
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, TAU);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDrapedNetGeometry(width, height, sag = 0.22, billow = 0.18, segX = 12, segY = 8) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = 底边, 1 = 顶纲绳
    const topFactor = 1 - v;
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const x = (u - 0.5) * width;
      const catenaryDrop = Math.sin(u * Math.PI) * sag * (0.35 + 0.65 * v);
      const bottomFray = topFactor > 0.82 ? Math.sin(u * 19.0) * 0.08 : 0;
      const y = v * height - catenaryDrop - bottomFray;
      const z = Math.sin(u * Math.PI) * Math.sin(topFactor * Math.PI * 0.85) * billow
        + Math.sin(u * 9.0 + v * 4.0) * 0.035 * topFactor;
      positions.push(x, y, z);
      uvs.push(u * (width * 0.85), (1 - v) * (height * 0.85));
    }
  }
  const stride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildSquareDipNetGeometry(size = 4.1, bellyDrop = 0.68, segs = 10) {
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let iz = 0; iz <= segs; iz++) {
    const vz = iz / segs;
    const z = (vz - 0.5) * size;
    for (let ix = 0; ix <= segs; ix++) {
      const vx = ix / segs;
      const x = (vx - 0.5) * size;
      // 四角高悬于弓竹尖，中心自然下兜成网腹
      const nx = vx * 2 - 1, nz = vz * 2 - 1;
      const cornerLift = (nx * nx + nz * nz) * 0.5; // 四角 = 1，中心 = 0
      const y = (cornerLift - 1) * bellyDrop;
      positions.push(x, y, z);
      uvs.push(vx * 3.2, vz * 3.2);
    }
  }
  const stride = segs + 1;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function createSongFisherfolk({
  root: worldRoot,
  mats,
  plains = [],
  islandSurfaces = [],
  buildings = [],
  roads = [],
  groundAt,
  detailScale = 1,
}) {
  const group = new THREE.Group();
  group.name = 'song-fisherfolk-vignettes';
  worldRoot.add(group);

  const netTex = createFishingNetTexture();
  const fisherMats = {
    oldHullWood: new THREE.MeshStandardMaterial({ color: 0x7a5b3e, roughness: 0.92, side: THREE.DoubleSide }),
     weatheredDeck: new THREE.MeshStandardMaterial({ color: 0x8d6c4b, roughness: 0.90, side: THREE.DoubleSide }),
    darkRibOak: new THREE.MeshStandardMaterial({ color: 0x3b2b1e, roughness: 0.95 }),
    mossyPlank: new THREE.MeshStandardMaterial({ color: 0x465d3f, roughness: 0.94 }),
    bambooPole: new THREE.MeshStandardMaterial({ color: 0x978b56, roughness: 0.86 }),
    wickerStraw: mats.thatch ?? new THREE.MeshStandardMaterial({ color: 0xbba164, roughness: 0.94, side: THREE.DoubleSide }),
    corkFloat: new THREE.MeshStandardMaterial({ color: 0xc89d63, roughness: 0.85 }),
    netMesh: new THREE.MeshStandardMaterial({
      color: 0xe6dcc4,
      map: netTex,
      transparent: true,
      opacity: 0.94,
      alphaTest: 0.04,
      depthWrite: false,
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
  };

  // 按材质分桶收集全部静态几何体，最终仅合并为 6~7 个 Mesh（极低 Draw Call 开销！）
  const buckets = new Map();
  const pushGeom = (geom, mat, matrix) => {
    const g = geom.clone();
    g.applyMatrix4(matrix);
    // 统一只保留 position, normal, uv 以便无冲突合并
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    let list = buckets.get(mat);
    if (!list) { list = []; buckets.set(mat, list); }
    list.push(nonIdx);
  };

  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 7);
  const unitCone = new THREE.ConeGeometry(1, 1, 8);
  const unitSphere = new THREE.SphereGeometry(1, 7, 6);
  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScl = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const upVec = new THREE.Vector3(0, 1, 0);
  const dirVec = new THREE.Vector3();

  const addBox = (mat, size, pos, rot = [0, 0, 0], parentMatrix = null) => {
    tmpEuler.set(rot[0], rot[1], rot[2]);
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(pos[0], pos[1], pos[2]);
    tmpScl.set(size[0], size[1], size[2]);
    tmpMat.compose(tmpPos, tmpQuat, tmpScl);
    if (parentMatrix) tmpMat.premultiply(parentMatrix);
    pushGeom(unitBox, mat, tmpMat);
  };

  const addBeam = (mat, a, b, radius = 0.04, parentMatrix = null) => {
    dirVec.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dirVec.length();
    if (len < 1e-4) return;
    tmpQuat.setFromUnitVectors(upVec, dirVec.multiplyScalar(1 / len));
    tmpPos.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
    tmpScl.set(radius, len, radius);
    tmpMat.compose(tmpPos, tmpQuat, tmpScl);
    if (parentMatrix) tmpMat.premultiply(parentMatrix);
    pushGeom(unitCyl, mat, tmpMat);
  };

  const addShape = (geom, mat, pos, rot = [0, 0, 0], scl = [1, 1, 1], parentMatrix = null) => {
    tmpEuler.set(rot[0], rot[1], rot[2]);
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(pos[0], pos[1], pos[2]);
    tmpScl.set(scl[0], scl[1], scl[2]);
    tmpMat.compose(tmpPos, tmpQuat, tmpScl);
    if (parentMatrix) tmpMat.premultiply(parentMatrix);
    pushGeom(geom, mat, tmpMat);
  };

  const nearBuildingOrRoad = (px, pz, bPad = 4.5, rPad = 3.0) => {
    if (groundAt.isInPaddy?.(px, pz, 2.0) || groundAt.isInPavedZone?.(px, pz, 1.5)) return true;
    for (let i = 0; i < buildings.length; i++) {
      const gp = buildings[i].group?.position;
      if (gp && Math.hypot(gp.x - px, gp.z - pz) < bPad + 3.2) return true;
    }
    const rLimSq = rPad * rPad;
    for (let i = 0; i < roads.length; i++) {
      const samples = roads[i].samples;
      if (!samples) continue;
      for (let j = 0; j < samples.length; j += 2) {
        const dx = samples[j][0] - px, dz = samples[j][2] - pz;
        if (dx * dx + dz * dz < rLimSq) return true;
      }
    }
    return false;
  };

  const usedPositions = [];
  const tooCloseToPlaced = (px, pz, minDist = 11) =>
    usedPositions.some(([ux, uz]) => (ux - px) * (ux - px) + (uz - pz) * (uz - pz) < minDist * minDist);

  // 搜索浅滩搁浅点：y ∈ [-0.05, 0.52]，且 8m 内有真实水面 (y < -0.18)，8m 内亦有干岸 (y > 0.72)
  function findShoalSpot(cx, cz, maxR = 52) {
    for (let r = 0; r <= maxR; r += 4.5) {
      const steps = r === 0 ? 1 : 16;
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * TAU + r * 0.13;
        const px = cx + Math.cos(a) * r;
        const pz = cz + Math.sin(a) * r;
        const gy = groundAt(px, pz);
        if (gy < -0.05 || gy > 0.52) continue;
        if (tooCloseToPlaced(px, pz, 11) || nearBuildingOrRoad(px, pz, 4.2, 2.8)) continue;
        let waterDir = null, hasLand = false;
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * TAU;
          const wx = px + Math.cos(ang) * 7.5, wz = pz + Math.sin(ang) * 7.5;
          if (waterDir === null && groundAt(wx, wz) < -0.18) waterDir = ang;
          if (groundAt(px + Math.cos(ang) * 7.5, pz + Math.sin(ang) * 7.5) > 0.72) hasLand = true;
        }
        if (waterDir !== null && hasLand) {
          return { x: px, y: gy, z: pz, waterDir };
        }
      }
    }
    return null;
  }

  // 搜索临水干岸晒网/扳罾点：y ∈ [0.58, 2.35]，且紧邻真实水面 (12m 内 y < -0.18)
  function findWatersideBankSpot(cx, cz, maxR = 58, waterReach = 12.5) {
    for (let r = 0; r <= maxR; r += 5) {
      const steps = r === 0 ? 1 : 16;
      for (let s = 0; s < steps; s++) {
        const a = (s / steps) * TAU + r * 0.17;
        const px = cx + Math.cos(a) * r;
        const pz = cz + Math.sin(a) * r;
        const gy = groundAt(px, pz);
        if (gy < 0.58 || gy > 2.35) continue;
        if (tooCloseToPlaced(px, pz, 13) || nearBuildingOrRoad(px, pz, 5.2, 3.2)) continue;
        const gSlope = Math.abs(groundAt(px + 2.5, pz) - groundAt(px - 2.5, pz))
          + Math.abs(groundAt(px, pz + 2.5) - groundAt(px, pz - 2.5));
        if (gSlope > 1.25) continue;
        for (let k = 0; k < 16; k++) {
          const ang = (k / 16) * TAU;
          const wx = px + Math.cos(ang) * waterReach;
          const wz = pz + Math.sin(ang) * waterReach;
          if (groundAt(wx, wz) < -0.20) {
            return { x: px, y: gy, z: pz, waterDir: ang };
          }
        }
      }
    }
    return null;
  }

  const stats = { brokenBoats: 0, dryingNets: 0, dipNets: 0 };
  const placedSites = [];

  // ============================================================================
  // 1. 搁浅残破旧渔舟构造器（外露弯曲船肋骨、残缺漏缝船板、半塌破竹篷、断桅残桨、岸桩系缆！）
  //    注意：搁浅破船置于浅滩岸泥，绝不加入 world.boats 数组！
  // ============================================================================
  function buildBeachedBrokenSkiff(spot, seed = 1, overturned = false) {
    const { x, y, z, waterDir } = spot;
    usedPositions.push([x, z]);
    groundAt.addPavedZone?.(x - 3.0, x + 3.0, z - 3.0, z + 3.0);

    const yaw = waterDir + Math.PI * 0.36 + (hash(seed, 3) - 0.5) * 0.55;
    const roll = overturned ? (Math.PI - 0.24 * (seed % 2 ? 1 : -1)) : ((seed % 2 ? 1 : -1) * (0.20 + hash(seed, 7) * 0.08));
    const pitch = (hash(seed, 11) - 0.5) * 0.08;
    const scale = 1.06 + hash(seed, 13) * 0.22;

    const boatM = new THREE.Matrix4();
    tmpEuler.set(pitch, yaw, roll);
    tmpQuat.setFromEuler(tmpEuler);
    tmpPos.set(x, y + (overturned ? 0.56 : 0.14), z);
    tmpScl.setScalar(scale);
    boatM.compose(tmpPos, tmpQuat, tmpScl);

    const halfL = 2.95; // ~5.9m 宋式平底木渔舟，船型轮廓一眼可辨！
    const hullWidthAt = zLocal => {
      const t = Math.min(1, Math.abs(zLocal) / halfL);
      return 0.88 * (1 - t ** 1.75) + 0.20;
    };
    const sheerLiftAt = zLocal => 0.22 * (Math.abs(zLocal) / halfL) ** 1.8;

    // 1) 分段船底厚木板与水线青苔底板（中舱故意缺失一块底板，露出泥沙与龙骨）
    const bottomSegs = 6;
    for (let s = 0; s < bottomSegs; s++) {
      const z0 = THREE.MathUtils.lerp(-halfL * 0.92, halfL * 0.92, s / bottomSegs);
      const z1 = THREE.MathUtils.lerp(-halfL * 0.92, halfL * 0.92, (s + 1) / bottomSegs);
      const zm = (z0 + z1) * 0.5;
      const sl = (z1 - z0) + 0.04;
      const wBot = hullWidthAt(zm) * 1.48;
      const lift = sheerLiftAt(zm) * 0.55;
      const slopeX = (sheerLiftAt(z1) - sheerLiftAt(z0)) * 0.55 / (z1 - z0);
      if (s === 2) {
        // 破洞舱底：仅留左半边残板，右半边豁开见沙！
        addBox(fisherMats.oldHullWood, [wBot * 0.48, 0.06, sl], [-wBot * 0.25, 0.06 + lift, zm], [-slopeX, 0, 0], boatM);
      } else {
        addBox(s === 0 || s === 5 ? fisherMats.mossyPlank : fisherMats.oldHullWood, [wBot, 0.065, sl], [0, 0.06 + lift, zm], [-slopeX, 0, 0], boatM);
      }
    }
    addBeam(fisherMats.darkRibOak, [0, 0.05, -halfL * 0.94], [0, 0.05, halfL * 0.94], 0.055, boatM);

    // 2) 首尾封舱木甲板与昂起船头/船尾挡浪板（奠定经典乌篷渔船剪影！）
    addBox(fisherMats.weatheredDeck, [0.92, 0.06, 1.15], [0, 0.44, halfL * 0.70], [-0.10, 0, 0], boatM);
    addBox(fisherMats.weatheredDeck, [0.96, 0.06, 1.10], [0, 0.43, -halfL * 0.70], [0.10, 0, 0], boatM);
    addBox(fisherMats.darkRibOak, [0.46, 0.36, 0.12], [0, 0.36, halfL * 0.94], [-0.28, 0, 0], boatM);
    addBox(fisherMats.darkRibOak, [0.52, 0.34, 0.12], [0, 0.35, -halfL * 0.94], [0.26, 0, 0], boatM);

    // 3) 两侧弧形分段船舷大木板（上下双层叠板：下层苔痕船帮完整托出船体，上层船舷留出一处沧桑烂断缺口露出船肋！）
    const strakeSegs = 6;
    for (const side of [-1, 1]) {
      for (let s = 0; s < strakeSegs; s++) {
        const z0 = THREE.MathUtils.lerp(-halfL * 0.94, halfL * 0.94, s / strakeSegs);
        const z1 = THREE.MathUtils.lerp(-halfL * 0.94, halfL * 0.94, (s + 1) / strakeSegs);
        const w0 = hullWidthAt(z0), w1 = hullWidthAt(z1);
        const zm = (z0 + z1) * 0.5, wm = (w0 + w1) * 0.5;
        const dx = side * (w1 - w0), dz = z1 - z0;
        const segLen = Math.hypot(dx, dz) + 0.04;
        const yawSeg = Math.atan2(dx, dz);
        const lift = sheerLiftAt(zm);

        // 下层船帮（保持连续完整船壳体量）
        addBox(
          s % 3 === 0 ? fisherMats.mossyPlank : fisherMats.oldHullWood,
          [0.055, 0.24, segLen],
          [side * (wm * 0.88), 0.19 + lift * 0.75, zm],
          [0, yawSeg, -side * 0.24],
          boatM,
        );

        // 上层船舷（向阳一侧中段 s===2 故意朽断缺失，露出内部黑色弯肋骨！）
        const isBrokenGap = (side > 0 && s === 2) || (side < 0 && s === 4 && seed % 2 === 0);
        if (!isBrokenGap) {
          addBox(
            fisherMats.weatheredDeck,
            [0.052, 0.22, segLen],
            [side * wm, 0.39 + lift, zm],
            [0, yawSeg, -side * 0.16],
            boatM,
          );
          // 船舷压顶护木条
          addBeam(
            fisherMats.darkRibOak,
            [side * w0, 0.50 + sheerLiftAt(z0), z0],
            [side * w1, 0.50 + sheerLiftAt(z1), z1],
            0.032,
            boatM,
          );
        } else {
          // 残断参差半截破船板
          addBox(
            fisherMats.oldHullWood,
            [0.048, 0.12, segLen * 0.46],
            [side * wm, 0.33 + lift, zm - segLen * 0.22],
            [0.08, yawSeg, -side * 0.20],
            boatM,
          );
        }
      }
    }

    // 4) 6 道清晰弯曲的暗色老橡木船肋骨与舱内横坐板（从缺口与敞舱一眼可见！）
    for (let r = -2; r <= 3; r++) {
      const rz = (r - 0.5) * 0.72;
      const bw = hullWidthAt(rz);
      const lift = sheerLiftAt(rz);
      addBeam(fisherMats.darkRibOak, [-bw * 0.78, 0.08 + lift * 0.6, rz], [bw * 0.78, 0.08 + lift * 0.6, rz], 0.036, boatM);
      for (const side of [-1, 1]) {
        addBeam(fisherMats.darkRibOak, [side * bw * 0.76, 0.09 + lift * 0.6, rz], [side * bw * 1.01, 0.51 + lift, rz], 0.034, boatM);
      }
      if (r === -1 || r === 2) {
        addBox(fisherMats.weatheredDeck, [bw * 1.85, 0.048, 0.28], [0, 0.36 + lift, rz], [0, 0, r === 2 ? 0.09 : -0.04], boatM);
      }
    }

    // 5) 半塌拱形乌篷篾席残篷（贴合船中舱拱起，一角破损微倾，绝不杂乱竖刺！）
    if (!overturned) {
      const archAngles = [-0.85, -0.42, 0.0, 0.42, 0.85];
      for (let a = 0; a < archAngles.length - 1; a++) {
        const a0 = archAngles[a], a1 = archAngles[a + 1];
        const am = (a0 + a1) * 0.5;
        // 后半截完好乌篷，前半截破损漏空露出竹拱骨
        const panelLen = a >= 2 ? 0.92 : 1.48;
        const pzOff = a >= 2 ? -0.36 : -0.08;
        addBox(
          fisherMats.wickerStraw,
          [0.36, 0.042, panelLen],
          [Math.sin(am) * 0.74, 0.48 + Math.cos(am) * 0.46, pzOff],
          [0.03, 0, -am],
          boatM,
        );
      }
      for (const cz of [-0.74, -0.08, 0.56]) {
        for (let a = 0; a < archAngles.length - 1; a++) {
          const a0 = archAngles[a], a1 = archAngles[a + 1];
          addBeam(
            fisherMats.bambooPole,
            [Math.sin(a0) * 0.76, 0.46 + Math.cos(a0) * 0.47, cz],
            [Math.sin(a1) * 0.76, 0.46 + Math.cos(a1) * 0.47, cz],
            0.022,
            boatM,
          );
        }
      }
    }

    // 船旁系缆老木桩、麻绳、斜搁岸滩的旧木桨与竹鱼篓
    const stakeX = x - Math.cos(waterDir) * 2.65;
    const stakeZ = z - Math.sin(waterDir) * 2.65;
    const stakeG = groundAt(stakeX, stakeZ);
    addBeam(fisherMats.darkRibOak, [stakeX, stakeG - 0.25, stakeZ], [stakeX, stakeG + 0.82, stakeZ], 0.062);
    addBeam(fisherMats.bambooPole, [stakeX, stakeG + 0.64, stakeZ], [x, y + 0.42, z], 0.018);

    const oarX = x + Math.sin(waterDir) * 1.65;
    const oarZ = z - Math.cos(waterDir) * 1.65;
    const oarG = groundAt(oarX, oarZ);
    addBeam(fisherMats.weatheredDeck, [oarX, oarG + 0.05, oarZ], [oarX + 1.25, oarG + 0.26, oarZ + 0.55], 0.028);
    addBox(fisherMats.weatheredDeck, [0.20, 0.032, 0.68], [oarX + 1.42, oarG + 0.29, oarZ + 0.64], [0.16, 0.42, 0.12]);

    addShape(unitCyl, fisherMats.wickerStraw, [stakeX + 0.55, stakeG + 0.20, stakeZ + 0.30], [0.15, seed, Math.PI * 0.46], [0.20, 0.62, 0.20]);
    stats.brokenBoats++;
    return { x, y, z, waterDir };
  }

  // ============================================================================
  // 2. 竹竿晾晒菱纹麻渔网架（竹叉高竿 + 桐木浮子纲绳 + 迎风微鼓透空菱格渔网帘 + 鱼篓修网渔翁）
  // ============================================================================
  const sharedNetPanelA = buildDrapedNetGeometry(3.4, 2.05, 0.20, 0.22, 12, 8);
  const sharedNetPanelB = buildDrapedNetGeometry(3.1, 1.88, 0.24, -0.18, 12, 8);

  function buildDryingFishingNetRack(spot, seed = 1, withFisherman = false) {
    const { x, y, z, waterDir } = spot;
    usedPositions.push([x, z]);
    groundAt.addPavedZone?.(x - 4.0, x + 4.0, z - 2.6, z + 2.6);

    // 平行于水岸线展开两跨晒网竹架，从江面与岸上皆清晰可见！
    const alongYaw = waterDir + Math.PI * 0.5 + (hash(seed, 5) - 0.5) * 0.35;
    const ca = Math.cos(alongYaw), sa = Math.sin(alongYaw);
    const toWorld = (lx, lz) => {
      const wx = x + lx * ca - lz * sa;
      const wz = z + lx * sa + lz * ca;
      return [wx, groundAt(wx, wz), wz];
    };

    const p0 = toWorld(-3.3, 0);
    const p1 = toWorld(0, 0.35);
    const p2 = toWorld(3.1, -0.15);
    if (Math.min(p0[1], p1[1], p2[1]) < 0.35) return false;

    const poles = [
      { p: p0, h: 2.75 },
      { p: p1, h: 2.98 },
      { p: p2, h: 2.68 },
    ];
    for (const [idx, pl] of poles.entries()) {
      const [px, py, pz] = pl.p;
      addBeam(fisherMats.bambooPole, [px, py - 0.2, pz], [px + (idx - 1) * 0.08, py + pl.h, pz], 0.045);
      // 斜撑叉竹竿
      const braceX = px - sa * (idx % 2 ? 0.85 : -0.85);
      const braceZ = pz + ca * (idx % 2 ? 0.85 : -0.85);
      addBeam(fisherMats.bambooPole, [braceX, groundAt(braceX, braceZ) - 0.1, braceZ], [px, py + pl.h * 0.76, pz], 0.032);
    }

    // 两幅自然悬垂的透空菱格麻渔网 + 顶纲桐木浮子串
    const spans = [
      [poles[0], poles[1], sharedNetPanelA, 3.32, 2.05],
      [poles[1], poles[2], sharedNetPanelB, 3.12, 1.88],
    ];
    for (const [aPole, bPole, netGeom, spanW, netH] of spans) {
      const ax = aPole.p[0], ay = aPole.p[1] + aPole.h - 0.16, az = aPole.p[2];
      const bx = bPole.p[0], by = bPole.p[1] + bPole.h - 0.16, bz = bPole.p[2];
      addBeam(fisherMats.corkFloat, [ax, ay, az], [bx, by, bz], 0.018);

      // 沿上纲绳串挂 7 枚棕木梭形浮子
      for (let f = 1; f <= 7; f++) {
        const t = f / 8;
        const fx = THREE.MathUtils.lerp(ax, bx, t);
        const fz = THREE.MathUtils.lerp(az, bz, t);
        const fy = THREE.MathUtils.lerp(ay, by, t) - Math.sin(t * Math.PI) * 0.12;
        addShape(unitSphere, fisherMats.corkFloat, [fx, fy, fz], [0, alongYaw, 0], [0.065, 0.042, 0.042]);
      }

      const midX = (ax + bx) * 0.5;
      const midZ = (az + bz) * 0.5;
      const topMidY = (ay + by) * 0.5;
      const spanYaw = Math.atan2(-(bz - az), bx - ax);
      addShape(
        netGeom,
        fisherMats.netMesh,
        [midX, topMidY - netH, midZ],
        [0, spanYaw, 0],
        [Math.hypot(bx - ax, bz - az) / spanW, 1, 1],
      );
    }

    // 架下叠放竹编鱼篓、虾笼与修网渔翁
    addShape(unitCyl, fisherMats.wickerStraw, [p1[0] + 0.55, p1[1] + 0.22, p1[2] + 0.48], [0.1, seed, Math.PI * 0.48], [0.22, 0.72, 0.22]);
    addShape(unitCone, fisherMats.wickerStraw, [p1[0] - 0.45, p1[1] + 0.28, p1[2] + 0.55], [0, seed * 1.7, 0], [0.34, 0.56, 0.34]);

    if (withFisherman) {
      const fx = p1[0] - sa * 1.15, fz = p1[2] + ca * 1.15;
      const fg = groundAt(fx, fz);
      if (fg > 0.48) {
        const fisher = buildSongFigure({ role: 'rafter', hat: true, cape: seed % 2 === 0, scale: 1.02, seed: 900 + seed });
        fisher.position.set(fx, fg, fz);
        fisher.rotation.y = Math.atan2(p1[0] - fx, p1[2] - fz);
        group.add(fisher);
      }
    }
    stats.dryingNets++;
    return true;
  }

  // ============================================================================
  // 3. 宋画水岸四角「扳罾」大渔网 + 守罾草寮（长竹大罾竿斜挑水面 + 十字弓竹悬吊四角大网！）
  // ============================================================================
  const sharedDipNetGeom = buildSquareDipNetGeometry(4.3, 0.72, 10);

  function buildCantileveredDipNet(spot, seed = 1) {
    const { x, y, z, waterDir } = spot;
    const dirX = Math.cos(waterDir), dirZ = Math.sin(waterDir);
    const sideX = -dirZ, sideZ = dirX;
    // 确认水面正前方 7.5m 处于真实水面，保证四角大渔网悬挑于碧波之上！
    const netCx = x + dirX * 7.4;
    const netCz = z + dirZ * 7.4;
    if (groundAt(netCx, netCz) > -0.15) return false;

    usedPositions.push([x, z], [netCx, netCz]);
    groundAt.addPavedZone?.(x - 3.2, x + 3.2, z - 3.2, z + 3.2);

    // (a) 岸头四柱敞轩平直茅草守罾小草棚（纯木柱 + 直坡茅草顶，绝无白墙或青石块！）
    const hutX = x - dirX * 1.85, hutZ = z - dirZ * 1.85;
    const hutG = groundAt(hutX, hutZ);
    if (hutG > 0.55) {
      const hutM = new THREE.Matrix4();
      tmpEuler.set(0, Math.atan2(dirX, dirZ), 0);
      tmpQuat.setFromEuler(tmpEuler);
      tmpPos.set(hutX, hutG, hutZ);
      tmpScl.set(1, 1, 1);
      hutM.compose(tmpPos, tmpQuat, tmpScl);

      for (const px of [-1.15, 1.15]) for (const pz of [-1.05, 1.05]) {
        addBeam(fisherMats.darkRibOak, [px, -0.2, pz], [px, 2.05, pz], 0.055, hutM);
      }
      addBeam(fisherMats.bambooPole, [-1.25, 2.02, -1.05], [1.25, 2.02, -1.05], 0.042, hutM);
      addBeam(fisherMats.bambooPole, [-1.25, 2.02, 1.05], [1.25, 2.02, 1.05], 0.042, hutM);
      // 双坡平直茅草顶面
      for (const s of [-1, 1]) {
        addBox(fisherMats.wickerStraw, [2.95, 0.14, 1.58], [0, 2.38, s * 0.62], [s * 0.44, 0, 0], hutM);
      }
      addBeam(fisherMats.bambooPole, [-1.52, 2.74, 0], [1.52, 2.74, 0], 0.055, hutM);

      const watcher = buildSongFigure({ role: 'rafter', hat: true, cape: true, scale: 1.0, seed: 1100 + seed });
      watcher.position.set(hutX + dirX * 0.55, hutG, hutZ + dirZ * 0.55);
      watcher.rotation.y = Math.atan2(dirX, dirZ);
      group.add(watcher);
    }

    // (b) 岸沿 A 字重木支枢架与尾部配重压石
    const pivotY = y + 1.55;
    addBeam(fisherMats.darkRibOak, [x + sideX * 0.88 - dirX * 0.45, y - 0.25, z + sideZ * 0.88 - dirZ * 0.45], [x + sideX * 0.42, pivotY + 0.15, z + sideZ * 0.42], 0.072);
    addBeam(fisherMats.darkRibOak, [x - sideX * 0.88 - dirX * 0.45, y - 0.25, z - sideZ * 0.88 - dirZ * 0.45], [x - sideX * 0.42, pivotY + 0.15, z - sideZ * 0.42], 0.072);
    addBeam(fisherMats.darkRibOak, [x - sideX * 0.56, pivotY, z - sideZ * 0.56], [x + sideX * 0.56, pivotY, z + sideZ * 0.56], 0.062);

    // 10.2m 长主罾大竹竿（尾端压坠石，前端挑高至水面正上方 y = 4.35m）
    const tailPt = [x - dirX * 2.4, y + 0.52, z - dirZ * 2.4];
    const tipPt = [netCx, 4.35, netCz];
    addBeam(fisherMats.bambooPole, tailPt, tipPt, 0.056);
    addBox(fisherMats.darkRibOak, [0.52, 0.38, 0.46], [tailPt[0], tailPt[1] - 0.22, tailPt[2]], [0, waterDir, 0]);

    // 悬垂提纲绳 + 十字交叉弯弓竹罾架 + 四角大菱纹渔网（网底轻拂水面 y ≈ 0.28m！）
    const hubPt = [netCx, 2.68, netCz];
    addBeam(fisherMats.corkFloat, tipPt, hubPt, 0.020);
    const halfSpan = 2.12;
    const cornerY = 1.02;
    const corners = [
      [netCx + dirX * halfSpan + sideX * halfSpan, cornerY, netCz + dirZ * halfSpan + sideZ * halfSpan],
      [netCx + dirX * halfSpan - sideX * halfSpan, cornerY, netCz + dirZ * halfSpan - sideZ * halfSpan],
      [netCx - dirX * halfSpan + sideX * halfSpan, cornerY, netCz - dirZ * halfSpan + sideZ * halfSpan],
      [netCx - dirX * halfSpan - sideX * halfSpan, cornerY, netCz - dirZ * halfSpan - sideZ * halfSpan],
    ];
    for (const cPt of corners) {
      const midArc = [(hubPt[0] + cPt[0]) * 0.5, (hubPt[1] + cPt[1]) * 0.5 + 0.36, (hubPt[2] + cPt[2]) * 0.5];
      addBeam(fisherMats.bambooPole, hubPt, midArc, 0.026);
      addBeam(fisherMats.bambooPole, midArc, cPt, 0.022);
    }

    addShape(sharedDipNetGeom, fisherMats.netMesh, [netCx, cornerY, netCz], [0, Math.atan2(dirX, dirZ), 0], [1, 1, 1]);
    stats.dipNets++;
    placedSites.push({ kind: 'weir', scrollX: Math.round(worldToScrollX(netCx)), x: netCx, z: netCz, houses: 0 });
    return true;
  }

  // ============================================================================
  // 4. 全卷水岸布点：重点渔村渡口 + 县城双护城河口 + 内河两岸 + 澄湖月湖天镜湖畔 + 江心渔洲
  // ============================================================================
  // (A) 核心观景渔岸（长桥春渡桥村、晴沙渔岸、平洲远水、清溪东西护城河口、南溪水岸）
  const heroShoreAnchors = [
    { x: -406, z: -18, skiff: true, net: true, dip: false },
    { x: -356, z: -22, skiff: true, net: true, dip: true },
    { x: 564, z: 182, skiff: true, net: true, dip: true },
    { x: 644, z: 182, skiff: true, net: true, dip: false },
    { x: 96, z: -42, skiff: true, net: true, dip: true },
    { x: 42, z: 744, skiff: true, net: true, dip: true },   // 清溪西护城河入江口渔滩！
    { x: 314, z: 746, skiff: true, net: true, dip: true },  // 清溪东护城河入江口渔滩！
    { x: 124, z: 1002, skiff: true, net: false, dip: false },
    { x: 548, z: 818, skiff: true, net: true, dip: true },  // 柳溪月牙澳渔浦！
  ];

  const vignetteSpots = [];
  heroShoreAnchors.forEach((anc, idx) => {
    let baseX = anc.x, baseZ = anc.z;
    let builtSkiff = null;
    if (anc.skiff) {
      const shoal = findShoalSpot(anc.x, anc.z, 54);
      if (shoal) {
        builtSkiff = buildBeachedBrokenSkiff(shoal, 10 + idx * 7, idx % 5 === 4);
        baseX = shoal.x;
        baseZ = shoal.z;
      }
    }
    let builtNet = null;
    if (anc.net) {
      // 紧邻破船干岸（10..18m 内）支起晒网竹架，构成「岸滩破舟 + 渔家晒网」紧凑宋画小景！
      const bank = findWatersideBankSpot(baseX + 8, baseZ, 34, 14.5) ?? findWatersideBankSpot(anc.x + 12, anc.z, 58, 13.5);
      if (bank && buildDryingFishingNetRack(bank, 30 + idx * 11, true)) {
        builtNet = bank;
      }
    }
    let builtDip = null;
    if (anc.dip) {
      const dipSpot = findWatersideBankSpot(baseX - 9, baseZ, 38, 7.6) ?? findWatersideBankSpot(anc.x - 14, anc.z, 62, 7.6);
      if (dipSpot && buildCantileveredDipNet(dipSpot, 50 + idx * 13)) {
        builtDip = dipSpot;
      }
    }
    if (builtSkiff || builtNet || builtDip) {
      vignetteSpots.push({ skiff: builtSkiff, net: builtNet, dip: builtDip });
    }
  });

  // (B) 江南与山阴各大冲积平原的「内陆支江河岸 (channels)」与「内陆湖畔 (lakes)」
  plains.forEach((pl, pIdx) => {
    const { channels, lakes } = compilePlainWater(pl);

    channels.forEach((ch, cIdx) => {
      const pts = ch.samples;
      if (!pts || pts.length < 8) return;
      for (const [sIdx, frac] of [0.22, 0.52, 0.78].entries()) {
        const sp = pts[Math.round(frac * (pts.length - 1))];
        const side = (sIdx + cIdx) % 2 === 0 ? 1 : -1;
        const probeX = sp.x + sp.nx * side * (ch.halfWidth * 0.96);
        const probeZ = sp.z + sp.nz * side * (ch.halfWidth * 0.96);
        const shoal = findShoalSpot(probeX, probeZ, 36);
        if (shoal) buildBeachedBrokenSkiff(shoal, 200 + pIdx * 31 + cIdx * 7 + sIdx, sIdx === 1);
        if (sIdx !== 1) {
          const bank = findWatersideBankSpot(probeX + sp.nx * side * 7, probeZ + sp.nz * side * 7, 38, 13.5);
          if (bank) buildDryingFishingNetRack(bank, 300 + pIdx * 29 + cIdx * 11 + sIdx, sIdx === 0);
        }
        if (sIdx === 0 && cIdx === 0) {
          const dip = findWatersideBankSpot(probeX - sp.tx * 16, probeZ - sp.tz * 16, 44, 7.6);
          if (dip) buildCantileveredDipNet(dip, 400 + pIdx * 19);
        }
      }
    });

    // 湖边破船、晾晒渔网与湖畔扳罾（云梦澄湖、洄水月湖、北麓天镜高山湖！）
    lakes.forEach((lk, lIdx) => {
      const angles = [0.25, 1.35, 2.65, 4.05, 5.25];
      angles.forEach((ang, aIdx) => {
        const edgeX = lk.cx + Math.cos(ang) * lk.rx * 0.96;
        const edgeZ = lk.cz + Math.sin(ang) * lk.rz * 0.96;
        if (aIdx % 2 === 0) {
          const shoal = findShoalSpot(edgeX, edgeZ, 42);
          if (shoal) buildBeachedBrokenSkiff(shoal, 500 + pIdx * 37 + lIdx * 13 + aIdx, aIdx === 2);
        }
        if (aIdx < 3) {
          const bank = findWatersideBankSpot(edgeX, edgeZ, 46, 14);
          if (bank) buildDryingFishingNetRack(bank, 600 + pIdx * 41 + lIdx * 17 + aIdx, aIdx === 0);
        }
        if (aIdx === 1) {
          const dip = findWatersideBankSpot(edgeX, edgeZ, 48, 7.6);
          if (dip) buildCantileveredDipNet(dip, 700 + pIdx * 23 + lIdx * 7);
        }
      });
    });
  });

  // (C) 江天渔村洲渚岸滩（沿江渔村岛屿浅滩点缀搁浅旧木舟与晒网架）
  const islandStep = detailScale >= 0.9 ? 2 : 3;
  for (let i = 0; i < islandSurfaces.length; i += islandStep) {
    const surf = islandSurfaces[i];
    if (surf.rx < 38) continue;
    const ang = hash(i * 17, 5) * TAU;
    const ex = surf.x + Math.cos(ang) * surf.rx * 0.88;
    const ez = surf.z + Math.sin(ang) * surf.rz * 0.88;
    const shoal = findShoalSpot(ex, ez, 32);
    if (shoal) buildBeachedBrokenSkiff(shoal, 800 + i * 7, i % 5 === 0);
    if (i % (islandStep * 2) === 0) {
      const bank = findWatersideBankSpot(ex, ez, 36, 13);
      if (bank) buildDryingFishingNetRack(bank, 950 + i * 11, false);
    }
  }

  // 将所有分桶几何体按 450m 空间网格分片合并（彻底消除 17km 跨江巨型单网格无法剔除与全图投射阴影的 GPU 浪费！）
  const TILE_SZ = 450;
  for (const [mat, list] of buckets.entries()) {
    if (!list.length) continue;
    const isNetMesh = mat === fisherMats.netMesh;
    if (isNetMesh) mat.userData.noCastShadow = true;
    const tileBuckets = new Map();
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      const cx = bb ? (bb.min.x + bb.max.x) * 0.5 : 0;
      const cz = bb ? (bb.min.z + bb.max.z) * 0.5 : 0;
      const key = `${Math.floor(cx / TILE_SZ)},${Math.floor(cz / TILE_SZ)}`;
      let arr = tileBuckets.get(key);
      if (!arr) { arr = []; tileBuckets.set(key, arr); }
      arr.push(g);
    }
    for (const tileList of tileBuckets.values()) {
      const merged = mergeGeometries(tileList, false);
      tileList.forEach(g => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = isNetMesh ? 'song-fishing-nets-merged' : 'song-fisherfolk-props-merged';
      mesh.castShadow = false;
      mesh.receiveShadow = !isNetMesh;
      group.add(mesh);
    }
  }

  unitBox.dispose();
  unitCyl.dispose();
  unitCone.dispose();
  unitSphere.dispose();
  sharedNetPanelA.dispose();
  sharedNetPanelB.dispose();
  sharedDipNetGeom.dispose();

  return {
    root: group,
    stats,
    placedSites,
    vignetteSpots,
    update() {},
  };
}

