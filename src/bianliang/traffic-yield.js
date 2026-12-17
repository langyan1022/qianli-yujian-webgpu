import {sampleArcPolyline} from '../bianliang-traffic-graph.js';
import {trafficGap, yieldPace} from '../world/traffic-contacts.js';

// The night gates and the intersection solver can request a reverse
// manoeuvre. Sweep that short segment too, not just its final axle.
export function clearToReverse(v,p,backDist,scratch) {
  if (!p) return true;
  const n=Math.ceil((v.dist-backDist)/.22);
  let prev=trafficGap(v,v.curX,v.curZ,v.ux,v.uz,p);
  for(let i=1;i<=n;i++){
    const q=sampleArcPolyline(v.poly,v.dist+(backDist-v.dist)*i/n,scratch,v.segIdx);
    const gap=trafficGap(v,q.x,q.z,q.ux,q.uz,p);
    if(gap<.18 && gap<prev-.0001)return false;
    prev=gap;
  }
  return true;
}

export function nearbyWalker(v,p,surfaceAt) {
  if(!(p?.active||p?.onFoot) || (v.curX-p.x)**2+(v.curZ-p.z)**2>18**2) return null;
  const dy=p.y-surfaceAt(v.curX,v.curZ);
  return dy> -1.51 && dy<2.84 ? p : null;
}

export function cityPace(v,p,speed,dt,scratch) {
  if(!p && (v.roadPace??1)===1)return 1;
  const safe = p && speed>0 ? yieldPace(v,p,speed,t=>
    sampleArcPolyline(v.poly,v.dist+t*speed,scratch,v.segIdx)
  ) : 1;
  v.roadPace = safe<.021 ? 0 : Math.min(safe,(v.roadPace??1)+dt*1.26);
  return v.roadPace;
}
