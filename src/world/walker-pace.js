// Distance is measured at the final, rendered position, after passing,
// detours and short stops. Both LODs read the same phase for an actor.
function advance(clock, now, x, z, cycle) {
  const dt = now - clock.lastAt;
  const distance = Math.hypot(x - clock.lastX, z - clock.lastZ);
  clock.lastX = x;
  clock.lastZ = z;
  clock.lastAt = now;
  if (dt === 0 && distance === 0) return;
  // Ignore teleports, first samples and gaps while outside the active area.
  if (!(dt > 0 && dt < .462 && distance < dt * 4.9 + .008)) {
    clock.metresPerSecond = clock.effort = 0;
    return;
  }
  const rate = distance / dt;
  const moving = rate > .025;
  if (moving) clock.gait = (clock.gait + distance / cycle) % 1;
  clock.metresPerSecond = moving ? rate : 0;
  clock.effort += ((moving ? 1 : 0) - clock.effort) * (1 - Math.exp(-dt * 12));
  if (clock.effort < .001) clock.effort = 0;
}

export function paceWalker(rec, now, stride) {
  if (!Number.isFinite(rec.gait)) rec.gait = rec.phase / (Math.PI * 2);
  // Count steps relative to the deck, independent of the vessel's motion.
  const deck = rec.onDeck ? rec.placeholder : null;
  const cycle = (stride || 1.24) * rec.dna.heightScale;
  if (deck) advance(rec, now, deck.position.x, deck.position.z, cycle * deck.scale.y);
  else advance(rec, now, rec.wx, rec.wz, cycle * rec.sc);
}

export function sampleFootsteps(actor, now, x, z, cycle) {
  // Keep chore effort and route timers separate from the walk blend.
  const clock = actor.footsteps ??= { gait: (actor.phase ?? 0) / (Math.PI * 2) % 1 };
  advance(clock, now, x, z, cycle);
  return clock;
}
