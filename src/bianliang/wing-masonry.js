import * as T from 'three/webgpu';
import {joinery,signs,PI,half,STONE} from '../world/landmark-joinery.js';
import {carving} from './stone-chisel.js';

const globe=new T.SphereGeometry(1,11,7);
const ear=new T.ConeGeometry(1,1,9);
const granite=0x928773,rim=0xb0a48b,base=0x6b6351;

function spout(m,x){
  // A short channel emerges between the jambs of the carved mouth.
  // The projecting chin has two walls and an open cut to the end.
  const y=-1.079;
  const block=(c,u,v,z,w,h,d)=>m.box(c,x+u,y+v,z,w,h,d,STONE);
  block(0x625c4e,0,.018,.014,1.016,.843,.631);
  block(granite,0,.033,.224,.906,.754,.288);
  block(0x463f33,0,-.051,.383,.643,.396,.174);
  block(0x928674,0,-.249,.637,.526,.148,.875);
  block(0x564a39,0,-.171,.773,.269,.029,.607);
  if(!m.near){
    block(rim,0,.141,.547,.763,.331,.417);
    return;
  }
  const knob=(dx,dy,z,a,b,c,tone=granite,tilt=0,turn=0)=>
    m.part(globe,tone,x+dx,y+dy,z,a,b,c,tilt,0,turn,STONE);
  knob(0,.173,.446,.382,.236,.286);
  knob(0,.165,.655,.131,.146,.267,rim,-.218);
  knob(0,.089,.896,.196,.109,.123,granite);
  for(const s of signs){
    block(0x817966,s*.202,-.136,.705,.121,.138,.728);
    knob(.342*s,-.029,.514,.123,.219,.136,granite,.194,s*.289);
    knob(.226*s,.155,.653,.109,.098,.081,base);
    knob(.224*s,.148,.699,.076,.069,.062,rim);
    knob(.221*s,.131,.749,.033,.041,.023,0x645a44);
    knob(.241*s,.274,.619,.195,.068,.127,rim,.143,s*.354);
    knob(.098*s,.142,.98,.049,.032,.034,0x574b36);
    m.part(ear,0xae9f82,x+.305*s,y+.369,.468,.127,.321,.119,-.366,0,-.694*s,STONE);
    m.part(ear,rim,x+.183*s,y-.029,.819,.037,.14,.037,PI-.122,0,0,STONE);
    const {curl}=carving(m,x+.354*s,y-.011,.619,.344,s);
    curl(0,0,.252,0,1,rim);
  }
}

// Lay two courses of stone around each plinth and corbels under the coping.
// The spacing of the drains is also used for the run-off on the brick.
function outlets(x,z,spread,fn){
  for(const s of signs){
    fn(x+s*spread,z+8.497,0);
    fn(x+s*9.22,z+spread,half*s);
    fn(x+s*9.22,z-spread,half*s);
  }
}

function footing(m,x,z,h){
  for(const [dx,dz,turn] of [[0,9.24,0],[9.22,0,half],[-9.22,0,-half]]){
    m.frame(x+dx,0,z+dz,turn);
    for(let j=0;j<12;j++){
      const pitch=1.543;
      const a=(j-5.5)*pitch;
      m.box(j%2?0x706958:0x797361,a,-h+.255,.17,pitch-.019,.579,.162,STONE);
      m.box(j%3?0x827965:0x857f6e,a,-h+.851,.149,pitch-.024,.571,.167,STONE);
      m.box(0x756e60,a,-h+1.323,.086,pitch-.017,.197,.139,STONE);
    }
    const pitch=18.357/23;
    for(let j=0;j<23;j++){
      const a=pitch*(j-11);
      m.box(0x645e4f,a,-1.452,dx ? .085:-.733,.213,.51,.309,STONE,.27);
      m.box(0x827761,a,-1.26,dx ? .114:-.617,.371,.162,.438,STONE);
    }
  }
  m.reset();
}

