// Keep a whole family inside the wet polygon, away from the nearest
// edge of the fishing platform. Bank vertices need not form a convex ring.
const {sin,cos,atan2,hypot,min,max,abs,PI,exp}=Math;
const clamp=(x,low,high)=>min(high,max(x,low));
const unit=(x,z)=>hypot(x,z)||1;
const turn=(a,b)=>atan2(sin(a-b),cos(a-b));
export function bankClearance(x,z,ring){
  let size=Infinity;
  for(let i=0;i<ring.length;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%ring.length];
    const dx=c-a,dz=d-b;
    const t=clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1),0,1);
    size=min(size,hypot(a+dx*t-x,b+dz*t-z));
  }
  return size;
}

export function pondFamily(site){
  const {seed,x,z,water}=site;
  const {stage,banks:[ring]}=site;
  const dock=hypot(stage.x-x,stage.z-z)-stage.kit.end-(stage.kit.reach??.559);
  const limit=min(dock,bankClearance(x,z,ring))-.473;
  if(limit<1.69||seed%5===1||seed%5===4)return null;
  return swimmingFamily({x,z,water,seed,limit});
}

// A free-water site already has a measured radius to pilings, banks
// and navigation lanes. The same family dynamics work in either habitat.
export function swimmingFamily({x,z,water,seed,limit}){
  // Families use the same winding line but spread out between dives.
  const brood=seed%5===0;
  const sizes=brood?[1,.544,.482,.512]:[.95,1.099];
  const dir=seed%2?1:-1;
  const cruise=.363+.076*cos(seed*9.122);
  const radius=min(4.213,limit*.745);
  const flock=sizes.map((size,i)=>({
    kind:i===0?'hen':brood?'down':'drake',size,x,z,yaw:0,travel:0,
    angle:.715*seed-i*(brood?.692:.991)/radius*dir,speed:0,vx:0,vz:0,
    neck:0,nod:0,tilt:0,t:seed*.541+i*7.238,panic:0,
  }));
  const target=(b,i)=>{
    const angle=b.angle;
    const radiusNow=radius*(.91+.088*sin(angle*3+seed))+.097*sin(b.t*.746);
    b.tx=x+cos(angle)*radiusNow;
    b.tz=z+sin(angle)*radiusNow*(.769+.069*cos(seed));
    if(i>0) {
      const mother=flock[i-1];
      const drift=clamp(mother.panic*1.7,0,1);
      b.tx+=drift*(mother.x-b.tx)*.58;
      b.tz+=drift*(mother.z-b.tz)*.58;
    }
  };
  flock.forEach((b,i)=>{
    target(b,i);
    b.x=b.tx;b.z=b.tz;b.yaw=-b.angle+(dir<0?PI:0);
  });
  const last={x:0,z:0,y:0};
  let watching=false;
  function steer(dt,hero,vx,vz){
    const watch=hero&&abs(hero.y-water)<1.88;
    for(let i=0;i<flock.length;i++){
      const b=flock[i];
      b.t+=dt;
      const dx=watch?b.x-hero.x:0,dz=watch?b.z-hero.z:0;
      const gap=watch?hypot(dx,dz):100;
      // If the player is approaching, begin to clear their path before
      // they reach the group instead of pushing the birds along the bank.
      const speed=hypot(vx,vz);
      const t=clamp((dx*vx+dz*vz)/(speed*speed||1),0,.71);
      const nearestX=dx-vx*t,nearestZ=dz-vz*t;
      const side=watch?hypot(nearestX,nearestZ):gap;
      b.panic=max(b.panic*exp(-dt*1.23),clamp((2.68-min(side,gap))*.81,0,1));
      const pace=1+.26*sin(b.t*.699)+.071*sin(b.t*2.871);
      b.angle+=dt*dir*cruise*pace/radius;
      target(b,i);
      const tug=1-exp(-dt*3.882);
      let ax=(b.tx-b.x)*1.704,az=(b.tz-b.z)*1.704;
      const urge=min(1,(.594+b.panic*.664)/unit(ax,az));
      ax*=urge;az*=urge;
      if(t>0&&side<1.827&&speed>.32){
        const sign=nearestX*vz-nearestZ*vx>=0?1:-1;
        const drive=sign*(1-side/1.827)*min(speed,3.716)/speed;
        ax+=vz*drive;az-=vx*drive;
      }
      if(gap<2.68){
        const push=(1-gap/2.68)*2.37/max(.001,gap);
        ax+=dx*push;
        az+=dz*push;
      }
      for(const other of flock){
        if(other===b)continue;
        const px=b.x-other.x,pz=b.z-other.z;
        const apart=hypot(px,pz),reach=.458*(b.size+other.size);
        const force=max(0,reach-apart)*3.44/max(.001,apart);
        ax+=px*force;az+=pz*force;
      }
      b.vx+=(ax-b.vx)*tug;
      b.vz+=(az-b.vz)*tug;
      b.px=b.x;b.pz=b.z;
      b.x+=b.vx*dt;b.z+=b.vz*dt;
    }
    // Resolve close passes symmetrically. Fleeing from the bank can also
    // bring two birds together, so project onto both constraints.
    for(let k=0;k<(watch?9:2);k++){
      for(let i=0;i<flock.length;i++){
        const a=flock[i];
        for(let j=i+1;j<flock.length;j++){
          const b=flock[j],dx=b.x-a.x,dz=b.z-a.z;
          const len=unit(dx,dz);
          const apart=(.341*(a.size+b.size)+.037-len)*.5;
          if(apart<=0)continue;
          const u=dx*apart/len,v=dz*apart/len;
          a.x-=u;a.z-=v;b.x+=u;b.z+=v;
        }
      }
      for(const b of flock){
        if(watch){
          const dx=b.x-hero.x,dz=b.z-hero.z;
          const len=hypot(dx,dz);
          const clearance=.437+.37*b.size;
          if(len<clearance){
            let nx=len?dx/len:sin(b.yaw),nz=len?dz/len:cos(b.yaw);
            const hx=hero.x-x,hz=hero.z-z;
            if(hypot(hx+nx*clearance,hz+nz*clearance)>limit) {
              // Slide round the walker at the edge of the swimmable disk.
              const h=unit(hx,hz),g=clamp((limit*limit-h*h-clearance*clearance)/(2*h*clearance),-1,1);
              const t=Math.sqrt(1-g*g)*(nx*hz-nz*hx>0?1:-1);
              nx=(hx*g+hz*t)/h;nz=(hz*g-hx*t)/h;
            }
            b.x=hero.x+nx*clearance;b.z=hero.z+nz*clearance;
          }
        }
        const l=hypot(b.x-x,b.z-z);
        if(l>limit){b.x=x+(b.x-x)*limit/l;b.z=z+(b.z-z)*limit/l;}
      }
    }
    for(const b of flock){
      const u=b.x-b.px,v=b.z-b.pz,l=hypot(u,v);
      const motion=l/dt;
      const angle=motion<.017?0:turn(atan2(u,v),b.yaw);
      const spin=clamp(angle*6.98,-2.42,2.42);
      b.yaw+=dt*spin;
      b.speed+=(motion-b.speed)*(1-exp(-dt*6.55));
      b.travel+=l;
      b.tilt+=(-spin*.051-b.tilt)*(1-exp(-dt*5.5));
      const dip=clamp((sin(b.t*.754)-.87)/.128,0,1);
      b.nod=dip*dip*(3-2*dip)*(1-b.panic);
      b.neck=.217*sin(b.t*1.073)+spin*.091;
    }
  }
  function step(dt,hero){
    if(dt<=0)return;
    const ticks=Math.ceil(min(dt,.18)*60);
    if(!hero){
      watching=false;
      for(let i=0;i<ticks;i++)steer(dt/ticks,null,0,0);
      return;
    }
    const dx=hero.x-last.x,dz=hero.z-last.z;
    const approach=watching&&hypot(dx,dz)<8*dt;
    const vx=approach?dx/dt:0,vz=approach?dz/dt:0;
    last.y=hero.y;
    for(let i=1;i<=ticks;i++){
      last.x=hero.x-vx*dt*(1-i/ticks);
      last.z=hero.z-vz*dt*(1-i/ticks);
      steer(dt/ticks,last,vx,vz);
    }
    watching=true;
  }
  return {flock,x,z,water,limit,step};
}
