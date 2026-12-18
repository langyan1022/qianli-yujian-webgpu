import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import { displayOptions,displayPreference,renderRatio,highDensityAA,realmAddress,fitDisplay,watchScreen } from '../src/display-mode.js';
import { precompileObjectAsync, registerActiveWebGPUContext } from '../src/tsl/webgpu-core.js';
import { riverbankPool } from '../src/world/riverbank-pool.js';
import { reserveView } from '../src/tsl/view-warmup.js';
import { StableLighting } from '../src/tsl/stable-lights.js';
import { compactShading } from '../src/world/static-shading.js';
import { parkScroll } from '../src/world/park-scroll.js';

test('Scaled 4K desktops keep auto caps, or opt into native pixels in every portal',()=>{
  const search='?secret=x&resolution=native&aa=msaa';
  const screen=displayOptions(search);
  assert.deepEqual(screen,{native:true,msaa:true});
  assert.equal(2560*renderRatio(1.5,1.1,screen.native),3840);
  assert.equal(2560*renderRatio(1.5,1.1,displayOptions('').native),2816);
  assert.equal(realmAddress('./island.html',search),'./island.html?resolution=native&aa=msaa');
  assert.equal(realmAddress('./city.html?v=1',search),'./city.html?v=1&resolution=native&aa=msaa');
  assert.equal(realmAddress('./city.html?v=1','?gpu=dedicated'),'./city.html?v=1');
  assert.equal(highDensityAA(2560,1440,1.1,false),true);
  assert.equal(highDensityAA(3840,2160,1,true),false);
  assert.equal(highDensityAA(1920,1080,1,false),false);
});

test('画质菜单的原生选项可以恢复，明确的启动参数覆盖已存档位，传送只转发有效选项',()=>{
  assert.deepEqual(displayPreference('',null),{level:null,native:false});
  assert.deepEqual(displayPreference('','native'),{level:'high',native:true});
  assert.deepEqual(displayPreference('?resolution=native','low'),{level:'high',native:true});
  assert.deepEqual(displayPreference('?quality=high','native'),{level:'high',native:false});
  assert.deepEqual(displayPreference('?quality=medium&resolution=native','high'),{level:'medium',native:false});
  assert.equal(realmAddress('./city.html','?token=x&aa=msaa',true),'./city.html?resolution=native&aa=msaa');
  assert.equal(realmAddress('./island.html','?resolution=native',false),'./island.html');
});

test('窗口尺寸不变时跨屏切换缩放仍更新分辨率，重复 resize 不再重建画布',()=>{
  const host=new EventTarget(),abort=new AbortController(),seen=[];
  host.devicePixelRatio=1;
  const renderer={
    ratio:1,domElement:{width:2560,height:1440},getPixelRatio(){return this.ratio;},
    setDrawingBufferSize(w,h,dpr){
      this.ratio=dpr;
      this.domElement.width=Math.floor(w*dpr);
      this.domElement.height=Math.floor(h*dpr);
      seen.push([this.domElement.width,this.domElement.height]);
    },
  };
  let calls=0;
  const resize=()=>{calls++;fitDisplay(renderer,2560,1440,1.1,true,host.devicePixelRatio);};
  const checkDensity=watchScreen(resize,abort.signal,host);
  for(const ratio of [1.5,1,1.5]){
    host.devicePixelRatio=ratio;
    checkDensity();
    checkDensity();
    host.dispatchEvent(new Event('resize'));
    checkDensity();
  }
  assert.deepEqual(seen,[[3840,2160],[2560,1440],[3840,2160]]);
  assert.equal(calls,6);
  assert.equal(fitDisplay(renderer,2560,1440,1.1,false,1.5),true);
  assert.deepEqual(seen.at(-1),[2816,1584]);
  abort.abort();
  host.devicePixelRatio=1;
  checkDensity();
  host.dispatchEvent(new Event('resize'));
  assert.equal(calls,6);
});

