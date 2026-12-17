import {carve,copies,solid,stonework} from './river-craft.js';
import {lake} from './cuiwei-plan.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';

const {hypot,ceil}=Math;
const shades=[0xa7a08d,0xa59f94,0x918e83,0xa59d89,0x9e998c];
const w=lake.walk;

function normal(a,b){
  const x=b.x-a.x,z=b.z-a.z,d=hypot(x,z);
  return [-z/d,x/d];
}

// A butt joint between two ordinary box slabs leaves an open wedge at
// each turn and crosses the inside handrail. Mitre the stone and use
// that identical endpoint for the curb, the guard and the foot surface.
export function corners(turns){
  return turns.map((p,i)=>{
    const a=turns[i-1],b=turns[i+1];
    const [nx,nz]=a?normal(a,p):normal(p,b);
    const [mx,mz]=b?normal(p,b):[nx,nz];
    const k=1/(1+nx*mx+nz*mz);
    return (d,y=0)=>[p.x+k*d*(nx+mx),p.y+y,p.z+k*d*(nz+mz)];
  });
}

function support(y){
  return carve(({post,block,turn,box})=>{
    for(const dx of [-.603,.603])for(const dz of [-.603,.603]){
      const h=y-.872;
      post(.165,h,0x7d786c,dx,.379+h*.5,dz,10,.195);
      post(.199,1.292,0x475148,dx,-.227,dz,10,.245);
      post(.212,.091,0x566051,dx,.385,dz,10);
      turn([[.224,0],[.224,.07],[.187,.131],[.173,.15]],0x857e6a,dx,.422,dz,10);
      block(.415,.158,.415,0x807b6c,dx,y-.652,dz,.03);
    }
    for(const s of [-1,1]){
      block(.318,.228,2.13,0x797368,s*.603,y-.499,0,.023);
      box(1.942,.104,.275,0x635c56,0,y-.453,s*.603);
    }
    block(1.953,.167,1.951,0x827e71,0,y-.363,0,.016);
  });
}

export function steppingBridge(root,turns,surface,rail,colliders,mat){
  const edges=corners(turns),y=turns[0].y;
  const g=stonework((quad,relief)=>{
    for(let i=1;i<edges.length;i++){
      const a=edges[i-1],b=edges[i];
      const start=turns[i-1],end=turns[i];
      const length=hypot(end.x-start.x,end.z-start.z);
      const at=(d,u,h=0)=>{
        const l=a(d,h),r=b(d,h);
        return l.map((v,k)=>v+u*(r[k]-v));
      };
      const n=ceil(length/.847);
      const lanes=[-w,-.786,-.21,.364,.802,w];
      for(let j=1;j<lanes.length;j++){
        const l=lanes[j-1],r=lanes[j];
        for(let k=0;k<n;k++){
          const u=k/n,v=(k+1)/n;
          const top=[at(l,u),at(r,u),at(r,v),at(l,v)];
          surface.register(top);
          const tone=shades[(i*3+j+k*4)%shades.length];
          relief(top.map(([x,y,z])=>[x,y-.012,z]),tone,[0,.012,0],.029);
        }
      }
      quad([a(-w,-.283),b(-w,-.283),b(w,-.283),a(w,-.283)],0x736f66);
      for(const s of [-1,1]){
        const [x,z]=normal(start,end),d=s*w;
        const l=a(d),r=b(d);
        const count=ceil(hypot(l[0]-r[0],l[2]-r[2])/1.424);
        for(let k=0;k<count;k++){
          const u=k/count,v=(k+1)/count;
          const slab=[at(d,u),at(d,v),at(d,v,-.289),at(d,u,-.289)];
          relief(s>0?slab.reverse():slab,0x908677,[x*s*.024,0,z*s*.024],.041);
        }
        rail(a(s*1.023),b(s*1.023),true,true);
      }
      pushAlignedOrObbCollider(colliders,{
        ox:(start.x+end.x)/2,oz:(start.z+end.z)/2,baseY:y-.278,
        w:Math.abs(end.x-start.x)+(i>1&&i<edges.length-1?2*w:0)||2*w,
        d:Math.abs(end.z-start.z)||2*w,h:.259,tag:'cuiwei-slab',
      });
    }
  });
  solid(root,'cuiwei-nine-spans',g,mat);
  const piers=turns.slice(1,-1);
  copies(root,'cuiwei-stone-piles',support(y),mat,piers.map(p=>[p.x,0,p.z]),false);
  for(const p of piers)pushAlignedOrObbCollider(colliders,{
    ox:p.x,oz:p.z,baseY:-.726,w:1.532,d:1.532,h:y+.382,tag:'cuiwei-pier',
  });
}
