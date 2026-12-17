import * as THREE from 'three/webgpu';
import {gardenReeds,naturalReedBeds} from './bianliang/garden-reeds.js';
import { getGlobalWindState, computeCookingSmokeFactor } from './wind-field.js';
import { createVolumetricSmokePlumeSprite } from './tsl/vfx-world-node.js';
import {towTeams} from './bianliang/tow-teams.js';
import {capitalDrifts} from './bianliang/capital-drifts.js';
import {launchRiverLights} from './world/river-lanterns.js';

// ============================================================================
// 《东京梦华录》×《清明上河图》汴梁活态氛围与水岸肌理组件
// 1. 东京夜市河灯、苑池莲灯和御沟中的小纸灯
// 2. 市井酒楼炊烟与古刹青烟（随全局实时风向风速袅袅升腾！）
// 3. 1,400+ 水岸芦苇菖蒲带（覆盖护龙河绿堤、金明池、琼林苑、铁塔荷湾与大虹桥河岸！）
// 4. 《清明上河图》汴河东郊「纤夫拉纤队」（躬身拉纤 + 绷紧麻绳牵引漕船！）
// ============================================================================

function createRng(seedStart = 9601127) {
  let s = seedStart >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createBianliangAtmosphereFX({ parent, instancedGroup, groundAt, createBoat, colliders, light, previewMode = false, boats = [], incense = [], waders = [] }) {
  const rng = createRng(9601127);
  const fxRoot = new THREE.Group();
  fxRoot.name = 'bianliang-atmosphere-fx';
  parent.add(fxRoot);

  const tmpColor = new THREE.Color();

  // =========================================================================
  // 1. 1,400+ 水岸芦苇菖蒲带（护龙河绿堤、金明池、琼林苑、铁塔荷湾、大虹桥汴河两岸！）
  // =========================================================================
  const reedPositions=[];
  const tryPushReed=(x,z,sc=1)=>reedPositions.push({x,z,sc:sc*(.82+rng()*.56)});

  // (a) 外城护龙河 46m 绿堤近水边（沿四面护城河内岸线成簇生长，避开正门大桥）
  for (const s of [-1, 1]) {
    for (let x = -1425; x <= 1425; x += 22) {
      if (Math.abs(x) < 52 || Math.abs(x + 760) < 38 || Math.abs(x - 760) < 38 || Math.abs(x - 460) < 36 || Math.abs(x + 540) < 36 || Math.abs(x - 540) < 36) continue;
      const z = s * (1560 - rng() * 5.0);
      if (groundAt.isWater(x, z, 0)) continue;
      tryPushReed(x + (rng() - 0.5) * 6, z, 1.15);
    }
    for (let z = -1540; z <= 1540; z += 24) {
      if (Math.abs(z - 520) < 42 || Math.abs(z - 412) < 42 || Math.abs(z - 20) < 36 || Math.abs(z + 700) < 38 || Math.abs(z - 210) < 44 || Math.abs(z - 940) < 44 || Math.abs(z + 1020) < 38 || Math.abs(z + 1340) < 38 || Math.abs(z + 840) < 38) continue;
      const x = s * (1440 - rng() * 5.0);
      if (groundAt.isWater(x, z, 0)) continue;
      tryPushReed(x, z + (rng() - 0.5) * 6, 1.15);
    }
  }
  // Downstream of the last stone quay, on the actual earthen waterline.
  naturalReedBeds(groundAt,rng,tryPushReed);

  const reedCount=gardenReeds(instancedGroup??fxRoot,groundAt,previewMode,reedPositions,waders);

  // =========================================================================
  // 2. 水面按各河渠的实际标高分开。只上传镜头附近的河灯。
  const haul=!previewMode&&createBoat?towTeams(fxRoot,groundAt,createBoat,colliders,light):null;
  const pullerSpecs=haul?.people??[];
  const flowers=previewMode?null:launchRiverLights(fxRoot,capitalDrifts(groundAt),{boats:boats.concat(haul?.boats??[])});

  // =========================================================================
  // 3. 市井酒楼炊烟与古刹青烟（WebGPU 原生 FBM 体积羽化烟缕，精准锚定真实屋脊与香炉，绝无硬边圆圈！）
  // =========================================================================
  const smokeSources = [
    { x: 342, y: 19.8, z: -172, kind: 'tavern', tint: 0xd6d1c6, height: 22, baseSize: 1.25, maxSize: 4.6, alpha: 0.54 }, // 樊楼后厨屋脊
    { x: 323.8, y: 5.5, z: -22.6, kind: 'incense', tint: 0xc2d4d5, height: 15, baseSize: 0.72, maxSize: 2.7, alpha: 0.46 },  // 大宋教坊司梨园正殿西铜鼎檀香青烟
    { x: 346.2, y: 5.5, z: -22.6, kind: 'incense', tint: 0xc2d4d5, height: 15, baseSize: 0.72, maxSize: 2.7, alpha: 0.46 },  // 大宋教坊司梨园正殿东铜鼎檀香青烟
    { x: 422, y: 16.5, z: 118, kind: 'tavern', tint: 0xd5d0c6, height: 19, baseSize: 1.15, maxSize: 4.1, alpha: 0.50 },  // 潘楼酒肆屋脊
    ...incense.map(({x,y,z,scale})=>({x,y,z,kind:'incense',tint:0xd2d7d8,
      height:4.3*scale,baseSize:.169*scale,maxSize:.991*scale,alpha:.416,fine:true})),
    { x: 1612, y: 12.2, z: 1004, kind: 'tavern', tint: 0xd8d1c4, height: 19, baseSize: 1.12, maxSize: 4.0, alpha: 0.52 },// 东郊大虹桥十千脚店炊烟
    { x: 588, y: 12.2, z: 295, kind: 'tavern', tint: 0xd6d0c4, height: 19, baseSize: 1.15, maxSize: 4.1, alpha: 0.50 },  // 桑家瓦子食肆
    { x: -56, y: 9.2, z: 540, kind: 'tavern', tint: 0xd8d1c4, height: 17, baseSize: 1.05, maxSize: 3.6, alpha: 0.50 },   // 州桥西岸临街食肆屋檐
    { x: 56, y: 9.2, z: 575, kind: 'tavern', tint: 0xd8d1c4, height: 17, baseSize: 1.05, maxSize: 3.6, alpha: 0.50 },    // 州桥东岸夜市酒肆屋檐
    { x: 584, y: 12.6, z: 102, kind: 'tavern', tint: 0xd6cfc4, height: 18, baseSize: 1.08, maxSize: 3.8, alpha: 0.48 },  // 翠红楼后厨
    { x: -512, y: 9.8, z: 202, kind: 'dye', tint: 0xc8d3d2, height: 21, baseSize: 1.25, maxSize: 4.4, alpha: 0.54 },     // 西市大染坊蒸汽炊烟
    { x: 860, y: 7.4, z: 1320, kind: 'hearth', tint: 0xd3cbb9, height: 16, baseSize: 0.96, maxSize: 3.4, alpha: 0.48 },  // 东南贫民茅舍灶烟
    { x: -1020, y: 7.4, z: 1260, kind: 'hearth', tint: 0xd3cbb9, height: 16, baseSize: 0.96, maxSize: 3.4, alpha: 0.48 },// 西南农舍灶烟
  ];
  const puffsPerSource = previewMode ? 6 : 22;
  const smokePuffs = [];
  for (let sIdx = 0; sIdx < smokeSources.length; sIdx++) {
    const src = smokeSources[sIdx];
    for (let k = 0; k < puffsPerSource; k++) {
      smokePuffs.push({
        fine:src.fine,
        sx: src.x + (rng() - 0.5) * (src.fine?.102:.65),
        sy: src.y,
        sz: src.z + (rng() - 0.5) * (src.fine?.102:.65),
        kind: src.kind || 'hearth',
        phase: (k / puffsPerSource) + rng() * (0.45 / puffsPerSource),
        speed: 0.068 + rng() * 0.018,
        driftSeed: rng() * Math.PI * 2,
        seed: rng(),
        maxH: src.height + rng() * (src.fine?.824:5),
        baseSize: src.baseSize,
        maxSize: src.maxSize,
        baseAlpha: src.alpha,
        tint: src.tint,
      });
    }
  }
  const smokeBuilt = createVolumetricSmokePlumeSprite(smokePuffs.length, {
    name: 'bianliang-hearth-and-incense-smoke',
  });
  const smokeSprite = smokeBuilt.sprite;
  const smokeAttrs = smokeBuilt.attributes;
  const smokeUniforms = smokeBuilt.material.uniforms;
  for (let i = 0; i < smokePuffs.length; i++) {
    tmpColor.setHex(smokePuffs[i].tint);
    smokeAttrs.aSeed.setX(i, smokePuffs[i].seed);
    smokeAttrs.aColor.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
  }
  smokeAttrs.aSeed.needsUpdate = true;
  smokeAttrs.aColor.needsUpdate = true;
  fxRoot.add(smokeSprite);

  // =========================================================================
  const update = (dt, time, nightFactor = 0, hour = null, rain = null) => {
    const nf = THREE.MathUtils.clamp(nightFactor, 0, 1);
    const wind = getGlobalWindState();
    const rainVal = Number.isFinite(rain) ? rain : (wind.rain ?? 0);
    const effHour = Number.isFinite(hour) ? hour : (nf > 0.55 ? 20.2 : 12.0);


    // 2) 市井酒楼炊烟与古刹青烟（按早/午/晚三餐做饭、夜市与香火真实时段启停，随风向风速袅袅升腾！）
    const kindFactor = {
      hearth: computeCookingSmokeFactor(effHour, { kind: 'hearth', rain: rainVal }),
      tavern: computeCookingSmokeFactor(effHour, { kind: 'tavern', rain: rainVal }),
      incense: computeCookingSmokeFactor(effHour, { kind: 'incense', rain: rainVal }),
      dye: computeCookingSmokeFactor(effHour, { kind: 'dye', rain: rainVal }),
    };
    const maxSmokeFactor = Math.max(kindFactor.hearth, kindFactor.tavern, kindFactor.incense, kindFactor.dye);
    smokeSprite.visible = maxSmokeFactor > 0.01;
    smokeSprite.userData.kindFactor = kindFactor;
    const activeByKind = { hearth: 0, tavern: 0, incense: 0, dye: 0 };
    if (smokeSprite.visible) {
      const windPush = 3.2 + wind.strength * 16.5;
      smokeUniforms.uTime.value = time;
      smokeUniforms.uNight.value = nf;
      const nightAlphaMul = THREE.MathUtils.lerp(1.0, 0.72, nf);
      for (let i = 0; i < smokePuffs.length; i++) {
        const sp = smokePuffs[i];
        const kMul = kindFactor[sp.kind] ?? kindFactor.hearth;
        if (kMul <= 0.01) {
          smokeAttrs.aOpacity.setX(i, 0);
          continue;
        }
        const frac = (sp.phase + time * sp.speed) % 1.0;
        const rise = Math.pow(frac, 0.88) * sp.maxH;
        const curl = sp.fine ? .021+frac*.324 : .32+frac*1.35;
        const swayX = Math.sin(time * 0.95 + sp.driftSeed + frac * 4.8) * curl;
        const swayZ = Math.cos(time * 0.82 + sp.driftSeed * 1.3 + frac * 4.2) * curl;
        const bend = frac * frac * windPush*(sp.fine?.205:1);
        const px = sp.sx + wind.dirX * bend + swayX;
        const pz = sp.sz + wind.dirZ * bend + swayZ;
        const py = sp.sy + rise;

        // 底部柔和出烟 -> 中段绵延袅娜 -> 顶部自然稀薄消散
        const birth = THREE.MathUtils.smoothstep(frac, 0.0, sp.fine?.04:.16);
        const dissolve = 1.0 - THREE.MathUtils.smoothstep(frac, 0.42, 1.0);
        const alpha = sp.baseAlpha * birth * dissolve * dissolve * nightAlphaMul * kMul;
        const size = THREE.MathUtils.lerp(sp.baseSize, sp.maxSize, Math.pow(frac, 0.75));

        smokeAttrs.position.setXYZ(i, px, py, pz);
        smokeAttrs.aOpacity.setX(i, alpha);
        smokeAttrs.aSize.setX(i, size);
        if (alpha > 0.005) activeByKind[sp.kind] = (activeByKind[sp.kind] || 0) + 1;
      }
      smokeAttrs.position.needsUpdate = true;
      smokeAttrs.aOpacity.needsUpdate = true;
      smokeAttrs.aSize.needsUpdate = true;
    }
    smokeSprite.userData.activeByKind = activeByKind;

  };

  update(0.016, 0, 0);

  return {
    root: fxRoot,
    update,
    flowers,
    pullerSpecs,haul,
    stats: {
      reeds: reedCount,
      riverLanterns: flowers?.stats.count??0,
      smokePuffs: smokePuffs.length,
      towPullers: pullerSpecs.length,
    },
  };
}
