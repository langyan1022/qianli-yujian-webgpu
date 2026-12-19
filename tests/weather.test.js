import {calendarDay} from '../src/world-calendar.js';
import {weatherAt} from '../src/weather/almanac.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Simulation } from '../src/simulation.js';
import { createRoofMap } from '../src/weather/roof-map.js';
import { createSnowTracks } from '../src/weather/snow-tracks.js';
import { createWeatherSystem, WEATHER_MODE_ORDER } from '../src/weather-system.js';

const near = (a,b) => assert.ok(Math.abs(a-b) < .05, `${a} ≠ ${b}`);

test('shelter map respects rotated eaves, bridge decks, overlapping roofs and scroll jumps', () => {
  const roofs = createRoofMap();
  const sim = new Simulation([
    {type:'obb',cx:-32,cz:24,hx:6,hz:1.5,yaw:Math.PI/4,minY:6,maxY:10,tag:'landmark-roof'},
    {type:'box',min:[-33,8,23],max:[-31,12,25],tag:'landmark-canopy'},
    {type:'box',min:[1,3,0],max:[9,3.06,3],isBridgeDeck:true},
    {type:'box',min:[9,1,9],max:[9.16,11,9.16],tag:'post'},
  ]);
  assert.equal(roofs.update(sim,0,0),true);
  assert.equal(roofs.update(sim,1,-1),false);
  near(roofs.heightAt(-32,24),8.035);
  near(roofs.heightAt(-29,21),6.035);
  near(roofs.heightAt(3,2),3.028);
  assert.equal(roofs.heightAt(-29,27),-Infinity);
  assert.equal(roofs.heightAt(9.1,9.1),-Infinity);
  assert.equal(roofs.update(sim,7,-7),true);
  near(roofs.heightAt(-29,21),6.035);
  assert.equal(roofs.update(sim,4470,940),true);
  assert.equal(roofs.heightAt(-29,21),-Infinity);
  assert.equal(roofs.heightAt(4438,964),-Infinity);
});

function fixture() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdcd3b6,420,3500);
  const rendering = {sun:{intensity:2.4}};
  const sim = new Simulation([{type:'box',min:[-4,5,-4],max:[4,8,4],tag:'landmark-roof'}]);
  const weather = createWeatherSystem({scene,rendering,sim,groundAt:()=>2});
  return {weather,scene,rendering};
}

test('cloud banks and snow are distinct from mist and liquid rain, including at night', () => {
  const {weather,scene,rendering} = fixture();
  assert.deepEqual(WEATHER_MODE_ORDER.slice(2,5),['mist','cloud','snow']);
  weather.setWeather('mist',{immediate:true});
  weather.update(0,[0,2,0]);
  const far = scene.fog.far;
  weather.setWeather('cloud',{immediate:true});
  weather.update(0,[0,2,0]);
  assert.ok(scene.fog.far < far);
  assert.equal(weather.getState().cloud,1);
  assert.equal(weather.getState().rain,0);
  assert.equal(weather.snowMesh.visible,false);
  weather.setWeather('snow',{immediate:true,lockAuto:true});
  weather.update(0,[0,2,0]);
  const s = weather.getState();
  assert.equal(s.autoCycle,false);
  assert.equal(s.snow,1);
  assert.ok(s.snowCover > .76);
  assert.equal(s.sheltered,true);
  assert.equal(s.inRain,false);
  assert.equal(weather.getRainIntensityAt(0,0),0);
  assert.ok(rendering.sun.intensity < 1.8);
  assert.equal(weather.rainMesh.visible,false);
  assert.equal(weather.splashMesh.visible,false);
  assert.equal(weather.snowMesh.visible,true);
  scene.fog.color.setHex(0x11273d);
  weather.syncBaseFog();
  weather.update(.05,[5,2,0]);
  assert.equal(weather.getState().sheltered,false);
  assert.ok(scene.fog.color.r < .09);
  weather.update(.05,[0,10,0]);
  assert.equal(weather.getState().sheltered,false);
});

