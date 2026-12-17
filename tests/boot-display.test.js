import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { buildSection, finishBuild, yieldToPaintFrame } from '../src/world/build-sections.js';
import { consolidate, consolidateSteps, dedupeStaticMaterials, mergeEntriesDirect } from '../src/world/world-terrain-merge.js';
import { compileReporter, elapsedText, moduleProgress, startBootDisplay } from '../src/boot-display.js';

test('独显启动的脚本进度按已完成请求分组，打包版直接交给渲染器',()=>{
  assert.deepEqual([0,1,99,100,205,318,400,424,700].map(moduleProgress), [1,1,1,2,3,4,5,5,5]);
});

test('Startup timing includes navigation and compilation uses the actual item count',()=>{
  assert.equal(elapsedText(0),'00:00');
  assert.equal(elapsedText(59999),'00:59');
  assert.equal(elapsedText(131800),'02:11');
  const events=[];
  const notify=compileReporter(e=>events.push(e),86,96);
  notify({loaded:1,total:0});
  for (let i=1; i<=800; i++) notify({loaded:i,total:800});
  assert.ok(events.length>5 && events.length<=41);
  assert.equal(events.at(-1).percent,96);
  assert.match(events.at(-1).detail,/800 \/ 800$/);
  for(const [i,event] of events.entries()) {
    assert.ok(event.percent>(events[i-1]?.percent??86));
    const loaded=Number(event.detail.match(/(\d+) \/ 800$/)[1]);
    assert.equal(event.percent,86+10*loaded/800);
  }
});

test('进度数字、读屏和墨线使用同一百分比，任务完成前保留最后一格',()=>{
  const parts=new Map(), state={};
  const boot={
    querySelector(selector){
      if(!parts.has(selector))parts.set(selector,{textContent:'',isConnected:true});
      return parts.get(selector);
    },
    style:{setProperty:(key,value)=>{state[key]=value;}},
    setAttribute(key,value){state[key]=value;},
  };
  const update=startBootDisplay(boot);
  try{
    for(const [percent,want] of [[0,0],[55.499,55],[55.5,56],[84.5,85],[99.85,99],[100,100]]){
      update({percent,label:'江中倒影'});
      assert.equal(state['aria-valuenow'],String(want));
      assert.equal(state['aria-valuetext'],'江中倒影 '+want+'%');
      assert.equal(state['--boot-progress'],want+'%');
      assert.equal(parts.get('.boot-percent').textContent,want+'%');
    }
  }finally{update({percent:100});}
});

test('每批建城工作让浏览器绘制一帧，进入后台也能继续', async () => {
  const previous = globalThis.requestAnimationFrame;
  const previousCancel = globalThis.cancelAnimationFrame;
  try {
    const frames = [];
    globalThis.requestAnimationFrame = paint => frames.push(paint);
    const order = [];
    const ready = yieldToPaintFrame().then(() => order.push('build'));
    assert.equal(frames.length, 1);
    frames[0]();
    await Promise.resolve();
    order.push('paint');
    await ready;
    assert.deepEqual(order, ['paint', 'build']);
    assert.equal(frames.length, 1);
    globalThis.cancelAnimationFrame = id => order.push(id);
    await yieldToPaintFrame();
    assert.equal(order.at(-1), 2);
  } finally {
    if (previous) globalThis.requestAnimationFrame = previous;
    else delete globalThis.requestAnimationFrame;
    if (previousCancel) globalThis.cancelAnimationFrame = previousCancel;
    else delete globalThis.cancelAnimationFrame;
  }
});

test('Section milestones precede their work and leave the same result for synchronous tools',()=>{
  const log=[];
  function* work(){
    log.push('bridge');
    yield [.2,'建造街巷'];
    log.push('street');
    return 7;
  }
  const section=buildSection(work(),'city',25,55,'水城春晓','建造石桥');
  assert.equal(section.next().value.percent,25);
  assert.deepEqual(log,[]);
  assert.equal(section.next().value.percent,31);
  assert.deepEqual(log,['bridge']);
  assert.deepEqual(section.next(),{value:7,done:true});
  assert.equal(finishBuild(work()),7);
  assert.deepEqual(log,['bridge','street','bridge','street']);
});

