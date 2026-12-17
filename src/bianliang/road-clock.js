// A two-tick gap for a wagon 300 m away is imperceptible. Accumulate
// its real simulation time and put it through the usual road solver,
// including gates, crossings, pedestrian yield and vehicle separation.
// Use the full rate in sight, by the player or near a royal procession.
export function roadClock(count){
  const pending=new Float64Array(count);
  return (i,dt,tick,v,camera,hero,cordon)=>{
    if(!camera&&!pending[i])return dt;
    const total=pending[i]+dt;
    if(dt>0&&total<.08&&(tick+i)%3!==0&&camera&&
        (camera.x-v.curX)**2+(camera.z-v.curZ)**2>305**2&&
        (!hero||(hero.x-v.curX)**2+(hero.z-v.curZ)**2>67**2)&&
        !(cordon?.active&&Math.abs(v.curX)<59&&v.curZ>cordon.zMin-24&&v.curZ<cordon.zMax+24)){
      pending[i]=total;
      return -1;
    }
    const step=Math.min(total,.12);
    pending[i]=total-step;
    return step;
  };
}

// A gate affects a tiny fraction of the capital. Build a broad phase for
// the closed gates, then keep the complete live test at the jamb itself.
export function gateApproaches(gates){
  const cells=new Map(),empty=[];
  const pitch=128,margin=12;
  const key=(i,j)=>(i+2048)*4096+j;
  function update(){
    if(gates.length<3)return;
    for(const list of cells.values())list.length=0;
    for(const g of gates){
      const pad=(g.stopDistance??g.gateD*.5)+margin;
      const w=g.clearHalf+1.5;
      const rx=g.alongX?w:pad,rz=g.alongX?pad:w;
      const x0=Math.floor((g.gx-rx)/pitch),x1=Math.floor((g.gx+rx)/pitch);
      const z0=Math.floor((g.gz-rz)/pitch),z1=Math.floor((g.gz+rz)/pitch);
      for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){
        const k=key(i,j);
        let list=cells.get(k);
        if(!list)cells.set(k,list=[]);
        list.push(g);
      }
    }
  }
  function near(x,z,clearance){
    if(gates.length<3||clearance>margin)return gates;
    return cells.get(key(Math.floor(x/pitch),Math.floor(z/pitch)))||empty;
  }
  return {update,near};
}
