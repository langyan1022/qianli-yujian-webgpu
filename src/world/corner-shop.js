import * as THREE from 'three/webgpu';
import {carve,solid,copies,paintedWood,paintedStone,bark,cedar,dark,brass} from './river-craft.js';
import {part} from './painted-part.js';
import {pavilionTiles} from './roof-tiles.js';
import {getCurvedXieshanRoofGeometries} from './xieshan-roof.js';
import {firedTiles,wovenHemp} from '../tsl/settlement-node.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {paintedSigns} from './painted-plaque.js';
import {shopPoint,shopPlan,shopColliders,shopFloor,floorX,floorZ,postX,postZ,entryPost,entryStep,sideAisle,counterY} from './shop-plan.js';
import {stockShop} from './shop-wares.js';
import {shopkeepers} from './shopkeepers.js';
import {rollScreens} from './shop-screens.js';

const {sin,PI}=Math;
const oxblood=0x812c20,juniper=0x244e46,cypress=0x553324,teal=0x3c615b;
const ivory=0xbda279,ebony=0x301f1c,charcoal=0x3f4544,blueStone=0x65615b;
const jade=0x315448;
const roofHead=6.064;
export const tileSpan=[6.254,7.08,1.793];

function masonry(){
  return carve(({block,post})=>{
    block(6.856,1.46,5.806,0x5e5c55,0,-.828,0,.012);
    for(let i=0;i<10;i++)for(let j=0;j<8;j++){
      block(.688,.118,.733,[0x91877a,0x878377,0x908577,0x9a9082][(i*5+j*3+(j>>1))%4],
        (i-4.5)*.69,-.059,(j-3.5)*.735,.006);
    }
    for(const s of [-1,1]){
      const middle=s===1?entryPost:1.055;
      for(const x of [-postX,-middle,middle,postX]){
        post(.195,.126,blueStone,x,.061,s*postZ,12);
        post(.164,.063,0x898074,x,.15,s*postZ,12,.186);
      }
      for(const z of [-.905,.905]){
        post(.19,.121,blueStone,s*postX,.06,z,12);
        post(.153,.063,0x898074,s*postX,.15,z,12,.174);
      }
      block(.351,.744,1.706,0x948977,s*(floorX+.169),-.529,sideAisle,.013);
    }
    block(2*entryStep,.735,.348,0x928877,0,-.527,floorZ+.168,.013);
  });
}

