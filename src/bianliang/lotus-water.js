import * as THREE from 'three/webgpu';
import { createLotusBobTSLMaterial } from '../tsl/terrain-foliage-node.js';
import { DITCH_SPANS } from './bridge-profile.js';
import { lotusShape } from './lotus-shape.js';
import {boatsClear} from './water-habitat.js';
import {openBank} from './garden-reeds.js';
import {shoreDistance} from './lake-shores.js';
import {allPools,inPool} from './court-pool-plan.js';
import {basin,basinMargin,scholarBridge} from './academy-water.js';

import {lakes,canals,avenueGaps} from './water-gardens.js';
const tau=Math.PI*2;

// Rosettes beside the banks leave the running water in the middle clear.
// Coordinates, bridge widths and elevations follow the actual canal meshes.
export function lotusBeds({groundAt,ditchSpans,ditchBridges,lakeZones}){
  let seed=55109;
  function rand(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const groups={leaf:[],cup:[],flower:[],bud:[]};
  const grid=new Map();
  function add(type,x,z,water,scale,shore){
    const leaf=type==='leaf'||type==='cup';
    const radius=(leaf?.353:type==='bud'?.07:.152)*scale;
    const ix=Math.floor(x),iz=Math.floor(z),cell=ix*8192+iz;
    if(!shore(x,z,radius))return false;
    for(let u=ix-1;u<=ix+1;u++)for(let v=iz-1;v<=iz+1;v++){
      const others=grid.get(u*8192+v);
      if(!others)continue;
      for(const p of others){
        if((x-p.x)**2+(z-p.z)**2<((radius+p.r)*(leaf===p.leaf?.96:.68))**2)return false;
      }
    }
    if(!grid.has(cell))grid.set(cell,[]);
    grid.get(cell).push({x,z,r:radius,leaf});
    groups[type].push({x,z,water,scale,yaw:rand()*tau,shade:rand()});
    return true;
  }
  function cluster(x,z,y,n,shore){
    const bloom=rand();
    if(bloom<.63)add(bloom<.19?'bud':'flower',x,z,y,.75+rand()*.42,shore);
    const bearing=rand()*tau;
    for(let j=0;j<n;j++){
      const a=bearing+j*2.39996, r=.28+.36*Math.sqrt(j)+rand()*.14;
      const size=.56+rand()*.62;
      add(rand()>.774?'cup':'leaf',x+Math.cos(a)*r,z+Math.sin(a)*r,y,size,shore);
    }
  }
  const spans=ditchSpans??DITCH_SPANS;
  const gaps=ditchBridges?[...ditchBridges,[740,10]]:avenueGaps;
  for(const side of [-1,1])for(const [a,b] of spans){
    const x0=11.2*side;
    const valid=(x,z,r)=>Math.abs(x-x0)+r<1.93&&z>a+1.32&&z<b-1.32&&
      gaps.every(([center,half])=>Math.abs(z-center)>half+1.26);
    for(let z=a+2;z<b;z+=1.92+rand()*3.96){
      const x=x0+(rand()-.5)*2.43;
      cluster(x,z,2.96,4+Math.floor(rand()*7),valid);
    }
  }
  for(const [axis,base,a,b,extent,y,bridges] of canals){
    const valid=(x,z,r)=>{
      const t=axis==='z'?z:x;
      const across=axis==='z'?x:z;
      return Math.abs(across-base)+r<extent&&t>a+2.3&&t<b-2.3&&
        bridges.every(bx=>Math.abs(t-bx)>6.65);
    };
    for(let i=a+3;i<b;i+=3.42+rand()*5.8){
      const bank=base+(rand()<.5?-1:1)*(extent-.73-rand()*.99);
      cluster(axis==='z'?bank:i,axis==='z'?i:bank,y,3+Math.floor(rand()*7),valid);
    }
  }
  const court=(x,z,r)=>Math.abs(x-335)+r<14.34&&Math.abs(z+4)+r<12.35&&
    Math.abs(x-335)-r>3.17&&Math.hypot(x-335,z+4)>9.175+r;
  for(let j=0;j<35;j++){
    const a=j*tau/35+.058;
    cluster(335+Math.cos(a)*12.45,-4+Math.sin(a)*10.92,2.96,6,court);
  }
  for(const zone of lakeZones??lakes){
    const [cx,cz,rx,rz,count]=Array.isArray(zone)?zone:[zone.cx,zone.cz,zone.rx,zone.rz,zone.count];
    // Stay out from beneath the stone landings and garden footbridges.
    const wet=(x,z,r)=>{
      if(!openBank(x,z,r+.48)||!boatsClear(x,z,r+.352)||shoreDistance(x,z)>-r-.618)return false;
      if(groundAt(x,z)>=-.31)return false;
      const floor=groundAt.meshGroundAt??groundAt;
      return floor(x,z)<-.283&&floor(x+r,z+r)<-.149&&floor(x-r,z-r)<-.149&&
        floor(x+r,z-r)<-.149&&floor(x-r,z+r)<-.149;
    };
    for(let j=0;j<count;j+=4){
      const a=rand()*tau,r=.58+.39*Math.sqrt(rand());
      cluster(cx+rx*r*Math.cos(a),cz+rz*r*Math.sin(a),0,5+Math.floor(rand()*6),wet);
    }
  }
  // Keep the view through the arch clear, even at the widest leaf radius.
  const shore=(x,z,r)=>basinMargin(x,z)>r+.352&&Math.abs(x-basin.x)>scholarBridge.side+1.686+r;
  for(const s of [-1,1]){
    for(let i=0;i<9;i++){
      const a=.114+1.057*(i+rand()*.372)/9,r=.788+.151*rand();
      cluster(basin.x+s*basin.rx*Math.cos(a)*r,basin.north+basin.rz*Math.sin(a)*r,basin.water,4+i%4,shore);
    }
    cluster(basin.x+s*6.513,basin.north+1.358,basin.water,7,shore);
  }
  for(const pool of allPools){
    const shore=(x,z,r)=>inPool(pool,x,z,-r-.223)&&(!pool.estate||Math.abs(z-pool.z)>1.872+r);
    for(let i=0;i<10;i++){
      const a=.39+i*.587+.132*rand();
      const x=pool.x+.393*pool.w*Math.cos(a),z=pool.z+.383*pool.d*Math.sin(a);
      cluster(x,z,pool.water,5+i%5,shore);
    }
  }
  return groups;
}

// One instance record per water plant in each distance band. Ward visibility
// compacts colour and matrix together and switches both meshes in one frame.
export function createImperialLotusDrifts({parent,...terrain}){
  const group=new THREE.Group();
  group.name='bianliang-lotus-drifts';
  parent.add(group);
  const beds=lotusBeds(terrain);
  const dummy=new THREE.Object3D();
  const padMat=createLotusBobTSLMaterial({color:0xffffff,roughness:.55,pad:true});
  const flowerMat=createLotusBobTSLMaterial({color:0xffffff,roughness:.64});
  const color=new THREE.Color();
  for(const [type,items] of Object.entries(beds)){
    const waxy=type==='leaf'||type==='cup';
    if(items.length===0)continue;
    for(const detail of [true,false]){
      const shape=lotusShape(type,detail);
      const mesh=new THREE.InstancedMesh(shape,waxy?padMat:flowerMat,items.length);
      mesh.name=shape.name;
      mesh.userData.wardLevel=detail?'near':'far';
      mesh.userData.splitDistance=36;
      mesh.userData.wardRange=detail?[36,36]:[142,169];
      mesh.receiveShadow=true;
      for(let j=0;j<items.length;j++){
        const {x,z,water,scale,yaw,shade}=items[j];
        dummy.position.set(x,water,z);
        dummy.rotation.y=yaw;
        dummy.scale.set(scale,scale*(.94+.16*shade),scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(j,dummy.matrix);
        if(waxy)color.setRGB(.66+shade*.36,.72+shade*.25,.68+shade*.43);
        else color.setRGB(1,.66+shade*.32,.69+shade*.27);
        mesh.setColorAt(j,color);
      }
      group.add(mesh);
    }
  }
  return {group,padCount:beds.leaf.length+beds.cup.length,bloomCount:beds.flower.length+beds.bud.length};
}
