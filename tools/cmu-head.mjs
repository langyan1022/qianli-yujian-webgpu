import { Quaternion } from 'three/webgpu';

const chain = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'];

function mean(rotations) {
  const sum = new Quaternion(0, 0, 0, 0);
  for (const q of rotations) {
    const sign = q.dot(rotations[0]) < 0 ? -1 : 1;
    sum.set(sum.x + sign*q.x, sum.y + sign*q.y, sum.z + sign*q.z, sum.w + sign*q.w);
  }
  return sum.normalize();
}

function sampleChain(tracks, times, reference) {
  const curves = chain.map(name => {
    const track = tracks.find(t => t.name === name + '.quaternion');
    // The wave is an upper-body layer, so use the underlying idle hips.
    if (!track && name === 'Hips' && reference) return null;
    if (!track) throw new Error('Missing posture track ' + name);
    return track.createInterpolant();
  });
  return times.map((time, index) => {
    const pose = {};
    const q = new Quaternion();
    for (const [i, name] of chain.entries()) {
      const rotation = curves[i] ? new Quaternion().fromArray(curves[i].evaluate(time)) : reference[index].Hips;
      q.multiply(rotation).normalize();
      pose[name] = q.clone();
    }
    return pose;
  });
}

// CMU has lowerneck, upperneck and head. The target has only Neck and Head.
// The three source joints can have large opposing rest angles. Recenter the
// two model-space orientations *after* retargeting, then recover local keys.
export function calibrateHead(tracks, original) {
  const neck = tracks.find(t => t.name === 'Neck.quaternion');
  const head = tracks.find(t => t.name === 'Head.quaternion');
  if (!neck || !head || head.times.length < 2 || head.times[0] !== 0 ||
      neck.times.length !== head.times.length || neck.times.some((t, i) => t !== head.times[i])) {
    throw new Error('Expected synchronized Neck and Head keyframes starting at zero');
  }
  const times = Array.from(head.times);
  const begin = original.tracks[0].times[0];
  const reference = sampleChain(original.tracks, times.map(t => begin + (original.duration - begin) * t / times.at(-1)));
  const source = sampleChain(tracks, times, reference);
  // A half-open interval avoids double-counting the end of a gait cycle.
  const average = (poses, name) => mean(poses.slice(0, -1).map(p => p[name]));
  const headFix = average(reference, 'Head').multiply(average(source, 'Head').invert());
  // Keep the original character's gaze. Split the difference in chest lean
  // between the two neck joints instead of forcing all of it into one joint.
  const chestDelta = average(source, 'Spine2').multiply(average(reference, 'Spine2').invert());
  const neckFix = new Quaternion().slerp(chestDelta, .5)
    .multiply(average(reference, 'Neck')).multiply(average(source, 'Neck').invert());
  function write(track, i, parent, child) {
    const q = parent.clone().invert().multiply(child).normalize();
    if (i && q.dot(new Quaternion().fromArray(track.values, (i-1)*4)) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    q.toArray(track.values, i*4);
  }
  source.forEach((pose, i) => {
    // One constant rotation per joint preserves the captured angular changes.
    const upper = pose.Neck.premultiply(neckFix);
    write(neck, i, pose.Spine2, upper);
    write(head, i, upper, pose.Head.premultiply(headFix));
  });
  return { reference: original.name, space: 'model', chestShare: .5 };
}
