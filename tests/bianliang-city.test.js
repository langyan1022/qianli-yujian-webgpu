import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createImperialBianliangWorld, BIANLIANG_SPEC } from '../src/song-imperial-bianliang.js';
import { createBianliangWaterGuard } from '../src/bianliang-living-crowd.js';
import { BianliangTimeSystem } from '../src/bianliang-time-system.js';
import { BIANLIANG_CODEX_SITES } from '../src/bianliang-ui-kit.js';
import { BianliangAudioSystem } from '../src/bianliang-audio.js';
import { createXianxiaTouringController } from '../src/xianxia-touring-modes.js';
import { Simulation,insideCollider } from '../src/simulation.js';
import { courtPoint, WELL, wellLaneVisit } from '../src/bianliang/corner-courts.js';
import { streetVisits } from '../src/bianliang/city-guide.js';
import { courtLane, yardLife } from '../src/bianliang/ward-life.js';
import { GARDEN_ENTRY } from '../src/bianliang/ward-floorplan.js';
import { wardPosition } from '../src/bianliang/ward-lots.js';
import { innerLandings, plankU, quayPoint } from '../src/bianliang/inner-quay.js';
import { quayArmY } from '../src/bianliang/quay-skiff.js';
import { createBianliangBridgeSpecs } from '../src/bianliang-terrain-water.js';
import { bridgeHeight,ditchLevel,DITCH_CROSSINGS,DITCH_HEAD } from '../src/bianliang/bridge-profile.js';
import { rainbowMarket } from '../src/bianliang/rainbow-plan.js';
import {gardenPoint,yard} from '../src/bianliang/outer-plan.js';
import {outerVisitors} from '../src/bianliang/outer-visitors.js';
import {waysideVisitors} from '../src/bianliang/wayside-stalls.js';
import {inn,innPoint} from '../src/bianliang/wayside-plan.js';
import {riverMarkets} from '../src/bianliang/river-markets.js';
import {warp} from '../src/bianliang/tow-plan.js';
import { vergeLife,sampleBend } from '../src/bianliang/verge-life.js';
import { atCrop } from '../src/bianliang/east-verge.js';
import {inPool} from '../src/bianliang/court-pool-plan.js';
import {bureauRounds} from '../src/bianliang/palace-rounds.js';
import {mealRoute} from '../src/bianliang/meal-route.js';
import {courtRoutes,walkCourt} from '../src/bianliang/court-procession.js';
import {gardenCircuits,gardenGuests} from '../src/bianliang/garden-circuits.js';
import {cityStreetPatrols,jinmingPatrol,palacePatrols,patrolLoop,patrolSample} from '../src/bianliang/patrol-paths.js';

import {lakeVisitors,westernRoutes} from '../src/bianliang/lake-visitors.js';
import {dock,wharfPiers} from '../src/bianliang/western-lakes.js';
import {sampleArcPolyline} from '../src/bianliang-traffic-graph.js';
import {prefectureRoutes} from '../src/bianliang/prefecture-visitors.js';
import {deliveryCircuit} from '../src/bianliang/prefecture-deliveries.js';
import {wineRoutes} from '../src/bianliang/wine-visitors.js';
import {teaPlaces} from '../src/bianliang/music-seats.js';
import {dining} from '../src/bianliang/wine-tables.js';
import {musicVisitors,pondVisitors} from '../src/bianliang/music-visitors.js';
import {estateVisitors} from '../src/bianliang/estate-visitors.js';
import {estates,atEstate,groundY,loftFlight,residence as estate} from '../src/bianliang/estate-plan.js';
import {riverVisitors} from '../src/bianliang/river-visitors.js';
import {houses,hall as riverHall,place as atHouse} from '../src/bianliang/panlou-plan.js';
import {playhouseVisitors} from '../src/bianliang/washe-visitors.js';
import {playhouses} from '../src/bianliang/washe-plan.js';
import {walkVisit} from '../src/bianliang/academy-visitors.js';
import {gardenPaths} from '../src/bianliang/garden-paths.js';
import {stablePlans,stallX,bayPitch} from '../src/bianliang/stable-plan.js';
import {stepAt} from '../src/bianliang/garden-stairs.js';
import {hitsWalkablePlinthWall,treadPatchAt} from '../src/walkable-surfaces.js';
import {checkInnHorses} from './helpers/inn-horses.js';
import {basin,academy,scholarBridge,archLevel} from '../src/bianliang/academy-water.js';

const scene = new THREE.Scene();
const world = createImperialBianliangWorld(scene, { previewMode: false });

function checkGardenFooting(x,z){
  const {surfaceY:y,isWalkWater,onDryBridgeOrArch}=world.sampleSurfaceProfile(x,z);
  const g=world.solidGrounder;
  assert.ok(y>1.5&&(!isWalkWater||onDryBridgeOrArch)&&
    !world.waterGuard.isOnForbiddenWater(x,z,.27)&&!g.hitsSolidWall(x,y,z,.34)&&
    !g.hitsColliderAtChest(x,y,z,.377)&&!hitsWalkablePlinthWall(x,z,y,.44)&&
    !g.findSlabSwallowingFeet(x,y,z),'苑路被挡 '+[x,y,z]);
  return y;
}

test('城郊水牛沿放牧环路以真实地形着蹄，不穿台基、围墙或进入禁水区',()=>{
  const {oxList,groundAt,waterGuard,solidGrounder:g}=world;
  assert.ok(oxList.length>=24);
  for(const {cx,cz,rx,rz,mode} of oxList){
    assert.equal(mode,'orbit');
    for(let i=0;i<444;i++){
      const a=i*Math.PI/222,x=cx+rx*Math.cos(a),z=cz+rz*Math.sin(a);
      const y=groundAt.meshGroundAt(x,z);
      assert.ok(!waterGuard.isOnForbiddenWater(x,z,.966)&&!g.hitsSolidWall(x,y,z,.96)&&
        !g.hitsColliderAtChest(x,y,z,.914)&&!g.findSlabSwallowingFeet(x,y,z)&&
        world.surfaceYAt(x,z)-y<.164,[x,y,z]);
    }
  }
});

test('三处官驿随地势落院，通道两侧马位、槽架和玩家接触与建筑同向',()=>{
  const {stableList,solidGrounder:g}=world;
  const posts=world.songBuildingInstancer.placements.filter(p=>p.id==='song-inn-stable-yard');
  assert.ok(posts.length>=2);
  assert.equal(stableList.length,19+posts.length*2);
  let horses=0;
  for(const {id,x,z,yaw} of stablePlans){
    const entry=world.palaces.landmarks.find(p=>p.entry.name==='stable-court-'+id).entry;
    const y=entry.position.y;
    const loc=(u,v)=>[x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw)];
    assert.ok(Math.abs(y-world.groundAt.meshGroundAt(x,z)-.118)<1e-4);
    for(const u of [-1.24,0,1.24]){
      let last;
      for(let v=-14.4;v<14.45;v+=.116){
        const h=checkGardenFooting(...loc(u,v));
        if(last!==undefined)assert.ok(Math.abs(h-last)<.164);
        if(Math.abs(v)<13.35)assert.ok(Math.abs(h-y)<.006);
        last=h;
      }
    }
    const blocked=(u,v)=>{
      const [a,b]=loc(u,v);
      assert.ok(g.hitsColliderAtChest(a,y,b,.27),'厩墙缺少碰撞 '+[a,b]);
    };
    for(const [u,v] of [[-8.474,0],[-2.55,2.4],[-6,2.4],[9.745,5]])blocked(u,v);
    for(let i=0;i<(id===3?5:7);i++){
      const [a,b]=i<5?loc(stallX,(i-2)*bayPitch):loc(5.14,i===5?-5.74:5.74);
      const actual=stableList[horses++];
      assert.ok(Math.hypot(a-actual.x,y-actual.y,b-actual.z)<.009);
      assert.ok(world.resolveHeroActorCollision(a,y,b).hit);
      assert.ok(Math.abs(checkGardenFooting(a,b)-y)<.006);
      const c=Math.cos(actual.yaw),s=Math.sin(actual.yaw);
      for(const d of [-.596,.59])for(const w of [-.226,.226]){
        const footY=world.sampleSurfaceProfile(a+d*s+w*c,b+d*c-w*s).surfaceY;
        assert.ok(Math.abs(footY-y)<.008);
      }
    }
  }
  assert.equal(horses,19);
  checkInnHorses(world,stableList.slice(horses));
});

function royalWalk({actors=true}={}){
  const sim=new Simulation(world.colliders),heroPlayer=new THREE.Group();
  const tour=createXianxiaTouringController({
    scene:new THREE.Scene(),sim,heroPlayer,treadPatchAt,
    surfaceYAt:world.surfaceYAt,waterYAt:world.walkWaterYAt,
    isWaterAt:(x,z)=>world.groundAt.isWater(x,z,0),isWalkWaterAt:world.isWalkWaterAt,
    extraObstacleAt:world.isBlockedDynamic,resolveActorCollision:actors?world.resolveHeroActorCollision:undefined,
    maxBounds:[-2720,2720,-2720,2720],
  });
  return function walk(x,z,ex,ez,arrival){
    const distance=Math.hypot(ex-x,ez-z),player=sim.state.player;
    tour.setMode('flight',{silent:true});
    player.position=[x,(arrival??world.surfaceYAt(x,z))+1.36,z];player.yaw=Math.atan2(ex-x,z-ez);
    tour.setMode('walk',{silent:true});
    let last=player.position[1];
    for(let i=0;i<distance*45+130;i++){
      tour.update(1/60,i/60,{forward:1,turn:0,jump:false});
      const [a,b,c]=player.position;
      assert.ok(Math.abs(b-last)<.181&&!tour.isWaterWalking,[a,b,c]);
      last=b;
      if((a-ex)*(ex-x)+(c-ez)*(ez-z)>=0)break;
    }
    const [a,b,c]=player.position;
    assert.ok(Math.hypot(a-ex,c-ez)<.28&&Math.abs(world.surfaceYAt(a,c,b)-b)<.04,
      [x,z,ex,ez,a,b,c]);
  };
}

test('宣德门五券往返可步行，门外能横穿，御沟从石涵下起流',()=>{
  const walk=royalWalk();
  for(const x of [0,-12.2,12.2,-22.1,22.1]){
    walk(x,163,x,136);
    walk(x,136,x,163);
  }
  for(const s of [-1,1]){
    walk(s*24.15,161.619,-s*24.15,161.619);
    const x=11.2*s;
    for(let z=139;z<DITCH_HEAD-1.4;z+=.131){
      assert.equal(world.isWalkWaterAt(x,z),false);
      assert.equal(world.waterGuard.isInYujieDitch(x,z,.43),false);
    }
    const head=world.colliders.find(b=>b.tag==='imperial-culvert'&&x>b.min[0]&&x<b.max[0]);
    assert.ok(head?.min[2]<DITCH_HEAD-.92&&head.max[2]>DITCH_HEAD+.21);
    assert.equal(world.waterGuard.isInYujieDitch(x,DITCH_HEAD+1),true);
  }
});

test('宣德门两翼三向踏步、石狮基座、城台守卫和三重角楼的净空一致',()=>{
  const walk=royalWalk();
  const {colliders,entrances:{ramparts}}=world;
  const count=shape=>ramparts.filter(plan=>plan.shape===shape).length;
  assert.equal(count('corner')+count('palace-corner'),12);
  assert.equal(count('return'),2);
  assert.equal(count('twin'),2);
  assert.equal(count('pavilion'),2);
  const blocks=colliders.filter(c=>c.type==='box'||c.type==='obb');
  const solid=(x,y,z)=>blocks.find(c=>insideCollider([x,y,z],c,.307));
  for(const s of [-1,1]){
    const x=s*56,z=194.686;
    for(const [dx,dz] of [[0,6.267],[6.235,0],[-6.285,0]]){
      walk(x,z,x+dx,z+dz);
      walk(x+dx,z+dz,x,z);
    }
    assert.ok(solid(x,3.69,z-2)?.tag==='xuande-pavilion-bench');
    assert.ok(solid(x+3.095,4.51,z+2.414)?.tag==='xuande-pavilion-post');
    assert.ok(solid(20*s,3.28,172)?.tag==='xuande-lion');
    assert.ok(solid(20*s,4.82,172)?.tag==='xuande-lion');
    for(const a of [29.526,32.863,36.135,39.766,43.079,51.42,60.58,59.715]){
      const b=a<46?155.168:a===59.715?166.914:187.173;
      // Feet receive support, head and torso clear masonry, posts and eaves.
      assert.ok(solid(a*s,18.42,b),[a*s,b]);
      for(const y of [19.04,19.73,20.49])assert.equal(solid(a*s,y,b),undefined,[a*s,y,b]);
    }
    // At z=159.18 the line grazes the guard at (±26.8,159.5).
    // Isolate the grade here and test the free lane with actors enabled.
    royalWalk({actors:false})(s*41,159.18,s*20,159.18);
    for(const line of [159,164,168])walk(s*41,line,s*20,line);
  }
});

test('开封府两道门、正堂、跨院、档房和后院能步行往返',()=>{
  // Examine the masonry with the gate and door collisions enabled.
  // Frozen pedestrians do not advance or yield in this geometry test.
  const walk=royalWalk({actors:false});
  const paths=[
    [-255,341.7,-255,292.862],[-254.11,337,-254.11,293.07],
    [-260,303.707,-274.26,303.707],[-250,303.707,-235.714,303.707],
    [-255,284.718,-255,278.81],[-275.211,284.44,-234.766,284.44],
    [-268.383,306,-268.383,284.78],[-241.617,306,-241.617,284.78],[-267,308.1,-243,308.1],
    [-273.026,297.97,-273.026,309.426],[-236.975,297.97,-236.975,309.426],
    [-255,279.425,-261.019,279.425],[-255,293.62,-260.626,293.62],[-255,293.62,-249.374,293.62],
  ];
  for(const [x,z,a,b] of paths){
    walk(x,z,a,b);
    walk(a,b,x,z);
  }
});

test('府衙四街、白礬楼上下层和摊位留足行人空间，驮队绕行不踏台阶',()=>{
  const {solidGrounder:g,wineFair}=world;
  function clear(x,y,z,r){
    return Number.isFinite(y)&&y>2&&!world.groundAt.isWater(x,z,r)&&
      !g.hitsSolidWall(x,y,z,r)&&!g.hitsColliderAtChest(x,y,z,r);
  }
  for(const {id,poly,floor} of [...prefectureRoutes(),...wineRoutes()]){
    for(let d=0;d<poly.totalLen;d+=.158){
      const {x,z}=sampleArcPolyline(poly,d,{});
      const y=floor?floor(x,z):world.surfaceYAt(x,z);
      assert.ok(clear(x,y,z,.417),[id,x,y,z]);
    }
  }
  let stalls=0;
  for(const {plans} of wineFair.lanes)for(const {path:{x,z,ux}} of plans){
    for(const offset of [-.51,0,3.46,4.181]){
      const a=x+ux*offset,y=world.surfaceYAt(a,z);
      assert.ok(Math.abs(y-2.719)<.035&&clear(a,y,z,.38),[a,y,z]);
    }
    stalls++;
  }
  assert.equal(stalls,8);
  const poly=deliveryCircuit();
  for(let d=0;d<poly.totalLen;d+=.138){
    const {x,z,ux,uz}=sampleArcPolyline(poly,d,{});
    const y=world.surfaceYAt(x,z);
    for(const off of [-1.5,0,1.5]){
      const a=x+ux*off,b=z+uz*off;
      assert.ok(Math.abs(world.surfaceYAt(a,b)-y)<.08&&clear(a,y,b,.829),[a,y,b]);
    }
  }
});

