"""Build eight original botanical cutouts for the canal and ward gardens.

blender -b --factory-startup --disable-autoexec -P tools/bake-riverbank.py -- /tmp/bank.png
node tools/pack-orchard.mjs /tmp/bank.png riverbank
The first four tiles are the pendulous twigs of the willow and two ginkgo
branches. The upper row holds pagoda tree, bamboo, peony and grasses.
"""
from math import cos, pi, sin, tau
from pathlib import Path
from runpy import run_path
import sys

from mathutils import Vector

orchard = run_path(str(Path(__file__).with_name('bake-orchard.py')))
linear = orchard['linear']


def step(angle, length, depth=0):
    return Vector((sin(angle) * length, cos(angle) * length, depth))


class Riverbank(orchard['Plant']):
    def blade(self, base, angle, length, width, shade, lit, curl=.0, tilt=0, broad=False):
        r = self.random
        tip = step(angle, length, length * r(-.51, .44))
        side = step(angle + pi * .5, 1, tilt).normalized()
        n = side.cross(tip).normalized()
        start = len(self.p)
        fall = r(-.37, .31) * length
        value = r(.75, 1.07)
        for j in range(11):
            t = j / 10
            w = .017 + (sin(pi * t) ** (.58 if broad else .99)) * (1.28 - .56 * t)
            p = base + tip * t + side * (curl * t * t * length) + n * (fall * t * (t - .5))
            c = shade.lerp(lit, .21 + .73 * t)
            for u in (-1, -.07, 0, .07, 1):
                q = p + (side * u + n * (abs(u) * (.31 - .23 * t))) * (w * width)
                self.vertex(q, c * value * (1.52 - .43 * t if u == 0 else 1 + u * .17))
        self.grid(start, 11, 5)

    def willow(self):
        r = self.random
        # The lower end of the texture is the attached end. The renderer
        # bends the shoots downwards along the waterfall of twigs.
        thick = self.index == 0
        heel, tip = linear(0x425026), linear(0x9aae5f if thick else 0xbac275)
        foot = Vector((0, 0, 0))
        for i in range(13 if thick else 9):
            k = (i - (6 if thick else 4)) / (6 if thick else 4)
            start = step(k, abs(k) * .079)
            end = Vector((.353*k + r(-.033, .039), r(.66, .87) - k*k*.106, r(-.095, .091)))
            if abs(k) > .001:
                self.span(foot, start, (.006, .004))
            p = start
            phase = r(0, tau)
            for j in range(1, 17):
                t = j / 16
                q = start.lerp(end, t)
                q.x += k * .085 * sin(t * pi) + (.023 * sin(t * 8 + phase) + r(-.008, .008)) * t
                q.z += .047 * sin(t * 5 + phase)
                self.span(p, q, (.0032 - .0021*t, .0024 - .0017*t), 0x756236, 0x958042)
                side = (1 if (i+j) % 2 else -1)
                if j > 1:
                    angle = k * .132 + side * r(.24, .92)
                    self.blade(q, angle, r(.068, .132), r(.0067, .0122), heel, tip,
                               curl=-side * r(.03, .19), tilt=r(-.92, .92))
                p = q

    def fan(self, p, a, scale):
        r = self.random
        tilt = r(-.85, .8)
        mid = step(a, scale, scale * r(-.77, .78))
        side = step(a + pi * .5, 1, tilt).normalized() * scale
        n = side.cross(mid).normalized()
        foot = p + mid * .43
        self.span(p, foot, (.0026, .0014), 0x8a6b32, 0xa99341)
        light = linear(0xf3ca66 if self.index == 2 else 0xd7bc58)
        heart = linear(0x90803c if self.index == 2 else 0x79863d)
        value = r(.78, 1.14)
        width, cleft = r(1.02, 1.41), r(.054, .316)
        start = len(self.p)
        for j in range(6):
            t = .02 + j * .196
            for i in range(25):
                u = i / 12 - 1
                b = u * width * (.74 + .26*t)
                f = (1 - max(0, 1-abs(u)*9)*cleft + .038*cos(u*15) + .016*sin(u*55))
                vec = side * sin(b) + mid * cos(b)
                v = foot + vec * (t * f) + n * (t * scale * (.18*u*u + .024 * cos(u*21)))
                c = heart.lerp(light, t**.68) * value * ((.89 if i%2 else 1.06) + .116*u)
                self.vertex(v, c)
        self.grid(start, 6, 25)

    def woody(self, kind):
        r = self.random
        fan, bamboo = kind == 'ginkgo', kind == 'bamboo'
        tip = linear(0xa7b964 if bamboo else 0x99b15c)
        heel = linear(0x324826 if bamboo else 0x364923)
        p = Vector((0, 0, 0))
        n = 8 if fan else 11
        drift = r(-.047, .074)
        for i in range(1, n+1):
            t = i / n
            v = Vector((drift*t + .026*sin(t*7), .72*t, .074*sin(t*3 + .91)))
            self.span(p, v, (.012 - .009*t, .011 - .009*t))
            side = -1 if i % 2 else 1
            spread = (.392 - .236 * t**2) if fan else (.354 - .186*t**2)
            q = v + Vector((side * spread, r(.044, .232) * (1-.57*t), r(-.18, .14)))
            a = side * r(.61, 1.17)
            last = v
            steps = 4 if fan else 6
            for j in range(1, steps + 1):
                u = j / steps
                k = v.lerp(q, u) + Vector((.013 * sin(u*6), .028*sin(u*pi), .016*sin(u*4.5)))
                self.span(last, k, (.0051 - .0026*u, .0041 - .0025*u))
                if fan:
                    self.fan(k, a + r(-1.87, 1.55), r(.074, .127))
                    self.fan(k, a + r(-1.37, 1.65), r(.044, .089))
                elif bamboo:
                    direction = side*r(.7, 2.18) if j % 2 else side*r(-.35, 1.35)
                    self.blade(k, direction, r(.092, .206), r(.009, .021),
                               heel, tip, curl=side * r(.11, .57), tilt=r(-.58, .85))
                else:
                    for sign in (-1, 1):
                        self.blade(k, a + sign * r(.82, 1.44), r(.055, .102), r(.019, .033),
                                   heel, tip, r(-.16, .21), r(-.9, .9), True)
                last = k
            p = v

    def meadow(self):
        r = self.random
        for i in range(71):
            side = -1 if i % 2 else 1
            p = Vector((r(-.087, .088), 0, r(-.038, .045)))
            angle = side * r(.03, .51)
            heel, tip = linear(0x3f4b1f), linear(0xa7ad58 if i%3 else 0x8f9c45)
            self.blade(p, angle, r(.35, .86), r(.007, .013), heel, tip,
                       curl=side * r(.02, .44), tilt=r(-1, 1))
            if i % 13 == 0:
                a = step(angle, r(.65, .91))
                self.span(p, a, (.0037, .0022), 0x4f5a26, 0xad964d)
                for j in range(12):
                    k = a + step(angle, .012*j - .1)
                    self.blade(k, angle + (-1)**j*.521, r(.021,.047), .0057,
                               linear(0x96733e), linear(0xcfb470), broad=True)

    def build(self):
        if self.index == 6:
            self.flowers = True
            self.dew = linear(0x983447)
            self.light = linear(0xf6b7a4)
            return super().build()
        if self.index < 2:
            self.willow()
        elif self.index < 6:
            self.woody(['ginkgo', 'ginkgo', 'sophora', 'bamboo'][self.index - 2])
        else:
            self.meadow()
        return self.to_mesh()


if __name__ == '__main__':
    orchard['main'](Path(sys.argv[sys.argv.index('--') + 1]), Riverbank)
