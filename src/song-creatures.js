import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hillsideGoat } from './world/farm-animals.js';
import { riverKoi } from './world/river-koi.js';
import {
  bakeProceduralHumanWalkMorphs,
  createSongCrowdPBRTextures,
  registerPooledWorldHuman,
  registerDistanceCulledFigure,
} from './instanced-morph-pipeline.js';
import {
  normalizeSongHumanParams,
  buildParametricSongFigure,
  buildParametricSongWalker,
  getSongHumanPBRMaterials,
} from './song-human-parametric.js';

export {
  normalizeSongHumanParams,
  buildParametricSongFigure,
  buildParametricSongWalker,
  getSongHumanPBRMaterials,
};

const TAU = Math.PI * 2;
let activeSegmentScale = 1.0;
const scaleSegs = (n, minVal = 4) => (activeSegmentScale >= 0.99 ? n : Math.max(minVal, Math.round(n * activeSegmentScale)));

function ensureAttributes(geometry, colorHex = 0xffffff, shadeFn = null) {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  if (!nonIndexed.attributes.normal) nonIndexed.computeVertexNormals();
  const pos = nonIndexed.attributes.position;
  const count = pos.count;
  if (!nonIndexed.attributes.uv) {
    nonIndexed.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
  }
  const base = new THREE.Color(colorHex);
  const colors = new Float32Array(count * 3);
  const temp = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const factor = shadeFn ? shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i), i) : 1;
    temp.copy(base).multiplyScalar(factor);
    colors[i * 3] = temp.r;
    colors[i * 3 + 1] = temp.g;
    colors[i * 3 + 2] = temp.b;
  }
  nonIndexed.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.dispose();
  return nonIndexed;
}

function joinParts(parts) {
  const valid = parts.filter(Boolean);
  const merged = mergeGeometries(valid, false);
  valid.forEach(part => part.dispose());
  return merged;
}

// 环形截面放样（支持前后不对称胸背轮廓、衣褶起伏、开口弧段与俯仰倾角）
function loftRings(rings, segments = 18, colorHex = 0xffffff, shadeFn = null, arcRange = [0, TAU]) {
  segments = scaleSegs(segments, 5);
  const [arcStart, arcEnd] = arcRange;
  const closed = Math.abs(arcEnd - arcStart - TAU) < 1e-4;
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const cx = ring.x ?? 0;
    const cy = ring.y ?? 0;
    const cz = ring.z ?? 0;
    const rx = Math.max(1e-4, ring.rx ?? 0.1);
    const ry = ring.ry ?? 0;
    const rzFront = Math.max(1e-4, ring.rzFront ?? ring.rz ?? rx);
    const rzBack = Math.max(1e-4, ring.rzBack ?? ring.rz ?? rx);
    const pleatAmp = ring.pleat ?? 0;
    const pleatFreq = ring.pleatFreq ?? 10;
    const pitch = ring.pitch ?? 0;
    const roll = ring.roll ?? 0;
    for (let s = 0; s <= segments; s++) {
      const u = s / segments;
      const a = closed ? u * TAU : THREE.MathUtils.lerp(arcStart, arcEnd, u);
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const pleat = 1 + pleatAmp * Math.sin(a * pleatFreq + (ring.pleatPhase ?? 0));
      const rz = cosA >= 0 ? rzFront : rzBack;
      const lx0 = sinA * rx * pleat;
      const lz0 = cosA * rz * pleat;
      const ly0 = ry * cosA;
      const lx = lx0 * Math.cos(roll) - ly0 * Math.sin(roll);
      const ly1 = lx0 * Math.sin(roll) + ly0 * Math.cos(roll);
      const py = cy + ly1 - lz0 * Math.sin(pitch);
      const pz = cz + lz0 * Math.cos(pitch);
      positions.push(cx + lx, py, pz);
      uvs.push(u, r / Math.max(1, rings.length - 1));
    }
  }
  const stride = segments + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * stride + s;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return ensureAttributes(geometry, colorHex, shadeFn);
}

// 四足走兽躯干脊柱放样（沿 Z 轴从臀尻至前胸生成竖直 XY 椭圆肋腹截面，自带圆润前胸与浑圆臀尻封端）
function loftSpine(rings, segments = 14, colorHex = 0xffffff, shadeFn = null) {
  segments = scaleSegs(segments, 5);
  const first = rings[0];
  const last = rings[rings.length - 1];
  const firstRy = first.ry ?? first.rz ?? first.rx ?? 0.1;
  const lastRy = last.ry ?? last.rz ?? last.rx ?? 0.1;
  const fullRings = [
    {
      x: first.x ?? 0,
      y: first.y - firstRy * 0.08,
      z: first.z - (first.rx ?? 0.1) * 0.52,
      rx: 0.003,
      ry: 0.003,
    },
    {
      x: first.x ?? 0,
      y: first.y - firstRy * 0.04,
      z: first.z - (first.rx ?? 0.1) * 0.32,
      rx: (first.rx ?? 0.1) * 0.64,
      ry: firstRy * 0.64,
    },
    ...rings,
    {
      x: last.x ?? 0,
      y: last.y + lastRy * 0.02,
      z: last.z + (last.rx ?? 0.1) * 0.34,
      rx: (last.rx ?? 0.1) * 0.66,
      ry: lastRy * 0.66,
    },
    {
      x: last.x ?? 0,
      y: last.y + lastRy * 0.04,
      z: last.z + (last.rx ?? 0.1) * 0.54,
      rx: 0.003,
      ry: 0.003,
    },
  ];

  const positions = [];
  const uvs = [];
  const indices = [];
  for (let r = 0; r < fullRings.length; r++) {
    const ring = fullRings[r];
    const cx = ring.x ?? 0;
    const cy = ring.y ?? 0;
    const cz = ring.z ?? 0;
    const rx = Math.max(1e-4, ring.rx ?? 0.1);
    const baseRy = Math.max(1e-4, ring.ry ?? ring.rz ?? rx);
    const ryTop = Math.max(1e-4, ring.ryBack ?? baseRy * 0.96);
    const ryBottom = Math.max(1e-4, ring.ryBelly ?? baseRy * 1.06);
    for (let s = 0; s <= segments; s++) {
      const u = s / segments;
      const a = u * TAU;
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const ry = cosA >= 0 ? ryTop : ryBottom;
      positions.push(cx + sinA * rx, cy + cosA * ry, cz);
      uvs.push(u, r / Math.max(1, fullRings.length - 1));
    }
  }
  const stride = segments + 1;
  for (let r = 0; r < fullRings.length - 1; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * stride + s;
      const b = a + stride;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return ensureAttributes(geometry, colorHex, shadeFn);
}

// 沿三维曲线变径圆管/扁带（支持椭圆截面 aspect，用于交领衣襟、衣带、弯角、修竹、扁担）
function taperedTube(points, radii, radialSegments = 10, tubularSegments = 18, colorHex = 0xffffff, shadeFn = null, aspect = 1) {
  radialSegments = scaleSegs(radialSegments, 4);
  tubularSegments = scaleSegs(tubularSegments, 4);
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPoint(t);
    let r;
    if (typeof radii === 'function') {
      r = radii(t);
    } else if (radii.length === 2) {
      r = THREE.MathUtils.lerp(radii[0], radii[1], t);
    } else {
      const scaled = t * (radii.length - 1);
      const idx = Math.min(radii.length - 2, Math.floor(scaled));
      r = THREE.MathUtils.lerp(radii[idx], radii[idx + 1], scaled - idx);
    }
    const n = frames.normals[i];
    const b = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * TAU;
      const ca = Math.cos(a) * r;
      const sa = Math.sin(a) * r * aspect;
      positions.push(
        p.x + n.x * ca + b.x * sa,
        p.y + n.y * ca + b.y * sa,
        p.z + n.z * ca + b.z * sa,
      );
      uvs.push(j / radialSegments, t);
    }
  }
  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return ensureAttributes(geometry, colorHex, shadeFn);
}

function spherePart(scale, position, colorHex, detail = 12, rotation = null, shadeFn = null) {
  const d = scaleSegs(detail, 5);
  const g = new THREE.SphereGeometry(1, d, Math.max(4, Math.round(d * 0.72)));
  g.scale(...scale);
  if (rotation) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
  g.translate(...position);
  return ensureAttributes(g, colorHex, shadeFn);
}

function boxPart(size, position, colorHex, rotation = null, shadeFn = null) {
  const g = new THREE.BoxGeometry(...size);
  if (rotation) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rotation)));
  g.translate(...position);
  return ensureAttributes(g, colorHex, shadeFn);
}

let sharedCreatureMaterial = null;
export function getSongCreatureMaterial() {
  if (!sharedCreatureMaterial) {
    const { silkBump, silkRough } = createSongCrowdPBRTextures();
    sharedCreatureMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      bumpMap: silkBump,
      bumpScale: 0.016,
      roughnessMap: silkRough,
      roughness: 0.68,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
  }
  return sharedCreatureMaterial;
}

// 宋代弧面竹编斗笠（微凹笠面 + 八道竹骨篾筋 + 包边竹圈 + 笠顶圈）
export function createStrawHatGeometry(radius = 0.285, height = 0.142, baseColor = 0xc2ab73) {
  const isMask = baseColor === 0xffffff;
  const rimHex = isMask ? 0xe0d2ad : 0x9b814d;
  const ribHex = isMask ? 0xd8c89e : 0x8f7644;
  const profile = [
    new THREE.Vector2(0.001, height),
    new THREE.Vector2(radius * 0.17, height * 0.85),
    new THREE.Vector2(radius * 0.44, height * 0.54),
    new THREE.Vector2(radius * 0.75, height * 0.23),
    new THREE.Vector2(radius, 0),
  ];
  const cone = ensureAttributes(
    new THREE.LatheGeometry(profile, 24),
    baseColor,
    (x, y, z) => 0.90 + 0.14 * (y / Math.max(0.01, height)) + 0.045 * Math.sin(Math.atan2(z, x) * 16),
  );
  const brim = new THREE.TorusGeometry(radius * 0.985, 0.011, 6, 24);
  brim.rotateX(Math.PI / 2);
  const midHoop = new THREE.TorusGeometry(radius * 0.56, 0.006, 5, 20);
  midHoop.rotateX(Math.PI / 2);
  midHoop.translate(0, height * 0.42, 0);
  const topRing = new THREE.TorusGeometry(radius * 0.16, 0.008, 5, 16);
  topRing.rotateX(Math.PI / 2);
  topRing.translate(0, height * 0.86, 0);

  const parts = [
    cone,
    ensureAttributes(brim, rimHex),
    ensureAttributes(midHoop, ribHex),
    ensureAttributes(topRing, ribHex),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    parts.push(
      taperedTube(
        [
          [ca * radius * 0.14, height * 0.87, sa * radius * 0.14],
          [ca * radius * 0.55, height * 0.43, sa * radius * 0.55],
          [ca * radius * 0.97, 0.008, sa * radius * 0.97],
        ],
        [0.0045, 0.0055, 0.004],
        5,
        8,
        ribHex,
      ),
    );
  }
  return joinParts(parts);
}

// 精雕宋代人物头面部（颅骨、下颌、颧颊、鼻梁鼻尖、双耳、眉弓、双目、唇线、鬓角发际线与多款宋式冠巾）
function buildSculptedHeadParts({
  baseY = 1.485,
  headgear = 'clothWrap', // 'clothWrap' | 'topknot' | 'dongpo' | 'womanBun' | 'strawHat'
  wrapColor = 0x3b5259,
  beard = false,
} = {}) {
  const skinBase = 0xc69470;
  const skinWarm = 0xb5805c;
  const hairInk = 0x221f1c;
  const parts = [];

  // 修长脖颈与锁骨窝过渡
  parts.push(
    loftRings(
      [
        { y: baseY - 0.155, rx: 0.062, rzFront: 0.056, rzBack: 0.058 },
        { y: baseY - 0.105, rx: 0.049, rzFront: 0.047, rzBack: 0.049 },
        { y: baseY - 0.055, rx: 0.047, rzFront: 0.046, rzBack: 0.048 },
      ],
      12,
      skinWarm,
    ),
  );

  // 颅顶 + 颞部 + 收窄下颌与圆润下巴（内置解剖学眼窝与眉骨柔光，告别纸扎豆豆眼！）
  parts.push(
    loftRings(
      [
        { y: baseY - 0.082, z: 0.014, rx: 0.042, rzFront: 0.048, rzBack: 0.036 },
        { y: baseY - 0.052, z: 0.008, rx: 0.068, rzFront: 0.078, rzBack: 0.066 },
        { y: baseY - 0.012, z: 0.004, rx: 0.083, rzFront: 0.094, rzBack: 0.088 },
        { y: baseY + 0.032, z: 0.000, rx: 0.086, rzFront: 0.095, rzBack: 0.098 },
        { y: baseY + 0.075, z: -0.006, rx: 0.077, rzFront: 0.082, rzBack: 0.090 },
        { y: baseY + 0.104, z: -0.010, rx: 0.045, rzFront: 0.046, rzBack: 0.052 },
      ],
      18,
      skinBase,
      (x, y, z) => {
        let s = 0.94 + 0.07 * ((y - baseY + 0.08) / 0.18) + (z > 0.05 ? 0.03 : -0.02);
        // 柔和眼窝与唇线自然骨相明暗（不再用突兀黑球贴眼！）
        if (z > 0.062) {
          const ax = Math.abs(x);
          const eyeOrb = Math.exp(-Math.pow((ax - 0.030) / 0.016, 2) - Math.pow((y - (baseY + 0.010)) / 0.012, 2));
          s -= eyeOrb * 0.16;
          const browLine = Math.exp(-Math.pow((ax - 0.032) / 0.018, 2) - Math.pow((y - (baseY + 0.028)) / 0.006, 2));
          s -= browLine * 0.22;
        }
        return s;
      },
    ),
  );

  // 鼻梁与鼻尖（微润柔和，与颊面自然衔接）
  parts.push(
    taperedTube(
      [
        [0, baseY + 0.016, 0.085],
        [0, baseY - 0.006, 0.097],
        [0, baseY - 0.022, 0.101],
      ],
      [0.008, 0.010, 0.011],
      7,
      8,
      skinWarm,
    ),
  );

  // 温润柔唇
  parts.push(
    taperedTube(
      [[-0.015, baseY - 0.048, 0.083], [0, baseY - 0.049, 0.088], [0.015, baseY - 0.048, 0.083]],
      [0.0025, 0.0038, 0.0025],
      5,
      8,
      0xa96f62,
    ),
  );

  // 双耳、立体舒展杏目（温润眼白 + 深栗虹膜 + 弯眉）与鬓角
  for (const side of [-1, 1]) {
    parts.push(spherePart([0.013, 0.026, 0.019], [side * 0.083, baseY - 0.004, -0.004], skinWarm, 8));
    // 舒展杏眼白底 + 深棕虹膜 + 上眼睑弧线（告别纸扎黑豆眼！）
    parts.push(spherePart([0.0145, 0.0072, 0.0038], [side * 0.029, baseY + 0.010, 0.0865], 0xece3da, 8, [0, side * 0.22, 0]));
    parts.push(spherePart([0.0072, 0.0066, 0.0036], [side * 0.029, baseY + 0.010, 0.0888], 0x2a1c15, 8, [0, side * 0.22, 0]));
    parts.push(
      taperedTube(
        [
          [side * 0.015, baseY + 0.027, 0.086],
          [side * 0.030, baseY + 0.031, 0.085],
          [side * 0.046, baseY + 0.027, 0.077],
        ],
        [0.0032, 0.0040, 0.0022],
        5, 6, hairInk,
      ),
    );
    // 鬓角垂发（紧贴耳前颞侧，顶端收于发际内；僧侣剃度不留鬓发）
    if (headgear !== 'shaved') {
      parts.push(
        taperedTube(
          [
            [side * 0.074, baseY + 0.036, 0.026],
            [side * 0.081, baseY + 0.006, 0.018],
            [side * 0.079, baseY - 0.026, 0.012],
          ],
          [0.010, 0.010, 0.005],
          6,
          8,
          hairInk,
        ),
      );
    }
  }

  // 后脑与发际包裹（僧侣为光洁青皮头顶，其余角色为乌发）
  parts.push(
    loftRings(
      [
        { y: baseY - 0.042, z: -0.016, rx: 0.076, rzFront: 0.042, rzBack: 0.078 },
        { y: baseY + 0.005, z: -0.012, rx: 0.091, rzFront: 0.062, rzBack: 0.096 },
        { y: baseY + 0.046, z: -0.004, rx: 0.093, rzFront: 0.088, rzBack: 0.102 },
        { y: baseY + 0.085, z: -0.006, rx: 0.082, rzFront: 0.084, rzBack: 0.092 },
        { y: baseY + 0.112, z: -0.010, rx: 0.044, rzFront: 0.046, rzBack: 0.050 },
      ],
      16,
      headgear === 'shaved' ? 0xc8a37f : hairInk,
    ),
  );

  // 老者/渔翁三缕清须
  if (beard) {
    parts.push(
      taperedTube(
        [[-0.024, baseY - 0.043, 0.086], [0, baseY - 0.040, 0.094], [0.024, baseY - 0.043, 0.086]],
        [0.003, 0.0055, 0.003],
        5,
        8,
        0xd8d3c5,
      ),
    );
    parts.push(
      taperedTube(
        [[0, baseY - 0.068, 0.076], [0, baseY - 0.13, 0.082], [0, baseY - 0.19, 0.074]],
        [0.016, 0.011, 0.003],
        6,
        8,
        0xdad5c8,
      ),
    );
  }

  // 宋代典型冠巾
  if (headgear === 'dongpo') {
    // 北宋高士东坡巾：内层折额巾箍 + 外层双折高方巾 + 后垂巾带
    parts.push(
      loftRings(
        [
          { y: baseY + 0.046, z: -0.004, rx: 0.096, rzFront: 0.094, rzBack: 0.104 },
          { y: baseY + 0.095, z: -0.006, rx: 0.098, rzFront: 0.094, rzBack: 0.104 },
        ],
        14,
        0x2b3940,
      ),
    );
    parts.push(boxPart([0.156, 0.115, 0.152], [0, baseY + 0.132, -0.012], 0x243138, [-0.08, 0, 0], (x, y) => 0.90 + (y - baseY) * 0.6));
    parts.push(boxPart([0.172, 0.065, 0.132], [0, baseY + 0.095, -0.008], 0x33444c, [-0.05, 0, 0]));
    for (const side of [-1, 1]) {
      parts.push(
        taperedTube(
          [[side * 0.035, baseY + 0.045, -0.098], [side * 0.048, baseY - 0.05, -0.115], [side * 0.055, baseY - 0.14, -0.108]],
          [0.014, 0.012, 0.008],
          5,
          8,
          0x2b3940,
          null,
          0.35,
        ),
      );
    }
  } else if (headgear === 'womanBun') {
    // 宋代村妇高盘髻 + 青绢发带 + 素簪
    parts.push(spherePart([0.058, 0.064, 0.056], [0, baseY + 0.138, -0.022], hairInk, 12, [-0.2, 0, 0]));
    const ribbon = new THREE.TorusGeometry(0.048, 0.010, 6, 14);
    ribbon.rotateX(Math.PI * 0.45);
    ribbon.translate(0, baseY + 0.112, -0.018);
    parts.push(ensureAttributes(ribbon, 0x6f988d));
    parts.push(taperedTube([[-0.078, baseY + 0.136, -0.022], [0.082, baseY + 0.142, -0.020]], [0.004, 0.005, 0.003], 6, 8, 0xd8cfb4));
    parts.push(spherePart([0.014, 0.014, 0.014], [-0.072, baseY + 0.138, -0.012], 0xd98a7c, 8));
  } else if (headgear === 'twinBuns') {
    // 宋画牧童「总角双丫髻」+ 朱砂红头绳束结（李唐《牧牛图》经典童子发式）
    for (const side of [-1, 1]) {
      parts.push(spherePart([0.040, 0.046, 0.040], [side * 0.068, baseY + 0.118, -0.012], hairInk, 10, [0, 0, -side * 0.32]));
      const redTie = new THREE.TorusGeometry(0.028, 0.0075, 6, 12);
      redTie.rotateX(Math.PI * 0.48);
      redTie.rotateY(side * 0.32);
      redTie.translate(side * 0.056, baseY + 0.096, -0.012);
      parts.push(ensureAttributes(redTie, 0xb84335));
      parts.push(
        taperedTube(
          [[side * 0.066, baseY + 0.094, -0.016], [side * 0.088, baseY + 0.052, -0.028]],
          [0.006, 0.003],
          5,
          6,
          0xb84335,
        ),
      );
    }
  } else if (headgear === 'clothWrap') {
    // 宋代百姓软布包头巾（360° 完整包覆眉弓上方额际与乌发外廓，杜绝太阳穴局部穿模！）
    parts.push(
      loftRings(
        [
          { y: baseY + 0.055, z: -0.003, rx: 0.095, rzFront: 0.092, rzBack: 0.105 },
          { y: baseY + 0.092, z: -0.008, rx: 0.093, rzFront: 0.089, rzBack: 0.102 },
          { y: baseY + 0.128, z: -0.015, rx: 0.068, rzFront: 0.064, rzBack: 0.076 },
          { y: baseY + 0.146, z: -0.022, rx: 0.032, rzFront: 0.030, rzBack: 0.036 },
        ],
        16,
        wrapColor,
        (x, y) => 0.90 + (y - baseY) * 0.85,
      ),
    );
    parts.push(spherePart([0.028, 0.024, 0.028], [0, baseY + 0.052, -0.110], wrapColor, 8));
    for (const side of [-1, 1]) {
      parts.push(
        taperedTube(
          [[side * 0.016, baseY + 0.044, -0.108], [side * 0.036, baseY - 0.015, -0.122]],
          [0.011, 0.006],
          5,
          6,
          wrapColor,
          null,
          0.4,
        ),
      );
    }
  } else if (headgear === 'shaved') {
    // 北宋禅僧剃度圆顶（光洁头顶，略带青灰剃发质感）
    parts.push(spherePart([0.078, 0.042, 0.082], [0, baseY + 0.095, -0.006], 0xc49f7b, 12));
  } else if (headgear === 'soldierHelmet') {
    // 北宋禁军/厢军守城「笠子盔·顿项铁兜鍪」：玄铁宽檐笠盔 + 朱红盔缨 + 两侧护颈顿项甲片
    const brim = createStrawHatGeometry(0.245, 0.118, 0x2f3438);
    brim.translate(0, baseY + 0.058, 0.002);
    parts.push(brim);
    parts.push(spherePart([0.036, 0.048, 0.036], [0, baseY + 0.195, 0.002], 0xb82e24, 9));
    parts.push(spherePart([0.022, 0.018, 0.022], [0, baseY + 0.168, 0.002], 0xc89b3c, 8));
    // 两侧与脑后顿项护颈甲帘
    parts.push(
      loftRings(
        [
          { y: baseY - 0.055, z: -0.018, rx: 0.118, rzFront: 0.095, rzBack: 0.128 },
          { y: baseY + 0.055, z: -0.010, rx: 0.104, rzFront: 0.088, rzBack: 0.112 },
        ],
        14,
        0x7a2822,
        null,
        [0.62, TAU - 0.62],
      ),
    );
  } else if (headgear === 'imperialHelmet') {
    // 北宋御林皇城禁军「鎏金凤翅兜鍪」：鎏金笠盔 + 凤翅盔翼 + 朱红高耸盔缨 + 绯锦顿项护颈
    const brim = createStrawHatGeometry(0.252, 0.128, 0xc89a38);
    brim.translate(0, baseY + 0.058, 0.002);
    parts.push(brim);
    parts.push(spherePart([0.026, 0.024, 0.026], [0, baseY + 0.175, 0.002], 0xe2b84a, 8));
    parts.push(spherePart([0.042, 0.068, 0.042], [0, baseY + 0.228, 0.002], 0xc8261e, 10));
    for (const side of [-1, 1]) {
      parts.push(boxPart([0.055, 0.045, 0.016], [side * 0.115, baseY + 0.125, -0.01], 0xdfb245, [0, side * 0.2, -side * 0.35]));
    }
    parts.push(
      loftRings(
        [
          { y: baseY - 0.058, z: -0.018, rx: 0.120, rzFront: 0.095, rzBack: 0.130 },
          { y: baseY + 0.056, z: -0.010, rx: 0.105, rzFront: 0.088, rzBack: 0.114 },
        ],
        14,
        0x9e251e,
        null,
        [0.62, TAU - 0.62],
      ),
    );
  } else if (headgear === 'officialFutou') {
    // 北宋朝堂百官「直脚长翅展脚幞头」（标志性超长水平双翅，紫绯公服标配！）
    parts.push(
      loftRings(
        [
          { y: baseY + 0.048, z: -0.004, rx: 0.096, rzFront: 0.094, rzBack: 0.104 },
          { y: baseY + 0.106, z: -0.008, rx: 0.095, rzFront: 0.090, rzBack: 0.102 },
        ],
        14,
        0x1d2024,
      ),
    );
    parts.push(boxPart([0.152, 0.095, 0.136], [0, baseY + 0.132, -0.016], 0x181b20, [-0.05, 0, 0]));
    for (const side of [-1, 1]) {
      parts.push(boxPart([0.36, 0.024, 0.012], [side * 0.24, baseY + 0.118, -0.036], 0x1e2228));
    }
  } else if (headgear === 'bailiffFutou') {
    // 北宋州县衙役/公人「皂隶交脚/展脚幞头」乌纱帽
    parts.push(
      loftRings(
        [
          { y: baseY + 0.048, z: -0.004, rx: 0.096, rzFront: 0.094, rzBack: 0.104 },
          { y: baseY + 0.105, z: -0.008, rx: 0.094, rzFront: 0.090, rzBack: 0.102 },
        ],
        14,
        0x202428,
      ),
    );
    parts.push(boxPart([0.148, 0.088, 0.132], [0, baseY + 0.128, -0.018], 0x1c2024, [-0.06, 0, 0]));
    // 左右平展微翘幞头双翅脚
    for (const side of [-1, 1]) {
      parts.push(
        taperedTube(
          [
            [side * 0.065, baseY + 0.112, -0.048],
            [side * 0.165, baseY + 0.126, -0.056],
            [side * 0.245, baseY + 0.145, -0.060],
          ],
          [0.018, 0.016, 0.012],
          6,
          8,
          0x22262b,
          null,
          0.32,
        ),
      );
    }
  } else {
    // 标准宋式束发圆髻 + 布巾束带 + 横木簪
    parts.push(spherePart([0.048, 0.056, 0.048], [0, baseY + 0.136, -0.018], hairInk, 10));
    const band = new THREE.TorusGeometry(0.042, 0.009, 6, 14);
    band.rotateX(Math.PI / 2);
    band.translate(0, baseY + 0.108, -0.018);
    parts.push(ensureAttributes(band, wrapColor));
    parts.push(taperedTube([[-0.065, baseY + 0.136, -0.018], [0.065, baseY + 0.138, -0.018]], [0.004, 0.004], 5, 6, 0x7c623d));
  }

  if (headgear === 'strawHat') {
    const hatGeom = createStrawHatGeometry(0.305, 0.148, 0xc2ab73);
    // 斗笠压低至眉骨上方，稳稳扣合头部，绝不悬空顶在发髻尖上！
    hatGeom.translate(0, baseY + 0.052, 0.004);
    parts.push(hatGeom);
    // 颌下竹笠系绳（顺两颊外侧绕至下颌底，绝不穿模嘴唇面颊！）
    parts.push(
      taperedTube(
        [[-0.088, baseY + 0.052, 0.012], [-0.074, baseY - 0.042, 0.046], [0, baseY - 0.090, 0.064], [0.074, baseY - 0.042, 0.046], [0.088, baseY + 0.052, 0.012]],
        [0.003, 0.003],
        4,
        12,
        0x5f4e33,
      ),
    );
  }

  return parts;
}

