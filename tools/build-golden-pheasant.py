"""Golden pheasant. Run inside a factory Blender session.
All coordinates in modelling functions use the game frame, in metres.
"""
import argparse
from math import sin, cos, pi, sqrt, hypot, exp, atan2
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
parser.add_argument("--detail", type=float, default=.00243)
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
rng = random.Random(710711)


# Pigments in linear light.
wine=(.199,.014,.008)
scarlet=(.484,.032,.008)
eclipse=(.011,.007,.006)
sable=(.061,.02,.012)
teal=(.014,.094,.065)
blue=(.017,.056,.159)
bronze=(.233,.103,.027)
straw=(.666,.38,.075)
amber=(.664,.171,.013)
gold=(.839,.421,.015)
ivory=(.758,.569,.282)


def body():
    m=Builder()
    m.loft([(0,.221,-.207,.016,.021),(0,.226,-.162,.045,.041),
            (0,.232,-.109,.072,.061),(0,.226,-.038,.091,.083),
            (0,.219,.028,.093,.099),(0,.221,.068,.081,.097),
            (0,.232,.102,.067,.086),(0,.237,.135,.047,.063),
            (0,.244,.153,.017,.031)],n=26)
    m.loft([(0,.248,.068,.068,.076),(0,.289,.088,.06,.068),
            (0,.334,.099,.047,.058),(0,.36,.116,.037,.047),
            (0,.394,.142,.029,.045),(0,.413,.171,.024,.031),
            (0,.418,.176,.011,.015)],axis='y')
    m.ball((0,.404,.153),(.039,.042,.056),-.188)
    m.ball((0,.402,.184),(.03,.023,.042),.187)
    for s in (-1,1):
        m.ball((.038*s,.158,.012),(.033,.05,.042),-.343)
        m.ball((.066*s,.239,-.044),(.033,.063,.113),-.266)
        m.loft([(.038*s,.194,.017,.028,.036),
                (.038*s,.145,.01,.029,.033),
                (.038*s,.112,-.017,.022,.022),
                (.038*s,.093,-.036,.014,.014),
                (.038*s,.08,-.044,.009,.009)],axis='y')
    return sculpt(m,'Jinji',args.detail,6326)


def pigment(p):
    x,y,z=game(p)
    ax=abs(x)
    g=.061*sin(x*119+y*139-z*86)
    c=tint(wine,scarlet,sat((y-.113)*4.6+g+.172))
    if y>.22:
        c=tint(c,teal,sm(.235,.326,y)*sm(.111,.06,z))
        c=tint(c,gold,sm(-.037,-.161,z)*sm(.244,.276,y))
    if y>.3:
        c=tint(c,amber,sm(.314,.369,y)*.78)
        c=tint(c,straw,sm(.36,.394,y)*sm(.079,.171,z))
        c=tint(c,gold,sm(.397,.428,y))
        c=tint(c,sable,.896*sm(.372,.394,y)*sm(.433,.405,y)*sm(.167,.102,z))
        c=tint(c,ivory,sm(.386,.37,y)*sm(.13,.171,z))
    if y<.152:
        c=tint(c,sable,sm(.153,.118,y))
        c=tint(c,bronze,sm(.105,.086,y))
    return times(c,rng.uniform(.863,1.061))


def feather(m,root,mid,end,across,width,bone,colors,segments=8,band='fine',taper=1.,curl=.124):
    # A curved rachis with slightly folded vanes around it. Pigment
    # follows the growth axis rather than stretching over a spherical wing.
    p,q,r=map(lambda a:point(*a),(root,mid,end))
    axis=point(*across).normalized()
    rows=[]
    tint0=rng.uniform(.754,1.149)
    for i in range(segments+1):
        t=i/segments
        center=p*(1-t)**2+q*2*t*(1-t)+r*t*t
        tangent=(q.lerp(r,t)-p.lerp(q,t)).normalized()
        side=(axis-tangent*axis.dot(tangent)).normalized()
        up=side.cross(tangent)
        if up.z<0:up=-up
        a=width*(.108+.892*sin(pi*(t**taper))**.435)
        row=[]
        for j in range(8):
            angle=tau*j/8
            w=cos(angle)
            off=a*(up*(.115*sin(angle)-curl*w*w)+side*w)
            row.append(center+off+tangent*a*w*w*.212)
        rows.append(row)
    def paint(i,j):
        u=i/segments
        w=abs(cos(tau*j/8))
        c=tint(*colors,sm(0,.75,u))
        if band=='collar':c=tint(c,eclipse,sm(.61,.81,u))
        elif band=='tail':
            # Broken buff spots on black rectrices, dark edging.
            fleck=sm(-.026,.421,cos(i*2.695+sin(i*.912)+1.081*j+1.12*w))
            c=tint(eclipse,c,fleck*sm(1.19,.771,w))
        else:c=times(c,1.103-.31*w)
        return times(c,tint0*rng.uniform(.841,1.122))
    m.strands.append((len(m.v),len(rows)*8))
    m.skin(rows,paint,bone)


