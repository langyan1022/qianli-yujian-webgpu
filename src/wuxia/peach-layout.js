import { villaX, villaZ } from './peach-terrace.js';

// Looking down the coast, sector 0 faces the ferry (+Z). A half step
// in either direction reaches a corner of the octagon. All dimensions
// are in metres, including the projected length of a sloping path.
export const stretch = 1.29;
export const rings = [54, 102, 155, 202];
export const lanes = [78, 129, 179];
// Each number opens into the next lane. A side branch can turn back or
// reach another court. No rectangle of impassable ground encloses a player.
export const doors = [[0], [1, 4, 7], [0, 2, 5, 6], [0, 3, 6]];
export const turns = [[0, 1, 2, 4, 5, 7], [0, 2, 3, 4, 6], [0, 1, 3, 4, 6, 7]];
export const trigrams = [
  ['離', 5], ['巽', 6], ['震', 1], ['艮', 4],
  ['坎', 2], ['乾', 7], ['兌', 3], ['坤', 0],
];

const unit = Math.PI / 4;
export function onRing(radius, sector) {
  const k = Math.round(sector), turn = k * unit, t = (sector - k) * 2 * Math.tan(unit / 2);
  const u = Math.sin(turn), v = Math.cos(turn);
  return [villaX + (u + v * t) * radius * stretch, villaZ + (v - u * t) * radius];
}

export const altarSite = onRing(lanes[1], 6);
export const peakSite = onRing(lanes[2], 2);
export const dockSite = [villaX, 407];

// Follow the white blossoms from the landing, through 離、離、巽、離.
// This is one possible walk, not an extra path through the hedges.
const way = ['pier', 16, 8, 9, 1, 0, 'court'];

const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Keep a passage through each arm at exactly the point the path crosses.
// The two northern overlooks and short blind paths are real destinations,
// not gaps hidden by collision volumes.
export function peachPlan() {
  const paths = [], hedges = [], gates = [];
  const node = (i, k) => i * 8 + k % 8;
  const corner = (r, k) => onRing(r, k + .5);
  function path(from, to, points, width = 2.35) {
    const i = way.indexOf(from);
    const guided = i >= 0 && (way[i - 1] === to || way[i + 1] === to);
    paths.push({ from, to, points, width, guided });
    return guided;
  }
  for (const [i, r] of rings.entries()) for (let k = 0; k < 8; k++) {
    const left = corner(r, k - 1), right = corner(r, k);
    if (!doors[i].includes(k)) {
      hedges.push([left, right]);
      continue;
    }
    const port = onRing(r, k);
    const gap = (i === 3 && !k ? 5.12 : 4.27) / dist(left, port);
    hedges.push([left, between(port, left, gap)], [between(port, right, gap), right]);
    const outer = i === lanes.length;
    const shore = k === 0 ? [dockSite[0], dockSite[1] - 4.6] : onRing(r + 8.8, k);
    const a = i ? onRing(lanes[i - 1], k) : [villaX, villaZ + 34];
    const b = outer ? shore : onRing(lanes[i], k);
    const bend = i === 3 && !k ? 4.8 : 1.95 * Math.sin(k * 8.61 + i);
    const offset = (p, scale) => [p[0] + scale * Math.cos(k * unit), p[1] - scale * Math.sin(k * unit)];
    const guided = path(i ? node(i - 1, k) : 'court', outer ? (k ? 'view' + k : 'pier') : node(i, k),
      [a, offset(between(a, port, .44), -bend * .49), port,
        offset(between(port, b, .54), bend), b], k === 0 ? 3.05 : 2.47);
    gates.push({ ring: i, guided, sector: k, at: port, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) });
  }
  for (const [i, r] of lanes.entries()) for (let k = 0; k < 8; k++) {
    const a = onRing(r, k), b = onRing(r, k + 1), n = node(i, k), next = node(i, k + 1);
    const start = corner(rings[i], k), end = corner(rings[i + 1], k);
    const turn = corner(r, k);
    if (!turns[i].includes(k)) {
      hedges.push([start, end]);
      // Dead ends leave room for a player and their camera to turn.
      for (const [id, p, s] of [[n, a, 1], [next, b, -1]]) {
        const back = between(turn, p, 7.6 / dist(turn, p));
        path(id, null, [p, onRing(r + s * 3.8, k + .5 - s * .275), back], 1.87);
      }
      continue;
    }
    const frac = 4.88 / dist(start, end);
    const middle = dist(start, turn) / dist(start, end);
    hedges.push([start, between(start, end, middle - frac)], [between(start, end, middle + frac), end]);
    const sway = Math.sin(i * 4.16 + k * 9.48) * 5.45;
    path(n, next, [a, onRing(r + sway, k + .22), onRing(r - .65, k + .409), turn,
      onRing(r + .61, k + .595), onRing(r - sway, k + .8), b]);
  }
  return { paths, hedges, gates };
}
