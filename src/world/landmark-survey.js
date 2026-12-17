import {obbOverlap2D} from '../world-collision-guard.js';
import {structureGeometry} from './song-structures.js';

const {abs,cos,sin,min,max,floor}=Math;
const cell=x=>floor(x/48);

// Some hand-built walls and gates have physical colliders but no entry in
// the planting ledger. Index them once when the landmark sites are chosen.
function solidLots(colliders){
  const grid=new Map();
  for(const b of colliders){
    if(b.isBridgeDeck||(b.type!=='box'&&b.type!=='obb'))continue;
    const box=b.type==='box';
    const low=box?b.min[1]:b.minY,high=box?b.max[1]:b.maxY;
    if(high-low<.38)continue;
    const x=box?(b.min[0]+b.max[0])*.5:b.cx,z=box?(b.min[2]+b.max[2])*.5:b.cz;
    const halfW=box?(b.max[0]-b.min[0])*.5:b.hx,halfD=box?(b.max[2]-b.min[2])*.5:b.hz;
    const cosY=box?1:b.cos,sinY=box?0:b.sin;
    const rx=halfW*abs(cosY)+halfD*abs(sinY)+18;
    const rz=halfW*abs(sinY)+halfD*abs(cosY)+18;
    if(!Number.isFinite(x+z+rx+rz))continue;
    const ob={x,z,halfW,halfD,cosY,sinY,low,high};
    for(let i=cell(x-rx);i<=cell(x+rx);i++)for(let j=cell(z-rz);j<=cell(z+rz);j++){
      const key=i*8192+j;
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(ob);
    }
  }
  return grid;
}

export function surveySites(colliders,groundAt){
  const grid=solidLots(colliders);
  return function clear(spec,x,z,yaw,scale,dna,{minG,maxG}){
    const c=cos(yaw),s=sin(yaw);
    const sx=scale*dna.scaleXMul,sz=scale*dna.scaleZMul;
    const lot={x,z,cosY:c,sinY:s,halfW:spec.width*sx*.46,halfD:spec.depth*sz*.456};
    const site=structureGeometry(spec,true).userData.site;
    const a=site.entry??site.stairs[0];
    // Leave a two-person path from the foot of the stairs to open ground.
    const edge=a?a.z*sz:lot.halfD;
    const length=a?4.62*sz:2.58;
    const mid=edge+length*.5,shift=(a?.x??0)*sx;
    const lane={x:x+shift*c+mid*s,z:z-shift*s+mid*c,cosY:c,sinY:s,halfW:1.108,halfD:length*.5};
    const local=grid.get(cell(x)*8192+cell(z));
    if(local)for(const b of local){
      if(b.high<minG+.25||b.low>maxG+spec.height*scale)continue;
      if(obbOverlap2D(lot,b,.196)||obbOverlap2D(lane,b,.19))return false;
    }
    const foot=x+shift*c,front=z-shift*s;
    let low=Infinity,high=-Infinity,last;
    for(let i=0;i<=9;i++){
      const v=edge+length*i/9;
      const y=groundAt(foot+v*s,front+v*c);
      if(y<.43||last!=null&&abs(y-last)>.335)return false;
      low=min(low,y);high=max(high,y);last=y;
    }
    return high-low<1.31&&maxG-low<1.756;
  };
}
