// A local point (u, v) on the wharf. +v runs uphill, towards the mainland.
// Plans are also used by walking, moorings and moving villagers.
export const wharf={deck:1.329,front:2.042,back:-2.367,pitch:10.44,porch:8.39,
  access:3.32,stair:2.24,tread:.354,steps:5,landing:.494};

export function quayPoint(p,u,v){
  return {x:p.x+p.c*u+p.s*v,z:p.z-p.s*u+p.c*v};
}

export function onWharf(p,x,z){
  return {u:(x-p.x)*p.c-(z-p.z)*p.s,v:(x-p.x)*p.s+(z-p.z)*p.c};
}

export function wharfHeight(p,v){
  const {deck,front}=wharf;
  return deck+(p.endY-deck)*Math.max(0,Math.min(1,(v-front)/(p.end-front)));
}

export function tideStep(v){
  const {deck,front,landing,tread,steps}=wharf;
  const i=Math.max(0,Math.min(steps,Math.ceil((v-front)/tread)));
  return deck+(landing-deck)*i/steps;
}

// Check the full footprint. At high bends a safe centre line is no
// indication that both outermost cottages will still be over water.
function clearWater(p,height){
  for(let k=0;k<=p.houses*3;k++){
    const u=p.half*(2*k/(p.houses*3)-1);
    for(const v of [2.5,-3.5,-9,-13.6]){
      const {x,z}=quayPoint(p,u,v);
      if(height(x,z)>-.21)return false;
    }
  }
  return true;
}

// Stones, other ferries and walls can all run amongst the reeds. Reject
// overlaps in wharf coordinates, including the berth beside the low steps.
function spaceFor(p,nearby){
  for(const o of nearby){
    const {u,v}=onWharf(p,o.x,o.z);
    const dx=Math.abs(u)-o.r,dz=Math.abs(v+4)-o.r;
    if(dx<p.half+1.33&&dz<11.8||dx<3.5&&v>0&&v-o.r<p.end+4.5)return false;
  }
  return true;
}

function roomRow(p){
  const key=Math.abs(Math.round(p.seed*13));
  return Array.from({length:p.houses},(_,i)=>{
    const design=(i+key)%6;
    return {u:(i-(p.houses-1)*.5)*wharf.pitch,
      v:-7.936-((key+3*i)%5)*.372,design};
  });
}

function forward(p,u,v,terrain){
  const a=quayPoint(p,u,v);
  return terrain(a.x,a.z);
}

// Locate the last part of the beach on foot, then project the village
// out into the river. A point in deep water can be 40 m from the beach.
export function fishingPlan(shore,houses,seed,terrain,sites=[],colliders=[],boats=[],landmarks=[]){
  const half=wharf.pitch*houses/2;
  const base={...shore,s:Math.cos(shore.direction),c:Math.sin(shore.direction)};
  const nearby=[];
  const local=(x,z)=>Math.abs(x-shore.x)<158&&Math.abs(z-shore.z)<158;
  for(const b of colliders){
    if(!b.min||!b.max||b.max[1]<.34||b.min[1]>6)continue;
    const x=(b.min[0]+b.max[0])*.5,z=(b.min[2]+b.max[2])*.5;
    if(!local(x,z))continue;
    const r=Math.hypot(x-b.min[0],z-b.min[2]);
    if(r<54)nearby.push({x,z,r});
  }
  for(const {position:{x,z}} of boats)if(local(x,z))nearby.push({x,z,r:4.5});
  for(const {x,z,kind} of landmarks){
    if((kind==='ferry'||kind==='weir')&&local(x,z))nearby.push({x,z,r:5.4});
  }
  const guard=terrain.collisionGuard;
  const reach=shore.distance;
  for(let q=0;q<=36;q++){
    const across=Math.ceil(q/2)*(q%2?5:-5);
    let v=reach-21;
    for(;v<reach+29;v+=1.5)if(forward(base,across,v,terrain)>=.794)break;
    if(v>=reach+29||v===reach-21)continue;
    for(let step=.75;step>.017;step*=.5){
      if(forward(base,across,v-step,terrain)>=.794)v-=step;
    }
    const bank=quayPoint(base,across,v),y=terrain(bank.x,bank.z);
    // Orient the ramp normal to the contours near its upper lip.
    const dx=terrain(bank.x+1.45,bank.z)-terrain(bank.x-1.45,bank.z);
    const dz=terrain(bank.x,bank.z+1.45)-terrain(bank.x,bank.z-1.45);
    const yaw=Math.atan2(dx,dz),s=Math.sin(yaw),c=Math.cos(yaw);
    const frame={...bank,c,s};
    const edge=Math.max(forward(frame,1.66,0,terrain),forward(frame,-1.66,0,terrain),y);
    if(edge>y+.123||forward(frame,0,3,terrain)<.712)continue;
    if(guard?.pointInObstacle(bank.x,bank.z,3.3,'all'))continue;
    for(const end of houses>2?[18.25,21.5,24.5]:[14,16.72,20.5]){
      const p={...quayPoint(frame,0,-end),s,c,yaw,end,endY:Math.ceil((edge+.044)*40)/40,half,houses,seed};
      if(sites.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<a.half+half+10))continue;
      if(!spaceFor(p,nearby)||!clearWater(p,terrain))continue;
      if(guard?.obbOverlapsObstacle(p.x,p.z,half+1,13,yaw,.84,'all'))continue;
      if(forward(p,0,end-3,terrain)>p.endY-.084)continue;
      p.rooms=roomRow(p);
      p.berth=half-4.401;
      if([-3,0,3].some(offset=>forward(p,p.berth+offset,6.687,terrain)>-.19))continue;
      return p;
    }
  }
}

// Reserve the approach now, before clearings, willows and ferry lines are
// chosen. Individual wall, post and rail contacts are installed with the mesh.
export function fishingSites(height,colliders,boats){
  const sites=[];
  function add(shore,houses,seed,landmarks){
    const p=fishingPlan(shore,houses,seed,height,sites,colliders,boats,landmarks);
    if(!p)return;
    const ref={userData:{hasPhysicalWalls:true}};
    const reserve=(u,v,width,depth)=>height.collisionGuard?.registerObstacle({
      ...quayPoint(p,u,v),width,depth,yaw:p.yaw,kind:'water-village',ref,
    });
    reserve(0,-5.36,p.half*2,16.45);
    reserve(0,(p.end+4)*.5,5.5,p.end+4);
    reserve(p.berth,5,9.26,6.15);
    sites.push(p);
    return p;
  }
  function occupied(x,z,r){
    return sites.some(p=>{
      if(Math.abs(x-p.x)>p.half+33+r||Math.abs(z-p.z)>p.half+33+r)return false;
      const {u,v}=onWharf(p,x,z);
      return Math.abs(u)<p.half+r&&v>-14-r&&v<8+r||
        Math.abs(u)<1.74+r&&v>0&&v<p.end+r;
    });
  }
  height.nearFishingWharf=occupied;
  return {sites,add,occupied};
}
