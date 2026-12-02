import * as THREE from 'three/webgpu';
import {
  Fn,
  float,
  vec2,
  vec3,
  vec4,
  uniform,
  attribute,
  uv,
  positionGeometry,
  positionLocal,
  positionWorld,
  normalWorldGeometry,
  normalViewGeometry,
  positionViewDirection,
  cameraPosition,
  diffuseColor,
  sin,
  cos,
  atan,
  abs,
  exp,
  pow,
  min,
  max,
  floor,
  fract,
  clamp,
  mix,
  step,
  smoothstep,
  select,
  dot,
  length,
  normalize,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { SongStandardNodeMaterial, tslHash21, tslNoise2, tslEuclidMod } from './material-base.js';

// ============================================================================
// Three.js r188dev Native TSL Shaders:
// - Northern Song Mineral Mountains & Earth (青绿山水五层矿物设色 + 披麻/斧劈皴 + 山腰烟岚)
// - 3 Authentic Song Roads (flagstone / gravel / dirt)
// - Mirror Rice Paddies & Irrigation Canals
// - Global Wind Foliage, Painted Meadows, Waterfront Reeds/Lotus/Weeds, Boat Sails
// ============================================================================

export const SONG_MOUNTAIN_LIGHT_UNIFORMS = {
  uNightFactor: uniform(0.0),
  uMistColor: uniform(new THREE.Color(0.74, 0.72, 0.59)),
  uSunDir: uniform(new THREE.Vector3(-0.66, 0.62, 0.43).normalize()),
  uFogColor: uniform(new THREE.Color(0xdcd3b6)),
  uFogNear: uniform(420.0),
  uFogFar: uniform(3500.0),
};

export const SONG_TERRAIN_TIME_UNIFORM = uniform(0.0);

/**
 * Applies Northern Song mineral pigment & mountain mist shading via native TSL nodes.
 * Mutates a `SongStandardNodeMaterial` in-place, or upgrades a plain `MeshStandardMaterial`
 * into a `SongStandardNodeMaterial` and returns it.
 */
export function applySongMountainTSL(material, { timeUniform = null, isEarth = false } = {}) {
  const target = material?.isSongStandardNodeMaterial
    ? material
    : new SongStandardNodeMaterial({
        color: material?.color ? material.color.clone() : new THREE.Color(0xffffff),
        vertexColors: material?.vertexColors ?? true,
        roughness: material?.roughness ?? 0.92,
        metalness: material?.metalness ?? 0.02,
        flatShading: material?.flatShading ?? false,
        side: material?.side ?? THREE.FrontSide,
      });

  const uSongTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const uNightFactor = SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor;
  const uMistColor = SONG_MOUNTAIN_LIGHT_UNIFORMS.uMistColor;
  const uSunDir = SONG_MOUNTAIN_LIGHT_UNIFORMS.uSunDir;
  const uFogColor = SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogColor;
  const uFogNear = SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogNear;
  const uFogFar = SONG_MOUNTAIN_LIGHT_UNIFORMS.uFogFar;

  if (isEarth) {
    target.postDiffuseColorNode = Fn(() => {
      const nW = normalize(normalWorldGeometry);
      const wp = positionWorld;
      const h = wp.y;
      const slope = float(1.0).sub(clamp(nW.y, 0.0, 1.0));
      const viewDist = length(cameraPosition.sub(wp));
      const sunAspect = clamp(dot(nW, normalize(vec3(-0.66, 0.62, 0.43))), 0.0, 1.0);

      const macro = tslNoise2(wp.xz.mul(0.011)).mul(0.62).add(tslNoise2(wp.xz.mul(0.038)).mul(0.38));
      const silkSweep = vec2(
        wp.x.mul(0.86).sub(wp.z.mul(0.51)),
        wp.x.mul(0.51).add(wp.z.mul(0.86)),
      );
      const sweepStroke = tslNoise2(silkSweep.mul(vec2(0.09, 0.34))).mul(0.64)
        .add(tslNoise2(silkSweep.mul(vec2(0.26, 0.82)).add(vec2(4.7, 4.7))).mul(0.36));
      const mossGrain = tslNoise2(wp.xz.mul(0.42));
      const tuftCloud = tslNoise2(wp.xz.mul(0.19).add(vec2(3.1, -8.4))).mul(0.62)
        .add(tslNoise2(wp.xz.mul(0.52).sub(vec2(2.3, 2.3))).mul(0.38));

      const wetSilt = vec3(0.30, 0.23, 0.12);
      const ochreSand = vec3(0.44, 0.33, 0.16);
      const deepSapGreen = vec3(0.068, 0.190, 0.086);
      const malachiteMid = vec3(0.078, 0.242, 0.138);
      const threeGreenSun = vec3(0.150, 0.278, 0.140);
      const azuriteKnoll = vec3(0.048, 0.205, 0.158);

      const shoreT = smoothstep(-0.05, 0.58, h);
      const meadowT = smoothstep(0.45, 1.85, h);
      const hillT = smoothstep(3.8, 15.0, h);

      const sunlitBlend = clamp(macro.mul(0.52).add(sweepStroke.mul(0.28)).add(sunAspect.mul(0.36)).sub(0.18), 0.0, 1.0);
      const g0 = mix(deepSapGreen, malachiteMid, smoothstep(0.10, 0.55, sunlitBlend));
      const g1 = mix(g0, threeGreenSun, smoothstep(0.48, 0.88, sunlitBlend).mul(float(0.62).add(hillT.mul(0.38))));
      const grassPigment = mix(g1, azuriteKnoll, hillT.mul(float(0.34).add(slope.mul(0.26)))).toVar();

      // Far soft grass tufts & wild plumes
      const farSoftness = smoothstep(18.0, 96.0, viewDist);
      const tuftDapple = smoothstep(0.42, 0.82, tuftCloud)
        .mul(smoothstep(0.75, 1.8, h))
        .mul(float(1.0).sub(smoothstep(0.28, 0.52, slope)));
      grassPigment.assign(mix(grassPigment, vec3(0.185, 0.305, 0.168), tuftDapple.mul(float(0.16).add(farSoftness.mul(0.18)))));
      const plumeHint = smoothstep(0.74, 0.93, tuftCloud.mul(0.65).add(sweepStroke.mul(0.35))).mul(tuftDapple);
      grassPigment.assign(mix(grassPigment, vec3(0.34, 0.33, 0.24), plumeHint.mul(float(0.10).add(farSoftness.mul(0.16)))));

      // World flower sea washes synced with painted-meadows.js
      const speciesField = tslNoise2(wp.xz.mul(0.017).add(vec2(11.3, -7.1)));
      const patchDensity = tslNoise2(wp.xz.mul(0.031).add(vec2(-4.2, 15.8)));
      const seaA = float(1.0).sub(smoothstep(0.45, 1.08, length(wp.xz.sub(vec2(-112.0, 886.0)).div(vec2(158.0, 112.0)))));
      const seaB = float(1.0).sub(smoothstep(0.45, 1.08, length(wp.xz.sub(vec2(425.0, 945.0)).div(vec2(132.0, 96.0)))));
      const seaC = float(1.0).sub(smoothstep(0.45, 1.08, length(wp.xz.sub(vec2(2820.0, 945.0)).div(vec2(145.0, 102.0)))));
      const grandSeaMask = max(seaA, max(seaB, seaC));

      const softBloomCluster = tslNoise2(wp.xz.mul(0.11).add(vec2(-9.4, 6.2))).mul(0.62).add(tuftCloud.mul(0.38));
      const flowerPresence = max(smoothstep(0.44, 0.76, patchDensity), grandSeaMask.mul(0.95));
      const flowerSpeck = smoothstep(float(0.46).sub(grandSeaMask.mul(0.22)), float(0.80).sub(grandSeaMask.mul(0.14)), softBloomCluster)
        .mul(flowerPresence)
        .mul(smoothstep(0.82, 2.3, h))
        .mul(float(1.0).sub(smoothstep(0.28, 0.50, slope)));

      const gambogeDab = vec3(0.50, 0.37, 0.12);
      const clamWhiteDab = vec3(0.47, 0.45, 0.36);
      const indigoDab = vec3(0.14, 0.28, 0.35);
      const rougeDab = vec3(0.44, 0.19, 0.16);
      const flowerTint = select(
        speciesField.lessThan(0.30),
        gambogeDab,
        select(speciesField.lessThan(0.62), clamWhiteDab, select(speciesField.lessThan(0.86), indigoDab, rougeDab)),
      );
      const washStrength = mix(0.22, 0.42, farSoftness).add(grandSeaMask.mul(0.34));
      grassPigment.assign(mix(grassPigment, flowerTint, clamp(flowerSpeck.mul(washStrength), 0.0, 0.64)));

      // Slope ochre
      grassPigment.assign(mix(grassPigment, vec3(0.35, 0.25, 0.125), smoothstep(0.30, 0.60, slope).mul(0.44)));

      const earthPigment = mix(mix(wetSilt, ochreSand, shoreT), grassPigment, meadowT)
        .mul(float(0.90).add(sweepStroke.mul(0.14)).add(mossGrain.mul(0.06)));

      // 远景平远青霭渐融（远洲与远岸低坡随距离柔和淡化对比，与江水烟波自然衔接，杜绝远岛生硬剪纸感）
      const aerialDist = smoothstep(340.0, 1950.0, viewDist);
      const riverShoreMist = exp(max(0.0, h).div(-7.5)).mul(0.32);
      const aerialWash = clamp(aerialDist.mul(float(0.34).add(riverShoreMist)), 0.0, 0.56).mul(mix(1.0, 0.35, uNightFactor));
      const earthHazeCol = mix(uMistColor, uFogColor, 0.52);
      const shadedEarth = mix(diffuseColor.rgb, earthPigment, 0.84);
      return mix(shadedEarth, earthHazeCol, aerialWash);
    });
  } else {
    // Five-tier Northern Song Blue-Green Mineral Mountain Pigments + 披麻皴 / 斧劈皴 + 金碧山脊 + 山腰烟岚
    target.postDiffuseColorNode = Fn(() => {
      const nW = normalize(normalWorldGeometry);
      const wp = positionWorld;
      const h = max(0.0, wp.y);
      const slope = float(1.0).sub(clamp(nW.y, 0.0, 1.0));
      const viewDist = length(cameraPosition.sub(wp));

      const macroVar = tslNoise2(wp.xz.mul(0.0042));
      const midVar = tslNoise2(wp.xz.mul(0.020).add(vec2(h.mul(0.008), h.mul(-0.006))));
      const grain = tslNoise2(wp.xz.mul(0.16).add(vec2(h.mul(0.05), h.mul(0.05))));

      const ridgeFlow = wp.x.mul(0.072).add(wp.z.mul(0.064)).add(midVar.mul(3.2)).sub(h.mul(0.014));
      const pima = sin(ridgeFlow).mul(0.5).add(0.5);
      const pimaFine = sin(wp.x.mul(0.19).sub(wp.z.mul(0.16)).add(midVar.mul(4.5)).sub(h.mul(0.022))).mul(0.5).add(0.5);
      const fupiPhase = wp.x.mul(0.135).sub(wp.z.mul(0.115)).add(grain.mul(1.35)).add(h.mul(0.020));
      const fupi = pow(sin(fupiPhase).mul(0.5).add(0.5), 4.5).mul(smoothstep(0.30, 0.62, slope));
      const crevice = float(1.0).sub(smoothstep(0.03, 0.24, pima)).mul(0.34).add(float(1.0).sub(smoothstep(0.02, 0.22, pimaFine)).mul(0.22))
        .mul(smoothstep(0.20, 0.50, slope)).add(fupi.mul(0.38));

      const ochreFoot = vec3(0.465, 0.312, 0.126);
      const sapGreen = vec3(0.128, 0.276, 0.102);
      const malachite = vec3(0.052, 0.262, 0.152);
      const azurite = vec3(0.022, 0.172, 0.288);
      const deepAzurite = vec3(0.012, 0.074, 0.198);
      const inkCrevice = vec3(0.014, 0.032, 0.030);

      const footToGreen = smoothstep(1.2, float(22.0).add(macroVar.mul(14.0)), h);
      const greenToJade = smoothstep(18.0, float(76.0).add(macroVar.mul(28.0)), h).mul(0.74).add(smoothstep(0.16, 0.42, slope).mul(0.36));
      const jadeToBlue = smoothstep(56.0, float(142.0).add(macroVar.mul(22.0)), h).mul(0.64).add(smoothstep(0.28, 0.56, slope).mul(0.62));
      const blueToCrown = smoothstep(122.0, 235.0, h).mul(0.74)
        .add(smoothstep(0.44, 0.74, slope).mul(smoothstep(48.0, 130.0, h)).mul(0.52));

      const sunAspect = clamp(nW.x.mul(-0.58).add(nW.z.mul(0.42)), -1.0, 1.0);
      const p0 = mix(ochreFoot, sapGreen, clamp(footToGreen.sub(sunAspect.mul(0.12)), 0.0, 1.0));
      const p1 = mix(p0, malachite, clamp(greenToJade, 0.0, 1.0));
      const p2 = mix(p1, azurite, clamp(jadeToBlue.sub(sunAspect.mul(0.10)), 0.0, 1.0));
      const pigment = mix(p2, deepAzurite, clamp(blueToCrown, 0.0, 1.0)).toVar();

      const wetEdge = float(1.0).sub(smoothstep(-0.15, 2.2, wp.y));
      pigment.assign(mix(pigment, vec3(0.24, 0.20, 0.115), wetEdge.mul(0.55)));
      pigment.assign(mix(pigment, inkCrevice, clamp(crevice.mul(0.42), 0.0, 0.44)));
      pigment.mulAssign(float(0.92).add(grain.mul(0.14)).add(pima.mul(0.06)));

      const vLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      const paleHint = smoothstep(0.36, 0.62, vLum).mul(smoothstep(450.0, 1400.0, viewDist));
      pigment.assign(mix(pigment, vec3(0.17, 0.30, 0.29), paleHint.mul(0.55)));

      return mix(pigment, pigment.mul(vec3(0.76).add(diffuseColor.rgb.mul(0.48))), 0.30);
    });

    // Sunlit Jinbi gold ridge accent + drifting mountain waist cloud & water-edge morning mist!
    target.emissiveNode = Fn(() => {
      const nW = normalize(normalWorldGeometry);
      const wp = positionWorld;
      const viewDist = length(cameraPosition.sub(wp));
      const sunFace = max(dot(nW, normalize(uSunDir)), 0.0);
      const slope = float(1.0).sub(clamp(nW.y, 0.0, 1.0));
      const dayStrength = clamp(float(1.0).sub(uNightFactor), 0.0, 1.0);
      const goldMask = pow(sunFace, 2.4).mul(smoothstep(0.20, 0.48, slope)).mul(smoothstep(28.0, 130.0, wp.y)).mul(dayStrength);
      const goldGlow = vec3(0.62, 0.44, 0.15).mul(goldMask).mul(0.16);

      const drift = uSongTime.mul(0.012);
      const cloudWave = tslNoise2(wp.xz.mul(0.0022).add(vec2(drift, drift.mul(-0.4)))).mul(0.65)
        .add(tslNoise2(wp.xz.mul(0.0058).sub(vec2(drift.mul(0.7), 0.0))).mul(0.35));
      const waistCenter = float(48.0).add(cloudWave.mul(36.0));
      const waistArg = wp.y.sub(waistCenter).div(26.0);
      const waistBand = exp(waistArg.mul(waistArg).negate());
      const waterMist = exp(pow(max(0.0, wp.y.add(1.0)).div(15.0), 1.5).negate());
      const distMask = smoothstep(260.0, 1380.0, viewDist);
      // 远山三远层次烟岚：近山青翠明朗 -> 中山青灰烟腰 -> 远山柔和化入绢素远空
      const farDepthVeil = smoothstep(520.0, 2250.0, viewDist).mul(float(0.24).add(waterMist.mul(0.22)));
      const mistAmount = clamp(
        waistBand.mul(0.34).add(waterMist.mul(0.26)).mul(float(0.55).add(cloudWave.mul(0.75))).mul(distMask).add(farDepthVeil),
        0.0,
        0.52,
      ).mul(mix(1.0, 0.24, uNightFactor));
      const layeredMistTint = mix(uMistColor, uFogColor, smoothstep(700.0, 2200.0, viewDist).mul(0.55));

      return goldGlow.add(layeredMistTint.mul(mistAmount.mul(0.68)));
    })();
  }

  return target;
}

const SONG_ROAD_MAT_CACHE = new Map();
const WOODLAND_WIND_MAT_CACHE = new Map();
let SHARED_MIRROR_PADDY_MAT = null;
let SHARED_IRRIGATION_CANAL_MAT = null;

/**
 * Three Authentic Northern Song Road Materials (`flagstone`, `gravel`, `dirt`) in Native TSL
 */
export function createSongRoadTSLMaterial(kind = 'dirt') {
  if (SONG_ROAD_MAT_CACHE.has(kind)) return SONG_ROAD_MAT_CACHE.get(kind);
  const isFlagstone = kind === 'flagstone';
  const isGravel = kind === 'gravel';

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    roughness: isFlagstone ? 0.84 : 0.95,
    metalness: isFlagstone ? 0.03 : 0.0,
    side: THREE.DoubleSide,
    alphaTest: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  mat.userData.isSongRoad = true;
  mat.userData.roadKind = kind;
  mat.userData.noCastShadow = true;

  const roadRgba = Fn(() => {
    const u = clamp(uv().x, 0.0, 1.0);
    const metersAlong = uv().y.mul(12.0);
    const edgeDist = min(u, float(1.0).sub(u));
    const wp = positionWorld.xz;
    const edgeWarp = tslNoise2(vec2(metersAlong.mul(0.85), u.mul(3.0)).add(wp.mul(0.35))).mul(0.65)
      .add(tslNoise2(wp.mul(1.35)).mul(0.35));

    if (isFlagstone) {
      const chipCut = float(0.018).add(edgeWarp.mul(0.028));
      const alpha = select(edgeDist.lessThan(chipCut), float(0.0), float(1.0));
      const isCurb = u.lessThan(0.105).or(u.greaterThan(0.895));
      const innerU = clamp(u.sub(0.105).div(0.79), 0.0, 0.999);
      const colIdx = select(isCurb, select(u.lessThan(0.5), float(-1.0), float(4.0)), floor(innerU.mul(4.0)));
      const colFrac = select(isCurb, select(u.lessThan(0.5), u.div(0.105), u.sub(0.895).div(0.105)), fract(innerU.mul(4.0)));

      const slabLen = select(isCurb, float(1.55), float(1.18));
      const rowShift = select(isCurb, float(0.35), tslEuclidMod(colIdx, float(2.0)).mul(0.52).add(tslHash21(vec2(colIdx, 7.0)).mul(0.18)));
      const alongCell = metersAlong.div(slabLen).add(rowShift);
      const rowIdx = floor(alongCell);
      const rowFrac = fract(alongCell);

      const slabSeed = tslHash21(vec2(colIdx.mul(13.0).add(3.0), rowIdx.mul(7.0).add(11.0)));
      const chisel = sin(metersAlong.mul(18.0).add(u.mul(24.0)).add(slabSeed.mul(6.28))).mul(0.5).add(0.5);
      const stoneCloud = tslNoise2(wp.mul(1.4).add(vec2(slabSeed.mul(5.0)))).mul(0.6).add(tslNoise2(wp.mul(4.8)).mul(0.4));

      const celadonLight = vec3(0.45, 0.48, 0.44);
      const celadonBase = vec3(0.35, 0.39, 0.37);
      const warmWeathered = vec3(0.41, 0.41, 0.36);
      const stoneCol = mix(celadonBase, celadonLight, slabSeed.mul(0.68).add(stoneCloud.mul(0.32))).toVar();
      stoneCol.assign(mix(stoneCol, warmWeathered, tslNoise2(wp.mul(0.28)).mul(0.42)));
      stoneCol.mulAssign(select(isCurb, float(0.92), float(1.0)));
      stoneCol.mulAssign(float(0.95).add(chisel.mul(0.08)));

      const cArg = u.sub(0.5).div(0.26);
      const centerPolish = exp(cArg.mul(cArg).negate());
      stoneCol.assign(mix(stoneCol, stoneCol.mul(vec3(1.07, 1.06, 1.03)), centerPolish.mul(0.45)));

      const seamU = min(colFrac, float(1.0).sub(colFrac));
      const seamV = min(rowFrac, float(1.0).sub(rowFrac));
      const jointBase = max(float(1.0).sub(smoothstep(0.018, 0.055, seamU)), float(1.0).sub(smoothstep(0.016, 0.048, seamV)));
      const curbJoint = float(1.0).sub(smoothstep(0.0, 0.022, abs(u.sub(0.105))))
        .add(float(1.0).sub(smoothstep(0.0, 0.022, abs(u.sub(0.895)))));
      const jointMask = clamp(jointBase.add(curbJoint), 0.0, 1.0);
      const mossAmt = float(1.0).sub(smoothstep(0.04, 0.26, edgeDist)).mul(0.72).add(tslNoise2(wp.mul(0.9)).mul(0.28));
      const mortarCol = mix(vec3(0.24, 0.25, 0.21), vec3(0.16, 0.24, 0.15), clamp(mossAmt, 0.0, 1.0));
      return vec4(mix(stoneCol, mortarCol, jointMask.mul(0.82)), alpha);
    }

    if (isGravel) {
      const gravelCut = float(0.032).add(edgeWarp.mul(0.072));
      const alpha = select(edgeDist.lessThan(gravelCut), float(0.0), float(1.0));
      const coarsePebble = tslNoise2(wp.mul(6.8));
      const fineGrit = tslHash21(floor(wp.mul(17.5)));
      const midPatch = tslNoise2(wp.mul(0.65));

      const matrixSand = mix(vec3(0.37, 0.31, 0.21), vec3(0.45, 0.39, 0.28), midPatch);
      const c1 = mix(matrixSand, vec3(0.44, 0.46, 0.43), smoothstep(0.38, 0.68, coarsePebble).mul(0.68));
      const c2 = mix(c1, vec3(0.54, 0.52, 0.45), smoothstep(0.76, 0.94, fineGrit).mul(0.52));
      const c3 = mix(c2, vec3(0.24, 0.24, 0.22), float(1.0).sub(smoothstep(0.04, 0.20, fineGrit)).mul(0.44));

      const rL = u.sub(0.34).div(0.095);
      const rR = u.sub(0.66).div(0.095);
      const rut = clamp(exp(rL.mul(rL).negate()).add(exp(rR.mul(rR).negate())), 0.0, 1.0);
      const c4 = mix(c3, vec3(0.33, 0.28, 0.20), rut.mul(0.26));
      const verge = float(1.0).sub(smoothstep(gravelCut, gravelCut.add(0.12), edgeDist));
      return vec4(mix(c4, vec3(0.18, 0.26, 0.15), verge.mul(0.46)), alpha);
    }

    const dirtCut = float(0.048).add(edgeWarp.mul(0.105));
    const alpha = select(edgeDist.lessThan(dirtCut), float(0.0), float(1.0));
    const soilMacro = tslNoise2(wp.mul(0.48));
    const soilMid = tslNoise2(wp.mul(2.6));
    const grit = tslHash21(floor(wp.mul(14.0)));
    const c1 = mix(vec3(0.32, 0.24, 0.14), vec3(0.44, 0.34, 0.20), soilMacro.mul(0.65).add(soilMid.mul(0.35)));
    const ctArg = u.sub(0.5).div(0.28);
    const c2 = mix(c1, vec3(0.49, 0.39, 0.24), exp(ctArg.mul(ctArg).negate()).mul(0.46));
    const c3 = mix(c2, vec3(0.55, 0.49, 0.37), smoothstep(0.82, 0.97, grit).mul(0.28));
    const verge = float(1.0).sub(smoothstep(dirtCut, dirtCut.add(0.16), edgeDist));
    return vec4(mix(c3, vec3(0.17, 0.25, 0.14), verge.mul(0.54)), alpha);
  })();

  mat.colorNode = roadRgba.rgb;
  mat.opacityNode = roadRgba.a;
  SONG_ROAD_MAT_CACHE.set(kind, mat);
  return mat;
}

/**
 * Mirror Shallow Rice Paddy Material (TSL)
 */
export function createMirrorPaddyTSLMaterial(timeUniform = null) {
  if (!timeUniform && SHARED_MIRROR_PADDY_MAT) return SHARED_MIRROR_PADDY_MAT;
  const uTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.11,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;

  mat.postDiffuseColorNode = Fn(() => {
    const wp = positionWorld.xz;
    const breeze = sin(wp.x.mul(0.38).add(wp.y.mul(0.29)).sub(uTime.mul(1.25))).mul(0.5).add(0.5);
    const rippleFine = sin(wp.x.mul(2.15).sub(wp.y.mul(1.52)).add(uTime.mul(1.75)).add(sin(wp.y.mul(0.55)).mul(1.2))).mul(0.5).add(0.5);
    const cloudPatch = sin(wp.x.mul(0.048).sub(wp.y.mul(0.039))).mul(cos(wp.x.mul(0.029).add(wp.y.mul(0.062)))).mul(0.5).add(0.5);
    const siltNoise = sin(wp.x.mul(0.75).sub(wp.y.mul(0.62))).mul(cos(wp.x.mul(0.41).add(wp.y.mul(0.88)))).mul(0.5).add(0.5);
    const handWarp = sin(wp.x.mul(0.22).add(wp.y.mul(0.17))).mul(0.85).add(cos(wp.y.mul(0.31).sub(wp.x.mul(0.14))).mul(0.55));
    const rowShadow = sin(wp.x.mul(0.92).add(wp.y.mul(0.24)).mul(3.8).add(handWarp)).mul(0.5).add(0.5);
    const organicPatch = sin(wp.x.mul(0.65).add(sin(wp.y.mul(0.52)).mul(1.4))).mul(0.5).add(0.5);
    const shootReflection = smoothstep(0.24, 0.84, rowShadow.mul(0.58).add(organicPatch.mul(0.42)));

    const cropStage = clamp(diffuseColor.r, 0.0, 1.0);
    const centerDepth = clamp(diffuseColor.g, 0.0, 1.0);
    const plotTint = clamp(diffuseColor.b, 0.0, 1.0);
    const plantedMask = smoothstep(0.20, 0.34, cropStage);

    const submergedMud = mix(vec3(0.21, 0.20, 0.13), vec3(0.27, 0.26, 0.17), siltNoise.mul(0.65).add(plotTint.mul(0.35)));
    const skyReflect = mix(vec3(0.25, 0.40, 0.41), vec3(0.42, 0.54, 0.52), breeze.mul(0.46).add(cloudPatch.mul(0.38)))
      .add(vec3(0.045, 0.055, 0.050).mul(smoothstep(0.68, 0.96, rippleFine)));
    const waterSky = mix(submergedMud, skyReflect, float(0.56).add(centerDepth.mul(0.22)));
    const youngShoot = mix(vec3(0.18, 0.39, 0.17), vec3(0.29, 0.50, 0.21), breeze.mul(0.50).add(cloudPatch.mul(0.28)));
    const lushCrop = mix(vec3(0.22, 0.45, 0.16), vec3(0.42, 0.54, 0.20), cloudPatch.mul(0.60).add(breeze.mul(0.22)));
    const shootTone = mix(youngShoot, lushCrop, smoothstep(0.56, 0.94, cropStage));
    const cover = plantedMask.mul(mix(0.26, 0.68, cropStage.sub(0.20).div(0.80))).mul(float(0.50).add(shootReflection.mul(0.50)));
    const paddyCol = mix(waterSky, shootTone, clamp(cover, 0.04, 0.72));

    const wetShoreMud = mix(vec3(0.25, 0.23, 0.15), vec3(0.29, 0.33, 0.19), siltNoise);
    const shoreBlend = smoothstep(0.0, 0.26, centerDepth.add(siltNoise.mul(0.08)));
    return mix(wetShoreMud, paddyCol, shoreBlend);
  });

  if (!timeUniform) SHARED_MIRROR_PADDY_MAT = mat;
  return mat;
}

/**
 * Flowing Irrigation Canal Material (TSL)
 */
export function createIrrigationCanalTSLMaterial(timeUniform = null) {
  if (!timeUniform && SHARED_IRRIGATION_CANAL_MAT) return SHARED_IRRIGATION_CANAL_MAT;
  const uTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.30,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;

  mat.postDiffuseColorNode = Fn(() => {
    const wp = positionWorld.xz;
    const flow = uTime.mul(1.85);
    const wave1 = sin(wp.x.mul(1.45).add(wp.y.mul(1.15)).sub(flow)).mul(0.5).add(0.5);
    const wave2 = cos(wp.x.mul(2.6).sub(wp.y.mul(2.1)).add(flow.mul(1.3))).mul(0.5).add(0.5);
    const bankMask = clamp(diffuseColor.g, 0.0, 1.0);
    const deepStream = vec3(0.11, 0.25, 0.24);
    const litStream = vec3(0.20, 0.37, 0.35).add(vec3(0.04, 0.06, 0.05).mul(smoothstep(0.65, 0.96, wave1.mul(0.6).add(wave2.mul(0.4)))));
    const bankMud = vec3(0.24, 0.26, 0.16);
    const streamCol = mix(deepStream, litStream, float(0.45).add(wave1.mul(0.45)));
    return mix(bankMud, streamCol, smoothstep(0.0, 0.30, bankMask));
  });

  if (!timeUniform) SHARED_IRRIGATION_CANAL_MAT = mat;
  return mat;
}
// Note: In TSL `positionNode`, `positionLocal` is ALREADY post-instanced (in
// parent/world space for identity InstancedMeshes!), while `positionGeometry`
// is pre-instanced local height/offset! So world wind bends directly on
// `positionLocal` with zero matrix inversion needed!
// ============================================================================

/**
 * Bianliang Alpha-Cutout Trees (broadleaf / willow / ginkgo) with un-flipped
 * spherical `normalViewGeometry` (zero dark backfaces!) + wind sway.
 */
export function createBianliangFoliageTSLMaterial(map, alphaTest, roughness, swayFlex = 1.0) {
  const mat = new THREE.MeshStandardNodeMaterial({
    map,
    alphaTest,
    roughness,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  // Preserve fluffy spherical normals on BOTH front & back sides of foliage cards!
  mat.normalNode = normalViewGeometry;
  // 树冠叶片逆光次表面透绿/透金辉光（模拟日光穿透宋画银杏、垂柳与春花的温润透叶质感，告别僵硬不透光绿纸板！）
  mat.emissiveNode = Fn(() => {
    const NdotV = clamp(dot(normalViewGeometry, positionViewDirection), 0.0, 1.0);
    const rim = pow(float(1.0).sub(NdotV), 2.0);
    const topSun = smoothstep(0.0, 1.0, positionGeometry.y.div(5.2));
    return diffuseColor.rgb.mul(vec3(0.32, 0.30, 0.16)).mul(float(0.14).add(rim.mul(0.36))).mul(float(0.60).add(topSun.mul(0.45)));
  })();

  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;
  const flex = float(swayFlex);

  mat.positionNode = Fn(() => {
    const hBase = clamp(positionGeometry.y.sub(1.2).div(4.8), 0.0, 1.35);
    const hFac = hBase.mul(hBase);
    const wDir = normalize(uWindDir);
    const wp = positionLocal;
    const spatialPhase = dot(wp.xz, wDir).mul(0.045).add(wp.x.mul(0.018)).sub(wp.z.mul(0.022));
    const gust = float(0.55).add(sin(uWindTime.mul(0.95).sub(spatialPhase)).mul(0.45));
    const flutter = sin(uWindTime.mul(2.8).add(positionGeometry.x.mul(2.1)).add(positionGeometry.z.mul(1.9)).add(spatialPhase.mul(2.5)));
    const lean = uWindStrength.mul(flex).mul(hFac).mul(float(0.48).add(gust.mul(0.52)));
    const dx = wDir.x.mul(lean).add(flutter.mul(0.14).mul(uWindStrength).mul(flex).mul(hFac));
    const dz = wDir.y.mul(lean).add(flutter.mul(0.11).mul(uWindStrength).mul(flex).mul(hFac));
    const dy = abs(lean).mul(-0.18);
    return positionLocal.add(vec3(dx, dy, dz));
  })();

  return mat;
}

/**
 * Bianliang Floating Lotus Pad / Blossom Bobbing Wind Material
 */
export function createLotusBobTSLMaterial({ color = 0x3b7a48, roughness = 0.62, side = THREE.DoubleSide, bobScale = 1.0 } = {}) {
  const mat = new THREE.MeshStandardNodeMaterial({ color, roughness, side });
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const bScale = float(bobScale);

  mat.positionNode = Fn(() => {
    const lPh = positionLocal.x.mul(0.45).add(positionLocal.z.mul(0.38));
    const wAmp = float(0.015).add(uWindStrength.mul(0.065)).mul(bScale);
    const dy = sin(uWindTime.mul(1.9).add(lPh)).mul(wAmp)
      .add(cos(uWindTime.mul(2.4).add(lPh)).mul(positionGeometry.x).mul(wAmp).mul(1.8));
    return positionLocal.add(vec3(0.0, dy, 0.0));
  })();

  return mat;
}

/**
 * Shared Wind Sway Node for Main World Trees, Pine Crowns & Willows (`world.js`, `scroll-content.js`)
 */
export function makeWorldTreeWindPositionNode() {
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;

  return Fn(() => {
    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const wp = positionLocal;
    const phase = dot(wp.xz, wDir).mul(0.055).add(wp.x.mul(0.025)).add(wp.z.mul(0.045));
    const gust = float(0.52).add(sin(uWindTime.mul(0.62).sub(phase.mul(0.35))).mul(0.48));
    const swayH = max(0.0, positionGeometry.y.add(1.0));
    const bend = float(0.04).add(wStr.mul(0.28)).mul(swayH).mul(gust);
    const flutter = sin(uWindTime.mul(1.75).add(phase)).mul(float(0.04).add(wStr.mul(0.14))).mul(swayH);
    const total = bend.add(flutter);
    return positionLocal.add(vec3(wDir.x.mul(total), abs(bend).mul(-0.14), wDir.y.mul(total)));
  })();
}

/**
 * Woodland Wind Foliage Material (`song-woodlands.js`)
 */
export function createWoodlandWindTSLMaterial({ swayAmp = 0.085, roughness = 0.92, side = THREE.DoubleSide } = {}) {
  const key = `${swayAmp.toFixed(3)}|${roughness.toFixed(2)}|${side}`;
  if (WOODLAND_WIND_MAT_CACHE.has(key)) return WOODLAND_WIND_MAT_CACHE.get(key);
  const mat = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness,
    side,
  });
  // 山林林冠日光次表面透叶微光
  mat.emissiveNode = Fn(() => {
    const NdotV = clamp(dot(normalViewGeometry, positionViewDirection), 0.0, 1.0);
    const rim = pow(float(1.0).sub(NdotV), 2.2);
    return diffuseColor.rgb.mul(vec3(0.28, 0.27, 0.14)).mul(float(0.09).add(rim.mul(0.28)));
  })();
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;
  const amp = float(swayAmp);

  mat.positionNode = Fn(() => {
    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const wp = positionLocal;
    const wPhase = dot(wp.xz, wDir).mul(0.055).add(wp.x.mul(0.025)).add(wp.z.mul(0.032));
    const wGust = float(0.55).add(sin(uWindTime.mul(0.78).sub(wPhase.mul(0.45))).mul(0.45));
    const wHeight = max(0.0, positionGeometry.y);
    const wFlex = wHeight.mul(float(0.45).add(wHeight.mul(0.55)));
    const steadyLean = float(0.35).add(wStr.mul(1.95)).mul(wGust);
    const flutter = sin(uWindTime.mul(1.95).add(wPhase).add(positionGeometry.y.mul(1.4))).mul(float(0.35).add(wStr.mul(0.95)));
    const disp = wFlex.mul(amp).mul(steadyLean.add(flutter.mul(0.65)));
    return positionLocal.add(vec3(wDir.x.mul(disp), abs(disp).mul(-0.16), wDir.y.mul(disp)));
  })();

  WOODLAND_WIND_MAT_CACHE.set(key, mat);
  return mat;
}

/**
 * Interactive Painted Meadow Material (`painted-meadows.js`):
 * Wind grass wave + player sword-wake parting + Song silk soft-focus distance melt!
 */
export function createPaintedMeadowTSLMaterial(playerWakeUniform, { softFocus = false } = {}) {
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: softFocus ? 0.95 : 0.88,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;

  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;
  const uWake = playerWakeUniform?.isNode ? playerWakeUniform : uniform(playerWakeUniform?.value ?? new THREE.Vector4(0, -100, 0, 5));

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const stemBase = clamp(positionGeometry.y.div(0.68), 0.0, 1.35);
    const stemFlex = stemBase.mul(stemBase);

    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const waveCoord = dot(wp.xz, wDir).mul(0.068).sub(uWindTime.mul(1.95));
    const gustWave = sin(waveCoord).mul(0.5).add(0.5);
    const fineFlutter = sin(wp.x.mul(0.34).sub(wp.z.mul(0.27)).add(uWindTime.mul(3.4)));
    const bendAmt = float(0.04).add(wStr.mul(0.34)).mul(float(0.42).add(gustWave.mul(0.58)))
      .add(fineFlutter.mul(float(0.015).add(wStr.mul(0.055))));

    const dx = wDir.x.mul(bendAmt).mul(stemFlex).toVar();
    const dz = wDir.y.mul(bendAmt).mul(stemFlex).toVar();
    const dy = abs(bendAmt).mul(-0.26).mul(stemFlex).toVar();

    // Sword low-flight grass parting wake
    const toGrass = wp.xz.sub(uWake.xz);
    const dHoriz = length(toGrass);
    const dVert = abs(wp.y.sub(uWake.y));
    const wakeRadius = max(2.5, uWake.w);
    const push = float(1.0).sub(smoothstep(0.35, wakeRadius, dHoriz))
      .mul(float(1.0).sub(smoothstep(1.5, 6.5, dVert)));
    const pushDir = select(dHoriz.greaterThan(0.05), toGrass.div(max(dHoriz, 0.05)), vec2(1.0, 0.0));
    dx.addAssign(pushDir.x.mul(push).mul(0.48).mul(stemFlex));
    dz.addAssign(pushDir.y.mul(push).mul(0.48).mul(stemFlex));
    dy.subAssign(push.mul(0.18).mul(stemFlex));

    return positionLocal.add(vec3(dx, dy, dz));
  })();

  mat.postDiffuseColorNode = Fn(() => {
    const camDist = length(cameraPosition.sub(positionWorld));
    if (softFocus) {
      const haze = smoothstep(42.0, 168.0, camDist);
      return mix(diffuseColor.rgb, vec3(0.165, 0.285, 0.185), float(0.26).add(haze.mul(0.40)));
    }
    const silkMelt = smoothstep(48.0, 185.0, camDist);
    return mix(diffuseColor.rgb, vec3(0.118, 0.258, 0.152), silkMelt.mul(0.36));
  });

  return mat;
}

