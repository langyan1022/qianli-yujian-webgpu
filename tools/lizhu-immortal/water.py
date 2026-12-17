"""Sheer cuffs, arm drops and time-sampled gravity drape.

The lyre-shaped hanging panels use the same arm pivots as the skin, but
gravity points towards the floor for every pose. Bake their displacements
as rest-relative shape keys on the fabric only. No runtime physics engine.
"""
from math import sin,cos,tau,pi,sqrt
from functools import lru_cache
import numpy as np
from mathutils import Vector,Matrix
from gesture import rig_info,perform,beat,DRIFT,LENGTH,CYCLE
from loom import mix,sm,sat,interp,weights,blend,dye,Panel
from couture import cloth
from atlas import cut

GOLD=0xe4c58e
SILVER=0xd7e5f7
JADE=0x2d9b9f
FROST=0xd2faf5
WHITE=0xffffff
X,Y,Z=(Vector(v) for v in ((1,0,0),(0,1,0),(0,0,1)))
ROOT={'Root_M':1.}
S=Vector((117.93,12.55,1302.5))
A=Vector((294.04,48.54,1123.02))
H=Vector((450.74,19.28,963.74))
UPPER=(S-A).length
REACH=UPPER+(H-A).length
# Fitted to sections of the unmasked, subdivided arm. Free allowance is
# added later, independently of the rolled cuffs. Front/back offset,
# lateral offset and the two half-widths in the forearm frame.
sections=[
 (76,4.4,-6.5,41,37),(127,6.,-10.,37.5,35.),(203,8.5,-11.5,35.,34.),
 (254,8.5,-9.5,35.,37.),(277,5.,-9.,35.,36.75),(322,4.,-7.,36.,36.),
 (344,2.,-6.5,34.,33.5),(367,1.,-5.5,32.,30.4),(390,0.,-4.,29.,27.5),
 (412,-.5,-2.5,25.8,23.5),(434,-1.5,-1.,23.,20.8),
 (457,-1.,.5,21.4,20.6),(480,0.,2.,25.,21.3)]


@lru_cache(maxsize=4096)
def section(s,t):
    path=(S.lerp(A,t/UPPER) if t<=UPPER else A.lerp(H,(t-UPPER)/(REACH-UPPER)))
    path.x*=s
    axis=(A-S).normalized().lerp((H-A).normalized(),sm(221.,284.,t))
    axis.x*=s
    axis.normalize()
    f=(-Y+axis*axis.y).normalized()
    lateral=-s*axis.cross(f).normalized()
    u,v,r,h=interp(sections,t)
    end='_L' if s>0 else '_R'
    rows=[(28,'Shoulder'),(94,'ShoulderPart1'),(218,'ShoulderPart2'),(254,'ElbowPartial'),
          (282,'Elbow'),(334,'ElbowPart1'),(413,'ElbowPart2'),(463,'WristPartial'),(489,'Wrist')]
    w=weights([(k,n+end) for k,n in rows],t)
    return path+u*f+v*lateral,f,lateral,r,h,w


def seam(s,t,a,e=0.):
    o,f,l,r,h,w=section(s,t)
    # Room for the inside fold when the palm turns towards the flower.
    e+=6.107*sm(401.,449.,t)*(1.-sm(461.,479.,t))*sm(.37,.951,cos(a-4.483))
    return o+f*(r+e)*cos(a)+l*(h+e)*sin(a),w


