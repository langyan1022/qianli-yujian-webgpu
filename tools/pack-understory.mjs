// Share one deliberately padded sRGB + coverage atlas across all small props.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
const sharp = createRequire(import.meta.url)('sharp');
const [dir] = process.argv.slice(2);
if (!dir) throw Error('Usage: node tools/pack-understory.mjs SOURCE_DIR');
const out = 'public/assets/woodlands';
await mkdir(out, { recursive: true });
const images = [];
for (const [name, tile, channel, size = 1, cutout = false] of [
  ['rock_moss_set_01', 0, 'Diffuse', 2],
  ['island_tree_01', 2, 'Diffuse'],
  ['fir_tree_01', 3, 'trunk_c_diff'],
  ['pine_sapling_medium', 6, 'bark_diff'],
  ['tree_small_02', 7, 'Diffuse'],
  ['shrub_02', 8, 'Diffuse', 1, true],
  ['grass_medium_01', 9, 'Diffuse', 1, true],
  ['grass_medium_02', 10, 'Diffuse', 1, true],
  ['fern_02', 11, 'Diffuse', 1, true],
]) {
  const edge = size * 512 - 12;
  const source = c => sharp(join(dir, name, c + '.png')).resize(edge, edge, { fit: 'fill' });
  const rgb = await source(channel).removeAlpha().toColourspace('srgb').raw().toBuffer();
  if (rgb.length !== edge * edge * 3) throw Error('Missing RGB ' + name);
  const tex = sharp(rgb, { raw: { width: edge, height: edge, channels: 3 } });
  if (cutout) {
    const mask = await source('Alpha').removeAlpha().greyscale().raw().toBuffer();
    if (mask.length !== edge * edge) throw Error('Missing alpha ' + name);
    tex.joinChannel(mask, { raw: { width: edge, height: edge, channels: 1 } });
  }
  images.push({ input: await tex.extend({ top: 6, left: 6, bottom: 6, right: 6, extendWith: 'copy' })
    .png().toBuffer(), left: tile % 4 * 512, top: Math.floor(tile / 4) * 512 });
}
const result = await sharp({ create: { width: 2048, height: 2048, channels: 4, background: '#0000' } })
  .composite(images).webp({ quality: 91, alphaQuality: 94 }).toFile(out + '/understory.webp');
console.log('understory.webp', result.size);
