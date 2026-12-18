import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createHero, updateHero } from '../src/hero.js';
import { createXianxiaTouringController } from '../src/xianxia-touring-modes.js';
import { createBianliangGroundAt } from '../src/bianliang-terrain-water.js';
import { Simulation } from '../src/simulation.js';
import {buildSongSteppedApproach} from '../src/song-architecture-kit.js';
import {sampleWalkableArchitectureY,treadPatchAt,resetStairAuditLog} from '../src/walkable-surfaces.js';

async function loadHero(t, hd = false, capture = true) {
  // 使用发布版模型和动画，Node 中只略过纹理解码与网络请求。
  const filename = hd ? 'hero-lixiaoyao-hd.glb' : 'hero-lixiaoyao.glb';
  const data = readFileSync(new URL('../public/assets/' + filename, import.meta.url));
  const loader = new GLTFLoader().register(() => ({
    name: 'headless-material',
    loadMaterial: async () => new THREE.MeshStandardMaterial(),
  }));
  const model = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '');
  const mock = t.mock.method(GLTFLoader.prototype, 'load', (url, ready) => ready(model));
  // 模拟含独立道具骨的换装模型，只要奔跑骨架不同，两组都应回退。
  if (!capture) {
    const extra = new THREE.Object3D();
    extra.name = 'AdditionalGrip';
    model.scene.add(extra);
    model.animations.find(a => a.name === 'Run').tracks.push(
      new THREE.QuaternionKeyframeTrack('AdditionalGrip.quaternion', [0], [0,0,0,1]));
  }
  const previous = globalThis.window;
  try {
    globalThis.window = { location: { search: '' } };
    const actor = createHero();
    assert.ok(await actor.userData.hero.glbReadyPromise);
    assert.equal(actor.userData.hero.useCapture, capture === true);
    return actor;
  } finally {
    mock.mock.restore();
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
}

test('牵手时掌心跟随握点，前臂分担转动，不把腕部蒙皮扭进手掌',async t=>{
  const actor=await loadHero(t,true);
  const hand={x:.752*.496,y:.959,z:-.122,weight:1};
  const hero=actor.userData.hero;
  hero.companion={hand};
  const {bones,boneInverses}=hero.glbSkin.skeleton;
  const wrist=bones.find(b=>b.name==='RightHand');
  const bind=bone=>new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().extractRotation(boneInverses[bones.indexOf(bone)]));
  const neutral=bind(wrist.parent).multiply(bind(wrist).invert());
  const player={yaw:.43,speed:0,velocity:[0,0,0]};
  actor.rotation.y=-player.yaw;
  actor.position.set(618,22,-373);
  const target=new THREE.Vector3(),actual=new THREE.Vector3();
  let dev=0,bend=0,tick=0;
  for(const speed of [0,1.62,4.4,0]){
    player.speed=speed;
    player.velocity=[speed*Math.sin(player.yaw),0,-speed*Math.cos(player.yaw)];
    for(let i=0;i<90;i++){
      const sway=.027*Math.sin(2*Math.PI*i/36);
      hand.y=.959+sway*.419;
      hand.z=-.122+sway;
      updateHero(actor,1/60,++tick/60,{player,touringMode:'walk'});
      target.set(hand.x-.052,hand.y-.011,hand.z+.033);
      wrist.getWorldPosition(actual);
      dev=Math.max(dev,actor.worldToLocal(actual).distanceTo(target));
      bend=Math.max(bend,wrist.quaternion.angleTo(neutral));
    }
  }
  t.diagnostic('牵手腕部最大偏差 '+(dev*1000).toFixed(2)+' mm，最大弯折 '+(bend*180/Math.PI).toFixed(1)+'°');
  assert.ok(dev<.005);
  assert.ok(bend<Math.PI/3);
});

test('高精模型奔跑骨架不符时两组动作一起回退', async t => {
  const actor = await loadHero(t, true, false);
  const hero = actor.userData.hero;
  for (const k of ['Walk', 'Run']) assert.equal(hero.glbActions[k].getClip().name, k);
  assert.ok(!hero.captureStride && !hero.captureRunStride);
});

