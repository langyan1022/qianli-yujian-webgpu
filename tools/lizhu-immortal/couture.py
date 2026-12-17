"""The editable 8K satin and gauze node trees reference the original PNGs.
They share one set of texture datablocks per roll, even on separate layers.
"""
import bpy
from loom import Panel, material


def cloth(root,tag,label,roll,sheen=.28):
    alpha=roll=='cloud'
    m=material(label,.464,.03,sheen)
    m.diffuse_color=(.762,.868,.96,.3 if alpha else 1.)
    m['weave']=roll
    m['pattern_resolution']=8192
    tree=m.node_tree
    def node(kind,x,y):
        a=tree.nodes.new('ShaderNode'+kind)
        a.location=(x,y)
        return a
    def wire(a,op,b,ip):tree.links.new(a.outputs[op],b.inputs[ip])
    def image(kind,y):
        a=node('TexImage',-954,y)
        a.image=bpy.data.images.load(str(root/f'{roll}-8k-{kind}.png'),check_existing=True)
        a.image.filepath=bpy.path.relpath(bpy.path.abspath(a.image.filepath))
        a.image.colorspace_settings.name='sRGB' if kind=='BaseColor' else 'Non-Color'
        a.label=f'{roll} · 8192 · {kind}'
        a.extension='EXTEND'
        return a
    surface=tree.nodes.get('Principled BSDF')
    vc=next(o for o in tree.nodes if o.type=='VERTEX_COLOR')
    vc.location=(-563,518)
    pigment=image('BaseColor',276)
    normal=image('Normal',-388)
    orm=image('ORM',-48)
    tint=node('MixRGB',-344,261)
    tint.blend_type='MULTIPLY'
    tint.inputs[0].default_value=1.
    wire(pigment,0,tint,1)
    wire(vc,0,tint,2)
    wire(tint,0,surface,'Base Color')
    chain=node('NormalMap',-401,-388)
    chain.inputs['Strength'].default_value=.718
    wire(normal,0,chain,'Color')
    wire(chain,'Normal',surface,'Normal')
    split=node('SeparateColor',-417,-56)
    wire(orm,0,split,'Color')
    wire(split,'Green',surface,'Roughness')
    wire(split,'Blue',surface,'Metallic')
    if alpha:
        m.surface_render_method='DITHERED'
        wire(pigment,'Alpha',surface,'Alpha')
    return Panel(tag,m)
