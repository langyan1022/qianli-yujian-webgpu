import {lightDrift,poolDrift} from '../world/light-drift.js';
import {canalReaches} from './creek-crossings.js';
import {DITCH_SPANS,DITCH_CROSSINGS} from './bridge-profile.js';

// Leave a navigable channel between the banks. The outer two streams
// on the Bian drift faster by the convex banks and thin out at the piers.
export function capitalDrifts(ground){
  const routes=[];
  for(const side of [-1,1]){
    for(const band of [0,1]){
      const length=band?626:3290;
      routes.push(lightDrift('bian',length,(u,v,p)=>{
        p.x=(band?-265:-1374)+u*length;
        const w=ground.bianRiverHalfWAt(p.x);
        p.z=ground.bianRiverCenterZ(p.x)+side*(w*(band?.556:.753)+Math.sin(p.x*.071+side)*.95+v);
      },{speed:band?.551:.373,interval:band?16.8:29.2,spacing:1.43,
        spread:band?.83:1.52,scale:1.2,seed:274+side*11+band*131}));
    }
    for(const [k,r] of canalReaches.entries()){
      const dx=r.x1-r.x0,dz=r.z1-r.z0,length=Math.hypot(dx,dz);
      routes.push(lightDrift('canal-'+k,length,(u,v,p)=>{
        const d=side*((r.isMarble?1.06:2.089)+v+.34*Math.sin(length*u*.136+side));
        p.x=r.x0+u*dx+(dz?d:0);
        p.z=r.z0+u*dz+(dx?d:0);
      },{speed:(r.isMarble?.273:.336)+side*.024,interval:r.isMarble?15.5:13.8,
        height:r.waterY,minimum:2,seed:1071+79*k+side*3,spacing:1.145,spread:r.isMarble?.396:.586}));
    }
    for(const [start,end] of DITCH_SPANS){
      let a=start+1;
      const add=b=>{
        if(b-a<11)return;
        const first=a;
        routes.push(lightDrift('ditch',b-first,(u,v,p)=>{
          p.x=side*11.2+v+.51*Math.cos(u*(b-first)*.145);
          p.z=first+(b-first)*u;
        },{speed:.159,seed:first+9*side,interval:22,spacing:1.16,spread:.623,scale:.822,height:2.96}));
      };
      for(const [mid,h] of DITCH_CROSSINGS){
        if(mid+h<start||mid-h>end)continue;
        add(mid-h-.72);
        a=mid+h+.72;
      }
      add(end-1);
    }
  }
  // Slip between the bank and the octagonal stage. One slow circulating
  // stream so the lights do not collide where the two footbridges meet.
  routes.push(poolDrift('court',335,-4,11.755,10.864,{
    seed:114,spread:.407,height:2.96,interval:8.53,spacing:1.066,scale:.912,speed:.158,
  }));
  for(const [id,x,z,a,b,seed] of [
    ['jinming',-1710,385,59,43,347],['jinming',-1710,385,107,75,668],
    ['temple',755,-1040,47,51,536],['garden',-165,-468,57,23,414],
    ['qionglin',-1690,700,54,37,978],
  ]){
    routes.push(poolDrift(id,x,z,a,b,{
      wet:(x,z)=>ground.isWater(x,z,-1.4),seed,interval:19.3,spacing:1.46,scale:1.08,spread:2.26,
    }));
  }
  return routes;
}
