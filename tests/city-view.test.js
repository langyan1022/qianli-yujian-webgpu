import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {cityFrustum,instanceCells} from '../src/bianliang/instance-cells.js';
import {streetHorizon} from '../src/bianliang/street-horizon.js';
import {rampartView} from '../src/world/rampart-view.js';
import {distanceIndex,distanceDetail} from '../src/bianliang/distance-detail.js';
import {palaceTimber,palaceProfile} from '../src/bianliang/palace-timber.js';
import {palaceTerrace} from '../src/bianliang/palace-terrace.js';
import {STAIR_AUDIT_LOG} from '../src/walkable-surfaces.js';
import {coveredWalk} from '../src/bianliang/covered-walk.js';
import {gardenBoundary} from '../src/bianliang/garden-boundary.js';
import {wallLine} from '../src/bianliang/court-walls.js';
import {joinery} from '../src/world/landmark-joinery.js';
import {templeInteriors,cityView} from '../src/bianliang/city-view.js';

function extent(x,y,z,w=12,h=9,d=12){
  return new T.Box3(new T.Vector3(x-w,y,z-d),new T.Vector3(x+w,y+h,z+d));
}
test('汴京只将城门实墩并入墙影，穿门视线和水门保留，每帧抬眼可恢复',()=>{
  for(const alongX of [true,false])for(const direction of [-1,1]){
    const segment=alongX?{x0:47,x1:108,z0:150,z1:150}:{x0:150,x1:150,z0:47,z1:108};
    const walls=[{...segment,walkTopY:16,baseBot:0}];
    const side={alongX,at:150,walkTopY:18,baseBot:2};
    const piers=[{...side,outer:47,inner:27},{...side,outer:108,inner:119},
      {...side,at:149,outer:27,inner:0},{...side,alongX:!alongX,outer:27,inner:0}];
    const view=rampartView(walls,1170,{piers,drift:.03});
    const point=(offset,y,z)=>alongX?[offset,y,z]:[z,y,offset];
    const eye=(offset,y,z)=>view.update(new T.Vector3(...point(offset,y,z)));
    const hit=(x,y,r=.25)=>view.covered(...point(x,y,150-200*direction),r,r,r);
    const from=150+200*direction;
    assert.ok(eye(0,7,from));
    assert.ok(hit(74,10)); // projects into the left pier
    assert.ok(hit(222,10)); // projects into the right pier
    assert.ok(!hit(50,8)); // open arch
    assert.ok(!hit(55,8,1.8)); // one edge visible
    assert.ok(!hit(74,-5)); // below the joined masonry
    assert.ok(!hit(74,26)); // roof rises above the wall walk
    assert.ok(!eye(32,7,150+direction)); // at the wall
    assert.ok(!hit(74,10));
    assert.ok(!eye(0,19,from));
    assert.ok(!hit(74,10));
    assert.ok(eye(0,7,150-61*direction));
    assert.ok(!hit(74,10)); // both camera and object on the same side
    const bare=rampartView(walls,1170);
    bare.update(new T.Vector3(...point(0,7,from)));
    assert.ok(!bare.covered(...point(74,10,150-200*direction),.25,.25,.25));
  }
});

test('天际线必须遮满整个物体。近处、墙缝、高塔、地下、露出的拐角和高空保留',()=>{
  const m=streetHorizon();
  m.line(-9,20,9,20,2,9);
  m.line(-2,-23,-22,-23,2,11);
  m.line(2,-23,22,-23,2,11);
  m.line(-17,-10,-17,12,1,11);
  assert.equal(m.update({x:0,y:5,z:0}),4);
  assert.ok(m.blocked(extent(0,2,298)));
  assert.ok(m.blocked(extent(-222,2,4))); // spans the -π / π seam
  assert.ok(m.blocked(extent(98,1,-306)));
  assert.ok(!m.blocked(extent(0,3,-360))); // portal
  assert.ok(!m.blocked(extent(0,3,133)));
  assert.ok(!m.blocked(extent(0,3,294,12,66)));
  assert.ok(!m.blocked(extent(0,-45,294,11,67)));
  assert.ok(!m.blocked(extent(136,3,298)));
  assert.equal(m.update({x:0,y:52,z:0}),0);
  assert.ok(!m.blocked(extent(0,2,298)));
});

