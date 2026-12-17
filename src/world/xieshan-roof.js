import * as THREE from 'three/webgpu';
import { batch, rib, ridgeFinial, TILE_PITCH, TILE_RUN } from './roof-carpentry.js';

// Local +Z runs along the main ridge. All dimensions here are in metres.
// The gable, side planes, end skirts, verge boards and hip ribs use ONE
// shoulder line. At |b|=1 both lower plane functions return the same point.
const shoulders=4, skirts=6, cols=8;
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=THREE.MathUtils.clamp;

export function xieshanProfile(width,depth,h) {
  const w=width*.5+.28,d=depth*.5+.32;
  const spring=.415;
  const r=d-Math.min(.54*d,(1-spring)*w);
  const flare=Math.min(.16,.087*Math.min(w,d));
  const thick=clamp(h*.08,.106,.213);
  const level=t=>h*((1-t)**1.55+.128*t**5.28)-.026;
  const run=t=>Math.hypot(w*t,h-level(t));
  const down=t=>Math.hypot((d-r)*t,level(spring)-level(mix(spring,1,t)));
  const mainStep=i=>i<=shoulders?spring*i/shoulders:mix(spring,1,(i-shoulders)/skirts);
  function slope(axis,side,t,b){
    const u=Math.max(0,(t-spring)/(1-spring));
    const k=Math.abs(b)**2.65;
    const corner=u*u*k;
    const x=t*w,z=mix(r,d,u);
    const y=level(t)+h*(.026*(1-t)**2*k+.221*corner);
    const lip=flare*corner;
    return axis==='x'?[side*(x+lip),y,b*z+Math.sign(b)*lip]
      :[b*x+Math.sign(b)*lip,y,side*(z+lip)];
  }
  function sidePlane(side,t,b){return slope('x',side,t,b);}
  function endPlane(side,u,b){return slope('z',side,mix(spring,1,u),b);}
  return {w,d,h,r,spring,thick,run,down,mainStep,sidePlane,endPlane};
}

// Preserve all four boundaries of every pitch. Across the interior
// the tiles share the existing normal map at both distances.
function roofTiles(p,reach) {
  const b=batch(reach);
  // The texture repeats 6 by 4 with eight flutes and four tile courses.
  // World-space spacing keeps a small kiosk and a large hall in scale.
  for(const s of [-1,1]) {
    b.strip(shoulders+skirts,cols,(i,j)=>{
      const t=p.mainStep(i),pt=p.sidePlane(s,t,2*j/cols-1);
      return [...pt,pt[2]/(48*TILE_PITCH),p.run(t)/(16*TILE_RUN)];
    },s<0,2);
    b.strip(skirts,cols,(i,j)=>{
      const t=i/skirts,pt=p.endPlane(s,t,2*j/cols-1);
      return [...pt,pt[0]/(48*TILE_PITCH),p.down(t)/(16*TILE_RUN)];
    },s>0,2);
  }
  return b.finish();
}

// One closed shell, even when viewed from the street directly underneath.
// Use separate indices at the gable and eaves for crisp edge normals.
function enclosure(b,p) {
  const base=Math.max(-.17,Math.min(.061,p.h*.126-.037-p.thick));
  const middle=b.at([0,base,0],.5,.5);
  for(const s of [-1,1]){
    const outline=[];
    function add(pt){outline.push(b.at(pt,pt[0]/3,pt[1]/1.8));}
    for(let j=0;j<=cols;j++)add(p.endPlane(s,0,2*j/cols-1));
    for(let i=shoulders-1;i>=0;i--)add(p.sidePlane(1,p.mainStep(i),s));
    for(let i=1;i<shoulders;i++)add(p.sidePlane(-1,p.mainStep(i),s));
    const center=b.at([0,.663*p.h-.026,s*p.r],0,(.663*p.h-.026)/1.8);
    for(let j=0;j<outline.length;j++){
      b.triangle(center,outline[j],outline[(j+1)%outline.length],s<0);
    }
    for(const long of [true,false]){
      const flip=long?s<0:s>0;
      function sample(j) {
        const t=j*2/cols-1;
        return long?p.sidePlane(s,1,t):p.endPlane(s,1,t);
      }
      const flat=j=>{
        const [x,,z]=sample(j);
        return [x*.677,base,z*.677];
      };
      b.strip(1,cols,(i,j)=>{
        const [x,y,z]=sample(j);
        return [x,y-i*p.thick,z,(long?z:x)/3,i*.12];
      },flip);
      b.strip(1,cols,(i,j)=>{
        const [x,y,z]=sample(j);
        const pt=i?flat(j):[x,y-p.thick,z];
        return [...pt,pt[0]/2,pt[2]/2];
      },flip);
      let last;
      for(let j=0;j<=cols;j++) {
        const pt=flat(j), id=b.at(pt,pt[0]/2+.5,pt[2]/2+.5);
        if(j)b.triangle(middle,last,id,flip);
        last=id;
      }
    }
  }
}

function ridgework(b,p,hips=true) {
  const k=clamp(p.h*.41,.55,1.69);
  const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i));
  rib(b,path(cols,i=>p.sidePlane(1,0,2*i/cols-1)),.141*k,.218*k);
  for(const sz of [-1,1])ridgeFinial(b,sz,p.r,p.sidePlane(1,0,sz)[1],k);
  if(!hips)return;
  b.endCrest();
  for(const sz of [-1,1])for(const sx of [-1,1]){
    rib(b,path(shoulders,i=>p.sidePlane(sx,p.mainStep(i),sz)),.087*k,.131*k);
    rib(b,path(skirts,i=>p.endPlane(sz,i/skirts,sx)),.092*k,.142*k);
  }
}

// Retain the full ridge silhouette on the distant hall. The sloping
// tiled seams meet the same roof, but need no separate ribs this far out.
export function distantRidge(profile){
  const crest=batch();
  ridgework(crest,profile,false);
  return crest.finish();
}

const cache=new Map();

export function getCurvedXieshanRoofGeometries(width,depth,height){
  const key=[width,depth,height].map(n=>n.toFixed(2)).join('_');
  if(cache.has(key))return cache.get(key);
  const p=xieshanProfile(width,depth,height);
  const reach=Math.max(128,height*71);
  const b=batch(reach);
  enclosure(b,p);
  const shellIndices=b.count();
  ridgework(b,p);
  const pair={tileGeom:roofTiles(p,reach),trimGeom:b.finish()};
  pair.trimGeom.userData.shellIndices=shellIndices;
  cache.set(key,pair);
  return pair;
}
