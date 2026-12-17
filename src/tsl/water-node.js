import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  Loop,
  float,
  int,
  vec2,
  vec3,
  vec4,
  uniform,
  uniformArray,
  texture,
  uv,
  positionGeometry,
  positionWorld,
  cameraPosition,
  reflector,
  sin,
  cos,
  atan,
  abs,
  sqrt,
  exp,
  pow,
  min,
  max,
  floor,
  fract,
  clamp,
  mix,
  smoothstep,
  select,
  dot,
  length,
  normalize,
  reflect,
  dFdx,
  dFdy,
  modelWorldMatrix,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { SongStandardNodeMaterial, tslHash21, tslHash22, tslNoise2, tslNoise2Deriv } from './material-base.js';
import { SONG_TERRAIN_TIME_UNIFORM, SONG_MOUNTAIN_LIGHT_UNIFORMS } from './terrain-foliage-node.js';

// r188dev's reflector normally binds a shared render target until its first
// capture. Compiling another reflector with a different scale resizes that
// target, invalidating textures still used by deferred water draws. Keep a
// tiny private texture alive through first use, resizes and quality toggles.
export function waterReflection(resolutionScale){
  const idle=new THREE.DataTexture(new Uint16Array(4),1,1,THREE.RGBAFormat,THREE.HalfFloatType);
  idle.name='water-before-first-reflection';
  idle.needsUpdate=true;
  const node=reflector({resolutionScale,bounces:false,defaultTexture:idle});
  // A mirror stores the same scene-linear radiance as the main HDR pass.
  // Tag both consistently so single-sample views share WebGPU pipelines
  // when the first boats, windows or trees enter the water reflection.
  idle.colorSpace=THREE.ColorManagement.workingColorSpace;
  const base=node.reflector;
  const targetFor=base.getRenderTarget;
  base.getRenderTarget=function(camera){
    const target=targetFor.call(this,camera);
    target.texture.colorSpace=THREE.ColorManagement.workingColorSpace;
    return target;
  };
  node.addEventListener('dispose',()=>idle.dispose());
  return node;
}

// ============================================================================
// Three.js r188dev Native WebGPU + TSL Water Architecture
// 1. Main World 《千里江山》 Great River:
//    - Real-time Planar Mirror Reflection (`reflector()`) distorted by waves!
//    - 2D Inverse-FFT Capillary-Gravity Wave Slope Field + 5 Pixel-AA Swells
//    - Raindrop concentric ripples + 12 Live Activity Emitters + Sword V-Wake
//    - Schlick Fresnel + Song Deep-Jade/Warm-Shallows + Sun Glitter Sparks
// 2. Imperial Bianliang Connected Waterways & Lakes:
//    - Upgraded over WebGL! Real-time Planar Mirror Reflection (`reflector()`)
//      for Iron Pagoda Lake, Pan-Yang Imperial Lakes, Bian/Cai/Jinshui/Wuzhang
//      Rivers, Jinmingchi & Longde Pond + 2D FFT capillary waves + night lanterns!
// 3. Soft Shoreline Wavelets (`createShorelineTSLMaterial`)
// ============================================================================

const rotVec2 = (p, angle) => {
  const c = cos(angle);
  const s = sin(angle);
  return vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)));
};

const sunSparksTSL = Fn(([p, t, alignMask, nearMask]) => {
  const q = p.mul(3.4);
  const cell = floor(q);
  const fracP = fract(q).sub(0.5);
  const rnd = tslHash22(cell);
  const jitter = rnd.sub(0.5).mul(0.68);
  const dist = length(fracP.sub(jitter));
  const spot = float(1.0).sub(smoothstep(0.035, 0.24, dist));
  const twinkle = pow(float(0.5).add(sin(t.mul(float(3.6).add(rnd.x.mul(4.5))).add(rnd.y.mul(6.28318))).mul(0.5)), 6.0);
  return spot.mul(twinkle).mul(alignMask).mul(nearMask);
});

const rainRippleRingTSL = Fn(([p, t]) => {
  const cell = floor(p);
  const fracP = fract(p).sub(0.5);
  const r0 = tslHash21(cell);
  const r1 = tslHash21(cell.add(vec2(17.3, 17.3)));
  const life = fract(t.mul(float(1.25).add(r0.mul(0.75))).add(r1));
  const center = vec2(r0, r1).sub(0.5).mul(0.45);
  const d = length(fracP.sub(center));
  const radius = life.mul(0.48);
  const ring = sin(d.sub(radius).mul(34.0)).mul(exp(abs(d.sub(radius)).mul(-14.0)));
  return ring.mul(float(1.0).sub(life)).mul(smoothstep(0.0, 0.12, life));
});

/**
 * Main World 《千里江山》 Great River TSL Material + Planar Reflector
 */