function ground(){
  return carve(({box,post,span,block})=>{
    for(const s of [-1,1]){
      const middle=s===1?entryPost:1.055;
      for(const x of [-postX,-middle,middle,postX]){
        post(.105,2.812,oxblood,x,1.578,s*postZ,12,.123);
        post(.128,.099,cypress,x,.23,s*postZ,12);
        post(.128,.044,brass,x,.297,s*postZ,12);
        post(.132,.122,oxblood,x,2.766,s*postZ,12);
        block(.342,.189,.342,bark,x,2.921,s*postZ,.016);
      }
      for(const z of [-.905,.905]){
        post(.103,2.834,oxblood,s*postX,1.582,z,12,.12);
        post(.128,.107,cypress,s*postX,.223,z,12);
      }
      block(6.658,.191,.214,cypress,0,2.922,s*postZ,.01);
      block(.206,.201,5.679,bark,s*postX,2.91,0,.012);
      // Half-height panelling behind the side bays, two glazed openings.
      box(.121,.843,3.586,oxblood,s*postX,.414,-.912);
      box(.138,.113,3.777,bark,s*postX,.889,-.912);
      box(.119,.603,3.653,juniper,s*postX,2.573,-.912);
      for(const z of [-1.804,0]){
        block(.11,.129,1.714,bark,s*3.248,2.264,z,.008);
        block(.105,.106,1.718,bark,s*3.24,.927,z,.009);
        for(let i=-4;i<=4;i++){
          box(.046,1.285,i%4 ? .028 : .061,cedar,s*3.228,1.607,z+.196*i);
        }
        for(const y of [1.166,1.98])box(.038,.039,1.612,cedar,s*3.243,y,z);
        box(.042,.44,1.628,teal,s*3.241,.46,z);
        box(.042,.312,1.466,juniper,s*3.272,.46,z);
      }
      for(const k of [-1,1]){
        span([k*3.163,2.2,s*postZ],[k*2.544,2.896,s*postZ],.093,.132,oxblood);
        span([k*3.163,2.266,s*postZ],[k*3.163,2.896,s*2.12],.105,.106,bark);
      }
    }
    // Exposed joists over the broad passage, dark rear wall and store shelves.
    box(6.416,2.977,.148,cypress,0,1.492,-2.721);
    // Vertical rear boards and two shuttered service doors facing the lane.
    for(let i=-1;i<=1;i++){
      const bay=i*2.109;
      for(let k=-3;k<=3;k++){
        const u=bay+k*.283;
        box(.279,2.548,.034,k%2===0?bark:cypress,u,1.394,-2.8);
      }
      for(const s of [-1,1]){
        const u=bay+s*.469;
        block(.903,1.704,.058,oxblood,u,1.074,-2.823,.012);
        for(const yy of [.694,1.448])box(.777,.638,.052,cypress,u,yy,-2.839);
        span([bay+s*.144,1.07,-2.84],[bay+s*.144,1.07,-2.935],.043,.047,brass,12);
      }
      block(1.965,.113,.112,bark,bay,1.974,-2.838,.006);
      box(1.848,.642,.041,ebony,bay,2.326,-2.829);
      for(let k=0;k<6;k++)box(1.862,.08,.086,cedar,bay,2.063+k*.094,-2.859,.351);
    }
    block(6.433,.198,.135,bark,0,.107,-2.812,.008);
    // Inside faces of the side window screens and suspension for oil lamps.
    for(const s of [-1,1]){
      for(const z of [-1.804,0]){
        for(let i=-4;i<=4;i++)box(.038,1.314,i%4?.025:.062,cedar,s*3.091,1.604,z+i*.198);
        for(const h of [1.081,1.377,1.936,2.12])box(.051,.036,1.642,bark,s*3.098,h,z);
        block(.132,.137,1.749,cedar,s*3.074,.948,z,.011);
        box(.018,.021,1.743,brass,s*3.006,.953,z);
      }
      post(.018,.235,brass,1.752*s,2.868,-.189,8);
    }
    box(6.989,.176,5.95,dark,0,3.088,0);
    for(let i=-5;i<=5;i++)box(.103,.114,5.67,bark,.584*i,2.97,0);
    for(let j=0;j<4;j++){
      const x=(j-1.5)*1.337;
      box(1.289,2.346,.053,dark,x,1.41,-2.569);
      for(const s of [-1,1])box(.053,2.476,.422,cedar,x+s*.639,1.318,-2.377);
      for(let i=0;i<5;i++){
        box(1.269,.054,.435,bark,x,.311+.524*i,-2.38);
        box(1.264,.017,.023,brass,x,.313+.524*i,-2.152);
      }
    }
    for(const s of [-1,1])box(.127,2.71,.116,oxblood,s*2.719,1.356,-2.219);
    box(5.527,.162,.189,jade,0,2.653,-2.217);
    // Walnut counter, pinned panels, a brass lift on each cash drawer.
    box(4.16,.84,.723,cypress,0,.446,-.361);
    block(4.298,.096,.816,cedar,0,counterY-.048,-.361,.012);
    box(4.19,.113,.802,ebony,0,.078,-.353);
    for(let i=-2;i<=2;i++){
      const x=i*.813;
      block(.763,.554,.035,oxblood,x,.464,.008,.008);
      box(.665,.467,.018,bark,x,.464,.031);
      box(.693,.301,.023,cedar,x,.423,.037);
      box(.738,.143,.04,cypress,x,.778,.016);
      span([x,.775,.03],[x,.775,.085],.037,.041,brass,10);
    }
  });
}