/**
 * Farmland Crops / Rice Seedlings / Bamboo / Village Grass Wind Materials
 */
const CROP_WIND_MAT_CACHE = new Map();
let SIMPLE_BAMBOO_WIND_MAT = null;
let VILLAGE_PLANT_WIND_MAT = null;
let WATERFRONT_FLORA_MAT = null;

export function createCropWindTSLMaterial(timeUniform = null, { ampX = 0.075, ampZ = 0.048, minY = 0.10, maxY = 0.78, roughness = 0.84 } = {}) {
  const canCache = !timeUniform;
  const key = canCache ? `${ampX.toFixed(3)}|${ampZ.toFixed(3)}|${minY.toFixed(2)}|${maxY.toFixed(2)}|${roughness.toFixed(2)}` : '';
  if (canCache && CROP_WIND_MAT_CACHE.has(key)) return CROP_WIND_MAT_CACHE.get(key);
  const mat = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;
  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStr = GLOBAL_WIND_UNIFORMS.uWindStrength;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const flex = smoothstep(minY, maxY, positionGeometry.y);
    const gust = sin(uTime.mul(2.15).add(wp.x.mul(0.14)).add(wp.z.mul(0.09)))
      .add(sin(uTime.mul(3.60).sub(wp.x.mul(0.27)).add(wp.z.mul(0.22))).mul(0.45));
    const scale = float(0.85).add(uWindStr.mul(0.95));
    return positionLocal.add(vec3(gust.mul(ampX).mul(flex).mul(scale), 0.0, gust.mul(ampZ).mul(flex).mul(scale)));
  })();

  if (canCache) CROP_WIND_MAT_CACHE.set(key, mat);
  return mat;
}

