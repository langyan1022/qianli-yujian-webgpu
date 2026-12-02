import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSongArchKitMaterials, getSongArchTextures } from './song-architecture-kit.js';
import { buildParametricSongFigure } from './song-human-parametric.js';
import { registerSkinnedShowcaseActor } from './instanced-morph-pipeline.js';
import { pushAlignedOrObbCollider } from './song-metrics.js';
import { mountSongSculptedStatue } from './song-statue-assets.js';

function makeInteriorColliderHelper(colliders, transform) {
  if (!colliders || !transform) return () => {};
  const { ox = 0, oz = 0, baseY = 0, yaw = 0, scale = 1 } = transform;
  return (lx, ly0, lz, w, h, d) => {
    pushAlignedOrObbCollider(colliders, { ox, oz, baseY, yaw, scale, lx, ly0, lz, w, h, d, tag: 'interior-prop' });
  };
}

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
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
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
      pushCol(cx + px, floorY, pz, 0.56, height, 0.56);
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
  // 室内实心家具防穿模碰撞体（海水朝日屏风 + 公案 + 太师椅 + 龙虎狗三铡 + 兵器仪仗架！）
  pushCol(cx, floorY, scrZ, 5.8, 3.1, 0.72);
  pushCol(cx, floorY, deskZ, 3.6, 1.35, 1.25);
  pushCol(cx, floorY, chairZ, 1.12, 1.55, 0.88);
  pushCol(zhaBaseX, floorY, cz - 0.10, 1.48, 1.25, 3.95);
  pushCol(rackX, floorY, cz - 0.40, 0.76, 2.50, 3.75);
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
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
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
      pushCol(px, floorY, pz, 0.62, height, 0.62);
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
  // 樊楼大堂实心家具防穿模碰撞体（北壁丝竹乐台与千里江山屏风 + 东西百酒博古柜 + 四席八仙雅座！）
  pushCol(0, floorY, stageZ, 8.8, 3.5, 3.9);
  pushCol(-8.72, floorY, -1.6, 1.18, 3.6, 8.0);
  pushCol(8.72, floorY, -1.6, 1.18, 3.6, 8.0);
  for (let ti = 0; ti < tableCoords.length; ti++) {
    pushCol(tableCoords[ti][0], floorY, tableCoords[ti][1], 2.45, 1.15, 2.45);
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
  tripleBuddha = false,
  statueScale = 1.0,
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
  const g = new THREE.Group();
  g.name = 'temple-buddha-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, 'temple-craft-batch');

  // 1) 青石宝砖殿地 + 绯红礼佛长毯 + 金漆井口藻井天花 + 宏阔殿堂室内朱漆金柱
  addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
  const carpetW = Math.min(4.2, Math.max(2.6, width * 0.16));
  craft.box([carpetW, 0.03, depth - 1.4], [cx, floorY + 0.055, cz + 0.55], 0x8e241c);
  craft.box([carpetW + 0.26, 0.025, depth - 1.2], [cx, floorY + 0.05, cz + 0.55], 0xd4a43e);
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, true);

  if (width >= 16.0) {
    const colSpanX = width >= 30 ? [-width * 0.34, -width * 0.17, width * 0.17, width * 0.34] : [-width * 0.28, width * 0.28];
    const colSpanZ = depth >= 14 ? [cz - depth * 0.24, cz + depth * 0.22] : [cz + depth * 0.18];
    const colR = width >= 30 ? 0.34 : 0.22;
    for (const px of colSpanX) {
      for (const pz of colSpanZ) {
        addPart(g, new THREE.CylinderGeometry(colR * 0.92, colR, height - 0.14, 10), im.vermilion, [cx + px, floorY + height * 0.5, pz]);
        addPart(g, new THREE.CylinderGeometry(colR * 1.4, colR * 1.55, 0.24, 10), im.marble, [cx + px, floorY + 0.12, pz]);
        pushCol(cx + px, floorY, pz, colR * 2.5, height, colR * 2.5);
      }
    }
  }

  // 2) 中央汉白玉须弥仰莲佛座 + 3A 精雕 PBR 释迦牟尼一佛二弟子 / 横三世佛（浏览器端自动无缝替换占位程序化佛像！）
  const budZ = cz - depth * (depth >= 12 ? 0.27 : 0.25);
  const sSc = Math.max(0.95, Math.min(1.65, statueScale));
  const useTriple = tripleBuddha || width >= 17.0;
  const buddhaFallback = new THREE.Group();
  buddhaFallback.name = 'temple-buddha-procedural-fallback';
  g.add(buddhaFallback);
  const buddhaFallbackCraft = createCraftCollector(buddhaFallback, 'temple-buddha-fallback-craft');
  const mountBuddhaAt = (bx, sc) => {
    if (Math.abs(sc - 1.0) < 0.02) {
      buildSculptedShakyamuniBuddha(buddhaFallback, buddhaFallbackCraft, bx, floorY, budZ);
    } else {
      const holder = new THREE.Group();
      holder.position.set(bx, floorY, budZ);
      holder.scale.setScalar(sc);
      buddhaFallback.add(holder);
      const subCraft = createCraftCollector(holder, 'temple-buddha-scaled-craft');
      buildSculptedShakyamuniBuddha(holder, subCraft, 0, 0, 0);
      subCraft.flush();
    }
    pushCol(bx, floorY, budZ, 4.1 * sc, 4.4 * sc, 2.55 * sc);
  };
  mountBuddhaAt(cx, sSc);
  const sideOff = useTriple
    ? (width >= 30 ? width * 0.255 : Math.min(width * 0.27, 4.8 * sSc))
    : 0;
  if (useTriple) {
    const sideSc = sSc * 0.86;
    mountBuddhaAt(cx - sideOff, sideSc);
    mountBuddhaAt(cx + sideOff, sideSc);
  }
  buddhaFallbackCraft.flush();

  // 浏览器端挂载博物馆级 3D PBR 释迦牟尼大佛（主尊：一佛二弟子；横三世佛左右胁侍：释迦牟尼单尊坐佛！）
  mountSongSculptedStatue(g, {
    key: 'shakyamuni-triad',
    pos: [cx, floorY + 0.04, budZ],
    rotY: 0,
    targetHeight: Math.min(height - 0.55, 3.85 * sSc),
    maxWidth: useTriple ? (sideOff * 1.42) : (width * 0.62),
    maxDepth: depth * 0.34,
    fallbackGroup: buddhaFallback,
  });
  if (useTriple) {
    for (const sx of [-sideOff, sideOff]) {
      mountSongSculptedStatue(g, {
        key: 'shakyamuni-solo',
        pos: [cx + sx, floorY + 0.04, budZ + 0.15],
        rotY: 0,
        targetHeight: Math.min(height - 0.80, 3.40 * sSc * 0.88),
        maxWidth: sideOff * 0.82,
        maxDepth: depth * 0.30,
      });
    }
  }

  // 3) 佛前红木须弥长供案（博山鎏金香炉燃三炷清香 + 双红烛高台 + 青瓷莲花宝瓶 + 经卷木鱼！）
  const altarZ = cz + depth * (depth >= 12 ? 0.07 : 0.05);
  const altarW = Math.min(8.4, Math.max(4.4, width * 0.32));
  addPart(g, new THREE.BoxGeometry(altarW, 0.94, 0.98), im.vermilion, [cx, floorY + 0.47, altarZ]);
  craft.box([altarW - 0.45, 0.68, 0.06], [cx, floorY + 0.48, altarZ + 0.51], 0xd9a83e);
  craft.box([altarW - 0.95, 0.46, 0.07], [cx, floorY + 0.50, altarZ + 0.53], 0x98261e);
  pushCol(cx, floorY, altarZ, altarW + 0.2, 1.5, 1.15);
  // 博山鎏金三足大铜炉 + 三炷暖光清香
  addPart(g, new THREE.CylinderGeometry(0.30, 0.24, 0.38, 12), im.gold, [cx, floorY + 1.14, altarZ]);
  addPart(g, new THREE.TorusGeometry(0.30, 0.036, 6, 16), im.gold, [cx, floorY + 1.32, altarZ], [Math.PI * 0.5, 0, 0]);
  for (const ix of [-0.06, 0, 0.06]) {
    craft.cyl(0.008, 0.008, 0.34, [cx + ix, floorY + 1.48, altarZ], 0x7c5a32, 5);
    addPart(g, new THREE.SphereGeometry(0.018, 6, 6), im.warmGlow, [cx + ix, floorY + 1.66, altarZ]);
  }
  const candleOff = Math.min(2.6, altarW * 0.28);
  for (const sx of [-candleOff, candleOff]) {
    addPart(g, new THREE.CylinderGeometry(0.06, 0.14, 0.36, 10), im.gold, [cx + sx, floorY + 1.12, altarZ]);
    craft.cyl(0.052, 0.052, 0.42, [cx + sx, floorY + 1.48, altarZ], 0xc8241e, 8);
    addPart(g, new THREE.SphereGeometry(0.052, 8, 8), im.warmGlow, [cx + sx, floorY + 1.74, altarZ]);
    const vx = sx * 1.36;
    craft.sphere([0.13, 0.18, 0.13], [cx + vx, floorY + 1.12, altarZ - 0.05], 0x79aba0, 10);
    craft.cyl(0.065, 0.085, 0.18, [cx + vx, floorY + 1.32, altarZ - 0.05], 0x79aba0, 10);
    craft.sphere([0.085, 0.065, 0.085], [cx + vx, floorY + 1.48, altarZ - 0.05], 0xe6848e, 8);
  }
  craft.box([0.44, 0.14, 0.28], [cx - 0.65, floorY + 1.02, altarZ + 0.12], 0xd9a83e);
  craft.sphere([0.16, 0.13, 0.14], [cx + 0.65, floorY + 1.04, altarZ + 0.12], 0x8b4c26, 10);

  // 4) 殿心编织蒲团拜垫 + 左右锦绣经幢宝幡 + 长明宝灯 + 禅僧！
  const cushionZ = altarZ + 1.55;
  for (const px of [-1.45, 0, 1.45]) {
    craft.cyl(0.44, 0.48, 0.14, [cx + px, floorY + 0.11, cushionZ], 0xc49c54, 14);
    craft.cyl(0.36, 0.36, 0.04, [cx + px, floorY + 0.19, cushionZ], 0x9e2820, 14);
  }
  const bannerOff = useTriple ? Math.min(width * 0.43, sideOff + 3.4) : Math.min(width * 0.36, 6.2);
  const lanternOff = useTriple ? Math.min(width * 0.30, sideOff + 1.2) : Math.min(width * 0.25, 4.6);
  const bannerTopY = floorY + Math.min(height - 0.55, 4.2);
  for (const side of [-1, 1]) {
    craft.box([0.52, 0.14, 0.14], [cx + side * bannerOff, bannerTopY, cz - 0.8], 0xd8a83c);
    craft.box([0.46, 2.05, 0.06], [cx + side * bannerOff, bannerTopY - 1.10, cz - 0.8], 0xc89a38);
    craft.box([0.34, 1.78, 0.08], [cx + side * bannerOff, bannerTopY - 1.10, cz - 0.78], 0x9a261e);
    craft.box([0.12, 0.45, 0.05], [cx + side * bannerOff - 0.13, bannerTopY - 2.33, cz - 0.8], 0xd8a83c);
    craft.box([0.12, 0.45, 0.05], [cx + side * bannerOff + 0.13, bannerTopY - 2.33, cz - 0.8], 0xd8a83c);
    addInteriorPalaceLantern(g, craft, cx + side * lanternOff, floorY + height - 0.20, cz + depth * 0.14, width >= 24 ? 1.25 : 0.95);
    addInteriorPalaceLantern(g, craft, cx + side * lanternOff, floorY + height - 0.20, cz - depth * 0.16, width >= 24 ? 1.25 : 0.95);
  }
  craft.flush();

  mountInteriorFigure(
    g,
    [cx - Math.min(3.4, width * 0.20), floorY + 0.05, cz + depth * 0.14],
    0.62,
    { role: 'monk', height: 1.72, face: { preset: 'monk_calm' }, seed: 707 },
    { archetype: 'song-monk', role: 'monk', robeColor: 0x766e66, tintStrength: 0.45, height: 1.72, pose: 'idle', seed: 707, dnaOverrides: { beardStyle: 0, propType: 'none' } },
  );
  mountInteriorFigure(
    g,
    [cx + Math.min(2.6, width * 0.16), floorY + 0.05, cushionZ + 0.35],
    -2.75,
    { role: 'lady', height: 1.58, face: { preset: 'lady_folk' }, robeColor: 0x3b5c4a, seed: 719 },
    { archetype: 'song-elder-woman', robeColor: 0x3c5e4b, tintStrength: 0.65, height: 1.58, pose: 'idle', seed: 719 },
  );

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffcf7a, width >= 24 ? 36.0 : 22.0, width >= 24 ? 42.0 : 26.0, 1.35);
    pt.position.set(cx, floorY + height - 0.95, cz + 0.25);
    g.add(pt);
  }
  return g;
}

