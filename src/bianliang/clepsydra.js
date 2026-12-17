import * as T from 'three/webgpu';
import {joinery,PI,half,signs,ink,gum,cedar,brass,STONE,PAINT,METAL,LIME,PAVING} from '../world/landmark-joinery.js';
import {hippedRoof} from './palace-roofs.js';
import {bronzeBell} from './palace-towers.js';
import {jack,installClockMechanism} from './clepsydra-motion.js';

const stone=0xa49c88,clay=0x404e50,red=0x863223,blue=0x284044,green=0x245b54;
const vermilion=0x9b4732,bronze=0x7b5834,ochre=0xc49651,gilt=0xc19853;
const {sin,cos}=Math;
const ring=new T.TorusGeometry(1,.043,8,56);
const wheel=new T.CylinderGeometry(1,1,1,24);

// Timekeeping pavilion on the south face. Five little stages and a row
// of wooden jacks. The central one and the wheel below respond to time.
function stage(m){
  const {box}=m;
  box(gum,0,3.392,5.684,6.404,5.8,.823);
  box(0x261c1a,0,3.362,6.134,5.812,5.46,.143);
  for(let i=0;i<5;i++){
    const y=.746+i*1.056;
    box(ink,0,y-.028,6.461,6.673,.148,.898);
    box(green,0,y+.055,6.918,6.628,.095,.112,PAINT);
    box(ochre,0,y+.107,6.957,6.609,.023,.074,METAL);
    for(const sign of signs){
      box(vermilion,sign*2.962,y+.534,6.728,.235,.974,.278,PAINT);
      box(blue,sign*2.954,y+.899,6.783,.37,.17,.31,PAINT);
    }
    const count=i===4?3:5;
    const pitch=5.7/count;
    for(let j=0;j<count;j++){
      const x=(j-count*.5+.5)*pitch;
      box(red,x+pitch*.5,y+.542,6.692,.095,1.021,.161,PAINT);
      if(i===4&&j===1)continue;
      m.frame(x,y+.104,6.589,0);
      jack(m,i===4?(j?0x88322b:0x643253):[green,0x8e3024,0x65516a,0x95723b][(i*3+j)%4],j+1,i===4);
      m.reset();
    }
    for(const side of signs){
      box(gum,side*2.945,y+.891,6.619,.171,.127,1.197);
      if(i<4)box(red,side*2.274,y+.174,6.786,1.141,.072,.119,PAINT);
    }
  }
  for(const s of signs){
    box(red,s*3.274,3.539,6.356,.218,5.862,.931,PAINT);
    m.post(s*3.354,6.789,.639,5.438,.159,cedar);
    m.bracket(s*3.354,6.023,6.817,green,blue);
  }
  m.canopy(0,6.23,6.264,6.96,1.982,.277,clay);
  box(ink,0,6.653,7.848,4.409,.892,.17);
  for(const f of signs){
    box(brass,0,6.653+.441*f,7.938,4.581,.062,.076,METAL);
    box(ink,f*1.634,6.664,7.104,.113,.178,1.532);
    box(gum,f*1.634,6.972,7.836,.114,.877,.134);
  }
  bronzeBell(m,-1.316,5.206,6.883,.227);
  m.part(wheel,0x944126,.701,5.395,6.874,.229,.381,.229,half,0,0,PAINT);
  m.part(wheel,0xbca77c,.701,5.395,7.085,.224,.061,.224,half,0,0);
}

