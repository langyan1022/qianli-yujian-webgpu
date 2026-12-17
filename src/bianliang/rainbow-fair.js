import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { marketFinishes } from '../tsl/settlement-node.js';
import { architecturalMesh } from './ward-mesh.js';
import { contactMaterial, wardContacts } from './ward-contact.js';
import { PAVING, TABLE, tabletopShadows } from './market-plan.js';
import { vendorStall, finishForStall } from './market-wares.js';
import { marketCloth, fairDrapery } from './market-cloth.js';
import { paperLights } from '../world/paper-lights.js';
import { bridgeHeight } from './bridge-profile.js';
import { rainbowMarket } from './rainbow-plan.js';
import {templeMarket} from './temple-market.js';
import {wineMarket} from './wine-market.js';
import {panlouMarket} from './panlou-market.js';
import {playhouseMarkets} from './washe-market.js';
import {paintedSigns} from '../world/painted-plaque.js';
import { solid, paintedWood } from '../world/river-craft.js';

export function rainbowKit(s,counter){
  const {site,side,dye,w,r,trade}=counter;
  const {x,y,z,scX,scZ,sy}=site;
  const stall={x:0,z:0,w,r,dye,trade,facing:0,awning:counter.awning,packAtDusk:counter.vendor&&trade!=='steam'&&trade!=='tea'};
  const body=architecturalMesh(),goods=architecturalMesh(finishForStall);
  const day=architecturalMesh(finishForStall),night=architecturalMesh(finishForStall);
  vendorStall(body,goods,stall,day,night);
  if(counter.vendor){
    body.box(0x4c2e20,.552,2.606,.821,1.367,.413,.093);
    for(const x of [.176,.928])body.box(0x70411d,x,2.937,.82,.028,.298,.029);
  }
  const contacts=wardContacts([...tabletopShadows(null,[stall]),[0,0,w,2.088,TABLE,'stall']]);

  // Grade the legs and lower panels only. Pots, the top and the
  // parasol stay level. The same transform anchors the contact marks.
  function place(g,grade=false){
    if(!g)return;
    g.scale(scX,sy,scZ);
    g.rotateY(site.yaw??-side*Math.PI/2);
    g.translate(x-s.bx,y,z-s.bz);
    if(grade&&!counter.vendor){
      const p=g.attributes.position,floor=y+PAVING*sy;
      for(let i=0;i<p.count;i++){
        const h=p.getY(i);
        if(h>=y+sy)continue;
        const t=THREE.MathUtils.clamp((y+sy-h)/((1-PAVING)*sy),0,1);
        p.setY(i,h+(bridgeHeight(s,p.getZ(i))-floor)*t);
      }
      if(g.attributes.normal)g.computeVertexNormals();
    }
    return g;
  }

  return {stand:place(body.finish(),true),goods:place(goods.finish(),true),shade:place(contacts,true),
    tent:place(fairDrapery([stall],false)),day:place(day.finish()),night:place(night.finish())};
}

function tradeSigns(deck,s,light,name){
  const names=s.stalls.map(c=>c.vendor[0]);
  const pack=paintedSigns(names,names.map((_,i)=>i),1.283,.342,light,name+'-trade');
  if(!pack)return;
  const mesh=new THREE.InstancedMesh(pack.geometry,pack.material,names.length);
  const mat=new THREE.Matrix4(),scale=new THREE.Vector3();
  mesh.name=pack.name;
  for(const [i,{site,side}] of s.stalls.entries()){
    const {x,y,z,scX,scZ,sy}=site;
    const yaw=site.yaw??-side*Math.PI/2;
    const u=.552*scX,v=.877*scZ,c=Math.cos(yaw),q=Math.sin(yaw);
    mat.makeRotationY(yaw).scale(scale.set(scX,sy,1));
    mat.setPosition(x-s.bx+c*u+q*v,y+2.606*sy,z-s.bz-q*u+c*v);
    mesh.setMatrixAt(i,mat);
  }
  deck.add(mesh);
}

export function buildRainbowFair(root,s,light,colliders){
  return buildFair(root,s,light,colliders,'rainbow',rainbowMarket(s));
}

export function buildTempleFair(root,base,light,colliders){
  const plan=templeMarket(base);
  return buildFair(root,plan,light,colliders,'xiangguo',plan);
}

export function buildWineMarket(root,light,colliders){
  const plan=wineMarket();
  return buildFair(root,plan,light,colliders,'fanlou',plan);
}

export function buildPanlouMarket(root,light,colliders){
  const plan=panlouMarket();
  return buildFair(root,plan,light,colliders,'panlou',plan);
}

export function buildPlayhouseMarkets(root,light,colliders){
  return playhouseMarkets().map((plan,i)=>buildFair(root,plan,light,colliders,'washe-'+i,plan));
}

export function buildFair(root,s,light,colliders,name,market){
  const group=new THREE.Group(),deck=new THREE.Group();
  group.name=name+'-fair';
  deck.position.set(s.bx,0,s.bz);
  group.add(deck);root.add(group);
  const {lanes,stalls,colliders:tables}=market;
  if(s.stalls)tradeSigns(deck,s,light,name==='xiangguo'?'temple':name);
  colliders.push(...tables);
  const wood=marketFinishes(),cloth=marketCloth(),contact=contactMaterial();
  light?.light(wood,{shade:.143,spill:1.268});
  light?.light(cloth,{shade:.146,spill:1.347});
  const bulbs=[],sources=[],sectors=[];
  for(let k=0;k<stalls.length;k+=4){
    const contents=stalls.slice(k,k+4);
    const kits=contents.map(c=>rainbowKit(s,c));
    for(const {site,side} of contents){
      const h=site.y+2.544*site.sy;
      const yaw=site.yaw??-side*Math.PI/2;
      const u=-.786*site.scX,v=.821*site.scZ,c=Math.cos(yaw),q=Math.sin(yaw);
      bulbs.push([site.x+c*u+q*v,h,site.z-q*u+c*v,.797,false]);
    }
    const meshes={sites:contents.map(p=>p.site)};
    for(const key of ['stand','tent','goods','day','night','shade']){
      const parts=kits.map(kit=>kit[key]).filter(Boolean);
      if(!parts.length)continue;
      const mat=key==='tent'?cloth:key==='shade'?contact:wood;
      const geo=mergeGeometries(parts);
      for(const g of parts)g.dispose();
      const obj=solid(deck,name+'-'+key,geo,mat,key!=='shade');
      if(key==='shade')obj.receiveShadow=false;
      meshes[key]=obj;
    }
    sectors.push(meshes);
  }
  const glow=paperLights(group,bulbs,paintedWood(light),light,sources);
  return {lanes,sources,stalls,update(t,nf,cam,hour){
    const d=cam?Math.hypot(cam.x-s.bx,cam.z-s.bz,cam.y*.771):0;
    group.visible=d<267;
    if(!group.visible)return;
    glow(t,nf,d);
    const open=hour>=5.5&&hour<21;
    for(const layer of sectors){
      let distance=cam?Infinity:0;
      if(cam)for(const site of layer.sites){
        distance=Math.min(distance,Math.hypot(cam.x-site.x,cam.z-site.z,cam.y*.76));
      }
      const near=distance<65;
      layer.shade.visible=distance<39;
      layer.goods.visible=near;
      if(layer.day)layer.day.visible=near&&open;
      if(layer.night)layer.night.visible=near&&!open;
    }
  }};
}
