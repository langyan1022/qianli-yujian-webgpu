import * as THREE from 'three/webgpu';
import {courtyardUse} from './courtyard-contents.js';
import {innShed,feedLine} from './inn-stalls.js';
import {manger} from './manger.js';
import {
  STONE,LIME,STRAW,PAINT,CLOTH,ash,slate,chalk,lime,ink,cedar,oak,gum,red,jade,brass,paper,signs,half,
} from './landmark-joinery.js';

const jar=new THREE.LatheGeometry([[.151,0],[.163,.032],[.218,.16],[.246,.292],[.232,.369],
  [.15,.437],[.142,.475],[.166,.487],[.163,.502],[.127,.497],[.118,.395]]
  .map(p=>new THREE.Vector2(...p)),14);
const tub=new THREE.CylinderGeometry(1,.842,1,14);

function wallRun(b,x,z,w,h,yaw=0){
  b.frame(x,0,z,yaw);
  b.solid(0,-.135,0,w,h+.265,.323);
  b.box(lime,0,h*.5-.148,0,w,h+.271,.29,LIME);
  b.box(0x69685c,0,.149,0,w,.551,.351,STONE);
  b.box(0x454747,0,h,0,w+.09,.147,.53,STONE);
  if(b.near){
    for(const s of signs)b.box(0x545855,0,h+.089,s*.146,w+.087,.078,.367,STONE,s*.29);
    const n=Math.ceil(w/3.136);
    for(let i=0;i<=n;i++)b.box(0xc3b292,w*(i/n-.5),h*.492,0,.291,h,.359,LIME);
    b.box(0x696a62,0,h+.17,0,w+.096,.11,.122,STONE);
  }
  b.reset();
}

function fence(b,x,z,w,yaw=0){
  b.frame(x,0,z,yaw);
  b.solid(0,0,0,w,1.132,.117,'fence');
  const n=Math.ceil(w/1.59);
  for(let i=0;i<=n;i++)
    b.box(gum,(i/n-.5)*w,.406,0,.099,1.475+.104*Math.sin(i*3.591),.108);
  for(const y of [.36,.91])b.box(oak,0,y,.013,w+.12,.079,.086);
  if(b.near)for(let i=0;i<2*n;i++){
    const h=1.062+.102*Math.sin(i*7.316);
    b.box(i%2===0?cedar:oak,((i+.43)/(2*n)-.5)*w,.501,0,.062,h,.055,0,0,0,.076*Math.cos(i*4.27));
  }
  b.reset();
}

function crockery(b,x,y,z){
  if(!b.near)return;
  for(const [dx,dz,size,tint] of [[0,0,1.668,0x604636],[.586,-.022,.955,0x496357],[.384,.469,.656,0x9a673e]]){
    b.part(jar,tint,x+dx,y,z+dz,size,size,size,0,0,0,PAINT);
    b.part(tub,0x211812,x+dx,y+.413*size,z+dz,.137*size,.025,.137*size);
    if(size>1)b.part(tub,oak,x+dx,y+.514*size,z+dz,.181*size,.053,.181*size);
  }
}

