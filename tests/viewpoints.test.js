import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createViewpoints } from '../src/viewpoints.js';

test('取景点标记随自由模式显隐，进入范围只触发一次', () => {
  const scene = new THREE.Scene();
  const viewpoints = createViewpoints({scene});
  assert.ok(viewpoints.items.length >= 6, '取景点数量不足');
  assert.equal(viewpoints.group.visible, false);
  viewpoints.setVisible(true);
  assert.equal(viewpoints.group.visible, true);
  const bridge = viewpoints.items.find(item => item.id === 'bridge');
  assert.ok(bridge);
  const entered = [];
  viewpoints.update(.016, bridge.position, item => entered.push(item.id));
  assert.deepEqual(entered, ['bridge']);
  assert.equal(bridge.found, true);
  viewpoints.update(.016, bridge.position, item => entered.push(item.id));
  assert.deepEqual(entered, ['bridge'], '同一取景点不应重复触发');
  viewpoints.setVisible(false);
  assert.equal(viewpoints.group.visible, false);
  assert.equal(bridge.found, false, '退出自由模式后应重置');
});
