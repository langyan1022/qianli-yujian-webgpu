// Work positions and cloth lengths share coordinates with the joinery,
// the pedestrian circuits and the animated cloth. Positive Z is the road.
export const dyeCourt={x:-612,z:285,y:2.737,w:56,d:48,hall:-17.674,gate:21.364,wing:22.88};
export const vats=Array.from({length:6},(_,i)=>({
  u:-21.865,v:(i-2.5)*3.711,dye:[2,4,1,3,5,0][i],worker:i===1||i===5,
}));
export const looms=[-8.86,8.86].map(u=>({u,v:dyeCourt.hall-1.47}));
export const railRadius=.082;
const hues=[[4,2,2,4,3,1],[0,5,3,5,1,0],[2,4,1,3,0,5],[3,0,4,2,5,1],[1,3,5,0,2,4]];
export const racks=Array.from({length:10},(_,i)=>{
  const s=i%2?1:-1,row=i>>1;
  const u=s*9.07,v=row*5.458-9.23;
  const h=[6.411,5.718,6.927,5.25,4.497][row]+.178*s;
  const lengths=[.821,1.026,1.334,2.437,1.153,.747,1.632,2.297];
  const bolts=Array.from({length:3},(_,j)=>{
    const k=3*i+j,hem=lengths[(k*11+row)%8];
    return {u:u+(j-1)*3.529,v,h,w:2.317+.273*Math.sin(k*2.489),
      hem,tail:h*(.342+.122*Math.cos(k*1.718)),dye:hues[row][j+(s>0?3:0)],k};
  });
  return {u,v,h,bolts};
});
export const hangingSilk=racks.flatMap(r=>r.bolts);

export function atDyer(u,v){
  return {x:dyeCourt.x+u,y:dyeCourt.y,z:dyeCourt.z+v};
}
