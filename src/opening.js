import * as THREE from 'three/webgpu';
import { INTRO_TIMING } from './config.js';
import { createOpeningPigmentSprite } from './tsl/vfx-world-node.js';

export function createOpening(scene) {
  const count = 1600;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996323;
    const r = Math.sqrt((i + 0.5) / count);
    positions[i * 3] = -190 + Math.cos(a) * r * 520;
    positions[i * 3 + 1] = 12 + Math.sin(i * 7.13) ** 2 * 185;
    positions[i * 3 + 2] = -110 + Math.sin(a) * r * 280;
    seeds[i] = (i * 0.61803398875) % 1;
  }
  const built = createOpeningPigmentSprite({ positions, seeds });
  const pigments = built.sprite;
  const material = built.material;
  pigments.frustumCulled = false;
  scene.add(pigments);
  return {
    update(seconds, active) {
      const start = INTRO_TIMING.panEnd - 0.4;
      const end = INTRO_TIMING.end - 0.5;
      pigments.visible = active && seconds > start && seconds < end;
      material.uniforms.time.value = seconds - (INTRO_TIMING.panEnd - 3);
      material.uniforms.opacity.value =
        THREE.MathUtils.smoothstep(seconds, start, INTRO_TIMING.titleStart - 0.3) *
        (1 - THREE.MathUtils.smoothstep(seconds, INTRO_TIMING.titleStart + 0.3, end)) *
        0.65;
    },
  };
}

