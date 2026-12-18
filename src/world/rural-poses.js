// Secondary actors with two-handed props. Attach gear only when the
// character mounts, so an unloaded model never leaves a floating prop.
import * as T from 'three/webgpu';
import { bind, reach } from './citizen-pose.js';
import { fitLegs } from './saddle-rider.js';

const local = (root, joint, dest) => root.worldToLocal(joint.getWorldPosition(dest));
const brass = new T.MeshStandardMaterial({color:0xb68843,roughness:.43,metalness:.56});
const bamboo = new T.MeshStandardMaterial({color:0x706236,roughness:.65});

function fluteRig(model, rig, small, jade) {
  const scale = small ? .72 : 1;
  const instrument = new T.Group();
  instrument.name = '横笛';
  function tube(x, r, length, material) {
    const mesh = new T.Mesh(new T.CylinderGeometry(r, r, length, 12), material);
    mesh.rotation.z = Math.PI / 2;
    mesh.position.x = x;
    instrument.add(mesh);
  }
  tube(.114, .013, .593, jade ?? bamboo);
  for (const x of [-.172,-.152,.034,.373,.398]) tube(x,.014,x===.398?.018:.005,brass);
  const knot = new T.Mesh(new T.CylinderGeometry(.005,.014,.103,8),
    new T.MeshStandardMaterial({color:0xa03226,roughness:.76}));
  knot.position.set(.379,-.06,0);
  instrument.add(knot);
  instrument.scale.setScalar(scale);
  model.add(instrument);
  const mouth = new T.Vector3();
  return t => {
    const breath = Math.sin(t * 1.66);
    rig.nodes.head.rotateZ(.02 * breath);
    local(model, rig.nodes.head, mouth);
    mouth.z += small ? .113 : .131;
    mouth.y += small ? .015 : .022;
    instrument.position.copy(mouth);
    instrument.rotation.z = -.093 + .047 * breath;
    knot.rotation.z = -instrument.rotation.z + Math.sin(t * 2.4) * .12;
    for (let i=0;i<2;i++) {
      const x = (i ? -.135 : .245) * scale;
      reach(model, rig.arms[i], i ? -1 : 1, mouth.x + x, mouth.y + x * Math.sin(instrument.rotation.z) - .052 * scale,
        mouth.z + .036 * scale, 1);
    }
  };
}

export const musicianPose = jade => model => fluteRig(model, bind(model), false, jade);

export function shepherdPose(mode, tether) {
  return (model, anchor) => {
    anchor.add(tether);
    const rig = bind(model);
    const ride = mode !== 'tendingGrazing';
    const seat = ride ? fitLegs({rig, actor:model, sideSaddle:true}, false) : null;
    if (seat) {
      model.position.set(.085, 1.487 - seat.rise, -.112);
      model.rotation.y = Math.PI * .5;
    } else {
      model.position.set(.78,0,1.62);
      model.rotation.y = -2.35;
    }
    const play = mode === 'ridingFlute' ? fluteRig(model, rig, true) : null;
    const point = new T.Vector3();
    return t => {
      seat?.apply();
      const turn = .095 * Math.sin(t * .74);
      rig.nodes.head.rotateY(turn);
      if (play) {
        play(t);
      } else if (seat) {
        reach(model, rig.arms[0], 1, .34, 1.12 + turn, .373, .96);
        reach(model, rig.arms[1], -1, -.183, .642, .273, 1);
      } else {
        point.set(.64,.73,1.46);
        model.worldToLocal(anchor.localToWorld(point));
        reach(model, rig.arms[0], 1, point.x, point.y, point.z, 1);
      }
    };
  };
}

export function anglerPose(gear, hat, height, grip) {
  return (model, anchor) => {
    anchor.add(gear);
    const rig = bind(model);
    const seat = fitLegs({rig, actor:model}, true, false, height);
    model.position.y = height + .15 - seat.rise;
    if (hat) anchor.add(hat);
    return t => {
      seat.apply();
      rig.nodes.spine.rotateX(.13 + .021 * Math.sin(t * 1.63));
      rig.nodes.head.rotateY(.09 * Math.sin(t * .57));
      rig.nodes.head.rotateX(.12);
      if (hat) {
        local(anchor, rig.nodes.head, hat.position);
        hat.position.y += .14;
        hat.rotation.x = .085;
      }
      const y = grip - model.position.y;
      reach(model, rig.arms[0], 1, .042, y+.035, .405, 1);
      reach(model, rig.arms[1], -1, -.052, y-.015, .282, 1);
    };
  };
}
