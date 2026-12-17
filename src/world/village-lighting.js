import * as THREE from 'three/webgpu';
import { attribute, diffuseColor, smoothstep, vec3 } from 'three/tsl';
import { createSettlementField } from '../tsl/settlement-field.js';
import { SongStandardNodeMaterial } from '../tsl/material-base.js';
import { ageVillageSurfaces, dressQuarryStone } from '../tsl/settlement-node.js';

function silkPaper(lighting,lamp) {
  const mat=new SongStandardNodeMaterial({vertexColors:true,roughness:.88,side:THREE.DoubleSide});
  const paper=smoothstep(.49,.64,diffuseColor.r);
  const dim=lamp?1:attribute('windowLight','float');
  mat.emissiveNode=vec3(1,.445,.147).mul(paper).mul(dim).mul(lamp?1.36:.655).mul(lighting.dusk);
  return lighting.light(mat,{shade:.12,spill:.73});
}

function makeLamp(part) {
  const silk=0xf3b660,iron=0x301e14;
  return part((box,place)=>{
    const rod=(y,r,h,tint)=>place(new THREE.CylinderGeometry(r,r,h,12),tint,0,y,0);
    box(.068,.086,.72,0x503321,0,.52,-.32);
    box(.06,.059,.43,0x633e26,0,.408,-.394,-.54);
    rod(.32,.009,.38,iron);
    place(new THREE.LatheGeometry([
      [.054,-.193],[.104,-.17],[.145,-.093],[.15,0],[.145,.093],[.104,.17],[.054,.193],
    ].map(a=>new THREE.Vector2(...a)),12),silk,0,0,0);
    for(const s of [-1,1]){
      rod(s*.189,.082,.035,iron);
      rod(s*.149,.12,.011,0x996631);
      rod(s*.086,.147,.006,0x935328);
    }
    rod(-.246,.011,.108,0x9d591d);
    place(new THREE.CylinderGeometry(.013,.029,.132,8),0xab3922,0,-.315,0);
  });
}

export function createVillageLighting(mats) {
  const light=createSettlementField();
  light.lamps=[];
  ageVillageSurfaces(mats);
  light.light(mats.earth,{shade:.84,spill:1.65,earth:true});
  if(mats.stoneSlab)light.light(dressQuarryStone(mats.stoneSlab),{shade:.26,spill:1.18});
  for(const name of ['wall','wattleWall','mudWall','timber','wood','darkWood','woodLight','window','thatch','thatchDark']){
    light.light(mats[name],{shade:.16,spill:name==='wall'?.88:1.35});
  }
  return light;
}

