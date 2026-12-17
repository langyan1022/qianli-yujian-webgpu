"""Adapt the G body on a duplicate. Retain source identity, skin and correctives."""
import math
from math import exp
import bpy
import numpy as np
from loom import sm, sat


def points(block):
    p=np.empty(len(block.data)*3,np.float32)
    block.data.foreach_get('co',p)
    return p.reshape(-1,3)


def blink(co,lash=False):
    """Separate upper/lower lid arcs. Preserve eyeball volume at closure."""
    x,y,z=co.T
    x=np.abs(x)*1000
    z=z*1000-1493
    y=y*1000
    def ramp(a,b,t):
        q=np.clip((t-a)/(b-a),0,1)
        return q*q*(3-2*q)
    u=np.clip((x-15)/25,0,1)
    meet=-3.68+3.83*u*u-.85*np.sin(np.pi*u)
    upper=np.interp(x,[14,16,19,22,25,28,31,34,37,40,43],[ -2,-1.31,2.12,4.61,5.39,6.61,6.27,4.49,2.48,.47,.3])
    lower=np.interp(x,[14,17,20,25,30,34,37,40,43],[-3.,-3.32,-3.49,-3.64,-3.97,-3.,-1.99,-.637,.2])
    opp=ramp(-.52,.52,z-(upper+lower)*.5)
    delta=(meet-upper-.388)*opp+(meet-lower+.144)*(1-opp)
    f=ramp(12.,18.,x)*ramp(45.,38.,x)*ramp(-69,-78,y)
    if lash:
        f=ramp(13.,18.,x)*ramp(46.,37.,x)
        delta-=opp*np.clip(z-upper,0,6)*1.56
    else:
        f*=ramp(-12,-5,z)*ramp(18,6,z)
    out=co.copy()
    out[:,2]+=f*delta*.001
    out[:,1]-=f*(.37+2.96*opp)*.001
    return out


def expression(o):
    # Corrective keys from the Maya transfer stay untouched. These three
    # local deltas are authored here; there is no dependency on Maya drivers.
    if not o.data.shape_keys:o.shape_key_add(name='Basis')
    basis=points(o.data.shape_keys.key_blocks[0])
    key=o.shape_key_add(name='CloseEyes',from_mix=False)
    key.value=0.
    key.data.foreach_set('co',blink(basis,o.name.endswith('_Jiemao')).ravel())
    if o.name!='LizhuBody':return
    x,y,z=(basis*1000).T
    v=np.abs(x)
    weight=np.clip((-y-60)/16,0,1)*np.exp(-((z-1439)/16)**2)
    lips=weight*np.exp(-(v/13.)**3)
    corner=weight*np.exp(-((v-13)/6)**2)
    open_=basis.copy()
    open_[:,2]+=(.42-2.732/(1+np.exp(np.clip((z-1439.4)*2.,-40,40))))*.001*lips
    smile=basis.copy()
    smile[:,2]+=.0027*corner
    smile[:,0]+=.00164*np.sign(x)*corner
    smile[:,1]+=.00136*corner
    for name,shape in [('Speak',open_),('Smile',smile)]:
        key=o.shape_key_add(name=name,from_mix=False)
        key.value=0.
        key.data.foreach_set('co',shape.astype(np.float32).ravel())


def uncover(body):
    # The complete body stays editable. Cut the hidden torso only well
    # inside the bodice, leaving continuous shoulder and underarm skin.
    group=body.vertex_groups.get('Uncovered')
    if group:body.vertex_groups.remove(group)
    selected=[]
    for i,(x,y,z) in enumerate(points(body.data.shape_keys.key_blocks[0])*1000.):
        arm=(z>616 and abs(x)>184) or (z>1155 and abs(x)>110)
        if z>1194 or arm:
            selected.append(i)
    group=body.vertex_groups.new(name='Uncovered')
    group.add(selected,1,'REPLACE')
    mod=body.modifiers.get('Under silk / reversible') or body.modifiers.new('Under silk / reversible','MASK')
    mod.vertex_group=group.name
    mod.threshold=.5
    mod.show_viewport=True


def body_copy(original,collection):
    body=original.copy()
    body.data=original.data.copy()
    body.name='LizhuBody'
    body.data.name='LizhuBody'
    collection.objects.link(body)
    body.hide_set(False)
    body.hide_render=False
    original.hide_set(True)
    original.hide_render=True
    # Waist shaping follows the original centreline. Preserve head, joints,
    # fingers, ankle height and all original corrective offsets exactly.
    basis=points(body.data.shape_keys.key_blocks[0])
    delta=np.zeros_like(basis)
    for i,p in enumerate(basis):
        x,y,z=[1000*float(c) for c in p]
        r=abs(x)
        cut=sm(785,1010,z)*sm(1260,1118,z)*sm(171,122,r)
        h=exp(-((z-1068)/149)**2)
        delta[i,0]=-.001*cut*x*(.016+.047*h)
        delta[i,1]=-.001*cut*(y+39)*(.019+.037*h)
    for key in body.data.shape_keys.key_blocks:
        key.data.foreach_set('co',(points(key)+delta).ravel())
    body.data.vertices.foreach_set('co',(basis+delta).ravel())
    body.data.update()
    uncover(body)
    expression(body)
    return body


def dress(collection):
    base=bpy.data.objects
    keep=('XiaYa','ShangYa','SheTou','L_Jiemao','R_Jiemao','Lei','LeiFu','MeMao','L_Eye','R_Eye')
    # 3555 was the old metal brow ornament. Keep it intact in the archive.
    jewels=('3405','3572','3570','3445')
    shoes=('3357','3359','3369','3353','3362')
    names=keep+tuple('polySurface'+x for x in jewels+shoes)
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH' or 'mayaShape' not in o:continue
        o.hide_render=o.name not in names
        o.hide_set(o.hide_render)
    body=body_copy(base['Shenti'],collection)
    actors=[body]+[base[n] for n in names]
    for name in ('R_Jiemao','L_Jiemao'):expression(base[name])
    for o in actors:
        for m in o.modifiers:
            if m.type=='SUBSURF':
                m.levels=1 if o==body else 0
                m.render_levels=1 if o==body else 0
    return actors
