import * as THREE from 'three/webgpu';
import {
  Fn,
  float,
  vec2,
  vec3,
  renderGroup,
  uniform,
  attribute,
  varying,
  sin,
  cos,
  abs,
  length,
  normalize,
  cross,
  smoothstep,
  clamp,
  select,
  positionGeometry,
  cameraPosition,
} from 'three/tsl';
import { tslEuclidMod } from './tsl/material-base.js';

// ============================================================================
// 全局物理风场与气象联动引擎（Three.js r188dev WebGPU + 原生 TSL Uniform！）
// 同时驱动《千里江山》主画卷 与 《京都汴梁》皇都：
// 1. 植物（垂柳、古松、翠竹、桃花林与飘瓣、芳甸草花、滨水芦苇、莲荷）迎风倾伏与阵风草浪
// 2. 帆船与巨型宋代宝船（布帆鼓风饱满度、帆缘颤动、侧风横倾、顺风加速、风浪摇曳）
// 3. 江河湖水（顺风浪涌波高、浪尖白沫、雨打水面同心圆涟漪）
// 4. 城门大纛旌旗酒幌、高空流云流速，以及大风天可见「长风流线」与斜织雨幕！
// ============================================================================

// Relative force shared by water, vegetation, fabric and both towns.
export const WIND_BY_SKY=Object.freeze({
  clear:.098, windy:.634, mist:.082, cloud:.072, snow:.121,
  'localized-light':.226, 'localized-heavy':.419,
  'global-light':.246, 'global-heavy':.558,
});

export const GLOBAL_WIND_UNIFORMS = {
  uWindTime: uniform(0.0),
  uWindStrength: uniform(WIND_BY_SKY.clear),
  uWindDir: uniform(new THREE.Vector2(0.84, 0.54).normalize()),
  uWindGust: uniform(.125),
  uRainIntensity: uniform(0.0),
};

// All leaves, awnings and sails in a pass share one wind sample.
// Upload the field with the view, rather than per material or object.
for(const node of Object.values(GLOBAL_WIND_UNIFORMS))node.setGroup(renderGroup);

const windState = {
  clock: 0,
  baseStrength: WIND_BY_SKY.clear,
  strength: WIND_BY_SKY.clear,
  gust: .125,
  angle: 0.57,
  dirX: Math.cos(0.57),
  dirZ: Math.sin(0.57),
  rain: 0.0,
  beaufort: 1,
  beaufortLabel: '轻风 1 级',
};

function computeBeaufort(strength) {
  if (strength < 0.16) return [1, '轻风 1 级'];
  if (strength < 0.30) return [2, '微风 2 级'];
  if (strength < 0.44) return [3, '和风 3 级'];
  if (strength < 0.60) return [4, '清风 4 级'];
  if (strength < 0.76) return [5, '劲风 5 级'];
  if (strength < 0.92) return [6, '长风 6 级'];
  if (strength < 1.08) return [7, '疾风 7 级'];
  return [8, '狂风 8 级'];
}

export function getGlobalWindState() {
  return windState;
}

/**
 * 写实炊烟与香火时段曲线：仅在三餐生火做饭时段（早 05:45-08:30 / 午 11:00-13:15 / 晚 16:45-19:15）袅袅升烟，
 * 非饭点自动熄灶止烟；酒肆夜市延至亥初 (21:45)；大雨时室外炊烟自然受压减弱。
 */
export function computeCookingSmokeFactor(hour = 12, { kind = 'hearth', rain = 0 } = {}) {
  const h = Number.isFinite(hour) ? (((hour % 24) + 24) % 24) : 12;
  const band = (a0, a1, b0, b1) => {
    if (h <= a0 || h >= b1) return 0;
    const rise = THREE.MathUtils.smoothstep(h, a0, a1);
    const fall = 1 - THREE.MathUtils.smoothstep(h, b0, b1);
    return rise * fall;
  };
  let base = 0;
  if (kind === 'tavern') {
    // 市井酒楼、食肆与夜市：三餐正灶 + 傍晚至夜市 (16:45-21:45)
    base = Math.max(
      band(5.85, 6.45, 8.0, 8.65) * 0.82,
      band(10.85, 11.45, 12.95, 13.60) * 1.0,
      band(16.65, 17.25, 21.15, 21.95) * 1.0,
    );
  } else if (kind === 'incense') {
    // 佛寺、道观与教坊司铜鼎檀香：日间香客朝拜时段 (05:30-21:30)，深夜息炉
    base = band(5.4, 6.2, 20.6, 21.6) * 0.92;
  } else if (kind === 'dye') {
    // 西市大染坊煮染工坊蒸汽：白昼作坊开工时段 (06:30-18:00)
    base = band(6.4, 7.1, 17.2, 18.1) * 0.95;
  } else {
    // 乡野村落与坊间民居炊烟：仅早、午、晚三餐做饭时升起袅袅炊烟！
    base = Math.max(
      band(5.75, 6.35, 7.85, 8.50) * 0.92,
      band(11.00, 11.50, 12.65, 13.25) * 1.0,
      band(16.75, 17.30, 18.60, 19.25) * 1.0,
    );
  }
  const rainVal = Number.isFinite(rain) ? THREE.MathUtils.clamp(rain, 0, 1) : 0;
  const rainAtten = Math.max(0.18, 1 - rainVal * 0.72);
  return THREE.MathUtils.clamp(base * rainAtten, 0, 1);
}

