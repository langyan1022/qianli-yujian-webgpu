import bpy, os, math, json
import numpy as np

EXPORT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'humans'))
with open(os.path.join(EXPORT_DIR, "manifest.json"), "r", encoding="utf-8") as _mf:
    IDS = list(json.load(_mf)["humans"].keys())

all_ok = True
report = {}

for hid in IDS:
    glb = os.path.join(EXPORT_DIR, f"{hid}.glb")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.ops.import_scene.gltf(filepath=glb)

    arms = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']
    assert len(arms) == 1, f"{hid}: expected 1 armature, got {len(arms)}"
    arm = arms[0]
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith("Icosphere")]
    assert len(meshes) == 1, f"{hid}: expected 1 skinned mesh, got {[o.name for o in meshes]}"
    m = meshes[0]
    me = m.data

    # 1. Vertices, NaN, Grounding, Height
    coords = np.array([v.co[:] for v in me.vertices], dtype=np.float32)
    nan_count = int(np.isnan(coords).sum() + np.isinf(coords).sum())
    min_z = float(coords[:, 2].min())
    max_z = float(coords[:, 2].max())
    tris = sum(len(p.vertices) - 2 for p in me.polygons)

    # 2. Skin Weights audit (every vertex weighted, <=4 groups, sum ~ 1.0)
    zero_w = 0
    over4 = 0
    bad_sum = 0
    for v in me.vertices:
        ws = [g.weight for g in v.groups if g.weight > 1e-5]
        if not ws:
            zero_w += 1
        if len(ws) > 4:
            over4 += 1
        if abs(sum(ws) - 1.0) > 0.02:
            bad_sum += 1

    # 3. UVs, Vertex Colors, Embedded Images (verify non-black pixels!)
    has_uv = len(me.uv_layers) >= 1
    has_vcol = len(me.color_attributes) >= 1
    img_stats = {}
    for im in bpy.data.images:
        if im.size[0] == 0:
            continue
        px = np.empty(im.size[0] * im.size[1] * 4, dtype=np.float32)
        im.pixels.foreach_get(px)
        rgb = px.reshape((-1, 4))[:, :3]
        img_stats[im.name] = {"size": list(im.size), "mean": round(float(rgb.mean()), 4), "max": round(float(rgb.max()), 4)}

    # 4. Animations + Loop-seam pop check (first frame vs last frame across all pose bones!)
    act_names = sorted([a.name for a in bpy.data.actions])
    loop_pops = {}
    for act in bpy.data.actions:
        arm.animation_data.action = act
        if act.slots:
            arm.animation_data.action_slot = act.slots[0]
        f0, f1 = int(round(act.frame_range[0])), int(round(act.frame_range[1]))
        bpy.context.scene.frame_set(f0)
        q0 = {pb.name: pb.matrix_basis.to_quaternion().copy() for pb in arm.pose.bones}
        bpy.context.scene.frame_set(f1)
        max_deg = 0.0
        for pb in arm.pose.bones:
            ang = math.degrees(q0[pb.name].rotation_difference(pb.matrix_basis.to_quaternion()).angle)
            if ang > max_deg:
                max_deg = ang
        loop_pops[act.name] = {"frames": [f0, f1], "maxSeamDeg": round(max_deg, 3)}

    ok = (
        nan_count == 0
        and abs(min_z) < 0.015
        and 1.05 <= max_z <= 2.05
        and zero_w == 0
        and over4 == 0
        and bad_sum == 0
        and has_uv
        and has_vcol
        and len(img_stats) >= 3
        and all(v["max"] > 0.25 for v in img_stats.values())
        and "Walk" in act_names
        and "Idle" in act_names
        and all(v["maxSeamDeg"] < 0.5 for v in loop_pops.values())
    )
    if not ok:
        all_ok = False
    report[hid] = {
        "ok": ok,
        "tris": tris,
        "bones": len(arm.data.bones),
        "minZ": round(min_z, 4),
        "maxZ": round(max_z, 4),
        "nanVerts": nan_count,
        "zeroWeightVerts": zero_w,
        "over4WeightVerts": over4,
        "badWeightSumVerts": bad_sum,
        "hasUV": has_uv,
        "hasVCol": has_vcol,
        "images": img_stats,
        "actions": loop_pops,
    }

print(json.dumps(report, indent=2))
print("BLENDER_GLB_QA_ALL_PASS" if all_ok else "BLENDER_GLB_QA_FAILED")
assert all_ok, "QA FAILED"
