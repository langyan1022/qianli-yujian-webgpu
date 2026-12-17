import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HD_HERO, bindHeroDetail } from '../src/hero-detail.js';
import { bindWave } from '../src/hero-gesture.js';
import { attachEyelids, cycle, eyelidClosure } from '../src/hero-eyelids.js';
import { seamSamples } from '../src/hero-complexion.js';

const data = readFileSync(new URL('../public/' + HD_HERO, import.meta.url));
const model = await new GLTFLoader().register(() => ({
  name:'no-textures', loadMaterial:async () => new T.MeshStandardMaterial(),
})).parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '');
const mesh = model.scene.getObjectByProperty('isSkinnedMesh', true);
const {position:p, normal:n, skinIndex:joints, skinWeight:weights} = mesh.geometry.attributes;
const bones = mesh.skeleton.bones;

test('高精主角延用五套动作，脸与下巴随头骨运动，腰带独立于右手', () => {
  assert.equal(bones.length, 23);
  assert.deepEqual(model.animations.map(c => c.name).sort(), ['Idle','Jump','Run','SwordFlight','Walk']);
  let count = 0, sash = 0, tail = 0;
  const head = bones.findIndex(b => b.name === 'Head');
  for (let i=0; i<p.count; i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    let sum=0;
    const belt = x >= -.22 && x <= -.14 && y >= .97 && y <= 1.08 && z >= .08 && z <= .14;
    for (let k=0;k<4;k++) {
      const w=weights.getComponent(i,k), bone=bones[joints.getComponent(i,k)];
      assert.ok(bone && w>=0);
      sum+=w;
      if (belt && w>0) assert.doesNotMatch(bone.name, /^Right(Fore)?Arm$/);
    }
    if (belt) sash++;
    if (y < .32 && z < -.18) {
      tail++;
      assert.equal(bones[joints.getX(i)].name,'CloakLower');
      assert.equal(weights.getX(i),1);
    }
    assert.ok(Math.abs(sum-1)<1e-5);
    if (Math.abs(x)<.056 && y>1.505 && y<1.665 && z>.106) {
      count++;
      assert.equal(joints.getX(i),head);
      assert.equal(weights.getX(i),1);
    }
  }
  assert.ok(count>500 && sash>50 && tail>100);
});

test('近景、跟随、远景三档没有开口边，贴图接缝的法线、骨骼和权重一致', async t => {
  const select = await bindHeroDetail(model, mesh, 'high');
  const geometry = mesh.geometry, ids = new Uint32Array(p.count), points = new Map();
  for (let i=0;i<p.count;i++) {
    const key = [p.getX(i),p.getY(i),p.getZ(i)].join(',');
    if (!points.has(key)) points.set(key,i);
    const ref=points.get(key);
    ids[i]=ref;
    if (i===ref) continue;
    for (const attr of [n,joints,weights]) for (let k=0;k<attr.itemSize;k++)
      assert.ok(Math.abs(attr.getComponent(i,k) - attr.getComponent(ref,k)) < .0001);
  }
  const camera = new T.PerspectiveCamera(), player = new T.Group();
  let closeFace;
  for (const d of [1,5,14]) {
    camera.position.z=d;
    select(camera,player);
    const {start,count} = geometry.drawRange;
    mesh.onBeforeShadow();
    assert.ok(geometry.drawRange.count/3<=60000);
    assert.ok(geometry.drawRange.count/3>50000);
    mesh.onAfterShadow();
    assert.deepEqual(geometry.drawRange,{start,count});
    const index=geometry.index.array, edges=new Map(), face=new Set();
    for (let i=start;i<start+count;i+=3) {
      for (let k=0;k<3;k++) {
        const a=ids[index[i+k]], b=ids[index[i+(k+1)%3]];
        const key=Math.min(a,b)*p.count + Math.max(a,b);
        edges.set(key,(edges.get(key) || 0)+1);
        if (p.getY(a)>1.49 && p.getY(a)<1.67 && p.getZ(a)>.082 && Math.abs(p.getX(a))<.068) face.add(a);
      }
    }
    let holes=0;
    for(const incidence of edges.values()) if(incidence===1) holes++;
    t.diagnostic(d+' m, '+count/3+' tris, '+face.size+' face points, '+holes+' open edges');
    assert.equal(holes,0);
    if (d===1) {
      assert.equal(count/3,434388);
      closeFace=face;
    } else if (d===5) {
      assert.deepEqual(face,closeFace);
      assert.ok(count/3<=140000);
    } else assert.ok(count/3<=70000);
  }
  camera.position.z=1;
  select(camera,player);
  assert.equal(geometry.drawRange.start,0);
});

