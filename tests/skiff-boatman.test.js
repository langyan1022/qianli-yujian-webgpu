import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { BOAT_ACTIONS, createBoat, createBoatMaterials } from '../src/boat.js';
import { bindBoatman } from '../src/world/boatman.js';
import { loadRig } from '../tools/measure-rig.mjs';

const entry = await loadRig('public/assets/humans/song-commoner.glb');
entry.srcMaterial = entry.sourceScene.getObjectByProperty('isSkinnedMesh', true).material;
const materials = createBoatMaterials();

for (const action of BOAT_ACTIONS) test('舟子 · ' + action + ' 时手掌随杆，鞋底随船', () => {
  const boat = createBoat(materials, { action });
  const { rig, animate } = boat.userData;
  rig.root.traverse(o => {
    if (o.isMesh) assert.ok(o.parent === rig.pole || o.parent === rig.oar, '旧人体仍在船上');
  });
  const person = bindBoatman(rig, entry, new THREE.Group());
  const actor = person.model.getObjectByProperty('isSkinnedMesh', true);
  const joints = person.rig.nodes, p = new THREE.Vector3(), grip = new THREE.Vector3();
  const soles = [[], []], { position } = actor.geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < .036) soles[position.getX(i) > 0 ? 1 : 0].push(i);
  }
  boat.position.set(10420, .25, 210);
  boat.userData.speed = 1.25;
  for (let i = 0; i < 200; i++) {
    boat.rotation.set(.06 * Math.cos(i * .23), i * .051, .03);
    boat.scale.setScalar(.95 + .17 * Math.cos(i * .031));
    boat.userData.travel = i / 33;
    boat.updateMatrixWorld(true);
    animate(i / 30);
    boat.updateMatrixWorld(true);
    actor.skeleton.update();
    for (const [side, sole] of soles.entries()) {
      let y = Infinity;
      for (const k of sole) {
        actor.applyBoneTransform(k, p.fromBufferAttribute(position, k)).applyMatrix4(actor.matrixWorld);
        y = Math.min(y, rig.root.worldToLocal(p).y);
      }
      const target = rig.ankles[side];
      assert.ok(Math.abs(y - (target.y - .075)) < .004, '鞋底偏离甲板');
      rig.root.worldToLocal(joints[side ? 'footL' : 'footR'].getWorldPosition(p));
      assert.ok(Math.hypot(p.x - target.x, p.z - target.z) < .002, '脚部滑动');
      if (!rig.hands.length) continue;
      const hand = joints[side ? 'handL' : 'handR'];
      hand.localToWorld(side ? p.set(-.0564, .0531, -.0626) : p.set(.0544, .0563, -.057));
      rig.hands[rig.pole ? side : 1 - side].node.getWorldPosition(grip);
      assert.ok(p.distanceTo(grip) < .012, '手掌偏离握点');
    }
  }
});