// The East Market has separately dressed shopfronts. The thresholds,
// medicine cabinets and sign fixings use the same measured coordinates.
export function shopHouse(b){
  const {box,post,screen,near}=b;
  b.dais(.34,.527,.159,10.39,7.929);
  b.solid(.344,.12,-.568,9.684,6.431,6.282);
  b.steps(1.35,.523,4.106,2.162,3,.283);
  b.wall({x:.344,z:-3.68,y:.528,w:9.62,h:6.052,turn:Math.PI,bays:5,tone:chalk});
  for(const s of signs){
    const side=.344+s*4.809;
    b.wall({x:side,z:-.556,y:.528,w:6.291,h:3.113,turn:s*half,bays:3,blank:true});
    b.wall({x:side,z:-.693,y:3.671,w:5.994,h:2.989,turn:s*half,bays:3,tone:chalk});
    b.light(1.35+s*1.389,2.947,3.843,.174);
  }
  box(ink,.344,2.05,2.39,9.65,3.079,.281);
  box(gum,.344,5.076,2.179,9.65,3.198,.203);
  box(gum,.344,3.511,-.509,9.915,.258,6.721);
  const pillars=[-4.34,-1.05,.238,2.583,5.28];
  for(const x of pillars){
    post(x,3.893,.522,2.746,.136);
    if(near)box(red,x,1.427,3.888,.296,.069,.286,PAINT);
  }
  for(let j=0;j<5;j++){
    const x=-3.415+j*1.925;
    box(ink,x-.949,5.101,2.341,.141,3.092,.154);
    screen(x,5.548,2.357,1.761,1.414,j%2?paper:0xcbb182);
    if(near){
      box(cedar,x,4.408,2.336,1.748,.461,.097);
      box(ink,x,4.078,2.402,1.845,.094,.139);
    }
  }
  box(ink,5.19,5.182,2.325,.173,3.056,.161);
  b.portal(1.35,.537,2.551,2.029,2.641,ink);
  for(const [x,w] of [[-2.062,4.577],[3.829,2.996]]){
    b.solid(x,.476,3.318,w,.752,1.552,'sill');
    box(oak,x,1.156,3.257,w,.142,1.449);
    box(gum,x,1.091,3.973,w,.089,.133);
    if(near){
      for(const s of signs)box(cedar,x+s*w*.447,.841,3.133,.117,.57,.105);
      box(ink,x,1.138,3.963,w-.105,.04,.112);
    }
    screen(x,2.348,2.574,w,1.645,0x927444);
    box(cedar,x,.969,2.535,w,.804,.149);
    box(0x8c7b63,x,.572,3.982,w,.791,.175,STONE);
    box(0x696259,x,.988,3.998,w+.126,.123,.251,STONE);
    if(near)for(let i=-1;i<=1;i++)box(ink,x+w*.28*i,2.009,2.604,.091,2.632,.126);
  }
  box(cedar,.394,3.377,3.987,10.292,.25,.372);
  box(ink,.394,3.581,4.158,10.412,.153,.463);
  b.canopy(.316,3.872,-.081,9.81,7.384,.878);
  b.roof(.317,6.486,-.8,11.209,8.102,2.109,{gable:true,tone:0x434e55,end:.791});
  if(near){
    box(ink,.373,6.559,2.732,10.177,.216,.218);
    for(const x of [-4.366,-2.45,-.527,1.391,3.326,5.177])b.bracket(x,6.514,2.508,cedar,jade);
    for(const s of signs)box(gum,.379+s*4.896,3.67,-.053,.254,.157,7.171);
    crockery(b,-.703,1.226,3.063);
  }
}

// The two leaves fold back against the reveal. Their collision runs along
// the boards, so the full clear width of the threshold stays passable.
function openDoors(b,z,base,r,h){
  for(const s of signs){
    const x=s*r,d=z-r*.49;
    b.solid(x,base,d,.227,h,r,'door');
    b.frame(x,base,d,s*half);
    b.box(0x783626,0,h*.5,0,r*.981,h,.133,PAINT);
    for(const u of [.057,.329,.738,.952]){
      b.box(gum,0,h*u,0,r*.967,.119,.218);
      if(b.near)for(const x of [-.36,-.12,.12,.36])
        b.box(brass,x*r,h*u,0,.061,.068,.242,PAINT);
    }
    if(b.near){
      b.box(ink,0,h+.029,0,r,.151,.176);
      for(let i=-2;i<2;i++)b.box(gum,i*r*.175,h*.5,0,.019,h,.137);
    }
    b.reset();
    b.box(ink,s*(r+.046),base+h*.513,z-.043,.224,h+.306,.239);
  }
}

