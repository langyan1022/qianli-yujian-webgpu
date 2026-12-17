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
  context.strokeStyle = 'rgba(12,36,36,.68)';
  context.lineJoin = 'round';
  context.lineWidth = 5;
  context.shadowColor = '#103435';
  context.shadowBlur = 8;
  context.fillStyle = '#f6f5df';
  context.font = '46px "Noto Serif SC", "Songti SC", serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.strokeText(text, canvas.width / 2, 50);
  context.fillText(text, canvas.width / 2, 50);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(9, 1.688, 1);
  return sprite;
}

export function createViewpoints({ scene }) {
  const group = new THREE.Group();
  group.name = 'scenic-viewpoints';
  group.visible = false;
  scene.add(group);

  // Nearby photo markers use short wisps of jade. Reserve the large gold
  // circles for functional portals.
  const auraPlaneGeo = new THREE.PlaneGeometry(22.0, 22.0);
  auraPlaneGeo.rotateX(-Math.PI * 0.5);

  const ribbonGeoA = buildSwirlingMistRibbonGeo({
    radius: 4.7,
    heightSpan: 5.1,
    turns: .61,
    phase: 0,
    tiltX: 0.14,
    tiltZ: -0.10,
    halfWidth: 0.92,
  });
  const ribbonGeoB = buildSwirlingMistRibbonGeo({
    radius: 4.33,
    heightSpan: 4.61,
    turns: .55,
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
      coreHex: 0xe7fff8,
      mistHex: 0x76d4d2,
      opacity: 0.76,
      seed: idx * 1.37,
      innerClear: 0.28,
    });
    const ribbonMat = createGoldenMistRibbonMaterial({
      coreHex: 0xe7fff8,
      mistHex: 0x76d4d2,
      opacity: 0.58,
      seed: idx * 1.37,
    });

    const ring = new THREE.Group();
    ring.position.set(landmark.position[0], landmark.position[1] + 1.5, landmark.position[2]);
    ring.scale.setScalar(.57);
    const auraMesh = new THREE.Mesh(auraPlaneGeo, auraMat);
    const mistRibbonA = new THREE.Mesh(ribbonGeoA, ribbonMat);
    const mistRibbonB = new THREE.Mesh(ribbonGeoB, ribbonMat);
    ring.add(auraMesh, mistRibbonA, mistRibbonB);
    group.add(ring);

    const label = labelSprite(`取景 · ${landmark.name}`);
    if (label) {
      label.position.set(landmark.position[0], landmark.position[1] + 5.35, landmark.position[2]);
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

  let time = 0, active = false;
  return {
    group,
    items,
    setVisited(ids) {
      const list = Array.isArray(ids) ? ids : [];
      for (const item of items) {
        item.visited = list.includes(item.id);
        item.auraMat.uniforms.uCoreColor.value.setHex(item.visited ? 0xe8fff2 : 0xe7fff8);
        item.auraMat.uniforms.uMistColor.value.setHex(item.visited ? 0x79dba8 : 0x76d4d2);
        item.auraMat.uniforms.uOpacity.value = item.visited ? 0.86 : 0.76;
        item.ribbonMat.uniforms.uCoreColor.value.setHex(item.visited ? 0xe8fff2 : 0xe7fff8);
        item.ribbonMat.uniforms.uMistColor.value.setHex(item.visited ? 0x79dba8 : 0x76d4d2);
      }
    },
    setVisible(enabled, showMarkers = true) {
      // Hiding the HUD or opening the camera must not reset a discovery.
      if (active && !enabled) for (const item of items) item.found = false;
      active = Boolean(enabled);
      group.visible = active && showMarkers;
    },
    update(dt, playerPosition, onEnter) {
      if (!active) return null;
      time += dt;
      let entered = null;
      for (const item of items) {
        const dx=playerPosition[0]-item.position[0],dz=playerPosition[2]-item.position[2];
        const d2=dx*dx+dz*dz;
        if (!item.found && d2 < (item.radius*.42)**2) {
          item.found = true;
          entered = item;
          onEnter?.(item);
        }
        if (!group.visible) continue;
        const dy=playerPosition[1]-item.position[1],distance2=d2+dy*dy;
        item.ring.visible=distance2<165**2;
        if(item.label)item.label.visible=distance2<98**2;
        if(!item.ring.visible)continue;
        const fade=1-THREE.MathUtils.smoothstep(distance2,99**2,165**2);
        item.auraMat.uniforms.uOpacity.value=fade*(item.visited?.86:.76);
        item.ribbonMat.uniforms.uOpacity.value=fade*.58;
        if(item.label)item.label.material.opacity=1-THREE.MathUtils.smoothstep(distance2,69**2,98**2);
        item.auraMat.uniforms.uTime.value = time;
        item.ribbonMat.uniforms.uTime.value = time;
        item.ring.position.y = item.position[1] + 1.5 + Math.sin(time * 1.3 + item.position[0] * .01) * .5;
        item.ring.rotation.y = time * .28;
        if (item.label) item.label.position.y = item.position[1] + 5.35 + Math.sin(time * .9 + item.position[2] * .01) * .35;
      }
      return entered;
    },
  };
}
