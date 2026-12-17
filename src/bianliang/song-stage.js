import * as T from 'three/webgpu';
import {joinery,PI,half,signs,ink,brass,gum,cedar,STONE,PAINT,METAL,CLOTH} from '../world/landmark-joinery.js';
import {batch,rib,TILE_PITCH,TILE_RUN} from '../world/roof-carpentry.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {nameBoard} from './palace-timber.js';
import {swag} from './wine-drapery.js';
import {hang,musicBeam} from './music-gate.js';

const {sin,cos,abs,ceil}=Math;
const c=cos(PI/8),s=sin(PI/8),r=7.65,pitch=PI/4;
const red=0x923121,teal=0x265c56,deep=0x203d3c,wheat=0xccac6e;
const beam=new T.CylinderGeometry(.957,1,1,18);
const octagon=new T.CylinderGeometry(1,1,1,8,1,false,PI/8);
const disc=new T.CylinderGeometry(1,1,1,24);
const pearl=new T.SphereGeometry(1,12,8);

function ring(m,rad,y,h,color,finish=0){
  m.part(octagon,color,0,y,0,rad,h,rad,0,0,0,finish);
}

// Each field is a ruled surface between adjacent hips. The height
// profile is steep at the crown, flattens near the edge and turns up
// at the corners. Both the rib and soffit sample the same curve.
function parasol(m,y,inside,edge,rise,turnUp,tone){
  const field=batch(),under=batch(),caps=batch(),drip=batch(),trim=batch();
  const sample=(a,t,u,lift=0)=>{
    const rad=inside+(edge-inside)*t;
    const tip=turnUp*abs(u)**3.42*t**3.164;
    const h=y+rise*(1-t)**1.829+tip+.078*t**8;
    return [rad*(c*sin(a)+s*u*cos(a)),h+lift,rad*(c*cos(a)-s*u*sin(a))];
  };
  for(let i=0;i<8;i++){
    const a=i*pitch;
    const cuts=ceil(edge*2*s/TILE_PITCH);
    const course=(j,k,dy)=>{
      const t=j/15,u=k/14-1;
      return [...sample(a,t,u,dy),(u+1)*cuts/96,t*(edge-inside)/(16*TILE_RUN)];
    };
    field.strip(15,28,(j,k)=>course(j,k,0),true);
    under.strip(15,28,(j,k)=>course(j,k,-.183));
    trim.strip(1,32,(j,k)=>sample(a,1,k/16-1,-.073-j*.174));
    const knots=Array.from({length:21},(_,j)=>sample(a,j/20,1,.026));
    rib(caps,knots,.151,.119);
    for(let j=0;j<cuts;j++){
      const u=2*(j+.5)/cuts-1;
      const pos=sample(a,1,u,-.051);
      const rad=TILE_PITCH*.366;
      drip.strip(2,7,(l,k)=>{
        const b=k*2*PI/7;
        const x=l===2?.0003:cos(b)*rad,z=l===0?-.132:.047;
        return [pos[0]+x*cos(a)+z*sin(a),pos[1]+(l===2?0:sin(b)*rad),pos[2]+z*cos(a)-x*sin(a)];
      });
      if(j%2===0){
        const p=sample(a,.699,u,-.247),q=sample(a,1,u,-.255);
        m.strut(p,q,.106,.126,cedar);
        m.strut(sample(a,.233,u,-.253),p,.101,.109,ink);
      }
    }
    const tail=sample(a,1,1,.037);
    const tip=lift=>[tail[0]+sin(a+PI/8)*lift*.342,tail[1]+lift,tail[2]+cos(a+PI/8)*lift*.342];
    m.strut(tip(-.071),tip(.434),.193,.159,deep);
    m.part(pearl,0x98815a,...tip(.446),.11,.161,.11,0,0,0,METAL);
    const cord=sample(a,.969,1,-.192);
    m.box(ink,cord[0],cord[1]-.216,cord[2],.026,.448,.026);
    m.part(beam,0x916c3b,cord[0],cord[1]-.47,cord[2],.106,.182,.106,0,0,0,METAL);
    m.part(pearl,brass,cord[0],cord[1]-.619,cord[2],.045,.101,.045,0,0,0,METAL);
  }
  m.surface(field.finish(),tone,true);
  m.surface(under.finish(),0x4c3225);
  m.surface(trim.finish(),0x4f3023);
  m.surface(caps.finish(),0x2d4946,false,1,STONE);
  m.surface(drip.finish(),0x323e3a,false,1,STONE);
}

