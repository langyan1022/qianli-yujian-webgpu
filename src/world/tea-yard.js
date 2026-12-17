import * as THREE from 'three/webgpu';
import { pushAlignedOrObbCollider } from '../song-metrics.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { part } from './painted-part.js';
import { BAMBOO_VILLAGE as bamboo } from '../config.js';

const SORTER_REACH=.69;
function reserveTeaTable(colliders,x,y,z,heading) {
  return pushAlignedOrObbCollider(colliders,{ox:x,oz:z,baseY:y-.084,yaw:heading,
    w:1.03,d:.669,h:.924,tag:'tea-sorting-table'});
}

// A tea tray and a fruit mat share the same level yard plot. Keep the
// owner's side clear of the fence. Visitors stand inside the open gate.
export function prepareTeaCourts(buildings,groundAt,colliders) {
  const plots=[];
  for (const h of buildings) {
    const d=h.metrics?.design;
    if (!d?.tray || d.mill || !d.gate)continue;
    const {x,z}=h.group.position,yaw=h.group.rotation.y;
    const range=Math.hypot(x-bamboo.cx,z-bamboo.cz);
    const nearby=range<48;
    if(!nearby && Math.sin(x*47.12+z*3.012)<.13)continue;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const [u,,v,size]=d.tray;
    if(size<.765 || u<2.94 || v-d.gate.threshold<1.23)continue;
    function at(a,b){
      const px=x+a*c+b*s,pz=z-a*s+b*c;
      return [px,groundAt(px,pz),pz];
    }
    const [px,y,pz]=at(u,v);
    const worker=at(u+SORTER_REACH,v);
    if(y<.85 || Math.abs(worker[1]-y)>.042)continue;
    const heights=[-.34,.34].flatMap(a=>[-.489,.489].map(b=>at(u+a,v+b)[1]));
    if(heights.some(h=>Math.abs(h-y)>.073))continue;
    plots.push({d,range,nearby,u,v,yaw,base:h.baseY,worker,y,px,pz,
      arrival:at(u-2.18,v+.55),entry:d.gate.z-v,dist:Math.abs(y-worker[1])});
  }
  // Pick by location rather than the order in which the world happens to
  // finish its houses. One named household runs the bamboo village visit.
  plots.sort((a,b)=>Number(b.nearby)-Number(a.nearby) || b.entry-a.entry || a.dist-b.dist || a.range-b.range);
  const households=[];
  for(const p of plots){
    if(p.nearby && households.length)continue;
    const {d,u,v,worker,y,yaw,px,pz,base,arrival}=p;
    d.tea=[u,y-base,v,-Math.PI*.5];
    delete d.tray;
    delete d.basket;
    const heading=yaw-Math.PI*.5;
    reserveTeaTable(colliders,px,y,pz,heading);
    const visit=p.nearby ? {
      position:arrival, yaw:Math.atan2(worker[0]-arrival[0],arrival[2]-worker[2])-.403,
      village:bamboo.id,
    } : null;
    households.push({worker,heading,visit,table:[px,y,pz]});
  }
  return households;
}

// Small homes without an enclosed yard also sort tea. Put the table to
// one side, facing out of the porch. The original east-facing placement
// could close a west entrance when physical tabletops were added.
export function roadsideTea(home,{groundAt,sampleSurface,onRoad,buildingAt,clearProps,colliders}) {
  if (home.courtyardFootprint || home.isWatermill || home.stiltDesign) return;
  const d=home.metrics?.design, g=home.group;
  const a=g.rotation.y,c=Math.cos(a),s=Math.sin(a),guard=groundAt.collisionGuard;
  const reach=d?d.approach+1.17:g.scale.x*2.1+1.53;
  for(const side of [1,-1]){
    const lateral=side*(d?(d.half+d.bay)*.5:Math.max(1.42,g.scale.x*1.39));
    const x=g.position.x+s*reach+c*lateral,z=g.position.z+c*reach-s*lateral;
    const y=sampleSurface(x,z);
    if(y<.65 || buildingAt(x,z,.57) || onRoad(x,z) || !clearProps(x,y,z)
      || guard?.pointInObstacle(x,z,.43,'all') || groundAt.isInPaddy?.(x,z,.81))continue;
    const tx=x+s*SORTER_REACH,tz=z+c*SORTER_REACH,ty=sampleSurface(tx,tz);
    if(Math.abs(ty-y)>.061 || buildingAt(tx,tz,.73) || onRoad(tx,tz)
      || !clearProps(tx,ty,tz) || guard?.pointInObstacle(tx,tz,.686,'all')
      || guard?.pointNearRoad(tx,tz,.61) || groundAt.isInPaddy?.(tx,tz,.81))continue;
    let slope=0;
    for(const u of [-.49,.49]) for(const v of [-.307,.307]){
      const h=groundAt(tx+c*u+s*v,tz-s*u+c*v);
      slope=Math.max(slope,Math.abs(ty-h));
    }
    if(slope>.069)continue;
    const ob=reserveTeaTable(colliders,tx,ty,tz,a);
    return {x,y,z,heading:a,table:[tx,ty,tz],ob};
  }
}

