"""Build BC7 mips for 1K scans, character maps, foliage and carriages.

uv run --python 3.12 --with pillow --with numpy --with ispc-texcomp --with texture2ddecoder python tools/bake-surface-maps.py
"""
import argparse
import hashlib
import io
import json
import struct
from pathlib import Path
import subprocess
import tempfile

import ispc_texcomp as bc
import numpy as np
from PIL import Image
import texture2ddecoder as decoder


TOOLS = Path(__file__).resolve().parent
SOURCE = TOOLS.parent / 'public/assets/surfaces'
SIZE = 1024


def transfer(a, encode):
    if encode:
        return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def export(source, dest, profile):
    colour = not source.stem.endswith('-nr')
    # WebGPU does not flip blocks when uploading a CompressedTexture.
    # Bake the same vertical orientation as a TextureLoader with flipY on.
    with Image.open(source) as im:
        if im.size != (SIZE, SIZE) or im.mode != 'RGB':
            raise ValueError(f'Unexpected surface {source.name} {im.size} {im.mode}')
        pixels = np.asarray(im, dtype=np.float32)[::-1] / 255
    encode(pixels, dest / (source.stem + '.ktx2'), colour, profile)


def encode(pixels, output, colour, profile, digest='', opacity=None):
    height, side, _ = pixels.shape
    if min(side, height) < 4 or side % 4 or height % 4:
        raise ValueError(f'Unexpected extent {side} x {height}')
    if colour:
        pixels = transfer(pixels, False)
    w, h = side, height
    settings = bc.BC7EncSettings.from_profile(('alpha_' if opacity is not None else '') + profile)
    with tempfile.TemporaryDirectory() as directory:
        for level in range(max(side, height).bit_length()):
            # Work in linear light. The other RGB triple is tangent X/Y
            # and perceptual roughness; never apply a colour transform.
            rgb = transfer(pixels, True) if colour else pixels
            rgba = np.full((h, w, 4), 255, dtype=np.uint8)
            rgba[:, :, :3] = np.rint(rgb * 255).clip(0, 255)
            if opacity is not None:
                rgba[:, :, 3] = np.rint(opacity * 255).clip(0, 255)
            # The logical mip is not necessarily divisible by four. Repeat
            # the last texel only in the unused part of its final BC block.
            padded = np.pad(rgba, ((0, -h % 4), (0, -w % 4), (0, 0)), mode='edge')
            ph, pw = padded.shape[:2]
            data = bc.compress_blocks_bc7(bc.RGBASurface(padded.tobytes(), pw, ph), settings)
            if len(data) != pw * ph:
                raise RuntimeError(f'Invalid block count for {output.name} level {level}')
            if level == 0:
                bgra = np.frombuffer(decoder.decode_bc7(data, w, h), dtype=np.uint8).reshape(h, w, 4)
                decoded = bgra[:, :, 2::-1]
                if opacity is not None:
                    a = bgra[:, :, 3].astype(np.float32) / 255
                    delta = max(np.mean((a > cut) != (opacity > cut)) for cut in (.175,.26,.31))
                    print(f'{output.stem}: mask disagreement {100*delta:.3f}%')
                    if delta > .012:
                        raise ValueError(f'Silhouette drift: {output.name}')
                error = np.abs(decoded.astype(np.float32) - rgba[:, :, :3])
                mae = error.mean()
                psnr = 10 * np.log10(255**2 / np.mean(error**2))
                print(f'{output.stem}: MAE {mae:.2f} PSNR {psnr:.2f} dB')
                if mae > 5:
                    raise ValueError(f'Colour drift: {output.name}')
            (Path(directory) / f'{level}.bin').write_bytes(data)
            if max(w, h) > 1:
                # Keep the original linear box filter for power-of-two maps.
                # At odd sizes sample the full image, including its last row.
                rows, cols = min(2, h), min(2, w)
                odd = h % rows or w % cols
                h, w = h // rows, w // cols
                if odd:
                    def reduce(channel):
                        return np.asarray(Image.fromarray(channel).resize((w, h), Image.Resampling.BOX))
                    pixels = np.stack([reduce(channel) for channel in pixels.transpose(2, 0, 1)], axis=2)
                    if opacity is not None:
                        opacity = reduce(opacity)
                else:
                    pixels = pixels.reshape(h, rows, w, cols, 3).mean(axis=(1, 3))
                    if opacity is not None:
                        opacity = opacity.reshape(h, rows, w, cols).mean(axis=(1, 3))
        subprocess.run(['node', str(TOOLS / 'lizhu-immortal/ktx.mjs'), directory,
                        str(output), 'pigment' if colour else 'surface', str(side), digest, str(height)],
                       text=True, encoding='utf-8', check=True)


