import {stonework,solid,paintedStone} from './river-craft.js';

const {sin,cos,max,round}=Math;
const colours=[0x938676,0x8d8b7e,0x817f71,0x9a9285,0x747569,0x797365,0x676459,0x726e5b,0xa0967d];
let material;

// Local X follows the whole wall, including the change in ground level.
// Neighbouring blocks evaluate the same joint at each boundary so no sky
// appears between stones. Only the visible shoulder projects from the bed.
export function fieldstone(length,rise,height,seed){
  const tooth=(i,j)=>.5+.5*sin(128.89*i+41.19*j+seed*.81);
  const widthAt=(u,k)=>.179-.017*k+.009*cos(u*4.355+2.5*k+seed);
  const y=(u,k)=>{
    const bed=[-.214,.231,.482,.719,.863][k];
    const pitch=rise*u/length;
    return pitch+bed*height/.863+.033*sin(u*5.23+k*4+seed)+.017*cos(u*12.44+seed*1.17);
  };
  const X=(u,k,side)=>[u,y(u,k),side*widthAt(u,k)];
  return stonework((quad,relief)=>{
    const lo=-.043,hi=length+.043;
    for(let k=0;k<3;k++){
      const row=max(1,round(length/(.63-.058*k))+(k===1?1:0));
      let left=lo;
      for(let j=0;j<row;j++){
        const end=j===row-1?hi:(j+.897+.248*tooth(j,k))*length/row;
        for(const side of [-1,1]){
          const p=side===1?left:end,q=side===1?end:left;
          const colour=colours[(j*3+k*4+side+seed)%colours.length];
          const joint=[X(p,k,side),X(q,k,side),X(q,k+1,side),X(p,k+1,side)];
          relief(joint,colour,[.009*(tooth(k,j)-.5),-.004,side*(.018+.037*tooth(j+side,k))],.052+.032*tooth(j,k));
        }
        left=end;
      }
      for(const side of [-1,1]){
        const u=side===1?hi:lo;
        relief([X(u,k,side),X(u,k,-side),X(u,k+1,-side),X(u,k+1,side)],
          colours[3+k],[side*.022,0,0],.074);
      }
    }
    // Flat coverstones drip clear of the tapering face below.
    const n=max(1,round(length/.57));
    let prev=lo;
    for(let i=0;i<n;i++){
      const next=i===n-1?hi:length*(i+.897+.226*tooth(i,4))/n;
      const half=.197+.033*tooth(i,8);
      const top=(u,k,side)=>[u,y(u,k)+(k===4?.022*sin(i*31+seed):-.044),side*half];
      const a=prev,b=next,g=.006;
      const colour=colours[(i+2+seed)%colours.length];
      relief([top(a,4,1),top(b,4,1),top(b,4,-1),top(a,4,-1)],colour,[0,.022,0],.048);
      for(const side of [-1,1]){
        const p=side===1?a+g:b-g,q=side===1?b-g:a+g;
        quad([top(p,3,side),top(q,3,side),top(q,4,side),top(p,4,side)],colour,.824);
        quad([top(q,3,side),top(q,3,-side),top(q,4,-side),top(q,4,side)],colour,.514);
      }
      quad([top(a,3,-1),top(b,3,-1),top(b,3,1),top(a,3,1)],colour,.434);
      prev=next;
    }
  });
}

export function layFieldstone(parent,start,end,height,seed){
  material??=paintedStone();
  material.name='fieldstone';
  const [x,y,z]=start,dx=end[0]-x,dz=end[2]-z;
  const g=fieldstone(Math.hypot(dx,dz),end[1]-y,height,Math.abs(Math.round(seed)));
  const wall=solid(parent,'fieldstone-yard-wall',g,material);
  wall.rotation.y=Math.atan2(-dz,dx);
  wall.position.set(x,y,z);
  return wall;
}
