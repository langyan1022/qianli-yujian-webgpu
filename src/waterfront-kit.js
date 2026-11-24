import * as THREE from 'three';
import { compilePlainWater } from './plains-and-basins.js';
import {
  createWaterfrontFloraTSLMaterial,
  createForkedVeinLotusPadTSLMaterial,
  createNoddingBlossomTSLMaterial,
  createPileWeedTSLMaterial,
} from './tsl/terrain-foliage-node.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function hash(a, b = 0) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

// ============================================================================
// 1. Grown: Procedural Botanical Tube / Cambered Ribbon / Feathery Plume Builder
//    (Adapted from What the water keeps realms/landing/kit.js)
// ============================================================================
class Grown {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
    this.soft = [];
    this.idx = [];
  }

  tube(pts, radii, cols, sides = 5, softVal = 0) {
    const n = pts.length;
    if (n < 2) return;
    const base = this.pos.length / 3;
    let prevNormal = new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3();
    const binormal = new THREE.Vector3();

    for (let i = 0; i < n; i++) {
      if (i === 0) tangent.subVectors(pts[1], pts[0]);
      else if (i === n - 1) tangent.subVectors(pts[n - 1], pts[n - 2]);
      else tangent.subVectors(pts[i + 1], pts[i - 1]);
      if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
      tangent.normalize();

      if (i === 0) {
        const ref = Math.abs(tangent.x) < 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
        prevNormal.crossVectors(tangent, ref).normalize();
      } else {
        prevNormal.addScaledVector(tangent, -prevNormal.dot(tangent));
        if (prevNormal.lengthSq() < 1e-6) prevNormal.set(1, 0, 0);
        prevNormal.normalize();
      }
      binormal.crossVectors(tangent, prevNormal).normalize();

      const r = radii[i];
      const c = cols[i];
      const sf = typeof softVal === 'function' ? softVal(i / (n - 1)) : softVal;
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = prevNormal.x * ca + binormal.x * sa;
        const ny = prevNormal.y * ca + binormal.y * sa;
        const nz = prevNormal.z * ca + binormal.z * sa;
        this.pos.push(pts[i].x + nx * r, pts[i].y + ny * r, pts[i].z + nz * r);
        this.nrm.push(nx, ny, nz);
        this.col.push(c.r, c.g, c.b);
        this.soft.push(sf);
      }
    }

    for (let i = 0; i < n - 1; i++) {
      const r0 = base + i * sides;
      const r1 = r0 + sides;
      for (let s = 0; s < sides; s++) {
        const sn = (s + 1) % sides;
        this.idx.push(r0 + s, r1 + s, r0 + sn, r0 + sn, r1 + s, r1 + sn);
      }
    }
  }

  // 3-column V-cambered botanical leaf blade (catches crisp sun on one side & sky fill on the other)
  ribbon(pts, widths, cols, camber = 0.28, softVal = 0.12) {
    const n = pts.length;
    if (n < 2) return;
    const base = this.pos.length / 3;
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < n; i++) {
      if (i === 0) tangent.subVectors(pts[1], pts[0]);
      else if (i === n - 1) tangent.subVectors(pts[n - 1], pts[n - 2]);
      else tangent.subVectors(pts[i + 1], pts[i - 1]);
      if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
      tangent.normalize();

      side.crossVectors(tangent, worldUp);
      if (side.lengthSq() < 1e-5) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(side, tangent).normalize();

      const hw = widths[i] * 0.5;
      const keel = hw * camber;
      const c = cols[i];
      const p = pts[i];

      // Left edge, central raised/keeled midrib, right edge
      this.pos.push(
        p.x - side.x * hw, p.y - side.y * hw, p.z - side.z * hw,
        p.x + up.x * keel, p.y + up.y * keel, p.z + up.z * keel,
        p.x + side.x * hw, p.y + side.y * hw, p.z + side.z * hw,
      );
      this.nrm.push(
        up.x * 0.85 - side.x * 0.52, up.y * 0.85 - side.y * 0.52, up.z * 0.85 - side.z * 0.52,
        up.x, up.y, up.z,
        up.x * 0.85 + side.x * 0.52, up.y * 0.85 + side.y * 0.52, up.z * 0.85 + side.z * 0.52,
      );
      this.col.push(
        c.r * 0.94, c.g * 0.95, c.b * 0.92,
        c.r * 1.06, c.g * 1.06, c.b * 1.02,
        c.r * 0.94, c.g * 0.95, c.b * 0.92,
      );
      this.soft.push(softVal, softVal * 0.7, softVal);
    }

    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 3;
      const b = a + 3;
      this.idx.push(
        a, b, a + 1, a + 1, b, b + 1,
        a + 1, b + 1, a + 2, a + 2, b + 1, b + 2,
      );
    }
  }

  // 14-barb feathery reed panicle plume (荻芦花穗, ported from kit.js plume())
  featheryPlume(origin, axisDir, len, spread, seedVal, baseCol, tipCol) {
    const dir = axisDir.clone().normalize();
    const spinePts = [];
    const spineR = [];
    const spineC = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const droop = t * t * 0.08 * len;
      spinePts.push(new THREE.Vector3(
        origin.x + dir.x * len * t,
        origin.y + dir.y * len * t - droop,
        origin.z + dir.z * len * t,
      ));
      spineR.push(THREE.MathUtils.lerp(0.0085, 0.0022, t));
      spineC.push(baseCol.clone().lerp(tipCol, t));
    }
    this.tube(spinePts, spineR, spineC, 4, 0.85);

    const barbs = 14;
    for (let b = 0; b < barbs; b++) {
      const u = (b + 0.4) / barbs;
      const phi = b * 2.39996 + seedVal * 5.1;
      const anchor = new THREE.Vector3(
        origin.x + dir.x * len * (u * 0.88),
        origin.y + dir.y * len * (u * 0.88) - u * u * 0.06 * len,
        origin.z + dir.z * len * (u * 0.88),
      );
      const envelope = Math.sin(Math.pow(u, 0.75) * Math.PI) * (1.08 - 0.32 * u);
      const barbLen = len * (0.34 + 0.24 * hash(seedVal, b)) * envelope;
      const outR = spread * envelope;
      const rx = Math.cos(phi), rz = Math.sin(phi);

      const bPts = [], bW = [], bC = [];
      for (let s = 0; s <= 3; s++) {
        const st = s / 3;
        bPts.push(new THREE.Vector3(
          anchor.x + (dir.x * 0.62 + rx * outR) * barbLen * st,
          anchor.y + (dir.y * 0.72 - st * 0.46) * barbLen * st,
          anchor.z + (dir.z * 0.62 + rz * outR) * barbLen * st,
        ));
        bW.push(Math.sin(st * Math.PI * 0.88 + 0.15) * 0.026 * (1.1 - 0.55 * st));
        bC.push(baseCol.clone().lerp(tipCol, 0.25 + st * 0.75));
      }
      this.ribbon(bPts, bW, bC, 0.18, 1.0);
    }
  }

  toGeometry() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geom.setAttribute('aSoft', new THREE.Float32BufferAttribute(this.soft, 1));
    geom.setIndex(this.idx);
    geom.computeBoundingSphere();
    return geom;
  }
}

// ============================================================================
// 2. Cached Shoreline Flora Geometries (Plumed Reeds, Cattails, Yellow Iris)
// ============================================================================
let cachedFloraGeoms = null;

function addArchedBlade(grown, attachPos, azimuth, archLen, maxWidth, droopAmt, baseCol, tipCol) {
  const pts = [], widths = [], cols = [];
  const dx = Math.cos(azimuth), dz = Math.sin(azimuth);
  const rise = 0.55 - droopAmt * 0.25;
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    const reach = archLen * t;
    const y = attachPos.y + reach * rise - droopAmt * archLen * t * t;
    pts.push(new THREE.Vector3(attachPos.x + dx * reach, y, attachPos.z + dz * reach));
    const w = maxWidth * Math.pow(Math.sin(Math.min(1, t * 0.92 + 0.08) * Math.PI), 0.72) * (1 - 0.35 * t);
    widths.push(Math.max(0.003, w));
    cols.push(baseCol.clone().lerp(tipCol, t));
  }
  grown.ribbon(pts, widths, cols, 0.30, 0.22);
}

