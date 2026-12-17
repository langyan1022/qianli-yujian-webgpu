import * as THREE from 'three/webgpu';

// ============================================================================
// 宋韵可步入精装殿宇 · 双轨导引系统 (src/song-interior-guide.js)
// ----------------------------------------------------------------------------
// 1. 世界内克制宋风空间导引：
//    - 正门石阶/门廊地面：温润淡金双环涟漪步入光环 + 门内轻纱流光（不遮飞檐脊兽）
//    - 建筑上方中近距浮签（14m~280m 平滑淡入淡出）：宣纸墨玉宋式名签 + 朱红「可步入」印章 + 实时距离
//    - 走进门内 (<12m)、开启拍照取景 / 隐去界面 (U) 或关闭开关时自动隐去，零干扰画意！
// 2. 专属「可步入精装殿宇」直达清单面板：
//    - 展示当前世界全部可步入精装室内殿宇、位置分区、室内陈设看点与实时距离
//    - 点击任意殿宇直接传送至敞开正门前最佳机位并自动切换「落地漫步」，抬步即跨槛入殿！
// ============================================================================

const GUIDE_STORAGE_KEY = 'qianli-interior-guide-enabled';

const clamp01 = v => Math.max(0, Math.min(1, v));
const smoothstep = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function loadGuideEnabledPreference(fallback = true) {
  try {
    const raw = window?.localStorage?.getItem(GUIDE_STORAGE_KEY);
    if (raw === '0') return false;
    if (raw === '1') return true;
  } catch { /* ignore storage errors */ }
  return fallback;
}

function saveGuideEnabledPreference(enabled) {
  try {
    window?.localStorage?.setItem(GUIDE_STORAGE_KEY, enabled ? '1' : '0');
  } catch { /* ignore storage errors */ }
}

