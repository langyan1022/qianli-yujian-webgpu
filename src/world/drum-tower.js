import * as THREE from 'three/webgpu';
import {carve,paintedStone,paintedWood,solid,copies,cedar,bark,dark,cinnabar,brass} from './river-craft.js';
import {buildVault,elevations,towerBase} from './tower-vault.js';
import {paintedSigns} from './painted-plaque.js';
import {part} from './painted-part.js';
import {pavilionTiles,tiledSlope} from './roof-tiles.js';
import {firedTiles} from '../tsl/settlement-node.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';

const {top,half}=towerBase;
const {sin,cos,PI:pi}=Math;
const green=0x31534d,clay=0x475052,ivory=0xdbc798,oxblood=0x76260e;
const lower={foot:top,head:10.91,r:4.615,mid:1.61};
const upper={foot:12.191,head:15.861,r:3.627,mid:1.426};
export const towerPeak=upper.head+3.91;

// A separate skirt curls up at each hip and ends against the second
// storey sill. There is no second ridge poking through the upper room.
const eave=6.759,inner=3.49,thick=.16;
function skirt(u,v) {
  const outward=Math.abs(u)**2.78*v*v;
  const z=inner+(eave-inner)*v+.187*outward;
  const y=1.146*(1-v)**1.68+.14*v**6+.493*outward;
  return [u*z,y,z];
}
function skirtBody() {
  return carve(({panel,span,box})=>{
    panel(12,7,(u,v)=>skirt(2*u-1,v),clay);
    panel(12,1,(u,v)=>{
      const [x,y,z]=skirt(1-2*u,1);
      return [x,y-thick*v,z];
    },0x343939);
    panel(12,1,(u,v)=>{
      const [x,y,z]=skirt(1-2*u,1);
      return [x*(.677+.323*v),.013*(1-v)+(y-thick)*v,z*(.677+.323*v)];
    },0x572e1e);
    box(eave*1.4,.16,.22,dark,0,-.054,lower.r);
    for(let i=0;i<7;i++){
      const rib=(v,dy)=>{const [x,y,z]=skirt(1,v/7);return [x,y+dy,z];};
      span(rib(i,.081),rib(i+1,.081),.253,.245,0x363d3e);
      span(rib(i,.211),rib(i+1,.211),.161,.124,0x536161);
    }
    const last=skirt(1,1);
    span([last[0],last[1]+.079,last[2]],[7.153,.964,7.153],.157,.106,clay,10);
    span([7.153,.964,7.153],[7.199,1.191,7.199],.094,.083,0x57615c,10);
  });
}

function skirtTiles(){
  const rows=Array.from({length:8},(_,i)=>Array.from({length:13},(_,k)=>skirt(k/6-1,i/7)));
  return part((_,place)=>tiledSlope({thick},rows,place));
}

function woodenFrame(){
  return carve(({box,post,turn,block})=>{
    for(const {foot,head,r,mid} of [lower,upper]){
      const high=head-foot-.69;
      for(const x of [-r,-mid,mid]){
        post(.164,high,cinnabar,x,foot+high/2,r,14,.211);
        turn([[.235,0],[.24,.096],[.222,.151],[.213,.161],[.201,.266]],0x3c3025,x,foot,r);
        post(.22,.041,brass,x,foot+.251,r);
        post(.183,.082,green,x,head-.991,r);
        post(.184,.046,brass,x,head-.855,r);
      }
      const w=r*2+.318;
      block(w,.297,.314,oxblood,0,head-.724,r,.016);
      box(w+.064,.064,.362,brass,0,head-.862,r);
      box(w+.267,.162,.4,green,0,head-.49,r);
      box(w+.324,.076,.492,cinnabar,0,head-.381,r);
      box(w+.921,.161,.412,dark,0,head-.216,r+.307);
      box(w+1.548,.109,.23,green,0,head-.144,r+.721);
      for(const s of [-1,1]){
        const x=(r+mid)*.5*s;
        const base=foot+.306;
        const height=high-.534;
        const span=r-mid-.171;
        box(span,.759,.14,oxblood,x,base+.097,r-.192);
        box(span,.116,.189,cedar,x,base+.513,r-.192);
        box(span,.122,.118,brass,x,base+.581,r-.192);
        box(span,height-.586,.105,0x4b3022,x,base+.574+(height-.586)/2,r-.22);
        box(.079,height,.131,cedar,x,base+height/2,r-.149);
      }
    }
  });
}

