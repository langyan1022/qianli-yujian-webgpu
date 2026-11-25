import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSongArchKitMaterials, getSongArchTextures } from './song-architecture-kit.js';
import { buildParametricSongFigure } from './song-human-parametric.js';
import { registerSkinnedShowcaseActor } from './instanced-morph-pipeline.js';

// ============================================================================
// 北宋代表性可步入建筑「博物馆级室内精装修套件」 (src/song-interiors.js)
// ----------------------------------------------------------------------------
// 零 Draw Call 膨胀设计：每座大殿室内百余件精雕陈设自动预合批为 1 个顶点着色共享 PBR 网格，
// 其余梁柱/鎏金/宫灯 100% 复用建筑库材质，严守汴梁合批预算 mergedMeshes <= 280 且 WebGPU 满帧！
//   1. furnishYamenCourtroom  : 汴梁 · 开封府署「明镜高悬」包公正堂
//   2. furnishFanlouWineHall  : 汴梁 · 樊楼正殿大堂（北宋第一茶酒雅楼）
//   3. furnishTempleBuddhaHall: 主世界 · 灵岩古刹「大雄宝殿」（精雕鎏金释迦牟尼坐佛）
// ============================================================================

let sharedInteriorMats = null;

function mountInteriorFigure(parent, pos, rotY, parametricOpts, skinnedOpts) {
  if (typeof window !== 'undefined') {
    const host = new THREE.Group();
    host.position.set(pos[0], pos[1], pos[2]);
    if (rotY) host.rotation.y = rotY;
    parent.add(host);
    registerSkinnedShowcaseActor(host, skinnedOpts);
    return host;
  }
  const fig = buildParametricSongFigure(parametricOpts);
  fig.position.set(pos[0], pos[1], pos[2]);
  if (rotY) fig.rotation.y = rotY;
  parent.add(fig);
  return fig;
}

export function getSongInteriorMaterials() {
  if (sharedInteriorMats) return sharedInteriorMats;
  const km = getSongArchKitMaterials();
  const tex = getSongArchTextures();
  sharedInteriorMats = {
    wood: km.cypressDark,
    cedar: km.cedarWarm,
    vermilion: km.vermilion,
    gold: km.goldTrim,
    marble: km.marbleLight,
    bluestone: km.bluestone,
    plaster: km.whitePlaster,
    // 唯一共享顶点着色精装陈设材质（每室预合批为 1 个网格，汴梁仅新增 1 个合批桶，稳守 <= 280！）
    craft: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.10,
      map: tex.woodGrainMap,
      bumpMap: tex.woodGrainBump,
      bumpScale: 0.012,
      side: THREE.DoubleSide,
    }),
    // 直接复用建筑库已有暖光红纱宫灯与雕花宣纸格扇材质（0 新增合批桶！）
    warmGlow: km.lanternSilkRed,
    doorPaper: km.xuanPaperGlow,
  };
  return sharedInteriorMats;
}

const _tmpMat4 = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpEuler = new THREE.Euler();
const _tmpPos = new THREE.Vector3();
const _tmpScale = new THREE.Vector3(1, 1, 1);

function prepareColoredGeo(rawGeo, hex, pos = null, rot = null, shadeFn = null) {
  const g = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
  if (pos || rot) {
    _tmpPos.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : 0);
    if (rot) {
      _tmpEuler.set(rot[0], rot[1], rot[2], 'XYZ');
      _tmpQuat.setFromEuler(_tmpEuler);
    } else {
      _tmpQuat.identity();
    }
    _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
    g.applyMatrix4(_tmpMat4);
  }
  const posAttr = g.attributes.position;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvs[i * 2] = (posAttr.getX(i) + posAttr.getZ(i)) * 0.6;
      uvs[i * 2 + 1] = posAttr.getY(i) * 0.6;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  // 剔除多余属性（如 morph/tangent）以确保 mergeGeometries 100% 兼容
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
    }
  }
  const c = new THREE.Color(hex);
  const cols = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i++) {
    const s = shadeFn ? shadeFn(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)) : 1.0;
    cols[i * 3] = Math.min(1, c.r * s);
    cols[i * 3 + 1] = Math.min(1, c.g * s);
    cols[i * 3 + 2] = Math.min(1, c.b * s);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

function createCraftCollector(parent, name = 'interior-craft-batch') {
  const geos = [];
  return {
    box(size, pos, hex, rot = null, shadeFn = null) {
      geos.push(prepareColoredGeo(new THREE.BoxGeometry(size[0], size[1], size[2]), hex, pos, rot, shadeFn));
    },
    cyl(rTop, rBot, h, pos, hex, segs = 10, rot = null, shadeFn = null) {
      geos.push(prepareColoredGeo(new THREE.CylinderGeometry(rTop, rBot, h, segs), hex, pos, rot, shadeFn));
    },
    sphere(radii, pos, hex, segs = 10, rot = null, shadeFn = null) {
      const g = new THREE.SphereGeometry(1, segs, Math.max(7, Math.round(segs * 0.8)));
      g.scale(radii[0], radii[1], radii[2]);
      geos.push(prepareColoredGeo(g, hex, pos, rot, shadeFn));
    },
    custom(rawGeo, pos, hex, rot = null, shadeFn = null) {
      geos.push(prepareColoredGeo(rawGeo, hex, pos, rot, shadeFn));
    },
    flush() {
      if (geos.length === 0) return null;
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (geos.length > 1) {
        for (let i = 0; i < geos.length; i++) geos[i].dispose();
      }
      if (!merged) return null;
      const im = getSongInteriorMaterials();
      const m = new THREE.Mesh(merged, im.craft);
      m.name = name;
      m.castShadow = false;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    },
  };
}

function addPart(parent, geo, mat, pos, rot = null, castShadow = false) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos[0], pos[1], pos[2]);
  if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = castShadow;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** 宋式室内雕花暖光宫灯（含吊链、六角木框、暖光灯芯与流苏坠） */
