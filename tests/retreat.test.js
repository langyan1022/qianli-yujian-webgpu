import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {Simulation} from '../src/simulation.js';
import {createLeisure,nearbySeat,startCast,fishingStep} from '../src/leisure.js';
import {openJournal} from '../src/retreat-journal.js';
import {createCompanion} from '../src/companion.js';
import {dressFor,residentPriority} from '../src/companion-wardrobe.js';
import {companionFooting,homeRoute,atHome,nextRoom} from '../src/companion-path.js';
import {clearRideView,stayOutsideCabin} from '../src/ride-camera.js';
import {home,homeSeats} from '../src/world/retreat-plan.js';
import {gardenBook} from '../src/world/retreat-bloom.js';
import {course,pickCourse} from '../src/world/retreat-zheng.js';
import {cupGrip,setVessel} from '../src/tea-gesture.js';
import {retreatShore} from '../src/world/retreat-shore.js';

test('衣裙随家居、日暮和出游切换，离岸时不在交界处反复换装',()=>{
  const yard=[home.x,home.y,home.z],outside=[home.x+74,0,home.z],edge=[home.x,0,home.z-34];
  assert.equal(dressFor('',false,'flight',outside,9),'garden');
  assert.equal(dressFor('',true,'walk',yard,13),'garden');
  assert.equal(dressFor('',true,'walk',yard,19),'blossom');
  assert.equal(dressFor('',true,'walk',outside,13),'voyage');
  assert.equal(dressFor('',true,'walk',edge,13,'garden'),'garden');
  assert.equal(dressFor('',true,'walk',edge,13,'voyage'),'voyage');
  for(const realm of ['','bianliang','huaguo','crimsonLoong']){
    assert.equal(dressFor(realm,true,'flight',yard,21),'voyage');
  }
  assert.equal(dressFor('bianliang',true,'carriage',outside,12),'blossom');
  assert.equal(dressFor('huaguo',true,'walk',yard,23),'voyage');
  assert.equal(dressFor('',true,'boat',yard,19),'voyage');
});

test('慢网归家不等可选人物下载，加载仍会在后台完成',async()=>{
  let arrive,ready=false;
  const pending=new Promise(resolve=>{arrive=resolve;}).then(()=>{ready=true;});
  await residentPriority(pending,8);
  assert.equal(ready,false);
  arrive();
  await residentPriority(pending);
  assert.equal(ready,true);
});

