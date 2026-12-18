import * as THREE from 'three/webgpu';
import { loadBoatman, bindBoatman } from './world/boatman.js';
import { createBoatSailTSLMaterial } from './tsl/terrain-foliage-node.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLOBAL_WIND_UNIFORMS } from './wind-field.js';

const TAU = Math.PI * 2;
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const clamp01 = value => Math.min(Math.max(value, 0), 1);
const smooth01 = value => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const modulo = value => ((value % 1) + 1) % 1;

const HULL = Object.freeze({ bow: -4.05, stern: 3.25, beam: .93, keel: -.47, sheer: .30, deck: .168 });
const BAND_EDGES = [0, .17, .34, .5, .66, .83, 1];
const WOOD_TONES = [0x6c5235, 0x71573a, 0x775c3e, 0x6a5033, 0x745939, 0x6f5537];
export const CYCLE_POLE = 3.1;
const CYCLE_ROW = 2.7;
export const POWER_SHARE = .78;

function makeTexture(size, sample) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const shade = Math.round(clamp01(sample(x / size, y / size)) * 255);
    data[i] = shade; data[i + 1] = shade; data[i + 2] = shade; data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function boatTextures() {
  const wood = makeTexture(256, (u, v) => {
    const warp = Math.sin(u * 6.8 + v * 2.4) * 2.1 + Math.sin(u * 17.3 - v * 5.1) * 1.3;
    const rings = Math.sin(v * 52 + warp);
    const fibre = Math.sin(v * 173 + u * 7.2 + Math.sin(u * 31) * .8) * .32;
    const streak = Math.sin(u * 9.7 + v * 13.1 + Math.sin(v * 21.7) * 1.6) * .35;
    return .80 + .085 * rings + .045 * fibre + .05 * streak;
  });
  const weave = makeTexture(128, (u, v) => {
    const strip = Math.floor(u * 12), band = Math.floor(v * 12);
    const gapU = Math.abs(modulo(u * 12) - .5), gapV = Math.abs(modulo(v * 12) - .5);
    const edge = Math.min(1, Math.min(gapU, gapV) * 7.5);
    const thread = Math.sin((u * 12 + v * 12) * Math.PI * 2) * .06;
    const alternate = (strip + band) % 2 ? 1 : .9;
    return (.64 + .22 * edge) * alternate + thread;
  });
  const cloth = makeTexture(256, (u, v) => {
    const warp = Math.sin(u * TAU * 96) * .022 + Math.sin(v * TAU * 96) * .022;
    const slub = Math.sin(u * 41.3 + v * 67.1 + Math.sin(u * 13.7) * 2.1) * .028;
    const mottle = Math.sin(u * 8.9 - v * 5.3) * .012;
    return .885 + warp + slub + mottle;
  });
  const straw = makeTexture(128, (u, v) => {
    const radial = Math.sin((u * 21 + v * 3) * TAU) * .1;
    const rows = Math.sin(v * TAU * 34) * .06;
    return .78 + radial + rows;
  });
  return { wood, weave, cloth, straw };
}

let cachedMaterials = null;
export function createBoatMaterials() {
  if (cachedMaterials) return cachedMaterials;
  const textures = boatTextures();
  cachedMaterials = {
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, map: textures.wood, bumpMap: textures.wood, bumpScale: .035, roughness: .88, metalness: 0, side: THREE.DoubleSide }),
    bamboo: new THREE.MeshStandardMaterial({ vertexColors: true, map: textures.weave, bumpMap: textures.weave, bumpScale: .028, roughness: .9, side: THREE.DoubleSide }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, map: textures.cloth, bumpMap: textures.cloth, bumpScale: .012, roughness: .94, side: THREE.DoubleSide }),
    straw: new THREE.MeshStandardMaterial({ vertexColors: true, map: textures.straw, bumpMap: textures.straw, bumpScale: .02, roughness: .95, side: THREE.DoubleSide }),
    skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .64, metalness: 0 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x4b4a44, metalness: .55, roughness: .48 }),
    water: new THREE.MeshBasicMaterial({ color: 0xe2ebdb, transparent: true, opacity: .38, depthWrite: false, side: THREE.DoubleSide }),
  };
  return cachedMaterials;
}

function gridGeometry(rows, cols, sample) {
  const positions = [], uvs = [], indices = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const point = sample(i, j);
    positions.push(point[0], point[1], point[2]);
    uvs.push(i / (rows - 1), j / (cols - 1));
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
    const a = i * cols + j, b = a + cols, c = a + 1, d = b + 1;
    indices.push(a, b, c, c, b, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function tint(geometry, color) {
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const shade = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = shade.r; colors[i * 3 + 1] = shade.g; colors[i * 3 + 2] = shade.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (!geometry.attributes.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  return geometry;
}

function meshFrom(parent, geometry, material) {
  const object = new THREE.Mesh(geometry, material);
  object.castShadow = true; object.receiveShadow = true;
  parent.add(object);
  return object;
}

function assemble(parent, items, materials) {
  const buckets = new Map();
  for (const item of items) {
    if (!buckets.has(item.material)) buckets.set(item.material, []);
    buckets.get(item.material).push(tint(item.geometry, item.color));
  }
  for (const [key, geometries] of buckets) {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (!merged) throw new Error('船只几何合并失败');
    const material = materials[key];
    if (!material) throw new Error(`船只材质缺少 ${key}`);
    meshFrom(parent, merged, material);
    if (geometries.length > 1) geometries.forEach(geometry => geometry.dispose());
  }
}

function tubeGeometry(points, radius, radial = 7, segments) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  return new THREE.TubeGeometry(curve, segments ?? Math.max(8, points.length * 4), radius, radial, false);
}

function boxGeometry(size, position, rotation) {
  const geometry = new THREE.BoxGeometry(...size);
  if (rotation) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
  geometry.translate(...position);
  return geometry;
}

function cylinderGeometry(radiusTop, radiusBottom, height, position, rotation, segments = 12) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments, 1, false);
  if (rotation) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
  geometry.translate(...position);
  return geometry;
}

function station(t) {
  const sine = Math.sin(Math.PI * t * .965);
  const beam = HULL.beam * Math.pow(Math.max(sine, 0), t < .5 ? 1.1 : .62);
  const span = Math.abs(2 * t - 1);
  const keel = HULL.keel + (t < .5 ? .40 : .16) * Math.pow(span, 2.1);
  const sheer = .28 + .24 * Math.pow(span, 1.7) + .04 * t;
  return { beam, keel, sheer, z: THREE.MathUtils.lerp(HULL.bow, HULL.stern, t) };
}

function sectionPoint(t, angle) {
  const { beam, keel, sheer } = station(t);
  const sharp = 1 + .78 * Math.pow(Math.abs(2 * t - 1), 2.4);
  const sine = Math.sin(angle);
  const x = beam * Math.sign(sine) * Math.pow(Math.abs(sine), sharp);
  const y = keel + (sheer - keel) * (1 - Math.cos(angle));
  return [x, y];
}

function sectionNormal(t, angle) {
  const { keel, sheer } = station(t);
  const [x, y] = sectionPoint(t, angle);
  const center = keel + .58 * (sheer - keel);
  const length = Math.hypot(x, y - center) || 1;
  return [x / length, (y - center) / length];
}

function deckEdge(t) {
  const { keel, sheer } = station(t);
  const fraction = clamp01((HULL.deck - keel) / (sheer - keel));
  return Math.acos(1 - fraction);
}

// Distant fishing boats are sampled from these same sections, including
// the sheer at each end. Keep transverse shape shared across detail levels.
export function skiffSection(t,angle=null) {
  const [x,y]=sectionPoint(t,angle??deckEdge(t));
  return [x,y,station(t).z];
}

