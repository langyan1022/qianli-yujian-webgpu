// The capital and the main landscape have separate master gains.
// Share only the placement, envelopes and timbre of the instrument.
export function locateSound(ctx,master,x,y,z,player,heading,force,range) {
  const [a,b,c]=player.position;
  const d=Math.hypot(x-a,y-b-1.54,z-c);
  if(d>=range)return;
  const pan=ctx.createStereoPanner();
  pan.pan.value=((x-a)*Math.cos(heading)+(z-c)*Math.sin(heading))/Math.max(1,d);
  pan.connect(master);
  const gain=force*(1-(d/range)**2)**2/(1+d*.136);
  return {pan,gain,t:ctx.currentTime};
}

export function strikeModes(ctx,tap,frequency,modes) {
  if(!tap)return;
  const {pan,gain,t}=tap;
  let live=modes.length;
  for(const [ratio,level,decay] of modes){
    const voice=ctx.createOscillator(),env=ctx.createGain();
    voice.frequency.value=ratio*frequency;
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(gain*level,t+.003);
    env.gain.exponentialRampToValueAtTime(gain*level*.0004,t+decay);
    voice.connect(env).connect(pan);
    voice.onended=()=>{
      voice.disconnect();
      env.disconnect();
      if(!--live)pan.disconnect();
    };
    voice.start(t);
    voice.stop(t+decay+.011);
  }
}

export function qinModes(frequency){
  // Higher partials decay first. A faint soundboard resonance
  // carries the attack on small speakers.
  return [[1,.866,2.641],[2,.713,1.532],[3.001,.452,.937],[4.006,.337,.733],
    [5.013,.211,.51],[7.022,.117,.371],[11.125,.074,.083],[221/frequency,.086,.328]];
}
