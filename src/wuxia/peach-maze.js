import * as THREE from 'three/webgpu';
import { riverbankPool } from '../world/riverbank-pool.js';
import { architecturalMesh } from '../world/architectural-mesh.js';
import { trestleBrace } from '../world/trail-deck.js';
import { altarSite, peakSite, dockSite, peachPlan, trigrams } from './peach-layout.js';
import { TAU, hash2 } from './wuxia-shared-kit.js';
import { villaX, villaZ } from './peach-terrace.js';

const { hypot, sin, cos } = Math;
const length = (x, z, site) => hypot(x - site[0], z - site[1]);
const clear = (x, z) => length(x, z, altarSite) < 16.8 || length(x, z, peakSite) < 9.5;

// Retain the curves, rather than checking only their sparsely placed control
// points when planting the forest. A short walkable edge cannot hide a trunk.
function gardenPaths(plan, cover, ground, plants) {
  const cells = new Map();
  const key = (x, z) => Math.floor((x - villaX) / 8) * 256 + Math.floor((z - villaZ) / 8);
  const inside = (x, z, extra = 0) => {
    const nearby = cells.get(key(x, z));
    return nearby?.some(([ax, az, r]) => (x - ax) ** 2 + (z - az) ** 2 < (r + extra) ** 2) ?? false;
  };
  let seed = 7212;
  for (const walk of plan.paths) {
    const curve = new THREE.CatmullRomCurve3(walk.points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const samples = [], trace = [], step = Math.ceil(curve.getLength() / 1.68);
    for (let i = 0; i <= step; i++) {
      let { x, z } = curve.getPointAt(i / step);
      // The last approach is perpendicular to the octagon. Keeping the
      // forest bend here would lead the walker into a stair cheek wall.
      for (const [site, foot] of [[altarSite, 17.2], [peakSite, 9.9]]) {
        const d = length(x, z, site);
        if (d > foot + 13) continue;
        const side = THREE.MathUtils.smoothstep(d, foot, foot + 13);
        if (Math.abs(x - site[0]) < Math.abs(z - site[1])) x = site[0] + (x - site[0]) * side;
        else z = site[1] + (z - site[1]) * side;
      }
      const vertex = [x, ground(x, z), z];
      trace.push(vertex);
      if (clear(x, z)) continue;
      samples.push(vertex);
      const pad = walk.width / 2 + 1.88;
      const p = [x, z, pad];
      const cell = key(x, z);
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        const k = cell + u * 256 + v;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(p);
      }
      ground.addPavedZone?.(x - pad, x + pad, z - pad, z + pad);
      if (!i || step - i < 2) continue;
      // Small loose patches soften the verge. Keep the tread and each
      // turn open, including when the path doubles back into a blind end.
      const [px, , pz] = trace[i - 1];
      const s = seed++, age = hash2(s, 16);
      if (age < .343) continue;
      const sign = hash2(s, 7) > .5 ? 1 : -1;
      const d = sign * (walk.width * .51 + .23 + hash2(s, 71) * .96) / Math.max(.01, hypot(x - px, z - pz));
      const tx = x + (z - pz) * d, tz = z - (x - px) * d;
      const size = .43 + age * .644;
      plants.place(plants.grass, tx, ground(tx, tz) - .034, tz, TAU * hash2(s, 31),
        size * 1.18, size * .75, hash2(s, 19) > .44 ? 0xb9ca8e : 0xdee4a8);
    }
    cover?.path(samples, walk.width);
    walk.trace = trace;
  }
  return inside;
}

