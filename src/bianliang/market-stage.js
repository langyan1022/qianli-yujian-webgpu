import * as THREE from 'three/webgpu';
import { BENCH_HEIGHT } from '../world/bench-pose.js';
import { architecturalMesh } from './ward-mesh.js';
import { fairDrapery } from './market-cloth.js';
import { counters, PAVING, BOARDS, SEATS, DRUM, TELLER } from './market-plan.js';
import { vendorStall,finishForStall } from './market-wares.js';
import { dark, cedar, bark, brass, grey } from '../world/river-craft.js';

const pi=Math.PI,half=pi/2;
const sides=[-1,1];
const ebony=0x261912,red=0x8f3121,oxblood=0x562018,green=0x295653,sage=0x52807b;
const pine=0x956440,yew=0xb57f4d,light=0xd9b46d;
const cylinder=new THREE.CylinderGeometry(1,1,1,14);
const dowel=new THREE.CylinderGeometry(1,1,1,8);
const dot=new THREE.IcosahedronGeometry(1);
const lathe=(profile,n)=>new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),n);

function bench(m,d,{x,z,w,row}){
  m.frame(x,PAVING,z);
  d.frame(x,PAVING,z);
  const h=BENCH_HEIGHT;
  for(const s of sides){
    m.box(row===1?0x815036:0x78482d,0,h-.047,s*.123,w,.094,.242);
    d.box(dark,0,h-.132,s*.169,w-.332,.073,.061);
    for(const a of [-1,0,1]){
      const u=a*(w*.5-.218);
      m.box(cedar,u,.177,s*.162,.106,.379,.102,-.167*s);
      d.box(bark,u,h-.123,s*.119,.157,.087,.198);
      d.box(dark,u,h+.001,s*.118,.02,.004,.031);
      if(a)d.strut([u,.154,.153*s],[u-.29*a,.326,.153*s],.057,.068,pine);
    }
  }
}

function drum(m,d){
  const {x,z,radius:r,top}=DRUM;
  m.frame(x,BOARDS,z); d.frame(x,BOARDS,z);
  for(const s of sides){
    m.box(dark,0,.054,.226*s,.73,.093,.089);
    d.box(red,.218*s,.084,0,.059,.057,.476);
    for(const a of sides){
      m.box(bark,a*.232,.218,s*.228,.068,.392,.065,0,0,.219*a);
      d.strut([.247*a,.132,s*.226],[.088*a,.359,s*.226],.033,.041,brass);
    }
  }
  m.box(oxblood,0,.336,0,.573,.089,.579);
  m.part(lathe([[.292,.346],[.357,.413],[r,.552],[.357,.729],[.308,.891]],24),red);
  m.part(cylinder,0xc49b65,0,top-.013,0,.322,.026,.322);
  for(const [h,a] of [[.869,.322],[.416,.351],[.454,.365],[.823,.338]]){
    d.part(cylinder,h===.454||h===.823?brass:oxblood,0,h,0,a,.026,a);
  }
  for(let i=0;i<28;i++){
    const t=2*pi*i/28;
    d.part(dot,light,.326*Math.sin(t),.862,.326*Math.cos(t),.013,.013,.013);
  }
  d.part(cylinder,0xb08859,0,top+.0003,0,.167,.002,.167);
  for(const sign of sides)d.part(new THREE.TorusGeometry(.072,.011,5,16),brass,sign*r,.623,0,1,1,1,0,half);
}