// One side of the tower. The projecting bracket arms interlock across
// the diagonal corner and seat the next purlin under the rafter tails.
function latticeAndBrackets(){
  return carve(({box,span,block})=>{
    for(const {foot,r,head,mid} of [lower,upper]){
      for(const x of [-r, -(r+mid)/2,-mid,0,mid,(r+mid)/2]){
        const shade=x===0?brass:ivory;
        block(.281,.283,.082,green,x,head-.713,r+.173,.014);
        box(.134,.134,.036,shade,x,head-.713,r+.218,0,0,pi/4);
        for(let k=0;k<3;k++){
          const v=r+.304+k*.237,y=head-.55+.143*k;
          box(.134,.124,.707,cinnabar,x,y,v-.194);
          box(.383+.263*k,.13,.147,green,x,y+.07,v);
          box(.141,.079,.039,brass,x,y,v+.167);
          for(const sign of [-1,1]){
            const u=x+sign*(.185+k*.127);
            span([u-sign*.081,y+.064,v],[u+sign*.046,y+.153,v],.109,.142,cedar);
            box(.118,.11,.14,cinnabar,u+sign*.019,y+.172,v);
          }
        }
        span([x,head-.545,r+.093],[x,head-.137,r+.988],.105,.143,oxblood);
      }
      span([-r,head-.491,r],[-r-.68,head-.124,r+.68],.189,.172,cinnabar);
      for(const s of [-1,1]){
        const centre=(r+mid)*.5*s,w=r-mid-.212;
        const low=foot+.92,high=head-.998;
        for(let i=0;i<=10;i++){
          const x=centre+(i/10-.5)*w;
          box(i%5?.039:.084,high-low,.079,bark,x,(high+low)/2,r-.126);
          if(i%2===1){
            const dy=w*.068;
            for(const y of [low+.234,high-.229]){
              box(dy,dy,.04,cinnabar,x,y,r-.069,0,0,pi/4);
              box(dy*.504,dy*.504,.024,brass,x,y,r-.043,0,0,pi/4);
            }
          }
        }
        for(const y of [low+.219,low+.437,high-.225,high-.45]){
          box(w,.053,.058,bark,centre,y,r-.105);
        }
        for(const dx of [-1,1]){
          block(w*.427,.527,.092,dark,centre+dx*w*.243,foot+.429,r-.106,.03);
          block(w*.407,.458,.048,cinnabar,centre+dx*w*.243,foot+.429,r-.054,.02);
        }
      }
    }
  });
}

function signAndBraces(){
  return carve(({box,block,span})=>{
    const z=half+.261,y=6.024;
    block(3.572,1.048,.237,dark,0,y,z,.046);
    for(const s of [-1,1]){
      box(3.642,.055,.091,brass,0,y+s*.461,z+.1);
      box(.059,.974,.078,brass,s*1.743,y,z+.11);
      const x=5.826*s;
      const m=half+.104;
      block(.237,1.379,.217,dark,x,4.91,m,.02);
      block(.163,.159,1.128,cinnabar,x,5.468,m+.399,.021);
      span([x,4.712,m+.058],[x,5.464,m+.694],.107,.101,cedar);
      block(.189,.176,.124,brass,x,5.464,m+.912,.014);
      block(.252,.081,.251,brass,x,4.354,m,.013);
    }
  });
}

function hangingLights(root,streetLights){
  const world=root.position;
  for(const [,,,a] of elevations){
    const c=cos(a),s=sin(a);
    const hang=(x,y,z,scale,gold)=>streetLights.push([
      world.x+c*x+s*z,world.y+y,world.z-s*x+c*z,scale,gold,
    ]);
    for(const side of [-1,1])hang(5.826*side,4.639,half+.863,1.17,false);
    hang(-lower.r,lower.head-1.21,lower.r+.752,1.139,true);
    hang(upper.r,upper.head-1.147,upper.r+.698,.878,false);
  }
}

// The lower drum looks down the east and west approaches. Its heads,
// staves, studs and crossed cradle are independent of the hanging bell.
function drum(){
  return carve(({put,span,box,post})=>{
    const h=lower.foot+1.621;
    for(const sign of [-1,1]){
      const x=sign*.617;
      for(const side of [-1,1]){
        span([x,top,side*1.029],[x,h-.333,-side*1.082],.184,.163,cedar);
        post(.129,.07,dark,x,top+.043,side*.953);
        box(1.61,.149,.183,oxblood,0,h-.497,side*.931);
      }
      const barrel=[[0,0],[1.085,0],[1.055,.391],[.961,.843],[.942,.864],[0,.865]];
      put(new THREE.LatheGeometry(barrel.map(a=>new THREE.Vector2(...a)),32),0xa62d13,0,h,0,0,0,-sign*pi/2);
      const disc=(r,depth,distance,tint)=>put(
        new THREE.CylinderGeometry(r,r,depth,32),tint,sign*distance,h,0,0,0,pi/2
      );
      disc(.91,.014,.872,ivory);
      disc(.973,.044,.813,0x562d1a);
      disc(.99,.061,.764,brass);
      for(let i=0;i<22;i++){
        const a=2*pi*i/22;
        put(new THREE.SphereGeometry(.042,6,4),0xa27235,sign*.656,h+cos(a)*1.015,sin(a)*1.015);
      }
      put(new THREE.TorusGeometry(.733,.016,4,32),0x954d30,sign*.885,h,0,0,pi/2);
    }
  });
}

