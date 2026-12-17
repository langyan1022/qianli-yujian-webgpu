import * as THREE from 'three/webgpu';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {fieldSurfaces} from './field-surfaces.js';
import {riverbankPool} from './riverbank-pool.js';
import {lake} from './cuiwei-plan.js';
import {paintedStone,solid,stonework} from './river-craft.js';

const {sin,cos,PI,hypot,min,max,abs,floor}=Math;
const {clamp,lerp}=THREE.MathUtils;
const tau=PI*2;
const crests=[0x898759,0x77795a,0x6e7248,0x707052,0x7b7b5d];
const shale=[0x6f6d61,0x787367,0x696557,0x867a66,0x766e5b,0x797564];
const damp=[0x484d41,0x4a4c3f,0x414439,0x53554a];

function source(){
  let seed=7036986;
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}

// The centreline matches the moat cut into the heightfield. Recesses at
// bridge landings and the mouths of the canal remain open at every LOD.
const banks=[
  {point:(t,d)=>[t,787-d],a:59,b:297,breaks:[[120,3.832],[178,6.274]]},
  {point:(t,d)=>[297+d,t],a:787,b:985,breaks:[[886,6.38],[932,3.719]]},
  {point:(t,d)=>[t,985+d],a:59,b:297,breaks:[[138,7.81],[178,6.38]]},
  {point:(t,d)=>[59-d,t],a:787,b:985,breaks:[[846,3.832],[886,6.32]]},
  ...[[59,787,PI],[297,787,PI*1.5],[297,985,0],[59,985,PI*.5]].map(([x,z,start])=>({
    a:0,b:3.5*PI,breaks:[],point:(t,d)=>[x+d*cos(start+t/7),z+d*sin(start+t/7)]
  })),
  ...[-1,1].map(s=>({point:(t,d)=>[138+s*d-(t-985)*.097,t],a:991.5,b:1031.8,creek:true,
    breaks:[[1014,3.147],[1023,1.164]]})),
];
function clear(bank,t,pad=0){
  return !bank.breaks.some(([station,gap])=>abs(t-station)<gap+pad);
}

// A broken layer of weathered outcrops. Each boulder has its own bedding
// angle, a submerged toe and a shoulder set back into the sloping bank.
function bedding(quad,pt,rand){
  const pick=palette=>palette[floor(rand()*palette.length)];
  function outcrop(t,low,r,len,height,base,lean,split){
    const n=6+floor(rand()*5),skew=(rand()-.5)*len*.428;
    const tilt=(rand()-.5)*min(height*.536,1.173);
    const points=Array.from({length:n},(_,i)=>{
      const a=tau*(i+.084+rand()*.482)/n;
      return {x:cos(a)*(.742+.351*rand()),z:sin(a)*(.757+.344*rand()),t:rand()-.5};
    });
    // Face outwards even round the arc at the four corners.
    const [ax,az]=pt(t,base),[bx,bz]=pt(t+.1,base),[cx,cz]=pt(t,base+.1);
    if((bx-ax)*(cz-az)>(bz-az)*(cx-ax))points.reverse();
    const colour=pick(shale);
    const value=.83+rand()*.268;
    const edge=(f,w,k)=>points.map(p=>{
      const u=t+p.x*len*w*.588+skew*f;
      const d=base+lean*f+p.z*r*w+k;
      const y=low+height*f+(p.t*.407*min(height,1.298)+p.x*tilt+p.z*height*.12)*f;
      const [x,z]=pt(u,d);
      return [x,y,z];
    });
    let last=edge(0,.734,.24);
    function layer(next,tint,factor){
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        const scale=(.887+.146*rand())*factor;
        const shade=Array.isArray(tint)?pick(tint):tint;
        // Cross the crease in alternate directions to avoid rectangular facets.
        if(i%3){
          quad([last[i],last[j],next[i]],shade,scale);
          quad([next[i],last[j],next[j]],shade,scale*.947);
        }else quad([last[i],last[j],next[j],next[i]],shade,scale);
      }
      last=next;
    }
    const knee=.174+.133*rand(),shoulder=.644+.22*rand();
    layer(edge(knee,1.015,-.023),damp,1.129);
    if(split){
      const u=lerp(knee,shoulder,.161+.578*rand());
      layer(edge(u,1.032,-.075),colour,value);
      layer(edge(u+.015,.931,.044),0x45463b,.772);
      layer(edge(u+.039,1.048,-.027),shale,value*.914);
    }
    layer(edge(shoulder,.796+.164*rand(),-.093),colour,value);
    layer(edge(.943,.624,.003),colour,value*1.093);
    const [x,z]=pt(t+skew,base+lean);
    const top=[x,low+height,z],moss=rand()<.532?pick(crests):pick(shale);
    for(let k=0;k<n;k++)quad([last[k],last[(k+1)%n],top],moss,value);
  }
  return outcrop;
}

