import * as T from 'three/webgpu';
import {bureauRounds} from './palace-rounds.js';
import {courtRoutes} from './court-procession.js';
import {mealRoute} from './meal-route.js';
import {palacePatrols} from './patrol-paths.js';
import {pools} from './court-pool-plan.js';

// Local field on the palace apron. R is contact, G damp earth, B foot
// traffic and A the dark boundary stones. All four use the same projection.
export const courtBounds={x:-335,z:-414,span:560};

export function courtWeathering(size=1792){
  const pixels=new Uint8Array(size*size*4);
  const map=new T.DataTexture(pixels,size,size);
  map.name='palace-apron-contact-and-wear';
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  const {x:left,z:north,span}=courtBounds;
  const {min,max,abs,floor,ceil,sqrt}=Math;
  const r=size/span;
  function paint(x,z,a,b,visit){
    const lo=max(1,floor((x-a-left)*r)),hi=min(size-2,ceil((x+a-left)*r));
    const start=max(1,floor((z-b-north)*r)),end=min(size-2,ceil((z+b-north)*r));
    if(lo>hi)return;
    for(let j=start;j<=end;j++){
      const v=(j+.5)/r+north-z;
      for(let i=lo;i<=hi;i++)visit((i+.5)/r+left-x,v,4*(i+size*j));
    }
  }
  function mark(i,v){
    if(v>pixels[i])pixels[i]=min(255,v+.5);
  }
  function base(x,z,w,d,cut=0,leaf=0,band=false){
    const a=w*.5,b=d*.5,extent=leaf?5.2:2.743;
    paint(x,z,a+extent,b+extent,(u,v,i)=>{
      const dx=abs(u)-a,dz=abs(v)-b;
      let s=max(dx,dz,(dx+dz+cut)*Math.SQRT1_2);
      if(dx>0&&dz>0&&!cut)s=sqrt(dx*dx+dz*dz);
      if(s>extent||s< -1.74)return;
      const out=max(0,s);
      mark(i,159/(1+out*out*3.79)+85*max(0,1-out/extent));
      if(leaf)mark(i+1,leaf*max(0,1-out/extent)**1.87);
      if(band)mark(i+3,255*(1-abs(out-1.237)/.872));
    });
  }
  function passage(x,z,u,v,half,dose){
    const dx=u-x,dz=v-z,n=dx*dx+dz*dz;
    if(!n)return;
    paint(x,z,abs(dx)+half,abs(dz)+half,(a,b,i)=>{
      const t=min(1,max(0,(a*dx+b*dz)/n));
      const q=1-((a-t*dx)**2+(b-t*dz)**2)/(half*half);
      if(q>0)mark(i+2,dose*q*q);
    });
  }
  function bake(palaces,blocks){
    pixels.fill(0);
    for(const b of blocks){
      if(!b.tag||!b.min||b.min[1]>5.174||b.max[1]<3.71)continue;
      const trunk=b.tag==='palace-tree-well';
      if(!trunk&&!/^palace-(?:enclosure|post|wall|stair-rail|stone-rail|censer|gate-house|clock-dais)$/.test(b.tag))continue;
      const [x,,z]=b.min,[u,,v]=b.max;
      base((x+u)*.5,(z+v)*.5,u-x,v-z,0,trunk?237:56);
    }
    for(const {entry,plan:p} of palaces.landmarks){
      if(entry.name.endsWith('-border')&&p.cut)base(p.x,p.z,p.w,p.d,p.cut,226,true);
      if(entry.name==='palace-covered-walk'){
        const w=p.hi-p.lo+1.22,d=p.d+1.27;
        base(p.x,p.z,p.alongZ?d:w,p.alongZ?w:d,0,96,true);
      }
    }
    for(const {x,z,w,d,cut} of pools)base(x,z,w,d,cut,255,true);
    for(const {plan:p} of palaces.halls){
      if(!p.gate)base(p.x,p.z,p.w+4.2,p.d+4.2,0,98,true);
    }
    for(const {poly} of [...courtRoutes(),...bureauRounds(palaces.halls),mealRoute()]){
      for(let j=1;j<poly.points.length;j++){
        passage(...poly.points[j-1],...poly.points[j],2.948,195);
      }
    }
    for(const line of palacePatrols)passage(...line,4.483,167);
    passage(0,105,0,-8,6.513,175);
    passage(-150,105,-150,-345,4.313,148);
    map.needsUpdate=true;
  }
  return {map,bake,...courtBounds};
}
