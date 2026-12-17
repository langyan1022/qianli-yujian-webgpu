import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bridgeHeight } from './bridge-profile.js';
import { deep, granite, grey, pale, warm, hewn } from '../world/river-craft.js';
import { architecturalMesh } from './ward-mesh.js';

const voussoirs=[0x969184,0xa39b8b,0x958e7c,0x8b877b,0xa6a090,0x7c7e77,0xb4a996];
const greys=[0x61625f,0x565955,0x505351,0x5d5954,0x656560,0x5f5c56];
const halfPi=Math.PI*.5;
const inset=.156;
const sides=[-1,1];
const widthAt=s=>s.width*.5+inset;

// The trade channel has an unobstructed central opening. The narrow
// elevated creeks have a single vault, with the springing at water level.
export function archPlan(s){
  const h=s.span/2;
  if(s.span<=24)return {openings:[[-h+1.6,h-1.6]],piers:[],toe:1.6,creek:true};
  const p=Math.max(s.span/6,9.45),toe=Math.max(1.8,s.span*.067);
  return {openings:[[-h+toe,-p-1.3],[1.3-p,p-1.3],[p+1.3,h-toe]],piers:[-p,p],toe,creek:false};
}

export function intrados(s,opening,t){
  const [a,b]=opening;
  const z=(a+b)*.5+(b-a)*.5*Math.sin(t*halfPi);
  const creek=s.span<=24;
  const top=bridgeHeight(s,z,widthAt(s));
  const spring=creek?2.32:.671;
  const crown=top-(creek?.771:.984);
  const throat=a<0&&b>0&&!creek;
  const u=Math.cos(halfPi*t);
  const y=spring+(crown-spring)*(throat?u*(1+.38*(1-u*u)):u);
  return {z,top,y};
}

// Avoid the hidden back faces of thousands of overlapping little boxes.
// Each dressed stone is a separate coloured facet with a recessed joint.
function faces(){
  const pos=[],tint=[],idx=[];
  const color=new THREE.Color();
  function quad(hex,p,q,r,s,reverse=false){
    const k=pos.length/3;
    color.setHex(hex);
    for(const pt of [p,q,r,s]){
      pos.push(...pt);tint.push(color.r,color.g,color.b);
    }
    if(reverse)idx.push(k,k+2,k+1,k,k+3,k+2);
    else idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  function finish(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
    g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(tint.length/3*2),2));
    g.setIndex(idx);g.computeVertexNormals();
    return g;
  }
  return {quad,finish};
}

// In the y-z section the bed of each stone turns with the arch.
// Keep a shallower stone at the shoulders where the inner curve
// runs nearly vertically. The crown stone projects as a drip.
function dressing(s,opening,t,key){
  const {z,y,top}=intrados(s,opening,t);
  const d=key?.61:s.span<=24?.389:.486;
  const lean=d*Math.sin(t*halfPi)*Math.abs(t);
  return [[y-.041,z],[Math.min(top-.296,y+d*Math.sqrt(1-(lean/d)**2)),z+lean]];
}

function barrel(m,s,opening){
  const [a,b]=opening,half=widthAt(s);
  const n=2*Math.floor((b-a)*.668)+3;
  const sections=[];
  for(let i=0;i<=n;i++){
    const point=intrados(s,opening,2*i/n-1);
    sections.push(point);
  }
  for(let i=0;i<n;i++){
    const q=sections[i],r=sections[i+1];
    const key=i===(n-1)/2,hue=key?pale:voussoirs[(i*5+Math.round(s.width))%7];
    const joint=Math.min(.19,.016/(r.z-q.z+Math.abs(r.y-q.y)));
    const [lo,hi]=dressing(s,opening,2*(i+joint)/n-1,key);
    const [lo2,hi2]=dressing(s,opening,2*(i+1-joint)/n-1,key);
    const inner=i%4===0?0x414340:0x373935;
    m.quad(inner,[-half,q.y,q.z],[half,q.y,q.z],[half,r.y,r.z],[-half,r.y,r.z]);
    for(const side of sides){
      const front=side*half,face=side*(half+(key?.189:.124));
      const back=side*(half-.058);
      const rev=side<0;
      m.quad(greys[(i+2)%6],[front,q.y,q.z],[front,q.top-.396,q.z],
        [front,r.top-.396,r.z],[front,r.y,r.z],rev);
      m.quad(hue,[face,...lo],[face,...hi],[face,...hi2],[face,...lo2],rev);
      m.quad(warm,[back,...lo],[face,...lo],[face,...lo2],[back,...lo2],rev);
      m.quad(granite,[face,...hi],[back,...hi],[back,...hi2],[face,...hi2],rev);
      m.quad(deep,[back,...lo],[back,...hi],[face,...hi],[face,...lo],rev);
      m.quad(deep,[face,...lo2],[face,...hi2],[back,...hi2],[back,...lo2],rev);
    }
  }
}

