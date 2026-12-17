"""Shared Blender mesh extraction and atlas-preserving export helpers."""
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

folder = Path.cwd() / "public/assets/statues"


def components(bm):
    remaining = set(bm.verts)
    while remaining:
        group = [remaining.pop()]
        for v in group:
            for edge in v.link_edges:
                other = edge.other_vert(v)
                if other in remaining:
                    remaining.remove(other)
                    group.append(other)
        yield group


def area(pts):
    a, b, c = pts
    return (b - a).cross(c - a)


def fix_collapsed_faces(bm, threshold):
    # A handful of UV corners became collinear in the original Draco
    # file. Only move the affected loops, well within a single texel.
    uv = bm.loops.layers.uv.active
    repaired = 0
    for face in bm.faces:
        pts = [l[uv].uv.copy() for l in face.loops]
        if abs(area(pts)) > threshold:
            continue
        k = max(range(3), key=lambda j: (pts[j] - pts[j - 1]).length)
        if (pts[k] - pts[k - 1]).length < 1e-7:
            pts[0].x += .000049
            pts[1].y += .000049
        else:
            d = (pts[k] - pts[k - 1]).normalized()
            pts[(k + 1) % 3] += Vector((-d.y, d.x)) * .000043
        for loop, xy in zip(face.loops, pts):
            loop[uv].uv = xy
        repaired += 1
    return repaired


def isolate(source, name, select, *, turn=0, clean=None, threshold=1e-11):
    if not bpy.app.background:
        raise RuntimeError("Use a fresh background Blender process")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if bpy.ops.import_scene.gltf(filepath=str(source)) != {"FINISHED"}:
        raise RuntimeError(source)
    bpy.context.view_layer.update()
    ob, = (o for o in bpy.context.scene.objects if o.type == "MESH")
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.transform(ob.matrix_world)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=.0000112)
    part = select(list(components(bm)))
    xyz = np.array([v.co[:] for v in part])
    a, b = xyz.min(0), xyz.max(0)
    origin = Vector(((a[0]+b[0])*.5, (a[1]+b[1])*.5, a[2]))
    keep = set(part)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in keep], context="VERTS")
    bm.transform(Matrix.Scale(1/(b[2]-a[2]), 4) @ Matrix.Rotation(turn, 4, "Z") @ Matrix.Translation(-origin))
    if clean:
        clean(bm)
    print("Repaired UVs", fix_collapsed_faces(bm, threshold))
    bm.normal_update()
    assert all(e.is_manifold and e.is_contiguous for e in bm.edges)
    assert all(f.calc_area() > 1e-10 for f in bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    ob.matrix_world = Matrix.Identity(4)
    ob.name = name
    ob.data.name = name + "Mesh"
    normals = ob.data.attributes.get("custom_normal")
    if normals is not None:
        ob.data.attributes.remove(normals)
    for f in ob.data.polygons:
        f.use_smooth = True
    bpy.context.view_layer.update()
    return ob


def export_geometry(ob, target, atlas, *, position=17, uv=19):
    # Share the intact altar's base colour, metallic and normal maps in
    # the game. Only geometry, normals and the original UVs are stored.
    ob.data.materials.clear()
    ob.data.materials.append(bpy.data.materials.new(atlas))
    result = bpy.ops.export_scene.gltf(
        filepath=str(target), export_format="GLB", export_yup=True,
        export_normals=True, export_texcoords=True, export_animations=False,
        export_draco_mesh_compression_enable=True,
        export_draco_position_quantization=position, export_draco_normal_quantization=14,
        export_draco_texcoord_quantization=uv,
    )
    if result != {"FINISHED"} or not target.stat().st_size:
        raise RuntimeError(f"Geometry export failed for {target}")
    print(target.name, target.stat().st_size, len(ob.data.polygons), ob.dimensions[:])