test('复道两端石阶、桥心亭、桥下大街和上清宫三进殿可实际双向步行',()=>{
  const walk=royalWalk();
  for(const [x,z,u,v] of [
    [91.16,-603,91.16,-630],[158.84,-603,158.84,-630],[91.16,-630,158.84,-630],
    [102.32,-617,102.32,-657],[120,-605,120,-660],[125,-612,125,-647],
    [187.052,-615,187.052,-663.38],[192.948,-615,192.948,-663.38],
    [190,-650.5,190,-663.57],[190,-682,190,-697],
    [169.54,-659,169.54,-693],[210.46,-659,210.46,-693],
  ]){
    walk(x,z,u,v);
    walk(u,v,x,z);
  }
  const under=world.surfaceYAt(125,-630);
  const above=world.surfaceYAt(125,-630,17);
  assert.ok(under<3&&above>13);
  assert.equal(world.surfaceYAt(125,-630,under+3),under);
  assert.equal(world.surfaceYAt(125,-630,above-.241),above);
  walk(125,-630,98,-630,above);
  const g=world.solidGrounder;
  for(const k of [-1,1]){
    assert.ok(g.hitsColliderAtChest(125,above,-630+k*2.967,.33));
    assert.ok(!g.hitsColliderAtChest(125,under,-630+k*2.967,.33));
  }
  for(const x of [187.052,190,192.948]){
    assert.ok(g.hitsColliderAtChest(x,5.25,-665.5,.377));
  }
});

test('相国寺三进和两侧庙市可徒步往返，摊前停留和摊后递物不嵌墙',()=>{
  const walk=royalWalk();
  for(const [x,z,u,v] of [
    [262.039,373.87,262.039,329.282],[267.961,373.87,267.961,329.282],
    [265,322.65,265,304.828],[265,285.003,265,265.373],
    [241,355.153,241,320.336],[289,355.153,289,320.336],
    [232,331,232,251.28],[298,331,298,251.28],
    [214.976,288,214.976,251.8],[315.024,288,315.024,251.8],
  ]){
    walk(x,z,u,v);
    walk(u,v,x,z);
  }
  const {solidGrounder:g,templeFair}=world;
  assert.equal(templeFair.stalls.length,24);
  for(const {plans} of templeFair.lanes)for(const {path:{x,z,ux}} of plans){
    for(const off of [-.51,0,3.46,4.181]){
      const u=x+ux*off,y=world.surfaceYAt(u,z);
      assert.ok(Math.abs(y-3)<.034&&!g.hitsSolidWall(u,y,z,.374)&&!g.hitsColliderAtChest(u,y,z,.381));
      assert.ok(!hitsWalkablePlinthWall(u,z,y,.412));
    }
  }
});

test('大庆殿挟殿、听雨亭接岸与开宝寺南门的石阶能正反向步行',()=>{
  const walk=royalWalk();
  for(const [x,z,u,v] of [
    [198.911,-464,215.117,-464],[620,-975.814,620,-1014.431],
    [54,5,54,-6.281],[-54,5,-54,-6.281],
  ]){
    walk(x,z,u,v);
    walk(u,v,x,z);
  }
});

test('太学经三门、泮桥和殿阶徒步往返，导览落点在中门前的同一层月台',()=>{
  const walk=royalWalk();
  for(const [x,z,u,v] of [
    [220,1111.735,220,1047.797],[219.538,1111.735,219.538,1048.537],
    [220.462,1111.735,220.462,1048.537],[170.714,1061.938,270.116,1061.938],
    [190,1061.822,245,1061.822],[191,1062.053,256,1062.053],
    [199.527,1027.448,240.473,1027.448],[213.221,1088.469,233.842,1088.469],
    [220,1030.913,220,1021.975],[197.526,1093.371,197.526,1023.678],
    [197.698,1089.567,197.698,1025.998],[197.352,1088.379,197.352,1024.791],
    [186.65,1095.908,186.65,1067.727],[197.639,1041.836,192.416,1041.836],
    [216.726,1088.469,187.158,1088.469],[209.848,1061.721,197.527,1061.721],
    [209.586,1110.628,209.586,1084.677],[242.474,1093.371,242.474,1023.678],
    [242.302,1089.567,242.302,1025.998],[242.648,1088.379,242.648,1024.791],
    [253.35,1095.908,253.35,1067.727],[242.361,1041.836,247.584,1041.836],
    [223.274,1088.469,252.842,1088.469],[230.152,1061.721,242.473,1061.721],
    [230.414,1110.628,230.414,1084.677],
  ]){
    walk(x,z,u,v);
    walk(u,v,x,z);
  }
  const hall=world.enterableHalls.find(h=>h.id==='bianliang-taixue-dacheng');
  const [x,y,z]=hall.arrivalPos;
  assert.ok(Math.abs(checkGardenFooting(x,z)+.14-y)<.009);
  assert.ok(hall.doorPos[2]<z&&hall.labelPos[1]>24);
  walk(x,z,x,1047.736);
});

test('半月泮池只在水面踏水，桥面逐段贴合石板，露出的拱腹有净空',()=>{
  const bridge=world.palaces.landmarks.find(p=>p.entry.name==='pan-stone-arch').entry;
  const pond=scene.getObjectByName('pan-pond-water');
  assert.ok(Math.abs(pond.position.y-basin.water)<.001);
  bridge.updateWorldMatrix(true,false);
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0));
  const o=ray.ray.origin;
  const {x,north,rz}=basin,{z:mid,half}=scholarBridge;
  for(let i=0;i<141;i++){
    const z=mid+half*(i/70-1);
    const y=checkGardenFooting(x,z);
    assert.ok(Math.abs(y-academy.floor-archLevel(z-mid))<.014);
    o.set(x,y+.4,z);
    const hits=ray.intersectObject(bridge,false);
    assert.ok(hits.length&&Math.abs(hits[0].point.y-y)<.029);
  }
  const centre=checkGardenFooting(x,mid);
  assert.ok(centre-basin.water>1.97);
  const soffit=bridge.geometry.attributes.position;
  let low=Infinity;
  for(let i=0;i<soffit.count;i++)if(Math.abs(soffit.getZ(i))<.3)low=Math.min(low,soffit.getY(i));
  assert.ok(low+academy.floor>basin.water+1.24&&low<1.3);
  for(const f of [-1,1]){
    assert.ok(world.solidGrounder.hitsColliderAtChest(x+f*2.632,centre,mid,.28));
    for(const v of [.08,.46,.8]){
      const u=x+f*6.489,z=north+v*rz;
      const surface=world.sampleSurfaceProfile(u,z);
      assert.ok(surface.isWalkWater&&!surface.onDryBridgeOrArch);
      assert.equal(surface.waterY,basin.water);
      assert.ok(world.waterGuard.isOnForbiddenWater(u,z,0));
    }
    for(const v of [north-.592,north+rz*.982]){
      assert.ok(!world.isWalkWaterAt(x+f*8.583,v));
    }
  }
});

test('礼乐广场仪门、圆台、祭坛、碑亭及东西廊道徒步往返',()=>{
  const walk=royalWalk();
  for(const [x,z,u,v] of [
    [220,1418.677,220,1316.918],[223.717,1417.46,223.717,1284.432],
    [216.283,1319.81,216.283,1283.724],[220,1306.972,220,1283.331],
    [220,1183.187,220,1240.273],[221.57,1216.73,221.57,1240.718],
    [178.987,1262,198.082,1262],[261.517,1262,241.918,1262],
    [133,1307.234,305,1307.234],[274,1207.566,292,1207.566],
    [274,1212.71,292,1212.71],[274,1387.29,292,1387.29],
    [274,1392.434,292,1392.434],[166,1207.566,148,1207.566],
    [166,1212.71,148,1212.71],[166,1387.29,148,1387.29],
    [166,1392.434,148,1392.434],[282.493,1275.027,282.493,1228.227],
    [282.493,1373.698,282.493,1326.898],[157.507,1275.027,157.507,1228.227],
    [157.507,1373.698,157.507,1326.898],
  ]){
    walk(x,z,u,v);
    walk(u,v,x,z);
  }
});

test('开宝寺与繁塔四面进院、首层券门和绕塔石道连续可走',()=>{
  const walk=royalWalk();
  for(const [x,z,u,v] of [
    [620,-975.813,620,-1037.513],
    [620,-1064.553,620,-1048.727],
    [674.946,-1040,638.221,-1040],
    [589,-978.081,589,-1003.381],
    [651,-978.081,651,-1003.381],
    [645,1342.17,645,1312.483],
    [645,1278.24,645,1298.776],
    [612.725,1310,626.748,1310],
    [677.093,1310,663.519,1310],
    [609.723,-1044,609.723,-1036],
    [630.167,-1044,630.167,-1036],
    [632.519,1306,632.519,1314],
    [657.113,1306,657.113,1314],
  ]){
    walk(x,z,u,v);
    walk(u,v,x,z);
  }
  const guests=gardenGuests().filter(p=>p.court.pilgrims);
  assert.equal(guests.length,50);
  const {solidGrounder:g}=world;
  for(const [x,z,r] of [[620,-1040,7.182],[645,1310,9.608]]){
    const y=world.surfaceYAt(x,z+2.7);
    assert.ok(!g.hitsColliderAtChest(x,y,z+r,.38));
    assert.ok(g.hitsColliderAtChest(x+2.1,y,z+r,.38));
    assert.ok(g.hitsColliderAtChest(x,y+4,z+r,.38));
    assert.ok(g.hitsColliderAtChest(x,y,z-r,.38));
    assert.ok(g.hitsColliderAtChest(x,y,z,.38));
  }
});

test('上清宫、相国寺和双塔院的巡游按实际高度分层，神龛、树池、门框不挡行人',()=>{
  const g=world.solidGrounder;
  const visitors=gardenGuests();
  assert.ok(visitors.length>=50);
  assert.ok(visitors.some(p=>p.court.floor&&p.role==='palaceAttendant'));
  for(const route of gardenCircuits()){
    const n=Math.ceil(route.poly.totalLen/.049);
    const p={court:route,segment:0,distance:0};
    let last;
    for(let j=0;j<n;j++){
      walkCourt(p,route.poly.totalLen/(n*route.pace),1,{});
      const {curX:x,curZ:z}=p;
      const y=route.floor?.(x,z)??world.surfaceYAt(x,z);
      const actual=world.sampleSurfaceProfile(x,z,y);
      assert.ok(Math.abs(y-actual.surfaceY)<.046&&Math.abs((last??y)-y)<.181&&
        (!actual.isWalkWater||actual.onDryBridgeOrArch)&&!g.hitsSolidWall(x,y,z,.344)&&
        !g.hitsColliderAtChest(x,y,z,.386)&&!hitsWalkablePlinthWall(x,z,y,.411),
        route.id+' '+[x,y,z]);
      last=y;
    }
  }
});

test('鼓亭上下级、两处入水口与三座官马院从街面徒步往返，不起跳也不踏水',()=>{
  const walk=royalWalk();
  for(const [x,z,u,v] of [
    [-1561,487,-1561,466],[-1563,487,-1563,466],[-1524,278,-1524,353],[-1526,591,-1526,693],
    [506,-239,506,-209],[-315,636,-285,636],[-1522,477,-1522,507],
  ]){
    walk(x,z,u,v);
    walk(u,v,x,z);
  }
});

test('金明池与琼林苑的看船人、赴宴客和六排泊位的舟子不穿柱、不踩水',()=>{
  for(const p of lakeVisitors())if(!p.court)checkGardenFooting(p.curX,p.curZ);
  const spot={};
  for(const {poly,id} of westernRoutes()){
    const n=Math.ceil(poly.totalLen/.104);
    let last;
    for(let j=0;j<n;j++){
      const {x,z}=sampleArcPolyline(poly,j*poly.totalLen/n,spot);
      const y=checkGardenFooting(x,z);
      assert.ok(Math.abs(y-(last??y))<.16,id+' '+[x,y,z]);
      last=y;
    }
  }
  for(const p of wharfPiers)for(const lateral of [-.694,0,.694]){
    for(let z=236;z<dock.front-.66;z+=.204)checkGardenFooting(p.x+dock.x+lateral,z);
  }
  let count=0;
  for(const b of world.boats.filter(b=>b.kind==='mooredCreek'&&b.x< -1600)){
    for(let dx=-.98;dx<=1;dx+=.17)for(let dz=-4.2;dz<3.29;dz+=.167){
      const x=b.x+dx*b.group.scale.x,z=b.z-dz*b.group.scale.x;
      assert.ok(world.groundAt.meshGroundAt(x,z)<-.87&&world.sampleSurfaceProfile(x,z).isWalkWater);
    }
    count++;
  }
  assert.equal(count,4);
});

test('艮岳和延福宫的石阶逐级落脚，缓坡两侧不越出草岸，池边水鸟避开实景叠石',()=>{
  for(const {h} of world.palaces.hillWalks){
    for(const side of [-.776,0,.776]){
      let last;
      for(const f of h.flights){
        const n=Math.ceil(f.len/.121);
        for(let j=0;j<=n;j++){
          const v=j*f.len/n,x=f.a.x+f.ux*v+f.uz*side,z=f.a.z+f.uz*v-f.ux*side;
          const y=checkGardenFooting(x,z);
          assert.ok(Math.abs(y-(last??y))<.164&&Math.abs(y-stepAt(f,v-f.entry))<.0013,h.name+' '+[x,z]);
          last=y;
        }
      }
    }
  }
  for(const {points} of gardenPaths)for(const side of [-.257,0,.257]){
    let last;
    for(const p of points){
      const x=p.x+p.nx*side*p.w,z=p.z+p.nz*side*p.w;
      const y=checkGardenFooting(x,z);
      assert.ok(Math.abs(y-(last??y))<.187&&Math.abs(y-world.groundAt.meshGroundAt(x,z))<.252);
      last=y;
    }
  }
  for(const {x,z,yaw} of world.wetland.waders){
    assert.ok(!world.palaces.planting.underCover(x,z,.491));
    assert.ok(!world.palaces.planting.underCover(x+.31*Math.sin(yaw),z+.31*Math.cos(yaw),.403));
  }
  for(const p of world.wetland.sites){
    for(let i=0;i<24;i++)for(const r of [0,p.limit*.58,p.limit+.42]){
      const x=p.x+Math.sin(i*Math.PI/12)*r,z=p.z+Math.cos(i*Math.PI/12)*r;
      const q=world.sampleSurfaceProfile(x,z);
      assert.ok(q.isWalkWater&&!q.onDryBridgeOrArch&&world.groundAt.meshGroundAt(x,z)<-.061);
    }
  }
});

test('金明竞渡、延福画舫和琼林游船以最大吃浪姿态通过真实桥拱',()=>{
  scene.updateMatrixWorld(true);
  const {raceBridge,lakeBridges}=world.palaces;
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,1,0),0,12);
  const sides=new Map([raceBridge,...lakeBridges].map(o=>[o.material,o.material.side]));
  const checked=new Set();
  try{
    for(const mat of sides.keys())mat.side=THREE.DoubleSide;
    for(const {cx,cz,rx,rz,group} of world.boats.filter(b=>b.kind==='lakeOrbit')){
      const id=[cx,cz,rx,rz].join('/');
      if(checked.has(id))continue;
      const axis=cx===-230?-650:cz;
      const faces=cx===-1710?[raceBridge]:lakeBridges.filter(o=>Math.abs(o.position.z-axis)<3);
      if(!faces.length)continue;
      const box=new THREE.Box3().setFromObject(group,true);
      // Combine peak heave and the pitch/roll of the farthest corner.
      const bound=box.max.y+.16+.138*.85+.054*.85*Math.max(-box.min.z,box.max.z)+.072*.85*box.max.x;
      let count=0;
      for(let j=-42;j<=42;j+=3){
        const a=j*.007,dx=-rx*Math.sin(a),dz=rz*Math.cos(a);
        const x=cx+Math.cos(a)*rx,z=cz+Math.sin(a)*rz,k=group.scale.x/Math.hypot(dx,dz);
        for(const u of [-1.104,0,1.104])for(const v of [-5.6,-3.5,-1.25,0,1.25,3.5,5.6]){
          const xx=x+k*(u*dz+v*dx),zz=z+k*(v*dz-u*dx);
          if(Math.abs(zz-axis)>(cx===-1710?4.44:3.85))continue;
          ray.ray.origin.set(xx,.005,zz);
          const hit=ray.intersectObjects(faces,false)[0];
          if(!hit)continue;
          count++;
          assert.ok(hit.point.y-bound>.34,'桥拱净空不足 '+[id,xx,zz,hit.point.y,bound]);
        }
      }
      assert.ok(count>65);
      checked.add(id);
    }
  }finally{
    for(const [mat,side] of sides)mat.side=side;
  }
  assert.equal(checked.size,4);
});

