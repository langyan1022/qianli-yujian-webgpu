import { MathUtils } from 'three/webgpu';
import { createTeleportFormations, TELEPORT_FORMATION_SPECS } from './teleport-formations.js';
import { RITUAL_HANDOFF as HANDOFF } from './portal/flight-time.js';
import { ritualPlace } from './ritual-inscription.js';

export function createRealmPortal({ realmId, scene, position, onEnter, onComplete, onInscription, nearOnly = false }) {
  const origin=TELEPORT_FORMATION_SPECS.find(spec=>spec.id===realmId);
  if(!origin)throw new RangeError('Unknown return gate: '+realmId);
  const [x, y, z] = position;
  const fx = createTeleportFormations({
    scene,
    specs: [{ ...origin, x, z, minY: y, altitudeOffset: y, lookAt: [x, y, z - 110] }],
    onEnterFormation: onEnter,
    nearOnly,
  });
  const gate = fx.nodes[0];
  let target = null;
  let place = '';
  let handedOff = false;
  let inside = false;

  function start(targetId) {
    if (target) return false;
    target = TELEPORT_FORMATION_SPECS.find(spec => spec.id === targetId);
    if (!target) return false;
    place = ritualPlace(target, realmId);
    // The user may have summoned the gate from another spot. Face the portal
    // immediately so the first frame shows the whole wheel, even after a long jump.
    fx.update(0, gate.position, { playing: false });
    fx.triggerRitual(gate.position, gate, gate, 5.1);
    return true;
  }

  function update(dt, player, camera, playing = true) {
    if (handedOff) return;
    fx.update(dt, player.position, { playing: playing && !target });
    inside = Boolean(fx.getCurrentFormation(player.position));
    if (!target) return;
    const u = fx.ritualState?.progress ?? 1;
    onInscription?.(place, Math.min(1, u / HANDOFF), u < .34 ? 'gather' : 'rainbow');
    const gather = MathUtils.smoothstep(u, 0, 0.34);
    // Keep the rider level with the head of the ascending guardian.
    const lift = MathUtils.smoothstep(u, 0.32, HANDOFF);
    player.position[0] = x;
    player.position[1] = y + 1.55 + gather * 2.85 + lift * 23;
    player.position[2] = z - lift * 4.5;
    player.bank = player.yaw = 0;
    player.pitch = 0.06 + lift * 0.52;
    player.boosting = true;
    player.speed = 4 + gather * 8 + lift * 38;
    player.velocity = [0, lift * 42, -player.speed];

    const orbit = Math.sin(gather * Math.PI) * 0.23;
    const distance = (16.8 + 2.6 * gather + 2 * lift) / Math.min(1, camera.aspect);
    camera.position.set(x - Math.sin(orbit) * distance,
      player.position[1] + 2.8 - gather * 1.45 - 3 * lift,
      player.position[2] + Math.cos(orbit) * distance);
    camera.lookAt(x, player.position[1] + 2.5 - 1.85 * gather, player.position[2]);
    camera.fov = 62 + 3 * gather + 16 * lift;
    camera.updateProjectionMatrix();
    if (u >= HANDOFF) {
      handedOff = true;
      onComplete(target.id);
    }
  }

  return {
    root: fx.root, start, update,
    get active() { return Boolean(target); },
    get inside() { return inside; },
    get ritualState() { return fx.ritualState; },
  };
}
