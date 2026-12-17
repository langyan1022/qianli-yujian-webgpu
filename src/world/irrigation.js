const {min,max,hypot,sin,cos,abs,PI,ceil}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>hypot(b[0]-a[0],b[1]-a[1]);
const limiter=x=>min(1,max(0,x));

// Reserve the right of way before planting. The two banks and the water
// use the same bend even after a corner has been moved. At an intersection
// solve for the offset of both edges, including skew quadrilaterals.
export function paddyLanes(grid,row,branches,seed){
  const columns=grid[0].length-1,rows=grid.length-1;
  const addresses=new Map();
  for(let r=0;r<=rows;r++)for(let c=0;c<=columns;c++)addresses.set(grid[r][c],{r,c});
  const normal=(a,b)=>{
    const length=dist(a,b)||1;
    return [(a[1]-b[1])/length,(b[0]-a[0])/length];
  };
  const bisect=(a,b)=>{
    const scale=1/max(.65,1+a[0]*b[0]+a[1]*b[1]);
    return [(a[0]+b[0])*scale,(a[1]+b[1])*scale];
  };
  function corner(r,c,dr,dc){
    const p=grid[r][c],j=branches.includes(c),m=r===row;
    if(!j&&!m)return p;
    const i=grid[r+dr][c],k=grid[r][c+dc];
    const a=min(1.863,.32*dist(i,p))*dr;
    const b=-min(1.582,.32*dist(k,p))*dc;
    const nx=t=>t<0?normal(grid[r][c-1],p):normal(p,grid[r][c+1]);
    const nz=t=>t<0?normal(grid[r-1][c],p):normal(p,grid[r+1][c]);
    let dx,dz;
    if(j&&m){
      const u=nx(dc),v=nz(dr);
      const det=u[0]*v[1]-v[0]*u[1];
      const scale=1/max(det,.487);
      dx=(v[1]*a-u[1]*b)*scale;
      dz=(u[0]*b-v[0]*a)*scale;
    }else{
      const vec=m?(c&&c<columns?bisect(nx(-1),nx(1)):nx(dc)):
        (r&&r<rows?bisect(nz(-1),nz(1)):nz(dr));
      dx=vec[0]*(m?a:b);
      dz=vec[1]*(m?a:b);
    }
    const q=[p[0]+dx,p[1]+dz];
    addresses.set(q,{r,c});
    return q;
  }
  function edge(p,q,t){
    const a=addresses.get(p),b=addresses.get(q);
    const horizontal=a.r===row&&b.r===row;
    if(!horizontal&&!(a.c===b.c&&branches.includes(a.c)))return null;
    const i=grid[a.r][a.c],k=grid[b.r][b.c];
    const len=dist(i,k)||1;
    const bend=sin(.36*seed+min(a.c,b.c)*26.413+min(a.r,b.r)*13.234);
    const sign=horizontal?Math.sign(b.c-a.c):Math.sign(b.r-a.r);
    const bow=sin(PI*t)*min(.256,len*.013)*bend*sign/len;
    return [mix(p[0],q[0],t)+(i[1]-k[1])*bow,mix(p[1],q[1],t)+(k[0]-i[0])*bow];
  }
  function margin(p,q){
    const a=addresses.get(p),b=addresses.get(q);
    if(a.r===row&&b.r===row)return 1.219;
    if(a.c===b.c&&branches.includes(a.c))return 1.017;
    return Infinity;
  }
  return {corner,edge,margin};
}

// Keep a continuous wetted section and gently round changes of direction.
// A junction is a gap in both banks, never stacked strips of earth.
function channelRun(points,half,groundAt){
  const positions=[points[0]];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    const n=ceil(dist(a,b)/.647);
    for(let j=1;j<=n;j++)positions.push([mix(a[0],b[0],j/n),mix(a[1],b[1],j/n)]);
  }
  const last=positions.length-1;
  const stations=[];
  let length=0;
  for(let i=0;i<=last;i++){
    const p=positions[i],a=positions[max(0,i-1)],b=positions[min(i+1,last)];
    const len=dist(a,b)||1,tx=(b[0]-a[0])/len,tz=(b[1]-a[1])/len;
    const [x,z]=p;
    length+=dist(p,a);
    const side=k=>groundAt(x+tz*k,z-tx*k);
    const y=max(groundAt(x,z),side(half+.22),side(-half-.22))+.091;
    stations.push({x,y,z,tx,tz,half,d:length});
  }
  for(let i=0;i<=last;i++){
    const s=stations[i];
    const before=stations[max(0,i-2)],after=stations[min(i+2,last)];
    s.level=max(s.y,.254*(before.y+after.y)+.492*s.y);
  }
  return {stations,length,half,points};
}