function capture(name) {
  const source = new URL('../public/assets/motion/cmu-' + name + '.json', import.meta.url);
  return T.AnimationClip.parse(JSON.parse(readFileSync(source, 'utf8')).clip);
}

test('高模在原版与动捕的 720 个采样姿态中保持下巴、鼻尖与发髻的相对位置', () => {
  const mixer = new T.AnimationMixer(model.scene);
  const head = bones.findIndex(b=>b.name==='Head');
  let chin=-1, nose=-1, hair=-1;
  for (let i=0;i<p.count;i++) {
    const y=p.getY(i);
    if (y>1.505 && y<1.525 && (chin<0 || p.getZ(i)>p.getZ(chin))) chin=i;
    if (y>1.55 && y<1.62 && (nose<0 || p.getZ(i)>p.getZ(nose))) nose=i;
    if (hair<0 || y>p.getY(hair)) hair=i;
  }
  const original = name => model.animations.find(c => c.name === name);
  const actual = new T.Vector3(), expected = new T.Vector3();
  const refs = [chin,nose,hair].map(i=>new T.Vector3().fromBufferAttribute(p,i)
    .applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[head]));
  for (const [clip, gesture] of [[original('Idle')],[original('Walk')],[original('Run')],
    [capture('walk')],[capture('run')],[original('Idle'),capture('wave')]]) {
    const wave=gesture && bindWave(model.scene,gesture);
    mixer.clipAction(clip).play();
    const start=clip.tracks[0].times[0];
    for(let frame=0;frame<120;frame++){
      wave?.restore();
      mixer.setTime(start+(clip.duration-start)*frame/120);
      if(wave) wave.pose(gesture.duration*frame/120);
      model.scene.updateMatrixWorld(true);
      for (const [k,i] of [chin,nose,hair].entries()) {
        mesh.localToWorld(mesh.getVertexPosition(i,actual));
        expected.copy(refs[k]).applyMatrix4(bones[head].matrixWorld);
        assert.ok(expected.distanceTo(actual)<1e-5);
      }
    }
    wave?.restore();
    mixer.stopAllAction();
  }
});

test('高模脸部接缝共享线性肤色，发顶接缝共享粗糙度和金属度，损坏时保留原贴图', () => {
  const buffer = readFileSync(new URL('../public/assets/hero-skin-joins.bin', import.meta.url));
  const bytes = Uint8Array.from(buffer).buffer;
  const {color:swatch, finish} = seamSamples(bytes, p.count);
  assert.equal(seamSamples(bytes, p.count - 1), null);
  assert.equal(seamSamples(bytes.slice(0, 7), p.count), null);
  assert.equal(seamSamples(new ArrayBuffer(16), p.count), null);
  const known = new Map();
  let fixed = 0;
  for (let i = 0; i < p.count; ++i) {
    if (!swatch.getW(i)) continue;
    const key = [p.getX(i), p.getY(i), p.getZ(i)].join(',');
    const rgb = [swatch.getX(i),swatch.getY(i),swatch.getZ(i)];
    assert.equal(swatch.getW(i), 1);
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const face=Math.abs(x)<=.073&&y>=1.412&&y<=1.682&&z>=(y>1.49?.074:.032);
    assert.ok(face || finish.getW(i)===1);
    if (known.has(key)) {
      assert.deepEqual(known.get(key), rgb);
      if (face) ++fixed;
    } else known.set(key, rgb);
  }
  assert.ok(fixed >= 3000 && known.size >= 2200);
  const locks = new Map();
  let ends=0;
  for(let i=0;i<p.count;++i){
    if(!finish.getW(i)) continue;
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    assert.ok(Math.abs(x)<.143 && z>-.105 && (y>1.65||(y>1.54&&z<.075)));
    const key=[x,y,z].join(','), rm=[finish.getX(i),finish.getY(i)];
    assert.equal(finish.getW(i),1);
    if(y>1.65) assert.ok(rm[0]>=172/255 && rm[1]<=7/255);
    if(locks.has(key)){
      assert.deepEqual(locks.get(key),rm);
      ++ends;
    } else locks.set(key,rm);
  }
  assert.ok(ends>5000 && locks.size>4000);
  const old = bytes.slice(0,16);
  new DataView(old).setUint8(3,49);
  new DataView(old).setUint8(15,255);
  assert.equal(seamSamples(old,p.count).finish,null);
  const damaged = bytes.slice();
  new DataView(damaged).setUint8(15,13);
  assert.equal(seamSamples(damaged, p.count), null);
  new Uint8Array(damaged).set(new Uint8Array(bytes,0,16));
  new DataView(damaged).setUint32(8, p.count, true);
  assert.equal(seamSamples(damaged, p.count), null);
});

