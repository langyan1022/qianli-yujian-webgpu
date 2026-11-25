import * as THREE from 'three/webgpu';
import { FLIGHT } from './config.js';
import { sampleRiverSurfaceY } from './river.js';
import {
  createAirRibbonTSLMaterial,
  createSwordTraceTSLMaterial,
  createWaterRippleRingTSLMaterial,
  createWaterVWakeTSLMaterial,
  createSprayWingsTSLMaterial,
  createWaterMistSprite,
  createProtectiveQiShieldTSLMaterial,
  createQiShockRingTSLMaterial,
} from './tsl/vfx-flight-aura-node.js';

const HISTORY = 64;
const RIPPLE_COUNT = 64;
const WATER_HISTORY = 160;
const WATER_STRIDE = 10;
const WATER_LIFETIME = 2.9;
const SPRAY_ROWS = 24;
const SPRAY_COLS = 8;
const MIST_COUNT = 260;

const smooth = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);

function airRibbonGeometry() {
  const positions = [], sides = [], seeds = [], fractions = [], indices = [];
  const strands = 36, segments = 14;
  for (let strand = 0; strand < strands; strand++) {
    const seed = (strand * 0.61803398875) % 1;
    const base = positions.length / 3;
    for (let segment = 0; segment <= segments; segment++) {
      const t = segment / segments;
      for (const side of [-1, 1]) {
        positions.push(0, 0, 0);
        sides.push(side);
        seeds.push(seed);
        fractions.push(t);
      }
    }
    for (let segment = 0; segment < segments; segment++) {
      const a = base + segment * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSide', new THREE.Float32BufferAttribute(sides, 1));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('aFraction', new THREE.Float32BufferAttribute(fractions, 1));
  geometry.setIndex(indices);
  return geometry;
}

export class FlightEffects {
  constructor(scene, groundAt) {
    if (typeof groundAt !== 'function') {
      throw new TypeError('Flight water effects require the actual terrain height function.');
    }
    this.groundAt = groundAt;
    this.clock = 0;
    this.strength = 0;
    this.sampleClock = 0;
    this.rippleClock = 0;
    this.historyHead = 0;
    this.historyCount = 0;
    this.rippleHead = 0;
    this.origin = new THREE.Vector3();
    this.direction = new THREE.Vector3(0, 0, -1);
    this.right = new THREE.Vector3(1, 0, 0);
    this.up = new THREE.Vector3(0, 1, 0);
    this.worldUp = new THREE.Vector3(0, 1, 0);

    // -------------------------------------------------------------------------
    // 1. 空中御剑气流丝带 (Air Ribbons + Outer Halo, Native TSL)
    // -------------------------------------------------------------------------
    const airMat = createAirRibbonTSLMaterial({
      origin: this.origin,
      direction: this.direction,
      right: this.right,
      up: this.up,
      colorHex: 0xe6f1f3,
      widthScale: 1.0,
      alphaScale: 1.0,
    });
    this.air = new THREE.Mesh(airRibbonGeometry(), airMat);
    this.air.name = 'sword-air-ribbons';
    this.air.frustumCulled = false;
    this.air.visible = false;
    scene.add(this.air);

    const airOuterMaterial = createAirRibbonTSLMaterial({
      sharedUniforms: airMat.uniforms,
      colorHex: 0xbfe3ea,
      widthScale: 2.9,
      alphaScale: 0.42,
    });
    this.airOuter = new THREE.Mesh(this.air.geometry, airOuterMaterial);
    this.airOuter.name = 'sword-air-ribbons-halo';
    this.airOuter.frustumCulled = false;
    this.airOuter.visible = false;
    scene.add(this.airOuter);

    // -------------------------------------------------------------------------
    // 1b. 速度与高度自适应「御剑护体罡气罩 + 破空气浪环」(Native TSL)
    //     低空悬停隐匿收敛 -> 巡航轻薄玉青气纱 -> 疾飞凝实破风罩 -> 高空/极速九天玄金罡锥！
    // -------------------------------------------------------------------------
    this.qiTier = 0;
    this.qiAltFactor = 0;
    this.qiOpacity = 0;
    this._qiBasis = new THREE.Matrix4();
    this._qiQuat = new THREE.Quaternion();
    this._qiBack = new THREE.Vector3();
    this._qiColorLow = new THREE.Color(0xcff5ea);
    this._qiColorMid = new THREE.Color(0xe4f5fa);
    this._qiColorHigh = new THREE.Color(0xfff0c6);
    this._qiColorTmp = new THREE.Color();

    const shieldGeo = new THREE.SphereGeometry(1.0, 40, 28);
    // 将球面纬线轴旋正至沿飞行前向 (-Z)，令护体流风气纱网格完全轴对称无畸变！
    shieldGeo.rotateX(Math.PI * 0.5);
    const shieldMat = createProtectiveQiShieldTSLMaterial();
    this.qiShield = new THREE.Mesh(shieldGeo, shieldMat);
    this.qiShield.name = 'sword-protective-qi-shield';
    this.qiShield.frustumCulled = false;
    this.qiShield.renderOrder = 5;
    this.qiShield.visible = false;
    scene.add(this.qiShield);

    const shockRingGeo = new THREE.PlaneGeometry(2.0, 2.0);
    this.qiRings = Array.from({ length: 3 }, (_, idx) => {
      const rMat = createQiShockRingTSLMaterial();
      const mesh = new THREE.Mesh(shockRingGeo, rMat);
      mesh.name = `sword-qi-shock-ring-${idx}`;
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, phase: idx / 3 };
    });

    // -------------------------------------------------------------------------
    // 2. 剑锋弧形气痕 (Curved Sword Qi Trace, Native TSL)
    // -------------------------------------------------------------------------
    this.history = new Float32Array(HISTORY * 6);
    this.tracePositions = new Float32Array((HISTORY - 1) * 2 * 2 * 3);
    this.traceOpacity = new Float32Array((HISTORY - 1) * 2 * 2);
    const traceGeometry = new THREE.BufferGeometry();
    traceGeometry.setAttribute('position', new THREE.BufferAttribute(this.tracePositions, 3).setUsage(THREE.DynamicDrawUsage));
    traceGeometry.setAttribute('aOpacity', new THREE.BufferAttribute(this.traceOpacity, 1).setUsage(THREE.DynamicDrawUsage));
    traceGeometry.setDrawRange(0, 0);
    this.trace = new THREE.LineSegments(traceGeometry, createSwordTraceTSLMaterial(0xe6f1f3));
    this.trace.name = 'sword-curved-wake';
    this.trace.frustumCulled = false;
    this.trace.visible = false;
    scene.add(this.trace);

    // -------------------------------------------------------------------------
    // 3. 水面剑气镇水涟漪 & 惠更斯破浪激波弧 (Water Pressure Ripples / Bow Arcs, Native TSL)
    // -------------------------------------------------------------------------
    const rippleGeometry = new THREE.RingGeometry(0.66, 1.0, 64, 1);
    this.rippleOpacity = new THREE.InstancedBufferAttribute(new Float32Array(RIPPLE_COUNT), 1).setUsage(THREE.DynamicDrawUsage);
    this.rippleMode = new THREE.InstancedBufferAttribute(new Float32Array(RIPPLE_COUNT), 1).setUsage(THREE.DynamicDrawUsage);
    rippleGeometry.setAttribute('aOpacity', this.rippleOpacity);
    rippleGeometry.setAttribute('aMode', this.rippleMode);

    this.rippleMesh = new THREE.InstancedMesh(
      rippleGeometry,
      createWaterRippleRingTSLMaterial(),
      RIPPLE_COUNT,
    );
    this.rippleMesh.name = 'sword-water-pressure-rings';
    this.rippleMesh.frustumCulled = false;
    this.rippleMesh.renderOrder = 2;
    this.rippleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.rippleMesh);

    this.rippleTransform = new THREE.Object3D();
    this.rippleTransform.rotation.order = 'YXZ';
    this.ripples = Array.from({ length: RIPPLE_COUNT }, () => ({
      life: 0,
      maxLife: 3.6,
      strength: 0,
      stretch: 1,
      mode: 0,
      baseRadius: 0.42,
      expandRate: 1.85,
      position: new THREE.Vector3(),
      heading: 0,
    }));

    // -------------------------------------------------------------------------
    // 4. 尖端起势凯尔文分波尾迹带 (Pointed Kelvin V-Wake + Central Sword-Qi Seam)
    //    每段轨迹包含 3 条连续水纹带 (左翼白浪、右翼白浪、中轴剑气合流泡沫线) = 18 顶点
    // -------------------------------------------------------------------------
    this.waterHistory = new Float32Array(WATER_HISTORY * WATER_STRIDE);
    this.waterHead = 0;
    this.waterCount = 0;
    this.waterClock = 0;
    this.waterPathDist = 0;
    this.liveBow = {
      active: false,
      x: 0,
      z: 0,
      rightX: 1,
      rightZ: 0,
      fwdX: 0,
      fwdZ: -1,
      influence: 0,
      sprayInfluence: 0,
      speed: 0,
      boost: 0,
      bank: 0,
      dist: 0,
    };

    const maxWakeSegments = WATER_HISTORY + 1;
    const waterVertices = maxWakeSegments * 18;
    const waterGeometry = new THREE.BufferGeometry();
    waterGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(waterVertices * 3), 3).setUsage(THREE.DynamicDrawUsage));
    waterGeometry.setAttribute('aOpacity', new THREE.BufferAttribute(new Float32Array(waterVertices), 1).setUsage(THREE.DynamicDrawUsage));
    waterGeometry.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(waterVertices), 1).setUsage(THREE.DynamicDrawUsage));
    waterGeometry.setAttribute('aAlong', new THREE.BufferAttribute(new Float32Array(waterVertices), 1).setUsage(THREE.DynamicDrawUsage));
    waterGeometry.setAttribute('aBand', new THREE.BufferAttribute(new Float32Array(waterVertices), 1).setUsage(THREE.DynamicDrawUsage));
    waterGeometry.setDrawRange(0, 0);

    this.waterWake = new THREE.Mesh(
      waterGeometry,
      createWaterVWakeTSLMaterial(),
    );
    this.waterWake.name = 'sword-water-v-wake';
    this.waterWake.frustumCulled = false;
    this.waterWake.renderOrder = 3;
    this.waterWake.visible = false;
    scene.add(this.waterWake);

    // -------------------------------------------------------------------------
    // 5. 双翼叠浪立体飞沫水幕 (4-Sheet 3D Curved Water-Parting Spray Blades)
    //    内层高耸卷浪水刃 + 外层低伏飞溅水扇：根部呈深碧江水体色，冠部碎裂为雪白飞花水舌！
    // -------------------------------------------------------------------------
    const sprayQuadsPerWing = (SPRAY_ROWS - 1) * (SPRAY_COLS - 1);
    const sprayVertexCount = sprayQuadsPerWing * 6 * 4;
    const sprayGeometry = new THREE.BufferGeometry();
    sprayGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sprayVertexCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    sprayGeometry.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(sprayVertexCount * 2), 2).setUsage(THREE.DynamicDrawUsage));
    sprayGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(sprayVertexCount), 1).setUsage(THREE.DynamicDrawUsage));
    sprayGeometry.setDrawRange(0, 0);

    this.spraySpine = Array.from({ length: SPRAY_ROWS }, () => ({
      x: 0,
      z: 0,
      rightX: 1,
      rightZ: 0,
      influence: 0,
      speed: 0,
      boost: 0,
      bank: 0,
    }));

    this.sprayWings = new THREE.Mesh(
      sprayGeometry,
      createSprayWingsTSLMaterial(),
    );
    this.sprayWings.name = 'sword-water-spray-wings';
    this.sprayWings.frustumCulled = false;
    this.sprayWings.renderOrder = 4;
    this.sprayWings.visible = false;
    scene.add(this.sprayWings);

    // -------------------------------------------------------------------------
    // 6. 抛物线飞溅水珠与剑气水雾粒子 (WebGPU Multi-Pixel Ballistic Droplets & Mist)
    // -------------------------------------------------------------------------
    const mistBuilt = createWaterMistSprite(MIST_COUNT);
    this.mist = mistBuilt.sprite;
    this.mistAttrs = mistBuilt.attributes;
    scene.add(this.mist);

    this.mistHead = 0;
    this.mistSpawnCarry = 0;
    this.mistSeed = 1;
    this.mistParticles = Array.from({ length: MIST_COUNT }, () => ({
      life: 0,
      maxLife: 1,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      size: 0.3,
      kind: 0,
      alpha: 0,
    }));
  }

  nextRand() {
    this.mistSeed = (this.mistSeed * 1664525 + 1013904223) >>> 0;
    return this.mistSeed / 4294967296;
  }

  setTrailColor(color) {
    const tint = new THREE.Color(color);
    if (this.trace?.material?.uniforms?.uColor) {
      this.trace.material.uniforms.uColor.value.copy(tint);
    }
  }

  /**
   * 徒步/泛舟时彻底隐藏并清空全部御剑飞行特效（护体罡气罩、破空气浪环、气流丝带、剑痕与贴水破浪飞沫），
   * 杜绝离剑后特效僵直残留在船头或人物正中！
   */
  setActive(active) {
    const vis = Boolean(active);
    if (!vis) {
      this.strength = 0;
      this.qiTier = 0;
      this.qiOpacity = 0;
      this.historyCount = 0;
      this.waterCount = 0;
      this.liveBow.active = false;
      if (this.air) this.air.visible = false;
      if (this.airOuter) this.airOuter.visible = false;
      if (this.qiShield) {
        this.qiShield.visible = false;
        if (this.qiShield.material?.uniforms?.uOpacity) {
          this.qiShield.material.uniforms.uOpacity.value = 0;
        }
      }
      if (this.qiRings) {
        for (let i = 0; i < this.qiRings.length; i++) {
          const r = this.qiRings[i];
          if (r?.mesh) {
            r.mesh.visible = false;
            if (r.mesh.material?.uniforms?.uOpacity) r.mesh.material.uniforms.uOpacity.value = 0;
          }
        }
      }
      if (this.trace) {
        this.trace.visible = false;
        this.trace.geometry.setDrawRange(0, 0);
      }
      if (this.rippleMesh) {
        this.rippleMesh.visible = false;
        for (let i = 0; i < this.ripples.length; i++) {
          this.ripples[i].life = 0;
          this.rippleOpacity.setX(i, 0);
        }
        this.rippleOpacity.needsUpdate = true;
      }
      if (this.waterWake) {
        this.waterWake.visible = false;
        this.waterWake.geometry.setDrawRange(0, 0);
      }
      if (this.sprayWings) {
        this.sprayWings.visible = false;
        this.sprayWings.geometry.setDrawRange(0, 0);
      }
      if (this.mist) {
        this.mist.visible = false;
        for (let i = 0; i < this.mistParticles.length; i++) {
          this.mistParticles[i].life = 0;
          this.mistAttrs.aOpacity.setX(i, 0);
        }
        this.mistAttrs.aOpacity.needsUpdate = true;
      }
    } else if (this.rippleMesh) {
      this.rippleMesh.visible = true;
    }
  }

  update(dt, time, state, options = {}) {
    const player = state.player;
    const p = player.position;
    const speed = Math.hypot(...player.velocity);
    if (dt > 0) {
      this.clock += dt;
      const groundH = Math.max(0, this.groundAt(p[0], p[2]));
      const altAboveGround = Math.max(0, p[1] - groundH);
      const highAltFactor = smooth(35, 190, altAboveGround);
      const galeAltFactor = smooth(125, 240, altAboveGround);

      // 速度与高度双维驱动：常规低空巡城 (0~25 m/s) 清爽无罩；唯有 Shift 疾飞破空或直上九天 (>125m) 时，
      // 才凝结贴身流云风纱与极淡破风烟痕，彻底消除低速悬停/巡航时的异物气泡感！
      const speedIntensity = speed <= FLIGHT.cruiseSpeed
        ? smooth(5.5, FLIGHT.cruiseSpeed, speed) * 0.48
        : THREE.MathUtils.lerp(0.48, 1.0, smooth(FLIGHT.cruiseSpeed, FLIGHT.overdriveSpeed * 0.85, speed));
      const targetRibbonStrength = Math.max(speedIntensity, galeAltFactor * 0.24);
      this.strength = THREE.MathUtils.lerp(this.strength, targetRibbonStrength, 1 - Math.exp(-5.5 * dt));

      const targetTier = THREE.MathUtils.clamp(
        smooth(22.0, 56.0, speed) * 0.56
        + smooth(54.0, 108.0, speed) * 0.44
        + galeAltFactor * 0.26
        + (player.boosting && speed > 18.0 ? 0.14 : 0),
        0,
        1,
      );
      const targetQiOpacity = (!player.boosting && speed < 25.0 && altAboveGround < 125)
        ? 0.0
        : THREE.MathUtils.clamp(
          smooth(22.0, 52.0, speed) * 0.42
          + smooth(52.0, 105.0, speed) * 0.34
          + galeAltFactor * 0.26
          + (player.boosting && speed > 16.0 ? 0.22 : 0),
          0,
          0.78,
        );
      const morphBlend = 1 - Math.exp(-5.2 * dt);
      this.qiTier = THREE.MathUtils.lerp(this.qiTier, targetTier, morphBlend);
      this.qiAltFactor = THREE.MathUtils.lerp(this.qiAltFactor, highAltFactor, 1 - Math.exp(-3.2 * dt));
      this.qiOpacity = THREE.MathUtils.lerp(this.qiOpacity, targetQiOpacity, morphBlend);

      this.origin.fromArray(p);
      if (speed > 0.35) {
        this.direction.fromArray(player.velocity).normalize();
      } else {
        this.direction.set(
          Math.sin(player.yaw) * Math.cos(player.pitch),
          Math.sin(player.pitch),
          -Math.cos(player.yaw) * Math.cos(player.pitch),
        ).normalize();
      }
      this.right.crossVectors(this.direction, this.worldUp);
      if (this.right.lengthSq() < 0.0001) {
        this.right.set(Math.cos(player.yaw), 0, Math.sin(player.yaw));
      } else {
        this.right.normalize();
      }
      this.up.crossVectors(this.right, this.direction).normalize();

      // 随高度微调气流丝带灵韵色相（低空碧青 -> 中空玉白 -> 九天玄金）
      if (this.qiAltFactor < 0.5) {
        this._qiColorTmp.copy(this._qiColorLow).lerp(this._qiColorMid, this.qiAltFactor * 2.0);
      } else {
        this._qiColorTmp.copy(this._qiColorMid).lerp(this._qiColorHigh, (this.qiAltFactor - 0.5) * 2.0);
      }
      this.air.material.uniforms.uColor.value.copy(this._qiColorTmp);
      this.air.material.uniforms.uTime.value = this.clock;
      this.air.material.uniforms.uSpeed.value = speed;
      this.air.material.uniforms.uStrength.value = this.strength;
      this.air.material.uniforms.uBank.value = player.bank;
      this.air.visible = this.strength > 0.015;
      this.airOuter.visible = this.air.visible;
      this.airOuter.material.uniforms.uColor.value.copy(this._qiColorTmp);
      this.airOuter.material.uniforms.uTime.value = this.clock;
      this.airOuter.material.uniforms.uSpeed.value = speed;
      this.airOuter.material.uniforms.uStrength.value = this.strength;
      this.airOuter.material.uniforms.uBank.value = player.bank;

      // 更新贴身国风「御剑流风护体气纱」与「破空云气微弧」
      const qiVisible = this.qiOpacity > 0.015;
      this.qiShield.visible = qiVisible;
      if (qiVisible) {
        this._qiBack.copy(this.direction).negate();
        this._qiBasis.makeBasis(this.right, this.up, this._qiBack);
        this._qiQuat.setFromRotationMatrix(this._qiBasis);
        this.qiShield.position.set(
          p[0] + this.up.x * 0.86 + this.direction.x * 0.08,
          p[1] + this.up.y * 0.86 + this.direction.y * 0.08,
          p[2] + this.up.z * 0.86 + this.direction.z * 0.08,
        );
        this.qiShield.quaternion.copy(this._qiQuat);
        const su = this.qiShield.material.uniforms;
        su.uTime.value = this.clock;
        su.uSpeedTier.value = this.qiTier;
        su.uAltFactor.value = this.qiAltFactor;
        su.uOpacity.value = this.qiOpacity;
        su.uFirstPerson.value = options.firstPerson ? 1.0 : 0.0;
      }

      // 破空云气微弧：仅在疾飞破空 (>38m/s) 或高空破风时于剑尾后方轻盈剥离，克制细腻绝不挡脸！
      const ringPower = smooth(0.46, 0.96, this.qiTier) * this.qiOpacity * (options.firstPerson ? 0.25 : 1.0);
      const ringCycleSpeed = 0.95 + this.qiTier * 1.65;
      for (let i = 0; i < this.qiRings.length; i++) {
        const ring = this.qiRings[i];
        const showRing = ringPower > 0.025;
        ring.mesh.visible = showRing;
        if (!showRing) continue;
        const frac = (this.clock * ringCycleSpeed + ring.phase) % 1.0;
        const along = THREE.MathUtils.lerp(0.42, -2.85, frac);
        const sc = THREE.MathUtils.lerp(0.48, 1.15 + this.qiTier * 0.25, frac);
        ring.mesh.position.set(
          p[0] + this.up.x * 0.82 + this.direction.x * along,
          p[1] + this.up.y * 0.82 + this.direction.y * along,
          p[2] + this.up.z * 0.82 + this.direction.z * along,
        );
        ring.mesh.quaternion.copy(this._qiQuat);
        ring.mesh.scale.setScalar(sc);
        const fade = Math.sin(frac * Math.PI);
        const ru = ring.mesh.material.uniforms;
        ru.uTime.value = this.clock + i * 1.7;
        ru.uAltFactor.value = this.qiAltFactor;
        ru.uOpacity.value = ringPower * fade * 0.45;
      }

      this.sampleClock += dt;
      if (speed > 3.5 && this.sampleClock >= 0.025) {
        this.sampleClock %= 0.025;
        const index = this.historyHead * 6;
        this.history[index] = p[0];
        this.history[index + 1] = p[1] + 0.08;
        this.history[index + 2] = p[2];
        this.history[index + 3] = player.yaw;
        this.history[index + 4] = this.clock;
        this.history[index + 5] = this.strength;
        this.historyHead = (this.historyHead + 1) % HISTORY;
        this.historyCount = Math.min(HISTORY, this.historyCount + 1);
      }
      this.updateTrace();
      this.updateWater(dt, time, player);
    }
  }

  spawnMistParticle(x, y, z, vx, vy, vz, maxLife, size, kind, alpha) {
    const item = this.mistParticles[this.mistHead];
    this.mistHead = (this.mistHead + 1) % MIST_COUNT;
    item.x = x;
    item.y = y;
    item.z = z;
    item.vx = vx;
    item.vy = vy;
    item.vz = vz;
    item.life = maxLife;
    item.maxLife = maxLife;
    item.size = size;
    item.kind = kind;
    item.alpha = alpha;
  }

  updateWater(dt, time, player) {
    const p = player.position;
    const v = player.velocity;
    const horizontalSpeed = Math.hypot(v[0], v[2]);
    const heading = horizontalSpeed > 0.25 ? Math.atan2(v[0], -v[2]) : player.yaw;
    const fwdX = Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = Math.sin(heading);

    // 剑尖破水前缘点位于脚下飞剑剑尖下方 (+2.25m)
    const bowX = p[0] + fwdX * 2.25;
    const bowZ = p[2] + fwdZ * 2.25;
    const groundHere = Math.min(this.groundAt(p[0], p[2]), this.groundAt(bowX, bowZ));
    const waterY = sampleRiverSurfaceY(bowX, bowZ, time);
    const altAboveWater = p[1] - waterY;
    const overWater = altAboveWater < 10.6 && groundHere < -0.05;
    const shoreFade = overWater ? (1 - smooth(-0.12, -0.04, groundHere)) : 0;
    const influence = overWater ? (1 - smooth(1.82, 10.4, altAboveWater)) * shoreFade : 0;
    const sprayInfluence = overWater ? (1 - smooth(1.82, 7.6, altAboveWater)) * shoreFade : 0;
    const boost = player.boosting ? 1 : smooth(34, 96, horizontalSpeed);

    this.rippleMesh.material.uniforms.uTime.value = this.clock;
    this.waterWake.material.uniforms.uTime.value = this.clock;
    this.sprayWings.material.uniforms.uTime.value = this.clock;

    // 记录轨迹历史：每 0.02s 或前进 >= 0.9m 采样一次，彻底杜绝冲刺(96~150m/s)断流
    this.waterClock += dt;
    this.rippleClock += dt;
    let lastDistStep = Infinity;
    if (this.waterCount > 0) {
      const prevIdx = ((this.waterHead - 1 + WATER_HISTORY) % WATER_HISTORY) * WATER_STRIDE;
      lastDistStep = Math.hypot(bowX - this.waterHistory[prevIdx], bowZ - this.waterHistory[prevIdx + 1]);
    }

    if (influence > 0.008 && horizontalSpeed > 1.8 && (this.waterClock >= 0.022 || lastDistStep >= 1.1)) {
      this.waterClock = 0;
      if (Number.isFinite(lastDistStep) && lastDistStep < 38) {
        this.waterPathDist += lastDistStep;
      }
      const index = this.waterHead * WATER_STRIDE;
      this.waterHistory[index] = bowX;
      this.waterHistory[index + 1] = bowZ;
      this.waterHistory[index + 2] = rightX;
      this.waterHistory[index + 3] = rightZ;
      this.waterHistory[index + 4] = this.clock;
      this.waterHistory[index + 5] = influence;
      this.waterHistory[index + 6] = horizontalSpeed;
      this.waterHistory[index + 7] = boost;
      this.waterHistory[index + 8] = player.bank || 0;
      this.waterHistory[index + 9] = this.waterPathDist;
      this.waterHead = (this.waterHead + 1) % WATER_HISTORY;
      this.waterCount = Math.min(WATER_HISTORY, this.waterCount + 1);
    }

    // 实时更新活体剑尖顶点，使 V 字尾迹尖端零延迟咬合在飞剑正下方
    let liveDist = this.waterPathDist;
    if (this.waterCount > 0) {
      const prevIdx = ((this.waterHead - 1 + WATER_HISTORY) % WATER_HISTORY) * WATER_STRIDE;
      const dLive = Math.hypot(bowX - this.waterHistory[prevIdx], bowZ - this.waterHistory[prevIdx + 1]);
      if (dLive < 38) liveDist += dLive;
    }
    this.liveBow.active = influence > 0.008 && horizontalSpeed > 1.8;
    this.liveBow.x = bowX;
    this.liveBow.z = bowZ;
    this.liveBow.rightX = rightX;
    this.liveBow.rightZ = rightZ;
    this.liveBow.fwdX = fwdX;
    this.liveBow.fwdZ = fwdZ;
    this.liveBow.influence = influence;
    this.liveBow.sprayInfluence = sprayInfluence;
    this.liveBow.speed = horizontalSpeed;
    this.liveBow.boost = boost;
    this.liveBow.bank = player.bank || 0;
    this.liveBow.dist = liveDist;

    // 悬停镇水同心涟漪 vs 低空疾掠惠更斯激波弧
    const isSkimming = horizontalSpeed >= 4.2;
    const rippleInterval = isSkimming ? 0.10 : 0.36;
    if (influence > 0.015 && this.rippleClock >= rippleInterval) {
      this.rippleClock = 0;
      const ripple = this.ripples[this.rippleHead];
      this.rippleHead = (this.rippleHead + 1) % RIPPLE_COUNT;
      if (isSkimming) {
        ripple.maxLife = 2.6;
        ripple.life = ripple.maxLife;
        ripple.mode = 1;
        ripple.baseRadius = 0.28;
        // 水面重力-毛细波相速度低于飞行速度，自然在剑后形成凯尔文包络角
        ripple.expandRate = 1.95 + Math.min(horizontalSpeed, 90) * 0.024;
        ripple.stretch = 1.18 + smooth(4, 85, horizontalSpeed) * 0.72;
        ripple.strength = influence * (0.34 + 0.16 * boost);
        ripple.heading = heading;
        ripple.position.set(bowX, waterY + 0.024, bowZ);
      } else {
        const hoverX = p[0] + fwdX * 1.05;
        const hoverZ = p[2] + fwdZ * 1.05;
        ripple.maxLife = 3.8;
        ripple.life = ripple.maxLife;
        ripple.mode = 0;
        ripple.baseRadius = 0.34;
        ripple.expandRate = 1.72;
        ripple.stretch = 1.0;
        ripple.strength = influence * 0.56;
        ripple.heading = heading;
        ripple.position.set(hoverX, sampleRiverSurfaceY(hoverX, hoverZ, time) + 0.024, hoverZ);
      }
    }

    let activeRings = 0;
    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const ripple = this.ripples[i];
      if (ripple.life > 0) {
        ripple.life = Math.max(0, ripple.life - dt);
      }
      if (ripple.life > 0) {
        const age = ripple.maxLife - ripple.life;
        const lifeFrac = age / ripple.maxLife;
        const radius = ripple.baseRadius + age * ripple.expandRate;
        ripple.position.y = sampleRiverSurfaceY(ripple.position.x, ripple.position.z, time) + 0.024;
        this.rippleTransform.position.copy(ripple.position);
        this.rippleTransform.rotation.set(-Math.PI / 2, -ripple.heading, 0);
        this.rippleTransform.scale.set(radius, radius * ripple.stretch, 1);
        this.rippleTransform.updateMatrix();
        this.rippleMesh.setMatrixAt(i, this.rippleTransform.matrix);
        const env = Math.sin(Math.pow(lifeFrac, 0.72) * Math.PI) * (1 - lifeFrac * 0.35);
        this.rippleOpacity.setX(i, env * ripple.strength);
        this.rippleMode.setX(i, ripple.mode);
        activeRings++;
      } else {
        this.rippleOpacity.setX(i, 0);
      }
    }
    this.rippleMesh.instanceMatrix.needsUpdate = true;
    this.rippleOpacity.needsUpdate = true;
    this.rippleMode.needsUpdate = true;
    this.rippleMesh.visible = activeRings > 0;

    // 发射抛物线飞溅水珠与轻薄水雾 (以晶莹飞沫水珠为主，避免浓白雾遮蔽深碧分波水色)
    if (sprayInfluence > 0.02 && horizontalSpeed > 3.0) {
      const rate = (24 + smooth(3, 95, horizontalSpeed) * 165) * sprayInfluence * (1 + boost * 0.35);
      this.mistSpawnCarry += rate * dt;
      while (this.mistSpawnCarry >= 1) {
        this.mistSpawnCarry -= 1;
        const side = this.nextRand() < 0.5 ? -1 : 1;
        const isDroplet = this.nextRand() < 0.80;
        const behind = this.nextRand() * (2.8 + Math.min(horizontalSpeed, 90) * 0.05);
        const lateralBase = (0.14 + behind * 0.24) * side;
        const sx = bowX - fwdX * behind + rightX * lateralBase;
        const sz = bowZ - fwdZ * behind + rightZ * lateralBase;
        if (this.groundAt(sx, sz) > -0.04) continue;
        const sy = sampleRiverSurfaceY(sx, sz, time) + 0.10 + this.nextRand() * 0.24;

        if (isDroplet) {
          const outSpeed = (1.8 + smooth(4, 95, horizontalSpeed) * 5.2) * (0.60 + this.nextRand() * 0.78) * side;
          const upSpeed = (2.2 + smooth(4, 95, horizontalSpeed) * 4.4) * (0.55 + this.nextRand() * 0.80) * sprayInfluence;
          const carryFwd = horizontalSpeed * (0.12 + this.nextRand() * 0.16);
          const vx = rightX * outSpeed + fwdX * carryFwd;
          const vz = rightZ * outSpeed + fwdZ * carryFwd;
          const life = 0.45 + this.nextRand() * 0.52;
          const size = 0.16 + this.nextRand() * 0.20;
          const alpha = (0.68 + this.nextRand() * 0.28) * sprayInfluence;
          this.spawnMistParticle(sx, sy, sz, vx, upSpeed, vz, life, size, 1, alpha);
        } else {
          const outDrift = (1.1 + smooth(4, 95, horizontalSpeed) * 2.8) * (0.55 + this.nextRand() * 0.75) * side;
          const upDrift = 0.42 + this.nextRand() * 0.85;
          const vx = rightX * outDrift + fwdX * (horizontalSpeed * 0.06);
          const vz = rightZ * outDrift + fwdZ * (horizontalSpeed * 0.06);
          const life = 0.65 + this.nextRand() * 0.65;
          const size = 0.48 + this.nextRand() * 0.68 + boost * 0.25;
          const alpha = (0.11 + this.nextRand() * 0.10) * sprayInfluence;
          this.spawnMistParticle(sx, sy + 0.12, sz, vx, upDrift, vz, life, size, 0, alpha);
        }
      }
    } else if (influence > 0.08 && horizontalSpeed <= 3.0) {
      // 低空悬停时，剑气镇水激起轻柔贴水灵雾向外徐徐散开
      this.mistSpawnCarry += 14 * influence * dt;
      while (this.mistSpawnCarry >= 1) {
        this.mistSpawnCarry -= 1;
        const ang = this.nextRand() * Math.PI * 2;
        const rad = 0.35 + this.nextRand() * 1.1;
        const cx = p[0] + fwdX * 1.0 + Math.cos(ang) * rad;
        const cz = p[2] + fwdZ * 1.0 + Math.sin(ang) * rad;
        if (this.groundAt(cx, cz) > -0.04) continue;
        const cy = sampleRiverSurfaceY(cx, cz, time) + 0.08;
        const outSpd = 0.85 + this.nextRand() * 1.15;
        this.spawnMistParticle(
          cx,
          cy,
          cz,
          Math.cos(ang) * outSpd,
          0.18 + this.nextRand() * 0.28,
          Math.sin(ang) * outSpd,
          0.95 + this.nextRand() * 0.55,
          0.52 + this.nextRand() * 0.55,
          0,
          0.16 * influence,
        );
      }
    }

    this.updateWaterWake(time);
    this.updateSprayWings(time);
    this.updateMistParticles(dt, time);
  }

  readWakeNode(sampleIndex, out) {
    if (sampleIndex === this.waterCount) {
      const lb = this.liveBow;
      out.x = lb.x;
      out.z = lb.z;
      out.rightX = lb.rightX;
      out.rightZ = lb.rightZ;
      out.clock = this.clock;
      out.influence = lb.influence;
      out.speed = lb.speed;
      out.boost = lb.boost;
      out.bank = lb.bank;
      out.dist = lb.dist;
      return;
    }
    const oldest = (this.waterHead - this.waterCount + WATER_HISTORY) % WATER_HISTORY;
    const idx = ((oldest + sampleIndex) % WATER_HISTORY) * WATER_STRIDE;
    const h = this.waterHistory;
    out.x = h[idx];
    out.z = h[idx + 1];
    out.rightX = h[idx + 2];
    out.rightZ = h[idx + 3];
    out.clock = h[idx + 4];
    out.influence = h[idx + 5];
    out.speed = h[idx + 6];
    out.boost = h[idx + 7];
    out.bank = h[idx + 8];
    out.dist = h[idx + 9];
  }

  updateWaterWake(time) {
    const totalNodes = this.waterCount + (this.liveBow.active && this.waterCount > 0 ? 1 : 0);
    const positions = this.waterWake.geometry.attributes.position;
    const opacity = this.waterWake.geometry.attributes.aOpacity;
    const edges = this.waterWake.geometry.attributes.aEdge;
    const alongAttr = this.waterWake.geometry.attributes.aAlong;
    const bandAttr = this.waterWake.geometry.attributes.aBand;

    if (totalNodes < 2) {
      this.waterWake.geometry.setDrawRange(0, 0);
      this.waterWake.visible = false;
      return;
    }

    const nodeA = this._nodeA || (this._nodeA = {});
    const nodeB = this._nodeB || (this._nodeB = {});
    const quadCorners = [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]];
    let vertex = 0;

    for (let s = 1; s < totalNodes; s++) {
      this.readWakeNode(s - 1, nodeA);
      this.readWakeNode(s, nodeB);
      const ageA = this.clock - nodeA.clock;
      const ageB = this.clock - nodeB.clock;
      const dtSeg = nodeB.clock - nodeA.clock;
      const segDist = Math.hypot(nodeB.x - nodeA.x, nodeB.z - nodeA.z);

      // 放宽单段最大跨度至 36m，彻底解决 Shift 冲刺 / 极速御剑时尾迹消失的缺陷
      if (ageA > WATER_LIFETIME || dtSeg > 0.28 || segDist > 36 || segDist < 0.02) continue;

      // 1) 左右双翼凯尔文浪臂 (band = 1)：留出中间深碧分波水壑，两侧凝成清晰镂空雪浪带
      for (const side of [-1, 1]) {
        for (let c = 0; c < 6; c++) {
          const end = quadCorners[c][0];
          const edge = quadCorners[c][1];
          const n = end === 0 ? nodeA : nodeB;
          const age = end === 0 ? ageA : ageB;
          const speed = n.speed;
          const bankBias = 1 - side * THREE.MathUtils.clamp(n.bank * 0.24, -0.26, 0.26);
          const spread = age * (1.28 + Math.min(speed, 110) * 0.040);
          const inner = (0.05 + spread * 0.82) * bankBias;
          const armWidth = (0.26 + age * (0.44 + Math.min(speed, 110) * 0.011) + n.boost * 0.22) * bankBias;
          const offset = (inner + edge * armWidth) * side;

          const vx = n.x + n.rightX * offset;
          const vz = n.z + n.rightZ * offset;
          const vy = sampleRiverSurfaceY(vx, vz, time) + 0.028;
          const shoreMask = 1 - smooth(-0.10, -0.01, this.groundAt(vx, vz));
          const lifeFade = Math.pow(Math.max(0, 1 - age / WATER_LIFETIME), 1.25);
          const speedMask = smooth(1.8, 12.0, speed);
          const alpha = lifeFade * speedMask * n.influence * shoreMask * (0.60 + 0.16 * n.boost);

          positions.setXYZ(vertex, vx, vy, vz);
          opacity.setX(vertex, alpha);
          edges.setX(vertex, edge);
          alongAttr.setX(vertex, n.dist);
          bandAttr.setX(vertex, 1);
          vertex++;
        }
      }

      // 2) 中轴剑气破水银丝线 (band = 0)：仅在剑尖正下方与远尾合流处勾勒细丝，绝不糊白中槽
      for (let c = 0; c < 6; c++) {
        const end = quadCorners[c][0];
        const edge = quadCorners[c][1];
        const n = end === 0 ? nodeA : nodeB;
        const age = end === 0 ? ageA : ageB;
        const speed = n.speed;
        const spread = age * (1.28 + Math.min(speed, 110) * 0.040);
        const halfSeam = 0.06 + Math.min(spread * 0.18, 0.52);
        const offset = (edge * 2 - 1) * halfSeam;

        const vx = n.x + n.rightX * offset;
        const vz = n.z + n.rightZ * offset;
        const vy = sampleRiverSurfaceY(vx, vz, time) + 0.026;
        const shoreMask = 1 - smooth(-0.10, -0.01, this.groundAt(vx, vz));
        // 剑下瞬间银白破水刃线 + 远端槽壁回流细沫，中前段主动留白以透出深碧凹镜江水
        const tipSlash = Math.exp(-age * 9.5);
        const rearCollapse = smooth(0.28, 0.75, age) * Math.pow(Math.max(0, 1 - age / (WATER_LIFETIME * 0.82)), 1.35);
        const speedMask = smooth(2.2, 14.0, speed);
        const alpha = (tipSlash * 0.68 + rearCollapse * 0.42) * speedMask * n.influence * shoreMask;

        positions.setXYZ(vertex, vx, vy, vz);
        opacity.setX(vertex, alpha);
        edges.setX(vertex, edge);
        alongAttr.setX(vertex, n.dist);
        bandAttr.setX(vertex, 0);
        vertex++;
      }
    }

    this.waterWake.geometry.setDrawRange(0, vertex);
    positions.needsUpdate = true;
    opacity.needsUpdate = true;
    edges.needsUpdate = true;
    alongAttr.needsUpdate = true;
    bandAttr.needsUpdate = true;
    this.waterWake.visible = vertex > 0;
  }

  updateSprayWings(time) {
    const lb = this.liveBow;
    const positions = this.sprayWings.geometry.attributes.position;
    const uvs = this.sprayWings.geometry.attributes.aUv;
    const alphas = this.sprayWings.geometry.attributes.aAlpha;

    if (!lb.active || lb.sprayInfluence <= 0.015 || lb.speed < 3.6 || this.waterCount < 2) {
      this.sprayWings.geometry.setDrawRange(0, 0);
      this.sprayWings.visible = false;
      return;
    }

    // 沿最新真实轨迹反向重采样 SPRAY_ROWS 个平滑脊线站点，使转弯时水幕自然弯曲贴合航迹
    const targetLength = 4.4 + Math.min(lb.speed, 105) * 0.115 + lb.boost * 2.2;
    const spine = this.spraySpine;
    spine[0].x = lb.x;
    spine[0].z = lb.z;
    spine[0].rightX = lb.rightX;
    spine[0].rightZ = lb.rightZ;
    spine[0].influence = lb.sprayInfluence;
    spine[0].speed = lb.speed;
    spine[0].boost = lb.boost;
    spine[0].bank = lb.bank;

    let histCursor = 0;
    let prevX = lb.x;
    let prevZ = lb.z;
    let prevRightX = lb.rightX;
    let prevRightZ = lb.rightZ;
    let prevInf = lb.sprayInfluence;
    let prevSpd = lb.speed;
    let prevBoost = lb.boost;
    let prevBank = lb.bank;
    let accumLen = 0;

    const getRecent = (backIdx, out) => {
      if (backIdx >= this.waterCount) return false;
      const idx = ((this.waterHead - 1 - backIdx + WATER_HISTORY) % WATER_HISTORY) * WATER_STRIDE;
      const h = this.waterHistory;
      out.x = h[idx];
      out.z = h[idx + 1];
      out.rightX = h[idx + 2];
      out.rightZ = h[idx + 3];
      out.inf = h[idx + 5] * lb.sprayInfluence / Math.max(lb.influence, 0.05);
      out.spd = h[idx + 6];
      out.boost = h[idx + 7];
      out.bank = h[idx + 8];
      return true;
    };

    const sampleBuf = this._spraySample || (this._spraySample = {});
    let curLoaded = getRecent(0, sampleBuf);
    let segLen = curLoaded ? Math.hypot(sampleBuf.x - prevX, sampleBuf.z - prevZ) : 0;
    if (segLen > 32) curLoaded = false;

    let validRows = 1;
    for (let r = 1; r < SPRAY_ROWS; r++) {
      const wantDist = (r / (SPRAY_ROWS - 1)) * targetLength;
      while (curLoaded && accumLen + segLen < wantDist) {
        accumLen += segLen;
        prevX = sampleBuf.x;
        prevZ = sampleBuf.z;
        prevRightX = sampleBuf.rightX;
        prevRightZ = sampleBuf.rightZ;
        prevInf = sampleBuf.inf;
        prevSpd = sampleBuf.spd;
        prevBoost = sampleBuf.boost;
        prevBank = sampleBuf.bank;
        histCursor++;
        curLoaded = getRecent(histCursor, sampleBuf);
        segLen = curLoaded ? Math.hypot(sampleBuf.x - prevX, sampleBuf.z - prevZ) : 0;
        if (segLen > 32) curLoaded = false;
      }

      const dst = spine[r];
      if (curLoaded && segLen > 1e-4) {
        const t = THREE.MathUtils.clamp((wantDist - accumLen) / segLen, 0, 1);
        dst.x = THREE.MathUtils.lerp(prevX, sampleBuf.x, t);
        dst.z = THREE.MathUtils.lerp(prevZ, sampleBuf.z, t);
        const rx = THREE.MathUtils.lerp(prevRightX, sampleBuf.rightX, t);
        const rz = THREE.MathUtils.lerp(prevRightZ, sampleBuf.rightZ, t);
        const rn = Math.hypot(rx, rz) || 1;
        dst.rightX = rx / rn;
        dst.rightZ = rz / rn;
        dst.influence = THREE.MathUtils.lerp(prevInf, sampleBuf.inf, t);
        dst.speed = THREE.MathUtils.lerp(prevSpd, sampleBuf.spd, t);
        dst.boost = THREE.MathUtils.lerp(prevBoost, sampleBuf.boost, t);
        dst.bank = THREE.MathUtils.lerp(prevBank, sampleBuf.bank, t);
      } else {
        // 启动瞬间轨迹尚短时，沿当前航向反推平滑铺开，避免水幕缩成一团
        const extra = wantDist - accumLen;
        dst.x = prevX - lb.fwdX * extra;
        dst.z = prevZ - lb.fwdZ * extra;
        dst.rightX = prevRightX;
        dst.rightZ = prevRightZ;
        dst.influence = prevInf * Math.max(0, 1 - extra / targetLength);
        dst.speed = prevSpd;
        dst.boost = prevBoost;
        dst.bank = prevBank;
      }
      validRows++;
    }

    if (validRows < 2) {
      this.sprayWings.geometry.setDrawRange(0, 0);
      this.sprayWings.visible = false;
      return;
    }

    const computeWingPoint = (rowIdx, colIdx, side, layer, out) => {
      const st = spine[rowIdx];
      const s = rowIdx / (SPRAY_ROWS - 1);
      const v = colIdx / (SPRAY_COLS - 1);
      const bankScale = 1 - side * THREE.MathUtils.clamp(st.bank * 0.28, -0.30, 0.30);
      const speedFactor = smooth(3.6, 95, st.speed);
      // layer 0: 高耸内侧卷浪主水刃; layer 1: 外侧斜扬次级飞花扇面
      const heightScale = layer === 0 ? 1.0 : 0.62;
      const spreadScale = layer === 0 ? 0.85 : 1.48;
      const maxH = (0.52 + speedFactor * 1.56 + st.boost * 0.32)
        * heightScale
        * THREE.MathUtils.clamp(st.influence, 0, 1.1)
        * bankScale;
      const archPhase = layer === 0 ? Math.pow(s, 0.48) : Math.pow(s, 0.62);
      const arch = Math.pow(Math.sin(archPhase * Math.PI), 0.78);
      const waveFlutter = Math.sin(s * 11.0 - this.clock * 12.0 + side * 1.3 + layer * 2.1) * 0.06 * v * maxH;

      const baseLat = (0.05 + layer * 0.16 + s * (0.82 + Math.min(st.speed, 100) * 0.017)) * bankScale;
      const flareOut = (v * 0.48 + v * v * 0.72) * maxH * (0.62 + 0.52 * s) * spreadScale + waveFlutter;
      const lat = (baseLat + flareOut) * side;

      const wx = st.x + st.rightX * lat;
      const wz = st.z + st.rightZ * lat;
      const riverY = sampleRiverSurfaceY(wx, wz, time);
      const wy = (riverY - 0.02) + (v * 1.34 - v * v * 0.34) * maxH * arch;
      const shoreMask = 1 - smooth(-0.10, -0.02, this.groundAt(wx, wz));
      const layerAlpha = layer === 0 ? 1.0 : 0.74;

      out.x = wx;
      out.y = wy;
      out.z = wz;
      out.s = layer + s * 0.999;
      out.v = v;
      out.alpha = THREE.MathUtils.clamp(st.influence, 0, 1) * shoreMask * layerAlpha * (0.66 + 0.24 * speedFactor + 0.14 * st.boost);
    };

    const p00 = this._sp00 || (this._sp00 = {});
    const p10 = this._sp10 || (this._sp10 = {});
    const p01 = this._sp01 || (this._sp01 = {});
    const p11 = this._sp11 || (this._sp11 = {});
    let vert = 0;

    const pushVert = pt => {
      positions.setXYZ(vert, pt.x, pt.y, pt.z);
      uvs.setXY(vert, pt.s, pt.v);
      alphas.setX(vert, pt.alpha);
      vert++;
    };

    for (let layer = 0; layer < 2; layer++) {
      for (const side of [-1, 1]) {
        for (let r = 0; r < SPRAY_ROWS - 1; r++) {
          for (let c = 0; c < SPRAY_COLS - 1; c++) {
            computeWingPoint(r, c, side, layer, p00);
            computeWingPoint(r + 1, c, side, layer, p10);
            computeWingPoint(r, c + 1, side, layer, p01);
            computeWingPoint(r + 1, c + 1, side, layer, p11);
            pushVert(p00);
            pushVert(p10);
            pushVert(p01);
            pushVert(p01);
            pushVert(p10);
            pushVert(p11);
          }
        }
      }
    }

    this.sprayWings.geometry.setDrawRange(0, vert);
    positions.needsUpdate = true;
    uvs.needsUpdate = true;
    alphas.needsUpdate = true;
    this.sprayWings.visible = vert > 0;
  }

  updateMistParticles(dt, time) {
    const mistPositions = this.mistAttrs.position;
    const mistOpacity = this.mistAttrs.aOpacity;
    const mistSize = this.mistAttrs.aSize;
    const mistKind = this.mistAttrs.aKind;

    let activeMist = 0;
    for (let i = 0; i < MIST_COUNT; i++) {
      const pt = this.mistParticles[i];
      if (pt.life <= 0) {
        mistOpacity.setX(i, 0);
        continue;
      }
      pt.life -= dt;
      if (pt.life <= 0) {
        mistOpacity.setX(i, 0);
        continue;
      }

      if (pt.kind > 0.5) {
        // 抛物线重力飞沫水珠
        pt.vy -= 9.2 * dt;
        const drag = Math.exp(-1.2 * dt);
        pt.vx *= drag;
        pt.vz *= drag;
      } else {
        // 轻柔氤氲水雾阻尼扩散
        const drag = Math.exp(-2.1 * dt);
        pt.vx *= drag;
        pt.vz *= drag;
        pt.vy *= Math.exp(-1.4 * dt);
        pt.size += dt * 0.55;
      }

      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;

      const waterY = sampleRiverSurfaceY(pt.x, pt.z, time);
      if (pt.kind > 0.5 && pt.y < waterY + 0.02) {
        pt.life = 0;
        mistOpacity.setX(i, 0);
        continue;
      }
      if (pt.kind <= 0.5 && pt.y < waterY + 0.06) {
        pt.y = waterY + 0.06;
      }

      const ageFrac = 1 - pt.life / pt.maxLife;
      const env = pt.kind > 0.5
        ? smooth(0, 0.12, ageFrac) * (1 - smooth(0.65, 1.0, ageFrac))
        : Math.sin(ageFrac * Math.PI);

      mistPositions.setXYZ(i, pt.x, pt.y, pt.z);
      mistOpacity.setX(i, pt.alpha * env);
      mistSize.setX(i, pt.size);
      mistKind.setX(i, pt.kind);
      activeMist++;
    }

    mistPositions.needsUpdate = true;
    mistOpacity.needsUpdate = true;
    mistSize.needsUpdate = true;
    mistKind.needsUpdate = true;
    this.mist.visible = activeMist > 0;
  }

  updateTrace() {
    let vertices = 0;
    const oldest = (this.historyHead - this.historyCount + HISTORY) % HISTORY;
    for (let sample = 1; sample < this.historyCount; sample++) {
      const a = ((oldest + sample - 1) % HISTORY) * 6;
      const b = ((oldest + sample) % HISTORY) * 6;
      const ageA = this.clock - this.history[a + 4];
      const ageB = this.clock - this.history[b + 4];
      if (ageA > 1.15 || this.history[b + 4] - this.history[a + 4] > 0.14) continue;
      const distance = Math.hypot(
        this.history[b] - this.history[a],
        this.history[b + 1] - this.history[a + 1],
        this.history[b + 2] - this.history[a + 2],
      );
      if (distance > 14) continue;
      for (let side = -1; side <= 1; side += 2) {
        for (let end = 0; end < 2; end++) {
          const index = end === 0 ? a : b;
          const age = end === 0 ? ageA : ageB;
          const yaw = this.history[index + 3];
          const width = 0.3 + age * 0.17;
          const offset = vertices * 3;
          this.tracePositions[offset] = this.history[index] + Math.cos(yaw) * width * side;
          this.tracePositions[offset + 1] = this.history[index + 1] + Math.sin(age * 3.1) * 0.04;
          this.tracePositions[offset + 2] = this.history[index + 2] + Math.sin(yaw) * width * side;
          this.traceOpacity[vertices] = Math.pow(Math.max(0, 1 - age / 1.15), 1.6) * this.history[index + 5];
          vertices++;
        }
      }
    }
    this.trace.geometry.setDrawRange(0, vertices);
    this.trace.geometry.attributes.position.needsUpdate = true;
    this.trace.geometry.attributes.aOpacity.needsUpdate = true;
    const skimAtten = 1 - (this.liveBow?.sprayInfluence || 0) * 0.72;
    this.trace.material.uniforms.uStrength.value = this.strength * skimAtten;
    this.trace.visible = vertices > 0 && this.strength * skimAtten > 0.003;
  }
}
