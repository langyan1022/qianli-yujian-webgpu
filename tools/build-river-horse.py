"""Build the bay horses in the stables and on the road. No external models or images.

Blender 5.2+, factory background session. Dimensions are metres, in game
coordinates (lateral x, height y, distance forward z). The exporter converts
Blender coordinates back to that frame. See assets/creatures/RIVER-HORSE.md.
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
parser.add_argument("--detail", type=float, default=.009)
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
args.out.parent.mkdir(exist_ok=True, parents=True)
work = args.work or args.out.parent
work.mkdir(exist_ok=True, parents=True)
if not bpy.app.background or bpy.data.filepath:
    raise RuntimeError("Use a fresh background factory session")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 120
scene.frame_start = 0
rng = random.Random(922)

def body():
    raw=Builder()
    # Root of tail, point of buttock, croup, loin, girth, shoulder, breast.
    raw.loft([(0,(top+belly)*.5,z,w,(top-belly)*.5) for z,w,top,belly in [
        (-.837,.055,1.17,1.025),(-.812,.14,1.284,.93),(-.756,.213,1.376,.85),
        (-.659,.266,1.435,.807),(-.526,.297,1.466,.784),(-.414,.302,1.446,.784),
        (-.276,.283,1.408,.79),(-.165,.292,1.391,.762),(-.025,.317,1.393,.713),
        (.116,.315,1.417,.694),(.244,.283,1.465,.695),(.313,.271,1.487,.712),
        (.401,.252,1.484,.731),(.513,.233,1.42,.749),(.62,.193,1.3,.781),
        (.687,.137,1.236,.868),(.723,.071,1.12,.967)]],n=36)
    # Throat and the arched top of the neck form different curves.
    raw.loft([(0,h,f,w,d) for h,f,w,d in [
        (1.,.48,.18,.189),(1.21,.497,.214,.244),(1.34,.526,.182,.236),
        (1.43,.553,.177,.264),(1.486,.59,.154,.227),
        (1.582,.645,.138,.206),(1.694,.701,.123,.181),
        (1.795,.771,.107,.143),(1.854,.835,.082,.105),(1.877,.857,.041,.052)]],'y')
    # Jaw, poll, nasal bridge and muzzle.
    raw.loft([(0,h,f,w,d) for h,f,w,d in [
        (1.329,1.166,.047,.055),(1.356,1.176,.08,.086),
        (1.406,1.17,.098,.108),(1.448,1.148,.091,.12),
        (1.51,1.091,.086,.128),(1.576,1.033,.092,.147),
        (1.64,.971,.117,.177),(1.705,.946,.13,.164),
        (1.778,.925,.117,.135),(1.854,.892,.086,.095),(1.885,.874,.053,.047)]],'y')
    raw.ball((0,1.386,1.193),(.077,.049,.105),-.33)
    for side in (-1,1):
        raw.ball((side*.07,1.625,.922),(.059,.124,.105),.37)
        raw.ball((side*.094,1.753,1.007),(.031,.045,.057),-.16)
        raw.ball((side*.070,1.442,1.207),(.032,.047,.052),.33)
        raw.ball((side*.152,1.118,.477),(.118,.302,.17),-.38)
        raw.ball((side*.16,1.266,.412),(.087,.212,.127),-.41)
        # Limbs include the elbow, forearm, carpus, cannon, fetlock, pastern.
        def leg(sections):
            raw.loft([(side*x,y,z,w,d) for x,y,z,w,d in sections],'y',22)
        leg([(.136,1.18,.43,.109,.197),(.142,1.05,.458,.124,.203),
             (.148,.905,.437,.107,.158),(.149,.813,.37,.089,.118),
             (.153,.763,.391,.083,.107),(.158,.70,.41,.074,.093),
             (.16,.585,.454,.049,.062),(.16,.512,.469,.045,.052),
             (.159,.477,.469,.051,.059),(.159,.438,.457,.04,.046),
             (.159,.387,.445,.032,.041),(.16,.234,.426,.031,.041),
             (.16,.188,.416,.047,.057),(.16,.148,.435,.04,.044),
             (.16,.1,.465,.041,.046),(.16,.061,.48,.05,.053)])
        raw.ball((side*.183,1.133,-.564),(.128,.294,.225),.31)
        raw.ball((side*.195,1.065,-.436),(.103,.235,.169),.45)
        leg([(.138,1.324,-.559,.143,.18),(.148,1.17,-.542,.147,.254),
             (.15,1.055,-.53,.14,.239),(.155,.934,-.483,.124,.207),
             (.153,.843,-.441,.11,.151),(.153,.788,-.448,.094,.135),
             (.149,.697,-.497,.073,.104),(.145,.585,-.584,.053,.072),
             (.145,.551,-.622,.05,.073),(.145,.512,-.623,.061,.077),
             (.147,.463,-.618,.048,.055),(.15,.399,-.605,.038,.045),
             (.151,.23,-.609,.034,.042),(.151,.184,-.618,.048,.052),
             (.151,.148,-.591,.043,.046),(.152,.106,-.557,.039,.044),
             (.152,.07,-.54,.048,.052)])
        raw.ball((side*.182,.798,-.476),(.075,.165,.096),-.47)
    return sculpt(raw,'River horse • source',args.detail,23800)

ink=(.009,.006,.005)
umber=(.036,.018,.011)
bay=(.218,.071,.032)
light=(.475,.186,.064)
ivory=(.73,.66,.52)

def pigment(p):
    x,h,f=game(p)
    flank=sm(.2,.325,abs(x))*sm(.71,.96,h)
    grain=.98 + .014*sin(284*h+29*f) + .02*sin(57*h+68*f)*sin(71*f-49*x)
    col=tint(bay,light,.40*flank + .1*sin(20*h+5*f)**2)
    col=times(col,(.53+.47*sm(.67,1.1,h))*(1-.28*sm(1.12,1.48,h)*sm(.138,0,abs(x))))
    # Points, heel socks and the lighter hairs low on the flank.
    if h<.77:
        end=.47 if f>0 else .53
        col=tint(ink,col,sm(end-.28,end+.19,h))
        if (x>0) != (f>0):
            cut=(.30 if f<0 else .194) + .02*sin(f*58+h*12)
            col=tint(col,ivory,sm(cut+.014,cut-.02,h))
    if f>.78 and h>1.25:
        eye=hypot((abs(x)-.126)*1.4,hypot(h-1.734,f-1.022))
        col=tint(col,umber,.85*sm(.097,.031,eye))
        col=tint(col,(.068,.048,.041),sm(1.534,1.406,h)*sm(.995,1.108,f))
        blaze=.021+.023*sm(.087,.008,abs(h-1.761))+.005*cos(h*56)
        col=tint(col,ivory,sm(blaze+.008,blaze-.01,abs(x+.006*cos(h*27)))
            *sm(.966,1.046,f)*sm(1.43,1.56,h))
    return times(col,grain)

def features(raw):
    for s in [-1,1]:
        suffix='L' if s>0 else 'R'
        for fore in [True,False]:
            x=s*(.159 if fore else .151)
            f=.489 if fore else -.536
            bone=('Front' if fore else 'Back')+suffix+'Hoof'
            def horn(i,j):
                tone=(.084,.061,.044) if (s>0)==fore else (.205,.156,.105)
                return times(tone,[.63,.94,1.,.75,.62][i]*(.93+.07*cos(j*8.7)))
            raw.loft([(x,y,f+off,w,d) for y,off,w,d in [
                (0.,.026,.059,.069),(.011,.024,.064,.075),(.035,.016,.061,.07),
                (.077,-.005,.051,.052),(.094,-.014,.044,.044)]],'y',16,horn,bone)
            raw.ball((x,.039,f-.022),(.048,.031,.037),0,umber,bone,10,6)
        ear='Ear'+suffix
        raw.loft([(s*x,y,z,w,d) for x,y,z,w,d in [
           (.056,1.809,.839,.031,.031),(.069,1.863,.843,.035,.034),
           (.083,1.915,.845,.038,.025),(.092,1.962,.866,.025,.018),
           (.096,1.993,.888,.006,.006)]],'y',12,lambda i,j:tint(bay,ink,i*.237),ear)
        raw.loft([(s*x,y,z,w,d) for x,y,z,w,d in [
           (.073,1.88,.868,.011,.011),(.083,1.916,.869,.027,.010),
           (.091,1.957,.881,.015,.009),(.094,1.978,.888,.005,.003)]],'y',9,(.058,.028,.018),ear)
        head='Head'
        raw.ball((s*.116,1.741,1.022),(.014,.018,.027),.08,(.012,.006,.004),head,16,10)
        raw.ball((s*.129,1.739,1.026),(.0035,.010,.016),.09,(.047,.019,.006),head,12,8)
        raw.ball((s*.132,1.74,1.029),(.003,.008,.011),0,(.002,.001,.002),head,10,6)
        raw.ball((s*.134,1.745,1.033),(.0017,.0021,.0035),0,(.78,.75,.68),head,6,4)
        raw.lock([(s*x,y,z) for x,y,z in [
            (.107,1.745,.981),(.125,1.761,1.006),(.125,1.761,1.022),
            (.122,1.749,1.045),(.098,1.721,1.057)]],[.006,.009,.006,.005,.003],7,umber,head)
        raw.ball((s*.09,1.44,1.225),(.009,.026,.018),-.57,ink,head,10,6)
        raw.lock([(s*x,y,z) for x,y,z in [
            (.09,1.438,1.207),(.093,1.457,1.205),(.092,1.468,1.219),
            (.086,1.45,1.24),(.078,1.424,1.249)]],[.005,.008,.01,.008,.004],7,(.083,.058,.049),head)
        raw.lock([(s*x,y,z) for x,y,z in [
            (0,1.361,1.259),(.051,1.366,1.244),(.077,1.376,1.211),
            (.096,1.392,1.174),(.09,1.406,1.128)]],[.003,.0035,.004,.004,.0025],6,ink,head)
    # Uneven locks in three bands create a root shadow and a soft outline.
    def strand():
        return times((.023,.013,.010),.40+rng.random()**3*1.82)
    crest=[(.314,1.473,.039),(.392,1.511,.055),(.47,1.62,.079),
           (.553,1.731,.091),(.654,1.808,.096),(.76,1.848,.094),(.845,1.867,.072)]
    raw.lock([(0,h-.018,z) for z,h,w in crest],[.024,.042,.044,.047,.043,.032,.021],10,ink)
    for i in range(126):
        u=rng.random()*(len(crest)-1)
        k=int(u)
        z,h,w=(interp(a,b,u-k) for a,b in zip(crest[k],crest[k+1]))
        s=1 if i%4 else -1
        thick=.008+.014*rng.random()
        fall=(.15+.13*rng.random())*(.5+.5*sm(.35,.63,z))*(1 if s==1 else .66)
        a=.03+rng.random()*.081
        raw.lock([(s*x,y,f) for x,y,f in [
           (.007+.017*sin(3.777*i),h-.044-.023*cos(i),z+.012+.012*sin(i)),
           (.011,h+.027,z-.028),(w*.73,h+.01,z-a*.66),
           (w*1.68,h-fall*.56,z-a*.8),(w*1.82,h-fall*.86,z-a),
           (w*1.9,h-fall,z-a-.02)]],
           [thick*.34,thick,thick,thick*.65,thick*.38,.00065],5,strand(),flat=.66)
    for i in range(29):
        x=(rng.random()-.48)*.092
        h=.026*(rng.random()-.5)
        d=.032*(rng.random()-.5)
        raw.lock([(x,1.856+h,.885+d),(x*.85,1.897+h,.911+d),(x*.68,1.877+h,.965+d),
                  (x+.023+h,1.82+h,1.032+d),(x+.038+d,1.79-rng.random()*.086,1.074+d)],
                 [.014,.013,.012,.009,.001],5,strand(),'Head')
    # The dock enters the croup. Every strand grows from that dock.
    raw.lock([(0,1.345,-.678),(0,1.315,-.785),(0,1.22,-.849),(0,.96,-.895),
              (.027,.714,-.974),(.039,.44,-1.023),(.005,.247,-.999)],
             [.057,.074,.075,.064,.059,.048,.019],11,ink,'Tail')
    for i in range(91):
        x=(rng.random()-.5)*.139
        depth=(rng.random()-.5)*.081
        tip=.185+rng.random()**1.4*.41
        thick=.009+.016*rng.random()
        fan=(rng.random()-.5)*.128
        h=.055*(rng.random()-.5)
        knots=[(x*.3,1.335+h,-.71+depth*.7+.013*sin(12.1*i)),(x*.69,1.31+h*.62,-.788+depth*.34),
               (x,1.18-h,-.862+depth),(x,.921+h,-.91+depth),
               (.035+x,.75,-.96+depth*1.2),
               (.042+x,interp(tip,.75,.47),-1.021+depth),
               (.018+x+fan*.64,tip+.079,-1.012+depth*1.5),
               (x+fan,tip,-.971+depth)]
        raw.lock(knots,[thick*v for v in [.31,.93,1,.96,.88,.67,.4,.067]],5,strand(),'Tail',.86)

# Equine rig. Keep every bone axis in object space so baked transforms also
# work in glTF without special joint constraints in the browser.
body_center=point(0,1.12,-.08)
neck=point(0,1.297,.43)
head=point(0,1.726,.873)
dock=point(0,1.308,-.745)
brush=point(0,.82,-.937)
joints={
    "Body":(body_center,None),
    "Neck":(neck,"Body"),
    "Head":(head,"Neck"),
    "Tail":(dock,"Body"),
    "Brush":(brush,"Tail")
}
limbs={}
for side,sign in [('L',1),('R',-1)]:
    joints['Ear'+side]=(point(.068*sign,1.847,.841),'Head')
    for front in [True,False]:
        leg=('Front' if front else 'Back')+side
        x=sign*(.159 if front else .151)
        top=point(x,.808,.37) if front else point(x,.83,-.394)
        knee=point(x,.476,.469) if front else point(x,.513,-.624)
        pastern=point(x,.179,.418) if front else point(x,.185,-.615)
        shoulder=point(x,1.19,.486) if front else point(x,1.22,-.583)
        joints[leg+'Base']=(shoulder,'Body')
        joints[leg]=(top,leg+'Base')
        joints[leg+'Lower']=(knee,leg)
        joints[leg+'Hoof']=(pastern,leg+'Lower')
        offset=(.25 if front else 0.)+(.0 if sign>0 else .5)
        limbs[leg]=(top,knee,pastern,front,offset)

def weights(p,hint):
    x,y,z=game(p)
    if hint=='Tail':
        w=sm(1.4,1.225,y)
        tail=sm(.978,.55,y)
        return {'Body':1-w, 'Tail':w*(1-tail),'Brush':tail}
    if hint:
        return {hint:1.0}
    if y>1.15 and z>.24:
        # The cheek and chin rotate with the poll. Blend across the throat,
        # not the face. The withers stay attached to the barrel.
        n=sm(.28,.68,z+.735*(y-1.31))*sm(1.16,1.45,y+.5*(z-.5))
        h=sm(.776,.953,z+.215*(y-1.58))*sm(1.25,1.5,y+.6*(z-.887))
        return {'Body':(1-n)*(1-h),'Neck':n*(1-h),'Head':h}
    if y>=1.13 or (y>.685 and abs(z)<.095):
        return {'Body':1.}
    prefix='Front' if z>0 else 'Back'
    leg=prefix+('L' if x>0 else 'R')
    top,knee,hoof,front,offset=limbs[leg]
    limb=sm(1.167,.705,y) * (1.-sm(.605,.764,y)*(1-sm(.029,.164,abs(x))))
    hinge=sm(top.z-.115,top.z+.074,y)
    if y>.645:
        limb*=sm(.075,.38,abs(z))*sm(.85,.494,z)
    lower=sm(knee.z+.077,knee.z-.066,y)
    link=sm(hoof.z+.053,hoof.z-.061,y)
    return {'Body':1-limb,leg+'Base':limb*hinge,leg:limb*(1-lower)*(1-hinge),
            leg+'Lower':limb*lower*(1-link), leg+'Hoof':link}

stride=1.21
stance=.645
# Strides are measured in the same resting horse space as the mesh. Road
# animations span one normalized cycle. The game clock advances them by the
# distance actually travelled. A slower gait spends longer in stance.
gaits = {
    "Trot": (1.90, .398, .201, {"BackL":0., "FrontR":0., "BackR":.5, "FrontL":.5}),
    "Canter": (3.185, .312, .235, {"BackR":0., "BackL":.213, "FrontR":.213, "FrontL":.427}),
    "Gallop": (6.04, .185, .342, {"BackR":0., "BackL":.171, "FrontR":.369, "FrontL":.558}),
}


def hoof_arc(u, length, ground, rise):
    # When load bearing, dz/dt is exactly minus forward travel. The
    # suspending hoof clears the ground with zero lift speed on landing.
    s=sat((u-ground)/(1.-ground))
    t=sm(0,1,s)
    if length>5.0 and u>=ground:
        # Follow-through eases out of the long stride before the limb is
        # tucked. Match the stance velocity at both ends of suspension.
        ease=s*(1-s)*(1-2*s)*exp(-10*s*(1-s))
        dz=length*((t-.5)*ground-(1-ground)*ease)
        return dz,rise*sin(pi*s)**2,s
    # Tuck more quickly after toe-off for the extended reach at a canter.
    if length>2.6:
        t+=.025*sin(tau*s)*sin(pi*s)
    return (length*(ground*.5-u+t),rise*sin(pi*s)**2,s)


def flex(matrices,leg,u,weight,mode):
    top,knee,foot,front,phase=limbs[leg]
    scapula=joints[leg+'Base'][0]
    if mode in gaits:
        length,ground,rise,feet=gaits[mode]
        phase=feet[leg]
    else:
        length,ground,rise=stride,stance,.148
    dz,lift,s=hoof_arc((u-phase)%1.,length,ground,rise)
    # At the crossover the fore toe leaves the road just ahead of the
    # next hind strike. Keep the two hoof walls clear even in extension.
    if mode=='Trot':
        dz+=.056 if front else -.055
    elif mode=='Gallop':
        dz+=.083 if front else -.083
    dz*=weight
    lift*=weight
    f=foot+point(0,lift,dz)
    # The scapula slides, and the hip and stifle share the reaching motion.
    # Limit vertical reach before the knee straightens to avoid popping.
    a=(knee-top).length
    b=(foot-knee).length
    z=-top.y+dz*(.495 if front else .393)+(0.01 if front else .46)*lift
    if mode in gaits:
        z+=dz*.049
    reach=sqrt(max(0,(a+b-(.006 if front else .009))**2-(f.y+z)**2))
    height=min(top.z+lift*(.49 if front else .33),f.z+reach)
    shoulder=point(top.x,height,z)
    d=(f-shoulder).length
    unit=(f-shoulder)/d
    along=(d*d+a*a-b*b)/(2*d)
    perpendicular=Vector((0,unit.z,-unit.y))*(1 if front else -1)
    k=shoulder+unit*along+perpendicular*sqrt(max(0,a*a-along*along))
    matrices[leg+'Base']=between(top,scapula,shoulder,matrices['Body']@scapula)
    matrices[leg]=between(top,knee,shoulder,k)
    matrices[leg+'Lower']=between(knee,foot,k,f)
    fold=.16 if mode=='Gallop' else .493 if mode in gaits else .26
    matrices[leg+'Hoof']=T(f)@rx(fold*weight*sin(s*pi*2)*sin(s*pi))@T(-foot)

def pose(mode,u):
    a=tau*u
    move=float(mode=='Walk' or mode in gaits)
    lower=sm(.046,.273,u)*sm(.882,.658,u) if mode=='Feed' else 0.
    breathe=.0047*sin(a if move else a*2)
    side=.018*sin(a-.17)*move
    body=T(point(side,breathe+.012*move*cos(2*a+.7),0))@pivot(body_center,
        rx(.009*sin(2*a-.7)*move)@roll(move*.034*cos(a+.33)))
    if mode=='Trot':
        up=.036*cos(2*a+.53)
        body=T(point(.012*sin(a),up,.009*cos(2*a-.47)))@pivot(body_center,
            rx(.017*sin(2*a-.47))@roll(.027*cos(a-.13)))
    elif mode=='Canter':
        # Compression under the diagonal pair, extension into suspension.
        up=.063*cos(a+.73)
        body=T(point(.017*sin(a-.24),up,.022*sin(a-.56)))@pivot(body_center,
            rx(.069*sin(a-.77))@roll(.031*sin(a+.31)))
    elif mode=='Gallop':
        up=.069*cos(a+.695)
        body=T(point(.021*sin(a-.15),up,.023*sin(a-.68)))@pivot(body_center,
            rx(.097*sin(a-.91))@roll(.031*sin(a+.36)))
    m={'Body':body}
    alert=(1-move)*(1-lower)
    nod=.064*cos(2*a-.13)*move + .029*sin(3*a)*alert
    if mode=='Gallop':
        nod=.109*sin(a-.485)+.147
    elif mode=='Canter':
        nod=.099*sin(a-.64)-.041
    elif mode=='Trot':
        nod=.051*cos(2*a+.11)-.028
    turn_head=.26*alert*(sin(a)*.81+.38*sin(a*2+.24)) + .033*move*sin(a)
    down=1.03*lower+nod+.028*(1-move)+.027*lower*sin(10*a)
    m['Neck']=body@pivot(neck,turn(turn_head*.52)@rx(down))
    m['Head']=m['Neck']@pivot(head,turn(turn_head)@rx(-lower*.154-nod*.58+.02*sin(2*a)))
    for name,sign in [('EarR',-1),('EarL',1)]:
        tilt=sat(.5+.5*sin(2*a+sign*1.44))**7
        flick=sin(6*a+sign)*tilt
        m[name]=m['Head']@pivot(joints[name][0],roll(sign*(tilt*.41+.16*flick))@rx(.21*flick))
    swing=(.12*sin(a*2)+.37*sin(a*4-.1)*sm(.37,.92,sin(a))) if not move else .151*sin(a-.6)
    trail=.221 if mode=='Trot' else .328 if mode=='Canter' else .394 if mode=='Gallop' else 0.
    m['Tail']=body@pivot(dock,roll(swing)@rx(.034+.190*move+.226*abs(swing)+trail))
    m['Brush']=m['Tail']@pivot(brush,roll(.16*cos(a if move else a*3))@rx(-swing*.33))
    for leg in limbs:flex(m,leg,u,move,mode)
    return m

def main():
    horse,hints=painted(body(),pigment,features,'River horse','Bay')
    arm=bind(horse,hints,joints,weights,'RiverHorse')
    bpy.context.view_layer.update()
    audit(horse,work)
    clips={}
    for mode,seconds in [('Walk',1),('Trot',1),('Canter',1),('Gallop',1),('Feed',8),('Rest',5)]:
        action=animate(arm,mode,seconds*scene.render.fps,joints,pose)
        clips[mode]=action
    arm.animation_data.action=None
    for pb in arm.pose.bones:
        pb.matrix_basis=Matrix.Identity(4)
    scene.frame_set(0)
    bpy.context.view_layer.update()
    export_glb(args.out)
    if args.preview:
        for label,mode,frame,angle in [
            ('standing','Rest',17,.52), ('step','Walk',26,-.205),
            ('advance','Walk',6,.11), ('grazing','Feed',120,.19)]:
            arm.animation_data.action=clips[mode]
            scene.frame_set(frame*4)
            preview(work,label,angle=angle)
main()