test('远景只剔除完整的小构件，近景原三角形、材质与包围盒不变',()=>{
  const frame=joinery(true);
  for(let i=0;i<32;i++){
    frame.box(0x6d482c,0,2,i,.114,4,.116);
    frame.box(0xa28859,0,3.735,i,.179,.052,.134);
    frame.box(0x932e15,0,3.52,i,.153,.08,.171);
    frame.box(0xb68e4c,0,3.57,i,.153,.02,.151);
  }
  const g=frame.finish();
  const key=()=>Array.from({length:g.index.count/3},(_,j)=>g.index.array.slice(3*j,3*j+3).join(',')).sort();
  const original=key(),attr=g.attributes,box=g.boundingBox.clone(),array=g.index.array;
  const n=distanceIndex(g);
  assert.equal(n(150),g.index.count);
  assert.equal(n(236),32*36*2);
  assert.equal(n(1024),32*36);
  assert.equal(g.index.array,array);
  assert.equal(g.attributes,attr);
  assert.deepEqual(key(),original);
  assert.ok(g.boundingBox.equals(box));
  for(let i=0;i<n(1024);i++){
    const v=g.index.array[i];
    assert.equal(Math.floor(v/24)%4,0);
  }
});

test('镜头变焦按投影尺度恢复构件，共用同一网格的实例不互相改写',()=>{
  const frame=joinery(true);
  for(let i=0;i<39;i++)frame.box(0x777665,0,.02,i,.167,.039,.142);
  frame.box(0x73622e,0,1.572,0,2.414,3.4,1.934);
  const g=frame.finish(),m=new T.Mesh(g);
  const box=g.boundingBox;
  const shared=distanceDetail([{m,box},{m:m.clone(),box}]);
  const camera=new T.PerspectiveCamera(62,1.77,.12,6800);
  camera.position.set(273,5,0);
  assert.equal(shared.apply(camera),0);
  const detail=distanceDetail([{m,box}]);
  assert.equal(detail.apply(camera),1);
  assert.equal(g.drawRange.count,36);
  detail.restore();
  assert.equal(g.drawRange.count,Infinity);
  camera.zoom=3;
  camera.updateProjectionMatrix();
  assert.equal(detail.apply(camera),0);
  assert.equal(g.drawRange.count,Infinity);
});

test('宫殿远景只上传引用的顶点，每个三角形的纹理、颜色和朝向精确一致',()=>{
  const frame=joinery(true);
  for(let i=0;i<250;i++){
    frame.box(0x832716,0,.1,i*.03,.144,.112,.137);
    if(i%16===0)frame.box(0x694930,-1,2,i*.03,.61,4,.73);
  }
  const original=frame.finish(),m=new T.Mesh(original);
  const originalAttributes={...original.attributes};
  const detail=distanceDetail([{m,box:original.boundingBox}],{pack:true});
  assert.equal(original.attributes.position,originalAttributes.position);
  for(const k of ['normal','uv','color','finishId']){
    const a=originalAttributes[k],b=original.attributes[k];
    assert.ok(b.isInterleavedBufferAttribute);
    assert.equal(b.data,original.attributes.uv.data);
    for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)assert.equal(a.getComponent(i,j),b.getComponent(i,j));
  }
  const camera=new T.PerspectiveCamera(62,1.77,.12,6800);
  camera.position.set(743,5,0);
  assert.equal(detail.apply(camera),1);
  const remote=m.geometry;
  assert.notEqual(remote,original);
  assert.ok(remote.attributes.position.count<original.attributes.position.count*.12);
  assert.deepEqual(Object.keys(remote.attributes),Object.keys(original.attributes));
  assert.equal(remote.drawRange.count,16*36);
  for(const [name,a] of Object.entries(original.attributes)){
    const b=remote.attributes[name];
    for(let i=0;i<remote.drawRange.count;i++){
      const u=original.index.array[i],v=remote.index.array[i];
      for(let j=0;j<a.itemSize;j++)assert.equal(a.getComponent(u,j),b.getComponent(v,j));
    }
  }
  assert.ok(remote.boundingBox.equals(original.boundingBox));
  detail.restore();
  assert.equal(m.geometry,original);
  assert.equal(m.geometry.drawRange.count,Infinity);
  camera.position.set(3,4,0);
  assert.equal(detail.apply(camera),0);
  assert.equal(m.geometry,original);
  let freed=0;
  remote.addEventListener('dispose',()=>freed++);
  camera.position.set(732,5,0);
  detail.apply(camera);
  assert.equal(m.geometry,remote);
  detail.dispose();
  assert.equal(m.geometry,original);
  assert.equal(freed,1);
});

