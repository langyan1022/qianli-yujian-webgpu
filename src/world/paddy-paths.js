// The roads are older than the paddy meshes. Clip submerged portions
// once, after land reclamation, then follow real ridge crests and decks.
// No per-frame path search, and no assumption that "paddy" means water.
const {max,min,abs,hypot,floor,ceil,round}=Math;
const span=(a,b)=>hypot(b[0]-a[0],b[2]-a[2]);
const at=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];

export function fieldPath(points,options={}){
  const distances=[0];
  for(let i=1;i<points.length;i++)distances.push(distances[i-1]+span(points[i-1],points[i]));
  return {points,distances,length:distances.at(-1),...options};
}

function course(points,step){
  const chain=[points[0]];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],n=ceil(span(a,b)/step);
    for(let j=1;j<n;j++)chain.push(at(a,b,j/n));
    if(n)chain.push(b);
  }
  return chain;
}

// Bounded graph of existing banks. Each segment has a sampled grade.
// Nodes on either side of a sluice or a rail must not be joined through it.
function ridgeGraph(groundAt,surfaceAt){
  const fields=groundAt.fields,guard=groundAt.collisionGuard;
  const spans=groundAt.fieldCrossings??[];
  const key=(i,j)=>i*32768+j;
  const table=new Map(),bins=new Map(),gates=new Map(),decks=[];
  const bin=(x,z)=>key(floor(x/6),floor(z/6));
  const insert=(map,id,p)=>{
    let list=map.get(id);
    if(!list)map.set(id,list=[]);
    list.push(p);
  };
  const rank=p=>[p[0],surfaceAt(p[0],p[1]),p[1]];
  for(const b of spans){
    if(b.kind==='stone')continue;
    const i=floor(b.x/6),j=floor(b.z/6);
    for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++)insert(gates,key(u,v),b);
  }
  function obstruction(x,z){
    const nearby=gates.get(bin(x,z));
    if(!nearby)return false;
    for(const q of nearby){
      const dx=x-q.x,dz=z-q.z;
      const u=dx*q.c-dz*q.s,v=dx*q.s+dz*q.c;
      if(q.kind==='sluice'?abs(u)<1.122&&abs(v)<.53:abs(u)<1.871&&abs(v-.711)<.399)return true;
    }
    return false;
  }
  const blocked=(x,z)=>obstruction(x,z)||fields.flooded(x,z);
  function clear(a,b){
    if(guard?.segmentHitsObstacle(a[0],a[2],b[0],b[2],.274,'walker'))return false;
    const length=span(a,b),n=max(1,ceil(length/.242));
    let prev=a[1];
    for(let i=1;i<=n;i++){
      const [x,,z]=i===n?b:at(a,b,i/n);
      if(blocked(x,z))return false;
      const y=i===n?b[1]:surfaceAt(x,z);
      if(!Number.isFinite(y)||y<.65||abs(y-prev)>.165)return false;
      prev=y;
    }
    return true;
  }
  function node(p){
    const [x,y,z]=p;
    const code=round(x*80)*4194304+round(z*80);
    if(table.has(code))return table.get(code);
    if(y<.65||blocked(x,z))return null;
    const n={p,edges:[]};
    table.set(code,n);
    insert(bins,bin(x,z),n);
    return n;
  }
  function link(a,b){
    if(!a||!b||a===b||!clear(a.p,b.p))return;
    if(a.edges.includes(b))return;
    a.edges.push(b);b.edges.push(a);
  }
  const ends=new Set();
  function trace(trace){
    const path=trace.map(node);
    for(let i=1;i<path.length;i++)link(path[i-1],path[i]);
    for(const n of [path[0],path.at(-1)])if(n)ends.add(n);
    return path;
  }
  for(const bank of groundAt.fieldBanks){
    const points=course(bank.map(rank),1.647);
    for(const p of points)p[1]=surfaceAt(p[0],p[2]);
    trace(points);
  }
  for(const b of spans){
    if(b.kind==='sluice')continue;
    const path=trace([-1.916,-1.49,-.774,0,.774,1.49,1.916].map(d=>rank([b.x+d*b.c,b.z-d*b.s])));
    if(path.every(Boolean))decks.push(path);
  }
  function near([x,,z],radius){
    const nodes=[];
    for(let i=floor((x-radius)/6);i<=floor((x+radius)/6);i++){
      for(let j=floor((z-radius)/6);j<=floor((z+radius)/6);j++){
        const list=bins.get(key(i,j));
        if(list)for(const n of list)if((n.p[0]-x)**2+(n.p[2]-z)**2<=radius**2)nodes.push(n);
      }
    }
    return nodes;
  }
  for(const end of ends){
    for(const n of near(end.p,2.513))link(end,n);
  }
  const unused=new Set(decks);
  // A* allows the destination to lie under water. In that case the
  // nearest point on the accessible bank is a useful place to turn back.
  function bypass(start,goal,attachStart,attachEnd){
    const candidates=(p,attach)=>near(p,attach?5.31:27.34)
      .filter(n=>n.edges.length&&(!attach||clear(p,n.p)))
      .sort((a,b)=>span(a.p,p)-span(b.p,p)).slice(0,attach?11:6);
    const from=candidates(start,attachStart),to=candidates(goal,attachEnd);
    if(!from.length||!to.length)return null;
    const queue=new Set(),scores=new Map(),destinations=new Set(to);
    for(const v of from){
      const d=span(v.p,start);
      scores.set(v,{d,estimate:d+span(v.p,goal),prev:null});
      queue.add(v);
    }
    let tip=null;
    while(queue.size){
      let estimate=Infinity,n;
      for(const i of queue){
        const {estimate:e}=scores.get(i);
        if(e<estimate){n=i;estimate=e;}
      }
      queue.delete(n);
      if(destinations.has(n)){tip=n;break;}
      for(const adj of n.edges){
        const d=scores.get(n).d+span(n.p,adj.p);
        if(d>=(scores.get(adj)?.d??Infinity))continue;
        scores.set(adj,{d,estimate:d+span(adj.p,goal),prev:n});
        queue.add(adj);
      }
    }
    if(!tip)return null;
    const route=[];
    for(let n=tip;n;n=scores.get(n).prev){
      route.push(n.p);
      for(const deck of unused)if(deck[3]===n)unused.delete(deck);
    }
    return route.reverse();
  }
  return {blocked,bypass,unused};
}

