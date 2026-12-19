import {renderedWorld} from './world/character-runtime.js';
import { seatOnSword } from './shared-flight.js';
import { SONG_METRICS, heroTrim } from './song-metrics.js';
import * as THREE from 'three/webgpu';
import { createSongGLTFLoader, downscaleMaterialTextures } from './gltf-loader-factory.js';
import {modelBlocks} from './tsl/surface-blocks.js';
import {supportsModelBlocks} from './tsl/webgpu-core.js';
import { createHeroMotion } from './hero-motion.js';
import { bindCapturedGaits } from './hero-walk.js';
import { HD_HERO, LEGACY_HERO, heroTextures, bindHeroDetail } from './hero-detail.js';
import { stitchSkin } from './hero-complexion.js';
import {wadingBoots} from './world/field-wading.js';
import {
  Fn,
  If,
  float,
  uniform,
  positionLocal,
  sin,
  cos,
  abs,
  max,
  pow,
  clamp as tslClamp,
  smoothstep as tslSmoothstep,
  select,
} from 'three/tsl';
import { SongStandardNodeMaterial } from './tsl/material-base.js';
import heroMeshes from './hero-assets/lixiaoyao-meshes.json' with { type: 'json' };
import heroSkin from './hero-assets/lixiaoyao-skin.json' with { type: 'json' };

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const vec3 = a => new THREE.Vector3(a[0], a[1], a[2]);
const _tmpColA = new THREE.Color();
const _tmpColB = new THREE.Color();
const _tmpColC = new THREE.Color();

function lerpPalette(stops, t) {
  const u = clamp(t, 0, 1) * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(u));
  const f = u - idx;
  _tmpColA.setHex(stops[idx]);
  _tmpColB.setHex(stops[idx + 1]);
  _tmpColC.copy(_tmpColA).lerp(_tmpColB, f);
  return [_tmpColC.r, _tmpColC.g, _tmpColC.b];
}

