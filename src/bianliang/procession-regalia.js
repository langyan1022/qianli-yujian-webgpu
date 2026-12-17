import { futou,seatedRobe } from './imperial-robe.js';
import { silk } from './imperial-brocade.js';
import { loom,gilt,bronze,lacquer,red,teal,cream } from './court-silk.js';

const {cos,sin,PI}=Math,tau=PI*2;
const indigo=0x163548,brass=0xd49345;

function finial(w,x,y,z,r=1){
  const shape=[[0,.176,bronze],[.039,.196,gilt],[.067,.193,brass],[.129,.134,gilt],
    [.138,.154,bronze],[.18,.142,cream],[.205,.082,bronze],[.265,.069,gilt],
    [.333,.128,brass],[.43,.115,gilt],[.466,.047,cream],[.498,.061,bronze],[.668,.002,gilt]];
  w.turned(x,y,z,shape.map(([h,d,c])=>[r*h,r*d,c]),16);
}

function pole(w,x,y,z,r){
  w.turned(x,0,z,[
    [.053,.002,bronze],[.054,r*1.26,bronze],[.144,r*1.23,brass],[.166,r,gilt],
    [.178,r,lacquer],[y-.382,r*.731,lacquer],[y-.355,r*.932,gilt],
    [y-.311,r*.957,bronze],[y-.28,r*.806,gilt],[y-.044,r*.724,red],
    [y-.037,r*1.38,gilt],[y,r*1.38,bronze],[y,0,bronze],
  ],10,.32);
}

function standard(kit,parent,side,rear=false){
  const index=(rear?2:0)+(side>0?1:0);
  const w=kit.piece(parent,'court-standard-'+index,1.297+index*3.65,true);
  const x=.26,z=.317,h=rear?4.36:4.67,y=h-.194;
  const length=rear?1.568:1.783,height=rear?1.81:1.96;
  const band=[silk.redBand,silk.yellowBand,silk.blueBand,silk.plumBand][index];
  pole(w,x,h,z,.047);
  finial(w,x,h,z,.658);
  // The outer edge trails the pole. A permanently sewn leading hem and
  // five small ties prevent a gap when the whole party changes direction.
  function point(u,v){
    const fold=sin(u*10+v*1.56)*.117+sin(20*u-3.47*v)*.047;
    return [x+side*u*(.727+fold),y-height*v-.143*u*(1-u)-u*(.031+.049*sin(v*7.82)),
      z-.048-u*length+fold*u*.306,0xffffff,u];
  }
  w.sheet(26,24,index,point);
  for(let i=0;i<=4;i++){
    const yy=y-i*height/4;
    w.turned(x,yy,z,[[-.031,.051,bronze],[-.026,.053,gilt],[.026,.053,gilt],[.031,.051,bronze]],10);
    w.rod([x,yy,z],[x,yy,z-.098],.019,gilt);
  }
  for(const k of [-1,1]){
    const cy=k>0?y+.048:y-height-.014;
    w.sheet(30,3,band,(u,v)=>{
      const wave=sin(u*8.417+k)*.217;
      const u2=u-.061*(1-Math.abs(v*2-1))*u;
      return [x+u*side*(.929+wave),cy-.112*v-u*u*.378+wave*u*.194,
        z-.025-2.249*u2,0xffffff,1.14*u];
    });
  }
  w.tassel(x+side*.031,h-.074,z+.083,.619,red);
  return w.finish();
}

function lance(kit,parent,side,phase){
  const w=kit.piece(parent,'court-tasselled-lance',phase);
  const x=side*.26,z=.317,y=2.914;
  pole(w,x,y,z,.036);
  w.turned(x,y,z,[[0,.045,bronze],[.036,.049,gilt],[.073,.03,bronze],
    [.139,.076,0xa9aa99],[.173,.068,0xe8e6d5],[.417,0,0xe3d3ab]],6);
  w.tassel(x,y+.028,z,.442,red,1.34);
  return w.finish();
}

