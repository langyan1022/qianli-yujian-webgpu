// Coordinates in metres. Looking inland from the sea one faces -Z.
// The east scroll uses this very same relief, rotated across the horizon.
const {sin,cos,min,max,floor,abs,hypot,exp,pow}=Math;
export const TAU=Math.PI*2;
export const isle=Object.freeze({
  pool:12.32, floor:14.14, lip:89.26, cascadeZ:-15.24,
  summitX:-32, summitZ:-111, summitY:218.4,
  gate:[4.5,42,142], entry:[4.5,14.14,43],
});
export const sat=t=>max(0,min(1,t));
export const lerp=(a,b,t)=>a+(b-a)*t;
export function smooth(t,lo,hi){
  const k=sat((t-lo)/(hi-lo));
  return k*k*(3-2*k);
}

export function randomSource(seed){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
const random=randomSource(871981);
const lattice=Float32Array.from({length:65536},()=>random()*2-1);
export function noise(x,z){
  const i=floor(x),j=floor(z),u=x-i,v=z-j;
  const a=i&255,b=(i+1)&255,c=(j&255)<<8,d=((j+1)&255)<<8;
  const w=u*u*(3-2*u),s=v*v*(3-2*v);
  return lerp(lerp(lattice[c+a],lattice[c+b],w),lerp(lattice[d+a],lattice[d+b],w),s);
}
export function ridges(x,z){
  let n=0,w=.537;
  for(let i=0;i<5;i++){
    n+=w*(.39-abs(noise(x,z)));
    const u=x*1.61+z*1.39;
    z=1.63*z-1.396*x+3.74;x=u;
    w*=.531;
  }
  return n;
}
function mount(x,z,cx,cz,rx,rz,h,p=1.38){
  const d=((x-cx)/rx)**2+((z-cz)/rz)**2;
  if(d>1.36)return 0;
  return h*pow(max(0,1-pow(d,.731)),p);
}
export function curtainZ(x){
  return -20.9+1.6*cos(x*.146)-3.22*smooth(abs(x),17,36)+1.12*noise(x*.21,-1.43);
}
export function portalHeight(x){
  const d=(x-1.5)/15.73;
  return 10.53+17.75*Math.sqrt(max(0,1-d*d))+.673*noise(x*.61,7.55);
}
// The entrance court narrows to a limestone saddle and opens into a second
// chamber. Keep the saddle and the old cliff lip in the same coordinate frame.
export const needle=Object.freeze({x:11.6,z:-87.4,r:2.24,foot:14.14,cap:78.38});
export const innerPool=Object.freeze({x:1.8,z:-86.4,y:13.68,rx:27.7,rz:29.2});
export function chamberAt(z){
  return smooth(-z,45,79)*(1-smooth(-z,98,132));
}
export function caveHalf(z){
  const ledge=6.17*smooth(-z,23,34)-6.94*smooth(-z,38,48);
  return 15.73+ledge+19.84*smooth(-z,48,74)-5.76*smooth(-z,103,125)
    +(1.39*noise(z*.179,0)+.36*noise(z*.428,8.63))*smooth(-z,24,29);
}
export function backWall(x){
  return -127.15+10.8*((x-1.5)/31)**2+1.19*noise(x*.127,27.77);
}
export function poolDistance(x,z){
  return hypot((x-innerPool.x)/innerPool.rx,(z-innerPool.z)/innerPool.rz)
    +.048*noise(x*.18,z*.14)+.057*noise(x*.091,z*.095);
}
export function needleDistance(x,z){
  return hypot(x-needle.x,z-needle.z);
}
export function fordX(z){
  return 4.5+1.14*sin((z+52)*.232)*smooth(-z,52,65)+2.69*smooth(-z,68,81);
}
export function inCave(x,z,pad=0){
  return z<=curtainZ(x)+.03&&z>=backWall(x)+pad&&abs(x-1.5)<caveHalf(z)-pad;
}
export function riverX(z){
  return -8.7-6.47*sin(z*.065-.839)+5.74*cos(z*.024+1.61)-3.4*sin(z*.102);
}
export function riverWidth(z){
  return 4.387+6.623*smooth(z,77,171)+.81*sin(z*.12)+.607*sin(z*.255+1.93);
}
export function riverY(z){
  return isle.pool-3.82*smooth(z,28,36)-.883*smooth(z,36,73)
    -5.07*smooth(z,73,83.41)-2.547*smooth(z,85,141);
}
export const poolMetric=(x,z)=>hypot((x+2.41)/20.64,(z+1.1)/20.75)
  +.024*sin(z*.44+x*.22)+.037*sin(x*.315-z*.219);
// The upper stream and the underground pool occupy different height layers.
// Mid-channel widens into a rocky shelf at the brink of the cataract.
export function headwater(z){
  const d=-z-19.7;
  const x=-1.32+smooth(d,2,17)*(-2.45+3.27*sin(.187*d-.438));
  const half=10.79-5.63*smooth(d,-1.47,11.38)+.853*sin(.433*d);
  const h=isle.lip+.29+1.287*smooth(d,.11,6.67)+4.541*smooth(d,7.28,12.83)
    +3.633*smooth(d,16.82,19.47)+6.183*smooth(d,21.64,26.33)
    +1.83*smooth(d,26.33,39.64);
  return {x,half,h};
}

export function waterLevel(x,z,ref=0){
  if(ref>62&&z> -62&&z<=curtainZ(x)+.16){
    const q=headwater(z);
    if(abs(x-q.x)<=q.half+.5)return q.h;
  }
  if(ref<85&&z< -51&&z> -122&&poolDistance(x,z)<1.147)return innerPool.y;
  if(z<curtainZ(x)-.38)return 0;
  if(poolMetric(x,z)<1.212)return isle.pool;
  if(z>8&&abs(x-riverX(z))<riverWidth(z)+1.663)return riverY(z);
  return 0;
}

export function approachY(z){
  return isle.floor+.586*smooth(z,-19,-1.7)*(1-smooth(z,-1.68,16.22));
}

export function mountain(x,z,back,trail){
  const seam=curtainZ(x);
  const coast=hypot((x-5)/191,(z+28)/219)+.077*noise(x*.025,z*.025)+.026*noise(x*.111,z*.103);
  const shore=1-smooth(coast,.739,1.04);
  const r=ridges(.034*x,z*.034);
  const xx=x+9.77*noise(.043*x,.025*z)+2.35*noise(.138*x,.075*z);
  const zz=z+5.51*noise(.032*x+27.92,.04*z);
  const left=mount(xx,zz,-98,-46,80,130,127,1.279)
     +mount(xx,zz,-68,13,44,71,37)+mount(xx,zz,-138,51,52,61,60);
  const right=mount(xx,zz,150,-87,55,88,113)
     +mount(xx,zz,98,-14,67,102,64)+mount(xx,zz,128,99,59,83,59,1.31);
  const west=mount(xx,zz,-112,108,72,74,43)+mount(xx,zz,-52,91,45,78,19);
  const flanks=max(left,right,west);
  const apron=14.37-3.38*smooth(z,53,87)-8.45*smooth(z,105,184);
  const wild=smooth(abs(x),15,66);
  let y=apron+flanks*(.957+r*.53)+wild*(8.82*r+3.73*noise(.075*x,.035*z))
    +1.68*noise(.051*x,.062*z)+.16*noise(.37*x,.38*z);
  if(back){
    const h=mount(xx,zz,4,-84,141,155,110,.924);
    const spire=mount(xx,zz,-29,-114,73,74,85,1.244);
    const peak=mount(xx,zz,40,-137,53,55,92,1.347);
    const steep=max(h+spire+peak, mount(xx,zz,-90,-135,73,72,173,1.18));
    y=max(y,apron+steep*(.968+.344*r)+19*r);
    const hood=1-smooth(abs(x),15,62);
    const crown=isle.lip+max(0,abs(x)-9)*.644+8.66*r+5.29*noise(.061*x,.098*z);
    y=lerp(y,max(crown,y),hood*(1-smooth(-z,51,87)));
    // A gently cupped spill lip. The water sheet overlaps this edge.
    y=lerp(y,isle.lip+.116*noise(.399*x,.79*z),
      (1-smooth(seam-z,1.69,9.31))*(1-smooth(abs(x+1),11.93,17.74)));
    if(z> -62&&abs(x)<24){
      const upper=headwater(z),d=abs(x-upper.x)-upper.half;
      const bank=upper.h-1.118+.167*noise(x*.83,z*.435)+3.28*smooth(d,-1.846,1.83);
      const cover=smooth(z,-62,-51)*(1-smooth(seam-z,1.17,4.382));
      const bed=lerp(bank,isle.lip+.045*noise(x*.314,z*.427),cover);
      y=lerp(y,bed,(1-smooth(d,1.857,5.53))*smooth(z,-62,-51));
    }
    const top=hypot(x-isle.summitX,z-isle.summitZ);
    y=lerp(y,isle.summitY+.078*noise(.67*x,.51*z),1-smooth(top,8.61,33.44));
  }
  if(!back){
    // The pool and the river share a sloping bed, cut through the whole
    // island before any rocks, trees, walking surfaces or spray are placed.
    const n=.16*noise(x*.51,z*.679)+.124*noise(x*1.67,z*1.34);
    const q=poolMetric(x,z),d=abs(x-riverX(z))-riverWidth(z);
    const pool=isle.pool-3.83+5.69*smooth(q,.61,1.188)+n;
    y=lerp(y,min(y,pool),1-smooth(q,1.176,1.39));
    const bed=riverY(z)-1.375+2.857*smooth(d,-2.4,1.92)+n;
    y=lerp(y,min(y,bed),smooth(z,6.51,14.03)*(1-smooth(d,1.36,5.243)));
    y=lerp(y,isle.floor-.219+n*.208,(1-smooth(abs(x-4.5),2.961,5.87))
      *smooth(z,15.37,19.38)*(1-smooth(z,50,55)));
    y=lerp(y,13.924+n*.282,(1-smooth(abs(z-31),2.764,6.712))*smooth(x,3.94,7.48)*(1-smooth(x,25,31)));
    y=lerp(y,11.26+n*.282,(1-smooth(z-seam,1.01,4.49))*(1-smooth(abs(x-1.5),16,25)));
  }
  y=lerp(-5.25,y,shore);
  if(trail)y=trail.bed(x,z,y);
  if(back&&abs(x)>57.3&&abs(z-seam)<13.4){
    // Around both ends of the waterfall the upper and lower surfaces
    // merge back into one walkable mountain flank.
    const edge=mountain(x,z,false,trail);
    y=lerp(y,edge,smooth(abs(x),57.3,78)*(1-smooth(seam-z,.41,13.4)));
  }
  return y;
}
