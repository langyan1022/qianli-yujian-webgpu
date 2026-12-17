import * as THREE from 'three/webgpu';
import {uniform} from 'three/tsl';
import {structureMaterial} from '../tsl/structure-node.js';
import {joinery,signs as faces,red,jade,ink,brass,METAL,PAINT} from './landmark-joinery.js';
import {paperLights} from './paper-lights.js';
import {paintedWood} from './river-craft.js';
import {buildSongWallParapets} from '../song-city-wall-kit.js';
import {paintedSigns} from './painted-plaque.js';
import {jinxiLinks,posternHalf as hw} from './jinxi-links.js';

const {sin,cos,PI}=Math;
const half=PI*.5;
const h=10.72,r=2.936,spring=5.481,depth=4.939;
const sides=[-1,1];
// Radial stonework in the two reveals, with a continuous barrel soffit.
// Use actual length across the curve instead of stretching a box into it.
function profile(a,radius){
  return [cos(a)*radius,spring+sin(a)*radius*.776];
}
function block(shape,d,tile){
  const g=new THREE.ExtrudeGeometry(shape,{bevelEnabled:false,depth:d,curveSegments:12});
  g.clearGroups();
  g.translate(0,0,-d/2);
  const {position:p,normal:n,uv}=g.attributes;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const face=Math.abs(n.getZ(i))>.55;
    const u=face?x+hw:z;
    const v=face?y-2.32:y>spring?Math.atan2((y-spring)/.776,x)*r:y;
    uv.setXY(i,u/tile,v/tile);
  }
  return g;
}
function shell(){
  const wall=new THREE.Shape();
  wall.moveTo(-hw-.087,h);
  wall.lineTo(hw+.087,h);
  wall.lineTo(hw+.087,1.792);
  wall.lineTo(r,1.792);
  for(let i=0;i<=38;i++)wall.lineTo(...profile(i*PI/38,r));
  wall.lineTo(-r,1.792);
  wall.lineTo(-hw-.087,1.792);
  wall.closePath();
  return block(wall,depth,1.92);
}
function wedge(i){
  const shape=new THREE.Shape(),stone=19;
  const start=i*PI/stone+.0025,end=(i+1)*PI/stone-.0025;
  const outer=r+(i===9?.694:.453);
  shape.moveTo(...profile(start,r-.047));
  shape.lineTo(...profile(start,outer));
  shape.lineTo(...profile(end,outer));
  shape.lineTo(...profile(end,r-.047));
  shape.closePath();
  return block(shape,i===9?.392:.302,1.439);
}

// The posterns get a single open gallery. Leave the axis along the
// rampart unobstructed, so a patrol can continue through either end.
function watchGallery(cityRoot,colliders){
  const b=joinery(true),night=uniform(0);
  const eaves=3.218,span=9.116;
  b.roof(0,eaves,0,12.249,6.648,1.998,{tone:0x39484e});
  b.box(ink,0,eaves-.036,0,span+.755,.137,4.418);
  for(const s of faces){
    b.wall({x:0,z:s*1.651,w:span,h:eaves,turn:s>0?0:PI,bays:4,open:true,beams:red,trim:jade});
    b.frame(0,0,s*1.651,s>0?0:PI);
    for(const t of faces){
      b.box(red,t*3.417,1.013,0,2.153,.257,.201,PAINT);
      b.screen(t*3.417,1.898,.016,1.922,1.438,0xada470);
      b.light(t*2.257,2.14,.76,.284);
    }
    b.box(jade,0,2.732,.118,4.344,.143,.193,PAINT);
    for(let k=-5;k<=5;k++)b.box(brass,k*.381,2.732,.226,.036,.043,.031,METAL);
    b.reset();
    b.box(red,s*span*.5,eaves-.201,0,.209,.309,3.487);
    b.box(jade,s*span*.5,eaves-.451,0,.146,.164,3.224,PAINT);
  }
  const mesh=new THREE.InstancedMesh(b.finish(),structureMaterial(night,true),jinxiLinks.length);
  mesh.name='jinxi-watch-gallery';
  mesh.receiveShadow=mesh.castShadow=true;
  mesh.userData.noConsolidate=true;
  const deck=h+.243;
  jinxiLinks.forEach(({wallX:x,tz:z,side},i)=>{
    mesh.setMatrixAt(i,new THREE.Matrix4().makeRotationY(side*half).setPosition(x,deck,z));
    mesh.setColorAt(i,new THREE.Color(side<0?0xfff9ec:0xf7f8ff));
    for(const {x:u,y,z:v,w,d,h:rise,tag} of b.site.blocks){
      colliders.push({type:'box',min:[x+side*v-d/2,deck+y,z-side*u-w/2],
        max:[x+side*v+d/2,deck+y+rise,z-side*u+w/2],tag:'jinxi-watch-'+tag});
    }
  });
  cityRoot.add(mesh);
  return {mesh,night};
}

