import * as T from 'three/webgpu';
import {hingedFigure} from './puppet-rig.js';

const {sin,cos,PI,max}=Math;
const ivory=0xffe9b4,apricot=0xf4b577,black=0x251d20,gold=0xffbd4c,vermilion=0xd4371d;
const ball=new T.SphereGeometry(1,20,14),bead=new T.SphereGeometry(1,10,7);
const cylinder=new T.CylinderGeometry(1,1,1,16);
const flare=new T.CylinderGeometry(.757,1,1,18);
const sides=[1,-1];
const upper=.162,lower=.154,sole=.053;

function paintedHead({part,box},girl,tone){
  part(cylinder,apricot,0,.016,0,.046,.088,.047);
  part(ball,ivory,0,.131,.011,.119,.131,.121);
  part(ball,black,0,.179,-.015,.129,.127,.126);
  part(ball,black,0,.218,.031,.124,.074,.093);
  for(const s of sides){
    part(bead,apricot,.117*s,.107,-.003,.019,.032,.023);
    part(bead,0xde6440,.069*s,.093,.104,.022,.016,.007,0,s*.624);
    part(ball,black,.045*s,.128,.122,.031,.012,.005,0,s*.394,s*.138);
    part(bead,ivory,.045*s,.127,.125,.022,.008,.002,0,s*.394);
    part(bead,black,.041*s,.128,.127,.009,.01,.007);
    part(bead,ivory,.038*s,.133,.133,.003,.003,.003);
    part(ball,black,.048*s,.162,.119,.035,.006,.005,0,s*.409,s*.183);
    part(bead,black,.094*s,.163,.075,.019,.056,.022,-.24,0,s*.141);
    if(girl){
      part(ball,black,.101*s,.261,-.015,.072,.074,.073);
      part(ball,tone,.114*s,.258,.03,.057,.054,.041);
      for(let i=0;i<5;i++){
        const a=i*2*PI/5;
        part(bead,gold,.113*s+.028*cos(a),.254+.028*sin(a),.064,.01,.023,.012,0,0,a+PI*.5);
      }
      part(bead,ivory,.113*s,.254,.078,.017,.017,.017);
      part(bead,gold,.125*s,.073,.007,.011,.029,.011);
      part(bead,tone,.125*s,.054,.007,.013,.015,.013);
    }else{
      part(ball,black,.133*s,.238,-.024,.096,.019,.027,0,.144*s,.186*s);
      part(bead,gold,.199*s,.251,-.032,.016,.014,.017);
    }
  }
  part(bead,apricot,0,.108,.131,.012,.017,.01);
  part(ball,vermilion,0,.071,.119,.023,.007,.007);
  part(bead,vermilion,0,.066,.115,.014,.006,.008);
  for(const s of sides)part(bead,gold,s*(girl?.103:.052),girl?.335:.37,girl?-.009:-.045,.009,.013,.009);
  if(girl)part(bead,vermilion,0,.177,.123,.008,.012,.004);
  else{
    part(flare,black,0,.299,-.021,.113,.128,.115,-.183);
    part(cylinder,gold,0,.242,-.011,.117,.012,.118);
    box(tone,0,.279,.104,.055,.053,.012,0,0,PI/4);
    part(bead,gold,0,.278,.113,.012,.012,.012);
  }
}

function brocade({part,strut},tone,trim){
  part(flare,tone,0,.086,0,.124,.225,.092);
  part(ball,tone,0,.192,.001,.135,.067,.083);
  for(const side of sides){
    strut([0,.159,.082],[side*.067,.238,.047],.023,.016,ivory);
    strut([0,.137,.084],[side*.083,.229,.048],.013,.011,gold);
  }
  part(cylinder,black,0,.034,0,.121,.049,.089);
  for(const y of [.012,.058])part(cylinder,gold,0,y,0,.124,.009,.093);
  part(bead,trim,0,.034,.091,.034,.023,.013);
  part(bead,gold,0,.034,.101,.015,.016,.007);
  part(bead,ivory,0,.108,.085,.012,.012,.008);
}

function sleeve({part},tone){
  part(ball,tone,0,-.047,0,.065,.101,.064);
  part(flare,tone,0,-.092,0,.07,.134,.074);
  part(cylinder,gold,0,-.149,0,.071,.016,.075);
  part(cylinder,ivory,0,-.164,0,.063,.024,.067);
  part(bead,black,0,-.175,0,.032,.033,.035);
}

