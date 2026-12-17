import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Box3,Group,Vector3} from 'three/webgpu';
import {paddockPoint,CIRCUIT,STRIDE,STANCE} from '../src/world/paddock-track.js';
import {prepareHorses,prepareHorseTiers} from '../src/world/stable-horses.js';
import {roadMount,horseTraffic} from '../src/world/road-horses.js';
import {roadSteps} from '../src/world/horse-travel.js';
import {tackKit} from '../src/world/riding-tack.js';
import {courtyardActors} from './helpers/courtyard-actors.js';
import {stableHerd} from '../src/world/stable-herd.js';
import {stallSites} from '../src/bianliang/stable-plan.js';

const raw=await readFile(new URL('../public/assets/creatures/river-horse.glb',import.meta.url));
const glb=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'');
const pack=prepareHorses(glb);

test('围场四马在两道回弯上保持间距，过起点时方向和速度连续',()=>{
  for (let d=-1;d<CIRCUIT;d+=.075) {
    const at=paddockPoint(d), after=paddockPoint(d+.001);
    assert.ok(Math.abs((after.x-at.x)*1000-Math.sin(at.yaw))<.0002);
    assert.ok(Math.abs((after.z-at.z)*1000-Math.cos(at.yaw))<.0002);
    assert.ok(at.x>21 && at.x<50 && at.z>23 && at.z<35);
    for(let i=1;i<4;i++){
      const b=paddockPoint(d+CIRCUIT*i/4);
      assert.ok(Math.hypot(at.x-b.x,at.z-b.z)>8.65);
    }
  }
});

test('逐顶点核对四蹄的落地、腾空与错蹄，含一整个回弯和接缝',()=>{
  const parent=new Group(), {obj,pose}=pack.make(1,'Walk');
  const skin=obj.getObjectByName('River_horse');
  assert.equal(skin.skeleton.bones.length,23);
  assert.equal(glb.animations.find(c=>c.name==='Walk').duration,1);
  const soles=[[],[],[],[]], point=new Vector3(), ref=[];
  const positions=skin.geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    point.fromBufferAttribute(positions,i);
    if(point.y<.0001)soles[(point.x<0?2:0)+(point.z>0?1:0)].push(i);
  }
  for(const sole of soles)assert.equal(sole.length,16);
  const box=new Box3(), track={}, high=[0,0,0,0];
  let drift=0,lowest=0,clearance=Infinity;
  parent.add(obj);
  for(let i=0;i<1920;i++){
    const t=i/120,d=-15.64+STRIDE*t;
    paddockPoint(d,track);
    parent.position.set(track.x,0,track.z);
    parent.rotation.y=track.yaw;
    pose(t,d);
    parent.updateMatrixWorld(true);
    const steps=[];
    for(let j=0;j<4;j++){
      const phase=(t-j*.25+1)%1;
      box.makeEmpty();
      for(const k of soles[j]){
        point.fromBufferAttribute(positions,k);
        box.expandByPoint(skin.applyBoneTransform(k,point).applyMatrix4(skin.matrixWorld));
      }
      const at=box.getCenter(new Vector3());
      for(const p of steps)clearance=Math.min(clearance,at.distanceTo(p));
      steps.push(at);
      if(phase<STANCE){
        ref[j]??=at;
        drift=Math.max(drift,at.distanceTo(ref[j]));
      }else ref[j]=null;
      lowest=Math.min(lowest,box.min.y);
      high[j]=Math.max(high[j],box.min.y);
    }
  }
  assert.ok(lowest>-.001,'蹄尖埋入地面 '+lowest);
  assert.ok(drift<.003,'支撑期滑动 '+drift);
  assert.ok(clearance>.175,'换步相撞 '+clearance);
  assert.ok(high.every(h=>h>.123 && h<.18));
});

test('马厩采食高度与槽料齐平，邻栏的骨架独立',()=>{
  const feed=pack.make(0,'Feed'),rest=pack.make(2,'Rest');
  const skin=feed.obj.getObjectByName('River_horse');
  assert.notEqual(skin.skeleton,rest.obj.getObjectByName(skin.name).skeleton);
  const point=new Vector3(), positions=skin.geometry.attributes.position, lips=[];
  for(let i=0;i<positions.count;i++){
    point.fromBufferAttribute(positions,i);
    if(point.z>1.121 && point.y<1.47)lips.push(i);
  }
  assert.ok(lips.length>10);
  for (let i=0;i<13;i++){
    feed.pose(2.24+i*.244);
    feed.obj.updateMatrixWorld(true);
    const box=new Box3();
    for(const k of lips) {
      point.fromBufferAttribute(positions,k);
      box.expandByPoint(skin.applyBoneTransform(k,point));
    }
    assert.ok(box.min.y+.21>.78 && box.min.y+.21<.87);
    assert.ok(box.min.z>.71 && box.max.z<1.33);
  }
});

