import * as THREE from 'three/webgpu';
import {
  Fn,
  If,
  float,
  vec2,
  vec3,
  uniform,
  attribute,
  positionLocal,
  normalLocal,
  normalView,
  positionViewDirection,
  diffuseColor,
  vertexColor,
  dot,
  sin,
  cos,
  abs,
  max,
  pow,
  clamp,
  mix,
  step,
  smoothstep,
  select,
  sign,
} from 'three/tsl';
import { GLOBAL_WIND_UNIFORMS } from '../wind-field.js';
import { embroideredBanner } from './banner-embroidery.js';
import {
  SongStandardNodeMaterial,
  SongLambertNodeMaterial,
  makeClothMaskDiffuseResolver,
} from './material-base.js';

// ============================================================================
// Three.js r188dev Native TSL GPU-Instanced Crowd, Carriage, Banner, Animal,
// Bird & Vignette Critter Materials
// Uses `SongStandardNodeMaterial.localPositionNode` (pre-instancing local space!)
// + `postDiffuseColorNode` (exact selective cloth-mask instance tinting!)
// ============================================================================

/**
 * Song Urban Citizens, Officials & Imperial Guards:
 * - GPU stride legs, counter-swinging arms, talk sway, held-pole guard (`isHeldPole`)
 * - Selective instance silk robe/umbrella tinting (`color.r >= 1.5`)
 * - Optional silk weave bump map for close-up cloth micro-relief!
 */
export function createCrowdTSLMaterial(timeUniform, { bumpMap = null, bumpScale = 0.018, roughness = 0.76, guardHeldPole = true } = {}) {
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const aCrowdAnim = attribute('aCrowdAnim', 'vec4');

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness,
    metalness: 0.04,
    bumpMap,
    bumpScale,
    side: THREE.DoubleSide,
    postDiffuseColorNode: makeClothMaskDiffuseResolver([0.75, 0.42, 0.32]),
  });
  mat.uniforms = { uCrowdTime: uTime };

  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const orig = positionLocal;
    const cPhase = aCrowdAnim.x;
    const cRate = aCrowdAnim.y;
    const cStride = aCrowdAnim.z;
    const cTalk = aCrowdAnim.w;
    const wCycle = uTime.mul(cRate).add(cPhase);

    If(cStride.greaterThan(0.001), () => {
      const isHeldPole = guardHeldPole
        ? orig.x.greaterThan(0.215).and(orig.y.greaterThan(0.45)).and(orig.z.greaterThan(0.08))
        : float(0.0).greaterThan(1.0);

      If(isHeldPole.not().and(orig.y.lessThan(0.84)), () => {
        const lFrac = clamp(float(0.84).sub(orig.y).div(0.84), 0.0, 1.0);
        const lSide = select(orig.x.greaterThanEqual(0.0), float(1.0), float(-1.0));
        p.z.addAssign(sin(wCycle).mul(lSide).mul(lFrac).mul(cStride));
        p.y.addAssign(max(0.0, cos(wCycle).mul(lSide)).mul(lFrac).mul(cStride).mul(0.32));
      }).ElseIf(isHeldPole.not().and(orig.y.greaterThan(0.86)).and(orig.y.lessThan(1.34)).and(abs(orig.x).greaterThan(0.10)), () => {
        const aFrac = clamp(float(1.34).sub(orig.y).div(0.46), 0.0, 1.0);
        const aSide = select(orig.x.greaterThanEqual(0.0), float(-1.0), float(1.0));
        p.z.addAssign(sin(wCycle).mul(aSide).mul(aFrac).mul(cStride).mul(0.95));
      }).ElseIf(isHeldPole.not().and(orig.y.greaterThan(1.72)).and(orig.y.lessThan(2.20)), () => {
        p.x.addAssign(sin(wCycle.mul(0.5)).mul(0.025));
      });
      p.y.addAssign(abs(sin(wCycle)).mul(cStride).mul(0.11));
    }).ElseIf(cTalk.greaterThan(0.001).and(orig.y.greaterThan(0.92)).and(orig.y.lessThan(1.75)), () => {
      const uFrac = clamp(orig.y.sub(0.92).mul(1.4), 0.0, 1.0);
      p.z.addAssign(sin(uTime.mul(1.9).add(cPhase)).mul(uFrac).mul(cTalk).mul(0.038));
      p.x.addAssign(cos(uTime.mul(1.3).add(cPhase.mul(1.7))).mul(uFrac).mul(cTalk).mul(0.028));
    }).Else(() => {
      // 驻足静立行人依然保持自然呼吸胸腹起伏与头肩微摆，彻底杜绝街头木偶雕塑感！
      const idleH = clamp(orig.y.sub(0.95).mul(1.2), 0.0, 1.0);
      p.y.addAssign(sin(uTime.mul(1.55).add(cPhase)).mul(idleH).mul(0.006));
      p.x.addAssign(cos(uTime.mul(0.65).add(cPhase.mul(1.9))).mul(idleH).mul(0.008));
    });

    return p;
  });

  return mat;
}

