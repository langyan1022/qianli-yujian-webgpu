import * as THREE from 'three/webgpu';
import {joinery,oak,gum,signs,PI,half,STONE,CLOTH,STRAW} from './landmark-joinery.js';
import {PLANK} from './architectural-mesh.js';
import {pile,rope,boardwalk,timberRamp} from './quay-frame.js';
import {creel,crock} from './fish-work.js';
import {pier} from './ferry-plan.js';
import {registerWalkableRamp} from '../walkable-surfaces.js';

const dark=0x4c372a,cord=0x9a7852,reed=0x9c7745;
const stone=[0x867f6d,0x847866,0x807768,0x8a8276,0x867c6d];
const goods=new THREE.CylinderGeometry(1,1,1,12);
const coil=new THREE.TorusGeometry(1,.065,6,22);
const dome=new THREE.SphereGeometry(1,12,8);
const styles=[
  [0x724228,0x425654,0x494b49,0x3c423c,false],
  [0x63442a,0x753b2c,0x3d5049,0x383832,false],
  [0x775437,0x4d4832,0x8d6637,0x534328,true],
  [0x814b34,0x455855,0x313f43,0x424540,false],
];

// Scored slab courses and individual coping stones at the head of the bridge.
// The last course and the footstep sampler agree down to the small rear treads.
function plinth(m,p){
  const {width:w,front,rear,steps}=p;
  const depth=front-rear,v=(front+rear)/2;
  m.floor(0,0,v,w,depth);
  m.solid(0,-2.928,v,w,2.917,depth,'abutment');
  m.box(0x574f42,0,-1.628,v,w-.082,2.992,depth-.075,STONE);
  if(!m.near)m.box(stone[1],0,-.094,v,w,.186,depth,STONE);
  else{
    const n=Math.ceil(depth/.69);
    for(let j=0;j<n;j++){
      const z=rear+depth*(j+.5)/n;
      const a=w*(.188+.053*((j*3+1)%5));
      const b=w*(.655+.041*((j+1)%4));
      let x=0;
      for(const [i,right] of [a,b,w].entries()){
        m.box(stone[(3*j+i)%5],(x+right-w)/2,-.077,z,right-x-.011,.154,depth/n-.009,STONE);
        x=right;
      }
    }
    for(let j=0;j<7;j++){
      const h=-.317-j*.331;
      for(const side of signs){
        m.box(j>3?0x535041:0x685d50,side*(w*.5-.119),h,v,.193,.322,depth-.033,STONE);
        const count=3+j%2;
        for(let k=0;k<count;k++){
          const u=w*((k+.5)/count-.5);
          m.box(j>3?0x59584c:stone[(j+k)%5],u,h,v+side*(depth/2-.094),w/count-.012,.322,.169,STONE);
        }
      }
    }
  }
  for(let i=1;i<=steps;i++){
    const z=rear-pier.run*(i-.5),y=-pier.rise*i;
    m.floor(0,y,z,2.677,pier.run);
    m.box(stone[(i+2)%5],0,y-.329,z,2.677,.658,pier.run-.004,STONE);
    m.solid(0,y-.652,z,2.677,.644,pier.run,'step');
  }
}

// A woven bedroll bound with two hemp cords and a folded cloth bundle.
function luggage(m,x,z,color){
  m.solid(x,0,z,.669,.597,.514,'luggage');
  m.box(color,x,.176,z,.626,.304,.441,CLOTH);
  if(!m.near)return;
  m.part(dome,color,x,.283,z,.328,.154,.238,0,0,0,CLOTH);
  m.part(goods,reed,x,.493,z,.131,.635,.131,0,0,half,STRAW);
  for(const s of signs){
    m.part(coil,cord,x+.205*s,.493,z,.134,.134,.134,0,half,0);
    m.box(dark,x+.193*s,.165,z,.028,.307,.464);
    m.part(goods,0x705735,x+.319*s,.493,z,.067,.007,.067,0,0,half,STRAW);
  }
}

export const benchX=1.582;

function shelter(m,p,style){
  const [beam,accent,tile,trim,straw]=styles[style];
  const centre=.5*(p.front+p.rear),span=1.812,h=3.038;
  for(const side of signs){
    m.frame(0,0,centre+span*side,side>0?0:PI);
    for(const s of signs){
      const x=s*span;
      m.post(x,0,0,h-.207,.126,beam);
      m.bracket(x,h-.077,0,beam,accent);
      if(m.near)m.strut([x,2.147,0],[s*1.177,2.785,0],.109,.116,beam);
    }
    m.box(beam,0,h-.324,0,4.343,.215,.193);
    m.box(accent,0,h-.49,0,3.623,.066,.192);
    m.box(dark,0,h+.059,.232,4.728,.148,.194);
    // The lantern cords terminate under the crossbeam.
    m.light(1.147,2.124,0,.189);
    m.frame(span*side,0,centre,side*half);
    m.box(beam,0,h-.23,0,4.252,.175,.209);
    m.box(beam,0,h+.078,.35,4.838,.111,.153);
    for(const x of [-1.786,0,1.786])m.bracket(x,h-.073,.021,beam,accent);
    m.rail(0,0,.031,3.635,beam,1.035);
    m.box(oak,0,.32,benchX-span,2.891,.096,.474,PLANK);
    m.solid(0,0,benchX-span,2.903,.368,.476,'bench');
    for(const s of signs){
      m.box(dark,s*1.149,.142,benchX-span,.093,.283,.383);
      if(m.near)m.strut([s*1.172,.142,benchX-span],[s*.823,.308,benchX-span],.066,.067,beam);
    }
    if(m.near){
      m.box(gum,0,.237,benchX-span,2.653,.095,.077);
      m.box(beam,0,1.972,0,3.682,.096,.126);
      for(let j=0;j<9;j++){
        const y=2.061+.057*j;
        m.box(j%2?reed:0xb78a55,0,y,.115,3.247,.052,.034,STRAW);
      }
      for(const x of [-1.401,-.733,0,.733,1.401])m.box(dark,x,2.329,.134,.018,.588,.028);
      m.part(goods,0xaf8451,0,2.063,.145,.093,3.395,.093,0,0,half,STRAW);
      m.frame(0,.368,centre);
      if(side>0&&!p.lookout)luggage(m,1.575,1.008,style%2?0x626442:0x4d6663);
    }
  }
  m.reset();
  m.roof(0,h+.144,centre,5.694,5.431,straw?1.688:1.593,{straw,tone:tile,trim});
}

