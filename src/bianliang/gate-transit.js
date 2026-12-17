// The full carriage, including the draught animal, has to leave the
// swept area of both leaves before they can turn. Shut the road to new
// journeys first. A cart already between the jambs keeps its right of way.
const usable=.982;
function inside(g,a){
  const dx=Math.abs(a.curX-g.gx),dz=Math.abs(a.curZ-g.gz);
  const across=g.alongX?dx:dz;
  const along=g.alongX?dz:dx;
  return across<=g.clearHalf+1.5&&along<=g.stopDistance+(a.halfLen??0)+2.32;
}

export function roadGates(graph,vehicles,walkers,dogs){
  const ids=new Set(graph.edges.flatMap(e=>e.gateIds));
  const agents=vehicles.concat(walkers.filter(a=>a.isGraph),dogs.filter(a=>a.motion==='graph'));
  return function updateGate(g,main,side,hero){
    if(!ids.has(g.id)){
      g.applyOpen(main,side,hero);
      return;
    }
    if(!g.crossing){
      g.crossing=new Set();
      g.stopDistance=Math.max(g.gateD*.5,g.clearHalf-.24*g.gateD+.62);
    }
    if(main<usable){
      if(!g.roadStop&&g.currentOpen>=usable){
        for(const a of agents)if(inside(g,a))g.crossing.add(a);
      }
      g.roadStop=true;
      if(g.crossing.size){
        for(const a of g.crossing)if(!inside(g,a))g.crossing.delete(a);
        if(g.crossing.size)return;
      }
    }else{
      g.crossing.clear();
    }
    g.applyOpen(main,side,hero);
    g.roadStop=g.currentOpen<usable||main<usable;
  };
}

// The two public side bays of Zhuque Gate stay open at night. The outer
// edge of the imperial ditch and the folded inner door squeeze the cart
// lane. Approach the opening gradually with ample room for the hind axle.
export function addZhuqueApproach(pts,segment,agentType){
  if(segment.roadClass!=='yujie')return;
  const at=740;
  if((segment.az-at)*(segment.bz-at)>=0)return;
  const inset=agentType==='carriage'?2.15:agentType==='rider'?1.13:agentType==='donkey'?.28:0;
  if(!inset)return;
  const {ax,uz}=segment;
  for(let k=-9;k<=9;k++){
    const d=k*4;
    const t=Math.min(1,Math.max(0,(36-Math.abs(d))/24));
    pts.push([ax+Math.sign(ax)*inset*(3-2*t)*t*t,at+uz*d]);
  }
}
