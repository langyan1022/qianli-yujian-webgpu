import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferAttribute, Group, Vector3 } from 'three';
import { barge } from '../src/valley/lake-berth.js';
import { berthLines, bindLines, pierLinePoints } from '../src/valley/mooring.js';
import { fitCrown } from '../src/valley/joinery.js';
import { bindLakeReflection } from '../valley-engine.js';
import { deckAt, rainbow } from '../src/valley/rainbow-span.js';

test('龙谷 · 两端缆绳随船起伏，岸上绳头不离系缆桩，跳板碰撞体跟随坡度', () => {
  const pivot=new Vector3(barge.x,barge.y,barge.z);
  for(const line of berthLines){
    const points=pierLinePoints(barge,line);
    const origin=points[0],target=new Vector3(...line.bollard);
    assert.deepEqual(points.at(-1).toArray(),line.bollard);
    assert.ok(Math.abs(points[7].y-(origin.y+target.y)*.5+line.sag)<1e-6);
    const coords=new BufferAttribute(new Float32Array([1,2,3,...points.flatMap(p=>p.toArray()),6,7,8]),3);
    const step={c:{},y:1.16,x:19.82,weight:.5};
    const flex=bindLines(coords,1,barge,points.map((_,i)=>i/(points.length-1)),[step]);
    for(let i=0;i<180;i++){
      const heave=Math.sin(i*.177)*.057,roll=Math.cos(i*.213)*.008;
      flex(heave,roll);
      const world=p=>p.clone().sub(pivot).applyAxisAngle(new Vector3(0,0,1),roll)
        .add(pivot).add(new Vector3(0,heave,0));
      for(const j of [0,3,7,11,14]){
        const expected=world(points[j]).lerp(points[j],j/14);
        const actual=world(new Vector3().fromBufferAttribute(coords,j+1));
        assert.ok(actual.distanceTo(expected)<.00001);
      }
      assert.ok(Math.abs(step.c.ly-(step.y+world(new Vector3(step.x,step.y,0)).y)*.5)<.000025);
      assert.deepEqual(coords.updateRanges,[{start:3,count:45}]);
    }
    assert.deepEqual(Array.from(coords.array.slice(0,3)),[1,2,3]);
    assert.deepEqual(Array.from(coords.array.slice(-3)),[6,7,8]);
  }
});

test('龙谷 · 镜湖流金跟随阵盘隐藏，变换后仍贴近湖面',()=>{
  const root=new Group();
  root.position.set(8.8,12.6,56);
  root.scale.setScalar(.58);
  const mat=bindLakeReflection(root,.126);
  const reflection=root.getObjectByName('gold-on-water');
  assert.equal(reflection.material,mat);
  assert.ok(Math.abs(reflection.getWorldPosition(new Vector3()).y-.126)<1e-6);
  assert.equal(mat.depthWrite,false);
  root.visible=false;
  let draws=0;
  root.traverseVisible(o=>{if(o.isMesh)draws++;});
  assert.equal(draws,0);
  mat.dispose();
  reflection.geometry.dispose();
});

test('龙谷 · 祭坛枫冠让开香炉和降落路线，山顶和远处树形不受影响',()=>{
  const maple={cc:new Vector3(0,6,1),Rc:12,H:13};
  const zones=[{x:0,z:0,crown:8,y0:19,y1:41}];
  const scale=(x,y)=>{
    const tree={p:new Vector3(x,y,0),s:1.2};
    fitCrown(tree,maple,zones);
    return tree.s;
  };
  assert.equal(scale(15,22),7/13);
  assert.equal(scale(15,43),1.2);
  assert.equal(scale(35,22),1.2);
  assert.equal(scale(13,0),1.2);
});

test('龙谷 · 虹桥两岸落在桥台上，亭柱下桥面齐平，弧面无突跳',()=>{
  assert.equal(deckAt(0),rainbow.top);
  assert.equal(deckAt(1.73),rainbow.top);
  assert.ok(Math.abs(deckAt(-rainbow.half)-rainbow.landing)<1e-6);
  for(let i=0;i<192;i++){
    const x=i*rainbow.half/192;
    assert.equal(deckAt(x),deckAt(-x));
    const dy=deckAt(x)-deckAt(x+rainbow.half/192);
    assert.ok(dy>=0&&dy<.027);
  }
});