function shelves(quad,bank,ground,rand,start,end){
  const pt=bank.point,outcrop=bedding(quad,pt,rand);
  for(let q=start+rand();q<end;){
    const length=(1.6+rand()*2.441)*(.527+rand()*.718);
    const t=q+length*.37;
    q+=length*(.604+rand()*.618);
    if(!clear(bank,t,length*.53))continue;
    const soil=ground(...pt(t,9.739));
    if(soil<1.086)continue;
    const base=bank.creek?4.353:5.312;
    const bed=sin(t*.253+.77)+.42*sin(t*.78-1.11);
    const reach=base+.447*bed;
    const h=soil*clamp(.454+rand()*.457-.166*bed,.21,.873);
    outcrop(t,-.362,1.294+rand()*.874,length,h+.42,reach+.633,1.087+rand()*.61,rand()<.333);
    if(rand()<.645){
      const s=rand()>.5?-1:1;
      outcrop(t+s*length*.364,-.319,.716+rand()*.647,length*.782,
        .67+rand()*h*.552,reach+.313,1.008,rand()<.281);
    }
    if(rand()<.602){
      const t0=t-length*.156;
      for(let i=0;i<2;i++){
        outcrop(t0+i*.513,-.427,.545+.582*rand(),.87+rand(),.621+rand()*.652,reach-.65,.322,false);
      }
    }
  }
}


function survey(bank,ground,roads,colliders,pool,rand){
  const {willow,shrubs,grass,details,place}=pool;
  const guard=ground.collisionGuard,pt=bank.point;
  const [a,b]=pt(bank.a,0),[x1,z1]=pt(bank.b,0);
  const facing=Math.atan2(x1-a,z1-b);
  const lean=bank.point(bank.a,1);
  const riverYaw=Math.atan2(lean[1]-b,a-lean[0]);
  const toward=(t,d)=>{const [x,z]=pt(t,d);return [x,ground(x,z),z];};
  const skip=(x,z,r)=>ground.isInPavedZone?.(x,z,r)||
    roads?.isBlocked(x,z,r,{ignoreWater:true})||guard?.pointNearRoad(x,z,r)||
    guard?.obbOverlapsObstacle(x,z,r,r,0,.47,'walker');
  const pick=palette=>palette[floor(rand()*palette.length)];
  const shades=[0xd6efbc,0xd1dba5,0xbccda7,0xeee4b9,0xdfd4a3,0xedcc8f];
  const foliage=[0xd5dfa2,0xb5cf87,0xf4e396,0xd0c78b];
  const rocks=['moss','stone','crag'];
  const rocksTint=[0xbabcab,0xcac6b4,0xabaa8b,0xc8be97,0xc6bcaf];
  for(let u=bank.a+1;u<bank.b;u+=2.723+rand()*2.738){
    if(!clear(bank,u,1.83))continue;
    const h=ground(...pt(u,9.858));
    if(h<.926)continue;
    const tree=.471+.193*cos(u*.203)+.173*sin(u*.143);
    if(rand()<tree){
      const scale=.579+rand()*.577;
      for(let j=0;j<3;j++){
        const d=10.773+rand()*(2.418+j*1.316);
        const [x,y,z]=toward(u,d);
        if(y<.957||abs(ground(...pt(u,d-.535))-y)>.254||
          skip(x,z,.87)||willow.some(p=>hypot(x-p.x,z-p.z)<4.692))continue;
        const turn=riverYaw+(rand()-.5)*1.971;
        const w=scale*(.856+.253*rand());
        place(willow,x,y-.102*scale,z,turn,w,scale,pick(shades));
        pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y,ly0:-.146,
          w:.388*w,d:.388*w,h:scale*2.476,tag:'moat-willow'});
        guard?.registerObstacle({x,z,width:.661*w,depth:.661*w,kind:'willow'});
        break;
      }
    }
    // Flowering bushes accent the head of a shelf. Shrubs grow in
    // groups, leaving a gap around the trunk on the low side.
    if(rand()<.413+tree*.67)for(let j=0;j<2+3*tree;j++){
      const x0=u+rand()*3.36-1.68,d=8.755+rand()*2.463;
      const [x,y,z]=toward(x0,d);
      const size=.437+.843*rand();
      if(y<.437||skip(x,z,.427))continue;
      place(shrubs,x,y-size*.105,z,rand()*tau,size,size*(.669+.412*rand()),pick(foliage));
    }
    for(let j=0;j<14;j++){
      const u0=u+rand()*3.206-1.603,d=7.781+rand()*3.181;
      const [x,y,z]=toward(u0,d);
      if(y<.368||skip(x,z,.131))continue;
      const sc=.444+.945*rand();
      place(grass,x,y-sc*.144,z,rand()*tau,sc,sc,pick(shades));
    }
    const base=bank.creek?4.216:5.224;
    if(rand()<.813){
      for(let n=0;n<6;n++){
        const s=u+(rand()-.5)*2.86;
        const d=base+rand()*1.316-.594;
        const [x,y,z]=toward(s,d);
        if(y>.551)continue;
        const size=.283+.865*rand();
        place(details,x,max(-.173,y-.128*size),z,facing+(rand()-.5)*1.522,
          size*(.743+.521*rand()),size,pick(rocksTint),pick(rocks));
      }
    }
    if(rand()<.785){
      const side=base-1.576+rand()*.979;
      for(let k=0;k<12;k++){
        const d=side+rand()*.717-.544;
        const [x,y,z]=toward(u-.932+rand()*1.872,d);
        if(y>1.227)continue;
        const h=.715+rand()*.926;
        place(details,x,max(-.184,y-.125),z,rand()*tau,h*.928,h,pick(shades),'sedge');
      }
    }
    for(let n=0;n<2;n++){
      const [x,y,z]=toward(u+rand()*2,8.711+rand()*1.172);
      if(y<.837||skip(x,z,.156))continue;
      const h=.396+rand()*.612;
      place(details,x,y-.146,z,rand()*tau,h,h,pick(foliage),'fern');
    }
  }
}