function hullItems(canopy, job) {
  // An aft scull needs a clear standing area behind the cover. The
  // forward pole station needs continuous planking even under an open sail.
  const aft = job === 'row', pole = job === 'pole';
  const shift = aft ? -1.32 : 0;
  const items = [];
  const stations = 33;
  const paint = (index, side) => WOOD_TONES[(index + (side > 0 ? 2 : 0)) % WOOD_TONES.length];

  items.push({ material: 'wood', color: 0x362818, geometry: gridGeometry(stations, 15, (i, j) => {
    const t = i / (stations - 1), angle = -Math.PI / 2 + Math.PI * j / 14;
    const [x, y] = sectionPoint(t, angle), normal = sectionNormal(t, angle);
    return [x - normal[0] * .006, y - normal[1] * .006, station(t).z];
  }) });

  for (const side of [-1, 1]) for (let band = 0; band < 6; band++) {
    const from = BAND_EDGES[band] + .007, to = BAND_EDGES[band + 1] - .007;
    items.push({ material: 'wood', color: paint(band, side), geometry: gridGeometry(stations, 4, (i, j) => {
      const t = i / (stations - 1);
      const fraction = THREE.MathUtils.lerp(from, to, j / 3);
      const angle = side * Math.acos(1 - fraction);
      const [x, y] = sectionPoint(t, angle), normal = sectionNormal(t, angle);
      return [x + normal[0] * .012, y + normal[1] * .012, station(t).z];
    }) });
  }

  items.push({ material: 'wood', color: 0x453322, geometry: gridGeometry(stations, 13, (i, j) => {
    const t = i / (stations - 1), angle = -Math.PI / 2 + Math.PI * j / 12;
    const [x, y] = sectionPoint(t, angle), normal = sectionNormal(t, angle);
    return [x - normal[0] * .042, y - normal[1] * .042, station(t).z];
  }) });

  // 实心水密木甲板底舱（位于吃水线之上 y=+0.115，严密闭合船腹至船艉，彻底杜绝河水穿透船底！）
  const soleY = .115;
  const innerHalfAt = (t, yLevel) => {
    const { keel, sheer } = station(t);
    const fraction = clamp01((yLevel - keel) / Math.max(1e-4, sheer - keel));
    const angle = Math.acos(1 - fraction);
    const [half] = sectionPoint(t, angle);
    return Math.abs(half);
  };
  items.push({ material: 'wood', color: 0x5c442a, geometry: gridGeometry(stations, 10, (i, j) => {
    const t = .015 + (i / (stations - 1)) * .975;
    const half = innerHalfAt(t, soleY) * .975;
    const x = THREE.MathUtils.lerp(-half, half, j / 9);
    return [x, soleY, station(t).z];
  }) });
  // 随船壳弧度精准收窄的纵向舱底木铺板（绝不伸出船舷穿模！）
  for (let strip = 0; strip < 7; strip++) {
    const frac = (strip / 6) * 2 - 1; // -1 .. +1
    const plankColor = strip % 2 === 0 ? 0x735636 : 0x674c2f;
    items.push({ material: 'wood', color: plankColor, geometry: gridGeometry(25, 2, (i, j) => {
      const t = .06 + (i / 24) * .88;
      const half = Math.max(.04, innerHalfAt(t, soleY + .018) * .90);
      const halfStripW = half / 7.5;
      const cx = frac * (half - halfStripW);
      const x = cx + (j === 0 ? -halfStripW * .86 : halfStripW * .86);
      return [x, soleY + .018, station(t).z];
    }) });
  }
  // 舱内横向垫木肋条（贴合内舱实宽，增强真实木船手工造船质感）
  for (let ribIdx = 0; ribIdx < 8; ribIdx++) {
    const t = .14 + ribIdx * .102;
    const half = Math.max(.08, innerHalfAt(t, soleY + .022) * .88);
    items.push({ material: 'wood', color: 0x4b3822, geometry: boxGeometry([half * 2, .016, .048], [0, soleY + .024, station(t).z]) });
  }
  if (canopy) {
    // 乌篷舱内宋式编竹坐席（铺于实心木舱底之上）
    items.push({ material: 'bamboo', color: 0xa69462, geometry: gridGeometry(12, 6, (i, j) => {
      const z = THREE.MathUtils.lerp(-.44, 2.12, i / 11) + shift;
      const t = (z - HULL.bow) / (HULL.stern - HULL.bow);
      const half = Math.min(.48, innerHalfAt(t, soleY + .032) * .78);
      const x = THREE.MathUtils.lerp(-half, half, j / 5);
      return [x, soleY + .034, z];
    }) });
  }

  for (const side of [-1, 1]) items.push({ material: 'wood', color: 0x9c7d4d, geometry: gridGeometry(stations, 3, (i, j) => {
    const t = i / (stations - 1);
    const [x, y] = sectionPoint(t, side * Math.PI / 2);
    const pull = j / 2;
    return [THREE.MathUtils.lerp(x, x - side * .050, pull), y + .012 - .014 * pull, station(t).z];
  }) });

  for (const side of [-1, 1]) {
    const rail = [];
    for (let i = 0; i < stations; i++) {
      const t = i / (stations - 1), [x, y] = sectionPoint(t, side * Math.PI / 2);
      rail.push([x + side * .004, y + .016, station(t).z]);
    }
    items.push({ material: 'wood', color: 0x4c3a26, geometry: tubeGeometry(rail, .024, 8) });
    const rub = [];
    for (let i = 0; i < stations; i++) {
      const t = i / (stations - 1), angle = side * Math.acos(1 - .82);
      const [x, y] = sectionPoint(t, angle), normal = sectionNormal(t, angle);
      rub.push([x + normal[0] * .012, y + normal[1] * .012, station(t).z]);
    }
    items.push({ material: 'wood', color: 0x3c3024, geometry: tubeGeometry(rub, .013, 6) });
  }

  for (const side of [-1, 1]) items.push({ material: 'wood', color: 0x2f2a22, geometry: gridGeometry(stations, 2, (i, j) => {
    const t = i / (stations - 1);
    const fraction = THREE.MathUtils.lerp(.265, .315, j);
    const angle = side * Math.acos(1 - fraction);
    const [x, y] = sectionPoint(t, angle), normal = sectionNormal(t, angle);
    return [x + normal[0] * .010, y + normal[1] * .010, station(t).z];
  }) });

  const transomCenter = new THREE.Vector3(0, (station(1).keel + station(1).sheer) / 2, station(1).z);
  const transomPoints = [];
  for (let j = 0; j <= 16; j++) {
    const angle = -Math.PI / 2 + Math.PI * j / 16;
    const [x, y] = sectionPoint(1, angle);
    transomPoints.push(new THREE.Vector3(x * .97, y, station(1).z));
  }
  const transomPositions = [transomCenter.x, transomCenter.y, transomCenter.z], transomUvs = [.5, .5], transomIndices = [];
  transomPoints.forEach((point, index) => {
    transomPositions.push(point.x, point.y, point.z);
    transomUvs.push(index / 16, 0);
  });
  for (let index = 1; index <= 16; index++) transomIndices.push(0, index, index + 1);
  const transom = new THREE.BufferGeometry();
  transom.setAttribute('position', new THREE.Float32BufferAttribute(transomPositions, 3));
  transom.setAttribute('uv', new THREE.Float32BufferAttribute(transomUvs, 2));
  transom.setIndex(transomIndices);
  transom.computeVertexNormals();
  items.push({ material: 'wood', color: 0x5f4830, geometry: transom });

  const keel = [];
  for (let i = 2; i < stations - 2; i++) {
    const t = i / (stations - 1), [x, y] = sectionPoint(t, 0);
    keel.push([x, y - .012, station(t).z]);
  }
  items.push({ material: 'wood', color: 0x3a2c1c, geometry: tubeGeometry(keel, .052, 8) });

  for (let rib = 0; rib < 9; rib++) {
    const t = .08 + rib * .105, points = [];
    for (let j = 1; j <= 15; j++) {
      const angle = -Math.PI / 2 + Math.PI * j / 16;
      const [x, y] = sectionPoint(t, angle), normal = sectionNormal(t, angle);
      points.push([x - normal[0] * .052, y - normal[1] * .052, station(t).z]);
    }
    items.push({ material: 'wood', color: 0x574128, geometry: tubeGeometry(points, .021, 6, 20) });
  }

  for (const z of [-1.65, .55, 2.3]) {
    const t = (z - HULL.bow) / (HULL.stern - HULL.bow), { beam } = station(t);
    const half = beam * .84;
    items.push({ material: 'wood', color: 0x7f6039, geometry: boxGeometry([half * 2, .042, .18], [0, HULL.deck + .005, z]) });
    for (const side of [-1, 1]) items.push({ material: 'wood', color: 0x5b4529, geometry: boxGeometry([.07, .10, .08], [side * (half - .08), HULL.deck - .052, z]) });
  }

  for (const side of [-1, 1]) items.push({ material: 'wood', color: 0x9a7b4c, geometry: gridGeometry(22, 3, (i, j) => {
    const t = .25 + i / 21 * .5;
    const outer = sectionPoint(t, side * deckEdge(t))[0] * .975;
    const inner = side * .30;
    const x = THREE.MathUtils.lerp(outer, inner, j / 2);
    return [x, HULL.deck + .012 - .006 * (j / 2), station(t).z + i * 0];
  }) });

  const endDeck = (zFrom, zTo, rows = 9) => gridGeometry(rows, 5, (i, j) => {
    const z = THREE.MathUtils.lerp(zFrom, zTo, i / (rows - 1));
    const t = (z - HULL.bow) / (HULL.stern - HULL.bow);
    const outer = Math.max(Math.abs(sectionPoint(t, deckEdge(t))[0]) * .97, .1);
    return [THREE.MathUtils.lerp(-outer, outer, j / 4), HULL.deck + .01, z];
  });
  // 船首全封闭实心明敞木甲板（直抵乌篷前沿，人物立于舟首双脚稳踏木板，绝无镂空漏水！）
  items.push({ material: 'wood', color: 0x8f7044, geometry: endDeck(-3.92, canopy ? -.52 + shift : pole ? -.54 : -2.25, 14) });
  // 船首横向甲板木缝压条
  if (canopy || pole) {
    for (let zPlank = -3.45; zPlank <= -.75 + shift; zPlank += .34) {
      const t = (zPlank - HULL.bow) / (HULL.stern - HULL.bow);
      const half = Math.max(.12, Math.abs(sectionPoint(t, deckEdge(t))[0]) * .90);
      items.push({ material: 'wood', color: 0x5c442a, geometry: boxGeometry([half * 2, .008, .016], [0, HULL.deck + .015, zPlank]) });
    }
  }
  items.push({ material: 'wood', color: 0x8f7044, geometry: endDeck(aft ? .9 : canopy ? 2.22 : 1.45, 3.20, 9) });

  items.push({ material: 'wood', color: 0x4a3722, geometry: tubeGeometry([[0, -.28, -3.90], [0, .04, -4.03], [0, .32, -4.04], [0, .56, -3.98]], .046, 8) });
  items.push({ material: 'wood', color: 0x4a3722, geometry: tubeGeometry([[0, -.30, 3.20], [0, .05, 3.24], [0, .34, 3.20], [0, .54, 3.12]], .046, 8) });

  const coil = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.TorusGeometry(.115 - i * .014, .017, 6, 20);
    ring.rotateX(Math.PI / 2);
    ring.translate(0, .21 + i * .028, -3.55);
    coil.push(ring);
  }
  coil.push(tubeGeometry([[.02, .21, -3.62], [.1, .19, -3.3], [.18, .2, -3.05]], .014, 5, 12));
  items.push({ material: 'cloth', color: 0xb3a077, geometry: mergeGeometries(coil, false) });

  for (const [x, z] of [[.22, -3.5], [-.22, -3.45], [.2, 3.0], [-.2, 2.95]]) {
    items.push({ material: 'wood', color: 0x4d3a25, geometry: boxGeometry([.055, .09, .1], [x, HULL.deck + .05, z]) });
  }
  const potZ = aft ? 1.124 : canopy ? 2.32 : 1.62;

  items.push({ material: 'wood', color: 0x71563a, geometry: cylinderGeometry(.115, .095, .22, [.34, HULL.deck + .12, potZ]) });
  items.push({ material: 'metal', geometry: new THREE.TorusGeometry(.112, .008, 5, 16).rotateX(Math.PI / 2).translate(.34, HULL.deck + .18, potZ) });
  items.push({ material: 'bamboo', color: 0xa8985f, geometry: cylinderGeometry(.15, .125, .26, [-.3, HULL.deck + .14, potZ - .04], null, 14) });
  items.push({ material: 'bamboo', color: 0x8e7f4c, geometry: tubeGeometry([[-.44, HULL.deck + .26, potZ - .04], [-.3, HULL.deck + .4, potZ - .04], [-.16, HULL.deck + .26, potZ - .04]], .011, 5, 10) });
  return items;
}

