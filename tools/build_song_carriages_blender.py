import bpy, bmesh, os, sys, json, math
import numpy as np
from mathutils import Vector, Matrix

# ============================================================================
# Northern Song Dynasty 6-Style Sculpted Carriage Factory (Blender 5.2)
# ----------------------------------------------------------------------------
# Converts all 6 user-sculpted high-res Song carriages into game-ready WebGPU
# assets (~8.5k tris each, 1024x1024 baked WebP BaseColor/Normal/ORM PBR,
# axle-aligned to exact Three.js +Z forward (Blender -Y), grounded wheels at
# Z=0.0, Horse.glb shaft-clearance guaranteed, Q1 selective canopy/curtain
# tinting, and exact wheel axle parameters exported to manifest.json for
# native TSL GPU wheel rolling!):
#   1. carriage-wood-cabin       <- c0a87cd1 (木构卷棚木格窗厢车)
#   2. carriage-noble-pavilion   <- c1b1e6d4 (青漆鎏金锦盖敞轩车 - 含玩家可驾驶座驾!)
#   3. carriage-lacquer-noble    <- df865b4f (黑漆鎏金紫帷油壁车)
#   4. carriage-vermilion-canopy <- 2b078e77 (朱漆攒尖亭顶敞车)
#   5. carriage-freight-cart     <- 6fe00763 (双轮木栏商运大车)
#   6. carriage-folk-covered     <- c6f9a770 (市井简朴卷棚双轮车)
# ============================================================================

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
EXPORT_DIR = os.path.join(REPO_ROOT, 'public', 'assets', 'carriages')
REVIEW_DIR = r"C:\Users\dingb\.gemini\antigravity\brain\d8558ef4-054d-4dfc-a365-5468956ef96d\scratch\carriages6_review"
TEX_TMP = os.path.join(REVIEW_DIR, "tex_tmp")
os.makedirs(EXPORT_DIR, exist_ok=True)
os.makedirs(REVIEW_DIR, exist_ok=True)
os.makedirs(TEX_TMP, exist_ok=True)

ATLAS_SIZE = 1024

CARRIAGES = [
    {
        "id": "carriage-wood-cabin",
        "name": "SM_SongCarriage_WoodCabin",
        "label": "北宋木构卷棚厢车",
        "src": r"d:\Downloads\c0a87cd14b844ad725ad7c164f8712d4.glb",
        "target_len": 3.95,
        "target_tris": 8600,
        "tint_rule": "roof_curtain",
        "wood_rough": 0.72,
        "has_gold": False,
        "role": "merchant",
    },
    {
        "id": "carriage-noble-pavilion",
        "name": "SM_SongCarriage_NoblePavilion",
        "label": "北宋青漆鎏金锦盖敞轩车",
        "src": r"d:\Downloads\c1b1e6d4d504a46d0ac774a02c604c5c.glb",
        "target_len": 3.95,
        "target_tris": 9200,
        "tint_rule": "gold_canopy",
        "wood_rough": 0.56,
        "has_gold": True,
        "role": "noble",
    },
    {
        "id": "carriage-lacquer-noble",
        "name": "SM_SongCarriage_LacquerNoble",
        "label": "北宋黑漆鎏金紫帷油壁车",
        "src": r"d:\Downloads\df865b4f904c4228eaca56672b9a702c.glb",
        "target_len": 4.00,
        "target_tris": 9200,
        "tint_rule": "purple_curtain",
        "wood_rough": 0.44,
        "has_gold": True,
        "role": "noble",
    },
    {
        "id": "carriage-vermilion-canopy",
        "name": "SM_SongCarriage_VermilionCanopy",
        "label": "北宋朱漆攒尖亭顶敞车",
        "src": r"d:\Downloads\2b078e77f6acc3f328c79a2bd22cda29.glb",
        "target_len": 3.85,
        "target_tris": 8800,
        "tint_rule": "vermilion_body",
        "wood_rough": 0.54,
        "has_gold": False,
        "role": "official",
    },
    {
        "id": "carriage-freight-cart",
        "name": "SM_SongCarriage_FreightCart",
        "label": "北宋双轮木栏商运大车",
        "src": r"d:\Downloads\6fe0076350e9957f3592a518b2cef8e7.glb",
        "target_len": 3.90,
        "target_tris": 8200,
        "tint_rule": "none",
        "wood_rough": 0.80,
        "has_gold": False,
        "role": "freight",
    },
    {
        "id": "carriage-folk-covered",
        "name": "SM_SongCarriage_FolkCovered",
        "label": "北宋市井简朴卷棚双轮车",
        "src": r"d:\Downloads\c6f9a7702619614e2d1f1c06db46c04f.glb",
        "target_len": 3.85,
        "target_tris": 8400,
        "tint_rule": "roof_curtain",
        "wood_rough": 0.76,
        "has_gold": False,
        "role": "folk",
    },
]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def two_cluster_wheel_centers(pts_xy):
    """Deterministic 2-means clustering on bottom wheel contact points to find exact L/R wheel hubs!"""
    # Initialize with farthest pair of points along principal axis
    mean = pts_xy.mean(axis=0)
    centered = pts_xy - mean
    cov = np.cov(centered.T)
    eigvals, eigvecs = np.linalg.eigh(cov)
    p_axis = eigvecs[:, np.argmax(eigvals)]
    proj = centered @ p_axis
    c0 = pts_xy[np.argmin(proj)].copy()
    c1 = pts_xy[np.argmax(proj)].copy()
    for _ in range(12):
        d0 = np.sum((pts_xy - c0) ** 2, axis=1)
        d1 = np.sum((pts_xy - c1) ** 2, axis=1)
        m0 = d0 <= d1
        if m0.any():
            c0 = pts_xy[m0].mean(axis=0)
        if (~m0).any():
            c1 = pts_xy[~m0].mean(axis=0)
    return c0, c1


