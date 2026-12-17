import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import * as W from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { THREE, THREE_BUILD, prepareValleyRider } from '../valley-engine.js';
import { supportAt } from '../src/hero-flight.js';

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
  const planted = [];
  const ranges = new Set();
  for(let k=0;k<120;k++){
    const time=k/12;
    hero.bank=.72*Math.sin(time*1.68);
    hero.wind=.67-.67*Math.cos(time);
    hero.rider.rotation.set(-hero.wind*.045,0,hero.bank*.32);
    player.rotation.set(.4*Math.sin(3*time),-time,hero.bank*.36,'YXZ');
    player.position.set(1150*Math.sin(time),75+18*Math.cos(time),810*Math.cos(time));
    camera.position.copy(player.position).z += [2,7,14][k%3];
    hero.model.update(1/12,{speed:hero.wind*28,yaw:time});
    const range = hero.glbSkin.geometry.drawRange;
    ranges.add(range.count);
    const mainCount = range.count;
    hero.glbSkin.onBeforeShadow();
    assert.ok(range.count<=mainCount);
    hero.glbSkin.onAfterShadow();
    assert.equal(range.count,mainCount);
    player.updateMatrixWorld(true);
    inv.copy(player.matrixWorld).invert();
    for(const [i,{bone,rigid}] of hero.motion.soles.entries()){
      rel.multiplyMatrices(inv, bone.matrixWorld);
      planted[i] ??= rel.clone();
      const ref = planted[i].elements;
      assert.ok(rel.elements.every((v,j) => Math.abs(v-ref[j]) < .00001));
      let gap=Infinity;
      for(const point of rigid) {
        p.copy(point).applyMatrix4(rel);
        assert.ok(Math.abs(p.x)<.205 && Math.abs(p.z)<.5);
        gap=Math.min(gap,p.y-supportAt(p.x,p.z));
      }
      assert.ok(gap>=0 && gap<.001);
    }
  }
  assert.equal(ranges.size,3);
  assert.ok(Math.abs(planted[0].elements[14]-planted[1].elements[14])>.24);
});
