import * as THREE from 'three/webgpu';
import {carve,bark,cedar,dark,brass} from './river-craft.js';

const {PI,cos,sin}=Math;
const straw=0xc8974d,cane=0x986536,sinew=0x9b8052,pine=0x7b4830;
const cover=0xfaf5eb;
const half=1.127;
export const plank=.831;

// Trestles and lap joints are shared by folding stalls. The irregular
// course at the bottom can sink into a pitched street without floating.
export function trestle(){
  return carve(({block,box,span})=>{
    for(let i=-1;i<=1;i++){
      block(2.254,.074,.263,[0x95603e,0x925337,0x89522f][i+1],0,plank-.037,i*.266,.009);
    }
    for(const s of [-1,1]){
      const x=.828*s;
      block(.189,.114,.818,dark,x,plank-.117,0,.008);
      span([x,.23,-.288],[x,.23,.288],.049,.064,bark);
      block(1.826,.089,.092,pine,0,.411,s*.272,.006);
      block(2.183,.138,.046,bark,0,.696,.369*s,.007);
      box(2.167,.016,.022,0xb37b4e,0,.726,.388*s);
      for(const k of [-1,1]){
        span([x,-.228,k*.334],[x,.723,k*.256],.102,.093,cedar);
        span([x,.291,k*.282],[x*.483,.705,k*.271],.046,.052,bark);
        span([x,.461,k*.259],[x,.461,k*.337],.019,.018,brass,8);
        span([x,.67,k*.355],[x,.67,k*.408],.024,.024,dark,9);
        block(.142,.117,.143,0x594d42,x,.033,k*.311,.011);
      }
    }
    for(let i=0;i<4;i++)box(1.633,.032,.151,bark,0,.262,(i-1.5)*.165);
    // Stow a stack of lidded wicker boxes under the selling bench.
    for(let i=0;i<3;i++){
      const x=(i-1)*.467;
      block(.427,.299,.41,i===2?bark:0x8f5731,x,.431,.008,.013);
      for(const s of [-1,1]){
        box(.018,.334,.424,sinew,x+.167*s,.447,.008);
        box(.418,.025,.415,cane,x,.431+.081*s,.008);
      }
      block(.44,.046,.422,cedar,x,.594,.008,.007);
      box(.117,.064,.018,0x3e3426,x,.463,.216);
    }
  });
}

export function awnFrame(){
  return carve(({span,block,box})=>{
    for(const s of [-1,1]){
      const x=s*(half-.083);
      span([x,-.117,-.32],[x,2.675,-.32],.041,.048,cedar,10);
      for(const y of [.647,1.477,2.145,2.589]){
        span([x,y-.022,-.32],[x,y+.022,-.32],.051,.051,sinew,9);
      }
      span([x,2.021,-.32],[x,2.508,.56],.028,.031,cane,7);
      span([x,2.274,-.32],[x,2.674,-1.051],.027,.028,cane,7);
      span([x,2.681,-1.187],[x,2.411,.871],.035,.036,bark,9);
      span([x,2.241,-.32],[x*.67,2.583,-.32],.027,.029,bark,7);
      block(.125,.142,.136,bark,x,2.534,-.32,.009);
      for(const z of [-1.09,.802]){
        const h=z>0?2.426:2.674;
        box(.128,.072,.133,cane,x,h,z);
        if(s>0)span([-1.266,h,z],[1.266,h,z],.029,.03,cedar,9);
      }
    }
    span([-1.177,2.574,-.32],[1.177,2.574,-.32],.032,.039,bark,10);
  });
}

function awnShape(u,v){
  const c=2*u-1,f=.013*sin(PI*(v*1.51+u*22))+.007*cos(u*28*PI);
  return [1.223*c,2.735-.269*v-.119*(1-c*c)-.041*sin(2*PI*v)+f,-1.151+2.029*v+.011*cos(PI*(v*2-u*8))];
}

export function stretchedRoof(){
  return carve(({panel})=>{
    const fringe=(u,v)=>{
      const [x,y,z]=awnShape(u,1);
      return [x,y-(.158+.056*Math.abs(sin(PI*u*10)))*v,z+.026*v+.013*sin(38*u+v)];
    };
    panel(60,10,awnShape,cover,(u,v,i,j,c)=>{
      const seam=i%10;
      return c.multiplyScalar(.854+.096*cos(PI*(v*1.51+u*22))+(seam>0&&seam<3?.123:0));
    });
    panel(60,3,fringe,0xf2e0bc);
    for(const v0 of [.196,.739]){
      panel(60,1,(u,v)=>{
        const p=fringe(u,v0+v*.074);
        p[2]+=.006;
        return p;
      },v0<.35?0xfffbde:0x845f33);
    }
    for(const s of [-1,1]){
      panel(22,1,(u,v)=>{
        const p=awnShape(s<0?0:1,u);
        p[1]-=v*.068;
        return p;
      },0xbda274);
    }
  });
}

const ribs=22;
const cap=(u,v)=>{
  const a=u*2*PI,r=(.061+1.115*v)*(1-.014*cos(2*PI*u*ribs));
  const y=2.927-.316*v-.257*v*v+.027*v*cos(2*PI*u*ribs);
  return [r*cos(a),y,r*sin(a)-.126];
};

export function bambooFrame(){
  return carve(({post,span,turn,put})=>{
    post(.038,3.026,cane,0,1.411,-.126,12,.045);
    for(let k=0;k<9;k++){
      post(.046,.019,sinew,0,.947+k*.194,-.126,10);
    }
    post(.069,.219,cedar,0,2.208,-.126,12);
    post(.074,.03,brass,0,2.282,-.126,12);
    turn([[.041,0],[.135,.057],[.13,.093],[.043,.129],[.038,.212],[0,.244]],bark,0,2.84,-.126,16);
    put(new THREE.TorusGeometry(.064,.009,5,12),brass,0,3.111,-.126);
    for(let i=0;i<ribs;i++){
      const rib=v=>{
        const p=cap(i/ribs,v);p[1]-=.019;return p;
      };
      for(let j=0;j<4;j++)span(rib(j/4),rib((j+1)/4),.014,.012,cane,6);
      span([0,2.219,-.126],rib(.51),.012,.012,straw,6);
      span(rib(.962),rib(1.032),.012,.018,bark,7);
      if(i%2)continue;
      const [x,y,z]=rib(1);
      span([x,y,z],[x,y-.087,z],.006,.006,sinew,6);
      post(.015,.073,i%4===0?0x9d3226:brass,x,y-.117,z,7,.021);
    }
  });
}

export function oiledPaper(){
  return carve(({panel})=>{
    panel(ribs*4,10,cap,cover,(u,v,i,j,c)=>{
      const seam=i%4===0?.94:.81;
      return c.multiplyScalar(seam+.045*sin(u*94+.019*j));
    });
    for(const [a,b,tint] of [[.165,.018,0xe5b66c],[.774,.018,0xfff6d2],[.835,.064,0xffeabc],[.937,.018,0x664126]]){
      panel(ribs*4,1,(u,v)=>{
        const p=cap(u,a+v*b);p[1]+=.006;return p;
      },tint);
    }
  });
}