test('accumulation, thaw and auto weather pause cleanly', () => {
  const {weather,scene} = fixture();
  const pos = [15,2,22];
  const tick = n => {for(let i=0;i<n;i++)weather.update(.1,pos);return weather.getState();};
  weather.setWeather('snow',{lockAuto:true});
  const first = tick(9);
  assert.ok(first.snow > first.snowCover && first.snow < .99);
  const accumulated = tick(165);
  assert.ok(accumulated.snowCover > .7);
  weather.update(0,pos);
  assert.deepEqual(weather.getState(),accumulated);
  weather.setWeather('clear');
  const thaw = tick(37);
  assert.ok(thaw.snow < .15 && thaw.snowCover > .32);
  assert.equal(thaw.autoCycle,false);
  assert.ok(tick(510).snowCover < .025);
  weather.setWeather('clear',{immediate:true});
  weather.update(0,pos);
  assert.equal(scene.fog.far,3500);
  assert.equal(weather.snowMesh.visible,false);
  weather.setWeather('auto');
  assert.equal(weather.getState().autoCycle,true);
  const manual=weather.cycleWeather();
  assert.equal(manual.mode,'windy');
});

test('snow records planted boots only, clears tracks on thaw and never bridges a teleport', () => {
  const map = createSnowTracks();
  const open = {heightAt:()=>-Infinity};
  const eaves = {heightAt:()=>7};
  const player = new THREE.Group();
  const soles = [-.1,.1].map(x=>{
    const bone = new THREE.Group();
    bone.position.x = x;
    player.add(bone);
    const points = [-.045,.045].flatMap(a=>[-.116,.141].map(b=>new THREE.Vector3(a,0,b)));
    return {bone,points};
  });
  player.userData.hero = {motion:{soles},footSurfaceYAt:()=>3};
  player.position.set(178,3,756);
  const tick = (walking=true,sky=open,cover=1,dt=.05)=>map.update(dt,player,walking,cover,1,sky);
  tick(false);
  tick(true,eaves);
  assert.equal(map.count,0);
  soles[0].bone.position.y = .153;
  tick();
  assert.equal(map.count,1);
  assert.ok(map.map.image.data.some(x=>x>160));
  for(let i=0;i<10;i++)tick();
  assert.equal(map.count,1);
  soles[0].bone.position.y = 0;
  tick();
  assert.equal(map.count,2);
  player.position.z += .692;
  tick(true,open,1,0);
  assert.equal(map.count,2);
  tick();
  assert.equal(map.count,4);
  player.position.x = 4420;
  tick();
  assert.equal(map.count,2);
  tick(true,open,0);
  assert.equal(map.count,0);
  assert.equal(map.map.image.data.some(Boolean),false);
  tick();
  tick(false,open,1,29);
  assert.equal(map.count,0);
  assert.equal(map.map.image.data.some(Boolean),false);
});

test('自动天象随画历走，盛夏不落雪，清明有雨，大雪下雪，中秋夜放晴',()=>{
  const stamp=(day,hour)=>({day,hour,calendar:calendarDay(day)});
  for(const city of [false,true]){
    let snow=0,heavy=[0,0,0,0];
    for(let d=1;d<=720;d++)for(let h=0;h<24;h+=2){
      const here=stamp(d,h);
      const mode=weatherAt(here,city);
      assert.equal(mode,weatherAt(stamp(d,h+1.997),city));
      assert.ok(WEATHER_MODE_ORDER.includes(mode));
      if(city)assert.ok(!mode.startsWith('localized'));
      if(mode==='snow'){
        assert.equal(here.calendar.season,'winter');
        snow++;
      }
      if(mode.endsWith('heavy'))heavy[here.calendar.seasonIndex]++;
    }
    assert.ok(snow>300);
    assert.ok(heavy[1]>heavy[0]*2&&heavy[1]>heavy[2]*2);
    assert.equal(weatherAt(stamp(61,10),city),'global-light');
    assert.equal(weatherAt(stamp(301,10),city),'snow');
    assert.equal(weatherAt(stamp(225,21),city),'clear');
  }
});

test('天象跟随跨季跳转并尊重玩家固定值，定格后不按现实秒数重新抽天气',()=>{
  const {weather}=fixture();
  const tick=(day,hour=9.5)=>weather.update(.1,[5,2,0],{stamp:{day,hour,calendar:calendarDay(day)}});
  tick(1);
  assert.equal(weather.getState().mode,'clear');
  tick(301);
  assert.equal(weather.getState().mode,'snow');
  for(let i=0;i<1500;i++)tick(301);
  assert.equal(weather.getState().mode,'snow');
  weather.setWeather('mist',{immediate:true,lockAuto:true});
  tick(361);
  assert.equal(weather.getState().mode,'mist');
  weather.setWeather('auto');
  assert.equal(weather.getState().mode,'clear');
  tick(421);
  assert.equal(weather.getState().mode,'global-light');
});
