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
  materialReference,
  attribute,
  varying,
  uv,
  positionGeometry,
  positionLocal,
  positionView,
  normalView,
  frontFacing,
  sin,
  cos,
  atan,
  abs,
  exp,
  log,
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
  sign,
  dot,
  length,
  normalize,
} from 'three/tsl';
import {
  tslNoise2,
  tslFbm2,
  tslNoise3,
  tslEuclidMod,
  createInstancedParticleSprite,
} from './material-base.js';

// ============================================================================
// Three.js r188dev Native TSL Flight VFX, Challenge Gates, Xianxia Gold Aura
// & Nine-Heaven Taiji-Bagua Teleport Formations (Zero GLSL!)
// ============================================================================

// ----------------------------------------------------------------------------
// 1. Flight Effects (`effects.js`)
// ----------------------------------------------------------------------------

const _scalarRef = (mat, prop) => ({
  isNode: true,
  get value() { return mat[prop]; },
  set value(v) { mat[prop] = v; },
});
const _vecOrColorRef = (mat, prop) => ({
  isNode: true,
  get value() { return mat[prop]; },
  set value(v) {
    if (v && mat[prop] && typeof mat[prop].copy === 'function') mat[prop].copy(v);
    else mat[prop] = v;
  },
});

export function createAirRibbonTSLMaterial({
  origin,
  direction,
  right,
  up,
  colorHex = 0xe6f1f3,
  widthScale = 1.0,
  alphaScale = 1.0,
  sharedUniforms = null,
} = {}) {
  const uTime = sharedUniforms?.uTime ?? uniform(0.0);
  const uSpeed = sharedUniforms?.uSpeed ?? uniform(0.0);
  const uStrength = sharedUniforms?.uStrength ?? uniform(0.0);
  const uBank = sharedUniforms?.uBank ?? uniform(0.0);
  const uOrigin = sharedUniforms?.uOrigin ?? uniform(origin);
  const uDirection = sharedUniforms?.uDirection ?? uniform(direction);
  const uRight = sharedUniforms?.uRight ?? uniform(right);
  const uUp = sharedUniforms?.uUp ?? uniform(up);
  const uWidthScale = materialReference('_uWidthScale', 'float');
  const uAlphaScale = materialReference('_uAlphaScale', 'float');
  const uColor = materialReference('_uColor', 'color');

  const aSide = attribute('aSide', 'float');
  const aSeed = attribute('aSeed', 'float');
  const aFraction = attribute('aFraction', 'float');

  const posNode = Fn(() => {
    const travel = fract(uTime.mul(float(0.4).add(uSpeed.mul(0.02))).add(aSeed));
    const along = float(3.4).sub(travel.mul(float(8.5).add(uStrength.mul(5.0))));
    const rear = max(0.0, along.negate());
    const ring = aSeed.mul(6.2831853);
    const radius = float(0.55).add(aSeed.mul(1.05));
    const width = float(0.04).add(aFraction.mul(0.055)).mul(float(0.35).add(uStrength.mul(0.9)))
      .add(rear.mul(0.006)).mul(uWidthScale);
    const center = uOrigin
      .add(uDirection.mul(along))
      .add(uRight.mul(cos(ring).mul(radius)))
      .add(uUp.mul(sin(ring).mul(radius).mul(0.62)))
      .add(uRight.mul(uBank).mul(rear).mul(rear).mul(0.02));
    return center.add(uRight.mul(aSide.mul(width)));
  })();

  const alphaCalc = Fn(() => {
    const travel = fract(uTime.mul(float(0.4).add(uSpeed.mul(0.02))).add(aSeed));
    return float(1.0).sub(abs(aSide).mul(0.62))
      .mul(sin(travel.mul(3.14159265)))
      .mul(uStrength)
      .mul(float(0.24).add(aSeed.mul(0.22)))
      .mul(uAlphaScale)
      .mul(smoothstep(0.0, 0.18, aFraction))
      .mul(float(1.0).sub(smoothstep(0.82, 1.0, aFraction)));
  })();

  const vAlpha = varying(alphaCalc, 'vAirAlpha');
  const vSide = varying(aSide, 'vAirSide');

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  mat._uWidthScale = widthScale;
  mat._uAlphaScale = alphaScale;
  mat._uColor = new THREE.Color(colorHex);
  mat.customProgramCacheKey = () => 'song-air-ribbon-v1';
  mat.positionNode = posNode;
  mat.colorNode = uColor;
  mat.opacityNode = vAlpha.mul(float(0.35).add(float(1.0).sub(abs(vSide)).mul(0.65)));
  mat.uniforms = {
    uTime, uSpeed, uStrength, uBank, uOrigin, uDirection, uRight, uUp,
    uWidthScale: _scalarRef(mat, '_uWidthScale'),
    uAlphaScale: _scalarRef(mat, '_uAlphaScale'),
    uColor: _vecOrColorRef(mat, '_uColor'),
  };
  return mat;
}

export function createSwordTraceTSLMaterial() {
  const uStrength = uniform(0.0);
  const uColor = uniform(new THREE.Color(0xe6f1f3));
  const aOpacity = attribute('aOpacity', 'float');
  const vOpacity = varying(aOpacity, 'vTraceOp');

  const mat = new THREE.LineBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });
  mat.colorNode = uColor;
  mat.opacityNode = vOpacity.mul(uStrength).mul(0.42);
  mat.uniforms = { uStrength, uColor };
  return mat;
}

export function createWaterRippleRingTSLMaterial() {
  const uTime = uniform(0.0);
  const uColor = uniform(new THREE.Color(0xdcf2ec));
  const aOpacity = attribute('aOpacity', 'float');
  const aMode = attribute('aMode', 'float');

  const vRing = varying(positionGeometry.xy, 'vRingPt');
  const vAlpha = varying(aOpacity, 'vRingAlpha');
  const vMode = varying(aMode, 'vRingMode');

  const rgbaNode = Fn(() => {
    const r = length(vRing);
    const t = clamp(r.sub(0.66).div(0.34), 0.0, 1.0);
    const ocArg = t.sub(0.78).div(0.16);
    const icArg = t.sub(0.30).div(0.14);
    const outerCrest = exp(ocArg.mul(ocArg).negate());
    const innerCrest = exp(icArg.mul(icArg).negate()).mul(0.58);
    const ringProfile = outerCrest.add(innerCrest).mul(sin(t.mul(3.14159265)));

    const angle = atan(vRing.y, vRing.x);
    const shimmer = float(0.72).add(sin(angle.mul(7.0).add(sin(angle.mul(3.0).sub(uTime.mul(2.2))).mul(1.6))).mul(0.28));

    const dir = vRing.div(max(r, 1e-4));
    const flankArc = pow(abs(dir.x), 0.65).mul(float(1.0).sub(smoothstep(-0.15, 0.62, dir.y)));
    const directionalMask = mix(1.0, flankArc.mul(1.35), vMode);

    const tint = mix(vec3(0.58, 0.80, 0.75), uColor, outerCrest.mul(0.75));
    const alpha = vAlpha.mul(ringProfile).mul(shimmer).mul(directionalMask);
    alpha.lessThan(0.003).discard();
    return vec4(tint, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: true,
  });
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime, uColor };
  return mat;
}