export function createGreatRiverTSLMaterial({
  waveTexture,
  // Preview materials may be created before a river simulation exists. The
  // two shader loops still index 16 trail samples and 12 activity centers.
  wakeTrailArray = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, .4, 0)),
  activityCentersArray = Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 1, 0)),
  sunDirectionVec = new THREE.Vector3(-0.64, 0.60, 0.48).normalize(),
  sunColorHex = 0xfff0c8,
  waterColorHex = 0x29685e,
  usePlanarReflection = true,
  reflectionScale = 0.36,
} = {}) {
  const uTime = uniform(0.0);
  const uNight = uniform(0.0);
  const uSunDirection = uniform(sunDirectionVec.clone().normalize());
  const uSunColor = uniform(new THREE.Color(sunColorHex));
  const uWaterColor = uniform(new THREE.Color(waterColorHex));
  const uSkyHorizon = uniform(new THREE.Color(0.68, 0.59, 0.39));
  const uSkyMid = uniform(new THREE.Color(0.36, 0.52, 0.50));
  const uFogColor = uniform(new THREE.Color(0xdcd3b6));
  const uFogNear = uniform(420.0);
  const uFogFar = uniform(3500.0);
  const uWakePos = uniform(new THREE.Vector4(-421, 12.0, -52, 0));
  const uWakeVel = uniform(new THREE.Vector4(0, -1, 0, 0));
  const uWakeTrailNode = uniformArray(wakeTrailArray, 'vec4');
  const uActivityCentersNode = uniformArray(activityCentersArray, 'vec4');
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;
  const uRainIntensity = GLOBAL_WIND_UNIFORMS.uRainIntensity;

  const reflection = usePlanarReflection ? waterReflection(reflectionScale) : null;
  const uMirrorVP=uniform(new THREE.Matrix4());
  const uMirrorMix=uniform(0);

  // Vertex gentle surface swell displacement matching sampleRiverSurfaceY
  const vertexPosNode = Fn(() => {
    const baseWorld = modelWorldMatrix.mul(vec4(positionGeometry, 1.0));
    const wScale = float(0.72).add(clamp(uWindStrength, 0.05, 1.4).mul(2.15));
    const alongW = dot(baseWorld.xz, normalize(uWindDir));
    const dz = sin(baseWorld.x.mul(0.021).add(baseWorld.z.mul(0.014)).add(uTime.mul(0.48))).mul(0.026)
      .add(sin(baseWorld.z.mul(0.038).sub(baseWorld.x.mul(0.009)).sub(uTime.mul(0.34))).mul(0.014))
      .add(sin(alongW.mul(0.045).sub(uTime.mul(float(0.95).add(uWindStrength.mul(1.45))))).mul(0.032).mul(uWindStrength))
      .mul(wScale);
    return vec3(positionGeometry.x, positionGeometry.y, positionGeometry.z.add(dz));
  })();

  const sampleWaveLayer = (p, tileMeters, angle, omega, t, warp) => {
    const uvW = rotVec2(p, angle).add(warp).div(tileMeters);
    const s = texture(waveTexture, uvW);
    const ph = omega.mul(t);
    return s.xy.mul(cos(ph)).add(s.zw.mul(sin(ph)));
  };

  const colorNode = Fn(() => {
    const p = positionWorld.xz;
    const toEye = cameraPosition.sub(positionWorld);
    const distanceToEye = length(toEye);
    const viewDirection = normalize(toEye.add(vec3(0.0, 0.0001, 0.0)));

    // Pixel footprint anti-aliasing in world meters
    const fp = max(max(length(dFdx(p)), length(dFdy(p))), 0.015);
    const nearDetail = float(1.0).sub(smoothstep(45.0, 520.0, distanceToEye));

    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const wDir = normalize(uWindDir);
    const wAngle = atan(wDir.y, wDir.x);
    const wAmp = float(0.62).add(wStr.mul(1.68));
    const wSpeed = float(0.78).add(wStr.mul(1.15));

    const gustField = tslNoise2Deriv(p.mul(0.014).sub(wDir.mul(float(0.04).add(wStr.mul(0.14))).mul(uTime)));
    const gust = mix(0.42, 1.24, smoothstep(0.24, 0.76, gustField.x)).mul(wAmp);
    const domainWarp = gustField.yz.mul(1.35).mul(float(0.75).add(wStr.mul(0.65))).add(
      vec2(
        sin(p.y.mul(0.045).add(uTime.mul(0.22).mul(wSpeed))),
        cos(p.x.mul(0.039).sub(uTime.mul(0.19).mul(wSpeed))),
      ).mul(0.42),
    );

    const slope = vec2(0.0).toVar();
    const roughLost = float(0.0).toVar();

    // 1) 5 Analytic long river swells
    const addSwell = (dirAngle, lambda, steep, tMul) => {
      const d = vec2(cos(dirAngle), sin(dirAngle));
      const k = float(6.2831853 / lambda);
      const w = sqrt(k.mul(9.81));
      const ratio = fp.div(lambda);
      const keep = exp(ratio.mul(ratio).mul(-36.0));
      const ampK = steep;
      const ph = dot(d, p).mul(k).sub(w.mul(uTime.mul(tMul)));
      slope.addAssign(d.mul(ampK.mul(cos(ph)).mul(keep)));
      roughLost.addAssign(ampK.mul(ampK).mul(float(1.0).sub(keep.mul(keep))));
    };

    addSwell(wAngle.add(0.06), 28.0, wAmp.mul(0.012), wSpeed.mul(0.85));
    addSwell(wAngle.add(0.34), 16.5, gust.mul(0.015), wSpeed.mul(0.90));
    addSwell(wAngle.sub(0.42), 11.2, gust.mul(0.012), wSpeed.mul(0.95));
    addSwell(wAngle.add(0.78), 6.8, gust.mul(0.011), wSpeed);
    addSwell(wAngle.sub(0.88), 4.3, gust.mul(0.009), wSpeed.mul(1.05));

    // 2) 3 Warped 2D-FFT capillary-gravity wavelet octaves (19.7m, 7.3m, 2.63m)
    const r0 = fp.div(3.5);
    const r1 = fp.div(1.3);
    const r2 = fp.div(0.48);
    const keep0 = exp(r0.mul(r0).mul(-34.0));
    const keep1 = exp(r1.mul(r1).mul(-34.0));
    const keep2 = exp(r2.mul(r2).mul(-34.0));

    const fft0 = sampleWaveLayer(p, 19.7, wAngle.add(0.12), wSpeed.mul(1.65), uTime, domainWarp.mul(0.85));
    const fft1w = sampleWaveLayer(p, 7.3, wAngle.sub(0.48), wSpeed.mul(2.75), uTime, domainWarp.mul(0.45));
    const fft2w = sampleWaveLayer(p, 2.63, wAngle.add(0.76), wSpeed.mul(4.35), uTime, domainWarp.mul(0.18));

    const a0 = gust.mul(0.026);
    const a1 = gust.mul(0.022);
    const a2 = gust.mul(0.017);
    slope.addAssign(fft0.mul(a0).mul(keep0));
    slope.addAssign(fft1w.mul(a1).mul(keep1));
    slope.addAssign(fft2w.mul(a2).mul(keep2));

    roughLost.addAssign(a0.mul(a0).mul(float(1.0).sub(keep0.mul(keep0))));
    roughLost.addAssign(a1.mul(a1).mul(float(1.0).sub(keep1.mul(keep1))));
    roughLost.addAssign(a2.mul(a2).mul(float(1.0).sub(keep2.mul(keep2))));

    // Raindrop concentric ripples
    If(uRainIntensity.greaterThan(0.03).and(distanceToEye.lessThan(190.0)), () => {
      const rVis = float(1.0).sub(smoothstep(65.0, 190.0, distanceToEye)).mul(uRainIntensity).mul(keep1);
      const rp = p.mul(1.25);
      const rCell = floor(rp);
      const rFrac = fract(rp).sub(0.5);
      const rRnd = tslHash22(rCell);
      const rLife = fract(uTime.mul(float(1.35).add(rRnd.x.mul(0.7))).add(rRnd.y));
      const rDiff = rFrac.sub(rRnd.sub(0.5).mul(0.44));
      const rDist = length(rDiff);
      const rRing = sin(rDist.sub(rLife.mul(0.46)).mul(32.0))
        .mul(exp(abs(rDist.sub(rLife.mul(0.46))).mul(-14.0)))
        .mul(float(1.0).sub(rLife));
      If(rDist.greaterThan(0.005), () => {
        slope.addAssign(rDiff.div(rDist).mul(rRing.mul(0.048).mul(rVis)));
      });
    });

    // 3) Live interactive concentric ripples around docks, piers, watermill, boats & sword V-wake
    const wakeFoam = float(0.0).toVar();
    const wakeTrough = float(0.0).toVar();

    If(distanceToEye.lessThan(340.0), () => {
      const actFade = float(1.0).sub(smoothstep(180.0, 340.0, distanceToEye));

      Loop(12, ({ i }) => {
        const act = uActivityCentersNode.element(i);
        const dv = p.sub(act.xy);
        const maxR = act.z.mul(3.1);
        If(abs(dv.x).lessThan(maxR).and(abs(dv.y).lessThan(maxR)), () => {
          const d = length(dv);
          If(d.lessThan(maxR).and(d.greaterThan(0.05)), () => {
            const rDir = dv.div(d);
            const env = exp(d.negate().div(max(act.z, 1.5))).mul(smoothstep(0.05, 0.55, d)).mul(act.w).mul(actFade);
            const ringPhase = d.mul(4.6).sub(uTime.mul(3.8)).add(float(i).mul(1.1));
            const ring = cos(ringPhase).add(cos(ringPhase.mul(1.85).add(0.7)).mul(0.45));
            slope.addAssign(rDir.mul(ring.mul(0.028).mul(env).mul(keep1)));
            wakeFoam.addAssign(max(0.0, sin(ringPhase)).mul(env).mul(float(1.0).sub(smoothstep(0.25, max(act.z.mul(1.1), 0.35), d))).mul(0.16));
          });
        });
      });

      // 4A) Sword hover qi-pressure dimple + concentric outward ripples
      const hoverMix = float(1.0).sub(smoothstep(1.2, 5.8, uWakeVel.z));
      const hoverInfluence = uWakePos.w.mul(hoverMix).mul(actFade);
      If(hoverInfluence.greaterThan(0.004), () => {
        const hoverCenter = uWakePos.xz.sub(uWakeVel.xy.mul(1.15));
        const dp = p.sub(hoverCenter);
        If(abs(dp.x).lessThan(16.5).and(abs(dp.y).lessThan(16.5)), () => {
          const d = length(dp);
          If(d.lessThan(16.5).and(d.greaterThan(0.04)), () => {
            const rDir = dp.div(d);
            const dimple = float(-0.075).mul(d).mul(exp(d.mul(d).mul(-0.24))).mul(hoverInfluence);
            const ringEnv = exp(d.mul(-0.18)).mul(smoothstep(0.14, 0.90, d)).mul(hoverInfluence);
            const ringWave = cos(d.mul(5.4).sub(uTime.mul(4.2))).add(cos(d.mul(10.6).sub(uTime.mul(6.9)).add(0.65)).mul(0.42));
            slope.addAssign(rDir.mul(dimple.add(ringWave.mul(0.044).mul(ringEnv))));
            wakeTrough.assign(max(wakeTrough, exp(d.mul(d).mul(-0.28)).mul(hoverInfluence).mul(0.55)));
            wakeFoam.addAssign(max(0.0, ringWave.sub(0.22)).mul(ringEnv).mul(float(1.0).sub(smoothstep(0.65, 7.8, d))).mul(0.24));
          });
        });
      });

      // 4B) Sword forward low-skimming curved Kelvin V-wake + parted reflection furrow
      const trail1W = uWakeTrailNode.element(1).w;
      If(uWakePos.w.greaterThan(0.004).or(trail1W.greaterThan(0.004)), () => {
        const bestDist2 = float(1e9).toVar();
        const bestDiff = vec2(0.0).toVar();
        const bestTangent = vec2(0.0, 1.0).toVar();
        const bestHalfW = float(0.4).toVar();
        const bestStrength = float(0.0).toVar();
        const bestAlong = float(0.0).toVar();

        Loop(15, ({ i }) => {
          const a = uWakeTrailNode.element(i);
          const b = uWakeTrailNode.element(i.add(1));
          const segStrength = max(a.w, b.w);
          If(segStrength.greaterThan(0.003), () => {
            const maxR = max(a.z, b.z).mul(2.55).add(1.4);
            const minB = min(a.xy, b.xy).sub(vec2(maxR));
            const maxB = max(a.xy, b.xy).add(vec2(maxR));
            If(
              p.x.greaterThanEqual(minB.x)
                .and(p.x.lessThanEqual(maxB.x))
                .and(p.y.greaterThanEqual(minB.y))
                .and(p.y.lessThanEqual(maxB.y)),
              () => {
                const seg = b.xy.sub(a.xy);
                const segLen2 = dot(seg, seg);
                If(segLen2.greaterThan(0.008), () => {
                  const tSeg = clamp(dot(p.sub(a.xy), seg).div(segLen2), 0.0, 1.0);
                  const closest = a.xy.add(seg.mul(tSeg));
                  const diff = p.sub(closest);
                  const d2 = dot(diff, diff);
                  If(d2.lessThan(bestDist2), () => {
                    bestDist2.assign(d2);
                    bestDiff.assign(diff);
                    bestTangent.assign(seg.div(sqrt(segLen2)));
                    bestHalfW.assign(mix(a.z, b.z, tSeg));
                    bestStrength.assign(mix(a.w, b.w, tSeg));
                    bestAlong.assign(float(i).add(tSeg).div(15.0));
                  });
                });
              },
            );
          });
        });

        const maxWakeBand = bestHalfW.mul(2.45).add(1.0);
        If(bestStrength.greaterThan(0.004).and(bestDist2.lessThan(maxWakeBand.mul(maxWakeBand))), () => {
          const fwdDir = bestTangent.negate();
          const aheadProj = dot(p.sub(uWakeTrailNode.element(0).xy), fwdDir);
          const bowMask = select(bestAlong.lessThan(0.06), float(1.0).sub(smoothstep(-0.12, 0.48, aheadProj)), float(1.0));
          const tailMask = float(1.0).sub(smoothstep(0.82, 1.0, bestAlong));
          const effStrength = bestStrength.mul(bowMask).mul(tailMask).mul(actFade);

          If(effStrength.greaterThan(0.003), () => {
            const perp = vec2(bestTangent.y.negate(), bestTangent.x);
            const signedCross = dot(bestDiff, perp);
            const absCross = abs(signedCross);
            const outwardDir = perp.mul(select(signedCross.greaterThanEqual(0.0), float(1.0), float(-1.0)));
            const u = absCross.div(max(bestHalfW, 0.22));

            const troughWall = sin(clamp(u, 0.0, 1.0).mul(3.14159265));
            const channelStrength = effStrength.mul(float(0.19).add(uWakeVel.w.mul(0.10))).mul(float(1.0).sub(bestAlong.mul(0.38)));
            slope.addAssign(outwardDir.mul(troughWall.mul(channelStrength)));
            wakeTrough.assign(max(wakeTrough, float(1.0).sub(smoothstep(0.0, 0.86, u)).mul(effStrength).mul(float(1.0).sub(bestAlong.mul(0.42)))));

            const crestArg = u.sub(1.02).div(0.24);
            const crestEnv = exp(crestArg.mul(crestArg).negate());
            const crestDeriv = u.sub(1.02).div(-0.14).mul(crestEnv);
            const echArg = u.sub(1.50).div(0.48);
            const echelonEnv = exp(echArg.mul(echArg).negate());
            const echelonPhase = absCross.mul(4.8).sub(bestAlong.mul(38.0)).sub(uTime.mul(8.2));
            const echelonWave = sin(echelonPhase).mul(echelonEnv);
            const kelvinWaveDir = normalize(outwardDir.mul(0.85).add(bestTangent.mul(0.52)));
            slope.addAssign(kelvinWaveDir.mul(crestDeriv.mul(0.115).add(echelonWave.mul(0.068)).mul(effStrength).mul(float(1.0).add(uWakeVel.w.mul(0.38)))));

            const fn1 = tslNoise2(p.mul(2.6).add(bestTangent.mul(uTime.mul(3.2))));
            const fn2 = tslNoise2(p.mul(7.4).sub(outwardDir.mul(uTime.mul(2.1))));
            const fn3 = tslNoise2(p.mul(14.5).add(vec2(uTime.mul(1.4), uTime.mul(-1.7))));
            const porousLace = smoothstep(0.36, 0.76, fn1.mul(0.46).add(fn2.mul(0.34)).add(fn3.mul(0.20)));
            const sharpArg = u.sub(0.98).div(0.11);
            const sharpRidge = exp(sharpArg.mul(sharpArg).negate());
            const armFoam = sharpRidge.mul(float(0.35).add(porousLace.mul(0.65))).add(crestEnv.mul(porousLace).mul(0.72))
              .mul(effStrength).mul(float(0.80).add(uWakeVel.w.mul(0.35)));
            const seamFoam = float(1.0).sub(smoothstep(0.0, 0.55, u))
              .mul(smoothstep(0.20, 0.48, bestAlong))
              .mul(smoothstep(0.52, 0.86, fn2.mul(0.6).add(fn3.mul(0.4))))
              .mul(effStrength).mul(0.48);
            wakeFoam.addAssign(armFoam.add(seamFoam).add(max(0.0, echelonWave).mul(porousLace).mul(0.36).mul(effStrength)));
          });
        });
      });
    });

    const normal = normalize(vec3(slope.x.negate(), 1.0, slope.y.negate()));
    const lostSigma = sqrt(max(roughLost, 0.0));

    // 5) Real-time WebGPU Planar Mirror Reflection smoothly blended into analytical Song sky reflection at distance
    const NdotV = max(dot(viewDirection, normal), 0.001);
    const grazing = float(1.0).sub(clamp(viewDirection.y, 0.0, 1.0));
    const reflDir = reflect(viewDirection.negate(), normal);
    const skyGrad = smoothstep(0.0, 0.42, clamp(reflDir.y, 0.0, 1.0));
    const sunDirN = normalize(uSunDirection);
    const reflSunDot = max(dot(normalize(reflDir), sunDirN), 0.0);
    const analyticSkyRefl = mix(uSkyHorizon, uSkyMid, skyGrad)
      .add(uSunColor.mul(pow(reflSunDot, 7.0).mul(0.14).mul(float(1.0).sub(uNight.mul(0.65)))));
    const reflColor = analyticSkyRefl.toVar();

    if (reflection) {
      If(distanceToEye.lessThan(772.0), () => {
        // Reproject the water into the previous capture. Otherwise shadows of
        // stationary buildings slide with the camera between reflection frames.
        const past=uMirrorVP.mul(vec4(positionWorld.x,-.06,positionWorld.z,1));
        const baseReflUv=past.xy.div(max(.001,past.w)).mul(-.5).add(.5);
        const edge=max(abs(baseReflUv.x.sub(.5)),abs(baseReflUv.y.sub(.5)));
        const valid=uMirrorMix.mul(float(1).sub(smoothstep(.47,.505,edge))).mul(smoothstep(.01,.34,past.w));
        const distAtten = float(0.14).add(float(0.86).div(float(1.0).add(distanceToEye.mul(0.012))));
        const waveDistort = vec2(slope.x.mul(.091), slope.y.mul(float(.158).add(grazing.mul(.239)))).mul(distAtten);
        const smear=clamp(lostSigma.mul(float(.18).add(grazing.mul(.39))),.00052,.012);

        const uv0 = clamp(baseReflUv.add(waveDistort), vec2(0.002), vec2(0.998));
        const uv1 = clamp(baseReflUv.add(waveDistort).add(vec2(0.0, smear)), vec2(0.002), vec2(0.998));
        const uv2 = clamp(baseReflUv.add(waveDistort).sub(vec2(0.0, smear.mul(0.85))), vec2(0.002), vec2(0.998));

        const r0Col = reflection.sample(uv0).rgb;
        const r1Col = reflection.sample(uv1).rgb;
        const r2Col = reflection.sample(uv2).rgb;
        const mixedR = r0Col.mul(0.50).add(r1Col.mul(0.27)).add(r2Col.mul(0.23));
        const reflLuma = dot(mixedR, vec3(0.2126, 0.7152, 0.0722));
        const gradedR = mix(vec3(reflLuma), mixedR, 1.10).mul(0.94);
        const waveletDash = float(0.92).add(clamp(fft1w.y.mul(keep1).add(fft2w.y.mul(keep2)).mul(14.0), -1.0, 1.0).mul(0.13));
        const mirrorCol = gradedR.mul(mix(1.0, waveletDash, nearDetail.mul(0.65)));
        const mirrorWeight = float(1.0).sub(smoothstep(153,770,distanceToEye)).mul(valid);
        reflColor.assign(mix(analyticSkyRefl, mirrorCol, mirrorWeight));
      });
    }

    // 6) Grazing Fresnel curve
    const fresnelRaw = pow(float(1.0).sub(NdotV), 3.8);
    const fresnel = mix(0.085, 0.90, fresnelRaw).mul(float(1.0).sub(clamp(lostSigma.mul(2.2), 0.0, 0.22)));

    // 7) Song青绿/碧玉琥珀 water body absorption + sky-facing wavelet catchlight sheen
    const currentRibbon = sin(p.x.mul(0.0031).add(p.y.mul(0.0058)).add(gustField.x.mul(2.2))).mul(0.5).add(0.5);
    const deepJade = uWaterColor.mul(0.78).add(vec3(0.006, 0.028, 0.024));
    const warmShallows = uWaterColor.mul(0.96).add(vec3(0.036, 0.052, 0.026));
    const bodyBase = mix(deepJade, warmShallows, currentRibbon.mul(0.52).add(float(1.0).sub(gust.mul(0.5)).mul(0.22)));
    const bodyTrough = mix(bodyBase, deepJade.mul(0.56), clamp(wakeTrough, 0.0, 0.92).mul(0.82));
    const facetTilt = clamp(length(slope).mul(9.5), 0.0, 1.0);
    const dayLuma = clamp(dot(uWaterColor, vec3(0.28, 0.52, 0.20)).mul(4.0), 0.10, 1.0);
    const skySheen = vec3(0.111, 0.139, 0.132).mul(dayLuma).mul(facetTilt).mul(float(0.28).add(grazing.mul(0.42))).mul(nearDetail);
    // 中远景水体柔化提亮，消解深绿生硬暗带，呈现北宋青绿画卷「近碧通透 -> 中景黛青微澜 -> 远景烟波青霭」的平滑层次
    const midCalm = smoothstep(260.0, 1350.0, distanceToEye);
    const calmWaterBody = mix(bodyTrough.add(skySheen), mix(warmShallows, uSkyMid.mul(0.68), 0.42), midCalm.mul(0.36).mul(float(1.0).sub(uNight.mul(0.65))));

    // At dusk, reduce subsurface lighting before adding the reflected sky.
    // Preserve the actual colour of lanterns and reflected buildings.
    const dusk=smoothstep(.048,.94,uNight);
    const nightBody=bodyTrough.mul(vec3(.052,.063,.11)).add(vec3(.001,.004,.009));
    const body=mix(calmWaterBody,nightBody,dusk);
    const col=mix(body,reflColor,max(fresnel,mix(.185,.336,dusk))).toVar();

    // 8) Crisp sun glitter path + warm silk halo + twinkling micro-facet sparks
    const halfDir = normalize(viewDirection.add(sunDirN));
    const NdotH = max(dot(normal, halfDir), 0.0);
    const tightSun = pow(NdotH, 185.0).mul(1.05);
    const midSun = pow(NdotH, 36.0).mul(0.12);
    const broadSun = pow(NdotH, 11.0).mul(0.038);
    const sparkAlign = pow(NdotH, 22.0);
    const sparks = sunSparksTSL(p, uTime, sparkAlign, nearDetail).mul(1.55);
    col.addAssign(uSunColor.mul(tightSun.add(midSun).add(broadSun).add(sparks)).mul(float(1.0).sub(dusk.mul(.69))));

    // 9) Soft lacy foam on active boat/wheel/sword wakes & wind-gust whitecaps
    const foamThresh = mix(0.068, 0.044, clamp(wStr.sub(0.22).div(0.88), 0.0, 1.0));
    const windFoamGain = float(0.14).add(clamp(wStr.sub(0.22), 0.0, 1.15).mul(0.46));
    const crestFoam = smoothstep(foamThresh, foamThresh.add(0.038), length(slope))
      .mul(float(0.35).add(nearDetail.mul(0.65)))
      .mul(windFoamGain)
      .mul(float(1.0).sub(clamp(wakeTrough, 0.0, 1.0).mul(0.75)));
    const totalFoam = clamp(wakeFoam.add(crestFoam), 0.0, 0.88);
    const foamTint = mix(vec3(0.79, 0.89, 0.85), vec3(0.95, 0.98, 0.96), smoothstep(0.22, 0.72, totalFoam));
    const luminousFoam=mix(foamTint,vec3(.107,.149,.196),dusk);
    col.assign(mix(col,luminousFoam,totalFoam.mul(.92)));

    // 10) 北宋水天一色多段远景过渡：平缓青霭中远过渡 + 丝滑 S 曲线天际水天相融（严守在 camera.far 前 100% 融于熟绢天际！）
    const fogSpan = max(float(320.0), uFogFar.sub(uFogNear));
    const fogNorm = clamp(distanceToEye.sub(uFogNear.mul(0.48)).div(fogSpan.mul(0.92)), 0.0, 1.0);
    const midMist = smoothstep(0.0, 0.58, fogNorm).mul(0.32);
    const farHorizon = pow(smoothstep(0.06, 0.96, fogNorm), 1.22);
    const aerialBlend = clamp(max(midMist, farHorizon), 0.0, 1.0);
    // 中距偏青绿雾霭，极远天际柔和过渡至天际线绢素色
    const midMistTint = mix(uFogColor, mix(uFogColor, uSkyMid, 0.22), float(1.0).sub(uNight.mul(0.75)));
    const horizonSilkTint = mix(uFogColor, uSkyHorizon, 0.36);
    const finalMistColor = mix(midMistTint, horizonSilkTint, smoothstep(0.38, 0.96, fogNorm));
    col.assign(mix(col, finalMistColor, aerialBlend));

    return vec4(clamp(col, vec3(0.0), vec3(2.2)), 1.0);
  })();

  const material = new THREE.MeshBasicNodeMaterial({
    fog: false,
    transparent: false,
    depthWrite: true,
  });
  material.name = 'flowing-jade-water';
  material.positionNode = vertexPosNode;
  material.colorNode = colorNode;

  // Expose legacy-compatible `.uniforms` dictionary for rendering.js, day-night-system.js, world.js, main.js, tests
  material.uniforms = {
    time: uTime,
    night: uNight,
    sunDirection: uSunDirection,
    sunColor: uSunColor,
    waterColor: uWaterColor,
    uSkyHorizon,
    uSkyMid,
    uFogColor,
    uFogNear,
    uFogFar,
    uWakePos,
    uWakeVel,
    uWakeTrail: { value: wakeTrailArray },
    uActivityCenters: { value: activityCentersArray },
    uWindStrength,
    uMirrorVP,uMirrorMix,
    uWindDir,
    uRainIntensity,
    tWave: { value: waveTexture },
  };

  return { material, reflection };
}

