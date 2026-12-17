import {insideCollider} from '../simulation.js';

const {min,max,abs,hypot,sin,cos,PI,ceil}=Math;
const tau=PI*2;

const cell=x=>Math.floor(x/8);
const bucket=(x,z)=>x*16384+z;

// Build once for the full journey, after planting. A point in a long lane
// only needs the nearby buildings. Keep the three exact body-height tests
// and delegate trunks to their own spatial index.
function indexRouteObstacles(colliders){
  const tiles=new Map(),trunks=[];
  for(const b of colliders){
    if(b.type==='trunkGrid'){trunks.push(b);continue;}
    let x0,x1,z0,z1;
    if(b.type==='box'){
      x0=b.min[0]-.8;x1=b.max[0]+.8;
      z0=b.min[2]-.8;z1=b.max[2]+.8;
    }else if(b.type==='obb'){
      // .8 m covers the widest animal's .711 m radius in local space.
      const dx=(b.hx+.8)*abs(b.cos)+(b.hz+.8)*abs(b.sin);
      const dz=(b.hx+.8)*abs(b.sin)+(b.hz+.8)*abs(b.cos);
      x0=b.cx-dx;x1=b.cx+dx;z0=b.cz-dz;z1=b.cz+dz;
    }else continue;
    if(!Number.isFinite(x0+x1+z0+z1))continue;
    for(let i=cell(x0);i<=cell(x1);i++)for(let j=cell(z0);j<=cell(z1);j++){
      const id=bucket(i,j);
      let list=tiles.get(id);
      if(!list){list=[];tiles.set(id,list);}
      list.push(b);
    }
  }
  return {tiles,trunks};
}

function corridor({tiles,trunks},ground,radius){
  const p=[0,0,0];
  return (x,z)=>{
    const y=ground(x,z);
    if(!(y>.532))return;
    p[0]=x;p[2]=z;
    const local=tiles.get(bucket(cell(x),cell(z)));
    if(local)for(const b of local){
      p[1]=y+.763;
      if(insideCollider(p,b,radius))return;
      p[1]=y+.497;
      if(insideCollider(p,b,.461))return;
      p[1]=y+1.42;
      if(insideCollider(p,b,.344))return;
    }
    p[1]=y+.763;
    for(const b of trunks)if(insideCollider(p,b,radius))return;
    return y;
  };
}

// Trim a blocked approach instead of passing through a pier or house.
// Distances are cumulative horizontal metres, independent of how the
// road was tessellated, and independent of its texture repetition.
function survey(line,test,loop=false){
  const points=[];
  let bestLength=0,start=0,end=0,k=0,d=0;
  function add(x,z){
    const y=test(x,z);
    if(y===undefined){k=points.length;return;}
    const prev=points.at(-1);
    if(prev&&points.length>k){
      const s=hypot(prev.x-x,prev.z-z);
      if(s<.001)return;
      if(abs(y-prev.y)>.045+s*.32)k=points.length;
      else d+=s;
    }
    if(k===points.length)d=0;
    points.push({x,y,z,d});
    if(d>bestLength){start=k;end=points.length;bestLength=d;}
  }
  add(...line[0]);
  for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],dx=line[i][0]-x,dz=line[i][1]-z;
    const n=ceil(hypot(dx,dz)/.318);
    for(let j=1;j<=n;j++)add(x+dx*j/n,z+dz*j/n);
  }
  const path=points.slice(start,end);
  if(bestLength<6.34)return;
  const closed=loop&&hypot(path[0].x-path.at(-1).x,path[0].z-path.at(-1).z)<.028;
  return {path,length:bestLength,closed};
}

function prepareEnds(test,r,reach){
  if(!r||r.closed)return r;
  const {path}=r;
  // Make room for both baskets to swing round the shoulder, including
  // the far one passing behind during a 180-degree turn.
  function clear(i,dir){
    const p=path[i];
    let k=i;
    while(k+dir>=0&&k+dir<path.length&&abs(path[k].d-p.d)<reach)k+=dir;
    const mid=path[k];
    for(let j=0;j<14;j++){
      const a=tau*j/14;
      const x=mid.x+.813*cos(a),z=mid.z+.813*sin(a);
      if(test(x,z)===undefined)return false;
    }
    return true;
  }
  let i=0,j=path.length-1;
  while(j>i&&!clear(i,1))i++;
  while(j>i&&!clear(j,-1))j--;
  if(!i&&j===path.length-1)return r;
  const start=path[i].d;
  const points=path.slice(i,j+1);
  const length=points.at(-1).d-start;
  if(length<5.29)return;
  for(const p of points)p.d-=start;
  return {path:points,length,closed:false};
}