test('内苑池岸同水面、玩家踏水及行人避水一致，斜角外仍为干地',()=>{
  const basins=world.palaces.landmarks.filter(p=>p.entry.name==='palace-lotus-basin');
  assert.equal(basins.length,3);
  const v=new THREE.Vector3();
  for(const {entry,plan:p} of basins){
    const {x,z,w,d,cut,water,lip,bed}=p;
    const sheet=entry.getObjectByName('court-pond-water');
    sheet.updateWorldMatrix(true,false);
    assert.ok(Math.abs(sheet.matrixWorld.elements[13]-water)<1e-6);
    assert.ok(lip-water>.193&&water-bed>.38);
    const {position}=sheet.geometry.attributes;
    for(let j=0;j<position.count;j++){
      v.fromBufferAttribute(position,j).applyMatrix4(sheet.matrixWorld);
      assert.ok(inPool(p,v.x,v.z,.04));
      assert.ok(Math.abs(v.y-water)<.0001);
    }
    for(const [u,t] of [[x,z],[x+w*.5-1,z],[x,z-d*.5+1]]){
      const probe=world.sampleSurfaceProfile(u,t);
      assert.equal(probe.waterY,water);
      assert.equal(probe.surfaceY,bed);
      assert.equal(probe.isWalkWater,true);
      assert.ok(world.waterGuard.isOnForbiddenWater(u,t,0));
    }
    for(const a of [-1,1])for(const b of [-1,1]){
      const u=x+a*(w*.5-cut*.196),t=z+b*(d*.5-cut*.196);
      assert.ok(!world.sampleSurfaceProfile(u,t).isWalkWater);
      assert.ok(!world.waterGuard.isOnForbiddenWater(u,t,0));
    }
  }
});

test('大内十九座殿阁的三条进深通道、御案、坐榻与地面一致',()=>{
  const {palaces,palaceStaff,solidGrounder:g}=world;
  const halls=palaces.halls.filter(h=>h.plan.room);
  assert.equal(halls.length,19);
  assert.equal(palaces.landmarks.filter(v=>v.entry.name==='palace-cross-gate').length,20);
  assert.deepEqual(halls.map(h=>h.plan.levels).filter(Boolean).sort(),[1,1,2]);
  let desks=0;
  for(const {plan:p,inside,paths} of halls){
    assert.ok(inside);
    const writing=inside.getObjectByName('palace-furniture-writing');
    const paper=inside.getObjectByName('palace-manuscripts');
    if(writing){
      desks+=writing.count;
      assert.ok(paper?.count>=writing.count);
      assert.ok(paper.userData.roomPiece);
    }
    const v=p.d*.5-p.walk-.724,front=paths.find(s=>s.side>0);
    const target=['audience','throne','chamber'].includes(p.room)?-v+5.817:-v+4.16;
    for(const dx of [0,-.784,.784]){
      const x=p.x+dx;
      let prev;
      for(let t=front.end+.765;t>target;t-=.089){
        const z=p.z+t,y=world.surfaceYAt(x,z);
        assert.ok(Number.isFinite(y)&&(!prev||Math.abs(y-prev)<.181),p.label+' 门槛或踏跺过高 '+[x,y,z]);
        assert.ok(!g.hitsColliderAtChest(x,y,z,.386)&&!g.hitsSolidWall(x,y,z,.344)
          &&!hitsWalkablePlinthWall(x,z,y,.411),p.label+' 中轴不通 '+[x,y,z]);
        prev=y;
      }
    }
  }
  assert.equal(palaceStaff.seats.length,58);
  assert.equal(desks,palaceStaff.seats.length);
  for(const {x,y,z} of palaceStaff.seats)assert.ok(Math.abs(world.surfaceYAt(x,z)-y)<.002);
});

test('宫中办差与送膳路线不撞廊柱、穿宫墙或踏上花台',()=>{
  const {palaces,solidGrounder:g}=world;
  const routes=bureauRounds(palaces.halls);
  assert.equal(routes.length,35);
  assert.equal(routes.reduce((n,r)=>n+r.count,0),215);
  for(const {poly,id} of [...routes,{...mealRoute(),id:'御厨'}]){
    const n=Math.ceil(poly.totalLen/.118),p={};
    let prev;
    for(let j=0;j<=n;j++){
      sampleArcPolyline(poly,poly.totalLen*j/n,p);
      const {x,z}=p,y=world.surfaceYAt(x,z);
      if(!Number.isFinite(y)||Math.abs(y-prev)>.181||g.hitsSolidWall(x,y,z,.344)||
         g.hitsColliderAtChest(x,y,z,.386)||hitsWalkablePlinthWall(x,z,y,.411)){
        assert.fail(id+' 行进受阻 '+[x,y,z]);
      }
      prev=y;
    }
  }
});

test('大内朝班从内金水河过门登侧阶，东西廊与四座钟鼓楼下双向通行',()=>{
  const {palaces,solidGrounder:g}=world;
  const plans=palaces.halls.map(a=>a.plan);
  const state=plans.find(p=>p.label==='大慶殿');
  assert.equal(state.cols,9);
  assert.equal(plans.filter(p=>p.kind==='wing'&&Math.abs(p.x)===54&&p.cols===5).length,2);
  assert.equal(palaces.galleries.length,6);
  assert.equal(palaces.incense.length,9);
  for(const s of [-1,1])assert.ok(palaces.incense.some(p=>
    Math.abs(p.x-335-s*10.312)<.001&&Math.abs(p.z-16.632)<.001));
  assert.ok(plans.filter(p=>p.gate).every(p=>p.opening>4));
  const foot=(x,z)=>{
    const y=world.surfaceYAt(x,z);
    assert.ok(!g.hitsColliderAtChest(x,y,z,.385)&&!g.hitsSolidWall(x,y,z,.313),[x,y,z].join(','));
    return y;
  };
  for(const route of courtRoutes()){
    const p={court:route,segment:0,distance:0};
    let last;
    for(let t=0;t<route.poly.totalLen;t+=.137){
      walkCourt(p,.137/route.pace,1,{});
      const y=foot(p.curX,p.curZ);
      assert.ok(!Number.isFinite(last)||Math.abs(last-y)<.18,'朝官跨阶过高 '+[p.curX,p.curZ]);
      last=y;
    }
  }
  for(const [x,z] of [[68,46],[-68,46],[219,339],[311,339]]){
    for(const offset of [-.861,0,.861])for(let a=-5.753;a<=5.81;a+=.264){
      foot(x+a,z+offset);
      foot(x+offset,z+a);
    }
    assert.ok(g.hitsColliderAtChest(x+3.1,world.surfaceYAt(x,z),z+3.1,.31));
  }
  for(const yaw of [-1,1]){
    for(let x=35.6;x<82;x+=.279)foot(yaw*x,70);
    for(let z=-55;z<70;z+=.279)foot(yaw*82,z);
  }
});

test('巡城队伍在御苑、街巷与金明池双向通行，回转不受墩台阻挡',()=>{
  const {waterGuard,solidGrounder:g}=world;
  const pos={};
  for(const plan of [...palacePatrols,...cityStreetPatrols,jinmingPatrol]){
    const clean=g.sanitizeSegmentLane(...plan,null,{radius:.32,waterGuard});
    assert.ok(clean.ok,plan.join(','));
    const loop=patrolLoop(clean.x0,clean.z0,clean.x1,clean.z1);
    let last;
    for(let d=0;d<loop.loopLen;d+=.307){
      const {x,z}=patrolSample(loop,d,pos),y=world.surfaceYAt(x,z);
      assert.ok(!waterGuard.isOnForbiddenWater(x,z,.4)
        &&!g.hitsColliderAtChest(x,y,z,.385)&&!g.hitsSolidWall(x,y,z,.315)
        &&!g.findSlabSwallowingFeet(x,y,z),[x,y,z].join(','));
      assert.ok(!Number.isFinite(last)||Math.abs(y-last)<.224,'巡逻高差 '+[x,y,z,last]);
      last=y;
    }
  }
});
test('内城门通商车道按车宽留隙，朱雀门入夜两侧仍能通过',()=>{
  const graph=world.trafficGraph;
  const radii={carriage:1.15,donkey:.62,rider:.72,pedestrian:.42,dog:.365};
  let checked=0;
  for(const g of world.gateControllers){
    const edges=graph.edges.filter(e=>e.gateIds.includes(g.id)||
      (g.id==='zhuque'&&[e.from,e.to].includes('B_ZHUQUE_MARKET')&&[e.from,e.to].includes('B_LONGJIN_MARKET')));
    if(!edges.length)continue;
    const before=[g.currentOpen,g.currentSideOpen];
    try{
      for(const shift of g.id==='zhuque'?['day','night']:['day']){
        g.applyOpen(g[shift+'Open'],g[shift+'SideOpen']);
        if(g.id==='zhuque')for(const x of [-25.2,25.2]){
          for(let z=730;z<750;z+=.148)assert.ok(!g.contacts.blocked(x,z,3.22,.73),'夜市撑伞行人碰到门扇');
        }
        for(const e of edges)for(const kind of e.allowedTypes){
          const {points}=graph.compileNodePath([e.from,e.to],kind);
          for(let j=1;j<points.length;j++){
            const [a,b]=points[j-1],[c,d]=points[j];
            const n=Math.ceil(Math.hypot(c-a,d-b)/.18);
            for(let k=0;k<=n;k++){
              const x=a+(c-a)*k/n,z=b+(d-b)*k/n;
              if(Math.abs(x-g.gx)>34||Math.abs(z-g.gz)>34)continue;
              checked++;
              const radius=radii[kind]+.036;
              const hit=g.contacts.blocked(x,z,3.33,radius)||
                g.contacts.staticBlocks.some(q=>insideCollider([x,4.15,z],q,radius));
              if(hit)assert.fail([g.id,kind,shift,x,z].join(' '));
            }
          }
        }
      }
    }finally{g.applyOpen(...before);}
  }
  assert.ok(checked>20000);
});
test('外苑三园从官道经苑门进堂、绕池过畦和进两翼亭棚均能双向步行',()=>{
  const walk=royalWalk(),{outer}=world.palaces;
  assert.equal(outer.grounds.length,3);
  assert.equal(outer.farms.length,2);
  for(const p of outer.grounds){
    const run=(u,v,a,b)=>{
      const f=gardenPoint(p,u,v),t=gardenPoint(p,a,b);
      walk(f.x,f.z,t.x,t.z);
      walk(t.x,t.z,f.x,f.z);
    };
    run(0,37,0,-22.454);
    if(p.id==='yujin'){
      run(0,48.51,0,35);
      run(0,48.51,232,48.51);
    }else run(0,35,0,p.id==='yichun'?52:57);
    for(const s of [-1,1]){
      for(const v of [-4.4,12.8])run(.13*s,v,24*s,v);
      run(20.424*s,12.8,20.424*s,-4.4);
      run(14.453*s,-4.3,14.453*s,-22.45);
      run(yard.side*s,-4.4,yard.side*s,-16.02);
      run(9.01*s,-8.92,9.01*s,-17.86);
      run(.11*s,-11.69,2.54*s,-11.69);
    }
    for(const [u,v] of p.fields){
      const {x,z}=gardenPoint(p,u,v);
      assert.ok(outer.cropFloorAt(x,z)>world.groundAt.meshGroundAt(x,z));
    }
  }
  const routes=outerVisitors().flatMap(l=>l.plans);
  assert.ok(routes.length>=53&&routes.filter(p=>p.field).length>=6);
  for(const {path} of routes){
    for(let i=0;i<=Math.ceil(path.length/.113);i++){
      const {x,z}=path.samples?sampleBend(path,i*.113):path;
      checkGardenFooting(x,z);
    }
  }
});

test('玉津园两池沿方折及圆弧对齐池沿，池心踏水、池外绕行',()=>{
  const sites=world.palaces.landmarks.filter(p=>p.entry.name==='yujin-pool');
  assert.deepEqual(sites.map(({plan:p})=>p.circular).sort(),[false,true]);
  for(const {entry,plan:p} of sites){
    const pool=entry.getObjectByName('court-pond-water'),v=new THREE.Vector3();
    pool.updateWorldMatrix(true,false);
    const pos=pool.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(pool.matrixWorld);
      assert.ok(Math.abs(v.y-p.water)<.0001&&inPool(p,v.x,v.z,.04));
    }
    for(const [u,v,wet] of [[0,0,true],[4.44,4.44,!p.circular],[5.6,0,true],[6.7,0,false]]){
      const x=p.x+u,z=p.z+v,profile=world.sampleSurfaceProfile(x,z);
      assert.equal(profile.isWalkWater,wet);
      assert.equal(world.waterGuard.isOnForbiddenWater(x,z,0),wet);
      if(wet)assert.deepEqual([profile.waterY,profile.surfaceY],[p.water,p.bed]);
    }
  }
});

test('虹桥脚店和河桥酒肆的正门、背门、回廊及外梯在有街客时均能双向通行',()=>{
  const walk=royalWalk(),y=inn.base+inn.high;
  assert.equal(world.palaces.wayside.length,2);
  for(const p of world.palaces.wayside){
    const side=p.stair,u=inn.flightX*side;
    const route=(a,b,c,d,h,k)=>{
      const from=innPoint(p,a,b),to=innPoint(p,c,d);
      walk(from.x,from.z,to.x,to.z,h);
      walk(to.x,to.z,from.x,from.z,k);
    };
    route(0,10.86,0,-10.86);
    route(u,11.77,u,.092,null,y);
    route(u,0,-5.976*side,0,y,y);
    route(0,0,0,5.437,y,y);
    for(const s of [-1,1]){
      route(0,5.55,s*5.861,5.55,y,y);
      route(s*5.96,-5.843,s*5.96,5.693);
    }
  }
});

test('虹桥马槽与马吻对正，候客和行人从马棚外绕过梯梁及树干',()=>{
  const {solidGrounder:g,packHorses}=world;
  assert.equal(packHorses.entries.length,4);
  for(const p of packHorses.entries){
    const dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);
    assert.ok(Math.abs(world.surfaceYAt(p.x,p.z)-p.y)<.025);
    assert.ok(!g.hitsColliderAtChest(p.x,p.y,p.z,.36));
    assert.ok(world.resolveHeroActorCollision(p.x,p.y,p.z,.34).hit);
    const x=p.x+dx*1.046,z=p.z+dz*1.046;
    assert.ok(world.colliders.some(b=>b.tag==='palace-manger'&&insideCollider([x,p.y+.328,z],b,0)));
  }
  let count=0;
  for(const lane of waysideVisitors())for(const {path,kind} of lane.plans){
    count++;
    const r=kind==='cat'?.228:.466;
    let last;
    for(let i=0;i<=Math.ceil(path.length/.086);i++){
      const {x,z}=path.samples?sampleBend(path,i*.086):path;
      const s=world.sampleSurfaceProfile(x,z),y=s.surfaceY;
      assert.ok(!s.isWalkWater&&!g.hitsColliderAtChest(x,y,z,r)&&!g.hitsSolidWall(x,y,z,r)
        &&!g.findSlabSwallowingFeet(x,y,z)&&!(Math.abs(y-last)>.135),[kind,x,y,z]);
      last=y;
    }
  }
  assert.equal(count,24);
});

test('临河摊位与候船道离开台阶，石岸可供摊主、客人、纤夫实际落脚',()=>{
  const g=world.solidGrounder;
  function clearAt(x,z,y,r){
    const s=world.sampleSurfaceProfile(x,z);
    assert.ok(!s.isWalkWater||s.onDryBridgeOrArch);
    assert.ok(Math.abs(s.surfaceY-y)<.04,[x,z,y,s.surfaceY]);
    assert.ok(!g.hitsColliderAtChest(x,y,z,r)&&!g.hitsSolidWall(x,y,z,r)&&!g.findSlabSwallowingFeet(x,y,z));
  }
  for(const m of riverMarkets(world.groundAt))for(const l of m.lanes)for(const {speed,path} of l.plans){
    for(let i=0;i<=(speed?10:0);i++){
      const d=i*path.length/10;
      clearAt(path.x+d*path.ux,path.z+d*path.uz,2.63,.38);
    }
  }
  assert.equal(world.haul.teams.length,3);
  for(const {frame:f} of world.haul.teams)for(let i=-90;i<=90;i++){
    const d=warp.line-warp.reach;
    clearAt(f.x(i*.1,d),f.z(i*.1,d),2.99,.36);
  }
});

