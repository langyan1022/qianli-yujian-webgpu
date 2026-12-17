import {joinery,ash,gum,ink,cedar,oak,red,brass,jade,signs,PI,half,PAINT,METAL} from './landmark-joinery.js';
import {pile,boardwalk} from './quay-frame.js';
import {copies} from './river-craft.js';
import {paintedSigns} from './painted-plaque.js';
import {timberSites} from './timber-sites.js';
import {lake} from './cuiwei-plan.js';
import {furnishLake} from './cuiwei-music.js';

const rose=0x803224,ochre=0xbe9857,lacquer=0x2a504e;
const base=.143;
const pavilion={h:3.538,w:2.718,d:2.726};
const gallery={h:3.282,w:3.768,d:2.281};

// The lower face of the beams stays visible from inside the bay. Dark
// coffers, transoms and braced panels carry on around the open sides.
function paintedBeam(m,w,h,bays){
  m.box(ink,0,h-.136,0,w+.435,.233,.217);
  m.box(rose,0,h-.385,0,w+.364,.23,.191,PAINT);
  if(!m.near)return;
  for(const s of signs){
    m.box(jade,0,h-.348,s*.103,w+.411,.075,.025,PAINT);
    m.box(ochre,0,h-.453,s*.108,w+.396,.023,.019,PAINT);
    m.box(cedar,0,h-.595,s*.029,w+.11,.082,.128);
  }
  for(let i=0;i<bays;i++){
    const x=(i+.5)*w/bays-w/2;
    const unit=w/(bays*9);
    for(let j=-4;j<=4;j++)
      m.box(j%2?red:gum,x+j*unit,h-.486,0,.038,.213,.114);
    for(const s of signs){
      const u=x+s*w/(bays*2);
      m.strut([u,h-1.018,.014],[u-s*.46,h-.548,.014],.082,.084,red);
      m.box(ochre,u-s*.128,h-.708,.056,.128,.128,.021,PAINT,0,0,.785);
    }
  }
}

function overhead(m,{w,d,h}){
  m.box(ink,0,h-.013,0,w*2,.162,d*2);
  if(!m.near)return;
  const pitch=w*.5,step=d*.5;
  for(let i=-2;i<=2;i++){
    m.box(lacquer,i*pitch,h-.104,0,.113,.108,d*2,PAINT);
    m.box(gum,0,h-.133,i*step,w*2,.094,.106);
  }
  for(let j=-2;j<2;j++)for(let i=-2;i<2;i++){
    const x=(i+.5)*pitch,z=(j+.5)*step;
    m.box((i+j)%2?0x71452c:0x674029,x,h-.089,z,pitch-.078,.044,step-.068);
    m.box(lacquer,x,h-.117,z,.427,.032,.427,PAINT,0,.785);
    m.box(ochre,x,h-.142,z,.257,.031,.257,PAINT);
    m.box(red,x,h-.165,z,.173,.024,.173,PAINT,0,.785);
  }
}

function frame(m,shape,overWater){
  const {w,d,h}=shape;
  overhead(m,shape);
  for(const direction of signs){
    for(const side of signs){
      const x=w*side,z=d*direction;
      m.post(x,z,0,h-.142,.169,rose);
      if(!overWater)continue;
      m.post(x/3,z,0,h-.142,.138,red);
    }
    m.frame(0,0,d*direction,direction<0?PI:0);
    paintedBeam(m,w*2,h,overWater?3:2);
    for(const x of (overWater?[-w,-w/3,w/3,w]:[-w,0,w]))m.bracket(x,h-.283,0,red,lacquer);
    if(direction>0||!overWater)m.rail(0,0,0,w*2,rose,.82);
    else for(const s of signs)m.rail(s*(w*.6667),0,0,w*.666,rose,.82);
    m.frame(w*direction,0,0,direction*half);
    paintedBeam(m,d*2,h,2);
    for(const x of [-d,0,d])m.bracket(x,h-.283,0,red,lacquer);
    if(overWater||direction>0)m.rail(0,0,0,d*2,rose,.82);
    else for(const s of signs)m.rail(s*(d-.666),0,0,1.332,rose,.82);
    m.reset();
  }
}

