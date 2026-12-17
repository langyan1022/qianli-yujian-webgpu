#!/usr/bin/env node
/**
 * 全图真 3D 网格级穿模与沉陷/悬空自动审计器 (scripts/audit-clipping.mjs)
 *
 * 直接复用 src/world-solid-grounding.js 的 3D 实体静态网格解析器，扫描全城 / 全卷人物、甲士、
 * 动物、车马与静态/演艺人物组，精准报告真实穿模点：
 *   1. SUNK_IN_SOLID  : 脚底位于实景水平石台/地面/踏道之下 0.18m~1.56m
 *   2. EMBEDDED_WALL  : 胸腹区间 [y+0.40, y+1.40] 切入实景陡壁/石台侧边/栏杆/战鼓/殿墙
 *   3. FLOATING_AIR   : 脚底高于下方最高实景支撑面（含 20.6m 外城城头与 18.5m 宣德门城台）0.45m 以上
 *   4. BAD_SHOWCASE   : 静态/演艺人物组出现超标巨人缩放 (> 1.35) 或穿胸浮空矩形板件
 *
 * 用法：
 *   node scripts/audit-clipping.mjs --world bianliang
 *   node scripts/audit-clipping.mjs --world main --routes --details --strict
 *   --strict 在缺少采样数据或发现异常时返回非零退出码。
 */

import * as THREE from 'three/webgpu';
import { createImperialBianliangWorld } from '../src/song-imperial-bianliang.js';
import { createWorld } from '../src/world.js';
import {inspectKoi,koiWater} from './check-carp.mjs';
import {readFileSync} from 'node:fs';
import {readHillside} from '../src/world/woodland-belt.js';
import {woodlandTrunks} from '../src/world/woodland-trunks.js';
import {insideCollider} from '../src/simulation.js';
import {sampleVillagePaths} from '../tools/woodland-paths.mjs';
import { createSolidArchitectureGrounder } from '../src/world-solid-grounding.js';

const argv = process.argv.slice(2);
const worldArgIdx = argv.indexOf('--world');
const targetWorld = worldArgIdx >= 0 && argv[worldArgIdx + 1] ? argv[worldArgIdx + 1] : 'bianliang';
if(!['main','bianliang'].includes(targetWorld))throw new Error('Unknown world: '+targetWorld);

function collectRealActors(scene,world) {
  const actors = [];
  const showcaseIssues = [];
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  scene.updateMatrixWorld(true);

  scene.traverseVisible(obj => {
    const nm = obj.name || '';
    if (obj.isInstancedMesh) {
      // Identify the actual root batches. Loose matches on "boar", "ox"
      // and "scholar" also sampled boards, boxes and scholars' rocks.
      const isFeetSubMesh = nm === 'villager-walking-feet';
      const isHuman = isFeetSubMesh || /^(song-urban|bianliang-sculpted)-crowd-/.test(nm);
      const isAnimal = /^(bianliang-fauna-|song-living-animal-|song-(courtyard|grazing|village)-(chickens|cats|dogs|goats)$)/.test(nm);
      const isVehicle = /^(song-urban|bianliang-sculpted)-carriages$/.test(nm);
      if (!isHuman && !isAnimal && !isVehicle) return;
      const kind = isVehicle ? 'vehicle' : (isAnimal ? 'animal' : 'human');
      // Use the actual mesh's vertical extent. A flight of birds and
      // fish under boats must not be tested with a human chest at 1.4 m.
      if(isAnimal&&!obj.geometry.boundingBox)obj.geometry.computeBoundingBox();
      const shape=isAnimal?obj.geometry.boundingBox:null;
      const count = obj.count ?? 0;
      for (let i = 0; i < count; i++) {
        obj.getMatrixAt(i, m4);
        m4.premultiply(obj.matrixWorld);
        m4.decompose(pos, quat, scl);
        if (scl.lengthSq() < 0.01 || pos.y < -500) continue;
        if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) continue;
        // The non-rendering build supplies hip anchors, not actual feet.
        // Use the seated foot contact from village-life instead of probing
        // the tabletop/seat directly below a seated traveller's hips.
        const data = isFeetSubMesh && world.villageLife?.villagers[i>>1]?.userData;
        if(data?.seat){
          pos.x+=.436*Math.sin(data.heading);
          pos.z+=.436*Math.cos(data.heading);
        }
        const footY = isFeetSubMesh ? (pos.y - 0.76*scl.y) : pos.y;
        const a={ kind, name: nm, index:i, x:pos.x, y:footY, z:pos.z, scale:scl.y };
        if(shape){
          a.bottom=shape.min.y*scl.y;
          a.top=shape.max.y*scl.y;
          a.radius=Math.max(.08,(shape.max.x-shape.min.x)*scl.x*.48);
        }
        actors.push(a);
      }
    } else if (obj.name === 'jiaofangsi-stage-performance') {
      // 核验演艺舞台人物缩放与严禁穿胸矩形板件
      for (const ch of obj.children) {
        ch.traverse(sub => {
          if (sub.userData?.role && sub.scale && sub.scale.y > 1.32) {
            showcaseIssues.push({ where: obj.name, issue: 'oversized-figure', scaleY: +sub.scale.y.toFixed(2) });
          }
          if (sub.isMesh && sub.geometry?.type === 'BoxGeometry') {
            const p = sub.geometry.parameters;
            if (p && Math.max(p.width, p.depth) >= 1.5 && p.height <= 0.08 && sub.position.y >= 1.2) {
              showcaseIssues.push({ where: obj.name, issue: 'floating-box-plank', size: [p.width, p.height, p.depth], y: sub.position.y });
            }
          }
        });
      }
    }
  });
  return { actors, showcaseIssues };
}