function consoleTable(m,d){
  m.frame(TELLER.x,BOARDS,TELLER.z+.508);
  d.frame(TELLER.x,BOARDS,TELLER.z+.508);
  m.box(bark,0,.838,0,1.79,.098,.672);
  m.box(ebony,0,.776,0,1.822,.036,.701);
  m.box(oxblood,0,.692,0,1.646,.141,.509);
  for(const s of sides){
    for(const f of sides){
      m.box(cedar,s*.796,.396,.241*f,.087,.782,.097);
      d.box(dark,s*.796,.055,.241*f,.121,.104,.125);
      d.strut([s*.791,.476,.234*f],[s*.519,.721,.234*f],.061,.055,bark);
    }
    d.box(bark,s*.791,.209,0,.051,.071,.446);
    d.box(brass,0,.716,s*.256,1.53,.023,.013);
  }
  d.box(0x315759,0,.901,0,1.249,.031,.666);
  d.box(0x335e5b,0,.694,.361,1.249,.436,.025);
  d.box(light,0,.509,.376,1.179,.025,.008);
  for(let j=-11;j<=11;j++)d.part(dowel,brass,j*.051,.449,.356,.012,.083,.014);
  for(let j=0;j<3;j++){
    d.box(0xc7b687,.323,.952+.071*j,.013,.354,.063,.245,0,.073*j);
    d.box(green,.323,.985+.071*j,.013,.369,.012,.257,0,.073*j);
  }
  d.box(0x421b16,-.29,.95,-.137,.219,.067,.087,0,.021);
  d.part(lathe([[.057,0],[.077,.042],[.081,.118],[.068,.118],[.064,.063],[.047,.026],[0,.026]],14),0xabbaa6,-.723,.89,0);
}

// Stagger the arms and cantilevered blocks to carry the deep eaves.
function brackets(m,d,x,z,dir,yaw){
  m.frame(x,0,z,yaw);
  d.frame(x,0,z,yaw);
  for(const s of sides){
    m.strut([0,5.397,0],[s*.613,5.93,.048*dir],.107,.159,oxblood);
    d.box(green,s*.39,5.814,.053*dir,.157,.192,.27);
    d.box(sage,s*.407,5.898,.058*dir,.292,.046,.216);
    d.box(red,s*.251,5.733,.21*dir,.119,.098,.567);
  }
  m.box(green,0,5.563,0,.289,.142,.395);
  m.box(red,0,5.678,.229*dir,.169,.11,.767);
  m.box(brass,0,5.755,.484*dir,.172,.042,.18);
  m.box(sage,0,5.823,.484*dir,.573,.091,.179);
  d.box(brass,0,5.933,.52*dir,.296,.08,.236);
}

