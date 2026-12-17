import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {cityFrustum} from '../src/bianliang/instance-cells.js';
import {streetActors} from '../src/bianliang/street-actors.js';
import {peonyBeds} from '../src/bianliang/peony-beds.js';
import {spatialBatches} from '../src/bianliang/bianliang-static-merge.js';

test('镜头转身只筛选本帧行人，肤色、步态贴图和轮轴角跟随原人，影子和倒影使用原始队列',()=>{
  const group=new T.Group(),sun=new T.DirectionalLight(),m=new T.Matrix4();
  sun.shadow.autoUpdate=false;
  const geo=new T.BoxGeometry();
  geo.morphAttributes.position=[geo.attributes.position.clone(),geo.attributes.position.clone()];
  geo.setAttribute('aVehAnim',new T.InstancedBufferAttribute(new Float32Array(20),4));
  const mesh=new T.InstancedMesh(geo,new T.MeshBasicMaterial(),5);
  mesh.name='bianliang-blender-carriage-canopy';
  mesh.castShadow=true;
  group.add(mesh);
  for(let i=0;i<5;i++){
    mesh.setMatrixAt(i,m.makeTranslation(i,0,i%2?-61:61));
    mesh.setColorAt(i,new T.Color(i/8,.3,.6));
    mesh.setMorphAt(i,{morphTargetInfluences:[.125*i,0]});
    geo.attributes.aVehAnim.setXYZW(i,i,1,2,3);
  }
  const arrays=[mesh.instanceMatrix.array,mesh.instanceColor.array,mesh.morphTexture.image.data,
    geo.attributes.aVehAnim.array];
  const original=arrays.map(v=>v.slice());
  const view=cityFrustum(),queue=streetActors(group,sun);
  function look(z,wanted){
    const camera=new T.PerspectiveCamera(59,1.77,.07,6800);
    camera.lookAt(0,0,z);camera.updateMatrixWorld();view.update(camera);
    assert.equal(queue.select(view),5-wanted.length);
    assert.equal(mesh.count,wanted.length);
    for(const [i,k] of wanted.entries()){
      for(let j=0;j<arrays.length;j++){
        const width=arrays[j].length/5;
        assert.deepEqual(arrays[j].slice(i*width,(i+1)*width),original[j].slice(k*width,(k+1)*width));
      }
    }
    queue.restore();queue.restore();
    assert.equal(mesh.count,5);
    assert.deepEqual(arrays,original);
  }
  look(-1,[1,3]);look(1,[0,2,4]);look(-1,[1,3]);
  sun.shadow.needsUpdate=true;
  look(-1,[0,1,2,3,4]);
  mesh.castShadow=false;
  look(1,[0,2,4]);
});

test('石桥按地理范围分组，同一座桥只出现一次，花坛远近切换不移栽',()=>{
  const spans=[-820,-749,-355,126,140,379,734].map(x=>new T.PlaneGeometry(9,14,112,93).translate(x,0,0));
  const batches=spatialBatches(spans);
  assert.equal(new Set(batches.flat()).size,spans.length);
  assert.equal(batches.flat().length,spans.length);
  assert.ok(batches.length>3);
  for(const batch of batches){
    const box=new T.Box3();
    for(const g of batch)box.union(g.boundingBox);
    assert.ok(box.max.x-box.min.x<185);
  }
  const parent=new T.Group(),root=new T.Group(),local=new T.Group();
  root.position.set(14,0,3);
  local.position.set(45,4,-7);local.rotation.y=Math.PI*.5;
  parent.add(root,local);
  const p=peonyBeds(root);
  p.plant(local,4,0,2,8,92,1.24);
  p.finish();
  const mesh=root.children[0],eye=new T.Vector3(33,4,-14);
  p.update(eye);
  const fine=mesh.geometry;
  assert.ok(mesh.castShadow&&fine.boundingBox.containsPoint(eye));
  p.update(eye.clone().addScalar(48));
  const cheap=mesh.geometry;
  assert.ok(!mesh.castShadow&&cheap.index.count<fine.index.count*.35);
  assert.ok(fine.boundingBox.equals(cheap.boundingBox));
  p.update(eye);
  assert.equal(mesh.geometry,fine);
  p.update(eye.clone().addScalar(241));
  assert.equal(mesh.visible,false);
});
