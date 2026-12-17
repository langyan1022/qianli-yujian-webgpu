import * as THREE from 'three/webgpu';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createVillageJoineryMap } from './village-surfaces.js';
import { SONG_METRICS } from '../song-metrics.js';

const lime = [3, 3, 250, 250], grain = [259, 3, 250, 250];
const masonry = [3, 259, 250, 102], stone = [259, 259, 250, 102];
const heartwood = 0x704429, cedar = 0xa96c42, warm = 0xb68352, soot = 0x533624, amber = 0xdab472;
const slate = 0x9b9c88, capstone = 0xb9b7a4;
const halfTurn = Math.PI, rightAngle = Math.PI / 2;

// Work on the +Z elevation and rotate it as a unit. All the wood grain runs
// parallel to the length of a member, including the ends of the flying rafters.
function buildKit(draw) {
  const pieces = [];
  let yaw = 0;
  function add(g, tint, x, y, z, patch, horizontal = false) {
    const [u, v, du, dv] = patch;
    const uv = g.attributes.uv;
    const rgb = new Float32Array(uv.count * 3);
    const color = new THREE.Color(tint);
    for (let i = 0; i < uv.count; ++i) {
      const a = uv.getX(i), b = uv.getY(i);
      uv.setXY(i, (u + du * (horizontal ? b : a)) / 512, (v + dv * (horizontal ? a : b)) / 512);
      color.toArray(rgb, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    g.translate(x, y, z).rotateY(yaw);
    pieces.push(g);
  }
  const box = (x, y, z, w, h, d, tint, patch = grain) =>
    add(new THREE.BoxGeometry(w, h, d), tint, x, y, z, patch, patch === grain && Math.max(w, d) > h);
  const panel = (x, y, z, w, h, tint, patch) =>
    add(new THREE.PlaneGeometry(w, h), tint, x, y, z, patch);
  function beam(a, b, h, d, tint) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
    const dir = q.clone().sub(p);
    const center = p.add(q).multiplyScalar(.5);
    const axis = Math.abs(dir.z) > Math.abs(dir.x) ? 'z' : 'x';
    const body = axis === 'x' ? new THREE.BoxGeometry(dir.length(), h, d) : new THREE.BoxGeometry(d, h, dir.length());
    const base = axis === 'x' ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    body.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(base, dir.normalize()));
    add(body, tint, center.x, center.y, center.z, grain, true);
  }
  draw({ box, panel, add, beam, face: a => { yaw = a; } });
  const geometry = mergeGeometries(pieces, false);
  pieces.forEach(g => g.dispose());
  return geometry;
}

// The stone sill in house() projects 10 cm beyond the old wooden leaves.
// Seat the new threshold on that sill and lap the jambs over the wall render.
function makeEntry() {
  return buildKit(({ box, panel, add }) => {
    box(0, 1.23, .125, 1.04, 2.18, .071, 0x32241e);
    const boards = [0xa5673e, 0xb87a4d, 0x97613e, 0x9d6744, 0xb3784c, 0x9f683e];
    for (let i = 0; i < 6; i++) {
      box((i-2.5)*.156 + (i < 3 ? -.004 : .004), 1.25, .164, .15, 2.06, .044, boards[i]);
    }
    for (const s of [-1, 1]) {
      box(.524*s, 1.29, .105, .092, 2.17, .239, heartwood);
      box(.523*s, .325, .108, .124, .248, .263, slate, stone);
      box(.462*s, 1.26, .189, .033, 2.09, .037, warm);
      for (const y of [.48, 2.02]) {
        box(.239*s, y, .198, .444, .103, .039, heartwood);
        box(.366*s, y, .216, .185, .056, .025, 0x493d2d, stone);
        for (const px of [.30, .424]) box(px*s, y, .238, .021, .023, .023, 0xd2a464, stone);
      }
      const cx = .127*s;
      add(new THREE.CylinderGeometry(.098, .089, .021, 8).rotateX(rightAngle),
        0x5d4933, cx, 1.246, .196, stone);
      add(new THREE.CylinderGeometry(.043, .046, .036, 8).rotateX(rightAngle),
        0xd8a35c, cx, 1.251, .218, stone);
      add(new THREE.TorusGeometry(.067, .013, 4, 12), 0xe2b465, cx, 1.187, .247, stone);
    }
    panel(0, 1.26, .191, .014, 2.04, 0x36201b, grain);
    box(0, 2.338, .134, 1.16, .132, .19, heartwood);
    box(0, 2.274, .211, 1.052, .031, .073, warm);
    box(0, .222, .157, 1.01, .123, .225, cedar);
  });
}