export function createSimpleBambooWindTSLMaterial() {
  if (SIMPLE_BAMBOO_WIND_MAT) return SIMPLE_BAMBOO_WIND_MAT;
  const mat = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const uTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStr = GLOBAL_WIND_UNIFORMS.uWindStrength;

  mat.positionNode = Fn(() => {
    const bamFlex = smoothstep(0.35, 1.0, positionGeometry.y);
    const bamWave = sin(uTime.mul(1.85).add(positionLocal.x.mul(0.31)).add(positionLocal.z.mul(0.27)))
      .mul(float(0.022).add(uWindStr.mul(0.045))).mul(bamFlex);
    return positionLocal.add(vec3(bamWave, 0.0, bamWave.mul(0.65)));
  })();

  SIMPLE_BAMBOO_WIND_MAT = mat;
  return mat;
}

export function createVillagePlantWindTSLMaterial() {
  if (VILLAGE_PLANT_WIND_MAT) return VILLAGE_PLANT_WIND_MAT;
  const mat = new THREE.MeshStandardNodeMaterial({
    vertexColors: true,
    roughness: 1.0,
    side: THREE.DoubleSide,
  });
  const uTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStr = GLOBAL_WIND_UNIFORMS.uWindStrength;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const phase = wp.x.mul(0.071).add(wp.z.mul(0.053));
    const gust = float(0.65).add(sin(uTime.mul(0.41).add(phase.mul(0.23))).mul(0.35)).mul(float(0.85).add(uWindStr.mul(1.1)));
    const flex = positionGeometry.y.mul(positionGeometry.y);
    const dx = sin(uTime.mul(1.8).add(phase).add(positionGeometry.y.mul(0.7))).mul(flex).mul(0.12).mul(gust);
    const dz = cos(uTime.mul(1.35).add(phase)).mul(flex).mul(0.075).mul(gust);
    return positionLocal.add(vec3(dx, 0.0, dz));
  })();

  VILLAGE_PLANT_WIND_MAT = mat;
  return mat;
}

