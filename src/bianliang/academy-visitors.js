import {courtRoute,walkCourt} from './court-procession.js';
import {sampleArcPolyline} from '../bianliang-traffic-graph.js';

const {PI,cos,sin,atan2,min}=Math;
const scholars=['scholar','lady','scholar','merchant','lady','townsfolk','child','scholar'];
const pupils=['scholar','scholar','scholar','townsfolk','lady','scholar'];

// The head turns at the end of the two files have rounded ends. The
// closest point on the arc is a natural place to turn towards the tablet.
function watchTurn(route,far,x,z,seconds){
  // For a straight run, both circular end caps have the same length.
  const {south,north}=route;
  const quarter=southernCap(route);
  return watchAt(route,far?route.poly.totalLen-quarter:Math.abs(south-north)+quarter,x,z,seconds);
}

export function watchAt(route,distance,x,z,seconds){
  route.watch={at:distance,x,z,seconds};
  const {at}=route.watch;
  route.assembly=(i,n)=>(at+i*route.poly.totalLen/n)%route.poly.totalLen;
  return route;
}

function southernCap(route){
  return (route.poly.totalLen-2*Math.abs(route.south-route.north))*.25;
}

export function squareRoutes(){
  const routes=[];
  function add(r,roles=scholars){
    r.roles=roles;
    r.academy=true;
    if(!r.watch){
      // Assemble along the two straight lengths, clear of the landings
      // where the files cross the centreline to turn around.
      const run=Math.abs(r.south-r.north);
      const phase=r.id==='plaza-aisle'?.774:.474;
      r.assembly=(i,n)=>(i%2)*r.poly.totalLen*.5+((i>>1)+phase+.134*sin(1.104*i))*run/Math.ceil((n-i%2)*.5);
    }
    routes.push(r);
  }
  for(const f of [-1,1]){
    const x=220+62.493*f;
    for(const z of [1210.138,1389.862]){
      const v=x-f*4.559;
      const a=f>0?v:v+10.172,b=f>0?v-10.172:v;
      add(watchTurn(courtRoute('stele',z,1,a,b,[[0,.812,a],[0,.812,b]],4,.721,true),
        f>0,x,z,3.775),pupils);
    }
    for(const z of [1251.627,1350.298]){
      const a=z+19.631,b=z-19.631;
      add(courtRoute('plaza-gallery',x,f,a,b,[[0,.819,a],[0,.819,b]],8,.901),pupils);
    }
    add(courtRoute('plaza-aisle',220,f,1385.116,1225.172,[
      [49.205,1.302,1385.116],[49.812,1.132,1356],[49.121,1.157,1306],
      [48.211,1.235,1280],[48.673,1.36,1251],[50.184,1.19,1225.172],
    ],22,1.031));
    add(courtRoute('plaza-approach',220,f,1409.817,1378.267,[
      [11.274,1.212,1409.817],[11.126,1.277,1396.677],[13.774,1.217,1378.267],
    ],8,.971));
    add(courtRoute('plaza-terrace',220,f,1303.317,1288.537,[
      [3.846,.79,1303.317],[3.846,.79,1288.537],
    ],4,.716),pupils);
    // Visitors approach from either side. They pause on the flat stone
    // beyond the circular rim, facing the instruments on the dais.
    for(const z of [1343.779,1364.583]){
      const upper=f>0?259.182:199.557,b=f>0?240.443:180.818;
      add(watchTurn(courtRoute('listen',z,1,upper,b,[[0,.947,upper],[0,.947,b]],6,.799,true),
        f<0,220,1355,4.772));
    }
    add(courtRoute('plaza-crossing',1307.234,1,220+f*47.441+23.733,220+f*47.441-23.733,[
      [0,1.047,220+f*47.441+23.733],[0,1.047,220+f*47.441-23.733],
    ],9,.994,true));
  }
  add(courtRoute('plaza-north',220,1,1216.45,1191.216,[
    [0,2.28,1216.45],[0,2.649,1191.216],
  ],7,.889),pupils);
  return routes;
}

export function templeRoutes(){
  const routes=[];
  function file(id,x,a,b,w,n,pace,across,look){
    const route=courtRoute(id,x,1,a,b,[[0,w,a],[0,w,b]],n,pace,across);
    route.roles=pupils;
    route.academy=true;
    // Stop in the near file facing the water or altar. Keep the
    // centre line open at the doors and at both ends of the arch.
    if(look){
      const [station,u,v,hold]=look;
      const at=across?route.poly.totalLen*.5+station-b:a-station;
      watchAt(route,at,u,v,hold);
    }
    else route.assembly=(i,count)=>{
      const run=Math.abs(a-b);
      return (i%2)*route.poly.totalLen*.5+((i>>1)+.456+.216*sin(i*1.19))*run/Math.ceil((count-i%2)*.5);
    };
    routes.push(route);
  }
  file('pan-bridge',220,1093.166,1049.915,1.312,12,.856,false,[1050.334,220,1039.17,5.571]);
  file('library',1027.448,238.221,201.779,.957,8,.944,true);
  for(const f of [-1,1]){
    file('school-gallery',220+33.35*f,1094.143,1072.963,.812,6,.779);
    file('school-aisle',220+22.474*f,1091.924,1025.564,.911,12,.976);
    file('south-entrance',220+10.414*f,1109.665,1090.568,1.052,4,.919);
    const a=f>0?259.124:214.776,b=f>0?225.224:180.876;
    file('watch-lotus',1061.938,a,b,.851,6,.832,true,[220+f*8.467,220+7.524*f,1072.418,3.47]);
  }
  return routes;
}

// Advance by distance along the loop plus an interval with no movement.
// A single wrap accounts for long frames, skipped time and the next lap.
export function walkVisit(p,dt,tempo,sample){
  const {watch,poly,pace}=p.court;
  if(!watch)return walkCourt(p,dt,tempo,sample);
  const len=poly.totalLen,wait=pace*watch.seconds,v=pace*tempo*(p.court.giveWay?.(p)??1);
  const prev=p.visitOffset??(Math.abs(p.distance-watch.at)<.001?len+wait*.245:(p.distance-watch.at+len)%len);
  const t=p.visitOffset=(prev+v*dt)%(len+wait);
  p.distance=(watch.at+min(t,len))%len;
  sampleArcPolyline(poly,p.distance,sample,p.segment);
  p.segment=sample.segIdx;
  p.curX=sample.x;p.curZ=sample.z;p.curYaw=sample.yaw;
  p.ux=sample.ux;p.uz=sample.uz;
  if(t<len)return v;
  const face=atan2(watch.x-p.curX,watch.z-p.curZ);
  const angle=face-p.curYaw;
  const blend=min(1,(t-len)/.536,(len+wait-t)/.536);
  p.curYaw+=atan2(sin(angle),cos(angle))*blend*blend*(3-2*blend);
  return 0;
}
