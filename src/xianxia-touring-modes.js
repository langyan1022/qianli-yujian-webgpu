import {roomForTwo} from './companion-affection.js';
import * as THREE from 'three/webgpu';
import { SONG_METRICS } from './song-metrics.js';
import {
  Fn,
  float,
  vec2,
  vec3,
  vec4,
  uniform,
  uv,
  sin,
  cos,
  atan,
  abs,
  exp,
  pow,
  max,
  clamp,
  mix,
  smoothstep,
  length,
} from 'three/tsl';
import { createBoat, createBoatMaterials } from './boat.js';
import { hitsWalkablePlinthWall } from './song-architecture-kit.js';
import { getGlobalWindState } from './wind-field.js';
import { deckTop, deckSoffit } from './world/trail-deck.js';
import {STANDING_CLEARANCE,headLimit,clipBoom,garmentSpace,landingBesideActors} from './world/hero-clearance.js';
import { tslNoise2 } from './tsl/material-base.js';
import { loadRealSongHumanPack, loadRealSongCarriagePack, createSongCarriagePBRMaterial } from './instanced-morph-pipeline.js';
import { loadRiverHorses } from './world/stable-horses.js';
import { mountPlayerTeam } from './world/player-coach.js';
import { coachNose, coachRoad } from './world/coach-road.js';
import { precompileObjectAsync } from './tsl/webgpu-core.js';

// ============================================================================
// 仙侠三态游览引擎（御剑飞行 / 落地漫步 + 踏水凌波 / 泛舟游江）
// 适用于《千里江山》大世界与《京都汴梁》皇都大城，100% WebGPU 原生 TSL 兼容！
// 核心特性：
//  1. 步入水面自动催动「踏水凌波」：柔和青玉莲华水纹 TSL 着色器 + 步步生莲多层水波 +
//     流风双丝水雾尾带 + 飞溅水珠 + 实时驱动江河着色器凯尔文分波尾迹！
//  2. 「泛舟游江」(B 键) 召唤实心水密底舱宋式青篷仙舟（绝不漏水见底！），配 TSL 船艏破浪
//     白沫领、动态水花飞沫与实时江河凯尔文 V 字水波，严格限航水域绝不搁浅！
//  3. 陡崖防穿模 + 桥梁顺坡上下 + 收剑入鞘（徒步/泛舟时隐去脚下巨剑，重返御剑瞬即召出）！
// ============================================================================

const RIPPLE_COUNT = 12;
const RIBBON_SAMPLES = 26;
const SPRAY_COUNT = 48;

/**
 * 柔和国风青玉莲华水纹 TSL 灵印（彻底取代生硬多边形圆环/方片！）
 */
function buildTSLLotusWaterSeal() {
  const uTime = uniform(0.0);
  const uSpeed = uniform(0.0);
  const uNight = uniform(0.0);
  const uOpacity = uniform(0.0);

  const colorNode = Fn(() => {
    const p = uv().sub(0.5).mul(2.0); // [-1, 1]
    const r = length(p);
    const theta = atan(p.y, p.x);

    // 1) 八瓣写意柔边水墨青玉莲华（双层错瓣，柔和羽化绝无生硬折角！）
    const rot1 = theta.add(uTime.mul(0.45));
    const rot2 = theta.sub(uTime.mul(0.32)).add(0.3927);
    const petalWave1 = cos(rot1.mul(4.0));
    const petalShape1 = abs(petalWave1);
    const petalTip1 = float(0.28).add(pow(petalShape1, 1.35).mul(0.50));
    const petal1 = smoothstep(0.14, 0.24, r)
      .mul(float(1.0).sub(smoothstep(petalTip1.sub(0.14), petalTip1.add(0.04), r)))
      .mul(smoothstep(0.08, 0.55, petalShape1));

    const petalWave2 = cos(rot2.mul(4.0));
    const petalShape2 = abs(petalWave2);
    const petalTip2 = float(0.22).add(pow(petalShape2, 1.5).mul(0.42));
    const petal2 = smoothstep(0.10, 0.20, r)
      .mul(float(1.0).sub(smoothstep(petalTip2.sub(0.12), petalTip2.add(0.04), r)))
      .mul(smoothstep(0.12, 0.62, petalShape2))
      .mul(0.68);

    // 2) 柔美莲瓣描边灵丝 + 中心微光水晕 + 外圈扩散细水波纹
    const edgeGlow = exp(abs(r.sub(petalTip1)).mul(-24.0)).mul(smoothstep(0.25, 0.85, petalShape1)).mul(0.75);
    const coreMist = exp(r.mul(r).mul(-5.8)).mul(0.42);
    const innerFilament = exp(abs(r.sub(0.30)).mul(-28.0)).mul(float(0.55).add(sin(theta.mul(8.0).sub(uTime.mul(2.4))).mul(0.35)));
    const outerRipple = sin(r.mul(26.0).sub(uTime.mul(5.8)))
      .mul(0.5).add(0.5)
      .mul(smoothstep(0.36, 0.58, r))
      .mul(float(1.0).sub(smoothstep(0.70, 0.96, r)))
      .mul(0.44);

    // 柔和径向羽化，确保外缘 alpha 严归 0（绝无方形边界！）
    const radialFade = float(1.0).sub(smoothstep(0.72, 0.98, r));
    const caustic = tslNoise2(p.mul(3.8).add(vec2(uTime.mul(0.6), uTime.mul(-0.45)))).mul(0.28).add(0.72);
    const speedGlow = clamp(uSpeed.div(14.0), 0.0, 1.0);

    const jadeCol = vec3(0.42, 0.92, 0.80);
    const mistCol = vec3(0.84, 0.98, 0.95);
    const goldCol = vec3(0.96, 0.86, 0.58);

    const col = jadeCol.mul(petal1.mul(0.58).add(petal2.mul(0.42)).add(coreMist))
      .add(mistCol.mul(outerRipple.add(edgeGlow.mul(0.75))))
      .add(goldCol.mul(innerFilament.mul(0.68).add(edgeGlow.mul(0.28))))
      .mul(caustic)
      .mul(float(0.88).add(uNight.mul(0.34)).add(speedGlow.mul(0.22)));

    const alphaRaw = petal1.mul(0.36)
      .add(petal2.mul(0.22))
      .add(edgeGlow.mul(0.48))
      .add(innerFilament.mul(0.42))
      .add(coreMist.mul(0.26))
      .add(outerRipple.mul(0.38));
    const alpha = clamp(alphaRaw.mul(radialFade).mul(uOpacity), 0.0, 0.78);

    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: true,
  });
  mat.name = 'xianxia-lotus-water-seal';
  mat.colorNode = colorNode.rgb;
  mat.opacityNode = colorNode.a;

  const geo = new THREE.PlaneGeometry(2.55, 2.55);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'xianxia-waterwalk-aura';
  mesh.renderOrder = 3;
  mesh.visible = false;
  mesh.frustumCulled = false;

  return {
    group: mesh,
    uniforms: { uTime, uSpeed, uNight, uOpacity },
  };
}

/**
 * 柔和多波峰 TSL 同心水波涟漪池（彻底取代僵硬白色圆环甜甜圈！）
 */
function buildTSLWaterRipplePool(scene) {
  const geo = new THREE.PlaneGeometry(2.8, 2.8);
  geo.rotateX(-Math.PI / 2);
  const pool = [];

  for (let i = 0; i < RIPPLE_COUNT; i++) {
    const uProgress = uniform(0.0);
    const uAlpha = uniform(0.0);
    const uTintMix = uniform(0.0); // 0 = 踏水青玉水花, 1 = 船行雪白水波

    const colorNode = Fn(() => {
      const p = uv().sub(0.5).mul(2.0);
      const r = length(p);
      const prog = uProgress;
      // 主波峰与次级尾波随生命期由内向外平滑舒展
      const frontR = float(0.18).add(prog.mul(0.68));
      const d1 = abs(r.sub(frontR));
      const ring1 = exp(d1.mul(d1).mul(-145.0));
      const frontR2 = max(0.05, frontR.sub(0.15));
      const d2 = abs(r.sub(frontR2));
      const ring2 = exp(d2.mul(d2).mul(-175.0)).mul(0.58);
      const frontR3 = max(0.02, frontR.sub(0.28));
      const d3 = abs(r.sub(frontR3));
      const ring3 = exp(d3.mul(d3).mul(-210.0)).mul(0.28);

      const breakNoise = tslNoise2(p.mul(5.5).add(vec2(prog.mul(2.4), prog.mul(-1.7)))).mul(0.36).add(0.64);
      const edgeMask = float(1.0).sub(smoothstep(0.76, 0.99, r)).mul(smoothstep(0.03, 0.14, r));
      const wave = ring1.add(ring2).add(ring3).mul(breakNoise).mul(edgeMask);

      const jadeTint = vec3(0.74, 0.98, 0.93);
      const foamTint = vec3(0.92, 0.98, 0.98);
      const col = mix(jadeTint, foamTint, uTintMix);
      return vec4(col, clamp(wave.mul(uAlpha), 0.0, 0.85));
    })();

    const mat = new THREE.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    mat.colorNode = colorNode.rgb;
    mat.opacityNode = colorNode.a;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `xianxia-step-ripple-${i}`;
    mesh.renderOrder = 3;
    mesh.visible = false;
    mesh.frustumCulled = false;
    scene.add(mesh);
    pool.push({
      mesh,
      uProgress,
      uAlpha,
      uTintMix,
      age: 99,
      maxAge: 1.35,
      baseScale: 1.0,
      growScale: 2.2,
      peakOpacity: 0.55,
    });
  }
  return pool;
}

/**
 * 踏水凌波双足拖曳「青玉流雾轻功水气丝带」（实时曲线历史追踪，绝非生硬平板！）
 */
function buildWaterGlideRibbons(scene) {
  const maxVerts = (RIBBON_SAMPLES - 1) * 6 * 2;
  const positions = new Float32Array(maxVerts * 3);
  const uvs = new Float32Array(maxVerts * 2);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const uvAttr = new THREE.BufferAttribute(uvs, 2);
  uvAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', uvAttr);
  geo.setDrawRange(0, 0);

  const uOpacity = uniform(0.0);
  const uTime = uniform(0.0);
  const colorNode = Fn(() => {
    const uCoord = uv().x; // 0 = 脚跟起点, 1 = 尾端消散
    const vCoord = uv().y; // 0..1 横向宽度
    const across = sin(clamp(vCoord, 0.0, 1.0).mul(3.14159265));
    const headFade = smoothstep(0.0, 0.12, uCoord);
    const tailFade = pow(float(1.0).sub(clamp(uCoord, 0.0, 1.0)), 1.65);
    const shimmer = tslNoise2(vec2(uCoord.mul(9.0).sub(uTime.mul(3.2)), vCoord.mul(3.0))).mul(0.45).add(0.55);
    const alpha = across.mul(across).mul(headFade).mul(tailFade).mul(shimmer).mul(uOpacity);
    const col = mix(vec3(0.68, 0.96, 0.90), vec3(0.95, 0.99, 0.98), across.mul(0.65));
    return vec4(col, clamp(alpha, 0.0, 0.72));
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    fog: true,
  });
  mat.name = 'xianxia-water-glide-ribbons';
  mat.colorNode = colorNode.rgb;
  mat.opacityNode = colorNode.a;

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'xianxia-water-glide-ribbons';
  mesh.renderOrder = 4;
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const samples = Array.from({ length: RIBBON_SAMPLES }, () => ({ x: 0, y: 0, z: 0, rx: 1, rz: 0, age: 99 }));
  return { mesh, geo, posAttr, uvAttr, samples, head: 0, count: 0, uOpacity, uTime };
}

/**
 * 轻量化水花飞沫与贴水灵雾粒子池（踏水凌波步步飞珠 + 舟首破浪溅玉，零 GC 实例化！）
 */
function buildWaterSprayPool(scene) {
  const geo = new THREE.SphereGeometry(0.085, 6, 5);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xeafbf8,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const inst = new THREE.InstancedMesh(geo, mat, SPRAY_COUNT);
  inst.name = 'xianxia-water-spray-pool';
  inst.renderOrder = 4;
  inst.frustumCulled = false;
  inst.visible = false;
  inst.count = 0;
  scene.add(inst);

  const particles = Array.from({ length: SPRAY_COUNT }, () => ({
    life: 0, maxLife: 0.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1,
  }));
  const dummy = new THREE.Object3D();
  return { inst, particles, cursor: 0, dummy };
}

/**
 * 船艏破浪柔边白沫领 + 舟尾 TSL 流动雪浪尾裙（原生 WebGPU，彻底取代生硬双白方片！）
 */
function buildTSLBoatWakeFoamSkirt() {
  const uTime = uniform(0.0);
  const uSpeed = uniform(0.0);
  const uOpacity = uniform(0.0);

  const colorNode = Fn(() => {
    const u = uv().x; // 0..1 左舷到右舷
    const v = uv().y; // 0 = 船艏尖端 (-Z), 1 = 船尾后方 (+Z)
    const cx = abs(u.sub(0.5)).mul(2.0); // 0 = 船中轴, 1 = 翼外缘

    // V 字型凯尔文破浪双臂随船后距离 v 自然张开！
    const armCenter = float(0.10).add(pow(clamp(v, 0.0, 1.0), 0.78).mul(0.68));
    const armWidth = float(0.11).add(v.mul(0.16));
    const armDist = abs(cx.sub(armCenter)).div(armWidth);
    const vArms = exp(armDist.mul(armDist).mul(-2.4));

    // 船艏破浪白浪领（v ∈ [0.02, 0.24]）
    const bowCollar = exp(pow(v.sub(0.10).div(0.095), 2.0).negate())
      .mul(exp(pow(cx.sub(0.18).div(0.18), 2.0).negate()))
      .mul(0.95);

    // 船尾后方搅动白沫尾流（v > 0.36，避开船腹正下方绝不穿入船舱！）
    const sternChurn = smoothstep(0.36, 0.50, v)
      .mul(float(1.0).sub(smoothstep(0.0, 0.42, cx)))
      .mul(0.55);

    // 船体内部区域遮罩（彻底防止任何白沫渗入实心船底内部！）
    const hullHole = float(1.0).sub(
      smoothstep(0.04, 0.10, v)
        .mul(float(1.0).sub(smoothstep(0.34, 0.42, v)))
        .mul(float(1.0).sub(smoothstep(0.14, 0.26, cx))),
    );

    const flowSpeed = float(1.8).add(clamp(uSpeed, 0.0, 20.0).mul(0.28));
    const n1 = tslNoise2(vec2(u.mul(7.5), v.mul(10.5).sub(uTime.mul(flowSpeed))));
    const n2 = tslNoise2(vec2(u.mul(16.0).add(uTime.mul(0.6)), v.mul(22.0).sub(uTime.mul(flowSpeed.mul(1.35)))));
    const lace = smoothstep(0.26, 0.74, n1.mul(0.56).add(n2.mul(0.44)));

    // 柔和四边衰减
    const headMask = smoothstep(0.0, 0.07, v);
    const tailMask = float(1.0).sub(smoothstep(0.68, 1.0, v));
    const sideMask = float(1.0).sub(smoothstep(0.80, 1.0, cx));

    const foam = vArms.mul(float(0.32).add(lace.mul(0.68)))
      .add(bowCollar.mul(float(0.48).add(lace.mul(0.52))))
      .add(sternChurn.mul(lace))
      .mul(hullHole).mul(headMask).mul(tailMask).mul(sideMask);

    const col = mix(vec3(0.82, 0.94, 0.93), vec3(0.97, 0.99, 0.99), clamp(foam.mul(1.3), 0.0, 1.0));
    const alpha = clamp(foam.mul(uOpacity), 0.0, 0.82);
    return vec4(col, alpha);
  })();

  const mat = new THREE.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  mat.name = 'player-skiff-wake-foam-tsl';
  mat.colorNode = colorNode.rgb;
  mat.opacityNode = colorNode.a;

  // 宽 6.8m × 长 15.5m，从船首 (-4.6) 延展至船尾后方 (+10.9)，严格贴水 (世界 wy + 0.054)
  const geo = new THREE.PlaneGeometry(6.8, 15.5, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.022, 3.15);
  mesh.renderOrder = 3;
  mesh.visible = false;
  return { mesh, uTime, uSpeed, uOpacity };
}

function buildPlayerSkiff(scene) {
  const mats = createBoatMaterials();
  const skiff = createBoat(mats, { canopy: true, action: 'idle', sail: false });
  skiff.name = 'player-song-skiff';
  // 隐藏 NPC 船夫，腾空船头明敞实心甲板给主角立于舟首凭栏赏景！
  if (skiff.userData?.rig?.root) {
    skiff.userData.rig.root.visible = false;
  }
  skiff.scale.setScalar(1.16);

  // A removable thwart is anchored to the hull, so the bench and both
  // riders follow the very same heave, pitch and roll.
  const thwart=new THREE.Group();
  thwart.name='skiff-shared-seat';
  const wood=new THREE.MeshStandardMaterial({color:0x815534,roughness:.79});
  const cushion=new THREE.MeshStandardMaterial({color:0x547269,roughness:.94});
  function plank(w,h,d,x,y,z,mat){
    const part=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
    part.position.set(x,y,z);part.castShadow=part.receiveShadow=true;
    thwart.add(part);
  }
  plank(1.226,.063,.416,0,.321,0,wood);
  for(const s of [-1,1]){
    plank(.082,.31,.355,s*.511,.149,0,wood);
    plank(.51,.034,.369,s*.291,.369,0,cushion);
  }
  thwart.position.set(0,.168,-1.349);
  thwart.visible=false;
  skiff.add(thwart);

  // 优雅右舷斜挑弯竹灯杆 + 宋式六角鎏金暖绢宫灯（杆根稳插右舷木帮 x=0.40, z=-2.85 绝不悬空于水面之上！）
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b3622, roughness: 0.82 });
  const poleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.40, 0.14, -2.85),
    new THREE.Vector3(0.50, 0.92, -3.12),
    new THREE.Vector3(0.54, 1.60, -3.38),
    new THREE.Vector3(0.46, 1.80, -3.52),
  ]);
  const pole = new THREE.Mesh(new THREE.TubeGeometry(poleCurve, 12, 0.024, 6, false), poleMat);
  skiff.add(pole);

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x7a5628, roughness: 0.45, metalness: 0.45 });
  const bowLanternMat = new THREE.MeshStandardMaterial({
    color: 0xf7d288,
    emissive: 0xe88d26,
    emissiveIntensity: 0.48,
    roughness: 0.58,
  });
  const lanternGrp = new THREE.Group();
  lanternGrp.position.set(0.46, 1.58, -3.52);
  lanternGrp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.24, 6), bowLanternMat));
  const capTop = new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.075, 6), trimMat);
  capTop.position.y = 0.155;
  lanternGrp.add(capTop);
  const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.06, 0.045, 6), trimMat);
  capBot.position.y = -0.14;
  lanternGrp.add(capBot);
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.008, 0.14, 5), new THREE.MeshStandardMaterial({ color: 0x9c2c22, roughness: 0.8 }));
  tassel.position.y = -0.22;
  lanternGrp.add(tassel);
  skiff.add(lanternGrp);

  // 船首柔和 TSL 破浪白沫领与 V 字雪浪尾裙
  const wakeSkirt = buildTSLBoatWakeFoamSkirt();
  skiff.add(wakeSkirt.mesh);

  skiff.visible = false;
  scene.add(skiff);
  return { skiff, bowLanternMat, lanternGrp, wakeSkirt, thwart };
}