// ============================================================================
// Waterfront Kit Botanical Materials (`waterfront-kit.js`)
// ============================================================================

export function createWaterfrontFloraTSLMaterial() {
  if (WATERFRONT_FLORA_MAT) return WATERFRONT_FLORA_MAT;
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;

  const aSoft = attribute('aSoft', 'float');
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const wProj = dot(wp.xz, wDir);
    const windWave = sin(wProj.mul(0.055).sub(uWindTime.mul(1.75)))
      .add(sin(wp.x.mul(0.11).sub(wp.z.mul(0.085)).sub(uWindTime.mul(2.65))).mul(0.45));
    const gust = float(0.52).add(sin(wProj.mul(0.018).sub(uWindTime.mul(0.65))).mul(0.48));
    const hBase = clamp(positionGeometry.y.div(2.25), 0.0, 1.35);
    const h2 = hBase.mul(hBase);
    const sway = h2.mul(float(0.08).add(wStr.mul(0.48))).mul(gust);
    const steadyBend = h2.mul(wStr).mul(0.42);
    const flutter = aSoft.mul(sin(uWindTime.mul(4.4).add(wp.x.mul(0.7)).add(positionGeometry.y.mul(3.1)))).mul(float(0.016).add(wStr.mul(0.045)));
    const totalBend = steadyBend.add(windWave.mul(sway)).add(flutter);
    return positionLocal.add(vec3(wDir.x.mul(totalBend), abs(totalBend).mul(-0.24), wDir.y.mul(totalBend)));
  })();

  // Warm backlit feathery reed plume translucency
  mat.emissiveNode = vec3(0.085, 0.072, 0.042).mul(aSoft).mul(step(0.15, aSoft));
  WATERFRONT_FLORA_MAT = mat;
  return mat;
}

