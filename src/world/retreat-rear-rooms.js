import * as T from 'three/webgpu';
import {oak,cedar,gum,ink,signs,half,PI,CLOTH,METAL,STRAW,PAINT} from './landmark-joinery.js';
import {PLANK} from './architectural-mesh.js';
import {table,kettle,cakes} from './relay-cabinetry.js';
import {lantern,blind,cane} from './retreat-timber.js';
import {court,daybed,teaTable} from './retreat-plan.js';

const {sin,cos}=Math;
const {wingX,wingZ,wingBack,outer,inner}=court;
const timber=0x61422b,cream=0xc6b188,pine=0x527571;
const rear=court.rear-wingZ,door=court.sideDoor-wingZ;
const petal=new T.SphereGeometry(1,8,6);
const pin=new T.CylinderGeometry(1,1,1,16);
const wheel=new T.TorusGeometry(1,.063,6,32);
const vessel=new T.LatheGeometry([[0,0],[.123,0],[.114,.052],[.193,.217],
  [.188,.303],[.086,.429],[.061,.589],[.095,.635],[.063,.646],[.048,.598],[.055,.451]]
  .map(a=>new T.Vector2(...a)),24);

export function blossomVase(m,x,y,z){
  m.part(vessel,0x718e82,x,y,z,1,1,1,0,0,0,PAINT);
  if(!m.near)return;
  for(let j=0;j<4;j++){
    const angle=j*2.4;
    const height=.393+.482*(.5+.5*sin(7.43*j));
    let a=x,b=y+.49,c=z;
    for(let k=0;k<6;k++){
      const d=x+(k+.38)*cos(angle)*.093,e=y+.56+height*(k+1)/6;
      const f=z+(k+.38)*sin(angle)*.039;
      m.strut([a,b,c],[d,e,f],.019,.019,ink);
      a=d;b=e;c=f;
      if(k<1)continue;
      const u=d+.104*cos(k+j),v=e+.077+.032*sin(k),w=f+.042*sin(angle);
      m.strut([d,e,f],[u,v,w],.011,.012,ink);
      for(let n=0;n<5;n++){
        const r=n*2*PI/5;
        m.part(petal,(k+n)%3?0xe3b0a3:0xeecbbb,u+.027*cos(r),v+.027*sin(r),w,.027,.024,.016);
      }
      m.part(petal,0xbf814b,u,v,w-.015,.013,.013,.014);
    }
  }
}

function rearWindow(m,h,side,x,w){
  const span=w-1.106,lo=.91,hi=h-.42;
  m.solid(x,0,rear-.076,w,h,.191);
  m.frame(x,0,rear);
  m.box(timber,0,lo*.5,-.079,w,lo,.185);
  m.box(cream,0,(h+hi)*.5,-.086,w,h-hi,.193);
  m.box(oak,0,lo,-.139,w,.084,.411,PLANK);
  for(const s of signs){
    m.box(gum,s*(w+span)/4,h/2,-.087,(w-span)/2,h,.171);
    m.box(cedar,s*span/2,h/2,-.108,.148,h,.253);
    if(m.near){
      m.box(0x785038,s*(w+span)/4,1.63,-.177,.319,1.736,.051);
      // Open shutters on either side of the distant view.
      for(let j=0;j<5;j++)m.box(timber,s*(span/2-.128-j*.13),(lo+hi)*.5,-.139,.035,hi-lo,.059);
      for(let j=0;j<7;j++)m.box(timber,s*(span/2-.359),lo+.154+j*.237,-.151,.654,.029,.064);
      blind(m,s*span*.249,hi+.074,-.229,span*.478,side*s>0?.351:.53,true);
    }
  }
  if(m.near){
    for(const y of [lo+.155,hi-.196])m.box(gum,0,y,-.11,span,.052,.067);
    for(let i=-8;i<=8;i++)for(const y of [lo+.071,hi-.079])m.box(gum,i*.164,y,-.122,.038,.202,.065);
    for(let i=-3;i<=3;i++)m.box(cedar,i*.726,.453,-.184,.633,.589,.059,PLANK);
  }
  m.reset();
}

