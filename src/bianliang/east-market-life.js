import * as THREE from 'three/webgpu';
import { sampleFootsteps } from '../world/walker-pace.js';
import { bind, dressForDistance, palette, pose, upgrade } from '../world/citizen-pose.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadRealSongHumanPack } from '../instanced-morph-pipeline.js';
import { createMarketWaves } from './east-market-wave.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const ramp = (t, a, b) => smoothstep(t, a, b);
const turn = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
const hours = { tea: [5.5, 22.4], food: [5, 23.5], cloth: [7, 19.5], fruit: [6, 20.5] };
const sellers = ['song-merchant', 'song-woman', 'song-commoner', 'song-peasant-woman', 'song-laborer'];
const buyers = ['song-scholar', 'song-commoner', 'song-lady', 'song-merchant', 'song-woman', 'song-laborer'];

function group(parent, name, x = 0, y = 0, z = 0) {
  const o = new THREE.Group();
  o.name = name;
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

// Static detail within a prop is one coloured mesh. Instances share geometry and material.
function makeModels() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 });
  const parts = [];
  const put = (geo, color, x, y, z, angle = 0) => {
    geo.rotateZ(angle).translate(x, y, z);
    const rgb = new THREE.Color(color);
    const count = geo.attributes.position.count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
    geo.setAttribute('color', colors);
    parts.push(geo);
  };
  const cylinder = (rt, rb, h, ...args) => put(new THREE.CylinderGeometry(rt, rb, h, 16), ...args);
  const box = (w, h, d, ...args) => put(new THREE.BoxGeometry(w, h, d), ...args);
  const oval = (w, h, d, ...args) => put(new THREE.SphereGeometry(1, 12, 9).scale(w, h, d), ...args);
  const batch = () => {
    const geometry = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    parts.length = 0;
    const template = new THREE.Mesh(geometry, material);
    template.receiveShadow = true;
    return template;
  };
  const wood = 0x73422c, brass = 0xc59549, water = 0x478b8e;
  const ware = {};
  cylinder(.097, .046, .083, 0x94bfac, 0, .049, 0);
  cylinder(.099, .099, .009, 0xf2e4c7, 0, .092, 0);
  cylinder(.084, .084, .004, 0x98602f, 0, .098, 0);
  cylinder(.046, .046, .014, 0xe6dabc, 0, .007, 0);
  ware.tea = batch();
  cylinder(.146, .092, .049, 0xe9dac4, 0, .029, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3;
    oval(.057, .048, .057, 0xffdfa1, .062 * Math.cos(a), .076, .062 * Math.sin(a));
  }
  ware.food = batch();
  box(.31, .088, .16, 0xa24f3d, 0, .045, 0);
  for (const x of [-.09, .09]) box(.014, .097, .166, brass, x, .049, 0);
  ware.cloth = batch();
  cylinder(.146, .11, .082, 0xb8854e, 0, .043, 0);
  for (let i = 0; i < 4; i++) oval(.056, .057, .056, i ? 0xcb5829 : 0xe6922e,
    .075 * Math.cos(i * 1.57), .103, .075 * Math.sin(i * 1.57));
  ware.fruit = batch();
  cylinder(.205, .166, .32, wood, 0, .16, 0);
  for (const y of [.06, .26]) cylinder(.18 + y * .12, .18 + y * .12, .025, brass, 0, y, 0);
  cylinder(.18, .18, .008, water, 0, .32, 0);
  for (const x of [-.187, .187]) box(.022, .23, .024, wood, x, .413, 0);
  box(.408, .03, .033, wood, 0, .53, 0);
  const bucket = batch();
  cylinder(.087, .087, 2.23, wood, 0, 0, 0, Math.PI / 2);
  cylinder(.11, .11, .42, 0xad854e, 0, 0, 0, Math.PI / 2);
  const spindle = batch();
  cylinder(.72, .72, .012, water, 0, .968, 0);
  put(new THREE.TorusGeometry(.76, .055, 7, 32).rotateX(Math.PI / 2), 0xa59d88, 0, .975, 0);
  const rim = batch();
  cylinder(.012, .012, 1, 0xb69761, 0, .5, 0);
  const rope = batch();
  // A tied reed blind unrolls from the beam as the shop closes.
  box(3.5, 2.21, .028, 0x8b6948, 0, -1.105, 0);
  for (let i = 0; i < 38; i++) {
    box(3.5, .05, .036, i % 3 === 0 ? 0xc29b68 : 0xb48c5e, 0, -.033 - i * .058, 0);
  }
  for (const x of [-1.5, -.61, .61, 1.5]) box(.032, 2.218, .044, wood, x, -1.109, 0);
  cylinder(.053, .053, 3.57, wood, 0, -2.21, 0, Math.PI / 2);
  const blind = batch();

  // Keep working silhouettes while the shared character pack streams in, or if a GLB fails.
  const skin = 0xe5ae80, ink = 0x261d1c;
  oval(.116, .15, .115, skin, 0, .049, 0);
  oval(.124, .096, .121, ink, 0, .13, -.018);
  oval(.063, .055, .064, ink, 0, .22, -.035);
  for (const s of [-1, 1]) {
    oval(.014, .007, .007, ink, s * .043, .048, .106);
    box(.045, .008, .008, ink, s * .045, .071, .104, s * .11);
    oval(.025, .037, .018, skin, s * .113, .033, -.01);
  }
  oval(.023, .004, .005, 0x833d35, 0, -.014, .105);
  cylinder(.065, .078, .17, skin, 0, -.105, 0);
  const head = batch();
  cylinder(.158, .245, .69, 0x41434a, 0, .57, 0);
  const skirt = batch();
  oval(.075, .055, .138, ink, 0, .06, .052);
  cylinder(.053, .05, .21, 0x686365, 0, .167, 0);
  const shoe = batch();
  const suits = palette.map(color => {
    cylinder(.22, .165, .436, color, 0, .218, 0);
    oval(.25, .12, .197, color, 0, .404, 0);
    box(.034, .285, .04, 0xe9ddbf, .017, .374, .189, -.64);
    box(.037, .162, .04, 0xe9ddbf, .05, .419, .191, .65);
    cylinder(.18, .18, .061, wood, 0, .061, 0);
    const coat = batch();
    cylinder(.097, .105, .35, color, 0, -.155, 0);
    oval(.099, .1, .105, color, 0, 0, 0);
    const arm = batch();
    cylinder(.1, .087, .236, color, 0, -.105, 0);
    cylinder(.089, .088, .028, 0xead9b7, 0, -.22, 0);
    oval(.044, .082, .046, skin, 0, -.278, 0);
    return { coat, arm, forearm: batch() };
  });
  return { ware, bucket, spindle, rim, rope, blind, head, skirt, shoe, suits };
}