export function getWaterfrontFloraGeometries() {
  if (cachedFloraGeoms) return cachedFloraGeoms;

  // --- (A) Autumn-Gold & Sage Plumed Reed Sheaf (荻芦花穗丛) ---
  const plumedGrown = new Grown();
  const culmBase = new THREE.Color(0x52643d);
  const culmGold = new THREE.Color(0x9b8e58);
  const leafOlive = new THREE.Color(0x637a47);
  const leafAmber = new THREE.Color(0xb29e63);
  const plumeWarm = new THREE.Color(0xcab98b);
  const plumeSilk = new THREE.Color(0xeae0c2);

  for (let c = 0; c < 9; c++) {
    const ang = (c / 9) * TAU + hash(c, 1) * 0.45;
    const rad = 0.06 + hash(c, 2) * 0.28;
    const bx = Math.cos(ang) * rad, bz = Math.sin(ang) * rad;
    const isBroken = c === 7 || c === 8;
    const h = isBroken ? (0.75 + hash(c, 3) * 0.55) : (1.75 + hash(c, 3) * 0.95);
    const leanDir = ang + (hash(c, 4) - 0.5) * 0.55;
    const leanAmt = (0.24 + hash(c, 5) * 0.34) * (isBroken ? 0.45 : 1.0);
    const lx = Math.cos(leanDir), lz = Math.sin(leanDir);

    const pts = [], radii = [], cols = [];
    const segs = isBroken ? 4 : 6;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const bend = Math.pow(t, 1.75) * leanAmt * h * 0.38;
      pts.push(new THREE.Vector3(bx + lx * bend, -0.14 + h * t, bz + lz * bend));
      radii.push(THREE.MathUtils.lerp(0.017, isBroken ? 0.011 : 0.0055, t));
      cols.push(culmBase.clone().lerp(culmGold, Math.pow(t, 0.85)));
    }
    plumedGrown.tube(pts, radii, cols, 5, 0.05);

    // Clasping arched ribbon leaves at 2-3 nodes along each culm
    const leafCount = isBroken ? 1 : 3;
    for (let lf = 0; lf < leafCount; lf++) {
      const nodeIdx = Math.min(pts.length - 2, 1 + lf);
      const attach = pts[nodeIdx];
      const bladeAz = ang + (lf % 2 === 0 ? 0.85 : -0.92) + hash(c, lf + 10) * 0.5;
      const isDryLeaf = (c + lf) % 3 === 0;
      addArchedBlade(
        plumedGrown,
        attach,
        bladeAz,
        0.52 + hash(c, lf + 20) * 0.36,
        0.036 + hash(c, lf + 30) * 0.014,
        0.58 + hash(c, lf + 40) * 0.35,
        leafOlive,
        isDryLeaf ? leafAmber : leafOlive.clone().offsetHSL(0.02, 0.03, 0.08),
      );
    }

    // Feathery panicle plume at culm apex
    if (!isBroken && c < 6) {
      const tip = pts[pts.length - 1];
      const prev = pts[pts.length - 2];
      const dir = tip.clone().sub(prev).normalize();
      plumedGrown.featheryPlume(
        tip,
        dir,
        0.44 + hash(c, 50) * 0.20,
        0.82 + hash(c, 60) * 0.25,
        c + 1.7,
        plumeWarm,
        plumeSilk,
      );
    }
  }

  // --- (B) Lush Jade-Olive Summer Reed & Sedge Clump (苍翠荻草水莎丛) ---
  const emeraldGrown = new Grown();
  const jadeBase = new THREE.Color(0x3a5c3a);
  const jadeMid = new THREE.Color(0x587b49);
  const jadeTip = new THREE.Color(0x88995c);
  const spearPlume = new THREE.Color(0xbba978);

  for (let c = 0; c < 8; c++) {
    const ang = (c / 8) * TAU + hash(c, 71) * 0.5;
    const rad = 0.05 + hash(c, 72) * 0.26;
    const bx = Math.cos(ang) * rad, bz = Math.sin(ang) * rad;
    const h = 1.45 + hash(c, 73) * 0.88;
    const leanAmt = 0.18 + hash(c, 74) * 0.28;
    const lx = Math.cos(ang), lz = Math.sin(ang);

    const pts = [], radii = [], cols = [];
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      const bend = Math.pow(t, 1.7) * leanAmt * h * 0.35;
      pts.push(new THREE.Vector3(bx + lx * bend, -0.14 + h * t, bz + lz * bend));
      radii.push(THREE.MathUtils.lerp(0.015, 0.005, t));
      cols.push(jadeBase.clone().lerp(jadeMid, t));
    }
    emeraldGrown.tube(pts, radii, cols, 5, 0.05);

    for (let lf = 0; lf < 3; lf++) {
      const attach = pts[1 + lf];
      addArchedBlade(
        emeraldGrown,
        attach,
        ang + (lf - 1) * 0.95 + hash(c, lf + 80) * 0.4,
        0.58 + hash(c, lf + 85) * 0.34,
        0.038,
        0.52 + lf * 0.14,
        jadeBase,
        jadeTip,
      );
    }

    if (c < 4) {
      const tip = pts[pts.length - 1];
      const dir = tip.clone().sub(pts[pts.length - 2]).normalize();
      emeraldGrown.featheryPlume(tip, dir, 0.36 + hash(c, 90) * 0.14, 0.62, c + 9.3, spearPlume, plumeSilk);
    }
  }

  // --- (C) Velvet Cattail / Reedmace Clump (香蒲棒与蒲绒丛, ported from kit_plants.js reedmace) ---
  const cattailGrown = new Grown();
  const maceLeafBase = new THREE.Color(0x36593b);
  const maceLeafTip = new THREE.Color(0x69884e);
  const velvetUmber = new THREE.Color(0x3d2417);
  const velvetWarm = new THREE.Color(0x52311f);
  const seedDown = new THREE.Color(0xeae1c8);

  // 11 upright sword-shaped V-keeled leaves fanning from shallow water
  for (let b = 0; b < 11; b++) {
    const az = (b / 11) * TAU + hash(b, 101) * 0.35;
    const rad = 0.04 + hash(b, 102) * 0.18;
    const h = 1.35 + hash(b, 103) * 0.72;
    const splay = 0.12 + hash(b, 104) * 0.22;
    const dx = Math.cos(az), dz = Math.sin(az);
    const pts = [], widths = [], cols = [];
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      const out = splay * h * Math.pow(t, 1.55);
      pts.push(new THREE.Vector3(dx * (rad + out), -0.14 + h * t * (1 - 0.06 * t * t), dz * (rad + out)));
      const w = 0.044 * Math.sin(Math.min(1, t * 0.88 + 0.12) * Math.PI) * (1 - 0.28 * t);
      widths.push(Math.max(0.004, w));
      cols.push(maceLeafBase.clone().lerp(maceLeafTip, t));
    }
    cattailGrown.ribbon(pts, widths, cols, 0.38, 0.10);
  }

  // 3 tall stems with iconic dark-umber velvet cylindrical pokers (1 bursting pale cottony seed down!)
  for (let k = 0; k < 3; k++) {
    const az = k * 2.1 + 0.4;
    const rad = 0.06 + k * 0.05;
    const lean = 0.08 + k * 0.04;
    const h = 1.82 + k * 0.22;
    const dx = Math.cos(az), dz = Math.sin(az);

    const stemPts = [], stemR = [], stemC = [];
    for (let s = 0; s <= 5; s++) {
      const t = s / 5;
      const out = rad + lean * h * t * t * 0.35;
      stemPts.push(new THREE.Vector3(dx * out, -0.14 + h * t, dz * out));
      stemR.push(THREE.MathUtils.lerp(0.015, 0.008, t));
      stemC.push(maceLeafBase.clone().lerp(maceLeafTip, t * 0.7));
    }
    cattailGrown.tube(stemPts, stemR, stemC, 5, 0.04);

    // Cylindrical velvet spadix ("香蒲棒") near top of stem
    const pokerBase = stemPts[3].clone().lerp(stemPts[4], 0.35);
    const pokerTop = stemPts[4].clone().lerp(stemPts[5], 0.58);
    const axis = pokerTop.clone().sub(pokerBase);
    const pPts = [], pR = [], pC = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      pPts.push(pokerBase.clone().addScaledVector(axis, t));
      const roundEnd = Math.pow(Math.sin(clamp(t, 0.04, 0.96) * Math.PI), 0.28);
      pR.push(0.034 * roundEnd);
      pC.push(velvetUmber.clone().lerp(velvetWarm, Math.sin(t * Math.PI)));
    }
    cattailGrown.tube(pPts, pR, pC, 7, 0.30);

    // Slender dry male spike protruding above poker
    const spikeTop = pokerTop.clone().addScaledVector(axis.clone().normalize(), 0.16);
    cattailGrown.tube([pokerTop, spikeTop], [0.006, 0.002], [culmGold, plumeWarm], 4, 0.2);

    // 1 in 3 pokers bursts pale-cream cottony seed down (蒲绒) on one side!
    if (k === 1) {
      for (let p = 0; p < 5; p++) {
        const u = 0.25 + p * 0.13;
        const puffOrigin = pokerBase.clone().addScaledVector(axis, u);
        const pa = az + p * 1.1;
        const pDir = new THREE.Vector3(Math.cos(pa) * 0.85, 0.45 - p * 0.12, Math.sin(pa) * 0.85);
        const fPts = [
          puffOrigin,
          puffOrigin.clone().addScaledVector(pDir, 0.055),
          puffOrigin.clone().addScaledVector(pDir, 0.11).add(new THREE.Vector3(0, -0.02, 0)),
        ];
        cattailGrown.tube(fPts, [0.018, 0.028, 0.008], [plumeWarm, seedDown, seedDown], 5, 1.0);
      }
    }
  }

  // --- (D) Shoreline Yellow Flag Iris & Sedge (黄菖蒲丛, ported from kit_plants.js iris) ---
  const irisGrown = new Grown();
  const irisLeafBase = new THREE.Color(0x2f5a3e);
  const irisLeafTip = new THREE.Color(0x5b8652);
  const irisGold = new THREE.Color(0xe6be3a);
  const irisAmber = new THREE.Color(0xd19424);

  for (let b = 0; b < 9; b++) {
    const fan = (b - 4) * 0.32 + (hash(b, 201) - 0.5) * 0.25;
    const az = fan + (b % 2) * Math.PI * 0.18;
    const h = 0.85 + hash(b, 202) * 0.48;
    const dx = Math.cos(az), dz = Math.sin(az);
    const pts = [], widths = [], cols = [];
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      const out = 0.04 + 0.28 * h * t * t;
      pts.push(new THREE.Vector3(dx * out, -0.10 + h * t * (1 - 0.10 * t * t), dz * out));
      widths.push(Math.max(0.004, 0.052 * Math.sin(Math.min(1, t * 0.88 + 0.12) * Math.PI) * (1 - 0.22 * t)));
      cols.push(irisLeafBase.clone().lerp(irisLeafTip, t));
    }
    irisGrown.ribbon(pts, widths, cols, 0.35, 0.12);
  }

  // 3 flower stems each crowned with 3 drooping golden iris falls + 3 upright standards
  for (let f = 0; f < 3; f++) {
    const az = f * 2.09 + 0.5;
    const h = 0.92 + f * 0.14;
    const top = new THREE.Vector3(Math.cos(az) * 0.14, h, Math.sin(az) * 0.14);
    irisGrown.tube(
      [new THREE.Vector3(0, -0.08, 0), top.clone().multiplyScalar(0.55).setY(h * 0.52), top],
      [0.014, 0.011, 0.008],
      [irisLeafBase, irisLeafTip, irisLeafTip],
      4,
      0.06,
    );
    for (let p = 0; p < 3; p++) {
      const pa = az + (p / 3) * TAU;
      const dx = Math.cos(pa), dz = Math.sin(pa);
      // Drooping golden fall petal
      irisGrown.ribbon(
        [
          top,
          new THREE.Vector3(top.x + dx * 0.065, top.y + 0.025, top.z + dz * 0.065),
          new THREE.Vector3(top.x + dx * 0.125, top.y - 0.035, top.z + dz * 0.125),
          new THREE.Vector3(top.x + dx * 0.145, top.y - 0.085, top.z + dz * 0.145),
        ],
        [0.014, 0.056, 0.068, 0.018],
        [irisAmber, irisGold, irisGold, irisAmber],
        0.32,
        0.65,
      );
      // Upright inner standard petal
      const sa = pa + Math.PI / 3;
      irisGrown.ribbon(
        [
          top,
          new THREE.Vector3(top.x + Math.cos(sa) * 0.035, top.y + 0.065, top.z + Math.sin(sa) * 0.035),
          new THREE.Vector3(top.x + Math.cos(sa) * 0.018, top.y + 0.115, top.z + Math.sin(sa) * 0.018),
        ],
        [0.012, 0.042, 0.012],
        [irisAmber, irisGold, irisGold],
        0.28,
        0.65,
      );
    }
  }

  cachedFloraGeoms = {
    plumedReed: plumedGrown.toGeometry(),
    emeraldReed: emeraldGrown.toGeometry(),
    cattail: cattailGrown.toGeometry(),
    yellowIris: irisGrown.toGeometry(),
  };
  return cachedFloraGeoms;
}

