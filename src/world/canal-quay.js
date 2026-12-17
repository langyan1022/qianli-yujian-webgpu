import * as THREE from 'three/webgpu';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {parapet,rails,cordage} from './canal-rail.js';
import {pavingSurface} from './paving-surface.js';
import {copies,paintedStone,paintedWood,solid,stonework} from './river-craft.js';

const granite=[0x837e73,0x827f7a,0x737575,0x868580,0x909085,0x7b7d78,0x747777];
const wet=[0x41483b,0x3c443e,0x383934,0x50544a,0x494e47];
const paving=[0x918e82,0x948e80,0x908c87,0x8b857b,0x8e816f,0x8c8a84];
const edge=5.044,lip=5.695,outer=8.862;
const mix=(a,b,t)=>a+(b-a)*t;
const inMouth=(i,side)=>side===-1&&i>=27&&i<41;
const landings=[
  {i:46,side:-1,role:'washer'}, {i:90,side:1,role:'scholar'},
  {i:137,side:-1,role:'washer'}, {i:180,side:1,role:'traveler'},
  {i:219,side:-1,role:'washer'},
];

// The smooth river guide, walking triangles, lamp sockets and landings all
// use arc length. Changing a bend must not detach the last row of paving.
function survey(curve,ground,side){
  const length=Math.round(curve.getLength());
  const station=[];
  for(let i=0;i<=length;i++){
    const {x,z}=curve.getPointAt(i/length);
    const a=curve.getTangentAt(i/length);
    const nx=-a.z*side,nz=a.x*side;
    const h=Math.max(...[6.3,7.73,8.47,outer].map(d=>ground(x+nx*d,z+nz*d)));
    station.push({x,z,nx,nz,y:Math.max(2.199,h+.092)});
  }
  for(let i=1;i<=length;i++)station[i].y=Math.max(station[i].y,station[i-1].y-.128);
  for(let i=length;i>0;i--)station[i-1].y=Math.max(station[i-1].y,station[i].y-.128);
  for(let k=0;k<3;k++){
    const h=station.map(p=>p.y);
    for(let i=1;i<length;i++)station[i].y=Math.max(h[i]-.013,.5*h[i]+.25*(h[i-1]+h[i+1]));
  }
  function spot(i,d=edge,dy=0){
    const j=Math.min(length-1,Math.floor(i)),a=station[j],b=station[j+1];
    return [mix(a.x+a.nx*d,b.x+b.nx*d,i-j),mix(a.y,b.y,i-j)+dy,mix(a.z+a.nz*d,b.z+b.nz*d,i-j)];
  }
  function align(i,d,dy){
    const {nx,nz}=station[i];
    return [...spot(i,d,dy),Math.atan2(-nx,-nz)];
  }
  return {length,station,spot,align,side};
}

