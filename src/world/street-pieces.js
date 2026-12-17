// Consecutive vertex / index ends from consolidation. Negative index ends
// are partial material groups and cannot be hidden independently.
export const streetPieces=new WeakMap();

// A coarse index stream reuses the original positions, normals, colours and
// UVs. Keep this off userData: a hierarchy clone may not have the same index.
export const streetProfiles=new WeakMap();

export function streetProfile(geom,reach,indices,crestCount){
  if(!indices.length||indices.length>=geom.index.count)return;
  const packed=new geom.index.array.constructor(indices);
  streetProfiles.set(geom,[{start:0,end:geom.index.count,base:0,reach,indices:packed,crestCount}]);
}

// Join two sampled rows using the original grid's winding and diagonal.
// A stride of 1 along the boundary keeps every roofing joint watertight
// even when the neighbouring material is still at maximum detail.
export function gridStrip(out,first,rows,cols,flip,step,down=1,border=false){
  const stride=i=>border&&(i===0||i===rows)?1:step;
  function tri(a,b,c){
    if(flip)out.push(a,c,b);
    else out.push(a,b,c);
  }
  for(let i=0;i<rows;i+=down){
    const next=Math.min(rows,i+down);
    const p=first+i*(cols+1),q=first+next*(cols+1);
    const s=stride(i),t=stride(next);
    let u=0,v=0;
    while(u<cols||v<cols){
      const x=Math.min(cols,u+s),y=Math.min(cols,v+t);
      if(u<cols&&(v===cols||x<=y)){
        tri(p+u,p+x,q+v);
        u=x;
      }else{
        tri(q+v,p+u,q+y);
        v=y;
      }
    }
  }
}

const limits=[.093,.151,.219,.326,.462,.647,.909,1.28,1.83];
export const reaches=[71,105,149,222,314,439,619,875,1249];

// Preserve long roof lines. Group only intact fittings whose projected
// area falls below a few pixels. The caller scales reach with the lens.
export function measurePiece(xyz,start,end,scale,centre){
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let j=start;j<end;j+=3){
    const x=xyz[j],y=xyz[j+1],z=xyz[j+2];
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z);
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z);
  }
  const x=x1-x0,y=y1-y0,z=z1-z0;
  const length=Math.max(x,y,z);
  const breadth=x+y+z-length-Math.min(x,y,z);
  const size=scale*Math.max(length*.298,Math.sqrt(length*breadth));
  if(size>limits.at(-1))return 0;
  centre.set((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5);
  let i=0;
  while(size>limits[i])i++;
  return i+1;
}
