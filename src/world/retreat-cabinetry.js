import * as T from 'three/webgpu';
import {brass,oak,ink,cedar,gum,signs,half,PI,METAL,CLOTH,LIME,STRAW,PAINT} from './landmark-joinery.js';
import {PLANK} from './architectural-mesh.js';
import {table} from './relay-cabinetry.js';
import {court} from './retreat-plan.js';

const ring=new T.TorusGeometry(1,.046,6,44);
const disk=new T.CylinderGeometry(1,1,1,40);
const peg=new T.CylinderGeometry(1,1,1,12);
const bud=new T.SphereGeometry(1,10,8);
const gold=0xcda967,celadon=0x73928a,walnut=0x59311e;
const moonX=-4.512,moonY=1.826,radius=1.014;
const plaster=new T.Shape();
plaster.moveTo(-1.135,-1.148);
plaster.lineTo(-1.135,1.148);
plaster.lineTo(1.135,1.148);
plaster.lineTo(1.135,-1.148);
plaster.closePath();
const opening=new T.Path();
opening.absarc(0,0,radius,0,PI*2,false);
plaster.holes.push(opening);
const panel=new T.ExtrudeGeometry(plaster,{depth:.201,bevelEnabled:false,curveSegments:22});

// A real opening behind the two pillows. The uninterrupted sill prevents
// stepping out into the orchard while the round reveal lets in the view.
export function rearWall(m,h){
  const {wallX,rear}=court;
  for(const [l,r] of [[-wallX,moonX-1.135],[moonX+1.135,wallX]])
    m.wall({x:(l+r)/2,z:rear,w:r-l,h,blank:true,tone:0xc6ab7d,beams:gum});
  m.solid(0,0,rear-.089,wallX*2,h,.217);
  m.frame(moonX,0,rear);
  m.part(panel,0xc6ab7d,0,moonY,-.209,1,1,1,0,0,0,LIME);
  for(const [l,r] of [[0,moonY-1.148],[moonY+1.148,h]])
    m.box(0xc6ab7d,0,(l+r)/2,-.109,2.271,r-l,.201,LIME);
  m.box(gum,0,.228,-.111,2.27,.456,.211);
  for(const s of signs)m.part(ring,walnut,0,moonY,-.109+s*.097,radius,radius,1.179);
  if(m.near){
    m.part(ring,oak,0,moonY,-.213,.965,.965,.51);
    for(const s of signs){
      for(const a of [.573,.747,.88]){
        const b=Math.sqrt(radius**2-a*a);
        m.box(gum,s*a,moonY,-.098,.041,b*2,.061);
        m.box(gum,0,moonY+s*a,-.119,b*2,.037,.051);
      }
      for(let i=-2;i<=2;i++){
        for(const t of signs)m.box(cedar,i*.219,moonY+s*.663,-.098,.147,.021,.042,0,0,0,t*PI/4);
      }
    }
    m.box(cedar,0,.67,-.178,2.195,.076,.464,PLANK);
  }
  m.reset();
}

function drawerPull(m,x,y,z){
  m.part(peg,brass,x,y,z,.033,.047,.033,half,0,0,METAL);
  m.part(ring,gold,x,y-.042,z+.031,.054,.051,.179,0,0,0,METAL);
}

