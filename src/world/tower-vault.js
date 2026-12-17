import * as THREE from 'three/webgpu';
import {carve,solid,copies,stonework} from './river-craft.js';

// Each of the four tunnel faces runs from the outer wall down to
// |x| = |z|. Adjacent barrels therefore share their entire groin.
export const towerBase={half:6.85,clear:4.79,spring:2.69,rise:2.57,top:6.75};
const {half,clear,spring,rise,top}=towerBase;
const {sin,cos,PI:pi}=Math;
const courses=[0x747673,0x7b7d7b,0x797c78,0x7a7e80,0x7a7971,0x737974,0x696e6c];
const arch=[0x9c9484,0x918e82,0x928d84,0x9a968b,0x918c83];
const ash=0x686964, soot=0x514e46, chalk=0xb4ab9a;

export function vaultSurface(){
  return stonework((quad,relief)=>{
    const n=32;
    const edge=.515;
    function ring(i,out=0) {
      const a=(i/n-.5)*pi;
      return [(clear+out)*sin(a),spring+(rise+out)*cos(a)];
    }
    for(let i=0;i<n;i++){
      const [x0,y0]=ring(i),[x1,y1]=ring(i+1);
      const [u0,v0]=ring(i,edge),[u1,v1]=ring(i+1,edge);
      const at=(x,y,t)=>[x,y,half*(1-t)+Math.abs(x)*t];
      for(let k=0;k<9;k++){
        const t0=k/9,t1=(k+1)/9;
        const a=(i/n-.5)*pi;
        relief([at(x0,y0,t0),at(x0,y0,t1),at(x1,y1,t1),at(x1,y1,t0)],
          courses[(i*37+k*3)%7],[-.016*sin(a),-.016*cos(a),0],.034);
      }
      // Radial voussoirs, projecting hood and recessed backing wall.
      const face=(a,b)=>[a,b,half+.021];
      relief([face(x0,y0),face(x1,y1),face(u1,v1),face(u0,v0)],
        arch[(i*23)%5],[0,0,.113],.031);
      const [ox0,oy0]=ring(i,edge+.107), [ox1,oy1]=ring(i+1,edge+.107);
      relief([face(u0,v0),face(u1,v1),face(ox1,oy1),face(ox0,oy0)],chalk,[0,0,.161],.041);
      quad([[u0,v0,half],[u1,v1,half],[u1,top-.22,half],[u0,top-.22,half]],soot);
      quad([face(x1,y1),face(x0,y0),at(x0,y0,0),at(x1,y1,0)],ash);
    }
    for(const sign of [-1,1]){
      const outer=clear+edge;
      const x0=sign>0?outer:-half,x1=sign>0?half:-outer;
      quad([[x0,spring,half],[x1,spring,half],[x1,top-.22,half],[x0,top-.22,half]],ash);
    }
    // Clip each horizontal course against the outer ellipse. This also
    // gives each side wall a different bond near the arch shoulders.
    const courseH=(top-.28-spring)/16;
    const limit=y=>Math.max(0,(clear+edge+.071)*
      Math.sqrt(Math.max(0,1-((y-spring)/(rise+edge+.071))**2)));
    for(let k=0;k<16;k++){
      const y=spring+courseH*k;
      const u0=limit(y),u1=limit(y+courseH);
      for(const sign of [-1,1]){
        let x0=u0,x1=u1;
        const width=.57+.026*(k%4);
        const n=Math.max(1,Math.round((half-u0)/width));
        for(let i=0;i<n;i++){
          const stop=i===n-1?half:half-(n-1-i)*width+.063*(k%3-1);
          const p=(u,h)=>[sign*u,h,half+.006];
          const shape=[p(x0,y),p(stop,y),p(stop,y+courseH),p(x1,y+courseH)];
          relief(sign>0?shape:shape.reverse(),courses[(i*13+k*5)%7],[0,0,.023],.033);
          x0=x1=stop;
        }
      }
    }
  });
}
// Courses wrap back into the tunnel, with larger blocks alternating across
// the two inner faces. The guard allows 18 cm for the projecting plinth.
function abutment(){
  const side=half-clear;
  const x=clear+side/2;
  return carve(({block,box})=>{
    block(side+.318,.49,side+.318,0x4c504b,x,-.122,x,.044);
    block(side+.244,.255,side+.244,ash,x,.231,x,.024);
    block(side+.198,.092,side+.198,arch[3],x,.391,x,.016);
    block(side+.099,.102,side+.099,arch[2],x,.481,x,.023);
    box(side-.047,2.09,side-.047,soot,x,1.54,x);
    const h=.288;
    for(let k=0;k<6;k++){
      const y=.53+h*(k+.5);
      for(const sign of [-1,1]){
        const v=x+sign*(side/2-.129);
        const widths=k%2?[.77,.782]:[.836,.674,.55];
        let a=k%2?.254:0;
        for(const width of widths){
          const u=clear+a+width/2;
          const shade=arch[(k*3+Math.round(a*4))%5];
          block(width-.008,h-.009,.257,shade,u,y,v,.017);
          a+=width;
        }
        a=k%2?0:.254;
        for(const width of (k%2?[.53,.69,.84]:[.806,.746])){
          const u=clear+a+width/2;
          const shade=arch[(k*3+Math.round(a*4)+1)%5];
          block(.257,h-.01,width-.008,shade,v,y,u,.016);
          a+=width;
        }
      }
    }
    block(side+.084,.097,side+.084,arch[0],x,2.301,x,.017);
    block(side+.102,.146,side+.102,courses[1],x,2.419,x,.021);
    block(side+.242,.095,side+.242,arch[1],x,2.538,x,.023);
    block(side+.278,.129,side+.278,chalk,x,2.639,x,.018);
  });
}