test('Lighting bindings stay fixed as independently allocated material IDs pass scene light IDs',()=>{
  const sun={id:200,isNode:true},lamp={id:100,isNode:true};
  const system=new StableLighting();
  const scene=new T.Scene(),lights=system.getNode(scene);
  lights.setLights([sun,lamp]);
  for(const id of [2,102,201,150002]){
    const environment={id,isNode:true},ao={id:id+1,isNode:true};
    const builder={context:{materialLightings:[environment,ao]},getDataFromNode:()=>({})};
    assert.deepEqual(lights.setupLightsNode(builder),[environment,ao,lamp,sun]);
    assert.equal(system.getNode(scene),lights);
  }
  system.dispose();
});

test('Prewarm only distinguishes capacity for UBOs, restores empty batches, and retries failed compiles',async()=>{
  const geo=new T.BoxGeometry(), mat=new T.MeshStandardMaterial(), compiled=[];
  const renderer={isRenderer:true,backend:{device:{limits:{maxUniformBufferBindingSize:256}}},async compileAsync(mesh){
    assert.equal(mesh.count,1);
    compiled.push(mesh.instanceMatrix.count);
    if(compiled.length===1) throw new Error('retry');
  }};
  registerActiveWebGPUContext(renderer,new T.Scene(),new T.PerspectiveCamera());
  for(const capacity of [2,2,4,6])await precompileObjectAsync(new T.InstancedMesh(geo,mat,capacity));
  assert.deepEqual(compiled,[2,2]);
  for(let i=0;i<5;i++)geo.setAttribute('input'+i,new T.BufferAttribute(new Float32Array(24),1));
  for(const capacity of [2,2,2,4,5,6]){
    const mesh=new T.InstancedMesh(geo,mat,capacity);
    mesh.count=0;
    await precompileObjectAsync(mesh);
    assert.equal(mesh.count,0);
    assert.equal(geo.drawRange.count,Infinity);
  }
  assert.deepEqual(compiled,[2,2,2,4,5]);
});

test('The skyline alternate is reserved even when its bounds have not been computed yet',()=>{
  const root=new T.Group(),pagoda=new T.Group(),camera=new T.PerspectiveCamera();
  const far=new T.Mesh(new T.BoxGeometry(3,7,3));
  root.add(pagoda);
  pagoda.name='pagoda-skyline';
  pagoda.add(far);
  pagoda.visible=false;
  pagoda.position.x=790;
  root.updateMatrixWorld();
  const restore=reserveView(root,camera,(o,m)=>m.uuid,240);
  assert.ok(pagoda.visible&&!far.frustumCulled);
  restore();
  assert.ok(!pagoda.visible&&far.frustumCulled);
});

test('empty woodland batches stage bark and shoots even before the first tree enters view',()=>{
  const root=new T.Group(),camera=new T.PerspectiveCamera();
  const models=['alderBark','alderLeaves'].map(id=>{
    const o=new T.InstancedMesh(new T.PlaneGeometry(),undefined,48);
    o.name='understory-'+id;
    o.visible=o.frustumCulled=false;
    o.userData.woodlandBatch=true;
    o.count=0;
    root.add(o);
    return o;
  });
  const restore=reserveView(root,camera,(_,m)=>m.uuid,240);
  assert.ok(models.every(m=>m.visible && m.count===1 && m.boundingSphere===null));
  restore();
  assert.ok(models.every(m=>!m.visible && m.count===0));
});

test('无柳树入镜时先准备河岸的树干和枝叶，完成后归还原有的空批次',()=>{
  const root=new T.Group(),camera=new T.PerspectiveCamera();
  const bank=riverbankPool(root,'longxu','stream');
  bank.place(bank.willow,510,11,5,0,1,1,0xd4e5bb);
  const update=bank.install();
  update(camera.position);
  const idle=()=>root.children.every(o=>o.count===0 && !o.visible && o.frustumCulled);
  assert.ok(idle());
  const restore=reserveView(root,camera,(_,mat)=>mat.uuid,480);
  const staged=root.children.filter(o=>o.visible);
  assert.equal(new Set(staged.map(o=>o.material)).size,2);
  assert.ok(staged.every(o=>o.count===1 && !o.frustumCulled && !o.userData.reflectionDetail));
  restore();
  assert.ok(idle());
  update(new T.Vector3(260,80,5));
  const far=root.getObjectByName('longxu-willow-branches-distant');
  assert.ok(far.visible && far.count===1 && far.boundingSphere.center.x>500);
});

