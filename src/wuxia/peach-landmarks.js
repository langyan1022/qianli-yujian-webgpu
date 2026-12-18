import * as THREE from 'three/webgpu';
import { buildSongSteppedApproach } from '../song-architecture-kit.js';
import { createTaijiBaguaFloorMesh } from '../song-interiors.js';
import { registerWalkablePlatform } from '../walkable-surfaces.js';
import { architecturalMesh, PLANK } from '../world/architectural-mesh.js';
import { trestleBrace } from '../world/trail-deck.js';
import { eaves, silkLight } from './bamboo-house.js';
import { villaX, villaZ } from './peach-terrace.js';
import { altarSite, peakSite, dockSite, trigrams } from './peach-layout.js';

const pi = Math.PI;
const octagon = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false, pi / 8);
const pole = new THREE.CylinderGeometry(.952, 1, 1, 12);
const cap = new THREE.SphereGeometry(1, 12, 8);

function site(parent, name, x, y, z) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function install(parent, parts, material) {
  const mesh = new THREE.Mesh(parts.finish(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
}

function octagonalCourt(parent, ground, colliders, stone, name, [x, z], r, run) {
  const top = ground(x, z) + .942;
  const base = site(parent, name, x, top, z), m = architecturalMesh(null, true);
  const edge = r * Math.cos(pi / 8);
  ground.addPavedZone?.(x - edge - run, x + edge + run, z - edge - run, z + edge + run);
  for (const [color, y, radius, depth, finish] of [
    [0x746e5f, -1.04, r + .33, 1.15, 13], [0x999886, -.621, r + .189, .246, 3],
    [0x7b8375, -.364, r - .116, .456, 13], [0xb1aa95, -.092, r, .184, 11],
  ]) m.part(octagon, color, 0, y, 0, radius, depth, radius, 0, 0, 0, finish);
  registerWalkablePlatform(base, {
    width: r * 2, depth: r * 2, topY: 0, baseY: -1.64, sides: 8, faceAngle: 0, exact: true,
  });
  colliders?.push({ type: 'box', isBridgeDeck: true,
    min: [x - r * .69, top - 1.51, z - r * .69], max: [x + r * .69, top, z + r * .69],
  });
  for (let j = 0; j < 4; j++) {
    const yaw = j * pi / 2, end = edge + run;
    buildSongSteppedApproach(base, {
      rotY: yaw, zStart: edge, zEnd: end, yStart: 0,
      yEnd: ground(x + Math.sin(yaw) * end, z + Math.cos(yaw) * end) + .037 - top,
      width: r < 8 ? 2.96 : 4.15, followTreads: true, fixedSpan: true, stepMat: stone, railMat: stone,
    });
  }
  return { base, m, top };
}

export function westernAltar(parent, ground, colliders, stone, material) {
  const { base, m, top } = octagonalCourt(parent, ground, colliders, stone,
    'peach-western-taiji', altarSite, 12.2, 5.85);
  base.add(createTaijiBaguaFloorMesh({
    cx: 0, y: -.052, cz: 0, radius: 7.2, height: .16, rimMargin: 0,
    rotY: pi / 2, yangHex: 0xeee9da, yinHex: 0x223842, goldHex: 0x5c8c78,
    withOctagonRim: false, withBagua: false,
  }));
  for (let k = 0; k < 8; k++) {
    const a = k * pi / 4, bits = trigrams[k][1];
    m.frame(0, 0, 0, a);
    for (let bar = 0; bar < 3; bar++) {
      const whole = bits & (1 << (2 - bar));
      for (const x of whole ? [0] : [-.704, .704]) {
        m.box(0x2c3f3d, x, .009, 8.26 + bar * .72, whole ? 2.58 : 1.17, .03, .32);
      }
    }
    // The standing stones are at the corners, never on an entrance axis.
    const theta = a + pi / 8, x = Math.sin(theta) * 11.27, z = Math.cos(theta) * 11.27;
    m.frame(x, 0, z, theta);
    m.box(0x655b4b, 0, .109, 0, 1.27, .261, .976, 0, 0, 0, 3);
    m.box(0x5d6b5e, 0, 1.39, 0, .919, 2.41, .62, 0, 0, 0, 3);
    for (const h of [.269, 2.49, 2.63]) m.box(0xb29963, 0, h, 0, 1.086, .073, .73, 0, 0, 0, 7);
    m.part(cap, 0xbba260, 0, 2.73, 0, .26, .231, .26, 0, 0, 0, 7);
    m.box(0xeec07c, 0, 1.41, -.316, .045, 1.51, .017, 0, 0, 0, 9);
    colliders?.push({ type: 'obb', cx: altarSite[0] + x, cz: altarSite[1] + z,
      hx: .52, hz: .37, yaw: theta, minY: top, maxY: top + 2.8 });
  }
  install(base, m, material);
  return top;
}

function shelter(m, base, colliders, plaque, half, tall, roofHeight) {
  const { x, y, z } = base.position;
  const width = half * 2 + 2.49;
  eaves(m, width, width - .21, tall, roofHeight, { colliders, x, y, z });
  for (const side of [-1, 1]) {
    const u = half * side;
    m.frame(0, 0, 0);
    for (const v of [-half, half]) {
      m.part(octagon, 0x8b8b78, u, .161, v, .334, .363, .334, 0, 0, 0, 3);
      m.part(pole, 0x6f4931, u, tall / 2, v, .169, tall, .169);
      m.box(0x493325, u, tall - .262, v, .576, .174, .576);
      m.box(0x8c6a42, u, tall - .105, v, .809, .181, .809);
      for (const h of [.45, tall - .46]) m.part(pole, 0xb98d50, u, h, v, .177, .064, .177, 0, 0, 0, 7);
      silkLight(m, u * .91, tall - .712, v * .903);
      colliders?.push({ type: 'box', min: [x + u - .214, y, z + v - .214], max: [x + u + .214, y + tall, z + v + .214] });
    }
    for (const a of [0, pi / 2]) {
      m.frame(0, 0, 0, a);
      m.box(0x5d3727, 0, tall - .142, u, width - 1.3, .238, .24);
      for (const sign of [-1, 1]) m.strut([half * sign, tall - .989, u],
        [(half - .886) * sign, tall - .184, u], .116, .109, 0x845437);
    }
  }
  m.frame(0, 0, 0);
  const sign = new THREE.Mesh(new THREE.BoxGeometry(2.31, .632, .166), plaque);
  sign.position.set(0, tall - .518, half + .139);
  base.add(sign);
  colliders?.push({ type: 'box',
    min: [x - 1.155, y + tall - .834, z + half], max: [x + 1.155, y + tall - .184, z + half + .23],
  });
}

export function listeningPavilion(parent, ground, colliders, stone, material, plaque) {
  const { base, m, top } = octagonalCourt(parent, ground, colliders, stone,
    'peach-east-listening-pavilion', peakSite, 5.63, 4.62);
  shelter(m, base, colliders, plaque, 3.11, 4.16, 2.68);
  for (const s of [-1, 1]) {
    m.frame(0, 0, 0, s * pi / 4);
    for (const v of [-4.24, 4.24]) {
      m.box(0x93643c, 0, .458, v, 2.64, .111, .518);
      for (const u of [-.992, .992]) m.box(0x5e432d, u, .216, v, .142, .439, .389);
    }
  }
  install(base, m, material);
  return top;
}

export function villaEntrance(parent, y, colliders, material, plaque) {
  const g = site(parent, 'qingyin-entrance', 0, y, 28.8);
  const m = architecturalMesh(null, true);
  eaves(m, 11.92, 5.55, 4.5, 1.949, { colliders, x: villaX, y, z: villaZ + g.position.z });
  colliders?.push({ type: 'box',
    min: [villaX - 1.67, y + 3.41, villaZ + g.position.z - .114],
    max: [villaX + 1.67, y + 4.32, villaZ + g.position.z + .114],
  });
  for (const sign of [-1, 1]) {
    for (const x of [-4.72, -2.24, 2.24, 4.72]) {
      const z = 1.5 * sign;
      m.part(octagon, 0x938c7d, x, .155, z, .326, .289, .326, 0, 0, 0, 3);
      m.part(pole, 0x6a623a, x, 2.34, z, .158, 4.21, .158);
      for (let i = 0; i < 8; i++) {
        m.part(pole, i ? 0x534225 : 0xbc8e48, x, .322 + i * .502, z, .167, .027, .167, 0, 0, 0, i ? 0 : 7);
      }
      m.box(0x4e3125, x, 4.071, z, .48, .204, .51);
      m.box(0x9e7148, x, 4.201, z, .826, .146, .604);
      for (const s of [-1, 1]) m.strut([x, 3.47, z], [x + s * .69, 4.116, z], .126, .124, 0x745136);
    }
    m.box(0x5e3a24, 0, 4.254, sign * 1.5, 11.2, .225, .24);
    m.box(0xa37b46, 0, 4.098, sign * 1.5, 10.84, .095, .241);
    m.box(0x815433, sign * 3.48, 1.64, 0, 3.36, 3.28, .319);
    m.box(0xcaba94, sign * 3.48, .911, 0, 3.07, 1.563, .367, 0, 0, 0, 4);
    m.panel(0xd9b276, sign * 3.48, 2.404, 0, 2.545, 1.05, .368, 17);
    m.box(0x5f3923, sign * 3.48, 1.722, 0, 3.23, .124, .446);
    m.box(0x513321, sign * 1.895, 2.072, 0, .191, 4.128, .32);
    for (const z of [-1.49, 1.49]) silkLight(m, sign * 3.431, 3.502, z);
  }
  // One plaque on the central lintel reads from both sides of the gate.
  m.box(0x4d3324, 0, 4.208, 0, 10.16, .248, .227);
  const label = new THREE.Mesh(new THREE.BoxGeometry(3.32, .699, .147), plaque);
  label.position.set(0, 3.766, 0);
  g.add(label);
  install(g, m, material);
}

export function moonDoor(parent, ground, colliders, stone, material, plaque) {
  const z = 3.6, rise = 1.876, r = 2.32, width = 3.39;
  const top = ground(0, z) + .118;
  const door = site(parent, 'qingyin-moon-door', 0, top, z);
  const bottom = Math.asin(-rise / r);
  const wall = new THREE.Shape();
  wall.moveTo(-width, 0);
  wall.lineTo(-width, 5.11);
  wall.lineTo(width, 5.11);
  wall.lineTo(width, 0);
  wall.absarc(0, rise, r, bottom, pi - bottom, false);
  wall.closePath();
  const g = new THREE.ExtrudeGeometry(wall, { depth: .422, bevelEnabled: false, curveSegments: 32 });
  g.translate(0, 0, -.211);
  const m = architecturalMesh(null, true);
  m.surface(g, 0xd7cfb5, false, 1, 4);
  g.dispose();
  const joints = 46, segment = (pi - bottom * 2) / joints;
  for (let i = 0; i < joints; i++) {
    const a = bottom + (i + .5) * segment;
    const x = r * Math.cos(a), y = rise + r * Math.sin(a);
    m.box(i % 3 ? 0x74796e : 0x676c64, x, y, 0, .217, segment * (r - .07), .524, 0, 0, a, 3);
  }
  eaves(m, width * 2 + .42, 1.07, 5.08, .692, { colliders, x: villaX, y: top, z: villaZ + z });
  for (const side of [-1, 1]) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.481, .579, .121), plaque);
    sign.position.set(0, 4.684, side * .273);
    door.add(sign);
    m.box(0x5a402a, side * 3.23, 2.5, 0, .15, 5, .516);
    m.box(0x847b69, side * 2.751, .289, 0, 1.214, .596, .524, 0, 0, 0, 3);
    silkLight(m, side * 2.862, 3.764, .433);
    colliders?.push({ type: 'box',
      min: [villaX + side * 2.364 - 1.025, top - .32, villaZ + z - .247],
      max: [villaX + side * 2.364 + 1.025, top + 5.19, villaZ + z + .247],
    });
  }
  colliders?.push({ type: 'box',
    min: [villaX - 1.52, top + 3.733, villaZ + z - .48],
    max: [villaX + 1.52, top + 5.811, villaZ + z + .48],
  });
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width * 2, .528, .658), stone);
  sill.position.y = -.264;
  door.add(sill);
  registerWalkablePlatform(door, { width: width * 2, depth: .658, topY: 0, baseY: -.528, exact: true });
  install(door, m, material);
}

