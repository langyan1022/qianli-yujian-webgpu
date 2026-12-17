// Keep the nearest moving hulls. Resolve their direction on the CPU
// rather than deriving it from screen position or the order of the fleet.
export function riverWakes(uniforms){
  const centres=uniforms.uBoatRipples?.value;
  const headings=uniforms.uBoatHeadings?.value;
  if(!centres||!headings)return ()=>{};
  const n=centres.length;
  const rank=new Float32Array(n),near=new Array(n);
  return (boats,x,z)=>{
    rank.fill(230**2);
    near.fill(null);
    for(const b of boats){
      const g=b.group;
      if(!g.visible||b.kind==='mooredCreek'||!(g.userData.speed>.075))continue;
      const d=(g.position.x-x)**2+(g.position.z-z)**2;
      if(d>=rank[n-1])continue;
      let j=n-1;
      while(j>0&&d<rank[j-1]){
        rank[j]=rank[j-1];
        near[j]=near[j-1];
        j--;
      }
      rank[j]=d;near[j]=b;
    }
    for(let i=0;i<n;i++){
      const b=near[i];
      if(!b){
        centres[i].set(0,0,1,0);
        headings[i].set(0,1,0,0);
        continue;
      }
      const g=b.group,s=g.scale.x,a=g.rotation.y;
      const fade=Math.min(1,(230-Math.sqrt(rank[i]))/64);
      const thrust=Math.min(1,g.userData.speed*.478)*fade;
      // Signed curvature of the ellipse, measured per hull unit. Bend
      // the disturbed water behind a turn instead of rotating it rigidly.
      const turn=b.kind==='lakeOrbit'?Math.sign(b.speed)*b.rx*b.rz*s/
        Math.hypot(b.rx*Math.sin(b.angle),b.rz*Math.cos(b.angle))**3:0;
      centres[i].set(g.position.x,g.position.z,1/s,thrust);
      headings[i].set(-Math.sin(a),-Math.cos(a),turn,(g.userData.travel??0)/s);
    }
  };
}
