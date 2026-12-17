import * as THREE from 'three/webgpu';
import {paintedWood,paintedStone} from './river-craft.js';
import {wovenHemp,firedTiles} from '../tsl/settlement-node.js';
import {SongStandardNodeMaterial} from '../tsl/material-base.js';
import * as bay from './street-bays.js';
import {inFrontOfShop,screenDrop,nameShops} from './street-address.js';
import {shopPoint} from './shop-plan.js';
import {paintedSigns} from './painted-plaque.js';
import {getCurvedXuanshanRoofGeometries} from './xuanshan-roof.js';
import {makeGableTrim} from './gable-joinery.js';
import {shopkeepers} from './shopkeepers.js';
import {stockStreetShelf} from './shop-wares.js';

const {PI}=Math;
const turn=new THREE.Object3D(),ink=new THREE.Color();

// Lots differ in frontage, not in the height of a storey. Keep matrix
// columns orthogonal to give three's normal transform a non-uniform scale.
function writeTransform(mesh,i,site,{u=0,y=0,z=0,yaw=0,sy=1,tint}={}){
  const [x,,v]=shopPoint(site,u,0,z);
  turn.position.set(x,site.y+y,v);
  turn.scale.set(site.scale,sy,site.scale);
  turn.rotation.y=site.yaw+yaw;
  turn.updateMatrix();
  mesh.setMatrixAt(i,turn.matrix);
  if(tint!=null)mesh.setColorAt(i,ink.set(tint));
}

function houseDraws(group){
  const filters=[];
  function add(name,sites,geometry,mat,{at,show,cast=true}={}){
    if(!sites.length)return;
    const mesh=new THREE.InstancedMesh(geometry,mat,sites.length);
    mesh.name='qingxi-house-'+name;
    mesh.castShadow=cast;
    if(!cast && !/paper/.test(name))mesh.userData.reflectionDetail=true;
    mesh.receiveShadow=true;
    for(let i=0;i<sites.length;i++)writeTransform(mesh,i,sites[i],at?.(sites[i],i));
    // Bounds cover the whole street even when the last occupied slot moves.
    mesh.computeBoundingSphere();
    group.add(mesh);
    if(show){
      // Keep a dense list of the populated slots. Upload only at a change
      // of distance band or of opening hours, never once per shop per frame.
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      let count=sites.length;
      const source=mesh.instanceMatrix.array.slice();
      const colors=mesh.instanceColor?.array.slice();
      if(colors)mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      const ids=sites.map((_,i)=>i);
      filters.push(()=>{
        let n=0,dirty=false;
        for(let i=0;i<sites.length;i++){
          if(!show(sites[i]))continue;
          if(ids[n]!==i){
            ids[n]=i;
            mesh.instanceMatrix.array.set(source.subarray(i*16,i*16+16),n*16);
            if(colors)mesh.instanceColor.array.set(colors.subarray(i*3,i*3+3),n*3);
            dirty=true;
          }
          n++;
        }
        if(count!==n){mesh.count=count=n;mesh.visible=n>0;}
        if(dirty){
          mesh.instanceMatrix.needsUpdate=true;
          if(colors)mesh.instanceColor.needsUpdate=true;
        }
      });
    }
    return mesh;
  }
  return {add,refresh(){for(const update of filters)update();}};
}

function shopShutters(group,sites,wood){
  const panels=new THREE.InstancedMesh(bay.rollGate(),wood,sites.length);
  panels.name='qingxi-house-wooden-shop-blinds';
  panels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  panels.receiveShadow=true;
  panels.frustumCulled=false;
  group.add(panels);
  let last=-1;
  return hour=>{
    if(hour===last)return;
    let change=last<0;
    last=hour;
    for(const site of sites){
      const drop=screenDrop(site,hour);
      if(drop!==site.drop){change=true;site.drop=drop;}
    }
    if(!change)return;
    let n=0;
    for(const site of sites){
      if(site.drop<.001)continue;
      writeTransform(panels,n++,site,{y:2.317,sy:site.drop});
    }
    panels.count=n;
    panels.visible=n>0;
    if(n>0)panels.instanceMatrix.needsUpdate=true;
  };
}