function createSongHaloTexture() {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  // 底层温润淡金柔光
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 122);
  grad.addColorStop(0.0, 'rgba(255, 228, 152, 0.24)');
  grad.addColorStop(0.56, 'rgba(244, 198, 102, 0.16)');
  grad.addColorStop(0.84, 'rgba(235, 182, 82, 0.28)');
  grad.addColorStop(0.94, 'rgba(235, 182, 82, 0.06)');
  grad.addColorStop(1.0, 'rgba(235, 182, 82, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // 外圈雅金细环（日光青石板上也温润清晰）
  ctx.strokeStyle = 'rgba(255, 212, 96, 0.95)';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 106, 0, Math.PI * 2);
  ctx.stroke();

  // 中圈宋式古铜虚线饰环
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 228, 146, 0.82)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 内圈纤细光环
  ctx.strokeStyle = 'rgba(248, 212, 126, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.stroke();

  // 八方宋式小菱纹金点
  ctx.fillStyle = 'rgba(255, 240, 188, 0.92)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const rx = cx + Math.cos(a) * 106;
    const ry = cy + Math.sin(a) * 106;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(a + Math.PI * 0.25);
    const d = i % 2 === 0 ? 5.2 : 3.4;
    ctx.fillRect(-d * 0.5, -d * 0.5, d, d);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDoorVeilTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0.0, 'rgba(255, 222, 138, 0.34)');
  grad.addColorStop(0.35, 'rgba(248, 206, 114, 0.16)');
  grad.addColorStop(0.75, 'rgba(248, 206, 114, 0.04)');
  grad.addColorStop(1.0, 'rgba(248, 206, 114, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function ensureGuideStylesInjected() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('song-interior-guide-style')) return;
  const style = document.createElement('style');
  style.id = 'song-interior-guide-style';
  style.textContent = `
    .sig-tags-layer {
      position: fixed;
      inset: 0;
      z-index: 16;
      pointer-events: none;
      overflow: hidden;
      font-family: "Songti SC", "Noto Serif SC", "STSong", "SimSun", Georgia, serif;
    }
    .sig-tag {
      position: absolute;
      left: 0;
      top: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      will-change: transform, opacity;
      opacity: 0;
      visibility: hidden;
      transition: opacity 0.18s linear;
    }
    .sig-tag-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px 4px 6px;
      border-radius: 999px;
      background: rgba(24, 19, 14, 0.76);
      border: 1px solid rgba(226, 190, 112, 0.56);
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.32), inset 0 0 12px rgba(235, 196, 112, 0.08);
      backdrop-filter: blur(5px);
      white-space: nowrap;
      color: #f7ebd0;
    }
    .sig-tag.theme-main .sig-tag-pill {
      background: rgba(246, 240, 224, 0.86);
      border-color: rgba(128, 96, 48, 0.52);
      color: #262018;
      box-shadow: 0 4px 14px rgba(26, 36, 32, 0.18);
    }
    .sig-tag-seal {
      display: inline-block;
      font-size: 10.5px;
      line-height: 1;
      padding: 2.5px 5px;
      border-radius: 4px;
      background: #9a2b20;
      color: #fff6e2;
      letter-spacing: 0.5px;
      font-weight: 600;
      border: 1px solid rgba(245, 206, 128, 0.45);
    }
    .sig-tag-name {
      font-size: 12.5px;
      font-weight: 600;
      letter-spacing: 1px;
    }
    .sig-tag-dist {
      font-size: 11px;
      color: rgba(236, 206, 142, 0.88);
      font-variant-numeric: tabular-nums;
    }
    .sig-tag.theme-main .sig-tag-dist {
      color: #6c5636;
    }
    .sig-tag-stem {
      width: 1px;
      height: 15px;
      background: linear-gradient(180deg, rgba(238, 200, 118, 0.82), rgba(238, 200, 118, 0.18));
    }
    .sig-tag-dot {
      width: 6px;
      height: 6px;
      transform: rotate(45deg);
      background: #f5d07a;
      box-shadow: 0 0 8px rgba(255, 214, 118, 0.85);
      border: 1px solid rgba(255, 248, 224, 0.85);
    }

    /* 可步入殿宇直达面板 */
    .sig-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 46;
      background: rgba(14, 12, 10, 0.54);
      backdrop-filter: blur(6px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 18px;
      font-family: "Songti SC", "Noto Serif SC", "STSong", "SimSun", Georgia, serif;
    }
    .sig-modal-backdrop.open {
      display: flex;
    }
    .sig-modal-card {
      width: min(560px, 94vw);
      max-height: 86vh;
      display: flex;
      flex-direction: column;
      background: linear-gradient(180deg, #f3e9d3, #e6d7b7);
      border: 2px solid #9d763a;
      border-radius: 14px;
      color: #2b2117;
      box-shadow: 0 22px 54px rgba(0, 0, 0, 0.44);
      overflow: hidden;
    }
    .sig-modal-head {
      padding: 16px 20px 12px;
      border-bottom: 1px solid rgba(138, 104, 52, 0.26);
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      background: rgba(255, 250, 238, 0.45);
    }
    .sig-modal-kicker {
      font-size: 11px;
      letter-spacing: 2.2px;
      color: #8c2c20;
      margin: 0 0 3px;
    }
    .sig-modal-title {
      margin: 0;
      font-size: 21px;
      letter-spacing: 3px;
      color: #3a2314;
    }
    .sig-modal-sub {
      margin: 4px 0 0;
      font-size: 12px;
      color: #5f4c36;
    }
    .sig-modal-close {
      background: rgba(48, 34, 22, 0.10);
      border: 1px solid rgba(122, 92, 46, 0.36);
      border-radius: 8px;
      padding: 6px 11px;
      color: #362718;
      font-size: 12.5px;
      font-family: inherit;
      cursor: pointer;
      white-space: nowrap;
    }
    .sig-modal-close:hover {
      background: rgba(140, 44, 32, 0.14);
      border-color: #8c2c20;
      color: #7c2218;
    }
    .sig-modal-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 20px;
      background: rgba(154, 118, 58, 0.08);
      border-bottom: 1px solid rgba(138, 104, 52, 0.18);
      font-size: 12.5px;
      color: #4f3d29;
    }
    .sig-toggle-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border-radius: 999px;
      border: 1px solid rgba(138, 104, 52, 0.45);
      background: rgba(255, 250, 238, 0.84);
      color: #3a2a1a;
      font-size: 12px;
      font-family: inherit;
      cursor: pointer;
      transition: all 0.16s ease;
    }
    .sig-toggle-btn.active {
      background: #8e2e22;
      border-color: #c8963c;
      color: #fff6e2;
    }
    .sig-modal-list {
      padding: 12px 18px 18px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .sig-entry-btn {
      width: 100%;
      text-align: left;
      background: rgba(255, 251, 241, 0.86);
      border: 1px solid rgba(138, 104, 52, 0.34);
      border-radius: 10px;
      padding: 12px 14px;
      cursor: pointer;
      font-family: inherit;
      color: #2b2117;
      display: flex;
      flex-direction: column;
      gap: 5px;
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease, background 0.14s ease;
    }
    .sig-entry-btn:hover {
      background: #fffcf4;
      border-color: #9e2f24;
      box-shadow: 0 6px 18px rgba(108, 68, 28, 0.14);
      transform: translateY(-1px);
    }
    .sig-entry-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .sig-entry-title-wrap {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .sig-entry-seal {
      font-size: 10.5px;
      padding: 2px 6px;
      border-radius: 4px;
      background: #962c20;
      color: #fff6e2;
      letter-spacing: 0.6px;
      font-weight: 600;
    }
    .sig-entry-seal.is-court {
      background: #2f6b58;
    }
    .sig-entry-name {
      font-size: 15.5px;
      font-weight: 700;
      letter-spacing: 1px;
      color: #2c1d12;
    }
    .sig-entry-region {
      font-size: 11.5px;
      color: #775f40;
    }
    .sig-entry-dist {
      font-size: 11.5px;
      color: #826234;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .sig-entry-desc {
      font-size: 12.5px;
      line-height: 1.5;
      color: #544330;
    }
    .sig-entry-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-top: 2px;
      font-size: 11.5px;
      color: #8e2e22;
      font-weight: 600;
    }
  `;
  document.head.appendChild(style);
}