// Place the wayfinding board to the right of the arriving pedestrian.
// The lantern projects out over the sign, clear of the pier handrail.
function ferryGuide(pier, m, colliders, guide) {
  const dx = 2.68, dz = 3.62;
  const { x, y, z } = pier.position;
  for (const h of [-1, 1]) {
    const u = dx + h * 1.05;
    m.box(0x62432b, u, 1.024, dz, .124, 2.048, .139);
    m.box(0x85603b, u, .115, dz, .221, .23, .218);
    m.box(0xb58c4a, u, .24, dz, .168, .048, .177, 0, 0, 0, 7);
    m.box(0x85633b, u, 1.964, dz, .27, .11, .36);
    m.strut([u, .644, dz], [u - h * .413, 1.071, dz], .073, .079, 0x62432b);
    m.box(0x3e4942, dx, 2.082, dz + h * .166, 2.66, .089, .38, h * .29, 0, 0, 2);
  }
  m.box(0x353e37, dx, 2.176, dz, 2.736, .095, .113, 0, 0, 0, 2);
  for (const h of [1.071, 1.807]) m.box(0x785434, dx, h, dz, 2.357, .094, .157);
  m.box(0x593923, dx, 2.038, dz + .217, .095, .081, .62);
  m.box(0xffe1a5, dx, 1.957, dz + .492, .221, .127, .144, 0, 0, 0, 9);
  m.box(0x534236, dx, 1.881, dz + .492, .24, .035, .166);
  const face = new THREE.Mesh(new THREE.BoxGeometry(2.055, .665, .107), guide);
  face.name = 'peach-ferry-guide';
  face.position.set(dx, 1.441, dz);
  pier.add(face);
  colliders?.push({ type: 'box', min: [x + dx - 1.13, y, z + dz - .128],
    max: [x + dx + 1.13, y + 2.22, z + dz + .128] });
}

