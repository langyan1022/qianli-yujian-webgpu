import test from 'node:test';
import assert from 'node:assert/strict';
import {watchBasin} from '../src/huaguo/tide.js';
import {islandView} from '../src/huaguo/island-view.js';
import {celestialStone} from '../src/huaguo/peak.js';
import {greatFalls} from '../src/huaguo/cascade.js';
import * as T from 'three/webgpu';
import {headwater,isle,curtainZ,inCave,waterLevel,approachY,backWall,needle,caveHalf,fordX,innerPool} from '../src/huaguo/survey.js';
import {mountainPath} from '../src/huaguo/ascent.js';
import {surveyIsland} from '../src/huaguo/terrain.js';
import {footing,terraces,ceiling} from '../src/huaguo/footing.js';
import {buildStoneTrail} from '../src/huaguo/stone-path.js';
import {waterCurtainCave} from '../src/huaguo/grotto.js';
import {peachGroves} from '../src/huaguo/orchard.js';
import {createExcursion,followRider,islandAction} from '../src/huaguo/excursion.js';
const path=mountainPath(),top=surveyIsland(path),land=footing(top,path),root=new T.Scene(),colliders=[],mat=new T.MeshStandardMaterial();
buildStoneTrail(root,path,mat,colliders);
const cave=waterCurtainCave(root,mat,mat,colliders);
const grove=peachGroves(root,land,path,mat,colliders);
const peak=celestialStone(root,land,path,colliders);
const falls=greatFalls(root);
const r=createExcursion(root,land,colliders,new T.Group(),()=>{});
const {p,sim,tour}=r;
const camera=new T.PerspectiveCamera(60,1.76,.072,4000);
const cam=followRider(camera,land,r);
const walkKeys=new Set(['KeyW','ShiftLeft']);
const flyKeys=new Set(['KeyW']);

test('树干或石壁使镜头缩至肩内时隐藏披风，恢复距离后重新显示',()=>{
  let wall=0;
  const lens=new T.PerspectiveCamera();
  const subject={p:{position:[0,1,0],pitch:0,yaw:0},sim:{trunkGridColliders:[]},tour:{isWalking:true}};
  const view=followRider(lens,{obstructsCamera:(x,y,z)=>z>wall},subject);
  for(const walk of [true,false]){
    subject.tour.isWalking=walk;
    wall=0;
    view.frame();
    assert.equal(view.hideRider,true);
    assert.equal(view.first,false);
    wall=Infinity;
    view.frame();
    assert.equal(view.hideRider,false);
    view.change();view.frame();
    assert.equal(view.hideRider,true);
    view.change();view.frame();
    assert.equal(view.hideRider,false);
  }
});

test('花果山七处落点都能站稳，地面与洞顶分层，传送阵不在初始触发范围',()=>{
  for(const place of terraces){
    assert.ok(r.visit(place.id),place.name);
    assert.equal(tour.isWalking,!place.fly);
    const [x,y,z]=p.position;
    assert.ok(Math.hypot(x-place.x,z-place.z)<.016,place.name+' '+p.position);
    if(!place.fly)assert.ok(Math.abs(y-land.surface(x,z,y))<.03);
    cam.frame();
    assert.ok(!land.obstructsCamera(...camera.position.toArray()),place.name);
  }
  assert.ok(r.visit('needle'));
  cam.frame();
  camera.updateMatrixWorld();
  const hero=new T.Vector3(...p.position).add(new T.Vector3(0,1.71,0)).project(camera);
  const staffY=(needle.cap+needle.foot)*.5;
  for(const h of [staffY-10,staffY+10]){
    const glyph=new T.Vector3(needle.x,h,needle.z).project(camera);
    assert.ok(Math.abs(glyph.y)<.86&&Math.abs(glyph.x)<.45&&glyph.x-hero.x>.16);
  }
  const topZ=-31.585,upper=headwater(topZ);
  assert.ok(inCave(upper.x,topZ));
  assert.ok(land.surface(upper.x,topZ,103)>85);
  assert.ok(land.surface(upper.x,topZ,16)<16);
  assert.equal(waterLevel(upper.x,topZ,16),0);
  assert.equal(waterLevel(upper.x,topZ,103),upper.h);
  const arch=ceiling(4.5,-24);
  assert.ok(!land.blocked(4.5,arch-2.47,-24));
  assert.ok(land.blocked(4.5,arch-1.77,-24));
  assert.ok(!land.blocked(4.5,15,-53));
  assert.ok(land.blocked(4.5,15,backWall(4.5)));
  assert.ok(curtainZ(4.5)-backWall(4.5)>103);
  assert.ok(ceiling(needle.x,needle.z)>needle.cap);
  assert.ok(caveHalf(needle.z)>32);
  assert.ok(!root.getObjectByName('huaguo-luminous-stone'));
  assert.ok(land.blocked(needle.x,16,needle.z));
  assert.equal(waterLevel(-8,-80,16),innerPool.y);
  assert.ok(land.surface(-8,-80,16)<innerPool.y);
  for(let z=-52;z>-92;--z)assert.ok(land.surface(fordX(z),z,16)>innerPool.y);
  assert.equal(sim.contactAt([4.5,16,-30]),null);
  assert.ok(sim.contactAt([4.5,47,-30]));
  assert.ok(Math.hypot(3.71-isle.gate[0],103-isle.gate[2])>14.5);
});

