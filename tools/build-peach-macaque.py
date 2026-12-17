"""Original peach-grove macaque. Run inside a new background Blender process.
The animal_sculpt helpers work in game metres with +Z facing the visitor.
"""
import argparse
import json
from math import sin, cos, exp, pi, hypot, sqrt, atan2
import os
from pathlib import Path
import random
import sys
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from animal_sculpt import (Builder, point as P, game, sm, sat, tau, interp, times, tint,
                           sculpt, bind, painted, preview, animate, export_glb, activate)
from macaque_motion import joints, limbs, sides, tail, durations, pose, stride

parser=argparse.ArgumentParser()
parser.add_argument('--work',type=Path,required=True)
parser.add_argument('--out',type=Path)
parser.add_argument('--source',type=Path)
parser.add_argument('--review',action='store_true')
parser.add_argument('--qa',action='store_true')
args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
work=args.work.resolve()
work.mkdir(parents=True,exist_ok=True)
if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Launch a new --background --factory-startup session for this builder.")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=60
rng=random.Random(451)
gold=(.526,.209,.048)
honey=(.81,.406,.104)
wheat=(.77,.587,.31)
cream=(.88,.741,.494)
umber=(.171,.069,.023)
cocoa=(.059,.022,.011)
lip=(.149,.038,.027)
ebony=(.009,.0043,.003)
ochre=(.432,.147,.07)
flesh=(.614,.26,.164)
rose=(.829,.467,.335)
fingers=(.206,.09,.054)

def skin():
    m=Builder()
    # Closed sculpt around the underlying sternum, pelvis and loping shoulders.
    m.loft([
       (0,.244,.013,.031,.041),(0,.264,-.003,.077,.081),
       (0,.318,-.015,.121,.107),(0,.374,-.013,.128,.117),
       (0,.428,-.005,.119,.112),(0,.497,.011,.116,.106),
       (0,.567,.041,.134,.105),(0,.611,.058,.12,.09),
       (0,.657,.072,.081,.077),(0,.701,.099,.071,.071),
       (0,.764,.126,.067,.059)],axis='y',n=38)
    # Broad forehead, sagittal crest, short projecting muzzle and beard.
    m.loft([
       (0,.655,.143,.039,.041),(0,.683,.151,.082,.078),
       (0,.718,.144,.108,.086),(0,.763,.121,.126,.094),
       (0,.792,.105,.119,.097),(0,.833,.107,.114,.102),
       (0,.869,.101,.101,.091),(0,.895,.092,.083,.071),
       (0,.916,.077,.046,.046),(0,.92,.071,.018,.024)],axis='y',n=42)
    m.ball((0,.791,.093),(.121,.117,.099))
    m.ball((0,.735,.213),(.067,.048,.055))
    m.ball((0,.765,.208),(.033,.05,.038))
    m.ball((0,.789,.201),(.025,.047,.025))
    for s,l in sides:
        m.ball((.077*s,.754,.179),(.043,.056,.044))
        m.ball((.044*s,.817,.188),(.052,.038,.031))
        m.ball((.09*s,.323,-.039),(.064,.079,.066))
        m.ball((.108*s,.589,.052),(.063,.072,.067))
        m.lock([(.101*s,.607,.044),(.149*s,.567,.044),(.184*s,.514,.017),(.213*s,.455,.016)],
               [.061,.057,.046,.039],18,flat=.962)
        m.lock([(.213*s,.455,.016),(.222*s,.43,.044),(.252*s,.39,.101),(.272*s,.35,.164)],
               [.034,.044,.038,.026],16,flat=1.028)
        m.ball((.213*s,.455,.016),(.039,.038,.042))
        m.lock([(.069*s,.357,-.009),(.089*s,.315,.039),(.108*s,.237,.124),(.113*s,.211,.143)],
               [.067,.069,.055,.048],18,flat=1.182)
        m.ball((.113*s,.211,.143),(.051,.053,.054))
        m.lock([(.113*s,.212,.146),(.109*s,.172,.118),(.106*s,.13,.088),(.103*s,.041,.053)],
               [.044,.052,.043,.026],16,flat=1.079)
        m.ball((.103*s,.041,.056),(.029,.031,.029))
    return sculpt(m,'Undercoat',.00276,18400)

