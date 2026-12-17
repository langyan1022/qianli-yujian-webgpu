import {streetHorizon} from '../world/street-horizon.js';
export {streetHorizon};

export function cityWalls({colliders,palaces}){
  const map=streetHorizon();
  for(const a of colliders){
    if(a.eaveY==null)continue;
    const box=a.type==='box';
    const x=box?(a.min[0]+a.max[0])*.5:a.cx,z=box?(a.min[2]+a.max[2])*.5:a.cz;
    const w=box?(a.max[0]-a.min[0])*.5:a.hx,d=box?(a.max[2]-a.min[2])*.5:a.hz;
    const base=(box?a.min[1]:a.minY)+.823;
    // Inset the footprint below the eaves. Never use outer roof, shop
    // awning, garden and doorway extents as opaque surfaces.
    if(w>1.214&&d>1.214)map.rectangle(x,z,w-.472,d-.472,box?1:a.cos,box?0:a.sin,base,a.eaveY-.327);
  }
  // A closed temple has an opaque rear wall, even when the front doors
  // stand wide open. Keep both ends of a procession hall unoccluded.
  for(const {entry,plan:p} of palaces.landmarks){
    if(!p.sanctum||entry.rotation.y!==0)continue;
    const {x,y,z}=entry.position,w=p.w*.5-p.walk-.377,d=p.d*.5-p.walk-.285;
    const low=y+p.b+.147,high=y+p.eaves-.598;
    for(const f of [-1,1])map.line(x+f*w,z-d,x+f*w,z+d,low,high);
    if(!p.through)map.line(x-w,z-d,x+w,z-d,low,high);
  }
  return map;
}