test('石径到水帘洞，三种步长各走三线往返，经过崖口不落水或跃上瀑顶',()=>{
  assert.ok(grove.fruits>100&&grove.blossomCount>44);
  for(const dt of [1/60,1/24,.071]){
    for(const x of [3.61,4.5,5.39]){
      for(const [z,goal,yaw] of [[46.34,-40,0],[-41.41,46.34,Math.PI]]){
        assert.ok(r.arrive(x,isle.floor,z,yaw,.1,true));
        for(let j=0;j*dt<25&&(goal-p.position[2])*(goal-z)>0;j++){
          const prev=p.position[1];
          r.advance(dt,j*dt,walkKeys);
          assert.ok(Math.abs(p.position[1]-prev)<.091);
          assert.ok(Math.abs(p.position[1]-approachY(p.position[2]))<.05);
          assert.equal(tour.isWaterWalking,false);
          if(Math.abs(p.position[2]-curtainZ(x))<1.5){
            cam.frame();
            assert.ok(!land.obstructsCamera(...camera.position.toArray()));
          }
        }
        assert.ok(Math.abs(p.position[2]-goal)<.336);
        assert.ok(Math.abs(p.position[0]-x)<.099);
      }
    }
  }
});

test('御剑进洞能穿过水帘，在后壁前停下，没有越过山石',()=>{
  r.arrive(4.5,16,47,0,0);
  let opened=0;
  for(let j=0;j<227;j++){
    r.advance(1/30,j/30,flyKeys);
    falls.update(1/30,p);
    opened=Math.max(opened,falls.opening.value);
    assert.ok(p.position[1]<17.8);
    assert.ok(p.position[2]>backWall(4.5));
  }
  assert.ok(opened>.65);
  assert.ok(falls.opening.value<.01);
  assert.ok(p.position[2]<-113);
  assert.ok(inCave(4.5,p.position[2]));
});

