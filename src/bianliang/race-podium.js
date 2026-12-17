// The Jinming drum pavilion sits on two joined stone terraces. Their
// heights here are relative to the actual slope, including the flag bases.
export const podium={x:-1562,z:472};
export const tiers=[
  {z:0,width:28,depth:22,topY:1.6,baseY:-.638,opening:4.54,steps:10,bottom:.016,tread:.316},
  {z:-5,width:10,depth:8,topY:3.3,baseY:1.6,opening:3.29,steps:10,bottom:1.6,tread:.304},
];
export const terraceFlags=[-1,1].flatMap(side=>
  [-9.073,-4.721,-.213,4.267,8.938].map((z,i)=>({
    x:side*12.612,z,scale:[1.716,1.537,1.355,1.269,1.074][i],yaw:.158,
    tint:i%2?0xd2983c:0xb72f20,
  })));

export function drumStep(t,z){
  const n=Math.min(t.steps,Math.max(0,Math.floor((z-t.z-t.depth*.5)/t.tread+1e-7)));
  return t.topY+(t.bottom-t.topY)*n/t.steps;
}
