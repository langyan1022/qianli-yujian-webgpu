import * as THREE from 'three/webgpu';
import {carve,copies,solid,paintedWood,brass,bark} from './river-craft.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import {wovenHemp} from '../tsl/settlement-node.js';
import {shopPoint} from './shop-plan.js';
import {paintedSigns} from './painted-plaque.js';
import {trestle,awnFrame,stretchedRoof,bambooFrame,oiledPaper,plank} from './market-trestle.js';
import {streetGoods} from './street-goods.js';
import {streetSellers} from './street-sellers.js';
import {marketSteam} from './market-steam.js';

// Towards the street, leave the 3.61 m footway and both wheel tracks clear.
// Behind each trestle is a gap between two adjoining shopfronts.
const {PI}=Math,h=PI/2;
const planned=[
  [173.055,851.182,h,'bao',1], [182.884,858.396,-h,'fruit',0],
  [173.057,899.432,h,'paper',1],[182.967,908.79,-h,'tea',1],
  [173.051,928.13,h,'greens',1],[182.876,937.636,-h,'bao',0],
  [173.133,948.817,h,'fruit',0],[96.25,881.114,0,'tea',1],
  [117.379,890.966,PI,'greens',1],[124.426,881.037,0,'paper',0],
  [149.721,881.027,0,'bao',0],[202.015,881.114,0,'fruit',1],
  [227.853,890.969,PI,'greens',0],[245.457,881.141,0,'paper',0],
  [198.524,848.5,PI,'tea',1],[219.187,849.052,PI,'bao',0],
  [172.418,763.718,h,'greens',0],[183.61,765.18,-h,'fruit',1],
];
const pennant=[0x43656a,0xae4825,0xd2a952,0x75937b,0x3d5283,0xc77f37];
const trades={bao:'新蒸包子',tea:'清溪點茶',greens:'田家時蔬',fruit:'山園鮮果',paper:'彩繪團扇'};

export function placeTables(walk){
  return planned.map(([x,z,yaw,kind,awning],index)=>{
    const site={x,z,yaw,kind,awning,index,y:walk(x,z),scale:1};
    const side=index%4<2?1:-1;
    site.side=side;
    site.guest=index%2===0;
    site.dye=pennant[(index*7+Math.floor(index/3))%pennant.length];
    site.tag=trades[kind];
    site.opens=kind==='bao'?5.07:5.599+(index%5)*.313;
    site.closes=kind==='tea'||index===10?22.52:18.55+(index%4)*.522;
    return site;
  });
}

function barriers(site,colliders,guard,ref){
  const {x:ox,z:oz,y:baseY,yaw,awning}=site;
  const stop=(lx,lz,ly0,w,d,h,tag)=>{
    pushAlignedOrObbCollider(colliders,{ox,oz,baseY,yaw,lx,lz,ly0,w,d,h,tag:'stall-'+tag});
  };
  stop(0,0,-.16,2.254,.818,plank+.16,'desk');
  if(awning){
    for(const s of [-1,1])stop(s*1.044,-.321,plank,.098,.098,1.892,'post');
    stop(0,-.135,2.191,2.45,2.037,.562,'cloth');
  }else{
    stop(0,-.126,plank,.11,.11,2.087,'mast');
    stop(0,-.126,2.325,2.36,2.39,.615,'parasol');
  }
  const q=shopPoint(site,site.guest?.324*site.side:0,0,-.373);
  guard?.registerObstacle({x:q[0],z:q[2],width:site.guest?3.027:2.312,depth:1.578,
    yaw,kind:'street-vendor',ref,blocksRoad:false});
}

function mounts(){
  return carve(({block,box,post,span})=>{
    block(1.024,.265,.047,bark,0,.642,.428,.009);
    for(const s of [-1,1]){
      box(1.021,.013,.052,brass,0,.642+s*.12,.43);
      span([s*.936,2.366,.139],[s*.936,2.366,-.448],.028,.03,bark,8);
      post(.012,.244,brass,s*.936,2.473,-.32,7);
      post(.013,.166,brass,s*.936,2.295,.133,8);
    }
  });
}

export function streetMarket(townRoot,parent,walk,guard,colliders,lanterns){
  const root=new THREE.Group(),buildings=new THREE.Group();
  root.name='qingxi-street-vendors';
  buildings.name='qingxi-fair';
  root.userData.noConsolidate=true;
  buildings.userData.hasPhysicalWalls=true;
  townRoot.add(root);
  parent.add(buildings);
  const sites=placeTables(walk);
  const wood=paintedWood(),hemp=wovenHemp();
  const stock=new SongStandardNodeMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.642});
  stock.name='market-produce';
  const rows=[],poles=[],polesRound=[],covers=[],paper=[],signs=[],id=[];
  const items=new Map();
  for(const site of sites){
    const {kind,awning,index,dye}=site;
    barriers(site,colliders,guard,buildings);
    const pos=shopPoint(site,0,0,0);
    rows.push(pos);
    (awning?poles:polesRound).push(pos);
    (awning?covers:paper).push(shopPoint(site,0,0,0,0,dye));
    signs.push(shopPoint(site,0,.642,.464));
    id.push(Object.keys(trades).indexOf(kind));
    for(const s of [-1,1]){
      const pt=shopPoint(site,s*.936,1.946,.133);
      lanterns.push([pt[0],pt[1],pt[2],.401,index%3===0]);
    }
    if(!items.has(kind))items.set(kind,streetGoods(kind));
    site.stock=solid(buildings,'qingxi-fair-'+kind,items.get(kind),stock,false);
    site.stock.position.set(site.x,site.y,site.z);
    site.stock.rotation.y=site.yaw;
    site.flue=kind==='tea'?shopPoint(site,.65,plank+.369,-.09):kind==='bao'?shopPoint(site,.638,plank+.228,0):null;
  }
  copies(buildings,'trestle-frames',trestle(),wood,rows);
  copies(buildings,'trestle-sign-mounts',mounts(),wood,rows);
  copies(buildings,'trestle-willow-bows',bambooFrame(),wood,polesRound,false);
  copies(buildings,'trestle-oiled-paper',oiledPaper(),hemp,paper);
  copies(buildings,'trestle-canvas-struts',awnFrame(),wood,poles,false);
  copies(buildings,'trestle-spread-cloth',stretchedRoof(),hemp,covers);
  const words=paintedSigns(Object.values(trades),id,.959,.219,null,'qingxi-fair');
  if(words)copies(buildings,words.name,words.geometry,words.material,signs,false);
  const steam=marketSteam(root,'qingxi-hot-tea-and-buns',sites.filter(s=>s.flue).length);
  const vendors=streetSellers(root,sites,walk,stock);
  function update(t,viewer,hour){
    let nearest=Infinity;
    for(const site of sites){
      const d2=viewer?(site.x-viewer.x)**2+(site.z-viewer.z)**2:0;
      site.active=hour>site.opens&&hour<site.closes;
      site.stock.visible=site.active&&d2<66**2;
      nearest=Math.min(nearest,d2);
      if(site.stock.visible&&site.flue&&d2<41**2&&viewer){
        const [x,y,z]=site.flue;
        steam.rise(viewer,t,x,y,z,site.index,site.kind==='tea'?.335:.627,.611);
      }
    }
    buildings.visible=nearest<190**2;
    steam.commit();
    vendors.update(t,viewer);
  }
  return {root,sites,steam,...vendors,update};
}