/**
 * 依据 buildSongYamenCompound 返回的实际落位参数，精准计算三进北宋官衙「明镜高悬」正堂的可步入导引坐标。
 */
export function computeYamenEnterableEntry({ id, name, shortName, region, desc, yamen }) {
  if (!yamen) return null;
  const s = yamen.scale ?? 1;
  const yaw = yamen.yaw ?? 0;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);
  const toW = (lx, lz) => [yamen.x + (lx * cY + lz * sY) * s, yamen.z + (-lx * sY + lz * cY) * s];
  const baseG = yamen.y ?? 2.6;
  const [doorX, doorZ] = toW(0, -3.25);
  const [labelX, labelZ] = toW(0, -7.6);
  // 精准落位于正堂崇台石阶顶前坪 (local z = -2.80)，彻底越过院中戒石亭坊，第三人称镜头无遮挡直望「明镜高悬」大敞公堂！
  const [arrX, arrZ] = toW(0, -2.80);
  return {
    id,
    name,
    shortName: shortName || name,
    seal: '室内精装',
    sealShort: '可步入',
    region,
    desc,
    doorPos: [doorX, baseG + 0.96 * s, doorZ],
    labelPos: [labelX, baseG + 9.4 * s, labelZ],
    arrivalPos: [arrX, baseG + 0.96 * s + 0.14, arrZ],
    arrivalYaw: yaw,
    haloRadius: Math.max(1.55, Math.min(2.6, 1.55 * s)),
  };
}

/**
 * 依据 buildSongConfucianTemple 返回的实际落位参数，精准计算北宋文庙「大成宝殿」的可步入导引坐标。
 */
