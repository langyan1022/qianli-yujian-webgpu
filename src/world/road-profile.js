// A narrow lane bends with the hillside. A paved waterfront street may
// have one edge supported on masonry. Bridges with their own surveyed
// deck and paths over water never borrow the height of the riverbed.
const {abs,min,max,hypot,ceil}=Math;
export const roadLift=.031;
const dry=h=>Number.isFinite(h)&&h>=.19;
const liftAt=(y,base)=>min(.055,max(.018,y-base));

function roadSurface(x,z,y,ground){
  const base=ground(x,z);
  return dry(base)&&abs(base-y)<.169?base:null;
}

// Ease earth into either shoulder. A very steep bank should continue
// down behind a retaining wall, not pull the traffic lane into the water.
function section(base,y,side,k,distance,stone){
  if(base===null||!Number.isFinite(side))return y;
  const rise=liftAt(y,base);
  const normal=side+rise-(rise+.007)*k**4;
  if(!stone&&side>=.116)return normal;
  const drop=distance*.192;
  return max(normal,base+rise-drop);
}

export function bedRoad(points,width,ground,bed){
  const positions=[],uvs=[],indices=[];
  const lanes=2*min(5,max(2,ceil(width/2.84)));
  const row=lanes+1;
  let meters=0,lastBase=null,lastSide=null;
  function strip(x,y,z,bx,bz,base){
    const start=positions.length/3;
    const sides=bed&&base!==null?[]:null;
    for(let j=0;j<row;j++){
      const k=1-2*j/lanes,u=x+bx*k,v=z+bz*k;
      const side=base===null||!k?base:ground(u,v);
      const top=section(base,y,side,k,width*abs(k)*.5,bed?.stone);
      positions.push(u,top,v);
      uvs.push(j/lanes,meters/12);
      if(sides&&(!j||j===lanes))sides.push({u,v,top,side,nx:k*bx*2/width,nz:k*bz*2/width});
      if(!start||!j)continue;
      const i=start+j-1;
      indices.push(i-row,i,i-row+1,i-row+1,i,i+1);
    }
    if(sides&&lastSide){
      let raised=false;
      for(let j=0;j<2;j++){
        const a=lastSide[j],b=sides[j];
        if(max(a.top-a.side,b.top-b.side)<.078)continue;
        bed.wall(a,b);
        raised=true;
      }
      if(raised){
        // Keep both the diagonal and Float32 vertex locations identical
        // to the GPU mesh. At distant ridges, rounding one corner in X
        // can otherwise move it just outside the supporting triangle.
        const vertex=i=>positions.slice(i*3,i*3+3).map(Math.fround);
        for(let i=start;i<start+lanes;i++)
          bed.register([vertex(i),vertex(i+1),vertex(i+1-row),vertex(i-row)]);
      }
    }
    lastSide=sides;
  }
  let prevX=0,prevZ=0;
  for(let i=0;i<points.length;i++){
    const [x,y,z]=points[i];
    const base=roadSurface(x,z,y,ground);
    const [a,b,c]=points[max(0,i-1)],next=points[min(points.length-1,i+1)];
    const dx=next[0]-a,dz=next[2]-c;
    const scale=width*.5/(hypot(dx,dz)||1);
    const bx=-dz*scale,bz=dx*scale;
    if(i){
      const dist=hypot(x-a,y-b,z-c);
      const cuts=lastBase===null||base===null?1:min(180,max(1,ceil(dist/2.174)));
      for(let j=1;j<cuts;j++){
        const f=j/cuts;
        meters+=dist/cuts;
        const u=a+f*(x-a),v=c+f*(z-c),h=b+f*(y-b),g=ground(u,v);
        // Interpolate the clearance of a dirt track, not the altitude
        // of two far-apart endpoints. Keep the profile of a raised span.
        const follows=dry(g)&&(abs(g-h)<.21||!bed?.stone||dist>21);
        const altitude=follows?g+(b-lastBase)*(1-f)+(y-base)*f:h;
        strip(u,altitude,v,prevX+(bx-prevX)*f,prevZ+(bz-prevZ)*f,follows?g:null);
      }
      meters+=dist/cuts;
    }
    strip(x,y,z,bx,bz,base);
    prevX=bx;
    prevZ=bz;
    lastBase=base;
  }
  return {positions,uvs,indices};
}
