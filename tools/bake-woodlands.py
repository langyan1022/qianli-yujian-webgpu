"""Offline forest colour/coverage bake. Blender 5.2+, no network access.

blender -b --factory-startup -P tools/bake-woodlands.py -- SOURCE OUT alder
Source layout is described in public/assets/woodlands/SOURCE.md.
"""
from pathlib import Path
import json
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

DATA = {
    # source, glTF mesh, diffuse and optional cut-out texture by material
    "alder": ("tree_small_02", 0, {0: "branch_diff", 1: "leaves_diff leaves_alpha", 2: "Diffuse"}),
    "grove": ("island_tree_01", 0, {0: "Diffuse", 1: "leaves_diff leaves_alpha", 2: "branches_diff"}),
    "fir": ("fir_tree_01", 2, {0: "bark_diff", 2: "twig_diff twig_alpha", 3: "bark_diff", 5: "trunk_c_diff"}),
    "pine": ("pine_sapling_medium", 2, {0: "bark_diff", 1: "twig_diff twig_alpha", 2: "bark_diff"}),
    "thicket": ("shrub_02", 0, {0: "Diffuse Alpha"}),
}

def shader(folder, channels):
    mat = bpy.data.materials.new(channels)
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()

    def texture(name, linear=False):
        path = next(f for f in (folder / (name + ext) for ext in (".png", ".jpg")) if f.is_file())
        t = nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(str(path), check_existing=True)
        t.image.alpha_mode = "CHANNEL_PACKED"
        if linear:
            t.image.colorspace_settings.name = "Non-Color"
        return t.outputs["Color"]

    diffuse, *alpha = channels.split()
    emit = nodes.new("ShaderNodeEmission")
    tint = nodes.new("ShaderNodeMixRGB")
    tint.blend_type = 'MULTIPLY'
    tint.inputs[0].default_value = .63
    ao = nodes.new("ShaderNodeAmbientOcclusion")
    ao.inputs["Distance"].default_value = .85
    ao.samples = 3
    links.new(texture(diffuse), tint.inputs[1])
    links.new(ao.outputs["AO"], tint.inputs[2])
    links.new(tint.outputs[0], emit.inputs["Color"])
    ray = emit.outputs[0]
    if alpha:
        cut = nodes.new("ShaderNodeMath")
        cut.operation = 'GREATER_THAN'
        cut.inputs[1].default_value = .4
        links.new(texture(alpha[0], True), cut.inputs[0])
        blend = nodes.new("ShaderNodeMixShader")
        links.new(cut.outputs[0], blend.inputs[0])
        links.new(nodes.new("ShaderNodeBsdfTransparent").outputs[0], blend.inputs[1])
        links.new(ray, blend.inputs[2])
        ray = blend.outputs[0]
    links.new(ray, nodes.new("ShaderNodeOutputMaterial").inputs["Surface"])
    return mat

def source_mesh(folder, name, index, surfaces, only=None):
    # Read just one selected tree. Some source files contain >7M triangles,
    # most belonging to different trees. Never import scripts or extensions.
    doc = json.loads((folder / (name + ".gltf")).read_text(encoding="utf-8"))
    buf = np.memmap(folder / (name + ".bin"), mode='r', dtype='u1')

    def read(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        offset = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        dtype = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        assert v.get('byteStride', n*np.dtype(dtype).itemsize) == n*np.dtype(dtype).itemsize
        return np.frombuffer(buf, dtype=dtype, count=a['count']*n, offset=offset).reshape((-1, n))

    bounds = []
    for primitive in doc['meshes'][index]['primitives']:
        if only is not None and primitive["material"] not in only:
            continue
        attrs = primitive['attributes']
        xyz = read(attrs['POSITION'])[:, [0, 2, 1]].copy()
        xyz[:, 1] *= -1
        assert np.isfinite(xyz).all()
        ids = read(primitive['indices']).ravel().astype(np.int32)
        assert ids.max() < len(xyz) and len(ids) % 3 == 0
        count = len(ids)//3
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(len(xyz))
        mesh.vertices.foreach_set('co', np.ascontiguousarray(xyz).ravel())
        mesh.loops.add(len(ids))
        mesh.loops.foreach_set('vertex_index', ids)
        mesh.polygons.add(count)
        mesh.polygons.foreach_set('loop_start', np.arange(0, len(ids), 3, dtype='i4'))
        mesh.update(calc_edges=True)
        if 'TEXCOORD_0' in attrs:
            uv = read(attrs['TEXCOORD_0'])[ids].copy()
            uv[:, 1] = 1-uv[:, 1]
        else:
            uv = xyz[ids][:, [0, 2]] * .68
        assert np.isfinite(uv).all()
        mesh.uv_layers.new(name='UVMap').uv.foreach_set('vector', np.ascontiguousarray(uv).ravel())
        if surfaces is not None:
            mesh.materials.append(shader(folder, surfaces[primitive['material']]))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        bounds.extend([xyz.min(axis=0), xyz.max(axis=0)])
        print("part", obj.name, len(xyz), count, primitive['material'], flush=True)
    return np.min(bounds, axis=0), np.max(bounds, axis=0)

def bake(source, out, species):
    # Only run in a fresh background process, never replace an interactive file.
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError("Run in an empty factory background job")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(os.getenv("TREE_SAMPLES", 12))
    scene.cycles.use_denoising = False
    scene.cycles.transparent_max_bounces = 24
    scene.cycles.max_bounces = 1
    scene.cycles.use_adaptive_sampling = True
    scene.render.use_persistent_data = True
    pref = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX','CUDA','HIP','ONEAPI'):
        try:
            pref.compute_device_type = backend
            pref.refresh_devices()
            if any(d.type==backend for d in pref.devices):
                for d in pref.devices:
                    d.use = d.type==backend
                scene.cycles.device = 'GPU'
                break
        except (TypeError, RuntimeError):
            continue
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'Standard'
    camera = bpy.data.objects.new('Orthographic', bpy.data.cameras.new('Ortho'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type='ORTHO'
    asset, index, maps = DATA[species]
    lo,hi = source_mesh(source / asset, asset, index, maps)
    center = Vector((lo+hi)*.5)
    size = float(max(hi-lo)) * 1.055
    camera.data.ortho_scale = size
    scene.render.resolution_x = scene.render.resolution_y = int(os.getenv("TREE_SIZE", 768))
    out.mkdir(parents=True, exist_ok=True)
    bounds = dict(size=size,low=lo.tolist(),high=hi.tolist(),center=list(center))
    print("tree",species, json.dumps(bounds), flush=True)
    (out/(species+'.json')).write_text(json.dumps(bounds),encoding="utf-8")
    for i,offset in enumerate([(0,-1,0),(1,0,0),(0,0,1)]):
        camera.location = center + Vector(offset)*size*2
        camera.rotation_euler = (center-camera.location).to_track_quat('-Z','Y').to_euler() if i<2 else (0,0,0)
        scene.render.filepath = str(out / (species+str(i)+'.png'))
        bpy.context.view_layer.update()
        assert 'FINISHED' in bpy.ops.render.render(write_still=True)
        assert Path(scene.render.filepath).stat().st_size > 1000

if __name__ == '__main__':
    src, dest, kind = sys.argv[sys.argv.index('--')+1:]
    bake(Path(src),Path(dest),kind)
