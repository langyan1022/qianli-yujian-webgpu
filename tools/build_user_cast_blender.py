import bpy, bmesh, os, sys, json, math
import numpy as np
from mathutils import Vector, Euler, Quaternion

# ============================================================================
# Northern Song Dynasty Multi-Age / Multi-Gender Sculpted Character Factory
# (Blender 5.2)
# ----------------------------------------------------------------------------
# Batch-converts 8 curated high-res sculpted user GLBs (~70MB / 1.5M tris each)
# into sleek game-ready rigged WebGPU assets (~550KB / 12k tris LOD0 + ~160KB /
# 1.9k tris LOD1, 20-bone humanoid armature, Walk & Idle 30fps 0.0-deg loop
# clips, 1024x1024 unified PBR atlas with Q1 selective cloth tinting!):
#   1. song-lady         <- m09_355ee719 (Youth Female - Celadon Beizi & Skirt)
#   2. song-lady-cloak   <- cand2_7f2b96ee (Noble Female - White Fur Cloak & Teal Hanfu)
#   3. song-woman        <- m11_102e3634 (Adult Female - Commoner Hemp Dress)
#   4. song-elder-woman  <- m14_47d92593 (Elder Female - Song Grandmother)
#   5. song-merchant     <- m01_74c2ff5f (Middle-Aged Male - Merchant / Shopkeeper)
#   6. song-patrol       <- m07_5b0265a9 (Youth Male - Patrol Warrior / Guard)
#   7. song-boy          <- m04_ad1ad877 (Boy Child - Red-Ribbon Song Youth)
#   8. song-girl         <- m03_f4bf0472 (Girl Child - Pink-Top Pleated Skirt Girl)
# ============================================================================

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EXPORT_DIR = os.path.join(REPO_ROOT, 'public', 'assets', 'humans')
REVIEW_DIR = r"C:\Users\dingb\.gemini\antigravity\brain\d8558ef4-054d-4dfc-a365-5468956ef96d\scratch\cast8_review"
TEX_TMP = os.path.join(REVIEW_DIR, "tex_tmp")
os.makedirs(EXPORT_DIR, exist_ok=True)
os.makedirs(REVIEW_DIR, exist_ok=True)
os.makedirs(TEX_TMP, exist_ok=True)

ATLAS_SIZE = 1024

CAST = [
    {
        "id": "song-lady",
        "name": "SK_SongLady",
        "src": r"d:\Downloads\355ee719246ece87b40e56b7667e8d04.glb",
        "height": 1.64,
        "target_tris": 12800,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "cyan_beizi",
        "skin_rough": 0.50,
        "cloth_rough": 0.62,
        "fix_forehead": True,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 1.5,
        "arm_x_frac": 0.42,
    },
    {
        "id": "song-lady-cloak",
        "name": "SK_SongLadyCloak",
        "src": r"d:\Downloads\7f2b96ee49afdaeede04c958cb04dc63.glb",
        "height": 1.66,
        "target_tris": 12800,
        "skirt": True,
        "gait": "cloak",
        "tint_rule": "teal_dress",
        "skin_rough": 0.50,
        "cloth_rough": 0.76,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": True,
        "adduct_deg": 4.8,
        "arm_x_frac": 0.34,
    },
    {
        "id": "song-woman",
        "name": "SK_SongWoman",
        "src": r"d:\Downloads\102e36340cd9e02bf2a115b12cdb6eff.glb",
        "height": 1.62,
        "target_tris": 12200,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "upper_garment",
        "skin_rough": 0.52,
        "cloth_rough": 0.80,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 1.8,
        "arm_x_frac": 0.42,
    },
    {
        "id": "song-elder-woman",
        "name": "SK_SongElderWoman",
        "src": r"d:\Downloads\47d92593bc547212928594d2bbd34b80.glb",
        "height": 1.58,
        "target_tris": 12400,
        "skirt": True,
        "gait": "elder",
        "tint_rule": "green_jacket",
        "skin_rough": 0.56,
        "cloth_rough": 0.74,
        "fix_forehead": True,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 1.5,
        "arm_x_frac": 0.42,
    },
    {
        "id": "song-merchant",
        "name": "SK_SongMerchant",
        "src": r"d:\Downloads\74c2ff5fc81743460d38479bf898a24d.glb",
        "height": 1.72,
        "target_tris": 12400,
        "skirt": True,
        "gait": "merchant",
        "tint_rule": "outer_vest_robe",
        "skin_rough": 0.54,
        "cloth_rough": 0.76,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.0,
        "arm_x_frac": 0.42,
    },
    {
        "id": "song-patrol",
        "name": "SK_SongPatrol",
        "src": r"d:\Downloads\5b0265a9f5d78f480f44db151ed6af5a.glb",
        "height": 1.79,
        "target_tris": 12600,
        "skirt": False,
        "gait": "patrol",
        "tint_rule": "indigo_tunic",
        "skin_rough": 0.52,
        "cloth_rough": 0.68,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 2.0,
        "arm_x_frac": 0.42,
    },
    {
        "id": "song-boy",
        "name": "SK_SongBoy",
        "src": r"d:\Downloads\ad1ad877458390a75d6a7d6002eb2264.glb",
        "height": 1.30,
        "target_tris": 11600,
        "skirt": False,
        "gait": "child",
        "tint_rule": "cyan_tunic",
        "skin_rough": 0.48,
        "cloth_rough": 0.74,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.0,
        "arm_x_frac": 0.42,
    },
    {
        "id": "song-girl",
        "name": "SK_SongGirl",
        "src": r"d:\Downloads\f4bf04729f53ee39f5a317561e2148a7.glb",
        "height": 1.12,
        "target_tris": 11600,
        "skirt": True,
        "gait": "child",
        "tint_rule": "pink_top",
        "skin_rough": 0.48,
        "cloth_rough": 0.72,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.0,
        "arm_x_frac": 0.42,
    },
]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_and_normalize_hp(cfg):
    bpy.ops.import_scene.gltf(filepath=cfg["src"])
    obj = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    me = obj.data
    nv = len(me.vertices)
    coords = np.empty(nv * 3, dtype=np.float32)
    me.vertices.foreach_get("co", coords)
    coords = coords.reshape((-1, 3))

    H = cfg["height"]
    cx = 0.5 * (coords[:, 0].min() + coords[:, 0].max())
    cy = 0.5 * (coords[:, 1].min() + coords[:, 1].max())
    minz = coords[:, 2].min()
    maxz = coords[:, 2].max()
    sc = H / max(0.1, float(maxz - minz))

    coords[:, 0] = (coords[:, 0] - cx) * sc
    coords[:, 1] = (coords[:, 1] - cy) * sc
    coords[:, 2] = (coords[:, 2] - minz) * sc
    me.vertices.foreach_set("co", coords.ravel())
    me.update()

    # Auto-detect exact neck Z (narrowest X width in upper-torso band; children have proportionally larger heads!)
    is_child = cfg["gait"] == "child"
    z_lo_f = 0.66 if cfg["id"] == "song-girl" else (0.72 if is_child else 0.76)
    z_hi_f = 0.80 if cfg["id"] == "song-girl" else (0.83 if is_child else 0.86)
    best_w, neck_z = 999.0, H * (0.74 if is_child else 0.81)
    for z in np.linspace(H * z_lo_f, H * z_hi_f, 36):
        m = np.abs(coords[:, 2] - z) < 0.008
        if m.any():
            w = float(coords[m, 0].max() - coords[m, 0].min())
            if w < best_w:
                best_w = w
                neck_z = float(z)

    head_h = H - neck_z
    chin_z = neck_z + head_h * 0.16
    eye_z = neck_z + head_h * 0.48
    crown_z = H - head_h * 0.16

    eye_m = (np.abs(coords[:, 2] - eye_z) < 0.025) & (np.abs(coords[:, 0]) < 0.12)
    head_cy = 0.5 * (float(coords[eye_m, 1].min()) + float(coords[eye_m, 1].max())) if eye_m.any() else 0.0

    # Measure total width at elbow/hip height for exact automatic arm placement!
    mid_m = (coords[:, 2] > H * 0.45) & (coords[:, 2] < H * 0.62)
    half_span_x = float(np.abs(coords[mid_m, 0]).max()) if mid_m.any() else 0.25
    sh_m = (coords[:, 2] > neck_z - H * 0.09) & (coords[:, 2] < neck_z - H * 0.02)
    sh_half_x = float(np.percentile(np.abs(coords[sh_m, 0]), 92)) if sh_m.any() else 0.18

    # Extract 1024x1024 baseColor copy for semantic cloth segmentation
    albedo_1024 = None
    for im in bpy.data.images:
        nm = im.name.lower()
        if "normal" not in nm and "rough" not in nm and "metal" not in nm and im.size[0] > 0:
            cp = im.copy()
            cp.scale(1024, 1024)
            px = np.empty(1024 * 1024 * 4, dtype=np.float32)
            cp.pixels.foreach_get(px)
            albedo_1024 = px.reshape((1024, 1024, 4))[:, :, :3].copy()
            bpy.data.images.remove(cp)
            break

    lm = {
        "H": H,
        "neck_z": float(neck_z),
        "chin_z": float(chin_z),
        "eye_z": float(eye_z),
        "crown_z": float(crown_z),
        "head_cy": float(head_cy),
        "half_span_x": float(half_span_x),
        "sh_half_x": float(sh_half_x),
        "neck_w": float(best_w),
    }
    print(f"[{cfg['id']}] H={H:.2f}, neck_z={neck_z:.3f} (w={best_w:.3f}), eye_z={eye_z:.3f}, sh_x={sh_half_x:.3f}, span_x={half_span_x:.3f}")
    return obj, lm, albedo_1024


