"""Bake the local, dressed web companion; source projects are read-only."""
import argparse
from pathlib import Path
from hashlib import sha256

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

from source import read_parts, read_rig
from pack import Package
from groom import groom
from dress import fitted, assemble, fits


def neck_bridge(parts, maps):
    # The narrow transition has no albedo texture in the source. Match both
    # UV boundaries in linear light, including the warmer skin behind the ear.
    strip = parts[3]
    rim, dist = [], []
    for j, label in [(0, 'Face'), (2, 'Shoulders')]:
        skin = parts[j]
        d, _ = cKDTree(strip['p']).query(skin['p'])
        edge = d<.001
        g, k = cKDTree(skin['p'][edge]).query(strip['p'], k=3)
        with Image.open(maps/('AMY_'+label+'_BaseColor.webp')) as img:
            c = skin['uv'][edge][k]
            rgb = np.asarray(img)[(c[:,:,1]*img.height).astype(int),(c[:,:,0]*img.width).astype(int)]/255.
        w = 1./(.002+g*g)
        rim.append(np.sum((((rgb+.055)/1.055)**2.4)*w[:,:,None],axis=1)/w.sum(1,keepdims=True))
        dist.append(g[:,0:1])
    t = dist[0]/np.maximum(.0001, dist[0]+dist[1])
    return dict(strip, pigment=rim[0]*(1.-t)+rim[1]*t)


def make(wardrobe, hair, maps, fitting, target, slippers=None):
    native = wardrobe / 'Residents/AMY.rig'
    rig = read_rig(native)
    bind, parent, parts = read_parts(wardrobe / 'Miaoyi/AMY175.anm')
    assert np.allclose(bind, rig['bind'][rig['core']], atol=.0001)
    assert len(rig['links']['merged'][0]) == 36057
    # The fitted game palette follows native anchor order. Keep the original
    # hierarchy and all influence spans in the source, not on the network.
    names = [rig['names'][i] for i in rig['core']]
    poses, parents = bind.tolist(), parent.tolist()
    locks = groom(hair, names, poses, parents)
    out = Package()
    out.rig(names, poses, parents)
    sections = fitted(fitting)
    def tex(key):
        return maps/(key+'.webp')
    lit = [1.,1.,1.]
    face = out.material('Complexion', lit, .943, tex('AMY_Face_BaseColor'), tex('AMY_Face_NormalGL'), strength=.18)
    hands = out.material('Skin', lit, .543, tex('AMY_Body_BaseColor'),tex('AMY_Body_NormalGL'),strength=.196)
    base = out.material('Nape', lit, .531, tex('AMY_Shoulders_BaseColor'))
    seam = out.material('Throat', lit, .515)
    iris = out.material('Eye', lit, .209, tex('T_AMY_Eye'))
    lash = out.material('Lashes', [.034,.014,.016], .715, tex('T_AMY_Lashes'), cut=.535)
    tress = out.material('Ink', lit, .655)
    lining = out.material('Satin', [.772,.232,.303], .481)
    out.doc['materials'][face]['pbrMetallicRoughness']['metallicRoughnessTexture'] = out.texture(tex('AMY_Face_Roughness'))
    out.mesh('Countenance', parts[0], face, blend=['blink','smile','jawOpen'])
    # Use the exact fitted ankle and toes from the sandal last. Trim the
    # hidden torso and hips before delivery and keep both opaque linings.
    body = dict(parts[1],p=sections[1]['p'],n=sections[1]['n'])
    x,y,z = body['p'].T
    arm = ((body['bone']>=11)&(body['bone']<=55)&(body['bone']!=33)&(body['w']>.18)).any(1)
    keep = arm | (z>130.1) | ((x<1.) & (z>123.6)) | (z<92.5)
    lasts = {}
    if slippers:
        for key, path, cloth in zip(('garden', 'voyage'), slippers, ('Bamboo', 'IndigoReed')):
            shoe = fitted(path, 'T_'+cloth+'_K')[1]
            delta = shoe['p']-body['p']
            foot = np.flatnonzero(z < 15.)
            if np.abs(delta[z >= 15.]).max() > .002:
                raise ValueError('Mismatched body outside the boot')
            lasts[key] = (foot, delta[foot])
        body.update(indices=np.arange(len(z)), morphs=lasts)
    out.mesh('Skin', body, hands, selected=keep, blend=tuple(lasts))
    out.mesh('Nape', parts[2], base)
    out.mesh('Seam', neck_bridge(parts, maps), seam)
    for slot in (4,5):
        insert = dict(parts[slot],p=sections[slot]['p'],n=sections[slot]['n'])
        out.mesh('Lining'+str(slot), insert, lining)
    parts[6]['uv'] = .5+(parts[6]['uv']-.5)*.819
    out.mesh('Eyes', parts[6], iris)
    out.mesh('Lids', parts[7], lash, blend=['blink'])
    out.mesh('Groom', locks, tress)
    for label, groups, motion in [
        ('Blossom', [8,9,10,11,12,13,16,17,18,19,20,21], True),
        ('Gauze', [14,15,22,23], True),
        ('Regalia', range(24,43), False)
    ]:
        material = out.material(label, lit, .446, normal=tex('T_Peach_N') if motion else None)
        if motion:
            out.doc['materials'][material]['occlusionTexture'] = dict(**out.texture(tex('T_Peach_K')), strength=0.)
        mesh = assemble(sections, parts, groups, motion)
        if motion:
            from robes import flying
            stations = []
            for i in groups:
                panel = sections[i]
                pos = panel['p'][np.unique(panel['triangles'])]
                stations.append(flying(pos, i < 16))
            mesh['morphs']['aboard'] = (mesh['indices'], np.concatenate(stations))
        out.mesh(label, mesh, material, blend=fits+('aboard',) if motion else ())
    walk = np.fromfile(wardrobe/'Mocap/walk.bin', dtype='<f4').reshape(143,31)
    if not np.isfinite(walk).all():
        raise ValueError('Invalid walk capture')
    out.save(target, dict(sourceRig=sha256(native.read_bytes()).hexdigest(), height=1.75, sole=.0524,
                          gait=walk.astype('f8').round(5).ravel().tolist()))
    print('local resident',target,target.stat().st_size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('wardrobe',type=Path)
    parser.add_argument('hair',type=Path)
    parser.add_argument('maps',type=Path)
    parser.add_argument('fitting',type=Path)
    parser.add_argument('--target',type=Path,default=Path('src/local-residents/tinglan.glb'))
    parser.add_argument('--slippers', nargs=2, type=Path, metavar=('GARDEN', 'VOYAGE'))
    make(**vars(parser.parse_args()))
