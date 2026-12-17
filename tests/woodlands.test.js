import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { readHillside, hillsideView, canopyGeometry } from '../src/world/woodland-belt.js';
import { makeUnderstory } from '../src/world/woodland-floor.js';
import { orchardTree } from '../src/world/orchard-tree.js';
import {insideCollider,Simulation} from '../src/simulation.js';
import {isLizhuGlen} from '../src/world/lizhu-plan.js';
import {woodlandTrunks} from '../src/world/woodland-trunks.js';
import {gardenAt} from '../src/bianliang/outer-plan.js';
import {capitalForest} from '../src/bianliang/capital-forest.js';
import {createBianliangGroundAt} from '../src/bianliang-terrain-water.js';
import {uniform} from 'three/tsl';
import {sampleVillagePaths} from '../tools/woodland-paths.mjs';

test('林带为挑担拐角和独立劳作路线留空，途经台阶时保留高差',()=>{
  const stations=[{points:[[2,1,0],[2,1,0],[2,2,1],[1,2,1]]},{points:[[-9,1,1],[-9,1,1.3]]}];
  const carrier={userData:{carrying:true,path:{stations}}};
  const seen=[];
  const stats=sampleVillagePaths([carrier,{userData:{}}],.5,(x,y,z,actor,id)=>{
    assert.equal(actor,carrier);
    seen.push([id,x,y,z]);
  });
  assert.deepEqual(stats,{paths:2,samples:7});
  assert.deepEqual(seen,[
    [0,2,1,0],[0,2,1.5,.5],[0,2,2,1],[0,1.5,2,1],[0,1,2,1],
    [1,-9,1,1],[1,-9,1,1.3],
  ]);
  assert.throws(()=>sampleVillagePaths([],0,()=>{}),RangeError);
});

async function asset(name) {
  const bytes = await readFile(new URL('../public/assets/woodlands/' + name, import.meta.url));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

test('桃枝与青叶分用图集两排，树枝网格有法线、无退化面，树干和花冠可独立实例化', async () => {
  const bytes = new Uint8Array(await asset('sprays.webp'));
  assert.equal(String.fromCharCode(...bytes.slice(8,12)), 'WEBP');
  const a=new THREE.Vector3(),b=a.clone(),c=a.clone();
  for (const species of ['peach','broadleaf','sophora','fruit']) {
    const { trunk, crown, fruitSites, prayers } = orchardTree(species);
    assert.equal(fruitSites.length,species==='fruit'?20:0);
    assert.equal(prayers.length,2);
    assert.ok((trunk.index.count+crown.index.count)/3 < (species==='sophora'?3100:2000));
    for(const mesh of [trunk,crown]){
      const {position,uv,normal}=mesh.attributes;
      const tiles=new Set();
      for(const attr of Object.values(mesh.attributes))assert.ok(attr.array.every(Number.isFinite));
      for(let j=0; j<position.count; j++){
        assert.ok(Math.abs(a.fromBufferAttribute(normal,j).length()-1)<1e-4);
        if(mesh===crown){
          tiles.add(Math.floor(uv.getX(j)*4));
          assert.equal(uv.getY(j) < .5, species==='peach');
        }
      }
      if(mesh===crown)assert.equal(tiles.size,4);
      for(let k=0;k<mesh.index.count;k+=3) {
        a.fromBufferAttribute(position,mesh.index.getX(k));
        b.fromBufferAttribute(position,mesh.index.getX(k+1));
        c.fromBufferAttribute(position,mesh.index.getX(k+2));
        assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-16);
      }
      mesh.dispose();
    }
  }
});

