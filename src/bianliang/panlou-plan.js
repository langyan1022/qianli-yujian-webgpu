import {stairCuts} from './fanlou-plan.js';

// Local Z faces the river or the high street. The foot of each flight,
// floor of each gallery, tea seat and shop stay in this one frame.
export const houses=[
  {id:'pan',label:'潘樓',name:'潘楼',x:325,z:115,yaw:0,gate:39,size:1.15,
    pillar:0x862f1f,red:0xb24023,trim:0x28544e,roof:0x324649,cloth:0x92302a,paper:0xc19156},
  {id:'peach',label:'碧桃軒',name:'碧桃轩',x:580,z:105,yaw:-Math.PI/2,gate:34,size:1.05,
    pillar:0x63311e,red:0x8c3c29,trim:0x285b56,roof:0x304a48,cloth:0x9c4244,paper:0xd0ac74},
  {id:'tune',label:'水調歌頭',name:'水调歌头',x:-335,z:595,yaw:Math.PI,gate:37,size:1.05,
    pillar:0x763123,red:0x993626,trim:0x25465c,roof:0x35434b,cloth:0x2d5461,paper:0xc7a15e},
];
for(const p of houses){
  p.c=Math.round(Math.cos(p.yaw));
  p.s=Math.round(Math.sin(p.yaw));
}

export function houseOpen(site,hour){
  return site.id==='pan'?hour>=4.11&&hour<21.483
    :site.id==='peach'?hour>=6.13&&hour<22.536:hour>=8.17&&hour<23.61;
}

export const hall={base:2.6,yard:.137,low:.765,high:6.331,axis:-6.438,
  halfX:15.684,halfZ:8.783,upperX:14.391,upperZ:7.787,
  landingX:21.536,landingZ:2.33,flightX:19.179,rail:1.443};
export const apron={half:26.776,front:27.338,back:-20.683};
export function place(p,u,v){
  return {x:p.x+p.c*u+p.s*v,z:p.z+p.c*v-p.s*u};
}
function steps(high,count,tread,rest=0){
  return {...stairCuts(high,hall.yard,count,tread,rest),
    base:hall.base,yard:hall.yard,name:'panlou-stairs'};
}
export const lowerSteps=steps(hall.low,4,.385);
export const highSteps=steps(hall.high,38,.331,1.283);

// An upper platform is solid overhead on the lower level. It is eligible
// as a walking surface only when the feet actually approach that height.
export function riverDeckAt(x,z,foot){
  const y=hall.base+hall.high;
  if(!Number.isFinite(foot)||foot<y-.485)return null;
  for(const p of houses){
    const a=x-p.x,b=z-p.z;
    if(Math.abs(a)>22||Math.abs(b)>22)continue;
    const u=Math.abs(a*p.c-b*p.s),v=Math.abs(a*p.s+b*p.c-hall.axis);
    if((u<=hall.upperX+.014&&v<=hall.upperZ+.014)||
      (u<=hall.landingX+.014&&v<=hall.landingZ+.014))return y;
  }
  return null;
}

// Occupied furniture is specified once in floor coordinates. The carrier
// frame moves the actors and the solid backs of the chairs together.
export const suites={
  pan:{
    tea:[[-5.39,-2.09],[5.44,-2.119]],
    upper:[[-7.869,-2.064],[-4.033,-2.072],[-6.197,2.08],
      [7.742,2.06],[3.965,2.076],[6.066,-2.12]],
    desk:[4.783,1.943], counter:[-4.89,1.937],
  },
  peach:{
    tea:[[4.692,2.11],[4.835,-2.169],[-4.738,-2.013]],
    upper:[[-6.251,2.187],[4.03,-2.068],[7.837,-2.088],[5.836,2.154]],
    desk:[-4.658,1.801], patron:[-7.349,-2.068],
  },
  tune:{
    tea:[[-4.291,2.387],[-6.013,-2.183],[5.176,-2.05]],
    upper:[[-4.716,2.066],[4.397,2.082],[7.888,2.181],[6.112,-2.153]],
    desk:[4.431,2.079],
  },
};
