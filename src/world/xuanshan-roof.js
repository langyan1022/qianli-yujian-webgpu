import { batch, rib, ridgeFinial, TILE_PITCH, TILE_RUN } from './roof-carpentry.js';

// The +Z axis lies along the ridge. The common house rotates it a quarter
// turn to put the long eave above the veranda. Its gable is recessed by
// the 42 cm side projection plus the 34 cm extension beyond the purlin.
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const rows=8,cols=6;

export function xuanshanProfile(width,depth,height,overhang=.38) {
  const half=depth*.5+.34, run=width*.5+.18;
  const inset=half-Math.min(half*.45,overhang);
  const thick=clamp(height*.091,.091,.163);
  const level=t=>height*((1-t)**1.46+.15*t**5.2)-.03;
  function at(t,b) {
    const y=level(Math.abs(t))+height*.16*Math.abs(t)**2.1*Math.abs(b)**2.4;
    return [run*t,y,half*b];
  }
  const low=(t,b)=>{
    const [x,y,z]=at(t,b);
    return [x,y-thick,z];
  };
  function tile(t,b) {
    const p=at(t,b);
    return [...p,p[2]/(48*TILE_PITCH),Math.hypot(p[0],level(0)-level(Math.abs(t)))/(16*TILE_RUN)];
  }
  return {rows,cols,run,half,height,inset,thick,at,low,tile};
}

const cache=new Map();
export function getCurvedXuanshanRoofGeometries(width,depth,height,overhang=.38){
  const key=[width,depth,height,overhang].map(n=>n.toFixed(3)).join('_');
  if(cache.has(key))return cache.get(key);
  const p=xuanshanProfile(width,depth,height,overhang);
  const reach=Math.max(128,height*71);
  const tiles=batch(reach),wood=batch(reach),plaster=batch();
  for(const s of [-1,1]){
    // Matching top and soffit strips. The two verges, the edge boards
    // and the lift at all four corners meet the exact same sections.
    tiles.strip(rows,cols,(i,j)=>p.tile(s*i/rows,2*j/cols-1),s<0,2);
    wood.strip(rows,cols,(i,j)=>{
      const pt=p.low(s*i/rows,2*j/cols-1);
      return [...pt,pt[0]/2,pt[2]/2];
    },s>0,2);
    wood.strip(1,cols,(i,j)=>{
      const pt=(i?p.low:p.at)(s,2*j/cols-1);
      return [...pt,pt[2]/2,i*.068];
    },s<0);
    wood.strip(1,rows*2,(i,j)=>{
      const pt=(i?p.low:p.at)(j/rows-1,s);
      return [...pt,pt[0]/2,i*.073];
    },s>0);
    // Fill all the way to the underside of the boards at the recessed
    // wall, leaving the protruding rafter ends exposed under the roof.
    plaster.strip(1,rows*2,(i,j)=>{
      const t=(j/rows-1)*.862;
      const [x,y,z]=p.low(t,s*p.inset/p.half);
      const top=i?y+.036:-.097;
      return [x,top,z,x/3.29,top/p.height+.071];
    },s<0);
  }
  const count=wood.count();
  const k=clamp(height*.384,.373,.835);
  rib(wood,[p.at(0,-1),p.at(0,1)],.154*k,.222*k);
  for(const s of [-1,1])ridgeFinial(wood,s,p.half-.092*k,p.at(0,1)[1],k);
  const built={tileGeom:tiles.finish(),trimGeom:wood.finish(),gableGeom:plaster.finish()};
  built.trimGeom.userData.shellIndices=count;
  cache.set(key,built);
  return built;
}
