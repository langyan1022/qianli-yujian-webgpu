import {joinery,signs,PAINT,STONE,METAL,brass,ink} from '../world/landmark-joinery.js';
import {nameBoard} from './palace-timber.js';

const vermilion=0x863020,ash=0xa69e8d,slate=0x3b494c,blue=0x2b5354;
const tiles={tone:slate,trim:0x485652};

function structure(detail,label){
  const m=joinery(true),{box}=m;
  const plan={label,d:0,red:vermilion};
  for(const side of signs){
    for(const [offset,tall,r] of [[5.86,6.893,.386],[15.298,4.938,.329]]){
      const x=offset*side;
      // Sloped braces on a stone saddle allow the side paths to stay open.
      m.post(x,0,.326,tall-.487,r,vermilion);
      detail.add('columnBase',x,.328,0,r*1.064);
      box(0x686355,x,.072,0,1.389,.287,2.976,STONE);
      box(ash,x,.257,0,1.234,.167,2.837,STONE);
      m.solid(x,-.095,0,1.287,.58,2.946,'gate-base');
      for(const k of signs){
        box(0x938c7a,x,.691,k*.788,.724,.765,1.127,STONE);
        box(ash,x,1.075,k*.777,.773,.182,1.169,STONE);
        box(0xbdafa1,x,.733,k*1.327,.776,.574,.116,STONE);
        m.strut([x,1.086,k*1.173],[x,3.965,k*.136],.287,.279,0x5a3124);
        m.solid(x,.347,k*.817,.718,1.776,1.116,'gate-brace');
      }
      for(const y of [1.089,3.516,tall-.962]){
        box(ink,x,y,0,2*r+.117,.149,2*r+.117);
        box(brass,x,y-.074,0,2*r+.119,.048,2*r+.119,METAL);
      }
    }
    const u=side*10.579;
    box(ink,u,4.703,0,9.887,.824,.374);
    box(vermilion,u,4.268,0,10.726,.194,.514,PAINT);
    box(blue,u,5.038,0,10.298,.197,1.637,PAINT);
    m.solid(u,4.166,0,10.226,1.072,1.581,'gate-beam');
    m.roof(u,5.13,0,11.519,3.757,1.589,tiles);
    for(const f of signs){
      m.strut([u+f*4.687,3.341,0],[u+f*3.317,4.317,0],.189,.222,0x642b22);
    }
  }
  box(blue,0,6.051,0,11.987,1.59,.512,PAINT);
  box(ink,0,6.973,0,13.821,.368,2.416);
  box(ink,0,5.123,0,13.103,.291,.816);
  box(vermilion,0,4.973,0,12.874,.124,.831,PAINT);
  m.solid(0,4.892,0,12.885,2.3,.921,'gate-beam');
  for(const dir of [0,Math.PI]){
    m.frame(0,0,0,dir);
    detail.face(0,0,0,dir);
    for(const f of signs){
      for(const u of [5.86,3.877,1.918,.632]){
        detail.add('corbel',f*u,6.283,.133,.493);
      }
      const mid=10.579*f;
      for(const x of [-4.49,-2.183,0,2.183,4.49]){
        m.bracket(mid+x,4.831,.197,blue,vermilion);
      }
      detail.add('beam',mid,4.567,.214,1.414,.684,.855);
      detail.add('beam',f*4.182,5.614,.336,.456,1.014,1);
      for(const [x,y,r] of [[f*4.516,4.118,.379],[mid,3.573,.331]]){
        box(ink,x,y+r*2.313,.486,.126,.153,1.514);
        detail.add('lantern',x,y,1.121,r);
        m.site.lights.push([Math.cos(dir)*x,y,Math.cos(dir)*1.121,r]);
      }
      box(0xc28e40,0,6.027+f*.757,.269,11.471,.061,.077,METAL);
    }
    nameBoard(m,plan,0,5.922,.641,5.387,1.449);
  }
  plan.board.reverse=true;
  m.reset();
  m.roof(0,7.128,0,15.265,5.982,2.572,tiles);
  return {geometry:m.finish(),site:m.site,plan};
}

// Three open bays with a raised central roof and braced pillars.
export function templeGate(kit,x,ground,z,label,yaw=0){
  return kit.landmark(x,ground,z,yaw,17.31,'temple-gate-'+label,detail=>structure(detail,label));
}