function createWindFloraMaterial() {
  return createWaterfrontFloraTSLMaterial();
}

// ============================================================================
// 3. Populate Waterfront Reed Marshes, Cattails & Yellow Iris Across the Scroll
// ============================================================================
export function createWaterfrontFlora({
  root,
  groundAt,
  islandSurfaces,
  plains,
  detailScale = 1,
  timeUniform,
}) {
  const geoms = getWaterfrontFloraGeometries();
  const plumedList = [];
  const emeraldList = [];
  const cattailList = [];
  const irisList = [];

  const pushClump = (list, x, y, z, scale, yaw, tiltX = 0, tiltZ = 0, tintHex = 0xffffff) => {
    list.push([x, y, z, scale, yaw, tiltX, tiltZ, tintHex]);
  };

  const tryPlaceShoreSample = (px, pz, seedVal, boostPlumed = false) => {
    const g = groundAt(px, pz);
    if (g > 0.34 || g < -0.56) return false;
    // Outward lean toward deeper water
    const gx = groundAt(px + 1.4, pz) - groundAt(px - 1.4, pz);
    const gz = groundAt(px, pz + 1.4) - groundAt(px, pz - 1.4);
    const gradLen = Math.hypot(gx, gz) || 1;
    const toWaterYaw = Math.atan2(-gx / gradLen, -gz / gradLen) + (hash(seedVal, 3) - 0.5) * 0.85;
    const baseY = Math.max(-0.18, Math.min(0.24, g));
    const selector = hash(seedVal, 7);

    if (g >= 0.04 && selector > 0.72) {
      // Upper wet bank: bright yellow flag iris clump
      pushClump(irisList, px, baseY + 0.02, pz, 0.82 + hash(seedVal, 9) * 0.38, toWaterYaw, 0.04, 0, 0xffffff);
    } else if (g <= 0.08 && selector > 0.56 && selector <= 0.78) {
      // Shallow water stand: dark velvet cattails / reedmace
      pushClump(cattailList, px, baseY, pz, 0.88 + hash(seedVal, 11) * 0.36, toWaterYaw, 0.06, 0, 0xffffff);
    } else if (boostPlumed || selector < 0.38) {
      // Feathery golden-cream plumed reeds
      const tint = selector < 0.18 ? 0xf6eed8 : 0xe9e6cf;
      pushClump(plumedList, px, baseY, pz, 0.86 + hash(seedVal, 13) * 0.44, toWaterYaw, 0.08, 0, tint);
    } else {
      // Lush olive-jade summer reeds
      const tint = selector < 0.48 ? 0xe6f0dc : 0xf4f2df;
      pushClump(emeraldList, px, baseY, pz, 0.84 + hash(seedVal, 15) * 0.42, toWaterYaw, 0.07, 0, tint);
    }
    return true;
  };

  // (1) High-density hero reed marshes around Starting Bridge, Starting Dock, Watermill & Eastern Ferry!
  const heroCorridors = [
    { x0: -438, x1: -238, z0: -60, z1: 32, step: 3.4 },  // 起飞桥村两岸、主虹桥桥头芦苇荡、木栈码头浅滩
    { x0: 530, x1: 682, z0: 144, z1: 196, step: 3.8 },   // 水磨坊湾与东津渡口浅滩芦苇香蒲荡
  ];
  heroCorridors.forEach((boxSpec, cIdx) => {
    const step = boxSpec.step / Math.sqrt(Math.max(0.45, detailScale));
    let sIdx = 0;
    for (let x = boxSpec.x0; x <= boxSpec.x1; x += step) {
      for (let z = boxSpec.z0; z <= boxSpec.z1; z += step) {
        sIdx++;
        // Keep exact boat berth & dock walkway clear while framing their margins!
        if (Math.abs(x + 390) < 3.6 && z > -21 && z < 15) continue;
        if (Math.hypot(x + 386, z - 9) < 3.8) continue;
        if (x > 630 && x < 668 && Math.abs(z - 177) < 3.4) continue;
        const jx = x + (hash(sIdx, cIdx + 1) - 0.5) * step * 0.85;
        const jz = z + (hash(sIdx, cIdx + 5) - 0.5) * step * 0.85;
        tryPlaceShoreSample(jx, jz, cIdx * 1000 + sIdx, sIdx % 2 === 0);
      }
    }
  });

  // (2) Island shorelines across the entire 19.2 km scroll (dense in reed & mixed zones, natural coves elsewhere)
  islandSurfaces.forEach((surface, idx) => {
    const inReedZone = surface.x >= -650 && surface.x <= 3600;
    const ringSamples = Math.max(4, Math.round((inReedZone ? 26 : 11) * detailScale));
    for (let k = 0; k < ringSamples; k++) {
      const baseAngle = (k / ringSamples) * TAU + hash(idx, k) * 0.28;
      // Cluster into natural reed beds rather than uniform dots
      if (!inReedZone && Math.sin(baseAngle * 2.0 + idx) < 0.15) continue;
      for (const rScale of [0.90, 0.96, 1.02]) {
        const px = surface.x + Math.cos(baseAngle) * surface.rx * rScale + (hash(idx * 17, k) - 0.5) * 3.2;
        const pz = surface.z + Math.sin(baseAngle) * surface.rz * rScale + (hash(idx * 23, k) - 0.5) * 3.2;
        if (tryPlaceShoreSample(px, pz, idx * 97 + k * 7, inReedZone)) {
          // Add 1-2 tight companion clumps for natural marsh thickness
          if (inReedZone && detailScale >= 0.7) {
            const cx = px + (hash(k, idx + 31) - 0.5) * 3.4;
            const cz = pz + (hash(k, idx + 43) - 0.5) * 3.4;
            tryPlaceShoreSample(cx, cz, idx * 131 + k * 11 + 3, true);
          }
          break;
        }
      }
    }
  });

  // (3) All 11 Alluvial Plains: winding riverbanks, delta mouths, oxbows & inland lake shores
  (plains || []).forEach((spec, pIdx) => {
    const { channels, lakes } = compilePlainWater(spec);
    channels.forEach((ch, cIdx) => {
      const pts = ch.samples || [];
      const stride = Math.max(2, Math.round(4 / Math.max(0.45, detailScale)));
      for (let i = 2; i < pts.length - 2; i += stride) {
        const s = pts[i];
        for (const side of [-1, 1]) {
          // Alternate marsh bends naturally
          if (Math.sin(i * 0.24 + pIdx * 1.7 + side) < -0.25) continue;
          for (let probe = 0.72; probe <= 1.24; probe += 0.13) {
            const dist = ch.halfWidth * probe;
            const px = s.x + s.nx * side * dist + (hash(i, pIdx + side) - 0.5) * 2.5;
            const pz = s.z + s.nz * side * dist + (hash(i + 5, pIdx) - 0.5) * 2.5;
            if (tryPlaceShoreSample(px, pz, pIdx * 503 + cIdx * 79 + i * 3 + (side > 0 ? 1 : 2), i % 3 === 0)) {
              break;
            }
          }
        }
      }
    });

    lakes.forEach((lk, lIdx) => {
      const lcx = lk.cx ?? lk.x, lcz = lk.cz ?? lk.z;
      const samples = Math.max(12, Math.round(34 * detailScale));
      for (let aIdx = 0; aIdx < samples; aIdx++) {
        const a = (aIdx / samples) * TAU;
        if (Math.cos(a * 3 + lIdx) < -0.3) continue;
        for (const rFrac of [0.86, 0.94, 1.02, 0.78]) {
          const px = lcx + Math.cos(a) * lk.rx * rFrac;
          const pz = lcz + Math.sin(a) * lk.rz * rFrac;
          if (tryPlaceShoreSample(px, pz, pIdx * 811 + lIdx * 113 + aIdx, aIdx % 2 === 0)) break;
        }
      }
    });
  });

  // Build batched InstancedMeshes (only 4 draw calls total for thousands of rich botanical clumps!)
  const dummy = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();
  const meshes = [];

  const buildBatch = (name, geom, list, cacheKey) => {
    if (!list.length) return;
    const mat = createWindFloraMaterial(timeUniform, cacheKey);
    const inst = new THREE.InstancedMesh(geom, mat, list.length);
    inst.name = name;
    inst.castShadow = false;
    inst.receiveShadow = true;
    for (let i = 0; i < list.length; i++) {
      const [x, y, z, s, yaw, tx, tz, hex] = list[i];
      pos.set(x, y, z);
      euler.set(tx, yaw, tz, 'YXZ');
      quat.setFromEuler(euler);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
      inst.setColorAt(i, col.setHex(hex));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
    meshes.push(inst);
  };

  buildBatch('waterfront-reeds-plumed', geoms.plumedReed, plumedList, 'wf-reeds-plumed-v1');
  buildBatch('waterfront-reeds-emerald', geoms.emeraldReed, emeraldList, 'wf-reeds-emerald-v1');
  buildBatch('waterfront-cattails', geoms.cattail, cattailList, 'wf-cattails-v1');
  buildBatch('waterfront-yellow-iris', geoms.yellowIris, irisList, 'wf-iris-v1');

  return {
    meshes,
    counts: {
      plumedReeds: plumedList.length,
      emeraldReeds: emeraldList.length,
      cattails: cattailList.length,
      yellowIris: irisList.length,
    },
  };
}

// ============================================================================
// 4. Realistic Twice-Forked Radial-Vein Lotus Pads, Pointed Buds & 3-Tier Blossoms
//    (Ported from What the water keeps realms/landing/kit_plants.js leafPaint3 & sheen3)
// ============================================================================
let cachedLotusGeoms = null;

export function getRealisticLotusGeometries() {
  if (cachedLotusGeoms) return cachedLotusGeoms;

  const buildPad = (cupHeight, rimWaveAmp, stemDepth) => {
    const angSegs = 28;
    const radSegs = 5;
    const positions = [];
    const uvs = [];
    const colors = [];
    const indices = [];

    // Off-center umbilicus hub (0, hubY, 0) -> uv = (0, 0) encodes local leaf [-1..1]^2
    const hubY = cupHeight > 0.05 ? -0.018 : 0.004;
    positions.push(0, hubY, 0);
    uvs.push(0, 0);
    colors.push(1, 1, 1);

    const cleftGap = 0.22;
    for (let ir = 1; ir <= radSegs; ir++) {
      const rf = ir / radSegs;
      for (let ia = 0; ia <= angSegs; ia++) {
        const af = ia / angSegs;
        const theta = cleftGap * 0.5 + af * (TAU - cleftGap);
        const cleftPinch = Math.min(af, 1 - af) < 0.07 ? (0.70 + 4.2 * Math.min(af, 1 - af)) : 1.0;
        const marginWave = 1 + rimWaveAmp * rf * Math.sin(af * Math.PI * 9.0);
        const r = 0.54 * rf * cleftPinch * marginWave;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        const y = hubY
          + cupHeight * Math.pow(rf, 1.85)
          + rimWaveAmp * 0.34 * Math.pow(rf, 2.2) * Math.cos(af * Math.PI * 8.0)
          - (1 - cleftPinch) * 0.025 * rf;
        positions.push(x, y, z);
        uvs.push(x / 0.54, z / 0.54);
        colors.push(1, 1, 1);
      }
    }

    const ringStride = angSegs + 1;
    for (let ia = 0; ia < angSegs; ia++) {
      indices.push(0, 1 + ia + 1, 1 + ia);
    }
    for (let ir = 1; ir < radSegs; ir++) {
      const r0 = 1 + (ir - 1) * ringStride;
      const r1 = r0 + ringStride;
      for (let ia = 0; ia < angSegs; ia++) {
        const a = r0 + ia, b = a + 1, c = r1 + ia, d = c + 1;
        indices.push(a, d, c, a, b, d);
      }
    }

    // Curved petiole stalk beneath the umbilicus (uv = (2, 2) marks stalk in fragment shader)
    const stalkGrown = new Grown();
    const sPts = [], sR = [], sC = [];
    const stalkColTop = new THREE.Color(0x4b6e3e);
    const stalkColBot = new THREE.Color(0x2a4528);
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      sPts.push(new THREE.Vector3(Math.sin(t * 1.4) * 0.045 * t, hubY - stemDepth * t, -0.02 * t));
      sR.push(THREE.MathUtils.lerp(0.016, 0.011, t));
      sC.push(stalkColTop.clone().lerp(stalkColBot, t));
    }
    stalkGrown.tube(sPts, sR, sC, 5, 0);
    const baseV = positions.length / 3;
    for (let i = 0; i < stalkGrown.pos.length; i += 3) {
      positions.push(stalkGrown.pos[i], stalkGrown.pos[i + 1], stalkGrown.pos[i + 2]);
      uvs.push(2.0, 2.0);
      colors.push(stalkGrown.col[i], stalkGrown.col[i + 1], stalkGrown.col[i + 2]);
    }
    for (let i = 0; i < stalkGrown.idx.length; i++) {
      indices.push(baseV + stalkGrown.idx[i]);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  };

  // Sculpted 3-tier boat-petal lotus blossom + golden stamen ring + flat jade 莲蓬 seed pod
  const buildSculptedFlower = (isMoonWhite = false) => {
    const pos = [], col = [], idx = [];
    const pushTri = (a, b, c, ca, cb, cc) => {
      const v0 = pos.length / 3;
      pos.push(...a, ...b, ...c);
      col.push(...ca, ...cb, ...cc);
      idx.push(v0, v0 + 1, v0 + 2);
    };

    // Boat-shaped 3D cupped lotus petal (6 triangles forming a curved concave shell with outer keel)
    const addBoatPetal = (yaw, openAngle, len, halfW, baseRGB, midRGB, tipRGB, yOff = 0) => {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const sx = -sy, sz = cy;
      const toW = (forward, side, up) => [
        cy * forward + sx * side,
        yOff + up,
        sy * forward + sz * side,
      ];
      const sA = Math.sin(openAngle), cA = Math.cos(openAngle);
      const pBase = toW(0.022, 0, 0.0);
      const pMidC = toW(0.022 + sA * len * 0.52, 0, cA * len * 0.46 - 0.015);
      const pMidL = toW(0.022 + sA * len * 0.48, -halfW, cA * len * 0.50 + 0.016);
      const pMidR = toW(0.022 + sA * len * 0.48, halfW, cA * len * 0.50 + 0.016);
      const pUpperL = toW(0.022 + sA * len * 0.80, -halfW * 0.62, cA * len * 0.82 + 0.012);
      const pUpperR = toW(0.022 + sA * len * 0.80, halfW * 0.62, cA * len * 0.82 + 0.012);
      const pTip = toW(0.022 + sA * len * 0.96, 0, cA * len * 1.02);

      pushTri(pBase, pMidL, pMidC, baseRGB, midRGB, midRGB);
      pushTri(pBase, pMidC, pMidR, baseRGB, midRGB, midRGB);
      pushTri(pMidL, pUpperL, pMidC, midRGB, tipRGB, midRGB);
      pushTri(pMidC, pUpperR, pMidR, midRGB, tipRGB, midRGB);
      pushTri(pMidC, pUpperL, pTip, midRGB, tipRGB, tipRGB);
      pushTri(pMidC, pTip, pUpperR, midRGB, tipRGB, tipRGB);
    };

    const sepalBase = [0.26, 0.44, 0.24], sepalTip = [0.42, 0.58, 0.34];
    const creamBase = isMoonWhite ? [0.88, 0.93, 0.84] : [0.97, 0.95, 0.88];
    const blushMid = isMoonWhite ? [0.97, 0.98, 0.95] : [0.97, 0.82, 0.86];
    const roseTip = isMoonWhite ? [0.98, 0.93, 0.94] : [0.92, 0.46, 0.59];
    const deepCarmine = isMoonWhite ? [0.95, 0.84, 0.88] : [0.86, 0.33, 0.49];

    // 4 green calyx sepals underneath
    for (let i = 0; i < 4; i++) {
      addBoatPetal((i / 4) * TAU + 0.3, 1.36, 0.14, 0.048, sepalBase, sepalTip, sepalTip, -0.01);
    }
    // Outer ring: 8 broad spreading boat petals
    for (let i = 0; i < 8; i++) {
      addBoatPetal((i / 8) * TAU, 1.14, 0.26, 0.078, creamBase, blushMid, roseTip, 0.0);
    }
    // Middle ring: 8 cupped 48° petals
    for (let i = 0; i < 8; i++) {
      addBoatPetal(((i + 0.5) / 8) * TAU, 0.78, 0.23, 0.068, creamBase, blushMid, deepCarmine, 0.012);
    }
    // Inner ring: 6 upright petals cradling the golden heart
    for (let i = 0; i < 6; i++) {
      addBoatPetal((i / 6) * TAU + 0.2, 0.42, 0.185, 0.052, creamBase, roseTip, deepCarmine, 0.022);
    }

    // Golden stamen filaments & central flat-topped jade-yellow 莲蓬 receptacle
    const podTopY = 0.105;
    const podR = 0.048;
    const podCenter = [0, podTopY, 0];
    const podGoldJade = [0.74, 0.78, 0.32];
    const stamenGold = [0.95, 0.76, 0.20];
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * TAU, a1 = ((i + 1) / 10) * TAU;
      const p0 = [Math.cos(a0) * podR, podTopY, Math.sin(a0) * podR];
      const p1 = [Math.cos(a1) * podR, podTopY, Math.sin(a1) * podR];
      const b0 = [Math.cos(a0) * 0.02, 0.02, Math.sin(a0) * 0.02];
      const b1 = [Math.cos(a1) * 0.02, 0.02, Math.sin(a1) * 0.02];
      pushTri(podCenter, p1, p0, podGoldJade, podGoldJade, podGoldJade);
      pushTri(b0, p0, p1, stamenGold, podGoldJade, podGoldJade);
      pushTri(b0, p1, b1, stamenGold, podGoldJade, stamenGold);
      // Stamen crown flare
      const sTip = [Math.cos(a0 + 0.15) * 0.078, podTopY + 0.028, Math.sin(a0 + 0.15) * 0.078];
      pushTri(b0, sTip, b1, stamenGold, [1.0, 0.86, 0.32], stamenGold);
    }

    // Curved underwater green flower scape
    const stalk = new Grown();
    stalk.tube(
      [
        new THREE.Vector3(0, 0.01, 0),
        new THREE.Vector3(0.012, -0.18, 0.008),
        new THREE.Vector3(0.028, -0.42, -0.012),
        new THREE.Vector3(0.035, -0.68, -0.022),
      ],
      [0.015, 0.014, 0.013, 0.011],
      [
        new THREE.Color(0x4b703d),
        new THREE.Color(0x416436),
        new THREE.Color(0x34522b),
        new THREE.Color(0x284222),
      ],
      5,
      0,
    );
    const vOff = pos.length / 3;
    pos.push(...stalk.pos);
    col.push(...stalk.col);
    for (const id of stalk.idx) idx.push(vOff + id);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geom.setIndex(idx);
    geom.computeVertexNormals();
    return geom;
  };

  // Pointed closed carmine-tipped lotus bud ("小荷才露尖尖角" / 含苞荷箭)
  const buildPointedBud = () => {
    const pos = [], col = [], idx = [];
    const pushTri = (a, b, c, ca, cb, cc) => {
      const v0 = pos.length / 3;
      pos.push(...a, ...b, ...c);
      col.push(...ca, ...cb, ...cc);
      idx.push(v0, v0 + 1, v0 + 2);
    };
    const greenBase = [0.46, 0.66, 0.38];
    const blushMid = [0.95, 0.78, 0.82];
    const carmineTip = [0.86, 0.30, 0.46];
    const budTip = [0, 0.215, 0];

    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU;
      const a1 = ((i + 1.18) / 6) * TAU;
      const am = (a0 + a1) * 0.5;
      const b0 = [Math.cos(a0) * 0.022, 0, Math.sin(a0) * 0.022];
      const b1 = [Math.cos(a1) * 0.022, 0, Math.sin(a1) * 0.022];
      const m0 = [Math.cos(a0) * 0.068, 0.088, Math.sin(a0) * 0.068];
      const m1 = [Math.cos(a1) * 0.068, 0.088, Math.sin(a1) * 0.068];
      const mm = [Math.cos(am) * 0.076, 0.095, Math.sin(am) * 0.076];
      pushTri(b0, mm, m0, greenBase, blushMid, blushMid);
      pushTri(b0, b1, mm, greenBase, greenBase, blushMid);
      pushTri(b1, m1, mm, greenBase, blushMid, blushMid);
      pushTri(m0, mm, budTip, blushMid, blushMid, carmineTip);
      pushTri(mm, m1, budTip, blushMid, blushMid, carmineTip);
    }

    const stalk = new Grown();
    stalk.tube(
      [
        new THREE.Vector3(0, 0.008, 0),
        new THREE.Vector3(-0.015, -0.22, 0.01),
        new THREE.Vector3(-0.032, -0.56, 0.02),
      ],
      [0.014, 0.013, 0.011],
      [new THREE.Color(0x4b703d), new THREE.Color(0x3a5a30), new THREE.Color(0x284222)],
      5,
      0,
    );
    const vOff = pos.length / 3;
    pos.push(...stalk.pos);
    col.push(...stalk.col);
    for (const id of stalk.idx) idx.push(vOff + id);

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geom.setIndex(idx);
    geom.computeVertexNormals();
    return geom;
  };

  cachedLotusGeoms = {
    floatingPad: buildPad(0.026, 0.052, 0.38),
    cuppedPad: buildPad(0.135, 0.082, 0.86),
    flower: buildSculptedFlower(false),
    whiteFlower: buildSculptedFlower(true),
    bud: buildPointedBud(),
  };
  return cachedLotusGeoms;
}

