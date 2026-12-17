// Survey all three entrances together. The last point on either bank
// meets the existing stone arch across the live channel into the canal.
const {PI,hypot,min,max,ceil,cos,sin}=Math;
export const lake={
  west:82.62,east:126.694,north:902.153,south:959.918,r:4.744,
  bridge:931,walk:1.134,island:104.2,rx:7.36,rz:8.916,
  house:114.5,northZ:904.975,door:1.31,
};

// The terrain grid spans 286/132 by 308/140 metres per cell. The four
// corners of any cell under water need to be submerged, including at
// the rounded corners. Keep the slope entirely under the paved walk.
export function lakeCut(x,z,smoothstep){
  const {west,east,north,south,r,island,bridge,rx,rz}=lake;
  const stepX=286/132,stepZ=308/140;
  const u=max(0,west+r-x,x-east+r)-stepX;
  const v=max(0,north+r-z,z-south+r)-stepZ;
  const outside=hypot(max(u,0),max(v,0))-r;
  const open=1-smoothstep(-.047,.524,outside);
  const inlet=max(119-x,x-138,Math.abs(z-929)-7.7);
  const channel=1-smoothstep(1.964,2.237,inlet);
  const rim=hypot((Math.abs(x-island)+stepX)/rx,(Math.abs(z-bridge)+stepZ)/rz);
  return max(open*smoothstep(.878,1,rim),channel);
}

function add(points,x,z,nx,nz,gap=null){
  points.push({x,z,nx,nz,gap});
}
function line(points,x,z,nx,nz,gap){
  const a=points.at(-1);
  const m=ceil(hypot(x-a.x,z-a.z)/1.133);
  for(let i=1;i<=m;i++)add(points,a.x+(x-a.x)*i/m,a.z+(z-a.z)*i/m,nx,nz,gap);
}
function turn(points,x,z,i){
  for(let j=1;j<=9;j++){
    const t=-.5*PI*(i+j/9),nx=cos(t),nz=sin(t);
    add(points,x+lake.r*nx,z+lake.r*nz,nx,nz);
  }
}

function outline(){
  const {west:w,north:n,east:e,south:s,r,bridge:b,walk,house:x,door}=lake;
  const bank=[];
  add(bank,e,921.3,1,0);
  line(bank,e,n+r,1,0);
  turn(bank,e-r,n+r,0);
  line(bank,x+door,n,0,-1);
  line(bank,x-door,n,0,-1,'hall');
  line(bank,w+r,n,0,-1);
  turn(bank,w+r,n+r,1);
  line(bank,w,b-walk,-1,0);
  line(bank,w,b+walk,-1,0,'bridge');
  line(bank,w,s-r,-1,0);
  turn(bank,w+r,s-r,2);
  line(bank,e-r,s,0,1);
  turn(bank,e-r,s-r,3);
  line(bank,e,936.7,1,0);
  return bank;
}

export function shorePoint(p,d=0,dy=0){
  return [p.x+d*p.nx,p.y+dy,p.z+d*p.nz];
}

export function islandEdge(t,y){
  const {rx,rz,island:x,bridge:z}=lake;
  return {x:x+rx*cos(t),z:z+rz*sin(t),nx:-cos(t),nz:-sin(t),y};
}

function zigzag(y){
  const {west:w,bridge:z,island:x,rx}=lake;
  return [[w,z],[85.513,z],[85.513,z-3.118],[88.468,z-3.118],
    [88.468,z+.927],[91.496,z+.927],[91.496,z+3.78],
    [94.47,z+3.78],[94.47,z],[x-rx+.133,z]].map(([x,z])=>({x,z,y}));
}

export function lakeSurvey(ground,outerWalk=()=>-Infinity){
  const {island,bridge,house,west,north}=lake;
  const bank=outline();
  const level=max(ground(island,bridge)+.235,ground(west-3.616,bridge)+.107);
  const hall=max(ground(house,north-3.626)+.174,2.911);
  let length=0;
  for(let j=0;j<bank.length;j++){
    const p=bank[j];
    // Centre the last two approaches on the opening of the canal bridge.
    // Its parapets narrow the passage to about 2.8 metres.
    const f=Math.max(0,1-Math.min(Math.abs(p.z-921.3),Math.abs(p.z-936.7))/6.49);
    const throat=p.nx>.99?f*f*(3-2*f):0;
    p.x+=1.332*throat;
    p.width=3.656;
    const u=p.x+p.nx*p.width,v=p.z+p.nz*p.width;
    const bankY=ground(u,v);
    p.y=max(2.181,bankY+.088,ground(p.x,p.z)+.086,ground(p.x+p.nx*1.937,p.z+p.nz*1.937)+.085);
    if(p.nx>.99)p.y=max(p.y,outerWalk(u,v));
    if(throat)p.y=p.y*(1-throat)+2.201*throat;
    if(p.x===west&&Math.abs(p.z-bridge)<2.313)p.y=level;
    if(p.z===north&&Math.abs(p.x-house)<4.586)p.y=hall;
    if(j)length+=hypot(p.x-bank[j-1].x,p.z-bank[j-1].z);
    p.distance=length;
  }
  // Bound the grade in both directions, including where the terrain
  // around the south-west corner rises above the lake retaining wall.
  for(const k of [1,-1]){
    for(let i=1;i<bank.length;i++){
      const j=k===1?i:bank.length-1-i,p=bank[j],q=bank[j-k];
      p.y=max(p.y,q.y-.143*hypot(p.x-q.x,p.z-q.z));
    }
  }
  const samples=bank.map(p=>shorePoint(p,1.857));
  return {bank,level,hall,samples,turns:zigzag(level)};
}