function race(m){
  const {box}=m;
  const water=0x36544d;
  box(0x7e7361,0,.674,-3.542,6.682,.52,2.739,STONE);
  box(water,0,.979,-3.542,6.344,.231,2.278,METAL);
  for(const f of signs){
    box(stone,0,1.076,-3.542+f*1.284,6.655,.382,.234,STONE);
    box(stone,3.196*f,1.076,-3.542,.213,.382,2.591,STONE);
    box(ink,2.935*f,3.63,-3.793,.371,5.891,.422);
    box(gum,0,3.48,-3.681+f*.726,6.085,.297,.208);
    box(ink,0,3.698,-3.681+f*.726,1.16,.164,.34);
    for(const g of signs)m.strut([2.767*f,1.177,-3.681+g*.716],[.447*f,3.456,-3.681+g*.716],.173,.168,cedar);
  }
  // The high trough empties into the buckets, which dip into the sump.
  box(0x71442a,3.94,6.073,-3.712,4.714,.117,.758);
  for(const f of signs)box(ink,3.94,6.188,-3.712+f*.38,4.727,.268,.114);
  box(water,3.91,6.18,-3.712,4.673,.124,.67,METAL);
  box(water,1.629,5.778,-3.716,.097,.72,.396,METAL,.029,0,.131);
  for(let j=0;j<3;j++){
    box(bronze,2.47+j*1.128,6.024,-3.712,.096,.16,1.035,METAL);
    box(gum,2.47+j*1.128,6.078,-4.582,.109,1.332,.114);
  }
}

function room(m,detail,upper){
  const b=upper?8.266:.61,eave=upper?13.154:7.836;
  const w=upper?4.366:6.056,d=upper?3.887:4.895;
  const {box}=m;
  const top=eave-1.06;
  box(ink,0,eave-.643,0,w*2+.406,.234,d*2+.756);
  if(upper)box(0x654127,0,b-.162,0,2*w+.27,.341,2*d+.16);
  for(let k=0;k<4;k++){
    const turn=k*half,along=k%2?d:w,front=k%2?w:d;
    const ox=sin(turn)*front,oz=cos(turn)*front;
    m.frame(ox,b,oz,turn);detail.face(ox,b,oz,turn);
    const h=top-b;
    const n=upper?3:4;
    const edges=upper?[-along,-2.352,2.352,along]:[-along,-3.33,0,3.33,along];
    box(red,0,h-.217,0,along*2+.456,.474,.368,PAINT);
    box(ink,0,h-.487,0,along*2+.46,.136,.417);
    box(green,0,h+.315,0,along*2+.48,.746,.351,PAINT);
    box(blue,0,h+.472,1.042,along*2+1.816,.169,.218,PAINT);
    box(0x987446,0,h+.384,1.127,along*2+1.936,.057,.117,METAL);
    if(upper)m.rail(0,0,0,2*along,red,.871);
    for(let j=0;j<=n;j++){
      const x=edges[j],outer=j===0||j===n;
      if(!(k%2&&outer)&&!(!upper&&j===2&&k%2===0)){
        m.post(x,0,0,h,.209,red);
        detail.add('columnBase',x,0,0,.244);
        detail.add('corbel',x,h,0,.579);
      }
      if(j===n)continue;
      const clear=edges[j+1]-x,mid=x+.5*clear;
      detail.add('beam',mid,h-.211,.181,(clear-.328)/6,.562,.643);
      if(!upper){
        if(k%2||j===0||j===3){
          const panel=clear-.381;
          box(0xd4c5a9,mid,h*.5,-.181,clear,h,.221,LIME);
          box(0x68412c,mid,.537,-.04,clear,1.083,.2);
          box(gum,mid,1.089,.033,clear,.137,.27);
          m.screen(mid,h*.505,.009,panel,h-.315-2.216,0xb79864);
          box(gum,mid,h-1.169,.021,clear,.161,.189);
        }
      }else if(j!==1)m.screen(mid,(h+.352)*.5,-.017,clear-.321,h-1.315,0x9f855b);
      if(k%2===0&&(j===0||j===n-1)){
        const r=upper?.276:.369,y=h-.632-r*2.29;
        box(ink,mid,h-.618,.319,.138,.092,1.439);
        detail.add('lantern',mid,y,.959,r);
        m.site.lights.push([ox+mid*cos(turn)+.959*sin(turn),b+y,oz-mid*sin(turn)+.959*cos(turn),r]);
      }
    }
  }
  m.reset();
  if(upper)hippedRoof(m,detail,eave,12.436,11.55,1.097,clay,green,7.313,7.119);
  else hippedRoof(m,detail,eave,16.115,13.782,1.339,clay,green,8.744,7.731);
}

