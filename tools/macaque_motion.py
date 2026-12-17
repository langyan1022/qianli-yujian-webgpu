"""Pose-space animation and analytic contacts for the Huaguo troupe.
Coordinates here are (right, up, forward) in metres. All transforms
returned to the keyframe sampler are Blender world-space deltas.
"""
from math import sin, cos, pi, sqrt, exp, atan2
from mathutils import Vector, Matrix
from animal_sculpt import point as P, game, sm, sat, tau, interp, T, rx, turn, roll, pivot

# Rest form stands slightly hunched to preserve the armpit and the fold
# between the palm and the torso in both reaching and knuckle-running.
hip=P(0,.352,.000)
chest=P(0,.487,.018)
neck=P(0,.637,.066)
head=P(0,.716,.107)
sides=[(1,'L'),(-1,'R')]
joints={'Root':(P(0,0,0),None),'Pelvis':(hip,'Root'),'Chest':(chest,'Pelvis'),
        'Neck':(neck,'Chest'),'Head':(head,'Neck'),'Jaw':(P(0,.726,.191),'Head')}
limbs={}
for s,l in sides:
    joints['Eye'+l]=(P(.041*s,.796,.213),'Head')
    joints['Lid'+l]=(P(.041*s,.796,.213),'Head')
    joints['Ear'+l]=(P(.099*s,.79,.107),'Head')
    joints['Brow'+l]=(P(.048*s,.823,.211),'Head')
    for fore in [True,False]:
        if fore:
            start=P(s*.119,.602,.055)
            hinge=P(s*.213,.455,.016)
            end=P(s*.272,.35,.164)
            name='Arm'+l
        else:
            start=P(.079*s,.345,0)
            hinge=P(.113*s,.211,.143)
            end=P(.103*s,.041,.053)
            name='Leg'+l
        joints[name]=(start,'Chest' if fore else 'Pelvis')
        joints[name+'Lower']=(hinge,name)
        joints[name+'Pad']=(end,name+'Lower')
        limbs[name]=start,hinge,end,s,fore

tail=[P(0,.373,-.071),P(.002,.336,-.139),P(.008,.285,-.203),
      P(.014,.245,-.267),P(.019,.213,-.335),P(.02,.195,-.401),
      P(.02,.201,-.479),P(.009,.229,-.541),P(-.011,.261,-.583),P(-.035,.303,-.617)]
for i,a in enumerate(tail[:-1]):
    joints['Tail%d'%i]=(a,'Pelvis' if i==0 else 'Tail%d'%(i-1))

def segment(a,b,c,d):
    return T(c)@(b-a).rotation_difference(d-c).to_matrix().to_4x4()@T(-a)

def ik(m,name,goal,pole,tip):
    a,b,c,s,fore=limbs[name]
    top=m['Chest' if fore else 'Pelvis']@a
    upper=(a-b).length
    lower=(b-c).length
    axis=goal-top
    length=max(abs(upper-lower)+.002,min(upper+lower-.0004,axis.length))
    axis.normalize()
    bend=(pole-axis*pole.dot(axis)).normalized()
    h=(upper*upper+length*length-lower*lower)/(2*length)
    center=top+axis*h+bend*sqrt(max(0,upper*upper-h*h))
    actual=top+axis*length
    m[name]=segment(a,b,top,center)
    m[name+'Lower']=segment(b,c,center,actual)
    m[name+'Pad']=T(actual)@tip@T(-c)

def mass(m,dest,incline,twist=0,sway=0):
    m['Pelvis']=T(dest)@turn(.42*twist)@roll(sway)@rx(incline)@T(-hip)
    m['Chest']=m['Pelvis']@pivot(chest,turn(.58*twist)@roll(sway*-.413)@rx(-.039))
    m['Neck']=m['Chest']@pivot(neck,rx(-incline*.419))

def glance(m,u,yaw,pitch,bank,opening=0):
    pos=m['Neck']@head
    m['Head']=T(pos)@turn(yaw)@roll(bank)@rx(pitch)@T(-head)
    m['Jaw']=m['Head']@pivot(joints['Jaw'][0],rx(.17*opening))
    for s,l in sides:
        # The eyelid pivots around the eye, preserving the corneal bulge.
        blink=exp(-(17*(u-.272))**2)+exp(-(23*(u-.846))**2)
        for label,q in [
            ('Eye',turn(.069*sin(tau*2*u+.391))@rx(-.034*cos(3*tau*u))),
            ('Lid',rx(1.214*blink)),
            ('Ear',turn(s*(.061*sin(tau*u*3+s*.857)+.136*exp(-(18*(u-.554-s*.03))**2)))),
            ('Brow',T(P(0,.0029*sin(tau*u+s*.73)+.002*opening,-.00071*blink))),
        ]:
            key=label+l
            m[key]=m['Head']@pivot(joints[key][0],q)