def pigment(v):
    x,y,z=game(v)
    X=abs(x)
    warm=sm(.345,.847,y)*.429+.217*sin(24*y+5*x+7*z)
    coat=tint(gold,honey,warm)
    bib=sm(.123,.052,X)*sm(.019,.081,z-.106*(y-.37))*sm(.241,.432,y)
    coat=tint(coat,wheat,bib)
    hood=sm(.637,.755,y)*sm(.941,.858,y)
    coat=tint(coat,cream,hood*sm(.071,.196,z))
    # Bare warm eye mask and muzzle; taper into the pale cheek and chin.
    eye=sm(.076,.041,hypot(X-.039,(y-.792)*1.217))*sm(.143,.199,z)
    chin=sm(.067,.053,hypot(X,(y-.736)*1.552))*sm(.203,.243,z)
    muzzle=max(eye,chin,sm(.789,.759,y)*sm(.208,.252,z))
    coat=tint(coat,tint(flesh,rose,sm(.71,.817,y)),muzzle)
    coat=tint(coat,ochre,sm(.039,.016,hypot(X-.043,y-.799))*eye)
    coat=tint(coat,tint(gold,umber,sm(.846,.897,y)),sm(.829,.874,y))
    cuff=sm(.423,.334,y)*sm(.125,.153,X)*sm(.08,.164,z)*sm(.253,.324,y)
    foot=sm(.197,.061,y)
    coat=tint(coat,tint(umber,fingers,max(foot,cuff)),max(foot,cuff))
    coat=tint(coat,umber,.443*sm(.025,-.059,z))
    stria=.061*sin(x*377+z*179+y*49)+.034*sin(x*911+y*78-z*419)
    return times(coat,.928+stria*(1-muzzle)+rng.uniform(-.052,.057)*(1-muzzle))

def ear(m,s,l):
    name='Ear'+l
    # The cupped pinna sinks into the temple; ear rim and antihelix are
    # continuous, gradually thickening towards the lobe.
    rows=[]
    for r,d in [(.08,.0),(.58,.004),(.84,.013),(1.,.007),(.952,-.004),(.481,-.015),(.071,-.017)]:
        row=[]
        for j in range(22):
            a=j*tau/22
            x=.119+r*(.036*cos(a)+.006*sin(a))
            y=.791+r*.045*sin(a)
            row.append(P(x*s,y,.113+d-(x-.119)*.22))
        rows.append(row)
    m.skin(rows,lambda i,j:[ochre,flesh,rose,flesh,ochre,gold,umber][i],name)
    m.lock([(.113*s,.769,.121),(.134*s,.782,.117),(.135*s,.803,.12),(.125*s,.805,.126)],
           [.002,.0047,.0036,.0023],8,color=rose,bone=name)

def eye(m,s,l):
    # Spherical eyeball with the iris, pupil and amber limbus in one
    # continuous surface. A second parent at the same pivot closes the lid.
    x,y,z=.041*s,.796,.213
    radius=.01985
    shades=[(.006,.003,.001),(.007,.004,.002),ebony,(.204,.074,.011),
            (.367,.146,.039),(.08,.025,.009),ebony,(.091,.042,.019),(.049,.016,.006),cocoa,cocoa]
    rows=[]
    for v in [.067,.233,.402,.442,.636,.71,.793,.867,1.26,2.15,3.034]:
        rows.append([P(x+radius*sin(v)*cos(j*tau/20),y+radius*sin(v)*sin(j*tau/20),z+radius*cos(v))
                     for j in range(20)])
    m.skin(rows,lambda i,j:times(shades[i],1-.444*sin(j*tau/20)),'Eye'+l)
    m.ball((x-.0053,y+.004,z+.0183),(.00284,.00271,.00194),color=(1.22,1.14,.896),bone='Eye'+l,n=9,k=5)
    # Narrow folded lid with a dark lash line, curving under the orbit.
    def lid(angle,bone,cl):
        row=[]
        for pitch,r in [(.617,.0192),(.653,.0216),(.847,.0226),(1.256,.0234),(1.934,.0223),(2.02,.0172),(1.126,.016)]:
            ring=[]
            for j in range(17):
                u=(j/16-.5)*2.995
                ring.append(P(x+r*sin(u),y+angle*r*cos(u)*sin(pitch),z+r*cos(u)*cos(pitch)))
            row.append(ring)
        m.skin(list(map(list,zip(*row))),lambda i,j:cl[j],bone)
    lid(1,'Lid'+l,[cocoa,cocoa,ochre,flesh,rose,flesh,flesh])
    lid(-1,'Head',[cocoa,lip,flesh,rose,rose,flesh,flesh])
    m.lock([(.012*s,.826,.215),(.034*s,.828,.218),(.059*s,.825,.211),(.09*s,.815,.191)],
           [.0015,.0056,.0046,.0011],10,color=times(umber,.68),bone='Brow'+l,flat=.632)
    m.lock([(.008*s,.831,.211),(.033*s,.846,.211),(.072*s,.845,.194),(.102*s,.824,.167)],
           [.002,.012,.013,.0014],9,color=wheat,bone='Brow'+l,flat=.886)