test('虹桥两岸支路实测，行人家禽绕过垄头、树干和两处酒楼上下客台阶',()=>{
  const {solidGrounder:g,eastVerge:site}=world;
  const lanes=vergeLife();
  assert.equal(lanes.length,56);
  assert.ok(site.trees.length>=60&&site.crops.rows>=550);
  const problems=[];
  for(const {plans:[route]} of lanes){
    const {kind,path,field}=route;
    const pet=['chicken','cat','dog'].includes(kind);
    const r=pet?(kind==='dog'?.45:.215):.466;
    let prev;
    for(let i=0;i<=(field?0:Math.ceil(path.length/.113));i++){
      const {x,z}=field?path:sampleBend(path,i*.113);
      const {surfaceY:y,isWalkWater:wet}=world.sampleSurfaceProfile(x,z);
      if(wet||atCrop(x,z,field?-.04:.72*r)||Math.abs(prev-y)>.135||
          g.hitsColliderAtChest(x,y,z,r)||g.hitsSolidWall(x,y,z,r)||g.findSlabSwallowingFeet(x,y,z)){
        problems.push({kind,x,y,z});
        break;
      }
      prev=y;
    }
  }
  assert.deepEqual(problems,[]);
});
test('Rainbow stalls leave headroom for their attendants, dog runs and customer approaches',()=>{
  const s=createBianliangBridgeSpecs(world.groundAt).find(s=>s.heroRainbow);
  const {lanes,stalls}=rainbowMarket(s);
  const g=world.solidGrounder;
  assert.equal(stalls.length,16);
  const testSpot=(x,z,r)=>{
    const y=world.surfaceYAt(x,z);
    assert.ok(!g.hitsColliderAtChest(x,y,z,r)&&!g.hitsSolidWall(x,y,z,r),[x,z].join(','));
    assert.ok(Math.abs(bridgeHeight(s,z-s.bz)-y)<.02);
  };
  for(const {path:{x,z,ux},counter} of lanes[0].plans){
    testSpot(x,z,.326);
    if(counter)testSpot(x+ux*3.55,z,.373);
  }
  for(let i=-190;i<=190;i++){
    for(const sign of [-1,1])testSpot(s.bx+sign*7.8,s.bz+.2*i,.48);
  }
});


test('Bridge approaches, both wheel lanes and imperial crossings meet the actual road mesh',()=>{
  const g=world.solidGrounder;
  function probe(x,z,h,last,limit){
    const {surfaceY:y,waterY,isWalkWater}=world.sampleSurfaceProfile(x,z);
    if(isWalkWater&&y<waterY+.16)assert.fail('Wet approach at '+[x,z]);
    if(g.hitsSolidWall(x,y,z,.27)||g.hitsColliderAtChest(x,y,z,.27))assert.fail('Obstruction at '+[x,z]);
    if(last!=null&&Math.abs(y-last)>limit)assert.fail('Step at '+[x,z,last,y]);
    if(h!=null&&Math.abs(y-h)>.02)assert.fail('Road height mismatch at '+[x,z,y,h]);
    return y;
  }
  for(const b of createBianliangBridgeSpecs(world.groundAt)){
    for(const strip of [-.33,-.131,0,.131,.33]){
      const u=b.width*strip;
      let last=null;
      for(let i=-5*b.span-18;i<=5*b.span+18;i++){
        const v=i*.1;
        const x=b.bx+(b.alongZ?u:v),z=b.bz+(b.alongZ?v:-u);
        const h=Math.abs(i)>5*b.span?null:bridgeHeight(b,v,u);
        last=probe(x,z,h,last,.078);
      }
    }
  }
  for(const [cz,half] of DITCH_CROSSINGS){
    for(const x of [-7,-3,0,3,7]){
      let last=null;
      for(let i=-10*half-20;i<=10*half+20;i++){
        const z=i*.1;
        last=probe(x,cz+z,ditchLevel(x,Math.abs(z)-half),last,.05);
      }
    }
    for(const z of [cz-half*.73,cz,cz+half*.73]){
      let last=null;
      for(let i=-170;i<=170;i++){
        const x=i*.1;
        last=probe(x,z,ditchLevel(x,Math.abs(z-cz)-half),last,.05);
      }
    }
  }
});

test('俯瞰时各坊和街角小院都使用原地块矩阵，只有窗格点灯',()=>{
  const far=world.root.getObjectByName('bianliang-ward-skyline');
  const expected=[...world.lots.placed,...world.courts.sites];
  const address=(x,z)=>Math.fround(x)+','+Math.fround(z);
  const plots=new Set(expected.map(s=>address(s.x,s.z)));
  assert.equal(plots.size,expected.length);
  let pockets=0;
  for(const mesh of far.children){
    const {position,uv}=mesh.geometry.attributes;
    if(mesh.userData.distantTree){
      const kind=mesh.name.slice('distant-canopy-'.length);
      assert.equal(mesh.instanceMatrix.count,world.stats.gardenTrees[kind]);
      continue;
    }
    let windows=0;
    for(let j=0;j<position.count;j++){
      assert.ok(Number.isFinite(position.getX(j)+position.getY(j)+position.getZ(j)));
      if(uv.getX(j)>0){assert.ok(position.getY(j)>1);windows++;}
    }
    assert.ok(windows>0&&windows<position.count*.4);
    const a=mesh.instanceMatrix.array;
    if(mesh.name==='distant-pocket')pockets+=a.length/16;
    for(let i=0;i<a.length;i+=16)assert.ok(plots.delete(address(a[i+12],a[i+14])));
  }
  assert.equal(pockets,world.courts.sites.length);
  assert.equal(plots.size,0);
});

test('Both banks hang a complete silk lantern clear of the top step',()=>{
  const {lights,update}=world.streetLights;
  const pieces=['silk','caps','fret'].map(id=>world.root.getObjectByName('street-lamp-'+id));
  const m=new THREE.Matrix4();
  const boxes=pieces.map(mesh=>{
    mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox;
  });
  try{
    for(const site of innerLandings){
      const [x,z]=quayPoint(site,-.132,.977);
      const found=lights.filter(p=>Math.hypot(p[0]-x,p[2]-z)<.005);
      assert.equal(found.length,1);
      const y=found[0][1],viewer={x,y,z};
      update(0,.7,viewer);
      const bounds=pieces.map((mesh,i)=>{
        for(let n=0;n<mesh.count;n++){
          mesh.getMatrixAt(n,m);
          const p=m.elements;
          if(Math.hypot(p[12]-x,p[13]-y,p[14]-z)<.002)return boxes[i].clone().applyMatrix4(m);
        }
        assert.fail('Missing '+mesh.name+' at '+x+','+z);
      });
      const [silk,caps,fret]=bounds;
      assert.ok(caps.containsBox(silk)&&fret.intersectsBox(silk));
      assert.ok(caps.max.y<quayArmY && caps.max.y>quayArmY-.2);
      const ground=world.sampleSurfaceProfile(x,z).surfaceY;
      assert.ok(Math.min(fret.min.y,caps.min.y)-ground>2.1);
    }
  }finally{update(0,0,null);}
});

test('Both banks meet the canal steps, upper landings, planks and skiffs at walking height',()=>{
  const g=world.solidGrounder;
  function at(site,u,v){
    const [x,z]=quayPoint(site,u,v);
    const {surfaceY:y,isWalkWater}=world.sampleSurfaceProfile(x,z);
    assert.equal(isWalkWater,false);
    assert.ok(!g.hitsSolidWall(x,y,z,.42)&&!g.hitsColliderAtChest(x,y,z,.42));
    const floor=g.sampleSolidFloorY(x,z,y,{maxClimbUp:.7,maxDropDown:.7});
    if(floor!=null)assert.ok(Math.abs(y-floor)<.04);
    return y;
  }
  assert.equal(innerLandings.length,14);
  for(const s of innerLandings){
    for(let i=-30;i<=11;i++)at(s,-1.126,i*.1);
    let prev=at(s,-1.1,.943);
    const levels=new Set([prev]);
    for(let i=-10;i<=105;i++){
      const y=at(s,i*.1,.943);
      assert.ok(Math.abs(y-prev)<.171);
      levels.add(y);
      prev=y;
    }
    assert.equal(levels.size,13);
    for(let i=11;i<34;i++)at(s,plankU,i*.1);
  }
});

test('No step of a large plot or a corner house projects into a shipping channel',()=>{
  const clear=(x,z)=>assert.ok(world.groundAt.channelMargin(x,z)>1.6,`House entered channel at ${x}, ${z}`);
  for(const s of [-1,1])for(let j=-6;j<=6;j++){
    const t=j/6;
    for(const site of world.lots.placed)for(const [u,v] of [[s,t],[t,s]]){
      const {x,z}=wardPosition(site,u*19.38,v*17.38);
      clear(x,z);
    }
    for(const site of world.courts.sites)for(const [u,v] of [[s,t],[t,s]]){
      const {x,z}=courtPoint(site,u*9.38,v*9.38);
      clear(x,z);
    }
  }
});

test('Local routes clear the actual plots, entrance steps and double courtyard doors',()=>{
  const {lots,solidGrounder:g}=world;
  const kinds=new Set();
  let open=0,doors=0,people=0,pets=0;
  for(const site of lots.placed){
    if(!site.open)continue;
    kinds.add(site.key);
    open++;
    const check=(x,z,r,interior)=>{
      const {surfaceY:y,isWalkWater}=world.sampleSurfaceProfile(x,z);
      assert.equal(isWalkWater,false);
      if(interior){
        assert.equal(lots.at(x,z),site);
        assert.ok(Math.abs(y-site.floor)<.021);
      }
      assert.ok(!g.hitsSolidWall(x,y,z,r)&&!g.hitsColliderAtChest(x,y,z,r));
      return y;
    };
    if(site.key==='courtyards')for(const sign of [-1,1]){
      doors++;
      for(let j=0;j<=34;j++){
        const {x,z}=wardPosition(site,sign*(19.94-j*.165),GARDEN_ENTRY);
        const y=check(x,z,.46,j>7);
        if(j===4)assert.ok(Math.abs(y-site.y-.14*site.sy)<.017);
      }
    }
    for(const route of yardLife(site).plans){
      const pet=['chicken','cat','dog'].includes(route.kind);
      if(pet)pets++;else people++;
      const p=route.path;
      const segments=route.speed?Math.ceil(p.length/.52):0;
      for(let j=0;j<=segments;j++){
        const t=segments?p.length*j/segments:0;
        check(p.x+p.ux*t,p.z+p.uz*t,pet?.314:.436,true);
      }
    }
  }
  assert.deepEqual([...kinds].sort(),['artisan','commercial','courtyards','marketPlaza','poorQuarter']);
  assert.ok(open>=2200&&doors>=1200&&people>=6500&&pets>=4000);
});

test('汴京徒步导览落在可通行的路面或桥面，井巷入口沿石板路直达井台',()=>{
  const g=world.solidGrounder;
  function path(key,x,z,yaw,len,site){
    for(let i=0;i<=32;i++){
      const a=x+Math.sin(yaw)*len*i/32,b=z-Math.cos(yaw)*len*i/32;
      const {surfaceY:y,isWalkWater,onDryBridgeOrArch}=world.sampleSurfaceProfile(a,b);
      const point=key+' '+[a,y,b];
      assert.ok(!isWalkWater||onDryBridgeOrArch,point);
      assert.ok(!g.hitsSolidWall(a,y,b,.4)&&!g.hitsColliderAtChest(a,y,b,.4),point);
      if(site){
        assert.equal(world.courts.at(a,b),site);
        assert.ok(Math.abs(site.y-y)<.021,point);
      }
    }
  }
  const {x,z,yaw,site}=wellLaneVisit(world.courts.sites);
  assert.ok(z<410&&world.courts.life.workingHours(site,10.23));
  path('well',x,z,yaw,5.19,site);
  const walk=royalWalk();
  walk(x,z,x+Math.sin(yaw)*5.19,z-Math.cos(yaw)*5.19);
  for(const [key,x,z,yaw] of streetVisits){
    path(key,x,z,yaw,1.2);
    const len=({jinshui:25.82,'water-street':25.37,mooring:1.126+plankU,washe:16.2})[key];
    if(len){
      const ex=x+Math.sin(yaw)*len,ez=z-Math.cos(yaw)*len;
      walk(x,z,ex,ez);
      walk(ex,ez,x,z);
    }
  }
});

test('Street-corner homes have two walkable approaches and separate resident and pet routes',()=>{
  const {courts,solidGrounder:g}=world;
  const blocks=world.buildings.filter(b=>b.kind==='bianliang-ward-pocket');
  assert.ok(blocks.length>400);
  assert.equal(courts.sites.length,blocks.length);
  for(const site of courts.sites){
    function foot(point,r=.46){
      const {x,z}=point;
      assert.equal(courts.at(x,z),site);
      const {surfaceY:y,isWalkWater}=world.sampleSurfaceProfile(x,z);
      assert.equal(isWalkWater,false);
      assert.ok(Math.abs(y-site.y)<.021);
      assert.ok(!g.hitsSolidWall(x,y,z,r)&&!g.hitsColliderAtChest(x,y,z,r));
    }
    for(const route of courtLane(site).plans){
      const {x,z,ux,uz,length}=route.path;
      for(let i=0;i<=10;i++)foot({x:x+ux*i*.1*length,z:z+uz*i*.1*length},.369);
    }
    for(let i=0;i<=12;i++){
      foot(courtPoint(site,-8.99+i*.49,2.63));
      foot(courtPoint(site,-2.28,8.97-i*.647));
    }
    const well=courtPoint(site,WELL.x,WELL.z);
    assert.ok(g.hitsColliderAtChest(well.x,site.y,well.z,.28));
  }
});

test('梨园正殿两侧回廊、六席茶桌、四级木阶和两块织毯都贴脚',()=>{
  const walk=royalWalk();
  const go=(a,b,c,d)=>{
    walk(a,b,c,d);
    walk(c,d,a,b);
  };
  for(const dx of [0,-1.45,1.45])go(335+dx,-18.55,335+dx,-42.15);
  for(const s of [-1,1]){
    go(335+s*2.86,-19.71,335+s*2.86,-38.21);
    go(335,-28.583,335+s*24.218,-28.583);
    go(335,-34.324,335+s*22.125,-34.324);
    go(335,-38.5,335+s*11.223,-38.5);
    go(335+s*11.629,-31.05,335+s*11.629,-44.39);
    go(335+s*8.966,-34.542,335+s*8.966,-38.11);
  }
  const y=z=>world.surfaceYAt(335,z-38.5);
  for(const [z,level] of [[9.6,5],[7.79,5.065],[4.142,5.084],[0,5.065],[-1.532,5.701],[-4.231,5.72]]){
    assert.ok(Math.abs(y(z)-level)<.0001,[z,level,y(z)]);
  }
  for(let j=0;j<3;j++){
    for(const t of [.037,.532,.971]){
      const z=-1.446+.354*(j+t),level=5.065+(3-j)*.159;
      assert.ok(Math.abs(y(z)-level)<.001,[z,level,y(z)]);
    }
  }
});