function createForkedVeinLotusPadMaterial(timeUniform, isCupped) {
  return createForkedVeinLotusPadTSLMaterial(timeUniform, isCupped);
}

function createNoddingBlossomMaterial(timeUniform) {
  return createNoddingBlossomTSLMaterial(timeUniform);
}

export function createRealisticLotusSystem({
  root,
  padPlacements,
  flowerPlacements,
  whiteFlowerPlacements = [],
  budPlacements = [],
  timeUniform,
}) {
  const safeTimeUniform = timeUniform ?? { value: 0 };
  const geoms = getRealisticLotusGeometries();
  const floatingPads = [];
  const cuppedPads = [];

  for (let i = 0; i < padPlacements.length; i++) {
    const item = padPlacements[i];
    if (item[1] > 0.09) cuppedPads.push(item);
    else floatingPads.push(item);
  }

  const dummy = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const meshes = [];

  const buildPadInst = (name, baseGeom, list, isCupped, cacheKey) => {
    if (!list.length) return;
    const geom = baseGeom.clone();
    const meta = new Float32Array(list.length * 3);
    const mat = createForkedVeinLotusPadMaterial(safeTimeUniform, isCupped, cacheKey);
    const inst = new THREE.InstancedMesh(geom, mat, list.length);
    inst.name = name;
    inst.castShadow = false;
    inst.receiveShadow = true;

    for (let i = 0; i < list.length; i++) {
      const [x, y, z, s, yaw, h] = list[i];
      pos.set(x, y, z);
      const tiltX = isCupped ? (hash(i, 11) - 0.5) * 0.28 : (hash(i, 11) - 0.5) * 0.05;
      const tiltZ = isCupped ? (hash(i, 17) - 0.5) * 0.28 : (hash(i, 17) - 0.5) * 0.05;
      euler.set(tiltX, yaw, tiltZ, 'YXZ');
      quat.setFromEuler(euler);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);

      meta[i * 3 + 0] = h ?? hash(i, 3);
      meta[i * 3 + 1] = hash(i, 29); // age: young bronze / lush jade / aged gold
      meta[i * 3 + 2] = isCupped ? hash(i, 41) * 0.55 : (0.35 + hash(i, 41) * 0.65); // wetness pool
    }
    geom.setAttribute('aPadMeta', new THREE.InstancedBufferAttribute(meta, 3));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
    meshes.push(inst);
  };

  buildPadInst('song-lotus-pads-floating', geoms.floatingPad, floatingPads, false, 'wf-lotus-pad-float-v1');
  buildPadInst('song-lotus-pads-cupped', geoms.cuppedPad, cuppedPads, true, 'wf-lotus-pad-cup-v1');

  const buildBlossomInst = (name, geom, list, cacheKey) => {
    if (!list.length) return;
    const mat = createNoddingBlossomMaterial(safeTimeUniform, cacheKey);
    const inst = new THREE.InstancedMesh(geom, mat, list.length);
    inst.name = name;
    inst.castShadow = false;
    inst.receiveShadow = true;
    for (let i = 0; i < list.length; i++) {
      const [x, y, z, s, yaw] = list[i];
      pos.set(x, y, z);
      euler.set((hash(i, 53) - 0.5) * 0.16, yaw, (hash(i, 59) - 0.5) * 0.16, 'YXZ');
      quat.setFromEuler(euler);
      scl.set(s, s, s);
      dummy.compose(pos, quat, scl);
      inst.setMatrixAt(i, dummy);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
    meshes.push(inst);
  };

  buildBlossomInst('song-lotus-flowers', geoms.flower, flowerPlacements, 'wf-lotus-flower-v1');
  buildBlossomInst('song-lotus-flowers-white', geoms.whiteFlower, whiteFlowerPlacements, 'wf-lotus-flower-white-v1');
  buildBlossomInst('song-lotus-buds', geoms.bud, budPlacements, 'wf-lotus-bud-v1');
  return meshes;
}