function addInteriorPalaceLantern(parent, craft, x, ceilY, z, scale = 1.0) {
  const im = getSongInteriorMaterials();
  const drop = 0.56 * scale;
  addPart(parent, new THREE.CylinderGeometry(0.018 * scale, 0.018 * scale, drop, 6), im.gold, [x, ceilY - drop * 0.5, z]);
  const ly = ceilY - drop - 0.30 * scale;
  addPart(parent, new THREE.CylinderGeometry(0.28 * scale, 0.24 * scale, 0.09 * scale, 6), im.vermilion, [x, ly + 0.28 * scale, z]);
  addPart(parent, new THREE.CylinderGeometry(0.22 * scale, 0.22 * scale, 0.46 * scale, 6), im.warmGlow, [x, ly, z]);
  addPart(parent, new THREE.CylinderGeometry(0.24 * scale, 0.28 * scale, 0.09 * scale, 6), im.vermilion, [x, ly - 0.28 * scale, z]);
  craft.cyl(0.025 * scale, 0.055 * scale, 0.28 * scale, [x, ly - 0.46 * scale, z], 0xb82820, 6);
}

/** 宋式室内井口彩画藻井天花与朱漆梁枋 */
function addCofferedCeiling(parent, cx, ceilY, cz, w, d, goldTrim = true) {
  const im = getSongInteriorMaterials();
  // 深木井口天花顶板
  addPart(parent, new THREE.BoxGeometry(w - 0.4, 0.14, d - 0.4), im.wood, [cx, ceilY + 0.08, cz]);
  // 纵横朱漆雕花大梁
  const nx = Math.max(2, Math.round(w / 3.8));
  for (let i = 0; i <= nx; i++) {
    const bx = cx - (w * 0.46) + (i / nx) * (w * 0.92);
    addPart(parent, new THREE.BoxGeometry(0.22, 0.26, d - 0.5), im.vermilion, [bx, ceilY - 0.08, cz]);
  }
  const nz = Math.max(2, Math.round(d / 3.6));
  for (let j = 0; j <= nz; j++) {
    const bz = cz - (d * 0.46) + (j / nz) * (d * 0.92);
    addPart(parent, new THREE.BoxGeometry(w - 0.5, 0.22, 0.20), im.vermilion, [cx, ceilY - 0.06, bz]);
  }
  // 中央八角叠涩鎏金藻井
  if (goldTrim) {
    addPart(parent, new THREE.CylinderGeometry(1.55, 1.78, 0.18, 8), im.gold, [cx, ceilY - 0.05, cz]);
    addPart(parent, new THREE.CylinderGeometry(0.98, 1.18, 0.16, 8), im.vermilion, [cx, ceilY - 0.13, cz]);
    addPart(parent, new THREE.SphereGeometry(0.24, 12, 10), im.gold, [cx, ceilY - 0.18, cz]);
  }
}

/** 宋式雕花隔扇门（向内大敞 ±115° 迎客入内！） */
export function addOpenCarvedDoors(parent, {
  cx = 0,
  floorY = 0,
  doorZ = 0,
  openWidth = 3.6,
  doorHeight = 2.95,
  inwardSign = -1,
} = {}) {
  const im = getSongInteriorMaterials();
  const leafW = openWidth * 0.48;
  for (const side of [-1, 1]) {
    const hingeX = cx + side * (openWidth * 0.5);
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, floorY, doorZ);
    pivot.rotation.y = side * inwardSign * 1.98; // ~113° 敞开迎客！
    const offX = -side * (leafW * 0.5);
    addPart(pivot, new THREE.BoxGeometry(leafW, doorHeight * 0.36, 0.10), im.vermilion, [offX, doorHeight * 0.18, 0]);
    addPart(pivot, new THREE.BoxGeometry(leafW, 0.10, 0.12), im.wood, [offX, doorHeight * 0.38, 0]);
    addPart(pivot, new THREE.BoxGeometry(leafW, 0.10, 0.12), im.wood, [offX, doorHeight - 0.05, 0]);
    for (const mx of [-0.46, -0.15, 0.15, 0.46]) {
      addPart(pivot, new THREE.BoxGeometry(0.06, doorHeight * 0.62, 0.09), im.vermilion, [offX + mx * leafW, doorHeight * 0.69, 0]);
    }
    for (const my of [0.54, 0.70, 0.86]) {
      addPart(pivot, new THREE.BoxGeometry(leafW - 0.08, 0.05, 0.08), im.vermilion, [offX, doorHeight * my, 0]);
    }
    addPart(pivot, new THREE.BoxGeometry(leafW - 0.12, doorHeight * 0.56, 0.03), im.doorPaper, [offX, doorHeight * 0.68, 0]);
    addPart(pivot, new THREE.TorusGeometry(0.08, 0.018, 6, 12), im.gold, [offX - side * leafW * 0.30, doorHeight * 0.45, 0.07]);
    parent.add(pivot);
  }
}

