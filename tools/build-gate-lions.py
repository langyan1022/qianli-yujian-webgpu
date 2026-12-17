"""Author the two palace stone lions in metres. No source meshes required.

From the game folder use Blender in background mode with --factory-startup,
--python tools/build-gate-lions.py -- --out <directory>. Run the statue
index planner after installing the GLBs. X, forward, up in the drawings are
mapped to Blender X, -Y, Z. The head looks towards local +Z in Three.
"""
import argparse
import math
from math import cos, sin, pi, sqrt
from pathlib import Path
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector, Euler, noise, bvhtree

CROWN = 1.788


def power(x, p):
    return math.copysign(abs(x)**p, x)


class Block:
    def __init__(self):
        self.xyz = []
        self.faces = []

    def add(self, co):
        x, f, z = co
        idx = len(self.xyz)
        self.xyz.append((x, -f, z))
        return idx

    def link(self, rings, cap):
        for a, b in zip(rings, rings[1:]):
            for j in range(len(a)):
                self.faces.append((a[j-1], a[j], b[j], b[j-1]))
        if cap:
            self.faces += [tuple(reversed(rings[0])), tuple(rings[-1])]

    def egg(self, centre, size, roll=(0, 0, 0), p=1., n=20):
        # Section exponents let shoulders, nose and paws have planar ridges.
        c = Vector(centre)
        frame = Euler(roll).to_matrix()
        w, d, h = size
        bands = []
        for i in range(1, n//2):
            a = pi*(2*i/n-.5)
            r, z = power(cos(a), p), power(sin(a), p)
            bands.append([self.add(c + frame @ Vector((
                r*w*power(cos(2*pi*j/n), p),
                r*d*power(sin(2*pi*j/n), p), z*h))) for j in range(n)])
        self.link(bands, False)
        for s, edge in [(-1, bands[0]), (1, bands[-1])]:
            pole = self.add(c + frame @ Vector((0, 0, h*s)))
            for j in range(n):
                self.faces.append((edge[j-1], pole, edge[j]))

    def sweep(self, knots, aspect=1., n=10, sub=3, axis=(0, 0, 1)):
        # Parallel-transport a closed oval along a Catmull-Rom path.
        points = list(map(Vector, knots))
        curve = []
        for i in range(len(points)-1):
            a, b, c, d = points[max(0, i-1)], points[i], points[i+1], points[min(len(points)-1, i+2)]
            for k in range(sub):
                t = k/sub
                curve.append(.5*(2*b + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-3*c+d-a)*t*t*t))
        curve.append(points[-1])
        rings, u = [], Vector(axis)
        for j, loc in enumerate(curve):
            direct = (curve[min(len(curve)-1, j+1)]-curve[max(0, j-1)]).to_3d().normalized()
            if abs(direct.dot(u)) > .993:
                u = direct.orthogonal().normalized()
            v = direct.cross(u).normalized()
            u = v.cross(direct).normalized()
            rings.append([self.add(loc.to_3d() + max(.005, loc.w)*(
                u*(aspect*cos(2*pi*k/n)) + v*sin(2*pi*k/n))) for k in range(n)])
        self.link(rings, True)

    def object(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.xyz, [], self.faces)
        mesh.update()
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        ob = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        return ob