/**
 * 平滑有机横截面放样几何构造器（支持水平沿 Z 轴放样马躯/颈/首/尾，以及竖直沿 Y 轴放样肌肉四肢与人物躯干，零棱角零破面！）
 */
function buildSmoothLoftGeo(rings, radialSegs = 16, colorFn = null, axis = 'z') {
  const nRings = rings.length;
  const cols = radialSegs + 1;
  const positions = [];
  const colors = [];
  const indices = [];
  const tmpCol = new THREE.Color();
  const yAscending = axis === 'y' && nRings > 1 && ((rings[nRings - 1].y ?? 0) > (rings[0].y ?? 0));

  for (let i = 0; i < nRings; i++) {
    const r = rings[i];
    const cx = r.x ?? 0;
    const cy = r.y ?? 0;
    const cz = r.z ?? 0;
    const rx = r.rx ?? 0.1;
    const ryTop = r.ryTop ?? r.ry ?? rx;
    const ryBot = r.ryBot ?? r.ry ?? rx;
    const rzTilt = r.rzTilt ?? 0;
    const u = nRings > 1 ? i / (nRings - 1) : 0;

    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      let px, py, pz;
      if (axis === 'y') {
        const localZ = sa >= 0 ? sa * ryTop : sa * ryBot;
        px = cx + ca * rx;
        py = cy;
        pz = cz + localZ;
      } else {
        const localY = sa >= 0 ? sa * ryTop : sa * ryBot;
        px = cx + ca * rx;
        py = cy + localY;
        pz = cz + sa * rzTilt;
      }
      positions.push(px, py, pz);
      if (colorFn) {
        const hex = colorFn(u, ang, px, py, pz, tmpCol);
        if (typeof hex === 'number') tmpCol.setHex(hex);
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }
  }

  for (let i = 0; i < nRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = a + 1;
      const d = b + 1;
      if (yAscending) indices.push(a, b, c, c, b, d);
      else indices.push(a, c, b, c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  if (colorFn) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 建造主角专属高精解剖北宋骏马（平滑有机肌肉躯干 + 鹅颈长鬣 + 精雕马首白额星/黑玉目/双耳 +
 * 真实双关节可弯曲四肢与黑蹄 + 全套红锦鞍垫/颈轭垫/鎏金胸铃/络头嚼环，局部 -Z 为马首正前方！）
 */
function buildHeroSongHorse(materials) {
  const { leatherMat, bronzeMat, silkCrimsonMat } = materials;
  const horseGroup = new THREE.Group();
  horseGroup.name = 'hero-song-warhorse';

  const coatMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.54,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 0.82 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1a1715, roughness: 0.34, metalness: 0.14 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x120d0a, roughness: 0.12, metalness: 0.25 });
  const bayUpper = new THREE.Color(0x8e4722);
  const bayMid = new THREE.Color(0x743517);
  const bayDark = new THREE.Color(0x47200f);
  const muzzleCol = new THREE.Color(0x2d1e17);
  const blazeCol = new THREE.Color(0xf2e9dc);

  const addM = (parent, geo, mat, pos = [0, 0, 0], rot = null, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const makeCurveTube = (pts, r, segs = 12, rad = 7) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    return new THREE.TubeGeometry(curve, segs, r, rad, false);
  };

  // 1) 流畅解剖马躯干（胸脯 -> 鬐甲 -> 鞍背 -> 饱满后臀，z ∈ [-0.82 .. +0.84]，局部 -Z 为马前胸！）
  const bodyRings = [
    { z: -0.82, y: 1.12, rx: 0.02, ryTop: 0.02, ryBot: 0.02 },
    { z: -0.76, y: 1.13, rx: 0.19, ryTop: 0.19, ryBot: 0.17 },
    { z: -0.62, y: 1.16, rx: 0.27, ryTop: 0.26, ryBot: 0.24 },
    { z: -0.44, y: 1.20, rx: 0.29, ryTop: 0.29, ryBot: 0.27 },
    { z: -0.22, y: 1.18, rx: 0.28, ryTop: 0.24, ryBot: 0.28 },
    { z: 0.02, y: 1.16, rx: 0.275, ryTop: 0.22, ryBot: 0.26 },
    { z: 0.26, y: 1.18, rx: 0.29, ryTop: 0.25, ryBot: 0.24 },
    { z: 0.50, y: 1.21, rx: 0.305, ryTop: 0.25, ryBot: 0.23 },
    { z: 0.70, y: 1.19, rx: 0.24, ryTop: 0.20, ryBot: 0.20 },
    { z: 0.81, y: 1.16, rx: 0.12, ryTop: 0.11, ryBot: 0.11 },
    { z: 0.85, y: 1.15, rx: 0.015, ryTop: 0.015, ryBot: 0.015 },
  ];
  const bodyGeo = buildSmoothLoftGeo(bodyRings, 18, (u, ang, _x, _y, _z, out) => {
    const sa = Math.sin(ang);
    out.copy(sa > 0 ? bayUpper : bayMid).lerp(bayDark, Math.max(0, -sa) * 0.45 + Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.18);
  });
  addM(horseGroup, bodyGeo, coatMat, [0, 0, 0], null, true);

  // 2) 昂扬鹅颈 + 精雕马首 + 飘逸黑鬣 + 全套马勒络头（围绕肩颈枢轴自然颔首与转向！）
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.26, -0.56);
  horseGroup.add(neckPivot);

  const neckRings = [
    { z: 0.04, y: -0.04, rx: 0.21, ryTop: 0.24, ryBot: 0.22, rzTilt: 0.06 },
    { z: -0.06, y: 0.10, rx: 0.18, ryTop: 0.21, ryBot: 0.19, rzTilt: 0.09 },
    { z: -0.17, y: 0.26, rx: 0.15, ryTop: 0.18, ryBot: 0.16, rzTilt: 0.11 },
    { z: -0.28, y: 0.42, rx: 0.125, ryTop: 0.15, ryBot: 0.13, rzTilt: 0.10 },
    { z: -0.38, y: 0.55, rx: 0.108, ryTop: 0.12, ryBot: 0.105, rzTilt: 0.06 },
  ];
  const neckGeo = buildSmoothLoftGeo(neckRings, 14, (u, ang, _x, _y, _z, out) => {
    const sa = Math.sin(ang);
    out.copy(bayUpper).lerp(bayDark, Math.max(0, -sa) * 0.35 + u * 0.12);
  });
  addM(neckPivot, neckGeo, coatMat, [0, 0, 0], null, true);

  const headRings = [
    { z: -0.34, y: 0.57, rx: 0.02, ryTop: 0.02, ryBot: 0.02 },
    { z: -0.40, y: 0.58, rx: 0.112, ryTop: 0.115, ryBot: 0.115 },
    { z: -0.49, y: 0.53, rx: 0.108, ryTop: 0.095, ryBot: 0.125 },
    { z: -0.60, y: 0.45, rx: 0.082, ryTop: 0.072, ryBot: 0.092 },
    { z: -0.71, y: 0.36, rx: 0.072, ryTop: 0.064, ryBot: 0.068 },
    { z: -0.79, y: 0.31, rx: 0.062, ryTop: 0.056, ryBot: 0.054 },
    { z: -0.82, y: 0.29, rx: 0.022, ryTop: 0.022, ryBot: 0.020 },
  ];
  const headGeo = buildSmoothLoftGeo(headRings, 14, (u, ang, x, _y, _z, out) => {
    const sa = Math.sin(ang);
    out.copy(bayUpper).lerp(bayMid, 0.35);
    if (u > 0.68) out.lerp(muzzleCol, THREE.MathUtils.smoothstep(u, 0.68, 0.94));
    if (u > 0.16 && u < 0.72 && sa > 0.78 && Math.abs(x) < 0.032) {
      out.lerp(blazeCol, 0.88);
    }
  });
  addM(neckPivot, headGeo, coatMat, [0, 0, 0], null, true);

  for (const sx of [-1, 1]) {
    addM(neckPivot, new THREE.SphereGeometry(0.024, 9, 8), eyeMat, [sx * 0.094, 0.555, -0.495], null, false);
    const earGeo = new THREE.ConeGeometry(0.032, 0.145, 7);
    earGeo.scale(0.62, 1.0, 1.0);
    addM(neckPivot, earGeo, maneMat, [sx * 0.066, 0.695, -0.395], [-0.18, 0, -sx * 0.18], false);
  }
  addM(neckPivot, makeCurveTube([
    [0.015, 0.64, -0.37],
    [0.025, 0.52, -0.27],
    [0.032, 0.38, -0.16],
    [0.030, 0.22, -0.04],
    [0.020, 0.08, 0.07],
  ], 0.046, 12, 6), maneMat, [0, 0, 0], null, false);
  addM(neckPivot, makeCurveTube([[0, 0.65, -0.42], [0.01, 0.59, -0.50], [0.015, 0.53, -0.54]], 0.026, 7, 5), maneMat, [0, 0, 0], null, false);

  addM(neckPivot, new THREE.TorusGeometry(0.080, 0.011, 6, 14), leatherMat, [0, 0.37, -0.71], [0.68, 0, 0], false);
  addM(neckPivot, new THREE.TorusGeometry(0.114, 0.010, 6, 14), leatherMat, [0, 0.55, -0.45], [0.48, 0, 0], false);
  for (const sx of [-1, 1]) {
    addM(neckPivot, makeCurveTube([[sx * 0.095, 0.57, -0.42], [sx * 0.096, 0.47, -0.56], [sx * 0.082, 0.36, -0.71]], 0.010, 8, 5), leatherMat, [0, 0, 0], null, false);
    addM(neckPivot, new THREE.SphereGeometry(0.018, 7, 6), bronzeMat, [sx * 0.102, 0.51, -0.51], null, false);
    addM(neckPivot, new THREE.TorusGeometry(0.028, 0.008, 6, 12), bronzeMat, [sx * 0.092, 0.35, -0.71], [0, Math.PI * 0.5, 0], false);
  }

  // 3) 4 条真实双关节解剖马腿（前臂/后大腿 -> 真实膝关节/后折飞节 -> 细韧管骨 -> 球节系部 -> 乌亮马蹄严贴 y=0.0！）
  const buildEquineLeg = (sideX, isHind) => {
    const hipY = isHind ? 1.08 : 1.04;
    const hipZ = isHind ? 0.54 : -0.48;
    const upperPivot = new THREE.Group();
    upperPivot.position.set(sideX * (isHind ? 0.205 : 0.195), hipY, hipZ);
    horseGroup.add(upperPivot);

    const upperGeo = isHind
      ? buildSmoothLoftGeo([
          { x: 0, y: 0.06, z: -0.02, rx: 0.112, ryTop: 0.145, ryBot: 0.145 },
          { x: 0, y: -0.14, z: -0.035, rx: 0.095, ryTop: 0.118, ryBot: 0.118 },
          { x: 0, y: -0.34, z: 0.03, rx: 0.064, ryTop: 0.078, ryBot: 0.078 },
          { x: 0, y: -0.50, z: 0.095, rx: 0.046, ryTop: 0.054, ryBot: 0.054 },
        ], 12, (u, _a, _x, _y, _z, out) => { out.copy(bayMid).lerp(bayDark, u * 0.55); }, 'y')
      : buildSmoothLoftGeo([
          { x: 0, y: 0.06, z: 0.0, rx: 0.092, ryTop: 0.112, ryBot: 0.112 },
          { x: 0, y: -0.18, z: -0.01, rx: 0.068, ryTop: 0.078, ryBot: 0.078 },
          { x: 0, y: -0.40, z: -0.015, rx: 0.048, ryTop: 0.054, ryBot: 0.054 },
          { x: 0, y: -0.49, z: -0.01, rx: 0.046, ryTop: 0.050, ryBot: 0.050 },
        ], 12, (u, _a, _x, _y, _z, out) => { out.copy(bayMid).lerp(bayDark, u * 0.50); }, 'y');
    addM(upperPivot, upperGeo, coatMat, [0, 0, 0], null, true);

    const kneeY = isHind ? -0.50 : -0.49;
    const kneeZ = isHind ? 0.095 : -0.01;
    const lowerPivot = new THREE.Group();
    lowerPivot.position.set(0, kneeY, kneeZ);
    upperPivot.add(lowerPivot);

    const dropToGround = hipY + kneeY;
    const cannonGeo = buildSmoothLoftGeo([
      { x: 0, y: 0.01, z: 0.0, rx: 0.042, ryTop: 0.046, ryBot: 0.046 },
      { x: 0, y: -(dropToGround - 0.16), z: -0.01, rx: 0.032, ryTop: 0.036, ryBot: 0.036 },
      { x: 0, y: -(dropToGround - 0.12), z: 0.005, rx: 0.038, ryTop: 0.042, ryBot: 0.042 },
      { x: 0, y: -(dropToGround - 0.055), z: -0.025, rx: 0.034, ryTop: 0.038, ryBot: 0.038 },
    ], 10, (u, _a, _x, _y, _z, out) => { out.copy(bayDark).lerp(muzzleCol, Math.min(1, u * 1.1)); }, 'y');
    addM(lowerPivot, cannonGeo, coatMat, [0, 0, 0], null, true);

    const hoofH = 0.072;
    const hoofGeo = new THREE.CylinderGeometry(0.038, 0.052, hoofH, 10);
    hoofGeo.scale(0.92, 1.0, 1.14);
    addM(lowerPivot, hoofGeo, hoofMat, [0, -dropToGround + hoofH * 0.5, -0.034], [0.10, 0, 0], false);

    return { upperPivot, lowerPivot, isHind, sideX };
  };

  const legs = [
    buildEquineLeg(-1, false),
    buildEquineLeg(1, false),
    buildEquineLeg(-1, true),
    buildEquineLeg(1, true),
  ];

  // 4) 飘逸丰满垂拂马尾
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.26, 0.80);
  horseGroup.add(tailPivot);
  addM(tailPivot, buildSmoothLoftGeo([
    { z: 0.0, y: 0.0, rx: 0.044, ryTop: 0.046, ryBot: 0.046 },
    { z: 0.12, y: -0.09, rx: 0.058, ryTop: 0.062, ryBot: 0.058 },
    { z: 0.20, y: -0.28, rx: 0.064, ryTop: 0.066, ryBot: 0.064 },
    { z: 0.25, y: -0.52, rx: 0.052, ryTop: 0.054, ryBot: 0.052 },
    { z: 0.28, y: -0.74, rx: 0.018, ryTop: 0.018, ryBot: 0.018 },
  ], 9), maneMat, [0, 0, 0], null, false);

  // 5) 全套北宋车马套具（红锦鞍垫 + 真皮肚带 + 衬垫护胸颈轭 + 鎏金胸铃 + 后鞧尻革！）
  const padGeo = new THREE.CylinderGeometry(0.295, 0.295, 0.34, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76);
  padGeo.rotateX(Math.PI * 0.5);
  addM(horseGroup, padGeo, silkCrimsonMat, [0, 1.15, 0.0], null, false);
  addM(horseGroup, new THREE.TorusGeometry(0.292, 0.022, 6, 16), leatherMat, [0, 1.15, 0.0], null, false);
  for (const sx of [-1, 1]) {
    addM(horseGroup, new THREE.TorusGeometry(0.026, 0.007, 6, 10), bronzeMat, [sx * 0.125, 1.44, -0.02], [0, Math.PI * 0.5, 0], false);
  }
  const collarGeo = new THREE.TorusGeometry(0.28, 0.044, 8, 18);
  collarGeo.scale(0.92, 1.14, 1.0);
  addM(horseGroup, collarGeo, leatherMat, [0, 1.19, -0.58], [0.40, 0, 0], false);
  addM(horseGroup, new THREE.TorusGeometry(0.285, 0.016, 6, 16), bronzeMat, [0, 1.19, -0.59], [0.40, 0, 0], false);
  addM(horseGroup, new THREE.SphereGeometry(0.044, 9, 8), bronzeMat, [0, 0.90, -0.76], null, false);
  addM(horseGroup, makeCurveTube([[-0.30, 1.09, 0.16], [-0.28, 1.10, 0.68], [0, 1.08, 0.84], [0.28, 1.10, 0.68], [0.30, 1.09, 0.16]], 0.014, 14, 5), leatherMat, [0, 0, 0], null, false);

  return { group: horseGroup, neckPivot, tailPivot, legs };
}

