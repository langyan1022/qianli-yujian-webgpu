// Shared by the scroll's roads, city workshops and passengers in both realms.
import * as THREE from 'three/webgpu';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createSongHumanPBRMaterial } from '../instanced-morph-pipeline.js';
import { skinnedShadow } from './skinned-shadow.js';

const {clamp,lerp}=THREE.MathUtils;
export const palette = [0x457972, 0x95493c, 0x495e76, 0xba7945, 0x85745a, 0x747954];

export function bind(model) {
  const nodes = {};
  model.traverse(b => { if (b.name) nodes[b.name.replace(/[._]/g, '')] = b; });
  const arms = ['L', 'R'].map(key => ({
    arm: nodes['upperarm' + key], elbow: nodes['forearm' + key], wrist: nodes['hand' + key],
  }));
  if (!nodes.spine || !nodes.head || arms.some(a => !a.arm || !a.elbow || !a.wrist)) return null;
  const animated = [nodes.spine, nodes.head, ...arms.flatMap(a => [a.arm, a.elbow, a.wrist])];
  return { nodes, arms, saved: animated.map(b => ({ bone: b, q: b.quaternion.clone() })) };
}

// Two-link reach. The elbow pole stays below and outside the shoulder, including on turns.
const v = () => new THREE.Vector3();
const a = v(), b = v(), c = v(), direction = v(), pole = v(), target = v(), joint = v();
const from = v(), to = v(), q = new THREE.Quaternion(), inv = new THREE.Quaternion();
const scratchPosition = v(), scratchScale = v();
function aim(bone, child, dest, strength) {
  from.setFromMatrixPosition(bone.matrixWorld);
  to.copy(dest).sub(from).normalize();
  c.setFromMatrixPosition(child.matrixWorld).sub(from).normalize();
  bone.parent.matrixWorld.decompose(scratchPosition, inv, scratchScale);
  inv.invert();
  q.setFromUnitVectors(c.applyQuaternion(inv), to.applyQuaternion(inv)).multiply(bone.quaternion);
  bone.quaternion.slerp(q, strength);
}
export function reach(actor, arm, sign, x, y, z, strength) {
  if (strength < .001) return;
  // Updating the wrist also commits its ancestors through the shoulder
  // and the actor. Reuse that one chain for the complete two-link solve.
  arm.wrist.updateWorldMatrix(true, false);
  target.set(x, y, z).applyMatrix4(actor.matrixWorld);
  a.setFromMatrixPosition(arm.arm.matrixWorld);
  b.setFromMatrixPosition(arm.elbow.matrixWorld);
  c.setFromMatrixPosition(arm.wrist.matrixWorld);
  // An oar is grasped in the palm, some distance past the wrist pivot.
  const upper = a.distanceTo(b), lower = b.distanceTo(c) * (arm.extension ?? 1);
  const length = clamp(a.distanceTo(target), Math.abs(upper - lower) + .001, upper + lower - .001);
  direction.copy(target).sub(a).normalize();
  target.copy(a).addScaledVector(direction, length);
  if (arm.knee) pole.set(sign * .093, .06, 1);
  else pole.set(sign * .52, -1, -.34);
  pole.transformDirection(actor.matrixWorld);
  pole.addScaledVector(direction, -pole.dot(direction)).normalize();
  const along = (upper ** 2 - lower ** 2 + length ** 2) / (2 * length);
  joint.copy(a).addScaledVector(direction, along).addScaledVector(pole, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));
  aim(arm.arm, arm.elbow, joint, strength);
  arm.arm.updateWorldMatrix(false, true);
  aim(arm.elbow, arm.wrist, target, strength);
}

export function upgrade(person, entry) {
  const model = clone(entry.sourceScene);
  const rig = bind(model);
  if (!rig) return;
  const mat = createSongHumanPBRMaterial(entry.srcMaterial, {
    clothTintColor: palette[person.color], tintStrength: person.tintStrength??.66, archetypeKey: person.key,
  });
  model.traverse(o => {
    if (!o.isMesh) return;
    o.material = mat;
    o.receiveShadow = true;
    if(o.isSkinnedMesh&&entry.distantGeometry){
      person.costume={mesh:o,near:o.geometry,far:entry.distantGeometry};
      skinnedShadow(o,entry.distantGeometry);
      // One conservative bound for both tiers, including a raised forearm.
      o.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,.866,0),1.714);
      o.frustumCulled=true;
    }else o.frustumCulled=false;
  });
  model.position.y = entry.yOffset || 0;
  const mixer = new THREE.AnimationMixer(model);
  const idle = mixer.clipAction(entry.idleClip).play();
  const walk = mixer.clipAction(entry.walkClip).play();
  if(person.model)person.actor.remove(person.model);
  person.actor.add(model);
  Object.assign(person, { model, rig, mixer, idle, walk });
}

export function dressForDistance(person,d2){
  const costume=person.costume;
  if(!costume)return;
  const {mesh,near,far}=costume;
  if(d2>31*31)mesh.geometry=far;
  else if(d2<27*27)mesh.geometry=near;
}

export function pose(person, time, walk, stride, lean, look, nod, lift, handX, handY, handZ, alternate = 0, free = 0, sip = 0) {
  const { rig, actor, mixer, reply } = person;
  for (const { bone, q } of rig.saved) bone.quaternion.copy(q);
  if (mixer) {
    person.walk.setEffectiveWeight(walk);
    person.idle.setEffectiveWeight(1 - walk);
    person.walk.time = stride * person.walk.getClip().duration;
    person.idle.time = (time + person.color * .43) % person.idle.getClip().duration;
    if(person.advance)person.advance(mixer,0);
    else mixer.update(0);
    for (const snap of rig.saved) snap.q.copy(snap.bone.quaternion);
  } else {
    const gait = Math.sin(stride * 2 * Math.PI) * walk;
    rig.nodes.shoeL.position.z = .22 * gait;
    rig.nodes.shoeR.position.z = -.22 * gait;
    rig.nodes.upperarmL.rotation.x = .28 * gait;
    rig.nodes.upperarmR.rotation.x = -.28 * gait;
  }
  person.seatPose?.();
  rig.nodes.spine.rotateX(lean + .012 * Math.sin(3 * time));
  if (reply) {
    // A nod works with full hands. Ease off while a tea bowl is at the lips.
    const focus = reply.focus * (1 - sip);
    look = lerp(look, reply.turn, focus);
    nod = lerp(nod, reply.nod, focus);
  }
  rig.nodes.head.rotateY(look);
  rig.nodes.head.rotateX(nod);
  for (let k = 0; k < 2; k++) {
    const s = k ? -1 : 1;
    reach(actor, rig.arms[k], s, s * handX, handY + s * alternate, handZ, lift);
  }
  if (reply && free > 0 && reply.raise > 0) {
    const s = reply.hand ? -1 : 1;
    reach(actor, rig.arms[reply.hand], s, s * (.408 + reply.sway), 1.566, .292, reply.raise * free);
  }
}