def body(m, side):
    egg, sweep = m.egg, m.sweep
    # Haunches, short-waisted chest and the ruff slope forwards.
    egg((0, -.377, .586), (.433, .457, .544), (.16, 0, 0), .93, 32)
    egg((0, -.504, .151), (.433, .285, .189), p=.777)
    egg((0, -.112, .892), (.392, .429, .609), (-.552, 0, 0), .91, 32)
    egg((0, .113, 1.181), (.473, .449, .586), (-.237, 0, 0), .91, 32)
    egg((0, .214, 1.493), (.457, .437, .428), (.115, 0, 0), .93, 32)
    for s in [-1, 1]:
        k = .029*s*side
        # Forelegs broaden into the chest and have narrow tendons at the wrist.
        sweep([(s*.308, .376+k, .134, .145), (s*.32, .334+k, .297, .143),
               (s*.334, .273, .625, .135), (s*.335, .177, .926, .212),
               (s*.297, .146, 1.238, .235), (s*.249, .146, 1.437, .144)],
              1.201, 22, 4, (0, 1, 0))
        egg((s*.316, .395+k, .218), (.149, .161, .14), (0, 0, -.105*s), .91)
        sweep([(s*.323, .506+k, .213, .041), (s*.371, .46, .387, .053),
               (s*.398, .39, .591, .042), (s*.416, .351, .819, .056),
               (s*.369, .361, 1.037, .095)], .9)
        egg((s*.326, .524+k, .128), (.209, .248, .153), (-.236, .031*s, -.141*s), .79, 22)
        for j in range(4):
            u = .107*(j-1.5)
            p = .737 + k - .044*(j-1.33)**2
            egg((s*(.332+u), p, .085), (.066, .141, .103), (-.162, 0, -.167*s), .842, 18)
            egg((s*(.346+u), p+.124, .046), (.046, .073, .056), (.214, 0, -.11*s), .83)
        # Folded hind legs, heel and three visible toes.
        egg((s*.361, -.37, .496), (.237, .383, .434), (-.339, .168*s, 0), .937, 28)
        egg((s*.362, -.497, .221), (.216, .305, .267), (-.195, 0, 0), .88)
        sweep([(s*.402, -.566, .186, .116), (s*.463, -.294, .154, .132),
               (s*.476, -.075, .129, .115)], .884)
        egg((s*.476, -.049, .092), (.173, .204, .132), (0, 0, .097*s), .825)
        for j in range(3):
            egg((s*(.419+.094*j), .106-.021*j, .071), (.058, .111, .094), p=.819)
        # The curled edge of the shoulder falls behind the foreleg.
        sweep([(s*.427, .102, 1.271, .112), (s*.48, -.035, 1.016, .076),
               (s*.452, -.155, .732, .061), (s*.528, -.242, .588, .058),
               (s*.561, -.442, .551, .024)], .9)
        sweep([(s*.436,-.312,.831,.018),(s*.56,-.382,.663,.041),
               (s*.584,-.459,.387,.033),(s*.602,-.392,.241,.03),
               (s*.62,-.234,.204,.023),(s*.578,-.23,.177,.029)])
    sweep([(0, -.576, .917, .081), (0, -.829, .787, .092),
           (side*.164, -.889, .478, .083), (side*.126, -.866, .225, .088),
           (-side*.141, -.816, .143, .104), (-side*.393, -.757, .207, .126),
           (-side*.5, -.673, .372, .101), (-side*.421, -.68, .316, .059)], sub=5)

def face(m, side):
    egg, sweep = m.egg, m.sweep
    open_mouth = side < 0
    egg((0, .357, CROWN), (.456, .438, .421), (-.093, 0, 0), .93, 34)
    egg((0, .481, 1.759), (.388, .334, .325), (-.133, 0, 0), .801, 30)
    egg((0, .639, 1.868), (.192, .24, .216), (.16, 0, 0), .912, 28)
    # Lower jaw: the two carvings differ in profile, not just the teeth.
    chin = 1.341 if open_mouth else 1.442
    sweep([(0, .442, 1.537, .263), (0, .633, chin+.116, .231),
           (0, .803, chin, .204), (0, .886, chin+.021, .163)],
          .619, 22, 4, (0, 0, 1))
    egg((0, .899, chin+.043), (.184, .128, .106), (.144, 0, 0), .913)
    if open_mouth:
        egg((0,.817,chin+.121),(.139,.181,.044),(.047,0,0),.793)
        for j in [-1.5,-.5,.5,1.5]:
            egg((j*.047,.944,1.593),(.021,.04,.031),p=.69)
    for s in [-1, 1]:
        # Jaw corners rise under the cheekbones.
        egg((s*.267, .595, 1.685), (.165, .201, .198), (.139, -.154*s, -.204*s), .862, 26)
        sweep([(s*.361,.68,1.72,.092),(s*.323,.763,1.649,.062),
               (s*.264,.78,chin+.176,.047),(s*.187,.856,chin+.078,.051),
               (s*.079,.977,chin+.061,.042)], .936, 14)
        # Whisker pads and lip. Leave the cleft under the nose open.
        egg((s*.134, .839, 1.694), (.163,.185,.121), (.105,.08*s,-.114*s), .905, 28)
        sweep([(s*.294,.732,1.663,.052),(s*.248,.883,1.63,.047),
               (s*.166,.968,1.615,.049),(s*.067,1.006,1.618,.037),
               (s*.006,1.016,1.682,.029)], .849, 14)
        if open_mouth:
            sweep([(s*.181,.924,1.63,.044),(s*.182,.949,1.552,.038),
                   (s*.181,.922,1.478,.011)], 1., 12, 5)
            sweep([(s*.125,.934,chin+.081,.031),(s*.139,.953,chin+.139,.029),
                   (s*.144,.968,chin+.191,.013)], n=12)
        # Round eyes nested between lower lids and a flame-shaped brow.
        egg((s*.211,.757,1.885),(.104,.102,.103),n=26)
        egg((s*.197,.854,1.888),(.056,.03,.061),n=20)
        sweep([(s*.108,.82,1.887,.028),(s*.167,.81,1.818,.031),
               (s*.241,.781,1.801,.027),(s*.317,.739,1.84,.033),
               (s*.371,.667,1.896,.018)],n=13)
        sweep([(s*.017,.814,1.971,.046),(s*.094,.838,1.96,.068),
               (s*.189,.794,2.003,.079),(s*.298,.725,2.007,.079),
               (s*.396,.622,2.042,.049),(s*.388,.496,2.121,.022)],.803,16)
        sweep([(s*.041,.79,1.986,.026),(s*.151,.741,2.065,.049),
               (s*.309,.593,2.103,.043),(s*.336,.527,2.068,.015)],.833,14)
        sweep([(s*.113,.79,1.775,.029),(s*.24,.773,1.725,.033),
               (s*.351,.707,1.774,.027),(s*.398,.64,1.821,.012)],.732,12)
        # Ears: turned forward with a rolled rim.
        egg((s*.426,.316,2.008),(.146,.115,.184),(-.37,s*.353,0),.922,24)
        sweep([(s*.399,.438,1.979,.053),(s*.426,.461,2.09,.064),
               (s*.518,.411,2.166,.054),(s*.586,.35,2.094,.048),
               (s*.564,.297,1.963,.036),(s*.506,.347,1.896,.055)],n=15)
        egg((s*.479,.428,2.017),(.042,.031,.064),(-.321,s*.333,0))
    # The upturned nose has two deep nostril rims.
    egg((0,.913,1.708),(.063,.092,.094),n=18)
    egg((0,.846,1.817),(.128,.128,.141),(.509,0,0),.871)
    egg((0,.974,1.791),(.139,.076,.078),(.019,0,0),.769,26)
    for s in [-1,1]:
        sweep([(0,1.041,1.768,.027),(s*.057,1.051,1.828,.038),
               (s*.119,1.032,1.834,.038),(s*.149,1.002,1.788,.036),
               (s*.117,1.038,1.769,.028)],n=12)