export function peachFerry(parent, ground, colliders, material, plaque, guide) {
  const [x, z] = dockSite, north = -4.78, end = 31.82, top = ground(x, z + north) + .066;
  ground.addPavedZone?.(x - 4.38, x + 4.38, z + north - .12, z + 5.1);
  ground.addPavedZone?.(x - 2.48, x + 2.48, z + 4.56, z + end);
  const pier = site(parent, 'peach-ferry-pier', x, top, z), m = architecturalMesh(null, true);
  shelter(m, pier, colliders, plaque, 2.86, 4.25, 2.11);
  ferryGuide(pier, m, colliders, guide);
  const boards = 148, dz = (end - north) / boards;
  m.box(0x442d1f, 0, -.155, (north + end) / 2, 4.3, .168, end - north);
  for (let i = 0; i < boards; i++) {
    const pz = north + (i + .5) * dz;
    m.box([0x99805b, 0x846445, 0x967150][i % 3], 0, -.049, pz, i < 38 ? 8.3 : 4.55, .098, dz - .006,
      0, 0, 0, PLANK);
  }
  for (const s of [-1, 1]) {
    m.box(0x5b402f, s * 2.042, -.235, (end + north) / 2, .197, .294, end - north);
    for (let i = 0; i <= 12; i++) {
      const pz = 4.36 + 2.25 * i, foot = Math.max(-3.1, ground(x + s * 2.153, z + pz) - top - .33);
      m.part(pole, 0x60412c, s * 2.153, (foot + .919) / 2, pz, .109, .919 - foot, .109);
      m.part(pole, 0x674e39, s * 2.153, .842, pz, .124, .098, .124);
      if (i === 12 || i === 10) continue;
      for (const h of [.793, .343]) m.box(0x886945, s * 2.153, h, pz + 1.125, .079, .09, 2.25);
    }
    const u = x + s * 2.153;
    for (const [start, finish] of [[4.36, 26.86], [29.11, 31.36]]) {
      const guard = trestleBrace([u, top + .814, z + start], [u, top + .814, z + finish], .071);
      guard.minY -= .74;
      guard.deck.depth += .74;
      colliders?.push(guard);
    }
  }
  for (const [a, b, w] of [[north, north + 38 * dz, 8.3], [north + 38 * dz, end, 4.55]]) {
    registerWalkablePlatform(pier, { z: (a + b) / 2, width: w, depth: b - a, topY: 0, baseY: -.254, exact: true });
    colliders?.push({ type: 'box', isBridgeDeck: true,
      min: [x - w / 2, top - .232, z + a], max: [x + w / 2, top, z + b],
    });
  }
  install(pier, m, material);
  return top;
}
