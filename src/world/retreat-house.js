import * as T from 'three/webgpu';
import { joinery, ink, gum, oak, cedar, signs, half, PI, PAINT, STONE, PAVING, LIME, CLOTH, STRAW } from './landmark-joinery.js';
import { PLANK } from './architectural-mesh.js';
import { table, kettle, cakes } from './relay-cabinetry.js';
import { verandaZheng } from './retreat-zheng.js';
import { arbor,blind,cane,hurdle,lantern,rafters,wicket } from './retreat-timber.js';
import { beds } from './retreat-plan.js';

const pin=new T.CylinderGeometry(1,1,1,12);
const pot=new T.LatheGeometry([[.046,0],[.053,.016],[.094,.104],[.09,.127],[.06,.168],
  [.049,.191],[.046,.243],[.056,.256],[.043,.257],[.039,.244],[.035,.2]].map(v=>new T.Vector2(...v)),21);
const lime=0xc6ab7d,beam=0x67432a,glaze=0x81a298;
const linen=0xb5af83;

// The screen and its outer paper skins are separate from the open aisle.
// Hold a row of rails across the head rather than covering the doorway.
function shutters(m,x,z,w,h,turn=0) {
  m.frame(x,0,z,turn);
  m.box(gum,0,h-.216,0,w,.43,.156);
  const n=Math.round((w-1.42)/.63);
  for(const s of signs){
    const u=s*(w/2-.632);
    m.solid(u,0,0,1.266,h,.143);
    m.box(beam,u,.349,0,1.26,.692,.139);
    for(let i=0;i<2;i++){
      const v=u+(i-.5)*.631;
      m.box(0x93835f,v,1.671,0,.612,2.007,.042,PAINT);
      if(!m.near)continue;
      for(const t of signs){
        m.box(oak,v+t*.291,1.344,0,.039,2.688,.105);
        m.box(0x774c31,v,.344,t*.067,.488,.505,.034);
        m.box(0x4c3021,v,1.681+t*.958,0,.59,.063,.113);
      }
      for(let j=-2;j<=2;j++)m.box(beam,v+.098*j,1.66,0,.016,1.882,.078);
      for(let j=0;j<8;j++)m.box(beam,v,.893+j*.222,0,.573,.021,.083);
      for(const j of [0,1,6,7]){
        for(const t of signs)m.box(oak,v+t*.167,.775+j*.222,0,.163,.016,.084,0,0,0,PI/4);
      }
    }
    m.post(s*(w/2-1.257),0,0,h-.19,.081);
  }
  m.solid(0,h-.449,0,w,.449,.15,'lintel');
  if(m.near)for(let i=0;i<n;i++){
    const u=w*((i+.5)/n-.5);
    m.box(0x756841,u,h-.329,-.081,w/n-.026,.137,.039,PAINT);
    m.box(oak,u,h-.353,-.1,.073,.073,.022,0,0,0,PI/4);
  }
  m.reset();
}

function furnishings(m) {
  // Woven mats, a rolled quilt and a headrest behind the sleeping screen.
  m.frame(-3.39,0,7.97);
  table(m,0,0,2.833,1.19,.427,'divan');
  m.box(linen,0,.464,0,2.743,.073,1.093,STRAW);
  m.part(pin,0x678374,-.951,.609,0,.157,.907,.158,half,.034,0,CLOTH);
  m.part(pin,0x668588,.877,.652,0,.214,1.097,.193,half,0,0,CLOTH);
  if(m.near)for(const s of signs){
    cane(m,-1.338,1.277,s*.518,1.922,.043);
    cane(m,1.338,1.277,s*.518,1.922,.043);
    cane(m,0,2.161,s*.518,2.829,.039,'x');
    m.box(0xdcd4bc,-1.259,1.387,s*.511,.129,1.481,.064,CLOTH);
  }
  m.reset();
  m.frame(3.45,0,8.87);
  m.solid(0,0,0,2.87,2.48,.482,'case');
  for(const x of [-1.405,0,1.405])m.box(gum,x,1.214,0,.07,2.427,.452);
  for(let j=0;j<=5;j++){
    const y=.121+j*.464;
    m.box(cedar,0,y,0,2.879,.064,.469);
    if(!m.near||j===5)continue;
    for(const s of signs){
      if((j+s+2)%3===1){
        m.part(pot,j%2?0x587385:glaze,s*.674,y+.033,0,1.365,1.365,1.365,0,0,0,PAINT);
        continue;
      }
      for(let i=0;i<3;i++)for(let k=0;k<2+((i+j)%4);k++){
        const u=s*(.276+i*.422),v=y+.072+k*.078;
        m.box((i+j)%2?0x45473c:0x46585d,u,v,0,.368,.078,.343,CLOTH);
        m.box(0xe3d0aa,u,v,-.167,.349,.057,.019,LIME);
        m.box(ink,u+.131,v,-.181,.022,.079,.024);
      }
    }
  }
  m.reset();
  m.box(0x736045,0,1.877,9.149,2.485,1.586,.051);
  m.box(0xe0d0af,0,1.877,9.119,2.396,1.51,.029,CLOTH);
  for(const s of signs)m.part(pin,ink,0,1.877+.79*s,9.108,.036,2.747,.036,0,0,half);
  table(m,0,8.446,2.484,.707,.816,'desk');
  if(m.near){
    m.part(pot,glaze,1,.818,8.41,1.42,1.42,1.42,0,0,0,PAINT);
    m.box(0xe7dcbe,-.174,.82,8.415,1.241,.009,.486,CLOTH);
    m.part(pin,ink,.683,.841,8.358,.115,.047,.086,0,0,0,STONE);
    for(const s of signs)m.part(pin,oak,-.137+s*.635,.843,8.427,.032,.531,.032,half);
    m.part(pin,cedar,.19,.84,8.405,.011,.489,.011,half,-.61);
  }
}

