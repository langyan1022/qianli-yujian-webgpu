import * as T from 'three/webgpu';
import {joinery,PI,ink,brass,signs,STONE,PAINT,METAL} from '../world/landmark-joinery.js';
import {nameBoard} from './palace-timber.js';
import {swag,streamer,beadFringe} from './wine-drapery.js';

const bamboo=new T.CylinderGeometry(.856,1,1,10);
const ring=new T.CylinderGeometry(1,1,1,12);
const red=0x8b321f,green=0x2f625d,dark=0x4e271b,ochre=0xb48a47;
const {abs}=Math;

// A temporary tied timber frame. The two wings lean out from the uprights,
// with paired poles fore and aft and short tapered spars carrying pennants.
function lattice(m,detail,k,tone){
  const {box,strut,part}=m;
  for(const s of signs){
    for(const i of [0,1]){
      const x=s*(i?6.177:2.683)*k,h=k*(i?7.439:10.781),r=i?.141:.189;
      // The outer inns straddle road fill and the lower meadow.
      box(0x635949,x,-.286,0,.846*k,1.036,1.874*k,STONE);
      for(const f of signs){
        const z=f*.583*k;
        part(ring,0x827861,x,.326,z,.351*k,.197,.351*k,0,0,0,STONE);
        part(ring,0xa59070,x,.467,z,.257*k,.111,.244*k,0,0,0,STONE);
        part(bamboo,i?0x82442b:0x76291d,x,.233+h*.5,z,r*k,h,r*k,0,0,0,PAINT);
        for(const y of [.633,3.807,4.736,5.988,i?6.399:8.171]){
          for(const a of signs)part(ring,a===1?brass:ink,x,y*k+a*.041,z,(r+.028)*k,.063,(r+.028)*k,0,0,0,METAL);
        }
        strut([x,k*(i?4.218:6.872),z],[x,k*(i?5.674:8.47),-z],.074*k,.084*k,0x9c703b);
        if(i){
          for(let j=0;j<2;j++)strut([x,k*(3.627+j*1.76),z],[x+s*2.56*k,k*(6.39+j*1.48),z],.128*k,.149*k,dark);
          strut([x,k*8.266,z],[x+s*3.024*k,k*7.18,z],.112*k,.094*k,ochre);
        }else{
          strut([x,h-.394,z],[0,12.339*k,z],.153*k,.185*k,red);
          strut([x,h-1.187,z],[0,11.357*k,z],.092*k,.114*k,ochre);
        }
      }
      m.solid(x,-.57,0,.691*k,h+.688,1.677*k,'welcome-post');
      for(const y of [3.913,4.862,i?6.293:8.147])box(dark,x,y*k,0,.191*k,.187*k,1.91*k);
      const u=(i?7.943:2.683)*s*k;
      const top=(i?10.653:11.678)*k;
      part(bamboo,dark,u,top-2.561*k,0,.067*k,5.367*k,.065*k);
      part(ring,brass,u,top+.139*k,0,.089*k,.145*k,.086*k,0,0,0,METAL);
      streamer(m,u,top,0,s*(i?1.535:.779)*k,(i?2.434:1.593)*k,i?tone:ochre);
      if(i)strut([x,7.371*k,0],[u,9.041*k,0],.092*k,.103*k,red);
    }
    for(let j=0;j<5;j++){
      const x=s*(2.683+(j+.5)*.691)*k;
      for(const a of signs){
        strut([x-.368*k,5.131*k,-.338*a],[x+.368*k,6.356*k,.338*a],.052,.069,green);
      }
    }
    box(red,0,4.581*k,s*.669*k,13.194*k,.262*k,.233*k,PAINT);
    box(green,0,4.881*k,s*.671*k,13.571*k,.33*k,.269*k,PAINT);
    box(ochre,0,5.073*k,s*.69*k,13.638*k,.061*k,.289*k,PAINT);
    box(ink,0,6.532*k,s*.644*k,14.379*k,.232*k,.223*k);
    box(red,0,8.732*k,s*.698*k,6.786*k,.312*k,.254*k,PAINT);
  }
  for(const y of [6.27,8.439]){
    const span=(y<7?7.489:3.513)*k;
    for(const s of signs){
      box(green,0,y*k,s*.471*k,2*span,.224*k,.493*k,PAINT);
      for(let i=0;i<7;i++){
        const x=s*i*span/7;
        if(!i&&s<0)continue;
        detail.add('corbel',x,(y-.241)*k,-.031,.239*k,.219*k,.417*k);
        detail.face(0,0,0,PI);
        detail.add('corbel',-x,(y-.241)*k,-.031,.239*k,.219*k,.417*k);
        detail.face(0,0,0,0);
      }
    }
  }
  for(let j=-2;j<=2;j++)for(const s of signs){
    strut([j*k,8.979*k,s*.612*k],[(j+s*.743)*k,10.461*k,s*.612*k],.081,.092,dark);
  }
  box(red,0,9.129*k,0,5.842*k,.197*k,1.619*k,PAINT);
  box(red,0,10.334*k,0,5.879*k,.161*k,1.416*k,PAINT);
  m.solid(0,4.405*k,0,13.173*k,2.366*k,1.34*k,'lintel');
  m.solid(0,6.523*k,0,5.62*k,3.891*k,1.37*k,'lintel');
}

export function welcomeFrame(kit,x,y,z,{scale:k=1,yaw=0,label}){
  return kit.landmark(x,y,z,yaw,14.47*k,'song-welcome-frame',detail=>{
    const m=joinery(true),{box}=m;
    const tone=abs(x)%3===1?0x356361:0x992f1d;
    const plan={label,d:0,red};
    lattice(m,detail,k,tone);
    for(const rear of [false,true]){
      const turn=rear?PI:0;
      m.frame(0,0,0,turn);
      detail.face(0,0,0,turn);
      nameBoard(m,plan,0,7.494*k,.821*k,4.54*k,1.334*k);
      const row=(u,v,r)=>{
        const h=2.37*r;
        box(dark,u*k,v*k+h,.827*k,.089,.117,1.57*k);
        detail.add('lantern',u*k,v*k,1.543*k,r);
        m.site.lights.push([(rear?-1:1)*u*k,v*k,(rear?-1:1)*1.543*k,r]);
      };
      swag(m,0,4.586*k,.926*k,5.111*k,.942*k,tone);
      for(const s of signs){
        swag(m,s*4.417*k,4.58*k,.926*k,3.294*k,.782*k);
        swag(m,s*4.411*k,6.418*k,.931*k,3.363*k,.811*k,green);
        row(s*2.639,3.94,.378*k);
        row(s*5.966,3.921,.366*k);
        row(s*7.929,6.148,.397*k);
        row(s*2.369,9.555,.367*k);
      }
      row(0,10.795,.454*k);
      for(let j=-1;j<=1;j++)detail.add('beam',j*4.466*k,4.844*k,.811*k,.675*k,.537*k,.53*k);
      if(k>1.17)beadFringe(m,0,6.457*k,.947*k,5.049*k,.87*k);
    }
    m.reset();
    plan.board.reverse=true;
    return {geometry:m.finish(),site:m.site,plan};
  });
}
