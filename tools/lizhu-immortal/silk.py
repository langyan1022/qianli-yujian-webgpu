"""Moon satin. A cutaway yoke, crossed sash, split train and jade ornaments.
All pattern lengths in mm. The two sheer sleeves are solved in water.py.
"""
from math import sin,cos,pi,tau,atan2,exp
from mathutils import Vector
from loom import Panel,material,sm,mix,sat,blend,interp,weights,colour,dye
from atlas import cut
from couture import cloth
from diadem import brow

GOLD=0xe5c58e
PEARL=0xf1f6ff
JADE=0x279d9b
MINT=0xa4e4e0
PINE=0x246f83
SILVER=0xcbddeb
ICE=0xe5fdff
WHITE=0xffffff
X=Vector((1,0,0))
Y=Vector((0,1,0))
Z=Vector((0,0,1))
spine=[(961,'Root_M'),(1020,'RootPart1_M'),(1070,'Spine1_M'),(1114,'Spine1Part1_M'),(1165,'Chest_M')]
# Height, half width, front, back. The interior continues beneath the wrap.
shape=[
 (867,151,-113,89),(913,143,-124,89),(956,134,-128,73),
 (990,121,-127,54),(1020,109,-125,32),(1050,96,-119,16),
 (1086,93,-119,16),(1125,96,-121,27),(1169,106,-128,46),
 (1195,117,-143,51),(1214,121,-149,57),(1234,123,-148,62),(1254,125,-140,67),
 (1274,133,-117,70),(1296,142,-92,72),(1316,135,-70,69),(1335,112,-51,63),
 (1346,91,-43,56),(1355,66,-39,52),(1365,48,-39,48),
 (1377,43,-42,45),(1388,40,-43,39),(1405,42,-48,34)]
back=[(-h,f'joint{i}_M') for i,h in enumerate((900,785,661,563,427,301),18)]
front=[(-h,'joi%02d_'%i) for i,h in enumerate((913,803,689,555,426,321,221),2)]
side=[(-h,'joint%da_'%i) for i,h in enumerate((915,815,702,575,453,333,224),11)]
trail=[(-h,'joint%d_'%i) for i,h in enumerate((893,771,652,534,413,277),24)]


def drape(z,a):
    if z>=962: return weights(spine,z)
    s='L' if a>0 else 'R'
    v=abs(a)
    def chain(t,which=s):
        if t is front and which=='R':
            # Original names are asymmetric on this chain.
            names=('joi01_R','joi09_R','joi010_R','joi011_R','joi012_R','joi013_R','joi014_R')
            return weights([(h,n) for (h,_),n in zip(front,names)],-z)
        return {k+which:f for k,f in weights(t,-z).items()}
    if v<.32:
        w=blend(chain(front),chain(front,'R' if a>0 else 'L'),.5*(1-sm(0,.32,v)))
    elif v<1.3:w=blend(chain(front),chain(side),sm(.35,1.3,v))
    elif v<2.04:w=blend(chain(side),chain(trail),sm(1.3,2.04,v))
    else:w=blend(chain(trail),weights(back,-z),sm(2.04,2.96,v))
    return blend({'Root_M':1},w,sm(968,808,z))


