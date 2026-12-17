// Large meanders in the plain, then asymmetric spurs and gullies on the
// two sides of each river. Continue the same strata past the map limit.
const {abs,floor,max,min}=Math;
const noise=new Float32Array(256*256);
let seed=18935671;
for(let i=0;i<noise.length;i++){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  noise[i]=seed/4294967296;
}
function fade(a,b,x){
  const u=max(0,min(1,(x-a)/(b-a)));
  return u*u*(3-2*u);
}
function n(x,z){
  const a=floor(x),b=floor(z);
  let u=x-a,v=z-b;
  u*=u*(3-2*u);v*=v*(3-2*v);
  const i=a&255,j=(a+1)&255,k=(b&255)<<8,l=((b+1)&255)<<8;
  return (noise[i+k]*(1-u)+noise[j+k]*u)*(1-v)+(noise[i+l]*(1-u)+noise[j+l]*u)*v;
}

function fold(x,z,scale){
  return 1-abs(2*n((.841*x+.541*z)/scale+65.4,(.841*z-.541*x)/scale+117.1)-1);
}

// The same sampler also feeds the analogue collision map, the walking
// triangulation, and the vertices along the first distant ring.
export function relief(x,z){
  const u=x+201*(n(z/359,x/431)-.5)+52*(n(x/117,z/221)-.5);
  const v=z+178*(n(x/321+18,z/313)-.5)+43*(n(z/127,x/130)-.5);
  const broad=n(u/421-22,v/364+16);
  const spur=fold(u,v,262);
  const fine=n(v/107,u/148),stone=fold(u+v*.21,v,79);
  const grain=n(v/43-8,u/42);
  const h=.132+.307*broad+.313*spur*spur+.162*fine+.085*stone+.057*grain;
  return h+.023*n(u/21,v/34);
}

export function hillFloor(x,z,d,channel){
  const ax=abs(x),az=abs(z);
  const shelf=max(ax-1535,az-1660);
  if(d<1952||shelf<=0)return 2.2;
  const terrain=n(x/455+.38,z/397+.68);
  const valley=n(x/235-13,z/191+48);
  const head=1952+terrain*175;
  let lift=fade(head,head+814+116*valley,d)*fade(4,417,shelf);
  if(!lift)return 2.2;
  // Vary both the offset and width along either bank. At a confluence
  // the whole floor stays close to the river until the channels part.
  const low=fade(0,192,channel);
  const spur=fade(8,229+valley*388,channel);
  lift*=.083*low+.917*spur;
  if(x>1450&&x<2070&&z>680&&z<1460){
    const reach=fade(1450,1500,x)*(1-fade(1840,2070,x));
    const belt=fade(680,788,z)*(1-fade(1290,1460,z));
    lift*=1-.988*reach*belt;
  }
  // The east and the south open onto a broader floodplain. Keep the
  // break in relief away from the dock yards and the last village lane.
  const strength=(.887+.113*n(z/711,x/769))*(1-.332*fade(-1407,2429,.69*x+.625*z));
  return 2.2+lift*strength*(21+193*relief(x,z));
}

// Curve the rivers away beyond the last navigable reach. Beneath the
// far spurs the visible channel gradually pinches out; the water plane
// ends below dry ground. These triangles do not extend the playable map.
export const lowerRiver=646;
export function hinterland(x,z,depth,g){
  let channel=3500;
  if(depth<1030){
    const hand=x>0?1:-1;
    const bend=fade(0,529,depth);
    const offset=bend*(166+37*n(z/273,x/197)),narrow=fade(341,575,depth);
    const reach=2800*hand;
    if(abs(x)>=abs(z)){
      const bian=abs(z-g.bianRiverCenterZ(reach)-hand*offset)-g.bianRiverHalfWAt(reach);
      const wu=hand<0?g.wuzhangNorthCenterZ(reach):g.wuzhangEastCenterZ(reach);
      channel=min(bian,abs(z-wu+offset)-17.5);
      if(hand<0)channel=min(channel,abs(z-g.jinshuiWestCenterZ(reach)-offset*.49)-16.5);
    }else if(z>0){
      channel=min(abs(x-g.caiEastCenterX(2800)+offset),abs(x-g.caiWestCenterX(2800)+offset))-17.5;
    }
    channel+=narrow*35+fade(451,1027,depth)*743;
    if(channel<0)return -2.48;
  }
  const base=hillFloor(x,z,Math.hypot(x,z),channel-8);
  const mass=relief(x*.59+z*.431,z*.479-x*.278);
  const ridges=relief(x*.349-z*.154+134.8,z*.339+x*.207);
  const east=fade(-1692,2983,.694*x+.59*z);
  const broken=.447+.553*fade(.178,.862,n(x/1582+7,z/1180-9));
  const skyline=(1-.425*east)*broken;
  const saddle=fade(278,723,depth)*fade(6,265,channel);
  const high=fade(723,1941,depth+351*(n(x/576,z/481)-.5));
  const near=saddle*max(-29,mass-.316<0?(mass-.316)*142:(mass-.316)*223);
  return max(2.2,base+skyline*(near+high*(42+431*max(0,ridges-.214))));
}

// Each strip starts on the original border indices. The shared vertices
// let normal accumulation smooth the join even when panels are culled.
export function outerRanges(g,vertex,tiles){
  const half=g.terrainSize*.5,n=g.terrainSegs,k=n*4,step=half*2/n;
  let prev=new Uint32Array(k),row=new Uint32Array(k);
  const parts=Array.from({length:12},()=>[]);
  for(let i=0;i<n;i++){
    prev[i]=n+i*(n+1);
    prev[i+n]=n*(n+1)+n-i;
    prev[i+n*2]=(n-i)*(n+1);
    prev[i+n*3]=i;
  }
  for(let d=10;d<2601;d+=d<120?10:d<490?23:d<962?40:d<1640?65:96){
    const r=half+d;
    for(let i=0;i<k;i++){
      const a=(i%n*step-half)*r/half;
      const x=i<n?r:i<2*n?-a:i<3*n?-r:a;
      const z=i<n?a:i<2*n?r:i<3*n?-a:-r;
      row[i]=vertex(x,hinterland(x,z,d,g),z);
    }
    for(let i=0;i<k;i++){
      const j=(i+1)%k;
      parts[floor(i*parts.length/k)].push(prev[i],prev[j],row[i],prev[j],row[j],row[i]);
    }
    [prev,row]=[row,prev];
  }
  for(const ids of parts)tiles.push(new Uint32Array(ids));
}
