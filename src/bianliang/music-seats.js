import * as T from 'three/webgpu';
import {joinery,signs,brass,ink,half,PAINT,METAL} from '../world/landmark-joinery.js';
import {manuscripts} from './manuscript.js';
import {footed,tea} from './court-cabinetry.js';
import {musicSeat,dining} from './wine-tables.js';
import {musicCourt as site} from './music-plan.js';

export const teaPlaces=signs.flatMap((s,i)=>[-13.528,1.484].map((z,j)=>({
  x:site.x+s*26.288,z,y:site.y+site.ground,seed:23+5*i+j,
})));
const spindle=new T.CylinderGeometry(1,1,1,15);
const plate=new T.LatheGeometry([[0,.013],[.067,.013],[.082,.026],[.13,.063],
  [.12,.069],[.063,.032],[0,.032]].map(a=>new T.Vector2(...a)),24);
const fruit=new T.SphereGeometry(1,11,7);

export function teapoy(seed){
  const m=joinery(true),{part,box}=m;
  const {seat,space,table:h}=dining;
  footed(m,0,0,0,1.729,1.135,h-.008,true,true,'both');
  m.solid(0,0,0,1.718,h+.132,1.127,'tea-table');
  for(const s of signs){
    musicSeat(m,0,0,s*space,s);
    m.solid(0,0,s*space,.596,seat+.769,.581,'tea-chair');
    box(0x773521,0,h-.061,s*.567,1.613,.028,.007,PAINT);
    for(const a of signs)box(brass,a*.733,h-.066,s*.567,.082,.052,.011,METAL);
  }
  tea(m,-.139,h,0,seed);
  part(plate,0xb3c7b2,.559,h-.013,.118,1,1,1,0,0,0,PAINT);
  for(const x of [.323,.724]){
    part(spindle,0x917043,x,h+.018,-.243,.018,.269,.018,half);
    part(spindle,ink,x,h+.018,-.243,.012,.311,.012,half);
  }
  return {geometry:m.finish(),site:m.site};
}

export function courtyardTea(kit,light){
  const set=manuscripts(light);
  const paper=new T.Matrix4().makeScale(.405,1,.354).setPosition(.523,dining.table+.007,-.243);
  for(const {x,y,z,seed} of teaPlaces){
    const entry=kit.landmark(x,y,z,0,2.246,'music-tea-table',()=>teapoy(seed));
    set(entry,[paper],'music');
  }
}