/**
 * Song Carriages & Mounted Horsemen:
 * Diagonal 4-hoof horse gait + head bob + carriage canopy bounce + instance cloth tinting!
 */
export function createCarriageRiderTSLMaterial(timeUniform, { isCarriage = false } = {}) {
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const aVehAnim = attribute('aVehAnim', 'vec4');
  const isCar = float(isCarriage ? 1.0 : 0.0);
  const horseCenterZ = float(isCarriage ? 1.38 : 0.0);

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.03,
    side: THREE.DoubleSide,
    postDiffuseColorNode: makeClothMaskDiffuseResolver([0.78, 0.36, 0.28]),
  });
  mat.uniforms = { uVehTime: uTime };

  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const orig = positionLocal;
    const vPhase = aVehAnim.x;
    const vRate = aVehAnim.y;
    const vAmp = aVehAnim.z;
    const wheelAng = aVehAnim.w;
    const hCycle = uTime.mul(vRate).add(vPhase);
    const moveMask = clamp(vAmp.mul(5.0), 0.0, 1.0);

    // 1) 宋式大木车轮实时物理滚转（轮心 y=0.655, z=-0.90，角速度 ω = v / R，停车即刻稳停！）
    const isWheel = isCar.greaterThan(0.5)
      .and(abs(orig.x).greaterThan(0.648))
      .and(orig.y.lessThan(1.34))
      .and(orig.z.greaterThan(-1.60))
      .and(orig.z.lessThan(-0.20));

    If(isWheel, () => {
      const dy = orig.y.sub(0.655);
      const dz = orig.z.add(0.90);
      const cw = cos(wheelAng);
      const sw = sin(wheelAng);
      p.y.assign(float(0.655).add(dy.mul(cw)).sub(dz.mul(sw)));
      p.z.assign(float(-0.90).add(dy.mul(sw)).add(dz.mul(cw)));
    }).Else(() => {
      const isHorseLeg = isCar.lessThan(0.5).or(orig.z.greaterThan(0.55))
        .and(orig.y.lessThan(0.92))
        .and(abs(orig.x).lessThan(0.28))
        .and(vAmp.greaterThan(0.001));

      If(isHorseLeg, () => {
        const legFrac = clamp(float(0.92).sub(orig.y).div(0.92), 0.0, 1.0);
        const sideSign = select(orig.x.greaterThanEqual(0.0), float(1.0), float(-1.0));
        const foreSign = select(orig.z.sub(horseCenterZ).greaterThanEqual(0.0), float(1.0), float(-1.0));
        const diag = select(sideSign.mul(foreSign).greaterThan(0.0), float(0.0), float(3.14159265));
        p.z.addAssign(sin(hCycle.add(diag)).mul(legFrac).mul(vAmp));
        p.y.addAssign(max(0.0, cos(hCycle.add(diag))).mul(legFrac).mul(vAmp).mul(0.36));
      });

      If(orig.z.greaterThan(horseCenterZ.add(0.42)).and(orig.y.greaterThan(1.1)), () => {
        p.y.addAssign(sin(hCycle).mul(0.035).mul(moveMask));
      }).ElseIf(isCar.greaterThan(0.5).and(orig.z.lessThan(0.2)).and(orig.y.greaterThan(0.66)), () => {
        p.y.addAssign(sin(hCycle.mul(2.0).add(0.8)).mul(0.016).mul(moveMask));
      });
    });

    return p;
  });

  return mat;
}