def sleeves(silk,inner,gilt,stone):
    for s in (-1,1):
        def lace(u,v):
            t=mix(444.,109.,v)
            a=tau*u
            slack=5.613+sin(pi*v)*6.444
            waves=2.273*sin(4*a+6.96*v)+2.053*cos(8.*a-11.43*v)+1.556*cos(3.*a+43.*v)
            p,w=seam(s,t,a,slack+waves*(.46+.537*sin(v*pi)))
            return p,w,WHITE,cut('gauze',u,v)
        inner.grid(44,52,lace,flip=s<0)
        def sleeve_end(u,v,e=0.):
            a=tau*u
            top=408.8+6.441*sin(2*a)
            tail=473.+5.52*cos(a-.663)
            t=mix(tail,top,v)
            return seam(s,t,a,3.173+2.481*v+1.245*sin(pi*v)+e)
        silk.grid(48,14,lambda u,v:(*sleeve_end(u,v),WHITE,cut('cuff',u,v)),flip=s<0)
        for v in (0.,.84,1.):
            gilt.cord(lambda u:sleeve_end(u,v,.829),.914 if v!=.84 else .592,GOLD if v==.84 else SILVER,52)
        for j in range(7):
            p,w=sleeve_end((j+.712)/7,.89,1.11)
            stone.bead(p,1.911,w,FROST,8)
        def arc(u,v,e=0.):
            a=tau*u
            t=107.647+4.843*sin(2*a+.378)+(.5-v)*(17.771+4.288*sin(a*5.))
            return seam(s,t,a,3.488+e)
        silk.grid(56,7,lambda u,v:(*arc(u,v),0x69c1c6,cut('bias',u,v)),flip=s<0)
        for v in (0.,1.):
            gilt.cord(lambda u:arc(u,v,1.021),1.089,GOLD,64)
        # Stone and five narrow, chased leaves on the outside of the arm.
        def pin(x,y,e):
            return seam(s,108-y,.633+x/42.,5.17+e)
        for j,(a,r) in enumerate([(-1.27,29.),(-.621,26.),(-.146,37.),(.51,32.),(1.16,28.)]):
            def leaf(u,v):
                q=2*u-1.
                n=4.26*(.07+sin(pi*v)**.777)*q
                d=r*(.081+.916*v)
                p,w=pin(d*sin(a)+n*cos(a),d*cos(a)-n*sin(a),6.44*sin(pi*v)+4.36*v-2.973*q*q)
                return p,w,dye(0x5da6b3,WHITE,v),(u,v)
            stone.grid(6,11,leaf,flip=s<0)
            gilt.cord(lambda v:leaf(.5,v)[:2],.643,SILVER,13)
        p,w=pin(0,0,3.331)
        gilt.bead(p,9.016,w,GOLD,13)
        p,w=pin(0,0,6.934)
        stone.bead(p,7.37,w,JADE,15)
        for j in (-1,1):
            def loop(v):
                return seam(s,113.+23.142*sin(pi*v),.633+j*pi*v,5.83+8.268*sin(pi*v))
            gilt.cord(loop,.793,GOLD,31)
            for i in range(6):
                p,w=loop((i+.65)/6.)
                stone.bead(p,2.58,w,FROST if i%2 else JADE,9)


def pose_delta(arm):
    # Pose-space evaluation using the same world rest pivots as gesture.py.
    # Translation of descendants follows the full hierarchy. Bone axes in
    # the original file are not assumed to agree with the modelling axes.
    P,_=rig_info(arm)
    names=[(b.name,b.parent.name if b.parent else None) for b in arm.data.bones]
    eye=Matrix.Identity(4)
    def bake(t,active):
        q=perform(P,t,active) if active is not None else {}
        delta={None:eye}
        for name,parent in names:
            m=delta[parent]
            if name in q:
                v=P[name]*1000.
                m=m@Matrix.Translation(v)@q[name].to_matrix().to_4x4()@Matrix.Translation(-v)
            delta[name]=m
        def deform(p,w):
            return sum(((delta[k]@p)*a for k,a in w.items()),Vector())
        return deform
    return bake


