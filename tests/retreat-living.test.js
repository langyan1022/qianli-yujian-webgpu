import {calendarDay} from '../src/world-calendar.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {createRoofMap} from '../src/weather/roof-map.js';
import {Simulation} from '../src/simulation.js';
import {createXianxiaTouringController} from '../src/xianxia-touring-modes.js';
import {sampleWalkableArchitectureY} from '../src/walkable-surfaces.js';
import {buildRetreat} from '../src/world/retreat.js';
import {home,homeSeats,court,bed} from '../src/world/retreat-plan.js';
import {routes,homeRoute} from '../src/companion-path.js';
import {createLeisure,nearbySeat} from '../src/leisure.js';
import {createWorldTime} from '../src/world-time.js';

const spot=homeSeats.find(s=>s.id==='bed');
const approach=[spot.x,home.floor,spot.z-1.561];

function restAt(hour,guest=false,pair=false){
  const timeline=createWorldTime({startHour:hour,now:()=>0});
  timeline.setRate(0);
  const seat=guest?homeSeats.find(s=>s.id==='daybed'):spot;
  const p={position:guest?[seat.x,seat.y,seat.z-1.82]:approach.slice(),yaw:Math.PI,pitch:.157};
  const sim={state:{player:p,dayNight:timeline.sample()}};
  const hero={userData:{hero:{motion:{},companion:{available:pair}}}};
  const messages=[],shades=[];
  const leisure=createLeisure({sim,hero,timeline,retreat:{seats:[seat]},
    notify:m=>messages.push(m),shade:v=>shades.push(v),clear(){},photos:()=>[]});
  const step=(seconds,input={})=>{
    for(let i=0;i<Math.round(seconds*60);i++)leisure.advance(1/60,input);
  };
  return {step,p,leisure,timeline,messages,shades};
}

test('卧房先落座再转身盖被，单独躺下不跳时，起身回到原脚下',()=>{
  const {step,p,leisure,timeline}=restAt(9.75);
  assert.equal(leisure.prompt({},9.75).action,'躺下休息');
  assert.equal(leisure.interact(),true);
  step(.8);
  assert.ok(leisure.state.weight>.96&&leisure.state.recline===0);
  assert.ok(p.position[2]<spot.z&&Math.abs(p.yaw)<.01);
  step(2.3);
  assert.deepEqual(p.position,[spot.x,home.floor,spot.z]);
  assert.equal(p.yaw,Math.PI/2);
  assert.equal(leisure.state.cover,1);
  assert.equal(leisure.state.lids,1);
  assert.equal(timeline.sample().hour,9.75);
  leisure.interact(true);step(2);
  assert.equal(leisure.active,false);
  assert.deepEqual(p.position,approach);
  assert.equal(p.pitch,.157);assert.equal(p.yaw,Math.PI);
});

test('小憩一个时辰、子夜前后睡到清晨，跳时仅一次，定格和起身位置都保留',()=>{
  for(const [hour,day,wake] of [[12,1,14],[23,2,6.5],[3,1,6.5]]){
    const {p,leisure,timeline,step,shades,messages}=restAt(hour);
    leisure.interact();step(3);
    leisure.interact();leisure.interact();step(.53);
    assert.equal(timeline.sample().hour,hour);
    step(.5);
    assert.deepEqual(timeline.sample(),{day,hour:wake,timeScale:0,calendar:calendarDay(day)});
    assert.equal(shades.at(-1),1);
    step(3);
    assert.equal(shades.at(-1),0);
    assert.equal(messages.length,1);
    assert.ok(messages[0].includes(calendarDay(day).dateLabel));
    assert.deepEqual(timeline.sample(),{day,hour:wake,timeScale:0,calendar:calendarDay(day)});
    assert.equal(leisure.active,false);
    assert.deepEqual(p.position,approach);
  }
});

test('在腊月最后一天休息会迎来新年，卧房和主时钟一致',()=>{
  const {leisure,timeline,step,messages}=restAt(22);
  timeline.advanceToDay(360,1);
  assert.equal(timeline.sample().calendar.festival,'除夕');
  leisure.interact();step(3);leisure.interact();step(5);
  const time=timeline.sample();
  assert.equal(time.day,361);
  assert.equal(time.calendar.festival,'元日');
  assert.equal(time.hour,6.5);
  assert.match(messages[0],/二年春 · 正月初一 06:30/);
});

