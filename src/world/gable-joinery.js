import * as THREE from 'three/webgpu';
import { part } from './painted-part.js';
import { xuanshanProfile } from './xuanshan-roof.js';
import { member, tiledSlope } from './roof-tiles.js';
import { firedTiles } from '../tsl/settlement-node.js';

const elm=0x835133,rail=0x684230,earth=0x573621,dark=0x402a22,endGrain=0xae7841;

// Work from the side facade. Cover the recessed wall joint with a sill,
// leaving the roof to project beyond it on the round ends of the purlins.
function gableFace(p){
  return part((box,place)=>{
    const {height:h,half:b,inset:z,run:a}=p;
    const ridge=p.low(0,1)[1];
    box(a*1.764,.153,.116,rail,0,-.038,z+.021);
    box(a*1.692,.041,.132,elm,0,.044,z+.02);
    for(const s of [-1,1]){
      const at=(i,k,d)=>{
        const [x,y]=p.low(s*i/p.rows,1);
        return [x,y+k,b+d];
      };
      for(let i=1;i<=p.rows;i++){
        member(place,at(i-1,.036,.009),at(i,.036,.009),.159,.064,earth);
        member(place,at(i-1,-.042,.033),at(i,-.042,.033),.036,.025,elm);
      }
      for(const t of [.241,.48,.712]) {
        const x=s*t*a, y=p.low(t,1)[1]-.071;
        const reach=b-z+.21;
        place(new THREE.CylinderGeometry(.074,.08,reach,10),rail,x,y,b-reach*.5-.046,Math.PI*.5);
        place(new THREE.CircleGeometry(.071,10),endGrain,x,y,b-.045,0,0);
        place(new THREE.CircleGeometry(.021,8),dark,x,y,b-.041,0,0);
      }
      const y=p.low(.327,z/b)[1];
      box(.113,y,.133,rail,s*a*.327,y*.5,z+.015);
      member(place,[s*.33,.024,z+.039],[s*a*.327,y*.658,z+.039],.077,.071,elm);
    }
    // A small slatted vent in the shadow of the ridge.
    const center=h*.37,ht=h*.26;
    box(.607,ht,.039,0x251d1a,0,center,z+.015);
    for(let i=-3;i<=3;i++)box(.033,ht,.051,elm,.079*i,center,z+.057);
    for(const s of [-1,1]){
      box(.067,ht+.069,.098,rail,s*.301,center,z+.031);
      box(.747,.059,.116,rail,0,center+s*ht*.5,z+.035);
    }
    box(.13,.355,.095,rail,0,ridge-.119,b+.013);
    box(.186,.186,.087,elm,0,ridge-.324,b+.017,0,0,Math.PI/4);
    place(new THREE.CircleGeometry(.041,8),endGrain,0,ridge-.325,b+.064);
  });
}

export function makeGableTrim(d) {
  const p=xuanshanProfile(d.rd,d.rw,d.roofRise,d.overhang??.739);
  const rows=[];
  for(let i=0;i<=p.rows;i++){
    const row=[];
    for(let j=0;j<=p.cols;j++){
      const [x,y,z]=p.at(i/p.rows,2*j/p.cols-1);
      row.push([z,y,x]);
    }
    rows.push(row);
  }
  return part((_,place)=>{
    tiledSlope(p,rows,place,true);
    place(gableFace(p),0,0,0,0,0,Math.PI/2);
  });
}

// The eight surveyed plans have different eave spans. Keep the same tile
// size on each and share each half-roof with every house on that plan.
export function ruralRoofDetails(recipes,light) {
  const cache=new Map();
  const material=firedTiles();
  light?.light(material,{shade:.09,spill:.81});
  return (place,d)=>{
    const key=[d.rw,d.rd,d.roofRise].map(n=>n.toFixed(3)).join('-');
    if(!cache.has(key)){
      const record={name:'pan-tiles-'+key,geometry:makeGableTrim(d),material,matrices:[]};
      cache.set(key,record);
      recipes.push(record);
    }
    const record=cache.get(key);
    place(record,0,d.top+.07,d.rz);
    place(record,0,d.top+.07,d.rz,Math.PI);
  };
}
