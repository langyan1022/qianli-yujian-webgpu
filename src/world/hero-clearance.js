import { deckSoffit } from './trail-deck.js';

// Swept eye and head contacts use the same 24 m grid as locomotion.
// Test the segment in each box's own frame, including yawed door leaves.
const {min,max,abs,floor,hypot}=Math;
export const STANDING_CLEARANCE=1.856;
const EPS=1e-8;

// A gap between two axles can fit the player's centre but leave no way
// out. Prefer a nearby spot with room for the first stride. Stay on the
// same continuous surface and never search through railings or across water.
export function landingBesideActors(x,altitude,z,yaw,ground,water,wall,contact){
  // Sample every column from the incoming flight height, exactly as the
  // mode change does. A clear path under a deck isn't a landing on top.
  const y=ground(x,z,altitude);
  if(!contact(x,y,z,.54)?.hit)return {x,z};
  const sx=Math.sin(yaw),sz=-Math.cos(yaw);
  function floorAt(u,v){
    const h=ground(u,v,altitude);
    if(!Number.isFinite(h)||abs(h-y)>.95||water(u,v,altitude)||wall(u,v,h))return NaN;
    return h;
  }
  let reserve;
  for(const distance of [.72,1.28,1.86,2.36,2.95]){
    const steps=Math.ceil(distance/.31);
    // Try stepping off the traffic lane first, then fill in the diagonals.
    for(const turn of [-3,3,0,-2,2,-4,4,-1,1,-5,5,6]){
      const a=yaw+turn*Math.PI/6;
      const dx=distance*Math.sin(a),dz=-distance*Math.cos(a);
      const u=x+dx,v=z+dz,h=floorAt(u,v);
      if(!Number.isFinite(h)||contact(u,h,v,.54)?.hit)continue;
      let prev=y;
      for(let j=1;j<steps;j++){
        const foot=floorAt(x+dx*j/steps,z+dz*j/steps);
        if(!Number.isFinite(foot)||abs(foot-prev)>.4){prev=NaN;break;}
        prev=foot;
      }
      if(!Number.isFinite(prev)||abs(h-prev)>.4)continue;
      reserve??={x:u,z:v};
      let clear=true;
      for(let j=1;j<=3;j++){
        const px=u+.36*j*sx,pz=v+.36*j*sz,py=floorAt(px,pz);
        if(!Number.isFinite(py)||contact(px,py,pz,.4)?.hit){clear=false;break;}
      }
      if(clear)return {x:u,z:v};
    }
  }
  return reserve;
}

// Project nearby faces onto the player's local axes, retaining room for
// the width of a moving sleeve or hem. A turned corner has a diagonal
// contact normal. Ignore treads, decking and ceilings above the shoulders.
export function garmentSpace(sim,p,room){
  room.ahead=room.behind=room.left=room.right=2;
  if(!sim.boxGrid)return;
  const [x,y,z]=p.position;
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  const cell=sim.boxCellSize||24;
  // The grid inserts each box with a 1.5 m margin.
  const bucket=sim.boxGrid.get(floor(x/cell)+','+floor(z/cell));
  if(!bucket)return;
  for(const b of bucket){
    if(b.isBridgeDeck||b.min[1]>y+1.49||b.max[1]<y+.35||
       x<b.min[0]-1.39||x>b.max[0]+1.39||z<b.min[2]-1.39||z>b.max[2]+1.39)continue;
    let dx,dz;
    if(b.type==='obb'){
      const u=b.cx-x,v=b.cz-z;
      const a=u*b.cos-v*b.sin,h=u*b.sin+v*b.cos;
      const px=a-max(-b.hx,min(b.hx,a)),pz=h-max(-b.hz,min(b.hz,h));
      dx=px*b.cos+pz*b.sin;dz=pz*b.cos-px*b.sin;
    }else{
      dx=max(b.min[0],min(b.max[0],x))-x;
      dz=max(b.min[2],min(b.max[2],z))-z;
    }
    const dist=hypot(dx,dz);
    if(dist<.01||dist>=1.39)continue;
    const back=(dz*c-dx*s)/dist,side=(dx*c+dz*s)/dist;
    const extent=dist-.29*abs(side);
    if(back>.04)room.behind=min(room.behind,extent/back);
    if(back<-.04)room.ahead=min(room.ahead,-extent/back);
    if(side>.04)room.right=min(room.right,(dist-.267*abs(back))/side);
    if(side<-.04)room.left=min(room.left,(dist-.267*abs(back))/-side);
  }
}

