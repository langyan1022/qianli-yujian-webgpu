import {registerWalkablePatch} from '../walkable-surfaces.js';

// Keep the faceted upper shell of a grass mound as a local height field.
// The parent can be merged later. Store the projected triangle equations
// once, so a foot query needs neither a raycaster nor any scene objects.
export function registerMound(mesh) {
  const {index,attributes:{position:p},parameters:{radius:r}}=mesh.geometry;
  const tris=[];
  for(let t=0;t<index.count;t+=3){
    const i=index.getX(t),j=index.getX(t+1),k=index.getX(t+2);
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    const ax=p.getX(j)-x,az=p.getZ(j)-z,bx=p.getX(k)-x,bz=p.getZ(k)-z;
    const det=ax*bz-bx*az;
    if(det>=-1e-7)continue;
    tris.push(x,z,y,bz/det,-bx/det,-az/det,ax/det,p.getY(j)-y,p.getY(k)-y);
  }
  const heightAt=(x,z)=>{
    for(let i=0;i<tris.length;i+=9){
      const dx=x-tris[i],dz=z-tris[i+1];
      const u=dx*tris[i+3]+dz*tris[i+4];
      if(u<-.000001||u>1.000001)continue;
      const v=dx*tris[i+5]+dz*tris[i+6];
      if(v>=-.000001&&u+v<=1.000001)return tris[i+2]+tris[i+7]*u+tris[i+8]*v;
    }
    return -Infinity;
  };
  registerWalkablePatch(mesh,2*r,2*r,heightAt);
  return heightAt;
}

// One continuous obstacle per parapet for planning pedestrian routes,
// short pieces for 3D collisions. A single tall box blocks the opening
// below an arch, and a flat box misses the posts at the crown.
export function registerParapets(bridge,guard,colliders){
  const {x,z,yaw,halfSpan,halfWidth,style,deckYAt}=bridge;
  const cos=Math.cos(yaw),sin=Math.sin(yaw);
  const covered=style==='gallery-pavilion';
  const inset=style==='granite-trapezoid'?.14:.12;
  const segments=Math.ceil(halfSpan/1.5)*2;
  const hx=halfSpan/segments;
  for(const side of [-1,1]){
    const offset=side*(halfWidth-inset),ox=x+sin*offset, oz=z+cos*offset;
    guard?.registerObstacle({x:ox,z:oz,width:halfSpan*2,depth:covered?.6:.28,yaw,
      kind:'bridge-rail',blocksRoad:false,blocksFoliage:false,ref:{userData:{hasPhysicalWalls:true}}});
    for(let i=0;i<segments;i++){
      const u=-halfSpan+hx*(1+i*2);
      const a=deckYAt(Math.abs(u-hx)/halfSpan),b=deckYAt(Math.abs(u+hx)/halfSpan);
      const gallery=covered&&Math.abs(u)<4+hx;
      const yTop=gallery?deckYAt(0)+2.8:Math.max(a,b)+.99;
      colliders.push({type:'obb',tag:'bridge-rail',cx:ox+cos*u,cz:oz-sin*u,
        hx:hx+.012,hz:gallery?.3:.14,minY:Math.min(a,b)-.03,maxY:yTop,cos,sin});
    }
  }
}