test('神针潭的石脊可从碑前跑通，碰撞、回声、两面阳文与头顶尺度一致',()=>{
  const {x,z,foot,cap,r:radius}=needle;
  const letters=root.getObjectByName('huaguo-needle-inscription');
  assert.ok(letters?.isMesh);
  const a=letters.geometry.attributes.position;
  let raised=0,minY=Infinity,maxY=-Infinity,back=0,low=Infinity,high=-Infinity;
  for(let j=0;j<a.count;j++){
    const px=a.getX(j),py=a.getY(j),pz=a.getZ(j);
    const offset=Math.hypot(px,pz)-radius;
    assert.ok(offset>-.095&&offset<.22);
    if(pz>0){
      minY=Math.min(minY,py);maxY=Math.max(maxY,py);
      if(offset>.14)raised++;
    }else{
      low=Math.min(low,py);high=Math.max(high,py);
      if(offset>.082)back++;
    }
  }
  assert.ok(raised>1200&&back>1200);
  assert.ok(Math.abs(maxY-minY-20)<.12&&Math.abs((minY+maxY)-(cap-foot))<.1);
  assert.ok(Math.abs(high-low-18.3)<.15&&Math.abs((low+high)-(cap-foot))<.1);
  assert.equal(cave.staff.knock({position:[x,160,z]}),false);
  assert.ok(r.arrive(4.5,foot,-36,0,.05,true));
  for(let i=0;i<512 && p.position[2]>z+5;i++){
    const [tx,,tz]=p.position;
    p.yaw=Math.atan2(fordX(tz-2)-tx,2);
    r.advance(1/30,i/30,walkKeys);
    assert.ok(!tour.isWaterWalking);
  }
  assert.ok(p.position[2]<z+5.2,'dry link '+p.position);
  p.yaw=Math.atan2(x-p.position[0],p.position[2]-z);
  assert.equal(islandAction(p,{},peak,cave.tablet),'叩神针');
  const sounds=[],audio={lakeQin(_x,_y,_z,hz){sounds.push(hz);}};
  assert.ok(cave.staff.knock(p,audio));
  assert.equal(cave.staff.knock(p,audio),false);
  for(let i=0;i<207;i++){
    r.advance(1/30,i/30,walkKeys);
    cave.update(i/30,1/30);
    assert.ok(Math.hypot(p.position[0]-x,p.position[2]-z)>radius+.27);
    if(i===25)assert.ok(cave.staff.echo.value>.97);
  }
  assert.equal(cave.staff.echo.value,0);
  assert.equal(sounds.length,6);
  assert.ok(Math.hypot(p.position[0]-x,p.position[2]-z)<radius+1);
  assert.ok(r.tour.setMode('flight'));
  for(let i=0;i<138;i++){
    r.advance(1/24,i/24,new Set(['Space']));
    assert.ok(p.position[1]+1.61<=ceiling(p.position[0],p.position[2]));
  }
  assert.ok(p.position[1]>65);
});

test('循登云径的每一阶上下，全程无卡步，最大落差低于十八厘米',()=>{
  const j=path.joints;
  for(const dt of [1/30,1/15]){
    for(const dir of [1,-1]){
      let k=dir>0?0:path.steps,t=0;
      assert.ok(r.arrive(j[k].x,j[k].y,j[k].z,0,0,true));
      while(k>=0&&k<=path.steps&&t<145){
        const [x,y,z]=p.position;
        const dest=j[k];
        if(Math.hypot(dest.x-x,dest.z-z)<.27){k+=dir;continue;}
        p.yaw=Math.atan2(dest.x-x,z-dest.z);
        r.advance(dt,t,walkKeys);t+=dt;
        assert.equal(tour.isWaterWalking,false);
        assert.ok(Math.abs(p.position[1]-y)<.18);
      }
      assert.equal(k,dir>0?path.steps+1:-1);
    }
  }
});

test('古碑、灵石各有范围，洞下不能隔山触发峰顶事件',()=>{
  const sound=[];
  const audio={lakeQin(...row){sound.push(row[3]);}};
  r.visit('cave');
  assert.match(cave.listen(p),/花果山福地.*水簾洞洞天/);
  assert.equal(cave.listen(p),undefined);
  assert.equal(peak.nearby(p),false);
  peak.listen(p,audio);
  assert.equal(sound.length,0);
  r.visit('summit');
  assert.ok(peak.nearby(p));
  assert.equal(cave.listen(p),undefined);
  peak.listen(p,audio);
  cam.frame();
  for(let j=0;j<127;j++)peak.update(1/30,camera,p,audio);
  assert.equal(sound.length,5);
  assert.ok(peak.flare.value>0);
});

import {peachTroupe} from '../src/huaguo/troupe.js';
import {ladenBough} from '../src/huaguo/peach-bough.js';
import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const binary=fs.readFileSync(new URL('../public/assets/creatures/peach-macaque.glb',import.meta.url));
const glb=await new GLTFLoader().parseAsync(binary.buffer.slice(binary.byteOffset,binary.byteOffset+binary.byteLength),'');
const bough=ladenBough(root,colliders);
const notices=[];
const troupe=await peachTroupe(root,land,text=>notices.push(text),glb);
const visitor=createExcursion(root,land,colliders,new T.Group(),(...msgs)=>notices.push(msgs),troupe.obstacle);
const eye=followRider(camera,land,visitor);
const idle=new Set();
function pump(keys=idle,step=1/30,dark=0){
  visitor.advance(step,0,keys);
  eye.frame();
  troupe.update(step,camera,visitor,null,dark);
}

