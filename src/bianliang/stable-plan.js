// Each stall opens towards local +X. Both the building and the animal
// population use this frame, including the quarter turn south of Zhouqiao.
export const stablePlans=[
  {id:1,label:'馬行驛',x:506,z:-224,yaw:0},
  {id:2,label:'官馬坊',x:-300,z:636,yaw:Math.PI/2},
  {id:3,label:'金明馬苑',x:-1522,z:492,yaw:0},
];
export const bayPitch=4.8;
export const stallX=-4.58;
export const ricks=[[7.12,-9.18,1.04],[7.42,9.36,.88]];

export function stallSites(){
  const spots=[];
  for(const {x,z,yaw,id} of stablePlans){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    function at(u,v,turn,motion){
      spots.push([x+u*c+v*s,z-u*s+v*c,yaw+turn,motion]);
    }
    for(let i=-2;i<=2;i++)at(stallX,i*bayPitch,Math.PI/2,(i+id)%3?'Feed':'Rest');
    if(id<3)for(const side of [-1,1])at(5.14,side*5.74,-Math.PI/2+side*.108,'Rest');
  }
  return spots;
}
