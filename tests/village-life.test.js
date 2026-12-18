import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorld} from '../src/world.js';
import {checkInnHorses} from './helpers/inn-horses.js';
import {Simulation} from '../src/simulation.js';
import {getWalkableArchitectureSurfaces,hitsWalkablePlinthWall} from '../src/walkable-surfaces.js';

const scene=new THREE.Scene(),world=createWorld(scene,{textures:false}),life=world.villageLife,ground=world.landscape.groundAt;

const poses=()=>life.villagers.map(actor=>actor.matrix.toArray());

test('村民沿真实干燥道路行走，院中动作与挑担持续变化',()=>{
  const start=life.villagers.map(actor=>actor.position.clone());
  const initialBody=poses();
  // Routes must still run before the skinned cast arrives. No dummy bodies.
  assert.equal(life.actorMeshes.length,0);
  life.root.traverse(o=>assert.doesNotMatch(o.name,/^villager-(robes|heads|hands|walking-feet|sleeves)$/));
  const smokePosAttr = life.smoke.userData.particleAttributes?.position ?? life.smoke.geometry.attributes.position;
  const smoke=smokePosAttr.array.slice();
  let walking=0;
  for(let frame=0;frame<600;frame++){
    life.update(1/30);
    for(const actor of life.villagers){
      const {x,y,z}=actor.position;
      const bridgeY=world.songBuildingInstancer.bridgeYAt(x,z);
      if(actor.name==='jinxi-gate-walker'&&Number.isFinite(bridgeY)){
        assert.ok(y>=bridgeY-.001&&y<=bridgeY+.195,'feet sit on the arched deck');
      }else assert.ok(ground(x,z)>.4);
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
  assert.notDeepEqual(poses(),initialBody);
  assert.ok(life.villagers.some((actor,i)=>actor.userData.carrying&&actor.position.distanceTo(start[i])>.25));
  assert.notDeepEqual(smokePosAttr.array,smoke);
});

test('草木根部使用实际地形，树林与竹丛位于山地并分区绘制',()=>{
  for(const placements of [life.grass,life.reeds,life.flowers,life.forest,life.copse,life.bamboo]){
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
  const positions=life.villagers.map(actor=>actor.position.toArray()),pose=poses(),smoke=smokePosAttr2.array.slice(),wind=life.windTime.value;
  life.update(0);
  assert.deepEqual(life.villagers.map(actor=>actor.position.toArray()),positions);
  assert.deepEqual(poses(),pose);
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
    // Three.js 正 Y 旋转将本地 +X 映射到 (cos θ, -sin θ)。
    const yaw=Math.atan2(pts[0][1]-pts[1][1],pts[1][0]-pts[0][0]);
    for(const p of pts) {
      const dx=p[0]-cx, dz=p[1]-cz;
      assert.ok(Math.abs(Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw))-hw)<1e-5);
      assert.ok(Math.abs(Math.abs(dx*Math.sin(yaw)+dz*Math.cos(yaw))-hd)<1e-5);
    }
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

test('驿马留在客舍敞棚，林缘锦鸡避开路面、田垄、住处和有碰撞的真实树干',()=>{
  checkInnHorses(world,world.postHorses.entries);
  const trunk=world.colliders.find(o=>o.type==='trunkGrid');
  const {animalBuckets,pheasantRoutes}=world.livingWorld;
  assert.ok(pheasantRoutes.moving>220&&pheasantRoutes.standing>120);
  const guard=ground.collisionGuard;
  for(const a of animalBuckets.pheasant){
    const n=a.mode==='orbit'?124:1;
    for(let i=0;i<n;i++){
      const t=2*Math.PI*i/n,x=a.x??a.cx+a.rx*Math.cos(t),z=a.z??a.cz+a.rz*Math.sin(t);
      const y=ground(x,z),r=a.scale*.837;
      assert.ok(y>.6&&!ground.isInPaddy(x,z,r)&&!guard.pointNearRoad(x,z,r+.081));
      assert.ok(!guard.pointInObstacle(x,z,r,'all'));
      const gx=Math.floor(x/trunk.cell),gz=Math.floor(z/trunk.cell);
      for(let u=gx-1;u<=gx+1;u++)for(let v=gz-1;v<=gz+1;v++){
        const trees=trunk.cells.get(u+','+v);
        if(!trees)continue;
        for(let j=0;j<trees.length;j+=5){
          if(trees[j+2]>y+2||trees[j+3]<y)continue;
          assert.ok(Math.hypot(trees[j]-x,trees[j+1]-z)>trees[j+4]+r,[x,z]);
        }
      }
    }
  }
});

test('画卷普通住处有邻人和在干地活动的家养动物，取样包含支街和小村',()=>{
  const {animalBuckets,isInsideUrbanCityZone,stats}=world.livingWorld;
  const houses=world.landscape.buildings;
  const domestic=[];
  let runs=0;
  for (const [kind,list] of Object.entries(animalBuckets)){
    for (const a of list) {
      if(a.isWilderness)continue;
      const x=a.x??a.cx,z=a.z??a.cz;
      domestic.push({x,z});
      if(!a.household)continue;
      const samples=a.mode==='orbit'?32:1;
      if(samples>1)runs++;
      for(let i=0;i<samples;i++){
        const u=i*2*Math.PI/samples;
        const px=x+(a.rx??0)*Math.cos(u),pz=z+(a.rz??0)*Math.sin(u);
        assert.ok(ground(px,pz)>.65 && !ground.isInPaddy?.(px,pz,.4));
        assert.ok(!ground.collisionGuard.pointInObstacle(px,pz,.28,'all'));
        if(isInsideUrbanCityZone(px,pz))assert.ok(kind==='cat'||kind==='dog');
      }
    }
  }
  assert.ok(stats.ruralPets>100 && stats.townPets>100);
  assert.ok(runs>stats.householdAnimals*.65);
  const people=life.villagers.map(a=>a.position);
  const near=(list,x,z)=>list.some(p=>(p.x-x)**2+(p.z-z)**2<18**2);
  let empty=0, noPets=0;
  for(const {group:{position:{x,z}}} of houses) {
    if(!near(people,x,z))empty++;
    if(!near(domestic,x,z))noPets++;
  }
  assert.ok(empty/houses.length<.04,`${empty} houses lack a nearby resident`);
  assert.ok(noPets/houses.length<.03,`${noPets} houses lack a nearby domestic animal`);
  life.update(.01,{x:-417,y:3,z:-34},1,null,1,null,23.5);
  assert.ok(life.neighbours.every(a=>a.userData.indoors));
  assert.ok(life.hosts.every(a=>a.userData.indoors));
  life.update(.01,{x:-417,y:3,z:-34},1,null,1,null,12);
  assert.ok(life.neighbours.every(a=>!a.userData.indoors));
  assert.ok(life.hosts.every(a=>!a.userData.indoors));
});

test('竹楼主人分层活动，前廊与晒架作业不挡楼梯，茶客脚下有楼板',()=>{
  const sites=world.landscape.woodlandStilts.sites;
  const galleryCount=sites.filter(s=>s.building.stiltDesign.gallery).length;
  assert.equal(life.hosts.length,sites.length*2+galleryCount);
  for(const {group,stiltDesign:d} of sites.map(s=>s.building)){
    const yaw=group.rotation.y, scale=group.scale.x;
    const poses=life.hosts.filter(a=>Math.hypot(a.position.x-group.position.x,a.position.z-group.position.z)<10*scale);
    assert.ok(poses.length>=2+(d.gallery?1:0));
    for (const name of ['brew-tea','dry-harvest',...(d.gallery?['watch-river']:[])]) {
      const a=poses.find(actor=>actor.name===name);
      assert.ok(a,name);
      const {path}=a.userData;
      assert.ok(path.length>.5 && path.speed>0);
      for(const [x,y,z] of path.points){
        const dx=x-group.position.x,dz=z-group.position.z;
        const u=(Math.cos(yaw)*dx-Math.sin(yaw)*dz)/scale;
        const v=(Math.sin(yaw)*dx+Math.cos(yaw)*dz)/scale;
        if(name==='dry-harvest') {
          assert.ok(Math.abs(y-ground(x,z))<.02);
          assert.ok(Math.abs(u-d.stairX)>1.14);
          assert.ok(Math.abs(v-d.garden.rack[2])<.76);
        }else{
          const loft=name==='watch-river';
          const floor=loft?d.gallery.y:d.floor;
          assert.ok(Math.abs(y-group.position.y-floor*scale)<.002);
          assert.ok(loft ? Math.abs(u)<1.5 && v<d.gallery.front : v>d.front && v<d.deck-.3);
          if(!loft) assert.ok(Math.abs(u-d.stairX)>1.75 && Math.abs(u-d.teaX)>.56);
        }
      }
    }
  }
});

test('逐座从林居篱门走到高脚屋前廊，木梯与休息台不穿过邻院和城中建筑',()=>{
  const sim=new Simulation(world.colliders);
  const sites=world.landscape.woodlandStilts.sites;
  assert.ok(sites.length>=24);
  for(const {x:ox,z:oz,baseY,size,angle,building,archetype} of sites){
    const d=building.stiltDesign;
    const gate=d.garden.gate;
    assert.equal(!!d.gallery, archetype===1);
    if(d.gallery)assert.ok((d.gallery.cap-d.gallery.y)*size>2.15);
    const c=Math.cos(angle)*size,s=Math.sin(angle)*size;
    let last;
    for(let j=0;j<=95;j++){
      const v=gate.z+1-(gate.z+1-d.front-.73)*j/95;
      const t=THREE.MathUtils.clamp((v-d.foot-.58)/(gate.z-d.foot-.58),0,1);
      const u=d.stairX+(gate.x-d.stairX)*t;
      const x=ox+c*u+s*v,z=oz-s*u+c*v, y=world.surfaceYAt(x,z);
      assert.ok(!sim.pointHitsCollider(x,y+.92,z,.38),`楼梯受阻 ${x},${z}`);
      assert.ok(!hitsWalkablePlinthWall(x,z,last??y,.38),`台基受阻 ${x},${z}`);
      if(last!=null)assert.ok(Math.abs(y-last)<.23,`踏步跳高 ${x},${z} ${y-last}`);
      last=y;
    }
    assert.ok(Math.abs(last-(baseY+d.floor*size))<.04);
  }
});

test('竹村访茶对准真实的拣茶人，落脚处通行且能直接招手搭话',()=>{
  const sim=new Simulation(world.colliders);
  const {actor,position,yaw,village}=life.teaVisit;
  const [x,y,z]=position;
  assert.equal(village,'qingxi-west-bamboo-village');
  assert.ok(Math.hypot(x+62,z-922)<51);
  sim.state.player.position=position.slice();
  assert.equal(sim.getLocation().id,village);
  assert.ok(!sim.pointHitsCollider(x,y+.92,z,.405));
  assert.ok(!hitsWalkablePlinthWall(x,z,y,.4));
  assert.ok(Math.abs(world.surfaceYAt(x,z)-y)<.04);
  assert.ok(actor.position.distanceTo(new THREE.Vector3(...position))<3.6);
  const replies=[];
  assert.ok(life.answerWave({position,yaw},12,words=>replies.push(words)));
  for(let n=0;n<24;n++)life.update(.05,new THREE.Vector3(...position),1,null,1,new THREE.Vector3(...position),12);
  assert.match(replies[0],/拣茶人/);
  assert.match(life.talk(position,12,0,yaw),/拣茶人/);
  const table=actor.userData.table;
  assert.ok(sim.pointHitsCollider(table[0],table[1]+.61,table[2],.08));
  assert.ok(Math.abs(Math.hypot(table[0]-actor.position.x,table[2]-actor.position.z)-.69)<.002);
  for(const owner of life.workers.filter(a=>a.userData.table)){
    const p=owner.position;
    assert.ok(!sim.pointHitsCollider(p.x,p.y+.82,p.z,.312),`拣茶位置被占用 ${p.x}, ${p.z}`);
  }
});

test('村亭两面均可从平地走上台基，四柱和侧栏留出穿行净空',()=>{
  const sim=new Simulation(world.colliders);
  const surfaces=getWalkableArchitectureSurfaces().filter(q=>q.group?.name==='lane-rest-pavilion');
  const porches=surfaces.filter(q=>q.kind==='platform');
  assert.ok(porches.length>=16);
  const hosts=life.travellers.filter(o=>o.name==='serve-travellers');
  const guests=life.travellers.filter(o=>o.name==='rest-on-bench');
  assert.equal(hosts.length,porches.length);
  assert.ok(guests.length>porches.length);
  for(const host of hosts)for(const [x,y,z] of host.userData.path.points){
    assert.ok(!sim.pointHitsCollider(x,y+.81,z,.312));
    assert.ok(Math.abs(world.surfaceYAt(x,z)-y)<.02);
  }
  for(const guest of guests){
    const {x,y,z}=guest.position;
    const yaw=guest.userData.heading;
    const feet=[x+.4*Math.sin(yaw),z+.4*Math.cos(yaw)];
    assert.ok(Math.abs(world.surfaceYAt(...feet)-y)<.025);
    assert.ok(!sim.pointHitsCollider(feet[0],y+.54,feet[1],.092));
  }
  for(const roof of porches) {
    const ramps=surfaces.filter(s=>s.group===roof.group && s.kind==='ramp');
    assert.equal(ramps.length,2);
    assert.ok(ramps[0].zEnd*ramps[1].zEnd<0);
    for(const r of ramps){
      let last;
      for(let i=0;i<=64;i++){
        const v=(r.zEnd+Math.sign(r.zEnd)*.84)*(1-i/64);
        const {x,z}=new THREE.Vector3(0,0,v).applyMatrix4(r.group.matrixWorld);
        const y=world.surfaceYAt(x,z,last);
        assert.ok(!sim.pointHitsCollider(x,y+.92,z,.356),`村亭入口受阻 ${x}, ${z}`);
        assert.ok(!hitsWalkablePlinthWall(x,z,last??y,.358));
        if(last!=null)assert.ok(Math.abs(y-last)<.23);
        last=y;
      }
      assert.ok(Math.abs(last-(r.group.position.y+.57*r.group.scale.y))<.022);
    }
  }
});

test('从村巷经院门到廊下，通道、台阶与住户劳作的地面都可达',()=>{
  const sim=new Simulation(world.colliders);
  let halls=0, yards=0, farm=0, sweep=0;
  for (const b of world.landscape.buildings) {
    const d=b.metrics?.design;
    if (!d)continue;
    halls++;
    const {x:ox,z:oz}=b.group.position, yaw=b.group.rotation.y;
    const s=Math.sin(yaw), c=Math.cos(yaw);
    const at=(u,v)=>[ox+c*u+s*v,oz-s*u+c*v];
    assert.ok(d.width>=4.6 && d.depth>=3.6 && d.doorWidth>=1.05 && d.doorHeight>=2.2);
    const f=b.foundation;
    const frontCenter=f.position.clone().sub(b.group.position).applyAxisAngle(new THREE.Vector3(0,1,0),-yaw);
    assert.ok(Math.abs(frontCenter.x)<1e-5 && Math.abs(frontCenter.z-d.veranda*.5)<1e-5);
    const bounds=new THREE.Box3().setFromBufferAttribute(f.geometry.attributes.position);
    assert.ok(frontCenter.z + bounds.max.z*f.scale.z >= d.approach);
    for(const dx of [-d.half,0,d.half]){
      assert.ok(b.bottom<=ground(...at(dx,d.approach)));
    }
    if(d.gate) {
      yards++;
      assert.ok(d.gate.width>=2.2 && d.gate.z>d.gate.threshold+1.3);
      assert.equal(b.courtyardFootprint.length,10);
    }
    const start=d.gate?d.gate.z+.52:d.approach+.87;
    let last;
    for(let j=0;j<=48;j++){
      const v=start+(d.front+.65-start)*j/48;
      const u=d.gate?d.gate.x*Math.max(0,(v-d.gate.threshold)/(d.gate.z-d.gate.threshold)):0;
      const [x,z]=at(u,v), y=world.surfaceYAt(x,z);
      assert.ok(!sim.pointHitsCollider(x,y+.92,z,.356),`门前受阻 ${x}, ${z}`);
      assert.ok(!hitsWalkablePlinthWall(x,z,last??y,.358),`台基受阻 ${x}, ${z}`);
      if(last!==undefined)assert.ok(y-last<.23);
      last=y;
    }
    for(let j=0;j<d.steps;j++) {
      const [x,z]=at(0,d.approach+.29*j-.025);
      const top=b.baseY+.195, y=top+(d.groundAtStep-top)*j/d.steps;
      assert.ok(Math.abs(world.surfaceYAt(x,z)-y)<.08);
    }
  }
  for(const a of life.workers) {
    const {chore,path}=a.userData;
    if(!chore)continue;
    if(chore==='tend-garden')farm++;
    if(chore==='sweep-yard')sweep++;
    for(const [x,y,z] of path.points) {
      assert.ok(!sim.pointHitsCollider(x,y+.84,z,.302),`院内劳作受阻 ${x}, ${z}`);
      assert.ok(y>.65 && !ground.isInPaddy?.(x,z,.25));
    }
  }
  assert.ok(halls>=680 && yards>=490);
  assert.ok(farm>140 && sweep>90);
  const trunks=world.colliders.find(c=>c.type==='trunkGrid');
  assert.ok(trunks.count>0);
  for(const cells of trunks.cells.values())for(let i=0;i<cells.length;i+=5) {
    assert.ok(cells[i+3]>cells[i+2] && cells[i+4]>0 && cells[i+4]<=1.1);
  }
});

test('逐院核查石磨、磨豆人位置和马夫经过的完整路线',()=>{
  const sim=new Simulation(world.colliders);
  const mills=world.landscape.buildings.filter(h=>h.metrics?.design?.mill);
  const workers=life.villagers.filter(o=>o.name==='mill-grain');
  const grooms=life.villagers.filter(o=>o.name==='feed-horses');
  const spots=[];
  assert.ok(mills.length>72);
  assert.ok(workers.length>45);
  assert.equal(grooms.length,3);
  for (const actor of workers) {
    const {x,y,z}=actor.position;
    if(sim.pointHitsCollider(x,y+.84,z,.302))spots.push([x,y,z]);
    assert.ok(Math.abs(world.surfaceYAt(x,z)-y)<.07);
  }
  for(const groom of grooms) {
    for(const {points} of groom.userData.path.stations) {
      for(let i=1;i<points.length;i++) for(let j=0;j<10;j++){
        const [x,,z]=points[i].map((v,k)=>points[i-1][k]+(v-points[i-1][k])*(j/10));
        const y=world.surfaceYAt(x,z);
        if(sim.pointHitsCollider(x,y+.84,z,.303))spots.push([x,y,z]);
      }
    }
  }
  assert.equal(spots.length,0,JSON.stringify(spots.slice(0,7)));
  life.update(1/30,new THREE.Vector3(0,0,0),1,null,0,null,23);
  assert.ok([...workers,...grooms].every(a=>a.userData.indoors));
  life.update(1/30,new THREE.Vector3(0,0,0),1,null,0,null,11);
  assert.ok([...workers,...grooms].every(a=>!a.userData.indoors));
});

test('田头水牛沿留白水田活动，巡田人走埂，雪天不再下田插秧',()=>{
  const {fieldWorkers,update}=life;
  const list=world.livingWorld.animalBuckets.buffalo.filter(a=>a.paddy);
  assert.equal(list.length,ground.riceWork.length);
  assert.ok(list.length>=38);
  for(const item of list) {
    assert.equal(item.mode,'orbit');
    for(let i=0;i<96;i++){
      const a=i*Math.PI/48;
      const x=item.cx+item.rx*Math.cos(a),z=item.cz+item.rz*Math.sin(a);
      const yaw=Math.atan2(-Math.sin(a)*item.rx,Math.cos(a)*item.rz);
      for(const d of [-.88,0,1.34]){
        const sx=x+Math.sin(yaw)*d,sz=z+Math.cos(yaw)*d;
        assert.ok(ground.fields.flooded(sx,sz));
        assert.ok(Math.abs(ground.fields.sample(sx,sz)-item.bed-.073)<.001);
        assert.ok(!ground.collisionGuard.pointInObstacle(sx,sz,.59,'all'));
      }
    }
  }
  for(const actor of fieldWorkers){
    const plant=actor.name==='plant-rice';
    const {points}=actor.userData.path;
    for(let i=1;i<points.length;i++)for(let j=0;j<=20;j++){
      const [x,,z]=points[i-1],[ex,,ez]=points[i];
      assert.equal(ground.fields.flooded(x+(ex-x)*j/20,z+(ez-z)*j/20),plant);
    }
  }
  const here=fieldWorkers[0].position.clone();
  const active=name=>fieldWorkers.filter(a=>a.name===name&&!a.userData.indoors).length;
  update(.01,here,1,null,1,null,10,0);
  assert.ok(active('plant-rice')>=35 && active('inspect-rice')>=38);
  update(.01,here,1,null,1,null,10,1);
  assert.ok(!active('plant-rice') && active('inspect-rice')>=38);
  update(.01,here,1,null,1,null,22,0);
  assert.ok(!active('plant-rice') && !active('inspect-rice'));
  update(.01);
});