def sample_albedo_verts(obj, albedo_1024):
    me = obj.data
    uv_v = np.zeros((len(me.vertices), 2), dtype=np.float32)
    if me.uv_layers:
        uv_l = me.uv_layers.active.data
        for poly in me.polygons:
            for li in poly.loop_indices:
                vi = me.loops[li].vertex_index
                uv_v[vi, 0] = uv_l[li].uv.x
                uv_v[vi, 1] = uv_l[li].uv.y
    px = np.clip((uv_v[:, 0] * 1023.0).astype(np.int32), 0, 1023)
    py = np.clip((uv_v[:, 1] * 1023.0).astype(np.int32), 0, 1023)
    return albedo_1024[py, px]


def build_clean_lowpoly(hp_obj, lm, cfg):
    lp = hp_obj.copy()
    lp.data = hp_obj.data.copy()
    lp.name = cfg["name"]
    lp.data.name = cfg["name"] + "_Mesh"
    bpy.context.scene.collection.objects.link(lp)

    bpy.context.view_layer.objects.active = lp
    bpy.ops.object.select_all(action='DESELECT')
    lp.select_set(True)

    wm = lp.modifiers.new("WeldSeams", 'WELD')
    wm.merge_threshold = 0.00025
    bpy.ops.object.modifier_apply(modifier=wm.name)

    dec1 = lp.modifiers.new("PreDec", 'DECIMATE')
    dec1.ratio = 0.036
    bpy.ops.object.modifier_apply(modifier=dec1.name)

    bm = bmesh.new()
    bm.from_mesh(lp.data)
    bm.verts.ensure_lookup_table()

    # Optional sub-ear dangling spike cleanup (cand2 cloak lady)
    if cfg.get("snip_subear"):
        neck_z, chin_z = lm["neck_z"], lm["chin_z"]
        del_v = [v for v in bm.verts if abs(v.co.x) > 0.068 and (neck_z + 0.010) < v.co.z < (chin_z + 0.032) and v.co.y < 0.015]
        if del_v:
            bmesh.ops.delete(bm, geom=del_v, context='VERTS')

    # Keep only main connected body component (removes any floating stray dust!)
    bm.verts.ensure_lookup_table()
    visited = set()
    comps = []
    for v in bm.verts:
        if v.index in visited:
            continue
        stack = [v]
        comp = []
        visited.add(v.index)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for e in cur.link_edges:
                nb = e.other_vert(cur)
                if nb.index not in visited:
                    visited.add(nb.index)
                    stack.append(nb)
        comps.append(comp)
    comps.sort(key=len, reverse=True)
    if len(comps) > 1:
        bmesh.ops.delete(bm, geom=[v for c in comps[1:] for v in c], context='VERTS')

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(lp.data)
    bm.free()
    lp.data.update()

    # Face- & Hand-Preserving Adaptive Decimation (~12.4k tris total, keeping ~3.6k tris on head/face!)
    neck_z = lm["neck_z"]
    H = lm["H"]
    vg = lp.vertex_groups.new(name="BodyDec")
    for v in lp.data.vertices:
        if v.co.z >= neck_z - 0.015:
            vg.add([v.index], 0.16, 'REPLACE')
        elif abs(v.co.x) > lm["sh_half_x"] * 0.85 and H * 0.36 < v.co.z < H * 0.56:
            vg.add([v.index], 0.30, 'REPLACE')
        else:
            vg.add([v.index], 1.0, 'REPLACE')

    cur_tris = sum(len(p.vertices) - 2 for p in lp.data.polygons)
    if cur_tris > cfg["target_tris"]:
        dec2 = lp.modifiers.new("GameDec", 'DECIMATE')
        dec2.ratio = max(0.16, cfg["target_tris"] / float(cur_tris))
        dec2.vertex_group = "BodyDec"
        dec2.vertex_group_factor = 1.0
        bpy.ops.object.modifier_apply(modifier=dec2.name)
    lp.vertex_groups.clear()

    lp.data.polygons.foreach_set("use_smooth", [True] * len(lp.data.polygons))
    lp.data.validate(verbose=False)
    lp.data.update()
    print(f"[{cfg['id']}] Clean LP: verts={len(lp.data.vertices)}, tris={sum(len(p.vertices)-2 for p in lp.data.polygons)}")
    return lp


