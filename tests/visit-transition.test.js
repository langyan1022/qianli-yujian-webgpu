import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createVisitTransition} from '../src/visit-transition.js';
import {prepareVisitMaterials} from '../src/tsl/webgpu-core.js';

function simulatedDocument(t) {
  const old=globalThis.document;
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document;});
  const nodes=[];
  globalThis.document={
    createElement(type) {
      const el={type,open:false,setAttribute(){},append(){},addEventListener(){},
        showModal(){this.open=true;},close(){this.open=false;},remove(){this.removed=true;}};
      nodes.push(el);
      return el;
    },
    body:{appendChild(){}},
  };
  return nodes;
}

test('首次游历等新画面提交完成才交还操作，重复游览无需再次预热',async t=>{
  const nodes=simulatedDocument(t);
  const frames=[];
  let unblock;
  const done=new Promise(resolve=>unblock=resolve);
  const visit=createVisitTransition({
    paint:()=>frames.push('paint'),
    prepare:()=>frames.push('place'),
    compile:fn=>{fn({loaded:1,total:5});assert.match(nodes[2].textContent,/1 \/ 5/);frames.push('compile');},
    draw:()=>frames.push('draw'),
    ready:()=>{frames.push('submit');return done;},
    pause:()=>frames.push('pause'),
  });
  const go=id=>visit.visit(id,'竹村茶户',()=>frames.push('move'),()=>frames.push('notify'));
  const pending=go('tea');
  assert.equal(visit.busy,true);
  visit.requestPause();
  await go('another');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(nodes[0].open,true);
  assert.deepEqual(frames,['move','paint','place','compile','paint','draw','submit']);
  unblock();
  await pending;
  assert.equal(visit.busy,false);
  assert.equal(nodes[0].open,false);
  assert.equal(nodes[0].removed,true);
  assert.deepEqual(frames.slice(-2),['pause','notify']);
  frames.length=0;
  await go('tea');
  assert.deepEqual(frames,['move','notify']);
});

test('离开桥区后重访会等衣料，再次传送后重新准备已释放的街区',async t=>{
  const nodes=simulatedDocument(t);
  let resident=false,n=0,finish;
  const ready=new Promise(resolve=>{finish=resolve;});
  const visit=createVisitTransition({
    paint(){},prepare(){},compile(){n++;},draw(){},ready(){},
    resident:id=>id!=='lizhu'||resident,
    waitForScene:id=>id==='lizhu'?{label:'正在准备衣料',ready}:null,
  });
  const go=()=>visit.visit('lizhu','骊珠廊桥',()=>{},()=>{});
  const pending=go();
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(visit.busy);
  assert.equal(nodes[2].textContent,'正在准备衣料');
  finish();
  await pending;
  await go();
  assert.equal(n,2);
  resident=true;
  await go();
  assert.equal(n,2);
  visit.invalidate();
  await go();
  assert.equal(n,3);
});

test('游历预热失败仍还原江面，按需绘制时允许再次访问',async t=>{
  const nodes=simulatedDocument(t);
  const states=[];
  let calls=0,draws=0;
  t.mock.method(console,'warn',()=>{});
  const world={setWaterMirrorEnabled:v=>states.push(v)};
  const renderer={backend:{isWebGPUBackend:true},compileAsync(){calls++;throw Error('fallback');}};
  const visit=createVisitTransition({
    paint:()=>{},prepare:()=>{},draw:()=>{draws++;},
    compile:fn=>prepareVisitMaterials(renderer,{}, {},world,fn),
    ready:()=>{if(draws===1)throw Error('device lost');},
  });
  const start=()=>visit.visit('inn','客栈',()=>{},()=>{});
  await assert.rejects(start(),/device lost/);
  assert.equal(visit.busy,false);
  assert.equal(nodes[0].removed,true);
  await start();
  assert.deepEqual(states,[false,true,false,true]);
  assert.equal(calls,2);
  assert.equal(draws,2);
});
