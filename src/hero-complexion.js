import { Uint8BufferAttribute } from 'three/webgpu';
import { attribute, texture, vec4, materialRoughness, materialMetalness } from 'three/tsl';
import { SongStandardNodeMaterial } from './tsl/material-base.js';

let loading;
// Every eight-byte record contains an index and four sample bytes.
// The last byte selects the channel, 255 for colour or 0 for the finish.
// A vertex can be on both seams. Keep the two coverage masks independent.
export function seamSamples(bytes, count) {
  const input = new DataView(bytes);
  if (bytes.byteLength < 16 || bytes.byteLength % 8 || count !== input.getUint32(4, true)) return null;
  const version = input.getUint32(0);
  if (version !== 0x514c5331 && version !== 0x514c5332) return null;
  const color = new Uint8Array(count * 4);
  const finish = version === 0x514c5332 ? new Uint8Array(count * 4) : null;
  for (let p = 8; p < bytes.byteLength; p += 8) {
    const id = input.getUint32(p, true);
    if (id >= count) return null;
    const kind = input.getUint8(p + 7);
    if (kind === 255) color.set(new Uint8Array(bytes, p + 4, 4), id * 4);
    else if (kind === 0 && finish && !input.getUint8(p + 6)) {
      finish[id * 4] = input.getUint8(p + 4);
      finish[id * 4 + 1] = input.getUint8(p + 5);
      finish[id * 4 + 3] = 255;
    } else return null;
  }
  return {color: new Uint8BufferAttribute(color, 4, true),
    finish: finish && new Uint8BufferAttribute(finish, 4, true)};
}

// A sparse set of averaged linear swatches at duplicated UV vertices. Premultiplied
// interpolation fades to the untouched texture one edge loop from each split.
export async function bindSkinSwatches(mesh) {
  const geo = mesh?.geometry, source = mesh?.material;
  if (!source?.map || geo?.attributes.position.count !== 292291 || typeof window === 'undefined') return;
  loading ??= fetch('./assets/hero-skin-joins.bin')
    .then(res => res.ok ? res.arrayBuffer() : null).catch(() => null);
  const bytes = await loading;
  const buffer = bytes && seamSamples(bytes, geo.attributes.position.count);
  if (!buffer) return;
  geo.setAttribute('seamColor', buffer.color);
  if (buffer.finish) geo.setAttribute('seamFinish', buffer.finish);
  return buffer;
}

export async function stitchSkin(mesh) {
  if (!await bindSkinSwatches(mesh)) return;
  const source = mesh.material;
  const mat = source.isNodeMaterial ? source : new SongStandardNodeMaterial({
    map: source.map, normalMap: source.normalMap, normalScale: source.normalScale,
    roughnessMap: source.roughnessMap, roughness: source.roughness,
    metalnessMap: source.metalnessMap, metalness: source.metalness,
    aoMap: source.aoMap, aoMapIntensity: source.aoMapIntensity, side: source.side,
  });
  const join = attribute('seamColor', 'vec4');
  const base = texture(mat.map);
  const rgb = base.rgb.mul(join.a.oneMinus()).add(join.rgb);
  mat.colorNode = vec4(rgb, base.a);
  if (mat.emissiveMap === mat.map) mat.emissiveNode = rgb.mul(mat.emissiveIntensity);
  if (mesh.geometry.attributes.seamFinish) {
    const seam = attribute('seamFinish', 'vec4');
    if (mat.roughnessMap) mat.roughnessNode = materialRoughness.mul(seam.a.oneMinus()).add(seam.r.mul(mat.roughness));
    if (mat.metalnessMap) mat.metalnessNode = materialMetalness.mul(seam.a.oneMinus()).add(seam.g.mul(mat.metalness));
  }
  mat.needsUpdate = true;
  mesh.material = mat;
}
