import * as T from 'three/webgpu';
import {oak,gum,ink,brass,signs,half,PI,METAL,CLOTH,LIME,STRAW,PAINT} from './landmark-joinery.js';
import {PLANK} from './architectural-mesh.js';
import {table,kettle} from './relay-cabinetry.js';
import {blind,lantern} from './retreat-timber.js';
import {chamberCabinetry} from './retreat-cabinetry.js';
import {bed,court} from './retreat-plan.js';

const beam=0x69412a,walnut=0x542d1e,honey=0xa57143,clay=0xc6ab7d,celadon=0x77a497;
const shaft=new T.CylinderGeometry(1,1,1,12);
const ring=new T.TorusGeometry(1,.098,6,24);
const pearl=new T.SphereGeometry(1,10,7);
const finial=new T.LatheGeometry([[0,0],[.055,0],[.065,.026],[.035,.045],[.032,.062],
  [.058,.101],[.054,.128],[.032,.148],[0,.18]].map(a=>new T.Vector2(...a)),12);

// A framed garden view beside the bed. The lattice has an open centre
// and a real sill. Only the end panels carry closely spaced battens.
function windowBay(m,h){
  const {hall,rear}=court,mid=8.764,w=2.614,lo=.986,hi=2.724;
  const x=-court.wallX,first=mid-w/2,last=mid+w/2;
  m.solid(x+.081,0,(hall+rear)/2,.224,h,rear-hall);
  m.frame(x,0,mid,-half);
  for(const [u,v] of [[hall,first],[last,rear]]){
    const a=(u+v)/2-mid;
    m.box(clay,a,h/2,-.098,v-u,h,.193,LIME);
    m.box(beam,a,.225,-.111,v-u,.45,.227);
    if(m.near)m.box(0x806242,a,.469,-.112,v-u,.071,.234);
  }
  for(const [a,b] of [[0,lo],[hi,h]])m.box(clay,0,(a+b)/2,-.098,w,b-a,.193,LIME);
  m.box(beam,0,.225,-.111,w,.45,.227);
  for(const s of signs){
    m.box(beam,s*w/2,h/2,-.114,.162,h,.287);
    m.box(beam,0,s>0?hi:lo,-.12,w+.297,.108,.331);
  }
  m.box(oak,0,lo+.048,-.157,w+.357,.062,.467,PLANK);
  if(m.near){
    for(const s of signs){
      for(let i=0;i<4;i++)m.box(beam,s*(.823+i*.116),1.844,-.124,i?.023:.053,hi-lo,.064);
      for(let i=0;i<7;i++)m.box(beam,s*1.064,1.146+i*.217,-.124,.461,.021,.051);
      m.box(beam,0,1.84+s*.681,-.134,1.692,.042,.064);
      for(let i=-4;i<=4;i++)m.box(beam,i*.166,1.84+s*.747,-.133,.027,.154,.062);
    }
    blind(m,0,hi+.09,-.268,w-.097,.374,true);
    m.box(ink,0,lo+.137,-.12,1.645,.031,.051);
  }
  m.reset();
}

function roomScreen(m,h){
  const {door,partition,hall,rear}=court;
  m.frame(partition,0,door,-half);
  const a=hall-door,b=rear-door,gap=1.123;
  for(const x of [a,-gap,gap,b-.148])m.post(x,0,0,h-.126,.079,beam);
  m.box(gum,(a+b)/2,h-.168,0,b-a,.193,.194);
  for(const [left,right] of [[a,-gap],[gap,b-.148]]){
    const x=(left+right)/2,w=right-left;
    m.solid(x,0,0,w,h,.137,'screen');
    m.box(beam,x,.41,0,w,.82,.118);
    m.box(0xbdae83,x,2.013,0,w,2.36,.054,STRAW);
    if(!m.near)continue;
    const n=Math.ceil(w/.764);
    for(let i=0;i<n;i++){
      const u=x+w*((i+.5)/n-.5);
      for(const s of signs){
        m.box(0x845134,u,.411,.06*s,w/n-.124,.531,.034,PLANK);
        m.part(ring,oak,u,1.842,.043*s,.197,.197,.196);
      }
      for(let j=-2;j<=2;j++)m.box(beam,u+j*w/n*.172,2,0,.022,2.353,.088);
      m.box(walnut,u+w/(2*n),1.627,0,.051,3.149,.107);
    }
    for(const v of [.119,.71,.843,1.032,1.634,2.05,2.792,2.951])
      m.box(beam,x,v,0,w,.039,.129);
  }
  blind(m,0,h-.216,0,gap*2-.147,.627,true);
  m.reset();
}

