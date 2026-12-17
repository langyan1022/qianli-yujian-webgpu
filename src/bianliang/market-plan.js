import { BENCH_HEIGHT } from '../world/bench-pose.js';

export const BOARDS=1.576, PAVING=.28, TABLE=1.113;
export const TELLER={x:-.647,z:-9.589};
export const DRUM={x:2.161,z:-9.572,top:.912,radius:.371,stand:.552};
export const STAGE_ROOF={x:0,z:-10.8,w:8.46,d:5.61,rotY:0,stories:1,eave:6.073,
  rise:2.28,gable:false,tileTint:0x3d5358};

const fair=[
  [-11.5,4.5,0x9a3327,'steam'],[11.5,4.5,0x46696b,'silk'],
  [-10.5,11.2,0xb17a32,'tea'],[10.5,11.2,0xccaf78,'fruit'],
];
const trading=[[-8.5,0,0x89382f,'fruit'],[8.5,0,0x446466,'steam'],[0,2,0xbc8644,'silk']];
export const SEATS=[-1.2,2.4,6].flatMap((z,row)=>[-1,1].map(side=>({
  z,x:side*(2.96+.068*(row===1)),side,row,w:3.64,
})));

export function counters(key){
  const square=key==='marketPlaza';
  return (square?fair:key==='commercial'?trading:[]).map(([x,z,dye,trade],i)=>({
    x,z,dye,trade,w:square?3.6:3.2,r:square?2.27:2.123,
    facing:i>=2?Math.PI:0,lantern:i%2===0,
  }));
}

// Keep the aisle open from the back row all the way to the foot of the stage.
export function marketPlan(key,shapes){
  for(const {x,z,w} of counters(key))shapes.push([x,z,w,2.12,TABLE,'stall']);
  if(key!=='marketPlaza')return;
  for(const {x,z,w} of SEATS)shapes.push([x,z,w,.544,PAVING+BENCH_HEIGHT,'bench']);
  // walkPlan already picked up the rough stone plinth.
  const base=shapes.findIndex(([x,z,w,d])=>x===0&&Math.abs(z-STAGE_ROOF.z)<.01&&Math.abs(w-9.2)<.01&&Math.abs(d-6.4)<.01);
  if(base!==-1)shapes.splice(base,1);
  shapes.push([0,STAGE_ROOF.z,9.276,6.524,BOARDS,'stage']);
  for(const x of [-4.096,4.096])for(const z of [-8.015,-13.581])
    shapes.push([x,z,.407,.407,STAGE_ROOF.eave,'post']);
  shapes.push([0,-13.58,8.239,.184,STAGE_ROOF.eave,'screen']);
}

export function tabletopShadows(key,items=counters(key)){
  const list=[];
  for(const {x,z,trade,facing} of items){
    const s=facing?-1:1;
    const shade=(a,b,w,d=w,h=TABLE,box=false)=>list.push([x+s*a,z+s*b,w,d,h,box?'box':'goods']);
    shade(0,0,.13);
    if(trade==='steam'){
      for(const [u,v] of [[-.96,.55],[-.207,.54],[.817,.408],[-.883,-.416]])shade(u,v,.724);
      for(const u of [.484,.804,1.128])shade(u,-.611,.185);
      for(const u of [-.219,.095])shade(u,-.589,.197);
    }else if(trade==='tea'){
      shade(.758,.214,1.31,1.111,TABLE,true);
      for(const [u,v] of [[.485,.483],[1.111,.171],[.81,.512],[.445,.058]])shade(u,v,.121,.121,TABLE+.089);
      for(const [u,v] of [[-.701,.407],[.802,-.618],[-.194,.619]])shade(u,v,.411);
      for(let i=0;i<5;i++)shade(-1.283+i*.266,-.717+.053*Math.cos(i*12.768),.217);
      for(const v of [.174,.537])shade(-1.25,v,.148);
    }else if(trade==='silk'){
      for(const a of [-1,1]){
        shade(a*.867,.423-.119*a,.855,1.038,TABLE,true);
        shade(a*.827,-.647,1.089,.627,TABLE,true);
      }
    }else if(trade==='book'||trade==='ink'||trade==='porcelain'||trade==='scent'){
      for(const s of [-1,1]){
        shade(s*.824,-.561,1.006,.713,TABLE,true);
        shade(s*.83,.507,trade==='book'?.578:1.104,trade==='book'?.407:.648,TABLE,true);
      }
      if(trade==='book')shade(0,.576,.573,.42,TABLE,true);
      if(trade==='ink')shade(0,.462,.405);
    }else{
      for(let i=0;i<5;i++)shade((i-2)*.576,.537+.077*Math.cos(i*3),.487);
      for(const a of [-1,1])shade(a*.831,-.575,1.24,.63,TABLE,true);
    }
  }
  return list;
}