test('Reserve near and dormant pooled batches, leave distant and shadow-only objects alone',()=>{
  const root=new T.Group(), group=new T.Group(), camera=new T.PerspectiveCamera();
  root.add(group);
  group.visible=false;
  const near=new T.Mesh(new T.BoxGeometry()), far=new T.Mesh(new T.BoxGeometry());
  const shadow=new T.Mesh(new T.BoxGeometry()), pooled=new T.InstancedMesh(new T.BoxGeometry(),undefined,5);
  group.add(near,far,shadow,pooled);
  pooled.count=0;
  pooled.userData.villageCraft=true;
  shadow.layers.set(29);
  for(const o of group.children){o.geometry.computeBoundingSphere();o.visible=false;}
  far.position.z=-400;
  root.updateMatrixWorld(true);
  const restore=reserveView(root,camera,(o,m)=>m.uuid,240);
  assert.ok(group.visible && near.visible && !near.frustumCulled && pooled.visible);
  assert.ok(!shadow.visible && !far.visible);
  assert.equal(pooled.count,1);
  restore();
  assert.equal(pooled.count,0);
  assert.equal(group.visible,false);
  assert.ok(group.children.every(o=>!o.visible && o.frustumCulled));
  assert.throws(()=>reserveView(root,camera,o=>{if(o===pooled)throw Error('stop');return o.uuid;},200));
  assert.equal(group.visible,false);
  assert.equal(near.visible,false);
});

test('Static shading leaves positions, UVs, HDR values, animated data and source buffers intact',()=>{
  const g=new T.BoxGeometry(),{uv,position,normal}=g.attributes;
  const a=new T.Float32BufferAttribute(Array(position.count*3).fill(1.125),3);
  g.setAttribute('color',a);
  compactShading(g);
  assert.equal(g.attributes.uv,uv);
  assert.equal(g.attributes.position,position);
  assert.equal(g.attributes.color.getY(0),1.125);
  assert.equal(a.array.BYTES_PER_ELEMENT,4);
  assert.equal(g.attributes.normal.getX(0),normal.getX(0));
  if(globalThis.Float16Array)assert.equal(g.attributes.normal.array.byteLength,normal.array.byteLength/2);
  const actor=new T.BoxGeometry();
  actor.morphAttributes.position=[actor.attributes.position.clone()];
  const initial=actor.attributes.normal;
  compactShading(actor);
  assert.equal(actor.attributes.normal,initial);
});

test('Realm entry releases cold copies once and preserves shared and in-view resources',()=>{
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(50,1,.1,150);
  const texture=()=>new T.Texture({width:1024,height:1024});
  const own=texture(),shared=texture(),buffer=new T.RenderTarget(1024,1024);
  const warm=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:shared}));
  warm.position.z=-6;
  const cold=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:shared,normalMap:own,roughnessMap:buffer.texture}));
  cold.position.z=6;
  const other=cold.clone();
  const reused=new T.Mesh(new T.BufferGeometry().setAttribute('position',warm.geometry.attributes.position));
  reused.visible=false;
  scene.add(cold,warm,other,reused);
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  const memoryMap=new WeakMap(),released=[];
  for(const res of [own,shared,buffer.texture,cold.geometry,warm.geometry,reused.geometry]){
    memoryMap.set(res.attributes?.position||res,{size:4194304});
    res.addEventListener('dispose',()=>released.push(res));
  }
  const sizes=[],renderer={backend:{isWebGPUBackend:true},info:{memoryMap},setSize:(...d)=>sizes.push(d)};
  parkScroll(renderer,scene,camera,{releaseTargets(){sizes.push('targets');}});
  assert.deepEqual(sizes,['targets',[1,1,false]]);
  assert.deepEqual(released,[cold.geometry,own]);
  assert.equal(cold.geometry.attributes.position.count,24);
  assert.equal(scene.children.length,4);
  let cleared=0;
  renderer.clear=()=>{cleared++;};
  released.length=0;
  parkScroll(renderer,scene,camera,{releaseTargets(){}},{retainView:false});
  assert.equal(cleared,1);
  assert.ok(released.includes(warm.geometry)&&released.includes(shared));
  assert.equal(released.filter(r=>r===shared).length,1);
  assert.ok(!released.includes(buffer.texture));
  assert.equal(warm.geometry.attributes.position.count,24);
});
