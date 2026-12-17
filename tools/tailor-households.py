"""Build a single skinned mesh per villager with independent draped panels.

blender -b --factory-startup -P tools/tailor-households.py -- --out <folder>
Use --install to write the courtyard variants and update the human manifest.
The scanned cast is kept intact. Coordinates in this file are metres, -Y forward.
"""
import argparse
import json
import sys
from math import cos, sin, exp, asin, pi, tau
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import build_song_humans_blender as people
from courtyard_walk import adaptation
import porter_load
import liyuan_costume
import washe_costume

# width multiplier, jaw, shade of the undergarment, head dressing, weathering
HOUSEHOLDS = {
    'peasant-woman': (1.025, 1.00, (.24, .21, .18), 'tie', .56),
    'laborer':       (1.04, 1.09, (.18, .22, .21), 'wrap', .82),
    'porter':        (1.028, 1.136, (.132, .184, .194), 'wrap', .914),
    'woman':         (.975, .96, (.16, .26, .26), 'braid', .12),
    'woman-tan':     (.998, 1.06, (.31, .17, .15), 'knot', .37),
    'elder-woman':   (.96, .95, (.21, .17, .16), 'wrap', .75),
    'elder-matron':  (1.08, 1.10, (.17, .20, .23), 'knot', .50),
    'commoner':      (.985, .97, (.22, .20, .18), 'tie', .49),
}
# Separate court pack: a close-fitting writing cuff, a lined outer robe,
# a fitted cap or the lateral wings of a chamber official. These are
# separate from the outdoor scans in the city's general-purpose pack.
PALACE = {
    'copyist': (.96, .94, (.157, .24, .287), 'scholar_futou', .19),
    'reader': (1.024, 1.075, (.24, .274, .255), 'scholar_futou', .326),
    'registrar': (1.05, 1.13, (.135, .121, .131), 'winged_futou', .27),
}
STATURE = {'copyist': 1.735, 'reader': 1.763, 'registrar': 1.782}
HUMANS = ROOT / 'public/assets/humans'
SIDES = [(-1, '.R'), (1, '.L')]


def finish_atlas(cfg, rgba, height, rough, metal):
    """Hand-pieced linen, faded seams, skin, hair, underlinen, straw/cloth shoes."""
    # Match the tint of exposed wrists to the face before painting weave.
    # Protect the iris and its limbal edge from the wool and skin grading.
    rng = np.random.default_rng(1723)
    n = height.shape[0]//2
    half = n//2
    old = cfg['elder']
    noise = rng.standard_normal((n, n)).astype('f')
    faces = rgba[:n, :n, :3]
    faces[:] *= np.array([1.07, 1.14, 1.18]) * (1 + noise[..., None]*.016)
    complexion = faces[202:211, 140:149].mean(axis=(0,1))
    height[:n, :n] += .008*noise
    hair = rgba[n:, half:n, :3]
    hair[:] *= (1.65 if old else .47)
    if old:
        hair[:, ::4] *= 2.15
    # Independent warp and weft, including irregular thread width and
    # mottled dye. The phase stays deterministic on the two distances.
    v, u = np.mgrid[:n, :n]
    thread = np.cos(u*1.74 + .51*np.sin(v*.045))
    weave = thread * np.sin(v*1.35 + .17*np.sin(u*.6))
    weave += rng.normal(0, .56, (1, n)) + rng.normal(0, .47, (n, 1))
    dye = np.sin(u*.085 - v*.017)*np.sin(v*.135) + np.sin(v*.051 + u*.035)
    dye += .76*np.sin(u*.22 + v*.14 + 2*np.sin(v*.026))
    cloth = weave*.038 + dye*.020 + noise*.018
    for ys, xs in [(slice(None, n), slice(n, None)), (slice(n, None), slice(n, None))]:
        rgba[ys, xs, :3] *= (1 + cloth[..., None])
        height[ys, xs] += cloth*.54
        rough[ys, xs] = np.clip(.83 - cloth*.3, .53, .97)
        metal[ys, xs] = 0
    # Upper right subpatch of the secondary quadrant: rolled-up cuffs.
    # Lower right: the dark cloth of the shoes. A small patch next to
    # the head supplies wrist skin free of facial landmarks / brow colour.
    rgba[n+half:, n+half:, :3] *= .42
    y = slice(n+8, n+half-8)
    rgba[y, n+half:, :3] = np.array([.57, .417, .224]) * (1 + .088*weave[8:half-8, :half, None])
    rgba[n+half:, n:n+half, :3] *= .86
    rgba[n:n+half, n:n+half, :3] *= 1.37
    palm = slice(n-70, n)
    rgba[palm, palm, :3] = complexion * (1 + .025*noise[:70, :70, None])
    height[palm, palm] = .50 + noise[:70, :70]*.011
    rough[palm, palm] = .57
    if cfg.get('load'):
        porter_load.weave_atlas(rgba,height,rough,metal)
    if cfg.get('dance'):
        liyuan_costume.weave(cfg,rgba,height,rough,metal)
    if cfg.get('performer'):
        washe_costume.stitch(cfg,rgba,height,rough,metal)
    np.clip(rgba, 0, 1, out=rgba)


def saturate(x):
    return max(0., min(1., x))


def smooth(a, b, x):
    t = saturate((x-a)/(b-a))
    return t*t*(3 - 2*t)


def pair(one, two, frac):
    return {one: 1-frac, two: frac}


def bind(obj, get_weights):
    """Each component supplies its own support. Never search for nearby limbs."""
    by_name = {}
    for v in obj.data.vertices:
        weight = get_weights(v)
        assert len(weight) <= 4 and abs(sum(weight.values()) - 1) < 1e-5, (obj.name, weight)
        for key, w in weight.items():
            if w < 1e-6:
                continue
            if key not in by_name:
                by_name[key] = obj.vertex_groups.new(name=key)
            by_name[key].add([v.index], w, 'REPLACE')
    return obj


