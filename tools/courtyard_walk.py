"""Fit the project's processed CMU 07_01 clip to the courtyard skeletons.

The data used in this project was obtained from mocap.cs.cmu.edu.
The database was created with funding from NSF EIA-0196217.
See public/assets/motion/SOURCE.md for sources and conditions.
"""
import json
from math import cos, sin, pi, tau, asin, sqrt
from pathlib import Path

from mathutils import Quaternion, Vector

ROOT = Path(__file__).resolve().parent.parent
AXIS = Quaternion(Vector((1,0,0)), pi*.5)
UP = Vector((0,1,0))
X = Vector((1,0,0))
SIDES = ((1, '.L', 'Left', 8), (-1, '.R', 'Right', 24))


def smooth(lo, hi, x):
    t = min(1, max(0, (x-lo)/(hi-lo)))
    return t*t*(3-2*t)


def decode():
    """Read only the GLB skeleton hierarchy. No hero geometry is imported."""
    with (ROOT/'public/assets/hero-lixiaoyao.glb').open('rb') as stream:
        stream.seek(12)
        n = int.from_bytes(stream.read(4), 'little')
        assert stream.read(4) == b'JSON'
        nodes = json.loads(stream.read(n).decode('utf-8'))['nodes']
    clip = json.loads((ROOT/'public/assets/motion/cmu-walk.json').read_text(encoding='utf-8'))
    assert clip['clip']['name'] == 'CMU_07_01_InPlace'
    tracks = {t['name'].split('.')[0]: t['values'] for t in clip['clip']['tracks']
              if t['name'].endswith('.quaternion') and not t['name'].startswith('Cloak')}
    assert all(len(row)==33*4 for row in tracks.values())
    parent = {nodes[child]['name']: obj['name'] for obj in nodes for child in obj.get('children', [])}
    by_name = {obj['name']:obj for obj in nodes if 'name' in obj}
    def pose(i):
        world = {}
        def read(key):
            if key not in tracks:
                return AXIS
            if key not in world:
                x,y,z,w = by_name[key].get('rotation',(0,0,0,1)) if i is None else tracks[key][4*i:4*i+4]
                world[key] = read(parent[key]) @ Quaternion((w,x,y,z)).normalized()
            return world[key]
        for key in tracks:
            read(key)
        return world
    return pose(None), [pose(i) for i in range(32)], clip['strideMeters']


