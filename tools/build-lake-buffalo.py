"""Binhu buffalo for paddy fields. Run in a factory Blender session.
All coordinates in modelling functions use the game frame, in metres.
"""
import argparse
from math import sin, cos, pi, sqrt, hypot, exp
from pathlib import Path
import random
import sys

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
from animal_sculpt import (
    Builder, point, game, tau, sm, sat, interp, tint, times,
    sculpt, painted, preview, bind, T, rx, turn, roll, pivot, between,
    animate, audit, export_glb,
)

parser = argparse.ArgumentParser()
parser.add_argument("--out", required=True, type=Path)
parser.add_argument("--work", type=Path)
parser.add_argument("--preview", action="store_true")
parser.add_argument("--detail", type=float, default=.0075)
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
args.out.parent.mkdir(exist_ok=True, parents=True)
work = args.work or args.out.parent
work.mkdir(exist_ok=True, parents=True)
if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Use a fresh background factory session")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_start = 0
rng = random.Random(71521)


def body():
    m=Builder()
    # Slope from the pin bones to the sacrum, low flank and strong shoulder.
    m.loft([
        (0,.926,-.867,.056,.095),(0,.942,-.82,.164,.182),
        (0,.943,-.702,.273,.268),(0,.934,-.591,.322,.318),
        (0,.927,-.479,.347,.336),(0,.905,-.35,.351,.336),
        (0,.891,-.194,.365,.352),(0,.886,-.039,.378,.363),
        (0,.886,.112,.361,.374),(0,.909,.273,.341,.37),
        (0,.922,.397,.316,.355),(0,.924,.503,.273,.306),
        (0,.907,.594,.209,.235),(0,.93,.674,.149,.167),
        (0,.949,.712,.072,.081)],n=32)
    # A broad ridge over the spine and the exposed points of hip.
    m.loft([(0,1.145,-.747,.042,.038),(0,1.185,-.557,.099,.088),
            (0,1.172,-.292,.091,.076),(0,1.184,.026,.074,.081),
            (0,1.209,.295,.096,.079),(0,1.176,.46,.067,.066)])
    for s in (-1,1):
        m.ball((s*.238,.942,-.599),(.125,.225,.277),.185)
        m.ball((s*.24,1.087,-.458),(.107,.141,.106),-.11)
        m.ball((s*.232,.831,.413),(.118,.17,.261),-.23)
        m.ball((s*.249,.955,.331),(.095,.123,.246),-.486)
        # Widths vary both ways, the wrist and hock have a rear heel.
        m.loft([(s*.193,.068,.456,.046,.053),(s*.19,.123,.432,.043,.049),
                (s*.19,.17,.425,.054,.065),(s*.191,.214,.435,.039,.045),
                (s*.192,.329,.448,.043,.046),(s*.192,.394,.451,.048,.064),
                (s*.192,.449,.457,.058,.073),(s*.194,.517,.436,.065,.071),
                (s*.196,.584,.406,.079,.093),(s*.194,.647,.371,.096,.124),
                (s*.192,.745,.363,.106,.136),(s*.194,.823,.403,.112,.137),
                (s*.192,.971,.418,.103,.137),(s*.188,1.052,.349,.061,.103)],axis='y')
        m.loft([(s*.19,.066,-.614,.046,.051),(s*.19,.122,-.631,.042,.048),
                (s*.19,.173,-.64,.054,.068),(s*.191,.225,-.635,.043,.045),
                (s*.192,.342,-.624,.045,.051),(s*.192,.422,-.641,.054,.069),
                (s*.193,.478,-.643,.064,.091),(s*.195,.52,-.627,.07,.088),
                (s*.197,.55,-.595,.073,.096),(s*.194,.597,-.544,.098,.143),
                (s*.197,.673,-.507,.117,.188),(s*.191,.768,-.527,.143,.23),
                (s*.184,.892,-.548,.166,.25),(s*.18,1.022,-.568,.157,.233),
                (s*.175,1.141,-.58,.101,.195),(s*.18,1.211,-.572,.054,.122)],axis='y')
        m.ball((s*.19,.487,-.708),(.043,.048,.061),.25)
        m.ball((s*.19,.428,.401),(.045,.041,.051))
    # Short, strongly elided throat. Jaw and lips are modelled separately.
    m.loft([(0,.948,.406,.249,.297),(0,.949,.539,.236,.286),
            (0,.939,.652,.205,.243),(0,.955,.786,.169,.198),
            (0,.965,.853,.152,.174),(0,.99,.981,.128,.14),
            (0,.98,1.05,.08,.101)])
    m.loft([(0,.991,.877,.081,.098),(0,.993,.953,.136,.155),
            (0,.976,1.026,.151,.173),(0,.951,1.085,.146,.158),
            (0,.927,1.134,.138,.138),(0,.883,1.18,.115,.121),
            (0,.832,1.224,.103,.109),(0,.782,1.284,.092,.091),
            (0,.747,1.322,.101,.073),(0,.722,1.362,.087,.049)])
    for s in (-1,1):
        m.ball((s*.099,.888,1.032),(.063,.11,.093),-.18)
        m.ball((s*.118,.996,1.103),(.039,.057,.063),-.43)
        m.ball((s*.099,1.013,1.117),(.052,.04,.067),-.31)
        m.ball((s*.082,1.088,.993),(.071,.089,.073))
        m.ball((s*.066,.738,1.322),(.057,.065,.052),-.432)
        m.ball((s*.138,.951,.696),(.06,.207,.124),.224)
    return sculpt(m,'Buffalo',args.detail,14200)


