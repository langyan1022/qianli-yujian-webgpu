"""glTF 2.0 writer for the G rig. No compression on positions or bone poses.
Materials split by UDIM tile. Compact sparse *deltas* encode new expressions.
The original unrestricted weights stay in the local Blender project and NPZ.
"""
import json
import math
import struct
from pathlib import Path
import bpy
import numpy as np
from mathutils import Matrix, Vector, Quaternion
from gesture import perform, face, rig_info, CYCLE, LENGTH

# Blender -Y forward -> Three +Z. Use this only at rest-world boundaries.
AX=Matrix.Rotation(-math.pi/2,4,'X')
NAMES={'body_PiFu · 1001':'Porcelain','body_PiFu · 1002':'Neck',
       'body_PiFu · 1003':'Hands','body_PiFu · 1005':'Fingertips',
       'eye':'Iris','cornea':'Cornea','tear':'Tear','tearline':'TearLine',
       'teeth':'Teeth','brows':'Brows','lashes':'Lashes',
       'Peishi · 1001':'Silver','Peishi · 1001 · 玉石':'Moonstone',
       'Xie · 1001':'SilkBoots','Moon silk':'RiverSilk','Outer train':'FrostVeil',
       'Water sleeves':'CloudSleeve','Ribbon dance':'Rivulet','Sheer arms':'FineGauze',
       'Sword bindi':'BrowSign',
       'Gilt embroidery':'GiltEmbroidery','Rice jade':'JadeRice','Moonlit hair':'CloudLocks'}
TEXTURES={'Porcelain':('face.jpg','face-normal.jpg','face-arm.jpg'),
          'Iris':('iris.png',),'Neck':('skin2.jpg',),'Hands':('skin3.jpg',),
          'Fingertips':('skin5.jpg',),'Teeth':('mouth.jpg',),
          'Silver':('silver.jpg','silver-normal.jpg','silver-orm.jpg'),
          'SilkBoots':('shoes.jpg','shoes-normal.jpg','shoes-orm.jpg')}
# Base in scene-linear RGB, then roughness and metallic factor.
RESPONSE={'Brows':(.046,.027,.023,1.,.562,0.),'Lashes':(.011,.005,.004,1.,.536,0.),
          'TearLine':(.389,.093,.079,1.,.227,0.),'Tear':(.8,.684,.6,.046,.101,0.),
          'Cornea':(.894,.931,.986,.083,.066,0.),
          'Silver':(1.,.983,.879,1.,.803,.847),
          'SilkBoots':(.81,1.,1.,1.,.913,.4),'Iris':(1.,1.,1.,1.,.379,0.),
          'Moonstone':(.062,.62,.602,1.,.183,.154),
          'Porcelain':(1.,1.,1.,1.,.798,0.),
          'BrowSign':(1.,1.,1.,1.,.248,.474),
          'RiverSilk':(1.,1.,1.,1.,.534,.022),
          'GiltEmbroidery':(1.,1.,1.,1.,.392,.626),
          'JadeRice':(1.,1.,1.,1.,.323,.288),
          'CloudLocks':(1.,1.,1.,1.,.517,.086),
          'SilverThreads':(1.,1.,1.,1.,.446,.059)}


ROLLS={'RiverSilk':'moon','FrostVeil':'cloud','CloudSleeve':'cloud','FineGauze':'cloud','Rivulet':'cloud'}


def game(v):
    out=np.asarray(v[:,[0,2,1]],dtype=np.float32)
    out[:,2]*=-1
    return np.ascontiguousarray(out)


def xyzw(q):
    return [q.x,q.y,q.z,q.w]


def gather(items,name,cols,dtype=np.float32):
    a=np.empty(len(items)*cols,dtype)
    items.foreach_get(name,a)
    return a.reshape(-1,cols)


def append(items,value):
    i=len(items)
    items.append(value)
    return i


