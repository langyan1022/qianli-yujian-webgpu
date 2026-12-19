import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldTime, clockLabel, CLOCK_KEY} from '../src/world-time.js';
import {BianliangTimeSystem} from '../src/bianliang-time-system.js';
import {valleyLight} from '../src/valley/daylight.js';

function setup(){
  let now=12340000, writes=0;
  const events=new EventTarget();
  const records=new Map();
  const storage={getItem:k=>records.get(k),setItem(k,v){writes++;records.set(k,v);}};
  function update(){events.dispatchEvent(Object.assign(new Event('storage'),{key:CLOCK_KEY}));}
  return {open:()=>createWorldTime({storage,events,now:()=>now}),update,records,
    pass:ms=>{now+=ms;},writes:()=>writes};
}

test('同一个存档跨界、重开、后台追时，计时不依赖帧率也不重复写盘',()=>{
  const q=setup(),scroll=q.open();
  assert.equal(clockLabel(scroll.sample()),'元年春 · 正月初一 09:30');
  q.pass(60000);
  const island=q.open();
  const city=new BianliangTimeSystem({timeline:q.open()});
  const valley=q.open();
  for(let i=0;i<100;i++){island.sample();scroll.sample();valley.sample();city.update(.033);}
  assert.equal(city.hour,10.5);
  assert.equal(q.writes(),1);
  q.pass(60*1000*39.5);
  assert.equal(clockLabel(city.update(.003)),'元年春 · 正月初三 02:00');
  assert.equal(clockLabel(q.open().sample()),clockLabel(city.getSnapshot()));
  assert.equal(city.getSnapshot().phase,'deep_night');
  assert.equal(q.writes(),1);
});

test('切换时辰只向前，跨过子夜、入睡、倍速和定格能同步到已开启的其他世界',()=>{
  const q=setup(),clock=q.open(),city=new BianliangTimeSystem({timeline:q.open()});
  clock.setHour(23.8);q.update();
  city.update(.018);
  city.cycleNextPreset();q.update();
  assert.equal(clockLabel(clock.sample()),'元年春 · 正月初二 05:45');
  city.setHour(22.5);q.update();
  assert.equal(clockLabel(clock.setHour(6.5,{next:true})),'元年春 · 正月初三 06:30');
  clock.cycleRate();q.update();q.pass(30_000);
  assert.equal(clockLabel(city.update(.016)),'元年春 · 正月初三 08:30 · 4×');
  city.cycleTimeScale();q.update();q.pass(9_000_000);
  assert.equal(clockLabel(q.open().sample()),'元年春 · 正月初三 08:30 · 定格');
  assert.equal(clockLabel(clock.sample()),'元年春 · 正月初三 08:30 · 定格');
  clock.setRate(1);q.update();q.pass(60_000);
  assert.equal(clockLabel(city.update(.016)),'元年春 · 正月初三 09:30');
  clock.dispose();
});

test('不可写、损坏存档和系统时钟回拨不会打断本次游览',()=>{
  const q=setup();
  q.records.set(CLOCK_KEY,'{"at":false,"hours":-1}');
  const clock=q.open();
  q.pass(2000);
  const t=clock.sample();
  q.pass(-1000);
  assert.deepEqual(clock.sample(),t);
  const broken=createWorldTime({storage:{getItem(){throw Error()},setItem(){throw Error()}},now:()=>0});
  assert.equal(clockLabel(broken.advance(3)),'元年春 · 正月初一 12:30');
  assert.equal(clockLabel(broken.setHour(NaN)),'元年春 · 正月初一 12:30');
});

test('龙谷御剑保持夜色和月光，演出每九十秒循环时不再黑场',()=>{
  function lightAt(h){
    const s={tint:[1,1,1],shaft:.6,cool:.1,flash:0,gloom:0,duskK:1};
    const post={fade:0,white:1};
    valleyLight(h,s,post);
    assert.equal(post.fade,1);
    assert.equal(post.white,0);
    assert.equal(s.duskK,0);
    return s;
  }
  const day=lightAt(12),night=lightAt(23);
  assert.equal(day.night,0);
  assert.equal(night.night,1);
  assert.ok(night.tint[2]>night.tint[0]);
  assert.ok(lightAt(18).dusk>.6);
  assert.ok(night.shaft<day.shaft);
});

test('同一分钟点两次时辰不会跳日，明确选下一天仍可跨过子夜',()=>{
  const q=setup(),clock=q.open();
  clock.setHour(21);
  q.pass(48);
  assert.equal(clockLabel(clock.setHour(21)),'元年春 · 正月初一 21:00');
  assert.equal(clockLabel(clock.setHour(21,{next:true})),'元年春 · 正月初二 21:00');
});