def adaptation(rig, mesh, cfg, meta):
    baseline, motion, source_stride = decode()
    rest = {b.name:b.matrix_local.to_quaternion() for b in rig.data.bones}
    offset = {b.name:b.head_local.copy() for b in rig.data.bones}
    loaded = cfg.get('load')
    if loaded:
        from porter_load import bear_load
    parent = {b.name:b.parent.name for b in rig.data.bones if b.parent}
    short = cfg['elder'] or cfg['dress'] in ('knot','braid')
    stride = round(source_stride*(cfg['height']/1.75)*(.873 if loaded else .86 if short else .96),5)
    # Use actual shoe vertices to locate the heel and ball contact planes.
    soles = {s:[v.co.copy()-offset['foot'+s] for v in mesh.data.vertices
                if v.co.x*sign>0 and v.co.z<.065] for sign,s,_,_ in SIDES}
    def towards(name, direction):
        q = rest[name]
        return (q @ UP).rotation_difference(direction.normalized()) @ q
    def transfer(sample, key, name, influence=1.):
        delta = sample[key] @ baseline[key].inverted()
        return Quaternion().slerp(delta, influence) @ rest[name]

    def lower_target(i, sign, s, side, strike):
        sample = motion[i]
        u = (i-strike)%32
        foot = sample[side+'Foot'] @ UP
        thigh, shin = sample[side+'UpLeg'] @ UP, sample[side+'Leg'] @ UP
        a = rig.data.bones['thigh'+s].length
        b = rig.data.bones['calf'+s].length
        # Hold a flat sole through mid-stance. Progressively pivot about
        # the heel on landing and the ball of the foot at push-off.
        roll = (-asin(min(1, max(-1,foot.z)))-.29)*.71
        rise = smooth(12,19,u) if u>=12 else smooth(4,0,u)
        pitch = min(.815,max(-.227,roll))*rise
        swing = smooth(18,23,u)*smooth(32,26,u)
        angle = Quaternion(Vector((0,0,1)), sign*.068) @ Quaternion(X,pitch)
        anchor = Vector((0,.049 if pitch<0 else -.18,-.085))
        bottom = -min((angle@v).z for v in soles[s])
        pivot = (anchor - angle@anchor).y
        # Reconstruct swing clearance from captured thigh/calf directions.
        # Smoothly splice the moving ankle between plant constraints.
        dy = (u-8.38)*stride/32+pivot
        if u>18:
            late = dy-stride
            arc = thigh.y*a + shin.y*b
            dy = dy*(1-swing)+arc*swing if u<24 else late*(1-swing)+arc*swing
        clearance = max(.015,offset['pelvis'].z-.016+a*thigh.z+b*shin.z-bottom)
        dx = offset['foot'+s].x*.79+sign*.008*swing
        return Vector((dx,dy,bottom+min(.103,clearance)*swing)), angle @ rest['foot'+s]

    def hips_for(i):
        hips = transfer(motion[i],'Hips','pelvis', .68)
        delta = hips @ rest['pelvis'].inverted()
        pos = offset['pelvis'].copy()
        pos.x = .023*cos(i*tau/32+pi*.07)
        pos.z -= .018-.009*cos(i*tau/16)
        targets = {}
        for sign,s,side,strike in SIDES:
            goal, foot_rot = lower_target(i,sign,s,side,strike)
            hip = delta @ (offset['thigh'+s]-offset['pelvis'])
            length = rig.data.bones['thigh'+s].length + rig.data.bones['calf'+s].length
            reach = goal-pos-hip
            ceiling = goal.z-hip.z+sqrt(max(0, (length-.003)**2-reach.x**2-reach.y**2))
            pos.z = min(ceiling, pos.z)
            targets[s] = (goal,foot_rot,hip)
        return pos,hips,targets

    steps = [hips_for(i) for i in range(32)]
    # Remove the velocity cusp that a raw min of left/right leg lengths
    # creates at double support. Staying below the envelope keeps feet still.
    z = [sample[0].z for sample in steps]
    for i,(pos,_,_) in enumerate(steps):
        envelope = sum(w*z[(i+j)%32] for j,w in zip(range(-2,3),(1,4,6,4,1)))/16
        pos.z = min(z[i],envelope)

    def stance(world, pos, sign, s, target):
        foot, q, hip = target
        start = pos + hip
        delta = foot-start
        a,b = (rig.data.bones[key+s].length for key in ('thigh','calf'))
        d = delta.length
        assert abs(a-b)<d<a+b
        axis = delta.normalized()
        pole = Vector((.09*sign,-1,0))
        pole = (pole - axis*pole.dot(axis)).normalized()
        adj = .5*(a*a-b*b+d*d)/d
        knee = axis*adj + pole*sqrt(max(0,a*a-adj*adj))
        world['thigh'+s] = towards('thigh'+s, knee)
        world['calf'+s] = towards('calf'+s, delta-knee)
        world['foot'+s] = q

    def apply(pbs, pos, world):
        world['root'] = rest['root']
        for name, rotation in world.items():
            if name == 'root':
                continue
            par = parent[name]
            local = rest[name].inverted() @ rest[par] @ world[par].inverted() @ rotation
            if local.w < 0:
                local.negate()
            pbs[name].rotation_quaternion = local.normalized()
        pbs['pelvis'].location = rest['pelvis'].inverted() @ (pos-offset['pelvis'])

    def walk(pbs, u):
        i = round(u*32)%32
        pose = motion[i]
        pos,hips,targets = steps[i]
        world = {'pelvis':hips}
        for name, key, amount in [('spine','Spine',.8), ('chest','Spine2',.8),
                                  ('neck','Neck',.78), ('head','Head',.86)]:
            world[name] = transfer(pose,key,name,amount)
        for sign,s,side,_ in SIDES:
            stance(world,pos,sign,s,targets[s])
            # The source has shorter sleeves. Clear the gathered tunic while
            # preserving the captured counter-swing rather than stiff arms.
            world['clavicle'+s] = transfer(pose,side+'Shoulder','clavicle'+s,.84)
            for name,key in [('upperarm','Arm'),('forearm','ForeArm'),('hand','Hand')]:
                direction = pose[side+key] @ UP
                direction.y *= .80 if short else .92
                if key=='Arm':
                    direction.x = .18*sign + .26*direction.x
                elif key=='ForeArm':
                    direction.x = .52*direction.x + .02*sign
                else:
                    direction.x = .40*direction.x
                world[name+s] = towards(name+s,direction)
        if loaded:
            bear_load(world,pos,u,True,rest,offset,parent)
        apply(pbs,pos,world)

    def idle_feet(pbs,u):
        # Keep the shoes planted while breathing. The upper body remains
        # keyframed and can be overlaid with a hand task at runtime.
        breath = sin(tau*u)
        pos = offset['pelvis']+Vector((.006+.003*breath,0,-.008+.001*breath))
        hips = rest['pelvis']
        world = {'pelvis':hips}
        for sign,s,_,_ in SIDES:
            foot = offset['foot'+s].copy()
            foot.y += sign*.044
            hip = offset['thigh'+s]-offset['pelvis']
            stance(world,pos,sign,s,(foot,rest['foot'+s],hip))
        if loaded:
            bear_load(world,pos,u,False,rest,offset,parent)
        apply(pbs,pos,world)

    return walk, idle_feet, stride
