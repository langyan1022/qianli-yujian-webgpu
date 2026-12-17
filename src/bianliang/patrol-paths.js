export const palacePatrols = [
  [-120, 126, -30, 126], [30, 126, 120, 126],
  [-310, -90, -40, -90], [40, -90, 205, -90],
  [-86, -120, 86, -120], [-86, -204, 86, -204],
  [-34, -516, 133, -516], [-180, -412, 180, -412],
];

export const jinmingPatrol=[-1528,343,-1528,376];

export const cityStreetPatrols = [
  [-26.6, 214, -26.6, 400], [26.6, 400, 26.6, 214],
  [-26.6, 540, -26.6, 710], [26.6, 710, 26.6, 540],
  [-26.6, 900, -26.6, 1110], [26.6, 1110, 26.6, 900],
  [-26.6, 1170, -26.6, 1480], [26.6, 1480, 26.6, 1170],
  [-190, 170, -72, 170], [72, 170, 190, 170], // 宣德门准 T 字广场巡城禁军！
  [60, 421, 420, 421], [500, 418, 770, 418],
  [-770, 529.0, -480, 529.0], [-400, 529.0, -60, 529.0],
  [469.2, 220, 469.2, 385], [469.2, -700, 469.2, -130], [469.2, -1200, 469.2, -820],
  [-449, -700, -449, 140], [126.7, -696, 126.7, -564],
  [-794.5, -680, -794.5, 140], [806.4, -680, 806.4, 140],
  [-1373.0, -960, -1373.0, -120], [1373.0, -780, 1373.0, 360],
  [-440, 1546, -80, 1546], [80, 1546, 440, 1546], // 南薰门外护龙河绿堤巡逻兵队！
];

// Two parallel lanes joined by semicircles. The initial placement, distant
// simulation and near animation must all use the same arc length.
export function patrolLoop(x0,z0,x1,z1,laneHalfW=.88){
  const len=Math.hypot(x1-x0,z1-z0);
  if(len<.001||laneHalfW<=0)throw new RangeError('Empty patrol loop');
  const turnArcLen=Math.PI*laneHalfW;
  const ux=(x1-x0)/len,uz=(z1-z0)/len;
  return {x0,z0,x1,z1,len,ux,uz,rx:-uz,rz:ux,laneHalfW,turnArcLen,loopLen:2*(len+turnArcLen)};
}

export function patrolSample(p,d,out){
  const {len,laneHalfW:r,turnArcLen,ux,uz,rx,rz}=p;
  const returning=d>=len+turnArcLen;
  const sign=returning?-1:1;
  const t=returning?d-len-turnArcLen:d;
  const angle=t>len?(t-len)/r:0;
  const c=angle===0?1:Math.cos(angle),s=angle===0?0:Math.sin(angle);
  const along=sign*(Math.min(t,len)+r*s),side=sign*r*c;
  out.x=(returning?p.x1:p.x0)+ux*along+rx*side;
  out.z=(returning?p.z1:p.z0)+uz*along+rz*side;
  out.yaw=Math.atan2(sign*(ux*c-rx*s),sign*(uz*c-rz*s));
  return out;
}