// Relief courses are inlaid in the same curved section as the path. A
// half-length header alternates the vertical joints at the waterline.
function revetment(bank,ground,surface){
  const {length,spot,station,side}=bank;
  const active=landings.filter(p=>p.side===side);
  return stonework((quad,relief)=>{
    const up=(i,d=lip,y=0)=>spot(i,d,y);
    const face=(p,flip)=>flip?p.reverse():p;
    function floor(i,d0,d1,dy,colour,bevel=.024) {
      const shape=face([up(i,d0,dy),up(i,d1,dy),up(i+1,d1,dy),up(i+1,d0,dy)],side<0);
      surface.register(shape);
      relief(shape.map(([x,y,z])=>[x,y-.016,z]),colour,[0,.016,0],bevel);
    }
    function span(i,j,d,h0,h1,colour,push=.031){
      const {nx,nz}=station[Math.floor(i)];
      const shape=face([spot(i,d,h0),spot(j,d,h0),spot(j,d,h1),spot(i,d,h1)],side>0);
      relief(shape,colour,[-nx*push,0,-nz*push],.034);
    }
    function end(i,d0,d1,h0,h1){
      quad([spot(i,d0,h0),spot(i,d1,h0),spot(i,d1,h1),spot(i,d0,h1)],0x63615a);
    }
    for(let i=0;i<length;i++){
      if(inMouth(i,side))continue;
      const landing=active.find(p=>i>=p.i-2&&i<p.i+2);
      // Place the paving yards beside one another down to the meeting line
      // with the actual unpaved ground. The outer strip drops below grade.
      const dims=[lip,6.507,7.278,8.014,outer];
      for(let k=1;k<dims.length;k++){
        floor(i,dims[k-1],dims[k],0,paving[(i*3+k*5)%6]);
      }
      // Fan the walk out into the cross street on both sides of a low
      // bridge. The pedestrian turns round the abutment instead of going
      // under a timber rib with less than one metre of head room.
      const flare=j=>{
        let v=0;
        for(const [where,half] of [[77,4.65],[148,4.65],[214,2.25]]){
          const d=Math.abs(where-j);
          v=Math.max(v,THREE.MathUtils.smoothstep(d,half-2,half+1)*
            (1-THREE.MathUtils.smoothstep(d,half+2.8,half+7.1)));
        }
        return v;
      };
      const turn=(j,v)=>{
        const d=outer+3.236*flare(j)*v;
        const p=up(j,d);
        if(d===outer)return p;
        p[1]=mix(p[1],ground(p[0],p[2])+.076,v);
        return p;
      };
      const extend=flare(i)>0||flare(i+1)>0;
      if(extend)for(let k=0;k<4;k++){
        const shape=face([turn(i,k/4),turn(i,(k+1)/4),turn(i+1,(k+1)/4),turn(i+1,k/4)],side<0);
        surface.register(shape);
        relief(shape.map(([x,y,z])=>[x,y-.016,z]),paving[(k+i)%6],[0,.016,0],.035);
      }
      const verge=j=>{
        const p=up(j,outer+3.236*flare(j)+.381);
        p[1]=Math.min(p[1]-.048,ground(p[0],p[2])-.025);
        return p;
      };
      const endD=extend?1:0;
      const last=face([turn(i,endD),verge(i),verge(i+1),turn(i+1,endD)],side<0);
      surface.register(last);
      quad(last,0x857d6e);
      if(i===0||inMouth(i-1,side))end(i,edge,outer,-3.891,0);
      if(i===length-1||inMouth(i+1,side))end(i+1,edge,outer,-3.891,0);
      if(landing){
        const high=station[landing.i].y-.163;
        const steps=Math.max(8,Math.round(high/.228));
        const stride=2.478/steps,rise=high/steps;
        for(let j=0;j<steps;j++){
          const d=lip-j*stride;
          const h=-j*rise;
          const palette=-h+.717>high?wet:granite;
          floor(i,d-stride,d,h,palette[(i*2+j)%palette.length],.062);
          span(i,i+1,d-stride,j===steps-1?-4:h-rise-.027,h,palette[(i+j*3)%palette.length],.013);
          if(i===landing.i-2||i===landing.i+1)end(i===landing.i-2?i:i+1,d-stride,d,-4,h);
        }
        continue;
      }
      floor(i,edge-.047,lip,.032,paving[(i*5)%6]);
      span(i,i+1,edge-.047,-.163,.032,granite[i%7]);
      quad([up(i,edge-.047,-.163),up(i+1,edge-.047,-.163),up(i+1,edge+.073,-.163),up(i,edge+.073,-.163)],0x565046);
      quad([up(i,edge+.126,-4),up(i+1,edge+.126,-4),up(i+1,edge+.126,-.158),up(i,edge+.126,-.158)],0x393832);
      for(let k=0;k<14;k++){
        const h=-.162-k*.292;
        if(station[i].y+h<-.29)break;
        const row=station[i].y+h<.551?wet:granite;
        const d=edge+.062-(station[i].y+h<.375?.044:0);
        // Courses are split at each bend, with a shared header at alternating joints.
        const j=i+1;
        const palette=t=>row[(k*13+t*5)%row.length];
        if(!(k%2))span(i,j,d,h-.292,h,palette(i));
        else{
          const nextLanding=active.some(p=>j===p.i-2),prevLanding=active.some(p=>i===p.i+2);
          if(!i||prevLanding||inMouth(i-1,side))span(i,i+.5,d,h-.292,h,palette(i));
          if(j===length||nextLanding||inMouth(j,side))span(i+.5,j,d,h-.292,h,palette(j));
          else span(i+.5,i+1.5,d,h-.292,h,palette(j));
        }
      }
    }
  },0x504e45);
}

