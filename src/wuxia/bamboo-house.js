import * as THREE from 'three/webgpu';
import { registerWalkablePlatform, registerWalkableRamp } from '../walkable-surfaces.js';
import { architecturalMesh, PLANK } from '../world/architectural-mesh.js';
import { getCurvedXieshanRoofGeometries } from '../world/xieshan-roof.js';
import { trestleBrace } from '../world/trail-deck.js';
import { structureMaterial } from '../tsl/structure-node.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS } from '../tsl/terrain-foliage-node.js';
import { villaX, villaZ } from './peach-terrace.js';

const dark = 0x493429, cedar = 0x815537, pine = 0x9d784a, cane = 0x747044;
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const lantern = new THREE.SphereGeometry(1, 12, 8);
const sides = [-1, 1];

export function gardenTimber() {
  return structureMaterial(SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor, true, false, false, { planks: true });
}

// Beams, slatted windows, eave brackets and tiles use a single surface
// atlas and one indexed mesh per house. Model coordinates are metres.
function post(m, x, z, bottom, top, radius, color) {
  m.part(rod, color, x, (bottom + top) / 2, z, radius, top - bottom, radius);
  const n = Math.ceil((top - bottom) / .52);
  for (let i = 1; i < n; i++) {
    m.part(rod, 0x554933, x, bottom + i * (top - bottom) / n, z, radius * 1.08, .025, radius * 1.08);
  }
}

function balustrade(m, from, to, y) {
  const [ax, az] = from, [bx, bz] = to;
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .34);
  for (const h of [.19, .69, .86]) {
    m.strut([ax, y + h, az], [bx, y + h, bz], .07, .07, h === .86 ? pine : cedar);
  }
  for (let i = 0; i <= n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
    const end = !i || i === n || i % 5 === 0;
    const r = end ? .112 : .039;
    m.box(end ? cedar : cane, x, y + .46, z, r, end ? 1.02 : .57, r);
    if (end) m.box(pine, x, y + .958, z, .134, .052, .134);
  }
}

// A pitched roof overhangs its nominal footprint. Use the actual tiles and
// ridge ornaments for the canopy volume, including at rotated corners.
export function eaves(m, w, d, y, h, site, tile = 0x445952) {
  // Rotate the roof so the ridge follows the longer side of the hall.
  const { tileGeom, trimGeom } = getCurvedXieshanRoofGeometries(d, w, h);
  if (site.colliders) {
    const box = new THREE.Box3();
    for (const geometry of [tileGeom, trimGeom]) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      box.union(geometry.boundingBox);
    }
    site.colliders.push({
      type: 'obb', cx: site.x, cz: site.z, yaw: site.yaw ?? 0,
      hx: Math.max(-box.min.z, box.max.z), hz: Math.max(-box.min.x, box.max.x),
      minY: site.y + y + Math.min(-.19, box.min.y), maxY: site.y + y + box.max.y,
    });
  }
  m.frame(0, y, 0, Math.PI / 2);
  m.surface(tileGeom, tile, true);
  m.surface(trimGeom, 0x604834);
  m.frame(0, 0, 0);
  const n = Math.round(w / .264);
  for (const s of sides) {
    const edge = s * (d * .5 + .14);
    m.box(dark, 0, y - .068, edge * .75, w * .978, .19, .17);
    m.box(pine, 0, y - .165, edge * .75, w * .98, .037, .183);
    for (let i = 0; i <= n; i++) {
      const f = 2 * i / n - 1, x = f * w * .5;
      const lift = h * .199 * Math.abs(f) ** 2.65;
      m.strut([x, y - .082, edge * .72], [x, y + lift - .041, edge], .091, .091, i % 2 ? cedar : 0x684327);
    }
  }
}

