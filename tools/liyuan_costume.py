"""Dance tunics, skirts and hair ornaments for the two courtyards.

The sleeve extensions are free cloth below the fitted forearm, simulated
from the wrist frames in the game. The performers all use the same arm
and finger measurements as the citizens who play the instruments.
"""
from math import cos, sin, pi, tau
import numpy as np

# shoulder fit, jaw, sash, hair arrangement, complexion, silk, height
CUTS = {
    'red-lotus': (.951, .918, (.218,.10,.11), 'high', .015, (.746,.294,.282), 1.647),
    'spring-pine': (.978, .968, (.188,.254,.222), 'loops', .13, (.237,.572,.513), 1.662),
    'moon-silk': (.949, .933, (.51,.221,.199), 'loops', .052, (.874,.777,.611), 1.621),
    'blue-iris': (.99, .997, (.186,.179,.281), 'high', .193, (.384,.433,.641), 1.674),
}


def weave(cfg, rgba, height, rough, metal):
    n = height.shape[0]//2
    m = n//2
    v,u = np.mgrid[0:n,0:n]/n
    # Staggered rosettes on the bias with two narrow selvages. The
    # repeat lies inside the half-texel padding on the animation atlas.
    a,b = (u-.02)/.96, (v-.02)/.96
    x = (a*12 + np.floor(b*7)*.5)%1 - .5
    y = (b*7)%1 - .5
    r = np.hypot(x,y)
    phase = np.arctan2(y,x)
    petals = .216 + .106*np.cos(6*phase)
    gold = np.array([.84,.639,.332])
    silk = np.array(cfg['robe_rgb'])
    stitch = (np.sin(u*941)*np.cos(v*621)+np.sin(v*781)*.35)*.024
    haze = .02*np.sin(57*u+45*v)*np.cos(29*v+u)
    satin = 1 + stitch + haze - .034*np.cos(tau*a*18-.65*np.sin(b*tau))
    flowers = .365*np.exp(-((r-petals)/.035)**2)+.38*np.exp(-(r/.078)**2)
    line = np.minimum(np.abs(b-.044),np.abs(b-.954))
    trim = .89*np.exp(-((line-.018)/.005)**2)
    gilt = np.maximum(flowers,trim)
    area = np.s_[:n,n:]
    rgba[area][:,:,:3] = np.clip((silk+(gold-silk)*gilt[...,None])*satin[...,None],0,1)
    height[area] = .5 + .126*gilt + stitch
    rough[area] = .617-.224*gilt + stitch
    metal[area] = .394*trim
    # Separate silk skirt, ivory edging and gold filigree. Avoid any
    # change to the underlying skin, lashes, eyes or the palm patch.
    hem = np.s_[n:n+m,n:n+m]
    silk = .617*silk+.383*np.array(cfg['accent_rgb'])
    v,u = np.mgrid[0:m,0:m]/m
    line = np.sin(tau*(v*5+.083*np.sin(u*72)))
    trace = np.cos(tau*(u*18+v*.181))
    border = np.exp(-((v-.112)/.053)**2)
    embroidery = (.62+.304*trace)*border+.075*(line*trace+1)
    rgba[hem][:,:,:3] = np.clip((silk+(gold-silk)*embroidery[...,None])*
                                 (1+stitch[:m,:m,None]),0,1)
    rough[hem] = .571 - .15*embroidery
    height[hem] = .5 + .087*embroidery + stitch[:m,:m]
    filigree = np.s_[n:n+m,n+m:]
    rgba[filigree][:,:,:3] = gold*(1 + stitch[:m,:m,None])
    rough[filigree] = .319
    metal[filigree] = .71
    rgba[n+m:,n:n+m,:3] = np.array([.884,.813,.701])*(1 + stitch[:m,:m,None])
    rgba[n+m:,n+m:,:3] = np.array(cfg['accent_rgb'])*(1 + stitch[:m,:m,None])


def side_lock(lock):
    # A fully shrink-wrapped tube can fold onto itself below the ear.
    # Use the scalp fit as the path, restoring a thin oval cross-section.
    from mathutils import Vector
    vs = lock.data.vertices
    paths = [sum((vs[i+j].co for j in range(10)),Vector())*.1 for i in range(0,len(vs),10)]
    side = 1 if paths[-1].x > 0 else -1
    for i,p in enumerate(paths):
        line = (paths[min(i+1,4)]-paths[max(i-1,0)]).normalized()
        up = Vector((side*sin(i*.396),-cos(i*.396),.394*(1-i/4))).normalized()
        along = up.cross(line).normalized()
        up = line.cross(along)
        for j in range(10):
            a = j*tau/10
            width = (.008,.016,.013,.010,.0036)[i]
            vs[i*10+j].co = p + along*width*cos(a) + up*(.0041*sin(a)+.0028)
    lock.data.update()


