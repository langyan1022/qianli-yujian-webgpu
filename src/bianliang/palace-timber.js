import * as T from 'three/webgpu';
import {joinery,ink,cedar,gum,brass,half,signs,STONE,PAINT,METAL,LIME} from '../world/landmark-joinery.js';
import {hippedRoof} from './palace-roofs.js';
import {archivePavilion,storeyLift} from './archive-pavilion.js';

const {min,max,round,sin,cos,abs}=Math;
const dark=0x36251f, shadow=0x251917, ember=0x893822;
const roles={
  state:  [0x903526,0x255150,0x344747,0x257164,0xb99a6a],
  gate:   [0x863424,0x1c4243,0x3b4949,0x386856,0xbc9462],
  civil:  [0x7f3325,0x274753,0x38474e,0x3b736a,0xc2a879],
  inner:  [0x863628,0x364f54,0x394947,0x347361,0xbe966d],
  garden: [0x67382e,0x364f4a,0x3f5752,0x3b725f,0xbda575],
  wing:   [0x753426,0x304a4c,0x414e4f,0x3e655d,0xb4976c],
};
const stud=new T.SphereGeometry(1,7,5);

export function palaceProfile(spec){
  const {x,z,width,depth,wallH,terraceH:b,role,label,verdant,room,levels=0}=spec;
  const two=spec.doubleEave||levels>0;
  const kind=role??(two?'inner':'wing');
  const gate=kind==='gate',formal=kind==='state'||kind==='civil';
  const [red,jade,slate,glaze,paper]=roles[kind];
  const cols=spec.bays??max(3,min(9,2*round((width/6.65-1)/2)+1));
  const sideCols=max(3,2*round((depth/6.28-1)/2)+1);
  const w=width*.955,d=depth*.955;
  const span=gate&&width>47?3:1;
  const k=min(1.268,max(.66,wallH*.122));
  const walk=min(2.97*k,depth*.147,width*.145);
  const eaves=wallH+b;
  const lift=levels?levels*storeyLift:two?min(7.2,wallH*.442+2.396):0;
  const high=two?min(10.12,width*.099+3.033):min(7.1,4.113+depth*.077);
  const rise=two?lift*.565:0;
  const setBack=min(4.46,walk*1.426);
  return {x,z,b,two,k,gate,formal,label,kind,red,jade,paper,tile:verdant?0x316054:slate,glaze,
    cols,sideCols,w,d,span,walk,eaves,lift,high,rise,setBack,wallH,room,levels,sanctum:!!room,
    // Keep the principal bay on the centre line and grade the end bays.
    centreBay:spec.centreBay,opening:bayGrid(w,cols,gate,spec.centreBay)[(cols+span)/2]*2};
}

function bayGrid(w,n,gate,centre=1.12){
  const sizes=Array.from({length:n},(_,i)=>i===n>>1?centre:i===0||i===n-1?.84:gate&&abs(i-(n>>1))===1?1.054:1);
  const f=w/sizes.reduce((a,b)=>a+b);
  const edges=[-w*.5];
  for(const size of sizes)edges.push(edges.at(-1)+f*size);
  return edges;
}

export function nameBoard(m,p,u,y,z,width,height){
  const {box}=m;
  box(dark,u,y,z,width+.27,height+.243,.244);
  for(const sign of signs){
    box(brass,u,y+sign*(height*.5+.019),z+.131,width+.25,.066,.094,METAL);
    box(p.red,u,y+sign*(height*.5+.113),z+.092,width+.435,.119,.161,PAINT);
    box(brass,u+sign*(width*.5+.044),y,z+.122,.069,height+.134,.094,METAL);
    box(gum,u+sign*width*.35,y+height*.745,z-.02,.201,height*.571,.187);
    m.part(stud,brass,u+sign*(width*.5+.172),y,z+.132,.096,.163,.116,0,0,0,METAL);
  }
  p.board={localY:y,localZ:p.d*.5+z+.154,width,height};
}

