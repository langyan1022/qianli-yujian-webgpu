"""Write a single self-contained binary glTF. Inputs are game units (cm).
All native components, including the three grooms, are in the same bind space.
"""
from pathlib import Path
import json
import struct

import numpy as np


def vector(a):
    return a[..., (1, 2, 0)] * np.array([1., 1., -1.], 'f4')


def best_four(ids, weights):
    keep = np.argsort(-weights, axis=-1)[:, :4]
    ids = np.take_along_axis(ids, keep, axis=1)
    weights = np.take_along_axis(weights, keep, axis=1)
    return ids.astype('u2'), weights / np.maximum(weights.sum(1)[:, None], .000001)


class Package:
    def __init__(self):
        self.binary = bytearray()
        self.images = {}
        self.doc = dict(asset={'version': '2.0', 'generator': 'Tinglan / Atelier local resident'},
                        scenes=[{'nodes': [0]}], scene=0, textures=[], images=[], nodes=[],
                        meshes=[], materials=[], skins=[], accessors=[], bufferViews=[],
                        extensionsUsed=['EXT_texture_webp'], extensionsRequired=['EXT_texture_webp'])
        self.add('nodes', dict(name='TinglanResident', children=[]))

    def add(self, key, val):
        items = self.doc[key]
        items.append(val)
        return len(items)-1

    def view(self, data):
        self.binary.extend(b'\0' * (-len(self.binary) % 4))
        index = self.add('bufferViews', dict(buffer=0, byteOffset=len(self.binary), byteLength=len(data)))
        self.binary.extend(data)
        return index

    def field(self, a, fmt='f4', bounds=False):
        a = np.ascontiguousarray(a, fmt)
        if not np.isfinite(a).all():
            raise ValueError('Non-finite value in mesh')
        item = dict(bufferView=self.view(a.tobytes()), count=len(a),
                    type={1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[1 if a.ndim == 1 else a.shape[1]],
                    componentType={'f4': 5126, 'u1': 5121, 'u2': 5123, 'u4': 5125}[fmt])
        if bounds:
            item.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        return self.add('accessors', item)

    def rig(self, names, pivots, parent):
        xyz = vector(np.asarray(pivots, dtype='f4')) * .01
        root = self.doc['nodes'][0]
        matrices = np.tile(np.eye(4, dtype='f4'), (len(xyz), 1, 1))
        for i, (label, pos, ancestor) in enumerate(zip(names, xyz, parent)):
            t = pos - xyz[ancestor] if ancestor >= 0 else pos
            node = self.add('nodes', dict(name=label, translation=t.tolist()))
            p = self.doc['nodes'][ancestor+1] if ancestor >= 0 else root
            p.setdefault('children', []).append(node)
            matrices[i, 3, :3] = -pos
        self.add('skins', dict(inverseBindMatrices=self.field(matrices.reshape(-1, 16)),
                              joints=list(range(1, len(names)+1)), skeleton=1))

    def texture(self, file):
        if file in self.images:
            return dict(self.images[file])
        buf = self.view(Path(file).read_bytes())
        src = self.add('images', dict(bufferView=buf, mimeType='image/webp'))
        self.images[file] = {'index': self.add('textures', {'extensions': {'EXT_texture_webp': {'source': src}}})}
        return dict(self.images[file])

    def material(self, name, color, rough, tex=None, normal=None, metal=0, cut=0, strength=.27):
        surface = dict(baseColorFactor=[*color, 1.], metallicFactor=metal, roughnessFactor=rough)
        m = dict(name=name, pbrMetallicRoughness=surface, doubleSided=True)
        if tex:
            surface['baseColorTexture'] = self.texture(tex)
        if normal:
            m['normalTexture'] = dict(**self.texture(normal), scale=strength)
        if cut:
            m.update(alphaMode='MASK', alphaCutoff=cut)
        return self.add('materials', m)

    def mesh(self, name, data, material, *, selected=None, blend=()):
        tri = data['triangles']
        if selected is not None:
            tri = tri[selected[tri].all(1)]
        ids, ix = np.unique(tri.ravel(), return_inverse=True)
        joint, weight = best_four(data['bone'][ids], data['w'][ids])
        if not np.allclose(weight.sum(1), 1.):
            raise ValueError('Empty vertex weights for ' + name)
        attr = {
            'POSITION': self.field(vector(data['p'][ids]) * .01, bounds=True),
            'NORMAL': self.field(vector(data['n'][ids])),
            'JOINTS_0': self.field(joint, 'u2'),
            'WEIGHTS_0': self.field(weight)
        }
        if 'uv' in data:
            attr['TEXCOORD_0'] = self.field(data['uv'][ids])
        if 'pigment' in data:
            attr['COLOR_0'] = self.field(data['pigment'][ids])
        if 'weave' in data:
            attr['_WEAVE'] = self.field(data['weave'][ids])
        piece = dict(attributes=attr, material=material, indices=self.field(ix, 'u4' if len(ids)>65535 else 'u2'))
        info = dict(name=name, primitives=[piece])
        if blend:
            info.update(weights=[0.]*len(blend), extras={'targetNames': list(blend)})
            piece['targets'] = []
            for key in blend:
                pts, move = data['morphs'][key]
                lookup = np.zeros((max(pts.max(), data['indices'].max())+1, 3), 'f4')
                lookup[pts] = move
                delta = vector(lookup[data['indices'][ids]]) * .01
                piece['targets'].append(dict(POSITION=self.field(delta, bounds=True)))
        mesh = self.add('meshes', info)
        node = self.add('nodes', dict(name=name, mesh=mesh, skin=0))
        self.doc['nodes'][0]['children'].append(node)
        print(name, len(ids), 'vertices', len(tri), 'triangles')

    def save(self, file, extras):
        self.doc['nodes'][0]['extras'] = extras
        self.binary.extend(b'\0' * (-len(self.binary) % 4))
        self.doc['buffers'] = [dict(byteLength=len(self.binary))]
        text = json.dumps(self.doc, separators=(',', ':')).encode('utf-8')
        text += b' ' * (-len(text) % 4)
        file.parent.mkdir(exist_ok=True, parents=True)
        with file.open('wb') as stream:
            stream.write(struct.pack('<4sIIII', b'glTF', 2, 28+len(text)+len(self.binary), len(text), 0x4e4f534a))
            stream.write(text)
            stream.write(struct.pack('<I4s', len(self.binary), b'BIN\0'))
            stream.write(self.binary)
