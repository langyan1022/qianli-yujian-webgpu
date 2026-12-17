// Working space is measured from the actual raised beds, steps and gate.
// The street planner treats a fenced parcel as closed to through traffic.
// Only this household can use its interior, still testing walls and props.
function insideCourt(x,z,outline) {
  let inside=false;
  for(let i=0,j=outline.length-1;i<outline.length;j=i++) {
    const [u,v]=outline[i], [a,b]=outline[j];
    if ((v>z)!==(b>z) && x<u+(a-u)*(z-v)/(b-v)) inside=!inside;
    const dx=a-u,dz=b-v;
    const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1)));
    if ((x-u-dx*t)**2+(z-v-dz*t)**2<.46**2)return false;
  }
  return inside;
}

function nearGateLeaf(u,v,gate) {
  if (!gate.leaves || v<gate.z-1.79) return false;
  for (const {x,z,angle,width} of gate.leaves) {
    const dx=u-x,dz=v-z,c=Math.cos(angle),s=Math.sin(angle);
    const along=dx*c-dz*s;
    const gap=along-Math.max(0,Math.min(width,along));
    if (gap*gap + (dx*s+dz*c)**2 < .435**2) return true;
  }
  return false;
}

export function yardChores(buildings, groundAt, clear) {
  const chores=[],guard=groundAt.collisionGuard;
  let seed=3807619;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for (const h of buildings) {
    const d=h.metrics?.design, gate=d?.gate;
    if (!gate || !h.courtyardFootprint?.length) continue;
    const {x,z}=h.group.position, yaw=h.group.rotation.y;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const r=rand(), rows=d.rows;
    const weed=rows?.length>=2 && r<.57;
    if (r>(rows?.length ? .71 : .64))continue;
    // Keep the main approach free. For a smaller plot sweep the paving
    // from the side. On a full plot pick at both ends of the beds.
    const u=weed?rows[0][0]+rows[0][4]*.83+.43:(gate.x>0?-.96:.96);
    const near=weed?rows[0][2]:gate.threshold+.38;
    const far=weed?rows.at(-1)[2]:Math.min(near+2.28,gate.z-.84);
    if (Math.abs(u)<.78 || far-near<.13)continue;
    const count=Math.max(2,Math.ceil((far-near)/.28));
    const points=[], distances=[];
    for(let i=0;i<=count;i++) {
      const offset=(far-near)*i/count, v=near+offset;
      const px=x+c*u+s*v, pz=z-s*u+c*v, py=groundAt(px,pz);
      if (!(py>.68) || !insideCourt(px,pz,h.courtyardFootprint) || nearGateLeaf(u,v,gate)
          || !clear(px,py,pz) || guard?.pointInObstacle(px,pz,.39,'buildingOnly')
          || guard?.pointNearRoad(px,pz,.52) || groundAt.isInPaddy?.(px,pz,.25))break;
      const prev=points.at(-1);
      if (prev && (Math.abs(prev[1]-py)>.125 ||
          guard?.segmentHitsObstacle(prev[0],prev[2],px,pz,.36,'buildingOnly')))break;
      points.push([px,py,pz]); distances.push(offset);
    }
    if (points.length<2) continue;
    chores.push({
      points, distances, length:distances.at(-1), turn:yaw+(weed||u>0?-1:1)*Math.PI*.5,
      purpose:weed?'tend-garden':'sweep-yard', twine:weed && rows.length===3,
      phase:rand(), speed:.54+rand()*.23, pause:(weed?5.1:2.1)+rand()*3.45,
      opens:5.12+rand()*2.39, closes:17.45+rand()*2.86,
    });
  }
  return chores;
}
