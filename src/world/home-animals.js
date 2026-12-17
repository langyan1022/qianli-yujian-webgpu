import { homeGate } from './home-errands.js';

const TAU = Math.PI * 2;
const pets = ['dog','cat','chicken','goose','goat'];

// Fill empty stretches of the village, preserving the original stables,
// grazing herds and ponds. Test the entire run, including the inside of
// bends. A tight yard may get a resting pet but never a path through a wall.
export function populateHomeAnimals(houses, buckets, clear, emit, urban=false) {
  const map = new Map();
  const cell = (x,z) => Math.floor(x/16)*65536+Math.floor(z/16);
  function register(x,z,r) {
    const k = cell(x,z);
    if (!map.has(k)) map.set(k,[]);
    map.get(k).push([x,z,r]);
  }
  function near(x,z,r,minGap=false) {
    const k = cell(x,z);
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) {
      const list = map.get(k+65536*i+j);
      if(list?.some(([a,b,d]) => (x-a)**2+(z-b)**2 < (r+(minGap?d:0))**2))return true;
    }
    return false;
  }
  for(const species of pets) {
    for(const a of buckets[species]??[]) {
      if(a.isWilderness || a.mode==='water-drift')continue;
      register(a.x??a.cx,a.z??a.cz,a.rx??0);
    }
  }
  let seed=731669;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  let total=0;
  for (const house of houses) {
    if (!house.group || !(house.footprint?.length>=4) || house.isWatermill || house.group.name.includes('watermill'))continue;
    const {x,z,fx,fz}=homeGate(house);
    const pos=house.group.position;
    if (near(pos.x,pos.z,urban?16:14.2) && near(x,z,urban?15:12.6))continue;
    const t=random();
    const kind=urban?(t<.42?'dog':'cat'):(t<.34?'dog':t<.55?'cat':t<.81?'chicken':t<.93?'goose':'goat');
    const count=kind==='chicken'?2+(random()>.56):kind==='goose'?2:1;
    const side=random()<.5?1:-1;
    for(let n=0;n<count;n++) {
      const small=kind==='chicken' || kind==='cat';
      const radius=(small?.62:1.03)+random()*(kind==='dog'?1.51:.65);
      const speed=(kind==='dog'?.83:kind==='cat'?.61:kind==='goat'?.50:.36)+random()*.23;
      let resting, run;
      for(let i=0;i<13;i++){
        const off=(i%3===0?-side:side)*(.7+random()*(i<7?3.6:7.2));
        const dist=i<9?1.1+random()*4.4:random()*9.2-4;
        const cx=x+fx*dist+fz*off,cz=z+fz*dist-fx*off;
        if((pos.x-cx)**2+(pos.z-cz)**2>16**2 || near(cx,cz,.93,true))continue;
        const y=clear(cx,cz,kind);
        if(!Number.isFinite(y))continue;
        resting??={mode:'static',x:cx,y,z:cz,yaw:random()*TAU};
        const r=radius*(i<6?1:.6);
        if(near(cx,cz,r+.66,true))continue;
        let free=true;
        for(let s=0;s<16;s++){
          const a=TAU*s/16;
          const py=clear(cx+r*Math.cos(a),cz+r*.72*Math.sin(a),kind);
          if(!Number.isFinite(py) || Math.abs(py-y)>.31*r+.04){free=false;break;}
        }
        if(free) {
          run={mode:'orbit',cx,cz,rx:r,rz:r*.72,speed};
          break;
        }
      }
      const animal=run??resting;
      if(!animal)continue;
      emit(kind,{...animal,household:true},false);
      register(animal.x??animal.cx,animal.z??animal.cz,animal.rx??0);
      total++;
    }
  }
  return total;
}

// Integrate the speed ramps so a pause never snaps a pet back to its
// previous position. The GPU stride, skeletal LOD and footprints all sample
// this clock. Wild animals and water birds keep their uninterrupted paths.
export function sampleAnimalPath(item,time,out={}) {
  const {rx,rz,cx,cz,phase,speed}=item;
  const forage=item.forage;
  const slowing=time<=item.yieldUntil ? item.yield : 0;
  time-=item.delay??0;
  let t=time,weight=1,look=0;
  if(forage) {
    const browsing=item.browse;
    const period=browsing?22.416+phase*1.16:5.55+phase*.64;
    const walk=browsing?period-10.67:period*(.54+.12*Math.sin(phase*4.2));
    const ramp=browsing?1.142:.36;
    const tick=time+phase*1.82, cycle=Math.floor(tick/period), u=tick-period*cycle;
    const moved=walk-ramp;
    const d=Math.max(0,Math.min(u,walk-u));
    t=cycle*moved+(u<ramp?d*d/(2*ramp):u<walk-ramp?u-ramp*.5:moved-d*d/(2*ramp));
    weight=Math.min(1,d/ramp);
    if(browsing||item.peck)out.feed=Math.max(0,(u-walk)/(period-walk));
    else look=(1-weight)*.34*Math.sin(u*2.36+phase);
  }
  weight*=1-slowing;
  const aquatic=item.mode==='water-drift';
  const rate=speed/Math.max(forage?.46:aquatic?1.6:1.8,(rx+rz)*.5);
  const a=phase+t*rate;
  const cos=Math.cos(a),sin=Math.sin(a);
  out.x=cx+cos*rx;
  out.z=cz+sin*rz;
  out.yaw=Math.atan2(-sin*rx,cos*rz)+look;
  out.speed=Math.hypot(sin*rx,cos*rz)*rate*weight;
  out.motion=weight;
  out.travel=t;
  if(item.browse||item.peck) {
    // Arc length on the ellipse to second order. Retain the unwrapped
    // angle so a circuit or a pause never restarts the hoof cycle.
    const r=(rx+rz)*.5,e=(rx-rz)/(rx+rz);
    out.distance=r*((1+.25*e*e)*a-.5*e*Math.sin(2*a)-e*e*.0625*Math.sin(4*a));
  }
  return out;
}
