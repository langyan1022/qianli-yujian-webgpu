import * as THREE from 'three/webgpu';
import {flowerStand} from './flower-seller.js';
import { TABLE } from './market-plan.js';
import { boothRise, umbrellaY } from './market-cloth.js';
import { cedar, bark, dark, brass } from '../world/river-craft.js';

const {PI,sin,cos}=Math;
const half=PI/2;
const reed=0xb3854d,twig=0x75411e,pale=0xd3af77,chestnut=0x8c522a;
const green=0x485541,china=0xb1ba9f,jade=0x63968d,cream=0xe3d3ac;
const gold=0xd9a256,orange=0xc66b21;
const rod=new THREE.CylinderGeometry(1,1,1,18);
const stalk=new THREE.CylinderGeometry(1,1,1,6);
const band=new THREE.CylinderGeometry(1,1,1,16,1,true);
const fruit=new THREE.SphereGeometry(1,9,7);
const fleck=new THREE.IcosahedronGeometry(1);
const ball=new THREE.SphereGeometry(1,17,11);
const loop=new THREE.TorusGeometry(1,.14,4,12);
const curve=profile=>new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),20);
const tray=curve([[.17,0],[.224,.064],[.246,.165],[.234,.169],[.213,.09],[.176,.02]]);
const bun=curve([[0,0],[.079,0],[.082,.047],[.054,.082],[.022,.096],[.018,.107],[0,.101]]);
const bowl=curve([[0,0],[.052,0],[.055,.021],[.093,.039],[.123,.118],[.114,.119],[.09,.051],[.052,.033],[0,.028]]);
const jar=curve([[0,0],[.085,0],[.102,.047],[.124,.233],[.113,.315],[.068,.34],[.061,.38],[.072,.386],[.061,.4],[0,.392]]);
const porcelainColors=new Set([china,jade,0x3f302a,0x7d4629,0x744326]);
export function finishForStall(g,hex){
  if(g===bowl||g===jar||g===bottle||g===loop||porcelainColors.has(hex)||glaze.includes(hex))return 2;
  return g===ball||g===fruit||g===fleck||g===bun||g===tray?1:0;
}
const fan=[0x972c24,0x3d5d5b,0x996e32,0x7b4527];

function bales(m,rows=3){
  for(const s of [-1,1]){
    const dyes=s===1?
      [0x764151,0x546948,0x9a4e39,0xd3b06b,0xa0513b,0x704445]:
      [0xba6732,0x75282c,0xe1bd8b,0x436460,0x9a3d34,0x40536e];
    const z=.423-.119*s;
    const u=s*.867;
    m.box(bark,u,.035,z,.842,.07,1.033);
    for(let j=0;j<rows;j++)for(let i=0;i<3-j;i++){
      const x=u+(i-1+j*.5)*.247,y=.187+j*.214,h=1.018+.075*cos(7*s+i+2*j);
      m.part(rod,dyes[i+3*j-j*(j-1)/2],x,y,z,.119,h,.119,half);
      for(const n of [-1,1]){
        m.part(band,n===s?brass:pale,x,y,z+n*.34,.121,.024,.121,half);
        m.part(stalk,twig,x,y,z+n*h*.5,.049,.068,.049,half);
        m.part(stalk,dark,x,y,z+n*(h*.5+.034),.032,.003,.032,half);
      }
    }
  }
  for(const s of [-1,1])for(let j=0;j<3;j++){
    const x=s*(.814+.058*cos(j)),z=-.647;
    m.box(fan[(j+(s>0?2:0))%4],x,.054+j*.097,z,1.047,.107,.588,0,.048*sin(j));
    m.box(pale,x,.054+j*.097,z,.076,.112,.623,0,.048*sin(j));
  }
  for(let j=0;j<7;j++){
    m.part(rod,j%2?gold:0xe4c495,(j-3)*.085,.034,.678,.039,.601,.039,half);
  }
}

function porcelain(m,x,z,n,color,tea=false){
  for(let j=0;j<n;j++)m.part(bowl,color,x,.036*j,z);
  if(tea)m.part(rod,0x744326,x,.092,z,.105,.003,.105);
}