// Panels and latticework are shared by all four elevations. The fixed
// window paper is separate to keep night light inside the mullions.
function upperFacade(half){
  return carve(({box,block,post,span})=>{
    const pitch=2*half/3;
    block(half*2+.423,.191,.166,cypress,0,5.858,.106,.015);
    block(half*2+.416,.143,.165,teal,0,5.683,.134,.012);
    box(half*2+.343,.018,.024,ivory,0,5.721,.227);
    box(half*2+.334,.021,.025,brass,0,5.643,.227);
    for(let i=0;i<4;i++){
      const x=i*pitch-half;
      post(.082,2.486,oxblood,x,4.427,.087,12,.094);
      block(.244,.106,.224,cypress,x,5.513,.121,.012);
      block(.469,.089,.25,oxblood,x,5.607,.152,.009);
      block(.162,.114,.352,juniper,x,5.703,.227,.008);
      for(const s of [-1,1]){
        block(.112,.093,.312,cedar,x+.164*s,5.696,.261,.008);
        block(.145,.067,.167,oxblood,x+.166*s,5.759,.382,.006);
        span([x,5.428,.108],[x+s*.313,5.697,.178],.057,.082,bark);
      }
    }
    for(let k=-1;k<=1;k++){
      const m=k*pitch;
      box(pitch-.092,.925,.093,bark,m,3.663,.02);
      for(const x of [m-pitch*.227,m+pitch*.227]){
        box(pitch*.396,.633,.054,oxblood,x,3.71,.082);
        box(pitch*.338,.536,.029,cedar,x,3.71,.113);
      }
      block(pitch-.057,.106,.175,oxblood,m,4.102,.09,.007);
      block(pitch-.113,.097,.149,cedar,m,5.394,.068,.008);
      for(let i=-1;i<=1;i++){
        box(.053,1.252,.082,bark,m+i*(pitch-.118)*.25,4.762,.024);
      }
      for(const y of [4.355,5.132])box(pitch-.182,.042,.05,cypress,m,y,.027);
    }
    // A projected balcony rail with segmented panels and resting elbows.
    block(half*2+.949,.086,.087,cypress,0,3.941,.544,.014);
    block(half*2+.939,.105,.084,cedar,0,3.319,.544,.012);
    block(half*2+.953,.06,.081,oxblood,0,3.676,.537,.006);
    const n=15;
    for(let i=0;i<=n;i++){
      const x=(i/n-.5)*(half*2+.873);
      const postSize=i%5===0 ? .078:.043;
      block(postSize,i%5===0 ? .784:.596,postSize,oxblood,x,i%5===0?3.664:3.608,.541,.004);
      if(i%5===0)block(.11,.061,.114,brass,x,4.063,.541,.006);
    }
  });
}

function windowDetail(half){
  return carve(({box,span})=>{
    const pitch=half*2/3;
    for(let k=-1;k<=1;k++){
      const m=k*pitch;
      for(let i=-7;i<=7;i++){
        if(i%4!==0)box(.018,1.212,.032,cedar,m+i*(pitch-.138)/16,4.75,.016);
      }
      for(const y of [4.236,4.42,4.727,5.197,5.276]){
        box(pitch-.163,.015,.031,bark,m,y,.025);
      }
      for(let i=0;i<4;i++){
        const x=m+(i-1.5)*(pitch-.168)/4;
        for(const h of [4.289,5.229]){
          for(const s of [-1,1]){
            span([x+s*.086,h,.061],[x,h+.072,.061],.013,.017,cypress);
            span([x+s*.086,h,.061],[x,h-.072,.061],.013,.017,cypress);
          }
        }
      }
    }
  });
}

function upperHouse(){
  return carve(({box,block})=>{
    box(5.638,2.785,4.688,dark,0,4.567,0);
    box(6.916,.104,6.028,cedar,0,3.178,0);
    block(6.911,.075,6.052,cypress,0,3.238,0,.008);
    box(6.033,.233,5.058,bark,0,5.974,0);
    for(const s of [-1,1]){
      box(6.784,.082,.106,oxblood,0,3.302,s*2.923);
      box(.109,.082,5.894,oxblood,s*3.393,3.302,0);
    }
  });
}

function paper(){
  return carve(({box})=>{
    for(const s of [-1,1]){
      box(5.623,1.321,.013,0xdbb47c,0,4.724,s*2.401);
      box(.013,1.321,4.654,0xd4b17e,s*2.884,4.724,0);
      for(const z of [-1.804,0])box(.012,1.284,1.602,0xc29f68,s*3.157,1.593,z);
    }
  });
}

function waist(){
  return carve(({panel,span,box})=>{
    for(const s of [-1,1]){
      for(const across of [true,false]){
        const h=across?3.316:2.837,b=across?2.837:3.316;
        function at(u,v,dy=0){
          const x=(u*2-1)*(h+.398*v),z=(b+.398*v)*s;
          const y=3.27-.218*v+.055*v*v+.117*v*(2*u-1)**6+dy;
          return across?[x,y,z]:[z,y,x];
        }
        panel(32,4,(u,v)=>at(u,v),charcoal);
        panel(32,1,(u,v)=>at(u,1,-.082*v),cypress);
        const n=Math.round(2*(h+.398)/.164);
        for(let k=0;k<=n;k++){
          const u=k/n;
          span(at(u,0,.012),at(u,1,.016),.036,.039,0x485153,6);
          span(at(u,.92,.011),at(u,1.023,.01),.043,.044,0x606360,8);
        }
        for(let i=0;i<15;i++){
          const u=(i+.5)/15;
          span(at(u,1,-.103),at(u,-.53,-.171),.078,.099,bark);
        }
        box(.116,.227,.121,oxblood,...at(.5,0,-.141));
      }
    }
  });
}