test('灵猴使用独立骨架，在树上摘桃时手掌触到桃子，远离后隐去细毛',()=>{
  assert.equal(troupe.family.length,18);
  assert.equal(new Set(troupe.family.map(a=>a.model.mesh.skeleton)).size,18);
  assert.deepEqual(glb.animations.map(c=>c.name).sort(),['Bound','Eat','Leap','Offer','Perch','Pluck','Watch']);
  assert.ok(visitor.visit('peaches'));
  const monkey=troupe.family.find(a=>a.id==='picker');
  const {model}=monkey;
  assert.equal(model.mesh.skeleton.bones.length,35);
  assert.equal(model.coat.skeleton,model.mesh.skeleton);
  const point=new T.Vector3();
  let grip=false;
  for(let f=0;f<334;f++){
    pump();
    if(model.motion==='Pluck'&&monkey.fruitAt>1.32&&monkey.fruitAt<1.394){
      grip=true;
      assert.ok(model.left.getWorldPosition(point).distanceTo(bough.anchor)<.065);
      assert.ok(model.prop.getWorldPosition(point).distanceTo(bough.anchor)<.002);
      assert.equal(model.coat.visible,true);
    }
  }
  assert.ok(grip);
  visitor.visit('pond');pump();
  assert.equal(model.coat.visible,false);
});

test('看向古碑和峰顶时不误触灵猴，回身可逗猴，离开山顶不隔层触发',()=>{
  const action=()=>islandAction(visitor.p,troupe,peak,cave.tablet);
  visitor.visit('cave');pump();
  assert.equal(action(),'读碑');
  visitor.look(1.56,0);pump();
  assert.equal(action(),'逗小猴');
  visitor.visit('summit');pump();
  assert.equal(action(),'听石');
  visitor.visit('gate');pump();
  assert.equal(action(),'');
  assert.ok(troupe.family.every(a=>!a.model.obj.visible));
});

test('灵桃从掌心飞向主角，只回气一次，瞬移离开后不会隔空收到',()=>{
  visitor.visit('peaches');pump();
  visitor.p.energy=48;
  assert.equal(troupe.action,'逗小猴');
  assert.match(troupe.interact(visitor,null),/熟桃/);
  assert.equal(troupe.interact(visitor,null),'');
  for(let i=0;i<53;i++)pump();
  assert.ok(troupe.gift.active);
  assert.equal(visitor.p.energy,48);
  assert.equal(troupe.current.model.prop.visible,false);
  assert.equal(troupe.current.model.motion,'Offer');
  for(let i=0;i<106;i++)pump();
  assert.equal(visitor.p.energy,76);
  assert.equal(troupe.gift.active,false);
  assert.match(troupe.interact(visitor,null),/桃核/);
  visitor.visit('cave');visitor.look(1.56,0);pump();
  assert.match(troupe.interact(visitor,null),/熟桃/);
  for(let i=0;i<53;i++)pump();
  assert.equal(troupe.gift.active,true);
  visitor.visit('summit');visitor.p.energy=51;
  for(let i=0;i<36;i++)pump();
  assert.equal(visitor.p.energy,51);
  assert.equal(troupe.gift.active,false);
  assert.equal(troupe.current,null);
});

test('猴群给行人让路，白天与夜间三条线都能从桃林跑入洞中再返回',()=>{
  const position=new T.Vector3();
  for(const x of [3.61,4.5,5.39]){
    for(const [z,end,yaw,dark] of [[46.35,-40,0,0],[-41.52,46,Math.PI,.92]]){
      assert.ok(visitor.arrive(x,isle.floor,z,yaw,.1,true));
      for(let j=0;j<350&&(end-visitor.p.position[2])*(end-z)>0;j++){
        pump(walkKeys,.071,dark);
        position.fromArray(visitor.p.position);
        assert.ok(Math.abs(position.x-x)<.06);
        for(const a of troupe.family){
          if(!a.path||!a.model.obj.visible)continue;
          const origin=a.model.obj.position;
          assert.ok(origin.y>=14&&origin.y<15,a.id);
          assert.ok(position.distanceToSquared(origin)>.55**2,a.id);
        }
      }
      assert.ok(Math.abs(visitor.p.position[2]-end)<.34);
    }
  }
});