test('起身打断淡出、刚落座就走、传送中断均不遗留遮罩或错误跳日',()=>{
  for(const cancel of ['move','early','teleport']){
    const {leisure,timeline,step,shades,p}=restAt(21);
    leisure.interact();step(cancel==='early'?.48:3);
    if(cancel!=='early'){leisure.interact();step(.32);}
    if(cancel==='teleport')leisure.leave();
    else step(2,{forward:1});
    assert.equal(shades.at(-1),0);
    assert.equal(leisure.active,false);
    assert.deepEqual(p.position,approach);
    assert.deepEqual(timeline.sample(),{day:1,hour:21,timeScale:0,calendar:calendarDay(1)});
  }
});

test('双人安寝会等另一侧就位，起身取消等待，独眠和西厢卧榻不占第二枕',()=>{
  const {step,p,leisure,timeline}=restAt(21,false,true);
  assert.equal(leisure.prompt({},21).second,'独自休息');
  leisure.interact();step(3);leisure.interact();step(3);
  assert.ok(leisure.state.waiting&&leisure.state.shared);
  assert.equal(timeline.sample().hour,21);
  const session=p.leisure;
  leisure.interact(true);step(3);
  assert.ok(!leisure.active&&!session.waiting);
  assert.equal(timeline.sample().day,1);
  leisure.interact();step(3);leisure.interact();
  leisure.state.company={ready:true};step(5);
  assert.deepEqual(timeline.sample(),{day:2,hour:6.5,timeScale:0,calendar:calendarDay(2)});
  leisure.interact(true);step(3);
  assert.ok(leisure.active&&!leisure.state.shared);
  const west=restAt(12,true,true);
  assert.equal(west.leisure.prompt({},12).action,'卧榻小憩');
  west.leisure.interact();west.step(3);
  assert.equal(west.leisure.state.shared,false);
  assert.equal(west.leisure.state.spot.id,'daybed');
  west.leisure.interact();west.step(5);
  assert.equal(west.timeline.sample().hour,14);
  assert.equal(west.leisure.active,false);
});

test('成株的花木不从卧房、厢房或连廊的墙板里长进来',()=>{
  const wood=new T.MeshStandardMaterial();
  const retreat=buildRetreat({earth:wood},[],null,{wood,far:wood});
  retreat.update(new T.Vector3(home.x,home.floor,home.z),1/60,0,{});
  retreat.root.updateMatrixWorld(true);
  const {front,rear,porchEdge,wingX,inner,outer,wingFront,wingZ,wingEdge,westEast,galleryDepth}=court;
  const pt=new T.Vector3(),matrix=new T.Matrix4();
  const seen=new Set();
  retreat.root.traverseVisible(o=>{
    if(!o.isMesh||!/tinglan-(shrub|grass|bamboo|sward|willow|flowers)|orchard-blossom|scroll-pine/.test(o.name))return;
    seen.add(o.name);
    const pos=o.geometry.attributes.position;
    for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
      if(o.isInstancedMesh){
        o.getMatrixAt(i,matrix);matrix.premultiply(o.matrixWorld);
      }else matrix.copy(o.matrixWorld);
      for(let j=0;j<pos.count;j++){
        pt.fromBufferAttribute(pos,j).applyMatrix4(matrix);
        const x=Math.abs(pt.x-home.x),z=pt.z-home.z,y=pt.y;
        if(y<home.wing||y>home.wing+3.1||z>rear)continue;
        const main=x<porchEdge&&z>front&&y>home.floor;
        const wing=x>wingX-inner&&x<wingX+outer&&z>wingFront+wingZ;
        const gallery=x>porchEdge&&x<wingEdge&&z>westEast-galleryDepth/2&&z<rear-.39;
        if(main||wing||gallery)assert.fail(o.name+' #'+i+' '+pt.toArray());
      }
    }
  });
  assert.ok(seen.has('tinglan-shrub')&&seen.has('tinglan-bamboo'));
  assert.ok([...seen].some(s=>s.includes('needles')));
  assert.ok([...seen].some(s=>s.includes('petals')));
});

