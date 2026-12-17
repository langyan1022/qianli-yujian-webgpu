import {compileArcPolyline,sampleArcPolyline} from '../bianliang-traffic-graph.js';

const {PI,sin,cos,min,hypot}=Math;

export function roundCircuit(corners,radius=1.131){
  const points=[];
  for(let i=0;i<corners.length;i++){
    const [a,b]=corners[i];
    function tangent([c,d]){
      const t=min(.5,radius/hypot(c-a,d-b));
      return [(c-a)*t,(d-b)*t];
    }
    const [dx,dz]=tangent(corners.at(i-1)),[ex,ez]=tangent(corners[(i+1)%corners.length]);
    for(let j=0;j<=10;j++){
      const t=j/10,r=(1-t)**2;
      points.push([a+r*dx+t*t*ex,b+r*dz+t*t*ez]);
    }
  }
  points.push(points[0]);
  return compileArcPolyline(points);
}


export function courtRoute(id,centre,side,south,north,stations,count,pace,eastWest=false){
  const points=[];
  const at=(x,z)=>points.push(eastWest?[z,centre+side*x]:[centre+side*x,z]);
  function run(sign,reverse){
    const guide=reverse?stations.slice().reverse():stations;
    for(let j=1;j<guide.length;j++){
      const [x0,r0,z0]=guide[j-1],[x1,r1,z1]=guide[j];
      const samples=x0===x1&&r0===r1?1:19;
      for(let i=0;i<=samples;i++){
        const t=i/samples,f=t*t*(3-2*t);
        at((x0+r0*sign)*(1-f)+(x1+r1*sign)*f,z0*(1-t)+z1*t);
      }
    }
  }
  function turn([x,r,z],direction){
    for(let i=1;i<=20;i++){
      const angle=i*PI/20;
      at(x+direction*r*cos(angle),z+direction*r*sin(angle));
    }
  }
  run(-1,false);
  turn(stations.at(-1),-1);
  run(1,true);
  turn(stations[0],1);
  return {id,poly:compileArcPolyline(points),south,north,count,pace};
}

// The processions keep to separate sides of the imperial way. The
// marble bridge, doorway, foot of the stairs and top landing have
// different clear widths. Cross between lanes only on level ground.
export function courtRoutes(){
  const plans=[];
  for(const side of [-1,1]){
    plans.push(
      courtRoute('state',0,side,131,3.897,[
        [2.13,.864,131],[2.13,.864,102.374],[6.654,.89,91.812],
        [6.654,.89,47.67],[7.46,1.157,31.211],[7.46,1.157,3.897],
      ],16,1.111),
      courtRoute('civil',-150,side,129,-.071,[
        [1.927,.793,129],[1.927,.793,49.69],[5.932,.921,29.885],[5.932,.921,-.071],
      ],14,1.069),
      courtRoute('clerks',0,side,50.672,18.42,[
        [35.64,1.083,50.672],[35.64,1.083,41.17],[39.3,1.32,27.744],[39.3,1.32,18.42],
      ],4,.869),
      courtRoute('gallery',0,side,68.931,-44.39,[
        [82,.896,68.931],[82,.896,-44.39],
      ],5,.951),
      courtRoute('secretariat',-150,side,51.27,20.039,[
        [18.571,.823,51.27],[18.571,.823,42.4],[21.828,.971,29.24],[21.828,.971,20.039],
      ],3,.944)
    );
  }
  return plans;
}

export function courtRoster(small=false,routes=courtRoutes()){
  const people=[];
  for(const route of routes){
    const count=small?Math.ceil(route.count*.65):route.count;
    const {poly}=route,len=poly.totalLen;
    for(let i=0;i<count;i++){
      // Small parties are grouped by their departure, with longer gaps
      // between them. They use one pace per circuit to avoid overtaking.
      const tier=[0,2,1,3,2,3,1,2][i%8];
      const offset=(i+.5+(i%2?-.283:.269)+.037*sin(i*4.34))/count;
      const distance=route.assembly?.(i,count)??(len*offset+people.length*.031)%len;
      const a=sampleArcPolyline(poly,distance,{});
      people.push({court:route,tier,len,distance,segment:a.segIdx,
        curX:a.x,curZ:a.z,ux:a.ux,uz:a.uz,baseYaw:a.yaw,
        x0:a.x,z0:a.z,x1:a.x,z1:a.z,dir:1,t:0,speed:route.pace/len,
        mode:'walk',loop:true,socialClass:'official',riverSide:0,riverOffset:0,carryLantern:false});
    }
  }
  return people;
}

export function courtDuty(person,hour,near){
  // Keep a small night watch. Shift changes happen off camera or at
  // the end of a route, never in front of a nearby visitor.
  const base=person.court.id==='gallery'?1:0;
  const shift=hour>=5.1&&hour<10.75?3:hour>=10.75&&hour<16.4?2:hour>=16.4&&hour<18.83?1:base;
  const wanted=person.tier<=(person.court.shift?.(hour)??shift);
  if(person.offStreet==null||!near)person.offStreet=!wanted;
  return !person.offStreet;
}

export function walkCourt(p,dt,tempo,sample){
  const {poly,pace}=p.court;
  const v=pace*tempo;
  p.distance=(p.distance+v*dt)%poly.totalLen;
  sampleArcPolyline(poly,p.distance,sample,p.segment);
  p.segment=sample.segIdx;
  p.curX=sample.x;p.curZ=sample.z;
  p.ux=sample.ux;p.uz=sample.uz;p.curYaw=sample.yaw;
  return v;
}
