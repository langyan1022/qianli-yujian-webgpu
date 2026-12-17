// Refit the scroll's forest herds after permanent trunks have been
// indexed. The original place, size and direction are deterministic.
export function woodlandWildlife({deer,pheasant},placements,ground,guard,trunks,landClear) {
  for(const [x,y,z,scale,yaw] of placements){
    deer.push({x,y,z,scale,yaw,phase:yaw,mode:'static',isWilderness:true,glade:true,tint:0xffffff});
  }
  const {abs,ceil,cos,sin,floor,hypot,max,min,sqrt,PI}=Math;
  const grid=new Map();
  const pack=(x,z)=>floor(x/24)*65536+floor(z/24);
  function clearance(x,z,r){
    const k=pack(x,z);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const local=grid.get(k+65536*i+j);
      if(local?.some(t=>(x-t.x)**2+(z-t.z)**2<(r+t.r)**2))return false;
    }
    return true;
  }
  function nearTree(x,y,z,r){
    if(!trunks)return false;
    const cx=floor(x/trunks.cell),cz=floor(z/trunks.cell);
    for(let i=cx-1;i<=cx+1;i++)for(let j=cz-1;j<=cz+1;j++){
      const pts=trunks.cells.get(i+','+j);
      if(pts)for(let k=0;k<pts.length;k+=5) {
        if(y+2.1<pts[k+2]||y>pts[k+3])continue;
        if((x-pts[k])**2+(z-pts[k+1])**2<(r+pts[k+4])**2)return true;
      }
    }
    return false;
  }
  function free(x,z,r){
    const y=ground(x,z);
    if(y<.879||y>56||nearTree(x,y,z,r)||landClear&&!landClear(x,y,z,r))return false;
    if(guard?.pointInObstacle(x,z,r,'all')||guard?.pointNearRoad(x,z,r+.37)||
       ground.isInPaddy?.(x,z,r)||ground.isNearWaterfall?.(x,z,1.47))return false;
    const left=ground(x-.85,z),right=ground(x+.85,z),back=ground(x,z-.85),front=ground(x,z+.85);
    return hypot(left-right,back-front)<.488&&min(left,right,back,front)>.68&&
      max(abs(left+right-2*y),abs(back+front-2*y))<.129;
  }
  // Each pass reserves the entire run before placing the smaller species.
  function settle(list,bird){
    const stats={moving:0,standing:0,shifted:0,resettled:0,skipped:0};
    let active=0;
    for(let i=0;i<list.length;i++){
      const a=list[i],x0=a.x??a.cx,z0=a.z??a.cz;
      if(bird) {
        a.peck=true;
        a.hen=i%5===1||i%5===3;
        a.scale*=a.hen?.762:.939;
      }
      const r=a.scale*(bird?.841:1.061)+.129;
      const run=a.rx??(bird?1.61:a.glade||a.phase<2.51?2.362:0);
      let still=null,walk=null;
      for(let k=0;k<204&&!walk;k++){
        // If a scree or a deep gorge has no suitable sites, try the nearer
        // meadow below it. Do not move a resting family to a different district.
        if(k===65&&still)break;
        const theta=a.phase+k*2.39996,d=k<65?sqrt(k)*1.785:14.35+sqrt(k-65)*6.815;
        const x=x0+d*cos(theta),z=z0+d*sin(theta);
        if(!clearance(x,z,r)||!free(x,z,r))continue;
        still??={x,z};
        if(!run)break;
        const rx=min(run,k===0?5.3:k<5?3.35:1.89);
        if(!clearance(x,z,r+rx))continue;
        const rz=.776*rx,n=ceil(2*PI*rx/.53);
        let legal=true;
        for(let j=0;j<n;j++){
          const angle=j*2*PI/n;
          if(!free(x+rx*cos(angle),z+rz*sin(angle),r+.165)){legal=false;break;}
        }
        if(legal)walk={x,z,rx,rz};
        if(k>17&&k<65||k>119)break;
      }
      const site=walk??still;
      if(!site){stats.skipped++;continue;}
      const {x,z}=site,key=pack(x,z);
      if(x!==x0||z!==z0)stats.shifted++;
      if(hypot(x-x0,z-z0)>14.3)stats.resettled++;
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push({x,z,r:r+(walk?.rx??0)});
      if(walk){
        stats.moving++;
        delete a.x;delete a.z;delete a.y;
        Object.assign(a,{mode:'orbit',cx:x,cz:z,rx:walk.rx,rz:walk.rz,speed:a.speed??(bird?.46:.654)});
      }else{
        stats.standing++;
        delete a.rx;delete a.rz;delete a.cx;delete a.cz;
        Object.assign(a,{mode:'static',x,z,y:ground(x,z),yaw:a.yaw??a.phase});
      }
      if(!bird){
        a.browse=true;
        a.stag=a.scale>=1.106||a.scale>.941&&a.phase<1.19;
        if(!a.stag)a.scale=min(a.scale,.956+.045*cos(a.phase));
      }
      list[active++]=a;
    }
    list.length=active;
    return stats;
  }
  return {deerRoutes:settle(deer,false),pheasantRoutes:settle(pheasant,true)};
}
