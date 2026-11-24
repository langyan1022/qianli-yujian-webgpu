import test from 'node:test';
import assert from 'node:assert/strict';
import {createCodex, CODEX_KINDS} from '../src/scroll-codex.js';

const sites = [
  {kind: 'village', x: -800, z: 200},
  {kind: 'village', x: -200, z: 180},
  {kind: 'bridge', x: 30, z: 160},
  {kind: 'mill', x: 800, z: 120},
  {kind: 'waterfall', x: 1200, z: -200},
  {kind: 'boat', x: 900, z: 100},
];

test('图鉴按地标种类分组并统计收录数量', () => {
  const codex = createCodex({sites, storageKey: 'test-codex'});
  const snapshot = codex.snapshot();
  assert.ok(snapshot.total >= 5);
  assert.equal(snapshot.collected, 0);
  const labels = snapshot.groups.map(group => group.label);
  assert.ok(labels.includes('村舍') && labels.includes('桥') && labels.includes('水磨') && labels.includes('飞泉'));
  assert.ok(!labels.includes('船只'));
  assert.ok(snapshot.groups.every(group => typeof group.total === 'number' && group.entries.length === group.total));
  assert.ok(CODEX_KINDS.includes('village'));
});

test('飞近地标才收录，收录后计数增加', () => {
  const codex = createCodex({sites, storageKey: 'test-codex-2'});
  let unlocked = 0;
  const codex2 = createCodex({sites, storageKey: 'test-codex-3', onUnlock: () => { unlocked += 1; }});
  codex.update([0, 20, 0]);
  assert.equal(codex.collected, 0);
  codex.update([30, 20, 160]);
  assert.equal(codex.collected, 1);
  codex2.update([30, 20, 160]);
  codex2.update([31, 20, 161]);
  assert.equal(codex2.collected, 1);
  assert.equal(unlocked, 1);
});
