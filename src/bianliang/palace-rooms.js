import * as T from 'three/webgpu';
import {joinery,half,PI,ink,gum,brass,signs,PAINT,CLOTH,METAL} from '../world/landmark-joinery.js';
import {palaceFloor} from '../tsl/palace-floor-node.js';
import {structureMaterial} from '../tsl/structure-node.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {foldingScreen} from './landscape-screen.js';
import {royalSeat,canopy,carpet} from './royal-seat.js';
import {furnishingKit} from './furnishing-kit.js';
import {footed} from './court-cabinetry.js';

const {min,max,ceil,round,sin,cos,abs}=Math;
const red=0x733021,jade=0x2c514c,soot=0x39231c,gilt=0x9d7040;
const octagon=new T.CylinderGeometry(1,1,1,8);
const boss=new T.SphereGeometry(1,12,7);

// The centre is one clear bay. A raised octagonal lantern well and
// returning transverse beams remain visible from just outside the door.
function ceiling(m,detail,p,u,v,grand){
  const {box,part}=m;
  const h=p.wallH-.426,z0=v*.581,spacing=(u-.017)/max(2,round(u/7.519));
  const colWidth=p.k*.299;
  box(soot,0,h+.247,0,2*u+1.46,.276,v*2+1.44);
  for(const f of signs){
    box(gum,0,h-.204,z0*f,u*2+1.288,.473,.357);
    box(jade,0,h-.42,z0*f,u*2+1.13,.114,.397,PAINT);
    box(gilt,0,h-.483,z0*f,u*2+1.114,.041,.356,PAINT);
    box(red,u*f,h-.418,0,.284,.659,2*v+.891,PAINT);
    box(jade,0,h-.318,v*f,2*u+.778,.445,.367,PAINT);
    for(let i=1;i*spacing<u-1.8;i++){
      const x=i*spacing*f;
      box(gum,x,h-.232,0,.446,.472,2*v+1.332);
      box(jade,x,h-.522,0,.399,.133,2*v+1.097,PAINT);
      for(const t of signs){
        // Short transverse spans bear on the window walls. A pendant
        // under the beam leaves the aisle in front of the writing desks clear.
        if(v<2.6)box(red,x,h-1.012,t*z0,.244,1.091,.268,PAINT);
        else{
          m.post(x,t*z0,0,h-.434,colWidth,red);
          detail.add('columnBase',x,0,t*z0,colWidth*1.178);
        }
        box(gum,x,h-.65,t*z0,.921,.339,.926);
        box(brass,x,h-.886,t*z0,.69,.084,.68,METAL);
        for(const s of signs)m.strut([x,h-1.574,t*z0],
          [x+s*1.218,h-.436,t*z0],.139,.183,red,PAINT);
      }
    }
  }
  const count=ceil(u/1.393);
  for(let i=-count;i<=count;i++)box(ink,i*u/count,h+.053,0,.125,.144,2*v+1.141);
  const cross=ceil(v/1.578);
  for(let i=-cross;i<=cross;i++)box(ink,0,h+.042,v*i/cross,2*u+1.141,.158,.104);
  for(let j=0;j<4;j++){
    const r=(grand?3.513:2.334)-j*.39;
    part(octagon,[red,gilt,jade,soot][j],0,h-.103-j*.172,0,r,.243,r,0,PI/8,0,j===1?METAL:PAINT);
  }
  const petals=grand?24:12;
  for(let i=0;i<petals;i++){
    const a=i*2*PI/petals,r=grand?1.463:.687;
    part(boss,i%2?gilt:0x405b54,r*sin(a),h-.739,r*cos(a),.141,.115,r*.363,0,a,0,PAINT);
  }
  // Hall lanterns hang on their own chains, not on a low transverse bar.
  for(const s of signs){
    for(let i=0;i<=1;i++){
      const x=s*spacing*(.497+i),r=grand?.544:.417;
      const t=h-1.046-r*2.36;
      box(ink,x,h-.732,.048,.048,.807,.048);
      detail.add('lantern',x,t,.048,r);
      m.site.lights.push([x,t,.048,r]);
    }
  }
}

function chamber(m,p,v,set,picture){
  const y=.566,z=-v+3.49;
  const tone=p.label==='坤寧殿'?0x8e4133:0x405c55;
  picture(0,0,-v+.732,9,3.827);
  canopy(m,z,4.741,5.354,3.124,tone,true);
  footed(m,0,z,0,4.89,2.795,y,true,false);
  m.solid(0,0,z,4.871,1.208,2.776,'daybed');
  m.box(0xbb915f,0,y+.091,z,4.781,.219,2.735,CLOTH);
  m.box(tone,-.53,y+.273,z,3.364,.197,2.571,CLOTH);
  m.box(0xd7ba87,1.839,y+.287,z,.781,.236,1.523,CLOTH);
  for(const f of signs){
    set.put('lamp',f*3.773,0,z+1.468);
    set.put('tea',f*6.14,0,.164);
  }
  carpet(m,0,v*.482,4.719,v*.819,tone);
}

