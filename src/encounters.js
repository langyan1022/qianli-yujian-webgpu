import * as THREE from 'three/webgpu';
import {
  createGoldenMistAuraMaterial,
  createGoldenMistRibbonMaterial,
  buildSwirlingMistRibbonGeo,
  createSpiritCoreGlowSprite,
  getGoldenMoteTexture,
} from './xianxia-gold-aura.js';

const ORB_RADIUS = 9;
const GATE_RADIUS = 5.2;
const LIFETIME = 75;
const TAU = Math.PI * 2;

function seeded(value) {
  const noise = Math.sin(value * 12.9898 + 7.31) * 43758.5453;
  return noise - Math.floor(noise);
}

export function createEncounters({ scene, world, ui, sim, progression, groundAt, bounds }) {
  const group = new THREE.Group();
  group.name = 'scroll-encounters';
  scene.add(group);

  // 共享半透明流金灵雾材质与三维缭绕金霞几何（彻底摒弃实心金镯子与硬边圆环）
  const orbAuraMat = createGoldenMistAuraMaterial({
    coreHex: 0xfff9e2,
    mistHex: 0xf5bd48,
    opacity: 0.92,
    innerClear: 0.12,
  });
  const gateAuraMat = createGoldenMistAuraMaterial({
    coreHex: 0xfffae6,
    mistHex: 0xf4b640,
    opacity: 0.94,
    innerClear: 0.34,
  });
  const mistRibbonMat = createGoldenMistRibbonMaterial({
    coreHex: 0xfff7d8,
    mistHex: 0xf2b238,
    opacity: 0.74,
  });

  const orbCoreOuterMat = new THREE.MeshBasicMaterial({
    color: 0xffe296,
    transparent: true,
    opacity: 0.54,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const orbCoreInnerMat = new THREE.MeshBasicMaterial({
    color: 0xfffdf0,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const orbAuraGeo = new THREE.PlaneGeometry(4.2, 4.2);
  orbAuraGeo.rotateX(-Math.PI * 0.5);
  const orbVertAuraGeo = new THREE.PlaneGeometry(3.6, 3.6);
  const orbRibbonGeoA = buildSwirlingMistRibbonGeo({
    radius: 1.38,
    heightSpan: 0.96,
    turns: 1.4,
    phase: 0,
    tiltX: 0.32,
    tiltZ: -0.24,
    halfWidth: 0.32,
  });
  const orbRibbonGeoB = buildSwirlingMistRibbonGeo({
    radius: 1.22,
    heightSpan: 0.84,
    turns: 1.3,
    phase: Math.PI,
    tiltX: -0.28,
    tiltZ: 0.26,
    halfWidth: 0.26,
  });

  const gateFaceGeo = new THREE.PlaneGeometry(9.2, 9.2);
  const gateRibbonGeoA = buildSwirlingMistRibbonGeo({
    radius: 3.35,
    heightSpan: 1.45,
    turns: 1.45,
    phase: 0,
    tiltX: Math.PI * 0.5,
    tiltZ: 0.14,
    halfWidth: 0.58,
  });
  const gateRibbonGeoB = buildSwirlingMistRibbonGeo({
    radius: 3.15,
    heightSpan: 1.35,
    turns: 1.35,
    phase: TAU / 3,
    tiltX: Math.PI * 0.5 - 0.18,
    tiltZ: -0.16,
    halfWidth: 0.48,
  });
  const gateRibbonGeoC = buildSwirlingMistRibbonGeo({
    radius: 3.55,
    heightSpan: 1.55,
    turns: 1.25,
    phase: (TAU * 2) / 3,
    tiltX: Math.PI * 0.5 + 0.16,
    tiltZ: 0.12,
    halfWidth: 0.52,
  });

  const gateMotePos = new Float32Array(24 * 3);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const r = 2.6 + (i % 5) * 0.32;
    gateMotePos[i * 3] = Math.cos(a) * r;
    gateMotePos[i * 3 + 1] = Math.sin(a) * r;
    gateMotePos[i * 3 + 2] = ((i % 3) - 1) * 0.35;
  }
  const gateMoteGeo = new THREE.BufferGeometry();
  gateMoteGeo.setAttribute('position', new THREE.BufferAttribute(gateMotePos, 3));
  const gateMoteMat = new THREE.PointsMaterial({
    size: 0.48,
    map: getGoldenMoteTexture(),
    color: 0xfff3be,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  let active = null;
  let timer = 38;
  let spawnCount = 0;

  function makeOrb() {
    const holder = new THREE.Group();
    holder.name = 'encounter-orb';

    const coreOuter = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 2), orbCoreOuterMat);
    const coreInner = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), orbCoreInnerMat);
    holder.add(coreOuter, coreInner);
    holder.add(createSpiritCoreGlowSprite({ scale: 2.9, tintHex: 0xffe89e, opacity: 0.78 }));

    const halo = new THREE.Group();
    halo.add(new THREE.Mesh(orbAuraGeo, orbAuraMat));
    const vPlane = new THREE.Mesh(orbVertAuraGeo, orbAuraMat);
    vPlane.rotation.x = 0.24;
    halo.add(vPlane);
    halo.add(new THREE.Mesh(orbRibbonGeoA, mistRibbonMat));
    halo.add(new THREE.Mesh(orbRibbonGeoB, mistRibbonMat));
    holder.add(halo);

    return { holder, halo, kind: 'orb' };
  }

  function makeGate() {
    const holder = new THREE.Group();
    holder.name = 'encounter-gate';

    const veil = new THREE.Mesh(gateFaceGeo, gateAuraMat);
    holder.add(veil);

    const halo = new THREE.Group();
    halo.add(new THREE.Mesh(gateRibbonGeoA, mistRibbonMat));
    halo.add(new THREE.Mesh(gateRibbonGeoB, mistRibbonMat));
    halo.add(new THREE.Mesh(gateRibbonGeoC, mistRibbonMat));
    halo.add(new THREE.Points(gateMoteGeo, gateMoteMat));
    holder.add(halo);

    return { holder, halo, veil, kind: 'gate' };
  }

  function spotAhead(player, distance, lateral) {
    const yaw = player.yaw ?? 0;
    const forwardX = Math.sin(yaw), forwardZ = -Math.cos(yaw);
    const sideX = Math.cos(yaw), sideZ = Math.sin(yaw);
    const x = player.position[0] + forwardX * distance + sideX * lateral;
    const z = player.position[2] + forwardZ * distance + sideZ * lateral;
    return { x, z };
  }

  function spawn(kind) {
    if (active) return active;
    const player = sim.state.player;
    const type = kind ?? (seeded(spawnCount + 3) < .58 ? 'orb' : 'gate');
    let place = null;
    for (let attempt = 0; attempt < 12 && !place; attempt++) {
      const distance = 130 + seeded(spawnCount * 7 + attempt) * 110;
      const lateral = (seeded(spawnCount * 11 + attempt) - .5) * 140;
      const spot = spotAhead(player, distance, lateral);
      if (Math.abs(spot.x) > bounds.max[0] - 40 || Math.abs(spot.z) > bounds.max[2] - 40) continue;
      if (groundAt(spot.x, spot.z) > -.2) continue;
      place = { x: spot.x, z: spot.z, y: 14 + seeded(spawnCount * 13 + attempt) * 26 };
    }
    if (!place) return null;
    const model = type === 'orb' ? makeOrb() : makeGate();
    model.holder.position.set(place.x, place.y, place.z);
    if (type === 'gate') {
      model.holder.rotation.y = player.yaw ?? 0;
    }
    group.add(model.holder);
    active = { ...model, age: 0, y: place.y, x: place.x, z: place.z };
    spawnCount++;
    timer = 58 + seeded(spawnCount) * 30;
    return active;
  }

  function remove(quiet = false) {
    if (!active) return;
    group.remove(active.holder);
    active = null;
    if (!quiet) timer = 60 + seeded(spawnCount + 5) * 28;
  }

  function update(dt, player) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('奇遇时间必须是非负有限数值');
    if (dt === 0) return;
    timer -= dt;
    if (!active && timer <= 0) spawn();
    if (!active) return;
    active.age += dt;
    orbAuraMat.uniforms.uTime.value = active.age;
    gateAuraMat.uniforms.uTime.value = active.age;
    mistRibbonMat.uniforms.uTime.value = active.age;

    active.halo.rotation.z += dt * .48;
    active.holder.position.y = active.y + Math.sin(active.age * 1.1) * .4;
    if (active.kind === 'orb') {
      active.halo.rotation.y += dt * .72;
    } else if (active.kind === 'gate') {
      active.holder.rotation.y += dt * .22;
    }
    const distance = Math.hypot(player.position[0] - active.holder.position.x, player.position[1] - active.holder.position.y, player.position[2] - active.holder.position.z);
    if (distance < (active.kind === 'orb' ? ORB_RADIUS : GATE_RADIUS)) {
      if (active.kind === 'orb') {
        sim.refillEnergy(26);
        progression.add(30, 'orb');
        ui.toast('偶得灵光 · 剑气 +26 · 修为 +30', 2.6);
      } else {
        sim.refillEnergy(40);
        progression.add(60, 'gate');
        ui.toast('穿过云中仙门 · 剑气 +40 · 修为 +60', 2.8);
      }
      remove();
      return;
    }
    if (active.age > LIFETIME) remove(true);
  }

  return {
    group,
    update,
    spawn,
    get active() { return active; },
    get timer() { return timer; },
    state: { get kind() { return active?.kind ?? null; } },
  };
}

export { ORB_RADIUS, GATE_RADIUS, LIFETIME, TAU };
