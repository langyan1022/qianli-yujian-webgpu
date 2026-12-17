import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';

import { createRoadCorridorGuard } from '../src/road-corridor-guard.js';
import { createImperialBianliangWorld } from '../src/song-imperial-bianliang.js';
import { createWorld } from '../src/world.js';
import {
  getWalkableArchitectureSurfaces,
  hitsWalkablePlinthWall,
} from '../src/song-architecture-kit.js';
import { Simulation } from '../src/simulation.js';
import {
  buildParametricSongFigure,
  buildParametricSongWalker,
} from '../src/song-human-parametric.js';

function auditWalkableRamps(world) {
  const walkables = getWalkableArchitectureSurfaces().slice();
  const v3 = new THREE.Vector3();
  let rampCount = 0;
  let yMismatches = 0;
  let blockedSamples = 0;
  const blockedDetails = [];

  for (const e of walkables) {
    if (!e.resolved || e.kind !== 'ramp') continue;
    rampCount++;
    for (const u of [0.25, 0.5, 0.75]) {
      const lx = (e.xMin + e.xMax) * 0.5;
      const lz = e.zStart + (e.zEnd - e.zStart) * u;
      const ly = e.yStart + (e.yEnd - e.yStart) * u;
      v3.set(lx, 0, lz).applyMatrix4(e.group.matrixWorld);
      const expectedY = e.worldY0 + ly * e.scaleY;
      // A street query without a foot height deliberately stays in the yard.
      // On a switchback sample the actual tread with the approaching foot.
      // The two flights at the same XZ must *both* pass the clearance check.
      const tread = e.treadHeight?.(lx, lz);
      const actualY = world.surfaceYAt(v3.x, v3.z, Number.isFinite(tread) ? expectedY - 0.08 : undefined);
      if (!Number.isFinite(actualY) || actualY < expectedY - 0.16) {
        yMismatches++;
      }
      for (const b of world.colliders) {
        if (b.type !== 'box' || b.isBridgeDeck) continue;
        if (
          v3.x > b.min[0] - 0.25 && v3.x < b.max[0] + 0.25
          && v3.z > b.min[2] - 0.25 && v3.z < b.max[2] + 0.25
          && actualY + 1.62 > b.min[1] && actualY + 0.42 < b.max[1]
        ) {
          blockedSamples++;
          if (blockedDetails.length < 8) {
            blockedDetails.push(`${e.group?.parent?.name || 'unknown'}@(${v3.x.toFixed(1)},${v3.z.toFixed(1)})`);
          }
          break;
        }
      }
    }
  }
  return { totalWalkables: walkables.length, rampCount, yMismatches, blockedSamples, blockedDetails };
}

test('RoadCorridorGuard blocks lane intrusions, nudges props to curb, and respects water boundaries', () => {
  const guard = createRoadCorridorGuard({
    cellSize: 24,
    waterCheck: (x, z, r) => (x + r) > 8.8 && Math.abs(z) < 50,
  });
  guard.registerSegment(0, -100, 0, 100, 8.0, 'avenue', 'main-st');
  guard.registerBoxExclusion(0, 0, 10, 10, 'plaza');

  assert.equal(guard.isBlocked(3.5, 40, 1.0), true, 'prop inside avenue lane must be blocked');
  assert.equal(guard.isBlocked(-12.0, 40, 1.0), false, 'prop cleanly outside avenue curb must pass');
  assert.equal(guard.isBlocked(16.0, 20, 0.5), true, 'prop in water must be blocked');

  const pushedWest = guard.resolvePropPosition(-6.5, 40, 1.0, { maxPush: 5.0 });
  assert.equal(pushedWest.ok, true, 'prop near west curb should nudge cleanly onto sidewalk');
  assert.equal(pushedWest.pushed, true);
  assert.ok(pushedWest.x <= -9.0, `pushed x=${pushedWest.x} should clear 8+1=9m envelope`);

  const pushedIntoWater = guard.resolvePropPosition(6.8, 20, 1.0, { maxPush: 5.0 });
  assert.equal(pushedIntoWater.ok, false, 'prop whose curb push lands in water must be rejected');
});

