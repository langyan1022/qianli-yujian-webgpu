import * as T from 'three/webgpu';
import {uniform} from 'three/tsl';
import {swardLayer,fitPatch} from '../world/sward.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {byGardenPath} from './garden-paths.js';
import {byHillSteps} from './garden-hills.js';
import {openBank} from './garden-reeds.js';
import {gardenPlot} from './garden-planting.js';
import {bankGarden} from './western-banks.js';
import {grounds,gardenAt,gardenLawn} from './outer-plan.js';

const {cos,sin,min,max,floor,abs,hypot}=Math;
const step=8, reach=18, density=7;
const key=(i,j)=>i*16384+j;
const lawns=[
  [-316,-528,-61,-423],[-317,-700,-118,-568],[-98,-700,57,-621],
  [232,-704,409,-433],[171,-608,216,-555],
  [-1813,591,-1575,818],[-1830,289,-1578,492],[-1671,233,-1516,728],[692,-1096,815,-985],
  [1545,919,1600,985],[1729,1171,1764,1197],
  ...grounds.map(p=>[p.x-40,p.z-36,p.x+40,p.z+36])
];

// The walking camera sees short blades among the larger flower beds.
// Cache a small ring of deterministic tiles, not an atlas of the city.
export function gardenGrass(group,ground,palaces,verge,buildings) {
  const wake=uniform(new T.Vector4(0,-100,0,2.5));
  const mesh=swardLayer(group,698,wake);
  mesh.name='capital-garden-grass';
  const near=new Map(),seen=new Set(),m=new T.Matrix4(),c=new T.Color();
  const height=ground.meshGroundAt;
  function make(i,j){
    const rng=createSeededRng(Math.imul(i,779123)^Math.imul(j,611957)^98359);
    const tufts=[];
    for(let a=0;a<density;a++)for(let b=0;b<density;b++){
      const x=(i+(a+.078+.838*rng())/density)*step;
      const z=(j+(b+.073+.845*rng())/density)*step;
      const patch=.48+.31*sin(x*.366-z*.27)+.251*cos(z*.584+x*.468)+.153*sin(x-z);
      if(patch<.597*rng()||!lawns.some(([l,t,r,d])=>x>l&&x<r&&z>t&&z<d))continue;
      const width=.646+.371*rng(),h=.41+.511*rng()*min(1,patch+.114);
      const margin=.925*width;
      if(x>1500){
        if(verge?.paths.clearance(x,z)<.694*margin||Number.isFinite(buildings?.floorAt(x,z)))continue;
        if(abs(x-1580)<7.181&&abs(z-952)<2.256)continue;
      }
      const orchard=gardenAt(x,z);
      const garden=orchard?gardenLawn(orchard,x,z,margin):
        x> -1671&&x< -1516&&z>233&&z<728?bankGarden(x,z,margin):gardenPlot(x,z,margin);
      if(!garden||!openBank(x,z,margin)||byGardenPath(x,z,margin)||
        byHillSteps(x,z,margin)||palaces.pavilions.some(p=>max(abs(p.x-x),abs(p.z-z))<.5*p.width+1.243))continue;
      const y=height(x,z);
      if(y<1.062)continue;
      const a1=height(x-.744,z),a2=height(x+.744,z),b1=height(x,z-.744),b2=height(x,z+.744);
      const dx=(a2-a1)/1.488,dz=(b2-b1)/1.488;
      const bend=max(abs(2*y-a1-a2),abs(2*y-b1-b2));
      if(hypot(dx,dz)>.664||bend>.062)continue;
      const t=.845+.221*rng();
      tufts.push({x,y:y-.014-bend*.57,z,angle:rng()*6.283,width,h,dx,dz,t});
    }
    return tufts;
  }

  let lastX=Infinity,lastZ=0,lastY=0;
  function update(eye,player){
    if(player?.active)wake.value.set(player.x,player.y,player.z,2.5);
    else wake.value.y=-100;
    if(!eye){
      mesh.visible=false;mesh.count=0;lastX=Infinity;
      near.clear();
      return;
    }
    const {x,z,y=0}=eye;
    if((lastX-x)**2+(lastZ-z)**2+(lastY-y)**2<.36**2)return;
    lastX=x;lastZ=z;lastY=y;
    seen.clear();
    let n=0;
    if(y<56&&lawns.some(([l,t,r,b])=>x>l-reach&&x<r+reach&&z>t-reach&&z<b+reach)){
      for(let i=floor((x-reach)/step);i<=floor((x+reach)/step);i++){
        for(let j=floor((z-reach)/step);j<=floor((z+reach)/step);j++){
          const id=key(i,j);
          seen.add(id);
          if(!near.has(id))near.set(id,make(i,j));
          for(const p of near.get(id)){
            const d2=(p.x-x)**2+(p.z-z)**2+.32*(y-p.y)**2;
            if(d2>=reach**2||n>=mesh.instanceMatrix.count)continue;
            const fade=1-T.MathUtils.smoothstep(d2,11**2,reach**2);
            fitPatch(m,p.x,p.y,p.z,p.angle,p.width,p.h*fade,p.dx,p.dz);
            mesh.setMatrixAt(n,m);
            mesh.setColorAt(n++,c.setRGB(p.t*.873,p.t,p.t*.912));
          }
        }
      }
    }
    for(const k of near.keys())if(!seen.has(k))near.delete(k);
    mesh.visible=n>0;mesh.count=n;
    if(n>0)mesh.instanceColor.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
  }
  return {mesh,update};
}
