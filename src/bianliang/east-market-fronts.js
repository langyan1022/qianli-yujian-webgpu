import * as THREE from 'three/webgpu';
import { plaqueGlyphs } from '../plaque.js';
import { computeBuildingParametricDNA } from '../song-building-assets.js';
import { EAST_MARKET_STALLS, MARKET_Z } from './east-market-layout.js';

// One atlas and one indexed mesh per street section. The first four rows
// contain shop names, the last two contain textiles and surface finishes.
const names = ['周家茶坊', '沈記香鋪', '陳家酒肆', '汴梁書坊', '青瓷行', '潘家綾錦', '李家藥鋪', '三元客店',
  '清風茶肆', '宋家布帛', '雲彩香鋪', '章家酒肆', '徐家瓷器', '松煙書坊', '春和堂', '永安客棧'];
const trades = ['茶坊','香鋪','酒肆','書坊','瓷器','布帛','藥鋪','客店',
  '茶坊','布帛','香鋪','酒肆','瓷器','書坊','藥鋪','客店'];
export const shopTrade = index => trades[index % trades.length];
const WOOD = 20, STONE = 21, REED = 22, WHITE = 23;
const dark = 0x40291e, amber = 0xbb7241, brass = 0xd9a95a, vermilion = 0x8c3523;
function cell(id) {
  return [id % 4 * 512, id < 16 ? (id >> 2) * 128 : id < 20 ? 512 : 768, 512, id < 16 ? 128 : 256];
}
function marketAtlas() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const noise = i => .5 + .5 * Math.sin(i * 342.4 + 357 * Math.cos(i * 43));
  function line(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  line(0, 0, 2048, 1024, '#ffffff');
  for (let id = 0; id < WHITE; id++) {
    const [x, y, w, h] = cell(id);
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    if (id < 16) {
      line(0, 0, w, h, ['#303c38', '#703122', '#45302b', '#26404a'][id % 4]);
      for (let j = 0; j < h; j += 2) line(0, j, w, 1, 'rgba(16,10,6,.14)');
      c.strokeStyle = '#daab68';
      for (const inset of [11, 18]) {
        c.lineWidth = inset === 11 ? 4 : 1.8;
        c.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset);
      }
      c.fillStyle = '#ffdf9a';
      c.font = 'bold 81px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const label = plaqueGlyphs(names[id]);
      for (let j = 0; j < label.length; j++) {
        c.fillText(label[j], 256 + (j - (label.length - 1) / 2) * 96, 66);
      }
      line(36, 78, 18, 19, '#bc4730');
    } else if (id < 20) {
      line(0, 0, w, h, ['#36574e', '#893c2c', '#35506d', '#935e33'][id - 16]);
      for (let i = 0; i < w; i += 4) line(i, 0, 1, h, 'rgba(255,229,170,.12)');
      for (let j = 0; j < h; j += 4) line(0, j, w, 1, 'rgba(9,7,6,.16)');
      c.strokeStyle = '#e4ba77';
      c.lineWidth = 4;
      c.strokeRect(14, 14, w - 28, h - 28);
      for (let j = 0; j < 2; j++) {
        const z = j ? 218 : 38;
        for (let i = 0; i < 15; i++) {
          c.beginPath();
          c.moveTo(31 + i * 30, z + 8);
          c.lineTo(46 + i * 30, z - 8);
          c.lineTo(61 + i * 30, z + 8);
          c.stroke();
        }
      }
      for (let j = -1; j <= 1; j += 2) {
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.ellipse(256 + j * (122 + 34 * i), 128, 21, 10 + i * 6, j * .62, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.beginPath();
      c.arc(256, 128, 66, 0, Math.PI * 2);
      c.stroke();
      c.font = 'bold 94px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#ffe0a0';
      c.fillText('茶餅絹果'[id - 16], 256, 130);
    } else if (id === STONE) {
      line(0, 0, w, h, '#545454');
      for (let j = 0; j < 5; j++) for (let i = -1; i < 4; i++) {
        const u = i * 160 + j % 2 * 77, v = j * 52, shade = 178 + 54 * noise(i + 4 * j);
        line(u, v, 157, 49, 'rgb(' + shade + ',' + shade + ',' + shade + ')');
        line(u, v, 157, 3, '#ededed');
        line(u, v + 46, 157, 3, '#979797');
      }
      for (let n = 0; n < 5100; n++) line(noise(n) * w, noise(n + 13) * h, 3, 2, 'rgba(35,34,29,.09)');
    } else if (id === WOOD) {
      line(0, 0, w, h, '#f0e6d9');
      for (let i = 0; i < 158; i++) {
        c.lineWidth = .75 + 2 * noise(i);
        c.strokeStyle = 'rgba(77,44,28,' + (.05 + .23 * noise(i)) + ')';
        c.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = h * noise(7 * i) + 4 * Math.sin(x * .032 + i) + 7 * Math.sin(x * .014 + i);
          c.lineTo(x, y);
        }
        c.stroke();
      }
    } else {
      line(0, 0, w, h, '#937448');
      for (let j = 0; j < h; j += 9) {
        line(0, j, w, 7, noise(j) > .52 ? '#d6b17d' : '#e3c38c');
        line(0, j + 1, w, 2, '#fbe1af');
      }
      for (let i = 0; i < w; i += 36) line(i, 0, 3, h, '#775235');
    }
    c.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Bake each local frame once. Both sides of the street face the lane and
// inherit the model's independent width, height and depth variations.
function builder() {
  const box = new THREE.BoxGeometry(), face = new THREE.PlaneGeometry();
  const disc = new THREE.CylinderGeometry(.5, .5, 1, 8).rotateX(Math.PI / 2);
  // A roll tile is open underneath. Its rear is buried in the tile bed.
  const tileCap = new THREE.CylinderGeometry(.5,.5,1,5,1,false,Math.PI/2,Math.PI).rotateX(Math.PI/2);
  tileCap.setIndex(Array.from(tileCap.index.array.slice(0,45)));
  const jar = new THREE.CylinderGeometry(.5, .425, 1, 8);
  const c = new THREE.Color(), chunks = new Map();
  const cells = Array.from({length:24}, (_, i) => cell(i));
  let part, ox, oy, oz, sx, sy, sz;
  function frame(x, y, z, width, height, depth) {
    ox = x; oy = y; oz = z; sx = width; sy = height; sz = depth;
    const key = Math.floor((x - 85) / 76);
    if (!chunks.has(key)) chunks.set(key, { p: [], n: [], uv: [], rgb: [], ix: [] });
    part = chunks.get(key);
  }
  function put(shape, x, y, z, w, h, d, tint, tile, shade) {
    const {position, normal, uv} = shape.attributes;
    const start = part.p.length / 3;
    const [u0, v0, tw, th] = cells[tile];
    c.setHex(tint);
    for (let i = 0; i < position.count; i++) {
      const up = position.getY(i);
      part.p.push(ox + sx * (x + w * position.getX(i)), oy + sy * (y + h * up), oz + sz * (z + d * position.getZ(i)));
      part.n.push(Math.sign(sx) * normal.getX(i), normal.getY(i), Math.sign(sz) * normal.getZ(i));
      const k = (1 - shade * (up + .5)) * (normal.getY(i) < -.5 ? .58 : 1);
      part.rgb.push(c.r * k, c.g * k, c.b * k);
      if (tile === WHITE) part.uv.push(.875,.125);
      else part.uv.push((u0 + 6 + uv.getX(i) * (tw - 12)) / 2048, 1 - (v0 + th - 6 - uv.getY(i) * (th - 12)) / 1024);
    }
    for (const i of shape.index.array) part.ix.push(start + i);
  }
  function plank(x, y, z, w, h, d, tint = dark, tile = WHITE, shade = .18) {
    put(box, x, y, z, w, h, d, tint, tile, shade);
  }
  function panel(x, y, z, w, h, tile, tint = 0xffffff, shade = 0) {
    put(face, x, y, z, w, h, 1, tint, tile, shade);
  }
  function roll(x, y, z, tint) {
    put(tileCap,x,y,z,.215,.221,.55,tint,WHITE,0);
  }
  function round(x, y, z, diameter, length, tint, vertical = false) {
    const [h,d] = vertical ? [length,diameter] : [diameter,length];
    put(vertical ? jar : disc, x, y, z, diameter, h, d, tint, WHITE, .08);
  }
  function finish(parent) {
    box.dispose(); face.dispose(); disc.dispose(); jar.dispose(); tileCap.dispose();
    const material = new THREE.MeshStandardMaterial({ vertexColors:true, map:marketAtlas(), roughness:.79 });
    const meshes = [];
    for (const [id, batch] of chunks) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(batch.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(batch.n, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(batch.rgb, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
      geo.setIndex(batch.ix);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = 'east-market-fronts-' + id;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }
  return { frame, plank, panel, round, roll, finish };
}

function shop({ plank, panel, round, roll }, i) {
  const paint = [vermilion, 0x5a4936, 0x4c665a, 0x87482e][i % 4];
  for (const [front, base, thickness] of [[4.49,3.826,.262]]) {
    // Follow the same upturned corners as the existing tile skin. Cap the
    // tile courses and tie exposed rafter tails back into the cornice.
    for (let j = 0; j <= 30; j++) {
      const u = (j + .5) / 31;
      const x = -5.462 + u * 11.556, y = base + .152 * Math.abs(u * 2 - 1) ** 3.6;
      const slate = [0x566065, 0x495860, 0x53626a][(j + i) % 3];
      roll(x, y - .036, front - .22, slate);
      plank(x, y - thickness + .023, front - .305, .117, .131, .74, 0x754329);
      panel(x, y - thickness + .022, front + .067, .087, .095, WHITE, 0xc29961);
    }
  }
  // Interlocking support blocks below the main lintel.
  for (const x of [-4.34, -1.05, .238, 2.583, 5.28]) {
    plank(x,3.205,4.012,.43,.145,.38,paint);
    plank(x,3.309,4.13,.72,.112,.295,0x815335);
    for (const side of [-1,1]) {
      plank(x + side * .276,3.389,4.133,.151,.14,.298,paint);
      panel(x + side * .276,3.39,4.284,.079,.073,WHITE,brass);
    }
    plank(x,3.486,4.217,.24,.147,.46,paint);
    plank(x,1.427,3.877,.3,.067,.307,0x716154);
  }
  // Raised shop name with a double wooden reveal and two iron mountings.
  const cx = i % 3 === 2 ? -.72 : 1.19;
  for (const s of [-1,1]) plank(cx + 1.03 * s,3.66,4.475,.132,.31,.444,dark);
  plank(cx,3.747,4.719,2.86,.741,.143,0x61371d,WOOD);
  plank(cx,3.746,4.801,2.74,.665,.056,brass);
  panel(cx,3.746,4.832,2.696,.631,i % 16,0xffffff,.08);

  // A deep display cabinet sits on the sill rather than over the entry.
  // Apothecary drawers alternate with jars and strapped bundles of paper.
  const cab = i % 2 ? -2.69 : 3.91;
  plank(cab,2.015,2.674,2.307,1.545,.157,0x231911,WOOD,.45);
  for (const side of [-1,1]) plank(cab + side * 1.117,2.04,2.933,.09,1.61,.442,paint);
  for (const h of [1.292,1.797,2.28,2.79]) plank(cab,h,2.93,2.35,.071,.519,0x945c36,WOOD);
  for (let j = 0; j < 5; j++) {
    const x = cab + .422 * (j - 2);
    for (const h of [1.546,2.034]) {
      plank(x,h,2.978,.395,.399,.339,0x935436,WOOD,.38);
      panel(x,h,3.152,.191,.091,WHITE,0xd4bc87);
      round(x,h-.088,3.168,.052,.042,brass);
    }
    if ((i+j)%3 === 1) {
      for (let n=0;n<3;n++) plank(x,2.36+n*.084,2.964,.346,.078,.247,n===1?paint:0xddc098);
      plank(x,2.447,3.101,.038,.256,.018,dark);
    } else {
      const height = .25+.054*((i+j)%3);
      round(x,2.316 + height/2,2.965,.25,height,[0x788f7d,0x6e3624,0xb88f64][(i+j)%3],true);
      round(x,2.331+height,2.965,.165,.056,dark,true);
      panel(x,2.454,3.093,.086,.137,WHITE,0xf3dbad);
    }
  }

  for (let j = 0; j < 5; j++) {
    const x = -3.415 + j*1.925;
    if ((i+j)%4 < 2) {
      for (const y of [5.379,6.10]) plank(x,y,2.455,1.793,.048,.066,paint);
    } else {
      const h = .41 + ((i*3+j)%5)*.135;
      plank(x,5.73,2.437,1.77,1.068,.06,0x4f4131,WOOD,.5);
      panel(x,6.262-h/2,2.49,1.742,h,REED,0xe5d7bf,.52);
      plank(x,6.262-h,2.49,1.77,.053,.088,amber);
      for (const s of [-1,1]) plank(x+s*.509,6.262-h/2,2.516,.028,h,.023,dark);
    }
  }
}

function courtyard({ plank, panel }, i) {
  // The courtyard model's plaster is at z=5.07 and the entrance is inset.
  plank(0,3.48,5.162,3.53,.365,.245,vermilion,WOOD);
  panel(0,3.469,5.294,1.52,.343,14 + i % 2);
  for (const s of [-1,1]) {
    plank(1.421*s,1.82,5.134,.22,3.19,.26,0x64311d,WOOD);
    plank(1.421*s,.453,5.153,.339,.505,.341,0x928679,STONE);
    const x = s*3.064;
    plank(x,.505,5.107,3.022,.699,.071,0x8e948a,STONE,.16);
    plank(x,.879,5.134,3.055,.101,.157,0x67695e);
    plank(x,2.37,5.169,1.688,1.378,.189,0x403a34);
    panel(x,2.37,5.269,1.50,1.204,REED,0x817462,.52);
    for (let j=-3;j<=3;j++) plank(x+j*.191,2.37,5.306,.044,1.234,.072,dark);
    for (const y of [1.931,2.37,2.798]) plank(x,y,5.344,1.52,.056,.077,dark);
    for (const y of [1.68,3.066]) plank(x,y,5.274,1.862,.121,.416,0x706557);
    plank(x,3.175,5.279,1.995,.131,.559,0x4a5050);
  }
}

function stall({ plank, panel, round }, index, kind) {
  const low = 2.62 + ((index+1)%3)*.065;
  const trade = index%4;
  // Painted cloth, pegged counter frame and worn ledge.
  for (const s of [-1,1]) {
    panel(.78*s,.468,.669,1.311,.445,16+trade,0xffffff,.18);
    for (const h of [.18,.762]) round(1.504*s,h,.689,.04,.029,brass);
    for (const v of [-.94,.94]) {
      const x = 1.86*s;
      plank(x,.082,v,.207,.164,.207,0x777364,STONE);
      round(x,.219,v,.145,.12,0x967346,true);
    }
  }
  plank(0,.841,.701,3.246,.064,.027,amber,WOOD);
  for (const j of [-1,0,1]) plank(j*1.498,.466,.682,.059,.536,.028,dark,WOOD);
  // The lantern's wire ribs and braided drop connect the paper to its tassel.
  const cap = low-.205;
  for (let j=0;j<=3;j++) round(1.5,cap-j*.123,.94,.36-j*.016,.017,0x945028,true);
  round(1.5,cap-.502,.94,.03,.181,brass,true);
  round(1.5,cap-.562,.94,.084,.07,vermilion,true);

  // Keep the central reach clear for the exchange animation and the shop blind.
  const x = index%3===1 ? -1.302 : 1.307;
  const z = -.432;
  for (const h of [.142,.402]) {
    plank(x,h,z,.719,.256,.69,0xc18546,WOOD,.28);
    for (const s of [-1,1]) plank(x+s*.29,h,z+.356,.056,.252,.044,dark);
  }
  if (kind === 'tea' || kind === 'fruit') {
    for (const s of [-1,1]) {
      const u = x+s*.162;
      round(u,.749,z,.279,.437,s===-1?0x416359:0x74412c,true);
      round(u,.978,z,.277,.05,brass,true);
      panel(u,.767,z+.148,.157,.179,WHITE,0xe3bf89);
    }
  } else {
    for (let j = 0; j < 3; j++) {
      if (kind === 'food') {
        round(x,.606+j*.15,z,.579,.145,0xc59553,true);
        round(x,.669+j*.15,z,.601,.031,0x8e5425,true);
      } else {
        plank(x,.587+j*.119,z,.606,.119,.512,[0x385458,0xb17461,0xcfae74][j]);
      }
    }
  }
}

export function createMarketFronts(parent, placements, groundY) {
  const b = builder(), porches = [];
  let row = 0, court = 0;
  for (const p of placements) {
    const shopHouse = p.id === 'song-two-story-shop' && Math.abs(p.z-MARKET_Z) === 13;
    const courtHouse = p.id === 'song-whitewall-courtyard' && Math.abs(Math.abs(p.z-MARKET_Z)-13.8)<.01;
    if ((!shopHouse && !courtHouse) || p.x < 96 || p.x > 372) continue;
    const dna = computeBuildingParametricDNA(p.id, p.x, p.z, p.region);
    const direction = p.z > MARKET_Z ? -1 : 1;
    b.frame(p.x, p.y, p.z, direction*p.scaleXZ*dna.scaleXMul, p.scaleY*dna.scaleYMul, direction*p.scaleXZ*dna.scaleZMul);
    if (shopHouse) {
      porches.push({x:p.x, z:MARKET_Z - direction*7.24, half:3.02+(row%4)*.26, direction});
      shop(b, row++);
    }
    else courtyard(b, court++);
  }
  for (const s of EAST_MARKET_STALLS) {
    b.frame(s.x, groundY, s.z, -s.side, 1, -s.side);
    stall(b, s.index, s.kind);
  }
  const pieces = b.finish(parent);
  return (camera, shade) => {
    for (const piece of pieces) {
      const limit = piece.visible ? 79 : 69;
      piece.visible = piece.geometry.boundingBox.distanceToPoint(camera) < limit;
    }
    if (!shade) return;
    for (const {x,z,half,direction} of porches) {
      if ((x-camera.x)**2+(z-camera.z)**2 > 72**2) continue;
      shade.add(x, groundY-.02, z-direction*.97, 12.5, 5.1);
      shade.add(x-half, groundY+.08, z, 1.08, .62);
      shade.add(x+half, groundY+.08, z, 1.08, .62);
    }
  };
}