// Pockets of flag iris and sedge grow between broken stones near the
// waterline. Keep the approach to the bridge, the boathouse and the
// entire opening into the main canal clear.
function plantLake(parent,bank,rand,pool,mat,surface){
  const {place,details,grass}=pool;
  const shades=[0xd8eeb7,0xcad999,0xbed0a6,0xeddda7,0xd1da8d];
  let groups=0;
  const geo=stonework(quad=>{
    for(let i=4;i<bank.length-3;i+=3+floor(rand()*6)){
      const {x,z,nx,nz}=bank[i];
      if(x<86&&abs(z-lake.bridge)<5.287||z<907&&abs(x-lake.house)<6.551)continue;
      if(x>123&&abs(z-929)<13)continue;
      const pt=(s,d)=>[x+nz*s+nx*d,z-nx*s+nz*d];
      const rock=bedding(quad,pt,rand);
      const length=.87+1.976*rand();
      const reach=.664+.442*rand();
      const raise=.526*rand();
      rock(0,-.346,.546,length,.582+raise,-reach,.353,true);
      const n=3+floor(rand()*4);
      for(let j=0;j<n;j++){
        const s=length*(.807*j/n-.497);
        const d=reach*(1.147+rand()*.591);
        rock(s,-.371,.344+rand()*.214,.561+rand()*.62,.414+rand()*.337,-d,.206,false);
      }
      for(let j=0;j<22;j++){
        const s=length*(rand()-.5)*1.212,d=reach*(1.317+rand()*.797);
        const [u,v]=pt(s,-d);
        const scale=.68+.956*rand();
        place(details,u,-.167,v,rand()*tau,scale*.866,scale,shades[j%shades.length],'sedge');
      }
      for(let j=0;j<7;j++){
        const [u,v]=pt(length*(rand()-.5)*.656,-.249-rand()*.301);
        const scale=.534+rand()*.939;
        place(grass,u,.012,v,rand()*tau,scale,scale+.463,shades[j%shades.length]);
      }
      groups++;
    }
  });
  if(groups){
    solid(parent,'cuiwei-iris-rocks',geo,mat,false);
    surface.add(geo);
  }
  else geo.dispose();
  return groups;
}

export function plantMoat(parent,ground,roads,colliders,shore){
  const rand=source(),pool=riverbankPool(parent,'qingxi'),mat=paintedStone();
  const surface=fieldSurfaces();
  let sectors=0,faces=0;
  for(const bank of banks){
    for(let start=bank.a;start<bank.b;start+=138){
      const geo=stonework(quad=>{
        for(let i=start;i<min(start+138,bank.b);i+=46){
          shelves(quad,bank,ground,rand,i,min(i+46,bank.b));
        }
      });
      if(!geo.index.count){geo.dispose();continue;}
      solid(parent,'qingxi-outer-strata-'+sectors++,geo,mat,false);
      surface.add(geo);
      faces+=geo.index.count/3;
    }
    survey(bank,ground,roads,colliders,pool,rand);
  }
  const pockets=shore?plantLake(parent,shore,rand,pool,mat,surface):0;
  const {willow,shrubs,grass,details}=pool;
  return {
    update:pool.install(),submit:pool.submit,rockY:surface.sample,
    stats:{willows:willow.length,shrubs:shrubs.length,grasses:grass.length,
      undergrowth:details.length,sectors,faces,pockets},
  };
}