def classify_and_build_uvs(lp_obj, lm, albedo_1024, cfg):
    """3-Zone Semantic UV Packing matching WebGPU TSL Q1 selective cloth tinting:
      - Q0 [0.015..0.485, 0.015..0.485]: Single-island zero-seam portrait Head & Hair
      - Q1 [0.515..0.985, 0.015..0.485]: Dynamically Tintable Primary Song Garment
      - Q2+Q3 [0.015..0.985, 0.515..0.985]: Untinted Skin/Hands, Inner Dress, Trousers, Leather, Boots, Fur Cloak!
    """
    me = lp_obj.data
    v_rgb = sample_albedo_verts(lp_obj, albedo_1024)
    neck_z = lm["neck_z"]
    H = lm["H"]
    head_cy = lm["head_cy"]
    rule = cfg["tint_rule"]
    waist_z = H * (0.52 if cfg["gait"] == "child" else 0.58)

    poly_zone = np.full(len(me.polygons), 2, dtype=np.int32)
    for pi, poly in enumerate(me.polygons):
        c = poly.center
        if c.z >= neck_z - 0.010:
            poly_zone[pi] = 0
            continue
        vs = [me.vertices[vi].index for vi in poly.vertices]
        rgb = v_rgb[vs].mean(axis=0)
        r, g, b = float(rgb[0]), float(rgb[1]), float(rgb[2])
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        # Never tint hands (warm skin near lower arms/sides!)
        is_hand_skin = (r > b + 0.06) and (r > 0.45) and (g > 0.32) and (c.z > H * 0.34) and (c.z < H * 0.58) and (abs(c.x) > lm["sh_half_x"] * 0.72)
        if is_hand_skin:
            continue

        if rule == "cyan_beizi":
            # m09: cyan outer beizi (B > R + 0.02, G > R + 0.01)
            if (g > r + 0.012) and (b > r + 0.015) and (lum > 0.20):
                poly_zone[pi] = 1
        elif rule == "teal_dress":
            # cand2: deep teal inner hanfu
            if (b > r + 0.040) and (lum < 0.62):
                poly_zone[pi] = 1
        elif rule == "upper_garment":
            # m11 commoner woman: upper cross-collar blouse (above waist_z)
            if c.z >= waist_z - 0.03 and lum > 0.18:
                poly_zone[pi] = 1
        elif rule == "green_jacket":
            # m14 elder woman: dark-green Song jacket (G >= R and G > B + 0.01, above knee/hip)
            if (g >= r - 0.005) and (g > b + 0.008) and (c.z > H * 0.42):
                poly_zone[pi] = 1
        elif rule == "outer_vest_robe":
            # m01 merchant: brown robe + vest (not black belt/cap, not skin hands, not white inner collar!)
            if (lum < 0.52) and (lum > 0.10) and (c.z > 0.08):
                poly_zone[pi] = 1
        elif rule == "indigo_tunic":
            # m07 patrol warrior: indigo/teal belted tunic (B > R + 0.025, above boots/pants z > H*0.24, not black leather belt/bracers!)
            if (b > r + 0.025) and (lum > 0.11) and (c.z > H * 0.24):
                poly_zone[pi] = 1
        elif rule == "cyan_tunic":
            # m04 boy: celadon top tunic (G > R + 0.015, c.z > H*0.42)
            if (g > r + 0.015) and (b > r + 0.010) and (c.z > H * 0.40):
                poly_zone[pi] = 1
        elif rule == "pink_top":
            # m03 girl: soft pink top blouse (above waist_z, R > G + 0.02)
            if (c.z > H * 0.50) and (r > g + 0.020) and (lum > 0.35):
                poly_zone[pi] = 1

    print(f"[{cfg['id']}] UV zones: Q0_head={(poly_zone==0).sum()}, Q1_tint={(poly_zone==1).sum()}, Q23_body={(poly_zone==2).sum()}")

    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name="UVMap")

    bpy.context.view_layer.objects.active = lp_obj
    bpy.ops.object.select_all(action='DESELECT')
    lp_obj.select_set(True)

    def unwrap_zone_rect(zone_id, u0, v0, uw, vh):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_mode(type='FACE')
        bpy.ops.mesh.select_all(action='DESELECT')
        bpy.ops.object.mode_set(mode='OBJECT')
        cnt = 0
        for pi, poly in enumerate(me.polygons):
            sel = bool(poly_zone[pi] == zone_id)
            poly.select = sel
            if sel:
                cnt += 1
        if cnt == 0:
            return
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.018, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
        bpy.ops.object.mode_set(mode='OBJECT')
        uv_l = me.uv_layers.active.data
        us, vs = [], []
        for pi, poly in enumerate(me.polygons):
            if poly_zone[pi] == zone_id:
                for li in poly.loop_indices:
                    us.append(uv_l[li].uv.x)
                    vs.append(uv_l[li].uv.y)
        umin, umax = min(us), max(us)
        vmin, vmax = min(vs), max(vs)
        uspan = max(1e-4, umax - umin)
        vspan = max(1e-4, vmax - vmin)
        for pi, poly in enumerate(me.polygons):
            if poly_zone[pi] == zone_id:
                for li in poly.loop_indices:
                    nu = (uv_l[li].uv.x - umin) / uspan
                    nv = (uv_l[li].uv.y - vmin) / vspan
                    uv_l[li].uv = (u0 + nu * uw, v0 + nv * vh)

    unwrap_zone_rect(1, 0.515, 0.015, 0.470, 0.470)
    unwrap_zone_rect(2, 0.015, 0.515, 0.970, 0.470)

    # Zero-seam single-island continuous portrait UV in Q0 [0.015..0.485]^2!
    head_zs = [me.vertices[vi].co.z for pi, p in enumerate(me.polygons) if poly_zone[pi] == 0 for vi in p.vertices]
    hz_min, hz_max = min(head_zs), max(head_zs)
    hz_span = max(1e-4, hz_max - hz_min)
    uv_l = me.uv_layers.active.data

    def head_co_to_q0(co):
        ang = math.atan2(co.x, -(co.y - head_cy))
        s = ang / math.pi
        s_warp = 0.50 + 0.50 * math.copysign(abs(s) ** 0.74, s)
        nu = max(0.0, min(1.0, s_warp))
        nv = max(0.0, min(1.0, (co.z - hz_min) / hz_span))
        return 0.015 + nu * 0.470, 0.015 + nv * 0.470

    for pi, poly in enumerate(me.polygons):
        if poly_zone[pi] != 0:
            continue
        luvs = [list(head_co_to_q0(me.vertices[me.loops[li].vertex_index].co)) for li in poly.loop_indices]
        us = [p[0] for p in luvs]
        if max(us) - min(us) > 0.24:
            for p in luvs:
                if p[0] < 0.25:
                    p[0] = min(0.488, p[0] + 0.470)
        for idx, li in enumerate(poly.loop_indices):
            uv_l[li].uv = (luvs[idx][0], luvs[idx][1])

    if "Col" not in me.color_attributes:
        me.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    col_attr = me.color_attributes["Col"].data
    for poly in me.polygons:
        for li in poly.loop_indices:
            col_attr[li].color = (1.0, 1.0, 1.0, 1.0)
    me.update()
    return {"hz_min": float(hz_min), "hz_max": float(hz_max)}