function teaHouse(m){
  m.box(dark,.758,.033,.214,1.227,.066,1.093);
  for(let i=0;i<9;i++)m.box(chestnut,.758,.072,.214+(i-4)*.117,1.18,.032,.098);
  for(const [x,z] of [[.485,.483],[1.111,.171],[.81,.512],[.445,.058]]){
    m.part(bowl,china,x,.091,z,.742,.742,.742);
    m.part(rod,0x7d4629,x,.157,z,.077,.003,.077);
  }
  for(const s of [-1,1]){
    const x=s<0?-.701:.802, z=s<0?.407:-.618;
    m.part(ball,jade,x,.168,z,.221,.169,.221);
    m.part(loop,jade,x+.21,.212,z,.126,.147,.175);
    m.part(rod,jade,x-.215,.246,z,.056,.244,.057,0,0,.843);
    m.part(rod,green,x-.31,.327,z,.035,.003,.035,0,0,.843);
    m.part(rod,china,x,.32,z,.115,.029,.115);
    m.part(ball,jade,x,.353,z,.033,.036,.032);
  }
  for(let i=0;i<5;i++){
    const x=-1.283+i*.266,z=-.717+.053*cos(i*12.768);
    m.part(jar,i%3?0x41291e:jade,x,0,z);
    m.part(rod,reed,x,.406,z,.044,.02,.044);
  }
  for(const z of [.174,.537])porcelain(m,-1.25,z,z>.2?3:5,z>.2?china:jade);
  for(let j=0;j<4;j++){
    m.part(rod,j%2?pale:reed,-.194,.037+j*.068,.619,.189,.066,.189);
    m.box(0x803020,-.194,.277,.619,.087,.019,.371);
  }
  porcelain(m,1.289,-.704,4,jade);
}

function steamers(m){
  for(const [x,z,n,open] of [[-.96,.55,3,true],[-.207,.54,1,true],[.817,.408,2,true],[-.883,-.416,3,false]]){
    for(let i=0;i<n;i++){
      const y=i*.158;
      m.part(rod,pale,x,y+.027,z,.351,.052,.351);
      m.part(band,i%2?reed:pale,x,y+.096,z,.343,.134,.343);
      for(const d of [.016,.139])m.part(band,chestnut,x,y+d,z,.353,.013,.353);
      for(const s of [-1,1])m.box(reed,x+s*.358,y+.114,z,.049,.067,.122);
    }
    const t=.158*n;
    if(open){
      m.part(rod,reed,x,t-.05,z,.34,.014,.34);
      for(let i=0;i<7;i++){
        const angle=PI*i/3,r=i===6?0:.207;
        const a=x+r*cos(angle),c=z+r*sin(angle);
        m.part(bun,i%3===2?0xe2c599:cream,a,t-.045,c);
        for(let j=0;j<3;j++)m.part(fleck,pale,a+.021*cos(j*2.1),t+.043,c+.021*sin(j*2.1),.011,.008,.012);
      }
    }else{
      m.part(rod,pale,x,t+.024,z,.363,.067,.363);
      m.part(loop,twig,x,t+.066,z,.107,.074,.128);
    }
  }
  for(const x of [.484,.804,1.128])porcelain(m,x,-.611,3+Math.round(x*2),x<.6?china:jade);
  m.part(jar,bark,-.219,0,-.573);
  m.part(jar,0x3f302a,.095,0,-.614,.817,.846,.829);
}

function produce(m){
  const tones=[orange,0xc5a445,0xa93a27,0x809442,0x627035];
  for(let i=0;i<5;i++){
    const x=(i-2)*.576,z=.537+.077*cos(i*3);
    m.part(tray,reed,x,0,z);
    for(const y of [.047,.091,.162])m.part(band,twig,x,y,z,.206+y*.274,.018,.206+y*.274);
    m.part(rod,chestnut,x,.113,z,.23,.016,.23);
    for(let j=0;j<14;j++){
      const r=j<8?.157:j<13?.093:0;
      const a=j<8?j*PI*.25:(j-8)*PI*.4+.37;
      const u=x+cos(a)*r,v=z+sin(a)*r,h=j<8?.176:j<13?.252:.319;
      const s=.067+.003*sin(j*31.439+i);
      m.part(fruit,j%5?tones[i]:[gold,0xc98524,0x952819,0x71883c,0x6d8439][i],u,h,v,s,i===4?.091:s,s,0,.925*j,j*.692);
      if(j>=8)m.part(fleck,green,u+.023,h+s,v,.045,.009,.019,0,.217*j,.538);
    }
  }
  for(let i=0;i<2;i++){
    const x=i?.837:-.825;
    m.box(cedar,x,.044,-.575,1.199,.084,.581);
    for(const s of [-1,1]){
      m.box(cedar,x,.144,-.575+s*.289,1.177,.159,.03);
      m.box(bark,x+s*.601,.144,-.575,.032,.159,.605);
    }
    for(let j=0;j<4;j++){
      m.part(ball,i===0?0x748b40:gold,x+(j-1.5)*.28,.258,-.581,.144,.202,.162,.366*j,.171,.226*cos(j));
    }
  }
}

