import * as THREE from 'three/webgpu';
import { gardenStone } from '../world/weathered-stone.js';
import { carvedLimestone } from '../tsl/carved-limestone.js';
import { riverbankPlants } from '../world/riverbank-trees.js';
import { gardenFoliage } from '../world/riverbank-foliage.js';
import { villaX, villaZ } from './peach-terrace.js';

// Weathered spurs project beyond the waterline. Keep the southern approach
// open for skiffs, and permit boats to pass between separate outcrops.
export function tidalRocks(parent, coast, colliders) {
  const { cos, sin, abs, PI } = Math;
  const poses = [], p = new THREE.Object3D();
  for (let i = 0; i < 31; i++) {
    const a = (i + .29 * sin(i * 1.72)) * 2 * PI / 31;
    const exposure = .49 + .34 * cos(a * 5 + .3) - .17 * sin(a * 7);
    if (exposure < .23) continue;
    const radius = coast.shorelineRadius(a);
    const cx = coast.x + coast.rx * cos(a) * radius, cz = coast.z + coast.rz * sin(a) * radius;
    for (let j = 0; j < 8; j++) {
      const along = (j - 2) * (1.81 + 1.4 * exposure), across = 3.54 * sin(3.83 * j + a);
      const x = cx + along * cos(a) - across * sin(a), z = cz + along * sin(a) + across * cos(a);
      if (abs(x - villaX) < 42 && z > villaZ) continue;
      const surface = coast.heightAt(x, z);
      if (surface > 2.5) continue;
      const w = (1.3 + 3.1 * exposure) * (1 + .24 * sin(i * 7.12 + 2.96 * j) - j * .092);
      const h = w * (.88 + .39 * cos(4 * i + j)), yaw = -a + .38 * sin(i + 1.47 * j);
      const y = Math.max(surface, 0) - .16 * h;
      p.position.set(x, y, z);
      p.scale.set(1.23 * w, h, .85 * w);
      p.rotation.set(0, yaw, 0);
      p.updateMatrix();
      poses.push(p.matrix.clone());
      colliders.push({ type: 'obb', cx: x, cz: z, yaw, hx: .94 * w, hz: .64 * w, minY: -.54, maxY: y + .92 * h });
    }
  }
  const reefs = new THREE.InstancedMesh(gardenStone(5, 15, 9), carvedLimestone(), poses.length);
  reefs.name = 'peach-tidal-reefs';
  reefs.receiveShadow = true;
  poses.forEach((pose, i) => reefs.setMatrixAt(i, pose));
  parent.add(reefs);
}

export function rockGarden(parent, ground, colliders) {
  const material = carvedLimestone(), rocks = [gardenStone(3), gardenStone(7), gardenStone(11)];
  const grass = [], shrubs = [];
  function plant(list, x, z, s) {
    const matrix = new THREE.Matrix4().makeRotationY(x * 7 + z * 3);
    matrix.scale(new THREE.Vector3(s, s, s)).setPosition(x, ground(x, z) - .035, z);
    list.push(matrix);
  }
  // The two groups occupy the north lawn. Their entire footprints, including
  // the low companion stones, stay off the coping and both stair landings.
  for (const [cx, cz, height, dir] of [[-6.32, 10.05, 1.75, 1], [6.54, 10.77, 1.06, -1]]) {
    const group = new THREE.Group();
    group.name = 'qingyin-rock-garden';
    parent.add(group);
    let i = 0;
    for (const [dx, dz, width, deep, rise] of [
      [0, 0, .64, .58, 1], [.71, -.19, .49, .44, .6], [-.75, .17, .63, .52, .51],
      [.18, .57, .61, .34, .32], [1.2, .18, .43, .39, .28], [-1.31, -.24, .32, .43, .23],
    ]) {
      const x = cx + dir * dx, z = cz + dz, y = ground(x, z), h = height * rise;
      const stone = new THREE.Mesh(rocks[i++ % rocks.length], material);
      stone.scale.set(width, h * .64 + .09, deep);
      stone.position.set(x, y + h * .36 - .09, z);
      stone.rotation.y = dir * (.32 + dx * .53);
      stone.castShadow = stone.receiveShadow = true;
      group.add(stone);
      colliders?.push({ type: 'box',
        min: [villaX + x - width * .79, y - .24, villaZ + z - deep * .79],
        max: [villaX + x + width * .79, y + h * .93, villaZ + z + deep * .79],
      });
    }
    for (let j = 0; j < 29; j++) {
      const a = j * 2.4, r = .74 + .24 * Math.sin(j * 4.19);
      plant(j % 7 ? grass : shrubs, cx + Math.cos(a) * 2.07 * r, cz + Math.sin(a) * 1.22 * r,
        .45 + .28 * (1 + Math.sin(3.711 * j)));
    }
  }
  for (const s of [-1, 1]) {
    // Plant in tapered clumps along the walls. Leave the approach to each
    // stair, the qin and the views through the lattice unobstructed.
    for (const [cx, cz, w, d, count] of [
      [20.3, 24.33, 3.42, 2.13, 24], [14.4, -20.13, 3.19, 2.43, 29],
      [9, -10.28, 2.05, 1.37, 14], [13.52, -1.11, 3.51, 1.07, 22],
      [17.34, 6.64, 3.82, 1.28, 22], [6.36, 24.91, 1.93, 1.1, 13],
    ]) {
      for (let i = 0; i < count; i++) {
        const a = 2.4 * i + s * cx, r = Math.sqrt(i / count);
        const size = (.94 - .45 * r) * (.94 + .42 * Math.sin(4.83 * i + s));
        plant(i % 5 ? grass : shrubs, s * cx + w * r * Math.cos(a), cz + d * r * Math.sin(a), size);
      }
    }
    for (let i = 0; i < 21; i++) {
      const z = 19.16 + .18 * Math.sin(i * 3.7);
      plant(grass, s * (3.27 + i * .21), z, .34 + .16 * Math.sin(i * 4.5));
    }
    for (let i = 0; i < 18; i++) {
      plant(i % 3 ? grass : shrubs, s * (6.1 + i * .37), 4.32 + .23 * Math.cos(2.58 * i), .56 + .31 * Math.sin(i * 3.57));
    }
  }
  for (const [name, matrices] of [['shrub', shrubs], ['grass', grass]]) {
    const leaves = new THREE.InstancedMesh(riverbankPlants(name), gardenFoliage(), matrices.length);
    leaves.name = 'qingyin-' + name;
    leaves.receiveShadow = true;
    const tint = new THREE.Color();
    matrices.forEach((m, i) => {
      leaves.setMatrixAt(i, m);
      leaves.setColorAt(i, tint.setRGB(.89 + .13 * Math.sin(i), .95, .73));
    });
    parent.add(leaves);
  }
}