// ============================================================================
// 1. 3A 仙剑国风李逍遥 1024×1024 写实国风高清面庞贴图（浓密平直剑眉、狭长深邃瑞凤星目、立体眼窝山根鼻影、少年英挺薄唇！）
// ============================================================================
function createLiXiaoyaoFaceTexture() {
  const w = 1024;
  const h = 1024;
  const rgba = new Uint8Array(w * h * 4);

  const mix = THREE.MathUtils.lerp;
  const ss = THREE.MathUtils.smoothstep;

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1); // rawV=(py-0.024)/0.244: 下巴底 v=0.025, 唇线 v=0.242, 鼻尖 v=0.336, 眼线 v=0.480, 剑眉 v=0.556
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1); // rawU=0.5+px/0.208: u=0.5 正中线, 双瞳 ±0.154
      const du = u - 0.5;
      const absDu = Math.abs(du);

      // 1) 3A 仙侠健康阳光暖玉少年肤色（还原原画自然健康微暖肤质，告别死白与粉塑料感！）
      let r = 244;
      let g = 207;
      let b = 181;

      // 颧颊外侧与下颌缘自然立体修容（3A 写实国风体积感）
      const sideContour = ss(absDu, 0.25, 0.44);
      r = mix(r, 218, sideContour * 0.48);
      g = mix(g, 172, sideContour * 0.48);
      b = mix(b, 146, sideContour * 0.48);

      // 额心、眉心T区与苹果肌微光提亮
      const tZoneHi = Math.exp(-Math.pow(absDu / 0.14, 2) - Math.pow((v - 0.65) / 0.11, 2)) * 0.28
        + Math.exp(-Math.pow((absDu - 0.16) / 0.085, 2) - Math.pow((v - 0.40) / 0.065, 2)) * 0.22;
      r = mix(r, 254, tZoneHi);
      g = mix(g, 224, tZoneHi);
      b = mix(b, 200, tZoneHi);

      // 克制自然的健康少年暖桃血色（微扫颧颊与鼻尖，阳刚俊朗绝不粉腻！）
      const cheekWarm = Math.exp(-Math.pow((absDu - 0.205) / 0.095, 2) - Math.pow((v - 0.375) / 0.068, 2));
      const noseTipWarm = Math.exp(-Math.pow(absDu / 0.036, 2) - Math.pow((v - 0.342) / 0.025, 2)) * 0.50;
      const blushW = clamp(cheekWarm * 0.19 + noseTipWarm * 0.16, 0, 0.26);
      r = mix(r, 238, blushW);
      g = mix(g, 164, blushW);
      b = mix(b, 142, blushW);

      // 眉弓下「立体深邃眼窝与眉心山根三角修容」（令正面与 3/4 视角立现 3A 骨相立体感！）
      const socketShade = Math.exp(-Math.pow((absDu - 0.135) / 0.095, 2) - Math.pow((v - 0.516) / 0.034, 2)) * 0.44;
      const innerSocket = Math.exp(-Math.pow((absDu - 0.062) / 0.032, 2) - Math.pow((v - 0.514) / 0.036, 2)) * 0.56;
      const orbW = clamp(socketShade + innerSocket, 0, 0.62);
      r = mix(r, 198, orbW);
      g = mix(g, 150, orbW);
      b = mix(b, 126, orbW);

      // 2) 高挺精雕直鼻光影（山根鼻梁两侧暖褐修容 + 鼻脊象牙直高光 + 鼻翼弧影 + 鼻下立体影 + 人中微沟！）
      const noseSideShade = Math.exp(-Math.pow((absDu - 0.036) / 0.018, 2) - Math.pow((v - 0.415) / 0.078, 2));
      r = mix(r, 198, noseSideShade * 0.56);
      g = mix(g, 148, noseSideShade * 0.56);
      b = mix(b, 124, noseSideShade * 0.56);

      const noseWingShade = Math.exp(-Math.pow((absDu - 0.052) / 0.015, 2) - Math.pow((v - 0.334) / 0.017, 2));
      r = mix(r, 196, noseWingShade * 0.48);
      g = mix(g, 146, noseWingShade * 0.48);
      b = mix(b, 124, noseWingShade * 0.48);

      const noseBridgeHi = Math.exp(-Math.pow(absDu / 0.013, 2) - Math.pow((v - 0.412) / 0.078, 2));
      const noseTipHi = Math.exp(-Math.pow(absDu / 0.018, 2) - Math.pow((v - 0.344) / 0.015, 2)) * 0.55;
      const nHi = clamp(noseBridgeHi * 0.56 + noseTipHi, 0, 0.72);
      r = mix(r, 255, nHi);
      g = mix(g, 236, nHi);
      b = mix(b, 218, nHi);

      const noseUnder = Math.exp(-Math.pow(absDu / 0.036, 2) - Math.pow((v - 0.314) / 0.012, 2));
      r = mix(r, 178, noseUnder * 0.62);
      g = mix(g, 126, noseUnder * 0.62);
      b = mix(b, 104, noseUnder * 0.62);

      const nostril = Math.exp(-Math.pow((absDu - 0.026) / 0.010, 2) - Math.pow((v - 0.324) / 0.0065, 2));
      r = mix(r, 134, nostril * 0.66);
      g = mix(g, 86, nostril * 0.66);
      b = mix(b, 72, nostril * 0.66);

      // 精致浅雕人中微凹阴影（连接鼻底与上唇唇峰）
      const philtrum = Math.exp(-Math.pow(absDu / 0.014, 2) - Math.pow((v - 0.285) / 0.018, 2));
      r = mix(r, 216, philtrum * 0.32);
      g = mix(g, 172, philtrum * 0.32);
      b = mix(b, 148, philtrum * 0.32);

      // 3) 3A 仙侠男主「俊逸朗澈瑞凤星目」（远近皆神采奕奕：宽舒大瑞凤眼 + 深栗琥珀琉璃瞳 + 锐利睫线 + 双眼皮 + 卧蚕！）
      if (absDu > 0.062 && absDu < 0.270 && v > 0.425 && v < 0.556) {
        const eyeSign = du >= 0 ? 1 : -1;
        const et = (absDu - 0.075) / 0.162; // 0=锐利内眼角, 1=微挑外眼角
        const etC = clamp(et, 0, 1);
        // 俊朗灵动少年瑞凤眼弧线（既修长英武，又饱满清澈，全身远景亦明眸如星！）
        const archU = Math.sin(Math.pow(etC, 0.82) * Math.PI);
        const archL = Math.sin(Math.pow(etC, 1.06) * Math.PI);
        const vUpper = 0.478 + archU * 0.0315 + etC * 0.0085;
        const vLower = 0.476 - archL * 0.0168 + etC * 0.0080;

        // (a) 眼眶内景（洁净温润眼白 + 上睑柔影 + 琉璃深栗琥珀大虹膜 + 漆黑瞳仁 + 同向明亮日光高光）
        if (et >= 0 && et <= 1 && v >= vLower - 0.0018 && v <= vUpper + 0.0018) {
          const openMask = ss(v, vLower - 0.0018, vLower + 0.0026) * (1 - ss(v, vUpper - 0.0026, vUpper + 0.0018));
          let er = 250, eg = 247, eb = 244;
          const lidCast = 1 - ss(vUpper - v, 0.001, 0.016);
          er = mix(er, 186, lidCast * 0.56);
          eg = mix(eg, 178, lidCast * 0.58);
          eb = mix(eb, 190, lidCast * 0.48);
          const innerPink = (1 - ss(et, 0.0, 0.14)) * 0.72;
          er = mix(er, 228, innerPink);
          eg = mix(eg, 152, innerPink);
          eb = mix(eb, 142, innerPink);

          // 晶莹深栗琥珀大虹膜（沉静温柔又自带少年星光！）
          const icU = 0.154;
          const icV = 0.487;
          const signedIrisDu = du - eyeSign * icU;
          const iDx = signedIrisDu / 0.043;
          const iDy = (v - icV) / 0.040;
          const iRad = Math.hypot(iDx, iDy);
          if (iRad < 1.06) {
            const ang = Math.atan2(iDy, iDx);
            const fibers = 0.5 + 0.5 * Math.sin(ang * 34 + Math.sin(iRad * 9) * 1.2);
            const lowerGlow = clamp((-iDy) * 0.76 + 0.38, 0, 1);
            let ir = mix(28, 156, lowerGlow) + fibers * 18;
            let ig = mix(18, 94, lowerGlow) + fibers * 12;
            let ib = mix(15, 52, lowerGlow) + fibers * 7;
            // 下虹膜清澈琥珀月牙反光
            const crescent = Math.exp(-Math.pow((iRad - 0.55) / 0.20, 2)) * ss(-iDy, 0.06, 0.56);
            ir = mix(ir, 218, crescent * 0.56);
            ig = mix(ig, 148, crescent * 0.56);
            ib = mix(ib, 82, crescent * 0.56);
            // 漆黑外环与深邃瞳孔
            const limbal = ss(iRad, 0.73, 0.98);
            ir = mix(ir, 14, limbal * 0.94);
            ig = mix(ig, 10, limbal * 0.94);
            ib = mix(ib, 10, limbal * 0.94);
            const pupil = 1 - ss(iRad, 0.32, 0.44);
            ir = mix(ir, 6, pupil);
            ig = mix(ig, 5, pupil);
            ib = mix(ib, 8, pupil);
            // 上睑柔影覆瞳
            const topDark = ss(iDy, 0.12, 0.82) * 0.54;
            ir *= 1 - topDark;
            ig *= 1 - topDark;
            ib *= 1 - topDark;
            // 明澈同向日光双高光星芒
            const hl1 = 1 - ss(Math.hypot((signedIrisDu + 0.013) / 0.0102, (v - (icV + 0.010)) / 0.0086), 0.42, 1.04);
            const hl2 = 1 - ss(Math.hypot((signedIrisDu - 0.014) / 0.0054, (v - (icV - 0.010)) / 0.0048), 0.35, 1.04);
            const hl = clamp(hl1 * 0.98 + hl2 * 0.64, 0, 1);
            ir = mix(ir, 255, hl);
            ig = mix(ig, 253, hl);
            ib = mix(ib, 249, hl);

            const irisM = 1 - ss(iRad, 0.94, 1.05);
            er = mix(er, ir, irisM);
            eg = mix(eg, ig, irisM);
            eb = mix(eb, ib, irisM);
          }
          r = mix(r, er, openMask);
          g = mix(g, eg, openMask);
          b = mix(b, eb, openMask);
        }

        // (b) 锐利浓墨上眼线 + 俊逸微挑外眼尾
        if (et >= -0.04 && et <= 1.12) {
          const wingEt = clamp(et, 0, 1);
          const wingLift = Math.max(0, et - 1) * 0.025;
          const archW = Math.sin(Math.pow(wingEt, 0.82) * Math.PI);
          const vLine = 0.478 + archW * 0.0315 + wingEt * 0.0085 + wingLift;
          const thick = (0.0034 + 0.0050 * Math.pow(wingEt, 0.65)) * (1 - ss(et, 0.98, 1.11));
          const distL = Math.abs(v - (vLine + thick * 0.28));
          const lineM = (1 - ss(distL, thick * 0.45, thick * 1.25)) * ss(et, -0.04, 0.04);
          r = mix(r, 22, lineM * 0.96);
          g = mix(g, 15, lineM * 0.96);
          b = mix(b, 13, lineM * 0.96);
        }

        // (c) 清晰平行扇形双眼皮折痕 + 下睑外缘深邃眼影 + 自然少年卧蚕
        if (et >= 0.04 && et <= 1.05) {
          const vCrease = vUpper + 0.0115 + Math.sin(etC * Math.PI) * 0.0018;
          const creaseM = Math.exp(-Math.pow((v - vCrease) / 0.0021, 2))
            * ss(et, 0.04, 0.16) * (1 - ss(et, 0.88, 1.05));
          r = mix(r, 132, creaseM * 0.66);
          g = mix(g, 82, creaseM * 0.66);
          b = mix(b, 66, creaseM * 0.66);
        }
        if (et >= 0.46 && et <= 1.05) {
          const lowerM = Math.exp(-Math.pow((v - (vLower - 0.0022)) / 0.0028, 2))
            * ss(et, 0.46, 0.72) * (1 - ss(et, 0.94, 1.05));
          r = mix(r, 82, lowerM * 0.60);
          g = mix(g, 52, lowerM * 0.60);
          b = mix(b, 46, lowerM * 0.60);
        }
        if (et >= 0.14 && et <= 0.88) {
          const aegyoHi = Math.exp(-Math.pow((v - (vLower - 0.0095)) / 0.0052, 2)) * Math.sin(etC * Math.PI);
          const aegyoShade = Math.exp(-Math.pow((v - (vLower - 0.0165)) / 0.0038, 2)) * Math.sin(etC * Math.PI);
          r = mix(r, 255, aegyoHi * 0.24);
          g = mix(g, 228, aegyoHi * 0.24);
          b = mix(b, 208, aegyoHi * 0.24);
          r = mix(r, 198, aegyoShade * 0.28);
          g = mix(g, 152, aegyoShade * 0.28);
          b = mix(b, 132, aegyoShade * 0.28);
        }
      }

      // 4) 李逍遥原画灵魂「浓密英挺一字斜飞剑眉」（眉压眼黄金距、眉头丰浓、剑锋平直微扬入鬓！）
      if (absDu > 0.038 && absDu < 0.278 && v > 0.526 && v < 0.614) {
        const bt = clamp((absDu - 0.046) / 0.220, 0, 1);
        const peakLift = bt < 0.74 ? bt * 0.025 : 0.74 * 0.025 + (bt - 0.74) * 0.007;
        const vBrow = 0.550 + peakLift + Math.sin(bt * Math.PI * 0.75) * 0.0025;
        const halfH = 0.0182 * (0.96 + 0.12 * Math.sin(bt * Math.PI * 0.65)) * (1 - Math.pow(bt, 3.2) * 0.76);
        const distB = Math.abs(v - vBrow) / Math.max(0.002, halfH);
        const capInner = ss(absDu, 0.040, 0.070);
        const capOuter = 1 - ss(absDu, 0.236, 0.274);
        const hairStroke = 0.82 + 0.18 * Math.sin((v * 580 - absDu * 340) * Math.PI);
        const browM = (1 - ss(distB, 0.42, 1.06)) * capInner * capOuter * hairStroke;
        if (browM > 0.01) {
          const str = browM * (0.96 - bt * 0.08);
          r = mix(r, 32, str);
          g = mix(g, 21, str);
          b = mix(b, 17, str);
        }
      }

      // 5) 黄金比例「英俊少年自然珊瑚豆沙薄唇」（清晰俊朗唇线、微扬侠客笑意、饱满立体下唇与颏唇沟！）
      if (absDu < 0.116 && v > 0.172 && v < 0.292) {
        const mt = absDu / 0.096;
        const vMouth = 0.244 + mt * mt * 0.0072 - Math.exp(-Math.pow(absDu / 0.022, 2)) * 0.0036;
        const upperArch = 0.0160 * Math.cos(clamp(mt, 0, 1) * Math.PI * 0.5) * (0.84 + 0.24 * Math.exp(-Math.pow((absDu - 0.024) / 0.018, 2)));
        const lowerArch = 0.0210 * Math.cos(clamp(mt, 0, 1) * Math.PI * 0.5);
        if (v >= vMouth && v < vMouth + upperArch + 0.004) {
          const uLipM = (1 - ss(v - vMouth, upperArch * 0.42, upperArch + 0.003)) * (1 - ss(mt, 0.76, 1.04));
          r = mix(r, 212, uLipM * 0.64);
          g = mix(g, 124, uLipM * 0.64);
          b = mix(b, 110, uLipM * 0.64);
        }
        if (v <= vMouth && v > vMouth - lowerArch - 0.005) {
          const lLipM = (1 - ss(vMouth - v, lowerArch * 0.50, lowerArch + 0.004)) * (1 - ss(mt, 0.72, 1.04));
          r = mix(r, 224, lLipM * 0.68);
          g = mix(g, 134, lLipM * 0.68);
          b = mix(b, 120, lLipM * 0.68);
          const lipGloss = Math.exp(-Math.pow(absDu / 0.030, 2) - Math.pow((v - (vMouth - 0.0095)) / 0.0050, 2));
          r = mix(r, 254, lipGloss * 0.46);
          g = mix(g, 218, lipGloss * 0.46);
          b = mix(b, 206, lipGloss * 0.46);
        }
        const seamThick = 0.0022 + 0.0018 * Math.exp(-Math.pow((absDu - 0.088) / 0.016, 2));
        const seamM = Math.exp(-Math.pow((v - vMouth) / seamThick, 2)) * (1 - ss(mt, 0.88, 1.08));
        r = mix(r, 114, seamM * 0.86);
        g = mix(g, 52, seamM * 0.86);
        b = mix(b, 48, seamM * 0.86);
        const cornerDimple = Math.exp(-Math.pow((absDu - 0.094) / 0.015, 2) - Math.pow((v - (vMouth + 0.005)) / 0.007, 2));
        r = mix(r, 182, cornerDimple * 0.44);
        g = mix(g, 132, cornerDimple * 0.44);
        b = mix(b, 114, cornerDimple * 0.44);
        const chinDimple = Math.exp(-Math.pow(absDu / 0.048, 2) - Math.pow((v - (vMouth - 0.029)) / 0.010, 2));
        r = mix(r, 186, chinDimple * 0.50);
        g = mix(g, 138, chinDimple * 0.50);
        b = mix(b, 118, chinDimple * 0.50);
      }

      const idx = (y * w + x) * 4;
      rgba[idx] = Math.round(clamp(r, 0, 255));
      rgba[idx + 1] = Math.round(clamp(g, 0, 255));
      rgba[idx + 2] = Math.round(clamp(b, 0, 255));
      rgba[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createUniformSkinTexture() {
  const rgba = new Uint8Array([240, 202, 176, 255, 240, 202, 176, 255, 240, 202, 176, 255, 240, 202, 176, 255]);
  const tex = new THREE.DataTexture(rgba, 2, 2, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createEyeballTexture() {
  const w = 256;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const dx = (u - 0.5) * 2.0 * Math.PI;
      const dy = (v - 0.5) * Math.PI;
      const rAng = Math.hypot(dx, dy);

      let r = 250;
      let g = 247;
      let b = 244;

      const scleraEdge = THREE.MathUtils.smoothstep(rAng, 0.44, 0.96);
      r -= scleraEdge * 9;
      g -= scleraEdge * 14;
      b -= scleraEdge * 16;

      const irisR = 0.65;
      if (rAng < irisR * 1.08) {
        const rn = rAng / irisR;
        const ang = Math.atan2(dy, dx);
        const fibers = 0.5 + 0.5 * Math.sin(ang * 36 + Math.sin(rn * 10) * 1.4);
        const fineFibers = 0.5 + 0.5 * Math.cos(ang * 60 - rn * 7);

        // 仙剑李逍遥温润清亮琥珀栗棕星瞳（通透灵动、明暗过渡自然！）
        const lowerGlow = clamp((-dy / irisR) * 0.72 + 0.48, 0, 1);
        let ir = THREE.MathUtils.lerp(40, 148, lowerGlow) + fibers * 18 + fineFibers * 8;
        let ig = THREE.MathUtils.lerp(28, 96, lowerGlow) + fibers * 12 + fineFibers * 5;
        let ib = THREE.MathUtils.lerp(24, 62, lowerGlow) + fibers * 7;

        const limbal = THREE.MathUtils.smoothstep(rn, 0.72, 0.98);
        ir = THREE.MathUtils.lerp(ir, 20, limbal * 0.90);
        ig = THREE.MathUtils.lerp(ig, 14, limbal * 0.90);
        ib = THREE.MathUtils.lerp(ib, 13, limbal * 0.90);

        const pupil = 1 - THREE.MathUtils.smoothstep(rn, 0.34, 0.44);
        ir = THREE.MathUtils.lerp(ir, 8, pupil);
        ig = THREE.MathUtils.lerp(ig, 7, pupil);
        ib = THREE.MathUtils.lerp(ib, 8, pupil);

        const irisMask = 1 - THREE.MathUtils.smoothstep(rn, 0.94, 1.06);
        r = THREE.MathUtils.lerp(r, ir, irisMask);
        g = THREE.MathUtils.lerp(g, ig, irisMask);
        b = THREE.MathUtils.lerp(b, ib, irisMask);
      }

      const lidShadow = THREE.MathUtils.smoothstep(dy, 0.16, 0.42);
      r *= 1 - lidShadow * 0.22;
      g *= 1 - lidShadow * 0.24;
      b *= 1 - lidShadow * 0.20;

      const catchMain = Math.hypot(dx + 0.17, dy - 0.16);
      const catchSub = Math.hypot(dx - 0.18, dy + 0.17);
      const hi = (1 - THREE.MathUtils.smoothstep(catchMain, 0.052, 0.118)) * 0.99
        + (1 - THREE.MathUtils.smoothstep(catchSub, 0.028, 0.068)) * 0.60;
      r = clamp(r + hi * 255, 0, 255);
      g = clamp(g + hi * 252, 0, 255);
      b = clamp(b + hi * 248, 0, 255);

      const idx = (y * w + x) * 4;
      data[idx] = Math.round(r);
      data[idx + 1] = Math.round(g);
      data[idx + 2] = Math.round(b);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createSilkDamaskTextures() {
  // 512×512 宋制斜纹织金暗花绫罗贴图 + 精细法向高度凹凸（如意流云暗纹 + 细腻真丝斜纹经纬 + 若隐若现织金微芒）
  const size = 512;
  const colorData = new Uint8Array(size * size * 4);
  const bumpData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * TAU;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      // 真丝斜纹经纬编织（twill weave）
      const twill = Math.sin((x + y) * 1.18) * 0.55 + Math.sin(x * 1.65) * 0.25 + Math.cos(y * 1.65) * 0.20;
      // 宋式如意流云暗花提花纹（双层卷草流云）
      const swirlA = Math.sin(u * 4 + Math.sin(v * 3) * 1.65) * Math.cos(v * 4 - Math.cos(u * 3) * 1.45);
      const swirlB = Math.cos(u * 8 - Math.sin(v * 6) * 0.9) * Math.sin(v * 8 + Math.cos(u * 6) * 0.9);
      const ruyiCloud = THREE.MathUtils.smoothstep(swirlA * 0.72 + swirlB * 0.28, 0.14, 0.76);
      const goldThread = THREE.MathUtils.smoothstep(Math.abs(swirlA - 0.38), 0.06, 0.0) * 0.55;
      const baseLum = 236 + twill * 3.8 + ruyiCloud * 13.5;
      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round(clamp(baseLum + goldThread * 14, 212, 255));
      colorData[idx + 1] = Math.round(clamp(baseLum + goldThread * 10, 212, 255));
      colorData[idx + 2] = Math.round(clamp(baseLum - goldThread * 6, 208, 255));
      colorData[idx + 3] = 255;

      const bVal = Math.round(clamp(128 + twill * 22 + ruyiCloud * 72 + goldThread * 30, 32, 255));
      bumpData[idx] = bVal;
      bumpData[idx + 1] = bVal;
      bumpData[idx + 2] = bVal;
      bumpData[idx + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4, 4);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bump = new THREE.DataTexture(bumpData, size, size, THREE.RGBAFormat);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(4, 4);
  bump.magFilter = THREE.LinearFilter;
  bump.minFilter = THREE.LinearMipmapLinearFilter;
  bump.generateMipmaps = true;
  bump.anisotropy = 8;
  bump.needsUpdate = true;
  return { map, bump };
}

function createHairStrandTexture() {
  // 512×512 高精丝缎墨发各向异性发丝与天使环高光凹凸纹理
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * TAU;
    const sheenBand = Math.exp(-Math.pow(((y / size) - 0.34) / 0.14, 2)) * 28
      + Math.exp(-Math.pow(((y / size) - 0.68) / 0.18, 2)) * 16;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      const macroClump = Math.sin(u * 14 + Math.sin(v * 2) * 0.25) * 18;
      const midStrand = Math.sin(u * 48 + Math.sin(v * 3) * 0.32) * 24;
      const fineStrand = Math.cos(u * 116 - Math.cos(v * 2) * 0.18) * 18;
      const microStrand = Math.sin(u * 210 + v * 0.5) * 10;
      const val = Math.round(clamp(162 + macroClump + midStrand + fineStrand + microStrand + sheenBand, 58, 255));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createWovenBambooTextures() {
  // 512×512 宋制双层漆竹人字斜纹细篾编织漫反射 + 高精度压篾凹凸贴图
  const size = 512;
  const colorData = new Uint8Array(size * size * 4);
  const bumpData = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cellU = (x / size) * 34.0;
      const cellV = (y / size) * 34.0;
      const zig = Math.abs(((cellU % 2) + 2) % 2 - 1);
      const weavePhase = (cellV + zig * 1.0) % 1.0;
      const stripGap = Math.min(weavePhase, 1.0 - weavePhase);
      const stripMask = THREE.MathUtils.smoothstep(stripGap, 0.02, 0.14);
      const crossPhase = (cellU * 0.5) % 1.0;
      const crossSeam = THREE.MathUtils.smoothstep(Math.min(crossPhase, 1.0 - crossPhase), 0.01, 0.08);

      const fiber = Math.sin(x * 0.92 + y * 0.34) * 6.5 + Math.cos(x * 2.15 - y * 0.58) * 4.2;
      const stripArch = Math.sin(weavePhase * Math.PI) * 22.0;
      const checkShade = ((Math.floor(cellU) + Math.floor(cellV)) % 2 === 0) ? 7.5 : -6.0;
      const lacquerPatina = Math.sin((x / size) * TAU * 2 + (y / size) * TAU * 3) * 5.0;

      const bevelMask = 0.54 + 0.46 * stripMask * (0.86 + 0.14 * crossSeam);
      const baseLum = (184 + stripArch + fiber + checkShade + lacquerPatina) * bevelMask;
      const idx = (y * size + x) * 4;
      colorData[idx] = Math.round(clamp(baseLum * 1.07, 54, 248));
      colorData[idx + 1] = Math.round(clamp(baseLum * 0.96, 46, 232));
      colorData[idx + 2] = Math.round(clamp(baseLum * 0.70, 30, 178));
      colorData[idx + 3] = 255;

      const bVal = Math.round(clamp((72 + stripArch * 5.2 + fiber * 1.8) * bevelMask, 20, 255));
      bumpData[idx] = bVal;
      bumpData[idx + 1] = bVal;
      bumpData[idx + 2] = bVal;
      bumpData[idx + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(colorData, size, size, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bump = new THREE.DataTexture(bumpData, size, size, THREE.RGBAFormat);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(3, 3);
  bump.magFilter = THREE.LinearFilter;
  bump.minFilter = THREE.LinearMipmapLinearFilter;
  bump.generateMipmaps = true;
  bump.anisotropy = 8;
  bump.needsUpdate = true;
  return { map, bump };
}

function createGoldFiligreeBumpTexture() {
  // 256×256 宋制鎏金錾花回纹与缠枝卷云浮雕凹凸纹理
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = (y / size) * TAU;
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      const scroll = Math.sin(u * 6 + Math.sin(v * 6) * 1.4) * Math.cos(v * 6 - Math.cos(u * 6) * 1.4);
      const borderBand = (y % 64) < 5 || (y % 64) > 59 ? 1.0 : 0.0;
      const bead = borderBand * (0.5 + 0.5 * Math.sin(u * 32));
      const relief = THREE.MathUtils.smoothstep(scroll, 0.05, 0.65) * 95 + bead * 65;
      const val = Math.round(clamp(108 + relief, 40, 255));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createDamascusSteelTextures() {
  // 256×512 龙泉百炼折叠花纹钢（流水云涛锻纹 + 细密拉丝磨光）
  const w = 256, h = 512;
  const colorData = new Uint8Array(w * h * 4);
  const bumpData = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = (y / h) * TAU;
    for (let x = 0; x < w; x++) {
      const u = (x / w) * TAU;
      const warp = Math.sin(v * 7 + Math.cos(u * 3) * 1.6) * 1.5 + Math.cos(v * 15 - u * 2) * 0.7;
      const fold = 0.5 + 0.5 * Math.sin(u * 14 + warp * 4.2);
      const ripple = 0.5 + 0.5 * Math.cos(u * 28 - warp * 6.5 + v * 4);
      const brush = Math.sin(x * 1.7 + y * 0.08) * 4.5;
      const pattern = fold * 0.65 + ripple * 0.35;
      const lum = clamp(214 + (pattern - 0.5) * 38 + brush, 168, 255);
      const idx = (y * w + x) * 4;
      colorData[idx] = Math.round(lum * 0.96);
      colorData[idx + 1] = Math.round(lum * 0.99);
      colorData[idx + 2] = Math.round(clamp(lum * 1.03, 0, 255));
      colorData[idx + 3] = 255;

      const bVal = Math.round(clamp(128 + (pattern - 0.5) * 86 + brush * 2.5, 42, 240));
      bumpData[idx] = bVal;
      bumpData[idx + 1] = bVal;
      bumpData[idx + 2] = bVal;
      bumpData[idx + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(colorData, w, h, THREE.RGBAFormat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 3);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bump = new THREE.DataTexture(bumpData, w, h, THREE.RGBAFormat);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(1, 3);
  bump.magFilter = THREE.LinearFilter;
  bump.minFilter = THREE.LinearMipmapLinearFilter;
  bump.generateMipmaps = true;
  bump.anisotropy = 8;
  bump.needsUpdate = true;
  return { map, bump };
}

function createLeatherBrocadeBumpTexture() {
  // 256×256 玄青细革与暗纹锦缎腰封/长靴凹凸肌理
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const diamond = Math.abs(((x + y) % 16) - 8) + Math.abs(((x - y + 256) % 16) - 8);
      const quilt = THREE.MathUtils.smoothstep(diamond, 2, 11) * 42;
      const pore = Math.sin(x * 1.9 + Math.cos(y * 1.7) * 2.1) * 14 + Math.cos(y * 2.3 - x * 1.1) * 10;
      const val = Math.round(clamp(124 + quilt + pore, 45, 240));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

const SILK_DAMASK = createSilkDamaskTextures();
const SILK_DAMASK_TEX = SILK_DAMASK.map;
const SILK_DAMASK_BUMP = SILK_DAMASK.bump;
const GOLD_FILIGREE_BUMP = createGoldFiligreeBumpTexture();
const DAMASCUS_STEEL = createDamascusSteelTextures();
const LEATHER_BROCADE_BUMP = createLeatherBrocadeBumpTexture();

// ============================================================================
// 2. 支持水墨渐变顶点色 (colorFn) 的双面封边厚织仙衣与曲面构造器
// ============================================================================
function addMesh(parent, geometry, material, pos, scale) {
  const mesh = new THREE.Mesh(geometry, material);
  if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildAssetBufferGeometry(part) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from(part.positions), 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Float32Array.from(part.normals), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(Float32Array.from(part.uvs), 2));
  geo.setIndex(part.indices);
  return geo;
}

function parametricTube(parent, material, rows, cols, sampleFn, colorFn = null) {
  const positions = [];
  const uvs = [];
  const colors = colorFn ? [] : null;
  const indices = [];
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    for (let c = 0; c <= cols; c++) {
      const s = c / cols;
      positions.push(...sampleFn(t, s));
      uvs.push(s, t);
      if (colors) colors.push(...colorFn(t, s));
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return addMesh(parent, geo, material);
}

function solidClothShell(parent, material, rows, cols, sampleFn, thickness = 0.0048, colorFn = null, thicknessFn = null, backShade = [0.92, 0.94, 0.96]) {
  const gridCount = (rows + 1) * (cols + 1);
  const midPos = new Float32Array(gridCount * 3);
  const midUV = new Float32Array(gridCount * 2);
  const midCol = colorFn ? new Float32Array(gridCount * 3) : null;
  const halfTArr = new Float32Array(gridCount);

  let ptr = 0;
  let uvPtr = 0;
  let colPtr = 0;
  let idxPtr = 0;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    for (let c = 0; c <= cols; c++) {
      const s = c / cols;
      const [px, py, pz] = sampleFn(t, s);
      midPos[ptr++] = px;
      midPos[ptr++] = py;
      midPos[ptr++] = pz;
      midUV[uvPtr++] = s;
      midUV[uvPtr++] = t;
      if (midCol) {
        const [cr, cg, cb] = colorFn(t, s);
        midCol[colPtr++] = cr;
        midCol[colPtr++] = cg;
        midCol[colPtr++] = cb;
      }
      halfTArr[idxPtr++] = 0.5 * (thicknessFn ? thicknessFn(t, s) : thickness);
    }
  }

  const midGeo = new THREE.BufferGeometry();
  midGeo.setAttribute('position', new THREE.Float32BufferAttribute(midPos, 3));
  const sheetIndices = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      sheetIndices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  midGeo.setIndex(sheetIndices);
  midGeo.computeVertexNormals();
  const midNrm = midGeo.attributes.normal.array;

  const totalVerts = gridCount * 2;
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = midCol ? new Float32Array(totalVerts * 3) : null;

  for (let i = 0; i < gridCount; i++) {
    const x = midPos[i * 3];
    const y = midPos[i * 3 + 1];
    const z = midPos[i * 3 + 2];
    const nx = midNrm[i * 3];
    const ny = midNrm[i * 3 + 1];
    const nz = midNrm[i * 3 + 2];
    const ht = halfTArr[i];

    positions[i * 3] = x + nx * ht;
    positions[i * 3 + 1] = y + ny * ht;
    positions[i * 3 + 2] = z + nz * ht;

    const j = gridCount + i;
    positions[j * 3] = x - nx * ht;
    positions[j * 3 + 1] = y - ny * ht;
    positions[j * 3 + 2] = z - nz * ht;

    uvs[i * 2] = midUV[i * 2];
    uvs[i * 2 + 1] = midUV[i * 2 + 1];
    uvs[j * 2] = midUV[i * 2];
    uvs[j * 2 + 1] = midUV[i * 2 + 1];

    if (colors) {
      colors[i * 3] = midCol[i * 3];
      colors[i * 3 + 1] = midCol[i * 3 + 1];
      colors[i * 3 + 2] = midCol[i * 3 + 2];
      // 内衬可自定义明暗层次（衣摆柔和沉稳，斗笠内檐深邃遮阴）
      colors[j * 3] = midCol[i * 3] * backShade[0];
      colors[j * 3 + 1] = midCol[i * 3 + 1] * backShade[1];
      colors[j * 3 + 2] = midCol[i * 3 + 2] * backShade[2];
    }
  }

  const indices = [];
  for (let i = 0; i < sheetIndices.length; i += 3) {
    indices.push(sheetIndices[i], sheetIndices[i + 1], sheetIndices[i + 2]);
  }
  for (let i = 0; i < sheetIndices.length; i += 3) {
    indices.push(gridCount + sheetIndices[i], gridCount + sheetIndices[i + 2], gridCount + sheetIndices[i + 1]);
  }
  const stitchEdge = (idxA, idxB) => {
    const fA = idxA;
    const fB = idxB;
    const bA = gridCount + idxA;
    const bB = gridCount + idxB;
    indices.push(fA, bA, fB, bA, bB, fB);
  };
  for (let c = 0; c < cols; c++) stitchEdge(c + 1, c);
  const botStart = rows * (cols + 1);
  for (let c = 0; c < cols; c++) stitchEdge(botStart + c, botStart + c + 1);
  for (let r = 0; r < rows; r++) stitchEdge(r * (cols + 1), (r + 1) * (cols + 1));
  for (let r = 0; r < rows; r++) stitchEdge((r + 1) * (cols + 1) + cols, r * (cols + 1) + cols);

  midGeo.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = addMesh(parent, geo, material);
  mesh.userData.shell = {
    gridCount,
    rows,
    cols,
    halfT: thickness * 0.5,
    halfTArr,
    baseMidPos: midPos,
    baseMidNrm: Float32Array.from(midNrm),
  };
  return mesh;
}

function curveTube(parent, points, radius, material, tubularSegs = 28, radialSegs = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(vec3));
  return addMesh(parent, new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false), material);
}

function sculptedHairCluster(parent, material, controlPts, widthBase, depthBase, segs = 24, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(controlPts.map(vec3));
  const frames = curve.computeFrenetFrames(segs, false);
  return parametricTube(parent, material, segs, radial, (t, s) => {
    const p = curve.getPoint(t);
    const N = frames.normals[Math.round(t * segs)];
    const B = frames.binormals[Math.round(t * segs)];
    const profile = Math.sin(clamp(t * 0.88 + 0.12, 0, 1) * Math.PI * 0.92) * (1 - Math.pow(t, 2.2) * 0.88) + 0.06 * (1 - t);
    const a = s * TAU;
    const strandGroove = 1 + 0.08 * Math.cos(a * 3);
    const w = widthBase * profile * strandGroove;
    const d = depthBase * profile * (1 + 0.16 * Math.sin(a));
    return [
      p.x + N.x * Math.cos(a) * w + B.x * Math.sin(a) * d,
      p.y + N.y * Math.cos(a) * w + B.y * Math.sin(a) * d,
      p.z + N.z * Math.cos(a) * w + B.z * Math.sin(a) * d,
    ];
  });
}

// 3A 仙侠片状羽毛收尖发束（沿颅面法向贴合铺展，绝不扭转穿模、末端自然锐利收锋！）
function featheredHairRibbon(parent, material, controlPts, widthBase, thicknessBase = 0.0046, segs = 18, cols = 6, origin = [0, 0.155, -0.055], colorFn = null) {
  const curve = new THREE.CatmullRomCurve3(controlPts.map(vec3));
  const origV = new THREE.Vector3(...origin);
  return solidClothShell(
    parent,
    material,
    segs,
    cols,
    (t, s) => {
      const p = curve.getPoint(t);
      const tang = curve.getTangent(t).normalize();
      const outRaw = p.clone().sub(origV);
      if (outRaw.lengthSq() < 1e-6) outRaw.set(0, 0, -1);
      const out = outRaw.addScaledVector(tang, -outRaw.dot(tang));
      if (out.lengthSq() < 1e-6) out.set(0, 1, 0);
      out.normalize();
      const side = new THREE.Vector3().crossVectors(tang, out).normalize();

      const u = (s - 0.5) * 2;
      const rootScale = 0.62 + 0.38 * THREE.MathUtils.smoothstep(t, 0.0, 0.24);
      const tipTaper = 1 - Math.pow(THREE.MathUtils.smoothstep(t, 0.42, 1.0), 1.35) * 0.94;
      const halfW = widthBase * rootScale * tipTaper;
      const ridge = (1 - u * u) * thicknessBase * 1.15 * (1 - t * 0.65);
      return [
        p.x + side.x * u * halfW + out.x * ridge,
        p.y + side.y * u * halfW + out.y * ridge,
        p.z + side.z * u * halfW + out.z * ridge,
      ];
    },
    thicknessBase,
    colorFn,
    (t, s) => thicknessBase * (0.45 + 0.55 * Math.sin(clamp(s, 0.05, 0.95) * Math.PI)) * (1 - t * 0.72),
  );
}

// ============================================================================
// 3. 青霜太阿八面灵剑（修长凌厉剑身 + 纤秀流云青玉剑格 + 双垂流苏剑穗，严守境界染色契约）
// ============================================================================
function createImmortalSword(materials, dynamicRibbons) {
  const sword = new THREE.Group();
  sword.name = 'eight-bevel-immortal-sword';

  // 修长八面古仙剑比例：锋锐收尖、脊棱分明，告别笨重宽板与粗黄香蕉护手！
  const sections = [
    [-2.92, 0.000, 0.003],
    [-2.72, 0.052, 0.024],
    [-2.38, 0.116, 0.038],
    [-1.65, 0.142, 0.042],
    [-0.65, 0.154, 0.044],
    [0.38, 0.160, 0.045],
    [0.74, 0.148, 0.042],
  ];

  const positions = [];
  const uvs = [];
  const facesMain = [];
  const facesBevel = [];

  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const [z, w, h] = sections[sIdx];
    const midW = w * 0.42;
    const midH = h * 0.68;
    const vCoord = (z + 2.92) / (0.74 + 2.92);
    positions.push(
      0, h, z,
      midW, midH, z,
      w, 0.003, z,
      midW, -midH * 0.60, z,
      0, -h * 0.64, z,
      -midW, -midH * 0.60, z,
      -w, 0.003, z,
      -midW, midH, z,
    );
    for (let f = 0; f < 8; f++) {
      uvs.push(f / 8, vCoord);
    }
  }

  for (let i = 0; i < sections.length - 1; i++) {
    for (let f = 0; f < 8; f++) {
      const a = i * 8 + f;
      const b = i * 8 + ((f + 1) % 8);
      const c = (i + 1) * 8 + f;
      const d = (i + 1) * 8 + ((f + 1) % 8);
      const target = (f === 0 || f === 7 || f === 3 || f === 4) ? facesMain : facesBevel;
      target.push(a, c, b, b, c, d);
    }
  }
  const baseCap = (sections.length - 1) * 8;
  for (let f = 1; f < 7; f++) {
    facesBevel.push(baseCap, baseCap + f, baseCap + f + 1);
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  indexed.setIndex([...facesMain, ...facesBevel]);
  indexed.addGroup(0, facesMain.length, 0);
  indexed.addGroup(facesMain.length, facesBevel.length, 1);
  const bladeGeo = indexed.toNonIndexed();
  bladeGeo.computeVertexNormals();
  indexed.dispose();

  const blade = addMesh(sword, bladeGeo, [materials.silver, materials.silverShade]);
  blade.name = 'forged-eight-bevel-blade';

  // 纤细剑脊灵纹、双血槽金篆铭线与剑刃寒芒薄晕（随御剑疾驰动态流转！）
  for (const side of [-1, 1]) {
    curveTube(sword, [[side * 0.046, 0.032, -2.18], [side * 0.050, 0.033, -1.05], [side * 0.052, 0.034, 0.62]], 0.0020, materials.paleGold, 24, 6);
    curveTube(sword, [[side * 0.018, 0.041, -2.42], [side * 0.022, 0.042, -1.15], [side * 0.024, 0.042, 0.56]], 0.0014, materials.jade, 24, 5);
  }
  curveTube(sword, [[0, 0.045, -2.64], [0, 0.046, -1.35], [0, 0.046, 0.70]], 0.0026, materials.edge, 32, 6);

  // 透明剑意流光刃气薄壳（仅随速度/冲刺渐显，静悬如凝霜，疾驰如青虹！）
  const auraGeo = bladeGeo.clone();
  const auraMesh = new THREE.Mesh(auraGeo, materials.swordAura);
  auraMesh.name = 'immortal-sword-qi-aura';
  auraMesh.scale.set(1.24, 1.48, 1.015);
  auraMesh.position.set(0, 0.002, -0.02);
  auraMesh.castShadow = false;
  auraMesh.receiveShadow = false;
  sword.add(auraMesh);

  // 仙家「吞口流云青玉鎏金剑格」（双层浮雕凌厉前掠双翼 + 饕餮鎏金吞口浮雕）
  const guardShape = new THREE.Shape();
  guardShape.moveTo(0, 0.64);
  guardShape.bezierCurveTo(0.09, 0.65, 0.18, 0.59, 0.245, 0.50);
  guardShape.bezierCurveTo(0.255, 0.54, 0.22, 0.68, 0.145, 0.79);
  guardShape.bezierCurveTo(0.09, 0.84, 0.045, 0.85, 0, 0.85);
  guardShape.bezierCurveTo(-0.045, 0.85, -0.09, 0.84, -0.145, 0.79);
  guardShape.bezierCurveTo(-0.22, 0.68, -0.255, 0.54, -0.245, 0.50);
  guardShape.bezierCurveTo(-0.18, 0.59, -0.09, 0.65, 0, 0.64);
  guardShape.closePath();

  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.034,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 4,
    steps: 1,
  });
  const guard = addMesh(sword, guardGeo, materials.paleGold, [0, 0.021, 0]);
  guard.rotation.x = Math.PI * 0.5;

  // 剑格双翼镶嵌青玉雕饰与立体吞口护腭
  for (const sx of [-1, 1]) {
    addMesh(sword, new THREE.SphereGeometry(0.015, 12, 10), materials.jade, [sx * 0.145, 0.024, 0.68], [1.4, 0.55, 0.9]);
    curveTube(sword, [[sx * 0.055, 0.036, 0.64], [sx * 0.13, 0.034, 0.60], [sx * 0.21, 0.022, 0.52]], 0.0042, materials.whiteJade, 14, 6);
  }
  const swallowMask = addMesh(sword, new THREE.CylinderGeometry(0.042, 0.068, 0.15, 16), materials.paleGold, [0, 0.012, 0.63], [1.65, 0.44, 1]);
  swallowMask.rotation.x = Math.PI * 0.5;

  // 白玉剑吞口护芯与双面冰种青玉剑魄
  const collar = addMesh(sword, new THREE.CylinderGeometry(0.056, 0.078, 0.12, 18), materials.whiteJade, [0, 0.006, 0.70], [1.45, 0.52, 1]);
  collar.rotation.x = Math.PI * 0.5;
  addMesh(sword, new THREE.OctahedronGeometry(1, 2), materials.jade, [0, 0.040, 0.74], [0.044, 0.015, 0.058]);
  addMesh(sword, new THREE.OctahedronGeometry(1, 2), materials.jade, [0, -0.026, 0.74], [0.040, 0.013, 0.052]);

  // 玄青丝绦菱格缠柄 + 仰莲箍托 + 镂空玉璧剑首
  const grip = addMesh(sword, new THREE.CylinderGeometry(0.032, 0.036, 0.40, 20), materials.deepIndigo, [0, 0.008, 1.03], [1.18, 0.74, 1]);
  grip.rotation.x = Math.PI * 0.5;
  const gripNeckRing = addMesh(sword, new THREE.TorusGeometry(0.038, 0.0055, 10, 24), materials.paleGold, [0, 0.008, 0.85], [1.12, 0.76, 1]);
  const gripEndRing = addMesh(sword, new THREE.TorusGeometry(0.035, 0.0055, 10, 24), materials.paleGold, [0, 0.008, 1.21], [1.12, 0.76, 1]);
  gripNeckRing.castShadow = false;
  gripEndRing.castShadow = false;

  for (const dirSign of [-1, 1]) {
    const cordPts = [];
    for (let i = 0; i <= 72; i++) {
      const t = i / 72;
      const a = dirSign * t * TAU * 4.5;
      cordPts.push([Math.cos(a) * 0.039, 0.008 + Math.sin(a) * 0.028, 0.85 + t * 0.35]);
    }
    curveTube(sword, cordPts, 0.0038, materials.paleGold, 72, 6);
  }

  const pommelRing = addMesh(sword, new THREE.TorusGeometry(0.052, 0.011, 14, 32), materials.whiteJade, [0, 0.008, 1.28]);
  pommelRing.rotation.x = Math.PI * 0.5;
  const pommelGold = addMesh(sword, new THREE.TorusGeometry(0.034, 0.005, 12, 28), materials.paleGold, [0, 0.008, 1.28]);
  pommelGold.rotation.x = Math.PI * 0.5;
  addMesh(sword, new THREE.SphereGeometry(0.019, 18, 14), materials.jade, [0, 0.008, 1.28]);

  // 剑首随风飘逸双青玉流苏剑穗
  for (const [side, len, ph] of [[-1, 0.48, 0.6], [1, 0.42, 2.3]]) {
    const tassel = solidClothShell(
      sword,
      materials.ombreSilk,
      16,
      5,
      (t, s) => {
        const w = (0.018 + 0.009 * t) * (s - 0.5);
        return [
          side * (0.014 + t * 0.044) + w,
          0.008 - t * 0.088,
          1.33 + t * len,
        ];
      },
      0.0028,
      t => lerpPalette([0xe6f4f2, 0x6cb2b0, 0x1d5568], t),
    );
    dynamicRibbons.push({ mesh: tassel, phase: ph, amp: 0.038, length: len });
  }

  return { sword, auraMesh };
}

// ============================================================================
// 4. 3A 仙剑国风李逍遥专属精雕头面（英挺骨相少年头骨 + 1024px 写实国风五官 + 分区立体柔光法线 + 中偏分凌风高马尾！）
// ============================================================================
function buildStylizedXianxiaHeadGeometry() {
  const rows = 72;
  const cols = 80;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  const cy = 0.148;
  const cz = -0.012;

  for (let r = 0; r <= rows; r++) {
    const vLat = r / rows; // 0 = 颌底 (y=0.030), 1 = 颅顶 (y=0.266)
    const phi = (vLat - 0.5) * Math.PI;
    const cosPhi = Math.cos(phi);
    const sinPhi = Math.sin(phi);

    for (let c = 0; c <= cols; c++) {
      const uLon = c / cols;
      const az = (uLon - 0.5) * TAU; // 0 = 正前脸 (-Z), ±PI = 后脑 (+Z)
      const sinA = Math.sin(az);
      const cosA = Math.cos(az);

      const frontMask = THREE.MathUtils.smoothstep(cosA, -0.15, 0.65);
      let rx = 0.0805;
      let ry = 0.118;
      let rz = cosA >= 0 ? 0.098 : 0.095;

      // 1) 黄金中庸 3A 仙剑十九岁少年「清俊修长鹅蛋颌线 + 利落少年下巴」（既消尽婴儿肥包子脸，亦绝不削成尖锥！）
      let jawOffsetZ = 0;
      if (sinPhi < 0) {
        const tDown = -sinPhi; // 0 = 中庭眼下, 1 = 下巴底
        // 颊侧极轻微利落骨相转折（下颌角在 tDown≈0.48 处清隽不鼓腮）
        const jawCorner = Math.exp(-Math.pow((tDown - 0.48) / 0.22, 2))
          * THREE.MathUtils.smoothstep(Math.abs(sinA), 0.50, 0.90)
          * THREE.MathUtils.smoothstep(cosA, -0.35, 0.45);
        rx *= 1 + jawCorner * 0.028;

        // 黄金收束度 0.30（恰好居于 v7 过尖与 v8 过宽之间，雕出原画同款清秀英挺瓜子下颌！）
        const chinRefine = THREE.MathUtils.smoothstep(tDown, 0.42, 0.96);
        rx *= 1 - Math.pow(chinRefine, 1.25) * (0.31 * frontMask + 0.28 * (1 - frontMask));

        // 秀挺略向前展的圆润少年下巴尖（3/4 侧颜干净利落！）
        const chinPad = Math.exp(-Math.pow((tDown - 0.85) / 0.17, 2))
          * Math.pow(Math.max(0, cosA), 1.8)
          * Math.exp(-Math.pow(sinA / 0.36, 2));
        jawOffsetZ -= chinPad * 0.0145;

        const backNapeTuck = Math.pow(tDown, 1.20) * THREE.MathUtils.smoothstep(-cosA, 0.05, 0.85);
        rz *= 1 - backNapeTuck * 0.34;
      } else {
        // 额角舒展饱满
        const foreheadBroad = Math.sin(sinPhi * Math.PI) * frontMask * 0.020;
        rx *= 1 + foreheadBroad;
      }

      let px = sinA * cosPhi * rx;
      let py = cy + sinPhi * ry;
      let pz = cz - cosA * cosPhi * rz + jawOffsetZ;
      const ax = Math.abs(px);

      // 2) 立体男主眉弓骨（眉骨微隆带来真实 3A 眉眼深邃投影！）
      if (cosA > 0.35 && py > 0.146 && py < 0.176 && ax < 0.058) {
        const browRidge = Math.exp(-Math.pow((py - 0.160) / 0.0085, 2))
          * (1 - THREE.MathUtils.smoothstep(ax, 0.034, 0.056));
        pz -= browRidge * 0.0042;
      }

      // 3) 微凹立体眼窝承托面（双眼深嵌骨相之内，告别贴纸气球感！）
      if (cosA > 0.35 && py > 0.124 && py < 0.156) {
        const eyeSocket = Math.exp(-Math.pow((ax - 0.031) / 0.018, 2) - Math.pow((py - 0.140) / 0.011, 2));
        pz += eyeSocket * 0.0048;
      }

      // 4) 高挺直鼻与精致立体鼻翼（3/4 侧颜鼻梁笔直英挺！）
      if (cosA > 0.35 && py > 0.094 && py < 0.162 && ax < 0.028) {
        const noseV = clamp((0.154 - py) / 0.048, 0, 1); // 0=山根, 1=鼻尖 (y=0.106)
        const noseUp = THREE.MathUtils.smoothstep(py, 0.096, 0.107) * (1 - THREE.MathUtils.smoothstep(py, 0.149, 0.161));
        const ridgeW = THREE.MathUtils.lerp(0.0068, 0.0092, noseV);
        const noseProfile = Math.exp(-Math.pow(ax / ridgeW, 2.0)) * noseUp;
        const tipLift = Math.pow(noseV, 1.12) * 0.0165 + Math.exp(-Math.pow((py - 0.106) / 0.0075, 2)) * 0.0036;
        pz -= noseProfile * (0.0028 + tipLift);

        // 立体柔润鼻翼
        const nostrilWing = Math.exp(-Math.pow((ax - 0.0115) / 0.0054, 2) - Math.pow((py - 0.106) / 0.0050, 2));
        pz -= nostrilWing * 0.0046;
      }

      // 5) 黄金比例立体少年唇峰与颏唇沟（唇线 py=0.083，短人中 + 英挺下巴！）
      if (cosA > 0.45 && py > 0.058 && py < 0.098 && ax < 0.030) {
        const lipSpan = Math.exp(-Math.pow(ax / 0.019, 2.2));
        const upLip = Math.exp(-Math.pow((py - 0.0875) / 0.0048, 2)) * 0.0042;
        const loLip = Math.exp(-Math.pow((py - 0.0775) / 0.0054, 2)) * 0.0050;
        const lipIndent = Math.exp(-Math.pow((py - 0.0830) / 0.0024, 2)) * 0.0022;
        const mentoFold = Math.exp(-Math.pow((py - 0.0680) / 0.0055, 2)) * 0.0036;
        pz -= lipSpan * (upLip + loLip - lipIndent - mentoFold);
      }

      positions.push(px, py, pz);

      // 正面直投 1024×1024 无畸变五官 UV（184mm 紧凑构图令星目剑眉朗润大气，全身远景亦明朗俊美！）
      const frontUvBlend = THREE.MathUtils.smoothstep(cosA, -0.06, 0.24);
      const rawU = clamp(0.5 + px / 0.184, 0.02, 0.98);
      const rawV = clamp((py - 0.024) / 0.244, 0.02, 0.98);
      const uUv = THREE.MathUtils.lerp(0.03, rawU, frontUvBlend);
      const vUv = THREE.MathUtils.lerp(0.50, rawV, frontUvBlend);
      uvs.push(uUv, vUv);

      // 极柔和下颌底收暗
      const underChin = (1 - THREE.MathUtils.smoothstep(py, 0.028, 0.058)) * 0.06;
      const shade = 1.0 - underChin;
      colors.push(shade, shade * 0.99, shade * 0.98);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      const b = a + cols + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // 分区 3A 写实柔光法线迁移（颊面柔和 48% 去杂影，鼻梁/眉弓/双唇/下颌保留 80%+ 真实立体光影！）
  const posAttr = geo.attributes.position;
  const nrmAttr = geo.attributes.normal;
  const vGeo = new THREE.Vector3();
  const vSph = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i), py = posAttr.getY(i), pz = posAttr.getZ(i);
    const ax = Math.abs(px);
    const frontFace = THREE.MathUtils.smoothstep(-pz, 0.015, 0.072);
    if (frontFace <= 0.01) continue;
    const noseKeep = Math.exp(-Math.pow(ax / 0.018, 2) - Math.pow((py - 0.125) / 0.032, 2)) * 0.42;
    const browKeep = Math.exp(-Math.pow(ax / 0.056, 2) - Math.pow((py - 0.158) / 0.014, 2)) * 0.30;
    const lipKeep = Math.exp(-Math.pow(ax / 0.028, 2) - Math.pow((py - 0.082) / 0.014, 2)) * 0.32;
    const blend = clamp(frontFace * (0.48 - noseKeep - browKeep - lipKeep), 0.06, 0.48);
    vGeo.set(nrmAttr.getX(i), nrmAttr.getY(i), nrmAttr.getZ(i));
    vSph.set(px / 0.094, (py - cy) / 0.122, (pz - cz) / 0.104).normalize();
    vGeo.lerp(vSph, blend).normalize();
    nrmAttr.setXYZ(i, vGeo.x, vGeo.y, vGeo.z);
  }
  nrmAttr.needsUpdate = true;
  return geo;
}

function buildHeadAndImmortalHair(neckJoint, chestJoint, materials, dynamicShells, dynamicRibbons) {
  // 4.1 3A 仙剑国风精雕少年头面 + 健朗少年脖颈 + 精致双耳
  const headGeo = buildStylizedXianxiaHeadGeometry();
  const headPos = headGeo.attributes.position;
  const headMesh = addMesh(neckJoint, headGeo, materials.headSkin);
  headMesh.name = 'immortal-sculpted-head';

  // 健朗自然十九岁侠客脖颈（粗细适中、短促挺拔无缝衔接白衣交领，彻底消除长颈鹿颈！）
  parametricTube(neckJoint, materials.skin, 14, 26, (t, s) => {
    const a = s * TAU;
    const y = THREE.MathUtils.lerp(-0.058, 0.078, t);
    const neckCurve = Math.sin(t * Math.PI * 0.82);
    const r = THREE.MathUtils.lerp(0.058, 0.050, neckCurve);
    const zShift = THREE.MathUtils.lerp(0.008, -0.008, t);
    return [Math.sin(a) * r, y, -Math.cos(a) * r * 1.04 + zShift];
  });

  // 精致贴颅双耳（紧贴 80.5mm 修长头骨）
  for (const sx of [-1, 1]) {
    const ear = addMesh(
      neckJoint,
      new THREE.SphereGeometry(0.022, 16, 14),
      materials.skin,
      [sx * 0.081, 0.130, -0.008],
      [0.40, 1.24, 0.78],
    );
    ear.rotation.set(0.14, sx * -0.26, sx * -0.10);
    ear.castShadow = false;
  }

  // 4.2 贴合新头骨坐标系的蓬松高颅顶深栗墨发底壳（自然微开额际线，告别锯齿齐刘海！）
  const headNrm = headGeo.attributes.normal;
  const srcIdx = headGeo.index.array;
  const scalpPositions = [];
  const scalpNormals = [];
  const scalpUvs = [];
  const scalpIndices = [];

  const hairlineY = p => {
    const frontFactor = THREE.MathUtils.smoothstep(-p.z, 0.00, 0.090);
    const centerArch = Math.exp(-Math.pow((p.x + 0.004) / 0.036, 2)) * frontFactor * 0.004;
    const sideburnDrop = Math.exp(-Math.pow((Math.abs(p.x) - 0.070) / 0.020, 2))
      * Math.exp(-Math.pow((p.z + 0.054) / 0.032, 2)) * 0.042;
    const earClear = THREE.MathUtils.smoothstep(Math.abs(p.x), 0.070, 0.080)
      * Math.exp(-Math.pow((p.z + 0.008) / 0.028, 2)) * 0.052;
    const baseBack = 0.052;
    const baseFront = 0.203;
    return THREE.MathUtils.lerp(baseBack, baseFront, frontFactor) + centerArch - sideburnDrop + earClear;
  };

  for (let i = 0; i < srcIdx.length; i += 3) {
    const tri = [srcIdx[i], srcIdx[i + 1], srcIdx[i + 2]].map(vi => ({
      p: new THREE.Vector3().fromBufferAttribute(headPos, vi),
      n: new THREE.Vector3().fromBufferAttribute(headNrm, vi),
    }));
    const poly = [];
    for (let k = 0; k < 3; k++) {
      const cur = tri[k];
      const nxt = tri[(k + 1) % 3];
      const d0 = cur.p.y - hairlineY(cur.p);
      const d1 = nxt.p.y - hairlineY(nxt.p);
      if (d0 >= 0) poly.push(cur);
      if ((d0 >= 0) !== (d1 >= 0)) {
        const t = d0 / (d0 - d1);
        poly.push({
          p: cur.p.clone().lerp(nxt.p, t),
          n: cur.n.clone().lerp(nxt.n, t).normalize(),
        });
      }
    }
    if (poly.length >= 3) {
      const base = scalpPositions.length / 3;
      for (const { p, n } of poly) {
        const crownLoft = THREE.MathUtils.smoothstep(p.y, 0.14, 0.266) * 0.018;
        const puff = 0.0075 + crownLoft;
        const sx = p.x + n.x * puff;
        const sy = p.y + n.y * puff + crownLoft * 0.34;
        const sz = p.z + n.z * puff;
        scalpPositions.push(sx, sy, sz);
        scalpNormals.push(n.x, n.y, n.z);
        const az = Math.atan2(sx, -(sz + 0.012));
        scalpUvs.push((az / TAU + 0.5) * 3.0, clamp((0.29 - sy) / 0.23, 0, 1) * 1.4);
      }
      for (let k = 1; k < poly.length - 1; k++) {
        scalpIndices.push(base, base + k, base + k + 1);
      }
    }
  }
  const scalpGeo = new THREE.BufferGeometry();
  scalpGeo.setAttribute('position', new THREE.Float32BufferAttribute(scalpPositions, 3));
  scalpGeo.setAttribute('normal', new THREE.Float32BufferAttribute(scalpNormals, 3));
  scalpGeo.setAttribute('uv', new THREE.Float32BufferAttribute(scalpUvs, 2));
  scalpGeo.setIndex(scalpIndices);
  addMesh(neckJoint, scalpGeo, materials.hair);

  // 4.3 李逍遥原画同款「中偏分流云八字长刘海 + 轻盈斜掠额发 + 紧贴修容及肩长鬓发」
  const hairOrig = [0, 0.148, -0.012];
  const bangRibbons = [
    // 左额高颅顶蓬松流云大八字主刘海（自偏分缝优雅外展环抱太阳穴与修长左颊）
    { w: 0.034, th: 0.0046, mat: materials.hair, pts: [[-0.008, 0.270, -0.072], [-0.044, 0.246, -0.112], [-0.074, 0.202, -0.104], [-0.088, 0.142, -0.082], [-0.084, 0.068, -0.064]] },
    { w: 0.025, th: 0.0038, mat: materials.hairSheen, pts: [[-0.018, 0.264, -0.078], [-0.054, 0.234, -0.106], [-0.080, 0.184, -0.092], [-0.086, 0.114, -0.070]] },
    // 右额高颅顶蓬松流云大八字主刘海（潇洒外展露出浓密剑眉）
    { w: 0.034, th: 0.0046, mat: materials.hair, pts: [[0.004, 0.270, -0.072], [0.042, 0.246, -0.112], [0.072, 0.200, -0.104], [0.088, 0.140, -0.082], [0.084, 0.066, -0.064]] },
    { w: 0.025, th: 0.0038, mat: materials.hairSheen, pts: [[0.014, 0.264, -0.078], [0.052, 0.232, -0.106], [0.080, 0.182, -0.092], [0.086, 0.112, -0.070]] },
    // 额前原画标志性 5 缕轻盈空气感微弧碎发（柔和拂过上额尖与眉梢，1:1 复刻原画李逍遥微风刘海！）
    { w: 0.018, th: 0.0030, mat: materials.hairSheen, pts: [[-0.008, 0.264, -0.082], [-0.024, 0.232, -0.116], [-0.048, 0.194, -0.112], [-0.068, 0.158, -0.094]] },
    { w: 0.019, th: 0.0032, mat: materials.hair, pts: [[-0.002, 0.264, -0.082], [0.020, 0.232, -0.116], [0.046, 0.194, -0.112], [0.068, 0.156, -0.092]] },
    { w: 0.012, th: 0.0026, mat: materials.hairSheen, pts: [[0.000, 0.258, -0.086], [0.014, 0.226, -0.116], [0.028, 0.194, -0.114], [0.040, 0.168, -0.106]] },
    { w: 0.010, th: 0.0024, mat: materials.hair, pts: [[-0.006, 0.256, -0.086], [-0.002, 0.224, -0.118], [0.008, 0.194, -0.116], [0.014, 0.172, -0.111]] },
    { w: 0.011, th: 0.0024, mat: materials.hairSheen, pts: [[-0.010, 0.256, -0.086], [-0.022, 0.224, -0.117], [-0.032, 0.196, -0.115], [-0.036, 0.174, -0.110]] },
    // 原画招牌「修容及肩飘逸龙须长鬓发」（紧贴修长颌线垂落至赭黄披肩前侧！）
    { w: 0.019, th: 0.0038, mat: materials.hair, pts: [[-0.066, 0.222, -0.062], [-0.085, 0.156, -0.060], [-0.082, 0.078, -0.056], [-0.068, 0.002, -0.064], [-0.052, -0.076, -0.084]] },
    { w: 0.019, th: 0.0038, mat: materials.hair, pts: [[0.066, 0.222, -0.062], [0.085, 0.156, -0.060], [0.082, 0.078, -0.056], [0.068, 0.002, -0.064], [0.052, -0.076, -0.084]] },
    { w: 0.013, th: 0.0032, mat: materials.hairSheen, pts: [[-0.074, 0.198, -0.044], [-0.089, 0.130, -0.044], [-0.080, 0.048, -0.046], [-0.068, -0.034, -0.062]] },
    { w: 0.013, th: 0.0032, mat: materials.hairSheen, pts: [[0.074, 0.198, -0.044], [0.089, 0.130, -0.044], [0.080, 0.048, -0.046], [0.068, -0.034, -0.062]] },
    // 耳后颈侧随风飘散碎发
    { w: 0.016, th: 0.0038, mat: materials.hair, pts: [[-0.072, 0.180, 0.034], [-0.080, 0.108, 0.044], [-0.072, 0.028, 0.056]] },
    { w: 0.016, th: 0.0038, mat: materials.hair, pts: [[0.072, 0.180, 0.034], [0.080, 0.108, 0.044], [0.072, 0.028, 0.056]] },
  ];
  for (const b of bangRibbons) {
    featheredHairRibbon(neckJoint, b.mat, b.pts, b.w, b.th, 20, 6, hairOrig);
  }

  // 颅顶向上束起汇入高马尾的八缕蓬松立体发冠
  const crownSweeps = [
    [[-0.064, 0.226, -0.064], [-0.058, 0.276, -0.014], [-0.028, 0.300, 0.020], [-0.010, 0.290, 0.038]],
    [[0.064, 0.226, -0.064], [0.058, 0.276, -0.014], [0.028, 0.300, 0.020], [0.010, 0.290, 0.038]],
    [[-0.024, 0.252, -0.078], [-0.022, 0.292, -0.022], [-0.010, 0.308, 0.016], [-0.004, 0.292, 0.036]],
    [[0.024, 0.252, -0.078], [0.022, 0.292, -0.022], [0.010, 0.308, 0.016], [0.004, 0.292, 0.036]],
    [[-0.086, 0.194, -0.016], [-0.084, 0.254, 0.016], [-0.046, 0.290, 0.036], [-0.012, 0.286, 0.044]],
    [[0.086, 0.194, -0.016], [0.084, 0.254, 0.016], [0.046, 0.290, 0.036], [0.012, 0.286, 0.044]],
    [[-0.068, 0.180, 0.056], [-0.062, 0.248, 0.072], [-0.028, 0.286, 0.060], [-0.008, 0.290, 0.046]],
    [[0.068, 0.180, 0.056], [0.062, 0.248, 0.072], [0.028, 0.286, 0.060], [0.008, 0.290, 0.046]],
  ];
  crownSweeps.forEach((pts, idx) => {
    featheredHairRibbon(neckJoint, idx % 2 === 0 ? materials.hair : materials.hairSheen, pts, 0.030, 0.0056, 16, 6, hairOrig);
  });

  // 4.4 李逍遥原画灵魂剪影：「高挑蓬松冲天大马尾 + 素白轻绸束发带 + 凌风侧扬剑客长马尾」（干练英武，彻底告别正面厚重女式披发墙！）
  const ponytailJoint = new THREE.Group();
  ponytailJoint.name = 'immortal-hair-cascade-joint';
  ponytailJoint.position.set(0, 0.278, 0.036);
  neckJoint.add(ponytailJoint);

  // 原画标志性高耸圆锥蓬松束发髻（高出颅顶 ~9.2cm！）
  parametricTube(ponytailJoint, materials.hair, 14, 24, (t, s) => {
    const a = s * TAU;
    const strandFlute = 0.0032 * Math.cos(a * 7 + t * 2);
    const bulge = Math.sin(t * Math.PI * 0.92);
    const r = (0.046 * (1 - t * 0.60) + bulge * 0.017) + strandFlute;
    const y = -0.010 + t * 0.100;
    const backTilt = Math.pow(t, 1.35) * 0.022;
    return [Math.cos(a) * r, y, Math.sin(a) * r * 1.08 + backTilt];
  });
  // 素白轻绸交叠束发带（束于高马尾腰际，正视角清晰如画！）
  solidClothShell(
    ponytailJoint,
    materials.ombreSilk,
    8,
    36,
    (t, s) => {
      const a = s * TAU;
      const y = 0.016 + t * 0.024 + Math.sin(a * 2) * 0.003;
      const r = 0.052 - Math.sin(t * Math.PI) * 0.002 + 0.0018 * Math.cos(a * 3);
      return [Math.cos(a) * r, y, Math.sin(a) * r * 1.08 + 0.006];
    },
    0.0040,
    t => lerpPalette([0xf2f6f6, 0xffffff, 0xf2f6f6], t),
  );
  // 斜插羊脂白玉发簪
  const hairpin = addMesh(ponytailJoint, new THREE.CylinderGeometry(0.0026, 0.0018, 0.145, 10), materials.whiteJade, [0, 0.022, 0.006]);
  hairpin.rotation.z = Math.PI * 0.5 + 0.14;
  addMesh(ponytailJoint, new THREE.SphereGeometry(0.0046, 10, 8), materials.paleGold, [0.072, 0.032, 0.006]);

  // 高马尾顶三缕蓬松自然向后侧扬倾泻的深栗墨发
  const crestTufts = [
    [[0, 0.086, 0.016], [0.008, 0.090, 0.068], [0.028, 0.030, 0.144], [0.056, -0.095, 0.200]],
    [[-0.014, 0.076, 0.018], [-0.026, 0.070, 0.072], [-0.024, 0.010, 0.146], [-0.016, -0.108, 0.196]],
    [[0.014, 0.076, 0.018], [0.036, 0.072, 0.072], [0.064, 0.010, 0.146], [0.096, -0.105, 0.196]],
  ];
  crestTufts.forEach((pts, i) => {
    featheredHairRibbon(ponytailJoint, i % 2 === 0 ? materials.hair : materials.hairSheen, pts, 0.022, 0.0046, 16, 6, [0, -0.06, -0.04]);
  });

  // 干练侠客高马尾主体（束腰纤巧不遮双耳，自然向一侧凌风扬起，1:1 复刻原画李逍遥潇洒剪影！）
  const mainHairCascade = solidClothShell(
    ponytailJoint,
    materials.hairCascadeMat,
    34,
    24,
    (t, s) => {
      const u = (s - 0.5) * 2;
      const expand = Math.sin(Math.pow(t, 0.62) * Math.PI * 0.86);
      const tipTaper = 1 - THREE.MathUtils.smoothstep(t, 0.66, 1.0) * 0.86;
      const halfW = (0.024 + expand * 0.052) * tipTaper;
      const windSweepX = Math.pow(t, 1.25) * 0.115;
      const lockRidge = Math.cos(u * Math.PI * 4.0) * 0.0052 * (1 - t * 0.42);
      const highArcLift = Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.074 * (1 - t * 0.42);
      const backClearanceZ = 0.024 + Math.pow(t, 0.72) * 0.258 + (1 - u * u) * 0.022 + lockRidge;
      const swallowTipY = Math.abs(u) * 0.032 * THREE.MathUtils.smoothstep(t, 0.62, 1.0);
      return [
        windSweepX + u * halfW,
        0.046 + highArcLift - Math.pow(t, 1.14) * 0.76 - swallowTipY,
        backClearanceZ,
      ];
    },
    0.011,
    (t, s) => {
      const sheenBand = Math.pow(Math.sin(clamp(t * 2.1, 0, Math.PI)), 2) * 0.34;
      const strandShade = 0.86 + 0.14 * Math.cos((s - 0.5) * Math.PI * 9);
      const r = (0.125 + sheenBand * 0.14) * strandShade;
      const g = (0.095 + sheenBand * 0.10) * strandShade;
      const b = (0.082 + sheenBand * 0.08) * strandShade;
      return [r, g, b];
    },
    (t, s) => {
      const edgeThin = Math.sin(clamp(s, 0.04, 0.96) * Math.PI);
      const tipThin = 1 - THREE.MathUtils.smoothstep(t, 0.68, 1.0) * 0.78;
      return 0.013 * (0.36 + 0.64 * edgeThin) * tipThin;
    },
  );
  dynamicShells.push({ mesh: mainHairCascade, kind: 'hairCascade', phase: 0.0, spanLen: 0.76 });

  // 三缕随风飞扬的高马尾层次碎发束（同向凌风轻扬，充满江湖少年飘逸动感！）
  const layeredLockSpecs = [
    { xOff: 0.018, xSpread: 0.165, zOff: 0.032, zLift: 0.244, len: 0.62, w0: 0.015, ph: 0.9 },
    { xOff: -0.016, xSpread: 0.048, zOff: 0.036, zLift: 0.252, len: 0.58, w0: 0.014, ph: 2.1 },
    { xOff: 0.010, xSpread: 0.110, zOff: 0.046, zLift: 0.278, len: 0.52, w0: 0.012, ph: 1.5 },
  ];
  for (const lk of layeredLockSpecs) {
    const sideLock = solidClothShell(
      ponytailJoint,
      materials.hairCascadeMat,
      24,
      8,
      (t, s) => {
        const u = (s - 0.5) * 2;
        const halfW = (lk.w0 + Math.sin(t * Math.PI * 0.8) * 0.012) * (1 - THREE.MathUtils.smoothstep(t, 0.64, 1.0) * 0.88);
        const arcLift = Math.sin(Math.min(1, t * 2.2) * Math.PI) * 0.062 * (1 - t * 0.45);
        return [
          lk.xOff + Math.pow(t, 0.92) * lk.xSpread + u * halfW,
          0.042 + arcLift - Math.pow(t, 1.14) * lk.len,
          lk.zOff + Math.pow(t, 0.72) * lk.zLift + (1 - u * u) * 0.008,
        ];
      },
      0.0072,
      t => {
        const hl = Math.sin(clamp(t * 2.2, 0, Math.PI)) * 0.065;
        return [0.135 + hl * 1.2, 0.102 + hl * 0.9, 0.088 + hl * 0.7];
      },
      (t, s) => 0.0075 * Math.sin(clamp(s, 0.06, 0.94) * Math.PI) * (1 - t * 0.70),
    );
    dynamicShells.push({ mesh: sideLock, kind: 'hairCascade', phase: lk.ph, spanLen: lk.len });
  }

  // 李逍遥原画招牌：「素白飘逸长发带双尾」（随高马尾凌风侧扬轻舞！）
  for (const [xStart, xEnd, len, ph] of [[0.032, 0.215, 0.82, 0.4], [0.016, 0.135, 0.72, 1.9]]) {
    const rib = solidClothShell(
      ponytailJoint,
      materials.ombreSilk,
      26,
      6,
      (t, s) => {
        const w = (0.025 - 0.007 * t) * (s - 0.5);
        return [
          xStart + Math.pow(t, 0.95) * xEnd + w,
          0.014 - t * len * 0.68,
          0.048 + Math.pow(t, 0.76) * 0.288,
        ];
      },
      0.0030,
      (t, s) => {
        if (Math.abs(s - 0.5) > 0.42 || t > 0.95) return [0xe4eeee, 0xe8f0f0, 0xecf4f4];
        return lerpPalette([0xffffff, 0xf6fafa, 0xe4eff0], t);
      },
    );
    dynamicRibbons.push({ mesh: rib, phase: ph, amp: 0.064, length: len });
  }

  // 4.6 江湖侠客随行配饰：「斜背于大氅外的宋式二十四骨漆竹细篾斗笠」（顺大氅倾角精准净空 9.5cm，100% 零穿模！）
  const hatGroup = new THREE.Group();
  hatGroup.name = 'immortal-bamboo-hat';
  hatGroup.position.set(0.02, 0.275, 0.326);
  hatGroup.rotation.set(1.22, 0.06, -0.14);
  hatGroup.scale.setScalar(0.62);
  (chestJoint ?? neckJoint).add(hatGroup);

  // 斜挎系笠玄褐皮绦绳带（贴合双肩大氅领缘绕至斗笠顶冠）
  if (chestJoint) {
    for (const sx of [-1, 1]) {
      const strapPts = [
        [sx * 0.14, 0.505, 0.06],
        [sx * 0.13, 0.445, 0.18],
        [sx * 0.07, 0.360, 0.265],
        [0.02, 0.285, 0.305],
      ];
      curveTube(chestJoint, strapPts, 0.0038, materials.leatherUmber ?? materials.deepIndigo, 16, 6);
    }
  }

  const hatRadiusAt = t => 0.016 + 0.356 * Math.pow(t, 0.94);
  const hatHeightAt = (t, a) => {
    const dome = 0.150 * Math.pow(1 - t, 1.24) - 0.022 * t * t;
    const wuxiaWave = -0.0080 * Math.cos(a * 2) * t * t;
    const ribFlute = 0.0014 * Math.cos(a * 24) * Math.sin(t * Math.PI);
    return dome + wuxiaWave + ribFlute;
  };

  solidClothShell(
    hatGroup,
    materials.bambooWeave,
    26,
    72,
    (t, s) => {
      const a = s * TAU;
      const r = hatRadiusAt(t);
      const y = hatHeightAt(t, a);
      return [Math.sin(a) * r, y, -Math.cos(a) * r];
    },
    0.0052,
    (t, s) => {
      const a = s * TAU;
      const ribHighlight = 0.94 + 0.06 * Math.cos(a * 24);
      const base = lerpPalette([0xe6d6a6, 0xcab072, 0xa88d52, 0x765e34], Math.pow(t, 0.88));
      return [base[0] * ribHighlight, base[1] * ribHighlight, base[2] * ribHighlight];
    },
    null,
    [0.36, 0.34, 0.31],
  );

  const ribCount = 24;
  for (let k = 0; k < ribCount; k++) {
    const a = (k / ribCount) * TAU;
    const sinA = Math.sin(a);
    const cosA = -Math.cos(a);
    const ribPts = [];
    for (let step = 0; step <= 10; step++) {
      const u = 0.06 + (step / 10) * 0.935;
      const r = hatRadiusAt(u);
      const y = hatHeightAt(u, a) + 0.0029;
      ribPts.push(new THREE.Vector3(sinA * r, y, cosA * r));
    }
    const ribCurve = new THREE.CatmullRomCurve3(ribPts);
    addMesh(hatGroup, new THREE.TubeGeometry(ribCurve, 14, 0.0022, 6, false), materials.bambooRib);
  }

  for (const [uHoop, radTube, matHoop] of [
    [0.28, 0.0020, materials.bambooRimDark],
    [0.54, 0.0022, materials.bambooRimDark],
    [0.78, 0.0024, materials.bambooRimDark],
    [0.996, 0.0050, materials.bambooRimDark],
    [0.980, 0.0022, materials.paleGold],
    [0.962, 0.0016, materials.bambooRimDark],
  ]) {
    const hoopPts = [];
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      const r = hatRadiusAt(uHoop);
      const y = hatHeightAt(uHoop, a) + (matHoop === materials.paleGold ? 0.0034 : 0.0);
      hoopPts.push(new THREE.Vector3(Math.sin(a) * r, y, -Math.cos(a) * r));
    }
    const hoopCurve = new THREE.CatmullRomCurve3(hoopPts, true);
    addMesh(hatGroup, new THREE.TubeGeometry(hoopCurve, 60, radTube, 7, true), matHoop);
  }

  const headRing = addMesh(hatGroup, new THREE.TorusGeometry(0.098, 0.0055, 8, 28), materials.bambooRimDark, [0, 0.018, 0]);
  headRing.rotation.x = Math.PI * 0.5;

  const crownGroup = new THREE.Group();
  crownGroup.name = 'white-jade-immortal-crown';
  crownGroup.position.set(0, 0.138, 0);
  hatGroup.add(crownGroup);

  parametricTube(crownGroup, materials.cloudCollarIndigo, 8, 32, (t, s) => {
    const a = s * TAU;
    const r = THREE.MathUtils.lerp(0.058, 0.032, t);
    const y = -0.012 + t * 0.018;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  parametricTube(crownGroup, materials.paleGold, 8, 32, (t, s) => {
    const a = s * TAU;
    const lotusPetal = 0.0042 * Math.pow(0.5 + 0.5 * Math.cos(a * 8), 1.5) * Math.sin(t * Math.PI);
    const r = THREE.MathUtils.lerp(0.036, 0.025, t) + lotusPetal;
    const y = 0.002 + t * 0.014;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  parametricTube(crownGroup, materials.whiteJade, 10, 28, (t, s) => {
    const a = s * TAU;
    const petal = 0.0026 * Math.cos(a * 8) * Math.sin(t * Math.PI);
    const r = THREE.MathUtils.lerp(0.030, 0.009, Math.pow(t, 0.85)) + petal;
    const y = 0.007 + t * 0.026;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  const apexGoldRing = addMesh(crownGroup, new THREE.TorusGeometry(0.034, 0.0028, 10, 28), materials.paleGold, [0, 0.005, 0]);
  apexGoldRing.rotation.x = Math.PI * 0.5;
  addMesh(crownGroup, new THREE.OctahedronGeometry(1, 2), materials.jade, [0, 0.040, 0], [0.0090, 0.018, 0.0090]);

  return { ponytailJoint, hatGroup };
}

// ============================================================================
// 5. 流云琵琶广袖、白玉鎏金束腕护手与五指御剑剑诀双手
// ============================================================================
function buildImmortalArm({
  parent,
  isRight,
  shoulderPos,
  elbowPos,
  wristPos,
  handAsset,
  palmTargetDir,
  materials,
  dynamicSleeves,
}) {
  const armGroup = new THREE.Group();
  armGroup.name = isRight ? 'right-sword-seal-arm' : 'left-poised-arm';
  armGroup.position.set(shoulderPos[0], shoulderPos[1], shoulderPos[2]);
  parent.add(armGroup);

  const p0 = new THREE.Vector3(0, 0, 0);
  const p1 = new THREE.Vector3(
    elbowPos[0] - shoulderPos[0],
    elbowPos[1] - shoulderPos[1],
    elbowPos[2] - shoulderPos[2],
  );
  const p2 = new THREE.Vector3(
    wristPos[0] - shoulderPos[0],
    wristPos[1] - shoulderPos[1],
    wristPos[2] - shoulderPos[2],
  );
  const armCurve = new THREE.CatmullRomCurve3([p0, p1, p2]);

  // 5.1 李逍遥原画同款「靛青护肩 + 利落素白劲装窄袖」（彻底告别道袍大泡芙广袖，凸显侠客矫健臂线！）
  const sleeveMesh = parametricTube(
    armGroup,
    materials.ombreSilk,
    24,
    32,
    (t, s) => {
      const u = t * 0.62;
      const center = armCurve.getPoint(u);
      const tang = armCurve.getTangent(u).normalize();
      const sideN = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const vertB = new THREE.Vector3().crossVectors(sideN, tang).normalize();

      const a = s * TAU;
      // 利落合体侠客白布劲袖（肘部微松带自然布褶、腕前紧密扎入缠带护腕！）
      const elbowEase = Math.sin(t * Math.PI) * 0.014;
      const cuffTaper = 1 - THREE.MathUtils.smoothstep(t, 0.72, 1.0) * 0.24;
      const rx = (0.056 + elbowEase) * cuffTaper;
      const ry = (0.058 + elbowEase * 1.15) * cuffTaper;
      const pleat = (0.0028 * Math.sin(a * 6 + t * 5) + 0.0018 * Math.cos(a * 10 - t * 3)) * (0.3 + Math.sin(t * Math.PI) * 0.7);

      return [
        center.x + sideN.x * Math.cos(a) * (rx + pleat) + vertB.x * Math.sin(a) * (ry + pleat),
        center.y + sideN.y * Math.cos(a) * (rx + pleat) + vertB.y * Math.sin(a) * (ry + pleat),
        center.z + sideN.z * Math.cos(a) * (rx + pleat) + vertB.z * Math.sin(a) * (ry + pleat),
      ];
    },
    t => {
      // 上肩靛青绣纹护肩短袖边（t < 0.28），下接清爽素白劲装中袖（完全还原原画！）
      if (t < 0.24) return lerpPalette([0x3c4362, 0x4b5374, 0x323854], t / 0.24);
      if (t < 0.29) return [0.78, 0.74, 0.68];
      return lerpPalette([0xf4f5f3, 0xeaece9, 0xdadcd8], (t - 0.29) / 0.71);
    },
  );
  dynamicSleeves.push({
    mesh: sleeveMesh,
    base: Float32Array.from(sleeveMesh.geometry.attributes.position.array),
    side: isRight ? -1 : 1,
  });

  // 5.2 李逍遥标志性「褐革金绳交叉缠带武侠护腕」(u = 0.58 .. 0.99，1:1 复刻原画双臂缠带护手！)
  parametricTube(armGroup, materials.leatherUmber, 16, 24, (t, s) => {
    const u = 0.58 + t * 0.41;
    const center = armCurve.getPoint(u);
    const tang = armCurve.getTangent(u).normalize();
    const sideN = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
    const vertB = new THREE.Vector3().crossVectors(sideN, tang).normalize();
    const a = s * TAU;
    const r = THREE.MathUtils.lerp(0.052, 0.036, t);
    return [
      center.x + sideN.x * Math.cos(a) * r * 1.04 + vertB.x * Math.sin(a) * r * 0.94,
      center.y + sideN.y * Math.cos(a) * r * 1.04 + vertB.y * Math.sin(a) * r * 0.94,
      center.z + sideN.z * Math.cos(a) * r * 1.04 + vertB.z * Math.sin(a) * r * 0.94,
    ];
  });

  // 交叉斜缠赭黄皮带绷带（螺旋双绕护腕，还原原画精致武侠护臂！）
  for (const dirSign of [-1, 1]) {
    const strapPts = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const u = 0.60 + t * 0.37;
      const center = armCurve.getPoint(u);
      const tang = armCurve.getTangent(u).normalize();
      const sideN = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 1, 0)).normalize();
      const vertB = new THREE.Vector3().crossVectors(sideN, tang).normalize();
      const a = dirSign * t * TAU * 2.6 + (isRight ? 0.3 : -0.3);
      const r = THREE.MathUtils.lerp(0.0535, 0.038, t);
      strapPts.push([
        center.x + sideN.x * Math.cos(a) * r * 1.05 + vertB.x * Math.sin(a) * r * 0.96,
        center.y + sideN.y * Math.cos(a) * r * 1.05 + vertB.y * Math.sin(a) * r * 0.96,
        center.z + sideN.z * Math.cos(a) * r * 1.05 + vertB.z * Math.sin(a) * r * 0.96,
      ]);
    }
    curveTube(armGroup, strapPts, 0.0052, materials.ochreCloak, 48, 6);
  }

  for (const [uRing, rad] of [[0.59, 0.052], [0.965, 0.0375]]) {
    const cPt = armCurve.getPoint(uRing);
    const cTang = armCurve.getTangent(uRing).normalize();
    const gRing = addMesh(armGroup, new THREE.TorusGeometry(rad, 0.0038, 8, 24), materials.paleGold, cPt.toArray());
    gRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cTang);
  }

  // 5.3 五指剑诀手掌衔接
  const wristTang = p2.clone().sub(p1).normalize();
  const handPivot = new THREE.Group();
  handPivot.position.copy(p2);
  const yAxis = wristTang.clone();
  const zAxis = new THREE.Vector3(...palmTargetDir).addScaledVector(yAxis, -new THREE.Vector3(...palmTargetDir).dot(yAxis)).normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  handPivot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  armGroup.add(handPivot);

  const handGeo = buildAssetBufferGeometry(handAsset);
  const handMesh = addMesh(handPivot, handGeo, materials.skin);
  handMesh.name = isRight ? 'makehuman-sword-seal-hand' : 'makehuman-left-hand';

  return { armGroup, handPivot };
}

// ============================================================================
// 6. 修长御剑下肢与玄青鎏银云头仙靴（隐于修长开衩仙袍之下，稳踏剑脊）
// ============================================================================
function buildImmortalLegs(pelvisJoint, pelvisPos, pelvisYaw, materials) {
  const legsGroup = new THREE.Group();
  legsGroup.name = 'immortal-sword-stance-legs';
  pelvisJoint.add(legsGroup);

  const cosY = Math.cos(pelvisYaw);
  const sinY = Math.sin(pelvisYaw);
  const worldToPelvis = (wx, wy, wz) => {
    const dx = wx - pelvisPos[0];
    const dy = wy - pelvisPos[1];
    const dz = wz - pelvisPos[2];
    return [dx * cosY - dz * sinY, dy, dx * sinY + dz * cosY];
  };

  const legSpecs = [
    {
      hip: [0.082, -0.015, -0.010],
      footWorld: [0.012, 0.046, -0.245],
      kneeBendForward: -0.082,
      kneeBendOut: 0.026,
      footYawWorld: 0.14,
    },
    {
      hip: [-0.082, -0.015, 0.012],
      footWorld: [-0.012, 0.046, 0.220],
      kneeBendForward: -0.068,
      kneeBendOut: -0.038,
      footYawWorld: -0.42,
    },
  ];

  const legJoints = [];
  for (const spec of legSpecs) {
    const hip = spec.hip;
    const legJoint = new THREE.Group();
    legJoint.position.set(hip[0], hip[1], hip[2]);
    legsGroup.add(legJoint);
    legJoints.push(legJoint);

    const ankleAbs = worldToPelvis(spec.footWorld[0], spec.footWorld[1] + 0.24, spec.footWorld[2] + 0.02);
    const ankle = [ankleAbs[0] - hip[0], ankleAbs[1] - hip[1], ankleAbs[2] - hip[2]];
    const mid = [
      ankle[0] * 0.5 + spec.kneeBendOut,
      ankle[1] * 0.5 + 0.03,
      ankle[2] * 0.5 + spec.kneeBendForward,
    ];
    const legCurve = new THREE.CatmullRomCurve3([vec3([0, 0, 0]), vec3(mid), vec3(ankle)]);

    // 修身利落天青丝绸内裤管（绝不外鼓灯笼裤，彻底杜绝穿破长袍！）
    parametricTube(legJoint, materials.innerSilk, 20, 22, (t, s) => {
      const center = legCurve.getPoint(t);
      const tang = legCurve.getTangent(t).normalize();
      const sideN = new THREE.Vector3().crossVectors(tang, new THREE.Vector3(0, 0, 1)).normalize();
      const fwdB = new THREE.Vector3().crossVectors(sideN, tang).normalize();
      const a = s * TAU;
      const r = THREE.MathUtils.lerp(0.058, 0.040, t);
      return [
        center.x + sideN.x * Math.cos(a) * r + fwdB.x * Math.sin(a) * r,
        center.y + sideN.y * Math.cos(a) * r + fwdB.y * Math.sin(a) * r,
        center.z + sideN.z * Math.cos(a) * r + fwdB.z * Math.sin(a) * r,
      ];
    });

    const bootLocal = worldToPelvis(spec.footWorld[0], spec.footWorld[1], spec.footWorld[2]);
    const bootGroup = new THREE.Group();
    bootGroup.position.set(bootLocal[0] - hip[0], bootLocal[1] - hip[1], bootLocal[2] - hip[2]);
    bootGroup.rotation.y = spec.footYawWorld - pelvisYaw;
    legJoint.add(bootGroup);

    // 修长玄青锦缎高筒仙靴 + 鎏金云纹靴口
    parametricTube(bootGroup, materials.bootsIndigo, 16, 26, (t, s) => {
      const y = 0.02 + t * 0.29;
      const a = s * TAU;
      const r = 0.042 + Math.sin(t * Math.PI * 0.8) * 0.008 + t * 0.006;
      return [Math.sin(a) * r * 0.94, y, -Math.cos(a) * r * 1.04 + 0.016];
    });

    const cuffGold = addMesh(bootGroup, new THREE.TorusGeometry(0.050, 0.0038, 10, 28), materials.paleGold, [0, 0.308, 0.016], [0.94, 1.04, 1]);
    cuffGold.rotation.x = Math.PI * 0.5;
    // 护胫双道鎏金革带与青玉护膝云扣
    for (const sy of [0.165, 0.245]) {
      const strap = addMesh(bootGroup, new THREE.TorusGeometry(0.047, 0.0028, 8, 24), materials.paleGold, [0, sy, 0.016], [0.94, 1.04, 1]);
      strap.rotation.x = Math.PI * 0.5;
    }
    addMesh(bootGroup, new THREE.OctahedronGeometry(1, 2), materials.jade, [0, 0.282, -0.032], [0.014, 0.018, 0.008]);

    // 纤秀微翘白玉银边云头靴面 + 鞋尖鎏金如意云头护翘
    parametricTube(bootGroup, materials.bootsIndigo, 16, 28, (t, s) => {
      const z = THREE.MathUtils.lerp(0.072, -0.156, t);
      const a = s * Math.PI;
      const archH = THREE.MathUtils.lerp(0.062, 0.028, Math.pow(t, 0.88)) + Math.sin(t * Math.PI) * 0.012;
      const halfW = THREE.MathUtils.lerp(0.040, 0.020, Math.pow(t, 1.40)) + Math.sin(t * Math.PI) * 0.010;
      const toeLift = Math.pow(Math.max(0, t - 0.66) / 0.34, 2) * 0.024;
      return [
        Math.cos(a) * halfW,
        Math.max(0.008, Math.sin(a) * archH) + toeLift,
        z,
      ];
    });
    curveTube(bootGroup, [[0, 0.022, -0.128], [0, 0.040, -0.155], [0, 0.056, -0.148], [0, 0.050, -0.134]], 0.0048, materials.paleGold, 16, 8);
    for (const side of [-1, 1]) {
      curveTube(bootGroup, [[side * 0.036, 0.036, -0.020], [side * 0.032, 0.034, -0.088], [side * 0.016, 0.038, -0.140]], 0.0024, materials.paleGold, 14, 6);
    }

    const soleShape = new THREE.Shape();
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * TAU;
      const sx = Math.sin(a) * 0.043 * (0.92 + 0.08 * Math.cos(a));
      const sz = -0.040 - Math.cos(a) * 0.114;
      if (i === 0) soleShape.moveTo(sx, sz);
      else soleShape.lineTo(sx, sz);
    }
    const sole = addMesh(
      bootGroup,
      new THREE.ExtrudeGeometry(soleShape, { depth: 0.010, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2 }),
      materials.whiteJade,
      [0, 0.010, 0],
    );
    sole.rotation.x = Math.PI * 0.5;
  }

  legsGroup.userData.legJoints = legJoints;
  return legsGroup;
}

// ============================================================================
// 7. 3D 仙侠御剑谪仙总装与流风衣袂动力学（月白苍青水墨渐变仙袍 + 镂空云肩 + 飞仙流云披帛）
// ============================================================================
// Node geometry audits exercise the historical robe, hat and joint
// builders. Their meshes, face atlas and motion never enter a game chunk.
function buildRigFixture(rider,materials,dynamicRibbons){
  const dynamicShells=[],dynamicSleeves=[];
  const LI_XIAOYAO_FACE_TEX = createLiXiaoyaoFaceTexture();
  const SKIN_ATLAS_TEX = createUniformSkinTexture();
  const EYEBALL_TEX = createEyeballTexture();
  const HAIR_STRAND_TEX = createHairStrandTexture();
  const BAMBOO_WEAVE = createWovenBambooTextures();
  const BAMBOO_WEAVE_TEX = BAMBOO_WEAVE.map;
  const BAMBOO_BUMP_TEX = BAMBOO_WEAVE.bump;
  Object.assign(materials,{
    skin: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: SKIN_ATLAS_TEX,
      emissive: 0xffffff,
      emissiveMap: SKIN_ATLAS_TEX,
      emissiveIntensity: 0.12,
      roughness: 0.72,
      metalness: 0.0,
    }),
    // 3A 仙剑国风李逍遥专属 1024×1024 高清手绘玉肌面庞材质（清透柔光 + 真实 3D 骨相光影立体度！）
    headSkin: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: LI_XIAOYAO_FACE_TEX,
      emissive: 0xffffff,
      emissiveMap: LI_XIAOYAO_FACE_TEX,
      emissiveIntensity: 0.13,
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.0,
    }),
    // 宋式 512×512 细篾人字斜纹漆竹斗笠编织材质（独立高度凹凸贴图）
    bambooWeave: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: BAMBOO_WEAVE_TEX,
      bumpMap: BAMBOO_BUMP_TEX,
      bumpScale: 0.012,
      roughness: 0.52,
      metalness: 0.05,
    }),
    bambooRib: new THREE.MeshStandardMaterial({
      color: 0xc2a15e,
      map: BAMBOO_WEAVE_TEX,
      bumpMap: BAMBOO_BUMP_TEX,
      bumpScale: 0.006,
      roughness: 0.48,
      metalness: 0.05,
    }),
    bambooRimDark: new THREE.MeshStandardMaterial({
      color: 0x2c2419,
      bumpMap: LEATHER_BROCADE_BUMP,
      bumpScale: 0.005,
      roughness: 0.44,
      metalness: 0.08,
    }),
    eyeball: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: EYEBALL_TEX,
      roughness: 0.12,
      metalness: 0.04,
    }),
    // 512×512 李逍遥原画同款丝缎深栗墨发（柔和暖栗黑光泽，彻底告别死黑塑料球感！）
    hair: new THREE.MeshStandardMaterial({
      color: 0x251b17,
      emissive: 0x160e0a,
      emissiveIntensity: 0.14,
      bumpMap: HAIR_STRAND_TEX,
      bumpScale: 0.022,
      roughness: 0.62,
      metalness: 0.04,
    }),
    hairSheen: new THREE.MeshStandardMaterial({
      color: 0x382a23,
      emissive: 0x20140f,
      emissiveIntensity: 0.16,
      bumpMap: HAIR_STRAND_TEX,
      bumpScale: 0.024,
      roughness: 0.54,
      metalness: 0.05,
    }),
    hairCascadeMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x18100c,
      emissiveIntensity: 0.14,
      vertexColors: true,
      bumpMap: HAIR_STRAND_TEX,
      bumpScale: 0.024,
      roughness: 0.56,
      metalness: 0.05,
    }),
    // 李逍遥原画招牌「赭黄琥珀江湖大氅披风与裹肩围巾」材质（温暖哑光毛呢绫罗垂感）
    ochreCloak: new THREE.MeshStandardMaterial({
      color: 0xc89248,
      map: SILK_DAMASK_TEX,
      bumpMap: SILK_DAMASK_BUMP,
      bumpScale: 0.008,
      roughness: 0.74,
      metalness: 0.03,
    }),
    ochreCloakVertex: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: SILK_DAMASK_TEX,
      bumpMap: SILK_DAMASK_BUMP,
      bumpScale: 0.009,
      roughness: 0.72,
      metalness: 0.03,
    }),
    leatherUmber: new THREE.MeshStandardMaterial({
      color: 0x3b2c23,
      bumpMap: LEATHER_BROCADE_BUMP,
      bumpScale: 0.010,
      roughness: 0.58,
      metalness: 0.08,
    }),
    // 512×512 宋制斜纹织金暗花云纹绫罗（独立漫反射 + 提花凹凸贴图）
    immortalPibo: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x1e3e40,
      emissiveIntensity: 0.16,
      vertexColors: true,
      map: SILK_DAMASK_TEX,
      transparent: true,
      opacity: 0.84,
      roughness: 0.32,
      metalness: 0.08,
    }),
    innerSilk: new THREE.MeshStandardMaterial({
      color: 0xeef5f4,
      map: SILK_DAMASK_TEX,
      bumpMap: SILK_DAMASK_BUMP,
      bumpScale: 0.004,
      roughness: 0.52,
      metalness: 0.05,
    }),
    cloudCollarIndigo: new THREE.MeshStandardMaterial({
      color: 0x1e4e62,
      map: SILK_DAMASK_TEX,
      bumpMap: SILK_DAMASK_BUMP,
      bumpScale: 0.008,
      roughness: 0.38,
      metalness: 0.14,
    }),
    bootsIndigo: new THREE.MeshStandardMaterial({
      color: 0x192e3e,
      bumpMap: LEATHER_BROCADE_BUMP,
      bumpScale: 0.008,
      roughness: 0.38,
      metalness: 0.14,
    }),
    goldBrocade: new THREE.MeshStandardMaterial({
      color: 0xdcb96a,
      map: SILK_DAMASK_TEX,
      bumpMap: GOLD_FILIGREE_BUMP,
      bumpScale: 0.006,
      roughness: 0.30,
      metalness: 0.72,
    }),
    celadonPorcelain: new THREE.MeshStandardMaterial({
      color: 0x92c8be,
      bumpMap: SILK_DAMASK_BUMP,
      bumpScale: 0.003,
      roughness: 0.12,
      metalness: 0.10,
    }),
    cinnabarCord: new THREE.MeshStandardMaterial({
      color: 0xa82a22,
      bumpMap: LEATHER_BROCADE_BUMP,
      bumpScale: 0.005,
      roughness: 0.62,
      metalness: 0.04,
    }),
    // 境界剑光染色契约必需材质: silver, silverShade, edge（融入龙泉百炼折叠花纹钢肌理）
  });

  // 7.2 九头身挺拔御剑仙姿：盆骨微侧 (+20.6°) -> 劲瘦高腰封 -> 胸腔回旋 -> 昂首凝视前路
  const pelvisPos = [0, 1.065, 0.012];
  const pelvisBaseYaw = 0.36;
  const pelvisJoint = new THREE.Group();
  pelvisJoint.name = 'pelvis-joint';
  pelvisJoint.position.set(pelvisPos[0], pelvisPos[1], pelvisPos[2]);
  pelvisJoint.rotation.y = pelvisBaseYaw;
  rider.add(pelvisJoint);

  const legsGroup = buildImmortalLegs(pelvisJoint, pelvisPos, pelvisBaseYaw, materials);

  // 7.3 修长曳踝仙侠多层下裳与燕尾开衩仙袍长裾（直垂靴口 len=0.84~0.90m，彻底告别短褐小短裙与白灯笼裤！）
  const skirtGroup = new THREE.Group();
  skirtGroup.name = 'immortal-flowing-robes-lower';
  skirtGroup.position.set(0, 0.068, 0);
  pelvisJoint.add(skirtGroup);

  // (a) 内层百迭月白凝霜长下裳（前后剑步微开衩，严密遮护双腿，形成仙侠修长底摆）
  for (const [aStart, aSpan, ph] of [[0.52, 2.34, 0.2], [3.38, 2.48, 1.8]]) {
    const underSkirt = solidClothShell(
      skirtGroup,
      materials.ombreSilk,
      20,
      26,
      (t, s) => {
        const a = aStart + s * aSpan;
        const easeT = Math.pow(t, 0.86);
        const rx = 0.172 + 0.165 * easeT;
        const rz = 0.138 + 0.150 * easeT;
        const finePleat = Math.sin(s * Math.PI * 9) * 0.0065 * (0.2 + 0.8 * t);
        return [
          Math.sin(a) * (rx + finePleat),
          -t * 0.78,
          -Math.cos(a) * (rz + finePleat) + 0.010,
        ];
      },
      0.0040,
      t => lerpPalette([0xf4f4f2, 0xe8e8e4, 0xd4d2cc], t),
    );
    dynamicShells.push({ mesh: underSkirt, kind: 'skirt', phase: ph, spanLen: 0.78 });
  }

  // (b) 外层双侧燕尾「逍遥侠客靛青褐金织锦下摆」（深靛青 -> 玄墨蓝 + 暗金云纹镶边，告别青绿道袍！）
  const outerRobeSpecs = [
    { aStart: 0.62, aSpan: 2.26, topR: 0.184, flare: 0.215, len: 0.84, phase: 0.0, swallow: 0.060 },
    { aStart: 3.40, aSpan: 2.36, topR: 0.184, flare: 0.215, len: 0.84, phase: 1.5, swallow: 0.060 },
  ];

  let primarySkirtMesh = null;
  for (const sp of outerRobeSpecs) {
    const samplePanel = (u, s, extraR = 0) => {
      const a = sp.aStart + s * sp.aSpan;
      const easeT = Math.pow(u, 0.85);
      const rx = sp.topR + sp.flare * easeT + extraR;
      const rz = sp.topR * 0.79 + sp.flare * 0.86 * easeT + extraR;
      const silkFold = Math.sin(s * Math.PI * 4) * 0.014 * Math.pow(u, 0.75);
      const backWeight = 0.5 - 0.5 * Math.cos(a);
      const swallowDrop = backWeight * sp.swallow * u + Math.sin(s * Math.PI) * 0.025 * u;
      return [
        Math.sin(a) * (rx + silkFold),
        -u * sp.len - swallowDrop,
        -Math.cos(a) * (rz + silkFold) + 0.012 + backWeight * 0.045 * u * u,
      ];
    };

    const panel = solidClothShell(
      skirtGroup,
      materials.ombreSilk,
      30,
      36,
      (t, s) => samplePanel(t, s, 0),
      0.0048,
      (t, s) => {
        const edgeGold = Math.min(s, 1 - s) < 0.040 || t > 0.962;
        const innerGoldLine = Math.abs(Math.min(s, 1 - s) - 0.068) < 0.009 || (t > 0.896 && t < 0.910);
        if (edgeGold) return [0.78, 0.62, 0.34];
        if (innerGoldLine) return [0.64, 0.50, 0.28];
        return lerpPalette([0x3b425e, 0x2c324a, 0x22273c, 0x1a1e30], Math.pow(t, 0.88));
      },
    );
    if (!primarySkirtMesh) primarySkirtMesh = panel;
    dynamicShells.push({ mesh: panel, kind: 'skirt', phase: sp.phase, spanLen: sp.len });
  }

  // (c) 前腹悬垂侠客玄褐织锦蔽膝前摆（配古金云纹边，呼应原画玄褐织带腰束！）
  const frontApron = solidClothShell(
    skirtGroup,
    materials.ombreSilk,
    24,
    16,
    (t, s) => {
      const u = (s - 0.5) * 2;
      const halfW = THREE.MathUtils.lerp(0.068, 0.104, Math.pow(t, 0.8)) * (1 - THREE.MathUtils.smoothstep(t, 0.86, 1.0) * 0.42);
      const tipPoint = (1 - Math.abs(u)) * 0.048 * THREE.MathUtils.smoothstep(t, 0.75, 1.0);
      return [
        u * halfW - 0.012,
        -t * 0.68 - tipPoint,
        -0.146 - t * 0.040 - (1 - u * u) * 0.008,
      ];
    },
    0.0045,
    (t, s) => {
      const border = Math.abs(s - 0.5) > 0.41 || t > 0.93;
      if (border) return [0.80, 0.64, 0.36];
      const medallionD = Math.hypot((s - 0.5) * 2.2, (t - 0.48) * 3.8);
      if (Math.abs(medallionD - 0.42) < 0.07 || medallionD < 0.12) return [0.76, 0.62, 0.36];
      return lerpPalette([0x40332a, 0x302620, 0x241d18], t);
    },
  );
  dynamicShells.push({ mesh: frontApron, kind: 'skirt', phase: 0.7, spanLen: 0.70 });

  // 7.4 侠客玄褐革带、白玉腰扣、江湖绳结、秘色酒葫芦与赭黄流风双腰带
  const waistGroup = new THREE.Group();
  waistGroup.position.set(0, 0.082, 0);
  pelvisJoint.add(waistGroup);

  // 玄褐精革修身武侠束腰封
  solidClothShell(
    waistGroup,
    materials.leatherUmber,
    10,
    48,
    (t, s) => {
      const a = s * TAU;
      const vPeak = Math.cos(a) * 0.018 * (1 - t);
      const y = -0.042 + t * 0.132 + vPeak;
      const rx = 0.166 - Math.sin(t * Math.PI) * 0.008;
      const rz = 0.128 - Math.sin(t * Math.PI) * 0.006;
      return [Math.sin(a) * rx, y, -Math.cos(a) * rz + 0.010];
    },
    0.0058,
  );
  // 腰封上下鎏金滚边 + 束腰革带蹀躞金环 + 前后三连羊脂白玉雕花带銙
  for (const wy of [-0.036, 0.024, 0.086]) {
    const beltRim = addMesh(waistGroup, new THREE.TorusGeometry(1, wy === 0.024 ? 0.0032 : 0.0044, 10, 44), materials.paleGold, [0, wy, 0.010], [0.169, 0.131, 1]);
    beltRim.rotation.x = Math.PI * 0.5;
  }
  // 前腰主玉带扣 + 左右副玉带板（三连白玉螭纹带銙）
  addMesh(waistGroup, new THREE.BoxGeometry(0.068, 0.056, 0.014), materials.paleGold, [0, 0.024, -0.124]);
  addMesh(waistGroup, new THREE.OctahedronGeometry(1, 2), materials.whiteJade, [0, 0.024, -0.128], [0.034, 0.028, 0.012]);
  addMesh(waistGroup, new THREE.OctahedronGeometry(1, 2), materials.jade, [0, 0.024, -0.137], [0.014, 0.018, 0.008]);
  for (const sx of [-1, 1]) {
    const subPlaque = addMesh(waistGroup, new THREE.BoxGeometry(0.036, 0.040, 0.012), materials.whiteJade, [sx * 0.072, 0.024, -0.112]);
    subPlaque.rotation.y = sx * -0.45;
    const subRim = addMesh(waistGroup, new THREE.BoxGeometry(0.041, 0.045, 0.009), materials.paleGold, [sx * 0.070, 0.024, -0.109]);
    subRim.rotation.y = sx * -0.45;
    // 两侧蹀躞悬佩金环
    const dRing = addMesh(waistGroup, new THREE.TorusGeometry(0.012, 0.0026, 8, 18), materials.paleGold, [sx * 0.166, -0.008, -0.028]);
    dRing.rotation.y = Math.PI * 0.5;
  }
  // 后腰白玉金边大带銙（第三人称背影重点精雕细节！）
  addMesh(waistGroup, new THREE.BoxGeometry(0.072, 0.052, 0.014), materials.paleGold, [0, 0.026, 0.138]);
  addMesh(waistGroup, new THREE.OctahedronGeometry(1, 2), materials.whiteJade, [0, 0.026, 0.143], [0.032, 0.025, 0.011]);
  addMesh(waistGroup, new THREE.SphereGeometry(0.012, 12, 10), materials.jade, [0, 0.026, 0.151], [1.1, 1.3, 0.55]);

  // 左腰悬垂镂空青玉环佩 + 修长天青织金双长绶带
  const jadePei = addMesh(waistGroup, new THREE.TorusGeometry(0.028, 0.0055, 12, 28), materials.jade, [0.144, -0.046, -0.056]);
  jadePei.rotation.y = Math.PI * 0.38;
  addMesh(waistGroup, new THREE.TorusGeometry(0.014, 0.003, 8, 18), materials.paleGold, [0.144, -0.046, -0.056]).rotation.y = Math.PI * 0.38;
  for (const [dx, dz, len, ph] of [[0.146, -0.048, 0.80, 0.4], [0.132, -0.072, 0.72, 2.0]]) {
    const streamer = solidClothShell(
      waistGroup,
      materials.ombreSilk,
      22,
      5,
      (t, s) => {
        const w = (0.026 - 0.006 * t) * (s - 0.5);
        return [
          dx + t * 0.045,
          -0.015 - t * len,
          dz + w + t * 0.06,
        ];
      },
      0.0030,
      (t, s) => {
        if (Math.abs(s - 0.5) > 0.38) return [0.80, 0.64, 0.36];
        return lerpPalette([0xf4f2eb, 0xd29a48, 0x3a415e], t);
      },
    );
    dynamicRibbons.push({ mesh: streamer, phase: ph, amp: 0.048, length: len });
  }

  // 右腰精巧「秘色青瓷鎏金灵丹仙葫」（配朱红丝绦盘长结与鎏金莲瓣葫盖）
  const gourdJoint = new THREE.Group();
  gourdJoint.name = 'celadon-spirit-gourd';
  gourdJoint.position.set(-0.172, 0.008, -0.036);
  gourdJoint.rotation.set(0.08, 0.15, 0.22);
  waistGroup.add(gourdJoint);

  parametricTube(gourdJoint, materials.celadonPorcelain, 26, 28, (t, s) => {
    const y = -0.165 + t * 0.165;
    const a = s * TAU;
    const lowerBulb = Math.exp(-Math.pow((t - 0.28) / 0.23, 2)) * 0.048;
    const waistPinch = Math.exp(-Math.pow((t - 0.58) / 0.10, 2)) * -0.016;
    const upperBulb = Math.exp(-Math.pow((t - 0.76) / 0.15, 2)) * 0.031;
    const r = Math.max(0.008, 0.009 + lowerBulb + waistPinch + upperBulb);
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  addMesh(gourdJoint, new THREE.CylinderGeometry(0.0095, 0.008, 0.024, 16), materials.paleGold, [0, 0.011, 0]);
  addMesh(gourdJoint, new THREE.SphereGeometry(0.007, 12, 10), materials.cinnabarCord, [0, 0.025, 0]);
  const gourdWaistRing = addMesh(gourdJoint, new THREE.TorusGeometry(0.016, 0.0036, 10, 24), materials.paleGold, [0, -0.068, 0]);
  gourdWaistRing.rotation.x = Math.PI * 0.5;
  const gourdCordRing = addMesh(gourdJoint, new THREE.TorusGeometry(0.017, 0.0028, 8, 20), materials.cinnabarCord, [0, -0.063, 0]);
  gourdCordRing.rotation.x = Math.PI * 0.5;
  addMesh(gourdJoint, new THREE.BoxGeometry(0.012, 0.016, 0.008), materials.cinnabarCord, [0, -0.072, 0.022]);

  // 右后腰悬垂「宋式青绿织金绣囊香包」（与左腰玉佩平衡背影剪影）
  const sachetJoint = new THREE.Group();
  sachetJoint.name = 'song-embroidered-sachet';
  sachetJoint.position.set(-0.135, -0.018, 0.088);
  waistGroup.add(sachetJoint);
  addMesh(sachetJoint, new THREE.SphereGeometry(0.026, 14, 12), materials.cloudCollarIndigo, [0, -0.048, 0], [1.0, 1.32, 0.68]);
  addMesh(sachetJoint, new THREE.TorusGeometry(0.013, 0.0026, 8, 18), materials.paleGold, [0, -0.018, 0]).rotation.x = Math.PI * 0.5;
  addMesh(sachetJoint, new THREE.CylinderGeometry(0.004, 0.008, 0.046, 10), materials.cinnabarCord, [0, -0.102, 0]);

  // 7.5 挺拔剑仙上身：交领右衽月白凝霜仙衣 + 双层叠瓣鎏金如意云肩 + 飞仙流云披帛
  const chestJoint = new THREE.Group();
  chestJoint.name = 'chest-joint';
  chestJoint.position.set(0, 0.142, 0);
  chestJoint.rotation.set(-0.042, -0.22, 0);
  pelvisJoint.add(chestJoint);

  const chestContour = t => {
    const ribExpand = THREE.MathUtils.smoothstep(t, 0.0, 0.66);
    const shoulderTaper = THREE.MathUtils.smoothstep(t, 0.74, 1.0);
    const neckClose = THREE.MathUtils.smoothstep(t, 0.88, 1.0);
    const rx = THREE.MathUtils.lerp(0.152, 0.198, ribExpand) * (1 - shoulderTaper * 0.38) * (1 - neckClose * 0.40);
    const rz = THREE.MathUtils.lerp(0.114, 0.136, ribExpand) * (1 - shoulderTaper * 0.28) * (1 - neckClose * 0.32);
    return { rx, rz };
  };

  // 内层素白贴颈护领中单（平滑紧贴颈根与锁骨，零空洞管口！）
  parametricTube(chestJoint, materials.innerSilk, 12, 32, (t, s) => {
    const u = 0.50 + t * 0.48;
    const y = u * 0.535;
    const a = (s - 0.5) * TAU;
    const { rx, rz } = chestContour(u);
    const neckHug = THREE.MathUtils.smoothstep(t, 0.55, 1.0);
    const rxi = THREE.MathUtils.lerp(rx - 0.008, 0.060, neckHug);
    const rzi = THREE.MathUtils.lerp(rz - 0.008, 0.060, neckHug);
    return [Math.sin(a) * rxi, y, -Math.cos(a) * rzi + 0.004];
  });

  // 主体素白交领劲装中衣（肩领平滑收束贴合颈根，还原李逍遥原画干净利落白布武侠上衣！）
  parametricTube(
    chestJoint,
    materials.ombreSilk,
    26,
    48,
    (t, s) => {
      const y = t * 0.532;
      const vOpen = THREE.MathUtils.smoothstep(t, 0.54, 0.98) * 0.34;
      const a = vOpen + s * (TAU - vOpen * 2);
      const { rx, rz } = chestContour(t);
      const pec = Math.exp(-Math.pow((t - 0.62) / 0.18, 2) - Math.pow((Math.abs(a) - 0.35) / 0.32, 2)) * 0.006;
      const fold = Math.sin(a * 8 + t * 5) * 0.0022 * (1 - t * 0.5);
      return [
        Math.sin(a) * (rx + 0.004 + fold),
        y,
        -Math.cos(a) * (rz + 0.004 + pec + fold) + 0.006,
      ];
    },
    t => lerpPalette([0xe6e7e4, 0xf2f3f0, 0xf9faf8], t),
  );

  // 交领右衽双层「靛青素银镶边领缘」（1:1 还原原画白衣靛青交领！）
  for (const [xTop, xBot, uMin] of [[-0.062, 0.056, 0.12], [0.062, 0.002, 0.48]]) {
    solidClothShell(
      chestJoint,
      materials.ombreSilk,
      14,
      6,
      (t, s) => {
        const u = uMin + t * (0.96 - uMin);
        const y = u * 0.532;
        const xCenter = THREE.MathUtils.lerp(xBot, xTop, t);
        const x = xCenter + (s - 0.5) * 0.030;
        const { rx, rz } = chestContour(u);
        const a = Math.asin(clamp(x / (rx + 0.014), -0.92, 0.92));
        return [x, y, -Math.cos(a) * (rz + 0.014) + 0.006];
      },
      0.0042,
      (t, s) => {
        if (Math.abs(s - 0.5) > 0.36) return [0.90, 0.90, 0.88];
        return lerpPalette([0x3b4264, 0x4a527a, 0x323856], t);
      },
    );
  }

  // 7.6 李逍遥原画灵魂配饰：「赭黄琥珀金潇洒斜裹披肩围巾」（自然层叠布褶紧贴锁骨斜掠胸肩，露白衣靛青 V 领！）
  solidClothShell(
    chestJoint,
    materials.ochreCloakVertex,
    20,
    64,
    (t, s) => {
      const ringA = (s - 0.5) * TAU; // 0 正前胸, ±π 正后背, ±π/2 双肩
      const frontWeight = Math.max(0, Math.cos(ringA));
      const asymDiag = Math.sin(ringA) * 0.032;
      const yTop = 0.514 - frontWeight * 0.062 + asymDiag * 0.42;
      const dropSpan = 0.105 + frontWeight * 0.145 + Math.pow(Math.sin(ringA), 2) * 0.052;
      const cy = yTop - t * dropSpan;
      const { rx, rz } = chestContour(clamp(cy / 0.532, 0.36, 0.96));
      const drapeFolds = Math.sin(t * Math.PI * 3.5 + ringA * 1.4) * 0.0095 * Math.sin(t * Math.PI);
      const out = 0.020 + Math.sin(t * Math.PI) * 0.022 + frontWeight * 0.012 + drapeFolds;
      return [
        Math.sin(ringA) * (rx + out),
        cy,
        -Math.cos(ringA) * (rz + out) + 0.006,
      ];
    },
    0.0068,
    (t, s) => {
      const ringA = (s - 0.5) * TAU;
      const foldShade = 0.90 + 0.10 * Math.sin(t * Math.PI * 3.5 + ringA * 1.4);
      const base = lerpPalette([0xd8a354, 0xc4893c, 0xa26a28, 0x86531e], Math.pow(t, 0.92));
      return [base[0] * foldShade, base[1] * foldShade, base[2] * foldShade];
    },
    null,
    [0.64, 0.54, 0.44],
  );
  // 披肩斜掠左肩回绕肩头层叠布卷（增强前胸立体层次感）
  solidClothShell(
    chestJoint,
    materials.ochreCloakVertex,
    14,
    24,
    (t, s) => {
      const u = (s - 0.5) * 2;
      const a = THREE.MathUtils.lerp(-1.25, 1.45, t);
      const y = 0.425 + Math.sin(t * Math.PI) * 0.022 - t * 0.055 + u * 0.042;
      const { rx, rz } = chestContour(clamp(y / 0.54, 0.42, 0.96));
      const bulge = (1 - u * u) * 0.015;
      return [
        Math.sin(a) * (rx + 0.036 + bulge),
        y,
        -Math.cos(a) * (rz + 0.036 + bulge) + 0.006,
      ];
    },
    0.0062,
    (t, s) => lerpPalette([0xdfa95a, 0xc88d40, 0x9c6424], Math.abs(s - 0.5) * 1.6 + t * 0.25),
    null,
    [0.62, 0.52, 0.42],
  );

  // 7.7 李逍遥原画标志背影：「御风招展宽幅赭黄江湖大氅披风」（自双肩宽博垂落过膝 len=1.22m，随疾风翻卷如画！）
  const heroCloak = solidClothShell(
    chestJoint,
    materials.ochreCloakVertex,
    34,
    30,
    (t, s) => {
      const u = (s - 0.5) * 2; // -1 右肩外 .. +1 左肩外
      const shoulderArc = Math.cos(u * Math.PI * 0.5);
      const halfW = THREE.MathUtils.lerp(0.215, 0.465, Math.pow(t, 0.78));
      const windWave = Math.sin(u * Math.PI * 3.0) * 0.026 * Math.pow(t, 0.85);
      const hemCurve = (1 - u * u) * 0.055 * t;
      return [
        u * halfW,
        0.502 - t * 1.22 - hemCurve - (1 - shoulderArc) * 0.045 * (1 - t),
        0.132 + (1 - shoulderArc) * -0.052 * (1 - t * 0.75) + Math.pow(t, 0.76) * 0.345 + windWave,
      ];
    },
    0.0062,
    (t, s) => {
      const u = (s - 0.5) * 2;
      const pleatShade = 0.91 + 0.09 * Math.sin(u * Math.PI * 3.0);
      const edgeTrim = Math.abs(u) > 0.92 || t > 0.96;
      if (edgeTrim) return [0.68, 0.46, 0.20];
      const base = lerpPalette([0xd8a050, 0xbe8134, 0x915b22, 0x5c3716], Math.pow(t, 0.90));
      return [base[0] * pleatShade, base[1] * pleatShade, base[2] * pleatShade];
    },
    null,
    [0.54, 0.44, 0.36],
  );
  dynamicShells.push({ mesh: heroCloak, kind: 'pibo', phase: 0.4, spanLen: 1.22 });

  // 7.8 披风外侧迎风斜扬轻盈余摆（顶部柔和藏入双肩披风下缘，绝不支棱露尖角！）
  for (const [side, ph] of [[-1, 0.9], [1, 2.3]]) {
    const cloakWing = solidClothShell(
      chestJoint,
      materials.ochreCloakVertex,
      24,
      10,
      (t, s) => {
        const u = (s - 0.5) * 2;
        const rootTaper = THREE.MathUtils.smoothstep(t, 0.0, 0.16);
        const halfW = (0.018 + rootTaper * 0.044 + Math.sin(t * Math.PI * 0.8) * 0.045) * (1 - THREE.MathUtils.smoothstep(t, 0.82, 1.0) * 0.48);
        const cx = side * (0.185 + Math.pow(t, 0.80) * 0.255) + u * halfW * 0.72;
        return [
          cx,
          0.422 - t * 0.98 + Math.sin(t * Math.PI * 1.3) * 0.028,
          0.162 + Math.pow(t, 0.78) * 0.39 + u * halfW * 0.35,
        ];
      },
      0.0046,
      t => lerpPalette([0xd69d4c, 0xb2742c, 0x74461b], t),
      null,
      [0.52, 0.42, 0.34],
    );
    dynamicShells.push({ mesh: cloakWing, kind: 'pibo', phase: ph, spanLen: 1.02 });
  }

  // 7.9 左右流云广袖与五指御剑剑诀双手
  const armR = buildImmortalArm({
    parent: chestJoint,
    isRight: true,
    shoulderPos: [0.184, 0.468, 0.012],
    elbowPos: [0.264, 0.238, -0.056],
    wristPos: [0.050, 0.320, -0.236],
    handAsset: heroMeshes.handR,
    palmTargetDir: [-0.26, 0.24, 0.93],
    materials,
    dynamicSleeves,
  });

  const armL = buildImmortalArm({
    parent: chestJoint,
    isRight: false,
    shoulderPos: [-0.184, 0.468, 0.018],
    elbowPos: [-0.282, 0.246, 0.048],
    wristPos: [-0.190, 0.046, -0.088],
    handAsset: heroMeshes.handL,
    palmTargetDir: [0.88, 0.10, 0.46],
    materials,
    dynamicSleeves,
  });

  // 7.10 颈头关节与宋式细篾青竹斗笠 + 白玉莲台笠顶 + 三叠丝缎墨发瀑（健朗 7.6 头身侠客比例，绝无长颈！）
  const neckJoint = new THREE.Group();
  neckJoint.name = 'neck-head-joint';
  neckJoint.position.set(0, 0.512, -0.008);
  neckJoint.rotation.set(0.032, -0.14, 0);
  chestJoint.add(neckJoint);

  const { ponytailJoint, hatGroup } = buildHeadAndImmortalHair(neckJoint, chestJoint, materials, dynamicShells, dynamicRibbons);

  return {pelvisJoint,chestJoint,neckJoint,ponytailJoint,hatGroup,gourdJoint,sachetJoint,
    legJoints:legsGroup.userData.legJoints||[],armR,armL,dynamicShells,dynamicSleeves,primarySkirtMesh};
}

export function createHero(quality = 'high', renderer, { portrait = false } = {}) {
  const player = new THREE.Group();
  player.name = 'sword-rider';

  const rider = new THREE.Group();
  rider.name = 'immortal-jade-swordsman';
  player.add(rider);

  const materials = {
    ombreSilk: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: SILK_DAMASK_TEX,
      bumpMap: SILK_DAMASK_BUMP,
      bumpScale: 0.007,
      roughness: 0.50,
      metalness: 0.06,
    }),
    // 飞仙流云轻纱披帛（半透微光天青蝉翼纱）
    deepIndigo: new THREE.MeshStandardMaterial({
      color: 0x173142,
      map: SILK_DAMASK_TEX,
      bumpMap: LEATHER_BROCADE_BUMP,
      bumpScale: 0.007,
      roughness: 0.40,
      metalness: 0.14,
    }),
    whiteJade: new THREE.MeshStandardMaterial({
      color: 0xf4f8f3,
      emissive: 0x182c2a,
      emissiveIntensity: 0.12,
      bumpMap: GOLD_FILIGREE_BUMP,
      bumpScale: 0.003,
      roughness: 0.14,
      metalness: 0.08,
    }),
    jade: new THREE.MeshStandardMaterial({
      color: 0x62ceb6,
      emissive: 0x14443a,
      emissiveIntensity: 0.26,
      roughness: 0.12,
      metalness: 0.10,
    }),
    paleGold: new THREE.MeshStandardMaterial({
      color: 0xe5c882,
      bumpMap: GOLD_FILIGREE_BUMP,
      bumpScale: 0.007,
      roughness: 0.24,
      metalness: 0.86,
    }),
    silver: new THREE.MeshStandardMaterial({
      color: 0xeaf4f8,
      map: DAMASCUS_STEEL.map,
      bumpMap: DAMASCUS_STEEL.bump,
      bumpScale: 0.004,
      emissive: 0x2a5a66,
      emissiveIntensity: 0.18,
      roughness: 0.15,
      metalness: 0.90,
    }),
    silverShade: new THREE.MeshStandardMaterial({
      color: 0xa4bac4,
      map: DAMASCUS_STEEL.map,
      bumpMap: DAMASCUS_STEEL.bump,
      bumpScale: 0.005,
      emissive: 0x2a5a66,
      emissiveIntensity: 0.14,
      roughness: 0.24,
      metalness: 0.86,
    }),
    edge: new THREE.MeshStandardMaterial({
      color: 0xf6fdff,
      emissive: 0x2a5a66,
      emissiveIntensity: 0.30,
      roughness: 0.08,
      metalness: 0.95,
    }),
    swordAura: new THREE.MeshBasicMaterial({
      color: 0x7ef5e2,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  };

  const dynamicRibbons = [];

  // 7.1 脚下青霜太阿仙剑
  const { sword, auraMesh } = createImmortalSword(materials, dynamicRibbons);
  player.add(sword);

  const study=renderedWorld?null:buildRigFixture(rider,materials,dynamicRibbons);

  const boots=wadingBoots();
  const glbAnimUniforms = {
    uWalkPhase: uniform(0.0),
    uWalkAmp: uniform(0.0),
    uRunBlend: uniform(0.0),
    uGlideWeight: uniform(0.0),
    uCloakWind: uniform(0.0),
    uTime: uniform(0.0),
  };

  player.userData.hero = {
    rider,
    sword,
    ...study,
    swordAura: auraMesh ?? null,
    dynamicRibbons,
    materials,
    wind: 0,
    bank: 0,
    pitch: 0,
    walkPhase: 0,
    canGreet: false,
    gestureActive: false,
    gestureTime: 0,
    gestureWeight: 0,
    walkAmp: 0,
    runBlend: 0,
    glideWeight: 0,
    walkModeBlend: 0,
    normalTick: 0,
    glbHolder: null,
    glbMixer: null,
    glbBones: null,
    glbAnimUniforms,
    boots,
    glbLoaded: false,
    glbHeadWorldY: 1.62,
    glbReadyPromise: Promise.resolve(false),
  };
  player.userData.rider = rider;
  if(study)player.userData.skirt=study.primarySkirtMesh;
  Object.defineProperty(player.userData, 'toJSON', { value: () => ({}), enumerable: false });

  // The shipping game goes from the loading screen to a skinned GLB.
  // A failed high-detail request may retry the smaller *rigged* model.
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    player.userData.hero.glbReadyPromise = new Promise(resolve => {
      const params = new URLSearchParams(window.location?.search || '');
      const file = params.get('heroGlb');
      const glbOverride = file==='0'||file==='procedural'?null:file;
      const glbUrl = glbOverride && glbOverride !== '1'
        ? (glbOverride.endsWith('.glb') ? `./assets/${glbOverride}` : `./assets/hero-lixiaoyao-${glbOverride}.glb`)
        : HD_HERO;
      const yawOverrideDeg = params.has('heroYaw') ? Number(params.get('heroYaw')) : null;
      const glbBaseYaw = Number.isFinite(yawOverrideDeg) ? THREE.MathUtils.degToRad(yawOverrideDeg) : Math.PI;
      const loader = createSongGLTFLoader();
      if(glbUrl===HD_HERO && quality==='high' && supportsModelBlocks(renderer))modelBlocks(loader,'hero');
      const loadModel = url => loader.load(
          url,
          gltf => {
            const rootModel = gltf.scene || gltf.scenes?.[0];
            if (!rootModel) {
              if(url!==LEGACY_HERO)loadModel(LEGACY_HERO);
              else resolve(false);
              return;
            }
            const glbHolder = new THREE.Group();
            glbHolder.name = 'hero-3a-glb-holder';
            const inner = new THREE.Group();
            inner.name = 'hero-3a-glb-model';
            inner.add(rootModel);
            glbHolder.add(inner);

            // 构建 GPU TSL 关节步行/疾跑/踏水凌波/披风动态变形节点（双关节屈肘摆臂 + 高抬膝后撩步跑，0ms CPU！）
            const buildHeroArticulatedPosNode = (zFoot, heightSpan) => {
              const zFootF = float(zFoot);
              const invSpan = float(1.0 / Math.max(0.2, heightSpan));
              // 依据 hero-lixiaoyao.glb 实测顶点切片精准锚定关节枢轴（+Y 朝前、-Y 朝背、+Z 朝脚、-Z 朝头）
              const hipZ = float(zFoot - heightSpan * 0.475);
              const kneeZ = float(zFoot - heightSpan * 0.255);
              const shoulderZ = float(zFoot - heightSpan * 0.745);
              const elbowZ = float(zFoot - heightSpan * 0.605);
              const hipY = float(0.014);
              const kneeY = float(0.022);
              const shoulderY = float(0.014);
              const elbowY = float(0.026);

              return Fn(() => {
                const orig = positionLocal;
                const p = orig.toVar();
                const h = tslClamp(zFootF.sub(orig.z).mul(invSpan), 0.0, 1.0);
                const walkAmp = glbAnimUniforms.uWalkAmp;
                const walkPhase = glbAnimUniforms.uWalkPhase;
                const runB = glbAnimUniforms.uRunBlend;
                const glideW = glbAnimUniforms.uGlideWeight;
                const cloakW = glbAnimUniforms.uCloakWind;
                const tNow = glbAnimUniforms.uTime;

                // 1) 双腿与双靴关节步态（步行舒展稳健 -> 加速自然切换为协调提膝、足跟后撩的奔跑动作，同时抑制外摆衣裾僵硬翘起！）
                If(walkAmp.greaterThan(0.002), () => {
                  const legHeightMask = float(1.0).sub(tslSmoothstep(0.41, 0.49, h));
                  const notBackCloak = tslSmoothstep(-0.072, -0.028, orig.y);
                  // 抑制外侧宽衣摆（|x|>0.095, h∈0.16..0.42）随大腿过度上掀形成前翘硬角，保持衣袍顺腿自然飘垂！
                  const robeFlapDamp = float(1.0).sub(
                    tslSmoothstep(0.088, 0.148, abs(orig.x))
                      .mul(tslSmoothstep(0.14, 0.24, h))
                      .mul(float(1.0).sub(tslSmoothstep(0.38, 0.46, h)))
                      .mul(0.55)
                  );
                  const frontSkirtDamp = float(1.0).sub(
                    tslSmoothstep(0.062, 0.108, orig.y)
                      .mul(tslSmoothstep(0.14, 0.26, h))
                      .mul(0.52)
                  );
                  const legMask = legHeightMask.mul(notBackCloak).mul(robeFlapDamp).mul(frontSkirtDamp);

                  If(legMask.greaterThan(0.002), () => {
                    // 左右腿平滑分离（脚靴/小腿在 |x|>0.015 处 100% 无中间顶点，髋根处自然柔和过渡）
                    const sideSign = tslSmoothstep(-0.016, 0.016, orig.x).mul(2.0).sub(1.0);
                    const legWeight = abs(sideSign);
                    const legPhase = walkPhase.add(select(sideSign.greaterThanEqual(0.0), float(0.0), float(3.14159265)));

                    // (a) 髋关节前后步幅（步行 ±0.42 rad -> 奔跑 ±0.58 rad，舒展协调且不扯飞下摆长袍！）
                    const stanceWave = sin(legPhase).add(sin(legPhase.mul(3.0)).mul(0.08)).mul(0.95);
                    const hipSwingSpan = float(0.42).add(runB.mul(0.16));
                    const runKneeBias = runB.mul(0.06);
                    const hipAng = stanceWave.mul(hipSwingSpan).add(runKneeBias).mul(walkAmp).mul(legMask).mul(legWeight);
                    const cosH = cos(hipAng);
                    const sinH = sin(hipAng);
                    const dyH = orig.y.sub(hipY);
                    const dzH = orig.z.sub(hipZ);
                    const ry1 = hipY.add(dyH.mul(cosH)).add(dzH.mul(sinH));
                    const rz1 = hipZ.sub(dyH.mul(sinH)).add(dzH.mul(cosH));

                    // (b) 膝关节自然屈膝抬脚 + 奔跑后蹬足跟后撩（靴踝平滑无折角、步态轻快稳健！）
                    const kneeMask = float(1.0).sub(tslSmoothstep(0.18, 0.30, h)).mul(notBackCloak).mul(robeFlapDamp).mul(legWeight);
                    const swingLift = max(0.0, cos(legPhase.sub(0.32)));
                    const heelKick = max(0.0, sin(legPhase.add(0.40)).negate());
                    const kneeFlexBase = swingLift.mul(float(0.48).add(runB.mul(0.46)))
                      .add(heelKick.mul(runB.mul(0.62)))
                      .add(runB.mul(0.08));
                    const kneeAng = kneeFlexBase.mul(walkAmp).mul(kneeMask);

                    // 旋转后的膝盖枢轴点
                    const kdy = kneeY.sub(hipY);
                    const kdz = kneeZ.sub(hipZ);
                    const rKneeY = hipY.add(kdy.mul(cosH)).add(kdz.mul(sinH));
                    const rKneeZ = hipZ.sub(kdy.mul(sinH)).add(kdz.mul(cosH));

                    const cosK = cos(kneeAng);
                    const sinK = sin(kneeAng);
                    const sdy = ry1.sub(rKneeY);
                    const sdz = rz1.sub(rKneeZ);
                    const ry2 = rKneeY.add(sdy.mul(cosK)).sub(sdz.mul(sinK));
                    const rz2 = rKneeZ.add(sdy.mul(sinK)).add(sdz.mul(cosK));

                    // 脚掌整体刚性微抬（h<=0.12 全靴等量抬升防靴底折弯，清晰展现奔跑步态蹬地与腾空！）
                    const footLift = swingLift.mul(float(0.022).add(runB.mul(0.026))).mul(walkAmp).mul(float(1.0).sub(tslSmoothstep(0.12, 0.24, h))).mul(legWeight);
                    p.y.assign(ry2);
                    p.z.assign(rz2.sub(footLift));
                  });

                  // 2) 双臂双关节协调反相摆动（严格依据实测 GLB 臂部包络，内缘 X 阈值随高度自适配：
                  //    肩上臂 |x|>0.124，肘以下前臂与手掌外展于 |x|>0.166，100% 剔除腰部深蓝衣摆防衣角前翘！）
                  const frontHandAllow = tslSmoothstep(0.048, 0.072, orig.y).mul(0.030);
                  const armInnerX = float(0.162).sub(tslSmoothstep(0.49, 0.66, h).mul(0.038)).sub(frontHandAllow);
                  const armXMask = tslSmoothstep(armInnerX, armInnerX.add(0.014), abs(orig.x));
                  const armYMask = tslSmoothstep(-0.042, 0.006, orig.y);
                  const armHMask = tslSmoothstep(0.365, 0.395, h).mul(float(1.0).sub(tslSmoothstep(0.735, 0.785, h)));
                  const armMask = armXMask.mul(armYMask).mul(armHMask);
                  If(armMask.greaterThan(0.002), () => {
                    const armSide = select(orig.x.greaterThanEqual(0.0), float(1.0), float(-1.0));
                    const armPhase = walkPhase.add(select(armSide.greaterThanEqual(0.0), float(3.14159265), float(0.0)));
                    const armSin = sin(armPhase);
                    const armForward = max(0.0, armSin);

                    // (a) 肩关节前后摆动（步行 ±0.30 rad -> 奔跑 ±0.64 rad，后摆拉肘自然、前摆护胸不举过高！）
                    const shoulderSwing = float(0.30).add(runB.mul(0.34));
                    const shoulderAng = armSin.mul(shoulderSwing).sub(runB.mul(0.14)).mul(walkAmp).mul(armMask);
                    const cosS = cos(shoulderAng);
                    const sinS = sin(shoulderAng);
                    const sdy0 = orig.y.sub(shoulderY);
                    const sdz0 = orig.z.sub(shoulderZ);
                    const ay1 = shoulderY.add(sdy0.mul(cosS)).add(sdz0.mul(sinS));
                    const az1 = shoulderZ.sub(sdy0.mul(sinS)).add(sdz0.mul(cosS));

                    // (b) 肘关节自然向前屈曲（叠加原模约 18° 垂肘基准 -> 奔跑叠加 0.76~0.98 rad 达 ~80°~95° 黄金腰胸跑姿屈肘！）
                    const elbowMask = float(1.0).sub(tslSmoothstep(0.565, 0.640, h)).mul(armMask);
                    const elbowFlex = float(0.12).add(runB.mul(0.68)).add(armForward.mul(float(0.10).add(runB.mul(0.22)))).mul(walkAmp).mul(elbowMask);

                    const edy = elbowY.sub(shoulderY);
                    const edz = elbowZ.sub(shoulderZ);
                    const rElbowY = shoulderY.add(edy.mul(cosS)).add(edz.mul(sinS));
                    const rElbowZ = shoulderZ.sub(edy.mul(sinS)).add(edz.mul(cosS));

                    const cosE = cos(elbowFlex);
                    const sinE = sin(elbowFlex);
                    const fdy = ay1.sub(rElbowY);
                    const fdz = az1.sub(rElbowZ);
                    const ay2 = rElbowY.add(fdy.mul(cosE)).add(fdz.mul(sinE));
                    const az2 = rElbowZ.sub(fdy.mul(sinE)).add(fdz.mul(cosE));

                    // 奔跑前摆时小臂自然略向胸前微收，呈现真实跑姿内收弧线
                    const armInward = armSide.negate().mul(armForward.mul(0.024).add(0.012)).mul(runB).mul(walkAmp).mul(elbowMask);
                    p.x.addAssign(armInward);
                    p.y.assign(ay2);
                    p.z.assign(az2);
                  });
                });

                // 3) 背后赭黄大氅披风随步履、御风与踏水凌波实时猎猎翻飞！
                const cloakYMask = float(1.0).sub(tslSmoothstep(-0.068, -0.024, orig.y));
                const cloakHMask = float(1.0).sub(tslSmoothstep(0.68, 0.79, h));
                const cloakMask = cloakYMask.mul(cloakHMask);
                If(cloakMask.greaterThan(0.002), () => {
                  const drop = tslClamp(float(0.76).sub(h).div(0.68), 0.0, 1.0);
                  const dropPow = pow(drop, 1.45);
                  const flowDrive = cloakW.add(walkAmp.mul(0.48)).add(glideW.mul(0.95));
                  const wave = sin(tNow.mul(float(5.2).add(flowDrive.mul(3.4))).sub(drop.mul(6.8)).add(orig.x.mul(10.5)));
                  const wave2 = cos(tNow.mul(float(3.8).add(flowDrive.mul(2.4))).sub(drop.mul(4.5)));
                  const billowBack = float(0.012).add(flowDrive.mul(0.088)).mul(dropPow).mul(cloakMask);
                  const billowUp = float(0.004).add(flowDrive.mul(0.042)).mul(dropPow).mul(cloakMask);
                  const flutter = wave.mul(float(0.008).add(flowDrive.mul(0.022))).mul(dropPow).mul(cloakMask);
                  p.y.subAssign(billowBack.add(flutter));
                  p.z.subAssign(billowUp);
                  p.x.addAssign(wave2.mul(float(0.004).add(flowDrive.mul(0.014))).mul(dropPow).mul(cloakMask));
                });

                return p;
              });
            };

            // 校准材质 PBR 参数与色彩空间（升级为 WebGPU SongStandardNodeMaterial 实现零 CPU 双足步行 + 434k 三角阴影卸荷！）
            const detectedBones = {};
            const meshesForUpgrade = [];
            rootModel.traverse(obj => {
              if (obj.isBone) {
                const bn = obj.name.toLowerCase();
                if (!detectedBones.head && bn.includes('head')) detectedBones.head = obj;
                if (!detectedBones.neck && bn.includes('neck')) detectedBones.neck = obj;
                if (!detectedBones.spine && (bn.includes('spine2') || bn.includes('chest') || bn.includes('spine'))) detectedBones.spine = obj;
                if (!detectedBones.leftArm && (bn.includes('leftarm') || bn.includes('arm_l') || bn.includes('upperarm_l'))) detectedBones.leftArm = obj;
                if (!detectedBones.rightArm && (bn.includes('rightarm') || bn.includes('arm_r') || bn.includes('upperarm_r'))) detectedBones.rightArm = obj;
                if (!detectedBones.leftForeArm && (bn.includes('leftforearm') || bn.includes('forearm_l') || bn.includes('lowerarm_l'))) detectedBones.leftForeArm = obj;
                if (!detectedBones.rightForeArm && (bn.includes('rightforearm') || bn.includes('forearm_r') || bn.includes('lowerarm_r'))) detectedBones.rightForeArm = obj;
              }
              if (obj.isMesh) meshesForUpgrade.push(obj);
            });
            const hasSkeleton = Object.keys(detectedBones).length > 0 || (gltf.animations && gltf.animations.length > 0);

            (async () => {
              await downscaleMaterialTextures(rootModel, heroTextures(quality));
              const skin = meshesForUpgrade.find(m => m.isSkinnedMesh);
              player.userData.hero.selectDetail = await bindHeroDetail(gltf, skin, quality);
              if (skin) {
                player.userData.hero.glbSkin = skin;
                skin.layers.enable(30);
              }

              for (const obj of meshesForUpgrade) {
                // Flight uses the capsule. On foot a separate draw range
                // reuses the posed body, clothes and ponytail for the sun.
                const geo = obj.geometry;
                const triCount = geo?.index ? geo.index.count / 3 : (geo?.attributes?.position?.count || 0) / 3;
                obj.castShadow = triCount < 12000;
                obj.receiveShadow = true;
                if (obj.isSkinnedMesh) obj.frustumCulled = false;
                if (geo && !geo.attributes.normal) geo.computeVertexNormals();
                if (geo && !geo.boundingBox) geo.computeBoundingBox();
                const hasVC = Boolean(geo?.attributes?.color);
                const bb = geo?.boundingBox;
                const isZUpStatic = !hasSkeleton && bb && (bb.max.z - bb.min.z) > (bb.max.y - bb.min.y) * 1.6;
                const localPosNode = isZUpStatic ? buildHeroArticulatedPosNode(bb.max.z, bb.max.z - bb.min.z) : null;

                const matsList = Array.isArray(obj.material) ? obj.material : [obj.material];
                const upgraded = matsList.map(m => {
                  if (m?.map) {
                    m.map.colorSpace = THREE.SRGBColorSpace;
                    m.map.anisotropy = 8;
                    m.map.needsUpdate = true;
                  }
                  const nodeMat = new SongStandardNodeMaterial({
                    color: m?.color ? m.color.clone() : new THREE.Color(0xffffff),
                    map: m?.map || null,
                    normalMap: m?.normalMap || null,
                    normalScale: m?.normalScale ? m.normalScale.clone() : new THREE.Vector2(1, 1),
                    roughnessMap: m?.roughnessMap || null,
                    metalnessMap: m?.metalnessMap || null,
                    aoMap: m?.aoMap || null,
                    vertexColors: hasVC && !m?.map,
                    metalness: m?.metalnessMap ? (m.metalness ?? 1.0) : clamp(m?.metalness ?? 0.05, 0, 0.22),
                    roughness: m?.roughnessMap ? (m.roughness ?? 1.0) : clamp(m?.roughness ?? 0.68, 0.46, 0.92),
                    emissive: m?.map ? new THREE.Color(0xffffff) : (m?.emissive ? m.emissive.clone() : new THREE.Color(0x000000)),
                    emissiveMap: m?.map || m?.emissiveMap || null,
                    emissiveIntensity: m?.map ? 0.08 : (m?.emissiveIntensity ?? 0),
                    side: THREE.FrontSide,
                    localPositionNode: localPosNode,
                  });
                  if(obj.isSkinnedMesh)boots.dress(nodeMat);
                  nodeMat.needsUpdate = true;
                  return nodeMat;
                });
                obj.material = Array.isArray(obj.material) ? upgraded : upgraded[0];
              }
              await stitchSkin(skin);

              // 归一化净身高，包围盒另计发髻和靴底。
              inner.rotation.y = glbBaseYaw;
              glbHolder.updateMatrixWorld(true);
              const box = new THREE.Box3().setFromObject(inner);
              const size = new THREE.Vector3();
              const center = new THREE.Vector3();
              box.getSize(size);
              box.getCenter(center);
              const targetHeight = SONG_METRICS.HERO_HEIGHT_M + heroTrim;
              const scale = size.y > 0.001 ? targetHeight / size.y : 1;
              inner.scale.setScalar(scale);
              player.userData.hero.strideScale = scale;
              inner.position.set(
                -center.x * scale,
                0.044 - box.min.y * scale,
                -center.z * scale,
              );
              glbHolder.updateMatrixWorld(true);

              // 140 三角轻量化隐形人物投影剪影代理（colorWrite=false/depthWrite=false 主画面 100% 不可见，仅在阴影通道投射实影，消除 434k 阴影开销！）
              const shadowProxyMat = new THREE.MeshBasicMaterial({
                color: 0x000000,
                colorWrite: false,
                depthWrite: false,
              });
              const shadowProxy = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 1.16, 4, 8), shadowProxyMat);
              shadowProxy.name = 'hero-shadow-proxy';
              shadowProxy.position.set(0, 0.92, 0.0);
              shadowProxy.castShadow = true;
              shadowProxy.receiveShadow = false;
              glbHolder.add(shadowProxy);

              // 若自带标准骨骼动画剪辑（Idle / Walk / Run / Jump / SwordFlight）则启用 AnimationMixer 五态平滑权重混合！
              let mixer = null;
              let glbActions = null;
              if (gltf.animations && gltf.animations.length > 0) {
                mixer = new THREE.AnimationMixer(rootModel);
                const findClip = re => gltf.animations.find(a => re.test(a.name));
                const named = {
                  Idle: findClip(/^idle$|stand|hover/i) || gltf.animations[0],
                  Walk: findClip(/^walk$/i) || null,
                  Run: findClip(/^run$|sprint/i) || null,
                  Jump: findClip(/^jump$|leap|air/i) || null,
                  SwordFlight: findClip(/sword|flight|fly/i) || null,
                };
                if (!portrait) bindCapturedGaits(player.userData.hero, named);
                glbActions = {};
                for (const [key, clip] of Object.entries(named)) {
                  if (!clip) continue;
                  const act = mixer.clipAction(clip);
                  act.enabled = true;
                  if (key === 'Jump') {
                    act.setLoop(THREE.LoopOnce, 1);
                    act.clampWhenFinished = true;
                  }
                  act.setEffectiveWeight(key === 'Idle' ? 1.0 : 0.0);
                  act.play();
                  glbActions[key] = act;
                }
              }

              rider.add(glbHolder);
              if(study)study.pelvisJoint.visible=false;
              // 适配 3A 御剑仙姿：略微拓宽青霜仙剑剑身宽度，令双靴稳踏剑脊零悬空！
              sword.scale.set(1.38, 1.05, 1.0);
              player.userData.hero.glbHolder = glbHolder;
              player.userData.hero.shadowProxy = shadowProxy;
              player.userData.hero.glbMixer = mixer;
              player.userData.hero.glbActions = glbActions;
              player.userData.hero.motion = glbActions ? createHeroMotion(skin,glbActions.Idle?.getClip()) : null;
              player.userData.hero.glbClipWeights = { Idle: 1, Walk: 0, Run: 0, Jump: 0, SwordFlight: 0 };
              player.userData.hero.activeClipName = glbActions ? 'Idle' : null;
              player.userData.hero.glbBones = Object.keys(detectedBones).length ? detectedBones : null;
              player.userData.hero.glbLoaded = true;
              player.userData.hero.glbHeadWorldY = 0.044 + targetHeight * 0.885;
              resolve(true);
            })().catch(error => {
              console.warn('主角骨架载入失败',error);
              if(url!==LEGACY_HERO)loadModel(LEGACY_HERO);
              else resolve(false);
            });
          },
          undefined,
          () => {
            if (url !== LEGACY_HERO) loadModel(LEGACY_HERO);
            else resolve(false);
          },
        );
      loadModel(glbUrl);
    });
  }

  updateHero(player, 0, 0, { player: { speed: 0, bank: 0, pitch: 0 } });
  return player;
}

