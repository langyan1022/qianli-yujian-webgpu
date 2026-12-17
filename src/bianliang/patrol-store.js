import * as T from 'three/webgpu';
import {joinery,ink,cedar,gum,oak,brass,half,PI,signs,STONE,CLOTH,METAL,PAINT}
  from '../world/landmark-joinery.js';
import {desk,shelf} from './court-cabinetry.js';
import {hang} from './music-gate.js';

const tub=new T.LatheGeometry([[0,0],[.172,0],[.177,.022],[.217,.329],[.217,.365],
  [.194,.365],[.193,.339],[.153,.028],[0,.028]].map(([r,y])=>new T.Vector2(r,y)),18);
const handle=new T.TorusGeometry(.201,.012,5,18,PI);
const loop=new T.TorusGeometry(1,.052,6,19);
const drum=new T.CylinderGeometry(1,1,1,16);
const vessel=new T.LatheGeometry([[0,0],[.352,.006],[.371,.062],[.488,.249],[.521,.635],[.476,.749],
  [.456,.812],[.477,.834],[.471,.869],[.415,.874],[.411,.806],[.398,.641],[.308,.07],[0,.07]]
  .map(([r,y])=>new T.Vector2(r,y)),32);
export const ledger={x:1.728,z:.348,side:-5.003};

function bucket(m,x,y,z,c){
  const {part}=m;
  part(tub,c,x,y,z);
  for(const [r,h] of [[.191,.073],[.216,.311]]){
    part(loop,0x514337,x,y+h,z,r,r,r,half,0,0,METAL);
  }
  part(handle,0x775936,x,y+.311,z,1,1,1,0,0,0,METAL);
  part(drum,brass,x,y+.506,z,.019,.142,.019,0,0,half);
}

function cistern(m,x,z,k){
  const {part,box}=m;
  box(0x7e7463,x,.081,z,1.172,.162,1.168,STONE);
  part(vessel,k%2?0x514533:0x485349,x,.161,z,1,1,1,0,0,0,STONE);
  part(drum,0x3c5551,x,.916,z,.425,.018,.425,0,0,0,PAINT);
  if(m.near){
    for(const h of [.43,.693])part(loop,0x6f604b,x,h,z,.507,.51,.507,half);
    m.strut([x-.35,1.047,z-.364],[x+.434,1.038,z+.206],.052,.044,oak);
    part(tub,0xa77544,x-.316,1.031,z-.302,.462,.272,.462);
  }
  m.solid(x,0,z,1.119,1.109,1.119,'water-storage');
}

function ladders(m){
  const {box,strut}=m;
  for(let i=0;i<2;i++){
    const x=-2.664+i*1.451,h=2.792-i*.154;
    for(const s of signs){
      strut([x+s*.372,0,.534],[x+s*.372,h,-1.359],.081,.091,i?cedar:oak);
    }
    for(let j=1;j<=9;j++){
      const f=j*.097;
      box(0xa77142,x,h*f,.534-f*1.893,.881,.054,.076);
    }
    m.solid(x,0,-.417,.861,h,1.927,'patrol-ladder');
  }
}

function pails(m,x,w){
  const {box}=m;
  for(const s of signs)for(const k of signs){
    box(gum,x+s*(w*.5-.08),.758,-.355+k*.368,.089,1.518,.096);
  }
  const count=Math.floor((w-.144)/.562);
  for(const h of [.188,.946]){
    box(oak,x,h-.037,-.355,w,.074,.957);
    if(m.near){
      for(let j=0;j<count;j++)bucket(m,x+(j-(count-1)*.5)*.562,h,-.186,j%2?0x825037:0xba8046);
    }
  }
  box(gum,x,1.519,-.355,w,.072,.943);
  if(m.near){
    for(let j=-1;j<=1;j++){
      for(let k=0;k<5;k++){
        m.part(loop,0xb48852,x+.769*j,1.571+.037*k,-.354,
          .297,.324,.351,half,.097*k,.071*k,CLOTH);
      }
    }
  }
  m.solid(x,0,-.355,w,1.799,1.035,'bucket-stand');
}

function shelter(m){
  const {box}=m;
  const hw=4.586;
  for(const i of [-3,-1,1,3]){
    const x=i*hw/3;
    m.post(x,1.248,0,2.781,.102,gum);
    m.bracket(x,2.634,1.031);
    m.strut([x,2.21,1.24],[x,2.98,.31],.097,.117,cedar);
    box(cedar,x,2.948,-.091,.133,.157,3.443);
  }
  box(ink,0,2.721,1.243,9.493,.189,.192);
  box(0x456158,0,2.783,1.366,9.637,.137,.083,PAINT);
  box(ink,0,2.982,-.059,9.731,.144,3.366);
  m.solid(0,2.602,1.173,9.592,.417,.424,'patrol-beam');
  m.solid(0,2.917,-.059,9.711,.188,3.297,'patrol-eave');
  m.roof(0,3.056,.033,10.807,3.989,1.388,{gable:true,tone:0x43484a});
  if(m.near)for(const s of signs){
    box(cedar,3.107*s,2.701,1.589,.074,.102,1.121);
    hang(m,3.107*s,2.65,1.926,.159,.187);
  }
}

export function patrolStore(near,office){
  const m=joinery(near);
  shelter(m);
  if(office){
    desk(m,ledger.x,0,ledger.z,1,'ink');
    shelf(m,-1.817,0,-1.052,3.455,3);
    cistern(m,-3.79,.378,1);
    for(const s of signs)m.post(s*4.586,-1.289,0,2.851,.106);
  }else{
    ladders(m);
    pails(m,1.489,3.042);
    cistern(m,3.836,.014,0);
    cistern(m,-3.834,-.178,1);
  }
  return {site:m.site,geometry:m.finish()};
}