function placeholder(actor, models, color) {
  const root = group(actor, 'market-streaming-actor');
  const suit = models.suits[color];
  root.add(models.skirt.clone());
  const spine = group(root, 'spine', 0, .883);
  spine.add(suit.coat.clone());
  group(spine, 'head', 0, .631).add(models.head.clone());
  for (const s of [-1, 1]) {
    const suffix = s === 1 ? 'L' : 'R';
    const arm = group(spine, 'upperarm' + suffix, s * .218, .421);
    arm.add(suit.arm.clone());
    const forearm = group(arm, 'forearm' + suffix, 0, -.324);
    forearm.add(suit.forearm.clone());
    group(forearm, 'hand' + suffix, 0, -.243);
    group(root, 'shoe' + suffix, s * .106).add(models.shoe.clone());
  }
  return root;
}


// A cycle ends at the far pavement. The next cycle starts at that same point and
// travels in the opposite direction. Only the single parcel changes hands.
function trade(scene, time, greeting, glance, closing) {
  const { seller, buyer, dish, stall, t } = scene;
  const side = Math.floor(scene.cycle) % 2 === 0 ? 1 : -1;
  const approach = ramp(t, .018, .255), depart = ramp(t, .549, .804);
  const passing = approach + depart;
  const offer = ramp(t, .285, .383);
  const collect = ramp(t, .39, .49);
  const serve = ramp(t, .215, .314) - ramp(t, .378, .457);
  const receive = ramp(t, .315, .388) - ramp(t, .436, .514);
  const carrying = ramp(t, .323, .396) - ramp(t, .888, .97);
  const sip = stall.kind === 'tea' ? ramp(t, .795, .847) - ramp(t, .86, .905) : 0;
  // Reserve both hands for the complete offer and handoff, including the
  // player's automatic near-stall greeting and any stop in the queue.
  const sellerFree = 1 - ramp(t, .135, .215) + ramp(t, .457, .527);
  const buyerFree = 1 - ramp(t, .234, .315) + ramp(t, .97, .999);
  greeting *= sellerFree;
  const preparation = (1 - serve) * (1 - greeting);
  const workBeat = Math.sin(time * [3.6, 5.6, 2.45, 2.85][stall.index % 4] + stall.index);
  const sellerZ = -.53 + serve * .231;
  seller.actor.position.z = sellerZ;
  const bow = .17 * greeting * Math.sin(greeting * Math.PI * .8);
  seller.actor.position.x = .61 * closing;
  const sellerLean = .125 + .036 * workBeat * preparation + serve * .432 + bow;
  const handSpread = stall.kind === 'tea' ? .096 : .14;
  const y = .888 + .13 * Math.sin(Math.PI * offer);
  const z = .111 + .34 * offer;
  const sellerHands = lerp(.155 + .042 * workBeat, handSpread, serve);
  pose(seller, time, 0, 0, lerp(sellerLean, .36, closing), glance, .12 * preparation - .1 * serve - .2 * greeting,
    .95, sellerHands, lerp(1.01 + .04 * workBeat, y + .056, serve) + .145 * greeting + .2 * closing,
    lerp(.39, z - sellerZ - .07, serve) - greeting * .13, preparation * workBeat * .044, sellerFree);

  const exitSide = scene.exitSide;
  const buyerX = lerp(side * 4.15 * (passing - 1) + scene.stepAside, exitSide * 5.4, closing);
  const buyerZ = lerp(1.52 + .858 * Math.abs(passing - 1) - .355 * receive + .237 * Math.abs(scene.stepAside), 2.63, closing);
  const incoming = turn(side * 1.79, side * Math.PI, ramp(t, .172, .267));
  const roadYaw = turn(incoming, side * 1.355, ramp(t, .515, .608))
    + side * (2 * Math.PI - 1.79 - 1.355) * ramp(t, .906, .993);
  const yaw = turn(roadYaw, exitSide * 1.32, ramp(closing, 0, .26));
  buyer.actor.position.set(buyerX, 0, buyerZ);
  buyer.actor.rotation.y = yaw;
  const moving = ramp(t, .02, .078) - ramp(t, .195, .255)
    + ramp(t, .55, .615) - ramp(t, .733, .805);
  const handY = 1.104 + .292 * sip;
  const handZ = .388 - .173 * sip;
  const lean = receive * .51 + .116 * (ramp(t, .475, .502) - ramp(t, .519, .555));
  const leaving = ramp(closing, 0, .21) - ramp(closing, .92, 1);
  const walk = scene.wait ? 0 : closing ? leaving : moving;
  const steps = sampleFootsteps(buyer, time, buyerX, buyerZ, buyer.strideMeters ?? 1.24);
  pose(buyer, time, Math.max(walk, scene.wait ? steps.effort : 0), steps.gait, lean * (1 - closing),
    side * .21 * (ramp(t, .087, .15) - ramp(t, .204, .27)), .11 * carrying - .13 * sip,
    carrying, handSpread, lerp(y + .058, handY, collect),
    lerp(buyerZ - z - .069, handZ - .027, collect), 0, buyerFree, sip);

  // First let go on the wood, then raise the parcel into the buyer's palms.
  dish.visible = t > .045 && t < .96 && closing < .23;
  const putAway = ramp(t, .897, .96);
  const carry = collect;
  dish.position.set(
    (buyerX + Math.sin(yaw) * handZ) * carry,
    lerp(y, handY - .064, carry) - putAway * .19,
    lerp(z, buyerZ + Math.cos(yaw) * handZ, carry),
  );
  dish.rotation.set(-.29 * sip, yaw * carry, 0);
  dish.scale.setScalar(Math.max(.001, (ramp(t, .045, .102) - putAway) * (1 - ramp(closing, 0, .23))));
  scene.root.userData.phase = closing > 0 ? 'closing' : scene.wait ? 'waiting' :
    t < .285 ? 'prepare' : t < .39 ? 'offer' : t < .55 ? 'receive' : 'depart';
}

