import test from 'node:test';
import assert from 'node:assert/strict';
import { gatePlace, ritualPlace } from '../src/ritual-inscription.js';
import { RITUAL_HANDOFF, ritualCloudOpacity } from '../src/portal/flight-time.js';
import { TELEPORT_FORMATION_SPECS } from '../src/teleport-formations.js';

test('传送题字只写去处，同名秘境入口指回主卷', () => {
  const labels = Object.fromEntries(TELEPORT_FORMATION_SPECS.map(target => [target.id, ritualPlace(target)]));
  assert.deepEqual(labels, {
    ferry: '望江津', qingxi: '清溪县城', yunshuo: '云朔山城', jinxi: '锦溪州城',
    diecui: '叠翠梯田', bianliang: '东京汴梁', crimsonLoong: '丹枫赤龙谷',
    huaguo: '花果山', yanziwu: '姑苏燕子坞', peachBlossomIsland: '东海桃花岛',
    haimen: '海门望潮',
  });
  for (const id of ['bianliang', 'crimsonLoong', 'huaguo']) {
    assert.equal(ritualPlace({ id }, id), '千里江山');
    assert.equal(ritualPlace({ id }, 'ferry'), labels[id]);
  }
  assert.equal(ritualPlace({cityLabel: '苏州（阊门）'}), '苏州');
  assert.equal(ritualPlace(null), '');
  assert.equal(gatePlace(null), '');
  assert.equal(gatePlace(TELEPORT_FORMATION_SPECS.find(t => t.id === 'huaguo')), '东海尽头');
});

test('云幕仅在场景交接时合拢，起阵和落地时视野完全打开', () => {
  assert.equal(ritualCloudOpacity(0), 0);
  assert.equal(ritualCloudOpacity(RITUAL_HANDOFF), 1);
  assert.equal(ritualCloudOpacity(1), 0);
  let last = 0;
  for (let i = 1; i <= 1000; i++) {
    const u = i / 1000;
    const opacity = ritualCloudOpacity(u);
    assert.ok(opacity >= 0 && opacity <= 1);
    assert.ok(u <= RITUAL_HANDOFF ? opacity >= last : opacity <= last);
    last = opacity;
  }
});