// Tables stay put when a greeter turns or pauses, and remain on screen
// when the person is between the near rig and the distant crowd.
export function teaStalls(parent,workers,lighting) {
  const list=workers.filter(o=>o.userData.table);
  if (!list.length)return;
  const mat=new SongStandardNodeMaterial({vertexColors:true,roughness:.87,side:THREE.DoubleSide});
  const tables=new THREE.InstancedMesh(sortingTable(),mat,list.length);
  const frame=new THREE.Matrix4();
  tables.name='village-craft-tea-sorting-tables';
  tables.userData.villageCraft=true;
  tables.receiveShadow=true;
  list.forEach(({userData:{heading,table}},i)=>{
    frame.makeRotationY(heading).setPosition(...table);
    tables.setMatrixAt(i,frame);
    lighting?.add(frame,[{channel:0,x:-.21,z:0,x2:.21,z2:0,r:.83,value:.78}]);
  });
  lighting?.light(mat,{shade:.23,spill:1.19});
  parent.add(tables);
}

export function sortingTable(){
  return part((box,place)=>{
    const wood=0x76492d;
    for(const x of [-.413,.413])for(const z of [-.242,.242]){
      box(.069,.755,.068,wood,x,.296,z);
      box(.076,.062,.076,0x4c3222,x,.101,z);
    }
    for(const x of [-.412,.412]){
      box(.042,.08,.46,0x543723,x,.205,0);
      box(.048,.101,.46,0x815432,x,.59,0);
    }
    for(const z of [-.238,.238]){
      box(.801,.037,.051,wood,0,.216,z);
      box(.814,.086,.046,wood,0,.602,z);
    }
    for(const z of [-.232,0,.232])box(1.046,.056,.229,0x926344,0,.676,z);
    for(const x of [-.171,.332]){
      const s=x<0?1:.521;
      const profile=[[0,0],[.275,0],[.298,.019],[.322,.078],[.319,.091],[.307,.091],[.282,.041],[.268,.015],[0,.015]];
      const tray=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r*s,y)),30);
      place(tray,0xae7e47,x,.704,0);
      for(const [r,y] of [[.298,.019],[.312,.059],[.32,.089]]){
        place(new THREE.TorusGeometry(r*s,.0067,5,30),0xd1a665,x,.704+y,0,Math.PI*.5);
      }
      for(let j=0;j<43*s;j++){
        const a=2*Math.PI*j/Math.floor(43*s);
        box(.017,.071,.007,0x805326,x+.311*s*Math.sin(a),.756,.311*s*Math.cos(a),.26*s,a);
      }
      const tones=[0x5c652d,0x465628,0x798449,0x394c22,0x928442];
      for(let i=0;i<185*s;i++){
        const a=2.39996*i,r=Math.sqrt(i/(185*s)),h=.027+.064*(1-r*r);
        const g=new THREE.SphereGeometry(.023,5,3);
        g.scale(.47,.173,1.43);
        place(g,tones[i%tones.length],x+Math.sin(a)*r*.266*s,.703+h+.009*Math.cos(i),
          Math.cos(a)*r*.266*s,Math.sin(7*i)*.24,1.64*i,.36*Math.cos(i));
      }
    }
  });
}