test('Sliced static batches keep exact vertex, triangle, tint and culling data',()=>{
  function sample(){
    const root=new THREE.Group();
    const geometry=new THREE.BoxGeometry(.75,4,2);
    const swatches=[0x754320,0xc0af81,0x687666].map(color=>new THREE.MeshStandardMaterial({color}));
    for(let i=0;i<48;i++) {
      const obj=new THREE.Mesh(geometry,swatches[i%3]);
      obj.position.set(i*90,2*Math.sin(i),i%2?4:-3);
      obj.rotation.y=i*.1;
      root.add(obj);
    }
    return root;
  }
  function signature(root) {
    const result=[];
    root.traverse(obj=>{
      if(!obj.isMesh)return;
      const g=obj.geometry;
      const sphere=g.boundingSphere.clone();
      g.computeBoundingSphere();
      assert.deepEqual(sphere,g.boundingSphere);
      result.push([g.index.array,g.attributes.position.array,g.attributes.color?.array ?? obj.material.color.toArray()]);
    });
    return result;
  }
  const baseline=sample(),root=sample(),geometry=root.children[0].geometry;
  consolidate(baseline,new Set(),{palette:true});
  dedupeStaticMaterials(root);
  const steps=[...consolidateSteps(root,new Set(),{palette:true,deduped:true})];
  assert.ok(steps.length>=3 && steps.every((v,i)=>v>(steps[i-1]??0)&&v<1));
  const box=geometry.boundingBox.clone();
  geometry.computeBoundingBox();
  assert.deepEqual(box,geometry.boundingBox);
  const tiles=signature(root);
  assert.ok(tiles.length>1 && tiles.some(t=>t[2].length>3));
  assert.deepEqual(tiles,signature(baseline));
});

test('静态网格合批可混排原位、平移、非索引和多材质分段，输出数据独立',()=>{
  const pane=new THREE.PlaneGeometry(4,3);
  const flat=pane.toNonIndexed(),shift=new THREE.Matrix4().makeTranslation(9,2,1);
  const entries=[pane,pane,flat,pane].map((geom,i)=>({
    geom,start:i>1?3:0,count:i>1?3:6,
    me:i===1?shift.elements:new THREE.Matrix4().elements,
  }));
  const output=mergeEntriesDirect(entries);
  const vertex=new THREE.Vector3(),expected=new THREE.Vector3(),got=new THREE.Vector3();
  let offset=0;
  for(const {geom,start,count,me} of entries){
    const m=new THREE.Matrix4().fromArray(me);
    for(let j=start;j<start+count;j++){
      const src=geom.index?.getX(j)??j,dst=output.index.getX(offset++);
      vertex.fromBufferAttribute(geom.attributes.position,src);
      expected.copy(vertex).applyMatrix4(m);
      got.fromBufferAttribute(output.attributes.position,dst);
      assert.ok(expected.distanceTo(got)<1e-5);
      assert.equal(output.attributes.uv.getX(dst),geom.attributes.uv.getX(src));
      assert.equal(output.attributes.normal.getZ(dst),geom.attributes.normal.getZ(src));
    }
  }
  assert.equal(offset,output.index.count);
  output.attributes.position.setX(0,83);
  assert.equal(pane.attributes.position.getX(0),-2);
});

test('Static material cache is local, respects exclusions and supplies UVs on every geometry',()=>{
  const root=new THREE.Group(),one=new THREE.MeshBasicMaterial(),two=one.clone(),three=one.clone();
  const other=one.clone();
  other.userData.noDedupe=true;
  one.map=two.map=three.map=other.map=new THREE.Texture();
  for(const m of [one,two,two,three,other]){
    const g=new THREE.BoxGeometry();
    g.deleteAttribute('uv');
    root.add(new THREE.Mesh(g,m));
  }
  const [a,b,c,d,e]=root.children;
  dedupeStaticMaterials(root,new Set([d]));
  assert.equal(b.material,a.material);
  assert.equal(c.material,a.material);
  assert.equal(d.material,three);
  assert.equal(e.material,other);
  assert.ok(a.geometry.attributes.uv && b.geometry.attributes.uv && c.geometry.attributes.uv);
  assert.equal(d.geometry.attributes.uv,undefined);
  three.color.set(0x879651);
  dedupeStaticMaterials(root);
  assert.notEqual(d.material,a.material);
  three.color.copy(one.color);
  dedupeStaticMaterials(root);
  assert.equal(d.material,a.material);
});
