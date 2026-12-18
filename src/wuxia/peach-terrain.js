import * as THREE from 'three/webgpu';
import { coastGeometry, coastHeight, mesh } from '../world/world-terrain-merge.js';
import { applySongMountainTSL } from '../tsl/terrain-foliage-node.js';
import { bakeRidgeLight } from '../world/rock-relief.js';
import { peachGroundcover } from './peach-groundcover.js';
import { tidalRocks } from './peach-garden.js';
import { villaX, villaZ, pond } from './peach-terrace.js';
import { altarSite, peakSite, dockSite, stretch, rings } from './peach-layout.js';

const { sin, cos, hypot, abs } = Math;
const { lerp, smoothstep } = THREE.MathUtils;
const cx = villaX, cz = 180, rx = 360, rz = 270, sx = rx * 1.22, sz = rz * 1.22;
const courtHeight = 26.27;
const west = altarSite[0] - cx, east = peakSite[0] - cx;

// The two outer headlands and the two lower coves have different wave
// exposures. Keep the northeast exit above the beach at low elevations.
function coastRadius(a) {
  return 1 + .066 * sin(3 * a + 1) + .043 * cos(7 * a) + .027 * sin(13 * a - 1)
    + .013 * cos(21 * a) + .01 * sin(29 * a + .7);
}

function rise(x, z, width, depth) {
  return Math.exp(-((x / width) ** 2 + (z / depth) ** 2));
}

// The high northern divide carries two long spurs to the sea. The saddle
// between them frames the roofs from the ferry without hiding the gate.
function relief(x, z, rim) {
  const ridge = 37 * rise(x + 49, z + 151, 74, 52)
    + 29 * rise(x - 88, z + 119, 74, 47)
    + 16 * rise(x + 215, z + 66, 61, 78)
    + 23 * rise(x - 207, z + 21, 73, 75)
    + 11 * rise(x + 122, z - 131, 56, 64)
    + 9 * rise(x - 125, z - 107, 58, 69);
  const gully = 5.8 * rise(x - 32 - 14 * sin(z * .045), z - 98, 22, 97);
  const rock = sin(x * .081 + z * .045 + .63 * sin(z * .16)) * 1.24
    + cos(z * .102 - x * .042) * .91 + .42 * sin(x * .216 + z * .12);
  let h = 1.75 + (1 - smoothstep(rim, .35, .965)) * (8 + rock - gully)
    + ridge * (1 - smoothstep(rim, .56, .918))
    + 15 * rise(x, z, 122, 140);
  // Keep low saddles on the paths but some relief between the orchards.
  const ar = Math.max(abs(x) / stretch, abs(z), (abs(x) / stretch + abs(z)) * Math.SQRT1_2);
  h += 1.71 * (1 - smoothstep(Math.min(abs(ar - rings[0]), abs(ar - rings[1]), abs(ar - rings[2])), 1, 13));

  // Give the sea side of the outer lane a broken skyline. The divide
  // starts beyond the walking circuit; both exits lie between the crags.
  const back = z + 4.6 * sin(x * .145 + z * .084) + 7 * sin(x * .075);
  const crags = 59 * rise(x + 58, back + 205, 32, 28)
    + 41 * rise(x + 114, back + 184, 28, 37)
    + 38 * rise(x + 25, back + 207, 26, 26)
    + 48 * rise(x - 34, back + 203, 33, 24)
    + 37 * rise(x - 275, z - 14, 36, 38)
    + 32 * rise(x + 263, z - 112, 41, 37);
  const toe = 181 + (1 + sin(x * .111 + z * .173)) * 4.54;
  const cliff = crags * smoothstep(ar, toe, toe + 24 + 9 * cos(x * .154)) * (1 - smoothstep(rim, .891, 1.002));
  // Broad, slightly tilted shelves catch light between the mineral seams.
  // Break the crest into shoulders without carrying any ledge onto the trail.
  const seam = (cliff + x * .226 - z * .31) * .539;
  const broken = smoothstep(cliff, .4, 12) * (1.48 * sin(seam)
    + .51 * sin(2 * seam) + .83 * sin(x * .57 + back * .338));
  h += cliff * (1 + .062 * rock + .044 * sin(x * .297 - z * .115)) + broken;

  // The central yard, the upper gallery, and the water garden are three
  // connected benches. Blend their backs into the hillside, with no skirt.
  const court = Math.max(abs(x) - 28, -z - 29, z - 36);
  const grade = courtHeight - 1.58 * (1 - smoothstep(z, -3.8, 10.45))
    + 1.38 * smoothstep(z, 22.43, 29) - 1.01 * smoothstep(z, 30.75, 36);
  h = lerp(grade, h, smoothstep(court, 0, 25));
  h = lerp(15.27, h, smoothstep(hypot(x - west, z), 19.6, 45));
  h = lerp(22.86, h, smoothstep(hypot(x - east, z), 12.43, 57));
  h = lerp(h, -.32, smoothstep(rim, .835, 1.024));
  // A cut into the south beach meets the pier on dry land. The sea lies
  // under the outer piles, so no moored boat can sit on grass at low tide.
  const along = z + villaZ - dockSite[1];
  const beach = 1 - smoothstep(abs(x), 14, 47);
  const slope = 1.51 - 1.83 * smoothstep(along, -1, 16);
  return lerp(h, slope, beach * smoothstep(along, -32, -6));
}

