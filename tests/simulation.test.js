import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Simulation, insideCollider } from '../src/simulation.js';
import { MAP, WORLD_BOUNDS, FLIGHT } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { runTour } from './journey-pilot.js';

const dt = 1 / 60;
function run(sim, seconds, input = {}) {
  for (let elapsed = 0; elapsed < seconds; elapsed += dt) sim.update(dt, input);
}

function moveVertically(sim, height) {
  for (let elapsed = 0; elapsed < 45; elapsed += dt) {
    const delta = height - sim.state.player.position[1];
    if (Math.abs(delta) < 0.3) { sim.update(dt, { brake: true }); return; }
    sim.update(dt, { lift: Math.max(-1, Math.min(1, delta / 4)) });
  }
  throw new Error(`Unable to reach altitude ${height}.`);
}

function moveHorizontally(sim, x, z) {
  for (let elapsed = 0; elapsed < 100; elapsed += dt) {
    const p = sim.state.player;
    const length = Math.hypot(x - p.position[0], z - p.position[2]);
    if (length < 0.25) { sim.update(dt, { brake: true }); return; }
    const yaw = Math.atan2(x - p.position[0], p.position[2] - z);
    const turn = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw));
    sim.update(dt, {
      turn: Math.max(-1, Math.min(1, turn * 3)),
      forward: Math.abs(turn) < 0.15 ? Math.max(0.03, Math.min(1, length / 20)) : 0,
      boost: length > 60,
    });
  }
  throw new Error(`Unable to reach [${x}, ${z}].`);
}

function visibleSurface(colliders, x, z) {
  let highest = 0;
  for (const collider of colliders) {
    if (collider.type === 'heightfield' && x >= collider.min[0] && x <= collider.max[0] && z >= collider.min[2] && z <= collider.max[2]) highest = Math.max(highest, collider.heightAt(x, z));
  }
  return highest;
}

test('new flight remains hovering without input', () => {
  const sim = new Simulation();
  run(sim, 10);
  assert.deepEqual(sim.state.player.position, MAP.start);
  assert.deepEqual(sim.state.player.velocity, [0, 0, 0]);
  assert.equal(sim.state.player.speed, 0);
  assert.equal(sim.state.distance, 0);
});

test('vertical lift ascends and descends independently of forward flight', () => {
  const sim = new Simulation();
  run(sim, 3, { lift: 1 });
  assert.ok(sim.state.player.position[1] > MAP.start[1] + 20);
  assert.equal(sim.state.player.position[0], MAP.start[0]);
  assert.equal(sim.state.player.position[2], MAP.start[2]);
  const upper = sim.state.player.position[1];
  run(sim, 2, { lift: -1 });
  assert.ok(sim.state.player.position[1] < upper - 10);
  assert.ok(sim.state.player.velocity[1] < -7.5);
});

test('forward flight follows upward pitch and stopping preserves altitude', () => {
  const sim = new Simulation();
  run(sim, 4, { forward: 1, pitch: 0.7 });
  assert.ok(sim.state.player.position[1] > MAP.start[1] + 25);
  assert.ok(sim.state.player.position[2] < MAP.start[2] - 35);
  sim.update(dt, { brake: true });
  const stopped = [...sim.state.player.position];
  run(sim, 5, { brake: true });
  assert.deepEqual(sim.state.player.position, stopped);
  assert.equal(sim.state.player.speed, 0);
});

test('releasing forward slows to a stable hover and boost increases speed', () => {
  const sim = new Simulation();
  run(sim, 3, { forward: 1 });
  const cruise = sim.state.player.speed;
  run(sim, 3, { forward: 1, boost: true });
  assert.ok(sim.state.player.speed > cruise * 1.8);
  run(sim, 4);
  const stationary = [...sim.state.player.position];
  run(sim, 2);
  assert.ok(Math.hypot(...sim.state.player.velocity) < 0.005);
  assert.ok(Math.hypot(...sim.state.player.position.map((value, axis) => value - stationary[axis])) < 0.01);
  assert.equal(sim.state.player.position[1], MAP.start[1]);
});

