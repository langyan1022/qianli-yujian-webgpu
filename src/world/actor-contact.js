// Work in the ground plane. A push from a second stream of pedestrians
// must not undo separation from the first. The nearest free position lies
// on an exposed circle arc or at an intersection of two arc endpoints.
export function actorContact(x, y, z, heroRadius = .34) {
  const circles = [];
  let hit = false;
  function add(px, py, pz, radius, height=1.55) {
    if (y<py-1.55 || y>py+height) return;
    const r=heroRadius+radius, dx=px-x, dz=pz-z, d2=dx*dx+dz*dz;
    if (!(d2 < (r+2.5)**2)) return;
    if (d2<r*r) hit=true;
    circles.push({dx,dz,d2,r:r+.008});
  }
  function solve() {
    if (!hit) return {hit,x,z};
    let best=Infinity, sx=0, sz=0;
    function candidate(u,v) {
      const cost=u*u+v*v;
      if (cost>=best) return;
      for(const c of circles) {
        if ((c.dx-u)**2+(c.dz-v)**2<c.r*c.r-1e-8) return;
      }
      best=cost; sx=u; sz=v;
    }
    for(let i=0;i<circles.length;i++) {
      const a=circles[i];
      const d=Math.sqrt(a.d2);
      if (d<1e-8) candidate(a.r,0);
      else candidate(a.dx*(1-a.r/d),a.dz*(1-a.r/d));
      for(let j=0;j<i;j++) {
        const b=circles[j], vx=b.dx-a.dx, vz=b.dz-a.dz, d2=vx*vx+vz*vz;
        if(d2<1e-10 || d2>(a.r+b.r)**2 || d2<(a.r-b.r)**2)continue;
        const t=(d2+a.r*a.r-b.r*b.r)/(2*d2);
        const h=Math.sqrt(Math.max(0,a.r*a.r/d2-t*t));
        const u=a.dx+t*vx, v=a.dz+t*vz;
        candidate(u-vz*h,v+vx*h);
        candidate(u+vz*h,v-vx*h);
      }
    }
    return {hit,x:x+sx,z:z+sz};
  }
  return {x,z,add,solve};
}
