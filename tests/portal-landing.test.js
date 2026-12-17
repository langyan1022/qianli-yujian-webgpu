import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial} from 'three/webgpu';
import {landingView, sendLandingBuffers, withVisibleLeaves} from '../src/portal/landing-view.js';
import Geometries from 'three/src/renderers/common/Geometries.js';
import {prepareLanding, prepareLandingCamera} from '../src/tsl/webgpu-core.js';
import {pauseCrowdStreaming, waitForCrowdStream} from '../src/instanced-morph-pipeline.js';
import {downscaleMaterialTextures} from '../src/gltf-loader-factory.js';

function street() {
  const root = new Group();
  root.position.set(470,0,215);
  const add = (x,z) => {
    const o = new Mesh(new BoxGeometry(3,8,2),new MeshStandardMaterial());
    o.geometry.computeBoundingSphere();
    o.position.set(x,0,z);
    root.add(o);
    return o;
  };
  const gate = add(180,0), row = add(80,-44), behind = add(-156,-10);
  const far = add(1400,0), right = add(0,235), stone = add(-28,0);
  gate.visible = false;
  gate.layers.disableAll();
  gate.userData.districtLayers=1;
  const shop = add(43,0);
  shop.userData.reflectionDetail = true;
  const copy = add(85,-60);
  copy.geometry = row.geometry;
  const resident = new Map([[stone.geometry.attributes.position,{}]]);
  const target = {arrivalPosition:[470,40,215],arrivalYaw:Math.PI/2};
  root.updateMatrixWorld(true);
  return {root,add,target,resident,gate,row,copy,right,behind,far,stone};
}

test('只准备落点朝向的街区和邻近投影，复用已驻留及共享的缓冲', () => {
  const {root,target,resident,gate,row,right}=street();
  const view=t=>landingView(root,t,16/9,resident).map(o=>o.id);
  assert.deepEqual(view(target),[gate.id,row.id]);
  assert.deepEqual(view({...target,arrivalYaw:Math.PI}),[row.id,right.id]);
  assert.equal(gate.visible,false);
  assert.equal(gate.layers.mask,0);
});

test('预编译采集完立即归还可见性和图层，异步期间不动场景树', async () => {
  const {root,gate}=street();
  let finish;
  const pending=withVisibleLeaves([gate],group=>{
    assert.deepEqual(group.children,[gate]);
    assert.equal(group.matrixWorldAutoUpdate,false);
    assert.equal(gate.visible,true);
    assert.equal(gate.layers.mask,1);
    assert.equal(gate.frustumCulled,false);
    assert.equal(gate.parent,root);
    return new Promise(resolve=>{finish=resolve;});
  });
  const check=()=>{
    assert.equal(gate.parent,root);
    assert.equal(gate.visible,false);
    assert.equal(gate.layers.mask,0);
    assert.equal(gate.frustumCulled,true);
  };
  check();
  finish();
  await pending;
  assert.throws(()=>withVisibleLeaves([gate],()=>{throw Error('unavailable');}),/unavailable/);
  check();
});

test('传送取消时中断分批上传，首批不会占住整条街的时间',async()=>{
  const {resident,add}=street();
  const jobs=Array.from({length:144},()=>add(28,11));
  let calls=0,active=true;
  const renderer={info:{memoryMap:resident},_geometries:{updateForRender(item){
    assert.equal(item.geometry,jobs[calls++].geometry);
    assert.ok(item.getAttributes().includes(item.geometry.attributes.position));
  }}};
  await sendLandingBuffers(renderer,jobs,()=>active,async()=>{active=false;});
  assert.ok(calls>0 && calls<=36);
});

test('使用游戏版本的几何管理器预传，首次绘制复用同一组缓冲，回收后能重新上传',async()=>{
  const {row}=street();
  const memoryMap=new Map();
  const info={memoryMap,memory:{geometries:0},render:{calls:0}};
  const backend={getBufferAttribute:a=>a.data||a};
  let allocated=0;
  const attributes={
    update(a,type){
      if (!memoryMap.has(a)) allocated++;
      memoryMap.set(a,type);
    },
    delete(a){memoryMap.delete(a);},
  };
  const manager=new Geometries(backend,attributes,info);
  const renderer={info,_geometries:manager};
  const send=()=>sendLandingBuffers(renderer,[row],()=>true,async()=>{});
  const g=row.geometry;
  await send();
  assert.equal(info.memory.geometries,1);
  assert.equal(memoryMap.size,Object.keys(g.attributes).length+1);
  assert.ok(memoryMap.has(g.index));
  const n=allocated;
  info.render.calls++;
  manager.updateForRender({geometry:g,material:row.material,getAttributes:()=>Object.values(g.attributes)});
  assert.equal(allocated,n);
  g.dispose();
  assert.equal(info.memory.geometries,0);
  assert.equal(memoryMap.size,0);
  info.render.calls++;
  await send();
  assert.equal(allocated,2*n);
  g.dispose();
});

