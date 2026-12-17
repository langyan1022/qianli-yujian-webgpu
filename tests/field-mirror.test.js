import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {fieldMirror,drawFieldImage,rippleStamps} from '../src/world/field-mirror.js';
import {fieldImage,fieldMix} from '../src/tsl/field-reflection.js';
import {wadingBoots} from '../src/world/field-wading.js';

test('踏入田间的靴子分别打湿，踩木栈和跳过水面时保持干燥',()=>{
  const {levels,step}=wadingBoots();
  const fields={sample:x=>x<0?1:-Infinity};
  const sole=(name,x,y)=>({
    bone:{name,matrixWorld:new THREE.Matrix4().makeTranslation(x,y,0)},
    points:Array.from({length:18},()=>new THREE.Vector3()),
  });
  const left=sole('LeftFoot',-1,.927),right=sole('RightFoot',1,.923),soles=[left,right];
  step(soles,fields,.02,false);
  assert.equal(levels.lengthSq(),0);
  step(soles,fields,.02,true);
  assert.ok(Math.abs(levels.x-.105)<1e-5);
  assert.equal(levels.z,1);
  assert.equal(levels.w,0);
  left.bone.matrixWorld.makeTranslation(-1,1.128,0);
  const wet=levels.clone();
  step(soles,fields,0,true);
  assert.ok(levels.equals(wet));
  step(soles,fields,3,true);
  assert.ok(levels.z<.72&&levels.z>.5);
  step(soles,fields,50,true);
  assert.equal(levels.lengthSq(),0);
});


test('涟漪由触水与涉水带出，静止、暂停和离开水面后不重复生成',()=>{
  const foot={},hand={};
  const rings=[new THREE.Vector4(0,0,0,0),new THREE.Vector4(0,0,0,0)];
  const ripple=rippleStamps(rings);
  ripple.contact(foot,8,11,.168);
  assert.equal(ripple.total,0);
  ripple.contact(foot,8,11,.007);
  for(let i=0;i<48;i++){
    ripple.contact(foot,8+Math.sin(i)*.025,11,.003);
    ripple.tick(1/60);
  }
  assert.equal(ripple.total,1);
  assert.ok(rings[0].z>.52&&rings[0].w>0);
  const saved=rings[0].clone();
  ripple.tick(0);
  assert.ok(rings[0].equals(saved));
  ripple.contact(hand,8,11,-.017);
  ripple.contact(foot,8,11.18,-.003);
  assert.equal(ripple.total,3);
  ripple.contact(hand,8,11,.163);
  ripple.contact(hand,8,11,-.014);
  assert.equal(ripple.total,4);
  ripple.tick(1.5);
  assert.ok(rings.every(r=>r.w===0));
});

test('背对池塘时跳过整次倒影，回头后同一处平台不重复翻转或偏移',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(57,1.57,.04,300);
  camera.position.set(0,2.7,4);
  const pond={x:0,z:-6,water:1,banks:[[[-3,-9],[3,-3]]],trees:[],
    stage:{x:.8,y:1.19,z:-6,yaw:.62,kit:{geom:new THREE.BoxGeometry()}}};
  const mirror=fieldMirror(scene,{mulberryPonds:[pond]},[],null,{root:new THREE.Group()});
  let draws=0;
  const renderer={
    autoClear:true,initRenderTarget(){},getRenderTarget:()=>null,setRenderTarget(){},
    getClearAlpha:()=>1,getClearColor:c=>c,setClearColor(){},
    render(s){
      draws++;
      assert.equal(s.children.length,1);
      const e=s.children[0].matrixWorld.elements;
      assert.ok(Math.abs(e[13]-.81)<1e-6&&e[5]===-1);
    },
  };
  for(const z of [20,-6,-4,42]){
    camera.lookAt(0,1,z);
    mirror.render(renderer,camera);
    assert.equal(mirror.stats.ponds,z>0?0:1);
  }
  assert.equal(draws,2);
  assert.equal(fieldMix.value,0);
});

