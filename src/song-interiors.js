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
  const taijiR = Math.min(2.15, depth * 0.20);
  craft.cyl(taijiR + 0.24, taijiR + 0.24, 0.03, [cx, floorY + 0.055, taijiZ], 0xd8a83c, 8);
  craft.cyl(taijiR, taijiR, 0.04, [cx, floorY + 0.062, taijiZ], 0xede6d2, 24);
  craft.cyl(taijiR * 0.5, taijiR * 0.5, 0.048, [cx - taijiR * 0.32, floorY + 0.066, taijiZ], 0x203846, 16);
  craft.cyl(taijiR * 0.5, taijiR * 0.5, 0.048, [cx + taijiR * 0.32, floorY + 0.066, taijiZ], 0xf3ecda, 16);
  craft.cyl(taijiR * 0.16, taijiR * 0.16, 0.056, [cx - taijiR * 0.32, floorY + 0.070, taijiZ], 0xf3ecda, 10);
  craft.cyl(taijiR * 0.16, taijiR * 0.16, 0.056, [cx + taijiR * 0.32, floorY + 0.070, taijiZ], 0x203846, 10);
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

  // 1) 温润花梨拼花地板 + 绯红鎏金礼乐长毯 + 中央八角织金乐舞地毯（严格 18mm 垂直分层，零共面闪烁！）+ 彩绘藻井天花
  addPart(g, new THREE.BoxGeometry(width - 0.5, 0.08, depth - 0.5), im.cedar, [cx, floorY + 0.04, cz]);
  craft.box([7.20, 0.020, depth - 1.4], [cx, floorY + 0.090, cz + 0.45], 0xd2a442);
  craft.box([6.62, 0.020, depth - 1.7], [cx, floorY + 0.108, cz + 0.45], 0x8b2124);
  // 中央演乐织金圆毯（清晰凌驾长毯 2cm 以上，金边+绯红底+内环金丝团花，绝无三角条纹 Z-fighting！）
  craft.cyl(4.16, 4.16, 0.018, [cx, floorY + 0.128, cz + 1.85], 0xd8aa46, 32);
  craft.cyl(3.88, 3.88, 0.018, [cx, floorY + 0.144, cz + 1.85], 0x9c2529, 32);
  craft.cyl(2.15, 2.15, 0.010, [cx, floorY + 0.156, cz + 1.85], 0xd9ad4a, 28);
  craft.cyl(1.96, 1.96, 0.012, [cx, floorY + 0.160, cz + 1.85], 0x8e2024, 28);
  addCofferedCeiling(g, cx, floorY + height - 0.16, cz, width, depth, true);

  // 2) 四壁精装宋式木构护墙板（朱漆嵌金裙墙 + 竖向壁柱 + 青绿彩画额枋 + 六幅宋画丝绸挂轴，彻底告别光秃大白墙！）
  const dadoH = 1.62;
  // 北墙裙墙与上额枋
  craft.box([width - 0.4, dadoH, 0.20], [cx, floorY + dadoH * 0.5, cz - halfD + 0.18], 0x6c241b);
  craft.box([width - 0.4, 0.14, 0.28], [cx, floorY + dadoH + 0.05, cz - halfD + 0.20], 0xd4a23e);
  craft.box([width - 0.4, 0.48, 0.24], [cx, floorY + height - 0.52, cz - halfD + 0.20], 0x2d5e52);
  // 东西山墙裙墙与上额枋
  for (const side of [-1, 1]) {
    const wx = cx + side * (halfW - 0.18);
    craft.box([0.20, dadoH, depth - 0.4], [wx, floorY + dadoH * 0.5, cz], 0x6c241b);
    craft.box([0.28, 0.14, depth - 0.4], [wx, floorY + dadoH + 0.05, cz], 0xd4a23e);
    craft.box([0.24, 0.48, depth - 0.4], [wx, floorY + height - 0.52, cz], 0x2d5e52);
    // 东西墙丝绸立轴宋画（各两幅）+ 雕木画框
    for (const sz of [cz - 3.6, cz + 2.8]) {
      craft.box([0.14, 3.35, 2.25], [wx - side * 0.10, floorY + 3.65, sz], 0x3b2214);
      addPart(g, new THREE.BoxGeometry(0.08, 3.05, 1.96), art.scrollMat, [wx - side * 0.16, floorY + 3.65, sz]);
    }
    // 东西博古乐器曲谱大书架（四层敞开红木架，陈列曲谱、汝瓷花瓶、琵琶与古琴！）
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
          craft.box([0.42, 0.22, 0.62], [cabX - side * 0.06, sy + 0.15, bz], 0x2a4f66); // 蓝绫曲谱函套
          craft.box([0.38, 0.06, 0.56], [cabX - side * 0.06, sy + 0.28, bz], 0xe8d9b4); // 宣纸曲谱页
        } else {
          craft.cyl(0.11, 0.18, 0.42, [cabX - side * 0.06, sy + 0.24, bz], 0x7daea4, 10); // 汝窑青瓷梅瓶
          craft.sphere([0.15, 0.14, 0.15], [cabX - side * 0.06, sy + 0.52, bz], 0xd9566e, 8); // 瓶插牡丹
        }
      }
    }
    pushCol(cabX, floorY, cz - 0.4, 1.05, 3.4, 5.4);
  }
  // 北墙两侧巨幅立轴宋画 + 朱漆壁柱
  for (const bx of [-17.6, -12.0, 12.0, 17.6]) {
    craft.box([2.55, 3.55, 0.16], [cx + bx, floorY + 3.72, cz - halfD + 0.24], 0x3b2214);
    addPart(g, new THREE.BoxGeometry(2.26, 3.22, 0.10), art.scrollMat, [cx + bx, floorY + 3.72, cz - halfD + 0.30]);
  }
  for (const px of [-20.0, -14.8, -9.2, 9.2, 14.8, 20.0]) {
    craft.box([0.34, height - 0.3, 0.34], [cx + px, floorY + height * 0.5, cz - halfD + 0.24], 0x82251d);
  }

  // 3) 朱漆内柱（带宋式斗拱雀替彩画柱头）与东西「雕花落地飞罩隔断」（将 46m 长殿优雅划分为中厅演乐正堂 + 东西两厢雅阁！）
  for (const px of [-15.8, -9.2, 9.2, 15.8]) {
    for (const pz of [cz - 4.4, cz + 3.8]) {
      addPart(g, new THREE.CylinderGeometry(0.28, 0.32, height - 0.14, 10), im.vermilion, [cx + px, floorY + height * 0.5, pz]);
      addPart(g, new THREE.CylinderGeometry(0.44, 0.50, 0.28, 10), im.marble, [cx + px, floorY + 0.14, pz]);
      addPart(g, new THREE.CylinderGeometry(0.36, 0.30, 0.34, 10), im.gold, [cx + px, floorY + height - 0.55, pz]);
      // 柱头宋式青绿鎏金斗拱与雀替
      craft.box([0.96, 0.24, 0.96], [cx + px, floorY + height - 0.30, pz], 0x2d5e52);
      craft.box([1.18, 0.14, 0.36], [cx + px, floorY + height - 0.44, pz], 0xd4a23c);
      craft.box([0.36, 0.14, 1.18], [cx + px, floorY + height - 0.44, pz], 0xd4a23c);
      pushCol(cx + px, floorY, pz, 0.82, height, 0.82);
    }
  }
  // 东西雕花飞罩拱门（x = ±9.2，净空 3.6m 宽自由穿梭，空间层次瞬间饱满！）
  for (const side of [-1, 1]) {
    const fx = cx + side * 9.2;
    craft.box([0.24, 1.35, 8.2], [fx, floorY + height - 1.05, cz - 0.3], 0x76231a); // 上垂花飞罩
    craft.box([0.30, 0.14, 8.4], [fx, floorY + height - 1.72, cz - 0.3], 0xd8a640); // 鎏金挂落底沿
    for (const lz of [-3.4, -1.7, 0, 1.7, 3.0]) {
      craft.box([0.14, 1.15, 0.10], [fx, floorY + height - 1.05, cz + lz], 0xc99636); // 镂空雕花棂条
    }
    // 飞罩两侧悬垂朱红鎏金绣帘
    for (const sz of [cz - 3.9, cz + 3.3]) {
      craft.box([0.22, 4.4, 0.88], [fx, floorY + 2.8, sz], 0x9b242a);
      craft.box([0.26, 0.18, 0.92], [fx, floorY + 0.65, sz], 0xd9a63e);
    }
  }

  // 4) 正北「宣徽御览宝座丹墀」+ 七扇曲折绢本《霓裳牡丹瑞鹤图》大屏风 + 雕龙御椅 + 博山香案 + 双仙鹤烛台 + 孔雀掌扇！
  const daisZ = cz - halfD + 3.2;
  craft.box([10.8, 0.50, 4.8], [cx, floorY + 0.25, daisZ], 0x6b221a);
  craft.box([11.2, 0.10, 5.2], [cx, floorY + 0.52, daisZ], 0xd6a642);
  // 三级御阶
  craft.box([4.2, 0.18, 1.4], [cx, floorY + 0.09, daisZ + 2.95], 0x862420);
  craft.box([3.8, 0.34, 0.8], [cx, floorY + 0.17, daisZ + 2.65], 0x962924);
  // 丹墀左右朱漆鎏金雕花护栏
  for (const side of [-1, 1]) {
    craft.box([3.2, 0.68, 0.16], [cx + side * 3.7, floorY + 0.88, daisZ + 2.38], 0x82241c);
    craft.box([3.3, 0.10, 0.22], [cx + side * 3.7, floorY + 1.24, daisZ + 2.38], 0xd9a840);
    craft.box([0.16, 0.68, 4.6], [cx + side * 5.28, floorY + 0.88, daisZ], 0x82241c);
    craft.box([0.22, 0.10, 4.7], [cx + side * 5.28, floorY + 1.24, daisZ], 0xd9a840);
  }
  pushCol(cx, floorY, daisZ, 11.0, 2.0, 5.0);

  // 真·绢本金碧工笔七扇曲折大屏风（不再是红盒子粘三个塑料圆球！）
  const scrZ = daisZ - 1.48;
  craft.box([7.8, 0.26, 0.56], [cx, floorY + 0.66, scrZ], 0x3b2214);
  craft.box([7.6, 3.85, 0.18], [cx, floorY + 2.66, scrZ], 0x452616);
  addPart(g, new THREE.BoxGeometry(7.24, 3.48, 0.08), art.screenMat, [cx, floorY + 2.66, scrZ + 0.11]);
  addPart(g, new THREE.BoxGeometry(7.85, 0.18, 0.26), im.gold, [cx, floorY + 4.64, scrZ]);
  for (const sx of [-1, 1]) {
    const wingX = cx + sx * 4.52;
    const wingRot = -sx * 0.44;
    craft.box([1.85, 3.55, 0.16], [wingX, floorY + 2.52, scrZ + 0.42], 0x452616, [0, wingRot, 0]);
    addPart(g, new THREE.BoxGeometry(1.62, 3.22, 0.08), art.scrollMat, [wingX - sx * 0.04, floorY + 2.52, scrZ + 0.48], [0, wingRot, 0]);
  }
  // 宋式五屏雕龙扶手御椅 + 踏几 + 锦缎靠垫 + 织金御案（博山香炉+双红烛+青瓷执壶）+ 两翼雉尾云纹朱柄掌扇！
  // 踏几与雕花座基
  craft.box([1.05, 0.18, 0.48], [cx, floorY + 0.64, daisZ + 0.42], 0x452616);
  craft.box([1.72, 0.52, 1.14], [cx, floorY + 0.82, daisZ - 0.16], 0x4b2618);
  craft.box([1.62, 0.10, 1.06], [cx, floorY + 1.10, daisZ - 0.16], 0xd9a63c);
  craft.box([1.34, 0.16, 0.88], [cx, floorY + 1.22, daisZ - 0.14], 0xe6b644); // 明黄织金坐垫
  // 五屏阶梯雕龙靠背（中峰高耸、双肩递落，镶金线雕饰，告别光秃红方块！）
  craft.box([0.84, 1.72, 0.16], [cx, floorY + 1.98, daisZ - 0.66], 0x7c1f1a);
  craft.box([0.92, 0.14, 0.20], [cx, floorY + 2.86, daisZ - 0.66], 0xdfa93e);
  craft.box([0.62, 1.38, 0.06], [cx, floorY + 1.96, daisZ - 0.56], 0xd49f3a);
  for (const sSide of [-1, 1]) {
    craft.box([0.46, 1.34, 0.15], [cx + sSide * 0.64, floorY + 1.78, daisZ - 0.60], 0x82221c, [0, -sSide * 0.18, 0]);
    craft.box([0.50, 0.12, 0.18], [cx + sSide * 0.64, floorY + 2.48, daisZ - 0.60], 0xdba53c, [0, -sSide * 0.18, 0]);
    // 雕龙曲扶手与前柱
    craft.box([0.16, 0.72, 0.92], [cx + sSide * 0.82, floorY + 1.46, daisZ - 0.18], 0x6f1e18);
    craft.box([0.20, 0.12, 0.98], [cx + sSide * 0.82, floorY + 1.84, daisZ - 0.16], 0xd8a33a);
    craft.sphere([0.12, 0.11, 0.13], [cx + sSide * 0.82, floorY + 1.86, daisZ + 0.34], 0xdfa93e, 8);
  }
  addPart(g, new THREE.BoxGeometry(3.6, 0.90, 0.96), im.vermilion, [cx, floorY + 0.98, daisZ + 1.18]);
  craft.box([3.2, 0.66, 0.06], [cx, floorY + 0.98, daisZ + 1.68], 0xd9a638);
  craft.box([3.72, 0.09, 1.06], [cx, floorY + 1.45, daisZ + 1.18], 0x4b2618);
  // 御案博山鎏金香炉与双高烛台 + 青瓷酒盏
  craft.cyl(0.14, 0.18, 0.28, [cx, floorY + 1.60, daisZ + 1.18], 0xd2a038, 10);
  for (const ix of [-0.05, 0, 0.05]) {
    craft.cyl(0.008, 0.008, 0.26, [cx + ix, floorY + 1.84, daisZ + 1.18], 0x6b4a26, 5);
    addPart(g, new THREE.SphereGeometry(0.018, 6, 6), im.warmGlow, [cx + ix, floorY + 1.98, daisZ + 1.18]);
  }
  for (const sx of [-1.25, 1.25]) {
    craft.cyl(0.06, 0.12, 0.34, [cx + sx, floorY + 1.62, daisZ + 1.18], 0xd4a43c, 8);
    craft.cyl(0.045, 0.045, 0.32, [cx + sx, floorY + 1.92, daisZ + 1.18], 0xc4221e, 8);
    addPart(g, new THREE.SphereGeometry(0.045, 7, 7), im.warmGlow, [cx + sx, floorY + 2.12, daisZ + 1.18]);
    // 宝座后宋式「雉尾云纹朱柄掌扇」（实心椭圆锦绣扇面+放射金骨+双垂红穗，彻底取代空心绿圆环！）
    const fanX = cx + sx * 2.15;
    const fanZ = daisZ - 0.56;
    craft.cyl(0.030, 0.036, 3.05, [fanX, floorY + 2.05, fanZ], 0x82221a, 6);
    craft.cyl(0.06, 0.06, 0.18, [fanX, floorY + 2.75, fanZ], 0xd8a63c, 8);
    craft.sphere([0.52, 0.72, 0.05], [fanX, floorY + 3.42, fanZ], 0xd8a53c, 14); // 鎏金扇缘
    craft.sphere([0.45, 0.63, 0.06], [fanX, floorY + 3.42, fanZ + 0.015], 0x9b2428, 14); // 绯红御绣锦面
    craft.sphere([0.28, 0.40, 0.065], [fanX, floorY + 3.42, fanZ + 0.026], 0x2d6658, 12); // 青绿祥云心
    craft.sphere([0.11, 0.16, 0.072], [fanX, floorY + 3.42, fanZ + 0.034], 0xe4b64c, 10); // 团金瑞徽
    for (const txOff of [-0.34, 0.34]) {
      craft.cyl(0.016, 0.042, 0.42, [fanX + txOff, floorY + 2.66, fanZ + 0.02], 0xb82422, 6); // 扇角垂穗
    }
  }
  if (plaqueMat) {
    addPart(g, new THREE.BoxGeometry(4.4, 1.02, 0.18), im.wood, [cx, floorY + 5.38, scrZ + 0.65], [0.14, 0, 0]);
    addPart(g, new THREE.BoxGeometry(4.05, 0.80, 0.20), plaqueMat, [cx, floorY + 5.38, scrZ + 0.67], [0.14, 0, 0]);
  }

  // 5) 殿中左右「北宋大晟雅乐 · 镂空青铜编钟架 & 青玉编磬架」+ 双座御制朱漆建鼓！
  for (const side of [-1, 1]) {
    const mx = cx + side * 6.9;
    const mz = cz - 0.3;
    craft.box([0.66, 0.24, 3.9], [mx, floorY + 0.14, mz], 0x3b2416);
    craft.box([0.54, 0.22, 4.1], [mx, floorY + 2.86, mz], 0xd9a63c);
    craft.box([0.22, 0.16, 3.6], [mx, floorY + 1.72, mz], 0x7b281c);
    for (const endZ of [-1.72, 1.72]) {
      craft.box([0.28, 2.72, 0.26], [mx, floorY + 1.50, mz + endZ], 0x6d2218);
    }
    for (let bi = -3; bi <= 3; bi++) {
      const bz = mz + bi * 0.44;
      if (side < 0) {
        craft.cyl(0.08, 0.135, 0.46, [mx, floorY + 2.34, bz], 0x526f60, 8);
        craft.cyl(0.10, 0.165, 0.56, [mx, floorY + 1.24, bz], 0x466153, 8);
      } else {
        craft.box([0.07, 0.32, 0.30], [mx, floorY + 2.34, bz], 0x7da79b, [0.35, 0, 0]);
        craft.box([0.07, 0.38, 0.34], [mx, floorY + 1.24, bz], 0x6a9388, [0.35, 0, 0]);
      }
    }
    pushCol(mx, floorY, mz, 0.95, 3.0, 4.0);

    // 建鼓（十字雕花底座 + 朱漆鼓身 + 鎏金华盖鼓冠）
    const dgx = cx + side * 12.2;
    const dgz = cz - 5.2;
    craft.box([1.5, 0.24, 1.5], [dgx, floorY + 0.16, dgz], 0x452616);
    craft.cyl(0.09, 0.11, 2.85, [dgx, floorY + 1.52, dgz], 0x7a241b, 8);
    craft.cyl(0.72, 0.72, 0.96, [dgx, floorY + 1.56, dgz], 0xa62c24, 14, [0, 0, Math.PI * 0.5]);
    craft.cyl(0.66, 0.66, 1.00, [dgx, floorY + 1.56, dgz], 0xe8dcbe, 14, [0, 0, Math.PI * 0.5]);
    craft.cyl(0.45, 0.88, 0.34, [dgx, floorY + 2.98, dgz], 0xd8a63c, 10);
    pushCol(dgx, floorY, dgz, 1.65, 3.1, 1.65);
  }

  // 6) 东西两厢「赏乐御宴茶席 & 丝竹弹筝琴案」（六席精雕朱漆茶案 + 汝瓷执壶酒盏果盘 + 锦缎坐垫 + 落地宫灯架 + 鎏金熏笼！）
  for (const side of [-1, 1]) {
    for (const [txOff, tzOff, isZither] of [[13.2, 0.2, true], [17.4, -3.2, false], [17.4, 2.8, false]]) {
      const tx = cx + side * txOff;
      const tz = cz + tzOff;
      if (isZither) {
        // 丝竹古筝长案 + 锦缎琴凳
        craft.box([1.05, 0.12, 2.45], [tx, floorY + 0.82, tz], 0x5c321d);
        craft.box([0.52, 0.08, 1.98], [tx, floorY + 0.92, tz], 0xd49c42);
        for (const lz of [-0.95, 0.95]) craft.box([0.84, 0.76, 0.12], [tx, floorY + 0.42, tz + lz], 0x452515);
        craft.cyl(0.36, 0.38, 0.44, [tx + side * 0.95, floorY + 0.26, tz], 0x4d2a18, 10);
        craft.cyl(0.34, 0.34, 0.06, [tx + side * 0.95, floorY + 0.50, tz], 0xa62d2c, 10);
        pushCol(tx, floorY, tz, 1.35, 1.1, 2.6);
      } else {
        // 赏乐八仙茶宴方桌 + 汝窑青瓷茶壶/莲盏/朱漆果盘/四面锦凳
        addPart(g, new THREE.BoxGeometry(1.78, 0.10, 1.78), im.vermilion, [tx, floorY + 0.86, tz]);
        craft.box([1.62, 0.16, 1.62], [tx, floorY + 0.74, tz], 0x462917);
        for (const lx of [-0.72, 0.72]) for (const lz of [-0.72, 0.72]) {
          addPart(g, new THREE.BoxGeometry(0.10, 0.80, 0.10), im.wood, [tx + lx, floorY + 0.42, tz + lz]);
        }
        craft.cyl(0.06, 0.12, 0.26, [tx - 0.18, floorY + 1.04, tz - 0.12], 0x82b6ad, 10);
        craft.cyl(0.24, 0.18, 0.07, [tx + 0.22, floorY + 0.94, tz + 0.16], 0x9e2820, 10);
        craft.sphere([0.07, 0.06, 0.07], [tx + 0.18, floorY + 1.01, tz + 0.12], 0xe87b64, 8);
        craft.sphere([0.06, 0.06, 0.06], [tx + 0.28, floorY + 1.01, tz + 0.20], 0x72a256, 8);
        for (const [cx0, cz0] of [[-0.42, 0.35], [0.42, -0.35], [-0.42, -0.35], [0.42, 0.35]]) {
          craft.cyl(0.05, 0.035, 0.075, [tx + cx0, floorY + 0.94, tz + cz0], 0x99c6be, 8);
        }
        for (const [sx0, sz0] of [[0, 1.24], [0, -1.24], [1.24, 0], [-1.24, 0]]) {
          craft.cyl(0.26, 0.24, 0.48, [tx + sx0, floorY + 0.26, tz + sz0], 0x4b2c1a, 10);
          craft.cyl(0.24, 0.24, 0.06, [tx + sx0, floorY + 0.52, tz + sz0], 0xb23430, 10);
        }
        pushCol(tx, floorY, tz, 2.25, 1.1, 2.25);
      }
    }
    // 落地六角暖光宫灯架 + 鎏金香熏笼（立于中厅御毯两侧）
    for (const fz of [cz - 3.6, cz + 4.4]) {
      const flx = cx + side * 4.25;
      craft.cyl(0.28, 0.36, 0.22, [flx, floorY + 0.15, fz], 0x3b2214, 8);
      craft.cyl(0.045, 0.055, 2.35, [flx, floorY + 1.35, fz], 0x7c241b, 6);
      craft.cyl(0.26, 0.22, 0.08, [flx, floorY + 2.66, fz], 0xd6a43e, 6);
      addPart(g, new THREE.CylinderGeometry(0.20, 0.20, 0.44, 6), im.warmGlow, [flx, floorY + 2.42, fz]);
      craft.cyl(0.22, 0.26, 0.08, [flx, floorY + 2.18, fz], 0xd6a43e, 6);
    }
    // 精雕三足青铜鎏金莲花香熏炉（红木须弥座+三曲足+鼓腹莲瓣炉身+镂金顶盖+炉芯暖火，彻底告别旧版黄圆桶！）
    const brx = cx + side * 4.85;
    const brz = cz + 0.4;
    craft.cyl(0.38, 0.44, 0.16, [brx, floorY + 0.16, brz], 0x3b2214, 8); // 红木八角座
    for (let li = 0; li < 3; li++) {
      const la = (li / 3) * Math.PI * 2 + 0.35;
      craft.cyl(0.045, 0.06, 0.30, [brx + Math.cos(la) * 0.22, floorY + 0.36, brz + Math.sin(la) * 0.22], 0x3a5248, 6);
    }
    craft.sphere([0.34, 0.22, 0.34], [brx, floorY + 0.60, brz], 0x3e594d, 12); // 青铜古绿炉腹
    craft.cyl(0.35, 0.32, 0.07, [brx, floorY + 0.74, brz], 0xd6a43e, 12); // 鎏金口沿
    craft.sphere([0.27, 0.20, 0.27], [brx, floorY + 0.88, brz], 0xc99634, 12); // 镂空金穹盖
    craft.sphere([0.07, 0.09, 0.07], [brx, floorY + 1.12, brz], 0xe4b448, 8); // 宝珠炉顶
    addPart(g, new THREE.SphereGeometry(0.11, 8, 6), im.warmGlow, [brx, floorY + 0.78, brz]);
  }

  // 中厅演乐丝竹古筝伴奏案 & 曲谱立架（令中央演乐空间器乐与乐伎自然呼应！）
  {
    const zx = cx - 4.45, zz = cz + 2.35;
    craft.box([0.92, 0.10, 2.15], [zx, floorY + 0.82, zz], 0x5c321d, [0, 0.22, 0]);
    craft.box([0.44, 0.08, 1.78], [zx, floorY + 0.91, zz], 0xd49c42, [0, 0.22, 0]);
    for (const lz of [-0.82, 0.82]) {
      craft.box([0.74, 0.76, 0.11], [zx + Math.sin(0.22) * lz, floorY + 0.42, zz + Math.cos(0.22) * lz], 0x452515, [0, 0.22, 0]);
    }
    // 右侧曲谱立架与琵琶架
    const px0 = cx + 4.55, pz0 = cz + 2.35;
    craft.cyl(0.22, 0.28, 0.12, [px0, floorY + 0.14, pz0], 0x3d2314, 8);
    craft.cyl(0.032, 0.038, 1.08, [px0, floorY + 0.68, pz0], 0x6b3b22, 6);
    craft.box([0.56, 0.42, 0.06], [px0, floorY + 1.24, pz0], 0xe8d9b4, [-0.42, -0.35, 0]);
  }

  // 7) 12 盏大红雕花暖光宫灯悬于殿中梁下
  for (const lx of [-16.5, -11.8, -4.6, 4.6, 11.8, 16.5]) {
    for (const lz of [cz - 3.4, cz + 3.4]) {
      addInteriorPalaceLantern(g, craft, cx + lx, floorY + height - 0.22, lz, 1.15);
    }
  }
  craft.flush();

  // 8) 11 名 Blender 5.2 3A 真骨骼活态教坊人物（教坊使、大晟乐正、中央圆毯三霓裳领舞、中厅抚筝/编钟乐伎、东西厢乐师文士与迎宾侍女，零木偶人！）
  const interiorCast = [
    // ① 宣徽院教坊使 & 大晟乐正（分立丹墀御阶左右司乐审演）
    { pos: [cx - 2.35, floorY + 0.12, daisZ + 3.35], rotY: 0.32, pRole: 'official', sOpts: { archetype: 'song-official', role: 'courtOfficial', robeColor: 0x8d2428, tintStrength: 0.88, height: 1.78, pose: 'idle', seed: 1201, dnaOverrides: { beardStyle: 1, propType: 'tablet' } } },
    { pos: [cx + 2.45, floorY + 0.12, daisZ + 3.35], rotY: -0.36, pRole: 'scholar', sOpts: { archetype: 'song-scholar', role: 'scholar', robeColor: 0x2f5e64, tintStrength: 0.84, height: 1.75, pose: 'idle', seed: 1205, dnaOverrides: { beardStyle: 1 } } },
    // ② 中央织金圆毯三位霓裳羽衣领舞乐伎（错落雅舞队形，步入正殿即见满堂韶乐芳华！）
    { pos: [cx - 1.65, floorY + 0.15, cz + 1.35], rotY: 0.72, pRole: 'lady', sOpts: { archetype: 'song-lady-plum', role: 'lady', robeColor: 0xc85068, tintStrength: 0.84, height: 1.65, pose: 'idle', seed: 1209 } },
    { pos: [cx + 1.65, floorY + 0.15, cz + 1.25], rotY: -0.78, pRole: 'lady', sOpts: { archetype: 'song-lady-cyan', role: 'lady', robeColor: 0x368c82, tintStrength: 0.84, height: 1.64, pose: 'idle', seed: 1217 } },
    { pos: [cx + 0.05, floorY + 0.16, cz + 0.05], rotY: 0.08, pRole: 'lady', sOpts: { archetype: 'song-lady-ivory', role: 'lady', robeColor: 0xdca052, tintStrength: 0.82, height: 1.66, pose: 'idle', seed: 1221 } },
    // ③ 中厅伴奏古筝乐伎 & 编磬乐师（立于圆毯东西两翼伴奏！）
    { pos: [cx - 5.25, floorY + 0.08, cz + 2.20], rotY: 1.35, pRole: 'lady', sOpts: { archetype: 'song-lady-celadon', role: 'lady', robeColor: 0x52927a, tintStrength: 0.82, height: 1.63, pose: 'idle', seed: 1223 } },
    { pos: [cx + 5.25, floorY + 0.08, cz + 2.15], rotY: -1.30, pRole: 'lady', sOpts: { archetype: 'song-lady-cloak', role: 'lady', robeColor: 0xb6526c, tintStrength: 0.82, height: 1.65, pose: 'idle', seed: 1231 } },
    // ④ 东西两厢古筝雅座乐伎 & 赏乐文士
    { pos: [cx - 14.3, floorY + 0.08, cz + 0.2], rotY: Math.PI * 0.5, pRole: 'lady', sOpts: { archetype: 'song-lady', role: 'lady', robeColor: 0xd48e54, tintStrength: 0.82, height: 1.63, pose: 'idle', seed: 1235 } },
    { pos: [cx + 14.3, floorY + 0.08, cz + 0.2], rotY: -Math.PI * 0.5, pRole: 'lady', sOpts: { archetype: 'song-lady-celadon', role: 'lady', robeColor: 0x5c967e, tintStrength: 0.82, height: 1.64, pose: 'idle', seed: 1239 } },
    { pos: [cx + 16.0, floorY + 0.08, cz + 2.8], rotY: -Math.PI * 0.65, pRole: 'scholar', sOpts: { archetype: 'song-scholar-white', role: 'scholar', robeColor: 0xcab892, tintStrength: 0.78, height: 1.74, pose: 'idle', seed: 1249 } },
    // ⑤ 殿门迎宾宣徽侍女
    { pos: [cx + 2.75, floorY + 0.08, cz + halfD - 2.3], rotY: -0.42, pRole: 'lady', sOpts: { archetype: 'song-lady-plum', role: 'lady', robeColor: 0xc9625c, tintStrength: 0.82, height: 1.62, pose: 'idle', seed: 1259 } },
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
    const ptCenter = new THREE.PointLight(0xffcf7a, 34.0, 42.0, 1.28);
    ptCenter.position.set(cx, floorY + height - 1.0, cz + 0.8);
    const ptWest = new THREE.PointLight(0xffc06a, 24.0, 30.0, 1.35);
    ptWest.position.set(cx - 14.5, floorY + height - 1.1, cz);
    const ptEast = new THREE.PointLight(0xffc06a, 24.0, 30.0, 1.35);
    ptEast.position.set(cx + 14.5, floorY + height - 1.1, cz);
    g.add(ptCenter, ptWest, ptEast);
  }
  return g;
}
