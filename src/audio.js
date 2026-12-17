import {locateSound,strikeModes,qinModes} from './spatial-instrument.js';

export class AudioSystem {
  constructor() {
    this.context = null;
    this.muted = false;
    this.stepPhase = 0;
    this.oarPhase = 0;
    this.lastUpdateAt = 0;
  }

  unlock() {
    if (this.context) {
      if (this.context.state === 'suspended') this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.34;
    this.master.connect(context.destination);
    const buffer = context.createBuffer(2, context.sampleRate * 4, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let brown = 0;
      for (let i = 0; i < samples.length; i++) {
        brown = (brown + (Math.random() * 2 - 1) * 0.025) / 1.025;
        samples[i] = brown * 3.5;
      }
    }
    this.noise = context.createBufferSource();
    this.noise.buffer = buffer;
    this.noise.loop = true;
    this.windFilter = context.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 650;
    this.windGain = context.createGain();
    this.windGain.gain.value = 0;
    this.noise.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.waterFilter = context.createBiquadFilter();
    this.waterFilter.type = 'bandpass';
    this.waterFilter.frequency.value = 1200;
    this.waterFilter.Q.value = 0.5;
    this.waterGain = context.createGain();
    this.waterGain.gain.value = 0;
    this.noise.connect(this.waterFilter).connect(this.waterGain).connect(this.master);
    this.sword = context.createOscillator();
    this.sword.type = 'sine';
    this.sword.frequency.value = 190;
    this.swordGain = context.createGain();
    this.swordGain.gain.value = 0;
    this.sword.connect(this.swordGain).connect(this.master);
    this.noise.start();
    this.sword.start();
  }

  toggle() {
    this.muted = !this.muted;
    if (this.context) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.34, this.context.currentTime, 0.12);
    return this.muted;
  }

  cue(index=0,finish=false,precise=false){
    if(!this.context)return;
    const notes=finish?[0,2,4]:precise?[index%5,(index+2)%5]:[index%5];
    const scale=[392,440,523.25,587.33,659.25];
    notes.forEach((note,i)=>{
      const at=this.context.currentTime+i*(finish?.15:.075),voice=this.context.createOscillator(),gain=this.context.createGain();
      voice.type='sine';voice.frequency.value=scale[note];
      gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.15,at+.012);gain.gain.exponentialRampToValueAtTime(.001,at+.8);
      voice.connect(gain).connect(this.master);voice.start(at);voice.stop(at+.85);voice.onended=()=>{voice.disconnect();gain.disconnect();};
    });
  }

  triggerStep(isWater = false) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    if (isWater) {
      // 仙家「踏水凌波」清越青玉水灵叮咚音
      const notes = [587.33, 659.25, 783.99, 880.0, 1046.5];
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[Math.floor(Math.random() * notes.length)], now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.042, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.46);
    } else {
      // 青石/山道沉稳步履轻踏声
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(112 + Math.random() * 28, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.055);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
      osc.connect(gain).connect(this.master);
      osc.start(now);
      osc.stop(now + 0.075);
    }
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  lakeQin(x,y,z,hz,force,player){
    if(!this.context||this.muted||this.context.state!=='running')return;
    const tap=locateSound(this.context,this.master,x,y,z,player,player.yaw,force*.19,29);
    if(tap)strikeModes(this.context,tap,hz,qinModes(hz));
  }

  streamEcho(x,y,z,player){
    if(!this.context||this.muted||this.context.state!=='running')return;
    const tap=locateSound(this.context,this.master,x,y,z,player,player.yaw,.201,23);
    strikeModes(this.context,tap,391.1,[[1,.472,3.72],[1.007,.23,2.42],[2.895,.291,2.15],[4.631,.108,1.22],[7.253,.036,.896]]);
  }

  streamBell(player,x,y,z,t){
    if(!this.context||this.muted||this.context.state!=='running'||t<(this.bellAt??0))return;
    const left=Math.sin(t*7.71)>0;
    const tap=locateSound(this.context,this.master,x+(left?-10.97:10.97),y+3.155,z+2.067,player,player.yaw,.066,27);
    if(!tap)return;
    this.bellAt=t+6.86+4.01*Math.sin(1.459*t);
    strikeModes(this.context,tap,left?527:593,[[1,.93,2.33],[2.68,.26,1.52],[4.09,.12,.94],[6.03,.091,.618]]);
  }

  triggerOarSplash() {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 + Math.random() * 24, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.24);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.30);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }

  update(state) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const dt = this.lastUpdateAt > 0 ? Math.min(0.08, Math.max(0, time - this.lastUpdateAt)) : 0.016;
    this.lastUpdateAt = time;
    const speed = Math.hypot(...state.player.velocity);
    const active = !state.paused;
    const touringMode = state.touringMode || 'flight';
    const waterWalking = Boolean(state.waterWalking);
    const waterDistance = state.waterDistance ?? state.player.position[1];
    const waterside = (touringMode === 'boat' || waterWalking) ? 1.0 : Math.max(0, 1 - waterDistance / 22);

    const windVol = !active ? 0.015 : (touringMode === 'flight' ? (0.025 + speed * 0.014) : (0.018 + speed * 0.003));
    this.windGain.gain.setTargetAtTime(windVol, time, 0.28);
    this.windFilter.frequency.setTargetAtTime(touringMode === 'flight' ? (340 + speed * 42) : (260 + speed * 14), time, 0.25);
    this.waterGain.gain.setTargetAtTime(active ? (0.04 + waterside * (touringMode === 'boat' ? 0.14 : 0.10) + (state.nearFall??0)*.177) : 0.025, time, 0.2);
    this.waterFilter.frequency.setTargetAtTime(950 + Math.sin(time * 1.3) * 170 + (state.nearFall??0)*614, time, 0.2);
    this.sword.frequency.setTargetAtTime(155 + speed * 9, time, 0.2);
    this.swordGain.gain.setTargetAtTime(active && touringMode === 'flight' ? Math.min(0.028, speed * 0.0013) : 0, time, 0.2);

    if (active && touringMode === 'walk' && speed > 0.7) {
      this.stepPhase += dt * (waterWalking ? (speed > 9 ? 2.6 : 1.7) : (speed > 7.5 ? 3.1 : 2.05));
      if (this.stepPhase >= 1.0) {
        this.stepPhase -= 1.0;
        this.triggerStep(waterWalking);
      }
    } else if (active && touringMode === 'boat' && speed > 1.2) {
      this.oarPhase += dt * (speed > 10 ? 0.95 : 0.55);
      if (this.oarPhase >= 1.0) {
        this.oarPhase -= 1.0;
        this.triggerOarSplash();
      }
    }
  }
}

