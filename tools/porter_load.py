"""Hand-fitted bamboo carrying gear for a right-shouldered Song market porter.

Blender Z up, -Y forward. All measurements are in metres. The saddle shares
the clavicle, the two elastic tips follow the middle of the pole, and each
pannier swings from its own knot. None of these parts use proximity weights.
"""
from math import cos, sin, tau, sqrt
import numpy as np
from mathutils import Matrix, Quaternion, Vector

Y = Vector((0, 1, 0))
Z = Vector((0, 0, 1))
X = Vector((1, 0, 0))
ENDS = ((-1, 'Front'), (1, 'Back'))
DROP = .581
SPAN = .742
GRIP = .376
PALM = Vector((0, .085, -.032))


def curve(t):
    return -.142*t*t


def armature(bones, meta):
    origin = Vector((-.153, .002, meta['sh_z']+.082))
    def joint(name, head, tail, parent):
        b = bones.new(name)
        b.parent = bones[parent]
        b.head, b.tail = head, tail
    joint('yoke', origin, origin-.216*Y, 'clavicle.R')
    for s, end in ENDS:
        knot = origin + Vector((0, s*SPAN, curve(SPAN)))
        spring = .443 if s < 0 else .286
        base = origin + Vector((0, s*spring, curve(spring)))
        joint('bow'+end, base, knot, 'yoke')
        joint('basket'+end, knot, knot-DROP*Z, 'bow'+end)


def bear_load(world, pos, phase, moving, rest, offset, parent):
    """Solve shoulder, elbow and right palm against the deflected bamboo."""
    wave = tau*phase
    effort = 1.0 if moving else .162
    beat = sin(2*wave-.92)*effort
    swing = sin(wave+.311)*effort
    def angles(pitch=0, lean=0, yaw=0):
        return Quaternion(Z,yaw) @ Quaternion(X,pitch) @ Quaternion(Y,lean)
    def delta(key):
        return world[key] @ rest[key].inverted()
    # Bend forward under the load. Reduce the captured chest twist without
    # affecting the stance targets or the unconstrained counter-swing.
    for name, tilt, response in [('spine', .112, .54), ('chest', .131, .41),
                                  ('neck', .054, .55), ('head', .034, .607)]:
        captured = Quaternion().slerp(delta(name), response) if moving else Quaternion()
        world[name] = angles(tilt+.013*beat, .048, .022*swing) @ captured @ rest[name]
    if not moving:
        for name, pitch, lean in [('clavicle', .05, 0), ('upperarm', .145, -.049),
                                   ('forearm', -.174+.034*sin(wave), -.025), ('hand', -.02, 0)]:
            world[name+'.L'] = angles(pitch, lean) @ rest[name+'.L']
    world['clavicle.R'] = angles(.112, .065+.014*beat, .028*swing) @ rest['clavicle.R']
    positions = {'pelvis':pos}
    def joint(name):
        if name not in positions:
            key = parent[name]
            positions[name] = joint(key) + delta(key) @ (offset[name]-offset[key])
        return positions[name]

    # A slight difference in lag between the baskets keeps their pendulum
    # movement out of phase with the rise and fall of the carrier's hips.
    pole = angles(.023+.024*swing+.009*beat, .012, -.042+.026*swing)
    world['yoke'] = pole @ rest['yoke']
    for sign, end in ENDS:
        tip = 'bow'+end
        flex = -.043*sign*sin(2*wave-.76+sign*.27)*effort
        world[tip] = pole @ Quaternion(X,flex) @ rest[tip]
        swing_y = .055*sin(wave-.85+sign*.36)*effort
        swing_x = .079*sin(wave+.31*sign)*effort+.015*beat
        world['basket'+end] = angles(swing_x,swing_y,.074*swing) @ rest['basket'+end]

    target = joint('yoke')+pole @ Vector((0,-GRIP,curve(GRIP)))
    along = Vector((0,-1,-.284*GRIP)).normalized()
    back = along.cross(Vector((.364,0,1))).normalized()
    fingers = back.cross(along)
    hand = pole @ Matrix((along,fingers,back)).transposed().to_quaternion()
    wrist = target-hand @ PALM
    reach = wrist-joint('upperarm.R')
    d = reach.length
    arm = (offset['forearm.R']-offset['upperarm.R']).length
    fore = (offset['hand.R']-offset['forearm.R']).length
    assert abs(arm-fore)<d<arm+fore
    axis = reach.normalized()
    away = Vector((-.541,.112,-1))
    away = (away-axis*axis.dot(away)).normalized()
    distance = (arm*arm-fore*fore+d*d)/(2*d)
    elbow = axis*distance+away*sqrt(arm*arm-distance*distance)
    for key, direction in [('upperarm.R',elbow), ('forearm.R',reach-elbow)]:
        rot = rest[key]
        world[key] = (rot @ Y).rotation_difference(direction.normalized()) @ rot
    world['hand.R'] = hand
    assert (joint('hand.R')+hand @ PALM-target).length < .0001