def import_and_align_hp(cfg):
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

    # 1) Find exact axle vector from bottom 4% wheel contact patches -> align axle strictly to X-axis!
    minz = float(coords[:, 2].min())
    maxz = float(coords[:, 2].max())
    raw_h = max(0.1, maxz - minz)
    bot_pts = coords[coords[:, 2] < minz + raw_h * 0.045, :2]
    c0, c1 = two_cluster_wheel_centers(bot_pts)
    axle_vec = c1 - c0
    axle_ang = math.atan2(float(axle_vec[1]), float(axle_vec[0]))
    # Rotate by -axle_ang around Z so axle aligns strictly with X-axis!
    ca, sa = math.cos(-axle_ang), math.sin(-axle_ang)
    rx = coords[:, 0] * ca - coords[:, 1] * sa
    ry = coords[:, 0] * sa + coords[:, 1] * ca
    coords[:, 0] = rx
    coords[:, 1] = ry

    # 2) Detect which end (-Y vs +Y) has the low front shafts (lower maxZ at extreme 18%) -> face -Y (Three.js +Z)!
    ymin, ymax = float(coords[:, 1].min()), float(coords[:, 1].max())
    yspan = max(0.1, ymax - ymin)
    z_neg = float(coords[coords[:, 1] < ymin + 0.18 * yspan, 2].max())
    z_pos = float(coords[coords[:, 1] > ymax - 0.18 * yspan, 2].max())
    if z_pos < z_neg:
        # Shafts were at +Y: flip 180 deg so shafts point strictly along -Y!
        coords[:, 0] = -coords[:, 0]
        coords[:, 1] = -coords[:, 1]

    # 3) Normalize real-world Song scale & hitch alignment to Horse.glb (Horse centered at Three.js z=+1.78m = Blender y=-1.78m!)
    ymin, ymax = float(coords[:, 1].min()), float(coords[:, 1].max())
    raw_len = max(0.1, ymax - ymin)
    sc = cfg["target_len"] / raw_len
    minz = float(coords[:, 2].min())

    # Center X symmetrically on wheel contacts!
    bot2 = coords[coords[:, 2] < minz + raw_h * 0.045]
    cx = 0.5 * (float(bot2[:, 0].min()) + float(bot2[:, 0].max()))
    coords[:, 0] = (coords[:, 0] - cx) * sc
    coords[:, 1] = coords[:, 1] * sc
    coords[:, 2] = (coords[:, 2] - minz) * sc

    # Place front shaft tips cleanly at Blender Y = -2.35m (Three.js z = +2.35m) so the Horse at z=+1.78m sits squarely between shafts!
    y_shift = -2.35 - float(coords[:, 1].min())
    coords[:, 1] += y_shift

    # Measure wheel axle center & wheel radius in normalized metric coordinates!
    wbot = coords[coords[:, 2] < 0.06]
    axle_y_bl = float(np.median(wbot[:, 1]))
    wheel_half_track = 0.5 * (float(wbot[:, 0].max()) - float(wbot[:, 0].min()))
    # Wheel outer X region (wheels sit outside cabin sides around |x| >= wheel_half_track - 0.14)
    w_outer = coords[(np.abs(coords[:, 0]) > wheel_half_track - 0.10) & (np.abs(coords[:, 1] - axle_y_bl) < 0.85)]
    # Wheel diameter = vertical extent of wheel rim (filter out eaves overhanging above z > 1.45)
    w_rim = w_outer[w_outer[:, 2] < 1.42]
    wheel_r = 0.5 * float(w_rim[:, 2].max()) if len(w_rim) > 50 else 0.58
    wheel_r = max(0.46, min(0.70, wheel_r))
    # Exact wheel inner X boundary (just inside wheel rim, outside cabin wall!)
    cabin_pts = coords[(coords[:, 2] > wheel_r * 1.45) & (coords[:, 2] < wheel_r * 2.2) & (np.abs(coords[:, 1] - axle_y_bl) < 0.70)]
    cabin_hx = float(np.percentile(np.abs(cabin_pts[:, 0]), 94)) if len(cabin_pts) > 50 else (wheel_half_track - 0.18)
    wheel_min_x = max(cabin_hx + 0.015, wheel_half_track - 0.14)

    # Ensure Horse.glb shaft inner clearance >= 0.70m (|x| >= 0.35m) along front shafts (y < axle_y_bl - 0.90) so horse flanks NEVER clip!
    shaft_mask = (coords[:, 1] < axle_y_bl - 0.95) & (coords[:, 2] < 1.25)
    if shaft_mask.any():
        sh_x = np.abs(coords[shaft_mask, 0])
        # Ignore thin central crossbar connecting the two shafts at very front!
        side_bars = sh_x > 0.16
        if side_bars.any():
            inner_sh = float(np.percentile(sh_x[side_bars], 10))
            if inner_sh < 0.35:
                spread = 0.36 - inner_sh
                t_sh = np.clip((axle_y_bl - 0.85 - coords[:, 1]) / 0.55, 0.0, 1.0)
                m_move = (coords[:, 1] < axle_y_bl - 0.85) & (coords[:, 2] < 1.25) & (np.abs(coords[:, 0]) > 0.16)
                coords[m_move, 0] += np.sign(coords[m_move, 0]) * spread * t_sh[m_move]
                print(f"  [{cfg['id']}] Widened shafts by +{spread*2:.3f}m for clean Horse.glb flank clearance!")

    me.vertices.foreach_set("co", coords.ravel())
    me.update()

    # Extract 1024x1024 baseColor copy for semantic Q1 canopy/curtain classification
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

    meta = {
        "length": float(coords[:, 1].max() - coords[:, 1].min()),
        "width": float(coords[:, 0].max() - coords[:, 0].min()),
        "height": float(coords[:, 2].max()),
        "axleY_bl": float(axle_y_bl),
        # In Three.js glTF Y-up: x_3js = x_bl, y_3js = z_bl, z_3js = -y_bl!
        "wheelCenterY": round(float(wheel_r), 4),
        "wheelCenterZ": round(float(-axle_y_bl), 4),
        "wheelRadius": round(float(wheel_r), 4),
        "wheelMinX": round(float(wheel_min_x), 4),
        "shaftFrontZ": round(float(-coords[:, 1].min()), 4),
        "horseOffsetZ": round(float(min(1.92, max(1.58, -coords[:, 1].min() - 0.50))), 4),
    }
    print(f"[{cfg['id']}] Aligned! dims=({meta['width']:.2f}W x {meta['length']:.2f}L x {meta['height']:.2f}H) | wheel=(y={meta['wheelCenterY']:.2f}, z={meta['wheelCenterZ']:.2f}, R={meta['wheelRadius']:.2f}, minX={meta['wheelMinX']:.2f}) | horseZ={meta['horseOffsetZ']:.2f}")
    return obj, meta, albedo_1024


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


