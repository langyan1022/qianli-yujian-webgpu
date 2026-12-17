// Use world displacement, not elapsed animation time. One phase runs
// from footfall to the next footfall of that same foot. Near skeletons
// and distant morphs sample the same cycle, even when a slot is reused.
export function paceWalker(rec,now,stride){
  const dt=now-rec.lastAt;
  const distance=Math.hypot(rec.wx-rec.lastX,rec.wz-rec.lastZ);
  rec.lastX=rec.wx;
  rec.lastZ=rec.wz;
  rec.lastAt=now;
  if(!Number.isFinite(rec.gait))rec.gait=rec.phase/(Math.PI*2);
  // Visibility changes, transfer gates and loading a new district are
  // discontinuities. Only integrate plausible walking displacements.
  if(!(dt>0&&dt<.462&&distance<dt*4.9+.008)){
    rec.metresPerSecond=rec.effort=0;
    return;
  }
  const rate=distance/dt;
  const moving=rate>.025;
  const cycle=(stride||1.24)*rec.sc*rec.dna.heightScale;
  if(moving)rec.gait=(rec.gait+distance/cycle)%1;
  rec.metresPerSecond=moving?rate:0;
  rec.effort+=((moving?1:0)-rec.effort)*(1-Math.exp(-dt*12));
  if(rec.effort<.001)rec.effort=0;
}
