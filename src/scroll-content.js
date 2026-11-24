import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;

function seeded(index) {
  const value = Math.sin(index * 12.9898 + 4.1414) * 43758.5453;
  return value - Math.floor(value);
}

function tube(points, radius, radial = 5) {
  const curve = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  return new THREE.TubeGeometry(curve, Math.max(6, points.length * 3), radius, radial, false);
}

function willowGeometries() {
  // 北宋临水垂杨柳：斜倚苍皮分叉古柳干 + 30 缕柔垂细柳丝 + 数百枚「柳叶如眉」披针形垂叶帘
  const trunk = [];
  trunk.push(
    tube(
      [[0, -0.12, 0], [0.06, 0.78, 0.03], [0.15, 1.62, 0.08], [0.10, 2.28, 0.05]],
      0.145,
      7,
    ),
  );
  // 根部盘结树根隆起
  for (let r = 0; r < 4; r++) {
    const ra = (r / 4) * TAU + 0.4;
    trunk.push(
      tube(
        [[Math.cos(ra) * 0.06, 0.32, Math.sin(ra) * 0.06], [Math.cos(ra) * 0.24, -0.08, Math.sin(ra) * 0.24]],
        0.055,
        5,
      ),
    );
  }
  const branches = [
    [[0.12, 1.65, 0.06], [0.42, 2.28, 0.14], [0.68, 2.72, 0.24]],
    [[0.10, 1.72, 0.04], [-0.32, 2.34, -0.14], [-0.58, 2.76, -0.28]],
    [[0.12, 1.82, 0.07], [0.14, 2.48, 0.40], [0.22, 2.86, 0.64]],
    [[0.09, 1.68, 0.05], [-0.22, 2.24, 0.34], [-0.40, 2.62, 0.58]],
    [[0.11, 1.92, 0.04], [0.26, 2.52, -0.28], [0.44, 2.84, -0.48]],
  ];
  for (const branch of branches) trunk.push(tube(branch, 0.048, 5));

  const leafPos = [];
  const leafCol = [];
  const leafIdx = [];
  const cTwig = new THREE.Color(0x526b36);
  const cJade = new THREE.Color(0x3a6e42);
  const cTender = new THREE.Color(0x7ca653);
  const tmpC = new THREE.Color();

  for (let index = 0; index < 30; index++) {
    const angle = (index / 30) * TAU + seeded(index) * 0.22;
    const reach = 0.58 + seeded(index + 40) * 0.68;
    const drop = 1.25 + seeded(index + 90) * 1.05;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    const topY = 2.62 + seeded(index + 7) * 0.42;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08 + ca * 0.24, topY, 0.04 + sa * 0.24),
      new THREE.Vector3(0.10 + ca * reach * 0.72, topY + 0.14 + seeded(index + 13) * 0.18, 0.05 + sa * reach * 0.72),
      new THREE.Vector3(0.10 + ca * reach, topY - drop * 0.46, 0.05 + sa * reach),
      new THREE.Vector3(0.12 + ca * (reach + 0.08), topY - drop, 0.06 + sa * (reach + 0.08)),
    ]);

    // 纤细垂柳柔丝（双面细扁带，避免粗绿圆管感）
    const segs = 9;
    const baseV = leafPos.length / 3;
    const px = -sa, pz = ca;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const pt = curve.getPoint(u);
      const hw = THREE.MathUtils.lerp(0.013, 0.005, u);
      leafPos.push(pt.x - px * hw, pt.y, pt.z - pz * hw, pt.x + px * hw, pt.y, pt.z + pz * hw);
      tmpC.copy(cTwig).lerp(cTender, u * 0.55);
      leafCol.push(tmpC.r, tmpC.g, tmpC.b, tmpC.r, tmpC.g, tmpC.b);
      if (s < segs) {
        const r0 = baseV + s * 2;
        leafIdx.push(r0, r0 + 2, r0 + 1, r0 + 1, r0 + 2, r0 + 3);
      }
    }

    // 沿每根垂丝两侧交替缀满修长披针形细柳叶（柳叶如眉，7 对 = 14 枚/丝）
    for (let lf = 1; lf <= 7; lf++) {
      const u = 0.14 + (lf / 8) * 0.82;
      const pt = curve.getPoint(u);
      for (const side of [-1, 1]) {
        const spread = 0.085 + seeded(index * 11 + lf * 3 + side) * 0.045;
        const dropLeaf = 0.20 + seeded(index * 17 + lf) * 0.09;
        const outX = px * side * spread + ca * 0.035;
        const outZ = pz * side * spread + sa * 0.035;
        const hw = 0.022;
        const v0 = leafPos.length / 3;
        leafPos.push(
          pt.x, pt.y, pt.z,
          pt.x + outX * 0.46 - ca * hw, pt.y - dropLeaf * 0.44, pt.z + outZ * 0.46 - sa * hw,
          pt.x + outX * 0.46 + ca * hw, pt.y - dropLeaf * 0.44, pt.z + outZ * 0.46 + sa * hw,
          pt.x + outX, pt.y - dropLeaf, pt.z + outZ,
        );
        tmpC.copy(cJade).lerp(cTender, 0.25 + u * 0.68);
        leafCol.push(
          cJade.r, cJade.g, cJade.b,
          tmpC.r * 0.95, tmpC.g * 0.95, tmpC.b * 0.95,
          tmpC.r * 0.95, tmpC.g * 0.95, tmpC.b * 0.95,
          tmpC.r * 1.06, tmpC.g * 1.06, tmpC.b * 1.04,
        );
        leafIdx.push(v0, v0 + 1, v0 + 3, v0, v0 + 3, v0 + 2);
      }
    }
  }

  const strandsGeom = new THREE.BufferGeometry();
  strandsGeom.setAttribute('position', new THREE.Float32BufferAttribute(leafPos, 3));
  strandsGeom.setAttribute('color', new THREE.Float32BufferAttribute(leafCol, 3));
  strandsGeom.setIndex(leafIdx);
  strandsGeom.computeVertexNormals();

  const mergedTrunk = mergeGeometries(trunk, false);
  trunk.forEach(geometry => geometry.dispose());
  return { trunk: mergedTrunk, strands: strandsGeom };
}

