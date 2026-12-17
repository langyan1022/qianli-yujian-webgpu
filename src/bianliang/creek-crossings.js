// Cut the actual palace paving at the two arms of the Jinshui canal.
// A translucent surface must reveal gravel and fish under the bridges.
export function pavementPieces([width,height,depth],[cx,y,cz]){
  let pieces=[[cx-width/2,cx+width/2,cz-depth/2,cz+depth/2]];
  for(const [west,east,north,south] of [[-217.6,-210.4,-445,115.6],[-217.6,185,108.3,115.7]]){
    const next=[];
    for(const [w,e,n,s] of pieces){
      const x0=Math.max(w,west),x1=Math.min(e,east),z0=Math.max(n,north),z1=Math.min(s,south);
      if(x0>=x1||z0>=z1){next.push([w,e,n,s]);continue;}
      if(w<x0)next.push([w,x0,n,s]);
      if(e>x1)next.push([x1,e,n,s]);
      if(n<z0)next.push([x0,x1,n,z0]);
      if(s>z1)next.push([x0,x1,z1,s]);
    }
    pieces=next;
  }
  return pieces.map(([w,e,n,s])=>[[e-w,height,s-n],[(w+e)/2,y,(n+s)/2]]);
}

// Extra crossings between the shorter stone footbridges. Leave the loading
// quays and the paths to the original bridges clear on both banks.
export const creekCrossings=[
  [530,62,true], [530,222,true], [-560,105,true], [285,985,true],
  [530,350,false], [-560,229,false], [-295,985,false], [-120,985,false],
].map(([x,z,covered])=>({
  id:covered?'song-covered-arch-bridge':'song-stone-arch-bridge',
  x,z,yaw:z===985?Math.PI*.5:0,
  scaleX:covered?(z===985?1.821:1.942):1.112,
  scaleXZ:covered?1.52:1.06,
  scaleY:covered?1.28:1.06,
  allowWaterBridge:true,region:'water',
}));

// Width, thickness, depth, centre and elevation above the palace base.
// The east-west road is six centimetres lower than the two imperial ways.
export const palacePaving=[
  [556,.16,545,-55,.03,-130.5],
  // The palace apron ends at the landing of 聽雨. Leave the cove open
  // between the two returns so the deck stands on piers over the water.
  [236,.16,130,80,.03,-468],
  [24,.16,36,210,.03,-515],
  [24,.16,42,210,.03,-424],
  [556,.24,22,-55,.09,-90,true],
  [26,.26,236,0,.14,30,true],
  [16,.26,146,0,.14,-464,true],
  [18,.26,540,-150,.14,-135,true],
];
export function pavementTop(x,z){
  let level=0;
  for(const [w,h,d,cx,cy,cz] of palacePaving){
    if(Math.abs(x-cx)<=w/2&&Math.abs(z-cz)<=d/2)level=Math.max(level,cy+h/2);
  }
  return level;
}

// All municipal footbridges share one plan for the stones, water guard,
// traffic and player. Local X follows the path. Local Z runs along the bank.
export const canalReaches=[
  [530,-64,530,512,10.6,[42,110,295,472],1,0],
  [-560,10,-560,368,10.2,[85,290],1,0],
  [-492,985,-44,985,10.2,[-310,-160],1,1],
  [44,985,500,985,10.2,[165,325],1,1],
  [-214,-445,-214,115.6,7.2,[-420,-310,-162,-90,-18,58],0,0,true],
  [-217.6,112,185,112,7.4,[-150,-48,0,48,150],0,1,true],
].map(([x0,z0,x1,z1,width,positions,capStart,capEnd,isMarble=false])=>{
  const alongZ=x0===x1,waterY=isMarble?3.68:2.94,baseY=isMarble?3.4:2.6;
  const arches=positions.map(pos=>{
    const axial=!alongZ&&pos===0;
    const x=alongZ?x0:pos,z=alongZ?pos:z0;
    const pavement=isMarble?pavementTop(x,z):.012;
    return {
      x,z,alongZ,royal:isMarble,axial,
      water:waterY,shore:baseY+pavement+.008,channel:width,
      half:isMarble?8.84:9.22,halfWidth:axial?4.68:isMarble?4.1:2.4,
      rise:axial?2.512:isMarble?2.367:2.322,
      bays:isMarble?10:12,
    };
  });
  return {x0,z0,x1,z1,width,waterY,baseY,capStart,capEnd,isMarble,arches};
});
export const canalArches=canalReaches.flatMap(r=>r.arches);

const segments=p=>p.bays*4;
export function stoneDeck(p,u){
  // Linear between two cut stone edges, including the edge of each landing.
  const t=Math.min(1,Math.abs(u)/p.half),count=segments(p)*.5;
  const i=Math.floor(count*t),a=i/count,b=(i+1)/count;
  const f=a*a*(3-2*a),g=b*b*(3-2*b);
  return p.shore+(p.grade??0)*u+p.rise*(1-f-(g-f)*(t*count-i));
}

export function stoneBridgeYAt(x,z){
  if(!((Math.abs(z-112)<10||Math.abs(x+214)<10)&&x>=-224&&x<157&&z<122&&z>-426||
       Math.abs(z-985)<10||Math.abs(x-530)<10||Math.abs(x+560)<10))return -Infinity;
  for(const p of canalArches){
    const dx=Math.abs(x-p.x),dz=Math.abs(z-p.z);
    const u=p.alongZ?dx:dz,v=p.alongZ?dz:dx;
    if(u<=p.half+.0001&&v<=p.halfWidth)return stoneDeck(p,u);
  }
  return -Infinity;
}

// Lay the cap in runs, so the stone lip never cuts across a landing.
// The lower retaining wall closes the gap under the arch.
export function canalBanks(x0,z0,x1,z1,alongZ){
  const start=alongZ?Math.min(z0,z1):Math.min(x0,x1);
  const end=alongZ?Math.max(z0,z1):Math.max(x0,x1);
  const runs=[];
  let cursor=start;
  function push(to,low){
    if(to>cursor)runs.push({middle:(cursor+to)/2,len:to-cursor,low});
    cursor=to;
  }
  for(const b of [...creekCrossings,...canalArches]
    .filter(b=>alongZ?b.x===x0:b.z===z0)
    .sort((a,b)=>alongZ?a.z-b.z:a.x-b.x)){
    const t=alongZ?b.z:b.x;
    if(t<start||t>end)continue;
    const margin=b.halfWidth??b.scaleXZ*(b.scaleXZ>1.2?2.35:2.302);
    push(t-margin,false);
    push(t+margin,true);
  }
  push(end,false);
  return runs;
}