export function villageLamps(light,part,recipes,lattice) {
  lattice.material=silkPaper(light,false);
  const lamps={name:'lantern',geometry:makeLamp(part),matrices:[],material:silkPaper(light,true)};
  recipes.push(lamps);
  const windows=[];
  const segmentFrame = new THREE.Matrix4();
  function fence(points) {
    for(let i=1;i<points.length;i++){
      if(i===points.length/2)continue;
      const [x,z]=points[i-1], [u,v]=points[i];
      segmentFrame.makeTranslation(x,0,z);
      light.add(segmentFrame,[{channel:0,x:0,z:0,x2:u-x,z2:v-z,r:.65,value:.52}]);
    }
  }
  function garden(sources, d) {
    if(!d) return;
    for(const [x,,z,yaw,width] of d.rows??[]) {
      const ux=.81*width*Math.cos(yaw),uz=-.81*width*Math.sin(yaw);
      sources.push({channel:0,x:x-ux,z:z-uz,x2:x+ux,z2:z+uz,r:.64,value:.68});
      sources.push({channel:3,x:x-ux,z:z-uz,x2:x+ux,z2:z+uz,r:1.31,value:.75});
    }
    if(d.rick)sources.push({channel:0,x:d.rick[0],z:d.rick[2],r:1.73*d.rick[4],value:.92});
    for(const [x,,z] of [d.jars,d.basket].filter(Boolean)) sources.push({channel:0,x,z,r:.87,value:.76});
  }
  function stilt(frame, d, hash) {
    const {stairX:x, foot:z, floor, wallHeight, garden:g}=d;
    const sources=[
      {channel:0,x:-1,z:0,x2:1,z2:0,r:3.3,value:.69},
      {channel:0,x,z:2,x2:x,z2:z,r:1.07,value:.65},
      {channel:3,x,z,x2:g.gate.x,z2:g.gate.z,r:1.17,value:.89},
    ];
    const lampX=d.lampX, y=floor+wallHeight-.56;
    light.lamps.push(new THREE.Vector3(lampX,y,d.deck).applyMatrix4(frame));
    sources.push({channel:1,x:lampX,y,z:d.deck,r:4.1,value:.82});
    for(const p of d.openings) {
      const glow=hash%5===1?.085:.68;
      windows.push(glow);
      sources.push({channel:1,x:p.x,y:p.y,z:p.z,r:3.15,value:glow});
    }
    garden(sources,g);
    light.add(frame,sources);
  }
  function house(frame,panes,metrics,hash,place) {
    const sources=[];
    const floor=metrics.wallHeight;
    const side=hash%2?1:-1;
    const d=metrics.design;
    garden(sources,d);
    const setback=!d && panes.some(p=>p.z>.9&&p.z<1.1);
    const nightLamp=hash%5!==1 && !setback;
    const x=side*(d ? d.bay-.29 : hash%3===0?1.74:.81);
    const y=Math.min(2.58,floor-.59);
    const z=d ? d.approach-.058 : 2.153;
    if(nightLamp){
      place(lamps,x,y,z);
      light.lamps.push(new THREE.Vector3(x,y-.14,z+.16).applyMatrix4(frame));
      sources.push({channel:1,x,y,z,r:4.78,value:.90});
    }
    for (const p of panes) {
      const glow=hash%6===1?.048:.58+.36*Math.sin(hash*6.3+p.x*12.8+p.y*2.65);
      windows.push(glow);
      sources.push({channel:1,x:p.x,y:p.y,z:p.z,r:2.98,value:glow*.46});
    }
    const u=d?.half??2, v=d?.front??1.62;
    for(const s of [-1,1]){
      sources.push({channel:0,x:-u,z:s*v,x2:u,z2:s*v,r:1.32,value:.82});
      sources.push({channel:0,x:s*u,z:-v,x2:s*u,z2:v,r:1.38,value:.85});
    }
    if(d) sources.push({channel:0,x:-u,z:d.approach,x2:u,z2:d.approach,r:1.10,value:.46});
    sources.push({channel:3,x:0,z:v,x2:d?.gate?.x??side*.4,z2:d?.gate?.z??v+5.66,r:1.46,value:.89});
    light.add(frame,sources);
  }
  function pavilion(frame,place,u,v){
    const sources=[{channel:0,x:u,z:v,r:1.06,value:.87}];
    for(const side of [-1,1]){
      const x=3.71*side,y=3.387,z=3.71*side;
      place(lamps,x,y,z,side>0?0:Math.PI,1.35,1.35,1.35);
      light.lamps.push(new THREE.Vector3(x,y,z).applyMatrix4(frame));
      sources.push({channel:1,x,y,z,r:6.83,value:1.15});
      sources.push({channel:0,x:side*3.45,z:-3,x2:side*3.45,z2:3,r:1.31,value:.88});
      sources.push({channel:3,x:0,z:side*4.25,x2:0,z2:side*7,r:1.52,value:.83});
    }
    light.add(frame,sources);
  }
  function bake(){
    lattice.geometry.setAttribute('windowLight',new THREE.InstancedBufferAttribute(new Float32Array(windows),1));
  }
  return {house,stilt,fence,pavilion,bake};
}