def top(z,a,e=0.):
    a=atan2(sin(a),cos(a))
    r,f,b=interp(shape,z)
    dx=sin(a)
    c=cos(a)
    # Ease over the chest, soft tension pleats drawn toward the left seam.
    ease=sm(1124,1210,z)*(1-sm(1264,1326,z))*max(c,0)
    x=dx*r
    y=(f+b)*.5-c*(b-f)*.5
    y-=32.3*ease*sin(2*a)**2
    y-=7.94*sm(.536,.87,abs(dx))*sm(.01,.42,c)*sm(1186,1224,z)*(1.-sm(1249,1283,z))
    y+=24.2*sm(1165,1248,z)*(1-sm(1303,1357,z))*max(-c,0)*sin(2*a)**2
    if c<0:
        # Back of the shoulder blades is a comparatively flat cut.
        y=mix(y,max(y,b-5.1+1.31*sin(3*a)),sm(1198,1242,z)*(1-sm(1340,1360,z))*sm(0,.461,-c))
    # Turn the lower end of the armhole under the deltoid.
    x*=1.-.055*sm(.692,1.,abs(dx))*sm(1194,1247,z)*(1.-sm(1254,1316,z))
    y+=2.07*ease*cos(a*8.6)*sm(.76,.9,c)
    # Draw the cutaway close to the collarbones. Keep the return at
    # the underarm but thin it towards the upper edge of the stand.
    y+=9.085*sm(.137,.569,abs(dx))*sm(.237,.729,c)*sm(1257,1291,z)*(1.-sm(1328,1358,z))
    fold=sm(922,1000,z)*(1-sm(1293,1360,z))
    fold*=1.6*sin(6*a+.061*z+2*cos(4*a))+.96*sin(9*a-.123*z)
    e+=fold
    w=weights(spine,z)
    neck=sm(1340,1394,z)
    if neck:w=blend(w,weights([(1341,'Chest_M'),(1366,'Neck_M'),(1387,'NeckPart1_M')],z),neck)
    if z>1227:
        q=sm(62,137,abs(x))*sm(1217,1277,z)
        end='L' if x>0 else 'R'
        w=blend(w,{'Scapula_'+end:.83,'Shoulder_'+end:.17},q)
    return Vector((x+dx*e,y-c*e,z)),w


def seabed(z,a,e=0.):
    a=atan2(sin(a),cos(a))
    f=sm(1040,103,z)
    v=sat((1028-z)/993)
    cut=sm(1035,882,z)
    r,ay,by=interp([(0,408,-319,524),(227,308,-250,348),(504,231,-200,225),
                    (746,181,-158,129),(881,159,-132,99),(981,131,-130,60),(1046,107,-128,27)],z)
    front=cos(a)
    if front<0:by+=137*(1-sm(55,531,z))*(-front)**4
    # Fold widths expand toward the hem. No centre-front texture seam.
    drift=a+.023*sin(z*.008+3*a)+v*.068*sin(3*a)
    k=16*drift+sin(5*drift)*.61+v*1.23
    part=.62*sin(k)+.26*cos(2*k+.45)+.31*sin(7*a+.006*z)+.11*sin(33*a+.003*z)
    q=e+(31*v+6*cut)*part
    x=sin(a)*(r+q)+8*f*sin(z*.008)
    y=(ay+by)*.5-front*((by-ay)*.5+q)
    p=Vector((x,y,z))
    seam=sm(925,1027,z)
    if seam:
        fit,w=top(z,a,-5.6+min(8.89,e*.431))
        p=p.lerp(fit,seam)
    return p,drape(z,a)


def yoke_angle(z):
    fold=sm(1207,1309,z)*(1.-sm(1344,1368,z))
    return pi*.5-1.03*fold


