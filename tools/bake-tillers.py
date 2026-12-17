"""Bake close clumps of cereals, flowering brassicas and kitchen greens.
Use tools/pack-orchard.mjs with the tillers atlas name.
"""
from math import pi, tau, cos, sin
from pathlib import Path
from runpy import run_path
import sys

from mathutils import Vector

bank = run_path(str(Path(__file__).with_name('bake-riverbank.py')))
linear, step = bank['linear'], bank['step']


class Tiller(bank['Riverbank']):
    def oval(self, joint, a, l, width, base, tip, arch=.13):
        r = self.random
        f = step(a,l,r(-.13,.17)*l)
        u = step(a+pi*.5,1,r(-.26,.31)).normalized()
        w = f.cross(u).normalized()
        start = len(self.p)
        for j in range(6):
            t = .2*j
            p = joint+f*t+w*(t*t*arch*l)
            d = (.031+sin(pi*t)**.72)*width
            color = base.lerp(tip,t)
            for i in range(6):
                k = tau*i/5
                self.vertex(p+(u*cos(k)+w*sin(k))*d,color*(.95+.13*sin(k)))
        self.grid(start,6,6)

    def wheat(self, base, h, curl, pale):
        r = self.random
        straw = (0xb49752,0xd2bc66) if pale else (0x72904a,0xc6ad54)
        glumes = linear(0xb38440 if pale else 0x9b9444)
        ends = linear(0xf2d281 if pale else 0xe8cc79)
        stem = base
        for i in range(7):
            t = (i+1)/7
            point = base+step(curl*t,h*t,.046*sin(t*3))
            self.span(stem,point,(.0047-.002*t,.0044-.002*t),*straw)
            if i in (0,2,4):
                sign = -1 if r(0,1)<.5 else 1
                self.blade(point,sign*r(.38,1.37),r(.147,.277),r(.007,.015),
                           linear(straw[0]),linear(straw[1]),curl=sign*r(.32,.79),tilt=r(-.76,.65))
            stem = point
        aim = 2*curl+r(-.35,.35)
        apex = stem+step(aim,.155,.018)
        self.span(stem,apex,(.0034,.0024),*straw)
        for i in range(17):
            t = i/17
            a = aim+(-1 if i%2 else 1)*(.43-.31*t)+r(-.14,.14)
            point = stem.lerp(apex,t)
            width = .0095-.0032*t
            self.oval(point,a,.024,width,glumes,ends)
            awn = point+step(a,.017)
            self.span(awn,awn+step(a,.06+r(0,.026)),(.0014,.00037),0xd5bc73,0xfbe9a5,3)

    def mustard(self, base, h, a):
        r = self.random
        green = linear(0x3e6628)
        lit = linear(0x91b748)
        stem = base
        for j in range(8):
            t = (j+1)/8
            p = base+step(a*t,t*h,.075*sin(pi*t))
            self.span(stem,p,(.009-.005*t,.008-.005*t),0x60802b,0x9da84c)
            side = 1 if j%2 else -1
            if j<=4:
                self.blade(p,side*r(.84,1.75),r(.149,.273),r(.027,.062),green,lit,
                           curl=side*r(.16,.49),tilt=r(-.78,.86),broad=True)
            if j>=3:
                q = p+step(side*(1.05-.73*t),r(.078,.127),r(-.04,.06))
                self.span(p,q,(.0036,.0026),0x5e7842,0xb2bd4a)
                for k in range(7):
                    joint = q+step(r(-1.55,1.69),r(.012,.071),r(-.019,.046))
                    self.span(q,joint,(.0015,.0011),0x889c42,0x98b554)
                    if k<2:
                        self.oval(joint,a,.022,.0058,lit,linear(0xe7cc34))
                    else:
                        light = linear(0xffde4c if j<6 else 0xffea67)
                        for i in range(4):
                            self.oval(joint,i*pi*.5+k*.848,r(.012,.022),r(.006,.011),linear(0xf2a819),light)
            stem = p

    def greens(self):
        r = self.random
        for i in range(22):
            root = Vector((r(-.05,.05),0,r(-.12,.12)))
            a = r(-1.36,1.34)
            reach = r(.49,.87)
            side = step(a+pi*.5,1,r(-.35,.42)).normalized()
            bend = Vector((0,0,r(-.95,.95)))
            width = r(.076,.183)
            lit = linear(0x9bb459 if i%2 else 0x7fac57)
            deep = linear(0x366337 if i%2 else 0x315330)
            stem = root
            for k in range(13):
                t = k/12
                f = t*t*1.21
                p = root+step(a,reach*t)+bend*(.26*f)
                p.y -= (.25+abs(a)*.13)*f*t
                if k>0:
                    self.span(stem,p,(.017-.012*t,.016-.012*t),0xc9d087,0x879b5a)
                stem = p
            start = len(self.p)
            for k in range(13):
                t = k/12
                f = t*t*1.21
                p = root+step(a,reach*t)+bend*(.26*f)
                p.y -= (.25+abs(a)*.13)*f*t
                scale = .07+sin(pi*t)**.46
                for v in (-1,-.63,-.26,-.052,0,.052,.26,.63,1):
                    rib = .11*abs(v)**2*sin(t*14+v)
                    q = p + side*(width*scale*v*(.85+.13*sin(t*23+v))) + Vector((rib*.35,.034*v*v,rib))
                    c = deep.lerp(lit,t*.91+r(-.09,.09))
                    self.vertex(q,c if v else c.lerp(linear(0xcad289),.66))
            self.grid(start,13,9)

    def build(self):
        r = self.random
        kind = self.index%4
        if kind<2:
            for i in range(21 if self.index<4 else 17):
                self.wheat(Vector((r(-.366,.366),0,r(-.23,.23))),r(.444,.836),r(-.19,.19),kind==0)
        elif kind==2:
            for i in range(7):
                self.mustard(Vector((r(-.298,.298),0,r(-.154,.154))),r(.47,.83),r(-.29,.28))
        else:
            self.greens()
            for p in self.p:
                p.y=max(0.,p.y+.33*(1.-abs(p.x))*(1.-min(1.,abs(p.y-.41)/.41)))
        return self.to_mesh()


if __name__=='__main__':
    bank['orchard']['main'](Path(sys.argv[sys.argv.index('--')+1]),Tiller)