export function silkLight(m, x, y, z) {
  m.part(rod, dark, x, y + .414, z, .013, .492, .013);
  m.part(lantern, 0xffc67a, x, y, z, .168, .235, .168, 0, 0, 0, 9);
  for (const s of sides) {
    m.part(rod, dark, x, y + s * .211, z, .105, .063, .105);
    m.part(rod, 0xc59658, x, y + s * .185, z, .115, .017, .115, 0, 0, 0, 7);
    m.part(rod, 0x875429, x, y + s * .091, z, .161, .009, .161);
  }
  m.part(rod, 0xb34328, x, y - .335, z, .024, .23, .024);
}

function walls(m, w, d, y, h, upper, plaster) {
  m.box(plaster, 0, y + h / 2, 0, w, h, d, 0, 0, 0, 4);
  const bays = w > 12 ? 5 : 3;
  const dx = w / bays;
  for (const s of sides) {
    m.frame(0, y, s * d * .5, s < 0 ? Math.PI : 0);
    for (const height of [.105, .72, h - .5, h - .1]) {
      m.box(height > 1 ? dark : cedar, 0, height, 0, w + .17, .133, .16);
    }
    for (let i = 0; i <= bays; i++) {
      const px = -w / 2 + i * dx;
      m.box(dark, px, h * .5, 0, .164, h, .182);
      if (i === bays) break;
      const x = px + dx * .5, door = i === (bays - 1) / 2 && s === 1;
      const bw = door ? 2.27 : dx * .74, bottom = door ? .04 : .86, top = h - .73;
      m.box(cedar, x, (bottom + top) / 2, .044, bw + .205, top - bottom + .204, .122);
      const leaves = door ? 4 : 2;
      for (let j = 0; j < leaves; j++) {
        const u = x - bw / 2 + (j + .5) * bw / leaves, q = door ? .73 : bottom;
        m.panel(0xe7c792, u, (q + top) / 2, .115, bw / leaves - .05, top - q, .046, door ? 4 : 7);
        m.box(dark, u, top - .27, .147, bw / leaves, .041, .054);
        if (door) {
          m.box(dark, u, .399, .114, bw / leaves - .016, .707, .072);
          m.box(cedar, u, .399, .154, bw / leaves - .109, .53, .025);
        }
      }
      m.box(pine, x, bottom - .083, .129, bw + .326, .086, .199);
      if (door || upper) continue;
      // A pair of hinged bamboo blinds propped up over the side windows.
      for (let j = 0; j < 11; j++) {
        m.box(j % 2 ? pine : 0x917042, x, top + .14 - j * .038, .13 + j * .061,
          bw + .23, .045, .073, .56);
      }
      for (const a of sides) {
        const xx = x + a * (bw / 2 - .09);
        m.strut([xx, top - 1.02, .11], [xx, top - .239, .724], .036, .034, cedar);
      }
    }
    m.frame(w * s / 2, y, 0, s * Math.PI / 2);
    m.box(cedar, 0, h * .49, 0, .14, h, .139);
    for (const u of [.12, .72, h - .13]) m.box(cedar, 0, u, 0, d, .139, .133);
    for (const t of sides) {
      m.box(cedar, d * .25 * t, h * .54, .03, 1.62, 1.29, .072);
      m.panel(0xe2c394, d * .25 * t, h * .54, .079, 1.47, 1.15, .04, 10);
    }
    m.frame(0, 0, 0);
    const posts = Math.ceil((w + 2.76) / 3.12);
    for (let j = 0; j <= posts; j++) {
      const x = (w + 2.76) * (j / posts - .5), z = (d / 2 + 1.37) * s;
      if (Math.abs(x) < 1.28 && s > 0) continue;
      post(m, x, z, y, y + h + .063, .102, cane);
      m.part(rod, dark, x, y + .127, z, .139, .228, .139);
      m.box(dark, x, y + h - .224, z, .349, .131, .329);
      m.box(cedar, x, y + h - .106, z, .764, .112, .451);
      for (const t of sides) m.strut([x, y + h - .695, z], [x + t * .629, y + h - .199, z], .086, .077, cedar);
    }
    if (s === 1) {
      for (const t of sides) silkLight(m, t * 1.696, y + h - .641, d / 2 + 1.23);
    }
    m.box(cedar, 0, y + h - .073, s * (d / 2 + 1.37), w + 3.38, .209, .21);
  }
}

