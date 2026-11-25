import * as THREE from 'three/webgpu';
import { LANDMARKS } from './config.js';
import {
  createGoldenMistAuraMaterial,
  createGoldenMistRibbonMaterial,
  buildSwirlingMistRibbonGeo,
} from './xianxia-gold-aura.js';

const FEATURED = [
  'bay', 'bridge', 'peaks', 'islets', 'falls', 'countyTown', 'pagoda',
  'flowerSea', 'stiltHermitage', 'peachGrove', 'marketTown', 'westIsles',
  'farRiver', 'eastPeak', 'jinxiWaterCity', 'yunshuoCity', 'peachBlossomIsland',
  'yanziwu', 'mistyAncientForest', 'bailuAcademy', 'diecuiTown', 'haimenLighthouse',
];

function labelSprite(text) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(12,26,30,.62)';
  context.fillRect(0, 18, canvas.width, 60);
  context.strokeStyle = 'rgba(245,227,189,.55)';
  context.lineWidth = 2;
  context.strokeRect(1, 19, canvas.width - 2, 58);
  context.fillStyle = '#f5e3bd';
  context.font = '34px "Noto Serif SC", "Songti SC", serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(14, 2.7, 1);
  return sprite;
}

export function createViewpoints({ scene }) {
  const group = new THREE.Group();
  group.name = 'scenic-viewpoints';
  group.visible = false;
  scene.add(group);

  // 半透明流金烟霞光晕盘 + 三维环绕金雾丝带（彻底取代 15m 粗壮金镯子 TorusGeometry）
  const auraPlaneGeo = new THREE.PlaneGeometry(22.0, 22.0);
  auraPlaneGeo.rotateX(-Math.PI * 0.5);

  const ribbonGeoA = buildSwirlingMistRibbonGeo({
    radius: 7.4,
    heightSpan: 2.2,
    turns: 1.25,
    phase: 0,
    tiltX: 0.14,
    tiltZ: -0.10,
    halfWidth: 0.92,
  });
  const ribbonGeoB = buildSwirlingMistRibbonGeo({
    radius: 6.8,
    heightSpan: 1.9,
    turns: 1.15,
    phase: Math.PI,
    tiltX: -0.12,
    tiltZ: 0.13,
    halfWidth: 0.78,
  });

  const items = [];
  for (let idx = 0; idx < FEATURED.length; idx++) {
    const id = FEATURED[idx];
    const landmark = LANDMARKS.find(item => item.id === id);
    if (!landmark) continue;

    const auraMat = createGoldenMistAuraMaterial({
      coreHex: 0xfff8de,
      mistHex: 0xf4b946,
      opacity: 0.76,
      seed: idx * 1.37,
      innerClear: 0.28,
    });
    const ribbonMat = createGoldenMistRibbonMaterial({
      coreHex: 0xfff6d2,
      mistHex: 0xf0b23c,
      opacity: 0.58,
      seed: idx * 1.37,
    });

    const ring = new THREE.Group();
    ring.position.set(landmark.position[0], landmark.position[1] + 1.5, landmark.position[2]);
    const auraMesh = new THREE.Mesh(auraPlaneGeo, auraMat);
    const mistRibbonA = new THREE.Mesh(ribbonGeoA, ribbonMat);
    const mistRibbonB = new THREE.Mesh(ribbonGeoB, ribbonMat);
    ring.add(auraMesh, mistRibbonA, mistRibbonB);
    group.add(ring);

    const label = labelSprite(`取景 · ${landmark.name}`);
    if (label) {
      label.position.set(landmark.position[0], landmark.position[1] + 8.4, landmark.position[2]);
      group.add(label);
    }
    items.push({
      id,
      name: landmark.name,
      radius: landmark.radius,
      position: landmark.position,
      ring,
      auraMat,
      ribbonMat,
      label,
      found: false,
      visited: false,
    });
  }

  let time = 0;
  return {
    group,
    items,
    setVisited(ids) {
      const list = Array.isArray(ids) ? ids : [];
      for (const item of items) {
        item.visited = list.includes(item.id);
        item.auraMat.uniforms.uCoreColor.value.setHex(item.visited ? 0xe8fff2 : 0xfff8de);
        item.auraMat.uniforms.uMistColor.value.setHex(item.visited ? 0x79dba8 : 0xf4b946);
        item.auraMat.uniforms.uOpacity.value = item.visited ? 0.86 : 0.76;
        item.ribbonMat.uniforms.uCoreColor.value.setHex(item.visited ? 0xe8fff2 : 0xfff6d2);
        item.ribbonMat.uniforms.uMistColor.value.setHex(item.visited ? 0x79dba8 : 0xf0b23c);
      }
    },
    setVisible(visible) {
      group.visible = Boolean(visible);
      if (!group.visible) for (const item of items) { item.found = false; }
    },
    update(dt, playerPosition, onEnter) {
      if (!group.visible) return null;
      time += dt;
      let entered = null;
      for (const item of items) {
        item.auraMat.uniforms.uTime.value = time;
        item.ribbonMat.uniforms.uTime.value = time;
        item.ring.position.y = item.position[1] + 1.5 + Math.sin(time * 1.3 + item.position[0] * .01) * .5;
        item.ring.rotation.y = time * .28;
        if (item.label) item.label.position.y = item.position[1] + 8.4 + Math.sin(time * .9 + item.position[2] * .01) * .35;
        if (item.found) continue;
        const dx = playerPosition[0] - item.position[0], dz = playerPosition[2] - item.position[2];
        if (Math.hypot(dx, dz) < item.radius * .42) {
          item.found = true;
          entered = item;
          onEnter?.(item);
        }
      }
      return entered;
    },
  };
}