// ============================================================================
// 1. 汴梁/州县 · 开封府署「明镜高悬」正堂公堂精装修
//    坐标系：以大殿中心 (cx, floorY, cz) 为原点，+Z 为南侧敞开大门方向
// ============================================================================
export function furnishYamenCourtroom(parent, {
  cx = 0,
  floorY = 0.96,
  cz = -7.6,
  width = 13.6,
  depth = 8.0,
  height = 3.85,
  plaqueMat = null,
  withPointLight = true,
} = {}) {
  const im = getSongInteriorMaterials();
  const g = new THREE.Group();
  g.name = 'yamen-courtroom-interior';
  parent.add(g);
  const craft = createCraftCollector(g, 'yamen-craft-batch');

  // 1) 室内青砖墁地 + 正中绯红官毯 + 八根朱漆金柱 + 彩绘藻井天花
  addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
  craft.box([2.8, 0.03, depth - 1.0], [cx, floorY + 0.055, cz + 0.25], 0x8e2620);
  craft.box([3.05, 0.025, depth - 0.9], [cx, floorY + 0.05, cz + 0.25], 0xc99c3c);
  for (const px of [-4.2, -1.9, 1.9, 4.2]) {
    for (const pz of [cz - 2.6, cz + 1.8]) {
      addPart(g, new THREE.CylinderGeometry(0.18, 0.20, height - 0.1, 10), im.vermilion, [cx + px, floorY + height * 0.5, pz]);
      addPart(g, new THREE.CylinderGeometry(0.28, 0.32, 0.18, 10), im.marble, [cx + px, floorY + 0.09, pz]);
    }
  }
  addCofferedCeiling(g, cx, floorY + height - 0.14, cz, width, depth, true);

  // 2) 正北「海水朝日」朱漆鎏金暖阁大屏风（z = cz - 2.75）+ 堂内高悬「明鏡高懸」大匾！
  const scrZ = cz - 2.75;
  craft.box([5.4, 0.22, 0.60], [cx, floorY + 0.11, scrZ], 0x452c1b); // 雕花底座
  craft.box([5.1, 2.72, 0.16], [cx, floorY + 1.54, scrZ], 0x7d231c); // 朱漆屏心
  addPart(g, new THREE.BoxGeometry(5.26, 0.14, 0.22), im.gold, [cx, floorY + 2.94, scrZ]); // 鎏金屏顶
  // 屏风中央彩绘「朝日东升 + 碧波海水江崖 + 祥云瑞雾」浮雕图案
  craft.sphere([0.46, 0.46, 0.06], [cx, floorY + 2.15, scrZ + 0.09], 0xe64a2e, 14); // 朝日红轮
  craft.box([4.6, 0.52, 0.05], [cx, floorY + 0.56, scrZ + 0.09], 0x265b6c); // 苍碧海水江崖
  craft.box([4.6, 0.22, 0.06], [cx, floorY + 0.88, scrZ + 0.09], 0xc9d8d2); // 浪花云头
  for (const sx of [-2.55, 2.55]) {
    craft.box([1.05, 2.45, 0.14], [cx + sx + (sx > 0 ? 0.45 : -0.45), floorY + 1.38, scrZ + 0.28], 0x6b221b, [0, sx > 0 ? -0.42 : 0.42, 0]);
  }
  if (plaqueMat) {
    addPart(g, new THREE.BoxGeometry(2.8, 0.62, 0.14), im.wood, [cx, floorY + 3.18, scrZ + 0.52], [0.16, 0, 0]);
    addPart(g, new THREE.BoxGeometry(2.58, 0.48, 0.16), plaqueMat, [cx, floorY + 3.18, scrZ + 0.54], [0.16, 0, 0]);
  }

  // 3) 公堂丹漆长案（z = cz - 0.85）+ 杏黄织金桌围 + 惊堂木/官印/签筒/毛笔/卷宗 + 虎皮太师椅！
  const deskZ = cz - 0.85;
  craft.box([3.6, 0.16, 1.35], [cx, floorY + 0.08, deskZ - 0.25], 0x523722); // 公案木踏台
  addPart(g, new THREE.BoxGeometry(3.15, 0.94, 1.02), im.vermilion, [cx, floorY + 0.63, deskZ]);
  craft.box([2.75, 0.72, 0.06], [cx, floorY + 0.58, deskZ + 0.53], 0xd49c36); // 织金桌围
  craft.box([2.25, 0.50, 0.07], [cx, floorY + 0.60, deskZ + 0.55], 0x9b2820); // 瑞兽绣心
  // 案面精致文房器物
  craft.box([0.24, 0.055, 0.10], [cx - 0.45, floorY + 1.13, deskZ + 0.18], 0x3b2216); // 紫檀惊堂木
  craft.box([0.18, 0.16, 0.18], [cx - 0.92, floorY + 1.18, deskZ + 0.04], 0xd9a83c); // 鎏金官印匣
  craft.cyl(0.085, 0.075, 0.30, [cx + 0.78, floorY + 1.25, deskZ + 0.08], 0x4b6e65, 10); // 青铜令签筒
  for (let q = -2; q <= 2; q++) {
    craft.box([0.025, 0.24, 0.015], [cx + 0.78 + q * 0.025, floorY + 1.44, deskZ + 0.08], 0xc4281e, [0, 0, q * 0.08]); // 红头火签
  }
  craft.box([0.32, 0.03, 0.22], [cx + 0.12, floorY + 1.12, deskZ + 0.08], 0xede4ce); // 案卷折子
  craft.box([0.22, 0.04, 0.14], [cx + 0.46, floorY + 1.12, deskZ - 0.10], 0x262a2c); // 端溪墨砚

  // 虎皮太师椅（位于公案之后）
  const chairZ = deskZ - 0.92;
  addPart(g, new THREE.BoxGeometry(0.92, 0.54, 0.72), im.wood, [cx, floorY + 0.42, chairZ]);
  addPart(g, new THREE.BoxGeometry(0.92, 1.38, 0.12), im.wood, [cx, floorY + 1.06, chairZ - 0.32]);
  craft.box([0.76, 0.72, 0.08], [cx, floorY + 1.02, chairZ - 0.24], 0xd28d34); // 虎皮椅披
  craft.box([0.78, 0.12, 0.62], [cx, floorY + 0.72, chairZ], 0xba7c2c); // 锦缎虎皮座垫

  // 4) 东侧「龙头/虎头/狗头」北宋开封府三口铜铡架 + 西侧「肃静/回避」仪仗兵器架！
  const zhaBaseX = cx + 4.45;
  for (let zi = 0; zi < 3; zi++) {
    const zz = cz - 1.55 + zi * 1.45;
    const headCol = zi === 0 ? 0xe5b842 : (zi === 1 ? 0x9c6b36 : 0x585d63);
    craft.box([1.28, 0.42, 0.44], [zhaBaseX, floorY + 0.21, zz], 0x4b2f1d); // 雕木铡座
    craft.box([0.18, 0.85, 0.24], [zhaBaseX - 0.44, floorY + 0.64, zz], headCol); // 龙/虎/狗兽首铡墩
    craft.box([1.18, 0.16, 0.04], [zhaBaseX + 0.08, floorY + 0.58, zz], 0xd2dce2, [0, 0, -0.22]); // 寒光铡刃
  }
  const rackX = cx - 4.55;
  craft.box([0.44, 0.18, 3.6], [rackX, floorY + 0.09, cz - 0.4], 0x452b1a);
  for (let ri = 0; ri < 4; ri++) {
    const rz = cz - 1.7 + ri * 0.92;
    craft.cyl(0.032, 0.038, 2.35, [rackX, floorY + 1.25, rz], 0x8e241d, 6);
    craft.box([0.06, 0.68, 0.42], [rackX, floorY + 2.10, rz], ri % 2 === 0 ? 0xd4a43e : 0x9e2820);
  }

  // 5) 堂内高悬 4 盏鎏金暖光宫灯 + 府尹大人与值堂衙役（全员 3A 参数化写实人物！）
  for (const lx of [-2.8, 2.8]) {
    for (const lz of [cz - 1.5, cz + 1.4]) {
      addInteriorPalaceLantern(g, craft, cx + lx, floorY + height - 0.18, lz, 0.92);
    }
  }
  craft.flush();

  mountInteriorFigure(
    g,
    [cx, floorY + 0.16, deskZ - 0.62],
    0,
    { role: 'official', height: 1.78, face: { preset: 'official_mature', beard: true }, robeColor: 0x6c242c, seed: 901 },
    { archetype: 'song-official', role: 'courtOfficial', robeColor: 0x7c202c, tintStrength: 0.90, height: 1.78, pose: 'idle', seed: 901, dnaOverrides: { beardStyle: 2, ageGray: 0.25, propType: 'tablet' } },
  );
  for (const side of [-1, 1]) {
    mountInteriorFigure(
      g,
      [cx + side * 2.55, floorY + 0.05, cz + 0.65],
      -side * 0.55,
      { role: 'bailiff', height: 1.76, face: { preset: side < 0 ? 'guard_young' : 'guard_veteran' }, seed: side < 0 ? 911 : 919 },
      { archetype: 'song-guard', role: 'imperialGuard', robeColor: 0x9c2820, tintStrength: 0.88, height: 1.80, pose: 'idle', seed: side < 0 ? 911 : 919, dnaOverrides: { propType: 'spear', beardStyle: side < 0 ? 0 : 1 } },
    );
  }

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffcb78, 18.0, 26.0, 1.4);
    pt.position.set(cx, floorY + height - 0.85, cz + 0.2);
    g.add(pt);
  }
  return g;
}

