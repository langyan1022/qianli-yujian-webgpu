import {locateSound,strikeModes,qinModes} from './spatial-instrument.js';
// ============================================================================
// 《东京梦华录》北宋汴梁实时空间程序化 WebAudio 声景系统
// - 零外部音频文件依赖，100% 纯 WebAudio 实时合成
// - 随御剑速度与海拔自适应调节破空风啸 + 青霜剑意清鸣（落地漫步切换轻柔微风与步履声）
// - 空间区域声景无缝过渡：州桥/瓦肆/虹桥市井韵味、大相国寺/铁塔古刹钟声、四河水声、金明池演武战鼓！
// ============================================================================

import { eastMarketProximity } from './bianliang/east-market-layout.js';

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

  // The head and frame have different decay times. Each hit starts at
  // contact and shares the game's volume, spatial pan and mute control.
  stageDrum(x,y,z,hand,force,player,heading) {
    if(!this.unlocked||this.muted||!this.ctx||!this.master)return;
    const [a,b,c]=player.position;
    const d=Math.hypot(x-a,y-b,z-c);
    if(d>29)return;
    const ctx=this.ctx,pan=ctx.createStereoPanner();
    pan.pan.value=Math.max(-1,Math.min(1,((x-a)*Math.cos(heading)+(z-c)*Math.sin(heading))/Math.max(1,d)));
    pan.connect(this.master);
    const t=ctx.currentTime,g=.342*force*(1-(d/29)**2)/(1+d*.157);
    let remaining=4;
    const base=hand?109:101;
    for(const [f,level,stop,drop] of [[base,1,.46,1.436],[base*1.59,.496,.28,1.125],[base*2.13,.233,.176,1.03],[713,.129,.049,1.097]]){
      const drum=ctx.createOscillator(),gain=ctx.createGain();
      drum.frequency.setValueAtTime(f*drop,t);
      drum.frequency.exponentialRampToValueAtTime(f,t+.039);
      gain.gain.setValueAtTime(.00001,t);
      gain.gain.linearRampToValueAtTime(g*level,t+.003);
      gain.gain.exponentialRampToValueAtTime(.00001,t+stop);
      drum.connect(gain).connect(pan);
      drum.onended=()=>{
        drum.disconnect();
        gain.disconnect();
        if(!--remaining)pan.disconnect();
      };
      drum.start(t);
      drum.stop(t+stop+.01);
    }
  }

  // Inharmonic bronze modes last longer than the struck stone. A faint
  // detuned pair blooms on long notes without occupying a permanent bus.
  ritualNote(x,y,z,kind,frequency,force,player,heading) {
    if(!this.unlocked||this.muted||!this.ctx||!this.master)return;
    const metal=kind==='bell';
    const modes=metal
      ?[[1,1,2.861],[1.005,.397,2.071],[2.031,.326,1.334],[2.767,.148,.693],[4.205,.152,.274],[6.152,.087,.07]]
      :[[1,1,1.218],[2.286,.242,.581],[3.179,.191,.298],[4.837,.148,.157],[6.613,.178,.041]];
    this.strike(x,y,z,player,heading,frequency,modes,(metal?.276:.187)*force,48);
  }

  // A short wooden knock at contact or the higher click of two stones
  // meeting in the bowl. A silent seek never replays accumulated notes.
  goStone(x,y,z,bowl,index,player,heading) {
    if(!this.unlocked||this.muted||!this.ctx||!this.master)return;
    const hz=bowl?1747:732;
    const modes=bowl
      ?[[1,1,.068],[1.387,.531,.041],[2.051,.215,.024]]
      :[[1,1,.096],[2.673,.554,.048],[4.93,.261,.022],[.474,.572,.083]];
    this.strike(x,y,z,player,heading,hz*(1+.046*Math.sin(index*3.67)),modes,bowl?.082:.137,11);
  }

  qinString(x,y,z,frequency,force,player,heading) {
    if(!this.unlocked||this.muted||!this.ctx||!this.master)return;
    const modes=qinModes(frequency);
    this.strike(x,y,z,player,heading,frequency,modes,.216*force,24);
  }

  // Three staggered palm contacts, stored once per audio context.
  // A low resonance and high-passed noise avoid a pitched drum sound.
  applause(x,y,z,rate,force,player,heading) {
    if(!this.unlocked||this.muted||!this.ctx||!this.master)return;
    const tap=this.place(x,y,z,player,heading,force*.131,24);
    if(!tap)return;
    const ctx=this.ctx,{pan,gain,t}=tap;
    if(!this.clapBuffer){
      const hz=ctx.sampleRate;
      const buffer=ctx.createBuffer(1,Math.ceil(hz*.178),hz);
      const samples=buffer.getChannelData(0);
      let seed=7733,prev=0,low=0;
      for(let i=0;i<samples.length;i++){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        const noise=seed/2147483648-1;
        const u=i/hz;
        const impulse=Math.exp(-u*187)+(u>.009?.69*Math.exp((.009-u)*163):0)+
          (u>.021?.533*Math.exp((.021-u)*49):0);
        low+=.506*(noise-prev-low);
        prev=noise;
        samples[i]=low*impulse+.194*Math.sin(2946*u)*Math.exp(-u*119);
      }
      this.clapBuffer=buffer;
    }
    const voice=ctx.createBufferSource(),amp=ctx.createGain();
    voice.buffer=this.clapBuffer;
    voice.playbackRate.value=rate;
    amp.gain.value=gain;
    voice.connect(amp).connect(pan);
    voice.onended=()=>{voice.disconnect();amp.disconnect();pan.disconnect();};
    voice.start(t);
  }

  courtNote(x,y,z,kind,hz,force,duration,player,heading) {
    if(!this.unlocked||this.muted||!this.ctx||!this.master||!(hz>0))return;
    if(kind==='clap'){
      this.applause(x,y,z,hz,force,player,heading);
    }else if(kind==='clapper'){
      this.strike(x,y,z,player,heading,hz,[[1,1,.093],[2.831,.713,.072],[4.354,.217,.049]],force*.157,32);
    }else if(kind==='bell'||kind==='stone'){
      this.ritualNote(x,y,z,kind,hz,force*.747,player,heading);
    }else if(kind==='drum'){
      this.stageDrum(x,y,z,hz>110,force*.79,player,heading);
    }else if(kind==='bass'||kind==='treble'){
      this.qinString(x,y,z,hz,force,player,heading);
    }else if(kind==='flute'){
      const tap=this.place(x,y,z,player,heading,.102*force,44);
      if(!tap)return;
      const {pan,gain,t}=tap,ctx=this.ctx;
      const end=t+Math.min(1.775,duration*.944);
      // Breath attack, a small scoop and a light delayed vibrato. Keep the
      // second harmonic during the sustain, then taper the bamboo buzz.
      const modes=[[1,1],[2.001,.356],[3,.202],[4.008,.076],[5,.039]];
      let playing=modes.length;
      for(const [ratio,volume] of modes){
        const osc=ctx.createOscillator(),env=ctx.createGain(),f=ratio*hz,g=gain*volume;
        osc.frequency.setValueAtTime(.984*f,t);
        osc.frequency.linearRampToValueAtTime(f,t+.054);
        env.gain.setValueAtTime(0,t);
        env.gain.linearRampToValueAtTime(g,t+.041);
        env.gain.linearRampToValueAtTime(g*.846,t+.102);
        for(let u=.117;t+u<end-.098;u+=.022){
          const trill=Math.sin(u*31.68)*Math.min(1,(u-.117)*4);
          osc.frequency.linearRampToValueAtTime(f*(1+.00349*trill),t+u);
          env.gain.linearRampToValueAtTime(g*(.747+.048*trill),t+u);
        }
        env.gain.linearRampToValueAtTime(g*.532,end-.069);
        env.gain.exponentialRampToValueAtTime(g*.00021,end);
        osc.connect(env).connect(pan);
        osc.onended=()=>{
          osc.disconnect();
          env.disconnect();
          if(!--playing)pan.disconnect();
        };
        osc.start(t);
        osc.stop(end+.008);
      }
    }else{
      const lute=kind==='pipa';
      const modes=lute
        ?[[1,1,1.111],[2,.724,.751],[3.006,.623,.49],[4.02,.441,.254],[7.06,.287,.127],[10.6,.144,.047]]
        :[[1,1,2.774],[1.003,.381,1.774],[2.001,.574,1.533],[3.003,.437,.79],[5.014,.27,.428],[8.023,.236,.142]];
      this.strike(x,y,z,player,heading,hz,modes,force*(lute?.172:.186),37);
    }
  }

  place(x,y,z,player,heading,force,range) {
    return locateSound(this.ctx,this.master,x,y,z,player,heading,force,range);
  }

  strike(x,y,z,player,heading,frequency,modes,force,range) {
    const tap=this.place(x,y,z,player,heading,force,range);
    strikeModes(this.ctx,tap,frequency,modes);
  }

  // Trigger at the hand-off, panned relative to the listener's heading.
  marketExchange(stall, player, heading) {
    if (!this.unlocked || this.muted || !this.ctx || !this.master) return;
    const [x,y,z] = player.position, dx = stall.x - x, dz = stall.z - z;
    const dist = Math.hypot(dx,dz,y-2.72);
    if (dist > 24) return;
    const ctx = this.ctx, pan = ctx.createStereoPanner();
    pan.pan.value = (dx*Math.cos(heading) + dz*Math.sin(heading))/Math.max(1,dist);
    pan.connect(this.master);
    const at = ctx.currentTime, level = .115 / (1 + dist*.32);
    const tea = stall.kind === 'tea', food = stall.kind === 'food';
    // Porcelain, a steamer lid or wooden counting sticks, followed by a coin.
    const notes = tea ? [1158,1923,2854] : food ? [258,472,2650] : [540,810,2402];
    let playing = notes.length;
    notes.forEach((freq,i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const t = at + [0,.023,.245][i];
      const len = i===2 ? .18 : tea ? .36 : .075;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.linearRampToValueAtTime(level * [1,.58,.28][i],t+.004);
      gain.gain.exponentialRampToValueAtTime(.0001,t+len);
      osc.connect(gain).connect(pan);
      osc.onended = () => {
        osc.disconnect(); gain.disconnect();
        if (!--playing) pan.disconnect();
      };
      osc.start(t);
      osc.stop(t+len+.008);
    });
  }

  update(dt, player, { paused = false, walking = false, windStrength = 0.2, nearWater = false, marketActivity = 0 } = {}) {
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
    let marketProx = eastMarketProximity(px, pz) * marketActivity;
    for (const [mx, mz] of marketSpots) {
      const d = Math.hypot(px - mx, pz - mz);
      marketProx = Math.max(marketProx, Math.max(0, 1 - d / 260));
    }
    const inMusicCourt = Math.hypot(px - 335, pz + 21) < 75;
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

    // 6) 市井零散弦音。教坊院内由实际演奏者触发，散场后静音。
    this.chimeCooldown -= dt;
    if (this.chimeCooldown <= 0 && !inMusicCourt && marketProx > .25 && lowMask > .20) {
      this.triggerGuzhengChime(.035 + marketProx * .052);
      this.chimeCooldown = 3.8 + Math.random() * 4.2;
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
    this.clapBuffer=null;
    this.unlocked = false;
  }
}
