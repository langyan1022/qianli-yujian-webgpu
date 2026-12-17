import {pier} from './ferry-plan.js';

const {sin,cos,PI,hypot}=Math;
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=x=>Math.min(1,Math.max(0,x));
const coast=.79;
const turnRadius=4.61;

export function nearLane(x,z,route,r){
  const {from:[a,b],to:[u,v]}=route;
  const t=clamp(((x-a)*(u-a)+(z-b)*(v-b))/((u-a)**2+(v-b)**2||1));
  return (x-lerp(a,u,t))**2+(z-lerp(b,v,t))**2<r*r;
}

// These are reserved corridors, not static collision boxes. A passenger
// may still walk through the pavilion and out to the mooring.
export function ferryTraffic(ground,piers,routes){
  const corridors=piers.map(p=>({
    from:[p.x,p.z],to:[p.x+p.s*p.d,p.z+p.c*p.d],radius:2.137,
  }));
  for(const r of routes){
    ferryMotion(r,0);
    corridors.push({from:r.from,to:r.to,radius:4.754});
  }
  for(const l of corridors){
    l.xMin=Math.min(l.from[0],l.to[0])-l.radius;
    l.xMax=Math.max(l.from[0],l.to[0])+l.radius;
    l.zMin=Math.min(l.from[1],l.to[1])-l.radius;
    l.zMax=Math.max(l.from[1],l.to[1])+l.radius;
  }
  ground.nearFerry=(x,z,r=0)=>{
    for(const l of corridors){
      if(x<l.xMin-r||x>l.xMax+r||z<l.zMin-r||z>l.zMax+r)continue;
      if(nearLane(x,z,l,r+l.radius))return true;
    }
    return false;
  };
}

// A safe course has to clear the hull on both sides as well as its
// centre. Only the ends need space for a full turn.
export function passageClear(from,to,ground,occupied){
  const dx=to[0]-from[0],dz=to[1]-from[1],length=hypot(dx,dz);
  const a=dz/length,b=-dx/length,steps=Math.ceil(length/1.47);
  const free=(x,z)=>ground(x,z)<-.221&&!ground.nearFishingWharf?.(x,z,1.42);
  for(const p of [from,to]){
    for(let j=0;j<16;j++){
      const t=j*PI/8;
      if(!free(p[0]+turnRadius*cos(t),p[1]+turnRadius*sin(t)))return false;
    }
  }
  for(let k=0;k<=steps;k++){
    const x=lerp(from[0],to[0],k/steps),z=lerp(from[1],to[1],k/steps);
    if(!free(x,z)||!free(x+a*1.689,z+b*1.689)||!free(x-a*1.689,z-b*1.689))return false;
    if(occupied?.(x,z))return false;
  }
  return true;
}

const angles=[0];
for(const angle of [.219,.42,.664,.942,1.131,.107,.317,.534,.791,1.026,1.239,.053,.159,.269,.378,.479,.591,.722,.868,1.077]){
  angles.push(angle,-angle);
}

// Starting at a usable jetty, survey the first *continuous* stretch of
// water. A few metres of shallows belong under the opposite pier, never
// inside the sailing route. Do not continue the search through an island.
export function oppositeBank(p,{ground,boats,blocked,piers,shuttles}){
  const {tipX:x,tipZ:z,dirX,dirZ}=p;
  const from=[x+dirX*7.375,z+dirZ*7.375];
  const vessels=boats.filter(o=>{
    const b=o.position;
    return o!==p.mooredBoat&&Math.abs(x-b.x)<430&&Math.abs(z-b.z)<430;
  });
  const guard=ground.collisionGuard;
  function occupied(x,z){
    if(guard?.pointInObstacle(x,z,2.6,'all'))return true;
    for(const b of vessels)if((b.position.x-x)**2+(b.position.z-z)**2<8.32**2)return true;
    return shuttles.some(route=>nearLane(x,z,route,9));
  }
  // Try a direct course, then fan out from the normal. A finer pass
  // between rejected rays can find a gap between an islet and a wharf.
  for(const turn of angles){
    const s=dirX*cos(turn)+dirZ*sin(turn),c=dirZ*cos(turn)-dirX*sin(turn);
    const at=d=>[from[0]+s*d,from[1]+c*d];
    let lastWet=0,dry=0;
    for(let k=2;k<=390;k+=2){
      const [a,b]=at(k),y=ground(a,b);
      if(y<-.223)lastWet=k;
      else if(y>=coast){dry=k;break;}
      if(k-lastWet>23)break;
    }
    if(!dry||lastWet<58)continue;
    const [shoreX,shoreZ]=at(dry);
    if(ground(shoreX,shoreZ)>1.64||blocked(shoreX,shoreZ))continue;
    if(guard?.pointInObstacle(shoreX,shoreZ,4.4,'all'))continue;
    if(piers.some(o=>hypot(o.shoreX-shoreX,o.shoreZ-shoreZ)<82))continue;
    const level=k=>ground(...at(dry+k));
    if(level(3)<.742||level(7)<.821||level(7)>3.01||level(15)<.789)continue;
    // Allow an uphill approach. A steep crossfall leaves a shoulder of
    // the stone steps buried and a drop on the other side.
    const side=(v,t)=>ground(shoreX+s*v+c*t,shoreZ+c*v-s*t);
    if(Math.abs(side(6.5,1.53)-side(6.5,-1.53))>.867)continue;
    const end=Math.min(lastWet-5.98,dry-11.64);
    if(dry-end>31.42)continue;
    const [tipX,tipZ]=at(end);
    if(guard?.segmentHitsObstacle(shoreX,shoreZ,tipX,tipZ,2.88,'all'))continue;
    const to=at(end-7.375);
    if(!passageClear(from,to,ground,occupied))continue;
    return {shoreX,shoreZ,tipX,tipZ,from,to,length:end-7.375};
  }
}