for (const capture of [false, true]) test((capture ? 'CMU' : '骨架不符回退') + '坡地双腿接地仅改变步行状态下的模型姿态', async t => {
  const actor = await loadHero(t, false, capture), hero = actor.userData.hero;
  const mesh = actor.getObjectByProperty('isSkinnedMesh', true);
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const boots = ['LeftFoot', 'RightFoot'].map(name => {
    const joint = mesh.skeleton.bones.findIndex(b => b.name === name);
    const indices = [];
    for (let i = 0; i < position.count; ++i) {
      if (skinIndex.getX(i) === joint && skinWeight.getX(i) > .999) indices.push(i);
    }
    assert.ok(indices.length > 100);
    return indices;
  });
  const v = new THREE.Vector3();
  let surface = () => 1;
  const player = { position: [0, 1, 0], velocity: [0, 0, 0], speed: 0, yaw: 0, pitch: 0, bank: 0 };
  const controller = createXianxiaTouringController({
    scene: new THREE.Scene(), sim: { state: { player } }, heroPlayer: actor,
    surfaceYAt: (x,z) => surface(x,z), isWaterAt: () => false, waterYAt: () => -20,
  });
  assert.ok(controller.setMode('walk', { silent: true }));
  assert.equal(typeof hero.footSurfaceYAt, 'function');
  const dt = 1 / 60;
  let time = 0;
  function tick(input, frames = 1) {
    for (let i = 0; i < frames; ++i) {
      time += dt;
      controller.update(dt, time, input);
      controller.applyHeroPose();
      const before = actor.position.clone();
      updateHero(actor, dt, time, { player, touringMode: controller.mode });
      assert.deepEqual(actor.position, before);
      actor.updateMatrixWorld(true);
    }
  }
  function gaps() {
    return boots.map(indices => {
      let low = Infinity;
      for (const i of indices) {
        const p = mesh.localToWorld(mesh.getVertexPosition(i, v));
        low = Math.min(low, p.y - surface(p.x, p.z));
      }
      return low;
    });
  }

  tick({}, 80);
  // 冻结同一帧比较骨骼。台阶、断崖、无效数据都应退回平地姿势。
  const terrainSampler = hero.footSurfaceYAt;
  function fixedPose(sample) {
    hero.footSurfaceYAt = sample;
    hero.glbHolder.position.y = 0;
    hero.motion.restore();
    hero.motion.pose(actor, 0, player, 'walk', false, false);
    return [hero.glbHolder.position.y, ...mesh.skeleton.bones.flatMap(b => b.quaternion.toArray())];
  }
  const baseline = fixedPose(null);
  assert.deepEqual(fixedPose(() => 1), baseline);
  assert.deepEqual(fixedPose((x,z) => x + z > .1 ? 1.12 : 1), baseline);
  assert.deepEqual(fixedPose(x => x > .1 ? -3 : 1), baseline);
  assert.deepEqual(fixedPose(() => NaN), baseline);
  hero.footSurfaceYAt = terrainSampler;
  surface = x => 1 + .20 * x;
  tick({}, 15);
  const idle = gaps();
  assert.ok(idle.every(y => Math.abs(y) < .008), '横坡待机 ' + idle);
  let worst = 0, highest = 0;
  const knee = mesh.skeleton.getBoneByName('LeftLeg');
  const previous = knee.quaternion.clone();
  let maxKneeStep = 0;
  for (const [sx, sz, input] of [
    [.16, -.14, { turn: 1 }],
    [0, -.20, { forward: 1 }],
    [0, .20, { forward: 1 }],
    [0, -.20, { forward: 1, boost: true }],
    [0, .20, { forward: 1, boost: true }],
  ]) {
    player.yaw = 0;
    const [x0,y0,z0] = player.position;
    surface = (x,z) => y0 + sx * (x - x0) + sz * (z - z0);
    tick(input, 65);
    let inFlight = 0;
    previous.copy(knee.quaternion);
    for (let i = 0; i < 64; i++) {
      tick(input);
      const low = Math.min(...gaps());
      worst = Math.min(worst, low);
      if (!input.boost) highest = Math.max(highest, low);
      if (low > .03) inFlight++;
      maxKneeStep = Math.max(maxKneeStep, previous.angleTo(knee.quaternion));
      previous.copy(knee.quaternion);
    }
    if (input.boost) assert.ok(inFlight > 3 && inFlight < 60);
  }
  t.diagnostic('坡地 320 帧，最深穿地 ' + (-worst*1000).toFixed(1) + ' mm，走转最高离地 ' +
    (highest*1000).toFixed(1) + ' mm，相邻膝关节最大角差 ' + THREE.MathUtils.radToDeg(maxKneeStep).toFixed(1) + '°');
  assert.ok(worst > -.009 && highest < .009 && maxKneeStep < .55);

  // 直接采样汴梁郊外高度网格，不加载建筑和渲染器。
  const terrain = createBianliangGroundAt();
  surface = terrain.meshGroundAt;
  player.position = [2002, surface(2002, 2002), 2002];
  tick({}, 60);
  assert.ok(gaps().every(y => Math.abs(y) < .011));

  // 跳跃、御剑、踏水均不调用地形查询。
  let query = 0;
  hero.footSurfaceYAt = () => { ++query; return NaN; };
  for (const mode of ['flight', 'walk', 'water']) {
    player.walkAirborne = mode === 'walk';
    time += dt;
    updateHero(actor, dt, time, { player, touringMode: mode === 'flight' ? 'flight' : 'walk', waterWalking: mode === 'water' });
  }
  assert.equal(query, 0);
  tick({}, 60);
  assert.ok(query > 0 && mesh.skeleton.bones.every(b => b.quaternion.toArray().every(Number.isFinite)));
});

