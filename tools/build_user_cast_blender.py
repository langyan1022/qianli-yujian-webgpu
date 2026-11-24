import bpy, bmesh, os, sys, json, math
import numpy as np
from mathutils import Vector, Euler, Quaternion
from mathutils.bvhtree import BVHTree

# ============================================================================
# Northern Song Dynasty 17-Archetype Sculpted Character Factory (Blender 5.2)
# ----------------------------------------------------------------------------
# Batch-converts curated high-res sculpted user GLBs (~70MB / 1.5M tris each)
# into game-ready rigged WebGPU assets (~550KB / 12-14k tris LOD0 + ~170KB /
# 1.9k tris LOD1, 20-bone humanoid armature, Walk & Idle 30fps 0.0-deg loop
# clips, 1024x1024 unified PBR atlas with Q1 selective cloth tinting):
#   - 100% sculpted real humans (ZERO legacy wooden primitive models!)
#   - Sculpted Northern Song shoes & ankles added to footless skirts
#     (song-woman, song-lady-cloak) with strict per-foot bone weighting
#   - Sculpted Northern Song Imperial Guard & Patrol Armor Kits
#     (song-guard: iron helmet + neck guard + plume + lamellar cuirass +
#      gilded heart-guard mirror + pauldrons + waist belt + tassets;
#      song-patrol: lacquered war hat + light cuirass + heart-guard mirror + belt)
#   - Historically accurate Song Court Official (song-official: long-wing Futou,
#     cleaned damask Q1 rank robe for purple/crimson/emerald/cyan tinting)
#   - All ages, genders, professions: official, scholar, guard, patrol, monk,
#     merchant, commoner, laborer, porter, lady, lady-cloak, woman,
#     peasant-woman, elder-woman, boy, girl, kid-straw!
# ============================================================================

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EXPORT_DIR = os.path.join(REPO_ROOT, 'public', 'assets', 'humans')
REVIEW_DIR = r"C:\Users\dingb\.gemini\antigravity\brain\d8558ef4-054d-4dfc-a365-5468956ef96d\scratch\cast17_review"
TEX_TMP = os.path.join(REVIEW_DIR, "tex_tmp")
os.makedirs(EXPORT_DIR, exist_ok=True)
os.makedirs(REVIEW_DIR, exist_ok=True)
os.makedirs(TEX_TMP, exist_ok=True)

ATLAS_SIZE = 1024

CAST = [
    # --- Ladies & Women ---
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
    },
    {
        "id": "song-lady-cloak",
        "name": "SK_SongLadyCloak",
        "src": r"d:\Downloads\7f2b96ee49afdaeede04c958cb04dc63.glb",
        "height": 1.66,
        "target_tris": 12400,
        "skirt": True,
        "gait": "cloak",
        "tint_rule": "teal_dress",
        "skin_rough": 0.50,
        "cloth_rough": 0.76,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": True,
        "adduct_deg": 4.8,
        "add_feet": "silk_slippers",
    },
    {
        "id": "song-woman",
        "name": "SK_SongWoman",
        "src": r"d:\Downloads\102e36340cd9e02bf2a115b12cdb6eff.glb",
        "height": 1.62,
        "target_tris": 11800,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "upper_garment",
        "skin_rough": 0.52,
        "cloth_rough": 0.80,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 1.8,
        "add_feet": "cloth_shoes",
    },
    {
        "id": "song-peasant-woman",
        "name": "SK_SongPeasantWoman",
        "src": r"d:\Downloads\f49228111488ce7c7861c3ba4308d374.glb",
        "height": 1.59,
        "target_tris": 12200,
        "skirt": False,
        "gait": "elder",
        "tint_rule": "upper_blouse",
        "skin_rough": 0.55,
        "cloth_rough": 0.82,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 1.8,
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
    },
    # --- Court Official, Scholar, Monk ---
    {
        "id": "song-official",
        "name": "SK_SongOfficial",
        "src": r"d:\Downloads\9abfcbd5a37a7912b88371baf75b79dd.glb",
        "height": 1.78,
        "target_tris": 12600,
        "skirt": True,
        "gait": "official",
        "tint_rule": "official_robe",
        "neutralize_q1": True,
        "clean_official_chest": True,
        "skin_rough": 0.54,
        "cloth_rough": 0.64,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.2,
    },
    {
        "id": "song-scholar",
        "name": "SK_SongScholar",
        "src": r"d:\Downloads\228ca94b1db567bf058071f9a6043310.glb",
        "height": 1.75,
        "target_tris": 12600,
        "skirt": True,
        "gait": "scholar",
        "tint_rule": "scholar_robe",
        "neutralize_q1": True,
        "skin_rough": 0.53,
        "cloth_rough": 0.68,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.2,
    },
    {
        "id": "song-monk",
        "name": "SK_SongMonk",
        "src": r"d:\Downloads\996981c05b1eb1ae19ce7a1b868a9cfd.glb",
        "height": 1.72,
        "target_tris": 12200,
        "skirt": True,
        "gait": "elder",
        "tint_rule": "monk_robe",
        "skin_rough": 0.56,
        "cloth_rough": 0.80,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 1.8,
    },
    # --- Soldiers & Imperial Guards (Authentic Northern Song Armored Attire!) ---
    {
        "id": "song-guard",
        "name": "SK_SongGuard",
        "src": r"d:\Downloads\5b0265a9f5d78f480f44db151ed6af5a.glb",
        "height": 1.80,
        "target_tris": 11600,
        "skirt": False,
        "gait": "patrol",
        "tint_rule": "indigo_tunic",
        "neutralize_q1": True,
        "default_q1_tint": (0.76, 0.24, 0.20),  # Authentic Song Imperial Guard Crimson base!
        "skin_rough": 0.52,
        "cloth_rough": 0.68,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 2.5,
        "armor_kit": "heavy_guard",
    },
    {
        "id": "song-patrol",
        "name": "SK_SongPatrol",
        "src": r"d:\Downloads\2654c498999752f73a8b939eb3b35572.glb",
        "height": 1.77,
        "target_tris": 11800,
        "skirt": False,
        "gait": "patrol",
        "tint_rule": "indigo_tunic",
        "neutralize_q1": True,
        "default_q1_tint": (0.56, 0.24, 0.22),  # Bianliang Garrison Dark Crimson / Iron Surcoat base!
        "skin_rough": 0.52,
        "cloth_rough": 0.70,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 2.2,
        "armor_kit": "light_patrol",
    },
    # --- Merchants, Commoners, Laborers & Porters ---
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
    },
    {
        "id": "song-commoner",
        "name": "SK_SongCommoner",
        "src": r"d:\Downloads\667d0f17f4ce02386b650ff76b928710.glb",
        "height": 1.71,
        "target_tris": 12200,
        "skirt": False,
        "gait": "merchant",
        "tint_rule": "commoner_tunic",
        "neutralize_q1": True,
        "skin_rough": 0.55,
        "cloth_rough": 0.80,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.0,
    },
    {
        "id": "song-laborer",
        "name": "SK_SongLaborer",
        "src": r"d:\Downloads\022f2a794759606f87874b6944c42785.glb",
        "height": 1.73,
        "target_tris": 12200,
        "skirt": False,
        "gait": "patrol",
        "tint_rule": "laborer_top",
        "skin_rough": 0.56,
        "cloth_rough": 0.84,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.2,
    },
    {
        "id": "song-porter",
        "name": "SK_SongPorter",
        "src": r"d:\Downloads\33f0e637662f1850f83352bb49432c58.glb",
        "height": 1.70,
        "target_tris": 13400,
        "skirt": False,
        "gait": "porter",
        "tint_rule": "porter_tunic",
        "neutralize_q1": True,
        "skin_rough": 0.55,
        "cloth_rough": 0.82,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.0,
        "has_pole_baskets": True,
    },
    # --- Children ---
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
    },
    {
        "id": "song-kid-straw",
        "name": "SK_SongKidStraw",
        "src": r"d:\Downloads\65eabb64ef9c2a883b3c3eb767134830.glb",
        "height": 1.06,
        "target_tris": 11400,
        "skirt": False,
        "gait": "child",
        "tint_rule": "kid_tunic",
        "skin_rough": 0.48,
        "cloth_rough": 0.80,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.0,
    },
    # --- Additional 8 Curated Full-Body Song Humans (Complete 25-Model Sculpted Cast!) ---
    {
        "id": "song-boy-toddler",
        "name": "SK_SongBoyToddler",
        "src": r"d:\Downloads\87211cd770b6d07e9a8bebdc24292c7c.glb",
        "height": 1.08,
        "target_tris": 11400,
        "skirt": False,
        "gait": "child",
        "tint_rule": "cyan_tunic",
        "skin_rough": 0.48,
        "cloth_rough": 0.74,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 2.0,
    },
    {
        "id": "song-scholar-white",
        "name": "SK_SongScholarWhite",
        "src": r"d:\Downloads\82561cb80e36feeff4169cb50a11da29.glb",
        "height": 1.74,
        "target_tris": 12400,
        "skirt": True,
        "gait": "scholar",
        "tint_rule": "white_robe",
        "neutralize_q1": True,
        "skin_rough": 0.51,
        "cloth_rough": 0.66,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 2.0,
    },
    {
        "id": "song-woman-tan",
        "name": "SK_SongWomanTan",
        "src": r"d:\Downloads\585ec24953778d803896b2cd4e759161.glb",
        "height": 1.62,
        "target_tris": 12000,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "upper_garment",
        "skin_rough": 0.52,
        "cloth_rough": 0.78,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 1.8,
    },
    {
        "id": "song-lady-celadon",
        "name": "SK_SongLadyCeladon",
        "src": r"d:\Downloads\aa24f7890b1a49ff82691044525ced47.glb",
        "height": 1.63,
        "target_tris": 12200,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "cyan_beizi",
        "skin_rough": 0.50,
        "cloth_rough": 0.66,
        "fix_forehead": True,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 1.5,
    },
    {
        "id": "song-lady-ivory",
        "name": "SK_SongLadyIvory",
        "src": r"d:\Downloads\c90e63bf6b6b0782a55911d400507998.glb",
        "height": 1.64,
        "target_tris": 12000,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "cyan_beizi",
        "skin_rough": 0.50,
        "cloth_rough": 0.66,
        "fix_forehead": False,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 1.6,
        "add_feet": "silk_slippers",
    },
    {
        "id": "song-lady-plum",
        "name": "SK_SongLadyPlum",
        "src": r"d:\Downloads\5b4976a65b3ec7fd77485e2188743fb1.glb",
        "height": 1.64,
        "target_tris": 12000,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "cyan_beizi",
        "skin_rough": 0.50,
        "cloth_rough": 0.64,
        "fix_forehead": True,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 2.2,
        "add_feet": "silk_slippers",
    },
    {
        "id": "song-lady-cyan",
        "name": "SK_SongLadyCyan",
        "src": r"d:\Downloads\7dd004e892c03dee4111d38b42fa6034.glb",
        "height": 1.65,
        "target_tris": 12000,
        "skirt": True,
        "gait": "lady",
        "tint_rule": "cyan_beizi",
        "skin_rough": 0.50,
        "cloth_rough": 0.62,
        "fix_forehead": True,
        "eye_boost": True,
        "snip_subear": False,
        "adduct_deg": 1.5,
        "add_feet": "silk_slippers",
    },
    {
        "id": "song-elder-matron",
        "name": "SK_SongElderMatron",
        "src": r"d:\Downloads\711137d6e54cbf52468eb9562c86045f.glb",
        "height": 1.59,
        "target_tris": 12000,
        "skirt": True,
        "gait": "elder",
        "tint_rule": "green_jacket",
        "skin_rough": 0.56,
        "cloth_rough": 0.74,
        "fix_forehead": False,
        "eye_boost": False,
        "snip_subear": False,
        "adduct_deg": 1.6,
        "add_feet": "cloth_shoes",
    },
]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_and_normalize_hp(cfg):
    bpy.ops.import_scene.gltf(filepath=cfg["src"])
    obj = max([o for o in bpy.data.objects if o.type == 'MESH'], key=lambda o: len(o.data.vertices))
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

    # Auto-detect exact neck Z (narrowest X width in upper-torso band; children & hats accounted for!)
    is_child = cfg["gait"] == "child"
    has_pole = bool(cfg.get("has_pole_baskets"))
    if cfg["id"] in ("song-girl", "song-kid-straw", "song-boy-toddler"):
        z_lo_f, z_hi_f = 0.65, 0.78
    elif is_child:
        z_lo_f, z_hi_f = 0.72, 0.83
    elif cfg["id"] == "song-official":
        # Tall Futou adds ~8% height at top, so neck sits slightly lower in fraction
        z_lo_f, z_hi_f = 0.73, 0.82
    elif cfg["id"] == "song-laborer":
        # Wide bamboo hat brim near top; constrain x < 0.14 when scanning neck!
        z_lo_f, z_hi_f = 0.76, 0.85
    else:
        z_lo_f, z_hi_f = 0.76, 0.86

    best_w, neck_z = 999.0, H * (0.72 if is_child else 0.80)
    for z in np.linspace(H * z_lo_f, H * z_hi_f, 36):
        m = np.abs(coords[:, 2] - z) < 0.008
        if has_pole:
            m = m & (np.abs(coords[:, 0]) < 0.24)
        elif cfg["id"] == "song-laborer":
            m = m & (np.abs(coords[:, 0]) < 0.15)
        if m.any():
            w = float(coords[m, 0].max() - coords[m, 0].min())
            if w < best_w:
                best_w = w
                neck_z = float(z)

    head_h = H - neck_z
    chin_z = neck_z + head_h * 0.16
    eye_z = neck_z + head_h * (0.42 if cfg["id"] in ("song-official", "song-scholar") else 0.48)
    crown_z = H - head_h * 0.16

    eye_m = (np.abs(coords[:, 2] - eye_z) < 0.025) & (np.abs(coords[:, 0]) < 0.12)
    head_cy = 0.5 * (float(coords[eye_m, 1].min()) + float(coords[eye_m, 1].max())) if eye_m.any() else 0.0

    # Measure arm span cleanly (ignore bamboo pole/baskets on song-porter!)
    mid_m = (coords[:, 2] > H * 0.45) & (coords[:, 2] < H * 0.62)
    sh_m = (coords[:, 2] > neck_z - H * 0.09) & (coords[:, 2] < neck_z - H * 0.02)
    if has_pole:
        half_span_x = 0.30
        sh_half_x = 0.20
    else:
        half_span_x = float(np.abs(coords[mid_m, 0]).max()) if mid_m.any() else 0.25
        sh_half_x = float(np.percentile(np.abs(coords[sh_m, 0]), 92)) if sh_m.any() else 0.18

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

    if cfg.get("snip_subear"):
        neck_z, chin_z = lm["neck_z"], lm["chin_z"]
        del_v = [v for v in bm.verts if abs(v.co.x) > 0.068 and (neck_z + 0.010) < v.co.z < (chin_z + 0.032) and v.co.y < 0.015]
        if del_v:
            bmesh.ops.delete(bm, geom=del_v, context='VERTS')

    # Keep only main connected component (for pole-basket porter, keep any large component > 200 verts!)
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
        min_keep = 350 if cfg.get("has_pole_baskets") else 9999999
        drop_v = [v for c in comps[1:] if len(c) < min_keep for v in c]
        if drop_v:
            bmesh.ops.delete(bm, geom=drop_v, context='VERTS')

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(lp.data)
    bm.free()
    lp.data.update()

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