function makeShell(width, h, label) {
  const half = width * .5;
  const narrow = width < 3.6;
  return buildKit(({ box, panel, face, beam }) => {
    if (narrow) {
      for (const s of [-1,1]) {
        box(2.04*s, .46, 0, .198, .936, 3.346, slate, masonry);
        box(2.04*s, .923, 0, .245, .067, 3.415, capstone, stone);
        box(2.04*s, .694, 1.56, .441, 1.39, .443, slate, stone);
        box(2.04*s, 1.405, 1.56, .483, .093, .485, capstone, stone);
      }
    }
    for (const a of [0, halfTurn, rightAngle, -rightAngle]) {
      face(a);
      const end = Math.abs(a) === rightAngle;
      const span = end ? 3.16 : width, z = end ? half : 1.58;
      const w = span * .5;
      const wash = (label + (end ? 1 : 0)) % 2 === 0 ? lime : [253, 3, -250, 250];
      panel(0, h/2+.18, z+.012, span, h-.36, 0xfff9eb, wash);
      // The ends of the two bands meet at the four square corner stones.
      const skirt = end ? span + .27 : span + .328;
      box(0, .218, z+.114, skirt, .355, .086, slate, masonry);
      box(0, .42, z+.123, skirt+.034, .088, .102, capstone, stone);
      box(0, .062, z+.132, skirt+.044, .089, .117, 0x878778, stone);
      box(0, .505, z+.043, span+.06, .083, .082, heartwood);
      box(0, .556, z+.026, span+.06, .026, .061, cedar);
      box(0, h-.155, z+.059, span+.111, .19, .161, heartwood);
      box(0, h-.244, z+.068, span+.118, .037, .135, warm);
      box(0, h-.023, z+.122, span+.258, .11, .197, cedar);
      if (!end) {
        for (const s of [-1, 1]) {
          box(s*(w-.035), h/2+.14, z+.016, .17, h-.33, .175, heartwood);
          box(s*(w-.075), h/2+.18, z+.107, .038, h-.63, .023, cedar);
          box(s*(w-.035), .555, z+.025, .217, .192, .215, slate, stone);
          box(s*(w-.035), .664, z+.03, .196, .056, .222, capstone, stone);
          // The narrow gable has little wall outside the existing mullions.
          const lintelX = narrow ? .61 : .622;
          box(s*lintelX, h/2+.144, z+.072, narrow ? .154 : .11, h-.548, .171, heartwood);
          box(s*(w-.121), h-.236, z+.136, .252, .144, .286, cedar);
          beam([s*(w-.119), h-.532, z+.095], [s*(w-.119), h-.108, z+.52], .102, .109, cedar);
        }
        if (a === 0) {
          const y = h-.429;
          box(0, y-.246, z+.126, 1.233, .335, .097, soot);
          if (h > 3) {
            for (let i = -4; i <= 4; i++) box(i*.118, y-.26, z+.178, .037, .173, .029, cedar);
          }
          box(0, y, z+.128, 1.361, .331, .098, heartwood);
          box(0, y+.161, z+.151, narrow ? 1.36 : 1.428, .045, .135, warm);
          panel(0, y, z+.18, 1.313, .306, 0xffffff,
            [3 + label%2*256, 366 + Math.floor(label/2)*74, 250, 70]);
          for (const s of [-1, 1]) box(.49*s, y-.179, z+.191, .083, .073, .114, amber);
        }
        // Flagstone nosing, unevenly jointed into three pieces.
        box(0, .146, z+.296, 1.408, .071, .331, capstone, stone);
        for (const s of [-1, 1]) box(s*.358, .063, z+.391, .702, .121, .297, slate, masonry);
      } else {
        const mid = (h+.395)/2;
        for (const s of [-1,1]) box(.647*s, mid, z+.029, .096, h-.562, .114, heartwood);
        box(0, 1.27, z+.043, span, .077, .078, cedar);
        box(0, h-1.035, z+.036, 1.181, .936, .081, soot);
        panel(0, h-1.032, z+.079, 1.075, .812, 0xc0ab7b, lime);
        for (let i = -4; i <= 4; ++i) box(.118*i, h-1.035, z+.104, .03, .866, .062, heartwood);
        for (const dy of [-.462, -.193, .193, .462]) {
          box(0, h-1.035+dy, z+.107, 1.238, .055, .075, heartwood);
        }
        box(0, h-1.542, z+.104, 1.45, .082, .204, cedar);
        box(0, h-.517, z+.141, 1.466, .064, .296, cedar);
      }
    }
  });
}

