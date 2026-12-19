import {petalDensity} from '../tsl/seasonal-foliage.js';
import * as THREE from 'three/webgpu';
import { plantBlossoms, petalDrifts } from '../world/blossom-grove.js';
import {
  buildSongSteppedApproach, registerWalkablePlatform,
} from '../song-architecture-kit.js';
import { westernAltar, listeningPavilion, peachFerry, villaEntrance, moonDoor } from './peach-landmarks.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { gardenWall, musicTable } from './peach-walls.js';
import { practiceActor, ferryHost } from './peach-performers.js';
import { addSongBambooClump } from '../plains-and-basins.js';
import { getWaterfrontPropMaterials } from '../waterfront-kit.js';
import { buildJiangnanPleasureBarge } from '../song-treasure-ships.js';
import { courtSlabs, dressQuarryStone } from '../tsl/settlement-node.js';
import { TAU, hash2, getWonderGeometries } from './wuxia-shared-kit.js';
import { villaX as vx, villaZ as vz, pond, bridge } from './peach-terrace.js';
import { peachPond } from './peach-pond.js';
import { rockGarden } from './peach-garden.js';
import { bambooHouse, gardenTimber } from './bamboo-house.js';
import { plantMaze } from './peach-maze.js';
import { altarSite, peakSite, dockSite } from './peach-layout.js';

