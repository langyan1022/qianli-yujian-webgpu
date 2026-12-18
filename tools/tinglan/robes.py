"""Fit separate outfit packs to the resident's existing game armature."""
import argparse
from hashlib import sha256
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

from dress import fitted, weights, fits, drape, ease, assemble
from source import read_parts, read_rig
from pack import Package
from silkwork import brocade, trailing_silk


def flying(p, stream):
    """Drape over a standing passenger and carry the train behind both riders."""
    x, y, z = p.T
    loose = ease(z, 109., 38.)
    t = np.clip((125.-z)/118., 0., 1.)
    side = np.tanh(y*.31)
    if stream:
        trailing = ease(np.abs(y), 12., 21.)
        draw = t*trailing
        dx = -draw*(37.+t*39.)
        dy = draw*side*(29.+6.*np.sin(t*5.8))
        dz = draw*(12.+t*43.)
    else:
        # The left shoe leads. A soft diagonal fold drops past it and the
        # trailing panels split to either side of the pilot's shins.
        front = ease(x, -9., 8.)
        back = ease(-x, 2., 17.)
        lead = ease(-y, -8., 9.)
        edge = ease(np.abs(y), 7., 17.)
        turn = back*loose
        tail = np.clip((90.-z)/90., 0., 1.)
        wing = edge*ease(-x, -1., 13.)
        dx = front*loose*(1.8+3.8*lead)
        dx += turn*np.maximum(-13.5-x, 0.)*(1.-.228*edge)
        dx -= 46.*tail*wing + 4.*loose*edge*(1.-wing)
        dy = side*turn*(10.+2.5*t) + side*edge*loose*(2.+4.*np.sin(np.pi*tail))
        dz = t*t*2.6 + turn*2.8 + tail**1.9*16.*wing
    return np.column_stack((dx, dy, dz))


def wave(p, upper):
    # Quadrature pair. The travelling crest reaches the free ends last.
    x, y, z = p.T
    hang = np.clip((121.-z)/105., 0., 1.)
    direction = np.tanh(.37*y)
    t = hang*ease(abs(y), 13., 22.) if upper else hang*ease(-x, -4., 24.)
    pulse = np.column_stack((-.59*t, direction*t, t*t*.88))
    a = .112*z+.055*x+1.2*direction
    w = 4.9 if upper else 2.55
    return [pulse*(w*fn(a))[:, None] for fn in (np.sin, np.cos)]


def tailored(piece, body, tree, travel):
    ids, index = np.unique(piece['triangles'].ravel(), return_inverse=True)
    p = piece['p'][ids].copy()
    slot = piece['slot']
    upper = slot < 8
    j, w = weights(dict(p=p), 8 if upper else 16, body, tree, sleeve=upper and not travel)
    m = piece.get('options')
    sheer = piece.get('material', '').endswith('Voile')
    # The binding tape and metalwork use the same drape as the underlying
    # panels, including exactly the same displacement along shared seams.
    swing = drape(p, upper)
    if upper and not travel:
        swing.fill(0.)
    if not upper and not travel:
        # Narrow side slits need room for the leading knee.
        x, y, z = p.T
        open_front = ease(x, -3., 8.)*ease(z, 91., 58.)
        swing[:, 1:3, 0] += open_front[:, None]*5.
        swing[:, 3] *= .27
    keys = list(swing.transpose(1, 0, 2))
    keys.append(flying(p, upper) if travel or not upper else np.zeros_like(p))
    if travel:
        keys.extend(wave(p, upper))
    if m is None:
        return dict(p=p, n=piece['n'][ids], uv=piece['uv'][ids], pigment=piece['pigment'][ids],
                    weave=piece['weave'][ids], triangles=index.reshape(-1, 3), bone=j, w=w,
                    motion=np.stack(keys, axis=1))
    tint = np.fromstring(m['Tint'], sep=',', dtype='f4')
    metal = np.clip(float(m['Metal']), 0., .81)
    panel = np.array([float(m['Brocade']), metal, np.clip(float(m['Matte']), .236, .74),
                      float(m['Opacity']) if sheer else 1.], dtype='f4')
    return dict(p=p, n=piece['n'][ids], uv=piece['uv'][ids]*float(m['Repeat']),
                pigment=np.tile(tint, (len(p), 1)), weave=np.tile(panel, (len(p), 1)),
                triangles=index.reshape(-1, 3), bone=j, w=w, motion=np.stack(keys, axis=1))