def crest(m):
    for j in range(53):
        a=-1+2*j/52
        x=.024*a
        y=.435-.01*abs(a)+rng.uniform(-.004,.006)
        z=.166+rng.uniform(-.022,.013)
        m.lock([(x*.826,.419,z+.018),(x,y,z),
                (x*1.184,y+rng.uniform(.003,.012),.123),
                (x*1.121,y-.001,.08),(x*1.246,y-rng.uniform(.009,.024),.021+rng.random()*.03)],
               [.002,.005,.0034,.0022,.00046],5,times(gold,rng.uniform(.649,1.127)),'Crest',.491)


def ruff(m):
    # The five fans fall around the nape. Scalloped edges stand proud
    # of the next tier. Join both sides along the back of the neck.
    n=61
    for tier in range(5):
        rows=[]
        for i,(fall,spread) in enumerate([(0,-.009),(.18,.002),(.51,.007),
                              (.708,.009),(.839,.0097),(.963,.011),(1.,.0113)]):
            row=[]
            for j in range(n):
                t=j/(n-1)
                a=-.684+(pi+1.368)*t
                s=sin(a)
                feather=.5-.5*cos(j*pi/3.)
                lip=sm(.641,1.,fall)
                f=(tier+fall*1.158)/5.
                w=.037+.031*f+spread+.000613*feather
                x=w*cos(a)
                y=.393-.103*f-.018*(.54+.38*f)*s-.0034*feather*lip
                z=.139-.069*f-s*w*1.25-.007*lip
                row.append(point(x,y,z))
            # Return along a recessed lining. Keep the leading edge thin.
            row.extend(p+point(-p.x*.057,.00041,(-p.y-(.139-.069*f))*-.064)
                       for p in reversed(row.copy()))
            rows.append(row)
        def paint(i,j):
            k=j if j<n else 2*n-1-j
            shade=.821+.149*cos(k*pi/3.)+.042*sin(9*k)
            c=[bronze,amber,amber,amber,(.073,.023,.009),eclipse,eclipse][i]
            return times(c,shade if j<n else shade*.661)
        fans=[[row[j] for row in rows]+[row[n*2-1-j] for row in reversed(rows)] for j in range(n)]
        m.skin(fans,lambda j,i:paint(i if i<len(rows) else 2*len(rows)-1-i,j if i<len(rows) else 2*n-1-j),'Ruff')


def eyes(m,s):
    def oval(x,y,z,r,c,n=12,k=7):
        m.ball((x*s,y,z),r,.11,c,'Head',n,k)
    oval(.03,.405,.174,(.0079,.0148,.019),(.69,.241,.026))
    oval(.036,.405,.173,(.005,.0091,.0098),sable)
    oval(.039,.405,.173,(.003,.007,.0072),(.764,.468,.076))
    oval(.041,.405,.174,(.0024,.00496,.0046),(.001,.0008,.0006))
    oval(.043,.407,.175,(.0011,.0017,.0013),(.561,.663,.762),6,4)
    m.lock([(.028*s,.413,.152),(.035*s,.418,.169),
            (.035*s,.416,.183),(.025*s,.411,.195)],
           [.0031,.0021,.002,.0012],8,times(gold,.78),'Head')
    m.ball((.019*s,.399,.21),(.002,.002,.005),.248,eclipse,'Head',7,5)


def wing(m,s,bone):
    for tier,(c,d) in enumerate([(sable,bronze),(eclipse,blue),(teal,blue),(sable,teal)]):
        for j in range(6):
            a=j/5
            z=.014+.026*a+.007*tier
            end=-.232+.069*a+.035*tier
            y=.204+.066*tier/3+.02*a
            side=.088+.022*sin((tier+.31)*.711)+.021*a-.012*(tier-1.4)**2
            feather(m,(s*(.057+.023*a),y+.012,z),(s*(side+.038),y+.038-.034*a,end*.52),
                (s*(.039+.019*tier+.035*a),y-.037*a+.023*sin(.683*tier),end),
                (s*(.813-.134*tier),.891,.181),.022,bone,(c,d),7,'fine',1.22)
    for j in range(7):
        a=j/6
        feather(m,(s*(.038+.028*a),.282-.017*a,.047-.007*a),(s*(.053+.064*a),.341-.049*a,-.023),
                (s*(.036+.055*a),.282-.034*a,-.102+.042*a),
                (s,.353,0),.019,bone,(teal,(.018,.151,.113)),6)