// At the leading edge of the two raised wings the taper is along Z.
// Follow it with stone quoins and three courses of darker water-stained
// masonry. Terminate the rails at the return passage on the inside.
function face(m,x,z,w,d,h,front){
  const limestone=0x968b74,foot=0x736955;
  m.frame(x,0,z,0);
  m.box(0x676457,0,-.971,0,w+.089,.431,d*.918,STONE);
  m.box(0x897c65,0,-.644,0,w+.169,.245,d*.926,STONE);
  m.box(0x565449,0,-.462,0,w+.21,.127,d*.943,STONE);
  m.box(limestone,0,-.308,0,w+.299,.217,d*.956,STONE);
  m.box(foot,0,-h+.421,0,w+.381,1.451,d+.366,STONE);
  m.box(0x595548,0,-h+1.289,0,w+.273,.297,d+.221,STONE);
  m.box(0x776f5e,0,-h+1.498,0,w+.174,.169,d+.08,STONE);
  const top=front?1.109:.978;
  const rail=(u,v,a,len)=>{
    m.frame(x+u,0,z+v,a);
    const count=Math.round(len/2.123);
    m.box(0x675b4f,0,.222,0,len,.273,.249,STONE);
    m.box(0x857a64,0,top,0,len,.162,.23,STONE);
    for(let j=0;j<=count;j++){
      const p=len*(j/count-.5);
      m.box(0x978d77,p,top*.5+.123,0,.253,top+.236,.267,STONE);
      if(!m.near)continue;
      m.box(0xb7a589,p,top+.258,0,.286,.115,.284,STONE);
      m.box(0xa19174,p,top+.371,0,.178,.13,.178,STONE,0,.312);
      if(j===count)continue;
      const mid=p+len/(count*2),b=len/count-.222;
      m.box(0x716752,mid,.616,0,b,.452,.137,STONE);
      for(const k of signs)m.box(0x978971,mid,.635,k*.069,b*.872,.285,.04,STONE);
    }
  };
  if(front)rail(0,d*.445,0,w-.457);
  for(const s of signs){
    rail(s*(w*.5-.266),0,half,d*.874);
    if(!m.near)continue;
    m.frame(x,0,z);
    const n=21,step=(h-2.899)/n;
    for(let j=0;j<n;j++){
      const depth=h-1.621-(j+.5)*step;
      const t=(depth+1.93)/(h+1.93);
      const offset=d*(.451+.049*t);
      const width=j%2?.882:1.38;
      for(const k of signs){
        m.box(j%2?0x756a59:0x817560,s*((w-width)*.5+.043),-depth,k*(offset-.188),
          width+.046,step-.024,.555,STONE);
      }
    }
  }
  m.reset();
}

export const outletOffset=5.968;

export function drainContacts(solid,walkY,z0){
  for(const s of signs)outlets(56*s,z0+30,outletOffset,(x,z,yaw)=>{
    solid(x+Math.sin(yaw)*.47,z+Math.cos(yaw)*.47,yaw?1.167:1.02,yaw?1.02:1.167,
      walkY-1.563,walkY-.512,'drain');
  });
}

export function stonework(near,h){
  const m=joinery(near);
  for(const s of signs){
    face(m,s*56,30,18.5,18.5,h,true);
    if(near)footing(m,56*s,30,h);
    outlets(56*s,30,outletOffset,(x,z,yaw)=>{
      m.frame(x,0,z,yaw);
      spout(m,0);
      m.reset();
    });
    // The join at the feet of the return towers is deliberately narrower
    // than the tower, so the whole flanking screen stays visible.
    m.frame(s*55.68,0,14.854);
    m.box(0x665e52,0,-h+.441,0,11.611,1.477,16.036,STONE);
    m.box(0x8c816d,0,-h+1.294,0,11.437,.263,16.084,STONE);
    m.box(0x796d59,0,-.509,0,11.411,.469,16.408,STONE);
    m.box(0x918472,0,-.866,0,11.275,.263,16.449,STONE);
    m.reset();
  }
  return m.finish();
}