function plaque(m,shape,water){
  const {w,d,h}=shape;
  const face=water?d:w;
  for(const s of signs){
    m.frame(0,0,0,water?(s>0?0:PI):s*half);
    m.box(ink,0,h-.764,face+.219,2.182,.579,.107);
    m.solid(0,h-1.056,face+.219,2.182,.579,.107,'plaque');
    for(const side of signs){
      m.box(oak,side*.726,h-.469,face+.163,.064,.453,.116);
      m.box(ochre,0,h-.764+.262*side,face+.268,2.211,.038,.049,PAINT);
      m.box(brass,side*1.053,h-.764,face+.267,.032,.526,.046,METAL);
      const x=(water?w/3:1.456)*side;
      m.box(gum,x,h-.192,face+.327,.098,.123,.844);
      m.light(x,h-.646,face+.646,.191);
    }
  }
  m.reset();
}

function clerestory(m,h){
  const y=h+.622,halfW=1.871;
  for(let i=0;i<4;i++){
    m.frame(0,y,0,i*half);
    m.box(rose,0,.842,halfW,3.947,1.685,.168,PAINT);
    m.box(lacquer,0,.394,halfW+.045,3.942,.127,.223,PAINT);
    if(m.near){
      m.screen(0,.926,halfW+.138,3.37,.805,0xa28456);
      for(const side of signs){
        m.bracket(halfW*side,1.367,halfW+.092,red,jade);
        m.box(ink,halfW*side,.891,halfW+.082,.156,1.642,.21);
      }
      m.box(ochre,0,1.416,halfW+.103,3.82,.048,.133,PAINT);
    }
  }
  m.reset();
  m.solid(0,y,0,3.987,1.674,3.989,'roof');
  m.roof(0,y+1.693,0,5.801,5.681,1.436,{tone:0x364845,trim:0x2f3937});
}

export function lakeBuilding(water,near,hall){
  const m=joinery(near);
  const shape=water?gallery:pavilion;
  if(water){
    boardwalk(m,0,0,-.043,8.657,5.568,21);
    for(const z of signs)for(const u of [-3,-1,1,3]){
      const x=gallery.w*u/3;
      m.frame(0,-hall,0);
      pile(m,x,gallery.d*z,hall-.218,.153,true);
      m.reset();
      m.solid(x,-3.9,z*gallery.d,.32,3.729,.32,'pile');
    }
    for(const s of signs){
      m.box(gum,0,-.348,s*gallery.d,8.51,.217,.197);
      for(const t of [-1,1])m.strut([s*gallery.w,-1.217,t*gallery.d],[s*(gallery.w-1.024),-.326,t*gallery.d],.121,.134,cedar);
    }
  }else{
    m.dais(0,0,0,6.469,6.472,ash);
    m.solid(0,-.294,0,6.469,.272,6.472,'dais');
  }
  frame(m,shape,water);
  plaque(m,shape,water);
  furnishLake(m,water);
  if(water)m.roof(0,shape.h,0,9.564,6.542,1.829,{tone:0x3f4e4c,trim:0x343935});
  else{
    m.roof(0,shape.h,0,7.962,7.725,1.313,{tone:0x3e514d,trim:0x37423e});
    clerestory(m,shape.h);
  }
  return {geometry:m.finish(),...m.site};
}

export function lakePavilions({survey:{hall,level}},colliders,lighting,materials){
  const sites=[
    {x:lake.island,z:lake.bridge,y:level+base,yaw:0,water:false,name:'fangzhou'},
    {x:lake.house,z:lake.northZ,y:hall,yaw:0,water:true,name:'cuiwei'},
  ];
  const halls=timberSites('qingxi-lake-buildings',sites,colliders,lighting,p=>({
    prefix:'lake-hall',label:p.name,
    draw(p,group,place){place(p.name,n=>lakeBuilding(p.water,n,hall),0,p.y);},
  }),materials);
  const text=paintedSigns(['翠微閣','翠微水榭'],[0,0,1,1],2.048,.477,lighting,'cuiwei');
  if(text){
    const poses=[];
    for(const p of sites){
      const {x,y,z,water}=p;
      const {h,w,d}=water?gallery:pavilion;
      for(const s of signs)poses.push([
        x+(water?0:s*(w+.276)),y+h-.764,z+(water?s*(d+.276):0),
        water?(s>0?0:PI):s*half,
      ]);
    }
    copies(halls.root,text.name,text.geometry,text.material,poses,false);
  }
  return halls;
}