// ============================================================================
// 2. 汴梁 · 樊楼正殿大堂精装修（《东京梦华录》东京第一茶酒雅楼！）
//    坐标系：以樊楼主楼底楼中心 (0, floorY, 0) 为原点，+Z 为正南欢门大敞入口
// ============================================================================
export function furnishFanlouWineHall(parent, {
  floorY = 1.65,
  width = 22.0,
  depth = 19.0,
  height = 4.5,
  withPointLight = true,
} = {}) {
  const im = getSongInteriorMaterials();
  const g = new THREE.Group();
  g.name = 'fanlou-grand-wine-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, 'fanlou-craft-batch');

  const inW = width - 1.0;
  const inD = depth - 1.0;

  // 1) 红木拼花地板 + 绯红迎宾长毯 + 八根朱漆抱柱 + 彩绘藻井天花
  craft.box([inW, 0.08, inD], [0, floorY + 0.03, 0], 0x5d3d26);
  craft.box([3.8, 0.03, inD - 2.6], [0, floorY + 0.08, 0.6], 0x942922);
  craft.box([4.1, 0.025, inD - 2.4], [0, floorY + 0.075, 0.6], 0xd8aa46);
  for (const px of [-6.8, -2.8, 2.8, 6.8]) {
    for (const pz of [-5.2, 0.2, 5.2]) {
      addPart(g, new THREE.CylinderGeometry(0.22, 0.24, height - 0.1, 10), im.vermilion, [px, floorY + height * 0.5, pz]);
      addPart(g, new THREE.CylinderGeometry(0.32, 0.36, 0.22, 10), im.marble, [px, floorY + 0.11, pz]);
    }
  }
  addCofferedCeiling(g, 0, floorY + height - 0.14, 0, inW, inD, true);

  // 2) 北壁核心：《千里江山》青绿山水三折巨屏 + 丝竹乐台（古筝/琵琶雅奏！）
  const stageZ = -5.8;
  craft.box([8.6, 0.34, 3.6], [0, floorY + 0.17, stageZ], 0x6b462b);
  craft.box([8.8, 0.08, 3.8], [0, floorY + 0.36, stageZ], 0xc89e44);
  // 三折《千里江山》大屏风（居中青绿远山叠嶂 + 碧水金霞！）
  const scrZ = stageZ - 1.35;
  craft.box([6.2, 3.15, 0.18], [0, floorY + 1.95, scrZ], 0x3b2416);
  craft.box([5.8, 2.75, 0.20], [0, floorY + 1.95, scrZ + 0.02], 0xdccaa4); // 绢本底色
  craft.box([5.6, 0.68, 0.22], [0, floorY + 1.05, scrZ + 0.04], 0x528882); // 浩渺江水
  craft.sphere([1.55, 0.85, 0.08], [-1.35, floorY + 1.95, scrZ + 0.12], 0x2a695c, 12); // 青绿主峰
  craft.sphere([1.35, 1.05, 0.08], [0.25, floorY + 2.15, scrZ + 0.12], 0x1e5c64, 12); // 石青危峰
  craft.sphere([1.25, 0.72, 0.08], [1.75, floorY + 1.82, scrZ + 0.12], 0x3c7a56, 12); // 石绿远岫
  for (const side of [-1, 1]) {
    craft.box([1.65, 2.95, 0.16], [side * 3.72, floorY + 1.85, scrZ + 0.45], 0x3b2416, [0, -side * 0.46, 0]);
    craft.box([1.45, 2.65, 0.18], [side * 3.72, floorY + 1.85, scrZ + 0.47], 0xd9c69e, [0, -side * 0.46, 0]);
  }
  // 古筝乐案与弹筝/琵琶宋代乐伎
  craft.box([2.1, 0.12, 0.56], [0, floorY + 1.08, stageZ + 0.55], 0x4d311c);
  craft.box([1.8, 0.05, 0.34], [0, floorY + 1.17, stageZ + 0.55], 0xc99c42);
  for (const lx of [-0.85, 0.85]) craft.box([0.12, 0.72, 0.44], [lx, floorY + 0.72, stageZ + 0.55], 0x3b2416);

  // 3) 东西双侧敞开式红木博古百酒柜（薄背板贴墙 + 三层敞开隔板 + 24 坛红绸泥封「眉寿酒/女儿红」清晰陈列！）
  for (const side of [-1, 1]) {
    const backX = side * 9.08;
    const shelfX = side * 8.64;
    const jarX = side * 8.54;
    craft.box([0.18, 3.45, 7.8], [backX, floorY + 1.72, -1.6], 0x3a2214); // 贴墙薄背板
    craft.box([0.88, 0.16, 7.9], [shelfX, floorY + 3.46, -1.6], 0x4b2c1a); // 顶檐帽梁
    craft.box([0.88, 0.48, 7.8], [shelfX, floorY + 0.24, -1.6], 0x452817); // 底座柜脚
    for (const postZ of [-5.4, -2.85, -0.35, 2.2]) {
      craft.box([0.82, 3.38, 0.14], [shelfX, floorY + 1.72, postZ], 0x4f2f1c); // 竖向博古立柱
    }
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = floorY + 0.52 + shelf * 0.96;
      craft.box([0.86, 0.08, 7.6], [shelfX, sy, -1.6], 0x623b24);
      for (let ji = 0; ji < 4; ji++) {
        const jz = -4.25 + ji * 1.75;
        craft.sphere([0.23, 0.30, 0.23], [jarX, sy + 0.32, jz], 0x7b5236, 10); // 釉陶酒坛腹
        craft.cyl(0.11, 0.14, 0.10, [jarX, sy + 0.58, jz], 0x634028, 8); // 坛颈
        craft.cyl(0.14, 0.11, 0.12, [jarX, sy + 0.66, jz], 0xc9261e, 8); // 鲜红泥封绸布盖！
        craft.box([0.04, 0.22, 0.16], [jarX - side * 0.22, sy + 0.34, jz], 0xe4d4a8); // 贴坛米黄酒招！
      }
    }
  }

  // 4) 四席北宋雕花八仙酒宴雅座（汝窑青瓷执壶、莲瓣酒盏、朱漆果盘 + 对饮文士贵女！）
  const tableCoords = [[-5.2, 2.2], [5.2, 2.2], [-5.2, -2.2], [5.2, -2.2]];
  for (let ti = 0; ti < tableCoords.length; ti++) {
    const [tx, tz] = tableCoords[ti];
    addPart(g, new THREE.BoxGeometry(1.75, 0.10, 1.75), im.vermilion, [tx, floorY + 0.86, tz]);
    craft.box([1.62, 0.16, 1.62], [tx, floorY + 0.74, tz], 0x452a19);
    for (const lx of [-0.72, 0.72]) for (const lz of [-0.72, 0.72]) {
      addPart(g, new THREE.BoxGeometry(0.11, 0.82, 0.11), im.wood, [tx + lx, floorY + 0.41, tz + lz]);
    }
    craft.cyl(0.06, 0.11, 0.26, [tx - 0.18, floorY + 1.04, tz - 0.12], 0x89b8b0, 10); // 汝瓷执壶
    craft.cyl(0.24, 0.18, 0.07, [tx + 0.22, floorY + 0.94, tz + 0.14], 0x9c2820, 10); // 朱漆果盘
    craft.sphere([0.07, 0.06, 0.07], [tx + 0.18, floorY + 1.01, tz + 0.10], 0xe87b64, 8); // 仙桃
    craft.sphere([0.06, 0.06, 0.06], [tx + 0.28, floorY + 1.01, tz + 0.18], 0x6ea052, 8); // 青梅
    for (const [cx0, cz0] of [[-0.45, 0.35], [0.45, -0.35], [-0.45, -0.35], [0.45, 0.35]]) {
      craft.cyl(0.055, 0.035, 0.075, [tx + cx0, floorY + 0.94, tz + cz0], 0x9ac6be, 8);
    }
    for (const [sx0, sz0] of [[0, 1.28], [0, -1.28], [1.28, 0], [-1.28, 0]]) {
      craft.cyl(0.26, 0.24, 0.50, [tx + sx0, floorY + 0.25, tz + sz0], 0x4b2f1c, 10);
      craft.cyl(0.24, 0.24, 0.06, [tx + sx0, floorY + 0.52, tz + sz0], 0xb23a32, 10);
    }
  }

  // 5) 6 盏大红雕花暖光宫灯 + 2 盏暖金室内光源
  for (const lx of [-5.2, 0, 5.2]) {
    for (const lz of [-2.8, 3.2]) {
      addInteriorPalaceLantern(g, craft, lx, floorY + height - 0.18, lz, 1.15);
    }
  }
  craft.flush();

  // 乐台歌伎与雅座品茗文士/商贾（浏览器端直装 Blender 5.2 雕刻真骨骼呼吸人物，零双影！）
  mountInteriorFigure(
    g,
    [0, floorY + 0.38, stageZ - 0.05],
    0,
    { role: 'lady', height: 1.62, seated: true, face: { preset: 'lady_noble' }, robeColor: 0xb85e58, seed: 802 },
    { archetype: 'song-lady', robeColor: 0xd4787e, tintStrength: 0.80, height: 1.64, pose: 'idle', seed: 802 },
  );
  mountInteriorFigure(
    g,
    [2.35, floorY + 0.38, stageZ + 0.15],
    -0.35,
    { role: 'lady', height: 1.64, face: { preset: 'lady_folk' }, robeColor: 0x528880, seed: 804 },
    { archetype: 'song-lady-cloak', robeColor: 0x4e8e8a, tintStrength: 0.78, height: 1.66, pose: 'idle', seed: 804 },
  );
  mountInteriorFigure(
    g,
    [-5.2, floorY + 0.08, 0.85],
    0,
    { role: 'scholar', height: 1.74, seated: true, face: { preset: 'scholar_young' }, seed: 831 },
    { archetype: 'song-scholar', robeColor: 0x4f8e88, tintStrength: 0.86, height: 1.75, pose: 'idle', seed: 831 },
  );
  mountInteriorFigure(
    g,
    [5.2, floorY + 0.08, 0.85],
    0,
    { role: 'official', height: 1.75, seated: true, face: { preset: 'elder_sage', beard: true }, seed: 847 },
    { archetype: 'song-merchant', robeColor: 0x7c4a34, tintStrength: 0.65, height: 1.72, pose: 'idle', seed: 847 },
  );

  if (withPointLight) {
    const pt1 = new THREE.PointLight(0xffc66e, 24.0, 32.0, 1.35);
    pt1.position.set(0, floorY + height - 1.1, 1.2);
    const pt2 = new THREE.PointLight(0xffb85e, 18.0, 26.0, 1.4);
    pt2.position.set(0, floorY + height - 1.2, -5.0);
    g.add(pt1, pt2);
  }
  return g;
}