class Pieces:
    def __init__(self):
        self.pos, self.uv, self.col, self.weights, self.faces = [], [], [], [], []
        self.zones = dict(people.UV_ZONES, hand=(.443, .443, .05, .05))

    def tube(self, rings, n, zone, point, *, caps=True, reverse=False, edging=None, binding=None):
        # Ring seam uses a second loop UV, never duplicate the mesh vertex.
        first = len(self.pos)
        u0, v0, du, dv = self.zones[zone]
        def add_face(verts, tex):
            self.faces.append(verts[::-1] if reverse else verts)
            self.uv.extend((u0 + a*du, v0 + b*dv) for a, b in (tex[::-1] if reverse else tex))
        for j, ring in enumerate(rings):
            row = first+j*n
            if edging:
                u0, v0, du, dv = self.zones[edging.get(j, zone)]
            for i in range(n):
                co, weight, color = point(ring, i*tau/n, j)
                self.pos.append(co)
                self.weights.append(weight)
                self.col.append(color if isinstance(color, tuple) else (color,)*3)
                if j:
                    if binding:
                        u0, v0, du, dv = self.zones[binding.get(i,zone)]
                    p, q = row+i, row+(i+1)%n
                    u, w = i/n, (i+1)/n
                    v, t = (j-1)/(len(rings)-1), j/(len(rings)-1)
                    add_face((p-n, q-n, q, p), [(u, v), (w, v), (w, t), (u, t)])
            if caps and j in (0, len(rings)-1):
                seq = range(n) if j else reversed(range(n))
                face = [row+i for i in seq]
                add_face(face, [(.5+.43*cos(p*tau/n), .5+.43*sin(p*tau/n)) for p in face])

    def finish(self):
        mesh = bpy.data.meshes.new('Cut linen')
        mesh.from_pydata(self.pos, [], self.faces)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', [True]*len(mesh.polygons))
        mesh.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(self.uv, dtype='f').ravel())
        idx = np.empty(len(mesh.loops), dtype=np.int32)
        mesh.loops.foreach_get('vertex_index', idx)
        rgba = np.ones((len(idx), 4), dtype='f')
        rgba[:, :3] = np.array(self.col)[idx]
        cols = mesh.color_attributes.new(name='Col', type='BYTE_COLOR', domain='CORNER')
        cols.data.foreach_set('color', rgba.ravel())
        ob = bpy.data.objects.new('Garments', mesh)
        bpy.context.scene.collection.objects.link(ob)
        return bind(ob, lambda v: self.weights[v.index])

    def cord(self, pts, widths, zone, weight, color, n=10, aspect=1.):
        # Parallel transport along ties, strands and edge piping.
        frames = []
        ref = Vector((0., -1., .07))
        for j, p in enumerate(pts):
            d = (Vector(pts[min(j+1,len(pts)-1)])-Vector(pts[max(j-1,0)])).normalized()
            if abs(d.dot(ref)) > .98:
                ref = Vector((.7, .5, 0)).normalized()
            ref = (ref - d*d.dot(ref)).normalized()
            frames.append((Vector(p), ref, d.cross(ref)))
        def section(frame, a, j):
            p, e, f = frame
            pt = p + widths[j]*(e*cos(a)*aspect + f*sin(a))
            return pt, weight(pt), color*(.94+.06*cos(a))
        self.tube(frames, n, zone, section)


def measurements(cfg, hm):
    h, fem = cfg['height'], cfg['female']
    hip, waist = .496*h, .579*h
    neck = hm['neck_z']
    sh = neck - .065
    chest = sh - .112
    arms, legs = {}, {}
    for side, _ in SIDES:
        # Shoulder-elbow 18.2% of stature, elbow-wrist 15.4%.
        p = Vector((side*cfg['shoulder_w'], .006, sh))
        e = p + Vector((.053*side, .017, -.174*h))
        w = e + Vector((.021*side, -.064, -.149*h))
        arms[side] = (p, e, w)
        x = side*h*(.055 if fem else .058)
        legs[side] = (Vector((x, 0, hip)), Vector((x, -.021, .268*h)), Vector((x*1.09,.004,.085)))
    return dict(hip_z=hip, waist_z=waist, chest_z=chest, sh_z=sh, arm_meta=arms, leg_meta=legs)


