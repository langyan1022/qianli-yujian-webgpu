import * as THREE from 'three/webgpu';
import { worldToScrollX } from './scroll-world.js';
import { buildSongFigure, buildAnimatedSongWalker } from './song-creatures.js';
import {
  getWaterfrontPropMaterials,
  addCatenaryRope,
  addRopeWrappedBollard,
  addWickerFishTrap,
  addSwanNeckDockLantern,
} from './waterfront-kit.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function createBannerTexture(charText = '驛', bgHex = '#efe3c6', borderHex = '#27425c', inkHex = '#3a2216') {
  const w = 64, h = 128;
  const data = new Uint8Array(w * h * 4);
  const bg = new THREE.Color(bgHex);
  const border = new THREE.Color(borderHex);
  const ink = new THREE.Color(inkHex);

  // 12×12 正统繁体宋楷点阵纹章（「驛」：馬+睪；「津」：氵+聿，DataTexture 自顶向下翻转 Y 确保字迹正立）
  const glyphMap = charText === '津'
    ? [
        '010000011000',
        '110001111110',
        '000000011000',
        '010011111111',
        '110001011010',
        '000001111110',
        '010000011000',
        '010001111110',
        '110000011000',
        '100011111111',
        '000000011000',
        '000000011000',
      ]
    : [
        '111110111111',
        '101010101101',
        '111110111111',
        '101010001000',
        '111110111111',
        '100000001000',
        '111110011110',
        '000010001000',
        '101010111111',
        '101110001000',
        '010110001000',
        '000100001000',
      ];

  for (let y = 0; y < h; y++) {
    const ty = h - 1 - y; // 令 y=0 对应旗幡顶端 (v=1)，y=h-1 对应下摆流苏 (v=0)
    for (let x = 0; x < w; x++) {
      const idx = (ty * w + x) * 4;
      const onBorder = x < 5 || x >= w - 5 || y < 12 || y >= h - 14 || (y >= h - 22 && (x + y) % 8 < 3);
      let c = onBorder ? border : bg;

      const gx = Math.floor((x - 11) / 3.5);
      const gy = Math.floor((y - 28) / 5.4);
      if (!onBorder && gy >= 0 && gy < glyphMap.length && gx >= 0 && gx < glyphMap[0].length) {
        if (glyphMap[gy][gx] === '1') c = ink;
      }

      const weave = 0.96 + ((x * 7 + y * 13) % 5) * 0.015;
      data[idx] = clamp(Math.round(c.r * 255 * weave), 0, 255);
      data[idx + 1] = clamp(Math.round(c.g * 255 * weave), 0, 255);
      data[idx + 2] = clamp(Math.round(c.b * 255 * weave), 0, 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildPackHorseMesh(mats, transportMats, seed = 1) {
  const g = new THREE.Group();
  const coatMat = seed % 2 === 0 ? transportMats.chestnutHorse : transportMats.dappleHorse;
  const darkMat = transportMats.leatherDark;
  const packMat = transportMats.packCloth;

  const part = (geo, mat, pos, rot = null, sc = null) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    if (rot) m.rotation.set(...rot);
    if (sc) m.scale.set(...sc);
    m.castShadow = false;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // 躯干、颈部、马首与鬃毛
  part(new THREE.CapsuleGeometry(0.32, 0.92, 5, 8), coatMat, [0, 1.06, 0], [Math.PI * 0.5, 0, 0]);
  part(new THREE.CylinderGeometry(0.15, 0.22, 0.58, 7), coatMat, [0, 1.40, 0.52], [0.55, 0, 0]);
  part(new THREE.BoxGeometry(0.22, 0.24, 0.48), coatMat, [0, 1.62, 0.78], [0.38, 0, 0]);
  part(new THREE.BoxGeometry(0.06, 0.48, 0.14), darkMat, [0, 1.46, 0.44], [0.55, 0, 0]);
  // 马耳与马尾
  for (const sx of [-0.07, 0.07]) {
    part(new THREE.ConeGeometry(0.04, 0.13, 5), coatMat, [sx, 1.78, 0.68], [0.2, 0, sx * -1.2]);
  }
  part(new THREE.CylinderGeometry(0.04, 0.08, 0.56, 6), darkMat, [0, 0.96, -0.64], [-0.36, 0, 0]);

  // 鞍鞯与两侧急递文书/商旅驮囊
  part(new THREE.BoxGeometry(0.74, 0.18, 0.58), darkMat, [0, 1.36, -0.02]);
  for (const sx of [-0.38, 0.38]) {
    part(new THREE.BoxGeometry(0.24, 0.36, 0.52), packMat, [sx, 1.18, -0.02], [0, 0, sx > 0 ? -0.12 : 0.12]);
  }

  // 四肢（支持动态行走摆腿）
  const legs = [];
  for (const [lx, lz] of [[-0.17, 0.38], [0.17, 0.38], [-0.17, -0.38], [0.17, -0.38]]) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, 0.90, lz);
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.88, 6), coatMat);
    legMesh.position.y = -0.44;
    legPivot.add(legMesh);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.09, 6), darkMat);
    hoof.position.y = -0.86;
    legPivot.add(hoof);
    g.add(legPivot);
    legs.push(legPivot);
  }

  return { group: g, legs };
}