export function createWaterVWakeTSLMaterial() {
  const uTime = uniform(0.0);
  const uColor = uniform(new THREE.Color(0xeef9f6));
  const vOpacity = varying(attribute('aOpacity', 'float'), 'vWakeOp');
  const vEdge = varying(attribute('aEdge', 'float'), 'vWakeEdge');
  const vAlong = varying(attribute('aAlong', 'float'), 'vWakeAlong');
  const vBand = varying(attribute('aBand', 'float'), 'vWakeBand');

  const rgbaNode = Fn(() => {
    const n1 = tslNoise2(vec2(vAlong.mul(0.95).sub(uTime.mul(0.65)), vEdge.mul(4.8).add(vBand.mul(3.1))));
    const n2 = tslNoise2(vec2(vAlong.mul(2.85).add(uTime.mul(1.15)), vEdge.mul(11.5).sub(uTime.mul(0.85))));
    const n3 = tslNoise2(vec2(vAlong.mul(6.40).sub(uTime.mul(1.60)), vEdge.mul(22.0).add(vBand.mul(7.3))));
    const foamCells = smoothstep(0.38, 0.78, n1.mul(0.44).add(n2.mul(0.34)).add(n3.mul(0.22)));

    // Center seam vs Kelvin wing arms
    const wobble = n1.sub(0.5).mul(0.36);
    const centerDist = abs(vEdge.sub(0.5).mul(2.0).add(wobble));
    const ctArg = centerDist.div(0.26);
    const coreThread = exp(ctArg.mul(ctArg).negate()).mul(float(0.35).add(foamCells.mul(0.65)));
    const sparseBubbles = float(1.0).sub(smoothstep(0.22, 0.95, centerDist)).mul(smoothstep(0.54, 0.88, n2.mul(0.55).add(n3.mul(0.45))));
    const seamProfile = coreThread.mul(0.72).add(sparseBubbles.mul(0.58));
    const seamColor = mix(vec3(0.62, 0.86, 0.81), uColor, clamp(coreThread.mul(0.8).add(foamCells.mul(0.2)), 0.0, 1.0));

    const crestWobble = n1.sub(0.5).mul(0.12);
    const lcArg = vEdge.sub(0.20).sub(crestWobble).div(0.14);
    const leadCrest = exp(lcArg.mul(lcArg).negate());
    const featherZone = smoothstep(0.04, 0.20, vEdge).mul(float(1.0).sub(smoothstep(0.42, 1.0, vEdge)));
    const echelonRibs = smoothstep(0.15, 0.85, sin(vAlong.mul(3.1).sub(vEdge.mul(10.5)).sub(uTime.mul(4.8)).add(n1.mul(2.2))).mul(0.5).add(0.5));
    const armProfile = leadCrest.mul(float(0.42).add(foamCells.mul(0.58)))
      .add(featherZone.mul(foamCells).mul(float(0.34).add(echelonRibs.mul(0.66))).mul(0.85));
    const armColor = mix(vec3(0.66, 0.88, 0.84), uColor, clamp(leadCrest.mul(0.88).add(foamCells.mul(0.30)), 0.0, 1.0));

    const isCenter = vBand.lessThan(0.5);
    const profile = select(isCenter, seamProfile, armProfile);
    const foamColor = select(isCenter, seamColor, armColor);
    const alpha = vOpacity.mul(profile);
    alpha.lessThan(0.005).discard();
    return vec4(foamColor, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    fog: true,
  });
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime, uColor };
  return mat;
}