function ceiling(m){
  // Nested octagons rise towards a painted lotus instead of a flat lid.
  ring(m,7.758,6.893,.151,ink);
  for(let i=0;i<8;i++){
    const a=i*pitch;
    m.frame(sin(a)*c*r,0,cos(a)*c*r,a);
    for(const sign of signs){
      m.strut([sign*2.746,6.069,0],[sign*1.679,6.35,-3.56],.257,.301,red);
      m.strut([sign*2.568,6.283,-.388],[sign*1.277,6.496,-3.488],.143,.138,cedar);
    }
    for(const [dist,y,h,color] of [[1.276,6.433,.233,cedar],[2.451,6.489,.261,teal],
      [3.324,6.563,.326,red],[4.139,6.675,.317,deep]]){
      m.box(color,0,y,-dist,(c*r-dist)*s*2/c+.193,h,.184);
      m.box(wheat,0,y-h*.5,-dist,(c*r-dist)*s*2/c-.021,.029,.071,PAINT);
    }
    for(let j=-6;j<=6;j++){
      const x=j*.411;
      m.strut([x,6.751,-.171],[x*.396,6.754,-4.24],.076,.089,cedar);
    }
    m.reset();
  }
  ring(m,2.841,6.751,.137,teal,PAINT);
  for(let i=0;i<32;i++){
    const a=i*PI/16,rad=i%2?1.929:1.441;
    m.part(pearl,i%2?0xba8646:0xc19e60,rad*sin(a),6.64,rad*cos(a),
      .191,.052,i%2?.674:.844,0,a,0,PAINT);
  }
  m.part(disc,0xc89c53,0,6.602,0,.542,.126,.542,0,0,0,PAINT);
  m.part(pearl,0x9f4936,0,6.509,0,.354,.16,.354,0,0,0,PAINT);
}

function crown(m){
  // The lowest tile sits above the tallest rafter even midway along a
  // straight eave. Keep the crown at 8.524 m where it meets the drum.
  parasol(m,6.759,3.413,10.357,1.765,.758,0x3d524f);
  ring(m,3.758,8.461,.238,deep);
  ring(m,3.436,9.036,1.153,0x4c281e);
  for(let i=0;i<8;i++){
    const a=i*pitch;
    m.frame(sin(a)*c*3.512,0,cos(a)*c*3.512,a);
    m.screen(0,9.014,.023,2.216,.791,0xc2975c,.06);
    m.box(red,1.318,9.051,.022,.217,1.436,.244);
    m.bracket(0,9.698,.031,red,teal);
    m.bracket(-1.336,9.703,.033,red,teal);
    m.box(teal,0,9.559,.039,2.765,.227,.341,PAINT);
    m.reset();
  }
  ring(m,4.33,9.907,.19,ink);
  parasol(m,9.781,.296,5.83,3.026,.646,0x385551);
  for(const [y,rad,h,t] of [[12.746,.527,.203,deep],[12.936,.42,.186,brass],
    [13.136,.303,.246,0x684c2e],[13.636,.181,.917,brass]]){
    m.part(disc,t,0,y,0,rad,h,rad,0,0,0,METAL);
  }
  m.part(pearl,0xb09156,0,13.601,0,.375,.395,.375,0,0,0,METAL);
  m.part(new T.ConeGeometry(.143,.587,12),brass,0,14.279,0,1,1,1,0,0,0,METAL);
}

function carpet(m){
  // The central carpet is already a walkable 24-sided plinth. Keep the
  // woven borders under the 4 mm sole clearance of the dance shoes.
  const mat=(a,b,y,tone)=>{
    const ring=new T.RingGeometry(a,b,96);
    m.part(ring,tone,0,y,0,1,1,1,-half,0,0,CLOTH);
  };
  mat(.004,4.819,.0268,0x77292a);
  for(const [a,b,tone] of [[4.071,4.727,0x492824],[4.66,4.714,0xb58952],[4.191,4.249,0xb58952],
    [3.976,4.011,0xb88657],[3.921,3.94,0xb88657],[1.603,1.662,0xb88657],[.266,.387,0xc19964]])
    mat(a,b,.0279,tone);
  const thread=new T.PlaneGeometry(1,1);
  for(let i=0;i<96;i++){
    const a=i*PI/48;
    m.frame(0,0,0,a);
    m.part(thread,i%2?0xb59259:0x9d5442,0,.0286,4.449,.158,.158,1,-half,0,PI/4,CLOTH);
    if(i%4===0){
      m.part(pearl,i%8?0xa56940:0xa68359,0,.0275,1.037,.097,.00165,.469,0,0,0,CLOTH);
      for(const u of signs)m.part(pearl,0xa87345,u*.079,.0277,3.72,.055,.00182,.177,0,u*.46,0,CLOTH);
    }
    m.reset();
  }
}

