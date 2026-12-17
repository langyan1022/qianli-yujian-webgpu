import * as T from 'three/webgpu';
import {joinery,brass,signs,PI,half,ink,gum,PAINT,METAL,CLOTH} from '../world/landmark-joinery.js';
import {batch} from '../world/roof-carpentry.js';

const {cos,sin}=Math;
const wheel=new T.CylinderGeometry(1,1,1,24);
const ball=new T.SphereGeometry(1,10,6);
const nib=new T.ConeGeometry(1,1,9);
const red=0x832218,gilt=0xda9e39;

function silks(m,piece,tone){
  const g=piece.finish();
  m.surface(g,tone,false,1,CLOTH);
  g.dispose();
}

export function coveredTray(cinnabar=false){
  const m=joinery(true),{box,part}=m;
  const tone=cinnabar?red:0xc68b29;
  box(ink,0,0,0,.504,.038,.444);
  box(0x69180e,0,.021,0,.489,.022,.425,PAINT);
  for(const f of signs){
    box(gum,0,.039,f*.21,.507,.042,.031);
    box(brass,0,.057,f*.217,.507,.01,.02,METAL);
    box(gum,f*.239,.042,0,.031,.047,.406);
    part(wheel,0x502218,f*.302,.033,0,.019,.142,.019,0,0,half);
    part(wheel,brass,f*.368,.033,0,.025,.021,.025,0,0,half,METAL);
  }
  for(let k=0;k<3;k++){
    part(wheel,red,0,.093+.068*k,0,.18,.064,.18,0,0,0,PAINT);
    part(wheel,brass,0,.119+.068*k,0,.184,.012,.184,0,0,0,METAL);
  }
  // A cloth cap with soft radial folds, a contrasting hem and stitched
  // scallops under the finial. The kerchief hangs on the bearer's left.
  const cover=batch(),edge=batch(),stitch=batch();
  const fold=(a,t,off=0)=>{
    const radius=.013+.18*(1-(1-t)**4)+(.013+.011*sin(9*a)+.007*cos(4*a))*t*t+off;
    return [radius*sin(a),.35-.261*t+.019*sin(7*a)*t**4,radius*cos(a)];
  };
  cover.strip(10,48,(i,j)=>fold(j*PI/24,i/10),true);
  edge.strip(1,48,(i,j)=>fold(j*PI/24,1-.069*i,.0026));
  stitch.strip(1,72,(i,j)=>fold(j*PI/36,.438+.128*cos(j*PI/6)+i*.032,.0027),true);
  silks(m,cover,tone);
  silks(m,edge,cinnabar?brass:red);
  silks(m,stitch,cinnabar?gilt:0xf2c971);
  part(wheel,brass,0,.352,0,.039,.044,.039,0,0,0,METAL);
  part(ball,0x722117,0,.393,0,.036,.039,.036);
  const silk=batch(),hem=batch();
  const kerchief=(a,t)=>[.319+.061*sin(t*5.2)+.016*sin(a*14),.035-.452*t+.036*a,
    -.039+.087*sin(t*2.36)+(.121+.065*t)*a];
  silk.strip(12,8,(i,j)=>kerchief(j/8,i/12));
  hem.strip(1,8,(i,j)=>{const p=kerchief(j/8,.917+.029*i);p[0]+=.0028;return p;});
  silks(m,silk,0xba3627);
  silks(m,hem,gilt);
  return m.finish();
}

export const brushLength=.257;
export function writingBrush(){
  const m=joinery(true);
  // Grip at local zero, black bristles on +Z.
  m.part(wheel,0x916132,0,0,.046,.009,.397,.009,half);
  for(const z of [-.145,.217,.239])m.part(wheel,ink,0,0,z,.011,.014,.011,half);
  m.part(wheel,0xefddbe,0,0,.263,.012,.043,.012,half);
  m.part(nib,0x231b15,0,0,.297,.013,.038,.013,half);
  return m.finish().scale(1,1,brushLength/.316);
}