export function createForkedVeinLotusPadTSLMaterial(timeUniform = null, isCupped = false) {
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;

  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;
  const aPadMeta = attribute('aPadMeta', 'vec3');
  const cupped = float(isCupped ? 1.0 : 0.0);

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const lPhase = wp.x.mul(0.24).add(wp.z.mul(0.21)).add(aPadMeta.x.mul(6.283));
    const bob = sin(uTime.mul(1.45).add(lPhase)).mul(0.014);
    const rockX = cos(uTime.mul(1.2).add(lPhase)).mul(mix(0.016, 0.032, cupped));
    const rockZ = sin(uTime.mul(1.05).add(lPhase.mul(1.3))).mul(mix(0.014, 0.028, cupped));
    const dy = bob.add(positionGeometry.x.mul(rockX)).add(positionGeometry.z.mul(rockZ));
    const dx = rockX.mul(mix(0.12, 0.45, cupped));
    return positionLocal.add(vec3(dx, dy, 0.0));
  })();

  mat.postDiffuseColorNode = Fn(() => {
    const leafUv = uv();
    const lp = leafUv.sub(vec2(-0.06, 0.0));
    const r = clamp(length(lp), 0.0, 1.08);
    const ang = atan(lp.y, lp.x);
    const seed = aPadMeta.x;
    const age = aPadMeta.y;
    const wetness = aPadMeta.z;

    const lushJade = vec3(0.18, 0.39, 0.21);
    const deepOlive = vec3(0.13, 0.31, 0.17);
    const youngBronze = vec3(0.35, 0.25, 0.16);
    const agedGold = vec3(0.48, 0.42, 0.18);

    const sectorTone = sin(ang.mul(7.0).add(seed.mul(12.0))).mul(0.5).add(0.5);
    const leafCol = mix(deepOlive, lushJade, clamp(float(0.35).add(sectorTone.mul(0.55)).sub(r.mul(0.22)), 0.0, 1.0)).toVar();

    const youngMask = float(1.0).sub(smoothstep(0.08, 0.32, age));
    leafCol.assign(mix(leafCol, youngBronze, youngMask.mul(smoothstep(0.32, 0.96, r)).mul(0.72)));

    const oldMask = smoothstep(0.68, 0.95, age);
    const spotNoise = tslHash21(floor(lp.mul(18.0).add(vec2(seed.mul(30.0)))));
    leafCol.assign(mix(leafCol, agedGold, oldMask.mul(smoothstep(0.55, 1.02, r)).mul(0.68)));
    const spotMask = step(0.2, oldMask).mul(step(0.91, spotNoise)).mul(step(0.35, r));
    leafCol.assign(mix(leafCol, vec3(0.26, 0.16, 0.09), spotMask.mul(0.55).mul(oldMask)));

    // 15 twice-forking radial veins
    const nV = float(15.0);
    const tau = float(6.2831853);
    const rSafe = max(r, 0.05);
    const v1 = abs(fract(ang.mul(nV).div(tau).add(0.5)).sub(0.5)).mul(tau.div(nV)).mul(rSafe);
    const v2 = abs(fract(ang.mul(nV.mul(2.0)).div(tau).add(0.25)).sub(0.5)).mul(tau.div(nV.mul(2.0))).mul(rSafe);
    const v3 = abs(fract(ang.mul(nV.mul(4.0)).div(tau).add(0.125)).sub(0.5)).mul(tau.div(nV.mul(4.0))).mul(rSafe);

    const m1 = float(1.0).sub(smoothstep(0.005, 0.022, v1)).mul(float(1.0).sub(smoothstep(0.42, 0.62, r)));
    const m2 = float(1.0).sub(smoothstep(0.004, 0.017, v2)).mul(smoothstep(0.36, 0.50, r)).mul(float(1.0).sub(smoothstep(0.70, 0.86, r)));
    const m3 = float(1.0).sub(smoothstep(0.003, 0.013, v3)).mul(smoothstep(0.64, 0.78, r));
    const veinMask = clamp(max(m1, max(m2.mul(0.85), m3.mul(0.68))), 0.0, 1.0);

    const hubSpot = float(1.0).sub(smoothstep(0.03, 0.095, r));
    leafCol.assign(mix(leafCol, vec3(0.54, 0.66, 0.42), veinMask.mul(0.65)));
    leafCol.assign(mix(leafCol, vec3(0.62, 0.70, 0.45), hubSpot.mul(0.82)));

    const quilt = sin(ang.mul(nV)).mul(0.045).mul(smoothstep(0.15, 0.75, r));
    leafCol.addAssign(vec3(quilt.mul(0.5), quilt.mul(0.7), quilt.mul(0.3)));
    leafCol.mulAssign(float(1.0).sub(smoothstep(0.88, 1.02, r).mul(0.18)));

    const poolRadius = float(0.16).add(wetness.mul(0.24));
    const waterPool = float(1.0).sub(smoothstep(poolRadius.mul(0.55), poolRadius, r.add(sin(ang.mul(5.0).add(seed.mul(9.0))).mul(0.04))))
      .mul(step(0.35, wetness));
    leafCol.assign(mix(leafCol, vec3(0.56, 0.70, 0.68), waterPool.mul(0.48)));

    const isPad = step(leafUv.x, 1.6);
    return select(isPad.greaterThan(0.5), diffuseColor.rgb.mul(leafCol), diffuseColor.rgb);
  });

  return mat;
}

