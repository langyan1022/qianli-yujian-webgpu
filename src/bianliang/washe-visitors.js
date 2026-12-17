import {courtRoster,courtRoute} from './court-procession.js';
import {watchAt} from './academy-visitors.js';
import {openAt,playhouses,playerLine} from './washe-plan.js';

const roles=['townsfolk','child','scholar','merchant','lady','lady','townsfolk','child','scholar'];
const silk=[0x7e543d,0x496962,0x915339,0x474959,0xa37541,0x875553,0x6c7458,0x815a44];

// Reserve the middle of each gateway for the player. Three small
// circuits meet the rear benches, side aisles and tea galleries without
// passing through the people already watching or the food counters.
export function playhouseVisitors(small=false){
  const routes=[];
  for(const site of playhouses){
    const {x,z}=site;
    for(const s of [-1,1]){
      const entry=courtRoute('washe-entrance',x,s,z+27.437,z+15.191,
        [[1.762,.661,z+27.437],[1.762,.661,z+17.387],[2.851,.659,z+15.191]],5,1.062+.052*s);
      const aisle=courtRoute('washe-aisle',x,s,z+15.452,z-.877,
        [[10.276,.671,z+15.452],[10.276,.671,z-.877]],6,.943-.046*s);
      const a=x+s*26.148,b=x+s*12.819;
      const hi=Math.max(a,b),lo=Math.min(a,b);
      const wing=courtRoute('washe-terrace',z,1,hi,lo,
        [[2.21,.604,hi],[2.21,.604,lo]],5,.897+.029*s,true);
      for(const r of [entry,aisle,wing]){
        const offset=r===wing&&s<0?.75:.25;
        watchAt(r,offset*r.poly.totalLen,x,z+playerLine,r===entry?3.125:r===aisle?3.739:2.651);
        r.shift=h=>openAt(site,h)?h>9.437&&h<21.814?3:2:-1;
        r.music=true;
        r.site=site;
        routes.push(r);
      }
    }
  }
  return courtRoster(small,routes).map((p,i)=>{
    const role=roles[(i+Math.floor(i/7))%roles.length];
    return {...p,role,tint:silk[i%silk.length],phase:(i*4.677)%(2*Math.PI),
      scale:(role==='child'?1.131:1.287)+.041*Math.cos(i*2.04),
      carryLantern:i%7===3&&role!=='child'};
  });
}