test('皇城长廊和院墙按同一开间建远景，抬镜看细节时恢复原网格',()=>{
  const structures=[];
  const kit={landmark(x,y,z,yaw,radius,name,build){
    const {geometry}=build({add(){},face(){}});
    const m=new T.Mesh(geometry);
    m.position.set(x,y,z);
    m.rotation.y=yaw;
    m.updateMatrixWorld();
    structures.push({m,geometry,box:geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)});
    return m;
  }};
  coveredWalk(kit,0,false,0,-84,84,{lanes:[-35,35]});
  wallLine(kit,0,false,-6,-107,107,[[-56,4],[56,4]]);
  wallLine(kit,0,false,-21,-54,54,[],true,true);
  const camera=new T.PerspectiveCamera(62,1.78,.12,6100);
  const detail=distanceDetail(structures,{pack:true,compact:true});
  camera.position.set(0,6,510);
  assert.equal(detail.apply(camera),5);
  let freed=0;
  for(const {m,geometry} of structures){
    const g=m.geometry;
    assert.ok(g.index.count<geometry.index.count*.6);
    assert.ok(g.attributes.position.count<geometry.attributes.position.count*.6);
    assert.ok(g.attributes.uv.isInterleavedBufferAttribute);
    assert.ok(g.boundingBox.min.distanceTo(geometry.boundingBox.min)<.03);
    assert.ok(g.boundingBox.max.distanceTo(geometry.boundingBox.max)<.03);
    g.addEventListener('dispose',()=>freed++);
  }
  detail.restore();
  camera.zoom=12;
  camera.updateProjectionMatrix();
  assert.equal(detail.apply(camera),0);
  for(const {m,geometry} of structures){
    assert.equal(m.geometry,geometry);
    assert.equal(geometry.drawRange.count,Infinity);
  }
  detail.dispose();
  assert.equal(freed,5);
});

test('重檐、匾额与须弥座远景保留轮廓，不注册第二套栏板、灯位和踏步',()=>{
  const spec={x:0,z:0,width:72,depth:41,bays:9,terraceH:6.1,wallH:11.3,baseY:3.4,doubleEave:true,role:'state',tiers:3,room:true,label:'文德殿'};
  const detail={add(){},face(){}},root=new T.Mesh(),plan=palaceProfile(spec);
  const near=palaceTimber(plan,detail),court=palaceTerrace(spec,root,detail);
  const entryCount=STAIR_AUDIT_LOG.length,board=plan.board;
  const remote=palaceTimber(plan,detail,joinery(false)),distant=palaceTerrace(spec,null,detail);
  for(const [a,b] of [[near,remote],[court,distant]]){
    const g=a.geometry,f=b.geometry;
    assert.ok(f.index.count<g.index.count*.39);
    assert.ok(f.attributes.position.count<g.attributes.position.count*.39);
    assert.ok(g.boundingBox.min.distanceTo(f.boundingBox.min)<.55);
    assert.ok(g.boundingBox.max.distanceTo(f.boundingBox.max)<.55);
    assert.equal(b.site.lights.length,0);
    assert.equal(b.site.blocks.length,0);
  }
  assert.equal(STAIR_AUDIT_LOG.length,entryCount);
  assert.equal(plan.board,board);
  assert.ok(board?.width>1);
});

function room(open=false){
  const root=new T.Group(),group=new T.Group();
  const fixed=new T.Group(),life=new T.Group();
  fixed.name='bianliang-static-landmarks-and-walls';
  life.name='bianliang-dynamic-life';
  const entry=new T.Mesh(new T.BoxGeometry(25,8,18));
  entry.position.set(31,2,43);
  group.add(entry);
  root.add(group,fixed,life);
  const plan={sanctum:true,w:24,d:18,walk:1.4,b:2,eaves:9,opening:6,through:open};
  const palaces={landmarks:[{entry,plan}],group};
  const camera=new T.PerspectiveCamera(59,1.711,.1,6500);
  function view(x,y,z){
    camera.position.set(31,5.7,45);
    camera.lookAt(x,y,z);
    camera.updateMatrixWorld();
    return camera;
  }
  root.updateMatrixWorld(true);
  return {root,palaces,fixed,life,colliders:[],view};
}

