import { MathUtils } from 'three/webgpu';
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

// Front panels of the HD robe. The hem is weighted to the pelvis for
// walking, so the knees can pass through it during a two-legged squat.
// These bind-pose islands include the gold trim but exclude the trousers;
// the same vertex buffer serves all three camera ranges and the shadow.
export function fitKneePanels(mesh){
  const pos=mesh?.geometry?.attributes.position;
  if(mesh?.name!=='Hero_LiXiaoyao'||pos?.count!==292291||pos.isInterleavedBufferAttribute)return;
  const ids=[],rest=[],lift=[];
  const ease=MathUtils.smoothstep;
  const panels=[[226844,227339],[227343,227348],[227350,227403],[227412,227421],
    [227797,227891],[230192,238807],[249193,277348]];
  for(const [lo,hi] of panels)for(let i=lo;i<=hi;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i);
    if(y<=.228||y>=.718||z<=-.04||x>=.275)continue;
    const cloth=ease(z,-.04,.119)*(1-ease(x,.164,.275));
    const peak=ease(y,.228,.372)*(1-ease(y,.408,.718));
    ids.push(i);rest.push(z);lift.push(.145*peak*cloth);
  }
  let last=0;
  return (amount=0)=>{
    if(amount===last)return;
    last=amount;
    for(let j=0;j<ids.length;j++)pos.setZ(ids[j],rest[j]+amount*lift[j]);
    for(const [lo,hi] of panels)pos.addUpdateRange(lo*3,(hi-lo+1)*3);
    pos.needsUpdate=true;
  };
}
