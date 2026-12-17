import {joinery,ink,brass,gum,half,signs,PAINT,METAL,STONE,LIME,PAVING} from '../world/landmark-joinery.js';
import {hippedRoof} from './palace-roofs.js';

const cinnabar=0x843727, dark=0x4c2721, green=0x2b5653, tiles=0x39484b;
const {sin,cos}=Math;

// A person may walk the entire length under cover. Only the rear bays
// are screened. Openings face the side courtyards and the west palace.
export function palaceGalleries(baseY){
  const parts=[];
  for(const s of signs){
    parts.push(
      {x:82*s,z:3.48,yaw:-s*half,baseY,bays:30,w:117.16,d:6.34,back:true},
      {x:54.99*s,z:70,yaw:Math.PI,baseY,bays:10,w:39.77,d:6.95},
      {x:82*s,z:70,yaw:0,baseY,bays:3,w:11.39,d:11.39,corner:true},
    );
  }
  return parts;
}

function rear(m,x,h,gap,i,back){
  // Alternate solid plaster bays with inset lattice windows and a
  // recessed bench. Break the wall into open lengths at the cross aisles.
  const {box}=m;
  if(!back){
    if(i%4===1||i%4===2)return;
    m.rail(x,0,.012,gap-.22,cinnabar,1.013);
    box(cinnabar,x,.534,-.159,gap-.234,.112,.412,PAINT);
    return;
  }
  const where=i%10;
  if(where===4||where===5||i===0||i===29)return;
  m.solid(x,-.05,0,gap,h,.283,'screen');
  box(0x857a68,x,.201,0,gap,.402,.395,STONE);
  box(0x393630,x,.416,0,gap,.072,.421,STONE);
  if(where===0||where===9)box(0xc9bc9f,x,h*.5+.202,0,gap,h-.443,.249,LIME);
  else{
    const length=gap-.316;
    box(cinnabar,x,.785,0,gap,.72,.262,PAINT);
    box(dark,x,1.093,0,gap,.176,.354);
    m.screen(x,(h+1.09)*.5,0,length,h-1.24,0x9b7e56);
    box(gum,x,.536,-.283,length,.124,.508);
    for(const s of signs)box(dark,x+s*length*.342,.331,-.197,.118,.44,.423);
  }
  box(dark,x,h-.049,0,gap,.096,.391);
}

export function arcadeTimber(spec,detail){
  const {w,d,bays,back,corner}=spec;
  const m=joinery(true),{box}=m;
  const floor=.154, gap=w/bays;
  const top=corner?5.82:4.13, eaves=top+(corner?1.721:1.274);
  const skirt=corner?2.294:1.734;
  box(0x7b7465,0,floor-.369,0,w+1.133,.49,d+1.12,STONE);
  box(0xa29988,0,floor-.064,0,w+1.22,.128,d+1.18,PAVING);
  // A dark, coffered ceiling ties the two rows of columns together.
  box(0x482d21,0,top+.331,0,w+.447,.174,d+.377);
  const sides=corner?4:2;
  for(let k=0;k<sides;k++){
    const angle=k*(corner?half:Math.PI),s=sin(angle),c=cos(angle);
    const ox=d*.5*s,oz=d*.5*c;
    m.frame(ox,floor,oz,angle);detail.face(ox,floor,oz,angle);
    box(cinnabar,0,top-.241,0,w+.43,.438,.399,PAINT);
    box(ink,0,top-.517,-.039,w+.47,.126,.53);
    box(green,0,top+.326,-.031,w+.4,.678,.347,PAINT);
    box(0x254443,0,eaves-.578,skirt*.62,w+1.6,.176,.264,PAINT);
    box(gum,0,eaves-.399,skirt*.837,w+2.32,.166,.238);
    box(0xb0834b,0,eaves-.495,skirt*.854,w+2.29,.047,.246,PAINT);
    for(let i=0;i<=bays;i++){
      const u=i*gap-w/2,mid=u+gap*.5;
      // The cross aisle spans two bays. Carry the centre bracket on a
      // deeper lintel so the paired Changqing gates have a clear axis.
      const cross=back&&i%10===5;
      if(cross){
        box(cinnabar,u,top-.747,0,2*gap,.377,.392,PAINT);
        box(ink,u,top-.948,0,2*gap,.082,.411);
        detail.add('corbel',u,top,0,.652);
      }else if(!((k%2)&&(i===0||i===bays))){
        m.post(u,0,0,top,.232,cinnabar);
        detail.add('columnBase',u,0,0,.264);
        detail.add('corbel',u,top,0,corner?.875:.652);
      }
      if(k===0&&!cross){
        box(cinnabar,u,top-.133,-d*.5,.193,.291,d+.213,PAINT);
        box(ink,u,top-.29,-d*.5,.212,.047,d+.111);
        for(const end of signs)m.strut([u,top-1.068,-d*.5+end*(d*.5-.106)],
          [u,top-.155,-d*.5+end*(d*.5-1.04)],.137,.183,dark);
      }
      if(i===bays)continue;
      detail.add('beam',mid,top-.231,.19,(gap-.379)/6,.664,.531);
      if(k===1&&!corner)rear(m,mid,top-.472,gap,i,back);
      if(k===0&&i%4===2&&!corner&&!(back&&i%10===4)){
        box(cinnabar,mid,.244,.058,gap-.116,.219,.339,PAINT);
        box(0x60291b,mid,.404,.049,gap-.137,.099,.492);
        m.solid(mid,0,.058,gap-.116,.53,.492,'bench');
      }
      if(corner?i===1:k===0&&i%3===1){
        const h=top-1.436;
        box(dark,mid,h+.826,.245,.113,.119,1.247);
        box(brass,mid,h+.771,.78,.14,.058,.14,METAL);
        detail.add('lantern',mid,h,.78,.336);
        m.site.lights.push([ox+mid*c+.78*s,floor+h,oz-mid*s+.78*c,.336]);
      }
    }
  }
  m.reset();
  for(const f of signs){
    box(green,0,top+.183,d*.225*f,w,.154,.187,PAINT);
    box(dark,0,top+.076,d*.225*f,w,.097,.12);
  }
  hippedRoof(m,detail,eaves+floor,w+2*skirt,d+2*skirt,corner?4.07:2.474,tiles,0x2e635a);
  m.solid(0,top+.25,0,w+.45,.238,d+.347,'ceiling');
  return {geometry:m.finish(),site:m.site,floor,
    floorW:w+1.22,floorD:d+1.18};
}