test('落点镜头可先收集真实场景，早期离屏编译尚未完成也不阻塞',async()=>{
  const {root,target,resident,gate}=street();
  const camera={aspect:16/9};
  let finish,inspected=false;
  const renderer={
    info:{memoryMap:resident},backend:{isWebGPUBackend:true},
    compileAsync(group,cam){
      if(group===root){
        assert.equal(cam,camera);
        assert.equal(gate.visible,false);
        inspected=true;
        return Promise.resolve();
      }
      return new Promise(resolve=>{finish=resolve;});
    },
  };
  const early=prepareLanding(renderer,root,camera,root,target,()=>true,async()=>{});
  await Promise.resolve();
  assert.equal(typeof finish,'function');
  const mirror=[];
  const world={setWaterMirrorEnabled:enabled=>mirror.push(enabled)};
  const late=prepareLandingCamera(renderer,root,camera,world);
  assert.deepEqual(mirror,[false]);
  assert.equal(inspected,true);
  finish();
  await Promise.all([early,late]);
  assert.deepEqual(mirror,[false,true]);
  renderer.compileAsync=async()=>{ throw Error('interrupted'); };
  await assert.rejects(prepareLandingCamera(renderer,root,camera,world),/interrupted/);
  assert.deepEqual(mirror,[false,true,false,true]);
});

test('相同材质只预编一次，取消、缓存命中、降级和异常后都能继续传送',async()=>{
  const {target,root,gate,row,resident}=street();
  gate.material=row.material=new MeshBasicMaterial();
  let fail=true, compiles=0;
  const renderer={
    info:{memoryMap:resident},backend:{isWebGPUBackend:true},
    async compileAsync(group,camera,scene) {
      assert.equal(scene,root);
      assert.equal(group.children.length,1);
      compiles++;
      if (fail) throw Error('lost');
    },
  };
  const task=(active=true)=>prepareLanding(renderer,root,{aspect:16/9},root,target,()=>active,async()=>{});
  await task(false);
  assert.equal(compiles,0);
  await assert.rejects(task(),/lost/);
  assert.equal(gate.visible,false);
  fail=false;
  await task();
  assert.equal(compiles,2);
  resident.set(gate.geometry.attributes.position,{});
  resident.set(row.geometry.attributes.position,{});
  await task();
  resident.clear();
  renderer.backend.isWebGPUBackend=false;
  await task();
  assert.equal(compiles,2);
});

test('预测阶段合并同类店铺材质，真实镜头仍检查全部对象，保留不同布局和显式程序键',async()=>{
  const {root,target,gate,row,resident}=street();
  let count;
  const renderer={
    info:{memoryMap:resident},backend:{isWebGPUBackend:true},
    async compileAsync(group){ count=group.children.length; },
  };
  const camera={aspect:16/9};
  const forecast=()=>prepareLanding(renderer,root,camera,root,target,()=>true,async()=>{});
  gate.material.color.set(0x884421);
  assert.notEqual(row.material.uuid,gate.material.uuid);
  await forecast();
  assert.equal(count,1);
  await prepareLandingCamera(renderer,root,camera,{setWaterMirrorEnabled(){}});
  assert.equal(count,root.children.length);
  row.material.vertexColors=true;
  await forecast();
  assert.equal(count,2);
  row.material.vertexColors=false;
  row.material.customProgramCacheKey=()=>'wood';
  gate.material.customProgramCacheKey=()=>'brocade';
  await forecast();
  assert.equal(count,2);
});

test('起阵时推迟下一张路人贴图，保留当前角色，返回主卷或连续传送都能恢复',async()=>{
  const original=globalThis.createImageBitmap;
  const make=name=>({isTexture:true,image:{name,width:1024,height:512}});
  const first=make('甲'),second=make('乙'),hero=make('主角');
  const jobs=[];
  globalThis.createImageBitmap=async(img,opts)=>{
    jobs.push(img.name);
    if (img.name==='甲')pauseCrowdStreaming(true);
    return {width:opts.resizeWidth,height:opts.resizeHeight};
  };
  try {
    const pack=downscaleMaterialTextures([first,second],{mapMax:512,beforeResize:waitForCrowdStream});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(first.image.width,512);
    assert.equal(second.image.width,1024);
    await downscaleMaterialTextures(hero,{mapMax:768});
    assert.equal(hero.image.width,768);
    pauseCrowdStreaming(false);
    pauseCrowdStreaming(true);
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(jobs,['甲','主角']);
    pauseCrowdStreaming(false);
    await pack;
    assert.equal(second.image.width,512);
    assert.deepEqual(jobs,['甲','主角','乙']);
  } finally {
    pauseCrowdStreaming(false);
    if(original)globalThis.createImageBitmap=original;
    else delete globalThis.createImageBitmap;
  }
});
