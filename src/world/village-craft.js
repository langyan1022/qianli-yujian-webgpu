import * as THREE from 'three/webgpu';
import { addVillageYards } from './village-yards.js';
import { createKitchenGarden } from './kitchen-garden.js';
import { teaHousehold } from './tea-household.js';
import { villageLamps } from './village-lighting.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { createTiledHouseKits } from './village-tile-house.js';
import { part } from './painted-part.js';
import { porchStonework } from './porch-stonework.js';
import { weatheredJoinery } from '../tsl/settlement-node.js';
import { rickBatches } from './rice-ricks.js';
import { furnishPavilions } from './pavilion-fittings.js';
import { stackedFirewood } from './porch-props.js';
import { ruralRoofDetails } from './gable-joinery.js';

const walnut = 0x593b28, timber = 0x946843, faded = 0xc6a26a, under = 0x392822;

// The original shutters and crossbars stay outside the recessed paper and new mullions.
function makeLattice() {
  return part(box => {
    box(0.71, 0.67, 0.009, 0xd7bf8b, 0, 0, 0.006);
    for (const s of [-1, 1]) {
      box(0.046, 0.78, 0.065, walnut, s * 0.37, 0, 0.023);
      box(0.84, 0.057, 0.075, timber, 0, s * 0.352, 0.023);
      box(0.025, 0.66, 0.025, walnut, s * 0.175, 0, 0.025);
      box(0.72, 0.023, 0.026, walnut, 0, s * 0.191, 0.026);
    }
    box(0.043, 0.68, 0.041, walnut, 0, 0, 0.036);
    box(0.72, 0.047, 0.043, walnut, 0, 0, 0.037);
    box(0.86, 0.045, 0.146, walnut, 0, -0.386, 0.044);
  });
}

function makeEave() {
  return part(box => {
    // Narrow recess under the lintel and a projecting purlin on paired knee braces.
    box(3.46, 0.2, 0.048, under, 0, -0.128, 0.012);
    box(3.66, 0.106, 0.134, walnut, 0, -0.084, 0.347);
    for (const s of [-1, 1]) {
      box(0.115, 0.38, 0.102, timber, s * 1.53, -0.24, 0.039);
      box(0.084, 0.088, 0.472, timber, s * 1.53, -0.232, 0.204, -0.694);
      box(0.204, 0.084, 0.181, walnut, s * 1.53, -0.115, 0.326);
    }
    for (let i = -5; i <= 5; i++) {
      box(0.079, 0.086, 0.651, i % 2 ? timber : walnut, i * 0.347, 0.034, 0.241, 0.131);
    }
  });
}

function makeWinnower() {
  return part((box, place) => {
    // A broad bamboo winnower hung from a nail just below the window.
    box(0.045, 0.049, 0.146, walnut, 0, 0.425, 0.037);
    for (const s of [-1, 1]) box(0.017, 0.22, 0.013, faded, 0.061 * s, 0.341, 0.068, 0, 0, s * 0.62);
    place(new THREE.CylinderGeometry(0.334, 0.284, 0.066, 18), 0xae7540, 0, 0, 0.047, Math.PI / 2);
    place(new THREE.TorusGeometry(0.336, 0.021, 4, 18), faded, 0, 0, 0.081);
    for (let k = -3; k <= 3; k++) {
      const w = Math.sqrt(0.098 - (k * 0.085) ** 2) * 2;
      box(w, 0.021, 0.008, 0xdcb878, 0, k * 0.085, 0.082);
      box(0.017, w, 0.009, 0x895734, k * 0.085, 0, 0.086);
    }
  });
}