function fan(kit,parent,side){
  const w=kit.piece(parent,'court-pheasant-fan',side*1.568);
  const y=2.456,z=.311;
  pole(w,0,y+.27,z,.042);
  for(let layer=0;layer<2;layer++){
    const n=layer?11:17;
    for(let i=0;i<n;i++){
      const q=2*i/(n-1)-1,a=.917*q,len=(1.653-.27*q*q)*(layer?.716:1);
      w.sheet(5,11,layer?silk.damask:silk.feather,(u,v)=>{
        const s=1-v,b=(u-.5)*.212*Math.pow(Math.max(.003,sin(v*PI)),.416);
        const wx=sin(a)*s*len*.615+b*cos(a);
        const wy=y+cos(a*.906)*s*len-b*sin(a);
        const wz=z+.049*layer-.089*s*s+.028*sin(PI*u)+.0017*i-.27*side*wx;
        return [wx,wy,wz,0xffffff,-s*.182];
      });
      w.rod([0,y,z],[sin(a)*len*.443,y+cos(a*.906)*len*.72,z-.136*side*sin(a)*len+.065*layer],
        .014,layer?gilt:cream,.008,.35,5,0,-.132);
    }
  }
  w.turned(0,y-.081,z,[[0,.058,bronze],[.132,.145,gilt],[.159,.143,lacquer],[.27,.179,gilt],[.295,.001,gilt]]);
  for(const s of [-1,1])w.tassel(.139*s,y+.132,z,.483,red);
  return w.finish();
}

// Sewn gores between arched ribs. The scalloped apron uses precisely the
// same hem samples as the roof. Only its lower edge and tassels are free.
function tier(w,{x=0,y,z=0,rx,rz=rx,height,panels=16,tile,band,trim,drop}){
  const width=tau/panels;
  const rim=(a,t,bow)=>{
    const r=.047+t*.953;
    const roll=t*t*t;
    const py=y+height*((1-t)**1.56+.068*roll-.084*bow*r);
    const sag=1-.031*bow;
    return [x+rx*r*sin(a)*sag,py,z+rz*r*cos(a)*sag];
  };
  for(let f=0;f<panels;f++){
    const a=(f-.5)*width;
    const arc=u=>a+width*u;
    w.sheet(7,10,tile,(u,t)=>rim(arc(u),t,sin(u*PI)));
    const [px,py,pz]=rim(a,1,0);
    let start=rim(a,0,0);
    for(let j=1;j<=7;j++){
      const end=rim(a,j/7,0);
      w.rod(start,end,.014,gilt,.014,.811,5);
      start=end;
    }
    w.sheet(12,4,band,(u,t)=>{
      const [bx,by,bz]=rim(arc(u),1,sin(u*PI));
      const r=t*.021*sin(u*19);
      return [bx+r*sin(arc(u)),by-t*drop*(.751+.268*sin(PI*u)),bz+r*cos(arc(u)),
        0xffffff,-t*drop*.62];
    });
    for(let k=0;k<4;k++){
      const hem=s=>rim(arc(s/4),1,sin(s/4*PI));
      w.rod(hem(k),hem(k+1),.022,brass,.022,.816,6);
    }
    if(drop>.152){
      w.turned(px,py,pz,[[-.052,.001,bronze],[-.032,.047,brass],[.007,.055,gilt],[.05,.029,gilt],[.082,.001,cream]],8);
      w.tassel(px,py-drop*.694,pz,drop*(f%2?1.085:1.571),f%2?trim:gilt,1.45);
    }
  }
}

function parasol(kit,parent,side,jade=false){
  const w=kit.piece(parent,jade?'court-jade-parasol':'court-amber-parasol',side*(jade?1.82:3.573),true);
  const y=jade?3.794:4.014,x=side*.207,z=.313;
  pole(w,0,y-.76,z,.044);
  w.rod([0,y-.766,z],[x,y-.452,z],.041,gilt,.039);
  w.rod([x,y-.452,z],[x,y+.553,z],.043,lacquer,.042,.33);
  w.turned(x,y-.284,z,[[-.048,.047,brass],[0,.091,gilt],[.042,.072,bronze],[.08,.044,gilt]]);
  const r=jade?1.108:1.16;
  for(let i=0;i<8;i++){
    const a=tau*(i-.25)/8;
    w.rod([x,y-.251,z],[x+.75*r*sin(a),y+.046,z+.75*r*cos(a)],.016,brass,.011,.473,6);
  }
  tier(w,{x,y,z,rx:r,height:.559,tile:jade?silk.jade:silk.amber,band:jade?silk.plumBand:silk.redBand,
    trim:jade?teal:red,drop:.231});
  finial(w,x,y+.452,z,.719);
  return w.finish();
}