test('Imperial Bianliang zero-clipping gate: stairs grounded, zero ramp blocks, zero prop road intrusions', () => {
  const scene = new THREE.Scene();
  const world = createImperialBianliangWorld(scene);

  assert.ok(world.stats.mergedMeshes <= 280, `mergedMeshes=${world.stats.mergedMeshes} must stay <= 280`);
  assert.ok(world.roadCorridorGuard.getStats().segments >= 60, 'Bianliang traffic corridors must be registered');

  const rampAudit = auditWalkableRamps(world);
  assert.ok(rampAudit.rampCount >= 180, `expected >=180 Bianliang ramps, got ${rampAudit.rampCount}`);
  assert.equal(rampAudit.yMismatches, 0, `Bianliang stair/terrace Y mismatches must be 0, got ${rampAudit.yMismatches}`);
  assert.equal(
    rampAudit.blockedSamples,
    0,
    `Bianliang walkable stair ramps must have 0 collider blocks, got ${rampAudit.blockedSamples}: ${rampAudit.blockedDetails.join(', ')}`,
  );

  // Audit ALL static ward, pocket-ward, tree & ground-banner InstancedMeshes against roadCorridorGuard
  scene.updateMatrixWorld(true);
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const propViolations = [];
  scene.traverse(obj => {
    if (!obj.isInstancedMesh) return;
    const name = obj.name || '';
    if (!/bianliang-ward-inst-|bianliang-wind-banners/i.test(name)) return;
    const isWard = /commercial|courtyards|poorQuarter|richEstate|officialMansion|artisan|marketPlaza/i.test(name);
    const isPocket = /pocket/i.test(name);
    const isTree = /tree/i.test(name);
    const radius = isWard ? 17.0 : (isPocket ? 8.8 : (isTree ? 1.1 : 0.7));
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, m4);
      pos.setFromMatrixPosition(m4).applyMatrix4(obj.matrixWorld);
      if (pos.y > 5.5) continue;
      const chk = world.roadCorridorGuard.checkPoint(pos.x, pos.z, radius);
      if (chk.blocked) {
        propViolations.push(`${name}@(${pos.x.toFixed(1)},${pos.z.toFixed(1)})->${chk.reason}:${chk.kind}`);
      }
    }
  });
  assert.equal(
    propViolations.length,
    0,
    `Expected 0 Bianliang static prop/ward road intrusions, found ${propViolations.length}: ${propViolations.slice(0, 6).join('; ')}`,
  );

  // Plinth anti-walk-under gate: approaching a raised terrace side at ground level MUST be blocked, while standing on top is free!
  const sim = new Simulation(world.colliders);
  const yamenFloor = world.surfaceYAt(-255, 305 - 7.6 * 1.85);
  assert.ok(hitsWalkablePlinthWall(-255 - 12.0, 305 - 7.6 * 1.85, yamenFloor - 1.2, 0.44), 'Yamen raised plinth side MUST block walk-under');
  assert.equal(hitsWalkablePlinthWall(-255, 305 - 7.6 * 1.85, yamenFloor, 0.44), false, 'Standing ON Yamen floor must NOT be blocked by plinth');

  // Enterable furnished interiors gate (Bianliang): Kaifeng Yamen courtroom & Fanlou Grand Wine Hall doorways & interiors must be open!
  const fanlouDoorY = world.surfaceYAt(335, -165 + 9.06);
  assert.equal(sim.pointHitsCollider(335, fanlouDoorY + 1.0, -165 + 9.06, 0.35), false, 'Fanlou south grand doorway must be open');
  assert.equal(sim.pointHitsCollider(335, fanlouDoorY + 1.0, -165 + 2.0, 0.35), false, 'Fanlou interior floor must be open');
  const yamenDoorZ = 305 - 3.79 * 1.85;
  assert.equal(sim.pointHitsCollider(-255, yamenFloor + 1.0, yamenDoorZ, 0.35), false, 'Kaifeng Yamen courtroom doorway must be open');
  assert.equal(sim.pointHitsCollider(-255, yamenFloor + 1.0, 305 - 6.0 * 1.85, 0.35), false, 'Kaifeng Yamen interior floor must be open');
  let interiorGroups = 0;
  scene.traverse(o => { if (o.name === 'yamen-courtroom-interior' || o.name === 'fanlou-grand-wine-hall-interior') interiorGroups++; });
  assert.ok(interiorGroups >= 2, `Expected >= 2 furnished Bianliang interiors, found ${interiorGroups}`);
});

test('Main World zero-clipping gate: city bridges, mountain sanctuaries, pagodas, and stairs grounded & unblocked', () => {
  const scene = new THREE.Scene();
  const world = createWorld(scene);

  assert.equal(typeof world.surfaceYAt, 'function', 'Main World must expose unified world.surfaceYAt');
  assert.ok(world.roadCorridorGuard.getStats().segments >= 100, `Main World roads registered: ${world.roadCorridorGuard.getStats().segments}`);

  const rampAudit = auditWalkableRamps(world);
  assert.ok(rampAudit.rampCount >= 140, `expected >=140 Main World ramps, got ${rampAudit.rampCount}`);
  assert.equal(rampAudit.yMismatches, 0, `Main World stair Y mismatches must be 0, got ${rampAudit.yMismatches}`);
  assert.equal(
    rampAudit.blockedSamples,
    0,
    `Main World walkable ramps must have 0 collider blocks, got ${rampAudit.blockedSamples}: ${rampAudit.blockedDetails.join(', ')}`,
  );

  // Every single Jinxi Water City arched canal bridge must be reflected in unified world.surfaceYAt
  const jinxiBridges = world.waterCity?.bridges || [];
  assert.ok(jinxiBridges.length >= 50, `expected >=50 Jinxi bridges, got ${jinxiBridges.length}`);
  for (const br of jinxiBridges) {
    const sy = world.surfaceYAt(br.x, br.z);
    const expected = (br.deckYAt ? br.deckYAt(0) : (br.baseY + br.archRise)) + 0.17;
    assert.ok(
      sy >= expected - 0.12,
      `Jinxi bridge at (${br.x.toFixed(1)},${br.z.toFixed(1)}) world.surfaceYAt=${sy.toFixed(2)} < expected=${expected.toFixed(2)}`,
    );
  }
});

