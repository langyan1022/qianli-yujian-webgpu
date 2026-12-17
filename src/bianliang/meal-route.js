import {compileArcPolyline,sampleArcPolyline} from '../bianliang-traffic-graph.js';

const {PI,sin,cos,atan2,min,max}=Math;
export const kitchen={x:116.472,z:-164.107,width:17.622,depth:7.884};
const radius=1.134,bend=4.461;
const pace=1.134,settle=2.541,pause=2.313,ramp=.456;

export function mealRoute(){
  const points=[],a=kitchen.x,b=158,s=kitchen.z+2.717,n=-156.466,street=-128.143;
  function arc(x,z,r,from,to,count){
    for(let i=0;i<=count;i++){
      const t=from+(to-from)*i/count;
      points.push([x+r*cos(t),z+r*sin(t)]);
    }
  }
  // Two routes round the bends have the same centres but different
  // radii. Each turn at the counter has its own waiting point.
  points.push([a-radius,s]);
  arc(a+bend,street-bend,bend+radius,PI,PI*.5,20);
  arc(b-bend,street-bend,bend+radius,PI*.5,0,20);
  arc(b,n,radius,0,-PI,28);
  const at=points.length-15;
  arc(b-bend,street-bend,bend-radius,0,PI*.5,20);
  arc(a+bend,street-bend,bend-radius,PI*.5,PI,20);
  arc(a,s,radius,0,-PI,28);
  const poly=compileArcPolyline(points);
  const give=poly.cumDist[at],collect=poly.cumDist.at(-15);
  const travel=poly.totalLen/pace;
  return {poly,give,collect,pace,travel,period:travel+pause+settle+2*ramp};
}

const route=mealRoute();
const wrap=(x,n)=>(x%n+n)%n;
const ease=x=>x*x*(3-2*x);
const left={},right={};

// Ease to rest over the last half step without losing distance or shifting
// the rendezvous. Integrate the same cubic envelope used to blend into Idle.
function delay(dt,wait){
  if(dt<=-ramp)return 0;
  if(dt>=wait+ramp)return wait+ramp;
  if(dt>=0&&dt<=wait)return .5*ramp+dt;
  const u=(dt<0?-dt:dt-wait)/ramp;
  const loss=(.5-u+u*u*u*(1-u*.5))*ramp;
  return dt<0?loss:wait+ramp-loss;
}

export function mealAt(t,i,out={},strideMeters=1.384){
  const {poly,give,collect,period,travel}=route;
  // Leave room for a pause with the dishes. Two files of five, plus an
  // attendant leading each file; the second team follows half a lap later.
  const now=wrap(t+.345*period-4.976*(i%6)-(i>=6?period*.5:0),period);
  const a=give/pace+.5*ramp,b=collect/pace+pause+1.5*ramp;
  const first=now-a,second=now-b;
  const elapsed=now-delay(first,pause)-delay(second,settle);
  const distance=elapsed*pace;
  const stop=first>=0&&first<=pause||second>=0&&second<=settle;
  const wait=first>=0&&first<=pause?first/pause:second>=0&&second<=settle?second/settle:0;
  sampleArcPolyline(poly,distance,out);
  sampleArcPolyline(poly,wrap(distance-.237,poly.totalLen),left,out.segIdx);
  sampleArcPolyline(poly,wrap(distance+.237,poly.totalLen),right,out.segIdx);
  const yaw=atan2(right.x-left.x,right.z-left.z);
  const face=PI;
  // Face the counter before bowing. The return mirrors this turn.
  out.greet=sin(min(1,max(0,(wait-.21)/.58))*PI)**2;
  const transfer=min(1,min(wait,1-wait)/.414);
  out.yaw=yaw+atan2(sin(face-yaw),cos(face-yaw))*ease(transfer);
  out.pivot=sin(transfer*PI)**2;
  out.turn=wait;
  const edge=min(Math.abs(first),Math.abs(first-pause),Math.abs(second),Math.abs(second-settle));
  out.walk=stop?0:ease(min(1,edge/ramp));
  out.stride=(elapsed/travel*Math.round(poly.totalLen/strideMeters)+.124*i)%1;
  out.distance=distance;
  return out;
}

export function mealShift(hour,index){
  const active=hour>=5.625&&hour<8.825||hour>=10.882&&hour<13.693||hour>=16.271&&hour<19.745;
  return active||index%6===2&&hour>=5&&hour<21.432;
}
