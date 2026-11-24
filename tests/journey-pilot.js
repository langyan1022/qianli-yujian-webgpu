import { LANDMARKS } from '../src/config.js';

const dt = 1 / 60;
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

function riseTo(sim, height, budget = 40) {
  for (let elapsed = 0; elapsed < budget; elapsed += dt) {
    const delta = height - sim.state.player.position[1];
    if (Math.abs(delta) < 0.35) { sim.update(dt, { brake: true }); return; }
    sim.update(dt, { lift: clamp(delta / 4, -1, 1) });
  }
  throw new Error(`Unable to reach viewing height ${height}: ${JSON.stringify(sim.state.player.position)}`);
}

function flyAcross(sim, target, budget = 120) {
  for (let elapsed = 0; elapsed < budget; elapsed += dt) {
    const p = sim.state.player;
    const flat = Math.hypot(target[0] - p.position[0], target[2] - p.position[2]);
    if (flat < 3) { sim.update(dt, { brake: true }); return; }
    const yaw = Math.atan2(target[0] - p.position[0], p.position[2] - target[2]);
    const angle = Math.atan2(Math.sin(yaw - p.yaw), Math.cos(yaw - p.yaw));
    sim.update(dt, {
      turn: clamp(angle * 3, -1, 1),
      forward: Math.abs(angle) < 0.3 ? clamp(flat / 25, 0.12, 1) : 0,
      boost: flat > 70,
    });
  }
  throw new Error(`Unable to reach landscape: ${JSON.stringify({ target, player: sim.state.player.position })}`);
}

export async function runTour(sim, onLandmark = () => {}, ids = ['bay', 'bridge', 'peaks', 'islets', 'falls']) {
  const observations = [];
  for (const id of ids) {
    const landmark = LANDMARKS.find(item => item.id === id);
    if (!landmark) throw new Error(`Unknown landmark: ${id}`);
    riseTo(sim, 210);
    flyAcross(sim, landmark.position);
    riseTo(sim, landmark.position[1] + Math.min(30, landmark.radius * 0.35));
    sim.update(dt, { brake: true });
    if (!sim.state.visited.includes(id)) throw new Error(`Landmark was not visited: ${id}`);
    const observation = { id, name: landmark.name, position: [...sim.state.player.position], elapsed: sim.state.elapsed, distance: sim.state.distance };
    observations.push(observation);
    await onLandmark(landmark.name, sim.snapshot());
  }
  return { elapsed: sim.state.elapsed, distance: sim.state.distance, visited: [...sim.state.visited], observations };
}

