// Board, stools, stones and performers share this one table frame.
// The nearest star point is reachable from either side without standing.
export const goTable={yaw:.119,seat:.847,hip:.791,height:.4835,top:.791,
  bowlX:.359,bowlZ:.173,bowlY:.888,stoneY:.899,file:.025,rank:.0263};
export const stoneTones=[0x191716,0xdacfb8];
export const opening=[[-6,6],[5,6],[-6,-5],[6,-6],[6,3],[6,5],[3,-6],[-3,-6],[-6,-3],[4,-8],[-8,1],
    [3,5],[5,3],[3,-8],[2,-7],[4,-6],[3,-5],[-6,3],[-6,4],[-7,4],[-7,5],[-6,2],[-5,3],[4,3]];
export const variation=[[-3,-5],[2,6],[-6,-4],[7,4],[-4,-7],[4,6],
  [-8,-4],[5,5],[-5,-7],[7,7],[-2,-7],[8,6]];

// They play through a variation, then lift the stones in reverse order
// and start again. Seekable, including while the pavilion is culled.
const beats=[5.83,4.65,7.46,5.37,6.31,8.57,4.86,5.21,6.05,5.67,7.33,8.34];
const play=beats.reduce((a,b)=>a+b,0),undo=3.573,pause=5.86;
export const studyLength=play+pause+undo*variation.length;
const {sin,PI,floor,min,max}=Math;
function ease(t){
  t=max(0,min(1,t));
  return t*t*(3-2*t);
}

export function studyAt(time,out={}){
  const t=(time%studyLength+studyLength)%studyLength;
  const reverse=t>=play+pause;
  let i=0,u=t;
  if(reverse){
    u=t-play-pause;
    const j=min(variation.length-1,floor(u/undo));
    i=variation.length-1-j;
    u=(u-undo*j)*3.91/undo;
  }else{
    while(i<beats.length-1&&u>=beats[i])u-=beats[i++];
  }
  const grab=ease((u-.298)/.929),release=ease((u-2.714)/1.036);
  const f=ease((u-1.474)/.945),move=reverse?1-f:f;
  const rise=ease((u-1.267)/.468)-ease((u-2.179)/.449);
  const side=i%2?1:-1;
  const [a,b]=variation[i],g=goTable;
  const bx=side*g.bowlX,bz=side*g.bowlZ;
  out.x=bx+(g.file*a-bx)*move;
  out.z=bz+(g.rank*b-bz)*move;
  out.y=g.bowlY+(g.stoneY-g.bowlY)*move+rise*.107;
  out.reach=grab-release;
  out.lift=.136*(sin(PI*grab)+sin(PI*release));
  out.pick=u>=1.227&&u<=2.714;
  out.landed=u>=2.628;
  out.index=i;
  out.reverse=reverse;
  out.visible=reverse?u<=2.714:u>=1.227;
  out.focus=ease((u-1.239)/.976)-ease((u-2.712)/1.092);
  return out;
}