// 渡口、桃阵、竹庄与东西两处观景点共用同一座岛的地形和路网。
export function buildPeachBlossomIsland({
  staticGroup,
  dynamicGroup,
  cover,
  mats,
  boatMaterials,
  groundAt,
  colliders,
  boats,
  builders,
  wm,
  km,
}) {
  const ix = 10420, iz = 180;
  const wfMats = getWaterfrontPropMaterials(mats);
  const wg = getWonderGeometries();
  const islandGrp = new THREE.Group();
  islandGrp.name = 'peach-blossom-island-wonder';
  staticGroup.add(islandGrp);

  // The altar occupies the west court of the middle ring.
  const [bx0, bz0] = altarSite;
  const wood = gardenTimber();
  const stone = dressQuarryStone(new SongStandardNodeMaterial());
  const altarTop = westernAltar(islandGrp, groundAt, colliders, stone, wood);

  // 清音竹莊。门、廊、池岸和道路都从同一片分台地形取高。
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

  gardenWall(villa, vG, colliders, wood);

  // The outer landing is uphill of the doorway. Survey it too, otherwise the
  // approach slopes back through the threshold as the path climbs.
  const gatePatch = samplePatchG(0, 28.8, 5.2, 2.0);
  const gateY = Math.max(gatePatch.maxG + .24, vG(0, 34) + .32);
  const gateSkirtH = gateY - gatePatch.minG + .55;
  vBox([10.4, gateSkirtH, 3.8], [0, gateY - gateSkirtH * .5, 28.8], stone);
  vBox([10.4, .18, 3.8], [0, gateY - .05, 28.8], stone);
  registerWalkablePlatform(villa, {
    z: 28.8, width: 10.4, depth: 3.8, topY: gateY + .04, baseY: gateY - gateSkirtH, exact: true,
  });
  colliders?.push({
    type: 'box', isBridgeDeck: true,
    min: [vx - 5.2, gateY - gateSkirtH, vz + 26.9], max: [vx + 5.2, gateY + .04, vz + 30.7],
  });
  villaEntrance(villa, gateY, colliders, wood, wm.plaqueTaohuaZhuang);
  for (const side of [-1, 1]) colliders?.push({
    type: 'box', min: [vx + side * 3.492 - 1.631, gateY, vz + 27.143],
    max: [vx + side * 3.492 + 1.631, gateY + 4.28, vz + 30.457],
  });
  colliders?.push({
    type: 'box', min: [vx - 5.61, gateY + 3.69, vz + 27.12], max: [vx + 5.61, gateY + 4.34, vz + 30.48],
  });
  for (const [zStart, zEnd, width] of [[30.7, 34, 4.4], [26.9, 22.4, 4]]) {
    buildSongSteppedApproach(villa, {
      zStart, zEnd, width, yStart: gateY + .04, yEnd: vG(0, zEnd) + .036,
      followTreads: true, fixedSpan: true, stepMat: stone, railMat: km.cypressDark,
    });
  }

  const cottage = spec => bambooHouse(villa, vG, colliders, wood, spec);
  const pondWaterAt = peachPond(villa, dynamicGroup, vG, colliders);
  rockGarden(villa, vG, colliders);

  const houses = [-1, 1].map(side => {
    const yaw = -side * Math.PI / 2;
    const front = cottage({ x: side * 17.53, z: 14.45, yaw, w: 9.35, d: 5.5,
      name: side > 0 ? 'qingyin-study' : 'qingyin-tea-house' });
    const rear = cottage({ x: side * 18.83, z: -6.48, yaw, w: 8.48, d: 5.22,
      name: side > 0 ? 'qingyin-library' : 'qingyin-music-room' });
    return { side, front, rear };
  });

  moonDoor(villa, vG, colliders, stone, wood, wm.plaqueTaohua);

  const mainSteps = cottage({ x: 0, z: -18.8, w: 18.18, d: 8.35,
    plaque: wm.plaqueLuoying, name: 'qingyin-luoying-hall' });

  musicTable(villa, vG, colliders, wood);
  if (builders?.ribbon) {
    const paving = courtSlabs();
    paving.userData.isSongRoad = true;
    function path(pts, w = 2.2) {
      const samples = [];
      for (let i = 0; i < pts.length; i++) {
        const [x, z] = pts[i], [a, b] = pts[i - 1] ?? pts[0];
        const n = Math.max(1, Math.ceil(Math.hypot(x - a, z - b) / .81));
        for (let j = 1; j <= n; j++) {
          const u = a + (x - a) * j / n, v = b + (z - b) * j / n;
          samples.push([vx + u, vG(u, v) + .037, vz + v]);
        }
      }
      builders.ribbon(islandGrp, samples, w, paving);
    }
    path([[0, 22.45], [0, 21], [0, pond.z + bridge.halfRun]]);
    path([[0, pond.z - bridge.halfRun], [0, 11.28], [0, 8], [0, 3.6], [0, 0], [0, -2], [0, -7.2], mainSteps]);
    for (const { side, front, rear } of houses) {
      const corner = Math.abs(front[0]) - .82;
      path([[0, 21], [6.72 * side, 21], [(corner - .45) * side, 20.2],
        [corner * side, 16.24], [corner * side, 14.45], front], 1.62);
      path([[0, -2.4], [3 * side, -5.26], [6 * side, -6.48], rear], 1.75);
    }
  }
  for (const [bxC, bzC, bsd] of [
    [vx - 21.5, vz + 2.0, 10411], [vx + 21.5, vz + 1.5, 10417],
    [vx - 22.0, vz - 21.5, 10423], [vx + 22.0, vz - 21.5, 10429],
    [vx - 31.5, vz + 12.0, 10433], [vx + 31.5, vz + 10.5, 10439],
    [vx - 30.5, vz - 14.0, 10443], [vx + 30.5, vz - 15.0, 10449],
  ]) {
    addSongBambooClump(staticGroup, bxC, bzC, bsd, mats, groundAt, 1.22);
  }

  const [px0, pz0] = peakSite;
  const peakTop = listeningPavilion(islandGrp, groundAt, colliders, stone, wood, wm.plaqueTingtao);
  const fluteMaster = practiceActor(dynamicGroup, wm, 10699, true);
  fluteMaster.position.set(px0 + 1.5, peakTop, pz0 + 1.6);
  fluteMaster.rotation.y = Math.PI * 0.48; // 面向浩瀚无边东海吹箫！
  fluteMaster.scale.setScalar(1.05);

  // 石坛与前院各有一位习剑弟子。
  const swordDisciples = [];
  for (const [dx, dy, dz, r, spd, sd] of [
    [bx0, altarTop, bz0, 3.6, .354, 10681],
    [vx + 4.2, null, vz + 7.46, 1.54, .77, 10682],
  ]) {
    const disc = practiceActor(dynamicGroup, wm, sd);
    disc.position.set(dx, dy ?? groundAt(dx, dz), dz);
    swordDisciples.push({ fig: disc, cx: dx, cy: dy, cz: dz, r, spd, phase: sd * .1 });
  }

  // The landing is on dry sand and the boats lie beyond the low tide line.
  const landing = peachFerry(islandGrp, groundAt, colliders, wood, wm.plaquePeachFerry, wm.plaquePeachGuide);
  ferryHost(dynamicGroup, dockSite[0] - 2.13, landing, dockSite[1] + 1.15);
  const dockX = dockSite[0], dockZ = dockSite[1] + 18;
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

  const maze = plantMaze(islandGrp, dynamicGroup, cover, groundAt, colliders, wood);

  // Four ages, with a separate forked leader on the twin-stem trees.
  const habits = ['ancient','twin','prime','sapling'];
  const stands = habits.map(()=>({transforms:[],tints:[]}));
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

  // Courtyard trees stay outside the turning envelope of both stairs.
  const anchors = [
    ...maze.trees.sort((a, b) => b.hue - a.hue),
    { x: vx - 9.37, z: vz - 10.59, hue: 0, habit: 1 },
    { x: vx + 9.16, z: vz - 9.87, hue: 1, habit: 0 },
    { x: vx - 15.4, z: vz - 19.47, hue: 1, habit: 0 },
    { x: vx + 16.24, z: vz - 17.93, hue: 0, habit: 1 },
    { x: vx - 14.8, z: vz + 24.34, hue: 1, habit: 1 },
    { x: vx + 18.5, z: vz + 23.69, hue: 0, habit: 2 },
    { x: vx - 8.35, z: vz + 7.89, hue: 1, habit: 1 },
    { x: vx + 7.84, z: vz + 8.23, hue: 2, habit: 2 },
    { x: vx - 8.67, z: vz + 24.77, hue: 0, habit: 2 },
    { x: vx + 8.53, z: vz + 25.32, hue: 1, habit: 1 },
  ];
  const totalCandidates = 3375;
  const occupied = new Map();
  for (let i = -anchors.length; i < totalCandidates; i++) {
    const anchor = i < 0 ? anchors[i + anchors.length] : null;
    let tx, tz, forcedMorph = -1;
    if (anchor) {
      tx = anchor.x;
      tz = anchor.z;
      forcedMorph = anchor.habit;
    } else if (i < 1000) {
      // 20 处母树花坞簇团（每坞 50 株：老树居中 -> 双叉大树 -> 青壮树 -> 外缘幼苗）
      const gIdx = i % groveCenters.length;
      const localK = Math.floor(i / groveCenters.length);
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
      const k = i - 1000;
      const nRest = totalCandidates - 1000;
      const a = k * 2.399963;
      const rf = Math.pow((k + 0.5) / nRest, 0.54);
      tx = ix + Math.cos(a) * 342 * rf + (hash2(i, 3) - 0.5) * 12.0;
      tz = iz + Math.sin(a) * 252 * rf + (hash2(i, 7) - 0.5) * 10.0;
    }

    if (Math.hypot(tx - bx0, tz - bz0) < 19.5) continue;
    if (!anchor && Math.abs(tx - vx) < 31.5 && Math.abs(tz - vz) < 34.5) continue;
    if (Math.hypot(tx - px0, tz - pz0) < 13.5) continue;
    if (Math.abs(tx - dockSite[0]) < 9 && tz > dockSite[1] - 10) continue;
    if (maze.inside(tx, tz)) continue;
    const gy = groundAt(tx, tz);
    if (gy < .78) continue;
    // Outer hedges can crest a cliff. Test both sides of the root ball.
    if (Math.max(Math.abs(groundAt(tx + 1, tz) - gy), Math.abs(groundAt(tx, tz + 1) - gy),
      Math.abs(groundAt(tx - 1, tz) - gy), Math.abs(groundAt(tx, tz - 1) - gy)) > .79) continue;
    const cell = Math.floor((tx - vx) / 4) * 256 + Math.floor((tz - vz) / 4);
    let taken = false;
    const spacing = anchor ? 1.96 : 3.32;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const set = occupied.get(cell + dx * 256 + dz);
      if (set?.some(([x,z]) => (tx-x)**2 + (tz-z)**2 < spacing**2)) taken = true;
    }
    if (taken) continue;
    if (!occupied.has(cell)) occupied.set(cell, []);
    occupied.get(cell).push([tx,tz]);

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

    if (!anchor) {
      sc *= 1.18;
      maze.beneath(tx, tz, i);
    } else if (anchor.hue === 2) sc = Math.max(sc, 1.34);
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
    cover?.root(tx, tz, sc);

    const hueRoll = hash2(i, 43);
    const stand=stands[morph];
    stand.transforms.push(matCopy);
    stand.tints.push(anchor?.hue ?? (hueRoll < .41 ? 0 : 1));
    if (morph===0 && driftMatrices.length<380) {
      const dSc = .65 + hash2(i,53)*.64;
      tmpP.set(tx+(hash2(i,59)-.5)*2.4,gy,tz+(hash2(i,61)-.5)*2.4);
      tiltEuler.set(0, yaw*.7, 0);
      tmpQ.setFromEuler(tiltEuler);
      tmpS.set(dSc,1,dSc);
      driftMatrices.push(tmpM.compose(tmpP,tmpQ,tmpS).clone());
    }
  }

  if (cover) cover.map.needsUpdate = true;
  const updatePlants = maze.install();
  const eye = new THREE.Vector3(ix, 0, iz);
  const instMeshes=stands.flatMap(({transforms,tints},i)=>
    plantBlossoms(dynamicGroup,habits[i],transforms,tints,true));
  const petals=petalDrifts(driftMatrices,groundAt);
  instMeshes.push(petals);
  dynamicGroup.add(petals);
  const trees=stands.flatMap(s=>s.transforms);
  const totalTrees=trees.length;

  // Place the drifting petals under actual boughs. The wind advances their
  // phase analytically, with a short fade at the ends of each fall.
  const petalCount = Math.min(totalTrees,2450);
  const petalState = new Float32Array(petalCount * 5); // x, y, z, phase, scale
  const petalInst = new THREE.InstancedMesh(wg.singlePetalFlakeGeom, wm.petalFlakeMat, petalCount);
  petalInst.name = 'peach-island-3d-fluttering-petals';
  petalInst.frustumCulled = false;
  petalInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pDummy = new THREE.Object3D();
  const pColor = new THREE.Color();
  const petalHexes = [0xffb7ce, 0xf68eae, 0xffdae6, 0xec6d94];
  for (let i = 0; i < petalCount; i++) {
    const m = trees[i*257%totalTrees].elements;
    const a=hash2(i,31)*TAU, r=.6+hash2(i,37)*1.52;
    const px=m[12]+Math.cos(a)*r*m[5], pz=m[14]+Math.sin(a)*r*m[5];
    const py=groundAt(px,pz),ph=hash2(i,47)*TAU;
    const sc=.18+hash2(i,53)*.24;
    petalState.set([px,py,pz,ph,sc],i*5);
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
    pondWaterAt,
    maze: maze.plan,
    totalTrees,
    ageCounts: {
      ancient: stands[0].transforms.length,
      prime: stands[1].transforms.length+stands[2].transforms.length,
      young: stands[3].transforms.length,
    },
    update(dt, t, viewer = null) {
      fluteMaster.rotation.y = Math.PI * 0.48 + Math.sin(t * 1.1) * 0.16;
      fluteMaster.rotation.z = Math.sin(t * 1.65) * 0.04;
      for (const sd of swordDisciples) {
        const ang = t * sd.spd + sd.phase;
        const px = sd.cx + Math.cos(ang) * sd.r;
        const pz = sd.cz + Math.sin(ang * 2) * sd.r * 0.55;
        const dx = -Math.sin(ang) * sd.r * sd.spd;
        const dz = Math.cos(ang * 2) * 2 * sd.r * 0.55 * sd.spd;
        sd.fig.position.set(px, (sd.cy ?? groundAt(px, pz)) + .016, pz);
        sd.fig.rotation.y = Math.atan2(dx, dz);
        sd.fig.userData.form = ang;
      }
      if (viewer?.x != null) eye.copy(viewer);
      else if (viewer) eye.fromArray(viewer);
      updatePlants(eye);
      const cx = eye.x, cz = eye.z;
      const density = petalDensity();
      petals.count = Math.round(petals.instanceMatrix.count * density);
      let count=0;
      for (let i = 0; i < petalCount * density; i++) {
        const base=i*5, px=petalState[base], pz=petalState[base+2];
        if ((cx-px)**2+(cz-pz)**2>56*56) continue;
        const ph=petalState[base+3], sc=petalState[base+4];
        const u=(ph+t*(.12+.042*ph/TAU))%1;
        const fall=trees[i*257%totalTrees].elements[5]*3.62;
        pDummy.position.set(px+Math.sin(t*1.79+ph)*.52+u*1.46,
          petalState[base+1]+fall*(1-u)+.13*Math.cos(t*2+ph),
          pz+.48*Math.cos(t*1.05+ph));
        pDummy.rotation.set(t * 1.9 + ph, t * 1.35 + ph * 1.7, Math.sin(t * 2.4 + ph) * .85);
        pDummy.scale.setScalar(sc*Math.min(1,u*15,(1-u)*12));
        pDummy.updateMatrix();
        petalInst.setMatrixAt(count++,pDummy.matrix);
      }
      petalInst.count=count;
      petalInst.visible=count>0;
      if(count) {
        petalInst.instanceMatrix.clearUpdateRanges();
        petalInst.instanceMatrix.addUpdateRange(0,count*16);
        petalInst.instanceMatrix.needsUpdate=true;
      }
    },
  };
}

