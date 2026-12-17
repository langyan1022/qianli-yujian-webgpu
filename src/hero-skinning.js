// The current GLB has a patch on the right belt tied to the forearm. Lifting
// that arm pulls a 2 cm seam open by up to 17 cm. Correct just these influences
// once at load time. Keep the input file, weight sums and alternate rigs intact.
export function repairHeroBelt(mesh) {
  if (mesh?.name !== 'Hero_LiXiaoyao' || !mesh.skeleton) return;
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  if (position.count !== 41603 || !skinIndex || !skinWeight) return;
  const { bones } = mesh.skeleton;
  const spine = bones.findIndex(b => b.name === 'Spine');
  if (spine < 0) return;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (x < -.22 || x > -.14 || y < .97 || y > 1.08 || z < .08 || z > .14) continue;
    for (let k = 0; k < 4; k++) {
      const joint = bones[skinIndex.getComponent(i, k)];
      if (skinWeight.getComponent(i, k) > 0 && (joint?.name === 'RightForeArm' || joint?.name === 'RightArm')) {
        skinIndex.setComponent(i, k, spine);
      }
    }
  }
}