export function computeConfucianTempleEnterableEntry({ id, name, shortName, region, desc, wenmiao }) {
  if (!wenmiao) return null;
  const s = wenmiao.scale ?? 1;
  const yaw = wenmiao.yaw ?? 0;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);
  const toW = (lx, lz) => [wenmiao.x + (lx * cY + lz * sY) * s, wenmiao.z + (-lx * sY + lz * cY) * s];
  const baseG = wenmiao.y ?? 2.6;
  const [doorX, doorZ] = toW(0, -2.25);
  const [labelX, labelZ] = toW(0, -6.8);
  // 精准落位于丹墀月台前坪 (local z = -1.65)，抬头直望敞开「大成宝殿」内至圣先师孔子与颜曾思孟四配圣像！
  const [arrX, arrZ] = toW(0, -1.65);
  return {
    id,
    name,
    shortName: shortName || name,
    seal: '文庙圣殿',
    sealShort: '大成殿',
    region,
    desc,
    doorPos: wenmiao.doorPos ?? [doorX, baseG + 1.15 * s, doorZ],
    labelPos: wenmiao.labelPos ?? [labelX, baseG + 10.6 * s, labelZ],
    arrivalPos: wenmiao.arrivalPos ?? [arrX, baseG + 1.15 * s + 0.14, arrZ],
    arrivalYaw: yaw,
    haloRadius: Math.max(1.75, Math.min(2.85, 1.75 * s)),
  };
}

/**
 * 依据 createSongMountainSanctuaries 返回的实际落位参数，精准计算深山古刹「大雄宝殿」的可步入导引坐标。
 */
export function computeTempleEnterableEntry({ id, name, shortName, region, desc, temple }) {
  if (!temple) return null;
  const yaw = temple.yaw ?? 0;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);
  const toW = (lx, lz) => [temple.x + lx * cY + lz * sY, temple.z - lx * sY + lz * cY];
  const baseY = temple.y ?? 20;
  const yRear = temple.yRear ?? 1.4;
  const hallFloorY = temple.hallFloorY ?? (yRear + 0.86);
  const [doorX, doorZ] = toW(0, -3.75);
  const [labelX, labelZ] = toW(0, -8.8);
  const [arrX, arrZ] = toW(0, -1.55);
  return {
    id,
    name,
    shortName: shortName || name,
    seal: '室内精装',
    sealShort: '可步入',
    region,
    desc,
    doorPos: [doorX, baseY + hallFloorY, doorZ],
    labelPos: [labelX, baseY + hallFloorY + 12.2, labelZ],
    arrivalPos: [arrX, baseY + yRear + 0.16, arrZ],
    arrivalYaw: yaw,
    haloRadius: 2.15,
  };
}

/**
 * 依据 createSongMountainSanctuaries 返回的道宫实际落位参数，精准计算深山三进玄门道宫「三清宝殿」可步入导引坐标。
 */
export function computeAbbeyEnterableEntry({ id, name, shortName, region, desc, abbey }) {
  if (!abbey) return null;
  const yaw = abbey.yaw ?? 0;
  const cY = Math.cos(yaw), sY = Math.sin(yaw);
  const toW = (lx, lz) => [abbey.x + lx * cY + lz * sY, abbey.z - lx * sY + lz * cY];
  const baseY = abbey.y ?? 20;
  const yRear = abbey.yRear ?? 1.4;
  const hallFloorY = abbey.hallFloorY ?? (yRear + 0.86);
  const [doorX, doorZ] = toW(0, -3.75);
  const [labelX, labelZ] = toW(0, -8.8);
  const [arrX, arrZ] = toW(0, -1.55);
  return {
    id,
    name,
    shortName: shortName || name,
    seal: '玄门道宫',
    sealShort: '可步入',
    region,
    desc,
    doorPos: [doorX, baseY + hallFloorY, doorZ],
    labelPos: [labelX, baseY + hallFloorY + 12.2, labelZ],
    arrivalPos: [arrX, baseY + yRear + 0.16, arrZ],
    arrivalYaw: yaw,
    haloRadius: 2.15,
  };
}

/**
 * 创建宋韵可步入殿宇双轨导引系统（3D 门口淡金光环 + 2D 中近距宋风名签 + 直达步入清单面板）。
 */
