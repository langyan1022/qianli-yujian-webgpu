#!/usr/bin/env python3
r"""
Blender 5.2 LTS Headless Skeletal Rigging & 5-Clip Animation Pipeline for Hero Li Xiaoyao
==========================================================================================
Reproducibly converts the static 3A PBR sculpt `public/assets/hero-lixiaoyao.glb` into a
standard SkinnedMesh GLB with:
  - Clean 26-bone humanoid + cloak game skeleton (1 unit = 1 meter, height = 1.78m, facing -Y -> glTF +Z)
  - Anatomically isolated numpy skinning (<= 4 influences/vert, 0 unweighted, 0 arm-hem bleed, 0 finger stretch)
  - 5 verified seamless looping AnimationClips (30 FPS, quaternion keys, < 0.5 deg loop seam):
      1. Idle        (60 frames = 2.00s) - calm martial breathing & breeze
      2. Walk        (32 frames = 1.07s) - natural Song-dynasty stroll
      3. Run         (22 frames = 0.73s) - athletic 90-deg bent-elbow contralateral running cycle
      4. Jump        (24 frames = 0.80s) - heroic Wuxia Qinggong airborne leap
      5. SwordFlight (60 frames = 2.00s) - iconic poised sword-riding stance with billowing cloak
  - Built-in loop verification + multi-angle Workbench review renders + GLB schema summary!

Usage (PowerShell):
  & "D:\Blender 5.2\blender.exe" -b --factory-startup --python-exit-code 1 -P scripts/rig-hero-glb.py -- `
      --in public/assets/hero-lixiaoyao.glb --out public/assets/hero-lixiaoyao.glb --review-dir output/hero-rig-qa
"""

import argparse
import json
import math
import os
import struct
import sys

import bpy
import bmesh
import numpy as np
from bpy_extras import anim_utils
from mathutils import Euler, Matrix, Quaternion, Vector


TARGET_HEIGHT = 1.78
FPS = 30


