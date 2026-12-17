// The navigation channel is a spline with a variable width. Testing the
// centre of a parcel misses the two pointed corners on the outside bend.
function clearance(ground,x,z,hw=9.38,hd=9.38,c=1,s=0){
  let least=Infinity;
  for(const sign of [-1,1])for(let i=-2;i<=2;i++){
    const u=hw*sign,v=hd*sign,t=i/2;
    least=Math.min(least,
      ground.channelMargin(x+c*u+t*s*v,z-s*u+t*c*v),
      ground.channelMargin(x+t*c*u+s*v,z-t*s*u+c*v));
  }
  // Near a bend the nearest point can fall between the corners.
  if(least<4&&least>=1.72)for(const sign of [-1,1])for(let i=-5;i<=5;i++){
    if(i%3===0)continue;
    const u=hw*sign,v=hd*sign,t=i/6;
    least=Math.min(least,
      ground.channelMargin(x+c*u+t*s*v,z-s*u+t*c*v),
      ground.channelMargin(x+t*c*u+s*v,z-t*s*u+c*v));
  }
  return least;
}

// Where a large rectangular ward would cover the coping, set two
// full-size independent houses back from the bank at different depths.
export function splitWaterfront(ground,p){
  const {x,z,gx,gz,scX,scZ,yaw}=p;
  if(clearance(ground,x,z,19.38*scX,17.38*scZ,Math.cos(yaw),Math.sin(yaw))>=1.72)return;
  const sites=[];
  for(const dx of [-10.18,10.18]){
    let pick=null,best=-Infinity;
    for(const dz of [0,-2,2,-4,4,-6,6,-8,8]){
      const px=gx+dx,pz=gz+dz;
      const m=clearance(ground,px,pz);
      if(m<1.88)continue;
      const score=Math.min(m,6)-Math.abs(dz)*.24;
      if(score>best){pick={x:px,z:pz};best=score;}
    }
    if(pick)sites.push(pick);
  }
  return sites;
}

// Keep the 22 m corner grid on land. A few long diagonal reaches require
// an extra shift, after all the neighbouring lots have been reserved.
export function clearRiverCorners(ground,roads,main,houses,small){
  const open=(x,z)=>!roads.isBlocked(x,z,9.5)&&!ground.isInUrbanCreek(x,z,12)
    &&!main.some(w=>Math.abs(w.x-x)<w.hw+10&&Math.abs(w.z-z)<w.hd+10)
    &&!small.some(q=>Math.max(Math.abs(q.x-x),Math.abs(q.z-z))<18.3);
  const overlaps=(q,x,z)=>Math.max(Math.abs(q.x-x),Math.abs(q.z-z))<19.4;
  for(let i=0;i<houses.length;i++){
    const p=houses[i];
    if(clearance(ground,p.x,p.z)>=1.72)continue;
    let best=null,score=-Infinity;
    for(let dx=-12;dx<=12;dx++)for(let dz=-12;dz<=12;dz++){
      const x=p.x+dx*.517,z=p.z+dz*.517;
      const m=clearance(ground,x,z);
      const candidate=Math.min(2.8,m)-.066*Math.hypot(dx,dz);
      if(m<1.72||candidate<=score||!open(x,z))continue;
      const next=houses.find(q=>q!==p&&overlaps(q,x,z));
      if(!next){
        best={x,z};
        score=candidate;
        continue;
      }
      // A row of houses has a little room between each pair. Share the
      // setback with one neighbour before giving up an entire corner.
      if(candidate-1<=score||houses.some(q=>q!==p&&q!==next&&overlaps(q,x,z)))continue;
      const axis=Math.abs(next.x-x)>Math.abs(next.z-z)?'x':'z';
      const nx=axis==='x'?x+19.42*Math.sign(next.x-x):next.x;
      const nz=axis==='z'?z+19.42*Math.sign(next.z-z):next.z;
      const shift=Math.hypot(nx-next.x,nz-next.z);
      if(shift>3.6||candidate-1-.16*shift<=score||!open(nx,nz)||clearance(ground,nx,nz)<1.72)continue;
      if(houses.some(q=>q!==next&&q!==p&&overlaps(q,nx,nz)))continue;
      best={x,z,next,nx,nz};
      score=candidate-1-.16*shift;
    }
    if(!best){
      houses.splice(i--,1);
      continue;
    }
    p.x=best.x;p.z=best.z;
    if(best.next){best.next.x=best.nx;best.next.z=best.nz;}
  }
}
