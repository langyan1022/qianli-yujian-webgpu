import bpy, bmesh, json, base64, math, os
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion

# ============================================================================
# Northern Song Dynasty 3A Rigged Character Factory — Iteration 3 (Blender 5.2)
# ----------------------------------------------------------------------------
# Fixes ALL 8 findings from Iteration 2 visual audit:
#  1. Per-Part Semantic Skin Weighting BEFORE join -> ZERO arm-grabbing-robe
#     hip spikes, ZERO chin/lip shear, ZERO leg cross-pulling!
#  2. Exact MakeHuman UV-axis eyebrows (u=vertical, v=horizontal!): crisp
#     Chinese 剑眉 / 柳叶眉 with zero floating eyelid scratch & zero zebra grain!
#  3. Clean neck-base taper tucked into InnerCollar (zero protruding neck fins)
#     + full natural Song hairline & sideburns hugging skull + lower seated hats
#     + domed Song Guard Helmet (苙盔) with curved lamellar 顿项!
#  4. Exact orthonormal basis for BOTH Left & Right relaxed 5-finger MakeHuman
#     hands (mirrored relaxed handL, thumb forward, palm inward!).
#  5. Tailored sloping shoulders + waist-pinned Blender Cloth Sim skirt drape +
#     positive clearance for belts, lapels & sash ribbons (zero poke-through!).
#  6. Fine Song damask brocade silk texture (zero diagonal corduroy stripes!)
#     and silky low-alias hair normal map.
#  7. Official mustache & 3-strand goatee anchored at exact 3D lip/chin surface!
# ============================================================================

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
HERO_ASSETS = os.path.join(REPO_ROOT, 'src', 'hero-assets')
EXPORT_DIR = os.path.join(REPO_ROOT, 'public', 'assets', 'humans')
REVIEW_DIR = os.path.join(REPO_ROOT, '.work', 'blender_humans')
TEX_TMP_DIR = os.path.join(REVIEW_DIR, "tex_tmp")
if __name__ == "__main__":
    os.makedirs(EXPORT_DIR, exist_ok=True)
    os.makedirs(REVIEW_DIR, exist_ok=True)
    os.makedirs(TEX_TMP_DIR, exist_ok=True)

with open(os.path.join(HERO_ASSETS, "young-male-head.json"), "r", encoding="utf-8") as f:
    MH_HEAD = json.load(f)
with open(os.path.join(HERO_ASSETS, "young-male-skin.json"), "r", encoding="utf-8") as f:
    MH_SKIN = json.load(f)
with open(os.path.join(HERO_ASSETS, "lixiaoyao-meshes.json"), "r", encoding="utf-8") as f:
    LXY_MESHES = json.load(f)

MH_SKIN_W, MH_SKIN_H = MH_SKIN["width"], MH_SKIN["height"]
MH_SKIN_RGBA = np.frombuffer(base64.b64decode(MH_SKIN["rgba"]), dtype=np.uint8).reshape((MH_SKIN_H, MH_SKIN_W, 4)).astype(np.float32) / 255.0

_MH_POS = np.array(MH_HEAD["positions"], dtype=np.float32).reshape((-1, 3))
_MH_UVS = np.array(MH_HEAD["uvs"], dtype=np.float32).reshape((-1, 2))
_LM_LU = np.array(MH_HEAD["landmarks"]["joint-l-upperlid"], dtype=np.float32)
_LM_RU = np.array(MH_HEAD["landmarks"]["joint-r-upperlid"], dtype=np.float32)

ARCHETYPES = [
    {
        "id": "song-scholar",
        "name": "SK_SongScholar",
        "height": 1.76,
        "female": False,
        "skin_grade": (0.98, 0.90, 0.83),
        "brow_strength": 0.72,
        "brow_arch": 0.0025,
        "lip_rgb": (0.76, 0.44, 0.40),
        "lip_strength": 0.30,
        "cheek_blush": 0.09,
        "robe_rgb": (0.76, 0.85, 0.80),   # Pale celadon silk (dynamically tintable!)
        "accent_rgb": (0.16, 0.27, 0.33),
        "inner_rgb": (0.94, 0.91, 0.85),
        "hat_style": "scholar_futou",
        "garment_style": "daopao",
        "beard": False,
        "shoulder_w": 0.204,
        "waist_w": 0.146,
        "hip_w": 0.168,
        "gait": "scholar",
    },
    {
        "id": "song-lady",
        "name": "SK_SongLady",
        "height": 1.64,
        "female": True,
        "skin_grade": (1.03, 0.94, 0.90),
        "brow_strength": 0.68,
        "brow_arch": 0.0045,
        "lip_rgb": (0.82, 0.29, 0.32),
        "lip_strength": 0.56,
        "cheek_blush": 0.17,
        "robe_rgb": (0.91, 0.85, 0.80),   # Warm ivory-peach silk (dynamically tintable!)
        "accent_rgb": (0.74, 0.30, 0.34),
        "inner_rgb": (0.96, 0.93, 0.89),
        "hat_style": "lady_chignon",
        "garment_style": "beizi_skirt",
        "beard": False,
        "shoulder_w": 0.164,
        "waist_w": 0.120,
        "hip_w": 0.170,
        "gait": "lady",
    },
    {
        "id": "song-guard",
        "name": "SK_SongGuard",
        "height": 1.82,
        "female": False,
        "skin_grade": (0.92, 0.81, 0.71),
        "brow_strength": 0.82,
        "brow_arch": 0.0018,
        "lip_rgb": (0.70, 0.42, 0.37),
        "lip_strength": 0.24,
        "cheek_blush": 0.06,
        "robe_rgb": (0.64, 0.22, 0.18),   # Imperial crimson battle tunic
        "accent_rgb": (0.18, 0.20, 0.22), # Lacquered steel scales
        "inner_rgb": (0.88, 0.84, 0.76),
        "hat_style": "iron_helmet",
        "garment_style": "armor",
        "beard": False,
        "shoulder_w": 0.224,
        "waist_w": 0.160,
        "hip_w": 0.180,
        "gait": "guard",
    },
    {
        "id": "song-official",
        "name": "SK_SongOfficial",
        "height": 1.75,
        "female": False,
        "skin_grade": (0.95, 0.86, 0.78),
        "brow_strength": 0.74,
        "brow_arch": 0.0020,
        "lip_rgb": (0.72, 0.43, 0.39),
        "lip_strength": 0.26,
        "cheek_blush": 0.07,
        "robe_rgb": (0.72, 0.24, 0.26),   # Crimson official gongfu
        "accent_rgb": (0.15, 0.14, 0.15),
        "inner_rgb": (0.93, 0.90, 0.85),
        "hat_style": "winged_futou",
        "garment_style": "gongfu",
        "beard": True,
        "shoulder_w": 0.208,
        "waist_w": 0.162,
        "hip_w": 0.178,
        "gait": "official",
    },
    {
        "id": "song-commoner",
        "name": "SK_SongCommoner",
        "height": 1.70,
        "female": False,
        "skin_grade": (0.92, 0.83, 0.73),
        "brow_strength": 0.72,
        "brow_arch": 0.0022,
        "lip_rgb": (0.72, 0.43, 0.38),
        "lip_strength": 0.25,
        "cheek_blush": 0.08,
        "robe_rgb": (0.78, 0.74, 0.67),   # Woven linen/hemp tunic (tintable!)
        "accent_rgb": (0.28, 0.24, 0.20),
        "inner_rgb": (0.89, 0.85, 0.78),
        "hat_style": "headcloth",
        "garment_style": "duanhe",
        "beard": False,
        "shoulder_w": 0.196,
        "waist_w": 0.150,
        "hip_w": 0.164,
        "gait": "commoner",
    },
]


def bilinear_resize_rgba(src, out_h, out_w):
    sh, sw, _ = src.shape
    ys = np.linspace(0, sh - 1, out_h, dtype=np.float32)
    xs = np.linspace(0, sw - 1, out_w, dtype=np.float32)
    y0 = np.floor(ys).astype(np.int32)
    x0 = np.floor(xs).astype(np.int32)
    y1 = np.minimum(y0 + 1, sh - 1)
    x1 = np.minimum(x0 + 1, sw - 1)
    wy = (ys - y0)[:, None, None]
    wx = (xs - x0)[None, :, None]
    top = src[y0[:, None], x0[None, :]] * (1 - wx) + src[y0[:, None], x1[None, :]] * wx
    bot = src[y1[:, None], x0[None, :]] * (1 - wx) + src[y1[:, None], x1[None, :]] * wx
    return top * (1 - wy) + bot * wy


def paint_makehuman_facial_details(skin_rgb, cfg):
    """Paint crisp anatomically aligned Chinese eyebrows & soft hairline directly in MakeHuman's rotated UV space (u=vertical top-to-bottom, v=horizontal right-to-left!)."""
    H, W, _ = skin_rgb.shape
    out = skin_rgb.copy()

    # MakeHuman UV verified directly from young-male-head.json:
    #   forehead_top: u=0.2595, v=0.4131
    #   brow_L_in:    u=0.3315, v=0.4317  (centerline v=0.4131 -> Left eye +dv, Right eye -dv!)
    #   brow_L_mid:   u=0.3247, v=0.4426
    #   brow_L_out:   u=0.3340, v=0.4640
    #   eye_L_mid:    u=0.3629, v=0.4523
    # Note: SMALLER u = HIGHER on forehead!
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u_grid = xx / W
    v_grid = yy / H

    is_fem = cfg["female"]
    is_guard = cfg["id"] == "song-guard"
    brow_col = np.array([0.14, 0.10, 0.085] if is_fem else [0.10, 0.075, 0.06], dtype=np.float32)
    v_center = 0.4131

    # Deterministic subtle micro-noise for organic brow hairs (NO diagonal stripes!)
    rng = np.random.RandomState(42)
    micro = 0.86 + 0.14 * rng.rand(H, W).astype(np.float32)

    for side_sign in (-1.0, 1.0):
        # 5 exact MakeHuman UV control points along the brow ridge:
        # t=0 inner brow (slightly lower, higher u), t=0.62 arch peak (lowest u!), t=1.0 crisp tapered outer tail!
        if is_fem:
            # Elegant Song willow-leaf brow (柳叶眉): soft natural arch, slender tapered tail
            pts = [
                (0.337, v_center + side_sign * 0.018),
                (0.332, v_center + side_sign * 0.030),
                (0.330, v_center + side_sign * 0.043),
                (0.332, v_center + side_sign * 0.055),
                (0.338, v_center + side_sign * 0.064),
            ]
            base_u_thick = 0.0031
        elif is_guard:
            # Dignified Song warrior brow (英气浓眉): fuller, steady confident angle (not cartoon V!)
            pts = [
                (0.337, v_center + side_sign * 0.016),
                (0.333, v_center + side_sign * 0.029),
                (0.330, v_center + side_sign * 0.043),
                (0.329, v_center + side_sign * 0.056),
                (0.332, v_center + side_sign * 0.066),
            ]
            base_u_thick = 0.0062
        else:
            # Refined Song literati natural brow (温润长眉): calm, fuller masculine density
            pts = [
                (0.337, v_center + side_sign * 0.017),
                (0.333, v_center + side_sign * 0.030),
                (0.331, v_center + side_sign * 0.043),
                (0.332, v_center + side_sign * 0.055),
                (0.336, v_center + side_sign * 0.065),
            ]
            base_u_thick = 0.0052

        # Compute exact smooth distance to polyline in UV space with anisotropic thickness (thin in u=height, crisp along v=length)
        mask_brow = np.zeros((H, W), dtype=np.float32)
        n_seg = len(pts) - 1
        for k in range(n_seg):
            u0, v0 = pts[k]
            u1, v1 = pts[k + 1]
            for sub in np.linspace(0.0, 1.0, 8):
                t = (k + sub) / float(n_seg)
                pu = u0 * (1.0 - sub) + u1 * sub
                pv = v0 * (1.0 - sub) + v1 * sub
                # Smooth natural taper: soft inner head, full mid-body, sharp outer tail!
                taper = (0.55 + 0.55 * math.sin(min(1.0, t * 1.15) * math.pi * 0.85)) * (1.0 - 0.52 * (t ** 2.1))
                tu = base_u_thick * taper
                tv = tu * 1.8
                d2 = ((u_grid - pu) / tu) ** 2 + ((v_grid - pv) / tv) ** 2
                w = np.exp(-d2 * 2.2) * (0.70 + 0.30 * math.sin(t * math.pi))
                mask_brow = np.maximum(mask_brow, w)

        alpha = np.clip(mask_brow * cfg["brow_strength"] * micro, 0.0, 0.88)
        out = out * (1.0 - alpha[:, :, None]) + brow_col[None, None, :] * alpha[:, :, None]

    # Soft feathered ink-black hairline shading on upper scalp (u < 0.255) so hair transition never looks bald!
    hair_col = np.array([0.07, 0.06, 0.055], dtype=np.float32)
    # Curve hairline slightly higher at center forehead, dipping smoothly at temples (|v - v_center| > 0.06)
    dv_c = np.abs(v_grid - v_center)
    u_line = 0.252 + np.clip((dv_c - 0.055) / 0.065, 0.0, 1.0) * 0.055
    hl_w = np.clip((u_line - u_grid) / 0.022, 0.0, 1.0) ** 1.4
    hl_w = hl_w * (u_grid > 0.08) * (dv_c < 0.16)
    out = out * (1.0 - hl_w[:, :, None] * 0.88) + hair_col[None, None, :] * (hl_w[:, :, None] * 0.88)

    return np.clip(out, 0, 1)


