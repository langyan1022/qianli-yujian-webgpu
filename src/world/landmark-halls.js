import * as THREE from 'three/webgpu';
import {batch,TILE_PITCH,TILE_RUN} from './roof-carpentry.js';
import {
  STONE,LIME,PAINT,METAL,CLOTH,ash,slate,chalk,lime,ink,cedar,oak,gum,red,jade,brass,signs,half,PI,
} from './landmark-joinery.js';

const {tan,cos,sin}=Math;
const bronze=0x79613a;

export function greatHall(b,grand){
  const w=grand?15.915:9.168,d=grand?9.732:6.511;
  const floor=grand?1.326:.833,height=grand?4.749:4.221;
  const bays=grand?5:3,tone=grand?red:0x704633;
  b.dais(0,floor,0,w+2.793,d+2.675);
  b.steps(0,floor,d*.5+1.316,grand?4.348:3.478,grand?6:4,.289);
  b.room(0,0,floor,w,d,height,bays,{tone:chalk,beams:tone,trim:jade,sides:3,redDoors:true});
  for(const s of signs){
    const z=s*(d*.5+.927);
    b.wall({x:0,z,y:floor,h:height-.09,w:w+1.743,bays,open:true,beams:tone,trim:jade,turn:s>0?0:PI});
    b.wall({x:s*(w*.5+.879),z:0,y:floor,h:height-.114,w:d*.662,bays:2,
      open:true,beams:tone,trim:jade,turn:s*half});
    for(let j=0;j<bays;j++)if(j!==(bays-1)/2){
      const spacing=(w+1.743)/bays;
      b.rail((j+.5-bays/2)*spacing,floor,z,spacing,tone);
    }
    b.light(s*(w/bays*.5+.448),floor+height-1.326,z-.107*s,.239);
  }
  if(grand){
    b.canopy(0,floor+height-.092,0,w+.041,d+.055,2.131,0x42504e);
    b.room(0,0,floor+height,w-.061,d-.061,2.753,bays,{tone:0xa77949,beams:red,trim:jade,
      door:false,sides:3,windows:0xd1a566});
    b.roof(0,8.716,0,19.526,13.214,3.031,{tone:0x475a57});
    if(b.near)for(const s of signs){
      for(let j=-2;j<=2;j++){
        const z=s*(d*.5+.498);
        b.bracket(j*3.155,8.278,z,red,jade);
        b.box(brass,j*3.152,8.042,s*(d*.5+.046),1.153,.051,.046,METAL);
      }
    }
  }else{
    b.roof(0,4.942,0,12.456,9.963,2.976,{tone:slate});
  }
}

export function arcade(b){
  b.dais(0,.546,-.251,16.673,8.016);
  b.room(0,-1.704,.563,13.814,4.044,3.226,5,{tone:chalk,beams:gum,trim:jade});
  b.roof(0,3.579,-1.591,16.139,6.672,1.774);
  for(const s of signs){
    b.room(6.722*s,2.327,.548,2.235,3.747,2.692,1,{door:false,plain:true});
    b.roof(6.722*s,3.127,2.317,3.581,5.581,1.128,{gable:true,turn:half,edge:false,end:.957});
    b.light(s*2.009,2.663,2.079);
  }
  b.wall({x:0,z:2.196,y:.546,h:2.793,w:10.734,bays:5,open:true,trim:jade});
  b.canopy(0,3.361,.287,11.913,2.743,1.216);
  b.steps(0,.541,3.763,2.861,3,.292);
}

export function pavilion(b){
  b.dais(0,.98,-.816,9.617,9.541);
  b.steps(0,.983,3.934,3.247,5,.327);
  b.room(0,-1.339,.983,7.321,6.012,3.216,3,{open:true,trim:jade});
  b.roof(0,4.011,-1.319,11.144,9.985,2.039,{tone:0x425356});
  for(const s of signs){
    b.rail(s*2.766,.987,3.315,2.583);
    b.rail(s*2.766,.987,-5.076,2.583);
    for(const z of [3.309,-5.071])b.post(s*4.253,z,.987,1.033,.107,cedar);
    b.frame(s*4.256,.99,-.88,s*half);
    b.rail(0,0,0,8.368);
    b.reset();
    b.light(s*3.583,3.011,1.152);
  }
  b.solid(0,.968,-1.293,2.339,.852,1.247,'table');
  for(const s of signs)b.solid(s*3.119,.975,-1.293,.533,.526,4.235,'seat');
  if(!b.near)return;
  for(const s of signs){
    b.box(cedar,s*3.119,1.438,-1.293,.533,.119,4.235);
    for(const z of [.31,-2.845])b.box(ink,s*3.129,1.199,z,.363,.481,.126);
  }
  b.box(oak,0,1.768,-1.293,2.339,.127,1.247);
  for(const i of signs)for(const j of signs)b.box(gum,i*.971,1.374,-1.293+j*.454,.109,.766,.109);
  for(let j=0;j<3;j++)b.box(j%2?lime:0xb3976d,.177*j-.131,1.866+j*.052,-1.166,.56,.049,.405,CLOTH,0,.28*j);
}