function breakwater(m,s,z,length,mid){
  const half=widthAt(s),creek=s.span<=24;
  const top=bridgeHeight(s,z,half)-.428;
  const bed=creek?1.804:-2.96;
  const h=top-bed;
  m.box(deep,0,(top+bed)*.5,z,2*half-.082,h,length);
  const rings=mid?Math.ceil((top+.26)/.47):Math.max(2,Math.ceil((top-.06)/.54));
  const start=creek?1.923:-.24;
  for(let i=0;i<rings;i++){
    const height=(top-start)/rings;
    const y=start+height*(i+.5);
    const color=y<.22?0x40413c:y<1.13?0x53544b:greys[(i+4)%6];
    const layer=hewn(.314,height,length,.041);
    for(const dir of sides){
      m.part(layer,color,dir*(half-.08),y,z);
      if(!mid||y>1.443)continue;
      const r=1.678-Math.max(.01,y)*.172;
      m.part(hewn(r,height,r,.051),i<3?deep:grey,dir*(half+.152),y,z,1,1,1,0,Math.PI*.25);
    }
  }
  if(mid)for(const dir of sides){
    const x=dir*(half+.152);
    m.part(hewn(1.596,.169,1.596,.05),granite,x,1.604,z,1,1,1,0,Math.PI*.25);
    m.part(hewn(.703,.314,1.973,.081),grey,x,top-.376,z);
    m.part(hewn(.917,.246,2.226,.068),warm,x,top-.177,z);
  }
}

export function stoneVault(s){
  const f=faces(),plan=archPlan(s);
  for(const bay of plan.openings)barrel(f,s,bay);
  const m=architecturalMesh();
  for(const z of plan.piers)breakwater(m,s,z,2.611,true);
  const ends=architecturalMesh();
  const center=(s.span-plan.toe)/2;
  for(const side of sides)breakwater(ends,s,side*center,plan.toe+.015,false);
  const blocks=ends.finish(),pos=blocks.attributes.position;
  for(let i=0;i<pos.count;i++){
    const z=pos.getZ(i),y=pos.getY(i);
    const datum=bridgeHeight(s,Math.sign(z)*center,widthAt(s));
    const bottom=plan.creek?1.9:0;
    const blend=THREE.MathUtils.clamp((y-bottom)/(datum-.428-bottom),0,1);
    pos.setY(i,y+blend*(bridgeHeight(s,z,widthAt(s))-datum));
  }
  blocks.computeVertexNormals();
  // A drip course follows the deck, stepping out above the spandrels.
  const n=Math.ceil(s.span/2.12);
  for(let i=0;i<n;i++){
    const z0=s.span*(i/n-.5),z1=s.span*((i+1)/n-.5);
    const y0=bridgeHeight(s,z0,widthAt(s)),y1=bridgeHeight(s,z1,widthAt(s));
    const z=(z0+z1)*.5,y=(y0+y1)*.5;
    const lip=hewn(.46,.238,Math.hypot(z1-z0,y1-y0),.042);
    for(const side of sides){
      m.part(lip,i%3===2?0x918876:granite,side*widthAt(s),y-.382,z,1,1,1,-Math.atan2(y1-y0,z1-z0));
    }
  }
  const geometry=mergeGeometries([m.finish(),blocks,f.finish()]);
  geometry.computeBoundingSphere();
  return geometry;
}