function canopyItems(shift=0) {
  const items = [];
  const width = .58, base = .190, height = .83;
  const zFrom = -.52 + shift, zTo = 2.22 + shift;
  const archY = (x, z) => {
    const fraction = clamp01(Math.abs(x) / width);
    const sag = .014 * Math.abs(Math.sin((z - zFrom) / .34 * Math.PI));
    return base + height * Math.sqrt(Math.max(0, 1 - fraction * fraction)) - sag;
  };
  const cover = gridGeometry(26, 15, (i, j) => {
    const z = THREE.MathUtils.lerp(zFrom, zTo, i / 25);
    const x = THREE.MathUtils.lerp(-width, width, j / 14);
    return [x, archY(x, z), z];
  });
  const uv = cover.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.2, uv.getY(i) * 1.6);
  items.push({ material: 'bamboo', color: 0x9b8b5c, geometry: cover });

  for (let rib = 0; rib <= 7; rib++) {
    const z = THREE.MathUtils.lerp(zFrom, zTo, rib / 7), points = [];
    for (let j = 0; j <= 16; j++) {
      const x = THREE.MathUtils.lerp(-width, width, j / 16);
      points.push([x, archY(x, z) - .01, z]);
    }
    items.push({ material: 'bamboo', color: 0x6e6038, geometry: tubeGeometry(points, rib === 0 || rib === 7 ? .022 : .014, 6, 22) });
  }

  for (const xFraction of [-.86, -.45, 0, .45, .86]) {
    const points = [];
    for (let i = 0; i <= 24; i++) {
      const z = THREE.MathUtils.lerp(zFrom, zTo, i / 24), x = width * xFraction;
      points.push([x, archY(x, z) - .02, z]);
    }
    items.push({ material: 'bamboo', color: 0x7d6f42, geometry: tubeGeometry(points, .011, 5, 26) });
  }

  for (const side of [-1, 1]) {
    const points = [];
    for (let i = 0; i <= 20; i++) {
      const z = THREE.MathUtils.lerp(zFrom, zTo, i / 20);
      points.push([side * width, archY(side * width, z) + .012, z]);
    }
    items.push({ material: 'bamboo', color: 0x6a5d36, geometry: tubeGeometry(points, .017, 6, 22) });
  }

  for (const side of [-1, 1]) {
    const roll = new THREE.CylinderGeometry(.032, .032, .34, 8);
    roll.rotateZ(Math.PI / 2);
    roll.translate(side * .52, base + .05, zFrom + .02);
    items.push({ material: 'bamboo', color: 0x8b7c4c, geometry: roll });
  }
  return items;
}

function openItems(scull=false) {
  const items = [];
  if (scull) {
    // Half-round oarlock. Its centre is the invariant pivot of the stroke.
    items.push({material:'wood',color:0x61442a,geometry:boxGeometry([.092,.358,.102],[0,HULL.deck+.189,3.02])});
    items.push({material:'wood',color:0x9f7446,geometry:boxGeometry([.267,.061,.091],[0,HULL.deck+.361,3.02])});
    items.push({material:'metal',geometry:new THREE.TorusGeometry(.065,.012,6,18).translate(0,HULL.deck+.452,3.02)});
    return items;
  }
  items.push({ material: 'wood', color: 0x4f3b26, geometry: boxGeometry([.09, .62, .09], [0, HULL.deck + .31, 3.02]) });
  items.push({ material: 'wood', color: 0x5f4830, geometry: boxGeometry([.3, .07, .12], [0, HULL.deck + .58, 3.00]) });
  items.push({ material: 'cloth', color: 0xb3a077, geometry: tubeGeometry([[.14, HULL.deck + .58, 2.96], [0, HULL.deck + .62, 3.02], [-.14, HULL.deck + .58, 2.96]], .012, 5, 10) });
  items.push({ material: 'metal', geometry: new THREE.TorusGeometry(.055, .011, 5, 12).rotateY(Math.PI / 2).translate(.05, HULL.deck + .58, 3.00) });
  return items;
}

