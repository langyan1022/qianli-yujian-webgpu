import {batch} from './roof-carpentry.js';
const {sin,cos,ceil,abs,PI,hypot,max}=Math;
const sides=[-1,1];

function reedSurface(m,skin,colour){
  const g=skin.finish();
  g.userData.reedUV=true;
  m.surface(g,colour,false,1,5);
}

// The cut edge is fibrous. A full course covers the ends of the course
// below, with combed strands continuing past the last lath. U follows the
// long axis of the eave, V the fall from ridge to drip on either slope.
export function reedRoof(m,p,near){
  const {half,run,height:h}=p;
  const layers=near?ceil(run/.717):1;
  const columns=near?ceil(half*6.82):6;
  const rows=near?3:4;
  let k=731+Math.round(half*5311+run*353);
  const rand=()=>((k=Math.imul(k,1664525)+1013904223>>>0)/4294967296);
  const line=(s,t,v)=>{
    const z=v*half;
    const wave=.023*sin(z*4.58+s)+.013*cos(z*9.3+.57)+.009*cos(z*19);
    const bow=.067*v*v+.034*sin(z*1.23+s*t);
    const eave=t**4*(.136*abs(v)**3.53+wave*1.28);
    const y=h*(.981*max(0,1-t)**1.349+.041)+eave+bow+.693*wave;
    return [s*run*t,y,z,z/1.477,hypot(t*run,h-y)/1.793+.051*v];
  };
  const back=batch(),gables=batch(),edges=batch();
  const pieces=[batch(),batch(),batch()];
  const tips=[batch(),batch(),batch(),batch()];
  for(const s of sides){
    const stitch=(t,v,drop=0)=>{
      const a=line(s,t,v);
      a[1]-=drop;
      return a;
    };
    const thickness=.166+.02*h;
    back.strip(6,columns,(i,j)=>stitch(i/6,j*2/columns-1,thickness),s>0);
    for(const end of sides){
      edges.strip(8,1,(i,j)=>stitch(i/8,end,j*thickness),s===end);
    }
    edges.strip(1,columns,(i,j)=>stitch(1,j*2/columns-1,i*thickness),s<0);
    gables.strip(1,12,(i,j)=>{
      const a=line(j<6?-1:1,abs(j/6-1)*.814,s*p.inset/half);
      a[1]=i?a[1]-thickness+.069:-.092;
      return a;
    },s>0);
    for(let band=0;band<layers;band++){
      const top=band/layers;
      const edge=(band+1)/layers;
      const relief=(t,v)=>.031*t**2*(1+sin(v*half*7.27+t*.62+band)*.324);
      const endPoint=(u,v)=>{
        const f=u**3*.019*(sin(half*v*4.1+band)+.632*sin(half*v*12.4));
        const point=stitch(top+(edge-top)*u+f/run,v);
        point[1]+=relief(u,v);
        return point;
      };
      const cover=pieces[band%3];
      cover.strip(rows,columns,(i,j)=>endPoint(i/rows,2*j/columns-1),s<0);
      if(!near)continue;
      edges.strip(1,columns,(i,j)=>{
        const a=endPoint(1,2*j/columns-1);
        a[1]-=.071*i;
        return a;
      },s<0);
      const last=band===layers-1,n=ceil(half*(last?85:13.2));
      for(let j=0;j<n;j++){
        const v=2*(j+rand())/n-1,colour=tips[Math.floor(rand()*4)];
        const a=endPoint(.753+rand()*.109,v),b=endPoint(1,v);
        const depth=last?.034+rand()*.181:.026+rand()*.059;
        const dy=depth*(last?.383:.654)+(last?rand()*.179:0);
        const w=(last?.011:.008)+rand()*(last?.03:.012);
        const dz=(rand()-.5)*w*2;
        a[1]+=.014;
        const left=colour.at([a[0],a[1],a[2]-w],a[3],a[4]);
        const right=colour.at([a[0],a[1]+.008,a[2]+w],a[3]+w,a[4]);
        const mid=colour.at([b[0]+s*depth,b[1]-dy,b[2]+dz],b[3],b[4]+depth*.504);
        colour.triangle(left,right,mid,s<0);
      }
    }
  }
  for(const [i,colour] of [0x987344,0x9e7949,0x957348].entries()){
    if(pieces[i].count())reedSurface(m,pieces[i],colour);
  }
  reedSurface(m,back,0x6e4826);
  reedSurface(m,edges,0x80572c);
  m.surface(gables.finish(),0xb29c72,false,1,4);
  const ridge=batch();
  ridge.strip(columns,near?10:4,(i,j)=>{
    const a=j*2*PI/(near?10:4),v=i*2/columns-1;
    const [,y,z]=line(1,0,v);
    const radius=.165+.008*cos(z*11);
    return [radius*cos(a),y-.023+radius*sin(a),z*1.011,z/1.56,a*.075];
  });
  reedSurface(m,ridge,0x8e6538);
  if(!near)return;
  for(const [i,colour] of [0x9d7037,0xb58a50,0x734625,0xc3a06a].entries())
    reedSurface(m,tips[i],colour);
  // Long split-bamboo ties follow the slope, with a cross lath and cords.
  const pairs=ceil(half*1.359);
  for(const s of sides){
    const bent=(t,v)=>{
      const a=line(s,t,v);
      return [a[0],a[1]+.036+.104*(1-t)**9,a[2]];
    };
    for(let i=0;i<=pairs;i++){
      const v=(2*i/pairs-1)*.927;
      for(let j=0;j<6;j++){
        m.strut(bent(.986*j/6,v),bent(.986*(j+1)/6,v),.054,.048,0x674420);
      }
    }
    for(let i=0;i<columns;i++){
      const a=bent(.843,2*i/columns-1),b=bent(.843,2*(i+1)/columns-1);
      a[1]+=.027;b[1]+=.027;
      m.strut(a,b,.042,.053,0x876038);
    }
  }
}
