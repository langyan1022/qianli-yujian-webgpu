import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { SCENERY } from '../src/config.js';
import { Simulation } from '../src/simulation.js';

const scene = new THREE.Scene();
const world = createWorld(scene, { detailScale: 1 });
const heightfields = world.colliders.filter(c => c.type === 'heightfield');
const groundAt = (x, z) => {
  let h = 0;
  for (const hf of heightfields) {
    if (x >= hf.min[0] && x <= hf.max[0] && z >= hf.min[2] && z <= hf.max[2]) {
      const y = hf.heightAt(x, z);
      if (Number.isFinite(y) && y > h) h = y;
    }
  }
  return h;
};

test('三大城池城墙、角楼与城门上额在 130m/s 破空极速下 100% 阻挡穿墙', () => {
  const sim = new Simulation(world.colliders);
  sim.setOverdriveUnlocked(true);

  const wallProbes = [
    // 云朔山城：西城墙在 x≈-2743.5 (z=-1550)，从城外 x=-2766 向东 (+X) 极速撞墙
    {
      name: '云朔山城西城墙',
      start: [-2766, groundAt(-2743.5, -1550) + 2.4, -1550],
      yaw: Math.PI * 0.5,
      axis: 0,
      limit: -2738,
      dir: 1,
    },
    // 云朔山城：北城墙在 z=-1784，从城内 z=-1764 向北 (-Z) 极速撞墙
    {
      name: '云朔山城北城墙',
      start: [-2670, groundAt(-2670, -1784) + 2.4, -1764],
      yaw: 0,
      axis: 2,
      limit: -1788,
      dir: -1,
    },
    // 云朔山城：西南角楼在 [-2730, -1448]，从西侧外向东 (+X) 极速撞角楼
    {
      name: '云朔山城西南角楼',
      start: [-2754, groundAt(-2730, -1448) + 2.6, -1448],
      yaw: Math.PI * 0.5,
      axis: 0,
      limit: -2724,
      dir: 1,
    },
    // 锦溪州城：北城墙在 z=816，从城外 z=798 向南 (+Z) 极速撞墙
    {
      name: '锦溪州城北城墙',
      start: [4210, 6.0, 798],
      yaw: Math.PI,
      axis: 2,
      limit: 822,
      dir: 1,
    },
    // 锦溪州城：西城墙在 x=4128，从城外 x=4110 向东 (+X) 极速撞墙
    {
      name: '锦溪州城西城墙',
      start: [4110, 6.0, 960],
      yaw: Math.PI * 0.5,
      axis: 0,
      limit: 4134,
      dir: 1,
    },
    // 锦溪州城：北水门门楼上层（拱洞上方 y=6.5），绝不能穿墙而入
    {
      name: '锦溪州城北水门门额城楼',
      start: [4360, 6.5, 798],
      yaw: Math.PI,
      axis: 2,
      limit: 822,
      dir: 1,
    },
    // 清溪县城：北城墙在 z=804，从城外 z=788 向南 (+Z) 极速撞墙
    {
      name: '清溪县城北城墙',
      start: [120, 4.2, 788],
      yaw: Math.PI,
      axis: 2,
      limit: 808,
      dir: 1,
    },
    // 清溪县城：西城墙在 x=76，从城外 x=60 向东 (+X) 极速撞墙
    {
      name: '清溪县城西城墙',
      start: [60, 4.2, 850],
      yaw: Math.PI * 0.5,
      axis: 0,
      limit: 80,
      dir: 1,
    },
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
    // 连续高速冲刺撞墙 1.5 秒，绝不能穿到墙另一侧！
    for (let i = 0; i < 45; i++) {
      sim.update(1 / 30, { forward: 1, boost: true });
    }
    const coord = p.position[probe.axis];
    const passed = probe.dir > 0 ? coord > probe.limit : coord < probe.limit;
    assert.equal(passed, false, `${probe.name} 发生穿墙：终点坐标=${coord.toFixed(2)}，越过墙体极限=${probe.limit}`);
  }
});

test('主角嵌入主桥甲板、斜坡、桥底、桥墩及清溪虹桥内部时可自动平滑脱困，绝不卡死在桥梁中', () => {
  const sim = new Simulation(world.colliders);
  const bz = SCENERY.bridge.z;
  const trapPositions = [
    { name: '主桥中央木桥甲板内部', pos: [-310, 6.2, bz] },
    { name: '主桥西坡桥面内部', pos: [-348, 4.3, bz] },
    { name: '主桥桥底与甲板夹缝', pos: [-310, 4.5, bz] },
    { name: '主桥水中木桥墩内部', pos: [-325, 3.2, bz + 1.3] },
    { name: '清溪县城汴水虹桥拱顶内部', pos: [138, 4.1, 886] },
  ];

  for (const item of trapPositions) {
    const p = sim.state.player;
    p.position = [...item.pos];
    p.velocity = [0, 0, 0];
    p.yaw = Math.PI * 0.5;
    p.pitch = 0;
    sim.forwardSpeed = 0;
    // 确认初始位置确实处于碰撞嵌入状态
    assert.ok(sim.contactAt(p.position), `${item.name} 测试点 ${JSON.stringify(item.pos)} 应处于桥梁碰撞体内`);
    // 玩家仅按住前飞 W（即使未手动按空格升高）连续 0.6 秒，必须自动脱困并恢复自由飞行速度！
    for (let i = 0; i < 18; i++) {
      sim.update(1 / 30, { forward: 1 });
    }
    assert.equal(sim.contactAt(p.position), null, `${item.name} 脱困失败，仍处于碰撞体内：${JSON.stringify(p.position)}`);
    assert.ok(p.speed > 5, `${item.name} 脱困后速度过低 (${p.speed.toFixed(2)})，存在卡死风险`);
  }

  // 即使按住悬停刹车 S，嵌入式微卡也必须平滑脱困
  const p = sim.state.player;
  p.position = [-310, 6.2, bz];
  p.velocity = [0, 0, 0];
  for (let i = 0; i < 6; i++) sim.update(1 / 30, { brake: true });
  assert.equal(sim.contactAt(p.position), null, '按住刹车悬停时未能从桥面自动脱困');

  // 低空顺主桥斜坡平飞可顺滑抬升飞越拱桥，绝不卡死在阶梯桥面上
  const rampStartY = groundAt(-374, bz) + 0.9;
  p.position = [-374, rampStartY, bz];
  p.velocity = [0, 0, 0];
  p.yaw = Math.PI * 0.5;
  p.pitch = 0;
  sim.forwardSpeed = 24;
  for (let i = 0; i < 120; i++) {
    sim.update(1 / 30, { forward: 1 });
  }
  assert.ok(p.position[0] > -260, `低空飞越主桥斜坡时疑似受阻：终点 x=${p.position[0].toFixed(2)}, y=${p.position[1].toFixed(2)}`);
  assert.equal(sim.contactAt(p.position), null, '飞越主桥后应完全处于自由空间');
});
