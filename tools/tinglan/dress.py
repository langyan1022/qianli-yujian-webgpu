"""Bind the actual first look fitted to this resident by the owner's wardrobe."""
import numpy as np
from scipy.spatial import cKDTree

fits = ('seated', 'stepLeft', 'stepRight', 'wind')


def fitted(path, motif='T_Peach_K'):
    sections = []
    for line in (path/'fitting.txt').read_text(encoding='utf-8').splitlines():
        name, mesh, slot, count, size, shader, *params = line.split()
        ix = int(name.split('-')[-1])
        if ix != len(sections):
            raise ValueError('Unexpected section order')
        count = int(count)
        opts = dict(p.split('=') for p in params)
        f = path / (name+'.bin')
        v = np.fromfile(f, '<f4', count*9, offset=8).reshape(count, 9)
        reduced = f.with_suffix('.faces')
        faces = np.fromfile(reduced, '<i4') if reduced.is_file() else np.fromfile(f, '<i4', offset=8+36*count)
        if faces.max() >= count:
            raise ValueError('Invalid garment index')
        sections.append(dict(p=v[:, :3], n=v[:, 3:6], uv=v[:, 6:8], triangles=faces.reshape(-1, 3),
                             options=opts, material=shader, slot=int(slot), surface=mesh))
    if motif == 'T_Peach_K' and len(sections) != 43:
        raise ValueError('Expected the complete first look with peach embroidery')
    if not any(s['options'].get('Stitches') == motif for s in sections):
        raise ValueError('Wrong embroidery for ' + path.name)
    return sections


def ease(x, a, b):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def weights(piece, number, form, tree, sleeve=False):
    # Assign the whole costumed surface, including rigid jewels, to the
    # articulation in the local wardrobe. Never bind a gauze train to a wrist.
    p = piece['p']
    x, y, z = p.T
    w = np.zeros((len(p), 64), 'f4')
    if number >= 39:
        neck = .8*ease(z, 145.3, 151.5)
        w[:, 6] = 1-neck
        w[:, 7] = neck
    elif number >= 29:
        w[:, 9] = 1
    elif number >= 24:
        ankle = np.where(y>0, 58, 62)
        t = ease(z, 5., 14.)
        rows = np.arange(len(p))
        w[rows, ankle] = 1-t
        w[rows, ankle-1] = t
    else:
        rows = np.arange(len(p))
        along = np.interp(z, [100., 102.55, 108.44, 114.2, 121.21, 132.84], [1., 2., 3., 4., 5., 6.])
        j = np.floor(along).astype(int)
        w[rows, j] = j+1-along
        w[rows, j+1] = along-j
        if number < 16:
            # Short transfers follow the actual skin across the shoulder.
            # The silk streamers hang freely below the flower armlets.
            coverage = ease(z, 108., 122.)
            if sleeve:
                coverage = np.maximum(coverage, ease(np.abs(y), 15., 22.))
            panel = np.flatnonzero(coverage>.0001)
            d, k = tree.query(p[panel], k=5)
            v = 1./(.017+d*d)
            v *= coverage[panel, None]/v.sum(axis=1, keepdims=True)
            w[panel] *= 1-coverage[panel, None]
            for b in range(k.shape[1]):
                ids, value = form['bone'][k[:, b]], form['w'][k[:, b]]
                np.add.at(w, (panel[:, None], ids), value*v[:, b, None])
    j = np.argpartition(-w, 4, axis=1)[:, :4]
    return j, np.take_along_axis(w, j, 1)


