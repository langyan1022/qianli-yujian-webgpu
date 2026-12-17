import * as T from 'three/webgpu';
import {half,signs,ink,red,brass,gum,PAINT,METAL,LIME} from '../world/landmark-joinery.js';
import {hippedRoof} from './palace-roofs.js';

const {cos,sin}=Math;
const cinnabar=0x8c3022,ochre=0x99612d,pine=0x294c49,black=0x301e16;
const rosette=new T.CylinderGeometry(1,1,1,12);
const flower=new T.SphereGeometry(1,8,5);
function ceiling(m,r,h){
  const {box,part}=m;
  box(0x432819,0,h+.037,0,r*2+.125,.17,r*2+.125);
  for(const s of signs){
    box(red,r*s/3,h-.096,0,.257,.278,r*2+.215,PAINT);
    box(red,0,h-.103,r*s/3,r*2+.216,.286,.257,PAINT);
    box(pine,r*s/3,h-.254,0,.286,.061,r*2+.215,PAINT);
    box(pine,0,h-.257,r*s/3,r*2+.216,.062,.284,PAINT);
  }
  // A recessed twelve-petal boss within nested square coffers.
  const span=r*.372;
  for(let i=0;i<3;i++){
    const u=span*(1-.147*i),y=h-.319-.085*i;
    box([gum,pine,ochre][i],0,y,0,u*2,.105,u*2,PAINT,0,i*half/2);
  }
  part(rosette,pine,0,h-.514,0,span*.723,.154,span*.723,0,0,0,PAINT);
  for(let i=0;i<12;i++){
    const a=i*half/3;
    part(flower,i%2?0x976442:0xb48643,span*.44*sin(a),h-.594,span*.44*cos(a),
      span*.081,.064,span*.243,0,a,0,METAL);
  }
  part(rosette,brass,0,h-.631,0,span*.21,.095,span*.21,0,0,0,METAL);
}
function windowBay(m,detail,x,gap,h,door){
  const {box}=m;
  const w=gap-.214;
  box(0xc9b99b,x,h*.5,-.214,gap,h,.185,LIME);
  box(red,x,.53,0,gap,1.06,.204,PAINT);
  box(gum,x,1.039,.026,gap,.149,.277);
  if(door){
    box(0x702418,x,(h-.15)*.47,.067,w,h-.13,.158,PAINT);
    detail.add('leaf',x,.055,.158,w/3.05,(h-.17)/4,.663);
  }else{
    const height=h-1.446;
    m.screen(x,1.13+height*.5,-.032,w,height,0xba965e);
    box(ink,x,h-.237,.006,w+.197,.28,.241);
    for(const s of signs)box(cinnabar,x+s*w*.238,.576,.118,w*.404,.583,.039,PAINT);
  }
}

function placeBoard(m,plan,r,h,gap){
  const {box}=m;
  const width=Math.min(3.89,gap*1.06),y=h-.753,z=.477;
  box(black,0,y,z,width+.118,1.415,.186);
  for(const f of signs){
    box(ochre,0,y+.708*f,z+.015,width+.298,.083,.196);
    box(brass,0,y+.608*f,z+.105,width+.11,.022,.044,METAL);
    box(ochre,f*(width/2+.062),y,z+.02,.077,1.48,.181);
    box(brass,f*(width/2-.017),y,z+.107,.024,1.236,.046,METAL);
  }
  plan.board={localY:y,localZ:r+z+.135,width:width-.14,height:1.161};
}