function nearStream(x,z,other){
  let nearest=Infinity;
  for(const run of other){
    const p=run.points;
    for(let i=1;i<p.length;i++){
      const [u,v]=p[i-1],[a,b]=p[i];
      if(x<min(u,a)-1.78||x>max(u,a)+1.78||z<min(v,b)-1.78||z>max(v,b)+1.78)continue;
      const dx=a-u,dz=b-v;
      const t=limiter(((x-u)*dx+(z-v)*dz)/max(.0001,dx*dx+dz*dz));
      const d=hypot(x-u-t*dx,z-v-t*dz)-run.half;
      nearest=min(nearest,d);
    }
  }
  return nearest;
}

const wet=[.065,.046,.029],grass=[.154,.181,.058],earth=[.213,.149,.075];
function strip(acc,n,offset){
  const row=acc.pos.length/3-n;
  if(row<=offset)return;
  for(let j=0;j<n-1;j++){
    const a=row+j,b=a-n;
    acc.idx.push(b,a,a+1,b,a+1,b+1);
  }
}

function layChannel(run,others,water,banks,groundAt,seed){
  const h=run.half;
  let off=water.pos.length/3;
  const downhill=run.stations[0].level>=run.stations.at(-1).level;
  for(const {x,z,level,tx,tz,d} of run.stations){
    for(const u of [-h-.117,-h*.516,h*.516,h+.117]){
      water.pos.push(x+tz*u,level,z-tx*u);
      water.col.push((downhill?d:run.length-d)/1024,abs(u)>h?0:1,.5+.5*u/(h+.117));
    }
    strip(water,4,off);
  }
  for(const sign of [-1,1]){
    off=banks.pos.length/3;
    for(const {x,z,level:y,tx,tz,d} of run.stations){
      const s=sin(x*1.88+z*.916+seed*1.092+sign*2.641);
      const r=h+.059*s,lip=.148+.023*s;
      const outer=groundAt(x+sign*tz*(r+1.41),z-sign*tx*(r+1.41));
      const crown=grass.map((v,i)=>mix(v,earth[i],.461+.359*cos(d*.73+seed+sign)));
      for(const [u,height,c] of [
        [r-.079,y-.119,wet],[r+.086,y+.037,wet],
        [r+.317,y+lip-.022,crown],[r+.553,y+lip,crown],
        [r+.882,mix(y+lip,outer,.411),grass],[r+1.41,outer-.154,grass],
      ]){
        const px=x+sign*tz*u,pz=z-sign*tx*u;
        const opening=nearStream(px,pz,others);
        const py=opening>=.37?height:mix(min(height,groundAt(px,pz)-.066),height,limiter((opening-.083)/.287));
        banks.pos.push(px,py,pz);
        banks.col.push(...c);
      }
      strip(banks,6,off);
    }
  }
  for(const sign of [-1,1]){
    const {x,z,level:y,tx,tz}=sign<0?run.stations[0]:run.stations.at(-1);
    if(nearStream(x,z,others)<.34)continue;
    off=banks.pos.length/3;
    for(const [v,dy,c] of [[-.382,-.118,wet],[-.089,.103,earth],[.243,.149,grass],[.851,-.176,grass]]){
      for(const u of [-h-1.27,-h-.342,0,h+.342,h+1.27]){
        const px=x+sign*tx*v+tz*u,pz=z+sign*tz*v-tx*u;
        const foot=groundAt(px,pz)-.172;
        const py=abs(u)>h+1||v>.82?foot:y+dy;
        banks.pos.push(px,py,pz);
        banks.col.push(...c);
      }
      strip(banks,5,off);
    }
  }
}

export function irrigation(groundAt,water,banks,main,branches,seed){
  const trunks=main.map(p=>channelRun(p,.671,groundAt));
  const laterals=branches.map(p=>channelRun(p,.425,groundAt));
  trunks.forEach(run=>layChannel(run,laterals,water,banks,groundAt,seed));
  laterals.forEach(run=>layChannel(run,trunks,water,banks,groundAt,seed+11));
  return {trunks,laterals};
}
