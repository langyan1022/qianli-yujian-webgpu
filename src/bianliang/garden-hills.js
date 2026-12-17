// The pavilion plinth, paths, high-resolution terrain and planting all
// share the same mountain profile. Stations are the centres of flat
// landings in plan, followed by the rise above the local garden floor.
const {min,max,hypot,sin,cos,abs,atan2,ceil}=Math;
const clamp=t=>min(1,max(0,t));
function fade(a,b,x){
  const t=clamp((x-a)/(b-a));
  return t*t*(3-2*t);
}
export const peakApron=2.631,peakLip=.093;
const schemes=[
  ['wansui',360,-650,3.1,34,13.5,57,54,[
    [302,-638,0],[327,-638,7.703],[327,-616,13.561],[347,-616,20.157],
    [347,-631,25.159],[360,-631,29.501],
  ]],
  ['shou',360,-508,3.1,22,12,54,51,[
    [304,-521.96,0],[325,-521.96,5.269],[325,-489,11.538],[360,-489,18.355],
  ]],
  ['west',196,-576,3.1,12,9.8,32,34,[
    [171,-581,0],[182,-581,3.381],[182,-560,7.165],[196,-560,9.426],
  ]],
  ['yanfu',-18,-666,3,14.5,10.2,78,43,[
    [-76,-622,0],[-76,-642,2.008],[-41,-642,6.713],[-41,-653,9.645],
    [-18,-653,12.872],
  ]],
];

export const gardenHills=schemes.map(([name,x,z,y,height,size,rx,rz,path],seed)=>{
  const pad=(size+peakApron)*.5,half=1.881;
  const stops=path.map(([u,v,h])=>({x:u,z:v,y:y+h+.033}));
  stops.push({x,z:z+pad,y:y+height+peakLip});
  const flights=[];
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i],len=hypot(b.x-a.x,b.z-a.z);
    const ux=(b.x-a.x)/len,uz=(b.z-a.z)/len;
    const entry=i===1?0:half,exit=i===stops.length-1?0:half;
    const u=a.x+ux*entry,v=a.z+uz*entry,run=len-entry-exit,rise=b.y-a.y;
    const steps=ceil(rise/.157);
    flights.push({a,b,u,v,ux,uz,entry,exit,len,run,rise,steps,
      tread:run/(steps+1),riser:rise/steps,turn:atan2(ux,uz)});
  }
  return {name,seed,x,z,y,height,size,rx,rz,pad,half,stops,flights};
});

export function onHill(x,z,r=0){
  if(z> -422+r||z< -727-r||x< -115-r||x>425+r)return false;
  for(const h of gardenHills){
    if(abs(x-h.x)<h.rx+6+r&&abs(z-h.z)<h.rz+6+r)return true;
  }
  return false;
}

export function byHillSteps(x,z,clearance){
  if(!onHill(x,z,clearance))return false;
  for(const h of gardenHills){
    if(max(abs(x-h.x),abs(z-h.z))<h.pad+clearance+.6)return true;
    for(const {a,ux,uz,len} of h.flights){
      const dx=x-a.x,dz=z-a.z;
      const t=dx*ux+dz*uz;
      if(t>=-clearance-h.half&&t<=len+h.half+clearance&&
         abs(dx*uz-dz*ux)<h.half+clearance)return true;
    }
  }
  return false;
}

function outcrop(h,dx,dz){
  const {seed,rx,rz,pad}=h;
  const a=dx/rx,b=dz/rz,t=atan2(b,a);
  const dist=hypot(a,b);
  // Broad buttresses with ledges between them. The upper rim supports
  // all four corners of the pavilion, even on the narrow western ridge.
  const saddle=.109*cos(3*t+.71*seed)+.088*sin(5*t-1.29*seed)+.044*cos(9*t+1);
  const radius=dist/(.956+saddle*fade(.134,.65,dist));
  const top=(pad+.966)/min(rx,rz);
  const u=clamp((radius-top)/(1-top));
  const flat=1-fade(pad-.25,pad+2.67,max(abs(dx),abs(dz)));
  const shoulder=.39*(1-u)+.61*(1-fade(0,.938,u));
  const stratum=cos(.178*dx-.157*dz+.282*seed)*.067+
    sin(.295*dx+.106*dz+seed)*.076+.027*sin(.679*dx-.412*dz);
  const terraces=.036*sin(shoulder*31+stratum*9);
  const slope=clamp(shoulder+(stratum+terraces)*sin(PI*u));
  return max(slope,flat);
}
const PI=Math.PI;

export function mountainRise(x,z){
  let rise=0;
  for(const h of gardenHills){
    const dx=x-h.x,dz=z-h.z;
    if(abs(dx)>h.rx+6||abs(dz)>h.rz+6)continue;
    let surface=outcrop(h,dx,dz)*h.height;
    if(h.name==='west')surface*=fade(170,184,x);
    // Cut or bank the route through the saddle. The apron is wider than
    // the stonework so a triangle under the outer rail cannot poke through.
    let nearest=Infinity,target=0;
    for(const {a,ux,uz,len,entry,run,rise} of h.flights){
      const q=x-a.x,r=z-a.z,t=min(len,max(0,q*ux+r*uz));
      const d=(q-ux*t)**2+(r-uz*t)**2;
      if(d>=nearest)continue;
      nearest=d;
      target=a.y-h.y+rise*clamp((t-entry)/run)-.326;
      if(!entry)target*=fade(1.53,3.8,t);
    }
    const d=Math.sqrt(nearest);
    const w=1-fade(3.056,8.375+min(7.1,.44*abs(target-surface)),d);
    surface+=w*(max(0,target)-surface);
    if(max(abs(dx),abs(dz))<h.pad-1)surface=h.height;
    // Fade the ridges before reaching a flat street, pond or adjacent
    // temple compound. This also prevents a seam at the terrain patch edge.
    const feather=min(fade(h.rx+6,h.rx-5,abs(dx)),fade(h.rz+6,h.rz-5,abs(dz)));
    rise=max(rise,surface*feather);
  }
  return rise;
}