export function stage(b){
  b.dais(0,1.327,-.541,8.575,7.782);
  b.steps(0,1.334,3.317,2.797,6,.24);
  b.room(0,-2.432,1.327,7.594,2.761,3.618,3,{beams:red,redDoors:true,trim:jade});
  b.wall({x:0,y:1.339,z:2.784,w:7.639,h:3.676,bays:1,open:true,beams:red,trim:jade});
  b.box(red,0,4.637,2.912,7.841,.341,.327,PAINT);
  for(const s of signs){
    b.frame(s*3.788,1.327,.817,s*half);
    b.rail(0,0,0,4.097,red,.797);
    b.box(red,0,3.396,0,4.133,.393,.283,PAINT);
    b.reset();
    b.light(s*3.243,3.969,2.967,.203);
    if(b.near)for(let i=0;i<6;i++){
      const u=i*.218;
      b.box(i%2?0xa3422a:0x823326,s*(3.483-u),3.388+.049*i,-.62-.08*(i%2),
        .319,2.831-.097*i,.151,CLOTH,0,0,-s*.109);
      b.box(brass,s*(3.353-u),2.112+.095*i,-.51-.08*(i%2),.273,.062,.043,PAINT);
    }
  }
  b.roof(0,4.926,-.326,10.025,9.014,2.328);
}

export function archway(b){
  const {post,box,bracket,roof}=b;
  for(const s of signs){
    for(const [u,h] of [[2.426,6.798],[4.821,4.692]]){
      const x=s*u;
      box(0x65675f,x,.127,0,.979,.917,1.691,STONE);
      box(ash,x,.644,0,.82,.348,1.317,STONE);
      post(x,0,.789,h-.696,.246,red);
      b.solid(x,-.422,0,.94,1.899,1.652,'foot');
      box(ash,x,1.2,0,.63,.766,.709,STONE);
      for(const j of signs){
        if(b.near)b.strut([x,.376,1.032*j],[x,2.168,.193*j],.19,.25,oak);
        b.frame(x,h,0,j>0?0:PI);
        bracket(0,-.308,.176,red,jade);
      }
      b.reset();
    }
    const x=3.624*s;
    box(cedar,x,4.403,0,2.542,.377,.416);
    box(jade,x,4.079,0,2.235,.256,.226,PAINT);
    box(ink,x,3.377,0,2.362,.125,.257);
    b.solid(x,3.308,0,2.39,1.294,.415,'lintel');
    if(b.near)for(let i=-4;i<=4;i++)box(red,x+.197*i,3.674,0,.051,.549,.079,PAINT);
    roof(x,4.832,0,4.242,3.086,1.519,{tone:0x43716b,edge:false});
    b.light(s*2.886,2.713,.409);
  }
  box(red,0,4.935,0,5.526,.373,.346,PAINT);
  b.solid(0,4.737,0,5.526,1.953,.391,'lintel');
  box(jade,0,5.676,0,4.651,1.186,.291,PAINT);
  box(0x41271f,0,5.789,0,3.305,.986,.371);
  box(red,0,6.562,0,5.866,.41,.418,PAINT);
  for(const s of signs){
    if(b.near){
      box(brass,0,5.791+.428*s,0,3.252,.051,.398,METAL);
      box(brass,1.592*s,5.798,0,.054,.826,.398,METAL);
      b.strut([s*1.568,4.896,0],[s*2.467,3.851,0],.178,.19,red);
      bracket(s*1.236,6.408,.182,red,jade);
    }
  }
  roof(0,6.877,0,7.854,5.152,2.277,{tone:0x426a63});
}

