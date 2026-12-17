// Offline only. Bake the branch sheet with tools/bake-orchard.py first.
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
const sharp = createRequire(import.meta.url)('sharp');
const [, , bake, atlas = 'sprays'] = process.argv;
if (!['sprays', 'riverbank', 'branchlets', 'tillers'].includes(atlas)) throw Error('Unknown plant atlas');
if (!bake) throw Error('Usage: node tools/pack-orchard.mjs path/to/sprays.png');
const width = 2048, height = 1024;
const pixels = await sharp(bake).resize(width, height).ensureAlpha().raw().toBuffer();
const coverage = new Uint32Array(8);
for (let y = 0, i = 3; y < height; y++) {
  for (let x = 0; x < width; x++, i += 4) {
    pixels[i] = Math.round(255 * (pixels[i] / 255) ** .62);
    if (pixels[i] > 95) coverage[Math.floor(y / 512) * 4 + Math.floor(x / 512)]++;
  }
}
if (coverage.some(n => n < 10000 || n > 165000)) throw Error('Bad branch coverage ' + coverage);
const dir = 'public/assets/woodlands';
await mkdir(dir, { recursive: true });
const stat = await sharp(pixels, { raw: { width, height, channels: 4 } })
  .webp({ quality: 93, alphaQuality: 98, effort: 5 }).toFile(dir + '/' + atlas + '.webp');
console.log('Twig coverage', Array.from(coverage), 'bytes', stat.size);