function canopy(w,jade){
  const y=jade?3.842:4.004,k=jade?.908:1;
  tier(w,{y,rx:1.884*k,rz:2.026*k,height:.894*k,tile:jade?silk.jade:silk.vermilion,
    band:jade?silk.plumBand:silk.blueBand,trim:jade?teal:red,drop:.318*k});
  w.turned(0,y+.617*k,0,[[0,.463,bronze],[.059,.474,gilt],[.115,.435,lacquer],
    [.188,.433,red],[.203,.484,gilt],[.232,.484,brass],[.232,.013,brass]],24);
  tier(w,{y:y+.796*k,rx:.805*k,rz:.861*k,height:.402*k,panels:12,
    tile:silk.indigo,band:jade?silk.blueBand:silk.redBand,trim:cream,drop:.122});
  finial(w,0,y+1.091*k,0,k);
}

function curtains(w,jade){
  const x=jade?1.02:1.12,z=jade?1.1:1.24,y=jade?3.842:4.004;
  const band=jade?silk.blueBand:silk.redBand;
  const veil=jade?silk.plum:silk.damask;
  for(const sign of [-1,1]){
    // Tied-back corner curtains. Use an inner backing and a different tint
    // on the apron so the rider remains legible from both sides.
    for(const s of [-1,1]){
      w.sheet(16,12,veil,(u,v)=>{
        const span=.147+.607*(1-v)**2+.204*Math.max(0,v-.602);
        const folds=.048*sin(u*26+v*2)*(.44+span);
        return [sign*(x+.089+folds),y+.086-v*1.989,s*(z-.048-u*span+.094*v),
          0xffffff,-Math.max(0,v-.773)*.5];
      });
      w.rod([sign*(x+.177),y-1.351,s*(z-.22)],[sign*(x+.174),y-1.278,s*(z+.04)],.027,gilt);
      w.tassel(sign*(x+.16),y-1.292,s*(z-.119),.411,gilt);
      w.turned(sign*x,0,s*z,[[1.742,.123,bronze],[1.891,.113,gilt],[1.934,.083,brass],
        [y-.168,.084,lacquer],[y-.144,.129,gilt],[y-.097,.114,bronze],[y+.012,.126,bronze]],12,.47);
    }
    w.sheet(32,5,band,(u,v)=>[sign*(x+.075+.033*cos(u*28)),y+.08-v*(.184+.351*Math.abs(2*u-1)**1.553),
      z*(u*2-1),0xffffff,-v*.15]);
    w.rod([sign*x,y,-z],[sign*x,y,z],.072,bronze);
    w.rod([-x,y,sign*z],[x,y,sign*z],.072,bronze);
  }
  // Embroidered seat back and a row of cloud-scroll skirt panels.
  w.sheet(12,9,jade?silk.phoenix:silk.dragon,(u,v)=>[(u-.5)*1.72,y-.521-v*1.473,-z+.123+.031*sin(u*37)]);
  const sill=jade?1.61:1.641;
  const ex=jade?1.14:1.257,ez=jade?1.286:1.443;
  for(const s of [-1,1]){
    w.sheet(12,2,band,(u,v)=>[s*ex,sill-.293*v,(2*u-1)*ez]);
    w.sheet(12,2,band,(u,v)=>[(2*u-1)*ex,sill-.293*v,s*ez]);
    for(const h of [sill-.298,sill+.062]){
      w.rod([s*ex,h,-ez],[s*ex,h,ez],.043,gilt);
      w.rod([-ex,h,s*ez],[ex,h,s*ez],.043,gilt);
    }
  }
}