let hullTemplates = new Map();
function hullTemplate(materials, canopy, station='') {
  const key = (canopy ? 'covered' : 'open')+station;
  if (hullTemplates.has(key)) return hullTemplates.get(key);
  const group = new THREE.Group();
  group.name = canopy ? 'covered-fishing-boat' : 'open-fishing-boat';
  const items = hullItems(canopy, station);
  if (canopy) items.push(...canopyItems(station==='row' ? -1.32 : 0));
  if (!canopy || station==='row') items.push(...openItems(station==='row'));
  assemble(group, items, materials);
  hullTemplates.set(key, group);
  return group;
}

function limbGeometry(length, radiusTop, radiusBottom, segments = 12) {
  const points = [
    new THREE.Vector2(.0001, -length - .012),
    new THREE.Vector2(radiusBottom * .72, -length + .004),
    new THREE.Vector2(radiusBottom * 1.02, -length + .022),
    new THREE.Vector2(THREE.MathUtils.lerp(radiusBottom, radiusTop, .55), -length * .5),
    new THREE.Vector2(radiusTop, -.016),
    new THREE.Vector2(radiusTop * .68, .004),
    new THREE.Vector2(.0001, .012),
  ];
  return new THREE.LatheGeometry(points, segments);
}

function bodyGeometry(rings, segments = 16, openArc = null) {
  const positions = [], uvs = [], indices = [];
  const cols = openArc ? segments + 1 : segments;
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i];
    for (let j = 0; j < cols; j++) {
      const u = openArc ? j / segments : j / segments;
      const angle = openArc ? openArc[0] + u * openArc[1] : u * TAU;
      const cos = Math.cos(angle), sin = Math.sin(angle), power = ring.power ?? 2.15;
      const pleat = ring.pleat ? 1 + ring.pleat * Math.sin(angle * (ring.pleatFreq ?? 8) + (ring.pleatPhase ?? 0)) : 1;
      const rz = (sin < 0 ? ring.rzFront ?? ring.rz : ring.rzBack ?? ring.rz) * pleat;
      const rx = ring.rx * pleat;
      const x = (ring.x ?? 0) + rx * Math.sign(cos) * Math.pow(Math.abs(cos), 2 / power);
      const z = (ring.z ?? 0) + rz * Math.sign(sin) * Math.pow(Math.abs(sin), 2 / power);
      positions.push(x, ring.y, z);
      uvs.push(u, i / (rings.length - 1));
    }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < segments; j++) {
    const next = openArc ? j + 1 : (j + 1) % segments;
    const a = i * cols + j, b = (i + 1) * cols + j, c = i * cols + next, d = (i + 1) * cols + next;
    indices.push(a, b, c, c, b, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function handItems(mirror) {
  const side = mirror ? -1 : 1;
  const items = [];
  const palm = new THREE.SphereGeometry(1, 12, 9);
  palm.scale(.030, .052, .026);
  palm.translate(side * .052, 0, 0);
  items.push({ material: 'skin', color: 0xb98a63, geometry: palm });
  for (let finger = 0; finger < 4; finger++) {
    const y = -.036 + finger * .024;
    const path = [
      [side * .062, y, -.020],
      [side * .040, y, -.042],
      [side * .006, y, -.044],
      [-side * .020, y, -.030],
      [-side * .030, y, -.008],
    ];
    items.push({ material: 'skin', color: 0xb98a63, geometry: tubeGeometry(path, .0085, 5, 12) });
  }
  items.push({ material: 'skin', color: 0xb98a63, geometry: tubeGeometry([
    [side * .050, .030, -.012], [side * .020, .040, -.026], [-side * .010, .026, -.032],
  ], .0105, 5, 10) });
  return items;
}

function footGeometry() {
  const sole = new THREE.BoxGeometry(.088, .052, .235);
  sole.translate(0, -.026, .052);
  const heel = new THREE.SphereGeometry(1, 10, 8);
  heel.scale(.046, .05, .055);
  heel.translate(0, -.028, -.045);
  const arch = new THREE.SphereGeometry(1, 10, 8);
  arch.scale(.044, .038, .062);
  arch.translate(0, -.016, .055);
  const toes = new THREE.SphereGeometry(1, 10, 8);
  toes.scale(.044, .028, .045);
  toes.translate(0, -.028, .152);
  return mergeGeometries([sole, heel, arch, toes], false);
}

function buildSkinHead() {
  const items = [];
  // 精雕北宋舟子面部：饱满额颅、颧骨、收颌下巴与高鼻梁（面向骨架正前方 +Z，与脚尖及撑篙/摇橹朝向完全一致！）
  const faceLoft = bodyGeometry([
    { y: -.082, z: .018, rx: .042, rzFront: .046, rzBack: .052 },
    { y: -.054, z: .010, rx: .066, rzFront: .070, rzBack: .076 },
    { y: -.016, z: .004, rx: .082, rzFront: .086, rzBack: .086 },
    { y: .028, z: -.002, rx: .085, rzFront: .094, rzBack: .086 },
    { y: .072, z: -.008, rx: .074, rzFront: .084, rzBack: .072 },
    { y: .098, z: -.012, rx: .042, rzFront: .048, rzBack: .040 },
  ], 18);
  items.push({ material: 'skin', color: 0xbd8f67, geometry: faceLoft });
  // 鼻梁与鼻头（+Z 正前）
  items.push({ material: 'skin', color: 0xb4855d, geometry: tubeGeometry([
    [0, .018, .084], [0, -.004, .097], [0, -.020, .101], [0, -.028, .092],
  ], .012, 6, 8) });
  for (const side of [-1, 1]) {
    const eye = new THREE.SphereGeometry(.0115, 10, 8);
    eye.scale(1.35, .75, .52);
    eye.translate(side * .031, .004, .083);
    items.push({ material: 'cloth', color: 0x1e1815, geometry: eye });
    items.push({ material: 'cloth', color: 0x241d18, geometry: tubeGeometry([
      [side * .015, .024, .084], [side * .033, .029, .085], [side * .050, .022, .080],
    ], .0038, 5, 8) });
    const ear = new THREE.SphereGeometry(1, 10, 8);
    ear.scale(.014, .027, .020);
    ear.translate(side * .083, -.004, -.006);
    items.push({ material: 'skin', color: 0xb1835b, geometry: ear });
  }
  items.push({ material: 'cloth', color: 0x7a4c3c, geometry: tubeGeometry([
    [-.016, -.048, .082], [0, -.050, .086], [.016, -.048, .082],
  ], .0035, 5, 8) });
  const neck = new THREE.CylinderGeometry(.048, .055, .125, 12);
  neck.translate(0, -.126, -.004);
  items.push({ material: 'skin', color: 0xb1835b, geometry: neck });
  return items;
}

function buildHairAndHat() {
  const items = [];
  // 乌发包裹后脑与鬓角 + 脑后（-Z）青布束髻
  const hair = new THREE.SphereGeometry(1, 16, 12, 0, TAU, 0, Math.PI * .62);
  hair.scale(.089, .092, .098);
  hair.translate(0, .018, -.010);
  items.push({ material: 'cloth', color: 0x231f1c, geometry: hair });
  const bun = new THREE.SphereGeometry(1, 10, 8);
  bun.scale(.036, .034, .034);
  bun.translate(0, -.008, -.096);
  items.push({ material: 'cloth', color: 0x231f1c, geometry: bun });

  return items.concat(strawHat());
}

function strawHat() {
  const items = [];
  // 宋式弧面竹编斗笠（微曲笠身 + 竹圈笠沿 + 八道篾骨 + 笠顶宝珠 + 颌下系绳，稳扣眉骨上方 y=.022！）
  const hatPts = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const r = (1 - t) * .295 + .004;
    const y = Math.pow(t, .78) * .142 + Math.sin(t * Math.PI) * .018;
    hatPts.push(new THREE.Vector2(r, y));
  }
  const hat = new THREE.LatheGeometry(hatPts, 24);
  hat.translate(0, .022, .004);
  items.push({ material: 'straw', color: 0xc2ab70, geometry: hat });

  const brim = new THREE.TorusGeometry(.292, .0095, 6, 26);
  brim.rotateX(Math.PI / 2);
  brim.translate(0, .024, .004);
  items.push({ material: 'straw', color: 0x9c824a, geometry: brim });

  const finial = new THREE.ConeGeometry(.024, .036, 10);
  finial.translate(0, .172, .004);
  items.push({ material: 'straw', color: 0x8d7442, geometry: finial });

  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const cx = Math.cos(a), sz = Math.sin(a);
    items.push({ material: 'straw', color: 0x937a46, geometry: tubeGeometry([
      [cx * .02, .162, .004 + sz * .02],
      [cx * .16, .098, .004 + sz * .16],
      [cx * .288, .025, .004 + sz * .288],
    ], .004, 4, 8) });
  }

  // 颌下竹笠系绳（顺两颊外侧绕过下颌底 +Z，绝不穿模嘴唇！）
  items.push({ material: 'cloth', color: 0x625036, geometry: tubeGeometry([
    [-.086, .024, .012], [-.072, -.054, .045], [0, -.092, .062], [.072, -.054, .045], [.086, .024, .012],
  ], .0032, 4, 12) });
  return items;
}

