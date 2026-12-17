import * as THREE from 'three/webgpu';
import { uploadInstances } from './instance-upload.js';
import { riverBamboo } from './world/river-bamboo.js';
import { createVillagePlantWindTSLMaterial } from './tsl/terrain-foliage-node.js';
import { createVillagerClothTSLMaterial } from './tsl/crowd-fauna-node.js';
import { createChimneySmokeSprite } from './tsl/vfx-world-node.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {createVillagerGeometries} from './song-creatures.js';
import {
  loadRealSongHumanPack,
  createSongHumanPBRMaterial,
  createInstancedMorphDriver,
  walkingCrowd,
  createHumanNearSkinnedLODPool,
  yieldMacro,
} from './instanced-morph-pipeline.js';
import { computeCitizenParametricDNA } from './song-character-parametric.js';
import { precompileObjectAsync } from './tsl/webgpu-core.js';
import { sampleWalkableArchitectureY } from './walkable-surfaces.js';
import { createGroundShade } from './ground-shade.js';
import { createVillageTalk } from './village-talk.js';
import { homeErrands, walkVillagePath } from './world/home-errands.js';
import { followFieldBanks } from './world/paddy-paths.js';
import { paddyRounds, waitOnBank } from './world/rice-work.js';
import { stiltResidents, wayfarers } from './world/stilt-residents.js';
import { createMillers } from './world/yard-mill.js';
import { actorContact } from './world/actor-contact.js';
import { insideCollider } from './simulation.js';
import { yardChores } from './world/yard-chores.js';
import { reedBrooms, holdBroom } from './world/yard-broom.js';
import { roadsideTea, teaStalls } from './world/tea-yard.js';

const TAU=Math.PI*2;
const tint=(geometry,color)=>{
  const value=new THREE.Color(color),colors=new Float32Array(geometry.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)colors.set([value.r,value.g,value.b],i);
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));return geometry;
};
function joined(parts){const geometry=mergeGeometries(parts);parts.forEach(part=>part.dispose());return geometry;}
function ellipsoid(scale,position,color){const geometry=new THREE.SphereGeometry(1,10,7);geometry.scale(...scale);geometry.translate(...position);return color?tint(geometry,color):geometry;}
function cylinder(top,bottom,length,position=[0,0,0],color){const geometry=new THREE.CylinderGeometry(top,bottom,length,10);geometry.translate(...position);return color?tint(geometry,color):geometry;}
function instances(root,name,geometry,material,count){const mesh=new THREE.InstancedMesh(geometry,material,count);mesh.name=name;mesh.frustumCulled=false;root.add(mesh);return mesh;}

