import {moonShade} from './moon-node.js';
import * as THREE from 'three/webgpu';
import { sky } from 'three/addons/objects/SkyMesh.js';
import { overcast } from './weather-field.js';
import {
  Fn,
  float,
  vec2,
  vec3,
  vec4,
  uniform,
  normalize,
  dot,
  max,
  pow,
  mix,
  clamp,
  smoothstep,
  floor,
  fract,
  abs,
  atan,
  exp,
  length,
  sin,
  select,
  positionGeometry,
  cameraPosition,
  cameraViewMatrix,
  cameraProjectionMatrix,
} from 'three/tsl';
import { tslHash31 } from './material-base.js';

// ============================================================================
// Native TSL Physical Song-Painting Sky Domes (Rayleigh + Mie + Silk Palette)
// Replaces legacy WebGL Sky.js fragment shader patching cleanly for WebGPU r188!
// ============================================================================

/**
 * Main World 《千里江山》 Sky Dome:
 * Northern Song aged-silk warm horizon -> celadon mid-sky -> mineral-blue zenith,
 * blended with physical Rayleigh + Mie sun halo scattering & crisp solar/lunar disc,
 * smoothly driven across all 12 Shichen (辰巳/午未/申酉/戌亥/寅卯).
 */
export function createSongSkyDome({ radius = 420, cloudSky = false } = {}) {
  const uSkyHorizon = uniform(new THREE.Color(0.68, 0.59, 0.39));
  const uSkyMid = uniform(new THREE.Color(0.36, 0.52, 0.50));
  const uSkyZenith = uniform(new THREE.Color(0.17, 0.34, 0.43));
  const uSunGlowTint = uniform(new THREE.Color(0.18, 0.12, 0.04));
  const uSunDir = uniform(new THREE.Vector3(-0.64, 0.60, 0.48).normalize());
  const uAtmosScatterScale = uniform(0.13);
  // Sample the r188 SkyNode by dome direction, including in the reflected
  // camera. Our original sun disc, horizon and evening palette stay in charge.
  const daylight = cloudSky ? sky(positionGeometry) : null;
  if (daylight) {
    daylight.sunPosition = uSunDir;
    daylight.rayleigh.value = 1.7;
    daylight.mieCoefficient.value = .009;
    daylight.cloudScale.value = .00036;
    daylight.cloudSpeed.value = .000013;
    daylight.cloudDensity.value = .50;
    daylight.cloudCoverage.value = .47;
    daylight.cloudElevation.value = .59;
    daylight.showSunDisc.value = 0;
  }

  const skyColorNode = Fn(() => {
    const dir = normalize(positionGeometry);
    const elev = clamp(dir.y, 0.0, 1.0);
    const belowH = clamp(dir.y.negate(), 0.0, 1.0);

    // 3-stop Northern Song silk & mineral pigment sky gradient with soft horizon haze cushion
    const horizonToMid = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.26, elev));
    const upperSky = mix(horizonToMid, uSkyZenith, smoothstep(0.22, 0.74, elev));
    const lowerSky = mix(uSkyHorizon, uSkyHorizon.mul(0.84), pow(belowH, 0.55));
    const baseSky = select(dir.y.greaterThanEqual(0.0), upperSky, lowerSky).toVar();
    // Soft aged-silk horizon veil so distant water & peaks dissolve seamlessly into the sky band
    const horizonVeil = exp(abs(dir.y).mul(-14.0)).mul(0.18);
    baseSky.assign(mix(baseSky, uSkyHorizon, horizonVeil));

    // Physical Mie forward scatter + solar aureole + warm horizon silk glow
    const sunDirN = normalize(uSunDir);
    const cosTheta = max(dot(dir, sunDirN), 0.0);
    const sunGlow = pow(cosTheta, 6.0).mul(float(1.0).sub(smoothstep(0.0, 0.58, elev)));
    baseSky.addAssign(uSunGlowTint.mul(sunGlow));

    // Rayleigh-Mie atmospheric scatter contribution (subtle solar disc & golden corona)
    const g = float(0.78);
    const g2 = g.mul(g);
    const denom = pow(float(1.0).add(g2).sub(g.mul(2.0).mul(cosTheta)).max(0.001), 1.5);
    const miePhase = float(0.045).mul(float(1.0).sub(g2)).div(denom);
    const horizonAirMass = float(1.0).div(elev.add(0.14));
    const scatterColor = mix(vec3(0.45, 0.62, 0.72), vec3(1.15, 0.96, 0.72), clamp(pow(cosTheta, 3.0).add(0.25), 0.0, 1.0));
    const scatter = clamp(scatterColor.mul(horizonAirMass.mul(0.16).add(miePhase.mul(0.55))), vec3(0.0), vec3(1.5));
    baseSky.addAssign(scatter.mul(uAtmosScatterScale));

    if (daylight) {
      // SkyNode emits scene radiance. Roll off the top end for the scroll's
      // exposure and keep the lowest band matched to the distant mountain fog.
      const radiance = max(daylight.rgb, vec3(0)).mul(.22).toVar();
      const daySky = radiance.div(radiance.mul(.62).add(1));
      // Keep the warm mist visible just above the foothills and retain the
      // physical sun and moving cumulus at higher angles.
      const weight = smoothstep(.025,.238,elev).mul(smoothstep(.025,.115,uAtmosScatterScale))
        .mul(mix(.412,.724,smoothstep(.16,.64,elev)));
      baseSky.assign(mix(baseSky, daySky, weight));
    }
    // Soft bright sun disc when sun is above horizon
    const sunAbove = smoothstep(-0.04, 0.08, sunDirN.y);
    const sunDisc = smoothstep(0.9986, 0.9995, cosTheta).mul(1.25).mul(sunAbove);
    const sunCorona = pow(cosTheta, 48.0).mul(0.26).mul(sunAbove);
    baseSky.addAssign(vec3(1.0, 0.93, 0.78).mul(sunDisc.add(sunCorona)).mul(clamp(uAtmosScatterScale.mul(7.5), 0.0, 1.0)));

    return vec4(overcast(baseSky,elev), 1.0);
  })();

  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthTest: cloudSky,
    depthWrite: false,
    fog: false,
  });
  material.colorNode = skyColorNode;
  if (daylight) material.addEventListener('dispose', () => daylight.dispose());
  // Keep the dome centred on the active camera, including the water mirror.
  // The late cloud pass must use z=w. Even .9995*w occludes distant peaks.
  material.vertexNode = Fn(() => {
    const clipPos = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(positionGeometry.add(cameraPosition), 1.0));
    return vec4(clipPos.x, clipPos.y, cloudSky ? clipPos.w : clipPos.w.mul(0.9995), clipPos.w);
  })();

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 22), material);
  mesh.name = 'qinglv-morning-sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = cloudSky ? 9900 : -1000;

  // Expose legacy-compatible uniform wrappers so `day-night-system.js` & `rendering.js` work seamlessly
  const skyUniforms = {
    uSkyHorizon,
    uSkyMid,
    uSkyZenith,
    uSunGlowTint,
    uAtmosScatterScale,
    uSunDir,
  };

  return { mesh, material, skyUniforms };
}

