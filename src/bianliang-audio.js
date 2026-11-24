// ============================================================================
// 《东京梦华录》北宋汴梁实时空间程序化 WebAudio 声景系统
// - 零外部音频文件依赖，100% 纯 WebAudio 实时合成
// - 随御剑速度与海拔自适应调节破空风啸 + 青霜剑意清鸣（落地漫步切换轻柔微风与步履声）
// - 空间区域声景无缝过渡：州桥/瓦肆/虹桥市井韵味、大相国寺/铁塔古刹钟声、四河水声、金明池演武战鼓！
// ============================================================================

const PENTATONIC_HZ = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export class BianliangAudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.windGain = null;
    this.windFilter = null;
    this.swordGain = null;
    this.swordOsc1 = null;
    this.swordOsc2 = null;
    this.waterGain = null;
    this.waterFilter = null;
    this.marketGain = null;
    this.muted = false;
    this.unlocked = false;
    this.bellCooldown = 4.0;
    this.drumCooldown = 1.6;
    this.chimeCooldown = 3.5;
    this.stepPhase = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;
      master.connect(ctx.destination);
      this.master = master;

      // 2 秒循环粉红噪声缓冲区（供御剑风啸、四河水流、市井微喧共享，极低 CPU 占用！）
      const bufLen = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }

      const makeLoopNoise = (type, freq, q, initGain) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = initGain;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start();
        return { filter, gain };
      };

      // 1) 御剑破空风啸声
      const wind = makeLoopNoise('bandpass', 260, 1.35, 0.015);
      this.windFilter = wind.filter;
      this.windGain = wind.gain;

      // 2) 四河贯都水声（低空临河/临湖浮现）
      const water = makeLoopNoise('lowpass', 520, 0.8, 0.0);
      this.waterFilter = water.filter;
      this.waterGain = water.gain;

      // 3) 州桥/瓦肆/虹桥市井温暖人声底噪
      const market = makeLoopNoise('bandpass', 920, 0.9, 0.0);
      this.marketGain = market.gain;

      // 4) 青霜灵剑剑意共鸣泛音（中高速/高空破云时空灵鸣响）
      const swordGain = ctx.createGain();
      swordGain.gain.value = 0.0;
      const swordFilter = ctx.createBiquadFilter();
      swordFilter.type = 'lowpass';
      swordFilter.frequency.value = 1400;
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 293.66; // D4
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 440.0; // A4 五度清鸣
      const osc2Gain = ctx.createGain();
      osc2Gain.gain.value = 0.35;
      osc1.connect(swordFilter);
      osc2.connect(osc2Gain);
      osc2Gain.connect(swordFilter);
      swordFilter.connect(swordGain);
      swordGain.connect(master);
      osc1.start();
      osc2.start();
      this.swordGain = swordGain;
      this.swordOsc1 = osc1;
      this.swordOsc2 = osc2;

      this.unlocked = true;
    } catch {
      this.unlocked = false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.42, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  triggerTempleBell(volume = 0.16) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const partials = [
      [146.83, 1.0, 4.8],
      [295.2, 0.46, 3.2],
      [441.8, 0.24, 2.4],
      [622.5, 0.12, 1.6],
    ];
    for (const [freq, amp, decay] of partials) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(volume * amp, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + decay + 0.05);
    }
  }

  triggerWarDrum(volume = 0.18) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.56);
  }

  triggerGuzhengChime(volume = 0.07) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const freq = PENTATONIC_HZ[Math.floor(Math.random() * PENTATONIC_HZ.length)];
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 1.4);
  }

  triggerFootstep(volume = 0.045) {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.055);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  update(dt, player, { paused = false, walking = false, windStrength = 0.2, nearWater = false } = {}) {
    if (!this.unlocked || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    if (paused || this.muted) {
      this.master.gain.setTargetAtTime(0, now, 0.1);
      return;
    }
    this.master.gain.setTargetAtTime(0.42, now, 0.12);

    const [px, py, pz] = player.position;
    const speed = Math.hypot(player.velocity[0], player.velocity[1], player.velocity[2]);
    const alt = Math.max(0, py - 2.6);

    // 1) 御剑破空风啸 + 高空罡风 + 青霜剑鸣
    const speedNorm = Math.min(1, speed / 85);
    const altWind = Math.min(1, Math.max(0, (alt - 60) / 180));
    const targetWindGain = walking
      ? (0.015 + windStrength * 0.045)
      : (0.025 + speedNorm * 0.24 + altWind * 0.09 + windStrength * 0.05);
    const targetWindFreq = walking ? 240 : (240 + speedNorm * 980 + altWind * 360);
    this.windGain.gain.setTargetAtTime(targetWindGain, now, 0.12);
    this.windFilter.frequency.setTargetAtTime(targetWindFreq, now, 0.12);

    const targetSwordGain = walking ? 0 : Math.min(0.065, Math.max(0, (speed - 14) / 72) * 0.055 + altWind * 0.015);
    const swordPitch = 293.66 * (1 + speedNorm * 0.38 + altWind * 0.14);
    this.swordGain.gain.setTargetAtTime(targetSwordGain, now, 0.15);
    this.swordOsc1.frequency.setTargetAtTime(swordPitch, now, 0.15);
    this.swordOsc2.frequency.setTargetAtTime(swordPitch * 1.5, now, 0.15);

    // 2) 四河/湖泊水声（低空临水渐强）
    const lowMask = Math.max(0, 1 - alt / 68);
    const targetWater = (nearWater ? 0.11 : 0.015) * lowMask;
    this.waterGain.gain.setTargetAtTime(targetWater, now, 0.22);

    // 3) 繁华市井微喧（州桥 / 桑家瓦子 / 大虹桥 / 樊楼 / 大宋教坊司）
    const marketSpots = [[0, 460], [530, 210], [1660, 1060], [335, -150], [335, -10]];
    let marketProx = 0;
    for (const [mx, mz] of marketSpots) {
      const d = Math.hypot(px - mx, pz - mz);
      marketProx = Math.max(marketProx, Math.max(0, 1 - d / 260));
    }
    const jiaofangProx = Math.max(0, 1 - Math.hypot(px - 335, pz - (-10)) / 185);
    this.marketGain.gain.setTargetAtTime(marketProx * lowMask * 0.075, now, 0.25);

    // 4) 空间触发古刹钟声（大相国寺 +265,305 / 开宝铁塔 +620,-1040 / 繁塔 +645,1310）
    this.bellCooldown -= dt;
    if (this.bellCooldown <= 0) {
      const temples = [[265, 305], [620, -1040], [645, 1310]];
      let bestTemple = 0;
      for (const [tx, tz] of temples) {
        bestTemple = Math.max(bestTemple, Math.max(0, 1 - Math.hypot(px - tx, pz - tz) / 360));
      }
      if (bestTemple > 0.12) {
        this.triggerTempleBell(0.06 + bestTemple * 0.14);
        this.bellCooldown = 14 + Math.random() * 8;
      } else {
        this.bellCooldown = 3.0;
      }
    }

    // 5) 空间触发金明池虎翼水军演武战鼓 (-1620, 420)
    this.drumCooldown -= dt;
    if (this.drumCooldown <= 0) {
      const dJinming = Math.hypot(px + 1620, pz - 420);
      if (dJinming < 420) {
        const vol = (1 - dJinming / 420) * 0.20 * Math.max(0.35, lowMask);
        this.triggerWarDrum(vol);
        this.drumCooldown = 0.95 + (Math.random() < 0.35 ? 0.55 : 0.0);
      } else {
        this.drumCooldown = 2.0;
      }
    }

    // 6) 大宋教坊司梨园雅乐 + 青楼水巷/樊楼丝竹清音
    this.chimeCooldown -= dt;
    if (this.chimeCooldown <= 0 && (jiaofangProx > 0.15 || marketProx > 0.25) && lowMask > 0.20) {
      const musicStrength = Math.max(jiaofangProx * 1.15, marketProx);
      this.triggerGuzhengChime(0.035 + musicStrength * 0.052);
      this.chimeCooldown = jiaofangProx > 0.25 ? (1.15 + Math.random() * 1.35) : (3.8 + Math.random() * 4.2);
    }

    // 7) 落地漫步青石板步履声
    if (walking && speed > 0.8) {
      this.stepPhase += dt * (speed > 7 ? 3.2 : 2.1);
      if (this.stepPhase >= 1.0) {
        this.stepPhase -= 1.0;
        this.triggerFootstep(0.038);
      }
    }
  }

  dispose() {
    try {
      this.ctx?.close?.();
    } catch {}
    this.ctx = null;
    this.unlocked = false;
  }
}