for (const capture of [false, true])
for(const hd of [true,false])test((capture ? 'CMU' : '骨架不符回退')+(hd?'高精':'回退')+'主角跨斜向石阶、田埂、鱼塘踏板和丹陛接缝，鞋跟、鞋头与披风下摆均不穿过踏面', async t=>{
  const actor=await loadHero(t,hd,capture), hero=actor.userData.hero, mesh=hero.glbSkin;
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
  const bootJoints=new Set(['LeftFoot','RightFoot'].map(n=>mesh.skeleton.bones.findIndex(b=>b.name===n)));
  const capeJoint=mesh.skeleton.bones.findIndex(b=>b.name==='CloakLower');
  const ids=[],hem=[];
  for(let i=0;i<position.count;i++){
    if(bootJoints.has(skinIndex.getX(i))&&skinWeight.getX(i)>.999)ids.push(i);
    if(skinIndex.getX(i)===capeJoint)hem.push(i);
  }
  assert.ok(ids.length>1000 && hem.length>1000);
  const axis=.533,c=Math.cos(axis),s=Math.sin(axis);
  const at=(x,z)=>x*s-z*c;
  // A measured section of the Qingxi dyke at x=419.22, in mm at 55 mm
  // intervals. It is steeper than the planar gait and has no risers.
  const heights=[0,0,0,2,44,89,126,164,202,240,278,316,354,371,376,380,385,
    389,386,381,377,372,365,349,333,317,280,224,217];
  function bank(t){
    const u=THREE.MathUtils.clamp(t/.055,0,heights.length-1);
    const i=Math.min(heights.length-2,Math.floor(u));
    return THREE.MathUtils.lerp(heights[i],heights[i+1],u-i)/1000;
  }
  const steps=t=>.147*THREE.MathUtils.clamp(Math.ceil(t/.354),0,6);
  const landing=t=>t<.81?0:t<1.369?.164:.328;
  resetStairAuditLog();
  t.after(resetStairAuditLog);
  // Full-size replica of the two surfaces outside the Liyuan hall.
  // Walk on both edges of the joint, in both directions.
  buildSongSteppedApproach(new THREE.Group(),{
    zStart:0,yStart:5,zEnd:5.2,yEnd:2.86,width:9.4,withSpiritWay:true,followTreads:true,
  });
  const hall=(x,z)=>z<=0?5:Math.max(2.86,sampleWalkableArchitectureY(x,z));
  let track=steps;
  const floor=(x,z)=>track===hall?hall(x,z):2+track(at(x,z));
  const player={position:[0,2,0],velocity:[0,0,0],speed:0,yaw:0,pitch:0,bank:0};
  const controller=createXianxiaTouringController({
    scene:new THREE.Scene(),sim:{state:{player}},heroPlayer:actor,
    surfaceYAt:floor, isWaterAt:()=>false,waterYAt:()=>-20,
    treadPatchAt:(x,y,z)=>track===hall?treadPatchAt(x,y,z):null,
  });
  assert.ok(controller.setMode('walk',{silent:true}));
  let time=0,min=Infinity,gap=Infinity,hover=0,frames=0;
  const v=new THREE.Vector3();
  function advance(dt,input){
    controller.update(dt,time+=dt,input);
    controller.applyHeroPose();
    const y=actor.position.y;
    updateHero(actor,dt,time,{player,touringMode:controller.mode});
    assert.equal(actor.position.y,y);
    actor.updateMatrixWorld(true);
  }
  for(const [profile,offset] of [[steps],[bank],[landing],[hall,1.37],[hall,-1.5]])
  for(const dir of [-1,1])for(const boost of [true,false])for(const hz of (profile===steps?[60,30,16]:[30])){
    track=profile;
    const north=dir>0;
    const start=profile===hall?(north?6.48:-1.28):(north?-1.05:6*.354+1.05);
    player.yaw=(north?0:Math.PI)+(profile===hall?0:axis+(hz<60?.42:0));
    const x=profile===hall?offset:s*start,z=profile===hall?start:-c*start;
    player.position=[x,floor(x,z),z];
    player.velocity=[0,0,0];player.speed=0;
    for(let i=0;i<42;i++)advance(1/60,{});
    for(let i=0;i<(profile===hall?6:3.3)*hz;i++){
      advance(1/hz,{forward:1,boost});
      assert.ok(!player.walkAirborne);
      let foot=Infinity;
      for(const index of ids){
        mesh.getVertexPosition(index,v).applyMatrix4(mesh.matrixWorld);
        foot=Math.min(foot,v.y-floor(v.x,v.z));
      }
      for(const index of hem){
        mesh.getVertexPosition(index,v).applyMatrix4(mesh.matrixWorld);
        gap=Math.min(gap,v.y-floor(v.x,v.z));
      }
      frames++;
      min=Math.min(min,foot);
      if(!boost && foot>.05)hover++;
      if(profile===hall){
        if(north?player.position[2]<-1.04:player.position[2]>6.24)break;
      }else{
        const distance=at(player.position[0],player.position[2]);
        if(north?distance>2.91:distance<-.82)break;
      }
    }
  }
  t.diagnostic('实模台阶、田埂和丹陛 '+frames+' 帧，靴底最小净空 '+(1000*min).toFixed(2)+' mm，下摆 '+
    (1000*gap).toFixed(2)+' mm，漫步双脚同时离地超过 5 cm 共 '+hover+' 帧');
  assert.ok(min>-.009);
  assert.ok(gap>=0);
  assert.equal(hover,0);
});