// First brake and turn towards the landing. Ease in bow first, hold
// alongside, then back clear before making the turn for the return leg.
// All positions come from the timetable, so culling cannot lose a stop.
const shift=1.857,glide=3.827,wait=8.261,turn=6.069;
const mooringTime=shift+2*glide+wait+turn;
function closeAlongside(route,p,heading,sec){
  const {boat}=route;
  const offset=Math.atan2(sin(p.yaw-heading),cos(p.yaw-heading));
  const ahead=(sec-shift)/glide;
  const back=(sec-shift-glide-wait)/glide;
  const rotate=(sec-shift-2*glide-wait)/turn;
  const ease=t=>.5-.5*cos(PI*clamp(t));
  const push=ease(ahead)-ease(back);
  const d=(boat.position.x-p.x)*p.s+(boat.position.z-p.z)*p.c;
  const along=push*(d-p.d-pier.bow-4.05*boat.scale.x-.286);
  boat.position.x-=p.s*along;
  boat.position.z-=p.c*along;
  boat.rotation.y=heading+offset*ease(sec/shift)+(PI-offset)*ease(rotate);
  route.waiting=ahead>=1&&back<=0;
  route.berth=route.waiting?p:null;
}

// Constant-speed middle, cosine acceleration at both ends, time to
// unload and turn in the turning basin. The skiff bow faces local -Z.
export function ferryMotion(route,dt){
  const {from,to,boat,linearSpeed:speed,routeLen:length,phase}=route;
  const ramp=2.137,run=length/speed+ramp;
  const leg=run+(route.endDock?mooringTime:7.416);
  const cycle=leg+run+(route.startDock?mooringTime:7.416);
  if(route.elapsed==null){
    const initial=length*(1+sin(phase))*.5;
    route.elapsed=(cos(phase)<0?leg+(length-initial)/speed:initial/speed)+ramp*.5;
  }
  route.elapsed+=dt;
  const laps=Math.floor(route.elapsed/cycle),clock=route.elapsed-laps*cycle;
  const n=laps*2+(clock>=leg?1:0),t=clock>=leg?clock-leg:clock,remaining=run-t;
  const rampAt=x=>speed*.5*(x-sin(PI*x/ramp)*ramp/PI);
  const travel=t<ramp?rampAt(t):remaining<0?length:remaining<ramp?length-rampAt(remaining):speed*(t-.5*ramp);
  const fraction=n%2?1-travel/length:travel/length;
  const u=clamp((t-run-2.237)/4.564);
  const turn=u*u*(3-2*u);
  boat.position.x=lerp(from[0],to[0],fraction);
  boat.position.z=lerp(from[1],to[1],fraction);
  boat.rotation.y=Math.atan2(from[0]-to[0],from[1]-to[1])+PI*(n+turn);
  boat.userData.ferrySpeed=speed;
  boat.userData.travel=n*length+travel;
  route.waiting=t>=run;
  route.berth=null;
  const dock=n%2?route.startDock:route.endDock;
  if(dock&&route.waiting)closeAlongside(route,dock,Math.atan2(from[0]-to[0],from[1]-to[1])+PI*n,t-run);
  route.covered=travel;
  route.wake=clamp(remaining*.687)*clamp(t*.668);
}