function wardrobe(m){
  m.frame(-1.825,0,court.rear-.649,PI);
  m.solid(0,0,0,2.816,2.336,.757,'armoire');
  m.box(gum,0,1.184,-.289,2.619,2.059,.096);
  for(const u of [-1.316,-.483,1.316])m.box(walnut,u,1.122,0,.084,2.215,.637);
  for(const y of [.212,2.171,2.252])m.box(y===2.171?oak:gum,0,y,0,2.78+y*.039,.086,.745,PLANK);
  for(const s of signs){
    const x=.417+.441*s;
    m.box(cedar,x,1.394,.239,.864,1.493,.104,PLANK);
    if(!m.near)continue;
    m.box(0x935b36,x,1.396,.294,.686,1.24,.031,PLANK);
    for(const t of signs){
      m.box(gum,x+t*.363,1.396,.314,.029,1.328,.028);
      m.box(oak,x,1.396+t*.65,.314,.731,.037,.028);
      m.box(0x71432a,x,1.396+t*.469,.317,.543,.025,.021);
      m.box(brass,.419+s*.093,1.371+t*.138,.336,.072,.072,.025,METAL,0,0,PI/4);
    }
    m.part(disk,brass,.42+s*.099,1.372,.335,.087,.024,.087,half,0,0,METAL);
    drawerPull(m,.42+s*.099,1.386,.356);
    m.box(0x845137,x,.438,.248,.868,.34,.128,PLANK);
    drawerPull(m,x,.458,.326);
    m.box(gum,s*1.193,.097,.228,.114,.186,.111);
  }
  for(let i=0;i<=3;i++){
    const y=.26+.463*i;
    m.box(oak,-.897,y,0,.828,.052,.587,PLANK);
    if(!m.near)continue;
    // Rolled bedding and folded cloth in the open bay.
    if(i===2)for(const s of signs)
      m.part(peg,s<0?0x6c8d82:0xc7a179,-.897+.167*s,y+.168,.039,.143,.454,.143,half,0,0,CLOTH);
    else for(let j=0;j<=2;j++){
      const u=-.919+.031*j;
      m.box([0x9f835c,0xc9bfa2,0x4b7370][(i+j)%3],u,y+.085+.103*j,.044,.624,.104,.456,CLOTH);
      m.box(0xd3b981,u+.158,y+.085+.103*j,.273,.036,.094,.012,CLOTH);
    }
  }
  m.reset();
}

function dressingTable(m){
  m.frame(-court.wallX+.613,0,8.454,half);
  table(m,0,0,1.827,.726,.754,'vanity');
  m.solid(0,.755,-.076,.821,.945,.209,'mirror');
  table(m,0,.903,.541,.509,.401,'vanity-seat');
  if(m.near){
    m.box(0x587e74,0,.427,.901,.532,.051,.491,CLOTH);
    m.box(0xb29862,0,.764,-.013,1.486,.019,.54,STRAW);
    m.box(gum,0,.819,-.096,.804,.094,.312);
    for(const s of signs){
      m.part(peg,walnut,.407*s,1.048,-.12,.026,.496,.026);
      m.part(bud,brass,.409*s,1.327,-.119,.047,.069,.043,0,0,0,METAL);
    }
    m.part(disk,0x9f9c73,0,1.281,-.121,.373,.054,.373,half,0,0,METAL);
    m.part(ring,brass,0,1.281,-.081,.371,.371,1.08,0,0,0,METAL);
    m.part(ring,0xddc587,0,1.281,-.087,.337,.337,.423,0,0,0,METAL);
    for(let i=0;i<24;i++){
      const a=i*PI/12;
      m.part(bud,gold,.354*Math.sin(a),1.281+.354*Math.cos(a),-.079,.007,.007,.016,0,0,0,METAL);
    }
    m.box(0x753525,.579,.87,.087,.342,.196,.316,PLANK);
    m.box(0xa4673b,.579,.972,.087,.36,.034,.326,PLANK);
    drawerPull(m,.579,.907,.251);
    for(let i=0;i<3;i++){
      m.part(peg,i===1?celadon:0xac5342,-.69+.145*i,.818,.124,.067,.082,.067,0,0,0,PAINT);
      m.part(peg,gold,-.69+.145*i,.861,.124,.069,.017,.069,0,0,0,METAL);
    }
    m.box(0xdbc799,-.086,.793,.186,.252,.024,.035);
    for(let i=0;i<17;i++)m.box(0xdbba83,-.194+.013*i,.791,.223,.007,.013,.075);
  }
  m.reset();
}

export function chamberCabinetry(m){
  dressingTable(m);
  wardrobe(m);
}
