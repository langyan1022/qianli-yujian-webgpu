import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,RenderTarget,Scene,Vector3} from 'three/webgpu';
import {hideForReflection,restoreAfterReflection,prepareReflection} from '../src/world/reflection-mask.js';

test('水镜排除列表重叠不影响主视图，也不会唤醒远处的隐藏组',()=>{
  const valley = new Group(), near = new Group(), far = new Group();
  valley.add(near,far);
  far.visible = false;
  const hidden = [];
  for (let i = 0; i < 9; i++) {
    for (const o of [valley, near, valley, null, near, far]) hideForReflection(hidden,o);
    assert.equal(valley.visible,false);
    assert.equal(near.visible,false);
    assert.equal(hidden.length,2);
    restoreAfterReflection(hidden);
    assert.equal(hidden.length,0);
    assert.equal(valley.visible,true);
    assert.equal(near.visible,true);
    assert.equal(far.visible,false);
  }
});

test('江面按实际的倒影机位预编译，失败也必须还原渲染目标与显隐',async()=>{
  const camera=new PerspectiveCamera(55,1.75,.5,4000);
  camera.position.set(7,16,40);
  camera.lookAt(2,6,0);
  const target=new Group(), scene=new Scene(), hero=new Group(), distant=new Group();
  target.position.y=2;
  target.rotation.x=-Math.PI/2;
  scene.add(hero,target,distant);
  distant.visible=false;
  const lens=camera.clone();
  const buffer=new RenderTarget(1,1);
  const reflector={
    target,resolutionScale:.5,
    getVirtualCamera(cam){assert.equal(cam,camera);return lens;},
    getRenderTarget(cam){assert.equal(cam,lens);return buffer;},
  };
  const old=new RenderTarget(10,10);
  let bound=old, seen=0;
  const gpu={
    getDrawingBufferSize:size=>size.set(1280,720),
    getRenderTarget:()=>bound, setRenderTarget:b=>{bound=b;},
    async compileAsync(s,c,root,cb){
      assert.equal(s,scene);
      assert.equal(c,lens);
      assert.equal(root,null);
      assert.equal(hero.visible,false);
      assert.equal(bound,buffer);
      assert.equal(buffer.width,640);
      assert.equal(buffer.height,360);
      assert.ok(c.position.distanceTo(new Vector3(7,-12,40))<1e-9);
      assert.ok(c.getWorldDirection(new Vector3()).y>0);
      assert.equal(c.far,775);
      cb({loaded:2,total:4});
      await Promise.resolve();
      throw Error('test fallback');
    },
  };
  await assert.rejects(prepareReflection(gpu,scene,camera,reflector,hidden=>{
    hideForReflection(hidden,hero);
    hideForReflection(hidden,distant);
  },e=>{seen=e.loaded;}),/test fallback/);
  assert.equal(seen,2);
  assert.equal(bound,old);
  assert.equal(hero.visible,true);
  assert.equal(distant.visible,false);
  assert.equal(camera.far,4000);
  assert.deepEqual(camera.position.toArray(),[7,16,40]);
  buffer.dispose();
  old.dispose();
});