def blouse(g, cfg, hm, meta):
    wi, waist, sh, chest = cfg['width'], meta['waist_z'], meta['sh_z'], meta['chest_z']
    hip, neck = meta['hip_z'], hm['neck_z']
    def back(v):
        z = v.z
        if z < waist+.085:
            return pair('pelvis', 'spine', smooth(waist-.061, waist+.085, z))
        return pair('spine', 'chest', smooth(chest-.096, chest+.054, z))

    # Horizontal cross sections from the bottom of the tucked top to the
    # standing collar. shoulder caps extend under the sleeve heads.
    profile = [(hip+.031, .153, .120, .002), (waist-.045,.137,.099,.002),
               (waist, .130,.094, .004), (waist+.041,.137,.105, .001),
               (waist+.064, .147,.112, .002), (chest-.077,.149,.109,-.002),
               (chest-.016,.165,.116,-.009), (chest+.02,.172,.116,-.011),
               (sh-.043,.176,.107,-.003), (sh+.005,.174,.091,.002),
               (sh+.042,.160,.077,.002), (neck-.007,.106,.070,.002),
               (neck+.013,.077,.065,.002), (neck+.029,.061,.058,.002)]
    def dimensions(z):
        for (b, *u), (c, *v) in zip(profile, profile[1:]):
            if z <= c:
                break
        t = saturate((z-b)/(c-b))
        return tuple(i*(1-t)+j*t for i,j in zip(u,v))
    def shape(z, a, lift=0, drape=1.):
        w,d,off = dimensions(z)
        # Real relief for gathered linen. Folds radiate away from the knot
        # and from tension below each arm, fading under the collar.
        dz = z-waist
        falloff = smooth(neck-.015, sh-.06, z)
        wrinkle = .0042*sin(11*a + 9*dz + sin(3*a + 12*dz)) + .0018*cos(18*a - 6*dz)
        diagonal = dz*72 + sin(2.7*a+dz*7)*2.35 + 2*cos(a)
        wrinkle += .0048*(sin(diagonal)+.43*cos(diagonal*1.8))*exp(-((dz-.083)/.084)**2)
        wrinkle += .0035*sin(dz*97 + 1.35*cos(a*5))*sin(a)**6
        wrinkle *= drape*falloff
        x = (w*wi+wrinkle+lift)*sin(a)
        y = off - (d*wi+wrinkle+lift)*cos(a)
        return Vector((x,y,z)), saturate(.84+wrinkle*16-.13*sin(a)**6-.16*exp(-(dz/.055)**2))
    def cloth(z, a, j):
        v, ao = shape(z, a)
        return v, back(v), ao
    levels = sorted(set([p[0] for p in profile] + list(np.linspace(profile[0][0], profile[-1][0], 34))))
    g.tube(levels, 52, 'robe', cloth, caps=False)

    # Padded band behind the nape. Left front panel is worn over the right,
    # continuing to the side tie. Their edges lie on the actual draped front.
    def piping(ring, a, j):
        z, rad, depth = ring
        if cfg.get('court'):
            depth -= .012*smooth(-.25, .8, cos(a))
        if cfg.get('dance') or cfg.get('performer'):
            z -= .012*smooth(-.1,-.98,cos(a))
            depth -= .004*smooth(-.1,-.98,cos(a))
        v = Vector((rad*sin(a), .002-depth*cos(a), z-.015*cos(a)))
        return v, back(v), .72+.1*sin(j*.6)
    g.tube([(neck-.02,.087,.077), (neck+.022,.076,.070),
            (neck+.035,.069,.066), (neck+.037,.064,.06),
            (neck+.036,.054,.052), (neck+.014,.051,.05)], 40, 'inner', piping, caps=False)

    def panel(side, top):
        def section(t, a, j):
            drop = (neck+.026-top)*t
            z = neck+.026-drop
            w = dimensions(z)[0]*wi
            # Keep both lapels on the front of the coat as it widens at
            # the shoulders. The inner panel finishes below the crossing.
            x = .060 - .08*smooth(.012,.213,drop)-.12*smooth(.195,.447,drop)
            center = side*asin(min(.92,max(-.92,x/w)))
            width = min(.31,.019/max(.060, w*cos(center)))
            z += side*.01*sin(a)*sin(t*pi)
            lift = .009+.004*side+.0028*cos(a)
            if cfg.get('court'):
                lift += .004*smooth(.108,.026,drop) + .001
                if side > 0:
                    lift -= .011*smooth(waist+.094,waist+.017,z)
            if cfg.get('performer'):
                lift -= .017*smooth(.944,1,t)
            v,ao = shape(z, center+width*sin(a), lift)
            return v, back(v), (.90+.08*cos(a))*(.44+.56*ao)
        if cfg.get('court'):
            # Woven piping follows the bias of the two front panels.
            edge = 4 if side < 0 else 12
            binding = {edge+i:'inner' for i in (-2,-1,0,1)}
            binding.update({16-edge+i:'robe' for i in (-1,0)})
            g.tube(np.linspace(0,1,43), 16, 'accent', section, reverse=True, binding=binding)
            return
        g.tube(np.linspace(0,1,43), 12, 'accent', section, reverse=True)
        for k in (-1,1):
            route = [section(t, pi*.5*k, j)[0] for j,t in enumerate(np.linspace(0,1,37))]
            g.cord(route, [.0036 if k*side<0 else .0018]*len(route),
                   'inner' if side*k < 0 else 'robe', back, .91, n=6)
    panel(-1, neck-.143)
    panel(1, waist+.012)
    # Waist sash tucked over both tunic and pleats.
    def sash(ring,a,j):
        z,w,d = ring
        rip = .0033*cos(a*5-.064*j) + .0015*cos(a*13)
        v = Vector(((wi*w+rip)*sin(a), -(wi*d+rip)*cos(a), waist+z + .008*sin(a+2)))
        return v, back(v), .68+.18*sin(.6+j*2.2)
    court = cfg.get('court')
    g.tube([(-.048,.151,.115),(-.045,.16,.123),(-.037,.159,.124),
            (-.023,.157,.121),(-.019,.158,.125),(-.01,.154,.121),
            (.011,.153,.118),(.019,.155,.117),(.034,.151,.117),
            (.037,.149,.114),(.038,.141,.11)],48, 'accent', sash, caps=False, edging={4:'inner'} if court else None)
    if not court:
        g.tube([(-.021,.160,.125),(-.018,.16,.126),(-.015,.158,.125)],48,'inner',sash,caps=False)
    for i in (-1,1):
        # Twisted soft ends hang beside the left hip.
        pts = [(.085, -.099, waist-.015),(.125, -.09,waist+.004),
               (.137+i*.017,-.095,waist-.042),(.127+i*.026,-.119,waist-.094),
               (.124+i*.038,-.129,waist-.127+i*.01),
               (.126+i*.037,-.138,waist-.171+i*.019)]
        if court:
            # Feed the sash through two adjacent slots, with the knot over
            # both tails. A shared centre line causes the two ties to flicker.
            pts[0] = (.093+i*.015, -.098+i*.011, waist-.026)
            pts[1] = (.12+i*.014, -.104+i*.014, waist-.011)
        g.cord(pts,[.019,.023,.017,.016,.015,.014],'accent',back,.91,n=10,aspect=.43)


