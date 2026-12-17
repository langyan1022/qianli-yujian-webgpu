import { BufferAttribute } from 'three/webgpu';

export const HD_HERO = './assets/hero-lixiaoyao-hd.glb';
export const LEGACY_HERO = './assets/hero-lixiaoyao.glb';

export function heroTextures(quality) {
  if (quality === 'low') return { mapMax: 2048, normMax: 1024, ormMax: 512 };
  return { mapMax: 4096, normMax: 2048, ormMax: 1024 };
}

// One skinned surface, one set of materials. The comparison page and asset
// viewers use the original primitive. Only in-game cameras select another range.
export async function bindHeroDetail(gltf, mesh, quality) {
  const levels = gltf.parser?.json?.extras?.heroLevels;
  if (!mesh || !levels || levels.length !== 2) return;
  const geo = mesh.geometry;
  const ranges = [geo.index, ...await Promise.all(levels.map(id => gltf.parser.getDependency('accessor', id)))];
  const merged = new Uint32Array(ranges.reduce((sum, r) => sum + r.count, 0));
  const offsets = [];
  let start = 0, current = 0;
  for (const range of ranges) {
    merged.set(range.array, start);
    offsets.push(start);
    start += range.count;
  }
  geo.setIndex(new BufferAttribute(merged, 1));
  geo.setDrawRange(0, ranges[0].count);
  // No secondary skeleton, attribute buffers or duplicate animation updates.
  // Restore the camera's exact range after each shadow pass, including mirrors.
  mesh.onBeforeShadow = () => geo.setDrawRange(offsets[2], ranges[2].count);
  mesh.onAfterShadow = () => geo.setDrawRange(offsets[current], ranges[current].count);
  return (camera, player) => {
    if (!camera?.position) return;
    const d = camera.position.distanceTo(player.position) / (camera.zoom || 1);
    player.userData.hero?.motion?.eyes?.setDetail(d < 5.75);
    const portrait = quality === 'low' ? 1.7 : 3.25;
    const far = quality === 'low' ? 6 : 10;
    // Hysteresis avoids switching on every stride around a threshold.
    const next = d < portrait + (current === 0 ? .35 : 0) ? 0
      : d > far - (current === 2 ? 1 : 0) ? 2 : 1;
    if (current === next) return;
    current = next;
    geo.setDrawRange(offsets[next], ranges[next].count);
  };
}