test('眨眼与转头时角膜、眼睑和睫毛始终贴合头骨，远景可停用', () => {
  assert.equal(attachEyelids(null), null);
  const eyes = attachEyelids(mesh), head = bones.find(b => b.name === 'Head');
  const layers = [eyes.gaze.mesh, eyes.mesh, eyes.lashes.mesh];
  const reference = new T.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[bones.indexOf(head)], mesh.bindMatrix);
  assert.equal(eyes.mesh.visible, false);
  assert.equal(eyes.gaze.mesh.visible, true);
  for (const part of layers) {
    assert.equal(part.parent, head);
    assert.ok(part.matrix.equals(reference));
  }
  for (const amount of [0,.014,.36,.793,1]) {
    eyes.setClosure(amount);
    const {normal, position, uv} = eyes.mesh.geometry.attributes;
    for (let i = 0; i < position.count; ++i) {
      assert.ok(normal.getZ(i) > 0);
      assert.ok(position.getZ(i) > .13 && position.getZ(i) < .15);
      assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1);
    }
    assert.ok(eyes.lashes.mesh.geometry.attributes.position.array.every(Number.isFinite));
    assert.equal(eyes.gaze.closure.value, amount);
  }
  eyes.update(2.803);
  assert.equal(eyes.closure,1);
  eyes.update(0);
  assert.equal(eyes.closure,1);
  eyes.update(.16,1);
  assert.equal(eyes.mesh.visible,false);
  assert.ok(eyes.gaze.offset.value.x < 0);
  eyes.update(.016,-1);
  assert.ok(eyes.gaze.offset.value.x > 0);
  eyes.setDetail(false);
  eyes.update(1);
  assert.ok(layers.every(part=>!part.visible));
  eyes.setDetail(true);
  assert.equal(eyes.gaze.mesh.visible,true);
  assert.equal(eyes.lashes.mesh.visible,true);
  assert.equal(eyelidClosure(cycle), 0);
  assert.ok(eyelidClosure(cycle + 2.81) > .995);
  for (const part of layers) part.removeFromParent();
});

test('原版和动捕奔跑跨步时，披风末端不会随脚拉走', () => {
  const mixer = new T.AnimationMixer(model.scene);
  const tail = [];
  for (let i=0; i<p.count;i++) if (p.getY(i)<.32 && p.getZ(i)<-.18) tail.push(i);
  const local = new T.Vector3(), posed = new T.Vector3();
  const joint = bones.findIndex(b=>b.name==='CloakLower');
  for (const clip of [model.animations.find(c=>c.name==='Run'), capture('run')]) {
    mixer.clipAction(clip).play();
    for (let frame=0; frame<22; frame++) {
      const start=clip.tracks[0].times[0];
      mixer.setTime(start+(clip.duration-start)*frame/22);
      model.scene.updateMatrixWorld(true);
      for (const i of tail) {
        local.fromBufferAttribute(p,i).applyMatrix4(mesh.bindMatrix)
          .applyMatrix4(mesh.skeleton.boneInverses[joint]).applyMatrix4(bones[joint].matrixWorld);
        mesh.localToWorld(mesh.getVertexPosition(i,posed));
        assert.ok(local.distanceTo(posed)<1e-5);
      }
    }
    mixer.stopAllAction();
  }
});
