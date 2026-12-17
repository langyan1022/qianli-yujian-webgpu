"""Offline mesh, skin and clip helpers for the landscape's four-legged animals.
Coordinates in modelling code are x right, y up and z forward in metres.
Only import this module inside Blender. It never resets the active file.
"""
from math import sin, cos, pi, atan2
import json
import os
import random
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

tau = 2*pi
def point(x,y,z):
    return Vector((x,-z,y))

def game(p):
    return (p.x,p.z,-p.y)

def sat(x):
    return max(0., min(1., x))

def sm(a,b,x):
    t = sat((x-a)/(b-a))
    return t*t*(3-2*t)

def interp(a,b,t):
    return a+(b-a)*t

def tint(a,b,t):
    return tuple(interp(x,y,t) for x,y in zip(a,b))

def times(a,v):
    return tuple(x*v for x in a)

def activate(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

def tidy(mesh):
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts)>3])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

class Builder:
    def __init__(self):
        self.v=[]
        self.faces=[]
        self.paint=[]
        self.bind=[]
        self.strands=[]
    def add(self,v,color=None,bone=None):
        self.v.append(v)
        self.paint.append(color)
        self.bind.append(bone)
    def skin(self,rings,color=None,bone=None):
        first=len(self.v)
        n=len(rings[0])
        for i,row in enumerate(rings):
            off=len(self.v)
            for j,p in enumerate(row):
                self.add(p,color(i,j) if callable(color) else color,bone)
                if not i:continue
                a=off+j
                b=off+(j+1)%n
                self.faces.append((a-n,b-n,b,a))
        self.faces.append(tuple(reversed(range(first,first+n))))
        self.faces.append(tuple(range(off,off+n)))
    def loft(self,sections,axis='z',n=24,color=None,bone=None):
        rings=[]
        for x,y,z,w,d in sections:
            p=point(x,y,z)
            a=point(w,0,0)
            b=point(0,d,0) if axis=='z' else point(0,0,d)
            rings.append([p+a*cos(tau*j/n)+b*sin(tau*j/n) for j in range(n)])
        self.skin(rings,color,bone)
    def ball(self,p,r,angle=0,color=None,bone=None,n=20,k=12):
        mid=point(*p)
        u,v,w=r
        rot=Matrix.Rotation(angle,3,'X')
        rings=[]
        for i in range(k+1):
            a=(i/k-.5)*(pi-.055)
            rings.append([mid+rot@point(u*cos(a)*cos(tau*j/n),v*sin(a),w*cos(a)*sin(tau*j/n))
                          for j in range(n)])
        self.skin(rings,color,bone)
    def lock(self,knots,radii,n=5,color=None,bone=None,flat=.8):
        path=[point(*p) for p in knots]
        axis=Vector((1,0,0))
        rings=[]
        for i,p in enumerate(path):
            f=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
            if abs(f.dot(axis))>.98: axis=Vector((0,0,1))
            axis=(axis-f*axis.dot(f)).normalized()
            v=f.cross(axis)
            a=(len(self.v)*.277+.146*i) if n==5 else 0.
            rings.append([p+(axis*cos(a+tau*j/n)+v*(flat*sin(a+tau*j/n)))*radii[i] for j in range(n)])
        if n==5:self.strands.append((len(self.v),len(rings)*n))
        self.skin(rings,color,bone)
    def object(self,name):
        me=bpy.data.meshes.new(name)
        me.from_pydata(self.v,[],self.faces)
        tidy(me)
        obj=bpy.data.objects.new(name,me)
        bpy.context.collection.objects.link(obj)
        return obj

def sculpt(raw,label,detail,triangles):
    obj=raw.object(label)
    activate(obj)
    obj.data.remesh_voxel_size=detail
    obj.data.remesh_voxel_adaptivity=0
    bpy.ops.object.voxel_remesh()
    print('Remeshed',len(obj.data.polygons),'quads')
    smooth=obj.modifiers.new('Soften transitions','SMOOTH')
    smooth.factor=.77
    smooth.iterations=12
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm,faces=list(bm.faces))
    bm.to_mesh(obj.data)
    bm.free()
    collapse=obj.modifiers.new('Runtime skin','DECIMATE')
    collapse.ratio=min(1,triangles/len(obj.data.polygons))
    bpy.ops.object.modifier_apply(modifier=collapse.name)
    smooth=obj.modifiers.new('Refine contour','SMOOTH')
    smooth.factor=.28
    smooth.iterations=2
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    obj.data.update()
    return obj

