"""Original bridge encounter. All angular inputs in radians.
Solve in the rest frame, then conjugate into the Maya-derived local bases.
"""
from math import sin, cos, pi, tau, atan2, sqrt, exp
from mathutils import Vector, Matrix, Quaternion
from loom import mix, sm, sat, interp

X=Vector((1,0,0))
Y=Vector((0,1,0))
Z=Vector((0,0,1))
Q=Quaternion()
RX=lambda a:Quaternion(X,a)
RY=lambda a:Quaternion(Y,a)
RZ=lambda a:Quaternion(Z,a)
LENGTH=15.
CYCLE=8.

# Additional samples at each change in the hand trajectory. The simulated
# layers have their own rest-relative deltas, so blend idle and gesture in
# exactly the same space as the skeleton. Both endpoints share a sample.
REST_DRIFT=(0.,1.,2.,3.,4.,5.,6.,7.,8.)
HAND_DRIFT=(0.,.92,1.48,2.01,2.496,3.036,3.471,3.86,4.25,4.65,5.14,5.74,6.17,
            6.74,7.41,8.152,8.89,9.54,10.11,10.66,11.24,12.,12.492,12.913,
            13.265,13.69,14.086,14.522,15.)
DRIFT=[(f'Drift{int(active)}_{i:02}',t,active)
       for active,times in ((False,REST_DRIFT),(True,HAND_DRIFT))
       for i,t in enumerate(times[:-1])]


def suspension(t,active):
    keys={name:0. for name,_,_ in DRIFT}
    stamps=HAND_DRIFT if active else REST_DRIFT
    t%=stamps[-1]
    for i,(a,b) in enumerate(zip(stamps,stamps[1:])):
        if a<=t<b:
            v=(t-a)/(b-a)
            keys[f'Drift{int(active)}_{i:02}']=1.-v
            keys[f'Drift{int(active)}_{(i+1)%(len(stamps)-1):02}']=v
            break
    return keys


def ease(a,b,c,d,t):
    return sm(a,b,t)*(1-sm(c,d,t))


def basis(d,hint):
    x=d.normalized()
    z=(hint-x*hint.dot(x)).normalized()
    return Matrix((x,z.cross(x),z)).transposed().to_quaternion()


def map_axes(d,up,e,v):
    return basis(e,v)@basis(d,up).inverted()


def hand(q,P,s,lift,near,focus,u):
    side='_L' if s==1 else '_R'
    S=P['Shoulder'+side]
    A=P['Elbow'+side]
    H=P['Wrist'+side]
    M=P['MiddleFinger1'+side]
    L=(S-A).length
    R=(A-H).length
    def point(x,y,z):return Vector((x*s,y,z))
    # Start relaxed at the side. The non-leading wrist comes to the sash.
    W=point(.206+.006*sin(u*2+s),-.115-.009*cos(u+s),.887+.005*sin(u+s))
    W=W.lerp(point(.143,-.187,1.084+.013*cos(u)),near)
    W=W.lerp(point(.241-.068*focus,-.371-.041*focus,1.103+.135*focus+.007*sin(2*u)),lift)
    pole=point(.481-.087*lift,.266-.37*lift,.927-.031*lift)
    f=(W-S).normalized()
    distance=min(L+R-.004,max(.05,(W-S).length))
    W=S+distance*f
    h=(L*L-R*R+distance**2)/(2*distance)
    elbow=S+f*h+(pole-S-f*f.dot(pole-S)).normalized()*sqrt(max(0.,L**2-h*h))
    ru,rf=A-S,H-A
    du,df=elbow-S,W-elbow
    normal=du.cross(df).normalized()
    original=ru.cross(rf).normalized()
    U=map_axes(ru,original,du,normal)
    V=map_axes(rf,original,df,normal)
    # Distribute forearm roll instead of pinching the wrist at a single pivot.
    finger=point(-.12,-.29,-1.).lerp(point(-.823,-.37,-.371),near)
    finger=finger.lerp(point(-.116,-1.,.161+.05*focus),lift).normalized()
    dorsal=point(1.,.15,.011).lerp(point(.223,-1.,.58),near).normalized()
    dorsal=dorsal.lerp(point(.327,.154,-1.),lift).normalized()
    hand=map_axes(M-H,Z,finger,dorsal)
    reference=V@Z
    axis=df.normalized()
    def cross_plane(v):return (v-axis*v.dot(axis)).normalized()
    va=cross_plane(reference)
    vb=cross_plane(dorsal)
    turn=atan2(axis.dot(va.cross(vb)),va.dot(vb))
    # Arm parts inherit their parent's rotation. Partial bones are siblings.
    elbow_delta=U.inverted()@V
    q['Shoulder'+side]=U
    q['ShoulderPartial'+side]=Q.slerp(U,.51)
    q['Elbow'+side]=elbow_delta
    q['ElbowPartial'+side]=Q.slerp(elbow_delta,.5)
    for name in ('ElbowPart1','ElbowPart2'):
        q[name+side]=V.inverted()@Quaternion(axis,turn*.403)@V
    rolled=Quaternion(axis,turn*.806)@V
    wrist_delta=rolled.inverted()@hand
    q['Wrist'+side]=wrist_delta
    q['WristPartial'+side]=Q.slerp(wrist_delta,.47)
    for i,digit in enumerate(('Index','Middle','Ring','Pinky')):
        bend=(.133+.048*i+.036*sin(u*2+.4*i))*(1-.563*lift-.319*near)+.037*lift
        k=digit+'Finger'
        for j,factor in enumerate((1.,1.34,.741),1):
            bone=k+str(j)
            curl=Quaternion((M-H).cross(-Z).normalized(),factor*bend)
            angle=-.054*(i-1.24)*s*(1-.43*lift)
            if j==1:curl=Quaternion(Z,angle)@curl
            q[bone+side]=curl
            if j>1:q[bone+'Partial'+side]=Q.slerp(curl,.5)
    q['ThumbFinger1'+side]=RY(s*.133)@RZ(-s*.07)
    q['ThumbFinger2'+side]=RY(s*.109)
    return W