function guestCouch(m){
  const x=daybed.x+wingX,z=daybed.z-wingZ;
  const {length:l,width:w,top}=daybed;
  m.frame(x,0,z);
  m.solid(0,0,0,l,top,w,'guest-couch');
  m.solid(0,.375,w*.5,l,.637,.09,'guest-rail');
  m.box(gum,0,.388,0,l,.139,w);
  m.box(oak,0,.482,0,l+.066,.061,w+.046,PLANK);
  m.box(0x765139,0,.294,-.556,l-.327,.134,.072,PLANK);
  for(const s of signs){
    m.solid(s*1.264,.388,0,.094,.656,w,'guest-rail');
    m.box(gum,s*1.269,.882,0,.115,.087,w+.087);
    for(const t of signs){
      m.box(gum,s*1.233,.488,t*.563,.109,.955,.112);
      for(const y of [.096,.337,.94])m.box(oak,s*1.233,y,t*.563,.152,.055,.155);
    }
    for(let j=-3;j<=3;j++)m.box(gum,s*1.266,.693,j*.139,.047,.345,.045);
  }
  if(m.near){
    for(const y of [.642,.981])m.box(gum,0,y,.597,l,.065,.079);
    for(let j=-9;j<=9;j++){
      m.box(cedar,.128*j,.796,.6,.027,.359,.037);
      if(j%2===0)m.part(wheel,oak,.128*j,.806,.591,.111,.118,.157);
    }
    m.box(0xac9065,0,.024,-1.336,l,.029,1.154,STRAW);
    for(const s of signs)m.box(0x535b4d,0,.044,-1.336+s*.504,l-.108,.013,.048,STRAW);
  }else m.box(0xe9d3aa,0,.574,0,l-.15,.134,w-.13,CLOTH);
  m.reset();
  table(m,-2.783,z-.849,.689,.735,.733,'lampstand');
  table(m,.907,4.333,1.828,.704,.833,'guest-chest');
  if(!m.near)return;
  blossomVase(m,1.392,.836,4.301);
  lantern(m,-2.824,1.538,z-.802,.161);
  cane(m,-2.824,2.513,z-.802,1.132,.022);
  // Towels and a wash bowl beneath the rolled bamboo blind.
  for(let i=0;i<4;i++)m.box(i%2?0xb19462:0xa7ab91,.438,.872+.072*i,4.462,.691,.072,.27,CLOTH);
  for(let j=0;j<5;j++)m.part(pin,j===4?0x698481:0x9bad9a,.617,.842+j*.023,4.113,.129+.022*j,.027,.129+.022*j,0,0,0,PAINT);
}

function teaRoom(m){
  const x=teaTable.x-wingX,z=teaTable.z-wingZ;
  m.frame(x,0,z);
  table(m,0,0,1.764,.936,.702,'tea-table');
  for(const s of signs){
    table(m,0,teaTable.step*s,.828,.498,.409,'tea-seat');
    m.box(pine,0,.423,teaTable.step*s,.795,.043,.48,CLOTH);
  }
  if(m.near){
    m.box(0xb49063,0,.712,0,1.631,.018,.774,STRAW);
    for(const s of signs){
      m.part(pin,0x5d3823,0,.735,.271*s,.092,.022,.092);
      m.part(wheel,0xb29462,0,.745,.271*s,.085,.085,.118,half,0,0,METAL);
    }
    kettle(m,.543,.721,-.04,0x87a699);
    cakes(m,-.511,.721,.034);
    m.box(0x907b59,0,.023,0,2.847,.025,3.367,STRAW);
    for(const s of signs){
      m.box(pine,s*1.359,.039,0,.069,.011,3.287,CLOTH);
      m.box(pine,0,.039,s*1.605,2.712,.011,.062,CLOTH);
    }
  }
  m.reset();
  // A sideboard for the unglazed trays and loose tea. Keep the centre
  // of the outer wall open for a second view across the water.
  table(m,2.914,4.937,.763,1.863,.773,'tea-cabinet');
  table(m,2.913,9.682,.764,1.2,.706,'vase');
  if(!m.near)return;
  blossomVase(m,2.987,.708,9.811);
  for(let i=0;i<5;i++){
    const x=2.959+.103*cos(i*2.7),z=4.316+.267*i;
    m.part(pin,i%2?pine:0x944c35,x,.935,z,.118,.319,.118,0,0,0,PAINT);
    m.part(pin,oak,x,1.092,z,.121,.033,.121);
    m.part(wheel,0xceb278,x,.979,z,.117,.117,.233,half,0,0,METAL);
  }
}

export function rearRooms(m,h,side){
  const x=(outer-inner)*.5*side,wall=side*outer,w=inner+outer;
  rearWindow(m,h,side,x,w);
  const a=door-1.152,b=door+1.152;
  for(const [l,r] of [[wingBack,a],[b,rear]]){
    m.wall({x:-inner*side,z:(l+r)*.5,w:r-l,h,turn:-side*half,bays:1,beams:timber,tone:cream,blank:r-l<1.57});
    m.solid(-inner*side,0,(l+r)*.5,.244,h,r-l);
  }
  for(const z of [a,b])m.post(-inner*side,z,0,h-.147,.092,timber);
  m.frame(-inner*side,0,door,-side*half);
  m.box(gum,0,h-.206,0,2.418,.27,.185);
  m.solid(0,h-.348,0,2.418,.27,.185,'lintel');
  blind(m,0,h-.308,0,2.019,.417,true);
  m.reset();
  const span=rear-wingBack,mid=wingBack+span/2;
  for(const s of signs){
    const z=mid+s*(1.693+span*.5)*.5;
    m.wall({x:wall,z,w:span/2-1.693,h,turn:side*half,bays:1,beams:timber,tone:cream,blank:true});
  }
  m.solid(wall,0,mid,.219,h,span);
  m.frame(wall,0,mid,side*half);
  m.rail(0,0,0,3.388,timber,.969);
  blind(m,0,h-.276,0,3.272,.647,true);
  m.reset();
  if(m.near)lantern(m,x,h-.746,door+.389,.16);
  if(side>0)teaRoom(m);else guestCouch(m);
}
