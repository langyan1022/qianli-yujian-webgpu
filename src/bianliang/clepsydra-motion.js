import * as T from 'three/webgpu';
import {joinery,PI,half,signs,ink,gum,brass,cedar,METAL,PAINT,LIGHT} from '../world/landmark-joinery.js';
import {batch,TILE_PITCH,TILE_RUN} from '../world/roof-carpentry.js';

const {sin,cos,floor}=Math;
const tau=PI*2,bronze=0x715635,copper=0x925c30,patina=0x457065;
const gilt=0xc39b54,umber=0x3b3022,cyan=0x255853;
const cylinder=new T.CylinderGeometry(1,1,1,16);
const hoop=new T.TorusGeometry(1,.027,7,56);
const star=new T.SphereGeometry(1,6,4);

function wheel(m){
  const {box,part}=m;
  part(cylinder,ink,0,0,0,.391,1.951,.391,half);
  for(const s of signs){
    part(hoop,umber,0,0,.334*s,2.139,2.139,3.03,0,0,0,PAINT);
    part(hoop,copper,0,0,.393*s,2.25,2.25,1.138,0,0,0,METAL);
    part(cylinder,bronze,0,0,.439*s,.541,.134,.541,half,0,0,METAL);
  }
  for(let j=0;j<36;j++){
    const a=j*tau/36,c=cos(a),s=sin(a);
    if(j%3===0)box(cedar,1.235*c,1.235*s,0,1.97,.138,.466,PAINT,0,0,a);
    box(cedar,2.247*c,2.247*s,0,.405,.073,.858,PAINT,0,0,a+.281);
    box(copper,2.098*c,2.098*s,0,.071,.337,.911,METAL,0,0,a);
    for(const f of signs)box(0x69402c,2.239*c,2.239*s,.422*f,.361,.332,.046,PAINT,0,0,a);
    part(star,brass,2.221*c,2.221*s,-.443,.076,.076,.054,0,0,0,METAL);
  }
}
function epicyclic(m){
  for(let i=0;i<3;i++)m.part(hoop,i===2?gilt:patina,0,0,0,1.875,1.875,1.718,i===2?half:0,i===1?half:0,0,METAL);
  for(const f of signs)m.part(cylinder,copper,0,0,f*1.914,.156,.436,.156,half,0,0,METAL);
  m.part(cylinder,bronze,0,0,0,.114,3.893,.114,half,0,0,METAL);
  for(let j=0;j<24;j++){
    const a=j*PI/12,u=cos(a),v=sin(a);
    m.box(brass,u*1.831,v*1.831,.045,j%6===0?.142:.082,.039,.067,METAL,0,0,a);
  }
}

function celestial(m){
  const sky=new T.SphereGeometry(1.713,40,24);
  m.part(sky,0x1b383e);
  sky.dispose();
  for(const h of [-.846,0,.846]){
    const r=Math.sqrt(1.716**2-h*h);
    m.part(hoop,h===0?brass:bronze,0,h,0,r,r,.92,half,0,0,METAL);
  }
  for(let j=0;j<4;j++)m.part(hoop,copper,0,0,0,1.718,1.718,1,0,j*PI/4,0,METAL);
  // Bronze stars on the rotating globe. No projected sky dome.
  for(let i=0;i<142;i++){
    const y=1-(i+.5)/71,a=i*2.399963,r=Math.sqrt(1-y*y),p=1.719;
    const k=i%19?.034:.069;
    m.part(star,i%19?gilt:0xdfb764,p*r*cos(a),p*y,p*r*sin(a),k,k,k,0,0,0,i%19?METAL:LIGHT);
  }
}
function shutter(m,s){
  const skin=batch(),bed=batch(),lip=batch();
  // Half of a gable, supported by the two transverse runners. The two
  // leaves meet on the ridge. At night they slide apart to observe.
  function pt(i,j){
    const u=i/9,x=u*3.889,t=j/18-1,z=t*4.272;
    return [s*x,2.113*(1-u)**1.577+.439*u**3*Math.abs(t)**4,z,z/(48*TILE_PITCH),x/(16*TILE_RUN)];
  }
  skin.strip(9,18,(i,j)=>pt(i,j),s<0);
  bed.strip(9,18,(i,j)=>{
    const [x,y,z]=pt(i,j);return [x,y-.136,z];
  },s>0);
  for(const j of [0,18]){
    lip.strip(1,9,(k,i)=>{
      const [x,y,z]=pt(i,j);return [x,y-k*.218,z];
    });
  }
  lip.strip(1,18,(k,j)=>{
    const [x,y,z]=pt(9,j);return [x,y-.223*k,z];
  });
  for(const [b,c,tiles] of [[skin,0x384f4f,true],[bed,0x40271a,false],[lip,patina,false]]){
    const g=b.finish();
    m.surface(g,c,tiles);
    g.dispose();
  }
  const {box}=m;
  box(cyan,.087*s,2.169,0,.163,.396,8.754,PAINT);
  box(0x957343,s*.17,2.258,0,.018,.062,8.757,METAL);
  for(const f of signs){
    box(gum,1.946*s,-.154,3.214*f,3.866,.191,.282);
    box(0x792a1c,3.447*s,.008,3.214*f,.239,.238,.239,PAINT);
    for(const u of [1.044,2.894]){
      m.part(cylinder,copper,u*s,-.325,3.214*f,.119,.311,.119,half,0,0,METAL);
    }
    m.strut([.091*s,1.851,3.214*f],[2.897*s,-.077,3.214*f],.146,.127,cedar);
    // Rollers, upturned verge and bargeboards travel with the shutter.
    for(let j=1;j<=9;j++){
      const edge=i=>{const [x,y,z]=pt(i,f<0?0:18);return [x,y-.071,z];};
      m.strut(edge(j-1),edge(j),.249,.294,cedar);
    }
    box(0xaf894f,.126*s,2.21,4.356*f,.213,.597,.187,METAL);
  }
}
const robe=new T.LatheGeometry([[.149,.131],[.147,.183],[.109,.294],[.143,.398],
  [.124,.429],[.071,.455],[.048,.463]].map(([x,y])=>new T.Vector2(x,y)),12);
