import * as THREE from 'three/webgpu';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {carve,solid,copies,nearbyCopies,paintedStone,paintedWood,cedar,bark,cinnabar,brass,dark} from './river-craft.js';
import {paintedSigns} from './painted-plaque.js';
import {part} from './painted-part.js';
import {pavilionTiles} from './roof-tiles.js';
import {getCurvedXieshanRoofGeometries} from './xieshan-roof.js';
import {firedTiles} from '../tsl/settlement-node.js';

const {PI,abs,min,max,hypot}=Math;
const pitch=2.38,half=pitch*2.5,postX=2.017;
const roof=[5.433,13.226,1.596];
const red=0x7e311f, green=0x28564e, blue=0x275466, gold=0xd5af68;
const wood=[0x915d38,0x8f5737,0x9f7048,0x926344,0x8f5f3c,0xa2754f,0x85553b];

export const coveredCrossings=[
  {start:[120,776.25],end:[120,795.85],name:'north-rain-bridge',title:'疏影橋'},
  {start:[48.25,846],end:[67.85,846],name:'west-rain-bridge',title:'聽雨橋'},
  {start:[127,1014],end:[145,1014],name:'south-stream-bridge',title:'清溪風雨橋'},
];

export function crossingGeometry({start,end,name,title},ground){
  const [ax,az]=start,[bx,bz]=end;
  const span=hypot(bx-ax,bz-az),ux=(bx-ax)/span,uz=(bz-az)/span;
  const w=4.601,cx=(ax+bx)*.5,cz=(az+bz)*.5;
  const world=(x,y,z)=>[cx+x*uz+z*ux,y,cz-x*ux+z*uz];
  const height=(x,z)=>max(...[-2,0,2].map(u=>ground(x+uz*u,z-ux*u)),1.15)+.069;
  const ay=height(ax,az),by=height(bx,bz),peak=max(ay,by)+.716;
  // A level middle bay gives the seats a true horizontal datum. Ease
  // the last metres of each ramp into that bay with a zero slope.
  const profileFn=t=>{
    const u=min(1,min(t,1-t)*span/(span*.5-2.651)),base=t<.5?ay:by;
    return base+(peak-base)*(u+u*u*(1-u));
  };
  const floor=z=>profileFn(.5+z/span);
  const head=peak+3.474;
  const yaw=Math.atan2(ux,uz);
  const samples=Array.from({length:61},(_,i)=>world(0,profileFn(i/60),span*(i/60-.5)));
  return {ax,az,ay,by,ux,uz,span,halfWidth:w*.5,archRise:peak-(ay+by)*.5,profileFn,samples,
    name,title,style:'covered-timber-gallery-bridge',world,head,peak,yaw,floor,cx,cz};
}

function bridgeFeet(b){
  return carve(({block,box})=>{
    const colours=[0x807f79,0x7c7970,0x848278,0x716f64,0x66655a];
    for(const side of [-1,1]){
      const y=(side<0?b.ay:b.by)-.021,z=side*(b.span*.5-1.096);
      const n=Math.ceil((y+.761)/.512),h=(y+.761)/n;
      box(4.795,y+.61,2.395,0x4c4d45,0,(y-.864)*.5,z);
      for(let i=0;i<n;i++){
        const py=-.761+(i+.5)*h;
        const color=(j)=>py<.39?0x525748:colours[(j*3+i)%5];
        const count=4+i%2,step=4.886/count;
        for(let j=0;j<count;j++)
          block(step-.009,h-.012,.396,color(j),step*(j+.5-count*.5),py,z-1.15*side,.029);
        for(const sign of [-1,1]){
          const m=2+i%2;
          for(let j=0;j<m;j++)
            block(.249,h-.012,2.117/m-.006,color(j+3),sign*2.383,py,z+side*(-.944+2.117*(j+.5)/m),.031);
        }
      }
      block(5.187,.232,2.719,0x999887,0,y-.052,z,.043);
      for(const sign of [-1,1]){
        block(.541,.447,2.777,0x79786e,2.39*sign,y+.164,z,.033);
        block(.599,.086,2.901,0xa5a393,2.39*sign,y+.395,z,.017);
      }
    }
  });
}