def cycles_bake_atlas(hp_obj, lp_obj, cfg):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 10
    scene.cycles.use_denoising = False
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = 0.020
    scene.render.bake.max_ray_distance = 0.044
    scene.render.bake.margin = 10
    scene.render.bake.margin_type = 'ADJACENT_FACES'

    # Strip metallic on HP temporarily so diffuse color bakes cleanly 100%!
    if hp_obj.data.materials:
        hm = hp_obj.data.materials[0]
        if hm and hm.node_tree:
            bsdf_hp = next((n for n in hm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bsdf_hp:
                for lk in list(bsdf_hp.inputs["Metallic"].links):
                    hm.node_tree.links.remove(lk)
                bsdf_hp.inputs["Metallic"].default_value = 0.0

    lp_mat = bpy.data.materials.new(f"M_{cfg['id']}_Bake")
    nt = lp_mat.node_tree
    im_diff = bpy.data.images.new(f"T_{cfg['id']}_Diff", width=ATLAS_SIZE, height=ATLAS_SIZE, alpha=False)
    im_diff.colorspace_settings.name = 'sRGB'
    n_diff = nt.nodes.new("ShaderNodeTexImage")
    n_diff.image = im_diff

    im_nrm = bpy.data.images.new(f"T_{cfg['id']}_Nrm", width=ATLAS_SIZE, height=ATLAS_SIZE, alpha=False)
    im_nrm.colorspace_settings.name = 'Non-Color'
    n_nrm = nt.nodes.new("ShaderNodeTexImage")
    n_nrm.image = im_nrm

    lp_obj.data.materials.clear()
    lp_obj.data.materials.append(lp_mat)

    bpy.ops.object.select_all(action='DESELECT')
    hp_obj.select_set(True)
    lp_obj.select_set(True)
    bpy.context.view_layer.objects.active = lp_obj

    nt.nodes.active = n_diff
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True
    bpy.ops.object.bake(type='DIFFUSE')

    nt.nodes.active = n_nrm
    bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')

    diff_arr = np.array(im_diff.pixels[:], dtype=np.float32).reshape((ATLAS_SIZE, ATLAS_SIZE, 4))
    nrm_arr = np.array(im_nrm.pixels[:], dtype=np.float32).reshape((ATLAS_SIZE, ATLAS_SIZE, 4))
    return diff_arr, nrm_arr


def polish_and_pack_atlas(diff_arr, nrm_arr, cfg):
    S = ATLAS_SIZE
    H = S // 2
    out = diff_arr[:, :, :3].copy()
    nrm = nrm_arr[:, :, :3].copy()
    rough = np.full((S, S), cfg["cloth_rough"], dtype=np.float32)
    metal = np.zeros((S, S), dtype=np.float32)

    # --- Q0 Head & Face Polish [0:H, 0:H] ---
    q0 = out[0:H, 0:H].copy()
    n0 = nrm[0:H, 0:H].copy()
    yy, xx = np.mgrid[0:H, 0:H].astype(np.float32)
    u = xx / float(H)
    v = yy / float(H)
    du_c = np.abs(u - 0.50)
    lum0 = q0[:, :, 0] * 0.299 + q0[:, :, 1] * 0.587 + q0[:, :, 2] * 0.114
    is_hair0 = (lum0 < 0.25) & ((v > 0.52) | (du_c > 0.28))
    skin0 = np.clip((lum0 - 0.22) / 0.18, 0.0, 1.0) * (1.0 - is_hair0.astype(np.float32))
    q0_rough = np.where(is_hair0, 0.44, cfg["skin_rough"]).astype(np.float32)

    # Gentle warm porcelain lift on pale young female faces
    if cfg["id"] in ("song-lady", "song-lady-cloak", "song-woman"):
        warm0 = np.clip(np.power(np.clip(q0, 0.001, 1.0), 0.96) * np.array([1.045, 0.99, 0.945], dtype=np.float32), 0, 1)
        q0 = q0 * (1.0 - skin0[:, :, None] * 0.65) + warm0 * (skin0[:, :, None] * 0.65)

    # Erase faint horizontal AI forehead UV crease in BOTH diffuse & normal when present
    if cfg.get("fix_forehead"):
        v_a, v_b = int(0.46 * H), int(0.58 * H)
        u_a, u_b = int(0.28 * H), int(0.72 * H)
        band = q0[v_a:v_b, u_a:u_b].copy()
        acc = np.zeros_like(band)
        for dy in range(-5, 6):
            acc += np.roll(band, dy, axis=0)
        fy = np.sin(np.linspace(0, math.pi, v_b - v_a))[:, None]
        fx = np.sin(np.linspace(0, math.pi, u_b - u_a))[None, :]
        fw = (fy * fx * skin0[v_a:v_b, u_a:u_b]) ** 0.7
        q0[v_a:v_b, u_a:u_b] = band * (1.0 - fw[:, :, None] * 0.90) + (acc / 11.0) * (fw[:, :, None] * 0.90)
        # Also flatten normal crease cleanly!
        flat_n = np.array([0.5, 0.5, 1.0], dtype=np.float32)
        n0[v_a:v_b, u_a:u_b] = n0[v_a:v_b, u_a:u_b] * (1.0 - fw[:, :, None] * 0.85) + flat_n[None, None, :] * (fw[:, :, None] * 0.85)

    # Subtle eye iris contrast & wet gloss polish strictly inside verified lower-mid face eye band!
    if cfg.get("eye_boost"):
        eyes = []
        for side_s in (-1.0, 1.0):
            ul = int((0.50 + side_s * 0.090 - 0.032) * H)
            uh = int((0.50 + side_s * 0.090 + 0.032) * H)
            if ul > uh:
                ul, uh = uh, ul
            vl, vh = int(0.32 * H), int(0.44 * H)
            patch = lum0[vl:vh, ul:uh]
            py_m, px_m = np.unravel_index(np.argmin(patch), patch.shape)
            eyes.append(((ul + px_m) / float(H), (vl + py_m) / float(H)))
        e_du = 0.5 * (abs(eyes[0][0] - 0.50) + abs(eyes[1][0] - 0.50))
        e_v = 0.5 * (eyes[0][1] + eyes[1][1])
        for ex in (0.50 - e_du, 0.50 + e_du):
            cy_e = e_v - 0.004
            du_i = (u - ex) / 0.0175
            dv_i = (v - cy_e) / 0.0180
            rad_i = np.hypot(du_i, dv_i)
            iris_m = np.exp(-np.maximum(0.0, rad_i - 0.60) ** 2 * 5.0) * (rad_i < 1.20)
            is_ir = iris_m * np.clip((0.72 - lum0) / 0.30, 0.0, 1.0)
            pupil = np.exp(-((rad_i / 0.42) ** 2))
            deep = np.stack([
                np.power(np.clip(q0[:, :, 0], 0.001, 1.0), 1.65) * 0.66 * (1.0 - 0.68 * pupil),
                np.power(np.clip(q0[:, :, 1], 0.001, 1.0), 1.78) * 0.52 * (1.0 - 0.72 * pupil),
                np.power(np.clip(q0[:, :, 2], 0.001, 1.0), 1.92) * 0.40 * (1.0 - 0.76 * pupil),
            ], axis=-1)
            q0 = q0 * (1.0 - is_ir[:, :, None] * 0.85) + deep * (is_ir[:, :, None] * 0.85)
            c1 = np.exp(-(((du_i + 0.25) ** 2 + (dv_i - 0.26) ** 2) / 0.032)) * 0.80 * iris_m
            q0 = np.clip(q0 + c1[:, :, None], 0, 1)
            eye_env = np.exp(-(((u - ex) / 0.032) ** 2 + ((v - cy_e) / 0.016) ** 2))
            q0_rough = q0_rough * (1.0 - eye_env * 0.85) + 0.06 * (eye_env * 0.85)

    out[0:H, 0:H] = np.clip(q0, 0, 1)
    nrm[0:H, 0:H] = np.clip(n0, 0, 1)
    rough[0:H, 0:H] = q0_rough

    # --- Q1 Tintable Primary Silk/Cloth [0:H, H:S] ---
    # Normalize luminance cleanly so WebGPU per-citizen tinting preserves every fold & stays vibrant!
    q1 = out[0:H, H:S].copy()
    valid1 = (q1.max(axis=2) > 0.04)
    if valid1.any():
        avg1 = q1[valid1].mean(axis=0)
        q1[~valid1] = avg1
        q1_lum = float(avg1[0] * 0.3 + avg1[1] * 0.59 + avg1[2] * 0.11)
        if q1_lum < 0.66:
            boost = min(1.55, 0.70 / max(0.18, q1_lum))
            q1 = np.clip(np.power(np.clip(q1, 0.001, 1.0), 0.85) * boost * 0.90, 0.0, 0.96)
    out[0:H, H:S] = q1
    rough[0:H, H:S] = cfg["cloth_rough"]

    # --- Q2+Q3 Untinted Body [H:S, 0:S] ---
    q23 = out[H:S, 0:S].copy()
    valid23 = (q23.max(axis=2) > 0.03)
    if valid23.any():
        q23[~valid23] = q23[valid23].mean(axis=0)
    out[H:S, 0:S] = np.clip(q23, 0, 1)
    # Give black leather bracers/boots on patrol warrior sleek satin sheen!
    if cfg["id"] == "song-patrol":
        lum23 = q23[:, :, 0] * 0.3 + q23[:, :, 1] * 0.59 + q23[:, :, 2] * 0.11
        rough[H:S, 0:S] = np.where(lum23 < 0.18, 0.38, cfg["cloth_rough"]).astype(np.float32)

    diff_rgba = np.ones((S, S, 4), dtype=np.float32)
    diff_rgba[:, :, :3] = np.clip(out, 0, 1)
    nrm_rgba = np.ones((S, S, 4), dtype=np.float32)
    nrm_rgba[:, :, :3] = np.clip(nrm, 0, 1)
    orm_rgba = np.ones((S, S, 4), dtype=np.float32)
    orm_rgba[:, :, 0] = 1.0
    orm_rgba[:, :, 1] = np.clip(rough, 0.05, 0.94)
    orm_rgba[:, :, 2] = metal

    def save_and_pack(name, arr, is_data=False):
        p = os.path.join(TEX_TMP, f"{name}.png")
        im = bpy.data.images.new(name, width=S, height=S, alpha=True)
        im.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
        im.pixels.foreach_set(arr.ravel())
        im.filepath_raw = p
        im.file_format = 'PNG'
        im.save()
        bpy.data.images.remove(im)
        im2 = bpy.data.images.load(p, check_existing=False)
        im2.name = name
        im2.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
        im2.pack()
        return im2

    tag = cfg["id"]
    return (
        save_and_pack(f"T_{tag}_BaseColor", diff_rgba, False),
        save_and_pack(f"T_{tag}_Normal", nrm_rgba, True),
        save_and_pack(f"T_{tag}_ORM", orm_rgba, True),
    )


def build_unified_pbr_mat(tag, im_col, im_nrm, im_orm):
    mat = bpy.data.materials.new(f"M_{tag}")
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")

    tex_col = nt.nodes.new("ShaderNodeTexImage")
    tex_col.image = im_col
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Col"
    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = 'RGBA'
    mix_ao.blend_type = 'MULTIPLY'
    mix_ao.inputs["Factor"].default_value = 1.0
    nt.links.new(tex_col.outputs["Color"], mix_ao.inputs[6])
    nt.links.new(vcol.outputs["Color"], mix_ao.inputs[7])
    nt.links.new(mix_ao.outputs[2], bsdf.inputs["Base Color"])

    tex_orm = nt.nodes.new("ShaderNodeTexImage")
    tex_orm.image = im_orm
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(tex_orm.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    tex_nrm = nt.nodes.new("ShaderNodeTexImage")
    tex_nrm.image = im_nrm
    nrm_node = nt.nodes.new("ShaderNodeNormalMap")
    nrm_node.inputs["Strength"].default_value = 0.55
    nt.links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
    nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def rig_and_animate(lp_obj, lm, cfg):
    H = lm["H"]
    neck_z = lm["neck_z"]
    chin_z = lm["chin_z"]
    crown_z = lm["crown_z"]
    head_cy = lm["head_cy"]
    gait = cfg["gait"]
    is_child = gait == "child"
    is_cloak = gait == "cloak"
    is_skirt = cfg["skirt"]

    sh_z = neck_z - H * (0.042 if is_child else 0.048)
    chest_z = sh_z - H * 0.082
    waist_z = H * (0.50 if cfg["id"] == "song-girl" else (0.54 if is_child else 0.585))
    hip_z = H * (0.44 if is_child else 0.500)
    knee_z = H * (0.24 if is_child else 0.280)
    ankle_z = H * 0.065
    head_z = chin_z + (H - neck_z) * 0.14

    sh_x = min(lm["sh_half_x"] * 0.80, H * 0.115)
    el_x = lm["half_span_x"] * (0.68 if is_cloak else 0.82)
    wr_x = lm["half_span_x"] * (0.90 if is_cloak else 0.90)
    el_z = H * (0.62 if is_cloak else (0.56 if is_child else 0.605))
    wr_z = H * (0.52 if is_cloak else (0.43 if is_child else 0.465))

    arm_meta = {
        1:  (Vector(( sh_x, 0.004, sh_z - 0.012)), Vector(( el_x, 0.010, el_z)), Vector(( wr_x, -0.012, wr_z))),
        -1: (Vector((-sh_x, 0.004, sh_z - 0.012)), Vector((-el_x, 0.010, el_z)), Vector((-wr_x, -0.012, wr_z))),
    }
    leg_x = H * (0.062 if is_child else 0.052)
    leg_meta = {
        1:  (Vector(( leg_x, 0.004, hip_z)), Vector(( leg_x * 0.96, -0.010, knee_z)), Vector(( leg_x * 0.94, 0.005, ankle_z))),
        -1: (Vector((-leg_x, 0.004, hip_z)), Vector((-leg_x * 0.96, -0.010, knee_z)), Vector((-leg_x * 0.94, 0.005, ankle_z))),
    }

    arm_data = bpy.data.armatures.new(f"ARM_{cfg['id']}")
    arm_ob = bpy.data.objects.new(f"ARM_{cfg['id']}", arm_data)
    bpy.context.scene.collection.objects.link(arm_ob)
    bpy.context.view_layer.objects.active = arm_ob
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def add_b(bname, head, tail, parent=None, connect=False):
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = parent
            b.use_connect = connect
        return b

    b_root = add_b("root", (0, 0, 0), (0, -0.16, 0))
    b_pelvis = add_b("pelvis", (0, 0, hip_z), (0, 0, waist_z), b_root, False)
    b_spine = add_b("spine", (0, 0, waist_z), (0, 0, chest_z), b_pelvis, True)
    b_chest = add_b("chest", (0, 0, chest_z), (0, 0, neck_z - 0.02), b_spine, True)
    b_neck = add_b("neck", (0, 0, neck_z - 0.02), (0, head_cy, head_z), b_chest, True)
    add_b("head", (0, head_cy, head_z), (0, head_cy, crown_z + 0.04), b_neck, True)

    for side, sfx in [(1, ".L"), (-1, ".R")]:
        p_sh, p_el, p_wr = arm_meta[side]
        hand_tip = p_wr + (p_wr - p_el).normalized() * (H * 0.085)
        b_cl = add_b(f"clavicle{sfx}", (side * 0.030, 0.0, sh_z - 0.008), p_sh, b_chest, False)
        b_ua = add_b(f"upperarm{sfx}", p_sh, p_el, b_cl, True)
        b_fa = add_b(f"forearm{sfx}", p_el, p_wr, b_ua, True)
        add_b(f"hand{sfx}", p_wr, hand_tip, b_fa, True)

        p_hip, p_kn, p_an = leg_meta[side]
        b_th = add_b(f"thigh{sfx}", p_hip, p_kn, b_pelvis, False)
        b_ca = add_b(f"calf{sfx}", p_kn, p_an, b_th, True)
        add_b(f"foot{sfx}", p_an, (p_an.x, p_an.y - H * 0.09, 0.02), b_ca, True)

    for b in eb:
        b.roll = 0.0
    bpy.ops.object.mode_set(mode='OBJECT')

    def seg_dist_t(p, a, b):
        ab = b - a
        l2 = ab.length_squared
        if l2 < 1e-8:
            return (p - a).length, 0.0
        t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
        return (p - (a + ab * t)).length, t

    bone_names = [b.name for b in arm_ob.data.bones if b.name != "root"]
    lp_obj.vertex_groups.clear()
    vg_map = {bn: lp_obj.vertex_groups.new(name=bn) for bn in bone_names}

    for v in lp_obj.data.vertices:
        p = v.co
        w = {}
        ax = abs(p.x)
        side = 1 if p.x >= 0 else -1
        sfx = ".L" if side > 0 else ".R"
        p_sh, p_el, p_wr = arm_meta[side]

        if p.z >= chin_z - 0.012:
            w["head"] = 1.0
        elif p.z >= neck_z - 0.026 and ax < lm["neck_w"] * 0.82:
            t_h = max(0.0, min(1.0, (p.z - (neck_z - 0.026)) / max(0.02, (chin_z - 0.012) - (neck_z - 0.026))))
            w["head"] = t_h * t_h
            w["neck"] = (1.0 - t_h * t_h) * 0.78
            w["chest"] = (1.0 - t_h) * 0.22
        else:
            if is_cloak:
                z_arm_env = max(0.0, min(1.0, (p.z - H * 0.39) / (H * 0.10))) * max(0.0, min(1.0, (sh_z + 0.06 - p.z) / 0.07))
                body_hx = lm["half_span_x"] * 0.46 + max(0.0, (waist_z - p.z) * 0.14)
                x_arm_env = max(0.0, min(1.0, (ax - body_hx) / 0.085))
            else:
                z_arm_lo = wr_z - H * 0.11
                z_arm_env = max(0.0, min(1.0, (p.z - z_arm_lo) / (H * 0.06))) * max(0.0, min(1.0, (sh_z + 0.05 - p.z) / 0.05))
                body_hx = sh_x * (0.94 if p.z > waist_z else 1.04)
                x_arm_env = max(0.0, min(1.0, (ax - body_hx) / (H * 0.032)))
            arm_w = z_arm_env * x_arm_env

            aw = {}
            if arm_w > 0.01:
                d_ua, t_ua = seg_dist_t(p, p_sh, p_el)
                d_fa, t_fa = seg_dist_t(p, p_el, p_wr)
                hdir = (p_wr - p_el).normalized()
                along_h = (p - p_wr).dot(hdir)
                if along_h > -0.012:
                    th = max(0.0, min(1.0, (along_h + 0.012) / 0.048))
                    aw[f"hand{sfx}"] = 0.35 + 0.65 * th
                    aw[f"forearm{sfx}"] = 0.65 * (1.0 - th)
                elif d_fa <= d_ua:
                    te = max(0.0, min(1.0, t_fa / 0.30))
                    aw[f"forearm{sfx}"] = 0.45 + 0.55 * te
                    aw[f"upperarm{sfx}"] = 0.55 * (1.0 - te)
                else:
                    if t_ua < 0.35:
                        sb = t_ua / 0.35
                        aw[f"upperarm{sfx}"] = 0.40 + 0.60 * sb
                        aw[f"clavicle{sfx}"] = 0.35 * (1.0 - sb)
                        aw["chest"] = 0.25 * (1.0 - sb)
                    else:
                        aw[f"upperarm{sfx}"] = 1.0

            bw = {}
            if p.z >= chest_z:
                tc = max(0.0, min(1.0, (p.z - chest_z) / max(0.04, sh_z - chest_z)))
                bw["chest"] = 0.65 + 0.35 * tc
                bw["spine"] = 0.35 * (1.0 - tc)
            elif p.z >= waist_z:
                ts = max(0.0, min(1.0, (p.z - waist_z) / max(0.04, chest_z - waist_z)))
                bw["spine"] = 0.55 + 0.25 * (1.0 - abs(ts - 0.5) * 2.0)
                bw["chest"] = 0.45 * ts
                bw["pelvis"] = 0.45 * (1.0 - ts)
            elif p.z >= hip_z + 0.02:
                tp = max(0.0, min(1.0, (p.z - (hip_z + 0.02)) / max(0.03, waist_z - (hip_z + 0.02))))
                bw["pelvis"] = 1.0 - 0.45 * tp
                bw["spine"] = 0.45 * tp
            else:
                # Separated pants/boots (patrol, boy) use crisp L/R leg separation; long skirts use smooth tanh drape!
                lr_soft = (0.092 if is_skirt else 0.020) * (H / 1.65)
                w_l = 0.5 + 0.5 * math.tanh(p.x / lr_soft)
                w_r = 1.0 - w_l
                if not is_skirt and p.z < ankle_z + 0.035:
                    tf = max(0.0, min(1.0, (ankle_z + 0.035 - p.z) / 0.065))
                    if w_l > 0.04:
                        bw["foot.L"] = w_l * (0.25 + 0.75 * tf); bw["calf.L"] = w_l * 0.75 * (1.0 - tf)
                    if w_r > 0.04:
                        bw["foot.R"] = w_r * (0.25 + 0.75 * tf); bw["calf.R"] = w_r * 0.75 * (1.0 - tf)
                elif p.z < knee_z + 0.03:
                    tk = max(0.0, min(1.0, (knee_z + 0.03 - p.z) / max(0.06, knee_z - ankle_z)))
                    cf = (0.20 + 0.62 * tk) if is_skirt else (0.30 + 0.70 * tk)
                    tf = 1.0 - cf
                    if w_l > 0.04:
                        bw["calf.L"] = w_l * cf; bw["thigh.L"] = w_l * tf
                    if w_r > 0.04:
                        bw["calf.R"] = w_r * cf; bw["thigh.R"] = w_r * tf
                else:
                    thi = max(0.0, min(1.0, (p.z - knee_z) / max(0.05, (hip_z + 0.02) - knee_z)))
                    pw = 0.22 + 0.68 * (thi ** 1.5)
                    rem = 1.0 - pw
                    bw["pelvis"] = pw
                    if w_l > 0.04:
                        bw["thigh.L"] = rem * w_l
                    if w_r > 0.04:
                        bw["thigh.R"] = rem * w_r

            for k, val in aw.items():
                w[k] = w.get(k, 0.0) + val * arm_w
            for k, val in bw.items():
                w[k] = w.get(k, 0.0) + val * (1.0 - arm_w)

        top4 = sorted([(k, val) for k, val in w.items() if val > 0.005], key=lambda x: -x[1])[:4]
        tot = sum(val for _, val in top4) or 1.0
        for bname, val in top4:
            vg_map[bname].add([v.index], val / tot, 'REPLACE')

    lp_obj.parent = arm_ob
    amod = lp_obj.modifiers.new("Armature", 'ARMATURE')
    amod.object = arm_ob
    amod.use_vertex_groups = True

    # Author natural 30fps looping Walk & Idle NLA tracks!
    bpy.context.view_layer.objects.active = arm_ob
    bpy.ops.object.mode_set(mode='POSE')
    for pb in arm_ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))

    rest_rot3 = {b.name: b.matrix_local.to_3x3() for b in arm_ob.data.bones}

    def set_world_rot(pb, rx_deg=0.0, ry_deg=0.0, rz_deg=0.0):
        R_world = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), 'XYZ').to_matrix()
        R_bone = rest_rot3[pb.name]
        R_local = R_bone.transposed() @ R_world @ R_bone
        pb.rotation_quaternion = R_local.to_quaternion()

    if not arm_ob.animation_data:
        arm_ob.animation_data_create()

    def make_action(act_name, n_frames, pose_fn):
        act = bpy.data.actions.new(name=act_name)
        act.use_fake_user = True
        arm_ob.animation_data.action = act
        slot = act.slots.new(id_type='OBJECT', name=arm_ob.name)
        arm_ob.animation_data.action_slot = slot
        scene = bpy.context.scene
        scene.render.fps = 30
        for f in range(1, n_frames + 1):
            scene.frame_set(f)
            u = (f - 1) / float(n_frames - 1)
            for pb in arm_ob.pose.bones:
                pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
                pb.location = Vector((0, 0, 0))
            pose_fn(arm_ob.pose.bones, u)
            for pb in arm_ob.pose.bones:
                if pb.name == "root":
                    continue
                pb.keyframe_insert(data_path="rotation_quaternion", frame=f)
                if pb.name == "pelvis":
                    pb.keyframe_insert(data_path="location", frame=f)
        trk = arm_ob.animation_data.nla_tracks.new()
        trk.name = act_name
        strip = trk.strips.new(act_name, 1, act)
        strip.action_slot = slot
        trk.mute = True
        return act

    gait_params = {
        "lady":     (11.0, 15.0,  7.5),
        "cloak":    ( 8.5, 11.0,  4.2),
        "elder":    ( 8.5, 12.0,  6.0),
        "merchant": (11.0, 15.0,  8.5),
        "patrol":   (20.0, 34.0, 14.0),
        "child":    (18.0, 30.0, 13.0) if not is_skirt else (14.0, 20.0, 10.5),
    }
    hip_amp, knee_amp, arm_amp = gait_params[gait]
    adduct = cfg["adduct_deg"]

    def walk_pose(pbs, u):
        ph = u * math.tau
        s, c = math.sin(ph), math.cos(ph)
        s2 = math.sin(ph * 2.0)
        bob = 0.012 * (H / 1.65)
        pbs["pelvis"].location = Vector((s * bob, 0.0, -abs(c) * bob + bob * 0.4))
        set_world_rot(pbs["pelvis"], rx_deg=1.2 + s2 * 0.8, ry_deg=c * 2.0, rz_deg=s * 3.6)
        set_world_rot(pbs["spine"], rx_deg=1.0 - s2 * 0.6, ry_deg=-c * 1.2, rz_deg=-s * 3.0)
        set_world_rot(pbs["chest"], rx_deg=0.6, ry_deg=-c * 1.0, rz_deg=-s * 3.2)
        set_world_rot(pbs["neck"], rx_deg=-1.0, ry_deg=c * 0.6, rz_deg=s * 1.4)
        set_world_rot(pbs["head"], rx_deg=-0.6 + s2 * 0.6, ry_deg=-c * 0.5, rz_deg=s * 1.2)
        for sfx, poff in [(".L", 0.0), (".R", math.pi)]:
            lp = ph + poff
            th = math.sin(lp) * hip_amp
            kn = max(0.0, math.cos(lp - 0.3)) ** 1.3 * knee_amp
            set_world_rot(pbs[f"thigh{sfx}"], rx_deg=-th)
            set_world_rot(pbs[f"calf{sfx}"], rx_deg=kn)
            set_world_rot(pbs[f"foot{sfx}"], rx_deg=-th * 0.35)
        for side, sfx, poff in [(1, ".L", math.pi), (-1, ".R", 0.0)]:
            ap = ph + poff
            sw = math.sin(ap) * arm_amp
            el = (6.0 if is_cloak else 9.0) + max(0.0, math.sin(ap)) * 7.0
            set_world_rot(pbs[f"upperarm{sfx}"], rx_deg=-sw, ry_deg=side * adduct)
            set_world_rot(pbs[f"forearm{sfx}"], rx_deg=-el, ry_deg=side * 2.0)

    def idle_pose(pbs, u):
        ph = u * math.tau
        br = math.sin(ph)
        gl = math.sin(ph + 0.7)
        pbs["pelvis"].location = Vector((0.004 + br * 0.0015, 0.0, -0.002 + br * 0.002))
        set_world_rot(pbs["pelvis"], rx_deg=0.6, ry_deg=1.1, rz_deg=-2.2 + gl * 0.8)
        set_world_rot(pbs["spine"], rx_deg=0.5 - br * 0.9, ry_deg=-0.9, rz_deg=1.6)
        set_world_rot(pbs["chest"], rx_deg=-br * 1.3, ry_deg=-0.6, rz_deg=1.2 - gl * 0.8)
        set_world_rot(pbs["neck"], rx_deg=0.4 + br * 0.5, ry_deg=gl * 0.8, rz_deg=gl * 2.4)
        set_world_rot(pbs["head"], rx_deg=-0.5 + br * 0.6, ry_deg=gl * 1.3, rz_deg=gl * 4.5 + 1.2)
        for side, sfx in [(1, ".L"), (-1, ".R")]:
            set_world_rot(pbs[f"upperarm{sfx}"], rx_deg=-3.5, ry_deg=side * (adduct + 1.2))
            set_world_rot(pbs[f"forearm{sfx}"], rx_deg=-10.0 - br * 1.5, ry_deg=side * 2.5)

    act_walk = make_action("Walk", 33, walk_pose)
    make_action("Idle", 61, idle_pose)
    arm_ob.animation_data.action = act_walk
    arm_ob.animation_data.action_slot = act_walk.slots[0]
    bpy.context.scene.frame_set(1)
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_ob


