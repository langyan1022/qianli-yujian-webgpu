// The launch camera and landing camera exchange places only while the
// sky completely occludes both worlds, including at a low frame rate.
export const RITUAL_HANDOFF = .505;
export const FLIGHT_SECONDS = 3.65;

export function smoothRamp(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function ritualCloudOpacity(u) {
  return smoothRamp(.347, .487, u) * (1 - smoothRamp(.546, .711, u));
}

// At a low frame rate a live realm can take more than five seconds to
// reach its cloud. Recover after silence, not in the middle of a launch.
export function watchRealmFlight(recover, clock = globalThis) {
  const grace = 5000;
  let pending;
  function cancel() {
    if (pending) clock.clearTimeout(pending.timer);
    pending = null;
  }
  function start(target) {
    cancel();
    const trip = pending = { progress:0, last:clock.performance.now() };
    function check() {
      if (pending !== trip) return;
      const remaining = grace - (clock.performance.now()-trip.last);
      if (remaining>0) {
        trip.timer = clock.setTimeout(check, Math.ceil(remaining));
      } else {
        pending = null;
        recover(target);
      }
    }
    trip.timer = clock.setTimeout(check,grace);
  }
  function advance(progress) {
    if (!pending || !(progress>pending.progress && progress<=1)) return;
    pending.progress = progress;
    pending.last = clock.performance.now();
  }
  return {start,advance,cancel};
}