def drape(p, sash):
    # Map skirt stations over the lap, around the knees and down to the
    # ankles. Keep the split, overlaid embroidery and edge trims registered.
    x, y, z = p.T
    u = np.clip((109.-z)/105., 0., 1.)
    k = np.clip((x+1.26+.00005*np.maximum(72.-z, 0.)**3)/np.interp(z, [0., 38., 92., 108.],
                [24.4, 18.9, 13., 12.6]), -1.22, 1.32)
    t = ease(z, 109., 97.)
    if sash:
        # Lay the free lengths across the *rear* edge of a 43 cm bench.
        # The fitted armlet stays with the shoulder. Preserve folds after
        # they clear the bevel instead of cutting through the seat plank.
        sz = z + (48.-z)*ease(z, 81., 5.)
        rear = ease(sz, 107., 89.)
        sx = x*(.74-.448*rear) - 26.3*rear
        sy = y*(1.-.273*u)
    else:
        stations = [0., .096, .25, .39, .5, .591, .739, 1.]
        front = np.interp(u, stations, [10., 16., 28., 43., 53., 56., 55., 57.])
        back = np.interp(u, stations, [-11., -14., -14., -5., 24.3, 27., 27., 29.])
        sx = back+(front-back)*(.5+.5*k) + 2.2*ease(u,.33,.51)*ease(u,.79,.58)*np.maximum(k,0.)
        sy = y*(1.06-.146*u)
        up = np.interp(u, stations, [110., 108.1, 109.86, 109.78, 107.8, 101., 75., 48.])
        low = np.interp(u, stations, [110., 95., 92.6, 90.7, 89.4, 82., 66., 47.])
        sz = low + (up-low)*np.clip(k*.68+.54, 0., 1.) + np.maximum(3.7-z, 0.)*.65
    seated = np.column_stack((sx-x, sy-y, sz-z))*t[:, None]
    moves = [seated]
    for sign in [-1., 1.]:
        if sash:
            bend = -.195*sign*np.sign(y)
        else:
            side = .5+.5*np.tanh(y/7.)*sign
            bend = (2.*side-1.)*.655 + .389*k
        moves.append(np.column_stack((bend*41.*u**1.05, y*.064*u, 6.*u**2*np.abs(bend))))
    moves.append(np.column_stack((-(43. if sash else 15.)*u**2, 3.*u*np.sin(.165*z+.09*y),
                                  (17. if sash else 5.)*u**2)))
    return np.stack(moves, axis=1)


def assemble(sections, parts, numbers, animated, *, boots=()):
    rows = []
    base = 0
    tree = cKDTree(parts[1]['p'])
    for number in numbers:
        piece = sections[number]
        param = piece['options']
        ids, index = np.unique(piece['triangles'].ravel(), return_inverse=True)
        p = piece['p'][ids].copy()
        if 29<=number<36 and number!=33:
            p[:,0] *= 1.05
            p[:,1] *= 1.012
            p[:,2] += .12
        j, w = weights(dict(p=p), 24 if number in boots else number, parts[1], tree)
        tint = np.fromstring(param['Tint'], sep=',', dtype='f4')
        pig = np.tile(tint, (len(p), 1))
        factor = float(param['Brocade'])
        # Gold, pearls and waist chains belong to the same draw as their
        # adjacent silk panel. Only the embroidery mask varies per fragment.
        shine = np.clip(float(param['Metal']), 0., .72)
        rough = np.clip(float(param['Matte']), .26, .68)
        alpha = float(param['Opacity']) if 'Gauze' in piece['material'] else 1.
        fabric = np.tile([factor, shine, rough, alpha], (len(p), 1)).astype('f4')
        row = dict(p=p, n=piece['n'][ids], uv=piece['uv'][ids]*float(param['Repeat']),
                   bone=j, w=w, pigment=pig, weave=fabric, triangles=index.reshape(-1, 3)+base)
        if animated:
            row['motion'] = drape(p, number<16)
        rows.append(row)
        base += len(p)
    out = {key:np.concatenate([row[key] for row in rows]) for key in rows[0]}
    if animated:
        ids = out['indices'] = np.arange(len(out['p']))
        out['morphs'] = {key:(ids, out['motion'][:, i]) for i,key in enumerate(fits)}
    return out