def painted(obj,pigment,features,label,finish):
    raw=Builder()
    mesh=obj.data
    for v in mesh.vertices:raw.add(v.co.copy(),pigment(v.co))
    raw.faces.extend(tuple(f.vertices) for f in mesh.polygons)
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.meshes.remove(mesh)
    features(raw)
    animal=raw.object(label)
    mesh=animal.data
    comb(mesh,raw.strands)
    # Stable body-space coordinates for the fine hair texture.
    layer=mesh.uv_layers.new(name='Coat')
    for loop in mesh.loops:
        x,y,z=game(mesh.vertices[loop.vertex_index].co)
        layer.data[loop.index].uv=((z+.28*x+1.22)*.383,(y+.33*x+.142)*.414)
    colors=mesh.color_attributes.new('Col','FLOAT_COLOR','POINT')
    for i,color in enumerate(raw.paint):
        colors.data[i].color=(*color,1.)
    for poly in mesh.polygons:poly.use_smooth=True
    mat=bpy.data.materials.new(finish)
    nodes=mat.node_tree.nodes
    vc=nodes.new('ShaderNodeVertexColor')
    vc.layer_name='Col'
    shader=nodes.get('Principled BSDF')
    shader.inputs["Roughness"].default_value=.59
    mat.node_tree.links.new(vc.outputs[0],shader.inputs['Base Color'])
    mesh.materials.append(mat)
    return animal, raw.bind

def preview(work,name,side=1,target=(0,1.,.03),width=3.23,angle=.18,up=.15):
    scene=bpy.context.scene
    camera=bpy.data.objects.new("Portrait",bpy.data.cameras.new("Portrait"))
    scene.collection.objects.link(camera)
    scene.camera=camera
    camera.data.type='ORTHO'
    camera.data.ortho_scale=width
    mid=point(*target)
    camera.location=mid+point(4*cos(angle)*side,up,4*sin(angle))
    camera.rotation_euler=(mid-camera.location).to_track_quat('-Z','Y').to_euler()
    scene.render.engine='CYCLES'
    scene.cycles.device='CPU'
    scene.cycles.samples=4
    scene.cycles.max_bounces=2
    scene.cycles.use_denoising=True
    scene.render.threads_mode='FIXED'
    scene.render.threads=5
    scene.render.resolution_x=1136
    scene.render.resolution_y=838
    scene.render.resolution_percentage=100
    if not scene.world:
        scene.world=bpy.data.worlds.new('Overcast')
        scene.world.color=(.36,.42,.45)
    scene.view_settings.view_transform='AgX'
    def softbox(energy,x,y,z):
        data=bpy.data.lights.new("Skylight", type='AREA')
        data.energy=energy
        data.shape='DISK'
        data.size=3
        lamp=bpy.data.objects.new("Skylight",data)
        scene.collection.objects.link(lamp)
        lamp.location=point(x,y,z)
        lamp.rotation_euler=(point(0,1,0)-lamp.location).to_track_quat('-Z','Y').to_euler()
        return lamp
    tmp=[softbox(500,3,5,-1.3),softbox(610,-1.5,3.8,1.7),softbox(140,2,1.2,4.3)]
    bpy.ops.mesh.primitive_plane_add(size=42,location=(0,0,-.003))
    floor=bpy.context.object
    stone=bpy.data.materials.new('Oyster')
    stone.diffuse_color=(.51,.483,.457,1.)
    floor.data.materials.append(stone)
    tmp.append(floor)
    scene.render.filepath=str(work/(name+'.jpg'))
    scene.render.image_settings.file_format="JPEG"
    scene.render.image_settings.quality=95
    bpy.ops.render.render(write_still=True)
    for p in tmp+[camera]:
        bpy.data.objects.remove(p,do_unlink=True)