def sleeves(g, cfg, meta, rig):
    rolled = cfg['dress'] in ('wrap', 'tie')
    for side, s in SIDES:
        p, e, w = meta['arm_meta'][side]
        clav, upper, lower, hand = (name+s for name in ['clavicle', 'upperarm', 'forearm', 'hand'])
        ua, fa = (e-p).normalized(), (w-e).normalized()
        end = (w-e).length
        def joint(dist):
            if dist < -.13:
                return pair(clav, upper, smooth(-(e-p).length-.060, -(e-p).length+.084, dist))
            if dist < .102:
                return pair(upper, lower, smooth(-.08, .073, dist))
            return pair(lower, hand, smooth(end-.042, end+.016, dist)*.60)
        def frame(t):
            d = ua.lerp(fa, smooth(-.076,.076,t)).normalized()
            axis = Vector((1,0,0))
            across = (axis - d*d.dot(axis)).normalized()
            return across, d.cross(across)
        def linen(row, a, j):
            dist, r, fold = row
            axis, front = frame(dist)
            p0 = e+(fa if dist>0 else ua)*dist
            ph = a*6 + 2*sin(a*1.7+1.2*dist) + dist*7
            rip = (.6*sin(ph)+.37*cos(9*a-dist*6)+.65*sin(dist*94 + 1.1*sin(3*a)))*fold
            trim = .90 if fold and cfg['female'] else .96 if fold else 1
            rad = cfg['width']*r*trim + 1.17*rip
            if cfg.get('court') and not cfg.get('performer') and r > .049:
                # Ease at the elbow narrows into a snug undercuff. Do not
                # carry the folds or their colours onto the wrist itself.
                rad += (.021 if cfg['beard'] else .014)*smooth(-.24, .064, dist)*smooth(end, .157, dist)
            v = p0 + axis*cos(a)*rad + front*sin(a)*rad*1.045
            if dist < -.185:
                v.x -= side*.006
            occlusion = 1 - .29*saturate(-cos(a)*side)*smooth(.10, -.18,dist)
            ao = (.85 + .036*sin(dist*61) + rip*24)*occlusion if fold else .89+.065*cos(a)
            return v, joint(dist), min(1.0,ao)
        length = (e-p).length
        sleeve = [(-length-.060,.008,.000),(-length-.057,.026,.000),(-length-.051,.043,.000),
                (-length-.042,.056,.001),(-length-.027,.068,.001),(-length-.009,.074,.002),
                (-length+.012,.077,.002),(-length+.047,.078,.003),
                (-.194,.074,.005),(-.144,.074,.006),(-.104,.071,.007),
                (-.074,.073,.006),(-.052,.079,.005),(-.027,.076,.005),
                (-.011,.072,.004),(.005,.078,.005),(.021,.08,.005),(.041,.072,.005),
                (.062,.08,.005),(.074,.075,.005),(.096,.067,.004),(.12,.063,.004)]
        a = .116 if rolled else end-.033
        r = .065 if rolled else .061 if cfg.get('court') else .057
        edge = [(a-.019,r-.006,.003),(a-.012,r+.003,.002),
                (a-.004,r+.006,.003),(a+.005,r+.001,.001),
                (a+.013,r+.005,.002),(a+.023,r+.004,.003),
                (a+.029,r-.002,.002),(a+.026,r-.018,.002)]
        if cfg.get('performer'):
            if rolled:
                sleeve = sleeve[:next(j for j, ring in enumerate(sleeve) if ring[0]>=a-.021)]
            else:
                sleeve += [(.143,.062,.004),(.173,.059,.002)]
            last = len(sleeve)
            g.tube(sleeve+edge,28,'robe',linen,
                   edging={last-3:'accent',last-2:'gold',last:'inner',last+1:'gold',
                           last+2:'accent',last+3:'accent',last+4:'gold',last+5:'inner'})
        elif cfg.get('court'):
            # Turn the cuff inside the sleeve. Its welt, piping and outer
            # sleeve share the very same loops even after simplification.
            sleeve += [(.14,.065,.006)] + [q for q in [(.169,.058,.005),(.19,.061,.004)]
                                          if q[0] < edge[0][0]-.008]
            border = {len(sleeve)+i:('accent' if i==3 else 'inner') for i in range(len(edge))}
            g.tube(sleeve+edge, 28, 'robe', linen, edging=border)
        else:
            g.tube(sleeve+([(.13,.054,.003)] if rolled else
                          [(.14,.065,.006),(.169,.058,.005),(.19,.061,.004),(end-.026,.053,.002)]),
                   28, 'robe', linen)
            g.tube(edge,24,'inner',linen,caps=False)
            g.tube([(a-.005,r+.007,.003),(a+.001,r+.006,.003)],24,'accent',linen,caps=False)
        # The wrist narrows independently of the cuff. Its last cross-section
        # is under the palm and blends onto the same hand joint as the fingers.
        wrist = [(end-.024,.026,0),(end-.002,.025,0),(end+.019,.022,0)]
        if cfg.get('court'):
            wrist = [(end-.024,.024,0),(end-.007,.022,0),(end+.012,.018,0)]
        if cfg.get('dance') or cfg.get('performer'):
            wrist = [(end-.032,.022,0),(end-.014,.019,0),(end+.005,.015,0)]
        g.tube([(.062,.046,0),(.131,.037,0),(.158,.034,0),(end-.051,.028,0)]+wrist,18,'hand',linen)
        palm = Vector((-side, .1, .0))
        axis = (palm - fa*fa.dot(palm)).normalized()
        # X points along the thumb on the left, Y along the fingers,
        # Z out of the back of the hand. Shared with reachGrip in JS.
        rig.data.edit_bones[hand].align_roll(-axis)


def hands(cfg, rig):
    data = people.LXY_MESHES['handL']
    tris = np.array(data['indices']).reshape((-1, 3))
    original = np.array(data['positions']).reshape((-1, 3))
    hands = []
    for side, s in SIDES:
        hand = 'hand'+s
        size = .81 if cfg['female'] else .88
        transform = rig.data.bones[hand].matrix_local
        verts = []
        for u,v,w in original:
            # Relax the fan of fingers, then curl the phalanges toward
            # the palm. Retain the webbing and the opposable thumb.
            thumb = smooth(-.033,-.052,u) * smooth(.047,.085,v)
            spread = smooth(.065,.166,v)
            x = -u*side*size*(1 - .29*spread - .24*thumb)
            z0 = w - .008 + .038*smooth(-.01,.087,v)
            y = (v+.014)*size
            pin = (.104 - .24*abs(u))*size
            t = max(0, y-pin)
            angle = min(2.24, t/.036) * (1-thumb*.96)
            radius = t/angle if angle else 0
            z = -z0*size - .006*thumb
            y = y - t + (radius+z)*sin(angle) if angle else y
            z = (radius+z)*cos(angle)-radius
            verts.append(transform @ Vector((x,y,z)))
        me = bpy.data.meshes.new('Palm')
        me.from_pydata(verts, [], (tris if side>0 else tris[:, ::-1]).tolist())
        me.update()
        ob = bpy.data.objects.new('Palm'+s,me)
        bpy.context.scene.collection.objects.link(ob)
        people.ensure_outward_normals(ob, transform @ Vector((0,.072,.0)))
        people.set_mesh_zone_uv_and_ao(ob, 'hand', ao_fn=lambda v,n: .94+.055*n.z)
        # A short transition inside the cuff avoids a sharp detached seam.
        inv = transform.inverted()
        hands.append(bind(ob, lambda v: pair('forearm'+s, hand, smooth(-.022,.014,(inv@v.co).y))))
    return hands