function memory(){
  const map=new Map();
  return {getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
}
function setup(id,storage=memory()){
  const spot=homeSeats.find(p=>p.id===id);
  const p={position:[spot.x,spot.y,spot.z+.9],yaw:.17,pitch:-.24,velocity:[0,0,-1],speed:1,bank:0};
  const sim={state:{player:p,weather:{},dayNight:{hour:10}}};
  const hero={userData:{hero:{motion:{}}}};
  const sounds=[],shots=[],photos=[];
  const retreat={book:gardenBook(storage),seats:[spot],hang:thumb=>shots.push(thumb)};
  const audio={triggerOarSplash:()=>sounds.push('water'),zheng:(x,y,z,hz)=>sounds.push(hz)};
  const leisure=createLeisure({hero,retreat,sim,audio,storage,clear(){},notify(){},photos:()=>photos,random:()=>0});
  function step(duration){
    for(let i=0;i<Math.round(duration*60);i++)leisure.advance(1/60,{});
  }
  return {p,spot,sim,hero,leisure,retreat,audio,step,storage,photos,sounds,shots};
}

test('归家小径到廊下连续，钓台外是开阔水面',()=>{
  const colliders=[],group=new T.Group();
  const shore=retreatShore(group,{earth:new T.MeshStandardMaterial()},colliders);
  assert.ok(group.children[0].geometry.attributes.position.count>600);
  assert.equal(colliders[0],shore);
  let last=home.y;
  for(let i=0;i<=80;i++){
    const y=shore.heightAt(home.x,home.z+3-i*.195);
    assert.ok(Math.abs(y-last)<.089&&y>.98);last=y;
  }
  assert.ok(shore.heightAt(home.x,home.z-27)<0);
  assert.equal(new Set(homeSeats.map(s=>s.id)).size,homeSeats.length);
});

test('浇水在壶倾斜后生效。离开不会提前开花，读档保留花种，雨水只浇未开的花',()=>{
  const {p,leisure,retreat,step,storage,sounds}=setup('flower-2');
  const before=retreat.book.rows[2].type;
  assert.ok(leisure.interact(true));
  assert.equal(gardenBook(storage).rows[2].type,(before+1)%4);
  assert.ok(leisure.interact());step(.54);
  assert.ok(leisure.state.pour>0);
  assert.equal(leisure.advance(.017,{forward:1}),false);
  assert.equal(p.leisure,undefined);
  assert.equal(gardenBook(storage).rows[2].bloom,false);
  assert.ok(leisure.interact());step(2.7);
  assert.equal(leisure.active,false);
  assert.deepEqual(sounds,['water']);
  assert.equal(gardenBook(storage).rows[2].bloom,true);
  retreat.book.plant(0);retreat.book.plant(1);retreat.book.rain();
  assert.ok(gardenBook(storage).rows.every(r=>r.bloom));
  const corrupt=gardenBook({getItem:()=>'{bad'});
  assert.equal(corrupt.rows.length,4);
});

test('坐卧会恢复位置与视线，跳跃、起身和切换座驾不会把玩家留在凳内',()=>{
  for(const id of ['bask','window','strings','supper','library','pier']){
    const {p,leisure,step}=setup(id);
    const origin=[...p.position];
    assert.ok(leisure.interact());step(2.31);
    if(id==='bask'){
      assert.ok(leisure.state.recline>.98);
      leisure.interact();step(1.4);assert.ok(leisure.state.recline<.02);
    }
    if(id==='library'){
      assert.ok(p.leisure.pages.length>=2);
      leisure.interact();assert.equal(p.leisure.page,1);
    }
    if(id==='pier')leisure.advance(.016,{jump:true});
    else leisure.interact(true);
    assert.deepEqual(p.position,origin);
    assert.equal(p.yaw,.17);assert.equal(p.pitch,-.24);
    assert.equal(p.leisure,undefined);
  }
});

test('隔墙、腾空和楼下均不能隔空使用家具',()=>{
  const s={x:1,y:0,z:0,radius:2};
  const sim=new Simulation([{type:'box',min:[.4,0,-.6],max:[.5,2,.6]}]);
  const p=sim.state.player;
  p.position=[0,0,0];p.yaw=Math.PI/2;
  assert.equal(nearbySeat(sim,[s]),undefined);
  p.position=[1,0,1];assert.equal(nearbySeat(sim,[s]),s);
  p.walkAirborne=true;assert.equal(nearbySeat(sim,[s]),undefined);
  p.position[1]=-1;p.walkAirborne=false;assert.equal(nearbySeat(sim,[s]),undefined);
});

test('钓鱼没有抢按倒计时，起竿后自动放生，游记落笔只在放生之后',()=>{
  const cast={};startCast(cast,()=>.5);
  fishingStep(cast,1.1);assert.equal(cast.cast,'wait');
  fishingStep(cast,8);fishingStep(cast,600);assert.equal(cast.cast,'bite');
  const {leisure,step,storage}=setup('pier');
  leisure.interact();step(13);assert.equal(leisure.state.cast,'bite');
  leisure.interact();step(.77);assert.equal(leisure.state.pull,1);
  assert.equal(openJournal(storage).entries()[0].id,'pier');
  step(3);assert.equal(leisure.state.cast,'idle');
  assert.equal(openJournal(storage).entries()[0].id,'release');
  leisure.interact();assert.equal(leisure.state.cast,'cast');
});

test('每一条筝弦都能从透视相机点中，数字键可跨八度，离座不拦截键盘',()=>{
  const {spot,leisure,sounds}=setup('strings');
  const camera=new T.PerspectiveCamera(45,1.73,.01,100);
  const rect={left:13,top:21,width:1316,height:761};
  camera.position.set(spot.x+1.43,spot.y+2.84,spot.z+1.39);
  camera.lookAt(spot.x,spot.y+.79,spot.z-.5);camera.updateMatrixWorld();
  assert.equal(leisure.playKey('Digit1'),false);
  for(let i=0;i<21;i++){
    const s=course(i);
    const v=new T.Vector3(spot.x+s.bridge,spot.y+s.y,spot.z+s.z).project(camera);
    assert.equal(pickCourse(camera,rect,spot,13+(1+v.x)*658,21+(1-v.y)*380.5),i);
    if(i)assert.ok(course(i-1).frequency<s.frequency);
  }
  leisure.interact();
  assert.equal(leisure.playKey('Digit1'),true);leisure.playKey('Digit1',true);
  assert.equal(sounds[1],sounds[0]*2);
  assert.equal(leisure.playKey('KeyL'),false);
  leisure.leave();assert.equal(leisure.playKey('Digit0'),false);
});

test('跨弦时从实际指尖位置抬手，连拨中途换弦也不跳到目标弦',()=>{
  const {leisure,step}=setup('strings');
  leisure.interact();
  step(1);
  leisure.playKey('Digit1');
  step(.35);
  const s=leisure.state;
  assert.ok(Math.abs(s.playing.z-course(5).z)<1e-6);
  leisure.playKey('Digit0',true);
  assert.equal(s.string.index,19);
  step(.05);
  const z=s.playing.z;
  assert.ok(z>course(5).z&&z<course(19).z);
  assert.ok(s.pluck>.8);
  leisure.playKey('Digit3');
  assert.equal(s.approach.z,z);
  step(.35);
  for(const k of ['z','y','bridge'])assert.ok(Math.abs(s.playing[k]-course(7)[k])<1e-6);
  assert.equal(s.pluck,0);
});

test('茶盏和汤碗以近侧口沿为支点，双手跟随杯身倾斜，不滑到碗心',()=>{
  const pos=new T.Vector3(),wrist=new T.Vector3(),rim=new T.Vector3();
  const angle=new T.Quaternion(),grip=new T.Quaternion();
  for(const meal of [false,true])for(const guest of [false,true])for(const side of [-1,1]){
    let reference;
    for(const [sip,tilt] of [[0,0],[.53,0],[1,0],[1,.65],[1,1],[.98,.45],[0,0]]){
      setVessel(pos,angle,meal,sip,tilt,guest);
      cupGrip(wrist,grip,side,meal,sip,tilt,guest);
      assert.ok(wrist.x*side>(meal?.09:.05));
      assert.ok(Math.abs(grip.length()-1)<1e-6);
      if(sip===1){
        rim.set(0,meal?.041:.032,meal?.09:.05).applyQuaternion(angle).add(pos);
        assert.ok(Math.abs(rim.y-(guest?1.138:1.181))<1e-6);
        assert.ok(Math.abs(rim.z-(guest?-.127:-.109))<1e-6);
      }
      wrist.sub(pos).applyQuaternion(angle.invert());
      reference??=wrist.clone();
      assert.ok(wrist.distanceTo(reference)<1e-6);
    }
  }
});

test('挂画只引用取景册，取景删除后自动挂回山水',()=>{
  const storage=memory(),a=setup('scroll',storage);
  a.photos.push({id:'one',title:'远山',thumb:'album:one'});
  a.leisure.interact();assert.deepEqual(a.shots,['album:one']);
  const b=setup('scroll',storage);
  b.leisure.refreshPicture();assert.deepEqual(b.shots,[undefined]);
  a.leisure.refreshPicture();assert.equal(a.shots.at(-1),'album:one');
  a.leisure.interact(true);assert.equal(a.shots.at(-1),undefined);
});

test('游记只取实际到访的时辰，跨地图读取且不堆叠相同的条目',()=>{
  const storage=memory(),first=openJournal(storage),second=openJournal(storage);
  second.record('huaguo',8.37);second.record('huaguo',9.55);
  assert.equal(first.entries().filter(x=>x.id==='huaguo').length,1);
  first.remember({id:'window'},{weather:{snow:.9},dayNight:{hour:22.5}});
  assert.deepEqual(second.entries().slice(0,3).map(x=>x.id),['snow','window','huaguo']);
  assert.equal(second.entries()[0].light,'夜深');
});

test('游记给同游日期落款，过年后重访同一时辰能更新，旧记录不会被编造日期',()=>{
  const storage=memory(),desk=openJournal(storage),trip=openJournal(storage);
  desk.record('flight',9.5);
  trip.record('huaguo',9.5,225);
  desk.remember({id:'teahouse'},{dayNight:{hour:9.5,day:361}});
  const [atHome,away,old]=trip.entries();
  assert.equal(atHome.inscription,'二年春正月初一');
  assert.equal(away.inscription,'元年秋八月十五');
  assert.equal(away.season,'autumn');
  assert.equal(old.inscription,'');
  desk.record('teahouse',9.5,721);
  assert.equal(trip.entries()[0].inscription,'三年春正月初一');
  assert.equal(old.date,null);
  desk.record('night',21,225);
  assert.equal(trip.entries()[0].title,'中秋');
  assert.equal(trip.entries()[0].date.moon,'满月');
  desk.record('night',21,361);
  assert.equal(trip.entries()[0].title,'星夜');
  assert.equal(trip.entries()[0].date.moon,'朔月');
});

test('右侧被石墙或高差挡住会松手，过窄门后自动并肩',()=>{
  const p={position:[0,0,0],yaw:0};
  const sim=new Simulation([{type:'box',min:[.48,0,-1],max:[.66,2,1]}]);
  const result=new T.Vector3(),flat=()=>0;
  assert.equal(companionFooting(sim,flat,p,true,null,result),'follow');
  assert.ok(result.x<.48);
  p.position=[0,0,-3];
  assert.equal(companionFooting(sim,flat,p,true,null,result),'hold');
  assert.equal(result.x,.752);
  assert.equal(companionFooting(sim,x=>x>.51?.635:0,p,true,null,result),'follow');
  assert.equal(companionFooting(sim,()=>-4,p,true,null,result),'wait');
  p.walkAirborne=true;assert.equal(companionFooting(sim,flat,p,true,null,result),'follow');
});

test('院内起居路线能够抵达书房、灶房和栈桥，没有同伴文件时保持单人游览',()=>{
  for(const a of ['study','garden','tea','landing','shade','meal','strings']){
    for(const b of ['study','garden','tea','landing','shade','meal','strings']){
      if(a===b)continue;
      const route=homeRoute(a,b);
      assert.equal(route.at(-1),b);
      assert.ok(route.every(id=>atHome(id).toArray().every(Number.isFinite)));
    }
  }
  assert.equal(nextRoom(12,.5,0),'kitchen');assert.equal(nextRoom(14,.5,0),'tea');
  const scene=new T.Group();
  const c=createCompanion({scene,sim:{},world:{player:new T.Group()},touring:{}});
  assert.equal(c.enabled,false);assert.equal(c.toggle(),false);c.update(.1);
  assert.equal(scene.children.length,0);
});

test('车厢右边紧挨墙壁时自动改从左边看，不能把镜头塞到乘客脚下',()=>{
  const sim=new Simulation([{type:'box',min:[1.06,0,-8],max:[1.321,5.62,7]}]);
  const p={position:[0,0,0],yaw:0},target=new T.Vector3(.4,1.48,.48);
  const eye=target.clone();
  clearRideView(sim,p,target,new T.Vector3(5,2.3,-3));
  assert.ok(target.x<0&&target.length()>4);
  stayOutsideCabin(p,eye,target);
  assert.deepEqual(eye.toArray(),target.toArray());
});