export function createSongInteriorGuide({
  scene,
  appEl = typeof document !== 'undefined' ? document.body : null,
  entries = [],
  theme = 'bianliang',
  onEnterHall = null,
  onToggleEnabled = null,
  defaultEnabled = true,
} = {}) {
  const validEntries = (entries || []).filter(Boolean);
  let enabled = loadGuideEnabledPreference(defaultEnabled);
  let panelOpen = false;
  let lastPlayerPos = [0, 0, 0];

  // 1) 3D 门口地面淡金涟漪光环 + 轻纱门扉光幕（独立挂于 scene，零占用 staticGroup 合批槽位！）
  const beaconRoot = new THREE.Group();
  beaconRoot.name = 'song-interior-guide-beacons';
  const beaconItems = [];
  let haloTex = null;
  let veilTex = null;

  if (scene && validEntries.length > 0 && typeof document !== 'undefined') {
    haloTex = createSongHaloTexture();
    veilTex = createDoorVeilTexture();
    for (let i = 0; i < validEntries.length; i++) {
      const e = validEntries[i];
      const r = e.haloRadius ?? 2.2;
      const g = new THREE.Group();
      g.name = `interior-beacon-${e.id}`;
      g.position.set(e.doorPos[0], e.doorPos[1] + 0.05, e.doorPos[2]);

      const ringMat = new THREE.MeshBasicMaterial({
        map: haloTex,
        color: 0xffdf92,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const ringGeo = new THREE.PlaneGeometry(r * 2.15, r * 2.15);
      ringGeo.rotateX(-Math.PI * 0.5);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.renderOrder = 6;
      ringMesh.frustumCulled = false;
      g.add(ringMesh);

      const veilMat = new THREE.MeshBasicMaterial({
        map: veilTex,
        color: 0xffe49e,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const veilGeo = new THREE.CylinderGeometry(r * 0.66, r * 0.72, 1.55, 24, 1, true);
      const veilMesh = new THREE.Mesh(veilGeo, veilMat);
      veilMesh.position.y = 0.76;
      veilMesh.renderOrder = 6;
      veilMesh.frustumCulled = false;
      g.add(veilMesh);

      beaconRoot.add(g);
      beaconItems.push({ entry: e, group: g, ringMesh, ringMat, veilMesh, veilMat, phase: i * 1.17 });
    }
    scene.add(beaconRoot);
  }

  // 2) 2D 中近距宋风名签浮层 & 3) 可步入殿宇直达面板
  let tagsLayerEl = null;
  const tagNodes = [];
  let modalEl = null;
  let listEl = null;
  let toggleBtnEl = null;
  const distSpanById = new Map();

  const syncToggleUI = () => {
    if (toggleBtnEl) {
      toggleBtnEl.classList.toggle('active', enabled);
      toggleBtnEl.textContent = enabled ? '光环与名签：已开启' : '光环与名签：已关闭';
    }
    if (!enabled) {
      beaconRoot.visible = false;
      for (let i = 0; i < tagNodes.length; i++) {
        tagNodes[i].el.style.visibility = 'hidden';
        tagNodes[i].el.style.opacity = '0';
      }
    }
    onToggleEnabled?.(enabled);
  };

  if (typeof document !== 'undefined' && appEl && validEntries.length > 0) {
    ensureGuideStylesInjected();

    tagsLayerEl = document.createElement('div');
    tagsLayerEl.className = 'sig-tags-layer';
    for (let i = 0; i < validEntries.length; i++) {
      const e = validEntries[i];
      const el = document.createElement('div');
      el.className = `sig-tag theme-${theme}`;
      el.innerHTML = `
        <div class="sig-tag-pill">
          <span class="sig-tag-seal">${e.sealShort || '可步入'}</span>
          <span class="sig-tag-name">${e.shortName || e.name}</span>
          <span class="sig-tag-dist"></span>
        </div>
        <span class="sig-tag-stem"></span>
        <span class="sig-tag-dot"></span>
      `;
      tagsLayerEl.appendChild(el);
      tagNodes.push({
        entry: e,
        el,
        distEl: el.querySelector('.sig-tag-dist'),
        lastDistText: '',
      });
    }
    appEl.appendChild(tagsLayerEl);

    modalEl = document.createElement('div');
    modalEl.className = 'sig-modal-backdrop';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', '可步入精装殿宇清单');
    modalEl.innerHTML = `
      <div class="sig-modal-card">
        <div class="sig-modal-head">
          <div>
            <p class="sig-modal-kicker">殿宇雅赏 · 跨槛入室</p>
            <h2 class="sig-modal-title">可步入精装殿宇</h2>
            <p class="sig-modal-sub">择一殿宇，一键直抵敞开正门前并自动落地漫步，抬步即可入内游赏陈设。</p>
          </div>
          <button type="button" class="sig-modal-close">收起 (Esc)</button>
        </div>
        <div class="sig-modal-toolbar">
          <span>共收录 <strong>${validEntries.length}</strong> 处可步入实景殿宇</span>
          <button type="button" class="sig-toggle-btn"></button>
        </div>
        <div class="sig-modal-list"></div>
      </div>
    `;
    listEl = modalEl.querySelector('.sig-modal-list');
    toggleBtnEl = modalEl.querySelector('.sig-toggle-btn');

    for (const e of validEntries) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sig-entry-btn';
      btn.dataset.hallId = e.id;
      const sealCls = e.seal === '入苑赏舞' ? 'sig-entry-seal is-court' : 'sig-entry-seal';
      btn.innerHTML = `
        <div class="sig-entry-top">
          <span class="sig-entry-title-wrap">
            <span class="${sealCls}">${e.seal || '室内精装'}</span>
            <span class="sig-entry-name">${e.name}</span>
            <span class="sig-entry-region">${e.region || ''}</span>
          </span>
          <span class="sig-entry-dist"></span>
        </div>
        <div class="sig-entry-desc">${e.desc || ''}</div>
        <div class="sig-entry-foot">
          <span>自动切换「落地漫步」正对敞门</span>
          <span>直抵门前步入 →</span>
        </div>
      `;
      const dSpan = btn.querySelector('.sig-entry-dist');
      distSpanById.set(e.id, dSpan);
      btn.addEventListener('click', () => {
        closePanel();
        onEnterHall?.(e);
      });
      listEl.appendChild(btn);
    }

    modalEl.querySelector('.sig-modal-close').addEventListener('click', () => closePanel());
    modalEl.addEventListener('click', ev => {
      if (ev.target === modalEl) closePanel();
    });
    toggleBtnEl.addEventListener('click', () => setEnabled(!enabled));
    appEl.appendChild(modalEl);
    syncToggleUI();
  }

  function refreshPanelDistances(playerPos = lastPlayerPos) {
    if (!playerPos) return;
    const px = playerPos[0] ?? 0;
    const pz = playerPos[2] ?? 0;
    for (const e of validEntries) {
      const span = distSpanById.get(e.id);
      if (!span) continue;
      const d = Math.hypot(e.doorPos[0] - px, e.doorPos[2] - pz);
      span.textContent = d >= 1000 ? `距此 ${(d / 1000).toFixed(1)} 公里` : `距此 ${Math.round(d)} 米`;
    }
  }

  function openPanel(playerPos = null) {
    if (playerPos) lastPlayerPos = playerPos;
    refreshPanelDistances(lastPlayerPos);
    panelOpen = true;
    modalEl?.classList.add('open');
  }

  function closePanel() {
    panelOpen = false;
    modalEl?.classList.remove('open');
  }

  function togglePanel(playerPos = null) {
    if (panelOpen) closePanel();
    else openPanel(playerPos);
    return panelOpen;
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    saveGuideEnabledPreference(enabled);
    syncToggleUI();
    return enabled;
  }

  const _proj = new THREE.Vector3();

  function update(dt, elapsed, camera, playerPos, { hidden = false, walking = false } = {}) {
    if (playerPos) lastPlayerPos = playerPos;
    const showWorldGuides = enabled && !hidden && !panelOpen && validEntries.length > 0;
    beaconRoot.visible = showWorldGuides;

    if (!showWorldGuides || !camera) {
      for (let i = 0; i < tagNodes.length; i++) {
        if (tagNodes[i].el.style.visibility !== 'hidden') {
          tagNodes[i].el.style.visibility = 'hidden';
          tagNodes[i].el.style.opacity = '0';
        }
      }
      return;
    }

    const px = playerPos?.[0] ?? camera.position.x;
    const py = playerPos?.[1] ?? camera.position.y;
    const pz = playerPos?.[2] ?? camera.position.z;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

    // 1) 更新门口淡金光环与轻纱光幕
    for (let i = 0; i < beaconItems.length; i++) {
      const b = beaconItems[i];
      const e = b.entry;
      const dist = Math.hypot(e.doorPos[0] - px, e.doorPos[1] - py, e.doorPos[2] - pz);
      const nearFade = smoothstep(2.2, 4.2, dist);
      const farFade = 1.0 - (walking ? smoothstep(19,32,dist) : smoothstep(74,121,dist));
      const vis = nearFade * farFade;
      b.group.visible = vis > 0.01;
      if (!b.group.visible) continue;
      const pulse = 0.86 + 0.14 * Math.sin(elapsed * 2.1 + b.phase);
      b.ringMesh.rotation.y = elapsed * 0.24 + b.phase;
      const sc = 0.96 + 0.05 * Math.sin(elapsed * 1.9 + b.phase);
      b.ringMesh.scale.set(sc, 1, sc);
      b.ringMat.opacity = 0.76 * vis * pulse;
      b.veilMat.opacity = 0.34 * vis * pulse;
    }

    // 徒步时只标注附近可走入的殿门，飞行时留出降落距离。
    let minDoorDist = Infinity;
    for (let i = 0; i < tagNodes.length; i++) {
      const e = tagNodes[i].entry;
      const d = Math.hypot(e.doorPos[0] - px, e.doorPos[1] - py, e.doorPos[2] - pz);
      if (d < minDoorDist) minDoorDist = d;
    }
    const bgSuppress = smoothstep(16, 24, minDoorDist);
    const farOverlapSuppress = smoothstep(34, 48, minDoorDist);
    for (let i = 0; i < tagNodes.length; i++) {
      const node = tagNodes[i];
      const e = node.entry;
      const dist = Math.hypot(e.doorPos[0] - px, e.doorPos[1] - py, e.doorPos[2] - pz);
      const fadeIn = smoothstep(11, 22, dist);
      const fadeOut = 1.0 - (walking ? smoothstep(29,49,dist) : smoothstep(92,148,dist));
      let nearPriorityMul = dist > minDoorDist + 14 ? bgSuppress : 1.0;
      if (dist > 95 && minDoorDist < 40) nearPriorityMul *= farOverlapSuppress;
      const alpha = fadeIn * fadeOut * nearPriorityMul;
      if (alpha < 0.02) {
        if (node.el.style.visibility !== 'hidden') {
          node.el.style.visibility = 'hidden';
          node.el.style.opacity = '0';
        }
        continue;
      }

      _proj.set(e.labelPos[0], e.labelPos[1], e.labelPos[2]);
      _proj.project(camera);
      const sx = (_proj.x * 0.5 + 0.5) * vw;
      const sy = (-_proj.y * 0.5 + 0.5) * vh;
      if (_proj.z>1 || _proj.z< -1 || sx<57 || sx>vw-57 || sy<105 || sy>vh-76) {
        if (node.el.style.visibility !== 'hidden') {
          node.el.style.visibility = 'hidden';
          node.el.style.opacity = '0';
        }
        continue;
      }

      const dText = `${Math.round(dist)}m`;
      if (node.lastDistText !== dText) {
        node.lastDistText = dText;
        node.distEl.textContent = dText;
      }
      node.el.style.visibility = 'visible';
      node.el.style.opacity = alpha.toFixed(3);
      node.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

  function dispose() {
    closePanel();
    if (beaconRoot.parent) beaconRoot.parent.remove(beaconRoot);
    for (const b of beaconItems) {
      b.ringMesh.geometry?.dispose?.();
      b.ringMat?.dispose?.();
      b.veilMesh.geometry?.dispose?.();
      b.veilMat?.dispose?.();
    }
    beaconItems.length = 0;
    haloTex?.dispose?.();
    veilTex?.dispose?.();
    haloTex = null;
    veilTex = null;
    tagsLayerEl?.remove?.();
    modalEl?.remove?.();
    tagsLayerEl = null;
    modalEl = null;
  }

  return {
    entries: validEntries,
    beaconRoot,
    get enabled() { return enabled; },
    get isPanelOpen() { return panelOpen; },
    setEnabled,
    toggleEnabled: () => setEnabled(!enabled),
    openPanel,
    closePanel,
    togglePanel,
    update,
    dispose,
  };
}