test('主世界与汴京的林木加载后参与行走、飞行碰撞，灌木可穿行，卸载不遗留隐形墙',async()=>{
  for(const file of ['hillside.bin','capital.bin']){
    const index=readHillside(await asset(file)),field=woodlandTrunks(),g=field.collider;
    const sim=new Simulation([g]);
    assert.equal(sim.trunkGridColliders[0].count,0);
    field.mount(index);
    let total=0;
    for(const cell of index.cells.values())for(let i=cell.start;i<cell.end;i+=10){
      if(index.data.getUint8(i+6)!==4)total++;
    }
    assert.ok(total>100000&&total<index.total);
    assert.equal(g.count,total);
    for(const [id,values] of g.cells){
      for(let i=0;i<values.length;i+=5){
        const x=values[i],y=values[i+2]+.946,z=values[i+1];
        assert.equal(id,Math.floor(x/g.cell)+','+Math.floor(z/g.cell));
        assert.ok(insideCollider([x,y,z],g,.09));
        assert.ok(values[i+4]>0&&values[i+4]<.9);
      }
    }
    field.clear();
    assert.equal(sim.trunkGridColliders[0].cells.size,0);
    assert.equal(sim.trunkGridColliders[0].count,0);
  }
});

test('汴京山地林木与高程网格同步，远景冠层沿用同一批树根并在卸载时释放',async()=>{
  const index=readHillside(await asset('capital.bin')),ground=createBianliangGroundAt();
  const {data}=index;
  for(const cell of index.cells.values()){
    for(let p=cell.start;p<cell.end;p+=10){
      const x=cell.x+data.getUint16(p,true)/1024,z=cell.z+data.getUint16(p+2,true)/1024;
      if(gardenAt(x,z))assert.fail('苑墙、园门与石径上不应生成野生乔灌木 '+[x,z]);
      const gap=Math.abs(ground.meshGroundAt(x,z)-data.getUint16(p+4,true)*.01);
      if(gap>.012||ground.isWater(x,z,.16))assert.fail('请用 plan-capital-woods.mjs 更新树位 '+[x,z,gap]);
    }
  }
  const root=new THREE.Group(),atlas=new THREE.Texture();
  const shade={uSkyHorizon:uniform(new THREE.Color()),uFogColor:uniform(new THREE.Color())};
  const woods=capitalForest(root,index,atlas,shade);
  assert.equal(woods.parts.length,4);
  for(const mesh of woods.parts){
    assert.ok(mesh.count>2000);
    assert.equal(mesh.geometry.index.count/3,8);
    const anchor=mesh.geometry.attributes.treeAnchor;
    for(let i=0;i<mesh.count;i+=11){
      const p=new THREE.Vector3().fromArray(mesh.instanceMatrix.array,i*16+12);
      assert.ok(Math.abs(p.x-anchor.getX(i))<.001&&Math.abs(p.z-anchor.getZ(i))<.001);
      assert.ok(anchor.getW(i)>=285&&anchor.getW(i)<=790);
    }
  }
  const camera=new THREE.PerspectiveCamera(58,1.78,.1,5000);
  camera.position.set(130,25,435);
  const frustum=new THREE.Frustum();
  const stem=new THREE.Vector3();
  const originals=woods.parts.map(m=>m.geometry.attributes.treeAnchor.array.slice());
  const totals=[];
  // Keep the exact anchor, tint and orientation after a 180 degree turn.
  for(const [z,zoom] of [[-2500,1],[2500,1],[-2500,2],[-2500,1]]){
    camera.lookAt(130,21,z);camera.zoom=zoom;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    woods.update(camera);
    let total=0;
    for(const [j,mesh] of woods.parts.entries()){
      const a=mesh.geometry.attributes.treeAnchor;
      const locations=new Set();
      for(let i=0;i<mesh.count;i++){
        const p=stem.fromArray(mesh.instanceMatrix.array,i*16+12);
        assert.ok(Math.abs(p.x-a.getX(i))<.001&&Math.abs(p.z-a.getZ(i))<.001);
        locations.add(a.getX(i)+','+a.getZ(i));
      }
      const all=originals[j];
      for(let i=0;i<all.length;i+=4){
        stem.fromArray(all,i);
        const d=camera.position.distanceTo(stem);
        if(d<all[i+3]-46||d>2135+.518*all[i+3])continue;
        const required=frustum.containsPoint(stem);
        stem.y=-stem.y;
        if(required||frustum.containsPoint(stem))assert.ok(locations.has(stem.x+','+stem.z));
      }
      total+=mesh.count;
    }
    totals.push(total);
  }
  assert.ok(totals.every(n=>n>0&&n<.57*originals.reduce((sum,g)=>sum+g.length/4,0)));
  assert.ok(totals[2]<totals[0]);
  assert.equal(totals[3],totals[0]);
  woods.dispose();
  assert.equal(root.children.length,0);
  atlas.dispose();
});

