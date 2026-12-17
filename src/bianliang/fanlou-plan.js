// Metres relative to the tiled forecourt of the five wine houses.
// One plan drives the architecture, balconies, guests and ground query.
export const wineCourt={x:335,z:-165,base:2.6,yard:.119,plinth:1.24,
  second:7.432,third:13.613,branch:34,offset:28,pier:3.145,span:4.126,stair:3.876};
const f=wineCourt;
const {abs,PI,sin,cos}=Math;

export const lodges=[
  {dx:0,dz:0,u:13.741,v:12.282,roomX:10.498,roomZ:9.06,main:true,label:'樊樓'},
  ...[-1,1].flatMap(s=>[-1,1].map(t=>({
    dx:s*f.branch,dz:t*f.offset,u:9.731,v:9.063,roomX:6.963,roomZ:6.213,
    label:(s===1?['迎暉閣','聽雨閣']:['望月閣','留春閣'])[t===1?1:0],
  }))),
];
const extentX=f.branch+lodges[1].u+.013;
const extentZ=f.offset+lodges[1].v+.013;
const join=.00001;
const sideLeg=f.offset-lodges[1].v-f.pier;
const middleLeg=f.branch-f.pier-lodges[0].u;
function span(x,z,yaw,length,rise){
  return {x:f.x+x,z:f.z+z,yaw,length,rise,c:cos(yaw),s:sin(yaw)};
}
export const skyways=[-1,1].flatMap(s=>[
  span(s*(lodges[0].u+middleLeg/2),0,s*PI/2,middleLeg,1.163),
  ...[-1,1].map(t=>span(s*f.branch,t*(f.pier+sideLeg/2),t<0?PI:0,sideLeg,.888)),
]);

// Raised decks are secondary surfaces. Without a foot height the
// ground route wins, so carts and walkers can pass under every span.
export function skyLevel(p,z){
  const t=2*z/p.length;
  return f.second+p.rise*Math.max(0,1-t*t);
}
export function wineDeckAt(x,z,foot){
  if(!Number.isFinite(foot)||foot<f.base+f.second-.554||abs(x-f.x)>extentX||abs(z-f.z)>extentZ)return null;
  const ax=abs(x-f.x),az=abs(z-f.z);
  if(abs(ax-f.branch)<=f.pier+join&&az<=f.pier+join)return f.base+f.second;
  for(const p of lodges){
    const u=abs(x-f.x-p.dx),v=abs(z-f.z-p.dz);
    if(u>p.u+join||v>p.v+join||u<p.roomX-.04&&v<p.roomZ-.04)continue;
    return f.base+f.second;
  }
  for(const p of skyways){
    const dx=x-p.x,dz=z-p.z;
    const a=dx*p.c-dz*p.s,b=dx*p.s+dz*p.c;
    if(abs(a)>f.span*.5+.012||abs(b)>p.length*.5+join)continue;
    const y=f.base+skyLevel(p,b);
    return foot>=y-.56?y:null;
  }
  return null;
}

// All upper staircases have a broad landing midway. The first and last
// treads are level with the receiving galleries and courtyard respectively.
export function stairCuts(high,low,count,tread,rest=0){
  const cuts=[];
  let start=0;
  for(let i=0;i<count;i++){
    const length=rest&&i===count/2?rest:tread;
    cuts.push({start,length,y:high-(high-low)*i/count});
    start+=length;
  }
  return {cuts,end:start,rise:(high-low)/count};
}
export const westFlight=stairCuts(f.second,f.yard,42,.321,1.318);
export const entryFlight=stairCuts(f.plinth,f.yard,7,.372);
