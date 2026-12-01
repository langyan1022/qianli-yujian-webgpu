import * as THREE from 'three/webgpu';
import { createSongSkyDome } from './tsl/sky-node.js';
import { createSongRenderPipeline, bakeSkyPMREM } from './tsl/webgpu-core.js';

// ============================================================================
// Three.js r188dev Native WebGPU Rendering Pipeline for 《千里江山 · 御剑行》
// - Native TSL Physical Song-Painting Sky Dome (Rayleigh + Mie + Silk Gradient)
// - Native WebGPU PMREM IBL Environment Reflections
// - 2048x2048 Texel-Snapped Directional Sun/Moon Shadows
// - Three.js r188dev RenderPipeline with Selective High-Threshold HDR Bloom
// ============================================================================

export function createRendering(renderer, scene, camera, options = {}) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const sunDirection = new THREE.Vector3(-0.64, 0.60, 0.48).normalize();

  // 1) Native TSL Song-painting physical sky dome (radius 420m camera-centered, immune to any camera.far / water mirror clip)
  const { mesh: sky, material: skyMaterial, skyUniforms } = createSongSkyDome({ radius: 420 });
  skyUniforms.uSunDir.value.copy(sunDirection);
  scene.background = null;
  scene.add(sky);

  // 2) Real WebGPU PMREM IBL environment cubemap baked from our TSL sky dome
  const envTarget = bakeSkyPMREM(renderer, skyMaterial, { sigma: 0.035, near: 0.1, far: 2000 });
  if (envTarget?.texture) {
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.30;
  }

  // 3) Hemisphere + Texel-Snapped Following Sun/Moon Shadow Light
  const hemisphere = new THREE.HemisphereLight(0xdcebe4, 0x8a7850, 0.62);
  hemisphere.name = 'river-sky-fill';

  const sun = new THREE.DirectionalLight(0xffeacc, 1.56);
  sun.name = 'following-morning-sun';
  sun.castShadow = true;
  const SHADOW_HALF = 140;
  const SHADOW_RES = 2048;
  sun.shadow.mapSize.set(SHADOW_RES, SHADOW_RES);
  sun.shadow.radius = 2.4;
  sun.shadow.camera.left = -SHADOW_HALF;
  sun.shadow.camera.right = SHADOW_HALF;
  sun.shadow.camera.top = SHADOW_HALF;
  sun.shadow.camera.bottom = -SHADOW_HALF;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 1250;
  sun.shadow.normalBias = 0.075;
  sun.shadow.bias = -0.00008;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  scene.add(hemisphere, sun, sun.target);

  // Sync water sun uniforms
  const waterObjects = [];
  scene.traverse(object => {
    if (object.isWater && object.material?.uniforms?.sunDirection) {
      waterObjects.push(object);
      object.material.uniforms.sunDirection.value.copy(sunDirection);
      object.material.uniforms.sunColor.value.set(0xffedcc);
    }
  });

  // 4) Three.js r188dev RenderPipeline with HDR Scene Pass + Selective Silk Bloom
  // 白昼默认直出 WebGPU 硬件 MSAA（大幅提升帧率与清晰度！），黄昏/入夜自动开启 HDR 辉光令万家灯火流光溢彩！
  const usePipeline = options.postProcessing !== false && Boolean(renderer?.isWebGPURenderer);
  const pipeline = createSongRenderPipeline(renderer, scene, camera, {
    bloomStrength: options.bloomStrength ?? 0.22,
    bloomRadius: options.bloomRadius ?? 0.42,
    bloomThreshold: options.bloomThreshold ?? 0.90,
    enabled: false,
  });

  const focus = new THREE.Vector3();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const lightRight = new THREE.Vector3().crossVectors(sunDirection, upAxis).normalize();
  const lightUp = new THREE.Vector3().crossVectors(lightRight, sunDirection).normalize();
  let lastShadowX = Infinity;
  let lastShadowZ = Infinity;
  let shadowTick = 0;
  const lastShadowSunDir = new THREE.Vector3(NaN, NaN, NaN);

  function setCelestialLighting({
    lightDir,
    skySunDir,
    sunColorHex,
    waterSunColorHex,
    hemiSkyHex,
    hemiGroundHex,
    envIntensity,
    nightFactor,
  } = {}) {
    let sunDirChanged = false;
    if (lightDir) {
      sunDirection.copy(lightDir).normalize();
      if (!Number.isFinite(lastShadowSunDir.x) || sunDirection.dot(lastShadowSunDir) < 0.999992) {
        lastShadowSunDir.copy(sunDirection);
        sunDirChanged = true;
      }
      if (Math.abs(sunDirection.y) > 0.98) {
        lightRight.set(1, 0, 0);
      } else {
        lightRight.crossVectors(sunDirection, upAxis).normalize();
      }
      lightUp.crossVectors(lightRight, sunDirection).normalize();
      for (let i = 0; i < waterObjects.length; i++) {
        waterObjects[i].material.uniforms.sunDirection.value.copy(sunDirection);
      }
    }
    if (skySunDir) {
      skyUniforms.uSunDir.value.copy(skySunDir).normalize();
    } else if (lightDir) {
      skyUniforms.uSunDir.value.copy(sunDirection).normalize();
    }
    if (sunColorHex !== undefined) sun.color.set(sunColorHex);
    if (waterSunColorHex !== undefined) {
      for (let i = 0; i < waterObjects.length; i++) {
        waterObjects[i].material.uniforms.sunColor.value.set(waterSunColorHex);
      }
    }
    if (hemiSkyHex !== undefined) hemisphere.color.set(hemiSkyHex);
    if (hemiGroundHex !== undefined) hemisphere.groundColor.set(hemiGroundHex);
    if (envIntensity !== undefined) scene.environmentIntensity = envIntensity;
    if (nightFactor !== undefined) {
      for (let i = 0; i < waterObjects.length; i++) {
        if (waterObjects[i].material?.uniforms?.night) {
          waterObjects[i].material.uniforms.night.value = nightFactor;
        }
      }
      // Gently boost HDR bloom at dusk/night so city lanterns & fireflies glow warmly, while keeping daytime crisp & ultra-fast
      pipeline.setEnabled(Boolean(usePipeline && nightFactor >= 0.25));
      pipeline.setBloom({
        strength: THREE.MathUtils.lerp(0.20, 0.42, nightFactor),
        threshold: THREE.MathUtils.lerp(0.92, 0.72, nightFactor),
      });
    }
    if (sunDirChanged) sun.shadow.needsUpdate = true;
  }

  function update(player) {
    if (player?.isObject3D) player.getWorldPosition(focus);
    else if (player?.position?.isVector3) focus.copy(player.position);
    else if (Array.isArray(player?.position)) focus.fromArray(player.position);
    else focus.copy(camera.position);

    const curShadowTexel = (SHADOW_HALF * 2) / Math.max(1, sun.shadow.mapSize.width || SHADOW_RES);
    const x = focus.dot(lightRight);
    const y = focus.dot(lightUp);
    focus.addScaledVector(lightRight, Math.round(x / curShadowTexel) * curShadowTexel - x);
    focus.addScaledVector(lightUp, Math.round(y / curShadowTexel) * curShadowTexel - y);
    shadowTick++;
    const movedSq = (focus.x - lastShadowX) ** 2 + (focus.z - lastShadowZ) ** 2;
    const fastBoost = (player?.speed ?? 0) > 34 || Boolean(player?.boosting);
    // 瞬移 (>30m) 立即刷新阴影；疾飞破空每 6 帧错峰刷新；慢步走动 moveSq>=16/0.64 分档低频刷新（±140m 阴影范围足够容纳 4m 位移零裁切）
    const wantShadow = movedSq >= 900
      || (fastBoost ? (movedSq >= 36 && (shadowTick % 6 === 1)) : (movedSq >= 16 && (shadowTick % 6 === 1)))
      || (movedSq > 0.64 && (shadowTick % 16 === 1))
      || (shadowTick % 60 === 1);
    if (wantShadow) {
      lastShadowX = focus.x;
      lastShadowZ = focus.z;
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDirection, 620);
      sun.target.updateMatrixWorld();
      sun.shadow.needsUpdate = true;
    }
    sky.position.copy(camera.position);
  }

  function resize() {
    // RenderPipeline & WebGPURenderer auto-track canvas size on renderer.setSize()
  }

  function render() {
    pipeline.render();
  }

  update();
  return {
    render,
    resize,
    update,
    sun,
    hemisphere,
    sky,
    skyUniforms,
    pipeline,
    setCelestialLighting,
  };
}
