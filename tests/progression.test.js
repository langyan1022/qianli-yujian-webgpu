import test from 'node:test';
import assert from 'node:assert/strict';
import {createProgression, realmOf, nextRealm, energyMultiplier} from '../src/progression.js';

test('修为境界随经验提升并给出剑气加成', () => {
  assert.equal(realmOf(0).name, '初入江山');
  assert.equal(realmOf(130).name, '剑意初成');
  assert.equal(realmOf(2000).name, '画中仙人');
  assert.equal(nextRealm(0).name, '剑意初成');
  assert.equal(nextRealm(2000), null);
  assert.equal(energyMultiplier(0), 1);
  assert.ok(energyMultiplier(130) > 1);
  assert.ok(energyMultiplier(2000) > energyMultiplier(130));
});

test('经验累加跨过门槛时报告境界提升', () => {
  const progression = createProgression({storageKey: 'test-cultivation'});
  let leveled = 0;
  progression.onChange(() => { leveled += 1; });
  const start = progression.xp;
  progression.add(0, 'none');
  progression.add(-5, 'bad');
  assert.equal(progression.xp, start);
  progression.add(60, 'seal');
  progression.add(80, 'gate');
  assert.ok(progression.xp >= start + 140);
  assert.ok(leveled >= 1);
  const snapshot = progression.snapshot();
  assert.ok(snapshot.realm.length > 0);
  assert.ok(snapshot.progress >= 0 && snapshot.progress <= 1);
  assert.ok(snapshot.multiplier >= 1);
});