/**
 * Wind-Driven Song Imperial Banners & Tavern Pennants (coupled to global wind strength!)
 */
export function createBannerTSLMaterial(timeUniform) {
  const uFlagTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindTime = GLOBAL_WIND_UNIFORMS.uWindTime;
  const aBannerAnim = attribute('aBannerAnim', 'vec4');
  const dye = makeClothMaskDiffuseResolver([0.80, 0.28, 0.20]);

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
    postDiffuseColorNode: builder => embroideredBanner(dye(builder), aBannerAnim),
  });
  mat.uniforms = { uFlagTime };

  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const orig = positionLocal;
    // The top hem is stitched to a crossbar. Motion increases toward
    // the free lower corner, and the normal follows the folds before instancing.
    If(vertexColor().r.greaterThan(1.5), () => {
      const reach = clamp(orig.x.sub(.05).div(1.40),0,1);
      const drop = clamp(float(4.43).sub(orig.y).div(1.58),0,1);
      const wStr = clamp(uWindStrength,.08,1.35);
      const phase = uWindTime.mul(aBannerAnim.y.mul(.72)).add(uFlagTime.mul(.25)).add(aBannerAnim.x);
      const wind = float(.104).add(wStr.mul(.192));
      const k = float(4.17).add(wStr.mul(1.71));
      const a = phase.sub(orig.x.mul(k)).add(orig.y.mul(1.267));
      const b = phase.mul(1.47).sub(orig.x.mul(10.59)).add(aBannerAnim.x).add(orig.y.mul(.652));
      const c = orig.x.mul(21.7).add(orig.y.mul(1.956)).add(phase.mul(.213));
      const billow = sin(a).add(cos(b).mul(.31)).add(sin(c).mul(.112));
      const amplitude = wind.mul(drop).mul(reach.mul(.616).add(.384));
      const roll = amplitude.mul(billow);
      p.z.addAssign(roll);
      p.x.subAssign(drop.mul(reach).mul(wStr.mul(.084).add(.067)));
      p.y.addAssign(roll.mul(roll).mul(.62).add(drop.mul(drop).mul(wStr.mul(.068))));
      const nx = cos(a).mul(k).sub(sin(b).mul(3.283)).sub(cos(c).mul(2.43)).mul(amplitude)
        .sub(wind.mul(drop).mul(billow).mul(.44));
      const ny = cos(a).mul(-1.267).add(sin(b).mul(.202)).sub(cos(c).mul(.219)).mul(amplitude)
        .add(wind.mul(billow).mul(reach.mul(.39).add(.243)));
      normalLocal.assign(vec3(nx,ny,1).normalize());
    });
    return p;
  });

  return mat;
}

/**
 * Animated Livestock, Deer, Dogs, Ducks & Koi Fish (quadruped/biped gait or aquatic swim wave)
 */
// A shared anatomical mask keeps feet on the ground, including in the
// stationary hillside herds. Only the neck blends between torso and skull.
function lowerHead(p, time, phase, pause) {
  const weights = attribute('aBrowse','vec3');
  const browse = smoothstep(-.31, .52, sin(time.mul(.83).add(phase.mul(1.79))));
  const bite = sin(time.mul(6.2).add(phase.mul(3.8))).mul(.029);
  const angle = browse.mul(pause).mul(bite.add(1.398)).add(.028).mul(weights.x);
  const twitch = smoothstep(.79,.98,cos(time.mul(2.27).add(phase).add(weights.z)));
  const ear = weights.z.abs().mul(twitch).mul(smoothstep(.079,.186,abs(p.x))).mul(.039);
  const y = p.y.sub(.415).add(ear).toVar(), z = p.z.sub(.195).toVar();
  p.y.assign(y.mul(cos(angle)).sub(z.mul(sin(angle))).add(.415));
  p.z.assign(z.mul(cos(angle)).add(y.mul(sin(angle))).add(.195));
  p.x.addAssign(sin(time.mul(1.32).add(phase)).mul(.034).mul(weights.x));
}