// ============================================================================
// 4. 玄门道观「三清宝殿」博物馆级室内精装修（三清尊神金像 + 太极八卦汉白玉地雕 + 七星供案 + 青铜丹鼎 + 道法自然匾额！）
// ============================================================================
function buildSculptedDaoistDeity(parent, craft, cx, floorY, tz, {
  robeHex = 0x265c5e,
  sashHex = 0xd8a83c,
  scale = 1.0,
  emblem = 'pearl', // 'pearl' 元始天尊 | 'ruyi' 灵宝天尊 | 'whisk' 道德天尊 | 'emperor' 玉皇大帝
} = {}) {
  const im = getSongInteriorMaterials();
  const s = scale;
  const seatY = floorY + 0.88 * s;

  // 汉白玉祥云须弥座 + 青碧琉璃束腰 + 鎏金莲瓣仰座
  addPart(parent, new THREE.BoxGeometry(2.55 * s, 0.36 * s, 1.78 * s), im.marble, [cx, floorY + 0.18 * s, tz]);
  craft.box([2.25 * s, 0.24 * s, 1.52 * s], [cx, floorY + 0.48 * s, tz], 0x24595a);
  addPart(parent, new THREE.BoxGeometry(2.42 * s, 0.14 * s, 1.66 * s), im.gold, [cx, floorY + 0.67 * s, tz]);
  addPart(parent, new THREE.CylinderGeometry(0.76 * s, 0.64 * s, 0.18 * s, 12), im.gold, [cx, floorY + 0.82 * s, tz]);

  // 端坐道袍双膝与广袖长裙
  craft.box([1.18 * s, 0.42 * s, 0.78 * s], [cx, seatY + 0.22 * s, tz + 0.16 * s], robeHex);
  craft.box([0.52 * s, 0.40 * s, 0.10 * s], [cx, seatY + 0.18 * s, tz + 0.56 * s], sashHex);
  // 宽肩清逸道躯与织金鹤氅交领
  const torso = new THREE.CylinderGeometry(0.32 * s, 0.44 * s, 0.96 * s, 12);
  torso.scale(1.08, 1.0, 0.72);
  craft.custom(torso, [cx, seatY + 0.78 * s, tz + 0.04 * s], robeHex);
  craft.box([0.16 * s, 0.76 * s, 0.10 * s], [cx, seatY + 0.82 * s, tz + 0.31 * s], sashHex);
  // 双臂与所执仙宝（混元宝珠 / 玉如意 / 拂尘 / 玉皇白玉朝笏）
  for (const side of [-1, 1]) {
    craft.cyl(0.11 * s, 0.14 * s, 0.58 * s, [cx + side * 0.40 * s, seatY + 0.78 * s, tz + 0.12 * s], robeHex, 8, [0.35, 0, -side * 0.22]);
  }
  if (emblem === 'pearl') {
    addPart(parent, new THREE.SphereGeometry(0.13 * s, 10, 8), im.warmGlow, [cx, seatY + 0.68 * s, tz + 0.44 * s]);
  } else if (emblem === 'ruyi') {
    craft.box([0.46 * s, 0.08 * s, 0.08 * s], [cx, seatY + 0.68 * s, tz + 0.42 * s], 0xd9e6d8, [0, 0, 0.28]);
    craft.sphere([0.10 * s, 0.08 * s, 0.08 * s], [cx + 0.22 * s, seatY + 0.76 * s, tz + 0.42 * s], 0x8cc2b0, 8);
  } else if (emblem === 'emperor') {
    craft.box([0.14 * s, 0.52 * s, 0.04 * s], [cx, seatY + 0.82 * s, tz + 0.42 * s], 0xf2eedc, [-0.18, 0, 0]);
  } else {
    craft.cyl(0.025 * s, 0.03 * s, 0.48 * s, [cx + 0.18 * s, seatY + 0.76 * s, tz + 0.38 * s], 0x7c4a26, 6, [0, 0, -0.45]);
    craft.sphere([0.14 * s, 0.18 * s, 0.10 * s], [cx + 0.34 * s, seatY + 0.94 * s, tz + 0.38 * s], 0xeee8d6, 8);
  }

  // 尊神仙首、长须与鎏金莲花道冠 / 玉皇平天冕旒冠
  const headY = seatY + 1.44 * s;
  addPart(parent, new THREE.SphereGeometry(0.20 * s, 12, 10), im.gold, [cx, headY, tz + 0.06 * s]);
  craft.box([0.14 * s, 0.34 * s, 0.08 * s], [cx, headY - 0.24 * s, tz + 0.22 * s], emblem === 'whisk' ? 0xe8e4d8 : 0x262426); // 仙风长须
  if (emblem === 'emperor') {
    // 玉皇大帝平天冠冕旒
    addPart(parent, new THREE.BoxGeometry(0.54 * s, 0.07 * s, 0.44 * s), im.gold, [cx, headY + 0.26 * s, tz + 0.05 * s]);
    craft.box([0.46 * s, 0.14 * s, 0.03 * s], [cx, headY + 0.16 * s, tz + 0.26 * s], 0xf4de96);
  } else {
    // 玄门莲花金冠与簪星发髻
    addPart(parent, new THREE.CylinderGeometry(0.11 * s, 0.15 * s, 0.24 * s, 8), im.gold, [cx, headY + 0.24 * s, tz + 0.04 * s]);
    addPart(parent, new THREE.BoxGeometry(0.32 * s, 0.03 * s, 0.03 * s), im.gold, [cx, headY + 0.24 * s, tz + 0.04 * s]);
  }

  // 玄门祥云日月背光（鎏金外环 + 湛蓝星辰心）
  const haloZ = tz - 0.36 * s;
  addPart(parent, new THREE.TorusGeometry(0.88 * s, 0.065 * s, 8, 22), im.gold, [cx, seatY + 1.05 * s, haloZ]);
  craft.cyl(0.80 * s, 0.80 * s, 0.05 * s, [cx, seatY + 1.05 * s, haloZ - 0.02 * s], 0x1a3548, 18, [Math.PI * 0.5, 0, 0]);
  addPart(parent, new THREE.TorusGeometry(0.42 * s, 0.032 * s, 6, 18), im.gold, [cx, headY + 0.04 * s, haloZ + 0.05 * s]);
}

function addTaijiBaguaFloorGeometries({
  cx = 0,
  y = 0,
  cz = 0,
  radius = 1.68,
  height = 0.022,
  rimMargin = 0.34,
  rotY = Math.PI * 0.5,
  yangHex = 0xf3ecda,
  yinHex = 0x1d3442,
  goldHex = 0xd8a83c,
  rimHex = 0xcbb98d,
  withOctagonRim = true,
  withBagua = true,
} = {}) {
  const out = [];
  const R = radius;
  const r = R * 0.5;
  const eyeR = R * 0.145;
  const extrudeOpts = { depth: height, bevelEnabled: false, curveSegments: 24 };

  // 1) 阳鱼（右侧半圆 + 上端凸圆首 + 阳中阴眼镂空孔）
  const yangShape = new THREE.Shape();
  yangShape.moveTo(0, R);
  yangShape.absarc(0, 0, R, Math.PI * 0.5, -Math.PI * 0.5, true);
  yangShape.absarc(0, -r, r, -Math.PI * 0.5, Math.PI * 0.5, false);
  yangShape.absarc(0, r, r, -Math.PI * 0.5, Math.PI * 0.5, true);
  const yangHole = new THREE.Path();
  yangHole.absarc(0, r, eyeR, 0, Math.PI * 2, true);
  yangShape.holes.push(yangHole);
  const yangGeo = new THREE.ExtrudeGeometry(yangShape, extrudeOpts);
  yangGeo.rotateX(-Math.PI * 0.5);
  if (rotY) yangGeo.rotateY(rotY);
  out.push({ geo: yangGeo, hex: yangHex, pos: [cx, y, cz] });

  // 2) 阴鱼（左侧半圆 + 下端凸圆首 + 阴中阳眼镂空孔）
  const yinShape = new THREE.Shape();
  yinShape.moveTo(0, -R);
  yinShape.absarc(0, 0, R, -Math.PI * 0.5, Math.PI * 0.5, true);
  yinShape.absarc(0, r, r, Math.PI * 0.5, -Math.PI * 0.5, false);
  yinShape.absarc(0, -r, r, Math.PI * 0.5, -Math.PI * 0.5, true);
  const yinHole = new THREE.Path();
  yinHole.absarc(0, -r, eyeR, 0, Math.PI * 2, true);
  yinShape.holes.push(yinHole);
  const yinGeo = new THREE.ExtrudeGeometry(yinShape, extrudeOpts);
  yinGeo.rotateX(-Math.PI * 0.5);
  if (rotY) yinGeo.rotateY(rotY);
  out.push({ geo: yinGeo, hex: yinHex, pos: [cx, y, cz] });

  // 3) 阴阳鱼眼（严格嵌入孔位并等高，零共面 Z-fighting）
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const toWorldOffset = (sx, sy) => [sx * cosR - sy * sinR, -sx * sinR - sy * cosR];
  const [yx, yz] = toWorldOffset(0, r);
  const [nx, nz] = toWorldOffset(0, -r);
  out.push({
    geo: new THREE.CylinderGeometry(eyeR * 0.985, eyeR * 0.985, height, 18),
    hex: yinHex,
    pos: [cx + yx, y + height * 0.5, cz + yz],
  });
  out.push({
    geo: new THREE.CylinderGeometry(eyeR * 0.985, eyeR * 0.985, height, 18),
    hex: yangHex,
    pos: [cx + nx, y + height * 0.5, cz + nz],
  });

  // 4) 环绕铜金圆框与八角玄石台座（微低于太极表面 6mm，稳托无穿插）
  const ringShape = new THREE.Shape();
  ringShape.absarc(0, 0, R + 0.045, 0, Math.PI * 2, false);
  const ringHole = new THREE.Path();
  ringHole.absarc(0, 0, R * 0.996, 0, Math.PI * 2, true);
  ringShape.holes.push(ringHole);
  const ringGeo = new THREE.ExtrudeGeometry(ringShape, { depth: height * 0.9, bevelEnabled: false, curveSegments: 32 });
  ringGeo.rotateX(-Math.PI * 0.5);
  out.push({ geo: ringGeo, hex: goldHex, pos: [cx, y, cz] });

  if (withOctagonRim) {
    const octH = 0.024;
    const octR = R + rimMargin;
    const octRim = new THREE.CylinderGeometry(octR, octR + 0.04, octH, 8);
    octRim.rotateY(Math.PI / 8);
    out.push({ geo: octRim, hex: rimHex, pos: [cx, y - octH * 0.5 + 0.002, cz] });
  }

  if (withBagua) {
    // 传统八方三爻卦象浮雕（乾 7 -> 坤 0，绕太极外圈均布）
    const barW = Math.max(0.24, R * 0.24);
    const barD = Math.max(0.032, R * 0.025);
    const barH = 0.010;
    const gapW = barW * 0.16;
    const halfSegW = (barW - gapW) * 0.5;
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      for (let line = 0; line < 3; line++) {
        const distR = R + 0.085 + line * (barD * 1.9);
        const broken = ((k >> line) & 1) === 1;
        if (broken) {
          for (const side of [-1, 1]) {
            const offT = side * (halfSegW * 0.5 + gapW * 0.5);
            const gSeg = new THREE.BoxGeometry(halfSegW, barH, barD);
            gSeg.rotateY(ang);
            out.push({
              geo: gSeg,
              hex: yinHex,
              pos: [cx + Math.sin(ang) * distR + ca * offT, y + barH * 0.5 + 0.002, cz + Math.cos(ang) * distR - sa * offT],
            });
          }
        } else {
          const gSolid = new THREE.BoxGeometry(barW, barH, barD);
          gSolid.rotateY(ang);
          out.push({
            geo: gSolid,
            hex: yinHex,
            pos: [cx + Math.sin(ang) * distR, y + barH * 0.5 + 0.002, cz + Math.cos(ang) * distR],
          });
        }
      }
    }
  }
  return out;
}

