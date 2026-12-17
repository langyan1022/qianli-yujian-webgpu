"""Short sleeves for throwing and handling strings. Positions are in metres."""
from math import sin, cos, tau
import numpy as np

# Shoulder/jaw, sash, hair, sun, base fabric, stature, female, stitch count
CUTS = {
    'ball-player': (1.076, 1.056, (.148,.223,.237), 'tie', .581, (.704,.198,.116), 1.756, False, 12),
    'ball-partner': (.992, .923, (.547,.132,.084), 'braid', .239, (.094,.473,.459), 1.676, True, 10),
    'string-master': (1.001, 1.10, (.136,.16,.207), 'wrap', .532, (.34,.383,.449), 1.715, False, 8),
    'string-apprentice': (.949, 1.016, (.177,.277,.266), 'knot', .153, (.764,.414,.164), 1.644, True, 14),
}


def stitch(cfg, rgba, relief, rough, metal):
    n = relief.shape[0]//2
    y, x = np.mgrid[:n,:n]
    h = n//2
    # A staggered repeat of four-petalled lozenges edged with silk cord.
    repeat = CUTS[cfg['performer']][-1]
    u = (x+.5)/n*repeat
    v = (y+.5)/n*(repeat//2+1)
    a = u + .5*(np.floor(v)%2)
    b = (v%1-.5)*2
    c = (a%1-.5)*2
    petals = np.hypot(b,c)-.087*np.cos(4*np.arctan2(c,b))
    border = np.minimum(y,n-1-y)
    selvedge = (border<23)&((np.cos(.329*x)*5+border-13)**2<4)
    stroke = (np.abs(petals-.372)<.059)|(petals<.086)|selvedge
    color = rgba[:n,n:,:3]
    color[:] = np.where(((np.abs(c)+np.abs(b))>1.71)[...,None],color*.88,color)
    gold = np.array([.883,.692,.392],dtype='f')
    color[stroke] = color[stroke]*.69+gold*.31
    relief[:n,n:][stroke] += .078
    rough[:n,n:][stroke] = .542
    metal[:n,n:][stroke] = .109
    rgba[n:n+h,n+h:,:3] = gold*(1+.046*np.sin(.86*x[:h,:h,None]))
    rough[n:n+h,n+h:] = .374
    metal[n:n+h,n+h:] = .347


def trim(g, cfg, crown):
    fixed = {'head': 1}
    def blossom(x, y, z, rad, kind):
        def gem(frame, a, _):
            lat, k = frame
            return (x+k*rad*sin(a),y-k*rad*cos(a),z+rad*lat),fixed,.91+.07*lat
        g.tube([(-1,.12),(-.68,.77),(0,1),(.67,.77),(1,.121)],10,kind,gem)
    if not cfg['female']:
        dark = cfg['dress']=='wrap'
        def band(row,a,j):
            h,w,d=row
            # Conform to the headcloth above the temples. Raise the front
            # of the band at the knot without taking it over the hairline.
            v = (w*sin(a),-.004-d*cos(a),crown+h-.02*(1-cos(a))+.003*sin(3*a))
            return v,fixed,.838+.096*sin(2.6*j+3*a)
        g.tube([(-.047,.098,.119),(-.044,.101,.122),(-.04,.101,.124),
                (-.034,.102,.125),(-.022,.103,.124),(-.021,.101,.121)],
               48,'accent' if dark else 'robe',band,caps=False,edging={1:'gold',4:'gold'})
        blossom(.013,-.126,crown-.03,.016,'gold')
        return

    # Two laced loops and a pair of silk flowers pinned to the chignon.
    high = .031 if cfg['dress']=='knot' else .049
    for side in (-1,1):
        loop = [(.061*side+side*.031*cos(t),.028-.014*sin(t),
                 crown+high+.018*sin(t)+.014*cos(t)) for t in np.linspace(0,tau,28)]
        g.cord(loop,[.005]*len(loop),'accent',lambda p: fixed,.94,n=7)
        x,z=side*.045,crown+high
        for i in range(6):
            a=i*tau/6
            blossom(x+.013*cos(a),-.017,z+.013*sin(a),.0098,'inner' if i%2 else 'robe')
        blossom(x,-.024,z,.0093,'gold')
    rail=[(-.089,.003,crown+.024),(-.04,.008,crown+.019),
          (.031,.012,crown+.014),(.113,.019,crown+.004)]
    g.cord(rail,[.0025,.004,.004,.0055],'gold',lambda p: fixed,.86,n=8)
    blossom(.112,.019,crown+.004,.009,'gold')
