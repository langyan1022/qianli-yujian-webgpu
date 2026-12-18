export const villaX = 10420, villaZ = 146;
export const pond = { z: 15.8, halfWidth: 7.5, halfDepth: 2.75, depth: .75, bevel: .25, freeboard: .14 };
export const bridge = { halfRun: 3.4, halfWidth: 1.14, rise: .58, intervals: 32 };

export function inPond(x, z) {
  return Math.abs(x - villaX) <= pond.halfWidth && Math.abs(z - villaZ - pond.z) <= pond.halfDepth;
}