def follow_tail(m,u,run=0,seat=0,lift=0):
    a=m['Pelvis']@tail[0]
    for j,(p,q) in enumerate(zip(tail,tail[1:])):
        t=j/8
        angle=tau*u-t*3.245
        incline=interp(.136-.212*sin(angle)+.721*t*t,.76-.783*t+.343*sin(angle+.47),run)
        incline=interp(incline,-.45+.6*t*t+.181*sin(angle),seat)
        incline+=lift*(1.038-1.637*t)
        yaw=.12+.378*sin(angle+.915)+seat*(.364+.986*t)+.12*t
        vel=P(sin(yaw)*cos(incline),sin(incline),-cos(yaw)*cos(incline))
        b=a+vel*(q-p).length
        b.z=max(b.z,.031-.013*t)
        m['Tail%d'%j]=segment(p,q,a,b)
        a=b

durations={'Bound':15, 'Watch':104, 'Perch':112, 'Eat':96, 'Offer':106, 'Pluck':84, 'Leap':24}
stride=.81

def pose(mode,u):
    # All repeating clips share a pose at t=0 and t=1. Root translation,
    # turning and the ballistic path of a leap are provided by the game.
    if mode=='Leap':u-=.17*sin(tau*u)/tau
    m={'Root':Matrix.Identity(4)}
    a=tau*u
    b=sin(a)
    if mode in ['Bound','Watch','Leap']:
        run=float(mode=='Bound')
        arc=sin(pi*u)**2 if mode=='Leap' else 0.
        land=sin(tau*u)**4 if mode=='Leap' else 0.
        breath=sin(a)*.004*(1-run)
        dip=-.013*cos(2*a-.7)*run-.061*land
        x=.019*b*(1-run)+.01*sin(a-.4)*run
        hips=P(x,.282+dip+breath,0)
        angle=1.243+.023*sin(a+.67)+.042*run*sin(a*2)+.117*arc
        mass(m,hips,angle,-.133*b,.048*b)
        glance(m,u,(1-run)*(.334*b+.234*sin(2*a))+.054*run*b,
               -.101+.172*run-.105*cos(a)+.083*arc,-.096*sin(a+.34),.416*run)
        for name,(_a,_b,_c,s,fore) in limbs.items():
            # Diagonal stance pairs share a speed but not the same touchdown.
            phase=(u+(.5 if s<0 else 0)+(.44 if fore else 0))%1
            contact=.347
            if phase<contact:
                z=stride*(contact*.5-phase)
                high=0.
            else:
                t=(phase-contact)/(1-contact)
                drift=(1-contact)*stride/(tau)
                z=stride*contact*(.5-.5*cos(pi*t)-.5)-drift*sin(tau*t)
                high=sin(pi*t)**2
            z=z*run+.036*(1-run)*s
            height=(.0367 if fore else .041)+high*(.118 if fore else .097)*run
            height+=arc*(.093 if fore else .141)
            dz=.322 if fore else -.046
            dz+=arc*(.113 if fore else -.027)
            foot=P(s*(.143 if fore else .111),height,dz+z)
            ik(m,name,foot,P(.29*s,0,-1 if fore else 1),
               turn(.113*s)@rx(-.188*high*run+.446*arc))
        follow_tail(m,u,run=run,lift=arc)
    else:
        pluck=mode=='Pluck'
        eat=mode=='Eat'
        offer=mode=='Offer'
        reach=sm(.121,.41,u)*(1-sm(.556,.928,u)) if pluck else 0.
        give=sm(.108,.348,u)*(1-sm(.649,.958,u)) if offer else 0.
        bite=sm(.062,.288,u)*(1-sm(.57,.879,u)) if eat else 0.
        chew=.5-.5*cos(a*5)
        y=.112+.003*sin(a)+.239*reach
        h=P(.01*b,y,.096*reach)
        angle=.137+.038*sin(a+.625)-.214*reach+.184*give
        mass(m,h,angle,.044*b-.193*reach,-.052*sin(a+.07)+.172*reach)
        glance(m,u,.226*sin(a+.064)+.144*sin(2*a+.022)-.18*reach,
               .05+.11*cos(2*a)+.37*chew*bite-.635*reach-.213*give,-.128*b,
               chew*bite+.327*give)
        for name,(_a,_b,_c,s,fore) in limbs.items():
            if not fore:
                ankle=P(.118*s,.0425,.251)
                ik(m,name,ankle,P(.911*s,1,.338),turn(.411*s)@rx(.041))
                continue
            hand=P(.151*s,.117+.019*sin(a+s*.38),.237)
            orient=turn(-.295*s)@rx(.34)
            if pluck:
                lifted=P(.149*s,.839,.228) if s>0 else P(-.344,.39,.18)
                hand=hand.lerp(lifted,reach)
                orient=turn(-.58*s)@rx(-1.119*reach)
            if eat or offer:
                z=.217+bite*.033+give*.215
                hand=P(.083*s,.218+.014*b+bite*(.193+.012*chew)+give*.148,z)
                orient=turn(-.744*s)@rx(-.437-.256*bite)@roll(.413*s)
            ik(m,name,hand,P(.915*s,-.749,-.74),orient)
        follow_tail(m,u,seat=1.-reach,lift=.37*reach)
    return m