function trusses(b){
  return carve(({box,block,span,post})=>{
    // Two splayed arms take the centre tie back to solid stone on
    // either bank. The end of every brace is housed in a cross beam.
    const run=b.span*.5-2.203;
    const table=b.peak-.467;
    for(const s of [-1,1]){
      const blockTop=(s<0?b.ay:b.by)-.183;
      const heel=max(.497,blockTop-1.596);
      const z=s*run,bar=s*2.44;
      block(5.02,.343,.41,cedar,0,heel,z,.018);
      block(4.972,.263,.275,cedar,0,table,bar,.019);
      for(const x of [-1.979,-.677,.677,1.979]){
        span([x,heel,z],[x,table,bar],.262,.307,bark);
        span([x,heel+.43,z],[x,table+.111,bar],.216,.226,cedar);
        post(.119,blockTop-heel+.264,dark,x,(blockTop+heel)*.5,z,8);
        const mid=(z+bar)*.5;
        const h=(table+heel)*.5;
        post(.101,b.floor(mid)-h-.017,cedar,x,(b.floor(mid)+h)*.5-.031,mid,8);
        for(let j=0;j<5;j++){
          const v=s*(j+.5)*b.span*.1;
          const a=v-s*b.span*.05,c=v+s*b.span*.05;
          span([x,b.floor(a)-.226,a],[x,b.floor(c)-.226,c],.216,.214,bark);
        }
      }
      box(4.821,.19,.223,bark,0,.5*(table+heel),(z+bar)*.5);
    }
    for(const x of [-1.979,-.677,.677,1.979])
      block(.286,.237,5.277,cedar,x,table,0,.014);
    const n=b.samples.length-1,runZ=b.span/n;
    for(let i=0;i<n;i++){
      const z0=(i/n-.5)*b.span,z1=z0+runZ,z=(z0+z1)*.5;
      const a=b.floor(z0),c=b.floor(z1),slope=Math.atan2(a-c,runZ);
      const y=(a+c)*.5;
      box(4.626,.138,hypot(c-a,runZ)+.019,dark,0,y-.053,z,slope);
      block(4.693,.065,hypot(c-a,runZ)-.005,wood[(i*3+(i>>1))%7],0,y+.044,z,.009,slope);
      if(i%4===2)block(4.891,.153,.211,cedar,0,y-.147,z,.013);
    }
  });
}

function rails(b){
  return carve(({box,block,span,post})=>{
    const edge=b.span*.5-.635;
    const stations=[-edge,-(half+edge)*.5,...Array.from({length:6},(_,i)=>pitch*(i-2.5)),
      (half+edge)*.5,edge];
    for(const s of [-1,1]){
      const x=postX*s;
      for(let i=0;i<stations.length;i++){
        const z=stations[i],y=b.floor(z);
        const tall=abs(z)<=half+.002;
        post(.193,.236,0x736c60,x,y+.166,z,10,.246);
        post(.176,.085,0x89442d,x,y+.312,z,12);
        const top=tall?b.head-.085:y+1.174;
        post(.13,top-y-.28,tall?red:bark,x,(y+.28+top)*.5,z,12,.149);
        if(!tall){
          post(.168,.108,cedar,x,top,z,10);
          post(.064,.114,brass,x,top+.106,z,8,.163);
        }
        post(.151,.035,brass,x,y+.388,z,12);
        if(!i)continue;
        const start=stations[i-1],sy=b.floor(start),len=z-start;
        const seat=i===5;
        const floor=(t,v)=>sy*(1-t)+y*t+v;
        const point=(u,v,k=0)=>[x+k*s,floor(u,v),start+len*u];
        span(point(0,.984),point(1,.984),.112,.141,red);
        span(point(0,.331),point(1,.331),.138,.119,bark);
        if(seat){
          const r=s*(postX-.274);
          for(const k of [-1,1])block(.226,.101,len-.15,cedar,r+.116*k,b.peak+.497,0,.015);
          for(const f of [-.84,.84]){
            block(.367,.437,.118,bark,r,b.peak+.269,f,.007);
            box(.355,.074,.137,red,r,b.peak+.163,f);
          }
        }
        const count=Math.round(len/.282);
        for(let j=1;j<count;j++){
          const u=j/count;
          span(point(u,.389),point(u,.912),.05,.052,cedar);
        }
        span(point(0,.798),point(1,.798),.066,.045,0xb7713d);
        if(tall&&abs(start)<half+.01)for(let j=1;j<count-1;j+=2){
          span(point(j/count,.432),point((j+1)/count,.773),.054,.047,red);
          span(point((j+1)/count,.432),point(j/count,.773),.054,.047,red);
        }
      }
    }
  });
}

