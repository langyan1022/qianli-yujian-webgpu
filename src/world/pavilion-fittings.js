import * as THREE from 'three/webgpu';
import { paintedSigns } from './painted-plaque.js';
import { pavilionTiles } from './roof-tiles.js';
import { firedTiles } from '../tsl/settlement-node.js';
import { addEaveBells } from './eave-bells.js';

const names=['松風亭','問津亭','聽雨亭','留雲亭','小憩亭','迎客亭','聽泉亭','遠翠亭'];
const brass=0xb58a46,dark=0x3d2b24,cypress=0x7f4730;

function signBatch(sites,light) {
  return paintedSigns(names,sites.flatMap(site=>[site.seed,site.seed]),2.354,.591,light,'pavilion');
}

function carvedLintel(part){
  return part((box,place)=>{
    box(2.602,.737,.117,dark,0,0,0);
    for(const sign of [-1,1]){
      box(2.612,.087,.161,cypress,0,sign*.344,.013);
      box(2.403,.018,.021,brass,0,sign*.31,.077);
      box(.129,.617,.174,cypress,sign*1.242,0,.004);
      box(.019,.609,.023,brass,sign*1.19,0,.079);
      for(const y of [-.273,.274]) {
        place(new THREE.SphereGeometry(.029,8,5),brass,sign*1.246,y,.083);
      }
      const ends=[[-.01,0],[.084,.013],[.187,.057],[.27,.156],[.363,.184],[.53,.24],[.75,.306]];
      for(let i=1;i<ends.length;i++){
        const [x0,y0]=ends[i-1],[x1,y1]=ends[i];
        const angle=Math.atan2(y1-y0,x1-x0)*sign;
        const len=Math.hypot(x1-x0,y1-y0);
        box(len+.039,.096,.109,cypress,sign*(1.29+(x0+x1)*.5),.024+(y0+y1)*.5,0,0,0,angle);
        box(len+.012,.017,.012,brass,sign*(1.29+(x0+x1)*.5),.034+(y0+y1)*.5,.056,0,0,angle);
      }
      box(.067,.31,.065,dark,sign*.91,.456,0);
    }
  });
}

export function furnishPavilions(sites,part,recipes,place,frame,lamps,light) {
  if(!sites?.length)return;
  const sign=signBatch(sites,light);
  const frameKit={name:'pavilion-frame',geometry:carvedLintel(part),matrices:[]};
  const service=recipes.find(o=>o.name==='tea-service');
  const tileKit={name:'pavilion-tiles',geometry:pavilionTiles(part),matrices:[],material:firedTiles()};
  light?.light(tileKit.material,{shade:.11,spill:.83});
  const chime=addEaveBells(part,recipes,light);
  recipes.push(frameKit,tileKit);
  if(sign)recipes.push(sign);
  for(const p of sites){
    const {x,y,z,s,side,teaX,teaZ}=p;
    frame.makeScale(s,s,s).setPosition(x,y,z);
    place(tileKit,0,4.7,0);
    chime(place);
    for(const end of [-1,1]){
      const angle=end>0?0:Math.PI;
      place(frameKit,0,3.715,end*3.148,angle);
      if(sign)place(sign,0,3.715,end*3.211,angle);
    }
    place(service,teaX,.57,teaZ,-side*Math.PI/2,1/s,1/s,1/s);
    lamps?.pavilion(frame,place,teaX,teaZ);
  }
}