/**
 * Soft Animated Shoreline Wavelets (TSL)
 */
export function createShorelineTSLMaterial(timeUniform) {
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;

  const posNode = Fn(() => {
    const world = modelWorldMatrix.mul(vec4(positionGeometry, 1.0));
    const wMul = float(0.75).add(clamp(uWindStrength, 0.05, 1.4).mul(1.85));
    const waveY = float(-0.042).add(
      sin(world.x.mul(0.021).add(world.z.mul(0.014)).add(uTime.mul(0.48))).mul(0.026)
        .add(sin(world.z.mul(0.038).sub(world.x.mul(0.009)).sub(uTime.mul(0.34))).mul(0.014))
        .mul(wMul),
    );
    return vec3(positionGeometry.x, waveY, positionGeometry.z);
  })();

  const colorNode = Fn(() => {
    const wStr = clamp(uWindStrength, 0.08, 1.4);
    const tRate = float(0.75).add(wStr.mul(1.45));
    const wp = positionWorld.xz;
    const warp = sin(wp.x.mul(0.085).add(wp.y.mul(0.065))).mul(0.14)
      .add(cos(wp.x.mul(0.19).sub(wp.y.mul(0.15))).mul(0.06));
    const d1 = fract(uv().x.mul(2.3).sub(uTime.mul(0.105).mul(tRate)).add(warp));
    const d2 = fract(uv().x.mul(3.7).sub(uTime.mul(0.145).mul(tRate)).sub(warp.mul(0.7)).add(0.37));
    const w1 = smoothstep(0.38, 0.49, d1).mul(float(1.0).sub(smoothstep(0.49, 0.68, d1)));
    const w2 = smoothstep(0.44, 0.54, d2).mul(float(1.0).sub(smoothstep(0.54, 0.70, d2))).mul(0.62);
    const edge = sin(clamp(uv().x, 0.0, 1.0).mul(3.14159265));
    const lace = smoothstep(-0.55, 0.75, sin(wp.x.mul(0.21).add(wp.y.mul(0.27))).add(sin(wp.y.mul(0.43).sub(uTime.mul(0.35).mul(tRate))).mul(0.55)));
    const wetGlint = smoothstep(0.65, 0.98, uv().x).mul(0.09);
    const alpha = clamp(w1.add(w2).mul(edge).mul(lace).mul(float(0.24).add(wStr.mul(0.22))).add(wetGlint.mul(edge)), 0.0, 0.54);
    const foamCol = mix(vec3(0.62, 0.75, 0.66), vec3(0.90, 0.94, 0.89), clamp(w1.mul(1.2).add(wStr.mul(0.25)), 0.0, 1.0));
    return vec4(foamCol, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  mat.name = 'soft-shore-wavelets';
  mat.positionNode = posNode;
  mat.colorNode = colorNode.rgb;
  mat.opacityNode = colorNode.a;
  mat.uniforms = { time: uTime, uWindStrength };
  return mat;
}

/**
 * Upgraded Imperial Bianliang & Secret Realm Water Material (Native WebGPU + TSL):
 * Features optional real-time Planar Mirror Reflection (`reflector()`) for Iron Pagoda Lake,
 * Pan-Yang Imperial Lakes, Bian River, Jinmingchi & Longde Pond — reflecting pagodas, bridges,
 * lanterns & palace roofs live in rippling jade water!
 */
export function createBianliangWaterTSLMaterial({
  polygonOffset = true,
  usePlanarReflection = false,
  reflectionScale = 0.45,
  canal = false,
  waveTexture = null,
} = {}) {
  const uTime = uniform(0.0);
  const uSunDir = uniform(new THREE.Vector3(0.55, 0.72, 0.42).normalize());
  const uSunColor = uniform(new THREE.Color(0xfff1d2));
  const uSkyTop = uniform(new THREE.Color(0x4b87ad));
  const uSkyHorizon = uniform(new THREE.Color(0xcbe0e3));
  const uDeepColor = uniform(new THREE.Color(0x233d40));
  const uShallowColor = uniform(new THREE.Color(0x52746a));
  const uNightFactor = uniform(0.0);
  const uFogColor = uniform(new THREE.Color(0xb6d0d4));
  const uFogDensity = uniform(0.00018);
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;
  const uRainIntensity = GLOBAL_WIND_UNIFORMS.uRainIntensity;

  // 实时互动水波尾迹：玩家泛舟凯尔文 V 字破浪 / 踏水凌波涟漪 / 低空掠水 + 近处 6 艘 NPC 行舟涟漪！
  const wakeTrailArray = Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 0.55, 0));
  const boatRipplesArray = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 4.5, 0));
  const uWakePos = uniform(new THREE.Vector4(0, 0, 0, 0)); // (bowX, modeTag, bowZ, strength)
  const uWakeVel = uniform(new THREE.Vector4(0, -1, 0, 0)); // (dirX, dirZ, speed, boost)
  const uWakeTrailNode = uniformArray(wakeTrailArray, 'vec4');
  const uBoatRipplesNode = uniformArray(boatRipplesArray, 'vec4');
  const boatHeadings=boatRipplesArray.map(()=>new THREE.Vector4(0,1,0,0));
  const uBoatHeadingsNode=uniformArray(boatHeadings,'vec4');

  const reflection = usePlanarReflection ? waterReflection(reflectionScale) : null;

  const uMirrorVP=uniform(new THREE.Matrix4());
  const uMirrorMix=uniform(0);
  const uMirrorLevel=uniform(0);
  const waveHeight = Fn(([p, t, wStr, wDir]) => {
    const flowRate = float(0.75).add(wStr.mul(1.45));
    const drift1 = vec2(-0.32, 0.06).sub(wDir.mul(float(0.35).add(wStr.mul(0.95))));
    const drift2 = vec2(-0.48, -0.18).sub(vec2(wDir.y.negate(), wDir.x).mul(float(0.28).add(wStr.mul(0.65))));
    const p1 = p.mul(float(0.13).add(wStr.mul(0.05))).add(drift1.mul(t));
    const p2 = p.mul(float(0.32).add(wStr.mul(0.12))).add(drift2.mul(t));
    const p3 = p.mul(0.84).add(wDir.mul(t.negate().mul(float(0.45).add(wStr.mul(1.25)))));
    const h = tslNoise2(p1).mul(0.50).add(tslNoise2(p2).mul(0.32)).add(tslNoise2(p3).mul(0.18)).toVar();
    const alongWind = dot(p, wDir);
    const crossWind = dot(p, vec2(wDir.y.negate(), wDir.x));
    h.addAssign(
      float(0.08).add(wStr.mul(0.18)).mul(
        sin(alongWind.mul(float(0.26).add(wStr.mul(0.16))).sub(t.mul(float(1.5).add(flowRate.mul(1.6)))).add(sin(crossWind.mul(0.18)).mul(1.3))),
      ),
    );
    return h;
  });

  const colorNode = Fn(() => {
    const p = positionWorld.xz;
    const t = uTime;
    const wStr = clamp(uWindStrength, 0.05, 1.4);
    const wDir = normalize(uWindDir);
    const eps = float(0.26);

    const h0 = waveHeight(p, t, wStr, wDir);
    const hx = waveHeight(p.add(vec2(eps, 0.0)), t, wStr, wDir);
    const hz = waveHeight(p.add(vec2(0.0, eps)), t, wStr, wDir);

    const chopGain = canal?float(.35).add(wStr.mul(.78)):float(0.88).add(wStr.mul(1.65));
    const grad = vec2(h0.sub(hx).mul(chopGain), h0.sub(hz).mul(chopGain)).toVar();

    // Optional 2D FFT high-frequency capillary ripples for crystal-clear close-up micro-facets
    if (waveTexture) {
      const wAngle = atan(wDir.y, wDir.x);
      const fftUvA = rotVec2(p, wAngle.add(0.15)).div(9.5);
      const fftUvB = rotVec2(p, wAngle.sub(0.55)).div(3.4);
      const sA = texture(waveTexture, fftUvA);
      const sB = texture(waveTexture, fftUvB);
      const phA = t.mul(float(1.5).add(wStr.mul(1.4)));
      const phB = t.mul(float(2.9).add(wStr.mul(2.1)));
      const slopeA = sA.xy.mul(cos(phA)).add(sA.zw.mul(sin(phA)));
      const slopeB = sB.xy.mul(cos(phB)).add(sB.zw.mul(sin(phB)));
      const fftWeight = float(canal?.016:.045).add(wStr.mul(canal?.026:.055));
      grad.addAssign(slopeA.mul(fftWeight).add(slopeB.mul(fftWeight.mul(0.65))));
    }

    const toEye = cameraPosition.sub(positionWorld);
    const dist = length(toEye);
    const nearDetail = float(1.0).sub(smoothstep(38.0, 320.0, dist));

    // Concentric raindrop ripples
    If(uRainIntensity.greaterThan(0.03).and(dist.lessThan(240.0)), () => {
      const rFade = float(1.0).sub(smoothstep(75.0, 240.0, dist)).mul(uRainIntensity);
      const rr1 = rainRippleRingTSL(p.mul(1.15), t);
      const rr2 = rainRippleRingTSL(p.mul(1.85).add(vec2(4.7, -3.2)), t.mul(1.15).add(0.37));
      const rr = rr1.add(rr2.mul(0.72)).mul(rFade);
      grad.addAssign(vec2(rr, rr.mul(0.85)).mul(0.52));
    });

    // Live interactive boat/water-walk Kelvin V-wake, bow ripples & nearby NPC boat waves
    const wakeFoam = float(0.0).toVar();
    const wakeTrough = float(0.0).toVar();
    If(dist.lessThan(280.0), () => {
      const wakeFade = float(1.0).sub(smoothstep(150.0, 280.0, dist));

      // Local bow crests, diverging waves, and a narrow turbulent stern.
      // World-space phase keeps the surface continuous when two hulls
      // exchange distance ranks. Idle craft make no bow wave.
      if(!canal)Loop(6, ({i})=>{
        const bp=uBoatRipplesNode.element(i);
        If(bp.w.greaterThan(.005),()=>{
          const d=p.sub(bp.xy).mul(bp.z);
          If(max(abs(d.x),abs(d.y)).lessThan(16),()=>{
            const axis=uBoatHeadingsNode.element(i);
            const forward=axis.xy,across=vec2(axis.y.negate(),axis.x);
            const aft=dot(d,forward).negate();
            const bend=max(0,aft.sub(1));
            const side=dot(d,across).sub(bend.mul(bend).mul(axis.z).mul(.5));
            const x=abs(side);
            If(aft.greaterThan(-4.47).and(aft.lessThan(15)).and(x.lessThan(6.4)),()=>{
              const run=aft.add(3.83);
              const energy=bp.w.mul(wakeFade).mul(smoothstep(-.388,.391,run))
                .mul(float(1).sub(smoothstep(4,15,aft)));
              const curve=clamp(run.div(7.2),0,1);
              const chine=sin(curve.mul(3.14159)).mul(.764).add(.112);
              const sideWave=x.sub(chine);
              const flow=p.add(forward.mul(t.mul(.534)));
              const noise=tslNoise2(flow.mul(2.39));
              const porosity=noise.mul(.53).add(tslNoise2(flow.mul(10.67)).mul(.47));
              const crease=sideWave.add(porosity.sub(.5).mul(.174));
              const edge=exp(crease.mul(crease).mul(-17.42))
                .mul(float(1).sub(smoothstep(2.71,3.43,aft)));
              const arm=x.sub(run.mul(.316)).sub(.134).add(noise.sub(.5).mul(.24));
              const f=arm.mul(6.92).div(float(1).add(smoothstep(1,15,aft).mul(.71)))
                .add(sin(aft.mul(1.31).sub(axis.w.mul(1.54))).mul(.467));
              const wave=cos(f).mul(exp(arm.mul(arm).mul(-1.17))).mul(smoothstep(.3,2.65,run));
              const stern=smoothstep(2.321,3.91,aft).mul(exp(x.mul(x).mul(-1.63)));
              const chop=sin(aft.mul(5.49).sub(axis.w.mul(3.66)).add(porosity.mul(4.491)));
              const bank=across.mul(clamp(side.mul(7),-1,1));
              grad.addAssign(bank.mul(edge.mul(.25).add(wave.mul(.162))).add(
                forward.mul(chop.mul(stern).mul(.18).add(wave.mul(.072)))).mul(energy));
              const shadow=smoothstep(-.338,.084,run).mul(float(1).sub(smoothstep(2.55,3.85,aft)))
                .mul(float(1).sub(smoothstep(-.154,.522,sideWave)));
              wakeTrough.assign(max(wakeTrough,shadow.mul(wakeFade).mul(.87)));
              const lace=smoothstep(.363,.687,porosity);
              const spume=max(0,wave.sub(.279)).mul(.26).mul(float(1).sub(smoothstep(.18,10,aft)));
              const froth=edge.mul(.61).add(spume).add(stern.mul(chop.mul(.112).add(.221)));
              wakeFoam.addAssign(froth.mul(lace).mul(energy));
            });
          });
        });
      });

      // B) Bow / footstep concentric ripples & surface dimple (works when hovering, water-walking, or idling boat!)
      const hoverInf = uWakePos.w.mul(wakeFade);
      If(hoverInf.greaterThan(0.005), () => {
        const dp = p.sub(uWakePos.xz);
        If(abs(dp.x).lessThan(14.0).and(abs(dp.y).lessThan(14.0)), () => {
          const d = length(dp);
          If(d.lessThan(14.0).and(d.greaterThan(0.06)), () => {
            const rDir = dp.div(d);
            const stillFactor = float(1.0).sub(smoothstep(1.4, 7.5, uWakeVel.z).mul(0.45));
            // A stationary hover disturbs the surface but creates little foam.
            const shear=tslNoise2(p.mul(1.81).sub(wDir.mul(t.mul(.477))));
            const ringEnv=exp(d.mul(-.31)).mul(smoothstep(.16,.77,d)).mul(hoverInf).mul(stillFactor);
            const phase=d.mul(5.2).sub(t.mul(4.8)).add(shear.mul(2.543));
            const ringWave=cos(phase).add(cos(phase.mul(1.927).add(t.mul(.85))).mul(.336));
            const dimple=float(-.078).mul(d).mul(exp(d.mul(d).mul(-.347))).mul(hoverInf);
            grad.subAssign(rDir.mul(dimple.add(ringWave.mul(.087).mul(ringEnv))));
            wakeTrough.assign(max(wakeTrough,exp(d.mul(d).mul(-.32)).mul(hoverInf).mul(.33)));
            const splash=smoothstep(.43,5.8,uWakeVel.z).mul(.203).add(.038);
            wakeFoam.addAssign(max(0.0,ringWave.sub(.232)).mul(ringEnv).mul(float(1).sub(smoothstep(.41,4.38,d))).mul(splash));
          });
        });
      });

      // C) Curved 15-segment Kelvin V-wake for boating, water-walking & low-altitude flight!
      const trail1W = uWakeTrailNode.element(1).w;
      If(uWakePos.w.greaterThan(0.004).or(trail1W.greaterThan(0.004)), () => {
        const bestDist2 = float(1e9).toVar();
        const bestDiff = vec2(0.0).toVar();
        const bestTangent = vec2(0.0, 1.0).toVar();
        const bestHalfW = float(0.55).toVar();
        const bestStrength = float(0.0).toVar();
        const bestAlong = float(0.0).toVar();

        Loop(15, ({ i }) => {
          const a = uWakeTrailNode.element(i);
          const b = uWakeTrailNode.element(i.add(1));
          const segS = max(a.w, b.w);
          If(segS.greaterThan(0.004), () => {
            const maxR = max(a.z, b.z).mul(2.5).add(1.4);
            const minB = min(a.xy, b.xy).sub(vec2(maxR));
            const maxB = max(a.xy, b.xy).add(vec2(maxR));
            If(
              p.x.greaterThanEqual(minB.x)
                .and(p.x.lessThanEqual(maxB.x))
                .and(p.y.greaterThanEqual(minB.y))
                .and(p.y.lessThanEqual(maxB.y)),
              () => {
                const seg = b.xy.sub(a.xy);
                const segLen2 = dot(seg, seg);
                If(segLen2.greaterThan(0.006), () => {
                  const tSeg = clamp(dot(p.sub(a.xy), seg).div(segLen2), 0.0, 1.0);
                  const closest = a.xy.add(seg.mul(tSeg));
                  const diff = p.sub(closest);
                  const d2 = dot(diff, diff);
                  If(d2.lessThan(bestDist2), () => {
                    bestDist2.assign(d2);
                    bestDiff.assign(diff);
                    bestTangent.assign(seg.div(sqrt(segLen2)));
                    bestHalfW.assign(mix(a.z, b.z, tSeg));
                    bestStrength.assign(mix(a.w, b.w, tSeg));
                    bestAlong.assign(float(i).add(tSeg).div(15.0));
                  });
                });
              },
            );
          });
        });

        const maxBand = bestHalfW.mul(2.45).add(1.0);
        If(bestStrength.greaterThan(0.004).and(bestDist2.lessThan(maxBand.mul(maxBand))), () => {
          const fwdDir = bestTangent.negate();
          const aheadProj = dot(p.sub(uWakeTrailNode.element(0).xy), fwdDir);
          const bowMask = select(bestAlong.lessThan(0.06), float(1.0).sub(smoothstep(-0.15, 0.55, aheadProj)), float(1.0));
          const tailMask = float(1.0).sub(smoothstep(0.80, 1.0, bestAlong));
          const effS = bestStrength.mul(bowMask).mul(tailMask).mul(wakeFade);

          If(effS.greaterThan(0.004), () => {
            const perp = vec2(bestTangent.y.negate(), bestTangent.x);
            const signedCross = dot(bestDiff, perp);
            const absCross = abs(signedCross);
            const outwardDir = perp.mul(select(signedCross.greaterThanEqual(0.0), float(1.0), float(-1.0)));
            const u = absCross.div(max(bestHalfW, 0.25));

            // Parted dark central furrow + raised Kelvin V-arm wave crests + diverging echelon ripples!
            const troughWall = sin(clamp(u, 0.0, 1.0).mul(3.14159265));
            const chanSlope = effS.mul(float(0.62).add(uWakeVel.w.mul(0.26))).mul(float(1.0).sub(bestAlong.mul(0.35)));
            grad.subAssign(outwardDir.mul(troughWall.mul(chanSlope)));
            wakeTrough.assign(max(wakeTrough, float(1.0).sub(smoothstep(0.0, 0.85, u)).mul(effS).mul(float(1.0).sub(bestAlong.mul(0.42)))));

            const crestArg = u.sub(1.0).div(0.24);
            const crestEnv = exp(crestArg.mul(crestArg).negate());
            const crestDeriv = u.sub(1.0).div(-0.14).mul(crestEnv);
            const echArg = u.sub(1.48).div(0.46);
            const echEnv = exp(echArg.mul(echArg).negate());
            const echWave = sin(absCross.mul(4.5).sub(bestAlong.mul(34.0)).sub(t.mul(7.6))).mul(echEnv);
            const sternWave = sin(bestAlong.mul(32.0).sub(t.mul(6.2))).mul(float(1.0).sub(smoothstep(0.0, 0.92, u))).mul(0.28);
            const kelvinDir = normalize(outwardDir.mul(0.85).add(bestTangent.mul(0.52)));
            grad.subAssign(kelvinDir.mul(crestDeriv.mul(0.42).add(echWave.mul(0.26)).mul(effS)));
            grad.subAssign(bestTangent.mul(sternWave.mul(effS)));

            // Porous white lacy bow/V-arm/stern foam!
            const fn1 = tslNoise2(p.mul(2.4).add(bestTangent.mul(t.mul(2.8))));
            const fn2 = tslNoise2(p.mul(6.8).sub(outwardDir.mul(t.mul(1.9))));
            const lace = smoothstep(0.34, 0.74, fn1.mul(0.54).add(fn2.mul(0.46)));
            const sharpArg = u.sub(0.98).div(0.13);
            const sharpRidge = exp(sharpArg.mul(sharpArg).negate());
            const armFoam = sharpRidge.mul(float(0.42).add(lace.mul(0.58))).add(crestEnv.mul(lace).mul(0.75))
              .mul(effS).mul(float(0.82).add(uWakeVel.w.mul(0.28)));
            const sternFoam = float(1.0).sub(smoothstep(0.0, 0.62, u))
              .mul(smoothstep(0.08, 0.36, bestAlong))
              .mul(smoothstep(0.44, 0.80, fn2.mul(0.65).add(fn1.mul(0.35))))
              .mul(effS).mul(0.58);
            wakeFoam.addAssign(armFoam.add(sternFoam).add(max(0.0, echWave).mul(lace).mul(0.38).mul(effS)));
          });
        });
      });
    });

    const N = normalize(vec3(grad.x, 1.0, grad.y));
    const V = normalize(toEye.add(vec3(0.0, 0.0001, 0.0)));
    const L = normalize(uSunDir);

    // Schlick Fresnel
    const ndv = clamp(dot(N, V), 0.0, 1.0);
    const fresnelPow = pow(float(1.0).sub(ndv), 3.4);
    const fresnel = clamp(float(0.09).add(fresnelPow.mul(float(0.82).sub(wStr.mul(0.12)))), 0.09, 0.88);

    const R = reflect(V.negate(), N);
    const skyGrad = clamp(R.y.mul(1.5), 0.0, 1.0);
    const skyRefl = mix(uSkyHorizon, uSkyTop, skyGrad);

    const reflCol = skyRefl.toVar();
    if (reflection) {
      const distAtten = float(0.22).add(float(0.78).div(float(1.0).add(dist.mul(0.014))));
      const mappedSlope = grad.mul(canal?vec2(.047,.112):vec2(.037,.069)).mul(distAtten);
      const past=uMirrorVP.mul(vec4(positionWorld,1));
      const projected=past.xy.div(max(.001,past.w)).mul(-.5).add(.5);
      const border=max(abs(projected.x.sub(.5)),abs(projected.y.sub(.5)));
      const valid=uMirrorMix.mul(float(1).sub(smoothstep(.468,.508,border))).mul(smoothstep(.0,.21,past.w));
      const reflUv=clamp(projected.add(mappedSlope),vec2(.002),vec2(.998));
      const mirrorSample = reflection.sample(reflUv).rgb;
      // Keep the low city skyline and the dark contact of boats and piers.
      // The natural sky gradually takes over as the reflected frustum ends.
      const atLevel=canal?float(1).sub(smoothstep(.001,.015,abs(positionWorld.y.sub(uMirrorLevel)))):float(1);
      const mirrorWeight=float(1).sub(smoothstep(127,294,dist)).mul(.978).mul(valid).mul(atLevel);
      reflCol.assign(mix(skyRefl, mirrorSample.mul(0.942), mirrorWeight));
    }

    // Water body color (deep nocturnal ink-jade at night so golden lantern reflections gleam crisply!)
    const shallowMask = smoothstep(0.32, 0.82, h0);
    const stormDeep = mix(uDeepColor, vec3(0.09, 0.25, 0.28), uRainIntensity.mul(0.45));
    const silt = tslNoise2(p.mul(.084).sub(wDir.mul(t.mul(.063))));
    const dayWaterBase = mix(stormDeep, uShallowColor, shallowMask.mul(.26).add(silt.mul(.39)).add(.08));
    const nightWaterBase = vec3(0.012, 0.028, 0.044).add(vec3(0.014, 0.024, 0.032).mul(shallowMask));
    const waterBaseRaw = mix(dayWaterBase, nightWaterBase, uNightFactor);
    const waterBase = mix(waterBaseRaw, waterBaseRaw.mul(0.58), clamp(wakeTrough, 0.0, 0.90).mul(0.75));
    const nightLanternSheen = vec3(0.055, 0.028, 0.008).mul(uNightFactor).mul(pow(clamp(h0, 0.0, 1.0), 2.8));

    const nightReflGain = mix(1.0, 0.82, uNightFactor);
    const col = mix(waterBase, reflCol.mul(nightReflGain).mul(canal?.746:1), fresnel).add(nightLanternSheen).toVar();
    if(canal){
      const covered=clamp(uv().x.sub(1),0,1);
      const edge=uv().y.mul(smoothstep(.999,1,uv().x));
      const shade=max(covered.mul(.595),edge.mul(.373));
      col.mulAssign(mix(vec3(.938,.962,.935),vec3(.167,.261,.218),shade));
    }

    // Sun / moon specular + micro-facet glitter sparks
    const H = normalize(L.add(V));
    const NdotH = max(dot(N, H), 0.0);
    const sunVis = float(1.0).sub(uRainIntensity.mul(0.65));
    const specBroad = pow(NdotH, mix(46.0, 24.0, clamp(wStr.mul(0.7), 0.0, 1.0))).mul(0.36).mul(sunVis);
    const specSharp = pow(NdotH, 240.0).mul(float(1.30).sub(uNightFactor.mul(0.55))).mul(sunVis);
    const sparks = sunSparksTSL(p, t, pow(NdotH, 20.0), nearDetail).mul(0.95).mul(sunVis);
    col.addAssign(uSunColor.mul(specBroad.add(specSharp).add(sparks)));

    // Wind whitecap foam crests + active boat/waterwalk Kelvin wake white foam!
    const foamNoise = tslNoise2(p.mul(1.4).sub(wDir.mul(t.mul(1.2))));
    const windFoamThreshold = mix(0.84, 0.56, clamp(wStr.sub(0.25).div(0.85), 0.0, 1.0));
    const crest = smoothstep(windFoamThreshold, windFoamThreshold.add(0.18), h0.add(foamNoise.sub(0.5).mul(0.16)))
      .mul(float(0.10).add(clamp(wStr.sub(0.22), 0.0, 1.2).mul(0.52)))
      .mul(float(1.0).sub(uNightFactor.mul(0.45)));
    const totalFoam = clamp(crest.add(wakeFoam.mul(float(1.0).sub(uNightFactor.mul(0.32)))), 0.0, 0.88);
    const foamCol = mix(vec3(0.82, 0.92, 0.90), vec3(0.96, 0.99, 0.98), smoothstep(0.20, 0.72, totalFoam));
    col.assign(mix(col, foamCol, totalFoam.mul(canal?.47:.90)));

    // Exponential distance fog matching scene.fog
    const fd = dist.mul(uFogDensity);
    const fogFactor = float(1.0).sub(exp(fd.mul(fd).negate()));
    col.assign(mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0)));

    const transmission=canal
      ? mix(.466,.965,clamp(fresnel.mul(.91).add(uv().x.sub(1).max(0).mul(.42)).add(smoothstep(13,53,dist)).add(uRainIntensity.mul(.24)),0,1))
      : float(.95);
    return vec4(clamp(col, vec3(0.0), vec3(2.2)),transmission);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: true,
    fog: false,
    polygonOffset,
    polygonOffsetFactor: polygonOffset ? 3 : 0,
    polygonOffsetUnits: polygonOffset ? 3 : 0,
  });
  mat.name = usePlanarReflection ? 'bianliang-reflective-water' : 'bianliang-canal-water';
  mat.colorNode = colorNode.rgb;
  mat.opacityNode = colorNode.a;
  mat.uniforms = {
    uTime,
    uSunDir,
    uSunColor,
    uSkyTop,
    uSkyHorizon,
    uDeepColor,
    uShallowColor,
    uNightFactor,
    uFogColor,
    uFogDensity,
    uWindStrength,
    uWindDir,
    uRainIntensity,
    uWakePos,
    uWakeVel,
    uMirrorVP,uMirrorMix,uMirrorLevel,
    uWakeTrail: { value: wakeTrailArray },
    uBoatRipples: { value: boatRipplesArray },
    uBoatHeadings:{value:boatHeadings},
  };
  mat.userData.reflector = reflection;
  return mat;
}

