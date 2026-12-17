// Treat both shoulders of the same road as one approach. A pair of
// porters coming from opposite directions can clear the crossing together.
// People on the other road wait outside the sweep of both baskets.
function approaches(lanes){
  const bounds=lanes.map(w=>{
    const {path}=w.route;
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
    for(const {x,z} of path){
      x0=Math.min(x0,x);x1=Math.max(x1,x);
      z0=Math.min(z0,z);z1=Math.max(z1,z);
    }
    return {w,path,x0,x1,z0,z1};
  });
  const crossings=[];
  for(let i=0;i<bounds.length;i++)for(let j=0;j<i;j++){
    const a=bounds[i],b=bounds[j];
    if(a.w.samples===b.w.samples||a.x1+1<b.x0||a.x0-1>b.x1||a.z1+1<b.z0||a.z0-1>b.z1)continue;
    let start=Infinity,end=-Infinity,lo=Infinity,hi=-Infinity;
    for(let l=0;l<a.path.length;l+=2){
      const p=a.path[l];
      if(p.x+1<b.x0||p.x-1>b.x1||p.z+1<b.z0||p.z-1>b.z1)continue;
      for(let k=0;k<b.path.length;k+=2){
        const q=b.path[k];
        if((p.x-q.x)**2+(p.z-q.z)**2>1.006||Math.abs(p.y-q.y)>1)continue;
        start=Math.min(start,p.d);end=Math.max(end,p.d);
        lo=Math.min(lo,q.d);hi=Math.max(hi,q.d);
      }
    }
    if(end===-Infinity)continue;
    let junction=crossings.find(t=>t.a===a.w.samples&&t.b===b.w.samples);
    if(!junction){
      junction={a:a.w.samples,b:b.w.samples,sides:[[],[]],owner:-1};
      crossings.push(junction);
    }
    reserve(junction.sides[0],a.w,start,end);
    reserve(junction.sides[1],b.w,lo,hi);
  }
  return crossings;
}

function reserve(side,w,start,end){
  const margin=w.loaded?1.126:.72;
  const q=side.find(t=>t.w===w);
  const lo=start-margin,hi=end+margin;
  if(!q)side.push({w,lo,hi});
  else{
    q.lo=Math.min(lo,q.lo);
    q.hi=Math.max(hi,q.hi);
  }
}

function approach(side){
  let distance=Infinity;
  for(const p of side){
    const {w,lo,hi}=p;
    if(w.distance>=lo-.008&&w.distance<=hi+.008)distance=-1;
    p.gap=w.dir>0?lo-w.distance:w.distance-hi;
    if(p.gap>0)distance=Math.min(distance,p.gap/w.speed);
  }
  return distance;
}

export function rightOfWay(travelers){
  const lanes=travelers.filter(w=>w.route);
  const crossings=approaches(lanes);
  return ()=>{
    for(const w of lanes)w.limit=Infinity;
    for(const c of crossings){
      const a=approach(c.sides[0]),b=approach(c.sides[1]);
      if(a>2.8&&b>2.8){c.owner=-1;continue;}
      if(c.owner<0||c.owner===0&&a>.682||c.owner===1&&b>.682)c.owner=a<=b?0:1;
      for(const {w,gap} of c.sides[1-c.owner]){
        if(gap>0)w.limit=Math.min(w.limit,Math.max(0,gap-.218));
      }
    }
  };
}
