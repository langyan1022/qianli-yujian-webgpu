"""Build in Blender background mode with --factory-startup, on a project copy.
See source-assets/characters/lizhu/README.md. Source paths are never overwritten.
"""
import argparse
import json
import os
import sys
from pathlib import Path
import bpy
import numpy as np
from bpy_extras import anim_utils

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from fit import dress
from silk import weave
from groom import generate
from gesture import perform, face, rig_info, CYCLE, LENGTH
from skin_glb import export, ROLLS, TEXTURES


def chart(action,owner):
    slot=action.slots.new(id_type=owner.id_type,name=owner.name)
    return slot, anim_utils.action_ensure_channelbag_for_slot(action,slot)


def write(bag,path,index,values,group):
    ch=bag.fcurves.ensure(path,index=index,group_name=group)
    a=np.empty((len(values),2),dtype=np.float32)
    a[:,0]=np.arange(1,len(values)+1)
    a[:,1]=values
    ch.keyframe_points.add(len(a))
    ch.keyframe_points.foreach_set('co',a.ravel())
    for k in ch.keyframe_points:k.interpolation='LINEAR'
    ch.update()


def animate(arm,actors,play):
    duration=LENGTH if play else CYCLE
    action=bpy.data.actions.new('Resonance' if play else 'Listen')
    action.use_fake_user=True
    slot,tracks=chart(action,arm)
    assignments=[(arm,slot)]
    P,R=rig_info(arm)
    steps=round(duration*30)+1
    times=[i/30 for i in range(steps)]
    poses=[perform(P,t,play) for t in times]
    features=[face(t,play) for t in times]
    for name in poses[0]:
        b=arm.pose.bones[name]
        b.rotation_mode='QUATERNION'
        last=None
        v=[]
        for pose in poses:
            q=R[name].inverted()@pose[name]@R[name]
            if last and q.dot(last)<0:q.negate()
            v.append(tuple(q))
            last=q
        for i,axis in enumerate(zip(*v)):
            write(tracks,b.path_from_id('rotation_quaternion'),i,axis,name)
    for obj in actors:
        keys=obj.data.shape_keys
        if not keys:continue
        active=[name for name in features[0] if name in keys.key_blocks]
        if not active:continue
        shape_slot,curves=chart(action,keys)
        assignments.append((keys,shape_slot))
        for name in active:
            key=keys.key_blocks[name]
            write(curves,key.path_from_id('value'),0,[q[name] for q in features],name)
    for owner,s in assignments:
        anim=owner.animation_data_create()
        anim.action=action
        anim.action_slot=s
    return action


def main():
    p=argparse.ArgumentParser()
    p.add_argument('--copy',type=Path,required=True)
    p.add_argument('--maps',type=Path,required=True)
    p.add_argument('--dest',type=Path,required=True)
    p.add_argument('--fabric',type=Path,default=Path('source-assets/characters/lizhu/8k'))
    p.add_argument('--source',action='store_true')
    args=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    out=args.dest.resolve()
    original=args.copy.resolve()
    if not bpy.app.background or bpy.data.filepath:
        raise RuntimeError('Start a fresh background instance.')
    if original.parent==out:raise ValueError('Keep the reference and new files separate.')
    inputs={args.maps/name for group in TEXTURES.values() for name in group}
    inputs.update(args.maps/f'{roll}-4k.webp' for roll in ROLLS.values())
    inputs.update(args.fabric/f'{roll}-8k-{kind}.png' for roll in ROLLS.values() for kind in ('BaseColor','Normal','ORM'))
    missing=[str(path) for path in sorted(inputs) if not path.is_file()]
    if missing:raise FileNotFoundError('Missing game or source maps: '+', '.join(missing))
    bpy.ops.wm.open_mainfile(filepath=str(original),load_ui=False,use_scripts=False)
    out.mkdir(parents=True,exist_ok=True)
    scene=bpy.context.scene
    arm=next(o for o in scene.objects if o.type=='ARMATURE')
    if len(arm.data.bones)!=539:raise ValueError('Expected the G 539-joint source')
    missing=[i.filepath for i in bpy.data.images if i.source=='FILE' and not i.packed_file and not Path(bpy.path.abspath(i.filepath)).is_file()]
    if missing:raise FileNotFoundError(str(missing))
    collection=bpy.data.collections.new("听澜 · 新衣与发束")
    scene.collection.children.link(collection)
    actors=dress(collection)
    panels=weave(collection,arm,args.fabric.resolve())
    for c in scene.objects:
        if c.type=='CURVES':
            c.hide_render=True
            c.hide_set(True)
    hair=generate(collection,arm)
    bpy.context.view_layer.update()
    assets=actors+panels+hair
    report=export(arm,assets,args.maps,out/'spirit.glb')
    (out/'packing.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf-8')
    print('Game',report['joints'],report['tris'],report['bytes'],flush=True)
    if args.source:
        bpy.context.preferences.filepaths.save_version=0
        scene.render.fps=30
        scene.render.fps_base=1
        scene.frame_start=1
        scene.frame_end=1+round(30*LENGTH)
        archive=out/'制作资料'/'G_skin.npz'
        if not archive.is_file():
            archive=original.parent/'制作资料'/'G_skin.npz'
        if not archive.is_file():
            raise FileNotFoundError(archive)
        arm['original_bind_archive']=Path(os.path.relpath(archive,out)).as_posix()
        arm['construction']='GuZhuangNv 02 / 539 source rest joints. New silk, slender fit, original controls preserved only where available.'
        arm['animation_notes']='2 new actions. Original Maya constraints and controllers not imported.'
        for enabled in (False,True):animate(arm,actors+panels,enabled)
        for t,event in [(0.,'廊桥'),(1.25,'侧耳'),(3.55,'桥下回声'),(7.41,'凝光'),(11.96,'交予少侠'),(13.41,'颔首')]:
            scene.timeline_markers.new(event,frame=1+round(30*t))
        scene.frame_set(1)
        bpy.context.view_layer.update()
        # Remap both the original relative images and the new absolute
        # atlas images when saving from the working copy.
        bpy.ops.file.make_paths_relative()
        bpy.ops.wm.save_as_mainfile(filepath=str(out/'LizhuImmortal.blend'),compress=True,relative_remap=True)
    print('Done',flush=True)

main()