// Between the temple courts the goods face the visitor (+Z). Leave the
// central socket and the vendor's reaching space behind it unobstructed.
const silkBlue=0x385363,vermilion=0x903426,ink=0x262426;
const paper=0xe4c995,ochre=0xb18952;
const brushTip=new THREE.ConeGeometry(1,1,9);
const bottle=curve([[0,0],[.066,0],[.068,.02],[.089,.063],[.081,.127],[.042,.159],[.032,.182],[.042,.195],[.031,.202],[0,.202]]);
const glaze=[0x465861,0xb4ba9f,0x7c9f90,0x744326,0x3f302a];
const perfume=(m,x=0,z=0,i=0,y=0)=>{
  m.part(bottle,glaze[i%glaze.length],x,y,z);
  m.part(rod,reed,x,y+.217,z,.032,.049,.032);
  m.part(band,brass,x,y+.178,z,.039,.013,.039);
  m.part(band,ochre,x,y+.082,z,.089,.021,.089);
};

function scroll(m,x=0,z=0,y=.061,r=.061,length=.443,color=cream){
  m.part(rod,color,x,y,z,r,length,r,0,0,half);
  m.part(rod,dark,x,y,z,.019,length+.093,.019,0,0,half);
  for(const k of [-1,1]){
    m.part(band,ochre,x+k*length*.413,y,z,r+.001,.023,r+.001,0,0,half);
    m.part(stalk,brass,x+k*(length*.5+.044),y,z,.022,.019,.022,0,0,half);
  }
  m.part(band,vermilion,x,y,z,r+.002,.027,r+.002,0,0,half);
}

function brush(m,x,y,z,length,tip){
  const h=length-.097;
  m.part(stalk,reed,x,y+h*.5,z,.012,h,.012);
  m.part(stalk,dark,x,y+h-.013,z,.015,.038,.015);
  m.part(brushTip,tip,x,y+h+.048,z,.021,.098,.021);
}

function bookshop(m){
  for(let k=0;k<3;k++){
    const x=(k-1)*.829,z=.564+.037*sin(k);
    const n=k===1?2:k===0?5:7;
    for(let j=0;j<n;j++){
      const y=j*.068,u=x+.033*sin(6*k+.995*j),rot=.066*sin(j);
      const c=[silkBlue,0x435347,0x78442d][(k+j)%3];
      m.box(c,u,y+.035,z,.549,.068,.394,0,rot);
      m.box(paper,u+.014,y+.035,z,.539,.046,.397,0,rot);
      m.box(c,u-.226,y+.035,z,.069,.064,.414);
      if(j===n-1){
        m.box(cream,u+.159,y+.072,z,.071,.008,.292,0,rot);
        for(let t=-2;t<=2;t++)m.box(ink,u+.159,y+.077,z+.042*t,.043,.005,.023);
        m.box(vermilion,u+.158,y+.079,z+.122,.029,.005,.029);
      }
    }
  }
  // Staggered rolls on a wooden cradle.
  for(const f of [-1,1]){
    const x=f*.834;
    m.box(bark,x,.041,-.569,.978,.083,.748);
    for(const k of [-1,1])m.box(chestnut,x,.123,-.569+k*.351,.989,.166,.042);
    for(let j=0;j<3;j++)for(let i=0;i<4-j;i++){
      scroll(m,x,(i-(3-j)*.5)*.156-.569,.158+j*.132,.076,.756-.054*cos(4*i+j),j===2?silkBlue:paper);
    }
  }
}
function scribe(m){
  for(const f of [-1,1]){
    const x=f*.852;
    m.box(dark,x,.041,.56,.965,.082,.682);
    m.box(f>0?silkBlue:vermilion,x,.087,.56,.931,.027,.624);
    for(let k=0;k<5;k++){
      const u=x+(k-2)*.164;
      if(f<0){
        m.box(ink,u,.127,.57,.13,.063,.474);
        m.box(ochre,u,.161,.57,.093,.006,.371);
        m.box(ink,u,.165,.57,.079,.005,.349);
        for(let i=-2;i<3;i++)m.box(gold,u,.169,.57+i*.048,.036,.006,.021);
      }else{
        m.part(stalk,reed,u,.12,.463,.018,.385,.018,half);
        m.part(stalk,dark,u,.12,.671,.021,.081,.021,half);
        m.part(brushTip,k%2?cream:ink,u,.12,.784,.027,.162,.027,half);
      }
    }
    for(const k of [-1,1]){
      const u=x+k*.287;
      m.part(rod,f>0?jade:chestnut,u,.154,-.568,.153,.303,.153);
      m.part(rod,dark,u,.309,-.568,.139,.01,.139);
      for(const y of [.019,.266])m.part(band,brass,u,y,-.568,.155,.027,.155);
      for(let i=0;i<9;i++){
        const a=2.4*i,r=Math.sqrt(i)*.039;
        brush(m,u+r*cos(a),.284,-.568+r*sin(a),.241+.047*cos(i+f*k),i%3?ink:cream);
      }
    }
  }
  m.part(rod,ink,0,.054,.461,.211,.103,.198);
  m.part(rod,0x3f302a,0,.107,.461,.151,.009,.14);
}
function ceramics(m){
  for(const k of [-1,1]){
    const u=k*.842;
    m.box(chestnut,u,.054,-.538,1.017,.108,.714);
    for(let i=0;i<3;i++){
      const x=u+.323*(i-1),s=i===1?.997:.791;
      m.part(jar,glaze[(i+2+k)%5],x,.108,-.553,s,s,s);
      m.part(band,gold,x,.108+.379*s,-.553,.073*s,.014*s,.073*s);
    }
  }
  for(let j=0;j<2;j++)for(let i=-4;i<=4;i++){
    const u=i*.328+j*.066;
    if(!i&&!j)continue;
    porcelain(m,u,.268+j*.404,2+Math.abs(i*3+j)%5,glaze[(4+i+2*j)%5]);
  }
}
function scents(m){
  for(const f of [-1,1]){
    const u=f*.796;
    m.box(bark,u,.058,.512,1.147,.116,.753);
    m.box(china,u,.12,.512,1.089,.027,.714);
    for(let j=0;j<3;j++)for(let i=0;i<5;i++){
      perfume(m,u+(i-2)*.212,.511+(j-1)*.234,i+2*j,.137);
    }
    for(let j=-1;j<=1;j++){
      const x=f*.844+j*.409,z=-.595+.111*cos(j);
      const s=.941+.084*cos(j);
      m.part(jar,j<0?jade:j>0?china:0x744326,x,0,z,s,s,s);
      m.part(rod,reed,x,.411*s,z,.076*s,.082*s,.076*s);
      m.part(band,brass,x,.358*s,z,.072*s,.013*s,.072*s);
      m.box(paper,x,.206*s,z+.129*s,.084,.195,.006);
      m.box(0x943626,x,.156*s,z+.133*s,.032,.04,.006);
    }
  }
}

