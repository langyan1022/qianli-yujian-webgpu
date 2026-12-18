"""Read the owner's Atelier exports without requiring Maya or a UE install.

The high resolution rig, payload and groom are inputs. Nothing is written back
to them. The web build contains a dressed, reduced draw palette, never an
editable body, private save, or dialogue history.
"""
from pathlib import Path
from struct import unpack_from
import numpy as np


class Reader:
    def __init__(self, path, magic):
        self.data = Path(path).read_bytes()
        if self.data[:4] != magic:
            raise ValueError(f'Unexpected format for {path}')
        self.off = 4

    def ints(self, n):
        values = unpack_from('<' + 'i' * n, self.data, self.off)
        self.off += n * 4
        return values

    def name(self, size):
        self.off += size
        return self.data[self.off-size:self.off].split(b'\0')[0].decode('utf-8')

    def block(self, *shape, fmt='<f4'):
        count = int(np.prod(shape))
        data = np.frombuffer(self.data, fmt, count, self.off)
        self.off += data.nbytes
        return data.reshape(shape)

    def end(self):
        if self.off != len(self.data):
            raise ValueError(f'Unexpected end offset {self.off} of {len(self.data)}')


def read_rig(path):
    r = Reader(path, b'FRG2')
    n, m, groups = r.ints(3)
    tag = r.name(32)
    height, *origin = r.block(4)
    if tag != 'AnMiaoyi175' or m != 64 or n != 1185 or abs(height - 175.) > .001:
        raise ValueError('Expected the complete 175 cm resident rig')
    names = [r.name(48) for _ in range(n)]
    parent = r.block(n, fmt='<i4')
    core = r.block(m, fmt='<i4')
    bind, ends, axes = r.block(n, 3), r.block(n, 3), r.block(n, 3, 3)
    links = {}
    for _ in range(groups):
        name = r.name(48)
        count, influence = r.ints(2)
        links[name] = (r.block(count + 1, fmt='<i4'), r.block(influence, fmt='<u2'), r.block(influence))
    r.end()
    return dict(names=names, parent=parent, core=core, bind=bind, ends=ends, axes=axes, links=links)


def read_parts(path):
    r = Reader(path, b'ANM2')
    n, forms, groups = r.ints(3)
    pivot, parent = r.block(n, 3), r.block(n, fmt='<i4')
    r.block(n, forms, 3)
    sections = {}
    for _ in range(groups):
        label, count, slots, channels = r.ints(4)
        point = r.block(count, 3)
        joint, weight = r.block(count, 8, fmt='u1'), r.block(count, 8)
        r.block(count, forms, 3)
        morphs = {}
        for _ in range(channels):
            channel, (rows,) = r.name(24), r.ints(1)
            morphs[channel] = r.block(rows, fmt='<i4'), r.block(rows, 3)
        for _ in range(slots):
            index, nv, ni = r.ints(3)
            ids = r.block(nv, fmt='<i4')
            normal = r.block(nv, 3)
            r.block(nv, 4)
            uv, mask = r.block(nv, 2), r.block(nv, 4, fmt='u1')
            faces = r.block(ni // 3, 3, fmt='<i4')
            sections[index] = dict(p=point[ids], indices=ids, n=normal, uv=uv,
                                   triangles=faces, bone=joint[ids], w=weight[ids], color=mask, morphs=morphs)
    r.end()
    return pivot, parent, sections


def read_groom(path):
    r = Reader(path, b'LOOM')
    m, n = r.ints(2)
    a = r.block(m, 2 + n * 4)[:, 2:].reshape(m, n, 4)
    r.end()
    return a
