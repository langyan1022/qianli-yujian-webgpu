import {joinery,ink,brass,gum,cedar,half,signs,STONE,PAINT,METAL,PAVING,CLOTH}
  from '../world/landmark-joinery.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {gardenBoundary} from './garden-boundary.js';
import {createSeededRng} from './bianliang-static-merge.js';
import {markTree} from './ward-garden.js';
import {mound,stoneBorder,humus} from './court-borders.js';
import {musicBeam,hang} from './music-gate.js';
import {swag,streamer} from './wine-drapery.js';
import {teapoy} from './music-seats.js';
import {nameBoard} from './palace-timber.js';
import {playhouseStage} from './washe-stage.js';
import {seatMarks,court as c,playhouses,floorY,benchH,boxSeats} from './washe-plan.js';

const join=m=>({geometry:m.finish(),site:m.site});
const slim=0x5e594e,rim=0xaf9156;
const front=28.54,rear=-22.693,width=54.166;
function yard(){
  const m=joinery(true),{box}=m;
  box(0x8e826e,0,-.433,(front+rear)*.5,width-.135,.674,front-rear-.136,STONE);
  const tile=0x887d69;
  box(tile,0,-.071,(front+rear)*.5,width-.036,.142,front-rear-.036,PAVING);
  for(const s of signs){
    for(const [u,v,len] of [[width*.5-.188,(front+rear)*.5,front-rear],[1.762,12.073,32.896],[11.141,2.215,26.339]]){
      box(slim,u*s,-.087,v,.255,.194,len,STONE);
      for(const t of signs)box(0xb2a289,u*s+t*.17,-.023,v,.046,.058,len,STONE);
    }
    box(slim,15.639*s,-.045,c.gate,22.866,.114,.279,STONE);
    box(slim,15.639*s,-.045,14.962,22.866,.114,.278,STONE);
    box(slim,0,-.037,s>0?front-.22:rear+.237,width-.71,.103,.282,STONE);
    for(let j=0;j<26;j++){
      const z=front-(j+.5)*1.266;
      box(j%2?0x827360:0x786856,s*1.763,-.031,z,.15,.099,1.226,STONE);
    }
  }
  return join(m);
}

function bench(m,{x,z,w,row},site){
  const {box}=m;
  const h=benchH;
  box(gum,x,h-.068,z,w,.113,.524);
  box(0x995d37,x,h-.023,z,w+.061,.046,.531);
  for(const f of signs){
    box(ink,x,h-.14,z+.194*f,w-.237,.084,.061);
    box(cedar,x,.122,z+.127*f,w-.381,.068,.061);
    for(const a of [-.435,0,.435]){
      box(gum,x+w*a,h*.46-.012,z+.184*f,.127,h*.92,.087,0,-f*.101);
      box(ink,x+w*a,.045,z+.204*f,.151,.091,.102);
      box(brass,x+w*a,h-.066,z+.262*f,.076,.056,.012,METAL);
    }
  }
  for(const a of [-1.541,0,1.541]){
    const col=(row===1||a===0)?site.trim:site.red;
    box(col,x+a,h-.002,z,.743,.022,.534,CLOTH);
    for(const s of signs)box(rim,x+a+.336*s,h+.001,z,.017,.027,.537,CLOTH);
    box(col,x+a,h-.081,z+.274,.736,.179,.028,CLOTH);
    box(rim,x+a,h-.142,z+.289,.735,.018,.013,CLOTH);
  }
  m.solid(x,0,z,w,h+.122,.562,'washe-bench');
}

// A through bay opposite each side gate. The south and north ends
// open directly onto the path along the outer wall.
function teaWing(site){
  const m=joinery(true),{side,bay}=c,{box}=m;
  const {red,roof,trim,cloth}=site;
  const w=bay*5,h=3.614;
  for(let i=0;i<=5;i++){
    const u=(i-2.5)*bay;
    for(const s of signs)m.post(u,s*side,0,h+.743,.159,red);
    box(ink,u,h+.21,0,.224,.272,2*side+1.394);
    if(i===5)continue;
    const z=-side,mid=u+bay*.5;
    if(i!==2){
      m.rail(mid,.024,z,bay-.233,red,.913);
      box(gum,mid,h-.196,z,bay-.164,.24,.154);
      m.screen(mid,h-.817,z,bay-.278,1.058,0x654626);
      m.solid(mid,h-1.404,z,bay-.151,1.435,.174,'washe-lattice');
      for(const f of signs)box(cedar,mid+f*1.565,h-1.067,z,.094,1.745,.088);
    }
    swag(m,mid,h-.138,side+.186,bay-.131,.689,i%2?cloth:red);
    const u1=mid+bay*.367;
    hang(m,u1,h+.189,side+1.104,.243,.286);
  }
  musicBeam(m,w,h,side,5);
  box(ink,0,h+.131,-side,w+.512,.298,.227);
  box(gum,0,h+.506,0,w+.631,.159,side*2+1.294);
  for(let j=-4;j<=4;j++)box(ink,0,h+.377,j*.778,w+.513,.154,.117);
  m.roof(0,h+.979,0,w+2.66,side*2+3.736,2.175,{gable:true,tone:roof});
  return join(m);
}

