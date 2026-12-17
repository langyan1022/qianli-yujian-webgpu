"""Prepare close-range understory, trunks and shoreline boulders.

Run in an empty factory Blender background process. See the asset manifest.
"""
import json
import os
from pathlib import Path
import runpy
import sys

import bmesh
import bpy
import numpy as np

forest = runpy.run_path(str(Path(__file__).with_name("bake-woodlands.py")))
source_mesh = forest["source_mesh"]
# Display name, source, mesh index, material number, target triangle count,
# texture atlas cell (top-left), number of cells along each side.
parts = [
    ("grove", "island_tree_01", 0, 0, 760, 2, 1),
    ("fir", "fir_tree_01", 2, 5, 395, 3, 1),
    ("pine", "pine_sapling_medium", 2, 0, 530, 6, 1),
    ("alder", "tree_small_02", 0, 2, 580, 7, 1),
    ("thicket", "shrub_02", 3, 0, 770, 8, 1),
    ("tuft", "grass_medium_01", 3, 0, 177, 9, 1),
    ("sprig", "grass_medium_01", 12, 0, 79, 9, 1),
    ("sedge", "grass_medium_02", 0, 0, 222, 10, 1),
    ("fern", "fern_02", 2, 0, 440, 11, 1),
    ("moss", "rock_moss_set_01", 0, 0, 445, 0, 2),
    ("stone", "rock_moss_set_01", 2, 0, 325, 0, 2),
    ("crag", "rock_moss_set_01", 4, 0, 513, 0, 2),
]

def keep_stems(bm, name):
    """Choose rooted components before collapsing. Preserve alpha leaf cards."""
    pending = set(bm.verts)
    fans = []
    while pending:
        start = pending.pop()
        verts = [start]
        for v in verts:
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in pending:
                    pending.remove(w)
                    verts.append(w)
        fans.append(verts)
    if not fans:
        return
    def min_z(fan):
        return min(v.co.z for v in fan)
    floor = min(min_z(v) for v in fans)
    if name == "pine":
        keep = max(fans, key=lambda fan: max(v.co.z for v in fan) - min_z(fan))
        removed = [v for fan in fans if fan is not keep for v in fan]
    elif name in ("sedge", "sprig", "tuft"):
        removed = [v for fan in fans if min_z(fan) > floor + .022 for v in fan]
    else:
        return
    if removed:
        bmesh.ops.delete(bm, geom=removed, context="VERTS")

def rooted_foliage(ob):
    """Supply the thin woody twigs lost by a leaf-card LOD. Ground each blade."""
    from mathutils import Vector
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    uv = bm.loops.layers.uv.active
    pending = set(bm.verts)
    roots = []
    # Ascending initial vertex index makes the result deterministic.
    for v in list(bm.verts):
        if v not in pending:
            continue
        pending.remove(v)
        fan = [v]
        for point in fan:
            for edge in point.link_edges:
                w = edge.other_vert(point)
                if w in pending:
                    pending.remove(w)
                    fan.append(w)
        toe = min(fan, key=lambda w: w.co.z)
        if ob.name != "thicket":
            dz = toe.co.z
            for w in fan:
                w.co.z -= dz
            continue
        roots.append(toe)
    if roots:
        root = bm.verts.new((-.081, .074, -.021))
        forks = [root]
        for i, toe in enumerate(sorted(roots, key=lambda p: p.co.z)):
            p = toe.co
            # Join the lowest leaf to the nearest lower woody fork. One
            # tapered, three-sided segment per cluster, no roots in mid-air.
            start = min(forks, key=lambda v: (p - v.co).length + max(0., v.co.z - p.z + .05) * 1.4)
            branch = p - start.co
            if branch.length < .001:
                continue
            center = start.co.lerp(p, .27)
            radius = min(.009, .0037 + branch.length * .008, branch.length * .1)
            a = branch.orthogonal().normalized() * radius
            b = branch.normalized().cross(a)
            ring = [bm.verts.new(center + a), bm.verts.new(center - a*.5 + b*.866),
                    bm.verts.new(center - a*.5 - b*.866)]
            for j in range(3):
                s, t = ring[j], ring[(j+1) % 3]
                for tri in [(t, s, start), (s, t, toe)]:
                    f = bm.faces.new(tri)
                    for loop, coord in zip(f.loops, ((.87,.82),(.89,.82),(.88,.91))):
                        loop[uv].uv = coord
            forks.append(toe)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()

