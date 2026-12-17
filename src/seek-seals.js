import * as THREE from 'three/webgpu';
import { createInstancedParticleSprite } from './tsl/material-base.js';
import {
  createGoldenMistAuraMaterial,
  createGoldenMistRibbonMaterial,
  buildSwirlingMistRibbonGeo,
  createSpiritCoreGlowSprite,
  getGoldenMoteTexture,
} from './xianxia-gold-aura.js';

export const SEAL_RADIUS = 8;
const SEAL_LIMIT = 24;

export function selectSealSites(sites, anchors = []) {
  const anchorSeals = anchors.map((anchor, index) => ({
    id: `seal-anchor-${index}`,
    x: anchor.x,
    z: anchor.z,
    scrollX: anchor.scrollX ?? index,
    kind: 'anchor',
  }));
  const candidates = sites
    .filter(site => ['village', 'estate', 'pavilion', 'mill', 'long-bridge', 'water-village'].includes(site.kind))
    .sort((a, b) => a.scrollX - b.scrollX);
  const chosen = [...anchorSeals];
  const stride = Math.max(1, Math.floor(candidates.length / Math.max(1, SEAL_LIMIT - chosen.length)));
  for (let index = 0; index < candidates.length && chosen.length < SEAL_LIMIT; index += stride) chosen.push(candidates[index]);
  return chosen.slice(0, SEAL_LIMIT).map((site, index) => ({
    id: site.id ?? `seal-${index}`,
    x: site.x,
    z: site.z,
    scrollX: site.scrollX,
    kind: site.kind,
  }));
}

export function reachedSeal(position, seal, radius = SEAL_RADIUS) {
  return Math.hypot(position[0] - seal.x, position[1] - seal.y, position[2] - seal.z) < radius;
}