/**
 * 建造正统北宋《清明上河图》朱漆雕花卷棚马车（彻底告别囚车铁栏杆与积木低模马！）：
 *  - 实心朱漆镶黑檀描金厢壁 + 精致方框花窗（四角拐子纹 + 束带锦帘）+ 实心后壁鎏金宝相花徽章与圆月窗
 *  - 对称青碧起翘卷棚弧顶（前挑遮阳檐同时护佑车夫）+ 莲瓣鎏金顶脊 + 檐下锦缎流苏帷 + 车内暖木拱椽 + 暖光六角宫灯
 *  - 十六辐铁箍大木车轮严严实实稳踏路面（零陷地！）+ 曲木朱漆挡泥车轓 + 曲木双辕直锁马颈轭垫
 *  - 主角级精雕解剖双关节奔行骏马 + 端坐执缰执鞭宋代车夫 + 真实弧垂双股牛皮长缰！
 */
function buildSongRideableCarriage(scene,surface) {
  const root = new THREE.Group();
  root.name = 'player-song-rideable-carriage';
  root.visible = false;

  const lacquerMat = new THREE.MeshStandardMaterial({ color: 0x6b1e17, roughness: 0.48, metalness: 0.09 });
  const lacquerInsetMat = new THREE.MeshStandardMaterial({ color: 0x84271e, roughness: 0.44, metalness: 0.08 });
  const ebonyMat = new THREE.MeshStandardMaterial({ color: 0x2c1c12, roughness: 0.68 });
  const cedarWarmMat = new THREE.MeshStandardMaterial({ color: 0x7a5432, roughness: 0.70 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xd1a246, roughness: 0.30, metalness: 0.68 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.44, metalness: 0.74 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x285c52, roughness: 0.60, side: THREE.DoubleSide });
  const canopyInnerMat = new THREE.MeshStandardMaterial({ color: 0xbd9f6b, roughness: 0.84, side: THREE.DoubleSide });
  const silkCrimsonMat = new THREE.MeshStandardMaterial({ color: 0xa42c24, roughness: 0.56, side: THREE.DoubleSide });
  const silkGoldMat = new THREE.MeshStandardMaterial({ color: 0xdcb050, roughness: 0.48, metalness: 0.20 });
  const windowGauzeMat = new THREE.MeshStandardMaterial({
    color: 0xf6ead0,
    transparent: true,
    opacity: 0.28,
    roughness: 0.82,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3a2112, roughness: 0.62 });
  const reinMat = new THREE.MeshStandardMaterial({ color: 0x26150b, roughness: 0.58 });
  const driverRobeMat = new THREE.MeshStandardMaterial({ color: 0x354b58, roughness: 0.80 });
  const driverInnerMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb9, roughness: 0.85 });
  const driverHairMat = new THREE.MeshStandardMaterial({ color: 0x1e1916, roughness: 0.82 });
  const driverSkinMat = new THREE.MeshStandardMaterial({ color: 0xd6a680, roughness: 0.64 });
  const strawHatMat = new THREE.MeshStandardMaterial({ color: 0xc2a360, roughness: 0.86, side: THREE.DoubleSide });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffe6a6,
    emissive: 0xffa838,
    emissiveIntensity: 0.74,
    roughness: 0.26,
  });

  const addMesh = (parent, geo, mat, pos = [0, 0, 0], rot = null, castShadow = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const makeTube = (pts, radius, tubularSegs = 14, radialSegs = 6) => {
    const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
    return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  };

  // ========== 1. 悬架实木朱漆豪华车厢（局部 -Z 为车头前进方向，宽 1.46m × 厢长 1.90m × 顶高 2.30m） ==========
  const body = new THREE.Group();
  body.name = 'carriage-body-pivot';
  root.add(body);

  addMesh(body, new THREE.BoxGeometry(1.48, 0.12, 1.94), ebonyMat, [0, 0.74, 0.48], null, true);
  addMesh(body, new THREE.BoxGeometry(1.34, 0.03, 1.76), silkGoldMat, [0, 0.81, 0.50]);
  addMesh(body, new THREE.BoxGeometry(1.30, 0.09, 0.90), cedarWarmMat, [0, 0.76, -0.92], null, true);
  addMesh(body, new THREE.BoxGeometry(1.34, 0.34, 0.065), lacquerMat, [0, 0.96, -1.35], [-0.14, 0, 0], true);
  addMesh(body, new THREE.BoxGeometry(1.38, 0.042, 0.088), bronzeMat, [0, 1.13, -1.37]);
  for (const sx of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.055, 0.24, 0.88), lacquerMat, [sx * 0.65, 0.91, -0.92]);
  }
  // 榻面高出车板 31cm，前缘给屈膝的乘客留出落脚空间。替换车厢时保留同一张榻。
  const seat = new THREE.Group();
  seat.name = 'carriage-passenger-seat';
  seat.position.set(0, 0.825, 0.43);
  body.add(seat);
  addMesh(seat, new THREE.BoxGeometry(1.16, 0.24, 0.56), ebonyMat, [0, 0.12, 0]);
  addMesh(seat, new THREE.BoxGeometry(1.18, 0.07, 0.58), silkCrimsonMat, [0, 0.275, 0]);
  addMesh(body, new THREE.BoxGeometry(1.28, 0.44, 0.10), silkCrimsonMat, [0, 1.14, 1.33]);
  addMesh(body, new THREE.BoxGeometry(1.42, 0.32, 0.07), lacquerMat, [0, 0.95, -0.46]);
  addMesh(body, new THREE.BoxGeometry(1.46, 0.042, 0.092), bronzeMat, [0, 1.12, -0.46]);

  // 左右两侧：实心朱漆雕花裙板 + 实心前后立墙 + 中央紧凑精致宋式方窗（彻底告别囚车感！）
  for (const sx of [-1, 1]) {
    const wx = sx * 0.715;
    addMesh(body, new THREE.BoxGeometry(0.075, 0.54, 1.92), lacquerMat, [wx, 1.05, 0.48], null, true);
    addMesh(body, new THREE.BoxGeometry(0.088, 0.34, 1.66), lacquerInsetMat, [wx, 1.05, 0.48]);
    addMesh(body, new THREE.BoxGeometry(0.094, 0.042, 1.96), bronzeMat, [wx, 1.33, 0.48]);
    addMesh(body, new THREE.BoxGeometry(0.094, 0.042, 1.96), bronzeMat, [wx, 0.79, 0.48]);
    addMesh(body, new THREE.BoxGeometry(0.075, 0.68, 0.52), lacquerMat, [wx, 1.66, -0.20], null, true);
    addMesh(body, new THREE.BoxGeometry(0.075, 0.68, 0.52), lacquerMat, [wx, 1.66, 1.18], null, true);
    addMesh(body, new THREE.BoxGeometry(0.086, 0.46, 0.34), lacquerInsetMat, [wx, 1.66, -0.20]);
    addMesh(body, new THREE.BoxGeometry(0.086, 0.46, 0.34), lacquerInsetMat, [wx, 1.66, 1.18]);
    addMesh(body, new THREE.BoxGeometry(0.078, 0.14, 0.88), lacquerMat, [wx, 1.93, 0.49]);
    addMesh(body, new THREE.BoxGeometry(0.092, 0.075, 1.98), ebonyMat, [wx, 2.00, 0.48]);
    for (const pz of [-0.45, 0.05, 0.93, 1.43]) {
      addMesh(body, new THREE.BoxGeometry(0.084, 1.24, 0.065), ebonyMat, [wx, 1.38, pz]);
    }
    for (const pz of [-0.45, 1.43]) {
      addMesh(body, new THREE.BoxGeometry(0.096, 0.09, 0.096), bronzeMat, [wx, 0.81, pz]);
      addMesh(body, new THREE.BoxGeometry(0.096, 0.09, 0.096), bronzeMat, [wx, 1.96, pz]);
    }
    addMesh(body, new THREE.PlaneGeometry(0.82, 0.50), windowGauzeMat, [sx * 0.695, 1.61, 0.49], [0, sx * Math.PI * 0.5, 0]);
    addMesh(body, new THREE.BoxGeometry(0.090, 0.036, 0.86), ebonyMat, [wx, 1.86, 0.49]);
    addMesh(body, new THREE.BoxGeometry(0.090, 0.036, 0.86), ebonyMat, [wx, 1.35, 0.49]);
    for (const cy of [1.41, 1.80]) {
      for (const cz of [0.13, 0.85]) {
        addMesh(body, new THREE.BoxGeometry(0.032, 0.09, 0.09), bronzeMat, [wx, cy, cz]);
      }
    }
    for (const cz of [0.13, 0.85]) {
      const miniDrape = new THREE.CylinderGeometry(0.042, 0.058, 0.46, 8);
      miniDrape.scale(0.55, 1.0, 0.95);
      addMesh(body, miniDrape, silkCrimsonMat, [sx * 0.66, 1.61, cz]);
      addMesh(body, new THREE.TorusGeometry(0.038, 0.009, 5, 10), silkGoldMat, [sx * 0.66, 1.56, cz], [Math.PI * 0.5, 0, 0]);
    }
  }

  // 后壁：100% 实心朱漆描金厢板 + 鎏金宝相花铜徽 + 上部精致圆月海棠花窗（彻底告别囚车后栏！）
  addMesh(body, new THREE.BoxGeometry(1.44, 1.24, 0.075), lacquerMat, [0, 1.38, 1.43], null, true);
  addMesh(body, new THREE.BoxGeometry(1.20, 0.40, 0.088), lacquerInsetMat, [0, 1.04, 1.43]);
  addMesh(body, new THREE.BoxGeometry(1.48, 0.046, 0.095), bronzeMat, [0, 1.32, 1.43]);
  addMesh(body, new THREE.BoxGeometry(1.48, 0.078, 0.095), ebonyMat, [0, 2.00, 1.43]);
  addMesh(body, new THREE.CylinderGeometry(0.145, 0.145, 0.032, 16), bronzeMat, [0, 1.04, 1.47], [Math.PI * 0.5, 0, 0]);
  addMesh(body, new THREE.CylinderGeometry(0.085, 0.085, 0.040, 12), lacquerMat, [0, 1.04, 1.475], [Math.PI * 0.5, 0, 0]);
  addMesh(body, new THREE.SphereGeometry(0.042, 8, 6), bronzeMat, [0, 1.04, 1.488]);
  addMesh(body, new THREE.TorusGeometry(0.22, 0.024, 8, 20), bronzeMat, [0, 1.65, 1.46]);
  addMesh(body, new THREE.CircleGeometry(0.20, 18), windowGauzeMat, [0, 1.65, 1.475]);
  addMesh(body, new THREE.BoxGeometry(0.40, 0.022, 0.022), bronzeMat, [0, 1.65, 1.476]);
  addMesh(body, new THREE.BoxGeometry(0.022, 0.40, 0.022), bronzeMat, [0, 1.65, 1.476]);

  // 车前门楣横梁 + 弧形金边锦幔额 + 立体束腰垂褶前门锦帷
  addMesh(body, new THREE.BoxGeometry(1.48, 0.075, 0.088), ebonyMat, [0, 2.00, -0.45]);
  addMesh(body, new THREE.BoxGeometry(1.50, 0.034, 0.10), bronzeMat, [0, 1.95, -0.45]);
  const valancePts = [];
  for (let i = 0; i <= 14; i++) {
    const u = i / 14;
    const vx = -0.68 + u * 1.36;
    const sag = 0.055 + 0.045 * Math.abs(Math.sin(u * Math.PI * 3));
    valancePts.push([vx, 1.94 - sag, -0.47]);
  }
  addMesh(body, makeTube(valancePts, 0.032, 20, 6), silkCrimsonMat);

  const buildDrapedCurtain = (side) => {
    const grp = new THREE.Group();
    grp.position.set(side * 0.68, 1.95, -0.46);
    const upperGeo = new THREE.CylinderGeometry(0.078, 0.042, 0.45, 10, 4, false);
    upperGeo.scale(0.85, 1.0, 0.58);
    addMesh(grp, upperGeo, silkCrimsonMat, [-side * 0.05, -0.22, 0], [0, 0, side * 0.14]);
    addMesh(grp, new THREE.TorusGeometry(0.048, 0.012, 6, 12), silkGoldMat, [-side * 0.02, -0.44, 0], [Math.PI * 0.5, 0, 0]);
    addMesh(grp, new THREE.CylinderGeometry(0.012, 0.024, 0.15, 6), silkGoldMat, [-side * 0.05, -0.54, -0.02]);
    const lowerGeo = new THREE.CylinderGeometry(0.042, 0.090, 0.36, 10, 3, false);
    lowerGeo.scale(0.85, 1.0, 0.58);
    addMesh(grp, lowerGeo, silkCrimsonMat, [-side * 0.01, -0.62, 0], [0, 0, -side * 0.06]);
    body.add(grp);
    return grp;
  };
  const curtainL = buildDrapedCurtain(-1);
  const curtainR = buildDrapedCurtain(1);

  // 对称青碧织锦卷棚弧顶（前挑遮阳檐延至 z = -1.16 护佑车夫，内层暖竹拱椽 + 鎏金顶脊莲瓣顶饰！）
  const canopyLen = 2.74;
  const canopyMidZ = 0.21;
  const canopyGeo = new THREE.CylinderGeometry(0.90, 0.90, canopyLen, 22, 1, true, Math.PI * 0.60, Math.PI * 0.80);
  canopyGeo.rotateX(Math.PI * 0.5);
  canopyGeo.scale(0.96, 0.40, 1.0);
  addMesh(body, canopyGeo, canopyMat, [0, 1.94, canopyMidZ], null, true);
  const innerCanopyGeo = canopyGeo.clone();
  innerCanopyGeo.scale(0.97, 0.96, 0.985);
  addMesh(body, innerCanopyGeo, canopyInnerMat, [0, 1.93, canopyMidZ]);
  for (const rz of [-1.06, -0.48, 0.02, 0.50, 0.98, 1.44]) {
    const ribPts = [];
    for (let k = 0; k <= 8; k++) {
      const ang = Math.PI * (0.60 + (k / 8) * 0.80);
      ribPts.push([Math.sin(ang) * 0.83, 1.93 - Math.cos(ang) * 0.34, rz]);
    }
    addMesh(body, makeTube(ribPts, 0.019, 10, 5), ebonyMat);
  }
  addMesh(body, new THREE.BoxGeometry(0.085, 0.048, canopyLen + 0.08), bronzeMat, [0, 2.30, canopyMidZ]);
  for (const ez of [-1.18, 1.60]) {
    addMesh(body, new THREE.SphereGeometry(0.048, 8, 7), bronzeMat, [0, 2.32, ez]);
  }
  for (const sx of [-1, 1]) {
    addMesh(body, new THREE.BoxGeometry(0.042, 0.045, canopyLen + 0.04), bronzeMat, [sx * 0.82, 2.04, canopyMidZ]);
    addMesh(body, new THREE.BoxGeometry(0.018, 0.085, canopyLen - 0.04), silkCrimsonMat, [sx * 0.81, 1.98, canopyMidZ]);
    addMesh(body, new THREE.CylinderGeometry(0.024, 0.028, 0.96, 8), ebonyMat, [sx * 0.65, 1.52, -1.10]);
  }

  // 右前檐弯弧铜灯臂 + 六角暖光宫灯
  addMesh(body, makeTube([[0.76, 2.02, -1.04], [0.88, 2.07, -1.16], [0.90, 2.00, -1.28]], 0.015, 8, 5), bronzeMat);
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(0.90, 2.00, -1.28);
  addMesh(lanternPivot, new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5), ironMat, [0, -0.07, 0]);
  addMesh(lanternPivot, new THREE.CylinderGeometry(0.084, 0.074, 0.19, 6), lanternMat, [0, -0.24, 0]);
  addMesh(lanternPivot, new THREE.ConeGeometry(0.106, 0.056, 6), lacquerMat, [0, -0.14, 0]);
  addMesh(lanternPivot, new THREE.CylinderGeometry(0.010, 0.006, 0.11, 5), silkCrimsonMat, [0, -0.39, 0]);
  body.add(lanternPivot);

  // ========== 2. 曲木双辕（自底盘顺畅贴合马腹，前端直锁马颈轭垫铜环！） ==========
  for (const sx of [-1, 1]) {
    const shaftPts = [
      [sx * 0.56, 0.74, 0.18],
      [sx * 0.50, 0.80, -0.95],
      [sx * 0.43, 0.98, -1.85],
      [sx * 0.36, 1.15, -2.62],
      [sx * 0.325, 1.22, -3.14],
    ];
    addMesh(body, makeTube(shaftPts, 0.034, 16, 7), ebonyMat, [0, 0, 0], null, true);
    addMesh(body, new THREE.CylinderGeometry(0.042, 0.042, 0.09, 8), bronzeMat, [sx * 0.325, 1.22, -3.14], [Math.PI * 0.5, 0, 0]);
    addMesh(body, makeTube([[sx * 0.36, 1.12, -2.54], [sx * 0.30, 1.16, -2.56]], 0.014, 5, 5), leatherMat);
  }

  // ========== 3. 精雕端坐执缰北宋车夫（贴头斗笠 + 交领右衽青布短褐 + 自然屈肘双臂紧握双缰与红缨竹鞭！） ==========
  const driverGroup = new THREE.Group();
  driverGroup.position.set(-0.28, 0.80, -0.94);
  body.add(driverGroup);
  addMesh(driverGroup, new THREE.BoxGeometry(0.56, 0.22, 0.38), cedarWarmMat, [0, 0.11, 0.04]);
  addMesh(driverGroup, new THREE.BoxGeometry(0.50, 0.045, 0.34), silkCrimsonMat, [0, 0.24, 0.04]);
  for (const sx of [-0.115, 0.115]) {
    addMesh(driverGroup, makeTube([[sx, 0.26, -0.02], [sx, 0.24, -0.22], [sx, 0.06, -0.34]], 0.064, 8, 7), driverRobeMat);
    addMesh(driverGroup, new THREE.BoxGeometry(0.088, 0.075, 0.16), ebonyMat, [sx, 0.025, -0.37]);
  }
  const torsoGeo = buildSmoothLoftGeo([
    { x: 0, y: 0.22, z: 0.02, rx: 0.185, ryTop: 0.135, ryBot: 0.135 },
    { x: 0, y: 0.38, z: 0.01, rx: 0.168, ryTop: 0.125, ryBot: 0.125 },
    { x: 0, y: 0.56, z: 0.00, rx: 0.205, ryTop: 0.128, ryBot: 0.128 },
    { x: 0, y: 0.63, z: -0.008, rx: 0.165, ryTop: 0.108, ryBot: 0.108 },
    { x: 0, y: 0.66, z: -0.01, rx: 0.075, ryTop: 0.070, ryBot: 0.070 },
  ], 14, null, 'y');
  addMesh(driverGroup, torsoGeo, driverRobeMat, [0, 0, 0], null, true);
  addMesh(driverGroup, new THREE.CylinderGeometry(0.168, 0.172, 0.055, 12), leatherMat, [0, 0.36, 0.01]);
  addMesh(driverGroup, new THREE.TorusGeometry(0.078, 0.018, 6, 12), driverInnerMat, [0, 0.64, -0.01], [Math.PI * 0.5 + 0.18, 0, 0]);
  addMesh(driverGroup, new THREE.CylinderGeometry(0.052, 0.058, 0.08, 8), driverSkinMat, [0, 0.67, -0.01]);
  const headMesh = new THREE.SphereGeometry(0.104, 12, 10);
  headMesh.scale(0.92, 1.06, 0.98);
  addMesh(driverGroup, headMesh, driverSkinMat, [0, 0.76, -0.015]);
  const capGeo = new THREE.SphereGeometry(0.107, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
  capGeo.scale(0.94, 1.02, 1.0);
  addMesh(driverGroup, capGeo, driverHairMat, [0, 0.77, -0.01]);
  addMesh(driverGroup, new THREE.ConeGeometry(0.275, 0.115, 18, 1, true), strawHatMat, [0, 0.865, -0.015]);
  addMesh(driverGroup, new THREE.SphereGeometry(0.075, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), strawHatMat, [0, 0.865, -0.015]);
  addMesh(driverGroup, new THREE.TorusGeometry(0.092, 0.008, 5, 12), driverHairMat, [0, 0.76, -0.015], [0, Math.PI * 0.5, 0]);
  addMesh(driverGroup, makeTube([[-0.18, 0.57, 0.0], [-0.21, 0.47, -0.15], [-0.11, 0.55, -0.30]], 0.046, 8, 7), driverRobeMat);
  addMesh(driverGroup, makeTube([[0.18, 0.57, 0.0], [0.22, 0.47, -0.15], [0.14, 0.55, -0.30]], 0.046, 8, 7), driverRobeMat);
  addMesh(driverGroup, new THREE.SphereGeometry(0.036, 8, 6), driverSkinMat, [-0.11, 0.55, -0.31]);
  addMesh(driverGroup, new THREE.SphereGeometry(0.036, 8, 6), driverSkinMat, [0.14, 0.55, -0.31]);
  addMesh(driverGroup, makeTube([[0.14, 0.56, -0.30], [0.36, 0.80, -0.72], [0.50, 0.96, -1.14]], 0.008, 10, 5), cedarWarmMat);
  addMesh(driverGroup, new THREE.CylinderGeometry(0.006, 0.014, 0.11, 5), silkCrimsonMat, [0.51, 0.91, -1.16], [0.22, 0, -0.15]);

  // ========== 4. 真实双股悬垂牛皮长缰绳（从马首左右鎏金嚼环经马背铜缰环流畅弧垂入车夫双手！） ==========
  const reinLeftPts = [
    [-0.092, 1.61, -3.83],
    [-0.16, 1.50, -3.22],
    [-0.14, 1.44, -2.58],
    [-0.27, 1.33, -1.92],
    [-0.39, 1.35, -1.25],
  ];
  const reinRightPts = [
    [0.092, 1.61, -3.83],
    [0.16, 1.50, -3.22],
    [0.14, 1.44, -2.58],
    [0.02, 1.33, -1.92],
    [-0.14, 1.35, -1.25],
  ];
  addMesh(body, makeTube(reinLeftPts, 0.011, 20, 6), reinMat);
  addMesh(body, makeTube(reinRightPts, 0.011, 20, 6), reinMat);

  // ========== 5. 双大十六辐铁箍木轮（轮心 y = 0.725m，外铁瓦半径 0.716m -> 轮底稳踏 y = +0.01m 绝不陷地！） ==========
  addMesh(root, new THREE.CylinderGeometry(0.054, 0.054, 1.98, 10), ebonyMat, [0, 0.725, 0.46], [0, 0, Math.PI * 0.5]);
  const buildSpokedWheel = (sideX) => {
    const wPivot = new THREE.Group();
    wPivot.position.set(sideX, 0.725, 0.46);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.044, 8, 28), ebonyMat);
    rim.rotation.y = Math.PI * 0.5;
    rim.castShadow = true;
    wPivot.add(rim);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.702, 0.014, 6, 28), ironMat);
    tire.rotation.y = Math.PI * 0.5;
    wPivot.add(tire);
    addMesh(wPivot, new THREE.CylinderGeometry(0.096, 0.112, 0.22, 12), ebonyMat, [0, 0, 0], [0, 0, Math.PI * 0.5]);
    addMesh(wPivot, new THREE.CylinderGeometry(0.056, 0.072, 0.08, 10), bronzeMat, [Math.sign(sideX) * 0.13, 0, 0], [0, 0, Math.PI * 0.5]);
    const spokeGeo = new THREE.CylinderGeometry(0.016, 0.022, 1.29, 6);
    for (let s = 0; s < 8; s++) {
      const ang = (s / 8) * Math.PI;
      addMesh(wPivot, spokeGeo, cedarWarmMat, [0, 0, 0], [ang, 0, 0]);
    }
    root.add(wPivot);
    return wPivot;
  };
  const wheelL = buildSpokedWheel(-0.92);
  const wheelR = buildSpokedWheel(0.92);
  for (const sx of [-1, 1]) {
    const fenderPts = [];
    for (let k = 0; k <= 10; k++) {
      const a = -Math.PI * 0.36 + (k / 10) * Math.PI * 0.72;
      fenderPts.push([sx * 0.87, 0.725 + Math.cos(a) * 0.79, 0.46 + Math.sin(a) * 0.79]);
    }
    addMesh(body, makeTube(fenderPts, 0.032, 14, 6), lacquerMat);
  }

  // ========== 6. 装配主角级精雕双关节奔行骏马（蹄底严贴 y=0.00，位于 z = -2.56 牵引双辕！） ==========
  const horseRig = buildHeroSongHorse({ leatherMat, bronzeMat, silkCrimsonMat });
  horseRig.group.position.set(0, 0, -2.56);
  root.add(horseRig.group);

  scene.add(root);
  const asset = {
    root,
    body,
    driverGroup,
    wheelL,
    wheelR,
    curtainL,
    curtainR,
    lanternPivot,
    lanternMat,
    horseRig,
    sculptedMat: null,
    seat,
    sculptedWheelR: 0.72,
  };

  // Switch the frame, wheels, team and passenger anchor as one unit.
  if (typeof window !== 'undefined') {
    asset.ready = Promise.all([loadRealSongCarriagePack(), loadRiverHorses(), loadRealSongHumanPack()]).then(([cPack,horses,people])=>{
      const cEntry = cPack?.['carriage-noble-pavilion'];
      if (!cEntry?.geometry) return;
      const sc = 1.10;
      const cMat = createSongCarriagePBRMaterial(cEntry.srcMaterial, {
        isInstanced: false,
        hasTintZone: false,
        wheelCenterY: cEntry.wheelCenterY,
        wheelCenterZ: cEntry.wheelCenterZ,
        wheelRadius: cEntry.wheelRadius,
        wheelMinX: cEntry.wheelMinX,
        carriageKey: 'player-noble-pavilion',
      });
      const mesh = new THREE.Mesh(cEntry.geometry.clone(), cMat);
      mesh.name = 'player-sculpted-song-carriage';
      mesh.rotation.y = Math.PI; // 局部 +Z 车辕翻转对齐主角座驾 -Z 前进方向！
      mesh.scale.setScalar(sc);
      mesh.position.set(0,0,.46+(cEntry.wheelCenterZ??0)*sc);
      mesh.castShadow=mesh.receiveShadow=true;
      return precompileObjectAsync(mesh).then(() => {
        root.add(mesh);

        body.visible = false;
        wheelL.visible = false;
        wheelR.visible = false;
        driverGroup.position.set(0,.14,-.58);
        root.add(driverGroup);
        mountPlayerTeam(asset,mesh,cEntry,horses,people,surface);
        asset.sculptedMat = cMat;
        asset.sculptedWheelR = (cEntry.wheelRadius ?? 0.66) * sc;
      });
    }).catch(error => console.warn('使用备用马车模型', error));
  }

  return asset;
}