def build_clean_lowpoly(hp_obj, meta, cfg):
    lp = hp_obj.copy()
    lp.data = hp_obj.data.copy()
    lp.name = cfg["name"]
    lp.data.name = cfg["name"] + "_Mesh"
    bpy.context.scene.collection.objects.link(lp)

    bpy.context.view_layer.objects.active = lp
    bpy.ops.object.select_all(action='DESELECT')
    lp.select_set(True)

    wm = lp.modifiers.new("WeldSeams", 'WELD')
    wm.merge_threshold = 0.0005
    bpy.ops.object.modifier_apply(modifier=wm.name)

    dec1 = lp.modifiers.new("PreDec", 'DECIMATE')
    dec1.ratio = 0.04
    bpy.ops.object.modifier_apply(modifier=dec1.name)

    # Preserve crisp wheel spokes slightly more than flat cabin panels!
    vg = lp.vertex_groups.new(name="WheelKeep")
    wmin_x = meta["wheelMinX"] - 0.06
    for v in lp.data.vertices:
        if abs(v.co.x) > wmin_x and v.co.z < meta["wheelRadius"] * 2.15:
            vg.add([v.index], 0.45, 'REPLACE')
        else:
            vg.add([v.index], 1.0, 'REPLACE')

    cur_tris = sum(len(p.vertices) - 2 for p in lp.data.polygons)
    if cur_tris > cfg["target_tris"]:
        dec2 = lp.modifiers.new("GameDec", 'DECIMATE')
        dec2.ratio = max(0.10, cfg["target_tris"] / float(cur_tris))
        dec2.vertex_group = "WheelKeep"
        dec2.vertex_group_factor = 1.0
        bpy.ops.object.modifier_apply(modifier=dec2.name)
    lp.vertex_groups.clear()

    # Remove any knee-height front crossbar faces bridging across the horse shaft slot (y < -1.75, |x| spanning 0)
    me_lp = lp.data
    cross_idx = [
        poly.index for poly in me_lp.polygons
        if min(me_lp.vertices[vi].co.x for vi in poly.vertices) < -0.15
        and max(me_lp.vertices[vi].co.x for vi in poly.vertices) > 0.15
        and max(me_lp.vertices[vi].co.y for vi in poly.vertices) < -1.75
        and max(me_lp.vertices[vi].co.z for vi in poly.vertices) < 1.15
    ]
    if cross_idx:
        bm_c = bmesh.new()
        bm_c.from_mesh(me_lp)
        bm_c.faces.ensure_lookup_table()
        bmesh.ops.delete(bm_c, geom=[bm_c.faces[i] for i in cross_idx], context='FACES')
        bm_c.to_mesh(me_lp)
        bm_c.free()
        me_lp.update()

    # Keep main connected component (drop tiny stray floating dust < 120 verts)
    bm = bmesh.new()
    bm.from_mesh(lp.data)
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
        drop_v = [v for c in comps[1:] if len(c) < 120 for v in c]
        if drop_v:
            bmesh.ops.delete(bm, geom=drop_v, context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(lp.data)
    bm.free()

    lp.data.polygons.foreach_set("use_smooth", [True] * len(lp.data.polygons))
    lp.data.validate(verbose=False)
    lp.data.update()
    print(f"[{cfg['id']}] Clean LP: verts={len(lp.data.vertices)}, tris={sum(len(p.vertices)-2 for p in lp.data.polygons)}")
    return lp


def classify_and_build_uvs(lp_obj, meta, albedo_1024, cfg):
    """2-Zone Semantic UV Packing for WebGPU Selective Canopy/Curtain Tinting:
      - Q1 [0.515..0.985, 0.015..0.485] (Three.js u>=0.5, v>=0.5): Tintable silk canopy/curtains/lacquer accent!
      - Rest [0.015..0.985, 0.515..0.985] (Three.js v<0.5): Untinted carved wood, wheels, hubs, bronze finials, shafts!
    """
    me = lp_obj.data
    v_rgb = sample_albedo_verts(lp_obj, albedo_1024)
    rule = cfg["tint_rule"]
    H = meta["height"]
    wmin_x = meta["wheelMinX"] - 0.04

    poly_zone = np.full(len(me.polygons), 2, dtype=np.int32)
    for pi, poly in enumerate(me.polygons):
        c = poly.center
        # NEVER tint wheels or front shafts!
        if abs(c.x) > wmin_x and c.z < meta["wheelRadius"] * 2.10:
            continue
        if c.y < meta["axleY_bl"] - 1.10 and c.z < 1.15:
            continue

        vs = [me.vertices[vi].index for vi in poly.vertices]
        rgb = v_rgb[vs].mean(axis=0)
        r, g, b = float(rgb[0]), float(rgb[1]), float(rgb[2])
        lum = 0.299 * r + 0.587 * g + 0.114 * b

        if rule == "purple_curtain":
            # Black lacquer carriage: purple silk curtains & side window silk screens!
            if (b > g + 0.025) and (lum > 0.22):
                poly_zone[pi] = 1
        elif rule == "gold_canopy":
            # Celadon pavilion: top scalloped brocade canopy fabric (z > 0.72H, warm bright fabric!)
            if (c.z > H * 0.73) and (r > b + 0.08) and (lum > 0.35):
                poly_zone[pi] = 1
        elif rule == "vermilion_body":
            # Vermilion pavilion: red lacquered carriage body rails & posts (r > g + 0.08, excluding pale roof!)
            if (c.z > 0.72) and (c.z < H * 0.76) and (r > g + 0.06) and (r > b + 0.08):
                poly_zone[pi] = 1
        elif rule == "roof_curtain":
            # Covered wood cabin: top arched canvas/cloth roof cover (z > 0.78H, brighter than dark wood)
            if (c.z > H * 0.78) and (lum > 0.26):
                poly_zone[pi] = 1

    print(f"[{cfg['id']}] UV zones: Q1_tint={(poly_zone==1).sum()}, Q23_wood_wheels={(poly_zone==2).sum()}")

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
        bpy.ops.uv.smart_project(angle_limit=math.radians(66.0), island_margin=0.015, area_weight=0.0, correct_aspect=True, scale_to_bounds=True)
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

    if "Col" not in me.color_attributes:
        me.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
    col_attr = me.color_attributes["Col"].data
    for poly in me.polygons:
        for li in poly.loop_indices:
            col_attr[li].color = (1.0, 1.0, 1.0, 1.0)
    me.update()


def cycles_bake_and_pack(hp_obj, lp_obj, cfg):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 10
    scene.cycles.use_denoising = False
    scene.render.bake.use_selected_to_active = True
    scene.render.bake.cage_extrusion = 0.040
    scene.render.bake.max_ray_distance = 0.095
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

    S = ATLAS_SIZE
    H = S // 2
    out = np.array(im_diff.pixels[:], dtype=np.float32).reshape((S, S, 4))[:, :, :3].copy()
    nrm = np.array(im_nrm.pixels[:], dtype=np.float32).reshape((S, S, 4))[:, :, :3].copy()
    rough = np.full((S, S), cfg["wood_rough"], dtype=np.float32)
    metal = np.zeros((S, S), dtype=np.float32)

    # Fill empty UV background pixels cleanly & detect metallic gilded bronze fittings!
    q1 = out[0:H, H:S].copy()
    v1 = (q1.max(axis=2) > 0.03)
    if v1.any():
        q1[~v1] = q1[v1].mean(axis=0)
    out[0:H, H:S] = np.clip(q1, 0, 1)
    rough[0:H, H:S] = 0.64

    q23 = out[H:S, 0:S].copy()
    v23 = (q23.max(axis=2) > 0.03)
    if v23.any():
        q23[~v23] = q23[v23].mean(axis=0)
    out[H:S, 0:S] = np.clip(q23, 0, 1)

    if cfg.get("has_gold"):
        # Give gilded bronze wheel hubs, corner brackets & finials true PBR metallic luster!
        is_gold = (q23[:, :, 0] > 0.44) & (q23[:, :, 1] > 0.34) & (q23[:, :, 0] > q23[:, :, 2] + 0.14)
        metal[H:S, 0:S] = np.where(is_gold, 0.78, 0.04).astype(np.float32)
        rough[H:S, 0:S] = np.where(is_gold, 0.28, cfg["wood_rough"]).astype(np.float32)

    diff_rgba = np.ones((S, S, 4), dtype=np.float32); diff_rgba[:, :, :3] = out
    nrm_rgba = np.ones((S, S, 4), dtype=np.float32);  nrm_rgba[:, :, :3] = nrm
    orm_rgba = np.ones((S, S, 4), dtype=np.float32)
    orm_rgba[:, :, 0] = 1.0
    orm_rgba[:, :, 1] = np.clip(rough, 0.18, 0.92)
    orm_rgba[:, :, 2] = np.clip(metal, 0.0, 0.90)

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
    im_col = save_and_pack(f"T_{tag}_BaseColor", diff_rgba, False)
    im_nm  = save_and_pack(f"T_{tag}_Normal", nrm_rgba, True)
    im_orm = save_and_pack(f"T_{tag}_ORM", orm_rgba, True)

    mat = bpy.data.materials.new(f"M_{tag}")
    nt2 = mat.node_tree
    bsdf = next(n for n in nt2.nodes if n.type == "BSDF_PRINCIPLED")
    tc = nt2.nodes.new("ShaderNodeTexImage"); tc.image = im_col
    nt2.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
    to = nt2.nodes.new("ShaderNodeTexImage"); to.image = im_orm
    sep = nt2.nodes.new("ShaderNodeSeparateColor")
    nt2.links.new(to.outputs["Color"], sep.inputs["Color"])
    nt2.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt2.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    tn = nt2.nodes.new("ShaderNodeTexImage"); tn.image = im_nm
    nm_n = nt2.nodes.new("ShaderNodeNormalMap"); nm_n.inputs["Strength"].default_value = 0.60
    nt2.links.new(tn.outputs["Color"], nm_n.inputs["Color"])
    nt2.links.new(nm_n.outputs["Normal"], bsdf.inputs["Normal"])

    lp_obj.data.materials.clear()
    lp_obj.data.materials.append(mat)


def render_review(lp_obj, meta, cfg):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 12
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.05
    world = bpy.data.worlds.new("W")
    scene.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.16, 0.18, 0.21, 1.0)
    bg.inputs["Strength"].default_value = 0.90

    lights = []
    for lname, loc, energy in [("Key", (3.2, -4.5, 5.2), 360), ("Fill", (-3.5, -2.5, 3.0), 170), ("Rim", (0.5, 4.0, 4.2), 230)]:
        ld = bpy.data.lights.new(lname, type='AREA'); ld.energy = energy; ld.size = 2.4
        lo = bpy.data.objects.new(lname, ld); scene.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector((0, -0.3, meta["height"] * 0.45)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        lights.append(lo)

    cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd); scene.collection.objects.link(cam); scene.camera = cam
    cd.lens = 42
    cam.location = Vector((3.4, -4.4, meta["height"] * 0.52 + 0.7))
    cam.rotation_euler = (Vector((0, -0.3, meta["height"] * 0.45)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.resolution_x = 420; scene.render.resolution_y = 300
    p = os.path.join(REVIEW_DIR, f"{cfg['id']}_34.png")
    scene.render.filepath = p
    bpy.ops.render.render(write_still=True)

    bpy.data.objects.remove(cam, do_unlink=True)
    for lo in lights:
        bpy.data.objects.remove(lo, do_unlink=True)
    return p


def export_carriage_glb(lp_obj, meta, cfg):
    out_glb = os.path.join(EXPORT_DIR, f"{cfg['id']}.glb")
    bpy.ops.object.select_all(action='DESELECT')
    lp_obj.select_set(True)
    bpy.context.view_layer.objects.active = lp_obj
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_attributes=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=84,
    )
    tris = sum(len(p.vertices) - 2 for p in lp_obj.data.polygons)
    kb = round(os.path.getsize(out_glb) / 1024.0, 1)
    print(f"EXPORTED {cfg['id']}.glb | tris={tris} ({kb}KB)")
    return {
        "url": f"./assets/carriages/{cfg['id']}.glb",
        "label": cfg["label"],
        "role": cfg["role"],
        "tris": tris,
        "sizeKB": kb,
        "hasTintZone": cfg["tint_rule"] != "none",
        "wheelCenterY": meta["wheelCenterY"],
        "wheelCenterZ": meta["wheelCenterZ"],
        "wheelRadius": meta["wheelRadius"],
        "wheelMinX": meta["wheelMinX"],
        "horseOffsetZ": meta["horseOffsetZ"],
        "shaftFrontZ": meta["shaftFrontZ"],
    }


def make_grid(paths, out_p, cols, rows, tw, th):
    pad = 8
    W = cols * tw + (cols + 1) * pad
    H = rows * th + (rows + 1) * pad
    canvas = np.full((H, W, 4), [0.10, 0.11, 0.13, 1.0], dtype=np.float32)
    for idx, p in enumerate(paths):
        r, c = idx // cols, idx % cols
        yr = rows - 1 - r
        im = bpy.data.images.load(p, check_existing=False)
        arr = np.empty(tw * th * 4, dtype=np.float32)
        im.pixels.foreach_get(arr)
        bpy.data.images.remove(im)
        x0 = pad + c * (tw + pad); y0 = pad + yr * (th + pad)
        canvas[y0:y0+th, x0:x0+tw] = arr.reshape((th, tw, 4))
    im_o = bpy.data.images.new(os.path.basename(out_p), width=W, height=H, alpha=True)
    im_o.colorspace_settings.name = 'sRGB'
    im_o.pixels.foreach_set(np.clip(canvas, 0, 1).ravel())
    im_o.filepath_raw = out_p
    im_o.file_format = 'PNG'
    im_o.save()
    bpy.data.images.remove(im_o)
    print("SAVED GRID:", out_p)


def main():
    manifest = {"version": 1, "description": "Blender 5.2 6-Style Sculpted Northern Song Dynasty Carriages (Axle-Aligned +Z Forward, PBR WebP Atlas, Q1 Selective Canopy Tinting, TSL GPU Wheel-Roll Metadata)", "carriages": {}}
    shots = []
    for cfg in CARRIAGES:
        reset_scene()
        hp_obj, meta, albedo_1024 = import_and_align_hp(cfg)
        lp_obj = build_clean_lowpoly(hp_obj, meta, cfg)
        classify_and_build_uvs(lp_obj, meta, albedo_1024, cfg)
        cycles_bake_and_pack(hp_obj, lp_obj, cfg)
        bpy.data.objects.remove(hp_obj, do_unlink=True)
        shots.append(render_review(lp_obj, meta, cfg))
        manifest["carriages"][cfg["id"]] = export_carriage_glb(lp_obj, meta, cfg)

    mpath = os.path.join(EXPORT_DIR, "manifest.json")
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)

    reset_scene()
    make_grid(shots, os.path.join(REVIEW_DIR, "carriages6_baked.png"), 3, 2, 420, 300)
    print("BUILD_CARRIAGES_6_ALL_DONE")


main()