def weave_atlas(rgba, height, rough, metal):
    # The shoe sole occupies the left part of the ochre swatch. Reserve
    # the right for a repeating warp/weft over-under pattern and cane grain.
    n = height.shape[0]
    ys,xs = slice(int(.505*n),int(.747*n)),slice(int(.847*n),int(.997*n))
    v,u = np.mgrid[ys,xs]/n
    rng = np.random.default_rng(852)
    x,y = (u-.856)*34/.132,(v-.514)*16/.102
    a = (.5-.5*np.cos(tau*x))**.414
    b = (.5-.5*np.cos(tau*y))**.361
    w = np.sin(tau*.5*x)*np.sin(tau*.5*y)
    shift = np.where(w>0,a,b)
    noise = rng.normal(0, .041, w.shape)
    fibre = np.where(w>0,np.sin(9*x),np.sin(12*y))*.038
    light = .47+.35*shift+.15*np.abs(w)+noise+fibre
    cane = v>.627
    light[cane] = (.937+noise+.032*np.sin(440*u+.35*np.sin(66*v)))[cane]
    rgba[ys,xs,:3] = np.array([.947,.887,.786])*light[...,None]
    height[ys,xs] = .33 + .263*light + .147*shift*(~cane)
    rough[ys,xs] = .81-.17*light
    metal[ys,xs] = 0


