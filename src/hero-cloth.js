import { MathUtils, Matrix4, Vector3 } from 'three/webgpu';

// The cape is asymmetrical. Its longest point lies off the central seam,
// so a single ray behind the pelvis misses both the fold and the corners.
export function createHemContact(mesh, bone) {
  if (!bone) return null;
  const id = mesh.skeleton.bones.indexOf(bone);
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  if (id < 0 || !skinIndex || !skinWeight) return null;
  const inverse = new Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[id], mesh.bindMatrix);
  const lower = [], seams = [], joints = new Set(), p = new Vector3();
  for (let i = 0; i < position.count; ++i) {
    if (skinIndex.getX(i) !== id) continue;
    p.fromBufferAttribute(position, i).applyMatrix4(inverse);
    if (p.y <= .164) continue;
    if (skinWeight.getX(i) > .998) lower.push(p.clone());
    else {
      seams.push(i);
      for (let j=0; j<4; j++) {
        if (!skinWeight.getComponent(i,j)) continue;
        const joint=mesh.skeleton.bones[skinIndex.getComponent(i,j)];
        if (joint!==bone) joints.add(joint);
      }
    }
  }
  if (!lower.length && !seams.length) return null;
  const bands = Array.from({length: 14}, () => ({x: 0, y: 0, z: 0, d: 0, weight: 1}));
  const last = new Vector3();
  let lift = 0;
  return (player, slope, dt) => {
    const surface = player.userData.hero.footSurfaceYAt?.sole;
    const patch=player.userData.hero.treadPatch;
    if (last.distanceToSquared(player.position) > 1) lift = 0;
    last.copy(player.position);
    let required = 0;
    if ((slope||patch) && surface) {
      const d = Math.hypot(slope?.x||0,slope?.z||0) || 1;
      const dx=(slope?.x||0)/d, dz=(slope?.z||0)/d;
      bone.updateWorldMatrix(true, false);
      // The uphill edge of each height band reaches the next stone
      // first. Query the terrain once per band, not once per vertex.
      for (const b of bands) { b.d = -Infinity; b.y = Infinity; b.weight = 1; }
      function record(weight) {
        const h = p.y-last.y;
        if (h > .56) return;
        if(patch){
          const top=patch(p.x,p.z);
          if(Math.abs(top-last.y)<.61)required=Math.max(required,(top-p.y+.017)/weight);
        }
        const b=bands[MathUtils.clamp(Math.floor(h*25),0,bands.length-1)];
        const u=p.x*dx+p.z*dz;
        b.y=Math.min(b.y,p.y);
        b.weight=Math.min(b.weight,weight);
        if (u>b.d) { b.x=p.x; b.z=p.z; b.d=u; }
      }
      for (const point of lower) {
        p.copy(point).applyMatrix4(bone.matrixWorld);
        record(1);
      }
      // The fallback costume also weights its lower edge to the legs.
      // Use their post-IK pose and account for the panel's actual share
      // of motion. Cancel the inverse bind applied by getVertexPosition.
      if (seams.length) {
        for (const joint of joints) joint.updateWorldMatrix(true, false);
        inverse.copy(mesh.bindMatrixInverse).invert();
        for (const i of seams) {
          mesh.getVertexPosition(i,p).applyMatrix4(inverse);
          record(skinWeight.getX(i));
        }
      }
      for (const b of bands) {
        if (!Number.isFinite(b.y)) continue;
        const floor=surface(b.x+dx*.019,b.z+dz*.019,last.y,.61);
        if (Math.abs(floor-last.y) < .61) required=Math.max(required,(floor-b.y+.017)/b.weight);
      }
    }
    // Gather the panel vertically in its parent's coordinates. Swinging
    // the hem farther back here can drive it into a wall at a landing.
    // On a steep descent the train may still be resting two risers
    // above the leading foot. Allow the extra fold only on fitted stairs.
    const limit=patch?.298:.235;
    lift=Math.min(limit,Math.max(required,MathUtils.damp(lift,0,12,dt)));
    if (lift < .0003) {lift=0;return;}
    bone.parent.updateWorldMatrix(true,false);
    const m = inverse.copy(bone.parent.matrixWorld).invert().elements;
    bone.position.addScaledVector(p.set(m[4],m[5],m[6]),lift);
  };
}