export function createNoddingBlossomTSLMaterial(timeUniform = null) {
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.58,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;
  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;

  mat.positionNode = Fn(() => {
    const wp = positionLocal;
    const bPhase = wp.x.mul(0.29).add(wp.z.mul(0.23));
    const nod = sin(uTime.mul(1.55).add(bPhase)).mul(0.032);
    const lift = positionGeometry.y.add(0.35);
    const dx = nod.mul(lift);
    const dz = cos(uTime.mul(1.25).add(bPhase)).mul(0.024).mul(lift);
    const dy = sin(uTime.mul(1.4).add(bPhase)).mul(0.012);
    return positionLocal.add(vec3(dx, dy, dz));
  })();

  mat.emissiveNode = vec3(0.045, 0.022, 0.028).mul(smoothstep(0.45, 0.9, diffuseColor.r));
  return mat;
}

export function createPileWeedTSLMaterial(timeUniform = null) {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  mat.userData.noCastShadow = true;
  const uTime = timeUniform?.isNode ? timeUniform : GLOBAL_WIND_UNIFORMS.uWindTime;
  const aSoft = attribute('aSoft', 'float');

  mat.positionNode = Fn(() => {
    const p = positionLocal;
    const depthFrac = clamp(float(0.06).sub(p.y).div(0.26), 0.0, 1.0);
    const wave = sin(uTime.mul(2.1).add(p.x.mul(1.4)).add(p.z.mul(1.1)).add(aSoft.mul(6.28)));
    const dx = wave.mul(0.055).mul(depthFrac);
    const dz = cos(uTime.mul(1.7).add(p.x.mul(1.1)).add(aSoft.mul(6.28))).mul(0.045).mul(depthFrac);
    return p.add(vec3(dx, 0.0, dz));
  })();

  return mat;
}