export const samplesForTemple={
  book:m=>scroll(m),
  ink(m){
    m.box(ink,0,.055,0,.288,.078,.101);
    m.box(ochre,0,.096,0,.227,.006,.066);
    m.box(ink,0,.101,0,.207,.006,.052);
    for(let i=-2;i<=2;i++)m.box(gold,.033*i,.109,0,.016,.007,.023);
  },
  porcelain:m=>porcelain(m,0,0,1,jade),
  scent:m=>perfume(m,0,0,2),
};

function packStall(m,dye){
  for(const k of [-1,1]){
    const x=k*.798;
    m.box(cedar,x,.184,.028,1.277,.371,1.583);
    m.box(dye,x,.378,.028,1.299,.036,1.622);
    for(const i of [-1,1]){
      m.box(twig,x+i*.388,.213,.027,.025,.408,1.649);
      m.box(brass,x+i*.388,.266,.854,.053,.079,.027);
    }
    m.box(reed,x,.321,.832,1.309,.027,.041);
  }
}

const merchandise={
  tea:teaHouse,silk:bales,fruit:produce,steam:steamers,
  book:bookshop,ink:scribe,porcelain:ceramics,scent:scents,flower:flowerStand,
};

// The fruit merchants pack the two crates and cover the baskets at dusk.
function packFruit(m){
  for(const a of [-1,1]){
    m.box(cedar,a*.827,.191,-.571,1.191,.382,.584);
    for(let i=0;i<6;i++)m.box(i%2?chestnut:reed,a*.827+.194*(i-2.5),.394,-.571,.19,.038,.589);
    for(const b of [-1,1])m.box(dark,a*.827+b*.387,.21,-.571,.049,.424,.612);
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.576,z=.537+.077*cos(i*3);
    m.part(tray,reed,x,0,z);
    m.part(rod,pale,x,.171,z,.261,.037,.261);
    m.part(band,chestnut,x,.171,z,.262,.018,.262);
    m.part(loop,twig,x,.194,z,.068,.049,.09);
  }
}

