import { AnimationClip, MathUtils } from 'three/webgpu';
import walking from '../public/assets/motion/cmu-walk.json' with { type: 'json' };
import running from '../public/assets/motion/cmu-run.json' with { type: 'json' };

// 与角色代码一起发布。冷启动时 GPU 预编译或大场景生成不再抢占独立下载的时限。
function parseGait({ clip, strideMeters }) {
  // 离线文件省略随机 UUID。混合器用它区分同一具骨架上的动作。
  const parsed = AnimationClip.parse({ ...clip, uuid: MathUtils.generateUUID() });
  if (!parsed.validate() || !Number.isFinite(parsed.duration) || parsed.duration <= 0 ||
      !Number.isFinite(strideMeters) || strideMeters <= 0 || strideMeters >= 3.5 ||
      parsed.tracks.some(t => !t.values.every(Number.isFinite) || !t.times.every(Number.isFinite))) {
    throw new Error('Invalid CMU ' + clip.name + ' clip');
  }
  return { clip: parsed, strideMeters };
}

let captured;

function matchesRig(clip, original) {
  if (!original) return false;
  const expected = new Map(original.tracks
    .filter(t => t.name.endsWith('.quaternion') || t.name === 'Hips.position')
    .map(t => [t.name, t]));
  return clip.tracks.length === expected.size && clip.tracks.every(t => {
    const target = expected.get(t.name);
    return target && target.ValueTypeName === t.ValueTypeName &&
      target.getValueSize() === t.getValueSize() && expected.delete(t.name);
  });
}

// 先核对两组骨骼，再一次性挂入动作表。混合器里每种步态只运行一个动作。
export function bindCapturedGaits(hero, clips) {
  hero.useCapture = false;
  try {
    captured ??= [parseGait(walking), parseGait(running)];
  } catch (err) {
    console.warn('CMU gait unavailable', err);
    return;
  }
  const [walk, run] = captured;
  if (!matchesRig(walk.clip, clips.Walk) || !matchesRig(run.clip, clips.Run)) return;
  clips.Walk = walk.clip;
  clips.Run = run.clip;
  hero.captureStride = walk.strideMeters;
  hero.captureRunStride = run.strideMeters;
  hero.useCapture = true;
}