export function createAnimalTSLMaterial(timeUniform, {
  legTopY = 0.45,
  neckZ = 0.16,
  tailZ = 0.18,
  isBiped = false,
  pecks = false,
  browses = false,
  isAquatic = false,
  roughness = null,
} = {}) {
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const aAnim = attribute('aAnim', 'vec4');

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: roughness ?? (isAquatic ? 0.34 : 0.80),
    metalness: isAquatic ? 0.12 : 0.02,
    side: THREE.DoubleSide,
  });
  mat.uniforms = { uLiveTime: uTime };

  // 活体动物皮毛微光轮廓（消除塑料/泥塑玩具感！）
  if (!isAquatic) {
    mat.emissiveNode = Fn(() => {
      const NdotV = clamp(dot(normalView, positionViewDirection), 0.0, 1.0);
      const furRim = pow(float(1.0).sub(NdotV), 2.8);
      return diffuseColor.rgb.mul(vec3(0.28, 0.23, 0.18)).mul(furRim.mul(0.55));
    })();
  }

  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const orig = positionLocal;
    const animPhase = aAnim.x;
    const animRate = aAnim.y;
    const gaitAmp = isBiped && legTopY<=.22 ? aAnim.z.mul(.47) : legTopY<=.2 ? aAnim.z.mul(.67) : aAnim.z;
    const nodAmp = aAnim.w;
    const tCycle = uTime.mul(animRate).add(animPhase);

    if (isAquatic) {
      const bodyWave = sin(tCycle.mul(2.4).add(orig.z.mul(9.5))).mul(max(0.0, orig.z.negate().add(0.15))).mul(gaitAmp);
      p.x.addAssign(bodyWave);
      p.y.addAssign(sin(tCycle.mul(1.15)).mul(nodAmp).mul(0.35));
    } else {
      if (legTopY > 0.02) {
        If(orig.y.lessThan(legTopY).and(gaitAmp.greaterThan(0.001)), () => {
          const lower = clamp(float(legTopY).sub(orig.y).div(legTopY), 0.0, 1.0);
          const legFrac = browses ? lower.mul(attribute('aBrowse','vec3').y) : lower;
          const sideSign = select(orig.x.greaterThanEqual(0.0), float(1.0), float(-1.0));
          const foreSign = isBiped ? float(1.0) : select(orig.z.greaterThanEqual(0.0), float(1.0), float(-1.0));
          const diagOffset = select(sideSign.mul(foreSign).greaterThan(0.0), float(0.0), float(3.14159265));
          const swing = sin(tCycle.add(diagOffset));
          p.z.addAssign(swing.mul(legFrac).mul(gaitAmp));
          p.y.addAssign(max(0.0, cos(tCycle.add(diagOffset))).mul(legFrac).mul(gaitAmp).mul(0.37));
        });
      }
      If(gaitAmp.greaterThan(0.001), () => {
        const bob = abs(sin(tCycle)).mul(gaitAmp).mul(.12);
        p.y.addAssign(bob.mul(smoothstep(0, legTopY * .81, orig.y)));
      });
      if (browses) {
        lowerHead(p, uTime, animPhase, float(1).sub(smoothstep(.001,.09,gaitAmp)));
      } else If(orig.z.greaterThan(neckZ).and(nodAmp.greaterThan(0.001)), () => {
        const neckFrac = clamp(orig.z.sub(neckZ).mul(2.5), 0.0, 1.0);
        p.y.addAssign(sin(uTime.mul(1.35).add(animPhase.mul(1.7))).mul(neckFrac).mul(nodAmp));
        p.x.addAssign(sin(uTime.mul(0.82).add(animPhase.mul(2.3))).mul(neckFrac).mul(nodAmp).mul(0.35));
      });
      if (pecks) {
        // Rotate the head and neck about the breast during a halt. Fade the
        // rotation at the base instead of stretching the beak vertically.
        const waiting=float(1).sub(smoothstep(.002,.038,gaitAmp));
        const dip=max(0,sin(uTime.mul(5.48).add(animPhase.mul(4.7))));
        const neck=smoothstep(.192,.288,orig.y).mul(smoothstep(.0,.075,orig.z));
        const angle=waiting.mul(dip.mul(dip).mul(1.58).add(.25)).mul(neck);
        const dy=p.y.sub(.185).toVar(),dz=p.z.sub(.048).toVar();
        p.y.assign(dy.mul(cos(angle)).sub(dz.mul(sin(angle))).add(.185));
        p.z.assign(dz.mul(cos(angle)).add(dy.mul(sin(angle))).add(.048));
      }
      If(orig.z.lessThan(-tailZ), () => {
        const tailFrac = clamp(orig.z.negate().sub(tailZ).mul(3.1), 0.0, 1.0);
        p.x.addAssign(sin(uTime.mul(3.8).add(animPhase.mul(2.9))).mul(tailFrac).mul(0.046));
      });
    }

    return p;
  });

  return mat;
}

