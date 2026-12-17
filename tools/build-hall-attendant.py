"""Isolate the free-standing attendant from the game's imperial Sanqing altar.

Run from the game directory with Blender --background --factory-startup
--python tools/build-hall-attendant.py. No external source files required.
"""
from math import pi
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from statue_parts import folder, isolate, export_geometry

source = folder / "statue-sanqing-imperial.glb"
target = folder / "statue-hall-attendant.glb"


def west_attendant(groups):
    # Only the west attendant is a free-standing island.
    guard = max((g for g in groups if max(v.co.x for v in g) < -.61), key=len)
    size = max(v.co.z for v in guard) - min(v.co.z for v in guard)
    assert .72 < size < .8 and len(guard) > 4000
    return guard


def sculpt():
    return isolate(source, "JadeAttendant", west_attendant, turn=-pi*.5)


def export(ob):
    export_geometry(ob, target, "M_Sanqing_Imperial")


if __name__ == "__main__":
    export(sculpt())
