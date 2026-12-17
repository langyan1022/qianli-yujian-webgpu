"""Open a source copy, validate links, then evaluate nine points in the shot."""
import argparse
import json
from pathlib import Path
import sys
import bpy

p=argparse.ArgumentParser()
p.add_argument('--root',type=Path,default=Path('source-assets/characters/lizhu'))
p.add_argument('--project',type=Path,help='Alternative build inside --root')
p.add_argument('--report',type=Path)
args=p.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
root=args.root.resolve()
project=(args.project or root/'LizhuImmortal.blend').resolve()
if not project.is_relative_to(root):raise ValueError('Project outside --root')
assert bpy.app.background and not bpy.data.filepath
bpy.ops.wm.open_mainfile(filepath=str(project),load_ui=False,use_scripts=False)
sc=bpy.context.scene
arm=next(o for o in sc.objects if o.type=='ARMATURE')
bind=(project.parent/arm['original_bind_archive']).resolve()
if not bind.is_relative_to(root) or not bind.is_file() or bind.name!='G_skin.npz':raise ValueError('Invalid bind archive')
archive=bind.parent
rig=json.loads((archive/'G_skin.json').read_text(encoding='utf-8'))
tex=set()
for i in bpy.data.images:
    if i.source!='FILE' or i.packed_file:continue
    t=Path(bpy.path.abspath(i.filepath)).resolve()
    if not t.is_file() or not t.is_relative_to(root) or not i.filepath.startswith('//'):raise ValueError(str((t,t.is_file(),t.is_relative_to(root),i.filepath)))
    tex.add(str(t))
assert len(arm.data.bones)==539
assert len(tex)==45,len(tex)
assert len(rig['correctives'])==8
assert rig['stats']['mesh']['unweighted']==0
assert set(a.name for a in bpy.data.actions)>={'Listen','Resonance'}
assert arm.animation_data.action.name=='Resonance'
clips={a.name:{'name':a.name,'range':list(a.frame_range),'slots':len(a.slots)} for a in bpy.data.actions if a.name in ('Listen','Resonance')}
def vector(p):return [round(c,5) for c in p]
def centre(o,dep):
    m=o.evaluated_get(dep)
    v=m.data.vertices
    return {'vertices':len(v),'pt':vector(m.matrix_world@v[len(v)//3].co)}
frames=[]
for frame in [1,50,101,164,223,320,361,412,451]:
    sc.frame_set(frame);bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    frames.append(dict(frame=frame,bones={n:vector(arm.matrix_world@arm.pose.bones[n].head) for n in ['Head_M','Wrist_R','Elbow_R','joint10_M','joint32_R']},
        meshes={n:centre(bpy.data.objects[n],dg) for n in ['CloudLocks','SilverThreads','RiverSilk','BrowSign','FineGauze','FrostVeil','CloudSleeve','Rivulet','GiltEmbroidery','JadeRice']}))
assert not bpy.data.objects['polySurface3555'].visible_get()
assert all(sc.objects[k].visible_get() for k in ['BrowSign','JadeRice','FrostVeil'])
assert len(sc.objects['CloudSleeve'].data.shape_keys.key_blocks)==37
for piece in ('CloudSleeve','Rivulet','CloudLocks','SilverThreads','BrowSign'):
    assert frames[0]['meshes'][piece]!=frames[4]['meshes'][piece],piece
assert frames[0]['bones']['Wrist_R']!=frames[4]['bones']['Wrist_R']
report={'textures':len(tex),'relative':True,'joints':len(arm.data.bones),'source':rig['stats'],'source_poses':len(rig['correctives']),'clips':clips,'poses':frames,'fps':sc.render.fps}

if args.report:
    args.report.parent.mkdir(parents=True,exist_ok=True)
    args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k!='poses'}))
