// Only replace render indices. The source height grids, coast geometry and
// colliders stay at survey resolution, including under the water mirror.
export function selectTerrainLevel(part, x, z, zoom=1) {
  const dx = Math.max(part.minX - x, x - part.maxX, 0);
  const dz = Math.max(part.minZ - z, z - part.maxZ, 0);
  const d2 = (dx*dx + dz*dz)/(zoom*zoom);
  const near = part.level === 0 ? 345 : 285;
  const far = part.level === 2 ? 905 : 1020;
  return d2 < near*near ? 0 : d2 < far*far ? 1 : 2;
}

export function applyTerrainLevels(geometry, parts, x, z, zoom=1) {
  let changed = false;
  for (const part of parts) {
    const level = selectTerrainLevel(part, x, z, zoom);
    if (part.level !== level) changed = true;
    part.level = level;
  }
  if (!changed) return false;
  const { index } = geometry;
  let count = 0;
  for (const part of parts) {
    const src = part.levels[part.level];
    index.array.set(src, count);
    count += src.length;
  }
  index.clearUpdateRanges();
  index.addUpdateRange(0, count);
  index.needsUpdate = true;
  geometry.setDrawRange(0, count);
  return true;
}

export function createTerrainLOD(meshes,{protectedHalf=0}={}) {
  const tiles = meshes.filter(m => m?.geometry?.index?.count >= 3000);
  const stats = { total: tiles.length, ready: 0, failed: false, full: 0, live: 0 };
  const records = [];
  let x = Infinity, z = Infinity, zoom=1, worker, sent = 0, previous;

  function apply(record) {
    const { geometry, parts } = record;
    if (!applyTerrainLevels(geometry, parts, x, z, zoom)) return;
    const next = geometry.drawRange.count / 3;
    stats.live += next - record.triangles;
    record.triangles = next;
  }

  function update(px, pz, lens=1) {
    if ((px - x)**2 + (pz - z)**2 < 32**2 && Math.abs(lens-zoom)<.03) return;
    zoom=lens;
    x = px;
    z = pz;
    for (const record of records) apply(record);
  }

  function stop() {
    worker?.terminate();
    worker = null;
    previous = null;
  }

  function fallback() {
    stop();
    stats.failed = true;
    // Completed tiles are still safe to use. Other tiles keep their original indices.
  }

  function next() {
    if (sent >= tiles.length) return stop();
    const id = sent++;
    const g = tiles[id].geometry;
    // One tile in flight bounds peak memory and avoids detaching live GPU data.
    const src=g.attributes.position.array,indices=g.index.array.slice();
    const positions=previous===src?null:src.slice();
    previous=src;
    const transfer=[indices.buffer];
    if(positions)transfer.push(positions.buffer);
    worker.postMessage({id,positions,indices,protectedHalf},transfer);
  }

  if (tiles.length && typeof Worker !== 'undefined') {
    try {
      worker = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' });
      worker.onerror = event => { event.preventDefault(); fallback(); };
      worker.onmessage = ({ data }) => {
        if(!worker)return;
        if (data.error) return fallback();
        const geometry = tiles[data.id].geometry;
        const triangles = geometry.index.count / 3;
        const record = { geometry, parts: data.parts, triangles };
        records.push(record);
        stats.ready++;
        stats.full += triangles;
        stats.live += triangles;
        if (Number.isFinite(x)) apply(record);
        next();
      };
      next();
    } catch {
      fallback();
    }
  }
  return { stats, update, dispose: stop };
}
