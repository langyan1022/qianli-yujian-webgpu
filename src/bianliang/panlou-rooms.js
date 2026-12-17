import * as T from 'three/webgpu';
import {joinery,ink,brass,signs,METAL,PAINT,CLOTH} from '../world/landmark-joinery.js';
import {hall as g,place,suites} from './panlou-plan.js';
import {desk,shelf,footed,scroll,lamp} from './court-cabinetry.js';
import {manuscripts,paperTop} from './manuscript.js';
import {teapoy} from './music-seats.js';
import {jewellery} from './panlou-jewellery.js';
import {riverPaintings} from './river-paintings.js';

const silk=[0x7c7952,0x895040,0x36565b,0x967244,0x8a6039];

// Short raised ledges away from the centre line carry the bundled
// volumes, ink cases and scrolls. Keep the floor below the feet clear.
function stacks(m,x,y,z,seed){
  const {box}=m;
  for(let k=0;k<6;k++){
    const u=x+.064*Math.sin(k*1.622);
    box(0xb49b69,u,y+.026+k*.062,z,.404,.049,.352,CLOTH);
    box(silk[(seed+k)%5],u,y+.047+k*.062,z,.413,.021,.365,CLOTH);
    box(0xddc291,u-.137,y+.062+k*.062,z,.049,.013,.241,CLOTH);
    box(ink,u+.167,y+.032+k*.062,z,.014,.058,.364);
  }
}

function stock(m,u,height,v,i,porcelain){
  const {box}=m;
  shelf(m,u,height,v,3.673,i,porcelain);
  if(porcelain)return;
  const y=height+2.927;
  stacks(m,u-.943,y,v,6);
  for(const x of [.247,.416,.589,1.267]){
    scroll(m,u+x,y+.061,v,.565);
    box(brass,u+x,y+.063,v+.282,.084,.074,.023,METAL);
  }
}

function room(site,paint,text){
  const m=joinery(true),plan=suites[site.id];
  const {box}=m,{low,high}=g;
  const hang=paint(m,site);
  const [x,z]=plan.desk;
  desk(m,x,low,z,4,'ink');
  if(plan.counter)jewellery(m,plan.counter[0],low,plan.counter[1]);
  for(const s of signs){
    const clear=site.id==='tune'&&s>0||site.id==='peach'&&s<0;
    if(!clear)stock(m,s*8.194,low,-4.647,s>0?9:3,site.id!=='pan'||s<0);
    if(site.id==='pan'||site.id==='tune'){
      const u=s*4.136;
      footed(m,u,-4.688,low,2.805,.714,1.154);
      stacks(m,u+.611*s,low+1.163,-4.673,13);
      for(const a of signs)scroll(m,u-s*.81+a*.172,low+1.242,-4.694,.464);
    }
    for(const floor of [low,high]){
      const top=floor===high,u=s*(top?9.621:10.632);
      lamp(m,u,floor,top?3.651:-3.38);
      if(top||s<0)lamp(m,u,floor,top?-3.454:3.782);
    }
  }
  if(plan.patron){
    footed(m,-5.17,-3.907,high,3.156,.636,.914);
    for(let i=0;i<5;i++)scroll(m,-5.31+.231*i,high+.989,-3.907,.527);
    stacks(m,-6.019,high+.922,-3.905,5);
  }
  // Inlaid runners terminate at the actual open doors. No extra
  // walkable layer: this is the textile over the wood and stone.
  for(const floor of [low,high]){
    const top=floor===high,d=top?8.729:10.113;
    box(site.cloth,0,floor+.009,0,2.881,.016,d,CLOTH);
    for(const s of signs){
      for(const idx of [0,1])box(idx?site.trim:0xc89a51,s*(1.282+.076*idx),floor+.017,0,idx?.095:.024,.008,d-.042,CLOTH);
      for(let i=-5;i<=5;i++)box(0xc39759,1.17*s,floor+.019,i*d/12,.095,.008,.095,PAINT,0,Math.PI*.25);
    }
  }
  return {geometry:m.finish(),site:m.site,bind(root){
    hang(root);
    text(root,[new T.Matrix4().makeTranslation(x,g.low+paperTop+.003,z)],site.id);
  }};
}

export function furnishedRooms(light){
  const paint=riverPaintings(light),text=manuscripts(light);
  return (kit,site)=>{
    const at=place(site,0,g.axis);
    kit.landmark(at.x,g.base,at.z,site.yaw,14,'panlou-furniture',()=>room(site,paint,text));
    const suite=suites[site.id];
    for(const [marks,level] of [[suite.tea,g.low],[suite.upper,g.high]]){
      for(const [j,[u,v]] of marks.entries()){
        const {x,z}=place(site,u,v+g.axis);
        kit.landmark(x,g.base+level,z,site.yaw,2.667,'panlou-tea',()=>teapoy(17*j+5));
      }
    }
  };
}