function poleItems() {
  const items = [];
  const length = 3.6;
  const shaft = new THREE.CylinderGeometry(.024, .030, length, 10);
  shaft.translate(0, length / 2, 0);
  items.push({ material: 'bamboo', color: 0xa79457, geometry: shaft });
  const tip = new THREE.ConeGeometry(.028, .12, 8);
  tip.rotateX(Math.PI);
  tip.translate(0, .02, 0);
  items.push({ material: 'metal', geometry: tip });
  for (const y of [.5, 1.4, 2.6]) {
    const band = new THREE.TorusGeometry(.029, .007, 5, 12);
    band.rotateX(Math.PI / 2);
    band.translate(0, y, 0);
    items.push({ material: 'cloth', color: 0x6b5733, geometry: band });
  }
  return items;
}

function oarGeometry(length) {
  const items = [];
  const shaft = new THREE.CylinderGeometry(.026, .034, length, 10);
  shaft.translate(0, length / 2, 0);
  items.push({ material: 'wood', color: 0x7b5f3d, geometry: shaft });
  const blade = new THREE.BoxGeometry(.105, .62, .022);
  blade.translate(0, .30, 0);
  items.push({ material: 'wood', color: 0x6a4f32, geometry: blade });
  const collar = new THREE.TorusGeometry(.036, .009, 5, 12);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 3.02, 0);
  items.push({ material: 'cloth', color: 0x6b5733, geometry: collar });
  items.push({ material: 'wood', color: 0x533d26, geometry: cylinderGeometry(.032, .032, .24, [0, length - .06, 0]) });
  return items;
}

function buildCrew(materials, action, city) {
  const root = new THREE.Group();
  root.name = 'boat-crew';
  const parts = new Map();
  const group = (name, parent, position, rotationY = 0) => {
    const node = new THREE.Group();
    node.name = name;
    if (position) node.position.set(...position);
    if (rotationY) node.rotation.y = rotationY;
    parent.add(node);
    return node;
  };
  const push = (parent, items) => {
    if (!parts.has(parent)) parts.set(parent, []);
    parts.get(parent).push(...items);
  };

  const hips = group('rig-hips', root, [0, 1.06, -2.0]);
  const torso = group('rig-torso', hips, [0, .10, 0]);
  const neck = group('rig-neck', torso, [0, .54, 0]);
  const head = group('rig-head', neck, [0, .06, 0]);

  if (city) {
    // 宋代舟子短褐下摆衣裾（外展叠压宽口裤臀，彻底消除圆筒感）
    push(hips, [{ material: 'cloth', color: 0x3b494e, geometry: bodyGeometry([
      { y: -.28, rx: .228, rzFront: .168, rzBack: .176, pleat: .035, pleatFreq: 8 },
      { y: -.14, rx: .202, rzFront: .150, rzBack: .156, pleat: .025, pleatFreq: 8 },
      { y: -.02, rx: .174, rzFront: .128, rzBack: .132 },
      { y: .08, rx: .154, rzFront: .112, rzBack: .116 },
    ], 18) }]);

    // 宋式交领右衽短褐上衣（骨架默认正前方 +Z）
    const jacket = bodyGeometry([
      { y: -.16, rx: .212, rzFront: .162, rzBack: .156, pleat: .025, pleatFreq: 8 },
      { y: -.05, rx: .188, rzFront: .142, rzBack: .138 },
      { y: .05, rx: .168, rzFront: .126, rzBack: .124 },
      { y: .17, rx: .170, rzFront: .124, rzBack: .122 },
      { y: .29, rx: .188, rzFront: .132, rzBack: .128 },
      { y: .37, rx: .190, rzFront: .128, rzBack: .122 },
      { y: .43, rx: .168, rzFront: .110, rzBack: .106 },
      { y: .47, rx: .108, rzFront: .088, rzBack: .084 },
    ], 18);
    push(torso, [{ material: 'cloth', color: 0x3a5258, geometry: jacket }]);
    push(torso, [
      // 素白中单内领（+Z 正前 V 字微露）
      { material: 'cloth', color: 0xebe5d4, geometry: tubeGeometry([
        [-.068, .475, .062], [-.030, .41, .118], [.010, .34, .138],
      ], .014, 6, 10) },
      { material: 'cloth', color: 0xebe5d4, geometry: tubeGeometry([
        [.068, .475, .060], [.028, .41, .116], [-.006, .355, .134],
      ], .013, 6, 10) },
      // 右衽斜大襟深色滚边（左肩 -X 斜向右侧腰际 +X，全程贴合 +Z 前胸外侧）
      { material: 'cloth', color: 0x24363c, geometry: tubeGeometry([
        [-.084, .462, .072], [-.032, .37, .136], [.028, .24, .146], [.082, .09, .142], [.132, -.04, .130],
      ], .016, 6, 14) },
      { material: 'cloth', color: 0x24363c, geometry: tubeGeometry([
        [.084, .462, .070], [.036, .38, .132], [.002, .31, .142],
      ], .014, 6, 8) },
      // 束腰布带 + 腰前结扣 + 双垂带（+Z 正前）
      { material: 'cloth', color: 0x8e774e, geometry: bodyGeometry([
        { y: -.092, rx: .194, rzFront: .148, rzBack: .146 },
        { y: -.030, rx: .196, rzFront: .150, rzBack: .148 },
      ], 16) },
      { material: 'cloth', color: 0x7a6540, geometry: tubeGeometry([
        [.028, -.06, .152], [.048, -.18, .160], [.062, -.28, .152],
      ], .012, 5, 8) },
      { material: 'cloth', color: 0x7a6540, geometry: tubeGeometry([
        [.004, -.06, .154], [.012, -.17, .162], [.018, -.25, .154],
      ], .011, 5, 8) },
      // 三层叠叶棕榈蓑衣披肩（+Z 前胸敞口露出交领内衫，双肩与 -Z 背部层叠垂穗）
      { material: 'straw', color: 0x8f7a49, geometry: bodyGeometry([
        { y: .06, rx: .275, rz: .208, pleat: .065, pleatFreq: 16, pleatPhase: 0 },
        { y: .22, rx: .232, rz: .172, pleat: .025, pleatFreq: 16, pleatPhase: 0 },
      ], 20, [.68 * Math.PI, 1.64 * Math.PI]) },
      { material: 'straw', color: 0x9c8652, geometry: bodyGeometry([
        { y: .19, rx: .258, rz: .194, pleat: .062, pleatFreq: 16, pleatPhase: 1.1 },
        { y: .34, rx: .215, rz: .156, pleat: .022, pleatFreq: 16, pleatPhase: 1.1 },
      ], 20, [.68 * Math.PI, 1.64 * Math.PI]) },
      { material: 'straw', color: 0xa8925c, geometry: bodyGeometry([
        { y: .31, rx: .235, rz: .174, pleat: .058, pleatFreq: 16, pleatPhase: 2.2 },
        { y: .45, rx: .132, rz: .102, pleat: .018, pleatFreq: 16, pleatPhase: 2.2 },
      ], 20, [.68 * Math.PI, 1.64 * Math.PI]) },
    ]);

    push(head, buildSkinHead());
    push(head, buildHairAndHat());
  }

  const shoulders = [];
  for (const side of [-1, 1]) {
    const shoulder = group(side < 0 ? 'rig-shoulder-l' : 'rig-shoulder-r', torso, [side * .180, .42, 0]);
    const upper = group(side < 0 ? 'rig-upper-l' : 'rig-upper-r', shoulder, [0, 0, 0]);
    // 宋式宽松衣袖 + 肘部挽袖褶圈（保留骨骼长度 .285）
    if (city) push(upper, [
      { material: 'cloth', color: 0x3a5258, geometry: bodyGeometry([
        { y: -.265, rx: .064, rz: .064, pleat: .04, pleatFreq: 6 },
        { y: -.150, rx: .080, rz: .080, pleat: .035, pleatFreq: 6 },
        { y: -.045, rx: .072, rz: .072 },
        { y: .012, rx: .058, rz: .058 },
      ], 12) },
      { material: 'cloth', color: 0x2e4348, geometry: cylinderGeometry(.068, .064, .042, [0, -.265, 0]) },
    ]);
    const fore = group(side < 0 ? 'rig-fore-l' : 'rig-fore-r', upper, [0, -.285, 0]);
    if (city) push(fore, [
      { material: 'cloth', color: 0xe6e0cf, geometry: cylinderGeometry(.052, .048, .048, [0, -.022, 0]) },
      { material: 'skin', color: 0xb6885f, geometry: limbGeometry(.215, .045, .031).translate(0, -.042, 0) },
      { material: 'cloth', color: 0x7e6844, geometry: cylinderGeometry(.041, .038, .052, [0, -.185, 0]) },
    ]);
    shoulders.push({ side, shoulder, upper, fore });
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const thigh = group(side < 0 ? 'rig-thigh-l' : 'rig-thigh-r', hips, [side * .095, -.02, 0]);
    // 宽松褶皱宋式裈裤大腿（保留骨骼长度 .45）
    if (city) push(thigh, [{ material: 'cloth', color: 0x454a44, geometry: bodyGeometry([
      { y: -.44, rx: .074, rz: .074, pleat: .035, pleatFreq: 6 },
      { y: -.24, rx: .098, rz: .098, pleat: .030, pleatFreq: 6 },
      { y: -.04, rx: .106, rz: .106 },
      { y: .02, rx: .096, rz: .096 },
    ], 12) }]);
    const shin = group(side < 0 ? 'rig-shin-l' : 'rig-shin-r', thigh, [0, -.45, 0]);
    // 膝下收口 + 素白麻布行缠绑腿（保留骨骼长度 .44）
    if (city) push(shin, [
      { material: 'cloth', color: 0x3b403a, geometry: bodyGeometry([
        { y: -.11, rx: .062, rz: .062, pleat: .03, pleatFreq: 6 },
        { y: -.01, rx: .072, rz: .072 },
      ], 12) },
      { material: 'cloth', color: 0xded6c2, geometry: bodyGeometry([
        { y: -.36, rx: .042, rz: .042, pleat: .02, pleatFreq: 8 },
        { y: -.23, rx: .052, rz: .052, pleat: .02, pleatFreq: 8 },
        { y: -.10, rx: .059, rz: .059, pleat: .02, pleatFreq: 8 },
      ], 12) },
      { material: 'skin', color: 0xb6885f, geometry: limbGeometry(.095, .041, .035).translate(0, -.35, 0) },
    ]);
    const foot = group(side < 0 ? 'rig-foot-l' : 'rig-foot-r', shin, [0, -.44, 0]);
    if (city) {
      push(foot, [{ material: 'cloth', color: 0x39342d, geometry: footGeometry() }]);
      const sandal = new THREE.BoxGeometry(.098, .016, .225);
      sandal.translate(0, -.052, .052);
      push(foot, [{ material: 'straw', color: 0xaa955e, geometry: sandal }]);
    }
    legs.push({ side, thigh, shin, foot });
  }

  const rig = { root, hips, torso, neck, head, shoulders, legs, pole: null, oar: null, hands: [], action };

  if (action === 'pole') {
    const pole = group('rig-pole', root, [0, 0, 0]);
    push(pole, poleItems());
    rig.pole = pole;
    for (const [index, distance] of [2.30, 2.02].entries()) {
      const hand = group(index === 0 ? 'rig-hand-upper' : 'rig-hand-lower', pole, [0, distance, 0]);
      if (city) push(hand, handItems(index === 1));
      rig.hands.push({ node: hand, distance, mirror: index === 1 });
    }
  }
  if (action === 'row') {
    const oar = group('rig-oar', root, [0, 0, 0]);
    push(oar, oarGeometry(3.6));
    rig.oar = oar;
    for (const [index, distance] of (city ? [.14, .46] : [.035, .17]).entries()) {
      const hand = group(index === 0 ? 'rig-hand-upper' : 'rig-hand-lower', oar, [0, 3.6 - distance, 0]);
      if (city) push(hand, handItems(index === 0));
      rig.hands.push({ node: hand, distance: 3.6 - distance, mirror: index === 0 });
    }
  }
  if (action === 'idle') {
    for (const shoulder of shoulders) {
      const hand = group(shoulder.side < 0 ? 'rig-hand-l' : 'rig-hand-r', shoulder.fore, [0, -.255, 0]);
      if (city) push(hand, handItems(shoulder.side > 0));
    }
  }

  for (const [parent, items] of parts) assemble(parent, items, materials);
  return { root, rig };
}