function entry(site){
  const m=joinery(true),{box}=m;
  const {red,trim,cloth,roof}=site;
  const plan={label:site.kind==='cascade'?'諸色百戲':site.kind==='strings'?'懸絲傀儡':'燈影雜劇',red,d:0};
  const side=7.725,inner=3.291,h=4.172;
  for(const s of signs){
    const centre=(side+inner)*.5*s;
    for(const t of signs){
      for(const x of [side*s,inner*s]){
        m.post(x,1.288*t,0,h+.649,.203,red);
        box(ink,x,h+.329,0,.298,.23,4.484);
      }
      const z=t*1.311;
      box(trim,centre,h-.296,z,side-inner-.181,.711,.143,PAINT);
      m.screen(centre,h-.274,z+.063*t,side-inner-.331,.746,0x987752);
      hang(m,centre+1.279*s,h+.211,2.473*t,.284,.304);
      hang(m,2.464*s,h+.233,t*2.426,.342,.221);
      box(cedar,s*inner,h+.197,t*2.113,.165,.141,1.389);
      box(ink,centre+1.279*s,h+.224,t*1.963,.128,.164,1.473);
    }
    const x=inner*s;
    box(gum,x,1.617,0,.234,3.228,2.477);
    m.solid(x,-.15,0,.341,3.541,2.583,'washe-open-door');
    for(let j=0;j<6;j++)box(red,x,1.618,(j-2.5)*.399,.282,3.148,.389,PAINT);
    for(let j=0;j<=3;j++)box(brass,x,.463+j*.755,0,.308,.076,2.104,METAL);
    for(const z of [1.717,-1.717]){
      box(0x686050,x,.272,z,.656,.558,.607,STONE);
      box(0x948673,x,.561,z,.727,.156,.696,STONE);
      m.solid(x,-.061,z,.7,.73,.694,'washe-post');
    }
    streamer(m,s*7.356,3.787,1.576,.464,3.396,cloth);
    swag(m,centre,h-.726,1.556,side-inner-.118,.838,cloth);
  }
  box(ink,0,h+.591,0,side*2+.291,.112,3.277);
  box(gum,0,h-.242,-1.288,side*2+.34,.539,.327);
  m.solid(0,h-.672,0,side*2,1.679,3.323,'washe-eave');
  musicBeam(m,side*2,h,1.288,5);
  nameBoard(m,plan,0,h-.12,1.762,3.158,.945);
  m.roof(0,h+.952,0,side*2+3.168,6.641,2.566,{tone:roof});
  return {...join(m),plan};
}

function enclose(kit,x,z){
  const gap=2.143,hi=c.wingZ+gap,lo=c.wingZ-gap;
  for(const s of signs){
    for(const [a,b] of [[c.back,lo],[hi,c.gate]]){
      const center=z+(a+b)*.5;
      gardenBoundary(kit,x+s*c.wall,center,floorY,false,b-a,2.881,true);
    }
    const end=7.863;
    gardenBoundary(kit,x+s*(c.wall+end)*.5,z+c.gate,floorY,true,c.wall-end,2.863,true);
  }
  gardenBoundary(kit,x,z+c.back,floorY,true,c.wall*2+.127,3.117,true);
}

function treeSeat(ctx,x,z,id){
  const w=3.727,d=3.628,cut=.973;
  const m=joinery(true);
  stoneBorder(m,w,d,cut,createSeededRng(id));
  const h=mound(w,d,cut,id);
  humus(m,w,d,cut,h,0x5c4e3a);
  const y=floorY+h(0,0)-.129;
  markTree(ctx.staticGroup,x,y,z,1.079+.151*(id%3),id%5===1,id%3===0?'peach':null);
  m.solid(0,0,0,.78,5.267,.78,'washe-tree');
  ctx.palaces.landmark(x,floorY,z,0,2.931,'washe-tree-seat',()=>join(m));
}

export function playhouseCourts(ctx,reserve,welcome){
  const kit=ctx.palaces;
  kit.playhouses=playhouses;
  for(const [i,site] of playhouses.entries()){
    const {x,z,name}=site;
    reserve(x,z,38,36);
    welcome(x,z+30,{label:name,yaw:0,scale:.96});
    const deck=kit.landmark(x,floorY,z,0,39,'washe-paving',yard);
    registerWalkablePlatform(deck,{width,z:(front+rear)*.5,depth:front-rear,topY:0,baseY:-.457,exact:true});
    enclose(kit,x,z);
    kit.landmark(x,floorY,z+c.gate,0,10,'washe-gate',()=>entry(site));
    playhouseStage(kit,site);
    kit.landmark(x,floorY,z,0,15.264,'washe-benches',()=>{
      const m=joinery(true);
      for(const mark of seatMarks)bench(m,mark,site);
      return join(m);
    });
    for(const s of signs){
      const u=x+s*c.wing;
      kit.landmark(u,floorY,z+c.wingZ,-s*half,16.277,'washe-gallery',()=>teaWing(site));
      for(const [j,v] of boxSeats.entries()){
        kit.landmark(u,floorY,z+v,0,2.363,'washe-tea-table',()=>teapoy(13*i+j+s*2));
      }
      for(const [j,[dx,dz]] of [[15.943,-16.229],[22.734,-6.896],[22.734,11.281],[21.217,24.392]].entries()){
        treeSeat(ctx,x+s*dx,z+dz,136+i*107+13*j+s);
      }
    }
  }
}
