import * as T from 'three/webgpu';
import {joinery,ink,brass,signs,METAL,STRAW} from './landmark-joinery.js';

const tea=0x936338,warm=0xb5824d,reed=0xc69c5f;
const culm=new T.CylinderGeometry(1,1,1,10);
const band=new T.CylinderGeometry(1,1,1,9);

// Angles are measured from the back edge of the seat. All of the cane
// strips, under-rails, ties and the two armrests use the same bends.
export function bambooChair(near){
  const m=joinery(near);
  const run=[[-.926,.361],[-.818,.372],[-.492,.477],[-.349,.462],[-.191,.421],
    [.029,.41],[.139,.448],[.317,.573],[.767,.917],[.908,.981]];
  const rib=(x,y0,z0,y1,z1,r,color=tea,ties=false)=>{
    const angle=Math.atan2(z1-z0,y1-y0);
    m.part(culm,color,x,(y1+y0)/2,(z1+z0)/2,r,Math.hypot(z1-z0,y1-y0)+.036,r,angle);
    if(!near||!ties)return;
    for(const t of [.06,.12,.92,.96])m.part(band,ink,x,y0+t*(y1-y0),z0+t*(z1-z0),r+.004,.012,r+.004,angle);
  };
  // Side bows bridge the slung woven seat and are lashed to scissor feet.
  for(const s of signs){
    const x=s*.411;
    rib(x,.025,-.584,.571,.328,.036,tea,true);
    rib(x,.025,.604,.455,-.433,.037,tea,true);
    rib(x,.041,-.622,.041,.648,.034);
    rib(x,.384,-.436,.654,-.336,.031);
    rib(x,.581,.315,.701,.249,.029);
    rib(x,.663,-.416,.695,.295,.039,warm,true);
    m.part(culm,brass,x+s*.025,.316,.005,.047,.05,.047,0,0,Math.PI/2,METAL);
  }
  for(const z of [-.548,.547])m.part(culm,tea,0,.117,z,.027,.824,.027,0,0,Math.PI/2);
  for(let i=1;i<run.length;i++){
    const [a,h]=run[i-1],[b,k]=run[i];
    const span=Math.hypot(k-h,b-a),angle=Math.atan2(h-k,b-a);
    for(const s of signs)rib(.377*s,h-.021,a,k-.021,b,.032,warm,i%3===0);
    const n=near?Math.ceil(span/.028):1;
    for(let j=0;j<n;j++){
      const u=(j+.5)/n;
      const y=h+u*(k-h),z=a+u*(b-a);
      m.box(j%4?reed:0xb58b53,0,y,z,.726,.024,span/n-.002,STRAW,angle);
      if(near)for(const side of signs)for(const d of [.264,.327]){
        m.box((j+side)%2?0x796437:0x634c2c,d*side,y+.012,z,.011,.011,span/n+.002,STRAW,angle);
      }
    }
  }
  m.solid(0,0,-.214,.855,.623,1.454,'chair');
  m.solid(0,0,.713,.822,.952,.541,'backrest');
  return {geometry:m.finish(),...m.site};
}