export function jack(m,tone,count=1,sounds=false){
  const {part,box}=m;
  part(robe,tone,0,0,0,1,1,1,0,0,0,PAINT);
  part(cylinder,bronze,0,.281,0,.132,.034,.132,0,0,0,METAL);
  part(star,0xc59864,0,.54,.014,.089,.109,.094,0,0,0,PAINT);
  part(cylinder,ink,0,.65,0,.087,.108,.093);
  part(star,ink,0,.704,0,.086,.027,.09);
  box(ink,0,.622,-.047,.38,.019,.036);
  box(0x6d2d1f,0,.491,.085,.039,.009,.012);
  box(bronze,0,.082,0,.319,.113,.258,METAL);
  for(const f of signs){
    m.strut([f*.084,.585,.062],[f*.011,.574,.109],.011,.015,ink);
    box(ink,.031*f,.553,.103,.014,.012,.009);
    m.strut([0,.347,.127],[f*.066,.442,.073],.018,.02,0xdec5a3);
    part(star,tone,.14*f,.335,.097,.066,.091,.159,-.218,0,0,PAINT);
    part(star,0xcaa173,.098*f,.382,.211,.036,.035,.037,0,0,0,PAINT);
  }
  if(sounds){
    m.strut([.081,.352,.207],[.28,.509,.326],.028,.024,ink);
    part(star,brass,.28,.509,.326,.054,.054,.054,0,0,0,METAL);
    return;
  }
  box(0x734422,0,.374,.221,.146,.182,.047,PAINT);
  box(0xc79554,0,.372,.246,.126,.159,.023,METAL);
  for(let i=0;i<count;i++)box(ink,0,.376+.029*(i-(count-1)*.5),.259,.07,.012,.014);
}
export function clockPhases(hour,dark){
  const turns=hour*36;
  const part=turns-floor(turns);
  const cycle=hour*4;
  return {
    wheel:(floor(turns)+T.MathUtils.smoothstep(part,.082,.493))*tau/36,
    globe:hour*tau/24,open:2.617*T.MathUtils.smoothstep(dark,.04,.83),
    strike:Math.sin(PI*T.MathUtils.smoothstep(cycle-floor(cycle),0,.173)),
  };
}

export function installClockMechanism(entry,material){
  const {Mesh}=T;
  function add(name,x,y,z,build){
    const m=joinery(false);
    build(m);
    const part=new Mesh(m.finish(),material);
    part.name='clepsydra-'+name;
    part.position.set(x,y,z);
    part.receiveShadow=true;
    entry.add(part);
    return part;
  }
  const water=add('waterwheel',0,3.623,-3.681,wheel);
  const globe=add('globe',0,10.56,0,celestial);
  const arm=add('armillary',0,16.541,0,epicyclic);
  const leaves=signs.map(s=>add('shutter',0,19.665,0,m=>shutter(m,s)));
  const hand=add('jack',0,5.074,6.589,m=>jack(m,0x416652,1,true));
  for(const part of leaves)part.castShadow=true;
  return function sync(viewer,night,hour){
    const dx=viewer.x-entry.position.x,dz=viewer.z-entry.position.z;
    const close=dx*dx+dz*dz<235**2;
    for(const item of [water,globe,hand])item.visible=close;
    const phase=clockPhases(hour,night);
    water.rotation.z=phase.wheel;
    globe.rotation.set(-.177,phase.globe,.626,'ZXY');
    arm.rotation.set(-.63,-.754,phase.globe,'YXZ');
    hand.rotation.x=.267*phase.strike;
    hand.position.z=6.589+.212*phase.strike;
    for(let j=0;j<2;j++){
      leaves[j].position.x=phase.open*signs[j];
      leaves[j].castShadow=close;
    }
  };
}
