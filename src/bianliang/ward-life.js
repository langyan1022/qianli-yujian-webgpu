import { courtPoint } from './corner-courts.js';
import { wardPosition } from './ward-lots.js';
import { counters } from './market-plan.js';
import { sampleBend } from './verge-life.js';

// A lane belongs to the actual pair of courtyards bordering it. Grid
// coordinates identify neighbours only. Jittered world positions set its
// centre line. Route validation is deferred until the district comes into view.
const CELL = 80;
const ROLES = ['townsfolk', 'lady', 'merchant', 'porter', 'scholar', 'hawker', 'child'];
const PETS = ['dog', 'cat', 'chicken'];
const hash = n => {
  let x = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};
const cellKey = (x, z) => x * 65536 + z;

export function wardLanes(wards) {
  const bySite = new Map(wards.map(w => [cellKey(w.gx, w.gz), w]));
  const lanes = [];
  for (const w of wards) {
    for (const [dx, dz] of [[42, 0], [0, 38], [-42, 0], [0, -38]]) {
      const other = bySite.get(cellKey(w.gx + dx, w.gz + dz));
      if (other && (dx < 0 || dz < 0)) continue;
      // Follow the centre of the clear alley even if its two plots are
      // different widths or one of the neighbours faces a side street.
      const wx=w.hw??18.4,wz=w.hd??16.4;
      const vx=other?.hw??18.4,vz=other?.hd??16.4;
      const x=other?(w.x+other.x+Math.sign(dx)*(wx-vx))*.5:w.x+dx*.5;
      const z=other?(w.z+other.z+Math.sign(dz)*(wz-vz))*.5:w.z+dz*.5;
      const key=cellKey(w.gx+dx/2,w.gz+dz/2);
      const gap=!other?5.2:dx?Math.abs(w.x-other.x)-wx-vx:Math.abs(w.z-other.z)-wz-vz;
      if (gap < 1.55) continue;
      lanes.push({
        x, z, ux: dz ? 1 : 0, uz: dx ? 1 : 0, length: dx ? 28 : 31,
        key, gap, shared: !!other, yard: w.isPoor || other?.isPoor,
      });
    }
  }
  return lanes;
}

// Split on an obstacle instead of discarding every house on the street.
// Sample through a swept capsule including the endpoints and keep the
// longest connected stretch. Cross streets are left open for other traffic.
export function walkableStretch(lane, offset, isClear, heightAt) {
  const { x, z, ux, uz, length } = lane;
  const cx = x - uz * offset, cz = z + ux * offset;
  const n = Math.ceil(length / .88);
  let start = -1, best = 0, from = 0, prev = 0;
  for (let j = 0; j <= n; j++) {
    const t = (j / n - .5) * length;
    const px = cx + ux * t, pz = cz + uz * t, y = heightAt(px, pz);
    if (!Number.isFinite(y) || !isClear(px, y, pz)) {
      start = -1;
      continue;
    }
    if (start < 0 || Math.abs(y - prev) > .34) start = j;
    prev = y;
    if (j - start > best) {
      best = j - start;
      from = start;
    }
  }
  const distance = best * length / n;
  if (distance < 6) return null;
  const along = (from / n - .5) * length;
  return { x: cx + ux * along, z: cz + uz * along, ux, uz, length: distance };
}