function gallery(){
  return carve(({box,block,post,span})=>{
    for(const s of [-1,1]){
      const x=s*postX;
      block(.247,.23,12.481,red,x,-.594,0,.013);
      block(.265,.201,12.756,green,x,-.394,0,.012);
      box(.268,.036,12.816,gold,x,-.497,0);
      block(.362,.221,13.222,bark,x,-.143,0,.013);
      for(let j=0;j<=5;j++){
        const z=pitch*(j-2.5);
        post(.162,.113,green,x,-.786,z,12);
        block(.451,.177,.286,cinnabar,x,-.68,z,.014);
        box(.749,.178,.349,green,x+s*.122,-.403,z);
        block(.234,.191,.909,red,x+s*.419,-.234,z,.016);
        for(const k of [-1,1]){
          span([x,-.604,z],[x+s*.547,-.209,z+k*.322],.106,.124,cedar);
          box(.164,.112,.202,blue,x+s*.444,-.157,z+.359*k);
          if(j+k<0||j+k>5)continue;
          span([x,-1.139,z],[x,-.576,z+k*.667],.124,.132,cedar);
          span([x,-.932,z],[x,-.609,z+k*.546],.069,.075,cinnabar);
        }
      }
      const z=half*s;
      block(4.739,.199,.234,cedar,0,-.816,z,.014);
      block(4.926,.191,.346,green,0,-.637,z,.013);
      box(4.838,.034,.364,gold,0,-.594,z);
      block(2.328,.631,.158,dark,0,-.826,z+s*.212,.025);
      for(const k of [-1,1]){
        box(2.251,.026,.188,brass,0,-.826+k*.274,z+s*.212);
        block(.113,.145,.721,cedar,k*1.617,-.774,z+s*.278,.016);
        post(.036,.14,brass,k*1.617,-.858,z+s*.529,8);
      }
    }
    for(let j=0;j<=5;j++){
      const z=pitch*(j-2.5);
      block(4.962,.223,.253,bark,0,-.245,z,.023);
      for(const s of [-1,1]){
        span([s*postX,-1.354,z],[s*.918,-.234,z],.141,.131,cedar);
        block(.215,.427,.19,red,s*1.142,-.219,z,.016);
        if(j===1||j===4)block(.11,.201,.131,cedar,s*1.179,-.423,z,.014);
      }
    }
    for(let i=-5;i<=5;i++)box(.405,.066,13.587,wood[(i+8)%7],i*.411,-.06,0);
    // Narrow ceiling battens conceal the long joints between soffit boards.
    for(let j=0;j<30;j++)box(5.889,.094,.112,dark,0,-.124,(j-14.5)*.46);
  });
}

export function roofedBridges(parent,mats,bridges,streetLights,colliders){
  const woodMat=paintedWood(),stoneMat=paintedStone(),tiles=firedTiles();
  const halls=[],signs=[],slots=[];
  for(const [i,b] of bridges.entries()){
    const {name,yaw,world,head,peak,cx,cz}=b;
    const root=new THREE.Group();
    root.name=name;
    root.position.set(cx,0,cz);
    root.rotation.y=yaw;
    parent.add(root);
    solid(root,'gallery-foundations',bridgeFeet(b),stoneMat);
    solid(root,'gallery-trusses',trusses(b),woodMat);
    solid(root,'gallery-posts',rails(b),woodMat);
    halls.push([...world(0,head,0),yaw]);
    for(const dir of [-1,1]){
      signs.push([...world(0,head-.826,(half+.312)*dir),yaw+(dir<0?PI:0)]);
      slots.push(i);
      for(const s of [-1,1]){
        streetLights.push([...world(s*1.617,head-1.372,dir*(half+.529)),.778,i!==1]);
        streetLights.push([...world(s*1.179,head-.936,dir*1.5*pitch),.646,true]);
      }
      pushAlignedOrObbCollider(colliders,{
        ox:cx,oz:cz,yaw,baseY:peak,lx:dir*(postX-.287),w:.451,d:pitch-.066,h:.574,tag:'gallery-seat',
      });
    }
    pushAlignedOrObbCollider(colliders,{
      ox:cx,oz:cz,yaw,baseY:head-1.077,w:roof[0]+.365,d:roof[1]+.477,h:roof[2]+1.884,tag:'gallery-roof',
    });
  }
  const sign=paintedSigns(bridges.map(b=>b.title),slots,2.124,.502,null,'qingxi-covered-bridges');
  if(sign)copies(parent,sign.name,sign.geometry,sign.material,signs,false);
  copies(parent,'qingxi-gallery-brackets',gallery(),woodMat,halls);
  const {tileGeom,trimGeom}=getCurvedXieshanRoofGeometries(...roof);
  copies(parent,'qingxi-gallery-roofs',tileGeom,mats.roof,halls);
  copies(parent,'qingxi-gallery-ridges',trimGeom,mats.darkWood,halls);
  const detail=copies(parent,'qingxi-gallery-tiles',pavilionTiles(part,...roof),tiles,halls,false);
  detail.userData.reflectionDetail=true;
  return nearbyCopies(detail,57);
}