def cross_top(silk,gilt,stone):
    # The back is split at centre back. This keeps the branch continuous
    # from below the bust to the collar and keeps both seams under the arm.
    def shape(u,v,offset=0.,part=0):
        z=mix(1046.,1367.,v)
        edge=yoke_angle(z)
        a=(u*2-1)*edge if part==0 else part*(pi-u*edge)
        p,w=top(z,a,offset)
        return p,w,cut('yoke',.5+a/tau,v)
    for k in (0,-1,1):
        def field(u,v):
            p,w,uv=shape(u,v,0.,k)
            return p,w,WHITE,uv
        silk.grid(80 if k==0 else 40,68,field,flip=k==1)
    for s in [-1,1]:
        for side in (0,s):
            def facing(u,v):
                edge=0. if s<0 and side==0 else 1.
                a=.5+.5*v
                p,w,_=shape(edge,a,0.,side)
                # Turn the silk around the exposed seam, ending below the
                # surface of the shoulder. No hollow shell at oblique views.
                d=sm(0.,.21,v)*(1.-sm(.289,.739,v))
                p.x-=u*s*(3.71+8.956*d)
                p.y+=u*(1. if side==0 else -1.)*(1.96+15.21*d)
                p.z-=u*(.853+4.28*d)
                return p,w,dye(0xf7fcff,0xc3d6e2,u),cut('bias',v,.163+u*.521)
            silk.grid(4,47,facing,flip=(s<0)==(side==0))
            for row in range(2):
                def seam(t):
                    u0=0 if s==-1 and side==0 else 1.
                    u=u0+(1-2*u0)*row*(.013 if side==0 else .026)
                    p,w,_=shape(u,.554+.446*t,.94,side)
                    return p,w
                gilt.cord(seam,.649 if row==1 else 1.216,GOLD if row else SILVER,49)
        # Slender gold thread crossing a high collar. A tiny drop at centre.
        def edge(t,v=0.):
            z=1347-63*t+v
            a=s*(.023+.599*t**1.237)
            return top(z,a,2.1)
        gilt.cord(edge,1.051,GOLD,33)
        gilt.cord(lambda u:edge(u,-4.58),.71,ICE,33)
        for i in range(5):
            p,w=edge((i+.5)/5,-1.86)
            stone.bead(p,1.332,w,MINT,7)
    # Turned mandarin collar with a small opening at the throat.
    def collar(u,v,e=0.):
        ang=mix(.006+.164*v*v,tau-.006-.164*v*v,u)
        z=1354+v*(42.9+6.6*cos(ang)-7.24*exp(-94.*sin(ang*.5)**2))
        p,w=top(z,ang,1.41+e+1.28*sin(v*pi))
        return p,w
    silk.grid(88,20,lambda u,v:(*collar(u,v),WHITE,cut('collar',u,v)))
    for side in [0.,1.]:
        gilt.cord(lambda u:collar(u,side,.78),.988,GOLD,110)
        gilt.cord(lambda v:collar(side,v,.88),.883,SILVER,19)
    p,w=top(1344,0,4.728)
    for j in range(8):
        a=j*tau/8
        q=p+X*sin(a)*7.67+Z*cos(a)*9.6
        gilt.bead(q,2.698,w,GOLD,9,1.08)
        stone.bead(q-Y*1.49,2.241,w,PEARL,9,1.09)
    gilt.bead(p,7.534,w,GOLD,15,1.16)
    stone.bead(p-Y*2.72,6.02,w,JADE,15,1.276)
    for j in range(3):
        q,v=top(1327-6.3*j,0,4.063)
        stone.bead(q,2.04+j*.413,v,MINT if j!=1 else GOLD,9,1.3)