// ============================================================================
// 4. Living Waterwheel Flowing Water Materials (Native WebGPU + TSL)
//    - Wooden chute / flume rushing current (`mode: 'chute'`)
//    - Outflow stone irrigation ditch (`mode: 'ditch'`)
//    - Concentric-rippling stone catch-basin (`mode: 'basin'`)
//    - Gravity-accelerated pouring waterfall & rising scoop drip (`mode: 'cascade' | 'drip'`)
//    - Feathered dynamic splash / river paddle churn disc (`createWaterwheelFoamRingTSLMaterial`)
// ============================================================================
const WATERWHEEL_STREAM_MAT_CACHE = new Map();
const WATERWHEEL_FOAM_MAT_CACHE = new Map();

export function createWaterwheelStreamTSLMaterial({
  timeUniform = null,
  mode = 'chute',
  speed = 2.6,
  flowAxis = 'u',
  flowSign = 1,
  repeatAlong = 3.2,
  pulseRate = 0.0,
} = {}) {
  const canCache = !timeUniform;
  const cacheKey = `${mode}|${speed.toFixed(2)}|${flowAxis}|${flowSign >= 0 ? 1 : -1}|${repeatAlong.toFixed(2)}|${pulseRate.toFixed(2)}`;
  if (canCache && WATERWHEEL_STREAM_MAT_CACHE.has(cacheKey)) {
    return WATERWHEEL_STREAM_MAT_CACHE.get(cacheKey);
  }

  const uTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const uNight = SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor;
  const spd = float(speed);
  const rep = float(repeatAlong);
  const isCascade = mode === 'cascade' || mode === 'drip';
  const isDrip = mode === 'drip';
  const isBasin = mode === 'basin';
  const isDitch = mode === 'ditch';

  if (isCascade) {
    const rgbaNode = Fn(() => {
      const vUv = uv();
      // CylinderGeometry: uv.y = 1 (top) -> 0 (bottom), so fallCoord runs 0 (top) -> 1 (bottom)
      const fallCoord = float(1.0).sub(vUv.y);
      const accel = fallCoord.add(fallCoord.mul(fallCoord).mul(0.45));
      const worldSeed = positionWorld.x.mul(0.17).add(positionWorld.z.mul(0.13));
      const tFlow = uTime.mul(spd).add(worldSeed);

      // Braided downward-racing water chords + glistening falling droplet streaks
      const colCoord = vUv.x.mul(isDrip ? 14.0 : 9.0);
      const n1 = tslNoise2(vec2(colCoord, accel.mul(rep).sub(tFlow)));
      const n2 = tslNoise2(vec2(colCoord.mul(2.1).add(3.7), accel.mul(rep.mul(2.3)).sub(tFlow.mul(1.52))));
      const n3 = tslNoise2(vec2(colCoord.mul(3.8).sub(1.9), accel.mul(rep.mul(4.2)).sub(tFlow.mul(2.15))));
      const strands = smoothstep(isDrip ? 0.36 : 0.24, isDrip ? 0.84 : 0.82, n1.mul(0.48).add(n2.mul(0.34)).add(n3.mul(0.18)));

      // Subtle rhythmic surge when water pours from turning bamboo scoops
      const surge = pulseRate > 0.01
        ? float(0.76).add(sin(uTime.mul(pulseRate).sub(fallCoord.mul(5.2)).add(worldSeed)).mul(0.24))
        : float(1.0);

      const topFade = smoothstep(0.0, isDrip ? 0.28 : 0.22, fallCoord);
      const bottomSplash = smoothstep(0.68, 1.0, fallCoord);
      const bottomEdge = float(1.0).sub(smoothstep(0.90, 1.0, fallCoord)).mul(0.48).add(0.52);

      const foamAmt = clamp(strands.mul(0.72).add(bottomSplash.mul(0.58)).mul(surge), 0.0, 1.0);
      const deepJade = vec3(0.16, 0.46, 0.50);
      const aquaCore = vec3(0.40, 0.72, 0.73);
      const snowFoam = vec3(0.93, 0.98, 0.97);
      const baseCol = mix(mix(deepJade, aquaCore, float(0.42).add(n1.mul(0.58))), snowFoam, foamAmt.mul(0.76));
      const sparkle = pow(max(0.0, n2.mul(n3)), 3.2).mul(0.38);
      const litCol = baseCol.add(vec3(0.20, 0.28, 0.26).mul(sparkle));
      const finalCol = mix(litCol, litCol.mul(vec3(0.28, 0.42, 0.56)), uNight.mul(0.78));

      const baseAlpha = isDrip
        ? strands.mul(topFade).mul(float(1.0).sub(smoothstep(0.76, 1.0, fallCoord))).mul(0.38)
        : clamp(float(0.34).add(foamAmt.mul(0.48)), 0.0, 0.84).mul(topFade).mul(bottomEdge);
      return vec4(finalCol, clamp(baseAlpha.mul(surge), 0.0, 0.86));
    })();

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    mat.name = isDrip ? 'waterwheel-scoop-drip' : 'waterwheel-falling-cascade';
    mat.userData.noCastShadow = true;
    mat.userData.noConsolidate = true;
    // Gentle billowing fluid vibration along the falling column
    mat.positionNode = Fn(() => {
      const p = positionGeometry;
      const flutter = sin(p.y.mul(9.5).add(uTime.mul(spd.mul(3.4))).add(p.x.mul(12.0))).mul(isDrip ? 0.018 : 0.014);
      return vec3(p.x.add(p.x.mul(flutter.mul(1.8))), p.y, p.z.add(p.z.mul(flutter.mul(1.8))));
    })();
    mat.colorNode = rgbaNode.rgb;
    mat.opacityNode = rgbaNode.a;
    mat.uniforms = { uTime };
    if (canCache) WATERWHEEL_STREAM_MAT_CACHE.set(cacheKey, mat);
    return mat;
  }

  // Lit PBR flowing surface for wooden trough (`chute`), catch-basin (`basin`) & irrigation ditch (`ditch`)
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    roughness: isBasin ? 0.14 : 0.16,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  mat.name = `waterwheel-flow-${mode}`;
  mat.userData.noCastShadow = true;
  mat.userData.noConsolidate = true;

  const evalSurface = Fn(() => {
    const vUv = uv();
    const worldSeed = positionWorld.x.mul(0.11).add(positionWorld.z.mul(0.09));
    if (isBasin) {
      // Catch-basin: outward-expanding concentric impact rings + boiling center foam + gentle outflow drift
      const cp = vUv.mul(2.0).sub(1.0);
      const r = length(cp);
      const ang = atan(cp.y, cp.x);
      const swirl = tslNoise2(vec2(ang.mul(2.6), r.mul(5.2).sub(uTime.mul(spd.mul(0.95))).add(worldSeed)));
      const fine = tslNoise2(cp.mul(6.8).add(vec2(0.0, uTime.mul(spd.mul(0.55)))));
      const ringWave = sin(r.mul(26.0).sub(uTime.mul(spd.mul(3.4))).add(swirl.mul(2.1))).mul(0.5).add(0.5);
      const ringCrest = pow(ringWave, 2.4).mul(float(1.0).sub(smoothstep(0.62, 1.05, r)));
      const centerBoil = float(1.0).sub(smoothstep(0.06, 0.42, r)).mul(float(0.56).add(swirl.mul(0.44)));
      // Outflow draw streak leading toward the stone ditch exit (+vUv.y = -Z)
      const outletPull = smoothstep(0.42, 0.96, vUv.y).mul(float(1.0).sub(smoothstep(0.14, 0.42, abs(vUv.x.sub(0.5)))));
      const outletStreak = tslNoise2(vec2(vUv.x.mul(10.0), vUv.y.mul(5.5).sub(uTime.mul(spd.mul(1.25))))).mul(outletPull).mul(0.45);
      const foam = clamp(centerBoil.mul(0.88).add(ringCrest.mul(0.48)).add(outletStreak), 0.0, 1.0);

      const deepPool = vec3(0.12, 0.36, 0.39);
      const midJade = vec3(0.24, 0.54, 0.56);
      const foamWhite = vec3(0.86, 0.95, 0.94);
      const body = mix(deepPool, midJade, float(0.35).add(fine.mul(0.45)).add(ringWave.mul(0.20)));
      return vec4(mix(body, foamWhite, foam.mul(0.82)), foam);
    }

    // Directional flowing current for elevated wooden chute (`chute`) and stone irrigation ditch (`ditch`)
    const rawAlong = flowAxis === 'u' ? vUv.x : vUv.y;
    const along = flowSign >= 0 ? rawAlong : float(1.0).sub(rawAlong);
    const across = flowAxis === 'u' ? vUv.y : vUv.x;
    const edgeDist = abs(across.sub(0.5)).mul(2.0); // 0 center -> 1 side wall

    const tFlow = uTime.mul(spd).add(worldSeed);
    const chevron = along.mul(rep).sub(tFlow).add(edgeDist.mul(edgeDist).mul(0.48));
    const n1 = tslNoise2(vec2(across.mul(4.8), chevron.mul(1.35)));
    const n2 = tslNoise2(vec2(across.mul(11.5).add(2.3), chevron.mul(2.95).sub(uTime.mul(spd.mul(0.55)))));
    const ripple = sin(chevron.mul(8.4).add(n1.mul(2.4))).mul(0.5).add(0.5);
    const streak = smoothstep(isDitch ? 0.42 : 0.34, 0.86, n1.mul(0.52).add(n2.mul(0.48)));
    const wallFroth = smoothstep(0.58, 0.96, edgeDist).mul(float(0.38).add(n2.mul(0.62))).mul(isDitch ? 0.48 : 0.72);
    const spoutAccel = isDitch ? float(0.0) : smoothstep(0.76, 1.0, along).mul(0.35);
    const foam = clamp(streak.mul(isDitch ? 0.52 : 0.72).add(pow(ripple, 3.0).mul(0.32)).add(wallFroth).add(spoutAccel), 0.0, 1.0);

    const deepWater = isDitch ? vec3(0.11, 0.34, 0.38) : vec3(0.12, 0.39, 0.44);
    const brightAqua = isDitch ? vec3(0.28, 0.57, 0.58) : vec3(0.32, 0.65, 0.66);
    const crestWhite = vec3(0.92, 0.98, 0.96);
    const body = mix(deepWater, brightAqua, float(0.28).add(ripple.mul(0.46)).add(n1.mul(0.26)));
    return vec4(mix(body, crestWhite, foam.mul(0.76)), foam);
  });

  // Subtle physical surface wave undulation along the plane normal (+Z on XY PlaneGeometry rotated -PI/2 on X -> world +Y!)
  mat.localPositionNode = Fn(() => {
    const p = positionGeometry;
    const vUv = uv();
    if (isBasin) {
      const r = length(vUv.mul(2.0).sub(1.0));
      const dz = sin(r.mul(24.0).sub(uTime.mul(spd.mul(3.4)))).mul(0.014).mul(float(1.0).sub(smoothstep(0.55, 1.0, r)));
      return vec3(p.x, p.y, p.z.add(dz));
    }
    const rawAlong = flowAxis === 'u' ? vUv.x : vUv.y;
    const along = flowSign >= 0 ? rawAlong : float(1.0).sub(rawAlong);
    const dz = sin(along.mul(rep.mul(8.5)).sub(uTime.mul(spd.mul(5.8)))).mul(isDitch ? 0.008 : 0.013);
    return vec3(p.x, p.y, p.z.add(dz));
  });

  mat.postDiffuseColorNode = Fn(() => evalSurface().rgb);
  mat.emissiveNode = Fn(() => {
    const res = evalSurface();
    const dayScale = float(1.0).sub(uNight.mul(0.82));
    return res.rgb.mul(float(0.06).add(res.a.mul(0.24))).mul(dayScale);
  })();

  mat.uniforms = { uTime };
  if (canCache) WATERWHEEL_STREAM_MAT_CACHE.set(cacheKey, mat);
  return mat;
}

