import {bankFrame,dock} from './harbor-plan.js';

// Three quiet lengths of straight coping, beyond the bridge crowd and
// the landing stairs. a runs downstream and v points towards the water.
const stops=[[125,-1,4,5.253],[134,-1,6,6.727],[145,1,6,7.876]];
export const warp={line:-1.192,rise:1.172,reach:.446,fore:-10.246,roller:9.424,
  scale:1.326,eye:[0,1.876,-2.273],draw:3.974};
const {PI,sin,hypot,sqrt,min}=Math;

export function towBanks(ground){
  return stops.map(([segment,bank,count,channel],id)=>{
    const {ox,oz,c,s,yaw}=bankFrame(ground,segment,bank);
    const axis=-bank,heading=yaw+bank*PI/2;
    return {id,segment,bank,count,channel,ox,oz,yaw,heading,axis,c,s,
      x:(a,v)=>ox+c*axis*a+s*v,z:(a,v)=>oz-s*axis*a+c*v};
  });
}

// A deliberate step under load, followed by a pause and a slower
// controlled payout. Integrate the ramps, including the reversing leg.
const pull=5.438,rest=2.093,pay=7.378,period=pull+pay+rest+2.416;
export function warpAt(time,index,out={}){
  const t=(time*(1+.038*index)+index*5.64)%period;
  const hauling=t<pull+rest;
  const span=hauling?pull:pay;
  const u=min(1,(hauling?t:t-pull-rest)/span);
  const f=min(u,1-u),r=.135,pace=min(1,f/r);
  const q=(f<r?f*pace*.5:f-r*.5)/(1-r);
  const arc=u<.5?q:1-q;
  out.advance=warp.draw*(hauling?arc:1-arc);
  out.distance=warp.draw*(2*Math.floor((time*(1+.038*index)+index*5.64)/period)+(hauling?arc:1+arc));
  out.speed=pace*warp.draw/(span*(1-r))*(hauling?1:-1)*(1+.038*index);
  out.walk=pace;
  out.effort=hauling?pace:0;
  return out;
}

export function rigBarge(frame,boat,t,motion){
  const {rise,line,roller,eye,scale}=warp;
  const a=.825*t+frame.id;
  const y=.159+.033*sin(1.73*a)+.016*sin(2.414*a);
  boat.rotation.set(.012*sin(1.41*a),frame.heading+PI,.026*sin(.73*a+.817),'YXZ');
  // Keep the measured run from the bronze sheave to the actual mast
  // eye constant, less the length gathered ashore. Heave and pitch
  // change the horizontal separation, not the grip of the rope.
  const v=frame.channel+.093*sin(.71*a);
  const target=frame.eye;
  target.set(...eye).multiplyScalar(scale).applyQuaternion(boat.quaternion);
  const dy=y+target.y-(dock.rim+rise);
  const distance=hypot(13.662,frame.channel-line,1.526)-motion.advance;
  const downstream=roller+sqrt(distance*distance-(v-line)**2-dy*dy);
  boat.position.set(frame.x(downstream,v)-target.x,y,frame.z(downstream,v)-target.z);
  target.add(boat.position);
  motion.anchor=downstream;
  motion.length=distance;
}
