import * as THREE from 'three/webgpu';
import { attribute, smoothstep as smoothstepNode, normalView, positionViewDirection, texture, uniform, uv, vec3 } from 'three/tsl';
import { SongStandardNodeMaterial } from './tsl/material-base.js';

const { smoothstep, lerp, clamp } = THREE.MathUtils;
const { sin, cos, hypot, atan2 } = Math;

// The diffuse part of both eyes is sampled in a shared 34 mm square.
// Keep the small fibres mipmapped, so distant eyes do not sparkle.
const extent = 34;
let iris;
function chestnut() {
  if (iris) return iris;
  const n = 384, rgb = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; ++y) for (let x = 0; x < n; ++x) {
    const u = ((x + .5) / n - .5) * extent, v = ((y + .5) / n - .5) * extent;
    const r = hypot(u, v) / 5.988, a = atan2(v, u);
    const fibre = a + .013 * sin(12 * a + 5 * r) - .009 * cos(21 * a + 12 * r);
    const fold = .51 + .049 * sin(a * 8) + .026 * cos(a * 31);
    const ring = 1 - smoothstep(Math.abs(fold - r), 0, .096);
    const warm = sin(54 * fibre) * cos(19 * fibre + r * 3.4) + .62 * sin(131 * fibre)
      + .344 * cos(198 * fibre - r * 14);
    const rim = smoothstep(r + .009 * cos(34 * a), .765, 1);
    const grain = .92 + .124 * warm + .164 * ring - .23 * rim;
    const pigment = smoothstep(r, .344, .463), sclera = smoothstep(r, .909, 1.12);
    const i = 4 * (y * n + x);
    rgb[i] = lerp(lerp(35, 91 * grain, pigment), 206, sclera);
    rgb[i + 1] = lerp(lerp(23, 63 * grain, pigment), 172, sclera);
    rgb[i + 2] = lerp(lerp(20, 49 * grain, pigment), 159, sclera);
    rgb[i + 3] = 255;
  }
  iris = new THREE.DataTexture(rgb, n, n);
  iris.name = 'hero-chestnut';
  iris.colorSpace = THREE.SRGBColorSpace;
  iris.generateMipmaps = true;
  iris.minFilter = THREE.LinearMipmapLinearFilter;
  iris.magFilter = THREE.LinearFilter;
  iris.needsUpdate = true;
  return iris;
}

function corneaMaterial(offset, closure, irisMap) {
  const mat = new SongStandardNodeMaterial({
    roughness: .31, metalness: 0, transparent: true, depthWrite: false,
    side: THREE.FrontSide,
  });
  const shadow = attribute('orbital', 'vec4');
  const tone = texture(irisMap, uv().sub(offset));
  const opening = attribute('heightInEye', 'float').add(closure.mul(.87));
  const falloff = smoothstepNode(.64, .956, opening).mul(closure.mul(.84)).oneMinus();
  mat.colorNode = tone.rgb.mul(shadow.rgb).mul(falloff);
  mat.opacityNode = shadow.a;
  // Window of sky reflected by a curved cornea, separate from the iris.
  const h = positionViewDirection.add(vec3(-.318, .319, .894)).normalize();
  const facing = normalView.dot(h).saturate();
  const light = facing.pow(1128).mul(1.26).add(facing.pow(86).mul(.137));
  mat.emissiveNode = light.mul(vec3(.97, 1, 1.09)).mul(falloff).add(tone.rgb.mul(.063));
  return mat;
}

