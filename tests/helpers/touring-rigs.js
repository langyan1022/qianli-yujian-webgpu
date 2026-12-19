import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three/webgpu';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {createHero} from '../../src/hero.js';

export async function loadHero(t, hd = false, capture = true) {
  // 使用发布版模型和动画，Node 中只略过纹理解码与网络请求。
  const filename = hd ? 'hero-lixiaoyao-hd.glb' : 'hero-lixiaoyao.glb';
  const data = readFileSync(new URL('../../public/assets/' + filename, import.meta.url));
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

const files=['tinglan','tinglan-garden','tinglan-voyage'].map(id=>new URL('../../src/local-residents/'+id+'.glb',import.meta.url));
async function load(url){
  const data=readFileSync(url);
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(()=>({
    name:'no-textures',loadMaterial:async()=>new THREE.MeshStandardMaterial(),
  }));
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.length),'')).scene;
}

export function loadOutfits(){return Promise.all(files.map(load));}
