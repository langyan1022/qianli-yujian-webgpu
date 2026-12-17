// One groom follows a repeated round. Cut in to each manger between posts,
// spread the fodder, then back out beside the rail before turning around.
export function stableRoute(toWorld,baseY,phase,yaw) {
  const stations=[];
  const speed=1.11, pause=4.8;
  const sample=(x,z)=>{const [wx,wz]=toWorld(x,z);return [wx,baseY+.14,wz];};
  for (const i of [0,1,2,3,4,5,4,3,2,1]) {
    const x=26.5+i*3.6;
    stations.push({x,standing:sample(x+.37,38.35)});
  }
  for(let i=0;i<stations.length;i++) {
    const a=stations[i],b=stations[(i+1)%stations.length];
    const direction=Math.sign(b.x-a.x);
    a.points=[
      a.standing,sample(a.x+.37+.56*direction,37.57),
      sample(b.x+.37-.58*direction,37.57),b.standing,
    ];
    a.distances=[0];
    for (let j=1;j<a.points.length;j++) {
      const [x,,z]=a.points[j],p=a.points[j-1];
      a.distances.push(a.distances[j-1]+Math.hypot(x-p[0],z-p[2]));
    }
  }
  const length=stations[0].distances.at(-1);
  return {purpose:'feed-horses',speed,phase,stations,turn:yaw-.18,
    length,pause,opens:5,closes:20.5};
}

export function walkRounds(actor,time,dt,surfaceAt) {
  const data=actor.userData;
  const {path,speed}=data;
  const duration=path.length/speed+path.pause;
  const t=(time-(data.restTime??0))/duration+data.phase*path.stations.length;
  const sector=Math.floor(t);
  const section=path.stations[sector%path.stations.length];
  const elapsed=(t-sector)*duration;
  const effort=Math.max(0,Math.min(1,elapsed/.61,(path.pause-elapsed)/.68));
  const distance=Math.max(0,(elapsed-path.pause)*speed);
  const {points,distances}=section;
  const leg=distance<distances[1]?1:distance<distances[2]?2:3;
  const a=points[leg-1],b=points[leg];
  const f=(distance-distances[leg-1])/(distances[leg]-distances[leg-1]);
  const x=a[0]+(b[0]-a[0])*f,z=a[2]+(b[2]-a[2])*f;
  actor.position.set(x,Math.max(a[1],surfaceAt(x,z))+.012,z);
  data.effort=effort*effort*(3-2*effort);
  data.pose=path.purpose;
  const heading=elapsed<path.pause-.43?path.turn:Math.atan2(b[0]-a[0],b[2]-a[2]);
  const diff=heading-data.heading;
  data.heading+=Math.atan2(Math.sin(diff),Math.cos(diff))*(dt>0?1-Math.exp(-dt*12):1);
  data.stride=(sector*path.length+distance)/1.24;
  return elapsed>=path.pause?1:0;
}