test('可用半精度时只缩减静态着色数据，保留坐标、纹理缝和材质编号',()=>{
  const frame=joinery(true);
  for(let i=0;i<48;i++)frame.box(0x598d83,4.125+i,20.5,17.385,1,4,2,0,.41,0,14);
  const g=frame.finish(),m=new T.Mesh(g),original={...g.attributes};
  const detail=distanceDetail([{m,box:g.boundingBox}],{pack:true,compact:true});
  assert.equal(g.attributes.position,original.position);
  for(const key of ['normal','color','uv','finishId']){
    const a=original[key],b=g.attributes[key];
    const shading=key==='normal'||key==='color';
    assert.equal(b.array.BYTES_PER_ELEMENT,shading&&globalThis.Float16Array?2:4);
    for(let i=0;i<a.count;i++)for(let k=0;k<a.itemSize;k++){
      const diff=Math.abs(a.getComponent(i,k)-b.getComponent(i,k));
      assert.ok(diff<=(shading?.00025:0));
    }
  }
  detail.dispose();
});

test('只在实墙内朝向封闭区域时跳过远景，门外和穿堂视线保持畅通',()=>{
  for(const open of [true,false]){
    const r=room(open);
    const test=templeInteriors(r.palaces);
    assert.equal(Boolean(test(r.view(31,6,34))),!open);
    assert.ok(!test(r.view(31,6,84)));
    assert.ok(!test(r.view(39,6,53)));
    const outside=r.view(31,6,34);
    outside.position.z+=11;
    outside.updateMatrixWorld();
    assert.ok(!test(outside));
  }
});

test('远景遮挡不影响实物碰撞、影子专用层或下一帧的门外视野',()=>{
  const world=room();
  const outside=new T.Mesh(new T.BoxGeometry(6,4,5));
  const prop=outside.clone(),hidden=outside.clone(),actor=outside.clone();
  outside.position.set(36,3,1400);
  outside.layers.enable(29);
  prop.position.set(31,5,41);
  hidden.position.copy(outside.position);
  hidden.visible=false;
  world.fixed.add(outside,prop,hidden);
  world.life.add(actor);
  const view=cityView(world);
  const before=outside.layers.mask;
  view.prepare(world.view(31,6,35));
  assert.ok(!outside.layers.isEnabled(0)&&outside.layers.isEnabled(29));
  assert.ok(prop.layers.isEnabled(0)&&actor.layers.isEnabled(0));
  assert.equal(hidden.visible,false);
  assert.equal(view.stats.hidden,1);
  view.prepare(world.view(31,6,68));
  assert.equal(outside.layers.mask,before);
  view.restore();
  assert.equal(outside.layers.mask,before);
  assert.equal(hidden.visible,false);
});

test('街面只省去远处小陈设。转身、俯瞰和拉近镜头时应恢复',()=>{
  const world=room();
  const small=new T.Mesh(new T.BoxGeometry(3,2,4));
  small.name='garden-bed-peach';
  small.position.set(31,4,642);
  small.layers.enable(29);
  const wall=small.clone();
  wall.name='garden-boundary';
  const side=wall.clone();
  side.position.x=900;
  world.fixed.add(small,wall,side);
  const view=cityView(world);
  const eye=world.view(31,6,84),mask=small.layers.mask;
  view.prepare(eye);
  assert.ok(!small.layers.isEnabled(0)&&small.layers.isEnabled(29));
  assert.ok(wall.layers.isEnabled(0));
  assert.ok(!side.layers.isEnabled(0));
  eye.zoom=2;
  eye.updateProjectionMatrix();
  view.prepare(eye);
  assert.equal(small.layers.mask,mask);
  eye.zoom=1;
  eye.updateProjectionMatrix();
  eye.position.y=120;
  eye.lookAt(small.position);
  eye.updateMatrixWorld();
  view.prepare(eye);
  assert.equal(small.layers.mask,mask);
  eye.lookAt(side.position);
  eye.updateMatrixWorld();
  view.prepare(eye);
  assert.equal(side.layers.mask,mask);
  view.restore();
  assert.deepEqual([wall.layers.mask,small.layers.mask,side.layers.mask],[mask,mask,mask]);
});