def sash(silk,gilt,stone):
    def fold(a,v,e=0):
        dx=sin(a)
        point=1.-sm(.016,1.,abs(a))
        z=1026+17.92*dx**2+80.*v+16.4*v*dx**2-14.*point+6.53*v*cos(3*a)
        pinch=1.76*cos(24.*v+1.63*sin(2*a)-v*3.66*sin(3*a))
        return top(z,a,7.42+pinch+3.28*(1.-sin(pi*v))+e)
    silk.grid(128,24,lambda u,v:(*fold((u-.5)*tau,v),WHITE,cut('waist',u,v)))
    for v in [0.,.074,.868,.936,1.]:
        gilt.cord(lambda u:fold((u-.5)*tau,v,1.),.768 if v in (.074,.868) else 1.28,
                  GOLD if v in [0.,.868,1.] else ICE,151)
    for lip in (0.,1.):
        def facing(u,v):
            p,w=fold(tau*(u-.5),lip,-14.71*v)
            p.z+=(1.-2*lip)*2.134*v
            return p,w,0x88cdd9,cut('waist',u,lip+v*(1.-2*lip)*.119)
        silk.grid(128,4,facing,flip=lip==0.)
    for k in (-1,1):
        # Two pleated, stitched bias strips tuck under the dimples of the
        # central flower. Their narrow gold cords catch a moving highlight.
        def strip(u,v,e=0):
            a=k*mix(.017,2.22,u)
            q=.544+.369*sin(u*3.18)-.537*u
            h=q+(v-.5)*(.261+.103*sin(pi*u))
            return fold(a,h,3.91+.741*sin(v*pi)+e)
        silk.grid(62,6,lambda u,v:(*strip(u,v),0x8fc4ce,cut('bias',u,v)),flip=k<0)
        for v in (0.,1.):
            gilt.cord(lambda u:strip(u,v,.89),.94,GOLD,76)
        for row in range(2):
            def thread(u):
                p,w=fold(k*mix(.19,1.885,u),.426+u*.27-.229*sin(pi*u)-.128*row,5.29)
                p.y-=7.94*sin(pi*u)
                p.x+=k*8.125*sin(pi*u)
                p.z-=14.3*(row+.56)*sin(pi*u)
                return p,w
            gilt.cord(thread,.827,GOLD,55)
            for j in range(11):
                p,w=thread((j+.385)/11.)
                stone.bead(p,2.38 if j%3 else 3.21,w,PEARL if j%3 else MINT,8,1.08)
    # Porcelain lotus. The outer cupped petals open towards the sash,
    # inner petals bend towards the light. Each petal has a raised vein.
    centre,binding=fold(0.,.552,15.73)
    for row,(count,size,width) in enumerate(((11,42.,14.3),(9,30.25,12.17),(7,20.163,9.65))):
        for i in range(count):
            a=tau*i/count+.481*row
            radial=Vector((sin(a),0,cos(a)))
            side=Vector((cos(a),0,-sin(a)))
            def lamina(q,t):
                r=size*(.082+.918*t)
                w=width*(.039+.974*sin(pi*t**1.217)**.665)
                hollow=3.29*q*q*(1.-t**3)
                h=3.+6.4*row+10.13*t*t+(3.95-2.72*row)*sin(pi*t)+hollow
                p=centre+radial*r+side*q*w-Y*h
                return p,binding
            def blade(u,t):
                c=dye(0x1a7c93 if row!=2 else 0x20929c,0xbaf9fe,t**2.061)
                return *lamina(2*u-1,t),c,(u,t)
            stone.grid(8,11,blade)
            gilt.cord(lambda t:lamina(0,.07+.827*t),lambda t:.777-.52*t,PEARL,10,4)
    p=centre-Y*24
    gilt.bead(p,9.839,binding,GOLD,13)
    stone.bead(p-Y*3.881,7.42,binding,JADE,14)
    for j in range(11):
        a=tau*j/11
        stone.bead(p-Y*4.741+X*sin(a)*11.48+Z*cos(a)*11.48,2.29,binding,ICE,9)