test('教坊司双廊可穿过习乐间、上楼观舞，游人各走一层',()=>{
  const walk=royalWalk();
  for(const s of [-1,1]){
    const x=335+s*49.466,bal=335+s*36.5;
    walk(x,12,x,-6);
    walk(x,-6,x,12,9.12);
    walk(x,-6,bal,-6,9.12);
    walk(bal,-6,x,-6,9.12);
    for(const z of [-21,-6,9]){
      const start=335+s*30,end=335+s*44;
      walk(start,z,end,z);
      walk(end,z,start,z);
    }
    for(const [dx,level] of [[36.84,3.32],[37.37,9.12]]){
      walk(335+s*dx,-27.8,335+s*dx,15.6,level);
      walk(335+s*dx,15.6,335+s*dx,-27.8,level);
    }
    for(const z of [-27,-6,12]){
      assert.ok(Math.abs(world.surfaceYAt(bal,z)-3.32)<.001);
      assert.ok(Math.abs(world.surfaceYAt(bal,z,9.12)-9.12)<.001);
    }
    const crowd=musicVisitors(s,11),sample={};
    assert.equal(crowd.filter(p=>p.court.id==='music-loft').length,4);
    let stops=0;
    for(let j=0;j<540;j++){
      for(const [i,p] of crowd.entries()){
        if(!walkVisit(p,.25,1,sample))stops++;
        const {curX:x,curZ:z}=p,y=p.court.floor();
        assert.ok(Math.abs(world.surfaceYAt(x,z,y)-y)<.001);
        assert.ok(!world.solidGrounder.hitsColliderAtChest(x,y,z,.33),[x,y,z]);
        for(let k=0;k<i;k++){
          const b=crowd[k];
          if(p.court===b.court)assert.ok(Math.hypot(x-b.curX,z-b.curZ)>.76);
        }
      }
    }
    assert.ok(stops>=100);
  }
});

test('教坊司树下茶桌与花池之间能错身，六路观众不穿墙、不挤座',()=>{
  const walk=royalWalk(),g=world.solidGrounder;
  const count=name=>world.palaces.landmarks.filter(p=>p.entry.name===name).length;
  assert.equal(count('music-tea-table'),4);
  assert.equal(count('music-shade-bed'),4);
  assert.equal(count('music-stone-bed'),4);
  assert.equal(count('music-peony-bed'),2);
  assert.ok(world.root.getObjectByName('music-court-paving'));
  for(const a of teaPlaces){
    const {x,y,z}=a;
    for(const s of [-1,1]){
      const u=x+s*1.53;
      walk(u,z-3.38,u,z+3.38);
      walk(u,z+3.38,u,z-3.38);
      assert.ok(g.hitsColliderAtChest(x,y,z+s*dining.space,.247));
    }
    walk(x-1.74,z+2.01,x+1.74,z+2.01);
    walk(x+1.74,z-2.01,x-1.74,z-2.01);
  }
  const guests=pondVisitors(),sample={},watched=new Set();
  assert.equal(guests.length,54);
  for(let i=0;i<520;i++){
    for(const [j,p] of guests.entries()){
      if(!walkVisit(p,.24,1,sample))watched.add(p.court);
      const {curX:x,curZ:z}=p,y=world.surfaceYAt(x,z);
      assert.ok(!g.hitsColliderAtChest(x,y,z,.337)&&!g.hitsSolidWall(x,y,z,.311),[x,y,z]);
      for(let k=0;k<j;k++){
        const q=guests[k];
        assert.ok((x-q.curX)**2+(z-q.curZ)**2>.86**2);
      }
    }
  }
  assert.equal(watched.size,6);
});

test('十二座宅院 · 当街过门、穿堂、楼梯回折、桥面与水下分层',()=>{
  const walk=royalWalk({actors:false});
  const {axis,ascent,base,high,rear,low,landing}=estate;
  const upper=base+high;
  assert.equal(world.palaces.homeBoards.length,12);
  assert.equal(world.stats.livingCrowd.homeGuests,estateVisitors().length);
  const landmarks=world.palaces.landmarks;
  for(const name of ['street-gate','hall','library','landing','garden-bridge','silk-bench']){
    const pieces=landmarks.filter(a=>a.entry.name==='estate-'+name);
    assert.equal(pieces.length,12,name);
    if(name==='hall')assert.equal(new Set(pieces.map(a=>a.entry.geometry)).size,3);
  }
  for(const site of estates){
    const run=(u,v,x,z,h)=>{
      const a=atEstate(site,u,v),b=atEstate(site,x,z);
      walk(a.x,a.z,b.x,b.z,h);
    };
    const book=atEstate(site,axis,rear),stair=axis-ascent;
    const cross=rear+landing+loftFlight.end;
    assert.equal(world.surfaceYAt(book.x,book.z,upper),upper);
    assert.ok(Math.abs(world.surfaceYAt(book.x,book.z)-(base+low))<.013);
    run(axis,33,axis,-23);
    run(axis,-23,axis,32.5);
    run(-34.583,20.578,31.397,20.578);
    run(stair,cross+1.023,stair,rear);
    run(stair,rear,stair,cross+1.021,upper);
    run(stair,rear,axis,rear,upper);
    run(axis,rear,stair,rear,upper);
    run(stair,rear+.675,stair,-25.057);
    run(-3,estate.water,39.812,estate.water);
    run(39.812,estate.water,-3,estate.water);
    const {x,z,water}=site.pond;
    assert.ok(Math.abs(world.surfaceYAt(x,z)-groundY-site.arch)<.001);
    assert.equal(world.isWalkWaterAt(x,z),false);
    assert.equal(world.isWalkWaterAt(x,z+3.721),true);
    assert.ok(Math.abs(world.walkWaterYAt(x,z+3.721)-water)<.003);
    assert.ok(!world.waterGuard.isOnForbiddenWater(x,z,.35));
  }
});

test('宅院五路访客 · 过门先让行，登楼不陷地面，园桥不落水',()=>{
  const visitors=estateVisitors(),ground=world.solidGrounder,sample={},seen=new Set();
  let pauses=0;
  for(const site of estates){
    const group=visitors.filter(q=>q.court.site===site);
    for(let f=0;f<762;f++){
      for(const [i,q] of group.entries()){
        const pace=walkVisit(q,.171,1,sample);
        if(!pace){
          seen.add(q.court);
          if(q.court.id==='arrival'&&Math.abs(q.curX-site.x-site.sign*estate.axis)<2.42)pauses++;
        }
        const {curX:x,curZ:z}=q,y=q.court.floor?.(x,z)??world.surfaceYAt(x,z);
        assert.ok(Math.abs((q.curY??y)-y)<.171&&y>=2.59,[x,y,z]);
        q.curY=y;
        if(f%3===0){
          assert.ok(!ground.hitsColliderAtChest(x,y,z,.339)&&!ground.hitsSolidWall(x,y,z,.327),[x,y,z]);
          assert.ok(!ground.findSlabSwallowingFeet(x,y,z),[x,y,z]);
        }
        for(let k=0;k<i;k++){
          const b=group[k];
          assert.ok((x-b.curX)**2+(y-b.curY)**2+(z-b.curZ)**2>.716**2,
            [site.label,q.court.id,b.court.id,x,y,z]);
        }
      }
    }
  }
  assert.ok(pauses>0);
  assert.equal(seen.size,estates.length*5);
});

test('汴京三楼 · 前街、月洞门与外巷连通，二楼按脚下高度分层，行客上下楼不陷入台面',()=>{
  const walk=royalWalk({actors:false}),ground=world.solidGrounder;
  const people=riverVisitors(),sample={},waited=new Set();
  assert.equal(world.panFair.stalls.length,8);
  const upper=riverHall.base+riverHall.high;
  for(const p of houses){
    const guests=people.filter(g=>g.court.site===p);
    assert.equal(guests.length,p.id==='pan'?41:37);
    const run=(u,v,x,z,height)=>{
      const a=atHouse(p,u,v),b=atHouse(p,x,z);
      walk(a.x,a.z,b.x,b.z,height);
    };
    const axis=riverHall.axis;
    const centre=atHouse(p,0,axis);
    assert.ok(Math.abs(world.surfaceYAt(centre.x,centre.z)-3.365)<.02);
    assert.equal(world.surfaceYAt(centre.x,centre.z,upper),upper);
    run(0,p.gate+2,0,-19.227);
    for(const s of [-1,1]){
      run(s*23.347,-17.093,s*23.347,16.719);
      run(s*riverHall.flightX,10.378,s*riverHall.flightX,axis);
      run(s*riverHall.flightX,axis,s*riverHall.flightX,10.378,upper);
      run(s*20.45,axis,-s*20.45,axis,upper);
      if(p.id!=='pan')run(s*12.345,30.367,s*12.345,7.859);
    }
    for(let j=0;j<504;j++){
      for(const [i,q] of guests.entries()){
        if(!walkVisit(q,.192,1,sample))waited.add(q.court);
        const {curX:x,curZ:z}=q,y=q.court.floor?.(x,z)??world.surfaceYAt(x,z);
        assert.ok(Math.abs((q.curY??y)-y)<.17&&y>=2.59&&y<=upper+.012,[x,y,z]);
        q.curY=y;
        assert.ok(!ground.hitsColliderAtChest(x,y,z,.339)&&!ground.hitsSolidWall(x,y,z,.327),[x,y,z]);
        for(let k=0;k<i;k++){
          const b=guests[k];
          assert.ok((x-b.curX)**2+(y-b.curY)**2+(z-b.curZ)**2>.941**2);
        }
      }
    }
  }
  assert.equal(waited.size,21);
});

test('瓦子三院 · 前后场双梯和茶廊可走，十八路访客让出正门与坐席',()=>{
  const g=world.solidGrounder,walk=royalWalk({actors:false});
  const count=name=>world.palaces.landmarks.filter(p=>p.entry.name===name).length;
  assert.equal(count('washe-stage'),3);
  assert.equal(count('washe-gallery'),6);
  assert.equal(count('washe-tea-table'),24);
  const people=playhouseVisitors(),sample={},waited=new Set();
  for(const site of playhouses){
    const {x,z}=site;
    const guests=people.filter(p=>p.court.site===site);
    assert.equal(guests.length,32);
    walk(x,z+31,x,z-3.426);
    walk(x-29,z+2.21,x+29,z+2.21);
    for(const s of [-1,1]){
      const side=x+s*5.782;
      walk(side,z-.817,side,z-13.61);
      walk(side,z-13.61,side,z-.817);
      walk(x-s*8,z-5.571,x+s*8,z-5.571);
      assert.ok(world.colliders.some(c=>c.tag==='palace-washe-bench'&&insideCollider([x+s*4.56,2.973,z+.721],c,.026)));
    }
    for(let k=0;k<241;k++){
      for(const [i,p] of guests.entries()){
        if(!walkVisit(p,.201,1,sample))waited.add(p.court);
        const {curX:u,curZ:v}=p,y=world.surfaceYAt(u,v);
        assert.ok(y>2.69&&y<2.79&&!g.hitsColliderAtChest(u,y,v,.338)&&!g.hitsSolidWall(u,y,v,.323),[u,y,v]);
        for(let j=0;j<i;j++){
          const q=guests[j];
          assert.ok((q.curX-u)**2+(q.curZ-v)**2>1);
        }
      }
    }
  }
  assert.equal(waited.size,18);
  assert.ok(g.hitsColliderAtChest(-315,3.846,1262.869,.187));
});

test('教坊司莲池的两座桥、毯面、石阶与丹陛相接，护栏和柱脚能挡人',()=>{
  const floor=(x,z,y)=>{
    const sy=world.surfaceYAt(x,z);
    assert.ok(Math.abs(sy-y)<.001,`(${x}, ${z}) 地面 ${sy}，预期 ${y}`);
  };
  for(const dir of [-1,1]){
    const z=d=>-4+dir*d;
    floor(335,z(4.72),3.965);
    floor(335,z(5.09),3.954);
    floor(335,z(7.55),3.94);
    for(const x of [333.38,335,336.62]){
      for(let j=0;j<=40;j++){
        floor(x,z(8.153+5.967*j/40),3.94-1.08*j/40);
      }
      floor(x,z(14.85),2.86);
    }
    for(const side of [-1,1])for(let n=0;n<5;n++){
      const t=(n+.5)/5;
      assert.ok(world.colliders.some(c=>c.tag==='stage-handrail'&&insideCollider(
        [335+side*2.54,4.74-1.08*t,z(8.153+5.967*t)],c,.01)));
    }
  }
  assert.equal(world.colliders.filter(b=>b.tag==='stage-column').length,8);
  floor(345.83,10.53,2.74);
  for(let i=0;i<14;i++){
    for(const t of [.19,.57,.916]){
      const z=-26.1+5.2*(i+t)/14;
      for(const x of [333.51,335,336.49])floor(x,z,5-2.14*(i+t)/14);
      for(const x of [332.8,337.2])floor(x,z,5-2.14*(i+.5)/14);
    }
  }
  floor(335,-28.9,5);
});

