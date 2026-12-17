// A single datum for the curved paving cutout, wet stone, the two
// springings of the arch, its crown, lotus beds and walking surface.
export const academy={x:220,z:1055,floor:3.086,hw:42.473,hd:46.713};
export const basin={x:academy.x,north:1066.168,rx:18.557,rz:16.316,water:2.818};
export const scholarBridge={z:basin.north+basin.rz*.5,half:9.357,side:2.702,rise:1.819};

export function basinMargin(x,z){
  const a=x-basin.x,b=z-basin.north;
  return Math.min(b,basin.rz*(1-Math.hypot(a/basin.rx,b/basin.rz)));
}

export function inBasin(x,z,pad=0){
  return Math.abs(x-basin.x)<=basin.rx+pad&&z>basin.north-pad&&
    z<basin.north+basin.rz+pad&&basinMargin(x,z)>-pad;
}

export function archLevel(v){
  return scholarBridge.rise*(1-(v/scholarBridge.half)**2);
}

export function onScholarBridge(x,z){
  return Math.abs(x-basin.x)<=scholarBridge.side&&Math.abs(z-scholarBridge.z)<=scholarBridge.half;
}
