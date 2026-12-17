import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { house } from '../src/world/world-builders.js';
import { addVillageCraft } from '../src/world/village-craft.js';
import { createVillageJoineryMap } from '../src/world/village-surfaces.js';

test('Tiled residential joinery keeps the entry, rafters and footings in house space', () => {
  const root = new THREE.Group();
  const mats = {};
  for (const [i, key] of ['rock', 'wall', 'wood', 'darkWood', 'roof', 'slate', 'woodLight',
    'window', 'thatch', 'thatchDark', 'mudWall', 'wattleWall', 'timber'].entries()) {
    mats[key] = new THREE.MeshStandardMaterial({ color: 0x504032 + i * 0x080a06 });
  }
  const colliders = [], ground = (x, z) => 3 + x * .009 - z * .011;
  const cases = [0, 3, 4, 9, 2];
  const houses = cases.map((variant, i) => house(root, 9*i, -5, .83 + i*.097,
    mats, colliders, ground, i*.374, .6, variant, { skipCourtyard: true }));
  assert.deepEqual(houses.map(h=>h.metrics.openings.length),[4,7,4,4,2]);
  // The batching pass can move glass under hosts and can share materials
  // across districts. Fittings must come from the original opening positions.
  for(const {group} of houses){
    const glass=group.children.filter(m=>m.material===mats.window);
    const host=new THREE.Group();
    group.add(host);
    for(const mesh of glass)host.add(mesh);
  }
  const bounds = JSON.stringify(colliders);
  addVillageCraft(root, houses, mats);
  assert.equal(JSON.stringify(colliders), bounds);
  const batch = name => root.getObjectByName('village-craft-' + name);
  const matrix = new THREE.Matrix4();
  function local(name, houseIndex, instance = houseIndex) {
    batch(name).getMatrixAt(instance, matrix);
    matrix.premultiply(houses[houseIndex].group.matrixWorld.clone().invert());
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  }
  const openings=houses.flatMap(h=>h.metrics.openings);
  assert.equal(batch('window').count,openings.length);
  for(let i=0;i<openings.length;i++){
    const p=openings[i],h=houses.findIndex(h=>h.metrics.openings.includes(p));
    const center=local('window',h,i);
    assert.ok(Math.abs(center.y-p.y)<1e-5);
    assert.equal(Math.sign(center.z),p.face);
  }
  assert.equal(batch('entry').count, 8);
  assert.equal(batch('stone-footing').count, 4);
  assert.equal(batch('flying-rafters').count, 4);
  assert.equal(batch('upper-timber').count, 1);
  assert.equal(batch('tile-narrow').count, 1);
  for (let i = 0; i < 4; ++i) {
    const { metrics, baseY, bottom } = houses[i];
    const front = local('entry', i, 2*i), back = local('entry', i, 2*i+1);
    assert.ok(front.distanceTo(new THREE.Vector3(0, 0, 1.58)) < 1e-5);
    assert.ok(back.distanceTo(new THREE.Vector3(0, 0, -1.58)) < 1e-5);
    const rafter = local('flying-rafters', i);
    assert.ok(Math.abs(rafter.y - metrics.wallHeight - [0, 2.02, .02, 0][i]) < 1e-5);
    batch('stone-footing').getMatrixAt(i, matrix);
    const bottomY = new THREE.Vector3(0, -1, 0).applyMatrix4(matrix).y;
    assert.ok(Math.abs(bottomY - bottom) < 1e-5 && bottomY < baseY);
  }
  const tiled = root.children.filter(c => c.material === batch('entry').material);
  assert.ok(tiled.length <= 8);
  let triangles = 0;
  for (const mesh of tiled) {
    assert.ok(mesh.isInstancedMesh && mesh.userData.villageCraft);
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(mesh.geometry.attributes.uv.array.every(x => x >= 0 && x <= 1));
    triangles += mesh.count * mesh.geometry.index.count / 3;
  }
  assert.ok(triangles < 4 * 5000);
});

test('All four handwritten signs are painted and repeatable without a system font', () => {
  const atlas = createVillageJoineryMap().image;
  assert.equal(atlas.width, 512);
  assert.deepEqual(atlas.data, createVillageJoineryMap().image.data);
  const counts = new Set();
  for (let i = 0; i < 4; ++i) {
    const x = (i%2)*256, y = 364 + Math.floor(i/2)*74;
    let ink = 0;
    for (let u = 65; u < 195; u++) for (let v = 9; v < 65; v++) {
      if (atlas.data[((y+v)*512+x+u)*4] > 229) ink++;
    }
    assert.ok(ink > 300, 'ink must cover the plaque interior');
    counts.add(ink);
  }
  assert.equal(counts.size, 4);
});