function shadeRods(){
  return carve(({box,block,span,post})=>{
    // Tapered braces carry two independent shades either side of the sign.
    for(const s of [-1,1]){
      const x=s*2.268;
      for(const a of [-1,1]){
        const b=x+.846*a;
        span([s*(a*s<0?entryPost:postX),2.037,2.699],[b,2.534,3.69],.03,.038,cedar,9);
        span([b,2.871,2.706],[b,2.534,3.69],.034,.032,bark,9);
      }
      span([x-1.03,2.534,3.69],[x+1.03,2.534,3.69],.038,.038,cypress,10);
      block(.091,.123,.696,bark,s*1.068,2.836,3.036,.009);
      post(.028,.186,brass,s*1.068,2.738,3.319,8);
      box(.169,.097,.236,oxblood,s*1.068,2.962,2.944);
      span([s*postX,5.618,-1.455],[s*3.372,5.61,-1.455],.078,.071,cypress);
      box(.51,.102,.127,bark,s*3.152,5.664,-1.455);
    }
  });
}

function frames(){
  return carve(({block,box,post})=>{
    block(2.436,.64,.101,ebony,0,0,-.063,.017);
    for(const s of [-1,1]){
      box(2.522,.037,.131,cedar,0,s*.321,-.068);
      box(2.414,.014,.131,brass,0,s*.301,-.06);
      block(.046,.685,.137,cypress,s*1.221,0,-.06,.008);
      post(.025,.165,brass,s*.881,.378,-.065,8);
      block(.08,.079,.268,bark,s*.881,.458,-.121,.005);
    }
  });
}

function sunshades(){
  return carve(({panel})=>{
    for(const s of [-1,1]){
      const x=s*2.268;
      const point=(u,v)=>{
        const fold=sin(u*PI*28+.8*v);
        return [x+(u-.5)*1.874,2.986-.398*v-.074*sin(v*PI)+.011*fold,
          2.814+.97*v+.009*sin(20*u*PI+v)];
      };
      const hem=(u,v)=>{
        const [x,y,z]=point(u,1);
        const fringe=.145+.055*Math.abs(sin(PI*7*u));
        return [x,y-fringe*v,z+v*(.026+.017*sin(u*14*PI))];
      };
      panel(56,8,point,0xf7e8d2,(u,v,i,j,c)=>c.multiplyScalar(.938-.122*sin(u*PI*28+.8*v)));
      panel(56,3,hem,0xf8ebce);
      for(const v0 of [.21,.726]){
        panel(56,1,(u,v)=>{
          const p=hem(u,v0+v*.072);
          p[2]+=.004;
          return p;
        },0xa99572);
      }
    }
  });
}

