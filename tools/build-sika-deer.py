"""Summer sika for the imperial gardens and the mountain fringe. Run in a factory Blender session.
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
parser.add_argument("--detail", type=float, default=.0045)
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
rng = random.Random(211205)


def body():
    m=Builder()
    # A slight dip behind the withers. Tucked flank and round hindquarters.
    m.loft([
        (0,.783,-.548,.043,.064),(0,.766,-.511,.112,.121),
        (0,.769,-.449,.152,.167),(0,.778,-.364,.176,.191),
        (0,.782,-.279,.171,.178),(0,.781,-.202,.166,.165),
        (0,.77,-.116,.169,.166),(0,.751,-.022,.178,.179),
        (0,.741,.071,.179,.198),(0,.735,.179,.166,.221),
        (0,.734,.249,.153,.236),(0,.737,.302,.139,.219),
        (0,.75,.372,.122,.167),(0,.764,.427,.076,.108),
        (0,.784,.449,.031,.055)],n=32)
    m.loft([(0,.738,.284,.122,.139),(0,.805,.326,.126,.152),
            (0,.904,.37,.116,.149),(0,.991,.407,.099,.14),
            (0,1.093,.449,.088,.12),(0,1.183,.508,.079,.114),
            (0,1.255,.553,.075,.109),(0,1.313,.586,.066,.091),
            (0,1.35,.617,.061,.069)],axis='y',n=28)
    # Occiput, forehead, orbits, long concave bridge and short muzzle.
    m.loft([(0,1.282,.526,.034,.036),(0,1.295,.57,.076,.092),
            (0,1.3,.613,.086,.104),(0,1.296,.657,.091,.099),
            (0,1.285,.693,.086,.095),(0,1.272,.728,.076,.086),
            (0,1.25,.761,.057,.069),(0,1.217,.798,.048,.055),
            (0,1.187,.839,.044,.049),(0,1.165,.879,.051,.044),
            (0,1.153,.898,.043,.039),(0,1.146,.913,.023,.023)])
    for s in [-1,1]:
        m.ball((s*.065,1.307,.702),(.028,.027,.048),.415)
        m.ball((s*.057,1.25,.663),(.038,.062,.076),.575)
        m.ball((s*.101,.74,.258),(.071,.184,.096),-.214)
        m.ball((s*.104,.716,-.369),(.092,.2,.142),.069)
        # Elbow, carpus, cannon and fetlock.
        m.loft([(s*x,y,z,a,b) for x,y,z,a,b in [
            (.092,.801,.261,.063,.089),(.103,.67,.292,.064,.086),
            (.105,.579,.251,.055,.08),(.102,.534,.255,.045,.057),
            (.101,.457,.289,.031,.041),(.102,.38,.316,.026,.031),
            (.102,.36,.318,.026,.032),(.102,.326,.317,.02,.024),
            (.102,.177,.318,.016,.021),(.102,.13,.319,.018,.021),
            (.102,.106,.315,.022,.027),(.102,.082,.325,.02,.021),
            (.102,.045,.342,.021,.024),(.102,.032,.349,.018,.022)]],
            axis='y',n=16)
        # Thigh, stifle, hock and pastern.
        m.loft([(s*x,y,z,a,b) for x,y,z,a,b in [
            (.112,.765,-.344,.068,.12),(.113,.653,-.376,.081,.123),
            (.109,.57,-.357,.075,.124),(.103,.535,-.333,.064,.097),
            (.106,.483,-.375,.05,.086),(.107,.413,-.43,.035,.064),
            (.106,.364,-.462,.029,.05),(.105,.327,-.462,.022,.027),
            (.105,.274,-.453,.019,.025),(.105,.172,-.443,.017,.021),
            (.105,.127,-.438,.019,.023),(.105,.106,-.44,.023,.028),
            (.105,.082,-.43,.019,.023),(.105,.046,-.409,.02,.024),
            (.105,.031,-.404,.018,.021)]],axis='y',n=16)
    return sculpt(m,'Stag',args.detail,24500)


umber=(.067,.023,.009)
sable=(.024,.011,.007)
red=(.299,.102,.032)
wheat=(.27,.127,.055)
ivory=(.841,.728,.534)
velvet=(.13,.081,.04)
nose=(.009,.006,.005)
hoof=(.061,.038,.022)


def pigment(p):
    x,y,z=game(p)
    ax=abs(x)
    g=sin(x*19.-y*26.)*cos(z*28.+x*22.)+.51*sin(z*57.-y*43.)
    c=tint(red,wheat,.18+.128*g+.164*sin(6*z))
    c=tint(c,umber,.61*sm(.75,1.,y+.016*g))
    c=tint(c,sable,.935*sm(.88,.95,y)*sm(.039,.007,ax)*sm(.47,.281,z))
    if y<.824:
        # Ochre on the legs, light inside. Dark rear below the hock.
        end=z-(.318 if z>0 else -.443)
        c=tint(c,wheat,sm(.625,.38,y)*.668)
        c=tint(c,umber,.57*sm(.623,.348,y)*sm(.005,-.032,end))
        inner=sm(.125,.035,ax)*sm(.769,.467,y)
        c=tint(c,ivory,.727*inner*sm(.099,.31,y))
        c=tint(c,ivory,sm(.664,.54,y+.018*g+.058*abs(z))*sm(.245,.152,abs(z)))
        c=tint(c,sable,.851*sm(.123,.046,y))
    if z<-.38:
        r=hypot((y-.746)/.184,(z+.565)/.116)+g*.033
        c=tint(c,sable,sm(1.37,1.18,r))
        c=tint(c,ivory,sm(1.18,1.022,r))
    if y>.714 and z>.2:
        # Pale throat with a chocolate mane along the nape.
        w=sm(.225,.398,z)
        c=tint(c,umber,w*(.37+.26*sm(.63,.49,z)+.28*sm(.083,.044,ax)))
        throat=z-.61*(y-1.2)
        c=tint(c,ivory,.689*w*sm(.579,.641,throat)*sm(.985,1.188,y)*sm(1.269,1.214,y))
        c=tint(c,wheat,.614*sm(1.214,1.339,y)*w)
    if z>.588 and y>1.02:
        c=tint(c,red,.241+.092*g)
        c=tint(c,umber,.822*sm(.069,.024,ax))
        c=tint(c,sable,.753*sm(.036,.011,ax)*sm(.622,.823,z))
        orbit=hypot((y-1.291+.32*(z-.717))/.029,(z-.717)/.042)
        c=tint(c,ivory,.884*sm(1.79,1.,orbit))
        c=tint(c,sable,sm(1.098,.774,orbit))
        tear=hypot((y-1.266+.31*(z-.744))/.013,(z-.744)/.026)
        c=tint(c,sable,.75*sm(1.31,.56,tear))
        c=tint(c,ivory,.935*sm(1.167,1.11,y-.009*g)*sm(.74,.815,z))
        c=tint(c,nose,sm(.871,.916,z))
    return times(c,rng.uniform(.912,1.067))


# Soft flecks are part of the skin. Bake them in the sagittal plane so
# even an oblique view on the small index set keeps their rounded outlines.
def summer(y,z):
    k=sm(.468,.587,y)*sm(1.01,.913,y)*sm(-.56,-.436,z)*sm(.456,.329,z)
    return tint((1.,1.,1.),(.403,.162,.074),k)


def dapple(obj):
    import numpy as np
    me=obj.data
    xy=me.uv_layers[0].data
    def projection(p):
        x,y,z=game(p)
        return (y+.17*(abs(x)-.14)+.0093*x, z+.156*(abs(x)-.14)-.043*x)
    def pack(p,knots):
        return float(np.interp(p,knots[0],knots[1]))
    horiz=[[-.68,-.566,.457,1.04],[0,.06,.781,1]]
    vert=[[-.096,.465,1.023,2.11],[0,.218,.69,1]]
    for loop in me.loops:
        y,z=projection(me.vertices[loop.vertex_index].co)
        xy[loop.index].uv=(pack(z,horiz),pack(y,vert))
    col=me.color_attributes['Col'].data
    for i,v in enumerate(me.vertices):
        y,z=projection(v.co)
        col[i].color=(*[sat(a/b) for a,b in zip(col[i].color,summer(y,z))],1.)

    n=896
    h=784
    gen=np.random.default_rng(52712)
    y,z=np.mgrid[0:h,0:n].astype('float32')
    y=np.interp((y+.5)/h,vert[1],vert[0]).astype('float32')
    z=np.interp((z+.5)/n,horiz[1],horiz[0]).astype('float32')
    def ease(a,b,x):
        t=np.clip((x-a)/(b-a),0,1)
        return t*t*(3.-2.*t)
    k=ease(.468,.587,y)*ease(1.01,.913,y)*ease(-.56,-.436,z)*ease(.456,.329,z)
    field=np.zeros_like(y)
    fibre=gen.normal(0,.129,(h,n)).astype('float32')
    for i,(height,lo,hi,count,size) in enumerate([
        (.91,-.435,.305,12,.022),(.866,-.404,.267,10,.019),
        (.807,-.421,.23,10,.023),(.753,-.428,.186,9,.02),
        (.698,-.399,.163,8,.017),(.654,-.357,.175,10,.013)]):
        for j in range(count):
            if i in (2,3,4) and rng.random()<.17:continue
            center=interp(lo,hi,j/(count-1))+rng.uniform(-.012,.014)
            line=height+.011*sin(14*center+2.61)+rng.uniform(-.012,.012)
            radius=size*rng.uniform(.752,1.1)
            v=(y-line)/radius
            u=(z-center-.22*(y-line))/(radius*1.15)
            d=np.hypot(v,u)+fibre+.083*np.sin(u*4.+v*2.)
            np.maximum(field,ease(1.131,.379,d)*rng.uniform(.59,1),out=field)
    tex=np.ones((h,n,4),dtype='float32')
    grain=np.clip(.983+.3*fibre+.193*np.roll(fibre,1,axis=1)+.138*np.roll(fibre,2,axis=1),.77,1.14)
    for c,depth in enumerate((.403,.162,.074)):
        tex[:,:,c]=np.clip((1.-k*(1.-depth)*(1.-field))*grain,0,1)
    im=bpy.data.images.new('Under the elms',width=n,height=h,alpha=False)
    im.colorspace_settings.name='sRGB'
    im.pixels.foreach_set(np.where(tex<=.0031308,tex*12.92,1.055*np.power(tex,1./2.4)-.055).ravel())
    im.pack()
    mat=me.materials[0]
    nodes=mat.node_tree.nodes
    spots=nodes.new('ShaderNodeTexImage')
    spots.image=im
    spots.extension='EXTEND'
    mix=nodes.new('ShaderNodeMixRGB')
    mix.blend_type='MULTIPLY'
    mix.inputs[0].default_value=1.
    link=mat.node_tree.links.new
    link(spots.outputs[0],mix.inputs[1])
    link(next(a for a in nodes if a.type=='VERTEX_COLOR').outputs[0],mix.inputs[2])
    link(mix.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])


def antler(m,s):
    # Burr, beam, brow tine and two high forks. Vary the ridges on each side.
    def horn(knots):
        rings=[]
        path=[point(s*x,y,z+.009*s*(y-1.35)) for x,y,z,_ in knots]
        axis=Vector((1,0,0))
        for i,(p,k) in enumerate(zip(path,knots)):
            f=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
            axis=(axis-f*axis.dot(f)).normalized()
            v=f.cross(axis)
            ring=[]
            for j in range(14):
                t=j*tau/14
                r=k[3]*(1.+.079*cos(t*6+.38*i)+rng.uniform(-.034,.034))
                ring.append(p+r*(axis*cos(t)+v*sin(t)))
            rings.append(ring)
        def patina(i,j):
            w=sm(.54,.992,i/(len(path)-1))
            return times(tint(velvet,(.693,.538,.32),w),rng.uniform(.614,1.152))
        m.skin(rings,patina,'Antlers')
    horn([(.042,1.371,.636,.018),(.055,1.419,.636,.023),
          (.057,1.424,.634,.029),(.06,1.435,.631,.031),
          (.062,1.442,.63,.021),(.077,1.474,.624,.023),
          (.117,1.509,.588,.019),(.159,1.532,.532,.0165),
          (.205,1.576,.461,.016),(.231,1.632,.417,.016),
          (.246,1.701,.387,.0132),(.237,1.763,.38,.0125),
          (.219,1.833,.386,.011),(.184,1.921,.411,.008),
          (.151,1.981,.429,.0021)])
    horn([(.072,1.465,.617,.015),(.092,1.498,.654,.016),
          (.112,1.545,.697,.011),(.119,1.582,.726,.007),
          (.119,1.624,.748,.0016)])
    horn([(.217,1.608,.432,.011),(.226,1.656,.452,.013),
          (.21,1.728,.477,.011),(.18,1.796,.486,.007),
          (.164,1.847,.487,.0018)])
    horn([(.242,1.727,.388,.009),(.237,1.775,.361,.011),
          (.226,1.816,.334,.008),(.199,1.893,.322,.0016)])
    for j in range(16):
        t=j*tau/16
        m.ball((s*(.058+.029*sin(t)),1.43-.011*sin(t),.633+.029*cos(t)),
               (.004,.006,.004),0,times(velvet,rng.uniform(.51,1.724)),'Antlers',6,4)


def ear(m,s,bone):
    rings=[]
    for x,y,z,h,d in [
            (.063,1.338,.569,.011,.011),(.08,1.344,.561,.024,.019),
            (.105,1.356,.542,.036,.018),(.147,1.379,.533,.043,.012),
            (.186,1.407,.515,.036,.009),(.218,1.431,.502,.021,.006),
            (.236,1.444,.49,.003,.003)]:
        rings.append([point((x-.63*h*cos(t))*s,y+cos(t)*h,z+sin(t)*d+23.*(h*cos(t))**2)
                      for t in (tau*j/18 for j in range(18))])
    def color(i,j):
        t=sin(tau*j/18)
        c=tint(umber,sable,.76*sm(2,6,i))
        if t>=0:
            c=tint(ivory,(.356,.17,.114),sm(.21,.832,t))
        return times(c,rng.uniform(.72,1.01))
    m.skin(rings,color,bone)
    for i in range(19):
        j=rng.choice([1,2,3,6,7,8])
        k=rng.randrange(1,5)
        p=rings[k][j].lerp(rings[k+1][j],rng.random())
        x,y,z=game(p)
        curl=rng.uniform(.008,.02)*(-1 if j<4 else 1)
        m.lock([(x,y,z-.003), (x+.007*s,y+.27*curl,z+.003),
                (x+s*rng.uniform(.01,.022),y+curl,z+.005)],
               [.0013,.00096,.00035],5,times(ivory,rng.uniform(.442,.861)),bone)


def foot(m,x,z,leg):
    for s in (-1,1):
        m.loft([(x+s*.013,0.,z+.018,.011,.039),
                (x+s*.013,.008,z+.019,.01212,.041),
                (x+s*.012,.027,z+.011,.01123,.032),
                (x+s*.011,.049,z,.01041,.028),
                (x+s*.009,.056,z-.004,.00891,.017)],
               axis='y',n=12,color=lambda i,j:times(hoof,[.29,.517,.73,.88,.59][i]),bone=leg)
        m.ball((x+s*.012,.071,z-.038),(.006,.012,.007),.46,sable,leg,8,5)


def face(m,s,side):
    ear(m,s,'Ear'+side)
    antler(m,s)
    def dot(at,scale,c,rx=0,n=14,k=9):
        x,y,z=at
        m.ball((s*x,y,z),scale,rx,c,'Head',n,k)
    dot((.077,1.291,.714),(.015,.016,.023),(.018,.008,.004),.233)
    dot((.084,1.291,.722),(.011,.013,.017),(.052,.014,.003),.385)
    dot((.089,1.292,.725),(.007,.008,.013),(.001,.001,.001),.225)
    dot((.094,1.298,.727),(.0026,.00243,.0035),(.608,.742,.83),n=8,k=5)
    m.lock([(s*.08,1.292,.684),(s*.092,1.305,.702),(s*.09,1.305,.721),
            (s*.077,1.297,.737),(s*.065,1.28,.749)],
           [.008,.005,.004,.004,.003],8,sable,'Lid'+side)
    m.lock([(s*.082,1.285,.688),(s*.087,1.276,.708),
            (s*.081,1.275,.723),(s*.068,1.277,.741)],
           [.004,.003,.003,.003],7,umber,'Head')
    for j in range(9):
        z=.693+.004*j
        m.lock([(s*.09,1.305,z),(s*(.101+.005*rng.random()),1.31,z-.005)],
               [.0014,.0004],4,sable,'Lid'+side)
    # Leather nose, curved nostril, pale whisker pad and dark lip line.
    dot((.026,1.159,.897),(.026,.024,.024),(.016,.011,.009),.58)
    dot((.039,1.166,.907),(.012,.01,.013),(.002,.001,.001),.5)
    m.lock([(s*.027,1.155,.923),(s*.037,1.169,.919),
            (s*.045,1.176,.908),(s*.05,1.166,.894)],
           [.002,.0025,.003,.0027],8,(.047,.036,.032),'Head')
    dot((.025,1.132,.879),(.024,.016,.033),times(ivory,.72),.313)
    m.lock([(s*.037,1.14,.813),(s*.044,1.127,.846),
            (s*.049,1.12,.871),(s*.044,1.117,.896),(s*.014,1.114,.91)],
           [.002,.0022,.003,.002,.002],8,nose,'Head')
    for i in range(7):
        z=.853+.0064*i
        y=1.135+.004*sin(3.4*i)
        m.lock([(s*.036,y,z),(s*.052,y+.002,z+.006),
                (s*(.056+.009*rng.random()),y-.005,z+.017)],
               [.00098,.00071,.00032],5,times(ivory,rng.uniform(.26,.71)),'Head')


def features(m):
    for s,side in [(-1,'R'),(1,'L')]:
        foot(m,.102*s,.343,'Front'+side+'Hoof')
        foot(m,.105*s,-.411,'Back'+side+'Hoof')
        face(m,s,side)
    m.ball((0,1.151,.907),(.039,.026,.023),.34,nose,'Head')
    m.ball((0,1.119,.882),(.045,.008,.033),.21,nose,'Head')
    m.loft([(0,1.241,.619,.055,.054),(0,1.207,.667,.067,.051),
            (0,1.178,.72,.054,.042),(0,1.154,.771,.039,.034),
            (0,1.128,.825,.04,.027),(0,1.108,.862,.041,.019),
            (0,1.105,.89,.034,.014),(0,1.109,.905,.018,.007)],n=18,
           color=lambda i,j:tint(wheat,ivory,sm(2,5,i)*.912),bone='Jaw')
    m.lock([(0,.89,-.469),(0,.857,-.535),(0,.805,-.568),
            (0,.738,-.579),(0,.711,-.585)],
           [.029,.037,.043,.035,.006],14,
           lambda i,j:tint(umber,ivory,sm(-.811,.019,sin(j*tau/14))),'Tail')
    for i in range(32):
        x=.033*sin(tau*i/32.)
        z=-.576+.019*cos(tau*i/32.)
        m.lock([(x,.784,z),(x*.92,.745,z-.004),
                (x*.54,.694+.032*rng.random(),z-.008)],
               [.004,.003,.00041],5,times(ivory if z>-.584 else umber,rng.uniform(.629,1.03)),'Tail')


center=point(0,.746,-.027)
withers=point(0,.81,.294)
poll=point(0,1.296,.611)
dock=point(0,.855,-.519)
jaw=point(0,1.241,.646)
joints={'Body':(center,None),'Brisket':(withers,'Body'),'Neck':(withers,'Brisket'),
        'Head':(poll,'Neck'),'Jaw':(jaw,'Head'),'Tail':(dock,'Body'),
        'Antlers':(point(0,1.37,.636),'Head')}
limbs={}
for side,s in [('L',1),('R',-1)]:
    joints['Ear'+side]=(point(s*.065,1.338,.577),'Head')
    joints['Lid'+side]=(point(s*.081,1.291,.715),'Head')
    for front in (True,False):
        name=('Front' if front else 'Back')+side
        x=(.102 if front else .105)*s
        top=point(x,.577,.235) if front else point(x,.556,-.295)
        knee=point(x,.37,.318) if front else point(x,.363,-.462)
        foot_joint=point(x,.094,.316) if front else point(x,.094,-.439)
        base=point(x,.842,.316) if front else point(x,.843,-.399)
        joints[name+'Base']=(base,'Body')
        joints[name]=(top,name+'Base')
        joints[name+'Lower']=(knee,name)
        joints[name+'Hoof']=(foot_joint,name+'Lower')
        phase=(.24 if front else 0)+(.5 if s<0 else 0)
        limbs[name]=(top,knee,foot_joint,front,phase)


def weights(p,hint):
    x,y,z=game(p)
    if hint:return {hint:1.}
    h=sm(.517,.642,z+.15*(y-1.261))*sm(1.033,1.141,y)
    axis=z+.746*(y-.876)
    n=sm(.154,.456,axis)*sm(.673,.902,y)
    b=sm(.382,.531,axis)
    back={'Body':(1.-n)*(1.-h),'Brisket':n*(1.-h)*(1.-b),'Neck':n*(1.-h)*b,'Head':h}
    if y>.935 or abs(z)<.088 or z>.51:
        return back
    name=('Front' if z>0 else 'Back')+('L' if x>0 else 'R')
    top,knee,foot_joint,front,phase=limbs[name]
    column=sm(.023,.093,abs(x))*sm(.099,.197,abs(z))
    limb=sm(.892,.534,y)*sm(.475,.344,z)*(1.-sm(.417,.54,y)*(1.-column))
    limb*=back['Body']
    hinge=sm(top.z-.076,top.z+.093,y)
    low=sm(knee.z+.049,knee.z-.042,y)
    shoe=sm(foot_joint.z+.034,foot_joint.z-.044,y)
    back['Body']-=limb
    return {**back,name+'Base':limb*hinge,name:limb*(1.-low)*(1.-hinge),
            name+'Lower':limb*low*(1.-shoe),name+'Hoof':limb*shoe}


def step(m,name,u,walk):
    top,knee,hoof,front,offset=limbs[name]
    base=joints[name+'Base'][0]
    # A .81 m stride, 64% stance. In stance the exact opposite
    # translation of the actor root keeps both claws still on the ground.
    t=(u-offset)%1.
    s=sat((t-.64)/.36)
    dz=walk*.81*(.32-t+sm(0,1,s))
    lift=walk*.096*sin(pi*s)**2
    f=hoof+point(0,lift,dz)
    a=(top-knee).length
    b=(hoof-knee).length
    z=-top.y+dz*(.532 if front else .348)+(.292 if front else .613)*lift
    reach=sqrt(max(0,(a+b-(.003 if front else .007))**2-(f.y+z)**2))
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
    feed=sm(.053,.229,u)*sm(.95,.77,u) if mode=='Graze' else 0.
    breathe=.0039*sin(a if walk else a*2.)
    body=T(point(.009*walk*sin(a-.31),breathe+.007*walk*cos(2*a+.974),0))@pivot(
        center,rx(.012*sin(2*a-.79)*walk)@roll(.031*cos(a+.29)*walk))
    idle=(1.-feed)*(1.-walk)
    yaw=.321*idle*(sin(a)*.823+.611*sin(a*2+.33))+.038*walk*sin(a)+.139*feed*sin(3*a)
    nod=.047*cos(2*a-.164)*walk+.031*sin(2*a)*idle
    bow=feed*(1.921+.027*sin(4*a))+.085*walk+nod
    m={'Body':body}
    m['Brisket']=body@pivot(withers,turn(yaw*.25)@rx(.507*bow))
    m['Neck']=body@pivot(withers,turn(yaw*.579)@rx(bow))
    m['Head']=m['Neck']@pivot(poll,rx(-1.421*feed-.73*nod-.025*sin(3*a))@turn(yaw))
    m['Antlers']=m['Head']
    chew=(13 if mode=='Graze' else 5)*a
    bite=.008+.016*feed
    m['Jaw']=m['Head']@pivot(jaw,turn(bite*sin(chew))@rx(bite*(1.-cos(chew))))
    blink=sm(.969,1.,cos(2*a+.81))*(1.-walk)
    for side,s in [('L',1),('R',-1)]:
        ear='Ear'+side
        lid='Lid'+side
        perk=(.5+.5*sin(2*a+1.57*s))**8
        twitch=sin(6*a+s)*perk
        m[ear]=m['Head']@pivot(joints[ear][0],roll(s*(.168*perk+.154*twitch))@turn(s*.492*twitch))
        m[lid]=m['Head']@pivot(joints[lid][0],roll(1.352*s*blink))
    swat=(.082*sin(a*2)+.55*sin(a*5)*sm(.336,.894,sin(a-.854))) if not walk else .18*sin(a-.581)
    m['Tail']=body@pivot(dock,roll(swat)@rx(.063+.09*walk+.31*abs(swat)))
    for name in limbs:step(m,name,u,walk)
    return m


def main():
    deer,hints=painted(body(),pigment,features,'Sika deer','Chestnut')
    dapple(deer)
    arm=bind(deer,hints,joints,weights,'Sika')
    bpy.context.view_layer.update()
    audit(deer,work)
    clips={}
    for mode,duration in [('Walk',1),('Rest',6),('Graze',8)]:
        clips[mode]=animate(arm,mode,duration*scene.render.fps,joints,pose)
    arm.animation_data.action=None
    for pb in arm.pose.bones:
        pb.matrix_basis=Matrix.Identity(4)
    scene.frame_set(0)
    bpy.context.view_layer.update()
    # The exporter multiplies COLOR_0 by the image in glTF.
    nodes=deer.data.materials[0].node_tree
    shader=nodes.nodes.get('Principled BSDF').inputs['Base Color']
    paint=shader.links[0].from_socket
    nodes.links.new(next(n for n in nodes.nodes if n.type=='TEX_IMAGE').outputs[0],shader)
    export_glb(args.out,vertex_color='ACTIVE')
    nodes.links.new(paint,shader)
    if args.preview:
        for label,mode,frame,angle,width in [
            ('standing','Rest',17,.281,2.862),('step','Walk',6,-.251,2.84),
            ('head','Rest',38,1.187,1.121),('grazing','Graze',133,.281,1.972)]:
            arm.animation_data.action=clips[mode]
            scene.frame_set(frame)
            target=(0,1.381,.635) if label=='head' else (0,.58 if label=='grazing' else .995,.171)
            preview(work,label,angle=angle,target=target,width=width)


main()
