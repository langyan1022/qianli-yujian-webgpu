import {court,home} from './retreat-plan.js';
import {oak,gum,ink,cedar,signs,PAVING,STONE} from './landmark-joinery.js';
import {PLANK} from './architectural-mesh.js';
import {lantern} from './retreat-timber.js';

// Draw both walks in the hall's coordinates. The boards meet the wing
// flush, with a single 132 mm rise into the taller central building.
export function galleries(m){
  const {westEast:z,galleryDepth:d,porchEdge,wingEdge,lane}=court;
  const w=wingEdge-porchEdge,x=(porchEdge+wingEdge)/2;
  const y=home.wing-home.floor,h=2.69,front=z-d/2;
  for(const s of signs){
    const cx=x*s;
    m.floor(cx,y,z,w,d);
    m.solid(cx,y-.314,z,w,.306,d,'gallery');
    m.box(ink,cx,y-.094,z,w,.111,d-.02);
    const n=m.near?15:1;
    for(let i=0;i<n;i++)
      m.box(i%3?0x936948:0x885b39,cx+w*((i+.5)/n-.5),y-.026,z,w/n-.005,.072,d,PLANK);
    for(const a of signs){
      const v=z+a*(d/2-.105);
      m.box(gum,cx,y-.117,v,w+.025,.168,.147);
      m.box(cedar,cx,y+h-.134,v,w+.224,.174,.156);
      for(const b of signs){
        const u=cx+b*(w/2-.206);
        m.post(u,v,y-.23,h+.106,.093,gum);
        if(m.near){
          m.strut([u,y+h-.612,v],[u-b*.494,y+h-.156,v],.085,.086,oak);
          m.strut([u,y+h-.565,v],[u,y+h-.129,v-a*.454],.083,.084,cedar);
          m.box(ink,u,y+h-.231,v,.239,.07,.233);
        }
      }
    }
    // The light hangs from the inner jamb, outside the full tread width.
    lantern(m,s*(porchEdge+.216),y+h-.541,front-.117,.135);
    const tread=home.y-home.floor+.099;
    m.floor(s*lane,tread,front-.199,1.864,.398);
    m.solid(s*lane,tread-.265,front-.199,1.864,.259,.398,'step');
    for(const j of [-1,0,1])m.box(j?0x918b7c:0xa39b86,s*lane+j*.62,tread-.094,front-.199,
      .613,.188,.397,PAVING);
    for(const a of signs){
      m.box(0x797367,cx,y-.266,z+a*.778,w-.025,.124,.191,STONE);
      m.box(gum,cx,y+h-.089,z+a*1.287,w+.344,.108,.119);
      if(m.near)for(let i=-4;i<=4;i++){
        const u=cx+i*w/8;
        m.strut([u,y+h-.093,z+a*1.301],[u,y+h+.462,z],.077,.074,oak);
      }
    }
    m.box(ink,cx,y+h+.48,z,w+.339,.135,.145);
    m.roof(cx,y+h,z,w+.652,3.118,.659,{straw:true,end:.852});
    rearWalk(m,cx,z+d/2,w,y);
  }
}

// The return runs from the crossing to both rear doors. The last rail
// looks over the trees, clear of the two separate seating areas.
function rearWalk(m,x,front,w,y){
  const rear=court.rear-.39,length=rear-front,z=front+length/2,height=2.617;
  m.floor(x,y,z,w,length);
  m.solid(x,y-.323,z,w,.312,length,'gallery');
  m.box(ink,x,y-.111,z,w,.164,length);
  const count=m.near?Math.ceil(length/.238):1;
  for(let i=0;i<count;i++)m.box(i%4?0x885939:0x996445,x,y-.024,front+(i+.5)*length/count,
    w-.014,.07,length/count-.005,PLANK);
  for(const sign of signs){
    const u=x+sign*(w/2-.191);
    m.box(gum,u,y+height-.109,z,.16,.182,length+.137);
    for(const v of [court.sideDoor-1.629,court.sideDoor+1.565,rear-.18]){
      m.post(u,v,y-.296,height+.166,.094,oak);
      if(m.near)for(const s of signs){
        if(v+s*.47>rear)continue;
        m.strut([u,y+height-.64,v],[u,y+height-.139,v+s*.471],.087,.09,cedar);
      }
    }
  }
  if(m.near){
    for(const v of [front+1.066,court.sideDoor+.377,rear-.653]){
      m.box(cedar,x,y+height-.113,v,w-.245,.157,.147);
      lantern(m,x+Math.sign(x)*.728,y+height-.512,v,.133);
    }
    for(let i=0;i<20;i++)for(const side of signs){
      const v=front+(i+.5)*length/20;
      m.strut([x+side*w*.51,y+height-.122,v],[x,y+height+.37,v],.063,.081,oak);
    }
  }
  m.rail(x,y,rear-.196,w-.256,gum,.889);
  m.box(ink,x,y+height+.378,z,.157,.134,length+.598);
  m.roof(x,y+height,z,length+.786,w+.493,.539,{turn:Math.PI/2,straw:true,end:.871});
}
