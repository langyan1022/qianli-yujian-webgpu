import {stairCuts} from './fanlou-plan.js';

// Face the two entrances towards the river. Keep the long timber stairs
// on the east of each inn, outside the path from the gate to the bridge.
export const waysideInns=[
  {id:'cups',label:'十千腳店',x:1612,z:995,yaw:0,sign:1,stair:1,
    red:0x843029,wood:0x593221,pillar:0x703422,wall:0xceba90,
    trim:0x2a5854,roof:0x475250,cloth:0x893429},
  {id:'ford',label:'河橋酒肆',x:1712,z:1122,yaw:Math.PI,sign:-1,stair:-1,
    red:0x893729,wood:0x643d26,pillar:0x743925,wall:0xd6be9c,
    trim:0x2e4553,roof:0x354048,cloth:0x384d68},
];

export const inn={base:2.2,yard:.027,low:.461,high:4.827,
  halfX:7.467,halfZ:7.104,upperX:7.298,upperZ:6.686,
  landingX:10.426,landingZ:1.425,flightX:8.922,rail:1.017};
const {base,yard,low,high}=inn;
const steps=(h,n,d,r)=>({...stairCuts(h,yard,n,d,r),base,yard,name:'wayside-stairs'});
export const porchSteps=steps(low,3,.383,0);
export const innFlight=steps(high,28,.294,.813);

export const innTables=[
  [-3.282,low,1.536],[3.282,low,1.536],
  [-3.284,high,-2.271],[3.284,high,2.271],
  [3.284,high,-2.271],[-3.284,high,2.271],
];
export const ledger={x:3.189,z:-2.519,y:low};
export const serviceDoor={x:-2.785,z:5.762,y:low};

export function innPoint(p,u,v){
  return {x:p.x+u*p.sign,z:p.z+v*p.sign};
}

// The market square now opens onto staffed rooms. Idle onlookers belong
// outside these walls, off the stairs and the entrance landings.
export function innCourtAt(x,z){
  if(x<1599||x>1725||z<982||z>1135)return null;
  for(const p of waysideInns){
    const u=x-p.x,v=(z-p.z)*p.sign;
    if(Math.abs(u)<8.448&&Math.abs(v)<9.547||
       u>=7&&u<11.324&&v>-2.37&&v<11.92)return p;
  }
  return null;
}

export function innDeckAt(x,z,foot){
  const h=base+high;
  if(!Number.isFinite(foot)||foot<h-.469||x<1601||x>1723)return null;
  for(const p of waysideInns){
    const u=(x-p.x)*p.sign,v=Math.abs(z-p.z);
    if(Math.abs(u)<=inn.upperX+.012&&v<=inn.upperZ+.012)return h;
    if(u*p.stair>=0&&u*p.stair<=inn.landingX+.012&&v<=inn.landingZ+.014)return h;
  }
  return null;
}
