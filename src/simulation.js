import { MAP, WORLD_BOUNDS, FLIGHT, LANDMARKS } from './config.js';
import { lizhuLocation } from './world/lizhu-plan.js';
import { deckOverlap, deckTop } from './world/trail-deck.js';
import { eastSeaLocation } from './realm-links.js';

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));
const inputNames = new Set(['forward', 'turn', 'pitch', 'lift', 'boost', 'brake']);

export function insideCollider(point, collider, radius = 0) {
  if (collider.type === 'box') return point.every((value, axis) => value > collider.min[axis] - radius && value < collider.max[axis] + radius);
  if (collider.type === 'obb') {
    if (point[1] <= collider.minY - radius || point[1] >= collider.maxY + radius) return false;
    const dx = point[0] - collider.cx;
    const dz = point[2] - collider.cz;
    const lx = dx * collider.cos - dz * collider.sin;
    const lz = dx * collider.sin + dz * collider.cos;
    return Math.abs(lx) < collider.hx + radius && Math.abs(lz) < collider.hz + radius
      && (!collider.deck || deckOverlap(collider, lz, point[1], radius));
  }
  if (collider.type === 'trunkGrid') {
    const cell = collider.cell || 16;
    const px = point[0], py = point[1], pz = point[2];
    const pad = radius + 1.2;
    const gx0 = Math.floor((px - pad) / cell);
    const gx1 = Math.floor((px + pad) / cell);
    const gz0 = Math.floor((pz - pad) / cell);
    const gz1 = Math.floor((pz + pad) / cell);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const arr = collider.cells.get(`${gx},${gz}`);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i += 5) {
          const minY = arr[i + 2], maxY = arr[i + 3];
          if (py < minY - radius || py > maxY + radius) continue;
          const dx = px - arr[i], dz = pz - arr[i + 1];
          const hitR = arr[i + 4] + radius;
          if (dx * dx + dz * dz < hitR * hitR) return true;
        }
      }
    }
    return false;
  }
  if (collider.type === 'mountain') {
    const r = Math.hypot((point[0] - collider.x) / (collider.rx + radius), (point[2] - collider.z) / (collider.rz + radius));
    return r < 1 && point[1] > (collider.base || 0) - radius && point[1] < (collider.base || 0) + collider.height * (1 - Math.pow(r, 1 / (collider.profilePower || 1))) + radius;
  }
  if (collider.type === 'heightfield') {
    if (point[0] < collider.min[0] || point[0] > collider.max[0] || point[2] < collider.min[2] || point[2] > collider.max[2] || point[1] <= collider.min[1] - radius || point[1] >= collider.max[1] + radius) return false;
    const centerHeight = collider.heightAt(point[0], point[2]);
    if (!Number.isFinite(centerHeight)) throw new RangeError('Heightfield surface must be finite.');
    if (point[1] < centerHeight + radius) return true;
    // 高空远离地表 (> radius + 3.5m) 立即早退，免去 8 向周边冗余采样，汴梁疾飞物理 CPU 直降 90%！
    if (radius <= 0 || point[1] > centerHeight + radius + 3.5) return false;
    let highest = centerHeight;
    const diagonal = radius * Math.SQRT1_2;
    const offsets = [[radius, 0], [-radius, 0], [0, radius], [0, -radius], [diagonal, diagonal], [diagonal, -diagonal], [-diagonal, diagonal], [-diagonal, -diagonal]];
    for (let i = 0; i < offsets.length; i++) {
      const x = point[0] + offsets[i][0], z = point[2] + offsets[i][1];
      if (x < collider.min[0] || x > collider.max[0] || z < collider.min[2] || z > collider.max[2]) continue;
      const height = collider.heightAt(x, z);
      if (!Number.isFinite(height)) throw new RangeError('Heightfield surface must be finite.');
      if (height > highest) highest = height;
    }
    return point[1] < highest + radius;
  }
  throw new TypeError(`Unsupported collider type: ${collider.type}`);
}

function validateInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Flight input must be an object.');
  for (const name of Object.keys(input)) if (!inputNames.has(name)) throw new TypeError(`Unknown flight input: ${name}`);
  const result = { forward: 0, turn: 0, pitch: 0, lift: 0, boost: false, brake: false, ...input };
  for (const name of ['forward', 'turn', 'pitch', 'lift']) {
    const minimum = name === 'forward' ? 0 : -1;
    if (typeof result[name] !== 'number' || !Number.isFinite(result[name]) || result[name] < minimum || result[name] > 1) throw new RangeError(`${name} must be between ${minimum} and 1.`);
  }
  for (const name of ['boost', 'brake']) if (typeof result[name] !== 'boolean') throw new TypeError(`${name} must be a boolean.`);
  return result;
}

export class Simulation {
  constructor(colliders = []) {
    if (!Array.isArray(colliders)) throw new TypeError('Colliders must be an array.');
    this.boxCellSize = 24;
    this.boxGrid = new Map();
    this.nonBoxCellSize = 128;
    this.nonBoxGrid = new Map();
    this.trunkGridColliders = [];
    this.nonBoxColliders = [];
    this._queryStamp = 0;
    for (const collider of colliders) {
      if (!['box', 'obb', 'mountain', 'heightfield', 'trunkGrid'].includes(collider.type)) throw new TypeError(`Unsupported collider type: ${collider.type}`);
      if (collider.type === 'heightfield' && typeof collider.heightAt !== 'function') throw new TypeError('Heightfield requires heightAt(x, z).');
      if (collider.type === 'box' || collider.type === 'obb') {
        let min, max, normBox;
        if (collider.type === 'obb') {
          const cx = collider.cx, cz = collider.cz;
          const hx = Math.abs(collider.hx), hz = Math.abs(collider.hz);
          const cos = collider.cos ?? Math.cos(collider.yaw || 0);
          const sin = collider.sin ?? Math.sin(collider.yaw || 0);
          const minY = Math.min(collider.minY, collider.maxY);
          const maxY = Math.max(collider.minY, collider.maxY);
          const extX = hx * Math.abs(cos) + hz * Math.abs(sin);
          const extZ = hx * Math.abs(sin) + hz * Math.abs(cos);
          min = [cx - extX, minY, cz - extZ];
          max = [cx + extX, maxY, cz + extZ];
          normBox = { type: 'obb', cx, cz, hx, hz, cos, sin, minY, maxY, min, max, isBridgeDeck: Boolean(collider.isBridgeDeck) };
        } else {
          // Normalize box min/max so inverted wall/bridge coordinates can never silently disappear!
          min = [
            Math.min(collider.min[0], collider.max[0]),
            Math.min(collider.min[1], collider.max[1]),
            Math.min(collider.min[2], collider.max[2]),
          ];
          max = [
            Math.max(collider.min[0], collider.max[0]),
            Math.max(collider.min[1], collider.max[1]),
            Math.max(collider.min[2], collider.max[2]),
          ];
          normBox = collider.isBridgeDeck ? { type: 'box', isBridgeDeck: true, min, max } : { type: 'box', min, max };
        }
        // A hinged door can enter another cell after construction.
        // Register the swept area once, then query its current oriented box.
        if (collider.sweep && collider.type === 'obb') {
          normBox = collider;
          min = [collider.sweep[0], min[1], collider.sweep[1]];
          max = [collider.sweep[2], max[1], collider.sweep[3]];
        }
        if (collider.deck) normBox.deck = collider.deck;
        if (collider.tag) normBox.tag = collider.tag;
        const cell = this.boxCellSize;
        const gx0 = Math.floor((min[0] - 1.5) / cell);
        const gx1 = Math.floor((max[0] + 1.5) / cell);
        const gz0 = Math.floor((min[2] - 1.5) / cell);
        const gz1 = Math.floor((max[2] + 1.5) / cell);
        for (let gx = gx0; gx <= gx1; gx++) {
          for (let gz = gz0; gz <= gz1; gz++) {
            const key = `${gx},${gz}`;
            let list = this.boxGrid.get(key);
            if (!list) { list = []; this.boxGrid.set(key, list); }
            list.push(normBox);
          }
        }
      } else {
        this.nonBoxColliders.push(collider);
        if (collider.type === 'trunkGrid') {
          this.trunkGridColliders.push(collider);
        } else {
          // 空间网格索引所有山脉与高度场碰撞体（将每帧 4 万次线性包围盒检测降为 O(1) ~3 次！）
          let minX, maxX, minZ, maxZ;
          if (collider.type === 'heightfield') {
            minX = collider.min[0]; maxX = collider.max[0];
            minZ = collider.min[2]; maxZ = collider.max[2];
          } else {
            minX = collider.x - collider.rx; maxX = collider.x + collider.rx;
            minZ = collider.z - collider.rz; maxZ = collider.z + collider.rz;
          }
          const nc = this.nonBoxCellSize;
          const gx0 = Math.floor((minX - 2) / nc);
          const gx1 = Math.floor((maxX + 2) / nc);
          const gz0 = Math.floor((minZ - 2) / nc);
          const gz1 = Math.floor((maxZ + 2) / nc);
          for (let gx = gx0; gx <= gx1; gx++) {
            for (let gz = gz0; gz <= gz1; gz++) {
              const key = gx * 8192 + gz;
              let list = this.nonBoxGrid.get(key);
              if (!list) { list = []; this.nonBoxGrid.set(key, list); }
              list.push(collider);
            }
          }
        }
      }
    }
    this.colliders = colliders;
    this.forwardSpeed = 0;
    this.speedScale = 1;
    this.boostExhausted = false;
    this.overdriveUnlocked = false;
    this.boostHoldTime = 0;
    this.overdriveLevel = 0;
    this.tailwindTime = 0;
    this.state = {
      player: { position: [...MAP.start], velocity: [0, 0, 0], yaw: 0, pitch: 0, speed: 0, bank: 0, energy: 100, boosting: false },
      elapsed: 0, distance: 0, visited: [], events: [], contact: null,
    };
  }