test('按实际步行控制器双向走完院内每段路，不能跨床、穿墙或从窗外触发',()=>{
  const colliders=[],scene=new T.Scene(),wood=new T.MeshStandardMaterial();
  const retreat=buildRetreat({earth:wood},colliders,null,{wood,far:wood});
  const sim=new Simulation(colliders),p=sim.state.player;
  const shelter=createRoofMap();
  shelter.update(sim,home.x,home.z);
  for(let step=-113;step<=113;step++){
    const x=home.x+.1*step;
    for(const dz of [-.562,0,.562]){
      assert.ok(shelter.heightAt(x,home.z+court.westEast+dz)>home.floor+2.145,
        '连廊漏雨 '+[x-home.x,dz]);
    }
  }
  for(const side of [-1,1])for(const dx of [-.451,0,.451]){
    for(let i=59;i<=136;i++){
      const x=home.x+side*court.lane+dx,z=home.z+.1*i;
      assert.ok(shelter.heightAt(x,z)>home.floor+2.04,'侧廊漏雨 '+[side,dx,i]);
    }
  }
  for(const seat of homeSeats.filter(s=>s.shelter)){
    assert.ok(shelter.heightAt(seat.x,seat.z)>seat.y+2.036,'室内漏雨 '+seat.id);
  }
  assert.ok(shelter.heightAt(spot.x,spot.z)>home.floor+2.9);
  assert.ok(shelter.heightAt(home.x,home.z+court.junction)<home.y+.25);
  shelter.map.dispose();
  const surfaceYAt=(x,z,feet)=>Math.max(retreat.shore.heightAt(x,z),
    sampleWalkableArchitectureY(x,z,feet),sim.boxSurfaceBelow(x,z,feet,.58));
  const walker=createXianxiaTouringController({scene,sim,heroPlayer:new T.Group(),surfaceYAt,isWaterAt:()=>false});
  function move([a,b]){
    const x=home.x+a,z=home.z+b;
    p.position=[x,surfaceYAt(x,z,home.floor),z];p.velocity=[0,0,0];
    p.walkAirborne=false;p.bank=p.pitch=p.speed=0;
  }
  move(routes.gate);
  assert.ok(walker.setMode('walk',{silent:true}));
  let elapsed=0;
  const step=(dx,dz)=>{
    p.yaw=Math.atan2(dx,-dz);
    walker.update(.025,elapsed+=.025,{forward:1});
  };
  const ids=Object.keys(routes);
  for(const from of ids)for(const to of ids){
    if(from===to)continue;
    const via=homeRoute(from,to);
    assert.equal(via.at(-1),to);
    if(via.length>1)continue;
    move(routes[from]);
    const [x,z]=routes[to];
    for(let tick=0;tick<530;tick++){
      const dx=x+home.x-p.position[0],dz=z+home.z-p.position[2];
      if(Math.hypot(dx,dz)<.054)break;
      assert.ok(tick<529,from+' → '+to+' 被挡在 '+p.position.join(','));
      const old=p.position[1];
      step(dx,dz);
      assert.ok(Math.abs(old-p.position[1])<.15,from+' → '+to+' 异常台阶');
      assert.ok(p.position[1]<=home.floor+.01);
    }
  }
  move([bed.x,bed.z-1.78]);
  assert.equal(nearbySeat(sim,homeSeats)?.id,'bed');
  for(let i=0;i<43;i++)step(0,1);
  assert.ok(p.position[2]<home.z+bed.z-bed.width/2);
  move([court.partition+.59,bed.z-1.29]);
  assert.notEqual(nearbySeat(sim,homeSeats)?.id,'bed');
  move([bed.x,bed.z+1.368]);
  assert.notEqual(nearbySeat(sim,homeSeats)?.id,'bed');
  move([-5.841,bed.z-1.861]);
  assert.notEqual(nearbySeat(sim,homeSeats)?.id,'bed');
  const quilt=retreat.root.getObjectByName('tinglan-quilt').geometry;
  const buffer=quilt.getAttribute('position'),v=new T.Vector3(...approach);
  const original=buffer.array.slice();
  const update=cover=>retreat.update(v,.016,0,{weather:{},player:{leisure:{kind:'sleep',cover}}});
  update(1);
  const version=buffer.version;
  assert.notDeepEqual(buffer.array,original);
  assert.ok(buffer.array.every(Number.isFinite));
  update(1);assert.equal(buffer.version,version);
  update(0);assert.deepEqual(buffer.array,original);
});
