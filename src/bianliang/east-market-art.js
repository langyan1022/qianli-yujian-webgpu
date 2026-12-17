import * as THREE from 'three/webgpu';
import { EAST_MARKET_STALLS, marketCanopy, marketPorch } from './east-market-layout.js';
import { shopTrade } from './east-market-fronts.js';
import { computeBuildingParametricDNA } from '../song-building-assets.js';

// Fronts face local +Z. The paving sits 12 cm above the city datum.
// The front ledge and the space behind it are reserved for the customer and the vendor.
const TRADES = {
  tea:   { labels: ['點茶', '新茗'], textile: [0x55736a, 0x687d80] },
  food:  { labels: ['蒸餅', '包子'], textile: [0x995945, 0xb38a59] },
  cloth: { labels: ['羅絹', '綾錦'], textile: [0x425c73, 0x806375] },
  fruit: { labels: ['鮮果', '時果'], textile: [0xb19a63, 0x78805d] },
};
const LABELS = [...Object.values(TRADES).flatMap(v => v.labels), '藥鋪', '酒肆', '茶坊', '書坊', '香鋪', '布帛', '客店', '瓷器'];

function makeFabrics() {
  // Shared weave and a single four-by-four sheet of shop signs.
  function paintedTexture(size, draw) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const c = canvas.getContext('2d');
    if (!c) return null;
    draw(c);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }
  const weave = paintedTexture(128, c => {
    c.fillStyle = '#f9f6ed';
    c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 2) {
      c.fillStyle = 'rgba(81,55,31,' + (0.09 + 0.07 * Math.cos(3.6 * i)) + ')';
      c.fillRect(0, i, 128, 1);
      c.fillRect(i, 0, 1, 128);
    }
  });
  if (weave) weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  const lettering = paintedTexture(1024, c => {
    LABELS.forEach((label, i) => {
      c.save();
      c.translate((i % 4) * 256, Math.floor(i / 4) * 256);
      c.fillStyle = i % 3 === 1 ? '#d9ba84' : '#ecdcb1';
      c.fillRect(0, 0, 256, 256);
      c.strokeStyle = i % 2 ? '#76432b' : '#40584f';
      c.lineWidth = 6;
      c.strokeRect(12, 8, 232, 240);
      c.lineWidth = 2;
      c.strokeRect(21, 14, 214, 228);
      c.scale(2, 1);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = 'bold 84px KaiTi, STKaiti, "Noto Serif CJK SC", serif';
      c.fillStyle = '#302720';
      c.fillText(label[0], 62, 73);
      c.fillText(label[1], 62, 177);
      c.fillStyle = '#993c27';
      c.fillRect(92, 212, 13, 13);
      c.restore();
    });
  });
  const sign = new THREE.MeshStandardMaterial({ map: lettering, roughness: 0.9, side: THREE.DoubleSide });
  return { weave, sign };
}