// Match the five control points of the existing hip-and-gable roof's closed
// fascia. An interpolated end height keeps the exposed tails against the board.
function makeRafters() {
  return buildKit(({ box, face, beam, add }) => {
    box(0, .029, 0, 4.453, .187, 3.462, heartwood);
    box(0, .131, 0, 4.254, .126, 3.37, soot);
    for (const yaw of [0, halfTurn, rightAngle, -rightAngle]) {
      face(yaw);
      const side = Math.abs(yaw) === rightAngle;
      const span = side ? 2.62 : 3.08, reach = side ? 3.08 : 2.62;
      const inner = side ? 1.47 : 1.94;
      const drop = side ? .046 : .006;
      const control = t => Math.abs(t) ** 2.5;
      function curve(t) {
        const a = Math.floor(t*2) / 2;
        const f = THREE.MathUtils.lerp(control(a), control(a+.5), (t-a)*2);
        return [span*t + Math.sign(t)*.16*f, drop+.29*f, reach+.16*f];
      }
      // One supporting purlin behind the ends, and two visible fascia courses.
      box(0, -.052, reach-.52, 2*inner+.668, .139, .141, heartwood);
      box(0, .031, reach-.52, 2*inner+.712, .058, .152, warm);
      for (let i = -2; i < 2; ++i) {
        const a = curve(i*.5), b = curve((i+1)*.5);
        beam([a[0],a[1]+.092,a[2]], [b[0],b[1]+.092,b[2]], .083, .092, cedar);
        beam([a[0],a[1]+.053,a[2]], [b[0],b[1]+.053,b[2]], .026, .107, warm);
      }
      const n = side ? 5 : 7;
      for (let i = -n; i <= n; i++) {
        const t = i/(n+.84);
        const [x,y,z] = curve(t);
        const insideX = THREE.MathUtils.lerp(t*span, t*inner, .65);
        beam([insideX, .095, reach-1.102], [x,y,z+.061], .098, .091, i%2 ? 0x99613a : cedar);
        if (!side) {
          add(new THREE.CircleGeometry(.059, 8), 0x78928a, x, y+.116, z+.057, stone);
          add(new THREE.CircleGeometry(.032, 8), 0x48635f, x, y+.116, z+.059, stone);
        }
      }
      if (!side) {
        for (const s of [-1,1]) {
          const [x,y,z] = curve(s);
          beam([s*1.95, -.016, 1.49], [x, y, z], .161, .146, cedar);
          beam([s*1.95, -.201, 1.55], [s*2.36, .027, 1.988], .123, .103, heartwood);
        }
      }
    }
  });
}