function waterTheatre(){
  const m=joinery(true),{box}=m;
  const plan={label:'霓裳露臺',red,d:2*r*c};
  carpet(m);
  for(let i=0;i<8;i++){
    const a=i*pitch,x=r*sin(a+PI/8),z=r*cos(a+PI/8);
    const pos=(g,tone,height,radius,h,finish=0)=>
      m.part(g,tone,x,height,z,radius,h,radius,0,0,0,finish);
    box(0x7b7162,x,.107,z,.793,.216,.793,STONE);
    pos(octagon,0xa19380,.248,.412,.137,STONE);
    pos(disc,0x806f5a,.366,.338,.129,STONE);
    pos(beam,red,3.201,.254,5.612);
    for(const y of [.467,.562,4.861,5.307])pos(disc,0xb7904c,y,.264,.048,METAL);
    m.frame(sin(a)*c*r,0,cos(a)*c*r,a);
    const width=2*r*s;
    musicBeam(m,width,5.668,0,3);
    box(0x564531,0,6.311,.163,width+.193,.284,.317);
    box(0xbc9864,0,5.427,.038,width+.237,.059,.254,PAINT);
    for(const k of signs){
      m.strut([k*(r*s-.146),4.585,0],[k*(r*s-1.19),5.551,0],.193,.14,red);
      m.strut([k*(r*s-.155),5.114,.051],[k*(r*s-.876),5.559,.051],.105,.081,teal);
      const u=k*1.971;
      box(cedar,u,5.868,.511,.139,.14,1.482);
      hang(m,u,5.862,1.114,.234,.434);
    }
    if(i%4!==0){
      // The six turned rails are resolved below as oriented boxes.
      box(0x735e4c,0,.096,.071,width-.402,.173,.251,STONE);
      for(const y of [.246,.728,.929])box(y>.89?gum:red,0,y,.075,width-.324,.098,.133);
      for(let j=-8;j<=8;j++)box(red,j*.285,.527,.072,.065,.59,.06);
      for(const k of signs){
        box(red,k*1.409,.569,.081,.133,.983,.14);
        box(brass,k*1.409,1.061,.084,.149,.037,.169,METAL);
      }
    }
    if(!i){
      nameBoard(m,plan,0,5.661,.338,3.285,.858);
      swag(m,0,5.118,.239,3.726,.565,0x7e302a);
    }else{
      swag(m,0,5.396,.239,width-.218,i%2?.748:.889,i%2?0x28625c:0x8d3024);
    }
    m.reset();
  }
  ceiling(m);
  crown(m);
  return {geometry:m.finish(),site:m.site,plan};
}

export function songStage(ctx,x,y,z){
  ctx.palaces.landmark(x,y,z,0,11.02,'jiaofangsi-octagonal-stage',waterTheatre);
  function block(a,b,h,w,d,height,yaw,tag){
    pushAlignedOrObbCollider(ctx.colliders,{ox:x+a,oz:z+b,ly0:y+h,w,d,h:height,yaw,tag});
  }
  for(let i=0;i<8;i++){
    const a=i*pitch;
    block(r*sin(a+PI/8),r*cos(a+PI/8),-.03,.794,.794,6.81,0,'stage-column');
    if(i%4!==0)
      block((c*r+.075)*sin(a),(c*r+.075)*cos(a),-.11,2*s*r-.52,.216,1.151,a,'stage-rail');
    block(c*r*sin(a),c*r*cos(a),5.123,2*s*r,.47,1.659,a,'stage-lintel');
  }
  // Four overlapping rectangles fill the octagon exactly. Several
  // decreasing footprints leave the air beside the upper eaves clear.
  for(const [rad,a,b] of [[10.343,6.352,7.512],[7.74,7.486,8.384],[3.599,8.381,9.795],
    [5.741,9.509,10.442],[3.896,10.436,11.568],[1.836,11.563,12.88],[.508,12.876,14.58]]){
    for(let i=0;i<4;i++)block(0,0,a,2*s*rad,2*c*rad,b-a,i*pitch,'stage-roof');
  }
}