def legs(g, cfg, meta):
    fem = cfg['female']
    wi, waist, hip = cfg['width'], meta['waist_z'], meta['hip_z']
    for side, s in SIDES:
        h, k, f = meta['leg_meta'][side]
        foot, calf, thigh = (x+s for x in ('foot', 'calf', 'thigh'))
        def support(z):
            if z > k.z+.11:
                return pair(thigh,'pelvis',smooth(hip-.096,hip+.05,z))
            if z < .2:
                return pair(foot,calf,smooth(.075,.134,z))
            return pair(calf,thigh,smooth(k.z-.09,k.z+.11,z))
        def legs_at(row,a,j):
            z,w,d,cr = row
            pc = f.lerp(k,saturate((z-f.z)/(k.z-f.z))) if z<k.z else k.lerp(h,saturate((z-k.z)/(hip-k.z)))
            depth = cr*(sin(6*a+z*9)+.6*sin(z*111+2*cos(a*3)))
            if cfg.get('court'):
                # Ease out the hidden gathers under the long robe. The
                # gathered trousers turn in towards the waist from the hip.
                tuck = smooth(k.z+.071, hip+.047, z)
                fit = .785 if cfg.get('dance') else 1
                w *= fit*(1-.39*tuck)
                d *= fit*(1-.34*tuck)
                pc.x *= 1-.22*tuck
            v = Vector((pc.x+(w*wi+depth)*sin(a),pc.y-(d*wi+depth)*cos(a),z))
            return v, support(z), (.69+.20*saturate((hip-z)*3) + 15*depth)
        g.tube([(.081,.044,.041,.001),(.13,.045,.047,.002),(.195,.049,.056,.002),
                (.21,.049,.057,.002),(.216,.046,.053,0)],18,'inner',legs_at)
        g.tube([(.144,.047,.053,.001),(.158,.049,.052,.002),(.17,.062,.068,.005),
                (.194,.07,.073,.005),(.217,.067,.07,.006),(.24,.072,.075,.005),
                (.29,.072,.077,.006),(.34,.069,.077,.004),(k.z-.043,.062,.073,.006),
                (k.z-.015,.069,.082,.004),(k.z+.008,.067,.082,.003),
                (k.z+.032,.073,.084,.004),(k.z+.12,.078,.087,.003),
                (hip-.09,.084,.092,.003),(hip+.014,.086,.092,.002),(hip+.047,.075,.079,.0)],
               20,'accent',legs_at)
        for z in ([] if cfg.get('court') else [.119,.131,.146]):
            g.tube([(z-.004,.05,.052,.0006),(z,.051,.053,.0004),(z+.005,.049,.052,.0006)],
                   20,'leather' if not fem else 'accent',legs_at,caps=False)

        # Layered cloth soles, toe box, vamp and stitched binding.
        def shoe(row,a,j):
            z,w,length,offset,lift = row
            front = (cos(a)+1)*.5
            toex = side*.009*front
            if cfg.get('court') and z > .09:
                length += .006
            pos = Vector((f.x+toex+w*(.84+front*.29)*sin(a),
                          offset-(length*(.96+.04*cos(a)))*cos(a), z+lift*front**3))
            return pos, {foot:1}, .77+.16*front
        g.tube([(0,.046,.121,-.063,.004),(.004,.049,.126,-.063,.008),
                (.012,.050,.125,-.063,.009),(.016,.048,.124,-.063,.01)],28,'gold',shoe)
        court = cfg.get('court')
        g.tube([(.013,.048,.123,-.063,.009),(.021,.051,.124,-.063,.01),
                (.044,.053,.121,-.062,.02),(.058,.051,.108,-.052,.012),
                (.068,.049,.083,-.032,.009),(.081,.046,.067,-.014,.007),
                (.094,.047,.065,-.014,.009),(.101,.047,.059,-.009,.006)],28,'leather',shoe,
               edging={6:'accent',7:'accent'} if court else None)
        if not court:
            g.tube([(.091,.05,.066,-.014,.009),(.097,.05,.065,-.012,.009),(.10,.048,.063,-.011,.009)],
               28,'accent',shoe,caps=False)

    # Below the waist the hanging panel is supported by the pelvis and
    # both legs. Influence is continuous through the centre pleat.
    long = (cfg.get('court') and not cfg.get('performer')) or fem and cfg['dress'] not in ('tie', 'wrap')
    hem = .193 if cfg.get('court') else (.166 if long else .328) if fem else hip-.209
    if cfg.get('performer'):
        hem = .346 if fem else hip-.371
    if cfg.get('dance'):
        hem = .074
    def panel(row, a, j):
        z, r, d,amp = row
        t = (z-hem)/(waist-hem)
        k = 16 if cfg.get('dance') else 10 if long else 8
        phase = k*a + .86*cos(3*a)+.23*sin(z*9+3*a)
        fold = amp*(sin(phase) + .4*cos(2*phase) + .16*sin(7*a+z*29))
        x = (r*wi+fold)*sin(a)
        y = -(d*wi+fold)*cos(a)
        v = Vector((x,y,z+.008*sin(a*4+.61)*saturate(1-t)))
        left = smooth(-.138, .138, x)
        share = .98*smooth(hip+.036, hip-.135,z)
        shin = smooth(.46,.26,z)
        if cfg.get('dance') and z <= hip-.13:
            # A heavy floor-length skirt hangs from the turning pelvis.
            # Carry the outer folds in the dancer's frame instead of
            # pitching them downwards with a planted calf on each pivot.
            carry = .247+.473*smooth(hem+.058, hip-.11, z)
            support = 'calf' if z < .4 else 'thigh'
            weight = {'root':1-carry, support+'.L':left*carry, support+'.R':(1-left)*carry}
        elif shin > 0:
            weight = {'thigh.L':(1-shin)*left,'thigh.R':(1-shin)*(1-left),
                      'calf.L':shin*left,'calf.R':shin*(1-left)}
        else:
            weight = {'pelvis':1-share,'thigh.L':left*share,'thigh.R':(1-left)*share}
        col = (.73+11*fold-.18*exp(-t*23))
        return v, weight, col
    if cfg.get('dance'):
        return liyuan_costume.skirt(g,panel,hip,waist,hem)
    bot = .242 if long else (.225 if fem else .208)
    depth = .225 if long else (.185 if fem else .16)
    rows = [(hem,bot,depth,.014),(hem+.016,bot-.001,depth-.001,.014),
            (hem+.059,bot-.006,depth-.009,.014),
            ((hip+hem)/2,bot-.024,depth-.022,.012),(hip-.054,.193,.15,.009),
            (hip,.187,.141,.007),(hip+.055,.17,.127,.006),
            (waist-.043,.151,.116,.004),(waist-.014,.139,.108,.004)]
    if cfg.get('court'):
        rows.insert(1, (hem+.009,bot,depth,.014))
        g.tube(rows,64,'robe',panel,caps=False,edging={2:'inner'})
        return
    g.tube(rows,64,'accent' if fem else 'robe',panel,caps=False)
    g.tube([(hem+.011,bot+.0015,depth+.001,.014),(hem+.017,bot+.001,depth+.001,.014)],
           64,'inner',panel,caps=False)


# Nose projection, cheek fullness, mouth width, chin and resting smile.
# Signed, continuous adjustments in millimetres around the face landmarks.
# Keep every eyelid, the neck seam, temple hairline and any beard intact.
LIKENESSES = {
    'peasant-woman': (1.3,  1.9,  .8, -1.5,  .7),
    'laborer':       (2.7,  -.9, 2.1,  2.2, -.9),
    'porter':        (-.6,  1.2, 2.6,  -.7, 1.1),
    'woman':         (-.4, -1.1,-1.3,  2.1, 1.3),
    'woman-tan':     (1.9,  1.4, 1.6, -1.1,  .3),
    'elder-woman':   (2.4, -1.1,  .9,  2.2,-1.1),
    'elder-matron':  (1.7,  2.2, 1.9,   .6, -.9),
    'commoner':      (1.2,  -.4,-1.7,  1.7, -.3),
    'ball-player':   (2.3,  1.1, 2.1,   .6, 1.3),
    'ball-partner':  (-.4,  1.3, -.4,  1.7, 1.4),
    'string-master': (3.1, -1.6, 2.4,  2.3,-1.2),
    'string-apprentice': (1.4, .8, .5, -1., .3),
    'red-lotus':     (1.1, -1.2,-1.5,  2.3,  .4),
    'spring-pine':   (-.8,  1.6, 1.7, -1.2, 1.3),
    'moon-silk':     (2.3,   .6,-1.7,   .6, 1.2),
    'blue-iris':     (-.4,   .2, 1.4,  1.7,  .2),
}


