import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { consolidate, freezeStaticSubtree, staticTileSelection } from '../src/world/world-terrain-merge.js';
import { ScrollShadow } from '../src/world/scroll-shadow.js';
import { commitVisibleMatrices, stationaryBranch } from '../src/world/visible-matrices.js';

test('a culled branch inherits a parent change when it returns, including static local transforms', () => {
  const parent = new THREE.Group(), hidden = new THREE.Group(), child = new THREE.Mesh();
  parent.add(hidden);
  hidden.add(child);
  parent.position.x = 7;
  hidden.position.x = 4;
  child.position.x = 2;
  parent.updateMatrixWorld(true);
  for (const node of [parent, hidden, child]) node.matrixAutoUpdate = false;
  hidden.visible = false;
  parent.position.x = 16;
  parent.updateMatrix();
  commitVisibleMatrices(parent);
  assert.equal(child.matrixWorld.elements[12], 13);
  hidden.visible = true;
  commitVisibleMatrices(parent);
  assert.equal(child.matrixWorld.elements[12], 22);
});

test('frozen architecture stays fixed while bones and camera inverses still update', () => {
  const scene = new THREE.Scene(), wall = new THREE.Mesh(), camera = new THREE.PerspectiveCamera();
  const bone = new THREE.Bone();
  scene.add(wall, camera, bone);
  wall.position.x = 3;
  freezeStaticSubtree(wall, { freezeUpdate: true });
  wall.position.x = 99;
  bone.position.z = 9;
  bone.visible = false;
  camera.position.x = 4;
  commitVisibleMatrices(scene);
  assert.equal(camera.matrixWorldInverse.elements[12], -4);
  assert.equal(wall.matrixWorld.elements[12], 3);
  assert.equal(bone.matrixWorld.elements[14], 9);
});

test('the sun index skips hidden branches and includes a frozen group and attached prop only once', () => {
  const scene = new THREE.Scene(), empty = new THREE.Group(), house = new THREE.Group();
  const rig = new THREE.SkinnedMesh(), prop = new THREE.Mesh(), tile = new THREE.Mesh();
  const door = new THREE.Mesh(), hidden = new THREE.Group(), bystander = new THREE.Mesh();
  for(const m of [tile,rig,prop,bystander,door])m.castShadow=true;
  rig.add(prop);
  scene.add(house,rig,empty,hidden,door);
  house.add(tile);
  hidden.add(bystander);
  hidden.visible=false;
  freezeStaticSubtree(house,{freezeUpdate:true});
  const list=[];
  commitVisibleMatrices(scene,false,list);
  assert.deepEqual(list.map(o=>o.id),[house,rig,door].map(o=>o.id));
  hidden.visible=true;
  rig.visible=false;
  list.length=0;
  commitVisibleMatrices(scene,false,list);
  assert.deepEqual(list.map(o=>o.id),[house,bystander,door].map(o=>o.id));
});

function chunkScene(finish, coordinates) {
  const root = new THREE.Group(), geo = new THREE.BoxGeometry();
  for (const [i, x] of coordinates.entries()) {
    const box = new THREE.Mesh(geo, finish[i % finish.length]);
    box.position.set(x, 2, 11);
    root.add(box);
  }
  consolidate(root, new Set(), { palette: true });
  const meshes = [];
  root.traverse(m => { if (m.isMesh) meshes.push(m); });
  return meshes;
}

test('同一栋小屋跨过局部坐标原点时，窗框和横梁仍按同一材质合批',()=>{
  for(const xs of [[-1.15,-.43,.52,1.15],[839.5,840.5]]){
    const parts=chunkScene([new THREE.MeshStandardMaterial()],xs);
    assert.equal(parts.length,1);
    assert.equal(parts[0].geometry.attributes.position.count,xs.length*24);
  }
});