function flightOfSteps(m, hall, halfD, toSite, ground, rail, width) {
  const y = hall.position.y;
  const level = run => ground(...toSite(0, halfD + run)) + .041 - y;
  // Find the toe on the actual slope. A single sample under the door
  // would put the lower steps inside the lawn on the uphill return.
  let run = 2.8;
  for (let i = 0; i < 6; i++) run = THREE.MathUtils.lerp(run, THREE.MathUtils.clamp(-level(run) * 1.79, 1.75, 4.8), .68);
  const drop = -level(run), steps = Math.max(4, Math.ceil(drop / .169));
  const depth = run / steps, rise = drop / steps;
  const height = i => -rise * (i + .5);
  const lo = halfD, hi = halfD + run;
  registerWalkableRamp(hall, {
    width, zStart: lo, zEnd: hi, yStart: 0, yEnd: -drop, suspended: true, stepPad: 0,
    treadHeight: (x, z) => {
      if (Math.abs(x) > width * .5 || z < lo || z > hi + .007) return null;
      return height(THREE.MathUtils.clamp(Math.floor((z - lo - .007) / depth), 0, steps - 1));
    },
  });
  for (let i = 0; i < steps; i++) {
    const top = height(i), z = lo + depth * (i + .5);
    m.box(i % 2 ? pine : 0xa68050, 0, top - .049, z, width, .098, depth + .014, 0, 0, 0, PLANK);
    m.box(cedar, 0, top - rise / 2 - .047, z + depth / 2 - .06, width - .072, rise + .068, .068);
    for (const s of sides) {
      m.part(rod, dark, s * (width / 2 - .155), top, z, .016, .009, .016);
    }
  }
  for (const s of sides) {
    const x = s * width / 2;
    m.strut([x * .87, -.118, lo], [x * .87, -drop - .148, hi], .17, .22, cedar);
    for (const f of [.01, .5, .98]) {
      const z = lo + run * f, foot = ground(...toSite(x, z)) - y;
      if (f >= .5) m.box(0x8c8c7d, x, foot - .08, z, .307, .386, .321, 0, 0, 0, 3);
      post(m, x, z, f < .5 ? -.18 : foot, .911 - f * drop, .068, cane);
    }
    for (const h of [.398, .851]) m.strut([x, h, lo], [x, h - drop, hi], .079, .083, pine);
    rail(x, lo, x, hi, 0, -drop);
  }
  return toSite(0, hi);
}