def comb(me,strands):
    # Offset only tangential, near-coincident locks by a fraction of a
    # millimetre. A rigid shift per lock preserves the taper and highlights.
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import intersect_point_tri
    me.calc_loop_triangles()
    by_vertex={i:(start,n) for start,n in strands for i in range(start,start+n)}
    tris=[tuple(tri.vertices) for tri in me.loop_triangles]
    r=random.Random(1137)
    for _ in range(16):
        verts=[v.co.copy() for v in me.vertices]
        bvh=BVHTree.FromPolygons(verts,tris,all_triangles=True)
        move=set()
        for i,t in enumerate(tris):
            a,b,c=[verts[j] for j in t]
            center=(a+b+c)/3
            n=(b-a).cross(c-a).normalized()
            for p in (center,center.lerp(a,.6),center.lerp(b,.6),center.lerp(c,.6)):
                for _,n2,k,_ in bvh.find_nearest_range(p,.000057):
                    other=tris[k]
                    if i==k or by_vertex.get(t[0])==by_vertex.get(other[0]) or abs(n.dot(n2))<.99896:
                        continue
                    u,v,w=[verts[j] for j in other]
                    q=p-n2*n2.dot(p-u)
                    if intersect_point_tri(q,u,v,w) is not None:
                        move.add(by_vertex[max(i for i in (t[0],other[0]) if i in by_vertex)])
        if not move:break
        for start,num in sorted(move):
            delta=Vector(tuple(r.uniform(-.0015,.0015) for _ in range(3)))
            for i in range(start,start+num):me.vertices[i].co+=delta
        me.update()

def bind(animal,hints,joints,weights,label):
    scene=bpy.context.scene
    data=bpy.data.armatures.new("Stable skeleton")
    arm=bpy.data.objects.new(label,data)
    scene.collection.objects.link(arm)
    activate(arm)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(origin,parent) in joints.items():
        bone=data.edit_bones.new(name)
        bone.head=origin
        bone.tail=origin+Vector((0,.085,0))
        bone.use_deform=True
        if parent:bone.parent=data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in arm.pose.bones:
        pb.rotation_mode='QUATERNION'
    animal.parent=arm
    groups={name:animal.vertex_groups.new(name=name) for name in joints}
    for v,hint in zip(animal.data.vertices,hints):
        w=weights(v.co,hint)
        assert abs(sum(w.values())-1)<.00001
        for name,strength in w.items():
            if strength>0.00001: groups[name].add([v.index],strength,'REPLACE')
    mod=animal.modifiers.new('Skin','ARMATURE')
    mod.object=arm
    arm.animation_data_create()
    return arm

T=Matrix.Translation
def rx(angle):
    return Matrix.Rotation(angle,4,'X')

def turn(angle):
    return Matrix.Rotation(angle,4,'Z')

def roll(angle):
    return Matrix.Rotation(angle,4,'Y')

def pivot(p,r):
    return T(p)@r@T(-p)

def between(a,b,aa,bb):
    def ang(v):return atan2(v.z,-v.y)
    return T(aa)@rx(ang(b-a)-ang(bb-aa))@T(-a)

def animate(arm,name,frames,joints,pose):
    act=bpy.data.actions.new(name)
    act.use_fake_user=True
    arm.animation_data.action=act
    arm.animation_data.action_slot=act.slots.new(id_type='OBJECT',name=arm.name)
    prev={}
    for frame in range(frames+1):
        m=pose(name,frame/frames)
        for key,(_,parent) in joints.items():
            pb=arm.pose.bones[key]
            rest=pb.bone.matrix_local
            delta=m[parent].inverted()@m[key] if parent else m[key]
            mat=rest.inverted()@delta@rest
            q=mat.to_quaternion()
            if key in prev and prev[key].dot(q)<0:
                q.negate()
            prev[key]=q
            pb.rotation_quaternion=q
            pb.location=mat.translation
            pb.keyframe_insert(data_path="rotation_quaternion",frame=frame,group=key)
            pb.keyframe_insert(data_path="location",frame=frame,group=key)
    return act

def audit(obj,work):
    if 'BLENDER_SKILLS' not in os.environ:
        return
    sys.path.insert(0,str(Path(os.environ['BLENDER_SKILLS'])/'blender-asset-qa'/'scripts'))
    import qa_check
    result=qa_check.run(objects=[obj.name],profile='game',eps=.00005,tol=.0001)
    print("QA",result["errors"][:3],result["warnings"][:3])
    (work/'rig-qa.json').write_text(json.dumps(result,default=str),encoding='utf-8')

def export_glb(output,vertex_color='MATERIAL'):
    bpy.ops.export_scene.gltf(
        filepath=str(output), export_format='GLB', export_yup=True,
        export_apply=False, export_skins=True, export_def_bones=True,
        export_vertex_color=vertex_color,
        export_animations=True, export_animation_mode="ACTIONS",
        export_force_sampling=True, export_optimize_animation_size=True,
        export_cameras=False, export_lights=False, export_texcoords=True)
