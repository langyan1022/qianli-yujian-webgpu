import * as THREE from 'three/webgpu';
import {SONG_MOUNTAIN_LIGHT_UNIFORMS} from '../tsl/terrain-foliage-node.js';
import {structureMaterial} from '../tsl/structure-node.js';
import {pushAlignedOrObbCollider} from '../song-metrics.js';
import {registerWalkablePlatform} from '../walkable-surfaces.js';

function contacts(group,p,part,u,y,v,colliders,prefix){
  for(const b of part.blocks)pushAlignedOrObbCollider(colliders,{
    ox:p.x,oz:p.z,yaw:p.yaw,lx:u+b.x,ly0:y+b.y,lz:v+b.z,w:b.w,h:b.h,d:b.d,tag:prefix+'-'+b.tag,
  });
  for(const b of part.floors){
    registerWalkablePlatform(group,{x:u+b.x,z:v+b.z,width:b.w+.001,depth:b.d+.001,
      topY:y+b.y,baseY:y+b.y-.261,exact:true});
  }
}

function lights(mesh,part,lighting){
  if(!lighting)return;
  const sources=[];
  for(const [x,y,z] of part.lights){
    lighting.lamps.push(new THREE.Vector3(x,y,z).applyMatrix4(mesh.matrixWorld));
    sources.push({channel:1,x,y,z,r:4.45,value:.85});
  }
  for(const {x,z,w,d,tag} of part.blocks){
    if(tag==='table'||tag==='post'||tag==='lamp'||tag==='rail'){
      sources.push({channel:0,x:x-w*.412,z:z-d*.412,x2:x+w*.412,z2:z+d*.412,r:.442,value:.68});
    }
  }
  lighting.add(mesh.matrixWorld,sources);
}

// Place the near and distant meshes in the same frame. Walkable faces,
// light sources and individual solid parts belong to the survey, so a
// change of detail or a long jump does not recreate their contacts.
export function timberSites(name,sites,colliders,lighting,build,materials){
  const dusk=SONG_MOUNTAIN_LIGHT_UNIFORMS.uNightFactor;
  const wood=materials?.wood??structureMaterial(dusk,true,false,false,{planks:true});
  if(!materials)lighting?.light(wood,{shade:.55,spill:1.38});
  const far=materials?.far??structureMaterial(dusk,false);
  const cache=new Map(),root=new THREE.Group();
  root.name=name;
  const rows=sites.map(p=>{
    const group=new THREE.Group();
    const {prefix,label,draw}=build(p);
    group.name=label;
    group.position.set(p.x,0,p.z);
    group.rotation.y=p.yaw;
    group.visible=false;
    root.add(group);
    const parts=[];
    function place(key,build,u=0,y=0,v=0){
      let detail=cache.get(key);
      if(!detail){
        detail={near:build(true),far:build(false).geometry};
        cache.set(key,detail);
      }
      const mesh=new THREE.Mesh(detail.far,far);
      mesh.position.set(u,y,v);
      mesh.name=prefix+'-'+key;
      group.add(mesh);
      mesh.updateWorldMatrix(true,false);
      mesh.receiveShadow=true;
      contacts(group,p,detail.near,u,y,v,colliders,prefix);
      lights(mesh,detail.near,lighting);
      parts.push({mesh,detail});
    }
    draw(p,group,place);
    return {group,p,parts,near:false};
  });
  function update(view){
    for(const row of rows){
      const {p,group,parts}=row;
      const d=(p.x-view.x)**2+(p.z-view.z)**2;
      group.visible=d<684**2;
      const near=d<(row.near?127:108)**2;
      if(row.near===near)continue;
      row.near=near;
      for(const {mesh,detail} of parts){
        mesh.geometry=near?detail.near.geometry:detail.far;
        mesh.material=near?wood:far;
        mesh.castShadow=near;
      }
    }
  }
  return {root,sites,wood,far,update};
}
