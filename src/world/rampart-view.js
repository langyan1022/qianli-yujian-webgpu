// Clip only against the uninterrupted solid part of a wall. Each opening
// (including a sluice) separates two records. A building is kept unless
// the entire box projects *inside one* of those rectangles. Walking on
// top of the wall or flying above it disables that rectangle.
export function rampartView(segments,maxReach=525,{piers=[],drift=1.12}={}) {
  const walls=[];
  for(const {x0,x1,z0,z1,walkTopY,baseBot} of segments){
    if(x0!==x1&&z0!==z1)continue;
    const x=x0===x1;
    const a=x?z0:x0,b=x?z1:x1;
    const at=x?x0:z0;
    let lo=Math.min(a,b),hi=Math.max(a,b),top=walkTopY,bottom=baseBot;
    // Match the outer end only. A return across an opening or on a
    // perpendicular face can never close a portal. Keep the shared height.
    for(const p of piers){
      if(p.alongX===x||p.at!==at)continue;
      if(p.outer===lo&&p.inner<lo)lo=p.inner;
      else if(p.outer===hi&&p.inner>hi)hi=p.inner;
      else continue;
      bottom=Math.max(bottom,p.baseBot);
      top=Math.min(top,p.walkTopY);
    }
    walls.push({x,at,lo:lo+.21,hi:hi-.21,bottom:bottom+.08,top:top-.26});
  }
  // Project the four edges once per camera position. Each wall defines
  // a widening shadow volume. The near end of a box limits a diverging
  // edge and the far end limits a converging edge.
  const e=drift;
  const acrossX=[],acrossZ=[];
  const lower=(delta,d)=>delta/(delta<0?d+e:d-e);
  const upper=(delta,d)=>delta/(delta>0?d+e:d-e);
  function update(position){
    const eye=position;
    acrossX.length=acrossZ.length=0;
    if(!eye)return false;
    for(const w of walls){
      if(eye.y<=w.bottom+1.17||eye.y>=w.top-.12)continue;
      const d=w.at-(w.x?eye.x:eye.z);
      if(Math.abs(d)<3.5||Math.abs(d)>maxReach)continue;
      const distance=Math.abs(d),origin=w.x?eye.z:eye.x;
      if(origin<w.lo-maxReach||origin>w.hi+maxReach)continue;
      w.side=Math.sign(d);
      w.l=lower(w.lo-origin+e,distance);
      w.h=upper(w.hi-origin-e,distance);
      w.b=lower(w.bottom-eye.y+e,distance);
      w.t=upper(w.top-eye.y-e,distance);
      (w.x?acrossX:acrossZ).push(w);
    }
    return !!(acrossX.length||acrossZ.length);
  }
  function inside(list,along,depth,left,right,bottom,top){
    for(let i=0;i<list.length;i++){
      const w=list[i],behind=(along-w.at)*w.side;
      const near=behind-depth;
      if(near<=0)continue;
      const far=behind+depth;
      if(left>w.lo+w.l*(w.l<0?near:far)&&right<w.hi+w.h*(w.h>0?near:far)&&
        top<w.top+w.t*(w.t>0?near:far)&&bottom>w.bottom+w.b*(w.b<0?near:far))return true;
    }
    return false;
  }
  function covered(x,y,z,rx,ry,rz){
    // Allow for motion of both the eye and the furthest edge before
    // the next visibility pass. Keep touching faces and narrow gaps.
    const bottom=y-ry,top=y+ry;
    return inside(acrossX,x,rx+e,z-rz-2*e,z+rz+2*e,bottom,top) ||
      inside(acrossZ,z,rz+e,x-rx-2*e,x+rx+2*e,bottom,top);
  }
  function blocked(box){
    const {min:a,max:b}=box;
    return covered((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,
      (b.x-a.x)*.5,(b.y-a.y)*.5,(b.z-a.z)*.5);
  }
  return {update,covered,blocked};
}