coat=(.035,.032,.031)
slate=(.067,.068,.073)
soot=(.009,.007,.008)
pale=(.429,.368,.309)
horn=(.108,.088,.073)
muzzle=(.031,.026,.028)


def pigment(p):
    x,y,z=game(p)
    ax=abs(x)
    # A darker dorsal line and a warm dusting on the flanks.
    h=sin(9.5*x+4*y)*sin(17*z+5*y)+.6*sin(23*z-33*x+22*y)
    c=tint(coat,slate,sat(.29+.16*h+.54*(y-.66)))
    c=tint(c,soot,.64*sm(.092,.012,ax)*sm(1.11,1.253,y))
    c=times(c,.61+.39*sm(.548,.804,y))
    if y<.78:
        # Light stockings stained at the waterline.
        c=tint(c,pale,.615*sm(.575,.375,y+.027*h)*sm(.106,.27,y))
        c=tint(c,(.108,.066,.035),.735*sm(.308,.148,y+.028*h))
    if .501<z<.928:
        r=z+.118*sm(.945,.72,y)-.661
        band=exp(-((r/.044)**2))+.71*exp(-(((r-.136)/.028)**2))
        c=tint(c,pale,.759*band*sm(1.044,.826,y))
    if z>.89:
        c=tint(c,soot,.42*sm(1.,1.19,z))
        orbit=hypot((y-.969)/.044,(z-1.137)/.051)
        c=tint(c,soot,.847*sm(1.65,.82,orbit)*sm(.097,.143,ax))
        patch=hypot((y-.898)/.038,(z-1.078)/.042)
        c=tint(c,pale,.705*sm(1.22,.31,patch+.085*h)*sm(.111,.151,ax))
        c=tint(c,pale,.396*sm(1.25,.34,hypot((y-1.043)/.022,(z-1.109)/.043))*sm(.126,.163,ax))
        c=tint(c,muzzle,sm(1.26,1.338,z))
    return times(c,rng.uniform(.908,1.092))