// Place grid lines on each side of the stone coping. The same vertices are
// used for rendering, height queries, and the submerged slopes at the corners.
function axis(center, radius, at, half, extra, cragMin, cragMax) {
  const cuts = [at - half, at - half + pond.bevel, at, at + half - pond.bevel, at + half, ...extra];
  const steps = Math.ceil(2 * radius / 4.1);
  for (let i = 0; i <= steps; i++) {
    const value = center + (2 * i / steps - 1) * radius;
    if (!cuts.some(n => abs(n - value) < 1.84)) cuts.push(value);
  }
  cuts.sort((a, b) => a - b);
  // Only the north headland needs fine sampling. Keep the coarser grid
  // through the interior and preserve every surveyed terrace boundary.
  const axis = [];
  for (let i = 0; i < cuts.length; i++) {
    const p = cuts[i], q = cuts[i + 1];
    axis.push(p);
    if (p < cragMin || p > cragMax || q - p < 3.8 || !Number.isFinite(q)) continue;
    axis.push((p * 2 + q) / 3, (p + q * 2) / 3);
  }
  return axis;
}

function cell(axis, x) {
  let i = 0, j = axis.length - 1;
  while (j - i > 1) {
    const m = (i + j) >> 1;
    if (x < axis[m]) j = m;
    else i = m;
  }
  return i;
}

export function buildPeachTerrain(parent, mats, colliders) {
  const xs = axis(cx, sx, villaX, pond.halfWidth, [], villaX - 137, villaX + 59);
  const zs = axis(cz, sz, villaZ + pond.z, pond.halfDepth,
    [-3.8, 3.6, 10.45, 22.43, 29, 30.75, 36].map(z => z + villaZ), villaZ - 250, villaZ - 178);
  const n = xs.length, positions = [], colors = [], faces = [], heights = [];
  const color = new THREE.Color(), fern = new THREE.Color(0x507b62), straw = new THREE.Color(0x929356);
  const rock = new THREE.Color(0x568d87), summit = new THREE.Color(0x396b91), sand = new THREE.Color(0xc9bb92);
  let highest = 0;
  for (let j = 0; j < zs.length; j++) for (let i = 0; i < n; i++) {
    const x = xs[i] - villaX, z = zs[j] - villaZ;
    const u = x / rx, v = (zs[j] - cz) / rz, a = Math.atan2(v, u);
    const rim = hypot(u, v) / coastRadius(a);
    const bed = abs(x) <= pond.halfWidth - pond.bevel + 1e-6
      && abs(z - pond.z) <= pond.halfDepth - pond.bevel + 1e-6;
    const h = relief(x, z, rim) - (bed ? pond.depth : 0);
    highest = Math.max(h, highest);
    positions.push(xs[i], h, zs[j]);
    heights.push(h);
    const patch = .34 + .156 * sin(x * .084 + z * .064) + .089 * cos(z * .25 + x * .106);
    color.copy(fern).lerp(straw, patch).lerp(rock, smoothstep(h, 29, 48))
      .lerp(summit, smoothstep(h + patch * 11, 42, 68))
      .lerp(sand, smoothstep(rim, .79, .982) * (1 - smoothstep(h, 1.5, 7)));
    if (bed) color.setRGB(.043, .064, .049);
    colors.push(color.r, color.g, color.b);
    if (i && j) {
      const index = j * n + i, a = index - n - 1;
      faces.push(a, index - 1, a + 1, index - 1, index, a + 1);
    }
  }
  const geometry = coastGeometry(positions, colors, faces);
  const light = bakeRidgeLight(geometry.attributes.position, n - 1, sx, sz, zs.length - 1);
  geometry.setAttribute('ridgeLight', new THREE.BufferAttribute(light, 1));
  const cover = peachGroundcover();
  const material = mats.mountain ? applySongMountainTSL(null, { orchard: cover }) : mats.earth;
  const ground = mesh(parent, geometry, material);
  ground.name = 'continuous-island-coast';
  const contains = (x, z) => abs(x - cx) <= sx && abs(z - cz) <= sz;
  function heightAt(x, z) {
    if (!contains(x, z)) return coastHeight(-.32);
    const i = cell(xs, x), j = cell(zs, z);
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]), v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    const a = j * n + i, d = a + n + 1;
    return coastHeight(u + v <= 1
      ? heights[a] * (1 - u - v) + heights[a + 1] * u + heights[d - 1] * v
      : heights[d] * (u + v - 1) + heights[a + 1] * (1 - v) + heights[d - 1] * (1 - u));
  }
  function shorelineRadius(angle) {
    const dx = rx * cos(angle), dz = rz * sin(angle);
    let dry = .65, wet = 1.2;
    for (let i = 0; i < 13; i++) {
      const r = (dry + wet) / 2;
      if (heightAt(cx + r * dx, cz + r * dz) > .075) dry = r;
      else wet = r;
    }
    return wet;
  }
  const min = [cx - sx, -16, cz - sz], max = [cx + sx, highest + .1, cz + sz];
  colliders.push({ type: 'heightfield', min, max, heightAt });
  const coast = { mesh: ground, cover, x: cx, z: cz, rx, rz, min, max, heightAt, shorelineRadius, contains };
  tidalRocks(parent, coast, colliders);
  return coast;
}
