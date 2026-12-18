import * as THREE from 'three/webgpu';
import { abs, dot, float, positionWorld, vec2, vec3 } from 'three/tsl';
import { architecturalMesh, PLANK } from '../world/architectural-mesh.js';
import { structureMaterial } from '../tsl/structure-node.js';
import { SONG_MOUNTAIN_LIGHT_UNIFORMS } from '../tsl/terrain-foliage-node.js';
import { PLANK_TOP, trestleSlab } from '../world/trail-deck.js';
import { registerWalkablePatch } from '../walkable-surfaces.js';
import { pond, bridge, villaX, villaZ } from './peach-terrace.js';

const { halfRun, halfWidth, rise, intervals } = bridge;
const span = 2 * halfRun / intervals;
const railX = halfWidth - .053, railHeight = .883;
const tones = [0xba955f, 0x967146, 0xa7875c, 0xb28d60, 0xa7824e, 0xb89a6d, 0x977242];
const post = new THREE.CylinderGeometry(.91, 1, 1, 12);
const peg = new THREE.CylinderGeometry(1, 1, 1, 8);

// Low covered lanterns keep the middle of the arch and the view to the
// moon gate open. Their bases sit on the four terminal posts.
function postLantern(m, x, y, z) {
  for (const [h,r,tone] of [[.039,.14,0x65503c],[.082,.166,0x8a6633],[.374,.171,0x4c3b2a]]) {
    m.part(peg,tone,x,y+h,z,r,.041,r);
  }
  m.part(peg,0xff9c43,x,y+.232,z,.133,.267,.133,0,Math.PI/8,0,9);
  for (let i=0;i<8;i++) {
    const a=(i+.5)*Math.PI/4;
    m.part(peg,0x553322,x+.133*Math.sin(a),y+.23,z+.133*Math.cos(a),.011,.296,.011);
  }
  m.part(new THREE.CylinderGeometry(.061,.213,1,8),0x355148,x,y+.437,z,1,.121,1);
  m.part(peg,0x997345,x,y+.522,z,.042,.062,.042,0,0,0,7);
}

// The deck is made from pitched boards. Both ends of each board sit on
// the very same cross-sections used for the foot surface and flight slab.
export function bambooBridge(villa, grade, colliders) {
  const timber = architecturalMesh(null, true);
  const profile = Array.from({length: intervals + 1}, (_, i) => {
    const z = i * span - halfRun;
    return { z, y: .044 + rise * (1 - (z / halfRun) ** 2) };
  });
  const deck = (x, z) => {
    const s = THREE.MathUtils.clamp((z - pond.z + halfRun) / span, 0, intervals);
    const i = Math.min(intervals - 1, Math.floor(s));
    return grade + THREE.MathUtils.lerp(profile[i].y, profile[i + 1].y, s - i);
  };
  registerWalkablePatch(villa, 2 * halfWidth, 2 * halfRun, deck, 0, pond.z);

  const point = p => ({ x: villaX, y: grade + p.y - PLANK_TOP, z: villaZ + pond.z + p.z });
  const sides = [-1, 1];
  for (let i = 0; i < intervals; i++) {
    const a = profile[i], b = profile[i + 1];
    const y = (a.y + b.y) / 2, z = (a.z + b.z) / 2;
    const pitch = -Math.atan2(b.y - a.y, span);
    const length = Math.hypot(span, b.y - a.y);
    // Offset along the face normal so the top, not the centre, follows the arch.
    function board(x, w, below, depth, color, finish, gap) {
      const offset = below + depth / 2;
      timber.box(color, x, y - offset * Math.cos(pitch), z - offset * Math.sin(pitch),
        w, depth, length - gap, pitch, 0, 0, finish);
    }
    board(0, halfWidth * 2, 0, .082, tones[(i * 3) % tones.length], PLANK, .005);
    board(0, halfWidth * 2 - .034, .013, .09, 0x4a3323, 0, -.004);
    for (const x of [-.93, 0, .93]) board(x, .15, .10, .123, 0x735637, 0, -.01);
    for (const s of sides) {
      timber.part(peg, 0x483522, s * .93, y + .001, z, .016, .008, .016, pitch, 0, 0, 7);
    }
    colliders?.push(trestleSlab(point(a), point(b), halfWidth, span));
  }

  for (const side of sides) {
    const x = side * railX;
    for (let i = 0; i <= intervals; i += 4) {
      const a = profile[i];
      const end = i === 0 || i === intervals;
      const r = end ? .073 : .051;
      const bottom = i % 8 === 0 ? (end ? -.23 : -pond.depth - .08) : a.y - .125;
      const top = a.y + railHeight + (end ? .17 : .087);
      if (end) postLantern(timber, x, top, a.z);
      timber.part(post, i % 8 ? 0x8a844a : 0x6b7442, x, (top + bottom) / 2, a.z, r, top - bottom, r);
      timber.part(peg, 0xc7a468, x, top, a.z, r * .97, .018, r * .97);
      timber.part(peg, 0x493b24, x, top + .01, a.z, r * .64, .004, r * .64);
      for (const h of [.075, .33, railHeight]) {
        for (const k of [-1, 0, 1]) {
          timber.part(peg, k ? 0x704e31 : 0x9e7b4c, x, a.y + h + k * .018, a.z,
            r + .009, .017, r + .009);
        }
      }
      if (i === intervals) continue;
      const b = profile[i + 4];
      const dy = b.y - a.y, dz = b.z - a.z;
      const angle = Math.atan2(dz, dy), length = Math.hypot(dy, dz);
      const y = (a.y + b.y) / 2, z = (a.z + b.z) / 2;
      for (const [h, radius, tone] of [[railHeight, .047, 0xa98551], [.33, .03, 0x7d823e]]) {
        timber.part(post, tone, x, y + h, z, radius, length, radius, angle);
        timber.part(peg, 0x6d5939, x, y + h, z, radius * 1.11, .026, radius * 1.11, angle);
      }
      // Block a shoulder crossing the rail without turning the bridge into
      // a solid plinth. The underside remains open above the water.
      colliders?.push({
        type: 'obb', cx: villaX + x, cz: villaZ + pond.z + z, hx: .06, hz: dz / 2,
        minY: grade + Math.min(a.y, b.y) - .12, maxY: grade + Math.max(a.y, b.y) + .94,
        deck: { top: grade + y + .94, grade: dy / dz, depth: 1.06 },
        tag: 'trestle-frame', isBridgeDeck: true,
      });
    }
  }
  for (let i = 0; i <= intervals; i += 8) {
    const {y, z} = profile[i];
    timber.box(0x705038, 0, y - .246, z, 2.48, .098, .135);
  }
  const mat = structureMaterial(SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor, true, false, false, { planks: true });
  // Analytic light falloff on the actual pitched planks. A horizontal
  // light decal would disappear into the arch and float over the pond.
  const p = abs(positionWorld.xz.sub(vec2(villaX, villaZ + pond.z))).sub(vec2(railX, halfRun));
  const glow = float(1).div(dot(p,p).mul(.68).add(1));
  mat.emissiveNode = mat.emissiveNode.add(vec3(.246,.103,.026)
    .mul(glow.mul(glow)).mul(SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor));
  const spanMesh = new THREE.Mesh(timber.finish(), mat);
  spanMesh.name = 'qingyin-bamboo-bridge';
  spanMesh.position.set(0, grade, pond.z);
  spanMesh.castShadow = spanMesh.receiveShadow = true;
  villa.add(spanMesh);
}