// ============================================================================
// 博物馆级精雕「鎏金释迦牟尼结跏趺坐佛」（彻底告别几何球体雪人！）
// 包含：双层 16 瓣仰覆莲台 + 结跏趺双腿衣褶 + 宽肩圆润佛躯 + 垂臂禅定印手捧金钵 +
//       袒右肩朱红织金袈裟 + 慈悲佛首（垂耳/鼻梁/闭目微笑/白毫/绀青螺发/肉髻）+
//       唐宋舟形火焰莲瓣大背光曼陀罗！
// ============================================================================
function buildSculptedShakyamuniBuddha(parent, craft, cx, floorY, budZ) {
  const im = getSongInteriorMaterials();

  // 1) 三层束腰须弥座 + 双层 16 瓣雕花仰覆莲台
  addPart(parent, new THREE.BoxGeometry(4.0, 0.42, 2.35), im.marble, [cx, floorY + 0.21, budZ]);
  craft.box([3.55, 0.26, 1.98], [cx, floorY + 0.55, budZ], 0x8a281e); // 须弥束腰朱漆嵌金心
  addPart(parent, new THREE.BoxGeometry(3.82, 0.16, 2.18), im.gold, [cx, floorY + 0.76, budZ]); // 鎏金上枋

  const lotusY = floorY + 0.84;
  // 覆莲与仰莲盘座
  addPart(parent, new THREE.CylinderGeometry(1.18, 0.94, 0.24, 18), im.gold, [cx, lotusY + 0.14, budZ]);
  // 16 瓣精雕仰莲花瓣（环绕莲台四周翘起）
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const px = cx + Math.sin(a) * 1.12;
    const pz = budZ + Math.cos(a) * 0.94;
    const petal = new THREE.SphereGeometry(1, 8, 6);
    petal.scale(0.19, 0.28, 0.075);
    addPart(parent, petal, im.gold, [px, lotusY + 0.26, pz], [-0.32, a, 0]);
  }

  // 2) 结跏趺坐双膝与盘腿衣褶（底座宽大端严，呈稳重正三角形佛像比例！）
  const seatY = lotusY + 0.28;
  // 左/右弯曲盘坐大腿与膝部
  for (const side of [-1, 1]) {
    const thigh = new THREE.CylinderGeometry(0.20, 0.25, 0.84, 12);
    addPart(parent, thigh, im.gold, [cx + side * 0.42, seatY + 0.18, budZ + 0.14], [0.16, side * 0.28, side * 1.38]);
    addPart(parent, new THREE.SphereGeometry(0.21, 10, 8), im.gold, [cx + side * 0.76, seatY + 0.18, budZ + 0.16]); // 膝盖
    // 前交叠小腿
    const shin = new THREE.CylinderGeometry(0.16, 0.19, 0.68, 10);
    addPart(parent, shin, im.gold, [cx + side * 0.30, seatY + 0.16, budZ + 0.34], [0.12, -side * 0.32, side * 1.46]);
  }
  // 悬垂于莲台前沿的悬裳衣褶（鎏金朱红织金衣缘）
  craft.box([1.12, 0.26, 0.12], [cx, seatY + 0.02, budZ + 0.56], 0xb83624, [-0.22, 0, 0]);
  craft.box([0.82, 0.22, 0.10], [cx, seatY - 0.04, budZ + 0.58], 0xd9a83c, [-0.18, 0, 0]);

  // 3) 解剖雕塑级佛躯（收腰宽肩 Lathe 躯干 + 袒右肩朱红织金斜披袈裟 + 双臂结禅定印捧金钵！）
  const torsoPts = [
    new THREE.Vector2(0.01, 0.00),
    new THREE.Vector2(0.46, 0.04),
    new THREE.Vector2(0.38, 0.24), // 收束腰腹
    new THREE.Vector2(0.42, 0.52), // 饱满胸膛
    new THREE.Vector2(0.48, 0.78), // 宽厚双肩
    new THREE.Vector2(0.24, 0.92), // 斜方肌肩颈过渡
    new THREE.Vector2(0.14, 1.00), // 颈根
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 18);
  torsoGeo.scale(1.06, 1.0, 0.66); // 自然人体胸廓前后扁阔比例！
  addPart(parent, torsoGeo, im.gold, [cx, seatY + 0.24, budZ + 0.02]);

  // 袒右肩斜披朱红织金袈裟（顺贴左肩胸腹斜掠而下，非生硬方块！）
  const kasayaSash = new THREE.TorusGeometry(0.42, 0.115, 10, 22);
  kasayaSash.scale(1.04, 1.24, 0.68);
  craft.custom(kasayaSash, [cx - 0.06, seatY + 0.68, budZ + 0.04], 0xa92d20, [0.12, 0.08, -0.58]);
  // 袈裟金线镶边与左肩垂褶
  const kasayaGoldTrim = new THREE.TorusGeometry(0.43, 0.032, 8, 22);
  kasayaGoldTrim.scale(1.04, 1.24, 0.68);
  addPart(parent, kasayaGoldTrim, im.gold, [cx - 0.02, seatY + 0.70, budZ + 0.07], [0.12, 0.08, -0.58]);
  // 腰际环绕下裙僧祇支
  const lowerRobe = new THREE.CylinderGeometry(0.43, 0.54, 0.34, 16);
  lowerRobe.scale(1.06, 1.0, 0.72);
  craft.custom(lowerRobe, [cx, seatY + 0.34, budZ + 0.05], 0x9c281c);

  // 左右垂臂 + 前臂合拢腹前结「禅定印」+ 手捧鎏金法钵！
  for (const side of [-1, 1]) {
    // 圆润肩头
    addPart(parent, new THREE.SphereGeometry(0.16, 10, 8), im.gold, [cx + side * 0.48, seatY + 0.96, budZ + 0.02]);
    // 上臂自然垂向肘部
    const upperArm = new THREE.CylinderGeometry(0.12, 0.105, 0.52, 10);
    addPart(parent, upperArm, im.gold, [cx + side * 0.54, seatY + 0.68, budZ + 0.06], [0.16, 0, -side * 0.16]);
    // 肘关节
    addPart(parent, new THREE.SphereGeometry(0.105, 8, 8), im.gold, [cx + side * 0.58, seatY + 0.42, budZ + 0.12]);
    // 前臂曲向腹前交叠
    const foreArm = new THREE.CylinderGeometry(0.095, 0.082, 0.48, 10);
    addPart(parent, foreArm, im.gold, [cx + side * 0.34, seatY + 0.36, budZ + 0.28], [0.22, -side * 0.42, side * 1.38]);
  }
  // 禅定印交叠双手与法钵
  addPart(parent, new THREE.BoxGeometry(0.32, 0.09, 0.18), im.gold, [cx, seatY + 0.32, budZ + 0.38]);
  const almsBowl = new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65);
  almsBowl.scale(1.15, 0.85, 1.15);
  craft.custom(almsBowl, [cx, seatY + 0.45, budZ + 0.38], 0x4b3424); // 深铜古钵
  addPart(parent, new THREE.TorusGeometry(0.145, 0.018, 6, 16), im.gold, [cx, seatY + 0.49, budZ + 0.38], [Math.PI * 0.5, 0, 0]);

  // 4) 端严慈悲佛首（三道颈纹 + 椭圆温润面颊 + 长耳垂肩 + 鼻梁眉弓 + 祥和闭目 + 白毫 + 绀青螺发 + 肉髻！）
  const neckY = seatY + 1.24;
  addPart(parent, new THREE.CylinderGeometry(0.115, 0.145, 0.24, 12), im.gold, [cx, neckY, budZ + 0.03]);
  const headY = neckY + 0.28;
  // 东方佛像温润鹅蛋脸轮廓（LatheGeometry 精雕下颌、面颊与饱满天庭）
  const headPts = [
    new THREE.Vector2(0.01, -0.22),
    new THREE.Vector2(0.11, -0.19), // 圆润下巴
    new THREE.Vector2(0.19, -0.09), // 下颌面颊
    new THREE.Vector2(0.22, 0.03),  // 饱满双颊
    new THREE.Vector2(0.215, 0.14), // 眉弓天庭
    new THREE.Vector2(0.17, 0.23),  // 额顶发际
    new THREE.Vector2(0.01, 0.27),
  ];
  const headGeo = new THREE.LatheGeometry(headPts, 18);
  headGeo.scale(0.95, 1.04, 1.02);
  addPart(parent, headGeo, im.gold, [cx, headY, budZ + 0.05]);

  // 精致立体五官（直挺鼻梁、弯月眉弓、垂眸禅定双目、慈悲微抿唇线、眉心白毫！）
  addPart(parent, new THREE.BoxGeometry(0.042, 0.11, 0.055), im.gold, [cx, headY + 0.01, budZ + 0.265], [-0.14, 0, 0]); // 鼻梁
  for (const side of [-1, 1]) {
    // 慈悲细弯眉与垂目眼睑线（深青铜细描，立体传神！）
    craft.box([0.085, 0.014, 0.02], [cx + side * 0.072, headY + 0.072, budZ + 0.258], 0x5c3c1e, [0, -side * 0.24, -side * 0.12]);
    craft.box([0.072, 0.012, 0.018], [cx + side * 0.070, headY + 0.036, budZ + 0.262], 0x4a2e16, [0, -side * 0.22, side * 0.08]);
    // 佛像标志「长耳垂肩」双耳与耳垂
    const ear = new THREE.CylinderGeometry(0.036, 0.044, 0.24, 8);
    ear.scale(0.55, 1.0, 0.85);
    addPart(parent, ear, im.gold, [cx + side * 0.215, headY - 0.05, budZ + 0.03], [0, 0, side * 0.08]);
  }
  // 微笑唇线与眉心璀璨白毫
  craft.box([0.088, 0.016, 0.02], [cx, headY - 0.088, budZ + 0.250], 0x8f4226);
  addPart(parent, new THREE.SphereGeometry(0.020, 8, 8), im.warmGlow, [cx, headY + 0.092, budZ + 0.266]); // 眉间白毫

  // 绀青（深靛蓝）螺发发冠 + 高耸肉髻 + 鎏金髻珠（经典唐宋彩塑金佛配色，一眼辨识尊严佛首！）
  const hairCap = new THREE.SphereGeometry(0.228, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
  hairCap.scale(0.97, 1.05, 1.04);
  craft.custom(hairCap, [cx, headY + 0.04, budZ + 0.03], 0x1b2434);
  // 肉髻（高耸螺发顶髻）+ 髻珠
  craft.sphere([0.115, 0.105, 0.115], [cx, headY + 0.30, budZ + 0.02], 0x1b2434, 12);
  addPart(parent, new THREE.SphereGeometry(0.036, 8, 8), im.gold, [cx, headY + 0.24, budZ + 0.15]); // 髻前宝珠

  // 5) 舟形火焰莲瓣大背光曼陀罗（尖顶桃形外焰 + 朱红锦心 + 头光金环与放射光丝！）
  const haloZ = budZ - 0.44;
  const mandorlaShape = new THREE.Shape();
  mandorlaShape.moveTo(0, -1.35);
  mandorlaShape.bezierCurveTo(1.58, -1.15, 1.62, 0.55, 0, 1.78);
  mandorlaShape.bezierCurveTo(-1.62, 0.55, -1.58, -1.15, 0, -1.35);
  const outerHaloGeo = new THREE.ExtrudeGeometry(mandorlaShape, { depth: 0.07, bevelEnabled: false, curveSegments: 16 });
  addPart(parent, outerHaloGeo, im.gold, [cx, seatY + 1.08, haloZ - 0.04]);

  const innerShape = new THREE.Shape();
  innerShape.moveTo(0, -1.12);
  innerShape.bezierCurveTo(1.30, -0.94, 1.32, 0.45, 0, 1.48);
  innerShape.bezierCurveTo(-1.32, 0.45, -1.30, -0.94, 0, -1.12);
  const innerHaloGeo = new THREE.ExtrudeGeometry(innerShape, { depth: 0.05, bevelEnabled: false, curveSegments: 16 });
  craft.custom(innerHaloGeo, [cx, seatY + 1.08, haloZ + 0.02], 0x8e241b); // 丹朱背光心

  // 镂空鎏金头光环 + 12 道放射佛光金射线
  addPart(parent, new THREE.TorusGeometry(0.48, 0.042, 8, 24), im.gold, [cx, headY + 0.04, haloZ + 0.10]);
  for (let r = 0; r < 12; r++) {
    const ang = (r / 12) * Math.PI * 2;
    addPart(parent, new THREE.BoxGeometry(0.028, 0.44, 0.02), im.gold, [
      cx + Math.sin(ang) * 0.24,
      headY + 0.04 + Math.cos(ang) * 0.24,
      haloZ + 0.09,
    ], [0, 0, -ang]);
  }
}