test('sword energy spends during boost and recovers at flight and hover rates', () => {
  const sim = new Simulation();
  assert.equal(sim.state.player.energy, 100);
  assert.equal(sim.state.player.boosting, false);
  for (let frame = 0; frame < 120; frame++) sim.update(dt, { forward: 1, boost: true });
  assert.ok(Math.abs(sim.state.player.energy - 64) < 1e-7);
  assert.equal(sim.state.player.boosting, true);
  assert.ok(sim.state.player.speed > 58);
  for (let frame = 0; frame < 120; frame++) sim.update(dt, { forward: 1 });
  assert.ok(Math.abs(sim.state.player.energy - 80) < 1e-7);
  assert.equal(sim.state.player.boosting, false);
  for (let frame = 0; frame < 60; frame++) sim.update(dt, { brake: true });
  assert.ok(Math.abs(sim.state.player.energy - 92) < 1e-7);
  for (let frame = 0; frame < 120; frame++) sim.update(dt);
  assert.equal(sim.state.player.energy, 100);
});

function exhaustEnergy(sim) {
  for (let frame = 0; frame < 360; frame++) {
    sim.update(dt, { forward: 1, boost: true });
    if (!sim.state.player.boosting) return;
  }
  assert.fail('Continuous boosting should use the initial energy within six seconds.');
}

test('exhaustion returns smoothly to cruise and requires releasing Shift even after full recovery', () => {
  const sim = new Simulation();
  exhaustEnergy(sim);
  assert.ok(sim.state.player.energy < 0.2);
  assert.ok(sim.state.player.speed > 55, 'Exhaustion must preserve momentum.');
  let priorSpeed = sim.state.player.speed;
  for (let frame = 0; frame < 120; frame++) {
    sim.update(dt, { forward: 1, boost: true });
    assert.equal(sim.state.player.boosting, false, 'Held Shift must not alternate boost each frame.');
    assert.ok(Math.abs(sim.state.player.speed - priorSpeed) < 2);
    priorSpeed = sim.state.player.speed;
  }
  assert.ok(sim.state.player.energy >= 16 && sim.state.player.energy < 16.2);
  assert.ok(Math.abs(sim.state.player.speed - FLIGHT.cruiseSpeed) < 1);
  for (let frame = 0; frame < 660; frame++) {
    sim.update(dt, { forward: 1, boost: true });
    assert.equal(sim.state.player.boosting, false, 'Recovered energy must not restart an exhausted held boost.');
  }
  assert.equal(sim.state.player.energy, 100);
  sim.update(dt, { forward: 1 });
  sim.update(dt, { forward: 1, boost: true });
  assert.equal(sim.state.player.boosting, true);
  assert.ok(sim.state.player.energy < 100);
});

test('restarting boost requires 20 energy while empty energy never disables vertical lift', () => {
  const sim = new Simulation();
  exhaustEnergy(sim);
  sim.update(dt, { brake: true });
  const startHeight = sim.state.player.position[1];
  const startHorizontal = [sim.state.player.position[0], sim.state.player.position[2]];
  for (let frame = 0; frame < 120; frame++) sim.update(dt, { lift: 1, boost: true });
  assert.ok(sim.state.player.position[1] > startHeight + 29);
  assert.ok(Math.abs(sim.state.player.velocity[1] - FLIGHT.liftSpeed) < 0.01);
  assert.deepEqual([sim.state.player.position[0], sim.state.player.position[2]], startHorizontal);
  assert.equal(sim.state.player.boosting, false);
  assert.ok(sim.state.player.energy < 20);
  sim.update(dt, { forward: 1, boost: true });
  assert.equal(sim.state.player.boosting, false, 'Releasing Shift does not bypass the 20-energy start requirement.');
  sim.update(dt, { brake: true });
  const upper = sim.state.player.position[1];
  for (let frame = 0; frame < 60; frame++) sim.update(dt, { lift: -1 });
  assert.ok(sim.state.player.position[1] < upper - 13);
  assert.ok(sim.state.player.energy >= 20);
  sim.update(dt, { forward: 1, boost: true });
  assert.equal(sim.state.player.boosting, true);
});