export function createWaterwheelFoamRingTSLMaterial({
  timeUniform = null,
  isRiverChurn = false,
} = {}) {
  const canCache = !timeUniform;
  const key = isRiverChurn ? 'river-churn' : 'basin-splash';
  if (canCache && WATERWHEEL_FOAM_MAT_CACHE.has(key)) return WATERWHEEL_FOAM_MAT_CACHE.get(key);

  const uTime = timeUniform?.isNode ? timeUniform : SONG_TERRAIN_TIME_UNIFORM;
  const uNight = SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor;

  const rgbaNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    const ang = atan(p.y, p.x);
    const worldSeed = positionWorld.x.mul(0.15).add(positionWorld.z.mul(0.19));
    const spd = float(isRiverChurn ? 2.4 : 4.2);
    const tLoc = uTime.mul(spd).add(worldSeed);

    const n = tslNoise2(vec2(ang.mul(isRiverChurn ? 3.2 : 4.0), r.mul(6.2).sub(tLoc.mul(0.75))));
    const ring1 = sin(r.mul(isRiverChurn ? 18.0 : 24.0).sub(tLoc.mul(1.85)).add(n.mul(2.0))).mul(0.5).add(0.5);
    const coreFoam = float(1.0).sub(smoothstep(0.06, isRiverChurn ? 0.72 : 0.56, r)).mul(float(0.52).add(n.mul(0.48)));
    const outerRipples = pow(ring1, 2.4).mul(float(1.0).sub(smoothstep(0.28, 0.96, r))).mul(0.58);
    const edgeFade = float(1.0).sub(smoothstep(0.76, 0.99, r));

    const alpha = clamp(coreFoam.mul(isRiverChurn ? 0.62 : 0.80).add(outerRipples), 0.0, 0.85).mul(edgeFade);
    const colDay = mix(vec3(0.68, 0.87, 0.85), vec3(0.96, 0.99, 0.98), clamp(coreFoam.add(ring1.mul(0.35)), 0.0, 1.0));
    const col = mix(colDay, colDay.mul(vec3(0.26, 0.40, 0.54)), uNight.mul(0.78));
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    fog: true,
  });
  mat.name = isRiverChurn ? 'waterwheel-river-churn' : 'waterwheel-basin-splash';
  mat.userData.noCastShadow = true;
  mat.userData.noConsolidate = true;
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime };
  if (canCache) WATERWHEEL_FOAM_MAT_CACHE.set(key, mat);
  return mat;
}
