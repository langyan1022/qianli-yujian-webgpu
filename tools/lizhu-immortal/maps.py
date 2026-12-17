"""Package the supplied material tiles for the game. Run in Python with Pillow.
Only the head, exposed cuffs/hands, shoes and hair ornaments are sampled.
The original G textures and full-resolution editable mesh stay in the archive.
"""
from pathlib import Path
from PIL import Image
import argparse
import json

parser=argparse.ArgumentParser()
parser.add_argument('textures',type=Path)
parser.add_argument('dest',type=Path)
args=parser.parse_args()
args.dest.mkdir(exist_ok=True,parents=True)

def convert(original,dest,size,quality=96):
    with Image.open(args.textures/original) as src:
        src=src.convert('RGB')
        src.thumbnail((size,size),Image.Resampling.LANCZOS)
        if dest.endswith('.png'):src.save(args.dest/dest)
        else:src.save(args.dest/dest,quality=quality,subsampling=0,optimize=True)
        print(original,size,(args.dest/dest).stat().st_size)

convert('body_PiFu_BaseColor.1001.tga','face.jpg',4096,98)
convert('body_PiFu_Normal.1001.tga','face-normal.jpg',1536,94)
convert('body_PiFu_ARM.1001.tga','face-arm.jpg',1024,96)
convert('Eye_D.png','iris.png',1024)
convert('Eye_D1.png','iris-spark.jpg',512)
for k in [2,3,5]:
    convert('body_PiFu_BaseColor.100%d.tga'%k,'skin%d.jpg'%k,1024 if k==3 else 512)
convert('teeth_BaseColor.tga','mouth.jpg',256)
for dest,prefix in [('silver','Peishi'),('shoes','Xie')]:
    convert(prefix+'_BaseColor.1001.tga',dest+'.jpg',1024)
    convert(prefix+'_Normal.1001.tga',dest+'-normal.jpg',512)
    convert(prefix+'_ORM.1001.tga',dest+'-orm.jpg',512)
