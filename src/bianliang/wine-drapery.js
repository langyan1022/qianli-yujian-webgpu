import * as T from 'three/webgpu';
import {batch} from '../world/roof-carpentry.js';
import {PI,brass,ink,CLOTH,METAL,PAINT,signs} from '../world/landmark-joinery.js';

const {sin,cos,sqrt,round}=Math;
const wine=0x8b2721,wheat=0xc09755;
const bead=new T.SphereGeometry(1,6,4);
const nail=new T.CylinderGeometry(1,1,1,7);

// Cut velvet with a gathered return at each end. A separate hem follows
// the folds, including the downward bow between neighbouring knots.
function velvet(a,b,offset){
  const strip=batch(),cols=22,rows=7;
  strip.strip(rows,cols,(i,j)=>{
    const t=j/cols,x=t-.5,fall=sin(t*PI);
    const v=a+(b-a)*i/rows;
    const pinch=.224+.776*fall;
    const roll=(.069+.058*fall)*sin(v*10.22+fall*3.36);
    const y=-fall*(.476+.391*v)-.157*v+.03*sin(2*t*PI)*pinch;
    return [x,y,.185*fall+roll*pinch+offset];
  },true);
  return strip.finish();
}
const cloth=velvet(0,1,0),hem=velvet(.819,.914,.008);
export function swag(m,x,y,z,w,h,color=wine){
  m.part(cloth,color,x,y,z,w,h,h,0,0,0,CLOTH);
  m.part(hem,wheat,x,y,z,w,h,h,0,0,0,CLOTH);
  for(const k of signs){
    const u=x+k*w*.493;
    m.part(bead,color,u,y-.091*h,z,.117*h,.162*h,.147*h,0,0,0,CLOTH);
    m.part(nail,brass,u,y-.244*h,z,.059*h,.11*h,.063*h,0,0,0,METAL);
    m.box(color,u,y-.452*h,z,.081*h,.377*h,.058*h,CLOTH,0,0,-.071*k);
  }
}

export function beadFringe(m,x,y,z,w,h){
  const {box,part}=m,n=round(w/.112);
  box(ink,x,y,z,w+.202,.122,.119);
  box(brass,x,y-.051,z+.062,w+.182,.036,.031,METAL);
  for(let i=0;i<n;i++){
    const a=(i+.5)/n,u=x+(a-.5)*w;
    const len=h*(1-.389*sqrt(sin(a*PI)))+.039*sin(a*PI*10);
    box(wheat,u,y-len*.5,z,.012,len,.015);
    for(let j=0;j<3;j++){
      part(bead,j===1?0x568773:wheat,u,y-len+.056*j,z,.034,.039,.035,0,0,0,j===1?PAINT:METAL);
    }
    if(i%4===2)box(wine,u,y-len-.069,z,.023,.091,.027,CLOTH);
  }
}

// Woven pennants fixed along the entire pole edge. Front and back
// share a folded silhouette, including the swallowtail cut.
function pennantEdge(a,b){
  const g=batch(),n=12;
  g.strip(8,n,(i,j)=>{
    const u=j/n,v=a+(b-a)*i/8;
    const tail=u**4*(1-Math.abs(2*v-1));
    return [u-.241*tail,-v-.098*u+.077*sin(4.376*u+v)*u,.174*sin(7.94*u+.769*v)*u];
  },true);
  return g.finish();
}
const flag=pennantEdge(0,1),braid=pennantEdge(.886,.941);
export function streamer(m,x,y,z,w,h,color){
  m.part(flag,color,x,y,z,w,h,w,0,0,0,CLOTH);
  m.part(braid,0xe0bc73,x,y,z+.013,w,h,w,0,0,0,CLOTH);
}