export function createTaijiBaguaFloorMesh(opts = {}) {
  const parts = addTaijiBaguaFloorGeometries(opts);
  const geos = parts.map(p => prepareColoredGeo(p.geo, p.hex, p.pos, null, null));
  const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (geos.length > 1) {
    for (let i = 0; i < geos.length; i++) geos[i].dispose();
  }
  const im = getSongInteriorMaterials();
  const mesh = new THREE.Mesh(merged, im.craft);
  mesh.name = 'taiji-bagua-floor';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

export function furnishDaoistSanqingHall(parent, {
  cx = 0,
  floorY = 1.6,
  cz = -8.4,
  width = 16.8,
  depth = 10.0,
  height = 4.65,
  plaqueMat = null,
  withPointLight = true,
  statueScale = 1.0,
  sanqingVariant = 'imperial', // 'imperial' 皇家彩塑三清 | 'mountain' 名山古朴三清 | 'zhenwu' 真武大帝主殿
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
  const g = new THREE.Group();
  g.name = 'daoist-sanqing-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, 'daoist-sanqing-craft-batch');

  // 1) 青石殿地 + 殿心汉白玉青碧太极八卦星阵地雕 + 玄青鎏金道毯 + 八卦藻井天花
  addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
  const taijiZ = cz + depth * 0.19;
  const taijiR = Math.min(2.05, depth * 0.185);
  const taijiParts = addTaijiBaguaFloorGeometries({
    cx,
    y: floorY + 0.054,
    cz: taijiZ,
    radius: taijiR,
    height: 0.020,
    rimMargin: 0.34,
    rotY: Math.PI * 0.5,
    withOctagonRim: true,
    withBagua: true,
  });
  for (let ti = 0; ti < taijiParts.length; ti++) {
    craft.custom(taijiParts[ti].geo, taijiParts[ti].pos, taijiParts[ti].hex);
  }
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, true);

  // 宏阔殿堂内朱漆金柱（防穿模！）
  if (width >= 15.0) {
    const colXs = width >= 26 ? [-width * 0.35, -width * 0.18, width * 0.18, width * 0.35] : [-width * 0.30, width * 0.30];
    const colZs = depth >= 12 ? [cz - depth * 0.24, cz + depth * 0.22] : [cz + depth * 0.16];
    const colR = width >= 26 ? 0.32 : 0.20;
    for (const px of colXs) {
      for (const pz of colZs) {
        addPart(g, new THREE.CylinderGeometry(colR * 0.92, colR, height - 0.14, 10), im.vermilion, [cx + px, floorY + height * 0.5, pz]);
        addPart(g, new THREE.CylinderGeometry(colR * 1.4, colR * 1.55, 0.22, 10), im.marble, [cx + px, floorY + 0.11, pz]);
        pushCol(cx + px, floorY, pz, colR * 2.5, height, colR * 2.5);
      }
    }
  }

  // 2) 北坛「三清尊神 / 真武大帝」（浏览器端自动无缝升级为 3D PBR 精雕彩塑神像！）
  const deityZ = cz - depth * 0.27;
  const sSc = Math.max(0.95, Math.min(1.55, statueScale));
  const spacing = Math.min(width * 0.24, 3.6 * sSc);
  const daoFallback = new THREE.Group();
  daoFallback.name = 'daoist-sanqing-procedural-fallback';
  g.add(daoFallback);
  const daoFallbackCraft = createCraftCollector(daoFallback, 'daoist-sanqing-fallback-craft');
  buildSculptedDaoistDeity(daoFallback, daoFallbackCraft, cx, floorY, deityZ, { robeHex: 0x204d5c, sashHex: 0xe2b444, scale: sSc * 1.06, emblem: 'pearl' });
  buildSculptedDaoistDeity(daoFallback, daoFallbackCraft, cx - spacing, floorY, deityZ + 0.15, { robeHex: 0x2d6452, sashHex: 0xd8a83c, scale: sSc * 0.96, emblem: 'ruyi' });
  buildSculptedDaoistDeity(daoFallback, daoFallbackCraft, cx + spacing, floorY, deityZ + 0.15, { robeHex: 0x7c2d24, sashHex: 0xd8a83c, scale: sSc * 0.96, emblem: 'whisk' });
  daoFallbackCraft.flush();
  pushCol(cx, floorY, deityZ + 0.08, spacing * 2 + 2.8 * sSc, 3.6 * sSc, 2.2 * sSc);

  const daoStatueKey = sanqingVariant === 'mountain'
    ? 'sanqing-mountain'
    : (sanqingVariant === 'zhenwu' ? 'zhenwu' : 'sanqing-imperial');
  mountSongSculptedStatue(g, {
    key: daoStatueKey,
    pos: [cx, floorY + 0.04, deityZ + 0.08],
    rotY: 0,
    targetHeight: Math.min(height - 0.50, (daoStatueKey === 'zhenwu' ? 3.85 : 3.55) * sSc),
    maxWidth: Math.min(width * 0.72, spacing * 2.55 + 2.4),
    maxDepth: depth * 0.43,
    fallbackGroup: daoFallback,
  });

  if (plaqueMat) {
    addPart(g, new THREE.BoxGeometry(3.2, 0.72, 0.14), im.wood, [cx, floorY + Math.min(height - 0.65, 3.85), deityZ + 1.2], [0.14, 0, 0]);
    addPart(g, new THREE.BoxGeometry(2.96, 0.56, 0.16), plaqueMat, [cx, floorY + Math.min(height - 0.65, 3.85), deityZ + 1.22], [0.14, 0, 0]);
  }

  // 3) 玄门长供案（七星长明油灯 + 三足青铜八卦丹鼎 + 灵签筒 + 道藏经匣！）
  const altarZ = cz + depth * 0.03;
  const altarW = Math.min(7.8, Math.max(4.8, width * 0.34));
  addPart(g, new THREE.BoxGeometry(altarW, 0.94, 0.98), im.vermilion, [cx, floorY + 0.47, altarZ]);
  craft.box([altarW - 0.45, 0.70, 0.06], [cx, floorY + 0.48, altarZ + 0.51], 0x255a58); // 翠青道坛桌围
  craft.box([altarW - 0.95, 0.48, 0.07], [cx, floorY + 0.50, altarZ + 0.53], 0xd9a83e); // 鎏金太极云纹绣心
  pushCol(cx, floorY, altarZ, altarW + 0.2, 1.5, 1.15);

  // 中央青铜八卦大丹鼎与清香
  craft.cyl(0.32, 0.26, 0.42, [cx, floorY + 1.15, altarZ], 0x45665d, 10);
  addPart(g, new THREE.TorusGeometry(0.32, 0.035, 6, 16), im.gold, [cx, floorY + 1.36, altarZ], [Math.PI * 0.5, 0, 0]);
  for (const ix of [-0.06, 0, 0.06]) {
    craft.cyl(0.008, 0.008, 0.34, [cx + ix, floorY + 1.50, altarZ], 0x7c5a32, 5);
    addPart(g, new THREE.SphereGeometry(0.018, 6, 6), im.warmGlow, [cx + ix, floorY + 1.68, altarZ]);
  }
  // 北斗七星长明铜灯（一字七盏暖金星火！）
  const starSpan = Math.min(2.4, altarW * 0.36);
  for (let si = -3; si <= 3; si++) {
    if (si === 0) continue;
    const sx = cx + (si / 3) * starSpan;
    addPart(g, new THREE.CylinderGeometry(0.045, 0.09, 0.24, 8), im.gold, [sx, floorY + 1.06, altarZ + 0.14]);
    addPart(g, new THREE.SphereGeometry(0.045, 8, 6), im.warmGlow, [sx, floorY + 1.24, altarZ + 0.14]);
  }
  // 竹制灵签筒与《道德经》经匣
  craft.cyl(0.085, 0.075, 0.32, [cx - 0.85, floorY + 1.10, altarZ - 0.12], 0x8b6236, 10);
  craft.box([0.46, 0.14, 0.30], [cx + 0.88, floorY + 1.02, altarZ - 0.10], 0x265460);

  // 4) 杏黄青罗玄门经幡 + 暖光六角宫灯 + 礼拜蒲团 + 3A 写实道长！
  const bannerOff = Math.min(width * 0.38, 6.2);
  const lanternOff = Math.min(width * 0.26, 4.4);
  const bannerTopY = floorY + Math.min(height - 0.55, 4.1);
  for (const side of [-1, 1]) {
    craft.box([0.52, 0.14, 0.14], [cx + side * bannerOff, bannerTopY, cz - 0.8], 0xd8a83c);
    craft.box([0.46, 2.05, 0.06], [cx + side * bannerOff, bannerTopY - 1.10, cz - 0.8], 0xd8aa42); // 杏黄玄门道幡
    craft.box([0.32, 1.76, 0.08], [cx + side * bannerOff, bannerTopY - 1.10, cz - 0.78], 0x24585c); // 青碧道心
    addInteriorPalaceLantern(g, craft, cx + side * lanternOff, floorY + height - 0.20, cz + depth * 0.16, width >= 22 ? 1.2 : 0.95);
    addInteriorPalaceLantern(g, craft, cx + side * lanternOff, floorY + height - 0.20, cz - depth * 0.16, width >= 22 ? 1.2 : 0.95);
  }
  for (const px of [-1.4, 0, 1.4]) {
    craft.cyl(0.42, 0.46, 0.13, [cx + px, floorY + 0.10, taijiZ + taijiR * 0.78], 0xc9a054, 14);
    craft.cyl(0.34, 0.34, 0.04, [cx + px, floorY + 0.17, taijiZ + taijiR * 0.78], 0x245a5c, 14);
  }
  craft.flush();

  mountInteriorFigure(
    g,
    [cx - Math.min(3.2, width * 0.20), floorY + 0.05, cz + depth * 0.12],
    0.58,
    { role: 'taoist', height: 1.74, face: { preset: 'elder_sage', beard: true }, robeColor: 0x265460, seed: 741 },
    { archetype: 'song-scholar', role: 'scholar', robeColor: 0x255664, tintStrength: 0.88, height: 1.74, pose: 'idle', seed: 741, dnaOverrides: { beardStyle: 2, propType: 'none' } },
  );
  mountInteriorFigure(
    g,
    [cx + Math.min(2.8, width * 0.18), floorY + 0.05, cz + depth * 0.20],
    -2.55,
    { role: 'taoist', height: 1.70, face: { preset: 'scholar_young' }, robeColor: 0x3b6e66, seed: 753 },
    { archetype: 'song-scholar', role: 'scholar', robeColor: 0x366a62, tintStrength: 0.85, height: 1.70, pose: 'idle', seed: 753, dnaOverrides: { beardStyle: 0, propType: 'none' } },
  );

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffd788, width >= 22 ? 32.0 : 22.0, width >= 22 ? 38.0 : 26.0, 1.35);
    pt.position.set(cx, floorY + height - 0.90, cz + 0.25);
    g.add(pt);
  }
  return g;
}