test('孟凡人考古版北宋东京开封府（2.80km×3.04km 外城 / 1.64km×1.48km 内城 / 570m×690m 宋色宫城）形制、连通水系与零悬空审计', () => {
  assert.ok(world.stats.wardBlockCount >= 1800, `里坊区块数量偏少：${world.stats.wardBlockCount}`);
  assert.ok(world.stats.urbanHouseCount >= 18000, `等效宋式建筑数偏少：${world.stats.urbanHouseCount}`);
  assert.ok(world.stats.colliderCount >= 2000, `汴梁碰撞盒数量偏少：${world.stats.colliderCount}`);
  assert.ok(world.stats.mergedMeshes > 0 && world.stats.mergedMeshes <= 280, `静态地标 2×2 象限合批数异常：${world.stats.mergedMeshes}`);
  assert.ok(world.stats.instancedDrawCalls > 0 && world.stats.instancedDrawCalls <= 720, `里坊 2×2 象限实例化批次异常：${world.stats.instancedDrawCalls}`);
  assert.ok(world.stats.atmosphereFX?.reeds >= 850, `水岸芦苇菖蒲带数量不足：${world.stats.atmosphereFX?.reeds}`);
  assert.ok(world.stats.atmosphereFX?.riverLanterns >= 200, `东京夜市河灯数量不足：${world.stats.atmosphereFX?.riverLanterns}`);
  assert.ok(world.stats.atmosphereFX?.smokePuffs >= 120, `市井炊烟与古刹青烟粒子不足：${world.stats.atmosphereFX?.smokePuffs}`);
  assert.ok(world.stats.atmosphereFX?.towPullers >= 12, `汴河纤夫拉纤队人数不足：${world.stats.atmosphereFX?.towPullers}`);
  assert.equal(BIANLIANG_CODEX_SITES.length, 20, '舆图地标含原有十七处与城外三园');
  const sites=new Set(BIANLIANG_CODEX_SITES.map(s=>s.id));
  assert.equal(sites.size,20);
  for(const id of ['yujin','yichun','ruisheng'])assert.ok(sites.has(id));
  assert.ok(BIANLIANG_CODEX_SITES.some(s => s.id === 'jiaofangsi'), '舆图图鉴应包含大宋教坊司');
  assert.ok(world.stats.jiaofangsi?.dancers >= 4 && world.stats.jiaofangsi?.musicians >= 4, '大宋教坊司应配齐霓裳露台舞姬与四部乐工');
  assert.ok(world.surfaceYAt(335, -4) >= 3.8, `教坊司霓裳露台应可登台漫步，实际高度=${world.surfaceYAt(335, -4)}`);
  assert.ok(world.imperialProcession?.group && world.imperialProcession?.state, '御街应装配随机大宋官家与皇后圣驾卤簿出巡仪仗');
  assert.ok(world.imperialProcession.animatedWalkerCount >= 30, `圣驾出巡所有仪仗禁军、轿夫、乐工与侍从必须拥有独立髋/肩关节摆腿动画，实际 ${world.imperialProcession.animatedWalkerCount}`);
  assert.ok(world.imperialProcession.cordonCount >= 40, `圣驾出巡时御街与州桥两厢必须布设夹道清道戒严维序禁军，实际 ${world.imperialProcession.cordonCount}`);
  assert.equal(scene.getObjectByName('bianliang-return-portal'), undefined, '城建模型不再附带第二套返程阵');
  world.update(0.05, 0.5, 0.0, new THREE.Vector3(0, 15, 530));
  const zBefore = world.imperialProcession.state.z;
  for (let k = 0; k < 20; k++) world.update(0.1, 1.0 + k * 0.1, 0.0, new THREE.Vector3(0, 15, 530));
  assert.ok(Math.abs(world.imperialProcession.state.z - zBefore) > 2.0, '白昼圣驾卤簿应沿中央御道平稳巡幸行进');
  assert.ok(new BianliangAudioSystem(), 'BianliangAudioSystem 应在 Node 环境下安全构造');
  assert.ok(world.stats.lotusCount >= 1200, `莲荷御沟与皇家湖塘荷叶荷花数量偏少：${world.stats.lotusCount}`);
  assert.ok(world.boats.length >= 80, `四河贯都（汴/蔡/五丈/金水）与金明池演武战船数量不足：${world.boats.length}`);
  assert.ok(world.stats.livingCrowd.totalPeople >= 5000, `全城行人/住客/禁军/百官数量偏少：${world.stats.livingCrowd.totalPeople}`);
  assert.ok(world.stats.livingCrowd.vehicles >= 160, `车马交通数量偏少：${world.stats.livingCrowd.vehicles}`);
  assert.ok(world.stats.livingCrowd.birds >= 180, `瑞鹤与江鸥数量偏少：${world.stats.livingCrowd.birds}`);
  assert.ok(world.stats.livingCrowd.animals >= 900, `汴京动物生态数量偏少：${world.stats.livingCrowd.animals}`);

  // 1) 考古核心纠偏 + 四河贯都 + 有机曲岸湖泊 + 城内小河 + 五大阶层里坊验证：
  //    - 宫城北门「拱辰门 (0, -540)」100% 平坦干爽，绝不与艮岳山体叠合！
  //    - 东北「艮岳万岁山 (+360, -650)」真实位于宫城东北（x > +230）！
  //    - 西郊「金明池 (-1710, +385)」自然有机曲岸（绝非矩形！）且与北侧汴河零重叠！
  //    - 四河贯都（汴河、蔡河、金水河、五丈河）全部自然延伸出外城护龙河直通天际！
  assert.ok(Math.abs(world.groundAt(0, -540) - BIANLIANG_SPEC.palaceGroundY) < 0.2, `拱辰门 (0,-540) 必须平坦无山叠压，实际 y=${world.groundAt(0, -540)}`);
  assert.ok(Math.abs(world.groundAt(0, -510) - BIANLIANG_SPEC.palaceGroundY) < 0.2, `拱辰门内广场应平坦，实际 y=${world.groundAt(0, -510)}`);
  assert.ok(world.groundAt(360, -650) > 25.0, `东北艮岳万岁山 (+360,-650) 应高耸起峰，实际 y=${world.groundAt(360, -650)}`);
  assert.equal(world.groundAt.isInJinmingLake(-1600, 385), true, '新郑门外道北有机曲岸金明池应存在');
  assert.equal(world.groundAt.isInJinmingLake(-1858, 293), false, '金明池西北包络角必须为陆地（严禁矩形池塘）');
  assert.equal(world.groundAt.isInJinmingLake(-1562, 477), false, '金明池东南包络角必须为陆地（严禁矩形池塘）');
  assert.equal(world.groundAt.isInJinmingLake(-1710, world.groundAt.bianRiverCenterZ(-1710)), false, '汴河西段不得与金明池叠压');
  assert.equal(world.groundAt.isInQionglinLake(-1600, 700), true, '新郑门外道南琼林苑池应存在');
  assert.equal(world.groundAt.isInGenyueLakes(268, -596), true, '艮岳大方沼应存在');
  assert.equal(world.groundAt.isInYanfuLake(-175, -648), true, '延福宫明池应存在');
  assert.equal(world.groundAt.isInIronPagodaLake(755, -1040), true, '开宝寺铁塔碧波荷湾应存在');
  assert.ok(world.groundAt.bianRiverCenterZ(-1400) < world.groundAt.bianRiverCenterZ(0) && world.groundAt.bianRiverCenterZ(0) < world.groundAt.bianRiverCenterZ(1400), '汴河应真实自西北向东南斜贯全城');

  // 四大干河全线贯通城外天际 + 城内三条小河流 + 皇宫内金水河验证
  assert.equal(world.groundAt.isWater(-2200, world.groundAt.bianRiverCenterZ(-2200)), true, '汴河西段应流出外城通往西北天际');
  assert.equal(world.groundAt.isWater(2200, world.groundAt.bianRiverCenterZ(2200)), true, '汴河东段应流出外城通往东南天际');
  assert.equal(world.groundAt.isWater(-820, 1940), true, '蔡河西南支（四里桥段）应流出外城通往西南天际');
  assert.equal(world.groundAt.isWater(820, 1940), true, '蔡河东南支应流出外城通往东南天际');
  assert.equal(world.groundAt.isWater(-2200, -1500), true, '五丈河西段应流出外城通往西北天际');
  assert.equal(world.groundAt.isWater(2200, -670), true, '五丈河东段应流出外城通往东北天际');
  assert.equal(world.groundAt.isWater(-2200, -1160), true, '金水河西段应流出外城通往西北天际');
  assert.equal(world.groundAt.isInUrbanCreek(530, 120), true, '东城青楼花柳水巷小河应存在');
  assert.equal(world.groundAt.isInUrbanCreek(-560, 180), true, '西市染坊手工业小河应存在');
  assert.equal(world.groundAt.isInUrbanCreek(-200, 985), true, '南城闾巷小河应存在');
  assert.equal(world.groundAt.isInPalaceCanal(60, 112), true, '皇宫前廷内金水河御溪应存在');

  // 五大社会阶层住宅与商业市井里坊原型齐备验证
  const wardKinds = new Set();
  scene.traverse(obj => {
    if (obj.isInstancedMesh && obj.name?.startsWith('bianliang-ward-inst-')) {
      wardKinds.add(obj.name.split('-')[3]);
    }
  });
  for (const kind of ['officialMansion', 'richEstate', 'commercial', 'courtyards', 'poorQuarter', 'artisan', 'marketPlaza']) {
    assert.ok(wardKinds.has(kind), `缺少汴京里坊阶层类型：${kind}`);
  }

  // 2) 城门昼启夜闭、四正门长方直门两重瓮城 + 八门半圆屈曲瓮城 + 东水门拐子城 + 宫门不全部敞开！
  assert.ok(world.gateControllers.length >= 34, `全城旱门与水门总数应 >= 34，实际 ${world.gateControllers.length}`);
  const {plans,signs,group}=world.entrances;
  assert.equal(plans.length,world.gateControllers.length);
  const outer=plans.filter(p=>p.outer);
  assert.equal(outer.length,4);
  assert.equal(signs.length,(plans.length+outer.length)*2);
  assert.equal(new Set(plans.map(p=>p.label)).size,plans.length);
  assert.equal(plans.find(p=>p.id==='zhuque').label,'朱雀門');
  assert.equal(plans.find(p=>p.id==='xuande').label,'宣德門');
  assert.equal(plans.find(p=>p.id==='nanxun').label,'南薰門');
  for(const p of plans){
    const gate=world.gateControllers.find(g=>g.id===p.id);
    const tower=group.children.find(c=>c.userData.gateId===p.id);
    assert.ok(p.label&&tower&&gate);
    assert.ok(p.signHeight>1,'plaque too low '+p.id);
    const boards=signs.filter(x=>x.id===p.id&&Math.hypot(x.x-p.x,x.z-p.z)<14);
    assert.equal(boards.length,2);
    for(const s of boards){
      const a=s.x-p.x,b=s.z-p.z;
      assert.ok(Math.abs(a*Math.cos(s.yaw)-b*Math.sin(s.yaw))<1e-5);
      assert.ok(a*Math.sin(s.yaw)+b*Math.cos(s.yaw)>p.gateD*.489);
      assert.ok(s.y-.5*s.height>gate.archClearTop+.35);
      assert.ok(s.y+.5*s.height<p.y-.54);
    }
    assert.ok(Math.cos(boards[0].yaw-boards[1].yaw)<-.99);
    const [near,far]=tower.children;
    assert.ok(near.geometry.index.count>far.geometry.index.count*5);
    assert.ok(near.geometry.boundingBox.max.y<(p.tall?p.major?17.888:16.47:10.42));
    assert.ok(Math.abs(near.geometry.boundingBox.max.y-far.geometry.boundingBox.max.y)<.4);
  }
  const rectBarbicans = world.gateControllers.filter(g => g.barbicanStyle === 'rect');
  const semiBarbicans = world.gateControllers.filter(g => g.barbicanStyle === 'semi');
  const guaiziGate = world.gateControllers.find(g => g.barbicanStyle === 'guaizi');
  assert.equal(rectBarbicans.length, 4, `四大御路正门应建 4 座长方形直门两重瓮城，实际 ${rectBarbicans.length}`);
  assert.equal(semiBarbicans.length, 8, `其余 8 座外城旱门应建 8 座半圆形屈曲开门瓮城，实际 ${semiBarbicans.length}`);
  assert.ok(guaiziGate && guaiziGate.id === 'bianeast-outer-water', '汴河东水门应建拐子城');

  world.update(0.05, 1.0, 0.0); // 白昼
  const dayOpenFull = world.gateControllers.filter(g => !g.isWaterGate && g.currentOpen >= 0.85);
  const dayHalfOpen = world.gateControllers.filter(g => !g.isWaterGate && g.currentOpen > 0.05 && g.currentOpen < 0.85);
  const dayClosed = world.gateControllers.filter(g => !g.isWaterGate && g.currentOpen <= 0.05);
  assert.ok(dayOpenFull.length >= 8 && dayHalfOpen.length >= 6 && dayClosed.length >= 4, `白昼城门应呈开启/半启/常闭真实梯度（open=${dayOpenFull.length}, half=${dayHalfOpen.length}, closed=${dayClosed.length}）`);
  const gongchen = world.gateControllers.find(g => g.id === 'gongchen');
  const xuande = world.gateControllers.find(g => g.id === 'xuande');
  const zhuque = world.gateControllers.find(g => g.id === 'zhuque');
  assert.ok(gongchen && gongchen.currentOpen === 0, '拱辰门（皇宫北门）白昼应关闭严守');
  assert.ok(xuande && xuande.doorPairs.length === 5, `宣德门应真实「列五门」（5对朱漆金钉巨扉），实际 ${xuande?.doorPairs?.length}`);

  world.update(0.05, 2.0, 1.0); // 暮鼓闭门（入夜）
  assert.equal(xuande.currentOpen, 0, '入夜宣德门主门必须关闭');
  assert.equal(xuande.currentSideOpen, 0, '入夜宣德门侧门必须关闭');
  assert.equal(zhuque.currentOpen, 0, '入夜朱雀门中央御道门必须关闭');
  assert.ok(zhuque.currentSideOpen >= 0.7, '入夜朱雀门东西夜市侧门应保持微启通行');
  const openPalaceAtNight = world.gateControllers.filter(g => g.isPalace && !g.isWaterGate && (g.currentOpen > 0.01 || g.currentSideOpen > 0.01));
  assert.equal(openPalaceAtNight.length, 0, `入夜后所有宫门必须全部闭合，发现未闭宫门：${openPalaceAtNight.map(g => g.id)}`);

  // 3) 零悬空接地审计
  assert.ok(Array.isArray(world.groundChecks) && world.groundChecks.length >= 30, '缺少接地校验点');
  for (const gc of world.groundChecks) {
    const meshY = world.groundAt.meshGroundAt(gc.x, gc.z);
    assert.ok(gc.baseY <= meshY + 0.35, `检测到悬空 [${gc.name}] at (${gc.x.toFixed(1)}, ${gc.z.toFixed(1)}): baseY=${gc.baseY.toFixed(2)} > meshY=${meshY.toFixed(2)}`);
  }

  // 4) 严禁平民入宫 + 三重城墙与全城门重兵把守验证
  const civilianRoles = new Set([
    'bianliang-sculpted-crowd-scholar', 'bianliang-sculpted-crowd-lady', 'bianliang-sculpted-crowd-parasolLady',
    'bianliang-sculpted-crowd-merchant', 'bianliang-sculpted-crowd-townsfolk', 'bianliang-sculpted-crowd-porter',
    'bianliang-sculpted-crowd-hawker', 'bianliang-sculpted-crowd-child',
  ]);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  let civiliansInPalace = 0;
  let guardsOnWalls = 0;
  let guardsGround = 0;
  scene.traverse(obj => {
    if (!obj.isInstancedMesh || !obj.name?.startsWith('bianliang-sculpted-crowd-')) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m);
      p.setFromMatrixPosition(m);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z), `发现 NaN 人物坐标: ${obj.name}`);
      if (civilianRoles.has(obj.name) && p.x >= BIANLIANG_SPEC.palaceMinX && p.x <= BIANLIANG_SPEC.palaceMaxX && p.z >= BIANLIANG_SPEC.palaceMinZ && p.z <= BIANLIANG_SPEC.palaceMaxZ) {
        civiliansInPalace++;
      }
      if (obj.name.endsWith('imperialGuard') || obj.name.endsWith('citySoldier')) {
        if (p.y > 14.0) guardsOnWalls++;
        else guardsGround++;
      }
    }
  });
  assert.equal(civiliansInPalace, 0, `宫城内不得出现平民，实际 ${civiliansInPalace}`);
  assert.ok(guardsOnWalls >= 300, `三重城墙站岗巡逻甲士不足：${guardsOnWalls}`);
  assert.ok(guardsGround >= 240, `29座城门地面把守卫兵与巡城甲士不足：${guardsGround}`);

  // 5) 四水贯都单一连通水系铁律（10m 地形网格覆盖外城护龙河 + 西郊金明池/琼林苑 + 宫苑三池）
  const WSTEP = 10;
  const WMIN = -1900, WMAX = 1660;
  const WN = Math.floor((WMAX - WMIN) / WSTEP) + 1;
  const wGrid = new Uint8Array(WN * WN);
  for (let iz = 0; iz < WN; iz++) {
    const wz = WMIN + iz * WSTEP;
    for (let ix = 0; ix < WN; ix++) {
      if (world.groundAt.meshGroundAt(WMIN + ix * WSTEP, wz) < -0.05) wGrid[iz * WN + ix] = 1;
    }
  }
  const wVis = new Uint8Array(WN * WN);
  let waterComps = 0;
  for (let i = 0; i < wGrid.length; i++) {
    if (!wGrid[i] || wVis[i]) continue;
    waterComps++;
    const stack = [i];
    wVis[i] = 1;
    while (stack.length) {
      const cur = stack.pop();
      const cx = cur % WN, cz = (cur - cx) / WN;
      if (cx > 0 && wGrid[cur - 1] && !wVis[cur - 1]) { wVis[cur - 1] = 1; stack.push(cur - 1); }
      if (cx + 1 < WN && wGrid[cur + 1] && !wVis[cur + 1]) { wVis[cur + 1] = 1; stack.push(cur + 1); }
      if (cz > 0 && wGrid[cur - WN] && !wVis[cur - WN]) { wVis[cur - WN] = 1; stack.push(cur - WN); }
      if (cz + 1 < WN && wGrid[cur + WN] && !wVis[cur + WN]) { wVis[cur + WN] = 1; stack.push(cur + WN); }
    }
  }
  assert.equal(waterComps, 1, `全城四水贯都与园林湖沼应贯通为单一连通水系，实际断为 ${waterComps} 块`);

  // 6) 零平路压水、零水上树
  for (const r of world.roads) {
    const [p0, p1] = r.samples;
    const len = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    const steps = Math.max(4, Math.ceil(len / 8));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const rx = p0[0] + (p1[0] - p0[0]) * t;
      const rz = p0[2] + (p1[2] - p0[2]) * t;
      assert.equal(world.groundAt.isWater(rx, rz, 0), false, `平路压水穿模：(${rx.toFixed(1)}, ${rz.toFixed(1)})`);
    }
  }
  let treesInWater = 0;
  scene.traverse(obj => {
    if (!obj.isInstancedMesh || !obj.name.startsWith('bianliang-ward-inst-tree')) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m); p.setFromMatrixPosition(m);
      if (world.groundAt.isWater(p.x, p.z, 0) || world.groundAt.meshGroundAt(p.x, p.z) < 0.5) treesInWater++;
    }
  });
  assert.equal(treesInWater, 0, `检测到 ${treesInWater} 棵水上浮空树`);
});

