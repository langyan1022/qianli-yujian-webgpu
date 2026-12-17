import * as T from 'three/webgpu';
import {PI,STONE,PAINT,METAL} from '../world/landmark-joinery.js';
import {batch,rib,TILE_PITCH,TILE_RUN} from '../world/roof-carpentry.js';
import {tilePoint} from './pagoda-profile.js';

const {hypot,round}=Math;

// Use one set of tile courses per floor, duplicated by the panel frames.
// The leading edge and the undersides follow the same upturned arrises.
export function tiledCourse(level){
  const tiles=batch(),soffit=batch(),edge=batch(),lip=batch();
  const {radius,reach,innerRadius,pitch,last,unit}=level;
  const n=last?9:6,w=12;
  const len=hypot(radius+reach-innerRadius,pitch);
  tiles.strip(n,w,(i,j)=>{
    const [x,y,z]=tilePoint(level,i/n,j*2/w-1);
    return [x,y,z,x/(TILE_PITCH*48),len*i/(n*16*TILE_RUN)];
  },true);
  const hip=Array.from({length:n+1},(_,i)=>tilePoint(level,i/n,1));
  rib(tiles,hip,.122*unit+.044,.148*unit+.076);
  soffit.strip(4,w,(i,j)=>{
    const [x,y,z]=tilePoint(level,i/4,j*2/w-1);
    return [x,y-.171*unit-.113,z-.027];
  });
  const edgeH=.188*unit+.117;
  for(const [b,top,low,out] of [[edge,-.017,edgeH,.006],[lip,.029,.051,.041]]){
    // Vertical fascia with a return underneath and a raised drip course.
    b.strip(3,w,(i,j)=>{
      const [x,y,z]=tilePoint(level,1,j*2/w-1);
      return [x,y-(i<2?low:top),z+(i===0||i===3?-.09:out)];
    });
  }
  return {tiles:tiles.finish(),soffit:soffit.finish(),edge:edge.finish(),lip:lip.finish()};
}

export function fixCourse(m,detail,p,level,angle,course){
  const {y,eave,unit,halfWidth:w,radius:r,reach}=level;
  const h=level.bracketH;
  const count=Math.max(2,round(2*w/(h*1.61)));
  detail.face(0,y+eave,0,angle);
  for(let k=0;k<count;k++){
    detail.add('brickBracket',w*(2*k/count-1),-h-.176*unit,r+.021,h,h,reach*.803);
  }
  m.frame(0,y+eave,0,angle);
  m.box(p.beam,0,-h-.181*unit,r,2*w+.139*unit,.258*unit,.369*unit,STONE);
  m.box(p.arch,0,-h-.34*unit,r,2*w+.211*unit,.081*unit,.465*unit,STONE);
  m.box(p.glaze,0,-.279*unit,r+.527*reach,2*w*(1+.543*reach/r),.292*unit,.299*reach,STONE);
  m.surface(course.tiles,p.tile,true);
  m.surface(course.soffit,p.beam,false,.788,PAINT);
  m.surface(course.edge,p.post,false,1,STONE);
  m.surface(course.lip,p.glaze,false,1,PAINT);
  const [x,tip,z]=tilePoint(level,1,1);
  detail.add('windBell',x*.984,tip-.194*unit-.056,z*.984,.437+.564*unit);
}

const crown=new T.LatheGeometry([
  [1.887,-.228],[1.912,0],[1.758,.113],[1.705,.254],[1.267,.506],
  [1.286,.631],[.923,.686],[.874,.914],[.526,1.239],[.66,1.393],
  [.414,1.494],[.204,1.514],[.114,5.314],[.429,5.617],[.426,5.823],
  [.194,6.082],[.294,6.298],[.284,6.526],[.136,6.752],[0,7.19],
].map(([x,y])=>new T.Vector2(x,y)),20);
const disc=new T.LatheGeometry([[.154,-.092],[.492,-.113],[.873,-.047],
  [1,-.083],[1,.022],[.465,.133],[0,.128]].map(([x,y])=>new T.Vector2(x,y)),18);
const head=new T.SphereGeometry(1,16,8);
export function finial(m,p,y){
  const h=p.spire/7.19;
  m.frame(0,y,0);
  m.part(crown,p.bronze,0,0,0,h,h,h,0,0,0,METAL);
  for(let i=0;i<9;i++){
    const r=h*(1.353-.106*i);
    m.part(disc,i%2?p.bronze:0xb29352,0,h*(1.818+.41*i),0,r,h,r,0,0,0,METAL);
  }
  m.part(head,0xbc9145,0,h*5.728,0,h*.501,h*.454,h*.501,0,0,0,METAL);
}
