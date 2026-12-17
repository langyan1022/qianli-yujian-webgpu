import {streetPoint, townAxle} from './town-traffic.js';

// One spatial lookup per shared path during setup. Wait only at places
// where a footpath actually traverses the carriageway.
export function streetIndex(avenues) {
  const tiles=new Map();
  const key=(x,z)=>Math.floor(x/12)*65536+Math.floor(z/12);
  for(const street of avenues) {
    const {stride,points}=street.path;
    for(let i=1;i<points.length-1;i++) {
      const d=(i-1)*stride;
      if(d<street.a-3 || d>street.b+3)continue;
      const {x,z}=points[i];
      const tx=points[i+1].x-points[i-1].x,tz=points[i+1].z-points[i-1].z;
      const len=Math.hypot(tx,tz)||1;
      const p={x,z,street,tx:tx/len,tz:tz/len,end:d<street.a+4||d>street.b-4};
      for(let s=-1;s<=1;s++)for(let k=-1;k<=1;k++) {
        const slot=key(x+k*12,z+s*12);
        if(!tiles.has(slot))tiles.set(slot,[]);
        tiles.get(slot).push(p);
      }
    }
  }
  return (x,z)=>tiles.get(key(x,z))??[];
}

function locateCrossings(path,nearby) {
  const crossings=[];
  for(let i=1;i<path.pts.length;i++){
    const [x,z]=path.pts[i-1], [x1,z1]=path.pts[i];
    const dx=x1-x,dz=z1-z;
    for(const p of nearby(x,z)){
      if(Math.abs(x-p.x)>3||Math.abs(z-p.z)>3)continue;
      const cross=p.tx*dz-p.tz*dx;
      const sine=Math.abs(cross)/Math.max(.01,path.cum[i]-path.cum[i-1]);
      if(sine<.62)continue;
      const f=((x-p.x)*p.tz-(z-p.z)*p.tx)/cross;
      if(f<0||f>1 || Math.hypot(x+dx*f-p.x,z+dz*f-p.z)>1.02)continue;
      const d=path.cum[i-1]+(path.cum[i]-path.cum[i-1])*f;
      if(crossings.some(c=>Math.abs(c.d-d)<6))continue;
      const margin=(p.end?5:3.55)/sine;
      crossings.push({d,margin,street:p.street});
    }
  }
  return crossings;
}

export function planFootpaths(crowds,pairs,avenues,vehicles,guard){
  const nearby=streetIndex(avenues);
  const traffic=new Map(avenues.map(s=>[s,vehicles.filter(v=>v.street===s)]));
  const plans=new Map();
  const onRoad=(x,z)=>nearby(x,z).some(p=>(x-p.x)**2+(z-p.z)**2<(p.end?4.75:3.34)**2);
  for(const [a,b,ground] of pairs){
    if(!onRoad(a.x,a.z)&&!onRoad(b.x,b.z))continue;
    // Keep both neighbours together on a level stretch beside the street.
    for(let k=0;k<160;k++){
      const angle=k*2.4,dist=1.1+.067*k;
      const dx=Math.cos(angle)*dist,dz=Math.sin(angle)*dist;
      const clear=p=>!onRoad(p.x+dx,p.z+dz)&&!guard?.pointInObstacle(p.x+dx,p.z+dz,.57,'walker');
      if(!clear(a)||!clear(b))continue;
      const y0=ground(a.x+dx,a.z+dz),y1=ground(b.x+dx,b.z+dz);
      if(Math.abs(y1-y0)>.26||Math.abs(a.y-y0)>.6||Math.min(y0,y1)<1.55)continue;
      a.x+=dx;b.x+=dx;a.z+=dz;b.z+=dz;
      a.y=y0;b.y=y1;
      break;
    }
  }
  for(const people of Object.values(crowds)){
    for(const person of people){
      if(!person.moving)continue;
      const {pts}=person;
      if(!plans.has(pts)){
        const zones=locateCrossings(person,nearby);
        for(const zone of zones) zone.line=traffic.get(zone.street);
        plans.set(pts,zones);
      }
      const zones=plans.get(pts);
      if(zones.length){
        person.crossings=zones;
        if(zones.some(z=>z.street.beat<10)){
          person.speed=Math.max(person.speed,1.42+.038*person.phase);
        }
      }
    }
  }
}

