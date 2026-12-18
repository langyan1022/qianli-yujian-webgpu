import * as THREE from 'three/webgpu';
import { loadRealSongHumanPack } from '../instanced-morph-pipeline.js';
import { upgrade, dressForDistance, reach } from './citizen-pose.js';

let requested = false, template;
export function loadBoatman() {
  if (!requested) {
    requested = true;
    const ready = pack => { if (pack?.['song-commoner']) template = pack['song-commoner']; };
    loadRealSongHumanPack({ onBatch: ready }).then(ready);
  }
  return template;
}

// Solve in deck coordinates. The boat can roll, turn and change scale
// without affecting the length of a shin or the distance between hands.
export function bindBoatman(rig, entry, hat) {
  const actor = new THREE.Group();
  actor.name = 'skiff-boatman';
  const person = { actor, key: 'song-commoner', color: rig.oar ? 4 : 2 };
  upgrade(person, entry);
  const { model, rig: { nodes, arms } } = person;
  model.position.set(0, 0, 0);
  actor.add(hat);
  rig.root.add(actor);
  const vec = () => new THREE.Vector3();
  const at = (bone, point) => actor.worldToLocal(bone.getWorldPosition(point));
  const hips = at(nodes.pelvis, vec());
  const feet = ['R', 'L'].map(k => {
    const arm = nodes['thigh' + k], elbow = nodes['calf' + k], wrist = nodes['foot' + k];
    const boot = arm.quaternion.clone().multiply(elbow.quaternion).multiply(wrist.quaternion);
    return { arm, elbow, wrist, boot, knee: true, y: at(wrist, vec()).y };
  });
  // Centres of the metacarpals in song-commoner's local hand coordinates,
  // measured on the high detail skin. Keep the palm in line with the forearm.
  if (rig.hands.length) arms.forEach((limb, i) => {
    const palm = i ? new THREE.Vector3(.0544, .0563, -.057) : new THREE.Vector3(-.0564, .0531, -.0626);
    const rest = limb.wrist.position.clone();
    limb.extension = 1 + palm.length() / rest.length();
    limb.wrist.quaternion.setFromUnitVectors(palm.normalize(), rest.normalize());
  });
  const point = vec(), inv = new THREE.Matrix4();
  const spine = nodes.spine.quaternion.clone(), head = nodes.head.quaternion.clone();
  const pole = !!rig.pole;
  // A seated sculler braces both feet. A punter shifts his weight on
  // every step, keeping the supporting sole on the stationary planks.
  rig.boatman = d2 => {
    dressForDistance(person, d2);
    actor.rotation.y = rig.hips.rotation.y;
    actor.position.copy(rig.hips.position);
    actor.position.y += (pole ? -.074 : rig.oar ? -.047 : -.055) - hips.y;
    nodes.spine.quaternion.copy(spine).multiply(rig.torso.quaternion);
    nodes.head.quaternion.copy(head).multiply(rig.neck.quaternion);
    actor.updateMatrix();
    inv.copy(actor.matrix).invert();
    for (let i = 0; i < 2; i++) {
      const leg = feet[i], sign = i ? 1 : -1;
      point.copy(rig.ankles[i]).applyMatrix4(inv);
      reach(actor, leg, sign, point.x, point.y + leg.y - .075, point.z, 1);
      leg.wrist.quaternion.multiplyQuaternions(leg.arm.quaternion, leg.elbow.quaternion).invert().multiply(leg.boot);
      if (!rig.hands.length) continue;
      const limb = arms[i ? 0 : 1];
      const grip = rig.hands[pole ? i : 1 - i].node;
      at(grip, point);
      reach(actor, limb, sign, point.x, point.y, point.z, 1);
    }
    at(nodes.head, hat.position);
    hat.position.y += .108;
    hat.rotation.x = rig.torso.rotation.x + rig.neck.rotation.x;
    hat.rotation.y = rig.neck.rotation.y;
  };
  return person;
}
