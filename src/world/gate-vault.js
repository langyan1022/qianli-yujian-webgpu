import * as THREE from 'three/webgpu';
import {stonework,carve,granite,pale,grey,cinnabar,cedar,dark,brass,bark} from './river-craft.js';

const {PI,cos,sin}=Math;
const faceStone=[0x746f65,0x797875,0x706966,0x686667,0x716d63,0x777262,0x69665e];
const ringStone=[0xafa691,0x99998e,0xb3ac99,0x9b978b,0xa9a18a];
const baseStone=[0x6a675c,0x55564e,0x656052,0x58584e];
export const landGate={inner:4.66,wing:4.6,depth:3,spring:4.30,rise:1.256};
export const canalGate={inner:5.2,wing:3.4,depth:2.3,spring:3.65,rise:2.201};

// Every vault is built from two facades, a bonded intrados and returns into
// real masonry piers. The spring line retains the original clear rectangle.
export function gateVault(profile,top){
  const {inner,wing,depth,spring,rise}=profile;
  const extent=inner+wing, band=.452, edge=inner+band;
  const crest=top-.218, start=profile===canalGate?-.986:-.23;
  return stonework((quad,relief)=>{
    const n=33;
    function ring(k,thick=0){
      const a=PI*(k/n-.5);
      return [sin(a)*(inner+thick),spring+cos(a)*(rise+thick)];
    }
    function stones(wall,x0,x1,y0,y1,count,offset,brick=faceStone,step=.034) {
      const dx=(x1-x0)/count;
      for(let i=0;i<count;i++){
        const a=x0+i*dx,b=x0+(i+1)*dx;
        const p=(x,y)=>wall(x,y);
        relief([p(a,y0),p(b,y0),p(b,y1),p(a,y1)],brick[(offset+3*i)%brick.length],wall.lift,step);
      }
    }
    for(let i=0;i<n;i++){
      const [x,y]=ring(i),[u,v]=ring(i+1);
      const theta=((i+.5)/n-.5)*PI;
      for(let j=0;j<7;j++){
        const a=depth*(2*j/7-1), b=depth*(2*(j+1)/7-1);
        relief([[x,y,a],[u,v,a],[u,v,b],[x,y,b]],faceStone[(i+3*j)%7],
          [-.012*sin(theta),-.011*cos(theta),0],.029);
      }
    }

    for(const sign of [-1,1]){
      // Build each side in its own right-handed local coordinates.
      const front=(x,y,out=0)=>[x*sign,y,sign*(depth+.032+out)];
      front.lift=[0,0,sign*.019];
      const side=(z,y)=>[sign*(inner+.002),y,z*sign];
      side.lift=[-.008*sign,0,0];
      for(let j=0;j<11;j++){
        const a=start+(spring-start)*j/11,b=start+(spring-start)*(j+1)/11;
        stones(side,-depth,depth,a,b,6+j%2,j*3,j<3?baseStone:faceStone);
      }
      for(let i=0;i<n;i++){
        const [x,y]=ring(i),[u,v]=ring(i+1);
        const [f,g]=ring(i,band),[r,s]=ring(i+1,band);
        const key=i===(n-1)/2;
        const thickness=key?.169:.118;
        const a=front(x,y),b=front(u,v);
        relief([a,b,front(r,s),front(f,g)],key?pale:ringStone[(i*17)%5],[0,0,sign*thickness],.031);
        const [lx,ly]=ring(i,band+.111),[rx,ry]=ring(i+1,band+.111);
        relief([front(f,g),front(r,s),front(rx,ry),front(lx,ly)],granite,[0,0,sign*.083],.032);
        quad([front(u,v),front(x,y),front(x,y,-.032),front(u,v,-.032)],grey);
        const h=.5*(s+g),count=Math.max(1,Math.round((crest-h)/.347));
        for(let j=0;j<count;j++){
          const l=j/count,t=(j+1)/count;
          const p=(x,y,k)=>front(x,y*(1-k)+crest*k,-.047);
          relief([p(f,g,l),p(r,s,l),p(r,s,t),p(f,g,t)],
            faceStone[(i*5+3*j)%7],[0,0,sign*.023],.033);
        }
      }
      for(const dir of [-1,1]){
        const a=dir>0?inner:-edge, b=dir>0?edge:-inner;
        for(let i=0;i<10;i++){
          const y0=start+(spring-start)*i/10,y1=start+(spring-start)*(i+1)/10;
          relief([front(a,y0),front(b,y0),front(b,y1),front(a,y1)],
            ringStone[i%5],[0,0,sign*.123],.038);
        }
        const h0=dir>0?edge:-extent,h1=dir>0?extent:-edge;
        // Return the same courses around the corner into the wall.
        // Reverse the bond on the opposite jamb to keep both normals out.
        const back=(u,y)=>front(extent*dir,y,-.37-u*dir);
        back.lift=[sign*dir*.017,0,0];
        for(let j=0;j<19;j++){
          const y0=start+(crest-start)*j/19,y1=start+(crest-start)*(j+1)/19;
          const palette=j<3?baseStone:faceStone;
          stones(front,h0,h1,y0,y1,4+j%2,j*5,palette);
          stones(back,-.37,.37,y0,y1,1+j%2,j*5+1,palette);
        }
      }
      const course=(y,h,z,length,tone)=>{
        const k=length*.5;
        quad([front(-k,y,z),front(k,y,z),front(k,y+h,z),front(-k,y+h,z)],tone);
        for(const height of [y,y+h])
          quad([front(-k,height,-.121),front(k,height,-.121),front(k,height,z),front(-k,height,z)],tone,.83);
      };
      course(crest-.22,.106,.081,2*extent,grey);
      course(crest-.114,.118,.143,2*extent+.122,pale);
      course(crest+.004,.192,.193,2*extent+.34,granite);
    }
  },0x4c463f);
}