function plan(lane, clear, heightAt) {
  const s = lane.key;
  const role = ROLES[Math.floor(hash(s + 501) * ROLES.length)];
  const separate = lane.gap >= 3.1;
  const walk = walkableStretch(lane, separate ? -.51 : 0, clear, heightAt)
    ?? (separate && walkableStretch(lane, 0, clear, heightAt));
  if (!walk) return [];
  const plans = [];
  function add(kind, path, speed, pause, phase, night = false, face = 0) {
    plans.push({ kind, path, speed, pause, phase, night, face });
  }
  const phase = hash(s + 311);
  const speed = .84 + hash(s + 123) * .46;
  const staysLate = role !== 'child' && hash(s - 56) < .43;
  if (lane.shared && walk.length > 20) {
    // Short errands on either end of a block. Leave a passing gap between
    // the routes. An adult returning with a load balances a child's route.
    const half = (walk.length - 1.7) / 2;
    const start = { ...walk, length: half };
    const end = { ...start, x: walk.x + (half + 1.7) * walk.ux, z: walk.z + (half + 1.7) * walk.uz };
    add(role, start, speed, 2 + 5 * hash(s - 6), phase, staysLate);
    const returning = ['porter','lady','townsfolk','merchant'][Math.floor(hash(s - 184) * 4)];
    add(returning, end, .82 + hash(s) * .4, 3.6, hash(s + 214), !staysLate && returning !== 'porter');
  } else {
    add(role, walk, speed, 2 + 5 * hash(s - 6), phase, staysLate);
  }
  if (!separate) return plans;
  const side = walkableStretch(lane, .72, clear, heightAt);
  if (!side) return plans;
  const activity = hash(s + 742);
  if (activity < .24 && side.length > 9) {
    // Neighbours pause at a doorway across from the main walking line.
    const at = side.length * (.24 + .49 * hash(s - 9));
    for (const sign of [-1, 1]) {
      const x = side.x + side.ux * (at + sign * .68);
      const z = side.z + side.uz * (at + sign * .68);
      add(sign < 0 ? 'lady' : 'townsfolk', { ...side, x, z }, 0, 0, hash(s + sign), false, -sign);
    }
  } else if (activity < .30) {
    add(role === 'porter' ? 'merchant' : 'porter', side, .88, 5, hash(s + 9), false);
  } else {
    const kind = (lane.yard || !lane.shared) && activity > .64 ? 'chicken' : hash(s + 16) < .56 ? 'dog' : 'cat';
    const ratio = kind === 'dog' ? .85 : kind === 'cat' ? .38 : .19;
    const shift = side.length * (1 - ratio) * hash(s - 120);
    const path = { ...side, x: side.x + side.ux * shift, z: side.z + side.uz * shift, length: side.length * ratio };
    add(kind, path, kind === 'dog' ? 1.04 : kind === 'cat' ? .64 : .32, 3 + phase * 5, hash(s + 48), kind !== 'chicken');
  }
  return plans;
}

function pose(p, route, time, heightAt) {
  const { path, speed, pause, phase, face } = route;
  const { x, z, ux, uz, length } = path;
  let along = 0, dir = face || 1, moving = false;
  let angle = 0;
  if (speed > 0) {
    const leg = length / speed, half = leg + pause;
    const t = (time + phase * 2 * half) % (2 * half);
    const q = t % half;
    dir = t < half ? 1 : -1;
    moving = q < leg;
    along = Math.min(q * speed, length);
    if (dir < 0) along = length - along;
    const turn = Math.max(0, Math.min(1, (q - half + 1.05) / .95));
    angle += (dir < 0 ? Math.PI : 0) + Math.PI * turn * turn * (3 - 2 * turn);
  } else {
    angle += (face < 0 ? Math.PI : 0) + Math.sin(time * .83 + phase * 18) * .17;
  }
  const bend=path.samples ? sampleBend(path,along) : null;
  p.curX = bend?.x ?? x + ux * along;
  p.curZ = bend?.z ?? z + uz * along;
  p.curY = heightAt(p.curX, p.curZ);
  p.ux = bend?.ux ?? ux;
  p.uz = bend?.uz ?? uz;
  p.curYaw = Math.atan2(p.ux,p.uz) + angle;
  p.dir = dir;
  p.liveSpeed = moving ? speed : 0;
}

// Trace the two shop thresholds along the cross lane. Reserve the west
// side of the court for the well, with a separate path for the family pet.
export function courtLane(site){
  const {x,z,id}=site, plans=[];
  const add=(kind,u,v,dx,dz,speed,pause,night)=>{
    const length=Math.hypot(dx,dz);
    const path={...courtPoint(site,u,v),length,ux:(site.c*dx+site.s*dz)/length,
      uz:(site.c*dz-site.s*dx)/length};
    plans.push({kind,path,speed,pause,night,phase:hash(id+121*plans.length)});
  };
  const role=ROLES[Math.floor(hash(id+6201)*ROLES.length)];
  add(role,-4.98,.19,9.71,.024,.795+.375*hash(id+192),3+hash(id-221)*6,role!=='child'&&hash(id+501)>.44);
  const pet=PETS[Math.floor(hash(id-737)*PETS.length)];
  const hen=pet==='chicken';
  add(pet,-1.794,1.89,.084,hen?3.61:6.17,hen?.35:pet==='dog'?.971:.614,3+hash(id+101)*7,!hen);
  return {x,z,plans};
}