function boothFrame(body,small,w,r){
  const a=w*.5-.141;
  for(const side of [-1,1]){
    const u=side*a;
    body.box(twig,u,2.39,0,.106,3.011,.123);
    body.box(bark,u,3.051,0,.109,.093,4.32);
    for(const k of [-1,1]){
      body.strut([u,2.384,0],[u,3.042,1.227*k],.066,.062,reed);
      small.strut([u,3.71,0],[u,3.11,1.666*k],.066,.061,cedar);
      for(const v of [.733,1.859])
        for(let j=0;j<3;j++)small.box(chestnut,u,3.051,k*(v+.024*j),.127,.114,.016);
    }
    body.part(rod,twig,0,3.104,side*2.077,.053,r*2+.461,.053,0,0,half);
    body.part(rod,bark,0,3.193,side*1.283,.045,r*2+.15,.045,0,0,half);
    for(const k of [-1,1]){
      small.part(ball,brass,k*(r+.232),3.104,side*2.077,.066,.066,.066);
      for(let j=0;j<5;j++){
        const at=f=>[u,boothRise(f)-.073,k*f*2.114];
        small.strut(at(j/5),at((j+1)/5),.046,.046,reed);
      }
    }
    for(const h of [1.329,2.444,3.111,3.792])small.box(reed,u,h,0,.126,.061,.143);
  }
  body.part(rod,reed,0,3.858,0,.064,2*r+.439,.064,0,0,half);
}

export function vendorStall(body,small,stall,day,night){
  const {x,z,r,w,facing,dye,trade}=stall;
  body.frame(x,0,z,facing);
  small.frame(x,0,z,facing);
  body.box(dark,0,.704,0,w-.132,.635,1.854);
  for(let i=0;i<10;i++)small.box(i%2?cedar:bark,0,TABLE-.041,(i-4.5)*.209,w,.08,.205);
  body.box(bark,0,1.021,0,w-.007,.041,2.078);
  for(const s of [-1,1]){
    body.box(cedar,0,.964,s*1.022,w,.09,.064);
    for(let j=0;j<3;j++){
      const u=w*(j-1)*.316;
      body.box(j===1?dye:cedar,u,.706,s*.953,w*.285,.445,.062);
      small.box(j===1?bark:chestnut,u,.706,s*.994,w*.227,.319,.027);
      for(const b of [-1,1])small.box(brass,u,.704+b*.161,s*1.011,w*.232,.015,.012);
      small.part(rod,j===1?brass:twig,u,.702,s*1.025,.061,.016,.061,half);
    }
    for(const n of [-1,1]){
      body.box(cedar,n*(w/2-.096),.68,s*.906,.129,.806,.142);
      small.box(dark,n*(w/2-.096),.324,s*.906,.155,.138,.16);
    }
  }
  if(stall.awning)boothFrame(body,small,w,r);
  else{
    body.part(rod,bark,0,2.49,0,.054,2.781,.054);
    const h=umbrellaY(0);
    body.part(rod,twig,0,h,0,.083,.208,.083);
    body.part(ball,brass,0,h+.136,0,.075,.092,.075);
    for(const y of [2.603,h-.099,h+.031])body.part(rod,reed,0,y,0,.106,.077,.106);
    for(let j=0;j<16;j++){
      const a=j*PI/8,dx=sin(a)*r,dz=cos(a)*r;
      const at=f=>[f*dx,umbrellaY(f)-.034,f*dz];
      small.strut([0,2.61,0],at(.515),.024,.024,reed);
      for(const v of [0,.25,.5,.75])small.strut(at(v),at(v+.25),.031,.033,twig);
      if(j%2)continue;
      const x=dx*1.018,z=dz*1.018;
      small.part(stalk,dark,x,2.934,z,.009,.159,.009);
      small.part(ball,brass,x,2.845,z,.027,.032,.027);
      small.part(stalk,dye,x,2.754,z,.022,.138,.022);
    }
  }
  // Hangers are on the serving side. The tops disappear into this crossbar.
  body.box(bark,0,3.102,.821,2.091,.057,.062);
  for(const s of [-1,1])small.strut([s*.855,3.088,.821],[s*.859,3.568,.832],.027,.026,chestnut);
  small.frame(x,TABLE,z,facing);
  if(trade==='fruit'){
    day.frame(x,TABLE,z,facing);
    night.frame(x,TABLE,z,facing);
    produce(day);
    packFruit(night);
  }else if(stall.packAtDusk){
    day.frame(x,TABLE,z,facing);
    night.frame(x,TABLE,z,facing);
    if(trade==='silk')bales(day,2);
    else merchandise[trade](day);
    packStall(night,dye);
  }else merchandise[trade](small);
}