def beat(t,play):
    # Listen, catch a glint, pass it to the traveller, then lower the hand.
    if not play:return 0,0,0,0,0
    listen=ease(.12,1.525,3.921,4.79,t)
    lift=ease(3.01,5.73,11.986,14.384,t)
    focus=ease(5.72,7.74,8.35,10.55,t)
    settle=ease(1.358,3.533,12.16,14.848,t)
    nod=ease(11.978,12.681,12.822,13.697,t)
    return listen,lift,focus,settle,nod


def perform(P,t,play=True):
    q={}
    u=t*tau/(LENGTH if play else CYCLE)*(2 if play else 1)
    listen,lift,focus,settle,nod=beat(t,play)
    sway=sin(u)
    gaze=.057*sin(u+.421)-.34*listen-.094*lift+.129*focus
    tilt=.036+.023*cos(u)+.217*listen+.233*lift*(1-focus)+.168*nod-.074*focus
    roll=.035*sin(u-.798)+.089*listen+.051*focus
    q['Spine1_M']=RZ(-.064*listen+.044*lift)@RX(-.014-.012*sway-.027*lift)
    q['Chest_M']=RZ(.013*sway-.066*listen+.045*lift)@RX(.018-.014*cos(u))@RY(.016*sway)
    for i,k in enumerate(('Neck_M','NeckPart1_M','NeckPart2_M','Head_M')):
        s=(.216,.194,.19,.4)[i]
        q[k]=RZ(gaze*s)@RX(tilt*s)@RY(roll*s)
    for v in [1,-1]:
        side='_L' if v==1 else '_R'
        q['Eye'+side]=RZ(-.042*listen-.069*focus-.016*v)@RX(.038*listen+.039*lift-.049*focus)
        hand(q,P,v,lift if v<0 else 0,settle*.986 if v>0 else 0,focus,u)
        # Hair, pendants, sleeve ties, flared skirt and sash use native
        # auxiliary chains. Movement decays from the body into the cloth.
        q['joint40'+side]=RY(-.058*listen-.027*sin(3*u+v))@RX(.059*sin(2*u+.35))
        q['joint30'+side]=q['Shoulder'+side].inverted()@RX(.037*sin(u*2+v)+.061)@RY(v*(.039*sin(u)-.034))
        for j in (1,2):
            q['joint%d'%(j+30)+side]=RX(.082*sin(u*2-.45*j+v)-.014*j)@RY(v*.069*sin(u-.614*j))
        for chain in (['joint%da'%i+side for i in range(11,18)],
                      ['joint%d'%i+side for i in range(24,30)],
                      ['joi0%d_L'%i for i in range(2,9)] if v==1 else ['joi01_R']+['joi0%d_R'%i for i in range(9,15)]):
            for j,k in enumerate(chain):
                q[k]=RX(.009*sin(u-.337*j)+.0052*cos(2*u+.224*v-.362*j))@RY(.0084*sin(u-.389*j+.248*v))
        for j in range(4):
            q['joint%d'%(47+j)+side]=RX(.036*sin(u*2-.559*j)+.013)@RY(.049*cos(u-.45*j))
    for j in range(6):
        q['joint%d_M'%(18+j)]=RX(.013*sin(u-.337*j)+.0095)@RY(.0094*sin(u-.389*j))
    for j in range(7):
        q['joint%d_M'%(4+j)]=RY(.032*sin(u*2-.56*j)-roll*.083)@RX(.014*sin(3*u-.7*j)-tilt*.083)
    for j in range(7):
        q['joint%d_M'%(33+j)]=RY(.026*sin(3*u-.594*j))@RX(-.011-.009*cos(u-.354*j))
    return q


def face(t,play):
    times=(1.639,4.941,8.552,12.61,13.831) if play else (1.74,5.99)
    blink=max(ease(b-.112,b-.008,b+.028,b+.17,t) for b in times)
    jaw=0.
    smile=.095+.06*sin(t*tau/(LENGTH if play else CYCLE))
    if play:
        for b,d in [(1.435,.171),(1.846,.166),(2.14,.139),(2.56,.173),(2.914,.236),
                    (9.046,.138),(9.252,.112),(9.496,.141),(9.849,.22),(10.354,.184),
                    (10.625,.127),(10.914,.13),(11.325,.227)]:
            jaw=max(jaw,ease(b-d,b,b+.019,b+d,t)*.847)
        smile+=.768*ease(7.662,9.034,12.686,14.575,t)
    return {'CloseEyes':blink,'Speak':jaw,'Smile':smile,**suspension(t,play)}


def rig_info(arm):
    P={b.name:b.head_local.copy() for b in arm.data.bones}
    Q={b.name:b.matrix_local.to_quaternion() for b in arm.data.bones}
    return P,Q


def pose(arm,actors,t,play=True,data=None):
    P,R=data or rig_info(arm)
    q=perform(P,t,play)
    for name,value in q.items():
        b=arm.pose.bones[name]
        b.rotation_mode='QUATERNION'
        b.rotation_quaternion=R[name].inverted()@value@R[name]
    for name,value in face(t,play).items():
        for o in actors:
            if not o.data.shape_keys:continue
            key=o.data.shape_keys.key_blocks.get(name)
            if key:key.value=value
    return q