def shape_face(p, jaw, eye, adjustment):
    if not adjustment or p.y > -.054:
        return
    nose, fullness, width, chin, smile = adjustment
    h = (p.z-jaw)*1000
    if h < -11 or p.z > eye+.018:
        return
    x = p.x*1000
    side = abs(x)
    w = .001*smooth(-.054,-.091,p.y)
    cheek = exp(-((h-62)/22)**2 - ((side-47)/21)**2)
    lip = exp(-((h-40)/12)**2 - ((side-17)/16)**2)
    bridge = exp(-((h-68)/24)**2 - (x/11)**2)
    lower = exp(-((h-7)/17)**2 - (x/32)**2)*smooth(-10,2,h)
    p.x += w*x*(width*lip/21+fullness*cheek/38)
    p.y -= w*(nose*bridge+fullness*cheek+.56*chin*lower)
    p.z += w*(smile*lip*smooth(8,22,side)-chin*lower)


def portrait(g, cfg):
    parts, hm = people.build_makehuman_head_and_eyes(cfg)
    eye, jaw, neck, crown = (hm[k+'_z'] for k in ('eye','jaw','neck','crown'))
    face = parts[0]
    # Preserve face tessellation and UV islands. Blender stores UV per
    # corner, so welding matching OBJ seam positions restores smooth normals.
    bm = bmesh.new()
    bm.from_mesh(face.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=.000004)
    bm.normal_update()
    bm.to_mesh(face.data)
    bm.free()
    adjustment = LIKENESSES.get(cfg['id'].removeprefix('song-'))
    contours = face.data.color_attributes['Col'].data
    for vert in face.data.vertices:
        p = vert.co
        mask = smooth(eye-.021, jaw+.021, p.z)*smooth(neck, jaw+.01,p.z)
        p.x *= 1 + mask*(cfg['jaw']-1)
        shape_face(p, jaw, eye, adjustment)
        cheek = exp(-((p.z-eye+.031)/.026)**2-((abs(p.x)-.047)/.025)**2)
        p.y += .005*cheek*(cfg['sun']-.43)
        if cfg['elder']:
            p.z -= .006*cheek
            p.y += .003*cheek
            p.z -= .0035*exp(-((p.z-jaw-.032)/.012)**2 - ((abs(p.x)-.022)/.011)**2)
    for i,loop in enumerate(face.data.loops):
        p = face.data.vertices[loop.vertex_index].co
        if p.y>-.034:
            continue
        # Colour creases are not new seams in the face.
        under = exp(-((p.z-eye+.014)/.007)**2-((abs(p.x)-.03)/.017)**2)
        smile = exp(-((abs(p.x)-.027+.25*(p.z-jaw-.03))/.004)**2-((p.z-jaw-.043)/.029)**2)
        tone = (.20*under + .15*smile)*(.48+cfg['elder'])
        r,gc,b,_ = contours[i].color
        contours[i].color = (r*(1-tone), gc*(1-tone), b*(1-tone), 1)
    face.data.update()
    parts += people.build_song_hair_and_hat(cfg, hm)
    if (cfg.get('court') and cfg['beard']) or (cfg.get('performer') and not cfg['female']):
        # Ease the tight fold at the temple after wrapping the locks onto
        # the broader jaw and forehead of the senior official.
        for lock in parts:
            if lock.name.startswith('Sideburn'):
                bm = bmesh.new()
                bm.from_mesh(lock.data)
                bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=.333,
                                      use_axis_x=True, use_axis_y=True, use_axis_z=True)
                bm.to_mesh(lock.data)
                bm.free()
    if cfg.get('dance') or cfg.get('performer') and cfg['female']:
        for lock in parts:
            if lock.name.startswith('LadyFringe'):
                liyuan_costume.side_lock(lock)
    def face_weight(v):
        if v.co.z < neck+.008:
            return pair('chest', 'neck', smooth(neck-.06, neck+.008, v.co.z))
        # The jaw and both lips need the full head transform.
        return pair('neck', 'head', smooth(neck+.008, jaw-.006, v.co.z))
    bind(face, face_weight)
    skull = {'head':1}
    for piece in parts[1:]:
        bind(piece, lambda v: skull)

    if cfg.get('dance'):
        liyuan_costume.ornaments(g,hm,cfg)
    if cfg.get('court'):
        return parts, hm
    if cfg.get('performer'):
        washe_costume.trim(g,cfg,crown)
    dress = cfg['dress']
    fem = cfg['female']
    tied = dress in ('tie','wrap')
    offset = .046 if tied else .026
    def bun(row,a,j):
        z,w,d,off = row
        fl = 1+.025*sin(12*a+j*.31)
        return (w*sin(a)*fl, off-d*cos(a)*fl,crown+z),skull,.71+.14*sin(11*a+j*.42)
    top = .065 if dress=='braid' else (.04 if fem else .025)
    if dress=='knot' and not cfg.get('performer'):
        top = .052
    if cfg.get('performer') and dress=='knot':
        top = .064
    g.tube([(-.052,.03,.04,offset),(-.016,.054,.056,offset),
            (-.004,.047,.045,offset),(.005,.042,.042,offset),
            (top*.63,.052,.055,offset),(top,.037,.036,offset),
            (top+.007,.012,.011,offset)],32,'hair',bun)
    if tied:
        # Soft cotton headscarf with gathered corners behind the ears.
        def wrap(row,a,j):
            z,w,d = row
            # Maintain a continuous envelope around the bun. Fade the
            # low rear drape as the scarf gathers above the crown.
            t = smooth(-.026,.051,z)
            sag = (-.023*(1-cos(a)) + .003*sin(2*a+j*.25))*(1-t)
            ridge = .0017*cos(7*a + j*.15)*(1-.6*t)
            centre = -.005+.047*t
            v = ((w+ridge)*sin(a),centre-(d+ridge)*cos(a),
                 crown+z+sag+.004*sin(a)*(1-t))
            return v, skull, .78+.15*cos(2*j+sin(2*a))
        g.tube([(-.051,.09,.110),(-.047,.095,.114),(-.038,.097,.118),
                (-.028,.098,.119),(-.021,.098,.118),(-.018,.097,.117),
                (-.011,.096,.116),(.003,.093,.114),(.013,.087,.105),
                (.02,.076,.092),(.031,.066,.077),(.044,.058,.061),
                (.051,.043,.046),(.056,.022,.024),(.058,.001,.001)],40,
               'inner' if dress=='tie' else 'accent',wrap,caps=False)
        if not cfg.get('performer'):
            g.tube([(-.042,.098,.119),(-.039,.098,.12)],40,'robe',wrap,caps=False)
        for side, _ in SIDES:
            pts = [(0,.104,crown-.047),(.023,.121,crown-.062),
                   (.026+side*.018,.126,crown-.089),(.015+side*.033,.124,crown-.124+side*.01),
                   (side*.045,.122,crown-.157+side*.034)]
            if cfg.get('performer'):
                pts[:2] = [(.018*side,.108,crown-.047),(.028*side,.132,crown-.064)]
                pts[2:] = [(.032*side,.145,crown-.091),(.05*side,.149,crown-.122+side*.014),
                           (.061*side,.157,crown-.16+side*.029)]
            g.cord(pts,[.016,.024,.022,.02,.022],'inner' if dress=='tie' else 'accent',
                   lambda p: skull,.82,aspect=.37)
    else:
        g.tube([(-.002,.045,.044,offset),(.004,.047,.047,offset),(.012,.049,.047,offset)],
               28,'accent',bun,caps=False)
        if not cfg.get('performer') and dress in ('knot','braid'):
            # A single, slightly sloping pin through the tied roll. Both
            # the silk binding and terminal follow the skull while sewing.
            direction = 1 if dress=='braid' else -1
            pin_z = crown+top*.427
            path = [(-.068*direction,offset,pin_z-.008), (0,offset,pin_z),
                    (.074*direction,offset-.009,pin_z+.008)]
            g.cord(path,[.002,.003,.0031],'gold',lambda p: skull,.98,n=7)
            def bead(row,a,j):
                h,r = row
                return (.074*direction+r*sin(a),offset-.009-r*cos(a),pin_z+.008+h),skull,.84+.028*j
            g.tube([(-.008,.002),(-.005,.006),(0,.008),(.005,.006),(.008,.002)],10,'inner',bead)
        if dress=='braid' and not cfg.get('performer'):
            for i in range(2):
                strand = [(sin(a)*(.051+.005*sin(9*a+i*pi)), offset-cos(a)*(.052+.005*sin(9*a+i*pi)),
                           crown+.043+.004*cos(9*a+i*pi)) for a in np.linspace(0,tau,55)]
                g.cord(strand,[.006]*len(strand),'hair',lambda p: skull,.95,n=7)
    return parts, hm


