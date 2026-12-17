import * as THREE from 'three/webgpu';
import { createSongSkyDome } from './tsl/sky-node.js';
import { ScrollShadow } from './world/scroll-shadow.js';
import { commitVisibleMatrices } from './world/visible-matrices.js';
import {drawFieldImage} from './world/field-mirror.js';
import { createSongRenderPipeline, bakeSkyPMREM, skyReflection } from './tsl/webgpu-core.js';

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
  const { mesh: sky, material: skyMaterial, skyUniforms } = createSongSkyDome({
    radius: 420, cloudSky: options.webgpu && options.quality !== 'low',
  });
  skyUniforms.uSunDir.value.copy(sunDirection);
  scene.background = null;
  scene.add(sky);

  // 2) Real WebGPU PMREM IBL environment cubemap baked from our TSL sky dome
  const envTarget = bakeSkyPMREM(renderer, skyMaterial, { sigma: 0.035, near: 0.1, far: 2000 });
  const reflections=skyReflection(scene);
  if (envTarget?.texture) {
    reflections.setMap(envTarget.texture);
    reflections.strength.value=0.30;
  }

  // 3) Hemisphere + Texel-Snapped Following Sun/Moon Shadow Light
  const hemisphere = new THREE.HemisphereLight(0xdcebe4, 0x8a7850, 0.62);
  hemisphere.name = 'river-sky-fill';

  const sun = new THREE.DirectionalLight(0xffeacc, 1.56);
  sun.name = 'following-morning-sun';
  sun.castShadow = true;
  if(options.webgpu)sun.shadow.shadowNode=new ScrollShadow(sun);
  // Keep the large, cached view for flight. On foot, restrict the live
  // pass to the locally streamed silhouettes (29) and articulated actors (30).
  const SHADOW_HALF = 56, WALK_HALF = 29;
  let liveShadows = false;
  sun.shadow.camera.layers.enable(29);
  const SHADOW_RES = 2048;
  sun.shadow.mapSize.set(SHADOW_RES, SHADOW_RES);
  sun.shadow.radius = 1.42;
  sun.shadow.camera.left = -SHADOW_HALF;
  sun.shadow.camera.right = SHADOW_HALF;
  sun.shadow.camera.top = SHADOW_HALF;
  sun.shadow.camera.bottom = -SHADOW_HALF;
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 1250;
  sun.shadow.normalBias = 0.033;
  sun.shadow.bias = -0.000045;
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
  const usePipeline = options.postProcessing !== false && Boolean(options.webgpu && renderer?.backend?.isWebGPUBackend);
  const pipeline = createSongRenderPipeline(renderer, scene, camera, {
    bloomStrength: options.bloomStrength ?? 0.22,
    bloomRadius: options.bloomRadius ?? 0.42,
    bloomThreshold: options.bloomThreshold ?? 0.90,
    available: usePipeline,
    enabled: usePipeline && (options.quality ?? 'high') === 'high',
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
    if (envIntensity !== undefined) reflections.strength.value = envIntensity;
    if (nightFactor !== undefined) {
      for (let i = 0; i < waterObjects.length; i++) {
        if (waterObjects[i].material?.uniforms?.night) {
          waterObjects[i].material.uniforms.night.value = nightFactor;
        }
      }
      // Leave daylight almost unfiltered. Lower the threshold gradually as
      // the sun sets to keep only bright windows and lantern cores glowing.
      pipeline.setBloom({
        strength: THREE.MathUtils.lerp(.044, .231, nightFactor),
        threshold: THREE.MathUtils.lerp(1.62, .88, nightFactor),
      });
    }
    if (sunDirChanged) {
      // The cached map and the directional light must change together, even
      // if the player stands still while adjusting the clock.
      lastShadowX = Infinity;
      sun.shadow.needsUpdate = true;
    }
  }

  function update(player, walking = false) {
    if (liveShadows !== walking) {
      liveShadows = walking;
      const s = sun.shadow, c = s.camera;
      const half = walking ? WALK_HALF : SHADOW_HALF;
      c.layers.set(29);
      c.layers.enable(0);
      if (walking) c.layers.enable(30);
      c.left = c.bottom = -half;
      c.right = c.top = half;
      s.bias = walking ? -.000017 : -.000045;
      s.normalBias = walking ? .012 : .033;
      s.radius = walking ? 1.12 : 1.42;
      c.updateProjectionMatrix();
      lastShadowX = Infinity;
    }
    if (player?.isObject3D) player.getWorldPosition(focus);
    else if (player?.position?.isVector3) focus.copy(player.position);
    else if (Array.isArray(player?.position)) focus.fromArray(player.position);
    else focus.copy(camera.position);

    const curShadowTexel = (sun.shadow.camera.right * 2) / Math.max(1, sun.shadow.mapSize.width || SHADOW_RES);
    const x = focus.dot(lightRight);
    const y = focus.dot(lightUp);
    focus.addScaledVector(lightRight, Math.round(x / curShadowTexel) * curShadowTexel - x);
    focus.addScaledVector(lightUp, Math.round(y / curShadowTexel) * curShadowTexel - y);
    shadowTick++;
    const movedSq = (focus.x - lastShadowX) ** 2 + (focus.z - lastShadowZ) ** 2;
    const fastBoost = (player?.speed ?? 0) > 34 || Boolean(player?.boosting);
    // Snap even the live map to a light-space texel, keeping shadow edges
    // still as the follow camera moves by fractions of a metre.
    const wantShadow = walking || movedSq >= 900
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

  function render(veilVisible=false) {
    // The sun, reflection and colour passes share the same simulation step.
    // Commit transforms once, then let Three update the individual cameras.
    const auto=scene.matrixWorldAutoUpdate;
    const index = auto && liveShadows && sun.shadow.shadowNode instanceof ScrollShadow
      ? sun.shadow.shadowNode : null;
    if(auto)commitVisibleMatrices(scene,false,index?.branches);
    if(index)index.sourceScene=scene;
    scene.matrixWorldAutoUpdate=false;
    try {
      drawFieldImage(renderer,scene,camera);
      pipeline.render(veilVisible);
    }
    finally {
      if(index){index.sourceScene=null;index.branches.length=0;}
      scene.matrixWorldAutoUpdate=auto;
    }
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
    dispose() {
      pipeline.dispose();
      sun.shadow.dispose();
      if (scene.environment === envTarget?.texture) {
        scene.environment = null;
        scene.environmentNode = null;
      }
      envTarget?.dispose();
    },
    setQuality(level) { pipeline.setEnabled(usePipeline && level === 'high'); },
    setCelestialLighting,
  };
}
