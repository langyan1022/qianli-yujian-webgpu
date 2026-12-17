import {createSeededRng} from './bianliang-static-merge.js';
import {gardenPlot} from './garden-planting.js';
import {openBank} from './garden-reeds.js';
import {byGardenPath} from './garden-paths.js';
import {byHillSteps} from './garden-hills.js';
import {shoreDistance} from './lake-shores.js';

const {hypot,min,max,abs,sin,cos,ceil}=Math, tau=Math.PI*2;
// The areas between pavilions, never the parade ground or the centre
// of an island. Keep the family together but give each animal its own run.
const groves=[
  [-310,-519,-246,-428,6],[-149,-524,-74,-421,5],
  [-314,-694,-265,-576,4],[-187,-698,-121,-574,4],
  [-101,-706,65,-619,8],[236,-699,405,-601,6],
  [284,-608,413,-435,9],[244,-519,394,-433,5],
  [-1792,589,-1587,667,4],[-1814,737,-1588,818,5]
];

// The walkers stand on raised roads, but both buffalo LODs plant their
// hooves on the terrain mesh. Validate that mesh, including shoulders and
// bends, before accepting a loop. Shift or shorten it as a unit so the
// animated, distant and interactive representations never need to diverge.
export function grazingLoop(cx,cz,rx,rz,groundAt,waterGuard,solidGrounder,surfaceYAt){
  const height=groundAt.meshGroundAt;
  function open(x,z){
    const y=height(x,z);
    if(y<.66||waterGuard.isOnForbiddenWater(x,z,1.242))return false;
    if(solidGrounder&&(solidGrounder.findSlabSwallowingFeet(x,y,z)||
      solidGrounder.hitsSolidWall(x,y,z,1.228)||solidGrounder.hitsColliderAtChest(x,y,z,1.214)))return false;
    if(surfaceYAt(x,z)-y>.151)return false;
    const l=height(x-.829,z),r=height(x+.829,z),f=height(x,z-.829),b=height(x,z+.829);
    return hypot(l-r,f-b)<.445&&max(abs(l+r-2*y),abs(f+b-2*y))<.098;
  }
  for(let i=0;i<=84;i++){
    const a=i*2.39996,d=6.21*Math.sqrt(i);
    const x=cx+cos(a)*d,z=cz+sin(a)*d;
    const scale=i===0?1:i<12?.817:.538;
    const w=rx*scale,h=rz*scale;
    if(!open(x,z))continue;
    const n=ceil(tau*max(w,h)/.281);
    let clear=true;
    for(let j=0;j<n;j++){
      const angle=tau*j/n;
      if(!open(x+w*cos(angle),z+h*sin(angle))){clear=false;break;}
    }
    if(clear)return {cx:x,cz:z,rx:w,rz:h};
  }
  return null;
}

export function gardenWildlife({groundAt,waterGuard,solidGrounder,planting,previewMode}){
  const rng=createSeededRng(757301),height=groundAt.meshGroundAt;
  const deer=[],pheasant=[],monkey=[],occupied=[];
  function free(x,z,r){
    if(!gardenPlot(x,z,r)||!openBank(x,z,r)||byHillSteps(x,z,r+.36)||byGardenPath(x,z,r+.26))return false;
    if(shoreDistance(x,z)<r+2.86||planting?.underCover(x,z,r))return false;
    const y=height(x,z);
    if(y<1.94||waterGuard.isOnForbiddenWater(x,z,r))return false;
    if(solidGrounder&&(solidGrounder.findSlabSwallowingFeet(x,y,z)||
      solidGrounder.hitsSolidWall(x,y,z,r)||solidGrounder.hitsColliderAtChest(x,y,z,r)))return false;
    // Front, rear and lateral footing. The slope test is against mesh
    // triangles, not the untriangulated height field above a shoulder.
    const d=min(.916,r),l=height(x-d,z),b=height(x+d,z);
    const f=height(x,z+d),a=height(x,z-d);
    return hypot(l-b,f-a)<.51*d && max(abs(2*y-l-b),abs(2*y-f-a))<.064*d;
  }
  function place(zone,r,run,near){
    const [x0,z0,x1,z1]=zone;
    let waiting;
    for(let k=0;k<94;k++){
      let x,z;
      if(near&&k<37){
        const a=rng()*tau,d=2.3+10.6*rng();
        x=near.x+d*cos(a);z=near.z+d*sin(a);
        if(x<x0||x>x1||z<z0||z>z1)continue;
      }else{
        x=x0+rng()*(x1-x0);z=z0+rng()*(z1-z0);
      }
      if(!free(x,z,r)||occupied.some(t=>hypot(x-t.x,z-t.z)<r+t.r))continue;
      waiting??={x,z,y:height(x,z),yaw:rng()*tau};
      if(!run)break;
      const rx=(k<42?1:.684)*(1.82+rng()*1.871)*run;
      const rz=rx*(.684+.281*rng());
      if(occupied.some(t=>hypot(x-t.x,z-t.z)<r+rx+t.r))continue;
      // Sample the full swept disk. A little extra padding closes the
      // gaps between adjacent stations, at most 32 cm apart.
      const n=ceil(tau*rx/.32);
      let clear=true;
      for(let j=0;j<n;j++){
        const a=tau*j/n;
        if(!free(x+rx*cos(a),z+rz*sin(a),r+.166)){clear=false;break;}
      }
      if(clear){
        occupied.push({x,z,r:r+rx});
        return {cx:x,cz:z,rx,rz};
      }
    }
    if(waiting)occupied.push({x:waiting.x,z:waiting.z,r});
    return waiting;
  }
  for(const zone of groves){
    let family;
    const n=previewMode?ceil(.5*zone[4]):zone[4];
    for(let i=0;i<n;i++){
      const stag=i%4===0,calf=i%4===2;
      const scale=(stag?.965:calf?.672:.869)+rng()*.069;
      const site=place(zone,scale*1.123,i%4===3?0:1,family);
      if(!site)continue;
      if(stag)family={x:site.cx??site.x,z:site.cz??site.z};
      deer.push({...site,mode:site.rx?'orbit':'static',motion:'browse',scale,stag,
        browse:true,forage:true,phase:rng()*tau,speed:.583+.251*rng(),
        rate:5.01,gaitAmp:.152,nodAmp:.042});
    }
  }
  for(const [entries,n,pad] of [[pheasant,48,.926],[monkey,24,.683]]){
    const bird=entries===pheasant;
    for(let i=0;i<(previewMode?n*.5:n);i++){
      const site=place(groves[bird?i%8:5+i%3],pad,bird?.603:.429);
      if(!site)continue;
      const hen=bird&&(i%5===1||i%5===3);
      entries.push({...site,motion:'browse',mode:site.rx?'orbit':'static',forage:true,
        hen,peck:bird,scale:bird?(hen?.857:1.014):1.255,phase:rng()*tau,speed:bird?.47:.63,
        rate:bird?6.47:4.533,gaitAmp:bird?.071:.095,nodAmp:bird?.057:.081});
    }
  }
  return {deer,pheasant,monkey};
}
