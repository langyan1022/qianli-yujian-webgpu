import * as T from 'three/webgpu';
import {joinery,signs,gum,ink,brass,cedar,half,CLOTH,METAL,PAINT} from '../world/landmark-joinery.js';
import {footed} from './court-cabinetry.js';

const {sin,cos,PI}=Math;
const coral=0xb4341d,gold=0xe7ae51,jade=0x4f9683,milk=0xf2d99e;
const pearl=new T.SphereGeometry(1,11,8);
const small=new T.SphereGeometry(1,8,5);
const rod=new T.CylinderGeometry(1,1,1,9);
const bangle=new T.TorusGeometry(.094,.011,8,30);
const red=0x632317,damask=0x254642;
const coin=new T.CylinderGeometry(.039,.04,1,13);

function blossom(m,x,y,z,turn,col){
  for(let i=0;i<5;i++){
    const a=turn+i*2*PI/5;
    const petal=(h,d,r,c)=>m.part(pearl,c,x+.031*cos(a),y+h,z+.031*sin(a),d,r,.014,0,-a,0,METAL);
    petal(.007,.034,.009,gold);
    petal(.013,.027,.008,col);
  }
  m.part(pearl,milk,x,y+.021,z,.022,.022,.022,0,0,0,METAL);
}

function pin(m,x,y,z,col){
  m.part(rod,brass,x,y,z,.006,.316,.006,half,0,0,METAL);
  m.part(rod,gold,x-.014,y,z-.006,.006,.288,.006,half,.055,0,METAL);
  for(const dz of [.074,.098,.126])m.part(rod,gold,x,y,z+dz,.01,.016,.01,half,0,0,METAL);
  blossom(m,x,y,z+.153,.464,col);
  blossom(m,x+.044,y+.016,z+.222,.694,jade);
}

export function hairpin(){
  const m=joinery(true);
  pin(m,0,0,0,coral);
  return m.finish();
}

function casket(m,x,y,z,index){
  const {box,part}=m;
  const w=.687,d=.489;
  box(ink,x,y+.019,z,w,.038,d);
  box(index===1?red:damask,x,y+.046,z,w-.028,.027,d-.029,CLOTH);
  for(const f of signs){
    box(red,x+f*w*.493,y+.043,z,.028,.086,d+.018,PAINT);
    box(red,x,y+.043,z+f*d*.495,w,.086,.027,PAINT);
    for(const s of signs){
      box(brass,x+s*(w*.5-.04),y+.067,z+f*(d*.5+.011),.085,.034,.016,METAL);
      box(brass,x+s*(w*.5+.009),y+.067,z+f*(d*.5-.034),.016,.034,.084,METAL);
    }
  }
  if(!index){
    for(let k=-1;k<=1;k++){
      const u=x+k*.197;
      part(bangle,k?jade:gold,u,y+.075,z,.916,.916,1.1,half,0,0,METAL);
      for(let j=0;j<14;j++){
        const a=j*PI/7;
        part(small,k?milk:coral,u+.086*cos(a),y+.079,z+.086*sin(a),.016,.017,.016,0,0,0,METAL);
      }
    }
  }else if(index===1){
    for(let i=-1;i<=1;i++)pin(m,x+i*.189,y+.074,z-.041,i===0?jade:milk);
  }else{
    for(let i=-2;i<=2;i++){
      const u=x+i*.111;
      const h=.027+.023*((i+9)%3);
      part(coin,brass,u,y+.061+h*.5,z,1,h,1,0,0,0,METAL);
      box(ink,u,y+.061+h,z,.024,.002,.024);
    }
  }
}

export const bench=.514,stallDepth=.822;
export function jewellery(m,x,y,z){
  const {box}=m;
  footed(m,x,z,y,3.586,1.149,.912,true,true,true);
  const h=y+.921;
  box(0x692920,x,h,z,3.292,.014,.955,CLOTH);
  for(const s of signs){
    casket(m,x+s*1.164,h+.012,z+.179,s>0?1:0);
    box(cedar,x+s*1.351,h+.039,z-.318,.415,.051,.238);
    box(gum,x+s*1.351,h+.071,z-.318,.423,.033,.243);
    box(brass,x+s*1.351,h+.056,z-.189,.073,.059,.017,METAL);
  }
  casket(m,x,h+.012,z+.177,2);
  footed(m,x,z-stallDepth-.058,y,.652,.574,bench-.034);
  box(damask,x,y+bench-.021,z-stallDepth-.058,.603,.041,.524,CLOTH);
}