def skirt(silk,veil,braid,gilt,stone):
    # The upper edges are under the cummerbund. Flute the inside hem, with
    # the short arc over the left instep and a longer wake behind the heels.
    def floor(a):
        fall=sm(.94,-.33,cos(a))
        short=sm(.94,1.,cos(a-.216))
        return 42.-13.4*fall+57.*short+10.16*sin(6*a+1.)+5.21*cos(a*14.)
    def lining(u,v):
        a=(u-.5)*tau
        z=mix(floor(a),1048,v)
        p,w=seabed(z,a)
        c=dye(0xe3fbff,0xfffcff,sm(.04,.49,v))
        return p,w,c,cut('pleat',u,v)
    silk.grid(200,70,lining)
    def central(u,v,e=0.):
        a=(u-.5)*mix(1.493,.852,v)+.16*cos(3.569*v+.351)
        hem=61.+83.*sm(.677,1.,cos(a-.207))+8.53*cos(13.*a)
        z=mix(hem,1045.,v)
        return seabed(z,a,e+9.86+3.6*sin(3.*a+z*.009))
    silk.grid(62,86,lambda u,v:(*central(u,v),WHITE,cut('bamboo',u,v)))
    gilt.cord(lambda u:central(u,0.,.612),1.233,GOLD,72)
    for u in (0.,1.):
        gilt.cord(lambda v:central(u,v,.784),1.238,SILVER,83)
    for s in [-1,1]:
        def side(u,v,e=0.):
            run=1.-v
            start=.087+.519*sm(0.,.64,run)+.062*sin(5.*run-.3*s)
            end=1.71+.597*run
            a=s*mix(start,end,u)
            hem=68.+16.*sin(4*a)+7.*cos(a*12.)+27*cos(3*u+.54)+14.*sin(a)
            z=mix(hem,1042.,v)
            dart=16.18+7.85*run+4.463*sin(6.*a+run*1.64)+e
            p,w=seabed(z,a,dart)
            return p,w
        silk.grid(63,84,lambda u,v:(*side(u,v),WHITE,cut('gore',u,v)),flip=s<0)
        for u in (0.,1.):
            gilt.cord(lambda v:side(u,v,1.),1.392,GOLD,94)
        gilt.cord(lambda u:side(u,0.,1.),1.179,ICE,73)
        # Floating muslin over two full gores. The lower corners turn out
        # behind the body, with an open front so the silver bamboo reads.
        def air(u,v):
            r=1.-v
            leading=.07+.88*sm(-.04,.628,r)+.106*sin(6.61*r+s*.72)
            a=s*mix(leading,2.34+.181*r,u)
            f=sm(0.,.913,r)
            hem=46.+45.*(cos(7.48*u-.31*s)+1.)+201.*(1.-u)**5+37.*u*u
            z=mix(hem,1032.+7.*sin(a),v)
            flutter=(19.51*sin(9.*a+r*3.36)+7.734*cos(14*a-1.37*r)+16.*sin(18.*a+r*2.96))
            p,w=seabed(z,a,26.32+r*21.57+f*flutter)
            p.x+=s*f*(133.+72.*r+31.27*sin(5.74*r+3.153*u))*sin(abs(a))
            p.y+=f*(113.-156.*cos(a)+57.48*sin(2.18*r+2.281*u+s))
            p.z+=f*(15.66*cos(3.89*a)+19.*sin(9.849*a-r*2.369))
            return p,w,WHITE,cut('train',u,v)
        veil.grid(73,64,air,flip=s<0)
        def fan(u,v):
            r=1.-v
            a=s*mix(1.358+.225*r,pi,u)
            hem=floor(a)+6.3+6.81*sin(u*15.1)+3.77*cos(a*2.554)
            p,w=seabed(mix(hem,1028.,v),a,24.+36.11*r+9.*sin(10*a+r))
            p.x+=s*sm(0.,.873,r)*sin(abs(a))*77.7
            p.y+=r*r*(157.+55.42*cos(6.76*a-r*2.1))
            return p,w,dye(0xb3f2f1,0xf6ffff,v),cut('train',u,v)
        veil.grid(54,73,fan,flip=s<0)
        # Double hip garland, with a narrow satin face and a shaded reverse.
        for row in range(2):
            def fold(t,q):
                a=s*(.271+.068*row+1.715*t+.046*q)
                z=1011.-68.*row-126.*sin(pi*t)+25.*t+q*(10.6+8.76*t)
                p,w=seabed(z,a,26.31+row*5.742)
                p.y+=15.*t*t
                p.x+=s*19.*sin(pi*t)
                return p,w
            def loop(u,v):
                p,w=fold(1.-v,2.*u-1.)
                return p,w,MINT if row==0 else WHITE,cut('fillet',u,v)
            braid.grid(7,54,loop,flip=s>0)
            if row==1:
                for j in range(8):
                    p,w=fold(.022+.112*j,-.69)
                    stone.bead(p,3.728,w,MINT if j%2 else JADE,8,1.215)
            gilt.cord(lambda t:fold(t,-1.),.613,PEARL,61)
        def cascade(u,v):
            r=1.-v
            a=s*(.354+.76*sm(0.,.832,r)+.218*sin(7.096*r+s*.44))
            a+=s*(2*u-1.)*(.11+.029*sin(8.*r))
            z=mix(48.+24.*sin(3.142*u)+133.*(s<0),1038.,v)
            p,w=seabed(z,a,24.14+23.*r)
            p.x+=s*sm(0.,1.,r)*(152.+79.*sin(r*6.44+.546*s)+12.*sin(9.63*u+r))
            p.y+=r**2*(96.+82.*sin(7.634*r+u))
            return p,w,WHITE,cut('fillet',u,v)
        braid.grid(9,78,cascade,flip=s<0)


