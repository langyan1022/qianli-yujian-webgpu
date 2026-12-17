import {shoreDistance,ponds} from './lake-shores.js';
import {dock,goldIsland,jadeIsland,islandDistance} from './western-lakes.js';
import {gardenHills,onHill} from './garden-hills.js';
import {bankPathHeight} from './garden-paths.js';

const {abs,ceil,floor,min,max,sin,cos}=Math;
const SUB=8,STRIDE=SUB+1;
const cellKey=(x,z)=>x*4096+z;

// A soft, irregular apron of silt at the waterline. The quay walls and
// piles stand on deeper, cut faces. Fade across their corners so a bank
// tile bordering a basin never presents a sharp ledge.
export function bankProfile(x,z,d){
  let face=0;
  if(x< -1500){
    const quay=max(abs(x-dock.x)-dock.edge-3,z-dock.front-3);
    const island=islandDistance(z<548?goldIsland:jadeIsland,x,z);
    face=min(quay,island-4.5);
  }else{
    face=min(Math.hypot(x+165,z+468)-18.41,Math.hypot(x+230,z+650)-21.46);
  }
  const soft=max(0,min(1,face*.274));
  const shelf=.816*sin(x*.219-z*.131)+.494*cos(z*.357+x*.185);
  const steep=d<0?3.61:5.42+.743*sin(x*.49-z*.24)+.617*cos(z*.69+x*.305);
  const gentle=d<0?3.71+.202*shelf:6.634+shelf;
  const t=min(1,abs(d)/(steep+(gentle-steep)*soft));
  return (2-t)*t-soft*.877*2*t*(1-t)**2;
}

// Keep the 10 m city lattice away from water. At the six lakes only,
// cache 1.25 m samples around both the island and the outer bank. Render
// and foot probes read the same height array and use the same diagonal.
export function createLakeGrid(groundAt,dryLand,coarseHeight){
  const patches=new Map();
  const areas=ponds.map(lake=>lake.box);
  for(const {x,z,rx,rz} of gardenHills)areas.push([x-rx-10,z-rz-10,x+rx+10,z+rz+10]);
  for(const [x0,z0,x1,z1] of areas){
    for(let x=floor(x0/10)-1;x<=ceil(x1/10);x++){
      for(let z=floor(z0/10)-1;z<=ceil(z1/10);z++){
        const a=x*10,b=z*10,d=shoreDistance(a+5,b+5);
        if(!onHill(a+5,b+5,9)&&abs(d)>18&&min(abs(shoreDistance(a,b)),abs(shoreDistance(a+10,b)),
          abs(shoreDistance(a,b+10)),abs(shoreDistance(a+10,b+10)))>9)continue;
        // The downstream junction is already cut to stonework.
        if(min(groundAt.channelMargin(a,b),groundAt.channelMargin(a+10,b),
          groundAt.channelMargin(a,b+10),groundAt.channelMargin(a+10,b+10))<0)continue;
        patches.set(cellKey(x,z),{x,z,heights:new Float32Array(STRIDE**2)});
      }
    }
  }
  const get=(x,z)=>patches.get(cellKey(x,z));
  for(const {x,z,heights} of patches.values()){
    const west=get(x-1,z),east=get(x+1,z),north=get(x,z-1),south=get(x,z+1);
    for(let j=0;j<=SUB;j++)for(let i=0;i<=SUB;i++){
      const u=x*10+i*(10/SUB),v=z*10+j*(10/SUB);
      const k=j*STRIDE+i;
      // Coarse boundaries retain their original, linear edge. Even
      // where a lake crosses a ridge there is no gap between the tiles.
      if((!i&&!west)||(i===SUB&&!east)||(!j&&!north)||(j===SUB&&!south)){
        heights[k]=coarseHeight(u,v);
        continue;
      }
      const d=shoreDistance(u,v);
      if(d<=-4||d>=8){
        heights[k]=bankPathHeight(u,v,d,groundAt(u,v));
        continue;
      }
      const support=groundAt(u,v);
      if(support<0&&d>0){
        heights[k]=support;
        continue;
      }
      const high=d<0?support:dryLand(u,v);
      heights[k]=bankPathHeight(u,v,d,high*bankProfile(u,v,d));
    }
  }

  function at(x,z){
    const ix=floor(x*.1),iz=floor(z*.1);
    const patch=get(ix,iz);
    if(!patch)return null;
    const gx=(x-ix*10)*(SUB/10),gz=(z-iz*10)*(SUB/10);
    const i=max(0,min(SUB-1,floor(gx))),j=max(0,min(SUB-1,floor(gz)));
    const u=gx-i,v=gz-j,k=j*STRIDE+i;
    const h=patch.heights;
    if(u+v<=1)return h[k]*(1-u-v)+h[k+1]*u+h[k+STRIDE]*v;
    return h[k+STRIDE+1]*(u+v-1)+h[k+STRIDE]*(1-u)+h[k+1]*(1-v);
  }
  return {patches,get,at,sub:SUB};
}

// Share edge vertices with the city mesh and the neighbouring bank
// patch. Only index buffers are split by district for frustum culling.
export function lakeTriangles(grid,vertex){
  const seen=new Map();
  const ids=new Uint32Array(STRIDE**2);
  return (indices,x,z)=>{
    const patch=grid.get(x*.1,z*.1);
    if(!patch)return false;
    for(let j=0;j<=SUB;j++)for(let i=0;i<=SUB;i++){
      const u=x+i*(10/SUB),v=z+j*(10/SUB);
      const k=j*STRIDE+i,key=u*65536+v;
      let id=seen.get(key);
      if(id==null){
        id=vertex(u,patch.heights[k],v,i%SUB===0&&j%SUB===0);
        seen.set(key,id);
      }
      ids[k]=id;
      if(!i||!j)continue;
      indices.push(ids[k-STRIDE-1],ids[k-1],ids[k-STRIDE],ids[k-1],id,ids[k-STRIDE]);
    }
    return true;
  };
}
