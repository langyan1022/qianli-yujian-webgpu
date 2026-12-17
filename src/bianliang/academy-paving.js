import * as T from 'three/webgpu';
import {joinery,signs,half,PI,STONE,PAVING} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {staircaseSet,supportSteps} from './stone-approach.js';
import {academy,basin,scholarBridge,inBasin} from './academy-water.js';

const {x,z,floor,hw,hd}=academy;
const v0=basin.north-z;
const {rx,rz}=basin;
const {sin,cos,atan2,hypot,ceil}=Math;
const curb=[0xa7a391,0x9f9a8b,0x958e7d,0x958f7e,0xa09a84];
const joints=64;

function flags(m){
  const path=new T.Shape();
  path.moveTo(-hw,-hd);
  path.lineTo(hw,-hd);path.lineTo(hw,hd);path.lineTo(-hw,hd);path.closePath();
  const pool=new T.Path();
  pool.moveTo(rx,-v0);
  for(let i=1;i<=joints;i++)pool.lineTo(rx*cos(PI*i/joints),-v0-rz*sin(PI*i/joints));
  pool.closePath();
  path.holes.push(pool);
  const shape=new T.ExtrudeGeometry(path,{depth:.687,bevelEnabled:false}).rotateX(-half);
  m.part(shape,0xa19786,0,-.687,0,1,1,1,0,0,0,PAVING);
}

// Chord endpoints are shared with the paving cutout. The dark toe runs
// below the waterline, followed by a mossy course and projecting caps.
function curbStones(m){
  function length(a,b,c,d,i){
    const u=(a+c)*.5,v=(b+d)*.5,len=hypot(c-a,d-b),yaw=atan2(b-d,c-a);
    const pale=curb[(i*3)%5];
    m.frame(u,0,v,yaw);
    m.box(0x4a5148,0,-.391,.134,len+.044,.373,.493,STONE);
    m.box(i%3?0x687360:0x68725c,0,-.214,.114,len-.011,.162,.482,STONE);
    m.box(0x7b7969,0,-.103,.127,len-.016,.199,.421,STONE);
    m.box(pale,0,.026+.002*sin(i*18.2),.159,len-.011,.134,.569,STONE);
    m.box(0xb5ae97,0,.069,.396,len-.023,.055,.122,STONE);
  }
  for(let i=0;i<joints;i++){
    const a=i*PI/joints,b=(i+1)*PI/joints;
    const u=rx*cos(a),v=rx*cos(b);
    if(Math.abs(u+v)<2*scholarBridge.side)continue;
    // The outside of the pool is +Z in the local frame.
    length(v,v0+rz*sin(b),u,v0+rz*sin(a),i);
  }
  for(const f of signs){
    const n=18,d=(rx-scholarBridge.side)/n;
    for(let i=0;i<n;i++){
      const mid=f*(rx-d*(i+.5));
      length(mid+d*.5,v0,mid-d*.5,v0,i);
    }
  }
  m.reset();
}

function inlays(m){
  function path(u,v,turn,len,w){
    m.frame(u,0,v-z,turn);
    const n=ceil(len/1.39);
    for(let i=0;i<n;i++){
      const t=(i+.5)*len/n-len*.5;
      m.box(i%4===0?0xb4ab94:0xbab099,0,-.016,t,w,.058,len/n-.012,PAVING);
    }
    for(const f of signs){
      m.box(0x686f66,f*(w*.5+.146),-.007,0,.247,.034,len,STONE);
      m.box(0xb3a174,f*(w*.5+.323),.003,0,.062,.029,len,STONE);
    }
  }
  const {z:cz,half:run}=scholarBridge;
  const lo=cz-run,hi=cz+run,landing=1057.312;
  path(0,(lo+landing)*.5,0,lo-landing,4.746);
  path(0,(hi+z+hd)*.5,0,z+hd-hi,4.746);
  for(const f of signs){
    path(f*22.474,1057.986,0,61.376,3.227);
    for(const v of [1027.448,1061.938,1088.469]){
      const gap=v<1040?0:2.779;
      path(f*(gap+20.457)*.5,v,half,20.434-gap,3.198);
      if(v>1080)path(f*27.025,v,half,5.113,3.052);
    }
  }
  m.reset();
}

export function academyPaving(ctx){
  const court={x,z,viewing:floor,id:'taixue'};
  let flights;
  const entry=ctx.palaces.landmark(x,floor,z,0,66,'taixue-flagstones',detail=>{
    const m=joinery(true);
    flags(m);
    curbStones(m);
    inlays(m);
    const {add,stairs}=staircaseSet(m,detail,ctx,court);
    add(0,0,hd,floor-2.62,3,1.254,34.012);
    for(const f of signs)add(f*half,0,hw,floor-2.62,3,1.254,6.126,-f*6.938);
    flights=stairs;
    return {geometry:m.finish(),site:m.site};
  });
  registerWalkablePlatform(entry,{width:hw*2,depth:hd*2,baseY:-.704,topY:0,exact:true,
    cutout:(a,b,r)=>inBasin(x+a,z+b,-.113-r)});
  supportSteps(entry,flights);
  // prepareCanalWater fits this grid to the semicircle and bakes
  // shallows, the shadow of the bridge and the wet line into its UVs.
  const sheet=new T.Mesh(new T.PlaneGeometry(2*rx,rz).rotateX(-half),ctx.ditchWaterMat);
  sheet.name='pan-pond-water';
  sheet.userData.noConsolidate=true;
  sheet.position.set(x,basin.water,basin.north+rz*.5);
  ctx.root.add(sheet);
}