function rails(w,jade){
  const x=jade?1.023:1.119,z=jade?1.087:1.222;
  const y=jade?1.672:1.713;
  for(const s of [-1,1]){
    const a=s*x;
    // Open fretwork, turned uprights and separate lacquer and gilded rails.
    for(const [h,r,c] of [[.051,.045,bronze],[.115,.034,gilt],[.462,.026,gilt],[.521,.053,lacquer],[.568,.017,gilt]]){
      w.rod([a,y+h,-z],[a,y+h,z],r,c);
    }
    for(let i=0;i<7;i++){
      const b=-z+2*z*(i+.5)/7;
      const lo=[a,y+.116,b],hi=[a,y+.463,b];
      for(const side of [-1,1]){
        const corner=[a,y+.29,b+side*z/7];
        w.rod(lo,corner,.02,brass,.02,.65,5);
        w.rod(corner,hi,.02,gilt,.02,.65,5);
      }
      w.rod([a,y+.114,b-z/7],[a,y+.482,b-z/7],.026,lacquer);
    }
    // Turned mounts and hooked bronze ends follow the carrying pole.
    const px=s*(jade?1.06:1.18),py=jade?1.3:1.32;
    for(const side of [-1,1]){
      const end=(jade?3.131:3.58)*side;
      const point=(d,h)=>[px,py+h,end+side*d];
      w.rod(point(-.14,0),point(.069,0),.102,bronze,.096,.768,12);
      w.rod(point(-.106,0),point(-.069,0),.108,gilt,.107,.82,12);
      w.rod(point(.066,0),point(.145,.067),.098,gilt,.084,.871,12);
      w.rod(point(.145,.067),point(.231,.099),.084,bronze,.085,.837,12);
      w.rod(point(.224,.099),point(.319,.069),.088,gilt,.004,.817,12);
      w.tassel(px,py-.034,end,.406,jade?teal:red);
    }
  }
}

function lantern(w,x,y,z,c){
  const r=.146;
  const top=y-.179,end=top-r*2;
  w.rod([x,y,z],[x,top,z],.009,bronze);
  const profile=[[-.303,.001,bronze],[-.302,.073,bronze],[-.284,.083,gilt],[-.266,.081,lacquer],
    [-.24,.115,c],[-.209,.138,c],[-.157,.147,c],[-.096,.141,c],[-.054,.119,c],
    [-.022,.083,lacquer],[-.012,.093,gilt],[.009,.073,bronze],[.026,.017,gilt],[.026,0,bronze]];
  w.turned(x,top,z,profile,18,.094);
  for(let i=0;i<8;i++){
    const a=tau*i/8;
    let last;
    for(const [h,d] of profile.slice(3,10)){
      const next=[x+(d+.002)*sin(a),top+h,z+(d+.002)*cos(a)];
      if(last)w.rod(last,next,.0046,gilt,.0046,.691,4);
      last=next;
    }
  }
  w.tassel(x,end,z,.29,red);
}

function handLamp(kit,parent,side){
  const w=kit.piece(parent,'court-palace-lantern',side);
  const x=side*.36;
  w.rod([x,1.292,.36],[x,1.489,.36],.014,lacquer);
  w.rod([x,1.477,.36],[x,1.477,.551],.021,gilt);
  lantern(w,x,1.477,.539,0xe4552e);
  return w.finish();
}

// Cut a continuous seated outer robe over the knees. A walking hem has
// independent left/right weights and cannot bridge a level lap cleanly.
function lap(w,jade){
  const rows=[
    // y, half width, front, back, lift at knees, pleat amplitude
    [2.302,.213,-.171,-.591,0,.002],
    [2.286,.246,-.113,-.614,.014,.004],
    [2.269,.268,.014,-.641,.052,.007],
    [2.233,.273,.153,-.645,.092,.009],
    [2.209,.291,.204,-.641,.104,.012],
    [2.175,.318,.255,-.639,.113,.012],
    [2.126,.326,.278,-.596,.102,.012],
    [2.069,.318,.289,-.426,.082,.016],
    [1.983,.313,.292,-.148,.063,.018],
    [1.892,.302,.284,.015,.026,.024],
    [1.829,.304,.288,.034,.009,.022],
    [1.775,.31,.301,.056,.003,.018],
  ];
  function sample(a,j,extra=0){
    const [h,r,front,back,high,fold]=rows[j];
    const t=cos(a),g=sin(a);
    const pleat=fold*(.804*sin(17*a)+.517*sin(23*a+.83)+.236*sin(a*6.14+j*.582));
    const ridge=Math.max(t,0)**.68;
    const x=(r+pleat*.6+extra)*g;
    const y=h+high*ridge+(extra+pleat)*ridge*sin(j*.304)-.026*Math.exp(-g*g*43)*ridge*high*10;
    const z=(front+back)*.5+(front-back)*.5*Math.sign(t)*Math.abs(t)**.614+(pleat+extra)*t;
    return [x,y,z];
  }
  w.sheet(88,rows.length-1,silk.weave,(u,v)=>{
    const j=Math.round(v*(rows.length-1));
    const hem=j===9||j===10;
    const tint=jade?(hem?0x244c49:0x175b53):(hem?0x801a17:0x9a2019);
    return [...sample((u-.5)*tau,j),tint];
  });
  // Narrow central woven panel follows the changing direction of the folds.
  if(jade)w.sheet(24,rows.length-1,silk.jade,(u,v)=>[
    ...sample((u-.5)*.556,Math.round(v*(rows.length-1)),.008),0xced6cf,
  ]);
}