// 精雕手部几何（手掌 + 拇指 + 四指并拢微弯，取代球体圆球手）
function buildSculptedHandParts(origin = [0, 0, 0], side = 1, colorHex = 0xcfa984) {
  const [ox, oy, oz] = origin;
  return [
    spherePart([0.028, 0.038, 0.020], [ox, oy - 0.018, oz + 0.006], colorHex, 9),
    taperedTube(
      [[ox, oy - 0.032, oz + 0.008], [ox, oy - 0.068, oz + 0.018], [ox - side * 0.006, oy - 0.086, oz + 0.012]],
      [0.022, 0.019, 0.013],
      7,
      8,
      colorHex,
      null,
      0.58,
    ),
    taperedTube(
      [[ox - side * 0.018, oy - 0.016, oz + 0.012], [ox - side * 0.032, oy - 0.044, oz + 0.028]],
      [0.010, 0.007],
      6,
      6,
      colorHex,
    ),
  ];
}

// 宋代交领上衣通用构建（含中衣白领、右衽斜交领襟、束腰布带与衣带垂结、分片开衩衣裾）
function buildSongUpperTunicParts({
  robeHex = 0x587872,
  collarTrimHex = null,
  sashHex = 0x2d3a3e,
  hipDrop = 0,
  peplumBottom = 0.56,
  isMask = false,
} = {}) {
  const trimHex = collarTrimHex ?? (isMask ? 0xd9d4c7 : new THREE.Color(robeHex).multiplyScalar(0.72).getHex());
  const whiteCollarHex = isMask ? 0xffffff : 0xf0eadb;
  const parts = [];

  // 1. 胸肩躯干（肩部自然微溜、胸背前后厚度真实、腰身收束）
  parts.push(
    loftRings(
      [
        { y: 0.87 + hipDrop, rx: 0.158, rzFront: 0.128, rzBack: 0.124 },
        { y: 1.02 + hipDrop, rx: 0.178, rzFront: 0.142, rzBack: 0.136 },
        { y: 1.17 + hipDrop, rx: 0.198, rzFront: 0.148, rzBack: 0.142 },
        { y: 1.27 + hipDrop, rx: 0.192, rzFront: 0.136, rzBack: 0.134 },
        { y: 1.345 + hipDrop, rx: 0.132, rzFront: 0.102, rzBack: 0.104 },
        { y: 1.375 + hipDrop, rx: 0.078, rzFront: 0.072, rzBack: 0.075 },
      ],
      18,
      robeHex,
      isMask
        ? (x, y, z) => 0.90 + 0.12 * ((y - 0.86) / 0.52) + 0.03 * Math.sin(x * 22 + z * 16)
        : (x, y, z) => 0.88 + 0.16 * ((y - 0.86) / 0.52) + 0.04 * Math.sin(x * 22 + z * 16),
    ),
  );

  // 2. 腰下外扩衣裾（与下装裤/裙形成清晰上下装叠压层次，彻底告别花瓶筒身与大腿穿模！）
  parts.push(
    loftRings(
      [
        { y: peplumBottom + hipDrop * 0.65, rx: 0.252, rzFront: 0.198, rzBack: 0.198, pleat: 0.036, pleatFreq: 8 },
        { y: (peplumBottom + 0.87) * 0.5 + hipDrop * 0.82, rx: 0.218, rzFront: 0.172, rzBack: 0.172, pleat: 0.022, pleatFreq: 8 },
        { y: 0.88 + hipDrop, rx: 0.168, rzFront: 0.136, rzBack: 0.132 },
      ],
      18,
      robeHex,
      (x, y) => 0.84 + 0.16 * ((y - peplumBottom) / Math.max(0.15, 0.88 - peplumBottom)),
    ),
  );

  // 3. 白色中单内领 + 正宗宋制「交领右衽」双斜襟（严格贴合前胸曲面外侧 +14mm，呈现完整利落 Y 字右衽！）
  parts.push(
    taperedTube(
      [
        [-0.068, 1.382 + hipDrop, 0.064],
        [-0.034, 1.320 + hipDrop, 0.126],
        [0.008, 1.245 + hipDrop, 0.155],
      ],
      [0.016, 0.016, 0.013],
      7,
      10,
      whiteCollarHex,
      isMask ? () => 1.25 : null,
      0.42,
    ),
  );
  parts.push(
    taperedTube(
      [
        [0.068, 1.382 + hipDrop, 0.062],
        [0.032, 1.322 + hipDrop, 0.124],
        [-0.006, 1.260 + hipDrop, 0.150],
      ],
      [0.015, 0.015, 0.012],
      7,
      10,
      whiteCollarHex,
      isMask ? () => 1.22 : null,
      0.42,
    ),
  );
  // 外层左襟压右襟斜缘边（左肩连贯斜交至右肋腰带处，全程高于前胸曲面！）
  parts.push(
    taperedTube(
      [
        [-0.084, 1.372 + hipDrop, 0.072],
        [-0.036, 1.295 + hipDrop, 0.144],
        [0.022, 1.195 + hipDrop, 0.164],
        [0.078, 1.065 + hipDrop, 0.158],
        [0.124, 0.925 + hipDrop, 0.142],
      ],
      [0.021, 0.022, 0.022, 0.020, 0.017],
      7,
      16,
      trimHex,
      null,
      0.38,
    ),
  );
  parts.push(
    taperedTube(
      [
        [0.084, 1.372 + hipDrop, 0.070],
        [0.042, 1.300 + hipDrop, 0.140],
        [0.002, 1.225 + hipDrop, 0.158],
      ],
      [0.020, 0.019, 0.014],
      7,
      10,
      trimHex,
      null,
      0.38,
    ),
  );

  // 4. 束腰布带 + 腰结 + 双垂绅带
  parts.push(
    loftRings(
      [
        { y: 0.855 + hipDrop, rx: 0.172, rzFront: 0.140, rzBack: 0.136 },
        { y: 0.905 + hipDrop, rx: 0.176, rzFront: 0.144, rzBack: 0.140 },
        { y: 0.945 + hipDrop, rx: 0.170, rzFront: 0.138, rzBack: 0.134 },
      ],
      16,
      sashHex,
    ),
  );
  parts.push(spherePart([0.036, 0.028, 0.026], [0.025, 0.90 + hipDrop, 0.148], sashHex, 8));
  for (const side of [-1, 1]) {
    parts.push(
      taperedTube(
        [
          [0.025 + side * 0.012, 0.89 + hipDrop, 0.152],
          [0.032 + side * 0.026, 0.75 + hipDrop, 0.176],
          [0.038 + side * 0.035, 0.61 + hipDrop, 0.188],
        ],
        [0.016, 0.015, 0.011],
        6,
        8,
        sashHex,
        null,
        0.35,
      ),
    );
  }

  return parts;
}

// 多层棕榈叶编织蓑衣披肩（三叠蓑叶流苏层理，拒绝光滑圆锥桶）
function buildThatchedRainCapeParts(hipDrop = 0) {
  const tiers = [
    { y0: 0.90, y1: 1.09, rx0: 0.285, rz0: 0.232, rx1: 0.232, rz1: 0.186, hex: 0x847044 },
    { y0: 1.05, y1: 1.22, rx0: 0.258, rz0: 0.208, rx1: 0.198, rz1: 0.158, hex: 0x917c4c },
    { y0: 1.18, y1: 1.335, rx0: 0.222, rz0: 0.178, rx1: 0.128, rz1: 0.106, hex: 0x9c8755 },
  ];
  return tiers.map((t, idx) =>
    loftRings(
      [
        { y: t.y0 + hipDrop, rx: t.rx0, rzFront: t.rz0 * 0.92, rzBack: t.rz0 * 1.06, pleat: 0.068, pleatFreq: 18, pleatPhase: idx * 1.1 },
        { y: t.y1 + hipDrop, rx: t.rx1, rzFront: t.rz1 * 0.92, rzBack: t.rz1 * 1.04, pleat: 0.025, pleatFreq: 18, pleatPhase: idx * 1.1 },
      ],
      20,
      t.hex,
      (x, y) => 0.84 + 0.22 * ((y - (t.y0 + hipDrop)) / (t.y1 - t.y0)),
      // 前胸留出微开襟口，露出交领内衫，造型更灵动透气
      [0.32, TAU - 0.32],
    ),
  );
}

// 满载山货/茶篓的精细竹编挑篓（含篾纹竹身、竹圈口、底十字篾、满篓茶包/粮袋）
function buildLoadedBasketParts(cx = 0, baseY = 0, cz = 0, isMask = false) {
  const bambooHex = isMask ? 0xffffff : 0xad955f;
  const rimHex = isMask ? 0xe5d8b5 : 0x8c7443;
  const sackHex = isMask ? 0xf4efe0 : 0xd8d0b8;
  const teaHex = isMask ? 0xd0dcc8 : 0x5f7d58;
  const parts = [
    loftRings(
      [
        { x: cx, y: baseY - 0.15, z: cz, rx: 0.112, rz: 0.112 },
        { x: cx, y: baseY - 0.05, z: cz, rx: 0.162, rz: 0.162, pleat: 0.028, pleatFreq: 14 },
        { x: cx, y: baseY + 0.07, z: cz, rx: 0.186, rz: 0.186, pleat: 0.028, pleatFreq: 14 },
        { x: cx, y: baseY + 0.14, z: cz, rx: 0.194, rz: 0.194 },
      ],
      16,
      bambooHex,
      (x, y) => 0.88 + (y - baseY + 0.15) * 0.42,
    ),
  ];
  const rimSeg = Math.max(10, Math.round(18 * activeSegmentScale));
  const rim = new THREE.TorusGeometry(0.194, 0.016, 5, rimSeg);
  rim.rotateX(Math.PI / 2);
  rim.translate(cx, baseY + 0.142, cz);
  parts.push(ensureAttributes(rim, rimHex));
  // 篓内鼓囊布袋与新茶青叶包，告别空洞无物的圆筒
  parts.push(spherePart([0.135, 0.088, 0.125], [cx - 0.02, baseY + 0.145, cz - 0.01], sackHex, 7));
  parts.push(spherePart([0.095, 0.072, 0.095], [cx + 0.045, baseY + 0.158, cz + 0.03], teaHex, 6));
  return parts;
}

// 供 village-life.js 百人同屏实例化使用的精雕宋代村民部件库
export function createVillagerGeometries({ compact = true } = {}) {
  const prevScale = activeSegmentScale;
  if (compact) activeSegmentScale = Math.min(prevScale, 0.52);
  try {
  // 1. 宋式交领右衽短褐上衣（白色基底乘以实例青/缃/褐衣色，下摆在 y=0.55 自然散开叠压裤腿）
  const robeParts = buildSongUpperTunicParts({
    robeHex: 0xffffff,
    sashHex: 0x7d796e,
    peplumBottom: 0.55,
    isMask: true,
  });
  // 腰侧斜挂小竹篓/布囊点缀，打破左右绝对对称机械感
  robeParts.push(spherePart([0.048, 0.062, 0.042], [-0.175, 0.83, -0.03], 0xffffff, 9, null, () => 1.45));
  const robe = joinParts(robeParts);

  // 2. 精雕宋人头面部 + 青布包头巾（顶点色独立包含肤色、眉眼、乌发与青灰包巾）
  const head = joinParts(
    buildSculptedHeadParts({
      baseY: 1.485,
      headgear: 'clothWrap',
      wrapColor: 0x455c63,
    }),
  );

  // 3. 弧面竹编斗笠（直接对齐角色全身坐标系 y=1.533 眉骨上方，系绳绕过两颊外侧至下颌底，绝不穿模嘴唇！）
  const hatCrown = createStrawHatGeometry(0.295, 0.142, 0xffffff);
  hatCrown.translate(0, 1.533, 0.004);
  const hatCord = taperedTube(
    [[-0.088, 1.535, 0.012], [-0.074, 1.442, 0.046], [0, 1.394, 0.064], [0.074, 1.442, 0.046], [0.088, 1.535, 0.012]],
    [0.003, 0.003],
    4,
    12,
    0x6e5b3b,
  );
  const strawHat = joinParts([hatCrown, hatCord]);

  // 4. 宋式宽袖/挽袖（原点在肩关节 [0,0,0]，自然微弯垂落至 -0.445，袖口带护腕收口与中衣白袖边）
  const sleeve = joinParts([
    loftRings(
      [
        { y: 0.015, rx: 0.064, rzFront: 0.064, rzBack: 0.064 },
        { y: -0.13, rx: 0.086, rzFront: 0.092, rzBack: 0.096, z: 0.008 },
        { y: -0.28, rx: 0.094, rzFront: 0.104, rzBack: 0.108, z: 0.018, pleat: 0.03, pleatFreq: 6 },
        { y: -0.39, rx: 0.062, rzFront: 0.066, rzBack: 0.066, z: 0.024 },
        { y: -0.445, rx: 0.046, rzFront: 0.048, rzBack: 0.048, z: 0.028 },
      ],
      12,
      0xffffff,
      (x, y) => (y < -0.38 ? 0.82 : 0.96 + y * 0.12),
    ),
    // 浅色中衣袖口微露
    loftRings(
      [
        { y: -0.442, rx: 0.048, rz: 0.050, z: 0.028 },
        { y: -0.468, rx: 0.042, rz: 0.044, z: 0.030 },
      ],
      10,
      0xffffff,
      () => 1.2,
    ),
  ]);

  // 5. 精雕手掌（原点在手腕 [0,0,0]）
  const hand = joinParts(buildSculptedHandParts([0, 0.01, 0], 1, 0xffffff));

  // 6. 完整宋代宽口绔裤 + 麻布行缠绑腿 + 翘头布履草底（大腿顶在衣裾内自然内收，杜绝弯腰/阔步穿模）
  const trouserUpper = loftRings(
    [
      { y: -0.36, rx: 0.072, rzFront: 0.076, rzBack: 0.078, z: 0.006, pleat: 0.03, pleatFreq: 6 },
      { y: -0.21, rx: 0.088, rzFront: 0.094, rzBack: 0.096 },
      { y: 0.01, rx: 0.082, rzFront: 0.086, rzBack: 0.088 },
    ],
    12,
    0x3d4642,
  );
  // 素白麻布绑腿行缠（斜向缠绕褶纹明暗）
  const legWrap = loftRings(
    [
      { y: -0.68, rx: 0.044, rz: 0.048, z: -0.004 },
      { y: -0.52, rx: 0.056, rz: 0.060, z: 0.002 },
      { y: -0.35, rx: 0.066, rz: 0.070, z: 0.006 },
    ],
    12,
    0xe6dfd0,
    (x, y, z) => 0.90 + 0.10 * Math.sin(y * 65 + Math.atan2(z, x) * 2),
  );
  const shoeSole = spherePart([0.056, 0.034, 0.118], [0, -0.728, 0.038], 0x332f29, 10);
  const shoeSoleBottom = boxPart([0.092, 0.016, 0.21], [0, -0.752, 0.036], 0xab9566);
  const shoeTip = spherePart([0.038, 0.030, 0.042], [0, -0.712, 0.136], 0x3d3831, 8);
  const foot = joinParts([trouserUpper, legWrap, shoeSole, shoeSoleBottom, shoeTip]);

  // 7. 满载粮袋与新茶包的编织竹篓（自带竹黄、麻白与茶青多色顶点色）
  const basket = joinParts(buildLoadedBasketParts(0, 0, 0, false));

  // 8. 弹性微弯扁担（扁平竹片截面 aspect=0.45）+ 三股绷紧挑绳
  const poleParts = [
    taperedTube(
      [[-0.82, -0.035, 0], [-0.40, 0.016, 0], [0, 0.032, 0], [0.40, 0.016, 0], [0.82, -0.035, 0]],
      [0.022, 0.030, 0.032, 0.030, 0.022],
      8,
      16,
      0xffffff,
      null,
      0.42,
    ),
  ];
  for (const sx of [-0.72, 0.72]) {
    for (const [ox, oz] of [[-0.13, -0.11], [0.13, -0.11], [0, 0.14]]) {
      poleParts.push(taperedTube([[sx, -0.028, 0], [sx + ox, -0.58, oz]], [0.0065, 0.0055], 5, 6, 0xe0d2b0));
    }
  }
  const pole = joinParts(poleParts);

  return { robe, head, strawHat, sleeve, hand, foot, basket, pole };
  } finally {
    activeSegmentScale = prevScale;
  }
}

