// Two bays at the left end of the courtyard, facing the open front.
export const innShed={x:-5.336,z:2.821,w:4.012,d:5.329,h:2.739,floor:.271};
export const feedLine=innShed.z+1.816;

export function innStalls(plots){
  const list=[];
  for(const p of plots){
    if(p.id!=='song-inn-stable-yard')continue;
    const {scaleX:sx,scaleY:sy,scaleZ:sz,yaw}=p;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const size=Math.min(1.08,sy,1.173*sx,sz*1.144);
    const v=feedLine*sz-1.046*size;
    for(const i of [-1,1]){
      const u=(innShed.x+i*innShed.w*.25)*sx;
      const x=p.x+c*u+s*v,z=p.z+c*v-s*u;
      const phase=Math.abs(x*17.23+z*8.57)%(2*Math.PI);
      list.push({x,y:p.y+innShed.floor*sy,z,yaw,size,phase,
        posture:sy<size*1.066&&i===(p.tintHex%2?1:-1)?'Feed':'Rest'});
    }
  }
  return list;
}