export function retreatHouse(near){
  const m=joinery(near);
  const h=3.374,z=5.76,w=10.53;
  m.dais(0,0,z,11.445,7.876);
  m.solid(0,-1.02,z,11.412,1.011,7.817,'base');
  for(const x of [-5.265,-1.755,1.755,5.265])m.post(x,2.204,0,h-.129,.132,beam);
  m.box(beam,0,h-.184,2.204,w+.618,.237,.243);
  m.solid(0,h-.296,2.204,w+.618,.27,.243,'lintel');
  for(const s of signs)blind(m,3.51*s,h-.291,2.197,3.159,s<0?.963:.672,true);
  for(const s of signs){
    m.wall({x:s*w*.5,z:7.18,turn:s*half,w:4.46,h,bays:2,beams:beam,tone:lime,trim:0x756841});
    m.solid(s*(w/2-.081),0,7.18,.24,h,4.47);
    m.frame(s*w*.5,0,3.573,half);
    m.rail(0,0,0,2.654,beam,.804);
    m.reset();
    m.box(beam,s*w*.5,h-.159,3.579,.214,.258,2.91);
    lantern(m,s*4.74,h-.684,2.053,.176);
    lantern(m,s*1.53,h-.756,7.64,.152);
  }
  m.wall({x:0,z:9.41,w,h,bays:3,beams:beam,tone:lime,trim:0x756841,blank:true});
  m.solid(0,0,9.321,w,h,.217);
  shutters(m,0,4.96,6.439,h);
  for(const s of signs){
    m.wall({x:s*4.239,z:4.959,w:2.069,h,turn:PI,bays:1,tone:lime,trim:0x756841});
    m.solid(s*4.239,0,5.022,2.07,h,.206);
  }
  for(const x of [-5.265,-1.755,1.755,5.265]){
    m.box(beam,x,h-.111,5.802,.203,.268,7.331);
    m.post(x,9.177,0,h-.091,.117);
    if(near)m.strut([x,h-.709,2.265],[x,h-.168,2.852],.095,.106,oak);
  }
  m.box(0x563523,0,h+.036,5.823,10.648,.113,7.325);
  if(near)for(let i=0;i<36;i++)m.box(0x744630,(i-17.5)*.29,h-.046,5.823,.045,.064,7.32);
  m.box(0x795338,0,h-.688,2.075,2.324,.556,.118);
  for(const s of signs)m.box(ink,s*.78,h-.341,2.081,.021,.295,.021);
  m.solid(0,h-.969,2.075,2.324,.556,.118,'plaque');
  if(near){

    for(let i=0;i<32;i++){
      m.box(i%3?0x956949:0x875e41,0,.002,1.853+(i+.5)*.244,11.254,.02,.241,PLANK);
    }
  }
  // The edge of the zither is within the seated performer's elbow arc.
  for(const s of signs){
    m.frame(3.51*s,.012,3.87);
    table(m,0,0,s<0?1.262:1.557,.428,.408,'bench');
    m.box(0x948968,0,.424,0,s<0?1.16:1.485,.034,.384,STRAW);
    table(m,0,s<0?-.493:-.591,1.804,.54,s<0?.672:.703,'table');
    if(near){
      if(s<0)verandaZheng(m);
      else{
        kettle(m,.532,.705,-.641,glaze);
        cakes(m,.047,.705,-.675);
        for(const u of [-.354,.354])m.part(pin,0x72472b,u,.72,-.486,.106,.024,.106);
      }
    }
    m.reset();
  }
  // A low listening stool turned towards the strings. Its back clears
  // the paper screen and both feet fit beside the end of the bench.
  m.frame(-4.694,.012,4.119,-.582);
  table(m,0,0,.541,.38,.398,'listening-stool');
  m.box(0x978f68,0,.416,0,.51,.036,.357,STRAW);
  m.reset();
  furnishings(m);
  // A sleeping room beyond the woven partition, with an open side entry.
  m.frame(-1.725,0,7.087,half);
  for(const u of [-2.046,.697,2.046])m.post(u,0,0,h-.115,.072,beam);
  m.solid(-.664,0,0,2.719,h,.106,'screen');
  m.box(0xbda271,-.664,1.614,0,2.723,3.184,.079,STRAW);
  for(let j=-4;j<=4;j++)cane(m,-.661+j*.294,1.617,0,3.177,.028,'y',0x866537,false);
  for(let j=0;j<4;j++)cane(m,-.657,.274+j*.862,0,2.837,.037,'x');
  blind(m,1.371,3.265,0,1.261,.857,true);
  m.reset();
  rafters(m,0,z,h,12.897,9.101,2.431);
  m.roof(0,h,z,12.897,9.101,2.431,{straw:true,end:.852});
  return {geometry:m.finish(),...m.site};
}

