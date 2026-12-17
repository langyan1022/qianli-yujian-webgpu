import {createSeededRng} from './bianliang-static-merge.js';
import {lakes,canals,ditchOpenings,channelOpenings} from './water-gardens.js';
import {boatsClear} from './water-habitat.js';
import {openBank} from './garden-reeds.js';
import {shoreDistance} from './lake-shores.js';

const {PI,cos,sin,hypot,min,max}=Math,TAU=2*PI;

// Distribute the fish by free length, including room at either end for
// a complete turn, the fork of the tail and the coping's submerged toe.
function freeLength(spans,u,radius){
  const margin=radius+1.234;
  let d=u*spans.reduce((n,[a,b])=>n+max(0,b-a-2*margin),0);
  for(const [a,b] of spans){
    const len=b-a-2*margin;
    if(len<=0)continue;
    if(d<len)return a+margin+d;
    d-=len;
  }
}

function inLake(G,school,i,random){
  // Keep a separate stream for retries. An altered inlet cannot change
  // the breeds, starting houses or schedules of animals in other wards.
  const retry=createSeededRng(7095+Math.imul(i+1,272339));
  const [mx,mz,w,h]=lakes[i%lakes.length];
  const circle=(x,z,r)=>{
    if(!boatsClear(x,z,r)||!openBank(x,z,r))return false;
    if(shoreDistance(x,z)>-r-2.71||G.meshGroundAt(x,z)>-.65)return false;
    // Check the outer envelope at intervals below the finest terrain cell.
    const n=Math.ceil(TAU*r/.918);
    for(let j=0;j<n;j++){
      const a=TAU*j/n,u=x+cos(a)*r,v=z+sin(a)*r;
      if(G.meshGroundAt(u,v)>-.594||!openBank(u,v,.147))return false;
    }
    return true;
  };
  const u=random(),v=random(),width=2.113+3.676*random(),depth=1.873+3.391*random();
  const angle=random()*TAU,speed=.107+.097*random(),scale=.87+random()*.458,phase=random()*TAU;
  for(let j=0;j<160;j++){
    const a=(j?retry():u)*TAU,r=.281+.726*Math.sqrt(j?retry():v);
    const cx=mx+w*r*cos(a),cz=mz+h*r*sin(a);
    const f=j<20?1:j<52?.772:.513;
    const rx=f*width,rz=f*depth;
    if(!circle(cx,cz,max(rx,rz)+.65))continue;
    const near=school.filter(p=>p.water===0&&hypot(p.cx-cx,p.cz-cz)<max(p.rx,p.rz)+max(rx,rz)+.72);
    if(near.length>1&&j<97)continue;
    const y=near.some(p=>p.y>-.299)?-.377:-.187-.059*retry();
    return {motion:'orbit',cx,cz,rx,rz,y,angle,angSpeed:speed*(i%2?-1:1),water:0,
      scale,phase,rate:2.736+.963*retry(),gaitAmp:.163,nodAmp:.032};
  }
}

export function gardenCarp(ground,preview=false,rng=createSeededRng(1112026)){
  const out=[];
  for(let i=0;i<(preview?140:280);i++){
    if(i<75){
      const side=i%2?1:-1;
      const angle=rng()*TAU,speed=.139+rng()*.116,scale=.762+rng()*.383,phase=rng()*TAU;
      const rz=2.541+.83*(1+cos(phase)),rx=.984+.153*sin(phase);
      const u=(Math.floor(i*.5)+.5+.187*sin(angle))/(side<0?38:37);
      const cz=freeLength(ditchOpenings,u,rz);
      if(cz!=null)out.push({motion:'orbit',cx:side*11.2,cz,rx,rz,water:2.96,y:2.821,
        angle,angSpeed:-side*speed,scale,phase,rate:3.12,gaitAmp:.14,nodAmp:.032});
    }else if(i<115){
      const j=(i-75)%canals.length,slot=Math.floor((i-75)/canals.length);
      const [axis,base,,,width,water]=canals[j];
      const u=(slot+.235+rng()*.53)/Math.ceil((40-j)/canals.length);
      const angle=TAU*rng(),phase=TAU*rng();
      const run=3.221+.91*cos(phase),span=.55*width;
      const t=freeLength(channelOpenings[j],u,run),x=axis==='x';
      if(t!=null)out.push({motion:'orbit',cx:x?t:base,cz:x?base:t,rx:x?run:span,rz:x?span:run,
        water,y:water-.147,angle,angSpeed:(i%2?1:-1)*(.167+.027*cos(angle)),scale:1.052,
        phase,rate:3.2,gaitAmp:.15,nodAmp:.031});
    }else{
      const fish=inLake(ground,out,i-115,rng);
      if(fish)out.push(fish);
    }
  }
  return out;
}

// Blend the linear speed through the turn, resting a little between
// strokes. Heading still comes from the derivative of the actual path.
export function carpStep(e,dt){
  const a=e.angle,rate=hypot(e.rx*sin(a),e.rz*cos(a));
  const cruise=(e.rx+e.rz)*.5*(.921+.206*sin(3*a+e.phase)+.107*cos(5*a));
  return e.angSpeed*dt*min(1.68,cruise/rate);
}