def outfit(g, rig, low):
    pivot = rig.data.bones['yoke'].head_local.copy()
    g.zones.update(cane=(.856,.639,.132,.095), twill=(.856,.514,.132,.102))
    def pole_weight(p):
        t = p.y-pivot.y
        spring = .443 if t<0 else .286
        f = max(0,min(1,(abs(t)-spring)/.231))
        return {'yoke':1-f, 'bow'+('Front' if t<0 else 'Back'):f}
    # Oval butt, flat shoulder, flexible tips. The front grip lies
    # on the stiff central section and cannot drift when the tips flex.
    def bamboo(t,a,j):
        width = .029-.011*abs(t)**1.5
        v = pivot+Vector((width*cos(a), t, curve(t)-.013*sin(a)))
        return v, pole_weight(v), (.68,.362,.104) if sin(a)<.4 else (.424,.199,.054)
    stations = [-.814,-SPAN,-.547,-GRIP,0,.348,.564,SPAN,.814]
    if not low:
        stations = sorted(set(stations + [x*.05 for x in range(-16,17)]))
    g.tube(stations,4 if low else 12,'cane',bamboo)
    if not low:
        # Folded indigo pad over the working shoulder, bound at both ends.
        def pad(t,a,j):
            y = .106*t
            v = pivot+Vector((.052*cos(a),y,-.032-.022*sin(a)-.043*t*t))
            return v, {'clavicle.R':1}, (.165,.231,.262)
        g.tube(np.linspace(-1,1,13),14,'cane',pad)
        for t in [-.802,-.777,-.74,-.714,-.541,-.457,-.301,-.061,.067,.311,.618,.719,.742,.767,.801]:
            def binding(u,a,j):
                w = .032-.011*abs(t)**1.5
                v = pivot+Vector((w*cos(a),u,curve(u)-.016*sin(a)))
                return v, pole_weight(v), (.243,.114,.036) if abs(t)>.4 else (.126,.057,.033)
            g.tube([t-.007,t+.007],12,'cane',binding,caps=False)
    for sign, end in ENDS:
        anchor = rig.data.bones['basket'+end].head_local.copy()
        weight = {'basket'+end:1}
        def weighted(p):
            return weight
        centre = anchor-Z*DROP
        n=10 if low else 32
        # A flared woven wall, double-bound rim and solid bottom.
        def shell(pair,a,j):
            r,h = pair
            tint = (.625,.366,.132) if h<0 else (.753,.441,.172)
            if j>4:
                tint = (.223,.114,.048)
            return centre+Vector((r*cos(a),r*sin(a),h)),weight,tint
        rows = [(.148,-.256),(.187,-.101),(.198,0),(.178,.001)] if low else [
            (.137,-.258),(.157,-.224),(.184,-.116),(.194,-.062),(.198,-.001),
            (.188,.001),(.178,-.095),(.142,-.222)]
        g.tube(rows,n,'twill',shell)
        def hoop(radius,h,thick,color):
            def band(a,b,j):
                r = radius+thick*cos(b)
                p = centre+Vector((r*cos(a),r*sin(a),h+thick*sin(b)))
                return p,weight,color
            g.tube(np.linspace(0,tau,n+1),7,'cane',band,reverse=True,caps=False)
        if not low:
            for r,h,tone,thick in [(.149,-.247,.23,.011),(.162,-.218,.664,.007),
                                    (.19,-.089,.5,.005),(.198,-.031,.313,.007),
                                    (.196,0,.512,.013)]:
                hoop(r,h,thick,(tone,tone*.518,tone*.203))
            # Dark lashings where the rim bears the weight of the load.
            for i in range(16):
                a = tau*i/16
                pts = [centre+Vector((r*cos(a),r*sin(a),h)) for r,h in [
                    (.202,-.042),(.211,.001),(.196,.014),(.181,.001),(.181,-.029)]]
                g.cord(pts,[.004]*5,'cane',weighted,.23,n=5)
        for i in range(3):
            a = tau*i/3
            tie = centre+Vector((.196*cos(a),.196*sin(a),-.013))
            pts = [anchor,tie] if low else [anchor,anchor.lerp(tie,.08),tie,tie-Z*.026]
            g.cord(pts,[.008 if low else .006]*len(pts),'cane',weighted,.239,n=4 if low else 7)
            if not low:
                strop = [centre+Vector((r*cos(a),r*sin(a),h)) for r,h in [
                    (.206,-.02),(.196,-.11),(.167,-.219),(.145,-.261),(.003,-.265)]]
                g.cord(strop,[.006]*5,'cane',weighted,.28,n=6)
        if not low:
            g.cord([anchor+Z*.016,anchor-Z*.008,anchor-Z*.044],
                   [.019,.024,.011],'cane',weighted,.121,n=8)
        # One cloth-wrapped parcel in front, a pair of tied bales behind.
        for side in ([0] if sign<0 or low else [-1,1]):
            size=.16 if not side else .084
            tint=(.785,.623,.446) if side<=0 else (.32,.434,.339)
            def bundle(row,a,j):
                r,h = row
                ripple=.024*cos(7*a+9*h)+.038*sin(11*a+4*h)
                x=.078*side+size*cos(a)*(r+ripple)
                y=(.154 if side else .164)*sin(a)*(r+ripple)
                z=h+.007*cos(a*3)+(.024*side if side else 0)
                return centre+Vector((x,y,z)),weight,tuple(c*(.911+2.43*ripple) for c in tint)
            g.tube([(.83,-.059),(.999,.017),(.373,.065)] if low else [
                (.82,-.087),(.995,-.038),(.97,.016),(.81,.044),(.42,.063),
                (.114,.071),(.181,.093),(.145,.103)],8 if low else 18,'cane',bundle)
            if not low:
                tip = centre+Vector((side*.078,0,.073+side*.024))
                g.cord([tip-X*.023,tip+X*.023],[.009,.008],'cane',weighted,.126,n=5)
