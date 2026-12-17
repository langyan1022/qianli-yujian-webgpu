import * as THREE from 'three/webgpu';
import { dock, landingColliders, landingProfile, landingSites, restGangway, vesselMotion, lampsAt, stage as stairHeight } from './harbor-plan.js';
import { hull, wheelhouse, shade, cabinCover } from './river-vessels.js';
import { dockAwning, stairs, plankLanding, gangway } from './timber-quay.js';
import { freightStack, stockYard } from './freight.js';
import { wovenHemp } from '../tsl/settlement-node.js';
import { harborLife } from './harbor-life.js';
import { paintedSigns } from '../world/painted-plaque.js';
import { paintedStone, paintedWood, copies, solid } from '../world/river-craft.js';
import { registerWalkableRamp } from '../walkable-surfaces.js';
import { lanternKit, paperLights } from '../world/paper-lights.js';

function group(root,name,x=0,y=0,z=0,yaw=0){
  const g=new THREE.Group();
  g.position.set(x,y,z);
  g.rotation.y=yaw;
  g.name=name;
  root.add(g);
  return g;
}

function placement(site,u,y,v,extra=0,dye){
  const [x,z]=site.fromLocal(u,v);
  return [x,y,z,site.yaw+extra,1,dye];
}

function shopfronts(root,sites,wood,stone,cloth,light,sources,kit){
  const boards=[],lamps=[],tents=[];
  for(const site of sites){
    // Two different approaches, one readable face on each fascia.
    boards.push(placement(site,-4.43,4.547,3.269+.075),
      placement(site,-4.43,5.777,-.102-.075,Math.PI));
    tents.push(placement(site,0,0,0,0,site.dye));
    for(const u of lampsAt){
      lamps.push([...placement(site,u,4.246,2.182).slice(0,3),1.046,site.kind==='passage']);
      if(u>2)lamps.push([...placement(site,u,4.781,-1.266).slice(0,3),1.178,true]);
    }
  }
  const plates=paintedSigns(sites.map(s=>s.sign),sites.flatMap((s,i)=>[i,i]),3.472,.771,light,'wharf');
  if(plates)copies(root,plates.name,plates.geometry,plates.material,boards,false);
  copies(root,'wharf-pleated-awnings',kit.awning,cloth,tents);
  const base=sites.map(s=>placement(s,0,0,0));
  copies(root,'wharf-stone-stairs',kit.stair,stone,base);
  const cargo=[[],[]];
  for(const site of sites) {
    cargo[Number([1,2,5,6,8,11,13].includes(site.id))].push(placement(site,-7.174,dock.deck,1.629));
  }
  for(const [i,rows] of cargo.entries())
    if(rows.length)copies(root,i?'wharf-silks':'wharf-grain',kit.freight[i],cloth,rows);
  copies(root,'wharf-pallets-and-crocks',kit.cargo,wood,cargo.flat());
  return paperLights(root,lamps,wood,light,sources,{kit:kit.lamps});
}