// The ground storey stays open through the middle. Upper windows sit
// inside the balcony line, with the next storey rising out of the roof.
export function pavilionFrame(m,details,spec){
  const {stories,size,green,label}=spec;
  const plan={label};
  const {box}=m;
  const tile=green?0x334944:0x384549,glaze=green?0x346353:0x2c4c50;
  let r=size*.5,y=0;
  for(let level=0;level<stories;level++){
    const base=level===0,last=level===stories-1;
    const h=base?(stories===1?3.957:4.611):3.548;
    const upper=y+h+(base?1.35:1.145);
    const reach=base?(stories>1?2.173:1.899):1.94;
    const next=r*(level?.864:.804);
    const roofH=last?r*.648+1.374:1.821;
    const gap=r*2/3,post=base?.239:.191;
    if(base)ceiling(m,r,h);
    else{
      box(gum,0,y-.277,0,r*2+.316,.318,r*2+.316);
      box(red,0,y-.062,0,r*2+.894,.124,r*2+.894,PAINT);
      box(0x674638,0,y+.025,0,r*2+.845,.052,r*2+.845);
      m.solid(0,y-.186,0,r*2,h+.28,r*2,'loft');
    }
    for(let k=0;k<4;k++){
      const a=k*half,s=sin(a),c=cos(a),ox=s*r,oz=c*r;
      m.frame(ox,y,oz,a);details.face(ox,y,oz,a);
      box(cinnabar,0,h-.187,0,2*r+.366,.376,.346,PAINT);
      box(gum,0,h-.399,0,2*r+.472,.137,.411);
      box(pine,0,h+.412,0,r*2+.3,.918,.329,PAINT);
      box(black,0,upper-y-.43,reach*.756,r*2+2*reach*.84,.193,.233);
      box(0x39635a,0,upper-y-.323,reach*.745,r*2+2*reach*.841,.074,.238,PAINT);
      for(let i=0;i<=3;i++){
        const u=gap*i-r,mid=u+gap*.5;
        if(!((k%2)&&(i===0||i===3))){
          m.post(u,0,0,h,post,cinnabar);
          if(base)details.add('columnBase',u,0,0,post*1.13);
          details.add('corbel',u,h,0,base?.747:.605);
        }
        if(i===3)continue;
        details.add('beam',mid,h-.209,.171,(gap-.311)/6,.64,.695);
        for(const f of signs){
          const edge=mid+f*(gap*.5-.056);
          m.strut([edge,h-1.067,0],[edge-f*.711,h-.374,0],.128,.183,gum);
        }
        if(!base){
          windowBay(m,details,mid,gap,h-.429,i===1&&k%2===0);
          m.rail(mid,0,.312,gap-.044,red,.873);
          box(ink,u,.495,.312,.166,1.015,.166);
          box(ochre,u,1.034,.312,.211,.076,.211);
        }else if(i!==1){
          // Rails double as built-in seats under the deep eaves.
          m.rail(mid,0,0,gap-.214,cinnabar,1.097);
          box(0x542f20,mid,.491,-.212,gap-.136,.123,.492);
          for(const f of signs)box(gum,mid+f*gap*.277,.245,-.228,.134,.49,.328);
          m.solid(mid,0,-.201,gap-.122,.553,.478,'bench');
        }
        if((base||level===1&&k%2===0)&&i!==1&&(k%2===0||stories===1)){
          const b=base?.377:.293,ht=h-(base?1.403:1.233);
          box(black,mid,ht+2.078*b,.531,.12,.14,1.549);
          box(brass,mid,ht+2.017*b,1.094,.162,.109,.153,METAL);
          details.add('lantern',mid,ht,1.094,b);
          m.site.lights.push([ox+c*mid+s*1.094,y+ht,oz-s*mid+c*1.094,b]);
        }
      }
      if(base&&label&&k===0)placeBoard(m,plan,r,h,gap);
    }
    m.reset();
    const throat=last?0:next*2+.04;
    hippedRoof(m,details,upper,r*2+2*reach,r*2+2*reach,roofH,tile,glaze,throat,throat);
    m.solid(0,y+h-.302,0,2*r+.412,upper-y-h+roofH+.403,2*r+.412,'roof');
    y=upper+roofH-.149;
    r=next;
  }
  return plan;
}