// Test both sides of the path at no more than 20 cm spacing. On a
// round trip the two feet swap sides. Check the same support for both.
// The headless world omits streamed assets. Mount the exact release
// forest, including trunk lean and cell boundaries, before testing lanes.
function inspectWoodland(world){
  const data=readFileSync(new URL('../public/assets/woodlands/hillside.bin',import.meta.url));
  const trunks=woodlandTrunks(),issues=[],seen=new Set();
  trunks.mount(readHillside(data.buffer.slice(data.byteOffset,data.byteOffset+data.length)));
  const counts=sampleVillagePaths(world.villageLife.villagers,.2,(x,y,z,actor,id)=>{
    if(seen.has(id))return;
    const body=insideCollider([x,y+.79,z],trunks.collider,.37);
    const load=actor.userData.carrying&&insideCollider([x,y+1.15,z],trunks.collider,.89);
    if(!body&&!load)return;
    issues.push({name:actor.name,id,x,y,z,kind:body?'trunk':'shoulder load'});
    seen.add(id);
  });
  return {...counts,trees:trunks.collider.count,issues};
}

function inspectErrands(world,grounder) {
  const paths=world.villageLife.neighbours;
  const issues=[];
  let samples=0,routes=0;
  for(const {userData:{path}} of paths){
    const seen=new Set();
    const {points}=path;
    const mark=(kind,o,x,y,z)=>{
      const src=o?.src??'support';
      const key=kind+'/'+src;
      if(seen.has(key))return;
      seen.add(key);
      issues.push({name:'household-errand',kind,src,index:routes,x,y,z,
        slabY:o?.slabY,wallY0:o?.minY,wallY1:o?.maxY,first:points[0],last:points.at(-1)});
    };
    for(let j=1;j<points.length;j++){
      const [ax,,az]=points[j-1],b=points[j];
      const dx=b[0]-ax,dz=b[2]-az,distance=Math.hypot(dx,dz);
      const count=Math.ceil(distance/.2);
      if(!count)continue;
      for(let n=j===1?0:1;n<=count;n++){
        const x=ax+dx*n/count,z=az+dz*n/count;
        const y=world.surfaceYAt(x,z)+.015;
        for(const side of [-.102,.102]){
          const fx=x+side*dz/distance,fz=z-side*dx/distance;
          const foot=grounder.findSlabSwallowingFeet(fx,y,fz);
          const wall=grounder.hitsSolidWall(fx,y,fz,.22);
          if(foot)mark('sunk',foot,fx,y,fz);
          if(wall)mark('wall',wall,fx,y,fz);
          if(y-world.surfaceYAt(fx,fz,y)>.48)mark('floating',null,fx,y,fz);
          samples++;
        }
      }
    }
    routes++;
  }
  return {samples,routes,issues};
}

