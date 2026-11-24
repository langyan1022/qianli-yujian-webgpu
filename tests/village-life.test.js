import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorld} from '../src/world.js';

const scene=new THREE.Scene(),world=createWorld(scene,{textures:false}),life=world.villageLife,ground=world.landscape.groundAt;

test('村民沿真实干燥道路行走，院中动作与挑担持续变化',()=>{
  const start=life.villagers.map(actor=>actor.position.clone());
  const body=life.actorMeshes[0],initialBody=body.instanceMatrix.array.slice();
  const smokePosAttr = life.smoke.userData.particleAttributes?.position ?? life.smoke.geometry.attributes.position;
  const smoke=smokePosAttr.array.slice();
  let walking=0;
  for(let frame=0;frame<600;frame++){
    life.update(1/30);
    for(const actor of life.villagers){
      const {x,y,z}=actor.position;
      assert.ok(ground(x,z)>.4);
      assert.ok(y>=ground(x,z));
      if(!actor.userData.working){
        const points=actor.userData.path.points;
        assert.ok(points.some(point=>Math.hypot(point[0]-x,point[2]-z)<6));
        if(actor.userData.path.heightAt)assert.ok(y>=actor.userData.path.heightAt(x,z));
      }
    }
  }
  life.villagers.forEach((actor,index)=>{if(!actor.userData.working&&actor.position.distanceTo(start[index])>2)walking++;});
  assert.ok(walking>=8);
  assert.ok(life.workers.length>=4);
  assert.ok(life.villagers.some(actor=>actor.userData.carrying));
  assert.notDeepEqual(body.instanceMatrix.array,initialBody);
  assert.notDeepEqual(smokePosAttr.array,smoke);
});

test('草木根部使用实际地形，树林与竹丛位于山地并分区绘制',()=>{
  for(const placements of [life.grass,life.reeds,life.flowers,life.forest,life.bamboo]){
    assert.ok(placements.length>0);
    for(const point of placements)assert.ok(Math.abs(point.y-ground(point.x,point.z))<1e-7);
  }
  assert.ok(life.forest.length>300);
  assert.ok(life.forest.every(tree=>tree.y>5));
  assert.ok(life.vegetation.grass.children.length>10);
  for(const group of Object.values(life.vegetation))for(const mesh of group.children){assert.ok(mesh.isInstancedMesh);assert.equal(mesh.frustumCulled,true);assert.ok(mesh.boundingSphere.radius>0);}
});

test('暂停会冻结村民、炊烟、草木风动以及实例姿态',()=>{
  const smokePosAttr2 = life.smoke.userData.particleAttributes?.position ?? life.smoke.geometry.attributes.position;
  const positions=life.villagers.map(actor=>actor.position.toArray()),pose=life.actorMeshes[0].instanceMatrix.array.slice(),smoke=smokePosAttr2.array.slice(),wind=life.windTime.value;
  life.update(0);
  assert.deepEqual(life.villagers.map(actor=>actor.position.toArray()),positions);
  assert.deepEqual(life.actorMeshes[0].instanceMatrix.array,pose);
  assert.deepEqual(smokePosAttr2.array,smoke);
  assert.equal(life.windTime.value,wind);
  assert.throws(()=>life.update(-.1),RangeError);
});

test('全卷道路与房屋严禁重叠，行人路线零穿墙，且城乡市井百姓、家畜与旷野兽群生机盎然',()=>{
  const guard=ground.collisionGuard;
  assert.ok(guard);
  guard.syncRoads();

  let roadHouseOverlaps=0;
  for(const b of world.landscape.buildings){
    if(b.isWatermill||b.group?.name?.includes('watermill'))continue;
    const pts=b.footprint;
    if(!pts||pts.length<4)continue;
    const cx=(pts[0][0]+pts[2][0])*0.5,cz=(pts[0][1]+pts[2][1])*0.5;
    const hw=Math.hypot(pts[1][0]-pts[0][0],pts[1][1]-pts[0][1])*0.5;
    const hd=Math.hypot(pts[3][0]-pts[0][0],pts[3][1]-pts[0][1])*0.5;
    const yaw=Math.atan2(pts[1][1]-pts[0][1],pts[1][0]-pts[0][0]);
    if(guard.obbOverlapsRoad(cx,cz,hw*0.92,hd*0.92,yaw,-0.15))roadHouseOverlaps++;
  }
  assert.equal(roadHouseOverlaps,0);

  let walkerObstacleHits=0;
  for(const actor of life.villagers){
    if(actor.userData.working)continue;
    const pts=actor.userData.path.points;
    for(let i=1;i<pts.length;i++){
      if(guard.segmentHitsObstacle(pts[i-1][0],pts[i-1][2],pts[i][0],pts[i][2],0.15,'walker')){
        walkerObstacleHits++;
        break;
      }
    }
  }
  assert.equal(walkerObstacleHits,0);

  const stats=world.livingWorld?.stats;
  assert.ok(stats);
  assert.ok(stats.urbanCrowds>=450);
  assert.ok(stats.domesticAnimals>=800);
  assert.ok(stats.wildernessAnimals>=2500);
  assert.ok(stats.speciesCounts.deer>=400);
  assert.ok(stats.speciesCounts.chicken>=250);
  assert.ok(stats.speciesCounts.dog>=100);
});

