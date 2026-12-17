import {MathUtils} from 'three/webgpu';

const {smoothstep,clamp}=MathUtils;
const easing=u=>u*u*u*(1-u*.5);

// The integral of a smoothstep velocity ramp gives a continuous distance
// without frame integration. A traveller returning from LOD resumes in phase.
export function outAndBack(route,t){
  const {length,speed,brake,move,stop,turn,half,offset}=route;
  const stamp=t+offset,leg=Math.floor(stamp/half),local=stamp-leg*half;
  const back=leg%2!==0;
  const rest=move-local;
  const ramp=clamp(Math.min(local,rest)/brake,0,1);
  const walk=smoothstep(ramp,0,1);
  const distance=local<brake ? speed*brake*easing(ramp)
    : rest<brake ? length-speed*brake*easing(ramp) : speed*(local-.5*brake);
  const u=clamp(back?1-distance/length:distance/length,0,1);
  const turnPhase=clamp((local-move-stop)/turn,0,1);
  const pivot=turnPhase>0&&turnPhase<1;
  const turnAngle=smoothstep(turnPhase,0,1);
  const travelled=leg*length+distance;
  return {u,walk,back,turnAngle,pivot,travelled,rest};
}
