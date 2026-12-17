import * as T from 'three/webgpu';
import {renderGroup,uniform} from 'three/tsl';
import {structureMaterial} from '../tsl/structure-node.js';
import {paintedSigns} from '../world/painted-plaque.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {distantDetails,skyline} from './distance-detail.js';
import {joinery} from '../world/landmark-joinery.js';
import {palaceTimber,palaceProfile} from './palace-timber.js';
import {palaceTerrace} from './palace-terrace.js';
import {palaceReliefs} from './palace-relief.js';
import {palaceFittings} from './palace-ornament.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';
import {arcadeTimber,palaceGalleries} from './palace-arcades.js';
import {towerTimber} from './palace-towers.js';
import {peonyBeds} from './peony-beds.js';
import {palaceRooms} from './palace-rooms.js';
import {scrollSilk} from './landscape-screen.js';
import {castCenser} from './palace-bronze.js';

function boards(group,halls,light){
  const named=halls.filter(h=>h.plan.board);
  const names=named.map(h=>h.plan.label);
  const faces=named.flatMap(({plan},i)=>plan.board.reverse?[[i,1],[i,-1]]:[[i,1]]);
  const pack=paintedSigns(names,faces.map(([i])=>i),1,1,light,'capital-hall');
  if(!pack)return;
  const mesh=new T.InstancedMesh(pack.geometry,pack.material,faces.length);
  mesh.name=pack.name;
  const matrix=new T.Matrix4();
  for(const [i,[name,side]] of faces.entries()){
    const {plan,entry}=named[name];
    const {width,height,localY,localZ}=plan.board;
    matrix.makeScale(width*side,height,side).setPosition(0,localY,side*localZ).premultiply(entry.matrix);
    mesh.setMatrixAt(i,matrix);
  }
  group.add(mesh);
}

export function palaceHalls(parent,light,colliders){
  const group=new T.Group(),night=uniform(0).setGroup(renderGroup);
  group.name='palace-halls';
  parent.add(group);
  const material=structureMaterial(night,true,true);
  light?.light(material,{shade:.387,spill:1.624});
  const sources=[],incense=[];
  const reliefs=palaceReliefs(light);
  const paint=scrollSilk(light);
  const room=palaceRooms(light,night,paint);
  const details=palaceFittings(group,material);
  const blooms=peonyBeds(group);
  const halls=[],galleries=[],landmarks=[],structures=[],mechanisms=[];
  function place(spec,component,name,span){
    const {x,z,baseY,yaw=0}=spec;
    const {geometry,site}=component;
    const entry=new T.Mesh(geometry,component.material??material);
    entry.name=name;
    entry.position.set(x,baseY,z);
    entry.rotation.y=yaw;
    entry.updateMatrix();
    entry.matrixAutoUpdate=false;
    entry.receiveShadow=true;
    group.add(entry);
    for(const b of site.blocks){
      const block=pushAlignedOrObbCollider(colliders,{
        ox:x,oz:z,baseY,yaw,lx:b.x,lz:b.z,ly0:b.y,w:b.w,h:b.h,d:b.d,tag:'palace-'+b.tag,
      });
      if(b.deck&&block)block.isBridgeDeck=true;
    }
    for(const [x,y,z,r] of site.lights){
      const pos=new T.Vector3(x,y,z).applyMatrix4(entry.matrix);
      sources.push([pos.x,pos.y,pos.z,Math.min(1.41,2.73*r),r<.37]);
    }
    if(light){
      const splashes=site.lights.map(([x,y,z,r])=>({channel:1,x,y,z,r:4.91+r*7.86,value:.843}));
      for(const b of site.blocks)if(b.tag==='post'){
        splashes.push({channel:0,x:b.x,z:b.z,r:.731+b.w,value:.854});
      }
      if(name==='palace-arcade'){
        splashes.push({channel:0,x:-spec.w*.5,z:0,x2:spec.w*.5,z2:0,r:.779*spec.d,value:.723});
      }
      light.add(entry.matrix,splashes);
    }
    structures.push({entry,span});
    return entry;
  }
  function censer(x,y,z,scale){
    incense.push({x,y:y+3.394*scale,z,scale});
    return landmark(x,y,z,0,2.42*scale,'palace-bronze-censer',()=>castCenser(scale));
  }
  function landmark(x,baseY,z,yaw,span,name,build){
    details.begin(x,baseY,z,yaw,span);
    const component=build(details);
    const entry=place({x,z,baseY,yaw},component,name,span);
    landmarks.push({entry,plan:component.plan??{}});
    const update=component.bind?.(entry,entry.material);
    if(update)mechanisms.push(update);
    return entry;
  }
  function tower(x,z,baseY,kind,yaw=0){
    return landmark(x,baseY,z,yaw,8.5,'palace-'+kind+'-tower',d=>towerTimber(kind,d));
  }
  function arcades(baseY){
    for(const spec of palaceGalleries(baseY)){
      const {x,z,w,d,yaw}=spec;
      const span=Math.hypot(w,d)*.5;
      details.begin(x,baseY,z,yaw,span);
      const component=arcadeTimber(spec,details);
      const entry=place(spec,component,'palace-arcade',span);
      registerWalkablePlatform(entry,{width:component.floorW,depth:component.floorD,
        topY:component.floor,baseY:-.381,exact:true});
      galleries.push({entry,spec});
    }
  }
  function add(spec){
    const plan=palaceProfile(spec);
    const {x,z,baseY,yaw=0}=spec;
    const span=Math.hypot(spec.width,spec.depth)*.5;
    details.begin(x,baseY,z,yaw,span);
    const component=palaceTimber(plan,details);
    const entry=place(spec,component,'palace-hall-'+(plan.label??halls.length),span);
    const court=palaceTerrace(spec,entry,details);

    if(!plan.levels&&plan.kind!=='garden'){
      skyline(component.geometry,429,()=>palaceTimber(plan,distantDetails,joinery(false)).geometry);
    }
    skyline(court.geometry,418,()=>palaceTerrace(spec,null,distantDetails).geometry);
    const terrace=new T.Mesh(court.geometry,material);
    terrace.name='palace-terrace';
    terrace.receiveShadow=true;
    entry.add(terrace);
    reliefs(terrace,court.paths);
    for(const b of court.site.blocks){
      pushAlignedOrObbCollider(colliders,{
        ox:x,oz:z,baseY,yaw,lx:b.x,lz:b.z,ly0:b.y,w:b.w,h:b.h,d:b.d,tag:'palace-'+b.tag,
      });
    }
    structures.at(-1).terrace=terrace;
    const inside=plan.room?room(landmark,plan,baseY,yaw):null;
    halls.push({entry,plan,span,terrace,inside,paths:court.paths});
    return plan;
  }
  function finish(){
    boards(group,halls.concat(landmarks),light);
    details.finish();
    blooms.finish();
  }
  function update(viewer,nf,hour=12){
    night.value=nf;
    if(!viewer)return;
    blooms.update(viewer);
    if(!details.viewDriven)details.update(viewer);
    for(const sync of mechanisms)sync(viewer,nf,hour);
    for(const {entry,span,terrace} of structures){
      const dx=entry.position.x-viewer.x,dz=entry.position.z-viewer.z;
      entry.castShadow=dx*dx+dz*dz<(span+132)**2;
      if(terrace)terrace.castShadow=entry.castShadow;
    }
  }
  return {add,peonies:blooms.plant,sources,incense,landmark,censer,tower,room,landmarks,arcades,galleries,details,finish,update,halls,group,night,paint};
}