// 多核心自然荷湾团簇生成器（彻底杜绝一维黄金角螺旋蛇形线与死板圆饼阵：
// 每处荷湾自动分裂为 3~5 簇交叠子荷丛，外疏内密，兼备贴水圆叶、亭亭擎盖立叶、三层舟瓣粉莲/玉白莲与含苞荷箭！）
export function populateOrganicLotusDrifts({
  root,
  coves,
  groundAt,
  maxGround = -0.22,
  avoidFn = null,
  timeUniform = null,
  seedBase = 7001,
}) {
  const padPlacements = [];
  const flowerPlacements = [];
  const whiteFlowerPlacements = [];
  const budPlacements = [];

  for (let cIdx = 0; cIdx < coves.length; cIdx++) {
    const cove = coves[cIdx];
    const { cx, cz, rx = 14, rz = 12, count = 48, scaleMul = 1.0 } = cove;
    const subCount = 4;
    const subCenters = [];
    for (let s = 0; s < subCount; s++) {
      const sa = hash(seedBase + cIdx * 37, s * 11 + 3) * TAU;
      const sr = (s === 0 ? 0.12 : 0.34 + hash(seedBase + cIdx * 37, s * 17 + 5) * 0.42);
      subCenters.push([
        cx + Math.cos(sa) * rx * sr,
        cz + Math.sin(sa) * rz * sr,
        rx * (0.42 + hash(seedBase + cIdx * 37, s * 23 + 7) * 0.32),
        rz * (0.42 + hash(seedBase + cIdx * 37, s * 29 + 9) * 0.32),
      ]);
    }

    let placedInCove = 0;
    const maxAttempts = count * 3;
    for (let a = 0; a < maxAttempts && placedInCove < count; a++) {
      const salt = seedBase + cIdx * 409 + a * 13;
      const [scx, scz, srx, srz] = subCenters[a % subCount];
      // 完全独立的二维随机采样（绝不使用同余锁死的黄金角序列！）
      const theta = hash(salt, 1) * TAU;
      const uRad = Math.pow(hash(salt, 2), 0.68);
      const lobe = 1.0 + 0.24 * Math.sin(theta * 3.0 + cIdx * 1.7) + 0.14 * Math.cos(theta * 5.0 - salt * 0.01);
      const px = scx + Math.cos(theta) * srx * uRad * lobe;
      const pz = scz + Math.sin(theta) * srz * uRad * lobe;

      if (groundAt && groundAt(px, pz) > maxGround) continue;
      if (avoidFn && avoidFn(px, pz)) continue;

      placedInCove++;
      const coreDensity = 1.0 - Math.min(1.0, uRad * 0.85);
      const isStanding = hash(salt, 3) < (0.36 + coreDensity * 0.26);
      const padScale = (0.92 + hash(salt, 4) * 0.92 + coreDensity * 0.24) * scaleMul;
      const padY = isStanding
        ? (0.18 + hash(salt, 5) * 0.46 + coreDensity * 0.14) * Math.min(1.22, scaleMul)
        : (0.025 + hash(salt, 5) * 0.028);
      const padYaw = hash(salt, 6) * TAU;
      padPlacements.push([px, padY, pz, padScale, padYaw, hash(salt, 7)]);

      // 荷叶掩映间自然抽出盛放三层粉莲、玉白莲与尖角荷箭
      const bloomRoll = hash(salt, 8);
      const bx = px + (hash(salt, 9) - 0.5) * 0.38 * scaleMul;
      const bz = pz + (hash(salt, 10) - 0.5) * 0.38 * scaleMul;
      const byaw = hash(salt, 11) * TAU;
      if (bloomRoll < 0.27) {
        const fy = (isStanding ? padY + 0.12 : 0.24) + hash(salt, 12) * 0.26;
        const fs = (1.12 + hash(salt, 13) * 0.52) * scaleMul;
        flowerPlacements.push([bx, fy, bz, fs, byaw]);
      } else if (bloomRoll < 0.37) {
        const fy = (isStanding ? padY + 0.10 : 0.22) + hash(salt, 12) * 0.24;
        const fs = (1.08 + hash(salt, 13) * 0.46) * scaleMul;
        whiteFlowerPlacements.push([bx, fy, bz, fs, byaw]);
      } else if (bloomRoll < 0.54) {
        const by = (isStanding ? padY * 0.82 : 0.18) + hash(salt, 12) * 0.24;
        const bs = (1.06 + hash(salt, 13) * 0.46) * scaleMul;
        budPlacements.push([bx, by, bz, bs, byaw]);
      }
    }
  }

  const meshes = createRealisticLotusSystem({
    root,
    padPlacements,
    flowerPlacements,
    whiteFlowerPlacements,
    budPlacements,
    timeUniform,
  });

  return {
    meshes,
    padCount: padPlacements.length,
    flowerCount: flowerPlacements.length + whiteFlowerPlacements.length,
    budCount: budPlacements.length,
  };
}