function makeDryingRack() {
  return part((box, place) => {
    // Side wall, local +Z outwards. Two pegs carry a folded cloth and lengths of hemp.
    for (const s of [-1, 1]) box(0.065, 0.073, 0.56, walnut, s * 0.87, 0, -0.25);
    box(2.06, 0.058, 0.058, timber, 0, 0, 0);
    for (const [x, w, h, color] of [[-0.37, 0.695, 1.29, 0x52717a], [0.35, 0.47, 0.885, 0xc6a676]]) {
      const cloth = new THREE.PlaneGeometry(w, h, 8, 3);
      const pos = cloth.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const v = 1 - cloth.attributes.uv.getY(k);
        const wave = Math.sin(cloth.attributes.uv.getX(k) * 5 * Math.PI);
        pos.setXYZ(k, pos.getX(k) + v * v * 0.043, pos.getY(k) + v * wave * 0.033, wave * (0.011 + 0.026 * v));
      }
      cloth.computeVertexNormals();
      place(cloth, color, x, -h / 2 + 0.02, 0.043);
      box(w + 0.005, 0.036, 0.079, color, x, 0.03, 0.004);
    }
  });
}

// All of the jamb, door leaves, lower battens, and the bronze pull are a single
// reusable insert. The reference height is 2.4 m in the house's local frame.
function makePlankDoor() {
  return part((box, place) => {
    box(1, 2.4, .046, under, 0, 1.2, 0);
    for (let i=0; i<6; i++) {
      const tones=[0x875534,0x9b6843,0x815235,0x936342,0x8a5732,0x9d6e48];
      box(.149,2.34,.037,tones[i],(i-2.5)*.157,1.2,.03);
    }
    for (const s of [-1,1]) {
      box(.112,2.47,.152,walnut,s*.531,1.212,.032);
      box(.17,.23,.19,0x6e4d35,s*.532,.18,.035);
      for (const y of [.49,1.91]) {
        box(.445,.084,.041,0x633e26,.243*s,y,.068);
        box(.132,.061,.04,under,.415*s,y,.096);
      }
    }
    box(1.33,.136,.172,walnut,0,2.43,.01);
    box(1.19,.116,.218,0x87532c,0,.10,.052);
    box(.09,.166,.052,0x564122,.102,1.14,.076);
    place(new THREE.TorusGeometry(.052,.012,4,10),0xd3a65e,.102,1.103,.119);
  });
}

function makeWallFrame() {
  return part(box=>{
    for(const s of [-1,1]) {
      box(.141,2.83,.153,walnut,s*2,1.57,.003);
      box(.17,.27,.17,timber,s*2,.376,.005);
      box(.067,.059,.98,0x6c452b,1.68*s,2.78,.012,0,Math.PI/2,-s*.51);
    }
    box(4.2,.128,.137,walnut,0,2.97,.024);
    box(4.13,.061,.114,timber,0,2.862,.027);
  });
}

// A small lattice, a pegged tool and a drying string fill the blank gable end.
// There is no projection beyond the existing house footprint.
function makeSideBay() {
  return part((box,place)=>{
    box(3.18,.124,.126,walnut,0,2.72,.021);
    box(.096,2.49,.092,walnut,.274,1.48,.032);
    box(.94,.78,.035,under,-.577,1.95,.025);
    box(.82,.61,.041,0xa29164,-.577,1.96,.048);
    for(let i=-3;i<=3;i++) box(.03,.65,.052,walnut,-.577+i*.122,1.954,.079);
    for(const y of [1.58,1.96,2.32]) box(1.06,.059,.076,walnut,-.577,y,.074);
    box(1.16,.055,.23,timber,-.577,2.365,.119,.18);
    box(.85,.041,.068,timber,.931,2.14,.08);
    for(let i=0;i<4;i++) {
      const x=.64+i*.18;
      box(.012,.27,.012,faded,x,2.02,.101);
      for(let k=0;k<5;k++) {
        const bulb=new THREE.SphereGeometry(.057,5,4);
        bulb.scale(.94,1.32,.97);
        place(bulb,k%2?0xe2c597:0xb18c56,x+(k%2-.5)*.052,1.923-k*.087,.12+.017*(k%2),0,0,(k%2-.5)*.76);
      }
    }
  });
}