// Blend the approach and exit tangents so an offset route does not jump
// across the inside of an alley corner. Turn inwards at a dead end.
export function walkingPoint(person,d,dir) {
  const {totalLen}=person;
  const p=streetPoint(person,d);
  const entry=streetPoint(person,d-1.22);
  const exit=streetPoint(person,d+1.22);
  const sx=exit.x-entry.x,sz=exit.z-entry.z;
  const len=Math.hypot(sx,sz);
  const dx=len>.06?sx/len:p.dx, dz=len>.06?sz/len:p.dz;
  const turnSign=d<totalLen*.5?-1:1;
  const t=Math.min(1,Math.max(0,Math.min(d,totalLen-d)/.69));
  const turn=.5*t*(3-t*t);
  const retreat=person.aboutFace??0;
  const offset=person.lateral+(person.footway?.3*dir*turn*(person.backLane?-1:1):0);
  const x=p.x+.219*(entry.x+exit.x-p.x*2)-dz*offset;
  const z=p.z+.219*(entry.z+exit.z-p.z*2)+dx*offset;
  const yaw=Math.atan2(dx*dir,dz*dir)+retreat*Math.PI+turnSign*dir*(1-turn)*Math.PI*.5;
  return {x,z,yaw,cx:p.x,cz:p.z};
}

function safeToCross(person,zone,t,dir,d) {
  const start=streetPoint(person,d);
  const ahead=zone.line.filter(v=>{
    const {wx,wz}=townAxle(v,t);
    return Math.abs(wx-start.x)<38 && Math.abs(wz-start.z)<38;
  });
  if(!ahead.length)return true;
  if(zone.street.disrupted) {
    const center=walkingPoint(person,zone.d,dir);
    for(const v of ahead) {
      const {wx,wz,yaw}=townAxle(v,t);
      const dx=center.x-wx,dz=center.z-wz;
      if(dx*dx+dz*dz>87)continue;
      const u=dx*Math.sin(yaw)+dz*Math.cos(yaw);
      if(u> -2.49 && u<(v.kind==='rider'?2.73:5.06))return false;
    }
  }
  const duration=Math.min(zone.margin*2+.5,dir>0?person.totalLen-d:d)/person.speed;
  for(let h=0;h<duration+.33;h+=.33){
    const s=Math.min(duration,h);
    const {x,z}=walkingPoint(person,d+dir*s*person.speed,dir);
    for(const v of ahead){
      const {wx,wz,yaw}=townAxle(v,t+s*(v.roadPace??1));
      const rx=x-wx,rz=z-wz;
      if(rx*rx+rz*rz>22)continue;
      const ux=Math.sin(yaw),uz=Math.cos(yaw);
      const lane=Math.abs(rx*uz-rz*ux),along=rx*ux+rz*uz;
      if(v.kind==='rider'){
        if(lane<1.16&&Math.abs(along)<2)return false;
      }else if((lane<1.87&&along>-2.32&&along<2.02)||
        (lane<1.26&&along>=1.24&&along<4.38))return false;
    }
  }
  return true;
}

// Evaluate a crossing only at the kerb. Cache a release time so a paused
// simulation, a second collision query or a slow frame cannot advance twice.
function kerbTime(person,now) {
  const dt=now-(person.lastSeen??-Infinity);
  if(dt===0)return person.travelTime;
  person.lastSeen=now;
  const length=person.totalLen, lap=length*2, speed=person.speed;
  let travel=now-(person.delay??0);
  if(dt>1||dt<0){person.release=null;person.waiting=false;person.retry=false;}
  if(person.release!=null) {
    if(now<person.release){
      person.delay=now-person.travelTime;
      return person.travelTime;
    }
    if(person.retry || person.crossings.some(zone=>zone.street.disrupted)) {
      person.delay=now-person.travelTime;
      person.release=null;
      person.retry=false;
      // Remain visibly at rest through a failed recheck, including the
      // retry frame. Do not blend one isolated frame of forward stride.
      person.waiting=false;
      travel=person.travelTime+dt;
    }else{
      person.waiting=false;
      travel=person.travelTime+now-person.release;
      person.release=null;
      person.travelTime=travel;
      person.delay=now-travel;
      return travel;
    }
  }
  const along=(person.progress+travel*speed)%lap;
  const dir=along<length?1:-1;
  const d=dir>0?along:lap-along;
  for(const zone of person.crossings) {
    const kerb=Math.max(0,Math.min(length,zone.d-dir*zone.margin));
    const over=(d-kerb)*dir;
    if(over<0||over>=zone.margin*2)continue;
    if(dt<=1&&dt>=0&&over>dt*speed+.0001)continue;
    const arrival=now-over/speed;
    let t=dt>1?now:arrival;
    let trial=0;
    const attempts=zone.street.disrupted?1:36;
    for(;trial<attempts;trial++,t+=.32){
      if(safeToCross(person,zone,t,dir,kerb))break;
    }
    if(trial===attempts) {
      person.retry=true;
      t=now+(zone.street.disrupted?.26:2);
    }
    if(t>now) {
      person.release=t;
      person.kerbSince??=Math.max(arrival,now-dt);
      person.waiting=true;
    }
    travel-=Math.min(now,t)-arrival;
    break;
  }
  person.delay=now-travel;
  person.travelTime=travel;
  return travel;
}

