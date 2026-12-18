"""Resample the three grooms mounted with the pink blossom crown."""
import numpy as np
from source import read_groom
from scipy.ndimage import gaussian_filter
from skimage.measure import marching_cubes


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-6)


def undercoat(source, kind, start, parted=False):
    # A continuous inner mass filtered from the actual follicles prevents
    # bright holes in the bun when individual strands become subpixel.
    pitch = {'Crown':.341, 'Knot':.301, 'Length':.627}[kind]
    points = source[::3, :, :3].reshape(-1, 3)
    low = points.min(0)-pitch*5.
    extent = np.ceil((points.max(0)-low)/pitch+6).astype('i4')
    grid = np.zeros(extent,'f4')
    cells = np.rint((points-low)/pitch).astype('i4')
    np.add.at(grid, tuple(cells.T), 1.)
    density = gaussian_filter(np.log1p(grid), 1.26)
    iso = {'Crown':2.122, 'Knot':1.477, 'Length':2.182}[kind]
    if kind=='Length':
        # Let individual fibres define the wavy tapered ends. A solid
        # closing cap at the tips reads as a black rectangle from behind.
        z = low[2] + np.arange(density.shape[2])*pitch
        y = low[1] + np.arange(density.shape[1])*pitch
        end = 121. if parted else 98. + .263*np.abs(y) + 1.196*np.cos(1.032*y)
        gain = np.clip((z[None,:]-np.asarray(end).reshape(-1,1))/(10. if parted else 15.),0.,1.)
        density *= (.15+.85*gain**.83)[None,:,:]
    verts, faces, normals, _ = marching_cubes(density, iso)
    p = verts*pitch+low
    if kind=='Length':
        front = np.full(len(p),parted)
        depth = np.interp(p[:,2], [110,126,131,137,142,146,151,155], [12,16.27,16.43,12.736,7.879,4.55,0.,-4.])
        p[front,0] = np.maximum(depth[front],p[front,0]+.64)
        p[~front,0] -= np.clip((151.-p[~front,2])/16,0.,1.)*.72
    a,b,c = p[faces.T]
    if np.median(np.sum(np.cross(b-a,c-a)*normals[faces[:,0]],axis=1))>0:
        faces = faces[:,[0,2,1]]
    j = np.zeros((len(p),4),'u2')
    w = np.zeros((len(p),4),'f4')
    j[:,0]=9
    w[:,0]=1.
    if kind=='Length':
        # Neighbouring vertices on the solid core must not follow opposite
        # chains with a hard seam. Blend the middle six centimetres.
        right = np.clip(.5+p[:,1]/6., 0., 1.)
        right = right*right*(3.-2.*right)
        u = np.clip(1+(152-p[:,2])/14, 0., 3.999)
        for side,portion in enumerate([1.-right,right]):
            lane = (0 if parted else 2)+side
            for i in [0,1]:
                k = np.floor(u).astype(int)+i
                j[:,2*side+i] = np.where(k==0,9,start+lane*4+k-1)
                w[:,2*side+i] = (1-np.abs(u-k))*portion
    pig = np.tile([.0095,.0062,.0081],(len(p),1))
    return dict(p=p,n=normals,bone=j,w=w,triangles=faces,pigment=pig)