export function createSeekSeals({ scene, sites, anchors = [], groundAt, onCollect, onProgress }) {
  const selected = selectSealSites(sites, anchors);
  const group = new THREE.Group();
  group.name = 'scroll-seals';
  scene.add(group);

  // 共享仙宝灵印几何与半透明金色雾气着色器（彻底摒弃实心金镯子与死板方砖）
  const auraPlaneGeo = new THREE.PlaneGeometry(3.8, 3.8);
  auraPlaneGeo.rotateX(-Math.PI * 0.5);

  const verticalAuraGeo = new THREE.PlaneGeometry(3.2, 3.2);

  const coreOuterGeo = new THREE.OctahedronGeometry(0.38, 0);
  coreOuterGeo.scale(0.76, 1.42, 0.76);
  const coreInnerGeo = new THREE.OctahedronGeometry(0.22, 1);
  coreInnerGeo.scale(0.82, 1.28, 0.82);

  const coreOuterMat = new THREE.MeshBasicMaterial({
    color: 0xffdf8e,
    transparent: true,
    opacity: 0.56,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const coreInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfffbe6,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const mistAuraMat = createGoldenMistAuraMaterial({
    coreHex: 0xfff9e2,
    mistHex: 0xf4b944,
    opacity: 0.90,
    innerClear: 0.14,
  });
  const mistRibbonMat = createGoldenMistRibbonMaterial({
    coreHex: 0xfff7d6,
    mistHex: 0xf0af36,
    opacity: 0.72,
  });

  const ribbonGeoA = buildSwirlingMistRibbonGeo({
    radius: 1.18,
    heightSpan: 0.85,
    turns: 1.35,
    phase: 0,
    tiltX: 0.34,
    tiltZ: -0.22,
    halfWidth: 0.28,
  });
  const ribbonGeoB = buildSwirlingMistRibbonGeo({
    radius: 1.04,
    heightSpan: 0.72,
    turns: 1.25,
    phase: Math.PI,
    tiltX: -0.30,
    tiltZ: 0.26,
    halfWidth: 0.24,
  });

  // 环绕宝物的微尘金星粒子 (12 粒)
  const motePos = new Float32Array(12 * 3);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 0.65 + (i % 4) * 0.26;
    motePos[i * 3] = Math.cos(a) * r;
    motePos[i * 3 + 1] = ((i % 5) - 2) * 0.28;
    motePos[i * 3 + 2] = Math.sin(a) * r;
  }
  const {sprite: sealMotes} = createInstancedParticleSprite({
    name: 'sealMotes',
    positions: motePos,
    count: motePos.length / 3,
    materialOptions: {
      size: 0.34, map: getGoldenMoteTexture(), color: 0xfff2ba,
      opacity: .88, blending: THREE.AdditiveBlending,
    },
  });

  const seals = selected.map((site, index) => {
    const base = groundAt(site.x, site.z);
    const y = Math.max(base, 1) + 7.2 + (index % 3) * .5;
    const seal = { ...site, y };
    const holder = new THREE.Group();
    holder.position.set(site.x, y, site.z);

    // 1) 悬浮半透明金玉灵印双层光核 + 柔光金晕
    const coreGroup = new THREE.Group();
    coreGroup.add(new THREE.Mesh(coreOuterGeo, coreOuterMat));
    coreGroup.add(new THREE.Mesh(coreInnerGeo, coreInnerMat));
    coreGroup.add(createSpiritCoreGlowSprite({ scale: 2.35, tintHex: 0xffe696, opacity: 0.68 }));
    holder.add(coreGroup);

    // 2) 半透明金色雾气光晕盘（水平 + 微倾交错，无论平飞或俯瞰皆饱满通透）
    const horizAura = new THREE.Mesh(auraPlaneGeo, mistAuraMat);
    holder.add(horizAura);

    const tiltedAura = new THREE.Mesh(verticalAuraGeo, mistAuraMat);
    tiltedAura.rotation.x = 0.28;
    holder.add(tiltedAura);

    // 3) 三维盘旋缭绕金色雾气飘带 + 星屑
    const mistSwirl = new THREE.Group();
    mistSwirl.add(new THREE.Mesh(ribbonGeoA, mistRibbonMat));
    mistSwirl.add(new THREE.Mesh(ribbonGeoB, mistRibbonMat));
    mistSwirl.add(sealMotes.clone(false));
    holder.add(mistSwirl);

    group.add(holder);
    return { ...seal, holder, coreGroup, mistSwirl, tiltedAura };
  });

  const collected = new Set();
  try {
    const stored = JSON.parse(localStorage.getItem('qianli-seals') ?? '[]');
    if (Array.isArray(stored)) for (const id of stored) if (seals.some(seal => seal.id === id)) collected.add(id);
  } catch (error) {
    collected.clear();
  }
  for (const seal of seals) seal.holder.visible = !collected.has(seal.id);
  onProgress?.(collected.size, seals.length);

  const noopSealMatrix = () => {};
  const SEAL_VIS_R2 = 880 * 880;
  let elapsed = 0;
  function update(dt, playerPosition) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('寻胜动画时间必须是非负有限数值');
    if (dt === 0) return;
    elapsed += dt;
    mistAuraMat.uniforms.uTime.value = elapsed;
    mistRibbonMat.uniforms.uTime.value = elapsed;

    const hasPos = Array.isArray(playerPosition) && Number.isFinite(playerPosition[0]) && Number.isFinite(playerPosition[2]);
    const px = hasPos ? playerPosition[0] : 0;
    const pz = hasPos ? playerPosition[2] : 0;

    for (const seal of seals) {
      if (collected.has(seal.id)) {
        if (seal.holder.visible) {
          seal.holder.visible = false;
          seal.holder.updateMatrixWorld = noopSealMatrix;
        }
        continue;
      }
      if (hasPos) {
        const dx = seal.x - px, dz = seal.z - pz;
        const inRange = dx * dx + dz * dz <= SEAL_VIS_R2;
        if (seal.holder.visible !== inRange) {
          seal.holder.visible = inRange;
          if (!inRange) seal.holder.updateMatrixWorld = noopSealMatrix;
          else if (seal.holder.updateMatrixWorld === noopSealMatrix) {
            delete seal.holder.updateMatrixWorld;
            seal.holder.updateMatrixWorld(true);
          }
        }
        if (!inRange) continue;
      } else if (!seal.holder.visible) {
        continue;
      }
      const phase = seal.x * .01 + seal.z * .007;
      seal.holder.position.y = seal.y + Math.sin(elapsed * 1.35 + phase) * .36;
      seal.coreGroup.rotation.y = elapsed * 1.15 + phase;
      seal.mistSwirl.rotation.y = -elapsed * 0.72 + phase;
      seal.tiltedAura.rotation.y = elapsed * 0.45 - phase;

      if (hasPos && reachedSeal(playerPosition, seal)) {
        collected.add(seal.id);
        seal.holder.visible = false;
        seal.holder.updateMatrixWorld = noopSealMatrix;
        try { localStorage.setItem('qianli-seals', JSON.stringify([...collected])); } catch (error) { /* 本地存储不可用时只在本次会话生效 */ }
        onCollect?.(collected.size, seals.length, seal);
        onProgress?.(collected.size, seals.length);
      }
    }
  }

  return { group, seals, collected, update };
}