function installWell(root, models, groundY, makeActor) {
  const well = group(root, 'east-market-well', 248, groundY, 620.8);
  const worker = makeActor(well, 'water-carrier', 'song-peasant-woman', 4);
  worker.actor.position.z = -1.59;
  const rope = models.rope.clone(), bucket = models.bucket.clone(), spindle = models.spindle.clone();
  rope.name = 'well-rope';
  bucket.name = 'well-bucket';
  spindle.position.y = 2.29;
  well.add(models.rim.clone(), spindle, rope, bucket);
  const nearRope = models.rope.clone();
  well.add(nearRope);
  const axis = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  function animate(time) {
    const f = time % 12 / 12;
    const draw = ramp(f, .07, .49) - ramp(f, .694, .97);
    const beat = Math.sin(2 * Math.PI * f * 5);
    const z = -.13 - .312 * draw;
    const y = .318 + .86 * draw;
    spindle.rotation.x = draw * 8.3;
    bucket.visible = y > .443;
    bucket.position.set(0, y, z);
    rope.position.set(0, y + .53, z);
    d.copy(spindle.position).sub(rope.position);
    rope.scale.y = d.length();
    rope.quaternion.setFromUnitVectors(axis, d.normalize());
    const wristY = 1.266 + .105 * beat;
    const wristZ = .49 + .07 * beat;
    nearRope.position.set(.15, wristY - .23, worker.actor.position.z + wristZ);
    d.set(.15, 2.29, 0).sub(nearRope.position);
    nearRope.scale.y = d.length();
    nearRope.quaternion.setFromUnitVectors(axis, d.normalize());
    pose(worker, time, 0, 0, .213 + .125 * beat, .062, .17 - .06 * beat,
      1, .105, wristY, wristZ, .168 * Math.cos(2 * Math.PI * f * 5));
  }
  return { well, worker, animate };
}

