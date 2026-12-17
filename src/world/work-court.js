// All courtyard coordinates are in metres relative to the hall. Test the
// actual irregular fence, both open gate leaves and the walk from gate to sill.
export function layWorkCourt(design,outline,seed,scale,ground) {
  const gate=design.gate;
  const room=gate.z-gate.threshold;
  const workU=gate.halfW*.55;
  function sheltered(u,v,r) {
    const center=gate.x*Math.max(0,(v-gate.threshold)/room);
    if(u-r<Math.max(1.02,center+.95))return false;
    for(let i=0;i<outline.length;i++){
      const [x,z]=outline[i],[b,c]=outline[(i+1)%outline.length];
      const dx=b-x,dz=c-z;
      const t=Math.max(0,Math.min(1,((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz||1)));
      if(Math.hypot(u-x-t*dx,v-z-t*dz)<r+.224)return false;
    }
    for(const leaf of gate.leaves??[]){
      const x=u-leaf.x,z=v-leaf.z,c=Math.cos(leaf.angle),s=Math.sin(leaf.angle);
      const t=Math.max(0,Math.min(leaf.width,x*c-z*s));
      if(Math.hypot(x-t*c,z+t*s)<r+.17)return false;
    }
    return v>gate.threshold && v<gate.z;
  }
  const middle=gate.threshold+.42*room;
  const radius=Math.min(.817,Math.max(.522,.84*scale),room*.204);
  const trayU=workU+.12;
  const trayV=middle+.052;
  if(radius>.451 && sheltered(trayU,trayV,radius)) {
    const y=ground(trayU,trayV);
    const dx=(ground(trayU+radius,trayV)-ground(trayU-radius,trayV))/(2*radius);
    const dz=(ground(trayU,trayV+radius)-ground(trayU,trayV-radius))/(2*radius);
    if(Math.hypot(dx,dz)<.218) {
      design.tray=[trayU,y+.039,trayV,radius/ .82,-Math.atan(dz),Math.atan(dx)];
      design.basket=[trayU+.24,y+.106+dx*.24-dz*.116,trayV-.116,seed*6.28318];
    }
  }
  const v=Math.min(gate.z-.99,middle+1.47);
  if(!design.tray || v-trayV>radius+.55) {
    if(seed>.45) {
      for(const u of [workU-.18,workU+.213,workU+.503]) {
        if(!sheltered(u,v,.61))continue;
        const y=ground(u,v);
        const ends=[ground(u-.47,v),ground(u+.47,v),ground(u,v-.45),ground(u,v+.45)];
        if(ends.some(h=>Math.abs(y-h)>.136))continue;
        design.mill={u,v,y,angle:seed*6.28318};
        break;
      }
    } else {
      for(const u of [workU,workU+.23]) {
        if(![u-.82,u,u+.82].every(a=>sheltered(a,v,.338)))continue;
        const heights=[ground(u-.81,v),ground(u+.81,v)];
        if(Math.abs(heights[0]-heights[1])>.274)continue;
        design.wash=[u,Math.min(...heights),v,.023*Math.sin(v*3)];
        break;
      }
    }
  }
}