function bedFrame(m,x,z,i){
  m.solid(x,0,z,2.19,.244,1.067,'flowers');
  m.box(0x554435,x,.068,z,2.144,.13,1.031,LIME);
  for(const s of signs){
    m.box(0x847d68,x+s*1.049,.09,z,.122,.196,1.148,STONE);
    const count=m.near?5:1;
    for(let j=0;j<count;j++)m.box((j+i)%2?0x8d846f:0x7b7a6a,
      x+1.986*((j+.5)/count-.5),.09,z+s*.508,1.986/count-.007,.201,.134,STONE);
  }
}

export function yard(near){
  const m=joinery(near);
  wicket(m);
  for(const s of signs){
    hurdle(m,s*5.086,-6.68,7.106,0,.812);
    hurdle(m,s*8.64,-3.395,6.544,half,.974);
    hurdle(m,s*6.902,9.213,3.451,0,1.195);
    const x=s*2.022;
    cane(m,x,.682,-6.257,1.487,.049);
    m.solid(x,0,-6.257,.122,1.401,.118,'lamp');
    cane(m,x,1.387,-6.11,.456,.031,'z');
    lantern(m,x,1.006,-5.958,.121);
  }
  arbor(m);
  // Porch treads lead into the same continuous, slightly sloping path.
  for(let i=0;i<2;i++){
    const top=(i+1)*.111,z=1.276+i*.364;
    m.floor(0,top,z,3.29,.372);
    m.box(ashStone,0,top-.115,z,3.29,.23,.37,PAVING);
    m.solid(0,-.195,z,3.29,top+.187,.366,'step');
  }
  beds.forEach(({x,z},i)=>bedFrame(m,x,z,i));
  const u=-3.64;
  m.frame(u,0,-3.32);
  table(m,-1.176,0,.738,.72,.504,'tea-tray');
  if(near){
    m.box(0x3f535d,-1.167,.544,0,.348,.08,.484,CLOTH,0,.233);
    m.box(lime,-1.167,.544,-.009,.349,.054,.484,CLOTH,0,.233);
    m.box(lime,-1.22,.585,-.107,.072,.008,.212,CLOTH,0,.233);
  }
  m.reset();
  return {geometry:m.finish(),...m.site};
}

const ashStone=0x948b79;
export function jetty(near){
  const m=joinery(near);
  for(const [z,d,w] of [[-16.878,11.756,2.37],[-24.795,4.1,4.036]]){
    m.floor(0,0,z,w,d);
    m.solid(0,-.251,z,w,.242,d,'deck');
    const n=near?Math.round(d/.246):1;
    for(let i=0;i<n;i++)m.box(i%3?0x946b48:0x805c40,0,-.056,z+d*((i+.5)/n-.5),w,.112,d/n-.005,PLANK);
    for(const s of signs)m.box(gum,s*(w/2-.156),-.19,z,.164,.175,d);
  }
  for(const s of signs)for(let i=0;i<=8;i++){
    const x=(i>6?1.855:1.087)*s,z=-11.327-i*1.89;
    m.part(pin,beam,x,-.698,z,.091,2.423,.091);
    m.solid(x,-1.9,z,.191,2.42,.191,'post');
    if(!near)continue;
    m.part(pin,oak,x,.512,z,.097,.036,.097);
    for(let j=0;j<4;j++)m.part(pin,0x9f8656,x,.251+.038*j,z,.104,.036,.104,0,0,0,STRAW);
    if(i>0&&i<=6)m.box(oak,x,.295,z+.945,.071,.079,1.922);
    if(i===6)lantern(m,x,.915,z,.136);
    if(i===6)m.box(beam,x,.831,z+.169,.076,1.091,.081);
    if(i===6)m.box(beam,x,1.414,z+.087,.076,.089,.357);
  }
  table(m,0,-24.86,1.537,.43,.433,'bench');
  // A low side table, a creel and a spare bamboo rod.
  table(m,-1.18,-24.76,.681,.63,.306,'creel');
  if(near){
    m.part(pin,0x996635,-1.186,.512,-24.74,.198,.394,.198,0,0,0,STRAW);
    for(let j=0;j<=6;j++)m.part(pin,gum,-1.186,.335+j*.061,-24.74,.206,.011,.206);
    m.part(pin,ink,-1.186,.711,-24.74,.171,.009,.171);
    m.part(pin,oak,1,.017,-24.803,.017,3.242,.017,half);
  }
  return {geometry:m.finish(),...m.site};
}