def horn_crescent(m,side):
    # Cubic sweep into the rear with growth rings at the triangular base.
    path=[]
    radii=[]
    c0=point(side*.077,1.057,.991)
    c1=point(side*.359,1.163,.936)
    c2=point(side*.683,.99,.435)
    c3=point(side*.358,1.467,.436)
    for i in range(61):
        t=i/60.
        r=1.-t
        path.append(c0*r**3+c1*3*t*r*r+c2*3*t*t*r+c3*t**3)
        radii.append((.084-.034*t-.05*t**3)*(.813+.187*sm(.0,.127,t))*
                     (1.+.048*cos(tau*20*t)*sm(.79,.424,t))+.0016)
    def keratin(i,j):
        t=i/60.
        c=tint(horn,(.213,.173,.12),sm(.026,.309,t))
        c=tint(c,(.011,.009,.011),sm(.337,.921,t))
        return times(c,.788+.199*cos(tau*20*t)*sm(.88,.536,t)+.048*sin(j*.9))
    rings=[]
    axis=Vector((0,0,1))
    for i,v in enumerate(path):
        f=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
        axis=(axis-f*axis.dot(f)).normalized()
        along=f.cross(axis)
        row=[]
        for j in range(13):
            a=tau*j/13.
            r=radii[i]*(1.+.088*cos(a*3)*sm(58.,22.,i))
            row.append(v+(axis*cos(a)*.822+along*sin(a))*r)
        rings.append(row)
    m.skin(rings,keratin,'Head')


def ear(m,s,name):
    rings=[]
    for x,y,z,h,d in [(.101,1.026,.978,.042,.037),(.17,.956,.959,.031,.034),
                      (.232,.948,.949,.058,.034),(.295,.929,.95,.074,.031),
                      (.35,.916,.965,.059,.025),(.399,.919,.967,.036,.016),
                      (.427,.93,.964,.007,.006)]:
        # Upper and lower edges curl forwards. Hollow warm inner skin.
        rings.append([point(x*s,y+cos(t)*h,z+sin(t)*d+.029*cos(t)**2)
                      for t in (j*tau/14 for j in range(14))])
    def flesh(i,j):
        u=sm(0,2,i)*sm(6,4,i)
        if 1<=j<=6:
            return tint(coat,(.235,.147,.11),u*sm(.12,.87,sin(tau*j/14)))
        return tint(slate,soot,j/15.)
    m.skin(rings,flesh,name)
    for i in range(14):
        x=.247+.0107*i+rng.uniform(-.001,.001)
        y=.851+.345*max(0.,x-.317)+.421*max(0.,.285-x)
        m.lock([(x*s,y+.036,.969),((x+.021)*s,y+.01,.988),
                ((x+.038)*s,y-.013*rng.random(),1.002)],
               [.0026,.0018,.0004],5,times(pale,rng.uniform(.19,.65)),name)


def foot(m,x,z,leg):
    # Each hoof has two separate wall/toe profiles and dewclaws.
    for s in (-1,1):
        m.loft([(x+s*.033,0.,z+.037,.028,.083),
                (x+s*.034,.012,z+.039,.031,.087),
                (x+s*.031,.033,z+.028,.032,.084),
                (x+s*.028,.072,z+.004,.029,.066),
                (x+s*.021,.096,z,.024,.049)],axis='y',n=12,
               color=lambda i,j:times(horn,[.24,.517,.36,.741,.937][i]),bone=leg)
        m.ball((x+s*.027,.119,z-.071),(.017,.032,.018),.474,
               color=times(horn,.54),bone=leg,n=9,k=5)