function obbTime(b,x,y,z,dx,dy,dz,r,stop){
  let hx,hz,base=b.min[1],top=b.max[1];
  if(b.type==='obb'){
    const u=x-b.cx,v=z-b.cz,a=dx,c=dz;
    x=u*b.cos-v*b.sin;
    z=v*b.cos+u*b.sin;
    dx=a*b.cos-c*b.sin;
    dz=c*b.cos+a*b.sin;
    hx=b.hx+r;
    hz=b.hz+r;
    if(b.deck){
      // Shear the camera ray into the sloped board's frame before clipping.
      y-=z*b.deck.grade;
      dy-=dz*b.deck.grade;
      const pad=Math.abs(b.deck.grade)*r;
      base=b.deck.top-b.deck.depth-pad;
      top=b.deck.top+pad;
    }
  }else{
    x-=(b.min[0]+b.max[0])*.5;
    z-=(b.min[2]+b.max[2])*.5;
    hx=(b.max[0]-b.min[0])*.5+r;
    hz=(b.max[2]-b.min[2])*.5+r;
  }
  let enter=0,leave=stop;
  for(let axis=0;axis<3;axis++){
    const d=axis===0?dx:axis===1?dy:dz;
    const o=axis===0?x:axis===1?y:z;
    const lo=axis===0?-hx:axis===1?base-r:-hz;
    const hi=axis===0?hx:axis===1?top+r:hz;
    if(abs(d)<EPS){if(o<lo||o>hi)return stop;continue;}
    const a=(lo-o)/d,c=(hi-o)/d;
    enter=max(enter,min(a,c));
    leave=min(leave,max(a,c));
    if(enter>leave)return stop;
  }
  return enter;
}

// A jump at rest cannot be resolved by wall sliding. Stop the upward part
// at the underside of the nearest lintel before integration and leave xz intact.
export function headLimit(sim,x,z,feet,r=.42){
  const cell=sim.boxCellSize||24;
  let limit=sim.overheadAt?.(x,z,feet)??Infinity;
  if(!sim.boxGrid)return limit-STANDING_CLEARANCE-.012;
  for(let u=floor((x-r)/cell);u<=floor((x+r)/cell);u++){
    for(let v=floor((z-r)/cell);v<=floor((z+r)/cell);v++){
      const list=sim.boxGrid.get(u+','+v);
      if(!list)continue;
      for(const b of list){
        let y=b.min[1];
        if((b.isBridgeDeck&&!b.deck)||y>=limit||
          x<=b.min[0]-r||x>=b.max[0]+r||z<=b.min[2]-r||z>=b.max[2]+r)continue;
        if(b.type==='obb'){
          const a=x-b.cx,c=z-b.cz;
          const localZ=c*b.cos+a*b.sin;
          if(abs(a*b.cos-c*b.sin)>=b.hx+r||abs(localZ)>=b.hz+r)continue;
          if(b.deck)y=deckSoffit(b,localZ,r);
        }
        if(y>=feet+1.47)limit=min(limit,y);
      }
    }
  }
  return limit-STANDING_CLEARANCE-.012;
}

// When the follow boom folds against a wall, hide the local body before the
// lens enters the hair or cloak. Leave extra space on the way back out.
export function insideRider(lens,position,hidden=false){
  const dx=lens.x-position[0],dz=lens.z-position[2];
  return lens.y<position[1]+2.12 && dx*dx+dz*dz<(hidden?.87:.69)**2;
}

// Clip both the desired and damped camera endpoints. Long booms used to
// sample at fixed intervals and jumped clear across a thin wall near the eye.
export function clipBoom(sim,x,y,z,end,r=.19){
  if(!sim.boxGrid)return end;
  const dx=end.x-x,dy=end.y-y,dz=end.z-z;
  const len=hypot(dx,dy,dz);
  if(len<EPS)return end;
  const cell=sim.boxCellSize||24;
  const x0=min(x,end.x)-r,x1=max(x,end.x)+r;
  const z0=min(z,end.z)-r,z1=max(z,end.z)+r;
  const y0=min(y,end.y)-r,y1=max(y,end.y)+r;
  let nearest=1;
  if(x1-x0>cell*5||z1-z0>cell*5)return end;
  for(let u=floor(x0/cell);u<=floor(x1/cell);u++){
    for(let v=floor(z0/cell);v<=floor(z1/cell);v++){
      const list=sim.boxGrid.get(u+','+v);
      if(!list)continue;
      for(const b of list){
        if(x1<b.min[0]||x0>b.max[0]||z1<b.min[2]||z0>b.max[2]||
          y1<b.min[1]||y0>b.max[1])continue;
        nearest=obbTime(b,x,y,z,dx,dy,dz,r,nearest);
        if(nearest===0)break;
      }
    }
  }
  if(nearest<1){
    const t=max(0,nearest-.026/len);
    end.set(x+dx*t,y+dy*t,z+dz*t);
  }
  return end;
}