function vegetationGeometry(reed=false){
  const positions=[],colors=[],indices=[];
  for(let blade=0;blade<(reed?4:5);blade++){
    const angle=blade*2.399963,dx=Math.cos(angle),dz=Math.sin(angle),height=(reed?1.3:.46)*(1+(blade%3)*.18),start=positions.length/3;
    for(let row=0;row<=3;row++){
      const t=row/3,width=(reed?.035:.045)*(1-t)+.002,bend=t*t*(reed?.23:.15),color=new THREE.Color(reed?0x879563:0x668450).lerp(new THREE.Color(0xa6ad6e),t*.4);
      for(const side of [-1,1]){positions.push(dx*bend-dz*width*side,t*height,dz*bend+dx*width*side);colors.push(color.r,color.g,color.b);}
      if(row<3){const a=start+row*2;indices.push(a,a+2,a+1,a+1,a+2,a+3);}
    }
    if(reed){
      const geometry=new THREE.CylinderGeometry(.027,.043,.28,5);geometry.translate(dx*.23,height-.05,dz*.23);
      const p=geometry.attributes.position,index=geometry.index,offset=positions.length/3;
      for(let i=0;i<p.count;i++){positions.push(p.getX(i),p.getY(i),p.getZ(i));colors.push(.4,.34,.18);}
      for(let i=0;i<index.count;i++)indices.push(offset+index.getX(i));geometry.dispose();
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
function flowersGeometry(){
  const positions=[],colors=[],indices=[];
  for(let flower=0;flower<3;flower++){
    const angle=flower*2.4,cx=Math.cos(angle)*.12,cz=Math.sin(angle)*.12,height=.28+flower*.045;
    let start=positions.length/3;positions.push(cx-.012,0,cz,cx+.012,0,cz,cx-.012,height,cz,cx+.012,height,cz);for(let i=0;i<4;i++)colors.push(.25,.39,.16);indices.push(start,start+2,start+1,start+1,start+2,start+3);
    for(let petal=0;petal<5;petal++){
      const a=petal/5*TAU,start=positions.length/3;
      positions.push(cx,height,cz,cx+Math.cos(a-.35)*.075,height+.018,cz+Math.sin(a-.35)*.075,cx+Math.cos(a+.35)*.075,height+.018,cz+Math.sin(a+.35)*.075);
      for(let i=0;i<3;i++)colors.push(.85,.82,.55);indices.push(start,start+1,start+2);
    }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
function forestCrownGeometry(){
  // 松冠的下层叶片向下垂，顶部的针扇向斜上方生长，远处保留侧面轮廓。
  const positions=[],colors=[],indices=[];
  const hubs=[
    [-.32,.62,.06,.24,0x1e4331,0x55875d],
    [.32,.74,-.07,.25,0x224a36,0x5e9164],
    [-.18,.88,.18,.22,0x1d402f,0x4f8058],
    [.22,.97,.18,.21,0x26503a,0x66996a],
    [-.22,1.06,-.17,.19,0x1b4031,0x528c61],
    [.01,1.16,-.01,.26,0x29553e,0x6ea271],
  ];
  const subOffsets=[
    [0,.012,0,1.00],
    [-.44,-.008,.22,.82],
    [.45,-.006,.18,.80],
    [.02,.018,-.38,.78],
  ];
  const cBase=new THREE.Color(),cMid=new THREE.Color(),cTip=new THREE.Color();
  hubs.forEach(([hx,hy,hz,spread,darkHex,brightHex],hIdx)=>{
    cBase.setHex(darkHex);
    cTip.setHex(brightHex);
    cMid.copy(cBase).lerp(cTip,.56);
    subOffsets.forEach(([ox,oy,oz,sc],sIdx)=>{
      const cx=hx+ox*spread,cy=hy+oy*2.2,cz=hz+oz*spread;
      const rFan=spread*.89*sc;
      const fans=7;
      for(let f=0;f<fans;f++){
        const a=(f/fans)*TAU+hIdx*.91+sIdx*1.37+(f%2)*.08;
        const pitch=(sIdx===0?.42:-.21)+(f%3)*.185;
        const ca=Math.cos(a),sa=Math.sin(a);
        const cp=Math.cos(pitch),sp=Math.sin(pitch);
        const dx=ca*cp,dy=sp,dz=sa*cp;
        const px=-sa,pz=ca;
        const len=rFan*(.84+((f*5+sIdx)%3)*.12);
        const hw=len*.41;
        const start=positions.length/3;
        positions.push(
          cx,cy-.006,cz,
          cx+dx*len*.54-px*hw,cy+dy*len*.52+.008,cz+dz*len*.54-pz*hw,
          cx+dx*len-px*hw*.34,cy+dy*len-.004,cz+dz*len-pz*hw*.34,
          cx+dx*len*1.06,cy+dy*len+.005,cz+dz*len*1.06,
          cx+dx*len*.54+px*hw,cy+dy*len*.52+.008,cz+dz*len*.54+pz*hw,
        );
        colors.push(
          cBase.r,cBase.g,cBase.b,
          cMid.r,cMid.g,cMid.b,
          cTip.r,cTip.g,cTip.b,
          cTip.r,cTip.g,cTip.b,
          cMid.r,cMid.g,cMid.b,
        );
        indices.push(start,start+1,start+2,start,start+2,start+3,start,start+3,start+4);
      }
    });
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const nrm=geometry.attributes.normal,v=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  for(let i=0;i<nrm.count;i++){
    v.fromBufferAttribute(nrm,i);
    if(v.y<0)v.negate();
    v.lerp(up,.46).normalize();
    nrm.setXYZ(i,v.x,v.y,v.z);
  }
  return geometry;
}

// Uneven leaf whorls form a low evergreen understory at the base of a pine.
function copseGeometry(){
  const positions=[], colors=[], indices=[];
  const dark=new THREE.Color(0x183628),mid=new THREE.Color(0x41633c),sun=new THREE.Color(0x879653);
  for(let ring=0;ring<4;ring++){
    const theta=ring*2.39996, distance=ring===0?0:.32;
    const ox=Math.cos(theta)*distance, oz=Math.sin(theta)*distance;
    const y=[1,.68,.59,.78][ring],size=[.53,.44,.42,.33][ring];
    const start=positions.length/3;
    positions.push(ox,y,oz, ox*.55,-.15,oz*.55);
    colors.push(sun.r,sun.g,sun.b,dark.r,dark.g,dark.b);
    for(let j=0;j<10;j++){
      const a=theta+j*TAU/10,r=size*(j%2?1:.71);
      positions.push(ox+Math.sin(a)*r,y*(j%2?.43:.67),oz+Math.cos(a)*r);
      const c=j%2?dark:mid;
      colors.push(c.r,c.g,c.b);
      const v=start+2+j,w=start+2+(j+1)%10;
      indices.push(start,v,w,start+1,w,v);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function forestTrunkGeometry(){
  const trunk=new THREE.CylinderGeometry(.016,.052,1.22,7,10).translate(0,.57,0),position=trunk.attributes.position;
  for(let i=0;i<position.count;i++){const y=position.getY(i);position.setX(i,position.getX(i)+Math.sin(y*4.4)*.055+y*y*.018);position.setZ(i,position.getZ(i)+Math.sin(y*5.8)*.030);}
  trunk.computeVertexNormals();const parts=[trunk];
  const limbs=[
    [[.02,.44,0],[-.34,.60,.06],.022,.009],
    [[-.18,.53,.03],[-.44,.60,.15],.012,.006],
    [[.01,.58,.01],[.33,.72,-.07],.021,.009],
    [[.18,.66,-.03],[.42,.72,.04],.012,.006],
    [[.01,.74,.02],[-.18,.84,.22],.018,.008],
    [[-.10,.80,.13],[-.28,.84,.14],.010,.005],
    [[.02,.86,.01],[.22,.94,.18],.017,.008],
    [[.13,.91,.10],[.30,.94,.08],.010,.005],
    [[.01,.95,-.01],[-.22,1.03,-.17],.016,.007],
    [[-.12,.99,-.10],[-.12,1.03,-.28],.010,.005],
    [[.02,1.03,-.01],[.14,1.10,-.14],.014,.006],
  ];
  for(const [a,b,rBottom,rTop]of limbs){
    const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),direction=end.clone().sub(start),branch=new THREE.CylinderGeometry(rTop,rBottom,direction.length(),6);
    branch.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize()));branch.translate(...start.add(end).multiplyScalar(.5).toArray());parts.push(branch);
  }
  return joined(parts);
}
function windMaterial(){
  return createVillagePlantWindTSLMaterial();
}

export function createVillageLife(parent,{groundAt,surfaceYAt=null,buildings,roads,surfaces,colliders,hero=null,passing=null,gateRoutes=[],stableRoutes=[],teaPlots=[],villageLighting=null,clearing=null}){
  const root=new THREE.Group();root.name='living-villages-and-meadows';parent.add(root);
  const sampleSurface=(x,z)=>{
    const base=surfaceYAt?surfaceYAt(x,z):groundAt(x,z);
    const arch=sampleWalkableArchitectureY(x,z);
    return Math.max(base,arch??-16);
  };
  const windTime={value:0};let elapsed=0,seed=414971;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const GRID=32,cellKey=(cx,cz)=>cx*65536+cz;
  const insertGrid=(grid,item,minX,maxX,minZ,maxZ)=>{
    const x0=Math.floor(minX/GRID),x1=Math.floor(maxX/GRID),z0=Math.floor(minZ/GRID),z1=Math.floor(maxZ/GRID);
    for(let cx=x0;cx<=x1;cx++)for(let cz=z0;cz<=z1;cz++){
      const k=cellKey(cx,cz);let bucket=grid.get(k);
      if(!bucket){bucket=[];grid.set(k,bucket);}
      bucket.push(item);
    }
  };
  const buildingGrid=new Map();
  const bounds=buildings.map(building=>{
    const pts=building.courtyardFootprint?.length?[...building.footprint,...building.courtyardFootprint]:building.footprint;
    const b={minX:Math.min(...pts.map(p=>p[0])),maxX:Math.max(...pts.map(p=>p[0])),minZ:Math.min(...pts.map(p=>p[1])),maxZ:Math.max(...pts.map(p=>p[1]))};
    insertGrid(buildingGrid,b,b.minX-2.5,b.maxX+2.5,b.minZ-2.5,b.maxZ+2.5);
    return b;
  });
  const buildingAt=(x,z,margin=.35)=>{
    if(groundAt.collisionGuard?.pointInObstacle(x,z,margin,'walker'))return true;
    const list=margin<=2.5?buildingGrid.get(cellKey(Math.floor(x/GRID),Math.floor(z/GRID))):bounds;
    return list?list.some(b=>x>b.minX-margin&&x<b.maxX+margin&&z>b.minZ-margin&&z<b.maxZ+margin):false;
  };
  const roadGrid=new Map();
  const roadBounds=roads.map(road=>{
    const pad=(road.width??2.4)*0.5+1.6;
    const rb={...road,pad,minX:Math.min(...road.samples.map(p=>p[0]))-pad,maxX:Math.max(...road.samples.map(p=>p[0]))+pad,minZ:Math.min(...road.samples.map(p=>p[2]))-pad,maxZ:Math.max(...road.samples.map(p=>p[2]))+pad};
    insertGrid(roadGrid,rb,rb.minX,rb.maxX,rb.minZ,rb.maxZ);
    return rb;
  });
  const distToRoadSq=(road,x,z)=>{
    let best=Infinity;
    const pts=road.samples;
    for(let i=1;i<pts.length;i++){
      const ax=pts[i-1][0],az=pts[i-1][2],bx=pts[i][0],bz=pts[i][2];
      const vx=bx-ax,vz=bz-az,lenSq=vx*vx+vz*vz||1e-6;
      const t=Math.max(0,Math.min(1,((x-ax)*vx+(z-az)*vz)/lenSq));
      const dx=x-(ax+vx*t),dz=z-(az+vz*t);
      const dSq=dx*dx+dz*dz;
      if(dSq<best)best=dSq;
    }
    if(pts.length===1){const dx=pts[0][0]-x,dz=pts[0][2]-z;best=dx*dx+dz*dz;}
    return best;
  };
  const onRoad=(x,z)=>{
    const list=roadGrid.get(cellKey(Math.floor(x/GRID),Math.floor(z/GRID)));
    return list?list.some(road=>x>road.minX&&x<road.maxX&&z>road.minZ&&z<road.maxZ&&distToRoadSq(road,x,z)<road.pad*road.pad):false;
  };
  const boxColliderGrid=new Map(), propGrid=new Map();
  for(const c of colliders){
    if(c.type==='box')insertGrid(boxColliderGrid,c,c.min[0]-.33,c.max[0]+.33,c.min[2]-.33,c.max[2]+.33);
    if(c.type==='obb') {
      const dx=Math.abs(c.hx*c.cos)+Math.abs(c.hz*c.sin)+.49;
      const dz=Math.abs(c.hx*c.sin)+Math.abs(c.hz*c.cos)+.49;
      insertGrid(propGrid,c,c.cx-dx,c.cx+dx,c.cz-dz,c.cz+dz);
    }
  }
  const earth=new THREE.Color(0x9b916e),groundColor=new THREE.Color();
  const emptyCell=[];
  for(const surface of surfaces.filter(item=>!item.components)){
    const overlaps=b=>b.maxX>surface.min[0]&&b.minX<surface.max[0]&&b.maxZ>surface.min[2]&&b.minZ<surface.max[2];
    const homes=new Set(bounds.filter(overlaps)),lanes=new Set(roadBounds.filter(overlaps));
    if(!homes.size&&!lanes.size)continue;
    const positions=surface.mesh.geometry.attributes.position,colors=surface.mesh.geometry.attributes.color;
    for(let index=0;index<positions.count;index++){
      if(positions.getY(index)<.4)continue;
      const x=positions.getX(index),z=positions.getZ(index);let wear=0;
      const cell=cellKey(Math.floor(x/GRID),Math.floor(z/GRID));
      for(const home of buildingGrid.get(cell)??emptyCell){
        if(!homes.has(home))continue;
        const dx=Math.max(home.minX-x,x-home.maxX,0),dz=Math.max(home.minZ-z,z-home.maxZ,0);
        const d2=dx*dx+dz*dz;
        if(d2<6.25)wear=Math.max(wear,(1-THREE.MathUtils.smoothstep(Math.sqrt(d2),.2,2.5))*.38);
      }
      for(const lane of roadGrid.get(cell)??emptyCell){
        if(!lanes.has(lane)||x<lane.minX||x>lane.maxX||z<lane.minZ||z>lane.maxZ)continue;
        const distance=Math.sqrt(distToRoadSq(lane,x,z));
        if(distance<lane.pad+.8)wear=Math.max(wear,(1-THREE.MathUtils.smoothstep(distance,lane.pad*.45,lane.pad+.8))*.42);
      }
      if(wear>0){groundColor.fromBufferAttribute(colors,index).lerp(earth,wear);colors.setXYZ(index,groundColor.r,groundColor.g,groundColor.b);}
    }
    colors.needsUpdate=true;
  }
  function gardenGround(x,z){
    if(x>46&&x<310&&z>746&&z<1000)return null;
    if(groundAt.isInPaddy?.(x,z,1.5)||groundAt.isInPavedZone?.(x,z,1.0))return null;
    const y=groundAt(x,z);
    if(y<.42||buildingAt(x,z,1)||onRoad(x,z))return null;
    const boxes=boxColliderGrid.get(cellKey(Math.floor(x/GRID),Math.floor(z/GRID)));
    if(boxes&&boxes.some(c=>c.max[1]>y+.15&&c.min[1]<y+1&&x>c.min[0]-.2&&x<c.max[0]+.2&&z>c.min[2]-.2&&z<c.max[2]+.2))return null;
    return y;
  }
  const grass=[],reeds=[],flowers=[];
  for(const surface of surfaces.filter(item=>!item.components)){
    for(let cluster=0;cluster<24;cluster++){
      const angle=random()*TAU,radius=.2+Math.sqrt(random())*.65,cx=surface.x+Math.cos(angle)*surface.rx*radius,cz=surface.z+Math.sin(angle)*surface.rz*radius;
      for(let tuft=0;tuft<9;tuft++){
        const a=random()*TAU,r=Math.sqrt(random())*(2.2+random()*2.4),x=cx+Math.cos(a)*r,z=cz+Math.sin(a)*r,y=gardenGround(x,z);
        if(y===null)continue;grass.push({x,y,z,scale:.75+random()*.8,angle:random()*TAU});
        if(tuft===0&&cluster%3===0)flowers.push({x,y,z,scale:1+random()*.6,angle:a});
      }
    }
    for(let attempt=0;attempt<90;attempt++){
      const angle=random()*TAU,radius=.83+random()*.15,x=surface.x+Math.cos(angle)*surface.rx*radius,z=surface.z+Math.sin(angle)*surface.rz*radius,y=gardenGround(x,z);
      if(y!==null&&y<1.15)reeds.push({x,y,z,scale:.75+random()*.45,angle});
    }
  }
  const plantMaterial=windMaterial(windTime),transform=new THREE.Object3D();
  function plant(name,geometry,placements,material=plantMaterial){
    const group=new THREE.Group();group.name=name;root.add(group);const sectors=new Map();
    for(const point of placements){const key=`${Math.floor(point.x/560)},${Math.floor(point.z/560)}`;if(!sectors.has(key))sectors.set(key,[]);sectors.get(key).push(point);}
    for(const [key,points]of sectors){
      const mesh=instances(group,`${name}-${key}`,geometry,material,points.length);
      points.forEach((point,index)=>{transform.position.set(point.x,point.y-.02,point.z);transform.rotation.set(0,point.angle,0);transform.scale.setScalar(point.scale);transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix);});
      mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.boundingSphere.radius+=3;mesh.frustumCulled=true;
    }
    return group;
  }

  const forest=[],bamboo=[];
  for(const surface of surfaces.filter(item=>item.components)){
    const lowerComponents=[surface.components[2],surface.components[3],surface.components[5]];
    let accepted=0;
    for(let attempt=0;attempt<220&&accepted<24;attempt++){
      const component=lowerComponents[attempt%lowerComponents.length],angle=random()*TAU,radius=.25+random()*.7;
      const x=surface.x+(component.x+Math.cos(angle)*component.sx*radius)*surface.rx,z=surface.z+(component.z+Math.sin(angle)*component.sz*radius)*surface.rz,y=gardenGround(x,z);
      if(y===null||y<5||y>surface.max[1]*.83)continue;
      const local=[groundAt(x-2,z),groundAt(x+2,z),groundAt(x,z-2),groundAt(x,z+2)];
      if(Math.min(...local)<2||Math.max(...local)-Math.min(...local)>4)continue;
      if(forest.some(tree=>(tree.x-x)**2+(tree.z-z)**2<25))continue;
      const tree={x,y,z,scale:6+random()*4.4,angle:random()*TAU};forest.push(tree);accepted++;
      for(let tuft=0;tuft<4;tuft++){
        const a=random()*TAU,r=1+random()*3,gx=x+Math.cos(a)*r,gz=z+Math.sin(a)*r,gy=gardenGround(gx,gz);
        if(gy!==null)grass.push({x:gx,y:gy,z:gz,scale:.9+random()*.5,angle:a});
      }
      if(accepted%6===0&&y<150)for(let cane=0;cane<6;cane++){
        const a=cane*2.4,r=.3+random(),bx=x+Math.cos(a)*r+2.4,bz=z+Math.sin(a)*r,by=gardenGround(bx,bz);
        if(by!==null&&Math.abs(by-y)<1.5)bamboo.push({x:bx,y:by,z:bz,scale:2.8+random()*1.7,angle:random()*TAU});
      }
    }
  }
  // Filter *after* scattering so clearing a river doesn't reseed other
  // villages or alter the appearance and timing of their inhabitants.
  if(clearing)for(const list of [forest,bamboo,grass,flowers,reeds]){
    for(let i=list.length-1;i>=0;i--)if(clearing(list[i].x,list[i].z))list.splice(i,1);
  }
  const vegetation={grass:plant('windy-meadow-grasses',vegetationGeometry(),grass),reeds:plant('shore-reed-clusters',vegetationGeometry(true),reeds),flowers:plant('meadow-wildflowers',flowersGeometry(),flowers)};
  vegetation.forest=plant('mountain-pine-crowns',forestCrownGeometry(),forest);
  const copse=[];
  // Use the placement index so adding understory never shifts actor seeds.
  for(let i=0;i<forest.length;i++){
    const tree=forest[i];
    for(let j=0;j<3;j++){
      const a=tree.angle+2.4*j, r=1.65+(i*7+j*3)%13*.37;
      const x=tree.x+Math.sin(a)*r,z=tree.z+Math.cos(a)*r;
      const y=gardenGround(x,z);
      if(y===null || clearing?.(x,z) || y<3 || Math.abs(y-tree.y)>.72*r || groundAt.isInPavedZone?.(x,z,2.4)) continue;
      copse.push({x,y,z,angle:a,scale:tree.scale*(.15+.016*((i+7*j)%9))});
    }
  }
  vegetation.copse=plant('mountain-pine-copse',copseGeometry(),copse);
  const trunkMaterial=new THREE.MeshStandardMaterial({color:0x4b3a2b,roughness:.92});
  vegetation.trunks=plant('mountain-pine-trunks',forestTrunkGeometry(),forest,trunkMaterial);
  vegetation.bamboo=plant('mountain-bamboo-groves',riverBamboo(true),bamboo);

  const segmentBlocked=(x0,z0,x1,z1)=>{
    if(groundAt.collisionGuard?.segmentHitsObstacle(x0,z0,x1,z1,.45,'walker'))return true;
    const dist=Math.hypot(x1-x0,z1-z0),steps=Math.max(1,Math.ceil(dist/1.4));
    for(let s=1;s<=steps;s++){
      const t=s/steps,mx=THREE.MathUtils.lerp(x0,x1,t),mz=THREE.MathUtils.lerp(z0,z1,t);
      if(buildingAt(mx,mz,.42))return true;
    }
    return false;
  };
  const roadPaths=[];
  for(const road of roads){
    let chain=[];
    const finish=()=>{
      if(chain.length<2){chain=[];return;}
      const distances=[0];for(let i=1;i<chain.length;i++)distances.push(distances.at(-1)+Math.hypot(chain[i][0]-chain[i-1][0],chain[i][2]-chain[i-1][2]));
      if(distances.at(-1)>10)roadPaths.push({points:chain,distances,length:distances.at(-1),heightAt:road.heightAt});chain=[];
    };
    const sampleH=road.heightAt??groundAt;
    for(const point of road.samples){
      const py=sampleH(point[0],point[2]);
      if(py>.45&&!buildingAt(point[0],point[2],.45)){
        if(chain.length>0){
          const prev=chain.at(-1);
          if(segmentBlocked(prev[0],prev[2],point[0],point[2])){
            finish();
            chain.push(point);
            continue;
          }
          const segD=Math.hypot(point[0]-prev[0],point[2]-prev[2]);
          if(segD>3.5){
            const sub=Math.ceil(segD/3.0);
            for(let s=1;s<sub;s++){
              const t=s/sub,mx=THREE.MathUtils.lerp(prev[0],point[0],t),mz=THREE.MathUtils.lerp(prev[2],point[2],t);
              const my=road.heightAt?Math.max(sampleH(mx,mz)+.04,THREE.MathUtils.lerp(prev[1],point[1],t)):sampleH(mx,mz)+.03;
              chain.push([mx,my,mz]);
            }
          }
        }
        chain.push(point);
      }else finish();
    }
    finish();
  }
  const paths=followFieldBanks(roadPaths,groundAt);
  if(paths.length===0)throw new Error('Villagers require connected dry roads.');
  // Actor transforms feed instanced meshes. Empty anchors need no scene traversal.
  const villagers=[];
  for(let index=0;index<paths.length;index++){
    const path=paths[index];
    const countOnPath=Math.max(index<8?2:1,Math.min(5,Math.round(path.length/38)));
    for(let companion=0;companion<countOnPath;companion++){
      const actor=new THREE.Group();actor.name='walking-villager';actor.userData={path,speed:.44+random()*.16,phase:random(),carrying:(index+companion)%3===0,working:false,heading:0};villagers.push(actor);
    }
  }
  const workers=[];
  let teaVisit=null;
  function sorter(x,y,z,heading,table,phase){
    const actor=new THREE.Group();
    actor.name='courtyard-basket-worker';
    actor.position.set(x,y,z);
    actor.userData={working:true,carrying:false,phase,heading,table};
    villagers.push(actor);
    workers.push(actor);
    return actor;
  }
  for(const {worker,heading,visit,table} of teaPlots){
    const [x,y,z]=worker;
    const actor=sorter(x,Math.max(sampleSurface(x,z),y),z,heading,table,Math.abs(Math.sin(x+z)));
    if(visit)teaVisit={...visit,actor};
  }
  const teaOptions={groundAt,sampleSurface,onRoad,buildingAt,clearProps,colliders};
  for(let i=0;i<buildings.length;i+=3){
    const stall=roadsideTea(buildings[i],teaOptions);
    if(!stall)continue;
    const {x,y,z,heading,table,ob}=stall;
    if(ob){
      const [tx,,tz]=table;
      insertGrid(ob.type==='obb'?propGrid:boxColliderGrid,ob,tx-1.13,tx+1.13,tz-1.13,tz+1.13);
    }
    sorter(x,y,z,heading,table,random());
  }
  function clearProps(x,y,z) {
    const nearby=propGrid.get(cellKey(Math.floor(x/GRID),Math.floor(z/GRID)));
    if(nearby?.some(p=>insideCollider([x,y+.845,z],p,.312)))return false;
    const boxes=boxColliderGrid.get(cellKey(Math.floor(x/GRID),Math.floor(z/GRID)));
    return !boxes?.some(c=>c.max[1]>y+.25 && c.min[1]<y+1.6
      && x>c.min[0]-.32 && x<c.max[0]+.32 && z>c.min[2]-.32 && z<c.max[2]+.32);
  }
  const housekeepers=[];
  for (const path of yardChores(buildings,groundAt,clearProps)) {
    const actor=new THREE.Group();
    actor.name=path.purpose;
    actor.userData={working:true,carrying:false,chore:path.purpose,path,phase:path.phase,speed:path.speed,heading:path.turn};
    walkVillagePath(actor,0,0,sampleSurface);
    villagers.push(actor);
    workers.push(actor);
    housekeepers.push(actor);
  }
  const errands=homeErrands(buildings,{
    groundAt, surfaceAt:sampleSurface, occupied:workers,
    nearbyRoads(x,z) {
      const nearby=new Set(), cx=Math.floor(x/GRID),cz=Math.floor(z/GRID);
      for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
        const cell=roadGrid.get(cellKey(cx+i,cz+j));
        if (cell) for (const road of cell) nearby.add(road);
      }
      return nearby;
    },
    clear(x,y,z) {
      return !buildingAt(x,z,.36) && clearProps(x,y,z);
    },
  });
  const neighbours=[];
  for(const path of errands){
    const actor=new THREE.Group();
    actor.name='household-errand';
    actor.userData={path,speed:path.speed,phase:path.phase,carrying:path.carrying,
      working:false,heading:0,errand:path.purpose};
    villagers.push(actor);
    neighbours.push(actor);
  }
  function resident(path){
    const actor=new THREE.Group();
    actor.name=path.purpose;
    actor.userData={working:true,carrying:false,chore:path.purpose,path,phase:path.phase,
      speed:path.speed,heading:path.turn,seat:path.seat};
    walkVillagePath(actor,0,0,sampleSurface);
    villagers.push(actor);
    return actor;
  }
  const hosts=stiltResidents(buildings,groundAt).map(resident);
  const grooms=stableRoutes.map(resident);
  const mills=createMillers(root,buildings,
    parent.getObjectByName('village-craft-yard-mill')?.material,sampleSurface,clearProps);
  villagers.push(...mills.millers);
  const travellers=wayfarers(groundAt.villagePavilions).map(resident);
  const gateWalkers=gateRoutes.map(path=>{
    const actor=new THREE.Group();
    actor.name='jinxi-gate-walker';
    actor.userData={path,speed:path.speed,phase:path.phase,carrying:path.carrying,
      working:false,heading:0,errand:path.purpose};
    walkVillagePath(actor,0,0,sampleSurface);
    villagers.push(actor);
    return actor;
  });
  const fieldWorkers=paddyRounds(groundAt,sampleSurface).map(path=>{
    const actor=resident(path);
    actor.userData.field=true;
    return actor;
  });
  const scheduled=[...housekeepers,...neighbours,...hosts,...grooms,...mills.millers,...travellers,...gateWalkers,...fieldWorkers];
  const conversation=createVillageTalk(villagers);
  const villagerParts=createVillagerGeometries();
  const clothMaterial=createVillagerClothTSLMaterial();
  const detailMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,side:THREE.DoubleSide});
  const skinMaterial=new THREE.MeshStandardMaterial({color:0xcfa984,vertexColors:true,roughness:.84,side:THREE.DoubleSide});
  const multiToneMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.91,side:THREE.DoubleSide});
  const strawMaterial=new THREE.MeshStandardMaterial({color:0xc2ab72,vertexColors:true,roughness:.93,side:THREE.DoubleSide});
  const poleMaterial=new THREE.MeshStandardMaterial({color:0x8c7345,vertexColors:true,roughness:.88});
  const body=instances(root,'villager-robes',villagerParts.robe,clothMaterial,villagers.length);
  const head=instances(root,'villager-heads',villagerParts.head,detailMaterial,villagers.length);
  const hats=instances(root,'villager-straw-hats',villagerParts.strawHat,strawMaterial,villagers.length);
  const sleeves=instances(root,'villager-sleeves',villagerParts.sleeve,clothMaterial,villagers.length*2);
  const hands=instances(root,'villager-hands',villagerParts.hand,skinMaterial,villagers.length*2);
  const feet=instances(root,'villager-walking-feet',villagerParts.foot,multiToneMaterial,villagers.length*2);
  const baskets=instances(root,'villager-carrying-baskets',villagerParts.basket,multiToneMaterial,villagers.length*2);
  const poles=instances(root,'villager-shoulder-poles',villagerParts.pole,poleMaterial,villagers.length);
  if(typeof window!=='undefined')teaStalls(parent,workers,villageLighting);
  const brooms=typeof window!=='undefined' && housekeepers.length ? reedBrooms(housekeepers.length) : null;
  if(brooms)root.add(brooms);
  const contact = typeof window !== 'undefined' ? createGroundShade(root,202,'village-contact',{opacity:.74,walker:true,boots:true}) : null;
  const actorMeshes=[body,head,hats,sleeves,hands,feet,baskets,poles],palette=[0x4c6e69,0x897859,0x455f6b,0x6e806d,0x8e866d,0x5c6f58,0x7a6955];
  villagers.forEach((actor,index)=>{const color=new THREE.Color(palette[index%palette.length]);body.setColorAt(index,color);sleeves.setColorAt(index*2,color);sleeves.setColorAt(index*2+1,color);});
  const bodyBaseCol=body.instanceColor?new Float32Array(body.instanceColor.array):null;
  const sleevesBaseCol=sleeves.instanceColor?new Float32Array(sleeves.instanceColor.array):null;
  let actorsCompacted=false;
  actorMeshes.forEach(mesh=>mesh.instanceMatrix.setUsage(THREE.StreamDrawUsage));

  // 浏览器端将乡村行走村民与庭院劳作村妇全量升级为 Blender 5.2 全精雕骨骼北宋乡野人物（12 套原型 + 发丝胡须/体型微雕 + 近景真骨骼 LOD！）
  const VILLAGE_ARCHETYPES=[
    {id:'song-commoner',role:'townsfolk',ts:0.84},
    {id:'song-laborer',role:'porter',ts:0.80},
    {id:'song-porter',role:'porter',ts:0.84},
    {id:'song-woman',role:'townsfolk',ts:0.82},
    {id:'song-woman-tan',role:'townsfolk',ts:0.80},
    {id:'song-peasant-woman',role:'townsfolk',ts:0.80},
    {id:'song-elder-woman',role:'townsfolk',ts:0.76},
    {id:'song-elder-matron',role:'townsfolk',ts:0.76},
    {id:'song-boy',role:'child',ts:0.84},
    {id:'song-boy-toddler',role:'child',ts:0.84},
    {id:'song-girl',role:'child',ts:0.84},
    {id:'song-kid-straw',role:'child',ts:0.82},
  ];
  let sculptedVillagerBuckets=null;
  const vDummy=new THREE.Object3D(),vColor=new THREE.Color();
  let vMorphTick=0;
  if(typeof window!=='undefined'&&villagers.length>0){
    loadRealSongHumanPack().then(async humanPack=>{
      if(!humanPack)return;
      const avail=VILLAGE_ARCHETYPES.filter(s=>humanPack[s.id]?.geometry&&humanPack[s.id]?.sourceScene);
      if(!avail.length)return;
      const grouped=new Map(avail.map(s=>[s.id,{spec:s,items:[]}]));
      for(let i=0;i<villagers.length;i++){
        const actor=villagers[i],data=actor.userData;
        let pickSpec;
        if(data.carrying){
          // The porter GLB already includes the yoke and both baskets.
          pickSpec=avail.find(s=>s.id==='song-porter') || avail.find(s=>s.id==='song-laborer') || avail[0];
        }else if(data.seat){
          pickSpec=avail.find(s=>s.id===(data.seat.guest>0?'song-commoner':'song-laborer'))||avail[0];
        }else if(data.field||data.chore==='mill-grain'){
          pickSpec=avail.find(s=>s.id===(i%2?'song-peasant-woman':'song-laborer')) || avail[0];
        }else if(data.chore==='feed-horses'){
          pickSpec=avail.find(s=>s.id==='song-laborer') || avail[0];
        }else if(data.working){
          const wPool=avail.filter(s=>s.id==='song-woman'||s.id==='song-woman-tan'||s.id==='song-peasant-woman'||s.id==='song-elder-woman'||s.id==='song-elder-matron'||s.id==='song-commoner');
          pickSpec=(wPool.length?wPool:avail)[i%(wPool.length||avail.length)];
        }else{
          pickSpec=avail[i%avail.length];
        }
        const dna=computeCitizenParametricDNA(i+701,pickSpec.role,pickSpec.id);
        if(data.working||data.carrying)dna.propType='none';
        data._dna=dna;
        data._archId=pickSpec.id;
        grouped.get(pickSpec.id).items.push({index:i,actor,data,dna});
      }
      const buckets=[];
      for(const {spec,items} of grouped.values()){
        if(!items.length)continue;
        const hEntry=humanPack[spec.id];
        const mat=createSongHumanPBRMaterial(hEntry.srcMaterial,{
          isInstancedMorph:true,
          tintStrength:spec.ts,
          archetypeKey:spec.id,
        });
        const inst=walkingCrowd(hEntry.geometry,mat,items.length);
        inst.name=`village-blender-human-${spec.id}`;
        inst.frustumCulled=false;
        inst.receiveShadow=true;
        inst.instanceMatrix.setUsage(THREE.StreamDrawUsage);
        for(let j=0;j<items.length;j++){
          vColor.setHex(items[j].dna.primaryTint);
          inst.setColorAt(j,vColor);
        }
        if(inst.instanceColor){
          inst.instanceColor.setUsage(THREE.StreamDrawUsage);
          inst.instanceColor.needsUpdate=true;
        }
        const driver=createInstancedMorphDriver(inst);
        inst.count=0;
        inst.visible=false;
        await precompileObjectAsync(inst);
        root.add(inst);
        // 近景真骨骼池改为首次进入 <=38m 近景时按需懒创建，零启动期 SkeletonUtils.clone 卡顿！
        buckets.push({id:spec.id,ts:spec.ts,hEntry,items,inst,driver,nearPool:null,nearCands:[],occupied:new Set()});
        await yieldMacro();
      }
      if(buckets.length){
        actorMeshes.forEach(mesh=>{mesh.visible=false;});
        sculptedVillagerBuckets=buckets;
      }
    });
  }

  const chimneys=[],smokeSources=[];
  for(let index=0;index<buildings.length;index+=3){
    const building=buildings[index],scale=building.group.scale.x,angle=building.group.rotation.y,lift=building.stiltLift??0;
    const d=building.metrics?.design;
    const u=d?d.half*.59:.8*scale,v=d?d.rz-.79:-.45*scale;
    const x=building.group.position.x+Math.cos(angle)*u+Math.sin(angle)*v,z=building.group.position.z-Math.sin(angle)*u+Math.cos(angle)*v;
    const gallery=building.stiltDesign?.gallery;
    const y=building.baseY+(d?d.top+d.roofRise-.08:(gallery?gallery.cap+1.13:lift+3.72)*scale);
    chimneys.push({x,y,z,scale,angle});smokeSources.push(new THREE.Vector3(x,y+.66*scale,z));
  }
  const chimneyMesh=instances(root,'village-roof-chimneys',new THREE.BoxGeometry(.35,1.3,.38),new THREE.MeshStandardMaterial({color:0x747762,roughness:1}),chimneys.length);
  chimneys.forEach((point,index)=>{transform.position.set(point.x,point.y,point.z);transform.rotation.set(0,point.angle,0);transform.scale.setScalar(point.scale);transform.updateMatrix();chimneyMesh.setMatrixAt(index,transform.matrix);});
  const puffsPerChimney=9,smokeCount=smokeSources.length*puffsPerChimney;
  const smokeBuilt=createChimneySmokeSprite(smokeCount);
  const smoke=smokeBuilt.sprite;
  const smokeGeometry={attributes:smokeBuilt.attributes};
  root.add(smoke);

  const matrix=new THREE.Matrix4(),part=new THREE.Object3D();
  // WebGPU 安全隐藏矩阵（严禁向 InstancedMesh 写入 scale=0 奇异矩阵，规避 WGSL 法线逆矩阵 NaN！）
  function pose(mesh,index,actor,x,y,z,rx=0,rz=0,sx=1,sy=sx,sz=sx){
    if(sx<=0||sy<=0||sz<=0){
      part.position.set(0,-9999,0);part.rotation.set(0,0,0);part.scale.setScalar(0.001);part.updateMatrix();
      mesh.setMatrixAt(index,part.matrix);return;
    }
    part.position.set(x,y,z);part.rotation.set(rx,0,rz);part.scale.set(sx,sy,sz);part.updateMatrix();
    matrix.multiplyMatrices(actor.matrix,part.matrix);mesh.setMatrixAt(index,matrix);
  }
  let lastVillageVx=Infinity,lastVillageVz=Infinity,visitor=null;
  function followPath(actor,dt){
    const a=actor.userData;
    if(a.field)waitOnBank(actor,visitor,dt);
    const walking=walkVillagePath(actor,elapsed,dt,sampleSurface);
    if(a.field)return a.waiting?0:walking;
    if(passing&&!a.seat&&(!a.working||walking)){
      const {x,y,z}=actor.position;
      const step=passing.pass(a,x,y-.015,z,a.heading,a.carrying);
      if(step)actor.position.set(step.x,step.y+.015,step.z);
    }
    return walking;
  }
  function render(dt,viewerPos=null){
    const view=parent.userData.actorView;
    const hasViewer=Boolean(viewerPos&&Number.isFinite(viewerPos.x)&&Number.isFinite(viewerPos.z));
    const vx=hasViewer?viewerPos.x:0,vz=hasViewer?viewerPos.z:0;
    const estSpd=hasViewer&&Number.isFinite(lastVillageVx)&&dt>1e-4?(Math.hypot(vx-lastVillageVx,vz-lastVillageVz)/dt):0;
    const isFastVillageFlight=hasViewer&&(estSpd>26||
      ((viewerPos.y??0)>24 && viewerPos.y-sampleSurface(vx,vz)>24));
    if(hasViewer){lastVillageVx=vx;lastVillageVz=vz;}
    let villageLazyPoolsThisFrame=0;
    const VILLAGER_R2=sculptedVillagerBuckets?(180*180):(145*145),SMOKE_R2=520*520;
    if(sculptedVillagerBuckets){
      vMorphTick++;
      let basketCount=0, poleCount=0, broomCount=0;
      const NEAR_R2=38*38;
      for(let bi=0;bi<sculptedVillagerBuckets.length;bi++){
        const bk=sculptedVillagerBuckets[bi];
        bk.nearCands.length=0;
        const colArr=bk.inst.instanceColor?.array;
        let act=0;
        for(let j=0;j<bk.items.length;j++){
          const {index,actor,data,dna}=bk.items[j];
          if(data.indoors)continue;
          const px=actor.position.x,pz=actor.position.z;
          const dx=px-vx,dz=pz-vz,d2=dx*dx+dz*dz;
          if(hasViewer&&d2>VILLAGER_R2 && (data.working ||
            d2>(180+data.path.length)**2))continue;
          let walking=0;
          if(data.path&&!conversation.isTalking(actor)){
            walking=followPath(actor,dt);
          }
          actor.rotation.y=data.heading;
          const ax=actor.position.x,ay=actor.position.y,az=actor.position.z;
          const nd2=(ax-vx)*(ax-vx)+(az-vz)*(az-vz);
          if(hasViewer && nd2>VILLAGER_R2)continue;
          if(hasViewer && view && !view.sees(ax,ay+.9,az,2.53))continue;
          if(nd2<45*45){
            const step=data.seat ? .436 : 0;
            contact?.person(ax+step*Math.sin(data.heading),ay,az+step*Math.cos(data.heading),dna.heightScale,sampleSurface);
          }
          let brush=null;
          const effort=conversation.isTalking(actor)?0:data.effort;
          if (data.chore==='sweep-yard' && brooms && nd2<55*55) {
            brush=holdBroom(brooms,broomCount++,actor,dna.heightScale,elapsed,effort,sampleSurface);
          }else if(data.carrying && bk.id!=='song-porter' && nd2<85*85){
            actor.updateMatrix();
            const tilt=Math.sin(elapsed*2.45+index)*walking*.022;
            const shoulder=1.34*dna.heightScale;
            pose(poles,poleCount++,actor,0,shoulder,-.10,0,tilt);
            for(const sign of [-1,1])pose(baskets,basketCount++,actor,sign*.72,shoulder-.72+sign*.72*Math.sin(tilt),-.10);
          }
          const strideMetres=bk.hEntry.strideMeters;
          const gait=strideMetres?(data.stride??0)*1.24/(strideMetres*.98*dna.heightScale):data.stride;
          if(hasViewer&&nd2<=NEAR_R2){
            const waveTime = conversation.waveTime(actor);
            if(data.seat)data.seat.greets=waveTime;
            bk.nearCands.push({
              ref:actor,x:ax,y:ay,z:az,yaw:data.heading,scale:1,
              seat:data.seat,
              choreography:data.seat?'rest-on-bench':waveTime!==null ? (data.carrying?'porter-nod':'wave-back')
                : brush?'sweep-yard':data.working&&!conversation.isTalking(actor)?(data.chore?data.pose:'sort-tea'):null,
              effort,brush:brush??data.grip,
              elapsed:data.seat?elapsed:waveTime??elapsed,
              tint:dna.primaryTint,tintStrength:bk.ts,dna,
              isMoving:walking>0.5,phase:data.phase*TAU,metresPerSecond:data.speed,
              gait,animSpeed:walking>0.5?data.speed/1.24:.84,d2:nd2,
            });
          }
          // A standing walk-cycle impostor would put the visitor through the rail.
          if(data.seat || !isFastVillageFlight&&bk.occupied.has(actor))continue;
          vDummy.position.set(ax,ay,az);
          vDummy.rotation.set(0,data.heading,0);
          vDummy.scale.set(.98*dna.shoulderScale,.98*dna.heightScale,.98*(strideMetres?dna.heightScale:dna.torsoDepth));
          vDummy.updateMatrix();
          bk.inst.setMatrixAt(act,vDummy.matrix);
          if(colArr){
            vColor.setHex(dna.primaryTint);
            colArr[act*3]=vColor.r;colArr[act*3+1]=vColor.g;colArr[act*3+2]=vColor.b;
          }
          if(bk.driver){
            bk.driver.setPhase(act,walking>0.5?gait:0,walking>0.5?1.0:0.0);
          }
          act++;
        }
        bk.inst.count=act;
        bk.inst.visible=act>0;
        if(act>0){
          uploadInstances(bk.inst);
          if(bk.driver&&(bk.inst.walkCycle||view?.changed||(bi%3)===(vMorphTick%3)||vMorphTick<4))bk.driver.commit();
        }
        if(hasViewer&&!isFastVillageFlight&&bk.nearCands.length>0&&!bk.nearPool&&villageLazyPoolsThisFrame<1&&bk.hEntry?.sourceScene){
          villageLazyPoolsThisFrame++;
          bk.nearPool=createHumanNearSkinnedLODPool({
            parent:root,
            sourceScene:bk.hEntry.sourceScene,
            srcMaterial:bk.hEntry.srcMaterial,
            walkClip:bk.hEntry.walkClip,
            idleClip:bk.hEntry.idleClip,
            maxSlots:bk.hEntry.strideMeters?4:2,
            baseScale:0.98,
            yOffset:bk.hEntry.yOffset??0,
            rotY:0,
            maxDist:bk.hEntry.strideMeters?28:38,
            tintStrength:bk.ts,
            name:`village-human-skinned-${bk.id}`,
          });
        }
        if(bk.nearPool)bk.occupied=bk.nearPool.update(dt,isFastVillageFlight?[]:bk.nearCands,parent.userData.walkingShadows);
      }
      for(const [mesh,count] of [[baskets,basketCount],[poles,poleCount],[brooms,broomCount]]){
        if(!mesh)continue;
        mesh.count=count;
        mesh.visible=count>0;
        if(count)uploadInstances(mesh);
      }
    }else{
    if(!hasViewer&&actorsCompacted){
      actorsCompacted=false;
      body.count=head.count=hats.count=poles.count=villagers.length;
      sleeves.count=hands.count=feet.count=baskets.count=villagers.length*2;
      actorMeshes.forEach(mesh=>{mesh.visible=true;});
      if(bodyBaseCol&&body.instanceColor){body.instanceColor.array.set(bodyBaseCol);body.instanceColor.needsUpdate=true;}
      if(sleevesBaseCol&&sleeves.instanceColor){sleeves.instanceColor.array.set(sleevesBaseCol);sleeves.instanceColor.needsUpdate=true;}
    }
    const dstBodyCol=hasViewer&&bodyBaseCol&&body.instanceColor?body.instanceColor.array:null;
    const dstSleeveCol=hasViewer&&sleevesBaseCol&&sleeves.instanceColor?sleeves.instanceColor.array:null;
    let active=0;
    let actorsDirty=false;
    for(let index=0;index<villagers.length;index++){
      const actor=villagers[index],data=actor.userData;
      if(data.indoors || (data.seat&&hasViewer))continue;
      if(hasViewer){
        const dx=actor.position.x-vx,dz=actor.position.z-vz;
        if(dx*dx+dz*dz>VILLAGER_R2)continue;
      }
      const slot=hasViewer?active:index;
      if(hasViewer){
        if(dstBodyCol){const s=index*3,d=slot*3;dstBodyCol[d]=bodyBaseCol[s];dstBodyCol[d+1]=bodyBaseCol[s+1];dstBodyCol[d+2]=bodyBaseCol[s+2];}
        if(dstSleeveCol){const s=index*6,d=slot*6;for(let k=0;k<6;k++)dstSleeveCol[d+k]=sleevesBaseCol[s+k];}
        active++;
      }
      actorsDirty=true;
      let walking=0;
      if(data.path&&!conversation.isTalking(actor)){
        walking=followPath(actor,dt);
      }
      actor.rotation.y=data.heading;actor.updateMatrix();
      if(hasViewer&&(actor.position.x-vx)**2+(actor.position.z-vz)**2<45*45){
        contact?.person(actor.position.x,actor.position.y,actor.position.z,1,sampleSurface);
      }
      const gait=Math.sin(elapsed*2.45+index)*walking,bob=Math.abs(gait)*.018;
      const working=data.working&&!conversation.isTalking(actor)&&!walking;
      const w=working?(.24+.14*Math.sin(elapsed*1.1+data.phase*TAU))*(data.effort??1):0;
      const hipOffsetY=bob+.78*(1-Math.cos(w)),hipOffsetZ=-.78*Math.sin(w);
      pose(body,slot,actor,0,hipOffsetY,hipOffsetZ,w);
      pose(head,slot,actor,0,hipOffsetY,hipOffsetZ,w);
      pose(hats,slot,actor,0,hipOffsetY,hipOffsetZ,w,0,index%2===0?1:0);
      const sy=bob+.78+.44*Math.cos(w),sz=.44*Math.sin(w),poleTilt=Math.sin(elapsed*2.45+index)*walking*.022;
      for(let side=0;side<2;side++){
        const sign=side===0?-1:1,arm=working?-.64-w*.55:data.carrying?-.58:gait*sign*.20;
        const rzArm=sign*.09,sx=sign*.188,L=.448,cz=.028,y1=-L*Math.cos(rzArm);
        pose(sleeves,slot*2+side,actor,sx,sy,sz,arm,rzArm);
        pose(hands,slot*2+side,actor,sx+L*Math.sin(rzArm),sy+y1*Math.cos(arm)-cz*Math.sin(arm),sz+y1*Math.sin(arm)+cz*Math.cos(arm),arm,rzArm);
        pose(feet,slot*2+side,actor,sign*.102,.76+bob,0,gait*sign*.23);
        const hasBasket=data.carrying;
        pose(baskets,slot*2+side,actor,data.working?0:sign*.72,data.working?.17:.59+bob+sign*.72*Math.sin(poleTilt),data.working?.62:.02,0,0,hasBasket?1:0);
      }
      pose(poles,slot,actor,0,1.31+bob,.02,0,poleTilt,data.carrying?1:0);
    }
    if(hasViewer){
      actorsCompacted=true;
      body.count=head.count=hats.count=poles.count=active;
      sleeves.count=hands.count=feet.count=baskets.count=active*2;
      const anyVisible=active>0;
      actorMeshes.forEach(mesh=>{mesh.visible=anyVisible;});
      if(anyVisible)actorMeshes.forEach(uploadInstances);
    }else if(actorsDirty){
      actorMeshes.forEach(uploadInstances);
    }
    }
    contact?.commit();
    const sFactor=Number.isFinite(currentSmokeFactor)?Math.max(0,Math.min(1,currentSmokeFactor)):1;
    smoke.visible=sFactor>0.01;
    if(smoke.visible){
      const positions=smokeGeometry.attributes.position,opacity=smokeGeometry.attributes.aOpacity,sizes=smokeGeometry.attributes.aSize;
      let smokeDirty=false;
      for(let index=0;index<smokeCount;index++){
        const source=smokeSources[Math.floor(index/puffsPerChimney)];
        if(hasViewer){
          const dx=source.x-vx,dz=source.z-vz;
          if(dx*dx+dz*dz>SMOKE_R2)continue;
        }
        smokeDirty=true;
        const phase=((elapsed*.11+(index%puffsPerChimney)/puffsPerChimney+Math.floor(index/puffsPerChimney)*.13)%1),age=phase*12.5;
        positions.setXYZ(index,source.x+age*.34+Math.sin(age*.75+index)*age*.09,source.y+age*1.05,source.z+Math.sin(age*.55+source.x)*age*.15);
        opacity.setX(index,Math.sin(phase*Math.PI)*.24*sFactor);sizes.setX(index,.48+age*.28);
      }
      if(smokeDirty){positions.needsUpdate=true;opacity.needsUpdate=true;sizes.needsUpdate=true;}
    }
  }
  let currentSmokeFactor=1;
  let lastMinute=null,lastFrost=false;
  function update(dt,viewerPos=null,smokeFactor=1,lightDirection=null,sunlight=1,walkingHero=null,hour=12,snow=0){
    if(!Number.isFinite(dt)||dt<0)throw new RangeError('Village animation dt must be finite and nonnegative.');
    const nextSmoke=Number.isFinite(smokeFactor)?Math.max(0,Math.min(1,smokeFactor)):1;
    const smokeChanged=Math.abs(nextSmoke-currentSmokeFactor)>0.01;
    currentSmokeFactor=nextSmoke;
    smoke.visible=currentSmokeFactor>0.01;
    const minute=viewerPos?Math.floor(hour*60):null;
    const frost=snow>.235;
    visitor=walkingHero;
    const scheduleChanged=minute!==lastMinute||frost!==lastFrost;
    if(dt===0&&!smokeChanged&&!scheduleChanged&&!parent.userData.actorView?.changed)return;
    if(scheduleChanged){
      for(const actor of scheduled){
        const data=actor.userData;
        data.indoors=Boolean(viewerPos && !conversation.isTalking(actor)
          && (hour<data.path.opens || hour>=data.path.closes || (frost&&data.chore==='plant-rice')));
      }
      lastFrost=frost;
      lastMinute=minute;
    }
    contact?.setSun(lightDirection,parent.userData.walkingShadows ? 0 : sunlight);
    conversation.update(dt,walkingHero);
    mills.update(dt,viewerPos,conversation.isTalking);
    contact?.boots(walkingHero ? hero?.motion?.soles : null,hero?.footSurfaceYAt??surfaceYAt);
    if(walkingHero)contact?.person(walkingHero.x,walkingHero.y,walkingHero.z,1.08,surfaceYAt);
    elapsed+=dt;windTime.value=elapsed;render(dt,viewerPos);
  }
  function collectActors(query) {
    for(const actor of villagers){
      const p=actor.position;
      if (Math.abs(p.x-query.x)>4 || Math.abs(p.z-query.z)>4 || actor.userData.indoors) continue;
      query.add(p.x,p.y,p.z,.32);
      const {chore,effort,heading}=actor.userData;
      if(chore==='plant-rice' && effort>.35&&!conversation.isTalking(actor)){
        const reach=.442*effort;
        query.add(p.x+Math.sin(heading)*reach,p.y,p.z+Math.cos(heading)*reach,.303,1.27);
      }
    }
  }
  function resolveActorCollision(x,y,z,heroRadius) {
    const query=actorContact(x,y,z,heroRadius);
    collectActors(query);
    return query.solve();
  }
  render(0,null);
  const dynamicMeshes=[...actorMeshes,brooms,contact?.mesh].filter(Boolean);
  return {root,update,talk:conversation.talk,answerWave:conversation.answerWave,collectActors,resolveActorCollision,villagers,workers,fieldWorkers,teaVisit,travellers,hosts,neighbours,paths,grass,reeds,flowers,forest,copse,bamboo,vegetation,smoke,smokeSources,windTime,actorMeshes,dynamicMeshes};
}