// ============================================================================
// 5. Waterfront Timber, Ashlar Stone Revetments, Catenary Ropes & Props
// ============================================================================
const propMatCache = new WeakMap();

function buildGraniteAshlarTextures() {
  const W = 256, H = 256;
  const colData = new Uint8Array(W * H * 4);
  const bumpData = new Uint8Array(W * H * 4);
  const courses = 6;
  const courseH = H / courses;

  for (let y = 0; y < H; y++) {
    const cIdx = Math.min(courses - 1, Math.floor(y / courseH));
    const localY = y - cIdx * courseH;
    const blocksInCourse = cIdx % 2 === 0 ? 3 : 4;
    const blockW = W / blocksInCourse;
    const xShift = (cIdx * 67) % W;

    for (let x = 0; x < W; x++) {
      const sx = (x + xShift) % W;
      const bIdx = Math.min(blocksInCourse - 1, Math.floor(sx / blockW));
      const localX = sx - bIdx * blockW;
      const isMortar = localY < 3 || localY > courseH - 2.5 || localX < 3 || localX > blockW - 2.5;
      const chamfer = Math.min(localY, courseH - localY, localX, blockW - localX);

      const blockTone = (hash(cIdx * 17 + bIdx * 31, 3) - 0.5) * 24;
      const chisel = (hash(Math.floor(x * 0.5), y) - 0.5) * 14 + Math.sin((x + y * 2) * 0.45) * 3.5;
      // 底部一皮略带江南水气微润青苍色泽
      const damp = clamp(1 - y / (H * 0.30), 0, 1);

      let r, g, b, hVal;
      if (isMortar) {
        r = 72; g = 77; b = 74;
        hVal = 48;
      } else {
        const edgeBevel = clamp((chamfer - 2.5) / 5.0, 0, 1);
        const base = 148 + blockTone + chisel - (1 - edgeBevel) * 18;
        r = clamp(Math.round(base * (1 - damp * 0.22) + damp * 14), 55, 215);
        g = clamp(Math.round((base + 3) * (1 - damp * 0.14) + damp * 24), 60, 218);
        b = clamp(Math.round((base - 2) * (1 - damp * 0.24) + damp * 16), 55, 210);
        hVal = clamp(Math.round(135 + edgeBevel * 78 + chisel * 2.2), 70, 250);
      }
      const p = (y * W + x) * 4;
      colData[p] = r;
      colData[p + 1] = g;
      colData[p + 2] = b;
      colData[p + 3] = 255;
      bumpData[p] = hVal;
      bumpData[p + 1] = hVal;
      bumpData[p + 2] = hVal;
      bumpData[p + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(colData, W, H, THREE.RGBAFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.DataTexture(bumpData, W, H, THREE.RGBAFormat);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  // 压顶帽石横向斩假石条纹贴图
  const CW = 128, CH = 128;
  const capData = new Uint8Array(CW * CH * 4);
  for (let y = 0; y < CH; y++) {
    const seam = (y % 32) < 2;
    const slabTone = (hash(Math.floor(y / 32), 9) - 0.5) * 16;
    for (let x = 0; x < CW; x++) {
      const grain = (hash(x, Math.floor(y * 0.5)) - 0.5) * 11;
      const v = seam ? 96 : clamp(Math.round(182 + slabTone + grain), 120, 222);
      const p = (y * CW + x) * 4;
      capData[p] = v;
      capData[p + 1] = clamp(v + 2, 0, 255);
      capData[p + 2] = clamp(v - 5, 0, 255);
      capData[p + 3] = 255;
    }
  }
  const capMap = new THREE.DataTexture(capData, CW, CH, THREE.RGBAFormat);
  capMap.wrapS = capMap.wrapT = THREE.RepeatWrapping;
  capMap.colorSpace = THREE.SRGBColorSpace;
  capMap.needsUpdate = true;

  return { map, bumpMap, capMap };
}

let sharedQuayTex = null;

export function addAshlarRevetmentBlock(parent, [sx, sy, sz], [px, py, pz], yawOrMaterial = 0, materialOrYaw = null, tileMeters = 2.4) {
  let yaw = 0;
  let material = materialOrYaw;
  if (typeof yawOrMaterial === 'number') {
    yaw = yawOrMaterial;
    material = materialOrYaw;
  } else if (yawOrMaterial && typeof yawOrMaterial === 'object') {
    material = yawOrMaterial;
    yaw = typeof materialOrYaw === 'number' ? materialOrYaw : 0;
  }
  const geom = new THREE.BoxGeometry(sx, sy, sz);
  const posAttr = geom.attributes.position;
  const nrmAttr = geom.attributes.normal;
  const uvAttr = geom.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i), vy = posAttr.getY(i), vz = posAttr.getZ(i);
    const nx = Math.abs(nrmAttr.getX(i)), ny = Math.abs(nrmAttr.getY(i));
    if (ny > 0.5) {
      uvAttr.setXY(i, (vx + sx * 0.5) / tileMeters, (vz + sz * 0.5) / tileMeters);
    } else if (nx > 0.5) {
      uvAttr.setXY(i, (vz + sz * 0.5) / tileMeters, (vy + sy * 0.5) / (tileMeters * 0.72));
    } else {
      uvAttr.setXY(i, (vx + sx * 0.5) / tileMeters, (vy + sy * 0.5) / (tileMeters * 0.72));
    }
  }
  const mesh = new THREE.Mesh(geom, material);
  mesh.position.set(px, py, pz);
  if (yaw) mesh.rotation.y = yaw;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function getWaterfrontPropMaterials(mats) {
  if (propMatCache.has(mats)) return propMatCache.get(mats);
  if (!sharedQuayTex) sharedQuayTex = buildGraniteAshlarTextures();
  const created = {
    hempRope: new THREE.MeshStandardMaterial({ color: 0xb59b66, roughness: 0.94 }),
    wicker: new THREE.MeshStandardMaterial({ color: 0x9f834e, roughness: 0.92 }),
    wetMossTimber: new THREE.MeshStandardMaterial({ color: 0x26382b, roughness: 0.88 }),
    ashlarRevetment: new THREE.MeshStandardMaterial({
      map: sharedQuayTex.map,
      bumpMap: sharedQuayTex.bumpMap,
      bumpScale: 0.045,
      roughness: 0.86,
    }),
    graniteCoping: new THREE.MeshStandardMaterial({
      map: sharedQuayTex.capMap,
      bumpMap: sharedQuayTex.bumpMap,
      bumpScale: 0.022,
      roughness: 0.80,
    }),
    mossyWaterBase: new THREE.MeshStandardMaterial({
      map: sharedQuayTex.map,
      color: 0x5c7364,
      roughness: 0.91,
    }),
    carvedBaluster: new THREE.MeshStandardMaterial({
      map: sharedQuayTex.capMap,
      color: 0xd0ccc0,
      roughness: 0.78,
    }),
    ironDark: new THREE.MeshStandardMaterial({ color: 0x2d3336, roughness: 0.65, metalness: 0.35 }),
    warmLantern: new THREE.MeshStandardMaterial({
      color: 0xffdf9a,
      emissive: 0xd98a2b,
      emissiveIntensity: 0.85,
      roughness: 0.45,
    }),
  };
  propMatCache.set(mats, created);
  return created;
}

// True 3D sagging catenary rope/rail tube (NEVER uses LineSegments, preserving 80m line-merge test invariant!)
export function addCatenaryRope(parent, p0, p1, sag = 0.24, radius = 0.022, material, segments = 8) {
  const pts = [];
  const radii = [];
  const cols = [];
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const drop = 4 * t * (1 - t) * sag;
    pts.push(new THREE.Vector3(
      THREE.MathUtils.lerp(p0[0], p1[0], t),
      THREE.MathUtils.lerp(p0[1], p1[1], t) - drop,
      THREE.MathUtils.lerp(p0[2], p1[2], t),
    ));
    radii.push(radius);
    cols.push(white);
  }
  const grown = new Grown();
  grown.tube(pts, radii, cols, 5, 0);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(grown.pos, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(grown.nrm, 3));
  geom.setIndex(grown.idx);
  const m = new THREE.Mesh(geom, material);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Tall weathered mooring bollard with wet waterline collar + multi-turn coiled hemp rope wraps
export function addRopeWrappedBollard(parent, x, bottomY, topY, z, radius, mats) {
  const pm = getWaterfrontPropMaterials(mats);
  const h = topY - bottomY;
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.94, radius * 1.04, h, 8),
    mats.darkWood,
  );
  post.position.set(x, bottomY + h * 0.5, z);
  post.castShadow = true;
  post.receiveShadow = true;
  parent.add(post);

  // Chamfered weathered cap
  const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.02, radius * 0.65, 8), mats.wood);
  cap.position.set(x, topY + radius * 0.3, z);
  parent.add(cap);

  // Dark wet moss collar near waterline (y ≈ 0)
  if (bottomY < 0.05 && topY > 0.25) {
    const wetH = 0.52;
    const wet = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.09, radius * 1.12, wetH, 8),
      pm.wetMossTimber,
    );
    wet.position.set(x, 0.06, z);
    parent.add(wet);
  }

  // 4 stacked hemp rope coils near bollard head
  const coilBaseY = topY - 0.36;
  for (let c = 0; c < 4; c++) {
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.08, 0.024, 6, 12),
      pm.hempRope,
    );
    torus.rotation.x = Math.PI * 0.5 + (c % 2 === 0 ? 0.06 : -0.05);
    torus.position.set(x, coilBaseY + c * 0.052, z);
    torus.castShadow = true;
    parent.add(torus);
  }
}

