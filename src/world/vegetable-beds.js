import * as THREE from 'three/webgpu';

// One ground mesh and one foliage mesh for all three ridges. Only the soil
// supplies footing. A leaf rising above a furrow must not lift a shoe.
export function plantVegetableBeds(root,groundAt,material,x,z,yaw) {
  const guard=groundAt.collisionGuard;
  if(guard?.obbOverlapsRoad(x,z,1.8,1.7,yaw,.23) ||
     guard?.obbOverlapsObstacle(x,z,1.8,1.7,yaw,.15,'buildingOnly'))return false;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const point=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  const centre=groundAt(x,z);
  const soil=[],sc=[],si=[],leaves=[],lc=[],li=[];
  const dirt=new THREE.Color(0x796245),loam=new THREE.Color(0x493c2b);
  const rootGreen=new THREE.Color(0x35512e),tipGreen=new THREE.Color(0x82a055);
  const color=new THREE.Color();
  const xs=[-1.8,-1.55,-1.03,-.51,0,.51,1.03,1.55,1.8];
  const vs=[-.46,-.31,0,.31,.46];
  for(let row=-1;row<=1;row++){
    const plants=[];
    for(let j=0;j<vs.length;j++){
      const edge=j===0||j===vs.length-1;
      let prev;
      for(let i=0;i<xs.length;i++){
        const wave=Math.sin(i*6.8+row*1.9+x);
        const [px,pz]=point(xs[i],row*1.22+vs[j]+wave*.024);
        const floor=groundAt(px,pz);
        // Don't grow vertical curtains across a retaining wall or a stream.
        if(floor<.72||Math.abs(floor-centre)>.74||groundAt.fields?.flooded(px,pz)||
           (i&&Math.abs(floor-prev)>.31))return false;
        prev=floor;
        const rim=edge||i===0||i===xs.length-1;
        const y=floor+(rim?-.049:(j===2?.132:.084)+wave*.014);
        const a=soil.length/3;
        soil.push(px,y,pz);
        color.copy(loam).lerp(dirt,rim?.08:.68+wave*.21).toArray(sc,a*3);
        if(j&&i){
          const b=a-xs.length;
          si.push(b-1,a-1,b,b,a-1,a);
        }
        if(!rim&&j===2)plants.push([px,y,pz,wave]);
      }
    }
    // Five cupped leaves per rosette with a lifted centre vein.
    for(const [px,y,pz,wave] of plants){
      for(let k=0;k<5;k++){
        const a=k*2.39996+wave+row,cos=Math.cos(a),sin=Math.sin(a);
        const span=.206+.026*wave-.014*k,h=.119+.018*k;
        const start=leaves.length/3;
        function leaf(u,v,dy,tint){
          leaves.push(px+cos*u+sin*v,y+dy,pz-sin*u+cos*v);
          color.copy(rootGreen).lerp(tipGreen,tint).toArray(lc,lc.length);
        }
        leaf(0,0,-.025,0);
        leaf(span*.63,-.074,h*.74,.47);
        leaf(span*.56,0,h*.94,.82);
        leaf(span*.63,.074,h*.74,.38);
        leaf(span,0,h,.76+.19*wave);
        const b=start;
        li.push(b,b+2,b+1,b,b+3,b+2,b+1,b+2,b+4,b+2,b+3,b+4);
      }
    }
  }
  function sheet(name,positions,colors,ids){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.setIndex(ids);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,material);
    mesh.name=name;
    mesh.receiveShadow=true;
    root.add(mesh);
    return geo;
  }
  const beds=sheet('kitchen-garden-soil',soil,sc,si);
  groundAt.fields?.add(beds);
  sheet('kitchen-garden-greens',leaves,lc,li);
  guard?.registerObstacle({x,z,width:3.6,depth:3.4,yaw,kind:'vegetable-bed',blocksRoad:false,
    blocksFoliage:false,ref:{userData:{hasPhysicalWalls:true}}});
  return true;
}