export function whiteCourt(b){
  b.dais(0,.272,-.106,9.107,10.493);
  b.room(0,-2.173,.281,8.123,5.394,4.887,3,{tone:chalk,beams:ink,trim:gum,redDoors:true});
  b.roof(0,5.049,-2.173,9.983,7.338,2.092,{gable:true,end:.926});
  for(const s of signs){
    wallRun(b,4.331*s,2.231,5.637,3.751,s*half);
    wallRun(b,2.922*s,4.887,3.312,3.463);
    b.screen(s*3.064,2.37,5.061,1.575,1.26,0xab8858);
    b.box(0x535756,s*3.064,3.144,5.143,2.073,.157,.389,STONE);
    b.post(s*1.41,4.936,.172,3.586,.16,red);
    b.light(s*1.781,3.33,5.292,.148);
  }
  openDoors(b,4.869,.274,1.211,3.086);
  b.box(ink,0,3.537,4.972,3.325,.383,.255);
  b.solid(0,3.331,4.972,3.325,.396,.255,'lintel');
  b.steps(0,.266,5.163,2.986,2,.309);
  b.roof(0,3.839,4.775,4.081,2.423,.997,{edge:false});
  courtyardUse(b,false);
}

export function gateCourt(b){
  b.dais(0,.289,-.091,16.204,11.926);
  b.room(0,-3.301,.294,13.249,4.528,3.501,5,{tone:lime,beams:gum,trim:jade});
  b.roof(0,3.722,-3.301,15.179,6.882,1.962,{tone:0x465053});
  for(const s of signs){
    wallRun(b,s*8.005,0,11.537,2.653,s*half);
    wallRun(b,s*5.118,5.609,5.953,2.661);
    b.post(s*2.097,5.292,.291,3.438,.191,red);
    b.light(s*1.947,2.993,5.833);
    if(b.near){
      b.bracket(s*2.097,3.453,5.292,red,jade);
      for(let i=-1;i<=1;i++){
        b.box(ink,s*5.118+i*1.365,1.638,5.764,.981,1.127,.091);
        b.screen(s*5.118+i*1.365,1.638,5.816,.781,.959,0x887558);
      }
    }
  }
  openDoors(b,5.282,.29,1.978,3.119);
  b.box(red,0,3.573,5.295,5.256,.416,.397,PAINT);
  b.solid(0,3.318,5.295,5.256,.478,.424,'lintel');
  b.steps(0,.289,5.872,4.491,2);
  b.roof(0,3.836,4.98,6.699,3.927,1.674,{tone:0x435453});
  courtyardUse(b,true);
}

function leanTo(b,x,z,w,d,h,stable){
  const base=innShed.floor,top=h+.217;
  b.dais(x,base,z,w,d,0x867762);
  if(stable){
    b.solid(x,.098,z-d*.5+.096,w,h+.272,.235,'wall');
    for(const s of signs)b.solid(x+s*(w*.5-.086),.103,z,.228,h+.273,d,'wall');
    b.solid(x,base,z,.097,1.31,d-.19,'stall');
    for(const y of [.337,.771,1.163])b.box(gum,x,base+y,z,.091,.127,d-.124);
    b.box(0x987345,x,base-.046,z,w-.352,.1,d-.287,STRAW);
  }else b.solid(x,.103,z,w,top,d,'shed');
  b.wall({x,y:base,z:z-d*.5,turn:Math.PI,w,h,bays:2,blank:true,tone:lime});
  for(const side of signs){
    b.wall({x:x+side*w*.5,z,y:base,turn:side*half,w:d,h,bays:1,blank:true,tone:lime});
    b.post(x+side*(w*.5-.107),z+d*.5,base,h,.115,gum);
    if(stable)b.rail(x+side*w*.25,base,z+d*.5,w*.475,gum,.779);
  }
  b.post(x,z+d*.5,base,h,.122,gum);
  b.box(gum,x,top-.115,z+d*.5,w+.082,.215,.182);
  b.roof(x,top,z,w+1.367,d+1.401,1.216,{straw:!stable,gable:true,end:.721,edge:false});
  if(!b.near)return;
  if(stable){
    for(const side of signs)manger(b,x+side*w*.25,base,feedLine,1.577);
    return;
  }
  for(let j=-1;j<=1;j++){
    const wx=x+j*w*.283;
    const tone=j?0x886136:0xa8824c;
    b.box(tone,wx,.663,z,w*.274,.872,d*.66,STRAW);
    b.box(0x705336,wx,.664,z,.036,.889,d*.669);
    if(j!==0)b.box(0xb18b50,wx,1.241,z,w*.252,.344,d*.572,STRAW);
  }
}

