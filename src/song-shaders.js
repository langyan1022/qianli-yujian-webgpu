import {
  SONG_MOUNTAIN_LIGHT_UNIFORMS,
  SONG_TERRAIN_TIME_UNIFORM,
  applySongMountainTSL,
  createSongRoadTSLMaterial,
  createMirrorPaddyTSLMaterial,
  createIrrigationCanalTSLMaterial,
} from './tsl/terrain-foliage-node.js';

export { SONG_MOUNTAIN_LIGHT_UNIFORMS, SONG_TERRAIN_TIME_UNIFORM };

// 北宋青绿山水矿物设色与山腰烟岚着色器（原生 Three.js r188dev TSL 节点实现）
export function applySongMountainShader(material, { timeUniform = null, isEarth = false } = {}) {
  return applySongMountainTSL(material, { timeUniform, isEarth });
}

// 北宋三类真实古道材质（青石板路 flagstone / 河卵碎石官道 gravel / 夯实乡野土路 dirt）
export function createSongRoadMaterial(kind = 'dirt') {
  return createSongRoadTSLMaterial(kind);
}

// 镜面浅水梯田与平畴稻田材质
export function createMirrorPaddyMaterial(timeUniform = null) {
  return createMirrorPaddyTSLMaterial(timeUniform);
}

// 田间灌排沟渠活水材质
export function createIrrigationCanalMaterial(timeUniform = null) {
  return createIrrigationCanalTSLMaterial(timeUniform);
}