test('官驿近景换入骨骼，采食时嘴不穿木槽，换街后原院隐藏',async()=>{
  const parent=new Group();
  const entries=stallSites().map(([x,z,yaw,posture],i)=>({x,z,y:2.718,yaw,posture,phase:.94*i}));
  let requests=0;
  const herd=stableHerd(parent,entries,async()=>{requests++;return pack;});
  assert.equal(herd.update(entries[0],0).size,0);
  await Promise.resolve();
  const p=new Vector3();
  let low=2;
  for(let j=0;j<64;j++){
    assert.equal(herd.update(entries[0],.11*j).size,7);
    const {obj}=herd.rigs[0];
    obj.updateMatrixWorld(true);
    const skin=obj.getObjectByName('River_horse'),pos=skin.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      skin.applyBoneTransform(i,p.fromBufferAttribute(pos,i));
      if(p.z<.72)continue;
      assert.ok(p.y>.558,'马嘴低于槽沿');
      low=Math.min(low,p.y);
    }
  }
  assert.ok(low<.617);
  assert.equal(herd.update(entries[8],12).size,7);
  assert.equal(herd.update(entries[15],14).size,5);
  assert.equal(parent.children.filter(o=>o.visible).length,5);
  assert.equal(herd.update(null,14).size,0);
  assert.equal(requests,1);
});

function hooves(obj){
  const skin=obj.getObjectByName('River_horse'),p=new Vector3();
  const positions=skin.geometry.attributes.position,soles=[[],[],[],[]];
  for(let i=0;i<positions.count;i++){
    p.fromBufferAttribute(positions,i);
    if(p.y<.0001)soles[(p.x<0?2:0)+(p.z>0?1:0)].push(i);
  }
  return {soles,at(k){return skin.applyBoneTransform(k,p.fromBufferAttribute(positions,k)).applyMatrix4(skin.matrixWorld);}};
}

test('四种步态和驻足的中景、影子保留蹄底、骨架、接地高度与当前镜头档位',async()=>{
  const tiers=await prepareHorseTiers(glb);
  const {obj,pose}=tiers.road(2);
  const skin=obj.getObjectByName('River_horse');
  const full=skin.geometry, indices=hooves(obj).soles.flat();
  assert.equal(indices.length,64);
  const soles=indices.map(()=>new Vector3()), q=new Vector3();
  for(const d2 of [0,26*26,21*21,14*14]){
    for(let i=0;i<5;i++){
      for(let t=0;t<1;t+=.125){
        pose(t,t,[0,1,2,3,4].map(n=>Number(n===i)),d2);
        obj.updateMatrixWorld(true);
        const view=skin.geometry;
        assert.equal(view===full,d2<20**2);
        if(view!==full)assert.ok(view.index.count/3<15000);
        skin.onBeforeShadow();
        const shadow=skin.geometry;
        assert.ok(shadow.index.count/3<5300);
        assert.equal(shadow.attributes.skinIndex,view.attributes.skinIndex);
        indices.forEach((k,n)=>skin.getVertexPosition(k,soles[n]));
        skin.onAfterShadow();
        indices.forEach((k,n)=>{
          skin.getVertexPosition(k,q);
          assert.ok(soles[n].distanceTo(q)<1e-7);
        });
        assert.equal(skin.geometry,view);
        if(t===0&&i===0)for(const g of [view,shadow]){
          const used=new Set(g.index.array);
          for(const k of indices)assert.ok(used.has(k),'蹄底顶点 '+k);
        }
      }
    }
  }
});