function panel(m,detail,p,x,y,z,w,h,front){
  const {box}=m;
  const sill=h*(p.formal?.254:.224);
  const panels=front&&w>6.8?4:w>4?3:2;
  const opening=w*.897;
  const bay=opening/panels;
  const top=h-.327;
  const tall=top-sill;
  box(p.red,x,y+sill*.5,z,w,sill,.21,PAINT);
  box(dark,x,y+sill,z+.089,w+.062,.172,.242);
  if(!m.near){
    box(p.paper,x,y+sill+tall*.5,z+.019,opening,tall,.152,-max(4,round(opening/.141)));
    box(gum,x,y+top,z+.076,w,.262,.247);
    return;
  }
  box(p.jade,x,y+.225,z+.083,w+.034,.113,.191,PAINT);
  for(let j=0;j<panels;j++){
    const u=x+bay*(j+.5-panels*.5);
    const thin=bay-.098;
    const tint=j%3===2?0x977653:p.paper;
    box(tint,u,y+sill+tall*.5,z+.019,thin,tall,.152,-max(4,round(thin/.141)));
    box(ink,u,y+sill+tall*.842,z+.111,bay,.091,.105);
    if(j)box(gum,u-.5*bay,y+sill+tall*.5,z+.065,.128,tall,.188);
    if(front){
      box(0x572820,u,y+sill*.534,z+.115,thin*.83,sill*.595,.041,PAINT);
      box(p.red,u,y+sill*.537,z+.143,thin*.768,sill*.468,.054,PAINT);
    }
  }
  for(const s of signs){
    box(gum,x+s*opening*.5,y+h*.5,z+.089,.197,h,.177);
    box(p.red,x+s*w*.486,y+h*.5,z+.081,.147,h,.232,PAINT);
  }
  box(gum,x,y+top,z+.076,w,.262,.247);
  if(front)detail.add('beam',x,y+top+.129,z+.195,w/6,.649,.617);
}

function doors(m,detail,p,x,z,w,h){
  const {box}=m;
  const y=p.b,leafH=h*.814;
  const n=w>5.72?2:1;
  box(shadow,x,y+h*.5,z-.012,w,h,.177);
  const gap=(w-.182)/n;
  for(let j=0;j<n;j++){
    const u=x+(j+.5-n*.5)*gap;
    box(gum,u,y+leafH+.127,z+.127,gap,.188,.27);
    for(const s of signs)box(ember,u+s*gap*.246,y+leafH*.5+.059,z+.144,gap*.481,leafH-.098,.159,PAINT);
    detail.add('leaf',u,y+.099,z+.226,gap/3.08,(leafH-.137)/4,.842);
    box(p.paper,u,y+(h+leafH)*.5+.063,z+.093,gap-.203,h-leafH-.156,.131,-round(gap/.13));
  }
  for(let i=0;i<=n;i++)box(p.red,x+gap*(i-n*.5),y+h*.5,z+.189,.188,h,.267,PAINT);
  box(0x725a45,x,y+.111,z+.246,w,.218,.441,STONE);
}

