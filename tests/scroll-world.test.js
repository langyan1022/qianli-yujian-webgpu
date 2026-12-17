import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWorld } from '../src/world.js';
import { SCROLL, scrollToWorldX, scrollDepthToWorldZ, scrollBackdropMasses, scrollExtendedMasses, scrollPositionAt } from '../src/scroll-world.js';
import {quayPoint,wharf,wharfHeight,tideStep} from '../src/world/fishing-plan.js';
import { SCROLL_SITES } from '../src/scroll-sites.js';
import { insideCollider, Simulation } from '../src/simulation.js';
import { createCodex } from '../src/scroll-codex.js';
import { SCROLL_SEGMENTS } from '../src/scroll-profile.js';

const world = createWorld(new THREE.Scene(), {textures: false});
const scene = world.root;

function findCoastlineHoles(surface) {
  const geometry = surface.mesh.geometry, positions = geometry.attributes.position, index = geometry.index, edges = new Map();
  for (let face = 0; face < index.count; face += 3) {
    const ids = [index.getX(face), index.getX(face + 1), index.getX(face + 2)];
    for (let side = 0; side < 3; side++) {
      const a = ids[side], b = ids[(side + 1) % 3], key = a < b ? `${a},${b}` : `${b},${a}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  let holes = 0;
  for (const [edge, count] of edges) {
    if (count !== 1) continue;
    const [a, b] = edge.split(',').map(Number);
    if (positions.getY(a) >= -14.1 || positions.getY(b) >= -14.1) holes++;
  }
  return holes;
}

test('画卷横坐标与世界坐标一一对应', () => {
  assert.equal(SCROLL.worldFrom, -9000);
  assert.equal(SCROLL.worldTo, 9000);
  assert.ok(Math.abs(scrollToWorldX(SCROLL.scrollFrom) + 9000) < 1e-6);
  assert.ok(Math.abs(scrollToWorldX(SCROLL.scrollTo) - 9000) < 1e-6);
  const middle = scrollToWorldX((SCROLL.scrollFrom + SCROLL.scrollTo) / 2);
  assert.ok(Math.abs(middle) < 1e-6);
  assert.ok(scrollDepthToWorldZ(0) < -1000 && scrollDepthToWorldZ(1) > 400);
  assert.throws(() => scrollToWorldX(Number.NaN));
});

test('远山天际线覆盖全卷且分布在整个画卷轴上', () => {
  const masses = scrollBackdropMasses();
  assert.ok(masses.length >= 58, '远山需要覆盖全卷');
  const xs = masses.map(mass => mass.x);
  assert.ok(Math.min(...xs) < -3000 && Math.max(...xs) > 3000, '远山必须铺满整个画卷轴');
  for (const mass of masses) {
    assert.ok(Number.isFinite(mass.x) && Number.isFinite(mass.z) && Number.isFinite(mass.height));
    assert.ok(mass.height >= 30 && mass.height <= 430);
    assert.ok(mass.z < -400 && mass.z > -1100);
    assert.ok(mass.pale === true);
  }
});

test('画卷内容数据覆盖村庄、亭台、桥、船与飞泉', () => {
  const kinds = new Set(SCROLL_SITES.map(site => site.kind));
  for (const kind of ['village', 'estate', 'pavilion', 'bridge', 'boat', 'waterfall']) assert.ok(kinds.has(kind), `缺少 ${kind}`);
  for (const site of SCROLL_SITES) {
    assert.ok(Number.isFinite(site.scrollX));
    assert.ok(site.scrollX > SCROLL.scrollFrom && site.scrollX < SCROLL.scrollTo);
    assert.ok(Number.isFinite(site.depth) && site.depth > 0 && site.depth <= 1);
  }
});

test('画卷还原的村庄建在干燥地面并接入道路', () => {
  const { scroll, groundAt, buildings, roads } = world.landscape;
  assert.ok(scroll.settlements.villages + scroll.settlements.estates >= 20, '至少建成 20 处村庄');
  assert.ok(scroll.settlements.houses >= 80, '至少建成 80 栋房屋');
  assert.ok(scroll.placedSites.length >= 20);
  for (const site of scroll.placedSites) {
    if (!['village', 'estate'].includes(site.kind)) continue;
    assert.ok(groundAt(site.x, site.z) > .6, '村庄中心必须位于干燥地面');
  }
  assert.ok(roads.length > 40);
  for (const road of roads) {
    for (const point of road.samples) assert.ok(point[1] > .3, '道路截面必须高于水面');
  }
  assert.ok(buildings.length >= 150);
});

test('画卷还原的桥、船、飞泉与柳岸都进入场景', () => {
  const { scroll, willows } = world.landscape;
  assert.ok(scroll.settlements.pavilions >= 8);
  assert.ok(scroll.settlements.bridges >= 5);
  assert.ok(scroll.settlements.boats >= 8);
  assert.ok(scroll.settlements.waterfalls >= 3);
  assert.ok(willows.count >= 120);
  assert.ok(world.boats.length >= 29);
  const willowMesh = scene.getObjectByName('willow-trunks');
  assert.ok(willowMesh?.isInstancedMesh);
  assert.equal(willowMesh.count, willows.count);
});

test('画卷进度提示按世界位置给出分段与百分比', () => {
  const start = scrollPositionAt(SCROLL.worldFrom);
  assert.equal(start.fraction, 0);
  assert.equal(start.section, '卷首群峰');
  const end = scrollPositionAt(SCROLL.worldTo);
  assert.equal(end.fraction, 1);
  assert.equal(end.section, '卷尾人家');
  const middle = scrollPositionAt(0);
  assert.ok(middle.fraction > .45 && middle.fraction < .55);
  assert.ok(middle.section.length > 0);
  assert.equal(scrollPositionAt(-99999).fraction, 0);
  assert.equal(scrollPositionAt(99999).fraction, 1);
});

test('水村建在水面上，渔梁、水田与耕牛进入场景', () => {
  const { scroll, groundAt } = world.landscape;
  const waterVillages = scroll.placedSites.filter(site => site.kind === 'water-village');
  assert.ok(waterVillages.length >= 6, '缺少水上村舍');
  for (const site of waterVillages) assert.ok(groundAt(site.x, site.z) < -.2, '水上村舍必须架在水面上');
  assert.ok(scroll.settlements.weirs >= 2, '缺少渔梁');
  assert.ok(scroll.settlements.fieldSets >= 1, '缺少水田');
  assert.ok(scroll.settlements.oxen >= 2, '缺少耕牛');
});

test('水村的岸头、长廊、各户堂屋和登船踏步连通，门道留出主角通行宽度',()=>{
  const {sites}=world.fishingVillages;
  assert.equal(sites.length,world.landscape.scroll.placedSites.filter(p=>p.kind==='water-village').length);
  assert.ok(sites.length>=22&&sites.reduce((n,p)=>n+p.houses,0)>=65);
  for(const p of sites){
    const close=world.colliders.filter(b=>{
      if(b.type==='obb')return Math.hypot(b.cx-p.x,b.cz-p.z)<p.half+b.hx+b.hz+20;
      if(b.type!=='box')return false;
      const d=p.half+23;
      return b.min[0]<p.x+d&&b.max[0]>p.x-d&&b.min[2]<p.z+d&&b.max[2]>p.z-d;
    });
    function verify(u,v,y){
      const {x,z}=quayPoint(p,u,v),floor=world.surfaceYAt(x,z);
      const problem=()=>p.seed+' @ '+[u,v]+' height '+floor+' / '+y;
      assert.ok(Math.abs(floor-y)<.006,problem());
      for(const offset of [.605,1.264]){
        const pt=[x,floor+offset,z];
        const hit=close.find(b=>insideCollider(pt,b,.337));
        assert.ok(!hit,problem()+' '+(hit?.tag||''));
      }
    }
    assert.ok(world.landscape.groundAt(p.x,p.z)<-.2);
    for(let v=0;v<=p.end;v+=.137)verify(0,v,wharfHeight(p,v));
    const {x,z}=quayPoint(p,0,p.end+.284);
    assert.ok(Math.abs(world.surfaceYAt(x,z)-p.endY)<.167);
    for(let u=-p.half+.754;u<p.half-.753;u+=.207)verify(u,0,wharf.deck);
    for(const r of p.rooms){
      const bed=quayPoint(p,r.u,r.v);
      assert.ok(world.landscape.groundAt(bed.x,bed.z)<-.2);
      for(let v=0;v>r.v-1.25;v-=.144)verify(r.u,v,wharf.deck);
    }
    for(let v=0;v<4.91;v+=.071)verify(p.berth,v,tideStep(v));
  }
});

test('画卷上的每处村庄位置都建成房屋，水磨与廊桥进入场景', () => {
  const { scroll } = world.landscape;
  const villageSites = SCROLL_SITES.filter(site => site.kind === 'village' || site.kind === 'estate');
  const placed = new Set(scroll.placedSites.map(site => site.scrollX));
  const missing = villageSites.filter(site => !placed.has(site.scrollX));
  assert.equal(missing.length, 0, `仍有 ${missing.length} 处村庄位置未建成：${missing.map(site => site.scrollX).join(', ')}`);
  assert.ok(scroll.settlements.villages + scroll.settlements.estates + scroll.settlements.waterVillages >= 35);
  assert.ok(scroll.settlements.mills >= 1, '缺少水磨');
  assert.ok(scroll.settlements.longBridges >= 1, '缺少跨水长桥');
  assert.ok(scroll.settlements.boats >= 12, '船只记录分配不足');
});

test('水磨轮在合并静态几何后仍能转动', () => {
  const wheel = scene.getObjectByName('water-mill-wheel');
  assert.ok(wheel, '水磨轮必须保留在场景中');
  const spinner = wheel.children[0];
  const before = spinner.rotation.x;
  world.update(.5, 1, {});
  const after = spinner.rotation.x;
  assert.ok(after > before, '水磨轮必须随游戏时间转动');
  world.update(0, 1, {});
});

test('帆船、航行船与岸边渔夫进入场景', () => {
  const { scroll } = world.landscape;
  assert.ok(world.boats.length >= 35, '船只总数不足');
  const moving = world.boats.filter(boat => boat.userData.speed > 0);
  assert.ok(moving.length >= 20, '航行船只不足');
  assert.ok(world.boats.some(boat => boat.getObjectByName('boat-sail-rig')), '缺少帆船');
  assert.ok(scroll.settlements.fishermen >= 4, '缺少岸边渔夫');
});

test('画卷两端向外扩展出 18 公里长的地图，村庄与山体分散铺开', () => {
  const extended = scrollExtendedMasses();
  assert.ok(extended.length >= 20, '画卷两端缺少扩展山体');
  assert.ok(Math.min(...extended.map(mass => mass.x)) < -8000);
  assert.ok(Math.max(...extended.map(mass => mass.x)) > 8000);
  for (const mass of extended) {
    assert.ok(mass.pale !== true, '扩展山体应使用正常山色');
    assert.ok(mass.z > -1100 && mass.z < -250);
    assert.ok(mass.height > 20);
  }
  const villages = world.landscape.scroll.placedSites.filter(site => ['village', 'estate', 'water-village'].includes(site.kind));
  assert.ok(villages.length >= 33);
  assert.ok(villages.some(site => Math.abs(site.x) > 6000), '画卷两端的村庄应铺到扩展区域');
  assert.ok(villages.some(site => site.x < -4000) && villages.some(site => site.x > 4000));
  assert.ok(world.landscape.surfaces.length >= 150, '扩展后地表数量应明显增加');
});

test('景物线条合并不产生跨场景长线', () => {
  let maxSegment = 0;
  scene.traverse(object => {
    if (!object.isLineSegments) return;
    const attribute = object.geometry.attributes.position;
    for (let index = 0; index + 1 < attribute.count; index += 2) {
      const segment = Math.hypot(attribute.getX(index) - attribute.getX(index + 1), attribute.getY(index) - attribute.getY(index + 1), attribute.getZ(index) - attribute.getZ(index + 1));
      if (segment > maxSegment) maxSegment = segment;
    }
  });
  assert.ok(maxSegment < 80, `景物线条最长线段 ${maxSegment.toFixed(1)} 米，超过合理范围`);
});

test('长桥桥面有薄碰撞层、桥洞下方保持通行', () => {
  const bridges = world.landscape.scroll.placedSites.filter(site => site.kind === 'long-bridge');
  assert.ok(bridges.length >= 1, '缺少跨水长桥');
  for (const bridge of bridges) {
    const decks = world.colliders.filter(collider => collider.type === 'box'
      && collider.max[1] - collider.min[1] < 1.4
      && Math.hypot((collider.min[0] + collider.max[0]) / 2 - bridge.x, (collider.min[2] + collider.max[2]) / 2 - bridge.z) < 8);
    assert.ok(decks.length >= 1, '长桥缺少桥面碰撞盒');
    const deck = decks[0];
    const x = (deck.min[0] + deck.max[0]) / 2, z = (deck.min[2] + deck.max[2]) / 2;
    assert.equal(insideCollider([x, (deck.min[1] + deck.max[1]) / 2, z], deck), true, '桥面内部应被判定为实体');
    assert.equal(insideCollider([x, deck.min[1] - .6, z], deck), false, '桥洞下方必须空出来');
  }
});

test('从空中下降到长桥桥面会停在桥板上', () => {
  const bridges = world.landscape.scroll.placedSites.filter(site => site.kind === 'long-bridge');
  const decks = [];
  for (const bridge of bridges) for (const collider of world.colliders) {
    if (collider.type !== 'box' || collider.max[1] - collider.min[1] > 1.4) continue;
    if (Math.hypot((collider.min[0] + collider.max[0]) / 2 - bridge.x, (collider.min[2] + collider.max[2]) / 2 - bridge.z) < 8) decks.push(collider);
  }
  assert.ok(decks.length >= 1);
  const deck = decks[0], x = (deck.min[0] + deck.max[0]) / 2, z = (deck.min[2] + deck.max[2]) / 2;
  const sim = new Simulation(world.colliders);
  sim.state.player.position = [x, deck.max[1] + 6, z];
  sim.state.player.velocity = [0, 0, 0];
  let previous = Infinity, still = 0;
  for (let step = 0; step < 900; step++) {
    sim.update(1 / 60, {forward: 0, turn: 0, pitch: 0, lift: -1, boost: false, brake: false});
    const y = sim.state.player.position[1];
    if (Math.abs(y - previous) < 1e-4) { still += 1; if (still > 20) break; } else still = 0;
    previous = y;
  }
  const final = sim.state.player.position;
  assert.ok(final[1] > 1, '不应穿过桥面掉进水里');
  assert.ok(final[1] < deck.max[1] + 3, '应停在桥板高度附近');
  assert.ok(Math.abs(final[0] - x) < 3 && Math.abs(final[2] - z) < 3);
});

test('迎着房屋直飞会被挡住，不会穿墙', () => {
  const house = world.landscape.buildings.find(building => building.group.scale.x > .9);
  assert.ok(house, '缺少可用于碰撞检查的房屋');
  const scale = house.group.scale.x || 1, halfX = 2.3 * scale, halfZ = 1.8 * scale;
  const center = house.group.position;
  const sim = new Simulation(world.colliders);
  const startX = center.x, startZ = center.z + Math.max(halfX, halfZ) + 10;
  sim.state.player.position = [startX, 5, startZ];
  sim.state.player.yaw = Math.PI;
  sim.state.player.velocity = [0, 0, 0];
  for (let step = 0; step < 600; step++) sim.update(1 / 60, {forward: 1, turn: 0, pitch: 0, lift: 0, boost: false, brake: false});
  const final = sim.state.player.position;
  const inside = Math.abs(final[0] - center.x) < halfX && Math.abs(final[2] - center.z) < halfZ;
  assert.equal(inside, false, '人物不能停在房屋墙体内');
});

test('地标清册覆盖桥、亭台、渔梁、水田、飞泉与图鉴分类', () => {
  const kinds = new Set(world.landscape.scroll.placedSites.map(site => site.kind));
  for (const kind of ['village', 'estate', 'water-village', 'pavilion', 'bridge', 'long-bridge', 'mill', 'weir', 'field', 'waterfall']) assert.ok(kinds.has(kind), `缺少地标类型 ${kind}`);
  const codex = createCodex({sites: world.landscape.scroll.placedSites, storageKey: 'test-codex-world'});
  const snapshot = codex.snapshot();
  assert.ok(snapshot.groups.length >= 10, '图鉴分类不足');
  assert.ok(snapshot.total >= 60, '图鉴条目不足');
  assert.ok(snapshot.groups.every(group => group.total > 0));
});

test('新增远山与岛屿岸线在水线以上闭合', () => {
  for (const surface of world.landscape.surfaces) assert.equal(findCoastlineHoles(surface), 0, `岸线存在孔洞：${surface.x?.toFixed(0)}, ${surface.z?.toFixed(0)}`);
});

test('画卷还原后既有飞行路线仍然可用', async () => {
  const { createFlightRoutes } = await import('../src/routes.js');
  const routes = createFlightRoutes(world);
  assert.equal(routes.length, 3);
  for (const route of routes) assert.ok(route.course.length >= 5);
  for (const route of routes) for (const gate of route.course) {
    const ground = world.landscape.groundAt(gate.position[0], gate.position[2]);
    assert.ok(gate.position[1] > ground + 2.5, `光门 ${gate.id} 被地形侵入`);
  }
});







test('场景密度跟随画卷分段疏密', () => {
  const sites = world.landscape.scroll.placedSites;
  const rows = SCROLL_SEGMENTS.map(([from, to, worldX, topMedian, topMin, density]) => {
    const x0 = scrollToWorldX(from), x1 = scrollToWorldX(to);
    const count = sites.filter(site => site.x >= Math.min(x0, x1) && site.x <= Math.max(x0, x1)).length;
    return { density, count };
  });
  const median = [...rows].sort((a, b) => a.density - b.density)[Math.floor(rows.length / 2)].density;
  const average = list => list.reduce((sum, row) => sum + row.count, 0) / Math.max(1, list.length);
  const high = average(rows.filter(row => row.density >= median));
  const low = average(rows.filter(row => row.density < median));
  assert.ok(high > low * 1.1, '高密度江段应明显比稀疏段多地标');
  const kinds = new Set(sites.map(site => site.kind));
  for (const kind of ['ferry', 'field', 'weir', 'waterfall', 'long-bridge', 'estate', 'water-village']) assert.ok(kinds.has(kind), `缺少 ${kind}`);
});


test('远山高度跟随画卷主峰比例', () => {
  const masses = [...scrollBackdropMasses(), ...scrollExtendedMasses()];
  const bySegment = new Map();
  for (const mass of masses) {
    if (mass.scrollSegment === undefined) continue;
    if (!bySegment.has(mass.scrollSegment)) bySegment.set(mass.scrollSegment, []);
    bySegment.get(mass.scrollSegment).push(mass);
  }
  const rows = [...bySegment.entries()].map(([index, list]) => ({ topMin: SCROLL_SEGMENTS[index][4], maxHeight: Math.max(...list.map(mass => mass.height)) }));
  const average = list => list.reduce((sum, row) => sum + row.maxHeight, 0) / Math.max(1, list.length);
  const tall = average(rows.filter(row => row.topMin < .4));
  const short = average(rows.filter(row => row.topMin > .65));
  assert.ok(tall > short * 2, '主峰高的画卷段远山应明显更高');
  assert.ok(tall > 240 && short < 160);
});


test('画面地标按画心横坐标布置', () => {
  const placed = world.landscape.scroll.placedSites;
  let matched = 0;
  const offsets = [];
  const missingKinds = new Set();
  const placedKinds = new Set(placed.map(entry => entry.kind));
  for (const site of SCROLL_SITES) {
    const targetX = scrollToWorldX(site.scrollX);
    const nearest = placed
      .filter(entry => entry.kind === site.kind && Math.abs(entry.x - targetX) < 1200)
      .sort((a, b) => Math.abs(a.x - targetX) - Math.abs(b.x - targetX))[0];
    if (nearest) { matched += 1; offsets.push(Math.abs(nearest.x - targetX)); }
    if (!placedKinds.has(site.kind)) missingKinds.add(site.kind);
  }
  const coverage = matched / SCROLL_SITES.length;
  const meanOffset = offsets.reduce((sum, value) => sum + value, 0) / Math.max(1, offsets.length);
  assert.ok(coverage > .5, `画心地标覆盖率不足：${(coverage * 100).toFixed(1)}%`);
  assert.ok(meanOffset < 260, `地标横向误差过大：${Math.round(meanOffset)} 米`);
  assert.equal([...missingKinds].filter(kind => kind !== 'boat').length, 0, `有地标类型完全没有就位：${[...missingKinds].join('、')}`);
});






test('沿河行旅会走动，河道渡口与渔梁进入地标表', () => {
  assert.ok(world.riverWalkers.length >= 5, '沿河应有挑担行旅');
  const walker = world.riverWalkers[0];
  const before = walker.group.position.x;
  world.update(2, 0, {});
  assert.ok(Math.abs(walker.group.position.x - before) > 1, '行旅应沿河移动');
  const sites = world.landscape.scroll.placedSites;
  assert.ok(sites.some(site => site.kind === 'ferry'), '河道渡口应进入地标表');
  assert.ok(sites.some(site => site.kind === 'weir'), '河道渔梁应进入地标表');
});


test('河面竹筏会顺流漂动', () => {
  assert.ok(world.riverRafts.length >= 3, '河道应有竹筏');
  const raft = world.riverRafts[0];
  const before = raft.group.position.x;
  world.update(2, 0, {});
  assert.ok(Math.abs(raft.group.position.x - before) > .5, '竹筏应顺流移动');
  assert.ok(Number.isFinite(raft.group.position.z), '竹筏应贴着河道');
});


test('船只静态部件已合并且保留乘员动画', () => {
  const boats = world.boats;
  assert.ok(boats.length > 20);
  const counts = boats.map(boat => { let meshes = 0; boat.traverse(object => { if (object.isMesh) meshes += 1; }); return meshes; });
  const average = counts.reduce((sum, value) => sum + value, 0) / counts.length;
  assert.ok(average < 24, `船只平均网格数过多：${average.toFixed(1)}`);
  assert.ok(Math.min(...counts) <= 12, '应有合并后的空闲船');
  assert.ok(boats.every(boat => typeof boat.userData.animate === 'function'), '乘员动画不能被合掉');
});



test('南岸渡船与岛上行人会移动', () => {
  assert.ok(world.southShuttles.length >= 2, '南岸应有渡船');
  assert.ok(world.southWalkers.length >= 4, '水村应有行人');
  const shuttle = world.southShuttles[0];
  const walker = world.southWalkers[0];
  const shuttleBefore = shuttle.boat.position.clone();
  const walkerBefore = walker.group.position.x;
  world.update(2, 0, {});
  assert.ok(shuttle.boat.position.distanceTo(shuttleBefore) > .1, '渡船应移动');
  assert.ok(Math.abs(walker.group.position.x - walkerBefore) > .1, '行人应移动');
});


test('区段交界处水面连续且两岸有景', () => {
  const { groundAt } = world.landscape;
  const boundaries = [-6400, -3200, -800, 1600, 4800, 7200];
  for (const boundary of boundaries) {
    assert.ok(groundAt(boundary, 0) < 0, `x=${boundary} 江心应是水面`);
    for (const offset of [-40, 0, 40]) {
      const x = boundary + offset;
      for (let z = -300; z <= 900; z += 60) assert.ok(Number.isFinite(groundAt(x, z)), '地形高度不应是 NaN');
    }
    let north = -99;
    for (let z = -1200; z <= -150; z += 50) north = Math.max(north, groundAt(boundary, z));
    assert.ok(north > 20, `x=${boundary} 北侧应有山体`);
    const district = world.planDistrictAt(boundary);
    assert.ok(district && district.south.count >= 2, `x=${boundary} 所属区段应规划南岸山脊`);
  }
});


test('芦苇材质已定义，不会被渲染成白棍', () => {
  const reed = world.mats.reed;
  assert.ok(reed, '缺少芦苇材质');
  assert.ok(reed.color && reed.color.getHex() !== 0xffffff, '芦苇不应是纯白材质');
});


test('渡船航线有浮标并会浮动', () => {
  assert.ok(world.southBuoys.length >= 4, '渡船航线应有浮标');
  const buoy = world.southBuoys[0];
  const before = buoy.mesh.position.y;
  world.update(1, 3.7, {});
  assert.ok(Math.abs(buoy.mesh.position.y - before) > 1e-4, '浮标应随水面浮动');
});