test('骊珠廊桥两端、溪岸和石阶留给实景树丛，不叠加烘焙树林或隐藏树干碰撞',async()=>{
  const index=readHillside(await asset('hillside.bin'));
  const {data}=index;
  for(const cell of index.cells.values()){
    for(let i=cell.start;i<cell.end;i+=10){
      const x=cell.x+data.getUint16(i,true)/1024,z=cell.z+data.getUint16(i+2,true)/1024;
      if(isLizhuGlen(x,z))assert.fail('烘焙林带穿过廊桥 '+x+', '+z);
    }
  }
  const field=woodlandTrunks();
  field.mount(index);
  for(const list of field.collider.cells.values()){
    for(let i=0;i<list.length;i+=5){
      if(isLizhuGlen(list[i],list[i+1]))assert.fail('廊桥残留树干碰撞');
    }
  }
});

test('林带索引检查长度、树种和重复格子', async () => {
  const bytes = await asset('hillside.bin');
  const { cells, total } = readHillside(bytes);
  assert.ok(cells.size > 1000 && total > 100000);
  assert.throws(() => readHillside(bytes.slice(0, -6)));
  assert.throws(() => readHillside(bytes.slice(0, 3)));
  const invalid = new Uint8Array(bytes.slice(0));
  invalid[20] = 255;
  assert.throws(() => readHillside(invalid.buffer));
  const offset = cells.values().next().value.end;
  const copy = new Uint8Array(bytes.slice(0));
  copy.copyWithin(offset, 8, 12);
  assert.throws(() => readHillside(copy.buffer));
});

