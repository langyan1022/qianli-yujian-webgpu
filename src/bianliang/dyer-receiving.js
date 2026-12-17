import * as T from 'three/webgpu';
import {gum,ink,cedar,oak,brass,signs,half,CLOTH,METAL} from '../world/landmark-joinery.js';
import {hang} from './music-gate.js';
import {dyeJar} from './dye-tools.js';
import {roll} from './dye-store.js';
import {courtBed} from './courtyard-bed.js';
import {dyeCourt as g,atDyer} from './dye-plan.js';
import {feastSetting} from './wine-tables.js';
import {workshop} from './workshop.js';

const drum=new T.CylinderGeometry(1,1,1,16);
export const breaks=signs.map(s=>({u:12.137*s,v:22.322}));

// A standing rack at the end of each loaded run. A second, lower
// trestle holds goods ready to go out to the road.
function awning(m,cloth){
  const {box,strut}=m;
  const fabric=cloth?0x364e52:0x854230;
  for(const s of signs){
    for(const a of signs){
      const h=2.914-a*.214;
      m.post(s*1.974,a*1.161,0,h,.087,cedar);
      strut([s*1.974,h-.381,a*1.161],[s*1.533,h-.021,a*1.161],.062,.076,oak);
    }
    strut([s*1.974,3.149,-1.306],[s*1.974,2.651,1.546],.114,.118,ink);
    box(gum,0,2.873-.213*s,s*1.153,4.367,.136,.127);
  }
  box(fabric,0,2.952,.081,4.784,.061,3.237,CLOTH,.173);
  for(let k=-4;k<=4;k++){
    const x=k*.523;
    box(fabric,x,2.493,1.662,.51,.398,.036,CLOTH);
    if(m.near)box(0xd7b475,x,2.368,1.684,.502,.038,.018,CLOTH);
  }
  m.solid(0,2.313,1.65,4.722,.451,.066,'awning-border');
  m.solid(0,2.779,.125,4.742,.341,3.172,'awning');
  if(!m.near)return;
  for(const s of signs){
    hang(m,s*1.608,2.614,1.171,.144,.217);
    box(0x664229,s*1.511,2.902,.121,.044,.069,3.211,0,.173);
  }
}

function casework(m,cloth){
  const {box}=m;
  awning(m,cloth);
  for(const s of signs){
    const x=s*.888;
    box(cedar,x,.399,0,1.623,.764,1.384);
    box(oak,x,.843,0,1.712,.121,1.46);
    m.solid(x,0,0,1.679,1.633,1.413,'delivery-chest');
    if(!m.near)continue;
    for(const a of signs){
      box(ink,x,.362,a*.692,1.491,.626,.037);
      for(let j=-2;j<=2;j++){
        box(oak,x+j*.274,.398,a*.713,.262,.476,.026);
      }
      box(gum,x,.175,a*.741,1.603,.067,.071);
      for(const b of signs)box(ink,x+.614*b,.454,a*.742,.071,.816,.032);
      box(brass,x,.627,a*.744,.081,.214,.034,METAL);
    }
    for(let j=-1;j<=1;j++){
      if(cloth){
        roll(m,x+j*.446,1.085,0,.181,1.268,j+2+(s>0?1:0));
        if(j<1)roll(m,x+(j+.5)*.446,1.373,0,.179,1.268,3-j);
      }else{
        for(const a of signs)dyeJar(m,x+j*.497,.354*a,j+1+(s>0?2:0),.788,.903);
      }
    }
  }
}

function ready(m,cloth){
  const {box}=m;
  m.solid(0,0,0,1.147,1.033,2.661,'departure-stock');
  for(const s of signs)for(const a of signs){
    box(gum,s*.406,.257,a*1.104,.089,.511,.094);
  }
  box(oak,0,.473,0,1.194,.103,2.721);
  for(let k=-2;k<=2;k++){
    if(cloth){
      if(m.near)m.part(drum,brass,.49,.446,k*.47,.039,.181,.039,0,0,half,METAL);
      for(const s of signs){
        box([0x38505c,0xb46e45,0xdcb46a,0x853625,0x3d7469][k+2],0,.713+s*.092,k*.483,.88,.183,.455,CLOTH);
        box(0xb99355,0,.715+s*.092,k*.483,.892,.187,.031,CLOTH);
      }
    }else for(const s of signs)dyeJar(m,.314*s,k*.517,k+2,.696,.525);
  }
}

export function receivingCourt(ctx){
  const kit=ctx.palaces;
  for(const [i,s] of signs.entries()){
    const east=s===1;
    workshop(kit,'dyer-warehouse',atDyer(s*25.676,18.816),-s*half,m=>casework(m,east),54);
    workshop(kit,'dyer-receiving',atDyer(s*8.172,18.655),0,m=>ready(m,east),48);
    const {u,v}=breaks[i];
    workshop(kit,'dyer-tea',atDyer(u,v),half,m=>{
      feastSetting(m,east?1:2);
      m.solid(0,0,0,1.735,.843,1.206,'workers-tea');
      for(const a of signs)m.solid(0,0,a*.927,.614,1.291,.617,'workers-chair');
    },51);
    const bed=(x,z,w,d,kind,size)=>courtBed(ctx,g.x+s*x,g.y,g.z+z,w,d,kind,5516+i*43+Math.round(x*10),size);
    bed(17.623,22.348,5.141,2.854,east?'apricot':'ginkgo',1.394);
    bed(22.514,-19.621,5.691,5.689,east?'bamboo':'broadleaf',1.582);
    bed(23.292,22.789,3.572,1.798,'flowers',.887);
  }
}