// Continuous, scalloped apron with a carved return under each post.
function apron(){
  const path=new T.Shape();
  path.moveTo(-1.241,.449);path.lineTo(-1.241,.144);
  path.bezierCurveTo(-1.068,.153,-1.16,.287,-.983,.268);
  path.bezierCurveTo(-.872,.246,-.891,.328,-.758,.316);
  path.bezierCurveTo(-.416,.298,-.421,.329,0,.295);
  path.bezierCurveTo(.421,.329,.416,.298,.758,.316);
  path.bezierCurveTo(.891,.328,.872,.246,.983,.268);
  path.bezierCurveTo(1.16,.287,1.068,.153,1.241,.144);
  path.lineTo(1.241,.449);path.closePath();
  return new T.ExtrudeGeometry(path,{depth:.049,curveSegments:7,bevelSegments:2,bevelSize:.009,bevelThickness:.008});
}
const skirt=apron();

function canopy(m){
  const {x,z,length:l,width:w}=bed;
  m.frame(x,0,z);
  m.solid(0,0,0,l,bed.top,w,'bed');
  m.solid(0,2.116,0,l+.178,.318,w+.159,'bed-crown');
  m.box(ink,0,.446,0,l+.061,.108,w+.067);
  m.box(0x97673d,0,.501,0,l+.003,.029,w+.015,PLANK);
  const p=l/2-.06,q=w/2-.06;
  for(const s of signs){
    const u=s*p;
    m.box(walnut,0,2.324,q*s,l+.149,.119,.132);
    m.box(walnut,u,2.333,0,.138,.136,w+.143);
    m.box(honey,0,2.392,q*s,l+.227,.029,.154);
    m.box(honey,u,2.392,0,.146,.03,w+.182);
    m.box(beam,0,2.328,1.066*s,l-.018,.103,.105);
    m.box(beam,u,.818,0,.084,.098,w-.088);
    m.box(walnut,u,1.119,0,.105,.065,w-.088);
    for(const t of signs){
      const v=t*q;
      m.solid(u,.492,v,.123,1.859,.123,'bedpost');
      m.box(gum,u,.231,v,.147,.448,.153);
      m.part(shaft,walnut,u,1.375,v,.054,1.852,.054);
      if(!m.near)continue;
      m.part(finial,honey,u,2.397,v,.87,.872,.87);
      for(const a of [.063,.154,.392,.542,1.129,2.093,2.254]){
        m.part(shaft,0x96613e,u,a,v,.071,.056,.071);
        m.part(shaft,brass,u,a+.023,v,.073,.012,.073,0,0,0,METAL);
      }
      for(const a of [.389,.495,2.26])m.box(0xa97442,u*.994,a,v,.152,.024,.154);
    }
    if(m.near){
      m.part(skirt,beam,0,0,q*s-.024);
      m.box(0xb78645,0,.366,q*s+s*.032,2.371,.012,.012);
      for(let j=-5;j<=5;j++){
        m.box(beam,u,.806,j*.148,.037,.574,.033);
        if(j%2===0)m.box(0x996341,u,.974,j*.148,.045,.189,.189,0,PI/4);
      }
      for(let j=-7;j<=7;j++)m.box(honey,j*.155,2.236,q*s,.029,.151,.049);
      for(const j of [-.76,-.382,0,.382,.76])m.box(beam,u,.25,j,.065,.344,.071);
    }
  }
  // Both long sides are open. Put the lattice on the short rails, so a
  // second sleeper can get in without crossing a solid rail.
  if(m.near){
    for(const s of signs)for(const v of [-.61,-.31,0,.31,.61]){
      m.part(ring,oak,s*p,.968,v,.126,.126,.127,0,half);
    }
    m.box(0xcdc196,0,2.327,0,l-.184,.025,w-.163,CLOTH);
    for(let j=-2;j<=2;j++)m.box(beam,j*.455,2.357,0,.035,.037,w-.147);
  }else{
    m.box(0xe5d8b7,0,.573,0,l-.14,.142,w-.136,CLOTH);
    m.box(0x688c88,.344,.687,0,l-.937,.136,w-.151,CLOTH);
  }
  m.reset();
}