def generate_archetype_atlas(cfg):
    S = 1024
    H = S // 2
    col = np.zeros((S, S, 4), dtype=np.float32)
    col[:, :, 3] = 1.0
    height_map = np.full((S, S), 0.5, dtype=np.float32)
    rough_map = np.full((S, S), 0.65, dtype=np.float32)
    metal_map = np.zeros((S, S), dtype=np.float32)

    # --- Q0 [y: 0..512, x: 0..512]: MakeHuman Photographic Skin + Crisp Chinese Brows & Hairline ---
    skin_512 = bilinear_resize_rgba(MH_SKIN_RGBA, H, H)
    sg = np.array(cfg["skin_grade"], dtype=np.float32)
    skin_rgb = np.power(np.clip(skin_512[:, :, :3], 0.001, 1.0), 1.24) * sg[None, None, :]
    dark_bg = (skin_512[:, :, 0] + skin_512[:, :, 1] + skin_512[:, :, 2]) < 0.05
    avg_skin = np.array([0.74, 0.56, 0.46], dtype=np.float32) * sg
    skin_rgb[dark_bg] = avg_skin
    skin_rgb = paint_makehuman_facial_details(skin_rgb, cfg)

    yy, xx = np.mgrid[0:H, 0:H].astype(np.float32)
    pores = (np.sin(xx * 0.85 + np.cos(yy * 0.60) * 1.1) * np.cos(yy * 0.88) * 0.5 + 0.5) * 0.014
    lum_skin = skin_rgb[:, :, 0] * 0.3 + skin_rgb[:, :, 1] * 0.59 + skin_rgb[:, :, 2] * 0.11
    col[0:H, 0:H, :3] = skin_rgb
    height_map[0:H, 0:H] = np.clip(0.50 + (lum_skin - 0.5) * 0.10 + pores, 0, 1)
    rough_map[0:H, 0:H] = np.clip(0.49 - (lum_skin - 0.55) * 0.10 + pores, 0.38, 0.62)
    metal_map[0:H, 0:H] = 0.0

    # --- Q1 [y: 0..512, x: 512..1024]: Fine Song Silk / Damask / Hemp Outer Robe (CLOTH_TINT!) ---
    # Delicate low-frequency subtle Song brocade medallions + soft silk sheen (ZERO corduroy stripes!)
    u1, v1 = xx / H, yy / H
    base_c = np.array(cfg["robe_rgb"], dtype=np.float32)
    rng_c = np.random.RandomState(17)
    fine_weave = (rng_c.rand(H, H).astype(np.float32) - 0.5) * 0.018
    if cfg["garment_style"] == "duanhe":
        # Natural woven hemp slub texture
        slub = np.sin(v1 * math.tau * 32.0) * 0.014 + np.sin(u1 * math.tau * 28.0 + np.sin(v1 * math.tau * 6.0)) * 0.012
        pat = slub + fine_weave * 1.4
        r_base = 0.84
    else:
        # Subtle Northern Song cloud-medallion silk damask (暗花绫罗)
        rx = (u1 * 6.0) % 1.0 - 0.5
        ry = (v1 * 6.0) % 1.0 - 0.5
        rr = np.hypot(rx, ry)
        ra = np.arctan2(ry, rx)
        medallion = np.exp(-((rr - 0.24) / 0.08) ** 2) * (0.5 + 0.5 * np.cos(ra * 6.0)) * 0.032
        center_dot = np.exp(-(rr / 0.07) ** 2) * 0.025
        drape_sheen = np.sin(u1 * math.tau * 9.0 + np.sin(v1 * math.tau * 2.0) * 0.5) * 0.012
        pat = medallion + center_dot + drape_sheen + fine_weave
        r_base = 0.56 if cfg["garment_style"] in ("beizi_skirt", "gongfu") else 0.62
    col[0:H, H:S, :3] = np.clip(base_c[None, None, :] * (1.0 + pat[:, :, None]), 0, 1)
    height_map[0:H, H:S] = np.clip(0.50 + pat * 1.25, 0, 1)
    rough_map[0:H, H:S] = np.clip(r_base - pat * 1.2, 0.42, 0.88)
    metal_map[0:H, H:S] = 0.02

    # --- Q2 [y: 512..1024, x: 0..512]: Left = Glossy Eyeball; Right = Silky Ink-Black Hair ---
    ey_h, ey_w = H, H // 2
    ey_y, ey_x = np.mgrid[0:ey_h, 0:ey_w].astype(np.float32)
    du = (ey_x / ey_w - 0.5) * 2.0
    dv = (ey_y / ey_h - 0.5) * 2.0
    rad = np.hypot(du, dv)
    ang = np.arctan2(dv, du)
    sclera = np.zeros((ey_h, ey_w, 3), dtype=np.float32)
    sclera[:, :, 0] = 0.90 - np.clip(rad - 0.38, 0, 1) * 0.14
    sclera[:, :, 1] = 0.87 - np.clip(rad - 0.38, 0, 1) * 0.19
    sclera[:, :, 2] = 0.84 - np.clip(rad - 0.38, 0, 1) * 0.20
    fibers = np.sin(ang * 34.0 + np.sin(rad * 18.0) * 1.6) * 0.5 + 0.5
    iris_r = np.clip(rad / 0.45, 0, 1)
    limbal = np.clip((iris_r - 0.76) / 0.24, 0, 1)
    lower_amber = np.clip(-dv / 0.45, 0, 1) * (1.0 - limbal) * 0.36
    iris_col = np.zeros((ey_h, ey_w, 3), dtype=np.float32)
    iris_col[:, :, 0] = (0.17 + fibers * 0.12 + lower_amber * 0.28) * (1.0 - limbal * 0.68)
    iris_col[:, :, 1] = (0.10 + fibers * 0.07 + lower_amber * 0.17) * (1.0 - limbal * 0.68)
    iris_col[:, :, 2] = (0.055 + fibers * 0.03 + lower_amber * 0.06) * (1.0 - limbal * 0.68)
    iris_mask = 1.0 - np.clip((rad - 0.43) / 0.045, 0, 1)
    pupil_mask = 1.0 - np.clip((rad - 0.18) / 0.025, 0, 1)
    eye_rgb = sclera * (1.0 - iris_mask[:, :, None]) + iris_col * iris_mask[:, :, None]
    eye_rgb = eye_rgb * (1.0 - pupil_mask[:, :, None]) + np.array([0.015, 0.012, 0.012])[None, None, :] * pupil_mask[:, :, None]
    catch = np.exp(-((du + 0.11) ** 2 + (dv - 0.11) ** 2) / 0.0032)
    eye_rgb = np.clip(eye_rgb + catch[:, :, None] * 0.85, 0, 1)
    col[H:S, 0:ey_w, :3] = eye_rgb
    height_map[H:S, 0:ey_w] = 0.50
    rough_map[H:S, 0:ey_w] = 0.05
    metal_map[H:S, 0:ey_w] = 0.0

    # Silky smooth dark ink-black hair strands (low-alias, ZERO moiré stripes!)
    hr_y, hr_x = np.mgrid[0:H, 0:ey_w].astype(np.float32)
    u_hr = hr_x / ey_w
    v_hr = hr_y / H
    strand = (np.sin(u_hr * math.tau * 22.0 + np.sin(v_hr * math.tau * 2.0) * 1.2) * 0.5 + 0.5) * 0.55 + (np.sin(u_hr * math.tau * 41.0) * 0.5 + 0.5) * 0.45
    sheen_band = np.exp(-((v_hr - 0.62) / 0.18) ** 2) * 0.35
    is_elder = cfg["id"] == "song-official"
    hb = np.array([0.075, 0.072, 0.074] if is_elder else [0.045, 0.040, 0.038], dtype=np.float32)
    hh = np.array([0.19, 0.18, 0.175] if is_elder else [0.125, 0.110, 0.100], dtype=np.float32)
    col[H:S, ey_w:H, :3] = np.clip(hb[None, None, :] + (hh - hb)[None, None, :] * (strand[:, :, None] * 0.65 + sheen_band[:, :, None]), 0, 1)
    height_map[H:S, ey_w:H] = np.clip(0.46 + strand * 0.10, 0, 1)
    rough_map[H:S, ey_w:H] = np.clip(0.40 + (1.0 - strand) * 0.16, 0.34, 0.58)
    metal_map[H:S, ey_w:H] = 0.02

    # --- Q3 [y: 512..1024, x: 512..1024]: 4 Sub-tiles ---
    Q = H // 2
    qy, qx = np.mgrid[0:Q, 0:Q].astype(np.float32)

    if cfg["garment_style"] == "armor":
        row_f = qy / 18.0
        row_i = np.floor(row_f)
        fy = row_f - row_i
        col_f = (qx / 14.0) + (row_i % 2) * 0.5
        fx = col_f - np.floor(col_f)
        dome = np.sin(fx * math.pi) * np.sin(fy * math.pi)
        seam = ((fx < 0.09) | (fx > 0.91) | (fy < 0.11)).astype(np.float32)
        rivet = (np.hypot(fx - 0.5, fy - 0.35) < 0.10).astype(np.float32)
        prgb = np.zeros((Q, Q, 3), dtype=np.float32)
        prgb[:, :, 0] = 0.19 + dome * 0.14 - seam * 0.10 + rivet * 0.28
        prgb[:, :, 1] = 0.19 + dome * 0.13 - seam * 0.10 + rivet * 0.22
        prgb[:, :, 2] = 0.21 + dome * 0.12 - seam * 0.10 + rivet * 0.09
        col[H:H+Q, H:H+Q, :3] = np.clip(prgb, 0.04, 1.0)
        height_map[H:H+Q, H:H+Q] = np.clip(0.36 + dome * 0.38 - seam * 0.20 + rivet * 0.14, 0, 1)
        rough_map[H:H+Q, H:H+Q] = np.clip(0.34 + seam * 0.36, 0.22, 0.78)
        metal_map[H:H+Q, H:H+Q] = np.clip(0.72 - seam * 0.58, 0.10, 0.80)
    else:
        acc = np.array(cfg["accent_rgb"], dtype=np.float32)
        tw = np.sin(qx * 0.28) * np.cos(qy * 0.28) * 0.020
        col[H:H+Q, H:H+Q, :3] = np.clip(acc[None, None, :] * (1.0 + tw[:, :, None]), 0, 1)
        height_map[H:H+Q, H:H+Q] = np.clip(0.50 + tw * 1.4, 0, 1)
        rough_map[H:H+Q, H:H+Q] = 0.58
        metal_map[H:H+Q, H:H+Q] = 0.04

    # Gold / bronze trim (smooth brushed)
    brush = np.sin(qx * 0.35) * 0.025
    col[H:H+Q, H+Q:S, :3] = np.clip(np.array([0.82, 0.63, 0.27], dtype=np.float32)[None, None, :] * (1.0 + brush[:, :, None]), 0, 1)
    height_map[H:H+Q, H+Q:S] = np.clip(0.52 + brush * 1.0, 0, 1)
    rough_map[H:H+Q, H+Q:S] = 0.30
    metal_map[H:H+Q, H+Q:S] = 0.78

    # Ivory inner collar
    inn = np.array(cfg["inner_rgb"], dtype=np.float32)
    fw = np.sin(qx * 0.4) * np.cos(qy * 0.4) * 0.010
    col[H+Q:S, H:H+Q, :3] = np.clip(inn[None, None, :] * (1.0 + fw[:, :, None]), 0, 1)
    height_map[H+Q:S, H:H+Q] = np.clip(0.50 + fw * 1.0, 0, 1)
    rough_map[H+Q:S, H:H+Q] = 0.72
    metal_map[H+Q:S, H:H+Q] = 0.0

    # Smooth lacquered dark silk/leather (hats, boots, official belt — ZERO jagged moiré!)
    peb = np.sin(qx * 0.22) * np.cos(qy * 0.22) * 0.015
    col[H+Q:S, H+Q:S, :3] = np.clip(np.array([0.11, 0.10, 0.095], dtype=np.float32)[None, None, :] * (1.0 + peb[:, :, None]), 0.03, 1.0)
    height_map[H+Q:S, H+Q:S] = np.clip(0.50 + peb * 1.2, 0, 1)
    rough_map[H+Q:S, H+Q:S] = 0.42
    metal_map[H+Q:S, H+Q:S] = 0.05

    if cfg.get("finish_atlas"):
        cfg["finish_atlas"](cfg, col, height_map, rough_map, metal_map)

    # Quadrant-clamped OpenGL Tangent-Space Normal Map (calibrated clean strengths!)
    nrm = np.zeros((S, S, 4), dtype=np.float32)
    nrm[:, :, 2] = 1.0
    nrm[:, :, 3] = 1.0
    regions = [
        (0, H, 0, H, 0.65),
        (0, H, H, S, 0.75),
        (H, S, 0, ey_w, 0.0),
        (H, S, ey_w, H, 0.55),
        (H, H+Q, H, H+Q, 2.8 if cfg["garment_style"] == "armor" else 0.75),
        (H, H+Q, H+Q, S, 0.60),
        (H+Q, S, H, H+Q, 0.45),
        (H+Q, S, H+Q, S, 0.55),
    ]
    for y0, y1, x0, x1, st in regions:
        if st <= 0:
            nrm[y0:y1, x0:x1, 0] = 0.5
            nrm[y0:y1, x0:x1, 1] = 0.5
            nrm[y0:y1, x0:x1, 2] = 1.0
            continue
        sub = height_map[y0:y1, x0:x1]
        p = np.pad(sub, 1, mode='edge')
        dx = (p[0:-2, 2:] + 2*p[1:-1, 2:] + p[2:, 2:] - (p[0:-2, 0:-2] + 2*p[1:-1, 0:-2] + p[2:, 0:-2])) * st
        dy = (p[2:, 0:-2] + 2*p[2:, 1:-1] + p[2:, 2:] - (p[0:-2, 0:-2] + 2*p[0:-2, 1:-1] + p[0:-2, 2:])) * st
        inv = 1.0 / np.sqrt(dx * dx + dy * dy + 1.0)
        nrm[y0:y1, x0:x1, 0] = (-dx * inv) * 0.5 + 0.5
        nrm[y0:y1, x0:x1, 1] = (-dy * inv) * 0.5 + 0.5
        nrm[y0:y1, x0:x1, 2] = (1.0 * inv) * 0.5 + 0.5

    orm = np.zeros((S, S, 4), dtype=np.float32)
    orm[:, :, 0] = 1.0
    orm[:, :, 1] = np.clip(rough_map, 0.05, 0.96)
    orm[:, :, 2] = np.clip(metal_map, 0.0, 0.90)
    orm[:, :, 3] = 1.0

    def save_and_pack_png(name, arr, is_data=False):
        png_path = os.path.join(TEX_TMP_DIR, f"{name}.png")
        im = bpy.data.images.new(name, width=S, height=S, alpha=True)
        im.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
        im.pixels.foreach_set(arr.ravel())
        im.filepath_raw = png_path
        im.file_format = 'PNG'
        im.save()
        bpy.data.images.remove(im)
        im2 = bpy.data.images.load(png_path, check_existing=False)
        im2.name = name
        im2.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
        im2.pack()
        return im2

    tag = cfg["id"]
    return (
        save_and_pack_png(f"T_{tag}_BaseColor", col, False),
        save_and_pack_png(f"T_{tag}_Normal", nrm, True),
        save_and_pack_png(f"T_{tag}_ORM", orm, True),
    )


def build_unified_material(cfg):
    im_col, im_nrm, im_orm = generate_archetype_atlas(cfg)
    mat = bpy.data.materials.new(f"M_{cfg['id']}")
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
    nrm_node.inputs["Strength"].default_value = 0.48
    nt.links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
    nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


