import {renderedWorld} from './world/character-runtime.js';
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSongArchKitMaterials, getSongArchTextures } from './song-architecture-kit.js';
import { buildParametricSongFigure } from './song-human-parametric.js';
import { registerSkinnedShowcaseActor } from './instanced-morph-pipeline.js';
import { pushAlignedOrObbCollider } from './song-metrics.js';
import {lotusNimbus} from './lotus-nimbus.js';
import { mountSongSculptedStatue } from './song-statue-assets.js';
import {lingguanIcon} from './hall-guardian.js';
import {ritualTable,shrineScreens} from './world/hall-offerings.js';
import {chimeStand} from './world/chime-stand.js';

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
  if (renderedWorld) {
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

function warmSilk() {
  const W = 96, H = 32, rgba = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = (j + .5) / H;
    const rib = Math.sin((i + .5) * Math.PI / 16);
    const glow = Math.sin(v * Math.PI) * (.47 + .53 * rib * rib);
    const shade = j % 3 ? 1 : .91;
    const k = (j * W + i) * 4;
    rgba[k] = shade * (157 + glow * 96);
    rgba[k + 1] = shade * (43 + glow * 132);
    rgba[k + 2] = shade * (15 + glow * 55);
    rgba[k + 3] = 255;
  }
  const map = new THREE.DataTexture(rgba, W, H);
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map, roughness: .83, emissiveMap: map, emissive: 0xffc982, emissiveIntensity: 1.48,
  });
}