def add_panel(out, name, items, material, keys):
    start = 0
    for item in items:
        item['triangles'] += start
        start += len(item['p'])
    mesh = {k: np.concatenate([row[k] for row in items]) for k in items[0]}
    ids = mesh['indices'] = np.arange(start)
    mesh['morphs'] = {key: (ids, mesh['motion'][:, i]) for i, key in enumerate(keys)}
    out.mesh(name, mesh, material, blend=keys)


def accessory(out, pieces, original, parts, travel):
    # The low velvet slippers and hairpin are part of this fitting. Reuse
    # the pearl earrings already fitted to this exact face.
    # The wardrobe's original jade comb replaces the bilateral blossom crown.
    chosen = [s for s in pieces if s['surface'] == pieces[-1]['surface']]
    if any(s['p'][:, 2].min() < 154. for s in chosen):
        raise ValueError('Expected a comb')
    shoe = next(s['surface'] for s in pieces if s['options'].get('Stitches') == 'T_Polymer_K')
    boots = {k+50:s for k, s in enumerate(pieces) if s['surface'] == shoe}
    active = dict(boots)
    active.update({i+29: piece for i, piece in enumerate(chosen)})
    active.update({i: original[i] for i in range(36, 39)})
    for i, piece in active.items():
        tint = np.fromstring(piece['options']['Tint'], sep=',')
        if i in boots and piece['slot'] != 4:
            tint = tint[0]*np.array([.832, .958, 1.] if travel else [.558, .767, .627])
        if i in (37, 38):
            tint = [.712, .846, .937] if i == 37 else [.067, .314, .349]
        if i == 36 or float(piece['options']['Metal']) > .85:
            tint = [.85, .795, .658] if travel else [.69, .504, .215]
        piece['options']['Tint'] = ','.join(str(x) for x in tint)
    mat = out.material('Jade', [1., 1., 1.], .334)
    out.mesh('Jade', assemble(active, parts, active.keys(), False, boots=boots), mat)
    return -.01*min(float(s['p'][:, 2].min()) for s in boots.values())


def make(wardrobe, maps, original, fitting, target, look):
    travel = look == 'voyage'
    main = 'IndigoReed' if travel else 'Bamboo'
    sheets = fitted(fitting, 'T_'+main+'_K')
    panels = next(s['surface'] for s in sheets if s['options'].get('Stitches') == 'T_'+main+'_K')
    collection = [s for s in sheets if s['surface'] == panels]
    if len(collection) != (15 if travel else 11):
        raise ValueError('Incomplete outfit')
    native = wardrobe/'Residents/AMY.rig'
    rig = read_rig(native)
    bind, parent, parts = read_parts(wardrobe/'Miaoyi/AMY175.anm')
    tree = cKDTree(parts[1]['p'])
    out = Package()
    out.rig([rig['names'][i] for i in rig['core']], bind, parent)
    keys = fits+('aboard', 'crest', 'trough') if travel else fits+('aboard',)
    plan = [('Bamboo', main, False, range(16))] if not travel else [
        ('Reed', main, False, range(6)), ('Silvery', 'WhiteReed', False, range(8, 14)),
        ('Cloud', 'WhiteReed', True, [14]), ('Streamers', main, True, [6, 7])]
    for name, motif, veil, slots in plan:
        group = [s for s in collection if s['slot'] in slots]
        params = group[0]['options']
        if params['Stitches'] != 'T_'+motif+'_K':
            raise ValueError('Unexpected textile')
        mat = out.material(name, [1., 1., 1.], .416, normal=maps/(params['Relief']+'.webp'))
        out.doc['materials'][mat]['occlusionTexture'] = dict(**out.texture(maps/(params['Stitches']+'.webp')), strength=0.)
        if name == 'Silvery':
            group.extend(brocade())
        if name == 'Streamers':
            group.extend(trailing_silk())
        add_panel(out, name, [tailored(s, parts[1], tree, travel) for s in group], mat, keys)
        colors = [np.fromstring(params[k], sep=',').tolist() for k in ('Leaves', 'Petals', 'Thread')]
        out.doc['nodes'][-1]['extras'] = dict(veil=veil, silk=colors)
    sole = accessory(out, sheets, fitted(original), parts, travel)
    out.save(target, dict(sourceRig=sha256(native.read_bytes()).hexdigest(), look=look, sole=sole))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('wardrobe', 'maps', 'original', 'fitting', 'target'):
        parser.add_argument(key, type=Path)
    parser.add_argument('look', choices=['garden', 'voyage'])
    make(**vars(parser.parse_args()))