def mane(m, side):
    sweep, egg = m.sweep, m.egg
    # A low swept crest, then overlapping layers from poll to shoulder.
    for s in [-1, 1]:
        for j in range(3):
            x = s*(.049 + j*.121)
            drop = .021*j*j
            sweep([(x,.676-.037*j,2.047-drop,.064),
                   (x,.56,2.176-drop,.079),(x*.959,.305,2.242-drop,.087),
                   (x*.75,.178,2.207-drop,.055),(x*.626,.095,2.113-drop,.017)],1.,14,4)
    # The locks follow an elliptical half-cylinder around the cheeks.
    def frame(angle, level, push=0.):
        radius = .521 - .026*abs(level-1.71) - max(0,level-1.891)*.676 + push
        return Vector((radius*sin(angle), .236 + (level-1.71)*.283 - radius*cos(angle), level))

    for j in range(4):
        count = [11,13,13,11][j]
        for i in range(count):
            a = 3.862*(i/(count-1)-.5)+.031*sin(j*1.202+i*3.866)
            h = 2.027-.216*j + .054*sin(a*3-j) - .048*cos(a)
            if abs(a)>1.52 and j==0:
                continue
            normal = Vector((sin(a),-cos(a),0))
            right = Vector((cos(a),sin(a),0))
            loc = frame(a,h)
            egg(loc, (.144,.126,.188), (.219,0,a), .969,16)
            if side<0:
                # Low continuous spirals carved over each lock.
                trace=[]
                for k in range(15):
                    t=k/14
                    phase=(-.381 + 2.452*t)*pi
                    r=.151*(1-.813*t)
                    p = loc + right*(cos(phase)*r) + normal*(.094+.051*sin(t*pi*.811))
                    p.z += r*sin(phase)
                    trace.append((*p, .062-.029*t))
                sweep(trace, n=9, sub=2)
            else:
                for k in [-1,0,1]:
                    sign = 1 if a>0 else -1
                    trace=[]
                    for t in [0,.25,.55,.83,1]:
                        w = a+k*.103 + (t-.33)*sign*.286
                        p=frame(w,h+.193-.427*t,.024+sin(pi*t)*(.109-.026*abs(k)))
                        trace.append((*p,.014+sin(pi*t)*(.063-abs(k)*.016)))
                    sweep(trace,n=10)
    for s in [-1,1]:
        egg((s*.377,.437,1.677),(.161,.196,.255),n=22)
        for j in range(3):
            f=.448+.039*j
            sweep([(s*.309,f+.179,1.867-j*.103,.051),
                   (s*.396,f+.14,1.774-j*.116,.081),
                   (s*.502,f+.074,1.755-j*.147,.066),
                   (s*.576,f-.036,1.779-j*.164,.049),
                   (s*.597,f-.174,1.729-j*.202,.023)], .861,12)
        for j in range(3):
            x=s*(.091+.116*j)
            sweep([(x,.691,1.515,.071),(x,.682,1.364,.088),
                   (x*1.23,.634,1.22+.052*j,.058),(x*1.46,.556,1.111+.058*j,.017)],.834,12)