// Woven basketwork conical wicker fish/eel trap (竹编鱼篓, ported from kit_pilings.js)
export function addWickerFishTrap(parent, x, y, z, yaw = 0, pitch = 0, scale = 1, mats) {
  const pm = getWaterfrontPropMaterials(mats);
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.set(pitch, yaw, 0, 'YXZ');
  grp.scale.setScalar(scale);
  parent.add(grp);

  // Main woven belly + tapered tail cone + dark recessed funnel throat
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.68, 9), pm.wicker);
  body.rotation.z = Math.PI * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  grp.add(body);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.34, 9), pm.wicker);
  tail.rotation.z = -Math.PI * 0.5;
  tail.position.x = 0.50;
  tail.castShadow = true;
  grp.add(tail);

  const throat = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.22, 9), mats.darkWood);
  throat.rotation.z = -Math.PI * 0.5;
  throat.position.x = -0.25;
  grp.add(throat);

  // 3 dark-bamboo binding hoops
  for (const hx of [-0.26, 0.02, 0.28]) {
    const r = THREE.MathUtils.lerp(0.215, 0.155, (hx + 0.34) / 0.68);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r, 0.016, 5, 11), mats.darkWood);
    hoop.rotation.y = Math.PI * 0.5;
    hoop.position.x = hx;
    grp.add(hoop);
  }
  return grp;
}

