import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarDay,DAYS_PER_YEAR,TERMS,solarHour,lunarAngle,nextDate} from '../src/world-calendar.js';
import {createWorldTime,clockLabel,CLOCK_KEY} from '../src/world-time.js';
import {BianliangTimeSystem} from '../src/bianliang-time-system.js';
import {valleyLight} from '../src/valley/daylight.js';

test('画历一纪的每年有四季、十二月和二十四节气，子夜换月、入季、换年',()=>{
  const names=new Set();
  for(let year=1;year<=60;year++){
    const days=new Set(),months=new Set(),terms=new Set(),seasons=new Set();
    for(let d=1;d<=360;d++){
      const cal=calendarDay((year-1)*DAYS_PER_YEAR+d);
      assert.equal(cal.year,year);
      assert.equal(cal.dayOfYear,d);
      assert.equal(cal.dayOfMonth,(d-1)%30+1);
      assert.equal(cal.termDay,(d-1)%15+1);
      assert.equal(cal.term,TERMS[(d-1)/15|0]);
      days.add(cal.dateLabel);months.add(cal.month);seasons.add(cal.season);terms.add(cal.term);names.add(cal.cycle);
    }
    assert.deepEqual([days.size,months.size,seasons.size,terms.size],[360,12,4,24]);
  }
  assert.equal(names.size,60);
  assert.equal(calendarDay(21601).cycle,'甲子');
  for(const [day,term,date] of [
    [1,'立春','元年春 · 正月初一'],[30,'雨水','元年春 · 正月三十'],[31,'惊蛰','元年春 · 二月初一'],
    [91,'立夏','元年夏 · 四月初一'],[181,'立秋','元年秋 · 七月初一'],[271,'立冬','元年冬 · 十月初一'],
    [360,'大寒','元年冬 · 腊月三十'],[361,'立春','二年春 · 正月初一'],[3601,'立春','十一年春 · 正月初一'],
  ]){
    assert.equal(calendarDay(day).term,term);
    assert.equal(calendarDay(day).dateLabel,date);
  }
  assert.equal(calendarDay(225).festival,'中秋');
});

test('旧存档的累计小时直接接上画历，离线跨年、倍速跨季且不重置锚点',()=>{
  let t=1e9;
  const records=new Map([[CLOCK_KEY,JSON.stringify({at:t,hours:360*24-1,speed:4})]]);
  const open=()=>createWorldTime({now:()=>t,storage:{getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v)}});
  const c=open();
  assert.equal(c.sample().calendar.festival,'除夕');
  t+=15000;
  assert.equal(clockLabel(c.sample()),'二年春 · 正月初一 00:00 · 4×');
  t+=90*24*15000;
  assert.equal(open().sample().calendar.term,'立夏');
  c.setRate(0);
  t+=1080*24*60000;
  assert.equal(open().sample().day,451);
  assert.equal(open().sample().timeScale,0);
});

test('节令预览只向前，保留原时刻与定格，过期预览不能偷跳到明年',()=>{
  const c=createWorldTime({now:()=>1e9});
  c.setRate(0);
  for(const target of [0,1,2.5,NaN,Infinity,362])assert.equal(c.advanceToDay(target,1),null);
  assert.equal(nextDate(1,1,1),361);
  assert.equal(nextDate(360,1,1),361);
  assert.equal(nextDate(360,12,30),720);
  assert.throws(()=>nextDate(1,2,31));
  const date=nextDate(1,8,15);
  const snap=c.advanceToDay(date,1);
  assert.equal(snap.day,225);
  assert.equal(snap.calendar.festival,'中秋');
  assert.equal(snap.hour,9.5);
  assert.equal(snap.timeScale,0);
  assert.equal(c.advanceToDay(361,1),null);
  assert.deepEqual(c.sample(),snap);
});

test('夏至与冬至改变四境日照，时辰和汴京营生照旧',()=>{
  const summer=calendarDay(136),winter=calendarDay(316);
  const city=new BianliangTimeSystem({startDay:136,startHour:18.75});
  const dusk=city.getSnapshot();
  city.day=316;
  const night=city.getSnapshot();
  assert.equal(night.phase,dusk.phase);
  assert.equal(night.clockStr,dusk.clockStr);
  assert.ok(night.nightFactor>dusk.nightFactor);
  const valley=cal=>{
    const light={tint:[1,1,1],shaft:.5,cool:0,flash:0,gloom:0};
    valleyLight(18.75,light,{},cal);
    return light.night;
  };
  assert.ok(valley(winter)>valley(summer));
  assert.ok(solarHour(6,summer)>solarHour(6,winter));
  assert.ok(solarHour(18,summer)<solarHour(18,winter));
  for(const date of [summer,winter]){
    assert.equal(solarHour(12,date),12);
    for(let h=0;h<24;h+=.125)assert.ok(solarHour(h+.125,date)>solarHour(h,date));
  }
});

test('月相与日历同源，初八右明、十五满月、廿三左明，跨月和跨年无跳变',()=>{
  const phase=(d,h=21)=>lunarAngle(calendarDay(d),h);
  const city=new BianliangTimeSystem({startHour:21});
  for (const [d,label,angle] of [[1,'朔月',0],[8,'上弦',.5],[15,'满月',1],[23,'下弦',1.5],[225,'满月',1]]){
    assert.equal(calendarDay(d).moon,label);
    assert.ok(Math.abs(phase(d)-angle*Math.PI)<1e-7);
    city.day=d;
    const light={tint:[1,1,1],shaft:1,cool:0,flash:0,gloom:0};
    valleyLight(21,light,{},calendarDay(d));
    assert.equal(light.moonAngle,phase(d));
    assert.equal(city.sampleAtmosphere().moonAngle,phase(d));
  }
  for(let d=1;d<=360;d++){
    for(const component of [Math.cos,Math.sin]){
      assert.ok(Math.abs(component(phase(d,23.999))-component(phase(d+1,0)))<.00002);
    }
  }
});

test('物候随日子渐变，夏荷、秋叶、冬枝各有时节，换年不跳色',()=>{
  const at=day=>calendarDay(day).growth;
  assert.equal(at(1).bloom,1);
  assert.equal(at(136).green,1);
  assert.equal(at(136).lotus,1);
  assert.equal(at(226).autumn,1);
  assert.equal(at(316).winter,1);
  assert.equal(at(316).lotus,0);
  for(let d=1;d<=360;d++) {
    const now=at(d),next=at(d+1);
    for(const key of Object.keys(now)){
      assert.ok(now[key]>=0&&now[key]<=1);
      assert.ok(Math.abs(now[key]-next[key])<.12);
    }
  }
});