function hedgeRows(plan, group, ground, colliders, inside, plants) {
  const trees = [], stones = [];
  const p = new THREE.Object3D(), color = new THREE.Color();
  let seed = 483;
  for (const [[ax, az], [bx, bz]] of plan.hedges) {
    const dx = bx - ax, dz = bz - az;
    const len = hypot(dx, dz), yaw = Math.atan2(dx, dz), sections = Math.ceil(len / 4.05);
    // Boulders and thickets rise with the ridge. A single box spanning a
    // hillside would block the sky over one end or bury the other end.
    const escarpment = new Uint8Array(sections);
    let prev = [ax, ground(ax, az) + 1.28, az];
    for (let i = 1; i <= sections; i++) {
      const x = ax + dx * i / sections, z = az + dz * i / sections;
      const next = [x, ground(x, z) + 1.28, z];
      const mx = (x + prev[0]) * .5, mz = (z + prev[2]) * .5;
      // Suppress both the decorative thicket and its wall where the
      // natural cliff already marks this part of the outer ring.
      if (Math.abs(next[1] - prev[1]) > len / sections * .86 ||
        Math.hypot(ground(mx + 1, mz) - ground(mx - 1, mz), ground(mx, mz + 1) - ground(mx, mz - 1)) > 1.8) {
        escarpment[i - 1] = 1;
        prev = next;
        continue;
      }
      const wall = trestleBrace(prev, next, .49);
      wall.minY -= 1.32;
      wall.deck.depth += 1.32;
      wall.tag = 'peach-hedge';
      colliders?.push(wall);
      prev = next;
    }
    const steps = Math.ceil(len / 1.43);
    for (let i = 0; i < steps; i++, seed++) {
      const q = (i + .5) / steps, offset = hash2(seed, 3) - .5;
      if (escarpment[Math.floor(q * sections)]) continue;
      const x = ax + q * dx + offset * cos(yaw), z = az + q * dz - offset * sin(yaw);
      const y = ground(x, z), spin = hash2(seed, 4) * 6.28, age = hash2(seed, 73);
      if (i % 3 === 1 && !inside(x, z, .35)) {
        trees.push({ x, z, habit: age > .83 ? 0 : age > .53 ? 1 : 2, hue: age > .66 ? 0 : 1 });
      }
      plants.place(plants.shrubs, x, y - .16, z, spin, 1.18 + age * .6, 1.76 + hash2(seed, 11) * .78,
        color.setRGB(.73 + age * .29, .89 + age * .18, .69 + age * .16));
      p.position.set(ax + q * dx, ground(ax + q * dx, az + q * dz) + .135, az + q * dz);
      p.rotation.set(offset * .4, yaw, .25 * sin(spin));
      p.scale.set(.72, .63 + .51 * hash2(seed, 28), 1.11);
      p.updateMatrix();
      stones.push([p.matrix.clone(), color.setHex(age > .4 ? 0x807c68 : 0x666851).clone()]);
    }
  }
  // Break up the straight seams with slanting bedding and split crowns.
  const outcrop = new THREE.IcosahedronGeometry(1, 1);
  const positions = outcrop.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const r = .97 + .16 * sin(5.8 * x - 3 * z + 5 * y) + .11 * cos(7 * z + y);
    positions.setXYZ(i, x * r + y * .17, y * r + .137 * z, z * r);
  }
  outcrop.computeVertexNormals();
  const ridge = new THREE.InstancedMesh(outcrop, new THREE.MeshStandardMaterial({ roughness: .983 }), stones.length);
  ridge.name = 'peach-formation-ridge';
  ridge.receiveShadow = true;
  stones.forEach(([pose, tint], i) => {
    ridge.setMatrixAt(i, pose);
    ridge.setColorAt(i, tint);
  });
  group.add(ridge);
  return trees;
}

// Low stone lights follow the white blossoms between the tall gate
// markers. All posts share the same mesh and day/night uniform.
const stoneCap = new THREE.CylinderGeometry(.22, 1, 1, 6);
const shaft = new THREE.CylinderGeometry(.89, 1, 1, 6);
function pathLight(m, colliders, x, y, z, yaw) {
  m.frame(x - villaX, y, z - villaZ, yaw);
  m.part(shaft, 0x727764, 0, -.033, 0, .313, .329, .313, 0, 0, 0, 3);
  m.part(shaft, 0x898773, 0, .331, 0, .136, .428, .136, 0, 0, 0, 3);
  m.part(shaft, 0x646c60, 0, .544, 0, .239, .086, .239, 0, 0, 0, 3);
  m.box(0xffe1a1, 0, .711, 0, .267, .292, .267, 0, 0, 0, 9);
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    m.box(0x605f52, s * .137, .711, t * .137, .044, .31, .044, 0, 0, 0, 3);
  }
  m.part(stoneCap, 0x525e50, 0, .944, 0, .334, .197, .334, 0, 0, 0, 3);
  m.part(shaft, 0x787863, 0, 1.069, 0, .067, .074, .067, 0, 0, 0, 3);
  colliders?.push({ type: 'box', min: [x - .213, y - .2, z - .213], max: [x + .213, y + 1.106, z + .213] });
}