function facade(m,detail,p,k){
  const {box}=m;
  const side=k%2,front=k===0;
  const width=side?p.d:p.w,depth=side?p.w:p.d;
  const yaw=half*k;
  const faceZ=depth*.5, bays=side?p.sideCols:p.cols;
  const cuts=bayGrid(width,bays,p.gate&&!side,side?undefined:p.centreBay);
  const s=p.k, radius=s*.423;
  const top=p.eaves-2.002*s;
  const tall=top-p.b;
  const outer=p.kind==='garden'?0x865233:p.red;
  m.frame(faceZ*sin(yaw),0,faceZ*cos(yaw),yaw);
  detail.face(faceZ*sin(yaw),0,faceZ*cos(yaw),yaw);
  const beam=top+.174*s;
  box(p.red,0,beam-.479*s,-.107,width+.72*s,.625*s,.541*s,PAINT);
  box(0x302420,0,beam-.896*s,-.066,width+.933*s,.223*s,.757*s);
  box(p.jade,0,top+1.114*s,-.236,width+.616*s,1.47*s,.397*s,PAINT);
  box(0x255151,0,p.eaves-.451*s,1.234*s,width+2.828*s,.232*s,.369*s,PAINT);
  box(gum,0,p.eaves-.327*s,2.255*s,width+4.64*s,.277*s,.334*s);
  box(0xb18956,0,p.eaves-.518*s,2.264*s,width+4.71*s,.113*s,.277*s,PAINT);
  const back=-p.walk;
  if(p.sanctum){
    // A solid lintel returns from the exterior tie beam to the recessed
    // window wall. No daylight gap between that wall and the ceiling.
    const h=p.eaves-top;
    box(p.jade,0,top+.5*h,back-.193,width-2*p.walk+.076,h+.041,.318,PAINT);
    m.solid(0,top-.015,back-.193,width-2*p.walk,h+.077,.339,'lintel');
  }
  for(const [i,x] of cuts.entries()){
    const end=i===0||i===bays;
    if(!(side&&end)){
      m.post(x,0,p.b,tall+.066,radius,outer);
      detail.add('columnBase',x,p.b,0,radius*1.091);
      box(0x38261d,x,beam-.152*s,0,1.161*s,.274*s,1.091*s);
      detail.add('corbel',x,top,0,s);
      if(end){
        const sign=i?1:-1;
        m.strut([x,top,0],[x+sign*3.644*s,p.eaves+.794*s,3.644*s],.46*s,.41*s,gum);
      }
    }
    if(i===bays)continue;
    const mid=(x+cuts[i+1])*.5,gap=cuts[i+1]-x;
    const offset=abs(i-(bays>>1));
    const passage=p.sanctum&&(front||!side&&p.through);
    const portal=(p.gate&&!side||passage)&&offset<=(p.span>>1);
    const door=!side&&!p.gate&&!p.sanctum&&offset<=(p.formal&&front?1:0);
    detail.add('beam',mid,beam-.491*s,.193*s,(gap-.54*s)/6,s,s);
    detail.add('corbel',mid,top+.242*s,0,s*.781,s*.836,s);
    box(p.red,mid,top-1.241*s,back,gap,.194*s,.604*s,PAINT);
    box(gum,x,top+.26*s,back*.5,.281*s,.423*s,p.walk+.143);
    const panelH=tall-.692*s;
    if(!portal){
      // The wall is behind the outer row of columns. It meets the
      // side wall at a return, rather than protruding through the porch.
      const start=max(x,-width*.5+p.walk-.154),end=min(cuts[i+1],width*.5-p.walk+.154);
      if(end-start>1){
        const open=end-start,centre=(start+end)*.5;
        box(0xc4b796,centre,p.b+tall*.5,back-.21,open,tall+.226,.262,LIME);
        if(p.sanctum&&m.near){
          m.solid(centre,p.b-.04,back-.195,open,tall+.251,.457);
          m.screen(centre,p.b+tall*.528,back-.361,open*.865,tall*.553,0x927453);
          for(const f of signs)box(dark,centre+f*open*.466,p.b+tall*.5,back-.372,.164,tall,.137);
          box(gum,centre,p.b+.297,back-.375,open,.588,.134);
        }
        if(door)doors(m,detail,p,centre,back,open,panelH);
        else panel(m,detail,p,centre,p.b,back,open,panelH,front||!side&&p.formal);
      }
    }else{
      for(const f of signs){
        const edge=mid+f*(gap*.5-(p.sanctum?.161:.343));
        box(p.red,edge,p.b+panelH*.5,back,.554,panelH,.479,PAINT);
        box(ink,edge,p.b+.211,back,.694,.452,.628);
        m.solid(edge,p.b,back,.691,panelH,.62,'door-jamb');
        if(p.sanctum&&p.d*.5-p.walk<3.5){
          // In the shallow offices the removable panels stack against
          // the wall. A projecting full leaf would bisect the entire room.
          const w=gap*.445,h=panelH*.806,z=back-.488;
          const u=edge+f*w*.5;
          box(0x702819,u,p.b+panelH*.416,z,w,h,.169,PAINT);
          box(0xa58650,u,p.b+panelH*.544,z-.087,w-.31,h*.477,.043,-12);
          for(const a of [.293,.768])box(brass,u,p.b+panelH*a,z-.106,w,.071,.035,METAL);
          m.solid(u,p.b,z,w,panelH*.837,.221,'door-leaf');
        }else{
          box(0x702819,edge,p.b+panelH*.416,back-1.453,.222,panelH*.806,2.694,PAINT);
          m.solid(edge,p.b,back-1.453,.249,panelH*.837,2.722,'door-leaf');
          for(const a of [.32,.7])box(brass,edge,p.b+panelH*a,back-1.453,.265,.129,2.439,METAL);
        }
      }
      if(p.sanctum)m.solid(mid,p.b+panelH*.795,back,gap,tall-panelH*.795,.396,'transom');
      box(gum,mid,p.b+panelH*.899,back,gap,panelH*.198,.396);
      box(0xa98d59,mid,p.b+panelH*.898,back+.215,gap-.962,panelH*.122,.108,-round(gap/.148));
    }
    if(m.near&&!side&&(offset%2===1||p.gate&&offset===0)){
      const r=min(.659,.536*s);
      const h=beam-.945*s-r*2.369;
      box(ink,mid,beam-.937*s,.424*s,.13,.183,1.392*s);
      detail.add('lantern',mid,h,1.017*s,r);
      m.site.lights.push([sin(yaw)*(faceZ+1.017*s)+cos(yaw)*mid,h,cos(yaw)*(faceZ+1.017*s)-sin(yaw)*mid,r]);
    }
    if(front&&offset===0&&p.label){
      const width=min(gap*.867,5.43*s),height=width*.287;
      if(m.near)nameBoard(m,p,0,beam-.479*s,.417*s,width,height);
      else box(dark,0,beam-.479*s,.417*s,width+.27,height+.243,.244);
    }
  }
  m.reset();
}