def groom(root, names, pivot, parents):
    rng = np.random.default_rng(213319)
    # Two front falls frame the face. Back locks are kept off the nape and
    # distributed to two chains, so turning the head won't swing the hem.
    start = len(names)
    for k in range(4):
        for i, height in enumerate((152., 138., 122., 108.)):
            names.append(f'hair_{k}_{i}')
            parents.append(9 if i == 0 else len(names)-2)
            pivot.append([7. if k < 2 else -12., (-1 if k%2==0 else 1)*9., height])
    arrays = []
    for kind, count, length in [('Crown', 1124, 18), ('Knot', 301, 15), ('Length', 927, 21)]:
        source = read_groom(root/(kind+'.loom'))
        if kind == 'Length':
            parted = np.max(source[:,:,0],axis=1)>4.
            arrays.append(undercoat(source[~parted], kind, start))
            arrays.append(undercoat(source[parted], kind, start, True))
        else:
            arrays.append(undercoat(source, kind, start))
        if kind == 'Length':
            chosen = np.concatenate((rng.choice(np.flatnonzero(~parted),size=count-179,replace=False),
                                     rng.choice(np.flatnonzero(parted),size=179,replace=False)))
        else:
            chosen = rng.choice(len(source), size=count, replace=False)
        samples = np.linspace(0, source.shape[1]-1, length).round().astype(int)
        rows = source[chosen][:, samples, :]
        p = rows[:, :, :3].astype('f8')
        if kind == 'Length':
            # Keep the front falls on the outside of the embroidered panels.
            front = np.max(p[:,:,0],axis=1)>4
            depth = np.interp(p[:,:,2],[110,126,131,137,142,146,151,155],
                              [12,16.27,16.43,12.736,7.879,4.55,0.,-4.])
            p[front,:,0] = np.maximum(depth[front],p[front,:,0]+.67)+rng.random((front.sum(),1))*.43
            p[~front,:,0] -= np.clip((151-p[~front,:,2])/16,0.,1.)*.72
        delta = unit(np.gradient(p, axis=1))
        # Transport a frame along the clump; avoid width inversions near curls.
        ref = unit(rng.normal(size=(count, 1, 3)))
        v = np.empty_like(p)
        for i in range(length):
            v[:, i] = unit(np.cross(delta[:, i], ref[:, 0] if not i else np.cross(v[:, i-1], delta[:, i])))
        b = unit(np.cross(delta, v))
        # Multi-sided locks give hair depth from above and in profile.
        a = np.arange(3)*np.pi*2/3
        n = np.cos(a)[None, None, :, None] * v[:, :, None] + np.sin(a)[None, None, :, None] * b[:, :, None]
        w = rng.uniform(.022,.116,size=(count, 1, 1, 1))
        if kind == 'Length':
            w *= np.where(front, .726, 1.444)[:,None,None,None]
        elif kind == 'Knot':
            w *= .96
        w[:int(count*.16)] *= .269
        taper = np.linspace(0.,1.,length)[None,:,None,None]
        r = w * (1.-.973*taper**2.35)
        pos = p[:, :, None] + r*n
        pigment = (rng.uniform(.48,1.82,size=(count,1,1,1)) *
                   (1.+.281*taper-.178*taper**7) * np.array([.0148,.0092,.0111]))
        pigment = np.broadcast_to(pigment, pos.shape)
        joint = np.zeros((count,length,3,4), 'u2')
        weight = np.zeros_like(joint, dtype='f4')
        joint[...,0] = 9
        weight[...,0] = 1
        if kind == 'Length':
            lane = 2*(~front).astype(int)+(p[:,-1,1]>0).astype(int)
            u = np.clip(1+(152-p[:,:,2])/14, 0., 3.999)
            for i in [0,1]:
                k = np.floor(u).astype(int)+i
                joint[...,i] = np.where(k==0, 9, start+4*lane[:,None]+k-1)[:,:,None]
                weight[...,i] = (1-np.abs(u-k))[:,:,None]
        base = np.arange(count*length*3).reshape(count,length,3)[:,:-1,:]
        other = np.roll(base,-1,axis=2)
        # This mesh is in the left-handed source basis. Swap winding on export.
        faces = np.stack((base,base+3,other,other,base+3,other+3),-1)
        arrays.append(dict(p=pos.reshape(-1,3), n=n.reshape(-1,3),
                           triangles=faces.reshape(-1,3), bone=joint.reshape(-1,4), w=weight.reshape(-1,4),
                           pigment=pigment.reshape(-1,3)))
    offset = 0
    for row in arrays:
        row['triangles'] += offset
        offset += len(row['p'])
    return {key:np.concatenate([a[key] for a in arrays]) for key in arrays[0]}
