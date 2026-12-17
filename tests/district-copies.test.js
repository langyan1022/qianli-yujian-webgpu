import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {districtCopies} from '../src/bianliang/district-copies.js';
import {staticCopies} from '../src/world/static-copies.js';
import {artworkCopies} from '../src/bianliang/artwork-copies.js';
import {cityPanorama} from '../src/bianliang/city-panorama.js';
import {processionBatches} from '../src/bianliang/procession-batches.js';

test('转身前小批预置静态几何。移动与显存紧张时停止，剔除动态和已驻留的网格',()=>{
  const camera=new T.PerspectiveCamera();
  const memoryMap=new WeakMap(),memory={attributesSize:0,indexAttributesSize:0,total:0};
  const uploads=[],keep=[];
  const renderer={backend:{isWebGPUBackend:true},info:{memoryMap,memory}};
  const add=d=>new T.Mesh(new T.PlaneGeometry(7,5,d,d));
  const small=add(45),big=add(224),loaded=add(60),dynamic=add(45);
  dynamic.geometry.attributes.uv.setUsage(T.DynamicDrawUsage);
  memoryMap.set(loaded.geometry.attributes.position,{});
  const view={surroundings(c,include){
    include(small,320);include(big,22);include(dynamic,58);include(loaded,104);
  }};
  assert.equal(cityPanorama(renderer,view),undefined);
  renderer._geometries={initGeometry(){},updateForRender(item){
    assert.ok(item.getAttributes().includes(item.geometry.attributes.position));
    uploads.push(item.geometry);
    memoryMap.set(item.geometry.attributes.position,{});
  }};
  const stage=cityPanorama(renderer,view,g=>keep.push(g));
  for(let j=0;j<20;j++){camera.position.x+=150;stage(camera);}
  assert.equal(uploads.length,0);
  for(let j=0;j<7;j++)stage(camera);
  assert.equal(uploads.length,1);
  assert.equal(uploads[0],big.geometry);
  memory.total=2250*1048576;
  for(let j=0;j<10;j++)stage(camera);
  assert.equal(uploads.length,1);
  memory.total=0;
  for(let j=0;j<10;j++)stage(camera);
  assert.deepEqual(uploads,[big.geometry,small.geometry]);
  assert.deepEqual(keep,uploads);
  camera.position.z+=800;
  for(let j=0;j<16;j++)stage(camera);
  assert.equal(uploads.length,2);
});

test('画卷直达后只卸载旧街区，保护新镜头、近邻和水面刚引用的网格',()=>{
  const root=new T.Group(),camera=new T.PerspectiveCamera();
  const memoryMap=new WeakMap(),released=[];
  function place(x){
    const m=new T.Mesh(new T.PlaneGeometry(8,8,50,50));
    m.position.x=x;
    memoryMap.set(m.geometry.attributes.position,{size:32000});
    m.geometry.addEventListener('dispose',()=>released.push(x));
    root.add(m);
    return m;
  }
  const from=place(0),mirror=place(130),next=place(1900),near=place(2400);
  root.updateMatrixWorld();
  const cache=staticCopies(root,{backend:{isWebGPUBackend:true},info:{memoryMap}},{reach:517});
  cache.trim(camera);
  from.onBeforeRender(null,null,camera,from.geometry);
  cache.trim(camera);
  camera.position.x=1900;
  for(const m of [next,mirror])m.onBeforeRender(null,null,camera,m.geometry);
  assert.equal(cache.trim(camera,true),1);
  assert.deepEqual(released,[0]);
  assert.equal(near.geometry.attributes.position.count,2601);
  assert.equal(from.geometry.attributes.position.count,2601);
});

test('装裱和书稿远处退还显存，过门前恢复原图，共用的贴图始终保留',()=>{
  const root=new T.Group(),camera=new T.PerspectiveCamera();
  const memoryMap=new Map(),released=[];
  const renderer={info:{memoryMap},backend:{isWebGPUBackend:true},initTexture(t){memoryMap.set(t,{});}};
  function exhibit(x,name='palace-manuscripts',map=new T.Texture({width:1024,height:640})){
    const m=new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial({map}));
    m.position.x=x;
    m.name=name;
    renderer.initTexture(map);
    map.addEventListener('dispose',()=>{released.push(x);memoryMap.delete(map);});
    root.add(m);
    return m;
  }
  const inks=exhibit(980),canvas=inks.material.map.image,copied=exhibit(2200);
  exhibit(1000,'nearby-sign',copied.material.map);
  const painted=exhibit(1030);
  root.updateMatrixWorld(true);
  const scan=artworkCopies(root,renderer);
  for(let i=0;i<137;i++){
    painted.onBeforeRender();
    scan(camera);
  }
  assert.deepEqual(released,[980]);
  camera.position.x=850;
  scan(camera);
  assert.equal(inks.material.map.image,canvas);
  assert.ok(memoryMap.has(inks.material.map));
  assert.ok(memoryMap.has(copied.material.map));
});