export function updateGlobalWind(dt, {
  targetStrength = WIND_BY_SKY.clear,
  rainIntensity = 0.0,
  angleBias = null,
  immediate = false,
} = {}) {
  const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
  windState.clock += step;

  const target = THREE.MathUtils.clamp(targetStrength, 0.05, 1.35);
  const rainTarget = THREE.MathUtils.clamp(rainIntensity, 0.0, 1.0);
  const blend = immediate ? 1.0 : (1 - Math.exp(-step * 1.4));

  windState.baseStrength = THREE.MathUtils.lerp(windState.baseStrength, target, blend);
  windState.rain = THREE.MathUtils.lerp(windState.rain, rainTarget, blend);

  const targetAngle = angleBias !== null
    ? angleBias + Math.sin(windState.clock * 0.065) * 0.24
    : 0.56 + Math.sin(windState.clock * 0.042) * 0.34 + Math.cos(windState.clock * 0.019) * 0.22;
  windState.angle = immediate
    ? targetAngle
    : THREE.MathUtils.lerp(windState.angle, targetAngle, 1 - Math.exp(-step * 0.55));

  // A passing gust should lift the edge of a sleeve. Keep both the pulse
  // and velocity proportional to the breeze, even while changing weather.
  const t=windState.clock,air=windState.baseStrength;
  const wave=.47+.29*Math.sin(t*.386)+.15*Math.sin(t*.931+1.7)+.09*Math.cos(t*.17);
  windState.gust=THREE.MathUtils.clamp(wave*(.166+.94*air),0,1);
  const gustBoost=(wave-.47)*air*(.209+.109*air);
  windState.strength=THREE.MathUtils.clamp(air+gustBoost,.033,1.42);
  windState.dirX = Math.cos(windState.angle);
  windState.dirZ = Math.sin(windState.angle);

  GLOBAL_WIND_UNIFORMS.uWindTime.value += step * (0.54 + windState.strength * 1.397);
  GLOBAL_WIND_UNIFORMS.uWindStrength.value = windState.strength;
  GLOBAL_WIND_UNIFORMS.uWindDir.value.set(windState.dirX, windState.dirZ);
  GLOBAL_WIND_UNIFORMS.uWindGust.value = windState.gust;
  GLOBAL_WIND_UNIFORMS.uRainIntensity.value = windState.rain;

  const [bf, bfLabel] = computeBeaufort(windState.baseStrength);
  windState.beaufort = bf;
  windState.beaufortLabel = bfLabel;
  return windState;
}