test('两岸货棚和州桥栏杆随镜头切换，水中倒影、阴影重绘和船灯不丢失',()=>{
  const world=room(),sun={shadow:{autoUpdate:false,needsUpdate:false}};
  function branch(parent,name){
    const group=new T.Group();group.name=name;parent.add(group);return group;
  }
  const port=branch(world.root,'zhouqiao-harbor');
  const quay=branch(port,'quay-州桥');
  const bridge=branch(world.root,'zhouqiao-masonry-and-lights');
  const axis=branch(bridge,'zhouqiao-stone-crossing');
  axis.position.z=26;
  function fittings(group,name,cast){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2);
    mesh.name=name;mesh.castShadow=cast;
    for(let i=0;i<2;i++){
      mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(0,16,(i?30:-30)-group.position.z));
      mesh.setColorAt(i,new T.Color(i,.2,.3));
    }
    group.add(mesh);return mesh;
  }
  const tent=fittings(quay,'wharf-pleated-awnings',true);
  const rail=fittings(axis,'zhouqiao-open-balustrade',true);
  const cargo=fittings(quay,'wharf-grain',false);
  const boat=fittings(branch(port,'landing-12'),'bian-lantern-rims',false);
  const camera=new T.PerspectiveCamera(36,1,.1,800);
  camera.position.set(0,8,0);
  const view=cityView(world,sun);
  function look(z,y=16){
    camera.lookAt(0,y,z);camera.updateMatrixWorld();view.prepare(camera);
  }
  look(-30);
  for(const m of [tent,rail,cargo]){
    assert.equal(m.count,1);assert.equal(m.instanceColor.getX(0),0);
    assert.ok(m.boundingSphere.radius>=30);
  }
  look(30,-16);
  for(const m of [tent,rail,cargo]){
    assert.equal(m.count,1);assert.equal(m.instanceColor.getX(0),1);
  }
  sun.shadow.needsUpdate=true;
  look(-30);
  assert.deepEqual([rail.count,tent.count,cargo.count,boat.count],[2,2,1,2]);
  sun.shadow.needsUpdate=false;look(30);
  assert.deepEqual([rail.count,tent.count,cargo.count,boat.count],[1,1,1,2]);
  view.restore();view.dispose();
});

test('反射中可见的檐角保留，转身和变焦按当前镜头切换，旗帜各自保留风向和染色',()=>{
  const view=cityFrustum();
  const camera=new T.PerspectiveCamera(37,1,.1,7000);
  camera.position.set(0,8,0);
  const set=(z,zoom=1)=>{
    camera.lookAt(0,8,z);
    camera.zoom=zoom;camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    view.update(camera);
  };
  const reflected=extent(0,16,-30,1,1,1);
  camera.lookAt(0,-16,-30);
  camera.updateMatrixWorld();
  view.update(camera);
  assert.ok(view.visible(reflected));
  assert.ok(!view.visible(reflected,false));

  const geom=new T.BoxGeometry(1,2,1);
  const phases=new T.InstancedBufferAttribute(new Float32Array(16),4);
  geom.setAttribute('aBannerAnim',phases);
  const mesh=new T.InstancedMesh(geom,new T.MeshBasicMaterial(),4);
  const flags=[[0,-100],[0,50],[20,-100],[71,50]];
  for(const [i,[x,z]] of flags.entries()){
    mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(x,8,z));
    mesh.setColorAt(i,new T.Color(i/4,.1,.4));
    phases.setXYZW(i,i,1,2,3);
  }
  const stream=instanceCells(mesh,8,.24);
  function match(visible){
    stream.select(box=>view.visible(box,false));
    assert.equal(mesh.count,visible.length);
    for(const [i,key] of visible.entries()){
      assert.equal(phases.getX(i),key);
      assert.equal(mesh.instanceColor.getX(i),key/4);
      assert.equal(mesh.instanceMatrix.array[16*i+12],flags[key][0]);
      assert.equal(mesh.instanceMatrix.array[16*i+14],flags[key][1]);
    }
  }
  set(-30);match([0,2]);
  const version=phases.version;
  match([0,2]);
  assert.equal(phases.version,version);
  set(30);match([1]);
  set(-30,3);match([0]);
  set(30,.15);match([1,3]);
  set(-30);match([0,2]);
});