export function createSongTransportSystem({
  root,
  mats,
  boatMaterials,
  islandSurfaces = [],
  groundAt,
  colliders,
  buildings,
  roads,
  boats,
  southShuttles = [],
  pilingWaterPoints = [],
  placedSites = [],
  mountainSanctuaries = null,
  builders,
}) {
  const { ribbon, box, beam, roof, consolidate, createBoat } = builders;
  const staticGroup = new THREE.Group();
  staticGroup.name = 'song-transport-system-static';
  root.add(staticGroup);

  const wfMats = getWaterfrontPropMaterials(mats);
  const postBannerTex = createBannerTexture('驛', '#efe2c2', '#26425b', '#412316');
  const ferryBannerTex = createBannerTexture('津', '#e8efee', '#1f4952', '#1c2f36');

  const transportMats = {
    stoneBase: new THREE.MeshStandardMaterial({ color: 0x6b706d, roughness: 0.92 }),
    stoneLight: new THREE.MeshStandardMaterial({ color: 0xb7b8b0, roughness: 0.84 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: 0x4b504e, roughness: 0.94 }),
    cypressDark: new THREE.MeshStandardMaterial({ color: 0x433022, roughness: 0.86 }),
    cedarWarm: new THREE.MeshStandardMaterial({ color: 0x7b5638, roughness: 0.82 }),
    slateTile: new THREE.MeshStandardMaterial({ color: 0x353c42, roughness: 0.78 }),
    plasterWall: new THREE.MeshStandardMaterial({ color: 0xebe5d8, roughness: 0.88 }),
    postBanner: new THREE.MeshStandardMaterial({ map: postBannerTex, roughness: 0.85, side: THREE.DoubleSide }),
    ferryBanner: new THREE.MeshStandardMaterial({ map: ferryBannerTex, roughness: 0.85, side: THREE.DoubleSide }),
    beaconGlow: new THREE.MeshStandardMaterial({
      color: 0xffdf9e,
      emissive: 0xffaa44,
      emissiveIntensity: 0.78,
      roughness: 0.45,
    }),
    chestnutHorse: new THREE.MeshStandardMaterial({ color: 0x6e4127, roughness: 0.86 }),
    dappleHorse: new THREE.MeshStandardMaterial({ color: 0x9b8e7e, roughness: 0.86 }),
    leatherDark: new THREE.MeshStandardMaterial({ color: 0x2e2118, roughness: 0.88 }),
    packCloth: new THREE.MeshStandardMaterial({ color: 0x5c7267, roughness: 0.90 }),
  };

  const islandPiers = [];
  const mainlandPiers = [];
  const ferryRoutes = [];
  const feederRoads = [];
  const postStations = [];
  const riverBeacons = [];
  const couriers = [];
  const swayingBanners = [];
  const newSites = [];

  // 预提取全卷现有建筑及院落包围包络，确保新增岛内步道、村落支线与津渡引道 100% 零压房（roadHouseOverlaps === 0）
  const buildingEnvelopes = buildings.map(b => {
    const cy = b?.courtyardFootprint;
    if (Array.isArray(cy) && cy.length >= 3) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of cy) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minZ) minZ = p[1];
        if (p[1] > maxZ) maxZ = p[1];
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;
      const hw = Math.max(2.6, (maxX - minX) * 0.5);
      const hd = Math.max(2.6, (maxZ - minZ) * 0.5);
      return { cx, cz, hw, hd, yaw: 0, r: Math.hypot(hw, hd) };
    }
    const pts = b?.footprint;
    if (pts && pts.length >= 4) {
      const cx = (pts[0][0] + pts[2][0]) * 0.5;
      const cz = (pts[0][1] + pts[2][1]) * 0.5;
      const hw = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) * 0.5;
      const hd = Math.hypot(pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]) * 0.5;
      const yaw = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
      return { cx, cz, hw, hd, yaw, r: Math.hypot(hw, hd) };
    }
    const cx = b?.group?.position?.x ?? ((b?.min?.[0] ?? 0) + (b?.max?.[0] ?? 0)) * 0.5;
    const cz = b?.group?.position?.z ?? ((b?.min?.[2] ?? 0) + (b?.max?.[2] ?? 0)) * 0.5;
    const hw = Math.max(3.2, ((b?.max?.[0] ?? 0) - (b?.min?.[0] ?? 0)) * 0.5);
    const hd = Math.max(3.0, ((b?.max?.[2] ?? 0) - (b?.min?.[2] ?? 0)) * 0.5);
    return { cx, cz, hw, hd, yaw: b?.group?.rotation?.y ?? 0, r: Math.hypot(hw, hd) };
  });

  function pointHitsBuildingEnvelope(px, pz, margin = 2.2) {
    for (let i = 0; i < buildingEnvelopes.length; i++) {
      const env = buildingEnvelopes[i];
      const dx = px - env.cx, dz = pz - env.cz;
      if (dx * dx + dz * dz > (env.r + margin + 1.5) ** 2) continue;
      const c = Math.cos(-env.yaw), s = Math.sin(-env.yaw);
      const lx = Math.abs(dx * c - dz * s);
      const lz = Math.abs(dx * s + dz * c);
      if (lx <= env.hw + margin && lz <= env.hd + margin) return true;
    }
    return false;
  }

  function segmentHitsBuildingEnvelope(ax, az, bx, bz, margin = 2.0) {
    const segLen = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.ceil(segLen / 1.2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      if (pointHitsBuildingEnvelope(ax + (bx - ax) * t, az + (bz - az) * t, margin)) return true;
    }
    return false;
  }

  function isOpenWater(x, z, radius = 5.2, maxGround = -0.23) {
    if (groundAt(x, z) > maxGround) return false;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      if (groundAt(x + Math.cos(a) * radius, z + Math.sin(a) * radius) > maxGround + 0.03) return false;
    }
    return true;
  }

  function isInsideUrbanWalledCity(x, z) {
    if (x >= 55 && x <= 302 && z >= 780 && z <= 992) return true; // 清溪县城
    if (x >= 4096 && x <= 4624 && z >= 748 && z <= 1236) return true; // 锦溪州城
    if (x >= -2890 && x <= -2390 && z >= -1840 && z <= -1390) return true; // 云朔军州城
    return false;
  }

  // 安全铺设陆路支线/岛内步道（自动绕障 + 严格零压房校验 + 数值宽度杜绝 NaN）
  function routeSafeTransportRoad(waypoints2D, width = 2.15, roadMat = mats.gravelRoad ?? mats.dirtRoad, minGround = 0.72) {
    const numWidth = Number(width) > 0 ? Number(width) : 2.15;
    if (!waypoints2D || waypoints2D.length < 2) return [];

    let chains = [];
    if (groundAt.collisionGuard) {
      chains = groundAt.collisionGuard.routeRoadSamples(waypoints2D, numWidth, groundAt, {
        minGround,
        maxGround: 28,
        yOffset: 0.06,
        stepLen: 1.75,
        pad: 0.85,
        maxGrade: 0.185,
        maxCrossSlope: 0.30,
      });
    } else {
      const sampled = waypoints2D.map(([x, z]) => [x, groundAt(x, z) + 0.06, z]);
      chains = [sampled];
    }

    const built = [];
    const safePad = numWidth * 0.5 + 0.75;
    for (const rawChain of chains) {
      const clean = [];
      for (let i = 0; i < rawChain.length; i++) {
        const pt = rawChain[i];
        if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !Number.isFinite(pt[2])) continue;
        if (pt[1] < minGround) continue;
        if (pointHitsBuildingEnvelope(pt[0], pt[2], safePad)) continue;
        if (clean.length > 0) {
          const prev = clean[clean.length - 1];
          const d = Math.hypot(pt[0] - prev[0], pt[2] - prev[2]);
          if (d < 0.55) continue;
          if (d > 14 || segmentHitsBuildingEnvelope(prev[0], prev[2], pt[0], pt[2], safePad)) {
            if (clean.length >= 3) {
              const meshRoad = ribbon(staticGroup, clean.slice(), numWidth, roadMat, 0, 1);
              roads.push({ mesh: meshRoad, samples: clean.slice(), width: numWidth });
              built.push(clean.slice());
            }
            clean.length = 0;
          }
        }
        clean.push([pt[0], pt[1], pt[2]]);
      }
      if (clean.length >= 3) {
        const meshRoad = ribbon(staticGroup, clean, numWidth, roadMat, 0, 1);
        roads.push({ mesh: meshRoad, samples: clean, width: numWidth });
        built.push(clean);
      }
    }
    if (built.length > 0) groundAt.collisionGuard?.syncRoads();
    return built;
  }

  // 营建宋制青石驳岸穿桩栈桥渡口码头（含待渡方亭/津渡招幌、缠绳缆桩、鹅颈风灯与停泊乌篷渡舟）
  function buildSongFerryPier({
    shoreX,
    shoreZ,
    tipX,
    tipZ,
    withWaitingPavilion = true,
    withMooredBoat = true,
    seed = 1,
  }) {
    const dx = tipX - shoreX, dz = tipZ - shoreZ;
    const pierLen = Math.hypot(dx, dz);
    if (pierLen < 6.5 || pierLen > 34) return null;
    const dirX = dx / pierLen, dirZ = dz / pierLen;
    const sideX = -dirZ, sideZ = dirX;
    const yaw = Math.atan2(dirX, dirZ);

    const shoreY = Math.max(0.75, groundAt(shoreX, shoreZ));
    const deckEndY = 1.46;
    const deckStartY = clamp(shoreY + 0.14, 1.05, 2.25);
    const pierWidth = 2.65;

    // 1) 岸头青石驳岸踏道台座
    const headDrop = Math.max(1.15, deckStartY - groundAt(shoreX, shoreZ) + 0.85);
    const headBase = box(
      staticGroup,
      [pierWidth + 1.1, headDrop, 3.2],
      [shoreX - dirX * 0.9, deckStartY - headDrop * 0.5, shoreZ - dirZ * 0.9],
      transportMats.stoneBase,
    );
    headBase.rotation.y = yaw;
    const headCap = box(
      staticGroup,
      [pierWidth + 0.8, 0.14, 2.9],
      [shoreX - dirX * 0.9, deckStartY + 0.05, shoreZ - dirZ * 0.9],
      transportMats.stoneLight,
    );
    headCap.rotation.y = yaw;
    groundAt.addPavedZone?.(shoreX - 3.6, shoreX + 3.6, shoreZ - 3.6, shoreZ + 3.6);

    // 2) 穿桩楠木栈桥甲板与纵横梁架
    const segCount = Math.max(5, Math.ceil(pierLen / 2.2));
    const pierSamples = [];
    for (let i = 0; i <= segCount; i++) {
      const t = i / segCount;
      pierSamples.push([
        THREE.MathUtils.lerp(shoreX, tipX, t),
        THREE.MathUtils.lerp(deckStartY, deckEndY, t),
        THREE.MathUtils.lerp(shoreZ, tipZ, t),
      ]);
    }
    ribbon(staticGroup, pierSamples, pierWidth, mats.woodLight ?? transportMats.cedarWarm, 0, 1);

    for (let i = 1; i < pierSamples.length; i++) {
      const a = pierSamples[i - 1], b = pierSamples[i];
      const segL = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const midX = (a[0] + b[0]) * 0.5, midY = (a[1] + b[1]) * 0.5, midZ = (a[2] + b[2]) * 0.5;
      const plank = box(staticGroup, [pierWidth, 0.16, segL * 0.94], [midX, midY - 0.09, midZ], mats.wood ?? transportMats.cedarWarm);
      plank.rotation.y = yaw;
      for (const sSign of [-1, 1]) {
        const off = sSign * (pierWidth * 0.5 - 0.14);
        beam(
          staticGroup,
          [a[0] + sideX * off, a[1] - 0.20, a[2] + sideZ * off],
          [b[0] + sideX * off, b[1] - 0.20, b[2] + sideZ * off],
          0.068,
          transportMats.cypressDark,
          6,
        );
      }
    }

    // 栈桥水下群桩、绿苔桩套与系船缠绳木桩
    const pileSteps = Math.max(3, Math.floor(pierLen / 4.2));
    let prevBollardL = null, prevBollardR = null;
    for (let p = 1; p <= pileSteps; p++) {
      const t = p / pileSteps;
      const px = THREE.MathUtils.lerp(shoreX, tipX, t);
      const pz = THREE.MathUtils.lerp(shoreZ, tipZ, t);
      const py = THREE.MathUtils.lerp(deckStartY, deckEndY, t);
      const gHere = groundAt(px, pz);
      const inWater = gHere < 0.08;

      for (const sSign of [-1, 1]) {
        const bx = px + sideX * sSign * (pierWidth * 0.5 - 0.12);
        const bz = pz + sideZ * sSign * (pierWidth * 0.5 - 0.12);
        const topY = p >= pileSteps - 1 ? py + 0.62 : py + 0.26;
        const botY = Math.min(-0.85, gHere - 0.45);
        if (p === pileSteps) {
          addRopeWrappedBollard(staticGroup, bx, botY, topY, bz, 0.125, mats);
        } else {
          beam(staticGroup, [bx, botY, bz], [bx, topY, bz], 0.11, transportMats.cypressDark, 6);
          if (inWater) {
            beam(staticGroup, [bx, -0.38, bz], [bx, 0.36, bz], 0.13, wfMats.wetMossTimber, 7);
          }
        }
        if (inWater) pilingWaterPoints.push([bx, 0, bz, 0.13]);

        if (p >= pileSteps - 1) {
          const topPt = [bx, topY - 0.08, bz];
          if (sSign < 0) {
            if (prevBollardL) addCatenaryRope(staticGroup, prevBollardL, topPt, 0.14, 0.020, wfMats.hempRope, 6);
            prevBollardL = topPt;
          } else {
            if (prevBollardR) addCatenaryRope(staticGroup, prevBollardR, topPt, 0.14, 0.020, wfMats.hempRope, 6);
            prevBollardR = topPt;
          }
        }
      }
      if (inWater && p < pileSteps) {
        const lx = px - sideX * (pierWidth * 0.46), lz = pz - sideZ * (pierWidth * 0.46);
        const rx = px + sideX * (pierWidth * 0.46), rz = pz + sideZ * (pierWidth * 0.46);
        beam(staticGroup, [lx, 0.16, lz], [rx, py - 0.20, rz], 0.048, mats.wood ?? transportMats.cedarWarm, 5);
      }
    }

    // 栈桥端头鹅颈风灯与竹编鱼篓点景
    addSwanNeckDockLantern(
      staticGroup,
      tipX + sideX * (pierWidth * 0.44),
      deckEndY,
      tipZ + sideZ * (pierWidth * 0.44),
      dirX,
      dirZ,
      mats,
      true,
    );
    addWickerFishTrap(
      staticGroup,
      tipX - sideX * (pierWidth * 0.34) - dirX * 1.1,
      deckEndY + 0.14,
      tipZ - sideZ * (pierWidth * 0.34) - dirZ * 1.1,
      yaw + 0.4,
      0,
      0.86,
      mats,
    );

    // 津渡招幌旗杆（「津」字水埠望旗）
    const poleX = shoreX + sideX * 2.15 - dirX * 0.6;
    const poleZ = shoreZ + sideZ * 2.15 - dirZ * 0.6;
    const poleG = Math.max(0.7, groundAt(poleX, poleZ));
    beam(staticGroup, [poleX, poleG - 0.2, poleZ], [poleX, poleG + 4.45, poleZ], 0.065, transportMats.cypressDark, 6);
    beam(
      staticGroup,
      [poleX, poleG + 4.30, poleZ],
      [poleX + dirX * 1.05, poleG + 4.30, poleZ + dirZ * 1.05],
      0.038,
      transportMats.cedarWarm,
      5,
    );
    const flagMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.55), transportMats.ferryBanner);
    flagMesh.position.set(poleX + dirX * 0.56, poleG + 3.48, poleZ + dirZ * 0.56);
    flagMesh.rotation.y = Math.atan2(-dirZ, dirX);
    flagMesh.castShadow = false;
    root.add(flagMesh);
    swayingBanners.push({ mesh: flagMesh, baseRotY: flagMesh.rotation.y, phase: seed * 1.7 });

    // 3) 岸畔飞檐待渡凉亭（大中型洲渚与陆岸渡口配置）
    let landAnchor = [shoreX - dirX * 1.8, shoreZ - dirZ * 1.8];
    if (withWaitingPavilion) {
      const pavX = shoreX - dirX * 4.4 + sideX * 0.4;
      const pavZ = shoreZ - dirZ * 4.4 + sideZ * 0.4;
      const pavG = groundAt(pavX, pavZ);
      if (
        pavG >= 0.85 &&
        !pointHitsBuildingEnvelope(pavX, pavZ, 4.6) &&
        !groundAt.collisionGuard?.pointInObstacle(pavX, pavZ, 2.8)
      ) {
        const pavFloorY = pavG + 0.22;
        const pavGrp = new THREE.Group();
        pavGrp.position.set(pavX, pavFloorY, pavZ);
        pavGrp.rotation.y = yaw;
        staticGroup.add(pavGrp);

        box(pavGrp, [3.6, 0.56, 3.6], [0, -0.22, 0], transportMats.stoneBase);
        box(pavGrp, [3.36, 0.12, 3.36], [0, 0.06, 0], transportMats.stoneLight);
        for (const cx of [-1.28, 1.28]) {
          for (const cz of [-1.28, 1.28]) {
            beam(pavGrp, [cx, 0.12, cz], [cx, 2.48, cz], 0.095, transportMats.cypressDark, 7);
          }
        }
        for (const sSign of [-1, 1]) {
          box(pavGrp, [0.34, 0.34, 2.2], [sSign * 1.16, 0.28, 0], transportMats.cedarWarm);
        }
        roof(pavGrp, 4.45, 4.45, 1.48, [0, 2.52, 0], mats, transportMats.slateTile);
        groundAt.addPavedZone?.(pavX - 2.6, pavX + 2.6, pavZ - 2.6, pavZ + 2.6);
        groundAt.collisionGuard?.registerObstacle({
          x: pavX,
          z: pavZ,
          width: 3.8,
          depth: 3.8,
          yaw,
          kind: 'ferry-pavilion',
          ref: pavGrp,
        });

        const traveler = buildSongFigure({
          role: seed % 2 === 0 ? 'scholar' : 'farmer',
          carrying: true,
          hat: seed % 2 === 1,
          scale: 0.98,
          seed: 2100 + seed * 11,
        });
        traveler.position.set(pavX + dirX * 0.4, pavFloorY + 0.12, pavZ + dirZ * 0.4);
        traveler.rotation.y = yaw;
        root.add(traveler);
        landAnchor = [pavX - dirX * 2.5, pavZ - dirZ * 2.5];
      }
    }

    // 4) 栈桥外侧真实深水停泊乌篷渡船（严格校验 groundAt < -0.24 杜绝搁浅！）
    let mooredBoat = null;
    if (withMooredBoat && createBoat && boatMaterials) {
      const boatCandidates = [
        [tipX + sideX * 3.1 + dirX * 1.6, tipZ + sideZ * 3.1 + dirZ * 1.6, yaw + Math.PI * 0.06],
        [tipX - sideX * 3.1 + dirX * 1.6, tipZ - sideZ * 3.1 + dirZ * 1.6, yaw - Math.PI * 0.06],
        [tipX + dirX * 5.2, tipZ + dirZ * 5.2, yaw + Math.PI * 0.5],
      ];
      for (const [bx, bz, byaw] of boatCandidates) {
        if (isOpenWater(bx, bz, 5.4, -0.24)) {
          mooredBoat = createBoat(boatMaterials, { canopy: true, action: 'idle' });
          mooredBoat.scale.setScalar(0.92);
          mooredBoat.position.set(bx, 0.25, bz);
          mooredBoat.rotation.y = byaw;
          Object.assign(mooredBoat.userData, {
            origin: mooredBoat.position.clone(),
            phase: seed * 0.9,
            speed: 0,
          });
          root.add(mooredBoat);
          boats.push(mooredBoat);
          addCatenaryRope(
            staticGroup,
            [tipX + sideX * (pierWidth * 0.44), deckEndY + 0.46, tipZ + sideZ * (pierWidth * 0.44)],
            [bx - dirX * 0.9, 0.76, bz - dirZ * 0.9],
            0.24,
            0.020,
            wfMats.hempRope,
            7,
          );
          break;
        }
      }
    }

    colliders.push({
      type: 'box',
      min: [Math.min(shoreX, tipX) - 1.5, 0.8, Math.min(shoreZ, tipZ) - 1.5],
      max: [Math.max(shoreX, tipX) + 1.5, deckStartY + 0.35, Math.max(shoreZ, tipZ) + 1.5],
    });

    return {
      shoreX,
      shoreZ,
      tipX,
      tipZ,
      dirX,
      dirZ,
      landAnchor,
      mooredBoat,
    };
  }

  // ==========================================================================
  // 一、全卷有人洲岛渡口全覆盖（有人小岛必配码头 + 岛内连村步道 + 对岸接驳码头与横水渡船）
  // ==========================================================================
  islandSurfaces.forEach((surface, idx) => {
    if (!surface || !Number.isFinite(surface.x) || !Number.isFinite(surface.z)) return;
    // 卷首桥村与东桥头洲渚已有主虹桥及主栈桥码头（[-390, -50], [-260, -45]）
    if (Math.hypot(surface.x + 390, surface.z + 50) < 35) return;
    if (Math.hypot(surface.x + 260, surface.z + 45) < 30) return;

    const memberBuildings = [];
    for (let bIdx = 0; bIdx < buildingEnvelopes.length; bIdx++) {
      const env = buildingEnvelopes[bIdx];
      const ux = (env.cx - surface.x) / (surface.rx + 12);
      const uz = (env.cz - surface.z) / (surface.rz + 12);
      if (ux * ux + uz * uz <= 1.04) memberBuildings.push(env);
    }

    const hasSite = placedSites.some(site => {
      if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.z)) return false;
      if (!['water-village', 'village', 'estate', 'pavilion', 'town'].includes(site.kind)) return false;
      const ux = (site.x - surface.x) / (surface.rx + 10);
      const uz = (site.z - surface.z) / (surface.rz + 10);
      return ux * ux + uz * uz <= 1.0;
    });

    if (memberBuildings.length === 0 && !hasSite) return;

    // 计算岛上聚落重心，以便码头与岛上村巷顺畅相连
    let hubX = surface.x, hubZ = surface.z;
    if (memberBuildings.length > 0) {
      hubX = memberBuildings.reduce((s, b) => s + b.cx, 0) / memberBuildings.length;
      hubZ = memberBuildings.reduce((s, b) => s + b.cz, 0) / memberBuildings.length;
    }

    // 环岛 28 个方向择最优深水岸线（岸头平整无屋、向外 10~26m 即达真实开阔深水）
    let bestRay = null;
    let bestRayScore = -Infinity;
    const maxMarch = Math.max(surface.rx, surface.rz) + 34;

    for (let aStep = 0; aStep < 28; aStep++) {
      const ang = (aStep / 28) * TAU;
      const dirX = Math.cos(ang), dirZ = Math.sin(ang);
      let shoreR = null;
      let waterR = null;
      for (let r = 4; r <= maxMarch; r += 2.0) {
        const px = surface.x + dirX * r;
        const pz = surface.z + dirZ * r;
        const g = groundAt(px, pz);
        if (g >= 0.76) {
          shoreR = r;
          waterR = null;
        } else if (shoreR !== null && r - shoreR >= 9.5 && r - shoreR <= 26) {
          if (isOpenWater(px, pz, 5.5, -0.25)) {
            waterR = r;
            break;
          }
        } else if (shoreR !== null && r - shoreR > 26) {
          break;
        }
      }
      if (shoreR === null || waterR === null) continue;

      const sx = surface.x + dirX * shoreR;
      const sz = surface.z + dirZ * shoreR;
      const tx = surface.x + dirX * waterR;
      const tz = surface.z + dirZ * waterR;

      if (pointHitsBuildingEnvelope(sx, sz, 4.2)) continue;
      if (groundAt.collisionGuard?.pointInObstacle(sx, sz, 3.2)) continue;
      // 避开既有船只 12m 内，防止与吊脚水村原停泊渔舟重叠
      if (boats.some(b => Math.hypot(b.position.x - tx, b.position.z - tz) < 13.5)) continue;

      // 优先选择朝向陆岸/邻近主航道且栈桥短促利落的方位
      let mainlandBonus = 0;
      for (let mr = waterR + 45; mr <= waterR + 340; mr += 18) {
        const mg = groundAt(surface.x + dirX * mr, surface.z + dirZ * mr);
        if (mg >= 0.95) {
          mainlandBonus = (380 - (mr - waterR)) * 0.08;
          break;
        }
      }
      const distHub = Math.hypot(sx - hubX, sz - hubZ);
      const score = mainlandBonus - (waterR - shoreR) * 1.1 - distHub * 0.12;
      if (score > bestRayScore) {
        bestRayScore = score;
        bestRay = { sx, sz, tx, tz, dirX, dirZ, waterR };
      }
    }

    if (!bestRay) return;

    const pier = buildSongFerryPier({
      shoreX: bestRay.sx,
      shoreZ: bestRay.sz,
      tipX: bestRay.tx,
      tipZ: bestRay.tz,
      withWaitingPavilion: surface.rx >= 56 && surface.rz >= 26,
      withMooredBoat: true,
      seed: 10 + idx,
    });
    if (!pier) return;

    islandPiers.push({
      islandX: surface.x,
      islandZ: surface.z,
      houses: memberBuildings.length,
      ...pier,
    });
    newSites.push({
      kind: 'ferry-pier',
      scrollX: Math.round(worldToScrollX(pier.shoreX)),
      x: pier.shoreX,
      z: pier.shoreZ,
      houses: 0,
    });

    // 岛内步道：将码头岸口与岛上聚落外缘或既有村道顺畅连通
    let islandRoadTarget = null;
    let bestRoadDist = 95;
    for (const r of roads) {
      for (let s = 0; s < (r?.samples?.length ?? 0); s += 2) {
        const pt = r.samples[s];
        const ux = (pt[0] - surface.x) / (surface.rx + 8);
        const uz = (pt[2] - surface.z) / (surface.rz + 8);
        if (ux * ux + uz * uz > 1.0) continue;
        const d = Math.hypot(pt[0] - pier.landAnchor[0], pt[2] - pier.landAnchor[1]);
        if (d > 4.5 && d < bestRoadDist) {
          bestRoadDist = d;
          islandRoadTarget = [pt[0], pt[2]];
        }
      }
    }
    if (!islandRoadTarget && memberBuildings.length > 0) {
      // 若岛上尚无道路（如 [92, -60] 五户江心小岛），在屋前干地铺设村前步道直通码头！
      let bestFront = null;
      let bestFrontD = Infinity;
      for (const b of memberBuildings) {
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * TAU;
          const fx = b.cx + Math.cos(ang) * (b.r + 3.2);
          const fz = b.cz + Math.sin(ang) * (b.r + 3.2);
          if (groundAt(fx, fz) < 0.80) continue;
          if (pointHitsBuildingEnvelope(fx, fz, 2.1)) continue;
          const d = Math.hypot(fx - pier.landAnchor[0], fz - pier.landAnchor[1]);
          if (d > 4.0 && d < bestFrontD) {
            bestFrontD = d;
            bestFront = [fx, fz];
          }
        }
      }
      islandRoadTarget = bestFront;
    }

    if (islandRoadTarget && groundAt(pier.landAnchor[0], pier.landAnchor[1]) >= 0.72) {
      const midX = (pier.landAnchor[0] + islandRoadTarget[0]) * 0.5;
      const midZ = (pier.landAnchor[1] + islandRoadTarget[1]) * 0.5;
      const wps = groundAt(midX, midZ) >= 0.75
        ? [pier.landAnchor, [midX, midZ], islandRoadTarget]
        : [pier.landAnchor, islandRoadTarget];
      routeSafeTransportRoad(wps, 1.95, mats.flagstoneRoad ?? mats.gravelRoad, 0.70);
    }

    // 搜索对岸陆路接驳码头与 100% 连续深水横水渡航线
    if (ferryRoutes.length < 9) {
      let oppShore = null;
      let oppWaterTip = null;
      for (let d = 58; d <= 360; d += 4) {
        const px = bestRay.tx + bestRay.dirX * d;
        const pz = bestRay.tz + bestRay.dirZ * d;
        const g = groundAt(px, pz);
        if (g < -0.22) {
          oppWaterTip = [px, pz, d];
        } else if (g >= 0.90 && oppWaterTip && d - oppWaterTip[2] <= 24) {
          // 确认对岸不是另一座极小沙洲，而是大片陆岸或大型洲岛，且避开主城墙内
          const inlandX = px + bestRay.dirX * 18;
          const inlandZ = pz + bestRay.dirZ * 18;
          if (
            groundAt(inlandX, inlandZ) >= 0.95 &&
            groundAt(px, pz) <= 4.6 &&
            !isInsideUrbanWalledCity(px, pz) &&
            !pointHitsBuildingEnvelope(px, pz, 5.0) &&
            !groundAt.collisionGuard?.pointInObstacle(px, pz, 3.8) &&
            !mainlandPiers.some(mp => Math.hypot(mp.shoreX - px, mp.shoreZ - pz) < 95)
          ) {
            oppShore = [px, pz];
          }
          break;
        } else if (g >= -0.15) {
          // 中途遇到浅滩阻隔则放弃直线渡船
          break;
        }
      }

      if (oppShore && oppWaterTip) {
        const mTipX = oppWaterTip[0] - bestRay.dirX * 3.0;
        const mTipZ = oppWaterTip[1] - bestRay.dirZ * 3.0;
        const ferryFrom = [bestRay.tx + bestRay.dirX * 7.5, bestRay.tz + bestRay.dirZ * 7.5];
        const ferryTo = [mTipX - bestRay.dirX * 7.5, mTipZ - bestRay.dirZ * 7.5];
        const channelLen = Math.hypot(ferryTo[0] - ferryFrom[0], ferryTo[1] - ferryFrom[1]);

        let channelAllDeep = channelLen >= 40 && isOpenWater(mTipX, mTipZ, 5.2, -0.24);
        if (channelAllDeep) {
          for (let s = 0; s <= 24; s++) {
            const t = s / 24;
            const cx = THREE.MathUtils.lerp(ferryFrom[0], ferryTo[0], t);
            const cz = THREE.MathUtils.lerp(ferryFrom[1], ferryTo[1], t);
            if (!isOpenWater(cx, cz, 4.2, -0.22)) {
              channelAllDeep = false;
              break;
            }
          }
        }

        if (channelAllDeep) {
          const mPier = buildSongFerryPier({
            shoreX: oppShore[0],
            shoreZ: oppShore[1],
            tipX: mTipX,
            tipZ: mTipZ,
            withWaitingPavilion: true,
            withMooredBoat: false,
            seed: 120 + idx,
          });
          if (mPier) {
            mainlandPiers.push(mPier);
            // 将对岸接驳码头并入陆上主干路网
            let nearestMainRoad = null;
            let bestMRD = 240;
            for (const r of roads) {
              for (let s = 0; s < (r?.samples?.length ?? 0); s += 3) {
                const pt = r.samples[s];
                const d = Math.hypot(pt[0] - mPier.landAnchor[0], pt[2] - mPier.landAnchor[1]);
                if (d > 8 && d < bestMRD) {
                  bestMRD = d;
                  nearestMainRoad = [pt[0], pt[2]];
                }
              }
            }
            if (nearestMainRoad) {
              const dryPath = true;
              let canLink = dryPath;
              for (let k = 1; k <= 7; k++) {
                const t = k / 8;
                const lx = THREE.MathUtils.lerp(mPier.landAnchor[0], nearestMainRoad[0], t);
                const lz = THREE.MathUtils.lerp(mPier.landAnchor[1], nearestMainRoad[1], t);
                if (groundAt(lx, lz) < 0.78) { canLink = false; break; }
              }
              if (canLink) {
                routeSafeTransportRoad([mPier.landAnchor, nearestMainRoad], 2.25, mats.gravelRoad ?? mats.dirtRoad, 0.75);
              }
            }

            // 生成往返横水渡船并挂载入 southShuttles
            if (createBoat && boatMaterials) {
              const initPhase = (ferryRoutes.length * 1.15) % TAU;
              const initT = (Math.sin(initPhase) + 1) * 0.5;
              const shuttleBoat = createBoat(boatMaterials, { canopy: true, action: 'pole' });
              shuttleBoat.scale.setScalar(0.94);
              shuttleBoat.position.set(
                THREE.MathUtils.lerp(ferryFrom[0], ferryTo[0], initT),
                0.25,
                THREE.MathUtils.lerp(ferryFrom[1], ferryTo[1], initT),
              );
              Object.assign(shuttleBoat.userData, {
                origin: shuttleBoat.position.clone(),
                phase: initPhase,
                speed: 0,
              });
              root.add(shuttleBoat);
              boats.push(shuttleBoat);
              const routeRec = {
                boat: shuttleBoat,
                from: ferryFrom,
                to: ferryTo,
                routeLen: channelLen,
                phase: initPhase,
                linearSpeed: 0.96,
              };
              southShuttles.push(routeRec);
              ferryRoutes.push(routeRec);
            }
          }
        }
      }
    }
  });

  // ==========================================================================
  // 二、陆上聚落与盘山道出口「村村通」支线补齐（自动衔接主干官道，零断头村）
  // ==========================================================================
  const feederHubCandidates = [];
  for (const site of placedSites) {
    if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.z)) continue;
    if (!['village', 'estate', 'town'].includes(site.kind)) continue;
    if (isInsideUrbanWalledCity(site.x, site.z)) continue;
    // 跳过江心洲岛（已由上方渡口系统处理）
    const onIsland = islandSurfaces.some(s => {
      const ux = (site.x - s.x) / (s.rx + 10);
      const uz = (site.z - s.z) / (s.rz + 10);
      return ux * ux + uz * uz <= 1.02;
    });
    if (!onIsland && groundAt(site.x, site.z) >= 1.0) {
      feederHubCandidates.push([site.x, site.z]);
    }
  }
  for (const trail of mountainSanctuaries?.mountainTrails ?? []) {
    const endPt = trail?.samples?.at(-1);
    if (endPt && !trail.joinedRoad && endPt[1] <= 5.5) {
      feederHubCandidates.push([endPt[0], endPt[2]]);
    }
  }

  for (const [hx, hz] of feederHubCandidates) {
    if (feederRoads.length >= 26) break;
    if (groundAt.collisionGuard?.pointNearRoad(hx, hz, 19)) continue;

    // 择聚落外缘无建筑干地作为支线起点
    let startPt = null;
    for (const rTry of [0, 10, 16, 22]) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * TAU;
        const sx = hx + (rTry === 0 ? 0 : Math.cos(ang) * rTry);
        const sz = hz + (rTry === 0 ? 0 : Math.sin(ang) * rTry);
        if (groundAt(sx, sz) >= 0.95 && !pointHitsBuildingEnvelope(sx, sz, 3.2) && !groundAt.collisionGuard?.pointInObstacle(sx, sz, 2.4)) {
          startPt = [sx, sz];
          break;
        }
      }
      if (startPt) break;
    }
    if (!startPt) continue;

    let nearestRoadPt = null;
    let bestDist = 230;
    for (const r of roads) {
      const samples = r?.samples;
      if (!samples || samples.length < 3) continue;
      for (let i = 0; i < samples.length; i += 3) {
        const pt = samples[i];
        if (isInsideUrbanWalledCity(pt[0], pt[2])) continue;
        const d = Math.hypot(pt[0] - startPt[0], pt[2] - startPt[1]);
        if (d > 18 && d < bestDist) {
          bestDist = d;
          nearestRoadPt = [pt[0], pt[2]];
        }
      }
    }
    if (!nearestRoadPt) continue;

    // 采样检验中途无河流深沟与悬崖陡坎
    const waypoints = [startPt];
    const segSteps = Math.max(4, Math.ceil(bestDist / 16));
    let dryTraversable = true;
    let prevG = groundAt(startPt[0], startPt[1]);
    for (let s = 1; s < segSteps; s++) {
      const t = s / segSteps;
      const sway = Math.sin(t * Math.PI) * Math.min(9.0, bestDist * 0.06) * ((Math.round(hx) % 2 === 0) ? 1 : -1);
      const dx = nearestRoadPt[0] - startPt[0], dz = nearestRoadPt[1] - startPt[1];
      const len = Math.hypot(dx, dz) || 1;
      const mx = THREE.MathUtils.lerp(startPt[0], nearestRoadPt[0], t) + (-dz / len) * sway;
      const mz = THREE.MathUtils.lerp(startPt[1], nearestRoadPt[1], t) + (dx / len) * sway;
      const mg = groundAt(mx, mz);
      const stepSpan = Math.max(2.0, bestDist / segSteps);
      if (mg < 0.85 || mg > 28 || Math.abs(mg - prevG) / stepSpan > 0.19 || groundAt.isNearWaterfall?.(mx, mz, 8)) {
        dryTraversable = false;
        break;
      }
      prevG = mg;
      waypoints.push([mx, mz]);
    }
    if (!dryTraversable) continue;
    waypoints.push(nearestRoadPt);

    const added = routeSafeTransportRoad(waypoints, 2.20, mats.gravelRoad ?? mats.dirtRoad, 0.82);
    if (added.length > 0) feederRoads.push(...added);
  }

  // ==========================================================================
  // 三、北宋官道急递铺驿站与十里长亭茶寮（含三间敞轩茶寮、「驿」字望旗、拴马石桩、饮马槽、驿马与里程石碑）
  // ==========================================================================
  const postStationAnchors = [
    [-6450, 960],
    [-3820, 990],
    [-1280, 820],
    [720, 960],
    [2320, 940],
    [3820, 980],
    [6850, 980],
    [-1650, -1580],
  ];

  postStationAnchors.forEach(([targetX, targetZ], pIdx) => {
    let bestCandidate = null;
    let bestDistSq = 950 * 950;

    for (const r of roads) {
      const samples = r?.samples;
      if (!samples || samples.length < 10 || (r.width ?? 2) < 2.1) continue;
      for (let i = 4; i < samples.length - 4; i += 4) {
        const pt = samples[i];
        const dx0 = pt[0] - targetX, dz0 = pt[2] - targetZ;
        const dSq = dx0 * dx0 + dz0 * dz0;
        if (dSq >= bestDistSq) continue;
        if (isInsideUrbanWalledCity(pt[0], pt[2])) continue;

        const a = samples[i - 2], b = samples[i + 2];
        const tx = b[0] - a[0], tz = b[2] - a[2];
        const tLen = Math.hypot(tx, tz);
        if (tLen < 1.0) continue;
        const nx = -tz / tLen, nz = tx / tLen;
        const roadYaw = Math.atan2(-nx, -nz);

        for (const side of [1, -1]) {
          const sx = pt[0] + nx * side * 7.8;
          const sz = pt[2] + nz * side * 7.8;
          if (isInsideUrbanWalledCity(sx, sz)) continue;
          if (groundAt.isInPaddy?.(sx, sz, 6.5)) continue;
          if (groundAt.isNearWaterfall?.(sx, sz, 10)) continue;
          if (pointHitsBuildingEnvelope(sx, sz, 9.5)) continue;
          if (groundAt.collisionGuard?.pointInObstacle(sx, sz, 6.2)) continue;
          if (postStations.some(ps => Math.hypot(ps.x - sx, ps.z - sz) < 600)) continue;

          // 四角平坦校验
          let minG = Infinity, maxG = -Infinity;
          for (const ox of [-4.2, 4.2]) {
            for (const oz of [-3.4, 3.4]) {
              const g = groundAt(sx + ox, sz + oz);
              if (g < minG) minG = g;
              if (g > maxG) maxG = g;
            }
          }
          if (minG < 1.25 || maxG > 18.0 || maxG - minG > 1.35) continue;

          bestDistSq = dSq;
          bestCandidate = {
            sx,
            sz,
            roadPt: pt,
            yaw: side > 0 ? Math.atan2(-nx, -nz) : Math.atan2(nx, nz),
            minG,
            maxG,
            roadSamples: samples,
          };
        }
      }
    }

    if (!bestCandidate) return;
    const { sx, sz, yaw, minG, maxG, roadSamples } = bestCandidate;
    const floorY = maxG + 0.18;
    const skirtH = Math.max(0.75, floorY - minG + 0.55);

    const stGrp = new THREE.Group();
    stGrp.position.set(sx, floorY, sz);
    stGrp.rotation.y = yaw;
    staticGroup.add(stGrp);

    // 青石阶基与官道接驳前坪
    box(stGrp, [8.4, skirtH, 6.2], [0, -skirtH * 0.5, 0.4], transportMats.stoneBase);
    box(stGrp, [8.0, 0.14, 5.8], [0, 0.07, 0.4], transportMats.stoneLight);
    groundAt.addPavedZone?.(sx - 6.2, sx + 6.2, sz - 6.2, sz + 6.2);

    // 三间敞轩茶寮驿舍（后壁与山墙粉墙黛瓦，前廊敞开设茶案坐凳）
    box(stGrp, [6.8, 2.55, 0.24], [0, 1.38, -1.95], transportMats.plasterWall);
    for (const side of [-1, 1]) {
      box(stGrp, [0.24, 2.55, 3.6], [side * 3.3, 1.38, -0.25], transportMats.plasterWall);
    }
    for (const cx of [-3.3, -1.1, 1.1, 3.3]) {
      for (const cz of [-1.95, 1.55]) {
        beam(stGrp, [cx, 0.12, cz], [cx, 2.68, cz], 0.105, transportMats.cypressDark, 7);
      }
    }
    box(stGrp, [6.9, 0.18, 3.7], [0, 2.68, -0.2], transportMats.cypressDark);
    roof(stGrp, 8.2, 5.2, 1.62, [0, 2.76, -0.2], mats, transportMats.slateTile);

    // 驿舍茶柜、方桌与条凳
    box(stGrp, [1.85, 0.82, 0.62], [-1.9, 0.52, -1.2], transportMats.cedarWarm);
    for (const tx of [0.6, 2.2]) {
      box(stGrp, [0.92, 0.66, 0.92], [tx, 0.44, -0.15], transportMats.cedarWarm);
      box(stGrp, [0.82, 0.36, 0.28], [tx, 0.28, 0.65], transportMats.cypressDark);
    }

    // 官道旁拴马青石桩、饮马石槽与系拴驿马
    box(stGrp, [1.45, 0.46, 0.56], [-2.85, 0.34, 2.45], transportMats.stoneDark);
    for (const px of [-3.75, -1.95]) {
      box(stGrp, [0.22, 0.96, 0.22], [px, 0.58, 2.45], transportMats.stoneLight);
      addMeshSphere(stGrp, 0.14, transportMats.stoneDark, [px, 1.12, 2.45]);
    }
    // 宋制里程指路石碑（立于前坪路侧）
    box(stGrp, [0.92, 0.28, 0.44], [3.35, 0.26, 2.55], transportMats.stoneDark);
    box(stGrp, [0.72, 1.52, 0.20], [3.35, 1.12, 2.55], transportMats.stoneLight);
    box(stGrp, [0.88, 0.20, 0.34], [3.35, 1.94, 2.55], transportMats.slateTile);

    // 高耸「驿」字招幌望杆与夜航风灯
    const cYaw = Math.cos(yaw), sYaw = Math.sin(yaw);
    const toStationWorld = (lx, lz) => [sx + lx * cYaw + lz * sYaw, sz - lx * sYaw + lz * cYaw];
    const [flagWx, flagWz] = toStationWorld(3.55, 2.15);
    beam(staticGroup, [flagWx, floorY - 0.2, flagWz], [flagWx, floorY + 5.35, flagWz], 0.075, transportMats.cypressDark, 7);
    beam(
      staticGroup,
      [flagWx, floorY + 5.18, flagWz],
      [flagWx + sYaw * 1.15, floorY + 5.18, flagWz + cYaw * 1.15],
      0.042,
      transportMats.cedarWarm,
      5,
    );
    const postFlag = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.78), transportMats.postBanner);
    postFlag.position.set(flagWx + sYaw * 0.62, floorY + 4.22, flagWz + cYaw * 0.62);
    postFlag.rotation.y = yaw + Math.PI * 0.5;
    postFlag.castShadow = false;
    root.add(postFlag);
    swayingBanners.push({ mesh: postFlag, baseRotY: postFlag.rotation.y, phase: pIdx * 1.3 });

    // 系马桩旁骏马与茶博士、歇脚行商
    const [horseWx, horseWz] = toStationWorld(-2.85, 1.75);
    const horseObj = buildPackHorseMesh(mats, transportMats, pIdx);
    horseObj.group.position.set(horseWx, floorY + 0.14, horseWz);
    horseObj.group.rotation.y = yaw + Math.PI * 0.46;
    root.add(horseObj.group);

    const host = buildSongFigure({ role: 'merchant', carrying: false, hat: false, scale: 1.0, seed: 2500 + pIdx * 13 });
    const [hostWx, hostWz] = toStationWorld(-1.85, -0.45);
    host.position.set(hostWx, floorY + 0.14, hostWz);
    host.rotation.y = yaw;
    root.add(host);

    const courierGuest = buildSongFigure({ role: 'scholar', carrying: true, hat: true, scale: 1.0, seed: 2600 + pIdx * 13 });
    const [cgWx, cgWz] = toStationWorld(0.65, 0.35);
    courierGuest.position.set(cgWx, floorY + 0.14, cgWz);
    courierGuest.rotation.y = yaw + Math.PI;
    root.add(courierGuest);

    groundAt.collisionGuard?.registerObstacle({
      x: sx,
      z: sz,
      width: 8.8,
      depth: 6.6,
      yaw,
      kind: 'post-station',
      ref: stGrp,
    });
    colliders.push({
      type: 'box',
      min: [sx - 4.4, floorY - 0.4, sz - 3.4],
      max: [sx + 4.4, floorY + 3.8, sz + 3.4],
    });

    // 在该主干官道上派出往返急递驮马与行商挑夫
    if (roadSamples.length >= 14) {
      const segs = [];
      let acc = 0;
      for (let k = 1; k < roadSamples.length; k++) {
        const a = roadSamples[k - 1], b = roadSamples[k];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        if (len > 0.1) {
          segs.push({ a, b, len, start: acc });
          acc += len;
        }
      }
      if (acc >= 36) {
        const packMule = buildPackHorseMesh(mats, transportMats, 30 + pIdx);
        packMule.group.position.set(...roadSamples[2]);
        root.add(packMule.group);
        couriers.push({
          ...packMule,
          isHorse: true,
          segs,
          totalLen: acc,
          progress: (pIdx * 19.5) % acc,
          speed: 1.45,
          walkDist: pIdx * 3.1,
        });

        const groom = buildAnimatedSongWalker({
          role: 'farmer',
          carrying: true,
          hat: true,
          scale: 1.0,
          seed: 2800 + pIdx * 17,
        });
        groom.group.position.set(...roadSamples[1]);
        root.add(groom.group);
        couriers.push({
          ...groom,
          isHorse: false,
          segs,
          totalLen: acc,
          progress: Math.max(0, ((pIdx * 19.5) % acc) - 2.6),
          speed: 1.45,
          walkDist: pIdx * 3.1 + 1.2,
        });
      }
    }

    postStations.push({ id: `song-post-station-${pIdx + 1}`, x: sx, y: floorY, z: sz });
    newSites.push({
      kind: 'post-station',
      scrollX: Math.round(worldToScrollX(sx)),
      x: sx,
      z: sz,
      houses: 1,
    });
  });

  // ==========================================================================
  // 四、大江主航道与津渡口宋式木构望火航标灯台
  // ==========================================================================
  const beaconProbes = [
    [-7400, 210], [-4850, 220], [-2100, 140], [-120, 45],
    [1380, 145], [3580, 185], [5200, 240], [7250, 150],
  ];
  beaconProbes.forEach(([bx0, bz0], bIdx) => {
    let chosenZ = null;
    for (let shift = 0; shift <= 160; shift += 16) {
      for (const sSign of [1, -1]) {
        const zTry = bz0 + (shift === 0 ? 0 : sSign * shift);
        if (isOpenWater(bx0, zTry, 8.5, -0.28)) {
          chosenZ = zTry;
          break;
        }
      }
      if (chosenZ !== null) break;
    }
    if (chosenZ === null) return;

    for (const [ox, oz] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
      beam(staticGroup, [bx0 + ox, -1.8, chosenZ + oz], [bx0 + ox * 0.55, 2.55, chosenZ + oz * 0.55], 0.085, transportMats.cypressDark, 6);
      pilingWaterPoints.push([bx0 + ox, 0, chosenZ + oz, 0.09]);
    }
    box(staticGroup, [1.15, 0.14, 1.15], [bx0, 2.58, chosenZ], transportMats.cedarWarm);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.52, 6), transportMats.beaconGlow);
    lantern.position.set(bx0, 2.92, chosenZ);
    lantern.castShadow = false;
    staticGroup.add(lantern);
    roof(staticGroup, 1.55, 1.55, 0.58, [bx0, 3.20, chosenZ], mats, transportMats.slateTile);
    riverBeacons.push({ x: bx0, z: chosenZ, index: bIdx });
  });

  function addMeshSphere(parent, radius, mat, pos) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 7, 6), mat);
    m.position.set(...pos);
    m.castShadow = false;
    parent.add(m);
    return m;
  }

  consolidate(staticGroup);

  let transportTime = 0;
  function update(dt) {
    if (!(dt > 0)) return;
    transportTime += dt;

    for (let i = 0; i < swayingBanners.length; i++) {
      const b = swayingBanners[i];
      b.mesh.rotation.y = b.baseRotY + Math.sin(transportTime * 1.85 + b.phase) * 0.14;
      b.mesh.rotation.z = Math.sin(transportTime * 2.4 + b.phase) * 0.04;
    }

    for (let i = 0; i < couriers.length; i++) {
      const c = couriers[i];
      const cycle = c.totalLen * 2;
      c.progress = (c.progress + dt * c.speed) % cycle;
      c.walkDist += dt * c.speed;
      const forward = c.progress <= c.totalLen;
      const d = forward ? c.progress : (cycle - c.progress);
      let seg = c.segs[0];
      for (let s = 0; s < c.segs.length; s++) {
        if (d >= c.segs[s].start && d <= c.segs[s].start + c.segs[s].len) {
          seg = c.segs[s];
          break;
        }
      }
      const u = clamp((d - seg.start) / seg.len, 0, 1);
      const px = THREE.MathUtils.lerp(seg.a[0], seg.b[0], u);
      const py = THREE.MathUtils.lerp(seg.a[1], seg.b[1], u);
      const pz = THREE.MathUtils.lerp(seg.a[2], seg.b[2], u);
      const dirSign = forward ? 1 : -1;
      c.group.position.set(px, py + 0.02, pz);
      c.group.rotation.y = Math.atan2((seg.b[0] - seg.a[0]) * dirSign, (seg.b[2] - seg.a[2]) * dirSign);

      const stride = Math.sin(c.walkDist * 2.9) * 0.28;
      if (c.isHorse && c.legs?.length >= 4) {
        c.legs[0].rotation.x = stride;
        c.legs[1].rotation.x = -stride;
        c.legs[2].rotation.x = -stride;
        c.legs[3].rotation.x = stride;
      } else {
        if (c.legs) {
          c.legs[0].rotation.x = stride;
          c.legs[1].rotation.x = -stride;
        }
        if (c.arms) {
          c.arms[0].rotation.x = -stride * 0.5;
          c.arms[1].rotation.x = stride * 0.5;
        }
      }
    }
  }

  const dynamicExclusions = [
    ...swayingBanners.map(b => b.mesh),
    ...couriers.map(c => c.group),
    ...root.children.filter(ch => ch?.userData?.isTransportDynamic),
  ];
  // 收集本系统直接挂入 root 的静态驿马与待渡人物，免被 root consolidate 误吞或投影异常
  const allAddedToRoot = root.children.filter(ch => (
    swayingBanners.some(b => b.mesh === ch) ||
    couriers.some(c => c.group === ch)
  ));

  return {
    root,
    staticGroup,
    islandPiers,
    mainlandPiers,
    ferryRoutes,
    feederRoads,
    postStations,
    riverBeacons,
    placedSites: newSites,
    dynamicExclusions: allAddedToRoot.length ? allAddedToRoot : dynamicExclusions,
    update,
  };
}