// The village lots are generated before the stock. Test a small local
// neighbourhood at placement time, not the full list of walls per frame.
export function animalSites(groundAt,surfaceYAt,colliders) {
  const grid=new Map(),key=(x,z)=>x*65536+z;
  const radius={chicken:.244,pheasant:.34,cat:.29,dog:.43,goat:.47,horse:.76,donkey:.68,buffalo:.8};
  let indexed=0;
  function indexNew(){
    for(;indexed<colliders.length;indexed++){
      const c=colliders[indexed];
      if(c.isBridgeDeck || (c.type!=='box'&&c.type!=='obb'))continue;
      const box=c.type==='box';
      const dx=box?0:Math.abs(c.hx*c.cos)+Math.abs(c.hz*c.sin);
      const dz=box?0:Math.abs(c.hz*c.cos)+Math.abs(c.hx*c.sin);
      const west=Math.floor(((box?c.min[0]:c.cx-dx)-.9)/24);
      const east=Math.floor(((box?c.max[0]:c.cx+dx)+.9)/24);
      const south=Math.floor(((box?c.min[2]:c.cz-dz)-.9)/24);
      const north=Math.floor(((box?c.max[2]:c.cz+dz)+.9)/24);
      for(let i=west;i<=east;i++)for(let j=south;j<=north;j++){
        const k=key(i,j);
        if(!grid.has(k))grid.set(k,[]);
        grid.get(k).push(c);
      }
    }
  }
  function room(x,y,z,r){
    const near=grid.get(key(Math.floor(x/24),Math.floor(z/24)));
    if(!near)return true;
    const low=y+.163,high=y+Math.max(.48,r*2.2);
    for(const c of near){
      if(c.type==='box'){
        if(c.max[1]>low&&c.min[1]<high&&x>c.min[0]-r&&x<c.max[0]+r&&z>c.min[2]-r&&z<c.max[2]+r)return false;
      }else if(c.maxY>low&&c.minY<high){
        const u=x-c.cx,v=z-c.cz;
        if(Math.abs(u*c.cos-v*c.sin)<c.hx+r&&Math.abs(u*c.sin+v*c.cos)<c.hz+r)return false;
      }
    }
    return true;
  }
  function settle(kind,ox,oy,oz,offRoad=false){
    if(indexed!==colliders.length)indexNew();
    const r=radius[kind]??.41;
    for(let i=0;i<157;i++){
      const a=i*2.3999632,d=i<74?.58*Math.sqrt(i):5.02+.17*(i-74);
      const x=ox+d*Math.cos(a),z=oz+d*Math.sin(a);
      const floor=groundAt(x,z);
      if(floor<.1 || (i&&Math.abs(floor-oy)>.85))continue;
      if(groundAt.isInPaddy?.(x,z,r)||groundAt.fields?.flooded(x,z)||groundAt.collisionGuard?.pointInObstacle(x,z,r,'walker'))continue;
      if((i||offRoad)&&groundAt.collisionGuard?.pointNearRoad(x,z,r+.22))continue;
      const y=surfaceYAt(x,z,floor);
      if(!Number.isFinite(y)||y>floor+.92||!room(x,y,z,r))continue;
      return {x,y,z};
    }
    return null;
  }
  // Keep the same route and phase if the entire ellipse fits. Shrink
  // inside the channel before trying a new nearby centre. In particular
  // an animal's centre anchor being wet does not make the whole run wet.
  function fitSwim(a,bankHeight) {
    if(indexed!==colliders.length)indexNew();
    const r=a.waterY<0?.28:.42;
    function wet(x,z) {
      const bed=groundAt(x,z);
      if(bed>a.waterY-.145)return false;
      // Avoid the submerged toes of landing stages as well as the bank.
      if(surfaceYAt(x,z,bed)>a.waterY+.02)return false;
      if(bankHeight?.(x,z,r+.22)>a.waterY)return false;
      return room(x,a.waterY-.25,z,r);
    }
    for(let i=0;i<92;i++){
      const angle=i*2.3999632,d=i?1.35*Math.sqrt(i):0;
      const x=a.cx+d*Math.cos(angle),z=a.cz+d*Math.sin(angle);
      if(!wet(x,z))continue;
      for(const scale of [1,.72,.48,.31]){
        const rx=a.rx*scale,rz=a.rz*scale;
        const n=Math.max(16,Math.ceil(Math.max(rx,rz)*13));
        let safe=true;
        for(let j=0;j<n;j++){
          const t=2*Math.PI*j/n;
          if(!wet(x+rx*Math.cos(t),z+rz*Math.sin(t))){safe=false;break;}
        }
        if(!safe)continue;
        Object.assign(a,{cx:x,cz:z,rx,rz});
        return true;
      }
    }
    return false;
  }
  function landClear(x,y,z,r){
    if(indexed!==colliders.length)indexNew();
    return room(x,y,z,r)&&!groundAt.fields?.flooded(x,z);
  }
  function wildClear(x,y,z,r){
    return !groundAt.isInPavedZone?.(x,z,r)&&landClear(x,y,z,r)&&surfaceYAt(x,z,y)<y+.14;
  }
  return Object.assign(settle,{fitSwim,landClear,wildClear,
    height:(x,z)=>surfaceYAt(x,z,groundAt(x,z))});
}
