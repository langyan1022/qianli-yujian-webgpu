import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import {registerMound, registerParapets, animalSites} from '../src/world/settlement-footing.js';
import {hitsWalkablePlinthWall, sampleWalkableArchitectureY, registerWalkablePlatform,
  resetStairAuditLog, treadPatchAt} from '../src/walkable-surfaces.js';
import {insideCollider} from '../src/simulation.js';
import {bridgeCells, quayFooting, stoneSpan, timberSpan} from '../src/world/canal-floor.js';
import {fieldSurfaces} from '../src/world/field-surfaces.js';
import {createWorldCollisionGuard} from '../src/world-collision-guard.js';
import {plantVegetableBeds} from '../src/world/vegetable-beds.js';
import {homeErrands} from '../src/world/home-errands.js';
import {sampleAnimalPath} from '../src/world/home-animals.js';

test('grass banks follow the actual triangles after a parent is moved, without opening a nearby plinth',()=>{
  resetStairAuditLog();
  const lot=new THREE.Group(),bank=new THREE.Mesh(new THREE.SphereGeometry(1.2,10,6));
  lot.add(bank);
  const localHeight=registerMound(bank);
  bank.position.set(1.35,.04,-.91);
  bank.scale.set(1.75,.31,1.16);
  lot.rotation.y=.47;
  lot.position.set(-192,1.2,24);
  lot.updateMatrixWorld(true);
  const rc=new THREE.Raycaster();
  let hits=0;
  for(let i=-11;i<12;i++)for(let j=-11;j<12;j++){
    const v=bank.localToWorld(new THREE.Vector3(i*.116,0,j*.116));
    rc.set(v.clone().setY(5),new THREE.Vector3(0,-1,0));
    const hit=rc.intersectObject(bank,false)[0];
    const h=sampleWalkableArchitectureY(v.x,v.z);
    if(!hit){assert.equal(h,-Infinity);continue;}
    hits++;
    assert.ok(Math.abs(h-hit.point.y)<1e-6);
    const tuft=bank.localToWorld(new THREE.Vector3(i*.116,localHeight(i*.116,j*.116),j*.116));
    assert.ok(Math.abs(tuft.y-h)<1e-6,'grass and foot placement use the same bank');
    assert.equal(treadPatchAt(v.x,h,v.z),null);
    assert.equal(sampleWalkableArchitectureY(v.x,v.z,h-1.56),-Infinity);
  }
  assert.ok(hits>270);
  const p=bank.getWorldPosition(new THREE.Vector3());
  assert.equal(hitsWalkablePlinthWall(p.x,p.z,p.y-.55),false);
  registerWalkablePlatform(lot,{x:1.35,z:-.91,topY:1.5,width:1,depth:1});
  assert.equal(hitsWalkablePlinthWall(p.x,p.z,p.y),true);
  resetStairAuditLog();
});

test('angled bridges block both side rails and the pavilion, leaving the lane and the opening clear',()=>{
  for(const style of ['granite-trapezoid','gallery-pavilion']){
    const yaw=-.719,cos=Math.cos(yaw),sin=Math.sin(yaw),halfSpan=16,halfWidth=2.35;
    const deckYAt=t=>2.4*(1-t*t)+.38,colliders=[],posts=[];
    registerParapets({x:92,z:-8,style,yaw,halfWidth,halfSpan,deckYAt},
      {registerObstacle:o=>posts.push(o)},colliders);
    assert.equal(posts.length,2);
    assert.ok(posts.every(o=>o.blocksRoad===false&&o.ref.userData.hasPhysicalWalls));
    function blocked(u,y,v){
      const p=[92+cos*u+sin*v,y,-8-sin*u+cos*v];
      return colliders.some(c=>insideCollider(p,c,.22));
    }
    for(let i=-78;i<=78;i++){
      const u=i*.205,y=deckYAt(Math.abs(u/halfSpan));
      assert.equal(blocked(u,y+.45,0),false);
      for(const side of [-1,1]){
        const v=side*(halfWidth-.13);
        assert.ok(blocked(u,y+.44,v));
        if(Math.abs(u)<4){
          assert.equal(blocked(u,.75,v),false);
          assert.equal(blocked(u,y+2.1,v),style==='gallery-pavilion');
        }
      }
    }
  }
});

