import {STONE} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';

const {round,max,min,hypot,cos,sin}=Math;
const tan=.4142135624;
const hues=[0x948674,0x827867,0x9a907c,0x8c877a,0x928972];

export function outline(w,d,cut,r=0,circular=false){
  const a=w*.5-r,b=d*.5-r,t=cut-r*(1-tan);
  if(circular)return Array.from({length:48},(_,j)=>{
    const angle=j*Math.PI/24;
    return [a*cos(angle),b*sin(angle)];
  });
  return [[-a+t,-b],[a-t,-b],[a,-b+t],[a,b-t],[a-t,b],[-a+t,b],[-a,b-t],[-a,-b+t]];
}

function bake(m,p,color,finish){
  const g=p.finish();
  m.surface(g,color,false,1,finish);
  g.dispose();
}

// A soil cap with a higher centre, below the coping at the edge. Sample
// this same profile for the base of every tree, blade and mossy stone.
export function mound(w,d,cut,seed){
  const a=w*.5-.251,b=d*.5-.251;
  const top=min(.406,.128+.011*min(w,d));
  return (x,z)=>{
    const q=max(Math.abs(x)/a,Math.abs(z)/b,(Math.abs(x)+Math.abs(z))/(a+b-cut+.15));
    const fold=.649+.18*sin(.717*x+seed)+.114*cos(.97*z-.913*x)+.115*sin(2.517*z+1.816*seed);
    return .306+max(0,1-q*q)*top*fold;
  };
}

export function humus(m,w,d,cut,height,shade){
  const boundary=outline(w,d,cut,.229);
  const soil=batch(),centre=soil.at([0,height(0,0),0],0,0);
  const perimeter=[];
  for(let i=0;i<8;i++){
    const [x,z]=boundary[i],[u,v]=boundary[(i+1)%8];
    const cols=max(1,round(hypot(x-u,z-v)/1.346));
    for(let j=0;j<cols;j++)perimeter.push([x+(u-x)*j/cols,z+(v-z)*j/cols]);
  }
  const rows=max(3,round(max(w,d)/3.828)),n=perimeter.length;
  let previous;
  for(let i=1;i<=rows;i++){
    const level=perimeter.map(([x,z])=>{
      const u=x*i/rows,v=z*i/rows;
      return soil.at([u,height(u,v),v],u,v);
    });
    for(let j=0;j<n;j++){
      const k=(j+1)%n;
      if(!previous)soil.triangle(centre,level[k],level[j]);
      else{
        soil.triangle(previous[j],previous[k],level[j]);
        soil.triangle(previous[k],level[k],level[j]);
      }
    }
    previous=level;
  }
  bake(m,soil,shade,10);
}

// Offset all eight sides together. The corners mitre cleanly where a
// straight run meets the diagonal. Only the coping breaks into blocks.
export function stoneBorder(m,w,d,cut,rng,pond=false,circular=false){
  const y=pond?.198:0;
  const edges=outline(w,d,cut,0,circular);
  const body=batch(),coping=hues.map(()=>batch());
  const base=[[.018,-.089],[.018,.116+y*.12],[.083,.144+y*.12],
    [.083,.321+y],[.018,.351+y],[.018,.395+y],[.416,.395+y],[.416,-.07]];
  const rim=[[0,.331],[0,.428],[.036,.461],[.398,.461],[.438,.427],[.438,.339]];
  const sample=(i,a,b,t,h)=>{
    const [x,z]=a[i],[u,v]=a[(i+1)%edges.length];
    return [x+(u-x)*t,h+b,z+(v-z)*t];
  };
  const band=base.map(([r])=>outline(w,d,cut,r,circular));
  const cap=rim.map(([r])=>outline(w,d,cut,r,circular));
  for(let i=0;i<edges.length;i++){
    const [x,z]=edges[i],[xx,zz]=edges[(i+1)%edges.length];
    const length=hypot(xx-x,zz-z),count=max(1,round(length/(pond?1.247:1.481)));
    body.strip(base.length-1,1,(k,j)=>sample(i,band[k],0,j,base[k][1]),true);
    for(let j=0;j<count;j++){
      const u=j/count+.008/length,v=(j+1)/count-.008/length;
      const level=y+.011*(rng()-.5);
      const p=coping[Math.floor(rng()*hues.length)];
      p.strip(rim.length-1,1,(k,q)=>sample(i,cap[k],level,q?v:u,rim[k][1]),true);
      for(const t of [u,v]){
        const start=sample(i,cap[0],level,t,.349);
        const end=sample(i,cap.at(-1),level,t,.349);
        const at=p.at([(start[0]+end[0])*.5,.384+level,(start[2]+end[2])*.5],.5,.5);
        const row=cap.map((ring,k)=>p.at(sample(i,ring,level,t,rim[k][1]),k/5,0));
        for(let k=0;k<row.length;k++)p.triangle(at,row[k],row[(k+1)%row.length],t===u);
      }
    }
  }
  bake(m,body,pond?0x665f50:0x776f5c,STONE);
  coping.forEach((p,i)=>{if(p.count())bake(m,p,hues[i],STONE);});
  // Match the clipped corners and leave no invisible upright wall
  // extending into the diagonal paving at either end.
  if(pond)return;
  const h=y+.452,r=max(0,cut-.106);
  m.solid(0,0,0,w-.016,h,d-2*r,'border');
  for(const sign of [-1,1]){
    const steps=max(2,round(r/.446)),slice=r/steps;
    for(let j=0;j<steps;j++){
      const inset=(j+.5)*slice;
      m.solid(0,0,sign*(d*.5-r+inset),w-2*inset,h,slice,'border');
    }
  }
}