export function updateHero(player, dt, time, state = {}, walkingShadows = false) {
  const hero = player.userData.hero;
  if (!hero) throw new Error('人物缺少 hero 动画状态');

  const speed = Math.abs(state.player?.speed || 0);
  const velY = state.player?.velocity?.[1] || 0;
  const boosting = Boolean(state.player?.boosting);
  const skimming=!!hero.companion?.skimming;
  const touringMode = skimming ? 'flight' : state.touringMode || (hero.sword && !hero.sword.visible ? 'walk' : 'flight');
  if(skimming||hero.skimming){
    if(hero.sword)hero.sword.visible=touringMode==='flight';
    if(hero.swordAura)hero.swordAura.visible=touringMode==='flight';
    hero.skimming=skimming;
  }
  if (hero.glbSkin) hero.glbSkin.castShadow = walkingShadows && touringMode === 'walk';
  const carrying=!!hero.companion?.embrace;
  if (dt === 0 && hero.motionMode === touringMode && carrying===hero.carrying) return;
  hero.carrying=carrying;
  const isWalk = touringMode === 'walk';
  const isWalkJumping = isWalk && (state.player?.walkAirborne ?? (Math.abs(velY) > 1.15));
  const isWaterWalk = Boolean(state.waterWalking) && isWalk;
  // On foot, the ground contact follows the boots every frame. Leaving the
  // proxy in the cached sun map would show a second shadow at the old position.
  if (hero.shadowProxy) hero.shadowProxy.visible = !isWalk;
  const isBoat = touringMode === 'boat';
  const isCarriage = touringMode === 'carriage';

  const targetWind = clamp(speed / 34 + (boosting ? 0.26 : 0) + (isWaterWalk ? 0.28 : 0) + (isWalkJumping ? 0.32 : 0), 0, 1.35);
  const blend = dt > 0 ? 1 - Math.exp(-Math.max(0, dt) * 6.5) : 1;

  hero.wind = THREE.MathUtils.lerp(hero.wind, targetWind, blend);
  hero.bank = THREE.MathUtils.lerp(hero.bank, state.player?.bank || 0, blend);
  hero.pitch = THREE.MathUtils.lerp(hero.pitch, state.player?.pitch || 0, blend);

  // 步态相位、跑步混合与轻功踏水融合状态（常速悠然步行 1.6m/s -> 按住 Shift 加速自然切换屈肘高膝奔跑 4.4m/s，步幅步频严格锁地！）
  const movingWalk = isWalk && speed > 0.14;
  const targetRunBlend = (movingWalk && !isWaterWalk && !isWalkJumping)
    ? THREE.MathUtils.smoothstep(speed, 2.05, 3.25)
    : 0.0;
  const targetWalkAmp = !movingWalk || isWaterWalk
    ? 0
    : (isWalkJumping
      ? 0.24
      : clamp(0.56 + (speed - 0.8) * 0.16, 0.48, 1.08));
  const targetGlideW = isWaterWalk ? (speed > 0.35 ? 1.0 : 0.45) : 0.0;
  const targetWalkModeBlend = isWalk ? 1.0 : 0.0;

  hero.walkAmp = THREE.MathUtils.lerp(hero.walkAmp ?? 0, targetWalkAmp, dt > 0 ? (1 - Math.exp(-dt * 14.0)) : 1);
  hero.runBlend = THREE.MathUtils.lerp(hero.runBlend ?? 0, targetRunBlend, dt > 0 ? (1 - Math.exp(-dt * 13.0)) : 1);
  hero.glideWeight = THREE.MathUtils.lerp(hero.glideWeight ?? 0, targetGlideW, blend);
  hero.walkModeBlend = THREE.MathUtils.lerp(hero.walkModeBlend ?? 0, targetWalkModeBlend, dt > 0 ? (1 - Math.exp(-dt * 10.0)) : 1);
  const runB = hero.runBlend;

  if (dt > 0) {
    if (movingWalk && hero.walkAmp > 0.02) {
      // 按当前步幅与跑步幅度实时解算单周期步距：步行约 1.35m/周期，奔跑跨步伸展至 ~2.55m/周期（~2.8~3.2 步/秒自然协调跑频！）
      const effAmp = clamp(hero.walkAmp, 0.35, 1.25);
      const peakHipRad = (0.42 + runB * 0.16) * effAmp;
      const strideCycleLen = Math.max(0.82, 4.0 * 0.86 * Math.sin(peakHipRad) * (0.94 + runB * 0.24));
      const cadence = isWaterWalk
        ? (4.4 + Math.min(speed, 13) * 0.38)
        : ((Math.min(speed, 8.8) / strideCycleLen) * TAU);
      hero.walkPhase = (hero.walkPhase + dt * cadence) % (TAU * 100);
    } else {
      // 停步平滑归零步相（防止单脚停在半空）
      const nearZero = Math.round(hero.walkPhase / Math.PI) * Math.PI;
      hero.walkPhase = THREE.MathUtils.lerp(hero.walkPhase, nearZero, 1 - Math.exp(-dt * 11.0));
    }
  }

  const walkSin = Math.sin(hero.walkPhase);
  const walkCos = Math.cos(hero.walkPhase);
  // 步行采用倒立摆微伏，奔跑自动切为弹性腾空/缓冲跃动曲线（每步前蹬微腾、落脚微沉，节奏感与协调度拉满！）
  const walkPendulumBob = (Math.abs(walkCos) * 0.024 - 0.022) * Math.min(1.12, hero.walkAmp);
  const runSpringBob = (Math.sin(hero.walkPhase * 2.0 - 0.55) * 0.048 + 0.012) * Math.min(1.12, hero.walkAmp);
  const walkBob = THREE.MathUtils.lerp(walkPendulumBob, runSpringBob, runB) * (isWaterWalk ? 0.38 : 1.0);
  const breath = Math.sin(time * 2.15);
  const microSway = Math.cos(time * 1.45);
  const w = hero.wind;

  const hasSkeletalClips = Boolean(hero.glbLoaded && hero.glbMixer && hero.glbActions);
  const glideFloat = isWaterWalk ? (Math.sin(time * 3.8) * 0.024 + (boosting && speed > 4 ? 0.07 : 0)) : 0;
  // 标准骨骼 GLB 在 Blender 端已严格归一化靴底 z=0，落地偏移 -0.044 精确抵消剑脊 +0.044；静态旧模沿用原贴地偏移
  const footGroundOffset = hasSkeletalClips
    ? (isWalk || isBoat || isCarriage ? -0.044 : 0)
    : (isWalk ? -0.052 : (isBoat || isCarriage ? -0.044 : 0));
  hero.rider.position.y = footGroundOffset + (hasSkeletalClips ? 0 : (breath * 0.004 + walkBob)) + glideFloat;
  seatOnSword(hero,hero.companion?.riding && touringMode==='flight');
  hero.rider.rotation.z = hero.bank * (isWaterWalk ? 0.48 : 0.32)
    + (hasSkeletalClips ? 0 : (microSway * 0.006 + (isWalk && !isWaterWalk ? walkSin * (0.024 + runB * 0.022) * Math.min(1, hero.walkAmp) : 0)));
  const walkLean = hasSkeletalClips
    ? (isWaterWalk ? (-0.05 - clamp(speed / 16, 0, 1) * 0.12) : (isWalk ? 0 : (isBoat ? -0.01 : -w * 0.045)))
    : (isWaterWalk
      ? (-0.06 - clamp(speed / 16, 0, 1) * 0.14 - (boosting ? 0.06 : 0))
      : (isWalk ? (-0.035 * Math.min(1, speed / 2.0) - runB * 0.165) : (isBoat ? -0.015 : -w * 0.078)));
  hero.rider.rotation.x = isCarriage ? 0 : walkLean;

  if (hero.swordAura && hero.materials?.swordAura) {
    const auraStrength = clamp(0.05 + w * 0.14 + (boosting ? 0.14 : 0) + Math.sin(time * 5.2) * 0.02, 0.03, 0.36);
    hero.materials.swordAura.opacity = auraStrength;
    if (hero.materials.edge?.emissive) {
      hero.materials.swordAura.color.copy(hero.materials.edge.emissive).offsetHSL(0, 0.08, 0.34);
    }
  }

  // 同步 GPU TSL 步行/奔跑/轻功/披风 uniforms（仅静态无骨骼回退模型使用）
  if (hero.glbAnimUniforms) {
    hero.glbAnimUniforms.uWalkPhase.value = hero.walkPhase;
    hero.glbAnimUniforms.uWalkAmp.value = hero.walkAmp;
    hero.glbAnimUniforms.uRunBlend.value = runB;
    hero.glbAnimUniforms.uGlideWeight.value = hero.glideWeight;
    hero.glbAnimUniforms.uCloakWind.value = w + runB * 0.42 + (isBoat ? clamp(speed / 12, 0.15, 0.75) : 0);
    hero.glbAnimUniforms.uTime.value = time;
  }

  if (hero.glbLoaded && hero.glbHolder) {
    if (hasSkeletalClips) {
      // 标准骨骼五态权重融合（Idle / Walk / Run / Jump / SwordFlight）：按真实地速锁步频、无切换跳变！
      const acts = hero.glbActions;
      const cw = hero.glbClipWeights;
      const targets = { Idle: 0, Walk: 0, Run: 0, Jump: 0, SwordFlight: 0 };
      if (touringMode === 'flight') {
        targets[acts.SwordFlight ? 'SwordFlight' : 'Idle'] = 1.0;
      } else if (isBoat || isCarriage) {
        targets.Idle = 1.0;
      } else if (isWalkJumping && acts.Jump) {
        if (!hero.wasAirborne || hero.lastJumpId !== state.player?.walkJumpId) {
          acts.Jump.reset().play();
          hero.lastJumpId = state.player?.walkJumpId;
        }
        targets.Jump = 1.0;
      } else if (isWaterWalk) {
        // 踏水凌波保持仙姿滑行，双足稳立莲光之上绝不迈步或混入奔跑动画！
        targets[acts.SwordFlight ? 'SwordFlight' : 'Idle'] = 1.0;
      } else {
        const moveFactor = THREE.MathUtils.smoothstep(speed, 0.12, 0.65);
        targets.Idle = 1.0 - moveFactor;
        if (acts.Run && acts.Walk) {
          // Mixer 已对权重进行平滑。避免再次过滤导致加速时仍播慢走。
          targets.Run = moveFactor * targetRunBlend;
          targets.Walk = moveFactor * (1.0 - targetRunBlend);
        } else if (acts.Walk) {
          targets.Walk = moveFactor;
        } else {
          targets.Idle = 1.0;
        }
      }

      hero.wasAirborne = isWalkJumping;
      const clipLerp = isCarriage || dt === 0 ? 1 : 1 - Math.exp(-dt * 12);
      hero.motionMode = touringMode;
      let wSum = 0;
      for (const k of Object.keys(targets)) {
        if (!acts[k]) {
          cw[k] = 0;
          continue;
        }
        cw[k] = THREE.MathUtils.lerp(cw[k] ?? 0, targets[k], clipLerp);
        wSum += cw[k];
      }
      let bestClip = 'Idle';
      let bestW = -1;
      for (const k of Object.keys(targets)) {
        const act = acts[k];
        if (!act) continue;
        const normW = wSum > 1e-4 ? (cw[k] / wSum) : (k === 'Idle' ? 1 : 0);
        cw[k] = normW;
        act.setEffectiveWeight(normW);
        if (normW > bestW) {
          bestW = normW;
          bestClip = k;
        }
      }
      hero.activeClipName = isCarriage ? 'Seated' : bestClip;
      // 共用按实际位移推进的步相。换挡时左右脚仍保持同相，倒退时反向采样。
      const p = state.player || {};
      if (dt > 0 && movingWalk && !isWalkJumping && !isWaterWalk) {
        const along = (p.velocity?.[0] || 0) * Math.sin(p.yaw || 0) - (p.velocity?.[2] || 0) * Math.cos(p.yaw || 0);
        const walkStride = hero.captureStride ?? 1.65;
        const runStride = hero.captureRunStride ?? 3.12;
        // 起步时混有站姿，步幅较小。按当前真实混合权重推算每周期位移。
        const stride = Math.max(.96, (cw.Walk * walkStride + cw.Run * runStride) * (hero.strideScale ?? 1));
        const nextPhase = (hero.stridePhase ?? 0) + (along < 0 ? -1 : 1) * speed * dt / stride;
        hero.stridePhase = nextPhase - Math.floor(nextPhase);
      } else if (isWalk && !movingWalk && cw.Idle > .995) {
        // 完全收步后回到最近的双腿交会相位，下一步从身下发力。
        hero.stridePhase = (Math.round((hero.stridePhase ?? 0) * 2) % 2) * .5;
      }
      for (const action of [acts.Walk, acts.Run]) {
        if (!action) continue;
        const clip = action.getClip();
        const begin = clip.tracks[0]?.times[0] ?? 0;
        action.timeScale = 0;
        action.time = begin + (hero.stridePhase ?? 0) * (clip.duration - begin);
      }
      if (acts.SwordFlight) acts.SwordFlight.timeScale = clamp(0.85 + w * 0.85, 0.85, 2.20);
      if (acts.Idle) acts.Idle.timeScale = 1.0;
      if (acts.Jump) acts.Jump.timeScale = 1.0;
      hero.motion?.restore();
      hero.glbMixer.update(dt);

      const baseYaw = isWalk
        ? (-hero.bank * 0.14)
        : (isBoat ? (0.10 - hero.bank * 0.08) : (0.12 - hero.bank * 0.10));
      hero.glbHolder.rotation.y = isCarriage ? 0 : THREE.MathUtils.lerp(hero.glbHolder.rotation.y, baseYaw, dt > 0 ? (1 - Math.exp(-dt * 10.0)) : 0);
      hero.glbHolder.position.set(0,0,0);
      hero.motion?.pose(player, dt, p, touringMode, isWalkJumping, isWaterWalk);
      return;
    }

    if (hero.glbMixer && dt > 0) hero.glbMixer.update(dt);
    // 静态旧模回退：漫步/奔跑时身姿回正朝前并随臂腿反相轻扭腰肩；御剑时保持经典微侧踏剑仙姿；泛舟时负手微侧赏景！
    const baseYaw = isWalk
      ? (walkSin * (0.055 + runB * 0.055) * Math.min(1.1, hero.walkAmp) - hero.bank * 0.16)
      : (isBoat ? (0.14 - hero.bank * 0.10) : (0.26 - hero.bank * 0.12));
    hero.glbHolder.rotation.y = THREE.MathUtils.lerp(hero.glbHolder.rotation.y, baseYaw, dt > 0 ? (1 - Math.exp(-dt * 10.0)) : 1);
    // 落地漫步时鞋底精准贴合地面 y=0（去除御剑时的 +0.044 剑脊垫高！）
    hero.glbHolder.position.y = isWalk ? -0.052 : (isBoat ? -0.032 : 0.0);
    if (hero.glbBones) {
      const b = hero.glbBones;
      if (b.head) {
        b.head.rotation.y = (isWalk ? 0 : -0.10) - hero.bank * 0.24 + microSway * 0.02;
        b.head.rotation.x = 0.02 + w * 0.08 - hero.pitch * 0.14;
      }
      if (b.spine) {
        b.spine.rotation.x = -0.02 - w * 0.05 + breath * 0.012;
      }
    }
    return;
  }

  // Only the offline garment tests have the old construction rig.
  if(renderedWorld)return;
  const procWalkYaw = THREE.MathUtils.lerp(0.36 - w * 0.045 + hero.bank * 0.08, walkSin * (0.08 + runB * 0.06) * hero.walkAmp, hero.walkModeBlend);
  hero.pelvisJoint.rotation.y = procWalkYaw;
  if (hero.legJoints && hero.legJoints.length >= 2) {
    const strideRad = walkSin * (0.46 + runB * 0.24) * hero.walkAmp;
    hero.legJoints[0].rotation.x = isCarriage ? 1.10 : strideRad;
    hero.legJoints[1].rotation.x = isCarriage ? 1.10 : -strideRad;
  }
  hero.chestJoint.rotation.x = -0.042 - w * 0.060 - runB * 0.12 + breath * 0.011;
  hero.chestJoint.rotation.y = THREE.MathUtils.lerp(-0.22 + w * 0.038 - hero.bank * 0.14, -walkSin * (0.06 + runB * 0.06) * hero.walkAmp, hero.walkModeBlend);
  hero.chestJoint.rotation.z = -hero.bank * 0.08;

  hero.neckJoint.rotation.x = 0.032 + w * 0.125 + runB * 0.08 - breath * 0.010 - hero.pitch * 0.18;
  hero.neckJoint.rotation.y = THREE.MathUtils.lerp(-0.14 + w * 0.01 - hero.bank * 0.22 + microSway * 0.014, -hero.bank * 0.18, hero.walkModeBlend);
  hero.neckJoint.rotation.z = hero.bank * 0.10;

  const procArmSwing = (0.36 + runB * 0.36) * hero.walkAmp;
  hero.armR.armGroup.rotation.x = breath * 0.022 - w * 0.038 - walkSin * procArmSwing - runB * 0.18;
  hero.armR.armGroup.rotation.z = microSway * 0.016;
  hero.armL.armGroup.rotation.x = walkSin * procArmSwing - runB * 0.18;
  hero.armL.armGroup.rotation.z = breath * 0.015 + w * 0.028;

  hero.gourdJoint.rotation.z = 0.22 + Math.sin(time * 3.0 + 0.7) * (0.035 + w * 0.08) - hero.bank * 0.22;
  hero.gourdJoint.rotation.x = 0.08 + w * 0.16 + Math.cos(time * 2.5) * 0.028;
  if (hero.sachetJoint) {
    hero.sachetJoint.rotation.x = 0.10 + w * 0.28 + Math.sin(time * 3.4 + 1.1) * (0.04 + w * 0.06);
    hero.sachetJoint.rotation.z = -hero.bank * 0.24 + Math.cos(time * 2.9) * 0.03;
  }
  if (hero.swordAura && hero.materials?.swordAura) {
    const auraStrength = clamp(0.05 + w * 0.14 + (boosting ? 0.14 : 0) + Math.sin(time * 5.2) * 0.02, 0.03, 0.36);
    hero.materials.swordAura.opacity = auraStrength;
    if (hero.materials.edge?.emissive) {
      hero.materials.swordAura.color.copy(hero.materials.edge.emissive).offsetHSL(0, 0.08, 0.34);
    }
  }

  // 斜背于大氅外的精巧竹斗笠随御剑疾风轻摆（顺大氅倾角净空，绝不穿模！）
  if (hero.hatGroup) {
    hero.hatGroup.rotation.x = 1.22 + w * 0.08 + Math.sin(time * 2.6) * 0.012;
    hero.hatGroup.rotation.y = 0.06 - hero.bank * 0.05;
    hero.hatGroup.rotation.z = -0.14 - hero.bank * 0.06 + Math.cos(time * 2.2) * 0.010;
  }

  // 丝缎长发瀑整体随御剑疾风柔和扬起（杜绝僵硬折角）
  hero.ponytailJoint.rotation.x = 0.06 + w * 0.34 + Math.sin(time * (2.6 + w * 1.6)) * (0.018 + w * 0.032);
  hero.ponytailJoint.rotation.y = -hero.bank * 0.18 + Math.cos(time * 2.1) * (0.016 + w * 0.028);
  hero.ponytailJoint.rotation.z = -hero.bank * 0.12 + Math.sin(time * 2.3 + 1.1) * 0.020;

  hero.normalTick = (hero.normalTick + 1) % 3;
  const recomputeNrm = dt === 0 || hero.normalTick === 0;

  // 双面仙袍长裾、飞仙流云披帛与丝缎墨发瀑的三维行波风场模拟
  for (const item of hero.dynamicShells) {
    const shell = item.mesh.userData.shell;
    if (!shell) continue;
    const { gridCount, rows, cols, halfT, halfTArr, baseMidPos, baseMidNrm } = shell;
    const posAttr = item.mesh.geometry.attributes.position;
    const arr = posAttr.array;

    for (let i = 0; i < gridCount; i++) {
      const r = Math.floor(i / (cols + 1));
      const c = i % (cols + 1);
      const t = r / rows;
      const s = c / cols;
      const weight = t * t;
      const ht = halfTArr ? halfTArr[i] : halfT;

      let mx = baseMidPos[i * 3];
      let my = baseMidPos[i * 3 + 1];
      let mz = baseMidPos[i * 3 + 2];

      if (item.kind === 'pibo') {
        const wave1 = Math.sin(time * (3.4 + w * 3.0) - t * 5.6 + s * 2.2 + item.phase);
        const wave2 = Math.cos(time * (4.6 + w * 3.4) - t * 7.8 + item.phase * 0.7);
        mx += (wave1 * (0.026 + w * 0.065) - hero.bank * 0.16) * weight;
        my += weight * w * 0.28 + wave2 * weight * (0.018 + w * 0.042);
        mz += weight * (0.035 + w * 0.36) + wave1 * weight * (0.020 + w * 0.048);
      } else if (item.kind === 'hairCascade') {
        const wave = Math.sin(time * (3.0 + w * 2.4) - t * 4.8 + item.phase);
        mx += (wave * (0.012 + w * 0.030) - hero.bank * 0.09) * weight;
        my += weight * w * 0.12 + Math.cos(time * 3.6 - t * 5.2) * weight * 0.010;
        mz += weight * (0.018 + w * 0.18) + wave * weight * (0.012 + w * 0.028);
      } else {
        const wave = Math.sin(time * (2.6 + w * 2.2) - t * 4.0 + mx * 6.5 + item.phase);
        mx += (wave * (0.010 + w * 0.028) - hero.bank * 0.07) * weight;
        my += Math.abs(wave) * weight * 0.008 + weight * w * 0.065;
        mz += weight * (0.016 + w * 0.18) + wave * weight * (0.010 + w * 0.026);
      }

      const nx = baseMidNrm[i * 3];
      const ny = baseMidNrm[i * 3 + 1];
      const nz = baseMidNrm[i * 3 + 2];

      arr[i * 3] = mx + nx * ht;
      arr[i * 3 + 1] = my + ny * ht;
      arr[i * 3 + 2] = mz + nz * ht;

      const j = gridCount + i;
      arr[j * 3] = mx - nx * ht;
      arr[j * 3 + 1] = my - ny * ht;
      arr[j * 3 + 2] = mz - nz * ht;
    }
    posAttr.needsUpdate = true;
    if (recomputeNrm) item.mesh.geometry.computeVertexNormals();
  }

  // 发带、腰间长绶与剑穗流风行波
  for (const rib of hero.dynamicRibbons) {
    const shell = rib.mesh.userData.shell;
    if (!shell) continue;
    const { gridCount, rows, cols, halfT, baseMidPos, baseMidNrm } = shell;
    const posAttr = rib.mesh.geometry.attributes.position;
    const arr = posAttr.array;

    for (let i = 0; i < gridCount; i++) {
      const r = Math.floor(i / (cols + 1));
      const t = r / rows;
      const weight = Math.pow(t, 1.45);
      const waveX = Math.sin(time * (3.8 + w * 3.2) - t * 6.2 + rib.phase);
      const waveY = Math.cos(time * (4.4 + w * 3.0) - t * 5.0 + rib.phase);

      const mx = baseMidPos[i * 3] + (waveX * (rib.amp * (0.35 + w * 0.95)) - hero.bank * 0.10) * weight;
      const my = baseMidPos[i * 3 + 1] + (w * rib.length * 0.34 + waveY * 0.022) * weight;
      const mz = baseMidPos[i * 3 + 2] + (w * rib.length * 0.42 + waveX * 0.018) * weight;

      const nx = baseMidNrm[i * 3];
      const ny = baseMidNrm[i * 3 + 1];
      const nz = baseMidNrm[i * 3 + 2];

      arr[i * 3] = mx + nx * halfT;
      arr[i * 3 + 1] = my + ny * halfT;
      arr[i * 3 + 2] = mz + nz * halfT;

      const j = gridCount + i;
      arr[j * 3] = mx - nx * halfT;
      arr[j * 3 + 1] = my - ny * halfT;
      arr[j * 3 + 2] = mz - nz * halfT;
    }
    posAttr.needsUpdate = true;
    if (recomputeNrm) rib.mesh.geometry.computeVertexNormals();
  }

  // 琵琶广袖袖肚随风轻盈鼓荡后飘
  for (const slv of hero.dynamicSleeves) {
    const posAttr = slv.mesh.geometry.attributes.position;
    const arr = posAttr.array;
    const base = slv.base;
    const count = posAttr.count;
    const cols = 33;
    const rows = Math.round(count / cols) - 1;
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / cols);
      const t = r / Math.max(1, rows);
      const puffMask = Math.sin(t * Math.PI);
      const flutter = Math.sin(time * (3.4 + w * 2.8) + t * 5.5 + slv.side) * 0.011 * (0.35 + w);
      arr[i * 3] = base[i * 3] + flutter * puffMask;
      arr[i * 3 + 1] = base[i * 3 + 1] + w * 0.022 * puffMask;
      arr[i * 3 + 2] = base[i * 3 + 2] + (0.012 + w * 0.068 + flutter * 0.6) * puffMask;
    }
    posAttr.needsUpdate = true;
    if (recomputeNrm) slv.mesh.geometry.computeVertexNormals();
  }
}