test('stock use dry terrain, real footing and newly built fences without rerolling safe locations',()=>{
  const colliders=[],ground=(x,z)=>z<-.5?0:2.8;
  const choose=animalSites(ground,()=>3.01,colliders);
  assert.deepEqual(choose('cat',0,2.8,0),{x:0,y:3.01,z:0});
  colliders.push({type:'box',min:[-.4,2.8,-.4],max:[.4,3.8,.4]});
  const next=choose('cat',0,2.8,0);
  assert.equal(next.y,3.01);
  assert.ok(next.z>=-.5);
  assert.ok(!insideCollider([next.x,3.3,next.z],colliders[0],.29));
  assert.deepEqual(choose('cat',0,2.8,0),next);
  ground.collisionGuard={pointNearRoad:()=>true,pointInObstacle:()=>false};
  assert.equal(choose('cat',0,2.8,0,true),null);
  assert.equal(choose('dog',0,2.8,-20),null);
  assert.equal(animalSites(ground,()=>9,[])('chicken',0,2.8,0),null);
});

test('斜桥、共用桥头和跨格引道的候选桥面与完整检查一致',()=>{
  const index=bridgeCells();
  const bridges=[];
  for(const [x,z,yaw] of [[0,0,0],[14.7,8.05,-.43],[-16,0,Math.PI/2],[4116,930,1.1]]){
    const b={x,z,ux:Math.cos(yaw),uz:-Math.sin(yaw),halfWidth:2.3,halfSpan:17.4};
    bridges.push(b);
    index.add(b);
  }
  for(const b of bridges){
    for(let d=-19;d<=19;d+=.5)for(let w=-3.5;w<=3.5;w+=.25){
      const x=b.x+d*b.ux-w*b.uz,z=b.z+d*b.uz+w*b.ux;
      for(const [u,v] of [[1.55,.65],[-.35,.95]]){
        const hit=q=>Math.abs((x-q.x)*q.ux+(z-q.z)*q.uz)<=q.halfSpan+u&&
          Math.abs((z-q.z)*q.ux-(x-q.x)*q.uz)<=q.halfWidth+v;
        assert.deepEqual(index.at(x,z).filter(hit),bridges.filter(hit));
      }
    }
  }
  assert.deepEqual(index.at(3000,-100),[]);
  assert.equal(index.at(4116,930).length,1);
});

test('bank queries respect the local tangent, island corners and water below a zigzag span',()=>{
  const rails=[],site=quayFooting(null,rails);
  const yaw=1.234,x=4215.56,z=1098.4;
  site.add(x,z,2,9,yaw,2.53);
  const h=(u,v,r)=>site.height(x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw),r);
  assert.equal(h(0,4.2),2.53);
  assert.equal(h(-1.01,1),-Infinity);
  assert.equal(h(-1.01,1,.28),2.53);
  site.add(x,z,2.2,7,-yaw,3.08,'span');
  assert.equal(h(0,0),3.08);
  assert.equal(site.height(x,z,0,true),2.53);
  site.add(x+25,z,18.8,15.6,0,2.57,'island');
  assert.equal(site.height(x+25,z-7.5),2.57);
  assert.equal(site.height(x+33,z+7.1),-Infinity);
  site.rail(x,z,.16,9,yaw,2.53,3.14);
  assert.equal(insideCollider([x,2.84,z],rails[0]),true);
  assert.equal(insideCollider([x,.4,z],rails[0]),false);
});

test('the pier supports boots on its cap and keeps swimmers clear of its wider base',()=>{
  const guard=createWorldCollisionGuard(),colliders=[];
  const q=quayFooting(guard,colliders);
  q.cutwater(4130.7,1074.36,1.4,1.6,2.6,-.6);
  assert.equal(q.height(4131.163,1074.436),2.6);
  assert.equal(q.height(4131.72,1074.36),-Infinity);
  assert.ok(guard.pointInObstacle(4131.72,1074.36,0,'walker'));
  assert.ok(!guard.pointInObstacle(4131.86,1074.36,0,'walker'));
  assert.ok(insideCollider([4131.72,-.19,1074.36],colliders[0],0));
});

