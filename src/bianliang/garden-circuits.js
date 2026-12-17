import {courtRoute,courtRoster} from './court-procession.js';
import {squareRoutes,templeRoutes} from './academy-visitors.js';
import {pagodaVisitors} from './pagoda-visitors.js';
import {crossing,deckLevel} from './jinglong-deck.js';

const {sin,cos,PI}=Math;
const scholars=['scholar','merchant','townsfolk','lady','scholar','lady','merchant'];
const court=['palaceAttendant','courtOfficial','palaceAttendant','palaceAttendant','courtOfficial'];
const robes=[0x96392a,0x316461,0xa68962,0x65554d,0x886739,0x454b52,0x645042];

export function gardenCircuits(){
  const plans=[];
  function add(role,route){
    route.roles=role;
    plans.push(route);
    return route;
  }
  const bridge=add(court,courtRoute('jinglong',crossing.z,1,155,95,
    [[0,1.047,155],[0,.91,149.51],[0,1.131,127],[0,.872,101],[0,1.016,95]],9,1.051,true));
  bridge.floor=x=>deckLevel(x-crossing.x);
  // Pass either side of the screen and turn in the clear space behind
  // the incense burner. All the changes of direction are on level ground.
  const incense=add(court,courtRoute('incense',190,1,-621.983,-646.987,[
    [0,3.767,-621.983],[0,3.762,-642.07],[0,3.781,-646.987],
  ],6,.822));
  // Form the two files in the straight aisles. Leave the entrance and
  // the turning space beside the incense burner free when the area loads.
  incense.assembly=(i,n)=>{
    const lane=i%2,rank=i>>1;
    return lane*incense.poly.totalLen*.5+(rank+.56)*24.3/Math.ceil((n-lane)/2);
  };
  for(const f of [-1,1]){
    add(court,courtRoute('sanctum',190,f,-658.496,-689.321,[
      [20.784,.918,-658.496],[20.89,.787,-673.277],[19.825,1.009,-682.474],[19.862,.981,-689.321],
    ],3,.835));
  }
  for(const [x,z,n] of [[105.318,-556.78,17],[137.362,-592.831,14]]){
    add(scholars,courtRoute('avenue',x,1,z,-706.754,[
      [0,.937,z],[0,1.071,-613.964],[0,.92,-637.1],[0,1.11,-706.754],
    ],n,1.078+.061*cos(x)));
  }
  // The centre file crosses both staircases. The other three pairs
  // stroll past the counters on level paving, leaving a strip for buyers.
  const pilgrims=add(scholars,courtRoute('xiangguo-gate',265,1,360.561,333.151,[
    [0,3.839,360.561],[0,3.839,333.151],
  ],8,.807));
  pilgrims.assembly=(i,n)=>(i%2)*pilgrims.poly.totalLen*.5+((i>>1)+.54)*27.41/Math.ceil(n*.5);
  for(const f of [-1,1]){
    add(scholars,courtRoute('xiangguo-fruit',265,f,354.358,320.271,[
      [24.122,1.059,354.358],[23.983,.863,338.572],[23.883,.955,320.271],
    ],8,.941));
    add(scholars,courtRoute('xiangguo-silk',265,f,328.638,254.242,[
      [32.521,1.115,328.638],[32.839,1.222,302.893],[33.739,1.181,281.695],[33.183,1.418,254.242],
    ],13,.989));
    add(scholars,courtRoute('xiangguo-books',265,f,287.39,251.711,[
      [50.266,1.167,287.39],[50.418,.938,251.711],
    ],7,.85));
    const start=265+(f>0?21.113:-6.171),end=265+(f>0?6.171:-21.113);
    add(scholars,courtRoute('xiangguo-offering',326,1,start,end,[
      [0,.899,start],[0,.917,end],
    ],4,.913,true));
  }
  add(scholars,courtRoute('xiangguo-rear',281.676,1,294,236,[
    [0,1.068,294],[0,1.145,265],[0,1.068,236],
  ],12,1.035,true));
  for(const route of pagodaVisitors()){
    route.pilgrims=true;
    add(scholars,route);
  }
  plans.push(...squareRoutes(),...templeRoutes());
  return plans;
}

export function gardenGuests(small){
  const entries=courtRoster(small,gardenCircuits());
  for(const [i,p] of entries.entries()){
    const t=i*2.39996;
    p.role=p.court.roles[i%p.court.roles.length];
    p.scale=(p.role==='courtOfficial'?1.321:p.role==='child'?1.107:1.277)+sin(t)*.053;
    p.phase=t%(PI*2);
    p.tint=robes[i%robes.length];
    p.carryLantern=(p.court.pilgrims||p.court.academy||p.court.id==='avenue'||p.court.id.startsWith('xiangguo-'))&&i%3===0;
  }
  return entries;
}
