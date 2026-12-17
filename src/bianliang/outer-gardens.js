import {joinery,PAVING,STONE} from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {courtPools} from './court-pools.js';
import {courtBed} from './courtyard-bed.js';
import {gardenEnclosure,gardenHall} from './outer-frame.js';
import {sideHouses} from './outer-wings.js';
import {grounds,yard,gardenPoint,yujinPools} from './outer-plan.js';
import {vergeCrops} from './verge-crops.js';
import {wornAprons} from './verge-earth.js';

const {round}=Math;

function stonePaths(kit,p){
  const top=yard.path;
  const entry=kit.landmark(p.x,yard.y,p.z,p.yaw,49,p.id+'-stone-walks',()=>{
    const m=joinery(true),{box}=m;
    for(const [u,v,w,d] of p.walk){
      const forward=d>w;
      const length=forward?d:w,width=forward?w:d;
      const n=round(length/1.167),pitch=length/n;
      box(0x665e51,u,top-.117,v,w-.016,.196,d-.017,STONE);
      const rim=width>4?.238:.156;
      const stone=(tone,x,z,a,b,h)=>
        box(tone,forward?u+x:u+z,top-.062+h,forward?v+z:v+x,forward?a:b,.124,forward?b:a,PAVING);
      const span=width-2*rim-.021;
      stone(0x9c9583,0,0,span,length-.012,0);
      for(const s of [-1,1])for(let i=0;i<n;i++){
        const tint=[0x777366,0x797564,0x837967,0x817768][(i+p.seed)%4];
        stone(tint,s*(width-rim)/2,(i+.5-n*.5)*pitch,rim,pitch-.012,.008);
      }
    }
    return {geometry:m.finish(),site:m.site};
  });
  for(const [x,z,width,depth] of p.walk){
    registerWalkablePlatform(entry,{x,z,width,depth,topY:top,baseY:-.142,exact:true});
  }
}

export function buildOuterGardens(ctx,reserve){
  const {palaces:kit,groundChecks,settlementLight}=ctx;
  const farms=[];
  for(const p of grounds){
    reserve(p.x,p.z,37.5,36);
    wornAprons(ctx,[{...gardenPoint(p,0,yard.axis),w:38.34,d:22.026},
      {...gardenPoint(p,0,yard.gate),w:23.414,d:13.174}]);
    stonePaths(kit,p);
    gardenEnclosure(kit,p);
    gardenHall(kit,p,settlementLight);
    sideHouses(ctx,p);
    for(const [i,[u,v,w,d,kind,k]] of p.beds.entries()){
      const {x,z}=gardenPoint(p,u,v);
      courtBed(ctx,x,yard.y+.015,z,w,d,kind,p.seed*573+i*461,k);
    }
    if(p.fields.length){
      const plots=p.fields.map(([u,v,w,d,kind])=>{
        const {x,z}=gardenPoint(p,u,v);
        return [kind,x-w/2,x+w/2,z-d/2,z+d/2];
      });
      farms.push(vergeCrops(ctx,plots,p.id));
    }
    groundChecks.push({name:'suburb-garden-'+p.seed,...gardenPoint(p,0,yard.axis),baseY:yard.y-.163});
  }
  courtPools(kit,ctx.ditchWaterMat,yujinPools);
  kit.outer={grounds,farms,
    cropFloorAt(x,z){
      if(z<1694&&z>-1716)return;
      for(const f of farms){
        const y=f.at(x,z);
        if(y!==undefined)return y;
      }
    },
  };
}