test('水潭完全被坡地遮挡才暂停反射，转向、接近、变焦和水面重现立即恢复',()=>{
  const basin=new T.Mesh(new T.PlaneGeometry(15,15)),eye=new T.PerspectiveCamera(63,1.78,.01,1400);
  let blocked=true,rendered=0;
  const mirror={updateBefore(){rendered++;}};
  const renderer={backend:{isWebGPUBackend:true},isOccluded:m=>m===basin&&blocked};
  const stats=watchBasin(basin,mirror);
  const shot=()=>mirror.updateBefore({camera:eye,renderer});
  for(let k=0;k<6;k++)shot();
  assert.equal(rendered,3);
  assert.equal(stats.skipped,3);
  for(const change of [
    ()=>{eye.position.z+=.35;},
    ()=>{eye.rotation.y+=.12;},
    ()=>{eye.zoom=2;eye.updateProjectionMatrix();},
    ()=>{blocked=false;},
  ]){
    const before=rendered;
    change();
    shot();
    assert.equal(rendered,before+1);
    for(let i=0;i<4;i++)shot();
  }
});

test('倒影仅在远处静止时短时复用，近岸、前进和改变视场角都立即更新',()=>{
  const basin=new T.Mesh(new T.PlaneGeometry(10,7)),camera=new T.PerspectiveCamera();
  const mirror={updateBefore(){}},renderer={backend:{isWebGPUBackend:true}};
  const stats=watchBasin(basin,mirror);
  const draw=time=>mirror.updateBefore({camera,renderer,time});
  camera.position.set(1,0,50);
  for(const t of [0,.014,.036,.069,.081])draw(t);
  assert.equal(stats.captures,2);
  assert.equal(stats.reused,3);
  camera.position.z-=.166;
  draw(.094);
  camera.aspect=1.46;
  camera.updateProjectionMatrix();
  draw(.108);
  camera.position.z=4;
  for(const t of [.124,.147,.179,.205])draw(t);
  assert.equal(stats.captures,8);
});

test('花果山从海面转回桃林，保留镜头、倒影和太阳能看到的所有地形',()=>{
  const group=new T.Group(),sun=new T.DirectionalLight();
  const surface=new T.PlaneGeometry(320,320,117,119).rotateX(-Math.PI/2);
  const pos=surface.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setY(i,isle.pool+4+.01*pos.getZ(i));
  const hill=new T.Mesh(surface);
  hill.name='huaguo-foothills';
  hill.castShadow=true;
  group.add(hill);
  sun.position.set(110,378,130);
  sun.target.position.set(0,0,0);
  sun.shadow.camera.right=34;
  const view=islandView(group,[],new T.Group());
  const source=hill.geometry.index.array.slice();
  const eye=new T.PerspectiveCamera(62,16/9,.1,1800);
  eye.position.set(0,28,0);
  const frustum=new T.Frustum(),point=new T.Vector3(),dir=sun.position.clone().normalize();
  let first;
  for(const angle of [0,Math.PI/2,Math.PI,0]){
    eye.rotation.y=angle;
    view.update(eye,sun);
    frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
    const visible=new Set(hill.geometry.index.array.slice(0,view.stats.triangles*3));
    assert.ok(view.stats.triangles<view.stats.source);
    if(!first)first=visible;
    else if(!angle)assert.deepEqual(visible,first);
    for(const i of source){
      if(visible.has(i))continue;
      point.fromBufferAttribute(pos,i);
      assert.ok(!frustum.containsPoint(point));
      assert.ok(point.lengthSq()-point.dot(dir)**2>2*34**2);
      point.y=2*isle.pool-point.y;
      assert.ok(!frustum.containsPoint(point));
    }
  }
});

test('花果山山巅背向山脚时跳过空地形，回望时恢复网格与索引',()=>{
  const root=new T.Group(),camera=new T.PerspectiveCamera(60,16/9,.1,1000);
  const cliff=new T.Mesh(new T.PlaneGeometry(96,64,48,36));
  cliff.name='huaguo-cliff';
  root.add(cliff);
  const view=islandView(root,[],new T.Group());
  camera.position.set(0,0,120);
  view.update(camera);
  const full=cliff.geometry.index.count;
  assert.ok(view.stats.source>0);
  assert.equal(view.stats.triangles*3,full);
  for(const yaw of [Math.PI,Math.PI+.01]){
    camera.rotation.y=yaw;
    view.update(camera);
    assert.equal(cliff.geometry.drawRange.count,0);
    assert.equal(cliff.visible,false);
  }
  camera.rotation.y=0;
  view.update(camera);
  assert.equal(cliff.visible,true);
  assert.equal(cliff.geometry.drawRange.count,full);
});