def add_load(body, rig, low=False):
    # The distant body is simplified separately. Collapsing the strops
    # together with the costume would sever their knots at the pole tips.
    pieces = Pieces()
    porter_load.outfit(pieces,rig,low)
    kit = pieces.finish()
    kit.data.materials.append(body.data.materials[0])
    if not low:
        body = body.copy()
        body.data = body.data.copy()
        bpy.context.scene.collection.objects.link(body)
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    kit.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()
    return body


def finish_court(bm, *, distant=False):
    # Resolve atlas corners that collapse on quantisation and small detached
    # slivers left when the decimator collapses narrow braided trims.
    from statue_parts import components, fix_collapsed_faces
    if distant:
        scraps = [v for island in components(bm) if len(island) < 6 for v in island]
        if scraps:
            bmesh.ops.delete(bm, geom=scraps, context='VERTS')
        if any(e.is_manifold and not e.is_contiguous for e in bm.edges):
            for island in components(bm):
                if any(e.is_manifold and not e.is_contiguous for v in island for e in v.link_edges):
                    bmesh.ops.recalc_face_normals(bm, faces=list({f for v in island for f in v.link_faces}))
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    fix_collapsed_faces(bm, 2e-10)
    # The finger atlas occupies 5% of the sheet. Keep a sub-texel
    # altitude even after the exporter and Draco round both endpoints.
    if not distant:
        uv = bm.loops.layers.uv.active
        for f in bm.faces:
            pts = [l[uv].uv.copy() for l in f.loops]
            edge = max(range(3), key=lambda j: (pts[j] - pts[j-1]).length)
            d = pts[edge] - pts[edge-1]
            tip = (edge+1)%3
            normal = Vector((-d.y, d.x)).normalized()
            height = (pts[tip]-pts[edge]).dot(normal)
            if abs(height) < .000049:
                f.loops[tip][uv].uv += normal*((-.000055 if height < 0 else .000055)-height)


def export_mesh(path, mesh, arm, lod, *, court=False):
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', use_selection=True, export_yup=True,
        export_apply=False, export_texcoords=True, export_normals=True,
        export_materials='NONE' if lod else 'EXPORT', export_vertex_color='ACTIVE',
        export_image_format='WEBP', export_image_quality=91,
        export_skins=True, export_def_bones=False, export_all_influences=False,
        export_animations=True, export_animation_mode='NLA_TRACKS',
        export_force_sampling=True, export_optimize_animation_size=True,
        export_anim_slide_to_zero=True,
        export_draco_mesh_compression_enable=not lod,
        export_draco_position_quantization=18 if court else 15, export_draco_normal_quantization=12,
        export_draco_texcoord_quantization=19 if court else 14, export_draco_color_quantization=8,
    )
    return sum(len(p.vertices)-2 for p in mesh.data.polygons)


