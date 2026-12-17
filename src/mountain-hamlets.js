import * as THREE from 'three/webgpu';

import {registerWalkablePatch} from './walkable-surfaces.js';

const lerp=THREE.MathUtils.lerp;
const HOUSE_SITES=[
  {id:'monastery-hamlet',name:'山寺邻舍',sites:[[1104,-238,.94,-.08],[1116,-238,1.02,.12],[1113,-232,.91,-.16],[1131,-223,1.06,.06]]},
  {id:'eastern-hamlet',name:'东岭山居',sites:[[2545,-405,.98,-.06],[2560,-405,1.04,.10],[2570,-430,.96,-.13],[2575,-445,.94,.08]]},
];

export function createMountainHamlets({root:parent,mats,groundAt,surfaces,colliders,roads,buildings,builders}){
  if(!parent?.isObject3D||typeof groundAt!=='function'||!surfaces?.length)throw new Error('山居需要完整地形与场景');
  const {house,box,beam,roof,consolidate}=builders;
  const root=new THREE.Group();root.name='mountain-hamlets';parent.add(root);
  const hamlets=[],paths=[],foundations=[],ferries=[],stairs=[],boardwalks=[];

  function footprint(x,z,width,depth,angle=0){
    const heights=[],points=[];
    for(let row=0;row<=6;row++)for(let column=0;column<=6;column++){
      const u=(column/6-.5)*width,v=(row/6-.5)*depth;
      const px=x+u*Math.cos(angle)+v*Math.sin(angle),pz=z-u*Math.sin(angle)+v*Math.cos(angle);
      const y=groundAt(px,pz);heights.push(y);points.push([px,y,pz]);
    }
    return {points,min:Math.min(...heights),max:Math.max(...heights)};
  }

  function fitSite(x,z,width,depth,angle=0,radius=2.4){
    let best;
    for(let iz=-4;iz<=4;iz++)for(let ix=-4;ix<=4;ix++){
      const px=x+ix*radius/4,pz=z+iz*radius/4,sample=footprint(px,pz,width,depth,angle);
      if(sample.min<.6||sample.max-sample.min+.16>1.5)continue;
      if(groundAt.collisionGuard?.obbOverlapsRoad(px,pz,width*0.5+0.25,depth*0.5+0.25,angle,0.2))continue;
      const score=Math.hypot(px-x,pz-z)+Math.max(0,sample.max-sample.min-.9)*.8;
      if(!best||score<best.score)best={x:px,z:pz,score,...sample};
    }
    if(!best)throw new Error(`山居地基没有合适平台 (${x}, ${z})`);
    return best;
  }

  function addHouse(site,hamlet){
    const [x,z,size,angle]=site,fit=fitSite(x,z,4.6*size,3.6*size,angle);
    const record=house(fit.x,fit.z,size,angle,1.5);
    record.group.name=`${hamlet.id}-house-${hamlet.buildings.length+1}`;
    root.add(record.group,record.foundation);
    const forward=[Math.sin(angle),Math.cos(angle)];
    record.door=[fit.x+forward[0]*1.82*size,record.baseY,fit.z+forward[1]*1.82*size];
    record.pathEntrance=[fit.x+forward[0]*3.05*size,groundAt(fit.x+forward[0]*3.05*size,fit.z+forward[1]*3.05*size)+.06,fit.z+forward[1]*3.05*size];
    record.hamletId=hamlet.id;record.actualFoundationRise=record.baseY-fit.min;
    buildings.push(record);hamlet.buildings.push(record);foundations.push({mesh:record.foundation,footprint:record.footprint,top:record.baseY,bottom:record.bottom});
    const threshold=box(root,[1.18*size,.14,.62*size],[record.door[0],record.baseY-.07,record.door[2]],record.isThatchHouse?(mats.timber??mats.wood):mats.rock);threshold.rotation.y=angle;
    return record;
  }

  function path(name,controls,width=1.25,staircase=false,endHeight,isPrivateStoop=false){
    const samples=[];
    for(let segment=1;segment<controls.length;segment++){
      const a=controls[segment-1],b=controls[segment],count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(staircase?.24:.42)));
      for(let i=0;i<count;i++){
        const x=lerp(a[0],b[0],i/count),z=lerp(a[1],b[1],i/count),y=groundAt(x,z);
        if(y<.35)throw new Error(`山路必须连接岸面 (${name})`);
        samples.push([x,y+.06,z]);
      }
    }
    const end=controls.at(-1);samples.push([end[0],groundAt(...end)+.06,end[1]]);
    const positions=[],uvs=[],indices=[],stepRecords=[];let length=0;
    for(let i=0;i<samples.length;i++){
      const p=samples[i],before=samples[Math.max(0,i-1)],after=samples[Math.min(samples.length-1,i+1)];
      const dx=after[0]-before[0],dz=after[2]-before[2],d=Math.hypot(dx,dz)||1,nx=-dz/d,nz=dx/d;
      if(i)length+=Math.hypot(p[0]-before[0],p[2]-before[2]);
      for(let across=0;across<=4;across++){
        const offset=(across/4-.5)*width,x=p[0]+nx*offset,z=p[2]+nz*offset,y=groundAt(x,z);
        if(y<.1)throw new Error(`山路边缘必须连接岸面 (${name})`);
        positions.push(x,y+.048,z);uvs.push(across/4,length/12);
        if(i&&across<4){const a=(i-1)*5+across;indices.push(a,a+5,a+1,a+1,a+5,a+6);}
      }
      if(!staircase||i===0)continue;
      const horizontal=Math.hypot(p[0]-before[0],p[2]-before[2]);
      const angle=Math.atan2(p[0]-before[0],p[2]-before[2]),cx=(p[0]+before[0])/2,cz=(p[2]+before[2])/2;
      let treadWidth=width*.9;const depth=horizontal+.035;
      let extent=footprint(cx,cz,treadWidth,depth,angle);
      while(treadWidth>.720001&&extent.max-extent.min>1.6){treadWidth=Math.max(.72,treadWidth-.06);extent=footprint(cx,cz,treadWidth,depth,angle);}
      const top=extent.max+.075,bottom=extent.min-.12;
      stepRecords.push({x:cx,z:cz,width:treadWidth,depth,angle,top,bottom});
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
    const trailMat=staircase?(mats.gravelRoad??mats.sand):(mats.dirtRoad??mats.sand);
    const mesh=new THREE.Mesh(geometry,trailMat);mesh.name=name;mesh.receiveShadow=true;root.add(mesh);
    const record={name,mesh,samples,terrainSamples:samples.map(point=>point.slice()),width,length,steps:stepRecords};paths.push(record);
    if(!isPrivateStoop){roads.push(record);groundAt.collisionGuard?.syncRoads();}
    if(stepRecords.length){
      if(endHeight!==undefined)stepRecords.at(-1).top=Math.max(stepRecords.at(-1).top,endHeight);
      for(let i=1;i<stepRecords.length;i++)stepRecords[i].top=Math.max(stepRecords[i].top,stepRecords[i-1].top-.24);
      for(let i=stepRecords.length-2;i>=0;i--)stepRecords[i].top=Math.max(stepRecords[i].top,stepRecords[i+1].top-.24);
      record.renderSteps=()=>{
      const pathRoot=new THREE.Group();pathRoot.name=`${name}-treads`;root.add(pathRoot);
      for(const step of stepRecords)step.isBoardwalk=step.top-step.bottom>3;
      for(let i=1;i<stepRecords.length-1;i++)if(!stepRecords[i].isBoardwalk&&stepRecords[i-1].isBoardwalk){
        const next=stepRecords.slice(i,i+6).findIndex(step=>step.isBoardwalk);
        if(next>=0)for(let j=0;j<next;j++)stepRecords[i+j].isBoardwalk=true;
      }
      for(const step of stepRecords){
        const thickness=step.isBoardwalk?.17:step.top-step.bottom;
        const mesh=box(pathRoot,[step.width,thickness,step.depth],[step.x,step.top-thickness/2,step.z],step.isBoardwalk?mats.woodLight:mats.rock);mesh.rotation.y=step.angle;
      }
      let run=[];
      function finishBoardwalk(){
        if(!run.length)return;
        const supportRecords=[],railPoints=[],underPoints=[];let runLength=0;
        for(let i=0;i<run.length;i++){
          const step=run[i],nx=Math.cos(step.angle),nz=-Math.sin(step.angle),left=groundAt(step.x-nx*step.width/2,step.z-nz*step.width/2),right=groundAt(step.x+nx*step.width/2,step.z+nz*step.width/2),side=left<right?-1:1;
          const edge=[step.x+nx*step.width*.44*side,step.top,step.z+nz*step.width*.44*side];
          if(i)runLength+=Math.hypot(step.x-run[i-1].x,step.z-run[i-1].z);
          if(i%6!==0&&i!==run.length-1)continue;
          const ground=groundAt(edge[0],edge[2]),foot=[edge[0],ground-.14,edge[2]],postTop=[edge[0],step.top+.9,edge[2]];
          beam(pathRoot,foot,postTop,.052,mats.darkWood,7);
          const inner=[step.x-nx*step.width*.42*side,step.top-.18,step.z-nz*step.width*.42*side];
          beam(pathRoot,[foot[0],Math.min(step.top-.4,ground+.2),foot[2]],inner,.06,mats.wood,7);
          beam(pathRoot,inner,[edge[0],step.top-.18,edge[2]],.065,mats.darkWood,7);
          railPoints.push(postTop);underPoints.push([edge[0],step.top-.2,edge[2]]);
          supportRecords.push({foot,top:[edge[0],step.top-.17,edge[2]],ground,height:step.top-.17-foot[1]});
        }
        for(let i=1;i<railPoints.length;i++){
          beam(pathRoot,railPoints[i-1],railPoints[i],.039,mats.wood,6);
          beam(pathRoot,railPoints[i-1].map((value,axis)=>axis===1?value-.45:value),railPoints[i].map((value,axis)=>axis===1?value-.45:value),.027,mats.wood,6);
          beam(pathRoot,underPoints[i-1],underPoints[i],.06,mats.darkWood,7);
        }
        const section={path:name,start:[run[0].x,run[0].top,run[0].z],end:[run.at(-1).x,run.at(-1).top,run.at(-1).z],length:runLength+run[0].depth,steps:run.length,supports:supportRecords,maxSupportHeight:Math.max(...supportRecords.map(s=>s.height))};
        boardwalks.push(section);run=[];
      }
      for(const step of stepRecords){if(step.isBoardwalk)run.push(step);else finishBoardwalk();}finishBoardwalk();
      };
      const cells=new Map(),cellSize=6;
      for(const step of stepRecords){
        const reach=Math.hypot(step.width,step.depth)/2;
        for(let iz=Math.floor((step.z-reach)/cellSize);iz<=Math.floor((step.z+reach)/cellSize);iz++)for(let ix=Math.floor((step.x-reach)/cellSize);ix<=Math.floor((step.x+reach)/cellSize);ix++){
          const key=`${ix},${iz}`;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(step);
        }
      }
      const heightAt=(x,z)=>{
        let height=-16;
        for(const step of cells.get(`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`)||[]){
          const dx=x-step.x,dz=z-step.z,u=dx*Math.cos(step.angle)-dz*Math.sin(step.angle),v=dx*Math.sin(step.angle)+dz*Math.cos(step.angle);
          if(Math.abs(u)<=step.width/2&&Math.abs(v)<=step.depth/2)height=Math.max(height,step.top);
        }
        return height;
      };
      const xs=samples.map(p=>p[0]),zs=samples.map(p=>p[2]);
      record.collider={type:'heightfield',min:[Math.min(...xs)-width,-16,Math.min(...zs)-width],max:[Math.max(...xs)+width,Math.max(...stepRecords.map(s=>s.top))+.01,Math.max(...zs)+width],heightAt};colliders.push(record.collider);
      stairs.push(...stepRecords);record.heightAt=heightAt;
      const {min,max}=record.collider;
      registerWalkablePatch(root,max[0]-min[0],max[2]-min[2],heightAt,(min[0]+max[0])*.5,(min[2]+max[2])*.5);
      for(const point of samples)point[1]=Math.max(point[1],heightAt(point[0],point[2]));
    }
    return record;
  }

  function doorway(record,approach){
    const end=record.pathEntrance;
    const angle=record.group.rotation.y,size=record.group.scale.x;
    const stoopEdge=[record.group.position.x+Math.sin(angle)*2.14*size,record.group.position.z+Math.cos(angle)*2.14*size];
    return path(`${record.group.name}-entrance`,[approach,[end[0],end[2]],stoopEdge],.95,true,record.baseY,true);
  }

  function descend(start,range,name,initialSign=1){
    const points=[[start[0],groundAt(...start),start[1]]];let sign=initialSign,travel=0;
    for(let i=0;i<1800&&(points.length===1||points.at(-1)[1]>3.8);i++){
      const p=points.at(-1),gx=(groundAt(p[0]+.7,p[2])-groundAt(p[0]-.7,p[2]))/1.4,gz=(groundAt(p[0],p[2]+.7)-groundAt(p[0],p[2]-.7))/1.4;
      const gradient=Math.hypot(gx,gz),down=gradient>.025?[-gx/gradient,-gz/gradient]:[0,1],along=Math.min(1,.55/Math.max(.02,gradient)),across=Math.sqrt(1-along*along);
      if(travel>38){sign*=-1;travel=0;}
      let best;
      for(let j=-8;j<=8;j++){
        const angle=Math.atan2(down[1]*along+down[0]*across*sign,down[0]*along-down[1]*across*sign)+j*.065;
        const x=p[0]+Math.cos(angle)*.7,z=p[2]+Math.sin(angle)*.7,y=groundAt(x,z),grade=(p[1]-y)/.7;
        if(x<range[0]||x>range[1]||y<.75||grade<-.025||grade>1.05)continue;
        let previous=p[1],steep=false;
        for(let part=1;part<=5;part++){
          const height=groundAt(lerp(p[0],x,part/5),lerp(p[2],z,part/5)),localGrade=(previous-height)/.14;
          if(localGrade>.82||localGrade<-.12){steep=true;break;}previous=height;
        }
        if(steep)continue;
        const score=Math.abs(grade-.55)*2+Math.abs(j)*.028+(z<p[2]?.08:0);
        if(!best||score<best.score)best={point:[x,y,z],score};
      }
      if(!best){sign*=-1;travel=0;continue;}
      points.push(best.point);travel+=.7;
    }
    if(points.at(-1)[1]>3.8)throw new Error(`山路没有连接渡口 (${name})`);
    const record=path(name,points.map(p=>[p[0],p[2]]),.94,true);record.terrainSamples=points;
    return record;
  }

  function ferry(entrance,name){
    const [x,y,z]=entrance,gx=groundAt(x+.4,z)-groundAt(x-.4,z),gz=groundAt(x,z+.4)-groundAt(x,z-.4),norm=Math.hypot(gx,gz);
    const dx=-gx/norm,dz=-gz/norm,deckHeight=Math.max(1.7,y+.12),endHeight=1.7,angle=Math.atan2(dx,dz);
    let span=6;
    while(span<18&&groundAt(x+dx*span,z+dz*span)>-.1)span+=1;
    if(groundAt(x+dx*span,z+dz*span)>-.1)throw new Error('山居渡口外侧必须连接江水');
    const group=new THREE.Group();group.name=name;root.add(group);group.position.set(x,0,z);group.rotation.y=angle;
    const ramp=box(group,[2,.2,Math.hypot(span,endHeight-deckHeight)],[0,(deckHeight+endHeight)/2-.1,span/2],mats.woodLight);ramp.rotation.x=-Math.atan2(endHeight-deckHeight,span);
    for(let distance=0;distance<=span;distance+=.45)box(group,[2.04,.035,.055],[0,lerp(deckHeight,endHeight,distance/span)+.018,distance],mats.wood);
    for(const distance of [span*.45,span-.25])for(const side of [-.82,.82]){
      const px=x+side*Math.cos(angle)+distance*Math.sin(angle),pz=z-side*Math.sin(angle)+distance*Math.cos(angle),floor=Math.max(-2,groundAt(px,pz)-.2);
      beam(group,[side,floor,distance],[side,lerp(deckHeight,endHeight,distance/span)+.65,distance],.085,mats.darkWood);
    }
    const deckCenter=[x+dx*span/2,deckHeight,z+dz*span/2],reachX=Math.abs(Math.cos(angle))+Math.abs(dx)*span/2,reachZ=Math.abs(Math.sin(angle))+Math.abs(dz)*span/2;
    const heightAt=(px,pz)=>{const ox=px-x,oz=pz-z,u=ox*Math.cos(angle)-oz*Math.sin(angle),v=ox*Math.sin(angle)+oz*Math.cos(angle);return Math.abs(u)<=1&&v>=0&&v<=span?lerp(deckHeight,endHeight,v/span): -16;};
    colliders.push({type:'heightfield',min:[deckCenter[0]-reachX,-16,deckCenter[2]-reachZ],max:[deckCenter[0]+reachX,deckHeight+.02,deckCenter[2]+reachZ],heightAt});
    const boatPosition=[x+dx*(span-1)-dz*2.9,.25,z+dz*(span-1)+dx*2.9];
    if(groundAt(boatPosition[0],boatPosition[2])>-.1)throw new Error('山居渡船位置必须位于江面');
    const record={group,entrance:[x,deckHeight,z],end:[x+dx*span,endHeight,z+dz*span],boatPosition,boatYaw:angle,span,heightAt};ferries.push(record);return record;
  }

  function lookout(x,z){
    const size=.52,width=9*size,depth=8*size,fit=fitSite(x,z,width,depth,0,7.2),top=fit.max+.12,bottom=fit.min-.15;
    const group=new THREE.Group();group.name='eastern-hamlet-lookout';group.position.set(fit.x,top,fit.z);root.add(group);
    const base=box(root,[width,top-bottom,depth],[fit.x,(top+bottom)/2,fit.z],mats.rock);
    foundations.push({mesh:base,top,bottom,footprint:[[fit.x-width/2,fit.z-depth/2],[fit.x+width/2,fit.z-depth/2],[fit.x+width/2,fit.z+depth/2],[fit.x-width/2,fit.z+depth/2]]});
    box(group,[width,.14,depth],[0,.07,0],mats.rock);
    for(const px of [-1.9,1.9])for(const pz of [-1.55,1.55]){beam(group,[px,.1,pz],[px,2.8,pz],.085,mats.darkWood);beam(group,[px,1.95,pz],[px*.55,2.7,pz],.06,mats.wood);}
    roof(group,5.65,5.05,1.3,[0,2.65,0],mats);
    for(const side of [-1,1])box(group,[.35,.24,2.8],[side*1.9,.6,0],mats.woodLight);
    colliders.push({type:'box',min:[fit.x-width/2,bottom,fit.z-depth/2],max:[fit.x+width/2,top+.14,fit.z+depth/2]});
    return {group,foundation:base,position:[fit.x,top,fit.z],floorY:top+.14,entrance:[fit.x,fit.z+depth/2]};
  }

  for(const specification of HOUSE_SITES){
    const hamlet={id:specification.id,name:specification.name,buildings:[],paths:[]};
    for(const site of specification.sites)addHouse(site,hamlet);
    hamlets.push(hamlet);
  }
  const monastery=hamlets[0],east=hamlets[1];
  const easternLast=east.buildings[3],sideEntrance=[easternLast.door[0]+1.6,easternLast.door[2]+.25];
  easternLast.pathEntrance=[sideEntrance[0],groundAt(...sideEntrance)+.06,sideEntrance[1]];
  monastery.paths.push(path('monastery-hamlet-lane',[[1104,-221],[1101,-226],[1113,-226],[1120,-226],[1127,-217]],1.25,true));
  monastery.paths.push(path('monastery-house-west-lane',[[1101,-226],[1101,-231],[1104,-234]],1.1,true));
  monastery.paths.push(path('monastery-house-east-lane',[[1120,-226],[1120,-234]],1.05,true));
  [[1104,-234],[1120,-234],[1113,-226],[1127,-217]].forEach((approach,i)=>monastery.paths.push(doorway(monastery.buildings[i],approach)));
  monastery.connection=[1104,groundAt(1104,-221)+.06,-221];
  const monasteryDescent=descend([1104,-221],[1060,1160],'monastery-shore-stairs');monastery.paths.push(monasteryDescent);

  east.paths.push(path('eastern-hamlet-lane',[[2545,-401],[2551,-402],[2549,-409],[2551,-414],[2560,-414],[2563,-421],[2564,-424],[2568,-426.3]],1.3,true));
  east.paths.push(path('eastern-house-south-lane',[[2551,-402],[2555,-400.5],[2560,-400]],1.15,true));
  east.paths.push(path('eastern-house-upper-lane',[[2564,-424],[2560,-432],[2573,-435],[2555,-438],[2579,-442.9]],1.1,true));
  [[2545,-401],[2560,-400],[2568,-426.3],[2579,-442.9]].forEach((approach,i)=>east.paths.push(doorway(east.buildings[i],approach)));
  east.lookout=lookout(2556.5,-419);
  east.paths.push(path('eastern-lookout-path',[[2551,-414],east.lookout.entrance],1.1,true,east.lookout.floorY));
  const eastDescent=descend([2545,-401],[2480,2630],'eastern-shore-switchback-stairs');east.paths.push(eastDescent);

  function overlap(a,b,padding=.055){
    const dx=b.x-a.x,dz=b.z-a.z;
    for(const angle of [a.angle,b.angle])for(const turn of [0,Math.PI/2]){
      const nx=Math.cos(angle+turn),nz=-Math.sin(angle+turn);
      const radius=object=>Math.abs(nx*Math.cos(object.angle)-nz*Math.sin(object.angle))*object.width/2+Math.abs(nx*Math.sin(object.angle)+nz*Math.cos(object.angle))*object.depth/2;
      if(Math.abs(dx*nx+dz*nz)>radius(a)+radius(b)+padding)return false;
    }
    return true;
  }
  const floors=[];
  for(const hamlet of hamlets)for(const building of hamlet.buildings){
    const size=building.group.scale.x,angle=building.group.rotation.y;
    floors.push({x:building.group.position.x,z:building.group.position.z,width:4.6*size,depth:3.6*size,angle,top:building.baseY});
    floors.push({x:building.door[0],z:building.door[2],width:1.18*size,depth:.62*size,angle,top:building.baseY});
  }
  floors.push({x:east.lookout.position[0],z:east.lookout.position[2],width:4.68,depth:4.16,angle:0,top:east.lookout.floorY});
  const cells=new Map(),neighbors=stairs.map(()=>new Set());
  stairs.forEach((step,index)=>{
    for(const floor of floors)if(overlap(step,floor))step.top=Math.max(step.top,floor.top);
    const reach=Math.hypot(step.width,step.depth)/2+.06;
    for(let z=Math.floor((step.z-reach)/2);z<=Math.floor((step.z+reach)/2);z++)for(let x=Math.floor((step.x-reach)/2);x<=Math.floor((step.x+reach)/2);x++){
      const key=`${x},${z}`;if(!cells.has(key))cells.set(key,[]);const nearby=cells.get(key);
      for(const other of nearby)if(overlap(step,stairs[other])){neighbors[index].add(other);neighbors[other].add(index);}
      nearby.push(index);
    }
  });
  const pending=stairs.map((_,index)=>index);
  for(let cursor=0;cursor<pending.length;cursor++){
    const index=pending[cursor],step=stairs[index];
    for(const next of neighbors[index])if(stairs[next].top<step.top-.235-1e-8){stairs[next].top=step.top-.235;pending.push(next);}
  }
  for(const path of paths){
    for(const sample of path.samples)sample[1]=Math.max(sample[1],...paths.map(other=>other.heightAt?.(sample[0],sample[2])??-16));
    if(path.collider)path.collider.max[1]=Math.max(...path.steps.map(step=>step.top))+.01;
    path.renderSteps?.();
  }
  monastery.ferry=ferry(monasteryDescent.samples.at(-1),'monastery-shore-ferry');
  east.ferry=ferry(eastDescent.samples.at(-1),'eastern-hamlet-ferry');
  for(const hamlet of hamlets)hamlet.bounds={min:[Math.min(...hamlet.buildings.map(b=>b.group.position.x))-8,Math.min(...hamlet.buildings.map(b=>b.group.position.z))-8],max:[Math.max(...hamlet.buildings.map(b=>b.group.position.x))+8,Math.max(...hamlet.buildings.map(b=>b.group.position.z))+8]};
  const exclusions=new Set([...paths.map(item=>item.mesh),...foundations.map(item=>item.mesh)]);
  consolidate(root,exclusions);
  return {root,hamlets,paths,foundations,ferries,stairs,boardwalks,exclusions:[...exclusions],dynamic:[]};
}