function handPose(turn, poleDirection, inward) {
  return { direction: poleDirection.clone(), inward: inward.clone() };
}

const IK = {
  solve(origin, target, lengthA, lengthB, hint) {
    const delta = target.clone().sub(origin);
    let distance = delta.length();
    const maximum = lengthA + lengthB - 1e-3, minimum = Math.abs(lengthA - lengthB) + 1e-3;
    distance = THREE.MathUtils.clamp(distance, minimum, maximum);
    const direction = delta.normalize();
    const along = (lengthA * lengthA - lengthB * lengthB + distance * distance) / (2 * distance);
    const height = Math.sqrt(Math.max(0, lengthA * lengthA - along * along));
    let perpendicular = hint.clone().sub(direction.clone().multiplyScalar(hint.dot(direction)));
    if (perpendicular.lengthSq() < 1e-8) perpendicular = new THREE.Vector3(0, 0, 1).sub(direction.clone().multiplyScalar(direction.z));
    perpendicular.normalize();
    return {
      mid: origin.clone().add(direction.clone().multiplyScalar(along)).add(perpendicular.multiplyScalar(height)),
      end: origin.clone().add(direction.clone().multiplyScalar(distance)),
    };
  },
};

function aimFrom(parentQuaternionInverse, node, fromWorld, toWorld, parentPosition) {
  const localDirection = toWorld.clone().sub(fromWorld).normalize().applyQuaternion(parentQuaternionInverse);
  node.quaternion.setFromUnitVectors(DOWN, localDirection);
}

export function placeLegs(rig, root, ankleTargets, yaw, hints) {
  rig.ankles = ankleTargets;
  if (rig.boatman) return;
  const rootQuaternion = new THREE.Quaternion();
  rig.root.getWorldQuaternion(rootQuaternion);
  const desired = rootQuaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)));
  for (const [index, leg] of rig.legs.entries()) {
    const target = rig.root.localToWorld(ankleTargets[index].clone());
    const hint = hints[index].clone().applyQuaternion(rootQuaternion);
    const hipWorld = new THREE.Vector3();
    leg.thigh.getWorldPosition(hipWorld);
    const solved = IK.solve(hipWorld, target, .45, .44, hint);
    const hipsQuaternionInverse = new THREE.Quaternion();
    rig.hips.getWorldQuaternion(hipsQuaternionInverse).invert();
    aimFrom(hipsQuaternionInverse, leg.thigh, hipWorld, solved.mid);
    leg.thigh.updateWorldMatrix(false, true);
    const elbowWorld = new THREE.Vector3();
    leg.shin.getWorldPosition(elbowWorld);
    const thighQuaternionInverse = new THREE.Quaternion();
    leg.thigh.getWorldQuaternion(thighQuaternionInverse).invert();
    aimFrom(thighQuaternionInverse, leg.shin, elbowWorld, solved.end);
    leg.shin.updateWorldMatrix(false, true);
    const shinQuaternionInverse = new THREE.Quaternion();
    leg.shin.getWorldQuaternion(shinQuaternionInverse).invert();
    leg.foot.quaternion.copy(shinQuaternionInverse).multiply(desired);
  }
}

