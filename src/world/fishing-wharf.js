import {joinery,ink,oak,signs,half,STONE} from './landmark-joinery.js';
import {wharf,tideStep} from './fishing-plan.js';
import {pile,rope,edge,timberRamp,boardwalk} from './quay-frame.js';

const {front,back,deck,pitch,access,porch,landing,tread,steps,stair}=wharf;
export const skiffZ=front+steps*tread+2.672;

// The main walk runs past all the doors. Each house has its own, slightly
// different, setback, but there are no gaps between porch and long walk.
export function pierBay(v,near){
  const m=joinery(near);
  const mid=(front+back)*.5,design=Math.abs(Math.round(v*15));
  boardwalk(m,0,deck,mid,pitch,front-back,design);
  const far=v-3.249;
  boardwalk(m,0,deck,(back+far)/2,porch,back-far,design+11);
  const side=porch*.5-.108;
  for(const s of signs){
    const x=s*side;
    edge(m,Math.min(x,s*pitch/2),Math.max(x,s*pitch/2),back+.113,deck);
    m.frame(x,0,back,half);
    edge(m,.097,back-far-.104,0,deck);
    m.reset();
    for(const z of [far+.161,v,v+2.826,back-.189]){
      pile(m,x-s*.34,z,deck-.211,.158);
      if(m.near)m.strut([x-s*.34,.067,z],[x-s*1.599,deck-.215,z],.132,.107,0x5d402c);
    }
    for(const z of [back+.218,front-.213])pile(m,s*pitch*.345,z,deck-.178,.143);
  }
  edge(m,-side,side,far+.106,deck);
  for(const z of [far+.169,v+.012,back-.184]){
    m.box(ink,0,deck-.267,z,porch,.17,.187);
    pile(m,0,z,deck-.216,.146);
  }
  for(const z of [back+.225,front-.209]){
    m.box(0x5b3d29,0,deck-.282,z,pitch,.146,.147);
    if(m.near)for(const s of signs)m.strut(
      [s*pitch*.345,.069,z],[s*pitch*.15,deck-.247,z],.113,.117,0x5e4833);
  }
  return {geometry:m.finish(),...m.site};
}

function railing(m,p){
  const mid=(front+back)*.5;
  for(const s of signs){
    m.frame(s*(p.half-.11),0,mid,half);
    edge(m,-(front-back)/2+.135,(front-back)/2-.118,0,deck);
    m.reset();
  }
  const v=front-.117;
  edge(m,-p.half+.13,-access/2+.11,v,deck);
  edge(m,access/2-.11,p.berth-stair/2,v,deck);
  edge(m,p.berth+stair/2,p.half-.13,v,deck);
}

function lowStage(m,u){
  const toe=front+tread*steps;
  const y=landing;
  for(let i=0;i<steps;i++){
    const v=front+(i+.5)*tread;
    const top=tideStep(v);
    m.box(i%2?0x836044:0x916947,u,top-.093,v,stair,.186,tread-.003);
    // A shallow tread is not a wall. The flight is sampled at actual
    // plank heights and has a single supporting sill below water.
    if(m.near)m.box(0x513a2a,u,top-.069,v+tread/2,stair+.004,.054,.029);
  }
  for(const s of signs){
    const x=u+s*stair*.5;
    m.strut([x,deck+.895,front],[x,y+.724,toe],.096,.092,oak);
    m.strut([x,deck+.216,front],[x,y+.17,toe],.077,.077,0x75533c);
    m.strut([x-s*.232,deck-.264,front],[x-s*.232,y-.213,toe],.162,.163,ink);
    m.solid(x,y,(front+toe)/2,.146,deck+.965-y,toe-front,'rail');
    pile(m,x,toe,y+.848,.106,true);
  }
  const len=1.638;
  boardwalk(m,u,y,toe+len/2,3.582,len,11);
  for(const s of signs){
    const x=u+s*1.615;
    pile(m,x,toe+.161,y+.307,.131,true);
    m.solid(x,y,toe+.161,.27,.33,.27,'bollard');
    pile(m,x,toe+len-.135,y+.369,.125,true);
    m.solid(x,y,toe+len-.135,.258,.36,.258,'bollard');
    if(m.near)rope(m,[x,y+.315,toe+len-.125],[u+s*2.227,.628,skiffZ-.43],.024,.137);
  }
  m.solid(u-.293,-.137,skiffZ,6.118,1.38,1.501,'skiff');
}

function lampPost(m,x,z){
  const y=deck;
  pile(m,x,z,y+2.855,.099);
  m.solid(x,y,z,.217,2.879,.217,'lamp');
  const arm=-Math.sign(x);
  m.box(0x6b4d38,x+arm*.186,y+2.643,z,.937,.107,.128);
  m.strut([x,y+2.193,z],[x+arm*.351,y+2.617,z],.065,.067,oak);
  m.box(0x554534,x,y+2.884,z,.248,.126,.248,STONE);
  m.light(x+arm*.522,y+2.192,z,.191);
}

export function buildWharf(p,near){
  const m=joinery(near);
  railing(m,p);
  lowStage(m,p.berth);
  for(const s of signs)lampPost(m,s*2.371,front-.13);
  return {geometry:m.finish(),...m.site};
}

export function approach(p,near){
  const m=joinery(near);
  timberRamp(m,front,p.end,deck,p.endY,access);
  return {geometry:m.finish(),...m.site};
}
