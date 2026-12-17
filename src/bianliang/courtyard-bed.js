import * as T from 'three/webgpu';
import {stoneBorder,humus,mound} from './court-borders.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {markTree} from './ward-garden.js';
import {joinery} from '../world/landmark-joinery.js';

const {PI,cos,sin}=Math;
const shades=[0xbebb95,0xbab786,0xbecb96,0xd7d4ba,0xc2c997];

// Beds determine all three contacts. Branches and roots, grasses and
// the feet of the stones sample the very same cap that fills the border.
export function courtBed(ctx,x,y,z,w,d,kind,seed,scale=1){
  const {staticGroup,palaces:kit}=ctx;
  const m=joinery(true),rng=createSeededRng(seed);
  const cut=Math.min(w*.238,d*.238,1.245);
  const h=mound(w,d,cut,seed);
  const set=kit.parcelPlants??={stones:[],grass:[],bamboo:[],shrub:[]};
  const hue=()=>shades[Math.floor(rng()*shades.length)];
  function pose(u,v,lift,s,height=s,spread=s){
    return new T.Matrix4().makeRotationY(rng()*2*PI).scale(new T.Vector3(s,height,spread))
      .setPosition(x+u,y+h(u,v)+lift,z+v);
  }
  stoneBorder(m,w,d,cut,rng);
  humus(m,w,d,cut,h,0x5a4932);
  const rock=kind==='rock',flower=kind==='flowers';
  if(rock){
    const tall=1.735*scale;
    const shape=new T.Matrix4().makeShear(0,0,seed%2?.136:-.154,.041,0,0);
    set.stones.push(['scholar',pose(0,0,tall*.487,.784*tall,tall,.917*tall).multiply(shape),0x746f65]);
    m.solid(0,.233,0,tall*.896,tall*1.432,tall*.821,'pierced-stone');
  }else if(!flower&&kind!=='bamboo'){
    markTree(staticGroup,x,y+h(0,0)-.141,z,scale,false,kind);
    m.solid(0,.207,0,.729,5.438,.729,'trunk');
  }
  for(let i=0;i<(rock?10:5);i++){
    const a=i*2*PI/(rock?10:5)+.201;
    const u=(w/2-.488)*.644*cos(a),v=(d/2-.489)*.669*sin(a);
    const size=.268+.316*rng();
    if(rock||i<3)set.stones.push(['ridge',pose(u,v,-.054,size,size*.778,size*.736),0x837966]);
    else if(!flower)set.shrub.push([pose(u,v,-.084,.714,.837,.761),hue()]);
    if(kind==='bamboo'||rock&&i===2){
      set.bamboo.push([pose(u,v,-.085,.742,.913+.232*rng(),.817),hue()]);
    }
  }
  for(let i=0;i<w*d*1.893;i++){
    const u=(rng()-.5)*(w-1.167),v=(rng()-.5)*(d-1.167),s=.68+.518*rng();
    if(rock&&u*u+v*v<1.083)continue;
    set.grass.push([pose(u,v,-.06,s,s*.893,s),hue()]);
  }
  const span=Math.hypot(w,d)*.5+.392;
  const entry=kit.landmark(x,y,z,0,span,'garden-bed-'+kind,()=>({geometry:m.finish(),site:m.site}));
  if(flower){
    for(let i=0;i<6;i++){
      const a=i*PI*.4;
      const u=i===5?0:.57*(w/2-.467)*cos(a),v=i===5?0:.57*(d/2-.467)*sin(a);
      kit.peonies(entry,u,h(u,v)-.054,v,6,seed+i*715,i===5?1.327:.975+.267*rng());
    }
  }
}

export function plantParcelBeds(data,stones,shrubs,grass,bamboo){
  if(!data)return;
  for(const [kind,pose,color] of data.stones)stones[kind].push([pose,color]);
  for(const [list,dst] of [[data.shrub,shrubs],[data.bamboo,bamboo],[data.grass,grass]]){
    for(const [pose,color] of list){dst[0].push(pose);dst[1].push(color);}
  }
}
