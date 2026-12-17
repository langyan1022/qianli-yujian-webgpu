import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {createDistrictView,districtCells,drawDistrict} from '../src/world/district-view.js';
import {mergeEntriesDirect} from '../src/world/world-terrain-merge.js';
import {streetHorizon} from '../src/world/street-horizon.js';
import {createFoliageView} from '../src/world/foliage-view.js';

function street(){
  const g=new T.PlaneGeometry(312,469,122,117).rotateX(-Math.PI/2);
  const attr=g.attributes.position;
  for(let i=0;i<attr.count;i++)attr.setY(i,8*Math.sin(attr.getX(i)*.118)+2);
  const m=new T.Mesh(g,new T.MeshBasicMaterial());
  m.position.set(97,2,948);
  m.rotation.y=1.2386;
  m.scale.set(.634,.817,1.07);
  m.updateMatrixWorld(true);
  return m;
}
function keys(index,n=index.count){
  const out=new Set(),a=index.array;
  for(let i=0;i<n;i+=3)out.add(a[i]+' '+a[i+1]+' '+a[i+2]);
  return out;
}

test('远处只略去整件小构件，成组材质、长檐、近景与变焦保持原三角形',()=>{
  const trim=new T.BoxGeometry(.08,.08,.08);
  const post=new T.BoxGeometry(.1,4.6,.13);
  const part=(geom,x,z,count=36)=>({geom,start:0,count,me:new T.Matrix4().makeTranslation(x,3,z).elements});
  const list=Array.from({length:480},(_,i)=>part(trim,(i%20)*.11,Math.floor(i/20)*.17));
  list.push(part(post,.2,.2),part(trim,.2,.2,6));
  const first=mergeEntriesDirect(list,null,true);
  const mesh=new T.Mesh(mergeEntriesDirect([part(first,0,0,first.index.count)],null,true));
  mesh.updateMatrixWorld(true);
  const g=mesh.geometry,batch=districtCells(mesh),original=keys(g.index);
  const camera=new T.PerspectiveCamera(50,1.6,.1,1200);
  const frustum=new T.Frustum(),m=new T.Matrix4();
  function look(distance,zoom=1){
    camera.position.set(1,4,distance);
    camera.updateMatrixWorld(true);
    camera.zoom=zoom;
    camera.updateProjectionMatrix();
    frustum.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    drawDistrict(batch,frustum.planes,camera.position,null,0,null,zoom);
  }
  look(236);
  assert.equal(batch.count,42);
  assert.ok(Array.from(g.index.array.slice(0,42)).every(i=>i>=480*24));
  look(236,4);
  assert.equal(batch.count,g.index.count);
  assert.deepEqual(keys(g.index),original);
  look(317);
  assert.equal(batch.count,42);
  look(19);
  assert.deepEqual(keys(g.index),original);
  assert.equal(batch.count,g.index.count);
});

test('地块旋转后保留屏内原三角形、倒影和投向镜头的影子，转身后恢复',()=>{
  const mesh=street(),g=mesh.geometry;
  const source=g.index.array.slice(),p=g.attributes.position;
  const batch=districtCells(mesh);
  assert.ok(batch.blocks.length>80);
  const camera=new T.PerspectiveCamera(57,1.65,.1,850);
  const frustum=new T.Frustum(),v=new T.Vector3(),m=new T.Matrix4();
  const sun=new T.Vector3(.2,.64,-.894).normalize();
  camera.position.set(95,3.4,962);
  const expected=keys(g.index);
  for(let k=0;k<7;k++){
    camera.rotation.set(-.04,k*.95,0,'YXZ');
    camera.updateMatrixWorld(true);
    m.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(m);
    const eye=camera.position;
    drawDistrict(batch,frustum.planes,eye,sun,16);
    const shown=keys(g.index,batch.count);
    assert.ok(shown.size>0&&shown.size<expected.size*.86);
    for(let i=0;i<source.length;i+=3){
      const key=source[i]+' '+source[i+1]+' '+source[i+2];
      if(shown.has(key))continue;
      for(let j=i;j<i+3;j++){
        v.fromBufferAttribute(p,source[j]).applyMatrix4(mesh.matrixWorld);
        assert.ok(!frustum.containsPoint(v));
        v.y=-v.y;
        assert.ok(!frustum.containsPoint(v));
        v.y=-v.y;
        v.sub(eye);
        assert.ok(v.lengthSq()-v.dot(sun)**2>16**2);
      }
    }
    const version=g.index.version;
    assert.equal(drawDistrict(batch,frustum.planes,eye,sun,16),false);
    assert.equal(g.index.version,version);
  }
  drawDistrict(batch,null,camera.position);
  assert.deepEqual(keys(g.index),expected);
});

test('直达期间只为目标附近的建筑预排索引，第一帧才更新实际绘制范围',async()=>{
  const m=street(),far=street(),hidden=street(),eye=new T.Vector3(97,4,942);
  far.position.x+=1900;
  far.updateMatrixWorld();
  hidden.visible=false;
  const view=createDistrictView();
  for(const mesh of [m,far,hidden])view.add(mesh);
  const initial=m.geometry.index.array.slice();
  await view.prepareNear(eye,async()=>{});
  assert.equal(view.stats.prepared,1);
  assert.deepEqual(m.geometry.index.array,initial);
  assert.equal(m.geometry.drawRange.count,Infinity);
  await view.prepareNear(eye,async()=>{});
  assert.equal(view.stats.prepared,1);
  hidden.visible=true;
  await view.prepareNear(eye,async()=>{});
  assert.equal(view.stats.prepared,2);
});