/**
 * Flapping & Gliding Cranes / Gulls / Pigeons Flock Material
 */
export function createBirdFlockTSLMaterial(timeUniform, { roughness = 0.71 } = {}) {
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const aBirdAnim = attribute('aBirdAnim', 'vec4');

  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  mat.uniforms = { uWingTime: uTime };

  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const span = abs(positionLocal.x);
    If(span.greaterThan(0.045), () => {
      const wFrac = clamp(span.sub(0.045).div(0.37), 0.0, 1.0);
      const glideMask = float(0.55).add(sin(uTime.mul(1.3).add(aBirdAnim.x.mul(2.1))).mul(0.45));
      const flap = sin(uTime.mul(aBirdAnim.y).add(aBirdAnim.x)).mul(glideMask);
      p.y.addAssign(flap.mul(wFrac).mul(0.24));
      p.x.mulAssign(float(1.0).sub(abs(flap).mul(wFrac).mul(0.12)));
    });
    return p;
  });

  return mat;
}

/**
 * Walking Villagers Cloth Material (`village-life.js`):
 * Preserves sash/lining mask tags (`color.r > 1.35` -> sash ochre, `> 1.15` -> linen ivory)
 */
export function createVillagerClothTSLMaterial() {
  return new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.90,
    side: THREE.DoubleSide,
    postDiffuseColorNode: Fn(() => {
      const maskTag = vertexColor().r;
      const sash = vec3(0.58, 0.48, 0.31);
      const linen = vec3(0.86, 0.83, 0.75);
      return select(maskTag.greaterThan(1.35), sash, select(maskTag.greaterThan(1.15), linen, diffuseColor.rgb));
    }),
  });
}


/**
 * Song Vignettes Tavern Banner Sway Material (`song-vignettes.js`)
 */
export function createTavernBannerTSLMaterial(timeUniform) {
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const mat = new SongStandardNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const distFromPole = clamp(p.x.div(1.55), 0.0, 1.0);
    p.z.addAssign(sin(uTime.mul(3.4).sub(p.x.mul(3.8))).mul(0.16).mul(distFromPole));
    p.y.addAssign(cos(uTime.mul(2.6).sub(p.x.mul(2.9))).mul(0.04).mul(distFromPole));
    return p;
  });
  return mat;
}

/**
 * Song Vignettes 8-Mode Ambient Critters (`song-vignettes.js`):
 * 0=chicken peck, 1=dog wag, 2=ox graze, 3=heron wade, 4=duck swim, 5=koi swim, 6=butterfly, 7=dragonfly, 8=goat
 */