test('树冠的立面与俯瞰面留在各自图块内，近景草木与苔石保留纹理', async () => {
  for (let id = 0; id < 5; id++) {
    const g = canopyGeometry(id), { position, uv, overhead } = g.attributes;
    assert.equal(position.count, uv.count);
    const seen = new Set();
    for (let i = 0; i < uv.count; i++) {
      const tile = Math.floor(uv.getX(i)*4) + Math.floor((1-uv.getY(i))*4)*4;
      seen.add(tile);
      assert.equal(tile === id*3+2, overhead.getX(i) === 1);
    }
    assert.deepEqual([...seen], [id*3, id*3+1, id*3+2]);
    assert.ok(position.array.every(Number.isFinite));
    g.dispose();
  }
  const gltf = await new GLTFLoader().parseAsync(await asset('understory.glb'), '');
  const root = new THREE.Group(), camera = new THREE.PerspectiveCamera(66, 1.65, .1, 3000);
  const ground={ groundAt: () => 2, isClearForMeadow: () => true, urban: () => false };
  const floor = makeUnderstory(root, ground, gltf, new THREE.Texture());
  for (const batch of root.children) {
    assert.ok(batch.geometry.index.count / 3 < 1700);
    assert.ok(batch.geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(batch.geometry.attributes.uv.array.every(v => v >= 0 && v <= 1));
  }
  const view = hillsideView(root, readHillside(await asset('hillside.bin')), new THREE.Texture(), floor);
  camera.position.set(-414, 4.55, -27.1);
  camera.lookAt(-408, 3.5, -47);
  view.update(camera);
  assert.ok(view.stats.visible > 80 && view.stats.clipped === 0);
  assert.ok(floor.stats.floor > 30);
  const snapshot = root.children.map(o => [o.count, o.instanceMatrix.version]);
  view.update(camera);
  assert.deepEqual(root.children.map(o => [o.count, o.instanceMatrix.version]), snapshot);
  function coverage(x,height){
    ground.groundAt=height;
    camera.position.set(x, 3, 0);
    camera.lookAt(x,0,-12);
    view.update(camera);
    return floor.stats.floor;
  }
  assert.equal(coverage(124,()=>-.32),0,'open water must stay clear of boulders');
  assert.ok(coverage(224,()=>-.122)>0,'rocky shallows should retain their stones');
  assert.equal(coverage(324,Object.assign(()=>.13,{nearFishingWharf:()=>true})),0);
  assert.equal(coverage(424,Object.assign(()=>.13,{nearFerry:()=>true})),0);
  camera.position.set(60000, 340, -60000);
  view.update(camera);
  assert.equal(view.stats.visible, 0);
  assert.equal(floor.stats.floor, 0);
  assert.ok(root.children.every(o => !o.visible));
  view.dispose();
  assert.equal(root.children.length, 0);
});

test('林冠贴近时换成立体枝叶，树干、枝梢和远景轮廓用同一个变换并交叉淡入', async () => {
  const atlas = new Uint8Array(await asset('branchlets.webp'));
  assert.equal(String.fromCharCode(...atlas.slice(8,12)), 'WEBP');
  const gltf = await new GLTFLoader().parseAsync(await asset('branches.glb'), '');
  assert.equal(gltf.scene.children.length, 8);
  const root = new THREE.Group(), camera = new THREE.PerspectiveCamera(73,1.6,.1,1500);
  const floor = makeUnderstory(root,null,await new GLTFLoader().parseAsync(await asset('understory.glb'),''),
    new THREE.Texture(), {gltf,map:new THREE.Texture()});
  const d = new DataView(new ArrayBuffer(14 + 4*10));
  d.setUint32(0,0x31574c51,true);
  d.setUint32(4,1,true);
  d.setUint16(12,4,true);
  const species = ['grove','fir','pine','alder'];
  for (let i=0; i<4; i++) {
    const p = 14+i*10;
    d.setUint16(p,1024*(27.5+i*3),true);
    d.setUint16(p+2,1024*20,true);
    d.setUint16(p+4,200,true);
    d.setUint8(p+6,i);
    d.setUint8(p+7,8*16);
    d.setUint8(p+8,127);
  }
  const view = hillsideView(root,readHillside(d.buffer),new THREE.Texture(),floor);
  const get = name=>root.getObjectByName('understory-'+name);
  function position(distance) {
    camera.position.set(32,4,20+distance);
    camera.lookAt(32,4,20);
    view.update(camera,new THREE.Vector3(32,2,24));
    assert.equal(view.stats.visible,4);
  }
  position(9);
  assert.equal(floor.stats.relief,4);
  assert.equal(floor.stats.overlap,0);
  for (const [i,id] of species.entries()) {
    const bark = get(id+'Bark'), leaves = get(id+'Leaves');
    assert.ok(bark.visible && leaves.visible);
    assert.equal(get(id).count,0);
    assert.equal(root.getObjectByName('hillside-'+id).count,0);
    assert.equal(leaves.geometry.attributes.branchCoverage.getX(0),1);
    for (const m of [bark, leaves]) {
      const g = m.geometry;
      assert.ok(g.index.count/3>2000 && g.index.count/3<7200);
      for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
      assert.ok(m.castShadow && m.material.maskNode);
    }
    const {uv} = leaves.geometry.attributes;
    const rows = new Set();
    for (let k=0;k<uv.count;k++) {
      // GLTFLoader UVs run downwards, in the same order as the baked atlas.
      assert.equal(Math.floor(uv.getX(k)*4),i);
      rows.add(Math.floor(uv.getY(k)*2));
    }
    assert.equal(rows.size,2);
    assert.deepEqual(bark.instanceMatrix.array.slice(0,16),leaves.instanceMatrix.array.slice(0,16));
  }
  position(19);
  assert.equal(floor.stats.overlap,4);
  for (const id of species) {
    const far = root.getObjectByName('hillside-'+id);
    const leaf = get(id+'Leaves');
    const w = far.geometry.attributes.branchCoverage.getX(0);
    assert.ok(w>0 && w<1);
    assert.equal(w,leaf.geometry.attributes.branchCoverage.getX(0));
    assert.deepEqual(far.instanceMatrix.array.slice(0,16),leaf.instanceMatrix.array.slice(0,16));
  }
  position(33);
  assert.equal(floor.stats.relief,0);
  for(const id of species) {
    assert.equal(get(id+'Leaves').count,0);
    assert.equal(get(id).count,1);
    assert.equal(root.getObjectByName('hillside-'+id).count,1);
  }
  view.dispose();
  assert.equal(root.children.length,0);
});