function observatory(m,detail){
  const {box,part}=m;
  const base=14.201;
  box(ink,0,base-.109,0,7.53,.322,7.383);
  for(const s of signs){
    box(gum,0,19.103,3.214*s,11.919,.237,.377);
    box(bronze,0,19.212,3.214*s,11.921,.057,.187,METAL);
    for(const f of signs){
      m.post(f*3.161,s*3.214,base,4.833,.161,cedar);
      box(ink,f*3.161,18.871,s*3.214,.536,.356,.461);
      m.strut([3.161*f,18.263,3.214*s],[4.91*f,19.041,3.214*s],.169,.161,cedar);
      m.strut([3.161*f,17.911,3.214*s],[3.161*f,18.871,2.177*s],.133,.178,gum);
    }
    box(green,s*3.161,18.969,0,.297,.364,7.446,PAINT);
  }
  for(let k=0;k<4;k++){
    const a=k*half;
    m.frame(3.226*sin(a),base,3.226*cos(a),a);
    detail.face(3.226*sin(a),base,3.226*cos(a),a);
    m.rail(0,0,0,6.377,red,.858);
    for(const u of [-1,1]){
      box(red,1.06*u,.557,0,.136,1.115,.159);
      box(gilt,u*1.06,1.084,0,.186,.149,.215,METAL);
    }
  }
  m.reset();
  part(wheel,0x76685a,0,base+.194,0,2.472,.304,2.472,0,0,0,STONE);
  part(wheel,bronze,0,base+.338,0,2.227,.143,2.227,0,0,0,METAL);
  for(const yaw of [0,half]){
    part(ring,bronze,0,16.541,0,2.261,2.261,1.87,0,yaw,0,METAL);
    part(ring,ochre,0,16.541,0,2.128,2.128,.614,0,yaw,0,METAL);
  }
  part(ring,gilt,0,16.541,0,2.315,2.315,1.383,half,0,0,METAL);
  for(let j=0;j<8;j++){
    const a=j*PI*.25,x=2.298*sin(a),z=2.298*cos(a);
    part(wheel,green,x,15.48,z,.103,2.043,.103,0,0,0,METAL);
    part(wheel,gilt,x,16.414,z,.173,.153,.173,0,0,0,METAL);
  }
  // Meridian stand for the swept bronze celestial globe in the middle storey.
  part(ring,bronze,0,10.56,0,2.029,2.029,1.679,0,0,.626,METAL);
  part(ring,gilt,0,10.56,0,1.975,1.975,1.221,half,0,0,METAL);
  for(const s of signs){
    box(ink,2.035*s,9.442,0,.278,2.357,.349);
    box(cedar,2.035*s,8.449,0,.43,.35,1.013);
    box(0x704921,0,8.387,.526*s,4.558,.212,.292);
  }
}

export function astronomicalClock(detail){
  const m=joinery(true),{box}=m;
  box(0x78705c,0,.116,0,15.616,.473,15.581,STONE);
  box(0x9a9280,0,.404,0,15.081,.143,15.157,STONE);
  box(stone,0,.519,0,14.739,.219,14.854,PAVING);
  m.solid(0,-.31,0,15.373,.948,15.396,'clock-dais');
  // The tower houses the mechanism. Walking underneath the moving
  // buckets or between the timekeeping figures is intentionally blocked.
  m.solid(0,.628,0,12.567,7.13,10.23,'clock-frame');
  m.solid(0,.62,6.134,7.123,6.465,2.314,'clock-case');
  m.solid(0,7.657,0,9.671,5.614,8.219,'clock-attic');
  m.solid(0,14.179,0,4.977,4.764,4.957,'clock-stand');
  room(m,detail,false);
  room(m,detail,true);
  race(m);
  stage(m);
  observatory(m,detail);
  return {geometry:m.finish(),site:m.site,
    plan:{label:'水運儀象臺',board:{width:4.347,height:.804,localY:6.653,localZ:7.951}},
    bind:installClockMechanism};
}
