"""Draw original silk-thread paths at loom resolution.

Channels identify moon-silver thread, the gilt line and peacock-green
embroidery. The ground is transparent. Sheet coordinates follow atlas.py.
"""
from math import sin,cos,pi,tau
from random import Random
import numpy as np
import skia
from atlas import PAD, pattern

S=0xffff0000
G=0xff00ff00
J=0xff0000ff


def paint(color,width=0,alpha=1.):
    p=skia.Paint(AntiAlias=True,Color=color)
    p.setAlphaf(alpha)
    if width:
        p.setStyle(skia.Paint.kStroke_Style)
        p.setStrokeCap(skia.Paint.kRound_Cap)
        p.setStrokeJoin(skia.Paint.kRound_Join)
        p.setStrokeWidth(width)
    return p


class Loom:
    def __init__(self,piece,seed=59):
        self.name=piece
        self.rng=Random(seed)
        cut=pattern[piece]
        self.width=self.w=cut.width-2*PAD
        self.height=self.h=cut.height-2*PAD
        self.sheet=skia.Surface(self.w,self.h)
        self.c=self.sheet.getCanvas()
        self.c.clear(0)

    def turn(self,x,y,theta=0,k=1):
        self.c.save()
        self.c.translate(x,y)
        self.c.rotate(theta*180/pi)
        self.c.scale(k,k)

    def done(self):
        self.c.restore()

    def stroke(self,line,width=4,color=S,opacity=1):
        p=skia.Path()
        p.moveTo(*line[0])
        for point in line[1:]:
            if len(point)==2:p.lineTo(*point)
            elif len(point)==4:p.quadTo(*point)
            else:p.cubicTo(*point)
        self.c.drawPath(p,paint(color,width,opacity))

    def pip(self,x,y,r,color=S):
        self.c.drawCircle(x,y,r,paint(color))

    def leaf(self,x,y,theta,length,width,color=S,arc=0):
        self.turn(x,y,theta)
        p=skia.Path()
        p.moveTo(0,0)
        p.cubicTo(.29*length,-width,.61*length,arc-.42*width,length,arc)
        p.cubicTo(.46*length,arc+.34*width,.41*length,.81*width,0,0)
        self.c.drawPath(p,paint(color))
        self.stroke([(0,0),(.45*length,.08*arc,length,arc)],1.45,G if color!=G else S)
        # Satin-stitch highlights follow the curved centre vein.
        for i in range(1,10):
            a=i*.075+.049
            self.stroke([(a*length,a*arc),((a+.092)*length,a*arc-.33*width*sin(pi*a))],
                        1.24,S,.72)
        self.done()

    def blossom(self,x,y,r,theta=0,bamboo=False):
        self.turn(x,y,theta)
        n=5 if not bamboo else 7
        for i in range(n):
            a=i*tau/n
            if bamboo:
                self.leaf(0,0,a,r*(1+.285*sin(i*4)),r*.219,J if i%3 else S,r*.2*cos(3*i))
            else:
                self.turn(0,0,a,r/50)
                p=skia.Path()
                p.moveTo(0,0);p.cubicTo(-27,-18,-24,-55,-3,-46)
                p.cubicTo(17,-57,32,-28,0,0)
                self.c.drawPath(p,paint(S))
                self.c.drawPath(p,paint(G,1.571))
                for j in range(4):
                    self.stroke([(0,-2),(-6+3*j,-26)],1.2,J,.57)
                self.done()
        self.pip(0,0,r*.173,G)
        self.pip(0,0,r*.081,J)
        self.done()

    def sprig(self,x,y,angle,length,width=7,bamboo=False):
        # A tapered stem and offshoots, each rooted on the same curve.
        rng=self.rng
        self.turn(x,y,angle)
        wav=rng.uniform(-.111,.111)
        def point(t):
            return length*t,length*(wav*sin(pi*t)+.027*sin(5.711*t))
        for k in range(8):
            i=k/8
            a,b,c=point(i),point(i+.0625),point(i+.125)
            self.stroke([a,(*b,*c)],width*(1.21-.84*i),G)
            self.stroke([(a[0],a[1]+width*.431),(b[0],b[1]+width*.377,c[0],c[1]+width*.337)],
                        width*(.613-.428*i),S)
            side=1 if k%2 else -1
            if k==0:continue
            t=i+rng.random()*.081
            u,v=point(t)
            self.turn(u,v,side*rng.uniform(.218,.877))
            d=(.131+.168*(1-t))*length*rng.uniform(.556,1.2)
            turn=side*rng.uniform(-.26,.41)*d
            self.stroke([(0,0),(d*.507,0,d,turn)],width*(.42-.18*t),S if k%3 else G)
            for j in range(2+rng.randrange(3)):
                a=.52+.176*j
                b=(-1)**j
                X=d*a;Y=turn*a*a
                self.leaf(X,Y,turn*1.61/d+b*rng.uniform(.355,1.49),d*rng.uniform(.322,.84),
                          width*rng.uniform(1.3,3.81),J if bamboo and j%2==0 else S,b*d*.107)
            if k%2 or bamboo:
                self.blossom(d,turn,min(.208*d,6.493*width),t,t>.37 and bamboo)
            else:
                for j in range(4):
                    self.pip(d+j*width,turn+j*width*1.5,(.83+.11*j)*width,G if j==1 else S)
            self.done()
        self.leaf(*point(.981),.171,.169*length,2.395*width,S)
        self.done()

    def edge(self,x,y,angle,length,wide=1.,vines=True):
        self.turn(x,y,angle,wide)
        length/=wide
        for v,w,c in [(4,9,G),(13,5,S),(19,2,G),(43,3,S)]:
            self.stroke([(0,v),(length,v)],w,c)
        n=round(length/57)
        for j in range(n):
            a=length*j/n
            self.pip(a,32,4.53,G if j%3 else S)
            if j%5==1:self.blossom(a,36,12.3,j*1.843)
        if vines:
            n=max(1,round(length/342))
            for j in range(n):
                d=length/n
                a=j*d
                self.stroke([(a,46),(a+.28*d,46,a+.27*d,111,a+.6*d,106),
                             (a+.86*d,102,a+.93*d,46,a+d,46)],3.3,S)
                self.leaf(a+d*.52,104,-2.803,d*.32,18,G)
                self.leaf(a+d*.63,107,-.557,d*.223,14,S)
                self.blossom(a+.711*d,92,23.2,j)
        self.done()

    def reed(self,x,y,a,density):
        self.turn(x,y,a)
        for i in range(5):
            b=i*.449-.976
            self.leaf(0,0,b,density*self.rng.uniform(.5,1.03),
                      density*.137,J if i%2 else S,sin(b)*density*.238)
        self.done()

    def front(self):
        w,h=self.w,self.h
        self.edge(0,h,-pi/2,h,1.11,False)
        self.edge(w,0,pi/2,h,1.11,False)
        self.edge(w,h,pi,w,.99)
        # Lower right to upper left. The visible long branch crosses the
        # drape on a bias, split into stalks with fine gold bamboo nodes.
        self.sprig(w*.28,h*.992,-.964,h*.476,14.62,True)
        self.sprig(w*.31,h*.988,-1.343,h*.392,10.38)
        self.sprig(w*.74,h*.568,-1.704,h*.359,9.162,True)
        self.sprig(w*.711,h*.631,-2.44,h*.22,8.397)
        self.sprig(w*.079,h*.915,-.758,h*.218,7.294)
        for x,y,a in [(.467,.659,-1.578),(.367,.737,-2.113),(.68,.574,.192),(.711,.393,-1.24)]:
            self.reed(w*x,h*y,a,201)

    def spray(self):
        w,h=self.w,self.h
        for x,y,a,d,k in [(.458,.572,-.72,.413,9.41),(.465,.523,-2.191,.36,6.989),
                          (.493,.156,.375,.142,6.),(.439,.296,2.238,.186,4.6),
                          (.07,.718,-.549,.286,8.114),(.948,.486,-2.611,.272,9.2)]:
            self.sprig(w*x,h*y,a,h*d,k,k>8.2)
        for j in range(4):
            self.stroke([(w*.437,h*(.719+j*.014)),(w*.534,h*(.565+j*.014),w*.574,h*(.328+j*.014),w*.647,h*(.253+j*.016))],
                        [5.,2.3,7.1,2.2][j],G if j%2 else S)
        self.reed(.553*w,.471*h,-1.018,131)
        self.reed(.493*w,.579*h,2.443,96)
    def translucent(self):
        w,h=self.w,self.h
        side=1.06 if self.name=='train' else .841
        self.edge(0,h,-pi/2,h,side,self.name!='gauze')
        self.edge(w,0,pi/2,h,side,self.name!='gauze')
        if self.name=='gauze':return
        self.edge(w,h,pi,w,1.1,False)
        self.edge(0,0,0,w,.754,False)
        for i in range(round(h/1127)):
            y=h*(1-i/round(h/1127))
            x,angle=(w-103,-1.96) if i%2 else (109,-1.038)
            self.sprig(x,y-127,angle,971,7.76,self.name=='train')
            self.sprig(w-x,y-489,-2.17 if i%2==0 else -.894,616,5.61)
        for j in range(1,5):
            self.sprig(j*w/5,h-54,-.895-self.rng.random()*1.283,self.rng.uniform(286,566),6.954)
        for i in range(64):
            x=self.rng.uniform(.139,.861)*w;y=self.rng.uniform(.1,.937)*h
            if i%7==1:self.blossom(x,y,self.rng.uniform(13,41),i)
            else:self.pip(x,y,self.rng.uniform(2.689,6.113),S)

    def border(self):
        w,h=self.w,self.h
        narrow=self.name in ('ribbon','fillet')
        if narrow:
            self.edge(0,h,-pi/2,h,.591,False)
            self.edge(w,0,pi/2,h,.691,False)
            self.sprig(w*.181,h-81,-1.377,1383,7.492)
            self.edge(w,h,pi,w,.888)
            return
        if self.name in ('pleat','gore'):
            self.edge(w,h,pi,w,1.067,True)
            for x in (.176,.502,.779):
                self.sprig(w*x,h-41,-1.512,w*.526,7,self.name=='gore')
            if self.name=='gore':
                self.edge(0,h,-pi/2,h,1.141)
                self.sprig(106,.682*h,-1.312,h*.265,7.914)
            return
        wgt=1 if self.name=='waist' else .689
        self.edge(0,0,0,w,wgt,True)
        self.edge(w,h,pi,w,wgt,False)
        if self.name in ('collar','cuff','waist'):
            for side in (-1,1):
                self.sprig(w*.5,h*.812,-pi*.5+1.256*side,min(w*.488,h*1.5),wgt*9,True)
            if self.name=='waist':
                self.turn(w*.5,h*.5)
                for i in range(12):
                    self.leaf(0,0,tau*i/12,473,117,S if i%2 else G)
                self.done()

    def draw(self):
        if self.name=='bamboo':self.front()
        elif self.name=='yoke':self.spray()
        elif self.name in ('sleeve','tip','train','gauze'):self.translucent()
        else:self.border()
        return self.sheet.makeImageSnapshot().toarray(
            colorType=skia.ColorType.kRGBA_8888_ColorType,
            alphaType=skia.AlphaType.kPremul_AlphaType)