// A long obstruction at a shopfront can fill a whole crossing. People
// waiting at the kerb turn back on their own, already cleared footway.
// Changing the travel direction only after the pivot keeps the stride
// clock monotone and the two sides of the walk continuous.
function turnBack(person,now) {
  const time=person.travelTime;
  person.lastSeen=now;
  person.delay=now-time;
  const q=Math.min(1,(now-person.turnStarted)/.89);
  person.aboutFace=q*q*(3-2*q);
  if(q>=1) {
    const lap=2*person.totalLen;
    const d=(person.progress+time*person.speed)%lap;
    person.progress=(person.progress+2*(lap-d))%lap;
    person.turnStarted=null;
    person.backLane=!person.backLane;
    person.aboutFace=0;
    person.release=null;
    person.waiting=false;
    person.retry=false;
    person.kerbSince=null;
  }
  return time;
}

// An unexpected halt invalidates an earlier estimate. Do not rely on
// extrapolating the speed of a stopped wagon after its driver sets off.
export function promenadeTime(person,now) {
  const last=person.travelTime;
  const dt=now-person.lastSeen;
  const travel=person.turnStarted!=null?turnBack(person,now):kerbTime(person,now);
  if(person.waiting)person.kerbSince??=now;
  if(!(dt>0 && dt<=1))return travel;
  const length=person.totalLen;
  const d=(person.progress+travel*person.speed)%(2*length);
  const dir=d<length?1:-1;
  const along=dir===1?d:2*length-d;
  let hold=false;
  let interrupted=false;
  for(const zone of person.crossings){
    if(!zone.street.disrupted || Math.abs(along-zone.d)>zone.margin+.37)continue;
    const {x,z}=walkingPoint(person,along,dir);
    const atEdge=Math.abs(along-zone.d+dir*zone.margin)<.025;
    if(person.waiting)interrupted=true;
    if(atEdge && person.waiting)continue;
    const start=walkingPoint(person,along-dir*(travel-last)*person.speed,dir);
    const center=walkingPoint(person,zone.d,dir);
    for(const v of zone.line) {
      if(v.watchTime!==now) {
        v.watchTime=now;
        v.watch=townAxle(v,now);
      }
      const {wx,wz,yaw}=v.watch;
      const dx=x-wx,dz=z-wz;
      if(dx*dx+dz*dz>81)continue;
      const ux=Math.sin(yaw),uz=Math.cos(yaw);
      const u=ux*dx+uz*dz, lane=Math.abs(uz*dx-ux*dz);
      const width=v.kind==='rider'?1.057:1.604;
      const nose=v.kind==='rider'?1.866:4.16;
      // Keep both halves of a crossing clear until the visitor reaches
      // the other kerb. Releasing after one lane can strand a person on
      // the centre line while the second queue is still moving.
      const ahead=(center.x-wx)*ux+(center.z-wz)*uz;
      if(ahead>nose && Math.abs(along-zone.d)<zone.margin) {
        v.crossingRoom=Math.min(v.crossingRoom??9,ahead-nose-.601);
      }
      if(lane>width+.19 || u< -1.985)continue;
      const prev=Math.abs((start.x-wx)*uz-(start.z-wz)*ux);
      // Use a wider test on entry than on exit: the axle heading changes
      // slightly while a pedestrian waits at the edge of the lane.
      if(prev>width-.105 && lane<prev && lane<=width && u<nose+.216) {
        hold=true;
      } else if(u>0 && (prev<width-.105 || u>=nose+.216)) {
        v.crossingRoom=Math.min(v.crossingRoom??9,u-nose);
      }
    }
  }
  if((hold||interrupted) && person.turnStarted==null) {
    person.kerbSince??=now;
    if(now-person.kerbSince>5.61+.47*person.phase)person.turnStarted=now;
  } else if(!person.waiting || travel>last && !hold) person.kerbSince=null;
  if(hold && travel>last) {
    person.delay=now-last;
    person.travelTime=last;
    person.waiting=true;
    person.release=now+.163;
    person.retry=true;
    return last;
  }
  return travel;
}
