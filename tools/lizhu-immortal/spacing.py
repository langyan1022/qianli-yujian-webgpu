"""Keep neighboring opaque strands from sharing a depth sample.

Work on whole ribbons in the authored rest pose. Move both sides, root and
tip together so strand widths, normal fields and blink deltas are preserved.
"""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def neighbours(p,f,region,tol):
    # In millimetres about the brow or hair root. Avoid losing precision
    # when judging separations of a few microns relative to world space.
    q=(p-np.mean(p,axis=0))*1000.
    mesh=BVHTree.FromPolygons(q.tolist(),f.tolist(),all_triangles=True)
    a,b,c=q[f].transpose((1,0,2))
    up=np.cross(b-a,c-a)
    up/=np.maximum(1.e-11,np.linalg.norm(up,axis=1,keepdims=True))
    samples=np.array([(a+b+c)/3,(11*a+2*b+2*c)/15,(2*a+11*b+2*c)/15,(2*a+2*b+11*c)/15])
    normals=[Vector(n) for n in up]
    pairs=set()
    for i in range(len(f)):
        n=normals[i]
        k=region[i]
        for x in samples[:,i]:
            for _,normal,j,dist in mesh.find_nearest_range(x,tol):
                if k==region[j] or abs(n.dot(normal))<.9987:continue
                pairs.add((min(i,j),max(i,j)))
    return np.array(sorted(pairs),dtype=int).reshape((-1,2)),up


def spread(p,f,ids,limit,steps=12,posed=()):
    """Separate pairs by a few microns along the local normal."""
    region=ids[f[:,0]]
    n=int(ids.max())+1
    offset=np.zeros((n,3))
    moved=np.zeros(n,dtype=int)
    for k in range(steps):
        busy=set()
        for sample in (p,*posed):
            pairs,normals=neighbours(sample+offset[ids],f,region,limit*(1.-.339*k/steps))
            for i,j in pairs:
                a,b=region[i],region[j]
                if a in busy or b in busy:continue
                if moved[b]>moved[a]:a,b,i,j=b,a,j,i
                direction=normals[j]
                sign=1 if np.dot(offset[b],direction)<=0 else -1
                offset[b]+=direction*sign*(limit*.001)*(4.917+2.31*k)
                moved[b]+=1
                busy.update((a,b))
        if not busy:break
    print('Fibre spacing:',n,'strands, shifts',np.count_nonzero(moved),
          'peak microns',round(1.e6*np.linalg.norm(offset,axis=1).max(),2),flush=True)
    return (p+offset[ids]).astype(np.float32)