// ============================================================================
// 5. 第一进穿堂殿（大刹「天王殿」/ 道宫「灵官殿」）：南北双敞门穿行 + 居中神龛（弥勒韦陀 / 王灵官）+ 东西护法像！
// ============================================================================
export function furnishTianwangOrLingguanHall(parent, {
  cx = 0,
  floorY = 1.0,
  cz = 0,
  width = 16.0,
  depth = 8.0,
  height = 4.2,
  mode = 'buddhist', // 'buddhist' 天王殿 | 'daoist' 灵官殿
  withPointLight = false,
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
  const g = new THREE.Group();
  g.name = mode === 'daoist' ? 'daoist-lingguan-hall-interior' : 'temple-tianwang-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, `${g.name}-craft`);

  addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, false);

  // 中央精雕神龛（留出宽阔左右穿堂走道供玩家由南门直穿入中院！）
  const isDao = mode === 'daoist';
  const shrineW = Math.min(3.4, width * 0.22);
  addPart(g, new THREE.BoxGeometry(shrineW, 0.72, 1.85), im.marble, [cx, floorY + 0.36, cz]);
  craft.box([shrineW - 0.22, 2.35, 0.16], [cx, floorY + 1.88, cz], isDao ? 0x224c54 : 0x8b241c); // 背屏隔断
  addPart(g, new THREE.BoxGeometry(shrineW + 0.18, 0.16, 0.42), im.gold, [cx, floorY + 3.08, cz]);
  // 南向主尊（大肚笑佛弥勒 / 护法王灵官）
  craft.sphere([0.46, 0.48, 0.40], [cx, floorY + 1.24, cz + 0.42], isDao ? 0x8a281c : 0xd8a83c, 12);
  addPart(g, new THREE.SphereGeometry(0.22, 10, 8), im.gold, [cx, floorY + 1.82, cz + 0.44]);
  addPart(g, new THREE.TorusGeometry(0.45, 0.04, 6, 16), im.gold, [cx, floorY + 1.62, cz + 0.16]);
  // 北向护法（韦陀天将 / 青铜八卦丹鼎）
  craft.cyl(0.26, 0.34, 1.28, [cx, floorY + 1.36, cz - 0.44], isDao ? 0x43665d : 0xcfa03c, 10);
  addPart(g, new THREE.SphereGeometry(0.17, 10, 8), im.gold, [cx, floorY + 2.12, cz - 0.44]);
  pushCol(cx, floorY, cz, shrineW + 0.25, 3.2, 2.05);

  // 东西两厢护法神台（四大天王 / 四大元帅，紧贴东西侧壁！）
  const sideX = width * 0.5 - 1.35;
  const sideZs = depth >= 11 ? [-2.6, 2.6] : [0];
  for (const sx of [-sideX, sideX]) {
    for (const sz of sideZs) {
      addPart(g, new THREE.BoxGeometry(1.55, 0.65, 2.2), im.marble, [cx + sx, floorY + 0.325, cz + sz]);
      craft.cyl(0.32, 0.44, 1.55, [cx + sx, floorY + 1.42, cz + sz], isDao ? 0x265460 : 0x7a2a24, 10);
      addPart(g, new THREE.SphereGeometry(0.22, 10, 8), im.gold, [cx + sx, floorY + 2.38, cz + sz]);
      pushCol(cx + sx, floorY, cz + sz, 1.75, 2.8, 2.35);
    }
  }

  for (const lx of [-width * 0.26, width * 0.26]) {
    addInteriorPalaceLantern(g, craft, cx + lx, floorY + height - 0.18, cz, 0.95);
  }
  craft.flush();

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffcb78, 18.0, 26.0, 1.4);
    pt.position.set(cx, floorY + height - 0.85, cz);
    g.add(pt);
  }
  return g;
}

// ============================================================================
// 6. 第三进后殿可步入重阁（佛寺「藏经阁/观音宝殿」 · 道宫「玉皇宝阁/万寿道藏」！）
// ============================================================================
export function furnishRearSanctumHall(parent, {
  cx = 0,
  floorY = 1.0,
  cz = 0,
  width = 14.4,
  depth = 8.4,
  height = 4.2,
  mode = 'sutra', // 'sutra' 藏经阁/观音 | 'yuhuang' 玉皇宝阁/道藏
  withPointLight = false,
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
  const g = new THREE.Group();
  g.name = mode === 'yuhuang' ? 'daoist-yuhuang-hall-interior' : 'temple-sutra-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, `${g.name}-craft`);

  const isYuhuang = mode === 'yuhuang';
  addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
  craft.box([2.4, 0.03, depth - 1.4], [cx, floorY + 0.055, cz + 0.5], isYuhuang ? 0x24565c : 0x8e241c);
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, true);

  // 北侧主尊（道观后殿供奉 3D PBR「真武大帝 · 荡魔天尊」，佛寺藏经阁供奉 3D PBR「释迦牟尼坐佛」！）
  const deityZ = cz - depth * 0.26;
  const sc = width >= 22 ? 1.28 : 0.98;
  const rearFallback = new THREE.Group();
  rearFallback.name = isYuhuang ? 'daoist-zhenwu-procedural-fallback' : 'temple-sutra-procedural-fallback';
  g.add(rearFallback);
  const rearFallbackCraft = createCraftCollector(rearFallback, `${rearFallback.name}-craft`);
  buildSculptedDaoistDeity(rearFallback, rearFallbackCraft, cx, floorY, deityZ, {
    robeHex: isYuhuang ? 0xc9962c : 0xe4dcd0,
    sashHex: isYuhuang ? 0x9b241e : 0xd8a83c,
    scale: sc,
    emblem: isYuhuang ? 'emperor' : 'pearl',
  });
  rearFallbackCraft.flush();
  pushCol(cx, floorY, deityZ, 2.8 * sc, 3.4 * sc, 2.0 * sc);

  mountSongSculptedStatue(g, {
    key: isYuhuang ? 'zhenwu' : 'shakyamuni-solo',
    pos: [cx, floorY + 0.04, deityZ],
    rotY: 0,
    targetHeight: Math.min(height - 0.48, (isYuhuang ? 3.55 : 3.30) * sc),
    maxWidth: width * 0.54,
    maxDepth: depth * 0.36,
    fallbackGroup: rearFallback,
  });

  // 东西两侧顶天立地北宋雕木经橱书架（《大藏经》/《万寿道藏》满架金卷！）
  const shelfX = width * 0.5 - 1.15;
  const shelfLen = Math.max(4.4, depth - 2.6);
  for (const side of [-1, 1]) {
    const bx = cx + side * shelfX;
    craft.box([0.82, 3.25, shelfLen], [bx, floorY + 1.625, cz - 0.2], 0x452a19);
    for (let row = 0; row < 4; row++) {
      const sy = floorY + 0.55 + row * 0.72;
      craft.box([0.88, 0.07, shelfLen - 0.16], [bx, sy, cz - 0.2], 0x623b24);
      // 满架金色/青碧绫函经卷
      craft.box([0.48, 0.36, shelfLen - 0.55], [bx - side * 0.16, sy + 0.22, cz - 0.2], isYuhuang ? 0x2c6266 : 0xcfa03e);
    }
    pushCol(bx, floorY, cz - 0.2, 1.05, 3.35, shelfLen + 0.15);
  }

  // 供案与暖灯
  const altarZ = cz + depth * 0.06;
  const altarW = Math.min(4.8, width * 0.30);
  addPart(g, new THREE.BoxGeometry(altarW, 0.92, 0.88), im.vermilion, [cx, floorY + 0.46, altarZ]);
  addPart(g, new THREE.CylinderGeometry(0.24, 0.20, 0.34, 10), im.gold, [cx, floorY + 1.09, altarZ]);
  pushCol(cx, floorY, altarZ, altarW + 0.2, 1.4, 1.05);

  for (const side of [-1, 1]) {
    addInteriorPalaceLantern(g, craft, cx + side * Math.min(width * 0.26, 3.6), floorY + height - 0.18, cz + 0.4, 0.95);
  }
  craft.flush();

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffd280, 20.0, 28.0, 1.38);
    pt.position.set(cx, floorY + height - 0.85, cz + 0.2);
    g.add(pt);
  }
  return g;
}

