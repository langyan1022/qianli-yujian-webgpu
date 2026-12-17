import { Box3, Ray, Vector3 } from 'three/webgpu';
import { computeBuildingParametricDNA } from '../song-building-assets.js';
import { EAST_MARKET_STALLS, MARKET_Z, marketCanopy, marketPorch } from './east-market-layout.js';

// Enclose the corners of the 0.22 m near plane at walking FOV, including a little
// clearance for ripples in hanging cloth. The pedestrian collision mesh stays unchanged.
const CLEARANCE = .38;

export function createMarketCamera(groundY, buildings = [], blindDrop = () => 0) {
  const groups = [];
  const bounds = new Box3();
  function frame({ x, z, side }) {
    const group = { bounds: new Box3(), parts: [], blind: null };
    groups.push(group);
    // Local +Z faces the street on both rows. Dimensions are half-extents in XZ.
    function box(u, v, halfWidth, halfDepth, bottom, top) {
      const cx = x - side * u, cz = z - side * v;
      const part = new Box3(
        new Vector3(cx - halfWidth, groundY + bottom, cz - halfDepth),
        new Vector3(cx + halfWidth, groundY + top, cz + halfDepth),
      ).expandByScalar(CLEARANCE);
      group.parts.push(part);
      group.bounds.union(part);
      bounds.union(part);
      return part;
    }
    return { group, box };
  }

  for (const stall of EAST_MARKET_STALLS) {
    const { group, box } = frame(stall);
    const { high, low, half, width, rear, front, drop } = marketCanopy(stall.index, stall.kind);
    // Separate the apron, posts and counter so an open stall can be seen through.
    box(0, (rear + front) / 2, width / 2, (front - rear) / 2, low - .06, high + .15);
    box(0, front, width / 2, .031, low - drop - .01, low + .09);
    for (const s of [-1, 1]) {
      box(s * half, -.94, .08, .08, 0, high);
      box(s * half, .94, .08, .08, 0, low);
    }
    box(-1.47, .974, .25, .062, low - 1, low);
    box(1.5, .94, .18, .18, low - .82, low);
    box(0, .32, 1.625, .376, 0, .88);
    group.index = stall.index;
    group.blind = box(0, .766, 1.785, .053, .12, 2.389);
  }

  let row = 0;
  for (const b of buildings) {
    if (b.id !== 'song-two-story-shop' || Math.abs(b.z - MARKET_Z) !== 13 || b.x < 96 || b.x > 372) continue;
    const i = row++, dna = computeBuildingParametricDNA(b.id, b.x, b.z, b.region);
    const porch = marketPorch(b, i, dna, groundY);
    const { half, rear, h } = porch;
    const { box } = frame(porch);
    for (const s of [-1, 1]) box(s * half, 0, .118, .118, 0, h);
    box(0, 0, half + .24, .09, h - .13, h + .09);
    if (i % 3 !== 1) box(0, (rear + .18) / 2, half + .22, (.18 - rear) / 2 + .03, h - .17, h + .44);
    const s = i % 2 ? -1 : 1;
    box(s * (half - .48), 0, .23, .23, h - 1, h - .1);
    box(-s * (half - .58), .04, .28, .06, h - 1.21, h - .1);
  }

  const ray = new Ray(), hit = new Vector3(), segment = new Box3();
  const solid = new Box3();
  function trace(end, sight) {
    segment.makeEmpty().expandByPoint(ray.origin).expandByPoint(end);
    if (!bounds.intersectsBox(segment)) return Infinity;
    ray.direction.subVectors(end, ray.origin);
    const length = ray.direction.length();
    if (length < (sight ? .001 : .55)) return Infinity;
    ray.direction.divideScalar(length);
    let nearest = Infinity;
    for (const group of groups) {
      if (!group.bounds.intersectsBox(segment)) continue;
      const drop = group.blind ? blindDrop(group.index) : 0;
      if (drop) group.blind.min.y = groundY + 2.389 - drop - CLEARANCE;
      for (const part of group.parts) {
        if (part === group.blind && !drop) continue;
        // A gaze can pass much closer to a lantern than the camera's near plane.
        const shape = sight ? solid.copy(part).expandByScalar(-CLEARANCE) : part;
        if (!shape.containsPoint(ray.origin) && ray.intersectBox(shape, hit)) {
          const d = hit.distanceTo(ray.origin);
          if (d < length && d < nearest) nearest = d;
        }
      }
    }
    return nearest;
  }
  // Called *after* the realm's camera lerp: pull in immediately, then let that
  // same lerp restore the normal distance when the line of sight clears.
  function resolveCamera(player, camera, mode, cameraMode) {
    if (mode !== 'walk' || (cameraMode !== 'follow' && cameraMode !== 'side')) return camera;
    ray.origin.fromArray(player);
    ray.origin.y += 1.48;
    const nearest = trace(camera, false);
    if (nearest < Infinity) ray.at(Math.max(.55, nearest), camera);
    return camera;
  }
  resolveCamera.clearSight = (eye, face) => {
    ray.origin.copy(eye);
    return trace(face, true) === Infinity;
  };
  return resolveCamera;
}
