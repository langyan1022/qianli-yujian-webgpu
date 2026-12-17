import {compileArcPolyline} from '../bianliang-traffic-graph.js';
import {courtRoute} from './court-procession.js';
import {kaibao,tianqing} from './pagoda-profile.js';
import {innCourtAt} from './wayside-plan.js';
import {treadPatchAt} from '../walkable-surfaces.js';

const {sin,cos,PI,abs}=Math;

// Keep the resident lane running along the flank of the mound. The old
// alley grid cut straight across the east stringer, seven risers up.
export function besideTianqing(x,z0,z1){
  const {x:axis,z}=tianqing;
  if(z1<z-29||z0>z+29||x<axis||x>axis+30)return null;
  return [axis+35.173,z-51.372,axis+35.173,z+47.043];
}

function gateAt(x,z){
  const inn=innCourtAt(x,z);
  if(inn)return [inn.x,11.556];
  if(abs(x-265)<6.31&&z>357.4&&z<389.7)return [265,7.143];
  if(abs(x-kaibao.x)<10.97&&z>kaibao.z+31&&z<kaibao.z+68)return [kaibao.x,12.441];
  return null;
}

// Do this after assigning the wardrobe so relocating one family cannot
// reshuffle the colours or destinations of every street downriver.
export function moveOffSteps(person,resolve,reserve,heightAt){
  const {x,y,z}=person;
  const gate=gateAt(x,z);
  if(!gate&&!treadPatchAt(x,y,z))return true;
  const side=gate&&x<gate[0]?-1:1;
  for(let i=0;i<18;i++){
    const theta=i*2.39996+person.phase;
    const d=1.68+.497*i;
    const a=gate?gate[0]+side*(gate[1]+abs(cos(theta))*d):x+d*cos(theta);
    const b=z+d*sin(theta);
    const slot=resolve(a,b,heightAt(a,b),{radius:.518});
    if(!slot.ok||gateAt(slot.x,slot.z)||treadPatchAt(slot.x,slot.y,slot.z))continue;
    if(!reserve(slot.x,slot.z,1.243))continue;
    person.x=slot.x;
    person.y=slot.y;
    person.z=slot.z;
    person.yaw=Math.atan2(x-slot.x,z-slot.z);
    return true;
  }
  return false;
}

// Quadratic corner fillets keep shoulders turning smoothly between
// straight sides, unlike an ordinary circle through the six short bays.
function circuit(p,apothem,count,pace){
  const points=[],angle=2*PI/p.sides;
  const depth=apothem/cos(angle*.5);
  const corner=i=>[p.x+sin((i+.5)*angle)*depth,p.z+cos((i+.5)*angle)*depth];
  for(let i=0;i<p.sides;i++){
    const a=corner(i-1),b=corner(i),c=corner(i+1);
    for(let k=0;k<=14;k++){
      const t=k/14,u=(1-t)**2*.243,v=t*t*.243;
      points.push([0,1].map(j=>u*a[j]+(1-u-v)*b[j]+v*c[j]));
    }
  }
  points.push(points[0]);
  const route={id:p.id+'-circuit',poly:compileArcPolyline(points),count,pace};
  route.assembly=(i,n)=>(i+.37+.133*sin(i*2.378))*route.poly.totalLen/n;
  return route;
}

export function pagodaVisitors(){
  const x=kaibao.x,z=kaibao.z,v=tianqing.z;
  const routes=[circuit(kaibao,11.588,8,.768),circuit(tianqing,12.003,7,.738)];
  for(const side of [-1,1]){
    routes.push(courtRoute('kaibao-grove',x,side,z+20,z-31,[
      [25.771,1.226,z+20],[23.781,1.174,z+5],[22.638,1.268,z-12],[19.484,1.304,z-31],
    ],8,.934));
  }
  routes.push(courtRoute('kaibao-lake',z,1,x+49.631,x+28.531,[
    [0,1.365,x+49.631],[0,1.048,x+28.531],
  ],5,.893,true));
  routes.push(courtRoute('kaibao-gate',x,1,z+53.348,z+23.328,[
    [0,1.49,z+53.348],[0,1.544,z+37],[0,1.26,z+23.328],
  ],5,.808));
  routes.push(courtRoute('tianqing-steps',tianqing.x,1,v+34.235,v+18.147,[
    [0,1.252,v+34.235],[0,1.006,v+22.953],[0,1.031,v+18.147],
  ],4,.74));
  routes.push(courtRoute('tianqing-west',tianqing.x,-1,v+13.285,v-14.127,[
    [18.933,.917,v+13.285],[18.557,.997,v],[18.923,.949,v-14.127],
  ],5,.899));
  // Start clear of the turns and the mouths of the two stairs, with
  // pairs about to climb and descend rather than blocking each other.
  routes.at(-2).assembly=(i,n)=>(i%2===0?0:19.296)+(.5+(i>>1))*15.274/Math.ceil(n*.5);
  routes.at(-1).assembly=(i,n)=>[4.377,8.948,19.777,35.666,51.598][i]*5/Math.max(5,n);
  return routes;
}
