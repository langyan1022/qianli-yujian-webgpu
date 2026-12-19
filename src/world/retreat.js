import * as T from 'three/webgpu';
import { makeLinen } from './retreat-linen.js';
import { marketSteam } from './market-steam.js';
import { timberSites } from './timber-sites.js';
import { plaqueGlyphs } from '../plaque.js';
import { openKitchen,study } from './retreat-wings.js';
import { climbers } from './retreat-vines.js';
import { court,home,homeSeats } from './retreat-plan.js';
import { retreatShore } from './retreat-shore.js';
import { gardenTrees,pathStones } from './retreat-garden.js';
import { retreatHouse,jetty,yard } from './retreat-house.js';
import { bambooChair } from './retreat-chair.js';
import { flowerBeds,gardenBook } from './retreat-bloom.js';

// A single print on the wall. Reuse the decoded opening scroll and only
// upload a small crop. Do not allocate a 40k-wide texture or fetch it twice.
function hangingScroll(detail){
  if(typeof document==='undefined')return;
  const paper=document.createElement('canvas');
  paper.width=1024;paper.height=576;
  const ctx=paper.getContext('2d');
  const material=new T.MeshStandardMaterial({map:new T.CanvasTexture(paper),roughness:.87});
  material.map.colorSpace=T.SRGBColorSpace;
  material.map.anisotropy=4;
  const scroll=new T.Mesh(new T.PlaneGeometry(2.231,1.255),material);
  scroll.name='tinglan-wall-scroll';
  scroll.rotation.y=Math.PI;
  scroll.position.set(home.x+court.bay,home.floor+1.877,home.z+court.rear-.308);
  scroll.receiveShadow=true;
  detail.add(scroll);
  let version=0;
  return function hang(thumb){
    const requested=++version;
    const image=thumb?new Image():document.querySelector('.scroll-sheet img');
    if(!image)return;
    const paint=()=>{
      if(requested!==version||!image.naturalWidth)return;
      const w=image.naturalWidth,h=image.naturalHeight;
      const width=Math.min(w,h*16/9),height=width*9/16;
      ctx.drawImage(image,(w-width)*(thumb?.5:.418),(h-height)/2,width,height,0,0,1024,576);
      material.map.needsUpdate=true;
    };
    image.addEventListener('load',paint,{once:true});
    if(thumb)image.src=thumb;
    else if(image.complete)paint();
  };
}

function brushSign(root){
  if(typeof document==='undefined')return;
  const wood=document.createElement('canvas');
  wood.width=1280;wood.height=300;
  const c=wood.getContext('2d');
  const map=new T.CanvasTexture(wood);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const sign=new T.Mesh(new T.PlaneGeometry(2.289,.539),new T.MeshStandardMaterial({map,roughness:.87}));
  sign.position.set(home.x,home.floor+2.686,home.z+2.009);
  sign.rotation.y=Math.PI;
  sign.receiveShadow=true;
  sign.name='tinglan-ink-calligraphy';
  root.add(sign);
  const paint=()=>{
    const g=c.createLinearGradient(0,0,0,300);
    g.addColorStop(0,'#71472b');g.addColorStop(.26,'#b8874e');g.addColorStop(.77,'#c39357');g.addColorStop(1,'#896139');
    c.fillStyle=g;c.fillRect(0,0,1280,300);
    const rnd=i=>Math.sin(i*144.734)*.5+.5;
    let n=26;
    for(let i=0;i<384;i++){
      const y=rnd(n++)*300,x=rnd(n++)*1580-510;
      c.strokeStyle=i%3?'#45271827':'#efc68638';
      c.lineWidth=rnd(n++)*2+.52;
      c.beginPath();c.moveTo(x,y);
      c.bezierCurveTo(x+294,y+7,x+584,y-14,x+722,y+2);
      c.stroke();
    }
    c.font='224px "Brush", "Ma Shan Zheng", KaiTi, serif';
    c.textAlign='center';c.textBaseline='middle';
    plaqueGlyphs(home.name).forEach((glyph,i)=>{
      const x=242+i*271,y=153+[1,-4,6,0][i];
      c.fillStyle='#d5aa6a';c.fillText(glyph,x+2,y+3);
      c.fillStyle='#281d15';c.fillText(glyph,x,y);
    });
    c.strokeStyle='#983820';c.lineWidth=5;
    c.strokeRect(64,142,47,84);
    c.fillStyle='#97311a';c.font='36px KaiTi,serif';
    c.fillText('听',87,165);c.fillText('澜',87,202);
    map.needsUpdate=true;
  };
  paint();
  document.fonts?.ready.then(paint);
}