export function addJinxiGates(cityRoot,staticGroup,mats,colliders,box,addMesh){
  const vault=shell(),ring=Array.from({length:19},(_,i)=>wedge(i));
  const boss=new THREE.SphereGeometry(.051,7,5);
  const lamps=[];
  const signs=paintedSigns(jinxiLinks.map(q=>q.name),[0,0,1,1],2.455,.592,null,'jinxi-postern');
  const plaques=signs&&new THREE.InstancedMesh(signs.geometry,signs.material,4);
  if(plaques){
    plaques.receiveShadow=true;
    plaques.name=signs.name;
    cityRoot.add(plaques);
  }
  let index=0;
  for(const {wallX:x,tz:z,side} of jinxiLinks){
    const root=new THREE.Group();
    root.name='jinxi-quay-gate';
    root.position.set(x,0,z);
    root.rotation.y=side*half;
    staticGroup.add(root);
    addMesh(root,vault,mats.cityBrick,[0,0,0]);
    box(root,[2*hw,.243,depth+.296],[0,h+.121,0],mats.bluestonePave);
    buildSongWallParapets(root,{
      len:hw*2,walkTopY:h+.243,topThick:depth,localOutZ:1,
      brickMat:mats.cityBrick,darkBrickMat:mats.cityBrickDark,slabMat:mats.bridgeStone,roofMat:mats.blackTile,box,
    });
    for(const s of sides){
      const width=hw-r;
      box(root,[width+.039,1.219,depth+.476],[s*(r+width*.5),2.759,0],mats.graniteQuay);
      box(root,[width+.133,.154,depth+.597],[s*(r+width*.5),3.428,0],mats.bridgeStone);
      const centre=z+s*(hw+r-.366)/2;
      const dz=(hw-r+.366)/2;
      colliders.push({type:'box',min:[x-depth/2,1.915,centre-dz],max:[x+depth/2,h,centre+dz],tag:'jinxi-pier'});
      for(const face of sides){
        const u=s*(r+.194),v=face*(depth*.5-.013);
        for(let i=0;i<7;i++)box(root,[.494,.429,.317],[u,2.607+.441*i,v],
          i%3===2?mats.archVaultStone:mats.bridgeStone);
        box(root,[.711,.16,.571],[u,spring-.049,v],mats.paleGranite);
        const lx=s*3.809;
        box(root,[.159,.148,.988],[lx,spring+.433,v+face*.326],mats.cedarWood);
        lamps.push([x+side*(v+face*.751),spring-.177,z-side*lx,.96,face===1]);
      }
      // Open leaves, planked on the inner side, with four studded bands.
      for(let i=0;i<9;i++)box(root,[.211,3.808,.312],[s*(r-.198),4.418,-1.921+.321*i],mats.vermilionWood);
      for(const y of [2.837,3.718,5.035,6.043]){
        box(root,[.276,.118,2.912],[s*(r-.199),y,-.623],mats.portcullisIron);
        for(let j=-3;j<=3;j++)addMesh(root,boss,mats.goldPlaque,[s*(r-.345),y,-.624+.382*j]);
      }
      for(let i=0;i<ring.length;i++){
        const stone=i===9?mats.paleGranite:i%3===0?mats.archVaultStone:mats.bridgeStone;
        addMesh(root,ring[i],stone,[0,0,s*(depth/2-.021)]);
      }
      const py=8.967;
      for(const [w,yd,t,d,mat] of [[3.31,.013,1.006,.054,mats.bridgeStone],[2.894,.006,.79,.135,mats.vermilionWood],
        [3.452,.56,.125,.135,mats.cityBrickDark],[3.519,.674,.137,.082,mats.bluestonePave]]){
        box(root,[w,t,d+.326],[0,py+yd,s*(2.536+d)],mat);
      }
      if(plaques)plaques.setMatrixAt(index++,
        new THREE.Matrix4().makeRotationY(side*s*half).setPosition(x+side*s*2.937,py,z));
    }
    colliders.push({type:'box',min:[x-depth/2,spring,z-r],max:[x+depth/2,h+.21,z+r],tag:'jinxi-vault'});
  }
  const lanterns=new THREE.Group();
  lanterns.name='jinxi-gate-lanterns';
  lanterns.userData.noConsolidate=true;
  cityRoot.add(lanterns);
  const glow=paperLights(lanterns,lamps,paintedWood(),null);
  const watch=watchGallery(cityRoot,colliders);
  return {...watch,lanterns,lamps,glow};
}