export function createEastMarketLife({ parent, stalls, groundY, onTrade, humanPack }) {
  const root = group(parent, 'east-market-life');
  root.userData.noConsolidate = true;
  const models = makeModels();
  const stats = { stalls: stalls.length, open: 0, active: 0, skinned: 0, transactions: 0, greetings: 0, replies: 0 };
  const actors = [];
  const pack = humanPack ?? {};
  if (!humanPack) loadRealSongHumanPack({ onBatch: entries => Object.assign(pack, entries) });
  const makeActor = (parent, name, key, color) => {
    const actor = group(parent, name);
    if (typeof window !== 'undefined') return { actor, key, color };
    const model = placeholder(actor, models, color);
    return { actor, model, rig: bind(model), key, color };
  };
  const scenes = stalls.map(stall => {
    const { x, z, side, index, kind } = stall;
    const scene = group(root, 'east-market-stall-' + index, x, groundY, z);
    scene.rotation.y = side > 0 ? Math.PI : 0;
    const seller = makeActor(scene, 'shopkeeper', sellers[index % sellers.length], index % palette.length);
    const buyer = makeActor(scene, 'customer', buyers[index % buyers.length], (index + 3) % palette.length);
    const dish = models.ware[kind].clone();
    dish.name = 'goods-' + kind;
    const blind = models.blind.clone();
    blind.name = 'reed-blind';
    blind.visible = false;
    blind.position.set(0, 2.389, .766);
    scene.add(dish, blind);
    const [start, end] = hours[kind];
    return {
      root: scene, stall, seller, buyer, dish, blind,
      delay: 0, wait: false, stepAside: 0, exitSide: 0,
      start: start + (index % 3) * .173, end: end - (index % 3) * .13,
      duration: 12.8 + (index * 7 % 5) * .835,
      greetLeft: 0, nearby: false, sampled: -Infinity, cycle: null, t: 0,
    };
  });
  const well = installWell(root, models, groundY, makeActor);
  const waves = createMarketWaves(scenes, groundY, stats);
  const byIndex = new Map(scenes.map(s => [s.stall.index, s]));
  let localHour = 8.5;
  const isOpen = (index, hour = localHour) => {
    const s = byIndex.get(index);
    return Boolean(s && hour >= s.start && hour < s.end);
  };
  function greet(index) {
    if (!isOpen(index)) return false;
    byIndex.get(index).greetLeft = 1.75;
    stats.greetings++;
    return true;
  }
  let upgraded = false;
  function stream(person) {
    if (upgraded || person.mixer || person.attempted) return;
    const entry = pack[person.key];
    if (!entry?.sourceScene || !entry.idleClip || !entry.walkClip) return;
    person.strideMeters = entry.strideMeters;
    person.attempted = true;
    upgrade(person, entry);
    upgraded = true;
  }
  function update(dt, time, hour, camPos, heroPos) {
    localHour = Number.isFinite(hour) ? hour : 8.5;
    const hx = heroPos?.x ?? heroPos?.[0], hz = heroPos?.z ?? heroPos?.[2];
    const hy = heroPos?.y ?? heroPos?.[1] ?? groundY;
    const canSee = Math.abs(hy - groundY) < 3 && Number.isFinite(hx) && Number.isFinite(hz);
    const cx = camPos?.x ?? Infinity, cz = camPos?.z ?? Infinity;
    const height2 = ((camPos?.y ?? groundY) - groundY) ** 2;
    stats.active = stats.skinned = stats.open = 0;
    actors.length = 0;
    upgraded = false;
    let blindsVisible = false;
    for (const s of scenes) {
      const { stall, seller, buyer } = s;
      const open = isOpen(stall.index);
      if (open) stats.open++;
      const d2 = (cx - stall.x) ** 2 + (cz - stall.z) ** 2 + height2;
      s.root.visible = d2 < 69 ** 2;
      const shutter = 1 - ramp(localHour, s.start - .09, s.start) + ramp(localHour, s.end - .09, s.end);
      s.blind.visible = shutter > .01;
      s.blind.scale.y = Math.max(.01, shutter);
      if (s.root.visible && s.blind.visible) blindsVisible = true;
      seller.actor.visible = buyer.actor.visible = open;
      if (!s.root.visible || !open) {
        s.root.userData.phase = open ? 'distant' : 'closed';
        s.dish.visible = false;
        s.wait = false;
        s.exitSide = 0;
        s.delay = 0;
        s.stepAside = 0;
        s.nearby = false;
        s.greetLeft = 0;
        s.cycle = null;
        s.sampled = -Infinity;
        continue;
      }
      stats.active += 2;
      actors.push(seller.actor, buyer.actor);
      // Far actors share the exact same timeline. Never advance using only sampled frames.
      const span = d2 > 40 ** 2 ? .15 : d2 > 22 ** 2 ? .066 : 0;
      if (time >= s.sampled && time - s.sampled < span) {
        stats.skinned += Number(!!seller.mixer) + Number(!!buyer.mixer);
        continue;
      }
      stream(seller);
      stream(buyer);
      if (!seller.rig || !buyer.rig) {
        s.dish.visible = false;
        continue;
      }
      dressForDistance(seller,d2);
      dressForDistance(buyer,d2);
      stats.skinned += Number(!!seller.mixer) + Number(!!buyer.mixer);
      s.sampled = time;
      const localX = (hx - stall.x) * -stall.side, localZ = (hz - stall.z) * -stall.side;
      const near = canSee && localZ > 0 && localX ** 2 + localZ ** 2 < 4.25 ** 2;
      if (near && !s.nearby) greet(stall.index);
      s.nearby = near;
      s.greetLeft = Math.max(0, s.greetLeft - dt);
      const greeting = Math.sin(Math.PI * (s.greetLeft / 1.75));
      const glance = (canSee ? clamp(Math.atan2(localX, localZ + .52), -.74, .74) : .27)
        * Math.max(greeting, near ? .48 : 0);
      const closing = ramp(localHour, s.end - .23, s.end - .064);
      const wasWaiting = s.wait;
      const obstructed = near && Math.abs(localX) < .83 && localZ < 2.18;
      const base = time / s.duration + stall.index * .381966;
      const raw = base - s.delay;
      const fraction = raw - Math.floor(raw);
      // Give the player the front of the queue. Do not hand goods across them.
      s.wait = obstructed && !closing && fraction > .195 && fraction < .43;
      if (s.wait) {
        if (!wasWaiting) s.yieldSide = Math.abs(localX) > .09 ? -Math.sign(localX) : Math.floor(raw) % 2 ? 1 : -1;
        if (s.cycle !== null && raw - s.cycle < .1) s.delay = base - s.cycle;
      }
      const toward = s.wait ? s.yieldSide * .974 : 0;
      s.stepAside = s.cycle === null ? toward : lerp(s.stepAside, toward, 1 - Math.exp(-dt * 9));
      const cycle = base - s.delay;
      const t = cycle - Math.floor(cycle);
      if (!closing) s.exitSide = 0;
      else if (!s.exitSide) s.exitSide = (Math.floor(cycle) % 2 ? -1 : 1) * (t < .26 ? -1 : 1);
      const exchange = s.cycle !== null && cycle - s.cycle < .1 && s.t < .441 && t >= .441;
      s.cycle = cycle;
      s.t = t;
      trade(s, time, greeting, glance, closing);
      if (exchange && dt > 0 && !closing && !s.wait && d2 < 35 ** 2) {
        stats.transactions++;
        onTrade?.(stall);
      }
    }
    const wellDist = (cx - 248) ** 2 + (cz - 620.8) ** 2 + height2;
    well.well.visible = wellDist < 64 ** 2 && localHour >= 5 && localHour < 20.8;
    if (well.well.visible) {
      actors.push(well.worker.actor);
      stream(well.worker);
      dressForDistance(well.worker,wellDist);
      if (well.worker.rig) well.animate(time);
      stats.active++;
      stats.skinned += Number(!!well.worker.mixer);
    }
    root.visible = stats.active > 0 || blindsVisible;
    waves.update(dt, heroPos, localHour);
  }
  root.visible = false;
  function blindDrop(index) {
    const { blind } = byIndex.get(index);
    return blind.visible ? 2.263 * blind.scale.y : 0;
  }
  return { root, update, stats, greet, isOpen, actors, blindDrop, answerWave:waves.answerWave };
}
