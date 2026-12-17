import {quayPoint,onWharf} from './fishing-plan.js';
import {wharfWalk} from './fishing-day.js';
import {dockHeight} from './ferry-plan.js';
import {benchX} from './passenger-pier.js';

const {PI}=Math;
const passengers=['song-commoner','song-scholar','song-merchant','song-peasant-woman','song-elder-woman','song-monk','song-woman-tan'];
const pick=i=>passengers[i%passengers.length];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

export function dockWorkers(p,i){
  const jobs=[],n=p.seed*151+i;
  const phase=k=>((k+3)*.4739+n*.17519)%1;
  function add(role,key,opens,closes,task){
    jobs.push({p,role,key,opens,closes,color:(n+2*jobs.length)%6,
      offset:phase(jobs.length)*59,visits:0,...task});
  }
  if(p.lookout){
    add('read',pick(n),6.365+phase(12)*2.6,16.949+phase(5),
      {u:-benchX,v:p.d+.552,yaw:PI/2});
    add('view',pick(n+3),11.133+phase(9),19.784+phase(11)*.791,
      {u:1.311,v:p.d+2.351,yaw:.031});
    return jobs;
  }
  if(p.covered){
    const v=(p.rear+p.front)*.5;
    add('wait',pick(n),5.608+phase(17),14.527+3*phase(3),
      {u:-benchX,v:v+.556*phase(21),yaw:PI/2});
    if(n%4!==2)add('rest',pick(n+2),11.384+phase(7)*3.477,18.873+phase(12),
      {u:benchX,v:v-.823+phase(23)*.664,yaw:-PI/2});
  }
  if(n%5!==1)add('fare',pick(n+4),6.012+2.12*phase(11),15.821+2.167*phase(8),
    {u:-1.291,v:p.d-.297,yaw:p.tied?-.911:.331});
  const a=p.front-.625,b=p.stop+.296;
  add('guide',n%2?'song-commoner':'song-laborer',4.716+phase(3),17.856+phase(33),
    {a,b,lane:-.369,speed:.916+.19*phase(18),pause:4.489+phase(31)*3.672});
  add('watch','song-commoner',18.917+phase(33),21.334+phase(26)*1.848,
    {a,b,lane:-.304,speed:.814+.082*phase(94),pause:5.862});
  return jobs;
}

// Rotate the walking line a quarter turn on the landing. Clamp a passing
// step between the handrails and re-sample the sloping boards underfoot.
export function onLanding(job,clock,passing){
  const {p}=job,motion=job.speed?wharfWalk(job,clock):null;
  let u=motion?-motion.v:job.u,v=motion?motion.u:job.v;
  const yaw=p.yaw+(motion?motion.yaw-PI/2:job.yaw);
  if(passing&&motion){
    job.waiting=motion.walk<.01;
    const at=quayPoint(p,u,v);
    const step=passing.pass(job,at.x,dockHeight(p,v),at.z,job.waiting?p.yaw:yaw);
    if(step){
      const q=onWharf(p,step.x,step.z);
      u=clamp(q.u,-.839,.874);
      v=clamp(q.v,job.a,job.b);
    }
  }
  return {...quayPoint(p,u,v),y:dockHeight(p,v),yaw,walk:motion?.walk??0,stride:motion?.stride??0};
}