def train(m):
    for j in range(-5,6):
        t=j/5.
        a=abs(t)
        length=.798-.278*a**1.951
        feather(m,(t*.031,.251-.035*a,-.091-.033*a),(t*.069,.289-.044*a,-length*.564),
                (t*.054,.113-.03*a,-length),(1,-1.13*t,0),.024,'Train',
                (bronze,straw),33,'tail',.671,.082)
    for j in range(-6,7):
        t=j/6
        a=abs(t)
        x=t*.059
        feather(m,(x*.652,.279,-.07),(x*1.231,.332-.044*a,-.154),
                (x*1.46,.258-.062*a,-.288-.115*a),(1,-t*.514,0),.015,'Train',
                (gold,scarlet if a>.539 else straw),8,'fine',.498)


def foot(m,s,name):
    x=.038*s
    lower=name+'Lower'
    shoe=name+'Foot'
    m.lock([(x,.105,-.03),(x,.09,-.04),(x,.083,-.041),
            (x,.047,-.02),(x,.018,.002),(x,.009,.006)],
           [.013,.011,.008,.006,.006,.006],10,
           lambda i,j:tint(bronze,straw,sm(1,5,i)),lower)
    for j in range(7):
        t=j/7
        m.ball((x,.077-.052*t,-.033+.032*t),(.0054,.0032,.0046),
               -.44,times(straw,.82+.052*cos(j)) ,lower,8,4)
    m.ball((x,.009,.004),(.01,.008,.014),0,bronze,shoe,10,5)
    for dx,dz in [(-.028,.046),(.002,.064),(.034,.042),(.001,-.024)]:
        end=x+dx*s
        m.lock([(x,.013,.007),(x+s*dx*.488,.006,dz*.51),
                (end,.004,dz),(end+s*.074*dx,.002,dz*1.121)],
               [.006,.005,.004,.001],8,
               lambda i,j:[straw,bronze,straw,sable][i],shoe)
    m.lock([(x,.039,-.012),(x,.05,-.026),(x,.051,-.033)],
           [.004,.003,.0008],7,sable,lower)


def features(m):
    crest(m)
    ruff(m)
    train(m)
    for s,side in [(-1,'R'),(1,'L')]:
        wing(m,s,'Wing'+side)
        eyes(m,s)
        foot(m,s,side)
    m.loft([(0,.401,.188,.015,.013),(0,.402,.21,.013,.012),
            (0,.4,.23,.009,.008),(0,.396,.239,.004,.005),
            (0,.386,.244,.001,.001)],n=10,
           color=lambda i,j:tint(straw,ivory,sm(1,3,i)),bone='Head')
    m.loft([(0,.391,.194,.012,.006),(0,.392,.212,.012,.005),
            (0,.391,.232,.006,.003),(0,.392,.241,.001,.001)],n=8,
           color=bronze,bone='Beak')


center=point(0,.226,0)
neck=point(0,.251,.073)
poll=point(0,.403,.151)
beak=point(0,.398,.198)
root=point(0,.242,-.116)
joints={'Body':(center,None),'Neck':(neck,'Body'),
        'Head':(poll,'Neck'),'Crest':(point(0,.415,.14),'Head'),
        'Beak':(beak,'Head'),'Ruff':(point(0,.349,.103),'Neck'),
        'Train':(root,'Body')}
limbs={}
for name,s in [('L',1),('R',-1)]:
    joints['Wing'+name]=(point(s*.068,.254,.007),'Body')
    x=.038*s
    top=point(x,.156,.019)
    knee=point(x,.088,-.041)
    toes=point(x,.016,.003)
    joints[name]=(top,'Body')
    joints[name+'Lower']=(knee,name)
    joints[name+'Foot']=(toes,name+'Lower')
    limbs[name]=(top,knee,toes,0 if s>0 else .5)