test('timber planks meet the walking profile from the landings to the crown',()=>{
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  for(const half of [8.2,10.4,13.6]){
    const run=timberSpan(half,2.34,2.36);
    assert.equal(run.node(0),-1);
    assert.equal(run.node(18),1);
    assert.ok(run.boards.length>44);
    for(const {x,y,pitch,length,thickness} of run.boards){
      const plank=new THREE.Mesh(new THREE.BoxGeometry(length,thickness,3));
      plank.position.set(x,y,0);
      plank.rotation.z=pitch;
      plank.updateMatrixWorld();
      for(const side of [-.37,0,.37]){
        const px=x+side*length*Math.cos(pitch);
        ray.ray.origin.set(px,7,0);
        const point=ray.intersectObject(plank,false)[0].point;
        assert.ok(Math.abs(point.y-run.y(Math.abs(px)/half)-run.capHeight)<.00001);
      }
    }
  }
});

test('stone spans keep the cap below the downhill tread and the two traffic lanes clear',()=>{
  for(let half=8.3;half<12.5;half+=.05){
    const {crown,pier,outer,capTop,y}=stoneSpan(half,2.34,2.28);
    assert.ok(crown<pier&&outer<half);
    assert.ok(Math.abs(y(0)-y(crown/half))<1e-6);
    assert.equal(y(1),2.34);
    assert.ok(pier-.52>1.32+1.6);
    for(let x=pier-.59;x<=outer;x+=.014)assert.ok(y(x/half)-capTop>.159);
  }
});

test('fish keep their original phase and a whole shoal circuit stays in open water',()=>{
  const pillar={type:'obb',cx:0,cz:0,hx:.52,hz:.98,minY:-1,maxY:2.56,cos:0,sin:1};
  const ground=(x,z)=>Math.abs(z)>3?2:-.45;
  const sites=animalSites(ground,ground,[pillar]);
  const koi={mode:'water-drift',cx:1.1,cz:2.2,rx:4,rz:2.2,speed:.58,phase:1.17,waterY:-.159};
  const edge=(x,z,r)=>x>3.1-r?2.53:-Infinity;
  assert.ok(sites.fitSwim(koi,edge));
  assert.equal(koi.phase,1.17);
  assert.ok(koi.rx>0&&koi.rz>0);
  for(let step=0;step<480;step++){
    const {x,z}=sampleAnimalPath(koi,step*.12);
    assert.ok(Math.abs(z)<3.03);
    assert.equal(edge(x,z,.27),-Infinity);
    assert.equal(insideCollider([x,koi.waterY,z],pillar,.15),false);
  }
});

test('rotated kitchen plots follow sloping terrain, and boots touch soil rather than the leaves',()=>{
  const root=new THREE.Group();
  const material=new THREE.MeshStandardMaterial({vertexColors:true});
  const floor=(x,z)=>2+.18*(x-15)-.075*(z+20);
  floor.fields=fieldSurfaces();
  floor.collisionGuard=createWorldCollisionGuard();
  const angle=.71;
  assert.ok(plantVegetableBeds(root,floor,material,15,-20,angle));
  assert.equal(root.children.length,2);
  const [beds,greens]=root.children.map(o=>o.geometry);
  const p=beds.attributes.position;
  for(let i=0;i<p.count;i++){
    const rise=p.getY(i)-floor(p.getX(i),p.getZ(i));
    assert.ok(rise>-.051&&rise<.15);
  }
  assert.equal(floor.fields.stats.triangles,beds.index.count/3);
  assert.ok(floor.collisionGuard.pointInObstacle(15,-20,0,'walker'));
  assert.ok(!floor.collisionGuard.pointInObstacle(15,-20,0,'road'));
  const l=greens.attributes.position;
  for(let i=0;i<l.count;i+=5){
    const soil=floor.fields.footing(l.getX(i),l.getZ(i));
    assert.ok(Math.abs(soil-l.getY(i)-.025)<.001);
    assert.ok(soil<l.getY(i+4));
  }
  assert.equal(plantVegetableBeds(root,floor,material,15,-20,angle),false);
  const cliff=x=>x>15?7:1;
  assert.equal(plantVegetableBeds(root,cliff,material,15,-20,angle),false);
  assert.equal(root.children.length,2);
});

test('a dry path with space for just one foot does not qualify as an errand route',()=>{
  const group=new THREE.Group();
  const courtyard=[{group,footprint:[[0,0],[0,0],[-1,0],[1,0]]}];
  const options={groundAt:()=>1.7,clear:()=>true,occupied:[],nearbyRoads:()=>[]};
  assert.equal(homeErrands(courtyard,options).length,1);
  options.surfaceAt=x=>Math.abs(x)<.13?1.95:1.54;
  assert.deepEqual(homeErrands(courtyard,options),[]);
});