def extremity(m,s,l,fore):
    name=('Arm' if fore else 'Leg')+l+'Pad'
    a,b,c=game(joints[name][0])
    h=.032 if fore else .037
    w=.033 if fore else .037
    d=.054 if fore else .066
    base=(a,b-.008,c+.021)
    m.ball(base,(w,h*.791,d),angle=.257,color=fingers,bone=name,n=13,k=7)
    for j in range(4):
        length=[.039,.049,.044,.031][j]*(.77 if fore else 1)
        x=a+s*(j-1.24)*.01536
        z=c+d-.011
        y=b-.011
        pad=[(x,y,z),(x+s*.002,y-.007,z+length*.579),
             (x+s*.003,y-.0123,z+length),(x+s*.002,y-.018,z+length+.007)]
        m.lock(pad,[.0096,.0082,.0073,.0045],7,
               color=lambda i,j:tint(fingers,flesh,.167*i),bone=name,flat=.899)
    m.lock([(a-s*.019,b-.003,c+.011),(a-s*.043,b-.013,c+.017),
            (a-s*.052,b-.023,c+.033),(a-s*.05,b-.024,c+.043)],
           [.0121,.011,.0091,.0044],7,color=fingers,bone=name,flat=.774)

def hair(m,coat_bvh):
    def lock(root,end,width,base,bone):
        start=P(*root)
        last=P(*end)
        hit,n,_,_=coat_bvh.find_nearest(start)
        direction=last-start
        start=hit-n*.0063
        tangent=(direction-n*direction.dot(n))*(.401 if bone else .345)
        last=hit+tangent+n*.00577
        mid=start.lerp(last,.535)+n*.0045
        m.lock([game(start),game(mid),game(last)],[width*.42,width*.323,.00052],5,
               color=lambda i,j:times(base,(.667,.931,1.11)[i]),bone=bone,flat=.299)
    for s,l in sides:
        for i in range(32):
            t=i/31
            w=.099+.019*sin(pi*t)
            origin=(s*(w-.023),.71+.145*t,.141+rng.uniform(-.021,.028))
            target=(s*(w+rng.uniform(.001,.022)),origin[1]-.036+rng.random()*.046,origin[2]-.039)
            lock(origin,target,.0096+rng.random()*.005,tint(wheat,honey,t*t),'Head')
        for i in range(14):
            x=rng.random()*.079
            z=.144+.034*rng.random()-.23*x
            lock((x*s,.839+.008*sin(i),z),(s*(x+.018),.894+.049*(1-x/.089)*rng.random(),z-.063),
                 rng.uniform(.009,.016),tint(gold,umber,.173+.527*rng.random()),'Head')
        for i in range(12):
            x=rng.random()*.057
            z=.202+rng.random()*.027
            lock((s*x,.718,z),(s*(x+.021),.661-.019*rng.random()+x*.42,z-.028),
                 .0096+rng.random()*.004,tint(cream,wheat,rng.random()),'Head')
        for i in range(32):
            a=i*2.39996
            y=rng.uniform(.47,.596)
            d=.115-.331*(y-.559)**2
            x=abs(cos(a))*d
            z=.024+sin(a)*.106
            origin=(x*s*.817,y,z*.861)
            target=((x*1.058+.02)*s,y-.036-.034*rng.random(),z*1.165-.019)
            lock(origin,target,.009+rng.random()*.013,pigment(P(*origin)),None)

