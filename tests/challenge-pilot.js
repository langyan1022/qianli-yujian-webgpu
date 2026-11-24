const dt=1/60;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

export function createChallengePilot(sim,challenge,onStep=()=>{}){
  const step=input=>{
    const previous=[...sim.state.player.position];
    sim.update(dt,input);challenge.update(dt,sim.state.player);
    if(challenge.state.event)sim.refillEnergy(challenge.state.event.energyReward);
    onStep(previous,sim.state,challenge.state);
  };
  function vertical(height){
    for(let i=0;i<3000;i++){
      const delta=height-sim.state.player.position[1];
      if(Math.abs(delta)<.2){step({brake:true});return;}
      step({lift:clamp(delta/2,-1,1)});
    }
    throw new Error(`无法到达飞行高度 ${height}`);
  }
  function horizontal(target,complete=()=>false){
    for(let i=0;i<9000;i++){
      if(complete()){step({brake:true});return;}
      const p=sim.state.player,dx=target[0]-p.position[0],dz=target[2]-p.position[2],flat=Math.hypot(dx,dz);
      if(flat<1){step({brake:true});return;}
      const angle=Math.atan2(Math.sin(Math.atan2(dx,-dz)-p.yaw),Math.cos(Math.atan2(dx,-dz)-p.yaw));
      step({turn:clamp(angle*4,-1,1),forward:Math.abs(angle)<.28?clamp(flat/18,.12,1):0,boost:flat>60});
    }
    throw new Error(`无法抵达路线位置 ${JSON.stringify(target)}，当前位置 ${JSON.stringify(sim.state.player.position)}`);
  }
  function crossGate(target,{reverse=false}={}){
    const index=challenge.state.index,direction=reverse?-1:1,distance=Math.max(12,target.radius*.7),normal=target.gate.normal;
    const beyond=target.crossing?[target.position[0],target.position[1],target.position[2]-distance*direction]:[target.position[0]+normal[0]*distance*direction,target.position[1],target.position[2]+normal[2]*distance*direction];
    horizontal(beyond,()=>challenge.state.index!==index);
    if(challenge.state.index!==index+1||challenge.state.splits.at(-1)?.id!==target.id)throw new Error(`实际穿门后未记录完成：${target.name}，当前位置 ${JSON.stringify(sim.state.player.position)}`);
  }
  return {step,vertical,horizontal,crossGate};
}

export async function runChallenge(sim,challenge,onStage=()=>{},onStep=()=>{}){
  const {vertical,horizontal,crossGate}=createChallengePilot(sim,challenge,onStep);
  while(challenge.state.phase!=='finished'){
    const index=challenge.state.index,target=challenge.state.target;
    if(!target||index>=challenge.course.length)throw new Error('路线缺少当前光门');
    if(target.id==='bridge'){
      horizontal([target.crossing.x,sim.state.player.position[1],target.crossing.z+24]);
      vertical(target.position[1]);
    }else{
      const approachDistance=target.radius+8,normal=target.gate.normal;
      const approach=[target.position[0]-normal[0]*approachDistance,target.position[1],target.position[2]-normal[2]*approachDistance];
      if(target.position[1]>sim.state.player.position[1])vertical(target.position[1]);
      horizontal(approach);vertical(target.position[1]);
    }
    crossGate(target);
    if(challenge.state.index!==index+1)throw new Error(`光门计数异常：${target.name}`);
    await onStage(target,sim.snapshot(),structuredClone(challenge.state));
  }
  return structuredClone(challenge.state);
}

