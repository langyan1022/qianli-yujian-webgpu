import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {firedTiles} from '../tsl/settlement-node.js';
import {carve,copies,nearbyCopies,paintedWood,paintedStone,bark,dark,brass,grey,warm} from './river-craft.js';
import {part} from './painted-part.js';
import {pavilionTiles} from './roof-tiles.js';
import {getCurvedXieshanRoofGeometries} from './xieshan-roof.js';
import {paintedSigns} from './painted-plaque.js';

const {PI}=Math;
const green=0x27574e, cloud=0x688075, red=0x853826, lacquer=0x7b2418;
const edge=5.08,head=6.108;
const sides=[-1,1];
const spec=[1.516,11.42,1.104];

// Each gateway straddles the whole cartway with one pair of posts. The
// alignments leave a continuous footway on both sides of the wagon lane.
export const wardGates=[
  {x:178,z:848.36,yaw:0,sign:'臨江坊'},
  {x:178,z:923.5,yaw:0,sign:'文昌坊'},
  {x:126.82,z:886,yaw:PI/2,sign:'通濟坊'},
  {x:234.08,z:886,yaw:PI/2,sign:'廣利坊'},
];

function bases(){
  return carve(({block,post,span})=>{
    block(.714,.38,.797,grey,0,-.071,0);
    block(.68,.133,.782,warm,0,.177,0,.033);
    block(.543,.335,.592,0x938878,0,.405,0,.048);
    block(.625,.106,.701,0xa39681,0,.603,0,.032);
    post(.257,.157,0x83776a,0,.728,0,12,.314);
    post(.274,.081,0x9c9281,0,.839,0,12);
    for(const s of sides){
      span([0,.396,s*.287],[0,.396,s*.317],.128,.122,0xafa18c,8);
      span([0,.396,s*.316],[0,.396,s*.334],.081,.077,0x796e5c,8);
      span([0,.396,s*.332],[0,.396,s*.356],.056,.058,0xc0b19c,8);
    }
  });
}

function lintel(){
  return carve(({box,span,block,post})=>{
    for(const [w,y,h,d,c] of [
      [10.817,4.434,.28,.361,red],[10.764,4.306,.041,.386,brass],
      [10.382,4.651,.121,.496,green],[10.506,5.584,.285,.438,red],
      [10.773,5.463,.059,.484,brass],[11.36,5.912,.184,.761,dark],
      [11.443,6.028,.124,1.117,bark],
    ])block(w,h,d,c,0,y,0,.027);
    block(3.244,1.005,.523,dark,0,5.066,0,.046);
    for(const s of sides){
      const x=edge*s;
      post(.165,5.589,red,x,3.308,0,16,.211);
      for(const y of [1.028,3.088,4.064,5.269]){
        post(.214,.089,0x412724,x,y,0,16);
        post(.217,.021,brass,x,y+.039,0,16);
      }
      block(.521,.256,.542,lacquer,x,4.18,0,.028);
      span([x,3.171,0],[x-1.231*s,4.39,0],.168,.245,bark);
      span([x,3.493,0],[x-.857*s,4.398,0],.147,.17,green);
      box(.47,.061,1.167,0x70412e,x,4.594,0);
      for(const z of sides){
        span([x,3.233,z*.129],[x-1.161*s,4.394,z*.129],.032,.031,brass);
        span([x,3.878,z*.092],[x,4.61,z*.575],.113,.115,red);
        if(s>0)box(3.291,.077,.126,0x9b693c,0,5.516,z*.241);
      }
      for(const a of [1.719,2.496,3.318,4.147,4.964]){
        box(.143,.854,.232,green,s*a,5.064,0);
        for(const y of [4.762,5.416])box(.237,.103,.274,brass,s*a,y,0);
      }
      box(.151,1.022,.592,green,s*1.564,5.071,0);
      for(const z of sides){
        box(.046,.959,.031,brass,s*1.565,5.06,z*.298);
      }
      // Short cantilever arms carry two lanterns below the clear span.
      for(const z of sides)span([s*3.876,4.422,0],[s*3.876,4.422,z*.648],.049,.044,bark,7);
    }
    for(const x of [-5.062,-3.332,-1.65,0,1.65,3.332,5.062]){
      block(.361,.214,.473,0x522b24,x,5.761,0,.022);
      box(.92,.103,.216,green,x,5.87,0);
      for(const s of sides){
        block(.285,.145,.971,red,x,5.835,s*.161,.032);
        box(.68,.072,.209,cloud,x,5.938,s*.549);
        for(const k of sides){
          box(.154,.19,.234,bark,x+k*.307,5.927,s*.497);
          box(.205,.096,.304,red,x+k*.315,6.046,s*.53);
        }
      }
    }
    for(let i=-22;i<=22;i++){
      box(.084,.088,1.803,i%2?0x69462b:0x795039,i*.238,6.049,0);
    }
  });
}