// The roof, its beams and the walls behind the porch share a single draw.
// Establish depth with the same vertices before shading the visible surface.
// No shifted hull or proxy boxes: windows and gaps between reeds stay open.
function porchDepth(timber){
  const depth=new T.MeshBasicNodeMaterial({side:T.DoubleSide,colorWrite:false,fog:false});
  depth.name='tinglan-depth';
  const parts=['porch','study','kitchen'].map(id=>{
    const part=timber.root.getObjectByName('tinglan-'+id);
    const mask=new T.Mesh(part.geometry,depth);
    mask.name=part.name+'-depth';
    mask.renderOrder=-1001;
    mask.visible=false;
    part.add(mask);
    return mask;
  });
  return viewer=>{
    // In the open garden this pass just repeats triangle work. Use it only
    // inside or beside the buildings, where the timber fills the view.
    const inside=Math.abs(viewer.x-home.x)<15&&viewer.z>home.z+.29&&viewer.z<home.z+court.rear+1.19&&viewer.y<home.y+4.17;
    for(const mask of parts){
      mask.visible=inside&&mask.parent.material===timber.wood;
      if(mask.visible)mask.geometry=mask.parent.geometry;
    }
  };
}

export function buildRetreat(mats,colliders,lighting,materials,storage){
  const root=new T.Group(),detail=new T.Group();
  root.name='tinglan-retreat';
  detail.name='tinglan-close';
  const shore=retreatShore(root,mats,colliders);
  const ground=(x,z)=>shore.heightAt(home.x+x,home.z+z);
  const timber=timberSites('tinglan-house',[{...home,yaw:0}],colliders,lighting,()=>({
    prefix:'tinglan',label:'tinglan-garden',draw(p,group,place){
      place('porch',retreatHouse,0,p.floor);
      place('kitchen',openKitchen,court.wingX,p.wing,court.wingZ);
      place('study',study,-court.wingX,p.wing,court.wingZ);
      place('walls',yard,0,p.y);
      place('chaise',bambooChair,-3.64,p.y,-3.32);
      place('landing',jetty,0,p.pier);
      place('path',near=>pathStones(near,ground));
    },
  }),materials);
  const prime=porchDepth(timber);
  root.add(timber.root,detail);
  brushSign(detail);
  climbers(detail);
  const trees=gardenTrees(root,detail,ground,colliders);
  const book=gardenBook(storage);
  const bloom=flowerBeds(detail,book);
  const hang=hangingScroll(detail);
  const linen=makeLinen(detail);
  const steam=marketSteam(detail,'tinglan-kettle-steam',4);
  steam.steam.material.opacity=.139;
  let drizzle=0;
  function update(viewer,dt,time,state){
    const d=(viewer.x-home.x)**2+(viewer.z-home.z)**2;
    root.visible=d<830**2;
    if(!root.visible)return;
    timber.update(viewer);
    prime(viewer);
    trees.update(viewer,d);
    detail.visible=d<110**2;
    if(!detail.visible)return;
    bloom.update(dt,time);
    linen(state.player?.leisure);
    if(d<36**2){
      const x=home.x+court.wingX+1.589+court.outer-court.inner,z=home.z+court.wingZ+1.384;
      steam.rise(viewer,time,x,home.wing+.988,z-.431,1,.887,.419);
      steam.rise(viewer,time,x+.182,home.wing+1.054,z+.501,2,.456,.482);
      steam.rise(viewer,time,home.x+3.826,home.floor+.869,home.z+3.224,3,.317,.619);
      if(state.player?.leisure?.spot?.id==='supper')
        steam.rise(viewer,time,home.x+court.dining-.219,home.wing+.832,home.z+3.669,4,.312,.572);
    }
    steam.commit();
    if(dt>0){
      drizzle=(state.weather?.rain??0)>.31?drizzle+dt:0;
      if(drizzle>=3.8){book.rain();drizzle=0;}
    }
  }
  return {root,update,shore,book,hang,seats:homeSeats,inLeaves:trees.inLeaves};
}
