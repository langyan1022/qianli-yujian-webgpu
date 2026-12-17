const signs=[-1,1];
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

// Local z increases towards the lake. The first tread meets the approach
// slab exactly. The last runs onto the shelf beside the western pavilion.
export const westStart=2.624, westPitch=.257, westCount=60;
export const westX=i=>-10.891-2.644*ease((i-4)/26)+1.253*ease((i-33)/24);
export const westY=i=>3.93+Math.min(10,Math.max(0,Math.ceil((i-14)/3)))*.159;
const westZ=i=>westStart+westPitch*i;
const wetStone=[.142,.142,.119];
const aged=[.164,.086,.049];
const umber=[.255,.138,.079];

function trestle(f,i,x,h,z){
  const {K,BRZ,DKW,plank,cylinder,post,tie}=f;
  // Piles and caps support both stringers. Only every other bent has a
  // diagonal, leaving the water between the piers open.
  plank(DKW,x,h-.491,z,2.609,.247,.257);
  for(const s of signs) {
    const u=x+s*.869;
    cylinder(DKW,u,-4.08,z,.141,h+3.65,K.BARE,10);
    for(const a of [.214,h-.795])cylinder(BRZ,u,a,z,.152,.085,K.BRZ,10);
    post(u,z,-4.08,h-.113,.153);
    tie(aged,[u,h-1.57,z],[x+.161*s,h-.495,z],.119,.161);
    if(i%24===12){
      const end=westX(i+12)+s*.869;
      tie(aged,[u,.309,z],[end,westY(i+12)-.633,westZ(i+12)],.157,.126);
    }
  }
}

export function westernWalk(f) {
  const {K,RED2,GRN,BRZ,DKW,solid,plank,tie,tb,extrude,withM,M4,paint,cylinder,post}=f;
  const half=1.126;
  for(let i=0;i<westCount;i++){
    const x=westX(i),z=westZ(i),y=westY(i);
    const a=westX(i+1),b=westZ(i+1);
    // Parallelogram boards follow the curve without wedges of daylight.
    paint(i%4===0?umber:i%2?aged:f.BARE,K.BARE);
    withM(M4(0,0,0,-Math.PI*.5),()=>extrude(tb,
      [[x-half,-z-.004],[a-half,-b+.004],[a+half,-b+.004],[x+half,-z-.004]],y-.127,y));
    solid((x+a)/2,y-.278,(z+b)/2,2*half,.552,b-z+.002);
    if(i>0&&i<56&&i%12===0)trestle(f,i,x,y,z);
    if(i%3===0){
      const h=westY(i+3),t=westZ(i+3);
      for(const s of signs){
        const p=x+s*.867,q=westX(i+3)+s*.867;
        tie(DKW,[p,y-.242,z],[q,h-.242,t],.289,.236);
      }
      if(y>westY(i-1))plank(aged,x,y-.143,z+.02,half*2,.257,.047);
    }
    if(i%6)continue;
    const u=westX(i+6),v=westZ(i+6),h=westY(i+6);
    for(const s of signs){
      const r=1.041*s,l=x+r,m=u+r;
      for(const [j,q,gy,t] of [[i,l,y,z],[i+6,m,h,v]]){
        if(j!==i&&j!==westCount)continue;
        plank(RED2,q,gy+.342,t,.144,1.291,.144,K.LAC);
        plank(GRN,q,gy+.952,t,.167,.087,.167,K.POLY);
        cylinder(BRZ,q,gy+.994,t,.086,.074,K.BRZ,8);
        post(q,t,gy-.176,gy+1.07,.105);
      }
      for(const k of [.176,.732,.903])
        tie(k===.732?aged:RED2,[l,y+k,z],[m,h+k,v],.078,k>.8?.131:.081,K.LAC);
      for(let j=1;j<=3;j++){
        const k=j/4;
        plank(aged,l+(m-l)*k,y+(h-y)*k+.456,z+(v-z)*k,.051,.569,.051);
      }
      // Narrow staggered boxes track the rail, keeping a clear corridor.
      for(let j=0;j<6;j++){
        const k=(j+.5)/6;
        solid(l+(m-l)*k,y+(h-y)*k+.445,z+(v-z)*k,.156,1.098,(v-z)/6);
      }
    }
  }
  const x=westX(westCount),z=westZ(westCount);
  for(let j=0;j<3;j++){
    const h=5.493-.037*j;
    f.stone(j%2?f.STN:f.STN2,x,h-.282,z+.181+j*.36,2.316,.564,.354);
    solid(x,h-.282,z+.181+j*.36,2.316,.564,.354);
  }
}

export const eastX=9.345;
export const eastY=i=>3.93-Math.min(16,Math.max(0,i-1))*.169;
export const eastPitch=.359;
export const eastZ=i=>westStart+i*eastPitch;

export function easternSteps(f) {
  const {K,BRZ,RED2,STN,STN2,STN3,solid,post,stone,tie,cylinder}=f;
  const x=eastX;
  for(let i=0;i<18;i++){
    const z=eastZ(i)+eastPitch*.5,h=eastY(i);
    stone(STN2,x,(h-1.287)*.5,z,1.953,h+.913,eastPitch,K.ASH);
    stone(i%3===1?STN:STN3,x,h-.094,z,1.986,.188,eastPitch-.005,K.PAVE);
    solid(x,(h-1)*.5,z,1.986,h+1,eastPitch+.001);
  }
  // A handrail on the exposed edge. The other edge follows the cliff.
  for(let i=0;i<=4;i++){
    const u=x-.908,z=eastZ(1+i*4)+.133,h=eastY(1+i*4);
    cylinder(RED2,u,h-.193,z,.074,1.222,K.LAC,10);
    cylinder(BRZ,u,h+.975,z,.083,.087,K.BRZ);
    post(u,z,h-.26,h+1.07,.096);
    if(i===4)break;
    for(const k of [.367,.94])tie(RED2,[u,h+k,z],[u,h+k-.676,z+4*eastPitch],.092,.088,K.LAC);
    solid(u,h+.124,z+2*eastPitch,.14,1.536,4*eastPitch);
  }
  const z=eastZ(18),level=eastY(18);
  stone(wetStone,x,-.615,z+1.113,2.317,1.391,2.258);
  for(let i=0;i<3;i++)stone(i%2?STN2:STN,x,.249+.326*i,z+1.113,2.175,.321,2.217);
  stone(STN3,x,level-.093,z+1.113,2.25,.186,2.219,K.PAVE);
  solid(x,level*.5,z+1.113,2.251,level,2.221);
  f.at(x-.846,level,z+1.834,0,()=>f.stoneLantern(0,0,0,.595));
  post(x-.846,z+1.834,level,level+1.344,.266);
  for(let i=0;i<4;i++){
    const h=level-.202*(i+1),u=z+2.398+i*.366;
    stone(i<2?STN2:wetStone,x+.022,(h-.723)*.5,u,1.512,h+.723,.359);
    solid(x+.022,h*.5,u,1.512,h,.367);
  }
}

// Remove only creepers that would hang across low, navigable landings.
export function clearApproach({p:{x,y,z}}){
  if(y<.4||y>10.8)return true;
  if(z>19.98&&z<26.75&&x> -15.382&&x< -9.67)return false;
  if(z>2.23&&z<10.8&&x< -8.1&&x> -14.21)return false;
  return !(x>7.21&&x<12.6&&z>2.15&&z<17.99);
}
