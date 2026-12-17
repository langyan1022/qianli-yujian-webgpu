// Spectrum / 龙凤和鸣 / music/calls.py • generated dragon-0. No extra AudioContext.
const calls = new WeakMap();

export async function playLoongCall(audio) {
  const ctx = audio?.context ?? audio?.ctx;
  if (!ctx || !audio.master || audio.muted || ctx.state === 'closed') return;
  const start = ctx.currentTime;
  try {
    if (!calls.has(ctx)) {
      calls.set(ctx, fetch('./assets/audio/loong-call.mp3')
        .then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes)));
    }
    const sound = await calls.get(ctx);
    const offset = ctx.currentTime - start;
    if (audio.muted || offset > 1 || ctx.state !== 'running') return;
    const source = ctx.createBufferSource();
    source.buffer = sound;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(.72, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, start + 3.3);
    source.connect(gain).connect(audio.master);
    source.start(0, offset);
    source.stop(start + 3.4);
  } catch {
    // A missing or unsupported audio asset must not prevent travel.
    calls.delete(ctx);
  }
}