test('汴梁人车昼夜双态零涉水/零走双御沟/零互撞穿模/入夜零穿闭门审计', () => {
  const waterGuard = createBianliangWaterGuard(world.groundAt);
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();

  let ditchOrWaterPeople = 0;
  let ditchOrWaterVehicles = 0;
  let vehicleOverlaps = 0;
  let vehiclePedOverlaps = 0;
  let closedGateViolations = 0;
  const sampleLog = [];

  // 先连续演进白昼 18 帧，再切换入夜（暮鼓闭门）演进 18 帧！
  for (let step = 0; step < 36; step++) {
    const nf = step >= 18 ? 1.0 : 0.0;
    world.update(0.1, 3.0 + step * 0.1, nf);
    if (step % 6 !== 3) continue;

    const vehicles = [];
    const groundPeople = [];

    const checkClosedGate = (x, z, label) => {
      if (nf < 0.9) return;
      for (const gc of world.gateControllers) {
        if (gc.isWaterGate || (gc.currentOpen >= 0.30 && gc.currentSideOpen >= 0.30)) continue;
        const along = gc.alongX ? (z - gc.gz) : (x - gc.gx);
        const across = gc.alongX ? Math.abs(x - gc.gx) : Math.abs(z - gc.gz);
        if (Math.abs(along) < 3.2 && across < gc.clearHalf - 0.5) {
          if (gc.id === 'zhuque' && gc.currentSideOpen >= 0.45 && across >= 13.8) continue;
          closedGateViolations++;
          if (sampleLog.length < 8) sampleLog.push(`closed-gate ${gc.id} ${label}(${x.toFixed(1)},${z.toFixed(1)})`);
        }
      }
    };

    scene.traverse(obj => {
      if (!obj.isInstancedMesh) return;
      if (obj.name === 'bianliang-sculpted-carriages' || obj.name === 'bianliang-sculpted-riders' || obj.name === 'bianliang-fauna-donkey') {
        const radius = obj.name === 'bianliang-sculpted-carriages' ? 1.65 : 0.85;
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, m); p.setFromMatrixPosition(m);
          if (waterGuard.isOnForbiddenWater(p.x, p.z, 0.25)) {
            ditchOrWaterVehicles++;
            if (sampleLog.length < 6) sampleLog.push(`veh-water ${obj.name} (${p.x.toFixed(1)},${p.z.toFixed(1)})`);
          }
          checkClosedGate(p.x, p.z, obj.name);
          vehicles.push({ name: obj.name, x: p.x, z: p.z, r: radius });
        }
      } else if (obj.name.startsWith('bianliang-sculpted-crowd-')) {
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, m); p.setFromMatrixPosition(m);
          if (p.y > 12.0) continue;
          if (waterGuard.isOnForbiddenWater(p.x, p.z, 0.20)) {
            ditchOrWaterPeople++;
            if (sampleLog.length < 6) sampleLog.push(`ped-water ${obj.name} (${p.x.toFixed(1)},${p.z.toFixed(1)})`);
          }
          checkClosedGate(p.x, p.z, obj.name);
          groundPeople.push({ name: obj.name, x: p.x, z: p.z });
        }
      }
    });

    for (let i = 0; i < vehicles.length; i++) {
      const a = vehicles[i];
      for (let j = i + 1; j < vehicles.length; j++) {
        const b = vehicles[j];
        const minD = a.r + b.r;
        const dx = a.x - b.x, dz = a.z - b.z;
        if (dx * dx + dz * dz < minD * minD) {
          vehicleOverlaps++;
          if (sampleLog.length < 8) sampleLog.push(`veh-overlap ${a.name}(${a.x.toFixed(1)},${a.z.toFixed(1)}) vs ${b.name}(${b.x.toFixed(1)},${b.z.toFixed(1)})`);
        }
      }
    }
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const safeR = v.r + 0.45, safeR2 = safeR * safeR;
      for (let j = 0; j < groundPeople.length; j++) {
        const gp = groundPeople[j];
        const dx = gp.x - v.x, dz = gp.z - v.z;
        if (Math.abs(dx) > safeR || Math.abs(dz) > safeR) continue;
        if (dx * dx + dz * dz < safeR2) {
          vehiclePedOverlaps++;
          if (sampleLog.length < 10) sampleLog.push(`veh-ped ${v.name}(${v.x.toFixed(1)},${v.z.toFixed(1)}) vs ${gp.name}(${gp.x.toFixed(1)},${gp.z.toFixed(1)})`);
        }
      }
    }
  }

  assert.equal(ditchOrWaterPeople, 0, `检测到行人涉水或走双御沟：${ditchOrWaterPeople} 次 (${sampleLog.join('; ')})`);
  assert.equal(ditchOrWaterVehicles, 0, `检测到车马/毛驴涉水或走双御沟：${ditchOrWaterVehicles} 次 (${sampleLog.join('; ')})`);
  assert.equal(vehicleOverlaps, 0, `检测到车马/毛驴相互穿模：${vehicleOverlaps} 次 (${sampleLog.join('; ')})`);
  assert.equal(vehiclePedOverlaps, 0, `检测到行人被车马穿模撞穿：${vehiclePedOverlaps} 次 (${sampleLog.join('; ')})`);
  assert.equal(closedGateViolations, 0, `检测到入夜后行人或车马穿行已闭合城门：${closedGateViolations} 次 (${sampleLog.join('; ')})`);
});

test('汴梁车马与行人长时运行零路口死锁审计（含镜头切换与跨 9 秒绿波周期验证）', () => {
  const camZhou = new THREE.Vector3(0, 22, 460);
  for (let i = 0; i < 600; i++) world.update(0.1, 20.0 + i * 0.1, 0.0, camZhou);
  const camFanlou = new THREE.Vector3(335, 24, -62);
  world.update(0.05, 80.5, 0.0, camFanlou);

  const capturePos = () => {
    const out = {};
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    scene.traverse(obj => {
      if (!obj.isInstancedMesh) return;
      if (obj.name === 'bianliang-sculpted-carriages' || obj.name === 'bianliang-sculpted-riders' || obj.name === 'bianliang-fauna-donkey') {
        const list = [];
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, mat);
          pos.setFromMatrixPosition(mat);
          list.push([pos.x, pos.z]);
        }
        out[obj.name] = list;
      }
    });
    return out;
  };

  const p0 = capturePos();
  for (let i = 0; i < 120; i++) world.update(0.1, 81.0 + i * 0.1, 0.0, camFanlou);
  const p1 = capturePos();

  for (const key of ['bianliang-sculpted-carriages', 'bianliang-sculpted-riders', 'bianliang-fauna-donkey']) {
    const a = p0[key], b = p1[key];
    let moved = 0;
    for (let i = 0; i < a.length; i++) {
      if (Math.hypot(b[i][0] - a[i][0], b[i][1] - a[i][1]) > 0.25) moved++;
    }
    const ratio = moved / Math.max(1, a.length);
    assert.ok(ratio >= 0.94, `${key} 长时运行后出现死锁：仅 ${moved}/${a.length} (${(ratio * 100).toFixed(1)}%) 在畅行`);
  }
});

test('开合门扇、侧门、水闸和瓮城外门在同一份行走网格内随模型更新',()=>{
  const sim=new Simulation(world.colliders),point=new THREE.Vector3();
  const check=(x,y,z,tag)=>{
    const cell=sim.boxCellSize;
    const bucket=sim.boxGrid.get(Math.floor(x/cell)+','+Math.floor(z/cell));
    return bucket?.some(b=>b.tag===tag&&insideCollider([x,y,z],b,.015))??false;
  };
  let count=0,high=0;
  for(const gate of world.gateControllers){
    const open=gate.currentOpen,side=gate.currentSideOpen;
    try{
      for(const f of [0,.35,.65,1]){
        gate.applyOpen(f,f);
        for(const pair of gate.doorPairs){
          const {leftPivot,rightPivot,leafW}=pair;
          for(const pivot of [leftPivot,rightPivot]){
            const s=pivot===leftPivot?1:-1;
            for(const t of [.21,.51,.933]){
              point.set(s*t*leafW,.931,0);
              pivot.localToWorld(point);
              const {x,y,z}=point;
              assert.ok(check(x,y,z,'gate-leaf'),gate.id+' '+f+' '+[x,y,z]);
              assert.ok(world.isBlockedDynamic(x,z,y-.926,.174));
              count++;
            }
          }
          if(f===1){
            point.set(leftPivot.position.x+leafW,4.56,leftPivot.position.z);
            leftPivot.parent.localToWorld(point);
            assert.ok(!check(point.x,point.y,point.z,'gate-leaf'));
          }
        }
        if(gate.waterGrille){
          point.set(0,1.34,0);
          gate.waterGrille.localToWorld(point);
          assert.ok(check(point.x,point.y,point.z,'water-gate'));
          assert.ok(!check(point.x,point.y-2,point.z,'water-gate'));
          high++;
        }
      }
      if(!gate.doorPairs.length)continue;
      const {leftPivot:p,leafW}=gate.doorPairs[0];
      point.set(.718*leafW,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),p.rotation.y*.5).add(p.position);
      p.parent.localToWorld(point);
      gate.applyOpen(0,0,point);
      assert.equal(gate.currentOpen,1,'wait for hero at '+gate.id);
      gate.applyOpen(0,0);
      assert.equal(gate.currentOpen,0);
    }finally{
      gate.applyOpen(open,side);
    }
  }
  assert.ok(count>=1032&&high>=48);
});

test('三重城墙（外城 ±1400/±1520、内城 ±820/±740、宫城 -340..230/-540..150）130m/s 100% 防穿墙且宣德门/桥梁畅通', () => {
  const sim = new Simulation(world.colliders);
  sim.setOverdriveUnlocked(true);

  const wallProbes = [
    { name: '外城南墙 (Z=+1520)', start: [-320, 9.0, 1565], yaw: 0, axis: 2, limit: 1508, dir: -1 },
    { name: '外城西墙 (X=-1400)', start: [-1445, 9.0, 180], yaw: Math.PI * 0.5, axis: 0, limit: -1388, dir: 1 },
    { name: '内城南墙 (Z=+740)', start: [240, 8.5, 780], yaw: 0, axis: 2, limit: 728, dir: -1 },
    { name: '宫城南墙 (Z=+150)', start: [-260, 8.5, 184], yaw: 0, axis: 2, limit: 140, dir: -1 },
    { name: '宫城东墙 (X=+230)', start: [266, 8.5, -200], yaw: -Math.PI * 0.5, axis: 0, limit: 220, dir: -1 },
  ];

  for (const probe of wallProbes) {
    const p = sim.state.player;
    p.position = [...probe.start];
    p.velocity = [0, 0, 0];
    p.yaw = probe.yaw;
    p.pitch = 0;
    p.energy = 100;
    sim.forwardSpeed = 85;
    sim.boostHoldTime = 3.0;
    sim.overdriveLevel = 1;
    for (let i = 0; i < 45; i++) sim.update(1 / 30, { forward: 1, boost: true });
    const coord = p.position[probe.axis];
    const passed = probe.dir > 0 ? coord > probe.limit : coord < probe.limit;
    assert.equal(passed, false, `${probe.name} 发生穿墙：终点=${coord.toFixed(2)}，极限=${probe.limit}`);
  }

  // Exercise both states on the same Simulation, independent of which
  // earlier tests happened to run. At night the centre must block flight.
  const gate=world.gateControllers.find(g=>g.id==='xuande');
  gate.applyOpen(gate.nightOpen,gate.nightSideOpen);
  const visitor=sim.state.player;
  visitor.position=[0,6.2,182];
  visitor.velocity=[0,0,0];
  visitor.yaw=0;visitor.pitch=0;
  sim.forwardSpeed=35;
  for(let i=0;i<75;i++)sim.update(1/30,{forward:1});
  assert.ok(visitor.position[2]>153.5&&visitor.position[2]<156,'night gate failed '+visitor.position);
  gate.applyOpen(gate.dayOpen,gate.daySideOpen);
  // 验证宣德门正门洞 (0, +150) 白昼畅通飞入宫城大庆殿广场
  const p = sim.state.player;
  p.position = [0, 6.2, 182];
  p.velocity = [0, 0, 0];
  p.yaw = 0;
  p.pitch = 0;
  sim.forwardSpeed = 20;
  for (let i = 0; i < 75; i++) sim.update(1 / 30, { forward: 1 });
  assert.ok(p.position[2] < 120, `宣德门正门洞应畅通进入宫城，实际终点 z=${p.position[2].toFixed(2)}`);

  // 验证州桥与东郊《清明上河图》编木大虹桥防卡死脱困
  for (const [label, pos] of [
    ['州桥桥面内部', [0, 7.6, world.groundAt.bianRiverCenterZ(0)]],
    ['东郊编木大虹桥拱顶内部', [1660, 10.2, world.groundAt.bianRiverCenterZ(1660)]],
  ]) {
    p.position = [...pos];
    p.velocity = [0, 0, 0];
    p.yaw = 0;
    p.pitch = 0;
    sim.forwardSpeed = 0;
    for (let i = 0; i < 18; i++) sim.update(1 / 30, { forward: 1 });
    assert.equal(sim.contactAt(p.position), null, `${label} 脱困失败：${JSON.stringify(p.position)}`);
    assert.ok(p.speed > 5, `${label} 脱困后速度过低 (${p.speed.toFixed(2)})`);
  }
});