export function bedchamber(m,h){
  windowBay(m,h);
  roomScreen(m,h);
  canopy(m);
  chamberCabinetry(m);
  const x=bed.x-1.643,z=bed.z-1.661;
  table(m,x,z,.776,.772,.726,'nightstand');
  // A low chest across the main hall leaves the entire foot aisle open.
  m.frame(court.wallX-.751,0,8.546,-half);
  table(m,0,0,2.317,.744,.724,'chest');
  if(m.near){
    m.box(0x7e462a,0,.324,0,2.133,.597,.667);
    for(const u of [-.743,0,.743]){
      m.box(beam,u,.341,.332,.68,.504,.045,PLANK);
      m.box(oak,u,.345,.36,.548,.397,.025,PLANK);
      m.part(shaft,brass,u,.419,.388,.039,.026,.039,half,0,0,METAL);
    }
    m.box(0xab9e76,-.414,.735,0,.99,.025,.612,STRAW);
    for(let i=0;i<3;i++){
      const y=.787+i*.076;
      m.box(i===1?0xc0ac82:0x495c56,-.532,y,0,.367,.076,.49,CLOTH,0,.07*i);
      m.box(0xdecfa6,-.532,y+.002,0,.361,.059,.492,CLOTH,0,.07*i);
    }
    kettle(m,.623,.726,.051,celadon);
  }
  m.reset();
  if(!m.near)return;
  kettle(m,x+.058,.729,z-.096,celadon);
  m.part(shaft,0x708784,x-.199,.761,z-.231,.052,.072,.052,0,0,0,PAINT);
  m.part(pearl,0x45372c,x-.199,.789,z-.231,.046,.008,.046);
  // A reading lantern on its own turned stand. The hard contact is
  // contained in the nightstand's footprint.
  m.part(shaft,walnut,x-.134,.762,z+.215,.186,.069,.186);
  m.part(shaft,beam,x-.232,1.306,z+.224,.026,1.101,.026);
  m.part(shaft,honey,x-.059,1.817,z+.224,.023,.421,.023,0,0,half);
  lantern(m,x+.068,1.328,z+.224,.132);
  m.part(finial,brass,x-.232,1.838,z+.224,.582,.631,.582,0,0,0,METAL);
  lantern(m,-2.371,h-.756,7.514,.143);
  // Bound rush mat, on the approach side, out of the doorway.
  m.frame(bed.x+.19,0,bed.z-1.902);
  m.box(0x615340,0,.021,0,2.244,.018,1.354,STRAW);
  m.box(0xae986a,0,.032,0,2.123,.009,1.227,STRAW);
  for(const s of signs){
    m.box(0x766139,s*.986,.038,0,.024,.006,1.224);
    for(let i=0;i<31;i++)m.box(0x91835c,s*1.083,.029,-.604+i*.04,.17,.009,.014,STRAW);
  }
  m.reset();
}
