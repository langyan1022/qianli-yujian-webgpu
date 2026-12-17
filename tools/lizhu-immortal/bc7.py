"""Encode native 8K BC7 with offline mip filtering and Zstd.
The RGBA surface pack holds tangent normal XY, perceptual roughness and
metallic. It is data, so never premultiply by A or apply an sRGB transform.
"""
import argparse
from pathlib import Path
import subprocess
import tempfile

import ispc_texcomp as bc
import zstandard as zstd
from PIL import Image
from atlas import N


def export(root,dest,name,profile,portable):
    def source(kind):
        with Image.open(root/f'{name}-8k-{kind}.png') as image:
            if image.size!=(N,N):raise ValueError(image.size)
            return image.copy()
    def compressed(img,size,colour):
        if size<4:img=img.resize((4,4),Image.Resampling.NEAREST)
        buf=img.tobytes()
        mode=profile if colour and name=='moon' else 'alpha_'+profile
        settings=bc.BC7EncSettings.from_profile(mode)
        raw=bc.compress_blocks_bc7(bc.RGBASurface(buf,*img.size),settings)
        if len(raw)!=max(size,4)**2:raise RuntimeError('Bad BC7 level')
        return zstd.ZstdCompressor(level=9).compress(raw)
    def mips(img,colour):
        kind='pigment' if colour else 'surface'
        out=dest/f'{name}-{kind}.ktx2'
        with tempfile.TemporaryDirectory() as directory:
            tmp=Path(directory)
            for level in range(14):
                size=N>>level
                if level:
                    planes=[c.resize((size,size),Image.Resampling.BOX) for c in img.split()]
                    img=Image.merge('RGBA',planes)
                if level==1 and colour:
                    img.save(portable/f'{name}-4k.webp',quality=94,method=5,exact=True)
                print(out.name,'level',level,size,flush=True)
                (tmp/f'{level}.bin').write_bytes(compressed(img,size,colour))
            subprocess.run(['node',str(Path(__file__).with_name('ktx.mjs')),str(tmp),str(out),kind],
                check=True,text=True,encoding='utf-8')
    mips(source('BaseColor'),True)
    nx,ny,_=source('Normal').split()
    _,r,m=source('ORM').split()
    mips(Image.merge('RGBA',(nx,ny,r,m)),False)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('masters',type=Path)
    parser.add_argument('destination',type=Path)
    parser.add_argument('--profile',choices=['fast','basic','slow'],default='basic')
    parser.add_argument('--roll',choices=['moon','cloud'])
    parser.add_argument('--portable',type=Path,help='GLB map folder for embedded 4K WebP')
    opt=parser.parse_args()
    portable=opt.portable or opt.destination
    portable.mkdir(parents=True,exist_ok=True)
    opt.destination.mkdir(parents=True,exist_ok=True)
    for name in [opt.roll] if opt.roll else ['moon','cloud']:
        export(opt.masters,opt.destination,name,opt.profile,portable)