// The two grips lie between the knuckles, not at the wrist joints. The
// stem is fitted to the rim and ends there, leaving the plum silk clear.
export const fanStem=[[-.065,2.398,.043],[.094,2.656,.044]];
function roundFan(w){
  const r=.113,x=.152,y=2.752,z=.054;
  w.rod(...fanStem,.0092,lacquer,.007,.18);
  w.rod([.084,2.639,.043],fanStem[1],.01,gilt,.013);
  w.sheet(30,4,silk.roundFan,(u,v)=>{
    const a=tau*u;
    return [x+cos(a)*r*v,y+sin(a)*r*v,z-.009*v*v];
  });
  w.sheet(36,5,silk.plain,(u,v)=>{
    const a=tau*u,t=tau*v,d=r+.0062*cos(t);
    return [x+cos(a)*d,y+sin(a)*d,z-.009+.0062*sin(t),gilt,0,.59];
  });
}

function litter(kit,parent,jade=false){
  const w=kit.piece(parent,jade?'court-phoenix-canopy':'court-dragon-canopy',jade?1.27:5.622,true);
  canopy(w,jade);
  curtains(w,jade);
  rails(w,jade);
  lap(w,jade);
  if(jade)roundFan(w);
  for(const side of [-1,1])for(const front of [-1,1]){
    const x=side*(jade?1.184:1.301),z=front*(jade?1.374:1.522);
    const y=jade?3.847:4.011;
    w.rod([side*(jade?1:1.12),y,front*(jade?1.10:1.24)],[x,y,z],.038,gilt);
    lantern(w,x,y,z,jade?0xbe291b:0xe96d29);
  }
  return w.finish();
}

function sign(kit,parent,side){
  const w=kit.piece(parent,'court-road-sign',side);
  const x=.26,z=.295;
  pole(w,x,3.073,z,.042);
  for(const s of [-1,1]){
    w.rod([x+s*.289,2.042,z],[x+s*.289,3.044,z],.027,brass);
    w.rod([x-.307,2.55+s*.507,z],[x+.307,2.55+s*.507,z],.036,gilt);
    w.tassel(x+s*.282,2.054,z,.367,red);
  }
  finial(w,x,3.061,z,.496);
  return w.finish();
}

function musicians(kit,parent,drum){
  const w=kit.piece(parent,drum?'court-waist-drum':'court-horn',.193);
  if(drum){
    const y=1.073,z=.449;
    w.sheet(24,4,silk.redBand,(u,v)=>{
      const r=.219+.042*sin(v*PI);
      return [r*sin(tau*u),y+.153-.306*v,z+r*cos(tau*u)];
    });
    for(const s of [-1,1]){
      w.turned(0,y+s*.151,z,[[-.016,.218,bronze],[.001,.235,gilt],[.024,.226,brass],[.026,.219,cream],[.026,0,0xf3d5a1]],24,.248);
      w.rod([s*.176,1.368,.042],[s*.214,y,z],.023,lacquer,.026,.157);
      w.tassel(s*.249,y-.012,z,.336,red);
    }
  }else{
    const p=t=>[.024*t,1.518-t*.187,.154+t*.771];
    for(const [a,b,r,d,c] of [[0,.109,.039,.021,bronze],[.109,.423,.022,.029,gilt],
      [.423,.671,.031,.046,bronze],[.671,.818,.047,.072,gilt],[.818,.957,.071,.131,brass],
      [.957,1,.132,.158,gilt],[.99,.994,.146,.001,indigo]]){
      w.rod(p(a),p(b),r,c,d,.838,16);
    }
    w.tassel(...p(.688),.382,red);
  }
  return w.finish();
}

export function processionRegalia(){
  const kit=loom();
  return {
    advance:kit.advance,
    futou:futou.bind(null,kit),seatedRobe:seatedRobe.bind(null,kit),
    handLamp:handLamp.bind(null,kit),
    standard:standard.bind(null,kit),lance:lance.bind(null,kit),fan:fan.bind(null,kit),
    parasol:parasol.bind(null,kit),litter:litter.bind(null,kit),sign:sign.bind(null,kit),
    musicians:musicians.bind(null,kit),
  };
}
