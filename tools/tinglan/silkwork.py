"""Local finishing pieces for the indigo reed overdress, in wardrobe centimetres."""
import numpy as np
from dress import ease

PI = np.pi
sin, cos = np.sin, np.cos


def patch(p, uv, color, weave, upper):
    # Same bind axes as the original left-handed panels.
    a, b = np.gradient(p, axis=(0, 1))
    n = np.cross(a, b)
    n /= np.maximum(.00001, np.linalg.norm(n, axis=-1)[:, :, None])
    k = np.arange(p.shape[0]*p.shape[1]).reshape(p.shape[:2])
    A, B, C, D = [x.ravel() for x in (k[:-1, :-1], k[1:, :-1], k[:-1, 1:], k[1:, 1:])]
    tri = np.stack((A, C, B, C, D, B), -1).reshape(-1, 3)
    size = len(k.ravel())
    return dict(p=p.reshape(size, 3), n=n.reshape(size, 3), uv=uv.reshape(size, 2),
                pigment=np.broadcast_to(color, p.shape).reshape(size, 3),
                weave=np.broadcast_to(weave, (*p.shape[:2], 4)).reshape(size, 4),
                triangles=tri, slot=1 if upper else 8)


def brocade():
    # Broad, lined silk belt. Both edges run under the original fitted
    # garments to keep the midriff continuous during a bow or a turn.
    def band(start, stop, layer, angle, dye, surface):
        a, b = np.meshgrid(np.linspace(-PI, PI, 113), np.linspace(0., 1., 23), indexing='ij')
        z = start + b*(stop-start) + sin(a)*angle
        fold = np.cos(b*PI*6+sin(2*a)*.46)*.115
        d = layer+fold
        u = np.array([99., 104., 107., 111., 115., 118., 121.])
        front = np.interp(z, u, [10.1, 11., 11.3, 10.1, 8.35, 7.61, 6.32])
        back = np.interp(z, u, [10.8, 10.7, 10.1, 8.1, 6.72, 6.2, 5.4])
        side = np.interp(z, u, [13.9, 14., 14.64, 12.9, 11.36, 9.81, 9.1])
        p = np.stack((.5*(front-back)+(d+.5*(front+back))*cos(a), (side+d)*sin(a), z), -1)
        return patch(p, np.stack((.5+a*.37, .21+b*.36), -1), dye, surface, False)

    satin = [.745, .033, .352, 1.]
    ivory = [.88, .862, .765]
    wire = [0., .691, .239, 1.]
    yield band(99., 120., 0., .0, [.227, .392, .593], satin)
    for i, turn in enumerate([1, -1]):
        start = 108.-i*1.3
        layer = .24+i*.34
        yield band(start, start+4.44, layer, turn*2.06, [.176, .326, .524] if i else [.384, .54, .747], satin)
        for edge in (start, start+4.36):
            yield band(edge-.077, edge+.095, layer+.229, turn*2.06, ivory, wire)
    # A small carved flower in a silver bezel; its petals flank an inset jade.
    for i in range(9):
        a, b = np.meshgrid(np.linspace(-PI, PI, 23), np.linspace(-1.569, 1.569, 15), indexing='ij')
        axis = i*PI*.25
        radius = .0 if i==8 else 1.699
        u = radius+(1.02 if i==8 else 1.396)*sin(b)
        v = (.945 if i==8 else .69)*sin(a)*cos(b)
        p = np.stack((12.04 + (.941 if i==8 else .391)*cos(a)*cos(b) - .031*u,
                      u*cos(axis)-v*sin(axis)+1.08, 110.+u*sin(axis)+v*cos(axis)), -1)
        yield patch(p, np.stack((a, b), -1), [.026, .344, .481] if i==8 else ivory,
                    [0., .256 if i==8 else .531, .213, 1.], False)


def trailing_silk():
    # Paired, bias-cut cloud ribbons. The free span changes curvature during
    # a bank, with a firm stitched edge and a gauzy center.
    for sign in (-1, 1):
        for strand in range(2):
            u, t = np.meshgrid(np.array([-1., -.945, -.72, -.38, 0., .38, .72, .945, 1.]),
                               np.linspace(0., 1., 93), indexing='ij')
            lag = strand*.61+sign*.29
            theta = 1.572+t*5.73+lag
            width = (1.7+1.32*strand)*(1.03-.58*t**6)*(1.+.14*sin(t*11.))
            x = -6.-23.*t-7.*sin(t*6.9+lag)*t-7.*strand*t
            y = sign*(18.2+16.*np.sin(t*1.531)+8.*t*np.sin(t*8.4+lag)+strand*t*7.)
            z = 131.6-(109.+6.*sign-8.*strand)*t+2.45*u*t
            p = np.stack((x+u*width*cos(theta), y+sign*width*u*sin(theta), z), -1)
            uv = np.stack((.64+u*.065, t*1.55+lag), -1)
            selvedge = ease(abs(u), .92, .99)
            dye = np.array([.272, .536, .847]) if strand==0 else np.array([.727, .872, .982])
            tint = dye[None, None, :]+selvedge[:, :, None]*(np.array([.965, .89, .627])-dye)
            spec = np.stack((.461*(1.-selvedge), .482*selvedge, .393-.117*selvedge,
                             (.49 if strand else .665)+(.16*selvedge)), -1)
            yield patch(p, uv, tint, spec, True)