export function placeArms(rig, wristTargets, hints) {
  if (rig.boatman) return;
  const rootQuaternion = new THREE.Quaternion();
  rig.root.getWorldQuaternion(rootQuaternion);
  for (const [index, arm] of rig.shoulders.entries()) {
    const target = wristTargets[index];
    const hint = hints[index].clone().applyQuaternion(rootQuaternion);
    const shoulderWorld = new THREE.Vector3(), forearmEnd = new THREE.Vector3();
    arm.upper.getWorldPosition(shoulderWorld);
    const solved = IK.solve(shoulderWorld, target, .285, .255, hint);
    const torsoQuaternionInverse = new THREE.Quaternion();
    rig.torso.getWorldQuaternion(torsoQuaternionInverse).invert();
    const localDirection = solved.mid.clone().sub(shoulderWorld).normalize().applyQuaternion(torsoQuaternionInverse);
    arm.upper.quaternion.setFromUnitVectors(DOWN, localDirection);
    arm.upper.updateWorldMatrix(false, true);
    arm.fore.getWorldPosition(forearmEnd);
    const upperQuaternionInverse = new THREE.Quaternion();
    arm.upper.getWorldQuaternion(upperQuaternionInverse).invert();
    const foreDirection = solved.end.clone().sub(forearmEnd).normalize().applyQuaternion(upperQuaternionInverse);
    arm.fore.quaternion.setFromUnitVectors(DOWN, foreDirection);
    arm.fore.updateWorldMatrix(false, true);
  }
}

export function poseTorso(rig, { hips, yaw, lean, twist, roll, neckPitch, neckYaw }) {
  rig.hips.position.copy(hips);
  rig.hips.rotation.set(0, yaw, roll ?? 0);
  rig.torso.rotation.set(lean, twist ?? 0, 0);
  rig.neck.rotation.set(neckPitch ?? 0, neckYaw ?? 0, 0);
  rig.root.updateMatrixWorld(true);
}

function placePole(rig, tip, handMid) {
  const direction = handMid.clone().sub(tip).normalize();
  rig.pole.position.copy(tip);
  rig.pole.quaternion.setFromUnitVectors(UP, direction);
  rig.pole.updateWorldMatrix(true, true);
}

function poleGripPoint(rig, distance) {
  return new THREE.Vector3(0, distance, 0).applyMatrix4(rig.pole.matrixWorld);
}

function animatePole(state, travel, speed, time) {
  const { rig, boat } = state;
  const factor=boat.userData.canalShuttle || boat.userData.ferrySpeed ? 1/boat.scale.x : 1;
  const distancePerCycle = Math.max(speed, .35) * CYCLE_POLE * factor;
  const phase = modulo(travel * factor / distancePerCycle + (boat.userData.strokeOffset ?? 0));
  const power = phase < POWER_SHARE;
  const progress = power ? phase / POWER_SHARE : (phase - POWER_SHARE) / (1 - POWER_SHARE);
  const bodyZ = power ? THREE.MathUtils.lerp(-2.05, -.85, progress) : THREE.MathUtils.lerp(-.85, -2.05, progress);
  const bodyX = .46;
  const push = Math.sin(Math.PI * clamp01(progress));
  const tipStartZ = -3.92;
  const tipEndZ = tipStartZ + distancePerCycle * POWER_SHARE;
  const tipZ = power ? THREE.MathUtils.lerp(tipStartZ, tipEndZ, progress) : THREE.MathUtils.lerp(tipEndZ, tipStartZ, smooth01(progress));
  const tipLift = power ? 0 : 1.05 * Math.sin(Math.PI * progress);
  const tip = new THREE.Vector3(1.30 + .03 * Math.sin(time * .9), -.55 + tipLift, tipZ);
  const handMid = new THREE.Vector3(.58, 1.19 + .02 * Math.sin(time * 1.3), bodyZ - .30);
  placePole(rig, tip, handMid);
  // Hands slide along the bamboo as the tip travels, without stretching
  // the hull-local grip past the end of the 3.6 m pole.
  const centre = Math.min(3.37, handMid.distanceTo(tip));
  for (const [i, hand] of rig.hands.entries()) {
    hand.distance = centre + (i ? -.124 : .124);
    hand.node.position.y = hand.distance;
  }

  poseTorso(rig, {
    hips: new THREE.Vector3(bodyX, HULL.deck + .90 - .022 * push, bodyZ),
    yaw: Math.PI,
    lean: .10 + .14 * push,
    twist: -.06,
    roll: .012 * Math.sin(time * 1.1),
    neckPitch: .12 + .10 * push,
    neckYaw: -.04,
  });

  const stride = .5, walkTravel = 1.2, stepCycle = walkTravel / stride;
  const walked = power ? progress : 1 - progress;
  const stepPhase = walked * stepCycle;
  const ankles = [], hints = [];
  for (let index = 0; index < 2; index++) {
    const legPhase = modulo(stepPhase + index * .5);
    let relative, lift = 0;
    if (legPhase < .6) relative = .30 * stride - stride * legPhase;
    else {
      const swing = (legPhase - .6) / .4;
      relative = -.30 * stride + .60 * stride * smooth01(swing);
      lift = .075 * Math.sin(Math.PI * swing);
    }
    ankles.push(new THREE.Vector3(bodyX + (index ? -.095 : .095), HULL.deck + .075 + lift, bodyZ + relative));
    hints.push(new THREE.Vector3(0, 0, -1));
  }
  placeLegs(rig, rig.root, ankles, Math.PI, hints);

  rig.root.updateMatrixWorld(true);
  const wristTargets = [], armHints = [];
  const rootQuaternion = new THREE.Quaternion();
  rig.root.getWorldQuaternion(rootQuaternion);
  const axis = new THREE.Vector3().subVectors(handMid, tip).normalize().applyQuaternion(rootQuaternion);
  const bodyWorld = rig.root.localToWorld(new THREE.Vector3(bodyX, 1.0, bodyZ));
  for (const hand of rig.hands) {
    const grip = poleGripPoint(rig, hand.distance);
    const outward = new THREE.Vector3().crossVectors(axis, UP).normalize();
    if (outward.dot(bodyWorld.clone().sub(grip)) < 0) outward.negate();
    wristTargets.push(grip.clone().add(outward.multiplyScalar(.052)));
    armHints.push(new THREE.Vector3(0, -.2, 1));
  }
  placeArms(rig, wristTargets, armHints);
  updateWaterRing(state, tip);
}

function animateRow(state, travel, speed, time) {
  const { rig, boat } = state;
  const distancePerCycle = Math.max(speed, .35) * CYCLE_ROW;
  const phase = modulo(travel / distancePerCycle);
  const angle = TAU * phase;
  const bodyX = .062 * Math.sin(angle);
  const bodyZ = 1.623;
  const lean = .12 + .035 * Math.cos(angle * 2);
  poseTorso(rig, {
    hips: new THREE.Vector3(bodyX, HULL.deck + .86, bodyZ),
    yaw: 0,
    lean,
    twist: .10 * Math.sin(angle),
    roll: .02 * Math.sin(angle),
    neckPitch: .22,
    neckYaw: -.1 + .06 * Math.sin(angle),
  });

  const handle = new THREE.Vector3(.226 * Math.sin(angle), 1.31 + .044 * Math.cos(angle * 2), 1.814);
  const pivot = new THREE.Vector3(0, .58, 3.02);
  const blade = pivot.clone().add(pivot.clone().sub(handle).multiplyScalar(1.72));
  const shaft = handle.clone().sub(blade);
  const shaftLength = 3.6;
  const direction = shaft.clone().normalize();
  rig.oar.position.copy(blade);
  rig.oar.quaternion.setFromUnitVectors(UP, direction);
  rig.oar.rotateY(.42 * Math.sin(angle));
  rig.oar.scale.set(1, shaft.length() / shaftLength, 1);
  rig.oar.updateWorldMatrix(true, true);

  rig.root.updateMatrixWorld(true);
  const wristTargets = [], armHints = [];
  const bodyWorld = rig.root.localToWorld(new THREE.Vector3(bodyX, 1.1, bodyZ));
  for (const hand of rig.hands) {
    const grip = new THREE.Vector3(0, hand.distance, 0).applyMatrix4(rig.oar.matrixWorld);
    const toward = bodyWorld.clone().sub(grip).normalize();
    wristTargets.push(grip.clone().add(toward.multiplyScalar(.05)));
    armHints.push(new THREE.Vector3(0, -.1, 1));
  }
  placeArms(rig, wristTargets, armHints);

  const ankles = [
    new THREE.Vector3(-.143, HULL.deck + .075, bodyZ + .18),
    new THREE.Vector3(.143, HULL.deck + .075, bodyZ - .066),
  ];
  placeLegs(rig, rig.root, ankles, 0, [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1)]);
  updateWaterRing(state, blade);
}

