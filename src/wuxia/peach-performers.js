import * as T from 'three/webgpu';
import { registerSkinnedShowcaseActor } from '../instanced-morph-pipeline.js';
import { bind, reach } from '../world/citizen-pose.js';
import { musicianPose } from '../world/rural-poses.js';

function practiceSword(wm) {
  const sword = new T.Group();
  sword.name = '落英剑';
  const brass = new T.MeshStandardMaterial({color:0xbd9453, roughness:.39, metalness:.63});
  const wrap = new T.MeshStandardMaterial({color:0x472c26, roughness:.79});
  const part = (geo, mat, z) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.z = z;
    sword.add(mesh);
    return mesh;
  };
  // A raised medial ridge catches the sun as the blade rolls.
  const vertices = [];
  const sections = [[.15,.027,.0075],[.78,.018,.004],[.92,.0005,.0004]];
  const point = ([z,w,h],i) => [Math.cos(i*Math.PI/2)*w, Math.sin(i*Math.PI/2)*h, z];
  for (let j=1;j<sections.length;j++) for (let i=0;i<4;i++) {
    const a = sections[j-1], b = sections[j];
    vertices.push(...point(a,i),...point(a,i+1),...point(b,i),
      ...point(b,i),...point(a,i+1),...point(b,i+1));
  }
  const blade = new T.BufferGeometry();
  blade.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  blade.computeVertexNormals();
  part(blade,wm.steelBlade,0);
  part(new T.CylinderGeometry(.017,.016,.254,12),wrap,.013).rotation.x = Math.PI/2;
  for (const z of [-.109,.117,.144]) part(new T.CylinderGeometry(.022,.024,.02,12),brass,z).rotation.x = Math.PI/2;
  part(new T.SphereGeometry(.038,12,8),brass,.135).scale.set(2.3,.67,.74);
  part(new T.SphereGeometry(.026,10,6),wm.baguaJade,-.124);
  return sword;
}

// A greeting from the shaded side of the landing leaves the fairway free.
export function ferryHost(parent, x, y, z) {
  const host = new T.Group();
  host.position.set(x, y, z);
  host.rotation.y = .458;
  host.name = '桃花渡接引人';
  parent.add(host);
  registerSkinnedShowcaseActor(host, {
    archetype:'song-commoner', role:'villager', seed:10734, robeColor:0x51695f,
    dnaOverrides:{propType:'none', beardStyle:1}, mountRange:77, animRange:93,
    bindPose(model) {
      const rig = bind(model);
      return t => {
        const bow = Math.pow(.5 + .5 * Math.cos(t * .65), 8);
        rig.nodes.spine.rotateX(.216 * bow);
        rig.nodes.head.rotateY(.27 * Math.sin(t * .69) * (1 - bow));
        rig.nodes.head.rotateX(.131 * bow);
        // Keep the hands clasped and let them rise a little during a bow.
        const level = .941 + .14 * bow;
        reach(model, rig.arms[0],  1,  .086, level + .04, .365 + .088 * bow, 1);
        reach(model, rig.arms[1], -1, -.073, level, .331 + .088 * bow, 1);
      };
    },
  });
}
// Apply after the distance-sampled walk. Keep the hand on the hilt even
// when the arm cannot quite reach its target during a turn.
export function swordPractice(wm, host) {
  return model => {
    const sword = practiceSword(wm);
    model.add(sword);
    const rig = bind(model), arm = rig.arms[1];
    const elbow = new T.Vector3(), wrist = new T.Vector3();
    return () => {
      const a = host.userData.form ?? 0;
      const cut = Math.sin(a * 4), lift = Math.cos(a * 2);
      rig.nodes.spine.rotateY(-.19 * cut);
      rig.nodes.head.rotateY(.14 * cut);
      reach(model,arm,-1,-.218 + .176 * cut,1.132 + .225 * lift,.405 - .064 * lift,1);
      reach(model,rig.arms[0],1,.384,1.085 - .176 * lift,.133 - .214 * cut,.81);
      model.worldToLocal(arm.wrist.getWorldPosition(wrist));
      model.worldToLocal(arm.elbow.getWorldPosition(elbow));
      sword.position.copy(wrist).addScaledVector(elbow.sub(wrist).normalize(),-.069);
      sword.rotation.set(-.29 - .78 * lift,.28 + .82 * cut,-.28 + .54 * cut,'YXZ');
    };
  };
}

export function practiceActor(parent, wm, seed, teacher = false) {
  const actor = new T.Group();
  actor.name = teacher ? '听涛箫客' : '落英剑弟子';
  parent.add(actor);
  registerSkinnedShowcaseActor(actor,{
    archetype:teacher ? 'song-scholar' : 'song-scholar-white',
    role:'scholar', seed, robeColor:teacher ? 0x667363 : 0xb5cac1,
    dnaOverrides:{propType:'none', beardStyle:teacher ? 2 : 0},
    followTransform:true, mountRange:105, animRange:121,
    pose:teacher ? 'idle' : 'walk', distanceClock:!teacher,
    bindPose:teacher ? musicianPose(wm.baguaJade) : swordPractice(wm,actor),
  });
  return actor;
}