def face(m,s,side):
    horn_crescent(m,s)
    ear(m,s,'Ear'+side)
    def dot(at,scale,c,rx=0,bone='Head',n=15,k=8):
        x,y,z=at
        m.ball((x*s,y,z),scale,rx,c,bone,n,k)
    dot((.132,.977,1.139),(.022,.024,.027),(.014,.009,.008),-.196)
    dot((.141,.976,1.153),(.014,.016,.017),(.027,.012,.006))
    dot((.147,.976,1.16),(.009,.009,.014),(.001,.001,.001))
    dot((.153,.983,1.164),(.0027,.0025,.0045),(.557,.655,.764),n=8,k=5)
    m.lock([(s*.126,.979,1.104),(s*.156,.992,1.131),
            (s*.151,.991,1.153),(s*.113,.967,1.184)],
           [.01,.010,.008,.007],8,soot,'Lid'+side)
    m.lock([(s*.135,.965,1.111),(s*.146,.959,1.133),
            (s*.142,.958,1.154),(s*.119,.963,1.179)],
           [.009,.006,.005,.004],7,times(coat,.53),'Head')
    for j in range(9):
        z=1.131+.003*j
        x=.155-.00071*j
        m.lock([(s*x,.992,z),(s*(x+.013),.998+.005*rng.random(),z-.005)],
               [.0017,.00052],4,soot,'Lid'+side)
    # Dark nostrils set into a broad soft nose.
    dot((.07,.74,1.347),(.057,.057,.05),muzzle,-.365)
    dot((.089,.755,1.375),(.028,.018,.023),(.014,.009,.009),-.57)
    dot((.092,.756,1.378),(.024,.012,.022),(.003,.002,.002),-.6)
    m.lock([(s*.071,.744,1.392),(s*.085,.766,1.397),
            (s*.107,.774,1.38),(s*.117,.766,1.363)],
           [.007,.006,.006,.004],9,times(coat,.816),'Head')
    for i in range(12):
        z=1.298+.005*i+rng.uniform(-.0007,.0007)
        y=.708+.013*sin(4*i)
        m.lock([(s*.085,y,z),(s*.118,y-.004,z+.003),
                (s*(.121+.024*rng.random()),y-.011,z+.009)],
               [.0021,.0012,.0004],5,times(pale,rng.uniform(.24,.55)),'Head')


def features(m):
    for s,side in [(-1,'R'),(1,'L')]:
        foot(m,.19*s,.453,'Front'+side+'Hoof')
        foot(m,.19*s,-.614,'Back'+side+'Hoof')
        face(m,s,side)
    m.ball((0,.722,1.353),(.108,.052,.059),-.172,muzzle,'Head')
    m.ball((0,.677,1.327),(.09,.017,.073),.162,(.009,.006,.006),'Head')
    m.loft([(0,.862,.978,.092,.07),(0,.826,1.073,.131,.081),
            (0,.786,1.12,.103,.069),(0,.738,1.191,.086,.06),
            (0,.691,1.245,.081,.059),(0,.668,1.312,.096,.037),
            (0,.667,1.37,.079,.023)],n=20,
           color=lambda i,j:tint(coat,(.072,.055,.049),sm(2,5,i)),bone='Jaw')
    # Hairs run back from the top of the poll. Sparse to keep the line clean.
    for i in range(91):
        x=rng.uniform(-.095,.095)
        z=rng.uniform(.957,1.082)
        base=1.078-x*x*1.47
        top=base+rng.uniform(.077,.113)
        m.lock([(x,base,z),(x*.96,top-.012,z-.015),(x+.009,top,z-.054)],
               [.0046,.0023,.0004],5,times(coat,rng.uniform(.38,1.614)),'Head')
    m.lock([(0,1.203,-.641),(0,1.164,-.784),(0,1.091,-.838),
            (0,.996,-.882),(0,.872,-.904),(0,.679,-.926),
            (.012,.531,-.934),(.023,.436,-.948),(.01,.342,-.936)],
           [.046,.037,.034,.029,.023,.017,.015,.013,.009],10,
           lambda i,j:tint(coat,soot,sm(4,8,i)),'Tail')
    for i in range(39):
        angle=tau*i/39.
        x=.018*cos(angle)
        z=.019*sin(angle)
        y=rng.uniform(.206,.277)
        m.lock([(.014+x*.225,.54+.035*sin(angle*7),-.932+z*.5),(.022+x,.441+.023*cos(angle*5),-.942+z),
                (.017+1.59*x,.37+.018*sin(angle*3),-.948+1.63*z),(-.016+1.42*x,.302,-.938+1.39*z),
                (-.039+x,y,-.93+z)], [.004,.008,.008,.006,.0004],
               5,times(soot,rng.uniform(.334,1.28)),'Tail')