def features(m):
    coat_bvh=BVHTree.FromPolygons(m.v,m.faces,all_triangles=True)
    for s,l in sides:
        ear(m,s,l)
        eye(m,s,l)
        extremity(m,s,l,True)
        extremity(m,s,l,False)
        m.ball((s*.014,.763,.245),(.014,.0115,.012),color=ochre,bone='Head',n=12,k=7)
        m.ball((s*.012,.762,.2567),(.0053,.0047,.0048),color=cocoa,bone='Head',n=10,k=6)

    m.ball((0,.698,.232),(.0435,.021,.022),color=flesh,bone='Jaw',n=18,k=8)
    m.lock([(-.047,.725,.242),(-.029,.718,.259),(0,.716,.264),(.029,.718,.259),(.047,.725,.242)],
           [.0017,.0027,.0033,.0027,.0017],9,color=lip,bone='Head',flat=1.152)
    m.lock([(-.032,.713,.251),(0,.704,.255),(.032,.713,.251)],
           [.0023,.0057,.0023],8,color=ochre,bone='Jaw',flat=1.193)
    # The long tail has a tapered outer coat, with no shell intersections.
    rail=[]
    for k,a in enumerate(tail):
        if k<len(tail)-1:
            rail.extend([a,a.lerp(tail[k+1],.5)])
        else:rail.append(a)
    m.lock([game(v) for v in rail],
           [interp(.033,.018,k/(len(rail)-1)) if k<len(rail)-1 else .0083 for k in range(len(rail))],
           14,color=lambda i,j:times(tint(honey,umber,sm(9,19,i)),.722+.217*sin(j*tau/14)),bone='Tail',flat=.969)
    hair(m,coat_bvh)

def weights(p,hint):
    x,y,z=game(p)
    if hint=='Tail':
        # Fit each tail loop by station rather than by raw height. This
        # still works at the upward curl, where z is no longer monotone.
        best=1e9
        for i,(u,v) in enumerate(zip(tail,tail[1:])):
            d=v-u
            f=sat((p-u).dot(d)/d.length_squared)
            dist=(p-u-d*f).length_squared
            if dist<best:best=dist;t=i+f
        j=min(8,int(t+.5))
        prev='Pelvis' if j==0 else 'Tail%d'%(j-1)
        k=sm(-.5,.5,t-j)
        return {prev:1-k,'Tail%d'%j:k}
    if hint:return {hint:1.}
    X=abs(x)
    l='L' if x>0 else 'R'
    head=sm(.665,.739,y+.413*(z-.113))
    neck=(1-head)*sm(.595,.676,y)
    chest=(1-head-neck)*sm(.386,.531,y)
    body={'Pelvis':1-head-neck-chest,'Chest':chest,'Neck':neck,'Head':head}
    if y>.664:return body
    # Smooth shoulder cap can rotate through a full upward reach. Make
    # arm ownership exclusive below the armpit, where surfaces split.
    boundary=.149-.036*sm(.52,.599,y)
    ramp=.017+.036*sm(.489,.597,y)
    fore=sm(boundary-ramp,boundary+ramp,X)*sm(.674,.555,y)*sm(.268,.344,y)
    if X>.208 and y<.542:fore=1.
    hind=sm(.408,.303,y)*sm(.015,.084,X)
    if y<.216:hind=1
    if y<.324 and z>.094:hind=max(hind,sm(.041,.081,X)*sm(.349,.28,y))
    arm=fore>hind
    k=max(fore,hind)
    if k<.0001:return body
    name=('Arm' if arm else 'Leg')+l
    top,knee,pad,s,_=limbs[name]
    axis=(pad-top).normalized()
    along=(p-knee).dot(axis)
    low=sm(-.056,.046,along)
    paw=sm(-.041,.012,(p-pad).dot((pad-knee).normalized()))
    if arm:paw*=sm(.056,.144,z)
    else:paw=sm(.101,.049,y)
    mix={name:k*(1-low),name+'Lower':k*low*(1-paw),name+'Pad':k*paw*low}
    for bone,value in body.items():mix[bone]=max(0,value*(1-k))
    keep=sorted(mix.items(),key=lambda i:-i[1])[:4]
    total=sum(n for _,n in keep)
    return {bone:v/total for bone,v in keep}

