// Project nearby closed walls into angular intervals. Each bin records
// the lowest guaranteed top and bottom angles across its entire width.
// A gap, a visible corner or a roof above that line keeps a batch alive.
const {PI,atan2,hypot,min,max,ceil,floor,abs}=Math;
const n=512,sector=n/(PI*2),mask=n-1,cell=64;

// When the selection survives several frames, shrink every wall to the
// sector common to *all* possible eye positions within the drift radius.
export function streetHorizon(drift=0){
  const top=new Float32Array(n),bottom=new Float32Array(n);
  const blocks=new Map();
  let eye,count;
  function line(ax,az,bx,bz,lo,hi){
    const x=(ax+bx)*.5,z=(az+bz)*.5;
    const key=floor(x/cell)*4096+floor(z/cell);
    if(!blocks.has(key))blocks.set(key,[]);
    blocks.get(key).push({ax,az,bx,bz,lo,hi});
  }

  function rectangle(x,z,w,d,c,s,lo,hi){
    for(const k of [-1,1]){
      const dx=w*c,dz=-w*s,u=d*s,v=d*c;
      line(x+k*dx-u,z+k*dz-v,x+k*dx+u,z+k*dz+v,lo,hi);
      line(x+k*u-dx,z+k*v-dz,x+k*u+dx,z+k*v+dz,lo,hi);
    }
  }

  function trace(o){
    if(o.lo>=eye.y-.12-drift||o.hi<=eye.y+.12+drift)return;
    const x=o.ax-eye.x,z=o.az-eye.z,u=o.bx-eye.x,v=o.bz-eye.z;
    const a=hypot(x,z),b=hypot(u,v),r=max(a,b)+drift;
    if(r>111||abs(x*v-z*u)<hypot(x-u,z-v)*(.813+drift))return;
    const high=(o.hi-eye.y-drift)/r,low=(eye.y-drift-o.lo)/r;
    const start=atan2(z,x)*sector;
    const end=start+atan2(x*v-z*u,x*u+z*v)*sector;
    const inset=drift?Math.asin(drift/min(a,b))*sector:0;
    const first=ceil(min(start,end)+inset),last=floor(max(start,end)-inset);
    for(let i=first;i<last;i++){
      const id=i&mask;
      // The two limits must both come from the same wall.
      if(top[id]+bottom[id]>=high+low)continue;
      top[id]=high;
      bottom[id]=low;
    }
    if(first<last)count++;
  }

  function update(position){
    eye=position;
    count=0;
    if(!eye||eye.y>27||eye.y<1)return 0;
    top.fill(0);bottom.fill(0);
    const a=floor(eye.x/cell),b=floor(eye.z/cell);
    for(let i=a-2;i<=a+2;i++)for(let j=b-2;j<=b+2;j++){
      const items=blocks.get(i*4096+j);
      if(items)for(let k=0;k<items.length;k++)trace(items[k]);
    }
    return count;
  }

  function blocked(box){
    const a=box.min,b=box.max;
    return covered(a.x,a.y,a.z,b.x,b.y,b.z);
  }

  function covered(minX,minY,minZ,maxX,maxY,maxZ){
    if(!count)return false;
    const x0=minX-eye.x-drift,z0=minZ-eye.z-drift,x1=maxX-eye.x+drift,z1=maxZ-eye.z+drift;
    const dx=max(0,x0,-x1),dz=max(0,z0,-z1);
    const distance2=dx*dx+dz*dz;
    // Outside the near shadow and water-reflection footprints.
    if(distance2<162*162)return false;
    const d=Math.sqrt(distance2);
    const high=max(0,maxY-eye.y+1.052+drift)/d,low=max(0,eye.y-minY+.607+drift)/d;
    // Only the two tangent corners bound the angular interval. Above the
    // X axis the angle decreases toward +X. Below it the order reverses.
    // A rectangle straddling the axis uses both ends of its near face.
    const near=x1<0?x1:x0;
    const a=z0>0?x1:z1<0?x0:near;
    const b=z0>0?x0:z1<0?x1:near;
    const first=floor(atan2(a>0?z0:z1,a)*sector);
    const id=first&mask;
    if(top[id]<=high||bottom[id]<=low)return false;
    let last=ceil(atan2(b>0?z1:z0,b)*sector);
    if(last<first)last+=n;
    for(let i=first+1;i<last;i++){
      const k=i&mask;
      if(top[k]<=high||bottom[k]<=low)return false;
    }
    return true;
  }
  return {line,rectangle,blocked,covered,update,drift};
}