test('从街面看，门洞保留视线，临街铺子的封闭部分能遮住远处的家具和墙体',()=>{
  const world=room();
  world.palaces.landmarks=[];
  const stone=new T.Mesh(new T.BoxGeometry(4,3,3)),gap=stone.clone();
  stone.position.set(31,4,472);
  gap.position.set(162,4,472);
  world.fixed.add(stone,gap);
  const walls=world.colliders;
  walls.push({type:'box',tag:'landmark-wall',min:[26,2,69],max:[36,14,76],eaveY:10});
  walls.push({type:'box',tag:'landmark-door',min:[36,2,69],max:[46,14,76]});
  const c=world.view(31,4,472),view=cityView(world);
  view.prepare(c);
  assert.equal(stone.layers.isEnabled(0),false);
  assert.equal(gap.layers.isEnabled(0),true);
  view.restore();
  assert.equal(stone.layers.isEnabled(0),true);
  c.position.y=13;
  c.updateMatrixWorld();
  view.prepare(c);
  assert.equal(stone.layers.isEnabled(0),true);
  view.restore();
});

test('远处合并围墙时逐顶点对齐原墙，门洞、近景和独立图层都不受影响',()=>{
  const root=new T.Group(),material=new T.MeshStandardMaterial();
  root.rotation.y=.12;
  root.position.set(21,7,-3);
  const kit={landmark(x,y,z,angle,radius,name,build){
    const m=new T.Mesh(build().geometry,material);
    m.position.set(x,y,z);
    m.rotation.y=angle;
    m.name=name;
    m.receiveShadow=true;
    root.add(m);
    return m;
  }};
  const walls=[36,60,124,174].map((x,i)=>gardenBoundary(kit,x,30,2,i%2===0,16,5.2));
  root.updateMatrixWorld();
  const fixed=walls.map(m=>({m,box:new T.Box3().setFromObject(m)}));
  const original=walls.map(m=>m.geometry),camera=new T.PerspectiveCamera(62,1,.2,2000);
  const detail=distanceDetail(fixed,{pack:true,compact:true});
  assert.equal(detail.runs.length,1);
  const group=detail.runs[0].m,hidden=[];
  const apply=()=>detail.apply(camera,m=>{hidden.push(m);m.layers.disable(0);});
  function restore(){
    detail.restore();
    for(const m of hidden.splice(0))m.layers.enable(0);
    assert.ok(!group.visible&&walls.every((m,i)=>m.geometry===original[i]));
  }
  camera.position.set(92,10,870);
  apply();
  assert.ok(group.visible&&walls.every(m=>!m.layers.isEnabled(0)));
  let n=0;
  const p=group.geometry.attributes.position,a=new T.Vector3(),b=new T.Vector3();
  for(const m of walls){
    const pos=m.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      a.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
      b.fromBufferAttribute(p,n++).applyMatrix4(group.matrixWorld);
      assert.ok(a.distanceTo(b)<.0001);
    }
  }
  assert.equal(n,p.count);
  restore();
  walls[2].layers.set(29);
  apply();
  assert.ok(!group.visible&&walls[0].layers.isEnabled(0));
  restore();
  assert.equal(walls[2].layers.mask,1<<29);
  walls[2].layers.set(0);
  camera.position.z=300;
  apply();
  assert.ok(!group.visible&&walls.every((m,i)=>m.geometry===original[i]));
  restore();
  detail.dispose();
  assert.equal(group.parent,null);
});

test('只在远景收起室内小件，变焦、走近和独立渲染层仍保留陈设',()=>{
  const world=room(),suite=new T.Group();
  world.palaces.landmarks=[];
  const stone=new T.Mesh(new T.BoxGeometry(6,3,3));
  suite.name='estate-furniture';
  suite.position.set(31,4,473);
  const table=stone.clone();
  table.layers.enable(29);
  suite.add(table);
  stone.position.copy(suite.position);
  world.palaces.group.add(stone,suite);
  const c=world.view(31,4,473),view=cityView(world);
  view.prepare(c);
  assert.ok(stone.layers.isEnabled(0)&&table.layers.isEnabled(29)&&!table.layers.isEnabled(0));
  c.zoom=2;
  c.updateProjectionMatrix();
  view.prepare(c);
  assert.ok(table.layers.isEnabled(0));
  c.zoom=1;
  c.updateProjectionMatrix();
  c.position.z=450;
  c.updateMatrixWorld();
  view.prepare(c);
  assert.ok(table.layers.isEnabled(0));
  view.restore();
});
