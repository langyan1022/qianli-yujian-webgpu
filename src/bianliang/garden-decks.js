// x,z: pavilion centre. On the water the last coordinate is the
// landing on shore, aligned with the open bay of the pavilion.
export const pondHouses=[
  {x:-274,z:-468,y:3.527,end:-286,label:'臨漪'},
  {x:220,z:-600,y:3.231,end:-628,north:true,label:'涵碧'},
  {x:216,z:-464,y:3.534,end:198,label:'聽雨'},
  {x:710,z:-1040,y:3.45,end:673,label:'接引水榭'},
];

export function onGardenDeck(x,z){
  if(z> -440||z< -1052)return false;
  for(const p of pondHouses){
    const u=p.north?z-p.z:x-p.x;
    const v=p.north?x-p.x:z-p.z;
    if(Math.abs(v)<=5.7&&Math.abs(u)<=5.7)return true;
    if(Math.abs(v)<1.51&&u<=0&&u>=p.end-(p.north?p.z:p.x))return true;
  }
  return false;
}