test('汴京落地后分批卸载预热的远景，保留整片视野，跨区后重新计时',()=>{
  const scene=new T.Group(),camera=new T.PerspectiveCamera();
  const memoryMap=new WeakMap(),disposed=[];
  function place(x,name){
    const g=new T.PlaneGeometry(3,3,36,36);
    const m=new T.Mesh(g);
    memoryMap.set(g.attributes.position,{});
    g.addEventListener('dispose',()=>{
      disposed.push(name);
      memoryMap.delete(g.attributes.position);
    });
    m.position.x=x;
    scene.add(m);
    return m;
  }
  const view=place(750,'street'),near=place(100,'door');
  const reflected=place(1600,'water'),caster=place(1550,'shadow');
  caster.castShadow=true;
  for(let i=0;i<60;i++)place(2000+i,i);
  scene.updateMatrixWorld(true);
  const trim=districtCopies(scene,{backend:{isWebGPUBackend:true},info:{memoryMap}});
  // When the opening is skipped, the first draw already belongs to the street.
  view.onBeforeRender(null,null,camera,view.geometry);
  trim(camera);
  trim(camera);
  assert.deepEqual(disposed,[]);
  for(let i=0;i<5;i++){
    const n=disposed.length;
    reflected.onBeforeRender(null,null,camera,reflected.geometry);
    caster.onBeforeShadow();
    trim(camera);
    assert.ok(disposed.length-n<=24);
  }
  assert.equal(disposed.length,60);
  assert.ok(disposed.every(Number.isInteger));
  assert.ok(memoryMap.has(near.geometry.attributes.position));
  camera.rotation.y=Math.PI;
  for(let i=0;i<10;i++)trim(camera);
  assert.equal(disposed.length,60);
  view.onBeforeRender(null,null,camera,view.geometry);
  trim(camera);
  camera.position.x=-900;
  for(let i=0;i<6;i++){
    reflected.onBeforeRender(null,null,camera,reflected.geometry);
    caster.onBeforeShadow();
    trim(camera);
  }
  assert.deepEqual(disposed.slice(60).sort(),['door','street']);
});

test('Distant copies are dropped only when unused by all views and the underlying buffers are not shared',()=>{
  const scene=new T.Group(),camera=new T.PerspectiveCamera();
  const memoryMap=new WeakMap(),disposed=[];
  function place(x,name){
    const geo=new T.PlaneGeometry(5,5,48,48);
    const mesh=new T.Mesh(geo);
    mesh.position.x=x;
    geo.addEventListener('dispose',()=>{
      disposed.push(name);
      memoryMap.delete(geo.attributes.position);
    });
    memoryMap.set(geo.attributes.position,{size:28000});
    scene.add(mesh);
    return mesh;
  }
  const close=place(230,'close'),remote=place(900,'remote'),reflection=place(-900,'water');
  const caster=place(-800,'shadow');
  caster.castShadow=true;
  const a=place(800,'shared'),b=place(820,'shared-two');
  b.geometry.setAttribute('uv',a.geometry.attributes.uv);
  let hits=0;
  reflection.onBeforeRender=()=>hits++;
  scene.updateMatrixWorld(true);
  const trim=districtCopies(scene,{backend:{isWebGPUBackend:true},info:{memoryMap}});
  for(let j=0;j<85;j++){
    reflection.onBeforeRender(null,null,camera,reflection.geometry);
    caster.onBeforeShadow();
    trim(camera);
  }
  assert.equal(hits,85);
  assert.deepEqual(disposed,['remote']);
  assert.ok(memoryMap.has(close.geometry.attributes.position));
  assert.ok(remote.geometry.attributes.position.array.length>6000);
  camera.rotation.y=Math.PI;
  for(let j=0;j<100;j++)trim(camera);
  assert.deepEqual(disposed,['remote']);
  camera.position.x=460;
  for(let j=0;j<58;j++)trim(camera);
  assert.deepEqual([...disposed].sort(),['remote','shadow','water']);
});

test('随队移动的长杆和华盖保留阴影分档，单独变更时立即恢复原绘制',()=>{
  const root=new T.Group(),material=new T.MeshStandardMaterial();
  const poles=Array.from({length:4},()=>{
    const pole=new T.Mesh(new T.CylinderGeometry(.04,.037,4.6,8),material);
    pole.castShadow=true;
    root.add(pole);
    return pole;
  });
  const group=processionBatches(root);
  const {mesh}=group.batches[0];
  root.updateMatrixWorld(true);
  group.update();
  assert.ok(mesh.visible&&mesh.castShadow);
  poles[2].castShadow=false;
  group.update();
  assert.ok(!mesh.visible&&poles.every(p=>p.layers.isEnabled(0)));
  poles.forEach(p=>{p.castShadow=false;});
  group.update();
  assert.ok(mesh.visible&&!mesh.castShadow&&poles.every(p=>!p.layers.isEnabled(0)));
});

test('Consolidated procession pieces follow their own animated parents, names, sides and visibility',()=>{
  const root=new T.Group(),parts=[],edge=new T.MeshStandardMaterial();
  root.position.x=75;
  const front=new T.MeshStandardMaterial(),side=[edge,edge,edge,edge,front,edge];
  for(let i=0;i<5;i++){
    const parent=new T.Group(),mesh=new T.Mesh(new T.BoxGeometry(.4,.8,.05),side);
    parent.position.z=2*i;
    mesh.position.y=1.6;
    parent.add(mesh);
    parts.push(parent);
    root.add(parent);
  }
  const special=parts[4].children[0];
  special.geometry.translate(0,.3,0);
  const tracked=processionBatches(root);
  assert.equal(tracked.batches.length,1);
  const {mesh}=tracked.batches[0];
  assert.equal(mesh.geometry.groups.length,3);
  assert.equal(mesh.geometry.groups[1].materialIndex,4);
  assert.ok(special.layers.isEnabled(0));
  assert.equal(parts[0].children[0].layers.isEnabled(0),false);
  parts[0].visible=false;
  parts[1].rotation.z=.35;
  root.updateMatrixWorld(true);
  tracked.update();
  assert.equal(mesh.count,3);
  const pose=new T.Matrix4();
  mesh.getMatrixAt(0,pose);
  pose.premultiply(mesh.matrixWorld);
  const actual=parts[1].children[0].matrixWorld.elements;
  assert.ok(pose.elements.every((n,i)=>Math.abs(n-actual[i])<1e-5));
  for(const part of parts)part.visible=false;
  tracked.update();
  assert.equal(mesh.visible,false);
});