// Sit just above the lowest tread, on the right side of the stair. The
// opposite half is kept open for passengers stepping off the boats.
function clothesLanding(site,bank,surface,colliders){
  const [x,,z,yaw]=bank.align(site.i,3.236,0);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const ox=x+.869*c,oz=z-.869*s;
  const y=surface.sample(x-.067*s,z-.067*c)+.051;
  const corner=(a,b)=>[ox+a*c+b*s,y,oz-a*s+b*c];
  surface.register([corner(-.752,-.17),corner(.752,-.17),corner(.752,1.271),corner(-.752,1.271)]);
  pushAlignedOrObbCollider(colliders,{
    ox,oz,baseY:y,yaw,w:.61,d:.614,lz:.837,h:.518,tag:'wash-tub',
  });
  return [ox,y,oz,yaw];
}

export function buildQuays(parent,curve,ground,bridge,lamps,colliders){
  const stone=paintedStone(),wood=paintedWood();
  const surface=pavingSurface();
  const steps=[],columns=[],links=[],poles=[];
  const banks=[];
  for(const side of [-1,1]){
    const bank=survey(curve,ground,side);
    const {length,spot,align}=bank;
    banks.push(bank);
    const body=revetment(bank,ground,surface);
    solid(parent,'qingxi-towpath-and-landings',body,stone,false);
    for(const site of landings.filter(p=>p.side===side)){
      const bench=site.role==='washer'?clothesLanding(site,bank,surface,colliders):null;
      steps.push({...site,pose:align(site.i,6.078,.007),bench});
    }
    let last=null,prev=-10;
    for(let i=0;i<=length;i++){
      const p=align(i,5.313,.03);
      const [x,,z]=p;
      const bankBreak=inMouth(i,side)||landings.some(d=>d.side===side&&Math.abs(i-d.i)<2.39);
      if(bankBreak||bridge(x,z)>.2){last=null;continue;}
      if(last&&i-prev<2)continue;
      if(last){
        links.push([last,p]);
        const dx=x-last[0],dz=z-last[2];
        pushAlignedOrObbCollider(colliders,{
          ox:(x+last[0])/2,oz:(z+last[2])/2,yaw:-Math.atan2(dz,dx),
          baseY:Math.min(last[1],p[1])-.085,w:Math.hypot(dx,dz),d:.148,
          h:Math.abs(last[1]-p[1])+.869,tag:'canal-rail',
        });
      }
      const nearLanding=landings.some(d=>d.side===side&&Math.abs(i-d.i)<=3.8);
      const lamp=(side===1?[12,39,62,85,105,127,157,185,207,232]:[21,51,64,87,113,133,161,192,224,241])
        .some(s=>Math.abs(i-s)<1.1);
      if(lamp&&!nearLanding&&(!poles.length||Math.hypot(x-poles.at(-1)[0],z-poles.at(-1)[2])>8)){
        poles.push(p);
        pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:p[1],w:.321,d:.321,h:2.984,tag:'canal-lamp'});
        lamps.push([...spot(i,4.681,2.296),.814,i%3!==0]);
      }else columns.push(p);
      last=p;prev=i;
    }
  }
  rails(parent,stone,links);
  copies(parent,'qingxi-towpath-pillars',parapet(),stone,columns,false);
  copies(parent,'qingxi-towpath-lantern-posts',cordage(),wood,poles);
  return {sample:surface.sample,banks,steps};
}
