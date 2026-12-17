import { streetPoint, townAxle } from './town-traffic.js';
import { yieldPace } from './traffic-contacts.js';

// Advance each member of a timed circuit by at most one local step. A
// stopped horse keeps its place in line, including through a camera cut.
// Only a delayed carriage may make up time, and only at a gentle trot.
export function createStreetDriver(vehicles) {
  const byStreet=new Map();
  for(const v of vehicles) {
    if(!byStreet.has(v.street)) byStreet.set(v.street,[]);
    byStreet.get(v.street)[v.slot]=v;
    v.roadPace=1;
    v.roadDelay=0;
  }
  const streets=[], junctions=new Map();
  for(const [street,line] of byStreet) {
    const first=line[0];
    const route={line,street,late:false,offset:0};
    streets.push(route);
    if(first.junction) {
      const {x,z}=streetPoint(first,first.junction.at);
      const key=Math.round(x)+','+Math.round(z);
      if(!junctions.has(key))junctions.set(key,{x,z,roads:[]});
      const crossing=junctions.get(key);
      crossing.roads.push(route);
      route.crossing=crossing;
    }
  }
  function step(now,dt,hero) {
    for(const road of streets) {
      road.near=false;
      if(hero){
        const v=road.line[0];
        road.near=v._r==null || (v._cx-hero.x)**2+(v._cz-hero.z)**2<(v._r+16)**2;
      }
      road.active=road.near||road.late;
    }
    for(const j of junctions.values()) {
      if(!j.roads.some(road=>road.active)) continue;
      // The original half-beat timetable separates perpendicular streams.
      // Once somebody has waited, give the line already in the vault
      // priority until its last wheel has left the crossing.
      let best=Infinity;
      j.priority=null;
      for(const road of j.roads) {
        road.active=true;
        for(const v of road.line) {
          const q=townAxle(v,now);
          const dx=j.x-q.wx,dz=j.z-q.wz;
          const s=dx*Math.sin(q.yaw)+dz*Math.cos(q.yaw);
          v.approach=dx*dx+dz*dz<17**2 && s> -5.63 ? s : Infinity;
          if(v.approach<best) {best=v.approach;j.priority=road;}
        }
      }
    }
    for(const road of streets) {
      if(!road.active) continue;
      const {line,street:{beat},crossing}=road;
      // After a long stop, take the next free slot on the same street.
      // Trying to recover entire laps makes teams miss the same light
      // forever. A whole beat preserves both opposing crossing times.
      for(const v of line) {
        if(v.roadDelay>road.offset+.671*beat) road.offset+=beat;
      }
      road.late=false;
      for(let i=0;i<line.length;i++) {
        const v=line[i], front=line[(i+1)%line.length];
        const gap=beat+v.roadDelay-front.roadDelay;
        const speed=v.cruiseSpeed;
        let pace=Math.min(1+Math.max(-.179,Math.min(.17,.43*(v.roadDelay-road.offset))),v.roadPace+dt*1.12);
        if(crossing && crossing.priority!==road && v.approach<14) {
          pace=Math.min(pace,Math.max(0,(v.approach-7.52)/(.71*speed)));
        }
        // Time separation remains monotone even when both teams are
        // turning, or have accumulated several laps of delay.
        pace=Math.min(pace,Math.max(0,(gap-.62*beat)/Math.min(1.12,.236*beat)));
        if(road.near) {
          const q=townAxle(v,now);
          if((q.wx-hero.x)**2+(q.wz-hero.z)**2<12**2 && Math.abs(v.heightFn(q.wx,q.wz)-hero.y)<2.78) {
            pace=Math.min(pace,yieldPace(v,hero,speed,t=>{
              const a=t ? townAxle(v,now+t) : q;
              return {x:a.wx,z:a.wz,ux:Math.sin(a.yaw),uz:Math.cos(a.yaw)};
            }));
          }
        }
        if(v.crossingRoom!=null) {
          pace=Math.min(pace,Math.max(0,v.crossingRoom/(speed*.54)));
          v.crossingRoom=null;
        }
        v.roadPace=pace<.025?0:pace;
      }
      // Commit after all followers have read the previous headways.
      for(const v of line) {
        v.roadDelay=Math.max(0,v.roadDelay+dt*(1-v.roadPace));
        if(Math.abs(v.roadDelay-road.offset)<.002 && Math.abs(1-v.roadPace)<.002) {
          v.roadDelay=road.offset;
          v.roadPace=1;
        }
        v.moving=v.roadPace>0;
        road.late ||= v.roadDelay!==road.offset;
      }
      road.street.disrupted=road.late;
    }
  }
  return (now,dt,hero)=>{
    if(!(dt>0))return;
    const n=Math.min(60,Math.ceil(dt/.12));
    const h=dt/n;
    for(let i=0;i<n;i++)step(now+i*h,h,hero);
  };
}