test('静态街区只在所有分块离开视距时隐藏，转场后同帧恢复，混合分组不受影响',()=>{
  const mats=[new THREE.MeshStandardMaterial(),new THREE.MeshStandardMaterial({transparent:true})];
  const parts=chunkScene(mats,[-2800,-2798,24,29,3200,3202]);
  const buckets=Array.from(new Set(parts.map(m=>m.parent)));
  assert.equal(buckets.length,3);
  const [west,east,mixed]=buckets;
  mixed.add(new THREE.Group());
  const select=staticTileSelection(parts.map(obj=>({obj,maxVisDist:310})));
  for(const obj of parts)obj.visible=false;
  west.children[0].visible=true;
  select();
  assert.deepEqual(buckets.map(t=>t.visible),[true,false,true]);
  west.children[0].visible=false;
  east.children[1].visible=true;
  select();
  assert.deepEqual(buckets.map(t=>t.visible),[false,true,true]);
  assert.equal(east.updateMatrixWorld,stationaryBranch);
});

test('small distant batches have local bounds even for identical paints', () => {
  const meshes = chunkScene([new THREE.MeshStandardMaterial()], [-4800, 20, 22, 9200]);
  assert.equal(meshes.length, 3);
  for (const m of meshes) {
    assert.ok(m.geometry.boundingSphere.radius < 3);
    assert.equal(m.material.vertexColors, false);
    assert.equal(m.geometry.attributes.color, undefined);
  }
});

test('palette writes exact linear colours without changing source finishes or animated lights', () => {
  const red = new THREE.MeshStandardNodeMaterial({ color: 0xb43214 });
  const gold = new THREE.MeshStandardNodeMaterial({ color: 0xe3c882 });
  const lamp = new THREE.MeshStandardNodeMaterial({ color: 0xffcc87 });
  lamp.userData.dynamicMat = true;
  const fabric = new THREE.MeshStandardNodeMaterial({ color: 0x8fbdcf, map: new THREE.Texture() });
  const meshes = chunkScene([red, gold, lamp, fabric], [5, 6, 7, 8]);
  assert.equal(meshes.length, 3);
  const frame = meshes.find(m => m.material.vertexColors);
  assert.equal(frame.material.color.getHex(), 0xffffff);
  const colors = frame.geometry.attributes.color;
  assert.equal(colors.count, 48);
  for (let i = 0; i < 48; i++) {
    const rgb = new THREE.Color().fromBufferAttribute(colors, i);
    assert.equal(rgb.getHex(), (i < 24 ? red : gold).color.getHex());
  }
  assert.equal(red.vertexColors, false);
  assert.ok(meshes.some(m => m.material === lamp));
  assert.ok(meshes.some(m => m.material === fabric));
});

test('a frozen building can skip shadow traversal but a morph or a rig with props cannot',()=>{
  const house=new THREE.Group();
  const roof=new THREE.Mesh();
  house.add(roof);
  freezeStaticSubtree(house,{freezeUpdate:true});
  assert.equal(house.updateMatrixWorld,stationaryBranch);
  for(const model of [new THREE.SkinnedMesh(),new THREE.Mesh().add(new THREE.Mesh()),
    Object.assign(new THREE.Mesh(),{morphTargetInfluences:[1]})]){
    const group=new THREE.Group().add(model);
    freezeStaticSubtree(group,{freezeUpdate:true});
    assert.notEqual(group.updateMatrixWorld,stationaryBranch);
  }
});

