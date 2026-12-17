import {MathUtils} from 'three/webgpu';

const {abs,cos,hypot,min,max,sin,atan}=Math;
const smooth=MathUtils.smoothstep;

// Apply only after the water table, continuous thalweg and lake rim have
// been solved from the uncut mountain. A full cell of clearance beyond
// the cut keeps the triangles bordering the water on their original plane.
export function headwaterSlopes({x,z,rx,rz,height,phase,tarn,terraces,sanctuaries}){
  const dir=.53*sin(phase*1.47)+.21;
  const a=cos(dir),b=sin(dir);
  const guards=[
    ...terraces.map(s=>[s.x,s.z,s.rx,s.rz,s.y]),
    ...sanctuaries.map(s=>[s.x,s.z,52,56]),
  ];
  return function erode(u,v,base,stream){
    if(base<=18)return base;
    const lake=hypot((u-tarn.u)/tarn.rU,(v-tarn.v)/tarn.rV);
    let mask=smooth(lake,1.34,1.93)*smooth(base,18,56);
    // Cover the spill on the row immediately upstream of the first channel.
    if(stream||((v-tarn.spillV)*tarn.dirV>-.071)){
      mask*=smooth(abs(u-(stream?.u??tarn.spillU)),.086,.154);
    }
    if(!mask)return base;
    const wx=x+rx*u,wz=z+rz*v;
    for(const [gx,gz,w,d,h] of guards){
      // A terrace also includes the high shoulder beyond its level core.
      // Keep the full approach protected below the shoulder, along with
      // the building pads (.42 in sampleSongMountain) plus an apron.
      const rise=h==null?0:smooth(base-h,17,42);
      mask*=smooth(hypot((wx-gx)/w,(wz-gz)/d),1.06-.539*rise,1.43-.69*rise);
    }
    if(!mask)return base;

    // Parallel fins separate into thinner ribs as the slope breaks into
    // gullies. A second oblique joint set cuts across the exposed faces.
    const along=(a*v-b*u)*11.62+phase;
    const across=(a*u+b*v)*16.41-phase*.72+.68*sin(along*.68)+.31*cos(along*1.33);
    const flank=sin(across+.57*sin(1.871*along));
    const back=cos(along+.44*flank);
    const rib=abs(sin(1.713*across+.28*along+sin(along*1.61)*.56));
    const gully=max(0,1-abs(sin(across*.931-along*.4))*3.06);
    const crack=abs(cos(across*.701+along*1.82+.27*flank));
    const shelf=atan(sin(base/min(height,245)*26+flank*1.72-along*.432)*3.74);
    const seam=abs(sin(across*2.48+along*.61+back*.32));
    const beds=.047*flank+.031*back+.074*(rib-.58)+.024*shelf+.058*(seam-.61);
    const breaks=.052*(crack-.566)-.088*gully*gully-.073*max(0,-back)**4;
    const scale=min(height,246,base*1.34);
    return base+mask*scale*(beds+breaks);
  };
}