const SONG_ROBE_PALETTE = [0x4c6e69, 0x6e806d, 0x897859, 0x455f6b, 0x8e866d, 0x5c6f58, 0x6a6455];
const SONG_WOMAN_PALETTE = [0xa86f62, 0x678a82, 0xb89c6f, 0x7b886b];
const SONG_YOUTH_PALETTE = [0x58857d, 0xb57b5b, 0x678566, 0x4d6f82, 0xab925e];
const SONG_TAOIST_PALETTE = [0x3b5260, 0x4d646b, 0x5d6e6e, 0x2f4452];
const SONG_MONK_PALETTE = [0xb67f34, 0x9e6c2d, 0x726d61, 0xa87638];

// 北宋守城兵丁贴身山文铁甲 + 弧面披膊护肩 + 浮雕护心镜 + 分片甲裙（供城市实例化巡城兵丁使用，彻底告别直筒黑桶！）
function buildSoldierArmorOverlayParts(hipDrop = 0) {
  return [
    // 收肩贴体玄铁札甲身甲（从腰收束至锁骨斜肩，绝无敞口直边！）
    loftRings(
      [
        { y: 0.87 + hipDrop, rx: 0.168, rzFront: 0.138, rzBack: 0.134 },
        { y: 1.02 + hipDrop, rx: 0.186, rzFront: 0.150, rzBack: 0.144 },
        { y: 1.16 + hipDrop, rx: 0.202, rzFront: 0.156, rzBack: 0.148 },
        { y: 1.27 + hipDrop, rx: 0.192, rzFront: 0.140, rzBack: 0.136 },
        { y: 1.34 + hipDrop, rx: 0.138, rzFront: 0.106, rzBack: 0.106 },
      ],
      18,
      0x3c434a,
      (x, y) => 0.86 + 0.16 * Math.sin(y * 55),
    ),
    // 双肩弧面披膊护肩甲
    spherePart([0.078, 0.068, 0.092], [-0.196, 1.26 + hipDrop, 0.002], 0x3b4249, 10, [0, 0, 0.34]),
    spherePart([0.078, 0.068, 0.092], [0.196, 1.26 + hipDrop, 0.002], 0x3b4249, 10, [0, 0, -0.34]),
    // 铜环浮雕护心圆镜与金銙革带扣
    spherePart([0.056, 0.056, 0.015], [0, 1.15 + hipDrop, 0.158], 0xc99c40, 10),
    spherePart([0.026, 0.026, 0.010], [0, 1.15 + hipDrop, 0.168], 0xe6bf5c, 8),
    boxPart([0.068, 0.050, 0.024], [0, 0.89 + hipDrop, 0.152], 0xc4963c),
    // 腰下两侧披挂玄铁腿裙甲叶
    loftRings(
      [
        { y: 0.56 + hipDrop, rx: 0.256, rzFront: 0.204, rzBack: 0.204, pleat: 0.028, pleatFreq: 10 },
        { y: 0.88 + hipDrop, rx: 0.178, rzFront: 0.144, rzBack: 0.140 },
      ],
      18,
      0x343a40,
      (x, y) => 0.86 + 0.14 * Math.sin(y * 48),
      [0.36, TAU - 0.36],
    ),
  ];
}

// 北宋红缨长枪（白蜡木杆 + 朱砂红缨 + 精钢枪尖）
function buildSongSpearParts(ox = 0.21, oy = 0, oz = 0.14, tiltX = 0) {
  const parts = [
    taperedTube(
      [
        [ox, oy + 0.02, oz - Math.sin(tiltX) * 0.9],
        [ox, oy + 1.12, oz],
        [ox, oy + 2.22, oz + Math.sin(tiltX) * 1.1],
      ],
      [0.016, 0.017, 0.014],
      7,
      10,
      0x5e4429,
    ),
    // 红缨流苏
    loftRings(
      [
        { x: ox, y: oy + 2.08, z: oz + Math.sin(tiltX) * 0.96, rx: 0.042, rz: 0.042, pleat: 0.08, pleatFreq: 12 },
        { x: ox, y: oy + 2.22, z: oz + Math.sin(tiltX) * 1.10, rx: 0.018, rz: 0.018 },
      ],
      10,
      0xc22e22,
    ),
    // 精钢棱形枪尖
    taperedTube(
      [
        [ox, oy + 2.21, oz + Math.sin(tiltX) * 1.09],
        [ox, oy + 2.34, oz + Math.sin(tiltX) * 1.22],
        [ox, oy + 2.48, oz + Math.sin(tiltX) * 1.36],
      ],
      [0.020, 0.014, 0.002],
      6,
      6,
      0xd8dde0,
      null,
      0.45,
    ),
  ];
  return parts;
}

// 北宋衙役红黑水火棍 / 佩刀
function buildBailiffStaffParts(ox = 0.20, oy = 0, oz = 0.14) {
  return [
    taperedTube([[ox, oy + 0.02, oz], [ox, oy + 0.88, oz + 0.04]], [0.016, 0.017], 7, 6, 0x222528),
    taperedTube([[ox, oy + 0.88, oz + 0.04], [ox, oy + 1.68, oz + 0.08]], [0.017, 0.015], 7, 6, 0xa82e24),
    // 腰侧公门朴刀鞘
    taperedTube([[-0.18, 0.92, 0.06], [-0.21, 0.56, -0.22]], [0.022, 0.016], 6, 6, 0x2a2420, null, 0.42),
    boxPart([0.045, 0.065, 0.016], [0.11, 0.82, 0.15], 0xcbb07a),
  ];
}

const SONG_FIGURE_GEO_CACHE = new Map();
const SONG_WALKER_GEO_CACHE = new Map();
const SONG_BUFFALO_GEO_CACHE = new Map();
const SONG_DONKEY_GEO_CACHE = new Map();
const SONG_CORMORANT_GEO_CACHE = new Map();

// 精雕宋画点景人物构建器（统一接入参数化 3A 写实宋代人体与服饰系统，浏览器端 100% 自动升级为 Blender 5.2 精雕 GLB 真骨骼/形态人物，杜绝任何木偶人回退！）
export function buildSongFigure(arg1 = {}, arg2 = null) {
  const opts = (arg2 && typeof arg2 === 'object') ? arg2 : (arg1 || {});
  const group = buildParametricSongFigure(opts);
  const roleStr = String(opts.role || group?.userData?.role || 'villager').toLowerCase();
  if (typeof window !== 'undefined' && !opts.skipPooled) {
    registerPooledWorldHuman(group, {
      role: roleStr,
      seed: opts.seed ?? 1,
      carrying: Boolean(opts.carrying),
      isWalker: Boolean(opts.isWalker),
      robeColor: opts.robeColor ?? null,
    });
  }
  return group;
}

// 动态阔步行走宋代行旅/巡城兵丁/巡街衙役/僧道（浏览器端自动池化升级为 Blender 5.2 全精雕骨骼北宋人物！）
export function buildAnimatedSongWalker(opts = {}) {
  const res = buildParametricSongWalker(opts);
  if (typeof window !== 'undefined' && res?.group) {
    registerPooledWorldHuman(res.group, {
      role: String(opts.role || res.role || 'villager').toLowerCase(),
      seed: opts.seed ?? 1,
      carrying: Boolean(opts.carrying),
      isWalker: true,
      robeColor: opts.robeColor ?? null,
    });
  }
  return res;
}