test('实模主角在平地、空中与马车内的姿态', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('走跑动作必须随游戏包加载'));
  const actor = await loadHero(t);
  const hero = actor.userData.hero;
  const scene = new THREE.Scene();
  const player = { position: [0, 1, 0], speed: 0, velocity: [0, 0, 0], bank: 0, yaw: 0, pitch: 0 };
  const controller = createXianxiaTouringController({
    scene, sim: { state: { player } }, heroPlayer: actor,
    groundAt: () => 1, surfaceYAt: () => 1, waterLevel: 0.2, isWaterAt: () => false,
    waterYAt: () => 0.2, colliders: [], worldBounds: 2200,
  });
  const mesh = actor.getObjectByProperty('isSkinnedMesh', true);
  const dt = 1 / 60;
  let elapsed = 0;
  function tick(input = {}, frames = 1) {
    for (let i = 0; i < frames; ++i) {
      elapsed += dt;
      controller.update(dt, elapsed, input);
      controller.applyHeroPose();
      updateHero(actor, dt, elapsed, { player, touringMode: controller.mode });
      actor.updateMatrixWorld(true);
    }
  }

  await t.test('步行不悬浮，跑步保留腾空段，双靴不过度陷地', () => {
    assert.ok(controller.setMode('walk', { silent: true }));
    tick({}, 90);
    const footVertices = [], v = new THREE.Vector3();
    const height = i => mesh.localToWorld(mesh.getVertexPosition(i, v)).y - player.position[1];
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      if (height(i) < 0.2) footVertices.push(i);
    }
    assert.ok(footVertices.length > 100);
    for (const boost of [false, true]) {
      const input = { forward: 1, boost };
      tick(input, 90);
      let lifted = false;
      for (let frame = 0; frame < 72; ++frame) {
        tick(input);
        let low = Infinity;
        for (const i of footVertices) low = Math.min(low, height(i));
        assert.ok(low > -0.01 && (boost || low < 0.01), '足底离地高度异常 ' + low);
        lifted ||= low > 0.03;
      }
      assert.equal(lifted, boost);
    }
  });

  await t.test('走跑自动使用动捕，换挡不重置步相，跑步有支撑和离地阶段', () => {
    tick();
    assert.ok(player.speed > 0 && player.speed < 4.4);
    tick({}, 69);
    assert.equal(player.speed, 0);
    assert.equal(hero.glbActions.Walk.getClip().name, 'CMU_07_01_InPlace');
    assert.equal(hero.useCapture, true);
    assert.equal(hero.glbActions.Run.getClip().name, 'CMU_09_04_InPlace');
    tick({ forward: 1 });
    assert.ok(player.speed > 0 && player.speed < 1.4);
    tick({ forward: 1 }, 60);
    assert.ok(hero.glbActions.Walk.getEffectiveWeight() > .99);
    const run = { forward: 1, boost: true };
    for (let i = 0; i < 60; i++) {
      const before = hero.stridePhase;
      tick(run);
      const step = (hero.stridePhase + 1 - before) % 1;
      assert.ok(step > 0 && step < .046, 'phase step ' + step);
    }
    assert.ok(hero.glbActions.Run.getEffectiveWeight() > .99);
    const indices = [];
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; ++i) if (position.getY(i) < .2) indices.push(i);
    let prev, free = 0, low = Infinity;
    const slip = [];
    for (let frame = 0; frame < 100; ++frame) {
      tick(run);
      const boots = indices.map(i => mesh.localToWorld(mesh.getVertexPosition(i, new THREE.Vector3())));
      const floor = Math.min(...boots.map(p => p.y)) - player.position[1];
      low = Math.min(low, floor);
      if (floor > .03) ++free;
      if (prev) {
        const speeds = [];
        for (let i = 0; i < indices.length; ++i) {
          if (Math.max(boots[i].y, prev[i].y) - player.position[1] < .005) {
            speeds.push(Math.abs(boots[i].z - prev[i].z) / dt);
          }
        }
        if (speeds.length) slip.push(speeds.sort((a,b) => a-b)[Math.floor(speeds.length/2)]);
      }
      prev = boots;
    }
    const median = slip.sort((a,b) => a-b)[Math.floor(slip.length/2)];
    t.diagnostic('100 帧内腾空 ' + free + ' 帧，支撑 ' + slip.length + ' 帧，纵向滑速中位数 ' + median.toFixed(3) + ' m/s，最低 ' + low.toFixed(4) + ' m');
    assert.ok(free > 10 && slip.length > 30 && low > -.01 && median < .30);
    assert.equal(fetch.mock.callCount(), 0);
  });

  await t.test('跳至最高点仍为空中动作，二段跳重新起势，落地后回到待机', () => {
    tick({ jump: true, forward: 1 });
    tick({ forward: 1 }, 21);
    assert.ok(player.position[1] > 2 && Math.abs(player.velocity[1]) < 1);
    assert.ok(hero.glbClipWeights.Jump > 0.95);
    tick({ jump: true, forward: 1 });
    assert.ok(hero.glbActions.Jump.time < 2 * dt);
    tick({}, 120);
    assert.equal(player.walkAirborne, false);
    assert.equal(hero.activeClipName, 'Idle');
  });

  await t.test('向右转时视线跟随，停止后自然回正', () => {
    const lookX = () => {
      const facing = mesh.skeleton.getBoneByName('Head').getWorldQuaternion(new THREE.Quaternion());
      return new THREE.Vector3(0, 0, 1).applyQuaternion(facing).applyQuaternion(actor.quaternion.clone().invert()).x;
    };
    const ankleGap = () => Math.abs(mesh.skeleton.getBoneByName('LeftFoot').getWorldPosition(new THREE.Vector3()).y -
      mesh.skeleton.getBoneByName('RightFoot').getWorldPosition(new THREE.Vector3()).y);
    let lifted = 0;
    for (let i = 0; i < 32; i++) {
      tick({ turn: 1 });
      lifted = Math.max(lifted, ankleGap());
    }
    assert.ok(lifted > .02);
    assert.ok(lookX() > 0.2);
    tick({}, 60);
    assert.ok(Math.abs(lookX()) < 0.1);
  });

  await t.test('预热州桥车马不移动玩家，绘制中断也收回马车', async () => {
    const before=structuredClone(player.position), mode=controller.mode;
    const carriage=()=>scene.getObjectByName('player-song-rideable-carriage');
    await controller.warmCarriage(0,42,()=>{
      assert.equal(carriage().visible,true);
      assert.deepEqual(carriage().position.toArray(),[0,1,42]);
      assert.equal(controller.mode,mode);
    });
    const root=carriage();
    assert.equal(root.visible,false);
    await assert.rejects(controller.warmCarriage(2,53,()=>{throw Error('draw aborted');}),/draw aborted/);
    assert.equal(carriage(),root);
    assert.equal(root.visible,false);
    assert.deepEqual(player.position,before);
    assert.equal(controller.mode,mode);
  });

  await t.test('疾驶时保持原比例端坐，停止时骨骼无累积漂移', () => {
    assert.ok(controller.setMode('carriage', { silent: true }));
    tick({ forward: 1 }, 100);
    assert.ok(player.speed > 5);
    assert.deepEqual(actor.scale.toArray(), [1, 1, 1]);
    assert.equal(hero.glbClipWeights.Walk + hero.glbClipWeights.Run, 0);
    const seat = scene.getObjectByName('carriage-passenger-seat');
    const relative = name => seat.worldToLocal(mesh.skeleton.getBoneByName(name).getWorldPosition(new THREE.Vector3()));
    for (const side of ['Left', 'Right']) {
      const knee = relative(side + 'Leg');
      assert.ok(Math.abs(knee.y - relative('Hips').y) < 0.06);
      assert.ok(knee.z < -0.35 && knee.y - relative(side + 'Foot').y > 0.3);
    }
    const before = relative('LeftFoot');
    for (let i = 0; i < 10; ++i) updateHero(actor, 0, elapsed, { player, touringMode: 'carriage' });
    assert.ok(relative('LeftFoot').distanceTo(before) < 1e-5);
    assert.ok(controller.setMode('flight', { silent: true }));
    tick({}, 50);
    assert.equal(hero.activeClipName, 'SwordFlight');
  });
});

