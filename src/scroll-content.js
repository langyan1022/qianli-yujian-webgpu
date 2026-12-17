import * as THREE from 'three/webgpu';
import {riverbankTree} from './world/riverbank-trees.js';
import {gardenFoliage} from './world/riverbank-foliage.js';
import {orchardMaterials} from './tsl/orchard-node.js';

const TAU = Math.PI * 2;

function seeded(index) {
  const value = Math.sin(index * 12.9898 + 4.1414) * 43758.5453;
  return value - Math.floor(value);
}

export function createShoreWillows({ root, groundAt, surfaces }) {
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
  const {trunk,crown}=riverbankTree('willow',false,'stream');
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
  build(trunk,orchardMaterials().bark,'willow-trunks');
  build(crown,gardenFoliage(),'willow-strands');
  return { group, count: placements.length, placements };
}