// ============================================================================
// Wind-Billowed Boat & Treasure-Ship Sails (`boat.js`, `song-treasure-ships.js`)
// ============================================================================

export function createBoatSailTSLMaterial(materials) {
  const mat = new SongStandardNodeMaterial({
    color: 0xe6dac0,
    map: materials?.cloth?.map ?? null,
    bumpMap: materials?.cloth?.bumpMap ?? null,
    bumpScale: 0.018,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindGust = GLOBAL_WIND_UNIFORMS.uWindGust;

  mat.localPositionNode = Fn(() => {
    const p = positionLocal;
    const wStr = clamp(uWindStrength, 0.14, 1.4);
    // 宋代帆布局部坐标 x∈[-1.15..1.15], y∈[-1.55..1.55]：即使二级微风亦自然迎风鼓腹、竹骨间帆面波浪翻涌！
    const midX = cos(clamp(p.x.div(1.18), -1.0, 1.0).mul(1.5707));
    const midY = cos(clamp(p.y.div(1.60), -1.0, 1.0).mul(1.5707));
    const bellyMask = max(0.0, midX.mul(float(0.38).add(midY.mul(0.62))));
    const edgeMask = smoothstep(0.28, 1.0, abs(p.x).div(1.15)).mul(float(0.45).add(midY.mul(0.55)));
    const breathe = sin(uWindTime.mul(1.85)).mul(0.18).add(0.86);
    const puff = float(0.18).add(wStr.mul(0.58)).mul(breathe).mul(float(0.82).add(uWindGust.mul(0.32)));
    const wave1 = sin(uWindTime.mul(float(3.6).add(wStr.mul(3.8))).sub(p.y.mul(3.8)).add(p.x.mul(2.1)));
    const wave2 = cos(uWindTime.mul(float(5.2).add(wStr.mul(4.2))).add(p.y.mul(6.4)).sub(p.x.mul(3.2))).mul(0.45);
    const flutter = wave1.add(wave2).mul(float(0.085).add(wStr.mul(0.16))).mul(bellyMask.mul(0.55).add(edgeMask.mul(0.95)));
    const dz = bellyMask.mul(puff).add(flutter);
    const dx = sin(uWindTime.mul(2.4).add(p.y.mul(2.2))).mul(float(0.045).add(wStr.mul(0.09))).mul(midY.mul(0.5).add(0.5));
    const dy = float(1.0).sub(smoothstep(0.12, 0.72, wStr)).mul(-0.05).mul(bellyMask);
    return vec3(p.x.add(dx), p.y.add(dy), p.z.add(dz));
  });

  return mat;
}

export function createTreasureShipSailTSLMaterial(baseClothMat) {
  const mat = new SongStandardNodeMaterial({
    color: baseClothMat?.color ? baseClothMat.color.clone() : new THREE.Color(0xe6dcc0),
    map: baseClothMat?.map ?? null,
    bumpMap: baseClothMat?.bumpMap ?? null,
    bumpScale: baseClothMat?.bumpScale ?? 0.015,
    vertexColors: baseClothMat?.vertexColors ?? true,
    roughness: baseClothMat?.roughness ?? 0.88,
    side: THREE.DoubleSide,
  });
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindGust = GLOBAL_WIND_UNIFORMS.uWindGust;

  mat.localPositionNode = Fn(() => {
    const p = positionLocal;
    const active = step(2.8, p.y);
    const wStr = clamp(uWindStrength, 0.05, 1.4);
    const sailH = clamp(p.y.sub(2.8).div(11.0), 0.0, 1.0);
    const belly = sin(sailH.mul(3.14159265)).mul(float(0.35).add(clamp(abs(p.x).div(3.0), 0.0, 1.0).mul(0.65)));
    const puff = wStr.sub(0.28).mul(0.62).mul(float(0.78).add(uWindGust.mul(0.35)));
    const flutter = sin(uWindTime.mul(float(3.8).add(wStr.mul(4.2))).add(p.y.mul(1.9)).add(p.z.mul(0.7)))
      .mul(float(0.04).add(wStr.mul(0.14)));
    const dz = belly.mul(puff).add(flutter.mul(float(0.35).add(sailH.mul(0.65)))).mul(active);
    const dx = cos(uWindTime.mul(float(3.1).add(wStr.mul(3.6))).add(p.y.mul(2.2)))
      .mul(float(0.03).add(wStr.mul(0.09))).mul(sailH).mul(active);
    return vec3(p.x.add(dx), p.y, p.z.add(dz));
  });

  return mat;
}
