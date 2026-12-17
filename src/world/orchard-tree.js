import * as THREE from 'three/webgpu';
import { branchSweep, geometryBuilder } from './branch-sweep.js';

// Normalised dimensions, one unit is the scale in the planting list.
// Each stem ring shares vertices along its length. Branches and the bases of
// the wind-driven shoots meet on the same centreline, including fork joints.
const tau = 2 * Math.PI;
const radial = (yaw, distance, rise) =>
  new THREE.Vector3(Math.cos(yaw) * distance, rise, Math.sin(yaw) * distance);
const up = new THREE.Vector3(0, 1, 0);

export function orchardTree(species, habit = '', distant = false) {
  const peach = species === 'peach', fruit = species === 'fruit', old = species === 'sophora';
  const ancient = habit === 'ancient', twin = habit === 'twin', sapling = habit === 'sapling';
  const canopy = geometryBuilder(), wood = geometryBuilder();
  const fruitSites = [], prayers = [];
  let seed = peach ? 3708 : fruit ? 1920 : old ? 471 : 335;
  seed += ancient ? 193 : twin ? 661 : sapling ? 2037 : 0;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const yScale = peach ? .91 : fruit ? .85 : 1;
  const shades = old ? 1.03 : peach ? 1.2 : .94;
  const metres = old ? 6.4 : peach || fruit ? 4.3 : 6;
  const stem = branchSweep(wood, rand, metres, distant);

  // Each cutout is a bent shoot, fixed at its petiole. Soft normals describe
  // a volume of leaves rather than the flat plane of a texture.
  function spray(start, yaw, pitch, size, droop) {
    const offset = canopy.mark(), tile = Math.floor(rand()*4), row = +!peach;
    const tip = radial(yaw, Math.cos(pitch), Math.sin(pitch));
    const lateral = radial(yaw + Math.PI*.5, 1, 0);
    lateral.applyAxisAngle(tip, (rand()-.5)*2.35);
    const normal = radial(yaw, .57, .82).addScaledVector(tip, .52).normalize();
    const light = shades * (.63 + .36 * rand()) * (.6 + start.y*.42);
    const curve = (rand()-.42) * size * .25;
    const stride = distant ? 2 : 1;
    for (let i = 0; i < 3; i+=stride) {
      const v = i * .49 + .01, t = v - .05;
      for (let j = -1; j <= 1; j+=stride) {
        const point = start.clone().addScaledVector(tip, size*t)
          .addScaledVector(lateral, size*j*.48 + curve*t*t)
          .addScaledVector(up, -size* t*t*droop - j*j*size*.083);
        const n = normal.clone().addScaledVector(lateral, j * .48).addScaledVector(up, .23-t*droop).normalize();
        canopy.point(point, (tile + .5 + j*.487)/4, (row+v)/2, light*(.77+.39*v), n);
      }
      if (i) canopy.strip(offset + (i/stride-1)*(2/stride+1), 2/stride);
    }
  }

  const r = ancient ? .061 : sapling ? .036 : old ? .074 : peach || fruit ? .05 : .056;
  const spine = [
    [0, -.116, 0], [.005, .012, 0], [-.009, .073, -.008], [-.022, .16, .012],
    [.008, .263, .023], [.017, .36, .005], [-.012, .465, -.017], [-.046, .57, .016],
    [-.019, .674, .025], [.012, .787, -.009], [-.035, .92, .028],
  ].map(([x,y,z]) => new THREE.Vector3(x*(ancient?1.76:old?1.32:1) + (ancient ? Math.sin(y*5)*.11*y : twin ? -.17*Math.max(0,y-.18) : 0), y*yScale, z));
  stem(spine, [1.72,1.38,1.08,.96,.88,.8,.72,.57,.38,.19,.064].map(f => f*r), old?15:10);
  const other = twin ? spine.map((p,i)=>i<=3?p:p.clone().add(radial(.26,(i-3)*.046,-(i-3)*.01))) : spine;
  if(twin)stem(other.slice(3), [.79,.69,.55,.46,.37,.25,.16,.06].map(f=>f*r),7);
  const roots = old ? 9 : 5;
  for (let i = 0; i < roots; i++) {
    const a = tau*i/roots + .32*rand();
    stem([spine[3], radial(a, .83*r, .074), radial(a+.32, 1.54*r, .033), radial(a+.18, r*(2.5+rand()), -.059)],
      [.55*r,.445*r,.29*r,.135*r], old ? 7 : 4, .87);
  }
  const boughs = ancient || twin ? 11 : sapling ? 6 : old ? 11 : peach ? 9 : 8;
  const startAngle = rand() * tau;
  for (let i = 0; i < boughs; i++) {
    const t = i/(boughs-1), yaw = startAngle + i*2.39996 + rand()*.29;
    const base = (twin && Math.cos(yaw)>0 ? other : spine)[(peach || fruit ? 4 : 5) + Math.floor(4.5*t)];
    const spread = (.34 + rand()*.13) * (1-.58*t*t) * (ancient ? 1.21 : twin ? 1.07 : sapling ? .78 : old ? 1.12 : 1);
    const h = (.65 + t*.37 + rand()*.11) * yScale - base.y;
    const knot = base.clone().add(radial(yaw-.18, spread*.32, h*(.44+rand()*.24)));
    const fork = base.clone().add(radial(yaw+.09, spread*.64, h*.83));
    const tip = base.clone().add(radial(yaw+.31*rand(), spread, h));
    if (i < 2) prayers.push(knot.toArray());
    const w = r * (.51 - .31*t);
    stem([base,knot,fork,tip], [w, w*.716, w*.393, .002], old ? 7 : 5);
    const shoot = (p, a, n) => {
      for (let j = 0; j < n; j++) {
        const b = a + 2.37*j - .78 + .38*rand();
        const pitch = -.15 + rand() * 1.49;
        const size = peach ? .14 + rand()*.102 : .204 + rand()*.122;
        spray(p, b, pitch, size, peach ? .14 : .12+rand()*.38);
      }
    };
    shoot(tip, yaw, 3);
    for (const side of [-1, 1]) {
      const start = side < 0 ? knot : fork;
      const a = yaw + side * (.67 + .56*rand());
      const end = start.clone().add(radial(a, (.089+rand()*.135), .034 + rand()*.154));
      const joint = start.clone().lerp(end, .51).add(radial(a+1.93, .038, .022));
      stem([start, joint, end], [w * .38, w*.23, .0017], old ? 5 : 3);
      shoot(end, a, old ? 4 : 3);
      shoot(joint, a+.34, 1);
      if (fruit) fruitSites.push(end.toArray());
    }
    if (fruit && i%2 === 0) fruitSites.push(tip.toArray());
    shoot(fork, yaw - .7, 2);
  }
  for (let j = 0; j < 6; j++) spray(spine.at(-1), j*2.4, .54+rand()*.95, .188+rand()*.084, .125);
  if(twin)for(let j=0;j<6;j++)spray(other.at(-1),j*2.4,.58+rand()*.91,.18+rand()*.08,.13);
  return { trunk: wood.finish(), crown: canopy.finish(), fruitSites, prayers };
}