function furnish(m,set,p,picture,u,v,grand){
  const {room}=p;
  const formal=grand||room==='audience';
  const pantry=room==='pantry',books=room==='books',sleeping=room==='chamber';
  const kind=pantry?'crockery':'shelf';
  if(formal)royalSeat(m,p,v,set,picture,grand);
  else if(sleeping)chamber(m,p,v,set,picture);
  else{
    if(!pantry)picture(0,0,-v+.634,room==='feast'?9:7,3.383);
    if(room==='tea')set.put('tea',0,0,-v+3.014);
    else set.put(room==='feast'||pantry?'meal':'writing',0,0,-v+2.955);
    carpet(m,0,v*.317,3.334,v*1.204,books?0x344944:0x693729);
  }
  for(const f of signs){
    const row=room==='feast'||pantry?'meal':room==='tea'?'tea':'writing';
    // Stacks leave a full length aisle along each side and a transverse
    // aisle behind the desks. Keep the central path to the screen clear.
    if(!formal&&!sleeping){
      for(let i=0;i<(books||pantry?2:3);i++){
        const a=f*(5.118+i*6.327);
        if(abs(a)>u-3.06)break;
        if(books&&i===1)continue;
        set.put(row,a,0,-.397);
        if(room==='school'||room==='feast')set.put(row,a,0,3.514);
      }
    }
    if(pantry||books){
      for(const t of signs){
        const x=f*(books?10.452:13.386);
        set.put(t>0?kind:pantry?kind:'folios',x,0,t*2.053,-f*half);
      }
    }
    if(!sleeping&&room!=='feast'){
      const n=1+2*Math.floor((v-2.238)/4.223);
      for(let i=0;i<n;i++){
        const z=4.173*(i-(n-1)*.5);
        set.put(!pantry&&i%2===1?'folios':kind,f*(u-.557),0,z,-f*half);
      }
    }
    for(let i=0;i<4;i++){
      const x=f*(7.011+4.153*i);
      if(abs(x)>u-3.317)break;
      set.put(i%2===1&&!pantry?'folios':kind,x,0,-v+.574);
    }
    const outer=grand?2:1;
    for(let i=0;i<outer;i++){
      if(formal)set.put('writing',f*(10.274+9.213*i),0,-.469);
      if(formal||sleeping||room==='feast')set.put('tea',f*(u-3.36-6.875*i),0,room==='feast'?v-1.171:v*.314);
    }
    set.put('lamp',f*max(5.803,p.opening*.5+1.138),0,v-.671);
    if(!formal&&!sleeping)set.put('lamp',f*(room==='feast'?4.953:3.816),0,-v+1.236);
  }
}

export function palaceRooms(light,night,paint){
  const material=structureMaterial(night,true,true,true);
  light?.light(material,{shade:.287,spill:1.29});
  const inventory=furnishingKit(light);
  return (kit,p,baseY,yaw,decor={})=>{
    const u=p.w*.5-p.walk-.724,v=p.d*.5-p.walk-.724;
    const grand=p.room==='throne';
    const seed=(abs(p.x)*7+abs(p.z)*11)%59/59;
    const screens=[];
    const m=joinery(true),set=inventory(m,decor.page??Math.floor(seed*29));
    function picture(x,y,z,n,h){screens.push(foldingScreen(m,x,y,z,n,h,seed));}
    const entry=kit(p.x,baseY+p.b+.065,p.z,yaw,Math.hypot(u,v)+.74,decor.name??'palace-room-'+p.room,details=>{
      (decor.ceiling??ceiling)(m,details,p,u,v,grand);
      (decor.fit??furnish)(m,set,p,picture,u,v,grand);
      m.box(gum,0,-.031,p.d*.5-p.walk-.284,p.opening,.077,.221);
      function bind(root,material){
        const {mesh,width,depth}=palaceFloor(p,m.site,night);
        root.add(mesh);
        registerWalkablePlatform(root,{width,depth,topY:0,baseY:-.091,exact:true});
        set.mount(root,material);
        decor.bind?.(root,material,light);
        for(const mount of screens)mount(root,paint);
        for(const {x,y,z,w,d} of m.site.floors){
          registerWalkablePlatform(root,{x,z,width:w,depth:d,topY:y,baseY:y-.179,exact:true});
        }
      }
      return {geometry:m.finish(),site:m.site,material,bind,plan:decor.sign};
    });
    return entry;
  };
}