function makeStrawEdge() {
  const pos=[], colors=[], index=[], uv=[];
  const {sin,cos}=Math;
  const hues=[0x9b793e,0x947642,0xac8241,0xbf9757,0x886939,0xa47f47];
  const c=new THREE.Color();
  // Each tied bundle fans into individual, tapered stems. Keep the colour
  // of the cut close to the reeds on the roof even when backlit.
  for(let i=0;i<81;i++) {
    const start=5.82*((i+.5)/81-.5);
    const length=.212+.049*sin(i*2.94)+.021*cos(i*.52);
    const turn=.025*sin(i*7.28), lip=.097+.013*cos(i*3.25);
    for(let j=0;j<7;j++){
      const seed=i*19+j*29.51;
      const x=start+(j-3)*.0092+.005*sin(seed);
      const h=length+.049*cos(seed*3.1);
      const w=(j===3?.013:.0047)+.0021*sin(seed*.45);
      const flare=turn+.019*sin(seed*.79)+(j-3)*.003;
      const z=lip+.021*cos(seed*.717);
      c.setHex(hues[(17*i+j)%hues.length]);
      const first=pos.length/3;
      for(let k=0;k<=2;k++){
        const t=k*.5;
        const mid=x+flare*t*t, wid=w*(1.05-.63*t*t);
        const y=-.007-h*t,f=-.022+z*t+.038*Math.sin(Math.PI*t);
        const a=(.51+.38*t)*(1+.14*cos(seed));
        pos.push(mid-wid,y-.002,f-.002,mid+wid,y,f+.002);
        uv.push(0,t,1,t);
        for(let n=0;n<2;n++)colors.push(c.r*a,c.g*a,c.b*a);
        const m=first+k*2;
        if(k<2)index.push(m,m+2,m+1,m+1,m+2,m+3);
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);g.computeVertexNormals();
  return g;
}

// house() consolidates the window solids in local space. Read their actual bounds,
// including side sheds and second floors, instead of guessing a variant from a village name.
function windowOpenings(group, windowMaterial) {
  const openings = [];
  const corners = new THREE.Vector3();
  const bounds = new THREE.Box3();
  for (const pane of group.children) {
    if (pane.material !== windowMaterial) continue;
    const { index, attributes: { position } } = pane.geometry;
    if (!index || index.count % 36 !== 0) continue;
    for (let first = 0; first < index.count; first += 36) {
      bounds.makeEmpty();
      for (let k = first; k < first + 36; k++) {
        bounds.expandByPoint(corners.fromBufferAttribute(position, index.getX(k)));
      }
      const size = bounds.getSize(new THREE.Vector3());
      if (size.z > 0.065 || size.x < 0.65 || size.x > 0.75 || size.y > 0.86 || size.y < 0.6) continue;
      const center = bounds.getCenter(new THREE.Vector3());
      const face = Math.sign(center.z);
      openings.push({ x: center.x, y: center.y, z: center.z + face * size.z / 2, face, w: size.x, h: size.y });
    }
  }
  return openings;
}

export function addVillageCraft(root, buildings, mats, groundAt, light=null, fields=[]) {
  const recipes = [
    { name: 'window', geometry: makeLattice(), matrices: [] },
    { name: 'eave', geometry: makeEave(), matrices: [] },
    { name: 'winnower', geometry: makeWinnower(), matrices: [] },
    { name: 'drying-rack', geometry: makeDryingRack(), matrices: [] },
    { name: 'plank-door', geometry: makePlankDoor(), matrices: [] },
    { name: 'wall-frame', geometry: makeWallFrame(), matrices: [] },
    stackedFirewood(part),
    { name: 'side-bay', geometry: makeSideBay(), matrices: [] },
    { name: 'straw', geometry: makeStrawEdge(), matrices: [] },
  ];
  const [lattice, eave, winnower, rack, door, frameKit, pile, bay, fringe] = recipes;
  const lamps=light?villageLamps(light,part,recipes,lattice):null;
  const dressGarden = createKitchenGarden(part,recipes);
  const stonework=porchStonework(part,recipes,light);
  const dressTeaHouse=teaHousehold(part,recipes);
  const placeRick=rickBatches(part,recipes,light);
  const dressRoof=ruralRoofDetails(recipes,light);
  const frame = new THREE.Matrix4();
  const local = new THREE.Object3D();
  root.updateWorldMatrix(true, false);
  const inverse = root.matrixWorld.clone().invert();
  let tiled;
  function place(recipe, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, tip = 0, roll = 0) {
    local.position.set(x, y, z);
    local.rotation.set(tip, yaw, roll, 'YXZ');
    local.scale.set(sx, sy, sz);
    local.updateMatrix();
    recipe.matrices.push(new THREE.Matrix4().multiplyMatrices(frame, local.matrix));
  }
  for(const rick of fields)placeRick(place,rick);
  furnishPavilions(groundAt?.villagePavilions,part,recipes,place,frame,lamps,light);
  for (const { group, metrics, variant, isThatchHouse, wallMaterial, baseY, bottom, stiltDesign: hut, courtyardFootprint } of buildings) {
    if (!group?.parent || (!hut && metrics?.category !== 'residential')) continue;
    const design = metrics?.design;
    const panes = hut?.openings ?? design?.openings ?? metrics?.openings ?? windowOpenings(group, mats.window);
    if (!panes.length && !isThatchHouse) continue;
    group.updateWorldMatrix(true, false);
    frame.multiplyMatrices(inverse, group.matrixWorld);
    placeRick(place,hut?.garden?.rick??design?.rick);
    for (const p of panes) {
      const narrow = !design && !isThatchHouse && Math.abs(p.x) > .90 && Math.abs(p.x) < 1.025;
      // On the narrow plan the outer pair of jambs overlaps the old pane margin.
      // Recess the paper behind the new grille, clear of the ends of the lintel.
      const x = narrow ? Math.sign(p.x)*1.076 : p.x;
      place(lattice, x, p.y, p.z + (narrow ? .058 * p.face : 0),
        p.face < 0 ? Math.PI : 0, p.w / 0.72 * (narrow ? .94 : 1), p.h / 0.68);
    }
    const hash=Math.abs(Math.round(frame.elements[12]*7+frame.elements[14]*23));
    if (courtyardFootprint) lamps?.fence(courtyardFootprint);
    if (hut) {
      place(door,0,hut.floor+.014,hut.front+.086,0,1.026,.869);
      place(pile,-1.78,.12,1.535,Math.PI*.5,.86,.86,.86);
      place(rack,-2.36,hut.floor+hut.wallHeight-.32,-.51,-Math.PI*.5,.87,.91,.86);
      dressGarden(place,hut.garden);
      dressTeaHouse(place,hut);
      lamps?.stilt(frame, hut, hash);
      continue;
    }
    const h=metrics.wallHeight;
    lamps?.house(frame,panes,metrics,hash,place);
    if (design) {
      const d=design, side=hash%2?1:-1;
      if (!tiled) {
        tiled = createTiledHouseKits();
        recipes.push(...tiled.recipes);
      }
      tiled.decorate(place,d,hash);
      stonework(place,d,baseY);
      dressGarden(place,d);
      if (d.thatch) {
        place(door,0,.195,d.front+.089,0,d.doorWidth/.965,d.doorHeight/2.4);
        for (const sign of [-1,1]) {
          place(fringe,0,d.top-.036,d.rz+sign*(d.rd*.5+.17),sign<0?Math.PI:0,(d.rw+.15)/5.82);
        }
      } else {
        tiled.hallDoor(place,d,hash);
        dressRoof(place,d);
      }
      if (hash%3!==0) place(pile,side*(d.half+d.bay)*.5,.197,d.front+.35);
      else place(winnower,-side*(d.half+d.bay)*.5,.885,d.front);
      if (hash%4!==0) place(rack,side*(d.half+.31),h-.75,-d.depth*.19,side*Math.PI/2);
      continue;
    }
    if (isThatchHouse) {
      const shed=panes.length===1 && panes[0].x>0;
      const porch=panes.some(p=>p.z>.9 && p.z<1.1);
      const chimney=variant!=null?variant===7:group.children.some(m=>{
        if(m.material!==wallMaterial || !m.geometry) return false;
        if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
        return m.geometry.boundingBox.max.y>h+1.7;
      });
      const width=shed?3.16:porch?4.08:chimney?3.86:4.06;
      const wallX=shed?-.52:0, doorZ=shed?1.55:porch?.94:1.58;
      place(door,shed?-.67:0,shed?.12:porch?.13:.06,doorZ+.069,0,shed?.89:porch?.96:1,metrics.doorHeight/2.4);
      place(frameKit,wallX,0,doorZ,0,width/4.06,h/3);
      const roofW=shed?4.68:porch?6.04:5.81;
      const roofD=shed?4.98:porch?5.24:5.08;
      for(const sign of [-1,1]) {
        place(fringe,wallX,h+(shed||porch?.04:-.04),(porch?-.02:0)+sign*roofD*.5,sign<0?Math.PI:0,roofW/5.82);
        if(!porch&&!shed) place(fringe,sign*roofW*.5,h-.04,0,sign*Math.PI/2,roofD/5.82);
      }
      if (!porch && !shed) {
        const side=hash%2?1:-1;
        place(bay,side*width*.5,0,0,side*Math.PI/2,1,h/3);
        if(panes.length===1 || !panes.length && wallMaterial===mats.mudWall) place(pile,1.18,.181,1.935);
        if(hash%3!==1) place(rack,-side*(width*.5+.45),h-.63,0,-side*Math.PI/2);
      }
    }
    let tileWidth;
    if (!isThatchHouse) {
      if (!tiled) {
        tiled = createTiledHouseKits();
        recipes.push(...tiled.recipes);
      }
      tileWidth = tiled.placeHouse(place, panes, metrics, hash, baseY - bottom);
    }
    // Recessed verandas and the offset woodshed have their own posts and braces.
    const left = panes.find(p => p.x < 0 && p.z > 1.63 && p.y < metrics.wallHeight);
    if (!left) continue;
    if (isThatchHouse) place(eave, 0, h, 1.58);
    if (hash % 3 !== 0) {
      const x = tileWidth < 3.6 ? -1.114 : left.x;
      place(winnower, x, Math.min(1.12, left.y - 0.884), 1.58);
    }
    if (!isThatchHouse && hash % 4 !== 0) {
      const side = hash % 2 ? -1 : 1;
      place(rack, (tileWidth * .5 + .46) * side, h - 0.62, 0, side * Math.PI / 2);
    }
  }
  lamps?.bake();
  const material = new SongStandardNodeMaterial({
    roughness: 0.88, side: THREE.DoubleSide, vertexColors: true,
  });
  const oak=weatheredJoinery();
  light?.light(oak,{shade:.24,spill:1.13});
  for(const record of recipes)if(/^(plank-door|gate-planks|gate-wattle|wall-frame|side-bay|eave)$/.test(record.name))record.material=oak;
  light?.light(material,{shade:.24,spill:1.26});
  if(light&&tiled?.recipes.length)light.light(tiled.recipes[0].material,{shade:.17,spill:1.09});
  const plants=recipes.find(r=>r.name==='yard-vine');
  if(light&&plants?.material)light.light(plants.material,{shade:.20,spill:1});
  const color = new THREE.Color();
  for (const { name, geometry, matrices, tints, material: surface } of recipes) {
    if (!matrices.length) { geometry.dispose(); continue; }
    if(light && (name==='yard-mill' || name==='yard-washing' || name==='yard-pottery' || name==='firewood'))light.light(surface,{shade:.21,spill:1});
    const inst = new THREE.InstancedMesh(geometry, surface ?? material, matrices.length);
    inst.name = 'village-craft-' + name;
    inst.receiveShadow = true;
    inst.userData.villageCraft = true;
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
      if (tints?.length) inst.setColorAt(i, color.setHex(tints[i]));
    }
    root.add(inst);
  }
  if (groundAt) addVillageYards(root, buildings, groundAt);
}