def weights(p,hint):
    if hint:return {hint:1.}
    x,y,z=game(p)
    name='L' if x>0 else 'R'
    leg=sm(.194,.12,y)*sm(.11,.043,z)*sm(-.108,-.046,z)
    low=sm(.114,.082,y)
    n=sm(.244,.339,y)*sm(-.013,.061,z)
    h=sm(.332,.395,y+.22*(z-.134))
    return {'Body':(1.-leg)*(1.-n),'Neck':n*(1.-h),'Head':n*h,
            name:leg*(1.-low),name+'Lower':leg*low}


def step(m,name,u,walk):
    top,knee,toes,offset=limbs[name]
    t=(u-offset)%1.
    a=sat((t-.601)/.399)
    dz=walk*.252*(.3005-t+sm(0,1,a))
    lift=walk*.048*sin(pi*a)**2
    f=toes+point(0,lift,dz)
    l1=(top-knee).length
    l2=(toes-knee).length
    unit=(f-top).normalized()
    d=min(l1+l2-.004,(f-top).length)
    hip=f-unit*d
    along=(d*d+l1*l1-l2*l2)/(2*d)
    k=hip+unit*along+Vector((0,-unit.z,unit.y))*sqrt(max(0,l1*l1-along*along))
    m[name]=between(top,knee,hip,k)
    m[name+'Lower']=between(knee,toes,k,f)
    m[name+'Foot']=T(f)@rx(.237*walk*sin(tau*a)*sin(pi*a))@T(-toes)


def pose(mode,u):
    a=tau*u
    walk=float(mode=='Walk')
    eat=float(mode=='Graze')
    search=(1.-walk)*(1.-eat)
    stretch=sm(.052,.264,u)*sm(.957,.753,u)
    tap=.83+.17*sin(a*3+.45)
    peck=eat*stretch*tap
    bob=.0083*walk*cos(2*a+.67)+.002*sin(3*a)*search
    tilt=.616*peck+walk*(.063+.022*sin(a*2))
    body=T(point(.005*walk*sin(a),bob,0))@pivot(center,rx(tilt)@roll(.033*walk*sin(a-.43)))
    glance=.433*search*sin(2*a+.118)*(.79+.206*sin(a))+.05*walk*sin(a)
    bow=1.718*peck+.111*walk+.119*search*cos(3*a)-tilt
    m={'Body':body}
    m['Neck']=body@pivot(neck,turn(glance*.481)@rx(bow))
    m['Head']=m['Neck']@pivot(poll,rx(-peck*.611-.617*(bow-1.102*peck))@turn(glance))
    m['Crest']=m['Head']@pivot(joints['Crest'][0],rx(.061*cos(2*a)))
    m['Beak']=m['Head']@pivot(beak,rx(.114*peck*(1.-cos(3*a))))
    m['Ruff']=m['Neck']@pivot(joints['Ruff'][0],rx(-peck*.321+.043*search*sin(2*a)))
    m['Train']=body@pivot(root,rx(-tilt*.847+.029*cos(2*a))@turn(.088*sin(a-.713)))
    for side,s in [('L',1),('R',-1)]:
        wing='Wing'+side
        shake=(.5+.5*sin(a-.412))**11*sin(a*9)*search
        m[wing]=body@pivot(joints[wing][0],roll(s*(.037*sin(2*a)+.132*shake)))
        step(m,side,u,walk)
    return m


def main():
    bird,hints=painted(body(),pigment,features,'Jinji','Gold and vermilion')
    lowest=min(v.co.z for v in bird.data.vertices)
    for v,bone in zip(bird.data.vertices,hints):
        if bone and bone.endswith('Foot'):v.co.z-=lowest
    arm=bind(bird,hints,joints,weights,'Golden pheasant')
    bpy.context.view_layer.update()
    audit(bird,work)
    clips={}
    for mode,duration in [('Walk',1),('Rest',5),('Graze',2)]:
        clips[mode]=animate(arm,mode,duration*scene.render.fps,joints,pose)
    arm.animation_data.action=None
    for pb in arm.pose.bones:
        pb.matrix_basis=Matrix.Identity(4)
    scene.frame_set(0)
    bpy.context.view_layer.update()
    export_glb(args.out)
    if args.preview:
        for label,mode,frame,angle,width in [
            ('standing','Rest',7,.47,1.29),('step','Walk',4,-.318,1.143),
            ('head','Rest',33,.71,.463),('grazing','Graze',24,.322,1.228)]:
            arm.animation_data.action=clips[mode]
            scene.frame_set(frame)
            target=(0,.324,.098) if label=='head' else (0,.236,-.233)
            preview(work,label,angle=angle,target=target,width=width,up=.385)


main()
