"""A silver and green brow charm, fitted to the G forehead arc in mm."""
from math import sin,cos,pi,tau
from mathutils import Vector
from loom import Panel,material,mix,sm,dye,interp

def brow():
    m=Panel('BrowSign',material('Sword bindi',.246,.504))
    w={'Head_M':1.}
    silver=0xe8f5ff
    line=0xa5cfe3
    gold=0xe1bf89
    water=0x26bbc0

    def point(x,z,h=.48):
        # Follow the centreline of the subdivided forehead. The metal sits
        # below the loose hairline and moves with the skull, clear of brows.
        y,=interp([(1510,-96.),(1519,-96.62),(1525,-96.47),(1531,-96.2),
                   (1538,-95.),(1542,-94.1),(1546,-92.8),(1550,-91.3)],z)
        return Vector((x,y-h-.242+.0049*x*x,z))

    def blade(u,t):
        x=u*2-1
        v,=interp([(0.,1.271),(.173,1.75),(.756,1.262),(.855,1.074),(1.,.063)],t)
        p=point(x*v,mix(1521.86,1541.471,t),.51+.828*(1.-abs(x)))
        c=dye(line,silver,.165+.834*sm(-.3,.26,x))
        if abs(x)>.997:c=dye(0x7dabad,gold,.413)
        return p,w,c,(u,t)
    m.grid(8,17,blade)
    m.cord(lambda v:(point(0,1523.761+16.936*v,1.308),w),
           lambda v:.181-.124*v,0x65c4ce,17,5)
    for side in (-1,1):
        def curl(v):
            x=side*(1.296+6.517*v)
            z=1521.644+3.624*v*v+.55*sin(tau*v)
            return point(x,z,.82),w
        m.cord(curl,lambda v:.714-.569*v,gold,18,7)
        def reed(v):
            p,_=curl(v)
            p.z+=.31+1.469*sin(pi*v)
            return p,w
        m.cord(reed,lambda v:.172+.387*sin(pi*v),silver,19,6)
        m.bead(point(side*8.631,1526.888,.626),.598,w,0xb6e9e0,10,1.246)
    m.cord(lambda v:(point(0,1515.877+5.547*v,.95),w),.78,line,8,8)
    for i in range(3):
        m.cord(lambda u:(point(.807*cos(u*tau),1517.43+.97*i,1.033+.78*sin(u*tau)),w),.167,gold,11,5)
    m.bead(point(0,1515.74,1.1),1.084,w,gold,14,1.22)
    m.bead(point(0,1515.66,1.77),.668,w,water,12,1.14)
    m.bead(point(0,1521.785,.965),2.154,w,gold,16,1.256)
    m.bead(point(0,1521.745,2.072),1.643,w,water,18,1.17)
    return m
