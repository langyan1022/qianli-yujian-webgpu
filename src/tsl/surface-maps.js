import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping,
  SRGBColorSpace, TextureLoader,
} from 'three/webgpu';
import {decodeBlocks} from './surface-blocks.js';
import {
  cameraViewMatrix, clamp, dot, float, mix, normalWorldGeometry, texture, vec3,
} from 'three/tsl';

// Share maps across all terrain tiles and building batches in a realm. The
// loader starts only when a material is used. Offline scene tests have no DOM.
const cache = new Map();
const loader = new TextureLoader();

// The WebP scans remain the fallback. Upload the same resolution including
// linear-light mips directly from blocks on devices with BC support. Avoid
// retaining decoded <img> surfaces and generating mipmaps in a live frame.
const scans = [
  'grass_ground', 'grass_path_3', 'aerial_rocks_02', 'marble_cliff_06',
  'brown_mud_03', 'chinese_cedar_bark', 'cobblestone_floor_03',
  'cobblestone_floor_05', 'hessian_380', 'japanese_stone_wall',
  'thatch_roof_angled', 'wood_planks_dirt', 'worn_mossy_plasterwall',
];

const capitalScans = new Map([
  ['panlou-silk',[2688,2048]],
  ['liyuan-silk',[2688,1344]],
  ['ceremonial-way-nr',[1440,2560]],
]);

function sampling(map, key, data) {
  map.name = 'surface/' + key;
  if (!data) map.colorSpace = SRGBColorSpace;
  const painting=key.endsWith('-silk');
  if(!painting)map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = painting ? 8 : 4;
  return map;
}

export function scanTexture(bytes, key) {
  const data = key.endsWith('-nr');
  const [w,h]=capitalScans.get(key) ?? [1024,1024];
  const map = decodeBlocks(bytes,w,!data,null,h);
  return sampling(map, key, data);
}

export async function prepareSurfaceMaps(renderer, realm = 'scroll') {
  if (!renderer?.backend?.isWebGPUBackend || !renderer.hasFeature?.('texture-compression-bc')) return;
  const names = realm==='island' || realm===true ? scans.slice(0,4) : scans;
  const keys = names.flatMap(id => [id, id + '-nr']);
  if(realm==='capital')keys.push(...capitalScans.keys());
  const pending = keys.filter(key => !cache.has(key));
  // Four readers share the work so these files do not occupy every HTTP
  // connection while characters, UI fonts and the landscape load.
  async function next() {
    while (pending.length) {
      const key = pending.shift();
      try {
        const res = await fetch('./assets/surfaces/bc7/' + key + '.ktx2');
        if (!res.ok) continue;
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!cache.has(key)) cache.set(key, scanTexture(bytes, key));
      } catch {
        // The original source is requested by surfaceMap on first use.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4,pending.length) }, next));
}

// TSL references these textures directly rather than through material.map.
// Preserve their CPU sources and shader bindings across the capital visit.
export function releaseSurfaceMaps(resident) {
  for (const map of cache.values()) if (resident.has(map)) map.dispose();
}

export function surfaceMap(id, data) {
  const key = id + (data ? '-nr' : '');
  if (cache.has(key)) return cache.get(key);
  const neutral = data ? [128, 128, 228, 255] : [118, 112, 91, 255];
  const map = typeof Image === 'undefined'
    ? new DataTexture(new Uint8Array(neutral), 1, 1)
    : loader.load('./assets/surfaces/' + key + '.webp', undefined, undefined, () => {
        // A damaged extraction should keep lighting and navigation usable.
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgb(' + neutral.slice(0, 3).join(',') + ')';
        ctx.fillRect(0, 0, 1, 1);
        map.image = canvas;
        map.needsUpdate = true;
        console.warn('Missing surface map', key);
      });
  sampling(map,key,data);
  map.generateMipmaps = true;
  if (map.isDataTexture) map.needsUpdate = true;
  cache.set(key, map);
  return map;
}

export function scan(id, uv) {
  const albedo = texture(surfaceMap(id, false), uv).rgb;
  const nr = texture(surfaceMap(id, true), uv);
  // B is perceptual roughness. Treat tangent XY as a shallow surface
  // gradient so a neutral mip never changes the underlying vertex normal.
  const xy = nr.xy.mul(255 / 127).sub(128 / 127);
  return { albedo, xy, roughness: nr.z };
}

// Projection axes are in world space. Project the combined gradients back
// onto the plane of the *actual* face, then light them in camera space.
export function surfaceNormal(delta, n = normalWorldGeometry) {
  const tangent = delta.sub(n.mul(dot(n, delta)));
  return n.add(tangent).transformNormalByViewMatrix(cameraViewMatrix);
}

export function horizontalGradient(xy) {
  return vec3(xy.x, 0, xy.y.negate());
}

export function surfaceRoughness(value, wetness = float(0)) {
  return mix(clamp(value, .54, 1), .32, wetness);
}
