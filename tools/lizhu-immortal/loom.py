"""Surface and binding helpers for the bridge costume. Drawing units are mm.
Geometry and the rest transforms meet in the unscaled Blender world in metres.
"""
import math
from math import sin, cos, pi, tau, sqrt
from functools import lru_cache
import bpy
from mathutils import Vector, Matrix, Quaternion
import numpy as np


def sat(t):
    return min(1., max(0., t))


def sm(a,b,t):
    v=sat((t-a)/(b-a))
    return v*v*(3.-2.*v)


def mix(a,b,t):
    return a+(b-a)*t


def blend(a,b,t):
    if t<=0: return a
    if t>=1: return b
    d={k:v*(1-t) for k,v in a.items()}
    for k,v in b.items():
        d[k]=d.get(k,0)+v*t
    return d


def norm(d,limit=4):
    chains=sorted(((v,k) for k,v in d.items() if v>1e-5),reverse=True)[:limit]
    total=sum(v for v,_ in chains)
    if not total: raise ValueError('unbound vertex')
    return {k:v/total for v,k in chains}


def weights(rows,t):
    if t<=rows[0][0]: return {rows[0][1]:1.}
    for i in range(1,len(rows)):
        p,a=rows[i-1]
        q,b=rows[i]
        if t<=q: return blend({a:1.},{b:1.},sm(p,q,t))
    return {rows[-1][1]:1.}


def interp(table,t):
    """Cubic Hermite, varying knot intervals and non-overshooting slopes."""
    if t<=table[0][0]: return table[0][1:]
    if t>=table[-1][0]: return table[-1][1:]
    for j,row in enumerate(table[1:]):
        if t<=row[0]: break
    l=table[max(0,j-1)]
    p,q=table[j],table[j+1]
    r=table[min(len(table)-1,j+2)]
    h=q[0]-p[0]
    u=sat((t-p[0])/h)
    def slope(d0,d1):
        return 2*d0*d1/(d0+d1) if d0*d1>0 else 0
    def at(i):
        d=(q[i]-p[i])/h
        x=slope((p[i]-l[i])/(p[0]-l[0]),d) if l!=p else d
        y=slope(d,(r[i]-q[i])/(r[0]-q[0])) if r!=q else d
        return mix(p[i],q[i],u*u*(3-2*u))+u*(1-u)*h*((1-u)*x-u*y)
    return tuple(at(i) for i in range(1,len(p)))


def linear(c):
    return c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4


@lru_cache(maxsize=512)
def colour(k):
    return Vector([linear(((k>>i)&255)/255.) for i in (16,8,0)])


def dye(a,b,t):
    return colour(a).lerp(colour(b),sat(t))


def tone(c):
    return colour(c) if type(c)==int else c


def material(name,rough=.52,metal=0.,silk=0.,two=True):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.use_backface_culling=not two
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value=rough
    p.inputs["Metallic"].default_value=metal
    p.inputs["Sheen Weight"].default_value=silk
    vc=m.node_tree.nodes.new('ShaderNodeVertexColor')
    vc.layer_name="dye"
    vc.location=(-400,210)
    m.node_tree.links.new(vc.outputs[0],p.inputs['Base Color'])
    return m


def bind(o,arm,W):
    # Add in groups of equal weight. Most of the braid and the chest panels
    # are rigid at the roots. Avoid thousands of identical operator calls.
    table={}
    for i,d in enumerate(W):
        for k,v in d.items():
            if v<=1e-6:continue
            table.setdefault(k,{}).setdefault(round(v,6),[]).append(i)
    for k,items in table.items():
        if k not in arm.data.bones: raise KeyError(k)
        # The Maya import marks chain tips without source weights as helpers.
        # Newly weighted garment ends need the same transform as the GLB.
        arm.data.bones[k].use_deform=True
        vg=o.vertex_groups.new(name=k)
        for w,ids in items.items(): vg.add(ids,w,'REPLACE')
    mod=o.modifiers.new('Lizhu / skin','ARMATURE')
    mod.object=arm
    mod.use_deform_preserve_volume=False


class Panel:
    def __init__(self,tag,mat):
        self.name=tag
        self.mat=mat
        self.xyz=[]
        self.uv=[]
        self.colors=[]
        self.weights=[]
        self.faces=[]

    def vert(self,p,w,c,uv):
        self.xyz.append(tuple(q*.001 for q in p))
        self.uv.append(uv)
        self.colors.append((*tone(c),1.))
        self.weights.append(norm(w))
        return len(self.xyz)-1

    def grid(self,nu,nv,fn,closed=False,flip=False):
        start=len(self.xyz)
        width=nu+(0 if closed else 1)
        for j in range(nv+1):
            for i in range(width):
                self.vert(*fn(i/nu,j/nv))
        for j in range(nv):
            for i in range(nu):
                k=start+width*j+i
                q=k+1 if i+1<width else k-nu+1
                face=(k,q,q+width,k+width)
                self.faces.append(face[::-1] if flip else face)

    def cord(self,fn,r,c,n=40,sides=5):
        """Transport a cross-section along a raised embroidered line."""
        path=[fn(j/n) for j in range(n+1)]
        v=Vector((0,0,1))
        frames=[]
        for j,(p,w) in enumerate(path):
            t=(path[min(n,j+1)][0]-path[max(0,j-1)][0]).normalized()
            if abs(t.dot(v))>.993: v=t.orthogonal()
            v=(v-t*v.dot(t)).normalized()
            frames.append((v,t.cross(v)))
        def sample(u,y):
            i=round(y*n)
            a,b=frames[i]
            p,w=path[i]
            radius=r(y) if callable(r) else r
            return p+radius*(cos(u*tau)*a+sin(u*tau)*b),w,c,(u,y)
        self.grid(sides,n,sample,True)

    def bead(self,p,r,w,c,n=10,length=1.):
        def sample(u,t):
            h=(.989*t-.4945)*pi
            q=Vector((r*cos(u*tau)*cos(h),r*sin(u*tau)*cos(h),r*length*sin(h)))
            return q+p,w,c,(u,t)
        self.grid(n,max(4,n//2),sample,True)

    def build(self,collection,arm):
        if not self.xyz:return None
        geo=bpy.data.meshes.new(self.name)
        geo.from_pydata(self.xyz,[],self.faces)
        geo.update()
        ids=np.empty(len(geo.loops),dtype=np.int32)
        geo.loops.foreach_get('vertex_index',ids)
        geo.uv_layers.new(name='warp').data.foreach_set('uv',np.asarray(self.uv,dtype=np.float32)[ids].ravel())
        color=geo.color_attributes.new(name='dye',type='FLOAT_COLOR',domain='POINT')
        color.data.foreach_set('color',np.asarray(self.colors,dtype=np.float32).ravel())
        geo.polygons.foreach_set('use_smooth',np.ones(len(geo.polygons),dtype=bool))
        o=bpy.data.objects.new(self.name,geo)
        collection.objects.link(o)
        geo.materials.append(self.mat)
        bind(o,arm,self.weights)
        geo.update()
        return o