export function createShoreWillows({ root, mats, groundAt, surfaces }) {
  const group = new THREE.Group();
  group.name = 'shore-willows';
  root.add(group);
  const placements = [];
  const surfaces_ = surfaces.filter(surface => !surface.components);
  for (const [index, surface] of surfaces_.entries()) {
    for (let attempt = 0; attempt < 90; attempt++) {
      const angle = (index * 5.13 + attempt * 2.399) % TAU;
      const radius = .90 + seeded(index * 31 + attempt) * .16;
      const x = surface.x + Math.cos(angle) * surface.rx * radius;
      const z = surface.z + Math.sin(angle) * surface.rz * radius;
      const ground = groundAt(x, z);
      if (ground < .5 || ground > 3.4) continue;
      const local = [groundAt(x - 1.5, z), groundAt(x + 1.5, z), groundAt(x, z - 1.5), groundAt(x, z + 1.5)];
      if (Math.max(...local) - Math.min(...local) > 1.5) continue;
      const probe = [
        groundAt(x + Math.cos(angle) * 6, z + Math.sin(angle) * 6),
        groundAt(x - Math.cos(angle) * 6, z - Math.sin(angle) * 6),
        groundAt(x + 7, z), groundAt(x - 7, z), groundAt(x, z + 7), groundAt(x, z - 7),
      ];
      if (Math.min(...probe) > -.15) continue;
      placements.push({ x, y: ground, z, angle: seeded(index * 71 + attempt) * TAU, scale: .85 + seeded(index * 91 + attempt) * .45 });
    }
  }
  const mountainShorelines = surfaces.filter(surface => surface.components && surface.z > -520);
  for (const [index, surface] of mountainShorelines.entries()) {
    for (let attempt = 0; attempt < 120; attempt++) {
      const angle = seeded(index * 17.3 + attempt * 1.71) * TAU;
      const radius = .62 + seeded(index * 29.7 + attempt * 2.13) * .34;
      const x = surface.x + Math.cos(angle) * surface.rx * radius;
      const z = surface.z + Math.sin(angle) * surface.rz * radius;
      const ground = groundAt(x, z);
      if (ground < .5 || ground > 3.2) continue;
      const local = [groundAt(x - 2, z), groundAt(x + 2, z), groundAt(x, z - 2), groundAt(x, z + 2)];
      if (Math.max(...local) - Math.min(...local) > 1.6) continue;
      if (groundAt(x + Math.cos(angle) * 8, z + Math.sin(angle) * 8) > -.15) continue;
      if (placements.some(point => (point.x - x) ** 2 + (point.z - z) ** 2 < 64)) continue;
      placements.push({ x, y: ground, z, angle: seeded(index * 41 + attempt) * TAU, scale: .8 + seeded(index * 53 + attempt) * .4 });
    }
  }
  const geometries = willowGeometries();
  const build = (geometry, material, name) => {
    const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
    mesh.name = name;
    const transform = new THREE.Object3D();
    placements.forEach((point, index) => {
      transform.position.set(point.x, point.y - .05, point.z);
      transform.rotation.set(0, point.angle, 0);
      transform.scale.setScalar(point.scale);
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 4;
    group.add(mesh);
  };
  const willowLeafMat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  if (mats.foliage?.positionNode) {
    willowLeafMat.positionNode = mats.foliage.positionNode;
  }
  build(geometries.trunk, mats.wood, 'willow-trunks');
  build(geometries.strands, willowLeafMat, 'willow-strands');
  return { group, count: placements.length, placements };
}