test('woodland depth uses the HDR context and restores the pool after the hidden draw',async()=>{
  const sun=new THREE.DirectionalLight(),node=new ScrollShadow(sun);
  const root=new THREE.Scene(),leaf=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),13);
  root.add(leaf);
  const eaves=new THREE.InstancedMesh(leaf.geometry,leaf.material,11);
  eaves.name='homestead-shadow-eaves';
  eaves.layers.set(29);
  sun.shadow.camera.layers.enable(29);
  eaves.castShadow=eaves.userData.shadowOnly=true;
  eaves.count=0;
  eaves.visible=false;
  root.add(eaves);
  leaf.name='understory-alderLeaves';
  leaf.castShadow=leaf.userData.woodlandBatch=true;
  leaf.visible=false;
  leaf.count=0;
  const initial=new THREE.RenderTarget(2,2),depth=node.shadowMap=new THREE.RenderTarget(16,16);
  let target=initial;
  const log=[];
  const renderer={
    _callDepth:-1,backend:{device:{queue:{onSubmittedWorkDone:async()=>log.push('done')}}},
    getRenderTarget:()=>target,setRenderTarget:q=>{target=q;},
    async compileAsync(scene,cam){
      assert.equal(cam,sun.shadow.camera);
      assert.equal(target,depth);
      assert.equal(this._callDepth,1);
      assert.equal(scene.children[0],leaf);
      log.push('queued');
      await Promise.resolve();
      assert.equal(this._callDepth,-1);
    },
    render(scene){
      assert.equal(this._callDepth,1);
      assert.ok(scene.overrideMaterial.isShadowPassMaterial);
      assert.ok(leaf.visible&&!leaf.frustumCulled&&leaf.count===1);
      assert.equal(scene.children[1],eaves);
      assert.ok(eaves.visible&&!eaves.frustumCulled&&eaves.count===1);
      log.push('draw');
    },
  };
  sun.shadow.needsUpdate=false;
  await node.prepareDepth(renderer,root);
  assert.deepEqual(log,['queued','draw','done']);
  assert.equal(target,initial);
  assert.ok(!leaf.visible&&leaf.frustumCulled&&leaf.count===0&&leaf.parent===root);
  assert.ok(!eaves.visible&&eaves.frustumCulled&&eaves.count===0&&eaves.parent===root);
  assert.equal(node.land.children.length,0);
  assert.equal(node.land.overrideMaterial,null);
  assert.equal(sun.shadow.needsUpdate,true);
  renderer.render=()=>{throw Error('lost');};
  await assert.rejects(()=>node.prepareDepth(renderer,root),/lost/);
  assert.equal(renderer._callDepth,-1);
  assert.equal(target,initial);
  assert.equal(leaf.visible,false);
  assert.equal(leaf.count,0);
  node.dispose();
  initial.dispose();
});

test('reusing static depth retains the last sun projection and renders the actors every frame', () => {
  const sun = new THREE.DirectionalLight(), scene = new THREE.Scene();
  const house = new THREE.Mesh(), actor = new THREE.Mesh();
  actor.castShadow = house.castShadow = true;
  const block = new THREE.Group().add(house);
  scene.add(sun, sun.target, block, actor);
  freezeStaticSubtree(block, { freezeUpdate: true });
  sun.shadow.camera.layers.enable(30);
  const node = new ScrollShadow(sun), events = [], transfers = [];
  node.shadowMap = new THREE.RenderTarget(512, 512, { depthTexture: new THREE.DepthTexture(512,512) });
  const depth = node.shadowMap.depthTexture;
  const renderer = {
    shadowMap: { type: THREE.PCFShadowMap },
    backend: { isWebGPUBackend: true }, autoClear: true, initTexture() {},
    copyTextureToTexture(from, to) { transfers.push(from === depth ? 'record' : to === depth ? 'restore' : 'wrong'); },
    render(groups) {
      events.push([groups.children[0], this.autoClear]);
      assert.equal(groups.children.length, 1);
    },
  };
  const aim = (x, y) => {
    sun.position.set(x + 140, y, 450);
    sun.target.position.set(x, 0, 0);
    const indexed = events.length > 0;
    commitVisibleMatrices(scene, false, indexed ? node.branches : null);
    node.sourceScene = indexed ? scene : null;
    node.renderShadow({ renderer, scene });
    node.branches.length = 0;
    node.sourceScene = null;
  };
  aim(0, 500);
  const matrix = sun.shadow.matrix.clone();
  aim(0.1, 500);
  assert.ok(sun.shadow.matrix.equals(matrix));
  aim(4, 500);
  assert.ok(!sun.shadow.matrix.equals(matrix));
  aim(4, 100);
  assert.deepEqual(transfers, ['record','restore','record','record']);
  assert.deepEqual(events.map(([m, clear]) => [m === house, clear]), [
    [true,true], [false,false], [false,false], [true,true], [false,false], [true,true], [false,false],
  ]);
  assert.equal(renderer.autoClear, true);
  assert.equal(actor.parent, scene);
  assert.equal(house.parent, block);
  node.dispose();
});
