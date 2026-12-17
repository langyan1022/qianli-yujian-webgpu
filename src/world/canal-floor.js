// Include both approach ramps and the margin used to stop street paving.
// Keep insertion order for neighbouring spans that share a landing.
export function bridgeCells(){
  const cells=new Map(),empty=[],cell=v=>Math.floor(v/16);
  function add(br){
    const u=Math.abs(br.ux),v=Math.abs(br.uz);
    const along=br.halfSpan+1.55,across=br.halfWidth+.95;
    const x=u*along+v*across+1e-6,z=v*along+u*across+1e-6;
    for(let i=cell(br.x-x);i<=cell(br.x+x);i++){
      for(let j=cell(br.z-z);j<=cell(br.z+z);j++){
        const key=i*65536+j;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(br);
      }
    }
  }
  return {add,at:(x,z)=>cells.get(cell(x)*65536+cell(z))??empty};
}

// Narrow strips of quay stone and the timber walks above the lake.
// Collision, shore traffic and foot planting share the same local frames.
export function quayFooting(guard,colliders) {
  const cells=new Map(),cell=v=>Math.floor(v/16);
  function add(x,z,width,depth,yaw,top,kind='bank') {
    const c=Math.cos(yaw),s=Math.sin(yaw),a=width*.5,b=depth*.5;
    const dx=Math.abs(a*c)+Math.abs(b*s)+.8,dz=Math.abs(b*c)+Math.abs(a*s)+.8;
    const q={x,z,a,b,c,s,top,kind};
    for(let i=cell(x-dx);i<=cell(x+dx);i++)for(let j=cell(z-dz);j<=cell(z+dz);j++){
      const k=i*65536+j;
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(q);
    }
  }
  function height(x,z,margin=0,water=false) {
    const list=cells.get(cell(x)*65536+cell(z));
    let best=-Infinity;
    if(list)for(const q of list){
      if(q.top<=best||water&&q.kind==='span')continue;
      const u=(x-q.x)*q.c-(z-q.z)*q.s,v=(x-q.x)*q.s+(z-q.z)*q.c;
      if(q.kind==='island'){
        if((u/(q.a+margin))**2+(v/(q.b+margin))**2>1)continue;
      }else if(Math.abs(u)>q.a+margin||Math.abs(v)>q.b+margin)continue;
      best=q.top;
    }
    return best;
  }
  function rail(x,z,width,depth,yaw,low,high){
    guard?.registerObstacle({x,z,width,depth,yaw,kind:'quay-rail',
      blocksRoad:false,blocksFoliage:false,ref:{userData:{hasPhysicalWalls:true}}});
    colliders.push({type:'obb',tag:'quay-rail',cx:x,cz:z,hx:width*.5,hz:depth*.5,
      cos:Math.cos(yaw),sin:Math.sin(yaw),minY:low,maxY:high});
  }
  // A four-sided pier cap is rotated by 45 degrees. Its top is
  // narrower than its footing, which projects into the boat channel.
  function cutwater(x,z,topRadius,baseRadius,top,bottom){
    const width=Math.SQRT2*topRadius;
    const half=baseRadius*Math.SQRT1_2;
    add(x,z,width,width,0,top);
    colliders.push({type:'obb',tag:'water-gate-base',cx:x,cz:z,hx:half,hz:half,
      cos:1,sin:0,minY:bottom,maxY:top});
    guard?.registerObstacle({x,z,width:2*half,depth:2*half,kind:'water-gate-base',
      blocksRoad:false,blocksFoliage:false,ref:{userData:{hasPhysicalWalls:true}}});
  }
  return {add,height,rail,cutwater};
}

// The two sets of ties change slope at the same joints as the decking.
// Heights are vertical, while the thickness of a board is measured along
// its normal. Account for the pitch so the top meets the foot probe.
export function timberSpan(half,base,rise){
  const shoulder=.26,peak=base+rise,shoulderY=base+rise*.94;
  const y=u=>u<=shoulder?peak+(shoulderY-peak)*u/shoulder:
    shoulderY+(base-shoulderY)*(u-shoulder)/(1-shoulder);
  const node=i=>{
    const j=Math.abs(i-9);
    return Math.sign(i-9)*(j<=2?shoulder*j/2:shoulder+(1-shoulder)*(j-2)/7);
  };
  const capHeight=.078,thickness=.048;
  const boards=[];
  for(let i=0;i<18;i++){
    const x0=half*node(i),x1=half*node(i+1);
    const y0=y(Math.abs(node(i))),y1=y(Math.abs(node(i+1)));
    const pitch=Math.atan2(y1-y0,x1-x0);
    const length=Math.hypot(x1-x0,y1-y0);
    const n=Math.ceil(length/.346);
    for(let j=0;j<n;j++){
      const f=(j+.5)/n;
      boards.push({x:x0+(x1-x0)*f,y:y0+(y1-y0)*f+capHeight-thickness/(2*Math.cos(pitch)),
        pitch,length:length/n-.009,thickness});
    }
  }
  return {y,node,capHeight,boards};
}

// The stone stringers bend at the same two joints as the paving. A
// fixed-width horizontal lintel would poke through the shorter ramps.
export function stoneSpan(halfSpan,base,rise){
  const crown=halfSpan/3;
  const y=u=>base+rise*Math.min(1,(1-u)*1.5);
  const pier=Math.min(5.65,halfSpan*.49);
  const outer=pier+.59;
  const capTop=y(outer/halfSpan)-.16;
  return {crown,pier,outer,capTop,y};
}