// Short, disjoint errands in the local frame of an actual plot. Do not
// send shoppers through display tables, performers, or the washing line.
export function yardLife(site){
  const {id,x,z,key}=site;
  const plans=[];
  const point=(u,v)=>wardPosition(site,u,v);
  function go(kind,u,v,du,dv,speed=0,pause=0,night=false){
    const a=point(u,v),b=point(u+du,v+dv),length=Math.hypot(b.x-a.x,b.z-a.z);
    const path={...a,length,ux:(b.x-a.x)/length,uz:(b.z-a.z)/length};
    plans.push({kind,path,speed,pause,night:night&&kind!=='child',phase:hash(96187+id*33+plans.length)});
    return plans[plans.length-1];
  }
  const items=counters(key);
  function tend(i,kind,distance,night){
    const counter=items[i],sign=counter.facing?-1:1;
    const route=go(kind,counter.x,counter.z-sign*distance,0,sign,0,0,night);
    route.counter={...counter,distance,site,serial:site.id*4+i};
  }
  const pick=(n,items)=>items[Math.floor(hash(id*59+n)*items.length)];
  const pace=.798+hash(id+1)*.431;
  if(key==='courtyards'){
    for(const sign of [-1,1]){
      const u=9.4*sign;
      const resident=pick(sign*33,['lady','townsfolk','merchant','child','scholar']);
      go(resident,u+.62,-2.04,.041,5.016,pace+.054*sign,3.61+hash(id+sign)*6,sign<0&&resident!=='child');
      const pet=pick(sign*95,['cat','dog','chicken']);
      go(pet,u-5.96,7.69,6.792,.1,pet==='chicken'?.305:.72,4.14+hash(id*sign)*4.145,pet==='cat');
    }
  }else if(key==='poorQuarter'){
    go(pick(51,['merchant','lady','townsfolk','child']),-6.847,5.802,12.915,.018,pace,3.07);
    go('chicken',7.632,-1.64,.128,5.901,.351,4.884);
    if(id%3)go('chicken',8.793,2.73,.157,2.746,.36,3.13);
    go(id%3?'dog':'cat',-6.195,-4.959,-.118,8.453,.867,4.843,true);
  }else if(key==='artisan'){
    go('lady',-7.935,2.955,15.13,.024,pace,4.891);
    go('porter',-7.7,-3.172,14.946,.15,pace*.931,6.348);
    go('townsfolk',4.81,7.14,7.623,-.353,.81,4.839,id%3===0);
    go(pick(13,PETS),-5.421,7.91,6.208,.046,.587,3.32);
  }else if(key==='commercial'){
    for(const s of [-1,1]){
      tend(s<0?0:1,s>0?'merchant':'hawker',1.536,s>0);
      go(pick(s*7,ROLES),s*5.467,1.982,s*7.983,.345,pace+s*.04,5.714,s<0);
    }
    tend(2,'lady',1.557,true);
    go('porter',-13.575,-4.706,25.085,0,.94,4.8);
    go('townsfolk',-8.82,4.955,18.526,-.155,pace,6.731,true);
    go(id%3?'cat':'dog',2.759,-.85,.24,4.046,.722,3.715,true);
  }else if(key==='marketPlaza'){
    for(const s of [-1,1]){
      tend(s<0?0:1,s>0?'hawker':'merchant',1.629,true);
      tend(s<0?2:3,s<0?'lady':'townsfolk',1.591,s<0);
      go(pick(s*814,ROLES),s*6.689,-4.783,-s*.061,14.217,pace+s*.113,4.109,s>0);
      go(pick(s*48,['lady','merchant','townsfolk','porter']),s*14.331,6.764,-s*5.748,.39,pace,4.615,s<0);
    }
    go('child',-9.441,-6.834,14.371,.042,1.187,2.631);
    go('dog',-1.055,9.016,2.774,.017,.714,4.731,true);
  }
  return {x,z,plans};
}