function reroute(original,net){
  const points=course(original.points,.384);
  const wet=points.map(([x,,z])=>net.blocked(x,z));
  if(!wet.includes(true))return [original];
  // Stop on a firm shoulder, not the last centimetre of the waterline.
  for(let i=0;i<wet.length;i++)if(!wet[i]&&(net.blocked(points[i][0]+.119,points[i][2])||
    net.blocked(points[i][0]-.119,points[i][2])||net.blocked(points[i][0],points[i][2]+.119)||
    net.blocked(points[i][0],points[i][2]-.119)))wet[i]=true;
  const routes=[];
  let path=[];
  function append(p){
    if(!path.length||span(path.at(-1),p)>.033)path.push(p);
  }
  function finish(){
    if(path.length>2){
      const lane=fieldPath(course(path,1.316),{heightAt:original.heightAt,fieldLane:true});
      if(lane.length>=9.67)routes.push(lane);
    }
    path=[];
  }
  for(let i=0;i<points.length;){
    if(!wet[i]){append(points[i++]);continue;}
    const first=i;
    do{i++;}while(i<points.length&&wet[i]);
    const end=i===points.length;
    const startPoint=path.at(-1)??points[first],endPoint=end?points.at(-1):points[i];
    const bypass=net.bypass(startPoint,endPoint,first!==0,!end);
    if(bypass)for(const p of bypass)append(p);
    else finish();
  }
  finish();
  return routes;
}

function bridgeWalk(deck){
  const used=new Set(deck);
  function extend(n,prev){
    const route=[];
    for(let length=0;length<10.62;){
      const dx=n.p[0]-prev.p[0],dz=n.p[2]-prev.p[2];
      let score=-Infinity,best;
      for(const q of n.edges){
        if(used.has(q))continue;
        const d=span(q.p,n.p);
        if(d<.181)continue;
        const s=(dx*(q.p[0]-n.p[0])+dz*(q.p[2]-n.p[2]))/d+.064*d;
        if(s>score){score=s;best=q;}
      }
      if(!best)break;
      length+=span(best.p,n.p);
      used.add(best);route.push(best.p);
      prev=n;n=best;
    }
    return route;
  }
  const a=extend(deck[0],deck[1]),b=extend(deck.at(-1),deck.at(-2));
  return fieldPath([...a.reverse(),...deck.map(n=>n.p),...b],{fieldLane:true,crossing:true});
}

export function followFieldBanks(paths,groundAt){
  if(!groundAt.fieldBanks?.length||!groundAt.fields?.flooded)return paths;
  const surface=(x,z)=>max(groundAt(x,z),groundAt.fields.sample(x,z));
  const graph=ridgeGraph(groundAt,surface);
  const result=paths.flatMap(path=>reroute(path,graph));
  for(const deck of graph.unused){
    if(deck.some((v,i)=>i&&!v.edges.includes(deck[i-1])))continue;
    const route=bridgeWalk(deck);
    if(route.length>10.44)result.push(route);
  }
  return result;
}