/**
 * Bianliang Imperial Capital & Secret Realms Physical Sky Dome:
 * Atmospheric gradient + Rayleigh/Mie solar/lunar halo + sharp disc + twinkling night starfield!
 */
export function createBianliangSkyDome({ radius = 420 } = {}) {
  const uTopColor = uniform(new THREE.Color(0x4b87ad));
  const uHorizonColor = uniform(new THREE.Color(0xcbe0e3));
  const uGroundColor = uniform(new THREE.Color(0x88a49c));
  const uSunDir = uniform(new THREE.Vector3(0.55, 0.72, 0.42).normalize());
  const uSunColor = uniform(new THREE.Color(0xfff2cc));
  const uNightFactor = uniform(0.0);
  const uMoon = uniform(new THREE.Vector2(0,1));
  const uTime = uniform(0.0);

  const skyNode = Fn(() => {
    const d = normalize(positionGeometry);
    const h = d.y;

    const aboveCol = mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.56));
    const belowCol = mix(uHorizonColor, uGroundColor, pow(clamp(h.negate(), 0.0, 1.0), 0.45));
    const col = select(h.greaterThanEqual(0.0), aboveCol, belowCol).toVar();

    // Solar / lunar Mie scattering halo + bright disc
    const sunDot = max(dot(d, normalize(uSunDir)), 0.0);
    const halo = pow(sunDot, 10.0).mul(0.36).add(pow(sunDot, 64.0).mul(0.58));
    const disc = smoothstep(0.9985, 0.9994, sunDot).mul(1.65);
    // The same bright spot serves the sun and the moon. Only the latter
    // gets a terminator; preserve the sun throughout the day.
    const right = normalize(vec2(uSunDir.z.negate(),uSunDir.x));
    const x = dot(d.xz,right).div(.052);
    const r2 = sunDot.mul(sunDot).oneMinus().div(.052 * .052);
    const phase = moonShade(x,r2,uMoon);
    const night = smoothstep(.18,.87,uNightFactor);
    const discLight = disc.mul(mix(1,phase,night));
    const glow = halo.mul(mix(1,uMoon.y.add(1).mul(.5),night));
    col.addAssign(uSunColor.mul(glow.add(discLight)));

    // Crisp circular pinpoint night starfield (equal-angle cube-face 2D projection, zero blocky voxel squares!)
    const starVis = smoothstep(0.05, 0.30, h).mul(smoothstep(0.22, 0.85, uNightFactor));
    const ad = abs(d);
    const isX = ad.x.greaterThanEqual(ad.y).and(ad.x.greaterThanEqual(ad.z));
    const isY = isX.not().and(ad.y.greaterThanEqual(ad.z));
    const major = select(isX, ad.x, select(isY, ad.y, ad.z)).max(0.0001);
    const uFace = select(isX, d.z.div(major), d.x.div(major));
    const vFace = select(isY, d.z.div(major), d.y.div(major));
    const faceId = select(
      isX,
      select(d.x.greaterThan(0.0), float(0.0), float(1.0)),
      select(
        isY,
        select(d.y.greaterThan(0.0), float(2.0), float(3.0)),
        select(d.z.greaterThan(0.0), float(4.0), float(5.0)),
      ),
    );
    // Equal-angle projection in [-PI/4, PI/4] prevents any stretching near cube corners
    const faceUV = vec2(atan(uFace), atan(vFace));

    // Gentle inclined Milky Way band across the night vault
    const mwPlane = d.x.mul(0.36).add(d.y.mul(-0.56)).add(d.z.mul(0.74));
    const mwBand = exp(mwPlane.mul(mwPlane).negate().mul(10.5));
    col.addAssign(vec3(0.032, 0.046, 0.075).mul(mwBand).mul(starVis));

    const evalStarLayer = (gridScale, layerId, threshold, sharpness, brightness, haloBoost) => {
      const g = faceUV.mul(gridScale);
      const cell = floor(g);
      const f = fract(g);
      const seed = vec3(cell.x, cell.y, faceId.add(layerId));
      const hProb = tslHash31(seed);
      const hJx = tslHash31(seed.add(vec3(19.7, 43.1, 7.3)));
      const hJy = tslHash31(seed.add(vec3(61.3, 13.9, 29.1)));
      const hMeta = tslHash31(seed.add(vec3(83.1, 97.7, 41.3)));

      // Keep star center strictly inside [0.24, 0.76]^2 so circular profile reaches 0 well inside cell
      const center = vec2(hJx, hJy).mul(0.52).add(0.24);
      const dist = length(f.sub(center));
      const edgeMask = float(1.0).sub(smoothstep(0.03, 0.22, dist));
      const core = exp(dist.mul(dist).negate().mul(sharpness)).mul(edgeMask);
      const halo = exp(dist.mul(dist).negate().mul(sharpness * 0.16)).mul(edgeMask).mul(haloBoost);
      const rarity = smoothstep(threshold, threshold + 0.015, hProb);
      const mag = pow(clamp(hProb.sub(threshold).div(1.0 - threshold), 0.0, 1.0), 0.65).mul(0.75).add(0.35);
      const twFreq = float(1.6).add(hMeta.mul(2.4));
      const twinkle = float(0.72).add(sin(uTime.mul(twFreq).add(hMeta.mul(62.8))).mul(0.28));

      // Authentic starlight color temperature (ice-blue -> ivory white -> warm amber-gold)
      const coolStar = vec3(0.76, 0.87, 1.0);
      const whiteStar = vec3(0.98, 0.96, 0.91);
      const warmStar = vec3(1.0, 0.86, 0.66);
      const tint = select(
        hMeta.lessThan(0.28),
        mix(coolStar, whiteStar, hMeta.div(0.28)),
        mix(whiteStar, warmStar, clamp(hMeta.sub(0.28).div(0.72), 0.0, 1.0)),
      );
      return tint.mul(core.add(halo)).mul(rarity).mul(mag).mul(twinkle).mul(brightness);
    };

    // Layer 1: Primary bright constellation stars (crisp pinpoint + delicate glow)
    const stars1 = evalStarLayer(58.0, 11.0, 0.955, 220.0, 1.35, 0.16);
    // Layer 2: Medium celestial field stars
    const stars2 = evalStarLayer(118.0, 37.0, 0.935, 195.0, 0.92, 0.06);
    // Layer 3: Fine Milky Way diamond dust (denser along galactic ribbon)
    const stars3 = evalStarLayer(205.0, 73.0, 0.910, 170.0, 0.58, 0.0).mul(float(0.42).add(mwBand.mul(1.15)));

    col.addAssign(stars1.add(stars2).add(stars3).mul(starVis));

    return vec4(overcast(col,h), 1.0);
  })();

  const material = new THREE.MeshBasicNodeMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
  material.colorNode = skyNode;
  material.vertexNode = Fn(() => {
    const clipPos = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(positionGeometry.add(cameraPosition), 1.0));
    return vec4(clipPos.x, clipPos.y, clipPos.w.mul(0.9995), clipPos.w);
  })();

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 20), material);
  mesh.name = 'bianliang-sky-dome';
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;

  return {
    mesh,
    material,
    uniforms: {
      uTopColor,
      uHorizonColor,
      uGroundColor,
      uSunDir,
      uSunColor,
      uNightFactor,
      uMoon,
      uTime,
    },
  };
}
