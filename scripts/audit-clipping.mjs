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
 *   node scripts/audit-clipping.mjs --world main
 */

import * as THREE from 'three/webgpu';
import { createImperialBianliangWorld } from '../src/song-imperial-bianliang.js';
import { createWorld } from '../src/world.js';
import { createSolidArchitectureGrounder } from '../src/world-solid-grounding.js';

const argv = process.argv.slice(2);
const worldArgIdx = argv.indexOf('--world');
const targetWorld = worldArgIdx >= 0 && argv[worldArgIdx + 1] ? argv[worldArgIdx + 1] : 'bianliang';

function collectRealActors(scene) {
  const actors = [];
  const showcaseIssues = [];
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  scene.updateMatrixWorld(true);

  scene.traverse(obj => {
    if (!obj.visible) return;
    const nm = obj.name || '';
    if (obj.isInstancedMesh) {
      // 严排建筑实例、植物与人物上半身分件（仅采脚底锚定的真实角色/动物/车马！）
      if (/ward-inst|song-building|sculpted-building|bridge|house|shop|hall|gate|wall|lantern|banner|bird|crane|smoke|pack|egret|mallard|koi|turtle|fish|gull|pigeon|cattail|reed|lotus/i.test(nm)) return;
      if (/villager-(sleeves|hands|heads|straw-hats|carrying-baskets|shoulder-poles|robes)/i.test(nm)) return;
      const isHuman = /crowd|soldier|guard|citizen|scholar|merchant|lady|porter|hawker|child|official|attendant|villager-walking-feet|monk|taoist/i.test(nm);
      const isAnimal = /fauna-|animal|horse|donkey|dog|cat|goat|buffalo|ox|deer|boar|fox|chicken|goose|monkey|pheasant|hare/i.test(nm);
      const isVehicle = /carriage/i.test(nm);
      if (!isHuman && !isAnimal && !isVehicle) return;
      const kind = isVehicle ? 'vehicle' : (isAnimal ? 'animal' : 'human');
      const isFeetSubMesh = /villager-walking-feet/i.test(nm);
      const count = obj.count ?? 0;
      for (let i = 0; i < count; i++) {
        obj.getMatrixAt(i, m4);
        m4.premultiply(obj.matrixWorld);
        m4.decompose(pos, quat, scl);
        if (scl.lengthSq() < 0.01 || pos.y < -500) continue;
        if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) continue;
        // villager-walking-feet 几何锚点在髋下 0.76m，还原真实脚底高度
        const footY = isFeetSubMesh ? (pos.y - 0.76) : pos.y;
        actors.push({ kind, name: nm, x: pos.x, y: footY, z: pos.z, scale: scl.y });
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
  const { actors, showcaseIssues } = collectRealActors(scene);
  const tIndex = performance.now();

  const sunk = [];
  const embeddedWall = [];
  const floating = [];

  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    const swallow = grounder.findSlabSwallowingFeet(a.x, a.y, a.z);
    if (swallow) {
      sunk.push({ ...a, slabY: +swallow.slabY.toFixed(2), sink: +(swallow.slabY - a.y).toFixed(2), src: swallow.src });
    }
    const r = a.kind === 'vehicle' ? 0.50 : 0.22;
    const hitWall = grounder.hitsSolidWall(a.x, a.y, a.z, r);
    if (hitWall) {
      embeddedWall.push({ ...a, wallY0: +hitWall.minY.toFixed(2), wallY1: +hitWall.maxY.toFixed(2), src: hitWall.src });
    }
    const baseY = world.surfaceYAt ? world.surfaceYAt(a.x, a.z) : 0;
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

  const tDone = performance.now();
  console.log(JSON.stringify({
    world: targetWorld,
    timingMs: { build: Math.round(tBuild - t0), index: Math.round(tIndex - tBuild), audit: Math.round(tDone - tIndex) },
    scanned: { ...grounder.stats, actors: actors.length },
    totals: {
      sunkInSolid: sunk.length,
      embeddedInWall: embeddedWall.length,
      floatingInAir: floating.length,
      showcaseIssues: showcaseIssues.length,
    },
    showcaseIssues,
    topSunkClusters: clusterBy24m(sunk),
    topEmbeddedWallClusters: clusterBy24m(embeddedWall),
    topFloatingClusters: clusterBy24m(floating),
  }, null, 2));
}

runAudit();
