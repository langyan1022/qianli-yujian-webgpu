import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import * as W from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { THREE, THREE_BUILD, prepareValleyRider } from '../valley-engine.js';
import { supportAt } from '../src/hero-flight.js';
import {pilotZ,sharedBladeZ,flightWrist,setPassenger,passengerLeg,frameSharedSword,trackSharedSword} from '../src/shared-flight.js';

test('四入口共用本地 Three 快照，龙谷的环境光与镜湖仍使用当前着色器', () => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const manifest = JSON.parse(read('vendor/three-r188-dev/package.json'));
  assert.match(manifest.gitHead, /^[a-f\d]{40}$/);
  assert.equal(THREE_BUILD.gitHead, manifest.gitHead);
  assert.equal(THREE_BUILD.version, manifest.version);
  assert.equal(THREE_BUILD.revision, W.REVISION);
  assert.equal(THREE.WebGLRenderer, T.WebGLRenderer);
  assert.equal(THREE.Mesh, W.Mesh);
  assert.equal(THREE.SkinnedMesh, W.SkinnedMesh);
  const film = read('public/crimson-loong-realm.html');
  assert.doesNotMatch(film, /var THREE\s*=|\bthree@\d/);
  assert.match(film, /from '\.\/valley-engine\.js'/);
  const hooks = [...film.matchAll(/hook\('(lights_fragment_\w+)', '([^']+)'\)/g)];
  assert.ok(hooks.length >= 3);
  for (const [,chunk,hook] of hooks) assert.ok(T.ShaderChunk[chunk].includes(hook), hook);
  assert.ok(read('src/tsl/webgpu-core.js').includes('threeBuild(THREE.REVISION)'));
  assert.ok(read('src/motion-preview.js').includes('threeBuild(T.REVISION)'));
});

test('共乘御剑时俯冲、爬升与侧视都能看见两个人，疾行保留前路',()=>{
  const camera=new T.PerspectiveCamera(58,16/9,.15,2000);
  const aim=new T.Vector3(),position=[63,94,-226];
  const cast=(yaw,pitch,speed,side)=>{
    frameSharedSword(camera.position,aim,position,yaw,pitch,speed,1,side);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    for(const [x,y,z] of [[-.06,1.785,.047],[.083,1.762,-.26],[.08,.04,.276],[-.05,.044,-.693]]){
      const point=new T.Vector3(x,y,z).applyAxisAngle(new T.Vector3(0,1,0),-yaw);
      point.add(new T.Vector3(...position)).project(camera);
      assert.ok(Math.abs(point.x)<.86&&Math.abs(point.y)<.9&&point.z<1);
    }
    if(side){
      for(const z of [sharedBladeZ-2.92,sharedBladeZ+1.34]){
        const end=new T.Vector3(0,0,z).applyAxisAngle(new T.Vector3(0,1,0),-yaw);
        end.add(new T.Vector3(...position)).project(camera);
        assert.ok(Math.abs(end.x)<.9&&Math.abs(end.y)<.9&&end.z<1,'侧跟应同时看见剑尖和剑柄');
      }
    }
    return camera.position.distanceTo(new T.Vector3(...position));
  };
  for(const yaw of [-2.54,0,1.465]){
    for(const pitch of [-1.25,-.57,0,.66,1.25]){
      const near=cast(yaw,pitch,3,false);
      assert.ok(near<5.45);
      assert.ok(cast(yaw,pitch,42,false)>near);
      assert.ok(cast(yaw,pitch,30,true)<4);
    }
  }
});

test('掠过水面时镜头随剑平移，不在高速中穿过乘客或跟着跨地图瞬移',()=>{
  const step=trackSharedSword();
  const eye=new T.Vector3(),aim=new T.Vector3();
  const player=new T.Vector3(43,17,216);
  const yaw=.364;
  frameSharedSword(eye,aim,player,yaw,0,58,1,true);
  const offset=eye.clone().sub(player);
  const target=aim.clone().sub(player);
  step(true,player,eye,aim);
  for(const rate of [24,30,60,120]){
    for(let i=0;i<rate;i++){
      player.addScaledVector(new T.Vector3(Math.sin(yaw),-.023,-Math.cos(yaw)),58/rate);
      step(true,player,eye,aim);
      assert.ok(eye.clone().sub(player).distanceTo(offset)<1e-8);
      assert.ok(aim.clone().sub(player).distanceTo(target)<1e-8);
    }
  }
  const previous=eye.clone();
  step(true,[0,1,0],eye);
  step(false,[0,1,1],eye);
  step(true,[0,1,2],eye);
  assert.deepEqual(eye,previous);
});

test('从跨步或坐姿上剑，乘客鞋底都回到相同的落脚点',()=>{
  for(const sign of [-1,1]){
    const thigh=new T.Bone(),calf=new T.Bone(),ankle=new T.Bone();
    thigh.add(calf);calf.add(ankle);
    calf.position.y=-.406;
    ankle.position.y=-.385;
    const fit=()=>{
      passengerLeg(thigh,calf,ankle,sign);
      ankle.updateWorldMatrix(true,false);
      return ankle.matrixWorld.clone();
    };
    const still=fit();
    for(const b of [thigh,calf,ankle])b.rotation.set(1.1,.04,sign*.164);
    const boarding=fit();
    assert.ok(still.equals(boarding));
    assert.ok(Math.abs(boarding.elements[12])<1e-6);
    assert.ok(Math.abs(boarding.elements[5]-1)<1e-6);
  }
});