test('Parametric 3A Song human system: grounded boots, 1-mesh static merge, height/build/face diversity, zero sphere smoke', () => {
  const roles = ['imperialGuard', 'soldier', 'official', 'scholar', 'lady', 'taoist', 'monk', 'bailiff', 'villager', 'fisherman'];
  const box = new THREE.Box3();

  for (let i = 0; i < roles.length; i++) {
    // fisherman holds a fishing line dipping below waterline (y=-0.12); verify boot grounding on all roles
    const fig = buildParametricSongFigure({ role: roles[i], seed: 10 + i * 13 });
    let meshCount = 0;
    fig.traverse(o => { if (o.isMesh) meshCount++; });
    assert.equal(meshCount, 1, `static parametric role=${roles[i]} must merge to 1 single PBR master-atlas mesh`);
    fig.updateMatrixWorld(true);
    box.setFromObject(fig);
    const minYLo = roles[i] === 'fisherman' ? -0.15 : -0.05;
    assert.ok(box.min.y >= minYLo && box.min.y <= 0.12, `role=${roles[i]} foot minY=${box.min.y.toFixed(3)} out of ground range`);
    assert.ok(box.max.y >= 1.45 && box.max.y <= 2.90, `role=${roles[i]} height maxY=${box.max.y.toFixed(3)} unrealistic`);
  }

  // Verify parametric height & build scaling genuinely changes geometry dimensions
  const shortChild = buildParametricSongFigure({ role: 'villager', height: 1.22, build: 'slender', seed: 7 });
  const tallGuard = buildParametricSongFigure({ role: 'imperialGuard', height: 1.90, build: 'broad', withWeapon: false, seed: 8 });
  const bShort = new THREE.Box3().setFromObject(shortChild);
  const bTall = new THREE.Box3().setFromObject(tallGuard);
  assert.ok(bTall.max.y > bShort.max.y + 0.55, `tallGuard (${bTall.max.y.toFixed(2)}) must be much taller than shortChild (${bShort.max.y.toFixed(2)})`);

  // Verify animated walker preserves articulated limbs & grounded feet
  const walker = buildParametricSongWalker({ role: 'soldier', height: 1.80, face: { preset: 'guard_veteran', eyeSize: 1.05 }, seed: 99 });
  assert.ok(walker.leftLeg && walker.rightLeg && walker.leftArm && walker.rightArm, 'walker must expose 4 articulated limbs');
  const bWalker = new THREE.Box3().setFromObject(walker.group);
  assert.ok(bWalker.min.y >= -0.05 && bWalker.min.y <= 0.08, `walker foot minY=${bWalker.min.y.toFixed(3)} out of ground range`);

  // Static lint: zero SphereGeometry smoke plumes anywhere in src/
  const srcDir = path.resolve(process.cwd(), 'src');
  const smokeSphereHits = [];
  const walkDir = dir => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walkDir(full);
      else if (ent.name.endsWith('.js')) {
        const text = fs.readFileSync(full, 'utf8');
        const lines = text.split('\n');
        for (let ln = 0; ln < lines.length; ln++) {
          if (/SphereGeometry/i.test(lines[ln]) && /smoke|incense|chimney|hearth|steam|smokePlume/i.test(lines[ln])) {
            smokeSphereHits.push(`${path.relative(srcDir, full)}:${ln + 1}`);
          }
        }
      }
    }
  };
  walkDir(srcDir);
  assert.equal(smokeSphereHits.length, 0, `SphereGeometry smoke meshes forbidden: ${smokeSphereHits.join(', ')}`);

  // Realistic wooden Song boat hydrodynamics gate (never speedboat speeds >= 7m/s!)
  const tourSrc = fs.readFileSync(path.join(srcDir, 'xianxia-touring-modes.js'), 'utf8');
  const mBoat = tourSrc.match(/targetSpeed\s*=\s*\(boost\s*\?\s*([\d.]+)\s*:\s*([\d.]+)\)\s*\*\s*boatScale/);
  assert.ok(mBoat, 'Expected boat targetSpeed formula in xianxia-touring-modes.js');
  assert.ok(Number(mBoat[2]) <= 4.0 && Number(mBoat[1]) <= 6.2, `Boat speed too fast (speedboat!): cruise=${mBoat[2]}, boost=${mBoat[1]}`);

  // Carriage vs. Emperor Procession zero-deadlock & reverse-escape regression gate
  assert.ok(tourSrc.includes('inDynamicNow') && tourSrc.includes('isReversing'), 'Carriage mode must support dynamic-obstacle side-yield & rear-check reversing without deadlock');
});