center=point(0,.92,-.033)
withers=point(0,1.045,.398)
poll=point(0,.994,.973)
dock=point(0,1.129,-.809)
brush=point(0,.61,-.93)
jaw=point(0,.897,1.022)
joints={'Body': (center,None),'Neck': (withers,'Body'),
        'Head': (poll,'Neck'),'Jaw': (jaw,'Head'),
        'Tail': (dock,'Body'),'Brush': (brush,'Tail')}
limbs={}
for side,s in [('L',1),('R',-1)]:
    joints['Ear'+side]=(point(s*.132,.981,.967),'Head')
    joints['Lid'+side]=(point(s*.149,.972,1.137),'Head')
    for front in (True,False):
        name=('Front' if front else 'Back')+side
        x=.19*s
        top=point(x,.724,.373) if front else point(x,.74,-.449)
        knee=point(x,.427,.454) if front else point(x,.475,-.645)
        foot_joint=point(x,.155,.43) if front else point(x,.155,-.638)
        base=point(x,1.13,.312) if front else point(x,1.138,-.552)
        joints[name+'Base']=(base,'Body')
        joints[name]=(top,name+'Base')
        joints[name+'Lower']=(knee,name)
        joints[name+'Hoof']=(foot_joint,name+'Lower')
        phase=(.235 if front else 0)+(.5 if s<0 else 0)
        limbs[name]=(top,knee,foot_joint,front,phase)


def weights(p,hint):
    x,y,z=game(p)
    if hint=='Tail':
        t=sm(1.222,1.026,y)
        w=sm(.764,.467,y)
        return {'Body':1.-t,'Tail':t*(1.-w),'Brush':t*w}
    if hint:return {hint:1.}
    n=sm(.354,.746,z+.39*(y-.966))*sm(.684,.926,y+.88*(z-.63))
    h=sm(.763,.955,z+.118*(y-.92))
    if y>=1.14 or y>.5 and abs(z)<.105 or z>.723:
        return {'Body':(1.-n)*(1.-h),'Neck':n*(1.-h),'Head':h}
    name=('Front' if z>0 else 'Back')+('L' if x>0 else 'R')
    top,knee,foot_joint,front,phase=limbs[name]
    column=sm(.045,.167,abs(x))*sm(.148,.384,abs(z))
    limb=sm(1.127,.637,y)*sm(.744,.508,z)
    limb*=1.-sm(.414,.496,y)*(1.-column)
    limb*=1.-n
    hinge=sm(top.z-.128,top.z+.091,y)
    low=sm(knee.z+.072,knee.z-.059,y)
    shoe=sm(foot_joint.z+.053,foot_joint.z-.061,y)
    return {'Body':1.-limb-n,'Neck':n,name+'Base':limb*hinge,
            name:limb*(1.-low)*(1.-hinge), name+'Lower':limb*low*(1.-shoe),name+'Hoof':shoe}


def step(m,name,u,walk):
    top,knee,hoof,front,offset=limbs[name]
    base=joints[name+'Base'][0]
    # A 1.08 m stride, 68.2% stance. In stance the exact opposite
    # translation of the actor root keeps both claws still on the ground.
    t=(u-offset)%1.
    s=sat((t-.682)/.318)
    dz=walk*1.08*(.341-t+sm(0,1,s))
    lift=walk*.105*sin(pi*s)**2
    f=hoof+point(0,lift,dz)
    a=(top-knee).length
    b=(hoof-knee).length
    z=-top.y+dz*(.555 if front else .358)+(.039 if front else .416)*lift
    reach=sqrt(max(0,(a+b-(.006 if front else .011))**2-(f.y+z)**2))
    height=min(top.z+lift*(.466 if front else .31),f.z+reach)
    shoulder=point(top.x,height,z)
    unit=(f-shoulder).normalized()
    d=(f-shoulder).length
    along=(d*d+a*a-b*b)/(2*d)
    bend=Vector((0,unit.z,-unit.y))*(1 if front else -1)
    k=shoulder+unit*along+bend*sqrt(max(0,a*a-along*along))
    m[name+'Base']=between(top,base,shoulder,m['Body']@base)
    m[name]=between(top,knee,shoulder,k)
    m[name+'Lower']=between(knee,hoof,k,f)
    m[name+'Hoof']=T(f)@rx(.237*walk*sin(tau*s)*sin(pi*s))@T(-hoof)