def draft(s,t,active,deform):
    u=t*tau/(LENGTH if active else CYCLE)*(2 if active else 1)
    _,lift,focus,near,_=beat(t,active)
    lift*=float(s<0)
    near*=float(s>0)
    wind=sin(u+s*.71)

    @lru_cache(maxsize=512)
    def tether(a,second):
        # Project the desired direction onto the actual sleeve ring, even
        # while the forearm rolls. The top edge cannot detach on a wrist
        # turn. The velum is caught into the back seam of the cuff.
        d=111.644+326.622*a
        rest,f,l,r,h,w=section(s,d)
        centre=deform(rest,w)
        x=deform(rest+10.*f,w)-centre
        y=deform(rest+10.*l,w)-centre
        down=Vector((s*(.876-.428*lift+.623*near),.624+.587*second,-.82-.773*lift))
        b,c=x.dot(down),y.dot(down)
        length=max(.001,sqrt(b*b+c*c))
        free=mix(4.,10.,sin(a*pi))
        return centre+(x*((r+free)*b/length)+y*((h+free)*c/length))*.1

    def drop(a,r,second):
        start=tether(a,second)
        # Generatrices splay towards the hand. They drop almost vertically
        # with the raised arm, and fan into a trailing bell when lowered.
        f=sm(0.,1.,r)
        phase=tau*(3.397*a+.068*sin(2.*pi*a+3.31*r))+.819*r+sin(u-.637*r)*.381
        crease=sin(phase)+.314*sin(phase*2+.61)
        broad=sin(4.893*a+4.84*r+.73*s+wind*.62)
        outward=(98.+151.*(1.-a)+31.*wind)*(.843+.163*near)
        x=(19.+13.*r)*crease+outward+20.*broad+lift*(30.+21.*a)+second*(22.-40.*a)
        x+=24.1*sin(u*2.-r*1.19+s)*r
        y=87.+162.*(1.-a)-121.*a+9.3*crease+32.*broad+second*57.
        y+=r*(48.*sin(u-r+s*.65)+lift*26.)
        length=345.+26.*wind+84.*a+53.*sin(a*pi)+82.*lift+25.*cos(2.18*pi*a)
        length+=12.3*crease+12.71*sin(a*tau*2+r*1.686+s)
        if second:length*=.536+.224*a
        p=start+Vector((s*x*r,y*r,-length*r))
        p.z+=41.48*f*wind+23.274*sin(u*2.-r+.784*s)*r*r
        p.x+=s*(13.*r+22.*sin(r*pi))*(1.+near)
        # Keep the inner corners in front of, or to the side of, the skirt.
        target=mix(168.,304.,sm(1005.,390.,p.z))
        back=mix(153.,266.,sm(1096.,437.,p.z))
        reach=target*sqrt(max(0.,1.-((p.y+10.)/back)**2))
        p.x+=s*max(0.,reach-s*p.x)*sm(0.,.29,r)
        return p

    def trail(q,r,strip):
        start=tether(.0,1)
        drift=sin(5.847*r-u+.93*s+strip*.859)
        twist=7.87*r+1.732*sin(4.61*r+s)+strip*1.214+.776*sin(u-r*.76)
        width=(22.8+7.64*strip)*(.69+.558*sin(pi*r))*(1.-.545*r**12)
        x=(524.-117.*strip+118.*drift+34.*wind)*r
        y=(445.+129.*strip+97.*cos(5.11*r+s+u))*r
        z=-(432.+242.*strip)*r+76.*drift*r+55.*r*sin(2.*u-r*2.+s)
        return start+Vector((s*(x+q*width*cos(twist)),y+q*width*sin(twist)*.376,
                             z+q*width*sin(twist)+14.*q*q*r))
    return drop,trail


def hang(collection,arm,root):
    cloth_panel=cloth(root,'CloudSleeve','Water sleeves','cloud',.33)
    flying=cloth(root,'Rivulet','Ribbon dance','cloud',.24)
    bake=pose_delta(arm)
    # Re-evaluate only positions for the animation samples. Indices and
    # stitches stay identical, including the two edges of the lining.
    records=[[],[]]
    solve={}
    def build_key(t,active):
        move=bake(t,active)
        for s in (-1,1):solve[s]=draft(s,t,active,move)
    build_key(0.,None)
    def sheet(panel,slot,s,kind,uv,nu,nv):
        def surface(u,v):
            params=(u,1.-v,kind) if slot==0 else (2.*u-1.,1.-v,kind)
            records[slot].append((s,params))
            p=solve[s][slot](*params)
            return p,ROOT,WHITE,cut(uv,u,v)
        panel.grid(nu,nv,surface,flip=s<0)
    for s in (-1,1):
        sheet(cloth_panel,0,s,0,'sleeve',41,29)
        sheet(cloth_panel,0,s,1,'tip',29,17)
        for j in (0,1):sheet(flying,1,s,j,'ribbon',5,46)
    objects=[p.build(collection,arm) for p in (cloth_panel,flying)]
    for obj in objects:obj.shape_key_add(name='Basis',from_mix=False)
    for name,t,active in DRIFT:
        build_key(t,active)
        for i,obj in enumerate(objects):
            p=np.asarray([solve[s][i](*params)[:] for s,params in records[i]],np.float32)
            key=obj.shape_key_add(name=name,from_mix=False)
            key.data.foreach_set('co',(p*.001).ravel())
            key.value=0.
    return objects