test('抵达稻田时提前准备背后水面的倒影，失败也归还目标和角色层级',async()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
  const hero=new THREE.Group(),body=new THREE.SkinnedMesh(new THREE.BoxGeometry());
  hero.add(body);
  scene.add(hero);
  const water={riceWork:[{x:0,z:18,water:2,banks:[[[0,18],[4,23]]]}]};
  const mirror=fieldMirror(scene,water,[],hero,null);
  const old={};
  let current=old,held,attempts=0;
  const renderer={getRenderTarget:()=>current,setRenderTarget:x=>{current=x;},
    async compileAsync(s,c){
      held=s;
      attempts++;
      assert.equal(c,camera);
      assert.equal(current,fieldImage);
      assert.equal(s.children.length,1);
      assert.equal(s.children[0].geometry,body.geometry);
      throw Error('interrupted');
    }
  };
  await assert.rejects(mirror.prepare(renderer,camera),/interrupted/);
  assert.equal(current,old);
  assert.equal(held.children.length,0);
  assert.equal(body.parent,hero);
  assert.equal(mirror.stats.actors,0);
  camera.position.z=300;
  await mirror.prepare(renderer,camera);
  assert.equal(attempts,1);
});

test('同一相机下不同水位各自翻转人物，倒影渲染出错时恢复原渲染目标和清屏色',()=>{
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(67,1.42,.04,250);
  camera.position.set(21,5.5,37);
  camera.lookAt(21,3,28);
  const ground={riceWork:[{x:21,z:28,banks:[[[17,22],[25,34]]]}],fields:{sample:(x)=>x<21?3:3.61}};
  const hero=new THREE.Group();
  const village=new THREE.Group(),crowd=new THREE.Group();
  crowd.name='village-human-skinned-laborer';
  const holder=new THREE.Group();
  const skin=()=>new THREE.SkinnedMesh(new THREE.BoxGeometry(.32,1.7,.27));
  hero.position.set(19,3.034,27);hero.add(skin());
  holder.position.set(23,3.637,30);holder.add(skin());
  crowd.add(holder);village.add(crowd);scene.add(hero,village);
  scene.updateMatrixWorld(true);
  const mirror=fieldMirror(scene,ground,[],hero,{root:village});
  const color=new THREE.Color(0x923843),target={};
  let current=target,clear=color.clone(),alpha=.8,captures=0,fail=false;
  const renderer={
    autoClear:false,initRenderTarget(){},getRenderTarget:()=>current,setRenderTarget:t=>{current=t;},
    getClearAlpha:()=>alpha,getClearColor:c=>c.copy(clear),
    setClearColor(c,a){clear.set(c);alpha=a;},
    render(s,c){
      captures++;
      assert.equal(c,camera);
      assert.equal(current,fieldImage);
      assert.equal(s.children.length,2);
      assert.ok(Math.abs(s.children[0].matrixWorld.elements[13]-2.966)<1e-6);
      assert.ok(Math.abs(s.children[1].matrixWorld.elements[13]-3.583)<1e-6);
      if(fail)throw Error('draw failed');
    },
  };
  drawFieldImage(renderer,scene,camera);
  assert.equal(fieldMix.value,1);
  assert.equal(mirror.stats.actors,2);
  assert.equal(mirror.stats.captures,1);
  assert.equal(holder.children[0].matrixWorld.elements[13],3.637);
  assert.equal(hero.children[0].matrixWorld.elements[13],3.034);
  fail=true;
  assert.throws(()=>drawFieldImage(renderer,scene,camera),/draw failed/);
  assert.equal(current,target);
  assert.ok(clear.equals(color)&&alpha===.8&&!renderer.autoClear);
  camera.position.z+=70;
  drawFieldImage(renderer,scene,camera);
  assert.equal(fieldMix.value,0);
  assert.equal(captures,2);
});