function carvedPanels(){
  return carve(({box,span})=>{
    for(const s of sides){
      for(const x of [2.101,2.91,3.734,4.557]){
        for(const v of sides){
          const p=[s*x,5.089+.327*v,0];
          for(const k of sides){
            const q=[s*x+k*.337,5.089,0];
            span(p,q,.066,.082,cloud);
            span([s*x,5.089+v*.211,0],[s*x+k*.214,5.089,0],.039,.084,brass);
          }
        }
        box(.123,.127,.123,red,x*s,5.089,0,0,0,PI/4);
      }
      for(let i=0;i<9;i++){
        const x=(1.905+i*.367)*s;
        box(.285,.042,.38,0xb99655,x,4.464,0);
        for(const k of sides)box(.031,.094,.38,0xa58a50,x+.108*k,4.464,0);
      }
    }
  });
}

export function streetGates(detailed,walkSurfaceYAt,guard,colliders,streetLights,mats){
  const wood=paintedWood(),stone=paintedStone();
  const {tileGeom,trimGeom}=getCurvedXieshanRoofGeometries(...spec);
  const feet=[],frames=[],roofs=[],signs=[],id=[];
  for(const [i,gate] of wardGates.entries()){
    const {x,z,yaw}=gate,c=Math.cos(yaw),s=Math.sin(yaw);
    const at=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
    let y=-Infinity;
    const posts=[];
    for(const k of sides){
      const [a,b]=at(k*edge,0),h=walkSurfaceYAt(a,b);
      posts.push([a,h,b,yaw]);
      y=Math.max(y,h);
    }
    for(const [a,h,b] of posts){
      feet.push([a,h,b,yaw]);
      guard?.registerObstacle({x:a,z:b,yaw,width:.714,depth:.797,kind:'ward-gate-post',blocksRoad:false});
      pushAlignedOrObbCollider(colliders,{ox:a,oz:b,baseY:h,yaw,w:.714,h:y-h+head,d:.797,tag:'ward-gate-post'});
    }
    frames.push([x,y,z,yaw]);
    roofs.push([x,y+head,z,yaw+PI/2]);
    pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y,yaw,w:11.976,h:3.245,d:2.16,ly0:4.294,tag:'ward-gate-roof'});
    for(const dir of sides){
      const [a,b]=at(0,dir*.277);
      signs.push([a,y+5.064,b,yaw+(dir===1?0:PI)]);
      id.push(i);
      for(const k of sides){
        const [px,pz]=at(k*3.876,dir*.543);
        streetLights.push([px,y+3.856,pz,.838,i%2===1]);
      }
    }
  }
  copies(detailed,'ward-gate-drums',bases(),stone,feet);
  copies(detailed,'ward-gate-lintel',lintel(),wood,frames);
  copies(detailed,'ward-gate-cutwork',carvedPanels(),wood,frames,false);
  copies(detailed,'ward-gate-pitch',tileGeom,mats.roof,roofs);
  copies(detailed,'ward-gate-bargeboards',trimGeom,mats.darkWood,roofs);
  const tiles=copies(detailed,'ward-gate-tiles',pavilionTiles(part,...spec),firedTiles(),roofs,false);
  tiles.userData.reflectionDetail=true;
  const update=nearbyCopies(tiles,47);
  const sign=paintedSigns(wardGates.map(site=>site.sign),id,2.876,.779,null,'qingxi-ward');
  if(sign)copies(detailed,sign.name,sign.geometry,sign.material,signs,false);
  return {feet,frames,update};
}
