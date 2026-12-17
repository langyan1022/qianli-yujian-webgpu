"""Close tree LODs matched to the same poses as distant baked canopies.

Run in a factory Blender background session. Arguments after -- are the
download, bake and destination directories used by prepare-understory.py.
"""
import json
import os
from math import tau, sin, cos
from pathlib import Path
from random import Random
import runpy
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

floor = runpy.run_path(str(Path(__file__).with_name("prepare-understory.py")))
# stem material, leaf material, bark triangles, leaf clusters, shoot length
species = {
    "grove": (0, 1, 3300, 569, .079),
    "fir": (5, 2, 2760, 264, .074),
    "pine": (0, 1, 2420, 374, .080),
    "alder": (2, 1, 3280, 438, .074),
}


def cloud(folder, name, index, slot, height, limit):
    """Sample actual leaf positions without importing a million separate leaves."""
    doc = json.loads((folder / (name + ".gltf")).read_text(encoding="utf-8"))
    leaf = next(p for p in doc["meshes"][index]["primitives"] if p["material"] == slot)
    a = doc["accessors"][leaf["attributes"]["POSITION"]]
    view = doc["bufferViews"][a["bufferView"]]
    assert a["componentType"] == 5126 and view.get("byteStride", 12) == 12
    offset = view.get("byteOffset", 0) + a.get("byteOffset", 0)
    raw = np.memmap(folder / (name + ".bin"), mode="r", dtype="<f4",
                    offset=offset, shape=(a["count"], 3))
    stride = max(1, len(raw)//38000)
    p = raw[::stride, [0, 2, 1]].astype(np.float32)/height
    p[:, 1] *= -1
    assert np.isfinite(p).all()
    # Split by spatial density, with a single centroid per occupied box.
    lo, hi = .01, .22
    for _ in range(12):
        size = .5 * (lo + hi)
        key = (np.floor((p + .97) / size).astype(np.int32) @ [65536, 256, 1])
        _, ids, count = np.unique(key, return_inverse=True, return_counts=True)
        if len(count) > limit:
            lo = size
        else:
            hi = size
    return np.column_stack([np.bincount(ids, weights=p[:, i]) / count for i in range(3)])


def make_stem(src, label, name, index, slot, height, budget):
    before = set(bpy.context.scene.objects)
    floor['source_mesh'](src / name, name, index, None, {slot})
    (ob,) = set(bpy.context.scene.objects) - before
    ob.name = label
    bpy.context.view_layer.objects.active = ob
    floor["cleanup"](ob)
    n = len(ob.data.polygons)
    if n > budget:
        mod = ob.modifiers.new("Preserve structural forks", "DECIMATE")
        mod.ratio = budget / n
        mod.use_collapse_triangulate = True
        assert 'FINISHED' in bpy.ops.object.modifier_apply(modifier=mod.name)
        floor["cleanup"](ob)
    for v in ob.data.vertices:
        v.co /= float(height)
    ob.data.update()
    return ob


class Geometry:
    def __init__(self):
        self.p, self.faces, self.uv = [], [], []

    def build(self, name, smooth):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.p, [], self.faces)
        me.update()
        if me.validate():
            raise ValueError("Invalid faces: " + name)
        layer = me.uv_layers.new(name="UVMap").uv
        layer.foreach_set("vector", np.ascontiguousarray(self.uv,dtype="f4").ravel())
        for f in me.polygons:
            f.use_smooth = smooth
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    def trunk(self, mesh):
        self.p = [v.co.copy() for v in mesh.vertices]
        for f in mesh.polygons:
            self.faces.append(tuple(f.vertices))
            nx, ny, nz = map(abs, f.normal)
            u, v = (0, 1) if nz > max(nx,ny) else ((1, 2) if nx > ny else (0, 2))
            for i in f.vertices:
                p = self.p[i]
                self.uv.append((p[u]*6.17, p[v]*5.1))

    def fork(self, source, b, girth):
        # The first vertex is shared with the parent, the terminal vertex
        # doubles as a sprig anchor and can be reused by later forks.
        a = self.p[source]
        v = (b-a).normalized()
        u = v.orthogonal().normalized()
        w = v.cross(u)
        tip = len(self.p)
        self.p.append(b.copy())
        center = a.lerp(b,.29)
        ring = len(self.p)
        for i in range(3):
            k = i*tau/3
            self.p.append(center + (u*cos(k) + w*sin(k))*girth)
        for i in range(3):
            j, k = ring+i, ring+(i+1)%3
            self.faces.extend(((k,j,source),(j,k,tip)))
            self.uv.extend(((.05,.19),(.135,.19),(.095,.1),(.135,.19),(.05,.19),(.087,.56)))
        return tip

    def shoot(self, base, forward, side, span, tile, curve):
        # Fold the whole twig halfway along its axis, with the heel anchored.
        k = len(self.p)
        start = tile % 4 / 4
        v = tile // 4 / 2
        bend = forward.cross(side)
        for t in (0., .51, 1.):
            p = base + (forward*t + bend*(curve*t*t))*span
            for sign in (-1, 1):
                self.p.append(p + side*(sign*span*.52))
        for j in (0,1):
            row = k+2*j
            self.faces.append((row,row+1,row+3,row+2))
            for x, y in ((0,j),(1,j),(1,j+1),(0,j+1)):
                self.uv.append((start + .002 + .246*x, v+.021+.235*y))