export function createVignetteCritterTSLMaterial(timeUniform, modeCode = 0) {
  const uTime = timeUniform?.isNode ? timeUniform : uniform(timeUniform?.value ?? 0.0);
  const mat = new SongLambertNodeMaterial({
    color: 0xffffff,
    vertexColors: true,
    side: THREE.DoubleSide,
  });

  mat.localPositionNode = Fn(() => {
    const p = positionLocal.toVar();
    const orig = positionLocal;
    const aSeed = modeCode === 8 ? attribute('aGraze','float') : float(modeCode * 1.73 + .5);

    if (modeCode === 0) {
      const peck = pow(max(0.0, sin(uTime.mul(6.2).add(aSeed.mul(3.1)))), 3.0);
      const headMask = step(0.03, orig.z);
      p.y.subAssign(peck.mul(orig.z).mul(0.65).mul(headMask));
      p.z.addAssign(peck.mul(0.025).mul(headMask));
      p.x.addAssign(sin(uTime.mul(1.6).add(aSeed)).mul(0.04));
    } else if (modeCode === 1) {
      const wag = sin(uTime.mul(9.5).add(aSeed.mul(4.0)));
      const tailMask = step(orig.z, -0.14);
      const headMask = step(0.16, orig.z);
      p.x.addAssign(wag.mul(float(-0.14).sub(orig.z)).mul(0.55).mul(tailMask));
      p.y.addAssign(sin(uTime.mul(2.8).add(aSeed)).mul(0.025).mul(headMask));
    } else if (modeCode === 2) {
      const graze = smoothstep(0.15, 0.95, sin(uTime.mul(1.25).add(aSeed.mul(2.7))));
      const headMask = step(0.14, orig.z);
      p.y.subAssign(graze.mul(orig.z.sub(0.14)).mul(0.62).mul(headMask));
    } else if (modeCode === 8) {
      lowerHead(p, uTime, aSeed, float(1));
    } else if (modeCode === 3) {
      const wade = max(0.0, sin(uTime.mul(1.65).add(aSeed.mul(2.3))));
      const headMask = step(0.35, orig.y).mul(step(0.02, orig.z));
      p.y.subAssign(wade.mul(0.11).mul(headMask));
      p.z.addAssign(wade.mul(0.08).mul(headMask));
    } else if (modeCode === 4) {
      const swimA = uTime.mul(0.48).add(aSeed);
      const ca = cos(swimA);
      const sa = sin(swimA);
      const rx = orig.x.mul(ca).sub(orig.z.mul(sa));
      const rz = orig.x.mul(sa).add(orig.z.mul(ca));
      p.x.assign(rx.add(ca.mul(0.55)));
      p.z.assign(rz.add(sa.mul(0.55)));
      p.y.addAssign(sin(uTime.mul(2.4).add(aSeed)).mul(0.018));
    } else if (modeCode === 5) {
      const swimAng = uTime.mul(0.55).add(aSeed);
      const tailFlex = clamp(float(0.18).sub(orig.z).mul(2.2), 0.0, 1.0);
      const tx = orig.x.add(sin(uTime.mul(5.8).add(orig.z.mul(11.0)).add(aSeed)).mul(0.038).mul(tailFlex));
      const ca = cos(swimAng);
      const sa = sin(swimAng);
      p.x.assign(tx.mul(ca).sub(orig.z.mul(sa)).add(ca.mul(0.85)));
      p.z.assign(tx.mul(sa).add(orig.z.mul(ca)).add(sa.mul(0.85)));
    } else if (modeCode === 6) {
      const flap = sin(uTime.mul(11.5).add(aSeed)).mul(0.85);
      const wingX = abs(orig.x);
      p.y.assign(orig.y.add(wingX.mul(sin(flap))).add(sin(uTime.mul(2.3).add(aSeed.mul(1.7))).mul(0.24)));
      p.x.assign(sign(orig.x).mul(wingX).mul(cos(flap.mul(0.65))).add(sin(uTime.mul(1.4).add(aSeed)).mul(0.75)));
      p.z.addAssign(cos(uTime.mul(1.1).add(aSeed)).mul(0.75));
    } else {
      const buzz = sin(uTime.mul(22.0).add(aSeed)).mul(0.22);
      p.y.addAssign(abs(orig.x).mul(buzz).add(sin(uTime.mul(1.9).add(aSeed)).mul(0.035)));
    }

    return p;
  });

  return mat;
}