function waiting(p,near){
  const m=joinery(near);
  plinth(m,p);
  if(p.covered)shelter(m,p,p.seed%4);
  return {geometry:m.finish(),...m.site};
}

// Build in coordinates relative to the outer end so long and short piers
// can share the same landing mesh, lamp and coils of line.
function staging(p,near){
  const m=joinery(near);
  const {berth:y,bow:b,apron:a}=pier;
  boardwalk(m,0,y,(b-a)/2,3.858,b+a,p.seed%3);
  for(const side of signs){
    const u=side*1.738;
    for(const v of [.941,-a+.188]){
      pile(m,u,v,y+.373,.143,true);
      m.solid(u,y,v,.304,.371,.301,'bollard');
    }
    if(near)rope(m,[u,y-.187,.941],[-u,-.451,.941],.073,0,dark);
  }
  const u=1.736,v=-a+1.084;
  pile(m,u,v,y+2.889,.093,true);
  m.solid(u,y,v,.211,2.884,.213,'lamp');
  m.box(oak,u-.269,y+2.715,v,.939,.1,.106);
  m.strut([u,y+2.253,v],[u-.436,y+2.696,v],.062,.073,gum);
  m.box(0x645543,u,y+2.945,v,.262,.113,.239,STONE);
  m.light(u-.569,y+2.206,v,.19);
  m.frame(0,y,0);
  if(near){
    switch(p.seed%3){
      case 0: creel(m,1.476,-.76);creel(m,1.421,-.195);break;
      case 1: crock(m,1.454,-.541,1.188);crock(m,1.669,-.071,.832,0x77513e);break;
      default:luggage(m,1.422,-.553,0x83603c);
    }
    m.solid(1.461,0,-.472,.632,.663,1.126,'cargo');
    for(let j=0;j<4;j++){
      const r=.229+j*.038;
      m.part(coil,cord,-1.398,.026+j*.011,-1.881,r,r*.869,r,half);
    }
  }
  m.reset();
  if(p.tied){
    const {u,v}=p.tied,side=Math.sign(u);
    m.solid(u,.017,v,1.66,1.24,6.697,'boat');
    if(near){
      rope(m,[side*1.738,y+.308,.941],[u-side*.463,.689,v+1.954],.027,.159);
      rope(m,[side*1.738,y+.303,-a+.188],[u-side*.383,.694,v-2.138],.024,.143);
    }
  }
  return {geometry:m.finish(),...m.site};
}

// A gallery on piles, with side benches protected by rolled bamboo
// blinds and a low balustrade on the river side.
function gallery(near){
  const m=joinery(near);
  const y=1.612;
  boardwalk(m,0,y,0,6.289,6.062,17);
  for(const s of signs){
    for(const u of [-2.828,-1.813,1.813,2.828]){
      pile(m,u,s*2.724,y-.197,.14);
      if(near)m.strut([u,y-.289,2.724*s],[u,-.135,1.849*s],.115,.129,dark);
    }
    for(const a of [-1,1]){
      m.post(s*2.98,a*2.876,y,1.074,.099,0x64422b);
      m.post(s*2.98,a*.923,y,1.074,.088,0x64422b);
    }
    m.frame(2.978*s,0,0,half*s);
    m.rail(0,y,0,5.814,0x70402a,.964);
    m.reset();
    m.rail(s*2.204,y,-2.877,1.582,0x714733,.944);
    m.post(s*1.456,-2.877,y,1.037,.086,0x583822);
    m.post(s*1.056,2.877,y,1.082,.092,0x64422b);
  }
  m.rail(0,y,2.877,5.934,0x73442b,.956);
  return {geometry:m.finish(),...m.site};
}

function galleryHall(p,near){
  const m=joinery(near);
  shelter(m,{front:2.227,rear:-2.227,lookout:true},[1,3,0][p.seed%3]);
  return {geometry:m.finish(),...m.site};
}

function crossing(p,near){
  const m=joinery(near);
  timberRamp(m,p.front,p.stop,p.y,p.deck,pier.width);
  return {geometry:m.finish(),...m.site};
}

export function passengerPier(p,group,place){
  place('bank-'+[p.covered?p.seed%4:'open',p.steps].join('-'),n=>waiting(p,n),0,p.y);
  place('span-'+[p.front,p.y,p.stop.toFixed(4),p.deck].join('-'),n=>crossing(p,n));
  if(p.lookout){
    place('gallery-foot',gallery,0,0,p.d);
    place('gallery-'+p.seed%3,n=>galleryHall(p,n),0,p.deck,p.d);
  }else place('jetty-'+[p.seed%3,p.tied?.u,p.tied?.v].join('-'),n=>staging(p,n),0,0,p.d);
  registerWalkableRamp(group,{width:pier.width-.28,zStart:p.front,zEnd:p.stop,
    yStart:p.y,yEnd:p.deck,stepPad:0});
}