test('仙侠三态游览引擎（落地漫步 / 自动踏水凌波绝不水中走路 / 青篷仙舟限航水域绝不上岸）与桥面高度验证', () => {
  const sim = new Simulation(world.colliders);
  assert.equal(typeof world.surfaceYAt, 'function', 'world.surfaceYAt 必须暴露供落地漫步使用');
  // 州桥、大虹桥、金明池骆驼虹仙桥顶面高度应高于河水（走桥时不触发踏水！）
  assert.ok(world.surfaceYAt(0, world.groundAt.bianRiverCenterZ(0)) > 7.0, '州桥桥顶高度异常');
  assert.ok(world.surfaceYAt(1660, world.groundAt.bianRiverCenterZ(1660)) > 10.0, '东郊大虹桥桥顶高度异常');
  assert.ok(world.surfaceYAt(-1610, 385) > 7.5, '金明池骆驼虹仙桥拱顶高度异常');

  const testScene = new THREE.Scene();
  const dummyHero = new THREE.Group();
  dummyHero.userData.hero = { sword: new THREE.Group(), swordAura: new THREE.Group(), rider: new THREE.Group() };
  testScene.add(dummyHero);

  const touring = createXianxiaTouringController({
    scene: testScene,
    sim,
    heroPlayer: dummyHero,
    surfaceYAt: (x, z) => world.surfaceYAt(x, z),
    waterYAt: () => 0.0,
    isWaterAt: (x, z) => world.groundAt.isWater(x, z, 0),
  });

  // 1) 御街干地落地漫步：不触发踏水、隐藏脚下巨剑
  sim.state.player.position = [0, 28, 320];
  sim.state.player.yaw = 0;
  assert.equal(touring.setMode('walk', { silent: true }), true);
  assert.equal(touring.isWalking, true);
  assert.equal(touring.isWaterWalking, false);
  assert.equal(dummyHero.userData.hero.sword.visible, false, '落地漫步时应隐去脚下飞剑');
  assert.ok(sim.state.player.position[1] >= 2.5, `御街漫步高度异常：${sim.state.player.position[1]}`);

  // 2) 步入汴河/金明池开阔水面：严禁沉入水底走路，自动切换仙家「踏水凌波」浮行于水面之上！
  sim.state.player.position = [-1630, 12, 340]; // 金明池开阔湖面
  assert.equal(touring.setMode('flight', { silent: true }), true);
  assert.equal(touring.setMode('walk', { silent: true }), true);
  assert.equal(touring.isWaterWalking, true, '步入开阔水域应自动催动仙家轻功「踏水凌波」');
  for (let i = 0; i < 15; i++) {
    touring.update(1 / 30, i * 0.033, { forward: 1, turn: 0 });
    assert.ok(sim.state.player.position[1] > 0.05, `踏水凌波绝不得沉入水底：y=${sim.state.player.position[1]}`);
  }

  // 3) 召唤青篷仙舟泛游金明池：严格限于水域航行，冲向东岸绝不搁浅上岸！
  assert.equal(touring.setMode('boat', { silent: true }), true);
  assert.equal(touring.isBoating, true);
  sim.state.player.yaw = Math.PI * 0.5; // 朝东岸直冲
  for (let i = 0; i < 90; i++) {
    touring.update(1 / 30, i * 0.033, { forward: 1, turn: 0 });
    assert.equal(world.groundAt.isWater(sim.state.player.position[0], sim.state.player.position[2], 0), true, '青篷仙舟严禁冲上陆地搁浅！');
  }

  // 4) 切回御剑飞行：立即恢复飞剑可见并升空
  assert.equal(touring.setMode('flight', { silent: true }), true);
  assert.equal(dummyHero.userData.hero.sword.visible, true, '重返御剑飞行时必须恢复飞剑可见');
  assert.ok(sim.state.player.position[1] >= 2.2, '收舟升空后高度应抬离水面');

  // 5) 真实三维跳跃与高低差物理回归门禁：
  //    (a) 踏水凌渡城内河道时，不得平走直接穿墙走上高出水面 2.5m 的青石岸堤路面；
  //    (b) 按空格起跳 + 空中二段轻功可优雅跃上高出河道的青石路面；
  //    (c) 御街荷花御沟平走被红杈子拦挡，按空格起跳可干净越过荷花御沟；
  //    (d) 低矮台阶/教坊司霓裳露台 (+1.2m) 平走被台壁拦挡，起跳可稳步跃上台面！
  const jumpTour = createXianxiaTouringController({
    scene: testScene,
    sim,
    heroPlayer: dummyHero,
    surfaceYAt: (x, z) => world.surfaceYAt(x, z),
    waterYAt: (x, z) => world.walkWaterYAt(x, z),
    isWaterAt: (x, z) => world.groundAt.isWater(x, z, 0),
    isWalkWaterAt: (x, z) => world.isWalkWaterAt(x, z),
  });

  // (a) 汴河河面 (x=120, z=bianCenter) 朝南岸高出河面 2.5m 的路面直走：绝不可无跳直接走上高堤！
  const bianZ = world.groundAt.bianRiverCenterZ(120);
  const bianHW = world.groundAt.bianRiverHalfWAt(120);
  sim.state.player.position = [120, 4.0, bianZ + bianHW - 3.5];
  sim.state.player.yaw = Math.PI; // 朝 +Z 南岸直走
  assert.equal(jumpTour.setMode('walk', { silent: true }), true);
  assert.equal(jumpTour.isWaterWalking, true, '汴河水面应自动踏水凌波');
  for (let i = 0; i < 45; i++) {
    jumpTour.update(1 / 30, i * 0.033, { forward: 1, turn: 0, jump: false });
  }
  assert.ok(sim.state.player.position[1] < 1.2, `凌渡城内河渠时不得无跳直接走上高出河道的岸堤路面：y=${sim.state.player.position[1]}`);

  // (b) 紧贴岸边起跳 + 二段轻功跃上南岸路面 (y ≈ 2.74)
  for (let i = 0; i < 55; i++) {
    const pressJump = i === 1 || i === 12;
    jumpTour.update(1 / 30, 2.0 + i * 0.033, { forward: 1, turn: 0, jump: pressJump });
  }
  assert.ok(sim.state.player.position[1] >= 2.4, `按空格二段轻功应能从河渠稳健跃上高岸路面：y=${sim.state.player.position[1]}`);

  // (c) 十里御街荷花双御沟 (x=+11.2, z=320)：平走被护栏阻挡，按空格+疾步/二段跃可干净飞跃至东侧便道 (x > 13.6)！
  sim.state.player.position = [8.1, 4.0, 320];
  sim.state.player.yaw = Math.PI * 0.5; // 朝 +X 跨东侧荷花御沟
  assert.equal(jumpTour.setMode('flight', { silent: true }), true);
  assert.equal(jumpTour.setMode('walk', { silent: true }), true);
  for (let i = 0; i < 20; i++) {
    jumpTour.update(1 / 30, 5.0 + i * 0.033, { forward: 1, turn: 0, jump: false });
  }
  assert.ok(sim.state.player.position[0] < 9.1, `平走应被御沟红杈子拦在沟外：x=${sim.state.player.position[0]}`);
  for (let i = 0; i < 60; i++) {
    const pressJump = i === 1 || i === 14;
    jumpTour.update(1 / 30, 6.0 + i * 0.033, { forward: 1, turn: 0, boost: true, jump: pressJump });
  }
  assert.ok(sim.state.player.position[0] > 13.6, `按空格起跳应能干净越过御街荷花窄渠抵达东侧路面：x=${sim.state.player.position[0]}`);

  // (d) 教坊司中庭低矮台基「霓裳露台」(y = 3.94, 距池面仅 +0.98m)：从东侧荷花池起跳一跃即可稳登台面！
  sim.state.player.position = [345.0, 5.0, -4.0];
  sim.state.player.yaw = -Math.PI * 0.5; // 朝 -X 面向霓裳露台
  assert.equal(jumpTour.setMode('flight', { silent: true }), true);
  assert.equal(jumpTour.setMode('walk', { silent: true }), true);
  for (let i = 0; i < 45; i++) {
    const pressJump = i === 2;
    jumpTour.update(1 / 30, 9.0 + i * 0.033, { forward: 1, turn: 0, jump: pressJump });
  }
  assert.ok(
    Math.hypot(sim.state.player.position[0] - 335, sim.state.player.position[2] - (-4)) < 9.0
      && sim.state.player.position[1] >= 3.85,
    `单次起跳应能稳登低矮台阶/露台：pos=${sim.state.player.position.map(v => v.toFixed(2)).join(',')}`,
  );
});

test('天际线式路网建筑节点图零瞬移 + 十二时辰分阶层编排 + 皇帝每日至多出巡一次 + 真实撑船鼓帆慢航审计', () => {
  // 1) 《天际线》路网与建筑节点图完整度
  assert.ok(world.trafficGraph, 'world.trafficGraph 必须暴露全城路网建筑节点图');
  assert.ok(world.trafficGraph.stats.buildingNodes >= 25, `建筑目的地节点数量不足：${world.trafficGraph.stats.buildingNodes}`);
  assert.ok(world.trafficGraph.stats.directedEdges >= 120, `路网有向边数量不足：${world.trafficGraph.stats.directedEdges}`);
  for (const cat of ['palace', 'office', 'residence_noble', 'residence_common', 'market', 'entertainment', 'dock', 'temple', 'academy', 'gate']) {
    assert.ok((world.trafficGraph.buildingsByCategory.get(cat)?.length ?? 0) >= 1, `路网缺少建筑节点分类：${cat}`);
  }

  // 2) 全城车马与行人连续 120 帧零瞬移 / 零路口闪现消失审计 (maxSingleFrameJump <= 3.2m)
  const snapMeshPositions = () => {
    const out = new Map();
    const mat = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    scene.traverse(obj => {
      if (!obj.isInstancedMesh) return;
      if (
        obj.name === 'bianliang-sculpted-carriages'
        || obj.name === 'bianliang-sculpted-riders'
        || obj.name === 'bianliang-fauna-donkey'
        || obj.name.startsWith('bianliang-sculpted-crowd-')
      ) {
        const arr = new Float32Array(obj.count * 2);
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, mat);
          pos.setFromMatrixPosition(mat);
          arr[i * 2] = pos.x;
          arr[i * 2 + 1] = pos.z;
        }
        out.set(obj.name, arr);
      }
    });
    return out;
  };

  const ts = new BianliangTimeSystem({ startDay: 1, startHour: 8.5, realSecondsPerGameHour: 40 });
  world.update(0.05, 100.0, 0.0, null, ts.getSnapshot());
  let prev = snapMeshPositions();
  let maxJump = 0;
  let worstLabel = '';
  for (let f = 0; f < 100; f++) {
    const snap = ts.update(0.1);
    world.update(0.1, 100.1 + f * 0.1, snap.nightFactor, null, snap);
    const cur = snapMeshPositions();
    for (const [name, arr] of cur) {
      const pArr = prev.get(name);
      if (!pArr) continue;
      for (let i = 0; i < arr.length; i += 2) {
        const d = Math.hypot(arr[i] - pArr[i], arr[i + 1] - pArr[i + 1]);
        if (d > maxJump) {
          maxJump = d;
          worstLabel = `${name}[${i / 2}] (${pArr[i].toFixed(1)},${pArr[i + 1].toFixed(1)})->(${arr[i].toFixed(1)},${arr[i + 1].toFixed(1)})`;
        }
      }
    }
    prev = cur;
  }
  assert.ok(maxJump <= 3.2, `检测到路口或动线瞬移跳变：maxJump=${maxJump.toFixed(2)}m at ${worstLabel}`);

  // 3) 大宋十二时辰社会阶层需求分化验证（早朝官宦赴阙 > 深夜；夜市文士商贾赴瓦肆 > 破晓；贩夫早市 > 深夜）
  const dawnSnap = new BianliangTimeSystem({ startHour: 6.0 }).getSnapshot();
  const nightSnap = new BianliangTimeSystem({ startHour: 21.0 }).getSnapshot();
  const deepSnap = new BianliangTimeSystem({ startHour: 2.0 }).getSnapshot();
  assert.ok(dawnSnap.getClassSchedule('official').weights.palace > nightSnap.getClassSchedule('official').weights.palace || !nightSnap.getClassSchedule('official').weights.palace, '破晓早朝时辰官宦赴宫城朝堂权重应高于深夜');
  assert.ok(dawnSnap.getClassSchedule('porter').speedMul > deepSnap.getClassSchedule('porter').speedMul * 2.0, '破晓贩夫走卒上工节律应显著高于子丑深夜');
  assert.ok(nightSnap.getClassSchedule('scholar').weights.entertainment > dawnSnap.getClassSchedule('scholar').weights.entertainment * 2.0, '戌亥夜市文士赴樊楼/教坊/瓦肆权重应显著高于破晓');
  assert.ok(nightSnap.getClassSchedule('patrol').speedMul > dawnSnap.getClassSchedule('patrol').speedMul, '戌亥夜市巡城甲士巡夜频率应高于白昼');

  // 4) 皇帝与皇后每日至多出巡一次铁律验证（同一天回宫后不再二次出巡！）
  const ip = world.imperialProcession;
  assert.equal(ip.state.maxOutingsPerDay, 1, '皇帝与皇后每日出巡上限必须为 1 次');
  ip.summonNearZhouqiao();
  for(const [x,z] of [[6.4,462.5],[-6.4,450.5],[10.2,493],[-10.2,480]]){
    const h=world.surfaceYAt(x,z);
    const push=world.resolveHeroActorCollision(x,h,z);
    assert.ok(push.hit&&Math.hypot(push.x-x,push.z-z)>.7,'州桥禁军与举枪随卫不能穿过');
  }
  const day1Snap = new BianliangTimeSystem({ startDay: 5, startHour: 9.0 }).getSnapshot();
  ip.state.dayCycle = 5;
  ip.state.outingsToday = 1;
  // 模拟走完一整趟南巡并折返入宣德门
  assert.ok(ip.state.speed>=1.2 && ip.state.speed<=1.9, '轿夫应以步行速度列队');
  const routeLength=(ip.state.maxZ-ip.state.z)+(ip.state.maxZ-ip.state.minZ);
  const maxSeconds=Math.ceil(routeLength/ip.state.speed)+12; // 南端停驻 6 到 11 秒
  for (let s = 0; s < maxSeconds*10 && ip.state.phase !== 'completedForDay'; s++) {
    ip.update(0.1, 200 + s * 0.1, 0.0, day1Snap);
  }
  assert.equal(ip.state.phase, 'completedForDay', '当日圣驾巡幸礼毕归宫后应进入 completedForDay');
  ip.collectActors(()=>assert.fail('回宫后不能留下仪仗碰撞'));
  // 同一天再过 300 秒绝不得再次自动出巡！
  for (let s = 0; s < 3000; s++) {
    ip.update(0.1, 200 + maxSeconds + s * 0.1, 0.0, day1Snap);
  }
  assert.equal(ip.state.active, false, '同一日内圣驾不得多次重复出巡');
  assert.equal(ip.state.phase, 'completedForDay', '同一日内圣驾应保持回宫休整状态');

  // 5) 全城百舸撑船/摇橹实时动画 + 未烘焙鼓帆 + 真实写实船速审计 (<= 2.6 m/s)
  let animatedBoats = 0;
  let liveSailBoats = 0;
  let maxBoatLinearSpeed = 0;
  for (const b of world.boats) {
    if (b.kind === 'mooredCreek') continue;
    assert.equal(typeof b.group.userData.animate, 'function', `行舟 ${b.kind} 缺少实时船夫撑船/摇橹动画钩子`);
    animatedBoats++;
    if (b.hasSail) {
      assert.ok(b.group.getObjectByName('boat-live-sail-rig'), '帆船必须挂载独立未烘焙的实时鼓帆组件 boat-live-sail-rig');
      liveSailBoats++;
    }
    let linSpeed = 0;
    if (b.kind === 'bianRiver' || b.kind === 'wuzhangRiver' || b.kind === 'jinshuiRiver' || b.kind === 'heroRainbowBarge') {
      linSpeed = b.speed;
    } else if (b.kind === 'caiRiverFull') {
      linSpeed = b.speed * 3650;
    } else if (b.kind === 'lakeOrbit') {
      linSpeed = Math.abs(b.speed) * Math.max(b.rx, b.rz);
    }
    if (linSpeed > maxBoatLinearSpeed) maxBoatLinearSpeed = linSpeed;
  }
  assert.ok(animatedBoats >= 80, `具备实时撑船/摇橹动画的行舟数量不足：${animatedBoats}`);
  assert.ok(liveSailBoats >= 12, `具备独立迎风鼓帆的宋代漕船数量不足：${liveSailBoats}`);
  assert.ok(maxBoatLinearSpeed <= 2.6, `船只航速过快不真实：maxSpeed=${maxBoatLinearSpeed.toFixed(2)} m/s（应 <= 2.6 m/s）`);

  // 6) 圣驾出巡「跸路清道」零挡道审计（皇帝与皇后御驾经过州桥与州桥南口时，中央御道内零车马/毛驴/百姓敢拦在圣驾前！）
  // A manual encounter after dark changes the time back to day. The previous
  // night's flag must not cancel the outing or reopen the crossing on tick one.
  const bridgeStart=501+maxSeconds;
  ip.update(0.1, bridgeStart-.1, 1);
  ip.summonNearZhouqiao();
  const zhouCam = new THREE.Vector3(0, 26, 520);
  const bridgeTicks=Math.ceil((493.5-ip.state.z)/ip.state.speed*10);
  for (let s = 0; s < bridgeTicks; s++) world.update(0.1, bridgeStart + s * 0.1, 0.0, zhouCam);
  assert.ok(ip.state.active && ip.state.z > 490, '从夜间跳回州桥后应继续南行并保持清道');
  const pz = ip.state.z;
  const pdir = ip.state.dir;
  const zLo = pdir > 0 ? pz - 32 : pz - 58;
  const zHi = pdir > 0 ? pz + 58 : pz + 32;
  let royalWayIntruders = 0;
  const intruderSamples = [];
  const matChk = new THREE.Matrix4();
  const posChk = new THREE.Vector3();
  scene.traverse(obj => {
    if (!obj.isInstancedMesh) return;
    if (obj.name !== 'bianliang-sculpted-carriages'
      && obj.name !== 'bianliang-sculpted-riders'
      && obj.name !== 'bianliang-fauna-donkey'
      && !obj.name.startsWith('bianliang-sculpted-crowd-')) return;
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, matChk);
      posChk.setFromMatrixPosition(matChk);
      if (posChk.y < -100 || posChk.y > 12) continue;
      if (Math.abs(posChk.x) < 10.5 && posChk.z >= zLo && posChk.z <= zHi) {
        royalWayIntruders++;
        if (intruderSamples.length < 6) intruderSamples.push(`${obj.name}(${posChk.x.toFixed(1)},${posChk.z.toFixed(1)})`);
      }
    }
  });
  assert.equal(royalWayIntruders, 0, `圣驾出巡中央御道 (z∈[${zLo.toFixed(0)}..${zHi.toFixed(0)}]) 出现拦驾百姓或车马：${royalWayIntruders} 处 (${intruderSamples.join('; ')})`);
});