def render_review_shots(arm_ob, lm, cfg):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 16
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.10
    world = bpy.data.worlds.new("RevW")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.16, 0.18, 0.20, 1.0)
    bg.inputs["Strength"].default_value = 0.80

    H = lm["H"]
    lights = []
    for lname, loc, energy, col in [
        ("Key", (1.1, -1.7, 2.3), 85, (1.0, 0.96, 0.90)),
        ("Fill", (-1.3, -1.1, 1.5), 40, (0.85, 0.91, 1.0)),
        ("Rim", (0.2, 1.5, 2.1), 72, (1.0, 0.94, 0.85)),
    ]:
        ld = bpy.data.lights.new(lname, type='AREA')
        ld.energy = energy
        ld.size = 1.1
        ld.color = col
        lo = bpy.data.objects.new(lname, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, H * 0.65)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        lights.append(lo)

    cam_d = bpy.data.cameras.new("RCam")
    cam = bpy.data.objects.new("RCam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def snap(fname, loc, target, lens, act_name, frame_num, w, h):
        act = bpy.data.actions[act_name]
        arm_ob.animation_data.action = act
        arm_ob.animation_data.action_slot = act.slots[0]
        scene.frame_set(frame_num)
        cam_d.lens = lens
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.resolution_x = w
        scene.render.resolution_y = h
        p = os.path.join(REVIEW_DIR, fname)
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        return p

    dist_face = max(0.50, (H - lm["neck_z"]) * 2.2)
    p_face = snap(f"{cfg['id']}_portrait.png", (0.06, -dist_face, lm["eye_z"] + 0.01), (0.0, lm["head_cy"], lm["eye_z"] - 0.01), 78, "Idle", 15, 320, 320)
    dist_full = H * 1.62
    p_walk = snap(f"{cfg['id']}_walk34.png", (dist_full * 0.42, -dist_full * 0.92, H * 0.54), (0.0, 0.0, H * 0.50), 50, "Walk", 9, 360, 450)
    p_back = snap(f"{cfg['id']}_back.png", (0.0, dist_full, H * 0.52), (0.0, 0.0, H * 0.50), 50, "Idle", 1, 360, 450)

    bpy.data.objects.remove(cam, do_unlink=True)
    for lo in lights:
        bpy.data.objects.remove(lo, do_unlink=True)
    scene.frame_set(1)
    return p_face, p_walk, p_back


def export_lod0_lod1(arm_ob, lp_obj, cfg):
    base_id = cfg["id"]
    out_glb = os.path.join(EXPORT_DIR, f"{base_id}.glb")
    bpy.ops.object.select_all(action='DESELECT')
    arm_ob.select_set(True)
    lp_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_ob
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=84,
        export_skins=True,
        export_def_bones=False,
        export_all_influences=False,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_force_sampling=True,
        export_optimize_animation_size=True,
    )
    lod0_tris = sum(len(p.vertices) - 2 for p in lp_obj.data.polygons)
    lod0_kb = round(os.path.getsize(out_glb) / 1024.0, 1)

    lod1_glb = os.path.join(EXPORT_DIR, f"{base_id}-lod1.glb")
    dec_l1 = lp_obj.modifiers.new("LOD1Dec", 'DECIMATE')
    dec_l1.ratio = min(0.165, 1950.0 / max(1.0, float(lod0_tris)))
    with bpy.context.temp_override(object=lp_obj, active_object=lp_obj, selected_objects=[lp_obj]):
        bpy.ops.object.modifier_move_to_index(modifier=dec_l1.name, index=0)
        bpy.ops.object.modifier_apply(modifier=dec_l1.name)
    lp_obj.data.validate(verbose=False)
    lod1_tris = sum(len(p.vertices) - 2 for p in lp_obj.data.polygons)

    bpy.ops.object.select_all(action='DESELECT')
    arm_ob.select_set(True)
    lp_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_ob
    bpy.ops.export_scene.gltf(
        filepath=lod1_glb,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials='NONE',
        export_skins=True,
        export_def_bones=False,
        export_all_influences=False,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_force_sampling=True,
        export_optimize_animation_size=True,
    )
    lod1_kb = round(os.path.getsize(lod1_glb) / 1024.0, 1)
    print(f"EXPORTED {base_id}.glb | LOD0 tris={lod0_tris} ({lod0_kb}KB) | LOD1 tris={lod1_tris} ({lod1_kb}KB) | bones={len(arm_ob.data.bones)}")
    return {
        "url": f"./assets/humans/{base_id}.glb",
        "lod1Url": f"./assets/humans/{base_id}-lod1.glb",
        "kind": "skinned",
        "targetHeight": cfg["height"],
        "walkClip": "Walk",
        "idleClip": "Idle",
        "tris": lod0_tris,
        "lod1Tris": lod1_tris,
        "bones": len(arm_ob.data.bones),
        "sizeKB": lod0_kb,
        "lod1SizeKB": lod1_kb,
        "clothUVRect": [0.50, 0.00, 1.00, 0.50],
    }


