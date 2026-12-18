"""Transcode private Unreal source exports to web-ready material channels."""
from pathlib import Path
import argparse
from PIL import Image


def convert(src, dest, garments_only=False):
    dest.mkdir(parents=True, exist_ok=True)
    face = [
        ('AMY_Face_BaseColor', 4096, 94), ('AMY_Face_NormalGL', 2048, 91),
        ('AMY_Face_Roughness', 1024, 92),
        ('AMY_Body_BaseColor', 3072, 95), ('AMY_Shoulders_BaseColor', 2048, 93),
        ('AMY_Body_NormalGL', 1536, 94),
        ('T_AMY_Lashes', 1024, 92), ('T_AMY_Eye', 1536, 95),
    ]
    cloth = [('T_'+weave+'_'+suffix, size, 96)
             for weave in ('Peach', 'Bamboo', 'IndigoReed', 'WhiteReed')
             for suffix, size in [('K', 4096), ('N', 2048)]]
    for stem, size, quality in (cloth if garments_only else face+cloth):
        file = dest / (stem+'.webp')
        with Image.open(src / (stem+'.png')) as image:
            image.thumbnail((size, size), Image.Resampling.LANCZOS)
            if stem == 'T_AMY_Lashes':
                # The UE masked material reads coverage from red. glTF uses alpha.
                channel = image.getchannel('R')
                image = Image.new('RGBA', image.size, (255,255,255,255))
                image.putalpha(channel)
            else:
                image = image.convert('RGB')
            image.save(file, 'WEBP', quality=quality, method=5, lossless=stem.endswith('_K'))
            print(file.name, image.size, file.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    parser.add_argument('--garments-only', action='store_true')
    args = parser.parse_args()
    convert(args.source, args.target, args.garments_only)