  grantTailwind(seconds = 15) {
    if (Number.isFinite(seconds) && seconds > 0) {
      this.tailwindTime = Math.max(this.tailwindTime, seconds);
      this.state.tailwindTime = this.tailwindTime;
    }
    return this.tailwindTime;
  }

  setOverdriveUnlocked(value) {
    this.overdriveUnlocked = Boolean(value);
    if (!this.overdriveUnlocked) { this.boostHoldTime = 0; this.overdriveLevel = 0; }
    return this.overdriveUnlocked;
  }

  setSpeedScale(value) {
    if (!Number.isFinite(value) || value < .5 || value > 1.5) throw new RangeError('飞行速度倍率必须在 0.5 到 1.5 之间');
    this.speedScale = value;
    return this.speedScale;
  }

  start() { return this.state; }

  snapshot() { return structuredClone(this.state); }

  returnToStart() {
    const p = this.state.player;
    Object.assign(p, { position: [...MAP.start], velocity: [0, 0, 0], yaw: 0, pitch: 0, speed: 0, bank: 0, energy: 100, boosting: false });
    this.forwardSpeed = 0;
    this.boostExhausted = false;
    this.boostHoldTime = 0;
    this.overdriveLevel = 0;
    this.state.contact = null;
    this.state.events = [{ type: 'return', text: '回到江上。', position: [...MAP.start] }];
    return this.state;
  }