test('energy rewards validate input, pause preserves energy, and returning resets it', () => {
  const sim = new Simulation();
  for (let frame = 0; frame < 120; frame++) sim.update(dt, { forward: 1, boost: true });
  assert.ok(Math.abs(sim.refillEnergy(12) - 76) < 1e-7);
  const previous = sim.state.player.energy;
  for (const invalid of [-1, NaN, Infinity, -Infinity, '10', null]) {
    assert.throws(() => sim.refillEnergy(invalid), RangeError);
    assert.equal(sim.state.player.energy, previous);
  }
  sim.update(0, { forward: 1, boost: true });
  assert.equal(sim.state.player.energy, previous);
  assert.equal(sim.refillEnergy(0), previous);
  assert.equal(sim.refillEnergy(1000), 100);
  exhaustEnergy(sim);
  sim.returnToStart();
  assert.equal(sim.state.player.energy, 100);
  assert.equal(sim.state.player.boosting, false);
  sim.update(dt, { forward: 1, boost: true });
  assert.equal(sim.state.player.boosting, true);
});

test('water and map boundaries limit movement continuously without resetting', () => {
  const sim = new Simulation();
  run(sim, 10, { lift: -1 });
  assert.equal(sim.state.player.position[1], WORLD_BOUNDS.min[1]);
  assert.equal(sim.state.contact, 'water');
  assert.equal(sim.state.player.position[0], MAP.start[0]);
  run(sim, 100, { forward: 1, boost: true });
  assert.equal(sim.state.player.position[2], WORLD_BOUNDS.min[2]);
  assert.equal(sim.state.contact, 'boundary');
  assert.ok(sim.state.elapsed >= 110);
  assert.equal(sim.state.retries, undefined);
});

test('solid contact blocks or slides the character without teleporting', () => {
  const obstacle = { type: 'box', min: [MAP.start[0] - 4, 0, MAP.start[2] - 20], max: [MAP.start[0] + 4, 80, MAP.start[2] - 15] };
  const sim = new Simulation([obstacle]);
  let contacts = 0;
  for (let elapsed = 0; elapsed < 4; elapsed += dt) {
    const previous = [...sim.state.player.position];
    sim.update(dt, { forward: 1 });
    const moved = Math.hypot(...sim.state.player.position.map((value, axis) => value - previous[axis]));
    assert.ok(moved < 0.7);
    if (sim.state.contact) contacts++;
  }
  assert.ok(contacts > 0);
  assert.ok(sim.state.player.position[2] > obstacle.max[2]);
  run(sim, 1.5, { turn: 1 });
  run(sim, 2, { forward: 1 });
  assert.ok(sim.state.player.position[0] > MAP.start[0] + 10);
  assert.ok(sim.state.elapsed > 7);
  assert.equal(sim.state.events.some(event => event.type === 'return'), false);
});

test('descending onto terrain rests above its surface and can ascend again', () => {
  const mountain = { type: 'mountain', x: MAP.start[0], z: MAP.start[2], rx: 12, rz: 12, height: 10, base: 0 };
  const sim = new Simulation([mountain]);
  run(sim, 6, { lift: -1 });
  const restingHeight = sim.state.player.position[1];
  assert.ok(restingHeight > 10 && restingHeight < 11);
  assert.equal(sim.state.contact, 'mountain');
  run(sim, 3);
  assert.equal(sim.state.player.position[1], restingHeight);
  run(sim, 2, { lift: 1 });
  assert.ok(sim.state.player.position[1] > restingHeight + 12);
});

