"""Generate the game's original peach and leafy twig cutouts in Blender.

blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
    -P tools/bake-orchard.py -- out/sprays.png
Each square is one branch bent out of plane. Its attachment is at (0.5, 0.05).
The left-to-right views are different plants, not rotations of a billboard.
"""
from math import cos, pi, sin, tau
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector


def linear(hex_value):
    return Vector([((hex_value >> n & 255) / 255) ** 2.2 for n in (16, 8, 0)])


class Plant:
    def __init__(self, index):
        self.index = index
        self.origin = Vector((index % 4 - 1.5, index // 4 - .95, 0))
        self.p = []
        self.colors = []
        self.faces = []
        self.random = Random(83 + index * 31).uniform
        self.flowers = index < 4
        self.light = linear([0xf8d4d6, 0xffe8e2, 0xffbabe, 0xfff6fa][index % 4])
        self.dew = linear([0xc75071, 0xe48489, 0xd84569, 0xe08d97][index % 4])
        self.deep = linear([0x4f692d, 0x325632, 0x3b5424, 0x365538][index % 4])
        self.tip = linear([0xabb351, 0x86a853, 0x9ab944, 0xa0b978][index % 4])

    def vertex(self, point, color):
        self.p.append(point)
        self.colors.append((*color, 1))

    def grid(self, start, rows, cols):
        for row in range(rows - 1):
            for col in range(cols - 1):
                v = start + row * cols + col
                self.faces.append((v, v + 1, v + cols + 1, v + cols))

    def span(self, a, b, radii, dark=0x473227, pale=0x8e6841, count=4):
        d = (b - a).normalized()
        x = d.orthogonal().normalized()
        y = d.cross(x)
        start = len(self.p)
        for origin, radius, shade in zip((a, b), radii, (dark, pale)):
            for i in range(count):
                t = tau * i / count
                self.vertex(origin + (x * cos(t) + y * sin(t)) * radius, linear(shade) * (.82 + .15 * sin(t)))
        for i in range(count):
            v = start + i
            w = start + (i + 1) % count
            self.faces.append((v, w, w + count, v + count))

    def leaf(self, center, angle, length, tilt):
        r = self.random
        along = Vector((cos(angle), sin(angle), r(-.62, .72))).normalized()
        cross = Vector((-sin(angle), cos(angle), tilt)).normalized()
        normal = along.cross(cross).normalized()
        bend, curl = r(-.17, .15), r(.08, .4)
        wd = length * (r(.107, .15) if self.flowers else r(.181, .257))
        intensity = r(.76, 1.06)
        start = len(self.p)
        for i in range(10):
            t = i / 9
            w = (.012 + sin(pi * t) ** .84) * (1.16 - t * .31) * wd
            stem = center + length * (along * t + t * t * bend * cross - (t * t - .42 * t) * curl * normal)
            color = self.deep.lerp(self.tip, min(1, t * .72 + .28 * center.y))
            for j, u in enumerate((-1, -.08, .0, .08, 1)):
                v = stem + cross * (w * u) + normal * (w * abs(u) * (.21 + .15 * cos(t * 5)))
                k = 1 + abs(u) * .16 if j != 2 else (1.6 - .66 * t)
                self.vertex(v, color * (intensity * k * r(.95, 1.06)))
        self.grid(start, 10, 5)

    def blossom(self, center, radius, bud):
        r = self.random
        rot = r(.0, tau)
        n = Vector((cos(rot), sin(rot), r(.3, 2.14))).normalized()
        x = n.orthogonal().normalized()
        y = n.cross(x)
        for petal in range(5):
            theta = rot + tau * petal / 5 + r(-.16, .16)
            along = x * cos(theta) + y * sin(theta)
            across = x * sin(theta) - y * cos(theta)
            start = len(self.p)
            for t, width in ((.0, .025), (.32, .24), (.63, .425), (.86, .425), (1.0, .20)):
                for q in range(7):
                    k = q / 3 - 1
                    length = t - t * t * (.06 * abs(k) + (.08 if q == 3 else 0))
                    lift = .24 * k * k * t + .25 * t + .17 * t * t + .08 * k
                    if bud:
                        lift = 1.8 * t
                        length = sin(t * pi * .9) * .56
                        width *= .7
                    p = center + (along * length + across * (width * k) + n * lift) * radius
                    c = self.dew.lerp(self.light, min(t ** .57 * (1.45 if not bud else .4), 1))
                    self.vertex(p, c * (r(.9, 1.06) if t > .25 else .53))
            self.grid(start, 5, 7)
        if bud:
            return
        for i in range(11):
            a = i * 2.39996
            local = (x * cos(a) + y * sin(a)) * r(.09, .385)
            end = center + radius * (local + n * r(.34, .59))
            self.span(center, end, (radius * .024, radius * .016), 0xe76968, 0xffefc1, 3)
            self.span(end, end + n * radius * .09, (radius * .065, radius * .038), 0xe48823, 0xffd36e, 4)

    def twig(self, start, end, girth, steps=7):
        r = self.random
        d = end - start
        angle = Vector((1, 0)).angle_signed(d.xy) * -1
        current = start
        side = 1 if r(0, 1) < .5 else -1
        for i in range(1, steps + 1):
            t = i / steps
            p = start.lerp(end, t) + Vector((r(-.014, .014), .032 * sin(pi * t), r(-.03, .03)))
            self.span(current, p, (girth * (1.2 - .8 * t), girth * (1.04 - .81 * t)))
            side *= -1
            a = angle + side * r(.57, 1.44)
            if self.flowers:
                for k in range(1 + int(r(0, 1) > .4)):
                    roll = a + k * pi + r(-.3, .31)
                    anchor = p + Vector((cos(roll), sin(roll), r(-.25, .95))) * r(.021, .049)
                    self.span(p, anchor, (.0028, .0017), 0x994b38, 0x9e4733)
                    bud = r(0, 1) < .17
                    self.blossom(anchor, r(.015, .023) if bud else r(.026, .043), bud)
                if i % 3 == 0 or r(0, 1) > .85:
                    self.leaf(p, a + .6, r(.066, .128), r(-.62, .77))
            else:
                self.leaf(p, a, r(.117, .208), r(-.72, .72))
                if i % 2 == 0:
                    self.leaf(p, a - side * 2.18, r(.074, .165), r(-.8, .8))
            current = p

    def build(self):
        r = self.random
        p = Vector((0, 0, 0))
        drift = r(-.102, .115)
        count = (10 if self.index in (0, 3, 5, 7) else 7)
        for i in range(count):
            t = (i + 1) / count
            v = Vector((t * drift + .026 * sin(t * 6) + r(-.014, .014), t * .78, t * t * .16 + r(-.012, .012)))
            self.span(p, v, (.011 - .008 * t, .0098 - .008 * t))
            if t <= .92:
                side = (-1 if i % 2 == 0 else 1)
                extent = .222 + .17 * sin(t * pi * 1.2) + r(-.051, .035)
                end = Vector((side * extent + drift * t, t * .66 + r(.14, .305), r(-.141, .101)))
                self.twig(p.lerp(v, .6), end, .0055, 6 + (i % 3))
            else:
                self.twig(p, v + Vector((.045, .064, .012)), .0048, 5)
            p = v
        return self.to_mesh()

    def to_mesh(self):
        # Fit every variant inside its own gutter without moving the root.
        factor = min(.454 / max(abs(p.x) for p in self.p), .902 / max(p.y for p in self.p))
        mesh = bpy.data.meshes.new('branch')
        mesh.from_pydata([self.origin + p * factor for p in self.p], [], self.faces)
        mesh.update()
        if mesh.validate():
            raise ValueError('Invalid petal topology')
        attr = mesh.color_attributes.new('albedo', 'FLOAT_COLOR', 'POINT')
        attr.data.foreach_set('color', [c for rgba in self.colors for c in rgba])
        return mesh


def material():
    mat = bpy.data.materials.new('Petals and foliage')
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    nodes.clear()
    tint = nodes.new('ShaderNodeAttribute')
    tint.attribute_name = 'albedo'
    light = nodes.new('ShaderNodeVectorMath')
    light.operation = 'DOT_PRODUCT'
    links.new(nodes.new('ShaderNodeNewGeometry').outputs['Normal'], light.inputs[0])
    light.inputs[1].default_value = (-.42, .7, .47)
    remap = nodes.new('ShaderNodeMath')
    remap.operation = 'MULTIPLY_ADD'
    links.new(light.outputs[1], remap.inputs[0])
    remap.inputs[1].default_value = .35
    remap.inputs[2].default_value = .91
    ao = nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = .092
    ao.samples = 4
    mult = nodes.new('ShaderNodeMixRGB')
    mult.blend_type = 'MULTIPLY'
    mult.inputs[0].default_value = .66
    links.new(tint.outputs['Color'], mult.inputs[1])
    links.new(ao.outputs['AO'], mult.inputs[2])
    emit = nodes.new('ShaderNodeEmission')
    links.new(mult.outputs[0], emit.inputs['Color'])
    links.new(remap.outputs[0], emit.inputs['Strength'])
    links.new(emit.outputs[0], nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
    return mat


def main(path, plant_type=Plant):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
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
    camera.location = (0, 0, 3)
    camera.data.ortho_scale = 4.0
    scene.render.resolution_x = 3072
    scene.render.resolution_y = 1536
    mat = material()
    for i in range(8):
        mesh = plant_type(i).build()
        mesh.materials.append(mat)
        ob = bpy.data.objects.new('Spring shoot %d' % i, mesh)
        scene.collection.objects.link(ob)
        print(ob.name, len(mesh.vertices), len(mesh.polygons))
    scene.render.filepath = str(path.resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    main(Path(sys.argv[sys.argv.index('--') + 1]))
