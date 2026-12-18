import * as T from 'three/webgpu';
import { joinery, ink, ash, slate, signs, LIME, BRICK, STONE, METAL } from '../world/landmark-joinery.js';
import { registerWalkablePlatform } from '../walkable-surfaces.js';
import { qinBoard } from '../world/qin.js';
import { villaX, villaZ } from './peach-terrace.js';

const cedar = 0x64422d;
const round = new T.CylinderGeometry(1, 1, 1, 10);
const tile = new T.CylinderGeometry(.83, 1, 1, 7);

// A through-opening. The diamond and vertical mullions are visible from
// either courtyard, with the next layer of trees framed through them.
function lattice(m, mid) {
  for (const s of signs) {
    m.box(ink, 0, mid + s * .446, 0, 1.674, .104, .273);
    m.box(cedar, s * .771, mid, 0, .115, .826, .242);
    m.box(ash, 0, mid + s * .514, 0, 1.831, .063, .326, STONE);
    for (const dz of signs) {
      m.strut([s * .401, mid, 0], [0, mid + dz * .374, 0], .043, .073, cedar);
      m.strut([s * .222, mid, 0], [0, mid + dz * .201, 0], .029, .053, cedar);
    }
    for (let j = 0; j < 3; j++) m.box(cedar, s * (.434 + j * .119), mid, 0, .033, .814, .054);
    m.box(ink, s * .593, mid, 0, .319, .042, .073);
  }
}

export function gardenWall(villa, ground, colliders, material) {
  const m = joinery(true);
  const posts = new Set();
  function span(ax, az, bx, bz, inner = false) {
    const dx = bx - ax, dz = bz - az;
    const count = Math.round(Math.hypot(dx, dz) / 3.38);
    const w = Math.hypot(dx, dz) / count, yaw = Math.atan2(-dz, dx);
    for (let i = 0; i < count; i++) {
      const x = ax + (i + .5) * dx / count, z = az + (i + .5) * dz / count;
      const r = dx / count / 2, t = dz / count / 2;
      const a = ground(x - r, z - t), b = ground(x + r, z + t);
      const lo = Math.min(a, b, ground(x, z)), hi = Math.max(a, b);
      const sill = hi + .343;
      const nearDoor = Math.abs(x) < 9 && dx > 0 && bz > 0;
      const top = hi + (inner ? 2.48 : 2.21) + (nearDoor ? .239 : 0);
      const window = inner ? (i % 2 === (ax > 0 ? 1 : count % 2)) : i % 4 === 2;
      const plaster = inner || window || nearDoor;
      const finish = plaster ? LIME : 5;
      const body = plaster ? 0xd4c8a8 : 0x8f754d;
      m.frame(x, 0, z, yaw);
      m.box(0x656859, 0, (lo + sill - .31) / 2, 0, w, sill - lo + .31, .373, BRICK);
      m.box(ash, 0, sill, 0, w, .082, .42, STONE);
      const mid = sill + 1.105;
      if (window) {
        m.box(body, 0, (sill + mid - .45) / 2, 0, w, mid - .45 - sill, .212, finish);
        m.box(body, 0, (top + mid + .45) / 2, 0, w, top - mid - .45, .212, finish);
        for (const s of signs) m.box(body, s * (w + 1.52) / 4, mid, 0, (w - 1.52) / 2, .901, .212, finish);
        lattice(m, mid);
      } else {
        m.box(body, 0, (sill + top) / 2, 0, w, top - sill, .212, finish);
        if (!plaster) for (const h of [sill + .192, top - .231]) m.box(cedar, 0, h, 0, w, .061, .274);
      }
      for (const s of signs) {
        const key = Math.round((x + s * r) * 100) + ':' + Math.round((z + s * t) * 100);
        if (!posts.has(key)) {
          posts.add(key);
          m.box(cedar, s * w / 2, (lo + top) / 2, 0, .169, top - lo + .083, .281);
          m.box(0x797564, s * w / 2, sill + .036, 0, .269, .199, .349, STONE);
        }
        m.box(ink, 0, top - .035, s * .128, w, .138, .148);
        m.box(slate, 0, top + .102, s * .169, w, .081, .394, STONE, s * .39);
        const tiles = Math.ceil(w / .23);
        for (let j = 0; j < tiles; j++) {
          m.part(tile, j % 3 ? 0x42534d : 0x485952, w * ((j + .5) / tiles - .5), top + .141, s * .184,
            .051, .436, .051, -s * 1.171, 0, 0, STONE);
        }
      }
      m.box(0x384a43, 0, top + .215, 0, w + .006, .119, .131, STONE);
      colliders?.push({
        type:'obb', cx:villaX + x, cz:villaZ + z, yaw, hx:w / 2 + .025, hz:.193, minY:lo - .3, maxY:top + .261,
      });
    }
  }
  for (const s of signs) span(s * 26, -28.8, s * 26, 28.8);
  span(-26, -28.8, 26, -28.8);
  span(-26, 28.8, -5.2, 28.8);
  span(5.2, 28.8, 26, 28.8);
  span(-26, 3.6, -3.39, 3.6, true);
  span(3.39, 3.6, 26, 3.6, true);
  const wall = new T.Mesh(m.finish(), material);
  wall.castShadow = wall.receiveShadow = true;
  wall.name = 'qingyin-walled-garden';
  villa.add(wall);
}

// An open stand, low seat and lacquered guqin facing the moon gate.
export function musicTable(villa, ground, colliders, material) {
  const x = -5.37, z = -2.16;
  const y = Math.max(ground(x, z),ground(x, z + .65));
  const m = joinery(true);
  m.box(0x787b70, 0, -.061, .204, 2.25, .258, 1.385, BRICK);
  m.box(0xa9a08d, 0, .091, .204, 2.33, .082, 1.441, STONE);
  function table(at, w, d, h) {
    for (const s of signs) {
      m.box(ink, s * w, .169, at, .109, .071, d * 2 + .203);
      m.box(cedar, 0, h - .101, at + s * d, w * 2, .112, .048);
      for (const sign of signs) {
        m.box(cedar, s * w, (h + .19) / 2, at + sign * d, .067, h - .19, .067);
        m.box(0xb08d58, s * w, h - .146, at + sign * d, .078, .031, .078, METAL);
      }
    }
    m.box(ink, 0, h - .035, at, 2 * w + .237, .07, 2 * d + .164);
    m.box(0x794528, 0, h + .008, at, 2 * w + .261, .026, 2 * d + .19);
  }
  table(0,.776,.181,.834);
  table(.611,.308,.111,.506);
  qinBoard(m, 0, .959);
  m.part(round, 0x446259, .736,.897,.086,.082,.075,.082,0,0,0,METAL);
  m.part(round, 0xbaa478, .736,.943,.086,.084,.018,.084,0,0,0,METAL);
  const stand = new T.Mesh(m.finish(),material);
  stand.name = 'qingyin-guqin';
  stand.castShadow = stand.receiveShadow = true;
  stand.position.set(x,y,z);
  villa.add(stand);
  registerWalkablePlatform(villa,{x,z:z+.204,width:2.33,depth:1.441,topY:y+.132,baseY:y-.19,exact:true});
  colliders?.push({type:'box',min:[villaX+x-.918,y-.13,villaZ+z-.278],max:[villaX+x+.918,y+.977,villaZ+z+.288]},
    {type:'box',min:[villaX+x-.435,y-.12,villaZ+z+.397],max:[villaX+x+.435,y+.542,villaZ+z+.829]});
}