class File:
    def __init__(self,arm,folder):
        self.dir=Path(folder)
        self.d={k:[] for k in ('bufferViews','accessors','nodes','skins','images',
                               'textures','materials','meshes','animations')}
        self.d.update(asset={'version':'2.0','generator':'Qianli / Lizhu costume and gesture'},
                      scene=0,scenes=[dict(name='Lizhu',nodes=[])])
        self.raw=bytearray()
        self.arm=arm
        self.items={}
        self.cloth={}
        self.rig={}
        self.targets={}
        self.metrics={}
        self.weights={}
        self.build_skeleton()

    def view(self,raw,target=0):
        buf=self.raw
        buf.extend(b'\x00'*(-len(buf)%4))
        v=dict(buffer=0,byteLength=len(raw),byteOffset=len(buf))
        if target:v['target']=target
        buf.extend(raw)
        return append(self.d['bufferViews'],v)

    def acc(self,data,kind='SCALAR',target=0,bounds=False,normalize=False,sparse=False):
        component={np.dtype(k):v for k,v in [(np.float32,5126),(np.uint32,5125),(np.uint16,5123),(np.uint8,5121)]}
        a=np.ascontiguousarray(data)
        if not np.isfinite(a).all():raise ValueError('Nonfinite accessor')
        row=dict(componentType=component[a.dtype],count=len(a),type=kind)
        if normalize:row['normalized']=True
        if bounds:
            row['min']=a.reshape(len(a),-1).min(0).tolist()
            row['max']=a.reshape(len(a),-1).max(0).tolist()
        if sparse:
            ids=np.flatnonzero(np.any(a!=0,axis=1)).astype(np.uint32)
            if len(ids):
                row['sparse']=dict(count=len(ids),indices=dict(bufferView=self.view(ids.tobytes()),componentType=5125),
                                   values=dict(bufferView=self.view(a[ids].tobytes())))
        else:row['bufferView']=self.view(a.tobytes(),target)
        return append(self.d['accessors'],row)

    def tex(self,name):
        p=self.dir/name
        im=dict(name=p.stem,bufferView=self.view(p.read_bytes()),mimeType='image/png' if p.suffix=='.png' else 'image/jpeg')
        return dict(index=append(self.d['textures'],dict(source=append(self.d['images'],im))))

    def pigment(self,roll):
        """Embed one portable 4K/albedo per fabric for viewers without BC7.
        The game adds the 8192px PBR packs on the actor's first approach.
        """
        if roll not in self.cloth:
            src=self.dir/f'{roll}-4k.webp'
            ext='EXT_texture_webp'
            for key in ('extensionsUsed','extensionsRequired'):
                listed=self.d.setdefault(key,[])
                if ext not in listed:listed.append(ext)
            im=dict(name=src.stem,bufferView=self.view(src.read_bytes()),mimeType='image/webp')
            link={ext:dict(source=append(self.d['images'],im))}
            self.cloth[roll]=dict(index=append(self.d['textures'],dict(extensions=link)))
        return self.cloth[roll]

    def mat(self,name):
        if name in self.items:return self.items[name]
        r,g,b,alpha,rough,metal=RESPONSE.get(name,(1.,1.,1.,1.,.619,0.))
        brdf=dict(baseColorFactor=[r,g,b,alpha],metallicFactor=metal,roughnessFactor=rough)
        v=dict(name=name,pbrMetallicRoughness=brdf,
               doubleSided=name not in ('Cornea','Tear','Iris','Porcelain','Neck','Hands','Fingertips'))
        if alpha<1:v['alphaMode']='BLEND'
        maps=TEXTURES.get(name,())
        if maps:brdf['baseColorTexture']=self.tex(maps[0])
        if name in ROLLS:
            roll=ROLLS[name]
            brdf['baseColorTexture']=self.pigment(roll)
            if roll=='cloud':v['alphaMode']='BLEND'
        if len(maps)>1:
            v['normalTexture']={**self.tex(maps[1]),'scale':.472 if name=='Porcelain' else .74}
            orm=self.tex(maps[2])
            v['occlusionTexture']={**orm,'strength':.334}
            brdf['metallicRoughnessTexture']=orm
        self.items[name]=append(self.d['materials'],v)
        return self.items[name]

    def build_skeleton(self):
        bones=list(self.arm.data.bones)
        nodes=self.d['nodes']
        root=append(nodes,dict(name='GuZhuangNv02',children=[]))
        self.d['scenes'][0]['nodes'].append(root)
        world={b.name:AX@b.matrix_local for b in bones}
        ibm=[]
        for i,b in enumerate(bones):
            k=b.name
            m=world[k]
            local=world[b.parent.name].inverted()@m if b.parent else m
            q=local.to_quaternion().normalized()
            n=append(nodes,dict(name=k,translation=list(local.translation),rotation=xyzw(q)))
            self.rig[k]=(i,n,q)
            ibm.append([x for col in m.inverted().col for x in col])
        for b in bones:
            parent=self.rig[b.parent.name][1] if b.parent else root
            nodes[parent].setdefault('children',[]).append(self.rig[b.name][1])
        bind=self.acc(np.asarray(ibm,dtype=np.float32),'MAT4')
        self.d['skins'].append(dict(name='G_Maya_Rest',inverseBindMatrices=bind,
                                    joints=[self.rig[b.name][1] for b in bones],skeleton=root))

    def binding(self,o,geo):
        ids=np.zeros((len(geo.vertices),4),np.uint16)
        weights=np.zeros_like(ids)
        groups={v.index:self.rig[v.name][0] for v in o.vertex_groups if v.name in self.rig}
        worst=0.
        for i,v in enumerate(geo.vertices):
            d=sorted(((g.weight,groups[g.group]) for g in v.groups if g.group in groups and g.weight>0),reverse=True)
            four=d[:4]
            if not four:raise ValueError((o.name,'missing skin',i))
            top=sum(w for w,b in four)
            worst=max(worst,sum(w for w,b in d[4:]))
            total=0
            for j,(w,b) in enumerate(four):
                ids[i,j]=b
                if j:
                    q=round(w*65535/top)
                    total+=q
                    weights[i,j]=q
            weights[i,0]=65535-total
        self.weights[o.name]=worst
        return ids,weights

    def collect(self,o):
        dep=bpy.context.evaluated_depsgraph_get()
        geo=o.evaluated_get(dep).data
        xyz=game(gather(geo.vertices,'co',3))
        ids,w=self.binding(o,geo)
        geo.calc_loop_triangles()
        idx=gather(geo.loops,'vertex_index',1,np.int32).ravel()
        normal=game(gather(geo.corner_normals,'vector',3))
        tris=gather(geo.loop_triangles,'loops',3,np.int32)
        tiles=gather(geo.loop_triangles,'material_index',1,np.int32).ravel()
        names=[m.name for m in geo.materials]
        if geo.uv_layers.active:
            uv=gather(geo.uv_layers.active.data,'uv',2)
        else:uv=np.zeros((len(idx),2),np.float32)
        uv[:,1]=1.-uv[:,1]
        dye=geo.color_attributes.get('dye')
        col=None
        if dye:
            c=gather(dye.data,'color',4)
            col=np.rint(np.clip(c,0.,1.)*255).astype(np.uint8)
        morphs={}
        if o.data.shape_keys:
            for k in o.data.shape_keys.key_blocks:
                if k.name not in ('CloseEyes','Speak','Smile') and not k.name.startswith('Drift'):continue
                k.value=1.
                dep.update()
                target=o.evaluated_get(dep).data
                morphs[k.name]=(game(gather(target.vertices,'co',3))-xyz,
                                game(gather(target.corner_normals,'vector',3))-normal)
                k.value=0.
            dep.update()
        if o.name in ('L_Jiemao','R_Jiemao','MeMao'):
            from lashes import ribbons
            tag=NAMES[names[0]]
            geo=o.evaluated_get(dep).data
            self.targets.setdefault(tag,[]).append(ribbons(geo,xyz,ids,w,morphs,tag=='Brows'))
            return
        for tile in np.unique(tiles):
            label=names[tile]
            tag='SilverThreads' if o.name=='SilverThreads' else NAMES[label]
            faces=tris[tiles==tile]
            if tag=='Cornea':
                a,b,c=xyz[idx[faces]].transpose(1,0,2)
                faces=faces[np.linalg.norm(np.cross(b-a,c-a),axis=1)>2.25e-10]
            loops=faces.ravel()
            # Split only at authored UV seams and hard normals. Index identity
            # is part of the key; nearby facial positions are never welded.
            key=np.column_stack([idx[loops],np.rint(uv[loops]*1e6),np.rint(normal[loops]*1e5)]).astype(np.int32)
            _,start,indices=np.unique(key.view('V'+str(key.dtype.itemsize*key.shape[1])).ravel(),
                                      return_index=True,return_inverse=True)
            pick=loops[start]
            vertices=idx[pick]
            tc=uv[pick].copy()
            if tag=='Tear':tc=xyz[vertices][:,:2]*[9.,65.]+[.5,-96.5]
            tc=tc.astype(np.float32)
            tc[:,0]-=round(float(np.median(tc[:,0]))-.5)
            group=self.targets.setdefault(tag,[])
            deltas={}
            if tag in ('Porcelain','Lashes','CloudSleeve','Rivulet'):
                for key,(dp,dn) in morphs.items():
                    deltas[key]=(dp[vertices],dn[pick])
            group.append(dict(position=xyz[vertices],normal=normal[pick],uv=tc,skin=ids[vertices],weights=w[vertices],
                              colour=col[vertices] if col is not None else None,faces=indices.ravel(),targets=deltas))

    def assemble(self):
        self.driven=[]
        for tag,rows in self.targets.items():
            def cat(k):return np.concatenate([r[k] for r in rows],axis=0)
            p=cat('position')
            faces=[]
            total=0
            for r in rows:
                faces.append(total+r['faces'])
                total+=len(r['position'])
            faces=np.concatenate(faces).astype(np.uint16 if len(p)<65535 else np.uint32)
            attrs={'POSITION':self.acc(p,'VEC3',34962,True),
                   'NORMAL':self.acc(cat('normal'),'VEC3',34962),
                   'TEXCOORD_0':self.acc(cat('uv'),'VEC2',34962),
                   'JOINTS_0':self.acc(cat('skin'),'VEC4',34962),
                   'WEIGHTS_0':self.acc(cat('weights'),'VEC4',34962,normalize=True)}
            if rows[0]['colour'] is not None:
                attrs['COLOR_0']=self.acc(cat('colour'),'VEC4',34962,normalize=True)
            primitive=dict(attributes=attrs,indices=self.acc(faces,target=34963),material=self.mat(tag))
            mesh=dict(name='G_'+tag,primitives=[primitive])
            keys=list(rows[0]['targets'])
            if keys:
                mesh.update(weights=[0.]*len(keys),extras={'targetNames':keys})
                primitive['targets']=[]
                for k in keys:
                    a,b=[np.concatenate([r['targets'][k][i] for r in rows],axis=0) for i in [0,1]]
                    primitive['targets'].append(dict(POSITION=self.acc(a,'VEC3',bounds=True,sparse=True),
                                                    NORMAL=self.acc(b,'VEC3',sparse=True)))
            n=append(self.d['nodes'],dict(name='G_'+tag,mesh=append(self.d['meshes'],mesh),skin=0))
            self.d['scenes'][0]['nodes'].append(n)
            if keys:self.driven.append((n,keys))
            self.metrics[tag]=dict(vertices=len(p),triangles=len(faces)//3,morphs=keys)

    def animate(self,play):
        P,R=rig_info(self.arm)
        tracks={}
        eyes=[]
        duration=LENGTH if play else CYCLE
        seconds=np.linspace(0.,duration,round(30*duration)+1,dtype=np.float32)
        for t in seconds:
            for name,r in perform(P,float(t),play).items():
                target=self.rig[name]
                q=(target[2]@R[name].inverted()@r@R[name]).normalized()
                track=tracks.setdefault(target[1],[])
                v=xyzw(q)
                if track and sum(x*y for x,y in zip(v,track[-1]))<0:
                    v=[-x for x in v]
                track.append(v)
            eyes.append(face(float(t),play))
        samplers,channels=[],[]
        clock=self.acc(seconds,bounds=True)
        def drive(id,path,samples,kind):
            out=self.acc(np.asarray(samples,dtype=np.float32),kind)
            idx=append(samplers,dict(input=clock,output=out,interpolation='LINEAR'))
            channels.append(dict(sampler=idx,target=dict(node=id,path=path)))
        for n,v in tracks.items():drive(n,'rotation',v,'VEC4')
        for n,names in self.driven:
            drive(n,'weights',[v[key] for v in eyes for key in names],'SCALAR')
        self.d['animations'].append(dict(name='Resonance' if play else 'Listen',samplers=samplers,channels=channels))

    def save(self,out):
        self.raw.extend(b'\x00'*(-len(self.raw)%4))
        self.d['buffers']=[dict(byteLength=len(self.raw))]
        raw=json.dumps(self.d,ensure_ascii=False,separators=(',',':'),allow_nan=False).encode('utf-8')
        raw+=b' '*(-len(raw)%4)
        data=struct.pack('<4sIII4s',b'glTF',2,28+len(raw)+len(self.raw),len(raw),b'JSON')
        with Path(out).open('wb') as f:
            f.write(data)
            f.write(raw)
            f.write(struct.pack('<I4s',len(self.raw),b'BIN\x00'))
            f.write(self.raw)
        return dict(joints=len(self.rig),tris=sum(m['triangles'] for m in self.metrics.values()),
                    droppedWeightMax=self.weights,meshes=self.metrics,bytes=Path(out).stat().st_size)


def export(arm,objects,maps,out):
    arm.data.pose_position='REST'
    bpy.context.view_layer.update()
    file=File(arm,maps)
    for o in objects:file.collect(o)
    file.assemble()
    file.animate(False)
    file.animate(True)
    result=file.save(out)
    arm.data.pose_position='POSE'
    bpy.context.view_layer.update()
    return result