test('小跑对角落蹄，三拍跑步错开领步，支撑相的蹄心稳住且换步不碰撞',()=>{
  for(const mode of [2,3,4]){
    const horse=pack.road(1),{length,stance,offset}=roadSteps[mode];
    const {soles,at}=hooves(horse.obj),bounds=new Box3();
    const weights=[0,0,0,0,0],ref=[],peak=[0,0,0,0];
    weights[mode]=1;
    for(let i=0;i<=600;i++){
      const t=i/300;
      horse.obj.position.z=length*t;
      horse.pose(t,t%1,weights);
      horse.obj.updateMatrixWorld(true);
      const hoofs=[];
      for(let j=0;j<4;j++){
        bounds.makeEmpty();
        for(const k of soles[j])bounds.expandByPoint(at(k));
        const mid=bounds.getCenter(new Vector3());
        assert.ok(bounds.min.y>-.002);
        peak[j]=Math.max(peak[j],bounds.min.y);
        if((t+1-offset[j])%1<=stance){
          ref[j]??=mid;
          assert.ok(mid.distanceTo(ref[j])<.002);
        }else ref[j]=null;
        for(const other of hoofs)assert.ok(mid.distanceTo(other)>.22);
        hoofs.push(mid);
      }
    }
    assert.ok(peak.every(h=>mode===4?h>.32&&h<.36:h>.174&&h<.26));
  }
});

test('坡弯慢步、小跑、跑步和停车，逐顶点检查承重蹄和缰绳抓点',async()=>{
  const humans=await courtyardActors(),kit=tackKit();
  const hill=(x,z)=>1.6+.13*z+.32*Math.sin(.5*x);
  for(const cart of [false,true]){
    const root=new Group(),mount=roadMount(root,pack,humans,kit,cart?6:0,hill);
    const {soles,at}=hooves(mount.horse.obj);
    const point=new Vector3(),grip=new Vector3();
    for(const r of [6.4,10.2])for(const speed of [1.21,3.9,6.8]){
      const vehicle={scale:1.26,phase:.135,cruiseSpeed:speed,_bodyScale:.96};
      const held=[],visits=[0,0,0,0];
      for(let j=0;j<244;j++){
        const t=j/60,yaw=speed*Math.min(t,3.65)/r;
        const ux=Math.sin(yaw),uz=Math.cos(yaw);
        Object.assign(vehicle,{curX:r-r*uz,curZ:r*ux,ux,uz,yaw,moving:t<3.65});
        mount.update(vehicle,1/60,t,4);
        root.updateMatrixWorld(true);
        for(const leg of mount.plant.feet){
          const i=leg.i;
          if(!leg.held){held[i]=null;continue;}
          if(t<3.65)visits[i]++;
          for(const k of soles[i]){
            const p=at(k);
            assert.ok(Math.abs(p.y-hill(p.x,p.z))<.002);
          }
          if(t<3.65){
            held[i]??=at(soles[i][0]).clone();
            assert.ok(at(soles[i][0]).distanceTo(held[i])<.001);
          }
        }
        const points=mount.reins.mesh.geometry.attributes.position;
        for(let i=0;i<2;i++){
          grip.setScalar(0);
          for(let k=0;k<5;k++)grip.add(point.fromBufferAttribute(points,i*105+k));
          mount.horse.obj.localToWorld(grip.multiplyScalar(.2));
          const hand=mount.rider.palms[i].localToWorld(point.set(0,.072,-.026));
          assert.ok(grip.distanceTo(hand)<.0001);
        }
      }
      assert.ok(visits.every(n=>n>40));
      assert.deepEqual(mount.gait.weights,[1,0,0,0,0]);
    }
  }
});

test('近景车马齐备后接管同一辆车，离开后交还，复用骨架且不重复挂载',async()=>{
  const humans=await courtyardActors(),parent=new Group();
  const rider={phase:.1,scale:1.31,curX:0,curZ:0,ux:0,uz:1,yaw:0,kind:'rider',id:5};
  const coach={...rider,curX:7,kind:'carriage',id:7};
  const traffic=horseTraffic(parent,()=>1,[rider],[coach],async()=>pack);
  const tick=(z,h,cart=true)=>traffic.update({x:0,z},.016,3,h,cart);
  tick(0,humans);
  assert.equal(traffic.riders.size,0);
  await Promise.resolve();
  tick(0,null);
  assert.equal(traffic.pulled.size,0);
  tick(0,humans,false);
  assert.ok(traffic.riders.has(rider));
  assert.equal(traffic.pulled.size,0);
  tick(0,humans);
  assert.ok(traffic.pulled.has(coach));
  assert.equal(traffic.pool.length,2);
  tick(50,humans);
  assert.ok(traffic.pool.every(m=>m.root.visible));
  tick(60,humans);
  assert.ok(traffic.pool.every(m=>!m.root.visible));
  assert.equal(traffic.riders.size+traffic.pulled.size,0);
  tick(50,humans);
  assert.equal(traffic.riders.size+traffic.pulled.size,0);
  tick(12,humans);
  assert.equal(traffic.pool.length,2);
  assert.equal(traffic.riders.size+traffic.pulled.size,2);
});