def pendant(gilt,stone):
    # One jade bi, suspended from the lotus. The negative space between the
    # two rims remains open. The tassel follows the front skirt chain.
    def rise(z,extra=0.):
        p,w=seabed(z,0,33.)
        p.y-=16.9+extra
        p.x+=5.61*sin(.008*z-1.61)
        return p,w
    def drop(z,x=0.):
        p,w=rise(z)
        p.x+=x
        return p,w
    for s in (-1,1):
        def strand(t):
            p,w=drop(1037-151.94*t,s*(3.27+14.*sin(t*pi)))
            p.y+=13.*(1.-sm(0.,.198,t))
            return p,w
        gilt.cord(strand,1.145,GOLD,39)
        for i in range(5):
            p,w=strand(.044+.089*i)
            stone.bead(p,4.92 if i%2 else 3.94,w,JADE if i%2 else PEARL,10,1.173)
    def rim(z,r,width,c,m,offset=0.):
        p,w=rise(z,offset)
        def line(t):
            a=tau*t
            return p+(sin(a)*X+cos(a)*Z)*r,w
        m.cord(line,width,c,61,8)
    rim(962.,17.6,2.16,GOLD,gilt)
    p,w=rise(962.)
    stone.bead(p,12.79,w,JADE,16,1.117)
    rim(857.,31.61,5.744,0x88d7d1,stone)
    rim(857.,37.,1.624,PEARL,gilt)
    rim(857.,23.6,1.268,GOLD,gilt,1.5)
    rim(857.,8.5,1.707,GOLD,gilt)
    p,w=rise(857.,3.8)
    for j in range(10):
        def leaf(t):
            a=(j+.718*sin(pi*t))*tau/10
            return p+(sin(a)*X+cos(a)*Z)*(8.087+21.548*t)-Y*sin(t*tau)*1.931,w
        stone.cord(leaf,lambda t:1.24+2.28*sin(t*pi),MINT,14,6)
        if j%2==0:
            k,f=leaf(.81)
            gilt.bead(k,1.92,f,GOLD,8)
    stone.bead(p,6.51,w,0x449ba6,12)
    gilt.cord(lambda q:rise(826.-74.*q),1.598,GOLD,24)
    for h,r,c in [(818,4.6,GOLD),(799,4.3,PEARL),(785,10.,JADE),(771,4.,GOLD),(766,5.6,MINT),(758,8.3,GOLD)]:
        p,w=rise(h)
        stone.bead(p,r,w,c,12,1.137)
    for i in range(74):
        a=tau*i/74
        def thread(t):
            z=755.-t*(199.51+5.51*sin(7*a)+9.47*cos(a*3)+7.218*sin(i*1.35))
            p,w=rise(z)
            r=6.27+15.71*t**1.421+4.21*sin(t*6.+a*9.)*t
            b=a+t*(.79+.557*sin(a*6))
            p.x+=12.272*sin(4.081*t)*t+r*sin(b)
            p.y-=r*cos(b)+4.1*sin(t*3.156)
            return p,w
        c=dye(0x197d89,0x8fe3e1,.5+.33*sin(i*1.613)+.167*cos(i*3.111))
        stone.cord(thread,lambda t:(.853+.91*t)*(1.-.92*t**15),c,21,4)


def weave(collection,arm,root):
    from water import sleeves,hang
    silk=cloth(root,'RiverSilk','Moon silk','moon',.262)
    veil=cloth(root,'FrostVeil','Outer train','cloud')
    armature=cloth(root,'FineGauze','Sheer arms','cloud')
    gilt=Panel('GiltEmbroidery',material('Gilt embroidery',.341,.681,.108))
    stone=Panel('JadeRice',material('Rice jade',.239,.113))
    cross_top(silk,gilt,stone)
    sash(silk,gilt,stone)
    skirt(silk,veil,veil,gilt,stone)
    pendant(gilt,stone)
    sleeves(silk,armature,gilt,stone)
    parts=[p.build(collection,arm) for p in (silk,veil,armature,gilt,stone,brow())]
    return parts+hang(collection,arm,root)