// The origin is the finished veranda surface. All supports, including
// the piers hidden behind the house, reach the actual ground at their foot.
export function bambooHouse(villa, ground, colliders, material, { x, z, yaw = 0, w, d, plaque, name }) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toSite = (i, j) => [x + i * c + j * s, z - i * s + j * c];
  const hw = w * .5 + 1.59, hd = d * .5 + 1.59;
  const nx = Math.ceil(hw * 2 / 3.16), nz = Math.ceil(hd * 2 / 3.16);
  let bottom = Infinity, top = -Infinity;
  const grid = [];
  for (let i = 0; i <= nx; i++) {
    const row = [];
    for (let j = 0; j <= nz; j++) {
      const px = (hw - .14) * (2 * i / nx - 1), pz = (hd - .14) * (2 * j / nz - 1);
      const y = ground(...toSite(px, pz));
      bottom = Math.min(bottom, y); top = Math.max(top, y);
      row.push([px, y, pz]);
    }
    grid.push(row);
  }
  const floor = top + (plaque ? 1.34 : .959);
  const hall = new THREE.Group(), m = architecturalMesh(null, true);
  hall.position.set(x, floor, z);
  hall.rotation.y = yaw;
  hall.name = name;
  villa.add(hall);
  for (const row of grid) {
    m.box(dark, row[0][0], -.221, 0, .183, .211, 2 * hd);
    for (const [px, gy, pz] of row) {
      const base = gy - floor;
      m.box(0x888679, px, base - .085, pz, .478, .616, .478, 0, 0, 0, 3);
      m.box(0xb0aa90, px, base + .201, pz, .408, .121, .408, 0, 0, 0, 3);
      post(m, px, pz, base + .229, -.169, .132, cedar);
      for (const dir of sides) {
        if (dir * px < hw - .721) {
          m.strut([px, Math.max(base, -.812), pz], [px + dir * .704, -.201, pz], .094, .111, cane);
        }
      }
    }
  }
  for (const [, , pz] of grid[0]) m.box(cedar, 0, -.195, pz, 2 * hw, .244, .237);
  m.box(dark, 0, -.129, 0, hw * 2, .186, hd * 2);
  const count = Math.ceil(2 * hd / .233);
  for (let j = 0; j < count; j++) {
    m.box([0x9d784a, 0x937047, 0x8e693e][j % 3], 0, -.05, hd * ((2 * j + 1) / count - 1),
      2 * hw, .1, 2 * hd / count - .005, 0, 0, 0, PLANK);
  }
  registerWalkablePlatform(hall, {
    width: hw * 2, depth: hd * 2, topY: 0, exact: true, baseY: bottom - floor - .3,
  });
  const center = { type: 'obb', cx: villaX + x, cz: villaZ + z, yaw };
  const framePoint = (u, v, height) => {
    const [i, j] = toSite(u, v);
    return [villaX + i, floor + height, villaZ + j];
  };
  function rail(u0, v0, u1, v1, y0 = 0, y1 = 0) {
    const b = trestleBrace(framePoint(u0, v0, y0 + .845), framePoint(u1, v1, y1 + .845), .056);
    b.minY -= .804;
    b.deck.depth += .804;
    colliders?.push(b);
  }
  const stairWidth = plaque ? 3.23 : 2.45;
  const entry = flightOfSteps(m, hall, hd, toSite, ground, rail, stairWidth);
  function guard(ax, az, bx, bz) {
    balustrade(m, [ax, az], [bx, bz], 0);
    rail(ax, az, bx, bz);
  }
  guard(-hw, -hd, hw, -hd);
  for (const side of sides) {
    guard(side * hw, hd, side * stairWidth / 2, hd);
    guard(side * hw, -hd, side * hw, hd);
  }

  const plaster = x > 0 ? 0xc7b794 : 0xddd0ad;
  const h = 3.28;
  walls(m, w, d, 0, h, false, plaster);
  const site = { colliders, x: center.cx, y: floor, z: center.cz, yaw };
  eaves(m, w + 4.07, d + 4.05, h + .046, plaque ? 1.33 : 1.94, site, plaque ? 0x465451 : 0x536258);
  let crown = h;
  if (plaque) {
    const w2 = w - 3.42, d2 = d - 2.44, y = h + 1.04, h2 = 2.96;
    m.box(cedar, 0, y - .108, 0, w2 + 3.17, .224, d2 + 3.17);
    walls(m, w2, d2, y, h2, true, plaster);
    for (const side of sides) {
      const p = w2 / 2 + 1.51, q = d2 / 2 + 1.51;
      balustrade(m, [-p, side * q], [p, side * q], y);
      balustrade(m, [side * p, -q], [side * p, q], y);
    }
    eaves(m, w2 + 4.35, d2 + 4.24, y + h2, 2.43, site);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(2.81, .673, .107), plaque);
    sign.position.set(0, y + h2 - .49, d2 * .5 + 1.529);
    hall.add(sign);
    crown = y + h2;
  }
  const finished = new THREE.Mesh(m.finish(), material);
  finished.castShadow = finished.receiveShadow = true;
  finished.name = name + '-joinery';
  hall.add(finished);
  colliders?.push(
    { ...center, hx: hw, hz: hd, minY: floor - .227, maxY: floor, isBridgeDeck: true },
    { ...center, hx: w * .5 + .13, hz: d * .5 + .13, minY: bottom - .42, maxY: floor + crown },
  );
  return entry;
}