function parapet(){
  const edge=half-.24;
  return carve(({block,post,box,turn})=>{
    block(half*2+.171,.12,.53,ash,0,top-.298,half-.155,.018);
    block(half*2+.34,.087,.62,arch[3],0,top-.207,half-.14,.016);
    block(half*2+.51,.186,.744,chalk,0,top-.093,half-.113,.028);
    block(edge*2,.13,.271,arch[0],0,top+.065,edge,.018);
    const n=8;
    const gap=2*edge/n;
    for(let i=0;i<n;i++){
      const u=i*gap-edge;
      const c=u+gap/2;
      block(.248,.172,.248,ash,u,top+.129,edge,.016);
      block(.184,.815,.184,arch[1],u,top+.576,edge,.013);
      block(.229,.076,.229,chalk,u,top+.952,edge,.014);
      turn([[.067,.971],[.063,1.018],[.096,1.063],[.093,1.104],[.065,1.139],[0,1.174]],arch[4],u,top,edge,8);
      block(gap-.177,.105,.136,arch[0],c,top+.842,edge,.014);
      box(gap-.185,.123,.123,arch[2],c,top+.313,edge);
      for(const o of [-1,0,1]){
        post(.053,.423,arch[3],c+o*.361,top+.581,edge,8,.068);
        box(.181,.145,.164,arch[4],c+o*.459,top+.19,edge);
      }
    }
  });
}

export const elevations=Array.from({length:4},(_,k)=>[0,0,0,k*pi/2]);

export function buildVault(root,detail,stone){
  const surface=vaultSurface();
  copies(root,'qingxi-groin-vaults',surface,stone,elevations);
  copies(root,'qingxi-granite-piers',abutment(),stone,elevations);
  copies(detail,'qingxi-tower-parapet',parapet(),stone,elevations);
  const landing=carve(({box})=>{
    box(half*2,.293,half*2,arch[0],0,top-.158,0);
  });
  solid(root,'qingxi-bell-deck',landing,stone);
}