// Folded cloth with a rolled front hem. The roof springs from the four frame corners.
function fabricPanel(parent, material, cols, rows, point, uv, castShadow = true) {
  const pos = [], uvs = [], index = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows;
      pos.push(...point(u, v));
      uvs.push(...uv(u, v));
      if (i && j) {
        const a = j * (cols + 1) + i;
        index.push(a - cols - 2, a - 1, a, a, a - cols - 1, a - cols - 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildEastMarketArt(ctx, streetBuildings, streetZ, streetY) {
  const { staticGroup, km, addBeam, addBox, addCyl, colliders, addMountedLantern, nightLanternRed, nightLanternGold } = ctx;
  const { weave, sign } = makeFabrics();
  const materials = new Map();
  function pigment(color, cloth = false) {
    const key = color + (cloth ? '-cloth' : '');
    if (!materials.has(key)) {
      const m = new THREE.MeshStandardMaterial({
        color, roughness: cloth ? 0.90 : 0.8, map: cloth ? weave : null,
        side: cloth ? THREE.DoubleSide : THREE.FrontSide,
      });
      materials.set(key, m);
    }
    return materials.get(key);
  }
  const { cedarWarm: wood, cypressDark: dark, darkWalnut: walnut } = km;
  const rope = pigment(0xb59868);
  const wicker = pigment(0xc29459);
  const reed = pigment(0x946538);
  const hemp = pigment(0xe2c796, true);
  const celadon = pigment(0x94ada0);
  const stoneware = pigment(0x623c2d);
  const rim = pigment(0x3e2e24);
  const darkTea = pigment(0x784325);
  const ivory = pigment(0xf4e3c5);
  const contact = new THREE.MeshBasicMaterial({
    color: 0x271b12, transparent: true, opacity: 0.26, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const shadow = (g, w, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), contact);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + 0.003, z);
    g.add(m);
  };
  function groupAt(x, z, side) {
    const g = new THREE.Group();
    g.position.set(x, streetY, z);
    g.rotation.y = side > 0 ? Math.PI : 0;
    staticGroup.add(g);
    return g;
  }
  function banner(g, label, x, top, z, width) {
    const h = width * 2.04;
    const cell = LABELS.indexOf(label);
    const sag = (u, v) => 0.034 * Math.sin(13 * u + 0.65 * v) * v;
    addBeam(g, [x - width * 0.64, top, z], [x + width * 0.64, top, z], 0.029, dark);
    fabricPanel(g, sign, 8, 3, (u, v) => [
      x + (u - 0.5) * width + v * v * 0.035, top - h * v - v * sag(u, v), z + sag(u, v),
    ], (u, v) => [(cell % 4 + 0.01 + 0.98 * u) / 4, 1 - (Math.floor(cell / 4) + 0.01 + 0.98 * v) / 4]);
  }

  function awning(g, half, rear, front, high, low, fabric, drop, split = false) {
    const edge = (u, v) => {
      const fold = 0.032 * Math.sin(u * Math.PI * 12);
      const sag = (split ? Math.sin(Math.PI * u * 2) ** 2 : Math.sin(Math.PI * u)) * Math.sin(Math.PI * v);
      return [(u * 2 - 1) * half, high + v * (low - high) - 0.105 * sag + fold * v,
        rear + v * (front - rear)];
    };
    const uv = (u, v) => [u * half * 1.6, v * (front - rear)];
    fabricPanel(g, fabric, 18, 4, edge, uv);
    // Separate selvage panels catch light along the irregular edge.
    for (let p = 0; p < 4; p++) {
      const apron = (u, v) => {
        const x = (p + u * 0.998) / 4;
        const [px, py] = edge(x, 1);
        return [px, py - v * (drop + 0.03 * Math.sin(Math.PI * u)), front + 0.025 * v * Math.sin(8 * u + p)];
      };
      fabricPanel(g, fabric, 6, 1, apron, uv);
      fabricPanel(g, hemp, 6, 1, (u, v) => {
        const [x, y, z] = apron(u, 0.76 + 0.09 * v);
        return [x, y, z + 0.006];
      }, uv);
    }
  }

  // The structure provides the porch, doors and roof. Furnish the counter
  // in its scaled local frame, leaving the middle flight unobstructed.
  function shopFront(b, i, dna) {
    const g = new THREE.Group();
    g.position.set(b.x, b.y, b.z);
    g.rotation.y = b.yaw;
    g.scale.set(b.scaleXZ * dna.scaleXMul, b.scaleY * dna.scaleYMul, b.scaleXZ * dna.scaleZMul);
    staticGroup.add(g);
    const paint = [walnut, km.vermilion, wood, dark, wood][i % 5];
    const timber = (x, y, z, w, h, d, mat = paint) =>
      addBox(g, [w, h, d], [x, y, z], mat, null, mat === km.xuanPaperGlow ? 0 : 1.8);

    // Complete the cross beams and suspend a blind over one display bay.
    for(const x of [-4.34,-1.05,.238,2.583,5.28])
      timber(x,3.31,3.131,.167,.139,1.536);
    const blindX = i % 2 ? -2.693 : 4.135;
    const blindW = i % 2 ? 2.889 : 1.994;
    const blindH = 0.392 + ((i * 7) % 5) * 0.143;
    timber(blindX, 3.401 - blindH / 2, 4.034, blindW, blindH, 0.043, ctx.songStrawAwning);
    addBeam(g, [blindX - blindW * 0.516, 3.387 - blindH, 4.041],
      [blindX + blindW * 0.516, 3.387 - blindH, 4.041], 0.078, reed, 8);
    for (const s of [-1, 1]) timber(blindX + s * blindW * 0.335, 3.366 - blindH / 2, 4.071, 0.027, blindH, 0.023, dark);

    // Objects sit directly on the new stone sill and leave the steps clear.
    const x = i % 2 ? 4.11 : -2.772;
    const glaze = [stoneware, celadon, rim][i % 3];
    addCyl(g, 0.268, 0.175, 0.409, [x, 1.43, 3.61], glaze);
    addCyl(g, 0.151, 0.268, 0.139, [x, 1.704, 3.61], glaze);
    addCyl(g, 0.163, 0.15, 0.071, [x, 1.807, 3.61], rim);
    if (i % 3 === 1) {
      for (let j = -2; j <= 2; j++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.092, 0.483, 4), pigment(j % 2 ? 0x546946 : 0x778254));
        leaf.position.set(x + j * 0.116, 1.99 + 0.082 * Math.cos(j), 3.61 + Math.sin(j * 2) * 0.104);
        leaf.rotation.z = -j * 0.45;
        g.add(leaf);
      }
    } else {
      basket(g, x + 0.578, 3.615, 1.227, 0.27);
      basket(g, x + 0.578, 3.615, 1.359, 0.27);
    }
  }

  // Each porch is seated on the curb. Its rear beams reach the actual scaled eave.
  // The awnings leave gaps between trades instead of forming a continuous marquee.
  let frontIndex = 0;
  for (const b of streetBuildings) {
    if (b.id !== 'song-two-story-shop' || Math.abs(b.z - streetZ) !== 13) continue;
    const i = frontIndex++;
    const dna = computeBuildingParametricDNA(b.id, b.x, b.z, b.region);
    const { x, z, side, rear, half, h } = marketPorch(b, i, dna, streetY);
    const g = groupAt(x, z, side);
    shopFront(b, i, dna);
    const lamp = i % 3 === 1 ? nightLanternRed : nightLanternGold;
    for (const s of [-1, 1]) {
      const u = s * half;
      addBox(g, [0.34, 0.24, 0.34], [u, 0.19, 0], km.ashlarDark);
      addCyl(g, 0.089, 0.114, h - 0.25, [u, (h + 0.25) / 2, 0], dark, 8);
      addBeam(g, [u, h - 0.62, 0], [u, h + 0.02, -0.78], 0.067, wood);
      addBeam(g, [u, h, 0], [u, h + 0.29, rear], 0.081, wood);
      addBox(g, [0.32, 0.14, 0.3], [u, h - 0.13, 0], walnut);
    }
    addBox(g, [2 * half + 0.48, 0.19, 0.18], [0, h - 0.02, 0], walnut);
    addBox(g, [2 * half + 0.46, 0.12, 0.18], [0, h + 0.29, rear], wood);
    shadow(g, 2 * half + 0.44, 0.63, 0, 0.08, 0);
    if (i % 3 !== 1) {
      const patina = [0x8b7153, 0x814c38, 0x486361, 0xb09467, 0x5c6371];
      awning(g, half + 0.22, rear, 0.18, h + 0.39, h + 0.09, pigment(patina[i % patina.length], true), 0.19);
    }
    const s = i % 2 ? -1 : 1;
    addMountedLantern(g, {
      x: s * (half - 0.48), topY: h - 0.1, z: 0, mat: lamp, radius: 0.225, height: 0.43, cordLen: 0.19,
    });
    const label = shopTrade(i);
    banner(g, label, -s * (half - 0.58), h - 0.1, 0.04, 0.54);
  }

  function bowl(g, x, y, z, r, glaze, fill) {
    addCyl(g, r * 0.54, r * 0.48, r * 0.2, [x, y + 0.1 * r, z], glaze);
    addCyl(g, r, r * 0.5, r * 0.68, [x, y + 0.54 * r, z], glaze);
    addCyl(g, r * 0.87, r * 0.87, 0.006, [x, y + 0.884 * r, z], fill);
  }
  function teaSet(g, x, y, z, scale = 1) {
    const jar = new THREE.Group();
    jar.position.set(x, y, z);
    jar.scale.setScalar(scale);
    g.add(jar);
    addCyl(jar, 0.19, 0.125, 0.18, [0, 0.09, 0], stoneware);
    addCyl(jar, 0.094, 0.19, 0.119, [0, 0.239, 0], stoneware);
    addCyl(jar, 0.068, 0.113, 0.038, [0, 0.318, 0], rim);
    addCyl(jar, 0.036, 0.021, 0.044, [0, 0.359, 0], celadon);
    addBeam(jar, [-0.135, 0.11, 0], [-0.305, 0.268, 0], 0.039, stoneware, 8);
    addBeam(jar, [0.145, 0.225, 0], [0.25, 0.26, 0], 0.022, rim);
    addBeam(jar, [0.25, 0.26, 0], [0.264, 0.115, 0], 0.022, rim);
    addBeam(jar, [0.264, 0.115, 0], [0.16, 0.11, 0], 0.022, rim);
  }
  function basket(g, x, z, y, radius) {
    addCyl(g, radius, radius * 0.84, 0.128, [x, y + 0.064, z], wicker, 12);
    addCyl(g, radius * 1.035, radius * 1.035, 0.03, [x, y + 0.12, z], reed, 12);
  }
  function wares(g, kind, i) {
    const y = 0.88;
    if (kind === 'tea') {
      teaSet(g, -0.92, y, 0.30);
      for (let j = 0; j < 5; j++) bowl(g, 0.57 + (j % 3) * 0.31, y, 0.44 - Math.floor(j / 3) * 0.25, 0.105, j % 2 ? rim : celadon, darkTea);
      const mortar = pigment(0x758983);
      bowl(g, -1.37, y, 0.39, 0.16, mortar, pigment(0x46512f));
      addBeam(g, [-1.37, 1.00, 0.39], [-1.45, 1.21, 0.34], 0.024, wicker);
    } else if (kind === 'food') {
      for (let j = 0; j < 3; j++) basket(g, -0.92, 0.30, y + j * 0.132, 0.292);
      basket(g, 0.89, 0.33, y, 0.32);
      for (const [x, z] of [[-0.16, 0], [0, 0.09], [0.17, 0], [-0.08, -0.139], [0.087, -0.139]]) {
        addCyl(g, 0.081, 0.093, 0.072, [0.89 + x, y + 0.17, 0.33 + z], ivory, 8);
        addCyl(g, 0.014, 0.081, 0.05, [0.89 + x, y + 0.23, 0.33 + z], ivory, 8);
      }
      for (let j = 0; j < 2; j++) addBeam(g, [1.26, 0.9, 0.10 + j * 0.045], [1.51, 0.9, 0.5 + j * 0.045], 0.012, reed);
    } else if (kind === 'cloth') {
      const bolts = [0x945549, 0x4d7180, 0xbc9d59, 0x54766e, 0xc79f84, 0x694c61];
      for (let j = 0; j < 6; j++) {
        const fabric = pigment(bolts[(j + i) % bolts.length], true);
        const bolt = addCyl(g, 0.098, 0.098, 0.62, [0.72 + j % 3 * 0.21, y + 0.104 + Math.floor(j / 3) * 0.19, 0.31], fabric);
        bolt.rotation.x = Math.PI / 2;
        addBeam(g, [bolt.position.x, bolt.position.y, 0.59], [bolt.position.x, bolt.position.y, 0.643], 0.035, wood);
      }
      for (let j = 0; j < 3; j++) {
        const fabric = pigment(bolts[(j + i + 3) % bolts.length], true);
        const roll = addBox(g, [0.92, 0.093, 0.49], [-0.99, y + 0.053 + j * 0.094, 0.3], fabric);
        roll.rotation.y = 0.054 * (j - 1);
      }
    } else {
      const skin = [0xb54f2d, 0xde9437, 0x99a04e, 0x7f3843];
      for (const [j, x] of [-1.24, -0.61, 0.65, 1.27].entries()) {
        basket(g, x, 0.318, y, 0.295);
        const hue = pigment(skin[(j + i) % skin.length]);
        for (let k = 0; k < 10; k++) {
          const a = k * 2.4, r = k < 7 ? 0.188 : 0.085;
          const fruit = new THREE.Mesh(new THREE.IcosahedronGeometry(0.089, 0), hue);
          fruit.position.set(x + Math.cos(a) * r, y + (k < 7 ? 0.185 : 0.308), 0.318 + Math.sin(a) * r);
          g.add(fruit);
        }
      }
    }
  }

  for (const { x, z, side, index, kind } of EAST_MARKET_STALLS) {
    const g = groupAt(x, z, side);
    const trade = TRADES[kind];
    const variant = Math.floor(index / 4) % 2;
    const fabric = pigment(trade.textile[variant], true);
    const { high, low, half, width, rear, front, drop } = marketCanopy(index, kind);
    for (const [v, h] of [[-0.94, high], [0.94, low]]) {
      addBeam(g, [-2.08, h, v], [2.08, h, v], 0.06, wood);
      for (const s of [-1, 1]) {
        const u = s * half;
        addCyl(g, 0.054, 0.072, h, [u, h / 2, v], dark, 7);
        addCyl(g, 0.078, 0.081, 0.11, [u, h - 0.07, v], rope, 8);
        addBeam(g, [u, h - 0.49, v], [u - s * 0.52, h - 0.018, v], 0.036, wood);
        shadow(g, 0.205, 0.205, u, 0, v);
      }
    }
    for (const u of [-half, 0, half]) {
      addBeam(g, [u, high, -0.94], [u, low, 0.94], 0.047, wood);
    }
    awning(g, width / 2, rear, front, high + 0.116, low + 0.055, fabric, drop, true);
    banner(g, trade.labels[variant], -1.47, low - 0.035, 0.974, 0.465);
    addMountedLantern(g, { x: 1.5, topY: low - 0.025, z: 0.94,
      mat: kind === 'food' || kind === 'fruit' ? nightLanternRed : nightLanternGold,
      radius: 0.172, height: 0.385, cordLen: 0.18 });
    shadow(g, 3.38, 0.85, 0, 0, 0.32);
    addBox(g, [3.16, 0.67, 0.6], [0, 0.46, 0.32], wood, null, [1.8, 1.4]);
    for (const u of [-1.5, 0, 1.5]) {
      addBox(g, [0.098, 0.82, 0.709], [u, 0.41, 0.32], dark);
    }
    for (const h of [0.178, 0.761]) addBox(g, [3.18, 0.076, 0.674], [0, h, 0.32], walnut);
    addBox(g, [3.25, 0.08, 0.752], [0, 0.84, 0.32], dark, null, [2, 1]);
    for (const u of [-0.78, 0.78]) {
      addBox(g, [1.35, 0.474, 0.036], [u, 0.466, 0.644], index % 3 ? fabric : hemp);
    }
    const counterZ = z - side * 0.32;
    colliders.push({ type: 'box', min: [x - 1.625, streetY - 0.12, counterZ - 0.376],
      max: [x + 1.625, streetY + 0.88, counterZ + 0.376] });
    wares(g, kind, index);
  }

  // The six tea tables face the stage. Leave some places unoccupied.
  for (const x of [389, 398, 407]) {
    for (const z of [605.5, 616.5]) {
      const g = groupAt(x, z, -1);
      shadow(g, 1.79, 1.25, 0, 0.05, 0);
      if (x === 407 && z > streetZ) continue;
      teaSet(g, -0.36, 0.67, 0.1, 0.74);
      bowl(g, 0.25, 0.67, 0.28, 0.104, celadon, darkTea);
      bowl(g, 0.41, 0.67, -0.22, 0.105, rim, darkTea);
    }
  }
}