// Forked timber crook leaning out over water with a wicker fish trap suspended on a 3D cord
export function addHangingCrookTrap(parent, anchorX, anchorY, anchorZ, outDx, outDz, mats) {
  const pm = getWaterfrontPropMaterials(mats);
  const tipX = anchorX + outDx * 0.95;
  const tipY = anchorY + 0.72;
  const tipZ = anchorZ + outDz * 0.95;

  // Leaning crook pole
  addCatenaryRope(parent, [anchorX, anchorY - 0.35, anchorZ], [tipX, tipY, tipZ], -0.03, 0.038, mats.darkWood, 4);
  // Suspension hemp cord
  const trapY = tipY - 0.82;
  addCatenaryRope(parent, [tipX, tipY - 0.02, tipZ], [tipX, trapY + 0.15, tipZ], 0.0, 0.014, pm.hempRope, 3);
  addWickerFishTrap(parent, tipX, trapY, tipZ, Math.atan2(outDx, outDz), 1.22, 0.86, mats);
}

// Harvested golden reed sheaf bound with twin hemp cords resting on dock planks
export function addReedBundleProp(parent, x, y, z, yaw = 0, scale = 1, mats) {
  const pm = getWaterfrontPropMaterials(mats);
  const grp = new THREE.Group();
  grp.position.set(x, y, z);
  grp.rotation.y = yaw;
  grp.scale.setScalar(scale);
  parent.add(grp);

  const sheaf = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.25, 8), mats.thatch ?? pm.wicker);
  sheaf.rotation.z = Math.PI * 0.48;
  sheaf.position.y = 0.15;
  sheaf.castShadow = true;
  grp.add(sheaf);

  for (const bx of [-0.28, 0.24]) {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 5, 10), pm.hempRope);
    tie.rotation.y = Math.PI * 0.5;
    tie.position.set(bx, 0.15, 0);
    grp.add(tie);
  }
  return grp;
}

// Swan-neck iron bracket warm river lantern (弯钩风灯) for docks, ferries & bridges
export function addSwanNeckDockLantern(parent, x, baseY, z, outDx, outDz, mats, withLight = false) {
  const pm = getWaterfrontPropMaterials(mats);
  const postH = 2.05;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.068, postH, 7), mats.darkWood);
  post.position.set(x, baseY + postH * 0.5, z);
  post.castShadow = true;
  parent.add(post);

  const topY = baseY + postH;
  const midX = x + outDx * 0.26, midZ = z + outDz * 0.26;
  const endX = x + outDx * 0.54, endZ = z + outDz * 0.54;
  addCatenaryRope(parent, [x, topY - 0.08, z], [midX, topY + 0.28, midZ], -0.04, 0.022, pm.ironDark, 4);
  addCatenaryRope(parent, [midX, topY + 0.28, midZ], [endX, topY + 0.06, endZ], -0.03, 0.018, pm.ironDark, 4);

  const cageY = topY - 0.18;
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.28, 6), pm.warmLantern);
  core.position.set(endX, cageY, endZ);
  parent.add(core);

  const roofCap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.15, 6), pm.ironDark);
  roofCap.position.set(endX, cageY + 0.19, endZ);
  parent.add(roofCap);

  const baseTray = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.05, 6), pm.ironDark);
  baseTray.position.set(endX, cageY - 0.16, endZ);
  parent.add(baseTray);

  if (withLight) {
    const light = new THREE.PointLight(0xffb85c, 1.35, 14, 1.8);
    light.position.set(endX, cageY - 0.05, endZ);
    parent.add(light);
  }
}

// Single merged mesh of swaying waterline aquatic weed skirts (水草裙, 1 draw call for all pilings!)
export function createPileWeedSkirtMesh(pileWaterPoints, timeUniform) {
  if (!pileWaterPoints?.length) return null;
  const grown = new Grown();
  const baseCol = new THREE.Color(0x1f3d28);
  const tipCol = new THREE.Color(0x3f6b3c);

  pileWaterPoints.forEach(([px, py, pz, radius = 0.14], idx) => {
    const strands = 9;
    for (let s = 0; s < strands; s++) {
      const a = (s / strands) * TAU + hash(idx, s) * 0.4;
      const sx = px + Math.cos(a) * radius * 0.96;
      const sz = pz + Math.sin(a) * radius * 0.96;
      const len = 0.42 + hash(idx * 7, s) * 0.36;
      // Trail gently downstream (+X / +Z current)
      const pts = [
        new THREE.Vector3(sx, py + 0.05, sz),
        new THREE.Vector3(sx + 0.10 * len + Math.cos(a) * 0.04, py - 0.06, sz + 0.05 * len + Math.sin(a) * 0.04),
        new THREE.Vector3(sx + 0.28 * len + Math.cos(a) * 0.07, py - 0.13, sz + 0.12 * len + Math.sin(a) * 0.07),
        new THREE.Vector3(sx + 0.52 * len + Math.cos(a) * 0.08, py - 0.18, sz + 0.20 * len + Math.sin(a) * 0.08),
      ];
      grown.ribbon(pts, [0.042, 0.052, 0.036, 0.008], [baseCol, baseCol, tipCol, tipCol], 0.20, s / strands);
    }
  });

  const geom = grown.toGeometry();
  const mat = createPileWeedTSLMaterial(timeUniform);
  const weedMesh = new THREE.Mesh(geom, mat);
  weedMesh.name = 'waterline-pile-weed-skirts';
  weedMesh.castShadow = false;
  weedMesh.receiveShadow = true;
  return weedMesh;
}