// ============================================================================
// 7. 北宋州县/太学文庙「大成宝殿」博物馆级礼乐精装修（正中至圣先师孔子 + 东配颜子/子思 + 西配曾子/孟子 + 祭孔大礼案 + 雅乐编钟编磬！）
// ============================================================================
export function furnishConfucianDachengHall(parent, {
  cx = 0,
  floorY = 1.15,
  cz = -6.8,
  width = 13.8,
  depth = 8.4,
  height = 4.85,
  plaqueMat = null,
  withPointLight = true,
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
  const g = new THREE.Group();
  g.name = 'confucian-dacheng-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, 'confucian-dacheng-craft');

  // 1) 青石宝砖殿地 + 礼乐绛红织金长毯 + 彩绘井口藻井天花 + 四角内金柱
  addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
  const carpetW = Math.min(3.8, Math.max(2.6, width * 0.22));
  craft.box([carpetW, 0.03, depth - 1.2], [cx, floorY + 0.055, cz + 0.45], 0x86231c);
  craft.box([carpetW + 0.24, 0.025, depth - 1.0], [cx, floorY + 0.05, cz + 0.45], 0xd6a63e);
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, true);

  // 2) 北壁汉白玉礼坛须弥长台（承载正中「至圣先师孔子」+ 东配「复圣颜子/述圣子思」+ 西配「宗圣曾子/亚圣孟子」！）
  const sageZ = cz - depth * 0.28;
  const daisW = Math.min(width - 1.1, 12.6);
  const daisD = Math.min(depth * 0.32, 2.55);
  const daisH = 0.36;
  addPart(g, new THREE.BoxGeometry(daisW, daisH, daisD), im.marble, [cx, floorY + daisH * 0.5, sageZ]);
  craft.box([daisW - 0.24, 0.10, daisD + 0.08], [cx, floorY + daisH - 0.05, sageZ], 0xcfa03e); // 鎏金压边
  // 中央至圣高台（比四配略高 0.16m，突显至圣先师尊位）
  addPart(g, new THREE.BoxGeometry(2.35, 0.16, daisD * 0.92), im.marble, [cx, floorY + daisH + 0.08, sageZ]);
  pushCol(cx, floorY, sageZ, daisW + 0.2, 3.8, daisD + 0.2);

  // 程序化占位五圣（仅作 Node 单测与 200ms 资产下载期回退，3D PBR 神像挂载后即自动卸载！）
  const sageFallback = new THREE.Group();
  sageFallback.name = 'confucian-five-sages-procedural-fallback';
  g.add(sageFallback);
  const fbCraft = createCraftCollector(sageFallback, 'confucian-five-sages-fallback-craft');
  const innerX = Math.min(width * 0.195, 2.70);
  const outerX = Math.min(width * 0.365, 5.05);
  for (const [sx, scH, robeHex] of [
    [0, 2.8, 0xd8d2c4],
    [innerX, 2.1, 0x7c746a],
    [-innerX, 2.1, 0x3b3834],
    [outerX, 2.0, 0xd4cfc2],
    [-outerX, 2.0, 0xb8a890],
  ]) {
    fbCraft.cyl(0.32, 0.44, scH * 0.65, [cx + sx, floorY + daisH + scH * 0.34, sageZ], robeHex, 10);
    fbCraft.sphere([0.20, 0.22, 0.20], [cx + sx, floorY + daisH + scH * 0.78, sageZ], 0xe6d4be, 10);
  }
  fbCraft.flush();

  // 浏览器端挂载五尊博物馆级 3D PBR 文庙圣像（严格遵循北宋「正中孔子、东配颜子子思、西配曾子孟子」正统礼制！）
  const confuciusH = Math.min(height - 0.52, 3.55);
  mountSongSculptedStatue(g, {
    key: 'confucius',
    pos: [cx, floorY + daisH + 0.16, sageZ + 0.05],
    rotY: 0,
    targetHeight: confuciusH,
    maxWidth: innerX * 1.15,
    maxDepth: daisD * 0.92,
    fallbackGroup: sageFallback,
  });
  const sideSageH = Math.min(height - 1.35, 2.32);
  const sideMaxW = Math.min(innerX * 0.80, (outerX - innerX) * 0.86);
  const sideMaxD = daisD * 0.92;
  // 东配（+X，孔子左首）：内位复圣颜子、外位述圣子思
  mountSongSculptedStatue(g, {
    key: 'yanzi',
    pos: [cx + innerX, floorY + daisH, sageZ + 0.06],
    rotY: -0.14,
    targetHeight: sideSageH,
    maxWidth: sideMaxW,
    maxDepth: sideMaxD,
  });
  mountSongSculptedStatue(g, {
    key: 'zisi',
    pos: [cx + outerX, floorY + daisH, sageZ + 0.14],
    rotY: -0.24,
    targetHeight: sideSageH,
    maxWidth: sideMaxW,
    maxDepth: sideMaxD,
  });
  // 西配（-X，孔子右首）：内位宗圣曾子、外位亚圣孟子
  mountSongSculptedStatue(g, {
    key: 'zengzi',
    pos: [cx - innerX, floorY + daisH, sageZ + 0.06],
    rotY: 0.14,
    targetHeight: sideSageH,
    maxWidth: sideMaxW,
    maxDepth: sideMaxD,
  });
  mountSongSculptedStatue(g, {
    key: 'mengzi',
    pos: [cx - outerX, floorY + daisH, sageZ + 0.14],
    rotY: 0.24,
    targetHeight: sideSageH,
    maxWidth: sideMaxW,
    maxDepth: sideMaxD,
  });

  // 殿内正中横匾（高悬至圣先师上方）
  if (plaqueMat) {
    const pqY = floorY + Math.min(height - 0.56, 4.18);
    addPart(g, new THREE.BoxGeometry(3.0, 0.68, 0.14), im.wood, [cx, pqY, sageZ + 1.15], [0.16, 0, 0]);
    addPart(g, new THREE.BoxGeometry(2.76, 0.52, 0.16), plaqueMat, [cx, pqY, sageZ + 1.17], [0.16, 0, 0]);
  }

  // 3) 祭孔朱漆鎏金长供案（青铜三足大礼鼎 + 双红烛 + 青铜礼爵 + 竹简经典 + 拜垫！）
  const altarZ = cz + depth * 0.09;
  const altarW = Math.min(6.4, Math.max(4.4, width * 0.42));
  addPart(g, new THREE.BoxGeometry(altarW, 0.92, 0.94), im.vermilion, [cx, floorY + 0.46, altarZ]);
  craft.box([altarW - 0.42, 0.66, 0.06], [cx, floorY + 0.47, altarZ + 0.49], 0xcfa03e); // 杏黄织金桌围
  craft.box([altarW - 0.92, 0.44, 0.07], [cx, floorY + 0.49, altarZ + 0.51], 0x8a241c); // 礼乐云雷绣心
  pushCol(cx, floorY, altarZ, altarW + 0.2, 1.45, 1.12);
  // 中央青铜方鼎香炉与清香
  craft.box([0.48, 0.36, 0.38], [cx, floorY + 1.12, altarZ], 0x4b6358);
  addPart(g, new THREE.BoxGeometry(0.54, 0.05, 0.44), im.gold, [cx, floorY + 1.32, altarZ]);
  for (const ix of [-0.06, 0, 0.06]) {
    craft.cyl(0.008, 0.008, 0.32, [cx + ix, floorY + 1.48, altarZ], 0x7c5a32, 5);
    addPart(g, new THREE.SphereGeometry(0.018, 6, 6), im.warmGlow, [cx + ix, floorY + 1.65, altarZ]);
  }
  const candleOff = Math.min(2.15, altarW * 0.34);
  for (const sx of [-candleOff, candleOff]) {
    addPart(g, new THREE.CylinderGeometry(0.06, 0.13, 0.34, 10), im.gold, [cx + sx, floorY + 1.09, altarZ]);
    craft.cyl(0.05, 0.05, 0.38, [cx + sx, floorY + 1.43, altarZ], 0xc8241e, 8);
    addPart(g, new THREE.SphereGeometry(0.048, 8, 8), im.warmGlow, [cx + sx, floorY + 1.66, altarZ]);
    // 青铜礼爵酒樽与经匣
    craft.cyl(0.08, 0.055, 0.22, [cx + sx * 0.52, floorY + 1.04, altarZ + 0.08], 0x526b60, 8);
  }
  // 祭拜蒲团
  const cushionZ = altarZ + 1.38;
  for (const px of [-1.25, 0, 1.25]) {
    craft.cyl(0.40, 0.44, 0.12, [cx + px, floorY + 0.10, cushionZ], 0xc49c54, 14);
    craft.cyl(0.32, 0.32, 0.04, [cx + px, floorY + 0.17, cushionZ], 0x8e241c, 14);
  }

  // 4) 宋代大晟雅乐：西设青铜「编钟架」、东设青玉「编磬架」（正统祭孔礼乐标志陈设！）+ 4 盏暖光宫灯
  const musicX = Math.min(width * 0.41, 5.45);
  const musicZ = cz + depth * 0.12;
  for (const side of [-1, 1]) {
    const mx = cx + side * musicX;
    craft.box([0.24, 2.05, 1.75], [mx, floorY + 1.025, musicZ], 0x5d231a); // 朱漆雕木乐架
    craft.box([0.36, 0.18, 1.95], [mx, floorY + 2.06, musicZ], 0xd4a43e); // 鎏金架顶
    craft.box([0.48, 0.16, 1.98], [mx, floorY + 0.08, musicZ], 0x3b2416); // 架座
    for (let bi = -2; bi <= 2; bi++) {
      const bz = musicZ + bi * 0.30;
      if (side < 0) {
        // 西侧青铜编钟（上下两层）
        craft.cyl(0.06, 0.095, 0.32, [mx, floorY + 1.56, bz], 0x546e60, 8);
        craft.cyl(0.075, 0.115, 0.38, [mx, floorY + 0.92, bz], 0x4b6456, 8);
      } else {
        // 东侧青玉编磬
        craft.box([0.04, 0.22, 0.22], [mx, floorY + 1.54, bz], 0x7da49a, [0.35, 0, 0]);
        craft.box([0.04, 0.26, 0.24], [mx, floorY + 0.94, bz], 0x6c948a, [0.35, 0, 0]);
      }
    }
    pushCol(mx, floorY, musicZ, 0.65, 2.2, 2.05);
  }

  for (const lx of [-width * 0.24, width * 0.24]) {
    for (const lz of [cz - depth * 0.12, cz + depth * 0.20]) {
      addInteriorPalaceLantern(g, craft, cx + lx, floorY + height - 0.18, lz, 0.95);
    }
  }
  craft.flush();

  // 殿侧肃立侍礼儒生
  mountInteriorFigure(
    g,
    [cx - Math.min(3.35, width * 0.24), floorY + 0.05, cz + depth * 0.16],
    0.65,
    { role: 'scholar', height: 1.74, face: { preset: 'scholar_young' }, seed: 781 },
    { archetype: 'song-scholar', role: 'scholar', robeColor: 0x3c5f68, tintStrength: 0.85, height: 1.74, pose: 'idle', seed: 781, dnaOverrides: { beardStyle: 0, propType: 'none' } },
  );

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffd68c, 26.0, 32.0, 1.35);
    pt.position.set(cx, floorY + height - 0.92, cz + 0.35);
    g.add(pt);
  }
  return g;
}

