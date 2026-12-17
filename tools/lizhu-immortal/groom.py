"""Hair ribbons from the original clumps, with the user's high ponytail.
Thin ribbons preserve the fringe, wider strips carry the interior colour.
No hair textures or substitute hairstyle from a third-party library.
"""
from math import sin, cos, pi
import random
from mathutils import Vector, Quaternion
from spacing import spread
from gesture import pose
import numpy as np
import bpy
from loom import Panel, material, weights, sat, sm, colour, dye

sources=[
    # curves, locks, flyaways, segments, half width in mm
    ('Hair01_des',1238,923,21,2.51),
    ('Bianzi_de',481,462,20,2.33),
    ('Liu_Hai_des',268,294,16,1.78),
    ('LiuHhai02',268,294,16,1.78),
    ('FaWei_des',44,92,11,.97)]
braid=[(0,'Head_M'),(.106,'joint3_M'),(.228,'joint4_M'),(.318,'joint5_M'),
       (.505,'joint6_M'),(.667,'joint7_M'),(.811,'joint8_M'),(.94,'joint9_M'),(1.,'joint10_M')]


def generate(collection,arm):
    rng=random.Random(17481)
    mat=material('Moonlit hair',.427,.074,.41)
    mass=Panel('CloudLocks',mat)
    silk=Panel('SilverThreads',mat)
    normals={mass:[],silk:[]}
    head=Vector((0,-16,1516))
    back=Vector((0,101,1433))
    for name,layers,filaments,n,base in sources:
        o=bpy.data.objects[name]
        data=o.data
        xyz=np.empty(len(data.points)*3,dtype=np.float32)
        data.attributes['position'].data.foreach_get('vector',xyz)
        xyz=xyz.reshape(len(data.curves),-1,3)
        count=xyz.shape[1]
        if count!=64:raise ValueError('Re-sample the reference guides to 64 points.')
        strand=name=='Bianzi_de'
        # Keep a representative of every original guide as well as the fine
        # variation created by the reconstruction.
        ids=np.empty(len(data.curves),dtype=np.int32)
        if 'guide_id' in data.attributes:
            data.attributes['guide_id'].data.foreach_get('value',ids)
            samples=list(map(int,np.unique(ids,return_index=True)[1]))
        else:samples=[]
        used=set(samples)
        extra=[i for i in range(len(data.curves)) if i not in used]
        rng.shuffle(extra)
        picks=(samples+extra)[:layers+filaments]
        for j,key in enumerate(picks):
            fine=j>=layers
            under=(name in ('Hair01_des','Bianzi_de') and j<layers*.376)
            batch=silk if fine else mass
            glint=rng.random()**1.65
            scale=base*(.638+rng.random()*.49) if not fine else .102+.148*rng.random()
            twist=rng.uniform(-.59,.59)
            if fine:twist*=2.01
            if under:scale*=1.91
            steps=n-4 if fine else n
            pos=[o.matrix_world@Vector(xyz[key,round(i*63/steps)])*1.e3 for i in range(steps+1)]
            root=colour(0x626f82).lerp(colour(0x91a5b5),glint)
            core=dye(0x9cabb4,0xe6e4df,.13+.824*glint)
            tip=dye(0x7dafb4,0xd6ecea,.19+.81*glint)
            if fine:core=core.lerp(colour(0xe0e8e7),.388)
            if under:core=core.lerp(colour(0xb5bcbc),.779)
            offset=len(batch.xyz)
            prev=None
            for k,p in enumerate(pos):
                t=k/steps
                tangent=(pos[min(steps,k+1)]-pos[max(0,k-1)]).normalized()
                centre=back if strand else head
                out=p-centre
                if strand:out.z*=.081
                nrm=(out-tangent*tangent.dot(out)).normalized()
                if k==0 and nrm.length<.85:nrm=Vector((1,0,0))
                side=tangent.cross(nrm).normalized()
                if prev is not None:
                    parallel=(prev-tangent*prev.dot(tangent)).normalized()
                    if side.dot(prev)<0:side.negate()
                    side=parallel.lerp(side,.433).normalized()
                if side.length<.8:side=tangent.orthogonal().normalized()
                prev=side
                side=Quaternion(tangent,twist+.261*sin(4*t+key*.161))@side
                normal=side.cross(tangent).normalized()
                if nrm.dot(normal)<0:normal.negate()
                width=scale*(.173+.827*sm(0,.179,t))*(1-.96*sm(.534,1,t))
                if name=='Hair01_des':width*=1.05+.657*sm(.52,1,t)
                if under:width*=1.19*sm(.011,.214,t)*sm(1,.873,t)+.086
                if not strand and not fine:p=p-nrm*(.289+1.12*sm(.3,1,t))
                # Sink the squared cross-sections at the part into the
                # scalp. Fine strands grow out first, then carry the lock.
                if not strand and p.y<-42. and p.z>1518. and t<.164:
                    start=sm(.15,.0,t)
                    p=p-(p-head).normalized()*2.96*start
                    width*=1.-.819*start
                if under:p=p-nrm*(.5+3.4*sin(pi*t))
                if fine:p=p+nrm*(.044+1.621*sin(pi*t)**2*rng.random()*.326)
                if strand:
                    width*=1.24
                    w=weights(braid,t)
                else:w={'Head_M':1.}
                c=root.lerp(core,sm(.013,.356,t))
                if strand:c=c.lerp(tip,sm(.456,.961,t))
                c=c*(.86+.091*sin(t*9.28)+.072*sin(t*3.73+j*.64))
                for sign in [-1,1]:
                    batch.vert(p+sign*side*width,w,c,((1+sign)*.5,t))
                    normals[batch].append(tuple((normal+side*sign*.207).normalized()))
                if k:
                    a=offset+(k-1)*2
                    batch.faces.append((a,a+1,a+3,a+2))
    result=[]
    for b in [mass,silk]:
        o=b.build(collection,arm)
        o.data.normals_split_custom_set_from_vertices(normals[b])
        o.data.update()
        result.append(o)
    # Solve the mass and fine highlights together, before animation export.
    vertices=[];triangles=[];strands=[]
    count=index=0
    for batch,o in zip((mass,silk),result):
        g=o.data
        g.calc_loop_triangles()
        faces=np.empty((len(g.loop_triangles),3),dtype=np.int32)
        g.loop_triangles.foreach_get('vertices',faces.ravel())
        triangles.append(faces+count)
        vertices.extend(v.co[:] for v in g.vertices)
        u=np.asarray([uv[1] for uv in batch.uv])
        group=np.cumsum(u[::2]==0)-1+index
        strands.extend(np.repeat(group,2))
        count+=len(g.vertices)
        index=group[-1]+1
    # A pair at the hair tie can separate in rest, then converge once the
    # idle bends the plait. Include the actual skin in that pose as well.
    state=[(b,b.rotation_mode,b.matrix_basis.copy()) for b in arm.pose.bones]
    try:
        pose(arm,[],0.,False)
        bpy.context.view_layer.update()
        dg=bpy.context.evaluated_depsgraph_get()
        preview=np.array([v.co[:] for o in result for v in o.evaluated_get(dg).data.vertices])
    finally:
        for b,mode,mat in state:
            b.rotation_mode=mode
            b.matrix_basis=mat
        bpy.context.view_layer.update()
    p=spread(np.asarray(vertices),np.concatenate(triangles),np.asarray(strands),.00256,steps=6,posed=(preview,))
    first=0
    for o in result:
        end=first+len(o.data.vertices)
        o.data.vertices.foreach_set('co',p[first:end].ravel())
        o.data.update()
        first=end
    return result
