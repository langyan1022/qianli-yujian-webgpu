"""Generate both 8K PBR sheets in linear physical layers, not screen space.
Pigment is sRGB, normal, ORM and transparency data are linear. Coordinates
of the cut panels are common with the Blender pattern and the runtime UVs.
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from atlas import pattern, N, PAD
from motifs import Loom

# Dye colours in sRGB. Metallic yarns have separate F0 and roughness.
dyes={
 'yoke':(232,235,246), 'collar':(219,228,245), 'waist':(87,181,193),
 'cuff':(226,236,248),'bias':(220,230,243),'bamboo':(231,235,245),
 'gore':(219,231,245),'pleat':(206,220,239),'sleeve':(236,242,255),
 'tip':(220,239,250),'train':(220,237,251),'gauze':(231,243,250),
 'ribbon':(116,206,203),'fillet':(118,188,205),
}
sheer={'sleeve':.175,'tip':.133,'train':.226,'gauze':.106,'ribbon':.566,'fillet':.647}


def unit(t):
    return np.clip(t,0.,1.)


def byte(t):
    return np.clip(t+.5,0,255).astype(np.uint8)


def swatch(name,height,width,start,stop,motif):
    y=np.arange(start,stop,dtype=np.float32)[:,None]
    x=np.arange(width,dtype=np.float32)[None,:]
    u=x/(width-1);v=y/(height-1)
    salt=pattern[name].top+31*pattern[name].left+137
    rng=np.random.default_rng(start+salt)
    silver,gold,jade,coverage=motif.astype(np.float32).transpose((2,0,1))/255.
    # Silk twill. Thread displacement drifts slowly along the loom;
    # shifting the over-under rhythm breaks up mechanical specular stripes.
    phase=.233*np.sin(x*.029-y*.009)+.327*np.sin(y*.057+x*.005)
    warp=np.sin(2.557*x+.169*y+phase)
    weft=np.cos(2.143*y+.21*x-.548*phase)
    slub=(np.sin(.247*x+.021*y)+np.cos(.048*x+.038*y+phase))* .5
    cross=np.sin(x*1.279-y*1.072+phase*.519)
    twill=.341*warp+.249*weft+.343*cross+.171*slub
    yarn=.5+.5*np.sin(-1.061*x+.783*y+2.19*phase+np.sin(.65*phase+.037*x))
    loose=rng.standard_normal(coverage.shape,dtype=np.float32)
    lift=gaussian_filter(coverage,1.362)
    wide=gaussian_filter(coverage,4.216)
    cord=(.46*lift+.26*wide+.28*coverage)
    jacquard=np.cos(.0371*x+.00835*y+np.cos(.0248*y+phase*.617)*5+np.sin(x*.01061-y*.0098)*1.47)
    broche=jacquard**10
    heightmap=cord*(1.067+.326*yarn)+twill*.095+.02*loose+.069*broche
    dy,dx=np.gradient(heightmap)
    # Tangent positive Y points UP on a top-down image.
    nx=-1.278*dx;ny=1.278*dy
    nz=1/np.sqrt(1+nx*nx+ny*ny)
    n=byte(127.5*(np.stack([nx*nz,ny*nz,nz],axis=-1)+1.))
    metal=unit(gold+silver)
    rough=unit((.492-.143*broche+.097*twill+.014*loose)*(1-coverage)
               +(.265+.183*yarn)*metal+.326*jade)
    ao=unit(1.-.198*np.maximum(0.,wide-lift)-.035*(1-slub))
    orm=byte(np.stack([ao,rough,metal],axis=-1)*255.)
    # The transparent cloth thickens at the selvedge, where it is folded
    # under. Gold and silver threads remain opaque across the sheer sections.
    dye=dyes[name]
    fleck=unit((.31+np.cos(2.771*x+.954*y)*.226+.32*slub+.109*loose))
    edge=np.minimum(np.minimum(x,width-1-x),np.minimum(y,height-1-y))
    taut=unit((37-edge)/16.)
    if name in sheer:
        transparency=sheer[name]+twill*.032+taut*.22+broche*.026+.013*loose
        transparency+=.036*np.sin(5.1*u+7.7*v)+.101*(v**3)
        alpha=unit(transparency+(1-transparency)*unit(coverage+.216*wide))
    else:alpha=np.ones_like(lift)
    cool=(.673+.327*np.sin(.0171*x+.0043*y))*v**2
    rgb=[]
    for channel,base in enumerate(dye):
        fade=(9,3,.3)[channel]*cool
        value=base-fade+2.27*twill+1.25*slub+loose*.719+.916*broche
        if name=='waist':
            value+=36*np.sin(np.pi*v)**2+4*np.cos(u*91+v*7)
        if name=='train':value-=(34,7,9)[channel]*v**2
        # A muted wrapped filament under each bright folded petal.
        inlay=(silver*(211,222,232)[channel]+gold*(246,213,163)[channel]+jade*(93,172,173)[channel])
        value=value*(1-coverage)+inlay*(.871+.111*yarn+.031*fleck)
        rgb.append(byte(value))
    pigment=np.stack([*rgb,byte(alpha*255)],axis=-1)
    return pigment,n,orm


def fabric(roll,dest):
    dest.mkdir(parents=True,exist_ok=True)
    spec={'BaseColor':4,'Normal':3,'ORM':3}
    # Process strips with overlaps to keep derivatives continuous. The
    # boundary pixels are then extruded all the way to the next piece.
    buffers=[np.empty((N,N,channels),dtype=np.uint8) for channels in spec.values()]
    for name,(material,x,y,w,h) in pattern.items():
        if roll!=material:continue
        print('Embroider',roll,name,w,h,flush=True)
        threads=Loom(name).draw()
        inner=h-2*PAD
        for j in range(0,inner,256):
            stop=min(j+256,inner)
            lo=max(j-20,0)
            hi=min(stop+20,inner)
            parts=swatch(name,inner,w-2*PAD,lo,hi,threads[lo:hi])
            for sheet,part in zip(buffers,parts):
                sheet[y+PAD+j:y+PAD+stop,x+PAD:x+w-PAD]=part[j-lo:stop-lo]
        for sheet in buffers:
            section=sheet[y:y+h,x:x+w]
            section[:,:PAD]=section[:,PAD:PAD+1]
            section[:,-PAD:]=section[:,-PAD-1:-PAD]
            section[:PAD]=section[PAD]
            section[-PAD:]=section[-PAD-1]
    for name,values in zip(spec,buffers):
        file=dest/(roll+'-8k-'+name+'.png')
        img=Image.fromarray(values)
        img.save(file,compress_level=3)
        print(file,file.stat().st_size,flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('dest',type=Path)
    parser.add_argument('--roll',choices=['moon','cloud'])
    opt=parser.parse_args()
    for roll in [opt.roll] if opt.roll else ['moon','cloud']:
        fabric(roll,opt.dest)
