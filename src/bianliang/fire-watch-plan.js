// The two flights cross the same plan twice. A reference height selects
// a flight; street queries without a reference always stay in the yard.
export const postHouses=[
  {x:-575.553,z:265,label:'西市巡鋪',view:'过水往东就是御街。西边的彩绸一收，染坊就该关门了。'},
  {x:645,z:-185,label:'東坊巡鋪',view:'看见西面那条水巷了么？沿着它往南走，就能到汴河。'},
  {x:-210,z:625,label:'汴南巡鋪',view:'往北看，汴河上的灯一盏连一盏。桥上这会儿人还不少。'},
  {x:620,z:625,label:'河東巡鋪',view:'北面是汴河，顺着水向东走，能看到东郊的船。'},
];
export const station={floor:2.731,halfX:6.914,halfZ:10.426,span:3.078,steps:19,lane:1.073,
  rise:.174,deckX:4.628,deckZ:6.112};
const g=station;
export const level=g.rise*g.steps;
export const watchHeight=4*level;
export const tread=g.span*2/g.steps;
export const flights=Array.from({length:4},(_,i)=>{
  const dir=i%2?1:-1;
  return {i,dir,x:dir*g.lane,start:-dir*g.span,end:dir*g.span,y:i*level};
});
export function stepY(run,z){
  const k=Math.ceil((z-run.start)*run.dir/tread-1e-7);
  return run.y+g.rise*Math.min(g.steps,Math.max(0,k));
}
export function insidePost(x,z){
  for(const p of postHouses){
    if(Math.abs(p.x-x)<g.halfX&&Math.abs(p.z-z)<g.halfZ)return p;
  }
  return null;
}
export function watchWalkAt(x,z,foot){
  // Fast rejection outside the four isolated parcels.
  if(x< -583||x>653||z< -196||z>636)return null;
  const p=insidePost(x,z);
  if(!p)return null;
  const u=x-p.x,v=z-p.z;
  if(!Number.isFinite(foot)||Math.abs(u)>g.deckX||Math.abs(v)>g.deckZ)return g.floor;
  const limit=foot-g.floor+.443;
  const well=Math.abs(v)<g.span&&Math.abs(u)<2*g.lane;
  // The top floor surrounds the open east stair. There is headroom
  // above the whole last flight, including its last few steps.
  if(limit>=watchHeight&&(!well||u<=0))return g.floor+watchHeight;
  if(well){
    const k=u>0?1:0;
    for(let i=k+2;i>=0;i-=2){
      const y=stepY(flights[i],v);
      if(y<=limit)return g.floor+y;
    }
  }else if(v>=g.span){
    if(limit>=2*level)return g.floor+2*level;
  }else if(v<=-g.span){
    if(limit>=3*level)return g.floor+3*level;
    if(limit>=level)return g.floor+level;
  }
  return g.floor;
}