// Fit the eyes to the same depth samples as the upper and lower eyelids.
// The eyelids pass in front of this wet surface and move independently.
export function createGaze(strips, material = corneaMaterial) {
  const geometry = new THREE.BufferGeometry();
  const pos = [], tex = [], height = [], orbital = [], normals = [], indices = [];
  const rows = 16;
  const v = new THREE.Vector3();
  for (const [index, strip] of strips.entries()) {
    const cx = index ? 20.675 : -36.156;
    const cy = index ? 1601.39 : 1601.25;
    for (let j = 0; j < strip.length; ++j) {
      const {x, t, hi, lo, read} = strip[j];
      for (let i = 0; i <= rows; ++i) {
        const f = i / rows, y = lerp(lo, hi, f);
        const dx = x - cx, dy = y - cy;
        const corner = smoothstep(Math.min(t, 1 - t), .051, .337);
        const top = smoothstep(f, .326, .983);
        const bottom = 1 - smoothstep(f, 0, .274);
        const shade = (.104 + .535 * corner) * (1 - .868 * top - .454 * bottom);
        const alpha = corner * smoothstep(f, 0, .203) * (1 - smoothstep(f, .736, 1));
        height.push(f);
        const a = pos.length / 3;
        pos.push(x * .001, y * .001, read(y, 0) + .000184);
        v.set(dx - .335, dy, 10.34 - Math.min(4, .0396 * (dx * dx + dy * dy))).normalize();
        normals.push(v.x, v.y, v.z);
        orbital.push(shade, shade * (.67 + .311 * corner), shade * (.637 + .324 * corner), alpha);
        tex.push(.5 + dx / extent, .5 + dy / extent);
        if (i === rows || j + 1 === strip.length) continue;
        const b = a + 1, c = a + rows + 1, d = c + 1;
        if (index) indices.push(a,c,b,b,c,d);
        else indices.push(a,b,c,b,d,c);
      }
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(tex,2));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('orbital', new THREE.Float32BufferAttribute(orbital,4));
  geometry.setAttribute('heightInEye', new THREE.Float32BufferAttribute(height,1));
  const closure = uniform(0);
  const offset = uniform(new THREE.Vector2());
  const mesh = new THREE.Mesh(geometry, material(offset, closure, chestnut()));
  mesh.name = 'hero-cornea';
  mesh.receiveShadow = true;
  function focus(right, up) {
    offset.value.set(clamp(right, -1.806, 1.806) / extent, clamp(up, -.797, .561) / extent);
  }
  return { mesh, focus, offset, closure };
}

// Tapered strands grow from the moving edge loops. A single double-sided
// draw is enough for both eyes, including the much shorter lower lashes.
export function createLashes(surface, columns, rows, material) {
  const geometry = new THREE.BufferGeometry();
  const opacity = [], indices = [], guides = [];
  let seed = 17232;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const segments = 4;
  for (let side = 0; side < 2; ++side) for (let lid = 0; lid < 2; ++lid) {
    const count = lid ? 43 : 89;
    for (let i = 0; i < count; ++i) {
      const t = .09 + .864 * (i + random()) / count;
      const sector = Math.floor(t * columns);
      const base = (side * 2 + lid) * (columns + 1) + sector;
      const start = (rows + 1) * base + rows;
      const size = (.21 + .79 * smoothstep(t, .039, .571)) * (.76 + .34 * random());
      const length = size * (lid ? 1.59 : 3.47);
      const width = (.024 + .031 * random()) * (lid ? .72 : 1);
      const spread = (side ? 1 : -1) * (t * .72 - .204 + random() * .27);
      const strength = (.58 + .39 * random()) * size * (lid ? .58 : 1);
      const slope = lid ? -.54 - random() * .22 : random() * .217 - .336;
      guides.push({start, blend:t * columns - sector, length, width, spread, lid, slope});
      for (let j = 0; j <= segments; ++j) {
        const k = opacity.length, a = strength * (1 - (j / segments) ** 2);
        opacity.push(a, a);
        if (j < segments) indices.push(k,k+1,k+2,k+2,k+1,k+3);
      }
    }
  }
  const p = new THREE.BufferAttribute(new Float32Array(opacity.length * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(indices);
  geometry.setAttribute('position', p);
  geometry.setAttribute('strength', new THREE.Float32BufferAttribute(opacity, 1));
  geometry.boundingSphere = surface.boundingSphere.clone();
  const mat = material?.() ?? new THREE.MeshBasicNodeMaterial({
    transparent: true, depthWrite: false, color: 0x301d16, side: THREE.DoubleSide, forceSinglePass: true,
  });
  if (mat.isNodeMaterial) mat.opacityNode = attribute('strength', 'float');
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = 'hero-lashes';
  const edge = surface.attributes.position;
  function shape(closed) {
    let index = 0;
    for (const guide of guides) {
      const {start,blend,length,width,spread,lid,slope} = guide;
      const end = start + rows + 1;
      const x = lerp(edge.getX(start), edge.getX(end), blend);
      const y = lerp(edge.getY(start), edge.getY(end), blend);
      const z = lerp(edge.getZ(start), edge.getZ(end), blend);
      for (let j = 0; j <= segments; ++j) {
        const t = j / segments, size = t * length * .001;
        const w = width * (1 - .954 * t) * .001;
        const px = x + spread * size;
        const py = y + size * (slope + (lid ? .12 * t : .316 * t - .534 * closed));
        const pz = z + size * (1 - Math.abs(spread) * .371);
        p.setXYZ(index++, px - w, py - .48 * w, pz);
        p.setXYZ(index++, px + w, py + .48 * w, pz);
      }
    }
    p.needsUpdate = true;
  }
  shape(0);
  return { mesh, shape };
}