def has_procedural_strip(cfg):
    return bool(cfg.get("add_feet") or cfg.get("armor_kit"))


def classify_and_build_uvs(lp_obj, lm, albedo_1024, cfg):
    """3-Zone Semantic UV Packing matching WebGPU TSL Q1 selective cloth tinting:
      - Q0 [0.015..0.485, 0.015..0.485]: Single-island zero-seam portrait Head & Hair
      - Q1 [0.515..0.985, 0.015..0.485]: Dynamically Tintable Primary Song Garment
      - Q2+Q3 [0.015..0.985 (or 0.845 w/ strip), 0.515..0.985]: Untinted Skin/Hands,
        Inner Dress, Trousers, Leather, Boots, Cloak, Bamboo Baskets, Sculpted Shoes & Song Armor!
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
        # Keep bamboo pole/baskets out of Q0 head and Q1 tunic!
        if cfg.get("has_pole_baskets") and abs(c.x) > 0.34:
            continue
        # Keep wide bamboo hat brim cleanly in Q0 head for song-laborer
        if c.z >= neck_z - 0.010:
            poly_zone[pi] = 0
            continue
        vs = [me.vertices[vi].index for vi in poly.vertices]
        rgb = v_rgb[vs].mean(axis=0)
        r, g, b = float(rgb[0]), float(rgb[1]), float(rgb[2])
        lum = 0.299 * r + 0.587 * g + 0.114 * b
        # Never tint bare hands (skip for official_robe whose golden sleeves sit in arm-side band!)
        if rule != "official_robe":
            is_hand_skin = (r > b + 0.055) and (r > 0.42) and (g > 0.30) and (c.z > H * 0.32) and (c.z < H * 0.60) and (abs(c.x) > lm["sh_half_x"] * 0.68)
            if is_hand_skin:
                continue

        if rule == "cyan_beizi":
            if (g > r + 0.012) and (b > r + 0.015) and (lum > 0.20):
                poly_zone[pi] = 1
        elif rule == "teal_dress":
            if (b > r + 0.040) and (lum < 0.62):
                poly_zone[pi] = 1
        elif rule == "upper_garment":
            if c.z >= waist_z - 0.03 and lum > 0.18:
                poly_zone[pi] = 1
        elif rule == "upper_blouse":
            # song-peasant-woman: light hemp upper blouse (above waist, warm bright fabric, excluding dark trousers!)
            if (c.z > H * 0.54) and (lum > 0.32):
                poly_zone[pi] = 1
        elif rule == "green_jacket":
            if (g >= r - 0.005) and (g > b + 0.008) and (c.z > H * 0.42):
                poly_zone[pi] = 1
        elif rule == "outer_vest_robe":
            if (lum < 0.52) and (lum > 0.10) and (c.z > 0.08):
                poly_zone[pi] = 1
        elif rule == "official_robe":
            # song-official: ENTIRE warm yellow-ochre round-collar robe + wide sleeves
            # (exclude cool jade belt plaques, black boots, white inner collar, and tiny fingertips in rear!)
            in_belt = (H * 0.550 < c.z < H * 0.620) and (r - b < 0.16)
            is_white_collar = (c.z > neck_z - 0.075) and (lum > 0.65) and (abs(r - b) < 0.09)
            is_back_hand = (c.y > 0.06) and (H * 0.40 < c.z < H * 0.54) and (r - g < 0.14) and (r - b < 0.14)
            if (not in_belt) and (not is_white_collar) and (not is_back_hand) and (c.z > H * 0.085) and (r > b + 0.045) and (lum > 0.14):
                poly_zone[pi] = 1
        elif rule == "scholar_robe":
            # song-scholar: cool celadon-blue wide-sleeve Daoist robe (exclude white sash, white inner collar, dark hair/boots!)
            is_white_sash = (lum > 0.64) and (abs(b - r) < 0.05)
            if (not is_white_sash) and (c.z > H * 0.075) and (b > r + 0.015) and (lum > 0.16):
                poly_zone[pi] = 1
        elif rule == "monk_robe":
            # song-monk: gray inner monastic robe (keep vibrant saffron-orange kasaya on left shoulder/drape untinted!)
            is_saffron = (r > b + 0.14) and (r > g + 0.05)
            if (not is_saffron) and (c.z > H * 0.075) and (lum > 0.18) and (lum < 0.65):
                poly_zone[pi] = 1
        elif rule == "indigo_tunic":
            if (b > r + 0.025) and (lum > 0.11) and (c.z > H * 0.24):
                poly_zone[pi] = 1
        elif rule == "commoner_tunic":
            # song-commoner: ENTIRE indigo work jacket including shaded pleats & lower hem flaps
            # (exclude cream shoulder sack, dark waist sash, dark gray trousers & hands!)
            is_shoulder_sack = (lum > 0.46) and (abs(b - r) < 0.05) and (c.z > H * 0.60)
            is_waist_sash = (H * 0.53 < c.z < H * 0.60) and (b - r < 0.025)
            if (not is_shoulder_sack) and (not is_waist_sash) and (c.z > H * 0.40) and (b > r + 0.008) and (lum > 0.05):
                poly_zone[pi] = 1
        elif rule == "laborer_top":
            # song-laborer: short-sleeved white/hemp work tunic above waist (z > 0.49H, excluding tanned arms!)
            is_arm_skin = (r > b + 0.045) and (abs(c.x) > 0.18) and (c.z < H * 0.72)
            if (not is_arm_skin) and (c.z > H * 0.49) and (lum > 0.48) and (abs(r - b) < 0.08):
                poly_zone[pi] = 1
        elif rule == "porter_tunic":
            # song-porter: indigo belted work tunic (|x|<0.34, z > 0.43H, B > R + 0.03)
            if (abs(c.x) < 0.34) and (c.z > H * 0.43) and (b > r + 0.030) and (lum > 0.12):
                poly_zone[pi] = 1
        elif rule == "cyan_tunic":
            if (g > r + 0.015) and (b > r + 0.010) and (c.z > H * 0.40):
                poly_zone[pi] = 1
        elif rule == "pink_top":
            if (c.z > H * 0.50) and (r > g + 0.020) and (lum > 0.35):
                poly_zone[pi] = 1
        elif rule == "kid_tunic":
            if (c.z > H * 0.42) and (lum > 0.28):
                poly_zone[pi] = 1
        elif rule == "white_robe":
            # song-scholar-white: outer white/silver scholar robe (exclude teal waist belt where b > r + 0.04 & lum < 0.55)
            is_teal_belt = (b > r + 0.035) and (lum < 0.56) and (H * 0.52 < c.z < H * 0.66)
            if (not is_teal_belt) and (c.z > H * 0.06) and (lum > 0.40):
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
    # Reserve clean right-hand strip u in [0.855..0.995] in Q2+Q3 for sculpted shoes or Song armor!
    q23_w = 0.830 if has_procedural_strip(cfg) else 0.970
    unwrap_zone_rect(2, 0.015, 0.515, q23_w, 0.470)

    # Zero-seam single-island continuous portrait UV in Q0 [0.015..0.485]^2!
    # For wide-brimmed hats (official Futou wings / laborer bamboo hat), unwrap hat separately via smart_project?
    # Cylindrical projection handles both smoothly as long as wide-angle wraps are clamped nicely!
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


def paint_procedural_strip(out, nrm, rough, metal, cfg):
    """Paints 4 crisp PBR swatches into reserved untinted right strip u in [0.855..1.0], v in [0.500..1.0]."""
    S = ATLAS_SIZE
    x0, x1 = int(0.855 * S), S
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)

    def fill_band(v0, v1, col_rgb, r_val, m_val=0.0, pattern=None):
        y0, y1 = int(v0 * S), int(v1 * S)
        h, w = y1 - y0, x1 - x0
        ly = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None]
        lx = np.linspace(0.0, 1.0, w, dtype=np.float32)[None, :]
        c = np.broadcast_to(np.array(col_rgb, dtype=np.float32)[None, None, :], (h, w, 3)).copy()
        nm = np.broadcast_to(np.array([0.5, 0.5, 1.0], dtype=np.float32)[None, None, :], (h, w, 3)).copy()
        rg = np.full((h, w), r_val, dtype=np.float32)
        mt = np.full((h, w), m_val, dtype=np.float32)

        if pattern == "cloth_weave":
            wv = (np.sin(lx * 75.0) * np.sin(ly * 75.0)) * 0.014
            c = np.clip(c + wv[:, :, None], 0.0, 1.0)
        elif pattern == "silk_damask":
            wv = (np.sin(lx * 38.0 + ly * 24.0) * np.cos(ly * 42.0)) * 0.018
            c = np.clip(c + wv[:, :, None], 0.0, 1.0)
            rg = np.clip(rg - wv * 1.4, 0.35, 0.72)
        elif pattern == "layered_sole":
            # Traditional Northern Song stitched multi-layer cloth sole (千层底)
            st = np.sin(ly * 48.0 * math.pi) * 0.032 + np.sin(lx * 90.0) * 0.010
            c = np.clip(c + st[:, :, None], 0.0, 1.0)
            nm[:, :, 1] = np.clip(0.5 + np.cos(ly * 48.0 * math.pi) * 0.09, 0.0, 1.0)
        elif pattern == "lamellar_iron":
            # Overlapping Northern Song iron lamellar armor scales (宋制鱼鳞/札甲片 + 铆钉!)
            row_ph = (ly * 14.0) % 1.0
            col_ph = (lx * 10.0 + (np.floor(ly * 14.0) % 2.0) * 0.5) % 1.0
            row_edge = np.exp(-((row_ph - 0.06) / 0.055) ** 2)
            col_edge = np.exp(-((col_ph - 0.05) / 0.045) ** 2)
            rivet = np.exp(-(((col_ph - 0.50) ** 2 + (row_ph - 0.45) ** 2) / 0.012))
            shade = 1.0 - row_edge * 0.42 - col_edge * 0.24 + rivet * 0.28 + (row_ph - 0.5) * 0.14
            c = np.clip(c * shade[:, :, None], 0.04, 0.92)
            nm[:, :, 1] = np.clip(0.5 + (row_edge * 0.28 - 0.06), 0.1, 0.9)
            nm[:, :, 0] = np.clip(0.5 + (col_edge * 0.16), 0.1, 0.9)
            rg = np.clip(rg + row_edge * 0.18 - rivet * 0.10, 0.18, 0.65)
        elif pattern == "gilded_brass":
            sheen = np.sin(lx * 18.0 + ly * 12.0) * 0.04
            c = np.clip(c + sheen[:, :, None], 0.0, 1.0)
            rg = np.clip(rg - sheen * 0.5, 0.16, 0.40)
        elif pattern == "plume_crimson":
            strands = np.sin(lx * 110.0) * 0.065 + np.sin(ly * 28.0) * 0.025
            c = np.clip(c + strands[:, :, None], 0.02, 0.95)
            nm[:, :, 0] = np.clip(0.5 + np.cos(lx * 110.0) * 0.10, 0.1, 0.9)

        out[y0:y1, x0:x1] = c
        nrm[y0:y1, x0:x1] = nm
        rough[y0:y1, x0:x1] = rg
        metal[y0:y1, x0:x1] = mt

    feet_mode = cfg.get("add_feet")
    armor_mode = cfg.get("armor_kit")

    if feet_mode == "cloth_shoes":
        # Swatch 0 [0.505..0.630]: Dark Song charcoal-brown cloth shoe upper
        fill_band(0.505, 0.630, (0.145, 0.138, 0.134), 0.80, 0.0, "cloth_weave")
        # Swatch 1 [0.630..0.755]: Dark woven shoe collar trim binding
        fill_band(0.630, 0.755, (0.095, 0.090, 0.090), 0.78, 0.0, "cloth_weave")
        # Swatch 2 [0.755..0.875]: Warm off-white layered cloth sole (千层底)
        fill_band(0.755, 0.875, (0.82, 0.78, 0.70), 0.86, 0.0, "layered_sole")
        # Swatch 3 [0.875..0.998]: Warm porcelain-tan natural ankle skin
        fill_band(0.875, 0.998, (0.76, 0.61, 0.52), 0.52, 0.0, None)
    elif feet_mode == "silk_slippers":
        # Swatch 0 [0.505..0.630]: Warm ivory-pearl brocade Song silk slipper upper
        fill_band(0.505, 0.630, (0.86, 0.83, 0.77), 0.54, 0.0, "silk_damask")
        # Swatch 1 [0.630..0.755]: Deep Song teal-jade silk piping & cloud-toe embroidery
        fill_band(0.630, 0.755, (0.15, 0.37, 0.43), 0.48, 0.0, "silk_damask")
        # Swatch 2 [0.755..0.875]: Warm cream layered cloth sole (千层底)
        fill_band(0.755, 0.875, (0.84, 0.80, 0.72), 0.84, 0.0, "layered_sole")
        # Swatch 3 [0.875..0.998]: Soft ivory Song silk sock (白绫袜)
        fill_band(0.875, 0.998, (0.90, 0.88, 0.84), 0.64, 0.0, "silk_damask")
    elif armor_mode in ("heavy_guard", "light_patrol"):
        # Swatch 0 [0.505..0.630]: Forged Gunmetal Iron Lamellar Steel (玄铁札甲)
        fill_band(0.505, 0.630, (0.27, 0.29, 0.33), 0.33, 0.78, "lamellar_iron")
        # Swatch 1 [0.630..0.755]: Gilded Song Brass / Bronze Trim & Heart-Guard Mirror (鎏金护心镜)
        fill_band(0.630, 0.755, (0.86, 0.67, 0.28), 0.25, 0.88, "gilded_brass")
        # Swatch 2 [0.755..0.875]: Imperial Crimson Horsehair Plume & Armor Lacing (红缨/甲绦)
        fill_band(0.755, 0.875, (0.70, 0.11, 0.10), 0.60, 0.02, "plume_crimson")
        # Swatch 3 [0.875..0.998]: Dark Lacquered Iron/Leather War Belt & Helm Shell (黑漆铁笠/蹀躞带)
        fill_band(0.875, 0.998, (0.14, 0.12, 0.115), 0.38, 0.32, "cloth_weave")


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

    if cfg["id"] in ("song-lady", "song-lady-cloak", "song-woman", "song-woman-tan", "song-lady-ivory", "song-lady-plum", "song-lady-cyan", "song-lady-celadon"):
        warm0 = np.clip(np.power(np.clip(q0, 0.001, 1.0), 0.96) * np.array([1.045, 0.99, 0.945], dtype=np.float32), 0, 1)
        q0 = q0 * (1.0 - skin0[:, :, None] * 0.65) + warm0 * (skin0[:, :, None] * 0.65)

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
        flat_n = np.array([0.5, 0.5, 1.0], dtype=np.float32)
        n0[v_a:v_b, u_a:u_b] = n0[v_a:v_b, u_a:u_b] * (1.0 - fw[:, :, None] * 0.85) + flat_n[None, None, :] * (fw[:, :, None] * 0.85)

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

    # --- Q1 Tintable Primary Song Garment [0:H, H:S] ---
    q1 = out[0:H, H:S].copy()
    valid1 = (q1.max(axis=2) > 0.04)
    if valid1.any():
        avg1 = q1[valid1].mean(axis=0)
        q1[~valid1] = avg1
        lum1 = q1[:, :, 0] * 0.299 + q1[:, :, 1] * 0.587 + q1[:, :, 2] * 0.114
        med_lum = float(np.median(lum1[valid1]))

        if cfg.get("clean_official_chest"):
            # Northern Song court robes were solid-color silk damask (no Ming chest rank badge!).
            # Smoothly lift any dark blurry AI chest-blob pixels back to clean silk fold luminance!
            dark_blob = valid1 & (lum1 < med_lum * 0.76)
            if dark_blob.any():
                target_l = np.clip(med_lum * 0.90 + (lum1 - med_lum * 0.76) * 0.25, 0.35, 0.90)
                ratio = target_l / np.maximum(0.05, lum1)
                q1[dark_blob] = np.clip(q1[dark_blob] * ratio[dark_blob, None], 0.0, 0.96)
                lum1 = q1[:, :, 0] * 0.299 + q1[:, :, 1] * 0.587 + q1[:, :, 2] * 0.114

        if cfg.get("neutralize_q1"):
            # Desaturate toward clean luminous cloth (preserving every sculpted fold!) so WebGPU
            # Song rank/garrison/citizen tinting produces pure historical colors without muddy bleed!
            scale_l = min(1.85, 0.74 / max(0.18, med_lum))
            l_norm = np.clip(np.power(np.clip(lum1, 0.01, 1.0), 0.88) * scale_l, 0.18, 0.95)
            def_tint = cfg.get("default_q1_tint")
            if def_tint is not None:
                # Give Blender review renders & untinted fallback an authentic Song default hue!
                tint_vec = np.array(def_tint, dtype=np.float32)[None, None, :]
                q1 = np.clip(l_norm[:, :, None] * (0.28 + 0.92 * tint_vec), 0.0, 0.96)
            else:
                # Neutral warm silk base (0.98, 0.96, 0.93) -> multiplies cleanly with ANY Song dye!
                q1 = np.clip(l_norm[:, :, None] * np.array([0.98, 0.96, 0.93], dtype=np.float32)[None, None, :], 0.0, 0.96)
        else:
            q1_lum = float(avg1[0] * 0.3 + avg1[1] * 0.59 + avg1[2] * 0.11)
            if q1_lum < 0.66:
                boost = min(1.55, 0.70 / max(0.18, q1_lum))
                q1 = np.clip(np.power(np.clip(q1, 0.001, 1.0), 0.85) * boost * 0.90, 0.0, 0.96)

    out[0:H, H:S] = q1
    rough[0:H, H:S] = cfg["cloth_rough"]

    # --- Q2+Q3 Untinted Body [H:S, 0:S] ---
    x_body_end = int(0.850 * S) if has_procedural_strip(cfg) else S
    q23 = out[H:S, 0:x_body_end].copy()
    valid23 = (q23.max(axis=2) > 0.03)
    if valid23.any():
        q23[~valid23] = q23[valid23].mean(axis=0)
    out[H:S, 0:x_body_end] = np.clip(q23, 0, 1)

    if cfg["id"] in ("song-guard", "song-patrol"):
        lum23 = q23[:, :, 0] * 0.3 + q23[:, :, 1] * 0.59 + q23[:, :, 2] * 0.11
        rough[H:S, 0:x_body_end] = np.where(lum23 < 0.18, 0.38, cfg["cloth_rough"]).astype(np.float32)

    if has_procedural_strip(cfg):
        paint_procedural_strip(out, nrm, rough, metal, cfg)

    diff_rgba = np.ones((S, S, 4), dtype=np.float32)
    diff_rgba[:, :, :3] = np.clip(out, 0, 1)
    nrm_rgba = np.ones((S, S, 4), dtype=np.float32)
    nrm_rgba[:, :, :3] = np.clip(nrm, 0, 1)
    orm_rgba = np.ones((S, S, 4), dtype=np.float32)
    orm_rgba[:, :, 0] = 1.0
    orm_rgba[:, :, 1] = np.clip(rough, 0.05, 0.94)
    orm_rgba[:, :, 2] = np.clip(metal, 0.0, 0.96)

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


# ============================================================================
# BMesh Swatch Helper for Procedural Song Shoes & Armor Parts
# ============================================================================
def _swatch_uv(swatch_idx, u01, v01):
    # Matches paint_procedural_strip bands inside u in [0.870..0.985]
    bands = [
        (0.518, 0.618),  # Swatch 0
        (0.642, 0.742),  # Swatch 1
        (0.768, 0.862),  # Swatch 2
        (0.888, 0.985),  # Swatch 3
    ]
    vb0, vb1 = bands[swatch_idx]
    return (0.870 + u01 * 0.115, vb0 + v01 * (vb1 - vb0))


def _set_face_uv_col(face, uv_layer, col_layer, swatch_idx, u_vals, v_vals, col_rgba=(1.0, 1.0, 1.0, 1.0)):
    face.smooth = True
    for idx, loop in enumerate(face.loops):
        u01 = u_vals[idx] if idx < len(u_vals) else 0.5
        v01 = v_vals[idx] if idx < len(v_vals) else 0.5
        loop[uv_layer].uv = _swatch_uv(swatch_idx, u01, v01)
        loop[col_layer] = col_rgba


def _add_loft_ring_shell(bm, uv_layer, col_layer, rings, swatch_per_ring, closed_u=True, cap_bottom=None, cap_top=None, col_per_ring=None):
    """Creates a smooth manifold loft from list of rings (each ring = list of Vector) and returns created verts."""
    n_rings = len(rings)
    n_seg = len(rings[0])
    v_rings = [[bm.verts.new(p) for p in r] for r in rings]
    all_v = [v for r in v_rings for v in r]

    for ri in range(n_rings - 1):
        sw = swatch_per_ring[ri]
        col = col_per_ring[ri] if col_per_ring else (1.0, 1.0, 1.0, 1.0)
        count_u = n_seg if closed_u else (n_seg - 1)
        for si in range(count_u):
            sn = (si + 1) % n_seg
            vs = (v_rings[ri][si], v_rings[ri][sn], v_rings[ri + 1][sn], v_rings[ri + 1][si])
            try:
                f = bm.faces.new(vs)
                u0 = si / float(max(1, count_u))
                u1 = (si + 1) / float(max(1, count_u))
                v0 = ri / float(max(1, n_rings - 1))
                v1 = (ri + 1) / float(max(1, n_rings - 1))
                _set_face_uv_col(f, uv_layer, col_layer, sw, [u0, u1, u1, u0], [v0, v0, v1, v1], col)
            except ValueError:
                pass

    if cap_bottom is not None:
        sw, col = cap_bottom
        ctr = sum(rings[0], Vector((0, 0, 0))) / float(n_seg)
        vc = bm.verts.new(ctr)
        all_v.append(vc)
        for si in range(n_seg):
            sn = (si + 1) % n_seg
            try:
                f = bm.faces.new((vc, v_rings[0][sn], v_rings[0][si]))
                _set_face_uv_col(f, uv_layer, col_layer, sw, [0.5, 0.7, 0.3], [0.5, 0.7, 0.7], col)
            except ValueError:
                pass

    if cap_top is not None:
        sw, col = cap_top
        ctr = sum(rings[-1], Vector((0, 0, 0))) / float(n_seg)
        vc = bm.verts.new(ctr)
        all_v.append(vc)
        for si in range(n_seg):
            sn = (si + 1) % n_seg
            try:
                f = bm.faces.new((vc, v_rings[-1][si], v_rings[-1][sn]))
                _set_face_uv_col(f, uv_layer, col_layer, sw, [0.5, 0.3, 0.7], [0.5, 0.7, 0.7], col)
            except ValueError:
                pass

    return all_v


# ============================================================================
# 1. Sculpt & Attach Authentic Northern Song Shoes + Ankles
#    (song-woman: charcoal cloth shoes w/ pale soles & bare ankles;
#     song-lady-cloak: ivory-pearl & teal-piped cloud-toe silk slippers!)
# ============================================================================
def sculpt_and_attach_song_feet(lp_obj, lm, cfg):
    mode = cfg.get("add_feet")
    if not mode:
        return {}

    me = lp_obj.data
    H = lm["H"]
    is_slipper = (mode == "silk_slippers")
    lift_z = 0.050 if is_slipper else 0.072
    sc_body = (H - lift_z) / H

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()

    # Step 1: Delete flat horizontal bottom skirt cap faces (and on cloak, trim the dark floor-puddle 2.2cm rim!)
    if is_slipper:
        cap_faces = [f for f in bm.faces if f.calc_center_median().z < 0.022 or (f.calc_center_median().z < 0.042 and f.normal.z < -0.35)]
    else:
        cap_faces = [f for f in bm.faces if f.calc_center_median().z < 0.026 and f.normal.z < -0.65]
    if cap_faces:
        bmesh.ops.delete(bm, geom=cap_faces, context='FACES')
    # Delete any newly isolated verts
    iso_v = [v for v in bm.verts if not v.link_faces]
    if iso_v:
        bmesh.ops.delete(bm, geom=iso_v, context='VERTS')

    # Step 2: Extrude open bottom hem loop cleanly inward & upward so inner lining NEVER pokes out!
    hem_edges = [e for e in bm.edges if e.is_boundary and e.verts[0].co.z < 0.07 and e.verts[1].co.z < 0.07]
    if hem_edges:
        ret = bmesh.ops.extrude_edge_only(bm, edges=hem_edges)
        new_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
        new_faces = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMFace)]
        in_xy = 0.72 if is_slipper else 0.84
        up_z = 0.085 if is_slipper else 0.055
        vcol_in = (0.76, 0.80, 0.82, 1.0) if is_slipper else (0.48, 0.46, 0.44, 1.0)
        for v in new_verts:
            v.co.x *= in_xy
            v.co.y *= in_xy
            v.co.z += up_z
        for f in new_faces:
            f.smooth = True
            for lp in f.loops:
                lp[col_layer] = vcol_in

    # Step 3: Lift & proportionally scale footless body back to exact H, and refine front skirt hem clearance!
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if is_slipper:
            # song-lady-cloak: retract floor puddle slightly on front-lower fold & arch front hem gently so
            # embroidered silk slippers peek gracefully out while keeping majestic trailing back pleats!
            if z < 0.16:
                tz = (1.0 - z / 0.16) ** 1.6
                if y < -0.145:
                    y = y + (-0.155 - y) * 0.62 * tz
                if y < -0.02 and abs(x) < 0.20:
                    arch = math.exp(-((x / 0.14) ** 2))
                    z += 0.024 * tz * arch
        else:
            # song-woman: subtly taper the stiff rigid front lower hem inward 12% so toes read cleanly!
            if z < 0.28 and y < -0.10:
                tz = (1.0 - z / 0.28) ** 1.4
                y = y * (1.0 - 0.14 * tz)

        v.co.x = x * sc_body
        v.co.y = y * sc_body
        v.co.z = lift_z + z * sc_body

    # Update landmarks cleanly so armature & review cameras stay millimeter-accurate!
    for k in ("neck_z", "chin_z", "eye_z", "crown_z"):
        lm[k] = lift_z + lm[k] * sc_body
    for k in ("sh_half_x", "half_span_x", "neck_w"):
        lm[k] = lm[k] * sc_body
    lm["head_cy"] = lm["head_cy"] * sc_body

    # Step 4: Sculpt anatomical Left & Right Northern Song Shoes + Layered Soles + Ankles!
    ankle_x_abs = 0.062 if is_slipper else 0.064
    ankle_y = -0.032 if is_slipper else -0.008
    toe_len = 0.242 if is_slipper else 0.236
    heel_back = 0.056
    lm["ankle_x"] = ankle_x_abs
    lm["ankle_y"] = ankle_y

    # Track vertex roles via temporary custom int layer on BMesh so indices survive cleanly!
    tag_layer = bm.verts.layers.int.new("special_w")

    for side in (1, -1):
        # 1 = Left (+x), -1 = Right (-x)
        foot_tag = 1 if side > 0 else 2   # 1=foot_L, 2=foot_R
        shin_tag = 3 if side > 0 else 4   # 3=shin_L, 4=shin_R
        cx = side * ankle_x_abs
        yaw = side * math.radians(8.5)  # natural slight toe-out stance!
        cy_a, sy_a = math.cos(yaw), math.sin(yaw)

        def to_world(lx, ly, lz):
            # Local foot space: +ly = heel backward, -ly = toe forward, +lx = medial/outer
            rx = lx * cy_a - ly * sy_a
            ry = lx * sy_a + ly * cy_a
            return Vector((cx + rx, ankle_y + ry, lz))

        # Footprint cross-section outline in local foot space (t=0 heel back .. t=1 toe tip)
        # Parameterize around perimeter angle phi in [0..2*pi):
        # phi=0 -> front toe (-ly), phi=pi -> back heel (+ly)
        n_phi = 24
        phis = [i * math.tau / n_phi for i in range(n_phi)]

        def foot_xy_at(phi, scale_w=1.0, scale_l=1.0):
            # Smooth anatomical Song shoe footprint (wider at ball, gently tapered almond toe, snug heel!)
            c = math.cos(phi)  # +1 at toe tip, -1 at heel back
            s = math.sin(phi)  # +/-1 left/right sides
            t = 0.5 * (c + 1.0)  # 0 at heel .. 1 at toe
            # Half-width profile along length t:
            if t < 0.22:
                hw = 0.028 + 0.005 * (t / 0.22)
            elif t < 0.52:
                # graceful arch waist
                u = (t - 0.22) / 0.30
                hw = 0.033 - 0.003 * math.sin(u * math.pi) + 0.006 * u
            elif t < 0.78:
                u = (t - 0.52) / 0.26
                hw = 0.039 + (0.002 if not is_slipper else -0.001) * math.sin(u * math.pi)
            else:
                u = (t - 0.78) / 0.22
                hw = (0.039 if not is_slipper else 0.037) * ((1.0 - u) ** 0.52 + 0.04)
            # Subtle big-toe medial curve asymmetry
            asym = 1.0 + 0.07 * (-side * s) * math.exp(-((t - 0.78) / 0.18) ** 2)
            lx = s * hw * asym * scale_w
            # ly: heel_back (+0.056) down to -(toe_len - heel_back) (-0.184)
            ly_heel = heel_back * scale_l
            ly_toe = -(toe_len - heel_back) * scale_l
            ly = ly_heel + t * (ly_toe - ly_heel)
            return lx, ly, t

        def sole_lift_at(t):
            # Authentic subtle Song upturned toe (higher cloud-toe curl on silk_slippers!)
            if is_slipper:
                if t <= 0.72:
                    return 0.0
                u = (t - 0.72) / 0.28
                return 0.018 * (u ** 2.1)
            else:
                if t <= 0.80:
                    return 0.0
                u = (t - 0.80) / 0.20
                return 0.007 * (u ** 2.0)

        # Build 7 vertical loft rings for shoe sole + upper + piped collar rim!
        sole_h = 0.0115 if is_slipper else 0.0125
        rings_shoe = []
        # Ring 0: bottom sole flat on ground
        r0, r1, r2, r3, r4, r5, r6 = [], [], [], [], [], [], []
        for phi in phis:
            lx0, ly0, t = foot_xy_at(phi, 0.96, 0.985)
            lx1, ly1, _ = foot_xy_at(phi, 1.01, 1.00)
            lx2, ly2, _ = foot_xy_at(phi, 0.975, 0.99)
            lx3, ly3, _ = foot_xy_at(phi, 0.93, 0.965)
            lx4, ly4, _ = foot_xy_at(phi, 0.82, 0.92)
            lx5, ly5, _ = foot_xy_at(phi, 0.72, 0.84)
            sl = sole_lift_at(t)

            # Collar height profile: high heel counter (0.052), low side quarter (0.036), closed dome over toe!
            if t < 0.56:
                u_q = t / 0.56
                z_col = 0.052 - 0.016 * math.sin(u_q * math.pi)
            else:
                u_t = (t - 0.56) / 0.44
                z_col = 0.044 * (1.0 - 0.42 * (u_t ** 1.3)) + sl * 0.75
                if is_slipper and t > 0.84:
                    z_col += 0.012 * ((t - 0.84) / 0.16) ** 1.2

            r0.append(to_world(lx0, ly0, sl))
            r1.append(to_world(lx1, ly1, sl + 0.003))
            r2.append(to_world(lx1, ly1, sl + sole_h))
            r3.append(to_world(lx2, ly2, sl + sole_h + 0.0025))
            r4.append(to_world(lx3, ly3, sl + sole_h + (z_col - sole_h) * 0.58))
            r5.append(to_world(lx4, ly4, max(sl + sole_h + 0.008, z_col - 0.004)))
            # Top inner-tucked collar rim (closes gently over toe box!)
            if t >= 0.58:
                # Toe-box dome pulls sharply toward centerline
                pull = 0.22 + 0.55 * (1.0 - (t - 0.58) / 0.42)
                r6.append(to_world(lx4 * pull, ly4, z_col + 0.004))
            else:
                r6.append(to_world(lx5, ly5, z_col))

        rings_shoe = [r0, r1, r2, r3, r4, r5, r6]
        # Swatch per quad band:
        # 0->1, 1->2: Swatch 2 (Layered pale cloth sole)
        # 2->3: Swatch 0 (Lower shoe upper welt)
        # 3->4, 4->5: Swatch 0 (Main shoe upper)
        # 5->6: Swatch 1 (Piped collar trim / teal embroidery trim on slippers!)
        sw_rings = [2, 2, 0, 0, 0, 1]
        col_rings = [
            (0.84, 0.82, 0.80, 1.0),
            (0.98, 0.98, 0.98, 1.0),
            (0.92, 0.92, 0.92, 1.0),
            (1.00, 1.00, 1.00, 1.0),
            (0.98, 0.98, 0.98, 1.0),
            (0.96, 0.96, 0.96, 1.0),
        ]
        shoe_verts = _add_loft_ring_shell(
            bm, uv_layer, col_layer,
            rings_shoe, sw_rings,
            closed_u=True,
            cap_bottom=(2, (0.72, 0.70, 0.68, 1.0)),
            cap_top=(0, (0.85, 0.84, 0.82, 1.0)),
            col_per_ring=col_rings,
        )
        # For silk_slippers, highlight the upturned cloud-toe crest tip in teal-jade embroidery (Swatch 1)!
        if is_slipper:
            for v in shoe_verts:
                v[tag_layer] = foot_tag
            for f in bm.faces:
                if all(v[tag_layer] == foot_tag for v in f.verts):
                    fc = f.calc_center_median()
                    # Front-most 4cm upturned cloud tip above sole
                    if fc.y < ankle_y - (toe_len - heel_back) + 0.042 and fc.z > sole_h + 0.010:
                        for lp in f.loops:
                            lp[uv_layer].uv = _swatch_uv(1, 0.5, 0.5)
        else:
            for v in shoe_verts:
                v[tag_layer] = foot_tag

        # Sculpt anatomical instep + slender ankle + lower shin rising cleanly up inside the skirt!
        n_ang = 16
        angs = [i * math.tau / n_ang for i in range(n_ang)]
        # (z, rx, ry, y_shift, vcol_ao)
        ankle_specs = [
            (0.022, 0.027, 0.056, -0.026, 0.72),  # Lower instep tucked inside shoe vamp
            (0.044, 0.027, 0.044, -0.014, 0.84),  # Upper instep at collar opening
            (0.070, 0.026, 0.031, -0.002, 0.98),  # Slim anatomical ankle
            (0.115, 0.030, 0.034,  0.002, 0.96),  # Lower shin (visible just below skirt hem!)
            (0.175, 0.035, 0.039,  0.005, 0.78),  # Mid shin shadowed inside skirt
            (0.245, 0.040, 0.043,  0.008, 0.62),  # Upper calf safely hidden inside skirt
        ]
        rings_ank = []
        col_ank = []
        for az, rx, ry, ys, ao in ankle_specs:
            ring = [to_world(math.cos(a) * rx, math.sin(a) * ry + ys, az) for a in angs]
            rings_ank.append(ring)
            col_ank.append((ao, ao, ao, 1.0))

        ank_verts = _add_loft_ring_shell(
            bm, uv_layer, col_layer,
            rings_ank, [3] * (len(rings_ank) - 1),
            closed_u=True,
            cap_bottom=(3, (0.70, 0.68, 0.66, 1.0)),
            cap_top=(3, (0.58, 0.56, 0.54, 1.0)),
            col_per_ring=col_ank,
        )
        for v in ank_verts:
            v[tag_layer] = foot_tag if v.co.z < 0.075 else shin_tag

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    special_w = {}
    tag_map = {1: "foot_L", 2: "foot_R", 3: "shin_L", 4: "shin_R"}
    for i, v in enumerate(bm.verts):
        tval = v[tag_layer]
        if tval in tag_map:
            special_w[i] = tag_map[tval]
    bm.verts.layers.int.remove(tag_layer)

    bm.to_mesh(me)
    bm.free()
    me.validate(verbose=False)
    me.update()
    print(f"[{cfg['id']}] Sculpted Song feet ({mode}): total_verts={len(me.vertices)}, tagged_foot_verts={len(special_w)}, minZ={min(v.co.z for v in me.vertices):.4f}")
    return special_w


# ============================================================================
# 2. Sculpt & Attach Authentic Northern Song Soldier Armor Kits
#    - heavy_guard (song-guard): Iron Helmet (兜鍪+顿项+红缨) + Lamellar Cuirass +
#      Gilded Heart-Guard Mirror (护心镜) + Shoulder Pauldrons (披膊) +
#      Armored Waist Belt (蹀躞带) + 4-Panel Lamellar Tassets (腿裙)!
#    - light_patrol (song-patrol): Iconic Song Conical War Hat (铁笠/漆笠兜鍪) +
#      Light Brigandine Cuirass + Gilded Heart-Guard Mirror + Armored Waist Belt!
# ============================================================================
def sculpt_and_attach_song_armor(lp_obj, lm, cfg):
    mode = cfg.get("armor_kit")
    if not mode:
        return {}

    me = lp_obj.data
    H = lm["H"]
    is_heavy = (mode == "heavy_guard")

    # Build BVH on base body for millimeter-accurate flush armor fitting!
    depsgraph = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(lp_obj, depsgraph)

    def sample_body_radius(cz, cy0, ang, max_r=0.22, fallback_rx=0.175, fallback_ry=0.130):
        # Cast ray outward from torso centerline (0, cy0, cz) to find outer surface radius!
        dx, dy = math.cos(ang), math.sin(ang)
        # Cast inward from outside so we ALWAYS hit the outermost torso surface (ignoring arms via x clamp!)
        r_start = max_r + 0.08
        origin = Vector((dx * r_start, cy0 + dy * r_start, cz))
        direction = Vector((-dx, -dy, 0.0))
        hit, _, _, dist = bvh.ray_cast(origin, direction, r_start)
        if hit is not None:
            r_hit = math.hypot(hit.x, hit.y - cy0)
            if 0.06 < r_hit < max_r:
                return r_hit
        # Smooth anatomical ellipsoid fallback
        return 1.0 / math.hypot(dx / fallback_rx, dy / fallback_ry)

    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.verify()
    tag_layer = bm.verts.layers.int.new("special_w")

    # First tuck the soldier's topknot smoothly down inside the helmet crown so ZERO hair pokes out!
    crown_cap_z = lm["eye_z"] + 0.065
    for v in bm.verts:
        if v.co.z > crown_cap_z:
            v.co.z = crown_cap_z + (v.co.z - crown_cap_z) * 0.20

    # Measure head center cleanly
    head_cy = lm["head_cy"]
    eye_z = lm["eye_z"]
    neck_z = lm["neck_z"]
    torso_cy = -0.012

    # --- A. Sculpted Northern Song Lamellar Cuirass (宋制札甲胸背甲) ---
    # Wraps z in [1.03..1.42] (heavy) or [1.05..1.40] (light) flush +14mm outside body!
    n_seg = 32
    angs = [i * math.tau / n_seg for i in range(n_seg)]
    z_bot = H * (0.575 if is_heavy else 0.590)
    z_top = H * (0.790 if is_heavy else 0.778)
    n_z = 11
    zs_c = np.linspace(z_bot, z_top, n_z)
    rings_cuirass = []
    sw_cuirass = []
    col_cuirass = []

    for zi, z in enumerate(zs_c):
        tz = zi / float(n_z - 1)
        # Sculpted horizontal lamellar step bulge!
        lam_step = 0.0045 * (1.0 if zi % 2 == 1 else 0.0)
        pad = (0.017 if is_heavy else 0.013) + lam_step
        ring = []
        for ang in angs:
            # Clamp armhole cutouts smoothly on left/right sides near upper chest!
            c_a, s_a = math.cos(ang), math.sin(ang)
            max_r = 0.198 if abs(c_a) > 0.75 else 0.175
            rb = sample_body_radius(z, torso_cy, ang, max_r=max_r, fallback_rx=0.175, fallback_ry=0.132)
            # Pull smoothly inward at top neck opening & bottom waist bevel
            if zi == 0 or zi == n_z - 1:
                r_use = rb + 0.006
            else:
                r_use = rb + pad
            # Gently dip front collar neckline & armhole cutouts on top 2 rings
            z_use = float(z)
            if zi >= n_z - 2:
                # V/U collar scoop in front (s_a < 0) & armhole scoop on sides (|c_a| > 0.7)
                if s_a < -0.35:
                    z_use -= 0.042 * ((-s_a - 0.35) / 0.65) * (1.0 if zi == n_z - 1 else 0.45)
                if abs(c_a) > 0.65:
                    z_use -= 0.032 * ((abs(c_a) - 0.65) / 0.35) * (1.0 if zi == n_z - 1 else 0.45)
            ring.append(Vector((c_a * r_use, torso_cy + s_a * r_use, z_use)))
        rings_cuirass.append(ring)

    # Bottom rim & top rim gilded bronze trim (Swatch 1), main lamellar iron plates (Swatch 0)!
    for zi in range(n_z - 1):
        if zi == 0 or zi == n_z - 2:
            sw_cuirass.append(1)
            col_cuirass.append((1.0, 0.98, 0.94, 1.0))
        else:
            sw_cuirass.append(0)  # Both guard & patrol use real lamellar iron texture (darker gunmetal on patrol!)
            if is_heavy:
                col_cuirass.append((0.96, 0.96, 0.98, 1.0) if zi % 2 == 0 else (0.86, 0.87, 0.90, 1.0))
            else:
                col_cuirass.append((0.76, 0.77, 0.80, 1.0) if zi % 2 == 0 else (0.68, 0.70, 0.74, 1.0))

    c_verts = _add_loft_ring_shell(
        bm, uv_layer, col_layer,
        rings_cuirass, sw_cuirass,
        closed_u=True,
        col_per_ring=col_cuirass,
    )
    for v in c_verts:
        v[tag_layer] = 11  # chest/spine

    # --- B. Gilded Bronze Heart-Guard Mirror (宋制鎏金护心镜) ---
    mir_z = H * 0.708
    mir_r = 0.072 if is_heavy else 0.062
    r_front_chest = sample_body_radius(mir_z, torso_cy, -math.pi * 0.5, max_r=0.18, fallback_rx=0.175, fallback_ry=0.132)
    mir_y = torso_cy - (r_front_chest + (0.025 if is_heavy else 0.020))
    n_m = 20
    m_angs = [i * math.tau / n_m for i in range(n_m)]
    rings_mir = []
    for rad_f, dy_f in [(1.00, 0.008), (1.00, -0.003), (0.84, -0.009), (0.50, -0.015), (0.14, -0.018)]:
        rings_mir.append([Vector((math.cos(a) * mir_r * rad_f, mir_y + dy_f, mir_z + math.sin(a) * mir_r * rad_f)) for a in m_angs])
    m_verts = _add_loft_ring_shell(
        bm, uv_layer, col_layer,
        rings_mir, [3, 1, 1, 1],
        closed_u=True,
        cap_top=(1, (1.0, 0.98, 0.92, 1.0)),
    )
    for v in m_verts:
        v[tag_layer] = 11

    # Crossed crimson silk armor suspension cords across chest (胸带/甲绦)
    for diag in (-1, 1):
        cord_rings = []
        for s_i in range(7):
            u = -1.0 + 2.0 * s_i / 6.0
            cx_c = diag * u * 0.125
            cz_c = mir_z + u * 0.115
            ang_c = math.atan2(-0.14, cx_c)
            rb_c = sample_body_radius(cz_c, torso_cy, ang_c, max_r=0.195, fallback_rx=0.175, fallback_ry=0.132)
            cy_c = torso_cy - (rb_c + (0.021 if is_heavy else 0.016))
            p_ctr = Vector((cx_c, cy_c, cz_c))
            # Thin oval strap cross-section
            cord_rings.append([
                p_ctr + Vector((-0.008,  0.003, -0.006 * diag)),
                p_ctr + Vector(( 0.008,  0.003,  0.006 * diag)),
                p_ctr + Vector(( 0.008, -0.005,  0.006 * diag)),
                p_ctr + Vector((-0.008, -0.005, -0.006 * diag)),
            ])
        cv = _add_loft_ring_shell(bm, uv_layer, col_layer, cord_rings, [2] * (len(cord_rings) - 1), closed_u=True)
        for v in cv:
            v[tag_layer] = 11

    # --- C. Sculpted Song Armored Waist Belt + Gilded Buckle Plaque (蹀躞革带 + 鎏金带銙) ---
    # Completely covers raw model's modern prong buckle at z ~ 1.04!
    belt_z0, belt_z1 = H * 0.558, H * 0.602
    belt_rings = []
    for zi, (bz, bpad) in enumerate([(belt_z0, 0.014), (belt_z0 + 0.008, 0.024), (belt_z1 - 0.008, 0.024), (belt_z1, 0.014)]):
        ring = []
        for ang in angs:
            rb = sample_body_radius(bz, torso_cy, ang, max_r=0.19, fallback_rx=0.17, fallback_ry=0.13)
            ring.append(Vector((math.cos(ang) * (rb + bpad), torso_cy + math.sin(ang) * (rb + bpad), bz)))
        belt_rings.append(ring)
    b_verts = _add_loft_ring_shell(bm, uv_layer, col_layer, belt_rings, [1, 3, 1], closed_u=True)
    for v in b_verts:
        v[tag_layer] = 12  # pelvis

    # Central gilded rectangular belt plaque in front (鎏金玉带銙)
    bz_mid = 0.5 * (belt_z0 + belt_z1)
    rb_bf = sample_body_radius(bz_mid, torso_cy, -math.pi * 0.5, max_r=0.18, fallback_rx=0.17, fallback_ry=0.13)
    by_f = torso_cy - (rb_bf + 0.026)
    plaque_rings = [
        [Vector((-0.036, by_f + 0.006, bz_mid - 0.026)), Vector((0.036, by_f + 0.006, bz_mid - 0.026)),
         Vector(( 0.036, by_f + 0.006, bz_mid + 0.026)), Vector((-0.036, by_f + 0.006, bz_mid + 0.026))],
        [Vector((-0.032, by_f - 0.008, bz_mid - 0.022)), Vector((0.032, by_f - 0.008, bz_mid - 0.022)),
         Vector(( 0.032, by_f - 0.008, bz_mid + 0.022)), Vector((-0.032, by_f - 0.008, bz_mid + 0.022))],
    ]
    pv = _add_loft_ring_shell(bm, uv_layer, col_layer, plaque_rings, [1], closed_u=True, cap_top=(1, (1.0, 0.98, 0.92, 1.0)))
    for v in pv:
        v[tag_layer] = 12

    # --- D. Heavy Guard Exclusives: Pauldrons (披膊), Tassets (腿裙), Iron Helmet (兜鍪+顿项+红缨) ---
    if is_heavy:
        # 1) Sculpted 3-tier Shoulder Pauldrons (宋制披膊) on Left & Right deltoids!
        for side in (1, -1):
            p_tag = 13 if side > 0 else 14  # pauldron_L / pauldron_R
            sh_cx = side * 0.215
            sh_cy = 0.004
            sh_z_top = H * 0.806
            sh_z_bot = H * 0.695
            p_rings = []
            n_p = 14
            # Half-wrap arc covering outer shoulder (+x for L, -x for R) from front to back
            base_ang = 0.0 if side > 0 else math.pi
            p_angs = [base_ang + (i / float(n_p - 1) - 0.5) * math.radians(210.0) for i in range(n_p)]
            for ri, (rf_z, rx_p, ry_p, dx_in) in enumerate([
                (1.00, 0.045, 0.068, -0.042),
                (0.84, 0.082, 0.095, -0.012),
                (0.60, 0.094, 0.104,  0.008),
                (0.32, 0.100, 0.108,  0.018),
                (0.00, 0.104, 0.110,  0.024),
            ]):
                pz = sh_z_bot + (sh_z_top - sh_z_bot) * rf_z
                ring = [
                    Vector((
                        sh_cx + side * dx_in + math.cos(a) * rx_p,
                        sh_cy + math.sin(a) * ry_p,
                        pz - (0.010 if abs(a - base_ang) < 0.7 else 0.0),
                    ))
                    for a in p_angs
                ]
                p_rings.append(ring)
            # Give pauldron thickness by offsetting a second subtle inner shell or crisp outer gilded bottom trim
            pa_v = _add_loft_ring_shell(bm, uv_layer, col_layer, p_rings, [1, 0, 0, 1], closed_u=False)
            for v in pa_v:
                v[tag_layer] = p_tag

        # 2) 4-Panel Articulated Lamellar Tasset Aprons (宋制札甲腿裙/膝裙) hanging below waist belt!
        t_z_top = belt_z0 + 0.004
        t_z_bot = H * 0.415
        # 4 panels: Front-L, Front-R, Back-L, Back-R
        panel_specs = [
            (15, math.radians(-82),  math.radians(-14)),  # Front-Left
            (16, math.radians(-166), math.radians(-98)),  # Front-Right
            (15, math.radians(14),   math.radians(82)),   # Back-Left
            (16, math.radians(98),   math.radians(166)),  # Back-Right
        ]
        for t_tag, a0, a1 in panel_specs:
            n_pa = 8
            t_angs = np.linspace(a0, a1, n_pa)
            t_rings = []
            for ri, tz in enumerate(np.linspace(0.0, 1.0, 6)):
                z = t_z_top - tz * (t_z_top - t_z_bot)
                flare = 0.022 + 0.032 * tz
                lam = 0.004 * (ri % 2)
                ring = []
                for ang in t_angs:
                    rb = sample_body_radius(z, torso_cy, float(ang), max_r=0.22, fallback_rx=0.19, fallback_ry=0.14)
                    r_u = rb + flare + lam
                    ring.append(Vector((math.cos(ang) * r_u, torso_cy + math.sin(ang) * r_u, z)))
                t_rings.append(ring)
            tv = _add_loft_ring_shell(bm, uv_layer, col_layer, t_rings, [0, 0, 0, 0, 1], closed_u=False)
            for v in tv:
                v[tag_layer] = t_tag

        # 3) Sculpted Northern Song Iron Helmet (宋制铁兜鍪 + 鎏金眉庇 + 顿项护颈 + 冲天红缨)!
        # Seated snug directly over the brow/headband with zero floating gap!
        h_z0 = eye_z + 0.016
        h_cy = head_cy + 0.006
        n_h = 28
        h_angs = [i * math.tau / n_h for i in range(n_h)]
        # Tailored Song iron helmet dome profile (dz, rx, ry)
        helm_profile = [
            (-0.010, 0.095, 0.114),  # Gilded brow rim hugging forehead
            ( 0.005, 0.098, 0.117),  # Rim flange
            ( 0.036, 0.095, 0.113),  # Lower iron bowl
            ( 0.072, 0.088, 0.103),  # Mid iron bowl
            ( 0.108, 0.070, 0.082),  # Upper taper
            ( 0.140, 0.040, 0.046),  # Song conical crown
            ( 0.162, 0.017, 0.019),  # Brass finial base
            ( 0.186, 0.009, 0.010),  # Finial ferrule
            ( 0.208, 0.003, 0.003),  # Spire tip
        ]
        rings_h = []
        for dz, rx, ry in helm_profile:
            ring = []
            for a in h_angs:
                z_mod = 0.0
                if dz < 0.02:
                    if math.sin(a) > 0.2:
                        z_mod = -0.026 * math.sin(a)
                    elif math.sin(a) < -0.5:
                        z_mod = -0.009 * (-math.sin(a) - 0.5)
                ring.append(Vector((math.cos(a) * rx, h_cy + math.sin(a) * ry, h_z0 + dz + z_mod)))
            rings_h.append(ring)
        hv = _add_loft_ring_shell(
            bm, uv_layer, col_layer,
            rings_h, [1, 0, 0, 0, 0, 1, 1, 1],
            closed_u=True,
            cap_bottom=(3, (0.35, 0.35, 0.35, 1.0)),
            cap_top=(1, (1.0, 0.96, 0.88, 1.0)),
        )
        for v in hv:
            v[tag_layer] = 10  # head

        # Curved Iron Neck-Guard Flaps (宋制顿项/护颈甲) hugging back & sides cleanly!
        n_ng = 18
        ng_angs = np.linspace(math.radians(-26), math.radians(206), n_ng)
        ng_rings = []
        for dz, rad_m in [(0.004, 1.01), (-0.040, 1.07), (-0.090, 1.15), (-0.128, 1.21)]:
            ring = [Vector((math.cos(a) * 0.095 * rad_m, h_cy + math.sin(a) * 0.114 * rad_m, h_z0 + dz)) for a in ng_angs]
            ng_rings.append(ring)
        ng_v = _add_loft_ring_shell(bm, uv_layer, col_layer, ng_rings, [0, 0, 1], closed_u=False)
        for v in ng_v:
            v[tag_layer] = 10

        # Sculpted Crimson Horsehair Crest Plume (冲天红缨) arching gracefully from finial!
        pl_rings = []
        n_pl = 10
        pl_angs = [i * math.tau / n_pl for i in range(n_pl)]
        pl_base = Vector((0.0, h_cy, h_z0 + 0.180))
        for si, (py, pz, pr) in enumerate([
            (0.000,  0.000, 0.011),
            (0.012,  0.020, 0.022),
            (0.036,  0.022, 0.029),
            (0.066,  0.004, 0.032),
            (0.090, -0.028, 0.024),
            (0.104, -0.062, 0.011),
        ]):
            pl_rings.append([pl_base + Vector((math.cos(a) * pr, py + math.sin(a) * pr * 0.7, pz + math.sin(a) * pr * 0.6)) for a in pl_angs])
        pl_v = _add_loft_ring_shell(bm, uv_layer, col_layer, pl_rings, [2] * (len(pl_rings) - 1), closed_u=True, cap_top=(2, (0.85, 0.20, 0.18, 1.0)))
        for v in pl_v:
            v[tag_layer] = 10

    else:
        # --- E. Light Patrol Exclusive: Iconic Northern Song Conical Iron/Lacquer War Hat (宋制铁笠/漆笠兜鍪) ---
        # Seated snug right down onto the headband with inner iron liner cap!
        h_z0 = eye_z + 0.022
        h_cy = head_cy + 0.006
        n_h = 28
        h_angs = [i * math.tau / n_h for i in range(n_h)]
        hat_profile = [
            (-0.016, 0.186, 0.196),  # Wide sloped conical brim edge
            (-0.010, 0.190, 0.200),  # Gilded rim edge
            ( 0.022, 0.148, 0.158),  # Mid cone slope
            ( 0.060, 0.106, 0.116),  # Upper crown cone
            ( 0.098, 0.064, 0.070),  # Top dome taper
            ( 0.126, 0.022, 0.024),  # Brass top finial base
            ( 0.152, 0.008, 0.008),  # Brass finial tip
        ]
        rings_hat = []
        for dz, rx, ry in hat_profile:
            rings_hat.append([Vector((math.cos(a) * rx, h_cy + math.sin(a) * ry, h_z0 + dz)) for a in h_angs])
        hat_v = _add_loft_ring_shell(
            bm, uv_layer, col_layer,
            rings_hat, [1, 3, 3, 0, 1, 1],
            closed_u=True,
            cap_bottom=(3, (0.30, 0.29, 0.28, 1.0)),
            cap_top=(1, (1.0, 0.96, 0.88, 1.0)),
        )
        for v in hat_v:
            v[tag_layer] = 10

        # Compact crimson top tassel ring around finial!
        ts_rings = []
        ts_angs = [i * math.tau / 12 for i in range(12)]
        for dz, r_t in [(0.144, 0.010), (0.126, 0.026), (0.106, 0.038)]:
            ts_rings.append([Vector((math.cos(a) * r_t, h_cy + math.sin(a) * r_t, h_z0 + dz)) for a in ts_angs])
        ts_v = _add_loft_ring_shell(bm, uv_layer, col_layer, ts_rings, [2, 2], closed_u=True)
        for v in ts_v:
            v[tag_layer] = 10

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    tag_map = {
        10: "head",
        11: "chest",
        12: "pelvis",
        13: "pauldron_L",
        14: "pauldron_R",
        15: "tasset_L",
        16: "tasset_R",
    }
    special_w = {}
    for i, v in enumerate(bm.verts):
        tv = v[tag_layer]
        if tv in tag_map:
            special_w[i] = tag_map[tv]
    bm.verts.layers.int.remove(tag_layer)

    bm.to_mesh(me)
    bm.free()
    me.validate(verbose=False)
    me.update()
    print(f"[{cfg['id']}] Sculpted Song armor ({mode}): total_verts={len(me.vertices)}, armor_verts={len(special_w)}, maxZ={max(v.co.z for v in me.vertices):.3f}")
    return special_w


# ============================================================================
# 3. Neutralize song-porter's mid-stride pose slightly so BOTH feet ground cleanly
# ============================================================================
def level_porter_stance(lp_obj, lm, cfg):
    if not cfg.get("has_pole_baskets"):
        return
    me = lp_obj.data
    H = lm["H"]
    hip_z = H * 0.49
    knee_z = H * 0.28
    # Measure exact left foot minZ
    l_zs = [v.co.z for v in me.vertices if v.co.x > 0.01 and abs(v.co.x) < 0.25 and v.co.z < 0.20]
    dz_l = min(l_zs) if l_zs else 0.0
    for v in me.vertices:
        if v.co.z < hip_z and abs(v.co.x) < 0.30:
            tz = max(0.0, min(1.0, (hip_z - v.co.z) / max(0.08, hip_z - 0.08)))
            if v.co.x > 0.005:
                # Left leg was stepped forward & lifted by dz_l: ground cleanly & ease half-way back!
                tk = max(0.0, min(1.0, (knee_z - v.co.z) / max(0.05, knee_z)))
                v.co.z = max(0.0, v.co.z - dz_l * (tk ** 0.75))
                v.co.y += 0.115 * (tz ** 1.2)
            elif v.co.x < -0.005:
                # Right leg was stepped back: ease half-way forward!
                v.co.y -= 0.115 * (tz ** 1.2)
    # Ensure exact minZ = 0.0
    minz = min(v.co.z for v in me.vertices)
    if abs(minz) > 1e-4:
        for v in me.vertices:
            v.co.z -= minz
    me.update()
    print(f"[{cfg['id']}] Leveled porter stride: dropped L foot by {dz_l:.4f}m, new minZ={min(v.co.z for v in me.vertices):.4f}")


def rig_and_animate(lp_obj, lm, cfg, special_w=None):
    special_w = special_w or {}
    H = lm["H"]
    neck_z = lm["neck_z"]
    chin_z = lm["chin_z"]
    crown_z = lm["crown_z"]
    head_cy = lm["head_cy"]
    gait = cfg["gait"]
    is_child = gait == "child"
    is_cloak = gait == "cloak"
    is_skirt = cfg["skirt"]
    has_pole = bool(cfg.get("has_pole_baskets"))

    sh_z = neck_z - H * (0.042 if is_child else 0.048)
    chest_z = sh_z - H * 0.082
    waist_z = H * (0.50 if cfg["id"] in ("song-girl", "song-kid-straw") else (0.54 if is_child else 0.585))
    hip_z = H * (0.44 if is_child else 0.500)
    knee_z = H * (0.24 if is_child else 0.280)
    ankle_z = H * 0.065
    head_z = chin_z + (H - neck_z) * 0.14

    if has_pole:
        sh_x, el_x, wr_x = 0.175, 0.245, 0.285
    else:
        sh_x = min(lm["sh_half_x"] * 0.80, H * 0.115)
        el_x = lm["half_span_x"] * (0.68 if is_cloak else 0.82)
        wr_x = lm["half_span_x"] * 0.90
    el_z = H * (0.62 if is_cloak else (0.56 if is_child else 0.605))
    wr_z = H * (0.52 if is_cloak else (0.43 if is_child else 0.465))

    arm_meta = {
        1:  (Vector(( sh_x, 0.004, sh_z - 0.012)), Vector(( el_x, 0.010, el_z)), Vector(( wr_x, -0.012, wr_z))),
        -1: (Vector((-sh_x, 0.004, sh_z - 0.012)), Vector((-el_x, 0.010, el_z)), Vector((-wr_x, -0.012, wr_z))),
    }
    leg_x = lm.get("ankle_x", H * (0.062 if is_child else 0.052))
    ank_y = lm.get("ankle_y", 0.005)
    leg_meta = {
        1:  (Vector(( leg_x, ank_y, hip_z)), Vector(( leg_x * 0.98, ank_y - 0.012, knee_z)), Vector(( leg_x, ank_y, ankle_z))),
        -1: (Vector((-leg_x, ank_y, hip_z)), Vector((-leg_x * 0.98, ank_y - 0.012, knee_z)), Vector((-leg_x, ank_y, ankle_z))),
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
        sp = special_w.get(v.index)

        if sp == "head":
            w["head"] = 1.0
        elif sp == "chest":
            tc = max(0.0, min(1.0, (p.z - waist_z) / max(0.06, chest_z - waist_z)))
            w["chest"] = 0.45 + 0.55 * tc
            w["spine"] = 0.55 * (1.0 - tc)
        elif sp == "pelvis":
            w["pelvis"] = 0.80
            w["spine"] = 0.20
        elif sp in ("pauldron_L", "pauldron_R"):
            sfx = ".L" if sp.endswith("_L") else ".R"
            w[f"upperarm{sfx}"] = 0.72
            w[f"clavicle{sfx}"] = 0.16
            w["chest"] = 0.12
        elif sp in ("tasset_L", "tasset_R"):
            sfx = ".L" if sp.endswith("_L") else ".R"
            tt = max(0.0, min(1.0, (hip_z - p.z) / max(0.08, hip_z - knee_z)))
            w[f"thigh{sfx}"] = 0.35 + 0.55 * tt
            w["pelvis"] = 1.0 - w[f"thigh{sfx}"]
        elif sp in ("foot_L", "foot_R"):
            sfx = ".L" if sp.endswith("_L") else ".R"
            tf = max(0.0, min(1.0, (ankle_z + 0.012 - p.z) / 0.042))
            w[f"foot{sfx}"] = 0.20 + 0.80 * tf
            w[f"calf{sfx}"] = 1.0 - w[f"foot{sfx}"]
        elif sp in ("shin_L", "shin_R"):
            sfx = ".L" if sp.endswith("_L") else ".R"
            w[f"calf{sfx}"] = 0.88
            w[f"thigh{sfx}"] = 0.12
        elif has_pole and (abs(p.x) > 0.34 or (p.z > sh_z - 0.02 and p.z < neck_z + 0.03 and abs(p.x) > 0.22)):
            # Bamboo shoulder pole, ropes, and twin woven baskets ride rigidly on chest!
            w["chest"] = 0.90
            w["spine"] = 0.10
        else:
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
                if is_cloak or gait in ("official", "scholar"):
                    z_arm_env = max(0.0, min(1.0, (p.z - H * 0.39) / (H * 0.10))) * max(0.0, min(1.0, (sh_z + 0.06 - p.z) / 0.07))
                    body_hx = lm["half_span_x"] * 0.48 + max(0.0, (waist_z - p.z) * 0.14)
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
        "official": ( 9.0, 12.0,  4.8),
        "scholar":  (10.5, 14.0,  6.2),
        "elder":    ( 8.5, 12.0,  6.0),
        "merchant": (11.0, 15.0,  8.5),
        "porter":   (15.0, 24.0,  6.0),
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
        set_world_rot(pbs["chest"], rx_deg=0.6, ry_deg=-c * 1.0, rz_deg=-s * (1.8 if has_pole else 3.2))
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
            el = (6.0 if (is_cloak or gait in ("official", "scholar")) else 9.0) + max(0.0, math.sin(ap)) * 7.0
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
    bg.inputs["Strength"].default_value = 0.85

    H = lm["H"]
    lights = []
    for lname, loc, energy, col in [
        ("Key", (1.1, -1.7, 2.3), 90, (1.0, 0.96, 0.90)),
        ("Fill", (-1.3, -1.1, 1.5), 45, (0.85, 0.91, 1.0)),
        ("Rim", (0.2, 1.5, 2.1), 76, (1.0, 0.94, 0.85)),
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

    dist_face = max(0.55, (H - lm["neck_z"]) * 2.3)
    p_face = snap(f"{cfg['id']}_portrait.png", (0.08, -dist_face, lm["eye_z"] + 0.02), (0.0, lm["head_cy"], lm["eye_z"]), 72, "Idle", 15, 320, 320)
    dist_full = H * (1.82 if cfg.get("has_pole_baskets") else 1.62)
    p_walk = snap(f"{cfg['id']}_walk34.png", (dist_full * 0.40, -dist_full * 0.92, H * 0.54), (0.0, 0.0, H * 0.50), 50, "Walk", 9, 360, 450)
    p_feet = snap(f"{cfg['id']}_feet.png", (0.20, -0.78, 0.16), (0.0, -0.04, 0.08), 58, "Idle", 1, 320, 220)

    bpy.data.objects.remove(cam, do_unlink=True)
    for lo in lights:
        bpy.data.objects.remove(lo, do_unlink=True)
    scene.frame_set(1)
    return p_face, p_walk, p_feet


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

    faces, walks, feets = [], [], []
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

        # Post-bake procedural sculpting: feet/shoes, Song armor kits, and porter stance leveling!
        special_w = {}
        if cfg.get("add_feet"):
            special_w.update(sculpt_and_attach_song_feet(lp_obj, lm, cfg))
        if cfg.get("armor_kit"):
            special_w.update(sculpt_and_attach_song_armor(lp_obj, lm, cfg))
        if cfg.get("has_pole_baskets"):
            level_porter_stance(lp_obj, lm, cfg)

        arm_ob = rig_and_animate(lp_obj, lm, cfg, special_w=special_w)
        pf, pw, pft = render_review_shots(arm_ob, lm, cfg)
        faces.append(pf); walks.append(pw); feets.append(pft)

        entry = export_lod0_lod1(arm_ob, lp_obj, cfg)
        manifest["humans"][cfg["id"]] = entry

    manifest["version"] = 3
    manifest["description"] = "Blender 5.2 17-Archetype 100% Sculpted Northern Song Dynasty Rigged Cast (Officials, Armored Imperial Guards & Patrols, Scholars, Monks, Merchants, Porters, Laborers, Ladies, Women, Elders & Children + Grounded Shoes + 20-Bone Walk/Idle + Parametric Q1/Q23/Skin WebGPU TSL)"
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    if len(walks) >= 2:
        reset_scene()
        cols = min(4, len(walks))
        rows = math.ceil(len(walks) / float(cols))
        make_contact_grid(walks, os.path.join(REVIEW_DIR, "batch_walk34.png"),    cols, rows, 360, 450)
        make_contact_grid(faces, os.path.join(REVIEW_DIR, "batch_portraits.png"), cols, rows, 320, 320)
        make_contact_grid(feets, os.path.join(REVIEW_DIR, "batch_feet.png"),      cols, rows, 320, 220)

    print("BUILD_USER_CAST_17_ALL_DONE")


main()
