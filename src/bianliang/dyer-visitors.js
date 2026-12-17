import {compileArcPolyline,sampleArcPolyline} from '../bianliang-traffic-graph.js';
import {courtRoster,courtRoute,roundCircuit} from './court-procession.js';
import {watchAt} from './academy-visitors.js';
import {dyeCourt as g} from './dye-plan.js';

const roles=['lady','townsfolk','merchant','child','scholar','townsfolk','lady'];
const hues=[0x874d40,0x716348,0x495e5d,0x784133,0x6c605c,0x577060,0x49494c];
function browse(route,u,v,x,z,seconds){
  route.site=g;
  const {poly}=route;
  let best=Infinity,where=0;
  const sample={};
  for(let a=0;a<poly.totalLen;a+=.041){
    const p=sampleArcPolyline(poly,a,sample);
    const d=(p.x-u)**2+(p.z-v)**2;
    if(d<best){best=d;where=a;}
  }
  route.poly=compileArcPolyline(poly.points.map(([x,z])=>[g.x+x,g.z+z]));
  route.paceClass='scholar';
  route.shift=h=>h<5.57||h>20.472?-1:h<7.026||h>18.559?0:h>12.34&&h<14.282?1:3;
  return watchAt(route,where,g.x+x,g.z+z,seconds);
}

export function dyerVisitors(small=false){
  const routes=[];
  // The central loop has a long pause at the scroll. The two outer
  // circuits run around the racks, inside the columns of the side aisles.
  const spine=courtRoute('scroll',0,1,26.734,-19.459,
    [[0,.931,26.734],[0,.931,-19.459]],6,.967);
  routes.push(browse(spine,0,-20.39,.418,-21.498,5.784));
  for(const s of [-1,1]){
    const ring={id:s===1?'silk-east':'silk-west',count:6,pace:s===1?.919:1.091,
      poly:roundCircuit([[s*2.258,15.212],[s*15.827,15.212],[s*15.827,-11.284],[s*2.258,-11.284]],1.18)};
    routes.push(browse(ring,s*15.827,s===1?-4.091:6.751,s*12.491,s===1?-3.772:7.116,3.376));
  }
  const west=courtRoute('dipping',-17.626,1,13.821,-10.521,
    [[0,.594,13.821],[0,.594,-10.521]],4,.848);
  routes.push(browse(west,-18.224,-5.158,-21.739,-5.568,4.659));
  // Walk in between the posts to see the samples. Clear the centre of
  // the counter so the visitor can step up to the merchant as well.
  const east=courtRoute('cloth-shop',17.671,1,13.986,-10.571,
    [[0,.619,13.986],[0,.619,1.379],[.689,1.308,.278],[.689,1.308,-.395],
      [0,.619,-1.289],[0,.619,-10.571]],4,.882);
  routes.push(browse(east,19.664,-.361,22.183,.034,4.667));
  return courtRoster(small,routes).map((p,i)=>{
    const role=roles[i%roles.length];
    return {...p,role,tint:hues[(i*4)%hues.length],phase:i*1.893%(2*Math.PI),
      scale:(role==='child'?1.049:1.226)+.041*Math.cos(i*3.311),
      carryLantern:role!=='child'&&i%4===2};
  });
}