def model(source, dest, name, profile):
    data = source.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    doc = json.loads(data[20:20+length])
    for i, image in enumerate(doc['images']):
        view = doc['bufferViews'][image['bufferView']]
        start = 28 + length + view.get('byteOffset', 0)
        raw = data[start:start+view['byteLength']]
        material = doc['materials'][0]['pbrMetallicRoughness']
        texture = doc['textures'][material['baseColorTexture']['index']]
        image_ref = texture.get('extensions', {}).get('EXT_texture_webp', texture)
        colour = image_ref['source'] == i
        with Image.open(io.BytesIO(raw)) as im:
            if im.width != im.height or im.mode != 'RGB':
                raise ValueError(f'Unexpected model texture {im.size} {im.mode}')
            # GLTFLoader uses flipY=false. Preserve the full-resolution
            # normal map and the metallic/roughness channels as linear data.
            pixels = np.asarray(im, dtype=np.float32) / 255
        encode(pixels, dest / f'{name}-{i}.ktx2', colour, profile, hashlib.sha256(raw).hexdigest())


def outdoor(dest, profile, only):
    # Branchlets serve both authored GLB UVs and procedural pine sprays.
    # The two readers use opposite V conventions.
    for key in ('canopies','understory','tillers','riverbank','sprays','branchlets',
                'pine-sprays','coach-grain','coach-normal','coach-arm'):
        if only and only != key:
            continue
        car = key.startswith('coach-')
        stem = 'branchlets' if key == 'pine-sprays' else key
        path = SOURCE.parent / ('carriages' if car else 'woodlands') / (stem+'.webp')
        raw = path.read_bytes()
        with Image.open(io.BytesIO(raw)) as im:
            pixels = np.asarray(im.convert('RGB' if car else 'RGBA'), dtype=np.float32) / 255
        if not car and key not in ('understory','branchlets'):
            pixels = pixels[::-1]
        alpha = None if car else pixels[:, :, 3]
        encode(pixels[:, :, :3], dest / (key+'.ktx2'), not car or key == 'coach-grain',
               profile, hashlib.sha256(raw).hexdigest(), alpha)


def capital(dest, profile, only):
    for key in ('panlou-silk', 'liyuan-silk', 'ceremonial-way-nr'):
        if only and key != only:
            continue
        raw = (SOURCE / (key + '.webp')).read_bytes()
        with Image.open(io.BytesIO(raw)) as im:
            pixels = np.asarray(im.convert('RGB'), dtype=np.float32)[::-1] / 255
        encode(pixels, dest / (key + '.ktx2'), not key.endswith('-nr'),
               profile, hashlib.sha256(raw).hexdigest())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--only', help='Surface base name, e.g. grass_path_3')
    parser.add_argument('--models', action='store_true', help='Bake the hero and sage directly from their source GLBs')
    parser.add_argument('--capital', action='store_true', help='Bake silk paintings and the palace relief')
    parser.add_argument('--outdoor', action='store_true', help='Bake the tree, crop and carriage atlases')
    parser.add_argument('--out', type=Path, default=SOURCE / 'bc7')
    parser.add_argument('--profile', choices=['basic', 'slow'], default='slow')
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    if args.capital:
        capital(args.out, args.profile, args.only)
        raise SystemExit(0)
    if args.outdoor:
        outdoor(args.out, args.profile, args.only)
        raise SystemExit(0)
    if args.models:
        for key, filename in [('sage', 'statues/statue-confucius.glb'), ('hero', 'hero-lixiaoyao-hd.glb')]:
            if not args.only or key == args.only:
                model(SOURCE.parent / filename, args.out, key, args.profile)
        raise SystemExit(0)
    pairs = [p for p in sorted(SOURCE.glob('*.webp')) if
             (SOURCE / (p.stem + '-nr.webp')).is_file() and
             (args.only is None or p.stem == args.only)]
    if not pairs:
        parser.error('No matching surface pairs')
    for path in pairs:
        export(path, args.out, args.profile)
        export(SOURCE / (path.stem + '-nr.webp'), args.out, args.profile)