def make_contact_grid(paths, out_path, cols, rows, tw, th):
    pad = 8
    W = cols * tw + (cols + 1) * pad
    H = rows * th + (rows + 1) * pad
    canvas = np.full((H, W, 4), [0.10, 0.11, 0.13, 1.0], dtype=np.float32)
    for idx, p in enumerate(paths):
        r = idx // cols
        c = idx % cols
        y_row = (rows - 1 - r)
        im = bpy.data.images.load(p, check_existing=False)
        if im.size[0] != tw or im.size[1] != th:
            im.scale(tw, th)
        arr = np.empty(tw * th * 4, dtype=np.float32)
        im.pixels.foreach_get(arr)
        bpy.data.images.remove(im)
        arr = arr.reshape((th, tw, 4))
        x0 = pad + c * (tw + pad)
        y0 = pad + y_row * (th + pad)
        canvas[y0:y0+th, x0:x0+tw] = arr
    im_o = bpy.data.images.new(os.path.basename(out_path), width=W, height=H, alpha=True)
    im_o.colorspace_settings.name = 'sRGB'
    im_o.pixels.foreach_set(np.clip(canvas, 0, 1).ravel())
    im_o.filepath_raw = out_path
    im_o.file_format = 'PNG'
    im_o.save()
    bpy.data.images.remove(im_o)
    print("GRID SAVED:", out_path)