def collar(m, side):
    egg, sweep = m.egg, m.sweep

    def braid(t, outward=0., h=0., r=.026):
        return ((.552+outward)*sin(t), .071+(.418+outward)*cos(t),
                1.166-.203*cos(t)+h, r)

    sweep([braid(pi*k/24, 0, 0, .083) for k in range(-17,18)],1.106,12,2)
    for sign in [-1,1]:
        sweep([braid(pi*k/24, .062, .07*sign, .027) for k in range(-17,18)],sub=2)
        trace=[]
        for i in range(93):
            t=(i-46)*.041
            trace.append(braid(t,.078+.009*sin(t*20)*sign,.034*cos(t*20)*sign,.022))
        sweep(trace,sub=2)
    for j in range(-6,7):
        if j==0:
            continue
        p=braid(j*.231,.052,-.118)
        x,f,z=p[:3]
        egg((x,f,z),(.047,.036,.071),(0,.118*j,-j*.23),.911,14)
    egg((0,.588,.896),(.047,.039,.098),p=.887)
    egg((0,.509,.791),(.144,.117,.149),p=.948,n=30)
    egg((0,.489,.786),(.105,.161,.108),n=20)
    sweep([(.141*sin(pi*k/16),.51+.115*cos(pi*k/16),.789,.02)
           for k in range(-14,15)],sub=2)
    for s in [-1,1]:
        sweep([(s*.145,.551,.917,.049),(s*.172,.531,.765,.037),
               (s*.129,.47,.651,.037),(s*.083,.393,.599,.023)],sub=3)
        sweep([(s*.099,.613,.749,.014),(s*.017,.629,.727,.015),
               (s*.016,.618,.718,.012),(0,.593,.706,.013)])
    egg((0,.49,.573),(.043,.083,.132),(.136,0,0),n=16)
    sweep([(0,.524,.699,.047),(0,.473,.544,.064),(0,.431,.394,.036),
           (0,.387,.323,.016)],sub=3)

def apply(ob, modifier):
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def carve(side, voxel=.0077):
    m = Block()
    body(m, side)
    face(m, side)
    mane(m, side)
    collar(m, side)
    ob = m.object("BianLion" + ("Curl" if side < 0 else "Flow"))
    ob.data.remesh_voxel_size = voxel
    ob.data.use_remesh_preserve_volume = True
    bpy.ops.object.voxel_remesh()
    soft = ob.modifiers.new("Rounded chisel marks", "SMOOTH")
    soft.factor, soft.iterations = .73, 4
    apply(ob, soft)
    mesh = ob.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    # Keep the outer stone and discard any bubbles caught inside a lock.
    for v in bm.verts:
        v.tag = False
    queue = [max(bm.verts, key=lambda v: v.co.z)]
    queue[0].tag = True
    for v in queue:
        for e in v.link_edges:
            q = e.other_vert(v)
            if not q.tag:
                q.tag = True
                queue.append(q)
    scrap = [v for v in bm.verts if not v.tag]
    if scrap:
        bmesh.ops.delete(bm, geom=scrap, context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.000151)
    bm.to_mesh(mesh)
    bm.free()
    mat = bpy.data.materials.new('Weathered pale limestone')
    mat.roughness = .864
    mesh.materials.append(mat)
    bed(mesh)
    return ob


def bed(mesh):
    # Cut the paws and seat to a common low plane without a zero-area fan.
    p = np.empty(len(mesh.vertices)*3, dtype='f')
    mesh.vertices.foreach_get('co', p)
    z = p[2::3]
    if min(z) < -.01:
        low, threshold = np.min(z), .137
        z[:] = np.where(z < threshold, threshold*((z-low)/(threshold-low))**1.52, z)
    z -= np.min(z)
    mesh.vertices.foreach_set('co', p)
    mesh.update()


