import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import { part } from '../src/world/painted-part.js';
import { createKitchenGarden } from '../src/world/kitchen-garden.js';
import { porchStonework } from '../src/world/porch-stonework.js';
import { createNearOccluders } from '../src/world/near-occluders.js';
import { addVillageYards } from '../src/world/village-yards.js';

test('庭院的投影保留实体和裁切枝叶，透明磨损层不能把棋盘格投到地上',()=>{
  const root=new THREE.Group(),group=new THREE.Group();
  root.add(group);
  addVillageYards(root,[{group,metrics:{category:'residential'},baseY:2}],()=>2);
  const layer=root.getObjectByName('village-craft-worn-earth');
  assert.ok(layer.count>0 && layer.material.transparent);
  const prop=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),1);
  prop.name='gate-panel';
  prop.userData.villageCraft=true;
  root.add(prop);
  const ivy=prop.clone();
  ivy.name='ivy';
  ivy.material=new THREE.MeshBasicMaterial({map:new THREE.Texture(),transparent:true,alphaTest:.25});
  root.add(ivy);
  const update=createNearOccluders(root);
  update(new THREE.Vector3(),true);
  const shadows=root.getObjectByName('garden-shadow-shapes');
  assert.deepEqual(shadows.children.map(o=>o.name),['occluder-gate-panel','occluder-ivy']);
  assert.ok(shadows.children.every(o=>o.count===1));
  assert.equal(shadows.children[1].material.alphaTest,.25);
  assert.equal(shadows.children[1].material.map,ivy.material.map);
  assert.ok(!root.getObjectByName('occluder-village-craft-worn-earth'));
  assert.ok(!root.getObjectByName('occluder-village-craft-grass'));
});

test('竹篱按实际柱高拉伸，绑绳留在横杆处，瓜藤保留院门的中间净空',()=>{
  const recipes=[],dress=createKitchenGarden(part,recipes);
  const instances=new Map();
  const add=({name},...args)=>instances.set(name,args);
  const gate={x:.18,z:7.33,vine:[.18,2.517,7.33,.1,1.01]};
  dress(add,{gate,width:7.1,canes:[[1.1,.07,7.1,.4,1.36]],rows:[[1,0,0,0,.85]]});
  assert.deepEqual(instances.get('yard-cane'),[1.1,.07,7.1,.4,1,1.36,1]);
  assert.deepEqual(instances.get('yard-lash'),[1.1,.07,7.1,.4]);
  assert.deepEqual(instances.get('yard-vine'),gate.vine);
  for(const rec of recipes){
    const {position:p,uv,normal}=rec.geometry.attributes;
    assert.ok([p,uv,normal].every(a=>a.array.every(Number.isFinite)),rec.name);
    if(rec.name==='yard-vine'){
      for(let i=0;i<p.count;i++){
        if(Math.abs(p.getX(i))<.645)assert.ok(2.517+p.getY(i)>2.04);
      }
    }
    if(rec.name==='yard-crop'){
      // Duplicate vertices at the pole of the bed use one UV, with no UV
      // seam through the centre of the soil.
      for(let i=1;i<29;i++) {
        assert.equal(uv.getX(i),uv.getX(0));
        assert.equal(uv.getY(i),uv.getY(0));
      }
    }
  }
});

test('每级石板的顶面不偏离通行坡道，四只石鼓与廊柱同心',()=>{
  const recipes=[],dress=porchStonework(part,recipes);
  for(let steps=2;steps<=5;steps++) {
    const rise=.151*steps,d={half:3.72,bay:1.37,groundAtStep:4.195-rise,approach:3.42,doorWidth:1.38,steps};
    let count=0,feet=0;
    dress(({name,geometry},x,y,z)=>{
      if(name==='step-caps'){
        geometry.computeBoundingBox();
        count++;
        const lip=y+geometry.boundingBox.max.y;
        assert.ok(Math.abs(z-(d.approach+.29*count-.025))<.00001);
        assert.ok(Math.abs(lip-(.197-rise*count/steps))<.003);
      }else {
        assert.ok(Math.abs(x)===d.bay || Math.abs(x)===d.half-.137);
        assert.equal(z,d.approach-.085);
        feet++;
      }
    },d,4);
    assert.equal(steps-1,count);
    assert.equal(feet,4);
  }
});
