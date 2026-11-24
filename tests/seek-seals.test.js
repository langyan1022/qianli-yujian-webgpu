import test from 'node:test';
import assert from 'node:assert/strict';
import { SEAL_RADIUS, selectSealSites, reachedSeal } from '../src/seek-seals.js';

const sites = [
  {kind: 'village', scrollX: 4000, x: -800, z: 200},
  {kind: 'village', scrollX: 8000, x: -200, z: 180},
  {kind: 'bridge', scrollX: 9000, x: 30, z: 160},
  {kind: 'estate', scrollX: 12000, x: 400, z: 220},
  {kind: 'mill', scrollX: 15000, x: 800, z: 120},
  {kind: 'water-village', scrollX: 18000, x: 1200, z: 90},
  {kind: 'pavilion', scrollX: 21000, x: 1600, z: 200},
  {kind: 'long-bridge', scrollX: 24000, x: 2000, z: 150},
];

test('画卷残印均匀分布在可寻胜的地标上', () => {
  const selected = selectSealSites(sites, [{x: -310, z: -35}, {x: 90, z: -60}]);
  assert.ok(selected.length >= 8 && selected.length <= 24);
  assert.equal(new Set(selected.map(seal => seal.id)).size, selected.length);
  assert.equal(selected[0].kind, 'anchor');
  assert.ok(selected.some(seal => seal.x < 0) && selected.some(seal => seal.x > 0));
  for (const seal of selected) {
    assert.ok(Number.isFinite(seal.x) && Number.isFinite(seal.z));
  }
});

test('接近残印才会被收集', () => {
  const seal = {x: 100, y: 10, z: 50};
  assert.equal(reachedSeal([100, 10, 50], seal), true);
  assert.equal(reachedSeal([100 + SEAL_RADIUS - .1, 10, 50], seal), true);
  assert.equal(reachedSeal([100 + SEAL_RADIUS + 1, 10, 50], seal), false);
  assert.equal(reachedSeal([100, 10 + SEAL_RADIUS + 2, 50], seal), false);
});