function runAudit() {
  const t0 = performance.now();
  const scene = new THREE.Scene();
  const world = targetWorld === 'main'
    ? createWorld(scene)
    : createImperialBianliangWorld(scene);
  const tBuild = performance.now();

  const grounder = world.solidGrounder || createSolidArchitectureGrounder(
    targetWorld === 'main' ? [world.root] : [world.root.getObjectByName('bianliang-static-landmarks-and-walls') || world.root],
    { colliders: world.colliders || [], baseSurfaceYAt: world.surfaceYAt, maxY: 28.0 },
  );
  const { actors, showcaseIssues } = collectRealActors(scene,world);
  const tIndex = performance.now();

  const sunk = [];
  const embeddedWall = [];
  const floating = [];

  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    const h=a.kind==='animal'?a.top-a.bottom:0;
    const swallow = grounder.findSlabSwallowingFeet(a.x,a.y,a.z,
      h?a.bottom+Math.min(.18,h*.29):undefined,a.top);
    if (swallow) {
      sunk.push({ ...a, slabY: +swallow.slabY.toFixed(2), sink: +(swallow.slabY - a.y).toFixed(2), src: swallow.src });
    }
    const r=a.radius??(a.kind==='vehicle'?.50:.22);
    const hitWall=grounder.hitsSolidWall(a.x,a.y,a.z,r,h?a.bottom+h*.17:undefined,a.top);
    if (hitWall) {
      embeddedWall.push({ ...a, wallY0: +hitWall.minY.toFixed(2), wallY1: +hitWall.maxY.toFixed(2), src: hitWall.src });
    }
    if(a.name==='bianliang-fauna-koi'){
      const profile=koiWater(world.groundAt,a.x,a.z,a.radius);
      if(!profile||a.y+a.top>profile.water){
        floating.push({...a,src:profile?'above-water':'dry-bank',water:profile?.water});
      }else if(a.y+a.bottom<profile.bed){
        sunk.push({...a,src:'canal-bed',slabY:profile.bed,sink:profile.bed-a.y-a.bottom});
      }
      continue;
    }
    // Use the same floor selector as the player. A single x/z can be
    // both a street and the upper gallery above it.
    const baseY = world.surfaceYAt ? world.surfaceYAt(a.x, a.z, a.y) : 0;
    const solidBelow = grounder.findHighestSolidBelow(a.x, a.y, a.z);
    const supportY = Math.max(baseY, solidBelow);
    if (a.y > supportY + 0.48) {
      floating.push({ ...a, supportY: +supportY.toFixed(2), gap: +(a.y - supportY).toFixed(2) });
    }
  }

  const clusterBy24m = (list) => {
    const map = new Map();
    for (const item of list) {
      const k = `${Math.round(item.x / 24) * 24},${Math.round(item.z / 24) * 24}`;
      let g = map.get(k);
      if (!g) { g = { cluster: k, count: 0, samples: [], roles: new Set() }; map.set(k, g); }
      g.count++;
      g.roles.add(item.name);
      if (g.samples.length < 3) {
        g.samples.push({
          x: +item.x.toFixed(1), y: +item.y.toFixed(2), z: +item.z.toFixed(1),
          ...(item.sink != null ? { slabY: item.slabY, sink: item.sink } : {}),
          ...(item.gap != null ? { supportY: item.supportY, gap: item.gap } : {}),
        });
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 20).map(g => ({ ...g, roles: [...g.roles] }));
  };

  const errands=targetWorld==='main'&&argv.includes('--routes')?inspectErrands(world,grounder):null;
  const woodland=errands?inspectWoodland(world):null;
  const carp=world.koiEntries&&argv.includes('--routes')?
    inspectKoi(world.groundAt,world.koiEntries,scene.getObjectByName('bianliang-fauna-koi').geometry.boundingBox):null;
  const tDone = performance.now();
  console.log(JSON.stringify({
    world: targetWorld,
    timingMs: { build: Math.round(tBuild - t0), index: Math.round(tIndex - tBuild), audit: Math.round(tDone - tIndex) },
    scanned: { ...grounder.stats, actors: actors.length },
    ...(errands?{errands:{routes:errands.routes,samples:errands.samples,issues:errands.issues.length,
      ...(argv.includes('--details')?{details:errands.issues}:{})}}:{}),
    ...(woodland?{woodland:{paths:woodland.paths,samples:woodland.samples,trees:woodland.trees,
      issues:woodland.issues.length,...(argv.includes('--details')?{details:woodland.issues}:{})}}:{}),
    ...(carp?{carp:{routes:carp.routes,samples:carp.samples,issues:carp.issues.length,
      ...(argv.includes('--details')?{details:carp.issues}:{})}}:{}),
    totals: {
      sunkInSolid: sunk.length,
      embeddedInWall: embeddedWall.length,
      floatingInAir: floating.length,
      showcaseIssues: showcaseIssues.length,
    },
    showcaseIssues,
    ...(argv.includes('--details') ? { details: { sunk, embeddedWall, floating } } : {}),
    topSunkClusters: clusterBy24m(sunk),
    topEmbeddedWallClusters: clusterBy24m(embeddedWall),
    topFloatingClusters: clusterBy24m(floating),
  }, null, 2));
  if(argv.includes('--strict')){
    const routes=errands??carp;
    const noRoutes=argv.includes('--routes')&&(!routes?.routes||!routes.samples);
    const treesBlocked=woodland&&(!woodland.paths||!woodland.trees||woodland.issues.length);
    if(!actors.length||noRoutes||treesBlocked||sunk.length||embeddedWall.length||floating.length||
      showcaseIssues.length||routes?.issues.length)process.exitCode=1;
  }
}

runAudit();