// ============================================================================
// 8. 汴梁 · 大宋教坊司「宣徽梨園正殿」博物馆级皇家演乐正堂室内精装修
//    - 程序化绢本金碧工笔《霓裳牡丹瑞鹤图》七扇曲折大屏风 + 《大宋雅乐图》丝绸立轴壁画（彻底告别几何圆球假屏风与大白墙！）
//    - 朱漆雕花飞罩隔断（一殿三区：中厅御览正堂 + 西厢丝竹藏谱雅室 + 东厢赏乐御宴茶阁）
//    - 镂空木架大晟青铜编钟/青玉编磬、双座朱漆建鼓、博古乐器曲谱架、六席御宴琴案、十二盏暖光宫灯
//    - 8 名 Blender 5.2 3A 精雕真骨骼活态人物（教坊使、霓裳领舞、弹筝/琵琶乐伎、赏乐文士、宣徽侍女）！
// ============================================================================
let cachedJiaofangArtMats = null;
function getJiaofangArtMaterials() {
  if (cachedJiaofangArtMats) return cachedJiaofangArtMats;
  const makeCanvasMat = (w, h, drawFn, fallbackHex) => {
    if (typeof document === 'undefined') {
      return new THREE.MeshStandardMaterial({ color: fallbackHex, roughness: 0.62, metalness: 0.08 });
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.56, metalness: 0.12 });
  };

  // ① 七扇大屏风绢本金碧青绿工笔《霓裳牡丹瑞鹤图》
  const screenMat = makeCanvasMat(1024, 512, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#c9a66b');
    bg.addColorStop(0.35, '#dfc48b');
    bg.addColorStop(0.75, '#ceb178');
    bg.addColorStop(1, '#9d7f4f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // 柔和绢丝经纬底纹
    ctx.strokeStyle = 'rgba(120,86,40,0.08)';
    for (let x = 0; x < w; x += 6) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // 青绿叠嶂远山（宋画《千里江山》金碧青绿设色）
    const drawPeak = (cx, baseY, rx, ry, col1, col2) => {
      const g = ctx.createLinearGradient(cx, baseY - ry, cx, baseY);
      g.addColorStop(0, col1);
      g.addColorStop(1, col2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - rx, baseY);
      ctx.quadraticCurveTo(cx - rx * 0.45, baseY - ry * 0.88, cx, baseY - ry);
      ctx.quadraticCurveTo(cx + rx * 0.45, baseY - ry * 0.85, cx + rx, baseY);
      ctx.closePath();
      ctx.fill();
    };
    drawPeak(190, 415, 220, 210, '#2a5f58', '#6b8e78');
    drawPeak(460, 420, 250, 265, '#1f4f56', '#4d7c70');
    drawPeak(740, 415, 240, 225, '#2b6156', '#698a74');
    drawPeak(910, 425, 190, 175, '#366959', '#7b9478');
    // 金线瑞云缭绕山腰
    ctx.fillStyle = 'rgba(248,236,204,0.52)';
    ctx.strokeStyle = 'rgba(198,154,68,0.65)';
    ctx.lineWidth = 2;
    for (const [cx, cy, r] of [[150, 250, 46], [340, 200, 56], [620, 215, 52], [840, 245, 44], [500, 315, 64]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.9, r * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // 碧水金波与前景盛放工笔牡丹丛
    const wg = ctx.createLinearGradient(0, 395, 0, h);
    wg.addColorStop(0, '#5a8880');
    wg.addColorStop(1, '#365855');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 395, w, h - 395);
    const drawPeony = (px, py, rad, outerCol, innerCol) => {
      // 翠绿叶簇
      ctx.fillStyle = '#2d5c3b';
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.ellipse(px + Math.cos(a) * rad * 1.15, py + Math.sin(a) * rad * 0.95, rad * 0.65, rad * 0.28, a, 0, Math.PI * 2);
        ctx.fill();
      }
      // 重瓣牡丹
      for (let ring = 0; ring < 3; ring++) {
        const petals = 8 - ring * 2;
        const rr = rad * (1.0 - ring * 0.26);
        ctx.fillStyle = ring === 0 ? outerCol : (ring === 1 ? innerCol : '#f6d268');
        for (let p = 0; p < petals; p++) {
          const a = (p / petals) * Math.PI * 2 + ring * 0.4;
          ctx.beginPath();
          ctx.arc(px + Math.cos(a) * rr * 0.46, py + Math.sin(a) * rr * 0.42, rr * 0.44, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    drawPeony(150, 418, 44, '#a62432', '#dc6a7a');
    drawPeony(265, 442, 34, '#c44b5e', '#f2b0b8');
    drawPeony(512, 428, 50, '#9d202e', '#e27482');
    drawPeony(760, 440, 36, '#c44b5e', '#f4b8c0');
    drawPeony(880, 418, 44, '#a62432', '#dc6a7a');
    // 天际飞翔丹顶瑞鹤（致敬宋徽宗《瑞鹤图》！）
    const drawCrane = (cx, cy, s) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(s, s);
      ctx.fillStyle = '#faf5e8';
      ctx.beginPath();
      ctx.moveTo(-42, -8); ctx.quadraticCurveTo(-14, -28, 0, -4); ctx.quadraticCurveTo(16, -26, 44, -10);
      ctx.quadraticCurveTo(18, 4, 0, 8); ctx.quadraticCurveTo(-18, 4, -42, -8);
      ctx.fill();
      ctx.fillStyle = '#1f2326';
      ctx.fillRect(-40, -10, 12, 5);
      ctx.fillRect(28, -12, 12, 5);
      ctx.fillStyle = '#c82824';
      ctx.beginPath(); ctx.arc(16, -10, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    drawCrane(310, 120, 0.95);
    drawCrane(515, 92, 1.15);
    drawCrane(700, 132, 0.92);
    // 屏风回纹鎏金镶边与七扇竖向框线
    ctx.strokeStyle = '#7c4d1e';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.strokeStyle = '#d8a642';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    for (let i = 1; i < 7; i++) {
      const px = (i / 7) * w;
      ctx.strokeStyle = 'rgba(72,38,16,0.65)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(px, 16); ctx.lineTo(px, h - 16); ctx.stroke();
    }
  }, 0xc8a464);

  // ② 殿壁宋画立轴丝绸挂画（水墨青绿花鸟/雅乐诗意图 + 绫裱边框 + 宣徽院朱印）
  const scrollMat = makeCanvasMat(512, 768, (ctx, w, h) => {
    ctx.fillStyle = '#b99c6d'; // 绫裱外框
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e5d4ae'; // 绢本画心
    ctx.fillRect(42, 66, w - 84, h - 132);
    ctx.strokeStyle = '#7c5324';
    ctx.lineWidth = 4;
    ctx.strokeRect(42, 66, w - 84, h - 132);
    // 远山淡墨云气
    ctx.fillStyle = 'rgba(66,104,96,0.52)';
    ctx.beginPath();
    ctx.moveTo(46, 520);
    ctx.quadraticCurveTo(160, 320, 270, 410);
    ctx.quadraticCurveTo(370, 270, w - 46, 460);
    ctx.lineTo(w - 46, 630); ctx.lineTo(46, 630); ctx.closePath();
    ctx.fill();
    // 虬曲红梅与翠竹枝影
    ctx.strokeStyle = '#3b2b1e';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(78, 660); ctx.quadraticCurveTo(170, 480, 340, 310); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(190, 460); ctx.quadraticCurveTo(280, 440, 395, 395); ctx.stroke();
    ctx.fillStyle = '#c43a4c';
    for (const [bx, by, r] of [[240, 390, 12], [278, 352, 14], [326, 320, 11], [358, 398, 13], [310, 428, 10], [202, 438, 11]]) {
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill();
    }
    // 右上竖排题跋与朱红印章
    ctx.fillStyle = '#332820';
    ctx.font = 'bold 26px serif';
    const poem = ['霓', '裳', '羽', '衣', '大', '宋', '雅', '樂'];
    poem.forEach((ch, idx) => ctx.fillText(ch, 405, 130 + idx * 34));
    ctx.fillStyle = '#b4241e';
    ctx.fillRect(403, 418, 28, 28);
  }, 0xdccaa2);

  cachedJiaofangArtMats = { screenMat, scrollMat };
  return cachedJiaofangArtMats;
}

/** 雕造北宋「金漆凤首竖箜篌」（曲首金凤、琴弦排柱、朱漆底座，教坊丝竹标志器乐！） */
function addPhoenixKonghouHarp(parent, craft, im, x, floorY, z, rotY = 0) {
  const grp = new THREE.Group();
  grp.position.set(x, floorY, z);
  grp.rotation.y = rotY;
  parent.add(grp);
  const sub = createCraftCollector(grp, 'jiaofang-konghou-craft');
  sub.box([0.52, 0.14, 1.05], [0, 0.08, 0], 0x4b2416);
  sub.box([0.36, 0.10, 0.88], [0, 0.18, 0], 0xd8a63c);
  // 弧形共鸣箱与金柱
  sub.cyl(0.055, 0.085, 1.88, [0, 1.12, -0.32], 0x7c221b, 8, [0.14, 0, 0]);
  sub.cyl(0.036, 0.048, 1.62, [0, 1.02, 0.34], 0xd8a83e, 8, [-0.18, 0, 0]);
  // 顶端凤首曲颈
  sub.box([0.08, 0.16, 0.82], [0, 1.98, -0.02], 0xdfb044, [0.16, 0, 0]);
  sub.sphere([0.11, 0.14, 0.15], [0, 2.12, -0.38], 0xe8bc4c, 10); // 金凤昂首
  // 8 根琴弦
  for (let si = 0; si < 8; si++) {
    const t = si / 7;
    const sz = THREE.MathUtils.lerp(-0.22, 0.24, t);
    const sh = THREE.MathUtils.lerp(1.76, 1.48, t);
    sub.cyl(0.005, 0.005, sh, [0, 0.22 + sh * 0.5, sz], 0xf2df9e, 5);
  }
  sub.flush();
}

export function furnishJiaofangMusicHall(parent, {
  cx = 0,
  floorY = 2.2,
  cz = 0,
  width = 46.0,
  depth = 17.6,
  height = 6.8,
  plaqueMat = null,
  withPointLight = true,
  colliders = null,
  colliderTransform = null,
} = {}) {
  const im = getSongInteriorMaterials();
  const art = getJiaofangArtMaterials();
  const pushCol = makeInteriorColliderHelper(colliders, colliderTransform);
  const g = new THREE.Group();
  g.name = 'jiaofang-music-hall-interior';
  parent.add(g);
  const craft = createCraftCollector(g, 'jiaofang-music-hall-craft');

  const halfW = width * 0.5;
  const halfD = depth * 0.5;

  // 1) 温润花梨拼花殿地 + 湖碧织金团花观乐地毯（严守垂直分层零闪烁，彻底移除衙门式中轴红公堂长毯！）+ 彩绘藻井天花
  addPart(g, new THREE.BoxGeometry(width - 0.5, 0.08, depth - 0.5), im.cedar, [cx, floorY + 0.04, cz]);
  craft.cyl(3.65, 3.65, 0.018, [cx, floorY + 0.098, cz + 3.25], 0xd8aa46, 28);
  craft.cyl(3.40, 3.40, 0.018, [cx, floorY + 0.114, cz + 3.25], 0x2d6860, 28);
  craft.cyl(1.85, 1.85, 0.014, [cx, floorY + 0.128, cz + 3.25], 0xc9963a, 24);
  craft.cyl(1.68, 1.68, 0.014, [cx, floorY + 0.140, cz + 3.25], 0x8f2228, 24);
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, true);

  // 2) 四壁精装宋式木构护墙板（朱漆嵌金裙墙 + 青绿彩画额枋 + 丝绸挂轴 + 两翼名琴乐器博古架）
  const dadoH = 1.62;
  craft.box([width - 0.4, dadoH, 0.20], [cx, floorY + dadoH * 0.5, cz - halfD + 0.18], 0x6c241b);
  craft.box([width - 0.4, 0.14, 0.28], [cx, floorY + dadoH + 0.05, cz - halfD + 0.20], 0xd4a23e);
  craft.box([width - 0.4, 0.48, 0.24], [cx, floorY + height - 0.52, cz - halfD + 0.20], 0x2d5e52);
  for (const side of [-1, 1]) {
    const wx = cx + side * (halfW - 0.18);
    craft.box([0.20, dadoH, depth - 0.4], [wx, floorY + dadoH * 0.5, cz], 0x6c241b);
    craft.box([0.28, 0.14, depth - 0.4], [wx, floorY + dadoH + 0.05, cz], 0xd4a23e);
    craft.box([0.24, 0.48, depth - 0.4], [wx, floorY + height - 0.52, cz], 0x2d5e52);
    for (const sz of [cz - 3.6, cz + 2.8]) {
      craft.box([0.14, 3.35, 2.25], [wx - side * 0.10, floorY + 3.65, sz], 0x3b2214);
      addPart(g, new THREE.BoxGeometry(0.08, 3.05, 1.96), art.scrollMat, [wx - side * 0.16, floorY + 3.65, sz]);
    }
    // 东西博古乐器曲谱大书架（四层敞开红木架，陈列曲谱、汝瓷花瓶与怀抱琵琶）
    const cabX = cx + side * (halfW - 0.72);
    craft.box([0.85, 0.36, 5.2], [cabX, floorY + 0.22, cz - 0.4], 0x3d2314);
    craft.box([0.92, 0.16, 5.4], [cabX, floorY + 3.25, cz - 0.4], 0x522e1b);
    for (const pz of [-2.9, -1.0, 0.9, 2.2]) {
      craft.box([0.80, 3.15, 0.12], [cabX, floorY + 1.68, cz + pz - 0.4], 0x4b2a18);
    }
    for (let sh = 0; sh < 3; sh++) {
      const sy = floorY + 0.62 + sh * 0.88;
      craft.box([0.80, 0.08, 5.0], [cabX, sy, cz - 0.4], 0x663b22);
      for (let bi = 0; bi < 4; bi++) {
        const bz = cz - 2.2 + bi * 1.15;
        if ((sh + bi) % 2 === 0) {
          craft.box([0.42, 0.22, 0.62], [cabX - side * 0.06, sy + 0.15, bz], 0x2a4f66);
          craft.box([0.38, 0.06, 0.56], [cabX - side * 0.06, sy + 0.28, bz], 0xe8d9b4);
        } else {
          craft.cyl(0.11, 0.18, 0.42, [cabX - side * 0.06, sy + 0.24, bz], 0x7daea4, 10);
          craft.sphere([0.15, 0.14, 0.15], [cabX - side * 0.06, sy + 0.52, bz], 0xd9566e, 8);
        }
      }
    }
    pushCol(cabX, floorY, cz - 0.4, 1.05, 3.4, 5.4);
  }
  for (const bx of [-17.6, -12.6, 12.6, 17.6]) {
    craft.box([2.55, 3.55, 0.16], [cx + bx, floorY + 3.72, cz - halfD + 0.24], 0x3b2214);
    addPart(g, new THREE.BoxGeometry(2.26, 3.22, 0.10), art.scrollMat, [cx + bx, floorY + 3.72, cz - halfD + 0.30]);
  }

  // 3) 朱漆内柱与东西「透空海棠镂花月洞门罩」（视线通透，令两厢雅阁赏乐席浑然一体！）
  for (const px of [-15.8, -10.4, 10.4, 15.8]) {
    for (const pz of [cz - 4.4, cz + 4.0]) {
      addPart(g, new THREE.CylinderGeometry(0.28, 0.32, height - 0.14, 10), im.vermilion, [cx + px, floorY + height * 0.5, pz]);
      addPart(g, new THREE.CylinderGeometry(0.44, 0.50, 0.28, 10), im.marble, [cx + px, floorY + 0.14, pz]);
      addPart(g, new THREE.CylinderGeometry(0.36, 0.30, 0.34, 10), im.gold, [cx + px, floorY + height - 0.55, pz]);
      craft.box([0.96, 0.24, 0.96], [cx + px, floorY + height - 0.30, pz], 0x2d5e52);
      craft.box([1.18, 0.14, 0.36], [cx + px, floorY + height - 0.44, pz], 0xd4a23c);
      craft.box([0.36, 0.14, 1.18], [cx + px, floorY + height - 0.44, pz], 0xd4a23c);
      pushCol(cx + px, floorY, pz, 0.82, height, 0.82);
    }
  }
  for (const side of [-1, 1]) {
    const fx = cx + side * 10.4;
    craft.box([0.22, 1.05, 8.4], [fx, floorY + height - 0.92, cz - 0.2], 0x76231a);
    craft.box([0.28, 0.12, 8.6], [fx, floorY + height - 1.46, cz - 0.2], 0xd8a640);
    for (const lz of [-3.4, -1.7, 0, 1.7, 3.0]) {
      craft.box([0.14, 0.90, 0.10], [fx, floorY + height - 0.92, cz + lz], 0xc99636);
    }
    for (const sz of [cz - 4.0, cz + 3.6]) {
      craft.box([0.18, 4.2, 0.58], [fx, floorY + 2.7, sz], 0x9b242a);
      craft.box([0.22, 0.16, 0.62], [fx, floorY + 0.65, sz], 0xd9a63e);
    }
  }

  // 4) 核心改造：彻底告别衙门高背椅公案！正北打造重幔华美「梨園丝竹演乐大歌臺」（半月高台 + 垂花帷幕 + 《霓裳牡丹瑞鹤图》大画幕 + 七音部伴奏 + 舞姬！）
  const stageZ = cz - 4.65;
  const stageW = 16.8;
  const stageD = 7.4;
  const stageTopY = floorY + 0.68;
  // 台基主体与镶金缘饰（严格无公案、无太师椅、无仪仗扇！）
  craft.box([stageW, 0.62, stageD], [cx, floorY + 0.31, stageZ], 0x5c2419);
  craft.box([stageW + 0.36, 0.09, stageD + 0.36], [cx, floorY + 0.64, stageZ], 0xd8a63c);
  // 歌台中央织金牡丹圆舞毯（清晰分层防 Z-fighting）
  craft.cyl(3.45, 3.45, 0.020, [cx, stageTopY + 0.015, stageZ + 0.95], 0xdba940, 32);
  craft.cyl(3.22, 3.22, 0.020, [cx, stageTopY + 0.032, stageZ + 0.95], 0x9e232a, 32);
  craft.cyl(1.72, 1.72, 0.016, [cx, stageTopY + 0.046, stageZ + 0.95], 0xdfad46, 24);
  craft.cyl(1.54, 1.54, 0.016, [cx, stageTopY + 0.060, stageZ + 0.95], 0x8a1e24, 24);
  // 台前三阶雕栏舞梯（仅占中央 4.6m）
  craft.box([4.8, 0.22, 0.95], [cx, floorY + 0.11, stageZ + stageD * 0.5 + 0.42], 0x7b241d);
  craft.box([4.4, 0.42, 0.48], [cx, floorY + 0.21, stageZ + stageD * 0.5 + 0.20], 0x962924);
  // 歌台东西两侧寻杖矮护栏 + 前隅青瓷牡丹台花尊（正中阔敞无遮挡）
  for (const side of [-1, 1]) {
    craft.box([0.18, 0.62, stageD - 0.6], [cx + side * (stageW * 0.5 - 0.18), stageTopY + 0.32, stageZ], 0x7b221a);
    craft.box([0.24, 0.10, stageD - 0.5], [cx + side * (stageW * 0.5 - 0.18), stageTopY + 0.66, stageZ], 0xd9a840);
    craft.box([3.2, 0.62, 0.18], [cx + side * 6.5, stageTopY + 0.32, stageZ + stageD * 0.5 - 0.16], 0x7b221a);
    craft.box([3.3, 0.10, 0.22], [cx + side * 6.5, stageTopY + 0.66, stageZ + stageD * 0.5 - 0.16], 0xd9a840);
    // 歌台前角青瓷牡丹插瓶
    const vx = cx + side * 4.9;
    const vz = stageZ + stageD * 0.5 - 0.38;
    craft.cyl(0.18, 0.24, 0.52, [vx, stageTopY + 0.26, vz], 0x74a69c, 10);
    craft.sphere([0.24, 0.18, 0.24], [vx, stageTopY + 0.60, vz], 0xd8526e, 10);
    craft.sphere([0.16, 0.14, 0.16], [vx + side * 0.10, stageTopY + 0.68, vz + 0.08], 0xf092a2, 8);
  }
  pushCol(cx, floorY, stageZ, stageW + 0.3, 0.72, stageD + 0.3);

  // 戏台前列「绯红碧玉抱柱绣金垂幔」+ 舞台地灯（柔和环抱台柱外侧，绝不生硬遮挡两侧建鼓鼓手！）
  const curtainZ = stageZ + stageD * 0.5 - 0.32;
  for (const side of [-1, 1]) {
    // 戏台朱漆台柱（x = ±7.85 & ±5.45，正中台口宏敞通透！）
    for (const colX of [side * 7.85, side * 5.45]) {
      addPart(g, new THREE.CylinderGeometry(0.22, 0.26, height - 0.8, 10), im.vermilion, [cx + colX, floorY + (height - 0.6) * 0.5, curtainZ]);
      addPart(g, new THREE.CylinderGeometry(0.34, 0.38, 0.22, 10), im.marble, [cx + colX, stageTopY + 0.11, curtainZ]);
      addPart(g, new THREE.CylinderGeometry(0.30, 0.24, 0.28, 10), im.gold, [cx + colX, floorY + height - 0.72, curtainZ]);
    }
    // 贴合台外立柱的自然弧面束腰彩绸帷幔（上宽下束于束金绶环再自然下垂，告别硬斜木板感且绝不挡住鼓手！）
    const drX = cx + side * 7.85;
    craft.cyl(0.54, 0.30, 2.35, [drX - side * 0.22, floorY + 3.95, curtainZ + 0.06], 0xa4202c, 12);
    craft.cyl(0.32, 0.32, 0.14, [drX - side * 0.18, floorY + 2.74, curtainZ + 0.08], 0xdca83e, 12); // 金绶束帘环
    craft.cyl(0.30, 0.46, 1.95, [drX - side * 0.12, floorY + 1.72, curtainZ + 0.06], 0x8f1e28, 12);
    craft.cyl(0.36, 0.24, 2.85, [cx + side * 5.45, floorY + 3.85, curtainZ + 0.08], 0x2a665c, 10);
    // 歌台前沿暖光地灯三盏
    for (const flx of [1.4, 3.0]) {
      const lx = cx + side * flx;
      craft.cyl(0.14, 0.18, 0.12, [lx, stageTopY + 0.06, curtainZ - 0.08], 0x3b2214, 8);
      addPart(g, new THREE.SphereGeometry(0.10, 8, 6), im.warmGlow, [lx, stageTopY + 0.17, curtainZ - 0.08]);
    }
  }
  // 戏台顶额横挑「绣金垂花幔眉」+ 「大曲霓裳」红金御匾
  craft.box([16.4, 0.62, 0.24], [cx, floorY + height - 0.92, curtainZ + 0.06], 0x9b222a);
  craft.box([16.6, 0.14, 0.28], [cx, floorY + height - 1.24, curtainZ + 0.08], 0xdba83e);
  for (let si = -6; si <= 6; si++) {
    craft.cyl(0.48, 0.48, 0.12, [cx + si * 1.22, floorY + height - 1.28, curtainZ + 0.10], si % 2 === 0 ? 0xa8262e : 0x2d685e, 10, [Math.PI * 0.5, 0, 0]);
  }
  if (plaqueMat) {
    addPart(g, new THREE.BoxGeometry(4.1, 0.96, 0.16), im.wood, [cx, floorY + height - 1.56, curtainZ + 0.22], [0.10, 0, 0]);
    addPart(g, new THREE.BoxGeometry(3.80, 0.76, 0.18), plaqueMat, [cx, floorY + height - 1.56, curtainZ + 0.24], [0.10, 0, 0]);
  }

  // 舞台后景：整幅曲折《霓裳牡丹瑞鹤图》大画幕（纯粹诗意山水画幕，前方绝无公案或宝座！）
  const scrZ = stageZ - stageD * 0.5 + 0.55;
  craft.box([8.4, 0.24, 0.40], [cx, stageTopY + 0.12, scrZ], 0x3b2214);
  craft.box([8.2, 3.85, 0.16], [cx, stageTopY + 2.16, scrZ], 0x452616);
  addPart(g, new THREE.BoxGeometry(7.84, 3.48, 0.08), art.screenMat, [cx, stageTopY + 2.16, scrZ + 0.10]);
  addPart(g, new THREE.BoxGeometry(8.4, 0.16, 0.24), im.gold, [cx, stageTopY + 4.14, scrZ]);
  for (const sx of [-1, 1]) {
    const wingX = cx + sx * 4.92;
    const wingRot = -sx * 0.36;
    craft.box([2.05, 3.55, 0.14], [wingX, stageTopY + 2.02, scrZ + 0.36], 0x452616, [0, wingRot, 0]);
    addPart(g, new THREE.BoxGeometry(1.82, 3.22, 0.08), art.scrollMat, [wingX - sx * 0.04, stageTopY + 2.02, scrZ + 0.42], [0, wingRot, 0]);
  }

  // 5) 舞台之上半月「大晟丝竹九奏乐阵」：编钟 + 编磬 + 十三弦古筝案 + 金漆凤首竖箜篌 + 双座朱漆建鼓！
  // (a) 左/右斜向编钟架 & 编磬架（摆于台后两翼呈半圆形环抱舞池！）
  for (const side of [-1, 1]) {
    const rx = cx + side * 5.65;
    const rz = stageZ - 1.15;
    const rRot = -side * 0.36;
    const rGrp = new THREE.Group();
    rGrp.position.set(rx, stageTopY, rz);
    rGrp.rotation.y = rRot;
    g.add(rGrp);
    const rCraft = createCraftCollector(rGrp, `jiaofang-stage-chime-${side}`);
    rCraft.box([0.56, 0.18, 3.1], [0, 0.10, 0], 0x3b2416);
    rCraft.box([0.46, 0.18, 3.25], [0, 2.52, 0], 0xd9a63c);
    rCraft.box([0.18, 0.14, 2.85], [0, 1.52, 0], 0x7b281c);
    for (const endZ of [-1.38, 1.38]) rCraft.box([0.24, 2.38, 0.22], [0, 1.32, endZ], 0x6d2218);
    for (let bi = -2; bi <= 2; bi++) {
      const bz = bi * 0.48;
      if (side < 0) {
        rCraft.cyl(0.075, 0.125, 0.42, [0, 2.08, bz], 0x526f60, 8);
        rCraft.cyl(0.095, 0.155, 0.50, [0, 1.08, bz], 0x466153, 8);
      } else {
        rCraft.box([0.07, 0.28, 0.28], [0, 2.08, bz], 0x7da79b, [0.35, 0, 0]);
        rCraft.box([0.07, 0.34, 0.32], [0, 1.08, bz], 0x6a9388, [0.35, 0, 0]);
      }
    }
    rCraft.flush();

    // 台角「建鼓」（朱漆镂金华盖大鼓，内收至 x = ±6.75 清朗入镜！）
    const dgx = cx + side * 6.75;
    const dgz = stageZ + 0.95;
    craft.box([1.25, 0.20, 1.25], [dgx, stageTopY + 0.10, dgz], 0x452616);
    craft.cyl(0.075, 0.09, 2.55, [dgx, stageTopY + 1.32, dgz], 0x7a241b, 8);
    craft.cyl(0.58, 0.58, 0.78, [dgx, stageTopY + 1.34, dgz], 0xa62c24, 14, [0, 0, Math.PI * 0.5]);
    craft.cyl(0.52, 0.52, 0.82, [dgx, stageTopY + 1.34, dgz], 0xe8dcbe, 14, [0, 0, Math.PI * 0.5]);
    craft.cyl(0.38, 0.72, 0.28, [dgx, stageTopY + 2.62, dgz], 0xd8a63c, 10);
  }

  // (b) 舞台左侧十三弦古筝琴案 + 右侧金漆凤首竖箜篌
  const zitherX = cx - 2.95, zitherZ = stageZ - 1.35;
  craft.box([1.85, 0.11, 0.62], [zitherX, stageTopY + 0.82, zitherZ + 0.68], 0x5c321d, [0, 0.18, 0]);
  craft.box([1.56, 0.05, 0.36], [zitherX, stageTopY + 0.90, zitherZ + 0.68], 0xd8a142, [0, 0.18, 0]);
  for (const lx of [-0.72, 0.72]) {
    craft.box([0.11, 0.78, 0.52], [zitherX + Math.cos(0.18) * lx, stageTopY + 0.41, zitherZ + 0.68 - Math.sin(0.18) * lx], 0x452515, [0, 0.18, 0]);
  }
  addPhoenixKonghouHarp(g, craft, im, cx + 3.05, stageTopY, stageZ - 1.15, -0.32);

  // 6) 堂下前景与中景「韩熙载夜宴图 · 观舞赏乐茶座群」（4 席八仙茶宴 & 锦榻围案 + 两厢琴谱雅座，推门即见雅客听曲赏舞！）
  const salonSpots = [
    { x: cx - 5.2, z: cz + 1.85, rotY: 0.32 },
    { x: cx + 5.2, z: cz + 1.85, rotY: -0.32 },
    { x: cx - 5.8, z: cz + 5.15, rotY: 0.24 },
    { x: cx + 5.8, z: cz + 5.15, rotY: -0.24 },
    { x: cx - 15.2, z: cz + 1.4, rotY: 0.42 },
    { x: cx + 15.2, z: cz + 1.4, rotY: -0.42 },
  ];
  for (const sp of salonSpots) {
    const tGrp = new THREE.Group();
    tGrp.position.set(sp.x, floorY, sp.z);
    tGrp.rotation.y = sp.rotY;
    g.add(tGrp);
    const tc = createCraftCollector(tGrp, 'jiaofang-banquet-salon');
    // 朱漆八仙茶宴方桌
    addPart(tGrp, new THREE.BoxGeometry(1.74, 0.10, 1.74), im.vermilion, [0, 0.86, 0]);
    tc.box([1.58, 0.16, 1.58], [0, 0.74, 0], 0x462917);
    for (const lx of [-0.70, 0.70]) for (const lz of [-0.70, 0.70]) {
      addPart(tGrp, new THREE.BoxGeometry(0.10, 0.80, 0.10), im.wood, [lx, 0.42, lz]);
    }
    // 汝窑青瓷执壶 + 荷叶果盘 + 仙桃青梅 + 四面酒盏
    tc.cyl(0.06, 0.11, 0.26, [-0.20, 1.04, -0.10], 0x82b6ad, 10);
    tc.cyl(0.24, 0.18, 0.07, [0.22, 0.94, 0.16], 0x9e2820, 10);
    tc.sphere([0.07, 0.06, 0.07], [0.18, 1.01, 0.12], 0xe87b64, 8);
    tc.sphere([0.06, 0.06, 0.06], [0.28, 1.01, 0.20], 0x72a256, 8);
    for (const [cx0, cz0] of [[-0.42, 0.35], [0.42, -0.35], [-0.42, -0.35], [0.42, 0.35]]) {
      tc.cyl(0.05, 0.035, 0.075, [cx0, 0.94, cz0], 0x99c6be, 8);
    }
    // 四面雕花绣墩锦凳
    for (const [sx0, sz0] of [[0, 1.18], [0, -1.18], [1.18, 0], [-1.18, 0]]) {
      tc.cyl(0.26, 0.24, 0.48, [sx0, 0.26, sz0], 0x4b2c1a, 10);
      tc.cyl(0.24, 0.24, 0.06, [sx0, 0.52, sz0], 0xb23430, 10);
    }
    tc.flush();
    pushCol(sp.x, floorY, sp.z, 2.25, 1.1, 2.25);
  }

  // 两厢试音抚筝琴案 + 曲谱架 + 落地六角暖光宫灯架
  for (const side of [-1, 1]) {
    const zx = cx + side * 14.2, zz = cz - 2.6;
    craft.box([1.05, 0.12, 2.35], [zx, floorY + 0.82, zz], 0x5c321d);
    craft.box([0.52, 0.08, 1.92], [zx, floorY + 0.92, zz], 0xd49c42);
    for (const lz of [-0.90, 0.90]) craft.box([0.84, 0.76, 0.12], [zx, floorY + 0.42, zz + lz], 0x452515);
    pushCol(zx, floorY, zz, 1.35, 1.1, 2.5);

    for (const fz of [cz - 0.2, cz + 5.2]) {
      const flx = cx + side * 8.45;
      craft.cyl(0.28, 0.36, 0.20, [flx, floorY + 0.14, fz], 0x3b2214, 8);
      craft.cyl(0.045, 0.055, 2.25, [flx, floorY + 1.30, fz], 0x7c241b, 6);
      craft.cyl(0.26, 0.22, 0.08, [flx, floorY + 2.56, fz], 0xd6a43e, 6);
      addPart(g, new THREE.CylinderGeometry(0.20, 0.20, 0.44, 6), im.warmGlow, [flx, floorY + 2.32, fz]);
      craft.cyl(0.22, 0.26, 0.08, [flx, floorY + 2.08, fz], 0xd6a43e, 6);
    }
  }

  // 7) 12 盏大红雕花暖光宫灯悬于殿中梁下
  for (const lx of [-16.5, -11.8, -4.4, 4.4, 11.8, 16.5]) {
    for (const lz of [cz - 3.4, cz + 3.4]) {
      addInteriorPalaceLantern(g, craft, cx + lx, floorY + height - 0.22, lz, 1.15);
    }
  }
  craft.flush();

  // 8) 14 名 Blender 5.2 3A 真骨骼活态乐舞众生（台心 3 水袖领舞 + 台上 6 名各奏其器乐师 + 堂下 5 名举盏挥扇赏舞雅士，全员实时舞动奏乐绝不僵立！）
  const interiorCast = [
    // ① 演乐大歌臺正中三位《霓裳羽衣》长水袖领舞（实时舞姿舒展，水袖飞扬！）
    { pos: [cx - 1.55, stageTopY + 0.04, stageZ + 1.15], rotY: 0.36, pRole: 'lady', sOpts: { archetype: 'song-lady-plum', role: 'lady', robeColor: 0xc84862, tintStrength: 0.86, height: 1.65, perfMode: 'dance', walkWeight: 0.18, seed: 1209 } },
    { pos: [cx + 0.02, stageTopY + 0.05, stageZ + 0.08], rotY: 0.04, pRole: 'lady', sOpts: { archetype: 'song-lady-ivory', role: 'lady', robeColor: 0xdca048, tintStrength: 0.84, height: 1.66, perfMode: 'dance', walkWeight: 0.22, seed: 1221 } },
    { pos: [cx + 1.58, stageTopY + 0.04, stageZ + 1.12], rotY: -0.38, pRole: 'lady', sOpts: { archetype: 'song-lady-cyan', role: 'lady', robeColor: 0x368c82, tintStrength: 0.86, height: 1.64, perfMode: 'dance', walkWeight: 0.18, seed: 1217 } },
    // ② 舞台半月乐阵六名各执其器实时奏乐之大晟乐师（古筝/琵琶/翠笛/箜篌/编钟/建鼓！）
    { pos: [cx - 3.10, stageTopY + 0.02, stageZ - 1.55], rotY: 0.24, pRole: 'lady', sOpts: { archetype: 'song-lady-celadon', role: 'lady', robeColor: 0x52927a, tintStrength: 0.82, height: 1.63, perfMode: 'guzheng', seed: 1223 } },
    { pos: [cx + 2.25, stageTopY + 0.02, stageZ - 1.30], rotY: -0.26, pRole: 'lady', sOpts: { archetype: 'song-lady-cloak', role: 'lady', robeColor: 0xb6526c, tintStrength: 0.84, height: 1.65, perfMode: 'pipa', seed: 1231 } },
    { pos: [cx - 0.15, stageTopY + 0.02, stageZ - 1.75], rotY: 0.06, pRole: 'scholar', sOpts: { archetype: 'song-scholar', role: 'scholar', robeColor: 0x386e74, tintStrength: 0.84, height: 1.74, perfMode: 'flute', seed: 1235 } },
    { pos: [cx - 4.85, stageTopY + 0.02, stageZ - 1.05], rotY: -1.15, pRole: 'scholar', sOpts: { archetype: 'song-scholar-white', role: 'scholar', robeColor: 0xc2b28c, tintStrength: 0.80, height: 1.74, perfMode: 'chime', seed: 1239 } },
    { pos: [cx - 5.95, stageTopY + 0.02, stageZ + 0.85], rotY: 1.25, pRole: 'scholar', sOpts: { archetype: 'song-commoner', role: 'scholar', robeColor: 0x4c6b78, tintStrength: 0.82, height: 1.72, perfMode: 'drum', seed: 1243 } },
    { pos: [cx + 5.95, stageTopY + 0.02, stageZ + 0.85], rotY: -1.25, pRole: 'scholar', sOpts: { archetype: 'song-merchant', role: 'merchant', robeColor: 0x7c4e36, tintStrength: 0.78, height: 1.72, perfMode: 'drum', seed: 1247 } },
    // ③ 堂下前景及两厢观舞赏乐文士佳人（面对歌台举盏挥扇赏演！）
    { pos: [cx - 3.65, floorY + 0.08, cz + 2.05], rotY: 2.35, pRole: 'scholar', sOpts: { archetype: 'song-scholar', role: 'scholar', robeColor: 0x44787e, tintStrength: 0.86, height: 1.75, perfMode: 'toast', seed: 1251 } },
    { pos: [cx + 3.65, floorY + 0.08, cz + 2.05], rotY: -2.35, pRole: 'lady', sOpts: { archetype: 'song-lady-plum', role: 'lady', robeColor: 0xc66270, tintStrength: 0.84, height: 1.64, perfMode: 'fan', seed: 1255 } },
    { pos: [cx - 4.10, floorY + 0.08, cz + 5.15], rotY: 2.65, pRole: 'official', sOpts: { archetype: 'song-official', role: 'courtOfficial', robeColor: 0x822a32, tintStrength: 0.86, height: 1.77, perfMode: 'toast', seed: 1259, dnaOverrides: { beardStyle: 1 } } },
    { pos: [cx + 4.10, floorY + 0.08, cz + 5.15], rotY: -2.65, pRole: 'lady', sOpts: { archetype: 'song-lady-celadon', role: 'lady', robeColor: 0x5c967e, tintStrength: 0.82, height: 1.63, perfMode: 'fan', seed: 1263, dnaOverrides: { propType: 'round_fan' } } },
    // ④ 西厢试琴古筝乐伎
    { pos: [cx - 15.35, floorY + 0.08, cz - 2.6], rotY: Math.PI * 0.5, pRole: 'lady', sOpts: { archetype: 'song-lady', role: 'lady', robeColor: 0xd48e54, tintStrength: 0.82, height: 1.63, perfMode: 'guzheng', seed: 1267 } },
  ];
  for (const ic of interiorCast) {
    mountInteriorFigure(
      g,
      ic.pos,
      ic.rotY,
      { role: ic.pRole, height: ic.sOpts.height, seed: ic.sOpts.seed },
      ic.sOpts,
    );
  }

  if (withPointLight) {
    const ptStage = new THREE.PointLight(0xffd482, 42.0, 36.0, 1.25);
    ptStage.position.set(cx, floorY + height - 0.9, stageZ + 0.6);
    const ptCenter = new THREE.PointLight(0xffcb78, 30.0, 38.0, 1.30);
    ptCenter.position.set(cx, floorY + height - 1.0, cz + 3.2);
    const ptWest = new THREE.PointLight(0xffc06a, 24.0, 30.0, 1.35);
    ptWest.position.set(cx - 15.0, floorY + height - 1.1, cz);
    const ptEast = new THREE.PointLight(0xffc06a, 24.0, 30.0, 1.35);
    ptEast.position.set(cx + 15.0, floorY + height - 1.1, cz);
    g.add(ptStage, ptCenter, ptWest, ptEast);
  }
  return g;
}
