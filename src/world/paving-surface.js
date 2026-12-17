// Local districts use narrow rows. A network spanning the whole scroll
// needs the larger grid stride to keep river banks in separate buckets.
export function pavingSurface(stride=128){
  const grid=new Map(),bin=(x,z)=>Math.floor(x/4)+stride*Math.floor(z/4);
  function face(a,b,c){
    const [x,y,z]=a,ax=b[0]-x,az=b[2]-z,bx=c[0]-x,bz=c[2]-z;
    const det=ax*bz-bx*az;
    if(Math.abs(det)<.00001)return;
    const t={x,y,z,ay:b[1]-y,by:c[1]-y,ax:ax/det,az:az/det,bx:bx/det,bz:bz/det};
    const x0=Math.floor(Math.min(x,b[0],c[0])/4),x1=Math.floor(Math.max(x,b[0],c[0])/4);
    const z0=Math.floor(Math.min(z,b[2],c[2])/4),z1=Math.floor(Math.max(z,b[2],c[2])/4);
    for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
      const id=i+stride*j;
      if(!grid.has(id))grid.set(id,[]);
      grid.get(id).push(t);
    }
  }
  function sample(x,z){
    const items=grid.get(bin(x,z));
    let best=-Infinity;
    if(items)for(const t of items){
      const dx=x-t.x,dz=z-t.z,a=dx*t.bz-dz*t.bx,b=dz*t.ax-dx*t.az;
      if(a>=-1e-5&&b>=-1e-5&&a+b<=1.00001)best=Math.max(best,t.y+a*t.ay+b*t.by);
    }
    return best;
  }
  return {sample,register([a,b,c,d]){face(a,b,c);face(c,d,a);}};
}