UV_ZONES = {
    "skin":    (0.005, 0.005, 0.49, 0.49),
    "robe":    (0.51, 0.01, 0.48, 0.48),
    "eye":     (0.005, 0.505, 0.24, 0.49),
    "hair":    (0.258, 0.51, 0.232, 0.48),
    "accent":  (0.51, 0.51, 0.23, 0.23),
    "armor":   (0.51, 0.51, 0.23, 0.23),
    "gold":    (0.76, 0.51, 0.23, 0.23),
    "inner":   (0.51, 0.76, 0.23, 0.23),
    "leather": (0.76, 0.76, 0.23, 0.23),
}


def ensure_outward_normals(ob, center_pt):
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.normal_update()
    c = Vector(center_pt)
    out = sum(1 for f in bm.faces if f.normal.dot(f.calc_center_median() - c) > 0)
    if out < len(bm.faces) * 0.5:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.update()


def tag_part(ob, rig_zone):
    ob["rig_zone"] = rig_zone
    return ob


def set_mesh_zone_uv_and_ao(ob, zone, ao_fn=None, keep_existing_uv=False, rig_zone=None):
    if rig_zone is not None:
        ob["rig_zone"] = rig_zone
    me = ob.data
    u0, v0, uw, vh = UV_ZONES[zone]
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    if not keep_existing_uv:
        verts = me.vertices
        xs = np.array([v.co.x for v in verts])
        ys = np.array([v.co.y for v in verts])
        zs = np.array([v.co.z for v in verts])
        zmin, zmax = float(zs.min()), float(zs.max())
        zspan = max(1e-4, zmax - zmin)
        cx, cy = float(xs.mean()), float(ys.mean())
        for poly in me.polygons:
            for li in poly.loop_indices:
                v = verts[me.loops[li].vertex_index].co
                ang = (math.atan2(v.x - cx, -(v.y - cy)) / math.tau) % 1.0
                tv = (v.z - zmin) / zspan
                uv_layer[li].uv = (u0 + ang * uw, v0 + tv * vh)
    else:
        for poly in me.polygons:
            for li in poly.loop_indices:
                ou, ov = uv_layer[li].uv
                uv_layer[li].uv = (u0 + max(0.0, min(1.0, ou)) * uw, v0 + max(0.0, min(1.0, ov)) * vh)

    if "Col" not in me.color_attributes:
        me.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    col_attr = me.color_attributes["Col"].data
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index]
            val = ao_fn(v.co, v.normal) if ao_fn else 1.0
            if isinstance(val, tuple):
                col_attr[li].color = (val[0], val[1], val[2], 1.0)
            else:
                c = max(0.50, min(1.0, float(val)))
                col_attr[li].color = (c, c, c, 1.0)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()