def main():
    only = None
    for a in sys.argv:
        if a.startswith("--only="):
            only = set(x.strip() for x in a.split("=", 1)[1].split(",") if x.strip())

    mpath = os.path.join(EXPORT_DIR, "manifest.json")
    with open(mpath, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    faces, walks, backs = [], [], []
    for cfg in CAST:
        if only and cfg["id"] not in only:
            continue
        reset_scene()
        hp_obj, lm, albedo_1024 = import_and_normalize_hp(cfg)
        lp_obj = build_clean_lowpoly(hp_obj, lm, cfg)
        classify_and_build_uvs(lp_obj, lm, albedo_1024, cfg)
        diff_raw, nrm_raw = cycles_bake_atlas(hp_obj, lp_obj, cfg)
        bpy.data.objects.remove(hp_obj, do_unlink=True)

        im_col, im_nrm, im_orm = polish_and_pack_atlas(diff_raw, nrm_raw, cfg)
        mat = build_unified_pbr_mat(cfg["id"], im_col, im_nrm, im_orm)
        lp_obj.data.materials.clear()
        lp_obj.data.materials.append(mat)

        arm_ob = rig_and_animate(lp_obj, lm, cfg)
        pf, pw, pb = render_review_shots(arm_ob, lm, cfg)
        faces.append(pf); walks.append(pw); backs.append(pb)

        entry = export_lod0_lod1(arm_ob, lp_obj, cfg)
        manifest["humans"][cfg["id"]] = entry

    manifest["version"] = 2
    manifest["description"] = "Blender 5.2 12-Archetype Northern Song Dynasty Rigged Cast (All Ages & Both Genders: Sculpted Youth/Adult/Elder/Child + Imperial Guard/Official/Scholar + 20-Bone Armature + Walk/Idle + Q1 Selective Cloth Tint + LOD1 Crowd Morphs)"
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    if len(faces) == 8:
        reset_scene()
        make_contact_grid(faces, os.path.join(REVIEW_DIR, "cast8_portraits.png"), 4, 2, 320, 320)
        make_contact_grid(walks, os.path.join(REVIEW_DIR, "cast8_walk34.png"),    4, 2, 360, 450)
        make_contact_grid(backs, os.path.join(REVIEW_DIR, "cast8_backs.png"),     4, 2, 360, 450)

    print("BUILD_USER_CAST_8_ALL_DONE")


main()
