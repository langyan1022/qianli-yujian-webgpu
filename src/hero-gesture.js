import { AnimationClip, MathUtils, Quaternion } from 'three/webgpu';

const { smoothstep } = MathUtils;
const joints = [
  'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
  'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
];

export async function loadWaveClip() {
  const response = await fetch('./assets/motion/cmu-wave.json');
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const { clip } = await response.json();
  const parsed = AnimationClip.parse({ ...clip, uuid: MathUtils.generateUUID() });
  const expected = new Set(joints.map(name => name + '.quaternion'));
  if (parsed.name !== 'CMU_141_16_WaveHello' || !parsed.validate() ||
      !(parsed.duration > 0 && parsed.duration < 4) || parsed.tracks.length !== expected.size ||
      parsed.tracks.some(track => !expected.delete(track.name) || track.ValueTypeName !== 'quaternion' ||
        !track.times.every(Number.isFinite) || !track.values.every(Number.isFinite))) {
    throw new Error('Invalid CMU hand wave');
  }
  return parsed;
}

// A masked local rotation layer. Never reweight the whole idle action: doing
// that would suppress its hips, legs and cloak on the frames we raise a hand.
export function bindWave(root, clip) {
  const sample = new Quaternion();
  const channels = clip.tracks.map(track => {
    const bone = root.getObjectByName(track.name.split('.')[0]);
    if (!bone?.isBone) throw new Error('Missing wave bone ' + track.name);
    return { bone, curve: track.createInterpolant(), previous: bone.quaternion.clone() };
  });
  return {
    duration: clip.duration,
    // The standalone preview needs this. Gameplay restores all bones together.
    restore() {
      for (const c of channels) c.bone.quaternion.copy(c.previous);
    },
    pose(time, weight = waveWeight(time, clip.duration)) {
      for (const c of channels) {
        c.previous.copy(c.bone.quaternion);
        sample.fromArray(c.curve.evaluate(time)).normalize();
        c.bone.quaternion.slerp(sample, weight);
      }
    },
  };
}

function waveWeight(time, duration) {
  return smoothstep(time, 0, .14) * (1 - smoothstep(time, duration - .32, duration));
}

// A location jump is a cut, unlike walking away. Drop the old interaction
// immediately and invalidate any pending load, but keep the reusable clip.
export function resetGreeting(player){
  const h=player?.userData?.hero;
  if(!h)return;
  h.greetingEpoch=(h.greetingEpoch??0)+1;
  h.gestureActive=false;
  h.gestureWeight=h.gestureTime=0;
  h.gestureRelease=null;
  h.canGreet=false;
}

export async function greetHero(player, notify = () => {}) {
  const h = player?.userData?.hero;
  if (!h?.motion || !h.glbMixer) {
    notify('人物还未就绪，请稍后再试');
    return false;
  }
  if (h.loadingGesture || h.gestureActive) return false;
  if (!h.canGreet) {
    notify('在岸上站稳后，按 Y 招手');
    return false;
  }
  if (!h.wave) {
    const epoch=h.greetingEpoch;
    h.loadingGesture = true;
    try {
      h.wave = bindWave(h.glbMixer.getRoot(), await loadWaveClip());
    } catch (error) {
      console.warn('CMU wave unavailable', error);
      notify('招手动作加载失败，可再按 Y 重试');
      return false;
    } finally {
      h.loadingGesture = false;
    }
    if (!h.canGreet||epoch!==h.greetingEpoch) return false;
  }
  h.canGreet = false;
  h.gestureActive = true;
  h.gestureTime = h.gestureWeight = 0;
  h.gestureRelease = null;
  return true;
}

export function updateGreeting(h, dt, standing) {
  h.canGreet = standing && !h.gestureActive;
  if (!h.gestureActive) return;
  if (!standing && !h.gestureRelease) {
    h.gestureRelease = { elapsed: 0, weight: h.gestureWeight };
  }
  if (h.gestureRelease) {
    // On interruption, hold the current sample and fade to the *live* next
    // animation. Running, jumping or boarding never queues a second greeting.
    const release = h.gestureRelease;
    release.elapsed += dt;
    h.gestureWeight = release.weight * (1 - smoothstep(release.elapsed, 0, .22));
  } else {
    h.gestureTime = Math.min(h.wave.duration, h.gestureTime + dt);
    h.gestureWeight = waveWeight(h.gestureTime, h.wave.duration);
  }
  if (h.gestureTime >= h.wave.duration || (h.gestureRelease && h.gestureWeight <= .0001)) {
    h.gestureActive = false;
    h.canGreet = standing;
    h.gestureWeight = 0;
    h.gestureRelease = null;
    return;
  }
  h.wave.pose(h.gestureTime, h.gestureWeight);
}