def pose(mode,u):
    a=tau*u
    walk=float(mode=='Walk')
    feed=sm(.017,.216,u)*sm(.991,.805,u) if mode=='Graze' else 0.
    breathe=.005*sin(a if walk else a*2)
    body=T(point(.014*walk*sin(a-.31),breathe+.011*walk*cos(2*a+.94),0))@pivot(
        center,rx(.008*sin(2*a-.79)*walk)@roll(.033*cos(a+.29)*walk))
    idle=(1.-feed)*(1.-walk)
    yaw=.195*idle*(sin(a)*.826+.52*sin(a*2+.239))+.028*walk*sin(a)+.112*feed*sin(3*a)
    nod=.053*cos(2*a-.164)*walk+.022*sin(3*a)*idle
    m={'Body':body}
    m['Neck']=body@pivot(withers,turn(yaw*.53)@rx(feed*(.888+.019*sin(a*5))+nod))
    m['Head']=m['Neck']@pivot(poll,turn(yaw)@rx(-feed*.087-.61*nod+.013*sin(a*2)))
    chewing=(10 if mode=='Graze' else 6)*a
    m['Jaw']=m['Head']@pivot(jaw,turn(.029*sin(chewing))@rx(.019*(1.-cos(chewing))))
    blink=sm(.965,1.,cos(2*a+.81))*(1.-walk)
    for side,s in [('L',1),('R',-1)]:
        ear='Ear'+side
        lid='Lid'+side
        perk=(.5+.5*sin(2*a+1.57*s))**7
        twitch=sin(6*a+s)*perk
        m[ear]=m['Head']@pivot(joints[ear][0],roll(s*(.163*perk+.215*twitch))@turn(s*.417*twitch))
        m[lid]=m['Head']@pivot(joints[lid][0],roll(1.495*s*blink))
    swat=(.148*sin(a*2)+.61*sin(a*4)*sm(.166,.86,sin(a-.46))) if not walk else .151*sin(a-.61)
    m['Tail']=body@pivot(dock,roll(swat)@rx(.114+.08*walk+.235*abs(swat)))
    m['Brush']=m['Tail']@pivot(brush,roll(.199*cos(a if walk else a*3))@rx(-swat*.23))
    for name in limbs:step(m,name,u,walk)
    return m


def main():
    ox,hints=painted(body(),pigment,features,'Binhu buffalo','Pewter')
    arm=bind(ox,hints,joints,weights,'Binhu')
    bpy.context.view_layer.update()
    audit(ox,work)
    clips={}
    for mode,duration in [('Walk',1),('Rest',6),('Graze',10)]:
        clips[mode]=animate(arm,mode,duration*scene.render.fps,joints,pose)
    arm.animation_data.action=None
    for pb in arm.pose.bones:
        pb.matrix_basis=Matrix.Identity(4)
    scene.frame_set(0)
    bpy.context.view_layer.update()
    export_glb(args.out)
    if args.preview:
        for label,mode,frame,angle,width in [
            ('standing','Rest',17,.455,3.01),('step','Walk',4,-.177,2.93),
            ('head','Rest',31,1.344,1.88),('grazing','Graze',120,.19,3.05)]:
            arm.animation_data.action=clips[mode]
            scene.frame_set(frame)
            target=(0,.915,1.001) if label=='head' else (0,.748,.249)
            preview(work,label,angle=angle,target=target,width=width)


main()