function bell(){
  return carve(({turn,put,box,post})=>{
    const lip=upper.foot+.425;
    const bronze=0x886630,patina=0x5b623f;
    turn([[.776,.017],[.861,0],[.873,.055],[.768,.161],[.677,.53],[.61,1.262],[.59,1.679],
      [.555,1.746],[.426,1.793],[.26,1.813],[.19,1.849],[.13,1.86],[0,1.876]],bronze,0,lip,0,28);
    turn([[.169,1.854],[.304,1.861],[.323,1.91],[.129,1.93],[0,1.93]],patina,0,lip,0,20);
    for(const [r,y] of [[.829,.122],[.71,.391],[.663,.728],[.623,1.211],[.617,1.336],[.597,1.641]]){
      put(new THREE.TorusGeometry(r,.024,6,28),brass,0,lip+y,0,pi/2);
    }
    for(let i=0;i<20;i++){
      const a=pi*i/10;
      for(const y of [.861,1.032,1.47]){
        const r=y>1.35?.611:.657;
        put(new THREE.SphereGeometry(y>1.35?.044:.064,6,4),i%5===0?patina:brass,r*sin(a),lip+y,r*cos(a));
      }
    }
    put(new THREE.TorusGeometry(.197,.064,8,16),bronze,0,lip+2.047,0);
    post(.062,.589,patina,0,lip+2.43,0);
    box(6.869,.356,.329,dark,0,upper.head-.551,0);
    box(.514,.389,.428,brass,0,upper.head-.551,0);
  });
}

function paperPanels(){
  return carve(({box})=>{
    for(const {r,mid,head,foot} of [lower,upper]){
      const height=head-foot-1.842;
      for(const sign of [-1,1]){
        box(r-mid-.251,height,.038,0xffdc98,sign*(r+mid)/2,foot+.926+height/2,r-.16);
      }
    }
  });
}

export function buildDrumTower(root,mats,roof,streetLights){
  const wood=paintedWood(),stone=paintedStone(),tiles=firedTiles();
  const close=new THREE.Group();
  close.name='qingxi-tower-carving';
  root.add(close);
  buildVault(root,close,stone);
  copies(root,'qingxi-tower-frame',woodenFrame(),wood,elevations);
  copies(close,'qingxi-arch-sign-support',signAndBraces(),wood,elevations);
  const sign=paintedSigns(['鐘樓','鼓樓'],[0,1,0,1],3.396,.85,null,'qingxi-bell-drum');
  if(sign){
    const positions=elevations.map(([,,,a])=>[sin(a)*(half+.404),6.024,cos(a)*(half+.404),a]);
    copies(close,sign.name,sign.geometry,sign.material,positions,false);
  }
  const heights=elevations.map(([,,,a])=>[0,lower.head,0,a]);
  copies(root,'qingxi-waist-roof',skirtBody(),tiles,heights);
  copies(close,'qingxi-waist-pantiles',skirtTiles(),tiles,heights,false);
  const upperW=10.426,upperD=10.492,h=2.94;
  roof(root,upperW,upperD,h,[0,upper.head,0],mats);
  solid(close,'qingxi-tower-tiles',pavilionTiles(part,upperW,upperD,h),tiles,false).position.y=upper.head;
  solid(root,'qingxi-drummers-floor',carve(({box})=>{
    box(9.329,.19,9.329,bark,0,lower.head-.105,0);
    box(7.302,1.148,7.302,dark,0,lower.head+.537,0);
    box(7.816,.111,7.816,oxblood,0,upper.foot-.165,0);
    box(7.661,.133,7.661,cedar,0,upper.foot-.067,0);
    box(7.716,.172,7.716,bark,0,upper.head-.081,0);
  }),wood);
  const paper=new SongStandardNodeMaterial({vertexColors:true,roughness:.926,emissive:0xff9e43,emissiveIntensity:.01});
  paper.name='qingxi-tower-lantern-windows';
  copies(root,'qingxi-window-paper',paperPanels(),paper,elevations,false);
  copies(close,'qingxi-cross-brackets',latticeAndBrackets(),wood,elevations);
  solid(root,'qingxi-dusk-drum',drum(),wood);
  const bronze=new SongStandardNodeMaterial({vertexColors:true,metalness:.463,roughness:.44,side:THREE.DoubleSide});
  bronze.name='qingxi-cast-bronze';
  solid(root,'qingxi-dawn-bell',bell(),bronze);
  hangingLights(root,streetLights);
  return (distance,night)=>{
    close.visible=distance<96;
    paper.emissiveIntensity=.021+.698*night;
  };
}
