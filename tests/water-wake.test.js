import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightEffects } from '../src/effects.js';
import { sampleRiverSurfaceY, createDefaultWakeTrail, WAKE_TRAIL_LENGTH } from '../src/river.js';

test('江面波高采样与尾迹缓冲初始化连续稳定', () => {
  const y0 = sampleRiverSurfaceY(-320, 20, 0);
  const y1 = sampleRiverSurfaceY(-320, 20, 1.5);
  assert.ok(Number.isFinite(y0) && y0 > -0.15 && y0 < 0.05);
  assert.ok(Number.isFinite(y1) && Math.abs(y1 - y0) > 1e-4);

  const trail = createDefaultWakeTrail();
  assert.equal(trail.length, WAKE_TRAIL_LENGTH);
  assert.ok(trail.every(item => item.w === 0));
});

test('双人疾飞时罡气沿剑脊离开脸部，独行恢复原有护体气罩', () => {
  const fx=new FlightEffects(new THREE.Scene(),()=>0);
  const player={position:[0,40,0],velocity:[0,0,-95],yaw:0,pitch:0,bank:0,boosting:true};
  for(let i=0;i<48;i++){
    fx.update(1/30,i/30,{player},{shared:true});
    if(i<12)continue;
    assert.ok(fx.qiShield.visible);
    assert.ok(fx.qiShield.position.y-40+1.3*fx.qiShield.scale.y<.8);
    for(const {mesh} of fx.qiRings){
      assert.ok(mesh.visible&&mesh.position.z>.5);
      assert.ok(mesh.position.y-40+mesh.scale.y<.9);
    }
  }
  fx.update(.04,1.64,{player});
  assert.equal(fx.qiShield.scale.y,1);
  assert.equal(fx.qiShield.position.y,40.86);
  assert.equal(fx.origin.z,0);
});

test('低空悬停水面时生成同心镇水涟漪且不误触发高速破浪水幕', () => {
  const scene = new THREE.Scene();
  const effects = new FlightEffects(scene, () => -4.2);
  const player = {
    position: [0, 2.0, 0],
    velocity: [0, 0, 0],
    yaw: 0,
    pitch: 0,
    bank: 0,
    boosting: false,
  };

  for (let i = 0; i < 25; i++) {
    effects.update(0.04, i * 0.04, { player });
  }

  assert.equal(effects.rippleMesh.visible, true, '悬停水面应显示剑气镇水涟漪');
  assert.equal(effects.rippleMode.getX(0), 0, '悬停涟漪应为 360° 同心环模式 (mode=0)');
  assert.equal(effects.sprayWings.visible, false, '静止悬停不应拉出高速破浪水幕');
  assert.equal(effects.waterWake.visible, false, '静止悬停不应拉出长条 V 字尾迹');
  for(let i=25;i<245;i++){
    effects.update(.04,i*.04,{player});
    assert.equal(effects.mist.visible, false, '静水上方悬停不产生悬浮的白色水雾');
    const alphas=effects.rippleOpacity.array;
    assert.ok(alphas.reduce((a,b)=>a+b,0)<.21,'悬停波峰叠加后过曝');
    assert.ok(alphas.filter(x=>x>.001).length<=4);
  }
});

test('低空冲刺掠水 (96~130m/s) 保持连续 V 字尾迹、立体双翼水幕与飞沫且不丢段', () => {
  const scene = new THREE.Scene();
  const effects = new FlightEffects(scene, () => -5.0);
  const player = {
    position: [0, 1.95, 0],
    velocity: [0, 0, -110],
    yaw: 0,
    pitch: 0,
    bank: 0.25,
    boosting: true,
  };

  // 模拟可能触发旧版 >5m 断流 bug 的帧步长 (dt = 0.055s -> 单步位移 6.05m)
  let t = 0;
  for (let i = 0; i < 18; i++) {
    const dt = 0.055;
    t += dt;
    player.position[2] -= 110 * dt;
    effects.update(dt, t, { player });
  }

  assert.equal(effects.waterWake.visible, true, '高速冲刺掠水时 V 字分波尾迹必须持续可见');
  assert.ok(effects.waterWake.geometry.drawRange.count >= 18 * 8, '高速冲刺尾迹顶点不应被跳过');
  assert.equal(effects.sprayWings.visible, true, '贴水疾飞应掀开双翼立体飞浪水幕');
  assert.ok(effects.sprayWings.geometry.drawRange.count > 400, '双翼水幕网格应完整展开');
  assert.equal(effects.mist.visible, true, '高速掠水应激发抛物线飞沫水珠与水雾');
  assert.equal(effects.rippleMesh.visible, true, '高速掠水应生成向后展开的激波弦弧');
  assert.equal(effects.rippleMode.getX(0), 1, '高速掠水涟漪应处于定向凯尔文激波模式 (mode=1)');
});

test('陆地上空低飞不会误触发水面尾迹或水幕', () => {
  const scene = new THREE.Scene();
  const effects = new FlightEffects(scene, () => 4.5);
  const player = {
    position: [0, 5.8, 0],
    velocity: [0, 0, -48],
    yaw: 0,
    pitch: 0,
    bank: 0,
    boosting: false,
  };

  for (let i = 0; i < 15; i++) {
    player.position[2] -= 48 * 0.03;
    effects.update(0.03, i * 0.03, { player });
  }

  assert.equal(effects.waterWake.visible, false);
  assert.equal(effects.sprayWings.visible, false);
  assert.equal(effects.rippleMesh.visible, false);
});