def chart(ob):
    # The finish uses a 3D stone projection in game. Keep an unwrapped
    # chart on the export as well for hand retouching and simplification.
    mode = bpy.ops.object.mode_set
    mode(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.18, island_margin=.0012, area_weight=.38)
    mode(mode='OBJECT')


def simplify(ob, budget):
    dec = ob.modifiers.new("Street mesh", "DECIMATE")
    dec.ratio = min(1, budget / sum(len(f.vertices)-2 for f in ob.data.polygons))
    dec.use_collapse_triangulate = True
    apply(ob, dec)
    mesh = ob.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.00035)
    bmesh.ops.dissolve_degenerate(bm, edges=list(bm.edges), dist=.000146)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', np.ones(len(mesh.polygons), dtype=bool))
    bed(mesh)
    chart(ob)
    if len(mesh.vertices) >= 65536 or not len(mesh.polygons):
        raise RuntimeError("Unexpected size of carved stone")
    return ob


def weather(mesh):
    # Small pockets below the brow and under the locks collect more
    # staining. Measure occlusion in a cosine-weighted hemisphere.
    verts = mesh.vertices
    corners = [tuple(f.vertices) for f in mesh.polygons]
    tree = bvhtree.BVHTree.FromPolygons([v.co for v in verts], corners, all_triangles=True)
    rays = []
    for k in range(13):
        r, a = sqrt((k+.5)/13), k*2.399963
        rays.append(Vector((r*cos(a), r*sin(a), sqrt(1-r*r))))
    shade = np.zeros(len(verts))
    for v in verts:
        n = v.normal
        position = v.co+n*.0025
        rot = n.to_track_quat('Z', 'Y')
        for ray in rays:
            d = tree.ray_cast(position, rot @ ray, .327)[3]
            if d is not None:
                shade[v.index] += 1 - d/.327
    shade /= len(rays)
    edges = np.array([e.vertices[:] for e in mesh.edges], dtype=int)
    a, b = edges.T
    count = np.bincount(edges.flatten(), minlength=len(verts)).clip(min=1)
    for j in range(3):
        adjacent = (np.bincount(a, shade[b], len(verts)) + np.bincount(b, shade[a], len(verts))) / count
        shade = .461*shade+.539*adjacent
    paint = mesh.color_attributes.new(name='Limestone', type='FLOAT_COLOR', domain='POINT')
    mesh.color_attributes.active_color = paint
    for v in verts:
        x, y, z = v.co
        sediment = min(1, max(0, (.349-z)/.297))
        streak = noise.noise(Vector((x*5, y*5, z*1.3)), noise_basis='PERLIN_ORIGINAL')
        pit = noise.noise(v.co*17, noise_basis='PERLIN_ORIGINAL')
        flute = noise.noise(v.co*2.9, noise_basis='PERLIN_ORIGINAL')
        tone = (1-.84*shade[v.index])*(1+.149*streak+.116*flute+.118*pit)
        eye = ((abs(x)-.197)/.054)**2 + ((z-1.889)/.059)**2
        if eye < 1 and y < -.849:
            tone *= .377+.389*eye
        if y < -.97 and abs(x)<.142 and 1.78 < z < 1.809:
            tone *= .753
        tone *= 1-.396*sediment
        paint.data[v.index].color = (.361*tone*(1-.158*sediment), .313*tone,
                                     .231*tone*(1+.069*streak), 1.)


def write_stone(ob, out):
    result = bpy.ops.export_scene.gltf(
        filepath=str(out), export_format='GLB', use_selection=True,
        export_normals=True, export_texcoords=True, export_yup=True,
        export_vertex_color='ACTIVE', export_animations=False,
        export_draco_mesh_compression_enable=True,
        export_draco_position_quantization=15, export_draco_normal_quantization=13,
        export_draco_color_quantization=9, export_draco_texcoord_quantization=16)
    if result != {'FINISHED'}:
        raise RuntimeError('GLB export failed')
    print(out.name, len(ob.data.vertices), len(ob.data.polygons), out.stat().st_size)


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--out', required=True, type=Path)
    opts = args.parse_args(sys.argv[sys.argv.index('--')+1:])
    opts.out.mkdir(parents=True, exist_ok=True)
    for s, key in [(-1, "curl"), (1, "flow")]:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        lion = simplify(carve(s), 68400)
        weather(lion.data)
        write_stone(lion, opts.out / ("statue-gate-lion-" + key + ".glb"))