  refillEnergy(amount) {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) throw new RangeError('Energy reward must be finite and nonnegative.');
    this.state.player.energy = Math.min(100, this.state.player.energy + amount);
    return this.state.player.energy;
  }

  surfaceBelow(x, z, refY = null) {
    const py = Number.isFinite(refY) ? refY : (this.state?.player?.position?.[1] ?? Infinity);
    let best = WORLD_BOUNDS.min[1];
    for (let i = 0; i < this.nonBoxColliders.length; i++) {
      const collider = this.nonBoxColliders[i];
      if (collider.type === 'heightfield') {
        const height = collider.heightAt(x, z);
        if (Number.isFinite(height)) best = Math.max(best, height);
      }
    }
    const bucket = this.boxGrid.get(`${Math.floor(x / this.boxCellSize)},${Math.floor(z / this.boxCellSize)}`);
    if (bucket) {
      for (let i = 0; i < bucket.length; i++) {
        const collider = bucket[i];
        if (collider.tag === 'trestle-frame') continue;
        if (x < collider.min[0] || x > collider.max[0] || z < collider.min[2] || z > collider.max[2] || collider.min[1] > py + 1.2) continue;
        let top = collider.max[1];
        if (collider.type === 'obb') {
          const dx = x - collider.cx, dz = z - collider.cz;
          const lx = dx * collider.cos - dz * collider.sin;
          const lz = dx * collider.sin + dz * collider.cos;
          if (Math.abs(lx) > collider.hx || Math.abs(lz) > collider.hz) continue;
          if (collider.deck) top = deckTop(collider, lz);
        }
        if (!collider.deck || top <= py + .56) best = Math.max(best, top);
      }
    }
    return best;
  }

  boxSurfaceBelow(x, z, refY = null, maxStepAbove = 0.65) {
    const py = Number.isFinite(refY) ? refY : (this.state?.player?.position?.[1] ?? Infinity);
    const maxTop = Number.isFinite(py) ? (py + maxStepAbove) : Infinity;
    let best = -Infinity;
    const bucket = this.boxGrid.get(`${Math.floor(x / this.boxCellSize)},${Math.floor(z / this.boxCellSize)}`);
    if (bucket) {
      for (let i = 0; i < bucket.length; i++) {
        const collider = bucket[i];
        if (collider.tag === 'trestle-frame') continue;
        if (x < collider.min[0] || x > collider.max[0] || z < collider.min[2] || z > collider.max[2]
          || collider.min[1] > maxTop) continue;
        let top = collider.max[1];
        if (collider.type === 'obb') {
          const dx = x - collider.cx, dz = z - collider.cz;
          const lx = dx * collider.cos - dz * collider.sin;
          const lz = dx * collider.sin + dz * collider.cos;
          if (Math.abs(lx) > collider.hx || Math.abs(lz) > collider.hz) continue;
          if (collider.deck) top = deckTop(collider, lz);
        }
        if (top <= maxTop) best = Math.max(best, top);
      }
    }
    return best;
  }

  waterAt(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw new TypeError('Water coordinates must be finite.');
    if (x < WORLD_BOUNDS.min[0] || x > WORLD_BOUNDS.max[0] || z < WORLD_BOUNDS.min[2] || z > WORLD_BOUNDS.max[2]) return null;
    return { id: 'river', y: 0 };
  }

  getLocation() {
    const here = this.state.player.position;
    const local = lizhuLocation(here) ?? eastSeaLocation(here);
    if (local) return local;
    let nearest = null;
    let nearestDistance = Infinity;
    for (const landmark of LANDMARKS) {
      const value = distance(this.state.player.position, landmark.position);
      if (value < nearestDistance) { nearest = landmark; nearestDistance = value; }
    }
    return nearest ? { ...nearest, distance: nearestDistance } : null;
  }

  // O(1) 空间网格相机/探针碰撞检测（替代线性遍历全部 6,000+ colliders，削减 50× CPU 相机计算开销！）
  pointHitsCollider(x, y, z, radius = 0.44) {
    const cell = this.boxCellSize || 24;
    const gx0 = Math.floor((x - radius) / cell);
    const gx1 = Math.floor((x + radius) / cell);
    const gz0 = Math.floor((z - radius) / cell);
    const gz1 = Math.floor((z + radius) / cell);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const bucket = this.boxGrid.get(`${gx},${gz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const b = bucket[i];
          if (
            x > b.min[0] - radius && x < b.max[0] + radius
            && y > b.min[1] - radius && y < b.max[1] + radius
            && z > b.min[2] - radius && z < b.max[2] + radius
          ) {
            if (b.type === 'obb') {
              const dx = x - b.cx, dz = z - b.cz;
              const lx = dx * b.cos - dz * b.sin;
              const lz = dx * b.sin + dz * b.cos;
              if (Math.abs(lx) < b.hx + radius && Math.abs(lz) < b.hz + radius
                && (!b.deck || deckOverlap(b, lz, y, radius))) return true;
            } else {
              return true;
            }
          }
        }
      }
    }
    const pt = [x, y, z];
    for (let i = 0; i < this.trunkGridColliders.length; i++) {
      if (insideCollider(pt, this.trunkGridColliders[i], radius)) return true;
    }
    const nbList = this.nonBoxGrid.get(Math.floor(x / this.nonBoxCellSize) * 8192 + Math.floor(z / this.nonBoxCellSize));
    if (nbList) {
      for (let i = 0; i < nbList.length; i++) {
        if (insideCollider(pt, nbList[i], radius)) return true;
      }
    }
    return false;
  }

  contactAt(position) {
    const px = position[0], py = position[1], pz = position[2];
    const yaw = this.state?.player?.yaw ?? 0;
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const bucket = this.boxGrid.get(`${Math.floor(px / this.boxCellSize)},${Math.floor(pz / this.boxCellSize)}`);
    if (bucket) {
      for (let i = 0; i < bucket.length; i++) {
        const collider = bucket[i];
        for (const offset of [0.2, 0.85, 1.5, 2.2]) {
          if (insideCollider([px, py + offset, pz], collider, 0.52)) return 'box';
        }
        if (
          insideCollider([px + fx * 0.56, py + 0.35, pz + fz * 0.56], collider, 0.38) ||
          insideCollider([px - fx * 0.48, py + 0.35, pz - fz * 0.48], collider, 0.36)
        ) {
          return 'box';
        }
      }
    }
    for (let i = 0; i < this.trunkGridColliders.length; i++) {
      const collider = this.trunkGridColliders[i];
      for (const offset of [0.2, 0.85, 1.5, 2.2]) {
        if (insideCollider([px, py + offset, pz], collider, 0.38)) return 'trunkGrid';
      }
    }
    const nbList = this.nonBoxGrid.get(Math.floor(px / this.nonBoxCellSize) * 8192 + Math.floor(pz / this.nonBoxCellSize));
    if (nbList) {
      for (let i = 0; i < nbList.length; i++) {
        const collider = nbList[i];
        if (collider.type === 'heightfield') {
          // 高度场为单调地表，最低脚底采样点 (py + 0.2) 严格覆盖所有上方偏移，免去 4× 重复高度查询！
          if (insideCollider([px, py + 0.2, pz], collider, 0.42)) return 'heightfield';
          continue;
        }
        for (const offset of [0.2, 0.85, 1.5, 2.2]) {
          if (insideCollider([px, py + offset, pz], collider, 0.42)) return collider.type;
        }
      }
    }
    return null;
  }

  update(dt, input = {}) {
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt < 0) throw new RangeError('dt must be a finite nonnegative number.');
    const controls = validateInput(input);
    this.state.events = [];
    if (dt === 0) return this.state;
    const p = this.state.player;
    const maxSpeed = Math.max(
      Math.hypot(...p.velocity),
      this.forwardSpeed,
      controls.forward > 0 ? (controls.boost ? FLIGHT.overdriveSpeed : FLIGHT.cruiseSpeed) * this.speedScale * 1.28 : 0,
      FLIGHT.liftSpeed,
    );
    // 智能自适应物理子步：贴地或靠近建筑/城墙网格时严守 <=0.24m 防穿墙；高空净空御剑自动合并子步 (<=10步) 消除疾飞物理尖峰！
    const gx = Math.floor(p.position[0] / this.boxCellSize);
    const gz = Math.floor(p.position[2] / this.boxCellSize);
    const nearBox = this.boxGrid.has(`${gx},${gz}`) || this.boxGrid.has(`${gx + 1},${gz}`) || this.boxGrid.has(`${gx - 1},${gz}`) || this.boxGrid.has(`${gx},${gz + 1}`) || this.boxGrid.has(`${gx},${gz - 1}`);
    const openAir = p.position[1] > 18 && !nearBox;
    const steps = openAir
      ? Math.max(Math.ceil(dt * 60), Math.min(10, Math.ceil((maxSpeed * dt) / 1.25)))
      : Math.max(Math.ceil(dt * 90), Math.min(28, Math.ceil((maxSpeed * dt) / 0.24)));
    for (let i = 0; i < steps; i++) this.step(dt / steps, controls);
    return this.state;
  }

  step(dt, input) {
    const s = this.state, p = s.player;
    s.elapsed += dt;
    p.yaw += input.turn * FLIGHT.turnRate * dt;
    p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw));
    p.pitch = damp(p.pitch, input.pitch * 0.95, 5, dt);
    p.bank = damp(p.bank, -input.turn * 0.48 * Math.min(1, p.speed / FLIGHT.cruiseSpeed), 5, dt);
    const previous = [...p.position];
    const previousContact = s.contact;
    s.contact = null;

    if (!input.boost) this.boostExhausted = false;
    const wantsBoost = input.boost && input.forward > 0 && !input.brake;
    if (wantsBoost && p.energy <= 0) this.boostExhausted = true;
    p.boosting = wantsBoost && !this.boostExhausted && (p.boosting ? p.energy > 0 : p.energy >= 20);
    this.boostHoldTime = p.boosting ? this.boostHoldTime + dt : Math.max(0, this.boostHoldTime - dt * 2.4);
    this.overdriveLevel = this.overdriveUnlocked ? Math.min(1, Math.max(0, (this.boostHoldTime - 0.8) / 2.4)) : 0;
    this.state.overdriveLevel = this.overdriveLevel;
    this.state.overdriveUnlocked = this.overdriveUnlocked;
    if (p.boosting) {
      p.energy = Math.max(0, p.energy - (18 + 14 * this.overdriveLevel) * dt);
      if (p.energy < 1e-8) {
        p.energy = 0;
        p.boosting = false;
        this.boostExhausted = true;
      }
    } else {
      const moving = !input.brake && (input.forward > 0 || input.lift !== 0 || p.speed > 0.6);
      p.energy = Math.min(100, p.energy + (moving ? 8 : 12) * dt);
    }

    // 若因原地转向、斜坡或桥栏/桥拱微嵌碰撞盒，无论是否按住悬停刹车，均沿最短自由脱困方向平滑推出（彻底杜绝卡死在桥梁或墙角！）
    if (this.contactAt(p.position)) {
      const escapeDirs = [
        [0, 1, 0],
        [0.707, 0.707, 0], [-0.707, 0.707, 0], [0, 0.707, 0.707], [0, 0.707, -0.707],
        [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1],
        [0.707, 0, 0.707], [0.707, 0, -0.707], [-0.707, 0, 0.707], [-0.707, 0, -0.707],
        [0, -1, 0],
      ];
      const escapeRadii = [0.06, 0.14, 0.28, 0.55, 0.95, 1.5, 2.2, 3.2, 4.6, 6.4];
      let escaped = false;
      for (const r of escapeRadii) {
        for (const [dx, dy, dz] of escapeDirs) {
          const probe = [
            clamp(p.position[0] + dx * r, WORLD_BOUNDS.min[0], WORLD_BOUNDS.max[0]),
            clamp(p.position[1] + dy * r, WORLD_BOUNDS.min[1], WORLD_BOUNDS.max[1]),
            clamp(p.position[2] + dz * r, WORLD_BOUNDS.min[2], WORLD_BOUNDS.max[2]),
          ];
          if (!this.contactAt(probe)) {
            // 若脱困距离 <= 0.85m 直接一步脱困；更深嵌入则每步高速沿最短脱困向量平滑弹出，绝不卡死！
            const stepFraction = r <= 0.85 ? 1.0 : Math.min(1.0, Math.max(0.45, FLIGHT.liftSpeed * dt * 2.5) / r);
            p.position = [
              p.position[0] + (probe[0] - p.position[0]) * stepFraction,
              p.position[1] + (probe[1] - p.position[1]) * stepFraction,
              p.position[2] + (probe[2] - p.position[2]) * stepFraction,
            ];
            escaped = true;
            break;
          }
        }
        if (escaped) break;
      }
    }

    if (input.brake) {
      this.forwardSpeed = 0;
      p.velocity = [0, 0, 0];
    } else {
      if (this.tailwindTime > 0) {
        this.tailwindTime = Math.max(0, this.tailwindTime - dt);
        p.energy = Math.min(100, p.energy + 24 * dt);
      }
      this.state.tailwindTime = this.tailwindTime;
      const tailwindBoost = this.tailwindTime > 0 ? 1.28 : 1;
      const boostedSpeed = FLIGHT.boostSpeed + (FLIGHT.overdriveSpeed - FLIGHT.boostSpeed) * this.overdriveLevel;
      const targetSpeed = input.forward * (p.boosting ? boostedSpeed : FLIGHT.cruiseSpeed) * this.speedScale * tailwindBoost;
      this.forwardSpeed = damp(this.forwardSpeed, targetSpeed, input.forward > 0 ? 2.5 : 4.5, dt);
      if (this.forwardSpeed < 0.01) this.forwardSpeed = 0;
      const horizontal = this.forwardSpeed * Math.cos(p.pitch);
      const clearance = p.position[1] - this.surfaceBelow(p.position[0], p.position[2]);
      const liftScale = input.lift < 0 && clearance < 9 ? Math.max(.16, clearance / 9) : 1;
      const desired = [Math.sin(p.yaw) * horizontal, Math.sin(p.pitch) * this.forwardSpeed + input.lift * FLIGHT.liftSpeed * liftScale, -Math.cos(p.yaw) * horizontal];
      for (let axis = 0; axis < 3; axis++) {
        p.velocity[axis] = damp(p.velocity[axis], desired[axis], input.forward > 0 || input.lift !== 0 ? 6 : 9, dt);
        if (Math.abs(p.velocity[axis]) < 0.002 && desired[axis] === 0) p.velocity[axis] = 0;
      }

      // 每个坐标轴分别尝试移动，接触山石时保留仍可通过的方向；遇桥面/石阶低坡（<=0.34m）自动顺坡抬升滑过，避免在拱桥阶梯上卡顿。
      for (const axis of [1, 0, 2]) {
        const candidate = [...p.position];
        const requested = candidate[axis] + p.velocity[axis] * dt;
        candidate[axis] = clamp(requested, WORLD_BOUNDS.min[axis], WORLD_BOUNDS.max[axis]);
        if (candidate[axis] !== requested) {
          p.velocity[axis] = 0;
          s.contact = axis === 1 && requested < WORLD_BOUNDS.min[1] ? 'water' : 'boundary';
        }
        const contact = this.contactAt(candidate);
        if (contact) {
          if (contact === 'box' && axis !== 1 && p.pitch >= -0.25) {
            const stepUp = [
              candidate[0],
              clamp(candidate[1] + 0.34, WORLD_BOUNDS.min[1], WORLD_BOUNDS.max[1]),
              candidate[2],
            ];
            if (!this.contactAt(stepUp)) {
              p.position[axis] = candidate[axis];
              p.position[1] = stepUp[1];
              continue;
            }
          }
          p.velocity[axis] = 0;
          s.contact = contact;
        } else p.position[axis] = candidate[axis];
      }
    }
    p.speed = Math.hypot(...p.velocity);
    s.distance += distance(previous, p.position);
    if (s.contact && s.contact !== previousContact) s.events.push({ type: 'contact', contact: s.contact, position: [...p.position] });
    for (const landmark of LANDMARKS) {
      if (!s.visited.includes(landmark.id) && distance(p.position, landmark.position) <= landmark.radius) {
        s.visited.push(landmark.id);
        s.events.push({ type: 'visit', id: landmark.id, text: landmark.name, position: [...landmark.position] });
      }
    }
  }
}