function addCandleFlame(g, craft, x, baseY, z, s = 1) {
  const shape = [[0, 0], [.018, .006], [.026, .027], [.023, .045], [.012, .072], [0, .119]];
  const flame = new THREE.LatheGeometry(shape.map(([r, h]) => new THREE.Vector2(r * s, h * s)), 8);
  craft.cyl(.005 * s, .006 * s, .031 * s, [x, baseY + .012 * s, z], 0x483021, 5);
  addPart(g, flame, getSongInteriorMaterials().flame, [x, baseY + .016 * s, z], [0, 0, -.082]);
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
    silk: warmSilk(),
    flame: new THREE.MeshStandardMaterial({color:0xffda72,emissive:0xffb442,emissiveIntensity:1.881}),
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
    coloured(raw){
      const g=raw.index?raw.toNonIndexed():raw;
      g.deleteAttribute('finishId');
      const {position:p,uv}=g.attributes;
      for(let i=0;i<p.count;i++)uv.setXY(i,(p.getX(i)+p.getZ(i))*.63,p.getY(i)*.55);
      geos.push(g);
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
  const s = scale, y = ceilY - .86 * s;
  const lacquer = 0x72261b, brass = 0xc1934b, frame = 0x472419;
  function ring(top, bottom, h, offset, dye) {
    craft.cyl(top*s, bottom*s, h*s, [x, y + offset*s, z], dye, 6);
  }
  ring(.014, .014, .473, .631, brass);
  ring(.056, .062, .066, .398, lacquer);
  ring(.075, .269, .081, .334, frame);
  addPart(parent, new THREE.CylinderGeometry(.221*s, .221*s, .466*s, 6), getSongInteriorMaterials().silk, [x,y,z]);
  for (const sign of [-1,1]) {
    ring(.261, .261, .068, .261*sign, lacquer);
    ring(.266, .266, .017, .271*sign, brass);
    ring(.229, .229, .014, .195*sign, frame);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const u = x + .221*s*Math.sin(a), v = z + .221*s*Math.cos(a);
    craft.box([.024*s, .47*s, .027*s], [u,y,v], frame, [0,a,0]);
    craft.cyl(.017*s, .017*s, .069*s, [u,y,v], brass, 6);
  }
  ring(.243, .067, .077, -.33, frame);
  ring(.061, .043, .053, -.39, brass);
  ring(.018, .018, .125, -.475, lacquer);
  ring(.041, .038, .064, -.517, brass);
  ring(.026, .054, .183, -.635, 0xb42619);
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
    addCandleFlame(g, craft, cx + sx, floorY + 1.69, altarZ);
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
    addCandleFlame(g, craft, sx, floorY + 1.18, altarZ + 0.14, .913);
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

  // 贯通殿的神台避开左右香道。中间背屏两面可看，靠墙护法朝向堂心。
  const isDao=mode==='daoist';
  const shrineW=Math.min(3.4,width*.22);
  function pedestal(x,z,w,d,h){
    for(const [bot,top,s,c] of [[0,.19,0,0x777266],[.19,.264,.071,0xb6a584],
      [.264,.32,.096,0x664222],[.32,.78,.169,0x663121],[.78,.872,.112,0xa87b42],[.872,1,0,0xb2a186]]){
      craft.box([w-s,(top-bot)*h,d-s],[x,floorY+h*(bot+top)*.5,z],c);
    }
    for(const k of [-1,1])for(let j=-2;j<=2;j++){
      const u=x+j*w*.168,v=z+k*(d*.5-.077);
      craft.box([w*.141,h*.364,.043],[u,floorY+.562*h,v],0x244440);
      craft.sphere([.051,.076,.019],[u,floorY+.562*h,v+k*.031],0xb78b47,8);
    }
  }
  const base=.673;
  // The seated figure includes a projecting censer and a separate rear
  // attendant. Fit both on the stone, retaining the two processional aisles.
  const shrineD=isDao?1.955:3.338;
  pedestal(cx,cz,shrineW,shrineD,base);
  const tone=isDao?0x22504b:0x772d23;
  const boardZ=cz-(isDao?.253:.806);
  craft.box([shrineW-.221,2.914,.148],[cx,floorY+2.114,boardZ],tone);
  for(const k of [-1,1]){
    const w=shrineW*.5-.182;
    craft.cyl(.088,.097,2.968,[cx+w*k,floorY+2.147,boardZ],0x752717,12);
    craft.box([shrineW,.14,.402],[cx,floorY+2.131+k*1.397,boardZ],0x57291e);
    for(const j of [-1,1]){
      craft.box([.051,2.754,.039],[cx+k*(w-.151),floorY+2.142,boardZ+j*.075],0xb58749);
      craft.box([shrineW-.492,.051,.033],[cx,floorY+2.105+k*1.274,boardZ+j*.081],0xc3954c);
    }
  }
  for(let j=-5;j<=5;j++){
    const x=cx+j*shrineW/11.34;
    craft.box([.186,.11,.419],[x,floorY+3.631,boardZ],0x79432a);
    craft.box([.085,.158,.482],[x,floorY+3.694,boardZ],tone);
    craft.sphere([.044,.048,.021],[x,floorY+3.717,boardZ+.252],0xc68838,8);
  }
  craft.box([shrineW+.162,.092,.595],[cx,floorY+3.796,boardZ],0x41231a);
  craft.box([shrineW+.201,.066,.617],[cx,floorY+3.855,boardZ],0xaa7930);

  if(isDao){
    const figure=lingguanIcon();
    figure.position.set(cx,floorY+base,cz+.318);
    g.add(figure);
    const emblem=createTaijiBaguaFloorMesh({radius:.73,rimMargin:.301,height:.044});
    emblem.position.set(cx,floorY+2.127,boardZ-.109);
    emblem.rotation.x=-Math.PI*.5;
    g.add(emblem);
  }else{
    lotusNimbus(cx,floorY+2.753,boardZ+.095,.714,craft.custom);
    mountSongSculptedStatue(g,{
      key:'shakyamuni-solo',pos:[cx,floorY+base,cz+.476],
      targetHeight:2.583,maxWidth:shrineW-.404,maxDepth:2.232,
    });
    // The rear of the threshold altar faces the inner courtyard.
    mountSongSculptedStatue(g,{
      key:'hall-attendant',pos:[cx,floorY+base,cz-1.211],rotY:Math.PI,
      targetHeight:2.661,maxWidth:shrineW-.4,maxDepth:.682,
    });
  }
  for(const k of [-1,1]){
    const x=cx+k*shrineW*.338;
    for(const [a,b,y,h] of [[.09,.164,.085,.17],[.042,.052,.399,.531],[.184,.056,.694,.093],[.074,.155,.751,.043]]){
      craft.cyl(a,b,h,[x,floorY+base+y,cz+.55],0xb18945,12);
    }
    craft.cyl(.061,.064,.272,[x,floorY+base+.901,cz+.55],0xa93924,10);
    addCandleFlame(g,craft,x,floorY+base+1.037,cz+.55,1.195);
  }
  // The candle pair shares one warm light in the existing nearest-light
  // pool. Place it in front of the carved face, clear of the rear screen.
  const votive=new THREE.PointLight(0xffd290,4.316,5.184,1.81);
  votive.position.set(cx-.751,floorY+2.447,cz+1.708);
  g.add(votive);

  if(!isDao){
    const rearLamp=new THREE.PointLight(0xffc487,3.428,4.296,1.847);
    rearLamp.position.set(cx+.758,floorY+2.627,cz-2.629);
    g.add(rearLamp);
  }
  pushCol(cx,floorY,cz,shrineW+.162,3.894,shrineD+.086);
  const sideX=width*.5-1.35;
  const sideZs=depth>=11?[-2.6,2.6]:[0];
  for(const s of [-1,1])for(const dz of sideZs){
    const x=cx+s*sideX,z=cz+dz;
    pedestal(x,z,1.634,2.274,.495);
    const heightOfGuard=Math.min(2.858,height-.966);
    mountSongSculptedStatue(g,{
      key:'hall-attendant',pos:[x,floorY+.495,z],
      rotY:-s*(1.294+.092*dz),targetHeight:heightOfGuard,maxWidth:1.984,maxDepth:1.465,
    });
    pushCol(x,floorY,z,1.682,heightOfGuard+.482,2.312);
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
  paved = false,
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

  // The capital's terrace is paved continuously through the doorway.
  if(!paved)addPart(g, new THREE.BoxGeometry(width - 0.3, 0.06, depth - 0.3), im.bluestone, [cx, floorY + 0.02, cz]);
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
  shrineScreens(craft,cx,floorY+.051,cz-depth*.5+.187,daisW+.573,height);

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

  const scale=colliderTransform?.scale??1;
  ritualTable(craft,{cx,floorY,cz,width,depth,scale,pushCol,
    flame:(x,y,z,s)=>addCandleFlame(g,craft,x,y,z,s)});

  const musicX=Math.min(width*.41,5.45),musicZ=cz+depth*.12;
  for(const side of [-1,1]){
    const mx=cx+side*musicX;
    const size=Math.min(.968,1.254/scale);
    const {geometry}=chimeStand(side<0,{double:scale>=1.2});
    geometry.scale(size,size,size).rotateY(-side*Math.PI*.5).translate(mx,floorY+.054,musicZ);
    craft.coloured(geometry);
    pushCol(mx,floorY,musicZ,.709*size,2.174*size,2.387*size);
  }

  for (const lx of [-width * 0.24, width * 0.24]) {
    for (const lz of [cz - depth * 0.12, cz + depth * 0.20]) {
      addInteriorPalaceLantern(g, craft, cx + lx, floorY + height - 0.18, lz, 0.95);
    }
  }
  craft.flush();

  // The attendant stays human-sized inside a scaled temple hall.
  const attendant=mountInteriorFigure(
    g,
    [cx - Math.min(3.35, width * 0.24), floorY + 0.05, cz + depth * 0.16],
    0.65,
    { role: 'scholar', height: 1.74, face: { preset: 'scholar_young' }, seed: 781 },
    { archetype: 'song-scholar', role: 'scholar', robeColor: 0x3c5f68, tintStrength: 0.85, height: 1.74, pose: 'idle', seed: 781, dnaOverrides: { beardStyle: 0, propType: 'none' } },
  );
  attendant.scale.multiplyScalar(1/scale);
  pushCol(attendant.position.x,floorY,attendant.position.z,.537/scale,1.766/scale,.452/scale);

  if (withPointLight) {
    const pt = new THREE.PointLight(0xffd68c, 26.0, 32.0, 1.35);
    pt.position.set(cx, floorY + height - 0.92, cz + 0.35);
    g.add(pt);
  }
  return g;
}
