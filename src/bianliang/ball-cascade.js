// Two mirrored three-ball cascades. Every eighth throw crosses to the
// other player. Three beats separate successive throws of the same ball.
// After 48 beats both players have their own three colours again.
export const beat=.362,period=beat*48,radius=.061;
const gravity=9.81,hold=.199,offset=.322*beat;
const mod=(n,p)=>(n%p+p)%p;
const pass=n=>mod(n,8)===3;
const centre=[-1.244,1.244];
const release=(k,n)=>beat*n+k*offset;
const hand=(k,n)=>(k===0?1:-1)*(n%2?-1:1);
const at=(k,n,out)=>centre[k]+hand(k,n)*(out?.175:.389);
const level=k=>k?1.284:1.327;
const depth=k=>k?.363:.393;

// Use actual launch velocities on both sides of every catch, including
// the longer and shorter arcs caused by the partner's staggered beat.
function shot(k,n){
  const other=pass(n)?1-k:k;
  const x=at(k,n,true),y=level(k),z=depth(k);
  const t=release(k,n),span=release(other,n+3)-hold-t;
  const vx=(at(other,n+3,false)-x)/span,vy=(level(other)-y)/span+gravity*span*.5;
  const vz=(depth(other)-z)/span;
  const first=[3,19,11][mod(n,3)];
  const id=3*mod(k+Math.ceil((n-first)/24),2)+mod(n,3);
  return {k,n,x,y,z,span,vx,vy,vz,id,other};
}
const arcs=centre.map((_,k)=>Array.from({length:48},(_,n)=>shot(k,n)));
const arc=(k,n)=>arcs[k][mod(n,48)];
const incoming=(k,n)=>arc(pass(n-3)?1-k:k,n-3);

function palm(p,k,n,dt){
  const caught=dt<0;
  const a=caught?incoming(k,n):arc(k,n);
  const b=caught?arc(k,n):incoming(k,n+2);
  const span=caught?hold:2*beat-hold;
  const u=(caught?dt+hold:dt)/span,v=1-u,s=u*u*(1+2*v);
  const press=span*u*v;
  const start=at(k,n,!caught),end=at(k,n,caught);
  const rateA=a.vy-(caught?gravity*a.span:0);
  const rateB=b.vy-(caught?0:gravity*b.span);
  // After release the empty palm changes direction faster than the
  // airborne ball. A smooth return leaves room for the next catch.
  const f=caught?v:v**5,g=caught?u:u**5;
  p.x=start+(end-start)*s+press*(f*a.vx-g*b.vx);
  p.y=level(k)+press*(f*rateA-g*rateB);
  p.z=depth(k)+press*(f*a.vz-g*b.vz)-(caught?0:.102*16*u*u*v*v);
  p.ball=caught?a.id:null;
}

export function sampleCascade(time,balls,palms){
  const t=mod(time,period);
  for(let k=0;k<2;k++){
    const last=Math.floor((t-k*offset)/beat+1e-11);
    for(let n=last-1;n<=last+1;n++){
      const dt=t-release(k,n);
      if(t<release(k,n)-hold||t>=release(k,n+2)-hold)continue;
      const p=palms[k*2+(hand(k,n)<0?1:0)];
      palm(p,k,n,dt);
      if(p.ball!=null){
        const b=balls[p.ball];
        b.set(p.x,p.y,p.z);
        b.air=false;
      }
    }
    for(let n=last-3;n<=last;n++){
      const dt=t-release(k,n),a=arc(k,n);
      if(dt<0||t>=release(a.other,n+3)-hold)continue;
      const b=balls[a.id];
      b.set(a.x+a.vx*dt,a.y+dt*(a.vy-gravity*.5*dt),a.z+a.vz*dt);
      b.air=true;
    }
  }
}
export {centre};