test('actual mountain surface stops descent and horizontal approach continuously', () => {
  const world = createWorld(new THREE.Scene(), { textures: false });
  const terrain = world.colliders.filter(item => item.type === 'heightfield' && item.min[0] < -170 && item.max[0] > -170 && item.min[2] < -240 && item.max[2] > -240).sort((a, b) => b.max[1] - a.max[1])[0];
  assert.ok(terrain, 'The visible central mountains must expose their heightfield.');
  let peak = [0, -Infinity, 0];
  for (let row = 1; row < 30; row++) for (let col = 1; col < 30; col++) {
    const x = terrain.min[0] + (terrain.max[0] - terrain.min[0]) * col / 30;
    const z = terrain.min[2] + (terrain.max[2] - terrain.min[2]) * row / 30;
    const height = terrain.heightAt(x, z);
    if (height > peak[1]) peak = [x, height, z];
  }
  assert.equal(insideCollider([peak[0], peak[1] - 1, peak[2]], terrain, 0.25), true);
  assert.equal(insideCollider([peak[0], peak[1] + 8, peak[2]], terrain, 0.25), false);
  assert.equal(insideCollider([terrain.max[0] + 5, 2, peak[2]], terrain, 0.25), false);

  const sim = new Simulation(world.colliders);
  moveVertically(sim, 220);
  moveHorizontally(sim, peak[0], peak[2]);
  let landed = false;
  for (let elapsed = 0; elapsed < 35; elapsed += dt) {
    const previous = [...sim.state.player.position];
    sim.update(dt, { lift: -1 });
    const p = sim.state.player.position;
    assert.ok(Math.hypot(...p.map((value, axis) => value - previous[axis])) <= FLIGHT.liftSpeed * dt + 0.001);
    assert.ok(p[1] >= visibleSurface(world.colliders, p[0], p[2]));
    if (sim.state.contact === 'heightfield') { landed = true; break; }
  }
  assert.ok(landed);
  const rest = sim.state.player.position;
  assert.ok(rest[1] - visibleSurface(world.colliders, rest[0], rest[2]) < 3);
  assert.ok(Math.hypot(rest[0] - peak[0], rest[2] - peak[2]) < 0.3);

  moveVertically(sim, 220);
  moveHorizontally(sim, peak[0], 70);
  moveVertically(sim, peak[1] * 0.48);
  for (let elapsed = 0; elapsed < 10; elapsed += dt) {
    const angle = Math.atan2(Math.sin(-sim.state.player.yaw), Math.cos(-sim.state.player.yaw));
    if (Math.abs(angle) < 0.001) break;
    sim.update(dt, { turn: Math.max(-1, Math.min(1, angle * 3)), brake: true });
  }
  let touched = false;
  for (let elapsed = 0; elapsed < 25; elapsed += dt) {
    const previous = [...sim.state.player.position];
    sim.update(dt, { forward: 1, boost: true });
    const p = sim.state.player.position;
    assert.ok(Math.hypot(...p.map((value, axis) => value - previous[axis])) <= FLIGHT.boostSpeed * dt + 0.001);
    assert.ok(p[1] >= visibleSurface(world.colliders, p[0], p[2]));
    if (sim.state.contact === 'heightfield') { touched = true; break; }
  }
  assert.ok(touched);
  assert.ok(sim.state.player.position[2] < 0);
  assert.equal(sim.state.events.some(event => event.type === 'return'), false);
});

test('invalid input fails before advancing the simulation', () => {
  const sim = new Simulation();
  assert.throws(() => sim.update(NaN), RangeError);
  assert.throws(() => sim.update(-1), RangeError);
  assert.throws(() => sim.update(dt, { forward: 2 }), RangeError);
  assert.throws(() => sim.update(dt, { lift: Infinity }), RangeError);
  assert.throws(() => sim.update(dt, { boost: 1 }), TypeError);
  assert.throws(() => sim.update(dt, { draw: true }), TypeError);
  assert.throws(() => new Simulation([{ type: 'heightfield', min: [0, 0, 0], max: [1, 1, 1] }]), TypeError);
  assert.equal(sim.state.elapsed, 0);
  assert.deepEqual(sim.state.player.position, MAP.start);
});

