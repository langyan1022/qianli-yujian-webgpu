"""Convert the source's individual eyebrow and eyelash tubes to fine strips.
Walk the real mesh rings to keep the exact length and direction of each hair.
"""
import numpy as np
from spacing import spread


def chains(mesh):
    links=[set() for _ in mesh.vertices]
    counts=[0]*len(mesh.edges)
    for edge in mesh.edges:
        x,y=edge.vertices
        links[x].add(y)
        links[y].add(x)
    for loop in mesh.loops:counts[loop.edge_index]+=1
    borders={}
    for count,e in zip(counts,mesh.edges):
        if count!=1:continue
        x,y=e.vertices
        borders.setdefault(x,set()).add(y)
        borders.setdefault(y,set()).add(x)
    visited=set()
    for root in borders:
        if root in visited:continue
        stack=[root]
        ring=set()
        while stack:
            v=stack.pop()
            if v in ring:continue
            ring.add(v)
            stack.extend(borders[v])
        result=[]
        while ring:
            result.append(list(ring))
            visited.update(ring)
            ring=set.union(*(links[i] for i in ring))-visited
        if not all(len(r)==len(result[0]) for r in result):
            raise ValueError('unexpected cross-section')
        yield result
    if len(visited)!=len(mesh.vertices):raise ValueError('missing a strand')


def unit(a):
    return a/np.maximum(np.linalg.norm(a,axis=1,keepdims=True),1e-10)


def strip(p,r,roll,depth):
    tangent=unit(np.gradient(p,axis=0))
    front=np.tile([0.,0.,1.],(len(p),1))
    front[:,0]=p[:,0]*9.75
    axis=unit(np.cross(tangent,front))
    # The source is tubular. Rotate its two-vertex section a little about
    # each strand's own tangent so side views don't collapse into a line.
    axis=axis*np.cos(roll)+np.cross(tangent,axis)*np.sin(roll)
    normal=unit(np.cross(axis,tangent))
    p=p+normal*depth
    return np.stack([p-axis*r,p+axis*r],axis=1).reshape(-1,3),np.repeat(normal,2,axis=0)


def ribbons(geo,p,ids,w,deltas,brow):
    triples=[];coords=[];ns=[];uv=[];parents=[]
    keys={k:[] for k in deltas}
    start=0
    rng=np.random.default_rng(7211)
    fibre=[]
    totals=0
    for sequence in chains(geo):
        totals+=1
        steps=min(8 if brow else 6,len(sequence))
        ring=np.array(sequence)[np.linspace(0,len(sequence)-1,steps).round().astype(int)]
        v=p[ring]
        center=v.mean(1)
        radius=np.linalg.norm(v-center[:,None,:],axis=2).max(axis=1,keepdims=True)
        radius=np.clip((1.33 if brow else 1.09)*radius,1.2e-6,.000233)
        roll=rng.uniform(-.893,.893)
        depth=rng.uniform(-.000031,.000031)
        origin,n=strip(center,radius,roll,depth)
        fibre.extend([totals-1]*(2*steps))
        coords.append(origin)
        ns.append(n)
        for key,(dp,_) in deltas.items():
            moved,normal=strip((v+dp[ring]).mean(1),radius,roll,depth)
            keys[key].append((moved-origin,normal-n))
        parents.extend(np.repeat(ring[:,0],2))
        for i in range(steps):
            t=i/(steps-1)
            uv.extend(((0,t),(1,t)))
            if i:
                j=start+2*i
                triples.extend((j-2,j-1,j,j-1,j+1,j))
        start+=2*steps
    if (brow and totals!=510) or (not brow and totals!=1213):
        raise ValueError('The G hair topology has changed.')
    targets={k:[np.asarray(np.concatenate(a),np.float32) for a in zip(*values)] for k,values in keys.items()}
    faces=np.asarray(triples,dtype=np.int32)
    pos=spread(np.concatenate(coords),faces.reshape(-1,3),np.asarray(fibre),.00214)
    return dict(position=pos,
                normal=np.asarray(np.concatenate(ns),np.float32),
                skin=ids[parents],weights=w[parents],uv=np.asarray(uv,np.float32),
                faces=faces,colour=None,targets=targets)