function waymarks(group, plan, material, ground, colliders, trees, cover) {
  const m = architecturalMesh(null, true);
  for (const { guided: lit, sector, at: [cx, cz], yaw } of plan.gates) {
    const [ , bits ] = trigrams[sector];
    for (const side of [-1, 1]) {
      const x = cx + side * cos(yaw) * 2.91, z = cz - side * sin(yaw) * 2.91;
      const y = ground(x, z);
      cover?.lamp(x, z, lit ? 5.52 : 3.75);
      m.frame(x - villaX, y, z - villaZ, yaw);
      m.box(0x898476, 0, -.096, 0, 1.057, .606, .902, 0, 0, 0, 3);
      m.box(0x575e50, 0, .856, 0, .715, 1.51, .561, 0, 0, 0, 3);
      m.box(0x9a917d, 0, 1.598, 0, .943, .144, .741, 0, 0, 0, 3);
      m.box(lit ? 0xffce87 : 0xbf672c, 0, 1.875, 0, .444, .42, .401, 0, 0, 0, 9);
      m.box(0x424d48, 0, 2.126, 0, .821, .114, .693);
      m.box(0x766c52, 0, 2.224, 0, .531, .087, .433);
      for (const dir of [-1, 1]) {
        for (const u of [-1, 1]) m.box(0x543723, u * .226, 1.873, .198 * dir, .063, .459, .055);
        for (let j = 0; j < 3; j++) {
          const whole = bits & (1 << j);
          for (const px of whole ? [0] : [-.139, .139]) {
            m.box(0xe6c27f, px, .728 + j * .138, dir * .283, whole ? .453 : .175, .072, .024, 0, 0, 0, 7);
          }
        }
      }
      colliders?.push({ type: 'obb', cx: x, cz: z, yaw, hx: .376, hz: .31, minY: y - .3, maxY: y + 2.24 });
      trees.push({ x: x + side * cos(yaw) * 1.44, z: z - side * sin(yaw) * 1.44, habit: 1, hue: lit ? 2 : 0 });
    }
  }
  for (const { guided, trace } of plan.paths) {
    if (!guided) continue;
    for (let i = 5; i < trace.length - 4; i += 8) {
      const [x, , z] = trace[i], [nx, , nz] = trace[i + 1];
      const side = i % 16 > 8 ? 1 : -1, k = side * 4.36 / hypot(nx - x, nz - z);
      const tx = x + (nz - z) * k, tz = z - (nx - x) * k;
      if (plan.gates.some(g => length(tx, tz, g.at) < 8)) continue;
      const lx = (x + tx) / 2, lz = (z + tz) / 2;
      cover?.lamp(lx, lz, 3.68);
      pathLight(m, colliders, lx, ground(lx, lz), lz, Math.atan2(nx - x, nz - z));
      trees.push({ x: tx, z: tz, habit: 2, hue: 2 });
    }
  }
  const mesh = new THREE.Mesh(m.finish(), material);
  mesh.position.set(villaX, 0, villaZ);
  mesh.name = 'peach-trigram-lamps';
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

// Keep banks of ferns and flowering shrubs underneath the trees. The
// riverbank pool only uploads patches in walking range; the stone boundary
// and the peach crowns are still visible over long distances.
function understory(plants, ground, inside, colliders) {
  const [cx, cz] = dockSite;
  for (const [x, z, scale] of [[cx - 12.6, cz - 4.5, 1.13], [cx + 14, cz - 13, .83]]) {
    const y = ground(x, z);
    plants.place(plants.willow, x, y - .09, z, x * 1.3, scale, scale, 0xe8edbf);
    colliders?.push({ type: 'box', min: [x - .23, y - .2, z - .23], max: [x + .23, y + 2.54, z + .23] });
  }
  return (x, z, i) => {
    if (Math.abs(x - villaX) < 32 && Math.abs(z - villaZ) < 36) return;
    const thick = hash2(i, 724);
    const angle = TAU * hash2(i, 619);
    for (let j = 0; j < 3 + Math.floor(3 * thick); j++) {
      const turn = angle + j * 2.4, r = .68 + .53 * j;
      const u = x + cos(turn) * r, v = z + sin(turn) * r;
      if (inside(u, v, -.8) || clear(u, v)) continue;
      const y = ground(u, v);
      if (y < .72 || Math.abs(ground(u + .82, v) - y) > .57) continue;
      const bloom = !j && thick > .49;
      const size = .53 + .63 * hash2(i, j + 219);
      plants.place(bloom ? plants.shrubs : plants.grass, u, y - .056, v, turn, size * 1.32,
        size * (bloom ? 1.26 : .95), thick > .4 ? 0xc6dbaa : 0xe9e0b9);
    }
  };
}

export function plantMaze(group, dynamic, cover, ground, colliders, material) {
  const plan = peachPlan();
  const plants = riverbankPool(dynamic, 'peach-formation', 'lake');
  const inside = gardenPaths(plan, cover, ground, plants);
  const trees = hedgeRows(plan, dynamic, ground, colliders, inside, plants);
  const beneath = understory(plants, ground, inside, colliders);
  waymarks(group, plan, material, ground, colliders, trees, cover);
  return { plan, inside, trees, beneath, install: plants.install };
}