def cleanup(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00001)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=.000004)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-10], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    keep_stems(bm, ob.name)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()

def make_part(src, bake, item):
    label, name, index, slot, budget, tile, span = item
    before = set(bpy.context.scene.objects)
    low, high = source_mesh(src / name, name, index, None, {slot})
    (ob,) = set(bpy.context.scene.objects) - before
    ob.name = ob.data.name = label
    bpy.context.view_layer.objects.active = ob
    cleanup(ob)
    if len(ob.data.polygons) > budget:
        mod = ob.modifiers.new("Branch simplification", "DECIMATE")
        mod.ratio = budget / len(ob.data.polygons)
        mod.use_collapse_triangulate = True
        assert 'FINISHED' in bpy.ops.object.modifier_apply(modifier=mod.name)
        cleanup(ob)
    mesh = ob.data
    for face in mesh.polygons:
        face.use_smooth = True
    height = high[2] - low[2]
    if label in ("alder", "grove", "fir", "pine"):
        bounds = json.loads((bake / (label + ".json")).read_text(encoding="utf-8"))
        height = bounds["high"][2] - bounds["low"][2]
    off = 6 / 2048
    extent = span / 4 - off * 2
    u0, v0 = tile % 4 / 4 + off, 1 - (tile // 4 + span) / 4 + off
    layer = mesh.uv_layers.active.uv
    for loop in mesh.loops:
        edge = layer[loop.index]
        if label == "fir":
            # The original high-poly fir stem uses generated coordinates.
            x, y, z = mesh.vertices[loop.vertex_index].co
            edge.vector = (.5 + (x*.58 + y*.23), (z - low[2])/(high[2]-low[2]))
        elif label == "pine":
            edge.vector.x /= 3
            edge.vector.y /= 4.31
        u, v = edge.vector
        edge.vector = (u0 + max(0., min(1., u)) * extent,
                       v0 + max(0., min(1., v)) * extent)
    for point in mesh.vertices:
        if label in ("tuft", "sprig", "sedge", "fern", "thicket"):
            point.co.z -= low[2]
        elif label in ("moss", "stone", "crag"):
            point.co.z -= low[2] + height * .27
        point.co /= float(height)
    if label in ("tuft", "sedge", "sprig", "thicket"):
        rooted_foliage(ob)
    assert 0 < len(mesh.polygons) <= 3000, (label, len(mesh.polygons))
    mesh.update()
    return ob

def main(src, baked, dest):
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Run in an empty factory background job")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    audit = None
    if "BLENDER_SKILLS" in os.environ:
        for skill in ("asset-qa", "game-optimization"):
            sys.path.insert(0, str(Path(os.environ["BLENDER_SKILLS"]) / ("blender-" + skill) / "scripts"))
        import qa_check, mesh_stats
        audit = {}
    atlas = bpy.data.materials.new("Riverbank")
    nodes = atlas.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str((dest / "understory.webp").resolve()))
    bsdf = nodes.get("Principled BSDF")
    atlas.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    atlas.node_tree.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    for item in parts:
        ob = make_part(src, baked, item)
        ob.data.materials.append(atlas)
        bpy.context.view_layer.update()
        if audit is not None:
            q = qa_check.run(objects=[ob.name], profile="game", eps=.00005, tol=.0001)
            st = mesh_stats.run(objects=[ob.name], budget="web")
            audit[ob.name] = {"geometry": q, "web": st}
            print("qa", ob.name, len(ob.data.polygons), q["errors"][:3], q["warnings"][:2], flush=True)
    if audit:
        (baked / "understory-qa.json").write_text(json.dumps(audit, default=str), encoding="utf-8")
    dest.mkdir(parents=True, exist_ok=True)
    output = dest / "understory.glb"
    result = bpy.ops.export_scene.gltf(filepath=str(output.resolve()), export_format='GLB',
        export_cameras=False, export_materials='NONE', export_animations=False,
        export_skins=False, export_normals=True, export_yup=True, export_texcoords=True)
    assert 'FINISHED' in result and output.stat().st_size > 1000
    print(output, output.stat().st_size)

if __name__ == '__main__':
    main(*(Path(s) for s in sys.argv[sys.argv.index('--')+1:]))