def tree(src, bake, label, rank):
    trunk_slot, leaf_slot, budget, count, span = species[label]
    name, index, _ = floor["forest"]["DATA"][label]
    bounds = json.loads((bake / (label + ".json")).read_text(encoding="utf-8"))
    height = bounds["high"][2] - bounds["low"][2]
    points = cloud(src / name, name, index, leaf_slot, height, count)
    trunk = make_stem(src, label, name, index, trunk_slot, height, budget)
    bark, leaves = Geometry(), Geometry()
    bark.trunk(trunk.data)
    bpy.data.objects.remove(trunk, do_unlink=True)
    roots = KDTree(len(bark.p))
    for i, p in enumerate(bark.p):
        roots.insert(p, i)
    roots.balance()
    r = Random(1739 if rank == 1 else 891 + rank).uniform
    branches = []
    # Process close points first. Every new sprig can branch off the bole
    # or a previous shoot. Each fork therefore has a path to the ground.
    for xyz in sorted(points, key=lambda p: roots.find(p)[2]):
        p = Vector(xyz)
        origin, source, d = roots.find(p)
        if branches:
            fork = min(branches, key=lambda q: (bark.p[q]-p).length_squared)
            if (bark.p[fork]-p).length < d*.97:
                source = fork
                origin = bark.p[fork]
        a = p - origin
        if a.length < .002:
            continue
        direction = a.normalized()
        length = span * r(.74,1.195)
        distance = max(0., a.length - length*.39)
        root = origin + direction * distance
        if distance > .005:
            branches.append(bark.fork(source,root,min(.0042,.0012 + distance*.016)))
        else:
            root = origin
        for j in range(2 if rank in (0,3) and r(0,1)<.61 else 3):
            up = r(.09,.7) if rank in (0,3) else r(-.37,.22)
            forward = (direction + Vector((r(-.69,.73),r(-.73,.75),up))).normalized()
            angle = (j + r(-.33,.33))*tau/3
            ref = forward.orthogonal().normalized()
            side = ref*cos(angle) + forward.cross(ref)*sin(angle)
            tile = rank + (4 if r(0,1)>.47 else 0)
            leaves.shoot(root,forward,side,length*r(.83,1.24),tile,r(-.31,.34))
    return bark.build(label+"Bark", True), leaves.build(label+"Leaves",False)


def main(src, bake, dest):
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Run in an empty factory background job")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    audit = {}
    preview = []
    for image in (dest / "branchlets.webp", dest.parent / "surfaces/chinese_cedar_bark.webp"):
        mat = bpy.data.materials.new(image.stem)
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(image.resolve()))
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        mat.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
        preview.append(mat)
    if "BLENDER_SKILLS" in os.environ:
        for skill in ("asset-qa", "game-optimization"):
            sys.path.insert(0, str(Path(os.environ["BLENDER_SKILLS"]) / ("blender-" + skill) / "scripts"))
        import qa_check, mesh_stats
    for rank, name in enumerate(species):
        objects = tree(src, bake, name, rank)
        bpy.context.view_layer.update()
        for ob in objects:
            ob.data.materials.append(preview[int(ob.name.endswith("Bark"))])
            ob.data.calc_loop_triangles()
            print("Tree detail", ob.name, len(ob.data.loop_triangles))
            if "BLENDER_SKILLS" in os.environ:
                q = qa_check.run(objects=[ob.name], profile="game", eps=.00001, tol=.00001)
                st = mesh_stats.run(objects=[ob.name], budget="web")
                audit[ob.name] = {"geometry": q, "web": st}
                print("QA", ob.name, q["errors"][:2], q["warnings"][:1], flush=True)
    if audit:
        (bake / "forest-qa.json").write_text(json.dumps(audit, default=str), encoding="utf-8")
    dest.mkdir(parents=True, exist_ok=True)
    output = dest / "branches.glb"
    result = bpy.ops.export_scene.gltf(filepath=str(output.resolve()), export_format='GLB',
        export_cameras=False, export_materials='NONE', export_animations=False,
        export_skins=False, export_normals=True, export_yup=True, export_texcoords=True)
    assert 'FINISHED' in result and output.stat().st_size > 1000
    print(output,output.stat().st_size)


if __name__ == "__main__":
    main(*(Path(x) for x in sys.argv[sys.argv.index("--")+1:]))
