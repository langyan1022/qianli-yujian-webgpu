"""Eight branch cutouts for full relief forest crowns.
blender -b --factory-startup --disable-autoexec -P tools/bake-needles.py -- out/forest.png
node tools/pack-orchard.mjs out/forest.png branchlets
"""
from math import pi, sin
from pathlib import Path
from runpy import run_path
import sys
from mathutils import Vector

bank = run_path(str(Path(__file__).with_name('bake-riverbank.py')))
linear, step = bank['linear'], bank['step']


class Sprig(bank['Riverbank']):
    def needles(self, joint, a, size, pine):
        r = self.random
        n = 12 if pine else 19
        tip = linear(0x91a956 if pine else 0x85ac67)
        base = linear(0x415524 if pine else 0x274c37)
        last = joint
        for k in range(n):
            t = (k+1)/n
            p = joint + step(a, size*t, .03*sin(t*pi))
            self.span(last, p, (.0056-.0026*t, .0051-.0032*t), 0x543618, 0x936434)
            for sign in (-1, 1):
                theta = a + r(.46, 1.51) * sign * (1.1-.41*t)
                length = (.098 if pine else .066) * r(.73, 1.23) * (1-.26*t)
                self.blade(p, theta, length, r(.0028,.0053), base, tip,
                           curl=sign*r(-.13,.08), tilt=r(-.63,.77))
                if pine or k % 2 == 0:
                    self.blade(p, theta*.64 + a*.36, length*.94, r(.0025,.0041), base, tip,
                               curl=r(-.18,.1), tilt=r(-.37,.75))
            last = p

    def hardwood(self, joint, angle, size, alder):
        r = self.random
        n = 6 if alder else 5
        hue = linear(0x455623 if not alder else 0x354720)
        tip = linear(0x94ae52 if not alder else 0xa7bc62)
        last = joint
        for k in range(n):
            t = (k+1)/n
            p = joint + step(angle, size*t, .073*sin(t*pi)) + Vector((0,.018*sin(t*pi),0))
            self.span(last, p, (.0065-.003*t, .0056-.0035*t), 0x543618, 0x948342)
            for sign in (-1, 1):
                a = angle + r(.37, 1.54) * sign
                d = (.119 if alder else .134) * r(.55, 1.29)
                self.blade(p, a, d, d*r(.203,.387), hue, tip, curl=r(-.12,.17),
                           tilt=r(-.82,.72), broad=not alder)
            last = p

    def build(self):
        kind = self.index % 4
        r = self.random
        n = 11 if self.index < 4 else 8
        drift = r(-.09,.09)
        p = Vector((0.,0.,0.))
        for j in range(n):
            t = (j+1)/n
            v = Vector((drift*t + .017*sin(t*5), .77*t, .032*sin(t*7)))
            self.span(p, v, (.012-.008*t, .011-.008*t))
            sign = -1 if j % 2 else 1
            angle = sign * r(.8,1.42) * (1-.41*t*t)
            size = (.33-.212*t*t) * r(.74,1.18)
            if kind in (1, 2):
                self.needles(v, angle, size, kind == 2)
                self.needles(p.lerp(v, .61), angle*.61, size*.72, kind == 2)
            else:
                self.hardwood(v,angle,size,kind==3)
            p = v
        return self.to_mesh()


if __name__ == '__main__':
    bank['orchard']['main'](Path(sys.argv[sys.argv.index('--') + 1]), Sprig)