function yardBase(b,w,d){
  b.floor(0,.021,0,w,d);
  b.box(0x7b6951,0,-1.038,0,w,2.086,d,STONE);
  b.box(0x927856,0,-.053,0,w+.042,.148,d+.042,10);
  b.site.entry={x:0,z:d*.5,w:2.339};
}

export function innYard(b){
  yardBase(b,14.492,12.791);
  const x=1.546,z=-3.342;
  b.dais(x,.51,z,10.429,6.44);
  b.room(x,z-.199,.513,9.493,4.647,3.419,3,{tone:lime,beams:cedar});
  b.steps(x,.51,-.149,3.103,3);
  b.roof(x,3.703,z,11.391,7.058,1.876,{gable:true});
  for(const s of signs){
    b.post(x+s*4.589,-.286,.5,3.232,.136);
    b.post(x+s*1.573,-.286,.5,3.232,.136);
    b.light(x+s*1.958,2.917,-.186,.217);
    fence(b,s*4.797,6.397,4.594);
  }
  leanTo(b,innShed.x,innShed.z,innShed.w,innShed.d,innShed.h,true);
  b.post(7.086,6.343,.01,2.351,.132);
  b.post(7.086,.174,.01,2.351,.132);
  b.frame(7.086,0,3.312,half);
  b.rail(0,.176,0,6.187,cedar,1.039);
  b.reset();
  crockery(b,4.652,.527,-.464);
}

export function farmstead(b,yard){
  yardBase(b,yard?13.793:13.361,yard?14.057:11.782);
  const cx=yard?-1.016:.522,cz=yard?-3.179:-2.613;
  const w=yard?8.943:9.687,d=yard?5.073:4.829;
  b.dais(cx,.395,cz+.386,w+.864,d+1.515,0x866c4b);
  b.room(cx,cz,.416,w,d,2.913,3,{tone:yard?0xb69a70:0xc8b890,windows:0x8d7549,beams:gum,trim:oak});
  const front=cz+d*.5;
  for(const i of [-1.5,-.5,.5,1.5])b.post(cx+i*w*.322,front+.926,.373,2.814,.108,gum);
  b.box(cedar,cx,3.043,front+.96,w+.062,.202,.169);
  b.solid(cx,2.927,front+.96,w+.062,.218,.212,'lintel');
  b.roof(cx,3.123,cz+.407,w+2.184,d+2.548,1.866,{straw:true,end:1.009});
  b.steps(cx,.392,front+1.119,2.126,3,.236);
  for(const s of signs){
    const halfW=yard?6.894:6.657;
    const end=yard?7.023:5.866;
    fence(b,halfW*s,.154,2*end,s*half);
    fence(b,s*(halfW+1.278)/2,end,halfW-1.278);
    if(b.near){
      const x=cx+s*w*.348;
      b.box(cedar,x,1.199,front+.291,1.63,.085,.542);
      for(const i of signs)b.box(gum,x+i*.585,.822,front+.269,.092,.773,.107);
    }
  }
  leanTo(b,yard?4.324:-4.193,yard?3.519:3.205,yard?3.733:3.535,2.894,2.013,false);
  b.light(cx-.963,2.529,front+.763,.145);
  if(!b.near)return;
  crockery(b,cx-3.574,.414,front+.397);
  const a=yard?-4.3:4.53,f=yard?4.996:4.86;
  b.solid(a,0,f,3.846,2.188,.657,'rack');
  b.frame(a,0,f,yard?-.167:.136);
  for(const s of signs){
    b.strut([1.732*s,-.39,.147],[1.732*s,2.288,0],.082,.083,cedar);
    b.strut([1.733*s,1.363,.046],[1.731*s,-.221,-.627],.059,.062,oak);
  }
  b.box(oak,0,2.132,0,3.918,.069,.075);
  for(const [i,tone] of [0x465f65,0xc1b38b,0x835949].entries()){
    const h=[.893,1.308,.664][i];
    b.box(tone,i-1,2.167-h*.5,.052,.756,h,.037,CLOTH,0,0,.02*i);
    b.box(tone,i-1,1.974,-.063,.756,.424,.053,CLOTH);
    b.box(tone,i-1,2.152,0,.756,.062,.159,CLOTH);
  }
  b.reset();
}