function hand({part},s,tone){
  part(ball,tone,0,-.059,0,.037,.091,.044);
  part(cylinder,ivory,0,-.113,0,.047,.043,.053);
  part(cylinder,gold,0,-.087,0,.046,.009,.052);
  part(ball,apricot,0,-.151,0,.027,.057,.034);
  part(bead,apricot,-s*.022,-.152,.021,.016,.029,.014,-.554);
  part(bead,gold,s*.043,-.116,0,.009,.012,.008);
}

function shoe({part,box},tone){
  part(cylinder,black,0,.024,0,.052,.062,.05);
  part(ball,tone,0,-.018,.039,.052,.032,.09);
  part(bead,tone,0,.004,.109,.049,.036,.038);
  box(black,0,-.045,.028,.098,.016,.161);
  part(ball,ivory,0,-.037,.048,.053,.011,.083);
  part(bead,gold,0,.025,.113,.023,.012,.019);
}

// The foot with the longest reach sets the hip height. Both soles
// stay flat while the other knee lifts, even as the coat bows forward.
export function marionette(parent,mat,girl){
  const tone=girl?vermilion:0x107474,trim=girl?0x177d78:vermilion;
  const {joint,finish}=hingedFigure();
  // Two brass guides on the back of the sash keep the leg cords
  // outside the brocade as the toe kicks up under a dipping head.
  const hips=joint(null,0,0,0,({part,box})=>{
    for(const s of sides){
      box(black,s*.071,.016,-.091,.018,.026,.067);
      part(bead,gold,s*.071,.018,-.119,.012,.012,.012);
    }
  });
  const body=joint(hips,0,0,0,m=>brocade(m,tone,trim));
  const head=joint(body,0,.226,0,m=>paintedHead(m,girl,tone));
  const limbs=sides.map(s=>{
    const arm=joint(body,s*.121,.188,0,m=>sleeve(m,tone));
    const wrist=joint(arm,0,-.168,0,m=>hand(m,s,trim));
    const leg=joint(hips,s*.062,0,0,({part})=>{
      part(flare,tone,0,-.074,0,.063,.153,.079);
      part(cylinder,gold,0,-.141,0,.063,.011,.078);
      part(bead,black,0,-upper,0,.036,.037,.041);
      part(bead,gold,s*.038,-upper,.009,.011,.012,.013);
    });
    const shin=joint(leg,0,-upper,0,({part})=>{
      part(ball,ivory,0,-.064,0,.043,.082,.047);
      part(cylinder,black,0,-.119,0,.048,.074,.05);
      part(cylinder,gold,0,-.088,0,.048,.012,.051);
      part(bead,gold,s*.028,-.102,-.047,.009,.012,.013);
    });
    const foot=joint(shin,0,-lower,0,m=>shoe(m,trim));
    return {s,arm,wrist,leg,shin,foot};
  });
  const mesh=finish(parent,girl?'washe-jade-flower':'washe-scholar',mat);
  function move(a,swing,bow,wave,face,dance){
    let longest=0;
    const pitch=.046+.536*bow+.072*cos(a*2.0);
    const hipZ=.882+.061*sin(a*.5);
    hips.rotation.y=face;
    body.rotation.x=pitch;
    head.rotation.set(.073*sin(a+.87)+.283*bow,.241*sin(.5*a),swing*.129);
    for(const {s,arm,wrist,leg,shin,foot} of limbs){
      const lift=max(0,s*sin(a))**2*dance;
      const bend=.113+.904*lift;
      leg.rotation.x=-bend;
      shin.rotation.x=bend+.079+.527*lift;
      foot.rotation.x=bend-shin.rotation.x;
      longest=max(longest,upper*cos(bend)+lower*cos(foot.rotation.x));
      const waveArm=(girl?s>0:s<0)?wave:0;
      arm.rotation.set(-.357-.184*cos(a)*s*dance-.671*bow-.508*waveArm-pitch,
        -s*.062,s*(.268+.571*waveArm+.184*sin(a)*dance));
      wrist.rotation.set(-.413-.391*bow-1.054*waveArm,0,
        -s*(.112+.985*bow-.548*waveArm*cos(a*2)));
    }
    const hop=.09*max(0,-cos(a*2))**2*dance;
    hips.position.set(swing*.136,sole+longest+hop,hipZ);
    return hop;
  }
  return {mesh,move,limbs,body,head,hips};
}