function animateIdle(state, travel, speed, time) {
  const { rig } = state;
  const sway = Math.sin(time * .55), shift = Math.sin(time * .31);
  const bodyZ = -1.85;
  poseTorso(rig, {
    hips: new THREE.Vector3(.42 + .012 * shift, HULL.deck + .90, bodyZ),
    yaw: Math.PI,
    lean: .02 + .012 * sway,
    twist: .05 * shift,
    roll: .014 * shift,
    neckPitch: -.02 + .035 * Math.sin(time * .43),
    neckYaw: .16 * Math.sin(time * .37),
  });
  const ankles = [
    new THREE.Vector3(.42 + .075, HULL.deck + .075, bodyZ - .06),
    new THREE.Vector3(.42 - .075, HULL.deck + .075, bodyZ + .06),
  ];
  placeLegs(rig, rig.root, ankles, Math.PI, [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, -1)]);
  rig.root.updateMatrixWorld(true);
  const wristTargets = [], armHints = [];
  for (const [index, arm] of rig.shoulders.entries()) {
    const target = rig.root.localToWorld(new THREE.Vector3(.42 + arm.side * -.20, 1.00 + .012 * Math.sin(time * .7 + index), bodyZ - .14));
    wristTargets.push(target);
    armHints.push(new THREE.Vector3(arm.side * .5, -.1, -.4));
  }
  placeArms(rig, wristTargets, armHints);
  if (state.ring) state.ring.visible = false;
}

function updateWaterRing(state, localPoint) {
  const ring = state.ring;
  if (!ring || !localPoint) return;
  // tip / blade 已位于 boat 局部坐标系，严禁再做 worldToLocal 二次反变换（否则涟漪环会被甩飞至数公里外高空！）
  if (localPoint.y > -.2) { ring.visible = false; return; }
  ring.visible = true;
  const waterY = -.25;
  ring.position.set(localPoint.x, waterY + .012, localPoint.z);
  const scale = .34 + .06 * Math.sin(state.clock * 3.1);
  ring.scale.set(scale, scale, scale);
  ring.material.opacity = .22 + .08 * Math.sin(state.clock * 2.3);
}

function bindRig(crew, action) {
  const find = name => {
    const node = crew.getObjectByName(name);
    if (!node) throw new Error(`船夫骨架缺少 ${name}`);
    return node;
  };
  const shoulders = [-1, 1].map(side => {
    const suffix = side < 0 ? 'l' : 'r';
    return { side, upper: find(`rig-upper-${suffix}`), fore: find(`rig-fore-${suffix}`) };
  });
  const legs = [-1, 1].map(side => {
    const suffix = side < 0 ? 'l' : 'r';
    return { side, thigh: find(`rig-thigh-${suffix}`), shin: find(`rig-shin-${suffix}`), foot: find(`rig-foot-${suffix}`) };
  });
  const hands = [];
  for (const name of ['rig-hand-upper', 'rig-hand-lower']) {
    const node = crew.getObjectByName(name);
    if (node) hands.push({ node, distance: node.position.y });
  }
  return {
    root: crew, action,
    hips: find('rig-hips'), torso: find('rig-torso'), neck: find('rig-neck'), head: find('rig-head'),
    shoulders, legs, hands,
    pole: action === 'pole' ? find('rig-pole') : null,
    oar: action === 'row' ? find('rig-oar') : null,
  };
}

const crewTemplates = new Map();
function crewTemplate(materials, action, city = false) {
  const key = (city ? 'river-' : 'skiff-') + action;
  if (!crewTemplates.has(key)) crewTemplates.set(key, buildCrew(materials, action, city).root);
  return crewTemplates.get(key);
}

let boatmanHat;
function hatTemplate(materials) {
  if (!boatmanHat) {
    boatmanHat = new THREE.Group();
    assemble(boatmanHat, strawHat(), materials);
  }
  return boatmanHat;
}

export function cityHull(materials, canopy, station) {
  return hullTemplate(materials,canopy,station).clone(true);
}

export function cityRig(materials, action) {
  return bindRig(crewTemplate(materials,action,true).clone(true),action);
}

const ANIMATORS = { pole: animatePole, row: animateRow, idle: animateIdle };
const animatorOf = action => ANIMATORS[action] ?? ANIMATORS.idle;

export const BOAT_ACTIONS = Object.freeze(['pole', 'row', 'idle']);

let sailMaterial = null;
let cachedSailRigTemplate = null;
let cachedWaterRingGeo = null;
function getSailRigTemplate(materials) {
  if (cachedSailRigTemplate) return cachedSailRigTemplate;
  if (!sailMaterial) {
    sailMaterial = createBoatSailTSLMaterial(materials);
  }
  const rigging = new THREE.Group();
  rigging.name = 'boat-sail-rig';
  assemble(rigging, [
    { material: 'wood', color: 0x6c5235, geometry: cylinderGeometry(.05, .07, 4.6, [0, 2.55, -1.35], null, 8) },
    { material: 'wood', color: 0x745939, geometry: cylinderGeometry(.035, .035, 2.6, [0, 1.05, -1.35], [0, 0, Math.PI / 2], 6) },
    { material: 'wood', color: 0x574128, geometry: cylinderGeometry(.012, .012, 3.6, [0, 1.9, -2.65], [-.55, 0, 0], 4) },
  ], materials);
  const sailGeometry = new THREE.PlaneGeometry(2.3, 3.1, 6, 6);
  const position = sailGeometry.attributes.position;
  for (let index = 0; index < position.count; index++) {
    const x = position.getX(index), y = position.getY(index);
    position.setZ(index, Math.cos(x / 1.15 * Math.PI * .5) * .28 + (y + 1.55) * .015);
  }
  sailGeometry.computeVertexNormals();
  const sail = new THREE.Mesh(sailGeometry, sailMaterial);
  sail.position.set(0, 2.72, -1.33);
  sail.castShadow = true;
  rigging.add(sail);
  cachedSailRigTemplate = rigging;
  return cachedSailRigTemplate;
}

function addSailRig(boat, materials) {
  const rigging = getSailRigTemplate(materials).clone(true);
  boat.add(rigging);
  return rigging;
}

export function createBoat(materials, { canopy = true, action = 'pole', sail = false } = {}) {
  const boat = hullTemplate(materials, canopy && action !== 'row').clone(true);
  boat.name = 'fishing-boat';
  const crew = crewTemplate(materials, action).clone(true);
  boat.add(crew);
  const rig = bindRig(crew, action);
  rig.action = action;
  boat.userData.hasSail = Boolean(sail);
  boat.userData.skiffCover=Boolean(canopy&&action!=='row');
  boat.userData.skipCrewAtDistance=false;
  if (sail) addSailRig(boat, materials);

  if (!cachedWaterRingGeo) cachedWaterRingGeo = new THREE.RingGeometry(.24, .34, 22);
  const ring = new THREE.Mesh(cachedWaterRingGeo, materials.water.clone());
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  ring.name='pole-surface-ripple';
  boat.add(ring);

  const state = { boat, crew, rig, ring, clock: 0 };
  boat.userData.action = action;
  boat.userData.rig = rig;
  boat.userData.travel = 0;
  boat.userData.animate = (elapsed, viewer = null) => {
    if (boat.userData.skipCrewAtDistance || (viewer && viewer.distanceToSquared(boat.position) > 165*165)) {
      crew.visible = false;
      if (ring) ring.visible = false;
      return;
    }
    if (!rig.boatman && typeof window !== 'undefined') {
      const entry = loadBoatman();
      if (!entry) {
        crew.visible = ring.visible = false;
        return;
      }
      bindBoatman(rig, entry, hatTemplate(materials).clone(true));
    }
    crew.visible = true;
    state.clock = elapsed;
    const speed = boat.userData.ferrySpeed ?? boat.userData.speed ?? 0;
    const travel = boat.userData.travel ?? 0;
    animatorOf(action)(state, travel, speed, elapsed);
    rig.boatman?.(viewer?.distanceToSquared(boat.position) ?? 0);
  };
  return boat;
}


