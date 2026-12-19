import * as THREE from 'three/webgpu';
import { createSlopeFooting } from './hero-footing.js';
import { createHemContact } from './hero-cloth.js';
import { updateGreeting } from './hero-gesture.js';
import { fitKneePanels, repairHeroBelt } from './hero-skinning.js';
import { repairHeroHead } from './hero-head.js';
import {heroPosture,meetLips} from './affection-pose.js';
import { embraceArms,joinHands,poseLeisure,wrapArms } from './hero-leisure.js';
import { attachEyelids } from './hero-eyelids.js';
import { sharedGlance } from './shared-flight.js';

const { clamp, damp } = THREE.MathUtils;

// 仅在模型载入时从整只靴子的刚性蒙皮顶点采样支撑点。避免逐帧遍历蒙皮或用踝关节代替鞋底。
// Bevels along the heel can meet a stair riser above the usual contact
// points. Keep a small convex envelope of the entire rigid boot, in bone
// space, so the whole shoe can be tested without skinning it again.
function shoeEnvelope(vertices) {
  const support = new Set();
  for(let i=0;i<144;i++) {
    const t=i*2.399963229729;
    const y=(i+.5)/72-1, r=Math.sqrt(1-y*y);
    const vx=r*Math.cos(t), vz=r*Math.sin(t);
    let high=-Infinity, index=0;
    for(let j=0;j<vertices.length;j++) {
      const p=vertices[j], score=p.x*vx+p.y*y+p.z*vz;
      if(score>high){high=score;index=j;}
    }
    if(vertices.length)support.add(vertices[index]);
  }
  return [...support];
}

function sampleSole(mesh, joint) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  if (!skinIndex || !skinWeight) return {points:[],hull:[]};
  const toBone = new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[joint], mesh.bindMatrix);
  const point = new THREE.Vector3(), vertices = [];
  const directions = [];
  for (const lateral of [-0.25, 0, 0.25]) {
    for (const pitch of [-1.15, -0.7, -0.35, -0.1, 0, 0.1, 0.35, 0.7, 1.15]) {
      directions.push({ dir: new THREE.Vector3(lateral, -Math.cos(pitch), Math.sin(pitch)), score: -Infinity, p: new THREE.Vector3() });
    }
  }
  for (let i = 0; i < position.count; ++i) {
    if (skinIndex.getX(i) !== joint || skinWeight.getX(i) < 0.999) continue;
    point.fromBufferAttribute(position, i);
    vertices.push(point.clone().applyMatrix4(toBone));
    for (const sample of directions) {
      const score = point.dot(sample.dir);
      if (score > sample.score) {
        sample.score = score;
        sample.p.copy(point);
      }
    }
  }
  const points = directions.filter(d => Number.isFinite(d.score)).map(d => d.p.applyMatrix4(toBone));
  const soleNormal = new THREE.Vector3(0,1,0).transformDirection(toBone);
  const bootFrame = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(toBone)).invert();
  return {points, hull:shoeEnvelope(vertices), rigid:vertices, soleNormal, bootFrame};
}

