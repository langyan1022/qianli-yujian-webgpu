// AnimationMixer may skip a property when the next two samples are equal.
// Restore the last unmodified local transforms before advancing the mixer,
// so a procedural gesture cannot become part of the next idle keyframe.
export function captureClipPose(bones) {
  const list=Object.values(bones);
  const pose=new Float64Array(list.length*10);
  let recorded=false;
  return function advance(mixer,dt) {
    if(recorded) for(let i=0;i<list.length;i++){
      const b=list[i], k=i*10;
      b.position.fromArray(pose,k);
      b.quaternion.fromArray(pose,k+3);
      b.scale.fromArray(pose,k+7);
    }
    mixer.update(dt);
    for(let i=0;i<list.length;i++){
      const b=list[i], k=i*10;
      b.position.toArray(pose,k);
      b.quaternion.toArray(pose,k+3);
      b.scale.toArray(pose,k+7);
    }
    recorded=true;
  };
}