// 江南水牛精细建模（浑圆肋腹、高耸肩峰、垂颈、弯月双角、关节四肢与牛尾）
export function buildSongWaterBuffalo({
  scale = 1,
  grazing = false,
  animated = false,
  tint = 0x4b4e4b,
} = {}) {
  const mat = getSongCreatureMaterial();
  const hideColor = tint;
  const legConfigs = [
    [-0.24, 0.86, 0.52, true],
    [0.24, 0.86, 0.52, true],
    [-0.25, 0.90, -0.58, false],
    [0.25, 0.90, -0.58, false],
  ];
  const buffaloKey = `${grazing ? 1 : 0}|${animated ? 1 : 0}|${hideColor}`;
  let tpl = SONG_BUFFALO_GEO_CACHE.get(buffaloKey);
  if (!tpl) {
    const bellyShade = (x, y) => THREE.MathUtils.clamp(0.78 + (y - 0.55) * 0.34, 0.72, 1.12);
    const headDrop = grazing ? -0.22 : 0;
    const headZ = grazing ? 1.22 : 1.15;

    const bodyParts = [
      loftRings(
        [
          { y: 0.92, z: -1.00, rx: 0.11, rz: 0.11, pitch: Math.PI * 0.5 },
          { y: 0.95, z: -0.88, rx: 0.27, rz: 0.27, pitch: Math.PI * 0.5 },
          { y: 0.96, z: -0.68, rx: 0.37, rz: 0.36, pitch: Math.PI * 0.5 },
          { y: 0.95, z: -0.44, rx: 0.43, rz: 0.42, pitch: Math.PI * 0.5 },
          { y: 0.94, z: -0.18, rx: 0.46, rz: 0.45, pitch: Math.PI * 0.5 },
          { y: 0.95, z: 0.08, rx: 0.46, rz: 0.45, pitch: Math.PI * 0.5 },
          { y: 0.99, z: 0.30, rx: 0.44, rz: 0.45, pitch: Math.PI * 0.5 },
          { y: 1.03, z: 0.48, rx: 0.40, rz: 0.43, pitch: Math.PI * 0.5 },
          { y: 0.99, z: 0.64, rx: 0.33, rz: 0.36, pitch: Math.PI * 0.5 },
          { y: 0.96, z: 0.78, rx: 0.25, rz: 0.28, pitch: Math.PI * 0.5 },
        ],
        22,
        hideColor,
        bellyShade,
      ),
      spherePart([0.26, 0.18, 0.32], [0, 1.18, 0.42], hideColor, 14, null, () => 1.04),
      taperedTube(
        [[0, 1.02, 0.66], [0, 0.98 + headDrop * 0.5, 0.92], [0, 0.95 + headDrop, headZ - 0.12]],
        [0.25, 0.20, 0.16],
        12,
        12,
        hideColor,
        bellyShade,
      ),
      spherePart([0.19, 0.18, 0.24], [0, 0.98 + headDrop, headZ], hideColor, 14),
      spherePart([0.145, 0.125, 0.20], [0, 0.89 + headDrop, headZ + 0.22], 0x383a38, 12),
      spherePart([0.125, 0.088, 0.08], [0, 0.87 + headDrop, headZ + 0.37], 0x262827, 10),
      taperedTube(
        [[0, 1.05, -0.94], [0.02, 0.82, -1.10], [0.04, 0.50, -1.14]],
        [0.032, 0.020, 0.014],
        6,
        10,
        hideColor,
      ),
      spherePart([0.036, 0.085, 0.036], [0.04, 0.44, -1.14], 0x282927, 8),
    ];

    for (const side of [-1, 1]) {
      bodyParts.push(
        taperedTube(
          [
            [side * 0.14, 1.08 + headDrop, headZ - 0.02],
            [side * 0.38, 1.10 + headDrop, headZ - 0.12],
            [side * 0.54, 1.17 + headDrop, headZ - 0.32],
            [side * 0.44, 1.26 + headDrop, headZ - 0.50],
          ],
          [0.056, 0.044, 0.028, 0.011],
          8,
          16,
          0x706c5e,
          x => 0.86 + 0.22 * Math.sin(Math.abs(x) * 38),
        ),
      );
      bodyParts.push(
        spherePart([0.095, 0.042, 0.052], [side * 0.22, 0.99 + headDrop, headZ - 0.04], hideColor, 8, [0, 0, -side * 0.35]),
      );
      bodyParts.push(
        spherePart([0.024, 0.024, 0.024], [side * 0.165, 1.01 + headDrop, headZ + 0.10], 0x181918, 8),
      );
    }

    const buildLegGeometry = isFront => {
      const thighTop = isFront ? 0.86 : 0.90;
      return joinParts([
        taperedTube(
          [[0, 0, 0], [0, -0.36, isFront ? -0.02 : -0.06], [0, -0.68, 0.02], [0, -thighTop + 0.07, 0.03]],
          [isFront ? 0.115 : 0.135, 0.082, 0.058, 0.052],
          9,
          12,
          hideColor,
          (x, y) => 0.80 + (y + 0.9) * 0.22,
        ),
        spherePart([0.068, 0.052, 0.088], [0, -thighTop + 0.045, 0.05], 0x272826, 9),
      ]);
    };

    if (!animated) {
      for (const [lx, ly, lz, isFront] of legConfigs) {
        const legGeom = buildLegGeometry(isFront);
        legGeom.translate(lx, ly, lz);
        bodyParts.push(legGeom);
      }
      tpl = { staticGeo: joinParts(bodyParts) };
    } else {
      tpl = {
        bodyGeo: joinParts(bodyParts),
        frontLegGeo: buildLegGeometry(true),
        hindLegGeo: buildLegGeometry(false),
      };
    }
    SONG_BUFFALO_GEO_CACHE.set(buffaloKey, tpl);
  }

  const group = new THREE.Group();
  group.name = 'song-water-buffalo';

  if (!animated) {
    const mesh = new THREE.Mesh(tpl.staticGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (scale !== 1) group.scale.setScalar(scale);
    return { group, legs: [] };
  }

  const bodyMesh = new THREE.Mesh(tpl.bodyGeo, mat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);
  const legs = legConfigs.map(([lx, ly, lz, isFront]) => {
    const legMesh = new THREE.Mesh(isFront ? tpl.frontLegGeo : tpl.hindLegGeo, mat);
    legMesh.position.set(lx, ly, lz);
    legMesh.castShadow = true;
    group.add(legMesh);
    return legMesh;
  });
  if (scale !== 1) group.scale.setScalar(scale);
  return { group, legs };
}

// ============================================================================
// 宋画牧童与牧牛图点景系统（李唐《牧牛图》/「牧童归去横牛背，短笛无腔信口吹」/「牧童遥指杏花村」）
// ============================================================================
const SHEPHERD_TUNIC_PALETTE = [0x527470, 0x6b7f62, 0x8a7958, 0x4b6472, 0x7a6c54];

export function buildSongShepherdBoyParts({
  pose = 'flute', // 'flute' (骑牛横笛) | 'pointing' (骑牛遥指) | 'standing' (牵牛/持柳立姿)
  seed = 0,
} = {}) {
  const robeHex = SHEPHERD_TUNIC_PALETTE[Math.abs(Math.round(seed * 13 + 3)) % SHEPHERD_TUNIC_PALETTE.length];
  const skinHex = 0xd2ae8a;
  const trouserHex = 0x3b4542;
  const riding = pose === 'flute' || pose === 'pointing';

  // 童子身材比例（约为成人 0.76，头身比更显稚气灵动）
  // 骑牛时臀部稳坐于水牛宽阔脊背 y=1.36, z=-0.06 处，双小腿自然分开贴合牛腹两侧 rx=0.45
  const rawParts = [];

  if (riding) {
    // 1. 跨坐牛背的宽口挽膝短裤与赤踝草鞋双腿（左右跨开贴合牛背弧度，绝不穿模牛腹）
    for (const side of [-1, 1]) {
      // 大腿斜向跨出牛背
      rawParts.push(
        taperedTube(
          [
            [side * 0.11, 0.86, 0.02],
            [side * 0.34, 0.74, 0.11],
            [side * 0.54, 0.56, 0.16],
          ],
          [0.095, 0.088, 0.076],
          10,
          10,
          trouserHex,
        ),
      );
      // 挽起裤管口白边
      rawParts.push(
        taperedTube(
          [[side * 0.52, 0.58, 0.155], [side * 0.55, 0.53, 0.162]],
          [0.080, 0.078],
          9,
          5,
          0xe5dfd0,
        ),
      );
      // 稚气赤足小腿垂于牛肋外侧 + 草鞋
      rawParts.push(
        taperedTube(
          [
            [side * 0.55, 0.54, 0.16],
            [side * 0.59, 0.32, 0.12],
            [side * 0.57, 0.14, 0.09],
          ],
          [0.052, 0.044, 0.036],
          8,
          9,
          skinHex,
        ),
      );
      rawParts.push(spherePart([0.048, 0.028, 0.098], [side * 0.57, 0.11, 0.12], 0xa99260, 8, [0.22, side * 0.15, 0]));
    }
  } else {
    // 站立牧童挽裤露踝草鞋双腿
    for (const side of [-1, 1]) {
      const lx = side * 0.095;
      rawParts.push(
        loftRings(
          [
            { x: lx, y: 0.38, rx: 0.074, rz: 0.078 },
            { x: lx, y: 0.58, rx: 0.088, rz: 0.092 },
            { x: lx, y: 0.82, rx: 0.082, rz: 0.086 },
          ],
          11,
          trouserHex,
        ),
      );
      rawParts.push(
        loftRings(
          [
            { x: lx, y: 0.07, rx: 0.038, rz: 0.040 },
            { x: lx, y: 0.24, rx: 0.048, rz: 0.050 },
            { x: lx, y: 0.39, rx: 0.056, rz: 0.058 },
          ],
          10,
          skinHex,
        ),
      );
      rawParts.push(spherePart([0.050, 0.028, 0.105], [lx, 0.030, 0.035], 0xa99260, 8));
    }
  }

  // 2. 宋制交领右衽牧童短褐上衣
  rawParts.push(
    ...buildSongUpperTunicParts({
      robeHex,
      sashHex: 0xc8bfab,
      hipDrop: 0,
      peplumBottom: riding ? 0.72 : 0.60,
    }),
  );

  // 3. 总角双丫髻头面部（头略微放大 1.08 倍呈现童子神态）
  const headGroup = joinParts(
    buildSculptedHeadParts({
      baseY: 1.48,
      headgear: 'twinBuns',
      wrapColor: 0xb84335,
    }),
  );
  headGroup.translate(0, -1.48, 0);
  headGroup.scale(1.08, 1.06, 1.08);
  if (pose === 'flute') headGroup.rotateZ(-0.08);
  if (pose === 'pointing') headGroup.rotateY(-0.18);
  headGroup.translate(0, 1.48, 0);
  rawParts.push(headGroup);

  // 4. 背负斜挂竹编斗笠（横笛与立姿牧童背挂竹笠；遥指牧童可斜戴或背负竹笠）
  const backHat = createStrawHatGeometry(0.29, 0.135, 0xc4ad74);
  backHat.rotateX(-Math.PI * 0.44);
  backHat.rotateZ(0.18);
  backHat.translate(0.03, 1.16, -0.19);
  rawParts.push(backHat);
  // 胸前斜挎笠绳
  rawParts.push(
    taperedTube(
      [[-0.14, 1.34, -0.08], [0.02, 1.16, 0.162], [0.15, 0.98, -0.06]],
      [0.006, 0.006, 0.006],
      5,
      10,
      0x6e5a38,
    ),
  );

  // 5. 三种经典宋画牧童手部动态与道具（青竹横笛 / 遥指杏花村+柳枝 / 牵牛绳+牧柳）
  if (pose === 'flute') {
    // 双臂抬起执笛横吹（「短笛无腔信口吹」）
    rawParts.push(
      taperedTube(
        [[-0.175, 1.25, 0.01], [-0.24, 1.28, 0.16], [-0.08, 1.41, 0.16]],
        [0.058, 0.064, 0.044],
        9,
        10,
        robeHex,
      ),
      taperedTube(
        [[0.175, 1.25, 0.01], [0.26, 1.29, 0.17], [0.14, 1.41, 0.16]],
        [0.058, 0.064, 0.044],
        9,
        10,
        robeHex,
      ),
      ...buildSculptedHandParts([-0.06, 1.42, 0.155], -1, skinHex),
      ...buildSculptedHandParts([0.14, 1.42, 0.155], 1, skinHex),
      // 青翠横竹短笛 + 笛尾红穗
      taperedTube(
        [[-0.14, 1.425, 0.152], [0.10, 1.425, 0.152], [0.34, 1.420, 0.148]],
        [0.012, 0.012, 0.011],
        7,
        10,
        0x6f8c4f,
      ),
      taperedTube(
        [[0.33, 1.420, 0.148], [0.35, 1.34, 0.155], [0.36, 1.27, 0.148]],
        [0.006, 0.008, 0.003],
        5,
        6,
        0xb84335,
      ),
    );
  } else if (pose === 'pointing') {
    // 右臂高举遥指前方村落酒肆（「牧童遥指杏花村」），左手扶牛背执嫩绿柳枝
    rawParts.push(
      taperedTube(
        [[0.175, 1.26, 0.02], [0.27, 1.42, 0.24], [0.32, 1.56, 0.48]],
        [0.058, 0.056, 0.042],
        9,
        10,
        robeHex,
      ),
      ...buildSculptedHandParts([0.33, 1.58, 0.50], 1, skinHex),
      // 食指前伸遥指
      taperedTube([[0.33, 1.57, 0.51], [0.35, 1.61, 0.59]], [0.009, 0.006], 6, 5, skinHex),
      // 左手轻按牛肩执柳枝
      taperedTube(
        [[-0.175, 1.25, 0.01], [-0.24, 1.06, 0.14], [-0.16, 0.90, 0.26]],
        [0.058, 0.062, 0.044],
        9,
        10,
        robeHex,
      ),
      ...buildSculptedHandParts([-0.16, 0.90, 0.27], -1, skinHex),
      taperedTube(
        [[-0.16, 0.90, 0.27], [-0.34, 1.22, 0.46], [-0.50, 1.52, 0.58], [-0.62, 1.44, 0.66]],
        [0.009, 0.007, 0.005, 0.002],
        5,
        12,
        0x6e8546,
      ),
    );
  } else {
    // 站立/牵牛牧童：左手前伸牵牛绳，右手斜扛青柳牧枝
    rawParts.push(
      taperedTube(
        [[-0.175, 1.25, 0.01], [-0.22, 1.08, 0.14], [-0.18, 0.96, 0.28]],
        [0.058, 0.062, 0.044],
        9,
        10,
        robeHex,
      ),
      ...buildSculptedHandParts([-0.18, 0.96, 0.29], -1, skinHex),
      taperedTube(
        [[0.175, 1.25, 0.01], [0.25, 1.16, 0.12], [0.19, 1.28, 0.22]],
        [0.058, 0.062, 0.044],
        9,
        10,
        robeHex,
      ),
      ...buildSculptedHandParts([0.19, 1.29, 0.23], 1, skinHex),
      // 肩上青柳枝
      taperedTube(
        [[0.18, 1.24, 0.24], [0.22, 1.52, -0.10], [0.26, 1.78, -0.45], [0.30, 1.72, -0.72]],
        [0.010, 0.008, 0.005, 0.003],
        5,
        12,
        0x6a8444,
      ),
    );
  }

  // 统一按童子比例 0.76 缩放，骑姿自动落座于水牛背部 [0, 1.36 - 0.80*0.76, -0.06]
  const boyMerged = joinParts(rawParts);
  const childScale = 0.76;
  boyMerged.scale(childScale, childScale, childScale);
  if (riding) {
    boyMerged.translate(0, 1.38 - 0.80 * childScale, -0.06);
  }
  return boyMerged;
}

// 完整宋画「牧童牧牛」组合场景构建器（支持骑牛吹笛、骑牛遥指杏花村、草坡牵牛牧放，静态自动合批为单网格！）
export function buildSongPastoralScene({
  mode = 'ridingFlute', // 'ridingFlute' | 'ridingPointing' | 'tendingGrazing'
  animated = false,
  scale = 1,
  seed = 0,
} = {}) {
  const tints = [0x4a4e4b, 0x545049, 0x424746, 0x5b554c];
  const hideTint = tints[Math.abs(Math.round(seed * 7)) % tints.length];
  const grazing = mode === 'tendingGrazing' && !animated;
  const buffalo = buildSongWaterBuffalo({ scale: 1, grazing, animated, tint: hideTint });

  if (mode === 'ridingFlute' || mode === 'ridingPointing') {
    const boyGeom = buildSongShepherdBoyParts({
      pose: mode === 'ridingFlute' ? 'flute' : 'pointing',
      seed,
    });
    // 牛鼻牵绳自牛鼻环自然垂绕至牛背前方
    const headDrop = grazing ? -0.22 : 0;
    const headZ = grazing ? 1.22 : 1.15;
    const ropeGeom = taperedTube(
      [
        [0.05, 0.87 + headDrop, headZ + 0.36],
        [0.22, 0.76 + headDrop * 0.6, 0.88],
        [0.18, 1.18, 0.36],
        [0.04, 1.38, 0.08],
      ],
      [0.008, 0.008, 0.008, 0.007],
      5,
      12,
      0xb59c67,
    );
    const riderMesh = new THREE.Mesh(joinParts([boyGeom, ropeGeom]), getSongCreatureMaterial());
    riderMesh.name = 'song-shepherd-boy-rider';
    riderMesh.castShadow = true;
    riderMesh.receiveShadow = true;
    buffalo.group.add(riderMesh);
    buffalo.group.name = `song-pastoral-${mode}`;
    if (scale !== 1) buffalo.group.scale.setScalar(scale);
    return buffalo;
  }

  // 'tendingGrazing': 牧童持柳立于低头吃草的水牛身侧前方，手中麻绳自然垂悬连向牛鼻铜环！
  const group = new THREE.Group();
  group.name = 'song-pastoral-tending';
  group.add(buffalo.group);

  const boyGeom = buildSongShepherdBoyParts({ pose: 'standing', seed });
  boyGeom.rotateY(-2.35);
  boyGeom.translate(0.78, 0, 1.62);

  const tetherGeom = taperedTube(
    [
      [0.04, 0.66, 1.56],
      [0.36, 0.52, 1.54],
      [0.64, 0.73, 1.46],
    ],
    [0.008, 0.008, 0.007],
    5,
    12,
    0xb89f68,
  );
  const boyAndRope = new THREE.Mesh(joinParts([boyGeom, tetherGeom]), getSongCreatureMaterial());
  boyAndRope.name = 'song-shepherd-boy-standing';
  boyAndRope.castShadow = true;
  boyAndRope.receiveShadow = true;
  group.add(boyAndRope);

  if (scale !== 1) group.scale.setScalar(scale);
  return { group, legs: buffalo.legs };
}

// 竹筏鱼鹰（鸬鹚）精细点景模型（支持敛翅伫立与展翅晾羽两种姿态）
export function buildSongCormorant(options = 1) {
  const scale = typeof options === 'number' ? options : (options?.scale ?? 1);
  const spread = typeof options === 'object' && Boolean(options?.spreadWings);
  const cormKey = spread ? 'spread' : 'folded';
  let geo = SONG_CORMORANT_GEO_CACHE.get(cormKey);
  if (!geo) {
    const parts = [
      loftRings(
        [
          { y: 0.08, z: -0.10, rx: 0.055, rz: 0.055 },
          { y: 0.22, z: -0.03, rx: 0.105, rz: 0.115 },
          { y: 0.38, z: 0.03, rx: 0.095, rz: 0.102 },
          { y: 0.48, z: 0.06, rx: 0.058, rz: 0.062 },
        ],
        12,
        0x222c28,
        (x, y) => 0.88 + y * 0.35,
      ),
      spread
        ? spherePart([0.22, 0.035, 0.11], [-0.21, 0.34, -0.02], 0x2d3b35, 10, [0.16, 0.12, 0.24])
        : spherePart([0.042, 0.145, 0.095], [-0.088, 0.29, -0.01], 0x2d3b35, 10, [0.28, 0, 0.12]),
      spread
        ? spherePart([0.22, 0.035, 0.11], [0.21, 0.34, -0.02], 0x2d3b35, 10, [0.16, -0.12, -0.24])
        : spherePart([0.042, 0.145, 0.095], [0.088, 0.29, -0.01], 0x2d3b35, 10, [0.28, 0, -0.12]),
      taperedTube(
        [[0, 0.46, 0.06], [0, 0.58, 0.03], [0, 0.69, 0.07], [0, 0.76, 0.12]],
        [0.048, 0.036, 0.032, 0.035],
        8,
        12,
        0x1e2724,
      ),
      spherePart([0.042, 0.044, 0.058], [0, 0.77, 0.135], 0x202925, 10),
      spherePart([0.028, 0.032, 0.036], [0, 0.745, 0.158], 0xcac2a8, 8),
      taperedTube(
        [[0, 0.768, 0.18], [0, 0.764, 0.28], [0, 0.744, 0.33]],
        [0.019, 0.011, 0.004],
        7,
        10,
        0xc3a258,
      ),
      taperedTube([[0, 0.12, -0.09], [0, 0.03, -0.24]], [0.046, 0.022], 6, 6, 0x1a211e),
      spherePart([0.035, 0.016, 0.055], [-0.042, 0.015, 0.02], 0x3b3528, 7),
      spherePart([0.035, 0.016, 0.055], [0.042, 0.015, 0.02], 0x3b3528, 7),
    ];
    geo = joinParts(parts);
    SONG_CORMORANT_GEO_CACHE.set(cormKey, geo);
  }
  const mesh = new THREE.Mesh(geo, getSongCreatureMaterial());
  mesh.name = 'song-cormorant';
  mesh.castShadow = true;
  if (scale !== 1) mesh.scale.setScalar(scale);
  return mesh;
}

// 宋画凌云丹顶白鹤（供 ambient-life.js 鹤群实例化使用）
export function createCraneGeometries() {
  const silkWhite = 0xf4f0e2;
  const warmIvory = 0xe5e1d0;
  const inkFeather = 0x1d2523;

  const bodyParts = [
    spherePart([0.21, 0.20, 0.56], [0, 0, 0.04], silkWhite, 14, null, (x, y) => 0.94 + y * 0.25),
    spherePart([0.165, 0.12, 0.32], [0, 0.03, 0.52], inkFeather, 10),
    taperedTube(
      [[0, 0.04, -0.38], [0, 0.11, -0.68], [0, 0.15, -0.96], [0, 0.17, -1.16]],
      [0.092, 0.055, 0.042, 0.046],
      9,
      14,
      silkWhite,
    ),
    taperedTube(
      [[0, 0.08, -0.64], [0, 0.12, -0.92], [0, 0.14, -1.12]],
      [0.036, 0.028, 0.026],
      7,
      10,
      inkFeather,
    ),
    spherePart([0.068, 0.066, 0.115], [0, 0.175, -1.20], silkWhite, 10),
    spherePart([0.042, 0.024, 0.068], [0, 0.228, -1.21], 0xb2382a, 8),
    taperedTube([[0, 0.168, -1.29], [0, 0.158, -1.62]], [0.028, 0.005], 7, 8, 0xb5a673),
    taperedTube([[-0.065, -0.08, 0.38], [-0.052, -0.11, 0.88], [-0.048, -0.12, 1.38]], [0.018, 0.011, 0.008], 6, 8, 0x28302d),
    taperedTube([[0.065, -0.08, 0.38], [0.052, -0.11, 0.88], [0.048, -0.12, 1.38]], [0.018, 0.011, 0.008], 6, 8, 0x28302d),
  ];
  const body = joinParts(bodyParts);

  function buildWing(side = 1) {
    const cols = 16;
    const rows = 5;
    const positions = [];
    const colors = [];
    const uvs = [];
    const indices = [];
    const whiteC = new THREE.Color(silkWhite);
    const ivoryC = new THREE.Color(warmIvory);
    const inkC = new THREE.Color(inkFeather);
    const c = new THREE.Color();

    for (let i = 0; i <= cols; i++) {
      const t = i / cols;
      const span = side * (0.10 + t * 1.62);
      const archY = 0.095 * Math.sin(t * Math.PI * 0.92) - 0.04 * t * t;
      const sweepZ = 0.28 * t * t - 0.06 * t;
      const chord = 0.62 * Math.pow(1 - t * 0.82, 0.58) + 0.05;
      const primaryNotch = t > 0.62 && i % 2 === 1 ? 0.11 * (t - 0.55) : 0;

      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        const camber = 0.036 * Math.sin(v * Math.PI) * (1 - t * 0.45);
        const z = sweepZ + (v - 0.30) * chord + (v > 0.78 ? primaryNotch : 0);
        positions.push(span, archY + camber, z);
        uvs.push(t, v);

        const inkMask = Math.max(
          THREE.MathUtils.smoothstep(t, 0.72, 0.90),
          THREE.MathUtils.smoothstep(v, 0.66, 0.86) * THREE.MathUtils.smoothstep(t, 0.18, 0.42),
        );
        c.copy(whiteC).lerp(ivoryC, v * 0.35).lerp(inkC, inkMask);
        colors.push(c.r, c.g, c.b);
      }
    }
    const stride = rows + 1;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const a = i * stride + j;
        const b = a + stride;
        if (side > 0) {
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        } else {
          indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  return {
    body,
    rightWing: buildWing(1),
    leftWing: buildWing(-1),
  };
}

// ============================================================================
// 宋画「寒江独钓 / 矶石垂纶」银须钓叟（白眉银髯 + 青箬笠绿蓑衣 + 竹马扎/蒲团 + 弯竹长竿垂丝苇漂 + 鱼篓酒葫芦）
// ============================================================================
export function buildSongOldAngler({
  onStool = true,
  hat = true,
  cape = true,
  rodLength = 2.75,
  dropToWaterY = -0.82,
  scale = 1,
  seed = 0,
} = {}) {
  const robePalette = [0x465d66, 0x586b60, 0x6c6452, 0x3f525c];
  const robeHex = robePalette[Math.abs(Math.round(seed * 11)) % robePalette.length];
  const skinHex = 0xcba37c;
  const beardWhite = 0xeeeae0;
  const seatH = onStool ? 0.34 : 0.08;
  const hipDrop = onStool ? -0.38 : -0.62;
  const rawParts = [];

  // 1. 坐具：交脚竹马扎或蒲草圆垫
  if (onStool) {
    for (const sx of [-0.15, 0.15]) {
      rawParts.push(
        taperedTube([[sx, 0.01, -0.14], [sx, seatH, 0.12]], [0.016, 0.016], 6, 6, 0x6e5838),
        taperedTube([[sx, 0.01, 0.14], [sx, seatH, -0.12]], [0.016, 0.016], 6, 6, 0x6e5838),
      );
    }
    rawParts.push(
      taperedTube([[-0.18, seatH, -0.12], [0.18, seatH, -0.12]], [0.018, 0.018], 6, 6, 0x7c6440),
      taperedTube([[-0.18, seatH, 0.12], [0.18, seatH, 0.12]], [0.018, 0.018], 6, 6, 0x7c6440),
      boxPart([0.34, 0.025, 0.24], [0, seatH + 0.005, 0], 0xc4ae78),
    );
  } else {
    rawParts.push(spherePart([0.28, 0.065, 0.26], [0, 0.045, 0.02], 0xbda772, 12));
  }

  // 2. 屈膝稳坐双腿与草鞋
  for (const side of [-1, 1]) {
    const kneeX = side * 0.16, kneeY = seatH + 0.14, kneeZ = 0.28;
    const footX = side * (onStool ? 0.14 : 0.10), footZ = onStool ? 0.34 : 0.22;
    rawParts.push(
      taperedTube(
        [[side * 0.10, seatH + 0.08, 0.02], [kneeX, kneeY, kneeZ], [footX, 0.05, footZ]],
        [0.088, 0.078, 0.056],
        9,
        10,
        0x364142,
      ),
      spherePart([0.052, 0.028, 0.11], [footX, 0.028, footZ + 0.04], 0xa68f5d, 8),
    );
  }

  // 3. 微前倾垂钓躯干 + 蓑衣披肩
  rawParts.push(
    ...buildSongUpperTunicParts({
      robeHex,
      sashHex: 0x2c3638,
      hipDrop,
      peplumBottom: seatH + 0.04,
    }),
  );
  if (cape) {
    rawParts.push(
      loftRings(
        [
          { y: 0.72 + hipDrop, rx: 0.28, rzFront: 0.22, rzBack: 0.24, pleat: 0.048, pleatFreq: 14 },
          { y: 1.06 + hipDrop, rx: 0.25, rzFront: 0.19, rzBack: 0.21, pleat: 0.036, pleatFreq: 14 },
          { y: 1.32 + hipDrop, rx: 0.17, rzFront: 0.14, rzBack: 0.15 },
        ],
        16,
        0x7d6e46,
        (x, y) => 0.84 + 0.20 * Math.sin(x * 36 + y * 18),
      ),
    );
  }

  // 4. 银须白眉老叟头部 + 青箬笠
  const headY = 1.44 + hipDrop;
  rawParts.push(
    ...buildSculptedHeadParts({
      baseY: headY,
      headgear: hat ? 'strawHat' : 'clothWrap',
      wrapColor: 0x5c6862,
    }),
    // 飘拂三缕银白长髯与白寿眉（「孤舟蓑笠翁」神韵核心！）
    taperedTube(
      [[0, headY - 0.055, 0.095], [0, headY - 0.16, 0.112], [0.01, headY - 0.28, 0.098]],
      [0.032, 0.024, 0.007],
      7,
      10,
      beardWhite,
    ),
    taperedTube(
      [[-0.036, headY - 0.048, 0.082], [-0.048, headY - 0.15, 0.094]],
      [0.016, 0.005],
      6,
      7,
      beardWhite,
    ),
    taperedTube(
      [[0.036, headY - 0.048, 0.082], [0.048, headY - 0.15, 0.094]],
      [0.016, 0.005],
      6,
      7,
      beardWhite,
    ),
    taperedTube([[-0.052, headY + 0.028, 0.092], [-0.016, headY + 0.032, 0.098]], [0.007, 0.005], 5, 5, beardWhite),
    taperedTube([[0.052, headY + 0.028, 0.092], [0.016, headY + 0.032, 0.098]], [0.007, 0.005], 5, 5, beardWhite),
  );

  // 5. 双手持握青竹长钓竿 + 柔韧弯弧竿梢 + 垂丝钓线 + 朱白苇漂
  const handY = 1.04 + hipDrop;
  rawParts.push(
    taperedTube([[-0.17, 1.24 + hipDrop, 0.02], [-0.14, handY + 0.04, 0.20], [-0.04, handY, 0.34]], [0.058, 0.054, 0.042], 8, 9, robeHex),
    taperedTube([[0.17, 1.24 + hipDrop, 0.02], [0.15, handY + 0.05, 0.22], [0.05, handY + 0.03, 0.42]], [0.058, 0.054, 0.042], 8, 9, robeHex),
    ...buildSculptedHandParts([-0.04, handY, 0.35], -1, skinHex),
    ...buildSculptedHandParts([0.05, handY + 0.03, 0.43], 1, skinHex),
  );

  const tipY = handY + 0.92;
  const tipZ = 0.36 + rodLength;
  rawParts.push(
    taperedTube(
      [
        [-0.02, handY - 0.04, 0.24],
        [0.02, handY + 0.36, 0.36 + rodLength * 0.36],
        [0.01, handY + 0.78, 0.36 + rodLength * 0.74],
        [0, tipY, tipZ],
      ],
      [0.017, 0.012, 0.007, 0.0032],
      6,
      16,
      0x688548,
    ),
    // 垂丝细线直落水面
    taperedTube(
      [[0, tipY, tipZ], [0, (tipY + dropToWaterY) * 0.5, tipZ + 0.03], [0, dropToWaterY, tipZ + 0.04]],
      [0.0022, 0.0020, 0.0020],
      4,
      8,
      0xe6e2d3,
    ),
    // 水面朱白双色苇漂
    spherePart([0.016, 0.048, 0.016], [0, dropToWaterY + 0.02, tipZ + 0.04], 0xf5f1e6, 7),
    spherePart([0.018, 0.022, 0.018], [0, dropToWaterY + 0.055, tipZ + 0.04], 0xc93b2b, 7),
  );

  // 6. 身畔竹编鱼篓与朱红小酒葫芦
  rawParts.push(
    loftRings(
      [
        { x: 0.38, z: 0.08, y: 0.01, rx: 0.13, rz: 0.13 },
        { x: 0.38, z: 0.08, y: 0.16, rx: 0.17, rz: 0.17, pleat: 0.025, pleatFreq: 10 },
        { x: 0.38, z: 0.08, y: 0.30, rx: 0.095, rz: 0.095 },
        { x: 0.38, z: 0.08, y: 0.36, rx: 0.11, rz: 0.11 },
      ],
      12,
      0xb69c65,
    ),
    spherePart([0.068, 0.072, 0.068], [-0.32, 0.07, 0.10], 0xc2924c, 8),
    spherePart([0.045, 0.052, 0.045], [-0.32, 0.165, 0.10], 0xc2924c, 8),
    spherePart([0.018, 0.022, 0.018], [-0.32, 0.215, 0.10], 0xb2382a, 6),
  );

  const mesh = new THREE.Mesh(joinParts(rawParts), getSongCreatureMaterial());
  mesh.name = 'song-old-angler';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (scale !== 1) mesh.scale.setScalar(scale);
  return {
    mesh,
    floatOffsetZ: (tipZ + 0.04) * scale,
  };
}

// ============================================================================
// 宋画长耳小灰驴（范宽《谿山行旅图》/ 村头拉磨毛驴 / 酒肆驮粮蹇驴，支持四肢动态行走！）
// ============================================================================
export function buildSongDonkey({
  scale = 1,
  harnessed = false,
  packSacks = false,
  animated = false,
  seed = 0,
} = {}) {
  const coatPalette = [0x6e6c66, 0x7b756c, 0x62605b, 0x786e62];
  const coatHex = coatPalette[Math.abs(Math.round(seed * 7)) % coatPalette.length];
  const muzzleWhite = 0xdcd7cb;
  const maneDark = 0x2e2c29;
  const mat = getSongCreatureMaterial();
  const legPositions = [
    [-0.14, 0.66, 0.34],
    [0.14, 0.66, 0.34],
    [-0.15, 0.66, -0.38],
    [0.15, 0.66, -0.38],
  ];
  const donkeyKey = `${harnessed ? 1 : 0}|${packSacks ? 1 : 0}|${animated ? 1 : 0}|${coatHex}`;
  let tpl = SONG_DONKEY_GEO_CACHE.get(donkeyKey);
  if (!tpl) {
    const bodyParts = [
      // 紧实圆润驴躯（灰背浅腹渐变）
      loftSpine(
        [
          { y: 0.78, z: -0.56, rx: 0.16, ry: 0.17 },
          { y: 0.80, z: -0.32, rx: 0.24, ry: 0.25 },
          { y: 0.79, z: 0.02, rx: 0.25, ry: 0.27 },
          { y: 0.81, z: 0.34, rx: 0.22, ry: 0.24 },
          { y: 0.82, z: 0.50, rx: 0.16, ry: 0.17 },
        ],
        14,
        coatHex,
        (x, y) => (y < 0.65 ? 1.18 : 0.90 + (y - 0.65) * 0.28),
      ),
      taperedTube([[0, 0.82, 0.44], [0, 1.02, 0.62], [0, 1.18, 0.74]], [0.16, 0.13, 0.10], 10, 10, coatHex),
      taperedTube([[0, 0.92, 0.44], [0, 1.10, 0.58], [0, 1.26, 0.70]], [0.028, 0.032, 0.022], 6, 8, maneDark),
      spherePart([0.115, 0.115, 0.16], [0, 1.20, 0.78], coatHex, 12, [0.32, 0, 0]),
      spherePart([0.088, 0.082, 0.13], [0, 1.12, 0.92], muzzleWhite, 10, [0.35, 0, 0]),
      taperedTube([[-0.065, 1.27, 0.74], [-0.125, 1.44, 0.72], [-0.145, 1.56, 0.71]], [0.036, 0.032, 0.012], 7, 8, coatHex, null, 0.52),
      taperedTube([[0.065, 1.27, 0.74], [0.125, 1.44, 0.72], [0.145, 1.56, 0.71]], [0.036, 0.032, 0.012], 7, 8, coatHex, null, 0.52),
      taperedTube([[0, 0.82, -0.56], [0, 0.62, -0.68], [0, 0.44, -0.70]], [0.024, 0.016, 0.012], 6, 8, coatHex),
      spherePart([0.028, 0.068, 0.028], [0, 0.39, -0.70], maneDark, 7),
    ];

    for (const side of [-1, 1]) {
      bodyParts.push(spherePart([0.018, 0.018, 0.018], [side * 0.098, 1.21, 0.82], 0x191918, 7));
    }

    if (harnessed) {
      bodyParts.push(
        taperedTube([[-0.18, 0.82, 0.42], [0, 0.98, 0.50], [0.18, 0.82, 0.42]], [0.028, 0.032, 0.028], 6, 8, 0x6b5134),
        boxPart([0.23, 0.045, 0.08], [0, 1.21, 0.82], 0xb89e6c),
      );
    }
    if (packSacks) {
      bodyParts.push(
        boxPart([0.56, 0.12, 0.44], [0, 1.04, -0.02], 0x6c5134),
        spherePart([0.16, 0.22, 0.28], [-0.28, 0.92, -0.02], 0xd2c49e, 10, [0, 0, 0.25]),
        spherePart([0.16, 0.22, 0.28], [0.28, 0.92, -0.02], 0xcab88e, 10, [0, 0, -0.25]),
      );
    }

    const buildLeg = () =>
      joinParts([
        taperedTube([[0, 0, 0], [0, -0.32, -0.02], [0, -0.60, 0.01]], [0.068, 0.044, 0.034], 8, 9, coatHex),
        spherePart([0.042, 0.038, 0.052], [0, -0.63, 0.02], 0x252523, 8),
      ]);

    if (!animated) {
      for (const [lx, ly, lz] of legPositions) {
        const lg = buildLeg();
        lg.translate(lx, ly, lz);
        bodyParts.push(lg);
      }
      tpl = { staticGeo: joinParts(bodyParts) };
    } else {
      tpl = { bodyGeo: joinParts(bodyParts), legGeo: buildLeg() };
    }
    SONG_DONKEY_GEO_CACHE.set(donkeyKey, tpl);
  }

  const group = new THREE.Group();
  group.name = 'song-donkey';
  if (!animated) {
    const mesh = new THREE.Mesh(tpl.staticGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (scale !== 1) group.scale.setScalar(scale);
    return { group, legs: [] };
  }

  const bodyMesh = new THREE.Mesh(tpl.bodyGeo, mat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);
  const legs = legPositions.map(([lx, ly, lz]) => {
    const lm = new THREE.Mesh(tpl.legGeo, mat);
    lm.position.set(lx, ly, lz);
    lm.castShadow = true;
    group.add(lm);
    return lm;
  });
  if (scale !== 1) group.scale.setScalar(scale);
  return { group, legs };
}

// ============================================================================
// 宋画百兽翎毛草虫生灵几何库（供全卷 InstancedMesh 高性能渲染：田园犬、卧猫、白山羊、涉水白鹭、绿头鸭、梅花鹿、锦鲤、彩蝶、红蜻蜓、石龟）
// ============================================================================
let cachedMenagerie = null;

export function createMenagerieGeometries() {
  if (cachedMenagerie) return cachedMenagerie;

  // 1. 中华田园犬（立耳、金钱卷尾、饱满胸腹、朱红项圈，默认土黄毛色并支持实例染色）
  const dog = joinParts([
    loftSpine(
      [
        { y: 0.34, z: -0.25, rx: 0.085, ry: 0.09 },
        { y: 0.35, z: -0.05, rx: 0.115, ry: 0.125 },
        { y: 0.37, z: 0.16, rx: 0.125, ry: 0.138 },
        { y: 0.39, z: 0.27, rx: 0.088, ry: 0.096 },
      ],
      12,
      0xc99a52,
      (x, y) => (y < 0.29 ? 1.18 : 0.92 + (y - 0.29) * 0.42),
    ),
    taperedTube([[0, 0.39, 0.22], [0, 0.50, 0.31]], [0.082, 0.068], 9, 6, 0xc99a52),
    taperedTube([[-0.072, 0.44, 0.26], [0, 0.44, 0.33], [0.072, 0.44, 0.26]], [0.016, 0.016, 0.016], 5, 6, 0xb2382a),
    spherePart([0.082, 0.078, 0.095], [0, 0.53, 0.35], 0xc99a52, 10),
    spherePart([0.048, 0.044, 0.078], [0, 0.50, 0.44], 0xdfbe84, 8),
    spherePart([0.018, 0.016, 0.018], [0, 0.515, 0.51], 0x1e1d1b, 6),
    spherePart([0.028, 0.055, 0.024], [-0.055, 0.60, 0.33], 0xa87b3a, 7, [0.25, 0, 0.22]),
    spherePart([0.028, 0.055, 0.024], [0.055, 0.60, 0.33], 0xa87b3a, 7, [0.25, 0, -0.22]),
    // 金钱卷尾
    taperedTube([[0, 0.38, -0.25], [0, 0.50, -0.33], [0.02, 0.56, -0.25], [0.01, 0.49, -0.19]], [0.028, 0.024, 0.018, 0.012], 6, 10, 0xc99a52),
    taperedTube([[-0.075, 0.32, 0.19], [-0.075, 0.02, 0.20]], [0.034, 0.022], 6, 5, 0xc99a52),
    taperedTube([[0.075, 0.32, 0.19], [0.075, 0.02, 0.20]], [0.034, 0.022], 6, 5, 0xc99a52),
    taperedTube([[-0.078, 0.32, -0.20], [-0.078, 0.02, -0.21]], [0.038, 0.022], 6, 5, 0xc99a52),
    taperedTube([[0.078, 0.32, -0.20], [0.078, 0.02, -0.21]], [0.038, 0.022], 6, 5, 0xc99a52),
  ]);

  // 行走中的狸花猫。腿在髋部与肩部以下独立弯曲，四只脚掌贴地。
  const tabby=(x,y,z)=>Math.max(.36,.78+(y-.22)*1.9+.11*Math.sin(z*112+y*28+x*19));
  const catParts=[
    loftSpine([
      {z:-.19,y:.213,rx:.046,ry:.055},{z:-.143,y:.214,rx:.079,ry:.084},
      {z:-.066,y:.216,rx:.074,ry:.075},{z:.038,y:.201,rx:.068,ry:.084},
      {z:.116,y:.215,rx:.076,ry:.093},{z:.168,y:.245,rx:.058,ry:.068},
    ],14,0xc88749,tabby),
    spherePart([.057,.098,.081],[0,.246,.125],0xe8d6bb,10,[.44,0,0]),
    spherePart([.077,.068,.074],[0,.31,.17],0xc38246,13,null,tabby),
    spherePart([.044,.036,.046],[0,.288,.209],0xf1e6d8,10),
    spherePart([.012,.008,.008],[0,.302,.255],0x874b44,7),
    taperedTube([[0,.229,-.17],[.01,.223,-.246],[.04,.288,-.317],[.072,.422,-.33],[.055,.472,-.296]],
      [.023,.021,.018,.016,.01],8,22,0xa66a3b,(x,y,z)=>.7+.28*Math.sin(112*(y-z*.58))),
    spherePart([.013,.016,.015],[.055,.472,-.296],0x64432e,7),
  ];
  for(const s of [-1,1]){
    catParts.push(
      taperedTube([[s*.05,.331,.153],[s*.049,.37,.162],[s*.059,.406,.16]],[.037,.024,.002],6,5,0xaf713c,null,.56),
      taperedTube([[s*.048,.348,.182],[s*.049,.369,.183],[s*.058,.399,.166]],[.017,.012,.002],5,4,0xda967b,null,.42),
      spherePart([.014,.012,.008],[s*.035,.319,.235],0xbace7a,8,[0,s*.43,s*.16]),
      spherePart([.005,.010,.004],[s*.037,.32,.241],0x181713,7),
      spherePart([.0028,.0028,.0028],[s*.035,.324,.245],0xfff5df,5),
      spherePart([.026,.018,.021],[s*.018,.289,.239],0xefdec6,8),
      taperedTube([[s*.049,.236,.116],[s*.052,.149,.092],[s*.053,.072,.127],[s*.055,.025,.131]],
        [.035,.025,.015,.018],8,8,0xcc884d,tabby),
      taperedTube([[s*.055,.222,-.133],[s*.061,.144,-.104],[s*.065,.094,-.169],[s*.064,.026,-.14]],
        [.049,.038,.018,.015],8,9,0xc07c46,tabby),
      spherePart([.025,.019,.035],[s*.055,.019,.145],0xeedcc3,8),
      spherePart([.023,.018,.034],[s*.064,.018,-.124],0xf1e8d8,8),
    );
    for(let j=0;j<3;j++)catParts.push(taperedTube([[s*.029,.289,.248],[s*.062,.288,.25],[s*.102,.275+.012*j,.236+j*.007]],[.0014,.001,.0004],4,4,0xe9dfc8));
  }
  const cat=joinParts(catParts);

  // 3. 草坡白山羊（弯角、白髯、素白绒毛）
  const goat = hillsideGoat({ spherePart, loftSpine, taperedTube, joinParts });

  // 4. 水田涉水白鹭（「漠漠水田飞白鹭」：修长双涉足 + 雪白流线羽身 + S 曲长颈 + 金黄尖喙）
  const egret = joinParts([
    taperedTube([[-0.042, 0.42, 0], [-0.042, 0.20, -0.02], [-0.042, -0.08, 0]], [0.014, 0.010, 0.009], 5, 6, 0x3b3d35),
    taperedTube([[0.042, 0.42, 0.02], [0.042, 0.22, 0.06], [0.042, 0.08, 0.02]], [0.014, 0.010, 0.008], 5, 6, 0x3b3d35),
    spherePart([0.11, 0.105, 0.24], [0, 0.46, -0.02], 0xf8f6ee, 11, [-0.22, 0, 0]),
    taperedTube([[0, 0.42, -0.18], [0, 0.34, -0.34]], [0.065, 0.015], 6, 5, 0xf4f1e6),
    taperedTube(
      [[0, 0.50, 0.14], [0, 0.64, 0.10], [0, 0.79, 0.16], [0, 0.88, 0.20]],
      [0.042, 0.024, 0.020, 0.024],
      7,
      12,
      0xfaf8f2,
    ),
    spherePart([0.034, 0.034, 0.052], [0, 0.89, 0.21], 0xfaf8f2, 8),
    // 脑后两缕白鹭丝状饰羽
    taperedTube([[0, 0.90, 0.18], [0, 0.86, 0.05]], [0.008, 0.002], 4, 5, 0xf8f6ee),
    taperedTube([[0, 0.885, 0.25], [0, 0.865, 0.41]], [0.014, 0.002], 6, 6, 0xdba834),
  ]);

  // 5. 春江绿头野鸭（「春江水暖鸭先知」：翠绿鸭首 + 白颈环 + 栗色前胸 + 灰褐羽翼）
  const mallard = joinParts([
    spherePart([0.13, 0.095, 0.22], [0, 0.05, -0.02], 0x867865, 10),
    spherePart([0.115, 0.088, 0.12], [0, 0.065, 0.11], 0x6e3f2d, 9),
    taperedTube([[0, 0.09, -0.18], [0, 0.14, -0.28]], [0.048, 0.014], 6, 5, 0xf0ece0),
    taperedTube([[0, 0.09, 0.15], [0, 0.17, 0.18]], [0.042, 0.038], 7, 5, 0xf5f2e8),
    taperedTube([[0, 0.16, 0.18], [0, 0.24, 0.20]], [0.038, 0.036], 8, 5, 0x1d5b47),
    spherePart([0.044, 0.044, 0.058], [0, 0.255, 0.21], 0x1f634d, 9),
    taperedTube([[0, 0.25, 0.26], [0, 0.24, 0.34]], [0.020, 0.012], 6, 5, 0xcfa338, null, 0.55),
  ]);

  // 6. 松林梅花鹿（《丹枫呦鹿图》神韵：修长关节四肢 + 浑圆栗黄梅花白斑鹿躯 + 灵秀鹿首杏眼 + 分叉珊瑚鹿角）
  const deer = joinParts([
    loftSpine(
      [
        { y: 0.74, z: -0.35, rx: 0.115, ry: 0.13 },
        { y: 0.75, z: -0.13, rx: 0.148, ry: 0.165 },
        { y: 0.76, z: 0.10, rx: 0.158, ry: 0.182 },
        { y: 0.78, z: 0.27, rx: 0.135, ry: 0.155 },
      ],
      14,
      0xb87842,
      // 模拟背部与体侧梅花白斑、浅白腹毛与雪白臀斑
      (x, y, z) => {
        if (y < 0.64) return 1.32;
        if (z < -0.34 && y > 0.68) return 1.28;
        const spot = Math.sin(x * 32 + z * 8) * Math.cos(z * 25 - y * 21);
        return spot > 0.58 ? 1.38 : 0.92 + (y - 0.64) * 0.28;
      },
    ),
    taperedTube(
      [[0, 0.79, 0.24], [0, 1.04, 0.38], [0, 1.22, 0.44]],
      [0.112, 0.076, 0.060],
      10,
      9,
      0xba7a44,
      (x, y, z) => (z > 0.39 && Math.abs(x) < 0.035 ? 1.22 : 0.96),
    ),
    spherePart([0.074, 0.074, 0.125], [0, 1.24, 0.49], 0xbe7e48, 11, [0.22, 0, 0]),
    spherePart([0.046, 0.044, 0.085], [0, 1.20, 0.58], 0xc98c56, 9, [0.26, 0, 0]),
    spherePart([0.018, 0.015, 0.018], [0, 1.19, 0.65], 0x221d1a, 6),
    spherePart([0.014, 0.014, 0.014], [-0.062, 1.255, 0.52], 0x1b1715, 6),
    spherePart([0.014, 0.014, 0.014], [0.062, 1.255, 0.52], 0x1b1715, 6),
    spherePart([0.032, 0.072, 0.026], [-0.078, 1.30, 0.44], 0xb2723c, 7, [0, 0, 0.48]),
    spherePart([0.032, 0.072, 0.026], [0.078, 1.30, 0.44], 0xb2723c, 7, [0, 0, -0.48]),
    // 分叉珊瑚鹿角
    taperedTube([[-0.035, 1.30, 0.45], [-0.088, 1.47, 0.39], [-0.115, 1.60, 0.44]], [0.015, 0.011, 0.005], 6, 8, 0xdcd0b4),
    taperedTube([[-0.076, 1.43, 0.41], [-0.038, 1.52, 0.49]], [0.010, 0.004], 5, 5, 0xdcd0b4),
    taperedTube([[0.035, 1.30, 0.45], [0.088, 1.47, 0.39], [0.115, 1.60, 0.44]], [0.015, 0.011, 0.005], 6, 8, 0xdcd0b4),
    taperedTube([[0.076, 1.43, 0.41], [0.038, 1.52, 0.49]], [0.010, 0.004], 5, 5, 0xdcd0b4),
    spherePart([0.034, 0.068, 0.034], [0, 0.79, -0.41], 0xf4eee2, 7, [-0.42, 0, 0]),
    // 修长关节四肢与乌黑偶蹄
    taperedTube([[-0.095, 0.68, 0.24], [-0.095, 0.36, 0.23], [-0.095, 0.03, 0.25]], [0.048, 0.026, 0.019], 7, 7, 0xb0703a),
    taperedTube([[0.095, 0.68, 0.24], [0.095, 0.36, 0.23], [0.095, 0.03, 0.25]], [0.048, 0.026, 0.019], 7, 7, 0xb0703a),
    taperedTube([[-0.098, 0.70, -0.26], [-0.098, 0.37, -0.30], [-0.098, 0.03, -0.27]], [0.056, 0.028, 0.019], 7, 7, 0xb0703a),
    taperedTube([[0.098, 0.70, -0.26], [0.098, 0.37, -0.30], [0.098, 0.03, -0.27]], [0.056, 0.028, 0.019], 7, 7, 0xb0703a),
    spherePart([0.024, 0.024, 0.032], [-0.095, 0.022, 0.26], 0x24201d, 6),
    spherePart([0.024, 0.024, 0.032], [0.095, 0.022, 0.26], 0x24201d, 6),
    spherePart([0.024, 0.024, 0.032], [-0.098, 0.022, -0.26], 0x24201d, 6),
    spherePart([0.024, 0.024, 0.032], [0.098, 0.022, -0.26], 0x24201d, 6),
  ]);

  // 7. 荷间游鱼锦鲤（流线纺锤鱼身 + 舒展胸鳍 + 飘逸分叉尾鳍，支持顶点着色器 S 形摆尾游动！）
  const koi=riverKoi();

  // 8. 翩跹彩蝶（沿 X 轴对称展开前后双翅，顶点着色器按 |x| 拍翅飞舞）
  const butterfly = joinParts([
    taperedTube([[0, 0, -0.045], [0, 0, 0.045]], [0.008, 0.009], 5, 4, 0x2f2b26),
    spherePart([0.075, 0.004, 0.062], [-0.068, 0.008, 0.018], 0xf7f1df, 7, [0, 0.22, 0.12]),
    spherePart([0.075, 0.004, 0.062], [0.068, 0.008, 0.018], 0xf7f1df, 7, [0, -0.22, -0.12]),
    spherePart([0.055, 0.004, 0.052], [-0.050, 0.006, -0.036], 0xf2c97d, 7),
    spherePart([0.055, 0.004, 0.052], [0.050, 0.006, -0.036], 0xf2c97d, 7),
  ]);

  // 9. 立荷红蜻蜓（「小荷才露尖尖角，早有蜻蜓立上头」：朱红细长腹节 + 复眼 + 四片纱翼）
  const dragonfly = joinParts([
    spherePart([0.018, 0.016, 0.018], [0, 0.01, 0.065], 0xb82d24, 7),
    spherePart([0.020, 0.020, 0.032], [0, 0.01, 0.035], 0xc9382c, 7),
    taperedTube([[0, 0.01, 0.018], [0, 0.012, -0.12]], [0.009, 0.004], 5, 6, 0xd83f31),
    spherePart([0.095, 0.0025, 0.018], [-0.088, 0.018, 0.042], 0xeaf2ee, 6, [0, 0.10, 0]),
    spherePart([0.095, 0.0025, 0.018], [0.088, 0.018, 0.042], 0xeaf2ee, 6, [0, -0.10, 0]),
    spherePart([0.085, 0.0025, 0.016], [-0.080, 0.016, 0.018], 0xeaf2ee, 6, [0, -0.12, 0]),
    spherePart([0.085, 0.0025, 0.016], [0.080, 0.016, 0.018], 0xeaf2ee, 6, [0, 0.12, 0]),
  ]);

  // 10. 临水晒背石龟（青褐甲壳 + 探首观水）
  const turtle = joinParts([
    spherePart([0.13, 0.068, 0.165], [0, 0.048, 0], 0x43523f, 10, null, (x, y, z) => 0.86 + 0.22 * Math.cos(x * 28) * Math.cos(z * 22)),
    taperedTube([[0, 0.045, 0.14], [0, 0.085, 0.22]], [0.028, 0.022], 6, 5, 0x5c6b4e),
    spherePart([0.026, 0.024, 0.036], [0, 0.092, 0.235], 0x5c6b4e, 7),
    spherePart([0.036, 0.020, 0.048], [-0.11, 0.022, 0.09], 0x536247, 6, [0, 0.5, 0]),
    spherePart([0.036, 0.020, 0.048], [0.11, 0.022, 0.09], 0x536247, 6, [0, -0.5, 0]),
    spherePart([0.036, 0.020, 0.048], [-0.11, 0.022, -0.09], 0x536247, 6, [0, -0.5, 0]),
    spherePart([0.036, 0.020, 0.048], [0.11, 0.022, -0.09], 0x536247, 6, [0, 0.5, 0]),
  ]);

  cachedMenagerie = {
    dog,
    cat,
    goat,
    egret,
    mallard,
    deer,
    koi,
    butterfly,
    dragonfly,
    turtle,
  };
  return cachedMenagerie;
}

// 将几何体顶点色标记为可受 InstancedMesh.setColorAt 染色的外衣层（r/g/b 编码在 2.0 + shade 区间）
function markTintableCloth(geo) {
  const col = geo.attributes.color;
  for (let i = 0; i < col.count; i++) {
    const lum = (col.getX(i) + col.getY(i) + col.getZ(i)) / 3;
    const tag = 2.0 + (lum - 1.0) * 0.35;
    col.setXYZ(i, tag, tag, tag);
  }
  col.needsUpdate = true;
  return geo;
}

let cachedWildernessAndLivestock = null;

// ============================================================================
// 全卷城乡畜牧与旷野百兽精雕几何库（单网格连续曲面放样，0 粗糙方块拼凑，支持 GPU 步态动画）
// ============================================================================
export function createWildernessAndLivestockGeometries() {
  if (cachedWildernessAndLivestock) return cachedWildernessAndLivestock;
  const base = createMenagerieGeometries();

  // 11. 宋画神骏（李公麟《五马图》比例：饱满胸腹尻、修颈昂首、飘逸鬃尾、四蹄筋骨分明）
  const horse = joinParts([
    loftSpine(
      [
        { y: 0.98, z: -0.55, rx: 0.17, ry: 0.18 },
        { y: 1.02, z: -0.28, rx: 0.25, ry: 0.27 },
        { y: 1.00, z: 0.04, rx: 0.27, ry: 0.30 },
        { y: 1.04, z: 0.36, rx: 0.25, ry: 0.28 },
        { y: 1.06, z: 0.54, rx: 0.17, ry: 0.19 },
      ],
      14,
      0xa66338,
      (x, y) => (y < 0.84 ? 1.12 : 0.90 + (y - 0.84) * 0.36),
    ),
    // 昂扬马颈与飘逸黑鬃
    taperedTube([[0, 1.06, 0.46], [0, 1.34, 0.66], [0, 1.54, 0.78]], [0.18, 0.135, 0.098], 10, 10, 0xa8653a),
    taperedTube([[0, 1.16, 0.44], [0, 1.42, 0.61], [0, 1.61, 0.74]], [0.034, 0.042, 0.024], 6, 9, 0x26211d, null, 0.48),
    // 俊朗马首、鼻梁白星与双耳
    spherePart([0.105, 0.112, 0.185], [0, 1.56, 0.84], 0xa8653a, 12, [0.38, 0, 0]),
    spherePart([0.078, 0.074, 0.145], [0, 1.46, 0.99], 0x8f522d, 10, [0.42, 0, 0]),
    spherePart([0.026, 0.012, 0.055], [0, 1.55, 0.95], 0xf2ece0, 7, [0.40, 0, 0]),
    spherePart([0.018, 0.018, 0.018], [-0.092, 1.58, 0.86], 0x191716, 6),
    spherePart([0.018, 0.018, 0.018], [0.092, 1.58, 0.86], 0x191716, 6),
    taperedTube([[-0.055, 1.65, 0.78], [-0.078, 1.77, 0.77]], [0.026, 0.008], 6, 5, 0x995830),
    taperedTube([[0.055, 1.65, 0.78], [0.078, 1.77, 0.77]], [0.026, 0.008], 6, 5, 0x995830),
    // 垂拂长马尾
    taperedTube([[0, 1.03, -0.55], [0, 0.86, -0.74], [0, 0.56, -0.80], [0, 0.34, -0.76]], [0.036, 0.058, 0.048, 0.016], 7, 10, 0x241f1b),
    // 四肢与乌蹄
    taperedTube([[-0.15, 0.92, 0.38], [-0.15, 0.48, 0.37], [-0.15, 0.04, 0.39]], [0.078, 0.046, 0.036], 8, 8, 0x9b5a31),
    taperedTube([[0.15, 0.92, 0.38], [0.15, 0.48, 0.37], [0.15, 0.04, 0.39]], [0.078, 0.046, 0.036], 8, 8, 0x9b5a31),
    taperedTube([[-0.16, 0.94, -0.38], [-0.16, 0.48, -0.42], [-0.16, 0.04, -0.39]], [0.088, 0.048, 0.036], 8, 8, 0x9b5a31),
    taperedTube([[0.16, 0.94, -0.38], [0.16, 0.48, -0.42], [0.16, 0.04, -0.39]], [0.088, 0.048, 0.036], 8, 8, 0x9b5a31),
    spherePart([0.045, 0.042, 0.056], [-0.15, 0.035, 0.40], 0x22201e, 7),
    spherePart([0.045, 0.042, 0.056], [0.15, 0.035, 0.40], 0x22201e, 7),
    spherePart([0.045, 0.042, 0.056], [-0.16, 0.035, -0.38], 0x22201e, 7),
    spherePart([0.045, 0.042, 0.056], [0.16, 0.035, -0.38], 0x22201e, 7),
  ]);

  // 12. 蹇驴（单网格实例化版，带白嘴圈与长耳）
  const donkey = buildSongDonkey({ scale: 1, packSacks: true, animated: false, seed: 2 }).group.children[0].geometry.clone();

  // 13. 江南水牛（李唐《牧牛图》浑圆青苍牛躯 + 弯月双角 + 四蹄）
  const buffalo = joinParts([
    loftSpine(
      [
        { y: 0.84, z: -0.60, rx: 0.21, ry: 0.22 },
        { y: 0.88, z: -0.28, rx: 0.34, ry: 0.36 },
        { y: 0.87, z: 0.08, rx: 0.36, ry: 0.38 },
        { y: 0.90, z: 0.40, rx: 0.31, ry: 0.34 },
        { y: 0.88, z: 0.56, rx: 0.21, ry: 0.23 },
      ],
      14,
      0x525652,
      (x, y) => (y < 0.68 ? 1.12 : 0.88 + (y - 0.68) * 0.34),
    ),
    taperedTube([[0, 0.88, 0.50], [0, 0.92, 0.74]], [0.22, 0.16], 10, 7, 0x545854),
    spherePart([0.145, 0.135, 0.20], [0, 0.91, 0.84], 0x565a56, 11, [0.28, 0, 0]),
    spherePart([0.115, 0.095, 0.12], [0, 0.84, 0.98], 0x686b66, 9, [0.25, 0, 0]),
    // 新月大弯角
    taperedTube([[-0.10, 0.98, 0.80], [-0.30, 1.04, 0.72], [-0.38, 1.12, 0.58], [-0.32, 1.18, 0.48]], [0.042, 0.032, 0.020, 0.008], 7, 10, 0x383a36),
    taperedTube([[0.10, 0.98, 0.80], [0.30, 1.04, 0.72], [0.38, 1.12, 0.58], [0.32, 1.18, 0.48]], [0.042, 0.032, 0.020, 0.008], 7, 10, 0x383a36),
    taperedTube([[0, 0.86, -0.60], [0, 0.58, -0.72], [0.03, 0.40, -0.70]], [0.028, 0.016, 0.022], 6, 8, 0x454844),
    taperedTube([[-0.19, 0.76, 0.38], [-0.19, 0.03, 0.39]], [0.088, 0.052], 8, 6, 0x4b4f4b),
    taperedTube([[0.19, 0.76, 0.38], [0.19, 0.03, 0.39]], [0.088, 0.052], 8, 6, 0x4b4f4b),
    taperedTube([[-0.20, 0.78, -0.38], [-0.20, 0.03, -0.40]], [0.096, 0.052], 8, 6, 0x4b4f4b),
    taperedTube([[0.20, 0.78, -0.38], [0.20, 0.03, -0.40]], [0.096, 0.052], 8, 6, 0x4b4f4b),
  ]);

  // 14. 芳甸野兔（崔白《双喜图》神韵：灰褐绒毛背、雪白腹尾、修长双耳）
  const hare = joinParts([
    loftSpine(
      [
        { y: 0.16, z: -0.14, rx: 0.085, ry: 0.092 },
        { y: 0.19, z: -0.01, rx: 0.105, ry: 0.115 },
        { y: 0.21, z: 0.11, rx: 0.088, ry: 0.096 },
      ],
      12,
      0xa88f70,
      (x, y) => (y < 0.13 ? 1.32 : 0.90 + (y - 0.13) * 0.65),
    ),
    spherePart([0.068, 0.066, 0.088], [0, 0.27, 0.17], 0xb09676, 9, [0.15, 0, 0]),
    spherePart([0.042, 0.038, 0.048], [0, 0.255, 0.24], 0xdacbb4, 7),
    taperedTube([[-0.028, 0.32, 0.15], [-0.052, 0.45, 0.09], [-0.058, 0.52, 0.05]], [0.022, 0.020, 0.007], 6, 7, 0xa28868, null, 0.48),
    taperedTube([[0.028, 0.32, 0.15], [0.052, 0.45, 0.09], [0.058, 0.52, 0.05]], [0.022, 0.020, 0.007], 6, 7, 0xa28868, null, 0.48),
    spherePart([0.038, 0.038, 0.042], [0, 0.17, -0.19], 0xf5f1e6, 7),
    taperedTube([[-0.052, 0.16, 0.12], [-0.052, 0.015, 0.14]], [0.024, 0.016], 6, 4, 0xbba384),
    taperedTube([[0.052, 0.16, 0.12], [0.052, 0.015, 0.14]], [0.024, 0.016], 6, 4, 0xbba384),
    spherePart([0.042, 0.058, 0.068], [-0.068, 0.11, -0.09], 0x9e8566, 7),
    spherePart([0.042, 0.058, 0.068], [0.068, 0.11, -0.09], 0x9e8566, 7),
    boxPart([0.032, 0.022, 0.085], [-0.068, 0.018, -0.06], 0xc9b496),
    boxPart([0.032, 0.022, 0.085], [0.068, 0.018, -0.06], 0xc9b496),
  ]);

  // 15. 山林赤狐（火红皮毛、雪白胸腹与尾尖、黑耳黑袜、蓬松大狐尾）
  const fox = joinParts([
    loftSpine(
      [
        { y: 0.30, z: -0.23, rx: 0.075, ry: 0.082 },
        { y: 0.32, z: -0.03, rx: 0.098, ry: 0.108 },
        { y: 0.34, z: 0.16, rx: 0.102, ry: 0.112 },
      ],
      12,
      0xc85828,
      (x, y) => (y < 0.27 ? 1.36 : 0.94 + (y - 0.27) * 0.45),
    ),
    taperedTube([[0, 0.35, 0.16], [0, 0.45, 0.26]], [0.078, 0.062], 8, 6, 0xd1602e),
    spherePart([0.062, 0.048, 0.058], [0, 0.38, 0.25], 0xf4eee2, 8),
    spherePart([0.072, 0.065, 0.082], [0, 0.47, 0.30], 0xcc5a29, 9),
    taperedTube([[0, 0.455, 0.33], [0, 0.44, 0.44]], [0.042, 0.014], 7, 5, 0xd86834),
    spherePart([0.014, 0.012, 0.014], [0, 0.442, 0.45], 0x1d1a18, 6),
    taperedTube([[-0.048, 0.51, 0.28], [-0.068, 0.59, 0.27]], [0.026, 0.006], 5, 4, 0x26201c),
    taperedTube([[0.048, 0.51, 0.28], [0.068, 0.59, 0.27]], [0.026, 0.006], 5, 4, 0x26201c),
    // 蓬松白尖赤狐大尾
    taperedTube([[0, 0.31, -0.23], [0, 0.28, -0.40], [0, 0.22, -0.54]], [0.038, 0.068, 0.048], 8, 8, 0xc45324),
    taperedTube([[0, 0.22, -0.53], [0, 0.19, -0.64]], [0.046, 0.012], 7, 5, 0xf6f2e8),
    taperedTube([[-0.065, 0.28, 0.16], [-0.065, 0.015, 0.17]], [0.028, 0.016], 6, 5, 0x2b231e),
    taperedTube([[0.065, 0.28, 0.16], [0.065, 0.015, 0.17]], [0.028, 0.016], 6, 5, 0x2b231e),
    taperedTube([[-0.068, 0.28, -0.18], [-0.068, 0.015, -0.19]], [0.032, 0.016], 6, 5, 0x2b231e),
    taperedTube([[0.068, 0.28, -0.18], [0.068, 0.015, -0.19]], [0.032, 0.016], 6, 5, 0x2b231e),
  ]);

  // 16. 松林野猪（隆起鬃背、楔形拱鼻、上翘白獠牙、四短蹄）
  const boar = joinParts([
    loftSpine(
      [
        { y: 0.38, z: -0.31, rx: 0.13, ry: 0.14 },
        { y: 0.42, z: -0.08, rx: 0.20, ry: 0.22 },
        { y: 0.46, z: 0.17, rx: 0.22, ry: 0.25 },
        { y: 0.42, z: 0.35, rx: 0.16, ry: 0.18 },
      ],
      12,
      0x4a3d33,
      (x, y) => (y > 0.58 ? 0.74 : 0.90 + (y - 0.20) * 0.32),
    ),
    // 背脊刚毛鬃冠
    taperedTube([[0, 0.66, 0.28], [0, 0.64, 0.04], [0, 0.55, -0.22]], [0.028, 0.034, 0.016], 6, 7, 0x2a221c, null, 0.45),
    taperedTube([[0, 0.41, 0.32], [0, 0.34, 0.54]], [0.14, 0.068], 9, 6, 0x4e4036),
    spherePart([0.058, 0.052, 0.028], [0, 0.33, 0.56], 0x6e584b, 8),
    // 双侧弯白獠牙
    taperedTube([[-0.055, 0.32, 0.49], [-0.088, 0.39, 0.52]], [0.012, 0.003], 5, 5, 0xeae3d2),
    taperedTube([[0.055, 0.32, 0.49], [0.088, 0.39, 0.52]], [0.012, 0.003], 5, 5, 0xeae3d2),
    spherePart([0.028, 0.048, 0.024], [-0.09, 0.52, 0.30], 0x42362d, 6, [0.2, 0, 0.35]),
    spherePart([0.028, 0.048, 0.024], [0.09, 0.52, 0.30], 0x42362d, 6, [0.2, 0, -0.35]),
    taperedTube([[0, 0.40, -0.31], [0, 0.32, -0.41]], [0.018, 0.010], 5, 5, 0x3b3028),
    taperedTube([[-0.11, 0.32, 0.20], [-0.11, 0.02, 0.21]], [0.044, 0.028], 6, 5, 0x382e26),
    taperedTube([[0.11, 0.32, 0.20], [0.11, 0.02, 0.21]], [0.044, 0.028], 6, 5, 0x382e26),
    taperedTube([[-0.11, 0.32, -0.20], [-0.11, 0.02, -0.21]], [0.046, 0.028], 6, 5, 0x382e26),
    taperedTube([[0.11, 0.32, -0.20], [0.11, 0.02, -0.21]], [0.046, 0.028], 6, 5, 0x382e26),
  ]);

  // 17. 芙蓉锦鸡（赵佶《芙蓉锦鸡图》：金冠、丹胸、翠背、修长斑斓雉尾）
  const pheasant = joinParts([
    taperedTube([[-0.032, 0.18, 0], [-0.032, 0.01, 0.01]], [0.011, 0.008], 5, 4, 0xc89e48),
    taperedTube([[0.032, 0.18, 0], [0.032, 0.01, -0.01]], [0.011, 0.008], 5, 4, 0xc89e48),
    spherePart([0.088, 0.085, 0.155], [0, 0.22, -0.01], 0xc43828, 10, [-0.18, 0, 0]),
    spherePart([0.092, 0.068, 0.135], [0, 0.25, -0.02], 0x28684c, 9, [-0.18, 0, 0]),
    taperedTube([[0, 0.26, 0.09], [0, 0.36, 0.14]], [0.046, 0.034], 7, 5, 0xd89e32),
    spherePart([0.036, 0.035, 0.042], [0, 0.38, 0.15], 0xe6b63e, 8),
    taperedTube([[0, 0.405, 0.14], [0, 0.43, 0.08]], [0.018, 0.005], 5, 4, 0xf2ca52),
    taperedTube([[0, 0.375, 0.18], [0, 0.365, 0.23]], [0.012, 0.003], 5, 4, 0xd8b86a),
    // 修长弧垂豹斑长雉尾
    taperedTube(
      [[0, 0.22, -0.14], [0, 0.19, -0.36], [0, 0.14, -0.62]],
      [0.036, 0.022, 0.005],
      6,
      9,
      0xc99342,
      (x, y, z) => (Math.sin(z * 42) > 0 ? 1.18 : 0.72),
      0.45,
    ),
  ]);

  // 18. 奇峰灵猿（易元吉《聚猿图》：栗褐绒毛、桃形浅面、蹲踞灵动四肢与S形长尾）
  const monkey = joinParts([
    loftRings(
      [
        { y: 0.18, z: -0.08, rx: 0.092, rz: 0.095 },
        { y: 0.32, z: -0.02, rx: 0.108, rz: 0.105 },
        { y: 0.44, z: 0.05, rx: 0.098, rz: 0.095 },
      ],
      10,
      0x7c5838,
      (x, y) => 0.88 + y * 0.32,
    ),
    spherePart([0.078, 0.082, 0.082], [0, 0.53, 0.09], 0x825d3c, 10),
    spherePart([0.054, 0.056, 0.048], [0, 0.52, 0.145], 0xd4a684, 8),
    spherePart([0.022, 0.024, 0.012], [-0.076, 0.53, 0.085], 0xc89876, 6),
    spherePart([0.022, 0.024, 0.012], [0.076, 0.53, 0.085], 0xc89876, 6),
    taperedTube([[-0.09, 0.42, 0.05], [-0.11, 0.24, 0.14], [-0.08, 0.03, 0.16]], [0.032, 0.025, 0.018], 6, 7, 0x755234),
    taperedTube([[0.09, 0.42, 0.05], [0.11, 0.24, 0.14], [0.08, 0.03, 0.16]], [0.032, 0.025, 0.018], 6, 7, 0x755234),
    taperedTube([[-0.085, 0.20, -0.06], [-0.11, 0.12, 0.02], [-0.09, 0.02, 0.01]], [0.038, 0.028, 0.020], 6, 6, 0x6e4d30),
    taperedTube([[0.085, 0.20, -0.06], [0.11, 0.12, 0.02], [0.09, 0.02, 0.01]], [0.038, 0.028, 0.020], 6, 6, 0x6e4d30),
    taperedTube([[0, 0.18, -0.14], [0, 0.28, -0.28], [0.04, 0.44, -0.32], [0.02, 0.52, -0.24]], [0.022, 0.017, 0.013, 0.008], 6, 10, 0x6e4d30),
  ]);

  // 19. 农家锦羽公鸡/芦花鸡（朱红高冠、金颈羽、拱起墨绿翘尾）
  const chicken = joinParts([
    ...[-1,1].flatMap(s=>[
      spherePart([.035,.067,.112],[s*.065,.20,-.028],0x85441e,9,[-.33,0,0],(x,y,z)=>.84+.2*Math.sin(z*186+y*148)),
      spherePart([.005,.006,.006],[s*.030,.341,.13],0x17140f,6),
      ...[-1,0,1].map(i=>taperedTube([[s*.028,.012,.003],[s*.028+i*.029,.005,.053]],[.006,.002],4,4,0xc78631)),
      ...[0,1,2].map(i=>taperedTube([[s*.027,.213,-.084],[s*.036,.353-i*.022,-.165],[s*.045,.306-i*.037,-.274+i*.009]],
        [.021,.028,.003],5,7,i===2?0x985126:0x243936,null,.33))
    ]),
    taperedTube([[-0.028, 0.14, 0], [-0.028, 0.01, 0.01]], [0.009, 0.007], 5, 4, 0xd4a43c),
    taperedTube([[0.028, 0.14, 0], [0.028, 0.01, -0.01]], [0.009, 0.007], 5, 4, 0xd4a43c),
    spherePart([0.085, 0.088, 0.125], [0, 0.19, 0], 0xb85c28, 10, [-0.15, 0, 0]),
    taperedTube([[0, 0.23, 0.07], [0, 0.32, 0.11]], [0.044, 0.030], 7, 5, 0xd88c2c),
    spherePart([0.032, 0.032, 0.036], [0, 0.335, 0.12], 0xc97b28, 8),
    spherePart([0.012, 0.028, 0.034], [0, 0.372, 0.12], 0xc92b22, 7),
    spherePart([0.010, 0.018, 0.014], [0, 0.308, 0.145], 0xc92b22, 6),
    taperedTube([[0, 0.33, 0.15], [0, 0.322, 0.19]], [0.010, 0.002], 5, 4, 0xdfb448),
    taperedTube([[0, 0.22, -0.10], [0, 0.32, -0.19], [0, 0.26, -0.28]], [0.036, 0.042, 0.010], 6, 7, 0x204238, null, 0.42),
  ]);

  // 20. 曲项向天白鹅（「白毛浮绿水，红掌拨清波」：雪白丰腴鹅身、S曲修颈、橙红额瘤与红掌）
  const goose = joinParts([
    ...[-1,1].flatMap(s=>[
      spherePart([.05,.089,.178],[s*.088,.235,-.064],0xe9e7dd,11,[-.16,0,0],(x,y,z)=>.83+.08*Math.sin(z*145+y*114)),
      spherePart([.006,.007,.008],[s*.034,.549,.182],0x181816,6),
      spherePart([.035,.011,.054],[s*.042,.012,.032],0xe87832,7)
    ]),
    taperedTube([[-0.042, 0.16, 0], [-0.042, 0.01, 0.02]], [0.013, 0.016], 5, 4, 0xd9582a),
    taperedTube([[0.042, 0.16, 0], [0.042, 0.01, -0.01]], [0.013, 0.016], 5, 4, 0xd9582a),
    spherePart([0.125, 0.112, 0.21], [0, 0.21, -0.02], 0xf7f5ee, 11, [-0.14, 0, 0]),
    taperedTube([[0, 0.24, -0.19], [0, 0.30, -0.28]], [0.052, 0.014], 6, 5, 0xf5f2e8),
    taperedTube([[0, 0.25, 0.12], [0, 0.39, 0.10], [0, 0.52, 0.16]], [0.048, 0.032, 0.028], 8, 9, 0xfaf8f2),
    spherePart([0.036, 0.036, 0.048], [0, 0.54, 0.175], 0xfaf8f2, 8),
    spherePart([0.018, 0.020, 0.018], [0, 0.565, 0.205], 0xd95326, 6),
    taperedTube([[0, 0.535, 0.21], [0, 0.522, 0.285]], [0.018, 0.010], 6, 5, 0xe46b2c, null, 0.58),
  ]);

  cachedWildernessAndLivestock = {
    ...base,
    horse,
    donkey,
    buffalo,
    hare,
    fox,
    boar,
    pheasant,
    monkey,
    chicken,
    goose,
  };
  return cachedWildernessAndLivestock;
}

let cachedUrbanCrowds = null;
let cachedUrbanCrowdsCompact = null;
let cachedUrbanCrowdsMorph = null;

// ============================================================================
// 城池与市镇繁华市井百态人物实例化几何库（高精顺滑宋代服饰 + 交领垂带 + 可选 8 帧关节步行 Morph Targets！）
// ============================================================================
export function createUrbanCrowdGeometries({ compact = false, withMorphs = false } = {}) {
  if (withMorphs && cachedUrbanCrowdsMorph) return cachedUrbanCrowdsMorph;
  if (!withMorphs && compact && cachedUrbanCrowdsCompact) return cachedUrbanCrowdsCompact;
  if (!withMorphs && !compact && cachedUrbanCrowds) return cachedUrbanCrowds;
  const prevScale = activeSegmentScale;
  if (compact) activeSegmentScale = 0.44;
  try {

  const buildCitizenVariant = ({
    headgear = 'clothWrap',
    longRobe = false,
    woman = false,
    child = false,
    fan = false,
    scroll = false,
    carrying = false,
    tanghulu = false,
    parasol = false,
    hawkerPennant = false,
    armored = false,
    goldArmor = false,
    spear = false,
    halberd = false,
    huTablet = false,
    jadeBelt = false,
    cape = false,
  }) => {
    const sc = child ? 0.74 : woman ? 0.94 : 1.0;
    const hipDrop = woman ? -0.10 : 0;
    const nonTinted = [];
    const tinted = [];

    // 下装（原色不染色）
    if (longRobe) {
      nonTinted.push(
        loftRings(
          [
            { y: 0.07, rx: 0.268, rzFront: 0.218, rzBack: 0.228, pleat: 0.036, pleatFreq: 10 },
            { y: 0.14, rx: 0.258, rzFront: 0.210, rzBack: 0.220, pleat: 0.036, pleatFreq: 10 },
          ],
          16,
          0x273338,
        ),
      );
      tinted.push(
        loftRings(
          [
            { y: 0.13, rx: 0.252, rzFront: 0.204, rzBack: 0.214, pleat: 0.044, pleatFreq: 10 },
            { y: 0.52, rx: 0.212, rzFront: 0.168, rzBack: 0.174, pleat: 0.028, pleatFreq: 10 },
            { y: 0.88, rx: 0.164, rzFront: 0.132, rzBack: 0.130 },
          ],
          16,
          0xffffff,
          (x, y, z) => 0.80 + 0.18 * (y / 0.88) + 0.07 * Math.sin(Math.atan2(x, z) * 10),
        ),
      );
      for (const side of [-1, 1]) {
        nonTinted.push(spherePart([0.050, 0.030, 0.102], [side * 0.086, 0.030, 0.042], 0x232729, 8));
      }
    } else if (woman) {
      nonTinted.push(
        loftRings(
          [
            { y: 0.05, rx: 0.275, rzFront: 0.235, rzBack: 0.245, pleat: 0.055, pleatFreq: 16 },
            { y: 0.42, rx: 0.220, rzFront: 0.182, rzBack: 0.192, pleat: 0.040, pleatFreq: 16 },
            { y: 0.78, rx: 0.158, rzFront: 0.128, rzBack: 0.128, pleat: 0.018, pleatFreq: 16 },
          ],
          18,
          0xe6dac5,
          (x, y, z) => 0.79 + 0.18 * (y / 0.78) + 0.08 * Math.sin(Math.atan2(x, z) * 16),
        ),
      );
      for (const side of [-1, 1]) {
        nonTinted.push(spherePart([0.042, 0.026, 0.088], [side * 0.075, 0.026, 0.040], 0x9c483c, 7));
      }
    } else {
      for (const side of [-1, 1]) {
        const lx = side * 0.10;
        nonTinted.push(
          loftRings(
            [
              { x: lx, y: 0.39, rx: 0.070, rz: 0.074, pleat: 0.025, pleatFreq: 6 },
              { x: lx, y: 0.56, rx: 0.084, rz: 0.088 },
              { x: lx, y: 0.78, rx: 0.078, rz: 0.082 },
            ],
            10,
            0x3b423e,
          ),
          loftRings(
            [
              { x: lx, y: 0.08, rx: 0.042, rz: 0.045 },
              { x: lx, y: 0.24, rx: 0.052, rz: 0.056 },
              { x: lx, y: 0.40, rx: 0.062, rz: 0.066 },
            ],
            10,
            0xe0d9c8,
          ),
          spherePart([0.052, 0.030, 0.108], [lx, 0.034, 0.034], 0x332f29, 8),
        );
      }
    }

    // 外衣主体（可染色）与宋式交领中衣、玉带/垂带（原色层次立体分明，告别单色纸人！）
    tinted.push(
      loftRings(
        [
          { y: (longRobe ? 0.68 : 0.56) + hipDrop, rx: 0.235, rzFront: 0.188, rzBack: 0.194, pleat: 0.040, pleatFreq: 8 },
          { y: 0.89 + hipDrop, rx: 0.168, rzFront: 0.132, rzBack: 0.132 },
          { y: 1.13 + hipDrop, rx: 0.192, rzFront: 0.152, rzBack: 0.140 },
          { y: 1.31 + hipDrop, rx: 0.185, rzFront: 0.138, rzBack: 0.132 },
          { y: 1.38 + hipDrop, rx: 0.095, rzFront: 0.084, rzBack: 0.084 },
        ],
        16,
        0xffffff,
        (x, y, z) => 0.80 + 0.20 * ((y - 0.56) / 0.85) + 0.05 * Math.sin(Math.atan2(x, z) * 8),
      ),
    );
    const sashHex = armored ? 0xb82e24 : jadeBelt ? 0xdcc578 : (woman ? 0xb85c4e : 0x323d42);
    nonTinted.push(
      loftRings(
        [
          { y: 0.865 + hipDrop, rx: 0.175, rzFront: 0.140, rzBack: 0.138 },
          { y: 0.925 + hipDrop, rx: 0.175, rzFront: 0.140, rzBack: 0.138 },
        ],
        14,
        sashHex,
      ),
    );
    // 宋式交领右衽素白领缘 + 前襟双垂丝带（显著增强近看人物的真实服饰立体层次！）
    if (!armored) {
      nonTinted.push(
        taperedTube(
          [
            [-0.088, 1.355 + hipDrop, 0.092],
            [-0.048, 1.275 + hipDrop, 0.156],
            [0.0, 1.205 + hipDrop, 0.168],
            [0.048, 1.275 + hipDrop, 0.156],
            [0.088, 1.355 + hipDrop, 0.092],
          ],
          [0.015, 0.017, 0.019, 0.017, 0.015],
          8,
          6,
          0xf2ead9,
        ),
      );
      if (woman || longRobe) {
        nonTinted.push(
          taperedTube([[-0.036, 0.87 + hipDrop, 0.142], [-0.048, 0.52 + hipDrop, 0.190]], [0.018, 0.022], 5, 6, sashHex, null, 0.35),
          taperedTube([[0.036, 0.87 + hipDrop, 0.142], [0.052, 0.48 + hipDrop, 0.194]], [0.018, 0.022], 5, 6, sashHex, null, 0.35),
        );
      }
    }

    // 宋代步人甲 / 鎏金明光铠甲片与披膊、战袍披风
    if (armored) {
      const armorMain = goldArmor ? 0xc89a3c : 0x4b555f;
      const armorTrim = goldArmor ? 0xe5c05a : 0x76828c;
      // 胸背扎甲胸甲（护心镜 + 甲身）
      nonTinted.push(
        loftRings(
          [
            { y: 0.91, rx: 0.184, rzFront: 0.152, rzBack: 0.148 },
            { y: 1.15, rx: 0.205, rzFront: 0.168, rzBack: 0.155 },
            { y: 1.32, rx: 0.194, rzFront: 0.148, rzBack: 0.142 },
          ],
          14,
          armorMain,
          (x, y) => 0.90 + 0.16 * ((y - 0.91) / 0.42),
        ),
        spherePart([0.072, 0.072, 0.022], [0, 1.16, 0.162], armorTrim, 10),
        // 左右肩甲披膊
        spherePart([0.088, 0.072, 0.095], [-0.208, 1.27, 0.005], armorMain, 9, [0, 0, 0.28]),
        spherePart([0.088, 0.072, 0.095], [0.208, 1.27, 0.005], armorMain, 9, [0, 0, -0.28]),
        // 腿裙甲片（膝裙扎甲）
        loftRings(
          [
            { y: 0.50, rx: 0.238, rzFront: 0.192, rzBack: 0.198, pleat: 0.022, pleatFreq: 10 },
            { y: 0.88, rx: 0.186, rzFront: 0.150, rzBack: 0.148 },
          ],
          14,
          armorMain,
        ),
      );
      if (cape) {
        // 御林禁军绯红战袍披风（背部垂落，行军威武辨识度极高！）
        nonTinted.push(
          boxPart([0.36, 0.92, 0.036], [0, 0.88, -0.178], 0x9c241c, [0.08, 0, 0]),
          boxPart([0.40, 0.09, 0.055], [0, 1.32, -0.142], 0xd9a83c),
        );
      }
    }

    // 双臂与手掌
    for (const side of [-1, 1]) {
      let reach = (fan || scroll || tanghulu) && side > 0 ? 0.22 : carrying ? 0.14 : 0.09;
      let lift = (fan || tanghulu) && side > 0 ? 0.14 : carrying ? 0.11 : 0.0;
      let hx = side * (longRobe || woman ? 0.12 : 0.175);
      if (parasol && side > 0) {
        // 仕女右手斜举伞柄于右肩外侧，彻底告别伞柄穿头/顶在发髻上的穿模！
        hx = 0.23;
        lift = 0.15;
        reach = 0.16;
      } else if ((spear || halberd) && side > 0) {
        // 兵士右手外伸稳握直立长枪/方天画戟
        hx = 0.25;
        lift = 0.13;
        reach = 0.16;
      } else if (huTablet) {
        // 朝臣双手拱持象牙笏板于胸前
        hx = side * 0.065;
        lift = 0.13;
        reach = 0.23;
      }
      const hy = 0.91 + hipDrop + lift;
      tinted.push(
        taperedTube(
          [
            [side * 0.176, 1.24 + hipDrop, 0.01],
            [side * (longRobe || woman ? 0.22 : 0.20), 1.06 + hipDrop + lift * 0.45, reach * 0.52],
            [hx, hy + 0.03, reach - 0.02],
          ],
          longRobe || woman ? [0.064, 0.105, 0.082] : [0.058, 0.072, 0.046],
          9,
          10,
          0xffffff,
        ),
      );
      nonTinted.push(...buildSculptedHandParts([hx, hy + 0.02, reach], side, 0xd4ae8a));
    }

    // 随身雅器/市井物事/军械仪仗（团扇、画轴、糖葫芦、扁担货篓、油纸花伞、货郎挑幡、长枪画戟、象牙笏板）
    if (fan) {
      nonTinted.push(
        taperedTube([[0.12, 1.02 + hipDrop, 0.22], [0.10, 1.18 + hipDrop, 0.27]], [0.008, 0.007], 5, 5, 0x6e5232),
        spherePart([0.085, 0.092, 0.008], [0.095, 1.22 + hipDrop, 0.28], 0xf2ece0, 10, [0, -0.35, 0]),
      );
    }
    if (scroll) {
      nonTinted.push(taperedTube([[-0.08, 0.93, 0.18], [0.15, 0.96, 0.21]], [0.018, 0.018], 7, 6, 0xdcd3ba));
    }
    if (huTablet) {
      // 宋代朝臣象牙笏板（双手捧持，清晰可辨！）
      nonTinted.push(boxPart([0.058, 0.34, 0.016], [0, 1.15, 0.25], 0xf0e8d4, [-0.18, 0, 0]));
    }
    if (spear || halberd) {
      // 宋军直立红缨长枪 / 御林禁军鎏金画戟（由右手 x=0.25, z=0.16 握持，底部接近脚踝，顶部高耸过顶清晰可辨！）
      const poleLen = halberd ? 2.86 : 2.68;
      const sx = 0.255, sz = 0.16;
      nonTinted.push(
        taperedTube([[sx, 0.08, sz], [sx, poleLen - 0.32, sz]], [0.024, 0.020], 6, 8, 0x5c2419),
        // 朱红枪缨
        spherePart([0.058, 0.095, 0.058], [sx, poleLen - 0.36, sz], 0xc9251c, 8),
        // 锋利枪尖 / 鎏金戟尖
        taperedTube([[sx, poleLen - 0.30, sz], [sx, poleLen + 0.08, sz]], [0.032, 0.003], 5, 6, halberd ? 0xe6be54 : 0xc8d2da),
      );
      if (halberd) {
        // 御林禁军画戟月牙侧刃
        nonTinted.push(
          boxPart([0.16, 0.042, 0.018], [sx + 0.06, poleLen - 0.20, sz], 0xe6be54, [0, 0, 0.38]),
          boxPart([0.11, 0.032, 0.016], [sx - 0.04, poleLen - 0.22, sz], 0xe6be54, [0, 0, -0.32]),
        );
      }
    }
    if (tanghulu) {
      nonTinted.push(taperedTube([[0.17, 0.98, 0.21], [0.19, 1.34, 0.27]], [0.006, 0.005], 5, 5, 0xb89c62));
      for (let b = 0; b < 4; b++) {
        nonTinted.push(spherePart([0.022, 0.020, 0.022], [0.184 + b * 0.003, 1.17 + b * 0.044, 0.245 + b * 0.007], 0xc92d22, 7));
      }
    }
    if (carrying) {
      nonTinted.push(
        taperedTube([[-0.74, 1.24, 0.02], [0, 1.30, 0.02], [0.74, 1.24, 0.02]], [0.018, 0.028, 0.018], 7, 10, 0x8d7446, null, 0.42),
        ...buildLoadedBasketParts(-0.68, 0.72, 0.02, false),
        ...buildLoadedBasketParts(0.68, 0.72, 0.02, false),
      );
    }
    if (parasol) {
      // 江南彩绘油纸花伞（伞柄自右手 (0.23, 0.96, 0.16) 顺右肩外侧斜上撑起，伞盖高悬于发髻上方 0.28m，绝不穿头！）
      const ux = 0.12, uz = 0.05;
      const canopyY = 1.94 + hipDrop;
      nonTinted.push(
        taperedTube([[0.235, 0.90 + hipDrop, 0.165], [0.19, 1.46 + hipDrop, 0.11], [ux, canopyY + 0.17, uz]], [0.014, 0.013, 0.011], 6, 8, 0x7b5c34),
        spherePart([0.024, 0.040, 0.024], [ux, canopyY + 0.20, uz], 0x5c4324, 7),
      );
      const canopyProfile = [
        new THREE.Vector2(0.002, 0.165),
        new THREE.Vector2(0.18, 0.138),
        new THREE.Vector2(0.39, 0.082),
        new THREE.Vector2(0.56, 0.0),
      ];
      const uSeg = Math.max(12, Math.round(20 * activeSegmentScale));
      const umbrellaGeo = ensureAttributes(
        new THREE.LatheGeometry(canopyProfile, uSeg),
        0xffffff,
        (x, y, z) => 0.90 + 0.14 * (y / 0.165) + 0.04 * Math.sin(Math.atan2(z, x) * 10),
      );
      umbrellaGeo.translate(ux, canopyY, uz);
      tinted.push(umbrellaGeo);
      const rimTorus = new THREE.TorusGeometry(0.555, 0.010, 4, uSeg);
      rimTorus.rotateX(Math.PI * 0.5);
      rimTorus.translate(ux, canopyY + 0.002, uz);
      nonTinted.push(ensureAttributes(rimTorus, 0xe8dfc8));
    }
    if (hawkerPennant) {
      // 宋画《货郎图》挑担百货漆箱 + 竹竿高挑招幌彩幡
      nonTinted.push(
        taperedTube([[-0.76, 1.24, 0.02], [0, 1.31, 0.02], [0.76, 1.24, 0.02]], [0.019, 0.029, 0.019], 7, 10, 0x8a6d3e, null, 0.44),
        boxPart([0.36, 0.34, 0.32], [-0.68, 0.84, 0.02], 0x7d3528),
        boxPart([0.38, 0.05, 0.34], [-0.68, 1.02, 0.02], 0xc89a44),
        boxPart([0.36, 0.34, 0.32], [0.68, 0.84, 0.02], 0x7d3528),
        boxPart([0.38, 0.05, 0.34], [0.68, 1.02, 0.02], 0xc89a44),
        taperedTube([[-0.68, 1.02, 0.02], [-0.72, 2.28, -0.02]], [0.012, 0.008], 5, 7, 0x9c824c),
      );
      tinted.push(
        boxPart([0.025, 0.56, 0.24], [-0.72, 1.96, -0.14], 0xffffff, null, (x, y) => 0.90 + (y - 1.68) * 0.25),
      );
    }

    // 精雕头冠（原色）
    nonTinted.push(
      ...buildSculptedHeadParts({
        baseY: 1.485 + hipDrop,
        headgear,
        wrapColor: 0x3b5259,
      }),
    );
    if (child) {
      for (const sx of [-0.068, 0.068]) {
        nonTinted.push(
          spherePart([0.032, 0.036, 0.032], [sx, 1.67, -0.01], 0x22201e, 7),
          spherePart([0.022, 0.012, 0.022], [sx, 1.64, -0.01], 0xc43628, 6),
        );
      }
    }

    const tintedMerged = markTintableCloth(joinParts(tinted));
    const full = joinParts([...nonTinted, tintedMerged]);
    if (sc !== 1) full.scale(sc, sc, sc);
    if (withMorphs) {
      const morphed = bakeProceduralHumanWalkMorphs(full, {
        numFrames: 6,
        guardHeldPole: true,
        isChild: child,
      });
      full.dispose();
      return morphed;
    }
    return full;
  };

  const built = {
    scholar: buildCitizenVariant({ headgear: 'dongpo', longRobe: true, scroll: true }),
    lady: buildCitizenVariant({ headgear: 'womanBun', woman: true, fan: true }),
    parasolLady: buildCitizenVariant({ headgear: 'womanBun', woman: true, parasol: true }),
    merchant: buildCitizenVariant({ headgear: 'dongpo', longRobe: true, fan: true }),
    townsfolk: buildCitizenVariant({ headgear: 'clothWrap' }),
    porter: buildCitizenVariant({ headgear: 'strawHat', carrying: true }),
    hawker: buildCitizenVariant({ headgear: 'strawHat', hawkerPennant: true }),
    child: buildCitizenVariant({ headgear: 'topknot', child: true, tanghulu: true }),
    imperialGuard: buildCitizenVariant({ headgear: 'imperialHelmet', armored: true, goldArmor: true, halberd: true, cape: true }),
    citySoldier: buildCitizenVariant({ headgear: 'soldierHelmet', armored: true, goldArmor: false, spear: true }),
    courtOfficial: buildCitizenVariant({ headgear: 'officialFutou', longRobe: true, huTablet: true, jadeBelt: true }),
    palaceAttendant: buildCitizenVariant({ headgear: 'womanBun', woman: true, fan: true }),
  };
  if (withMorphs) cachedUrbanCrowdsMorph = built;
  else if (compact) cachedUrbanCrowdsCompact = built;
  else cachedUrbanCrowds = built;
  return built;
  } finally {
    activeSegmentScale = prevScale;
  }
}

let cachedUrbanDynamicAssets = null;
let cachedUrbanDynamicAssetsCompact = null;

// ============================================================================
// 城池动态车马、旌旗酒幌与盘旋白鸽几何库（《清明上河图》高辨识度动态风物）
// ============================================================================
export function createUrbanDynamicAssetGeometries({ compact = false } = {}) {
  if (compact && cachedUrbanDynamicAssetsCompact) return cachedUrbanDynamicAssetsCompact;
  if (!compact && cachedUrbanDynamicAssets) return cachedUrbanDynamicAssets;
  const prevScale = activeSegmentScale;
  if (compact) activeSegmentScale = 0.72;
  try {
  const beasts = createWildernessAndLivestockGeometries();

  // 1. 宋式彩棚骡马太平车（辕马牵引在前，双曲木长辕与拱形马轭跨过马肩不穿胸，对称卷棚彩顶接受 instanceColor 染色）
  const pullHorse = beasts.horse.clone();
  pullHorse.translate(0, 0, 1.54);

  const carriageNonTinted = [
    pullHorse,
    // 双长木车辕（内壁 x = ±0.359，完全避让 Horse.glb 奔行胸腹半宽 0.313m，零穿模！）
    boxPart([0.062, 0.064, 2.74], [-0.39, 0.90, 0.92], 0x5c3d22),
    boxPart([0.062, 0.064, 2.74], [0.39, 0.90, 0.92], 0x5c3d22),
    // 北宋曲辕鞍轭（拱形顺贴马鬐甲之上 y=1.36，彻底取代直线横穿马胸的穿模木杠！）
    taperedTube(
      [
        [-0.39, 0.91, 2.22],
        [-0.37, 1.14, 2.21],
        [-0.22, 1.32, 2.19],
        [0, 1.37, 2.18],
        [0.22, 1.32, 2.19],
        [0.37, 1.14, 2.21],
        [0.39, 0.91, 2.22],
      ],
      [0.032, 0.034, 0.036, 0.038, 0.036, 0.034, 0.032],
      10,
      7,
      0x4c321b,
    ),
    // 车舆底盘、精雕朱漆裙板、花棂透光侧窗、鎏金护角、实心后壁、四隅立柱与前轼护板（告别素色红盒！）
    boxPart([1.30, 0.12, 2.22], [0, 0.68, -0.82], 0x5c3e24),
    boxPart([1.26, 0.86, 0.07], [0, 1.16, -1.88], 0x6f291e),
    boxPart([0.07, 0.48, 1.82], [-0.61, 0.97, -0.96], 0x6f291e),
    boxPart([0.07, 0.48, 1.82], [0.61, 0.97, -0.96], 0x6f291e),
    // 左右雕花木棂车窗（油纸暖窗芯 + 深棕直棂窗框 + 朱漆窗楣 + 鎏金厢边包角！）
    boxPart([0.04, 0.36, 0.84], [-0.61, 1.38, -0.96], 0xe8d5a8),
    boxPart([0.04, 0.36, 0.84], [0.61, 1.38, -0.96], 0xe8d5a8),
    boxPart([0.065, 0.045, 1.86], [-0.61, 1.22, -0.96], 0x4b311d),
    boxPart([0.065, 0.045, 1.86], [0.61, 1.22, -0.96], 0x4b311d),
    boxPart([0.065, 0.045, 1.86], [-0.61, 1.56, -0.96], 0x4b311d),
    boxPart([0.065, 0.045, 1.86], [0.61, 1.56, -0.96], 0x4b311d),
    boxPart([0.055, 0.36, 0.032], [-0.61, 1.38, -1.16], 0x4b311d),
    boxPart([0.055, 0.36, 0.032], [-0.61, 1.38, -0.96], 0x4b311d),
    boxPart([0.055, 0.36, 0.032], [-0.61, 1.38, -0.76], 0x4b311d),
    boxPart([0.055, 0.36, 0.032], [0.61, 1.38, -1.16], 0x4b311d),
    boxPart([0.055, 0.36, 0.032], [0.61, 1.38, -0.96], 0x4b311d),
    boxPart([0.055, 0.36, 0.032], [0.61, 1.38, -0.76], 0x4b311d),
    boxPart([1.34, 0.06, 0.08], [0, 0.72, 0.28], 0xc89e46), // 鎏金前踏横杠
    boxPart([1.24, 0.24, 0.06], [0, 0.86, 0.26], 0x6f291e),
    // 四角檐柱、鎏金顶脊纵梁与端饰 + 彩锦垂帘眉饰
    boxPart([0.06, 0.50, 0.06], [-0.61, 1.37, -1.86], 0x4b311d),
    boxPart([0.06, 0.50, 0.06], [0.61, 1.37, -1.86], 0x4b311d),
    boxPart([0.06, 0.50, 0.06], [-0.61, 1.37, -0.06], 0x4b311d),
    boxPart([0.06, 0.50, 0.06], [0.61, 1.37, -0.06], 0x4b311d),
    boxPart([0.095, 0.06, 2.14], [0, 1.91, -0.96], 0xd2a84a),
    boxPart([1.28, 0.14, 0.035], [0, 1.56, 0.04], 0x8e2820), // 前檐绯红垂帷流苏边
    // 5 道漆竹编弧形卷棚篷骨（令素白/青蓝车篷呈现立体宋式竹篾篷骨纹理！）
    ...[-1.88, -1.42, -0.96, -0.50, -0.04].map(rz => {
      const rib = new THREE.TorusGeometry(0.685, 0.018, 5, 14, Math.PI);
      rib.scale(1.04, 0.72, 1.0);
      rib.translate(0, 1.405, rz);
      return ensureAttributes(rib, 0x4e3520);
    }),
    // 车夫端坐前辕座（配双臂与双股牛皮缰绳直连马衔！）
    loftRings(
      [
        { y: 0.74, z: 0.08, rx: 0.16, rzFront: 0.14, rzBack: 0.13 },
        { y: 1.12, z: 0.10, rx: 0.18, rzFront: 0.14, rzBack: 0.13 },
        { y: 1.28, z: 0.10, rx: 0.09, rzFront: 0.08, rzBack: 0.08 },
      ],
      12,
      0x465b63,
    ),
    taperedTube([[-0.16, 1.16, 0.11], [-0.15, 1.06, 0.28]], [0.048, 0.036], 5, 5, 0x465b63),
    taperedTube([[0.16, 1.16, 0.11], [0.15, 1.06, 0.28]], [0.048, 0.036], 5, 5, 0x465b63),
    taperedTube([[-0.14, 1.06, 0.29], [-0.18, 1.24, 1.50], [-0.09, 1.34, 2.66]], [0.010, 0.009, 0.009], 6, 5, 0x301d10),
    taperedTube([[0.14, 1.06, 0.29], [0.18, 1.24, 1.50], [0.09, 1.34, 2.66]], [0.010, 0.009, 0.009], 6, 5, 0x301d10),
    ...buildSculptedHeadParts({ baseY: 1.38, headgear: 'strawHat' }).map(g => {
      g.translate(0, 0, 0.10);
      return g;
    }),
  ];

  // 左右宋式十二辐条大木车轮（r = 0.65m，轮心 y = 0.655m, z = -0.90m，严贴路面绝不陷地！）
  const wheelSeg = Math.max(12, Math.round(22 * activeSegmentScale));
  for (const side of [-1, 1]) {
    const wx = side * 0.74;
    const rim = new THREE.TorusGeometry(0.60, 0.048, 6, wheelSeg);
    rim.rotateY(Math.PI * 0.5);
    rim.translate(wx, 0.655, -0.90);
    carriageNonTinted.push(ensureAttributes(rim, 0x4b3521));

    const ironTire = new THREE.TorusGeometry(0.635, 0.016, 4, wheelSeg);
    ironTire.rotateY(Math.PI * 0.5);
    ironTire.translate(wx, 0.655, -0.90);
    carriageNonTinted.push(ensureAttributes(ironTire, 0x2d3134));

    carriageNonTinted.push(
      boxPart([0.16, 0.17, 0.17], [wx, 0.655, -0.90], 0x3b2919),
      spherePart([0.055, 0.075, 0.075], [wx + side * 0.095, 0.655, -0.90], 0xcda448, 8), // 鎏金青铜车軎轴头
    );
    for (let sp = 0; sp < 6; sp++) {
      const ang = (sp / 6) * Math.PI;
      carriageNonTinted.push(
        boxPart([0.032, 1.16, 0.036], [wx, 0.655, -0.90], 0x6b4b2e, [ang, 0, 0]),
      );
    }
  }

  // 对称跨顶卷棚彩绘锦帷车篷（rotateX(+PI/2) 使拱弧严正朝上 +Y，绝不侧翻！）
  const canopyArch = new THREE.CylinderGeometry(0.68, 0.68, 2.02, 16, 1, true, Math.PI * 0.50, Math.PI * 1.0);
  canopyArch.rotateX(Math.PI * 0.5);
  canopyArch.scale(1.04, 0.72, 1.0);
  canopyArch.translate(0, 1.40, -0.96);
  const canopyTinted = markTintableCloth(
    ensureAttributes(canopyArch, 0xffffff, (x, y, z) => 0.88 + 0.16 * ((y - 1.40) / 0.50) + 0.04 * Math.sin(z * 14)),
  );
  // 独立保留不含辕马的车厢体 carriageBox（浏览器加载写实 Horse.glb Morph 实例后，车厢与写实奔马完美合体！）
  const carriageBox = joinParts([...carriageNonTinted.slice(1).map(g => g.clone()), canopyTinted.clone()]);
  const carriage = joinParts([...carriageNonTinted, canopyTinted]);

  // 1A-2. 独立实例化「宋代坐姿马车夫 + 双股牛皮缰绳 + 竹制赶车马鞭」（供 6 款 Blender 精雕宋式马车 1:1 配套，端坐前辕座清晰可见，彻底告别空车奔跑！）
  const carriageCoachman = joinParts([
    // 坐姿布裙下摆与挺拔上躯（青靛宋式短褐 + 绯红腰带，坐面基准 y=0.0 -> 端坐车前辕座清晰醒目！）
    loftRings(
      [
        { y: -0.02, z: 0.06, rx: 0.23, rzFront: 0.21, rzBack: 0.17 },
        { y: 0.16,  z: 0.03, rx: 0.22, rzFront: 0.19, rzBack: 0.16 },
        { y: 0.48,  z: 0.02, rx: 0.23, rzFront: 0.17, rzBack: 0.15 },
        { y: 0.64,  z: 0.02, rx: 0.11, rzFront: 0.10, rzBack: 0.10 },
      ],
      12,
      0x345c72,
    ),
    // 坐姿垂放双小腿与乌靴
    taperedTube([[-0.12, 0.08, 0.22], [-0.13, -0.18, 0.29], [-0.13, -0.28, 0.35]], [0.072, 0.052, 0.048], 7, 5, 0x262524),
    taperedTube([[0.12, 0.08, 0.22], [0.13, -0.18, 0.29], [0.13, -0.28, 0.35]], [0.072, 0.052, 0.048], 7, 5, 0x262524),
    // 宋式绯红束腰带与白布领缘
    boxPart([0.45, 0.07, 0.34], [0, 0.22, 0.03], 0x8f2e24),
    boxPart([0.24, 0.05, 0.22], [0, 0.61, 0.04], 0xe8dec6),
    // 前伸稳握缰绳的左右双臂 + 暖肤双手
    taperedTube([[-0.20, 0.50, 0.04], [-0.19, 0.38, 0.26], [-0.15, 0.40, 0.42]], [0.062, 0.050, 0.040], 6, 5, 0x345c72),
    taperedTube([[0.20, 0.50, 0.04], [0.19, 0.38, 0.26], [0.15, 0.40, 0.42]], [0.062, 0.050, 0.040], 6, 5, 0x345c72),
    spherePart([0.046, 0.044, 0.050], [-0.15, 0.40, 0.44], 0xd4ae8a, 7),
    spherePart([0.046, 0.044, 0.050], [0.15, 0.40, 0.44], 0xd4ae8a, 7),
    // 双股深褐牛皮缰绳（自车夫双手柔和下垂弧线直连前方辕马笼头！）
    taperedTube([[-0.15, 0.40, 0.44], [-0.18, 0.34, 1.02], [-0.11, 0.38, 1.62]], [0.014, 0.013, 0.012], 6, 5, 0x2b190d),
    taperedTube([[0.15, 0.40, 0.44], [0.18, 0.34, 1.02], [0.11, 0.38, 1.62]], [0.014, 0.013, 0.012], 6, 5, 0x2b190d),
    // 右手轻扬青竹马鞭
    taperedTube([[0.16, 0.40, 0.44], [0.30, 0.70, 0.78], [0.40, 1.00, 1.12]], [0.014, 0.010, 0.005], 5, 5, 0x8a6434),
    // 宋代精雕头部 + 浅金竹篾斗笠（清晰醒目！）
    ...buildSculptedHeadParts({ baseY: 0.72, headgear: 'strawHat' }).map(g => {
      g.translate(0, 0, 0.02);
      return g;
    }),
  ]);

  // 1A-3. 静立备鞍北宋骏马（四蹄稳踏地面 + 朱锦障泥雕鞍 + 笼头缰绳，专为马厩/拴马桩打造，绝不出现僵死腾空奔跑马！）
  const saddledStandingHorse = joinParts([
    beasts.horse.clone(),
    // 贴背朱锦宋式鞍垫与障泥
    boxPart([0.52, 0.07, 0.56], [0, 1.30, 0.00], 0x8e2b22),
    boxPart([0.05, 0.32, 0.48], [-0.26, 1.15, 0.00], 0x7a251e),
    boxPart([0.05, 0.32, 0.48], [0.26, 1.15, 0.00], 0x7a251e),
    // 前后木雕鞍桥与马镫皮带
    boxPart([0.44, 0.14, 0.07], [0, 1.38, 0.22], 0x4b311b),
    boxPart([0.44, 0.12, 0.07], [0, 1.37, -0.22], 0x4b311b),
    taperedTube([[-0.26, 1.14, 0.02], [-0.28, 0.80, 0.02]], [0.015, 0.013], 5, 4, 0x2c1b10),
    taperedTube([[0.26, 1.14, 0.02], [0.28, 0.80, 0.02]], [0.015, 0.013], 5, 4, 0x2c1b10),
    boxPart([0.04, 0.08, 0.09], [-0.28, 0.77, 0.02], 0xb89648),
    boxPart([0.04, 0.08, 0.09], [0.28, 0.77, 0.02], 0xb89648),
    // 马首牛皮笼头与垂地系马缰绳
    boxPart([0.19, 0.032, 0.036], [0, 1.48, 0.96], 0x2c1b10),
    taperedTube([[0, 1.44, 0.98], [0.06, 1.12, 1.10], [0.08, 0.82, 1.18]], [0.012, 0.011, 0.010], 6, 4, 0x3b2616),
  ]);

  // 1B. 宋代驮驴精编鞍架与双侧竹编驮篓（严密贴合 Horse.glb 派生写实毛驴脊背，彻底告别悬空灰白大蛋！）
  const donkeyPackParts = [
    // 深蓝灰绒鞍毡（弧贴驴背脊 y=0.87..0.93 与腹侧 y=0.69..0.89）
    boxPart([0.36, 0.055, 0.44], [0, 0.905, -0.02], 0x435060),
    boxPart([0.045, 0.20, 0.40], [-0.195, 0.80, -0.02], 0x435060),
    boxPart([0.045, 0.20, 0.40], [0.195, 0.80, -0.02], 0x435060),
    // 深杉木驼鞍架与前后低鞍桥
    boxPart([0.40, 0.042, 0.36], [0, 0.945, -0.02], 0x5c3e26),
    boxPart([0.30, 0.08, 0.045], [0, 0.975, 0.14], 0x4d321d),
    boxPart([0.30, 0.075, 0.045], [0, 0.970, -0.18], 0x4d321d),
    // 左右紧贴竹编方口驮篓（竹青暖麦色 + 篓口麻布粮袋 + 麻绳绑带，零悬空零穿肋！）
    boxPart([0.145, 0.24, 0.34], [-0.265, 0.785, -0.03], 0xb89660),
    boxPart([0.145, 0.24, 0.34], [0.265, 0.785, -0.03], 0xb89660),
    // 篓口圆润鼓起麻布粮袋
    spherePart([0.078, 0.068, 0.155], [-0.265, 0.925, -0.03], 0xd9cbb0, 8),
    spherePart([0.078, 0.068, 0.155], [0.265, 0.925, -0.03], 0xd9cbb0, 8),
    // 捆扎麻绳横竖绑带
    boxPart([0.16, 0.024, 0.355], [-0.265, 0.81, -0.03], 0x59422c),
    boxPart([0.16, 0.024, 0.355], [0.265, 0.81, -0.03], 0x59422c),
    boxPart([0.56, 0.022, 0.026], [0, 0.965, 0.05], 0x4a3522),
    boxPart([0.56, 0.022, 0.026], [0, 0.965, -0.11], 0x4a3522),
    // 胸腹皮革肚带
    boxPart([0.39, 0.024, 0.042], [0, 0.565, 0.02], 0x3b2a1c),
  ];
  const donkeyPack = joinParts(donkeyPackParts);
  // 鞍架与竹编驮篓精准前移 +0.09m 居中坐落驴背脊正中，绝不偏后压臀！
  donkeyPack.translate(0, 0.0, 0.09);

  // 2. 执缰骏马骑士（骏马 + 雕花鞍鞯 + 端坐执缰宋代骑士，衣袍可染色）
  const mountHorse = beasts.horse.clone();
  const riderNonTinted = [
    mountHorse,
    // 朱漆描金马鞍与贴服障泥鞍鞯（收紧外形紧贴马背绝不浮空不穿腹！）
    boxPart([0.56, 0.10, 0.50], [0, 1.29, 0.04], 0x7c2d22),
    boxPart([0.62, 0.28, 0.44], [0, 1.13, 0.04], 0x363f45),
    // 双腿跨鞍与马镫乌靴（外跨至 ±0.35m 严贴马腹外侧不穿胸肋！）
    taperedTube([[-0.26, 1.20, 0.04], [-0.35, 0.90, 0.12], [-0.32, 0.64, 0.08]], [0.070, 0.058, 0.045], 8, 8, 0x2c3438),
    taperedTube([[0.26, 1.20, 0.04], [0.35, 0.90, 0.12], [0.32, 0.64, 0.08]], [0.070, 0.058, 0.045], 8, 8, 0x2c3438),
    spherePart([0.048, 0.032, 0.105], [-0.32, 0.60, 0.12], 0x202326, 7),
    spherePart([0.048, 0.032, 0.105], [0.32, 0.60, 0.12], 0x202326, 7),
    // 缰绳顺斜直连马衔
    taperedTube([[-0.12, 1.48, 0.32], [-0.09, 1.32, 0.90]], [0.008, 0.007], 4, 5, 0x523b26),
    taperedTube([[0.12, 1.48, 0.32], [0.09, 1.32, 0.90]], [0.008, 0.007], 4, 5, 0x523b26),
    ...buildSculptedHeadParts({ baseY: 1.98, headgear: 'bailiffFutou' }).map(g => {
      g.translate(0, 0, 0.02);
      return g;
    }),
  ];
  const riderTinted = markTintableCloth(
    joinParts([
      loftRings(
        [
          { y: 1.24, z: 0.02, rx: 0.22, rzFront: 0.18, rzBack: 0.18 },
          { y: 1.48, z: 0.02, rx: 0.17, rzFront: 0.14, rzBack: 0.14 },
          { y: 1.74, z: 0.03, rx: 0.20, rzFront: 0.15, rzBack: 0.14 },
          { y: 1.88, z: 0.02, rx: 0.09, rzFront: 0.08, rzBack: 0.08 },
        ],
        14,
        0xffffff,
        (x, y) => 0.88 + 0.16 * ((y - 1.24) / 0.64),
      ),
      taperedTube([[-0.18, 1.74, 0.03], [-0.20, 1.56, 0.18], [-0.12, 1.49, 0.32]], [0.062, 0.056, 0.044], 7, 7, 0xffffff),
      taperedTube([[0.18, 1.74, 0.03], [0.20, 1.56, 0.18], [0.12, 1.49, 0.32]], [0.062, 0.056, 0.044], 7, 7, 0xffffff),
    ]),
  );
  // 独立保留骑士上半身与马鞍 riderTop（Node 兜底），以及流线贴背宋式雕鞍+薄障泥+马镫+缰绳 riderSaddle（精确匹配 Horse.glb 实测脊高 y≈1.37m 与马腹半宽 0.28m！）
  const riderSaddle = joinParts([
    // 贴背朱漆薄鞍垫 + 前后微翘鞍桥（严合 Horse.glb 脊背高度 y=1.37m，零悬空零陷背！）
    boxPart([0.48, 0.055, 0.48], [0, 1.37, 0.02], 0x7c2d22),
    boxPart([0.30, 0.080, 0.045], [0, 1.435, 0.22], 0x5c2419),
    boxPart([0.32, 0.090, 0.045], [0, 1.445, -0.18], 0x5c2419),
    // 左右薄皮障泥护片紧贴马腹两侧外缘（|x|=0.285 严密包覆马肋零穿插）
    boxPart([0.026, 0.26, 0.40], [-0.285, 1.21, 0.02], 0x363f45),
    boxPart([0.026, 0.26, 0.40], [0.285, 1.21, 0.02], 0x363f45),
    // 左右皮镫带 + 铁马镫（严丝合缝承托跨鞍骑士双靴底！）
    taperedTube([[-0.28, 1.31, 0.04], [-0.315, 0.86, 0.10]], [0.011, 0.010], 4, 4, 0x3d2a1b),
    taperedTube([[0.28, 1.31, 0.04], [0.315, 0.86, 0.10]], [0.011, 0.010], 4, 4, 0x3d2a1b),
    boxPart([0.048, 0.024, 0.090], [-0.315, 0.84, 0.11], 0x454a50),
    boxPart([0.048, 0.024, 0.090], [0.315, 0.84, 0.11], 0x454a50),
    // 双侧牛皮缰绳直连骑士双手与马衔
    taperedTube([[-0.12, 1.59, 0.34], [-0.11, 1.45, 0.90]], [0.008, 0.007], 4, 5, 0x523b26),
    taperedTube([[0.12, 1.59, 0.34], [0.11, 1.45, 0.90]], [0.008, 0.007], 4, 5, 0x523b26),
  ]);
  const riderTop = joinParts([...riderNonTinted.slice(1).map(g => g.clone()), riderTinted.clone()]);
  const rider = joinParts([...riderNonTinted, riderTinted]);

  // 3. 迎风招展宋式高竿旌旗与酒肆招幌（旗杆在 x=0，细分旗面在 x∈[0.05, 1.48], y∈[2.85, 4.45]，顶点着色器按 x 距离波动）
  const poleParts = [
    taperedTube([[0, 0, 0], [0, 2.4, 0], [0, 4.68, 0]], [0.052, 0.044, 0.032], 8, 8, 0x5c3c24),
    boxPart([.394,.114,.394],[0,.057,0],0x73746d),
    boxPart([.284,.155,.284],[0,.19,0],0xadab99),
    ensureAttributes(new THREE.CylinderGeometry(.084,.111,.181,8).translate(0,.3345,0),0x594338),
    ...[.393,2.815,4.471,4.57].map(y=>ensureAttributes(new THREE.CylinderGeometry(.059,.059,.056,8).translate(0,y,0),0xb17e3e)),
    taperedTube([[-0.08, 4.46, 0], [1.46, 4.46, 0]], [0.024, 0.018], 6, 6, 0x6b472b),
    spherePart([0.065, 0.11, 0.065], [0, 4.76, 0], 0xd4a43c, 8),
    spherePart([0.048, 0.065, 0.048], [0, 4.86, 0], 0xc43224, 7),
  ];
  for(let i=0;i<8;i++){
    const x=.08+i*.19;
    poleParts.push(boxPart([.032,.098,.044],[x,4.446,.008],0xc6a473));
  }
  const clothPlane = new THREE.PlaneGeometry(1.40, 1.58, 26, 15);
  clothPlane.translate(0.75, 3.64, 0);
  // 燕尾分叉旗尾裁切塑形（让旗面呈现经典宋军/酒楼燕尾幡轮廓）
  const cPos = clothPlane.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const px = cPos.getX(i);
    const py = cPos.getY(i);
    const u = THREE.MathUtils.clamp((px - 0.05) / 1.40, 0, 1);
    const vCenter = Math.abs(py - 3.64) / 0.79; // 0 在中轴，1 在上下缘
    const swallowNotch = u > .72 ? (u-.72) * .779 * Math.max(0,1-Math.abs(vCenter-.46)*1.89) : 0;
    cPos.setX(i, px - Math.max(0, swallowNotch));
  }
  clothPlane.computeVertexNormals();
  const flagCloth = markTintableCloth(
    ensureAttributes(clothPlane, 0xffffff, (x, y) => {
      const border = y > 4.30 || y < 2.98 ? 0.80 : 1.02;
      return border * (0.92 + 0.10 * ((y - 2.85) / 1.60));
    }),
  );
  const banner = joinParts([...poleParts, flagCloth]);

  // 4. 振翅盘旋城郭白鸽（流线鸽身 + 舒展双翼 x∈[-0.42, 0.42]，供顶点着色器高频扇翅滑翔）
  const leftWing = new THREE.PlaneGeometry(0.38, 0.18, 5, 2);
  leftWing.rotateX(-Math.PI * 0.5);
  leftWing.translate(-0.22, 0.02, -0.01);
  const lwPos = leftWing.attributes.position;
  for (let i = 0; i < lwPos.count; i++) {
    const span = Math.abs(lwPos.getX(i)) / 0.41;
    lwPos.setZ(i, lwPos.getZ(i) * (1.0 - span * 0.45) - span * span * 0.09);
  }
  leftWing.computeVertexNormals();

  const rightWing = leftWing.clone();
  rightWing.scale(-1, 1, 1);
  // 翻转 X 后修正法线朝向
  rightWing.computeVertexNormals();

  const pigeon = joinParts([
    spherePart([0.055, 0.052, 0.145], [0, 0.0, 0.02], 0xf2f0ea, 9),
    spherePart([0.036, 0.036, 0.044], [0, 0.042, 0.155], 0xe6e4de, 8),
    taperedTube([[0, 0.038, 0.19], [0, 0.032, 0.235]], [0.010, 0.002], 5, 4, 0xd89c4a),
    taperedTube([[0, -0.005, -0.10], [0, 0.005, -0.24]], [0.034, 0.058], 6, 4, 0xdad8d2, null, 0.22),
    ensureAttributes(leftWing, 0xf7f5ef, x => (Math.abs(x) > 0.32 ? 0.78 : 1.0)),
    ensureAttributes(rightWing, 0xf7f5ef, x => (Math.abs(x) > 0.32 ? 0.78 : 1.0)),
  ]);

  const builtDyn = {
    carriage,
    carriageBox,
    carriageCoachman,
    saddledStandingHorse,
    donkeyPack,
    rider,
    riderTop,
    riderSaddle,
    banner,
    pigeon,
  };
  if (compact) cachedUrbanDynamicAssetsCompact = builtDyn;
  else cachedUrbanDynamicAssets = builtDyn;
  return builtDyn;
  } finally {
    activeSegmentScale = prevScale;
  }
}