function stage(m,d){
  for(const seat of SEATS)bench(m,d,seat);
  m.frame(0,0,-10.8);d.frame(0,0,-10.8);
  m.box(bark,0,1.475,0,9.323,.114,6.575);
  for(let j=0;j<28;j++){
    const z=(j-13.5)*.231;
    const tint=[0x855435,0x73472c,0x7c4d30,0x875432,0x774a2d][j%5];
    d.box(tint,0,BOARDS-.031,z,9.274,.062,.227);
  }
  for(const s of sides){
    m.box(grey,0,.388,3.175*s,9.373,.227,.35);
    m.box(0x959183,0,1.319,3.178*s,9.309,.139,.288);
    m.box(dark,0,1.414,3.244*s,9.347,.084,.177);
    for(let i=-4;i<=4;i++){
      d.box(0x7b7267,1.027*i,.897,3.192*s,.967,.582,.074);
      d.box(0x504e46,1.027*i,.897,3.235*s,.797,.442,.033);
      d.box(0x716d5e,1.027*i,.897,3.263*s,.748,.388,.046);
      d.box(0x9d9586,1.027*i,.897,3.287*s,.218,.218,.049,0,0,pi/4);
      d.part(cylinder,grey,1.027*i,.897,3.333*s,.075,.048,.075,half);
    }
    for(const x of [-4.096,4.096]){
      m.part(cylinder,red,x,3.612,s*2.784,.164,3.988,.164);
      m.part(cylinder,grey,x,1.686,s*2.784,.235,.214,.235);
      for(const [y,w,h,c] of [[1.828,.197,.123,dark],[1.918,.172,.046,brass],[4.974,.181,.054,brass],[5.207,.208,.299,oxblood]])
        d.part(cylinder,c,x,y,s*2.784,w,h,w);
    }
    m.box(oxblood,0,5.314,s*2.784,8.612,.358,.293);
    m.box(oxblood,4.096*s,5.314,0,.298,.358,5.673);
    m.box(green,0,5.991,s*3.182,9.321,.133,.18);
    m.box(green,4.59*s,5.991,0,.192,.133,6.616);
    for(const v of [-1,1]){
      d.box(brass,0,5.384+.079*v,s*2.937,8.271,.023,.031);
      d.box(brass,4.244*s,5.384+.079*v,0,.034,.023,5.61);
      m.box(red,4.096*s,1.987+v*.331,-.34,.118,.095,4.562);
      d.box(ebony,4.096*s,2.37,-.34,.143,.05,4.621);
    }
    for(let j=0;j<15;j++)d.box(oxblood,4.096*s,1.972,-2.47+j*.302,.073,.673,.071);
    for(let j=0;j<2;j++){
      d.part(dowel,brass,s*3.515,2.999+.061*j,2.677,.189,.049,.172);
      d.part(dowel,light,s*3.374,2.771,2.819,.017,.445,.017);
    }
    d.part(dot,brass,s*3.378,2.521,2.823,.053,.063,.05);
    d.part(dowel,0xbf7027,s*3.378,2.351,2.823,.046,.259,.039);
  }
  m.box(ebony,0,6.031,0,8.408,.096,5.703);
  for(let j=-10;j<=10;j++){
    d.box(0x63412e,j*.416,5.976,0,.095,.107,6.41);
    if(!(j%3))d.box(bark,j*.416,5.862,0,.144,.196,5.771);
  }
  m.box(bark,0,3.437,-2.78,8.269,3.789,.194);
  m.box(oxblood,0,5.701,-2.791,8.11,.52,.12);
  m.box(0x27302d,0,3.587,-2.653,5.856,2.992,.089);
  for(const s of sides){
    d.box(brass,s*2.84,3.587,-2.593,.044,2.851,.046);
    d.box(brass,0,3.587+1.416*s,-2.591,5.676,.044,.048);
    d.box(ebony,s*3.443,3.672,-2.638,.753,2.743,.145);
    for(let i=-8;i<=8;i++)for(const a of sides){
      d.box(cedar,s*3.443,3.672+.141*i,-2.54+a*.016,.747,.034,.033,0,0,.396*a);
    }
  }
  m.box(ebony,0,5.576,3.324,2.807,.897,.135);
  for(const s of sides){
    d.box(brass,0,5.576+s*.414,3.403,2.752,.035,.05);
    d.box(brass,s*1.348,5.576,3.403,.038,.828,.05);
    d.box(red,s*.815,5.879,3.092,.098,.213,.639);
    d.strut([s*.815,5.216,2.782],[s*.815,5.471,3.319],.109,.126,oxblood);
    for(let j=-3;j<=3;j++)brackets(m,d,4.096*j/3,-10.8+s*2.784,s,0);
    for(let j=-1;j<=1;j++)brackets(m,d,4.096*s,-10.8+1.389*j,s,half);
    m.frame(0,0,-10.8);d.frame(0,0,-10.8);
  }
  drum(m,d);
  consoleTable(m,d);
}

export function marketKit(key){
  const body=architecturalMesh(),small=architecturalMesh(finishForStall);
  const day=architecturalMesh(finishForStall),night=architecturalMesh(finishForStall);
  const items=counters(key);
  if(!items.length)return;
  for(const stall of items)vendorStall(body,small,stall,day,night);
  const square=key==='marketPlaza';
  if(square)stage(body,small);
  return {body:body.finish(),wares:small.finish(),silk:fairDrapery(items,square),
    day:day.finish(),night:night.finish()};
}
