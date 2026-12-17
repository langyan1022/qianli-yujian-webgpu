import {wharf,quayPoint,onWharf} from './fishing-plan.js';
import {workZ,workingSide} from './fish-work.js';

const {PI,sin,cos}=Math;
const women=['song-peasant-woman','song-elder-woman','song-woman-tan'];
const men=['song-laborer','song-commoner'];
const children=['song-kid-straw','song-girl','song-boy'];

export function fishers(p,index){
  const jobs=[];
  const n=Math.abs(Math.round(p.seed*1367))+index;
  const phase=k=>((k+7)*.414213562373+n*.0375494)%1;
  function add(role,key,k,opens,closes,task){
    jobs.push({p,role,key,opens,closes,color:(n+3*k+index)%6,
      offset:phase(k)*61,visits:0,...task});
  }
  // Shutters, drying racks, dining benches and hands all use the same
  // coordinates. Stagger work so that neighbours do not perform in unison.
  for(const [i,room] of p.rooms.entries()){
    const s=workingSide(room.design),k=(i+n)%3;
    const role=['mend','dry','sort'][room.design%3];
    const x=room.u+s*2.38,z=room.v+workZ;
    const key=(i+index)%3===1?men[(i+n)%2]:women[k];
    const off=phase(i);
    add(role,key,i,5.13+off*2.76,15.327+phase(i+3)*3.047,
      {u:x,v:z+(role==='sort'?.581:.518),station:z,room});
    if((i+index)%2===0){
      add('dinner',women[(i+index+1)%3],i+23,18.46+off,20.94+phase(i+8),
        {u:room.u+s*2.433,v:room.v+1.558,room});
    }
  }
  // Separate the two walking lanes. The upper step and the front edge
  // of every porch remain free, even when both neighbours are passing.
  const lo=-p.half+1.274,hi=p.half-1.31;
  add('carry',men[index%2],12,4.79+phase(53),17.194+phase(21),
    {a:p.rooms[0].u-1.928,b:p.berth-1.982,lane:.731,speed:1.038+.091*phase(15),pause:4.517});
  const young=index%4!==1;
  add(young?'child':'guest',young?children[n%3]:'song-merchant',14,7.32+phase(43),18.358+phase(31),
    {a:lo,b:hi,lane:-.812,speed:young?1.459:1.056,pause:young?3.527:6.321});
  add('watch',men[n%2],17,18.526+phase(52),22.768+phase(67),
    {a:lo,b:hi,lane:.687,speed:.827,pause:5.871});
  return jobs;
}

const smooth=t=>t*t*(3-2*t);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

// A cosine ramp into each stride and an unwrapped turn at the end.
// The walking clip advances in metres travelled, even at a slow start.
export function wharfWalk(job,t){
  const {a,b,lane,speed,pause}=job;
  const ease=.516,span=b-a,duration=span/speed+ease;
  const leg=duration+pause;
  const n=Math.floor(t/leg),s=t-n*leg,sign=n%2?-1:1;
  const left=duration-s;
  const ramp=x=>x*.5-Math.sin(PI*x/ease)*ease/(2*PI);
  const distance=s<ease?speed*ramp(s):left<0?span:left<ease?span-speed*ramp(left):speed*(s-ease*.5);
  const pace=.5-.5*cos(PI*clamp(Math.min(s,left)/ease,0,1));
  const wait=clamp((s-duration)/pause,0,1);
  const turn=(smooth(clamp(wait*3,0,1))+smooth(clamp(3*wait-2,0,1)))*.5;
  const facing=lane>0?1:-1;
  return {u:sign>0?a+distance:b-distance,v:lane,walk:pace,
    yaw:sign*PI/2+turn*PI*(facing===sign?-1:1),
    stride:((n*span+distance)/(job.strideMeters??(job.role==='child'?.796:1.264)))%1};
}

export function placeFisher(job,clock,passing){
  const {p,role}=job;
  const motion=job.speed?wharfWalk(job,clock):{u:job.u,v:job.v,walk:0,stride:0,yaw:PI};
  if(role==='mend')motion.u+=.272*sin(clock*.621);
  if(role==='dry')motion.u+=.131*sin(clock*.621);
  const pos=quayPoint(p,motion.u,motion.v);
  const yaw=p.yaw+motion.yaw;
  if(job.speed&&passing){
    job.waiting=motion.walk<.01;
    // The body turns to face the river during a pause. Its walking line
    // stays along the wharf, including when a child stops near an end post.
    const heading=job.waiting?p.yaw+PI/2:yaw;
    const step=passing.pass(job,pos.x,wharf.deck,pos.z,heading,role==='carry');
    if(step){
      const {u,v}=onWharf(p,step.x,step.z);
      // The dock is wider than a country path. A shoulder's width
      // either side would still leave a carried tray in the hero's way.
      const outer=job.lane>0;
      const lateral=outer?clamp(v,-.095,1.457):clamp(v,-1.735,.054);
      const next=quayPoint(p,clamp(u,-p.half+.707,p.half-.707),lateral);
      pos.x=next.x;
      pos.z=next.z;
    }
  }
  return {...pos,y:wharf.deck,yaw,walk:motion.walk,stride:motion.stride};
}
