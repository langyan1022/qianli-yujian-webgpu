import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import { SONG_BUILDING_CATALOG, SONG_BUILDING_BY_ID, createSongBuildingInstancer } from '../src/song-building-assets.js';
import { createImperialBianliangWorld } from '../src/song-imperial-bianliang.js';
import { structureGeometry } from '../src/world/song-structures.js';
import { bridgePlan } from '../src/world/landmark-bridges.js';
import { createWorld } from '../src/world.js';
import {jinxiLinks} from '../src/world/jinxi-links.js';
import {insideCollider} from '../src/simulation.js';
import {walkingVisits,walkingVisit} from '../src/world/walking-visits.js';
import {bankClearance} from '../src/world/pond-family.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MANIFEST_PATH = path.join(ROOT_DIR, 'source-assets', 'buildings', 'manifest.json');

test('Archived Song Dynasty building GLB manifest, LOD0 + LOD1 files, and size budgets are valid', () => {
  assert.equal(SONG_BUILDING_CATALOG.length, 15, 'Catalog must declare all 15 Song buildings');
  assert.ok(fs.existsSync(MANIFEST_PATH), 'source-assets/buildings/manifest.json must exist');

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const keys = Object.keys(manifest.buildings || {});
  assert.equal(keys.length, 15, `manifest must contain 15 buildings, got ${keys.length}`);

  let totalLod0Bytes = 0;
  let totalLod1Bytes = 0;
  for (const entry of SONG_BUILDING_CATALOG) {
    const cfg = manifest.buildings[entry.id];
    assert.ok(cfg, `Missing manifest entry for ${entry.id}`);
    const lod0File = path.join(ROOT_DIR, 'source-assets', 'buildings', path.basename(cfg.url.replace(/^\.\//, '')));
    const lod1File = path.join(ROOT_DIR, 'source-assets', 'buildings', path.basename(cfg.lod1Url.replace(/^\.\//, '')));
    assert.ok(fs.existsSync(lod0File), `Missing LOD0 GLB: ${lod0File}`);
    assert.ok(fs.existsSync(lod1File), `Missing LOD1 GLB: ${lod1File}`);

    const s0 = fs.statSync(lod0File).size;
    const s1 = fs.statSync(lod1File).size;
    totalLod0Bytes += s0;
    totalLod1Bytes += s1;
    assert.ok(s0 > 80_000 && s0 < 1_200_000, `${entry.id} LOD0 size out of budget: ${s0} bytes`);
    assert.ok(s1 > 12_000 && s1 < 400_000, `${entry.id} LOD1 size out of budget: ${s1} bytes`);
    assert.ok(cfg.tris >= 6000 && cfg.tris <= 12000, `${entry.id} LOD0 tris out of budget: ${cfg.tris}`);
    assert.ok(cfg.lod1Tris >= 1000 && cfg.lod1Tris <= 4500, `${entry.id} LOD1 tris out of budget: ${cfg.lod1Tris}`);
  }
  assert.ok(totalLod0Bytes < 12 * 1024 * 1024, `All 15 LOD0 GLBs should stay <12MB, got ${(totalLod0Bytes / 1048576).toFixed(2)}MB`);
  assert.ok(totalLod1Bytes < 4.2 * 1024 * 1024, `All 15 LOD1 GLBs should stay <4.2MB, got ${(totalLod1Bytes / 1048576).toFixed(2)}MB`);
});

test('The game builds all 15 sites in memory with no public architectural GLB pack', () => {
  assert.ok(!fs.existsSync(path.join(ROOT_DIR,'public','assets','buildings')));
  const sites=SONG_BUILDING_CATALOG.map(({id},i)=>({id,x:i*2,y:0,z:1}));
  const scene=new THREE.Group();
  const group=createSongBuildingInstancer(scene,sites);
  const stats=group.getStats();
  assert.equal(stats.procedural,true);
  assert.equal(stats.loaded,true);
  const buildings=group.root.children.filter(m=>/-lod[01]$/.test(m.name));
  assert.equal(buildings.length,30);
  assert.equal(new Set(buildings.map(m=>m.material)).size,2);
  for(const spec of SONG_BUILDING_CATALOG){
    const near=structureGeometry(spec,true);
    const far=structureGeometry(spec,false);
    assert.equal(near,structureGeometry(spec,true));
    assert.ok(near.index.count>far.index.count);
    assert.ok(far.index.count/3<=6500);
    assert.ok(near.index.count/3<45000);
    for(const g of [near,far]){
      const {max,min}=g.boundingBox;
      assert.ok(max.y>spec.height*.82&&max.y<spec.height*1.16,spec.id+' height');
      assert.ok(min.y<0,spec.id+' has a buried base');
      assert.ok(max.x-min.x<=spec.width*1.15&&max.z-min.z<=spec.depth*1.15,spec.id+' footprint');
      for(const [name,a] of Object.entries(g.attributes)){
        assert.equal(a.count,g.attributes.position.count);
        assert.ok(a.array.every(Number.isFinite),spec.id+' '+name);
      }
      assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
      assert.ok(g.attributes.finishId.array.includes(3),spec.id+' stone');
    }
  }
  group.update({x:0,y:2,z:2},{force:true,isStreetLevel:true,night:1});
  assert.equal(group.getStats().activeLod0,15);
  const trunks=group.root.children.filter(m=>m.name.endsWith('-trunk'));
  assert.equal(trunks.reduce((n,m)=>n+m.count,0),2);
  assert.ok(trunks.every(m=>m.visible&&m.castShadow&&m.boundingSphere.radius>0));
  group.update({x:0,y:35,z:2},{force:true,isFastFlight:true});
  assert.equal(group.getStats().activeLod1,15);
});

test('Bridge samples follow the built deck through a rotated, non-uniform transform', () => {
  const sites=[
    {id:'song-covered-arch-bridge',x:43,y:1.62,z:78,scaleXZ:1.52,scaleY:1.28,yaw:1.36,region:'water'},
    {id:'song-stone-arch-bridge',x:75,y:2.14,z:38,scaleXZ:1.06,scaleY:1.06,yaw:Math.PI*.5,region:'water'},
  ];
  const group=createSongBuildingInstancer(null,sites);
  const ray=new THREE.Raycaster();
  for(const p of group.placements){
    const plan=bridgePlan(p.id);
    const mesh=new THREE.Mesh(structureGeometry(SONG_BUILDING_BY_ID[p.id],true),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    mesh.position.set(p.x,p.y,p.z);
    mesh.rotation.y=p.yaw;
    mesh.scale.set(p.scaleX,p.scaleY,p.scaleZ);
    mesh.updateMatrixWorld();
    for(let j=-115;j<=115;j++){
      const pos=mesh.localToWorld(new THREE.Vector3(plan.half*j/116,0,.31));
      const surface=group.bridgeYAt(pos.x,pos.z);
      assert.ok(Number.isFinite(surface));
      pos.y=surface+.6;
      ray.set(pos,new THREE.Vector3(0,-1,0));
      const top=ray.intersectObject(mesh)[0];
      assert.ok(top&&Math.abs(top.point.y-surface)<.037,p.id+' paving at '+j);
    }
    const off=mesh.localToWorld(new THREE.Vector3(0,0,plan.width+.2));
    assert.equal(group.bridgeYAt(off.x,off.z),-Infinity);
  }
});

function obstaclesNear(world,x,z,reach){
  return world.colliders.filter(b=>
    b.type==='trunkGrid'||
    b.type==='box'&&b.min[0]<x+reach&&b.max[0]>x-reach&&b.min[2]<z+reach&&b.max[2]>z-reach||
    b.type==='obb'&&Math.abs(x-b.cx)<reach&&Math.abs(z-b.cz)<reach);
}

function checkEntrances(world,groundAt){
  const buildings=world.songBuildingInstancer;
  for(const p of buildings.placements){
    const site=structureGeometry(p,true).userData.site;
    if(!site.floors.length)continue;
    const blockers=obstaclesNear(world,p.x,p.z,19);
    const s=Math.sin(p.yaw),c=Math.cos(p.yaw);
    function point(u,v){
      return [p.x+c*u*p.scaleX+s*v*p.scaleZ,p.z-s*u*p.scaleX+c*v*p.scaleZ];
    }
    const label=p.id+' at '+p.x+','+p.z;
    for(const f of site.floors)for(const i of [-.488,0,.488])for(const j of [-.488,0,.488]){
      // Sample just inside the four clipped corners of the pagoda dais.
      const inset=f.octagon&&i*j!==0?.708:1;
      const [x,z]=point(f.x+i*f.w*inset,f.z+j*f.d*inset);
      const y=buildings.floorAt(x,z);
      assert.ok(y>=groundAt(x,z)-.005,label+' exposed earth');
    }
    const entrance=site.entry??site.stairs[0];
    if(!entrance)continue;
    let last;
    for(let r=4.5;r>=-.37;r-=.073){
      const [x,z]=point(entrance.x,entrance.z+r);
      const y=world.surfaceYAt(x,z);
      if(last!==undefined)assert.ok(Math.abs(y-last)<=.27,label+' bad riser');
      last=y;
      assert.ok(!blockers.some(b=>insideCollider([x,y+1,z],b,.391)),label+' blocked door');
    }
  }
}

test('Imperial Bianliang integrates all 15 Song buildings with zero road intrusions', () => {
  const scene = new THREE.Scene();
  const world = createImperialBianliangWorld(scene, { previewMode: false });
  checkEntrances(world,world.groundAt);

  const stats = world.songBuildingInstancer.getStats();
  assert.equal(stats.distinctTypes, 15, `All 15 Song buildings must appear in Bianliang, got ${stats.distinctTypes}: ${world.songBuildingInstancer.distinctIds.join(', ')}`);
  assert.ok(stats.placedCount >= 120, `Expected >=120 procedural Song building placements in Bianliang, got ${stats.placedCount}`);

  let roadViolations = 0;
  for (const p of world.songBuildingInstancer.placements) {
    const spec = SONG_BUILDING_BY_ID[p.id];
    if (spec.category === 'bridge') continue;
    const r = Math.min(spec.width, spec.depth) * 0.35 * (p.scaleX || 1);
    if (world.roadCorridorGuard.isBlocked(p.x, p.z, r)) {
      roadViolations++;
    }
  }
  assert.equal(roadViolations, 0, `Expected 0 road corridor intrusions by Bianliang procedural buildings, got ${roadViolations}`);
});

function checkFerry(world){
  const ground=world.landscape.groundAt;
  const {steps,deck,bank,jettyEnd}=world.countyTown.ferry;
  const blocks=obstaclesNear(world,178,742,50);
  const timber=world.root.getObjectsByProperty('name','qingxi-jetty');
  const stones=world.root.getObjectByName('qingxi-ferry-stones');
  assert.equal(timber.length,2);
  assert.ok(stones&&steps.length>=14);
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,4);
  for(const obj of [stones,...timber])obj.updateWorldMatrix(true,false);
  function closeToVisible(points,x,y,z){
    ray.ray.origin.set(x,3.44,z);
    const hit=ray.intersectObjects(points,false)[0];
    assert.ok(hit&&Math.abs(hit.point.y-y)<.022,'floor mismatch at '+[x,y,z]+' / '+hit?.point.y);
  }
  for(const t of steps)for(const dx of [-3.41,1.431,3.276]){
    const x=178+dx,z=(t.lo+t.hi)*.5,y=world.surfaceYAt(x,z);
    assert.ok(Math.abs(y-t.level)<.004,'step overgrown by terrain');
    assert.ok(ground.isInPavedZone(x,z,0));
    closeToVisible([stones],x,y,z);
  }
  for(const [cx,stop] of [[162,jettyEnd+.21],[194,jettyEnd+.21],[178,731.865]]){
    for(const dx of [-.526,0,.526]){
      let last;
      for(let z=759.7;z>stop;z-=.061){
        const x=cx+dx;
        const y=world.surfaceYAt(x,z);
        assert.ok(last===undefined||Math.abs(y-last)<.18,'step too high at '+[x,y,z]);
        last=y;
        assert.ok(!blocks.some(b=>insideCollider([x,y+.931,z],b,.46)),'obstructed promenade at '+[x,y,z]);
      }
    }
    if(cx!==178)for(const z of [bank-.145,739.389,732.772,723.28,jettyEnd+.159]){
      closeToVisible(timber,cx+.063,deck,z);
      assert.ok(ground.isInPavedZone(cx,z,0));
    }
  }
  for(const tag of ['hoist','load','rice','freight','post']){
    assert.ok(blocks.some(o=>o.tag==='jetty-'+tag),'missing collision shape for '+tag);
  }
}

function checkTerraces(world){
  const {terraces}=world.countyTown.riverTerraces;
  const ground=world.landscape.groundAt;
  assert.equal(terraces.length,4);
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,20);
  for(const p of terraces){
    const stone=world.root.getObjectByName('riverside-stone-'+p.id.slice(5));
    stone.updateWorldMatrix(true,false);
    const blocks=obstaclesNear(world,p.ox,p.oz,29);
    for(let u=-p.half+.181;u<p.half;u+=.231){
      let old;
      for(let v=p.inner+.012;v<p.outer;v+=.099){
        const [x,z]=p.site(u,v);
        const y=p.sample(x,z);
        assert.ok(y>ground(x,z)+.016,p.id+' paving submerged at '+u+','+v);
        if(old!==undefined)assert.ok(Math.abs(y-old)<.194,p.id+' steep step at '+u+','+v);
        old=y;
        if(Math.abs(u)<.904&&v<p.outer-.809){
          assert.ok(!blocks.some(b=>insideCollider([x,y+.909,z],b,.42)),p.id+' blocked patio');
          ray.ray.origin.set(x,y+.469,z);
          const hit=ray.intersectObject(stone,false)[0];
          assert.ok(hit&&Math.abs(hit.point.y-y)<.039,p.id+' mismatch between paving and visible surface');
        }
      }
    }
    const [x,z]=p.site(0,p.outer-.206);
    assert.ok(blocks.some(b=>b.tag==='riverside-rail'&&insideCollider([x,p.at(0,p.outer)+.92,z],b,.3)));
  }
}

function checkSilkPondStages(world){
  const {groundAt:ground}=world.landscape;
  const ponds=ground.mulberryPonds;
  const kinds=new Set();
  assert.ok(ponds.length>24);
  const families=ponds.map(p=>p.family).filter(Boolean);
  assert.ok(families.length>20&&families.length<ponds.length);
  for(const g of families){
    for(const b of g.flock){
      assert.ok(ground.fields.flooded(b.x,b.z));
      assert.ok(Math.abs(ground.fields.sample(b.x,b.z,true)-g.water)<.001);
      assert.equal(b.forms.length,2);
    }
  }
  for(const q of ponds){
    const {x,y,z,c,s,kit:{kind,end}}=q.stage;
    assert.ok(q.margins.length,'empty shore '+q.seed);
    for(const {geometry,transforms} of q.margins){
      for(const m of transforms){
        const a=m.elements[12],b=m.elements[14];
        assert.ok(ground.fields.flooded(a,b),'root on dry ground '+[q.seed,a,b]);
        if(geometry.name!=='water-lilies')continue;
        const p=new THREE.Vector3();
        const leaf=geometry.attributes.position;
        for(let j=0;j<leaf.count;j++){
          p.fromBufferAttribute(leaf,j).applyMatrix4(m);
          assert.ok(bankClearance(p.x,p.z,q.banks[0])>.006&&ground.fields.flooded(p.x,p.z),'lily touches bank '+[q.seed,p.x,p.z]);
        }
      }
    }
    kinds.add(kind);
    const blocks=obstaclesNear(world,x,z,12);
    const fields=ground.fields;
    assert.ok(!fields.flooded(x,z));
    assert.ok(fields.flooded(q.x,q.z));
    assert.ok(Math.abs(fields.sample(q.x,q.z,true)-q.water)<.001);
    for(const d of [.05,.28,.53]){
      const a=x+s*(end+d),b=z+c*(end+d);
      assert.ok(Math.abs(world.surfaceYAt(a,b)-(y-.164))<.003,'low board at '+[a,b]);
    }
    for(const tree of q.trees){
      const h=world.surfaceYAt(tree.x,tree.z);
      assert.ok(tree.y<=h+.003&&tree.y>h-.039,'root at '+[tree.x,tree.z,tree.y-h]);
    }
    assert.ok(blocks.some(p=>p.tag==='fish-stage-'+(kind==='shelter'?'roof':kind==='rack'?'net':'stake')));
    for(const u of [-.19,0,.19]){
      let last;
      for(let j=-end-2.515;j<=end;j+=.071){
        const a=x+c*u+s*j,b=z-s*u+c*j;
        const h=world.surfaceYAt(a,b);
        if(j>=-end)assert.ok(Math.abs(h-y)<.003,'deck at '+[a,b,h-y]);
        if(last!==undefined)assert.ok(Math.abs(h-last)<.191,'gangway at '+[a,b,h-last]);
        last=h;
        const hit=blocks.find(p=>insideCollider([a,h+.94,b],p,.372));
        assert.ok(!hit,'blocked '+kind+' at '+[a,b,hit?.tag??hit?.type]);
      }
    }
  }
  assert.equal(kinds.size,3);
}

function checkVisits(world){
  for(const {id} of walkingVisits){
    const {position:[x,y,z],yaw}=walkingVisit(world,id);
    const nearby=obstaclesNear(world,x,z,35);
    assert.ok(y>.55);
    if(id==='rice')assert.equal(world.landscape.groundAt.fields.flooded(x,z),false);
    for(let t=0;t<=6.448;t+=.115){
      const px=x+Math.sin(yaw)*t,pz=z-Math.cos(yaw)*t;
      const py=world.surfaceYAt(px,pz);
      assert.ok(py>.43&&!nearby.some(o=>insideCollider([px,py+.935,pz],o,.46)),'blocked walk to '+id+' at '+[px,py,pz]);
    }
  }
}

test('Main World integrates all 15 Song buildings grounded on dry terrain with zero road intrusions', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene, { textures: false, detailScale: 0.72 });
  checkEntrances(world,world.landscape.groundAt);
  checkFerry(world);
  checkVisits(world);
  checkSilkPondStages(world);
  checkTerraces(world);
  const passers=world.villageLife.villagers.filter(p=>p.name==='jinxi-gate-walker');
  assert.ok(passers.length>=6);
  for(const {wallX,tz,side} of jinxiLinks){
    const blocks=obstaclesNear(world,wallX,tz,54);
    for(const dz of [-1.14,-.655,0,.655,1.14]){
      let last;
      for(let i=-37.27;i<=30.17;i+=.081){
        const x=wallX-side*i,z=tz+dz;
        const y=world.surfaceYAt(x,z);
        assert.ok(y>.91&&(!last||Math.abs(y-last)<.21),'broken bridge approach at '+x);
        last=y;
        assert.ok(!blocks.some(b=>insideCollider([x,y+.932,z],b,.451)),'blocked postern at '+x);
      }
    }
  }

  const stats = world.songBuildingInstancer.getStats();
  assert.equal(stats.distinctTypes, 15, `All 15 Song buildings must appear in Main World, got ${stats.distinctTypes}: ${world.songBuildingInstancer.distinctIds.join(', ')}`);
  assert.ok(stats.placedCount >= 50, `Expected >=50 procedural Song building placements in Main World, got ${stats.placedCount}`);

  let waterViolations = 0;
  let dryBridgeViolations = 0;
  let bridgeCount = 0;
  for (const p of world.songBuildingInstancer.placements) {
    const spec = SONG_BUILDING_BY_ID[p.id];
    const g = world.landscape.groundAt(p.x, p.z);
    if (spec.category === 'bridge') {
      bridgeCount++;
      if (g >= 0.35) dryBridgeViolations++;
      continue;
    }
    if (g < 0.55) waterViolations++;
  }
  assert.equal(waterViolations, 0, `Expected 0 water-submerged land procedural buildings in Main World, got ${waterViolations}`);
  assert.ok(bridgeCount >= 2, `Expected >=2 real water-spanning bridges in Main World, got ${bridgeCount}`);
  assert.equal(dryBridgeViolations, 0, `Expected 0 dry-grass bridges in Main World, got ${dryBridgeViolations}`);
});