// Eight equal faces meet on the hip rafters. The tile lay follows the
// sloping face in metres, including the lift towards the corner bells.
function pagodaEave(b,r,y,spire){
  const rows=b.near?6:3,n=b.near?10:4;
  const t=tan(PI/8),reach=r+1.186;
  const start=spire?.047:r-.084,fall=spire?2.009:.891;
  const tile=batch(),frame=batch(),edge=batch();
  const point=(u,v)=>{
    const d=start+(reach-start)*u,x=t*d*v;
    return [x,y+fall*(1-u)**1.59+.246*u*u*v**4,d,x/(48*TILE_PITCH),u*(reach-start+fall*.27)/(16*TILE_RUN)];
  };
  tile.strip(rows,n,(i,j)=>point(i/rows,2*j/n-1),true);
  frame.strip(rows,n,(i,j)=>{
    const [x,h,z]=point(i/rows,2*j/n-1);
    return [x,h-.179,z];
  });
  edge.strip(2,n,(i,j)=>{
    const [x,h,z]=point(1,2*j/n-1);
    return [x,h-.09*i,z+(i===1?.067:0)];
  });
  const skin=tile.finish(),soffit=frame.finish(),fascia=edge.finish();
  const bell=new THREE.CylinderGeometry(.042,.087,.116,8);
  for(let j=0;j<8;j++){
    b.frame(0,0,0,j*PI/4);
    b.surface(skin,slate,true);
    b.surface(soffit,ink);
    b.surface(fascia,0x56605b,false,1,STONE);
    const [x,h,z]=point(1,1);
    if(b.near){
      for(let i=0;i<rows;i++){
        const a=point(i/rows,1),c=point((i+1)/rows,1);
        b.strut([a[0],a[1]+.031,a[2]],[c[0],c[1]+.031,c[2]],.135,.143,0x656d65);
      }
      b.strut([x,h+.028,z],[x*1.055,h+.254,z*1.056],.117,.117,slate);
      b.box(bronze,x,h-.255,z,.025,.221,.024,METAL);
      b.part(bell,brass,x,h-.383,z,1,1,1,0,0,0,METAL);
    }
  }
  b.reset();
}

export function pagoda(b){
  const drum=new THREE.CylinderGeometry(1,1,1,8).toNonIndexed();
  drum.computeVertexNormals();
  function tier(y,r,h,col,finish){
    const radius=r/cos(PI/8);
    b.part(drum,col,0,y,0,radius,h,radius,0,PI/8,0,finish);
  }
  b.floor(0,.694,0,9.017,9.017);
  if(b.near)b.site.floors[0].octagon=true;
  b.solid(0,.517,0,6.664,21.122,6.664);
  tier(-.747,4.408,2.691,0x68685d,STONE);
  tier(.617,4.512,.153,ash,STONE);
  b.steps(0,.69,4.481,2.591,4,.301);
  for(let k=0;k<7;k++){
    const r=3.253-.226*k,y=.688+3.094*k;
    const span=2*tan(PI/8)*r;
    tier(y+1.63,r,3.336,k%2?0xc9b99b:chalk,LIME);
    tier(y+.173,r+.13,.323,k?red:ash,k?PAINT:STONE);
    tier(y+2.594,r+.23,.247,red,PAINT);
    if(b.near)tier(y+2.371,r+.153,.159,jade,PAINT);
    for(let j=0;j<8;j++){
      const theta=j*PI/4;
      b.frame(r*sin(theta),y,r*cos(theta),theta);
      b.box(red,span*.5,1.419,0,.223,2.322,.228,PAINT);
      if(k===0&&j%2===0)b.portal(0,0,.104,1.917,2.269,gum,true);
      else if(b.near)b.screen(0,1.49,.04,span*.537,1.254,0xbe944e);
      else b.box(gum,0,1.49,.047,span*.537,1.254,.096);
      if(b.near)b.bracket(span*.5,2.753,.052,red,jade);
    }
    b.reset();
    pagodaEave(b,r,y+2.641,k===6);
    if(b.near)b.site.roofs.push([0,0,(r+1.186)*1.937,(r+1.186)*1.937,y+2.641,k===6?1.941:.859]);
  }
  tier(23.965,.458,.375,bronze,METAL);
  const finial=new THREE.CylinderGeometry(.044,.162,2.471,12);
  b.part(finial,bronze,0,25.252,0,1,1,1,0,0,0,METAL);
  for(let i=0;i<(b.near?9:4);i++)tier(24.193+i*(b.near?.194:.412),.423-i*(b.near?.033:.07),.09,brass,METAL);
  b.part(new THREE.SphereGeometry(.139,10,7),brass,0,26.113,0,1,1.33,1,0,0,0,METAL);
}