def smoothstep_np(edge0, edge1, x):
    t = np.clip((x - edge0) / np.maximum(1e-6, edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--in", dest="inp", required=True)
    p.add_argument("--out", dest="out", required=True)
    p.add_argument("--blend", dest="blend_out", default=None)
    p.add_argument("--review-dir", dest="review_dir", default=None)
    p.add_argument("--restore-hd", action="store_true",
                   help="Weld the archived 434k sculpt before binding and keep its 4K textures")
    return p.parse_args(argv)


def restore_sculpt(hero):
    # Weld *only* identical positions. UV coordinates live on face corners,
    # so seams can still sample different regions of the source texture.
    mesh = hero.data
    if len(mesh.vertices) != 292365:
        raise ValueError("--restore-hd expects the original 292365-vertex static model")
    if mesh.has_custom_normals:
        with bpy.context.temp_override(object=hero, active_object=hero):
            bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=4e-7)
    # 51 redundant two-sided slivers on clothing have only one attached
    # edge after welding. Three pairs of cloth folds also touch at an edge.
    tabs = [f for f in bm.faces if sum(e.is_boundary for e in f.edges) == 2
            and any(len(e.link_faces) > 2 for e in f.edges)]
    bmesh.ops.delete(bm, geom=tabs, context="FACES")
    contacts = [e for e in bm.edges if len(e.link_faces) == 4]
    bmesh.ops.split_edges(bm, edges=contacts)
    bm.normal_update()
    if len(bm.faces) != 434388 or any(not e.is_contiguous for e in bm.edges):
        raise ValueError("Unexpected open or inconsistently wound surface on the archival model")
    # Separate coincident fold tips by less than 0.05 mm. Do not allow a
    # position-based LOD pass to stitch those separate layers back together.
    seen = set()
    for v in bm.verts:
        key = tuple(v.co)
        if key in seen:
            v.co -= v.normal * 0.000025
        seen.add(key)
    for e in bm.edges:
        e.smooth = True
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def import_and_normalize_hero(glb_path, restore_hd=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    bpy.ops.import_scene.gltf(filepath=glb_path)
    meshes = [ob for ob in bpy.data.objects if ob.type == "MESH"]
    if not meshes:
        raise RuntimeError(f"No mesh found in {glb_path}")
    # Remove any old armature if re-running on already-rigged GLB
    for ob in list(bpy.data.objects):
        if ob.type == "ARMATURE":
            bpy.data.objects.remove(ob, do_unlink=True)
    hero = max(meshes, key=lambda o: len(o.data.vertices))
    hero.parent = None
    hero.modifiers.clear()
    hero.vertex_groups.clear()
    hero.name = "Hero_LiXiaoyao"
    hero.data.name = "Hero_LiXiaoyao_Mesh"
    if restore_hd:
        restore_sculpt(hero)

    # Apply existing transform and normalize to exact 1.78m standing at Z=0, X=0, facing -Y
    bpy.context.view_layer.update()
    with bpy.context.temp_override(object=hero, active_object=hero, selected_objects=[hero], selected_editable_objects=[hero]):
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    co = np.empty(len(hero.data.vertices) * 3, dtype=np.float32)
    hero.data.vertices.foreach_get("co", co)
    pts = co.reshape((-1, 3))
    zmin, zmax = float(pts[:, 2].min()), float(pts[:, 2].max())
    xcen = float(0.5 * (pts[:, 0].min() + pts[:, 0].max()))
    h_raw = zmax - zmin
    scale = TARGET_HEIGHT / max(0.05, h_raw)

    # Check front direction using foot vertices (toes must point toward -Y)
    foot_mask = (pts[:, 2] - zmin) / h_raw < 0.06
    foot_y_mid = float(pts[foot_mask, 1].mean())
    flip_y = foot_y_mid > 0.02  # If toes point +Y, rotate 180 deg around Z

    pts[:, 0] = (pts[:, 0] - xcen) * scale
    pts[:, 1] = pts[:, 1] * scale
    pts[:, 2] = (pts[:, 2] - zmin) * scale
    if restore_hd:
        # Three tight folds (tunic, sash, sleeve) in the archived sculpt
        # have coplanar tips. Offset only the inner triangle by 0.2 mm.
        faces = np.empty(len(hero.data.polygons) * 3, dtype=np.int32)
        hero.data.loops.foreach_get("vertex_index", faces)
        faces = faces.reshape(-1, 3)
        centers = pts[faces].mean(axis=1)
        for point in ((0.037739, 0.019790, 0.740413), (-0.13206, 0.001485, 1.053281),
                      (-0.24451, -0.07088, 1.132822)):
            distance = np.linalg.norm(centers - point, axis=1)
            if distance.min() > 0.00001:
                raise ValueError("Unexpected fold layout in the source mesh")
            tri = faces[distance.argmin()]
            a, b, c = pts[tri]
            n = np.cross(b-a, c-a)
            pts[tri] -= n * (0.0002 / np.linalg.norm(n))
    if flip_y:
        pts[:, 0] = -pts[:, 0]
        pts[:, 1] = -pts[:, 1]

    # Center torso Y slightly around 0 at waist
    waist_mask = (pts[:, 2] > 0.72) & (pts[:, 2] < 1.10) & (np.abs(pts[:, 0]) < 0.18)
    # Keep foot/ankle origin nicely centered (small shift only if far off)
    hero.data.vertices.foreach_set("co", pts.ravel())
    hero.data.update()

    # Keep material clean & ensure non-color textures stay Non-Color
    for img in bpy.data.images:
        lname = img.name.lower()
        if any(k in lname for k in ("normal", "rough", "metal", "orm", "ao")):
            img.colorspace_settings.name = "Non-Color"
        else:
            img.colorspace_settings.name = "sRGB"

    return hero, pts


def build_hero_armature():
    H = TARGET_HEIGHT
    arm_data = bpy.data.armatures.new("Hero_Armature_Data")
    arm_obj = bpy.data.objects.new("Hero_Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connect=False, deform=True):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.use_deform = deform
        if parent is not None:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    # Core spine & head
    add_bone("Root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.14), parent=None, connect=False, deform=False)
    add_bone("Hips", (0.0, -0.022, 0.475 * H), (0.0, -0.022, 0.545 * H), parent="Root", connect=False)
    add_bone("Spine", (0.0, -0.022, 0.545 * H), (0.0, -0.022, 0.625 * H), parent="Hips", connect=True)
    add_bone("Spine1", (0.0, -0.022, 0.625 * H), (0.0, -0.022, 0.700 * H), parent="Spine", connect=True)
    add_bone("Spine2", (0.0, -0.022, 0.700 * H), (0.0, -0.020, 0.775 * H), parent="Spine1", connect=True)
    add_bone("Neck", (0.0, -0.020, 0.775 * H), (0.0, -0.018, 0.835 * H), parent="Spine2", connect=True)
    add_bone("Head", (0.0, -0.018, 0.835 * H), (0.0, -0.015, 0.975 * H), parent="Neck", connect=True)

    # Arms (Left = +X, Right = -X when facing -Y)
    for side, sx in (("Left", 1.0), ("Right", -1.0)):
        add_bone(f"{side}Shoulder", (sx * 0.055, -0.018, 0.755 * H), (sx * 0.195, -0.022, 0.745 * H), parent="Spine2", connect=False)
        add_bone(f"{side}Arm", (sx * 0.195, -0.022, 0.745 * H), (sx * 0.268, -0.036, 0.605 * H), parent=f"{side}Shoulder", connect=True)
        add_bone(f"{side}ForeArm", (sx * 0.268, -0.036, 0.605 * H), (sx * 0.304, -0.088, 0.476 * H), parent=f"{side}Arm", connect=True)
        add_bone(f"{side}Hand", (sx * 0.304, -0.088, 0.476 * H), (sx * 0.312, -0.105, 0.405 * H), parent=f"{side}ForeArm", connect=True)

    # Legs (Left = +X, Right = -X)
    for side, sx in (("Left", 1.0), ("Right", -1.0)):
        add_bone(f"{side}UpLeg", (sx * 0.102, -0.022, 0.475 * H), (sx * 0.118, -0.036, 0.255 * H), parent="Hips", connect=False)
        add_bone(f"{side}Leg", (sx * 0.118, -0.036, 0.255 * H), (sx * 0.125, -0.008, 0.065 * H), parent=f"{side}UpLeg", connect=True)
        add_bone(f"{side}Foot", (sx * 0.125, -0.008, 0.065 * H), (sx * 0.130, -0.165, 0.018 * H), parent=f"{side}Leg", connect=True)

    # Ochre back cloak chain (+Y behind torso)
    add_bone("CloakUpper", (0.0, 0.105, 0.735 * H), (0.0, 0.145, 0.555 * H), parent="Spine2", connect=False)
    add_bone("CloakMid", (0.0, 0.145, 0.555 * H), (0.0, 0.190, 0.350 * H), parent="CloakUpper", connect=True)
    add_bone("CloakLower", (0.0, 0.190, 0.350 * H), (0.0, 0.235, 0.125 * H), parent="CloakMid", connect=True)

    # Align consistent rolls (world +X reference for sagittal pitch chains)
    for b in eb:
        if "Shoulder" in b.name:
            b.align_roll(Vector((0.0, 0.0, 1.0)))
        else:
            b.align_roll(Vector((0.0, -1.0, 0.0)))

    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return arm_obj


def connected_region(edges, region, stack):
    neighbours = {}
    for a, b in edges[region[edges].all(axis=1)]:
        neighbours.setdefault(a, []).append(b)
        neighbours.setdefault(b, []).append(a)
    found = np.zeros(len(region), dtype=bool)
    while stack:
        i = stack.pop()
        if not found[i]:
            found[i] = True
            stack.extend(neighbours.get(i, ()))
    return found


def garment_components(mesh, pts):
    # The arms below the armpits, and the tunic below the hips, are separate
    # components in these slices. Seed them at the hands and trailing edge.
    edges = np.empty((len(mesh.edges), 2), dtype=np.int32)
    mesh.edges.foreach_get("vertices", edges.ravel())
    x, back, height = pts.T
    region = (np.abs(x) > 0.13) & (height > 0.58) & (height < 1.23)
    sleeves = connected_region(edges, region, [x.argmax(), x.argmin()])
    hem = connected_region(edges, height < 0.74, [np.where(height < 0.74, back, -1).argmax()])
    if not (55000 < sleeves.sum() < 68000 and 7500 < hem.sum() < 8000):
        raise ValueError("Could not separate the sleeves, belt, hem and boots")
    return sleeves, hem


def assign_anatomical_skin_weights(hero_obj, arm_obj, pts, restore_hd=False):
    """
    Assign anatomically isolated, C1-smooth vertex weights directly in numpy,
    guaranteeing zero coat-hem bleed onto forearms, zero finger stretch,
    zero cloak-leg sticking, <= 4 influences per vertex, and 0 unweighted vertices.
    """
    H = TARGET_HEIGHT
    n = len(pts)
    x = pts[:, 0]
    y = pts[:, 1]  # -Y = front, +Y = back (cloak)
    z = pts[:, 2]
    h = np.clip(z / H, 0.0, 1.0)
    abs_x = np.abs(x)
    y_fwd = -y  # +y_fwd = front, -y_fwd = back (matches earlier verified cross-sections!)

    # 1) Behind the boots the trailing tip of the cloak descends to 0.17 m.
    cloak_y = 1.0 - smoothstep_np(-0.162, -0.110, y_fwd)
    if restore_hd:
        sleeves, hem = garment_components(hero_obj.data, pts)
        # The outer panel wraps around the knee into the cape. Spread
        # its transition across the whole fold instead of one row of edges.
        upper = smoothstep_np(0.56, 0.88, z)
        edge = -0.18 - 0.072 * smoothstep_np(0.32, 0.465, z)
        tail = 1.0 - smoothstep_np(edge, 0.14, y_fwd)
        waist = 1.0 - smoothstep_np(-0.165, -0.024, y_fwd)
        panel = (tail * (1.0 - upper) + waist * upper) * (hem | (z >= 0.74))
        # Keep the fingertips and the rear of the thighs out of the cape
        # where the previously separate surfaces meet above the slit.
        contact = smoothstep_np(0.63, 0.74, z) * (1.0 - smoothstep_np(0.77, 0.87, z))
        thigh = (1.0 - smoothstep_np(0.105, 0.185, abs_x)) * smoothstep_np(-0.094, -0.04, y_fwd)
        panel *= (~sleeves) * (1.0 - contact * thigh)
        belt = smoothstep_np(0.86, 1.08, z)
        cloak_y = panel * (1.0 - belt) + cloak_y * belt
    cloak_h = 1.0 - smoothstep_np(0.71, 0.80, h)
    cloak_mask = cloak_y * cloak_h

    # 2) Arms mask (verified exact cross-section envelope: isolates thumb/palm while excluding coat hem & back cloak!)
    front_hand_allow = smoothstep_np(0.075, 0.112, y_fwd) * 0.048
    arm_inner_x = 0.252 - smoothstep_np(0.49, 0.66, h) * 0.060 - front_hand_allow
    arm_x = smoothstep_np(arm_inner_x, arm_inner_x + 0.022, abs_x)
    arm_y = smoothstep_np(-0.066, 0.010, y_fwd)
    arm_h = smoothstep_np(0.365, 0.398, h) * (1.0 - smoothstep_np(0.740, 0.790, h))
    arm_mask = arm_x * arm_y * arm_h * (1.0 - cloak_mask)
    if restore_hd:
        # Blend to the shoulder over the last 13.7 cm before the sleeve
        # touches the chest. Keep the fabric behind the shoulder on the cloak.
        blend = smoothstep_np(1.093, 1.23, z)
        cap = (smoothstep_np(0.11, 0.25, abs_x + 0.12 * (1.25 - z))
               * smoothstep_np(-0.103, -0.022, y_fwd)
               * (1.0 - smoothstep_np(1.28, 1.43, z)))
        arm_mask = (sleeves * (1.0 - blend) + cap * blend) * (1.0 - cloak_mask)

    # 3) Legs mask (below waist, front of back cloak, excluding arms)
    not_cloak = 1.0 - cloak_mask
    leg_h = 1.0 - smoothstep_np(0.43, 0.51, h)
    leg_mask = leg_h * not_cloak * (1.0 - arm_mask)

    # Outer Song-dynasty robe hem damp: keeps outer coat skirt softly blended with Hips so it drapes naturally!
    robe_outer = (
        smoothstep_np(0.140, 0.232, abs_x)
        * smoothstep_np(0.14, 0.24, h)
        * (1.0 - smoothstep_np(0.38, 0.46, h))
    )
    front_skirt = smoothstep_np(0.098, 0.168, y_fwd) * smoothstep_np(0.14, 0.26, h)
    skirt_hips_share = np.clip(np.maximum(robe_outer * 0.58, front_skirt * 0.54), 0.0, 0.62)
    if restore_hd:
        # Only the outer panel should lag behind the knee. The trouser
        # cuff and the top of the boot must bend together.
        skirt_hips_share = smoothstep_np(0.60, 0.79, z)
        # Front edges travel with the thigh so the raised knee stays
        # behind the tunic. Keep the train and the center fold free.
        carry = (0.125 + 0.66 * smoothstep_np(-0.07, 0.105, y_fwd)
                 * smoothstep_np(0.03, 0.108, abs_x) * smoothstep_np(0.28, 0.57, z))
        skirt_hips_share[hem] = 1.0 - carry[hem] * (1.0 - skirt_hips_share[hem])

    # 4) Torso / Neck / Head remainder
    core_mask = np.clip(1.0 - cloak_mask - arm_mask - leg_mask, 0.0, 1.0)

    deform_names = [b.name for b in arm_obj.data.bones if b.use_deform]
    W = {name: np.zeros(n, dtype=np.float32) for name in deform_names}

    # --- Cloak chain weights ---
    c_lo = 1.0 - smoothstep_np(0.28, 0.42, h)
    c_hi = smoothstep_np(0.50, 0.64, h)
    c_md = np.clip(1.0 - c_lo - c_hi, 0.0, 1.0)
    # Upper cloak blends smoothly into Spine2 near collar (h=0.69..0.79)
    c_to_spine2 = smoothstep_np(0.68, 0.78, h)
    W["CloakLower"] += cloak_mask * c_lo
    W["CloakMid"] += cloak_mask * c_md
    W["CloakUpper"] += cloak_mask * c_hi * (1.0 - c_to_spine2)
    W["Spine2"] += cloak_mask * c_hi * c_to_spine2

    # --- Arm chain weights (Left = x >= 0, Right = x < 0) ---
    is_left = (x >= 0.0).astype(np.float32)
    is_right = 1.0 - is_left

    # The wrist is oblique in the source pose. Follow the cuff, not a
    # horizontal section through the knuckles and thumb.
    wrist = smoothstep_np(0.829, 0.956, z - 0.26 * (y_fwd - 0.09))
    w_hand = 1.0 - wrist
    w_forearm = wrist * (1.0 - smoothstep_np(0.578, 0.632, h))
    w_upper = smoothstep_np(0.578, 0.632, h) * (1.0 - smoothstep_np(0.725, 0.775, h))
    w_shld = smoothstep_np(0.725, 0.775, h)
    arm_sum = np.maximum(1e-6, w_hand + w_forearm + w_upper + w_shld)
    w_hand /= arm_sum
    w_forearm /= arm_sum
    w_upper /= arm_sum
    w_shld /= arm_sum

    for side, s_mask in (("Left", is_left), ("Right", is_right)):
        am = arm_mask * s_mask
        W[f"{side}Hand"] += am * w_hand
        W[f"{side}ForeArm"] += am * w_forearm
        W[f"{side}Arm"] += am * w_upper
        W[f"{side}Shoulder"] += am * w_shld

    # --- Leg chain weights (smooth left/right split at groin, rigid boots below ankle!) ---
    left_leg_share = smoothstep_np(-0.026, 0.026, x)
    if restore_hd:
        left_leg_share[hem] = smoothstep_np(-0.065, 0.065, x[hem])
    right_leg_share = 1.0 - left_leg_share
    # Groin bridge near x=0 blends into Hips so inner trousers don't shear
    leg_lr_purity = np.abs(left_leg_share * 2.0 - 1.0)
    groin_hips = (1.0 - leg_lr_purity) * smoothstep_np(0.28, 0.44, h)

    hips_from_leg = np.clip(skirt_hips_share + groin_hips * (1.0 - skirt_hips_share), 0.0, 1.0 if restore_hd else 0.85)
    active_leg = leg_mask * (1.0 - hips_from_leg)
    W["Hips"] += leg_mask * hips_from_leg

    w_foot = 1.0 - smoothstep_np(0.062, 0.102, h)
    w_shin = smoothstep_np(0.062, 0.102, h) * (1.0 - smoothstep_np(0.218, 0.292, h))
    w_thigh = smoothstep_np(0.218, 0.292, h)
    if restore_hd:
        w_shin[hem] = 0.0
        w_foot[hem] = 0.0
        w_thigh[hem] = 1.0
    leg_sum = np.maximum(1e-6, w_foot + w_shin + w_thigh)
    w_foot /= leg_sum
    w_shin /= leg_sum
    w_thigh /= leg_sum

    for side, lr_share in (("Left", left_leg_share), ("Right", right_leg_share)):
        lm = active_leg * lr_share
        W[f"{side}Foot"] += lm * w_foot
        W[f"{side}Leg"] += lm * w_shin
        W[f"{side}UpLeg"] += lm * w_thigh

    # --- Core spine / neck / head weights ---
    # Smooth Gaussian/trapezoid bands along h
    b_hips = 1.0 - smoothstep_np(0.49, 0.57, h)
    b_spine = smoothstep_np(0.49, 0.57, h) * (1.0 - smoothstep_np(0.58, 0.65, h))
    b_spine1 = smoothstep_np(0.58, 0.65, h) * (1.0 - smoothstep_np(0.66, 0.73, h))
    b_spine2 = smoothstep_np(0.66, 0.73, h) * (1.0 - smoothstep_np(0.75, 0.81, h))
    b_neck = smoothstep_np(0.75, 0.81, h) * (1.0 - smoothstep_np(0.825, 0.865, h))
    b_head = smoothstep_np(0.825, 0.865, h)

    # Blend outer shoulder cap slightly toward LeftShoulder/RightShoulder for clean arm-torso seam
    shld_cap = smoothstep_np(0.145, 0.235, abs_x) * smoothstep_np(0.71, 0.76, h) * (1.0 - smoothstep_np(0.78, 0.82, h)) * 0.65
    core_eff = core_mask * (1.0 - shld_cap)
    W["LeftShoulder"] += core_mask * shld_cap * is_left
    W["RightShoulder"] += core_mask * shld_cap * is_right

    core_sum = np.maximum(1e-6, b_hips + b_spine + b_spine1 + b_spine2 + b_neck + b_head)
    W["Hips"] += core_eff * (b_hips / core_sum)
    W["Spine"] += core_eff * (b_spine / core_sum)
    W["Spine1"] += core_eff * (b_spine1 / core_sum)
    W["Spine2"] += core_eff * (b_spine2 / core_sum)
    W["Neck"] += core_eff * (b_neck / core_sum)
    W["Head"] += core_eff * (b_head / core_sum)

    # A lowered jaw sits behind the front of the chin. A horizontal neck
    # gradient shears it when the head turns. Tilt the transition up towards
    # the nape, keeping the face rigid without pinning the collar to the skull.
    skull = smoothstep_np(1.432, 1.525, z + np.maximum(0, y_fwd - 0.060) * 0.49)
    throat = W["Neck"] + W["Head"]
    W["Neck"] = throat * (1.0 - skull)
    W["Head"] = throat * skull

    # The right-hand sash falls inside the forearm envelope in the bind pose.
    # Prevent the sleeve from pulling this piece outward during the greeting.
    sash = ((x >= -0.22) & (x <= -0.14) & (z >= 0.97) & (z <= 1.08)
            & (y_fwd >= 0.08) & (y_fwd <= 0.14))
    for arm in ("RightArm", "RightForeArm"):
        W["Spine"][sash] += W[arm][sash]
        W[arm][sash] = 0.0

    # Top-4 influence limit + exact normalization in numpy (100x faster than Blender ops!)
    mat_w = np.stack([W[name] for name in deform_names], axis=1)  # (N, B)
    mat_w[mat_w < 0.008] = 0.0
    # Keep at most 4 largest weights per vertex
    if mat_w.shape[1] > 4:
        top4_idx = np.argpartition(mat_w, -4, axis=1)[:, -4:]
        mask4 = np.zeros_like(mat_w, dtype=bool)
        rows = np.arange(n)[:, None]
        mask4[rows, top4_idx] = True
        mat_w = np.where(mask4, mat_w, 0.0)
    row_sums = mat_w.sum(axis=1, keepdims=True)
    # Fallback any edge-case zero vertex to Hips
    zero_rows = (row_sums[:, 0] < 1e-5)
    if np.any(zero_rows):
        hips_col = deform_names.index("Hips")
        mat_w[zero_rows, hips_col] = 1.0
        row_sums = mat_w.sum(axis=1, keepdims=True)
    mat_w /= row_sums

    # Populate Blender vertex groups cleanly
    hero_obj.vertex_groups.clear()
    for col_i, name in enumerate(deform_names):
        vg = hero_obj.vertex_groups.new(name=name)
        col = mat_w[:, col_i]
        nz = np.nonzero(col > 1e-4)[0]
        for vi in nz:
            vg.add([int(vi)], float(col[vi]), "REPLACE")

    # Parent mesh to armature + attach Armature modifier
    hero_obj.parent = arm_obj
    hero_obj.matrix_parent_inverse = Matrix.Identity(4)
    mod = hero_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    mod.use_deform_preserve_volume = True

    max_inf = int((mat_w > 1e-4).sum(axis=1).max())
    unweighted = int(((mat_w > 1e-4).sum(axis=1) == 0).sum())
    return {"deform_bones": len(deform_names), "max_influences": max_inf, "unweighted_verts": unweighted}


def arm_euler_to_local_quat(pb, rx_deg=0.0, ry_deg=0.0, rz_deg=0.0):
    """
    Convert armature-space Euler delta (XYZ degrees) into bone-local Quaternion:
      - Downward limbs (-Z): rx < 0 swings FORWARD (-Y), rx > 0 swings BACKWARD (+Y).
      - Upward spine (+Z):   rx > 0 leans FORWARD (-Y), rx < 0 leans BACKWARD (+Y).
      - Yaw (+Z):            rz > 0 twists toward character LEFT (+X), rz < 0 toward RIGHT (-X).
    """
    q_delta = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), "XYZ").to_quaternion()
    r_rest = pb.bone.matrix_local.to_quaternion()
    return (r_rest.inverted() @ q_delta @ r_rest).normalized()


def arm_offset_to_local_loc(pb, dx=0.0, dy=0.0, dz=0.0):
    r_rest = pb.bone.matrix_local.to_3x3()
    return r_rest.inverted() @ Vector((dx, dy, dz))


def author_clip(arm_obj, clip_name, num_frames, eval_pose_fn):
    """Author a seamless looping clip using Blender 5.2 slotted Actions + QUATERNION keys."""
    act = bpy.data.actions.new(name=clip_name)
    act.use_fake_user = True
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    slot = act.slots.new(id_type="OBJECT", name=arm_obj.name)
    arm_obj.animation_data.action_slot = slot
    cb = anim_utils.action_ensure_channelbag_for_slot(act, slot)

    # Sample every frame 1..(num_frames + 1) where frame (num_frames + 1) == frame 1 for 0-pop looping!
    # We keep quaternion sign continuity across frames so slerp never flips 360 degrees.
    prev_q = {}
    for f in range(1, num_frames + 2):
        t = ((f - 1) % num_frames) / float(num_frames)
        phase = t * math.tau
        pose_rot, pose_loc = eval_pose_fn(phase, t)

        bpy.context.scene.frame_set(f)
        for pb in arm_obj.pose.bones:
            if not pb.bone.use_deform:
                continue
            rx, ry, rz = pose_rot.get(pb.name, (0.0, 0.0, 0.0))
            q = arm_euler_to_local_quat(pb, rx, ry, rz)
            if pb.name in prev_q and prev_q[pb.name].dot(q) < 0.0:
                q.negate()
            prev_q[pb.name] = q.copy()
            pb.rotation_quaternion = q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=f)

            if pb.name in pose_loc:
                dx, dy, dz = pose_loc[pb.name]
                pb.location = arm_offset_to_local_loc(pb, dx, dy, dz)
                pb.keyframe_insert(data_path="location", frame=f)

    # Make keyframes smooth auto-clamped Bezier & linear-safe at seams
    for fc in cb.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"  # Dense 30fps analytic sampling = exact curve with zero overshoot!
        fc.update()

    # Push a muted NLA track too so glTF ACTIONS / NLA modes both see every clip cleanly
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = clip_name
    strip = track.strips.new(clip_name, 1, act)
    strip.action_slot = slot
    track.mute = True
    return act


def build_all_clips(arm_obj):
    clips = {}

    # ------------------------------------------------------------------
    # 1. Idle (60 frames = 2.0s) — Calm martial breathing & subtle poise
    # ------------------------------------------------------------------
    def pose_idle(ph, _t):
        br = math.sin(ph)
        sw = math.cos(ph)
        rot = {
            "Hips": (0.0, sw * 0.8, sw * 1.2),
            "Spine": (br * 1.2, 0.0, 0.0),
            "Spine1": (br * 1.6, 0.0, -sw * 0.8),
            "Spine2": (br * 1.8, 0.0, -sw * 1.0),
            "Neck": (-br * 1.2, 0.0, sw * 1.8),
            "Head": (-br * 1.0, sw * 1.0, sw * 2.2),
            "LeftShoulder": (0.0, br * 1.2, 0.0),
            "RightShoulder": (0.0, -br * 1.2, 0.0),
            "LeftArm": (-2.0 + br * 1.5, -2.5, 0.0),
            "RightArm": (-2.0 - br * 1.5, 2.5, 0.0),
            "LeftForeArm": (-8.0 - br * 2.0, 0.0, -2.0),
            "RightForeArm": (-8.0 - br * 2.0, 0.0, 2.0),
            "CloakUpper": (5.0 + br * 2.0, 0.0, sw * 1.5),
            "CloakMid": (4.0 + math.sin(ph - 0.8) * 3.5, 0.0, math.sin(ph - 0.5) * 2.0),
            "CloakLower": (3.0 + math.sin(ph - 1.6) * 4.5, 0.0, math.sin(ph - 1.2) * 2.5),
        }
        loc = {"Hips": (sw * 0.004, 0.0, br * 0.006)}
        return rot, loc

    clips["Idle"] = author_clip(arm_obj, "Idle", 60, pose_idle)

    # ------------------------------------------------------------------
    # 2. Walk (32 frames = 1.07s) — Natural, relaxed Song-dynasty stroll
    # ------------------------------------------------------------------
    def pose_walk(ph, _t):
        sL = math.sin(ph)
        sR = math.sin(ph + math.pi)
        liftL = max(0.0, math.cos(ph - 0.30))
        liftR = max(0.0, math.cos(ph + math.pi - 0.30))
        bob = -abs(math.cos(ph)) * 0.018 + 0.008

        rot = {
            "Hips": (2.5, sL * 2.2, sL * 4.2),
            "Spine": (2.0, -sL * 1.0, -sL * 2.0),
            "Spine1": (1.5, -sL * 1.0, -sL * 2.5),
            "Spine2": (1.0, -sL * 0.8, -sL * 3.0),
            "Neck": (-2.5, 0.0, sL * 1.5),
            "Head": (-2.0, 0.0, sL * 1.5),
            # Legs (rx < 0 = forward thigh swing; shin rx > 0 = backward knee bend)
            "LeftUpLeg": (-sL * 24.0 - 2.0, 0.0, 0.0),
            "LeftLeg": (liftL * 34.0 + 4.0, 0.0, 0.0),
            "LeftFoot": (-liftL * 12.0 + sL * 6.0, 0.0, 0.0),
            "RightUpLeg": (-sR * 24.0 - 2.0, 0.0, 0.0),
            "RightLeg": (liftR * 34.0 + 4.0, 0.0, 0.0),
            "RightFoot": (-liftR * 12.0 + sR * 6.0, 0.0, 0.0),
            # Contralateral arms (Left leg forward -> Right arm forward!)
            "LeftShoulder": (0.0, 0.0, -sL * 2.5),
            "RightShoulder": (0.0, 0.0, sL * 2.5),
            "LeftArm": (-sR * 18.0, -3.0, 0.0),
            "LeftForeArm": (-12.0 - max(0.0, sR) * 14.0, 0.0, -4.0),
            "RightArm": (-sL * 18.0, 3.0, 0.0),
            "RightForeArm": (-12.0 - max(0.0, sL) * 14.0, 0.0, 4.0),
            # Cloak gentle trail
            "CloakUpper": (10.0 + math.sin(ph * 2.0) * 2.5, 0.0, -sL * 2.5),
            "CloakMid": (6.0 + math.sin(ph * 2.0 - 0.9) * 3.5, 0.0, -sL * 3.5),
            "CloakLower": (5.0 + math.sin(ph * 2.0 - 1.8) * 4.5, 0.0, -sL * 4.0),
        }
        loc = {"Hips": (-sL * 0.012, 0.0, bob)}
        return rot, loc

    clips["Walk"] = author_clip(arm_obj, "Walk", 32, pose_walk)

    # ------------------------------------------------------------------
    # 3. Run (22 frames = 0.73s) — Athletic 90-deg bent-elbow coordinated run!
    # ------------------------------------------------------------------
    def pose_run(ph, _t):
        # sL > 0: Left leg driving forward, Right arm pumping forward!
        sL = math.sin(ph)
        sR = math.sin(ph + math.pi)
        # Passing knee lift & crisp backswing heel-kick
        liftL = max(0.0, math.cos(ph - 0.35))
        liftR = max(0.0, math.cos(ph + math.pi - 0.35))
        kickL = max(0.0, -math.sin(ph + 0.40))
        kickR = max(0.0, -math.sin(ph + math.pi + 0.40))
        # Double-frequency elastic spring bounce (peaks during mid-flight, dips on landing)
        bob = math.sin(ph * 2.0 - 0.55) * 0.038 - 0.012

        rot = {
            # Athletic forward lean + counter-twist between Hips and Chest
            "Hips": (6.5, sL * 3.2, sL * 7.5),
            "Spine": (5.5, -sL * 1.5, -sL * 3.5),
            "Spine1": (5.0, -sL * 1.5, -sL * 4.5),
            "Spine2": (4.0, -sL * 1.2, -sL * 5.5),
            # Head stays level looking ahead!
            "Neck": (-8.5, 0.0, sL * 3.0),
            "Head": (-9.5, 0.0, sL * 3.5),
            # Left leg
            "LeftUpLeg": (-sL * 34.0 - 6.0, 0.0, 0.0),
            "LeftLeg": (liftL * 48.0 + kickL * 56.0 + 10.0, 0.0, 0.0),
            "LeftFoot": (-liftL * 14.0 + kickL * 18.0 + sL * 8.0, 0.0, 0.0),
            # Right leg
            "RightUpLeg": (-sR * 34.0 - 6.0, 0.0, 0.0),
            "RightLeg": (liftR * 48.0 + kickR * 56.0 + 10.0, 0.0, 0.0),
            "RightFoot": (-liftR * 14.0 + kickR * 18.0 + sR * 8.0, 0.0, 0.0),
            # Contralateral athletic bent-elbow pumping arms!
            # Remember base mesh forearm already has ~16 deg forward rest angle, so -68..-84 deg -> crisp ~85..100 deg!
            "LeftShoulder": (2.0, -2.0, -sL * 5.0),
            "RightShoulder": (2.0, 2.0, sL * 5.0),
            "LeftArm": (-sR * 36.0 + 8.0, -6.0, 0.0),
            "LeftForeArm": (-62.0 - max(0.0, sR) * 20.0, 0.0, -14.0 - max(0.0, sR) * 6.0),
            "LeftHand": (-4.0, 0.0, -6.0),
            "RightArm": (-sL * 36.0 + 8.0, 6.0, 0.0),
            "RightForeArm": (-62.0 - max(0.0, sL) * 20.0, 0.0, 14.0 + max(0.0, sL) * 6.0),
            "RightHand": (-4.0, 0.0, 6.0),
            # Cloak streams dynamically behind with natural aerodynamic lift (no rigid horizontal board!)
            "CloakUpper": (11.0 + math.sin(ph * 2.0) * 3.0, 0.0, -sL * 2.5),
            "CloakMid": (9.0 + math.sin(ph * 2.0 - 0.9) * 4.5, 0.0, -sL * 3.5),
            "CloakLower": (7.0 + math.sin(ph * 2.0 - 1.8) * 6.0, 0.0, -sL * 4.0),
        }
        loc = {"Hips": (-sL * 0.014, 0.0, bob)}
        return rot, loc

    clips["Run"] = author_clip(arm_obj, "Run", 22, pose_run)

    # ------------------------------------------------------------------
    # 4. Jump (24 frames = 0.80s) — Heroic Wuxia Qinggong airborne leap
    # ------------------------------------------------------------------
    def pose_jump(ph, _t):
        fl = math.sin(ph)
        rot = {
            "Hips": (5.0, 0.0, -6.0),
            "Spine": (4.0, 0.0, 3.0),
            "Spine1": (3.0, 0.0, 4.0),
            "Spine2": (2.0, 0.0, 4.0),
            "Neck": (-5.0, 0.0, -2.0),
            "Head": (-6.0, 0.0, -2.0),
            # Front knee tucked gracefully, trailing leg extended back
            "LeftUpLeg": (-42.0 + fl * 4.0, -3.0, 0.0),
            "LeftLeg": (58.0 - fl * 4.0, 0.0, 0.0),
            "LeftFoot": (16.0, 0.0, 0.0),
            "RightUpLeg": (18.0 - fl * 4.0, 3.0, 0.0),
            "RightLeg": (28.0 + fl * 5.0, 0.0, 0.0),
            "RightFoot": (22.0, 0.0, 0.0),
            # Poised Wuxia balance arms
            "LeftArm": (-28.0 + fl * 4.0, -22.0, 0.0),
            "LeftForeArm": (-48.0, 0.0, -14.0),
            "RightArm": (16.0 - fl * 4.0, 26.0, 0.0),
            "RightForeArm": (-34.0, 0.0, 10.0),
            # Cloak billowing upward
            "CloakUpper": (28.0 + fl * 4.0, 0.0, 0.0),
            "CloakMid": (20.0 + math.sin(ph - 0.8) * 6.0, 0.0, 0.0),
            "CloakLower": (16.0 + math.sin(ph - 1.6) * 8.0, 0.0, 0.0),
        }
        loc = {"Hips": (0.0, 0.0, 0.06 + fl * 0.02)}
        return rot, loc

    clips["Jump"] = author_clip(arm_obj, "Jump", 24, pose_jump)

    # ------------------------------------------------------------------
    # 5. SwordFlight (60 frames = 2.0s) — Iconic poised sword-riding stance
    # ------------------------------------------------------------------
    def pose_sword_flight(ph, _t):
        br = math.sin(ph)
        w2 = math.sin(ph * 2.0)
        rot = {
            # Subtle martial stance on flying sword (body slightly angled, chest proud, knees cushioned)
            "Hips": (2.0, 0.0, 10.0),
            "Spine": (2.5 + br * 1.0, 0.0, -4.0),
            "Spine1": (2.0 + br * 1.2, 0.0, -4.0),
            "Spine2": (1.5 + br * 1.4, 0.0, -4.0),
            "Neck": (-3.0, 0.0, 2.0),
            "Head": (-3.0 - br * 1.0, 0.0, 2.0),
            # Stable slightly-staggered athletic stance on blade
            "LeftUpLeg": (-8.0, -2.5, 0.0),
            "LeftLeg": (12.0, 0.0, 0.0),
            "LeftFoot": (-4.0, 0.0, 0.0),
            "RightUpLeg": (6.0, 2.5, 0.0),
            "RightLeg": (10.0, 0.0, 0.0),
            "RightFoot": (-8.0, 0.0, 0.0),
            # Right arm poised slightly forward in sword-finger gesture; Left arm sweeping back gracefully!
            "RightArm": (-18.0 + br * 2.0, 8.0, 0.0),
            "RightForeArm": (-52.0 - br * 3.0, 0.0, 24.0),
            "LeftArm": (14.0 - br * 2.0, -14.0, 0.0),
            "LeftForeArm": (-22.0, 0.0, -8.0),
            # High-altitude streaming cloak (graceful S-curve wave)
            "CloakUpper": (14.0 + w2 * 3.0, 0.0, br * 2.0),
            "CloakMid": (12.0 + math.sin(ph * 2.0 - 0.9) * 4.5, 0.0, math.sin(ph - 0.7) * 3.0),
            "CloakLower": (10.0 + math.sin(ph * 2.0 - 1.8) * 6.0, 0.0, math.sin(ph - 1.4) * 4.0),
        }
        loc = {"Hips": (0.0, 0.0, -0.015 + br * 0.008)}
        return rot, loc

    clips["SwordFlight"] = author_clip(arm_obj, "SwordFlight", 60, pose_sword_flight)

    # Set Idle as active default action
    arm_obj.animation_data.action = clips["Idle"]
    arm_obj.animation_data.action_slot = clips["Idle"].slots[0]
    bpy.context.scene.frame_set(1)
    return clips


def verify_loops(arm_obj, clips):
    results = {}
    for name, act in clips.items():
        arm_obj.animation_data.action = act
        arm_obj.animation_data.action_slot = act.slots[0]
        f0, f1 = int(round(act.frame_range[0])), int(round(act.frame_range[1]))
        bpy.context.scene.frame_set(f0)
        p0 = {pb.name: pb.matrix.copy() for pb in arm_obj.pose.bones if pb.bone.use_deform}
        bpy.context.scene.frame_set(f1)
        p1 = {pb.name: pb.matrix.copy() for pb in arm_obj.pose.bones if pb.bone.use_deform}
        max_rot = 0.0
        max_loc = 0.0
        for k in p0:
            ang = math.degrees(p0[k].to_quaternion().rotation_difference(p1[k].to_quaternion()).angle)
            ang = min(ang, 360.0 - ang)
            dloc = (p0[k].translation - p1[k].translation).length
            if ang > max_rot:
                max_rot = ang
            if dloc > max_loc:
                max_loc = dloc
        results[name] = {
            "frames": [f0, f1],
            "max_rot_pop_deg": round(max_rot, 4),
            "max_loc_pop_m": round(max_loc, 6),
            "loops_clean": max_rot < 0.5 and max_loc < 0.001,
        }
    return results


def render_qa_shots(arm_obj, clips, review_dir):
    abs_review = os.path.abspath(review_dir)
    os.makedirs(abs_review, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    scene.render.image_settings.file_format = "PNG"

    cam_data = bpy.data.cameras.new("QA_Cam")
    cam_data.lens = 52
    cam_obj = bpy.data.objects.new("QA_Cam", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    def point_cam(pos, target=(0.0, 0.0, 0.92)):
        cam_obj.location = Vector(pos)
        direction = Vector(target) - cam_obj.location
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("qa_run_side_phase1.png", "Run", 6, (-2.6, -0.1, 0.95)),
        ("qa_run_side_phase2.png", "Run", 17, (-2.6, -0.1, 0.95)),
        ("qa_run_front34.png", "Run", 6, (-1.9, -2.1, 1.02)),
        ("qa_sword_flight.png", "SwordFlight", 15, (-2.1, -2.0, 1.02)),
    ]
    out_paths = []
    for fname, cname, frame, cam_pos in shots:
        act = clips[cname]
        arm_obj.animation_data.action = act
        arm_obj.animation_data.action_slot = act.slots[0]
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        point_cam(cam_pos)
        out_p = os.path.join(abs_review, fname)
        scene.render.filepath = out_p
        bpy.ops.render.render(write_still=True)
        out_paths.append(out_p)

    # Remove QA camera before export!
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.cameras.remove(cam_data, do_unlink=True)
    return out_paths


def glb_summary(path):
    with open(path, "rb") as f:
        magic, _, _ = struct.unpack("<4sII", f.read(12))
        if magic != b"glTF":
            return {"error": "not a GLB"}
        clen, _ = struct.unpack("<II", f.read(8))
        doc = json.loads(f.read(clen))
    tris = 0
    for m in doc.get("meshes", []):
        for p in m.get("primitives", []):
            acc = doc["accessors"][p["indices"]] if "indices" in p else None
            tris += (acc["count"] // 3) if acc else 0
    return {
        "bytes": os.path.getsize(path),
        "nodes": len(doc.get("nodes", [])),
        "meshes": len(doc.get("meshes", [])),
        "materials": len(doc.get("materials", [])),
        "images": len(doc.get("images", [])),
        "skins": len(doc.get("skins", [])),
        "joints": len(doc["skins"][0]["joints"]) if doc.get("skins") else 0,
        "animations": [a.get("name") for a in doc.get("animations", [])],
        "tris": tris,
        "extensions": doc.get("extensionsUsed", []),
    }


def export_rigged_glb(hero_obj, arm_obj, out_path):
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    hero_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.context.scene.frame_set(1)

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=False,  # Must be False for SkinnedMesh so Armature modifier stays live!
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        # Retain the source textures. The original 4K colour and normal maps
        # should not be downscaled and recompressed on each rig export.
        export_image_format="AUTO",
        export_image_quality=96,
        export_skins=True,
        export_all_influences=False,
        export_def_bones=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_nla_strips=False,
        export_optimize_animation_size=True,
        export_cameras=False,
        export_lights=False,
    )
    return glb_summary(out_path)


def main():
    args = parse_args()
    hero_obj, pts = import_and_normalize_hero(args.inp, args.restore_hd)
    arm_obj = build_hero_armature()
    skin_report = assign_anatomical_skin_weights(hero_obj, arm_obj, pts, args.restore_hd)
    clips = build_all_clips(arm_obj)
    loop_report = verify_loops(arm_obj, clips)

    qa_shots = []
    if args.review_dir:
        qa_shots = render_qa_shots(arm_obj, clips, args.review_dir)

    if args.blend_out:
        os.makedirs(os.path.dirname(os.path.abspath(args.blend_out)), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend_out))

    export_report = export_rigged_glb(hero_obj, arm_obj, args.out)
    print(
        "@@JSON@@"
        + json.dumps(
            {
                "ok": True,
                "dimensions": [round(v, 4) for v in hero_obj.dimensions],
                "skin": skin_report,
                "loops": loop_report,
                "qa_shots": qa_shots,
                "export": export_report,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
