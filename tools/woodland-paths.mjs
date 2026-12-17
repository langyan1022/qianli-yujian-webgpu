// The GPU forest is loaded after the villagers start walking. Include
// their out-and-back routes in both the offline layout and the audit.
// Each station has its own walk. Never link the end of one to the next.
export function sampleVillagePaths(villagers,spacing,visit) {
  if(!(spacing>0&&Number.isFinite(spacing)))throw new RangeError('Invalid path sampling distance');
  let paths=0,samples=0;
  for(const actor of villagers){
    const {path}=actor.userData;
    if(!path)continue;
    for(const {points} of path.stations??[path]){
      if(!points?.length)continue;
      const id=paths++;
      const [x,y,z]=points[0];
      visit(x,y,z,actor,id);
      samples++;
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];
        const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
        const steps=Math.ceil(Math.hypot(dx,dz)/spacing);
        for(let j=1;j<=steps;j++){
          const u=j/steps;
          visit(a[0]+dx*u,a[1]+dy*u,a[2]+dz*u,actor,id);
          samples++;
        }
      }
    }
  }
  return {paths,samples};
}