test('高精主角贴墙急转、起跳和倒退时，披风、手和靴尖都留在墙外', async t => {
  const blocks = [{ type: 'box', min: [-5, 1, -4.08], max: [5, 6, -4] }];
  const sim = new Simulation(blocks);
  const actor = await loadHero(t, true);
  const hero = actor.userData.hero;
  const scene = new THREE.Scene();
  const player = { position: [0, 1, 0], speed: 0, velocity: [0, 0, 0], bank: 0, yaw: 0, pitch: 0 };
  const controller = createXianxiaTouringController({
    scene, sim: Object.assign(sim, { state: { player } }), heroPlayer: actor,
    groundAt: () => 1, surfaceYAt: () => 1, waterLevel: 0.2, isWaterAt: () => false,
    waterYAt: () => 0.2, colliders: blocks, worldBounds: 2200,
  });
  const mesh = hero.glbSkin;
  const dt = 1 / 60;
  let elapsed = 0;
  function tick(input = {}, frames = 1) {
    for (let i = 0; i < frames; ++i) {
      elapsed += dt;
      controller.update(dt, elapsed, input);
      controller.applyHeroPose();
      updateHero(actor, dt, elapsed, { player, touringMode: controller.mode });
      actor.updateMatrixWorld(true);
    }
  }
  const v = new THREE.Vector3();
  const { skinIndex, position } = mesh.geometry.attributes;
  assert.ok(position.count > 250000);
  const vertices = [];
  const selected = new Set();
  for (let i = 0; i < position.count; ++i) {
    const joint = skinIndex.getX(i);
    if (!selected.has(joint) || i % 79 === 0) vertices.push(i);
    selected.add(joint);
  }
  assert.ok(controller.setMode('walk', { silent: true }));
  tick({}, 90);
  function checkWall(input, frames) {
    for (let frame = 0; frame < frames; ++frame) {
      tick(input);
      for (const i of vertices) {
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        if (!(v.z >= -4)) {
          assert.fail(mesh.skeleton.bones[skinIndex.getX(i)].name + ' z=' + v.z + ' yaw=' + player.yaw);
        }
      }
    }
  }
  checkWall({ forward: 1, boost: true }, 100);
  assert.ok(player.position[2] < -3.5 && player.position[2] >= -3.58);
  // Exercise the closest legal stance even if the last physics step stopped early.
  player.position[2] = -3.575;
  checkWall({ turn: 1 }, 95);
  for (const yaw of [Math.PI, -Math.PI * .75, Math.PI / 2, .14]) {
    player.yaw = yaw;
    checkWall({ jump: true }, 1);
    checkWall({}, 83);
  }
  player.yaw = Math.PI;
  checkWall({ forward: -1, boost: true }, 50);
});