// ============================================================================
// 3. 主世界 · 灵岩古刹「大雄宝殿」禅宗精装修
//    坐标系：以大雄宝殿中心 (0, hallFloorY, hallZ) 为原点，+Z 为南侧敞开山门方向
// ============================================================================
export function furnishTempleBuddhaHall(parent, {
  cx = 0,
  floorY = 1.6,
  cz = -8.8,
  width = 13.2,
  depth = 8.0,
  height = 3.85,
  withPointLight = true,
} = {}) {
  const im = getSongInteriorMaterials();
  const g = new THREE.Group();
  g.name = 'temple-buddha-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, 'temple-craft-batch');

  // 1) 青石宝砖殿地 + 绯红礼佛长毯 + 金漆井口藻井天花
  addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
  craft.box([2.6, 0.03, depth - 1.4], [cx, floorY + 0.055, cz + 0.55], 0x8e241c);
  craft.box([2.85, 0.025, depth - 1.2], [cx, floorY + 0.05, cz + 0.55], 0xd4a43e);
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, true);

  // 2) 中央汉白玉须弥仰莲佛座 + 博物馆级精雕鎏金释迦牟尼坐佛法像 + 舟形火焰曼陀罗大背光！
  const budZ = cz - 1.85;
  buildSculptedShakyamuniBuddha(g, craft, cx, floorY, budZ);

  // 3) 佛前红木须弥长供案（博山鎏金香炉燃三炷清香 + 双红烛高台 + 青瓷莲花宝瓶 + 经卷木鱼！）
  const altarZ = cz + 0.25;
  addPart(g, new THREE.BoxGeometry(4.4, 0.94, 0.94), im.vermilion, [cx, floorY + 0.47, altarZ]);
  craft.box([3.95, 0.68, 0.06], [cx, floorY + 0.48, altarZ + 0.49], 0xd9a83e); // 杏黄织金桌围
  craft.box([3.45, 0.46, 0.07], [cx, floorY + 0.50, altarZ + 0.51], 0x98261e); // 丹朱祥云绣心
  // 博山鎏金三足大铜炉 + 三炷暖光清香
  addPart(g, new THREE.CylinderGeometry(0.28, 0.22, 0.34, 12), im.gold, [cx, floorY + 1.12, altarZ]);
  addPart(g, new THREE.TorusGeometry(0.28, 0.035, 6, 16), im.gold, [cx, floorY + 1.28, altarZ], [Math.PI * 0.5, 0, 0]);
  for (const ix of [-0.06, 0, 0.06]) {
    craft.cyl(0.008, 0.008, 0.34, [cx + ix, floorY + 1.44, altarZ], 0x7c5a32, 5);
    addPart(g, new THREE.SphereGeometry(0.018, 6, 6), im.warmGlow, [cx + ix, floorY + 1.62, altarZ]); // 香头微火
  }
  // 左右高足红烛台与暖亮烛焰 + 青瓷莲花供瓶
  for (const sx of [-1.25, 1.25]) {
    addPart(g, new THREE.CylinderGeometry(0.06, 0.14, 0.36, 10), im.gold, [cx + sx, floorY + 1.12, altarZ]);
    craft.cyl(0.052, 0.052, 0.42, [cx + sx, floorY + 1.48, altarZ], 0xc8241e, 8);
    addPart(g, new THREE.SphereGeometry(0.052, 8, 8), im.warmGlow, [cx + sx, floorY + 1.74, altarZ]);
    // 两侧龙泉青瓷花瓶 + 鎏金莲花供枝
    const vx = sx * 1.44;
    craft.sphere([0.13, 0.18, 0.13], [cx + vx, floorY + 1.12, altarZ - 0.05], 0x79aba0, 10);
    craft.cyl(0.065, 0.085, 0.18, [cx + vx, floorY + 1.32, altarZ - 0.05], 0x79aba0, 10);
    craft.sphere([0.085, 0.065, 0.085], [cx + vx, floorY + 1.48, altarZ - 0.05], 0xe6848e, 8); // 供佛粉莲
  }
  // 经匣与木鱼
  craft.box([0.44, 0.14, 0.28], [cx - 0.65, floorY + 1.02, altarZ + 0.12], 0xd9a83e);
  craft.sphere([0.16, 0.13, 0.14], [cx + 0.65, floorY + 1.04, altarZ + 0.12], 0x8b4c26, 10);

  // 4) 殿心三只编织蒲团拜垫 + 左右四垂锦绣经幢宝幡 + 4 盏长明宝灯 + 禅僧！
  for (const px of [-1.35, 0, 1.35]) {
    craft.cyl(0.44, 0.48, 0.14, [cx + px, floorY + 0.11, cz + 1.75], 0xc49c54, 14);
    craft.cyl(0.36, 0.36, 0.04, [cx + px, floorY + 0.19, cz + 1.75], 0x9e2820, 14);
  }
  for (const side of [-1, 1]) {
    // 彩锦经幢宝幡（垂挂于殿内东西柱侧，配宝盖顶与双丝带尾）
    craft.box([0.52, 0.14, 0.14], [cx + side * 4.35, floorY + 3.25, cz - 0.8], 0xd8a83c);
    craft.box([0.46, 2.05, 0.06], [cx + side * 4.35, floorY + 2.15, cz - 0.8], 0xc89a38);
    craft.box([0.34, 1.78, 0.08], [cx + side * 4.35, floorY + 2.15, cz - 0.78], 0x9a261e);
    craft.box([0.12, 0.45, 0.05], [cx + side * 4.22, floorY + 0.92, cz - 0.8], 0xd8a83c);
    craft.box([0.12, 0.45, 0.05], [cx + side * 4.48, floorY + 0.92, cz - 0.8], 0xd8a83c);
    addInteriorPalaceLantern(g, craft, cx + side * 3.1, floorY + height - 0.20, cz + 0.4, 0.95);
    addInteriorPalaceLantern(g, craft, cx + side * 3.1, floorY + height - 0.20, cz - 1.8, 0.95);
  }
  craft.flush();

  mountInteriorFigure(
    g,
    [cx - 2.35, floorY + 0.05, cz + 0.85],
    0.62,
    { role: 'monk', height: 1.72, face: { preset: 'monk_calm' }, seed: 707 },
    { archetype: 'song-monk', role: 'monk', robeColor: 0x766e66, tintStrength: 0.45, height: 1.72, pose: 'idle', seed: 707, dnaOverrides: { beardStyle: 0, propType: 'none' } },
  );
  mountInteriorFigure(
    g,
    [cx + 1.85, floorY + 0.05, cz + 1.95],
    -2.75,
    { role: 'lady', height: 1.58, face: { preset: 'lady_folk' }, robeColor: 0x3b5c4a, seed: 719 },
    { archetype: 'song-elder-woman', robeColor: 0x3c5e4b, tintStrength: 0.65, height: 1.58, pose: 'idle', seed: 719 },
  );

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffcf7a, 22.0, 26.0, 1.35);
    pt.position.set(cx, floorY + height - 0.85, cz + 0.25);
    g.add(pt);
  }
  return g;
}
