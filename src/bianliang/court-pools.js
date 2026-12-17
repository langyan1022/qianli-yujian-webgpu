import * as T from 'three/webgpu';
import {joinery,signs,STONE} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {stoneBorder,outline} from './court-borders.js';
import {pools,inPool} from './court-pool-plan.js';

const pebble=new T.DodecahedronGeometry(1,0);
const {sin,cos,PI}=Math;

// Match the water shader's canal UVs. The colour darkens under the
// inward bevel; the centre has the full sky reflection and transmission.
function level(pool,wet){
  const {w,d,cut}=pool;
  const sheet=batch();
  const centre=sheet.at([0,0,0],1,0);
  let previous;
  for(const r of [1.617,.826,.384]){
    const ring=outline(w,d,cut,r,pool.circular).map(([x,z])=>sheet.at([x,0,z],1,wet?1-(r-.384)/1.233:0));
    for(let j=0;j<ring.length;j++){
      const k=(j+1)%ring.length;
      if(!previous)sheet.triangle(centre,ring[k],ring[j]);
      else{
        sheet.triangle(previous[j],previous[k],ring[j]);
        sheet.triangle(previous[k],ring[k],ring[j]);
      }
    }
    previous=ring;
  }
  return sheet.finish();
}

function rimCollision(m,{w,d,lip,y,cut,circular}){
  const t=.433,r=cut-t*.284;
  if(circular){
    const radius=(w-t)*.5,n=Math.ceil(2*PI*radius/.299);
    for(let i=0;i<n;i++){
      const a=i*2*PI/n;
      m.solid(radius*cos(a),0,radius*sin(a),t,lip-y,t,'pool');
    }
    return;
  }
  for(const f of signs){
    m.solid(0,0,f*(d-t)*.5,w-2*r,lip-y,t,'pool');
    m.solid(f*(w-t)*.5,0,0,t,lip-y,d-2*r,'pool');
    const steps=Math.ceil((r-t*.5)/.289);
    for(const g of signs)for(let i=0;i<steps;i++){
      const delta=(i+.5)*(r-t*.5)/steps;
      m.solid(f*(w*.5-r+delta),0,g*((d-t)*.5-delta),.491,lip-y,.491,'pool');
    }
  }
}

export function courtPools(kit,water,plans=pools){
  for(const pool of plans){
    const {x,z,w,d,cut,y,bed}=pool;
    const rng=createSeededRng(17128-820*z);
    kit.landmark(x,y,z,0,Math.hypot(w,d)*.5,pool.site?'yujin-pool':pool.estate?'garden-lotus-basin':'palace-lotus-basin',()=>{
      const m=joinery(true),floor=level(pool,false);
      stoneBorder(m,w,d,cut,rng,true,pool.circular);
      rimCollision(m,pool);
      floor.translate(0,bed-y,0);
      m.surface(floor,0x525443,false,1,STONE);
      floor.dispose();
      // Gravel is concentrated under the wall; keep the swimming lanes
      // clear and the bottom visible between drifting reflections.
      for(let i=0;i<176;i++){
        const a=rng()*PI*2,r=.978-.203*rng()**3;
        const u=cos(a)*w*.5*r,v=sin(a)*d*.5*r;
        if(!inPool(pool,x+u,z+v,-.124))continue;
        const s=.047+.173*rng()**2;
        m.part(pebble,i%2?0x706d57:0x4a4b41,u,bed-y-.009,v,s,.32*s,.709*s,.083,a,.062,STONE);
      }
      function bind(entry){
        const surface=new T.Mesh(level(pool,true),water);
        surface.name='court-pond-water';
        surface.position.y=pool.water-y;
        surface.renderOrder=1;
        surface.receiveShadow=true;
        entry.add(surface);
      }
      return {geometry:m.finish(),site:m.site,plan:pool,bind};
    });
  }
}