test('隐藏、转身、再次进入一个街区时，同一份静态几何只占一个批次',()=>{
  const m=street();
  const camera=new T.PerspectiveCamera(60,1.5,.05,990);
  camera.position.set(97,4,942);
  const view=createDistrictView(),update=createFoliageView(view);
  view.add(m);
  view.add(m);
  update([],camera);
  assert.equal(view.stats.prepared,1);
  const a=keys(m.geometry.index,m.geometry.drawRange.count);
  m.visible=false;
  camera.rotation.y=Math.PI;
  update([],camera);
  assert.equal(view.stats.visible,0);
  m.visible=true;
  update([],camera);
  const b=keys(m.geometry.index,m.geometry.drawRange.count);
  assert.ok([...a].some(t=>!b.has(t))&&[...b].some(t=>!a.has(t)));
  update([],camera);
  assert.equal(view.stats.uploads,0);
  update([],null);
  assert.equal(view.stats.visible,view.stats.input);
});

test('锦溪实墙只遮挡后排商业街，不遮挡门缝、倒影、投影或楼上视野',()=>{
  const walls=streetHorizon(.27);
  walls.line(-14,-20,14,-20,1.1,8);
  const camera=new T.PerspectiveCamera(62,1.78,.1,1000);
  camera.position.set(0,4,0);
  const view=createDistrictView(null,walls),update=createFoliageView(view);
  function add(street){
    const g=new T.PlaneGeometry(76,3,78,39);
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial());
    mesh.position.set(0,4,-300);
    mesh.updateMatrixWorld();
    view.add(mesh,12,street);
    return mesh;
  }
  const back=add(true),reflection=add(false);
  const full=back.geometry.index.count;
  update([],camera);
  assert.equal(back.geometry.drawRange.count,0);
  assert.equal(reflection.geometry.drawRange.count,Infinity);
  assert.equal(view.drift,.27);
  camera.position.y+=.25;
  update([],camera);
  assert.equal(back.geometry.drawRange.count,0);
  back.castShadow=true;
  update([],camera,new T.Vector3(0,0,-1),42);
  assert.equal(back.geometry.drawRange.count,full);
  back.castShadow=false;
  camera.position.y=12;
  update([],camera);
  assert.equal(back.geometry.drawRange.count,full);
  camera.position.y=4;
  camera.position.x=18;
  update([],camera);
  assert.equal(back.geometry.drawRange.count,full);
  const door=streetHorizon(.27);
  door.line(-14,-20,-.09,-20,1,8);
  door.line(.09,-20,14,-20,1,8);
  door.update({x:0,y:4,z:0});
  assert.equal(door.covered(-2,3,-301,2,6,-299),false);
  assert.equal(door.covered(55,3,-301,56,6,-299),true);
  assert.equal(door.covered(55,3,-301,56,93,-299),false);
});

test('水城的街铺不参加水面反射，全局驳岸保留倒影，投到脚下的影子两者都保留',()=>{
  const camera=new T.PerspectiveCamera(32,1.78,.05,1200);
  camera.position.set(0,16,0);
  camera.lookAt(0,-30,-80);
  const view=createDistrictView(),update=createFoliageView(view);
  function add(street){
    const mesh=new T.Mesh(new T.PlaneGeometry(36,4,120,62),new T.MeshBasicMaterial());
    mesh.position.set(0,30,-80);
    mesh.updateMatrixWorld(true);
    view.add(mesh,6,street);
    return mesh;
  }
  const houses=add(true),quay=add(false);
  update([],camera);
  assert.equal(houses.geometry.drawRange.count,0);
  assert.equal(quay.geometry.drawRange.count,Infinity);
  houses.castShadow=true;
  update([],camera,new T.Vector3(0,14,-80).normalize(),18);
  assert.ok(houses.geometry.drawRange.count>0);
  houses.castShadow=false;
  camera.lookAt(0,30,-80);
  update([],camera);
  assert.equal(houses.geometry.drawRange.count,houses.geometry.index.count);
});

test('街墙遮挡在四个象限、正负坐标轴和跨越角度零点时都保留外露边角',()=>{
  for(const [x,z] of [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[-1,1],[1,1],[1,-1]]){
    const map=streetHorizon(.27);
    map.line(x*18+z*6,z*18-x*6,x*18-z*6,z*18+x*6,1,8);
    map.update({x:0,y:4,z:0});
    const a=x*272,b=z*272;
    assert.equal(map.covered(a-11,3,b-11,a+11,6,b+11),true);
    assert.equal(map.covered(a-121,3,b-121,a+121,6,b+121),false);
    assert.equal(map.covered(-a-4,3,-b-4,-a+4,6,-b+4),false);
  }
});

test('空街区不向相机或阴影提交零索引绘制，重新进入时恢复原来的层',()=>{
  const m=street(),camera=new T.PerspectiveCamera(51,1.5,.05,1900);
  camera.position.set(97,4,80);
  m.layers.enable(4);
  const layers=m.layers.mask,shadow=new T.OrthographicCamera();
  shadow.layers.set(4);
  const view=createDistrictView(),update=createFoliageView(view);
  view.add(m);
  update([],camera);
  assert.equal(m.geometry.drawRange.count,0);
  assert.equal(m.layers.test(camera.layers),false);
  assert.equal(m.layers.test(shadow.layers),false);
  assert.equal(view.stats.uploads,0);
  assert.equal(m.visible,true);
  m.visible=false;
  camera.rotation.y=Math.PI;
  update([],camera);
  assert.equal(m.visible,false);
  m.visible=true;
  update([],camera);
  assert.ok(m.geometry.drawRange.count>0);
  assert.equal(m.layers.mask,layers);
  assert.equal(m.layers.test(shadow.layers),true);
  assert.equal(view.stats.uploads,1);
  camera.rotation.y=0;
  update([],camera);
  update([],null);
  assert.equal(m.layers.mask,layers);
});
