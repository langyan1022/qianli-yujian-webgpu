// Offline-only packing. Supply a directory containing the 1k Poly Haven JPGs
// named <id>-Diffuse.jpg, <id>-nor_gl.jpg and <id>-arm.jpg. See SOURCE.md.
// sharp is a build tool only and is not a dependency of the Vite game.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';

const sharp = createRequire(import.meta.url)('sharp');
const [input, ...names] = process.argv.slice(2);
if (!input || !names.length) throw new Error('Usage: node tools/surface-maps.mjs directory id [...]');
const out = 'public/assets/surfaces';
await mkdir(out, { recursive: true });
for (const id of names) {
  if (!/^[a-z0-9_]+$/.test(id)) throw new Error('Expected a texture ID');
  const raw = channel => sharp(join(input, id + '-' + channel + '.jpg'))
    .removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [albedo, normal, arm] = await Promise.all(['Diffuse', 'nor_gl', 'arm'].map(raw));
  const { width, height } = albedo.info;
  if ([albedo, normal, arm].some(({ info }) => info.width !== width || info.height !== height || info.channels !== 3)) {
    throw new Error('Channel dimensions disagree for ' + id);
  }
  const a = albedo.data, n = normal.data, mask = arm.data;
  // Some scans have a small DC offset. Neutral mip levels keep distant
  // surfaces from tilting as they come into the sunlight.
  const offset = [0, 0];
  for (let i = 0; i < a.length; i += 3) {
    offset[0] += n[i];
    offset[1] += n[i + 1];
  }
  const bias = offset.map(s => 128 - Math.round(s / (width * height)));
  for (let i = 0; i < a.length; i += 3) {
    // Bake only micro-cavity occlusion. Coarser shadows come from the game.
    const cavity = Math.sqrt(.24 + .76 * mask[i] / 255);
    for (let k = 0; k < 3; k++) a[i + k] = Math.round(a[i + k] * cavity);
    for (let k = 0; k < 2; k++) n[i + k] = Math.max(0, Math.min(255, n[i + k] + bias[k]));
    n[i + 2] = mask[i + 1];
  }
  const write = (buf, suffix, quality) => sharp(buf, { raw: { width, height, channels: 3 } })
    .webp({ quality, smartSubsample: true, effort: 5 }).toFile(join(out, id + suffix + '.webp'));
  const files = await Promise.all([write(a, '', 86), write(n, '-nr', 94)]);
  console.log(id, width, height, files.map(f => f.size).join(' + '));
}