test('returning to the start requires the explicit method and keeps the travel record', () => {
  const sim = new Simulation();
  run(sim, 3, { forward: 1, lift: 1 });
  const elapsed = sim.state.elapsed, length = sim.state.distance;
  sim.returnToStart();
  assert.deepEqual(sim.state.player.position, MAP.start);
  assert.equal(sim.state.elapsed, elapsed);
  assert.equal(sim.state.distance, length);
  assert.equal(sim.state.player.speed, 0);
  assert.equal(sim.state.events[0].type, 'return');
});

test('actual landscape can be toured freely in a nonsequential order', async (context) => {
  const world = createWorld(new THREE.Scene(), { textures: false });
  const sim = new Simulation(world.colliders);
  const result = await runTour(sim);
  context.diagnostic(JSON.stringify(result));
  for (const id of ['bay', 'bridge', 'peaks', 'islets', 'falls']) assert.ok(result.visited.includes(id));
  assert.equal(result.observations[0].id, 'bay');
  assert.equal(sim.state.stage, undefined);
  assert.equal(sim.state.player.speed, 0);
});


test('直行时航向不漂移，速度倍率生效', () => {
  const steady = new Simulation([]);
  steady.state.player.position = [-250, 40, 200];
  run(steady, 4, { forward: 1, turn: 0, pitch: 0, lift: 0, boost: false, brake: false });
  assert.ok(Math.abs(steady.state.player.yaw) < 1e-9, '直行不应改变航向');
  assert.ok(Math.abs(steady.state.player.position[0] + 250) < .01, '直行不应侧向漂移');

  const slow = new Simulation([]), fast = new Simulation([]);
  for (const sim of [slow, fast]) { sim.state.player.position = [-250, 60, 200]; sim.state.player.yaw = 0; }
  slow.setSpeedScale(1); fast.setSpeedScale(1.4);
  run(slow, 5, { forward: 1, turn: 0, pitch: 0, lift: 0, boost: false, brake: false });
  run(fast, 5, { forward: 1, turn: 0, pitch: 0, lift: 0, boost: false, brake: false });
  const slowDistance = Math.hypot(slow.state.player.position[0] + 250, slow.state.player.position[2] - 200);
  const fastDistance = Math.hypot(fast.state.player.position[0] + 250, fast.state.player.position[2] - 200);
  assert.ok(fastDistance > slowDistance * 1.25, '1.4 倍速度应明显更快');
  assert.throws(() => slow.setSpeedScale(2), RangeError);
});


test('贴地或贴水下降会自动放慢，停得更稳', () => {
  const near = new Simulation([]);
  near.state.player.position = [-250, 4, 200];
  run(near, 1, { lift: -1 });
  const nearVy = near.state.player.velocity[1];
  const high = new Simulation([]);
  high.state.player.position = [-250, 40, 200];
  run(high, 1, { lift: -1 });
  const highVy = high.state.player.velocity[1];
  assert.ok(nearVy > -6, '贴近水面时应缓降');
  assert.ok(highVy < -10, '高空下降应保持正常速度');
  assert.ok(near.state.player.position[1] >= 1.8, '缓降不能穿到水面以下');
});



test('二段加速需要解锁，解锁后长时间疾飞突破基础极速', () => {
  const sim = new Simulation();
  let lockedMax = 0;
  for (let i = 0; i < 300; i++) { sim.state.player.energy = 100; sim.update(1 / 60, {forward: 1, boost: true}); lockedMax = Math.max(lockedMax, sim.state.player.speed); }
  assert.ok(lockedMax < 100, `未解锁不应超过基础疾飞速度：${lockedMax.toFixed(1)}`);
  sim.setOverdriveUnlocked(true);
  let unlockedMax = 0;
  for (let i = 0; i < 360; i++) { sim.state.player.energy = 100; sim.update(1 / 60, {forward: 1, boost: true}); unlockedMax = Math.max(unlockedMax, sim.state.player.speed); }
  assert.ok(unlockedMax > 130, `解锁后应明显更快：${unlockedMax.toFixed(1)}`);
  assert.ok(sim.overdriveLevel > .9);
  assert.equal(sim.state.overdriveUnlocked, true);
});