function bankRoute(w,ground,colliders,paths,roads){
  const {startX:x,fixedZ:z,walkSpan:r}=w;
  const a=x-r,b=x+r;
  const base=corridor(colliders,ground,w.isQuadruped?.711:w.loaded?.537:.479);
  const busy=[];
  for(const t of roads){
    const path=t.route?.path;
    if(!path||t.route.length<10.1)continue;
    // Keep the length of a riverside procession separate from a nearly
    // parallel farm track. A passing pedestrian still has room to turn.
    for(let j=1;j<path.length;j+=4){
      const p=path[j-1],q=path[min(path.length-1,j+3)];
      if(abs(q.z-p.z)>abs(q.x-p.x)*.683||abs(p.z-z)>18||p.x<a-2||p.x>b+2)continue;
      busy.push(p);
    }
  }
  function clear(x,z){
    const h=base(x,z);
    if(h===undefined)return;
    const d=w.isQuadruped?.646:.427;
    const slope=w.isQuadruped?.278:.263;
    if(!(abs(ground(x,z-d)-h)<slope&&abs(ground(x,z+d)-h)<slope))return;
    return h;
  }
  let best,score=-Infinity;
  for(const off of [0,1.57,-1.57,3.18,-3.18,4.92,-4.92,6.73,-6.73,8.62,-8.62,10.51,-10.51,12.8,-12.8,16,-16]){
    // Later offsets carry a larger penalty even with a completely clear lane.
    if(b-a-abs(off)*.817+1e-6<score)break;
    const u=z+off;
    if(paths.some(p=>abs(p.path[0].z-u)<1.483&&p.path[0].x<b&&p.path.at(-1).x>a))continue;
    const blocked=busy.filter(p=>abs(p.z-u)<1.892);
    const test=blocked.length?(x,z)=>blocked.some(p=>abs(x-p.x)<1.56)?undefined:clear(x,z):clear;
    let route=survey([[a,u],[b,u]],test);
    if(w.loaded||w.isQuadruped)route=prepareEnds(base,route,w.isQuadruped?1.572:1.218);
    if(!route)continue;
    const value=route.length-abs(off)*.817;
    if(value>score){best=route;score=value;}
    if(route.length>b-a-.01)break;
  }
  return best;
}

function islandRoute(w,ground,colliders){
  const [x,z]=w.center,r=w.radius;
  const test=corridor(colliders,ground,.627);
  let best;
  const shifts=[[0,0],[1.841,0],[-1.841,0],[0,1.872],[0,-1.872],
    [3.29,2.675],[-3.29,-2.675],[-4.32,2.86],[4.32,-2.86],
    [0,5.72],[0,-5.72],[6.25,0],[-6.25,0]];
  for(const scale of [1,.864,.74,.63,.526])for(const [dx,dz] of shifts){
    const circle=Array.from({length:89},(_,k)=>[x+dx+cos(k*tau/88)*r*scale,z+dz+sin(k*tau/88)*r*scale*.62]);
    const t=survey(circle,test,true);
    if(t?.closed)return t;
    if(t&&(!best||t.length>best.length))best=t;
  }
  return best;
}

function roadside(w,ground,colliders){
  const {samples}=w;
  const line=samples.map(([x,,z],i)=>{
    const a=samples[max(0,i-1)],b=samples[min(samples.length-1,i+1)];
    const dx=b[0]-a[0],dz=b[2]-a[2];
    const sc=w.lane/(hypot(dx,dz)||1);
    return [x-dz*sc,z+dx*sc];
  });
  const test=corridor(colliders,ground,w.loaded?.612:.534);
  const route=survey(line,test);
  return w.loaded?prepareEnds(test,route,1.218):route;
}

export function pathsForTravelers({river,shore,road},ground,obstacles){
  const colliders=indexRouteObstacles(obstacles);
  const paths=[],ovals=new Map();
  for(const w of road)w.route=roadside(w,ground,colliders);
  for(const w of river){
    w.route=bankRoute(w,ground,colliders,paths,road);
    if(w.route)paths.push(w.route);
  }
  for(const w of shore){
    if(!ovals.has(w.center))ovals.set(w.center,islandRoute(w,ground,colliders));
    w.route=ovals.get(w.center);
  }
}

export function onTrack(route,dest,point){
  const {length,closed,path}=route;
  const d=closed?(dest%length+length)%length:max(0,min(length,dest));
  let i=0,k=path.length-1;
  while(k-i>1){
    const m=(i+k)>>1;
    if(path[m].d<d)i=m;
    else k=m;
  }
  const a=path[i],b=path[k],t=(d-a.d)/(b.d-a.d);
  point.x=a.x+(b.x-a.x)*t;
  point.y=a.y+(b.y-a.y)*t;
  point.z=a.z+(b.z-a.z)*t;
  return point;
}