function makeUpperFloor() {
  return buildKit(({ box, panel, face }) => {
    for (const a of [0, halfTurn, rightAngle, -rightAngle]) {
      face(a);
      const side = Math.abs(a) === rightAngle;
      const z = side ? 2.01 : 1.43, span = side ? 2.86 : 4.02;
      panel(0, 1.07, z+.009, span, 1.91, 0xfff9eb, lime);
      box(0, 1.91, z+.067, span+.11, .165, .159, heartwood);
      box(0, .345, z+.043, span+.074, .093, .117, cedar);
      for (const s of [-1, 1]) box(s*(span/2-.018), 1.034, z+.021, .139, 1.899, .146, heartwood);
      if (a === 0) {
        box(0, .095, 1.68, 4.16, .114, .32, cedar);
        for (let i = -5; i <= 5; ++i) box(i*.313, .416, 1.62, .054, .543, .066, cedar);
        box(0, .256, 1.62, 3.63, .067, .072, heartwood);
      }
    }
  });
}

// Window centres and the second-storey row survive house()'s geometry merge.
// Use them to identify the three floor plans without changing the collision
// footprint or the village planner's deterministic selection.
// Portico, tile trim and door hardware stay in metres. A roof frame spans
// the full width, while the four bracket sets are located by the bay posts.
function ruralPortico() {
  return buildKit(({box, beam, add})=>{
    box(0,-.078,.028,.567,.129,.338,heartwood);
    box(0,-.141,.038,.384,.084,.302,warm);
    box(0,-.235,.029,.267,.145,.272,soot);
    box(0,-.01,.21,.225,.15,.66,cedar);
    for(const s of [-1,1]) {
      beam([s*.074,-.44,.025],[s*.529,-.095,.025],.087,.108,heartwood);
      box(s*.218,-.172,.092,.116,.058,.155,cedar);
      box(s*.343,-.088,.041,.152,.089,.16,soot);
    }
    beam([0,-.406,.061],[0,-.052,.473],.076,.117,heartwood);
    box(0,-.004,.483,.196,.13,.094,soot);
    add(new THREE.CylinderGeometry(.029,.029,.018,7).rotateX(rightAngle),amber,0,.001,.537,stone);
  });
}

function frontBoard(i) {
  return buildKit(({panel, box})=>{
    box(0,0,.027,1.62,.408,.081,heartwood);
    for(const s of [-1,1]){
      box(0,s*.212,.047,1.73,.041,.122,warm);
      box(.784*s,0,.06,.042,.418,.084,cedar);
      box(.531*s,-.237,.082,.091,.082,.102,amber);
    }
    panel(0,0,.075,1.53,.369,0xffffff,[3+i%2*256,366+Math.floor(i/2)*74,250,70]);
  });
}

function ruralTrim(recipe) {
  const bracket=recipe('porch-bracket',ruralPortico());
  const boards=[0,1,2,3].map(i=>recipe('hall-board-'+i,frontBoard(i)));
  const shutter=recipe('open-shutter',buildKit(({box})=>{
    for(let i=-2;i<=2;i++)box(i*.119,0,0,.115,.992,.043,i%2?cedar:heartwood);
    for(const s of [-1,1]){
      box(0,s*.328,.038,.596,.063,.042,soot);
      box(.207,s*.328,.069,.115,.049,.021,slate,stone);
    }
  }));
  return (place,d,hash)=>{
    for (const s of [-1,1]) {
      for (const u of [d.half-.137,d.bay]) {
        place(bracket,u*s,d.wallHeight-.033,d.approach-.085);
      }
    }
    if (!d.thatch || hash%4===1) {
      const y=Math.max(d.wallHeight-.455,d.doorHeight+.62);
      place(boards[(hash+d.variant)%4],0,y,d.front+.126,0,.94);
    }
    if (d.width>=6.08 && hash%5!==2) {
      const turn=.54+(hash%3)*.17;
      for(const p of d.openings){
        if (p.face!==1 || p.y>d.wallHeight)continue;
        const s=Math.sign(p.x);
        // Fold the outer shutter out towards the jamb. Leave the inside
        // clear for the lamp suspended in the middle bay.
        place(shutter,p.x+s*(p.w*.5+.067+Math.cos(turn)*.281),p.y,
          d.front+.101+Math.sin(turn)*.281,-s*turn,.94,1.07);
      }
    }
  };
}