// 三个可步行世界共用键位。行走允许后退，御剑时 S 只刹车。
export function travelKeys(keys, flight) {
  const up = keys.has('Space') || keys.has('KeyE');
  const back = keys.has('KeyS');
  return {
    forward: Number(keys.has('KeyW')) - Number(!flight && back),
    brake: back,
    turn: Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')),
    pitch: Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')),
    lift: Number(up) - Number(keys.has('KeyQ') || keys.has('KeyC')),
    boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    jump: keys.has('Space'),
  };
}

export function createXianxiaTouringController({
  scene,
  sim,
  heroPlayer,
  effects = null,
  surfaceYAt,
  treadPatchAt = null,
  waterYAt = () => 0,
  isWaterAt,
  isWalkWaterAt = null,
  extraObstacleAt = null,
  resolveActorCollision = null,
  maxBounds = [-2720, 2720, -2720, 2720],
  onToast = () => {},
  onModeChange = () => {},
  flightKeyHint = 'F',
  coachKeyHint = 'C',
  pedestrianOnly = null,
}) {
  let mode = 'flight'; // 'flight' | 'walk' | 'boat' | 'carriage'
  let waterWalking = false;
  let walkVelY = 0;
  let prevJumpHeld = false;
  let jumpBufferTimer = 0;
  let coyoteTimer = 0;
  let airJumpsLeft = 0;
  let boatSpeed = 0;
  let boatYawVel = 0;
  let boatAutoCruise = false;
  let carriageSpeed = 0;
  let carriageAutoCruise = false;
  let carriageTravel = 0;
  let carriagePitch = 0;
  let horseTurnSmooth = 0;
  let stepDistAccum = 0;
  let stepFootSide = 1;
  let standRippleTimer = 0;
  let sprayCarry = 0;
  let rippleCursor = 0;
  let waterWalkToastCooldown = 0;
  let cliffToastCooldown = 0;
  let bankToastCooldown = 0;
  let randSeed = 133791;

  let lotusVfx = null;
  let ripples = null;
  let glideRibbons = null;
  let sprayPool = null;
  let skiffAsset = null;
  let carriageAsset = null;

  const waterWakeState = {
    active: false,
    mode: 'flight',
    x: 0,
    z: 0,
    dirX: 0,
    dirZ: -1,
    speed: 0,
    boost: 0,
    halfWidth: 0.45,
    strength: 0,
  };

  function nextRand() {
    randSeed = (randSeed * 1664525 + 1013904223) >>> 0;
    return randSeed / 4294967296;
  }

  function ensureAssets() {
    if (!lotusVfx) {
      lotusVfx = buildTSLLotusWaterSeal();
      scene.add(lotusVfx.group);
    }
    if (!ripples) {
      ripples = buildTSLWaterRipplePool(scene);
    }
    if (!glideRibbons) {
      glideRibbons = buildWaterGlideRibbons(scene);
    }
    if (!sprayPool) {
      sprayPool = buildWaterSprayPool(scene);
    }
    if (!skiffAsset) {
      skiffAsset = buildPlayerSkiff(scene);
    }
  }

  function spawnRipple(x, y, z, {
    baseScale = 0.72,
    growScale = 2.6,
    maxAge = 1.25,
    opacity = 0.58,
    foamTint = 0.0,
  } = {}) {
    if (!ripples) return;
    const item = ripples[rippleCursor++ % ripples.length];
    item.age = 0;
    item.maxAge = maxAge;
    item.baseScale = baseScale;
    item.growScale = growScale;
    item.peakOpacity = opacity;
    item.uProgress.value = 0;
    item.uAlpha.value = opacity;
    item.uTintMix.value = foamTint;
    item.mesh.position.set(x, y + 0.055, z);
    item.mesh.scale.setScalar(baseScale);
    item.mesh.visible = true;
  }

  function updateRipples(dt) {
    if (!ripples) return;
    for (let i = 0; i < ripples.length; i++) {
      const r = ripples[i];
      if (!r.mesh.visible) continue;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.mesh.visible = false;
        r.uAlpha.value = 0;
        continue;
      }
      const u = r.age / r.maxAge;
      const sc = r.baseScale + Math.pow(u, 0.82) * r.growScale;
      r.mesh.scale.setScalar(sc);
      r.uProgress.value = u;
      const fadeIn = Math.min(1, u * 6.0);
      const fadeOut = Math.pow(Math.max(0, 1 - u), 1.45);
      r.uAlpha.value = r.peakOpacity * fadeIn * fadeOut;
    }
  }

  function spawnSpray(x, y, z, vx, vy, vz, maxLife = 0.55, size = 0.12) {
    if (!sprayPool) return;
    const pt = sprayPool.particles[sprayPool.cursor++ % SPRAY_COUNT];
    pt.life = maxLife;
    pt.maxLife = maxLife;
    pt.x = x;
    pt.y = y;
    pt.z = z;
    pt.vx = vx;
    pt.vy = vy;
    pt.vz = vz;
    pt.size = size;
  }

  function updateSprayPool(dt) {
    if (!sprayPool) return;
    const { inst, particles, dummy } = sprayPool;
    let active = 0;
    for (let i = 0; i < SPRAY_COUNT; i++) {
      const pt = particles[i];
      if (pt.life <= 0) continue;
      pt.life -= dt;
      if (pt.life <= 0) continue;
      pt.vy -= 7.8 * dt;
      const drag = Math.exp(-2.2 * dt);
      pt.vx *= drag;
      pt.vz *= drag;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      const u = 1 - pt.life / pt.maxLife;
      const sc = pt.size * Math.sin(u * Math.PI) * 1.15;
      if (sc <= 0.008) continue;
      dummy.position.set(pt.x, pt.y, pt.z);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      inst.setMatrixAt(active++, dummy.matrix);
    }
    inst.count = active;
    inst.visible = active > 0;
    if (active > 0) inst.instanceMatrix.needsUpdate = true;
  }

  function clearGlideRibbons() {
    if (!glideRibbons) return;
    glideRibbons.count = 0;
    glideRibbons.mesh.visible = false;
    glideRibbons.geo.setDrawRange(0, 0);
  }

  function updateGlideRibbons(dt, elapsed, active, x, y, z, rx, rz, speed) {
    if (!glideRibbons) return;
    glideRibbons.uTime.value = elapsed;
    if (active && speed > 0.8) {
      const prev = glideRibbons.count > 0
        ? glideRibbons.samples[(glideRibbons.head - 1 + RIBBON_SAMPLES) % RIBBON_SAMPLES]
        : null;
      const moveD = prev ? Math.hypot(x - prev.x, z - prev.z) : 99;
      if (!prev || moveD >= 0.28 || prev.age > 0.045) {
        const s = glideRibbons.samples[glideRibbons.head];
        s.x = x;
        s.y = y;
        s.z = z;
        s.rx = rx;
        s.rz = rz;
        s.age = 0;
        glideRibbons.head = (glideRibbons.head + 1) % RIBBON_SAMPLES;
        glideRibbons.count = Math.min(RIBBON_SAMPLES, glideRibbons.count + 1);
      }
    }
    for (let i = 0; i < glideRibbons.count; i++) {
      const idx = (glideRibbons.head - 1 - i + RIBBON_SAMPLES) % RIBBON_SAMPLES;
      glideRibbons.samples[idx].age += dt;
    }
    if (!active && glideRibbons.count > 0) {
      const newest = glideRibbons.samples[(glideRibbons.head - 1 + RIBBON_SAMPLES) % RIBBON_SAMPLES];
      if (newest.age > 0.75) {
        clearGlideRibbons();
        return;
      }
    }
    if (glideRibbons.count < 2) {
      glideRibbons.mesh.visible = false;
      glideRibbons.geo.setDrawRange(0, 0);
      return;
    }

    const posAttr = glideRibbons.posAttr;
    const uvAttr = glideRibbons.uvAttr;
    const maxAge = 0.78;
    let vIdx = 0;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < glideRibbons.count - 1; i++) {
        const a = glideRibbons.samples[(glideRibbons.head - 1 - i + RIBBON_SAMPLES) % RIBBON_SAMPLES];
        const b = glideRibbons.samples[(glideRibbons.head - 2 - i + RIBBON_SAMPLES) % RIBBON_SAMPLES];
        if (a.age > maxAge && b.age > maxAge) continue;
        if (Math.hypot(b.x - a.x, b.z - a.z) > 6.5) continue;
        const uA = Math.min(1, a.age / maxAge);
        const uB = Math.min(1, b.age / maxAge);
        const latA = side * (0.24 + uA * 0.42);
        const latB = side * (0.24 + uB * 0.42);
        const hwA = 0.08 + uA * 0.14;
        const hwB = 0.08 + uB * 0.14;

        const aInX = a.x + a.rx * (latA - side * hwA), aInZ = a.z + a.rz * (latA - side * hwA);
        const aOutX = a.x + a.rx * (latA + side * hwA), aOutZ = a.z + a.rz * (latA + side * hwA);
        const bInX = b.x + b.rx * (latB - side * hwB), bInZ = b.z + b.rz * (latB - side * hwB);
        const bOutX = b.x + b.rx * (latB + side * hwB), bOutZ = b.z + b.rz * (latB + side * hwB);

        const ay = a.y + 0.065;
        const by = b.y + 0.065;

        posAttr.setXYZ(vIdx, aInX, ay, aInZ); uvAttr.setXY(vIdx, uA, 0); vIdx++;
        posAttr.setXYZ(vIdx, bInX, by, bInZ); uvAttr.setXY(vIdx, uB, 0); vIdx++;
        posAttr.setXYZ(vIdx, aOutX, ay, aOutZ); uvAttr.setXY(vIdx, uA, 1); vIdx++;

        posAttr.setXYZ(vIdx, aOutX, ay, aOutZ); uvAttr.setXY(vIdx, uA, 1); vIdx++;
        posAttr.setXYZ(vIdx, bInX, by, bInZ); uvAttr.setXY(vIdx, uB, 0); vIdx++;
        posAttr.setXYZ(vIdx, bOutX, by, bOutZ); uvAttr.setXY(vIdx, uB, 1); vIdx++;
      }
    }
    glideRibbons.geo.setDrawRange(0, vIdx);
    posAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;
    const targetOp = active ? THREE.MathUtils.clamp((speed - 0.8) / 7.0, 0, 1) * 0.54 : 0;
    glideRibbons.uOpacity.value = THREE.MathUtils.lerp(glideRibbons.uOpacity.value, targetOp, 1 - Math.exp(-dt * 8));
    glideRibbons.mesh.visible = vIdx > 0 && glideRibbons.uOpacity.value > 0.01;
  }

  function setFlightVisualsVisible(vis) {
    const hero = heroPlayer?.userData?.hero;
    if (hero?.sword) hero.sword.visible = vis;
    if (hero?.swordAura) hero.swordAura.visible = vis;
    if (typeof effects?.setActive === 'function') {
      effects.setActive(vis);
    } else if (effects) {
      if (effects.air) effects.air.visible = vis;
      if (effects.airOuter) effects.airOuter.visible = vis;
      if (effects.qiShield) effects.qiShield.visible = vis;
      if (effects.qiRings) {
        for (const r of effects.qiRings) if (r?.mesh) r.mesh.visible = vis;
      }
      if (effects.trace) effects.trace.visible = vis;
      if (effects.rippleMesh) effects.rippleMesh.visible = vis;
      if (effects.waterWake) effects.waterWake.visible = vis;
      if (effects.sprayWings) effects.sprayWings.visible = vis;
      if (effects.mist) effects.mist.visible = vis;
    }
  }

  function hitsSolidWall(nx, nz, floorY, radius = 0.48, { ignoreDynamic = false } = {}) {
    if (nx < maxBounds[0] || nx > maxBounds[1] || nz < maxBounds[2] || nz > maxBounds[3]) return true;
    const cell = sim.boxCellSize || 24;
    const gx = Math.floor(nx / cell), gz = Math.floor(nz / cell);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = sim.boxGrid?.get(`${gx + dx},${gz + dz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          if (b.isBridgeDeck && !b.deck) continue;
          if (
            nx > b.min[0] - radius && nx < b.max[0] + radius
            && nz > b.min[2] - radius && nz < b.max[2] + radius
            && floorY + STANDING_CLEARANCE > b.min[1] && floorY + 0.36 < b.max[1]
          ) {
            if (b.type === 'obb') {
              const ddx = nx - b.cx, ddz = nz - b.cz;
              const lx = ddx * b.cos - ddz * b.sin;
              const lz = ddx * b.sin + ddz * b.cos;
              if (Math.abs(lx) < b.hx + radius && Math.abs(lz) < b.hz + radius) {
                if (!b.deck || (floorY + STANDING_CLEARANCE > deckSoffit(b, lz, radius)
                    && floorY + .36 < deckTop(b, lz))) return true;
              }
            } else {
              return true;
            }
          }
        }
      }
    }
    if (sim.nonBoxColliders) {
      for (let i = 0; i < sim.nonBoxColliders.length; i++) {
        const c = sim.nonBoxColliders[i];
        if (c.type !== 'trunkGrid') continue;
        const tCell = c.cell || 16;
        const pad = radius + 0.9;
        const tx0 = Math.floor((nx - pad) / tCell);
        const tx1 = Math.floor((nx + pad) / tCell);
        const tz0 = Math.floor((nz - pad) / tCell);
        const tz1 = Math.floor((nz + pad) / tCell);
        for (let tx = tx0; tx <= tx1; tx++) {
          for (let tz = tz0; tz <= tz1; tz++) {
            const arr = c.cells.get(`${tx},${tz}`);
            if (!arr) continue;
            for (let k = 0; k < arr.length; k += 5) {
              if (floorY + 1.2 < arr[k + 2] || floorY > arr[k + 3]) continue;
              const ddx = nx - arr[k], ddz = nz - arr[k + 1];
              const hr = arr[k + 4] + radius;
              if (ddx * ddx + ddz * ddz < hr * hr) return true;
            }
          }
        }
      }
    }
    if (!ignoreDynamic && typeof extraObstacleAt === 'function' && extraObstacleAt(nx, nz, floorY, radius)) {
      return true;
    }
    if (hitsWalkablePlinthWall(nx, nz, floorY, radius)) {
      return true;
    }
    return false;
  }

  // 第三人称相机防穿模射线拉近（绝不穿进街巷屋壁、城门洞、院墙或桥腹底下！）
  function resolveCameraCollision(anchorX, anchorY, anchorZ, desiredVec) {
    clipBoom(sim,anchorX,anchorY,anchorZ,desiredVec);
    const dx = desiredVec.x - anchorX;
    const dy = desiredVec.y - anchorY;
    const dz = desiredVec.z - anchorZ;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.8) return desiredVec;
    const steps = Math.max(4, Math.ceil(Math.min(32,dist) / .42));
    let safeT = 1.0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const sx = anchorX + dx * t;
      const sy = anchorY + dy * t;
      const sz = anchorZ + dz * t;
      if (hitsSolidWall(sx, sz, sy - 0.92, 0.34, { ignoreDynamic: true })) {
        safeT = Math.max(0, (s - 1) / steps);
        break;
      }
    }
    if (safeT < 1.0) {
      desiredVec.set(anchorX + dx * safeT, anchorY + dy * safeT, anchorZ + dz * safeT);
    }
    const camSurf = Math.max(surfaceYAt(desiredVec.x, desiredVec.z), waterYAt(desiredVec.x, desiredVec.z));
    if (desiredVec.y < camSurf + 0.65) {
      desiredVec.y = camSurf + 0.65;
    }
    return clipBoom(sim,anchorX,anchorY,anchorZ,desiredVec);
  }

  // 查询可供跳跃落脚站立的低矮石阶/池帮/台面顶高（严控 b.max[1] <= refFootY + maxStepUp，绝不瞬移上高墙屋顶！）
  function sampleStandableBoxY(x, z, refFootY, maxStepUp = 0.52, pad = 0.24) {
    const cell = sim.boxCellSize || 24;
    const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
    const maxTop = refFootY + maxStepUp;
    let best = -Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = sim.boxGrid?.get(`${gx + dx},${gz + dz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          if (b.isBridgeDeck) continue;
          if (
            x >= b.min[0] - pad && x <= b.max[0] + pad
            && z >= b.min[2] - pad && z <= b.max[2] + pad
            && b.max[1] <= maxTop
            && b.max[1] > best
          ) {
            if (b.type === 'obb') {
              const ddx = x - b.cx, ddz = z - b.cz;
              const lx = ddx * b.cos - ddz * b.sin;
              const lz = ddx * b.sin + ddz * b.cos;
              if (Math.abs(lx) <= b.hx + pad && Math.abs(lz) <= b.hz + pad) best = b.max[1];
            } else {
              best = b.max[1];
            }
          }
        }
      }
    }
    return best;
  }

  function effectiveSurfaceYAt(x, z, refFootY = Infinity, maxStepUp = 0.52) {
    const baseY = surfaceYAt(x, z, refFootY);
    if (!Number.isFinite(refFootY)) return baseY;
    const boxTop = sampleStandableBoxY(x, z, refFootY, maxStepUp, 0.22);
    return boxTop > baseY ? boxTop : baseY;
  }
  if (heroPlayer?.userData?.hero) {
    // Match the visible boot, without the movement capsule's contact margin.
    effectiveSurfaceYAt.sole = (x,z,y,up=.24) => Math.max(
      surfaceYAt(x,z,y), sampleStandableBoxY(x,z,y,up,0));
    effectiveSurfaceYAt.treadPatchAt=treadPatchAt;
    heroPlayer.userData.hero.footSurfaceYAt = effectiveSurfaceYAt;
  }

  function isOnWaterSurface(x, z, refFootY = Infinity, maxStepUp = 0.45) {
    const walkWaterCheck = isWalkWaterAt || isWaterAt;
    if (!walkWaterCheck(x, z)) return false;
    const sy = effectiveSurfaceYAt(x, z, refFootY, maxStepUp);
    const wy = waterYAt(x, z);
    return sy < wy + 0.16;
  }

  function roadHeight(x, z, clearance, opts) {
    if (pedestrianOnly?.(x, z, clearance)) return NaN;
    if (x < maxBounds[0] + 12 || x > maxBounds[1] - 12 || z < maxBounds[2] + 12 || z > maxBounds[3] - 12) return NaN;
    const sy = surfaceYAt(x, z);
    if (sy < waterYAt(x, z) + 0.35 || hitsSolidWall(x, z, sy, clearance, opts)) return NaN;
    return sy;
  }
  const road = coachRoad(roadHeight);
  const staticRoad = { ignoreDynamic: true };

  function isNavigableWater(x, z, clearance = 2.4) {
    if (x < maxBounds[0] + 10 || x > maxBounds[1] - 10 || z < maxBounds[2] + 10 || z > maxBounds[3] - 10) return false;
    const wy = waterYAt(x, z);
    if (!isWaterAt(x, z)) return false;
    const checks = [
      [0, 0],
      [clearance, 0], [-clearance, 0],
      [0, clearance], [0, -clearance],
    ];
    for (let i = 0; i < checks.length; i++) {
      const cx = x + checks[i][0], cz = z + checks[i][1];
      if (!isWaterAt(cx, cz)) return false;
      if (hitsSolidWall(cx, cz, wy + 0.15, 0.72)) return false;
    }
    return true;
  }

  function emitMode() {
    onModeChange({
      mode,
      waterWalking,
      boatAutoCruise,
      carriageAutoCruise,
      label: mode === 'boat'
        ? '泛舟'
        : (mode === 'carriage' ? '乘车' : (mode === 'walk' ? (waterWalking ? '踏水' : '漫步') : '御剑')),
    });
  }

  function ensureCarriage() {
    return carriageAsset ??= buildSongRideableCarriage(scene,surfaceYAt);
  }

  // Give the capital a real team for the river and shadow passes without
  // mounting the player, moving the camera or changing the simulation.
  async function warmCarriage(x,z,draw) {
    const asset=ensureCarriage();
    await asset.ready;
    const {root}=asset;
    if(root.visible)return;
    root.position.set(x,surfaceYAt(x,z),z);
    root.rotation.set(0,Math.PI,0,'YXZ');
    root.visible=true;
    try {
      asset.syncTeam?.(0,0,0);
      draw();
    } finally {
      root.visible=false;
    }
  }

  function setMode(nextMode, { silent = false, relocate = false } = {}) {
    if (nextMode === mode) return true;
    const p = sim.state.player;
    ensureAssets();

    if (nextMode === 'flight') {
      const [x,feet,z] = p.position;
      const liftBase = Math.max(surfaceYAt(x,z,feet),waterYAt(x,z));
      const launchY = Math.max(feet+2.4, liftBase+2.8);
      // 起飞也是一次向上移动。先查全程净空，避免直接把玩家传到栈道或屋檐上。
      const ceiling = headLimit(sim,x,z,feet,.52)+STANDING_CLEARANCE;
      if (!relocate && launchY + 2.72 > ceiling) {
        if (!silent) onToast('上方空间不足，走到开阔处再御剑', 2.2);
        return false;
      }
      const prevMode = mode;
      mode = 'flight';
      waterWalking = false;
      boatAutoCruise = false;
      carriageAutoCruise = false;
      boatSpeed = 0;
      carriageSpeed = 0;
      walkVelY = 0;
      prevJumpHeld = false;
      jumpBufferTimer = 0;
      coyoteTimer = 0;
      airJumpsLeft = 0;
      waterWakeState.active = false;
      waterWakeState.mode = 'flight';
      if (lotusVfx) lotusVfx.group.visible = false;
      if (skiffAsset) skiffAsset.skiff.visible = false;
      if (carriageAsset) carriageAsset.root.visible = false;
      if (heroPlayer) heroPlayer.scale.set(1, 1, 1);
      clearGlideRibbons();
      setFlightVisualsVisible(true);
      // A warp sets its own position. Keep the old feet and avoid launching
      // through the roof while the caller saves its return point.
      if (!relocate) p.position[1] = launchY;
      p.velocity = relocate ? [0,0,0] : [Math.sin(p.yaw) * 12, 1.5, -Math.cos(p.yaw) * 12];
      p.speed = sim.forwardSpeed = relocate ? 0 : 12;
      if (!silent) {
        onToast(
          prevMode === 'boat'
            ? '收舟凌霄 · 已重返御剑飞行'
            : (prevMode === 'carriage' ? '离车凌霄 · 已重返御剑飞行' : '御剑凌空 · 已重返御剑飞行'),
          2.4,
        );
      }
      emitMode();
      return true;
    }

    if (nextMode === 'carriage') {
      ensureCarriage();
      const departure = road.start(p.position[0], p.position[2], p.yaw);
      if (!departure) {
        if (!silent) onToast(`附近没有可供车马通行的路，请靠近大道再按 ${coachKeyHint} 驾车`, 2.8);
        return false;
      }
      const {x: cx, z: cz, yaw: bestYaw} = departure;

      mode = 'carriage';
      waterWalking = false;
      boatAutoCruise = false;
      carriageAutoCruise = false;
      boatSpeed = 0;
      carriageSpeed = 2.6;
      carriagePitch = 0;
      walkVelY = 0;
      waterWakeState.active = false;
      waterWakeState.mode = 'flight';
      if (lotusVfx) lotusVfx.group.visible = false;
      if (skiffAsset) skiffAsset.skiff.visible = false;
      clearGlideRibbons();
      setFlightVisualsVisible(false);

      const sy = surfaceYAt(cx, cz);
      p.position[0] = cx;
      p.position[1] = sy;
      p.position[2] = cz;
      p.yaw = bestYaw;
      p.pitch = THREE.MathUtils.clamp(Number.isFinite(p.pitch) ? p.pitch : 0, -0.85, 0.85);
      p.bank = 0;
      p.velocity = [Math.sin(bestYaw) * carriageSpeed, 0, -Math.cos(bestYaw) * carriageSpeed];
      p.speed = carriageSpeed;
      p.boosting = false;
      sim.forwardSpeed = 0;

      carriageAsset.root.visible = true;
      carriageAsset.root.position.set(cx, sy, cz);
      carriageAsset.root.rotation.set(0, -bestYaw, 0, 'YXZ');
      carriageAsset.syncTeam?.(0,0,carriageSpeed);

      if (!silent) {
        onToast(`香车已备 · W/S 进退 · A/D 转向 · Shift 疾驰 · 空格巡游 · V 切视角 · ${coachKeyHint} 下车`, 4.4);
      }
      emitMode();
      return true;
    }

    if (nextMode === 'walk') {
      let lx = p.position[0], lz = p.position[2];
      if (mode === 'boat') {
        let shoreFound = false;
        for (const r of [6, 11, 17, 24]) {
          for (let a = 0; a < 14; a++) {
            const ang = (a / 14) * Math.PI * 2;
            const tx = lx + Math.cos(ang) * r, tz = lz + Math.sin(ang) * r;
            const ty = surfaceYAt(tx, tz);
            if (!isWaterAt(tx, tz) && !isOnWaterSurface(tx, tz) && ty >= waterYAt(tx, tz) + 0.38 && !hitsSolidWall(tx, tz, ty)) {
              lx = tx; lz = tz; shoreFound = true; break;
            }
          }
          if (shoreFound) break;
        }
      } else {
        const sy0 = surfaceYAt(lx, lz, p.position[1]);
        const wy0 = waterYAt(lx, lz);
        const onW0 = isOnWaterSurface(lx, lz);
        const floor0 = onW0 ? wy0 + 0.12 : sy0;
        if (hitsSolidWall(lx, lz, floor0)) {
          let found = false;
          for (const r of [5, 10, 18, 28, 42]) {
            for (let a = 0; a < 12; a++) {
              const ang = (a / 12) * Math.PI * 2;
              const tx = lx + Math.cos(ang) * r, tz = lz + Math.sin(ang) * r;
              const onW = isOnWaterSurface(tx, tz);
              const fy = onW ? waterYAt(tx, tz) + 0.12 : surfaceYAt(tx, tz);
              if (!hitsSolidWall(tx, tz, fy)) {
                lx = tx; lz = tz; found = true; break;
              }
            }
            if (found) break;
          }
          if (!found) {
            if (!silent) onToast('此处障碍密布，请略移身位再落地', 2.4);
            return false;
          }
        }
      }

      if (mode === 'flight' && resolveActorCollision && !isOnWaterSurface(lx,lz,p.position[1])) {
        const clear=landingBesideActors(lx,p.position[1],lz,p.yaw,
          surfaceYAt,isOnWaterSurface,hitsSolidWall,resolveActorCollision);
        if(!clear){
          if(!silent)onToast('下方人车拥挤，移到空处再收剑',2.4);
          return false;
        }
        lx=clear.x;
        lz=clear.z;
      }
      mode = 'walk';
      boatAutoCruise = false;
      carriageAutoCruise = false;
      boatSpeed = 0;
      carriageSpeed = 0;
      walkVelY = 0;
      prevJumpHeld = false;
      jumpBufferTimer = 0;
      coyoteTimer = 0.12;
      airJumpsLeft = 1;
      if (skiffAsset) skiffAsset.skiff.visible = false;
      if (carriageAsset) carriageAsset.root.visible = false;
      if (heroPlayer) heroPlayer.scale.set(1, 1, 1);
      clearGlideRibbons();
      setFlightVisualsVisible(false);

      const onW = isOnWaterSurface(lx, lz);
      const wy = waterYAt(lx, lz);
      const sy = surfaceYAt(lx, lz, p.position[1]);
      waterWalking = onW;
      p.walkAirborne = false;
      p.position[0] = lx;
      p.position[1] = onW ? wy + 0.12 : sy;
      p.position[2] = lz;
      p.velocity = [0, 0, 0];
      p.speed = 0;
      p.pitch = THREE.MathUtils.clamp(Number.isFinite(p.pitch) ? p.pitch : 0, -0.85, 0.85);
      p.bank = 0;
      p.boosting = false;
      sim.forwardSpeed = 0;

      if (lotusVfx) {
        lotusVfx.group.visible = waterWalking;
        lotusVfx.group.position.set(lx, wy + 0.055, lz);
        lotusVfx.uniforms.uOpacity.value = waterWalking ? 0.58 : 0.0;
      }
      if (waterWalking) {
        spawnRipple(lx, wy, lz, { baseScale: 0.72, growScale: 2.5, maxAge: 1.25, opacity: 0.62, foamTint: 0.0 });
      }

      if (!silent) {
        onToast(
          waterWalking
            ? `踏水凌波 · 轻功浮行水面（鼠标拖拽视角 · WASD 凌波飞渡 · Shift 疾渡 · B 召舟 · ${flightKeyHint} 御剑）`
            : `收剑落地 · 徒步漫游（鼠标拖拽视角 · WASD 行走 · Shift 疾步 · 空格跳跃 · ${flightKeyHint} 御剑）`,
          3.6,
        );
      }
      emitMode();
      return true;
    }

    if (nextMode === 'boat') {
      let bx = p.position[0], bz = p.position[2];
      let found = isNavigableWater(bx, bz, 2.2);
      if (!found) {
        for (const r of [10, 20, 34, 52, 76, 105, 140, 185, 235]) {
          for (let a = 0; a < 18; a++) {
            const ang = (a / 18) * Math.PI * 2;
            const tx = p.position[0] + Math.cos(ang) * r;
            const tz = p.position[2] + Math.sin(ang) * r;
            if (isNavigableWater(tx, tz, 2.4)) {
              bx = tx; bz = tz; found = true; break;
            }
          }
          if (found) break;
        }
      }
      if (!found) {
        if (!silent) onToast('附近 240 米内未见可航江河湖泊，请近水而行再按 B 召舟', 2.8);
        return false;
      }

      let bestYaw = p.yaw;
      let bestOpen = -1;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        let openSteps = 0;
        for (let s = 1; s <= 6; s++) {
          if (isNavigableWater(bx + Math.sin(ang) * s * 6, bz - Math.cos(ang) * s * 6, 1.8)) openSteps++;
          else break;
        }
        if (openSteps > bestOpen) { bestOpen = openSteps; bestYaw = ang; }
      }

      mode = 'boat';
      waterWalking = false;
      carriageAutoCruise = false;
      carriageSpeed = 0;
      walkVelY = 0;
      boatSpeed = 1.6;
      boatYawVel = 0;
      boatAutoCruise = false;
      if (lotusVfx) lotusVfx.group.visible = false;
      if (carriageAsset) carriageAsset.root.visible = false;
      if (heroPlayer) heroPlayer.scale.set(1, 1, 1);
      clearGlideRibbons();
      setFlightVisualsVisible(false);

      const wy = waterYAt(bx, bz);
      p.position[0] = bx;
      // 船体吃水锚定于 wy + 0.028 (scale 1.16)：龙骨深扎水下 52cm 沉稳压水绝不漂浮，实心舱底仍高于水面 16cm 绝不漏水！
      p.position[1] = wy + 0.226;
      p.position[2] = bz;
      p.yaw = bestYaw;
      p.pitch = THREE.MathUtils.clamp(Number.isFinite(p.pitch) ? p.pitch : 0, -0.85, 0.85);
      p.bank = 0;
      p.velocity = [Math.sin(bestYaw) * boatSpeed, 0, -Math.cos(bestYaw) * boatSpeed];
      p.speed = boatSpeed;
      p.boosting = false;
      sim.forwardSpeed = 0;

      if (skiffAsset) {
        skiffAsset.skiff.visible = true;
        skiffAsset.skiff.position.set(bx, wy + 0.028, bz);
        skiffAsset.skiff.rotation.set(0, -bestYaw, 0);
      }

      if (!silent) {
        onToast('青篷仙舟已渡 · 泛舟游江（鼠标拖拽视角 · W/S 进退 · A/D 掌舵 · Shift 仙风催舟 · 空格随波自流 · B 收舟御剑）', 4.0);
      }
      emitMode();
      return true;
    }
    return false;
  }

  function toggleAutoCruise() {
    if (mode === 'boat') {
      boatAutoCruise = !boatAutoCruise;
      onToast(boatAutoCruise ? '随波自流 · 已开启悠闲泛舟巡航（按空格取消）' : '已切回手摇掌舵', 2.2);
      emitMode();
    } else if (mode === 'carriage') {
      carriageAutoCruise = !carriageAutoCruise;
      onToast(carriageAutoCruise ? '车马巡城 · 已开启自动漫游街肆（按空格或 W/S 取消）' : '已切回手动驭马', 2.4);
      emitMode();
    }
  }

  function update(dt, elapsed, {
    forward = 0,
    turn = 0,
    pitchInput = 0,
    boost = false,
    jump = false,
    nightFactor = 0,
    speedScale = 1,
  } = {}) {
    updateRipples(dt);
    updateSprayPool(dt);
    waterWalkToastCooldown = Math.max(0, waterWalkToastCooldown - dt);
    cliffToastCooldown = Math.max(0, cliffToastCooldown - dt);
    bankToastCooldown = Math.max(0, bankToastCooldown - dt);

    if (mode === 'flight') {
      waterWakeState.active = false;
      waterWakeState.mode = 'flight';
      updateGlideRibbons(dt, elapsed, false, 0, 0, 0, 1, 0, 0);
      return false;
    }

    const p = sim.state.player;
    const wind = getGlobalWindState();

    if (mode === 'walk') {
      const pair=heroPlayer?.userData?.hero?.companion?.affection;
      if(pair){
        if(!pair.moving){
          // A direction held during the lift becomes the first walking
          // step. It must not put her down before either foot is raised.
          if(pair.phase!=='lift'&&pair.phase!=='lower'&&(forward||turn||jump))pair.release=true;
          forward=turn=0;
        }else{
          speedScale=.688;
          turn*=.704;
          if(turn&&!roomForTwo(sim,effectiveSurfaceYAt,...p.position,p.yaw+turn*2.05*dt,true))turn=0;
        }
        jump=boost=false;
        jumpBufferTimer=0;
      }
      const turnRate = waterWalking ? 2.15 : 2.05;
      p.yaw += turn * turnRate * dt;
      p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw));
      if (Math.abs(pitchInput) > 1e-4) {
        p.pitch = THREE.MathUtils.clamp(p.pitch + pitchInput * 1.35 * dt, -0.85, 0.85);
      } else {
        p.pitch = THREE.MathUtils.clamp(p.pitch, -0.85, 0.85);
      }

      const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      const rx = Math.cos(p.yaw), rz = Math.sin(p.yaw);

      // 采样当前脚下基准高度与真实三维起跳脚高（含低矮石阶/池帮可站立顶面！）
      const curWy = waterYAt(p.position[0], p.position[2]);
      const curOnWaterRaw = isOnWaterSurface(p.position[0], p.position[2], p.position[1], 0.48);
      const curSurfY = effectiveSurfaceYAt(p.position[0], p.position[2], p.position[1], 0.48);
      const curFloorY = curOnWaterRaw ? curWy + 0.12 : curSurfY;
      const isGroundedNow = p.position[1] <= curFloorY + 0.14 && walkVelY <= 0.25;
      const isAirborne = !isGroundedNow;
      const curFootY = Math.max(curFloorY, p.position[1]);

      // 常见动作游戏级跳跃手感：边沿触发 + 0.14s 预输入缓冲 + 0.12s 土狼时间 + 轻功二段跃（单跳 1.40m 稳上低矮台阶/越荷花池栏，二段轻功 2.65m 优雅跃出高岸河渠！）
      const jumpPressed = Boolean(jump) && !prevJumpHeld;
      prevJumpHeld = Boolean(jump);
      if (jumpPressed) jumpBufferTimer = 0.14;
      else jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);

      if (isGroundedNow) {
        coyoteTimer = 0.12;
        airJumpsLeft = 1;
      } else {
        coyoteTimer = Math.max(0, coyoteTimer - dt);
      }

      let jumpedThisFrame = false;
      if (jumpBufferTimer > 0 && coyoteTimer > 0) {
        walkVelY = waterWalking ? 8.2 : 7.4;
        coyoteTimer = 0;
        jumpBufferTimer = 0;
        airJumpsLeft = 1;
        jumpedThisFrame = true;
        if (waterWalking) {
          spawnRipple(p.position[0], curWy, p.position[2], { baseScale: 0.78, growScale: 3.4, maxAge: 1.3, opacity: 0.72, foamTint: 0.15 });
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2 + nextRand() * 0.3;
            const spd = 1.6 + nextRand() * 2.2;
            spawnSpray(p.position[0], curWy + 0.12, p.position[2], Math.cos(ang) * spd, 2.2 + nextRand() * 2.1, Math.sin(ang) * spd, 0.52, 0.11 + nextRand() * 0.05);
          }
        }
      } else if (jumpPressed && airJumpsLeft > 0 && !isGroundedNow) {
        // 空中二段轻功纵跃：轻松跨过较宽荷花池/窄渠，或由低洼城内河渠一跃登上高出河道 2.5m 的青石岸堤！
        walkVelY = 6.9;
        airJumpsLeft -= 1;
        jumpBufferTimer = 0;
        jumpedThisFrame = true;
        spawnRipple(p.position[0], p.position[1] - 0.04, p.position[2], { baseScale: 0.55, growScale: 2.2, maxAge: 0.85, opacity: 0.56, foamTint: 0.0 });
      }

      // 地面漫步严合真人真实步速 (1.62 m/s 舒缓稳步 / 4.4 m/s Shift 健步奔跑)；
      // 起跳腾空前进时赋予自然前跃初速（3.9 m/s / 疾步 5.4 m/s），确保轻松飞跃荷花池与城内窄渠！
      const airborneMove = isAirborne || jumpedThisFrame;
      const baseSpeed = waterWalking
        ? (boost ? 11.2 : 5.5)
        : (airborneMove ? (boost ? 5.4 : 3.9) : (boost ? 4.4 : 1.62));
      const goalSpeed = forward * baseSpeed * THREE.MathUtils.clamp(speedScale, 0.6, 1.4);
      let moveSpeed = goalSpeed;
      if (!waterWalking && !airborneMove && dt > 0) {
        // 沿新朝向投影实际速度。撞墙后由零重新发力，反向时先刹停。
        const previous = (p.velocity?.[0] || 0) * fx + (p.velocity?.[2] || 0) * fz;
        const braking = previous * goalSpeed <= 0 || Math.abs(previous) > Math.abs(goalSpeed);
        moveSpeed = THREE.MathUtils.damp(previous, goalSpeed, braking ? 20 : 13, dt);
        if (Math.abs(moveSpeed - goalSpeed) < .035) moveSpeed = goalSpeed;
      }
      if(pair&&!pair.moving)moveSpeed=0;
      const dx = fx * moveSpeed * dt;
      const dz = fz * moveSpeed * dt;

      // 先积分本帧竖向跳跃位移，再以最新三维脚高判定水平越障（彻底解决低矮台阶、池帮与护栏起跳后仍被地面隐形墙卡住的 Bug！）
      walkVelY -= 19.6 * dt;
      let nextFootY = p.position[1] + walkVelY * dt;
      if(walkVelY>0){
        const limit=headLimit(sim,p.position[0],p.position[2],curFootY);
        if(nextFootY>=limit){
          nextFootY=Math.max(curFootY,limit);
          walkVelY=0;
        }
      }
      const stepFootY = Math.max(curFootY, nextFootY);
      const inAirForStep = stepFootY > curFloorY + 0.10;
      // 严守高低差边界：平地/水面漫步仅允许自然迈上 <= 0.56m 低台阶与缓坡（彻底禁止在河道水面直接走上高出 2m 的岸堤路面！）；
      // 腾空跳跃时依据实时脚底高程提供 0.48m 登阶落脚容差，一跃即稳落低矮台阶、台基与河岸！
      const maxStepUp = inAirForStep ? 0.48 : 0.56;

      const canStepTo = (tx, tz) => {
        // 1) 以实时三维脚高检测实心台基侧壁：平地禁穿台腹，跃至台面高度即可稳登低矮台阶与露台！
        if (hitsWalkablePlinthWall(tx, tz, stepFootY + (inAirForStep ? 0.18 : 0), 0.42)) {
          return false;
        }
        const nextOnWater = isOnWaterSurface(tx, tz, stepFootY, maxStepUp);
        if(pair?.moving){
          if(nextOnWater)return false;
          const floor=effectiveSurfaceYAt(tx,tz,stepFootY,maxStepUp);
          if(Math.abs(floor-curFloorY)>.18||!roomForTwo(sim,effectiveSurfaceYAt,tx,floor,tz,p.yaw,true))return false;
        }
        const nextFloorY = nextOnWater
          ? waterYAt(tx, tz) + 0.12
          : effectiveSurfaceYAt(tx, tz, stepFootY, maxStepUp);
        // 2) 无论陆地还是河道水面（取消原 !curOnWater 漏洞！），凡前方路面/岸堤高于当前脚高超限均阻挡直走，需按空格跳跃或二段轻功登岸！
        if (!nextOnWater && (nextFloorY - stepFootY) > maxStepUp) {
          if (cliffToastCooldown <= 0) {
            onToast(
              curOnWaterRaw
                ? `前方岸堤高于水面，按空格跃上河岸（空中再按可二段轻功跃）或沿桥阶登岸`
                : `前方台阶或岸壁较高，按空格跳跃登临（可二段轻功跃）或按 ${flightKeyHint} 御剑`,
              2.6,
            );
            cliffToastCooldown = 5.0;
          }
          return false;
        }
        // 3) 碰撞盒按真实三维脚高检测：平地阻挡栏杆/石帮防跌入，起跳后脚越栏顶即可飞跃荷花池/窄渠与低矮台阶！
        const wallCheckY = inAirForStep ? stepFootY : Math.max(stepFootY, nextFloorY);
        return !hitsSolidWall(tx, tz, wallCheckY, inAirForStep ? 0.42 : 0.46);
      };

      // 多步细分防穿模滑移（杜绝疾步或帧波动时穿透薄院墙、桥栏、摊铺、闭合城门以及实景 NPC/车马！）
      let movedX = 0, movedZ = 0;
      const totalStep = Math.hypot(dx, dz);
      const subSteps = Math.max(1, Math.min(6, Math.ceil(totalStep / 0.28)));
      const subDx = dx / subSteps, subDz = dz / subSteps;
      // Process a stationary separation once, below. A nudge by a passer-by
      // must not become walk input, advance the stride or interrupt a greeting.
      for (let s = 0; totalStep > 1e-6 && s < subSteps; s++) {
        let stepMovedX = 0, stepMovedZ = 0;
        if (Math.abs(subDx) > 1e-6 && canStepTo(p.position[0] + subDx, p.position[2])) {
          p.position[0] += subDx;
          stepMovedX = subDx;
        }
        if (Math.abs(subDz) > 1e-6 && canStepTo(p.position[0], p.position[2] + subDz)) {
          p.position[2] += subDz;
          stepMovedZ = subDz;
        }
        // 实时人物/车马实体碰撞分离：面向行人/甲士/舞姬/马车自然绕肩滑行，严禁主角穿人！
        if (typeof resolveActorCollision === 'function') {
          const sep = resolveActorCollision(p.position[0], stepFootY, p.position[2], 0.34);
          if (sep && sep.hit) {
            const sepSafe = !hitsSolidWall(sep.x, sep.z, stepFootY, 0.36)
              && !hitsWalkablePlinthWall(sep.x, sep.z, stepFootY + (inAirForStep ? 0.18 : 0), 0.36);
            if (sepSafe) {
              // The part of the requested step that survived a body contact
              // determines propulsion. The correction itself is positional.
              const ax=stepMovedX+sep.x-p.position[0];
              const az=stepMovedZ+sep.z-p.position[2];
              stepMovedX=THREE.MathUtils.clamp(ax,Math.min(0,stepMovedX),Math.max(0,stepMovedX));
              stepMovedZ=THREE.MathUtils.clamp(az,Math.min(0,stepMovedZ),Math.max(0,stepMovedZ));
              p.position[0] = sep.x;
              p.position[2] = sep.z;
            } else if (Math.abs(stepMovedX) > 1e-6 || Math.abs(stepMovedZ) > 1e-6) {
              p.position[0] -= stepMovedX;
              p.position[2] -= stepMovedZ;
              stepMovedX = 0;
              stepMovedZ = 0;
            }
          }
        }
        movedX += stepMovedX;
        movedZ += stepMovedZ;
        if (Math.abs(stepMovedX) < 1e-6 && Math.abs(stepMovedZ) < 1e-6 && totalStep > 1e-6) break;
      }
      // 静止站立时若遇过路行人/马车贴身逼近，亦按净空软推避让防穿身
      if (totalStep <= 1e-6 && typeof resolveActorCollision === 'function') {
        const sep = resolveActorCollision(p.position[0], stepFootY, p.position[2], 0.34);
        if (sep && sep.hit) {
          const sepOnWater = !curOnWaterRaw && isOnWaterSurface(sep.x, sep.z, stepFootY, maxStepUp);
          if (!sepOnWater && !hitsSolidWall(sep.x, sep.z, stepFootY, 0.38)
              && !hitsWalkablePlinthWall(sep.x, sep.z, stepFootY + (inAirForStep ? .18 : 0), .36)) {
            p.position[0] = sep.x;
            p.position[2] = sep.z;
          }
        }
      }
      // 若不慎身处障碍体边缘（例如圣驾仪仗临近或刚闭城门），自动沿最近空地轻柔推离防卡模
      if (hitsSolidWall(p.position[0], p.position[2], stepFootY, 0.36)) {
        for (const pr of [0.65, 1.35, 2.4]) {
          let escaped = false;
          for (let k = 0; k < 8; k++) {
            const ang = (k / 8) * Math.PI * 2;
            const ex = p.position[0] + Math.cos(ang) * pr;
            const ez = p.position[2] + Math.sin(ang) * pr;
            const eSurf = effectiveSurfaceYAt(ex, ez, stepFootY, 0.56);
            if (!hitsSolidWall(ex, ez, Math.max(stepFootY, eSurf), 0.46)) {
              p.position[0] = ex;
              p.position[2] = ez;
              escaped = true;
              break;
            }
          }
          if (escaped) break;
        }
      }

      const wy = waterYAt(p.position[0], p.position[2]);
      const nowOverWater = isOnWaterSurface(p.position[0], p.position[2], stepFootY, maxStepUp);
      const sy = effectiveSurfaceYAt(p.position[0], p.position[2], stepFootY, maxStepUp);
      const hSpeed = dt > 1e-4 ? Math.hypot(movedX, movedZ) / dt : 0;
      // 凌空飞跃荷花池/窄渠时（脚底高于水面 > 0.30m）保持干爽跃姿，不中途切入踏水；仅实际落足水面时才催动「踏水凌波」！
      const nowOnWater = nowOverWater && (nextFootY <= wy + 0.30 || waterWalking);
      const glideLift = nowOnWater ? (boost && hSpeed > 5 ? 0.16 : Math.min(0.08, hSpeed * 0.008)) : 0;
      const targetFloor = nowOverWater
        ? wy + 0.14 + glideLift + Math.sin(elapsed * 3.8) * 0.025
        : sy;

      if (nowOnWater !== waterWalking) {
        waterWalking = nowOnWater;
        if (waterWalking && waterWalkToastCooldown <= 0) {
          onToast('踏水凌波 · 催动轻功浮行水面，步步生莲（Shift 凌波飞渡 · 空格跃上河岸）', 2.8);
          waterWalkToastCooldown = 9.0;
        }
        emitMode();
      }

      // Follow a descending tread while grounded. Larger drops and actual
      // jumps keep their ballistic trajectory, including at the water line.
      const followStair=isGroundedNow&&!jumpedThisFrame&&!curOnWaterRaw&&!nowOverWater
        &&walkVelY<=0&&p.position[1]-targetFloor<=.342;
      p.position[1] = followStair?targetFloor:nextFootY;
      if (p.position[1] <= targetFloor) {
        p.position[1] = targetFloor;
        airJumpsLeft = 1;
        coyoteTimer = 0.12;
        if (walkVelY < -2.2 && nowOverWater) {
          if (!waterWalking) {
            waterWalking = true;
            emitMode();
          }
          spawnRipple(p.position[0], wy, p.position[2], { baseScale: 0.85, growScale: 3.8, maxAge: 1.4, opacity: 0.76, foamTint: 0.25 });
          for (let k = 0; k < 12; k++) {
            const ang = (k / 12) * Math.PI * 2 + nextRand() * 0.3;
            const spd = 1.8 + nextRand() * 2.6;
            spawnSpray(p.position[0], wy + 0.12, p.position[2], Math.cos(ang) * spd, 2.0 + nextRand() * 1.9, Math.sin(ang) * spd, 0.55, 0.12 + nextRand() * 0.06);
          }
        }
        walkVelY = 0;
      }

      // 动画使用完成地形碰撞后的接地状态。跳到最高点时竖直速度也接近 0。
      const drop = p.position[1] - targetFloor;
      p.walkAirborne = walkVelY > 0 || drop > (p.walkAirborne ? 0.001 : 0.14);
      if (jumpedThisFrame) p.walkJumpId = (p.walkJumpId ?? 0) + 1;
      p.velocity = [dt > 1e-4 ? movedX / dt : 0, walkVelY, dt > 1e-4 ? movedZ / dt : 0];
      p.speed = hSpeed;
      p.bank = THREE.MathUtils.lerp(p.bank || 0, waterWalking ? -turn * (boost ? 0.28 : 0.20) : 0, 1 - Math.exp(-8 * dt));
      p.boosting = waterWalking && boost && hSpeed > 4;

      const altAboveWater = Math.max(0, p.position[1] - wy);
      const nearSurface = THREE.MathUtils.clamp(1 - altAboveWater / 3.2, 0, 1);

      // 更新「踏水凌波」柔和青玉莲华水印 + 步步生莲水波 + 流风双丝水雾带 + 飞溅水珠！
      if (lotusVfx) {
        lotusVfx.group.visible = waterWalking && nearSurface > 0.05;
        if (lotusVfx.group.visible) {
          lotusVfx.group.position.set(p.position[0], wy + 0.052, p.position[2]);
          const sc = (0.94 + Math.sin(elapsed * 3.6) * 0.05 + Math.min(0.28, hSpeed * 0.016)) * (0.75 + 0.25 * nearSurface);
          lotusVfx.group.scale.setScalar(sc);
          lotusVfx.uniforms.uTime.value = elapsed;
          lotusVfx.uniforms.uSpeed.value = hSpeed;
          lotusVfx.uniforms.uNight.value = nightFactor;
          lotusVfx.uniforms.uOpacity.value = (0.48 + nightFactor * 0.16 + Math.min(0.18, hSpeed * 0.012)) * nearSurface;
        }
      }

      updateGlideRibbons(dt, elapsed, waterWalking && nearSurface > 0.25, p.position[0], wy, p.position[2], rx, rz, hSpeed);

      if (waterWalking && nearSurface > 0.2) {
        stepDistAccum += Math.hypot(movedX, movedZ);
        standRippleTimer += dt;
        const stepThreshold = boost ? 1.45 : 1.12;
        if (stepDistAccum >= stepThreshold || standRippleTimer >= 0.92) {
          const footLat = hSpeed > 0.6 ? stepFootSide * 0.26 : 0;
          stepFootSide = -stepFootSide;
          spawnRipple(
            p.position[0] + rx * footLat,
            wy,
            p.position[2] + rz * footLat,
            {
              baseScale: hSpeed > 0.6 ? 0.56 : 0.68,
              growScale: boost ? 3.2 : 2.35,
              maxAge: boost ? 1.15 : 1.35,
              opacity: hSpeed > 0.6 ? 0.62 : 0.44,
              foamTint: boost ? 0.35 : 0.12,
            },
          );
          stepDistAccum = 0;
          standRippleTimer = 0;
        }

        // 疾渡水面时激起晶莹飞溅水珠
        if (hSpeed > 1.8) {
          sprayCarry += (6 + hSpeed * (boost ? 2.4 : 1.45)) * dt;
          while (sprayCarry >= 1) {
            sprayCarry -= 1;
            const side = nextRand() < 0.5 ? -1 : 1;
            const sx = p.position[0] + rx * side * (0.18 + nextRand() * 0.22) - fx * (0.15 + nextRand() * 0.35);
            const sz = p.position[2] + rz * side * (0.18 + nextRand() * 0.22) - fz * (0.15 + nextRand() * 0.35);
            const outSpd = 0.7 + nextRand() * (1.2 + hSpeed * 0.12);
            spawnSpray(
              sx,
              wy + 0.10,
              sz,
              rx * side * outSpd - fx * (hSpeed * 0.18),
              1.1 + nextRand() * (1.2 + hSpeed * 0.08),
              rz * side * outSpd - fz * (hSpeed * 0.18),
              0.38 + nextRand() * 0.28,
              0.085 + nextRand() * 0.06,
            );
          }
        }
      }

      // 实时输出水波尾迹状态供江河着色器雕刻真实分波水纹！
      waterWakeState.active = waterWalking && nearSurface > 0.15;
      waterWakeState.mode = 'waterwalk';
      waterWakeState.x = p.position[0] + fx * 0.35;
      waterWakeState.z = p.position[2] + fz * 0.35;
      waterWakeState.dirX = fx;
      waterWakeState.dirZ = fz;
      waterWakeState.speed = hSpeed;
      waterWakeState.boost = boost ? 1 : 0;
      waterWakeState.halfWidth = boost ? 0.48 : 0.34;
      waterWakeState.strength = waterWalking ? (0.55 + Math.min(0.45, hSpeed * 0.04)) * nearSurface : 0;
      return true;
    }

    if (mode === 'boat') {
      // 真实宋式木舟重船舵效阻尼（大惯量缓舵、松键优雅水滑止转，彻底告别快艇急甩！）
      const targetYawVel = turn * (0.46 + 0.16 * Math.min(1, Math.abs(boatSpeed) / 3.8));
      boatYawVel += (targetYawVel - boatYawVel) * (1 - Math.exp(-2.2 * dt));
      p.yaw += boatYawVel * dt;
      p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw));
      if (Math.abs(pitchInput) > 1e-4) {
        p.pitch = THREE.MathUtils.clamp(p.pitch + pitchInput * 1.15 * dt, -0.85, 0.85);
      } else {
        p.pitch = THREE.MathUtils.clamp(p.pitch, -0.85, 0.85);
      }

      // 诗意摇橹慢航手感（常速 3.1 m/s ≈ 11 km/h 悠然画舫、顺风催橹 5.4 m/s、随波自流 2.2 m/s，长惯性水阻缓启缓停！）
      const boatScale = THREE.MathUtils.clamp(speedScale, 0.85, 1.15);
      const oarPulse = 1.0 + Math.sin(elapsed * 2.15) * 0.045; // 摇橹轻推节律
      let targetSpeed = 0;
      let speedTau = 0.52; // 松键后顺水滑行缓停
      if (forward > 0.05) {
        boatAutoCruise = false;
        targetSpeed = (boost ? 5.4 : 3.1) * boatScale * oarPulse;
        speedTau = boost ? 1.15 : 0.82;
      } else if (forward < -0.05) {
        boatAutoCruise = false;
        targetSpeed = -1.45;
        speedTau = 1.65;
      } else if (boatAutoCruise) {
        targetSpeed = 2.2 * boatScale * oarPulse;
        speedTau = 0.75;
      }
      boatSpeed += (targetSpeed - boatSpeed) * (1 - Math.exp(-speedTau * dt));

      const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      const rx = Math.cos(p.yaw), rz = Math.sin(p.yaw);
      const stepX = fx * boatSpeed * dt;
      const stepZ = fz * boatSpeed * dt;
      const bowX = p.position[0] + stepX + fx * 2.5;
      const bowZ = p.position[2] + stepZ + fz * 2.5;

      let movedX = 0, movedZ = 0;
      if (isNavigableWater(p.position[0] + stepX, p.position[2] + stepZ, 2.0) && isNavigableWater(bowX, bowZ, 1.4)) {
        p.position[0] += stepX;
        p.position[2] += stepZ;
        movedX = stepX;
        movedZ = stepZ;
      } else {
        let slid = false;
        if (Math.abs(stepX) > 1e-4 && isNavigableWater(p.position[0] + stepX, p.position[2], 1.8)) {
          p.position[0] += stepX * 0.72;
          movedX = stepX * 0.72;
          slid = true;
        } else if (Math.abs(stepZ) > 1e-4 && isNavigableWater(p.position[0], p.position[2] + stepZ, 1.8)) {
          p.position[2] += stepZ * 0.72;
          movedZ = stepZ * 0.72;
          slid = true;
        }
        if (!slid) {
          boatSpeed *= 0.45;
          if (boatAutoCruise) p.yaw += 0.65 * dt;
          if (bankToastCooldown <= 0 && !boatAutoCruise) {
            onToast(`前方近岸或桥墩，请拨舵转向或按 ${flightKeyHint} 登岸漫步`, 2.2);
            bankToastCooldown = 4.2;
          }
        }
      }

      const wy = waterYAt(p.position[0], p.position[2]);
      const wStr = wind.strength || 0.2;
      const heave = Math.sin(elapsed * (1.45 + wStr * 0.85)) * (0.018 + wStr * 0.026);
      const roll = Math.sin(elapsed * (1.25 + wStr * 0.75)) * (0.014 + wStr * 0.020) - boatYawVel * 0.042;
      const pitchWave = Math.cos(elapsed * (1.10 + wStr * 0.65)) * (0.010 + wStr * 0.016) - Math.max(0, boatSpeed) * 0.0025;
      const absSpd = Math.abs(boatSpeed);

      if (skiffAsset) {
        skiffAsset.skiff.visible = true;
        // 船底吃水沉稳压水（wy + 0.028 + heave）：龙骨深扎水下 52cm，实心舱底仍高于水面 16cm 严丝合缝绝不漏水！
        skiffAsset.skiff.position.set(p.position[0], wy + 0.028 + heave, p.position[2]);
        skiffAsset.skiff.rotation.set(pitchWave, -p.yaw, roll, 'YXZ');
        skiffAsset.bowLanternMat.emissiveIntensity = 0.42 + nightFactor * 1.45 + Math.sin(elapsed * 4.5) * 0.08;
        // 船艏轻柔分水涟漪（收敛幅度与白沫透明度，呈现乌篷摇橹静水行舟质感而非快艇白浪！）
        const ws = skiffAsset.wakeSkirt;
        const wakeAlpha = THREE.MathUtils.clamp((absSpd - 0.6) / 4.8, 0, 1) * (boost ? 0.44 : 0.30);
        ws.uTime.value = elapsed;
        ws.uSpeed.value = absSpd;
        ws.uOpacity.value = wakeAlpha;
        ws.mesh.visible = wakeAlpha > 0.02;
        ws.mesh.scale.set(0.76 + Math.min(0.28, absSpd * 0.036), 1, 0.68 + Math.min(0.36, absSpd * 0.044));
      }

      // 主角稳立实心船首甲板 (wy + 0.028 + 0.171 * 1.16 + heave = wy + 0.226 + heave)
      p.position[1] = wy + 0.226 + heave;
      p.velocity = [dt > 1e-4 ? movedX / dt : 0, 0, dt > 1e-4 ? movedZ / dt : 0];
      p.speed = absSpd;
      p.bank = roll;
      p.boosting = boost && boatSpeed > 4.2;

      // 船行水波涟漪 + 轻缓船艏水花（仅顺风疾航 >3.2m/s 偶溅细碎水珠，绝无快艇狂飙水柱！）
      stepDistAccum += Math.hypot(movedX, movedZ);
      standRippleTimer += dt;
      if (stepDistAccum >= 2.6) {
        spawnRipple(p.position[0] + fx * 3.4, wy, p.position[2] + fz * 3.4, {
          baseScale: 0.90,
          growScale: 3.6 + Math.min(1.5, absSpd * 0.14),
          maxAge: 2.0,
          opacity: Math.min(0.46, 0.22 + absSpd * 0.032),
          foamTint: 0.55,
        });
        spawnRipple(p.position[0] - fx * 3.2, wy, p.position[2] - fz * 3.2, {
          baseScale: 0.98,
          growScale: 4.1 + Math.min(1.7, absSpd * 0.16),
          maxAge: 2.3,
          opacity: Math.min(0.42, 0.18 + absSpd * 0.028),
          foamTint: 0.62,
        });
        stepDistAccum = 0;
        standRippleTimer = 0;
      } else if (absSpd < 0.8 && standRippleTimer >= 1.75) {
        spawnRipple(p.position[0], wy, p.position[2], {
          baseScale: 1.5,
          growScale: 2.6,
          maxAge: 2.3,
          opacity: 0.24,
          foamTint: 0.55,
        });
        standRippleTimer = 0;
      }

      if (absSpd > 3.2) {
        sprayCarry += ((absSpd - 2.8) * (boost ? 1.15 : 0.65)) * dt;
        while (sprayCarry >= 1) {
          sprayCarry -= 1;
          const side = nextRand() < 0.5 ? -1 : 1;
          const prowX = p.position[0] + fx * (3.2 + nextRand() * 0.9) + rx * side * (0.45 + nextRand() * 0.25);
          const prowZ = p.position[2] + fz * (3.2 + nextRand() * 0.9) + rz * side * (0.45 + nextRand() * 0.25);
          const outV = 0.55 + nextRand() * 0.65;
          spawnSpray(
            prowX,
            wy + 0.10,
            prowZ,
            rx * side * outV - fx * (absSpd * 0.12),
            0.65 + nextRand() * 0.55,
            rz * side * outV - fz * (absSpd * 0.12),
            0.35 + nextRand() * 0.22,
            0.07 + nextRand() * 0.04,
          );
        }
      }

      updateGlideRibbons(dt, elapsed, false, 0, 0, 0, 1, 0, 0);

      // 实时输出舟首破浪尾迹状态，驱动汴河与千里大江着色器生成真实凯尔文 V 字水波！
      const signDir = boatSpeed >= -0.2 ? 1 : -1;
      waterWakeState.active = true;
      waterWakeState.mode = 'boat';
      waterWakeState.x = p.position[0] + fx * (3.85 * signDir);
      waterWakeState.z = p.position[2] + fz * (3.85 * signDir);
      waterWakeState.dirX = fx * signDir;
      waterWakeState.dirZ = fz * signDir;
      waterWakeState.speed = absSpd;
      waterWakeState.boost = boost ? 1 : 0;
      waterWakeState.halfWidth = 0.72 + Math.min(0.35, absSpd * 0.025);
      waterWakeState.strength = 0.42 + Math.min(0.68, absSpd * 0.085);
      return true;
    }

    if (mode === 'carriage') {
      const steerRate = 1.62 * (0.78 + 0.22 * Math.min(1, Math.abs(carriageSpeed) / 7.5));
      const turnCoach = rate => {
        const yaw = p.yaw + rate * dt;
        if (!road.fits(p.position[0], p.position[2], yaw, staticRoad)) return false;
        p.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        return true;
      };
      if (turn) turnCoach(turn * steerRate);
      if (Math.abs(pitchInput) > 1e-4) {
        p.pitch = THREE.MathUtils.clamp(p.pitch + pitchInput * 1.15 * dt, -0.85, 0.85);
      } else {
        p.pitch = THREE.MathUtils.clamp(p.pitch, -0.85, 0.85);
      }

      let targetSpeed = 0;
      if (forward > 0.05) {
        carriageAutoCruise = false;
        targetSpeed = (boost ? 16.5 : 10.5) * THREE.MathUtils.clamp(speedScale, 0.6, 1.4);
      } else if (forward < -0.05) {
        carriageAutoCruise = false;
        targetSpeed = -4.8;
      } else if (carriageAutoCruise) {
        targetSpeed = 6.8 * THREE.MathUtils.clamp(speedScale, 0.6, 1.4);
      }
      const speedResp = (forward < -0.05 && carriageSpeed > 0.2) ? 8.8 : 4.2;
      carriageSpeed += (targetSpeed - carriageSpeed) * (1 - Math.exp(-speedResp * dt));

      const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      const stepX = fx * carriageSpeed * dt;
      const stepZ = fz * carriageSpeed * dt;
      const curY = surfaceYAt(p.position[0], p.position[2]);
      const isReversing = forward < -0.05 || carriageSpeed < -0.02;

      // 检测是否恰被行进中的圣驾卤簿/闭合城门动态包络，或因擦边陷入沟沿/桥头边缘（彻底根除桥前冲撞圣驾卡死！）
      const dynBodyNow = typeof extraObstacleAt === 'function' && extraObstacleAt(p.position[0], p.position[2], curY, 1.05);
      const dynNoseNow = typeof extraObstacleAt === 'function' && extraObstacleAt(p.position[0] + fx * coachNose, p.position[2] + fz * coachNose, curY, 0.72);
      const inDynamicNow = dynBodyNow || dynNoseNow;
      const curRoadOk = Number.isFinite(roadHeight(p.position[0], p.position[2], 0.92, staticRoad));

      const canCarriageDrive = (tx, tz) => {
        // 若已被移动中的圣驾仪仗包络，只要正在远离御道中轴 (|tx| > |curX|)、倒车退离或驶出动态障碍，立即放行动态屏障（仍严守静态坊墙/河岸/桥栏！）
        const escapingDynamic = inDynamicNow && (
          isReversing
          || Math.abs(tx) > Math.abs(p.position[0]) + 0.002
          || !extraObstacleAt(tx, tz, curY, 0.96)
        );
        return road.fits(tx, tz, p.yaw, escapingDynamic ? staticRoad : undefined);
      };

      let movedX = 0, movedZ = 0;
      const subSteps = Math.max(1, Math.min(5, Math.ceil(Math.hypot(stepX, stepZ) / 0.45)));
      const subX = stepX / subSteps, subZ = stepZ / subSteps;
      let blocked = false;
      for (let s = 0; s < subSteps; s++) {
        if (canCarriageDrive(p.position[0] + subX, p.position[2] + subZ)) {
          p.position[0] += subX;
          p.position[2] += subZ;
          movedX += subX;
          movedZ += subZ;
        } else {
          blocked = true;
          break;
        }
      }

      // 避让仪仗时也要给马蹄、两侧车轮和车尾留出落脚处。
      if (inDynamicNow) {
        const prefDir = p.position[0] >= 0 ? 1 : -1;
        const yieldStep = Math.min(0.45, 5.2 * dt);
        const safeYieldAt = (nx, nz) => road.fits(nx, nz, p.yaw, staticRoad);
        let yielded = false;
        for (const sgn of [prefDir, -prefDir]) {
          const nx = p.position[0] + sgn * yieldStep;
          const nz = p.position[2];
          if (safeYieldAt(nx, nz)) {
            p.position[0] = nx;
            movedX += sgn * yieldStep;
            yielded = true;
            break;
          }
        }
        // 桥口窄道双侧临沟栏时，沿路背离仪仗方向顺畅滑退避让，绝不原地死锁！
        if (!yielded) {
          for (const backSign of [-1, 1]) {
            const nx = p.position[0] + fx * backSign * yieldStep;
            const nz = p.position[2] + fz * backSign * yieldStep;
            if (safeYieldAt(nx, nz) && !extraObstacleAt(nx, nz, curY, 0.92)) {
              p.position[0] = nx;
              p.position[2] = nz;
              movedX += fx * backSign * yieldStep;
              movedZ += fz * backSign * yieldStep;
              yielded = true;
              break;
            }
          }
        }
        if (yielded && bankToastCooldown <= 0) {
          onToast('圣驾仪仗临近 · 香车已礼让至安全车道，可随时倒车或转向驶离', 2.8);
          bankToastCooldown = 4.5;
        }
      }

      // 应急路缘脱困：若因碰撞挤压意外偏离可行驶路面，自动向最近开阔路面平滑回正，100% 杜绝 W/S 双向锁死！
      if (!curRoadOk) {
        let rescued = false;
        for (const r of [0.85, 1.8, 3.2, 5.0]) {
          for (let a = 0; a < 12; a++) {
            const ang = (a / 12) * Math.PI * 2;
            const tx = p.position[0] + Math.cos(ang) * r;
            const tz = p.position[2] + Math.sin(ang) * r;
            if (road.fits(tx, tz, p.yaw, staticRoad) && Math.abs(surfaceYAt(tx, tz) - curY) <= .4 + r * .32) {
              const pull = Math.min(1, (6.0 * dt) / r);
              p.position[0] += (tx - p.position[0]) * pull;
              p.position[2] += (tz - p.position[2]) * pull;
              rescued = true;
              break;
            }
          }
          if (rescued) break;
        }
      }

      const stepMag = Math.hypot(stepX, stepZ);
      const movedMagPre = Math.hypot(movedX, movedZ);
      if (blocked || (carriageAutoCruise && stepMag > 0.02 && movedMagPre < stepMag * 0.35)) {
        if (carriageAutoCruise) {
          const left = road.run(p.position[0], p.position[2], p.yaw - .85, 4);
          const right = road.run(p.position[0], p.position[2], p.yaw + .85, 4);
          const rate = left > right ? -1.45 : 1.45;
          if (!turnCoach(rate) && !turnCoach(-rate)) carriageAutoCruise = false;
          carriageSpeed *= 0.65;
        } else if (blocked && !inDynamicNow) {
          carriageSpeed *= 0.15;
          if (bankToastCooldown <= 0) {
            onToast(`前方路窄 · S 倒车 · A/D 转向 · ${coachKeyHint} 下车`, 2.4);
            bankToastCooldown = 3.8;
          }
        }
      }

      const movedDist = Math.hypot(movedX, movedZ);
      const absSpd = dt > 1e-4 ? movedDist / dt : Math.abs(carriageSpeed);
      carriageTravel += (carriageSpeed >= 0 ? movedDist : -movedDist);

      // 采样前马首 (-2.4m) 与后车轴 (+0.5m) 真实路桥高程，过州桥/大虹桥自动自然仰俯贴合桥拱！
      const syCenter = surfaceYAt(p.position[0], p.position[2]);
      const syFront = surfaceYAt(p.position[0] + fx * 2.2, p.position[2] + fz * 2.2);
      const syRear = surfaceYAt(p.position[0] - fx * 0.7, p.position[2] - fz * 0.7);
      const targetRoadPitch = THREE.MathUtils.clamp(Math.atan2(syFront - syRear, 2.9), -0.34, 0.34);
      carriagePitch += (targetRoadPitch - carriagePitch) * (1 - Math.exp(-8.5 * dt));

      const moveFactor = THREE.MathUtils.clamp(absSpd / 4.5, 0, 1.2);
      const wheelJolt = Math.sin(carriageTravel * 2.9) * 0.016 * moveFactor;
      const bodyRoll = Math.sin(carriageTravel * 1.45) * 0.014 * moveFactor - turn * 0.032 * Math.min(1, absSpd / 6);

      p.position[1] = syCenter;
      p.velocity = [dt > 1e-4 ? movedX / dt : 0, 0, dt > 1e-4 ? movedZ / dt : 0];
      p.speed = absSpd;
      p.bank = bodyRoll;
      p.boosting = boost && absSpd > 11;

      if (carriageAsset) {
        carriageAsset.root.visible = true;
        carriageAsset.root.position.set(p.position[0], syCenter, p.position[2]);
        carriageAsset.root.rotation.set(carriagePitch, -p.yaw, 0, 'YXZ');

        // 车厢悬架微颠与侧倾
        carriageAsset.body.position.y = wheelJolt;
        carriageAsset.body.rotation.z = bodyRoll;
        // 双十六辐大木车轮真实物理滚动（半径 0.715m；同步驱动精雕车厢 GPU 车轮滚转！）
        const wheelRot = -carriageTravel / 0.715;
        carriageAsset.wheelL.rotation.x = wheelRot;
        carriageAsset.wheelR.rotation.x = wheelRot;
        if (carriageAsset.sculptedMat?.userData?.uWheelAngle) {
          carriageAsset.sculptedMat.userData.uWheelAngle.value = carriageTravel / (carriageAsset.sculptedWheelR || 0.72);
          carriageAsset.sculptedMat.userData.uMoveAmp.value = moveFactor;
        }
        // 束带锦帷与悬臂宫灯随车速微荡
        const swayBase = Math.sin(elapsed * 2.6 + carriageTravel * 0.75) * (0.03 + 0.045 * moveFactor);
        carriageAsset.curtainL.rotation.z = swayBase - bodyRoll * 0.6;
        carriageAsset.curtainR.rotation.z = -swayBase - bodyRoll * 0.6;
        carriageAsset.curtainL.rotation.x = 0.045 * moveFactor;
        carriageAsset.curtainR.rotation.x = 0.045 * moveFactor;
        carriageAsset.lanternPivot.rotation.x = Math.min(0.28, absSpd * 0.016) + Math.sin(elapsed * 4.2) * 0.045;
        carriageAsset.lanternPivot.rotation.z = -bodyRoll * 1.5 + Math.cos(elapsed * 3.1) * 0.035;
        carriageAsset.lanternMat.emissiveIntensity = 0.48 + nightFactor * 1.60 + Math.sin(elapsed * 4.5) * 0.08;
        // 车夫随策马微俯与随弯轻倾
        if (carriageAsset.driverGroup) {
          carriageAsset.driverGroup.rotation.x = Math.sin(carriageTravel * 2.4) * 0.030 * moveFactor + (boost ? 0.05 : 0);
          carriageAsset.driverGroup.rotation.z = -turn * 0.07;
        }
        // 主角专属高精解剖骏马：真实双关节膝/飞节弯曲对角小跑 + 昂首点头 + 随弯偏头 + 马尾拂摆！
        if(carriageAsset.syncTeam)carriageAsset.syncTeam(dt,elapsed,carriageSpeed);
        else if (carriageAsset.horseRig) {
          const hr = carriageAsset.horseRig;
          const ph = carriageTravel * 2.35;
          const gaitAmp = THREE.MathUtils.clamp(moveFactor * (boost ? 1.05 : 0.85), 0, 1.1);
          horseTurnSmooth = THREE.MathUtils.lerp(horseTurnSmooth, turn, 1 - Math.exp(-8 * dt));
          hr.group.position.y = Math.abs(Math.sin(ph)) * 0.034 * gaitAmp;
          hr.neckPivot.rotation.x = Math.sin(ph * 2.0 + 0.4) * 0.045 * gaitAmp + Math.sin(elapsed * 1.8) * 0.014;
          hr.neckPivot.rotation.y = -horseTurnSmooth * 0.22;
          hr.tailPivot.rotation.z = Math.sin(elapsed * 3.1 + ph * 0.45) * (0.055 + 0.085 * gaitAmp);
          hr.tailPivot.rotation.x = 0.05 + 0.16 * gaitAmp;
          for (let li = 0; li < hr.legs.length; li++) {
            const leg = hr.legs[li];
            const diagPhase = ((leg.sideX < 0) !== leg.isHind) ? 0.0 : Math.PI;
            const lPh = ph + diagPhase;
            const swing = Math.sin(lPh);
            const lift = Math.max(0, Math.cos(lPh));
            leg.upperPivot.rotation.x = swing * (leg.isHind ? 0.34 : 0.42) * gaitAmp;
            leg.lowerPivot.rotation.x = leg.isHind
              ? (lift * 0.50 * gaitAmp)
              : (-lift * 0.66 * gaitAmp);
          }
        }
      }

      waterWakeState.active = false;
      waterWakeState.mode = 'flight';
      updateGlideRibbons(dt, elapsed, false, 0, 0, 0, 1, 0, 0);
      return true;
    }

    return false;
  }

  function sharedRide(passenger){
    const seat=mode==='carriage'?carriageAsset?.seat:skiffAsset?.thwart;
    if(!seat||!passenger)return;
    const coach=mode==='carriage';
    seat.localToWorld(passenger.position.set(coach?.305:.296,coach?-.142:0,0));
    seat.getWorldQuaternion(passenger.quaternion);
  }

  function applyHeroPose() {
    if (mode === 'flight' || !heroPlayer) return;
    const p = sim.state.player;
    if (mode === 'boat') {
      const shared=!!heroPlayer.userData?.hero?.companion?.riding;
      if(skiffAsset?.thwart)skiffAsset.thwart.visible=shared;
      if(shared&&skiffAsset?.thwart){
        skiffAsset.thwart.localToWorld(heroPlayer.position.set(-.296,0,0));
        skiffAsset.thwart.getWorldQuaternion(heroPlayer.quaternion);
        return;
      }
      const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw);
      heroPlayer.position.set(p.position[0] + fx * 1.65, p.position[1], p.position[2] + fz * 1.65);
      heroPlayer.rotation.set(0, -p.yaw, (p.bank || 0) * 0.45, 'YXZ');
    } else if (mode === 'carriage') {
      // 由座榻本地坐标定位，坡面、转弯和车厢颠簸时乘客与车体同步。
      const seat = carriageAsset.seat;
      seat.localToWorld(heroPlayer.position.set(heroPlayer.userData?.hero?.companion?.riding?-.305:0, -0.40, 0));
      seat.getWorldQuaternion(heroPlayer.quaternion);
    } else {
      heroPlayer.scale.set(1, 1, 1);
      heroPlayer.position.fromArray(p.position);
      heroPlayer.rotation.set(0, -p.yaw, (p.bank || 0) * 0.35, 'YXZ');
      const hero=heroPlayer.userData?.hero;
      if(waterWalking&&hero?.companion?.skimming)heroPlayer.position.y+=.128;
      else if(hero)garmentSpace(sim,p,hero.walkSpace??={});
    }
  }

  function getCameraParams(cameraMode) {
    const pair=heroPlayer?.userData?.hero?.companion?.riding;
    if(pair&&cameraMode==='side'){
      if(mode==='carriage')return {dist:-3.28,height:2.285,sideOff:6.35,lookUp:1.46,fov:57};
      if(mode==='boat')return {dist:-4.17,height:2.076,sideOff:5.744,lookUp:.96,fov:49};
    }
    if(pair&&cameraMode==='follow'&&mode==='boat'){
      return {dist:6.16,height:3.226,sideOff:4.238,lookUp:1.04,lookDist:1.779,fov:55};
    }
    if (mode === 'carriage') {
      // 车厢坐乘第一人称视角：端坐锦榻正中，透过雕花门额、金丝束带锦帷、执缰车夫与双股牛皮缰绳直视《五马图》骏马与东京街景！
      if (cameraMode === 'first') {
        // Look past the coachman's shoulder. Keep the eye in the cabin
        // as it pitches up the approaches to a bridge.
        const back = carriageAsset.seat.position.z * .716;
        return { eyeOffsetFwd:-back, eyeSide:pair?-.305:.372,
          eyeHeight:carriageAsset.seat.position.y+1.21-Math.sin(carriagePitch)*back,
          dist:7.8,height:3.10,sideOff:0,lookUp:1.48,fov:68 };
      }
      if (cameraMode === 'side') return { dist: 4.8, height: 2.15, sideOff: 5.8, lookUp: 1.35, fov: 58 };
      if (cameraMode === 'aerial') return { dist: 14.0, height: 10.2, sideOff: 0, lookUp: 1.2, fov: 56 };
      return { dist: 7.8, height: 3.10, sideOff: 0, lookUp: 1.48, fov: 60 };
    }
    if (mode === 'boat') {
      if (cameraMode === 'first'&&pair) return {
        eyeOffsetFwd:1.737,eyeSide:-.345,eyeHeight:1.19,dist:9.4,height:3.55,sideOff:0,lookUp:1.18,fov:68
      };
      if (cameraMode === 'first') return { eyeOffsetFwd: 2.05, eyeHeight: 1.74, dist: 9.4, height: 3.55, sideOff: 0, lookUp: 1.35, fov: 68 };
      if (cameraMode === 'side') return { dist: 8.6, height: 3.0, sideOff: 7.4, lookUp: 1.2, fov: 60 };
      if (cameraMode === 'aerial') return { dist: 16.0, height: 11.5, sideOff: 0, lookUp: 1.0, fov: 56 };
      return { dist: 9.4, height: 3.55, sideOff: 0, lookUp: 1.35, fov: 62 };
    }
    if (mode === 'walk') {
      if (cameraMode === 'first') return { eyeOffsetFwd: 0.24, eyeHeight: SONG_METRICS.HERO_EYE_HEIGHT_M, dist: 5.2, height: 2.30, sideOff: 0, lookUp: 1.42, fov: 66 };
      if (cameraMode === 'side') return { dist: 5.2, height: 2.1, sideOff: 4.5, lookUp: 1.4, fov: 60 };
      if (cameraMode === 'aerial') return { dist: 11.5, height: 8.5, sideOff: 0, lookUp: 1.2, fov: 56 };
      return { dist: 5.2, height: 2.30, sideOff: 0, lookUp: 1.42, fov: 62 };
    }
    return null;
  }

  return {
    get mode() { return mode; },
    get isWalking() { return mode === 'walk'; },
    get isWaterWalking() { return mode === 'walk' && waterWalking; },
    get isBoating() { return mode === 'boat'; },
    get isCarriage() { return mode === 'carriage'; },
    get boatAutoCruise() { return boatAutoCruise; },
    get carriageAutoCruise() { return carriageAutoCruise; },
    getWaterWakeState: () => waterWakeState,
    resolveCameraCollision,
    warmCarriage,
    setMode,
    toggleWalk() { return setMode(mode === 'walk' ? 'flight' : 'walk'); },
    toggleBoat() { return setMode(mode === 'boat' ? 'flight' : 'boat'); },
    toggleCarriage() { return setMode(mode === 'carriage' ? 'flight' : 'carriage'); },
    toggleAutoCruise,
    update,
    applyHeroPose,
    sharedRide,
    getCameraParams,
  };
}