def make_loft_object(name, rings, segs=24, cap_top=False, cap_bot=False):
    bm = bmesh.new()
    ring_verts = []
    for spec in rings:
        z, rx, ry = spec[0], spec[1], spec[2]
        cx = spec[3] if len(spec) > 3 else 0.0
        cy = spec[4] if len(spec) > 4 else 0.0
        f_amp = spec[5] if len(spec) > 5 else 0.0
        f_freq = spec[6] if len(spec) > 6 else 8
        f_phase = spec[7] if len(spec) > 7 else 0.0
        rv = []
        for s in range(segs):
            a = (s / segs) * math.tau
            fold = 1.0 + f_amp * (math.sin(a * f_freq + f_phase) + 0.35 * math.cos(a * (f_freq // 2 + 1) - f_phase * 0.7))
            x = cx + math.sin(a) * rx * fold
            y = cy - math.cos(a) * ry * fold
            rv.append(bm.verts.new((x, y, z)))
        ring_verts.append(rv)
    for r in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[r], ring_verts[r + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    if cap_bot:
        bm.faces.new(list(reversed(ring_verts[0])))
    if cap_top:
        bm.faces.new(ring_verts[-1])
    bm.normal_update()
    out = sum(1 for f in bm.faces if f.normal.dot(Vector((f.calc_center_median().x, f.calc_center_median().y, 0))) > 0)
    if out < len(bm.faces) * 0.45:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def make_tube_along_curve(name, pts, radii, segs=12, cap_ends=True):
    bm = bmesh.new()
    n = len(pts)
    ring_verts = []
    prev_up = Vector((0, -1, 0))
    for i in range(n):
        p = Vector(pts[i])
        if i == 0:
            t = (Vector(pts[1]) - p).normalized()
        elif i == n - 1:
            t = (p - Vector(pts[i - 1])).normalized()
        else:
            t = (Vector(pts[i + 1]) - Vector(pts[i - 1])).normalized()
        u = prev_up - t * prev_up.dot(t)
        if u.length < 1e-4:
            alt = Vector((1, 0, 0)) if abs(t.x) < 0.8 else Vector((0, 0, 1))
            u = alt - t * alt.dot(t)
        u.normalize()
        prev_up = u
        v_ax = t.cross(u).normalized()
        r = radii[i]
        rx, ry = (r[0], r[1]) if isinstance(r, (tuple, list)) else (r, r)
        rv = []
        for s in range(segs):
            a = (s / segs) * math.tau
            pos = p + u * (math.cos(a) * ry) + v_ax * (math.sin(a) * rx)
            rv.append(bm.verts.new(pos))
        ring_verts.append(rv)
    for i in range(n - 1):
        r0, r1 = ring_verts[i], ring_verts[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
    if cap_ends:
        bm.faces.new(list(reversed(ring_verts[0])))
        bm.faces.new(ring_verts[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ============================================================================
# MAKEHUMAN HEAD + RECESSED 3D GLOSSY EYEBALLS (CLEAN NECK BASE + EXACT BEARD!)
# ============================================================================
def build_makehuman_head_and_eyes(cfg):
    H = cfg["height"]
    pos = np.array(MH_HEAD["positions"], dtype=np.float32).reshape((-1, 3))
    uvs = np.array(MH_HEAD["uvs"], dtype=np.float32).reshape((-1, 2))
    idx = np.array(MH_HEAD["indices"], dtype=np.int32).reshape((-1, 3))

    jaw_y = MH_HEAD["landmarks"]["joint-jaw"][1]
    crown_y = float(pos[:, 1].max())
    head_h_orig = crown_y - jaw_y
    target_head_h = 0.214 if cfg["female"] else 0.226
    sc = (target_head_h / max(0.05, head_h_orig)) * (H / 1.75) ** 0.35
    crown_z = H - 0.015

    bx = -pos[:, 0] * sc
    by = pos[:, 2] * sc
    bz = (pos[:, 1] - crown_y) * sc + crown_z

    def pt3(p):
        return Vector((-p[0] * sc, p[2] * sc, (p[1] - crown_y) * sc + crown_z))

    def lm(name):
        return pt3(MH_HEAD["landmarks"][name])

    l_up, r_up = lm("joint-l-upperlid"), lm("joint-r-upperlid")
    l_lo, r_lo = lm("joint-l-lowerlid"), lm("joint-r-lowerlid")
    jaw_p = lm("joint-jaw")
    neck_p = lm("joint-neck")
    # Exact verified 3D surface coordinates for philtrum/upper lip, lips & lower chin!
    upper_lip_surf = pt3([0.0, 1.9115, -0.1575])
    mouth_lip_surf = pt3([0.0, 1.9020, -0.1560])
    chin_tip_surf = pt3([0.0, 1.8560, -0.1450])

    for i in range(len(bx)):
        vx, vy, vz = float(bx[i]), float(by[i]), float(bz[i])
        # Subtle eyelid lift so glossy 3D eyeballs read clearly & expressively
        lid_lift = 0.0026 if cfg["female"] else 0.0020
        for ep in (l_up, r_up):
            d = math.hypot((vx - ep.x) / 0.017, (vz - ep.z) / 0.0075)
            if vy < ep.y + 0.025 and d < 2.2:
                vz += lid_lift * math.exp(-d * d * 1.1)
        for ep in (l_lo, r_lo):
            d = math.hypot((vx - ep.x) / 0.016, (vz - ep.z) / 0.006)
            if vy < ep.y + 0.02 and d < 2.0:
                vz -= 0.0007 * math.exp(-d * d * 1.2)

        # Gender / role subtle facial bone morph
        if cfg["female"]:
            if vz < jaw_p.z + 0.045 and vy < 0.01:
                t = max(0.0, min(1.0, (jaw_p.z + 0.045 - vz) / 0.075))
                vx *= (1.0 - 0.11 * t)
                vy *= (1.0 - 0.03 * t)
            if 0.014 < abs(vx) < 0.035 and abs(vz - mouth_lip_surf.z) < 0.012 and vy < -0.08:
                vz += 0.0014 * math.exp(-((abs(vx) - 0.024) / 0.009) ** 2)
        elif cfg["id"] == "song-guard":
            if vz < jaw_p.z + 0.035 and abs(vx) > 0.025:
                t = max(0.0, min(1.0, (jaw_p.z + 0.035 - vz) / 0.065))
                vx *= (1.0 + 0.065 * t)

        # Cleanly tuck lower collarbone skirt vertices into cylindrical neck inside InnerCollar (ZERO flaring neck wings!)
        if vz < neck_p.z + 0.032:
            t_nk = max(0.0, min(1.0, (neck_p.z + 0.032 - vz) / 0.050))
            r_xy = math.hypot(vx, vy - 0.004)
            max_r = 0.047 * (1.0 - 0.12 * t_nk)
            if r_xy > max_r:
                k = (r_xy * (1.0 - t_nk * 0.92) + max_r * (t_nk * 0.92)) / r_xy
                vx *= k
                vy = 0.004 + (vy - 0.004) * k

        bx[i], by[i], bz[i] = vx, vy, vz

    verts = [(float(bx[i]), float(by[i]), float(bz[i])) for i in range(len(bx))]
    faces = [tuple(int(k) for k in tri) for tri in idx]
    me = bpy.data.meshes.new("Head_Mesh")
    me.from_pydata(verts, [], faces)
    uv_layer = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            uv_layer.data[li].uv = (float(uvs[vi, 0]), float(uvs[vi, 1]))
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()

    head_ob = bpy.data.objects.new("Head", me)
    bpy.context.scene.collection.objects.link(head_ob)
    ensure_outward_normals(head_ob, (0.0, 0.0, crown_z - 0.12))

    if not cfg.get("keep_head"):
        # Protect 100% of front face, ears & jawline; gently decimate ONLY rear skull behind ears
        vg_back = head_ob.vertex_groups.new(name="BackSkull")
        for v in me.vertices:
            if v.co.y > 0.038 and v.co.z > jaw_p.z:
                vg_back.add([v.index], 1.0, 'REPLACE')
        dec = head_ob.modifiers.new("DecBack", 'DECIMATE')
        dec.ratio = 0.55
        dec.vertex_group = "BackSkull"
        with bpy.context.temp_override(object=head_ob, active_object=head_ob, selected_objects=[head_ob]):
            bpy.ops.object.modifier_apply(modifier=dec.name)
        head_ob.vertex_groups.clear()

    eye_center_z = 0.5 * (l_up.z + l_lo.z)
    lip_c = cfg["lip_rgb"]
    lip_s = cfg["lip_strength"]
    blush = cfg["cheek_blush"]

    def head_ao_tint(co, nrm):
        r, g, b = 1.0, 1.0, 1.0
        for ep in (l_up, r_up):
            d_sock = math.hypot((co.x - ep.x) / 0.020, (co.z - (ep.z + 0.003)) / 0.010)
            if co.y < ep.y + 0.02 and d_sock < 1.30:
                s = 0.89 + 0.11 * (d_sock / 1.30)
                r *= s; g *= s * 0.98; b *= s * 0.97
        for sx in (-1, 1):
            d_chk = math.hypot((co.x - sx * 0.044) / 0.028, (co.z - (eye_center_z - 0.028)) / 0.024)
            if co.y < -0.045 and d_chk < 1.3:
                w = (1.0 - d_chk / 1.3) ** 2 * blush
                r = min(1.0, r + w * 0.26)
                g *= (1.0 - w * 0.40)
                b *= (1.0 - w * 0.48)
        d_lip = math.hypot(co.x / 0.024, (co.z - mouth_lip_surf.z) / 0.0095)
        if co.y < -0.095 and d_lip < 1.15:
            w = (1.0 - d_lip / 1.15) ** 1.6 * lip_s
            r = r * (1 - w) + lip_c[0] * w
            g = g * (1 - w) + lip_c[1] * w
            b = b * (1 - w) + lip_c[2] * w
        if co.z < jaw_p.z - 0.015:
            t_nk = min(1.0, (jaw_p.z - 0.015 - co.z) / 0.060)
            s = 1.0 - 0.16 * t_nk
            r *= s; g *= s * 0.97; b *= s * 0.95
        return (r, g, b)

    set_mesh_zone_uv_and_ao(head_ob, "skin", ao_fn=head_ao_tint, keep_existing_uv=True, rig_zone="head_neck")

    # Real 3D Glossy Recessed Eyeballs
    eye_objs = []
    eye_r = 0.0124 * (sc / 0.88)
    for ei, ep_raw in enumerate(MH_HEAD["eyes"]):
        ex = -ep_raw[0] * sc
        ey = ep_raw[2] * sc - 0.0014
        ez = (ep_raw[1] - crown_y) * sc + crown_z
        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=eye_r, location=(ex, ey, ez))
        eob = bpy.context.active_object
        eob.name = f"Eyeball_{ei}"
        set_mesh_zone_uv_and_ao(eob, "eye", ao_fn=lambda co, nrm: 0.96 if co.z > 0.004 else 1.0, keep_existing_uv=False, rig_zone="head_strict")
        eme = eob.data
        uvl = eme.uv_layers.active.data
        u0, v0, uw, vh = UV_ZONES["eye"]
        for poly in eme.polygons:
            for li in poly.loop_indices:
                v = eme.vertices[eme.loops[li].vertex_index].co
                if v.y < 0.002:
                    fu = 0.5 + (v.x / (eye_r * 1.08)) * 0.5
                    fv = 0.5 + (v.z / (eye_r * 1.08)) * 0.5
                else:
                    fu, fv = 0.08, 0.08
                uvl[li].uv = (u0 + max(0.01, min(0.99, fu)) * uw, v0 + max(0.01, min(0.99, fv)) * vh)
        eme.update()
        eye_objs.append(eob)

    # Official sculpted mandarin mustache & 3-strand goatee anchored right on philtrum & under chin!
    face_extras = []
    if cfg.get("beard"):
        for side in (-1, 1):
            m_pts = [
                (side * 0.002, upper_lip_surf.y - 0.002, upper_lip_surf.z + 0.001),
                (side * 0.012, upper_lip_surf.y + 0.001, upper_lip_surf.z - 0.001),
                (side * 0.024, upper_lip_surf.y + 0.007, upper_lip_surf.z - 0.007),
                (side * 0.033, upper_lip_surf.y + 0.015, upper_lip_surf.z - 0.019),
                (side * 0.036, upper_lip_surf.y + 0.019, upper_lip_surf.z - 0.035),
            ]
            m_ob = make_tube_along_curve(f"Mustache_{side}", m_pts, [0.0018, 0.0030, 0.0032, 0.0022, 0.0010], segs=8)
            set_mesh_zone_uv_and_ao(m_ob, "hair", rig_zone="head_strict")
            face_extras.append(m_ob)
        for sx, lng in [(-0.009, 0.062), (0.0, 0.088), (0.009, 0.062)]:
            g_pts = [
                (sx, chin_tip_surf.y + 0.003, chin_tip_surf.z + 0.002),
                (sx * 1.04, chin_tip_surf.y - 0.003, chin_tip_surf.z - 0.014),
                (sx * 1.02, chin_tip_surf.y - 0.007, chin_tip_surf.z - lng * 0.52),
                (sx * 0.80, chin_tip_surf.y - 0.002, chin_tip_surf.z - lng),
            ]
            g_ob = make_tube_along_curve(f"Beard_{sx:.2f}", g_pts, [(0.0038, 0.0022), (0.0064, 0.0036), (0.0052, 0.0032), (0.0016, 0.0012)], segs=8)
            set_mesh_zone_uv_and_ao(g_ob, "hair", rig_zone="head_strict")
            face_extras.append(g_ob)

    return [head_ob] + eye_objs + face_extras, {
        "crown_z": crown_z, "jaw_z": jaw_p.z, "neck_z": neck_p.z,
        "eye_z": eye_center_z, "head_r": 0.088 * (sc / 0.88), "head_cy": 0.004,
        "head_ob": head_ob,
    }


def build_song_hair_and_hat(cfg, hm):
    parts = []
    cz, ez, jz, r, cy = hm["crown_z"], hm["eye_z"], hm["jaw_z"], hm["head_r"], hm["head_cy"]
    is_fem = cfg["female"]

    # Natural full Northern Song skull-hugging hair dome covering upper forehead hairline & curving down around temples/nape!
    base_hair = make_loft_object("HairBase", [
        (jz + 0.005, r * 0.72, r * 0.86, 0.0, cy + 0.022, 0.010, 10, 0.2),
        (ez - 0.008, r * 0.94, r * 1.04, 0.0, cy + 0.012, 0.012, 12, 0.4),
        (ez + 0.044, r * 1.02, r * 1.12, 0.0, cy - 0.004, 0.010, 12, 0.1),
        (cz - 0.036, r * 0.99, r * 1.08, 0.0, cy - 0.012, 0.008, 10, 0.3),
        (cz - 0.012, r * 0.84, r * 0.92, 0.0, cy - 0.004, 0.006, 8, 0.0),
        (cz + 0.008, r * 0.42, r * 0.46, 0.0, cy + 0.002, 0.004, 8, 0.0),
    ], segs=28, cap_top=True, cap_bot=False)

    # Carve clean rounded arch hairline around the face (exposing eyes/cheeks/lower forehead cleanly, keeping hair over upper forehead & temples!)
    bm = bmesh.new()
    bm.from_mesh(base_hair.data)
    del_faces = []
    for f in bm.faces:
        fc = f.calc_center_median()
        # Arch curve: higher at center forehead (cz - 0.048), sloping gently down at temples (ez + 0.020)
        hl_z = (cz - 0.050) - (abs(fc.x) / (r * 0.95)) ** 1.8 * 0.042
        if fc.y < -0.018 and fc.z < hl_z:
            del_faces.append(f)
        elif fc.y < -0.040 and fc.z < cz - 0.036:
            del_faces.append(f)
    if del_faces:
        bmesh.ops.delete(bm, geom=del_faces, context='FACES')
    bm.to_mesh(base_hair.data)
    bm.free()

    # Smooth Shrinkwrap to exact MakeHuman skull surface -> ZERO hollow temple gaps!
    sw_h = base_hair.modifiers.new("HugSkull", 'SHRINKWRAP')
    sw_h.target = hm["head_ob"]
    sw_h.wrap_method = 'NEAREST_SURFACEPOINT'
    sw_h.wrap_mode = 'OUTSIDE_SURFACE'
    sw_h.offset = 0.0055
    sol_h = base_hair.modifiers.new("HairThick", 'SOLIDIFY')
    sol_h.thickness = 0.0050
    sol_h.offset = 1.0
    sm_h = base_hair.modifiers.new("HairSmooth", 'SMOOTH')
    sm_h.factor = 0.45
    sm_h.iterations = 2
    with bpy.context.temp_override(object=base_hair, active_object=base_hair, selected_objects=[base_hair]):
        bpy.ops.object.modifier_apply(modifier=sw_h.name)
        bpy.ops.object.modifier_apply(modifier=sol_h.name)
        bpy.ops.object.modifier_apply(modifier=sm_h.name)
    set_mesh_zone_uv_and_ao(base_hair, "hair", ao_fn=lambda c, n: 0.78 + 0.22 * max(0.0, (c.z - jz) / 0.22), rig_zone="head_strict")
    parts.append(base_hair)

    # Graceful skull-hugging temple sideburns / Song lady parted fringe (刘海/鬓发)
    for side in (-1, 1):
        if is_fem:
            fringe = make_tube_along_curve(f"LadyFringe_{side}", [
                (side * 0.006, -0.080, cz - 0.036),
                (side * 0.038, -0.074, cz - 0.044),
                (side * 0.068, -0.048, ez + 0.028),
                (side * 0.078, -0.018, ez - 0.018),
                (side * 0.068,  0.006, ez - 0.076),
            ], [(0.010, 0.0045), (0.017, 0.0065), (0.018, 0.0070), (0.013, 0.0055), (0.005, 0.003)], segs=10)
            sw_f = fringe.modifiers.new("HugSkullF", 'SHRINKWRAP')
            sw_f.target = hm["head_ob"]
            sw_f.wrap_method = 'NEAREST_SURFACEPOINT'
            sw_f.wrap_mode = 'OUTSIDE_SURFACE'
            sw_f.offset = 0.0045
            with bpy.context.temp_override(object=fringe, active_object=fringe, selected_objects=[fringe]):
                bpy.ops.object.modifier_apply(modifier=sw_f.name)
            set_mesh_zone_uv_and_ao(fringe, "hair", rig_zone="head_strict")
            parts.append(fringe)
        else:
            sb = make_tube_along_curve(f"Sideburn_{side}", [
                (side * 0.044, -0.068, cz - 0.044),
                (side * 0.068, -0.042, ez + 0.026),
                (side * 0.074, -0.016, ez - 0.006),
                (side * 0.068, -0.002, ez - 0.040),
            ], [(0.012, 0.0045), (0.014, 0.0055), (0.011, 0.0050), (0.0045, 0.0025)], segs=10)
            sw_s = sb.modifiers.new("HugSkullS", 'SHRINKWRAP')
            sw_s.target = hm["head_ob"]
            sw_s.wrap_method = 'NEAREST_SURFACEPOINT'
            sw_s.wrap_mode = 'OUTSIDE_SURFACE'
            sw_s.offset = 0.0035
            with bpy.context.temp_override(object=sb, active_object=sb, selected_objects=[sb]):
                bpy.ops.object.modifier_apply(modifier=sw_s.name)
            set_mesh_zone_uv_and_ao(sb, "hair", rig_zone="head_strict")
            parts.append(sb)

    style = cfg["hat_style"]
    if style == "custom":
        # Wardrobes with a fitted wrap, bun or comb supply their own
        # headwear over the hair base. A second cap would cut the bun.
        return parts
    if style == "lady_chignon":
        # Lush sculpted Song dynasty high chignon (朝天髻) + gold hairpin & pearl floral crown
        bun = make_loft_object("LadyChignon", [
            (cz - 0.014, 0.058, 0.060, 0.0, 0.012, 0.022, 10, 0.0),
            (cz + 0.020, 0.068, 0.070, 0.0, 0.016, 0.026, 10, 0.3),
            (cz + 0.052, 0.052, 0.054, 0.0, 0.014, 0.020, 10, 0.6),
            (cz + 0.072, 0.020, 0.022, 0.0, 0.012, 0.010, 8, 0.0),
        ], segs=20, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(bun, "hair", rig_zone="head_strict")
        parts.append(bun)
        # Sculpted nape bun behind neck
        nape = make_loft_object("LadyNapeBun", [
            (ez - 0.032, 0.046, 0.034, 0.0, 0.078),
            (ez - 0.006, 0.054, 0.042, 0.0, 0.082),
            (ez + 0.020, 0.038, 0.028, 0.0, 0.074),
        ], segs=16, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(nape, "hair", rig_zone="head_strict")
        parts.append(nape)
        pin = make_tube_along_curve("GoldHairpin", [(-0.088, 0.014, cz + 0.030), (0.0, 0.012, cz + 0.036), (0.092, 0.014, cz + 0.040)], [0.003, 0.0035, 0.004], segs=8)
        set_mesh_zone_uv_and_ao(pin, "gold", rig_zone="head_strict")
        parts.append(pin)
        for px, py, pz, pr, znm in [(0.084, 0.012, cz + 0.040, 0.0095, "gold"), (-0.074, 0.012, cz + 0.032, 0.0075, "gold"), (0.0, -0.052, cz + 0.006, 0.011, "inner"), (-0.024, -0.046, cz + 0.008, 0.007, "gold"), (0.024, -0.046, cz + 0.008, 0.007, "gold")]:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=pr, location=(px, py, pz))
            orn = bpy.context.active_object
            set_mesh_zone_uv_and_ao(orn, znm, rig_zone="head_strict")
            parts.append(orn)

    elif style == "scholar_futou":
        # Authentic seated Northern Song Dongpo / Fangjin scholar cap hugging skull snugly!
        hat = make_loft_object("ScholarCap", [
            (cz - 0.046, r * 0.96, r * 1.07, 0.0,  0.002, 0.006, 6, 0.0),
            (cz - 0.010, r * 0.97, r * 1.06, 0.0,  0.006, 0.006, 6, 0.0),
            (cz + 0.044, r * 0.82, r * 0.88, 0.0,  0.010, 0.008, 4, 0.0),
            (cz + 0.082, r * 0.64, r * 0.68, 0.0,  0.012, 0.005, 4, 0.0),
        ], segs=24, cap_top=True, cap_bot=False)
        set_mesh_zone_uv_and_ao(hat, "leather", ao_fn=lambda c, n: 0.80 + 0.20 * max(0, (c.z - (cz - 0.04)) / 0.12), rig_zone="head_strict")
        parts.append(hat)
        # Subtle jade/gold front cap clasp
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.009, location=(0.0, -r * 1.07, cz - 0.028))
        clasp = bpy.context.active_object
        clasp.scale = (1.1, 0.5, 1.3)
        with bpy.context.temp_override(object=clasp, active_object=clasp, selected_objects=[clasp]):
            bpy.ops.object.transform_apply(scale=True)
        set_mesh_zone_uv_and_ao(clasp, "gold", rig_zone="head_strict")
        parts.append(clasp)
        for side in (-1, 1):
            tie = make_tube_along_curve(f"CapTie_{side}", [
                (side * 0.024, 0.090, cz - 0.015),
                (side * 0.046, 0.104, cz - 0.068),
                (side * 0.058, 0.108, cz - 0.130),
            ], [(0.012, 0.003), (0.014, 0.003), (0.010, 0.0025)], segs=6)
            set_mesh_zone_uv_and_ao(tie, "leather", rig_zone="head_strict")
            parts.append(tie)

    elif style == "winged_futou":
        # Iconic Northern Song long-winged official Futou (展脚幞头) hugging skull snugly!
        crown = make_loft_object("OfficialFutou", [
            (cz - 0.048, r * 0.97, r * 1.08, 0.0,  0.002),
            (cz - 0.008, r * 0.98, r * 1.07, 0.0,  0.006),
            (cz + 0.052, r * 0.84, r * 0.88, 0.0,  0.012),
            (cz + 0.094, r * 0.64, r * 0.68, 0.0,  0.016),
        ], segs=24, cap_top=True, cap_bot=False)
        set_mesh_zone_uv_and_ao(crown, "leather", rig_zone="head_strict")
        parts.append(crown)
        for side in (-1, 1):
            wing = make_tube_along_curve(f"FutouWing_{side}", [
                (side * 0.080, 0.018, cz - 0.008),
                (side * 0.22,  0.024, cz - 0.006),
                (side * 0.34,  0.028, cz - 0.008),
            ], [(0.004, 0.014), (0.0035, 0.016), (0.003, 0.012)], segs=6)
            set_mesh_zone_uv_and_ao(wing, "leather", rig_zone="head_strict")
            parts.append(wing)

    elif style == "iron_helmet":
        # Regal domed Northern Song Imperial Guard helmet (凤翅兜鍪) seated cleanly at brow!
        helm_bowl = make_loft_object("GuardHelmBowl", [
            (cz - 0.046, r * 1.16, r * 1.24, 0.0, -0.002),  # Brow band
            (cz - 0.036, r * 1.32, r * 1.40, 0.0, -0.002),  # Gentle flared visor brim (NOT a flat plate!)
            (cz - 0.018, r * 1.12, r * 1.18, 0.0,  0.002),
            (cz + 0.024, r * 0.96, r * 1.02, 0.0,  0.004),
            (cz + 0.068, r * 0.64, r * 0.68, 0.0,  0.005),
            (cz + 0.096, 0.018,    0.018,    0.0,  0.005),
        ], segs=24, cap_top=True, cap_bot=False)
        set_mesh_zone_uv_and_ao(helm_bowl, "armor", ao_fn=lambda c, n: 0.80 + 0.20 * max(0, (c.z - (cz - 0.05)) / 0.14), rig_zone="head_strict")
        parts.append(helm_bowl)
        # Gilded bronze brow band & top finial
        brow_band = make_loft_object("HelmBrowBand", [
            (cz - 0.048, r * 1.20, r * 1.28, 0.0, -0.002),
            (cz - 0.032, r * 1.35, r * 1.43, 0.0, -0.002),
        ], segs=24)
        set_mesh_zone_uv_and_ao(brow_band, "gold", rig_zone="head_strict")
        parts.append(brow_band)
        finial = make_loft_object("HelmFinial", [
            (cz + 0.090, 0.024, 0.024, 0.0, 0.005),
            (cz + 0.118, 0.012, 0.012, 0.0, 0.005),
        ], segs=12, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(finial, "gold", rig_zone="head_strict")
        parts.append(finial)
        plume = make_loft_object("HelmPlume", [
            (cz + 0.112, 0.012, 0.012, 0.0, 0.005),
            (cz + 0.152, 0.026, 0.026, 0.0, 0.012),
            (cz + 0.180, 0.006, 0.006, 0.0, 0.018),
        ], segs=10, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(plume, "robe", rig_zone="head_strict")
        parts.append(plume)
        # Contoured curved lamellar cheek/neck guard (顿项) tapering snugly inward along jawline!
        neck_guard = make_loft_object("HelmetNeckWrap", [
            (jz - 0.032, r * 1.02, r * 1.08, 0.0, 0.016),
            (ez - 0.016, r * 1.10, r * 1.16, 0.0, 0.012),
            (cz - 0.040, r * 1.14, r * 1.20, 0.0, 0.004),
        ], segs=24)
        bm = bmesh.new()
        bm.from_mesh(neck_guard.data)
        front_cut = [f for f in bm.faces if f.calc_center_median().y < 0.004]
        if front_cut:
            bmesh.ops.delete(bm, geom=front_cut, context='FACES')
        bm.to_mesh(neck_guard.data)
        bm.free()
        sol_n = neck_guard.modifiers.new("ThickN", 'SOLIDIFY')
        sol_n.thickness = 0.007
        sol_n.offset = 1.0
        with bpy.context.temp_override(object=neck_guard, active_object=neck_guard, selected_objects=[neck_guard]):
            bpy.ops.object.modifier_apply(modifier=sol_n.name)
        set_mesh_zone_uv_and_ao(neck_guard, "armor", rig_zone="head_strict")
        parts.append(neck_guard)

    else:
        # Song commoner wrapped cloth cap (包巾) hugging skull snugly!
        cloth_cap = make_loft_object("HeadCloth", [
            (cz - 0.046, r * 0.96, r * 1.07, 0.0,  0.002, 0.012, 8, 0.0),
            (cz - 0.008, r * 0.96, r * 1.04, 0.0,  0.006, 0.014, 8, 0.4),
            (cz + 0.032, r * 0.70, r * 0.74, 0.0,  0.010, 0.010, 6, 0.8),
            (cz + 0.048, r * 0.24, r * 0.26, 0.0,  0.010, 0.006, 6, 0.0),
        ], segs=22, cap_top=True, cap_bot=False)
        set_mesh_zone_uv_and_ao(cloth_cap, "accent", rig_zone="head_strict")
        parts.append(cloth_cap)

    return parts


def build_collision_mannequin(cfg, hm):
    H = cfg["height"]
    sw, ww, hw = cfg["shoulder_w"], cfg["waist_w"], cfg["hip_w"]
    neck_z = hm["neck_z"]
    sh_z = neck_z - 0.070
    waist_z = H * 0.585
    hip_z = H * 0.505
    man = make_loft_object("TempMannequin", [
        (0.08, hw * 0.62, hw * 0.56, 0.0, 0.0),
        (H * 0.28, hw * 0.70, hw * 0.60, 0.0, 0.004),
        (hip_z, hw * 0.92, hw * 0.66, 0.0, 0.008),
        (waist_z, ww * 0.90, ww * 0.70, 0.0, -0.004),
        (sh_z - 0.06, sw * 0.80, sw * 0.54, 0.0, -0.006),
        (sh_z, sw * 0.86, sw * 0.48, 0.0, 0.0),
        (neck_z, 0.055, 0.055, 0.0, 0.005),
    ], segs=18, cap_top=True, cap_bot=True)
    mod = man.modifiers.new("Coll", 'COLLISION')
    mod.settings.thickness_outer = 0.010
    return man


def simulate_cloth_drape(cloth_ob, mannequin, pin_z_threshold, frames=16, wind_x=0.35):
    me = cloth_ob.data
    vg = cloth_ob.vertex_groups.new(name="Pin")
    for v in me.vertices:
        if v.co.z >= pin_z_threshold:
            vg.add([v.index], 1.0, 'REPLACE')
        elif v.co.z >= pin_z_threshold - 0.09:
            t = (v.co.z - (pin_z_threshold - 0.09)) / 0.09
            vg.add([v.index], t * t, 'REPLACE')

    bpy.ops.object.effector_add(type='WIND', location=(-1.2, -0.6, 0.8))
    wind_ob = bpy.context.active_object
    wind_ob.field.strength = wind_x
    wind_ob.rotation_euler = (0.0, math.radians(82), math.radians(15))

    cm = cloth_ob.modifiers.new("ClothDrape", 'CLOTH')
    cm.settings.quality = 6
    cm.settings.mass = 0.24
    cm.settings.tension_stiffness = 20.0
    cm.settings.compression_stiffness = 16.0
    cm.settings.bending_stiffness = 0.75
    cm.settings.air_damping = 1.8
    cm.settings.vertex_group_mass = "Pin"
    cm.collision_settings.use_collision = True
    cm.collision_settings.distance_min = 0.008

    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = frames
    for f in range(1, frames + 1):
        scene.frame_set(f)

    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_ob = cloth_ob.evaluated_get(depsgraph)
    new_me = bpy.data.meshes.new_from_object(eval_ob)
    old_me = cloth_ob.data
    cloth_ob.modifiers.clear()
    cloth_ob.vertex_groups.clear()
    cloth_ob.data = new_me
    bpy.data.meshes.remove(old_me)
    bpy.data.objects.remove(wind_ob, do_unlink=True)
    scene.frame_set(1)


def import_makehuman_hand(side, wrist_pos, arm_dir, scale_mul=1.0, skin_ao=0.96):
    """Build BOTH Left (+1) and Right (-1) relaxed 5-finger MakeHuman hands from clean open `handL` via exact orthonormal [thumb, palm, finger] frame!"""
    hd = LXY_MESHES["handL"]
    pos = np.array(hd["positions"], dtype=np.float32).reshape((-1, 3))
    idx = np.array(hd["indices"], dtype=np.int32).reshape((-1, 3))

    # In handL raw Three.js coords: thumb = -X, palm = +Z, fingers = +Y.
    # For Left (+1): bx = -x (thumb=+X), by = z (palm=+Y), bz = y - minY (fingers=+Z) -> det=+1!
    # For Right (-1): mirror X: bx = +x (thumb=-X), by = z (palm=+Y), bz = y - minY (fingers=+Z), flip face winding!
    min_y = float(pos[:, 1].min())
    bx = (-pos[:, 0]) if side > 0 else (+pos[:, 0])
    by = pos[:, 2]
    bz = pos[:, 1] - min_y
    hs = 0.84 * scale_mul

    verts = [(float(bx[i] * hs), float(by[i] * hs), float(bz[i] * hs)) for i in range(len(bx))]
    if side > 0:
        faces = [tuple(int(k) for k in tri) for tri in idx]
    else:
        faces = [(int(tri[0]), int(tri[2]), int(tri[1])) for tri in idx]

    me = bpy.data.meshes.new(f"Hand_{'L' if side > 0 else 'R'}_Mesh")
    me.from_pydata(verts, [], faces)
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()

    ob = bpy.data.objects.new(f"Hand_{'L' if side > 0 else 'R'}", me)
    bpy.context.scene.collection.objects.link(ob)

    # Gentle decimation keeps all 5 sculpted fingers plump & crisp!
    dec = ob.modifiers.new("DecHand", 'DECIMATE')
    dec.ratio = 0.34
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
        bpy.ops.object.modifier_apply(modifier=dec.name)

    ensure_outward_normals(ob, (0.0, 0.0, 0.08 * hs))

    # Exact orthonormal basis:
    #   finger_tgt = arm_dir (downward along forearm)
    #   palm_tgt   = inward toward thigh (-side * X, slightly backward +0.18 Y for natural dangle!)
    #   thumb_tgt  = forward (-Y)!
    finger_tgt = arm_dir.normalized()
    palm_hint = Vector((-side * 1.0, 0.18, 0.0))
    palm_tgt = (palm_hint - finger_tgt * palm_hint.dot(finger_tgt)).normalized()
    # Left hand (+1): local +X is thumb, +Y is palm, +Z is fingers -> col0 = thumb_tgt = palm_tgt x finger_tgt (check: (-1,0,0)x(0,0,-1) = (0,-1,0) = FORWARD!)
    # Right hand (-1): local -X is thumb, +Y is palm, +Z is fingers -> col0 = -thumb_tgt = palm_tgt x finger_tgt (check: (+1,0,0)x(0,0,-1) = (0,+1,0) = -FORWARD!)
    col0 = palm_tgt.cross(finger_tgt).normalized()
    col1 = palm_tgt
    col2 = finger_tgt
    rot_m = Matrix((
        (col0.x, col1.x, col2.x, 0.0),
        (col0.y, col1.y, col2.y, 0.0),
        (col0.z, col1.z, col2.z, 0.0),
        (0.0,    0.0,    0.0,    1.0),
    ))
    ob.data.transform(Matrix.Translation(Vector(wrist_pos)) @ rot_m)
    ob.data.update()

    # Map hand cleanly into uniform warm skin patch in Q0 (cheek/neck region)
    if not ob.data.uv_layers:
        ob.data.uv_layers.new(name="UVMap")
    uvl = ob.data.uv_layers.active.data
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            v = ob.data.vertices[ob.data.loops[li].vertex_index].co
            uvl[li].uv = (0.48 + (abs(v.x) * 0.15 % 0.04), 0.30 + (abs(v.z) * 0.15 % 0.04))
    set_mesh_zone_uv_and_ao(ob, "skin", ao_fn=lambda c, n: skin_ao * (0.90 + 0.10 * max(0, n.z)), keep_existing_uv=True, rig_zone="hand_L" if side > 0 else "hand_R")
    return ob


def build_song_body_and_garments(cfg, hm):
    parts = []
    H = cfg["height"]
    sw, ww, hw = cfg["shoulder_w"], cfg["waist_w"], cfg["hip_w"]
    neck_z = hm["neck_z"]
    sh_z = neck_z - 0.070
    chest_z = sh_z - 0.135
    waist_z = H * 0.585
    hip_z = H * 0.505
    knee_z = H * 0.285
    ankle_z = H * 0.068
    gstyle = cfg["garment_style"]

    mannequin = build_collision_mannequin(cfg, hm)

    # 1) Crisp Ivory Inner Collar (中单内领) cleanly wrapping tapered neck base (slender lower neckline for Song Lady!)
    collar_top_z = neck_z + (0.004 if cfg["female"] else 0.014)
    inner_collar = make_loft_object("InnerCollar", [
        (sh_z - 0.04,    0.084, 0.074, 0.0, -0.004),
        (neck_z - 0.022, 0.068, 0.066, 0.0,  0.002),
        (collar_top_z,   0.058, 0.058, 0.0,  0.004),
    ], segs=24)
    set_mesh_zone_uv_and_ao(inner_collar, "inner", ao_fn=lambda c, n: 0.90 + 0.10 * max(0, (c.z - sh_z) / 0.10), rig_zone="torso_robe")
    parts.append(inner_collar)

    # 2) Outer Garments: Smooth Anatomical Sloping Shoulders + Waist-Pinned Blender Cloth Sim Skirt!
    if gstyle in ("daopao", "gongfu"):
        hem_z = 0.125
        skirt_w = hw * (1.50 if gstyle == "gongfu" else 1.42)
        robe = make_loft_object("OuterRobe", [
            (hem_z,          skirt_w,        skirt_w * 0.82, 0.0,  0.008, 0.044, 9, 0.3),
            (hem_z + 0.16,   skirt_w * 0.92, skirt_w * 0.76, 0.0,  0.006, 0.038, 9, 0.5),
            (knee_z + 0.06,  skirt_w * 0.84, skirt_w * 0.70, 0.0,  0.005, 0.030, 8, 0.7),
            (hip_z - 0.04,   hw * 1.14,      hw * 0.84,      0.0,  0.006, 0.022, 8, 0.2),
            (hip_z + 0.04,   hw * 1.06,      hw * 0.78,      0.0,  0.004, 0.014, 7, 0.1),
            (waist_z - 0.02, ww * 1.02,      ww * 0.80,      0.0, -0.003, 0.008, 6, 0.2),
            (waist_z + 0.04, ww * 1.04,      ww * 0.81,      0.0, -0.005, 0.008, 6, 0.3),
            (chest_z,        sw * 0.92,      sw * 0.62,      0.0, -0.006, 0.006, 6, 0.0),
            (sh_z - 0.025,   sw * 0.95,      sw * 0.54,      0.0,  0.000, 0.003, 4, 0.0),
            (sh_z + 0.015,   sw * 0.68,      sw * 0.42,      0.0,  0.003, 0.0,   4, 0.0),
            (neck_z - 0.016, 0.070,          0.066,          0.0,  0.004, 0.0,   4, 0.0),
        ], segs=32)
        # Pin torso down to waist_z - 0.035 so belt & lapels sit cleanly with ZERO poke-through while lower skirt drapes!
        simulate_cloth_drape(robe, mannequin, pin_z_threshold=waist_z - 0.035, frames=16, wind_x=0.36)
        sol = robe.modifiers.new("Thick", 'SOLIDIFY')
        sol.thickness = 0.004
        sol.offset = 1.0
        with bpy.context.temp_override(object=robe, active_object=robe, selected_objects=[robe]):
            bpy.ops.object.modifier_apply(modifier=sol.name)
        set_mesh_zone_uv_and_ao(robe, "robe", ao_fn=lambda c, n: 0.78 + 0.22 * max(0.0, min(1.0, (c.z - hem_z) / (sh_z - hem_z))) * (0.88 + 0.12 * max(0, -n.y)), rig_zone="torso_robe")
        parts.append(robe)

        if gstyle == "daopao":
            # Crisp raised cross-lapel (交领右衽) sitting cleanly +1.4cm OUTSIDE the pinned chest!
            for side in (-1, 1):
                lap = make_tube_along_curve(f"Lapel_{side}", [
                    (side * 0.056, -0.048, neck_z - 0.016),
                    (side * 0.046, -sw * 0.60, sh_z - 0.05),
                    (0.016 if side < 0 else -0.014, -sw * 0.68, chest_z - 0.04),
                    (-0.088 if side < 0 else -0.016, -ww * 0.90, waist_z + 0.015),
                ], [(0.015, 0.006), (0.019, 0.007), (0.020, 0.007), (0.018, 0.006)], segs=8)
                set_mesh_zone_uv_and_ao(lap, "accent", rig_zone="torso_robe")
                parts.append(lap)
        else:
            pip = make_loft_object("RoundCollarPiping", [
                (neck_z - 0.028, 0.079, 0.075, 0.0, 0.003),
                (neck_z - 0.012, 0.076, 0.072, 0.0, 0.003),
            ], segs=22)
            set_mesh_zone_uv_and_ao(pip, "accent", rig_zone="torso_robe")
            parts.append(pip)

        # Belt cleanly wrapping OUTSIDE pinned waist (zero clipping!)
        belt_z = waist_z - (0.022 if gstyle == "gongfu" else 0.008)
        belt_r = (ww * 1.24, ww * 0.98) if gstyle == "gongfu" else (ww * 1.15, ww * 0.92)
        belt = make_loft_object("WaistBelt", [
            (belt_z - 0.024, belt_r[0], belt_r[1], 0.0, -0.003),
            (belt_z + 0.024, belt_r[0], belt_r[1], 0.0, -0.003),
        ], segs=24, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(belt, "leather" if gstyle == "gongfu" else "accent", rig_zone="torso_robe")
        parts.append(belt)
        for pi in range(6 if gstyle == "gongfu" else 1):
            ang = ((pi / 6.0) - 0.5) * math.pi * 1.3 if gstyle == "gongfu" else 0.0
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(math.sin(ang) * belt_r[0], -math.cos(ang) * belt_r[1] - 0.006, belt_z))
            plq = bpy.context.active_object
            plq.scale = (0.030, 0.010, 0.034)
            plq.rotation_euler = (0, 0, ang)
            with bpy.context.temp_override(object=plq, active_object=plq, selected_objects=[plq]):
                bpy.ops.object.transform_apply(scale=True, rotation=True)
            set_mesh_zone_uv_and_ao(plq, "gold", rig_zone="torso_robe")
            parts.append(plq)
        for sx in (-0.032, 0.032):
            sash = make_tube_along_curve(f"SashTail_{sx:.2f}", [
                (sx, -belt_r[1] - 0.008, belt_z - 0.02),
                (sx * 1.30, -hw * 0.96, hip_z - 0.02),
                (sx * 1.45, -hw * 1.08, knee_z + 0.14),
            ], [(0.015, 0.004), (0.017, 0.004), (0.013, 0.003)], segs=6)
            set_mesh_zone_uv_and_ao(sash, "accent", rig_zone="torso_robe")
            parts.append(sash)

    elif gstyle == "beizi_skirt":
        hem_z = 0.080
        high_w_z = waist_z + 0.085
        skirt = make_loft_object("PleatedSkirt", [
            (hem_z,         hw * 1.54, hw * 1.34, 0.0,  0.010, 0.044, 16, 0.0),
            (hem_z + 0.18,  hw * 1.40, hw * 1.18, 0.0,  0.008, 0.040, 16, 0.0),
            (knee_z + 0.10, hw * 1.24, hw * 1.02, 0.0,  0.006, 0.034, 16, 0.0),
            (hip_z,         hw * 1.08, hw * 0.84, 0.0,  0.006, 0.022, 16, 0.0),
            (waist_z,       ww * 1.02, ww * 0.82, 0.0, -0.002, 0.012, 14, 0.0),
            (high_w_z,      ww * 1.08, ww * 0.86, 0.0, -0.008, 0.006, 12, 0.0),
        ], segs=36, cap_top=True, cap_bot=False)
        simulate_cloth_drape(skirt, mannequin, pin_z_threshold=waist_z - 0.02, frames=16, wind_x=0.38)
        sol = skirt.modifiers.new("Thick", 'SOLIDIFY')
        sol.thickness = 0.0035
        sol.offset = 1.0
        with bpy.context.temp_override(object=skirt, active_object=skirt, selected_objects=[skirt]):
            bpy.ops.object.modifier_apply(modifier=sol.name)
        set_mesh_zone_uv_and_ao(skirt, "robe", ao_fn=lambda c, n: 0.78 + 0.22 * max(0.0, min(1.0, (c.z - hem_z) / (high_w_z - hem_z))), rig_zone="torso_robe")
        parts.append(skirt)

        bodice = make_loft_object("InnerBodice", [
            (waist_z,       ww * 1.00, ww * 0.80, 0.0, -0.005),
            (chest_z - 0.02, sw * 0.82, sw * 0.64, 0.0, -0.014),
            (sh_z - 0.02,   sw * 0.84, sw * 0.48, 0.0, -0.002),
            (sh_z + 0.016,  sw * 0.62, sw * 0.40, 0.0,  0.002),
            (neck_z - 0.016, 0.064,    0.060,     0.0,  0.003),
        ], segs=24)
        set_mesh_zone_uv_and_ao(bodice, "accent", rig_zone="torso_robe")
        parts.append(bodice)

        # Gracefully sloped Song Beizi open-front coat floating cleanly OUTSIDE PleatedSkirt (zero hem clipping!)
        beizi = make_loft_object("BeiziCoat", [
            (knee_z + 0.14, hw * 1.38, hw * 1.16, 0.0,  0.010, 0.022, 10, 0.2),
            (hip_z,         hw * 1.24, hw * 1.00, 0.0,  0.008, 0.016, 10, 0.4),
            (waist_z,       ww * 1.16, ww * 0.96, 0.0,  0.002, 0.012, 8, 0.1),
            (chest_z,       sw * 0.98, sw * 0.72, 0.0, -0.004, 0.006, 6, 0.0),
            (sh_z - 0.022,  sw * 0.98, sw * 0.56, 0.0,  0.000, 0.003, 4, 0.0),
            (sh_z + 0.018,  sw * 0.70, sw * 0.44, 0.0,  0.003, 0.0,   4, 0.0),
            (neck_z - 0.018, 0.072,    0.068,     0.0,  0.004, 0.0,   4, 0.0),
        ], segs=32)
        bm = bmesh.new()
        bm.from_mesh(beizi.data)
        slit = [f for f in bm.faces if f.calc_center_median().y < -0.036 and abs(f.calc_center_median().x) < 0.052]
        if slit:
            bmesh.ops.delete(bm, geom=slit, context='FACES')
        bm.to_mesh(beizi.data)
        bm.free()
        sol2 = beizi.modifiers.new("ThickB", 'SOLIDIFY')
        sol2.thickness = 0.0035
        sol2.offset = 1.0
        with bpy.context.temp_override(object=beizi, active_object=beizi, selected_objects=[beizi]):
            bpy.ops.object.modifier_apply(modifier=sol2.name)
        set_mesh_zone_uv_and_ao(beizi, "robe", ao_fn=lambda c, n: 0.84 + 0.16 * max(0.0, min(1.0, (c.z - knee_z) / (sh_z - knee_z))), rig_zone="torso_robe")
        parts.append(beizi)

        # High-waist ribbon belt & graceful front silk sashes sitting cleanly OUTSIDE skirt!
        for sx in (-0.024, 0.024):
            bow = make_tube_along_curve(f"LadyRibbon_{sx:.2f}", [
                (sx, -ww * 0.94, high_w_z - 0.01),
                (sx * 1.30, -hw * 0.98, hip_z),
                (sx * 1.48, -hw * 1.18, knee_z + 0.06),
            ], [(0.014, 0.0035), (0.017, 0.0035), (0.012, 0.003)], segs=6)
            set_mesh_zone_uv_and_ao(bow, "accent", rig_zone="torso_robe")
            parts.append(bow)

    elif gstyle == "armor":
        hem_z = 0.24
        under_tunic = make_loft_object("BattleTunic", [
            (hem_z,         hw * 1.36, hw * 1.12, 0.0,  0.006, 0.038, 8, 0.3),
            (knee_z + 0.08, hw * 1.24, hw * 1.00, 0.0,  0.005, 0.028, 8, 0.6),
            (hip_z,         hw * 1.10, hw * 0.84, 0.0,  0.004, 0.014, 6, 0.0),
            (waist_z,       ww * 1.02, ww * 0.80, 0.0, -0.004, 0.008, 6, 0.0),
            (sh_z - 0.02,   sw * 0.94, sw * 0.56, 0.0,  0.000, 0.0,   4, 0.0),
            (sh_z + 0.018,  sw * 0.68, sw * 0.44, 0.0,  0.002, 0.0,   4, 0.0),
            (neck_z - 0.015, 0.072,    0.068,     0.0,  0.004, 0.0,   4, 0.0),
        ], segs=28)
        simulate_cloth_drape(under_tunic, mannequin, pin_z_threshold=hip_z - 0.02, frames=14, wind_x=0.28)
        sol = under_tunic.modifiers.new("Thick", 'SOLIDIFY')
        sol.thickness = 0.004
        sol.offset = 1.0
        with bpy.context.temp_override(object=under_tunic, active_object=under_tunic, selected_objects=[under_tunic]):
            bpy.ops.object.modifier_apply(modifier=sol.name)
        set_mesh_zone_uv_and_ao(under_tunic, "robe", ao_fn=lambda c, n: 0.78 + 0.22 * max(0, min(1, (c.z - hem_z) / (sh_z - hem_z))), rig_zone="torso_robe")
        parts.append(under_tunic)

        cuirass = make_loft_object("ArmorCuirass", [
            (waist_z - 0.02, ww * 1.16, ww * 0.94, 0.0, -0.004, 0.005, 4, 0.0),
            (waist_z + 0.12, sw * 0.88, sw * 0.68, 0.0, -0.008, 0.004, 4, 0.0),
            (chest_z + 0.02, sw * 0.97, sw * 0.71, 0.0, -0.006, 0.004, 4, 0.0),
            (sh_z - 0.010,   sw * 0.92, sw * 0.56, 0.0,  0.000, 0.0,   4, 0.0),
        ], segs=24, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(cuirass, "armor", ao_fn=lambda c, n: 0.82 + 0.18 * max(0, n.z), rig_zone="torso_robe")
        parts.append(cuirass)

        # Gold chest-mirror plaque (护心镜) & gilded armor border!
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.052, location=(0.0, -sw * 0.71, chest_z - 0.01))
        mirror = bpy.context.active_object
        mirror.scale = (1.0, 0.25, 1.0)
        with bpy.context.temp_override(object=mirror, active_object=mirror, selected_objects=[mirror]):
            bpy.ops.object.transform_apply(scale=True)
        set_mesh_zone_uv_and_ao(mirror, "gold", rig_zone="torso_robe")
        parts.append(mirror)

        for side in (-1, 1):
            pauld = make_tube_along_curve(f"Pauldron_{side}", [
                (side * (sw * 0.68), 0.002, sh_z + 0.018),
                (side * (sw * 1.00), 0.002, sh_z - 0.036),
                (side * (sw * 1.12), 0.000, sh_z - 0.145),
            ], [(0.050, 0.066), (0.062, 0.080), (0.054, 0.070)], segs=12)
            set_mesh_zone_uv_and_ao(pauld, "armor", rig_zone="arm_L" if side > 0 else "arm_R")
            parts.append(pauld)

        belt = make_loft_object("ArmorBelt", [
            (waist_z - 0.034, ww * 1.24, ww * 1.02, 0.0, -0.004),
            (waist_z + 0.030, ww * 1.24, ww * 1.02, 0.0, -0.004),
        ], segs=24, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(belt, "leather", rig_zone="torso_robe")
        parts.append(belt)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.044, location=(0.0, -ww * 1.04, waist_z))
        bkl = bpy.context.active_object
        bkl.scale = (1.15, 0.45, 0.95)
        with bpy.context.temp_override(object=bkl, active_object=bkl, selected_objects=[bkl]):
            bpy.ops.object.transform_apply(scale=True)
        set_mesh_zone_uv_and_ao(bkl, "gold", rig_zone="torso_robe")
        parts.append(bkl)

        for side in (-1, 1):
            tasset = make_tube_along_curve(f"Tasset_{side}", [
                (side * (hw * 0.80), -0.004, waist_z - 0.03),
                (side * (hw * 1.06), -0.004, hip_z - 0.08),
                (side * (hw * 1.16),  0.000, knee_z + 0.09),
            ], [(0.020, 0.100), (0.020, 0.116), (0.016, 0.122)], segs=8)
            set_mesh_zone_uv_and_ao(tasset, "armor", rig_zone="torso_robe")
            parts.append(tasset)
        front_flap = make_tube_along_curve("FrontTasset", [
            (0.0, -ww * 1.00, waist_z - 0.03),
            (0.0, -hw * 0.98, hip_z - 0.06),
            (0.0, -hw * 1.06, knee_z + 0.10),
        ], [(0.084, 0.015), (0.098, 0.015), (0.090, 0.013)], segs=8)
        set_mesh_zone_uv_and_ao(front_flap, "armor", rig_zone="torso_robe")
        parts.append(front_flap)

    else:
        hem_z = hip_z - 0.16
        tunic = make_loft_object("CommonerTunic", [
            (hem_z,          hw * 1.22, hw * 0.94, 0.0,  0.004, 0.032, 8, 0.4),
            (hip_z,          hw * 1.10, hw * 0.82, 0.0,  0.004, 0.020, 8, 0.2),
            (waist_z - 0.02, ww * 1.02, ww * 0.80, 0.0, -0.003, 0.008, 6, 0.2),
            (waist_z + 0.04, ww * 1.04, ww * 0.81, 0.0, -0.004, 0.008, 6, 0.3),
            (chest_z,        sw * 0.91, sw * 0.62, 0.0, -0.006, 0.006, 6, 0.1),
            (sh_z - 0.022,   sw * 0.94, sw * 0.52, 0.0,  0.000, 0.003, 4, 0.0),
            (sh_z + 0.016,   sw * 0.66, sw * 0.42, 0.0,  0.002, 0.0,   4, 0.0),
            (neck_z - 0.016, 0.068,     0.064,     0.0,  0.004, 0.0,   4, 0.0),
        ], segs=28)
        simulate_cloth_drape(tunic, mannequin, pin_z_threshold=waist_z - 0.035, frames=14, wind_x=0.32)
        sol = tunic.modifiers.new("Thick", 'SOLIDIFY')
        sol.thickness = 0.004
        sol.offset = 1.0
        with bpy.context.temp_override(object=tunic, active_object=tunic, selected_objects=[tunic]):
            bpy.ops.object.modifier_apply(modifier=sol.name)
        set_mesh_zone_uv_and_ao(tunic, "robe", rig_zone="torso_robe")
        parts.append(tunic)

        sash = make_loft_object("ClothSash", [
            (waist_z - 0.028, ww * 1.15, ww * 0.92, 0.0, -0.003, 0.014, 8, 0.0),
            (waist_z + 0.026, ww * 1.15, ww * 0.92, 0.0, -0.003, 0.014, 8, 0.3),
        ], segs=22, cap_top=True, cap_bot=True)
        set_mesh_zone_uv_and_ao(sash, "accent", rig_zone="torso_robe")
        parts.append(sash)

    # 3) Natural Relaxed Arms (smooth deltoid shoulder blend!) + Identical Relaxed MakeHuman 5-Finger Hands!
    arm_meta = {}
    for side in (-1, 1):
        p_sh = Vector((side * (sw * 0.86), 0.004, sh_z - 0.032))
        arm_ang = math.radians(18 if cfg["female"] else 16)
        u_len = H * 0.164
        f_len = H * 0.150
        p_el = p_sh + Vector((side * math.sin(arm_ang) * u_len, 0.010, -math.cos(arm_ang) * u_len))
        p_wr = p_el + Vector((side * math.sin(arm_ang * 0.60) * f_len, -0.044, -math.cos(arm_ang * 0.60) * f_len))
        arm_meta[side] = (p_sh, p_el, p_wr)

        wide_slv = gstyle in ("daopao", "gongfu", "beizi_skirt")
        slv_pts = [
            p_sh + Vector((-side * 0.048, 0.0, 0.002)),
            p_sh.lerp(p_el, 0.45),
            p_el + Vector((0.0, 0.008, -0.008 if wide_slv else 0.0)),
            p_el.lerp(p_wr, 0.55) + Vector((0.0, 0.0, -0.022 if wide_slv else 0.0)),
            p_wr + Vector((0.0, 0.0, -0.006 if wide_slv else 0.0)),
        ]
        if wide_slv:
            r_list = [(0.048, 0.048), (0.056, 0.066), (0.064, 0.084), (0.068, 0.096), (0.046, 0.062)]
        elif gstyle == "armor":
            r_list = [(0.048, 0.048), (0.050, 0.052), (0.044, 0.046), (0.039, 0.041), (0.033, 0.034)]
        else:
            r_list = [(0.044, 0.044), (0.044, 0.046), (0.040, 0.042), (0.035, 0.037), (0.029, 0.029)]

        slv = make_tube_along_curve(f"Sleeve_{side}", slv_pts, r_list, segs=16, cap_ends=True)
        for v in slv.data.vertices:
            d_el = (v.co - p_el).length
            if d_el < 0.085:
                ang = math.atan2(v.co.y - p_el.y, v.co.x - p_el.x)
                v.co += v.normal * (math.sin(ang * 5.0 + side) * 0.0035 * (1.0 - d_el / 0.085))
        slv.data.update()
        set_mesh_zone_uv_and_ao(slv, "robe", ao_fn=lambda c, n: 0.82 + 0.18 * max(0, n.z), rig_zone="arm_L" if side > 0 else "arm_R")
        parts.append(slv)

        hand_dir = (p_wr - p_el).normalized()
        h_scale = (0.84 if cfg["female"] else 0.96) * (H / 1.75)
        hand_ob = import_makehuman_hand(side, p_wr - hand_dir * 0.026, hand_dir, scale_mul=h_scale)
        parts.append(hand_ob)

    # 4) Seamless Legs + Boots (semantically tagged leg_L / leg_R so zero left/right cross-pull!)
    leg_meta = {}
    leg_sep = hw * 0.54
    for side in (-1, 1):
        p_hip = Vector((side * leg_sep, 0.004, hip_z))
        p_kn = Vector((side * (leg_sep * 0.94), -0.014, knee_z))
        p_an = Vector((side * (leg_sep * 0.92), 0.006, ankle_z))
        leg_meta[side] = (p_hip, p_kn, p_an)

        is_bound = gstyle in ("duanhe", "armor")
        leg_pts = [
            p_hip + Vector((0, 0, 0.04)),
            p_hip.lerp(p_kn, 0.50),
            p_kn,
            p_kn.lerp(p_an, 0.50),
            Vector((p_an.x, p_an.y, 0.025)),
        ]
        if is_bound:
            lr = [(0.084, 0.088), (0.074, 0.078), (0.058, 0.062), (0.050, 0.052), (0.042, 0.044)]
        else:
            lr = [(0.074, 0.078), (0.064, 0.068), (0.052, 0.056), (0.046, 0.048), (0.040, 0.042)]
        leg_ob = make_tube_along_curve(f"Leg_{side}", leg_pts, lr, segs=14, cap_ends=True)
        set_mesh_zone_uv_and_ao(leg_ob, "armor" if gstyle == "armor" else "accent", ao_fn=lambda c, n: 0.74 + 0.26 * max(0, min(1, c.z / hip_z)), rig_zone="leg_L" if side > 0 else "leg_R")
        parts.append(leg_ob)

        boot_len = 0.210 if cfg["female"] else 0.240
        boot_w = 0.042 if cfg["female"] else 0.049
        boot = make_tube_along_curve(f"Boot_{side}", [
            Vector((p_an.x, p_an.y + 0.044, 0.044)),
            Vector((p_an.x, p_an.y - 0.022, 0.042)),
            Vector((p_an.x, p_an.y - boot_len * 0.56, 0.032)),
            Vector((p_an.x, p_an.y - boot_len * 0.84, 0.024)),
        ], [(boot_w * 0.92, 0.042), (boot_w * 1.05, 0.042), (boot_w * 0.96, 0.030), (boot_w * 0.50, 0.018)], segs=12, cap_ends=True)
        for v in boot.data.vertices:
            if v.co.z < 0.012:
                v.co.z = 0.0
        boot.data.update()
        set_mesh_zone_uv_and_ao(boot, "accent" if cfg["female"] else "leather", rig_zone="leg_L" if side > 0 else "leg_R")
        parts.append(boot)

    bpy.data.objects.remove(mannequin, do_unlink=True)
    return parts, {
        "sh_z": sh_z, "chest_z": chest_z, "waist_z": waist_z, "hip_z": hip_z,
        "knee_z": knee_z, "ankle_z": ankle_z, "arm_meta": arm_meta, "leg_meta": leg_meta,
    }


def build_humanoid_armature(cfg, hm, bm_meta):
    arm_data = bpy.data.armatures.new(f"ARM_{cfg['id']}")
    arm_ob = bpy.data.objects.new(f"ARM_{cfg['id']}", arm_data)
    bpy.context.scene.collection.objects.link(arm_ob)
    bpy.context.view_layer.objects.active = arm_ob
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def add_bone(bname, head, tail, parent=None, connect=False):
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = parent
            b.use_connect = connect
        return b

    hip_z, waist_z, chest_z, sh_z = bm_meta["hip_z"], bm_meta["waist_z"], bm_meta["chest_z"], bm_meta["sh_z"]
    neck_z, head_z, crown_z = hm["neck_z"], hm["jaw_z"] + 0.04, hm["crown_z"]

    b_root = add_bone("root", (0, 0, 0), (0, -0.18, 0))
    b_pelvis = add_bone("pelvis", (0, 0, hip_z), (0, 0, waist_z), b_root, False)
    b_spine = add_bone("spine", (0, 0, waist_z), (0, 0, chest_z), b_pelvis, True)
    b_chest = add_bone("chest", (0, 0, chest_z), (0, 0, neck_z - 0.02), b_spine, True)
    b_neck = add_bone("neck", (0, 0, neck_z - 0.02), (0, 0, head_z), b_chest, True)
    add_bone("head", (0, 0, head_z), (0, 0, crown_z + 0.04), b_neck, True)

    for side, sfx in [(1, ".L"), (-1, ".R")]:
        p_sh, p_el, p_wr = bm_meta["arm_meta"][side]
        hand_tip = p_wr + (p_wr - p_el).normalized() * 0.16
        b_cl = add_bone(f"clavicle{sfx}", (side * 0.035, 0.0, sh_z - 0.015), p_sh, b_chest, False)
        b_ua = add_bone(f"upperarm{sfx}", p_sh, p_el, b_cl, True)
        b_fa = add_bone(f"forearm{sfx}", p_el, p_wr, b_ua, True)
        add_bone(f"hand{sfx}", p_wr, hand_tip, b_fa, True)

        p_hip, p_kn, p_an = bm_meta["leg_meta"][side]
        b_th = add_bone(f"thigh{sfx}", p_hip, p_kn, b_pelvis, False)
        b_ca = add_bone(f"calf{sfx}", p_kn, p_an, b_th, True)
        add_bone(f"foot{sfx}", p_an, (p_an.x, p_an.y - 0.16, 0.02), b_ca, True)

    for b in eb:
        b.roll = 0.0
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm_ob


# ============================================================================
# PER-PART SEMANTIC SKIN WEIGHTING (ZERO CROSS-CONTAMINATION EVER!)
# ============================================================================
def assign_weights_per_part(parts, arm_ob, hm, bm_meta):
    def seg_dist_t(p, a, b):
        ab = b - a
        l2 = ab.length_squared
        if l2 < 1e-8:
            return (p - a).length, 0.0
        t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
        return (p - (a + ab * t)).length, t

    sh_z, chest_z, waist_z, hip_z, knee_z, ankle_z = (
        bm_meta["sh_z"], bm_meta["chest_z"], bm_meta["waist_z"],
        bm_meta["hip_z"], bm_meta["knee_z"], bm_meta["ankle_z"]
    )
    neck_z, jaw_z = hm["neck_z"], hm["jaw_z"]
    bone_names = [b.name for b in arm_ob.data.bones if b.name != "root"]

    for ob in parts:
        # Apply object transform to mesh vertices first so vertex coords are exact world coords
        with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob]):
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        rz = ob.get("rig_zone", "torso_robe")
        ob.vertex_groups.clear()
        vg_map = {bn: ob.vertex_groups.new(name=bn) for bn in bone_names}

        for v in ob.data.vertices:
            p = v.co
            w = {}

            if rz == "head_strict":
                w["head"] = 1.0

            elif rz == "head_neck":
                # ENTIRE face, lips, chin, ears, jawline stay 100% rigid on `head`!
                # Only neck cylinder strictly below jaw_z - 0.020 blends smoothly into neck & chest!
                if p.z >= jaw_z - 0.018 or p.y < -0.055:
                    w["head"] = 1.0
                else:
                    t_h = max(0.0, min(1.0, (p.z - (neck_z - 0.045)) / max(0.02, (jaw_z - 0.018) - (neck_z - 0.045))))
                    w["head"] = t_h * t_h
                    w["neck"] = (1.0 - t_h * t_h) * 0.78
                    w["chest"] = (1.0 - t_h) * 0.22

            elif rz in ("hand_L", "hand_R"):
                side = 1 if rz == "hand_L" else -1
                sfx = ".L" if side > 0 else ".R"
                _, p_el, p_wr = bm_meta["arm_meta"][side]
                arm_dir = (p_wr - p_el).normalized()
                along = (p - p_wr).dot(arm_dir)
                t_hw = max(0.0, min(1.0, (along + 0.028) / 0.050))
                w[f"hand{sfx}"] = 0.30 + 0.70 * t_hw
                w[f"forearm{sfx}"] = 0.70 * (1.0 - t_hw)

            elif rz in ("arm_L", "arm_R"):
                side = 1 if rz == "arm_L" else -1
                sfx = ".L" if side > 0 else ".R"
                p_sh, p_el, p_wr = bm_meta["arm_meta"][side]
                d_ua, t_ua = seg_dist_t(p, p_sh, p_el)
                d_fa, t_fa = seg_dist_t(p, p_el, p_wr)
                if d_fa <= d_ua:
                    # Smooth elbow crease blend
                    t_el = max(0.0, min(1.0, t_fa / 0.28))
                    w[f"forearm{sfx}"] = 0.45 + 0.55 * t_el
                    w[f"upperarm{sfx}"] = 0.55 * (1.0 - t_el)
                else:
                    if t_ua < 0.30:
                        sb = t_ua / 0.30
                        w[f"upperarm{sfx}"] = 0.35 + 0.65 * sb
                        w[f"clavicle{sfx}"] = 0.40 * (1.0 - sb)
                        w["chest"] = 0.25 * (1.0 - sb)
                    elif t_ua > 0.78:
                        eb_t = (t_ua - 0.78) / 0.22
                        w[f"upperarm{sfx}"] = 1.0 - 0.45 * eb_t
                        w[f"forearm{sfx}"] = 0.45 * eb_t
                    else:
                        w[f"upperarm{sfx}"] = 1.0

            elif rz in ("leg_L", "leg_R"):
                sfx = ".L" if rz == "leg_L" else ".R"
                if p.z < ankle_z + 0.042:
                    t_f = max(0.0, min(1.0, (ankle_z + 0.042 - p.z) / 0.075))
                    w[f"foot{sfx}"] = 0.20 + 0.80 * t_f
                    w[f"calf{sfx}"] = 0.80 * (1.0 - t_f)
                elif p.z < knee_z + 0.045:
                    t_k = max(0.0, min(1.0, (knee_z + 0.045 - p.z) / 0.090))
                    w[f"calf{sfx}"] = t_k
                    w[f"thigh{sfx}"] = 1.0 - t_k
                else:
                    t_hi = max(0.0, min(1.0, (p.z - (hip_z - 0.06)) / 0.10))
                    w["pelvis"] = 0.45 * t_hi
                    w[f"thigh{sfx}"] = 1.0 - 0.45 * t_hi

            else:
                # Torso, Outer Robe, Skirt, Belts, Lapels, Armor Cuirass, Tassets (NEVER grabbed by arms!)
                if p.z >= chest_z:
                    t_c = max(0.0, min(1.0, (p.z - chest_z) / max(0.05, sh_z - chest_z)))
                    w["chest"] = 0.65 + 0.35 * t_c
                    w["spine"] = 0.35 * (1.0 - t_c)
                elif p.z >= waist_z:
                    t_s = max(0.0, min(1.0, (p.z - waist_z) / max(0.05, chest_z - waist_z)))
                    w["spine"] = 0.55 + 0.25 * (1.0 - abs(t_s - 0.5) * 2.0)
                    w["chest"] = 0.45 * t_s
                    w["pelvis"] = 0.45 * (1.0 - t_s)
                elif p.z >= hip_z + 0.02:
                    t_p = max(0.0, min(1.0, (p.z - (hip_z + 0.02)) / max(0.04, waist_z - (hip_z + 0.02))))
                    w["pelvis"] = 1.0 - 0.45 * t_p
                    w["spine"] = 0.45 * t_p
                else:
                    # Smooth flowing robe/skirt deformation driven gently by left/right thighs & calves!
                    lr_soft = 0.085
                    w_l = 0.5 + 0.5 * math.tanh(p.x / lr_soft)
                    w_r = 1.0 - w_l
                    if p.z < knee_z + 0.03:
                        t_k = max(0.0, min(1.0, (knee_z + 0.03 - p.z) / max(0.08, knee_z - ankle_z)))
                        c_fac = 0.20 + 0.65 * t_k
                        t_fac = 1.0 - c_fac
                        if w_l > 0.04:
                            w["calf.L"] = w_l * c_fac; w["thigh.L"] = w_l * t_fac
                        if w_r > 0.04:
                            w["calf.R"] = w_r * c_fac; w["thigh.R"] = w_r * t_fac
                    else:
                        t_hi = max(0.0, min(1.0, (p.z - knee_z) / max(0.06, (hip_z + 0.02) - knee_z)))
                        pel_w = 0.18 + 0.70 * (t_hi ** 1.5)
                        rem = 1.0 - pel_w
                        w["pelvis"] = pel_w
                        if w_l > 0.04:
                            w["thigh.L"] = rem * w_l
                        if w_r > 0.04:
                            w["thigh.R"] = rem * w_r

            top4 = sorted([(k, val) for k, val in w.items() if val > 0.005], key=lambda x: -x[1])[:4]
            tot = sum(val for _, val in top4) or 1.0
            for bname, val in top4:
                vg_map[bname].add([v.index], val / tot, 'REPLACE')


def join_weighted_parts(parts, name, mat, arm_ob):
    bpy.ops.object.select_all(action='DESELECT')
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name + "_Mesh"
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    min_z = min(v.co.z for v in ob.data.vertices)
    if abs(min_z) > 1e-4:
        for v in ob.data.vertices:
            v.co.z -= min_z
        ob.data.update()
        # Shift armature bones by exact same -min_z so joints stay 100% aligned!
        bpy.context.view_layer.objects.active = arm_ob
        bpy.ops.object.mode_set(mode='EDIT')
        for b in arm_ob.data.edit_bones:
            if b.name != "root":
                b.head.z -= min_z
                b.tail.z -= min_z
        bpy.ops.object.mode_set(mode='OBJECT')

    ob.parent = arm_ob
    amod = ob.modifiers.new("Armature", 'ARMATURE')
    amod.object = arm_ob
    amod.use_vertex_groups = True
    return ob


# ============================================================================
# EXACT WORLD-AXIS-TO-BONE-LOCAL HUMAN ANIMATION ENGINE (`Walk` & `Idle`)
# ============================================================================
def author_human_animations(arm_ob, cfg):
    gait = cfg["gait"]
    is_lady = cfg["female"]
    is_guard = gait == "guard"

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

    stride_scale = 0.80 if is_lady else (1.06 if is_guard else (1.02 if gait == "commoner" else 0.92))
    hip_amp = 22.0 * stride_scale
    knee_swing = 42.0 * stride_scale
    arm_amp = (12.0 if is_lady else (17.0 if is_guard else 14.0)) * stride_scale

    def walk_pose(pbs, u):
        ph = u * math.tau
        s, c = math.sin(ph), math.cos(ph)
        s2 = math.sin(ph * 2.0)

        pbs["pelvis"].location = Vector((s * (0.018 if is_lady else 0.013), 0.0, -abs(c) * 0.020 * stride_scale + 0.008))
        set_world_rot(pbs["pelvis"], rx_deg=2.0 + s2 * 1.2, ry_deg=c * 2.8, rz_deg=s * (5.2 if is_lady else 3.8))
        set_world_rot(pbs["spine"], rx_deg=1.8 - s2 * 0.9, ry_deg=-c * 1.6, rz_deg=-s * 4.0)
        set_world_rot(pbs["chest"], rx_deg=1.0, ry_deg=-c * 1.4, rz_deg=-s * 4.5)
        set_world_rot(pbs["neck"], rx_deg=-1.6, ry_deg=c * 0.9, rz_deg=s * 2.0)
        set_world_rot(pbs["head"], rx_deg=-1.0 + s2 * 0.9, ry_deg=-c * 0.7, rz_deg=s * 1.6)

        for sfx, phase_off in [(".L", 0.0), (".R", math.pi)]:
            lp = ph + phase_off
            th_fwd = math.sin(lp) * hip_amp + 2.0
            swing_lift = max(0.0, math.cos(lp - 0.35))
            land_cush = max(0.0, -math.sin(lp - 0.25)) * 0.26
            knee_back = (swing_lift ** 1.35) * knee_swing + land_cush * 18.0
            foot_pitch = -math.sin(lp) * 11.0 - swing_lift * 9.0

            set_world_rot(pbs[f"thigh{sfx}"], rx_deg=-th_fwd)
            set_world_rot(pbs[f"calf{sfx}"], rx_deg=knee_back)
            set_world_rot(pbs[f"foot{sfx}"], rx_deg=foot_pitch)

        for side, sfx, phase_off in [(1, ".L", math.pi), (-1, ".R", 0.0)]:
            ap = ph + phase_off
            sw_fwd = math.sin(ap) * arm_amp
            el_fwd = (20.0 if is_lady else 13.0) + max(0.0, math.sin(ap)) * 15.0
            adduct_y = side * (6.0 if is_lady else 4.5)
            set_world_rot(pbs[f"upperarm{sfx}"], rx_deg=-sw_fwd, ry_deg=adduct_y)
            set_world_rot(pbs[f"forearm{sfx}"], rx_deg=-el_fwd, ry_deg=side * (5.0 if is_lady else 2.5))
            set_world_rot(pbs[f"hand{sfx}"], rx_deg=-4.0 + sw_fwd * 0.2)

    def idle_pose(pbs, u):
        ph = u * math.tau
        br = math.sin(ph)
        gl = math.sin(ph + 0.7)

        pbs["pelvis"].location = Vector((0.010 + br * 0.002, 0.0, -0.005 + br * 0.003))
        set_world_rot(pbs["pelvis"], rx_deg=1.0, ry_deg=2.0, rz_deg=-3.6 + gl * 1.0)
        set_world_rot(pbs["spine"], rx_deg=0.8 - br * 1.2, ry_deg=-1.6, rz_deg=2.8)
        set_world_rot(pbs["chest"], rx_deg=-br * 1.8, ry_deg=-1.0, rz_deg=2.0 - gl * 1.2)
        set_world_rot(pbs["neck"], rx_deg=0.6 + br * 0.7, ry_deg=gl * 1.0, rz_deg=gl * 3.0)
        set_world_rot(pbs["head"], rx_deg=-1.0 + br * 0.9, ry_deg=gl * 1.8, rz_deg=gl * 5.2 + (2.0 if is_lady else -1.8))

        set_world_rot(pbs["thigh.L"], rx_deg=1.5)
        set_world_rot(pbs["calf.L"], rx_deg=3.0)
        set_world_rot(pbs["thigh.R"], rx_deg=-5.0)
        set_world_rot(pbs["calf.R"], rx_deg=9.0)
        set_world_rot(pbs["foot.R"], rx_deg=-4.0)

        if is_lady:
            set_world_rot(pbs["upperarm.L"], rx_deg=-7.0, ry_deg=7.0)
            set_world_rot(pbs["forearm.L"], rx_deg=-32.0 - br * 2.0, ry_deg=14.0)
            set_world_rot(pbs["upperarm.R"], rx_deg=-11.0, ry_deg=-7.0)
            set_world_rot(pbs["forearm.R"], rx_deg=-42.0 + br * 2.0, ry_deg=-18.0)
        elif is_guard:
            set_world_rot(pbs["upperarm.L"], rx_deg=-4.0, ry_deg=5.0)
            set_world_rot(pbs["forearm.L"], rx_deg=-22.0 - br * 1.5, ry_deg=8.0)
            set_world_rot(pbs["upperarm.R"], rx_deg=-9.0, ry_deg=-5.0)
            set_world_rot(pbs["forearm.R"], rx_deg=-32.0 + br * 1.5, ry_deg=-10.0)
        else:
            set_world_rot(pbs["upperarm.L"], rx_deg=-4.0, ry_deg=6.0)
            set_world_rot(pbs["forearm.L"], rx_deg=-18.0 - br * 1.8, ry_deg=8.0)
            set_world_rot(pbs["upperarm.R"], rx_deg=-8.0, ry_deg=-6.0)
            set_world_rot(pbs["forearm.R"], rx_deg=-28.0 + br * 1.8, ry_deg=-14.0)

        if cfg.get("idle_feet"):
            cfg["idle_feet"](pbs, u)

    act_walk = make_action("Walk", 33, cfg.get("walk_pose", walk_pose))
    act_idle = make_action("Idle", 61, idle_pose)
    arm_ob.animation_data.action = act_walk
    arm_ob.animation_data.action_slot = act_walk.slots[0]
    bpy.context.scene.frame_set(1)
    bpy.ops.object.mode_set(mode='OBJECT')
    return act_walk, act_idle


def render_review_sheet(arm_ob, mesh_ob, cfg):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.15

    world = bpy.data.worlds.new("ReviewWorld")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.18, 0.20, 0.22, 1.0)
    bg.inputs["Strength"].default_value = 0.72

    H = cfg["height"]
    lights = []
    for lname, loc, energy, col in [
        ("Key", (1.2, -1.8, 2.4), 95, (1.0, 0.95, 0.88)),
        ("Fill", (-1.4, -1.2, 1.6), 44, (0.84, 0.90, 1.0)),
        ("Rim", (0.2, 1.5, 2.2), 85, (1.0, 0.92, 0.80)),
    ]:
        ld = bpy.data.lights.new(lname, type='AREA')
        ld.energy = energy
        ld.size = 1.2
        ld.color = col
        lo = bpy.data.objects.new(lname, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, H * 0.65)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        lights.append(lo)

    cam_d = bpy.data.cameras.new("RevCam")
    cam = bpy.data.objects.new("RevCam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def snap(fname, loc, target, lens, frame_num, w=512, h=512):
        scene.frame_set(frame_num)
        cam_d.lens = lens
        cam.location = loc
        cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.resolution_x = w
        scene.render.resolution_y = h
        scene.render.filepath = os.path.join(REVIEW_DIR, fname)
        bpy.ops.render.render(write_still=True)

    arm_ob.animation_data.action = bpy.data.actions["Idle"]
    arm_ob.animation_data.action_slot = bpy.data.actions["Idle"].slots[0]
    snap(f"{cfg['id']}_portrait.png", (0.14, -0.74, H - 0.12), (0.0, -0.02, H - 0.13), 74, 15, 512, 512)

    arm_ob.animation_data.action = bpy.data.actions["Walk"]
    arm_ob.animation_data.action_slot = bpy.data.actions["Walk"].slots[0]
    snap(f"{cfg['id']}_walk34.png", (1.28, -2.75, H * 0.56), (0.0, 0.0, H * 0.52), 50, 9, 512, 640)

    bpy.data.objects.remove(cam, do_unlink=True)
    for lo in lights:
        bpy.data.objects.remove(lo, do_unlink=True)
    scene.frame_set(1)


if __name__ == "__main__":
    manifest = {
        "version": 1,
        "description": "Blender 5.2 3A Northern Song Dynasty Rigged Human Archetypes (MakeHuman sculpted head + 3D eyeballs + 5-finger hands + Cloth-Sim Song garments + 20-bone humanoid armature + Walk/Idle clips)",
        "humans": {},
    }

    for cfg in ARCHETYPES:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        mat = build_unified_material(cfg)
        head_parts, hm = build_makehuman_head_and_eyes(cfg)
        hair_parts = build_song_hair_and_hat(cfg, hm)
        body_parts, bm_meta = build_song_body_and_garments(cfg, hm)

        all_parts = head_parts + hair_parts + body_parts
        arm_ob = build_humanoid_armature(cfg, hm, bm_meta)
        assign_weights_per_part(all_parts, arm_ob, hm, bm_meta)
        mesh_ob = join_weighted_parts(all_parts, cfg["name"], mat, arm_ob)
        author_human_animations(arm_ob, cfg)
        render_review_sheet(arm_ob, mesh_ob, cfg)

        out_glb = os.path.join(EXPORT_DIR, f"{cfg['id']}.glb")
        bpy.ops.object.select_all(action='DESELECT')
        arm_ob.select_set(True)
        mesh_ob.select_set(True)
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
            export_image_quality=88,
            export_skins=True,
            export_def_bones=False,
            export_all_influences=False,
            export_animations=True,
            export_animation_mode='NLA_TRACKS',
            export_force_sampling=True,
            export_optimize_animation_size=True,
        )

        fsize_kb = round(os.path.getsize(out_glb) / 1024.0, 1)
        tri_count = sum(len(p.vertices) - 2 for p in mesh_ob.data.polygons)
        dims = [round(v, 3) for v in mesh_ob.dimensions]

        # Export ultra-lightweight ~2.1k-tri LOD1 mesh (no duplicate textures! shares LOD0's 1024x1024 PBR Atlas) for >36m GPU Morph crowds -> 7x fewer GPU tris!
        lod1_glb = os.path.join(EXPORT_DIR, f"{cfg['id']}-lod1.glb")
        dec_lod1 = mesh_ob.modifiers.new("LOD1Decimate", 'DECIMATE')
        dec_lod1.ratio = 0.145
        # Move Decimate above Armature modifier so skin weights & UVs collapse cleanly in bind pose!
        with bpy.context.temp_override(object=mesh_ob, active_object=mesh_ob, selected_objects=[mesh_ob]):
            bpy.ops.object.modifier_move_to_index(modifier=dec_lod1.name, index=0)
            bpy.ops.object.modifier_apply(modifier=dec_lod1.name)
        lod1_tris = sum(len(p.vertices) - 2 for p in mesh_ob.data.polygons)
        bpy.ops.object.select_all(action='DESELECT')
        arm_ob.select_set(True)
        mesh_ob.select_set(True)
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
        print(f"EXPORTED {cfg['id']}.glb | tris={tri_count} ({fsize_kb}KB) | LOD1 tris={lod1_tris} ({lod1_kb}KB) | bones={len(arm_ob.data.bones)} | dims={dims}")

        manifest["humans"][cfg["id"]] = {
            "url": f"./assets/humans/{cfg['id']}.glb",
            "lod1Url": f"./assets/humans/{cfg['id']}-lod1.glb",
            "kind": "skinned",
            "targetHeight": cfg["height"],
            "walkClip": "Walk",
            "idleClip": "Idle",
            "tris": tri_count,
            "lod1Tris": lod1_tris,
            "bones": len(arm_ob.data.bones),
            "sizeKB": fsize_kb,
            "lod1SizeKB": lod1_kb,
            "clothUVRect": [0.50, 0.00, 1.00, 0.50],
        }

    with open(os.path.join(EXPORT_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    print("ALL_5_SONG_HUMANS_V3_OK")
