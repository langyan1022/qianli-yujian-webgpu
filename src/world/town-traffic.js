// Each street has one shared clock. Keep wagons and outriders in order even
// when the camera leaves the town and the local horse rigs go to sleep.
const lane = 1.48;
const bend = 2.14;
const gear = 2;
const arc = bend * Math.PI * .5 * gear;
const TAU = Math.PI * 2;
const wrap = (a,m) => a - m * Math.floor(a/m);
const ease = t => (t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t));

export function streetPoint(route, d) {
  const {pts,cum} = route;
  let lo=0, hi=cum.length-1;
  while(hi-lo>1) {
    const i=(hi+lo)>>>1;
    if(cum[i]<d) lo=i;
    else hi=i;
  }
  const a=pts[lo], b=pts[hi], len=Math.max(.0001,cum[hi]-cum[lo]);
  const dx=(b[0]-a[0])/len, dz=(b[1]-a[1])/len;
  return {x:a[0]+dx*(d-cum[lo]),z:a[1]+dz*(d-cum[lo]),dx,dz};
}

// Soften the tight polyline corners before offsetting either lane. The
// direction is the curve derivative: an axle cannot jump across a corner.
function streetCurve(path) {
  const steps=Math.ceil(path.totalLen);
  const stride=path.totalLen/steps;
  const points=[];
  for(let i=-1;i<=steps+1;i++) {
    let x=0,z=0;
    for(let j=-4;j<=4;j++){
      const p=streetPoint(path,i*stride+j);
      const weight=(5-Math.abs(j))/25;
      x+=weight*p.x;
      z+=weight*p.z;
    }
    points.push({x,z});
  }
  return {stride,points};
}

function alongStreet({stride,points},d){
  const s=d/stride,i=Math.min(Math.max(0,Math.floor(s)),points.length-4);
  const a=points[i],b=points[i+1],c=points[i+2],e=points[i+3],t=s-i;
  const bx=.5*(c.x-a.x),bz=.5*(c.z-a.z);
  const cx=.5*(e.x-b.x),cz=.5*(e.z-b.z);
  const px=3*(c.x-b.x)-2*bx-cx,pz=3*(c.z-b.z)-2*bz-cz;
  const qx=bx+cx-2*(c.x-b.x),qz=bz+cz-2*(c.z-b.z);
  const x=b.x+t*(bx+t*(px+t*qx)),z=b.z+t*(bz+t*(pz+t*qz));
  const dx=bx+t*(2*px+t*3*qx),dz=bz+t*(2*pz+t*3*qz);
  const len=Math.hypot(dx,dz)||1;
  return {x,z,dx:dx/len,dz:dz/len};
}

export function startTownTraffic(vehicles) {
  const streets=new Map();
  for (const item of vehicles) {
    const key=item.pts[0].join(',')+'/'+item.pts.at(-1).join(',');
    if(!streets.has(key)) streets.set(key,[]);
    streets.get(key).push(item);
  }
  const circuits=[];
  for(const items of streets.values()) {
    const path=items[0];
    const {totalLen,junction}=path;
    const a=Math.min(7.3,totalLen*.22), b=totalLen-a;
    const half=b-a+2*arc;
    const n=items.length;
    const pace=items.reduce((s,v)=>s+v.speed,0)/n;
    // Qingxi's two avenues meet below the drum tower. Opposing lanes
    // pass together, so the other street gets the full next half-beat.
    const beat=junction?.beat ?? 2*half/(n*pace);
    const origin=junction?.shift ?? path.phase/TAU;
    const bias=junction ? junction.at-totalLen*.5 : 0;
    const street={path:streetCurve(path),half,a,b,n,beat,origin,bias};
    circuits.push(street);
    const counts={rider:0,carriage:0};
    for(const item of items) counts[item.kind]++;
    const seq={rider:0,carriage:0};
    for(const v of items) v.slot=(seq[v.kind]+++.5)/counts[v.kind];
    items.sort((a,b)=>a.slot-b.slot);
    items.forEach((v,i)=>{
      v.street=street;
      v.slot=i;
      v.speed=v.cruiseSpeed=2*half/(n*beat);
    });
  }
  return circuits;
}

// A capsule around the axle path. Ease the speed towards both circular
// returns and give the draft horse extra room to turn on the outside.
function axle(v,u) {
  const {path,a,b,half,bias}=v.street;
  const side=u<half?1:-1;
  let s=side===1?u:2*half-u;
  const middle=Math.sin(Math.PI*s/half);
  s+=bias*middle*middle;
  const t=Math.min(s,half-s), dir=s<half*.5?1:-1;
  const cap=Math.max(0,arc-t)/(gear*bend);
  const r=Math.max(t-arc,0);
  const slow=r<7 ? r*.5*(1-r/7)**2 : 0;
  const d=(dir===1?a:b)+dir*(r-slow-bend*Math.sin(cap));
  const p=alongStreet(path,d);
  const sway=.09*Math.sin(d*.115+v.phase);
  const offset=side*(bend*Math.cos(cap)+(lane+sway-bend)*ease(r/12));
  return [p.x-p.dz*offset,p.z+p.dx*offset];
}

export function townAxle(v,elapsed) {
  const {beat,origin,half,n}=v.street;
  const f=wrap((elapsed-(v.roadDelay??0))/beat+origin+v.slot,n)/n;
  const u=f*2*half;
  // Small, bounded gaps vary on open stretches. Zero at the junction.
  const wave=Math.sin(TAU*2*f);
  const s=u+wave*wave*Math.min(half/n*.175,2.5)*Math.sin(v.phase+TAU*3*f);
  const [wx,wz]=axle(v,s);
  const [ax,az]=axle(v,wrap(s-.19,2*half));
  const [bx,bz]=axle(v,wrap(s+.19,2*half));
  const yaw=Math.atan2(bx-ax,bz-az);
  return {wx,wz,yaw};
}

export function townVehiclePose(v,elapsed) {
  const {wx,wz,yaw}=townAxle(v,elapsed);
  const wb=v.halfWheelbase;
  const dx=Math.sin(yaw)*wb, dz=Math.cos(yaw)*wb;
  const front=v.heightFn(wx+dx,wz+dz), back=v.heightFn(wx-dx,wz-dz);
  const wy=Math.max(v.heightFn(wx,wz), (front+back)*.5)+.025;
  const pitch=Math.max(-.36,Math.min(.36,-Math.atan2(front-back,2*wb)));
  return {wx,wy,wz,yaw,pitch};
}

// Lay a pair of footways on the same smoothed centreline as the wheels.
// End before the turning fans. Pedestrians take the outside on the return.
export function streetMargins(pts,guard) {
  const cum=[0];
  for(let i=1;i<pts.length;i++) {
    cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  }
  const totalLen=cum.at(-1);
  const path=streetCurve({pts,cum,totalLen});
  const inset=Math.min(16.1,totalLen*.19);
  const count=Math.ceil((totalLen-2*inset)/.68);
  return [-3.61,3.61].map(w=>{
    const chains=[];
    let chain=[];
    for(let i=0;i<=count;i++){
      const {x,z,dx,dz}=alongStreet(path,inset+(totalLen-2*inset)*i/count);
      const px=x-dz*w,pz=z+dx*w;
      // A narrow break at a shop stoop must not cause the generic route
      // cleaner to shift a whole section inwards under passing wheels.
      if(guard?.pointInObstacle(px,pz,.734,'walker')){
        if(chain.length>=2)chains.push(chain);
        chain=[];
      } else chain.push([px,pz]);
    }
    if(chain.length>=2)chains.push(chain);
    return chains;
  });
}