// ============================================================================
// 大风天可见「长风丝缕流线」（原生 TSL 顶点循环包裹 + 柔光半透明）
// ============================================================================
export function createWindGustRibbons(parent, { count = 54, span = 120, heightSpan = 56 } = {}) {
  let s = 42091;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const SEGS = 5;
  const vertsPerRibbon = (SEGS + 1) * 2;
  const positions = new Float32Array(count * vertsPerRibbon * 3);
  const ribbonUv = new Float32Array(count * vertsPerRibbon * 2);
  const seeds = new Float32Array(count * vertsPerRibbon * 3);
  const indices = [];

  for (let i = 0; i < count; i++) {
    const ox = (rand() - 0.5) * span;
    const oy = (rand() - 0.5) * heightSpan;
    const oz = (rand() - 0.5) * span;
    const phase = rand() * Math.PI * 2;
    const speedMul = 0.78 + rand() * 0.52;
    const len = 5.5 + rand() * 7.5;
    const base = i * vertsPerRibbon;

    for (let k = 0; k <= SEGS; k++) {
      const u = k / SEGS;
      for (let side = 0; side < 2; side++) {
        const vi = base + k * 2 + side;
        positions[vi * 3] = ox;
        positions[vi * 3 + 1] = oy;
        positions[vi * 3 + 2] = oz;
        ribbonUv[vi * 2] = u;
        ribbonUv[vi * 2 + 1] = side === 0 ? -1 : 1;
        seeds[vi * 3] = phase;
        seeds[vi * 3 + 1] = speedMul;
        seeds[vi * 3 + 2] = len;
      }
      if (k < SEGS) {
        const a = base + k * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aRibbonUv', new THREE.BufferAttribute(ribbonUv, 2));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  geo.setIndex(indices);

  const uTime = uniform(0.0);
  const uFocus = uniform(new THREE.Vector3());
  const uSpan = uniform(new THREE.Vector3(span, heightSpan, span));
  const uWindStrength = GLOBAL_WIND_UNIFORMS.uWindStrength;
  const uWindDir = GLOBAL_WIND_UNIFORMS.uWindDir;

  const aRibbonUv = attribute('aRibbonUv', 'vec2');
  const aSeed = attribute('aSeed', 'vec3');

  const computeVertex = Fn(() => {
    const vis = smoothstep(.525, .829, uWindStrength);
    const dir = normalize(uWindDir);
    const speed = float(10.0).add(uWindStrength.mul(20.0)).mul(aSeed.y);
    const p = vec3(
      positionGeometry.x.add(dir.x.mul(uTime).mul(speed)),
      positionGeometry.y.add(sin(uTime.mul(1.4).add(aSeed.x)).mul(1.4)),
      positionGeometry.z.add(dir.y.mul(uTime).mul(speed)),
    );

    const wrapped = tslEuclidMod(p.sub(uFocus).add(uSpan.mul(0.5)), uSpan).sub(uSpan.mul(0.5));
    const baseWorld = uFocus.add(wrapped);

    const u = aRibbonUv.x;
    const ribbonLen = aSeed.z.mul(float(0.75).add(uWindStrength.mul(0.55)));
    const curlY = sin(u.mul(4.2).sub(uTime.mul(4.5)).add(aSeed.x)).mul(float(0.28).add(u.mul(0.25)));
    const curlSide = cos(u.mul(3.1).add(aSeed.x)).mul(0.22);
    const perp = vec2(dir.y.negate(), dir.x);

    const spine = baseWorld
      .add(vec3(dir.x, 0.0, dir.y).mul(u.sub(0.5).mul(ribbonLen)))
      .add(vec3(perp.x.mul(curlSide), curlY, perp.y.mul(curlSide)));

    const toCam = normalize(cameraPosition.sub(spine).add(vec3(0.0, 0.0001, 0.0)));
    const tangent = normalize(vec3(dir.x, 0.05, dir.y));
    const ribbonSide = normalize(cross(tangent, toCam).add(vec3(0.0001, 0.0, 0.0)));
    const width = float(.027).add(sin(u.mul(Math.PI)).mul(.034)).mul(float(0.85).add(uWindStrength.mul(0.35))).mul(vis);

    const finalPos = select(vis.greaterThan(0.005), spine.add(ribbonSide.mul(aRibbonUv.y.mul(width))), uFocus);
    return finalPos;
  });

  const computeAlpha = Fn(() => {
    const vis = smoothstep(.525, .829, uWindStrength);
    const dir = normalize(uWindDir);
    const speed = float(10.0).add(uWindStrength.mul(20.0)).mul(aSeed.y);
    const p = vec3(
      positionGeometry.x.add(dir.x.mul(uTime).mul(speed)),
      positionGeometry.y.add(sin(uTime.mul(1.4).add(aSeed.x)).mul(1.4)),
      positionGeometry.z.add(dir.y.mul(uTime).mul(speed)),
    );
    const wrapped = tslEuclidMod(p.sub(uFocus).add(uSpan.mul(0.5)), uSpan).sub(uSpan.mul(0.5));
    const baseWorld = uFocus.add(wrapped);
    const dist = length(wrapped.xz);
    const radialFade = float(1.0).sub(smoothstep(uSpan.x.mul(0.32), uSpan.x.mul(0.49), dist));
    const nearFade = smoothstep(2.0, 6.5, length(cameraPosition.sub(baseWorld)));
    const pulse = float(0.55).add(sin(uTime.mul(1.8).add(aSeed.x.mul(2.3))).mul(0.45));
    return vis.mul(radialFade).mul(nearFade).mul(pulse).mul(.139);
  });

  const vRuv = varying(aRibbonUv, 'vWindRuv');
  const vAlpha = varying(computeAlpha(), 'vWindAlpha');

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  mat.positionNode = computeVertex();
  mat.colorNode = vec3(0.92, 0.96, 0.94);
  mat.opacityNode = Fn(() => {
    const along = sin(clamp(vRuv.x, 0.0, 1.0).mul(Math.PI));
    const across = float(1.0).sub(abs(vRuv.y));
    const a = vAlpha.mul(along).mul(across);
    a.lessThan(0.002).discard();
    return a;
  })();
  mat.uniforms = { uTime, uFocus, uWindStrength, uWindDir, uSpan };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'weather-wind-gust-ribbons';
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.visible = false;
  parent.add(mesh);

  return {
    mesh,
    update(time, focusPos) {
      const sVal = GLOBAL_WIND_UNIFORMS.uWindStrength.value;
      mesh.visible = sVal > .525;
      if (!mesh.visible) return;
      uTime.value = time;
      if (Array.isArray(focusPos)) uFocus.value.set(focusPos[0], focusPos[1], focusPos[2]);
      else if (focusPos) uFocus.value.copy(focusPos);
    },
  };
}