export function townHouses(sites,{townRoot,detailed,mats,streetLights}){
  const body=new THREE.Group(),root=new THREE.Group();
  body.name='qingxi-lane-houses';
  root.name='qingxi-lane-keepers';
  root.userData.noConsolidate=true;
  detailed.add(body);
  townRoot.add(root);

  const upstairs=sites.filter(o=>o.upper);
  const entries=sites.filter(o=>!o.commercial);
  const shops=sites.filter(o=>o.commercial);
  const shopNames=nameShops(shops);
  const working=shops.filter(o=>o.staffed);
  const shut=shops.filter(o=>!o.staffed);
  const shades=shops.filter(o=>o.openShade);
  const {add,refresh}=houseDraws(body);
  const wood=paintedWood(),stone=paintedStone(),tiles=firedTiles(),linen=wovenHemp();
  const lit=new SongStandardNodeMaterial({vertexColors:true,emissive:0xffb158,roughness:.852,emissiveIntensity:.047});
  lit.name='qingxi-lane-window';
  const light=new SongStandardNodeMaterial({vertexColors:true,roughness:.448,side:THREE.DoubleSide});
  light.name='qingxi-lane-merchandise';
  const upper=()=>({y:bay.storey});
  const shade=site=>({tint:site.dye});
  const tints=[0xefe2c2,0xfdf5ec,0xf4f2db,0xf6f3eb,0xebe4d2,0xfef2d3];
  const paint=site=>({tint:tints[site.index%6]});
  const street=site=>site.close;
  const distant=site=>!site.close;
  const nearby=site=>site.distance2<51**2;
  const trim=site=>site.distance2<27**2;
  const atTop=site=>({y:bay.storey+(site.upper?bay.loft:0)+.036,yaw:PI/2});
  const {rd,rw,roofRise,overhang}=bay.roofSpec;
  const shells=getCurvedXuanshanRoofGeometries(rd,rw,roofRise,overhang);
  add('lower',sites,bay.streetWalls(),mats.wall,{at:paint});
  add('sills',sites,bay.houseCourse(),stone,{cast:false,show:street});
  add('joinery',sites,bay.streetPost(),wood,{show:street});
  add('far-joinery',sites,bay.farJoinery(),wood,{show:distant});
  add('paper',sites,bay.screens(),lit,{cast:false});
  add('residents',entries,bay.doorLeaves(),wood,{show:street});
  add('far-doors',entries.concat(shut),new THREE.BoxGeometry(4.232,2.241,.117).translate(0,1.179,1.66),mats.darkWood,{show:distant});
  add('loft',upstairs,bay.streetWalls(true),mats.wall,{at:upper});
  add('loft-fittings',upstairs,bay.streetPost(true),wood,{at:upper,show:street});
  add('far-loft',upstairs,bay.farJoinery(true),wood,{at:upper,show:distant});
  add('loft-paper',upstairs,bay.screens(true),lit,{at:upper,cast:false});
  add('balconies',upstairs,bay.upperLattice(),wood,{at:upper,show:nearby,cast:false});
  add('waist',upstairs,bay.balconyRoof(),tiles,{at:upper,show:street});
  add('ridges',sites,shells.tileGeom,mats.roof,{at:atTop});
  add('verges',sites,shells.trimGeom,mats.darkWood,{at:atTop});
  add('gables',sites,shells.gableGeom,mats.wall,{at:atTop});
  const trimHalf=makeGableTrim(bay.roofSpec);
  for(let i=0;i<2;i++)add('tiles-'+i,sites,trimHalf,tiles,{
    at:site=>({y:atTop(site).y,yaw:i*PI}),show:trim,cast:false,
  });
  add('cabinet',working,bay.cabinet(),wood,{show:street});
  add('far-front',working,bay.farCounter(),wood,{show:distant});
  add('cabinet-trim',working,bay.rackTrim(),wood,{show:nearby,cast:false});
  add('shutters',shut,bay.closedBay(),wood,{show:street});
  add('stays',shades,bay.awningRails(),wood,{cast:false,show:street});
  add('cloth',shades,bay.clothCanopy(),linen,{at:shade,show:street});
  add('far-cloth',shades,bay.distantShade(),linen,{at:shade,show:distant});

  const sign=paintedSigns(shopNames,shops.map((_,i)=>i),2.09,.521,null,'qingxi-street');
  if(sign)add('lettering',shops,sign.geometry,sign.material,{at:()=>({y:2.714,z:1.934}),cast:false});
  for(const trade of new Set(working.map(o=>o.trade))){
    const stock=working.filter(o=>o.trade===trade);
    add('stock-'+trade,stock,stockStreetShelf(trade),light,{show:site=>site.show&&site.drop<.987,cast:false});
  }
  const openings=[];
  for(const site of working){
    const [x,,z]=shopPoint(site,0,0,1.871);
    openings.push({pos:new THREE.Vector3(x,site.y+1.945,z),color:new THREE.Color(0xfff0d5),power:2.746,range:4.231,decay:1.73});
    if(!site.openShade)continue;
    const s=site.index%2?-1:1;
    const [u,,v]=shopPoint(site,s*1.563,0,2.965);
    streetLights.push([u,site.y+2.581,v,.532,site.index%3!==1]);
  }
  const shutters=shopShutters(body,working,wood);
  const staff=shopkeepers(root,working);
  function update(t,viewer,hour,night){
    shutters(hour);
    for(const site of sites){
      site.distance2=viewer?(site.x-viewer.x)**2+(site.y-viewer.y)**2+(site.z-viewer.z)**2:0;
      site.close=site.distance2<(site.close?67:60)**2;
      site.show=site.staffed&&site.distance2<36**2&&inFrontOfShop(site,viewer);
      if(site.sky)site.sky.value=1-night;
    }
    const late=hour<4.533||hour>23.615;
    lit.emissiveIntensity=.037+night*(late?.249:1.206);
    refresh();
    staff.update(t,viewer,hour);
  }
  update(0,null,12,0);
  return {root,body,sites,shops,working,openings,...staff,update};
}