def rest(arm):
    arm.animation_data.action=None
    for pb in arm.pose.bones:pb.matrix_basis=Matrix.Identity(4)
    scene.frame_set(0)
    bpy.context.view_layer.update()

def inspect(obj,arm,clips):
    base=Path(os.environ["BLENDER_SKILLS"])
    for name in ['asset-qa','character-rigging','animation','game-optimization']:
        sys.path.insert(0,str(base/('blender-'+name)/'scripts'))
    import qa_check, mesh_stats, rig_check, loop_check, review_shots
    def dump(name,data):
        (work/(name+'.json')).write_text(json.dumps(data,default=str,indent=2),encoding='utf-8')
    group=[obj.name]
    qa=qa_check.run(objects=group,profile='game',eps=.000026,tol=.00027)
    print('QA',qa['pass'],qa['errors'][:3],qa['warnings'][:4],flush=True)
    dump('rig-qa',qa)
    dump('rig',rig_check.run(armature=arm.name,meshes=group,profile='game'))
    dump('budget',mesh_stats.run(objects=group,budget='web'))
    loops={}
    for name,action in clips.items():
        loops[name]=loop_check.run(object=arm.name,action=name)
    dump('loops',loops)
    rest(arm)
    for mode in ['random','wire']:
        review_shots.run(objects=group,out=str(work/(mode+'.png')),mode=mode,res=352)

def main():
    obj,hints=painted(skin(),pigment,features,'PeachMacaque','M_HoneyCoat')
    # Keep a non-stacked atlas in the editable source. Runtime hair
    # highlights follow rest-space directions, so they do not slide on bends.
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.17,island_margin=.0009,correct_aspect=True,scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    arm=bind(obj,hints,joints,weights,'OrchardMacaque')
    arm.data.display_type='STICK'
    arm.show_in_front=True
    arm['stride']=stride
    bpy.context.view_layer.update()
    print('Shape',len(obj.data.polygons),len(obj.data.vertices),len(arm.pose.bones),flush=True)
    clips={}
    for mode,frames in durations.items():
        clips[mode]=animate(arm,mode,frames*2,joints,pose)
    rest(arm)
    if args.qa:inspect(obj,arm,clips)
    if args.source:
        out=args.source.resolve();out.parent.mkdir(parents=True,exist_ok=True)
        bpy.context.preferences.filepaths.save_version=0
        arm.animation_data.action=clips['Perch']
        scene.frame_end=durations['Perch']*2
        scene.frame_start=0
        scene.frame_set(0)
        bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
        rest(arm)
    if args.out:
        args.out.parent.mkdir(parents=True,exist_ok=True)
        export_glb(args.out.resolve())
    if args.review:
        for name,mode,f,a,mid,w in [
            ('sit','Perch',6,1.37,(0,.36,.045),1.067),
            ('head','Perch',6,1.41,(0,.539,.175),.533),
            ('watch','Watch',27,.675,(0,.32,.12),1.12),
            ('run','Bound',11,.151,(0,.316,.047),1.388),
            ('reach','Pluck',41,.761,(0,.468,.062),1.39),
            ('eat','Eat',25,1.693,(0,.329,.102),1.105),
            ('offer','Offer',49,.249,(0,.381,.076),1.124),
            ('leap','Leap',12,1.113,(0,.272,.153),1.267)]:
            arm.animation_data.action=clips[mode];scene.frame_set(f*2)
            preview(work,name,target=mid,width=w,angle=a,up=.27)
    print('Done',flush=True)

main()