function clerestory(m,detail,p,w,d,top){
  const bottom=p.eaves+p.rise-.239;
  const h=top-bottom;
  const {box}=m;
  box(gum,0,bottom+h*.5,0,w,h,d);
  for(let side=0;side<4;side++){
    const yaw=half*side,face=(side%2?w:d)*.5,length=side%2?d:w;
    const bays=side%2?p.sideCols:p.cols;
    m.frame(face*sin(yaw),bottom,face*cos(yaw),yaw);
    detail.face(face*sin(yaw),bottom,face*cos(yaw),yaw);
    const step=length/bays;
    for(let i=0;i<=bays;i++){
      const x=i*step-length*.5;
      box(p.red,x,h*.5,.117,.363,h,.329,PAINT);
      detail.add('corbel',x,h-p.k*1.371,.107,p.k*.64);
      if(i===bays)continue;
      const u=x+step*.5,wall=h-1.03*p.k-.24;
      box(p.paper,u,.327+wall*.5,.052,step-.281,wall,.079,-round(step/.185));
      if(!m.near)continue;
      box(dark,u,.33+wall*.5,.112,.118,wall,.134);
      box(ink,u,.343+wall*.84,.107,step-.338,.108,.202);
      detail.add('beam',u,h-.889*p.k,.222,(step-.259)/6,p.k*.637,p.k*.558);
    }
    box(p.jade,0,h-.68*p.k,.081,length+.621,1.217*p.k,.231,PAINT);
    box(gum,0,h-.419*p.k,1.057*p.k,length+2.364*p.k,.337,.366);
    box(0x38241e,0,.291,.097,length,.141,.263);
  }
  m.reset();
}

// All timber and stone share a common metre frame. Main halls retain
// solid rooms. Gate pavilions keep an open passage through both facades.
export function palaceTimber(p,detail,m=joinery(true)){
  const {box}=m;
  const w=p.w-2*p.walk,d=p.d-2*p.walk;
  const hallHeight=p.eaves-p.b+p.high+p.lift;
  if(!p.gate&&!p.sanctum)m.solid(0,p.b-.1,0,w+.341,hallHeight,d+.341);
  if(p.gate){
    for(const f of signs){
      const width=(w-p.opening)*.5;
      const x=f*(p.opening+width)*.5;
      box(0xab8e65,x,p.b+p.wallH*.5,0,width,p.wallH,d-.18,LIME);
      m.solid(x,p.b-.1,0,width+.214,hallHeight,d+.483);
      const edge=f*(p.opening*.5-.071);
      box(p.red,edge,p.b+.407,0,.214,.841,d);
      box(p.jade,edge,p.b+p.wallH*.431,0,.25,.201,d);
    }
    // Recessed passage ceiling, continuous backing, timber transverse ribs.
    const h=p.wallH-2.637*p.k;
    box(0x493427,0,p.b+h+.1,0,p.opening,.243,d);
    for(let j=-2;j<=2;j++){
      box(p.jade,0,p.b+h-.094,j*d*.216,p.opening,.264,.33,PAINT);
      box(0x876333,0,p.b+h-.228,j*d*.216,p.opening,.037,.201,PAINT);
    }
    const gaps=max(2,round(p.opening/1.542));
    for(let i=1;i<gaps;i++)box(cedar,(i/gaps-.5)*p.opening,p.b+h-.075,0,.108,.141,d);
    m.solid(0,p.b+h-.217,0,p.w,hallHeight-h,p.d,'roof');
  }
  const e=p.eaves,k=p.k;
  // Keep the inner soffit above the separate sculpted ceiling.
  box(dark,0,e+(p.sanctum?.219:-.248),0,p.w+4.716*k,.462,p.d+4.716*k);
  if(!p.gate)m.solid(0,e-.521,0,p.w+4.712*k,hallHeight-p.wallH+.5,p.d+4.712*k,'roof');
  for(let i=0;i<4;i++)facade(m,detail,p,i);
  const fat=p.kind==='state'?4.476:3.897;
  const wide=p.w+2*fat*k,deep=p.d+2*fat*k;
  if(p.levels){
    archivePavilion(m,detail,p,wide,deep);
  }else if(p.two){
    const w=p.w-2*p.setBack,d=p.d-1.737*p.setBack;
    clerestory(m,detail,p,w,d,e+p.lift);
    hippedRoof(m,detail,e,wide,deep,p.rise,p.tile,p.glaze,w,d);
    const a=w+2*k*3.53,b=d+2*k*3.53;
    box(dark,0,e+p.lift-.271,0,w+3.582*k,.49,d+3.582*k);
    hippedRoof(m,detail,e+p.lift,a,b,p.high,p.tile,p.glaze);
  }else if(p.kind==='garden'){
    m.roof(0,e-.336,0,wide,deep,p.high,{tone:p.tile,trim:p.glaze,edge:false});
  }else{
    hippedRoof(m,detail,e,wide,deep,p.high,p.tile,p.glaze);
  }
  return {geometry:m.finish(),site:m.site};
}