// Nearby residents use bounded slots in the existing citizen/animal batches.
// A slot stays bound while its route is in range, even if a new lane is closer.
export function createWardLife(wards, { heightAt, clear, palette, courts=[], events=[] }) {
  const lanes = wardLanes(wards);
  lanes.push(...events);
  for(const site of courts)lanes.push(courtLane(site));
  for(const site of wards)if(site.open)lanes.push({x:site.x,z:site.z,home:site});
  const cells = new Map();
  for (const lane of lanes) {
    const key = cellKey(Math.floor(lane.x / CELL), Math.floor(lane.z / CELL));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(lane);
  }
  const pools = {};
  const stats = { lanes: lanes.length, checked: 0, clear: 0, activePeople: 0, activeAnimals: 0 };
  const active = new Map();
  const roles = [...ROLES, ...PETS];
  let serial = 0;
  for (const role of roles) {
    const pool = pools[role] = [];
    const animal = PETS.includes(role);
    const size = lanes.length ? (animal ? 20 : 24) : 0;
    for (let i = 0; i < size; i++) {
      const id = ++serial, phase = hash(id) * Math.PI * 2;
      const common = { id: -id, ward: true, phase, curX: 0, curZ: 0, curY: 0, curYaw: 0, _hiddenFar: true, offStreet: true };
      pool.push(animal
        ? { ...common, motion: 'lane', scale: role === 'cat' ? 1.25 : 1.47, rate: 7.5, gaitAmp: .14, nodAmp: role === 'chicken' ? .14 : .066 }
        : { ...common, mode: 'walk', scale: role === 'child' ? 1.08 : 1.23 + hash(id + 10) * .094,
            tint: palette[Math.floor(hash(id + 6) * palette.length)], carryLantern: i % 2 === 0 });
    }
  }

  let px = Infinity, pz = Infinity, dark;
  function bind(x, z, night) {
    px = x;
    pz = z;
    dark = night;
    const nearby = [], cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let i = cx - 2; i <= cx + 2; i++) for (let j = cz - 2; j <= cz + 2; j++) {
      const list = cells.get(cellKey(i, j));
      if (!list) continue;
      for (const lane of list) {
        lane.d2 = (lane.x - x) ** 2 + (lane.z - z) ** 2;
        if (lane.d2 < 106 ** 2) nearby.push(lane);
      }
    }
    nearby.sort((a, b) => a.d2 - b.d2);
    const wanted = new Set(), used = Object.create(null);
    for (const lane of nearby) {
      if (!lane.plans) {
        if(lane.home)lane.plans=yardLife(lane.home).plans;
        else{
          lane.plans = plan(lane, clear, heightAt);
          stats.checked++;
          if (lane.plans.length) stats.clear++;
        }
      }
      if(lane.home&&lane.d2>74**2)continue;
      for (const route of lane.plans) if ((!night || route.night) && lane.d2 < (PETS.includes(route.kind) ? 73 : 96) ** 2) {
        const count = used[route.kind] || 0;
        if (count >= pools[route.kind].length) continue;
        used[route.kind] = count + 1;
        wanted.add(route);
      }
    }
    for (const [route, p] of active) {
      if (wanted.has(route)) continue;
      p.offStreet = p._hiddenFar = true;
      if (p.lamp) p.lamp.visible = false;
      active.delete(route);
    }
    for (const route of wanted) {
      if (active.has(route)) continue;
      const p = pools[route.kind].find(p => p.offStreet);
      if (!p) continue;
      p.offStreet = p._hiddenFar = false;
      p._wOffX = p._wOffZ = 0;
      active.set(route, p);
    }
    stats.activeAnimals = 0;
    for (const p of active.values()) if (p.motion === 'lane') stats.activeAnimals++;
    stats.activePeople = active.size - stats.activeAnimals;
  }
  function update(camera, time, night) {
    if (!camera || camera.y > 95) {
      if (active.size) bind(1e7, 1e7, night);
      return;
    }
    const { x, z } = camera;
    if (night !== dark || (x - px) ** 2 + (z - pz) ** 2 >= 11 ** 2) bind(x, z, night);
    for (const [route, actor] of active) pose(actor, route, time, heightAt);
  }
  return {pools,update,stats,active};
}