export function createHeroMotion(mesh,idle,eyeMaterials) {
  if (!mesh?.skeleton) return null;
  repairHeroBelt(mesh);
  const foldPanels=fitKneePanels(mesh);
  repairHeroHead(mesh);
  const eyes=attachEyelids(mesh,eyeMaterials);
  const joints = {};
  const soles = [];
  const { bones, boneInverses } = mesh.skeleton;
  const delta = new THREE.Quaternion();
  const rotation = new THREE.Euler();
  const toPlayer = new THREE.Matrix4();
  const footMatrix = new THREE.Matrix4();

  for (const [index, bone] of bones.entries()) {
    const local = new THREE.Quaternion().setFromRotationMatrix(boneInverses[index]).normalize();
    joints[bone.name] = { bone, local, inverse: local.clone().invert(), sampled: bone.quaternion.clone() };
    if (/^(Left|Right)Foot$/.test(bone.name)) {
      soles.push({ bone, ...sampleSole(mesh, index) });
    }
  }
  const all = Object.values(joints);
  for (const track of idle?.tracks ?? []) {
    const [name,property]=track.name.split('.');
    if (property==='quaternion' && joints[name]) {
      joints[name].relaxed=new THREE.Quaternion().fromArray(track.values).normalize();
    }
  }
  function relax(name,weight) {
    const joint=joints[name];
    if (joint?.relaxed && weight>0) joint.bone.quaternion.slerp(joint.relaxed,weight);
  }
  // Let the rear panels hang when there is no room for the cloth to
  // stream behind the rider. Front and side contacts shorten only the
  // affected stride or arm arc, without moving the root or camera.
  const edge = new THREE.Vector3();
  function fitPose(room,player,yaw) {
    if (!room) return;
    const {ahead,behind,left,right}=room;
    const ease=THREE.MathUtils.smoothstep;
    const tuck=1-ease(behind,.351,1.262);
    const forward=1-ease(ahead,.337,.821);
    const stride=Math.max(forward,1-ease(behind,.361,.821));
    for (const name of ['CloakUpper','CloakMid','CloakLower']) relax(name,tuck);
    if (tuck && hem) {
      // The bottom seam sits 42 cm down the final panel. Read its posed
      // position after blending: leaning into a jump moves all three hinges.
      hem.localToWorld(edge.set(0,.421,0)).sub(player.position);
      const reach=edge.z*Math.cos(yaw)-edge.x*Math.sin(yaw);
      const turn=clamp(reach+.092-behind,0,.48);
      rotate('CloakUpper',-.61*turn);
      rotate('CloakMid',-.434*turn);
      rotate('CloakLower',-.39*turn);
    }
    for (const side of ['Left','Right']) {
      const arm=Math.max(forward,1-ease(side==='Right'?right:left,.396,.724));
      relax(side+'UpLeg',stride*.67);
      relax(side+'Leg',stride*.71);
      relax(side+'Foot',stride*.71);
      relax(side+'Arm',arm*.883);
      if(arm>0)rotate(side+'Arm',.053*arm,0,side==='Right'?.071*arm:-.071*arm);
      relax(side+'ForeArm',arm*.84);
    }
  }
  const alignSlope = createSlopeFooting(soles);
  const hem=joints.CloakLower?.bone;
  const gatherHem=createHemContact(mesh,hem);
  const untucked=hem?.position.clone();
  function rotate(name, x, y = 0, z = 0) {
    const j = joints[name];
    if (!j) return;
    // 以绑定姿态的模型轴表达增量，保留原动作的呼吸和披风轨迹。
    delta.setFromEuler(rotation.set(x, y, z)).premultiply(j.local).multiply(j.inverse);
    j.bone.quaternion.multiply(delta);
  }

  function settleFeet(player, run, dt, squat=0) {
    if (soles.length !== 2) return;
    player.updateWorldMatrix(true, false);
    toPlayer.copy(player.matrixWorld).invert();
    let low = Infinity;
    for (const { bone, points } of soles) {
      bone.updateWorldMatrix(true, false);
      const e = footMatrix.multiplyMatrices(toPlayer, bone.matrixWorld).elements;
      for (const p of points) low = Math.min(low, e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]);
    }
    if (!Number.isFinite(low)) return;
    // 走路保留一只脚接地，跑步允许腾空。限制校正量以免起落瞬间身体被拉扯。
    const correction = low > 0 ? -low * (1 - run) : -low;
    player.userData.hero.glbHolder.position.y = clamp(correction, -0.055-.224*squat, 0.08);
    const stairs=alignSlope?.(player, player.userData.hero,dt);
    gatherHem?.(player,stairs,dt);
  }

  let lastYaw, lastSpeed, lastMode, turn = 0, lean = 0, landing = 0, wasAirborne = false;
  let pivotPhase = 0;
  function restore() {
    // Mixer 可能跳过相同的关键帧。先撤销上一帧的增量，防止暂停或静止时逐帧累加。
    for (const j of all){
      j.bone.quaternion.copy(j.sampled);
      if(j.shifted){j.bone.position.copy(j.unshifted);j.shifted=false;}
    }
    if(hem)hem.position.copy(untucked);
  }
  function pose(player, dt, p, mode, airborne, onWater) {
    for (const j of all) j.sampled.copy(j.bone.quaternion);
    if(hem)untucked.copy(hem.position);
    const speed = Math.abs(p.speed || 0);
    const yaw = p.yaw || 0;
    const walk = mode === 'walk';
    const companion=player.userData.hero.companion;
    const pair=walk&&!airborne&&!onWater&&companion?.affection;
    foldPanels?.(pair?.bend);
    updateGreeting(player.userData.hero, dt, !pair && walk && !airborne && !onWater && speed < .12 && !p.leisure);
    if (mode !== lastMode) {
      lastMode = mode;
      lastYaw = yaw;
      lastSpeed = speed;
      turn = lean = landing = pivotPhase = 0;
      wasAirborne = false;
    }
    if (dt > 0) {
      const dy = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw));
      turn = damp(turn, clamp(dy / (dt * 2), -1, 1), 9, dt);
      if (walk && !airborne && !onWater && speed < .55) {
        pivotPhase = (pivotPhase + Math.abs(dy) * 4.6) % (2 * Math.PI);
      }
      const accel = clamp((speed - lastSpeed) / (walk ? 4 : 20), -1, 1);
      lean = clamp(lean * Math.exp(-dt * 6) + accel, -1, 1);
      landing = wasAirborne && !airborne ? 1 : landing * Math.exp(-dt * 10);
      lastSpeed = speed;
      lastYaw = yaw;
      wasAirborne = airborne;
    }

    eyes?.update(dt,turn,walk?pair?.lids??p.leisure?.lids:0);
    if((walk && p.leisure)||(mode==='boat'&&companion?.riding)){
      poseLeisure(player,joints,rotate,walk?p.leisure:companion.boat);
      return;
    }
    if (walk && !airborne && !onWater && speed < .55) {
      // 原地转身交替提脚换重心，起步后交还给步态片段。
      const lift = Math.sin(pivotPhase) * Math.abs(turn) * (1 - THREE.MathUtils.smoothstep(speed, .04, .55));
      const side = lift * turn > 0 ? 'Right' : 'Left';
      const step = Math.abs(lift);
      rotate(side + 'UpLeg', -.32 * step, -.16 * turn * step);
      rotate(side + 'Leg', .63 * step);
      rotate(side + 'Foot', -.29 * step);
      rotate('Hips', 0, .075 * turn * step, -.035 * lift);
    }
    if(pair){
      heroPosture(pair,rotate);
      settleFeet(player,player.userData.hero.glbClipWeights.Run,dt,pair.bend);
      meetLips(player,joints,pair);
      if(companion.hand?.weight)joinHands(player,joints,companion.hand);
      embraceArms(player,joints,pair);
      return;
    }
    if (mode === 'carriage') {
      // 膝弯与座高配合，双臂向前搭在膝上。肩、颈继续播放待机动作。
      for (const side of ['Left', 'Right']) {
        const sign = side === 'Left' ? 1 : -1;
        rotate(side + 'UpLeg', -1.65);
        rotate(side + 'Leg', 1.192);
        rotate(side + 'Foot', .458);
        rotate(side + 'Arm', -0.25, 0, -sign * 0.26);
        rotate(side + 'ForeArm', -0.53, -sign * 0.26);
      }
      // The bench ends 34 cm behind the rider. Gather the hanging
      // section at the cushion and fold its hem forward under the lap.
      rotate('CloakUpper', .052-lean*.096);
      rotate('CloakMid', -.004);
      if(hem)hem.position.multiplyScalar(.65);
      rotate('CloakLower', -1.98);
    }
    // 视线先于肩膀转向。加速压低上身，刹停后回正，落地时收腹缓冲。
    const paired = mode==='flight' && companion?.embrace;
    const bow = paired ? 0 : lean * 0.09 + landing * 0.15;
    // GLB 朝 +Z，控制器朝 -Z，向右观察对应负的模型 Y 轴角度。
    if(!paired){
      rotate('Spine', bow, -turn * 0.08, turn * 0.055);
      rotate('Spine2', bow * 0.55, -turn * 0.07, turn * 0.04);
    }
    if(!paired)rotate('Head', -bow * 0.75, -turn * 0.25, -turn * 0.055);
    if (mode === 'flight' && player.userData.hero.rider) {
      const hero = player.userData.hero;
      if(paired){
        hero.rider.rotation.x=0;
        hero.glbHolder.rotation.y=.042;
        rotate('Spine',.021,0,-.049);
        rotate('Spine2',-.006,0,-.054);
        rotate('Neck',.046,-.076,-.235);
        const glance=sharedGlance(paired,.374);
        rotate('Head',.059+.108*glance,-.063-.161*glance-.097*turn,.213+.037*glance);
        rotate('LeftShoulder',0,-.555,.171);
        rotate('RightShoulder',0,.534,-.154);
      }else rotate('Spine2', 0, 0, -.128 * (hero.bank || 0));
      alignSlope?.(player, hero, dt, true);
      if(paired)wrapArms(player,joints,paired);
    }
    if (walk && !onWater) fitPose(player.userData.hero.walkSpace,player,yaw);
    if (walk && !airborne && !onWater) settleFeet(player, player.userData.hero.glbClipWeights.Run, dt);
    if(walk&&!airborne&&!onWater)joinHands(player,joints,companion?.hand);
  }
  return { restore, pose, soles, eyes };
}