export function createTiledHouseKits() {
  const hm = SONG_METRICS.HOUSE;
  const material = new SongStandardNodeMaterial({
    map: createVillageJoineryMap(), roughness: .86, vertexColors: true,
  });
  const recipes = [];
  function recipe(name, geometry) {
    const record = { name, geometry, matrices: [], tints: [], material };
    recipes.push(record);
    return record;
  }
  const front = recipe('entry', makeEntry());
  const decorate = ruralTrim(recipe);
  const footing = recipe('stone-footing', buildKit(({ box }) => {
    box(0, -.5, 0, 4.638, 1.015, 3.643, 0x898f84, masonry);
    box(0, -.059, 0, 4.672, .147, 3.684, slate, stone);
  }));
  const roof = recipe('flying-rafters', makeRafters());
  const upper = recipe('upper-timber', makeUpperFloor());
  const styles = [
    { w: 4.2, h: hm.tileWallH, name: 'court', rw: 5.6, rd: 4.6, rise: .06 },
    { w: 4.42, h: hm.shedWallH, name: 'upper', rw: 5.75, rd: 4.75, rise: hm.upperStoryH },
    { w: 3.45, h: hm.tileWallH, name: 'narrow', rw: 5.65, rd: 4.75, rise: .08 },
    { w: 4.2, h: hm.tileWallH, name: 'slate', rw: 5.6, rd: 4.6, rise: .06 },
  ];
  for (let i = 0; i < styles.length; ++i) {
    const s = styles[i];
    s.kit = recipe('tile-' + s.name, makeShell(s.w, s.h, i));
  }
  function placeHouse(place, panes, metrics, hash, rise) {
    const h = metrics.wallHeight;
    const double = panes.some(p => p.y > h);
    const narrow = !double && panes.some(p => Math.abs(p.x) < 1.025);
    const style = styles[double ? 1 : narrow ? 2 : hash%2 === 0 ? 0 : 3];
    const tint = [0xfff4df, 0xf1eee3, 0xece8d4, 0xfbfafa, 0xf1dbc2][hash%5];
    place(style.kit, 0, 0, 0, 0, 1, h/style.h);
    style.kit.tints.push(tint);
    if (Number.isFinite(rise) && rise > 0) place(footing, 0, 0, 0, 0, 1, rise/metrics.scale);
    place(front, 0, 0, 1.58, 0, narrow ? .954 : 1, metrics.doorHeight/hm.tileDoorH);
    front.tints.push(hash%3 === 1 ? 0xd7cfb9 : 0xfff7e7);
    place(front, 0, 0, -1.58, halfTurn, .943, .958);
    front.tints.push(0xcebea7);
    place(roof, 0, h+style.rise-.06, 0, 0, (style.rw/2+.28)/3.08, 1, (style.rd/2+.32)/2.62);
    if (double) place(upper, 0, h, 0);
    return style.w;
  }
  function hallDoor(place, design, hash) {
    place(front, 0, -.029, design.front, 0, design.doorWidth/.965, design.doorHeight/2.15);
    front.tints.push(hash % 3 === 1 ? 0xd7cfb9 : 0xfff7e7);
  }
  return { recipes, placeHouse, hallDoor, decorate };
}