export function createHarbor(parent,groundAt,colliders,light){
  const root=group(parent,'zhouqiao-harbor'),sites=landingSites(groundAt),sources=[];
  const wood=paintedWood(light),stone=paintedStone(light),cloth=wovenHemp();
  light?.light(cloth,{shade:.29,spill:1.49});
  // A single instance batch spanning all the way from the north canal
  // to Hongqiao would be visible from every district. Share the detailed
  // assets, but keep lights and culling bounds local to each river bend.
  const kit={lamps:lanternKit(),awning:dockAwning(),stair:stairs(),
    freight:[freightStack(0),freightStack(1)],cargo:stockYard()};
  const reaches=[];
  for(const area of new Set(sites.map(s=>s.area))){
    const list=sites.filter(s=>s.area===area),row=group(root,'quay-'+area);
    const offload=shopfronts(row,list,wood,stone,cloth,light,sources,kit);
    reaches.push({list,row,offload});
  }
  const boards=plankLanding(),loBoards=plankLanding(true),loHull=hull(true);
  const loRoof=[cabinCover(false,true),cabinCover(true,true)];
  const bottom=hull(),board=gangway(),fore=shade();
  const cabins=[wheelhouse(false),wheelhouse(true)];
  const roofs=[cabinCover(false),cabinCover(true)];
  const tinted=new Map();
  const shadeFor=color=>{
    if(!tinted.has(color)){
      const geo=fore.clone(),attr=geo.attributes.color,col=new THREE.Color(color);
      for(let i=0;i<attr.count;i++)attr.setXYZ(i,attr.getX(i)*col.r,attr.getY(i)*col.g,attr.getZ(i)*col.b);
      tinted.set(color,geo);
    }
    return tinted.get(color);
  };
  for(const site of sites){
    landingColliders(site,colliders);
    const p=+(site.kind==='passage');
    const stage=group(root,'landing-'+site.id,site.ox,0,site.oz,site.yaw);
    registerWalkableRamp(stage,{x:dock.stairX,width:dock.clear,zStart:0,zEnd:dock.run,
      yStart:dock.rim,yEnd:dock.deck,stepPad:0,treadHeight:(u,v)=>v>=0&&v<=dock.run?stairHeight(v):null});
    const boat=group(stage,'moored-'+site.kind,0,dock.deck,dock.vesselZ);
    const timber=solid(stage,'wharf-landing-stage',loBoards,wood);
    const shell=solid(boat,'barge-strakes',loHull,wood);
    solid(boat,'barge-house',cabins[p],wood);
    const roof=solid(boat,'barge-canopy',loRoof[p],wood);
    solid(boat,'barge-shade',shadeFor(site.dye),cloth);
    const passage=solid(stage,'hinged-gangway',board,wood);
    const lights=[[2.59,2.167,1.778,.729,!!p],[5.985,2.167,1.778,.729,false],
      [5.985,2.167,-1.778,.729,!!p]];
    const glow=paperLights(boat,lights,wood,light,[],{moving:true,kit:kit.lamps});
    for(const [u,y,v] of lights){
      const [x,z]=site.fromLocal(u,v+dock.vesselZ);
      sources.push(new THREE.Vector3(x,y+dock.deck,z));
    }
    const detail=near=>{
      if(near===site.near)return;
      site.near=near;
      timber.geometry=near?boards:loBoards;
      shell.geometry=near?bottom:loHull;
      roof.geometry=near?roofs[p]:loRoof[p];
      timber.castShadow=shell.castShadow=roof.castShadow=near;
    };
    Object.assign(site,{boat,stage,passage,glow,detail});
    restGangway(site,passage);
  }
  fore.dispose();
  const life=harborLife(root,sites,wood,colliders);
  function update(time,night,cam,hero,hour){
    let visible=false;
    for(const {list,row,offload} of reaches){
      let distance=Infinity;
      for(const site of list){
        site.distance=cam?Math.hypot(site.ox-cam.x,site.oz-cam.z,(cam.y??0)*.56):0;
        distance=Math.min(distance,site.distance);
      }
      row.visible=distance<368;
      if(row.visible){
        visible=true;
        offload(time,night,distance);
      }
    }
    if(root.visible&&!visible)life.update(time,hour,null,hero,night);
    root.visible=visible;
    if(!visible)return;
    for(const site of sites){
      const d=site.distance;
      site.stage.visible=d<368;
      if(!site.stage.visible)continue;
      site.detail(d<(site.near?52:46));
      const {lift,pitch,roll}=site.motion=vesselMotion(site,time);
      site.boat.position.y=dock.deck+lift;
      site.boat.rotation.set(roll,0,pitch,'XYZ');
      restGangway(site,site.passage);
      site.glow(time,night,d);
    }
    life.update(time,hour,cam,hero,night);
  }
  const quay=sites[0];
  const [ax,az]=quay.fromLocal(dock.gangX,-2.033);
  const arrival={point:[ax,dock.rim+.05,az],yaw:Math.PI-quay.yaw};
  function nearName([x,,z]){
    if(!root.visible)return;
    for(const s of sites){
      const dx=x-s.ox,dz=z-s.oz;
      if(Math.abs(dx*s.c-dz*s.s)<12&&Math.abs(dx*s.s+dz*s.c-3.24)<8)
        return s.area+'水埠 · '+s.sign;
    }
  }
  return {root,sites,sources,life,stats:life.stats,arrival,nearName,update,surface:(x,z)=>landingProfile(sites,x,z)};
}
