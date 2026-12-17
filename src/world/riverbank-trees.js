import * as THREE from 'three/webgpu';
import { branchSweep, geometryBuilder } from './branch-sweep.js';

const up = new THREE.Vector3(0, 1, 0);
const radial = (angle, radius, y = 0) => new THREE.Vector3(Math.cos(angle)*radius, y, Math.sin(angle)*radius);
const offset = (origin, angle, radius, y) => radial(angle, radius, y).add(origin);

function source(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// The atlas holds the petiole at (.5,.05). Bend the whole shoot along its
// spine, leaving that point in the branches even in windy weather.
function shootBuilder(leaf, distant, rand) {
  return function shoot(tile, start, angle, incline, length, width, bow, light, roll, tint) {
    const index = leaf.mark(), step = distant ? 2 : 1;
    const dir = radial(angle, Math.cos(incline), Math.sin(incline));
    const side = radial(angle + Math.PI / 2, 1).applyAxisAngle(dir, roll);
    const pendulous = tile < 2;
    const twist = (rand()-.5)*.56;
    const curl = (rand()-.5)*length*.18;
    const normal = radial(angle, pendulous ? .83 : .65, pendulous ? .48 : .84);
    const cross = side.clone();
    for (let i=0; i<=2; i+=step) {
      const v = .01 + .49*i, t = v-.05;
      const p = start.clone().addScaledVector(dir, length*t)
        .addScaledVector(side,curl*t*t).addScaledVector(up,-length*bow*t*t);
      if (pendulous) p.addScaledVector(dir,-length*t*t*.54);
      cross.copy(side).applyAxisAngle(dir,t*twist);
      for (let j=-1; j<=1; j+=step) {
        const q = p.clone().addScaledVector(cross,.5*width*j)
          .addScaledVector(up,-width*j*j*.058);
        const n = normal.clone().addScaledVector(cross,.54*j).addScaledVector(up,.19-t*bow*.63).normalize();
        leaf.point(q, ((tile%4)+.5+.485*j)/4, ((tile>>2)+v)/2, light*(.79+.33*v), n, tint);
      }
      if (i) leaf.strip(index + (i/step-1) * (1+2/step), 2/step);
    }
  };
}

// Pollarded mulberries. A squat, lopsided bole carries the rising shoots
// above the bank. Retain the same branch directions for the two LODs.
export function mulberryTree(distant=false) {
  const rand=source(73574), wood=geometryBuilder(), leaf=geometryBuilder();
  const stem=branchSweep(wood,rand,2.91,distant);
  const fan=shootBuilder(leaf,distant,rand);
  const trunk=[
    [0,-.12,0],[-.004,.032,.006],[-.024,.139,.011],
    [-.029,.232,.013],[.01,.332,-.022],[.018,.364,-.021],[.016,.375,-.02],[.016,.383,-.02],
  ].map(p=>new THREE.Vector3(...p));
  stem(trunk,[.102,.074,.058,.055,.058,.066,.046,.02],11);
  for(let i=0;i<6;i++){
    const a=2.38*i+rand()*.18;
    stem([trunk[2],radial(a,.068,.041),radial(a-.35,.14,-.034)],
      [.026,.032,.004],5);
  }
  function spray(p,a,l,n){
    for(let j=0;j<n;j++){
      const size=.199+.113*rand(), tilt=j===0?.61+rand()*.68:rand()*.73-.21;
      const shade=(.68+rand()*.38)*(.74+l*.34);
      fan(4,p,a+j*2.17+rand()*.36,tilt,size,size*(.85+rand()*.32),
        .215+rand()*.16,shade,(rand()-.5)*2.12);
    }
  }
  for(let i=0;i<7;i++){
    const a=i*2.39996+rand()*.26,l=i/6;
    const hinge=trunk[4+i%2];
    const radius=(.203+rand()*.138)*(1-.678*l*l);
    const fork=offset(hinge,a-.19,radius*.54,.1+rand()*.079);
    const head=offset(hinge,a+.15,radius*.73,.175+.251*l+.107*rand());
    const tip=offset(head,a+.47,.061,.083+.088*rand());
    stem([hinge,fork,head,tip],[.033,.026,.015,.004],7);
    spray(tip,a,l,3);
    for(const s of [-1,1]){
      const q=a+s*(.48+rand()*.54);
      const start=s<0?fork:head;
      const shoot=offset(start,q,.07+.056*rand(),.115+.028*rand());
      const end=offset(shoot,q+.31*s,.072,.042+.063*rand());
      stem([start,shoot,end],[.014,.009,.0018],5);
      spray(end,q,l,2);
      spray(shoot,q-.47,l,2);
    }
  }
  const bole=wood.finish(), crown=leaf.finish();
  for(const geo of [bole,crown]){
    geo.scale(2.91,2.91,2.91);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }
  return {trunk:bole,crown};
}

export function riverbankTree(kind, distant = false, site='street') {
  const willow = kind === 'willow', ginkgo = kind === 'ginkgo';
  const stream=willow&&site==='stream',lake=willow&&site==='lake';
  const rand = source(stream?242918:lake?518781:willow?81683:ginkgo?35976:51461);
  const wood=geometryBuilder(), leaf=geometryBuilder();
  const stroke=branchSweep(wood,rand,6.2,distant);
  const spray=shootBuilder(leaf,distant,rand);
  const lean = stream?.176:lake?.122:willow?.115:ginkgo?.016:-.062;
  const spine = [
    [0,-.08,0],[-.005,.017,.004],[0,.083,-.007],[-.015,.173,0],
    [.006,.267,.019],[.016,.383,.011],[-.013,.483,-.018],[-.021,.591,.017],
    [.016,.713,-.002],[-.006,.826,.017],[.028,.982,.023],
  ].map(([x,y,z])=>new THREE.Vector3(x+lean*y, y, z));
  const girth = willow ? .043 : ginkgo ? .034 : .038;
  stroke(spine,[1.85,1.31,1.02,.94,.88,.785,.71,.56,.37,.24,.056].map(n=>n*girth),13);
  for (let i=0;i<9;i++) {
    const a = i*2.4 + rand()*.16;
    stroke([spine[3],radial(a,.032,.067),radial(a-.21,.058,.025),radial(a-.34,.126+rand()*.059,-.045)],
      [.016,.022,.017,.006],5,.87);
  }

  function sprays(point, angle, level, count, droop=false) {
    for (let j=0;j<count;j++) {
      const a=angle+2.4*j+rand()*.41-.73;
      const value=(.65+rand()*.55)*(.68+.42*level);
      if (droop) {
        // A low fork on a street tree needs pedestrian clearance below it.
        const floor=stream?.185:lake?.329:.376;
        const length=Math.min(.265+rand()*(stream||lake?.449:.331),(point.y-floor)*.793);
        spray(rand()>.48?1:0,point,a,-.42-rand()*.62,length,
          (.145+rand()*.119),.645+rand()*.18,value,(rand()-.5)*2.19);
      } else {
        const size=(.171+rand()*.099)*(ginkgo?1.05:1.17);
        spray(ginkgo ? 2+Math.floor(rand()*2) : 4,point,a,.07+rand()*1.25,size,size,
          .16+rand()*.26,value,(rand()-.5)*2.43);
      }
    }
  }

  const count=stream?11:lake?16:willow?14:ginkgo?13:12;
  for (let i=0;i<count;i++) {
    const level=i/(count-1);
    const a=i*2.39996+rand()*.4;
    const k=(ginkgo?4:5)+Math.floor(level*(ginkgo?5.7:4.76));
    const start=spine[k];
    const span=(.323+rand()*.113)*(ginkgo?.79:willow?1:1.05)*(1-.579*level*level);
    const h=(willow?.637:ginkgo?.51:.647)+level*(ginkgo?.502:.37)+rand()*.094-start.y;
    const elbow=offset(start,a-.23,span*.267,h*.586);
    const fork=offset(start,a+.041,span*.634,h*.873+(willow?.074:.018));
    const tip=offset(start,a+.153,span,h);
    const w=girth*(.548-.274*level);
    stroke([start,elbow,fork,tip],[w,.813*w,.437*w,.002],6);
    sprays(tip,a,level,willow?3:4,willow);
    if (willow) sprays(tip,a,level,2);
    for(const side of [-1,1]){
      const root=side<0?elbow:fork;
      const angle=a+side*(.66+rand()*.551);
      const end = offset(root,angle,span*(.35+rand()*.31),.046+rand()*.137);
      const joint = root.clone().lerp(end,.57).add(radial(angle+side*1.69,.028,.039));
      stroke([root,joint,end],[w*.51,w*.287,.0012],4);
      sprays(end,angle,level,3,willow);
      if (willow) sprays(end,angle,level,2);
      sprays(joint,angle+.5,level,2);
    }
    sprays(fork,a-.26,level,3);
  }
  sprays(spine.at(-1),.45,1,9);
  const trunk=wood.finish(), crown=leaf.finish();
  for (const geo of [trunk,crown]) {
    const h=stream?4.48:lake?5.534:5.86;
    geo.scale(h,h,h);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
  }
  return {trunk,crown};
}

function bamboo(leaf, spray, rand) {
  // The narrow ridges are real internodes. A negative U selects the culm's
  // vertex colour without sampling the cutout of a branch.
  for (let i = 0; i < 6; i++) {
    const a = i*2.39996, h = 3.01 + rand()*1.32;
    const base = radial(a,rand()*.23+.091,-.39);
    const tip = radial(a+.37,.31+rand()*.4,h);
    const d = tip.clone().sub(base).normalize();
    const x = radial(a+.37+Math.PI/2,1), y = d.clone().cross(x);
    const tint = new THREE.Color(i%2 ? 0x657435 : 0x70804b);
    // Rings must remain contiguous. A leaf card inserted here would move
    // the next ring and connect its stalk indices to transparent foliage.
    const start = leaf.mark(), joints=[];
    let ring = 0;
    for(let k=0;k<=9;k++){
      const t=k/9, p=base.clone().lerp(tip,t);
      p.addScaledVector(x, (.041+.064*Math.cos(a)) * Math.sin(Math.PI*t));
      const r=(.049-.032*t)*(.91+.2*rand());
      for(const node of [0,1]){
        const q=p.clone().addScaledVector(d,node*.027);
        for(let j=0;j<=5;j++){
          const b=j*Math.PI*.4;
          const n=x.clone().multiplyScalar(Math.cos(b)).addScaledVector(y,Math.sin(b));
          const pt=q.clone().addScaledVector(n,r*(node?1:1.26));
          leaf.point(pt,-1,0,(.72+t*.38)*(node?.87:1.28),n,tint);
        }
        if(ring)leaf.strip(start+(ring-1)*6,5);
        ring++;
      }
      if(k>=4)joints.push(p);
    }
    for(const [index,p] of joints.entries()){
      const k=index+4,count=k===9?4:2;
      for(let j=0;j<count;j++){
        const size=.756+rand()*.424;
        spray(5,p,a+j*2.7+k*1.34,.147+rand()*.628+.218*index/5,
          size,size*.847,.371,.81+rand()*.42,(rand()-.5)*1.96);
      }
    }
  }
}

export function riverbankPlants(kind) {
  const rand=source(6429);
  const leaf=geometryBuilder();
  const spray=shootBuilder(leaf,false,rand);
  if(kind==='bamboo') {
    bamboo(leaf,spray,rand);
  } else if (kind==='shrub') {
    for (let i=0;i<34;i++) {
      const angle=i*2.39996;
      const p=radial(angle,.377*Math.sqrt(rand()),-.084);
      const flower=i%4===2;
      const l=.684+rand()*.45;
      spray(flower?6:4,p,angle,.667+rand()*.985,l*(flower?1.18:1),.76,
        .12+rand()*.155,flower?1.19:.63+rand()*.263,(rand()-.5)*2.87);
    }
  } else {
    for(let i=0;i<12;i++){
      const angle=i*2.39996;
      spray(7,radial(angle,rand()*.364,-.04),angle,.97+rand()*.59,
        .35+.42*rand(),.48+rand()*.274,.096,.71+.44*rand(),rand()-.5);
    }
  }
  return leaf.finish();
}