def build(name, out, info):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    court = name in PALACE
    dance = name in liyuan_costume.CUTS
    player = name in washe_costume.CUTS
    featured = court or dance or player
    pattern = washe_costume.CUTS if player else liyuan_costume.CUTS if dance else PALACE if court else HOUSEHOLDS
    width, jaw, lining, dress, sun = pattern[name][:5]
    loaded = name=='porter'
    fem = pattern[name][7] if player else not court and name not in ('laborer','commoner','porter')
    old = name.startswith('elder')
    key = 'song-'+name
    cfg = dict(people.ARCHETYPES[1 if fem else -1])
    cfg.update(load=loaded,id=key, name='Courtyard_'+name.replace('-','_'), height=info['targetHeight'],
               width=width, jaw=jaw, elder=old, dress=dress, sun=sun,
               shoulder_w=(.163 if fem else .189)*width, accent_rgb=lining,
               robe_rgb=(.62,.58,.53), inner_rgb=(.84,.797,.705),
               skin_grade=(1.025-.105*sun,.94-.103*sun,.904-.114*sun),
               lip_strength=.28 if fem else .16, cheek_blush=.088 if fem else .06,
               garment_style='duanhe', hat_style='custom', keep_head=True, finish_atlas=finish_atlas)
    if court:
        cfg.update(court=True, hat_style=dress, beard=name=='registrar',
                   brow_strength=.77 if name=='registrar' else .64,
                   robe_rgb={'copyist':(.625,.68,.623),'reader':(.784,.75,.657),
                             'registrar':(.684,.287,.226)}[name])
    if dance:
        cfg.update(court=True,dance=True,beard=False,robe_rgb=pattern[name][5],
                   lip_strength=.455,cheek_blush=.118,brow_strength=.714)
    if player:
        cfg.update(performer=name,robe_rgb=pattern[name][5],
                   lip_strength=.411 if fem else .186,brow_strength=.776)
    people.UV_ZONES['hand']=(.443,.443,.05,.05)
    mat = people.build_unified_material(cfg)
    pieces = Pieces()
    if loaded:
        pieces.zones['gold']=(.757,.512,.079,.224)
    parts, hm = portrait(pieces,cfg)
    if player:
        # Lined bindings at waist, ankle and collar. Keep the shorter
        # hem and headcloth distinct from the court costume.
        cfg.update(court=True,beard=False)
    meta = measurements(cfg,hm)
    rig = people.build_humanoid_armature(cfg,hm,meta)
    blouse(pieces,cfg,hm,meta)
    legs(pieces,cfg,meta)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    sleeves(pieces,cfg,meta,rig)
    if loaded:
        porter_load.armature(rig.data.edit_bones, meta)
    bpy.ops.object.mode_set(mode='OBJECT')
    parts += hands(cfg,rig)
    parts.append(pieces.finish())
    mesh = people.join_weighted_parts(parts,cfg['name'],mat,rig)
    cfg['walk_pose'],cfg['idle_feet'],stride = adaptation(rig,mesh,cfg,meta)
    info.update(walkSource='CMU 07_01', strideMeters=stride)
    people.author_human_animations(rig,cfg)
    path = out/(key+'.glb')
    lod = out/(key+'-lod1.glb')
    full = add_load(mesh,rig) if loaded else mesh
    if featured:
        bm = bmesh.new()
        bm.from_mesh(mesh.data)
        finish_court(bm)
        bm.to_mesh(mesh.data)
        bm.free()
    count = export_mesh(path,full,rig,False,court=featured)
    dec = mesh.modifiers.new('Distant crowd','DECIMATE')
    body_count = sum(len(p.vertices)-2 for p in mesh.data.polygons)
    # The cap wings and beard need extra silhouette samples at street range.
    target = 2630 if court and cfg['beard'] else 2370 if loaded else 2490
    if dance or player:
        target = 2916
    if not court:
        # On a long view the aperture of an eye is narrower than many
        # robe folds. Bias edge collapses away from both lids, the lips and
        # the nose, without pinning full-resolution vertices in place.
        protect = mesh.vertex_groups.new(name="RetainExpression")
        for v in mesh.data.vertices:
            x,y,z = v.co
            eye = abs(z-hm['eye_z'])
            lips = abs(z-hm['jaw_z']-.036)
            side = abs(x)
            lids = smooth(.023,.006,eye)*smooth(.026,.012,abs(side-.031))
            nose = smooth(.027,.011,side)*smooth(.048,.007,abs(z-hm['eye_z']+.031))
            mouth = smooth(.018,.006,lips)*smooth(.037,.022,side)
            factor = smooth(-.056,-.095,y) * max(lids,nose*.79,mouth*.88)
            protect.add([v.index],1.0-.937*factor,'REPLACE')
        dec.vertex_group = protect.name
        dec.vertex_group_factor = .182
        if not (player or dance):
            target += 204 if loaded else 342
    dec.ratio = target/body_count
    bpy.context.view_layer.objects.active = mesh
    with bpy.context.temp_override(object=mesh, active_object=mesh, selected_objects=[mesh]):
        bpy.ops.object.modifier_move_to_index(modifier=dec.name,index=0)
        bpy.ops.object.modifier_apply(modifier=dec.name)
    if not court:
        mesh.vertex_groups.remove(mesh.vertex_groups['RetainExpression'])
    # Remove duplicate faces produced when two overlapping rings in a cuff
    # collapse to the same three vertices. The near mesh is never simplified.
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    seen, duplicates = set(), []
    for face in bm.faces:
        signature = frozenset(v.index for v in face.verts)
        if signature in seen:
            duplicates.append(face)
        seen.add(signature)
    if duplicates:
        bmesh.ops.delete(bm, geom=duplicates, context='FACES_ONLY')
    if featured:
        finish_court(bm, distant=True)
    bm.to_mesh(mesh.data)
    bm.free()
    if mesh.data.validate(verbose=True):
        raise ValueError('Invalid simplified mesh '+key)
    if loaded:
        mesh=add_load(mesh,rig,low=True)
    low = export_mesh(lod,mesh,rig,True)
    if count<15000 or not 2100<low<3100:
        raise ValueError((key,count,low))
    folder='washe' if player else 'music' if dance else 'palace' if court else 'courtyard'
    info.update(tris=count, lod1Tris=low, bones=len(rig.data.bones),
                sizeKB=round(path.stat().st_size/1024,1), lod1SizeKB=round(lod.stat().st_size/1024,1),
                url='./assets/humans/'+folder+'/'+path.name,
                lod1Url='./assets/humans/'+folder+'/'+lod.name,
                tailoring='courtyard')
    print('CLOTH',key,count,low,path.stat().st_size, flush=True)


def main():
    parser=argparse.ArgumentParser()
    target=parser.add_mutually_exclusive_group(required=True)
    target.add_argument('--out',type=Path)
    target.add_argument('--install',action='store_true')
    region=parser.add_mutually_exclusive_group()
    region.add_argument('--palace', action='store_true')
    region.add_argument('--music', action='store_true')
    region.add_argument('--washe', action='store_true')
    parser.add_argument('names',nargs='*')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    folder='washe' if args.washe else 'music' if args.music else 'palace' if args.palace else 'courtyard'
    out = HUMANS/folder if args.install else args.out.resolve()
    out.mkdir(exist_ok=True,parents=True)
    Path(people.TEX_TMP_DIR).mkdir(exist_ok=True,parents=True)
    if args.palace or args.music or args.washe:
        if args.names:
            parser.error('build the roles in a pack together')
        cast = {}
        cuts = washe_costume.CUTS if args.washe else liyuan_costume.CUTS if args.music else PALACE
        for name in cuts:
            size = STATURE[name] if args.palace else cuts[name][6]
            info = dict(kind='skinned', targetHeight=size, walkClip='Walk', idleClip='Idle',
                        clothUVRect=[.5,0,1,.5], rigOnly=args.music or args.washe or name=='registrar')
            build(name,out,info)
            cast['song-'+name] = info
        (out/'manifest.json').write_text(json.dumps(dict(version=1,humans=cast),indent=2)+'\n',encoding='utf-8')
        return
    manifest = HUMANS/'manifest.json'
    data = json.loads(manifest.read_text(encoding='utf-8'))
    for name in args.names or HOUSEHOLDS:
        build(name,out,data['humans']['song-'+name])
    if args.install:
        data['version'] = 4
        data['description'] = '25 Song character rigs including separately tailored household workers. Walk and Idle, skinned near and baked distant crowds.'
        manifest.write_text(json.dumps(data, indent=2, ensure_ascii=False)+'\n',encoding='utf-8')


if __name__ == '__main__':
    main()