const longSide=2.884,shortSide=2.4;
export function buildCornerShops({cx,cz,detailed,townRoot,mats,groundAt,colliders,streetLights}){
  const sites=shopPlan(cx,cz,groundAt);
  const openings=[];
  const wood=paintedWood(),stone=paintedStone(),tile=firedTiles(),hemp=wovenHemp();
  const lit=new SongStandardNodeMaterial({
    vertexColors:true,emissive:0xf49a42,roughness:.81,emissiveIntensity:.056,
  });
  lit.name='qingxi-lantern-window';
  const root=new THREE.Group(),near=new THREE.Group(),group=new THREE.Group();
  group.name='qingxi-market-houses';
  near.name='qingxi-market-fine-joinery';
  group.add(near);
  detailed.add(group);
  root.name='qingxi-shopkeepers';
  root.userData.noConsolidate=true;
  townRoot.add(root);
  const all=[],long=[],short=[],roofs=[],signs=[],indices=[],shades=[];
  const {tileGeom,trimGeom}=getCurvedXieshanRoofGeometries(...tileSpan);
  const rows=pavilionTiles(part,...tileSpan);
  sites.forEach((site,i)=>{
    const {x,y,z,yaw,side,scale,dye}=site;
    groundAt.addPavedZone?.(x-3.91,x+3.91,z-3.91,z+3.91);
    shopColliders(site,colliders);
    const body=new THREE.Group();
    body.name=site.sign;
    body.position.set(x,y,z);
    body.rotation.y=yaw;
    body.scale.setScalar(scale);
    body.userData.hasPhysicalWalls=true;
    group.add(body);
    groundAt.collisionGuard?.registerObstacle({
      x,z,width:6.9*scale,depth:6.28*scale,yaw,kind:'corner-shop',ref:body,
    });
    all.push(shopPoint(site,0,0,0));
    for(const [u,v,power,range,dye] of [[-1.362,1.344,4.375,5.684,0xffe9ca],[2.395,.634,2.204,4.841,0xd7efff]]){
      const pos=new THREE.Vector3().fromArray(shopPoint(site,u,2.367,v));
      openings.push({pos,power:power*scale*scale,color:new THREE.Color(dye),range:range*scale,decay:1.764});
    }
    for(const k of [-1,1]){
      long.push(shopPoint(site,0,0,k*2.41,k===1?0:PI));
      short.push(shopPoint(site,k*2.893,0,0,k*PI/2));
      streetLights.push([...shopPoint(site,k*1.068,2.238,3.319).slice(0,3),scale*.657,(i&1)===1]);
      if(k===side)streetLights.push([...shopPoint(site,k*3.362,5.185,-1.455).slice(0,3),scale*.632,(i&1)===0]);
      streetLights.push([...shopPoint(site,k*1.752,2.371,-.189).slice(0,3),scale*.574,true]);
    }
    shades.push(shopPoint(site,0,0,0,0,dye));
    signs.push(shopPoint(site,0,2.676,3.145),shopPoint(site,side*3.384,2.603,0,side*PI/2));
    indices.push(i,i);
    roofs.push(shopPoint(site,0,roofHead,0,PI/2));
    site.tiles=solid(body,'qingxi-market-tile-rows',rows,tile,false);
    site.tiles.position.y=roofHead;
    site.tiles.rotation.y=PI/2;
    site.stock=stockShop(body,site);
  });
  copies(group,'qingxi-market-stone',masonry(),stone,all);
  copies(group,'qingxi-market-arcade',ground(),wood,all);
  copies(group,'qingxi-market-upper',upperHouse(),wood,all);
  copies(group,'qingxi-market-windows',paper(),lit,all,false);
  copies(group,'qingxi-market-long-face',upperFacade(longSide),wood,long);
  copies(group,'qingxi-market-short-face',upperFacade(shortSide),wood,short);
  copies(near,'qingxi-market-long-lattice',windowDetail(longSide),wood,long,false);
  copies(near,'qingxi-market-short-lattice',windowDetail(shortSide),wood,short,false);
  copies(group,'qingxi-market-waist-eaves',waist(),tile,all);
  copies(group,'qingxi-market-eaves',tileGeom,mats.roof,roofs);
  copies(group,'qingxi-market-fascia',trimGeom,mats.darkWood,roofs);
  copies(group,'qingxi-market-shade-poles',shadeRods(),wood,all);
  copies(group,'qingxi-market-awnings',sunshades(),hemp,shades);
  copies(group,'qingxi-market-sign-frame',frames(),wood,signs);
  const sign=paintedSigns(sites.map(site=>site.sign),indices,2.34,.551,null,'qingxi-corner');
  if(sign)copies(group,sign.name,sign.geometry,sign.material,signs,false);
  const staff=shopkeepers(root,sites);
  const screens=rollScreens(group,root,sites,wood);

  function update(t,viewer,hour,night){
    screens.update(hour);
    let closest=Infinity;
    for(const site of sites){
      const d2=viewer?((site.x-viewer.x)**2+(site.z-viewer.z)**2):0;
      closest=Math.min(closest,d2);
      site.tiles.visible=d2<38**2;
      site.stock.visible=d2<51**2&&site.drop<.989;
      if(site.sky)site.sky.value=1-night;
    }
    near.visible=closest<74**2;
    const late=hour<4.91||hour>23.268;
    lit.emissiveIntensity=.029+night*((late?.328:1.354)+.037*sin(t*1.67));
    staff.update(t,viewer,hour);
  }
  return {root,group,sites,openings,screens,...staff,update,floorAt:(x,z)=>shopFloor(sites,x,z)};
}