def ornaments(g,hm,cfg):
    crown,eye = hm['crown_z'],hm['eye_z']
    skull = {'head':1}
    high = cfg['dress']=='high'

    def strand(path, radii, zone, n=8, shade=.92, aspect=1.):
        g.cord(path,radii,zone,lambda p: skull,shade,n=n,aspect=aspect)

    def pearl(x,y,z,r,zone='inner',n=9):
        levels = [(-.986,.167),(-.59,.806),(0,1),(.59,.806),(.986,.167)]
        def section(row,a,j):
            dz,w=row
            return (x+r*w*sin(a),y-r*w*cos(a),z+r*dz),skull,.924
        g.tube(levels,n,zone,section)

    # A rolled chignon over a fitted, partly braided crown. Both sides of
    # the floral comb remain attached when the head inclines or turns.
    def bun(row,a,j):
        z,w,d,off=row
        k=1+.023*sin(12*a+j*.41)
        return (w*k*sin(a),off-d*k*cos(a),crown+z),skull,.674+.225*cos(a*10-j*.62)
    h = .107 if high else .068
    g.tube([(-.056,.056,.062,.026),(-.014,.067,.06,.019),
            (.012,.064,.057,.022),(h*.456,.051,.044,.023),
            (h*.68,.061,.057,.025),(h*.814,.055,.046,.023),
            (h,.032,.028,.021),(h+.004,.011,.012,.022)],40,'hair',bun)
    # A single twisted roll. Two coincident paths at a crossing made
    # the distant silhouette collapse into overlapping facets.
    phi = np.linspace(0,tau,53)
    path = [(.057*sin(a),.025-.058*cos(a),crown+h*.594+.005*cos(7*a)) for a in phi]
    strand(path,[.008+.002*sin(14*a) for a in phi],'hair')
    for j in range(-4,5):
        a=j*.384
        pearl(.066*sin(a),.022-.06*cos(a),crown+.021+.006*cos(2*a),.0053)
    for f in [-1,1]:
        arc = np.linspace(0,tau,37)
        if not high:
            path=[(f*(.064+.033*sin(a)),.022-.033*cos(a),crown+.017+.037*cos(a)) for a in arc]
            strand(path,[.021+.005*cos(2*a) for a in arc],'hair',14)
        # The pin passes through the hair. A cluster of smaller cut
        # petals sits by the temple below its pierced terminal.
        stem = [(.025*f,.03,crown+.027),(.066*f,-.012,crown+.031),
                (.116*f,-.022,crown+.064)]
        strand(stem,[.004,.0043,.0029],'gold')
        pearl(*stem[-1],.006,'gold')
        for index in range(2):
            cx,cy,cz=f*(.064+.032*index),-.032+.007*index,crown+.018+.028*index
            r=.023 if index==0 else .014
            for j in range(7):
                a=tau*j/7+f*.16
                path=[(cx+r*sin(a)*k,cy+r*(.46*k-.64*k*k),cz+r*cos(a)*k)
                      for k in [.09,.59,.889,1.]]
                strand(path,[r*.13,r*.42,r*.36,r*.131],
                       'inner' if high==bool(index) else 'gold',aspect=.517)
            strand([(cx,.004,cz-.014),(cx,cy,cz),(cx,cy-.007,cz)],
                   [.0038,.0041,.0033],'gold')
            pearl(cx,cy-.006,cz,r*.34,'accent')
        for j in range(2 if high else 1):
            x,y=f*(.115-.012*j),-.021+.008*j
            t=crown+.062-.019*j
            run=[(x,y,t),(x+.002*f,y-.003,t-.043),(x,y,t-.072)]
            strand(run,[.00165]*3,'gold',7)
            for k in range(3):
                pearl(x,y,t-.048-.011*k,.0047,'gold' if k==1 else 'inner',7)
        # Long drop earrings are a separate silhouette from the strands.
        pearl(.086*f,.002,eye-.038,.0059,'gold')
        strand([(.086*f,.002,eye-.038),(.087*f,.001,eye-.054),
                (.09*f,-.001,eye-.079)],[.0021,.0019,.0019],'gold',7)
        pearl(.09*f,-.001,eye-.079,.0079)


def skirt(g,panel,hip,waist,hem):
    rows=[(hem,.391,.353,.017),(hem+.01,.394,.356,.018),
          (hem+.024,.393,.353,.017),(hem+.064,.388,.348,.017),
          (hem+.081,.384,.345,.017),(hem+.134,.377,.338,.016),
          (hem+.205,.364,.326,.015),(hem+.278,.351,.312,.014),
          (hem+.377,.327,.286,.014),(hip-.235,.282,.234,.013),
          (hip-.131,.236,.183,.011),(hip-.064,.208,.16,.009),
          (hip,.187,.145,.008),(hip+.055,.17,.132,.006),
          (waist-.043,.151,.117,.004),(waist-.014,.139,.108,.004)]
    g.tube(rows,96,'accent',panel,caps=False,edging={1:'inner',2:'gold',4:'inner'})
