// Coordinates in metres. Stalls face the lane, so their local +Z points toward z=612.
export const MARKET_Z = 612;
export const MARKET_GOODS = Object.freeze(['tea', 'food', 'cloth', 'fruit']);
export const EAST_MARKET_STALLS = Object.freeze(
  [109, 123, 137, 145, 165, 187, 201, 215, 283, 297, 311, 325, 346, 360].map((x, index) => {
    const side = index % 2 ? 1 : -1;
    return Object.freeze({ x, z: MARKET_Z + side * 5.75, index, side, kind: MARKET_GOODS[index % 4] });
  })
);

// Keep the fixed awnings and their camera bounds in the same local frame.
export function marketCanopy(index, kind) {
  return {
    high: 2.98 + (index % 3) * .12,
    low: 2.62 + ((index + 1) % 3) * .065,
    half: 1.86, width: 4.24, rear: -1.06, front: 1.16,
    drop: kind === 'cloth' ? .315 : .23,
  };
}

export function marketPorch(b, i, dna, groundY) {
  const side = Math.sign(b.z - MARKET_Z);
  return {
    x: b.x, z: MARKET_Z + side * 7.24, side,
    rear: 4.03 * b.scaleXZ * dna.scaleZMul - 5.76,
    half: 3.02 + (i % 4) * .26,
    h: b.y - groundY + 3.47 * b.scaleY * dna.scaleYMul - .29,
  };
}

// Always interact from the street side, outside the counter. Never across a shop wall.
export function nearbyStall([x, y, z], groundY, range = 3.6) {
  if (Math.abs(z - MARKET_Z) > 5.1 || Math.abs(y - groundY) > 1.1) return null;
  return EAST_MARKET_STALLS.find(s => (s.x - x) ** 2 + (s.z - z) ** 2 <= range * range) || null;
}

export function eastMarketProximity(x,z) {
  const dx = Math.max(76 - x, x - 426, 0);
  return Math.max(0, 1 - Math.hypot(dx, z - MARKET_Z) / 45);
}

// A few residential alley segments run along the shopping street. Leave
// through traffic alone, including people just crossing it from another ward.
export function eastMarketAlley(x, z) {
  if (x < 76 || x > 426 || Math.abs(z - MARKET_Z) > 7.3) return null;
  return x > 378 ? 'stage' : Math.abs(x - 248) < 18 ? 'well' : 'shops';
}

function faceAttraction(p) {
  let x = 398, z = 593.5; // Opera stage, facing the tea tables.
  if (p.eastMarket === 'well') {
    x = 248;
    z = 620.8;
  } else if (p.eastMarket === 'shops') {
    let nearest = Infinity;
    for (const stall of EAST_MARKET_STALLS) {
      const d2 = (p.x - stall.x) ** 2 + (p.z - stall.z) ** 2;
      if (d2 < nearest) {
        nearest = d2;
        x = stall.x;
        z = stall.z;
      }
    }
  }
  p.yaw = Math.atan2(x - p.x, z - p.z) + .15 * Math.sin(p.phase);
}

// Only street-local pedestrians and spectators follow shop hours.
// Keep references to the people, not the render batches (which split as GLBs load).
export function createEastMarketSchedule(groups, staticIndex) {
  const visits = [];
  for (const { role, list } of groups) for (const p of list) {
    if (!p.eastMarket || p.isGraph) continue;
    const walking = p.mode === 'walk', child = role === 'child';
    if (!walking) faceAttraction(p);
    const seed = p.phase / (2 * Math.PI);
    if (walking && !child && seed < .078) continue; // Occasional late passers-by.
    const arrive = child ? 6.65 + 1.55 * seed : (walking ? 5 : 5.85) + 2.35 * seed;
    const leave = child ? 17.8 + 2.25 * seed : (walking ? 19.4 : 18.65) + 4.35 * seed;
    visits.push({ p, arrive, leave });
  }
  const affected = [];
  for (const cell of staticIndex.grid.values()) {
    if (cell.some(p => p.eastMarket)) affected.push({ cell, all: cell.slice() });
  }
  let lastMinute = -1;
  return hour => {
    const minute = Math.floor(hour * 60);
    if (minute === lastMinute) return false;
    lastMinute = minute;
    let dirty = false;
    for (const { p, arrive, leave } of visits) {
      const absent = hour < arrive || hour >= leave;
      if (absent !== !!p.offStreet) {
        p.offStreet = absent;
        dirty = true;
      }
    }
    if (dirty) for (const { cell, all } of affected) {
      cell.length = 0;
      for (const p of all) if (!p.offStreet) cell.push(p);
    }
    return dirty;
  };
}
