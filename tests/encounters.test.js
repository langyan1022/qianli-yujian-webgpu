import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createEncounters, ORB_RADIUS, GATE_RADIUS} from '../src/encounters.js';

function build() {
  const scene = new THREE.Scene();
  const rewards = {energy: 0, xp: 0};
  const progression = {add(amount) { rewards.xp += amount; }};
  const sim = {refillEnergy(amount) { rewards.energy += amount; }, state: {player: {position: [0, 25, 0], yaw: 0}}};
  const ui = {toast() {}};
  const world = {player: {position: [0, 25, 0], yaw: 0}};
  const encounters = createEncounters({scene, world, ui, sim, progression, groundAt: () => -.6, bounds: {max: [9600, 700, 1700]}});
  return {encounters, rewards, world, scene};
}

test('灵光在靠近时被收取并奖励剑气与修为', () => {
  const {encounters, rewards, world, scene} = build();
  const active = encounters.spawn('orb');
  assert.ok(active, '应当生成灵光');
  assert.equal(active.kind, 'orb');
  const position = active.holder.position;
  world.player.position = [position.x, position.y, position.z];
  encounters.update(.016, world.player);
  assert.equal(encounters.active, null, '收取后应当消失');
  assert.ok(rewards.energy >= 20);
  assert.ok(rewards.xp >= 20);
  assert.equal(scene.getObjectByName('encounter-orb'), undefined);
});

test('云中仙门远离时保留，靠近时通过并移除', () => {
  const {encounters, rewards, world} = build();
  const active = encounters.spawn('gate');
  assert.ok(active);
  const position = active.holder.position;
  world.player.position = [position.x + GATE_RADIUS + 20, position.y, position.z];
  encounters.update(.016, world.player);
  assert.ok(encounters.active, '离得远时仙门仍然存在');
  world.player.position = [position.x + 1, position.y, position.z];
  encounters.update(.016, world.player);
  assert.equal(encounters.active, null);
  assert.ok(rewards.energy >= 35);
  assert.ok(rewards.xp >= 50);
  assert.ok(ORB_RADIUS > GATE_RADIUS);
});

test('仙门到时会消散，且非法时间会报错', () => {
  const {encounters, world} = build();
  const active = encounters.spawn('orb');
  assert.ok(active);
  encounters.update(80, world.player);
  assert.equal(encounters.active, null);
  assert.throws(() => encounters.update(-1, world.player));
});

