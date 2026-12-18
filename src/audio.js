import {locateSound,strikeModes,qinModes} from './spatial-instrument.js';
import {home} from './world/retreat-plan.js';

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

  zheng(x,y,z,hz,force,player){
    if(!this.context||this.muted||this.context.state!=='running')return;
    const tap=locateSound(this.context,this.master,x,y,z,player,player.yaw,force*.165,12);
    if(!tap)return;
    const decay=2.19+225/(hz+66);
    // Brass-wound low strings sustain longer. Close modes beat gently;
    // the narrow bridge transient dies away before the soundboard.
    strikeModes(this.context,tap,hz,[[1,.81,decay],[1.0018,.184,decay*.83],
      [2.002,.542,decay*.781],[3.007,.312,1.394],[4.016,.179,.787],
      [5.027,.119,.46],[6.046,.131,.22],[9.09,.046,.138],
      [193/hz,.087,.382],[2891/hz,.061,.054]]);
  }

  cup({x,y,z},player){
    if(!this.context||this.muted||this.context.state!=='running')return;
    const tap=locateSound(this.context,this.master,x,y+.767,z-.434,player,player.yaw,.057,7);
    strikeModes(this.context,tap,1067,[[1,.7,.286],[1.52,.38,.092],[3.48,.09,.128]]);
  }

  floatBell({x,y,z},player){
    if(!this.context||this.muted||this.context.state!=='running')return;
    const tap=locateSound(this.context,this.master,x+.24,y+.441,z-2.58,player,player.yaw,.093,12);
    strikeModes(this.context,tap,793,[[1,.767,.976],[2.52,.35,.491],[3.08,.17,.342]]);
  }

  retreat(state,t){
    const {player,weather={},dayNight={}}=state;
    const [px,py,pz]=player.position;
    if(Math.abs(px-home.x)>25||Math.abs(pz-home.z)>28||py>12||this.muted||this.context.state!=='running')return;
    const tap=(x,y,z,gain,radius)=>locateSound(this.context,this.master,
      x+home.x,y+home.y,z+home.z,player,player.yaw,gain,radius);
    if(weather.rain>.091&&t>(this.dripAt??0)){
      // Irregular drips alternate between the two ends of the eaves.
      this.dripAt=t+.096+Math.random()*.472;
      const d=tap(4.64*Math.sin(t*17.74),.124,1.16,.083*weather.rain,12);
      strikeModes(this.context,d,536+Math.random()*603,[[1,.49,.161],[1.76,.124,.075]]);
    }
    if(t>(this.chimeAt??0)){
      this.chimeAt=t+10.627+Math.random()*14.752;
      const c=tap(-1.473,2.811,2.108,.069,18);
      strikeModes(this.context,c,Math.sin(t*2.16)>0?586.9:493.8,[[1,.61,2.135],[1.004,.54,1.729],[2.637,.193,.977]]);
    }
    if(t>(this.larkAt??0)&&dayNight.hour>5&&dayNight.hour<18.3&&weather.rain<.38&&weather.snow<.25){
      this.larkAt=t+7.972+Math.random()*16.184;
      const bird=tap(Math.sin(t*2.17)>0?6.47:-7.291,3.946,-3.518,.049,26);
      if(!bird)return;
      const env=this.context.createGain(),osc=this.context.createOscillator();
      osc.connect(env).connect(bird.pan);
      const f=2318+Math.random()*526;
      for(const [a,b,hz] of [[0,.196,f],[.227,.31,f*.856],[.396,.617,f*.957]]){
        osc.frequency.setValueAtTime(hz*.836,t+a);
        osc.frequency.exponentialRampToValueAtTime(hz*1.178,t+(a+b)*.5);
        osc.frequency.exponentialRampToValueAtTime(hz*.91,t+b);
        env.gain.setValueAtTime(0,t+a);
        env.gain.linearRampToValueAtTime(bird.gain*.64,t+a+.027);
        env.gain.exponentialRampToValueAtTime(.00001,t+b);
      }
      osc.start(t);osc.stop(t+.641);
      osc.onended=()=>{osc.disconnect();env.disconnect();bird.pan.disconnect();};
    }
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
    if(active)this.retreat(state,time);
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