// Hinge and raised handles project into the passage even when both leaves are open.
export const openLeaf={x:landGate.inner-.19,z:-.381,depth:3.132};

export function gateDoors(){
  return carve(({box,block,post,put,oval})=>{
    for(const side of [-1,1]){
      const x=side*openLeaf.x,{depth,z:mid}=openLeaf;
      const face=x-.126*side;
      box(.139,3.872,depth,dark,x,2.023,mid);
      for(let i=0;i<11;i++){
        const z=mid+depth*((i+.5)/11-.5);
        block(.071,3.798,depth/11-.007,i%2?0x782712:cinnabar,x-.083*side,2.023,z,.01);
        if(i%2)for(let j=0;j<7;j++)
          oval(.043,.055,.056,brass,face-.019*side,.486+j*.511,z,0,7);
      }
      for(const s of [-1,1]){
        const z=mid+s*(depth*.5-.063);
        block(.214,3.898,.161,bark,x-.034*side,2.028,z,.021);
        for(const y of [.32,1.136,2.869,3.782])box(.238,.068,.169,brass,x-.034*side,y,z);
      }
      for(const y of [.194,1.776,3.85]) {
        block(.074,.119,depth,cedar,face,y,mid,.014);
        box(.075,.032,depth,brass,face,y+.053,mid);
      }
      const z=.774;
      post(.092,4.295,dark,x,2.153,-1.952);
      oval(.047,.166,.174,0x916733,face-.034*side,1.641,z,0,8);
      const ring=new THREE.TorusGeometry(.153,.021,6,16).rotateY(PI*.5);
      put(ring,brass,face-.082*side,1.523,z);
    }
  });
}

export function gateBoards(inner){
  return carve(({block,box,span,post})=>{
    block(3.864,1.012,.193,dark,0,0,0,.056);
    block(3.726,.953,.219,cedar,0,0,.008,.037);
    for(const side of [-1,1]){
      block(.124,.994,.254,bark,side*1.886,0,0,.019);
      box(.028,.936,.261,brass,side*1.859,0,0);
      const x=(inner+.53)*side;
      // The lower lights hang above the pier and outside the carriageway.
      box(.152,.97,.146,cedar,x,0,0);
      box(.108,.112,.927,bark,x,.164,.405);
      span([x,-.341,.015],[x,.141,.679],.061,.069,cinnabar,6);
      post(.084,.259,brass,x,.196,.824,8);
    }
    for(const y of [-.481,.481])box(3.593,.025,.25,brass,0,y,0);
  });
}