const noTextures = {
  async loadAsync(path) {
    const bytes = readFileSync(new URL('../public/' + path, import.meta.url));
    const loader = new GLTFLoader().register(() => ({
      name:'no-textures', loadMaterial:async () => new T.MeshStandardMaterial(),
    }));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
  },
};

test('御剑姿态 · 两脚分别着力，俯仰、转向和急停时脚掌保持原位', async t => {
  const prepared = await prepareValleyRider(mat => mat, noTextures);
  const camera = new T.PerspectiveCamera(), player = new T.Group();
  const hero = player.userData.hero = {rider:new T.Group(), sword:new T.Group(), bank:0, wind:0};
  player.add(hero.rider, hero.sword);
  prepared.attach(player, camera);
  t.after(() => hero.model.dispose());
  assert.ok(hero.glbLoaded);
  assert.equal(hero.glbSkin.geometry.attributes.position.count, 292291);
  assert.equal(hero.motion.soles.length, 2);
  assert.equal(hero.motion.eyes.mesh.material.isMeshStandardMaterial,true);
  assert.equal(hero.motion.eyes.gaze.mesh.material.isMeshStandardMaterial,true);
  const inv = new T.Matrix4(), rel = new T.Matrix4(), p = new T.Vector3();
  const planted = [], shared = [];
  const ranges = new Set();
  for(let k=0;k<120;k++){
    const time=k/12;
    hero.bank=.72*Math.sin(time*1.68);
    hero.wind=.67-.67*Math.cos(time);
    hero.rider.rotation.set(-hero.wind*.045,0,hero.bank*.32);
    player.rotation.set(.4*Math.sin(3*time),-time,hero.bank*.36,'YXZ');
    player.position.set(1150*Math.sin(time),75+18*Math.cos(time),810*Math.cos(time));
    camera.position.copy(player.position).z += [2,7,14][k%3];
    // Join mid-flight, then let go. A cached solo ankle target should never
    // drag the rider back to the middle of the occupied blade.
    const together = k>=40 && k<80;
    hero.companion = {riding:together,embrace:together?{time}:null};
    hero.model.update(1/12,{speed:hero.wind*28,yaw:time});
    const feet = together ? shared : planted;
    assert.equal(hero.rider.position.z,together ? pilotZ : 0);
    assert.equal(hero.sword.position.z,together ? sharedBladeZ : 0);
    const range = hero.glbSkin.geometry.drawRange;
    ranges.add(range.count);
    const mainCount = range.count;
    hero.glbSkin.onBeforeShadow();
    assert.ok(range.count<=mainCount);
    hero.glbSkin.onAfterShadow();
    assert.equal(range.count,mainCount);
    player.updateMatrixWorld(true);
    inv.copy(player.matrixWorld).invert();
    if(together){
      const passenger=new T.Group();
      setPassenger(passenger,player,false);
      for(const [side,name] of [[1,'RightHand'],[-1,'LeftHand']]){
        const target=flightWrist(new T.Vector3(),side,{time});
        const actual=player.getObjectByName(name).getWorldPosition(p).applyMatrix4(inv);
        assert.ok(actual.distanceTo(target)<.002,'双人御剑时双手要环在腰间');
        const hold=passenger.localToWorld(flightWrist(new T.Vector3(),side,{time},true)).applyMatrix4(inv);
        assert.ok(hold.distanceTo(target)<.112&&hold.z<target.z);
      }
    }
    for(const [i,{bone,rigid}] of hero.motion.soles.entries()){
      rel.multiplyMatrices(inv, bone.matrixWorld);
      feet[i] ??= rel.clone();
      const ref = feet[i].elements;
      assert.ok(rel.elements.every((v,j) => Math.abs(v-ref[j]) < .00001));
      let gap=Infinity;
      for(const point of rigid) {
        p.copy(point).applyMatrix4(rel);
        assert.ok(Math.abs(p.x)<.205 && Math.abs(p.z-hero.rider.position.z)<.5);
        gap=Math.min(gap,p.y-supportAt(p.x,p.z-hero.sword.position.z));
      }
      assert.ok(gap>=0 && gap<.001);
    }
  }
  assert.equal(ranges.size,3);
  const passenger=new T.Group();
  setPassenger(passenger,player,true);
  const front=passenger.position.z-.260;
  const back=Math.max(...hero.motion.soles.flatMap(({rigid},i)=>
    rigid.map(point=>p.copy(point).applyMatrix4(shared[i]).z)));
  assert.ok(Math.abs(front-(sharedBladeZ-2.92)-(sharedBladeZ+.64-back))<.015);
  assert.ok(Math.abs(shared[0].elements[14]-shared[1].elements[14])>.132);
  for(let i=0;i<2;i++){
    const advance=shared[i].elements[14]-planted[i].elements[14];
    assert.ok(Math.abs(advance-pilotZ-[.027,-.098][i])<1e-5);
  }
  assert.ok(Math.abs(planted[0].elements[14]-planted[1].elements[14])>.24);
});