export function createSprayWingsTSLMaterial() {
  const uTime = uniform(0.0);
  const uColor = uniform(new THREE.Color(0xf8fffd));
  const vUv = varying(attribute('aUv', 'vec2'), 'vSprayUv');
  const vAlpha = varying(attribute('aAlpha', 'float'), 'vSprayAlpha');

  const rgbaNode = Fn(() => {
    const s = fract(vUv.x);
    const layerId = floor(vUv.x);
    const v = vUv.y;

    const nCoarse = tslNoise2(vec2(s.mul(14.0).sub(uTime.mul(11.0)).add(layerId.mul(3.1)), v.mul(2.6).sub(s.mul(3.4)).sub(uTime.mul(3.2))));
    const nFine = tslNoise2(vec2(s.mul(34.0).sub(uTime.mul(16.5)).add(layerId.mul(5.7)), v.mul(5.8).sub(s.mul(7.5)).sub(uTime.mul(4.8))));
    const nMicro = tslNoise2(vec2(s.mul(68.0).sub(uTime.mul(21.0)), v.mul(14.0).sub(uTime.mul(6.2))));
    const filaments = smoothstep(0.22, 0.86, nCoarse.mul(0.34).add(nFine.mul(0.42)).add(nMicro.mul(0.24)));

    const crownHeight = float(0.26).add(nCoarse.mul(0.38).add(nFine.mul(0.42)).add(nMicro.mul(0.20)).mul(0.54));
    const raggedTop = float(1.0).sub(smoothstep(crownHeight.sub(0.22), crownHeight.add(0.14), v));
    const sprayTips = smoothstep(crownHeight.sub(0.26), crownHeight, v).mul(raggedTop)
      .mul(smoothstep(0.36, 0.82, nFine.mul(0.55).add(nMicro.mul(0.45))));
    const baseBlend = smoothstep(0.0, 0.12, v);
    const lengthFade = smoothstep(0.0, 0.09, s).mul(float(1.0).sub(smoothstep(0.64, 1.0, s)));

    const c0 = mix(vec3(0.15, 0.43, 0.39), vec3(0.56, 0.83, 0.79), smoothstep(0.05, 0.46, v.add(filaments.mul(0.18))));
    const col = mix(c0, uColor, clamp(sprayTips.mul(1.25).add(smoothstep(0.45, 0.82, v).mul(0.82)), 0.0, 1.0));
    const liquidBody = float(0.28).add(filaments.mul(0.72)).mul(raggedTop).mul(baseBlend).mul(lengthFade);
    const alpha = vAlpha.mul(clamp(liquidBody.mul(0.84).add(sprayTips.mul(0.46).mul(lengthFade)), 0.0, 0.92));
    alpha.lessThan(0.005).discard();
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime, uColor };
  return mat;
}

export function createWaterMistSprite(count) {
  const posArr = new Float32Array(count * 3);
  const opArr = new Float32Array(count);
  const sizeArr = new Float32Array(count);
  const kindArr = new Float32Array(count);

  const built = createInstancedParticleSprite({
    count,
    positions: posArr,
    dynamicPositions: true,
    extraAttributes: {
      aOpacity: { array: opArr, itemSize: 1, dynamic: true },
      aSize: { array: sizeArr, itemSize: 1, dynamic: true },
      aKind: { array: kindArr, itemSize: 1, dynamic: true },
    },
    materialOptions: {
      sizeAttenuation: true,
      fog: true,
    },
    name: 'sword-water-mist',
    buildNodes: ({ attrs }) => {
      const vAlpha = varying(attrs.aOpacity, 'vMistAlpha');
      const vKind = varying(attrs.aKind, 'vMistKind');
      return {
        positionNode: attrs.position,
        sizeNode: select(attrs.aOpacity.greaterThan(0.002), attrs.aSize.mul(1.4), float(0.0)),
        colorNode: mix(vec3(0.76, 0.89, 0.86), vec3(1.0, 0.995, 0.97), vKind.mul(0.88).add(0.12)),
        opacityNode: Fn(() => {
          vAlpha.lessThanEqual(0.002).discard();
          const p = uv().sub(0.5);
          const r = length(p).mul(2.0);
          r.greaterThan(1.0).discard();
          const softMist = pow(max(0.0, float(1.0).sub(r.mul(r))), 2.3);
          const specCore = float(1.0).sub(smoothstep(0.0, 0.62, length(p.sub(vec2(-0.14, -0.15)))));
          const crispDrop = float(1.0).sub(smoothstep(0.22, 1.0, r)).mul(float(0.58).add(specCore.mul(0.42)));
          return vAlpha.mul(mix(softMist, crispDrop, vKind));
        })(),
      };
    },
  });
  built.sprite.renderOrder = 5;
  built.sprite.visible = false;
  return built;
}

// ----------------------------------------------------------------------------
// 2. Flight Challenge Gates (`gates.js`)
// ----------------------------------------------------------------------------

export function createGateRingTSLMaterial(radius, tube, halo, seed) {
  const uRadius = materialReference('_uRadius', 'vec2');
  const uTube = materialReference('_uTube', 'float');
  const uTime = materialReference('_uTime', 'float');
  const uIntensity = materialReference('_uIntensity', 'float');
  const uHalo = materialReference('_uHalo', 'float');
  const uSeed = materialReference('_uSeed', 'float');

  const arc = uv().x.mul(6.28318530718);
  const tubeAng = uv().y.mul(6.28318530718);
  const vArc = varying(arc, 'vGateArc');
  const vTube = varying(tubeAng, 'vGateTube');

  const posNode = Fn(() => {
    const outward = normalize(vec2(cos(arc).div(uRadius.x), sin(arc).div(uRadius.y)));
    const pCenter = vec3(cos(arc).mul(uRadius.x), sin(arc).mul(uRadius.y), 0.0);
    const depth = max(1.0, positionView.z.negate());
    const pixelRadius = depth.mul(0.0024);
    const width = max(uTube, pixelRadius.mul(mix(1.0, 4.1, uHalo)));
    return vec3(
      pCenter.x.add(outward.x.mul(cos(tubeAng)).mul(width)),
      pCenter.y.add(outward.y.mul(cos(tubeAng)).mul(width)),
      sin(tubeAng).mul(width),
    );
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  mat._uRadius = radius.clone();
  mat._uTube = tube;
  mat._uTime = 0.0;
  mat._uIntensity = 0.0;
  mat._uHalo = halo;
  mat._uSeed = seed;
  mat._uViewportHeight = 800.0;
  mat.customProgramCacheKey = () => 'song-gate-ring-v1';
  mat.positionNode = posNode;
  mat.colorNode = Fn(() => {
    const glint = pow(max(0.0, sin(vArc.mul(3.0).sub(uTime.mul(0.55)).add(uSeed))), 16.0);
    return mix(vec3(0.84, 0.56, 0.19), vec3(1.15, 0.88, 0.42), glint.mul(0.55));
  })();
  mat.opacityNode = Fn(() => {
    const face = pow(abs(sin(vTube)), mix(0.25, 1.65, uHalo));
    const pulse = float(0.91).add(sin(uTime.mul(0.6).add(vArc.mul(3.0)).add(uSeed)).mul(0.09));
    return uIntensity.mul(face).mul(pulse).mul(0.85);
  })();
  mat.uniforms = {
    uRadius: _vecOrColorRef(mat, '_uRadius'),
    uTube: _scalarRef(mat, '_uTube'),
    uTime: _scalarRef(mat, '_uTime'),
    uIntensity: _scalarRef(mat, '_uIntensity'),
    uHalo: _scalarRef(mat, '_uHalo'),
    uSeed: _scalarRef(mat, '_uSeed'),
    uViewportHeight: _scalarRef(mat, '_uViewportHeight'),
  };
  return mat;
}

export function createGateCoronaTSLMaterial(radius, seed) {
  const uRadius = materialReference('_uRadius', 'vec2');
  const uTime = materialReference('_uTime', 'float');
  const uIntensity = materialReference('_uIntensity', 'float');
  const uSeed = materialReference('_uSeed', 'float');
  const vPoint = varying(positionGeometry.xy, 'vCoronaPt');

  const rgbaNode = Fn(() => {
    const r = length(vPoint);
    const angle = atan(vPoint.y, vPoint.x);
    const direction = vPoint.div(max(r, 0.01));
    const p = vec3(direction.mul(3.8).add(vec2(uSeed)), r.sub(1.0).mul(3.0).sub(uTime.mul(0.09)));
    const cloud = tslNoise3(p).mul(0.58)
      .add(tslNoise3(p.mul(2.13).add(vec3(4.7))).mul(0.28))
      .add(tslNoise3(p.mul(4.37).sub(vec3(7.2))).mul(0.14));
    const breathing = tslNoise3(vec3(uSeed.mul(3.7), direction.x.mul(2.3).add(uTime.mul(0.07)), direction.y.mul(2.3).add(uTime.mul(0.07))));
    const reach = float(0.09).add(pow(cloud, 1.5).mul(0.29)).add(breathing.mul(0.05));
    const rim = float(1.0).add(sin(angle.mul(9.0).add(uTime.mul(0.24))).mul(0.017))
      .add(sin(angle.mul(17.0).sub(uTime.mul(0.37))).mul(0.012));
    const outward = max(0.0, r.sub(rim));
    const inward = max(0.0, rim.sub(r));
    const vapor = exp(outward.mul(outward).negate().div(reach.mul(reach))).mul(exp(inward.mul(inward).negate().div(0.0045)));
    const filaments = float(0.48).add(tslNoise3(vec3(direction.mul(29.0), r.mul(7.0).sub(uTime.mul(0.14)))).mul(0.52));
    const pArg = r.sub(1.08).div(float(0.12).add(cloud.mul(0.12)));
    const plume = pow(max(0.0, sin(angle.mul(11.0).add(cloud.mul(7.0)).add(uTime.mul(0.18)))), 5.0).mul(exp(pArg.mul(pArg).negate()));

    const ribbons = float(0.0).toVar();
    Loop(4, ({ i }) => {
      const s = uSeed.add(float(i).mul(2.39996));
      const center = s.add(uTime.mul(float(0.035).add(sin(s.mul(7.0)).mul(0.014))));
      const arcDistance = length(direction.sub(vec2(cos(center), sin(center))));
      const life = float(0.48).add(tslNoise3(vec3(s, 1.7, uTime.mul(0.13))).mul(0.52));
      const curl = float(1.05).add(sin(angle.mul(6.0).add(uTime.mul(0.27)).add(s)).mul(0.09));
      const cArg = r.sub(curl).div(0.075);
      ribbons.addAssign(
        exp(arcDistance.mul(arcDistance).negate().div(float(0.025).add(life.mul(0.05))))
          .mul(exp(cArg.mul(cArg).negate())).mul(life),
      );
    });

    const alpha = vapor.mul(float(0.36).add(cloud.mul(0.36))).mul(filaments)
      .add(plume.mul(0.22)).add(ribbons.mul(0.26))
      .mul(uIntensity)
      .mul(smoothstep(0.67, 0.84, r))
      .mul(float(1.0).sub(smoothstep(1.32, 1.48, r)));
    const gold = mix(vec3(0.57, 0.32, 0.09), vec3(0.98, 0.74, 0.32), clamp(cloud.add(ribbons.mul(0.16)), 0.0, 1.0));
    return vec4(gold, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  mat._uRadius = radius.clone();
  mat._uTime = 0.0;
  mat._uIntensity = 0.0;
  mat._uSeed = seed;
  mat.customProgramCacheKey = () => 'song-gate-corona-v1';
  mat.positionNode = vec3(positionGeometry.x.mul(uRadius.x), positionGeometry.y.mul(uRadius.y), 0.0);
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = {
    uRadius: _vecOrColorRef(mat, '_uRadius'),
    uTime: _scalarRef(mat, '_uTime'),
    uIntensity: _scalarRef(mat, '_uIntensity'),
    uSeed: _scalarRef(mat, '_uSeed'),
  };
  return mat;
}

export function createGateDustSprite(dustPositions, radius, seed) {
  const uRadius = materialReference('_uRadius', 'vec2');
  const uTime = materialReference('_uTime', 'float');
  const uIntensity = materialReference('_uIntensity', 'float');
  const uPassed = materialReference('_uPassed', 'float');
  const uSeed = materialReference('_uSeed', 'float');
  const count = dustPositions.length / 3;

  const built = createInstancedParticleSprite({
    count,
    positions: dustPositions,
    materialOptions: {
      sizeAttenuation: true,
      toneMapped: false,
      fog: false,
    },
    name: 'gate-drifting-dust',
    cacheKey: 'song-gate-dust-v1',
    buildNodes: ({ mat, attrs }) => {
      mat._uRadius = radius.clone();
      mat._uTime = 0.0;
      mat._uIntensity = 0.0;
      mat._uPassed = 0.0;
      mat._uSeed = seed;
      const life = fract(uTime.mul(0.24).add(attrs.position.y));
      const angle = attrs.position.x.add(uTime.mul(float(0.085).add(attrs.position.z.mul(0.05)))).add(uSeed);
      const outward = life.sub(0.35).mul(0.5).add(uPassed.mul(0.5));
      const posNode = vec3(
        cos(angle).mul(uRadius.x.add(outward)),
        sin(angle).mul(uRadius.y.add(outward)).add(life.mul(0.16)),
        sin(attrs.position.x.mul(3.0).add(uTime.mul(0.4))).mul(0.18),
      );
      const vAlpha = varying(sin(life.mul(3.14159265)).mul(float(0.3).add(attrs.position.z.mul(0.7))), 'vGDustA');

      return {
        positionNode: posNode,
        sizeNode: float(0.18).add(attrs.position.z.mul(0.22)),
        colorNode: vec3(1.05, 0.78, 0.30),
        opacityNode: Fn(() => {
          const r = length(uv().sub(0.5).mul(2.0));
          r.greaterThan(1.0).discard();
          return float(1.0).sub(smoothstep(0.1, 1.0, r)).mul(vAlpha).mul(uIntensity).mul(0.52);
        })(),
      };
    },
  });

  built.material.uniforms = {
    uRadius: _vecOrColorRef(built.material, '_uRadius'),
    uTime: _scalarRef(built.material, '_uTime'),
    uIntensity: _scalarRef(built.material, '_uIntensity'),
    uPassed: _scalarRef(built.material, '_uPassed'),
    uSeed: _scalarRef(built.material, '_uSeed'),
  };
  built.sprite.renderOrder = 4;
  return built;
}

// ----------------------------------------------------------------------------
// 3. Xianxia Gold Aura (`xianxia-gold-aura.js`)
// ----------------------------------------------------------------------------

export function createGoldenMistAuraTSLMaterial({
  coreHex = 0xfff8dc,
  mistHex = 0xf4b946,
  opacity = 0.88,
  seed = 0,
  innerClear = 0.18,
} = {}) {
  const uTime = materialReference('_uTime', 'float');
  const uOpacity = materialReference('_uOpacity', 'float');
  const uSeed = materialReference('_uSeed', 'float');
  const uInnerClear = materialReference('_uInnerClear', 'float');
  const uCoreColor = materialReference('_uCoreColor', 'color');
  const uMistColor = materialReference('_uMistColor', 'color');

  const rgbaNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    r.greaterThanEqual(0.995).discard();
    const ang = atan(p.y, p.x);
    const t = uTime;

    const dMain = abs(r.sub(0.56));
    const dSub = abs(r.sub(0.45));
    const mainThread = exp(dMain.mul(-78.0)).mul(0.92).add(exp(dMain.mul(-19.0)).mul(0.34));
    const subThread = exp(dSub.mul(-95.0)).mul(0.52).add(exp(dSub.mul(-24.0)).mul(0.18));
    const runeCell = sin(ang.mul(16.0).sub(t.mul(0.55)).add(uSeed));
    const runeMask = smoothstep(0.25, 0.78, runeCell).mul(exp(abs(r.sub(0.505)).mul(-85.0))).mul(0.48);
    const comet = float(0.65).add(sin(ang.mul(2.0).sub(t.mul(1.45)).add(uSeed.mul(2.3))).mul(0.35));
    const lineGlow = mainThread.mul(comet).add(subThread).add(runeMask);

    const logR = log(max(r, 0.08));
    const mistA = tslFbm2(vec2(ang.mul(1.5).sub(logR.mul(2.8)).sub(t.mul(0.42)).add(uSeed), r.mul(3.4).sub(t.mul(0.22))));
    const mistB = tslFbm2(vec2(ang.mul(2.5).add(logR.mul(2.1)).add(t.mul(0.31)).sub(uSeed), r.mul(4.8).sub(t.mul(0.18))));
    const spiralArm = sin(ang.mul(3.0).sub(r.mul(7.5)).sub(t.mul(0.85)).add(mistA.mul(3.2)).add(uSeed)).mul(0.5).add(0.5);
    const vapor = pow(clamp(mistA.mul(0.64).add(mistB.mul(0.36)), 0.0, 1.0), 1.55).mul(float(0.48).add(spiralArm.mul(0.52)));

    const radialBand = smoothstep(uInnerClear.mul(0.55), uInnerClear.add(0.24), r).mul(float(1.0).sub(smoothstep(0.58, 0.99, r)));
    const mistAlpha = vapor.mul(radialBand).mul(0.56);
    const borderSafe = float(1.0).sub(smoothstep(0.76, 0.995, r));
    const totalAlpha = clamp(lineGlow.mul(0.78).add(mistAlpha).mul(borderSafe).mul(uOpacity), 0.0, 0.92);
    totalAlpha.lessThan(0.004).discard();

    const hotMix = clamp(mainThread.mul(0.85).add(runeMask.mul(0.65)).add(pow(vapor, 2.4).mul(0.25)), 0.0, 1.0);
    const col = mix(uMistColor, uCoreColor, hotMix);
    return vec4(col, totalAlpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  mat._uTime = 0.0;
  mat._uOpacity = opacity;
  mat._uSeed = seed;
  mat._uInnerClear = innerClear;
  mat._uCoreColor = new THREE.Color(coreHex);
  mat._uMistColor = new THREE.Color(mistHex);
  mat.customProgramCacheKey = () => 'song-golden-mist-aura-v1';
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = {
    uTime: _scalarRef(mat, '_uTime'),
    uOpacity: _scalarRef(mat, '_uOpacity'),
    uSeed: _scalarRef(mat, '_uSeed'),
    uInnerClear: _scalarRef(mat, '_uInnerClear'),
    uCoreColor: _vecOrColorRef(mat, '_uCoreColor'),
    uMistColor: _vecOrColorRef(mat, '_uMistColor'),
  };
  return mat;
}

export function createGoldenMistRibbonTSLMaterial({
  coreHex = 0xfff6d2,
  mistHex = 0xf2b43b,
  opacity = 0.65,
  seed = 0,
} = {}) {
  const uTime = materialReference('_uTime', 'float');
  const uOpacity = materialReference('_uOpacity', 'float');
  const uSeed = materialReference('_uSeed', 'float');
  const uCoreColor = materialReference('_uCoreColor', 'color');
  const uMistColor = materialReference('_uMistColor', 'color');

  const rgbaNode = Fn(() => {
    const vUv = uv();
    const viewDir = normalize(positionView.negate());
    const ndv = abs(dot(normalize(normalView), viewDir));
    const grazeFade = smoothstep(0.08, 0.52, ndv);
    const crossFeather = pow(max(0.0, sin(vUv.x.mul(3.14159265))), 2.35);
    const endFade = smoothstep(0.0, 0.18, vUv.y).mul(float(1.0).sub(smoothstep(0.78, 1.0, vUv.y)));
    const flow = tslFbm2(vec2(vUv.y.mul(5.2).sub(uTime.mul(0.68)).add(uSeed), vUv.x.mul(2.4).add(uTime.mul(0.15))));
    const wisp = pow(clamp(flow, 0.0, 1.0), 1.35);
    const surge = float(0.55).add(sin(vUv.y.mul(9.42477).sub(uTime.mul(1.65)).add(uSeed.mul(1.7))).mul(0.45));
    const alpha = clamp(grazeFade.mul(crossFeather).mul(endFade).mul(float(0.24).add(wisp.mul(0.62).mul(surge))).mul(uOpacity), 0.0, 0.78);
    alpha.lessThan(0.004).discard();
    const col = mix(uMistColor, uCoreColor, clamp(crossFeather.mul(surge).mul(0.68), 0.0, 1.0));
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  mat._uTime = 0.0;
  mat._uOpacity = opacity;
  mat._uSeed = seed;
  mat._uCoreColor = new THREE.Color(coreHex);
  mat._uMistColor = new THREE.Color(mistHex);
  mat.customProgramCacheKey = () => 'song-golden-mist-ribbon-v1';
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = {
    uTime: _scalarRef(mat, '_uTime'),
    uOpacity: _scalarRef(mat, '_uOpacity'),
    uSeed: _scalarRef(mat, '_uSeed'),
    uCoreColor: _vecOrColorRef(mat, '_uCoreColor'),
    uMistColor: _vecOrColorRef(mat, '_uMistColor'),
  };
  return mat;
}

// ----------------------------------------------------------------------------
// 4. Nine-Heaven Taiji-Bagua Teleport Formations (`teleport-formations.js`)
// ----------------------------------------------------------------------------

const sdPolarBarTSL = (r, dAng, rCenter, halfThick, angStart, angEnd) => {
  const midA = float(angStart).add(angEnd).mul(0.5);
  const halfSpanA = float(angEnd).sub(angStart).mul(0.5);
  const dx = abs(dAng.sub(midA)).sub(halfSpanA).mul(rCenter);
  const dy = abs(r.sub(rCenter)).sub(halfThick);
  const q = max(vec2(dx, dy), vec2(0.0));
  return length(q).add(min(max(dx, dy), 0.0)).sub(0.0032);
};

const trigramBitTSL = (sector, barIdx) => {
  const s = tslEuclidMod(sector, float(8.0));
  const mask = select(
    s.lessThan(0.5), float(7.0),
    select(
      s.lessThan(1.5), float(6.0),
      select(
        s.lessThan(2.5), float(2.0),
        select(
          s.lessThan(3.5), float(4.0),
          select(
            s.lessThan(4.5), float(0.0),
            select(
              s.lessThan(5.5), float(1.0),
              select(s.lessThan(6.5), float(5.0), float(3.0)),
            ),
          ),
        ),
      ),
    ),
  );
  if (barIdx === 0) return tslEuclidMod(mask, float(2.0));
  if (barIdx === 1) return tslEuclidMod(floor(mask.div(2.0)), float(2.0));
  return tslEuclidMod(floor(mask.div(4.0)), float(2.0));
};

export function createTaijiBaguaPortalTSLMaterial() {
  const uTime = materialReference('_uTime', 'float');
  const uSpin = materialReference('_uSpin', 'float');
  const uResonance = materialReference('_uResonance', 'float');

  const PI = float(3.14159265359);
  const TAU = float(6.28318530718);

  const rgbaNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    r.greaterThanEqual(0.992).discard();
    const ang = atan(p.y, p.x);

    const ivoryCore = vec3(1.08, 1.04, 0.92);
    const champagne = vec3(1.04, 0.87, 0.50);
    const warmAmber = vec3(0.95, 0.66, 0.24);
    const smokyYin = vec3(0.18, 0.13, 0.07);

    const hotCore = float(0.0).toVar();
    const tightBloom = float(0.0).toVar();
    const wideBloom = float(0.0).toVar();
    const yangFill = float(0.0).toVar();
    const yinVeil = float(0.0).toVar();

    // 1) Central spinning Yin-Yang Taiji Disc
    const rTaiji = float(0.288);
    If(r.lessThan(rTaiji.add(0.05)), () => {
      const aT = ang.sub(uSpin.mul(0.28)).sub(0.32);
      const pt = vec2(cos(aT), sin(aT)).mul(r.div(rTaiji));
      const nr = length(pt);
      If(nr.lessThanEqual(1.02), () => {
        const dTop = length(pt.sub(vec2(0.0, 0.5)));
        const dBot = length(pt.sub(vec2(0.0, -0.5)));
        const inYang = select(dTop.lessThan(0.5), float(1.0), select(dBot.lessThan(0.5), float(0.0), select(pt.x.greaterThanEqual(0.0), float(1.0), float(0.0))));

        const distUpperArc = select(pt.x.lessThanEqual(0.0), abs(dTop.sub(0.5)), min(length(pt.sub(vec2(0.0, 1.0))), nr));
        const distLowerArc = select(pt.x.greaterThanEqual(0.0), abs(dBot.sub(0.5)), min(length(pt.sub(vec2(0.0, -1.0))), nr));
        const dSCurve = min(distUpperArc, distLowerArc);

        const signedS = select(inYang.greaterThan(0.5), dSCurve, dSCurve.negate());
        const yangMask = smoothstep(-0.018, 0.018, signedS);
        const insideDisk = float(1.0).sub(smoothstep(0.985, 1.015, nr));

        const inYinEye = float(1.0).sub(smoothstep(0.130, 0.170, dTop));
        const yinEyeRim = exp(abs(dTop.sub(0.150)).mul(-26.0)).mul(0.48);

        const dYangRing = abs(dBot.sub(0.136)).sub(0.028);
        const yangRingCore = float(1.0).sub(smoothstep(-0.005, 0.016, dYangRing)).mul(insideDisk);
        const yangRingHalo = exp(max(dYangRing, 0.0).mul(-16.0)).mul(0.85).mul(insideDisk);

        const silk = float(0.90).add(sin(nr.mul(14.0).sub(aT.mul(2.0)).add(uTime.mul(1.2))).mul(0.10));
        yangFill.assign(yangMask.mul(float(1.0).sub(inYinEye)).mul(insideDisk).mul(silk));
        yinVeil.assign(float(1.0).sub(yangMask).mul(insideDisk).mul(smoothstep(0.06, 0.24, dBot)));

        const sGlow = exp(dSCurve.mul(-22.0)).mul(0.36).mul(insideDisk);
        hotCore.assign(max(hotCore, yangRingCore.mul(0.98)));
        tightBloom.addAssign(yangRingHalo.add(yinEyeRim.mul(insideDisk)).add(sGlow));
        wideBloom.addAssign(yangFill.mul(0.24).add(yangRingHalo.mul(0.35)));
      });
    });

    // 2) Inner twin containment rings
    const addRing = (rc, w, str, coreMul, tightMul, wideMul) => {
      const dR = max(abs(r.sub(rc)).sub(w), 0.0);
      const c = float(1.0).sub(smoothstep(0.0, 0.0032, abs(r.sub(rc)).sub(w))).mul(coreMul).mul(str);
      hotCore.assign(max(hotCore, c));
      tightBloom.addAssign(exp(dR.mul(-92.0)).mul(tightMul).mul(str));
      wideBloom.addAssign(exp(dR.mul(-23.0)).mul(wideMul).mul(str));
    };
    addRing(0.292, 0.0028, 1.0, 0.94, 0.52, 0.12);
    addRing(0.316, 0.0020, 1.0, 0.78, 0.36, 0.12);

    // 3) 8 Rotating Bagua Trigrams
    If(r.greaterThanEqual(0.320).and(r.lessThanEqual(0.535)), () => {
      const aB = ang.add(uSpin.mul(0.16));
      const wrapped = tslEuclidMod(aB.add(PI.div(8.0)), TAU);
      const sector = floor(wrapped.div(TAU.div(8.0)));
      const dAng = tslEuclidMod(wrapped, TAU.div(8.0)).sub(PI.div(8.0));

      const minDBar = float(10.0).toVar();
      for (let b = 0; b < 3; b++) {
        const rBar = 0.370 + b * 0.052;
        const isYang = trigramBitTSL(sector, b);
        const dFull = sdPolarBarTSL(r, dAng, rBar, 0.0145, -0.232, 0.232);
        const dLeft = sdPolarBarTSL(r, dAng, rBar, 0.0145, -0.232, -0.042);
        const dRight = sdPolarBarTSL(r, dAng, rBar, 0.0145, 0.042, 0.232);
        const dB = select(isYang.greaterThan(0.5), dFull, min(dLeft, dRight));
        minDBar.assign(min(minDBar, dB));
      }
      const barCore = float(1.0).sub(smoothstep(-0.0012, 0.0032, minDBar));
      const dPos = max(minDBar, 0.0);
      hotCore.assign(max(hotCore, barCore));
      tightBloom.addAssign(exp(dPos.mul(-82.0)).mul(0.82));
      wideBloom.addAssign(exp(dPos.mul(-22.0)).mul(0.34));
    });

    // 4) Outer seal-glyph containment rings
    addRing(0.538, 0.0028, 0.95, 1.0, 0.55, 0.16);
    addRing(0.634, 0.0028, 0.95, 1.0, 0.55, 0.16);
    addRing(0.652, 0.0014, 0.52, 1.0, 0.55, 0.16);

    // 5) 28 Counter-spinning Ancient Daoist Seal Glyphs
    If(r.greaterThanEqual(0.542).and(r.lessThanEqual(0.630)), () => {
      const aS = ang.sub(uSpin.mul(0.10));
      const cellSpan = TAU.div(28.0);
      const wS = tslEuclidMod(aS, TAU);
      const cellId = floor(wS.div(cellSpan));
      const uLocal = tslEuclidMod(wS, cellSpan).div(cellSpan).mul(2.0).sub(1.0);
      const vLocal = r.sub(0.546).div(0.080).mul(2.0).sub(1.0);
      const a = abs(vec2(uLocal, vLocal));

      const h1 = fract(sin(cellId.mul(19.37).add(1.7)).mul(43758.5453));
      const h2 = fract(sin(cellId.mul(47.13).add(5.1)).mul(24634.6345));
      const dFrameBase = min(abs(a.x.sub(0.68)), abs(a.y.sub(0.66)));
      const gapTest = select(vLocal.greaterThan(0.0), abs(uLocal), abs(vLocal)).lessThan(0.16);
      const dFrame = select(gapTest.and(h1.greaterThan(0.35)), float(0.25), dFrameBase);
      const dStem = max(abs(uLocal.sub(select(h1.greaterThan(0.5), float(0.0), sign(h2.sub(0.5)).mul(0.22)))), a.y.sub(0.56));
      const yBar1 = select(h1.greaterThan(0.5), float(0.24), float(-0.24));
      const dBar1 = max(a.x.sub(0.52), abs(vLocal.sub(yBar1)));
      const dBar2 = max(abs(uLocal.add(sign(h1.sub(0.5)).mul(0.20))).sub(0.34), abs(vLocal));
      const dInnerHook = max(abs(a.x.sub(0.34)), abs(a.y.sub(0.32)));
      const dRaw = min(min(dFrame, dStem), min(dBar1, select(h2.greaterThan(0.42), dInnerHook, dBar2))).sub(0.068);
      const dGlyph = select(a.x.greaterThan(0.80).or(a.y.greaterThan(0.80)), float(1.0), dRaw);

      const glyphCore = float(1.0).sub(smoothstep(-0.02, 0.05, dGlyph));
      const glyphGlow = exp(max(dGlyph, 0.0).mul(-5.2)).mul(0.55);
      hotCore.assign(max(hotCore, glyphCore.mul(0.90)));
      tightBloom.addAssign(glyphGlow.mul(0.68).add(smoothstep(0.90, 0.98, abs(uLocal)).mul(0.22)));
      wideBloom.addAssign(glyphGlow.mul(0.18));
    });

    // 6) Swirling Outer Golden Qi Vortex Silk
    const logR = log(max(r, 0.08));
    const swirlSpin = uTime.mul(float(0.58).add(uResonance.mul(0.45)));
    const nA = tslFbm2(vec2(ang.mul(2.0).sub(logR.mul(3.6)).sub(swirlSpin), r.mul(3.8).sub(uTime.mul(0.24))));
    const nB = tslFbm2(vec2(ang.mul(3.0).sub(logR.mul(4.4)).sub(swirlSpin.mul(0.78)).add(2.1), r.mul(5.2).add(uTime.mul(0.18))));
    const armWaveA = sin(ang.mul(3.0).sub(logR.mul(6.8)).sub(swirlSpin.mul(1.35)).add(nA.mul(2.6))).mul(0.5).add(0.5);
    const armWaveB = sin(ang.mul(2.0).sub(logR.mul(5.2)).sub(swirlSpin.mul(0.95)).add(nB.mul(2.8)).add(1.7)).mul(0.5).add(0.5);
    const windSilk = pow(armWaveA, 3.2).mul(nA).mul(0.82).add(pow(armWaveB, 2.6).mul(nB).mul(0.64));
    const outerVortexEnv = smoothstep(0.32, 0.60, r).mul(float(1.0).sub(smoothstep(0.68, 0.990, r)));
    const mistRibbon = windSilk.mul(outerVortexEnv).mul(float(0.88).add(uResonance.mul(0.30)));

    const ambArg = r.sub(0.52).div(0.26);
    const discAmbientGlow = exp(ambArg.mul(ambArg).negate()).mul(0.24).add(float(1.0).sub(smoothstep(0.0, 0.72, r)).mul(0.09));
    const boost = float(1.0).add(uResonance.mul(0.22));
    const glowStrength = clamp(tightBloom.mul(0.72).add(wideBloom.mul(0.64)).add(discAmbientGlow).add(mistRibbon.mul(0.72)).mul(boost), 0.0, 1.35);

    const c0 = mix(warmAmber, champagne, clamp(tightBloom.mul(0.78).add(yangFill.mul(0.72)).add(mistRibbon.mul(0.55)), 0.0, 1.0));
    const c1 = mix(c0, ivoryCore, clamp(hotCore.mul(0.96).add(yangFill.mul(0.58)).add(pow(tightBloom, 2.2).mul(0.35)), 0.0, 1.0));
    const col = mix(c1, smokyYin.add(warmAmber.mul(0.32)), yinVeil.mul(0.36).mul(float(1.0).sub(clamp(hotCore.add(tightBloom), 0.0, 1.0))));

    const alphaGlyph = clamp(hotCore.mul(0.97).add(yangFill.mul(0.80)).add(glowStrength.mul(0.78)).add(yinVeil.mul(0.14)), 0.0, 0.98);
    const finalAlpha = alphaGlyph.mul(float(1.0).sub(smoothstep(0.84, 0.992, r)));
    finalAlpha.lessThan(0.004).discard();
    return vec4(col, finalAlpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });
  mat._uTime = 0.0;
  mat._uSpin = 0.0;
  mat._uResonance = 0.0;
  mat.customProgramCacheKey = () => 'song-taiji-bagua-portal-v1';
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = {
    uTime: _scalarRef(mat, '_uTime'),
    uSpin: _scalarRef(mat, '_uSpin'),
    uResonance: _scalarRef(mat, '_uResonance'),
  };
  return mat;
}

const sdCelestialNeedleTSL = (q, tipLen, tailLen, widthScale) => {
  const d = float(10.0).toVar();

  // Blade
  If(q.x.greaterThanEqual(0.06).and(q.x.lessThanEqual(tipLen.add(0.06))), () => {
    const u = clamp(q.x.sub(0.09).div(max(0.01, tipLen.sub(0.09))), 0.0, 1.0);
    const hw = widthScale.mul(
      select(
        u.lessThan(0.18),
        mix(0.016, 0.036, u.div(0.18)),
        pow(float(1.0).sub(u.sub(0.18).div(0.82)), 1.28).mul(0.036),
      ),
    );
    const dBlade = max(abs(q.y).sub(hw), max(float(0.09).sub(q.x), q.x.sub(tipLen))).toVar();
    const hollowU = float(1.0).sub(abs(q.x.sub(0.235).div(0.075)));
    If(hollowU.greaterThan(0.0), () => {
      const hollowW = hollowU.mul(widthScale).mul(0.017);
      dBlade.assign(max(dBlade, hollowW.sub(abs(q.y))));
    });
    d.assign(min(d, dBlade));
  });

  // Cloud wing guard
  const wq = vec2(q.x.sub(0.155), abs(q.y).sub(widthScale.mul(0.046)));
  const dWing = length(wq.mul(vec2(1.1, 1.8))).sub(widthScale.mul(0.014));
  d.assign(min(d, dWing));

  // Tail counterweight
  If(q.x.lessThanEqual(-0.06).and(q.x.greaterThanEqual(tailLen.negate().sub(0.05))), () => {
    const v = clamp(q.x.negate().sub(0.09).div(max(0.01, tailLen.sub(0.09))), 0.0, 1.0);
    const hwTail = widthScale.mul(float(0.014).add(sin(v.mul(3.14159265)).mul(0.024))).mul(float(1.0).sub(v.mul(0.55)));
    const dTail = max(abs(q.y).sub(hwTail), max(q.x.add(0.09), tailLen.negate().sub(q.x)));
    d.assign(min(d, dTail));
  });

  return d;
};

export function createEtherealAstrolabeTSLMaterial(ritualUniforms) {
  const { uTime, uIntensity, uNeedleMain, uNeedleSub, uHaloExpand } = ritualUniforms;

  const rot2 = (p, a) => {
    const c = cos(a);
    const s = sin(a);
    return vec2(p.x.mul(c).add(p.y.mul(s)), p.x.negate().mul(s).add(p.y.mul(c)));
  };

  const rgbaNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    r.greaterThanEqual(0.992).discard();
    const ang = atan(p.y, p.x);

    const ethMist = tslFbm2(p.mul(3.8).add(vec2(uTime.mul(0.32), uTime.mul(-0.25))));
    const ethPulse = float(0.72).add(ethMist.mul(0.28));

    const rOuterA = uHaloExpand.mul(0.625);
    const rOuterB = uHaloExpand.mul(0.735);
    const rOuterC = uHaloExpand.mul(0.775);
    const dRingA = abs(r.sub(rOuterA));
    const dRingB = abs(r.sub(rOuterB));
    const dRingC = abs(r.sub(rOuterC));
    const arcBreakA = float(0.55).add(sin(ang.mul(4.0).sub(uTime.mul(2.2)).add(ethMist.mul(2.5))).mul(0.45));
    const arcBreakB = float(0.60).add(cos(ang.mul(6.0).add(uTime.mul(1.7)).sub(ethMist.mul(2.2))).mul(0.40));

    const hotCore = exp(dRingA.mul(-115.0)).mul(0.90).mul(arcBreakA)
      .add(exp(dRingB.mul(-110.0)).mul(0.95).mul(arcBreakB))
      .add(exp(dRingC.mul(-135.0)).mul(0.48)).toVar();
    const haloGlow = exp(dRingA.mul(-26.0)).mul(0.46)
      .add(exp(dRingB.mul(-22.0)).mul(0.58))
      .add(exp(dRingC.mul(-18.0)).mul(0.30)).mul(ethPulse).toVar();

    If(r.greaterThan(rOuterA.sub(0.02)).and(r.lessThan(rOuterB.add(0.02))), () => {
      const tick72 = abs(sin(ang.add(uTime.mul(0.18)).mul(36.0)));
      const tickMask = float(1.0).sub(smoothstep(0.025, 0.085, tick72))
        .mul(smoothstep(rOuterA.add(0.006), rOuterA.add(0.022), r))
        .mul(float(1.0).sub(smoothstep(rOuterB.sub(0.022), rOuterB.sub(0.006), r)));
      hotCore.addAssign(tickMask.mul(0.74).mul(ethPulse));
      haloGlow.addAssign(tickMask.mul(0.44));

      const oct = abs(sin(ang.sub(uTime.mul(0.12)).mul(4.0)));
      const octFlare = float(1.0).sub(smoothstep(0.008, 0.042, oct)).mul(exp(abs(r.sub(rOuterA.add(rOuterB).mul(0.5))).mul(-34.0)));
      hotCore.addAssign(octFlare.mul(0.88));
      haloGlow.addAssign(octFlare.mul(0.68));
    });

    const bmArg = r.sub(uHaloExpand.mul(0.685)).div(0.095);
    haloGlow.addAssign(exp(bmArg.mul(bmArg).negate()).mul(ethMist).mul(0.54));

    const dHub = abs(r.sub(0.092));
    hotCore.addAssign(exp(dHub.mul(-120.0)).mul(0.85));
    haloGlow.addAssign(exp(dHub.mul(-28.0)).mul(0.45));

    const qMain = rot2(p, uNeedleMain);
    const dMain = sdCelestialNeedleTSL(qMain, uHaloExpand.mul(0.725), float(0.34), float(1.05));
    const mainCore = float(1.0).sub(smoothstep(-0.0015, 0.0045, dMain)).mul(float(0.70).add(ethMist.mul(0.30)));
    const mainAura = exp(max(dMain, 0.0).mul(-44.0)).mul(0.88).add(exp(max(dMain, 0.0).mul(-14.0)).mul(0.36));
    const spineSurge = float(0.65).add(sin(qMain.x.mul(16.0).sub(uTime.mul(8.5))).mul(0.35));
    hotCore.assign(max(hotCore, mainCore.mul(spineSurge)));
    haloGlow.addAssign(mainAura.mul(ethPulse));

    const qSub = rot2(p, uNeedleSub);
    const dSub = sdCelestialNeedleTSL(qSub, uHaloExpand.mul(0.495), float(0.21), float(0.78));
    const subCore = float(1.0).sub(smoothstep(-0.0015, 0.0045, dSub)).mul(float(0.60).add(ethMist.mul(0.40)));
    const subAura = exp(max(dSub, 0.0).mul(-50.0)).mul(0.66).add(exp(max(dSub, 0.0).mul(-16.0)).mul(0.24));
    hotCore.assign(max(hotCore, subCore.mul(0.90)));
    haloGlow.addAssign(subAura.mul(ethPulse));

    const c0 = mix(vec3(0.95, 0.66, 0.20), vec3(1.00, 0.86, 0.48), clamp(haloGlow.mul(0.75), 0.0, 1.0));
    const col = mix(c0, vec3(1.06, 1.02, 0.92), clamp(hotCore.mul(0.92), 0.0, 1.0));
    const alpha = clamp(hotCore.mul(0.82).add(haloGlow.mul(0.58)).mul(float(1.0).sub(smoothstep(0.88, 0.992, r))).mul(uIntensity), 0.0, 0.88);
    alpha.lessThan(0.004).discard();
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = ritualUniforms;
  return mat;
}

export function createEtherealLoongTSLMaterial(ritualUniforms, isEye = false) {
  const { uTime, uIntensity } = ritualUniforms;

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });

  if (isEye) {
    mat.colorNode = vec3(1.1, 1.05, 0.94);
    mat.opacityNode = clamp(uIntensity.mul(0.95), 0.0, 0.95);
  } else {
    const rgbaNode = Fn(() => {
      const vUv = uv();
      const ndv = abs(dot(normalize(normalView), normalize(positionView.negate())));
      const fresnel = pow(float(1.0).sub(ndv), 1.75);
      const innerMist = float(0.14).add(ndv.mul(0.18));

      const scUv = vec2(vUv.y.mul(28.0), vUv.x.mul(6.0));
      const row = floor(scUv.x);
      const cell = fract(vec2(scUv.x, scUv.y.add(tslEuclidMod(row, float(2.0)).mul(0.5)))).sub(0.5);
      const cellR = length(cell.mul(vec2(1.15, 0.92)));
      const scaleArc = float(1.0).sub(smoothstep(0.34, 0.46, cellR)).mul(smoothstep(0.18, 0.42, cellR));

      const qiWave = float(0.62).add(sin(vUv.y.mul(14.0).sub(uTime.mul(7.2))).mul(0.38));
      const mistFlow = tslNoise2(vec2(vUv.y.mul(9.0).sub(uTime.mul(2.4)), vUv.x.mul(4.0).add(uTime.mul(0.8))));
      const tailDissolve = float(1.0).sub(smoothstep(0.84, 1.0, vUv.y));

      const luminance = innerMist.mul(float(0.7).add(mistFlow.mul(0.5))).add(fresnel.mul(0.86)).add(scaleArc.mul(0.24).mul(qiWave)).mul(tailDissolve);
      const c0 = mix(vec3(0.96, 0.68, 0.20), vec3(1.00, 0.87, 0.52), clamp(qiWave.mul(0.65).add(mistFlow.mul(0.35)), 0.0, 1.0));
      const col = mix(c0, vec3(1.06, 1.02, 0.90), clamp(fresnel.mul(0.82).add(scaleArc.mul(0.30)), 0.0, 1.0));
      const alpha = clamp(luminance.mul(uIntensity).mul(0.78), 0.0, 0.82);
      alpha.lessThan(0.004).discard();
      return vec4(col, alpha);
    })();
    mat.colorNode = rgbaNode.rgb;
    mat.opacityNode = rgbaNode.a;
  }

  mat.uniforms = { uTime, uIntensity };
  return mat;
}

export function createRitualVortexTSLMaterial(ritualUniforms) {
  const { uTime, uIntensity } = ritualUniforms;
  const rgbaNode = Fn(() => {
    const vUv = uv();
    const vEnv = smoothstep(0.0, 0.22, vUv.y).mul(float(1.0).sub(smoothstep(0.18, 1.0, vUv.y)));
    const ndv = abs(dot(normalize(normalView), normalize(positionView.negate())));
    const frontMul = select(frontFacing, float(1.0), float(0.28));
    const softBody = pow(smoothstep(0.42, 1.0, ndv), 2.9).mul(frontMul);
    const spiralA = pow(sin(vUv.x.mul(18.84956).sub(vUv.y.mul(11.0)).add(uTime.mul(5.0))).mul(0.5).add(0.5), 4.2);
    const spiralB = pow(sin(vUv.x.mul(31.41593).add(vUv.y.mul(14.0)).sub(uTime.mul(4.0))).mul(0.5).add(0.5), 5.0);
    const pattern = spiralA.mul(0.62).add(spiralB.mul(0.46));
    const col = mix(vec3(0.98, 0.72, 0.24), vec3(1.04, 0.98, 0.84), clamp(spiralA.mul(0.72), 0.0, 1.0));
    const alpha = clamp(vEnv.mul(softBody).mul(float(0.08).add(pattern.mul(0.36))).mul(uIntensity), 0.0, 0.64);
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = ritualUniforms;
  return mat;
}

export function createRitualSilkTSLMaterial(ritualUniforms) {
  const { uTime, uIntensity } = ritualUniforms;
  const rgbaNode = Fn(() => {
    const vUv = uv();
    const ndv = abs(dot(normalize(normalView), normalize(positionView.negate())));
    const grazeFade = smoothstep(0.16, 0.62, ndv);
    const crossFeather = pow(max(0.0, sin(vUv.x.mul(3.14159265))), 3.0);
    const tipFade = smoothstep(0.0, 0.18, vUv.y).mul(float(1.0).sub(smoothstep(0.72, 1.0, vUv.y)));
    const comet = pow(fract(vUv.y.mul(2.0).sub(uTime.mul(1.35))), 2.8);
    const col = mix(vec3(0.98, 0.74, 0.26), vec3(1.04, 0.98, 0.82), comet.mul(0.78));
    const alpha = clamp(grazeFade.mul(crossFeather).mul(tipFade).mul(float(0.10).add(comet.mul(0.32))).mul(uIntensity), 0.0, 0.42);
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = ritualUniforms;
  return mat;
}

export function createRitualWaveTSLMaterial(ritualUniforms) {
  const { uWaveOpacity } = ritualUniforms;
  const rgbaNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    r.greaterThan(0.99).or(r.lessThan(0.16)).discard();
    const ang = atan(p.y, p.x);
    const outerLine = exp(abs(r.sub(0.88)).mul(-65.0));
    const midLine = exp(abs(r.sub(0.70)).mul(-75.0)).mul(0.68);
    const lotusPetal = float(0.79).add(cos(ang.mul(16.0)).mul(0.042));
    const petalLine = exp(abs(r.sub(lotusPetal)).mul(-68.0)).mul(0.70);
    const mist = smoothstep(0.50, 0.86, r).mul(float(1.0).sub(smoothstep(0.84, 0.99, r))).mul(0.24);
    const strength = max(max(outerLine, midLine), petalLine).add(mist);
    const col = mix(vec3(0.98, 0.76, 0.28), vec3(1.04, 0.99, 0.88), outerLine);
    return vec4(col, clamp(strength.mul(uWaveOpacity), 0.0, 0.72));
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = ritualUniforms;
  return mat;
}

// ----------------------------------------------------------------------------
// 5. 东方国风「御剑流风护体气纱 & 破空云气微弧」(Native WebGPU TSL)
//    - 彻底告别科幻气泡罩/尖锥蛋壳/atan接缝/霓虹靶环的诡异感！
//    - 常速低空巡游完全隐匿（清爽观景不遮人物）；
//    - 疾飞破空 (Shift) 或九天高空 (>125m) 时，身周仅凝结 3D 无缝螺旋流云轻纱与极淡破风烟痕，
//      以宋画石青玉白/暖云浅金 NormalBlending 柔雾渲染，边缘若隐若现、空灵写意！
// ----------------------------------------------------------------------------

export function createProtectiveQiShieldTSLMaterial() {
  const uTime = uniform(0.0);
  const uSpeedTier = uniform(0.0);   // 0=无, 0.4=疾飞轻纱, 1.0=九天极速破风流云
  const uAltFactor = uniform(0.0);   // 0=青碧烟纱, 0.5=太清云白, 1.0=九天淡金
  const uOpacity = uniform(0.0);
  const uFirstPerson = uniform(0.0);

  const vLocal = varying(positionGeometry, 'vQiLocal');

  // 贴身流线型御风气纱：无夸张 3.6m 导弹尖锥、无封闭蛋壳感，仅沿剑身与双肩轻盈向后曳出风纱！
  const posNode = Fn(() => {
    const p = positionGeometry;
    const zNorm = p.z; // -1 = 前缘迎风, +1 = 后方飘散
    const bowFactor = clamp(zNorm.negate(), 0.0, 1.0);
    const tailFactor = clamp(zNorm, 0.0, 1.0);
    const sleek = smoothstep(0.15, 1.0, uSpeedTier);

    const radialTaper = float(1.0)
      .sub(pow(max(0.0001, bowFactor), 1.55).mul(mix(0.32, 0.48, sleek)))
      .add(pow(max(0.0001, tailFactor), 1.65).mul(mix(0.14, 0.28, sleek)));
    const sway = sin(uTime.mul(4.2).sub(zNorm.mul(4.6))).mul(0.022).mul(float(0.35).add(sleek));
    const rx = mix(0.76, 0.84, sleek).mul(radialTaper).add(sway);
    const ry = mix(0.96, 1.06, sleek).mul(radialTaper).sub(sway.mul(0.6));
    const rzFwd = mix(1.18, 1.78, sleek);
    const rzBack = mix(1.12, 1.85, sleek);
    const zPos = mix(zNorm.mul(rzBack), zNorm.mul(rzFwd), smoothstep(-0.12, 0.12, zNorm.negate()));

    return vec3(p.x.mul(rx), p.y.mul(ry), zPos);
  })();

  const rgbaNode = Fn(() => {
    const p = vLocal;
    const zNorm = p.z;

    // 仅在掠射轮廓处显现轻盈气纱，人物正面与背影核心彻底通透绝不遮挡衣袂！
    const nLen = max(length(normalView), 1e-4);
    const vLen = max(length(positionView), 1e-4);
    const ndv = clamp(abs(dot(normalView.div(nLen), positionView.negate().div(vLen))), 0.0, 1.0);
    const rimFeather = pow(max(0.0001, float(1.0).sub(ndv)), mix(3.3, 2.6, uSpeedTier));

    // 两端全柔化羽化：前缘消去极点亮点，后缘收于身侧赤道前 (zNorm<=0.14) 成纯单层敞口抛物风纱，
    // 任意视角光线至多相交一次，彻底杜绝双层叠影与背面剔除断层！
    const noseSoft = smoothstep(-0.98, -0.52, zNorm);
    const tailFade = float(1.0).sub(smoothstep(-0.22, 0.14, zNorm));
    const envelope = noseSoft.mul(tailFade);

    // 100% 连续无接缝 3D 螺旋流云丝纹（彻底弃用 atan 极坐标，数学零接缝、零极点扭曲！）
    const flowSpeed = float(2.2).add(uSpeedTier.mul(5.2));
    const twist = zNorm.mul(mix(1.2, 2.4, uSpeedTier)).sub(uTime.mul(0.95));
    const ct = cos(twist);
    const st = sin(twist);
    const sx = p.x.mul(ct).sub(p.y.mul(st));
    const sy = p.x.mul(st).add(p.y.mul(ct));
    const flowZ = zNorm.mul(2.6).sub(uTime.mul(flowSpeed));

    const cloudA = tslNoise3(vec3(sx.mul(2.3), sy.mul(2.3), flowZ));
    const cloudB = tslNoise3(vec3(sx.mul(5.1).add(4.3), sy.mul(5.1).sub(2.7), flowZ.mul(1.75)));
    const silkWisps = smoothstep(0.42, 0.86, cloudA.mul(0.58).add(cloudB.mul(0.42)));
    const fineThreads = smoothstep(0.56, 0.92, cloudB).mul(0.65);
    const wispDensity = silkWisps.mul(0.75).add(fineThreads);

    // 宋画青绿烟岚与九天淡金云色（克制清雅，绝无荧光青蓝科幻感！）
    const jadeMist = vec3(0.74, 0.89, 0.85);
    const cloudWhite = vec3(0.89, 0.94, 0.93);
    const nineHeavenGold = vec3(0.96, 0.88, 0.70);
    const baseCol = mix(jadeMist, cloudWhite, smoothstep(0.0, 0.58, uAltFactor));
    const altCol = mix(baseCol, nineHeavenGold, smoothstep(0.50, 1.0, uAltFactor));
    const col = mix(altCol, vec3(0.98, 0.98, 0.96), clamp(fineThreads.mul(0.75).add(rimFeather.mul(0.25)), 0.0, 1.0));

    // 第一人称进一步清空视野中央，仅留四周掠风轻丝
    const fpFade = mix(float(1.0), smoothstep(0.32, 0.85, float(1.0).sub(ndv)).mul(0.52), uFirstPerson);
    // 丝缕为主 + 极淡轮廓流烟，单层通透（上限 0.30），绝不成实心泡罩！
    const body = wispDensity.mul(float(0.32).add(rimFeather.mul(0.95))).add(rimFeather.mul(0.16));
    const alpha = clamp(body.mul(envelope).mul(uOpacity).mul(fpFade), 0.0, 0.30);
    alpha.lessThan(0.005).discard();
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    fog: true,
  });
  mat.positionNode = posNode;
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = { uTime, uSpeedTier, uAltFactor, uOpacity, uFirstPerson };
  return mat;
}

export function createQiShockRingTSLMaterial() {
  const uTime = materialReference('_uTime', 'float');
  const uAltFactor = materialReference('_uAltFactor', 'float');
  const uOpacity = materialReference('_uOpacity', 'float');

  const rgbaNode = Fn(() => {
    const p = uv().mul(2.0).sub(1.0);
    const r = length(p);
    r.greaterThan(0.98).or(r.lessThan(0.46)).discard();
    // 使用笛卡尔单位圆向量采样无接缝云纹，杜绝 atan 断缝与硬质同心激光环！
    const dir = p.div(max(r, 1e-4));
    const n1 = tslNoise2(vec2(dir.x.mul(2.8).add(uTime.mul(0.8)), dir.y.mul(2.8).sub(uTime.mul(0.6))));
    const n2 = tslNoise2(vec2(dir.x.mul(6.2).sub(uTime.mul(1.4)), dir.y.mul(6.2).add(uTime.mul(1.1))));
    const brokenMist = smoothstep(0.34, 0.84, n1.mul(0.62).add(n2.mul(0.38)));

    const softArc = exp(abs(r.sub(0.76)).mul(-14.0));
    const radialFade = smoothstep(0.46, 0.64, r).mul(float(1.0).sub(smoothstep(0.84, 0.98, r)));

    const lowCol = vec3(0.78, 0.91, 0.88);
    const midCol = vec3(0.91, 0.95, 0.95);
    const highCol = vec3(0.97, 0.90, 0.74);
    const col = mix(mix(lowCol, midCol, smoothstep(0.0, 0.55, uAltFactor)), highCol, smoothstep(0.50, 1.0, uAltFactor));
    const alpha = clamp(softArc.mul(radialFade).mul(brokenMist).mul(uOpacity), 0.0, 0.24);
    alpha.lessThan(0.005).discard();
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    fog: true,
  });
  mat._uTime = 0.0;
  mat._uAltFactor = 0.0;
  mat._uOpacity = 0.0;
  mat.customProgramCacheKey = () => 'song-qi-shock-ring-v1';
  mat.colorNode = rgbaNode.rgb;
  mat.opacityNode = rgbaNode.a;
  mat.uniforms = {
    uTime: _scalarRef(mat, '_uTime'),
    uAltFactor: _scalarRef(mat, '_uAltFactor'),
    uOpacity: _scalarRef(mat, '_uOpacity'),
  };
  return mat;
}
