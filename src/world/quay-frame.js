import * as THREE from 'three/webgpu';
import {PLANK} from './architectural-mesh.js';
import {ink,signs,WOOD} from './landmark-joinery.js';

const sticks=new THREE.CylinderGeometry(.946,1,1,8);
const band=new THREE.CylinderGeometry(1,1,1,10,1,true);
const timber=[0x806048,0x79614d,0x87694c,0x684d36,0x745b3e,0x956d50];
const grain=i=>timber[(Math.imul((i+1021)^((i+2)>>2),197)>>>0)%timber.length];
const bark=0x493425, wet=0x384033, hemp=0x907351;

export function rope(m,a,b,r,sag=0,tone=hemp){
  let last=a;
  const n=m.near&&sag?7:1;
  for(let i=1;i<=n;i++){
    const t=i/n;
    const p=a.map((x,k)=>x+(b[k]-x)*t);
    p[1]-=sag*4*t*(1-t);
    m.strut(last,p,r,r,tone);
    last=p;
  }
}

// Below the waterline the same pole darkens. A thin band of green
// above the water marks the part that is alternately wet and dry.
export function pile(m,x,z,top,r=.114,lash=false){
  const bottom=-.985;
  if(!m.near){
    m.box(bark,x,(top+bottom)*.5,z,r*2,top-bottom,r*2);
    return;
  }
  m.part(sticks,bark,x,(top+bottom)*.5,z,r,top-bottom,r);
  m.part(band,wet,x,-.129,z,r*1.038,.952,r*1.038);
  m.part(band,0x5f5540,x,.381,z,r*1.015,.069,r*1.015);
  if(lash){
    m.part(sticks,0x946f48,x,top+.008,z,r*.924,.017,r*.924);
    for(let j=0;j<4;j++)m.part(band,j%2?0x765839:hemp,x,top-.143+.026*j,z,r*1.069,.021,r*1.069);
  }
}

export function boardwalk(m,x,y,z,width,depth,seed=0){
  m.floor(x,y,z,width,depth);
  m.solid(x,y-.256,z,width,.239,depth,'bearer');
  if(!m.near){
    m.box(grain(seed),x,y-.11,z,width,.22,depth);
    return;
  }
  m.box(ink,x,y-.163,z,width-.023,.116,depth-.018);
  const n=Math.ceil(depth/.303);
  for(let i=0;i<n;i++){
    const v=z+depth*((i+.5)/n-.5);
    const nBoards=width>6?2:1;
    const seam=x+(i%3-1)*width*.165;
    let left=x-width/2;
    for(let k=0;k<nBoards;k++){
      const right=k===nBoards-1?x+width/2:seam;
      m.box(grain(seed+i*3+k),.5*(left+right),y-.058,v,right-left-.011,.116,depth/n-.009,PLANK);
      left=right;
    }
  }
  for(const s of signs)m.box(bark,x+s*(width/2-.158),y-.276,z,.207,.135,depth-.013);
}

// Horizontal lengths here are measured along the wharf (+u), not up
// the ramp. Split rails at every passage, including the lower boat stage.
export function edge(m,left,right,v,y){
  const w=right-left;
  if(w<.12)return;
  const n=Math.ceil(w/2.574),h=.917;
  m.solid((left+right)/2,y,v,w+.083,h+.086,.153,'rail');
  m.box(0x694832,(left+right)/2,y+h,v,w+.03,.094,.116);
  if(m.near)m.box(0x513c2c,(left+right)/2,y+.218,v,w,.087,.075);
  for(let i=0;i<=n;i++){
    const u=left+w*i/n;
    pile(m,u,v,y+h+.158,.083,true);
    if(i&&m.near)rope(m,[u-w/n,y+.683,v],[u,y+.683,v],.031,.101);
  }
}

// Interpolate the TOP of each board, including its pitch. The visual
// surface, the foot sampler and the two handrails all share this line.
export function timberRamp(m,a,b,startY,endY,width){
  const run=b-a,drop=startY-endY,length=Math.hypot(run,drop);
  const tilt=Math.atan2(drop,run),cos=run/length,sin=drop/length;
  const pitch=length/Math.ceil(length/.294);
  const span=(color,y,z,w,h,d,finish=WOOD)=>m.box(color,0,y-cos*h*.5,z-sin*h*.5,w,h,d,finish,tilt);
  if(m.near){
    span(0x38291f,(startY+endY)*.5-.102,(a+b)*.5,width-.022,.112,length-.01);
    for(let i=0;i<Math.ceil(length/.294);i++){
      const t=(i+.5)*pitch/length;
      span(grain(i),startY-t*drop,a+run*t,width,.11,pitch-.009,PLANK);
    }
  }else span(0x896547,(startY+endY)*.5,(a+b)*.5,width,.224,length);
  const posts=Math.ceil(run/2.668);
  for(const side of signs){
    const x=side*(width/2-.123);
    m.strut([x,startY-.259,a],[x,endY-.259,b],.18,.178,bark);
    for(let i=0;i<=posts;i++){
      const v=a+run*i/posts,y=startY-drop*i/posts;
      const z=v+(i===0?.119:i===posts?-.119:0);
      pile(m,x,z,y+1.073,.104,true);
      if(!i)continue;
      const u=a+run*(i-1)/posts,lastY=y+drop/posts;
      m.solid(x,Math.min(y,lastY),.5*(v+u),.211,1.029+Math.abs(y-lastY),v-u,'rail');
      m.strut([x,lastY+.914,u],[x,y+.914,v],.102,.105,0x70492c);
      if(m.near){
        rope(m,[x,lastY+.676,u],[x,y+.676,v],.032,.117);
        m.strut([x,lastY+.166,u],[x,y+.166,v],.077,.063,bark);
        if(i!==posts)m.strut([-x,y-.17,v],[x,y-1.226,v],.112,.119,0x4f3828);
      }
    }
  }
}
