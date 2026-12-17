"""Separate the outdoor stone figure from its miniature incense burner.

Run from the game directory with Blender --background --factory-startup
--python tools/build-plaza-sage.py. No external source files required.
"""
import bmesh
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from statue_parts import folder, isolate, export_geometry

source = folder / "statue-confucius.glb"
target = folder / "statue-plaza-sage.glb"


def stone_figure(groups):
    figure, burner = sorted(groups, key=len, reverse=True)
    assert len(burner) > 3000 and max(v.co.z for v in burner) < .14
    size = max(v.co.z for v in figure) - min(v.co.z for v in figure)
    assert .99 < size < 1.01 and len(figure) > 30000
    return figure


def clean_robe(bm):
    # Five tiny fins on the robe share an already closed edge. Their
    # other two edges are open. Remove only those extra triangles.
    fins = [f for f in bm.faces if sorted(len(e.link_faces) for e in f.edges) == [1, 1, 3]]
    assert len(fins) == 5 and all(f.calc_area() < .000002 for f in fins)
    bmesh.ops.delete(bm, geom=fins, context="FACES")


def sculpt():
    return isolate(source, "PlazaSage", stone_figure, clean=clean_robe, threshold=3e-10)


def export(ob):
    export_geometry(ob, target, "M_Confucius", position=20, uv=23)


if __name__ == "__main__":
    export(sculpt())
